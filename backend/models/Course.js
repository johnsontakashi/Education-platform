const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: String,
  videoUrl: String,
  videoProvider: {
    type: String,
    enum: ['vimeo', 'youtube', 'jwplayer', 'self-hosted'],
    default: 'self-hosted'
  },
  videoDuration: Number,
  materials: [{
    title: String,
    url: String,
    type: {
      type: String,
      enum: ['pdf', 'doc', 'video', 'audio', 'link']
    }
  }],
  order: {
    type: Number,
    required: true
  },
  isPreview: {
    type: Boolean,
    default: false
  },
  requiredMembership: {
    type: String,
    enum: ['basic', 'premium', 'vip'],
    default: 'basic'
  }
}, {
  timestamps: true
});

const moduleSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: String,
  lessons: [lessonSchema],
  order: {
    type: Number,
    required: true
  }
}, {
  timestamps: true
});

const courseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: String,
  shortDescription: String,
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  thumbnail: String,
  category: {
    type: String,
    required: true
  },
  tags: [String],
  modules: [moduleSchema],
  price: {
    type: Number,
    default: 0
  },
  requiredMembership: {
    type: String,
    enum: ['basic', 'premium', 'vip'],
    default: 'basic'
  },
  difficulty: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    default: 'beginner'
  },
  estimatedDuration: Number,
  isPublished: {
    type: Boolean,
    default: false
  },
  enrolledCount: {
    type: Number,
    default: 0
  },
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
  liveSessionSchedule: {
    isLive: Boolean,
    scheduledDate: Date,
    meetingUrl: String,
    recordingUrl: String
  }
}, {
  timestamps: true
});

courseSchema.virtual('totalLessons').get(function() {
  return this.modules.reduce((total, module) => total + module.lessons.length, 0);
});

courseSchema.virtual('totalDuration').get(function() {
  return this.modules.reduce((total, module) => 
    total + module.lessons.reduce((lessonTotal, lesson) => 
      lessonTotal + (lesson.videoDuration || 0), 0), 0);
});

module.exports = mongoose.model('Course', courseSchema);