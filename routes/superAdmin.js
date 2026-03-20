const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const User = require('../models/User');
const Announcement = require('../models/Announcement');
const Official = require('../models/Official');
const Service = require('../models/Service');
const Contact = require('../models/Contact');
const Booking = require('../models/Booking');
const AuditLog = require('../models/AuditLog');
const SystemSetting = require('../models/SystemSetting');
const MobileNotification = require('../models/MobileNotification');
const DocumentRequest = require('../models/DocumentRequest');
const EmergencyReport = require('../models/EmergencyReport');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const Poll = require('../models/Poll');
const ServiceRequest = require('../models/ServiceRequest');
const { promoteEventWaitlist } = require('../utils/eventWaitlist');
const { buildVehicleCatalog } = require('../utils/bookingCatalog');
const { createMobileNotification } = require('../utils/mobileSupport');
const { isSuperAdmin } = require('../middlewares/roleAuth');
const { adminPanelRoles, defaultRolePermissions } = require('../utils/appConfig');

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

const smartFileUpload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = /\.(jpe?g|png|gif|pdf|doc|docx)$/i;
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!allowedExtensions.test(ext)) {
      return cb(new Error('Only image, PDF, or Word files are allowed.'));
    }
    return cb(null, true);
  }
});

const handleSmartFileUpload = (fieldName, redirectPath) => (req, res, next) => {
  smartFileUpload.single(fieldName)(req, res, (error) => {
    if (error) {
      return res.redirect(`${redirectPath}?error=${encodeURIComponent(cleanText(error.message) || 'File upload failed')}`);
    }
    return next();
  });
};

const STAFF_ROLES = adminPanelRoles.filter((role) => role !== 'admin');

const ALL_USER_ROLES = ['super-admin', ...adminPanelRoles, 'user'];

const OFFICE_OPERATION_FEATURES = [
  { key: 'collections', title: 'Collections Log', icon: 'fa-coins' },
  { key: 'disbursements', title: 'Disbursements', icon: 'fa-money-check-alt' },
  { key: 'budgetAllocations', title: 'Budget Allocations', icon: 'fa-chart-pie' },
  { key: 'payrollSchedules', title: 'Payroll Schedules', icon: 'fa-file-invoice-dollar' },
  { key: 'procurementRequests', title: 'Procurement Requests', icon: 'fa-shopping-cart' },
  { key: 'meetingMinutes', title: 'Meeting Minutes', icon: 'fa-book' },
  { key: 'resolutionTracker', title: 'Resolution Tracker', icon: 'fa-gavel' },
  { key: 'correspondenceLog', title: 'Correspondence Log', icon: 'fa-envelope-open-text' },
  { key: 'communityProjects', title: 'Community Projects', icon: 'fa-project-diagram' },
  { key: 'dutyRoster', title: 'Duty Roster', icon: 'fa-user-clock' }
];

const OFFICE_FEATURE_KEYS = OFFICE_OPERATION_FEATURES.map((feature) => feature.key);
const WHEREABOUTS_ENTITY_TYPES = [
  'official',
  'staff',
  'driver',
  'vehicle',
  'equipment',
  'team'
];
const WHEREABOUTS_STATUSES = [
  'checked-in',
  'in-transit',
  'on-site',
  'completed',
  'off-duty',
  'unavailable'
];
const DOCUMENT_REQUEST_CATALOG = [
  {
    key: 'barangay-clearance',
    title: 'Barangay Clearance',
    requirements: ['Valid government ID', 'Proof of residency', 'Purpose of request'],
    processingTime: '1 to 2 business days'
  },
  {
    key: 'certificate-of-residency',
    title: 'Certificate of Residency',
    requirements: ['Valid government ID', 'Barangay address confirmation'],
    processingTime: 'Same day to 1 business day'
  },
  {
    key: 'indigency',
    title: 'Certificate of Indigency',
    requirements: ['Valid government ID', 'Interview or barangay verification', 'Purpose of request'],
    processingTime: '1 to 2 business days'
  },
  {
    key: 'business-clearance',
    title: 'Business Clearance',
    requirements: ['Business details', 'Owner valid ID', 'Location or stall information'],
    processingTime: '2 to 3 business days'
  }
];
const EMERGENCY_REPORT_TYPES = ['fire', 'crime', 'medical', 'disaster', 'rescue', 'other'];

const DEFAULT_SETTINGS = {
  roles_permissions: JSON.parse(JSON.stringify(defaultRolePermissions)),
  security_settings: {
    sessionTimeout: 60,
    maxLoginAttempts: 5,
    twoFactorAuth: false,
    allowRegistration: true,
    passwordMinLength: 8
  },
  maintenance_mode: {
    enabled: false,
    message: 'System is under maintenance. Please try again later.'
  },
  theme_settings: {
    primaryColor: '#2c3e50',
    secondaryColor: '#e67e22',
    accentColor: '#27ae60',
    fontFamily: 'Segoe UI',
    logoUrl: '/images/logo.jpg'
  },
  email_templates: [
    {
      id: 'tmpl_welcome',
      name: 'Welcome Email',
      subject: 'Welcome to Barangay San Antonio Portal',
      body: 'Hello {{name}}, welcome to Barangay San Antonio.',
      variables: ['name'],
      isActive: true
    }
  ],
  api_keys: [],
  cron_jobs: [],
  backup_history: [],
  drivers_catalog: [],
  whereabouts_tracker: [],
  office_operations: {
    collections: [],
    disbursements: [],
    budgetAllocations: [],
    payrollSchedules: [],
    procurementRequests: [],
    meetingMinutes: [],
    resolutionTracker: [],
    correspondenceLog: [],
    communityProjects: [],
    dutyRoster: []
  },
  website_content: {
    establishedYear: 1950,
    aboutHistory: 'Barangay San Antonio was officially established in 1950 and has grown into a vibrant and progressive community.',
    aboutMission: 'To deliver efficient and transparent public service, promote sustainable development, and foster a peaceful community.',
    aboutVision: 'A model barangay known for good governance, solidarity, and sustainable development.',
    contactAddress: '3JRH+HC4, Davao City, Davao del Sur, Philippines',
    contactPhonePrimary: '(082) 221 9563',
    contactPhoneSecondary: '+63 917 123 4567',
    contactEmailPrimary: 'info@barangaysanantonio.gov.ph',
    contactEmailSecondary: 'support@barangaysanantonio.gov.ph',
    officeHoursWeekday: 'Monday - Friday: 8:00 AM - 5:00 PM',
    officeHoursWeekend: 'Saturday: 8:00 AM - 12:00 PM',
    mapEmbedUrl: 'https://maps.google.com/maps?q=7.0913968,125.6285826&z=17&output=embed'
  },
  home_page_content: {
    heroTitle: 'Welcome to Barangay San Antonio',
    heroSubtitle: 'Your trusted partner in community development and service since 1950',
    heroPrimaryLabel: 'Learn More',
    heroPrimaryUrl: '/about',
    heroSecondaryLabel: 'Our Services',
    heroSecondaryUrl: '/services',
    heroImageUrl: 'https://scontent.fdvo2-2.fna.fbcdn.net/v/t39.30808-6/502622138_29901237902855844_5593200864547944578_n.jpg?stp=cp6_dst-jpg_tt6&_nc_cat=107&ccb=1-7&_nc_sid=2a1932&_nc_eui2=AeGfNapwj8SZmPzXnGQU__mxTPT2yxxs9AlM9PbLHGz0CS8V0ZYCavxXN_tUOIls0Ztu-WmU4m27BigdafgnJtqs&_nc_ohc=EOmEH_4YN-0Q7kNvwHhstLn&_nc_oc=AdnfOpCQdHsQTN7tbT7xoR3_kLggjw-IWA7B404GHQqfcALb8CMHClRbzjskefwWlYw&_nc_zt=23&_nc_ht=scontent.fdvo2-2.fna&_nc_gid=79rjUxP0hd-UBhPuGxwmZA&oh=00_Aft6r8AAsyELWc7iKhOprwJXAvINYps5yetdF4Nzvxca8A&oe=69A2544F',
    featuresTitle: 'Why Choose Barangay San Antonio?',
    featuresSubtitle: 'We are committed to serving you better every day',
    feature1Title: 'Fast Service',
    feature1Description: 'Quick processing of documents and requests with minimal waiting time.',
    feature2Title: 'Community Focused',
    feature2Description: 'Programs and projects that benefit every resident of our barangay.',
    feature3Title: 'Peace & Order',
    feature3Description: "24/7 security and peacekeeping to ensure everyone's safety.",
    feature4Title: 'Health Services',
    feature4Description: 'Regular medical missions and health programs for all ages.',
    newsTitle: 'Latest Announcements',
    newsSubtitle: "Stay updated with what's happening in our barangay",
    newsButtonLabel: 'View All Announcements',
    ctaTitle: 'Need Assistance?',
    ctaSubtitle: 'Visit us at the Barangay Hall or send us a message online',
    ctaPrimaryLabel: 'Contact Us',
    ctaPrimaryUrl: '/contact',
    ctaSecondaryLabel: 'Our Services',
    ctaSecondaryUrl: '/services'
  },
  general_settings: {
    barangayName: 'Barangay San Antonio',
    barangayAddress: 'San Antonio, Philippines',
    contactEmail: 'info@barangaysanantonio.gov.ph',
    contactPhone: '(082) 221 9563'
  }
};

const clone = (val) => JSON.parse(JSON.stringify(val));
const createId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const toList = (value) => String(value || '').split(',').map((x) => x.trim()).filter(Boolean);
const cleanText = (value) => String(value || '').trim();
const getIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const toMinutes = (time) => {
  const [hh, mm] = String(time || '').split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return -1;
  return hh * 60 + mm;
};
const hasOverlap = (startA, endA, startB, endB) => startA < endB && endA > startB;
const normalizeDay = (dateString) => {
  const date = new Date(dateString);
  date.setHours(0, 0, 0, 0);
  return date;
};
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
const normalizeMapEmbedUrl = (url) => {
  const fallback = DEFAULT_SETTINGS.website_content.mapEmbedUrl;
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  if (raw.includes('output=embed')) return raw;
  const atMatch = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return `https://maps.google.com/maps?q=${atMatch[1]},${atMatch[2]}&z=17&output=embed`;
  }
  const queryMatch = raw.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (queryMatch) {
    return `https://maps.google.com/maps?q=${queryMatch[1]},${queryMatch[2]}&z=17&output=embed`;
  }
  return raw;
};
const generateTempPassword = (length = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const getSetting = async (key) => {
  const setting = await SystemSetting.findOne({ key }).lean();
  if (!setting) return clone(DEFAULT_SETTINGS[key] || {});
  return setting.value;
};

const normalizeOfficeOperations = (payload) => {
  const normalized = clone(DEFAULT_SETTINGS.office_operations);
  const source = payload && typeof payload === 'object' ? payload : {};

  OFFICE_FEATURE_KEYS.forEach((key) => {
    normalized[key] = Array.isArray(source[key]) ? source[key] : [];
  });

  return normalized;
};

const saveSetting = async (key, value, updatedBy) => {
  await SystemSetting.findOneAndUpdate(
    { key },
    { value, updatedBy },
    { upsert: true, setDefaultsOnInsert: true }
  );
};

const getDriverCatalog = async () => {
  const drivers = await getSetting('drivers_catalog');
  return Array.isArray(drivers) ? drivers : [];
};

const getBookingCatalog = async () => {
  const drivers = await getDriverCatalog();
  return buildVehicleCatalog(drivers);
};

const whereaboutsSubscribers = new Set();

const normalizeWhereaboutsTracker = (payload) => (Array.isArray(payload) ? payload : []);

const normalizeWhereaboutsPayload = (body = {}) => {
  const entityType = cleanText(body.entityType).toLowerCase();
  const status = cleanText(body.status).toLowerCase();
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);

  const mapLinkRaw = cleanText(body.mapLink);
  const mapLink = mapLinkRaw && !/^https?:\/\//i.test(mapLinkRaw)
    ? `https://${mapLinkRaw}`
    : mapLinkRaw;

  const lastSeenRaw = cleanText(body.lastSeenAt);
  const parsedLastSeen = lastSeenRaw ? new Date(lastSeenRaw) : null;

  return {
    subjectName: cleanText(body.subjectName),
    roleTitle: cleanText(body.roleTitle),
    entityType: WHEREABOUTS_ENTITY_TYPES.includes(entityType) ? entityType : 'staff',
    contactNumber: cleanText(body.contactNumber),
    email: cleanText(body.email).toLowerCase(),
    locationLabel: cleanText(body.locationLabel),
    mapLink,
    latitude: Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 ? Number(latitude.toFixed(6)) : null,
    longitude: Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 ? Number(longitude.toFixed(6)) : null,
    status: WHEREABOUTS_STATUSES.includes(status) ? status : 'checked-in',
    lastSeenAt: parsedLastSeen && !Number.isNaN(parsedLastSeen.getTime()) ? parsedLastSeen.toISOString() : '',
    notes: cleanText(body.notes)
  };
};

