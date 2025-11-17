const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { body, validationResult } = require('express-validator');
const { Payment, Coupon } = require('../models/Payment');
const { MembershipPlan, Subscription } = require('../models/Membership');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.post('/create-payment-intent', [
  auth,
  body('amount').isFloat({ min: 0.01 }),
  body('currency').isLength({ min: 3, max: 3 }),
  body('type').isIn(['subscription', 'course', 'mentoring', 'one-time'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { amount, currency, type, metadata = {} } = req.body;

    let customer;
    if (req.user.stripeCustomerId) {
      customer = await stripe.customers.retrieve(req.user.stripeCustomerId);
    } else {
      customer = await stripe.customers.create({
        email: req.user.email,
        name: `${req.user.firstName} ${req.user.lastName}`,
        metadata: {
          userId: req.user._id.toString()
        }
      });
      
      await User.findByIdAndUpdate(req.user._id, {
        stripeCustomerId: customer.id
      });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      customer: customer.id,
      automatic_payment_methods: {
        enabled: true,
      },
      metadata: {
        userId: req.user._id.toString(),
        type,
        ...metadata
      }
    });

    const payment = new Payment({
      user: req.user._id,
      amount,
      currency: currency.toUpperCase(),
      type,
      status: 'pending',
      paymentMethod: 'stripe',
      paymentIntentId: paymentIntent.id,
      metadata
    });
    await payment.save();

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    });
  } catch (error) {
    console.error('Create payment intent error:', error);
    res.status(500).json({ message: 'Error creating payment intent' });
  }
});

router.post('/create-subscription', [
  auth,
  body('planId').isMongoId(),
  body('billingCycle').isIn(['monthly', 'yearly'])
], async (req, res) => {
  try {
    const { planId, billingCycle, couponCode } = req.body;

    const plan = await MembershipPlan.findById(planId);
    if (!plan) {
      return res.status(404).json({ message: 'Plan not found' });
    }

    let customer;
    if (req.user.stripeCustomerId) {
      customer = await stripe.customers.retrieve(req.user.stripeCustomerId);
    } else {
      customer = await stripe.customers.create({
        email: req.user.email,
        name: `${req.user.firstName} ${req.user.lastName}`,
        metadata: {
          userId: req.user._id.toString()
        }
      });
      
      await User.findByIdAndUpdate(req.user._id, {
        stripeCustomerId: customer.id
      });
    }

    let coupon = null;
    if (couponCode) {
      coupon = await Coupon.findOne({ 
        code: couponCode.toUpperCase(),
        isActive: true,
        $or: [
          { validUntil: { $gte: new Date() } },
          { validUntil: null }
        ]
      });
      
      if (!coupon) {
        return res.status(400).json({ message: 'Invalid or expired coupon' });
      }
      
      if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
        return res.status(400).json({ message: 'Coupon usage limit exceeded' });
      }
    }

    const priceId = plan.stripePriceId[billingCycle];
    if (!priceId) {
      return res.status(400).json({ message: 'Price not configured for this billing cycle' });
    }

    const subscriptionData = {
      customer: customer.id,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      expand: ['latest_invoice.payment_intent'],
      metadata: {
        userId: req.user._id.toString(),
        planId: planId,
        billingCycle
      }
    };

    if (coupon && coupon.type === 'percentage') {
      const stripeCoupon = await stripe.coupons.create({
        percent_off: coupon.value,
        duration: 'once',
        name: coupon.description
      });
      subscriptionData.coupon = stripeCoupon.id;
    }

    const subscription = await stripe.subscriptions.create(subscriptionData);

    const dbSubscription = new Subscription({
      user: req.user._id,
      plan: planId,
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      billingCycle,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000)
    });
    await dbSubscription.save();

    if (coupon) {
      coupon.usedCount += 1;
      await coupon.save();
    }

    res.json({
      subscriptionId: subscription.id,
      clientSecret: subscription.latest_invoice.payment_intent.client_secret
    });
  } catch (error) {
    console.error('Create subscription error:', error);
    res.status(500).json({ message: 'Error creating subscription' });
  }
});

