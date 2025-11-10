// userEventRegistration.model.js (MongoDB version)
const mongoose = require('mongoose');

const userEventRegistrationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  registrationDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'attended'],
    default: 'pending'
  },
  ticketIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket'
  }],
  registrationType: {
    type: String,
    enum: ['regular', 'vip', 'early-bird', 'group'],
    required: true
  },
  numberOfTickets: {
    type: Number,
    required: true,
    min: 1
  },
  totalAmount: {
    type: Number,
    required: true
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['credit_card', 'debit_card', 'bank_transfer', 'wallet', 'other'],
    required: true
  },
  attendanceMarked: {
    type: Boolean,
    default: false
  },
  attendanceTime: Date,
  specialRequirements: String,
  notes: String,
  metadata: {
    type: Map,
    of: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes for better query performance
userEventRegistrationSchema.index({ userId: 1, eventId: 1 }, { unique: true });
userEventRegistrationSchema.index({ eventId: 1, status: 1 });
userEventRegistrationSchema.index({ userId: 1, status: 1 });

// Virtual populate
userEventRegistrationSchema.virtual('user', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true
});

userEventRegistrationSchema.virtual('event', {
  ref: 'Event',
  localField: 'eventId',
  foreignField: '_id',
  justOne: true
});

userEventRegistrationSchema.virtual('tickets', {
  ref: 'Ticket',
  localField: 'ticketIds',
  foreignField: '_id'
});

// Instance methods
userEventRegistrationSchema.methods.confirm = async function() {
  this.status = 'confirmed';
  return await this.save();
};

userEventRegistrationSchema.methods.cancel = async function() {
  this.status = 'cancelled';
  return await this.save();
};

userEventRegistrationSchema.methods.markAttendance = async function() {
  this.status = 'attended';
  this.attendanceMarked = true;
  this.attendanceTime = new Date();
  return await this.save();
};

// Static methods
userEventRegistrationSchema.statics.findByEvent = async function(eventId) {
  return await this.find({ eventId })
    .populate('user')
    .populate('tickets')
    .sort('-registrationDate');
};

userEventRegistrationSchema.statics.findByUser = async function(userId) {
  return await this.find({ userId })
    .populate('event')
    .populate('tickets')
    .sort('-registrationDate');
};

userEventRegistrationSchema.statics.getEventAttendance = async function(eventId) {
  return await this.aggregate([
    { $match: { eventId: mongoose.Types.ObjectId(eventId) } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalTickets: { $sum: '$numberOfTickets' }
      }
    }
  ]);
};

const UserEventRegistration = mongoose.model('UserEventRegistration', userEventRegistrationSchema);

module.exports = UserEventRegistration;