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

const documentRequestSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  requestCode: {
    type: String,
    required: true,
    unique: true
  },
  documentType: {
    type: String,
    enum: ['barangay-clearance', 'certificate-of-residency', 'indigency', 'business-clearance'],
    required: true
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
  address: {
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
  deliveryMode: {
    type: String,
    enum: ['pickup', 'download'],
    default: 'pickup'
  },
  requirementsSnapshot: {
    type: String,
    default: ''
  },
  uploadedDocuments: {
    type: [attachmentSchema],
    default: []
  },
  generatedFile: {
    fileName: { type: String, default: '' },
    filePath: { type: String, default: '' },
    uploadedAt: { type: Date, default: null }
  },
  status: {
    type: String,
    enum: ['submitted', 'in-review', 'approved', 'rejected', 'ready-for-release', 'completed', 'cancelled'],
    default: 'submitted'
  },
  adminResponse: {
    type: String,
    default: ''
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  approvedAt: {
    type: Date,
    default: null
  },
  releasedAt: {
    type: Date,
    default: null
  },
  timeline: {
    type: [timelineSchema],
    default: []
  }
}, { timestamps: true });

documentRequestSchema.index({ userId: 1, createdAt: -1 });
documentRequestSchema.index({ status: 1, createdAt: -1 });
documentRequestSchema.index({ documentType: 1, createdAt: -1 });

module.exports = mongoose.model('DocumentRequest', documentRequestSchema);
