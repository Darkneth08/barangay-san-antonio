const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Announcement = require('../models/Announcement');
const Official = require('../models/Official');
const Service = require('../models/Service');
const Contact = require('../models/Contact');
const Booking = require('../models/Booking');
const SystemSetting = require('../models/SystemSetting');
const { isAdmin } = require('../middlewares/roleAuth');
const { buildVehicleCatalog } = require('../utils/bookingCatalog');
const { createMobileNotification } = require('../utils/mobileSupport');
const {
  adminPanelRoles,
  roleLabels,
  defaultRolePermissions,
  treasuryConfig
} = require('../utils/appConfig');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ADMIN_PANEL_ROLES = adminPanelRoles;
const ROLE_LABELS = roleLabels;
const DEFAULT_ROLE_PERMISSIONS = defaultRolePermissions;

const DEFAULT_TREASURY_DATA = {
  collections: [],
  disbursements: [],
  budgets: []
};

const DEFAULT_SECRETARIAT_DATA = {
  correspondence: [],
  meetings: [],
  actionItems: []
};

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'public/uploads/';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only images are allowed (jpeg, jpg, png, gif)'));
    }
  }
});

// Login page (public)
router.get('/login', (req, res) => {
  if (req.session.user) {
    // Redirect based on role
    if (req.session.user.role === 'super-admin') {
      return res.redirect('/admin/super/dashboard');
    } else if (ADMIN_PANEL_ROLES.includes(req.session.user.role)) {
      return res.redirect('/admin/dashboard');
    } else {
      return res.redirect('/user/dashboard');
    }
  }
  res.render('admin/login', { 
    error: null,
    success: req.query.success || null,
    title: 'Admin Login'
  });
});

// Login post (public)
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const user = await User.findOne({ username });
    if (!user) {
      return res.render('admin/login', { 
        error: 'Invalid username or password',
        title: 'Admin Login',
        username
      });
    }
    
    if (!user.isActive) {
      return res.render('admin/login', { 
        error: 'Account is deactivated. Contact super admin.',
        title: 'Admin Login',
        username
      });
    }
    
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.render('admin/login', { 
        error: 'Invalid username or password',
        title: 'Admin Login',
        username
      });
    }
    
    // Update last login
    user.lastLogin = new Date();
    await user.save();
    
    // Set session
    req.session.user = {
      id: user._id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      email: user.email
    };
    req.session.forcePasswordChange = !!user.mustChangePassword;

    if (user.mustChangePassword) {
      if (user.role === 'super-admin') {
        return res.redirect('/admin/super/settings?error=Password reset required. Please set a new password before continuing.');
      }
      if (ADMIN_PANEL_ROLES.includes(user.role)) {
        return res.redirect('/admin/profile?error=Password reset required. Please set a new password before continuing.');
      }
      return res.redirect('/user/profile?error=Password reset required. Please set a new password before continuing.');
    }
    
    // Redirect based on role
    if (user.role === 'super-admin') {
      res.redirect('/admin/super/dashboard');
    } else if (ADMIN_PANEL_ROLES.includes(user.role)) {
      res.redirect('/admin/dashboard');
    } else {
      res.redirect('/user/dashboard');
    }
  } catch (err) {
    console.error(err);
    res.status(500).render('admin/login', {
      error: 'Login is temporarily unavailable. Please try again.',
      title: 'Admin Login',
      username: req.body.username || ''
    });
  }
});

router.get('/mobile-handoff/:token', async (req, res) => {
  try {
    const handoffToken = String(req.params.token || '').trim();
    if (!handoffToken) {
      return res.redirect('/admin/login?error=Invalid mobile handoff token');
    }

    const handoffHash = crypto.createHash('sha256').update(handoffToken).digest('hex');
    const user = await User.findOne({
      mobileWebHandoffTokenHash: handoffHash,
      mobileWebHandoffExpiresAt: { $gt: new Date() },
      isActive: true
    });

    if (!user) {
      return res.redirect('/admin/login?error=Mobile handoff expired. Please sign in again from the mobile app.');
    }

    user.mobileWebHandoffTokenHash = null;
    user.mobileWebHandoffExpiresAt = null;
    user.lastLogin = new Date();
    await user.save();

    req.session.user = {
      id: user._id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      email: user.email
    };
    req.session.forcePasswordChange = !!user.mustChangePassword;

    if (user.mustChangePassword) {
      if (user.role === 'super-admin') {
        return res.redirect('/admin/super/settings?error=Password reset required. Please set a new password before continuing.');
      }
      if (ADMIN_PANEL_ROLES.includes(user.role)) {
        return res.redirect('/admin/profile?error=Password reset required. Please set a new password before continuing.');
      }
      return res.redirect('/user/profile?error=Password reset required. Please set a new password before continuing.');
    }

    if (user.role === 'super-admin') {
      return res.redirect('/admin/super/dashboard');
    }
    if (ADMIN_PANEL_ROLES.includes(user.role)) {
      return res.redirect('/admin/dashboard');
    }
    return res.redirect('/user/dashboard');
  } catch (err) {
    console.error(err);
    return res.redirect('/admin/login?error=Unable to complete mobile handoff');
  }
});

const treasuryUpload = multer({
  storage: storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = /\.(jpe?g|png|gif|pdf|doc|docx|xls|xlsx)$/i;
    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];

    const extname = allowedExtensions.test(path.extname(file.originalname || '').toLowerCase());
    const mimetype = allowedMimeTypes.includes(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    return cb(new Error('Treasury attachments must be an image, PDF, Word, or Excel file'));
  }
});

const handleTreasuryAttachment = (req, res, next) => {
  treasuryUpload.fields([
    { name: 'attachment', maxCount: 1 },
    { name: 'attachments', maxCount: 5 }
  ])(req, res, (err) => {
    if (err) {
      const message = cleanText(err.message) || 'Failed to upload treasury attachment';
      return res.redirect(`/admin/treasury?error=${encodeURIComponent(message)}`);
    }
    return next();
  });
};

router.get('/reset-password/:token', async (req, res) => {
  try {
    const tokenHash = crypto.createHash('sha256').update(String(req.params.token || '')).digest('hex');
    const user = await User.findOne({
      passwordResetToken: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() }
    });

    res.render('admin/reset-password', {
      title: 'Reset Password',
      token: req.params.token,
      isValidToken: !!user,
      error: req.query.error || null,
      success: req.query.success || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', {
      message: 'Server Error',
      title: 'Server Error'
    });
  }
});

router.post('/reset-password/:token', async (req, res) => {
  try {
    const { newPassword, confirmPassword } = req.body;
    const tokenHash = crypto.createHash('sha256').update(String(req.params.token || '')).digest('hex');
    const user = await User.findOne({
      passwordResetToken: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() }
    });

    if (!user) {
      return res.redirect(`/admin/reset-password/${req.params.token}?error=This reset link is invalid or has expired.`);
    }

    if (String(newPassword || '').trim().length < 8) {
      return res.redirect(`/admin/reset-password/${req.params.token}?error=New password must be at least 8 characters.`);
    }

    if (newPassword !== confirmPassword) {
      return res.redirect(`/admin/reset-password/${req.params.token}?error=Passwords do not match.`);
    }

    user.password = String(newPassword).trim();
    user.mustChangePassword = false;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();

    return res.redirect('/admin/login?success=Password reset complete. You can now sign in.');
  } catch (err) {
    console.error(err);
    return res.redirect(`/admin/reset-password/${req.params.token}?error=Unable to reset password right now.`);
  }
});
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

const getRolePermissions = async (role) => {
  if (role === 'super-admin') return ['manage-system'];

  const setting = await SystemSetting.findOne({ key: 'roles_permissions' }).lean();
  const stored = setting && setting.value && typeof setting.value === 'object'
    ? setting.value
    : {};

  const base = Array.isArray(DEFAULT_ROLE_PERMISSIONS[role]) ? DEFAULT_ROLE_PERMISSIONS[role] : [];
  const custom = Array.isArray(stored[role]) ? stored[role] : [];
  const list = [...new Set([...base, ...custom])];
  return list.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean);
};

const hasAnyPermission = (permissions, required) => {
  if (!Array.isArray(required)) return false;
  const normalized = new Set((permissions || []).map((item) => String(item || '').trim().toLowerCase()));
  if (normalized.has('manage-system') || normalized.has('*')) return true;
  return required.some((item) => normalized.has(String(item || '').trim().toLowerCase()));
};

const redirectAdminAccessDenied = (res, message) => (
  res.redirect(`/admin/dashboard?error=${encodeURIComponent(message)}`)
);

const requireAnyPermission = (requiredPermissions, moduleLabel) => {
  return async (req, res, next) => {
    try {
      if (!req.session.user) {
        return res.redirect('/admin/login');
      }
      if (req.session.user.role === 'super-admin') {
        return next();
      }

      const permissions = await getRolePermissions(req.session.user.role);
      if (hasAnyPermission(permissions, requiredPermissions)) {
        return next();
      }

      return redirectAdminAccessDenied(
        res,
        `Access denied. Your ${ROLE_LABELS[req.session.user.role] || 'staff'} role cannot access ${moduleLabel}.`
      );
    } catch (err) {
      console.error(err);
      return res.status(500).render('error', {
        title: 'Server Error',
        message: 'Unable to validate access permissions.',
        user: req.session.user
      });
    }
  };
};

const requireRoleAccess = (allowedRoles, moduleLabel) => {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.redirect('/admin/login');
    }
    if (!Array.isArray(allowedRoles) || allowedRoles.includes(req.session.user.role)) {
      return next();
    }
    return redirectAdminAccessDenied(
      res,
      `Access denied. Your ${ROLE_LABELS[req.session.user.role] || 'staff'} role cannot access ${moduleLabel}.`
    );
  };
};

const createId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const getSettingObject = async (key, defaults) => {
  const setting = await SystemSetting.findOne({ key }).lean();
  const source = setting && setting.value && typeof setting.value === 'object' ? setting.value : {};
  const merged = JSON.parse(JSON.stringify(defaults));
  Object.keys(merged).forEach((name) => {
    merged[name] = Array.isArray(source[name]) ? source[name] : [];
  });
  return merged;
};

const saveSettingObject = async (key, value, userId) => {
  await SystemSetting.findOneAndUpdate(
    { key },
    { value, updatedBy: userId },
    { upsert: true, setDefaultsOnInsert: true }
  );
};

