const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema({
  fileName: { type: String, default: '' },
  filePath: { type: String, default: '' },
  uploadedAt: { type: Date, default: Date.now }
}, { _id: false });

const timelineSchema = new mongoose.Schema({
  action: { type: String, default: '' },
  actorName: { type: String, default: '' },
  note: { type: String, default: '' },
  at: { type: Date, default: Date.now }
}, { _id: false });

const emergencyReportSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reportCode: {
    type: String,
    required: true,
    unique: true
  },
  emergencyType: {
    type: String,
    enum: ['fire', 'crime', 'medical', 'disaster', 'rescue', 'other'],
    required: true
  },
  title: {
    type: String,
    required: true
  },
  details: {
    type: String,
    required: true
  },
  locationLabel: {
    type: String,
    required: true
  },
  contactNumber: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['submitted', 'dispatched', 'in-progress', 'resolved', 'cancelled'],
    default: 'submitted'
  },
  priority: {
    type: String,
    enum: ['critical', 'urgent', 'standard'],
    default: 'urgent'
  },
  attachments: {
    type: [attachmentSchema],
    default: []
  },
  adminResponse: {
    type: String,
    default: ''
  },
  respondedAt: {
    type: Date,
    default: null
  },
  resolvedAt: {
    type: Date,
    default: null
  },
  timeline: {
    type: [timelineSchema],
    default: []
  }
}, { timestamps: true });

emergencyReportSchema.index({ userId: 1, createdAt: -1 });
emergencyReportSchema.index({ status: 1, createdAt: -1 });
emergencyReportSchema.index({ emergencyType: 1, createdAt: -1 });

module.exports = mongoose.model('EmergencyReport', emergencyReportSchema);
