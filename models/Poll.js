const mongoose = require('mongoose');

const pollOptionSchema = new mongoose.Schema({
  optionId: {
    type: String,
    required: true
  },
  label: {
    type: String,
    required: true
  }
}, { _id: false });

const pollVoteSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  optionId: {
    type: String,
    required: true
  },
  votedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const pollSchema = new mongoose.Schema({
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
    default: 'community'
  },
  options: {
    type: [pollOptionSchema],
    default: []
  },
  votes: {
    type: [pollVoteSchema],
    default: []
  },
  isPublished: {
    type: Boolean,
    default: false
  },
  allowMultiple: {
    type: Boolean,
    default: false
  },
  closesAt: {
    type: Date,
    default: null
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

pollSchema.index({ isPublished: 1, closesAt: 1 });

module.exports = mongoose.model('Poll', pollSchema);
