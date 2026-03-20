const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const User = require('../models/User');
const Announcement = require('../models/Announcement');
const Official = require('../models/Official');
const Service = require('../models/Service');
const Contact = require('../models/Contact');
const Booking = require('../models/Booking');
const SystemSetting = require('../models/SystemSetting');
const { buildVehicleCatalog } = require('../utils/bookingCatalog');
const { isAuthenticated, hasRole } = require('../middlewares/roleAuth');

const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif/.test(path.extname(file.originalname).toLowerCase());
    if (!ok) return cb(new Error('Only images are allowed (jpeg, jpg, png, gif)'));
    cb(null, true);
  }
});

const userOnly = [isAuthenticated, hasRole(['user'])];

const normalizeDay = (dateString) => {
  const date = new Date(dateString);
  date.setHours(0, 0, 0, 0);
  return date;
};

const toMinutes = (time) => {
  const [hh, mm] = String(time || '').split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return -1;
  return hh * 60 + mm;
};

const hasOverlap = (startA, endA, startB, endB) => startA < endB && endA > startB;
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
const getDriverCatalog = async () => {
  const setting = await SystemSetting.findOne({ key: 'drivers_catalog' }).lean();
  return Array.isArray(setting && setting.value) ? setting.value : [];
};

const getBookingCatalog = async () => {
  const drivers = await getDriverCatalog();
  return buildVehicleCatalog(drivers);
};

