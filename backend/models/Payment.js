const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  currency: {
    type: String,
    default: 'USD'
  },
  type: {
    type: String,
    enum: ['subscription', 'course', 'mentoring', 'one-time'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['stripe', 'paypal', 'mercadopago', 'payu', 'wompi'],
    required: true
  },
  paymentIntentId: String,
  subscriptionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subscription'
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  },
  mentoringSessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MentoringSession'
  },
  metadata: {
    invoiceId: String,
    receiptUrl: String,
    description: String
  },
  refund: {
    amount: Number,
    reason: String,
    refundedAt: Date,
    refundId: String
  }
}, {
  timestamps: true
});

const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true
  },
  description: String,
  type: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },
  value: {
    type: Number,
    required: true
  },
  minimumAmount: Number,
  usageLimit: {
    type: Number,
    default: null
  },
  usedCount: {
    type: Number,
    default: 0
  },
  validFrom: Date,
  validUntil: Date,
  applicableFor: {
    type: String,
    enum: ['all', 'subscription', 'course', 'mentoring'],
    default: 'all'
  },
  specificItems: [{
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'applicableFor'
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

const Payment = mongoose.model('Payment', paymentSchema);
const Coupon = mongoose.model('Coupon', couponSchema);

module.exports = { Payment, Coupon };