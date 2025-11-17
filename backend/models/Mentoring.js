const mongoose = require('mongoose');

const mentoringSessionSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: String,
  description: String,
  scheduledDate: {
    type: Date,
    required: true
  },
  duration: {
    type: Number,
    default: 60,
    required: true
  },
  status: {
    type: String,
    enum: ['scheduled', 'completed', 'canceled', 'no-show'],
    default: 'scheduled'
  },
  type: {
    type: String,
    enum: ['video-call', 'phone', 'in-person'],
    default: 'video-call'
  },
  meetingUrl: String,
  notes: {
    mentor: String,
    student: String
  },
  rating: {
    score: {
      type: Number,
      min: 1,
      max: 5
    },
    feedback: String
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'refunded', 'free'],
    default: 'pending'
  },
  price: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

const mentorAvailabilitySchema = new mongoose.Schema({
  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  dayOfWeek: {
    type: Number,
    min: 0,
    max: 6,
    required: true
  },
  startTime: {
    type: String,
    required: true
  },
  endTime: {
    type: String,
    required: true
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const mentorProfileSchema = new mongoose.Schema({
  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  specializations: [String],
  experience: String,
  education: String,
  hourlyRate: {
    type: Number,
    default: 0
  },
  availability: [mentorAvailabilitySchema],
  rating: {
    average: {
      type: Number,
      default: 0
    },
    count: {
      type: Number,
      default: 0
    }
  },
  totalSessions: {
    type: Number,
    default: 0
  },
  isAcceptingNewStudents: {
    type: Boolean,
    default: true
  },
  bio: String,
  languages: [String]
}, {
  timestamps: true
});

const MentoringSession = mongoose.model('MentoringSession', mentoringSessionSchema);
const MentorProfile = mongoose.model('MentorProfile', mentorProfileSchema);

module.exports = { MentoringSession, MentorProfile };