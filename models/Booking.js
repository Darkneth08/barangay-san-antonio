const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  fullName: {
    type: String,
    required: true
  },
  contactNumber: {
    type: String,
    default: ''
  },
  bookingEmail: {
    type: String,
    default: ''
  },
  facilityType: {
    type: String,
    enum: ['vehicle', 'basketball_gym'],
    required: true
  },
  bookingDate: {
    type: Date,
    required: true
  },
  startTime: {
    type: String,
    required: true
  },
  endTime: {
    type: String,
    required: true
  },
  purpose: {
    type: String,
    required: true
  },
  vehicleType: {
    type: String,
    default: ''
  },
  vehicleName: {
    type: String,
    default: ''
  },
  gymName: {
    type: String,
    default: ''
  },
  pickupLocation: {
    type: String,
    default: ''
  },
  destination: {
    type: String,
    default: ''
  },
  driverName: {
    type: String,
    default: ''
  },
  driverId: {
    type: String,
    default: ''
  },
  driverContact: {
    type: String,
    default: ''
  },
  driverEmail: {
    type: String,
    default: ''
  },
  driverLicense: {
    type: String,
    default: ''
  },
  driverExperience: {
    type: String,
    default: ''
  },
  ratePerHour: {
    type: Number,
    default: 0
  },
  estimatedHours: {
    type: Number,
    default: 0
  },
  estimatedAmount: {
    type: Number,
    default: 0
  },
  teamName: {
    type: String,
    default: ''
  },
  playersCount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'cancelled', 'completed'],
    default: 'pending'
  },
  adminRemarks: {
    type: String,
    default: ''
  }
}, { timestamps: true });

bookingSchema.index({ facilityType: 1, vehicleType: 1, bookingDate: 1, startTime: 1, endTime: 1, status: 1 });
bookingSchema.index({ facilityType: 1, gymName: 1, bookingDate: 1, startTime: 1, endTime: 1, status: 1 });
bookingSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