const buildWhereaboutsViewModel = (tracker, filters = {}) => {
  const entityType = cleanText(filters.entityType || 'all').toLowerCase();
  const status = cleanText(filters.status || 'all').toLowerCase();
  const search = cleanText(filters.search || '');

  const sortedEntries = [...tracker].sort((a, b) => {
    const aTime = new Date(a.lastSeenAt || a.updatedAt || a.createdAt || 0).getTime();
    const bTime = new Date(b.lastSeenAt || b.updatedAt || b.createdAt || 0).getTime();
    return bTime - aTime;
  });

  const entries = sortedEntries.filter((entry) => {
    if (entityType !== 'all' && entry.entityType !== entityType) return false;
    if (status !== 'all' && entry.status !== status) return false;
    if (search) {
      const haystack = [
        entry.subjectName,
        entry.roleTitle,
        entry.contactNumber,
        entry.email,
        entry.locationLabel,
        entry.notes
      ].join(' ').toLowerCase();
      if (!haystack.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const stats = {
    total: tracker.length,
    checkedIn: tracker.filter((entry) => entry.status === 'checked-in').length,
    inTransit: tracker.filter((entry) => entry.status === 'in-transit').length,
    onSite: tracker.filter((entry) => entry.status === 'on-site').length,
    unavailable: tracker.filter((entry) => entry.status === 'unavailable').length
  };

  return {
    entries,
    stats,
    filter: { entityType, status, search }
  };
};

const countOfficeOperationEntries = (payload = {}) => Object.values(normalizeOfficeOperations(payload))
  .reduce((total, list) => total + (Array.isArray(list) ? list.length : 0), 0);

const buildSuperAdminAlerts = ({ maintenanceMode, lastBackupAt, pendingBookings, unreadContacts }) => {
  const alerts = [];
  const now = Date.now();
  const lastBackupMs = lastBackupAt ? new Date(lastBackupAt).getTime() : 0;
  const backupAgeDays = lastBackupMs ? Math.floor((now - lastBackupMs) / (1000 * 60 * 60 * 24)) : null;

  if (maintenanceMode && maintenanceMode.enabled) {
    alerts.push({
      tone: 'danger',
      icon: 'fa-tools',
      title: 'Maintenance mode is active',
      detail: maintenanceMode.message || 'Public access may be limited while maintenance mode is enabled.'
    });
  }

  if (!lastBackupAt) {
    alerts.push({
      tone: 'warning',
      icon: 'fa-database',
      title: 'No backup record found',
      detail: 'Create an initial backup so recovery history starts immediately.'
    });
  } else if (backupAgeDays >= 7) {
    alerts.push({
      tone: 'warning',
      icon: 'fa-database',
      title: `Backup overdue by ${backupAgeDays} day${backupAgeDays === 1 ? '' : 's'}`,
      detail: 'Run a fresh backup to keep recovery points current.'
    });
  }

  if (pendingBookings > 0) {
    alerts.push({
      tone: 'info',
      icon: 'fa-calendar-check',
      title: `${pendingBookings} pending booking request${pendingBookings === 1 ? '' : 's'}`,
      detail: 'Facility requests are waiting for review or approval.'
    });
  }

  if (unreadContacts > 0) {
    alerts.push({
      tone: 'info',
      icon: 'fa-envelope-open-text',
      title: `${unreadContacts} unread resident message${unreadContacts === 1 ? '' : 's'}`,
      detail: 'Inbox follow-ups are still waiting for a response.'
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      tone: 'success',
      icon: 'fa-circle-check',
      title: 'Core systems are stable',
      detail: 'No urgent operational issues need attention right now.'
    });
  }

  return alerts.slice(0, 4);
};

const buildSmartReportsSummary = async () => {
  const [
    residentCount,
    documentRequests,
    openDocuments,
    releasedDocuments,
    emergencyReports,
    unresolvedEmergencies,
    publishedEvents,
    eventRegistrationCount,
    waitlistedEventRegistrations,
    openPolls,
    notificationCount,
    unreadNotificationCount,
    serviceRequestCount,
    bookingCount
  ] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    DocumentRequest.countDocuments(),
    DocumentRequest.countDocuments({ status: { $in: ['submitted', 'in-review', 'approved', 'ready-for-release'] } }),
    DocumentRequest.countDocuments({
      status: { $in: ['ready-for-release', 'completed'] },
      'generatedFile.filePath': { $exists: true, $ne: '' }
    }),
    EmergencyReport.countDocuments(),
    EmergencyReport.countDocuments({ status: { $in: ['submitted', 'dispatched', 'in-progress'] } }),
    Event.countDocuments({ isPublished: true }),
    EventRegistration.countDocuments({ status: { $in: ['registered', 'attended', 'waitlisted'] } }),
    EventRegistration.countDocuments({ status: 'waitlisted' }),
    Poll.countDocuments({ isPublished: true, $or: [{ closesAt: null }, { closesAt: { $gt: new Date() } }] }),
    MobileNotification.countDocuments(),
    MobileNotification.countDocuments({ isRead: false }),
    ServiceRequest.countDocuments(),
    Booking.countDocuments()
  ]);

  return {
    residentCount,
    documentRequests,
    openDocuments,
    releasedDocuments,
    emergencyReports,
    unresolvedEmergencies,
    publishedEvents,
    eventRegistrationCount,
    waitlistedEventRegistrations,
    openPolls,
    notificationCount,
    unreadNotificationCount,
    serviceRequestCount,
    bookingCount
  };
};

const answerSuperAdminAssistantQuery = async (query) => {
  const cleaned = cleanText(query).toLowerCase();
  const websiteContent = await getSetting('website_content');
  const services = await Service.find({ isActive: { $ne: false } }).sort({ createdAt: -1 }).limit(10).lean();
  const nextEvent = await Event.findOne({ isPublished: true, startAt: { $gte: new Date() } }).sort({ startAt: 1 }).lean();

  if (!cleaned) {
    return {
      answer: 'Ask about office hours, document workflows, service requirements, emergency channels, or upcoming events.',
      suggestions: ['What are office hours?', 'How do residents request clearance?', 'When is the next event?']
    };
  }

  if (cleaned.includes('office hour') || cleaned.includes('open')) {
    return {
      answer: `Official office hours: ${websiteContent.officeHoursWeekday}. Weekend schedule: ${websiteContent.officeHoursWeekend}.`,
      suggestions: ['How do residents request clearance?', 'What is the contact number?']
    };
  }

  const document = DOCUMENT_REQUEST_CATALOG.find((item) => cleaned.includes(item.title.toLowerCase()) || cleaned.includes(item.key.replace(/-/g, ' ')));
  if (document) {
    return {
      answer: `${document.title} requires ${document.requirements.join(', ')}. Typical processing window: ${document.processingTime}.`,
      suggestions: ['How is the request approved?', 'What is the next event?']
    };
  }

  if (cleaned.includes('event') || cleaned.includes('assembly') || cleaned.includes('meeting')) {
    return {
      answer: nextEvent
        ? `The next published event is "${nextEvent.title}" on ${new Date(nextEvent.startAt).toLocaleString()} at ${nextEvent.location || 'Barangay Hall'}.`
        : 'There is no published upcoming event right now.',
      suggestions: ['What are office hours?', 'How do residents send emergency reports?']
    };
  }

  if (cleaned.includes('contact') || cleaned.includes('phone') || cleaned.includes('email')) {
    return {
      answer: `Primary contact is ${websiteContent.contactPhonePrimary} and ${websiteContent.contactEmailPrimary}.`,
      suggestions: ['What documents can residents request?', 'How do I manage events?']
    };
  }

  const service = services.find((item) => cleaned.includes(String(item.name || '').toLowerCase()));
  if (service) {
    return {
      answer: `${service.name}: ${service.description || 'No description available.'} Requirements: ${service.requirements || 'None listed'}.`,
      suggestions: ['What documents can residents request?', 'How do residents submit requests?']
    };
  }

  return {
    answer: 'The practical assistant currently answers from official office hours, services, events, and document workflows.',
    suggestions: ['What are office hours?', 'How do residents request clearance?', 'When is the next event?']
  };
};

const ensureResidentDigitalIdentity = async (user) => {
  if (!user || user.role !== 'user') return user;

  let dirty = false;
  if (!cleanText(user.residentIdNumber)) {
    const existingCount = await User.countDocuments({
      role: 'user',
      residentIdNumber: { $exists: true, $ne: '' }
    });
    user.residentIdNumber = `BSA-${new Date().getFullYear()}-${String(existingCount + 1).padStart(5, '0')}`;
    dirty = true;
  }
  if (!cleanText(user.residentDigitalCode)) {
    user.residentDigitalCode = crypto.randomBytes(6).toString('hex').toUpperCase();
    dirty = true;
  }
  if (!user.residentIdIssuedAt) {
    user.residentIdIssuedAt = new Date();
    dirty = true;
  }
  if (dirty) {
    await user.save();
  }
  return user;
};

const broadcastWhereaboutsUpdate = async (payload = {}) => {
  if (whereaboutsSubscribers.size === 0) return;
  const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
  const snapshot = buildWhereaboutsViewModel(tracker, {});
  const message = JSON.stringify({
    type: 'whereabouts-update',
    action: payload.action || 'updated',
    actorName: payload.actorName || 'system',
    at: new Date().toISOString(),
    stats: snapshot.stats
  });

  [...whereaboutsSubscribers].forEach((client) => {
    try {
      client.write(`event: whereabouts-update\ndata: ${message}\n\n`);
    } catch (error) {
      whereaboutsSubscribers.delete(client);
    }
  });
};

const logAudit = async (req, action, module, details = {}, targetType = '', targetId = '') => {
  try {
    await AuditLog.create({
      actor: req.session.user ? req.session.user.id : null,
      actorName: req.session.user ? req.session.user.username : 'system',
      action,
      module,
      details,
      targetType,
      targetId,
      ipAddress: getIp(req),
      userAgent: req.headers['user-agent'] || ''
    });
  } catch (error) {
    console.error('Audit log failed:', error.message);
  }
};

const respond = (req, res, redirectPath, jsonPayload) => {
  const wantsJson = req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'));
  if (wantsJson) return res.json(jsonPayload);
  return res.redirect(redirectPath);
};

const notifyPromotedWaitlistResidents = async (event, promotedRegistrations = []) => {
  if (!event || !Array.isArray(promotedRegistrations) || promotedRegistrations.length === 0) {
    return;
  }

  await Promise.all(promotedRegistrations.map((registration) => createMobileNotification({
    userId: registration.userId,
    title: 'Event slot confirmed',
    body: `A slot opened for ${event.title}. You are now confirmed from the waitlist.`,
    type: 'event',
    category: event.category || 'community',
    relatedModel: 'Event',
    relatedId: String(event._id),
    actionUrl: '/home'
  })));
};

router.get('/dashboard', isSuperAdmin, async (req, res) => {
  try {
    const [
      totalUsers, superAdmins, admins, regularUsers, staffUsers, activeUsers,
      announcements, officials, services, contacts, unreadContacts,
      whereaboutsTracker, pendingBookings, backupHistory, recentActivity,
      maintenanceMode
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'super-admin' }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ role: 'user' }),
      User.countDocuments({ role: { $in: STAFF_ROLES } }),
      User.countDocuments({ isActive: true }),
      Announcement.countDocuments(),
      Official.countDocuments(),
      Service.countDocuments(),
      Contact.countDocuments(),
      Contact.countDocuments({ isRead: false }),
      getSetting('whereabouts_tracker'),
      Booking.countDocuments({ status: 'pending' }),
      getSetting('backup_history'),
      AuditLog.find().sort({ createdAt: -1 }).limit(6).lean(),
      getSetting('maintenance_mode')
    ]);

    const recentUsers = await User.find().sort({ createdAt: -1 }).limit(5);
    const whereaboutsCount = Array.isArray(whereaboutsTracker) ? whereaboutsTracker.length : 0;
    const lastBackup = Array.isArray(backupHistory) && backupHistory.length
      ? [...backupHistory].sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0))[0]
      : null;
    const contentCount = announcements + officials + services;
    const alerts = buildSuperAdminAlerts({
      maintenanceMode,
      lastBackupAt: lastBackup ? (lastBackup.createdAt || lastBackup.date) : null,
      pendingBookings,
      unreadContacts
    });

    res.render('superAdmin/dashboard', {
      totalUsers,
      superAdmins,
      admins,
      regularUsers,
      staffUsers,
      activeUsers,
      announcements,
      officials,
      services,
      contacts,
      unreadContacts,
      whereaboutsCount,
      contentCount,
      pendingBookings,
      alerts,
      recentActivity,
      lastBackup,
      recentUsers,
      title: 'Super Admin Dashboard',
      user: req.session.user,
      currentPage: 'dashboard'
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/modules', isSuperAdmin, async (req, res) => {
  try {
    const [
      totalUsers, announcements, officials, services, totalMessages, unreadMessages,
      totalBookings, pendingBookings, drivers, whereaboutsTracker, backupHistory,
      apiKeys, cronJobs, emailTemplates, officeOperations, auditLogs, maintenanceMode,
      documentRequests, emergencyReports, eventsCount, pollsCount, notificationCount
    ] = await Promise.all([
      User.countDocuments(),
      Announcement.countDocuments(),
      Official.countDocuments(),
      Service.countDocuments(),
      Contact.countDocuments(),
      Contact.countDocuments({ isRead: false }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'pending' }),
      getDriverCatalog(),
      getSetting('whereabouts_tracker'),
      getSetting('backup_history'),
      getSetting('api_keys'),
      getSetting('cron_jobs'),
      getSetting('email_templates'),
      getSetting('office_operations'),
      AuditLog.countDocuments(),
      getSetting('maintenance_mode'),
      DocumentRequest.countDocuments(),
      EmergencyReport.countDocuments(),
      Event.countDocuments(),
      Poll.countDocuments(),
      MobileNotification.countDocuments()
    ]);

    const driversCount = Array.isArray(drivers) ? drivers.length : 0;
    const whereaboutsCount = Array.isArray(whereaboutsTracker) ? whereaboutsTracker.length : 0;
    const backupCount = Array.isArray(backupHistory) ? backupHistory.length : 0;
    const apiKeyCount = Array.isArray(apiKeys) ? apiKeys.length : 0;
    const cronCount = Array.isArray(cronJobs) ? cronJobs.length : 0;
    const templateCount = Array.isArray(emailTemplates) ? emailTemplates.length : 0;
    const officeOperationsCount = countOfficeOperationEntries(officeOperations);

    const moduleSections = [
      {
        title: 'Access and Governance',
        subtitle: 'Identity, permissions, accountability, and oversight controls.',
        items: [
          { title: 'User Management', href: '/admin/super/users', icon: 'fa-users-cog', description: 'Create, deactivate, reset, and maintain all accounts.', metric: `${totalUsers} accounts`, tone: 'blue' },
          { title: 'Roles and Permissions', href: '/admin/super/roles', icon: 'fa-user-shield', description: 'Control role capabilities and access rules.', metric: 'Access control', tone: 'orange' },
          { title: 'Audit Trail', href: '/admin/super/audit', icon: 'fa-clipboard-list', description: 'Inspect system actions and administrative history.', metric: `${auditLogs} logs`, tone: 'slate' }
        ]
      },
      {
        title: 'Website and Communications',
        subtitle: 'Public-facing content, resident messaging, and communication templates.',
        items: [
          { title: 'Content Management', href: '/admin/super/content', icon: 'fa-layer-group', description: 'Manage announcements, officials, and services from one workspace.', metric: `${announcements + officials + services} records`, tone: 'green' },
          { title: 'Website Content', href: '/admin/super/website-content', icon: 'fa-globe', description: 'Update About, Contact, map, office hours, and official contact details.', metric: 'Site information', tone: 'teal' },
          { title: 'Home Page Editor', href: '/admin/super/home-content', icon: 'fa-house', description: 'Adjust hero content, highlights, and homepage messaging.', metric: 'Homepage layout', tone: 'gold' },
          { title: 'Email Templates', href: '/admin/super/email-templates', icon: 'fa-envelope-open-text', description: 'Maintain reusable outbound email content.', metric: `${templateCount} template${templateCount === 1 ? '' : 's'}`, tone: 'purple' },
          { title: 'Resident Messages', href: '/admin/super/contacts', icon: 'fa-inbox', description: 'Review resident concerns, inquiries, and feedback submissions.', metric: `${unreadMessages}/${totalMessages} unread`, tone: 'red' }
        ]
      },
      {
        title: 'Operations and Field Work',
        subtitle: 'Booking workflows, field assignments, driver records, and location tracking.',
        items: [
          { title: 'Booking System', href: '/admin/super/bookings', icon: 'fa-calendar-check', description: 'Review, approve, and monitor facility and vehicle reservations.', metric: `${pendingBookings}/${totalBookings} pending`, tone: 'blue' },
          { title: 'Driver Manager', href: '/admin/super/drivers', icon: 'fa-id-card', description: 'Maintain driver profiles, assignments, rates, and availability.', metric: `${driversCount} drivers`, tone: 'indigo' },
          { title: 'Office Operations', href: '/admin/super/office-operations', icon: 'fa-briefcase', description: 'Handle collections, disbursements, payroll, procurement, and records.', metric: `${officeOperationsCount} entries`, tone: 'green' },
          { title: 'Whereabouts Tracker', href: '/admin/super/whereabouts', icon: 'fa-location-dot', description: 'Track movement, on-site presence, and field deployment updates.', metric: `${whereaboutsCount} tracked`, tone: 'teal' }
        ]
      },
      {
        title: 'Smart Barangay Features',
        subtitle: 'Resident-facing digital services, response workflows, and newer smart-platform tools.',
        items: [
          { title: 'Document Requests', href: '/admin/super/document-requests', icon: 'fa-file-signature', description: 'Review resident document requests, approval status, and release files.', metric: `${documentRequests} request${documentRequests === 1 ? '' : 's'}`, tone: 'orange' },
          { title: 'Emergency Alerts', href: '/admin/super/emergency-alerts', icon: 'fa-triangle-exclamation', description: 'Respond to fire, crime, medical, and disaster reports from residents.', metric: `${emergencyReports} alert${emergencyReports === 1 ? '' : 's'}`, tone: 'red' },
          { title: 'Events Calendar', href: '/admin/super/events-calendar', icon: 'fa-calendar-week', description: 'Publish assemblies, sports events, medical missions, and community schedules.', metric: `${eventsCount} event${eventsCount === 1 ? '' : 's'}`, tone: 'blue' },
          { title: 'Notification Center', href: '/admin/super/notification-center', icon: 'fa-bell', description: 'Review resident-facing alert categories, unread volume, and delivery records.', metric: `${notificationCount} alert${notificationCount === 1 ? '' : 's'}`, tone: 'teal' },
          { title: 'Digital Resident ID', href: '/admin/super/digital-resident-id', icon: 'fa-id-badge', description: 'Inspect issued digital resident IDs and identity code coverage.', metric: 'Resident ID registry', tone: 'indigo' },
          { title: 'Barangay Assistant', href: '/admin/super/barangay-assistant', icon: 'fa-robot', description: 'Test the practical assistant answers backed by official office data.', metric: 'FAQ assistant', tone: 'purple' },
          { title: 'Community Polls', href: '/admin/super/community-polls', icon: 'fa-square-poll-horizontal', description: 'Create surveys and community feedback polls for residents.', metric: `${pollsCount} poll${pollsCount === 1 ? '' : 's'}`, tone: 'green' },
          { title: 'Smart Reports', href: '/admin/super/smart-reports', icon: 'fa-chart-column', description: 'Review combined resident, request, alert, and activity analytics.', metric: 'Cross-module insights', tone: 'slate' }
        ]
      },
      {
        title: 'System and Infrastructure',
        subtitle: 'Security controls, platform health, automation, and recovery tools.',
        items: [
          { title: 'System Overview', href: '/admin/super/system', icon: 'fa-server', description: 'Check runtime health, memory usage, and platform status.', metric: 'Runtime + DB', tone: 'slate' },
          { title: 'Backup Manager', href: '/admin/super/backups', icon: 'fa-database', description: 'Create and maintain system backup history.', metric: `${backupCount} backup${backupCount === 1 ? '' : 's'}`, tone: 'orange' },
          { title: 'Security Center', href: '/admin/super/security', icon: 'fa-shield-halved', description: 'Configure authentication, session, and access security controls.', metric: 'Security policy', tone: 'red' },
          { title: 'Maintenance Mode', href: '/admin/super/maintenance', icon: 'fa-screwdriver-wrench', description: 'Control maintenance windows and public-site availability.', metric: maintenanceMode && maintenanceMode.enabled ? 'Enabled' : 'Disabled', tone: 'gold' },
          { title: 'Analytics', href: '/admin/super/analytics', icon: 'fa-chart-column', description: 'Review 6-month user, message, and content activity trends.', metric: 'Trend reports', tone: 'blue' },
          { title: 'API Keys', href: '/admin/super/api-keys', icon: 'fa-key', description: 'Issue and revoke system integration credentials.', metric: `${apiKeyCount} key${apiKeyCount === 1 ? '' : 's'}`, tone: 'purple' },
          { title: 'Database Manager', href: '/admin/super/database', icon: 'fa-database', description: 'Inspect data summaries and system-wide record counts.', metric: 'Data tools', tone: 'indigo' },
          { title: 'Logs Viewer', href: '/admin/super/logs', icon: 'fa-file-lines', description: 'Read detailed operational and administrative logs.', metric: `${auditLogs} entries`, tone: 'slate' },
          { title: 'Cron Jobs', href: '/admin/super/cron-jobs', icon: 'fa-clock-rotate-left', description: 'Manage recurring scheduled background tasks.', metric: `${cronCount} job${cronCount === 1 ? '' : 's'}`, tone: 'teal' },
          { title: 'File Manager', href: '/admin/super/files', icon: 'fa-folder-open', description: 'Manage uploaded documents, images, and stored assets.', metric: 'Uploads area', tone: 'green' },
          { title: 'Theme Customizer', href: '/admin/super/theme', icon: 'fa-palette', description: 'Adjust branding colors, typography, and dashboard appearance.', metric: 'Brand settings', tone: 'orange' }
        ]
      }
    ];

    res.render('superAdmin/modules', {
      title: 'All Modules',
      user: req.session.user,
      currentPage: 'super-modules',
      moduleSections,
      summary: {
        totalUsers,
        totalMessages,
        pendingBookings,
        auditLogs
      }
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/users', isSuperAdmin, async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const query = {};
    if (role && role !== 'all') query.role = role;
    if (status && status !== 'all') query.isActive = status === 'active';
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query).sort({ createdAt: -1 }).populate('createdBy', 'username');
    const stats = {
      total: await User.countDocuments(),
      superAdmins: await User.countDocuments({ role: 'super-admin' }),
      admins: await User.countDocuments({ role: 'admin' }),
      treasurers: await User.countDocuments({ role: 'treasurer' }),
      assistantTreasurers: await User.countDocuments({ role: 'assistant-treasurer' }),
      secretaries: await User.countDocuments({ role: 'secretary' }),
      assistantSecretaries: await User.countDocuments({ role: 'assistant-secretary' }),
      users: await User.countDocuments({ role: 'user' }),
      staffUsers: await User.countDocuments({ role: { $in: STAFF_ROLES } }),
      active: await User.countDocuments({ isActive: true }),
      inactive: await User.countDocuments({ isActive: false })
    };

    res.render('superAdmin/users/index', {
      users,
      stats,
      filters: { role, status, search },
      title: 'User Management',
      sessionUser: req.session.user,
      currentPage: 'users',
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/users/create', isSuperAdmin, (req, res) => {
  res.render('superAdmin/users/create', {
    title: 'Create New User',
    sessionUser: req.session.user,
    currentPage: 'users',
    error: null,
    formData: {}
  });
});

router.post('/users/create', isSuperAdmin, upload.single('profileImage'), async (req, res) => {
  try {
    const { username, password, email, fullName, role, contactNumber, address } = req.body;
    if (!username || !password || !email || !fullName) {
      return res.render('superAdmin/users/create', {
        error: 'Username, password, email, and full name are required.',
        formData: req.body,
        title: 'Create New User',
        sessionUser: req.session.user,
        currentPage: 'users'
      });
    }

    const existing = await User.findOne({ $or: [{ username }, { email }] });
    if (existing) {
      return res.render('superAdmin/users/create', {
        error: 'Username or email already exists.',
        formData: req.body,
        title: 'Create New User',
        sessionUser: req.session.user,
        currentPage: 'users'
      });
    }

    const selectedRole = ALL_USER_ROLES.includes(role) ? role : 'user';

    const newUser = new User({
      username,
      password,
      email,
      fullName,
      role: selectedRole,
      contactNumber: contactNumber || '',
      address: address || '',
      profileImage: req.file ? req.file.filename : 'default-user.jpg',
      createdBy: req.session.user.id,
      isActive: true
    });

    await newUser.save();
    await logAudit(req, 'Create User', 'users', { username: newUser.username, role: newUser.role }, 'User', String(newUser._id));
    res.redirect('/admin/super/users?success=User created successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/users/edit/:id', isSuperAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).render('404', { title: 'Page Not Found', user: req.session.user });
    }

    res.render('superAdmin/users/edit', {
      targetUser,
      title: 'Edit User',
      sessionUser: req.session.user,
      currentPage: 'users',
      error: null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/users/edit/:id', isSuperAdmin, upload.single('profileImage'), async (req, res) => {
  try {
    const {
      username, email, fullName, role, contactNumber, address, isActive, newPassword, confirmPassword
    } = req.body;
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).render('404', { title: 'Page Not Found', user: req.session.user });
    }

    const conflict = await User.findOne({ _id: { $ne: req.params.id }, $or: [{ username }, { email }] });
    if (conflict) {
      return res.render('superAdmin/users/edit', {
        targetUser: { ...targetUser.toObject(), ...req.body },
        title: 'Edit User',
        sessionUser: req.session.user,
        currentPage: 'users',
        error: 'Username or email is already used by another account.'
      });
    }

    if (newPassword || confirmPassword) {
      if (newPassword !== confirmPassword) {
        return res.render('superAdmin/users/edit', {
          targetUser: { ...targetUser.toObject(), ...req.body },
          title: 'Edit User',
          sessionUser: req.session.user,
          currentPage: 'users',
          error: 'New password and confirm password do not match.'
        });
      }
      if (String(newPassword || '').trim().length < 8) {
        return res.render('superAdmin/users/edit', {
          targetUser: { ...targetUser.toObject(), ...req.body },
          title: 'Edit User',
          sessionUser: req.session.user,
          currentPage: 'users',
          error: 'New password must be at least 8 characters.'
        });
      }
    }

    const selectedRole = ALL_USER_ROLES.includes(role) ? role : targetUser.role;

    targetUser.username = username;
    targetUser.email = email;
    targetUser.fullName = fullName;
    targetUser.role = selectedRole;
    targetUser.contactNumber = contactNumber || '';
    targetUser.address = address || '';
    targetUser.isActive = isActive === 'on';
    if (newPassword && String(newPassword).trim()) {
      targetUser.password = String(newPassword).trim();
      targetUser.mustChangePassword = true;
      targetUser.passwordResetToken = null;
      targetUser.passwordResetExpiresAt = null;
    }
    if (req.file) targetUser.profileImage = req.file.filename;
    await targetUser.save();

    await logAudit(req, 'Update User', 'users', {
      username: targetUser.username,
      role: targetUser.role,
      passwordUpdated: !!(newPassword && String(newPassword).trim())
    }, 'User', String(targetUser._id));
    res.redirect('/admin/super/users?success=User updated successfully');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/users/view/:id', isSuperAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id).populate('createdBy', 'username fullName');
    if (!targetUser) {
      return res.status(404).render('404', { title: 'Page Not Found', user: req.session.user });
    }

    const stats = {
      announcements: await Announcement.countDocuments({ createdBy: targetUser._id }),
      messages: await Contact.countDocuments({ userId: targetUser._id })
    };

    res.render('superAdmin/users/view', {
      targetUser,
      stats,
      title: 'User Details',
      sessionUser: req.session.user,
      currentPage: 'users'
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.post('/users/reset-password/:id', isSuperAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ success: false, error: 'User not found' });

    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    const tempPassword = generateTempPassword(24);
    targetUser.password = tempPassword;
    targetUser.mustChangePassword = true;
    targetUser.passwordResetToken = tokenHash;
    targetUser.passwordResetExpiresAt = new Date(Date.now() + (1000 * 60 * 60 * 24));
    await targetUser.save();
    await logAudit(req, 'Reset Password', 'users', { username: targetUser.username }, 'User', String(targetUser._id));

    const origin = `${req.protocol}://${req.get('host')}`;
    res.json({
      success: true,
      message: `Password reset initiated for ${targetUser.username}. Share the one-time reset link securely.`,
      resetUrl: `${origin}/admin/reset-password/${resetToken}`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
});

router.post('/users/toggle-status/:id', isSuperAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ success: false, error: 'User not found' });

    targetUser.isActive = !targetUser.isActive;
    await targetUser.save();
    await logAudit(req, 'Toggle User Status', 'users', { username: targetUser.username, isActive: targetUser.isActive }, 'User', String(targetUser._id));

    res.json({ success: true, isActive: targetUser.isActive });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
});

const deleteUser = async (req, res) => {
  try {
    if (req.params.id === req.session.user.id) {
      return respond(req, res, '/admin/super/users?error=Cannot delete your own account', { success: false, error: 'Cannot delete your own account' });
    }

    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return respond(req, res, '/admin/super/users?error=User not found', { success: false, error: 'User not found' });
    }

    await User.findByIdAndDelete(req.params.id);
    await logAudit(req, 'Delete User', 'users', { username: targetUser.username }, 'User', String(req.params.id));
    return respond(req, res, '/admin/super/users?success=User deleted successfully', { success: true, message: 'User deleted successfully' });
  } catch (err) {
    console.error(err);
    return respond(req, res, '/admin/super/users?error=Failed to delete user', { success: false, error: 'Server Error' });
  }
};

router.delete('/users/delete/:id', isSuperAdmin, deleteUser);
router.post('/users/delete/:id', isSuperAdmin, deleteUser);

router.get('/settings', isSuperAdmin, async (req, res) => {
  try {
    const [general, security, theme] = await Promise.all([
      getSetting('general_settings'),
      getSetting('security_settings'),
      getSetting('theme_settings')
    ]);

    res.render('superAdmin/settings', {
      title: 'System Settings',
      user: req.session.user,
      currentPage: 'settings',
      success: req.query.success,
      error: req.query.error,
      general,
      security,
      theme
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/settings?error=Unable to load settings');
  }
});

router.post('/settings', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      barangayName: req.body.barangayName || DEFAULT_SETTINGS.general_settings.barangayName,
      barangayAddress: req.body.barangayAddress || DEFAULT_SETTINGS.general_settings.barangayAddress,
      contactEmail: req.body.contactEmail || DEFAULT_SETTINGS.general_settings.contactEmail,
      contactPhone: req.body.contactPhone || DEFAULT_SETTINGS.general_settings.contactPhone
    };
    await saveSetting('general_settings', payload, req.session.user.id);
    await logAudit(req, 'Update General Settings', 'settings', payload);
    res.redirect('/admin/super/settings?success=Settings updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/settings?error=Failed to update settings');
  }
});

router.post('/security-settings', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      sessionTimeout: Number(req.body.sessionTimeout) || DEFAULT_SETTINGS.security_settings.sessionTimeout,
      maxLoginAttempts: Number(req.body.maxLoginAttempts) || DEFAULT_SETTINGS.security_settings.maxLoginAttempts,
      twoFactorAuth: req.body.twoFactorAuth === 'on',
      allowRegistration: req.body.allowRegistration === 'on',
      passwordMinLength: Number(req.body.passwordMinLength) || DEFAULT_SETTINGS.security_settings.passwordMinLength
    };
    await saveSetting('security_settings', payload, req.session.user.id);
    await logAudit(req, 'Update Security Settings', 'security', payload);
    res.redirect('/admin/super/settings?success=Security settings updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/settings?error=Failed to update security settings');
  }
});