const cleanText = (value) => String(value || '').trim();
const parseAmount = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Number(parsed.toFixed(2));
};
const csvEscape = (value) => `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;

// Logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/admin/login');
});

router.use(async (req, res, next) => {
  if (!req.session.user) {
    return next();
  }

  try {
    res.locals.adminPermissions = req.session.user.role === 'super-admin'
      ? ['manage-system']
      : await getRolePermissions(req.session.user.role);
  } catch (err) {
    console.error('Failed to load role permissions for admin navigation:', err);
    res.locals.adminPermissions = Array.isArray(DEFAULT_ROLE_PERMISSIONS[req.session.user.role])
      ? DEFAULT_ROLE_PERMISSIONS[req.session.user.role]
      : [];
  }

  return next();
});

// Admin Dashboard (protected for admins and super admins)
router.get('/dashboard', isAdmin, async (req, res) => {
  try {
    const role = req.session.user.role;
    const isAdminRole = role === 'admin';
    const isTreasuryRole = ['treasurer', 'assistant-treasurer'].includes(role);
    const isSecretaryRole = ['secretary', 'assistant-secretary'].includes(role);
    const isSuperAdminRole = role === 'super-admin';
    const treasuryReport = buildTreasuryReportConfig(req.query);
    const permissions = role === 'super-admin'
      ? ['manage-system']
      : await getRolePermissions(role);

    const canAnnouncements = hasAnyPermission(permissions, ['manage-announcements']);
    const canOfficials = hasAnyPermission(permissions, ['manage-officials']);
    const canServices = hasAnyPermission(permissions, ['manage-services']);
    const canContacts = hasAnyPermission(permissions, ['manage-correspondence']);
    const canBookings = hasAnyPermission(permissions, ['manage-bookings']);
    const canTreasuryOps = (isTreasuryRole || isSuperAdminRole) && hasAnyPermission(permissions, ['manage-collections', 'manage-disbursements', 'manage-budgets']);
    const canSecretariatOps = (isSecretaryRole || isSuperAdminRole) && hasAnyPermission(permissions, ['manage-correspondence', 'manage-announcements']);

    const [
      announcements,
      officials,
      services,
      contacts,
      unreadContacts,
      bookingsTotal,
      pendingBookings,
      approvedBookings,
      completedBookings
    ] = await Promise.all([
      Announcement.countDocuments(),
      Official.countDocuments(),
      Service.countDocuments(),
      Contact.countDocuments(),
      Contact.countDocuments({ isRead: false }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'pending' }),
      Booking.countDocuments({ status: 'approved' }),
      Booking.countDocuments({ status: 'completed' })
    ]);

    const [recentAnnouncements, recentContacts, recentBookings, recentServices, recentOfficials, treasuryData, secretariatData] = await Promise.all([
      canAnnouncements ? Announcement.find().sort({ date: -1 }).limit(5) : [],
      canContacts ? Contact.find().sort({ date: -1 }).limit(5) : [],
      canBookings ? Booking.find().sort({ createdAt: -1 }).limit(5) : [],
      canServices ? Service.find().sort({ updatedAt: -1, createdAt: -1 }).limit(4) : [],
      canOfficials ? Official.find().sort({ _id: -1 }).limit(4) : [],
      canTreasuryOps ? getSettingObject('treasury_records', DEFAULT_TREASURY_DATA) : DEFAULT_TREASURY_DATA,
      canSecretariatOps ? getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA) : DEFAULT_SECRETARIAT_DATA
    ]);

    const treasurySummary = buildTreasuryInsights(treasuryData, treasuryReport);
    const treasuryEntryCount = treasurySummary.totalEntries;
    const secretariatEntryCount = Object.values(secretariatData).reduce((total, items) => total + (Array.isArray(items) ? items.length : 0), 0);
    const treasuryPendingCount = treasurySummary.pendingCount || 0;
    const overdueCount = treasurySummary.overdueCount || 0;
    const secretariatSummary = buildSecretariatInsights(secretariatData, {
      contactsTotal: contacts,
      unreadContacts
    });
    const adminSummary = {
      contentCount: announcements + officials + services,
      modulesReadyCount: [announcements, officials, services].filter((count) => Number(count) > 0).length,
      communicationCount: contacts,
      unreadCount: unreadContacts,
      unreadRate: contacts > 0 ? Number(((unreadContacts / contacts) * 100).toFixed(1)) : 0,
      bookingTotal: bookingsTotal,
      pendingBookingCount: pendingBookings,
      approvedBookingCount: approvedBookings,
      completedBookingCount: completedBookings,
      bookingProcessingRate: bookingsTotal > 0 ? Number((((approvedBookings + completedBookings) / bookingsTotal) * 100).toFixed(1)) : 0,
      actionQueue: unreadContacts + pendingBookings
    };
    const adminActivity = [
      ...(recentAnnouncements || []).map((item) => ({
        type: 'Announcement',
        title: item.title || 'Announcement',
        meta: `Published ${new Date(item.date || item.createdAt).toLocaleDateString()}`,
        at: new Date(item.date || item.createdAt || 0).getTime()
      })),
      ...(recentContacts || []).map((item) => ({
        type: 'Message',
        title: item.name || 'Resident message',
        meta: (item.subject || 'General inquiry').substring(0, 50),
        at: new Date(item.date || item.createdAt || 0).getTime()
      })),
      ...(recentBookings || []).map((item) => ({
        type: 'Booking',
        title: item.fullName || 'Booking request',
        meta: `${item.facilityType === 'vehicle' ? 'Vehicle' : 'Basketball Gym'} - ${item.status || 'pending'}`,
        at: new Date(item.createdAt || item.bookingDate || 0).getTime()
      }))
    ]
      .sort((a, b) => b.at - a.at)
      .slice(0, 8);

    const featureCards = [];
    if (canAnnouncements) {
      featureCards.push({ label: 'Announcements', count: announcements, href: '/admin/announcements', action: 'Manage' });
    }
    if (canOfficials) {
      featureCards.push({ label: 'Officials', count: officials, href: '/admin/officials', action: 'Manage' });
    }
    if (canServices) {
      featureCards.push({ label: 'Services', count: services, href: '/admin/services', action: 'Manage' });
    }
    if (canContacts) {
      featureCards.push({ label: 'Messages', count: contacts, href: '/admin/contacts', action: 'Open' });
      featureCards.push({ label: 'Unread Messages', count: unreadContacts, href: '/admin/contacts', action: 'Review' });
    }
    if (canBookings) {
      featureCards.push({ label: 'Total Bookings', count: bookingsTotal, href: '/admin/bookings', action: 'Manage' });
      featureCards.push({ label: 'Pending Bookings', count: pendingBookings, href: '/admin/bookings?status=pending', action: 'Review' });
      featureCards.push({ label: 'Approved Bookings', count: approvedBookings, href: '/admin/bookings?status=approved', action: 'View' });
    }
    if (canTreasuryOps) {
      featureCards.push({ label: 'Treasury Records', count: treasuryEntryCount, href: '/admin/treasury', action: 'Open Hub' });
    }
    if (canSecretariatOps) {
      featureCards.push({ label: 'Secretariat Items', count: secretariatEntryCount, href: '/admin/secretariat', action: 'Open Hub' });
    }

    const featureNames = [];
    if (canAnnouncements) featureNames.push('Announcements');
    if (canOfficials) featureNames.push('Officials');
    if (canServices) featureNames.push('Services');
    if (canContacts) featureNames.push('Contact Messages');
    if (canBookings) featureNames.push('Facility Bookings');
    if (canTreasuryOps) featureNames.push('Treasury Operations');
    if (canSecretariatOps) featureNames.push('Secretariat Operations');

    const recentContentItems = [
      ...(recentAnnouncements || []).map((item) => {
        const changedAt = new Date(item.updatedAt || item.date || item.createdAt || 0);
        return {
          type: 'Announcement',
          title: item.title || 'Untitled announcement',
          meta: `Published ${changedAt.toLocaleDateString()}`,
          href: '/admin/announcements',
          at: changedAt.getTime()
        };
      }),
      ...(recentServices || []).map((item) => {
        const changedAt = new Date(item.updatedAt || item.createdAt || 0);
        return {
          type: 'Service',
          title: item.name || 'Untitled service',
          meta: `Updated ${changedAt.toLocaleDateString()}`,
          href: '/admin/services',
          at: changedAt.getTime()
        };
      }),
      ...(recentOfficials || []).map((item) => {
        const officialDate = item.createdAt
          ? new Date(item.createdAt)
          : (item._id && typeof item._id.getTimestamp === 'function' ? item._id.getTimestamp() : new Date(0));
        return {
          type: 'Official',
          title: item.name || 'Official record',
          meta: `Recorded ${officialDate.toLocaleDateString()}`,
          href: '/admin/officials',
          at: officialDate.getTime()
        };
      })
    ]
      .filter((item) => Number.isFinite(item.at) && item.at > 0)
      .sort((a, b) => b.at - a.at)
      .slice(0, 4);

    const needsAttentionCount = unreadContacts + pendingBookings + overdueCount + Number(secretariatSummary.overdueItems || 0);
    const pendingQueueCount = unreadContacts + pendingBookings + treasuryPendingCount + Number(secretariatSummary.pendingItems || 0);
    const recentContentCount = recentContentItems.length;
    const latestContentItem = recentContentItems[0] || null;
    const priorityItems = [];

    if (canContacts && unreadContacts > 0) {
      priorityItems.push({
        tone: 'warning',
        label: 'Review unread messages',
        value: unreadContacts,
        meta: 'Residents are waiting for a reply.',
        href: '/admin/contacts'
      });
    }

    if (canBookings && pendingBookings > 0) {
      priorityItems.push({
        tone: 'info',
        label: 'Process pending bookings',
        value: pendingBookings,
        meta: 'Facility requests need approval or update.',
        href: '/admin/bookings?status=pending'
      });
    }

    if (canTreasuryOps && overdueCount > 0) {
      priorityItems.push({
        tone: 'danger',
        label: 'Resolve overdue treasury items',
        value: overdueCount,
        meta: 'Finance records are already past due.',
        href: '/admin/treasury'
      });
    }

    if (canSecretariatOps && Number(secretariatSummary.overdueItems || 0) > 0) {
      priorityItems.push({
        tone: 'danger',
        label: 'Follow up overdue secretariat work',
        value: Number(secretariatSummary.overdueItems || 0),
        meta: 'Deadlines and correspondence need attention.',
        href: '/admin/secretariat'
      });
    }

    if (priorityItems.length === 0) {
      priorityItems.push({
        tone: 'success',
        label: 'Operations are currently stable',
        value: 'Clear',
        meta: 'No urgent queue items are blocking today.',
        href: '#dashboard-overview'
      });
    }

    const dashboardFocus = {
      priorityItems: priorityItems.slice(0, 4),
      recentContentItems,
      stats: [
        {
          label: 'Needs Attention',
          value: needsAttentionCount,
          meta: 'Unread, overdue, or pending follow-ups'
        },
        {
          label: 'Pending Queue',
          value: pendingQueueCount,
          meta: 'Requests and active work awaiting action'
        },
        {
          label: 'Quick Status',
          value: `${featureNames.length} Active`,
          meta: 'Modules available for this account'
        },
        {
          label: 'Recent Content',
          value: recentContentCount,
          meta: latestContentItem ? `${latestContentItem.type}: ${latestContentItem.title}` : 'No recent content changes'
        }
      ]
    };
    
    res.render('admin/dashboard', { 
      announcements, 
      officials, 
      services, 
      contacts,
      unreadContacts,
      bookingsTotal,
      pendingBookings,
      approvedBookings,
      recentAnnouncements,
      recentContacts,
      recentBookings,
      roleLabel: ROLE_LABELS[role] || 'Admin',
      featureCards,
      featureNames,
      canAnnouncements,
      canContacts,
      canBookings,
      canTreasuryOps,
      canSecretariatOps,
      isAdminRole,
      isTreasuryRole,
      isSecretaryRole,
      treasuryData,
      secretariatData,
      treasurySummary,
      secretariatSummary,
      adminSummary,
      adminActivity,
      dashboardFocus,
      treasuryReport,
      error: req.query.error || null,
      title: `${ROLE_LABELS[role] || 'Admin'} Dashboard`,
      user: req.session.user,
      noFeatureAccess: featureCards.length === 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// Profile management
router.get('/profile', isAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    res.render('admin/profile', {
      user,
      title: 'My Profile',
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/profile/update', isAdmin, upload.single('profileImage'), async (req, res) => {
  try {
    const { fullName, email, contactNumber, address } = req.body;
    const updateData = { fullName, email, contactNumber, address };
    
    if (req.file) {
      updateData.profileImage = req.file.filename;
    }
    
    await User.findByIdAndUpdate(req.session.user.id, updateData);
    
    // Update session
    req.session.user.fullName = fullName;
    req.session.user.email = email;
    
    res.redirect('/admin/profile?success=Profile updated successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/profile/change-password', isAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    
    if (newPassword !== confirmPassword) {
      return res.redirect('/admin/profile?error=Passwords do not match');
    }
    
    const user = await User.findById(req.session.user.id);
    const isMatch = await user.comparePassword(currentPassword);
    
    if (!isMatch) {
      return res.redirect('/admin/profile?error=Current password is incorrect');
    }
    
    user.password = newPassword;
    user.mustChangePassword = false;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    req.session.forcePasswordChange = false;
    
    res.redirect('/admin/profile?success=Password changed successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// ========== Announcement Management ==========
router.get('/announcements', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ date: -1 });
    res.render('admin/announcements', { 
      announcements,
      title: 'Manage Announcements',
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/announcements/new', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), (req, res) => {
  res.render('admin/announcement-form', { 
    announcement: null,
    title: 'New Announcement'
  });
});

router.post('/announcements', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), upload.single('image'), async (req, res) => {
  try {
    const { title, content, category } = req.body;
    const image = req.file ? req.file.filename : null;
    
    const newAnnouncement = new Announcement({ 
      title, 
      content, 
      category: category || 'general',
      image,
      createdBy: req.session.user.id
    });
    
    await newAnnouncement.save();
    res.redirect('/admin/announcements?success=Announcement created successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/announcements/edit/:id', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).render('404');
    }
    res.render('admin/announcement-form', { 
      announcement,
      title: 'Edit Announcement'
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/announcements/edit/:id', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), upload.single('image'), async (req, res) => {
  try {
    const { title, content, category } = req.body;
    const updateData = { title, content, category: category || 'general' };
    
    if (req.file) {
      updateData.image = req.file.filename;
    }
    
    await Announcement.findByIdAndUpdate(req.params.id, updateData);
    res.redirect('/admin/announcements?success=Announcement updated successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/announcements/delete/:id', isAdmin, requireAnyPermission(['manage-announcements'], 'Announcements'), async (req, res) => {
  try {
    await Announcement.findByIdAndDelete(req.params.id);
    res.redirect('/admin/announcements?success=Announcement deleted successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// ========== Officials Management ==========
router.get('/officials', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), async (req, res) => {
  try {
    const officials = await Official.find().sort({ order: 1 });
    res.render('admin/officials', { 
      officials,
      title: 'Manage Officials',
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/officials/new', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), (req, res) => {
  res.render('admin/official-form', { 
    official: null,
    title: 'New Official'
  });
});

router.post('/officials', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), upload.single('photo'), async (req, res) => {
  try {
    const { name, position, order } = req.body;
    const photo = req.file ? req.file.filename : 'default-official.jpg';
    
    const newOfficial = new Official({ 
      name, 
      position, 
      photo,
      order: order || 0
    });
    
    await newOfficial.save();
    res.redirect('/admin/officials?success=Official added successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/officials/edit/:id', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), async (req, res) => {
  try {
    const official = await Official.findById(req.params.id);
    if (!official) {
      return res.status(404).render('404');
    }
    res.render('admin/official-form', { 
      official,
      title: 'Edit Official'
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/officials/edit/:id', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), upload.single('photo'), async (req, res) => {
  try {
    const { name, position, order } = req.body;
    const updateData = { name, position, order: order || 0 };
    
    if (req.file) {
      updateData.photo = req.file.filename;
    }
    
    await Official.findByIdAndUpdate(req.params.id, updateData);
    res.redirect('/admin/officials?success=Official updated successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/officials/delete/:id', isAdmin, requireAnyPermission(['manage-officials'], 'Officials'), async (req, res) => {
  try {
    await Official.findByIdAndDelete(req.params.id);
    res.redirect('/admin/officials?success=Official deleted successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// ========== Services Management ==========
router.get('/services', isAdmin, requireAnyPermission(['manage-services'], 'Services'), async (req, res) => {
  try {
    const services = await Service.find();
    res.render('admin/services', { 
      services,
      title: 'Manage Services',
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/services/new', isAdmin, requireAnyPermission(['manage-services'], 'Services'), (req, res) => {
  res.render('admin/service-form', { 
    service: null,
    title: 'New Service'
  });
});

router.post('/services', isAdmin, requireAnyPermission(['manage-services'], 'Services'), async (req, res) => {
  try {
    const {
      name,
      description,
      requirements,
      fee,
      category,
      duration,
      officeLocation,
      whoCanApply,
      formUrl,
      trackingInfo
    } = req.body;
    
    const newService = new Service({ 
      name: cleanText(name),
      description: cleanText(description),
      requirements: cleanText(requirements) || 'None',
      fee: cleanText(fee) || 'Free',
      category: cleanText(category) || 'General',
      duration: cleanText(duration) || 'Same day',
      officeLocation: cleanText(officeLocation) || 'Barangay Hall Main Office',
      whoCanApply: cleanText(whoCanApply) || 'All residents or authorized representatives',
      formUrl: cleanText(formUrl),
      trackingInfo: cleanText(trackingInfo) || 'Visit or message the barangay office to follow up your request.'
    });
    
    await newService.save();
    res.redirect('/admin/services?success=Service added successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.get('/services/edit/:id', isAdmin, requireAnyPermission(['manage-services'], 'Services'), async (req, res) => {
  try {
    const service = await Service.findById(req.params.id);
    if (!service) {
      return res.status(404).render('404');
    }
    res.render('admin/service-form', { 
      service,
      title: 'Edit Service'
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/services/edit/:id', isAdmin, requireAnyPermission(['manage-services'], 'Services'), async (req, res) => {
  try {
    const {
      name,
      description,
      requirements,
      fee,
      category,
      duration,
      officeLocation,
      whoCanApply,
      formUrl,
      trackingInfo
    } = req.body;
    
    await Service.findByIdAndUpdate(req.params.id, { 
      name: cleanText(name),
      description: cleanText(description),
      requirements: cleanText(requirements) || 'None',
      fee: cleanText(fee) || 'Free',
      category: cleanText(category) || 'General',
      duration: cleanText(duration) || 'Same day',
      officeLocation: cleanText(officeLocation) || 'Barangay Hall Main Office',
      whoCanApply: cleanText(whoCanApply) || 'All residents or authorized representatives',
      formUrl: cleanText(formUrl),
      trackingInfo: cleanText(trackingInfo) || 'Visit or message the barangay office to follow up your request.'
    });
    
    res.redirect('/admin/services?success=Service updated successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/services/delete/:id', isAdmin, requireAnyPermission(['manage-services'], 'Services'), async (req, res) => {
  try {
    await Service.findByIdAndDelete(req.params.id);
    res.redirect('/admin/services?success=Service deleted successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// ========== Contact Messages ==========
router.get('/contacts', isAdmin, requireAnyPermission(['manage-correspondence'], 'Contact Messages'), async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ date: -1 });
    res.render('admin/contacts', { 
      contacts,
      title: 'Contact Messages',
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/contacts/read/:id', isAdmin, requireAnyPermission(['manage-correspondence'], 'Contact Messages'), async (req, res) => {
  try {
    await Contact.findByIdAndUpdate(req.params.id, { isRead: true });
    res.redirect('/admin/contacts?success=Message marked as read');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

router.post('/contacts/update/:id', isAdmin, requireAnyPermission(['manage-correspondence'], 'Contact Messages'), async (req, res) => {
  try {
    const status = cleanText(req.body.status).toLowerCase();
    const adminResponse = cleanText(req.body.adminResponse);
    const allowedStatuses = ['submitted', 'in-review', 'responded', 'resolved', 'closed'];

    if (!allowedStatuses.includes(status)) {
      return res.redirect('/admin/contacts?error=Invalid contact status');
    }

    const contact = await Contact.findById(req.params.id);
    if (!contact) {
      return res.redirect('/admin/contacts?error=Message not found');
    }

    contact.status = status;
    contact.adminResponse = adminResponse;
    contact.isRead = true;
    if (adminResponse) {
      contact.adminRespondedAt = new Date();
    }
    await contact.save();

    if (contact.userId) {
      await createMobileNotification({
        userId: contact.userId,
        title: 'Concern updated',
        body: adminResponse
          ? `Barangay staff responded to your concern: ${contact.subject || 'Resident concern'}.`
          : `Your concern status is now ${status}.`,
        type: 'concern',
        category: contact.concernType || 'general',
        relatedModel: 'Contact',
        relatedId: String(contact._id),
        actionUrl: '/requests',
        metadata: {
          status,
          adminResponse
        }
      });
    }

    res.redirect('/admin/contacts?success=Message updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/contacts?error=Failed to update message');
  }
});

router.post('/contacts/delete/:id', isAdmin, requireAnyPermission(['manage-correspondence'], 'Contact Messages'), async (req, res) => {
  try {
    await Contact.findByIdAndDelete(req.params.id);
    res.redirect('/admin/contacts?success=Message deleted successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error' });
  }
});

// ========== Booking Management ==========
router.get('/bookings/new', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    const bookingCatalog = await getBookingCatalog();
    res.render('admin/booking-form', {
      title: 'Add Booking',
      user: req.session.user,
      vehicleOptions: bookingCatalog.vehicles,
      gymOptions: bookingCatalog.gyms,
      formData: {},
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/bookings?error=Unable to load booking form');
  }
});

router.post('/bookings/create', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    const {
      bookingFullName,
      contactNumber,
      bookingEmail,
      facilityType,
      bookingDate,
      startTime,
      endTime,
      purpose,
      vehicleType,
      gymName,
      pickupLocation,
      destination,
      teamName,
      playersCount,
      status
    } = req.body;

    const normalizedFullName = String(bookingFullName || '').trim();
    const normalizedContact = String(contactNumber || '').trim();
    const normalizedEmail = String(bookingEmail || '').trim().toLowerCase();
    const normalizedStatus = ['pending', 'approved', 'rejected', 'cancelled', 'completed'].includes(status) ? status : 'pending';

    if (!normalizedFullName || !normalizedContact || !normalizedEmail || !facilityType || !bookingDate || !startTime || !endTime || !purpose) {
      return res.redirect('/admin/bookings/new?error=Please complete all required fields');
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.redirect('/admin/bookings/new?error=Please provide a valid email address');
    }

    if (!['vehicle', 'basketball_gym'].includes(facilityType)) {
      return res.redirect('/admin/bookings/new?error=Invalid facility type');
    }

    const bookingCatalog = await getBookingCatalog();
    const selectedVehicle = facilityType === 'vehicle' ? bookingCatalog.vehicleMap[vehicleType] : null;
    const selectedGym = facilityType === 'basketball_gym' ? bookingCatalog.gymMap[gymName] : null;
    if (facilityType === 'vehicle' && !selectedVehicle) {
      return res.redirect('/admin/bookings/new?error=Please select a valid vehicle option');
    }
    if (facilityType === 'basketball_gym' && !selectedGym) {
      return res.redirect('/admin/bookings/new?error=Please select a valid gym option');
    }

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes < 0 || endMinutes < 0 || endMinutes <= startMinutes) {
      return res.redirect('/admin/bookings/new?error=Invalid booking time range');
    }

    const day = normalizeDay(bookingDate);
    const nextDay = new Date(day);
    nextDay.setDate(nextDay.getDate() + 1);
    const conflictQuery = {
      facilityType,
      bookingDate: { $gte: day, $lt: nextDay },
      status: { $in: ['pending', 'approved'] }
    };
    if (facilityType === 'vehicle') conflictQuery.vehicleType = selectedVehicle.code;
    if (facilityType === 'basketball_gym') conflictQuery.gymName = selectedGym.name;

    const existing = await Booking.find(conflictQuery);
    const conflict = existing.some((item) => {
      const itemStart = toMinutes(item.startTime);
      const itemEnd = toMinutes(item.endTime);
      return hasOverlap(startMinutes, endMinutes, itemStart, itemEnd);
    });
    if (conflict) {
      return res.redirect('/admin/bookings/new?error=Selected time slot is already booked');
    }

    const estimatedHours = Number(((endMinutes - startMinutes) / 60).toFixed(2));
    const ratePerHour = facilityType === 'vehicle'
      ? Number(selectedVehicle.ratePerHour || 0)
      : Number(selectedGym.ratePerHour || 0);
    const estimatedAmount = Number((estimatedHours * ratePerHour).toFixed(2));

    await Booking.create({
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
      status: normalizedStatus
    });

    res.redirect('/admin/bookings?success=Booking created successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/bookings/new?error=Failed to create booking');
  }
});

router.get('/bookings', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    const status = req.query.status || 'all';
    const facility = req.query.facility || 'all';
    const bookingDate = req.query.bookingDate || '';

    const query = {};
    if (status !== 'all') query.status = status;
    if (facility !== 'all') query.facilityType = facility;
    if (bookingDate) {
      const date = new Date(bookingDate);
      date.setHours(0, 0, 0, 0);
      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);
      query.bookingDate = { $gte: date, $lt: nextDate };
    }

    const bookings = await Booking.find(query).sort({ bookingDate: -1, startTime: 1, createdAt: -1 });

    const stats = {
      total: await Booking.countDocuments(),
      pending: await Booking.countDocuments({ status: 'pending' }),
      approved: await Booking.countDocuments({ status: 'approved' }),
      rejected: await Booking.countDocuments({ status: 'rejected' }),
      completed: await Booking.countDocuments({ status: 'completed' })
    };

    res.render('admin/bookings', {
      bookings,
      stats,
      filters: { status, facility, bookingDate },
      title: 'Manage Bookings',
      user: req.session.user,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/bookings/status/:id', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    const { status, adminRemarks } = req.body;
    if (!['pending', 'approved', 'rejected', 'cancelled', 'completed'].includes(status)) {
      return res.redirect('/admin/bookings?error=Invalid status');
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.redirect('/admin/bookings?error=Booking not found');
    }

    booking.status = status;
    booking.adminRemarks = adminRemarks || '';
    await booking.save();
    if (booking.userId) {
      await createMobileNotification({
        userId: booking.userId,
        title: `Booking ${status}`,
        body: `Your ${booking.vehicleName || booking.gymName || 'facility'} booking is now ${status}.`,
        type: 'booking',
        category: booking.facilityType || '',
        relatedModel: 'Booking',
        relatedId: String(booking._id),
        actionUrl: '/bookings',
        metadata: {
          adminRemarks: booking.adminRemarks || ''
        }
      });
    }

    res.redirect('/admin/bookings?success=Booking updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/bookings?error=Failed to update booking');
  }
});

router.post('/bookings/delete/:id', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    await Booking.findByIdAndDelete(req.params.id);
    res.redirect('/admin/bookings?success=Booking deleted successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/bookings?error=Failed to delete booking');
  }
});

router.get('/bookings/export/csv', isAdmin, requireAnyPermission(['manage-bookings'], 'Booking Manager'), async (req, res) => {
  try {
    const bookings = await Booking.find().sort({ createdAt: -1 });
    const clean = (value) => String(value == null ? '' : value).replace(/,/g, ';').replace(/\r?\n/g, ' ');
    const rows = [
      'Requester,Contact,Email,Facility,Vehicle,Gym,Booking Date,Start Time,End Time,Purpose,Pickup,Destination,Driver Name,Driver Contact,Driver Email,Driver License,Driver Experience,Rate Per Hour,Estimated Hours,Estimated Amount,Status,Admin Remarks,Created At'
    ];

    bookings.forEach((b) => {
      const line = [
        clean(b.fullName),
        clean(b.contactNumber || ''),
        clean(b.bookingEmail || ''),
        clean(b.facilityType),
        clean(b.vehicleName || b.vehicleType || ''),
        clean(b.gymName || ''),
        new Date(b.bookingDate).toISOString().slice(0, 10),
        clean(b.startTime),
        clean(b.endTime),
        clean(b.purpose || ''),
        clean(b.pickupLocation || ''),
        clean(b.destination || ''),
        clean(b.driverName || ''),
        clean(b.driverContact || ''),
        clean(b.driverEmail || ''),
        clean(b.driverLicense || ''),
        clean(b.driverExperience || ''),
        Number(b.ratePerHour || 0).toFixed(2),
        Number(b.estimatedHours || 0).toFixed(2),
        Number(b.estimatedAmount || 0).toFixed(2),
        clean(b.status),
        clean(b.adminRemarks || ''),
        new Date(b.createdAt).toISOString()
      ].join(',');
      rows.push(line);
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="booking-report.csv"');
    res.send(rows.join('\n'));
  } catch (err) {
    console.error(err);
    res.redirect('/admin/bookings?error=Failed to export booking report');
  }
});

router.get('/treasury/export/csv', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const treasuryData = await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA);
    const parseDate = (value) => {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    };
    const startOfDay = (value) => {
      const date = parseDate(value);
      if (!date) return null;
      date.setHours(0, 0, 0, 0);
      return date;
    };
    const endOfDay = (value) => {
      const date = parseDate(value);
      if (!date) return null;
      date.setHours(23, 59, 59, 999);
      return date;
    };
    const startOfWeek = (value) => {
      const date = startOfDay(value);
      if (!date) return null;
      const day = date.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      date.setDate(date.getDate() + diff);
      return date;
    };
    const endOfWeek = (value) => {
      const date = startOfWeek(value);
      if (!date) return null;
      date.setDate(date.getDate() + 6);
      date.setHours(23, 59, 59, 999);
      return date;
    };
    const startOfQuarter = (value) => {
      const date = startOfDay(value);
      if (!date) return null;
      return new Date(date.getFullYear(), Math.floor(date.getMonth() / 3) * 3, 1);
    };
    const endOfQuarter = (value) => {
      const date = startOfQuarter(value);
      if (!date) return null;
      const end = new Date(date.getFullYear(), date.getMonth() + 3, 0);
      end.setHours(23, 59, 59, 999);
      return end;
    };
    const buildExportReportWindow = (query) => {
      const now = new Date();
      const allowedPeriods = ['today', 'week', 'month', 'quarter', 'year', 'custom'];
      let period = cleanText(query.treasuryPeriod || 'month').toLowerCase();
      if (!allowedPeriods.includes(period)) period = 'month';

      let startDate = null;
      let endDate = null;

      if (period === 'custom') {
        startDate = startOfDay(query.treasuryStart);
        endDate = endOfDay(query.treasuryEnd);
        if (startDate && !endDate) endDate = endOfDay(startDate);
        if (!startDate && endDate) startDate = startOfDay(endDate);
        if (!startDate || !endDate) period = 'month';
      }

      if (period === 'today') {
        startDate = startOfDay(now);
        endDate = endOfDay(now);
      } else if (period === 'week') {
        startDate = startOfWeek(now);
        endDate = endOfWeek(now);
      } else if (period === 'month') {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      } else if (period === 'quarter') {
        startDate = startOfQuarter(now);
        endDate = endOfQuarter(now);
      } else if (period === 'year') {
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      }

      if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
        const swapStart = startOfDay(endDate);
        const swapEnd = endOfDay(startDate);
        startDate = swapStart;
        endDate = swapEnd;
      }

      return { period, startDate, endDate };
    };
    const reportWindow = buildExportReportWindow(req.query);
    const filters = {
      search: cleanText(req.query.search).toLowerCase(),
      section: cleanText(req.query.section || 'all').toLowerCase(),
      status: cleanText(req.query.status || 'all').toLowerCase(),
      fromDate: cleanText(req.query.fromDate),
      toDate: cleanText(req.query.toDate)
    };
    const tableStart = startOfDay(filters.fromDate);
    const tableEnd = endOfDay(filters.toDate);
    const rows = [
      [
        'Section',
        'Title',
        'Reference No',
        'Party',
        'Contact Number',
        'Email',
        'Category',
        'Fund Source',
        'Collection/Expense Type',
        'Department/Program',
        'Budget Line',
        'Payment Method',
        'Amount',
        'Entry Date',
        'Due Date',
        'Status',
        'Reconciliation Status',
        'Submitted By',
        'Submitted At',
        'Approved By',
        'Approved At',
        'Rejected By',
        'Rejected At',
        'Rejection Reason',
        'Returned By',
        'Returned At',
        'Return Reason',
        'Archived By',
        'Archived At',
        'Archive Reason',
        'Completed By',
        'Completed At',
        'Attachment Count',
        'Attachment Names',
        'Attachment Paths',
        'Notes',
        'Created By',
        'Created At',
        'Updated By',
        'Updated At',
        'Workflow Trail'
      ].join(',')
    ];

    ['collections', 'disbursements', 'budgets'].forEach((section) => {
      (treasuryData[section] || []).forEach((item) => {
        const parsedEntryDate = parseDate(item.entryDate || item.updatedAt || item.createdAt);
        const visibleDate = parseDate(item.dueDate || item.entryDate || item.updatedAt || item.createdAt);
        const attachments = Array.isArray(item.attachments) && item.attachments.length > 0
          ? item.attachments
          : (item.attachmentPath ? [{ fileName: item.attachmentName || '', path: item.attachmentPath }] : []);
        const searchable = [
          item.title,
          item.referenceNo,
          item.party,
          item.contactNumber,
          item.email,
          item.notes,
          item.dueDate,
          item.attachmentName,
          item.category,
          item.fundSource,
          item.classification,
          item.budgetLine,
          attachments.map((attachment) => attachment.fileName || attachment.name || '').join(' ')
        ].join(' ').toLowerCase();

        const matchesReportWindow = !reportWindow.startDate || !reportWindow.endDate || (
          parsedEntryDate &&
          parsedEntryDate.getTime() >= reportWindow.startDate.getTime() &&
          parsedEntryDate.getTime() <= reportWindow.endDate.getTime()
        );
        const matchesSection = filters.section === 'all' || filters.section === section;
        const matchesStatus = filters.status === 'all' || cleanText(item.status).toLowerCase() === filters.status;
        const matchesSearch = !filters.search || searchable.includes(filters.search);
        const matchesTableDate = (!tableStart || (visibleDate && visibleDate.getTime() >= tableStart.getTime()))
          && (!tableEnd || (visibleDate && visibleDate.getTime() <= tableEnd.getTime()));

        if (!matchesReportWindow || !matchesSection || !matchesStatus || !matchesSearch || !matchesTableDate) {
          return;
        }

        const attachmentNames = attachments.map((attachment) => attachment.fileName || attachment.name || '').filter(Boolean).join(' | ');
        const attachmentPaths = attachments.map((attachment) => attachment.path || '').filter(Boolean).join(' | ');
        const workflowTrail = Array.isArray(item.workflowTrail)
          ? item.workflowTrail.map((entry) => `${entry.action || 'updated'}:${entry.by || ''}:${entry.at || ''}:${entry.reason || entry.note || ''}`).join(' | ')
          : '';
        rows.push([
          csvEscape(section),
          csvEscape(item.title),
          csvEscape(item.referenceNo),
          csvEscape(item.party),
          csvEscape(item.contactNumber),
          csvEscape(item.email),
          csvEscape(item.category),
          csvEscape(item.fundSource),
          csvEscape(item.classification),
          csvEscape(item.departmentProgram),
          csvEscape(item.budgetLine),
          csvEscape(item.paymentMethod),
          Number(parseAmount(item.amount)).toFixed(2),
          csvEscape(item.entryDate),
          csvEscape(item.dueDate),
          csvEscape(item.status),
          csvEscape(item.reconciliationStatus),
          csvEscape(item.submittedBy),
          csvEscape(item.submittedAt),
          csvEscape(item.approvedBy),
          csvEscape(item.approvedAt),
          csvEscape(item.rejectedBy),
          csvEscape(item.rejectedAt),
          csvEscape(item.rejectionReason),
          csvEscape(item.returnedBy),
          csvEscape(item.returnedAt),
          csvEscape(item.returnReason),
          csvEscape(item.archivedBy),
          csvEscape(item.archivedAt),
          csvEscape(item.archiveReason),
          csvEscape(item.completedBy),
          csvEscape(item.completedAt),
          csvEscape(attachments.length),
          csvEscape(attachmentNames),
          csvEscape(attachmentPaths),
          csvEscape(item.notes),
          csvEscape(item.createdBy),
          csvEscape(item.createdAt),
          csvEscape(item.updatedBy),
          csvEscape(item.updatedAt),
          csvEscape(workflowTrail)
        ].join(','));
      });
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="treasury-report-${reportWindow.period || 'filtered'}.csv"`);
    res.send(rows.join('\n'));
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to export treasury report');
  }
});

