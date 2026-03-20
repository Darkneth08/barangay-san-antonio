const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true 
  },
  email: { 
    type: String, 
    required: true 
  },
  subject: {
    type: String,
    default: 'General Inquiry'
  },
  phone: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    enum: ['general-inquiry', 'complaint', 'concern', 'report'],
    default: 'general-inquiry'
  },
  concernType: {
    type: String,
    default: 'general'
  },
  message: { 
    type: String, 
    required: true 
  },
  trackingCode: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['submitted', 'in-review', 'responded', 'resolved', 'closed'],
    default: 'submitted'
  },
  adminResponse: {
    type: String,
    default: ''
  },
  adminRespondedAt: {
    type: Date,
    default: null
  },
  attachments: {
    type: [{
      fileName: { type: String, default: '' },
      filePath: { type: String, default: '' },
      uploadedAt: { type: Date, default: Date.now }
    }],
    default: []
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  date: { 
    type: Date, 
    default: Date.now 
  },
  isRead: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

module.exports = mongoose.model('Contact', contactSchema);
