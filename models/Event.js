const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    default: ''
  },
  category: {
    type: String,
    enum: ['assembly', 'sports', 'medical', 'clean-up', 'meeting', 'training', 'community', 'other'],
    default: 'community'
  },
  location: {
    type: String,
    default: 'Barangay Hall'
  },
  startAt: {
    type: Date,
    required: true
  },
  endAt: {
    type: Date,
    default: null
  },
  isPublished: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  registrationEnabled: {
    type: Boolean,
    default: true
  },
  capacity: {
    type: Number,
    default: 0
  },
  registrationNotes: {
    type: String,
    default: ''
  },
  contactPerson: {
    type: String,
    default: ''
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

eventSchema.index({ isPublished: 1, startAt: 1 });
eventSchema.index({ category: 1, startAt: 1 });

module.exports = mongoose.model('Event', eventSchema);
