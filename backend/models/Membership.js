const mongoose = require('mongoose');

const membershipPlanSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['basic', 'premium', 'vip'],
    required: true,
    unique: true
  },
  description: String,
  price: {
    monthly: {
      type: Number,
      required: true
    },
    yearly: {
      type: Number,
      required: true
    }
  },
  stripePriceId: {
    monthly: String,
    yearly: String
  },
  features: [{
    name: String,
    included: Boolean,
    limit: Number
  }],
  benefits: [String],
  courseAccess: {
    type: String,
    enum: ['limited', 'full', 'premium-only'],
    default: 'limited'
  },
  maxConcurrentSessions: {
    type: Number,
    default: 1
  },
  mentoringSessions: {
    included: {
      type: Number,
      default: 0
    },
    additional: {
      price: Number,
      duration: Number
    }
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const subscriptionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  plan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MembershipPlan',
    required: true
  },
  stripeSubscriptionId: String,
  status: {
    type: String,
    enum: ['active', 'canceled', 'past_due', 'unpaid', 'trialing'],
    required: true
  },
  billingCycle: {
    type: String,
    enum: ['monthly', 'yearly'],
    required: true
  },
  currentPeriodStart: Date,
  currentPeriodEnd: Date,
  cancelAtPeriodEnd: {
    type: Boolean,
    default: false
  },
  trialEnd: Date,
  paymentHistory: [{
    amount: Number,
    currency: String,
    status: String,
    paymentDate: Date,
    invoiceId: String
  }]
}, {
  timestamps: true
});

const MembershipPlan = mongoose.model('MembershipPlan', membershipPlanSchema);
const Subscription = mongoose.model('Subscription', subscriptionSchema);

module.exports = { MembershipPlan, Subscription };