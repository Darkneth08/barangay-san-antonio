const User = require('../models/User');

const DEFAULT_CORE_USERS = [
  {
    username: process.env.DEFAULT_SUPER_ADMIN_USERNAME || 'superadmin',
    password: process.env.DEFAULT_SUPER_ADMIN_PASSWORD || 'SuperAdmin123',
    email: process.env.DEFAULT_SUPER_ADMIN_EMAIL || 'superadmin@barangaysanantonio.gov.ph',
    fullName: 'Super Administrator',
    role: 'super-admin',
    contactNumber: '09171234567',
    address: 'Barangay San Antonio Hall'
  },
  {
    username: process.env.DEFAULT_ADMIN_USERNAME || 'admin',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'Admin123',
    email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@barangaysanantonio.gov.ph',
    fullName: 'Admin User',
    role: 'admin',
    contactNumber: '09171234568',
    address: 'Barangay San Antonio Hall'
  },
  {
    username: process.env.DEFAULT_TREASURER_USERNAME || 'treasurer',
    password: process.env.DEFAULT_TREASURER_PASSWORD || 'Treasurer123',
    email: process.env.DEFAULT_TREASURER_EMAIL || 'treasurer@barangaysanantonio.gov.ph',
    fullName: 'Treasurer User',
    role: 'treasurer',
    contactNumber: '09171234569',
    address: 'Barangay San Antonio Hall'
  },
  {
    username: process.env.DEFAULT_SECRETARY_USERNAME || 'secretary',
    password: process.env.DEFAULT_SECRETARY_PASSWORD || 'Secretary123',
    email: process.env.DEFAULT_SECRETARY_EMAIL || 'secretary@barangaysanantonio.gov.ph',
    fullName: 'Secretary User',
    role: 'secretary',
    contactNumber: '09171234570',
    address: 'Barangay San Antonio Hall'
  },
  {
    username: process.env.DEFAULT_PUBLIC_USERNAME || 'publicuser',
    password: process.env.DEFAULT_PUBLIC_PASSWORD || 'PublicUser123',
    email: process.env.DEFAULT_PUBLIC_EMAIL || 'publicuser@barangaysanantonio.gov.ph',
    fullName: 'Public User',
    role: 'user',
    contactNumber: '09171234571',
    address: 'Barangay San Antonio'
  }
];

const ensureDefaultUsers = async () => {
  const results = [];

  for (const account of DEFAULT_CORE_USERS) {
    const existing = await User.findOne({
      $or: [
        { username: account.username },
        { email: account.email }
      ]
    });

    if (existing) {
      results.push({
        username: existing.username,
        role: existing.role,
        created: false
      });
      continue;
    }

    const user = new User({
      username: account.username,
      password: account.password,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
      isActive: true,
      emailVerified: true,
      mustChangePassword: false,
      contactNumber: account.contactNumber,
      address: account.address
    });

    await user.save();

    results.push({
      username: user.username,
      role: user.role,
      created: true
    });
  }

  return results;
};

module.exports = {
  DEFAULT_CORE_USERS,
  ensureDefaultUsers
};