// ========== Treasurer Features ==========
const TREASURY_SECTIONS = ['collections', 'disbursements', 'budgets'];
const TREASURY_STATUSES = Array.isArray(treasuryConfig.statuses) ? treasuryConfig.statuses : ['draft', 'pending', 'returned', 'approved', 'rejected', 'completed', 'archived', 'cancelled'];
const TREASURY_RECONCILIATION_STATUSES = Array.isArray(treasuryConfig.reconciliationStatuses) ? treasuryConfig.reconciliationStatuses : ['unreconciled', 'reconciled'];
const TREASURY_REFERENCE_PREFIXES = treasuryConfig.referencePrefixes || {
  collections: 'COL',
  disbursements: 'DIS',
  budgets: 'BUD'
};
const TREASURY_EMPTY_STATE = treasuryConfig.emptyState || {
  collections: 'No collection entries yet. Record your first payment collection.',
  disbursements: 'No disbursements yet. Add a disbursement request or payment record.',
  budgets: 'No budget allocations yet. Create your first budget line.'
};
const TREASURY_ATTACHMENT_KINDS = {
  image: ['.jpg', '.jpeg', '.png', '.gif'],
  pdf: ['.pdf'],
  word: ['.doc', '.docx'],
  sheet: ['.xls', '.xlsx']
};