router.post('/appearance-settings', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      primaryColor: req.body.primaryColor || DEFAULT_SETTINGS.theme_settings.primaryColor,
      secondaryColor: req.body.secondaryColor || DEFAULT_SETTINGS.theme_settings.secondaryColor,
      accentColor: req.body.accentColor || DEFAULT_SETTINGS.theme_settings.accentColor,
      fontFamily: req.body.fontFamily || DEFAULT_SETTINGS.theme_settings.fontFamily,
      logoUrl: req.body.logoUrl || DEFAULT_SETTINGS.theme_settings.logoUrl
    };
    await saveSetting('theme_settings', payload, req.session.user.id);
    await logAudit(req, 'Update Theme Settings', 'theme', payload);
    res.redirect('/admin/super/settings?success=Appearance settings updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/settings?error=Failed to update appearance settings');
  }
});

router.post('/settings/change-password', isSuperAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (newPassword !== confirmPassword) {
      return res.redirect('/admin/super/settings?error=Passwords do not match');
    }

    if (String(newPassword || '').trim().length < 8) {
      return res.redirect('/admin/super/settings?error=New password must be at least 8 characters.');
    }

    const user = await User.findById(req.session.user.id);
    if (!user) {
      return res.redirect('/admin/super/settings?error=Unable to load current user.');
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.redirect('/admin/super/settings?error=Current password is incorrect');
    }

    user.password = String(newPassword).trim();
    user.mustChangePassword = false;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    req.session.forcePasswordChange = false;

    await logAudit(req, 'Change Own Password', 'settings', { username: user.username }, 'User', String(user._id));
    return res.redirect('/admin/super/settings?success=Password changed successfully');
  } catch (err) {
    console.error(err);
    return res.redirect('/admin/super/settings?error=Failed to change password');
  }
});

