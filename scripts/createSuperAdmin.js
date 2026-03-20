require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function createSuperAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('📦 Connected to MongoDB');

    // Check if super admin already exists
    const existingSuperAdmin = await User.findOne({ role: 'super-admin' });
    if (existingSuperAdmin) {
      console.log('⚠️ Super Admin already exists!');
      console.log('-----------------------------------');
      console.log('📝 Super Admin Details:');
      console.log('   Username:', existingSuperAdmin.username);
      console.log('   Email:', existingSuperAdmin.email);
      console.log('   Full Name:', existingSuperAdmin.fullName);
      console.log('-----------------------------------');
      process.exit(0);
    }

    // Create super admin
    const superAdmin = new User({
      username: 'superadmin',
      password: 'SuperAdmin123',
      email: 'superadmin@barangaysanantonio.gov.ph',
      fullName: 'Super Administrator',
      role: 'super-admin',
      isActive: true,
      contactNumber: '09171234567',
      address: 'Barangay San Antonio'
    });

    await superAdmin.save();
    console.log('✅ Super Admin created successfully!');
    console.log('-----------------------------------');
    console.log('📝 Super Admin Credentials:');
    console.log('   Username: superadmin');
    console.log('   Password: SuperAdmin123');
    console.log('   Email: superadmin@barangaysanantonio.gov.ph');
    console.log('-----------------------------------');
    console.log('⚠️  Please change the password after first login!');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
    process.exit(0);
  }
}

createSuperAdmin();