router.get('/dashboard', ...userOnly, async (req, res) => {
  try {
    const [announcements, officials, services, messagesCount, bookingsCount, pendingBookings, messages] = await Promise.all([
      Announcement.find().sort({ date: -1 }).limit(5),
      Official.find().sort({ order: 1 }).limit(4),
      Service.find().limit(4),
      Contact.countDocuments({ userId: req.session.user.id }),
      Booking.countDocuments({ userId: req.session.user.id }),
      Booking.countDocuments({ userId: req.session.user.id, status: 'pending' }),
      Contact.find({ userId: req.session.user.id }).sort({ date: -1 }).limit(4)
    ]);

    res.render('user/dashboard', {
      announcements,
      officials,
      services,
      messagesCount,
      messages,
      announcementsRead: 0,
      bookingsCount,
      pendingBookings,
      documentsCount: bookingsCount,
      pendingDocuments: pendingBookings,
      title: 'User Dashboard',
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/profile', ...userOnly, async (req, res) => {
  try {
    const profile = await User.findById(req.session.user.id);
    res.render('user/profile', {
      profile,
      title: 'My Profile',
      user: req.session.user,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/profile/update', ...userOnly, upload.single('profileImage'), async (req, res) => {
  try {
    const { fullName, email, contactNumber, address } = req.body;
    const updateData = { fullName, email, contactNumber, address };
    if (req.file) updateData.profileImage = req.file.filename;

    await User.findByIdAndUpdate(req.session.user.id, updateData);
    req.session.user.fullName = fullName;
    req.session.user.email = email;

    res.redirect('/user/profile?success=Profile updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/user/profile?error=Failed to update profile');
  }
});

router.post('/profile/change-password', ...userOnly, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (newPassword !== confirmPassword) {
      return res.redirect('/user/profile?error=Passwords do not match');
    }

    const user = await User.findById(req.session.user.id);
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      return res.redirect('/user/profile?error=Current password is incorrect');
    }

    user.password = newPassword;
    user.mustChangePassword = false;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    req.session.forcePasswordChange = false;
    res.redirect('/user/profile?success=Password changed successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/user/profile?error=Failed to change password');
  }
});

router.get('/announcements', ...userOnly, async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ date: -1 });
    res.render('user/announcements', {
      announcements,
      title: 'Announcements',
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/announcements/:id', ...userOnly, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return res.status(404).render('404', { title: 'Not Found', user: req.session.user });

    announcement.views = (announcement.views || 0) + 1;
    await announcement.save();

    const recentAnnouncements = await Announcement.find({ _id: { $ne: announcement._id } })
      .sort({ date: -1 })
      .limit(5);

    res.render('user/announcement-detail', {
      announcement,
      recentAnnouncements,
      title: announcement.title,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/announcements/:id/like', ...userOnly, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return res.status(404).json({ success: false, error: 'Announcement not found' });
    announcement.likes = (announcement.likes || 0) + 1;
    await announcement.save();
    res.json({ success: true, likes: announcement.likes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
});

router.get('/officials', ...userOnly, async (req, res) => {
  try {
    const officials = await Official.find().sort({ order: 1 });
    res.render('user/officials', {
      officials,
      title: 'Barangay Officials',
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/services', ...userOnly, async (req, res) => {
  try {
    const services = await Service.find();
    const categories = [...new Set(services.map((s) => s.category || 'General'))];
    res.render('user/services', {
      services,
      categories,
      title: 'Barangay Services',
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/services/:id', ...userOnly, async (req, res) => {
  try {
    const service = await Service.findById(req.params.id);
    if (!service) return res.status(404).render('404', { title: 'Not Found', user: req.session.user });

    const relatedServices = await Service.find({ _id: { $ne: service._id } }).limit(4);
    res.render('user/services', {
      services: [service],
      relatedServices,
      categories: [service.category || 'General'],
      selectedService: service,
      title: service.name,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/contact', ...userOnly, (req, res) => {
  res.render('user/contact', {
    success: req.query.success || null,
    error: req.query.error || null,
    title: 'Contact Us',
    user: req.session.user
  });
});

router.post('/contact', ...userOnly, async (req, res) => {
  try {
    const { message, subject } = req.body;
    if (!message) {
      return res.redirect('/user/contact?error=Message is required');
    }

    const newContact = new Contact({
      name: req.session.user.fullName,
      email: req.session.user.email,
      subject: subject || 'General Inquiry',
      message,
      userId: req.session.user.id
    });

    await newContact.save();
    res.redirect('/user/contact?success=Your message has been sent successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/user/contact?error=Failed to send message');
  }
});

router.get('/my-messages', ...userOnly, async (req, res) => {
  try {
    const messages = await Contact.find({ userId: req.session.user.id }).sort({ date: -1 });
    res.render('user/messages', {
      messages,
      title: 'My Messages',
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/bookings', ...userOnly, async (req, res) => {
  try {
    const status = req.query.status || 'all';
    const query = { userId: req.session.user.id };
    if (status !== 'all') query.status = status;

    const [bookings, profile, bookingCatalog] = await Promise.all([
      Booking.find(query).sort({ createdAt: -1 }),
      User.findById(req.session.user.id).select('fullName email contactNumber').lean(),
      getBookingCatalog()
    ]);

    res.render('user/bookings', {
      bookings,
      selectedStatus: status,
      vehicleOptions: bookingCatalog.vehicles,
      gymOptions: bookingCatalog.gyms,
      bookingProfile: profile || {},
      title: 'Facility Booking',
      user: req.session.user,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/bookings/create', ...userOnly, async (req, res) => {
  try {
    const {
      facilityType,
      bookingDate,
      startTime,
      endTime,
      purpose,
      bookingFullName,
      bookingEmail,
      contactNumber,
      vehicleType,
      gymName,
      pickupLocation,
      destination,
      teamName,
      playersCount
    } = req.body;
    const normalizedFullName = String(bookingFullName || '').trim();
    const normalizedContact = String(contactNumber || '').trim();
    const normalizedEmail = String(bookingEmail || '').trim().toLowerCase();

    if (!facilityType || !bookingDate || !startTime || !endTime || !purpose || !normalizedFullName || !normalizedContact || !normalizedEmail) {
      return res.redirect('/user/bookings?error=Please complete all required fields');
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.redirect('/user/bookings?error=Please provide a valid email address');
    }

    if (!['vehicle', 'basketball_gym'].includes(facilityType)) {
      return res.redirect('/user/bookings?error=Invalid facility type');
    }

    const bookingCatalog = await getBookingCatalog();
    const selectedVehicle = facilityType === 'vehicle' ? bookingCatalog.vehicleMap[vehicleType] : null;
    const selectedGym = facilityType === 'basketball_gym' ? bookingCatalog.gymMap[gymName] : null;
    if (facilityType === 'vehicle' && !selectedVehicle) {
      return res.redirect('/user/bookings?error=Please select a valid vehicle option');
    }
    if (facilityType === 'basketball_gym' && !selectedGym) {
      return res.redirect('/user/bookings?error=Please select a valid gym option');
    }

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes < 0 || endMinutes < 0 || endMinutes <= startMinutes) {
      return res.redirect('/user/bookings?error=Invalid booking time range');
    }

    const day = normalizeDay(bookingDate);
    const nextDay = new Date(day);
    nextDay.setDate(nextDay.getDate() + 1);
    const conflictQuery = {
      facilityType,
      bookingDate: { $gte: day, $lt: nextDay },
      status: { $in: ['pending', 'approved'] }
    };
    if (facilityType === 'vehicle') {
      conflictQuery.vehicleType = selectedVehicle.code;
    } else {
      conflictQuery.gymName = selectedGym.name;
    }
    const existing = await Booking.find(conflictQuery);

    const conflict = existing.some((item) => {
      const itemStart = toMinutes(item.startTime);
      const itemEnd = toMinutes(item.endTime);
      return hasOverlap(startMinutes, endMinutes, itemStart, itemEnd);
    });

    if (conflict) {
      return res.redirect('/user/bookings?error=Selected time slot is already booked');
    }

    const estimatedHours = Number(((endMinutes - startMinutes) / 60).toFixed(2));
    const ratePerHour = facilityType === 'vehicle'
      ? Number(selectedVehicle.ratePerHour || 0)
      : Number(selectedGym.ratePerHour || 0);
    const estimatedAmount = Number((estimatedHours * ratePerHour).toFixed(2));

    const booking = new Booking({
      userId: req.session.user.id,
      fullName: normalizedFullName,
      contactNumber: normalizedContact,
      bookingEmail: normalizedEmail,
      facilityType,
      bookingDate: day,
      startTime,
      endTime,
      purpose,
      vehicleType: facilityType === 'vehicle' ? selectedVehicle.code : '',
      vehicleName: facilityType === 'vehicle' ? selectedVehicle.name : '',
      gymName: facilityType === 'basketball_gym' ? selectedGym.name : '',
      pickupLocation: facilityType === 'vehicle' ? (pickupLocation || '') : '',
      destination: facilityType === 'vehicle' ? (destination || '') : '',
      driverName: facilityType === 'vehicle' ? selectedVehicle.driverName : '',
      driverId: facilityType === 'vehicle' ? (selectedVehicle.driverId || '') : '',
      driverContact: facilityType === 'vehicle' ? selectedVehicle.driverContact : '',
      driverEmail: facilityType === 'vehicle' ? (selectedVehicle.driverEmail || '') : '',
      driverLicense: facilityType === 'vehicle' ? selectedVehicle.driverLicense : '',
      driverExperience: facilityType === 'vehicle' ? selectedVehicle.driverExperience : '',
      ratePerHour,
      estimatedHours,
      estimatedAmount,
      teamName: facilityType === 'basketball_gym' ? (teamName || '') : '',
      playersCount: facilityType === 'basketball_gym' ? Number(playersCount) || 0 : 0,
      status: 'pending'
    });

    await booking.save();
    res.redirect('/user/bookings?success=Booking request submitted successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/user/bookings?error=Failed to submit booking');
  }
});

router.post('/bookings/cancel/:id', ...userOnly, async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.session.user.id });
    if (!booking) {
      return res.redirect('/user/bookings?error=Booking not found');
    }

    if (!['pending', 'approved'].includes(booking.status)) {
      return res.redirect('/user/bookings?error=Only pending or approved bookings can be cancelled');
    }

    booking.status = 'cancelled';
    await booking.save();
    res.redirect('/user/bookings?success=Booking cancelled successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/user/bookings?error=Failed to cancel booking');
  }
});

router.get('/messages', ...userOnly, (req, res) => res.redirect('/user/my-messages'));
router.get('/profiles', ...userOnly, (req, res) => res.redirect('/user/profile'));
router.get('/offcials', ...userOnly, (req, res) => res.redirect('/user/officials'));
router.get('/announcement-details/:id', ...userOnly, (req, res) => res.redirect(`/user/announcements/${req.params.id}`));
router.get('/change-password', ...userOnly, (req, res) => res.redirect('/user/profile'));
router.get('/documents', ...userOnly, (req, res) => res.redirect('/user/bookings'));
router.get('/notifications', ...userOnly, (req, res) => res.redirect('/user/announcements'));
router.get('/events', ...userOnly, (req, res) => res.redirect('/user/announcements'));

module.exports = router;
