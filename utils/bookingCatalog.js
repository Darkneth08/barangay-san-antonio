const { VEHICLE_OPTIONS, GYM_OPTIONS } = require('../config/bookingOptions');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeDrivers = (drivers) => {
  if (!Array.isArray(drivers)) return [];
  return drivers
    .filter((driver) => driver && typeof driver === 'object')
    .map((driver) => ({
      id: String(driver.id || '').trim(),
      fullName: String(driver.fullName || '').trim(),
      contactNumber: String(driver.contactNumber || '').trim(),
      email: String(driver.email || '').trim().toLowerCase(),
      licenseNumber: String(driver.licenseNumber || '').trim(),
      experienceYears: toNumber(driver.experienceYears, 0),
      vehicleType: String(driver.vehicleType || '').trim(),
      ratePerHour: toNumber(driver.ratePerHour, 0),
      isActive: driver.isActive !== false
    }));
};

const buildVehicleCatalog = (drivers = []) => {
  const normalizedDrivers = normalizeDrivers(drivers);

  const vehicles = Object.values(VEHICLE_OPTIONS).map((vehicle) => {
    const assignedDriver = normalizedDrivers.find(
      (driver) => driver.vehicleType === vehicle.code && driver.isActive
    );

    if (!assignedDriver) {
      return {
        ...vehicle,
        driverId: '',
        driverEmail: ''
      };
    }

    return {
      ...vehicle,
      driverId: assignedDriver.id,
      driverName: assignedDriver.fullName || vehicle.driverName,
      driverContact: assignedDriver.contactNumber || vehicle.driverContact,
      driverEmail: assignedDriver.email || '',
      driverLicense: assignedDriver.licenseNumber || vehicle.driverLicense,
      driverExperience: assignedDriver.experienceYears > 0
        ? `${assignedDriver.experienceYears} years`
        : vehicle.driverExperience,
      ratePerHour: assignedDriver.ratePerHour > 0
        ? assignedDriver.ratePerHour
        : toNumber(vehicle.ratePerHour, 0)
    };
  });

  const vehicleMap = vehicles.reduce((acc, vehicle) => {
    acc[vehicle.code] = vehicle;
    return acc;
  }, {});

  const gyms = Object.values(GYM_OPTIONS);
  const gymMap = gyms.reduce((acc, gym) => {
    acc[gym.code] = gym;
    return acc;
  }, {});

  return { vehicles, vehicleMap, gyms, gymMap };
};

module.exports = {
  buildVehicleCatalog,
  normalizeDrivers
};