const getTreasuryAttachmentKind = (fileName, mimeType) => {
  const extension = path.extname(String(fileName || '')).toLowerCase();
  if (TREASURY_ATTACHMENT_KINDS.image.includes(extension) || String(mimeType || '').startsWith('image/')) return 'image';
  if (TREASURY_ATTACHMENT_KINDS.pdf.includes(extension) || String(mimeType || '') === 'application/pdf') return 'pdf';
  if (TREASURY_ATTACHMENT_KINDS.word.includes(extension)) return 'word';
  if (TREASURY_ATTACHMENT_KINDS.sheet.includes(extension)) return 'sheet';
  return 'file';
};

const getTreasuryUploadedFiles = (req) => {
  const fileMap = req.files && typeof req.files === 'object' ? req.files : {};
  const legacyFiles = Array.isArray(fileMap.attachment) ? fileMap.attachment : [];
  const multiFiles = Array.isArray(fileMap.attachments) ? fileMap.attachments : [];
  return [...legacyFiles, ...multiFiles];
};

const createTreasuryAttachmentRecord = (file, username) => ({
  id: createId('tre_att'),
  path: `/uploads/${file.filename}`,
  fileName: file.originalname || file.filename,
  mimeType: file.mimetype || '',
  size: Number(file.size || 0),
  kind: getTreasuryAttachmentKind(file.originalname || file.filename, file.mimetype),
  uploadedBy: username,
  uploadedAt: new Date().toISOString()
});

const normalizeTreasuryAttachments = (item) => {
  if (Array.isArray(item && item.attachments) && item.attachments.length > 0) {
    return item.attachments
      .filter(Boolean)
      .map((attachment, index) => ({
        id: cleanText(attachment.id) || createId(`tre_att_${index}`),
        path: cleanText(attachment.path),
        fileName: cleanText(attachment.fileName || attachment.name || attachment.originalName || attachment.attachmentName),
        mimeType: cleanText(attachment.mimeType),
        size: Number(attachment.size || 0),
        kind: getTreasuryAttachmentKind(attachment.fileName || attachment.name || attachment.originalName || attachment.attachmentName, attachment.mimeType),
        uploadedBy: cleanText(attachment.uploadedBy || item.updatedBy || item.createdBy),
        uploadedAt: cleanText(attachment.uploadedAt || item.updatedAt || item.createdAt)
      }))
      .filter((attachment) => attachment.path);
  }

  if (cleanText(item && item.attachmentPath)) {
    return [{
      id: createId('tre_att_legacy'),
      path: cleanText(item.attachmentPath),
      fileName: cleanText(item.attachmentName || path.basename(item.attachmentPath)),
      mimeType: '',
      size: 0,
      kind: getTreasuryAttachmentKind(item.attachmentName || item.attachmentPath, ''),
      uploadedBy: cleanText(item.updatedBy || item.createdBy),
      uploadedAt: cleanText(item.updatedAt || item.createdAt)
    }];
  }

  return [];
};