router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'payment_intent.succeeded':
        await handlePaymentIntentSucceeded(event.data.object);
        break;
      case 'payment_intent.payment_failed':
        await handlePaymentIntentFailed(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await handleInvoicePaymentSucceeded(event.data.object);
        break;
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

const handlePaymentIntentSucceeded = async (paymentIntent) => {
  const payment = await Payment.findOne({ paymentIntentId: paymentIntent.id });
  if (payment) {
    payment.status = 'completed';
    payment.metadata.receiptUrl = paymentIntent.charges.data[0]?.receipt_url;
    await payment.save();
  }
};

const handlePaymentIntentFailed = async (paymentIntent) => {
  const payment = await Payment.findOne({ paymentIntentId: paymentIntent.id });
  if (payment) {
    payment.status = 'failed';
    await payment.save();
  }
};

const handleInvoicePaymentSucceeded = async (invoice) => {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: invoice.subscription
  });
  
  if (subscription) {
    subscription.paymentHistory.push({
      amount: invoice.amount_paid / 100,
      currency: invoice.currency.toUpperCase(),
      status: 'completed',
      paymentDate: new Date(invoice.status_transitions.paid_at * 1000),
      invoiceId: invoice.id
    });
    await subscription.save();

    await User.findByIdAndUpdate(subscription.user, {
      membershipStatus: 'active'
    });
  }
};

const handleSubscriptionUpdated = async (stripeSubscription) => {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: stripeSubscription.id
  });
  
  if (subscription) {
    subscription.status = stripeSubscription.status;
    subscription.currentPeriodStart = new Date(stripeSubscription.current_period_start * 1000);
    subscription.currentPeriodEnd = new Date(stripeSubscription.current_period_end * 1000);
    subscription.cancelAtPeriodEnd = stripeSubscription.cancel_at_period_end;
    await subscription.save();

    const membershipStatus = stripeSubscription.status === 'active' ? 'active' : 'inactive';
    await User.findByIdAndUpdate(subscription.user, {
      membershipStatus,
      membershipEndDate: new Date(stripeSubscription.current_period_end * 1000)
    });
  }
};

const handleSubscriptionDeleted = async (stripeSubscription) => {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: stripeSubscription.id
  });
  
  if (subscription) {
    subscription.status = 'canceled';
    await subscription.save();

    await User.findByIdAndUpdate(subscription.user, {
      membershipStatus: 'inactive'
    });
  }
};

router.get('/payment-methods', auth, async (req, res) => {
  try {
    if (!req.user.stripeCustomerId) {
      return res.json({ paymentMethods: [] });
    }

    const paymentMethods = await stripe.paymentMethods.list({
      customer: req.user.stripeCustomerId,
      type: 'card',
    });

    res.json({ paymentMethods: paymentMethods.data });
  } catch (error) {
    console.error('Get payment methods error:', error);
    res.status(500).json({ message: 'Error retrieving payment methods' });
  }
});

router.post('/coupons', [
  auth,
  authorize('admin'),
  body('code').trim().isLength({ min: 1 }),
  body('type').isIn(['percentage', 'fixed']),
  body('value').isFloat({ min: 0 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const couponData = {
      ...req.body,
      code: req.body.code.toUpperCase(),
      createdBy: req.user._id
    };

    const coupon = new Coupon(couponData);
    await coupon.save();

    res.status(201).json({ coupon });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Coupon code already exists' });
    }
    console.error('Create coupon error:', error);
    res.status(500).json({ message: 'Error creating coupon' });
  }
});

router.get('/payment-history', auth, async (req, res) => {
  try {
    const payments = await Payment.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ payments });
  } catch (error) {
    console.error('Get payment history error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;