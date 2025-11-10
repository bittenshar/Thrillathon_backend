// ticket.model.js (MongoDB version)
const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
  ticketId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['reserved', 'confirmed', 'cancelled', 'used', 'expired'],
    default: 'reserved',
    index: true
  },
  ticketType: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  purchaseDate: {
    type: Date,
    default: Date.now
  },
  validUntil: {
    type: Date,
    required: true
  },
  qrCode: {
    type: String
  },
  usedAt: {
    type: Date
  },
  cancellationReason: {
    type: String
  },
  refundStatus: {
    type: String,
    enum: ['none', 'pending', 'completed', 'rejected'],
    default: 'none'
  },
  additionalInfo: {
    seatNumber: String,
    specialRequirements: String,
    dietary: String
  },
  metadata: {
    type: Map,
    of: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
ticketSchema.index({ eventId: 1, status: 1 });
ticketSchema.index({ userId: 1, status: 1 });
ticketSchema.index({ validUntil: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Virtual populate
ticketSchema.virtual('event', {
  ref: 'Event',
  localField: 'eventId',
  foreignField: '_id',
  justOne: true
});

ticketSchema.virtual('user', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true
});

// Instance methods
ticketSchema.methods.cancel = async function(reason) {
  this.status = 'cancelled';
  this.cancellationReason = reason;
  return await this.save();
};

ticketSchema.methods.use = async function() {
  if (this.status !== 'confirmed') {
    throw new Error('Ticket must be confirmed before use');
  }
  this.status = 'used';
  this.usedAt = new Date();
  return await this.save();
};

ticketSchema.methods.confirm = async function() {
  if (this.status !== 'reserved') {
    throw new Error('Only reserved tickets can be confirmed');
  }
  this.status = 'confirmed';
  return await this.save();
};

// Static methods
ticketSchema.statics.getByStatus = async function(status) {
  const query = status === 'all' ? {} : { status };
  return await this.find(query)
    .populate('event')
    .populate('user', '-password')
    .sort('-createdAt');
};

ticketSchema.statics.getByEvent = async function(eventId) {
  return await this.find({ eventId })
    .populate('user', '-password')
    .sort('-createdAt');
};

ticketSchema.statics.getByUser = async function(userId) {
  return await this.find({ userId })
    .populate('event')
    .sort('-createdAt');
};

ticketSchema.statics.getActiveTickets = async function(userId, eventId) {
  return await this.find({
    userId,
    eventId,
    status: { $in: ['reserved', 'confirmed'] }
  });
};

// Pre-save middleware
ticketSchema.pre('save', async function(next) {
  if (this.isNew) {
    // Generate ticketId if not provided
    if (!this.ticketId) {
      this.ticketId = 'TKT' + Date.now().toString(36).toUpperCase() + 
                     Math.random().toString(36).substring(2, 7).toUpperCase();
    }
    
    // Generate QR code if not provided
    if (!this.qrCode) {
      this.qrCode = `${this.ticketId}-${this.eventId}-${this.userId}`;
      // In production, you might want to use a proper QR code generation library
    }
  }
  next();
});

const Ticket = mongoose.model('Ticket', ticketSchema);

module.exports = Ticket;