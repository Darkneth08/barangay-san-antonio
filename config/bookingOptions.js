const bookingOptions = require('./booking-options.json');

const VEHICLE_OPTIONS = bookingOptions.vehicles || {};
const GYM_OPTIONS = bookingOptions.gyms || {};

module.exports = {
  VEHICLE_OPTIONS,
  GYM_OPTIONS
};
