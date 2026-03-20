const mongoose = require('mongoose');

const mobileNotificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  body: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['system', 'announcement', 'booking', 'service-request', 'concern', 'auth'],
    default: 'system'
  },
  category: {
    type: String,
    default: ''
  },
  relatedModel: {
    type: String,
    default: ''
  },
  relatedId: {
    type: String,
    default: ''
  },
  actionUrl: {
    type: String,
    default: ''
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

mobileNotificationSchema.index({ userId: 1, createdAt: -1 });
mobileNotificationSchema.index({ userId: 1, isRead: 1 });

module.exports = mongoose.model('MobileNotification', mobileNotificationSchema);
