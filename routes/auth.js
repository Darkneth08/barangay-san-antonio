const express = require('express');
const router = express.Router();
const User = require('../models/User');

// Registration page
router.get('/register', (req, res) => {
  if (req.session.user) {
    return res.redirect('/');
  }
  res.render('register', {
    error: null,
    success: null,
    title: 'Register - Barangay San Antonio'
  });
});

// Registration post
router.post('/register', async (req, res) => {
  try {
    const { username, password, confirmPassword, email, fullName, contactNumber, address } = req.body;

    // Validation
    if (password !== confirmPassword) {
      return res.render('register', {
        error: 'Passwords do not match',
        success: null,
        title: 'Register - Barangay San Antonio'
      });
    }

    if (password.length < 8) {
      return res.render('register', {
        error: 'Password must be at least 8 characters long',
        success: null,
        title: 'Register - Barangay San Antonio'
      });
    }

    // Check if user exists
    const existingUser = await User.findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.render('register', {
        error: 'Username or email already exists',
        success: null,
        title: 'Register - Barangay San Antonio'
      });
    }

    // Create new user (default role is 'user')
    const newUser = new User({
      username,
      password,
      email,
      fullName,
      contactNumber: contactNumber || '',
      address: address || '',
      role: 'user',
      isActive: true
    });

    await newUser.save();

    res.render('register', {
      error: null,
      success: 'Registration successful! You can now login.',
      title: 'Register - Barangay San Antonio'
    });

  } catch (err) {
    console.error(err);
    res.status(500).render('register', {
      error: 'Server error. Please try again.',
      success: null,
      title: 'Register - Barangay San Antonio'
    });
  }
});

module.exports = router;