const syncTreasuryLegacyAttachmentFields = (item) => {
  const attachments = normalizeTreasuryAttachments(item);
  const firstAttachment = attachments[0] || null;
  return {
    ...item,
    attachments,
    attachmentPath: firstAttachment ? firstAttachment.path : '',
    attachmentName: firstAttachment ? firstAttachment.fileName : ''
  };
};

const normalizeTreasuryTrail = (trail) => (
  Array.isArray(trail)
    ? trail
      .filter(Boolean)
      .map((entry) => ({
        id: cleanText(entry.id) || createId('tre_log'),
        action: cleanText(entry.action) || 'updated',
        status: cleanText(entry.status) || '',
        by: cleanText(entry.by),
        at: cleanText(entry.at),
        note: cleanText(entry.note),
        reason: cleanText(entry.reason)
      }))
    : []
);

const addTreasuryTrailEntry = (record, action, username, meta = {}) => {
  const trail = normalizeTreasuryTrail(record.workflowTrail);
  trail.unshift({
    id: createId('tre_log'),
    action,
    status: cleanText(meta.status || record.status),
    by: cleanText(username),
    at: new Date().toISOString(),
    note: cleanText(meta.note),
    reason: cleanText(meta.reason)
  });
  return trail.slice(0, 25);
};

const getTreasuryBudgetKey = (item) => (
  cleanText(item.budgetLine) ||
  cleanText(item.category) ||
  cleanText(item.fundSource) ||
  cleanText(item.title) ||
  'Unassigned'
);

const hydrateTreasuryRecord = (section, item) => {
  const attachments = normalizeTreasuryAttachments(item);
  const status = TREASURY_STATUSES.includes(cleanText(item && item.status).toLowerCase())
    ? cleanText(item.status).toLowerCase()
    : 'draft';
  const reconciliationStatus = TREASURY_RECONCILIATION_STATUSES.includes(cleanText(item && item.reconciliationStatus).toLowerCase())
    ? cleanText(item.reconciliationStatus).toLowerCase()
    : 'unreconciled';
  const record = {
    ...item,
    id: cleanText(item && item.id) || createId('tre'),
    section,
    referenceNo: cleanText(item && item.referenceNo),
    category: cleanText(item && item.category) || 'General',
    fundSource: cleanText(item && item.fundSource) || 'General Fund',
    classification: cleanText(item && item.classification),
    departmentProgram: cleanText(item && item.departmentProgram),
    paymentMethod: cleanText(item && item.paymentMethod),
    budgetLine: cleanText(item && item.budgetLine),
    approvalNote: cleanText(item && item.approvalNote),
    rejectionReason: cleanText(item && item.rejectionReason),
    returnReason: cleanText(item && item.returnReason),
    archiveReason: cleanText(item && item.archiveReason),
    status,
    reconciliationStatus,
    reconciledBy: cleanText(item && item.reconciledBy),
    reconciledAt: cleanText(item && item.reconciledAt),
    submittedBy: cleanText(item && item.submittedBy),
    submittedAt: cleanText(item && item.submittedAt),
    approvedBy: cleanText(item && item.approvedBy),
    approvedAt: cleanText(item && item.approvedAt),
    rejectedBy: cleanText(item && item.rejectedBy),
    rejectedAt: cleanText(item && item.rejectedAt),
    returnedBy: cleanText(item && item.returnedBy),
    returnedAt: cleanText(item && item.returnedAt),
    archivedBy: cleanText(item && item.archivedBy),
    archivedAt: cleanText(item && item.archivedAt),
    completedBy: cleanText(item && item.completedBy),
    completedAt: cleanText(item && item.completedAt),
    attachments,
    attachmentCount: attachments.length,
    attachmentPath: attachments[0] ? attachments[0].path : '',
    attachmentName: attachments[0] ? attachments[0].fileName : '',
    workflowTrail: normalizeTreasuryTrail(item && item.workflowTrail)
  };
  return record;
};

const hydrateTreasuryData = (treasuryData) => ({
  collections: (treasuryData && treasuryData.collections ? treasuryData.collections : []).map((item) => hydrateTreasuryRecord('collections', item)),
  disbursements: (treasuryData && treasuryData.disbursements ? treasuryData.disbursements : []).map((item) => hydrateTreasuryRecord('disbursements', item)),
  budgets: (treasuryData && treasuryData.budgets ? treasuryData.budgets : []).map((item) => hydrateTreasuryRecord('budgets', item))
});

