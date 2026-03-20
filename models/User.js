const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  username: { 
    type: String, 
    required: true, 
    unique: true 
  },
  password: { 
    type: String, 
    required: true 
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  fullName: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: [
      'super-admin',
      'admin',
      'treasurer',
      'assistant-treasurer',
      'secretary',
      'assistant-secretary',
      'user'
    ],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  profileImage: {
    type: String,
    default: 'default-user.jpg'
  },
  contactNumber: {
    type: String,
    default: ''
  },
  address: {
    type: String,
    default: ''
  },
  mustChangePassword: {
    type: Boolean,
    default: false
  },
  passwordResetToken: {
    type: String,
    default: null
  },
  passwordResetExpiresAt: {
    type: Date,
    default: null
  },
  emailVerified: {
    type: Boolean,
    default: true
  },
  emailVerificationCodeHash: {
    type: String,
    default: null
  },
  emailVerificationExpiresAt: {
    type: Date,
    default: null
  },
  mobileAccessTokenHash: {
    type: String,
    default: null
  },
  mobileAccessTokenIssuedAt: {
    type: Date,
    default: null
  },
  mobileAccessTokenExpiresAt: {
    type: Date,
    default: null
  },
  mobileWebHandoffTokenHash: {
    type: String,
    default: null
  },
  mobileWebHandoffExpiresAt: {
    type: Date,
    default: null
  },
  lastMobileLogin: {
    type: Date,
    default: null
  },
  lastAnnouncementReadAt: {
    type: Date,
    default: null
  },
  mobilePasswordResetCodeHash: {
    type: String,
    default: null
  },
  mobilePasswordResetExpiresAt: {
    type: Date,
    default: null
  },
  acceptedPrivacyAt: {
    type: Date,
    default: null
  },
  acceptedTermsAt: {
    type: Date,
    default: null
  },
  consentVersion: {
    type: String,
    default: ''
  },
  mobilePushTokens: {
    type: [{
      token: { type: String, default: '' },
      platform: { type: String, default: '' },
      deviceName: { type: String, default: '' },
      permissionStatus: { type: String, default: '' },
      updatedAt: { type: Date, default: Date.now }
    }],
    default: []
  },
  residentIdNumber: {
    type: String,
    default: '',
    index: true
  },
  residentDigitalCode: {
    type: String,
    default: ''
  },
  residentIdIssuedAt: {
    type: Date,
    default: null
  }
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Update timestamp on save
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
