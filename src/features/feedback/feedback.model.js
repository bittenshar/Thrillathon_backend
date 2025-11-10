// feedback.model.js (MongoDB version)
const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
  feedbackId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    index: true
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  content: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  category: {
    type: String,
    enum: ['general', 'venue', 'organization', 'content', 'staff', 'other'],
    default: 'general'
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'archived'],
    default: 'pending'
  },
  visibility: {
    type: String,
    enum: ['public', 'private', 'anonymous'],
    default: 'public'
  },
  response: {
    content: String,
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin'
    },
    respondedAt: Date
  },
  media: [{
    type: {
      type: String,
      enum: ['image', 'video']
    },
    url: String,
    caption: String
  }],
  tags: [{
    type: String
  }],
  helpful: {
    count: {
      type: Number,
      default: 0
    },
    users: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }]
  },
  reported: {
    count: {
      type: Number,
      default: 0
    },
    reasons: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      reason: String,
      date: {
        type: Date,
        default: Date.now
      }
    }]
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
feedbackSchema.index({ eventId: 1, rating: -1 });
feedbackSchema.index({ userId: 1, createdAt: -1 });
feedbackSchema.index({ status: 1, visibility: 1 });

// Virtual populate
feedbackSchema.virtual('user', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true
});

feedbackSchema.virtual('event', {
  ref: 'Event',
  localField: 'eventId',
  foreignField: '_id',
  justOne: true
});

// Instance methods
feedbackSchema.methods.approve = async function() {
  this.status = 'approved';
  return await this.save();
};

feedbackSchema.methods.reject = async function() {
  this.status = 'rejected';
  return await this.save();
};

feedbackSchema.methods.archive = async function() {
  this.status = 'archived';
  return await this.save();
};

feedbackSchema.methods.respond = async function(content, adminId) {
  this.response = {
    content,
    respondedBy: adminId,
    respondedAt: new Date()
  };
  return await this.save();
};

feedbackSchema.methods.markHelpful = async function(userId) {
  if (!this.helpful.users.includes(userId)) {
    this.helpful.users.push(userId);
    this.helpful.count += 1;
    await this.save();
  }
  return this.helpful.count;
};

feedbackSchema.methods.report = async function(userId, reason) {
  if (!this.reported.reasons.find(r => r.userId.equals(userId))) {
    this.reported.reasons.push({ userId, reason });
    this.reported.count += 1;
    await this.save();
  }
  return this.reported.count;
};

// Static methods
feedbackSchema.statics.getByEvent = async function(eventId) {
  return await this.find({ eventId, status: 'approved', visibility: 'public' })
    .populate('user', 'username')
    .sort('-createdAt');
};

feedbackSchema.statics.getByUser = async function(userId) {
  return await this.find({ userId })
    .populate('event', 'title')
    .sort('-createdAt');
};

feedbackSchema.statics.getStats = async function(eventId) {
  return await this.aggregate([
    { $match: { eventId: mongoose.Types.ObjectId(eventId) } },
    {
      $group: {
        _id: null,
        averageRating: { $avg: '$rating' },
        totalCount: { $sum: 1 },
        ratingDistribution: {
          $push: {
            rating: '$rating',
            count: 1
          }
        }
      }
    }
  ]);
};

// Pre-save middleware
feedbackSchema.pre('save', function(next) {
  if (this.isNew && !this.feedbackId) {
    this.feedbackId = 'FB' + Date.now().toString(36).toUpperCase() + 
                     Math.random().toString(36).substring(2, 7).toUpperCase();
  }
  next();
});

const Feedback = mongoose.model('Feedback', feedbackSchema);

module.exports = Feedback;