router.get('/roles', isSuperAdmin, async (req, res) => {
  try {
    const permissions = {
      ...clone(DEFAULT_SETTINGS.roles_permissions),
      ...(await getSetting('roles_permissions') || {})
    };
    res.render('superAdmin/module', {
      title: 'Role & Permissions Manager',
      user: req.session.user,
      currentPage: 'roles',
      moduleKey: 'roles',
      data: { permissions },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/roles', isSuperAdmin, async (req, res) => {
  try {
    const permissions = {
      'super-admin': toList(req.body.superAdminPermissions),
      admin: toList(req.body.adminPermissions),
      treasurer: toList(req.body.treasurerPermissions),
      'assistant-treasurer': toList(req.body.assistantTreasurerPermissions),
      secretary: toList(req.body.secretaryPermissions),
      'assistant-secretary': toList(req.body.assistantSecretaryPermissions),
      user: toList(req.body.userPermissions)
    };
    await saveSetting('roles_permissions', permissions, req.session.user.id);
    await logAudit(req, 'Update Role Permissions', 'roles', permissions);
    res.redirect('/admin/super/roles?success=Roles and permissions updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/roles?error=Unable to update roles');
  }
});

router.get('/audit', isSuperAdmin, async (req, res) => {
  try {
    const page = Number(req.query.page) > 0 ? Number(req.query.page) : 1;
    const limit = 20;
    const skip = (page - 1) * limit;
    const filter = {};
    if (req.query.module && req.query.module !== 'all') filter.module = req.query.module;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.search) {
      filter.$or = [
        { actorName: { $regex: req.query.search, $options: 'i' } },
        { action: { $regex: req.query.search, $options: 'i' } },
        { targetId: { $regex: req.query.search, $options: 'i' } }
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);

    res.render('superAdmin/module', {
      title: 'Audit Trail System',
      user: req.session.user,
      currentPage: 'audit',
      moduleKey: 'audit',
      data: {
        logs,
        filter: {
          module: req.query.module || 'all',
          status: req.query.status || 'all',
          search: req.query.search || ''
        },
        pagination: {
          page,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          hasPrev: page > 1,
          hasNext: page < Math.ceil(total / limit)
        }
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/logs', isSuperAdmin, async (req, res) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.render('superAdmin/logs', {
      title: 'System Logs Viewer',
      user: req.session.user,
      currentPage: 'logs',
      logs
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/logs-viewer', isSuperAdmin, (req, res) => res.redirect('/admin/super/logs'));

router.get('/backups', isSuperAdmin, async (req, res) => {
  try {
    const backups = await getSetting('backup_history');
    res.render('superAdmin/module', {
      title: 'Backup Manager',
      user: req.session.user,
      currentPage: 'backups',
      moduleKey: 'backups',
      data: { backups },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/backup', isSuperAdmin, (req, res) => res.redirect('/admin/super/backups'));

router.post('/backups/create', isSuperAdmin, async (req, res) => {
  try {
    const backups = await getSetting('backup_history');
    const counts = await Promise.all([
      User.countDocuments(),
      Announcement.countDocuments(),
      Official.countDocuments(),
      Service.countDocuments(),
      Contact.countDocuments()
    ]);

    const entry = {
      id: createId('bkp'),
      fileName: `backup-${Date.now()}.json`,
      type: req.body.backupType || 'full',
      createdAt: new Date().toISOString(),
      createdBy: req.session.user.username,
      size: `${(counts.reduce((a, b) => a + b, 0) * 0.02 + 1).toFixed(2)} MB`,
      status: 'completed'
    };

    backups.unshift(entry);
    await saveSetting('backup_history', backups, req.session.user.id);
    await logAudit(req, 'Create Backup', 'backups', entry, 'Backup', entry.id);
    res.redirect('/admin/super/backups?success=Backup created successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/backups?error=Failed to create backup');
  }
});

router.post('/backups/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const backups = await getSetting('backup_history');
    await saveSetting('backup_history', backups.filter((x) => x.id !== req.params.id), req.session.user.id);
    await logAudit(req, 'Delete Backup Record', 'backups', {}, 'Backup', req.params.id);
    res.redirect('/admin/super/backups?success=Backup record deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/backups?error=Failed to delete backup record');
  }
});

router.get('/security', isSuperAdmin, async (req, res) => {
  try {
    const security = await getSetting('security_settings');
    res.render('superAdmin/module', {
      title: 'Security Settings',
      user: req.session.user,
      currentPage: 'security',
      moduleKey: 'security',
      data: { security },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/security', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      sessionTimeout: Number(req.body.sessionTimeout) || DEFAULT_SETTINGS.security_settings.sessionTimeout,
      maxLoginAttempts: Number(req.body.maxLoginAttempts) || DEFAULT_SETTINGS.security_settings.maxLoginAttempts,
      twoFactorAuth: req.body.twoFactorAuth === 'on',
      allowRegistration: req.body.allowRegistration === 'on',
      passwordMinLength: Number(req.body.passwordMinLength) || DEFAULT_SETTINGS.security_settings.passwordMinLength
    };
    await saveSetting('security_settings', payload, req.session.user.id);
    await logAudit(req, 'Update Security Settings', 'security', payload);
    res.redirect('/admin/super/security?success=Security settings saved');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/security?error=Unable to save security settings');
  }
});

router.get('/maintenance', isSuperAdmin, async (req, res) => {
  try {
    const maintenance = await getSetting('maintenance_mode');
    res.render('superAdmin/module', {
      title: 'System Maintenance Mode',
      user: req.session.user,
      currentPage: 'maintenance',
      moduleKey: 'maintenance',
      data: { maintenance },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/maintenance', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      enabled: req.body.enabled === 'on',
      message: req.body.message || DEFAULT_SETTINGS.maintenance_mode.message,
      allowAdminAccess: req.body.allowAdminAccess === 'on'
    };
    await saveSetting('maintenance_mode', payload, req.session.user.id);
    await logAudit(req, payload.enabled ? 'Enable Maintenance Mode' : 'Disable Maintenance Mode', 'maintenance', payload);
    res.redirect('/admin/super/maintenance?success=Maintenance settings updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/maintenance?error=Unable to update maintenance mode');
  }
});

router.get('/bookings', isSuperAdmin, async (req, res) => {
  try {
    const status = req.query.status || 'all';
    const facility = req.query.facility || 'all';
    const bookingDate = req.query.bookingDate || '';
    const search = String(req.query.search || '').trim();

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
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { contactNumber: { $regex: search, $options: 'i' } },
        { bookingEmail: { $regex: search, $options: 'i' } }
      ];
    }

    const [bookings, bookingCatalog, stats] = await Promise.all([
      Booking.find(query).sort({ bookingDate: -1, startTime: 1, createdAt: -1 }).lean(),
      getBookingCatalog(),
      Promise.all([
        Booking.countDocuments(),
        Booking.countDocuments({ status: 'pending' }),
        Booking.countDocuments({ status: 'approved' }),
        Booking.countDocuments({ status: 'rejected' }),
        Booking.countDocuments({ status: 'completed' })
      ]).then(([total, pending, approved, rejected, completed]) => ({
        total, pending, approved, rejected, completed
      }))
    ]);

    res.render('superAdmin/module', {
      title: 'Booking System',
      user: req.session.user,
      currentPage: 'bookings',
      moduleKey: 'bookings',
      data: {
        bookings,
        stats,
        filters: { status, facility, bookingDate, search },
        vehicleOptions: bookingCatalog.vehicles,
        gymOptions: bookingCatalog.gyms
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/bookings/create', isSuperAdmin, async (req, res) => {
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
      return res.redirect('/admin/super/bookings?error=Please complete all required fields');
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.redirect('/admin/super/bookings?error=Please provide a valid email address');
    }
    if (!['vehicle', 'basketball_gym'].includes(facilityType)) {
      return res.redirect('/admin/super/bookings?error=Invalid facility type');
    }

    const bookingCatalog = await getBookingCatalog();
    const selectedVehicle = facilityType === 'vehicle' ? bookingCatalog.vehicleMap[vehicleType] : null;
    const selectedGym = facilityType === 'basketball_gym' ? bookingCatalog.gymMap[gymName] : null;
    if (facilityType === 'vehicle' && !selectedVehicle) {
      return res.redirect('/admin/super/bookings?error=Please select a valid vehicle option');
    }
    if (facilityType === 'basketball_gym' && !selectedGym) {
      return res.redirect('/admin/super/bookings?error=Please select a valid gym option');
    }

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes < 0 || endMinutes < 0 || endMinutes <= startMinutes) {
      return res.redirect('/admin/super/bookings?error=Invalid booking time range');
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

    const existing = await Booking.find(conflictQuery).lean();
    const conflict = existing.some((item) => {
      const itemStart = toMinutes(item.startTime);
      const itemEnd = toMinutes(item.endTime);
      return hasOverlap(startMinutes, endMinutes, itemStart, itemEnd);
    });
    if (conflict) {
      return res.redirect('/admin/super/bookings?error=Selected time slot is already booked');
    }

    const estimatedHours = Number(((endMinutes - startMinutes) / 60).toFixed(2));
    const ratePerHour = facilityType === 'vehicle'
      ? Number(selectedVehicle.ratePerHour || 0)
      : Number(selectedGym.ratePerHour || 0);
    const estimatedAmount = Number((estimatedHours * ratePerHour).toFixed(2));

    const booking = await Booking.create({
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

    await logAudit(req, 'Create Booking', 'bookings', {
      requester: booking.fullName,
      facilityType: booking.facilityType
    }, 'Booking', String(booking._id));

    res.redirect('/admin/super/bookings?success=Booking created successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/bookings?error=Failed to create booking');
  }
});

router.post('/bookings/status/:id', isSuperAdmin, async (req, res) => {
  try {
    const { status, adminRemarks } = req.body;
    if (!['pending', 'approved', 'rejected', 'cancelled', 'completed'].includes(status)) {
      return res.redirect('/admin/super/bookings?error=Invalid status');
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.redirect('/admin/super/bookings?error=Booking not found');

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
    await logAudit(req, 'Update Booking Status', 'bookings', {
      status,
      bookingId: String(booking._id)
    }, 'Booking', String(booking._id));

    res.redirect('/admin/super/bookings?success=Booking updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/bookings?error=Failed to update booking');
  }
});

router.post('/bookings/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.redirect('/admin/super/bookings?error=Booking not found');
    await Booking.findByIdAndDelete(req.params.id);
    await logAudit(req, 'Delete Booking', 'bookings', { bookingId: String(req.params.id) }, 'Booking', String(req.params.id));
    res.redirect('/admin/super/bookings?success=Booking deleted successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/bookings?error=Failed to delete booking');
  }
});

router.get('/bookings/export/csv', isSuperAdmin, async (req, res) => {
  try {
    const bookings = await Booking.find().sort({ createdAt: -1 }).lean();
    const clean = (value) => String(value == null ? '' : value).replace(/,/g, ';').replace(/\r?\n/g, ' ');
    const rows = [
      'Requester,Contact,Email,Facility,Vehicle,Gym,Booking Date,Start Time,End Time,Purpose,Pickup,Destination,Driver Name,Driver Contact,Driver Email,Driver License,Driver Experience,Rate Per Hour,Estimated Hours,Estimated Amount,Status,Admin Remarks,Created At'
    ];

    bookings.forEach((booking) => {
      rows.push([
        clean(booking.fullName),
        clean(booking.contactNumber || ''),
        clean(booking.bookingEmail || ''),
        clean(booking.facilityType),
        clean(booking.vehicleName || booking.vehicleType || ''),
        clean(booking.gymName || ''),
        new Date(booking.bookingDate).toISOString().slice(0, 10),
        clean(booking.startTime),
        clean(booking.endTime),
        clean(booking.purpose || ''),
        clean(booking.pickupLocation || ''),
        clean(booking.destination || ''),
        clean(booking.driverName || ''),
        clean(booking.driverContact || ''),
        clean(booking.driverEmail || ''),
        clean(booking.driverLicense || ''),
        clean(booking.driverExperience || ''),
        Number(booking.ratePerHour || 0).toFixed(2),
        Number(booking.estimatedHours || 0).toFixed(2),
        Number(booking.estimatedAmount || 0).toFixed(2),
        clean(booking.status),
        clean(booking.adminRemarks || ''),
        new Date(booking.createdAt).toISOString()
      ].join(','));
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=\"super-admin-bookings.csv\"');
    res.send(rows.join('\n'));
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/bookings?error=Failed to export bookings');
  }
});

router.get('/drivers', isSuperAdmin, async (req, res) => {
  try {
    const [drivers, bookingCatalog] = await Promise.all([
      getDriverCatalog(),
      getBookingCatalog()
    ]);

    const sortedDrivers = [...drivers].sort((a, b) => {
      if ((a.isActive !== false) === (b.isActive !== false)) {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      }
      return a.isActive === false ? 1 : -1;
    });

    res.render('superAdmin/module', {
      title: 'Driver Manager',
      user: req.session.user,
      currentPage: 'drivers',
      moduleKey: 'drivers',
      data: {
        drivers: sortedDrivers,
        vehicleOptions: bookingCatalog.vehicles
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/drivers/create', isSuperAdmin, async (req, res) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const contactNumber = String(req.body.contactNumber || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const licenseNumber = String(req.body.licenseNumber || '').trim();
    const vehicleType = String(req.body.vehicleType || '').trim();
    const experienceYears = Number(req.body.experienceYears || 0);
    const ratePerHour = Number(req.body.ratePerHour || 0);
    const isActive = req.body.isActive === 'on';

    if (!fullName || !contactNumber || !email || !vehicleType || !licenseNumber || ratePerHour <= 0) {
      return res.redirect('/admin/super/drivers?error=Please complete all required driver fields');
    }
    if (!isValidEmail(email)) return res.redirect('/admin/super/drivers?error=Please provide a valid driver email');

    const bookingCatalog = await getBookingCatalog();
    if (!bookingCatalog.vehicleMap[vehicleType]) {
      return res.redirect('/admin/super/drivers?error=Invalid assigned vehicle');
    }

    const drivers = await getDriverCatalog();
    const newDriver = {
      id: createId('drv'),
      fullName,
      contactNumber,
      email,
      licenseNumber,
      vehicleType,
      experienceYears: Number.isFinite(experienceYears) ? experienceYears : 0,
      ratePerHour,
      isActive,
      createdAt: new Date().toISOString()
    };
    drivers.unshift(newDriver);
    await saveSetting('drivers_catalog', drivers, req.session.user.id);
    await logAudit(req, 'Create Driver', 'drivers', {
      fullName,
      vehicleType
    }, 'Driver', newDriver.id);

    res.redirect('/admin/super/drivers?success=Driver created successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/drivers?error=Failed to create driver');
  }
});

router.post('/drivers/edit/:id', isSuperAdmin, async (req, res) => {
  try {
    const drivers = await getDriverCatalog();
    const index = drivers.findIndex((driver) => driver.id === req.params.id);
    if (index === -1) return res.redirect('/admin/super/drivers?error=Driver not found');

    const fullName = String(req.body.fullName || '').trim();
    const contactNumber = String(req.body.contactNumber || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const licenseNumber = String(req.body.licenseNumber || '').trim();
    const vehicleType = String(req.body.vehicleType || '').trim();
    const experienceYears = Number(req.body.experienceYears || 0);
    const ratePerHour = Number(req.body.ratePerHour || 0);
    const isActive = req.body.isActive === 'on';

    if (!fullName || !contactNumber || !email || !vehicleType || !licenseNumber || ratePerHour <= 0) {
      return res.redirect('/admin/super/drivers?error=Please complete all required driver fields');
    }
    if (!isValidEmail(email)) return res.redirect('/admin/super/drivers?error=Please provide a valid driver email');

    const bookingCatalog = await getBookingCatalog();
    if (!bookingCatalog.vehicleMap[vehicleType]) {
      return res.redirect('/admin/super/drivers?error=Invalid assigned vehicle');
    }

    drivers[index] = {
      ...drivers[index],
      fullName,
      contactNumber,
      email,
      licenseNumber,
      vehicleType,
      experienceYears: Number.isFinite(experienceYears) ? experienceYears : 0,
      ratePerHour,
      isActive,
      updatedAt: new Date().toISOString()
    };
    await saveSetting('drivers_catalog', drivers, req.session.user.id);
    await logAudit(req, 'Update Driver', 'drivers', {
      driverId: req.params.id,
      fullName
    }, 'Driver', req.params.id);

    res.redirect('/admin/super/drivers?success=Driver updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/drivers?error=Failed to update driver');
  }
});

router.post('/drivers/toggle/:id', isSuperAdmin, async (req, res) => {
  try {
    const drivers = await getDriverCatalog();
    const index = drivers.findIndex((driver) => driver.id === req.params.id);
    if (index === -1) return res.redirect('/admin/super/drivers?error=Driver not found');

    drivers[index].isActive = drivers[index].isActive === false;
    drivers[index].updatedAt = new Date().toISOString();
    await saveSetting('drivers_catalog', drivers, req.session.user.id);
    await logAudit(req, drivers[index].isActive ? 'Activate Driver' : 'Deactivate Driver', 'drivers', {
      driverId: req.params.id,
      fullName: drivers[index].fullName
    }, 'Driver', req.params.id);

    res.redirect('/admin/super/drivers?success=Driver status updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/drivers?error=Failed to update driver status');
  }
});

router.post('/drivers/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const drivers = await getDriverCatalog();
    const target = drivers.find((driver) => driver.id === req.params.id);
    if (!target) return res.redirect('/admin/super/drivers?error=Driver not found');
    await saveSetting('drivers_catalog', drivers.filter((driver) => driver.id !== req.params.id), req.session.user.id);
    await logAudit(req, 'Delete Driver', 'drivers', { fullName: target.fullName }, 'Driver', req.params.id);
    res.redirect('/admin/super/drivers?success=Driver deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/drivers?error=Failed to delete driver');
  }
});

const normalizeOfficeEntryPayload = (body) => {
  const allowedStatuses = ['open', 'ongoing', 'completed', 'cancelled'];
  const amount = Number(body.amount || 0);
  const normalizedEmail = cleanText(body.email).toLowerCase();

  return {
    title: cleanText(body.title),
    owner: cleanText(body.owner),
    contactNumber: cleanText(body.contactNumber),
    email: normalizedEmail,
    amount: Number.isFinite(amount) && amount > 0 ? Number(amount.toFixed(2)) : 0,
    activityDate: cleanText(body.activityDate),
    status: allowedStatuses.includes(body.status) ? body.status : 'open',
    notes: cleanText(body.notes)
  };
};

router.get('/office-operations', isSuperAdmin, async (req, res) => {
  try {
    const officeOps = normalizeOfficeOperations(await getSetting('office_operations'));
    const stats = OFFICE_OPERATION_FEATURES.map((feature) => ({
      key: feature.key,
      title: feature.title,
      total: Array.isArray(officeOps[feature.key]) ? officeOps[feature.key].length : 0
    }));

    res.render('superAdmin/module', {
      title: 'Office Operations Manager',
      user: req.session.user,
      currentPage: 'office-operations',
      moduleKey: 'office-operations',
      data: {
        officeOps,
        featureConfigs: OFFICE_OPERATION_FEATURES,
        stats
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/office-operations/:feature/create', isSuperAdmin, async (req, res) => {
  try {
    const feature = OFFICE_OPERATION_FEATURES.find((item) => item.key === req.params.feature);
    if (!feature) return res.redirect('/admin/super/office-operations?error=Invalid office feature');

    const payload = normalizeOfficeEntryPayload(req.body);
    if (!payload.title || !payload.owner) {
      return res.redirect('/admin/super/office-operations?error=Please provide title and assigned person');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/super/office-operations?error=Please provide a valid email address');
    }

    const officeOps = normalizeOfficeOperations(await getSetting('office_operations'));
    const entry = {
      id: createId('ops'),
      ...payload,
      createdBy: req.session.user.username,
      createdAt: new Date().toISOString(),
      updatedAt: ''
    };
    officeOps[feature.key].unshift(entry);

    await saveSetting('office_operations', officeOps, req.session.user.id);
    await logAudit(req, `Create ${feature.title} Entry`, 'office-operations', {
      feature: feature.key,
      title: entry.title
    }, 'OfficeOperation', entry.id);

    res.redirect('/admin/super/office-operations?success=Entry created successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/office-operations?error=Failed to create entry');
  }
});

router.post('/office-operations/:feature/update/:id', isSuperAdmin, async (req, res) => {
  try {
    const feature = OFFICE_OPERATION_FEATURES.find((item) => item.key === req.params.feature);
    if (!feature) return res.redirect('/admin/super/office-operations?error=Invalid office feature');

    const payload = normalizeOfficeEntryPayload(req.body);
    if (!payload.title || !payload.owner) {
      return res.redirect('/admin/super/office-operations?error=Please provide title and assigned person');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/super/office-operations?error=Please provide a valid email address');
    }

    const officeOps = normalizeOfficeOperations(await getSetting('office_operations'));
    const targetIndex = officeOps[feature.key].findIndex((item) => item.id === req.params.id);
    if (targetIndex === -1) return res.redirect('/admin/super/office-operations?error=Entry not found');

    officeOps[feature.key][targetIndex] = {
      ...officeOps[feature.key][targetIndex],
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: req.session.user.username
    };

    await saveSetting('office_operations', officeOps, req.session.user.id);
    await logAudit(req, `Update ${feature.title} Entry`, 'office-operations', {
      feature: feature.key,
      entryId: req.params.id
    }, 'OfficeOperation', req.params.id);

    res.redirect('/admin/super/office-operations?success=Entry updated successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/office-operations?error=Failed to update entry');
  }
});

router.post('/office-operations/:feature/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const feature = OFFICE_OPERATION_FEATURES.find((item) => item.key === req.params.feature);
    if (!feature) return res.redirect('/admin/super/office-operations?error=Invalid office feature');

    const officeOps = normalizeOfficeOperations(await getSetting('office_operations'));
    const target = officeOps[feature.key].find((item) => item.id === req.params.id);
    if (!target) return res.redirect('/admin/super/office-operations?error=Entry not found');

    officeOps[feature.key] = officeOps[feature.key].filter((item) => item.id !== req.params.id);
    await saveSetting('office_operations', officeOps, req.session.user.id);
    await logAudit(req, `Delete ${feature.title} Entry`, 'office-operations', {
      feature: feature.key,
      title: target.title
    }, 'OfficeOperation', req.params.id);

    res.redirect('/admin/super/office-operations?success=Entry deleted successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/office-operations?error=Failed to delete entry');
  }
});

router.get('/whereabouts/stream', isSuperAdmin, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  try {
    const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
    const snapshot = buildWhereaboutsViewModel(tracker, {});
    const connectedPayload = JSON.stringify({
      type: 'connected',
      at: new Date().toISOString(),
      stats: snapshot.stats
    });
    res.write(`event: connected\ndata: ${connectedPayload}\n\n`);
  } catch (error) {
    const connectedPayload = JSON.stringify({ type: 'connected', at: new Date().toISOString() });
    res.write(`event: connected\ndata: ${connectedPayload}\n\n`);
  }

  const heartbeat = setInterval(() => {
    res.write(`event: ping\ndata: {"at":"${new Date().toISOString()}"}\n\n`);
  }, 25000);

  whereaboutsSubscribers.add(res);

  req.on('close', () => {
    clearInterval(heartbeat);
    whereaboutsSubscribers.delete(res);
  });
});

router.get('/whereabouts', isSuperAdmin, async (req, res) => {
  try {
    const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
    const viewModel = buildWhereaboutsViewModel(tracker, req.query || {});

    res.render('superAdmin/module', {
      title: 'Whereabouts Tracker',
      user: req.session.user,
      currentPage: 'whereabouts',
      moduleKey: 'whereabouts',
      data: {
        entries: viewModel.entries,
        stats: viewModel.stats,
        filter: viewModel.filter,
        entityOptions: WHEREABOUTS_ENTITY_TYPES,
        statusOptions: WHEREABOUTS_STATUSES
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/whereabouts/create', isSuperAdmin, async (req, res) => {
  try {
    const payload = normalizeWhereaboutsPayload(req.body);
    if (!payload.subjectName || !payload.locationLabel) {
      return res.redirect('/admin/super/whereabouts?error=Name and current location are required');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/super/whereabouts?error=Please provide a valid email address');
    }

    const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
    const entry = {
      id: createId('loc'),
      ...payload,
      createdAt: new Date().toISOString(),
      createdBy: req.session.user.username,
      updatedAt: ''
    };

    tracker.unshift(entry);
    await saveSetting('whereabouts_tracker', tracker, req.session.user.id);
    await logAudit(req, 'Create Whereabouts Entry', 'whereabouts', {
      subjectName: entry.subjectName,
      entityType: entry.entityType,
      status: entry.status
    }, 'Whereabouts', entry.id);
    await broadcastWhereaboutsUpdate({
      action: 'created',
      actorName: req.session.user ? req.session.user.username : 'system'
    });

    res.redirect('/admin/super/whereabouts?success=Whereabouts record created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/whereabouts?error=Failed to create whereabouts record');
  }
});

router.post('/whereabouts/update/:id', isSuperAdmin, async (req, res) => {
  try {
    const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
    const targetIndex = tracker.findIndex((entry) => entry.id === req.params.id);
    if (targetIndex === -1) return res.redirect('/admin/super/whereabouts?error=Whereabouts record not found');

    const payload = normalizeWhereaboutsPayload(req.body);
    if (!payload.subjectName || !payload.locationLabel) {
      return res.redirect('/admin/super/whereabouts?error=Name and current location are required');
    }
    if (payload.email && !isValidEmail(payload.email)) {
      return res.redirect('/admin/super/whereabouts?error=Please provide a valid email address');
    }

    tracker[targetIndex] = {
      ...tracker[targetIndex],
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: req.session.user.username
    };

    await saveSetting('whereabouts_tracker', tracker, req.session.user.id);
    await logAudit(req, 'Update Whereabouts Entry', 'whereabouts', {
      id: req.params.id,
      subjectName: tracker[targetIndex].subjectName,
      status: tracker[targetIndex].status
    }, 'Whereabouts', req.params.id);
    await broadcastWhereaboutsUpdate({
      action: 'updated',
      actorName: req.session.user ? req.session.user.username : 'system'
    });

    res.redirect('/admin/super/whereabouts?success=Whereabouts record updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/whereabouts?error=Failed to update whereabouts record');
  }
});

router.post('/whereabouts/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const tracker = normalizeWhereaboutsTracker(await getSetting('whereabouts_tracker'));
    const target = tracker.find((entry) => entry.id === req.params.id);
    if (!target) return res.redirect('/admin/super/whereabouts?error=Whereabouts record not found');

    const updatedTracker = tracker.filter((entry) => entry.id !== req.params.id);
    await saveSetting('whereabouts_tracker', updatedTracker, req.session.user.id);
    await logAudit(req, 'Delete Whereabouts Entry', 'whereabouts', {
      subjectName: target.subjectName
    }, 'Whereabouts', req.params.id);
    await broadcastWhereaboutsUpdate({
      action: 'deleted',
      actorName: req.session.user ? req.session.user.username : 'system'
    });

    res.redirect('/admin/super/whereabouts?success=Whereabouts record deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/whereabouts?error=Failed to delete whereabouts record');
  }
});

router.get('/website-content', isSuperAdmin, async (req, res) => {
  try {
    const websiteContent = await getSetting('website_content');
    res.render('superAdmin/module', {
      title: 'Website Content Manager',
      user: req.session.user,
      currentPage: 'website-content',
      moduleKey: 'website-content',
      data: { websiteContent },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/website-content', isSuperAdmin, async (req, res) => {
  try {
    const establishedYearRaw = Number(req.body.establishedYear);
    const payload = {
      establishedYear: Number.isFinite(establishedYearRaw) && establishedYearRaw > 0
        ? establishedYearRaw
        : DEFAULT_SETTINGS.website_content.establishedYear,
      aboutHistory: req.body.aboutHistory || DEFAULT_SETTINGS.website_content.aboutHistory,
      aboutMission: req.body.aboutMission || DEFAULT_SETTINGS.website_content.aboutMission,
      aboutVision: req.body.aboutVision || DEFAULT_SETTINGS.website_content.aboutVision,
      contactAddress: req.body.contactAddress || DEFAULT_SETTINGS.website_content.contactAddress,
      contactPhonePrimary: req.body.contactPhonePrimary || DEFAULT_SETTINGS.website_content.contactPhonePrimary,
      contactPhoneSecondary: req.body.contactPhoneSecondary || DEFAULT_SETTINGS.website_content.contactPhoneSecondary,
      contactEmailPrimary: req.body.contactEmailPrimary || DEFAULT_SETTINGS.website_content.contactEmailPrimary,
      contactEmailSecondary: req.body.contactEmailSecondary || DEFAULT_SETTINGS.website_content.contactEmailSecondary,
      officeHoursWeekday: req.body.officeHoursWeekday || DEFAULT_SETTINGS.website_content.officeHoursWeekday,
      officeHoursWeekend: req.body.officeHoursWeekend || DEFAULT_SETTINGS.website_content.officeHoursWeekend,
      mapEmbedUrl: normalizeMapEmbedUrl(req.body.mapEmbedUrl)
    };

    if (!isValidEmail(payload.contactEmailPrimary) || !isValidEmail(payload.contactEmailSecondary)) {
      return res.redirect('/admin/super/website-content?error=Please provide valid contact email addresses');
    }

    await saveSetting('website_content', payload, req.session.user.id);
    await logAudit(req, 'Update Website Content', 'website-content', {
      mapEmbedUrl: payload.mapEmbedUrl
    });

    res.redirect('/admin/super/website-content?success=Website content updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/website-content?error=Failed to update website content');
  }
});

router.get('/home-content', isSuperAdmin, async (req, res) => {
  try {
    const homeContent = await getSetting('home_page_content');
    res.render('superAdmin/module', {
      title: 'Home Page Editor',
      user: req.session.user,
      currentPage: 'home-content',
      moduleKey: 'home-content',
      data: { homeContent },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/home-content', isSuperAdmin, async (req, res) => {
  try {
    const payload = {
      heroTitle: req.body.heroTitle || DEFAULT_SETTINGS.home_page_content.heroTitle,
      heroSubtitle: req.body.heroSubtitle || DEFAULT_SETTINGS.home_page_content.heroSubtitle,
      heroPrimaryLabel: req.body.heroPrimaryLabel || DEFAULT_SETTINGS.home_page_content.heroPrimaryLabel,
      heroPrimaryUrl: req.body.heroPrimaryUrl || DEFAULT_SETTINGS.home_page_content.heroPrimaryUrl,
      heroSecondaryLabel: req.body.heroSecondaryLabel || DEFAULT_SETTINGS.home_page_content.heroSecondaryLabel,
      heroSecondaryUrl: req.body.heroSecondaryUrl || DEFAULT_SETTINGS.home_page_content.heroSecondaryUrl,
      heroImageUrl: req.body.heroImageUrl || DEFAULT_SETTINGS.home_page_content.heroImageUrl,
      featuresTitle: req.body.featuresTitle || DEFAULT_SETTINGS.home_page_content.featuresTitle,
      featuresSubtitle: req.body.featuresSubtitle || DEFAULT_SETTINGS.home_page_content.featuresSubtitle,
      feature1Title: req.body.feature1Title || DEFAULT_SETTINGS.home_page_content.feature1Title,
      feature1Description: req.body.feature1Description || DEFAULT_SETTINGS.home_page_content.feature1Description,
      feature2Title: req.body.feature2Title || DEFAULT_SETTINGS.home_page_content.feature2Title,
      feature2Description: req.body.feature2Description || DEFAULT_SETTINGS.home_page_content.feature2Description,
      feature3Title: req.body.feature3Title || DEFAULT_SETTINGS.home_page_content.feature3Title,
      feature3Description: req.body.feature3Description || DEFAULT_SETTINGS.home_page_content.feature3Description,
      feature4Title: req.body.feature4Title || DEFAULT_SETTINGS.home_page_content.feature4Title,
      feature4Description: req.body.feature4Description || DEFAULT_SETTINGS.home_page_content.feature4Description,
      newsTitle: req.body.newsTitle || DEFAULT_SETTINGS.home_page_content.newsTitle,
      newsSubtitle: req.body.newsSubtitle || DEFAULT_SETTINGS.home_page_content.newsSubtitle,
      newsButtonLabel: req.body.newsButtonLabel || DEFAULT_SETTINGS.home_page_content.newsButtonLabel,
      ctaTitle: req.body.ctaTitle || DEFAULT_SETTINGS.home_page_content.ctaTitle,
      ctaSubtitle: req.body.ctaSubtitle || DEFAULT_SETTINGS.home_page_content.ctaSubtitle,
      ctaPrimaryLabel: req.body.ctaPrimaryLabel || DEFAULT_SETTINGS.home_page_content.ctaPrimaryLabel,
      ctaPrimaryUrl: req.body.ctaPrimaryUrl || DEFAULT_SETTINGS.home_page_content.ctaPrimaryUrl,
      ctaSecondaryLabel: req.body.ctaSecondaryLabel || DEFAULT_SETTINGS.home_page_content.ctaSecondaryLabel,
      ctaSecondaryUrl: req.body.ctaSecondaryUrl || DEFAULT_SETTINGS.home_page_content.ctaSecondaryUrl
    };

    await saveSetting('home_page_content', payload, req.session.user.id);
    await logAudit(req, 'Update Home Page Content', 'home-content', {
      heroTitle: payload.heroTitle
    });

    res.redirect('/admin/super/home-content?success=Home page content updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/home-content?error=Failed to update home page content');
  }
});

router.get('/content', isSuperAdmin, async (req, res) => {
  try {
    const [aCount, oCount, sCount, bCount, drivers] = await Promise.all([
      Announcement.countDocuments(),
      Official.countDocuments(),
      Service.countDocuments(),
      Booking.countDocuments(),
      getDriverCatalog()
    ]);

    const [recentAnnouncements, recentOfficials, recentServices] = await Promise.all([
      Announcement.find().sort({ createdAt: -1, date: -1 }).limit(5).lean(),
      Official.find().sort({ order: 1 }).limit(5).lean(),
      Service.find().sort({ createdAt: -1 }).limit(5).lean()
    ]);

    res.render('superAdmin/module', {
      title: 'Content Management',
      user: req.session.user,
      currentPage: 'content',
      moduleKey: 'content',
      data: {
        stats: {
          announcements: aCount,
          officials: oCount,
          services: sCount,
          bookings: bCount,
          drivers: Array.isArray(drivers) ? drivers.length : 0
        },
        recentAnnouncements,
        recentOfficials,
        recentServices
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/analytics', isSuperAdmin, async (req, res) => {
  try {
    const start = new Date();
    start.setMonth(start.getMonth() - 5);
    start.setDate(1);
    start.setHours(0, 0, 0, 0);

    const [newUsers, newContacts, newAnnouncements] = await Promise.all([
      User.aggregate([
        { $match: { createdAt: { $gte: start } } },
        { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, total: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ]),
      Contact.aggregate([
        { $match: { date: { $gte: start } } },
        { $group: { _id: { year: { $year: '$date' }, month: { $month: '$date' } }, total: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ]),
      Announcement.aggregate([
        { $match: { date: { $gte: start } } },
        { $group: { _id: { year: { $year: '$date' }, month: { $month: '$date' } }, total: { $sum: 1 } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ])
    ]);

    const stats = {
      totalUsers: await User.countDocuments(),
      activeUsers: await User.countDocuments({ isActive: true }),
      totalMessages: await Contact.countDocuments(),
      unreadMessages: await Contact.countDocuments({ isRead: false }),
      totalAnnouncements: await Announcement.countDocuments(),
      totalServices: await Service.countDocuments()
    };

    res.render('superAdmin/module', {
      title: 'Analytics Dashboard',
      user: req.session.user,
      currentPage: 'analytics',
      moduleKey: 'analytics',
      data: { stats, newUsers, newContacts, newAnnouncements },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/email-templates', isSuperAdmin, async (req, res) => {
  try {
    const templates = await getSetting('email_templates');
    res.render('superAdmin/module', {
      title: 'Email Templates Manager',
      user: req.session.user,
      currentPage: 'email-templates',
      moduleKey: 'email-templates',
      data: { templates },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/email-templates/create', isSuperAdmin, async (req, res) => {
  try {
    const templates = await getSetting('email_templates');
    const template = {
      id: createId('tmpl'),
      name: req.body.name || 'Untitled Template',
      subject: req.body.subject || '',
      body: req.body.body || '',
      variables: toList(req.body.variables),
      isActive: req.body.isActive === 'on'
    };
    templates.unshift(template);
    await saveSetting('email_templates', templates, req.session.user.id);
    await logAudit(req, 'Create Email Template', 'email-templates', { name: template.name }, 'EmailTemplate', template.id);
    res.redirect('/admin/super/email-templates?success=Template created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/email-templates?error=Failed to create template');
  }
});

router.post('/email-templates/edit/:id', isSuperAdmin, async (req, res) => {
  try {
    const templates = await getSetting('email_templates');
    const idx = templates.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return res.redirect('/admin/super/email-templates?error=Template not found');

    templates[idx] = {
      ...templates[idx],
      name: req.body.name || templates[idx].name,
      subject: req.body.subject || '',
      body: req.body.body || '',
      variables: toList(req.body.variables),
      isActive: req.body.isActive === 'on'
    };

    await saveSetting('email_templates', templates, req.session.user.id);
    await logAudit(req, 'Update Email Template', 'email-templates', { name: templates[idx].name }, 'EmailTemplate', req.params.id);
    res.redirect('/admin/super/email-templates?success=Template updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/email-templates?error=Failed to update template');
  }
});

router.post('/email-templates/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const templates = await getSetting('email_templates');
    await saveSetting('email_templates', templates.filter((t) => t.id !== req.params.id), req.session.user.id);
    await logAudit(req, 'Delete Email Template', 'email-templates', {}, 'EmailTemplate', req.params.id);
    res.redirect('/admin/super/email-templates?success=Template deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/email-templates?error=Failed to delete template');
  }
});

router.get('/api-keys', isSuperAdmin, async (req, res) => {
  try {
    const apiKeys = await getSetting('api_keys');
    res.render('superAdmin/module', {
      title: 'API Key Management',
      user: req.session.user,
      currentPage: 'api-keys',
      moduleKey: 'api-keys',
      data: { apiKeys, generatedKey: req.query.generatedKey || null },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/api-keys/create', isSuperAdmin, async (req, res) => {
  try {
    const apiKeys = await getSetting('api_keys');
    const plainKey = `bsa_${crypto.randomBytes(24).toString('hex')}`;
    const apiKey = {
      id: createId('key'),
      name: req.body.name || 'Unnamed Key',
      keyPrefix: plainKey.slice(0, 12),
      keyHash: crypto.createHash('sha256').update(plainKey).digest('hex'),
      permissions: toList(req.body.permissions),
      isActive: true,
      expiresAt: req.body.expiresAt || '',
      createdAt: new Date().toISOString(),
      createdBy: req.session.user.username
    };

    apiKeys.unshift(apiKey);
    await saveSetting('api_keys', apiKeys, req.session.user.id);
    await logAudit(req, 'Create API Key', 'api-keys', { name: apiKey.name, keyPrefix: apiKey.keyPrefix }, 'ApiKey', apiKey.id);
    res.redirect(`/admin/super/api-keys?success=API key created&generatedKey=${encodeURIComponent(plainKey)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/api-keys?error=Failed to create API key');
  }
});

router.post('/api-keys/toggle/:id', isSuperAdmin, async (req, res) => {
  try {
    const apiKeys = await getSetting('api_keys');
    const idx = apiKeys.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.redirect('/admin/super/api-keys?error=API key not found');

    apiKeys[idx].isActive = !apiKeys[idx].isActive;
    await saveSetting('api_keys', apiKeys, req.session.user.id);
    await logAudit(req, apiKeys[idx].isActive ? 'Activate API Key' : 'Deactivate API Key', 'api-keys', { name: apiKeys[idx].name }, 'ApiKey', req.params.id);
    res.redirect('/admin/super/api-keys?success=API key status updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/api-keys?error=Failed to update API key');
  }
});

router.post('/api-keys/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const apiKeys = await getSetting('api_keys');
    await saveSetting('api_keys', apiKeys.filter((x) => x.id !== req.params.id), req.session.user.id);
    await logAudit(req, 'Delete API Key', 'api-keys', {}, 'ApiKey', req.params.id);
    res.redirect('/admin/super/api-keys?success=API key deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/api-keys?error=Failed to delete API key');
  }
});

router.get('/database', isSuperAdmin, async (req, res) => {
  try {
    const stateMap = { 0: 'Disconnected', 1: 'Connected', 2: 'Connecting', 3: 'Disconnecting' };
    const collections = [];
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      const raw = await mongoose.connection.db.listCollections().toArray();
      raw.forEach((x) => collections.push(x.name));
    }

    const stats = {
      dbState: stateMap[mongoose.connection.readyState] || 'Unknown',
      dbName: mongoose.connection.name || 'N/A',
      collections,
      counts: {
        users: await User.countDocuments(),
        announcements: await Announcement.countDocuments(),
        officials: await Official.countDocuments(),
        services: await Service.countDocuments(),
        contacts: await Contact.countDocuments(),
        auditLogs: await AuditLog.countDocuments()
      }
    };

    res.render('superAdmin/module', {
      title: 'Database Manager',
      user: req.session.user,
      currentPage: 'database',
      moduleKey: 'database',
      data: { stats },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/cron-jobs', isSuperAdmin, async (req, res) => {
  try {
    const cronJobs = await getSetting('cron_jobs');
    res.render('superAdmin/module', {
      title: 'Cron Job Manager',
      user: req.session.user,
      currentPage: 'cron-jobs',
      moduleKey: 'cron-jobs',
      data: { cronJobs },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/cron-jobs/create', isSuperAdmin, async (req, res) => {
  try {
    const cronJobs = await getSetting('cron_jobs');
    const cronJob = {
      id: createId('cron'),
      name: req.body.name || 'Unnamed Job',
      schedule: req.body.schedule || '0 * * * *',
      command: req.body.command || 'echo \"No command set\"',
      description: req.body.description || '',
      isActive: req.body.isActive === 'on',
      lastRunAt: '',
      nextRunAt: ''
    };
    cronJobs.unshift(cronJob);
    await saveSetting('cron_jobs', cronJobs, req.session.user.id);
    await logAudit(req, 'Create Cron Job', 'cron-jobs', { name: cronJob.name }, 'CronJob', cronJob.id);
    res.redirect('/admin/super/cron-jobs?success=Cron job created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/cron-jobs?error=Failed to create cron job');
  }
});

router.post('/cron-jobs/toggle/:id', isSuperAdmin, async (req, res) => {
  try {
    const cronJobs = await getSetting('cron_jobs');
    const idx = cronJobs.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.redirect('/admin/super/cron-jobs?error=Cron job not found');
    cronJobs[idx].isActive = !cronJobs[idx].isActive;
    await saveSetting('cron_jobs', cronJobs, req.session.user.id);
    await logAudit(req, cronJobs[idx].isActive ? 'Enable Cron Job' : 'Disable Cron Job', 'cron-jobs', { name: cronJobs[idx].name }, 'CronJob', req.params.id);
    res.redirect('/admin/super/cron-jobs?success=Cron job updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/cron-jobs?error=Failed to update cron job');
  }
});

router.post('/cron-jobs/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const cronJobs = await getSetting('cron_jobs');
    await saveSetting('cron_jobs', cronJobs.filter((x) => x.id !== req.params.id), req.session.user.id);
    await logAudit(req, 'Delete Cron Job', 'cron-jobs', {}, 'CronJob', req.params.id);
    res.redirect('/admin/super/cron-jobs?success=Cron job deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/cron-jobs?error=Failed to delete cron job');
  }
});

router.get('/files', isSuperAdmin, async (req, res) => {
  try {
    const files = [];
    if (fs.existsSync(uploadDir)) {
      const entries = fs.readdirSync(uploadDir, { withFileTypes: true });
      entries.filter((e) => e.isFile()).forEach((entry) => {
        const filePath = path.join(uploadDir, entry.name);
        const info = fs.statSync(filePath);
        files.push({
          name: entry.name,
          size: `${(info.size / 1024).toFixed(2)} KB`,
          updatedAt: info.mtime
        });
      });
    }

    files.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    res.render('superAdmin/module', {
      title: 'File Manager',
      user: req.session.user,
      currentPage: 'files',
      moduleKey: 'files',
      data: { files },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/files/delete', isSuperAdmin, async (req, res) => {
  try {
    const fileName = path.basename(req.body.fileName || '');
    if (!fileName) return res.redirect('/admin/super/files?error=Invalid file name');
    const target = path.join(uploadDir, fileName);
    if (!target.startsWith(uploadDir)) return res.redirect('/admin/super/files?error=Invalid file path');
    if (fs.existsSync(target)) fs.unlinkSync(target);
    await logAudit(req, 'Delete File', 'files', { fileName }, 'File', fileName);
    res.redirect('/admin/super/files?success=File deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/files?error=Failed to delete file');
  }
});

router.get('/document-requests', isSuperAdmin, async (req, res) => {
  try {
    const status = cleanText(req.query.status || 'all').toLowerCase();
    const search = cleanText(req.query.search || '');
    const filter = {};
    if (status !== 'all') {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { requestCode: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { documentType: { $regex: search, $options: 'i' } }
      ];
    }

    const [requests, stats] = await Promise.all([
      DocumentRequest.find(filter).sort({ createdAt: -1 }).lean(),
      Promise.all([
        DocumentRequest.countDocuments(),
        DocumentRequest.countDocuments({ status: 'submitted' }),
        DocumentRequest.countDocuments({ status: 'in-review' }),
        DocumentRequest.countDocuments({ status: 'ready-for-release' }),
        DocumentRequest.countDocuments({ status: 'completed' })
      ])
    ]);

    res.render('superAdmin/module', {
      title: 'Document Request System',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'document-requests',
      data: {
        requests,
        filter: { status, search },
        documentCatalog: DOCUMENT_REQUEST_CATALOG,
        stats: {
          total: stats[0],
          submitted: stats[1],
          inReview: stats[2],
          ready: stats[3],
          completed: stats[4]
        }
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/document-requests/:id/update', isSuperAdmin, handleSmartFileUpload('generatedFile', '/admin/super/document-requests'), async (req, res) => {
  try {
    const record = await DocumentRequest.findById(req.params.id);
    if (!record) {
      return res.redirect('/admin/super/document-requests?error=Document request not found');
    }

    const nextStatus = cleanText(req.body.status).toLowerCase();
    const allowedStatuses = ['submitted', 'in-review', 'approved', 'rejected', 'ready-for-release', 'completed', 'cancelled'];
    if (allowedStatuses.includes(nextStatus)) {
      record.status = nextStatus;
    }
    record.adminResponse = cleanText(req.body.adminResponse);

    if (req.file) {
      if (record.generatedFile && record.generatedFile.filePath) {
        await removeGeneratedDocument(record.generatedFile.filePath);
      }
      record.generatedFile = {
        fileName: req.file.originalname || req.file.filename,
        filePath: `/uploads/${req.file.filename}`,
        uploadedAt: new Date()
      };
    }

    const shouldAutoGenerateRelease = !req.file && ['approved', 'ready-for-release', 'completed'].includes(record.status)
      && (req.body.autoGenerateRelease === 'on'
        || (!cleanText(record.generatedFile && record.generatedFile.filePath)
          && ['ready-for-release', 'completed'].includes(record.status)));

    if (shouldAutoGenerateRelease) {
      const resident = record.userId ? await User.findById(record.userId).lean() : null;
      const documentTitle = (DOCUMENT_REQUEST_CATALOG.find((item) => item.key === record.documentType) || {}).title || record.documentType || 'Barangay Document';
      if (record.generatedFile && record.generatedFile.filePath) {
        await removeGeneratedDocument(record.generatedFile.filePath);
      }
      record.generatedFile = await generateDocumentReleasePdf({
        requestCode: record.requestCode,
        documentTitle,
        fullName: record.fullName,
        email: record.email,
        contactNumber: record.contactNumber,
        purpose: record.purpose,
        address: record.address,
        deliveryMode: record.deliveryMode,
        adminResponse: record.adminResponse,
        residentIdNumber: resident && resident.residentIdNumber,
        residentDigitalCode: resident && resident.residentDigitalCode
      });
    }

    if (record.status === 'approved' && !record.approvedAt) {
      record.approvedAt = new Date();
    }
    if (['ready-for-release', 'completed'].includes(record.status) && !record.releasedAt && record.generatedFile && record.generatedFile.filePath) {
      record.releasedAt = new Date();
    }
    if (record.status === 'completed' && !record.releasedAt) {
      record.releasedAt = new Date();
    }
    record.timeline.push({
      action: record.status,
      actorName: req.session.user.fullName || req.session.user.username || 'Super Admin',
      note: record.adminResponse || 'Document request updated from Super Admin panel.',
      at: new Date()
    });
    await record.save();

    await logAudit(req, 'Update Document Request', 'document-requests', {
      requestCode: record.requestCode,
      status: record.status,
      generatedRelease: Boolean(record.generatedFile && record.generatedFile.filePath)
    }, 'DocumentRequest', String(record._id));

    if (record.userId) {
      await createMobileNotification({
        userId: record.userId,
        title: 'Document request updated',
        body: `${record.requestCode} is now ${record.status.replace(/-/g, ' ')}.`,
        type: 'document-request',
        category: record.documentType,
        relatedModel: 'DocumentRequest',
        relatedId: String(record._id),
        actionUrl: '/services'
      });
    }

    res.redirect('/admin/super/document-requests?success=Document request updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/document-requests?error=Failed to update document request');
  }
});

router.get('/emergency-alerts', isSuperAdmin, async (req, res) => {
  try {
    const status = cleanText(req.query.status || 'all').toLowerCase();
    const search = cleanText(req.query.search || '');
    const filter = {};
    if (status !== 'all') {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { reportCode: { $regex: search, $options: 'i' } },
        { title: { $regex: search, $options: 'i' } },
        { locationLabel: { $regex: search, $options: 'i' } }
      ];
    }

    const [reports, stats] = await Promise.all([
      EmergencyReport.find(filter).sort({ createdAt: -1 }).lean(),
      Promise.all([
        EmergencyReport.countDocuments(),
        EmergencyReport.countDocuments({ status: 'submitted' }),
        EmergencyReport.countDocuments({ status: 'dispatched' }),
        EmergencyReport.countDocuments({ status: 'in-progress' }),
        EmergencyReport.countDocuments({ status: 'resolved' })
      ])
    ]);

    res.render('superAdmin/module', {
      title: 'Emergency Alert System',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'emergency-alerts',
      data: {
        reports,
        emergencyTypes: EMERGENCY_REPORT_TYPES,
        filter: { status, search },
        stats: {
          total: stats[0],
          submitted: stats[1],
          dispatched: stats[2],
          inProgress: stats[3],
          resolved: stats[4]
        }
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/emergency-alerts/:id/update', isSuperAdmin, async (req, res) => {
  try {
    const record = await EmergencyReport.findById(req.params.id);
    if (!record) {
      return res.redirect('/admin/super/emergency-alerts?error=Emergency report not found');
    }

    const nextStatus = cleanText(req.body.status).toLowerCase();
    const allowedStatuses = ['submitted', 'dispatched', 'in-progress', 'resolved', 'cancelled'];
    if (allowedStatuses.includes(nextStatus)) {
      record.status = nextStatus;
    }
    record.adminResponse = cleanText(req.body.adminResponse);
    if (['dispatched', 'in-progress', 'resolved'].includes(record.status) && !record.respondedAt) {
      record.respondedAt = new Date();
    }
    if (record.status === 'resolved' && !record.resolvedAt) {
      record.resolvedAt = new Date();
    }
    record.timeline.push({
      action: record.status,
      actorName: req.session.user.fullName || req.session.user.username || 'Super Admin',
      note: record.adminResponse || 'Emergency report updated from Super Admin panel.',
      at: new Date()
    });
    await record.save();

    await logAudit(req, 'Update Emergency Report', 'emergency-alerts', {
      reportCode: record.reportCode,
      status: record.status
    }, 'EmergencyReport', String(record._id));

    if (record.userId) {
      await createMobileNotification({
        userId: record.userId,
        title: 'Emergency report updated',
        body: `${record.reportCode} is now ${record.status.replace(/-/g, ' ')}.`,
        type: 'emergency',
        category: record.emergencyType,
        relatedModel: 'EmergencyReport',
        relatedId: String(record._id),
        actionUrl: '/contact'
      });
    }

    res.redirect('/admin/super/emergency-alerts?success=Emergency report updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/emergency-alerts?error=Failed to update emergency report');
  }
});

router.get('/events-calendar', isSuperAdmin, async (req, res) => {
  try {
    const rawEvents = await Event.find().sort({ startAt: 1 }).lean();
    const registrations = rawEvents.length > 0
      ? await EventRegistration.find({ eventId: { $in: rawEvents.map((item) => item._id) } })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName username email contactNumber')
        .lean()
      : [];

    const events = rawEvents.map((item) => {
      const eventRegistrations = registrations.filter((entry) => String(entry.eventId) === String(item._id));
      const activeCount = eventRegistrations.filter((entry) => ['registered', 'attended', 'waitlisted'].includes(String(entry.status || '').toLowerCase())).length;
      const attendedCount = eventRegistrations.filter((entry) => String(entry.status || '').toLowerCase() === 'attended').length;
      const waitlistCount = eventRegistrations.filter((entry) => String(entry.status || '').toLowerCase() === 'waitlisted').length;
      const capacity = Number(item.capacity || 0);
      return {
        ...item,
        registrationCount: activeCount,
        attendedCount,
        waitlistCount,
        availableSlots: capacity > 0 ? Math.max(capacity - activeCount, 0) : null,
        registrations: eventRegistrations
      };
    });

    res.render('superAdmin/module', {
      title: 'Barangay Events Calendar',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'events-calendar',
      data: { events },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/events-calendar/create', isSuperAdmin, async (req, res) => {
  try {
    const title = cleanText(req.body.title);
    const startAt = cleanText(req.body.startAt);
    if (!title || !startAt) {
      return res.redirect('/admin/super/events-calendar?error=Title and event start date are required');
    }

    const event = await Event.create({
      title,
      description: cleanText(req.body.description),
      category: cleanText(req.body.category).toLowerCase() || 'community',
      location: cleanText(req.body.location) || 'Barangay Hall',
      startAt: new Date(startAt),
      endAt: cleanText(req.body.endAt) ? new Date(req.body.endAt) : null,
      isPublished: req.body.isPublished === 'on',
      isFeatured: req.body.isFeatured === 'on',
      registrationEnabled: req.body.registrationEnabled === 'on',
      capacity: Math.max(0, Number(req.body.capacity || 0) || 0),
      registrationNotes: cleanText(req.body.registrationNotes),
      contactPerson: cleanText(req.body.contactPerson),
      createdBy: req.session.user.id
    });
    await logAudit(req, 'Create Event', 'events-calendar', { title: event.title }, 'Event', String(event._id));
    res.redirect('/admin/super/events-calendar?success=Event created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/events-calendar?error=Failed to create event');
  }
});

router.post('/events-calendar/update/:id', isSuperAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.redirect('/admin/super/events-calendar?error=Event not found');
    }

    event.title = cleanText(req.body.title) || event.title;
    event.description = cleanText(req.body.description);
    event.category = cleanText(req.body.category).toLowerCase() || event.category;
    event.location = cleanText(req.body.location) || event.location;
    event.startAt = cleanText(req.body.startAt) ? new Date(req.body.startAt) : event.startAt;
    event.endAt = cleanText(req.body.endAt) ? new Date(req.body.endAt) : null;
    event.isPublished = req.body.isPublished === 'on';
    event.isFeatured = req.body.isFeatured === 'on';
    event.registrationEnabled = req.body.registrationEnabled === 'on';
    event.capacity = Math.max(0, Number(req.body.capacity || 0) || 0);
    event.registrationNotes = cleanText(req.body.registrationNotes);
    event.contactPerson = cleanText(req.body.contactPerson);
    await event.save();

    const canPromoteWaitlist = event.registrationEnabled !== false
      && (!event.startAt || new Date(event.startAt).getTime() >= Date.now());
    const promotionResult = canPromoteWaitlist ? await promoteEventWaitlist(event.toObject()) : { promoted: [] };
    await notifyPromotedWaitlistResidents(event, promotionResult.promoted);

    await logAudit(req, 'Update Event', 'events-calendar', { title: event.title }, 'Event', String(event._id));
    const successMessage = promotionResult.promoted.length > 0
      ? `Event updated. ${promotionResult.promoted.length} waitlisted resident${promotionResult.promoted.length === 1 ? '' : 's'} promoted.`
      : 'Event updated';
    res.redirect(`/admin/super/events-calendar?success=${encodeURIComponent(successMessage)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/events-calendar?error=Failed to update event');
  }
});

router.post('/events-calendar/registrations/:id/update', isSuperAdmin, async (req, res) => {
  try {
    const registration = await EventRegistration.findById(req.params.id);
    if (!registration) {
      return res.redirect('/admin/super/events-calendar?error=Event registration not found');
    }

    const event = await Event.findById(registration.eventId).lean();
    const nextStatus = cleanText(req.body.status).toLowerCase();
    const allowedStatuses = ['registered', 'cancelled', 'attended', 'waitlisted'];
    if (allowedStatuses.includes(nextStatus)) {
      registration.status = nextStatus;
    }
    registration.notes = cleanText(req.body.notes) || registration.notes;
    if (registration.status === 'cancelled') {
      registration.cancelledAt = new Date();
    }
    if (registration.status === 'attended') {
      registration.attendanceMarkedAt = new Date();
    }
    await registration.save();

    const canPromoteWaitlist = registration.status === 'cancelled'
      && event
      && event.registrationEnabled !== false
      && (!event.startAt || new Date(event.startAt).getTime() >= Date.now());
    const promotionResult = canPromoteWaitlist ? await promoteEventWaitlist(event) : { promoted: [] };
    await notifyPromotedWaitlistResidents(event, promotionResult.promoted);

    await logAudit(req, 'Update Event Registration', 'events-calendar', {
      registrationId: String(registration._id),
      eventTitle: event && event.title ? event.title : 'Event',
      status: registration.status,
      promotedCount: promotionResult.promoted.length
    }, 'EventRegistration', String(registration._id));

    await createMobileNotification({
      userId: registration.userId,
      title: 'Event registration updated',
      body: `${event && event.title ? event.title : 'Your event'} registration is now ${registration.status}.`,
      type: 'event',
      category: event && event.category ? event.category : 'community',
      relatedModel: 'Event',
      relatedId: event ? String(event._id) : '',
      actionUrl: '/home'
    });

    const successMessage = promotionResult.promoted.length > 0
      ? `Event registration updated. ${promotionResult.promoted.length} waitlisted resident${promotionResult.promoted.length === 1 ? '' : 's'} promoted.`
      : 'Event registration updated';
    res.redirect(`/admin/super/events-calendar?success=${encodeURIComponent(successMessage)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/events-calendar?error=Failed to update event registration');
  }
});

router.post('/events-calendar/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (event) {
      await EventRegistration.deleteMany({ eventId: event._id });
      await logAudit(req, 'Delete Event', 'events-calendar', { title: event.title }, 'Event', String(event._id));
    }
    res.redirect('/admin/super/events-calendar?success=Event deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/events-calendar?error=Failed to delete event');
  }
});

router.get('/notification-center', isSuperAdmin, async (req, res) => {
  try {
    const [notifications, stats] = await Promise.all([
      MobileNotification.find().sort({ createdAt: -1 }).limit(80).populate('userId', 'fullName username').lean(),
      Promise.all([
        MobileNotification.countDocuments(),
        MobileNotification.countDocuments({ isRead: false }),
        MobileNotification.countDocuments({ type: 'booking' }),
        MobileNotification.countDocuments({ type: 'announcement' }),
        MobileNotification.countDocuments({ type: 'emergency' })
      ])
    ]);

    res.render('superAdmin/module', {
      title: 'Notification Center',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'notification-center',
      data: {
        notifications,
        stats: {
          total: stats[0],
          unread: stats[1],
          booking: stats[2],
          announcement: stats[3],
          emergency: stats[4]
        }
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/digital-resident-id', isSuperAdmin, async (req, res) => {
  try {
    const residents = await User.find({ role: 'user' }).sort({ fullName: 1 });
    for (const resident of residents) {
      await ensureResidentDigitalIdentity(resident);
    }

    res.render('superAdmin/module', {
      title: 'Digital Resident ID',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'digital-resident-id',
      data: { residents },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/digital-resident-id/:id/refresh', isSuperAdmin, async (req, res) => {
  try {
    const resident = await User.findOne({ _id: req.params.id, role: 'user' });
    if (!resident) {
      return res.redirect('/admin/super/digital-resident-id?error=Resident not found');
    }
    resident.residentDigitalCode = '';
    resident.residentIdNumber = '';
    resident.residentIdIssuedAt = null;
    await ensureResidentDigitalIdentity(resident);
    await logAudit(req, 'Refresh Resident Digital ID', 'digital-resident-id', { resident: resident.username }, 'User', String(resident._id));
    res.redirect('/admin/super/digital-resident-id?success=Resident ID refreshed');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/digital-resident-id?error=Failed to refresh resident ID');
  }
});

router.get('/barangay-assistant', isSuperAdmin, async (req, res) => {
  try {
    const question = cleanText(req.query.q);
    const response = await answerSuperAdminAssistantQuery(question);
    res.render('superAdmin/module', {
      title: 'AI Barangay Assistant',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'barangay-assistant',
      data: {
        question,
        response
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/community-polls', isSuperAdmin, async (req, res) => {
  try {
    const polls = await Poll.find().sort({ createdAt: -1 }).lean();
    res.render('superAdmin/module', {
      title: 'Community Poll System',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'community-polls',
      data: { polls },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/community-polls/create', isSuperAdmin, async (req, res) => {
  try {
    const title = cleanText(req.body.title);
    const options = String(req.body.options || '')
      .split('\n')
      .map((item) => cleanText(item))
      .filter(Boolean)
      .map((label) => ({ optionId: createId('poll_opt'), label }));

    if (!title || options.length < 2) {
      return res.redirect('/admin/super/community-polls?error=Poll title and at least two options are required');
    }

    const poll = await Poll.create({
      title,
      description: cleanText(req.body.description),
      category: cleanText(req.body.category) || 'community',
      options,
      isPublished: req.body.isPublished === 'on',
      allowMultiple: false,
      closesAt: cleanText(req.body.closesAt) ? new Date(req.body.closesAt) : null,
      createdBy: req.session.user.id
    });
    await logAudit(req, 'Create Community Poll', 'community-polls', { title: poll.title }, 'Poll', String(poll._id));
    res.redirect('/admin/super/community-polls?success=Community poll created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/community-polls?error=Failed to create community poll');
  }
});

router.post('/community-polls/update/:id', isSuperAdmin, async (req, res) => {
  try {
    const poll = await Poll.findById(req.params.id);
    if (!poll) {
      return res.redirect('/admin/super/community-polls?error=Poll not found');
    }
    const options = String(req.body.options || '')
      .split('\n')
      .map((item) => cleanText(item))
      .filter(Boolean);
    if (options.length >= 2) {
      const voteMap = new Map((poll.options || []).map((item) => [item.optionId, item.label]));
      poll.options = options.map((label, index) => {
        const existing = (poll.options || []).find((item) => item.label === label);
        return {
          optionId: existing ? existing.optionId : createId(`poll_opt_${index}`),
          label
        };
      });
      poll.votes = (poll.votes || []).filter((vote) => poll.options.some((option) => option.optionId === vote.optionId));
    }
    poll.title = cleanText(req.body.title) || poll.title;
    poll.description = cleanText(req.body.description);
    poll.category = cleanText(req.body.category) || poll.category;
    poll.isPublished = req.body.isPublished === 'on';
    poll.closesAt = cleanText(req.body.closesAt) ? new Date(req.body.closesAt) : null;
    await poll.save();
    await logAudit(req, 'Update Community Poll', 'community-polls', { title: poll.title }, 'Poll', String(poll._id));
    res.redirect('/admin/super/community-polls?success=Community poll updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/community-polls?error=Failed to update community poll');
  }
});

router.post('/community-polls/delete/:id', isSuperAdmin, async (req, res) => {
  try {
    const poll = await Poll.findByIdAndDelete(req.params.id);
    if (poll) {
      await logAudit(req, 'Delete Community Poll', 'community-polls', { title: poll.title }, 'Poll', String(poll._id));
    }
    res.redirect('/admin/super/community-polls?success=Community poll deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/community-polls?error=Failed to delete community poll');
  }
});

router.get('/smart-reports', isSuperAdmin, async (req, res) => {
  try {
    const [summary, rawDocuments, recentEmergencies, rawEvents, recentPolls, recentEventRegistrations] = await Promise.all([
      buildSmartReportsSummary(),
      DocumentRequest.find().sort({ createdAt: -1 }).limit(5).lean(),
      EmergencyReport.find().sort({ createdAt: -1 }).limit(5).lean(),
      Event.find().sort({ startAt: -1 }).limit(5).lean(),
      Poll.find().sort({ createdAt: -1 }).limit(5).lean(),
      EventRegistration.find().sort({ createdAt: -1 }).limit(5).populate('userId', 'fullName email').populate('eventId', 'title startAt').lean()
    ]);

    const eventIds = rawEvents.map((item) => item._id);
    const relatedRegistrations = eventIds.length > 0
      ? await EventRegistration.find({ eventId: { $in: eventIds } }).lean()
      : [];

    const recentDocuments = rawDocuments.map((item) => ({
      ...item,
      hasReleaseFile: Boolean(item.generatedFile && item.generatedFile.filePath)
    }));

    const recentEvents = rawEvents.map((item) => {
      const registrations = relatedRegistrations.filter((entry) => String(entry.eventId) === String(item._id));
      return {
        ...item,
        registrationCount: registrations.filter((entry) => ['registered', 'attended'].includes(String(entry.status || '').toLowerCase())).length,
        waitlistCount: registrations.filter((entry) => String(entry.status || '').toLowerCase() === 'waitlisted').length
      };
    });

    res.render('superAdmin/module', {
      title: 'Smart Reports Dashboard',
      user: req.session.user,
      currentPage: 'super-module',
      moduleKey: 'smart-reports',
      data: {
        summary,
        recentDocuments,
        recentEmergencies,
        recentEvents,
        recentPolls,
        recentEventRegistrations
      },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.get('/theme', isSuperAdmin, async (req, res) => {
  try {
    const theme = await getSetting('theme_settings');
    res.render('superAdmin/module', {
      title: 'Theme Customizer',
      user: req.session.user,
      currentPage: 'theme',
      moduleKey: 'theme',
      data: { theme },
      success: req.query.success,
      error: req.query.error
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/dashboard');
  }
});

router.post('/theme', isSuperAdmin, async (req, res) => {
  try {
    const theme = {
      primaryColor: req.body.primaryColor || DEFAULT_SETTINGS.theme_settings.primaryColor,
      secondaryColor: req.body.secondaryColor || DEFAULT_SETTINGS.theme_settings.secondaryColor,
      accentColor: req.body.accentColor || DEFAULT_SETTINGS.theme_settings.accentColor,
      fontFamily: req.body.fontFamily || DEFAULT_SETTINGS.theme_settings.fontFamily,
      logoUrl: req.body.logoUrl || DEFAULT_SETTINGS.theme_settings.logoUrl
    };
    await saveSetting('theme_settings', theme, req.session.user.id);
    await logAudit(req, 'Update Theme', 'theme', theme);
    res.redirect('/admin/super/theme?success=Theme updated');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/super/theme?error=Failed to update theme');
  }
});

router.get('/system', isSuperAdmin, async (req, res) => {
  try {
    const dbStatus = mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected';
    res.render('superAdmin/system', {
      title: 'System Overview',
      user: req.session.user,
      currentPage: 'system',
      dbStatus,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      nodeVersion: process.version
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { message: 'Server Error', user: req.session.user });
  }
});

router.get('/announcements', isSuperAdmin, (req, res) => res.redirect('/admin/announcements'));
router.get('/announcements/create', isSuperAdmin, (req, res) => res.redirect('/admin/announcements/new'));
router.get('/news', isSuperAdmin, (req, res) => res.redirect('/admin/announcements'));
router.get('/home', isSuperAdmin, (req, res) => res.redirect('/admin/super/home-content'));
router.get('/officials', isSuperAdmin, (req, res) => res.redirect('/admin/officials'));
router.get('/officials/create', isSuperAdmin, (req, res) => res.redirect('/admin/officials/new'));
router.get('/about', isSuperAdmin, (req, res) => res.redirect('/admin/super/website-content'));
router.get('/services', isSuperAdmin, (req, res) => res.redirect('/admin/services'));
router.get('/services/create', isSuperAdmin, (req, res) => res.redirect('/admin/services/new'));
router.get('/contact', isSuperAdmin, (req, res) => res.redirect('/admin/contacts'));
router.get('/contacts', isSuperAdmin, (req, res) => res.redirect('/admin/contacts'));
router.get('/location-tracker', isSuperAdmin, (req, res) => res.redirect('/admin/super/whereabouts'));
router.get('/tracking', isSuperAdmin, (req, res) => res.redirect('/admin/super/whereabouts'));

module.exports = router;

