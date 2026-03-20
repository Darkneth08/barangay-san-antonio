require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('📦 Connected to MongoDB');

    const existingAdmin = await User.findOne({ username: 'admin' });
    if (existingAdmin) {
      console.log('⚠️ Admin user already exists!');
      console.log('Username: admin');
      process.exit(0);
    }

    const admin = new User({
      username: 'admin',
      password: 'admin123'
    });

    await admin.save();
    console.log('✅ Admin user created successfully!');
    console.log('-----------------------------------');
    console.log('Username: admin');
    console.log('Password: admin123');
    console.log('-----------------------------------');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

createAdmin();
