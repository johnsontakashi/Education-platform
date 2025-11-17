const express = require('express');
const { body, validationResult } = require('express-validator');
const { MembershipPlan, Subscription } = require('../models/Membership');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/plans', async (req, res) => {
  try {
    const plans = await MembershipPlan.find({ isActive: true }).sort({ 'price.monthly': 1 });
    res.json({ plans });
  } catch (error) {
    console.error('Get plans error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/plans/:id', async (req, res) => {
  try {
    const plan = await MembershipPlan.findById(req.params.id);
    if (!plan) {
      return res.status(404).json({ message: 'Plan not found' });
    }
    res.json({ plan });
  } catch (error) {
    console.error('Get plan error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/plans', [
  auth,
  authorize('admin'),
  body('name').trim().isLength({ min: 1 }),
  body('type').isIn(['basic', 'premium', 'vip']),
  body('price.monthly').isFloat({ min: 0 }),
  body('price.yearly').isFloat({ min: 0 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const existingPlan = await MembershipPlan.findOne({ type: req.body.type });
    if (existingPlan) {
      return res.status(400).json({ message: 'Plan type already exists' });
    }

    const plan = new MembershipPlan(req.body);
    await plan.save();

    res.status(201).json({ plan });
  } catch (error) {
    console.error('Create plan error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/plans/:id', [
  auth,
  authorize('admin')
], async (req, res) => {
  try {
    const plan = await MembershipPlan.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!plan) {
      return res.status(404).json({ message: 'Plan not found' });
    }

    res.json({ plan });
  } catch (error) {
    console.error('Update plan error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/my-subscription', auth, async (req, res) => {
  try {
    const subscription = await Subscription.findOne({ user: req.user._id })
      .populate('plan')
      .sort({ createdAt: -1 });

    res.json({ subscription });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/subscribe', [
  auth,
  body('planId').isMongoId(),
  body('billingCycle').isIn(['monthly', 'yearly'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { planId, billingCycle } = req.body;

    const plan = await MembershipPlan.findById(planId);
    if (!plan) {
      return res.status(404).json({ message: 'Plan not found' });
    }

    const existingSubscription = await Subscription.findOne({
      user: req.user._id,
      status: { $in: ['active', 'trialing'] }
    });

    if (existingSubscription) {
      return res.status(400).json({ message: 'User already has an active subscription' });
    }

    const currentPeriodStart = new Date();
    const currentPeriodEnd = new Date();
    currentPeriodEnd.setMonth(
      currentPeriodEnd.getMonth() + (billingCycle === 'yearly' ? 12 : 1)
    );

    const subscription = new Subscription({
      user: req.user._id,
      plan: planId,
      status: 'active',
      billingCycle,
      currentPeriodStart,
      currentPeriodEnd
    });

    await subscription.save();

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        membershipType: plan.type,
        membershipStatus: 'active',
        membershipStartDate: currentPeriodStart,
        membershipEndDate: currentPeriodEnd
      },
      { new: true }
    );

    res.status(201).json({
      message: 'Subscription created successfully',
      subscription: await subscription.populate('plan')
    });
  } catch (error) {
    console.error('Subscribe error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/cancel-subscription', auth, async (req, res) => {
  try {
    const subscription = await Subscription.findOne({
      user: req.user._id,
      status: { $in: ['active', 'trialing'] }
    });

    if (!subscription) {
      return res.status(404).json({ message: 'No active subscription found' });
    }

    subscription.cancelAtPeriodEnd = true;
    await subscription.save();

    res.json({
      message: 'Subscription will be cancelled at the end of the current billing period',
      subscription
    });
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/subscription-history', auth, async (req, res) => {
  try {
    const subscriptions = await Subscription.find({ user: req.user._id })
      .populate('plan')
      .sort({ createdAt: -1 });

    res.json({ subscriptions });
  } catch (error) {
    console.error('Get subscription history error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/admin/subscriptions', [auth, authorize('admin')], async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const subscriptions = await Subscription.find()
      .populate('user', 'firstName lastName email')
      .populate('plan')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Subscription.countDocuments();

    res.json({
      subscriptions,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get admin subscriptions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/admin/subscriptions/:id', [
  auth,
  authorize('admin')
], async (req, res) => {
  try {
    const subscription = await Subscription.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('user').populate('plan');

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    if (req.body.status) {
      await User.findByIdAndUpdate(subscription.user._id, {
        membershipStatus: req.body.status === 'active' ? 'active' : 'inactive'
      });
    }

    res.json({ subscription });
  } catch (error) {
    console.error('Update subscription error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;