const generateTreasuryReferenceNo = (treasuryData, section, entryDate) => {
  const prefix = TREASURY_REFERENCE_PREFIXES[section] || 'TRE';
  const year = (toValidDate(entryDate) || new Date()).getFullYear();
  let max = 0;

  TREASURY_SECTIONS.forEach((sectionKey) => {
    (treasuryData[sectionKey] || []).forEach((item) => {
      const match = String(item.referenceNo || '').match(/^([A-Z]+)-(\d{4})-(\d{4})$/);
      if (!match) return;
      if (match[1] !== prefix || Number(match[2]) !== year) return;
      max = Math.max(max, Number(match[3]));
    });
  });

  return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`;
};

const toValidDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dayKey = (value) => {
  const date = toValidDate(value);
  if (!date) return '';
  date.setHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10);
};

const startOfDayValue = (value) => {
  const date = toValidDate(value);
  if (!date) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};

const endOfDayValue = (value) => {
  const date = toValidDate(value);
  if (!date) return null;
  date.setHours(23, 59, 59, 999);
  return date;
};

const startOfWeekValue = (value) => {
  const date = startOfDayValue(value);
  if (!date) return null;
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
};

const endOfWeekValue = (value) => {
  const date = startOfWeekValue(value);
  if (!date) return null;
  date.setDate(date.getDate() + 6);
  date.setHours(23, 59, 59, 999);
  return date;
};

const startOfQuarterValue = (value) => {
  const date = startOfDayValue(value);
  if (!date) return null;
  const month = Math.floor(date.getMonth() / 3) * 3;
  return new Date(date.getFullYear(), month, 1);
};

const endOfQuarterValue = (value) => {
  const start = startOfQuarterValue(value);
  if (!start) return null;
  const end = new Date(start.getFullYear(), start.getMonth() + 3, 0);
  end.setHours(23, 59, 59, 999);
  return end;
};

const formatReportDate = (value) => {
  const date = toValidDate(value);
  if (!date) return '';
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
};

const buildTreasuryReportConfig = (query = {}) => {
  const allowedPeriods = ['today', 'week', 'month', 'quarter', 'year', 'custom'];
  const allowedSeries = ['monthly', 'quarterly', 'yearly'];
  const now = new Date();
  let period = cleanText(query.treasuryPeriod || 'month').toLowerCase();
  if (!allowedPeriods.includes(period)) period = 'month';

  let startDate = null;
  let endDate = null;

  if (period === 'custom') {
    startDate = startOfDayValue(query.treasuryStart);
    endDate = endOfDayValue(query.treasuryEnd);
    if (startDate && !endDate) endDate = endOfDayValue(startDate);
    if (!startDate && endDate) startDate = startOfDayValue(endDate);
    if (!startDate || !endDate) {
      period = 'month';
    }
  }

  if (period === 'today') {
    startDate = startOfDayValue(now);
    endDate = endOfDayValue(now);
  } else if (period === 'week') {
    startDate = startOfWeekValue(now);
    endDate = endOfWeekValue(now);
  } else if (period === 'month') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (period === 'quarter') {
    startDate = startOfQuarterValue(now);
    endDate = endOfQuarterValue(now);
  } else if (period === 'year') {
    startDate = new Date(now.getFullYear(), 0, 1);
    endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
  }

  if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
    const swappedStart = startOfDayValue(endDate);
    const swappedEnd = endOfDayValue(startDate);
    startDate = swappedStart;
    endDate = swappedEnd;
  }

  let series = cleanText(query.treasurySeries).toLowerCase();
  if (!allowedSeries.includes(series)) {
    series = period === 'year' ? 'quarterly' : 'monthly';
  }

  const labelMap = {
    today: 'Today',
    week: 'This Week',
    month: 'This Month',
    quarter: 'This Quarter',
    year: 'This Year',
    custom: 'Custom Range'
  };

  return {
    period,
    periodLabel: labelMap[period] || 'This Month',
    series,
    seriesLabel: series.charAt(0).toUpperCase() + series.slice(1),
    startDate,
    endDate,
    startInput: dayKey(startDate),
    endInput: dayKey(endDate),
    activeLabel: startDate && endDate
      ? `${labelMap[period] || 'Reporting Period'}: ${formatReportDate(startDate)} - ${formatReportDate(endDate)}`
      : (labelMap[period] || 'Reporting Period'),
    activeSummary: startDate && endDate
      ? `${formatReportDate(startDate)} to ${formatReportDate(endDate)}`
      : 'All available dates'
  };
};

const isWithinReportRange = (value, report) => {
  const date = toValidDate(value);
  if (!date) return false;
  if (report && report.startDate && date.getTime() < report.startDate.getTime()) return false;
  if (report && report.endDate && date.getTime() > report.endDate.getTime()) return false;
  return true;
};

const buildTreasuryTrendSeries = (entries, report = {}) => {
  const mode = ['monthly', 'quarterly', 'yearly'].includes(report.series) ? report.series : 'monthly';
  const rangeStart = report.startDate || startOfMonthValue(new Date());
  const rangeEnd = report.endDate || endOfDayValue(new Date());
  const config = {
    monthly: {
      max: 12,
      align: (date) => new Date(date.getFullYear(), date.getMonth(), 1),
      next: (date) => new Date(date.getFullYear(), date.getMonth() + 1, 1),
      key: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: (date) => date.toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })
    },
    quarterly: {
      max: 8,
      align: (date) => new Date(date.getFullYear(), Math.floor(date.getMonth() / 3) * 3, 1),
      next: (date) => new Date(date.getFullYear(), date.getMonth() + 3, 1),
      key: (date) => `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`,
      label: (date) => `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`
    },
    yearly: {
      max: 5,
      align: (date) => new Date(date.getFullYear(), 0, 1),
      next: (date) => new Date(date.getFullYear() + 1, 0, 1),
      key: (date) => `${date.getFullYear()}`,
      label: (date) => `${date.getFullYear()}`
    }
  }[mode];

  let cursor = config.align(rangeStart);
  const buckets = [];
  let safety = 0;

  while (cursor.getTime() <= rangeEnd.getTime() && safety < 120) {
    buckets.push({
      key: config.key(cursor),
      label: config.label(cursor),
      collections: 0,
      disbursements: 0,
      net: 0
    });
    cursor = config.next(cursor);
    safety += 1;
  }

  const visibleBuckets = buckets.length > config.max ? buckets.slice(-config.max) : buckets;
  if (visibleBuckets.length === 0) {
    const fallbackDate = config.align(rangeEnd);
    visibleBuckets.push({
      key: config.key(fallbackDate),
      label: config.label(fallbackDate),
      collections: 0,
      disbursements: 0,
      net: 0
    });
  }

  const bucketMap = new Map(visibleBuckets.map((item) => [item.key, item]));
  entries.forEach((item) => {
    if (!item.parsedDate) return;
    const key = config.key(item.parsedDate);
    const bucket = bucketMap.get(key);
    if (!bucket) return;
    if (item.section === 'collections') bucket.collections += item.amountValue;
    if (item.section === 'disbursements') bucket.disbursements += item.amountValue;
    bucket.net = Number((bucket.collections - bucket.disbursements).toFixed(2));
  });

  return visibleBuckets;
};

const startOfMonthValue = (value) => {
  const date = startOfDayValue(value);
  if (!date) return null;
  return new Date(date.getFullYear(), date.getMonth(), 1);
};

const buildTreasuryInsights = (treasuryData, report = buildTreasuryReportConfig()) => {
  const sectionLabels = {
    collections: 'Collection',
    disbursements: 'Disbursement',
    budgets: 'Budget'
  };
  const hydratedData = hydrateTreasuryData(treasuryData);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = dayKey(startOfToday);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfDueWindow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);

  const allEntries = TREASURY_SECTIONS.flatMap((section) => (
    (hydratedData[section] || []).map((item) => {
      const parsedDate = toValidDate(item.entryDate || item.updatedAt || item.createdAt);
      const dueDate = toValidDate(item.dueDate || item.entryDate || item.updatedAt || item.createdAt);
      return {
        ...item,
        section,
        sectionLabel: sectionLabels[section] || section,
        amountValue: parseAmount(item.amount),
        parsedDate,
        dueDate
      };
    })
  )).sort((a, b) => {
    const aTime = (a.parsedDate || new Date(a.createdAt || 0)).getTime();
    const bTime = (b.parsedDate || new Date(b.createdAt || 0)).getTime();
    return bTime - aTime;
  });

  const entries = allEntries.filter((item) => isWithinReportRange(item.parsedDate, report));

  const sectionAmount = (section) => entries
    .filter((item) => item.section === section)
    .reduce((sum, item) => sum + item.amountValue, 0);

  const collectionsAmount = sectionAmount('collections');
  const disbursementsAmount = sectionAmount('disbursements');
  const budgetsAmount = sectionAmount('budgets');
  const totalEntries = entries.length;
  const netBalance = Number((collectionsAmount - disbursementsAmount).toFixed(2));
  const budgetUtilization = budgetsAmount > 0
    ? Number(((disbursementsAmount / budgetsAmount) * 100).toFixed(1))
    : 0;

  const todayCollections = allEntries
    .filter((item) => item.section === 'collections' && dayKey(item.parsedDate || item.entryDate) === todayKey)
    .reduce((sum, item) => sum + item.amountValue, 0);
  const todayDisbursements = allEntries
    .filter((item) => item.section === 'disbursements' && dayKey(item.parsedDate || item.entryDate) === todayKey)
    .reduce((sum, item) => sum + item.amountValue, 0);
  const todayNet = Number((todayCollections - todayDisbursements).toFixed(2));

  const monthCollections = allEntries
    .filter((item) => item.section === 'collections' && item.parsedDate && item.parsedDate.getTime() >= startOfMonth.getTime())
    .reduce((sum, item) => sum + item.amountValue, 0);
  const monthDisbursements = allEntries
    .filter((item) => item.section === 'disbursements' && item.parsedDate && item.parsedDate.getTime() >= startOfMonth.getTime())
    .reduce((sum, item) => sum + item.amountValue, 0);
  const monthNet = Number((monthCollections - monthDisbursements).toFixed(2));

  const pendingCount = entries.filter((item) => ['draft', 'pending', 'returned'].includes(item.status)).length;
  const overdueEntries = entries.filter((item) =>
    ['draft', 'pending', 'returned'].includes(item.status) &&
    item.dueDate &&
    item.dueDate.getTime() < startOfToday.getTime()
  );
  const overdueCount = overdueEntries.length;
  const dueSoonEntries = entries.filter((item) =>
    ['draft', 'pending', 'returned'].includes(item.status) &&
    item.dueDate &&
    item.dueDate.getTime() >= startOfToday.getTime() &&
    item.dueDate.getTime() <= endOfDueWindow.getTime()
  ).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const unpaidEntries = entries.filter((item) => ['draft', 'pending', 'returned'].includes(item.status));
  const attachmentCount = entries.filter((item) => Array.isArray(item.attachments) && item.attachments.length > 0).length;
  const totalAttachmentFiles = entries.reduce((total, item) => total + ((Array.isArray(item.attachments) ? item.attachments.length : 0)), 0);
  const missingAttachmentCount = unpaidEntries.filter((item) => !Array.isArray(item.attachments) || item.attachments.length === 0).length;
  const reconciledCount = entries.filter((item) => item.reconciliationStatus === 'reconciled').length;
  const unreconciledCount = entries.filter((item) => item.reconciliationStatus !== 'reconciled').length;

  const statusBreakdown = entries.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, { draft: 0, pending: 0, returned: 0, approved: 0, rejected: 0, completed: 0, archived: 0, cancelled: 0 });

  const groupTopParty = (targetSection) => {
    const grouped = {};
    entries
      .filter((item) => item.section === targetSection)
      .forEach((item) => {
        const name = cleanText(item.party) || 'Unknown';
        grouped[name] = (grouped[name] || 0) + item.amountValue;
      });
    const top = Object.entries(grouped)
      .sort((a, b) => b[1] - a[1])[0];
    if (!top) return { name: 'N/A', amount: 0 };
    return { name: top[0], amount: Number(top[1].toFixed(2)) };
  };

  const collections = entries.filter((item) => item.section === 'collections');
  const disbursements = entries.filter((item) => item.section === 'disbursements');
  const averageCollection = collections.length ? Number((collectionsAmount / collections.length).toFixed(2)) : 0;
  const averageDisbursement = disbursements.length ? Number((disbursementsAmount / disbursements.length).toFixed(2)) : 0;

  const fundMap = new Map();
  const categoryMap = new Map();
  const budgetLineMap = new Map();
  const registerBucket = (map, key, seed) => {
    if (!map.has(key)) map.set(key, { ...seed });
    return map.get(key);
  };

  entries.forEach((item) => {
    const fundKey = cleanText(item.fundSource) || 'General Fund';
    const categoryKey = cleanText(item.category) || 'General';
    const budgetKey = getTreasuryBudgetKey(item);

    const fundBucket = registerBucket(fundMap, fundKey, { name: fundKey, allocated: 0, collected: 0, spent: 0, available: 0, utilization: 0 });
    const categoryBucket = registerBucket(categoryMap, categoryKey, { name: categoryKey, allocated: 0, collected: 0, spent: 0, available: 0, utilization: 0 });
    const budgetBucket = registerBucket(budgetLineMap, budgetKey, {
      name: budgetKey,
      fundSource: fundKey,
      category: categoryKey,
      departmentProgram: cleanText(item.departmentProgram) || 'Not set',
      allocated: 0,
      collected: 0,
      spent: 0,
      available: 0,
      utilization: 0
    });

    if (item.section === 'budgets') {
      fundBucket.allocated += item.amountValue;
      categoryBucket.allocated += item.amountValue;
      budgetBucket.allocated += item.amountValue;
    } else if (item.section === 'collections') {
      fundBucket.collected += item.amountValue;
      categoryBucket.collected += item.amountValue;
      budgetBucket.collected += item.amountValue;
    } else if (item.section === 'disbursements') {
      fundBucket.spent += item.amountValue;
      categoryBucket.spent += item.amountValue;
      budgetBucket.spent += item.amountValue;
    }
  });

  const finalizeBudgetBuckets = (items) => items.map((bucket) => {
    const allocated = Number(bucket.allocated.toFixed(2));
    const collected = Number(bucket.collected.toFixed(2));
    const spent = Number(bucket.spent.toFixed(2));
    const available = Number((allocated + collected - spent).toFixed(2));
    const utilization = allocated > 0 ? Number(((spent / allocated) * 100).toFixed(1)) : 0;
    return {
      ...bucket,
      allocated,
      collected,
      spent,
      available,
      utilization
    };
  });

  const fundBalances = finalizeBudgetBuckets([...fundMap.values()]).sort((a, b) => (b.available || 0) - (a.available || 0));
  const categoryBalances = finalizeBudgetBuckets([...categoryMap.values()]).sort((a, b) => (b.spent || 0) - (a.spent || 0));
  const budgetLineBalances = finalizeBudgetBuckets([...budgetLineMap.values()]).sort((a, b) => (b.allocated || 0) - (a.allocated || 0));
  const overBudgetLines = budgetLineBalances.filter((item) => item.allocated > 0 && item.spent > item.allocated);
  const nearLimitLines = budgetLineBalances.filter((item) => item.allocated > 0 && item.spent <= item.allocated && item.utilization >= 85);
  const discrepancyCount = overBudgetLines.length + unreconciledCount + missingAttachmentCount;

  const monthlySeries = buildTreasuryTrendSeries(entries, report);
  const totalResolved = statusBreakdown.approved + statusBreakdown.completed;
  const approvalRate = totalEntries > 0 ? Number(((totalResolved / totalEntries) * 100).toFixed(1)) : 0;
  let healthScore = 100;
  if (disbursementsAmount > collectionsAmount) healthScore -= 15;
  if (budgetUtilization > 100) healthScore -= 25;
  else if (budgetUtilization > 90) healthScore -= 10;
  else if (budgetUtilization > 75) healthScore -= 5;
  if (overdueCount > 0) healthScore -= Math.min(20, overdueCount * 5);
  if (pendingCount > 5) healthScore -= 15;
  else if (pendingCount > 2) healthScore -= 8;
  if (unreconciledCount > 0) healthScore -= Math.min(15, unreconciledCount * 3);
  if (missingAttachmentCount > 0) healthScore -= Math.min(10, missingAttachmentCount * 2);
  healthScore = Math.max(0, Math.min(100, healthScore));

  let healthLevel = healthScore >= 85 ? 'excellent' : healthScore >= 70 ? 'stable' : healthScore >= 50 ? 'watch' : 'critical';
  const utilizationLevel = budgetUtilization > 100 ? 'over' : budgetUtilization >= 85 ? 'high' : budgetUtilization >= 60 ? 'normal' : 'low';
  const statusAlerts = [];

  if (overdueCount > 0) {
    statusAlerts.push(`${overdueCount} overdue item${overdueCount === 1 ? '' : 's'}`);
  }
  if (pendingCount > 0) {
    statusAlerts.push(`${pendingCount} pending approval${pendingCount === 1 ? '' : 's'}`);
  }
  if (missingAttachmentCount > 0) {
    statusAlerts.push(`${missingAttachmentCount} missing attachment${missingAttachmentCount === 1 ? '' : 's'}`);
  }
  if (budgetUtilization > 100) {
    statusAlerts.push('budget overrun detected');
  }
  if (unreconciledCount > 0) {
    statusAlerts.push(`${unreconciledCount} unreconciled entr${unreconciledCount === 1 ? 'y' : 'ies'}`);
  }
  if (totalEntries > 0 && disbursementsAmount > collectionsAmount) {
    statusAlerts.push('outflow exceeds inflow');
  }

  let statusLabel = 'Stable';
  let statusNote = 'No overdue items or missing documents in the active reporting period.';

  if (totalEntries === 0) {
    healthLevel = 'no-data';
    statusLabel = 'No Data Yet';
    statusNote = 'Add treasury records to start monitoring finance operations.';
  } else if (healthLevel === 'critical') {
    statusLabel = 'Critical';
    statusNote = statusAlerts.slice(0, 2).join(' - ') || 'Treasury records need immediate review.';
  } else if (healthLevel === 'watch') {
    statusLabel = 'Needs Review';
    statusNote = statusAlerts.slice(0, 2).join(' - ') || 'There are treasury items that need follow-up.';
  } else if (healthLevel === 'excellent') {
    statusLabel = 'Strong';
    statusNote = 'Approvals, due dates, and supporting records are in good standing.';
  } else if (statusAlerts.length > 0) {
    statusLabel = 'Active Review';
    statusNote = statusAlerts.slice(0, 2).join(' - ');
  }

  return {
    generatedAt: new Date().toISOString(),
    report,
    totalEntries,
    collectionsAmount: Number(collectionsAmount.toFixed(2)),
    disbursementsAmount: Number(disbursementsAmount.toFixed(2)),
    budgetsAmount: Number(budgetsAmount.toFixed(2)),
    collectionsTotal: Number(collectionsAmount.toFixed(2)),
    disbursementsTotal: Number(disbursementsAmount.toFixed(2)),
    budgetsTotal: Number(budgetsAmount.toFixed(2)),
    netBalance,
    budgetUtilization,
    todayCollections: Number(todayCollections.toFixed(2)),
    todayDisbursements: Number(todayDisbursements.toFixed(2)),
    todayNet,
    monthCollections: Number(monthCollections.toFixed(2)),
    monthDisbursements: Number(monthDisbursements.toFixed(2)),
    monthNet,
    pendingCount,
    overdueCount,
    statusBreakdown,
    statusCounts: statusBreakdown,
    topCollectionSource: groupTopParty('collections'),
    topDisbursementPayee: groupTopParty('disbursements'),
    averageCollection,
    averageDisbursement,
    recentEntries: entries.slice(0, 12),
    dueSoonEntries: dueSoonEntries.slice(0, 8),
    overdueEntries: overdueEntries.slice(0, 8),
    unpaidEntries: unpaidEntries.slice(0, 8),
    fundBalances: fundBalances.slice(0, 8),
    categoryBalances: categoryBalances.slice(0, 8),
    budgetLineBalances: budgetLineBalances.slice(0, 10),
    overBudgetLines: overBudgetLines.slice(0, 6),
    nearLimitLines: nearLimitLines.slice(0, 6),
    attachmentCount,
    totalAttachmentFiles,
    missingAttachmentCount,
    reconciledCount,
    unreconciledCount,
    discrepancyCount,
    monthlySeries,
    approvalRate,
    healthScore,
    healthLevel,
    statusLabel,
    statusNote,
    statusAlerts,
    utilizationLevel,
    overBudget: budgetsAmount > 0 && disbursementsAmount > budgetsAmount,
    thisMonthCollections: Number(monthCollections.toFixed(2)),
    thisMonthDisbursements: Number(monthDisbursements.toFixed(2)),
    thisMonthNet: monthNet
  };
};

const buildTreasuryEntry = (body) => ({
  title: cleanText(body.title),
  referenceNo: cleanText(body.referenceNo),
  party: cleanText(body.party),
  contactNumber: cleanText(body.contactNumber),
  email: cleanText(body.email).toLowerCase(),
  category: cleanText(body.category) || 'General',
  fundSource: cleanText(body.fundSource) || 'General Fund',
  classification: cleanText(body.classification),
  departmentProgram: cleanText(body.departmentProgram),
  paymentMethod: cleanText(body.paymentMethod),
  budgetLine: cleanText(body.budgetLine),
  amount: parseAmount(body.amount),
  entryDate: cleanText(body.entryDate),
  dueDate: cleanText(body.dueDate),
  status: TREASURY_STATUSES.includes(String(body.status || '').toLowerCase()) ? String(body.status).toLowerCase() : 'draft',
  reconciliationStatus: TREASURY_RECONCILIATION_STATUSES.includes(String(body.reconciliationStatus || '').toLowerCase())
    ? String(body.reconciliationStatus).toLowerCase()
    : 'unreconciled',
  notes: cleanText(body.notes)
});

const applyTreasuryWorkflowStatus = (record, status, username, reason = '') => {
  const next = {
    ...record,
    status,
    updatedBy: cleanText(username),
    updatedAt: new Date().toISOString()
  };
  const note = {
    draft: 'Saved as draft.',
    pending: 'Submitted for approval.',
    returned: 'Returned for revision.',
    approved: 'Approved for processing.',
    rejected: 'Rejected entry.',
    completed: 'Marked as completed.',
    archived: 'Archived record.',
    cancelled: 'Cancelled record.'
  }[status] || 'Workflow updated.';

  if (status === 'pending') {
    next.submittedBy = cleanText(username);
    next.submittedAt = new Date().toISOString();
    next.rejectionReason = '';
    next.returnReason = '';
  }
  if (status === 'approved') {
    next.approvedBy = cleanText(username);
    next.approvedAt = new Date().toISOString();
    next.rejectionReason = '';
    next.returnReason = '';
  }
  if (status === 'rejected') {
    next.rejectedBy = cleanText(username);
    next.rejectedAt = new Date().toISOString();
    next.rejectionReason = cleanText(reason);
  }
  if (status === 'returned') {
    next.returnedBy = cleanText(username);
    next.returnedAt = new Date().toISOString();
    next.returnReason = cleanText(reason);
  }
  if (status === 'archived') {
    next.archivedBy = cleanText(username);
    next.archivedAt = new Date().toISOString();
    next.archiveReason = cleanText(reason);
  }
  if (status === 'completed') {
    next.completedBy = cleanText(username);
    next.completedAt = new Date().toISOString();
  }

  next.workflowTrail = addTreasuryTrailEntry(next, status, username, {
    status,
    note,
    reason
  });
  return next;
};

const applyTreasuryReconciliationStatus = (record, reconciliationStatus, username, note = '') => {
  const normalizedStatus = TREASURY_RECONCILIATION_STATUSES.includes(String(reconciliationStatus || '').toLowerCase())
    ? String(reconciliationStatus).toLowerCase()
    : 'unreconciled';
  const next = {
    ...record,
    reconciliationStatus: normalizedStatus,
    updatedBy: cleanText(username),
    updatedAt: new Date().toISOString()
  };

  if (normalizedStatus === 'reconciled') {
    next.reconciledBy = cleanText(username);
    next.reconciledAt = new Date().toISOString();
  } else {
    next.reconciledBy = '';
    next.reconciledAt = '';
  }

  next.workflowTrail = addTreasuryTrailEntry(next, normalizedStatus === 'reconciled' ? 'reconciled' : 'unreconciled', username, {
    status: next.status,
    note: normalizedStatus === 'reconciled' ? 'Marked as reconciled.' : 'Marked as unreconciled.',
    reason: note
  });
  return next;
};

const removeUploadedFile = (filePath) => {
  const relativePath = cleanText(filePath).replace(/^\/+/, '');
  if (!relativePath) return;
  const resolved = path.join(process.cwd(), 'public', relativePath.replace(/^uploads[\\/]/, 'uploads' + path.sep));
  if (fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch (err) {
      console.error('Failed to remove uploaded file:', err);
    }
  }
};

const getTreasuryClosingLogs = async () => {
  const setting = await SystemSetting.findOne({ key: 'treasury_closing_logs' }).lean();
  return Array.isArray(setting && setting.value) ? setting.value : [];
};

const saveTreasuryClosingLogs = async (logs, userId) => {
  await SystemSetting.findOneAndUpdate(
    { key: 'treasury_closing_logs' },
    { value: logs, updatedBy: userId },
    { upsert: true, setDefaultsOnInsert: true }
  );
};

const buildTreasuryClosingSnapshot = (closingType, insights, username) => ({
  id: createId('tre_close'),
  closingType: closingType === 'monthly' ? 'monthly' : 'daily',
  runBy: cleanText(username),
  runAt: new Date().toISOString(),
  reportLabel: cleanText(insights && insights.report && insights.report.activeLabel) || 'Current reporting period',
  netBalance: Number(insights && insights.netBalance || 0),
  collectionsAmount: Number(insights && insights.collectionsAmount || 0),
  disbursementsAmount: Number(insights && insights.disbursementsAmount || 0),
  budgetUtilization: Number(insights && insights.budgetUtilization || 0),
  unreconciledCount: Number(insights && insights.unreconciledCount || 0),
  discrepancyCount: Number(insights && insights.discrepancyCount || 0),
  note: closingType === 'monthly'
    ? 'Monthly closing snapshot captured.'
    : 'Daily closing snapshot captured.'
});

router.get('/treasury', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const treasuryReport = buildTreasuryReportConfig(req.query);
    const insights = buildTreasuryInsights(treasuryData, treasuryReport);
    const closingLogs = await getTreasuryClosingLogs();
    const nextReferenceMap = TREASURY_SECTIONS.reduce((acc, sectionKey) => {
      acc[sectionKey] = generateTreasuryReferenceNo(treasuryData, sectionKey, new Date().toISOString());
      return acc;
    }, {});
    const stats = {
      totalEntries: insights.totalEntries,
      collectionsAmount: insights.collectionsAmount,
      disbursementsAmount: insights.disbursementsAmount,
      budgetsAmount: insights.budgetsAmount
    };

    res.render('admin/treasury', {
      title: 'Treasury Operations Hub',
      user: req.session.user,
      treasuryData,
      insights,
      treasuryReport,
      nextReferenceMap,
      closingLogs: closingLogs.slice(0, 8),
      emptyStateMap: TREASURY_EMPTY_STATE,
      stats,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard?error=Unable to load treasury module');
  }
});

router.post('/treasury/closing/run', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const closingType = cleanText(req.body.closingType).toLowerCase() === 'monthly' ? 'monthly' : 'daily';
    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const treasuryReport = buildTreasuryReportConfig(req.body);
    const insights = buildTreasuryInsights(treasuryData, treasuryReport);
    const logs = await getTreasuryClosingLogs();
    logs.unshift(buildTreasuryClosingSnapshot(closingType, insights, req.session.user.username));
    await saveTreasuryClosingLogs(logs.slice(0, 30), req.session.user.id);
    res.redirect('/admin/treasury?success=Treasury closing snapshot saved');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to save treasury closing snapshot');
  }
});

router.post('/treasury/:section/create', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), handleTreasuryAttachment, async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!TREASURY_SECTIONS.includes(section)) {
      return res.redirect('/admin/treasury?error=Invalid treasury section');
    }

    const payload = buildTreasuryEntry(req.body);
    if (!payload.title || !payload.party || !payload.entryDate) {
      return res.redirect('/admin/treasury?error=Please complete title, party, and date');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/treasury?error=Please provide a valid email');
    }

    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const attachments = getTreasuryUploadedFiles(req)
      .map((file) => createTreasuryAttachmentRecord(file, req.session.user.username))
      .slice(0, 5);

    let record = syncTreasuryLegacyAttachmentFields({
      id: createId('tre'),
      ...payload,
      referenceNo: payload.referenceNo || generateTreasuryReferenceNo(treasuryData, section, payload.entryDate),
      attachments,
      createdBy: req.session.user.username,
      createdAt: new Date().toISOString(),
      updatedBy: '',
      updatedAt: '',
      workflowTrail: []
    });
    record.workflowTrail = addTreasuryTrailEntry(record, 'created', req.session.user.username, {
      status: record.status,
      note: 'Treasury record created.'
    });
    if (record.status && record.status !== 'draft') {
      record = applyTreasuryWorkflowStatus(record, record.status, req.session.user.username, cleanText(req.body.workflowReason));
    }
    if (record.reconciliationStatus === 'reconciled') {
      record = applyTreasuryReconciliationStatus(record, 'reconciled', req.session.user.username, 'Marked reconciled during creation.');
    }

    treasuryData[section].unshift(record);

    await saveSettingObject('treasury_records', treasuryData, req.session.user.id);
    res.redirect('/admin/treasury?success=Treasury record created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to create treasury record');
  }
});

router.post('/treasury/:section/update/:id', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), handleTreasuryAttachment, async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!TREASURY_SECTIONS.includes(section)) {
      return res.redirect('/admin/treasury?error=Invalid treasury section');
    }

    const payload = buildTreasuryEntry(req.body);
    if (!payload.title || !payload.party || !payload.entryDate) {
      return res.redirect('/admin/treasury?error=Please complete title, party, and date');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/treasury?error=Please provide a valid email');
    }

    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const index = treasuryData[section].findIndex((item) => item.id === req.params.id);
    if (index === -1) return res.redirect('/admin/treasury?error=Record not found');

    const currentItem = treasuryData[section][index];
    const workflowReason = cleanText(req.body.workflowReason || req.body.reason);
    if (
      currentItem.status !== payload.status &&
      ['rejected', 'returned', 'archived'].includes(payload.status) &&
      !workflowReason
    ) {
      return res.redirect('/admin/treasury?error=Please provide a reason for this workflow action');
    }
    const removeIds = []
      .concat(req.body.removeAttachmentIds || [])
      .map((value) => cleanText(value))
      .filter(Boolean);
    if (String(req.body.removeAttachment || '') === '1' && Array.isArray(currentItem.attachments) && currentItem.attachments[0]) {
      removeIds.push(currentItem.attachments[0].id);
    }

    const currentAttachments = normalizeTreasuryAttachments(currentItem);
    const removedAttachments = currentAttachments.filter((attachment) => removeIds.includes(attachment.id));
    removedAttachments.forEach((attachment) => removeUploadedFile(attachment.path));
    const remainingAttachments = currentAttachments.filter((attachment) => !removeIds.includes(attachment.id));
    const uploadedAttachments = getTreasuryUploadedFiles(req)
      .map((file) => createTreasuryAttachmentRecord(file, req.session.user.username));
    const attachments = [...remainingAttachments, ...uploadedAttachments].slice(0, 5);

    let nextRecord = syncTreasuryLegacyAttachmentFields({
      ...currentItem,
      ...payload,
      referenceNo: currentItem.referenceNo || payload.referenceNo || generateTreasuryReferenceNo(treasuryData, section, payload.entryDate || currentItem.entryDate),
      attachments,
      updatedBy: req.session.user.username,
      updatedAt: new Date().toISOString()
    });
    nextRecord.workflowTrail = addTreasuryTrailEntry(nextRecord, 'updated', req.session.user.username, {
      status: nextRecord.status,
      note: 'Treasury record updated.'
    });
    if (currentItem.status !== nextRecord.status) {
      nextRecord = applyTreasuryWorkflowStatus(nextRecord, nextRecord.status, req.session.user.username, workflowReason);
    }
    if ((currentItem.reconciliationStatus || 'unreconciled') !== nextRecord.reconciliationStatus) {
      nextRecord = applyTreasuryReconciliationStatus(nextRecord, nextRecord.reconciliationStatus, req.session.user.username, 'Reconciliation status updated.');
    }

    treasuryData[section][index] = nextRecord;

    await saveSettingObject('treasury_records', treasuryData, req.session.user.id);
    res.redirect('/admin/treasury?success=Treasury record updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to update treasury record');
  }
});

router.post('/treasury/:section/delete/:id', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!TREASURY_SECTIONS.includes(section)) {
      return res.redirect('/admin/treasury?error=Invalid treasury section');
    }
    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const existing = treasuryData[section].find((item) => item.id === req.params.id);
    normalizeTreasuryAttachments(existing).forEach((attachment) => {
      removeUploadedFile(attachment.path);
    });
    if (existing) {
      existing.workflowTrail = addTreasuryTrailEntry(existing, 'deleted', req.session.user.username, {
        status: existing.status,
        note: 'Treasury record deleted.'
      });
    }
    treasuryData[section] = treasuryData[section].filter((item) => item.id !== req.params.id);
    await saveSettingObject('treasury_records', treasuryData, req.session.user.id);
    res.redirect('/admin/treasury?success=Treasury record deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to delete treasury record');
  }
});

router.post('/treasury/:section/status/:id', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    const status = String(req.body.status || '').trim().toLowerCase();
    if (!TREASURY_SECTIONS.includes(section)) {
      return res.redirect('/admin/treasury?error=Invalid treasury section');
    }
    if (!TREASURY_STATUSES.includes(status)) {
      return res.redirect('/admin/treasury?error=Invalid status');
    }
    const workflowReason = cleanText(req.body.reason || req.body.workflowReason);
    if (['rejected', 'returned', 'archived'].includes(status) && !workflowReason) {
      return res.redirect('/admin/treasury?error=Please provide a reason for this workflow action');
    }

    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const index = treasuryData[section].findIndex((item) => item.id === req.params.id);
    if (index === -1) {
      return res.redirect('/admin/treasury?error=Record not found');
    }

    treasuryData[section][index] = applyTreasuryWorkflowStatus(
      treasuryData[section][index],
      status,
      req.session.user.username,
      workflowReason
    );

    await saveSettingObject('treasury_records', treasuryData, req.session.user.id);
    res.redirect('/admin/treasury?success=Status updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to update status');
  }
});

router.post('/treasury/:section/reconcile/:id', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    const reconciliationStatus = String(req.body.reconciliationStatus || '').trim().toLowerCase();
    if (!TREASURY_SECTIONS.includes(section)) {
      return res.redirect('/admin/treasury?error=Invalid treasury section');
    }
    if (!TREASURY_RECONCILIATION_STATUSES.includes(reconciliationStatus)) {
      return res.redirect('/admin/treasury?error=Invalid reconciliation status');
    }

    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const index = treasuryData[section].findIndex((item) => item.id === req.params.id);
    if (index === -1) {
      return res.redirect('/admin/treasury?error=Record not found');
    }

    treasuryData[section][index] = applyTreasuryReconciliationStatus(
      treasuryData[section][index],
      reconciliationStatus,
      req.session.user.username,
      cleanText(req.body.reason)
    );

    await saveSettingObject('treasury_records', treasuryData, req.session.user.id);
    res.redirect('/admin/treasury?success=Reconciliation status updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/treasury?error=Failed to update reconciliation status');
  }
});

router.get('/treasury/live', isAdmin, requireRoleAccess(['treasurer', 'assistant-treasurer', 'super-admin'], 'Treasury Hub'), requireAnyPermission(['manage-collections', 'manage-disbursements', 'manage-budgets'], 'Treasury Hub'), async (req, res) => {
  try {
    const treasuryData = hydrateTreasuryData(await getSettingObject('treasury_records', DEFAULT_TREASURY_DATA));
    const treasuryReport = buildTreasuryReportConfig(req.query);
    const insights = buildTreasuryInsights(treasuryData, treasuryReport);
    res.json({ success: true, insights });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to load live treasury data' });
  }
});

// ========== Secretary Features ==========
const SECRETARIAT_SECTIONS = ['correspondence', 'meetings', 'actionItems'];
const SECRETARIAT_STATUSES = ['draft', 'pending', 'in-progress', 'completed', 'archived'];
const SECRETARIAT_SECTION_LABELS = {
  correspondence: 'Correspondence',
  meetings: 'Meeting',
  actionItems: 'Action Item'
};

const buildSecretariatEntry = (body) => ({
  title: cleanText(body.title),
  assignedTo: cleanText(body.assignedTo),
  contactNumber: cleanText(body.contactNumber),
  email: cleanText(body.email).toLowerCase(),
  targetDate: cleanText(body.targetDate),
  status: SECRETARIAT_STATUSES.includes(String(body.status || '').toLowerCase()) ? String(body.status || '').toLowerCase() : 'draft',
  notes: cleanText(body.notes)
});

const buildSecretariatInsights = (secretariatData, meta = {}) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDueWindow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

  const entries = SECRETARIAT_SECTIONS.flatMap((section) => (
    (secretariatData[section] || []).map((item) => {
      const parsedDate = toValidDate(item.targetDate || item.updatedAt || item.createdAt);
      const status = SECRETARIAT_STATUSES.includes(String(item.status || '').toLowerCase())
        ? String(item.status || '').toLowerCase()
        : 'draft';
      return {
        ...item,
        section,
        sectionLabel: SECRETARIAT_SECTION_LABELS[section] || section,
        status,
        assignee: cleanText(item.assignedTo) || 'Unassigned',
        parsedDate
      };
    })
  )).sort((a, b) => {
    const aTime = (a.parsedDate || new Date(a.createdAt || 0)).getTime();
    const bTime = (b.parsedDate || new Date(b.createdAt || 0)).getTime();
    return bTime - aTime;
  });

  const statusBreakdown = entries.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, { draft: 0, pending: 0, 'in-progress': 0, completed: 0, archived: 0 });

  const pendingItems = statusBreakdown.draft + statusBreakdown.pending + statusBreakdown['in-progress'];
  const completedItems = statusBreakdown.completed;
  const archivedItems = statusBreakdown.archived;
  const overdueItems = entries.filter((item) =>
    ['draft', 'pending', 'in-progress'].includes(item.status) &&
    item.parsedDate &&
    item.parsedDate.getTime() < startOfToday.getTime()
  ).length;
  const dueSoonItems = entries
    .filter((item) =>
      ['draft', 'pending', 'in-progress'].includes(item.status) &&
      item.parsedDate &&
      item.parsedDate.getTime() >= startOfToday.getTime() &&
      item.parsedDate.getTime() <= endOfDueWindow.getTime()
    )
    .sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime())
    .slice(0, 6);
  const upcomingMeetings = entries
    .filter((item) => item.section === 'meetings' && item.parsedDate && item.parsedDate.getTime() >= startOfToday.getTime())
    .sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime())
    .slice(0, 5);

  const totalItems = entries.length;
  const closedItems = completedItems + archivedItems;
  const completionRate = totalItems > 0 ? Number(((closedItems / totalItems) * 100).toFixed(1)) : 0;

  const monthlySeries = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    return {
      key: monthKey(date),
      label: date.toLocaleDateString('en-PH', { month: 'short' }),
      correspondence: 0,
      meetings: 0,
      actionItems: 0,
      completed: 0
    };
  });
  const monthlyIndex = new Map(monthlySeries.map((row, idx) => [row.key, idx]));
  entries.forEach((item) => {
    if (!item.parsedDate) return;
    const key = monthKey(item.parsedDate);
    if (!monthlyIndex.has(key)) return;
    const idx = monthlyIndex.get(key);
    if (item.section === 'correspondence') monthlySeries[idx].correspondence += 1;
    if (item.section === 'meetings') monthlySeries[idx].meetings += 1;
    if (item.section === 'actionItems') monthlySeries[idx].actionItems += 1;
    if (item.status === 'completed') monthlySeries[idx].completed += 1;
  });

  const itemsBySection = {
    correspondence: entries.filter((item) => item.section === 'correspondence').length,
    meetings: entries.filter((item) => item.section === 'meetings').length,
    actionItems: entries.filter((item) => item.section === 'actionItems').length
  };

  const assigneeMap = {};
  entries.forEach((item) => {
    assigneeMap[item.assignee] = (assigneeMap[item.assignee] || 0) + 1;
  });
  const topAssigneeEntry = Object.entries(assigneeMap).sort((a, b) => b[1] - a[1])[0];
  const topAssignee = topAssigneeEntry ? { name: topAssigneeEntry[0], count: topAssigneeEntry[1] } : { name: 'N/A', count: 0 };

  const contactsTotal = Number(meta.contactsTotal || 0);
  const unreadContacts = Number(meta.unreadContacts || 0);
  const responseRate = contactsTotal > 0
    ? Number((((contactsTotal - unreadContacts) / contactsTotal) * 100).toFixed(1))
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    totalItems,
    pendingItems,
    completedItems,
    archivedItems,
    overdueItems,
    completionRate,
    statusBreakdown,
    dueSoonItems,
    upcomingMeetings,
    monthlySeries,
    itemsBySection,
    topAssignee,
    contactsTotal,
    unreadContacts,
    responseRate,
    recentItems: entries.slice(0, 10),
    nextDeadline: dueSoonItems[0] || null
  };
};

router.get('/secretariat', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    const insights = buildSecretariatInsights(secretariatData);
    const stats = {
      totalItems: insights.totalItems,
      pendingItems: insights.pendingItems,
      completedItems: insights.completedItems
    };

    res.render('admin/secretariat', {
      title: 'Secretariat Operations Hub',
      user: req.session.user,
      secretariatData,
      insights,
      stats,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard?error=Unable to load secretariat module');
  }
});

router.post('/secretariat/:section/create', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!SECRETARIAT_SECTIONS.includes(section)) {
      return res.redirect('/admin/secretariat?error=Invalid secretariat section');
    }

    const payload = buildSecretariatEntry(req.body);
    if (!payload.title || !payload.assignedTo || !payload.targetDate) {
      return res.redirect('/admin/secretariat?error=Please complete title, assignee, and target date');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/secretariat?error=Please provide a valid email');
    }

    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    secretariatData[section].unshift({
      id: createId('sec'),
      ...payload,
      createdBy: req.session.user.username,
      createdAt: new Date().toISOString(),
      updatedAt: ''
    });

    await saveSettingObject('secretariat_records', secretariatData, req.session.user.id);
    res.redirect('/admin/secretariat?success=Secretariat item created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/secretariat?error=Failed to create secretariat item');
  }
});

router.post('/secretariat/:section/update/:id', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!SECRETARIAT_SECTIONS.includes(section)) {
      return res.redirect('/admin/secretariat?error=Invalid secretariat section');
    }

    const payload = buildSecretariatEntry(req.body);
    if (!payload.title || !payload.assignedTo || !payload.targetDate) {
      return res.redirect('/admin/secretariat?error=Please complete title, assignee, and target date');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/secretariat?error=Please provide a valid email');
    }

    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    const index = secretariatData[section].findIndex((item) => item.id === req.params.id);
    if (index === -1) return res.redirect('/admin/secretariat?error=Item not found');

    secretariatData[section][index] = {
      ...secretariatData[section][index],
      ...payload,
      updatedBy: req.session.user.username,
      updatedAt: new Date().toISOString()
    };

    await saveSettingObject('secretariat_records', secretariatData, req.session.user.id);
    res.redirect('/admin/secretariat?success=Secretariat item updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/secretariat?error=Failed to update secretariat item');
  }
});

router.post('/secretariat/:section/delete/:id', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    if (!SECRETARIAT_SECTIONS.includes(section)) {
      return res.redirect('/admin/secretariat?error=Invalid secretariat section');
    }
    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    secretariatData[section] = secretariatData[section].filter((item) => item.id !== req.params.id);
    await saveSettingObject('secretariat_records', secretariatData, req.session.user.id);
    res.redirect('/admin/secretariat?success=Secretariat item deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/secretariat?error=Failed to delete secretariat item');
  }
});

router.post('/secretariat/:section/status/:id', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const section = String(req.params.section || '');
    const status = String(req.body.status || '').trim().toLowerCase();
    if (!SECRETARIAT_SECTIONS.includes(section)) {
      return res.redirect('/admin/secretariat?error=Invalid secretariat section');
    }
    if (!SECRETARIAT_STATUSES.includes(status)) {
      return res.redirect('/admin/secretariat?error=Invalid status');
    }

    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    const index = secretariatData[section].findIndex((item) => item.id === req.params.id);
    if (index === -1) {
      return res.redirect('/admin/secretariat?error=Item not found');
    }

    secretariatData[section][index] = {
      ...secretariatData[section][index],
      status,
      updatedBy: req.session.user.username,
      updatedAt: new Date().toISOString()
    };
    await saveSettingObject('secretariat_records', secretariatData, req.session.user.id);
    res.redirect('/admin/secretariat?success=Secretariat item status updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/secretariat?error=Failed to update item status');
  }
});

router.get('/secretariat/live', isAdmin, requireRoleAccess(['secretary', 'assistant-secretary', 'super-admin'], 'Secretariat Hub'), requireAnyPermission(['manage-correspondence', 'manage-announcements'], 'Secretariat Hub'), async (req, res) => {
  try {
    const secretariatData = await getSettingObject('secretariat_records', DEFAULT_SECRETARIAT_DATA);
    const contactsTotal = await Contact.countDocuments();
    const unreadContacts = await Contact.countDocuments({ isRead: false });
    const insights = buildSecretariatInsights(secretariatData, { contactsTotal, unreadContacts });
    res.json({ success: true, insights });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to load live secretariat data' });
  }
});

module.exports = router;

