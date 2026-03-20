const mongoose = require('mongoose');

const serviceRequestSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true
  },
  requestCode: {
    type: String,
    required: true,
    unique: true
  },
  serviceName: {
    type: String,
    required: true
  },
  serviceCategory: {
    type: String,
    default: 'General'
  },
  fullName: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true
  },
  contactNumber: {
    type: String,
    default: ''
  },
  purpose: {
    type: String,
    required: true
  },
  details: {
    type: String,
    default: ''
  },
  requirementsSnapshot: {
    type: String,
    default: ''
  },
  uploadedDocuments: {
    type: [{
      fileName: { type: String, default: '' },
      filePath: { type: String, default: '' },
      uploadedAt: { type: Date, default: Date.now }
    }],
    default: []
  },
  status: {
    type: String,
    enum: ['pending', 'in-review', 'approved', 'rejected', 'completed', 'cancelled'],
    default: 'pending'
  },
  adminResponse: {
    type: String,
    default: ''
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  resolvedAt: {
    type: Date,
    default: null
  },
  timeline: {
    type: [{
      action: { type: String, default: '' },
      actorName: { type: String, default: '' },
      note: { type: String, default: '' },
      at: { type: Date, default: Date.now }
    }],
    default: []
  }
}, { timestamps: true });

serviceRequestSchema.index({ userId: 1, createdAt: -1 });
serviceRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema);
