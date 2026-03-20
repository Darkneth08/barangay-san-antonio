const mongoose = require('mongoose');

const officialSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true 
  },
  position: { 
    type: String, 
    required: true 
  },
  photo: { 
    type: String,
    default: 'default-official.jpg'
  },
  order: { 
    type: Number, 
    default: 0 
  }
});

module.exports = mongoose.model('Official', officialSchema);