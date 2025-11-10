// phone-otp.model.js (MongoDB version)
const mongoose = require('mongoose');

const phoneOtpSchema = new mongoose.Schema({
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    index: true
  },
  otp: {
    type: String,
    required: [true, 'OTP is required']
  },
  purpose: {
    type: String,
    enum: ['signup', 'login', 'reset', 'verify'],
    required: [true, 'Purpose is required']
  },
  verified: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0
  },
  maxAttempts: {
    type: Number,
    default: 3
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  meta: {
    username: String,
    fullName: String,
    userId: String
  }
}, {
  timestamps: true
});

// Indexes for performance
phoneOtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 900 }); // Auto-delete after 15 minutes
phoneOtpSchema.index({ phone: 1, purpose: 1 });

// Instance methods
phoneOtpSchema.methods.isExpired = function() {
  return Date.now() >= this.expiresAt;
};

phoneOtpSchema.methods.incrementAttempts = async function() {
  this.attempts += 1;
  await this.save();
  return this.attempts >= this.maxAttempts;
};

phoneOtpSchema.methods.verify = async function(inputOtp) {
  if (this.isExpired()) {
    throw new Error('OTP has expired');
  }

  if (this.attempts >= this.maxAttempts) {
    throw new Error('Maximum attempts exceeded');
  }

  const isMatch = this.otp === inputOtp;
  
  if (!isMatch) {
    await this.incrementAttempts();
    throw new Error('Invalid OTP');
  }

  this.verified = true;
  await this.save();
  return true;
};

// Static methods
phoneOtpSchema.statics.generateOtp = function() {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

phoneOtpSchema.statics.createNew = async function(phone, purpose, meta = {}) {
  // Remove any existing unverified OTPs for this phone and purpose
  await this.deleteMany({
    phone,
    purpose,
    verified: false
  });

  const otp = this.generateOtp();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  const newOtp = await this.create({
    phone,
    otp,
    purpose,
    expiresAt,
    meta
  });

  return {
    id: newOtp._id,
    otp: otp // Only return OTP in development environment
  };
};

phoneOtpSchema.statics.findValidOtp = async function(phone, purpose) {
  return this.findOne({
    phone,
    purpose,
    verified: false,
    expiresAt: { $gt: new Date() }
  }).sort({ createdAt: -1 });
};

// Clean up expired OTPs
phoneOtpSchema.statics.cleanup = async function() {
  await this.deleteMany({
    $or: [
      { expiresAt: { $lt: new Date() } },
      { verified: true, createdAt: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
    ]
  });
};

const PhoneOtp = mongoose.model('PhoneOtp', phoneOtpSchema);

// Schedule cleanup every hour
if (process.env.NODE_ENV === 'production') {
  setInterval(() => {
    PhoneOtp.cleanup().catch(console.error);
  }, 60 * 60 * 1000);
}

module.exports = PhoneOtp;