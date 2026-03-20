const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true 
  },
  description: { 
    type: String, 
    required: true 
  },
  requirements: { 
    type: String,
    default: 'None'
  },
  category: {
    type: String,
    default: 'General'
  },
  fee: { 
    type: String,
    default: 'Free'
  },
  duration: {
    type: String,
    default: 'Same day'
  },
  officeLocation: {
    type: String,
    default: 'Barangay Hall Main Office'
  },
  whoCanApply: {
    type: String,
    default: 'All residents or authorized representatives'
  },
  formUrl: {
    type: String,
    default: ''
  },
  trackingInfo: {
    type: String,
    default: 'Visit or message the barangay office to follow up your request.'
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

module.exports = mongoose.model('Service', serviceSchema);
