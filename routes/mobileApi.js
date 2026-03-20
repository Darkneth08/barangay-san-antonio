
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

const User = require('../models/User');
const Announcement = require('../models/Announcement');
const Official = require('../models/Official');
const Service = require('../models/Service');
const Contact = require('../models/Contact');
const Booking = require('../models/Booking');
const ServiceRequest = require('../models/ServiceRequest');
const MobileNotification = require('../models/MobileNotification');
const SystemSetting = require('../models/SystemSetting');
const DocumentRequest = require('../models/DocumentRequest');
const EmergencyReport = require('../models/EmergencyReport');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const Poll = require('../models/Poll');
const { countConfirmedEventRegistrations, promoteEventWaitlist } = require('../utils/eventWaitlist');
const { buildVehicleCatalog } = require('../utils/bookingCatalog');
const { sharedWebsiteContentDefaults } = require('../utils/appConfig');
const {
  MOBILE_CONSENT_VERSION,
  cleanText,
  isValidEmail,
  hashValue,
  mobileUpload,
  issueMobileToken,
  clearMobileToken,
  assignEmailVerificationCode,
  assignMobileResetCode,
  createMobileNotification,
  writeMobileAuditLog,
  buildAbsoluteUrl,
  isExpoPushToken
} = require('../utils/mobileSupport');

const ALLOWED_CONCERN_TYPES = ['general', 'noise', 'waste', 'safety', 'health', 'facility', 'blotter', 'other'];
const ANNOUNCEMENT_ARCHIVE_DAYS = 60;
const NOTIFICATION_ANNOUNCEMENT_LOOKBACK_DAYS = 14;
const DOCUMENT_REQUEST_CATALOG = [
  {
    key: 'barangay-clearance',
    title: 'Barangay Clearance',
    description: 'General-purpose barangay clearance for transactions, employment, or enrollment.',
    requirements: ['Valid government ID', 'Proof of residency', 'Purpose of request'],
    processingTime: '1 to 2 business days',
    fee: 'Standard barangay clearance fee'
  },
  {
    key: 'certificate-of-residency',
    title: 'Certificate of Residency',
    description: 'Confirms that the resident currently lives within Barangay San Antonio.',
    requirements: ['Valid government ID', 'Barangay address confirmation'],
    processingTime: 'Same day to 1 business day',
    fee: 'Minimal certification fee'
  },
  {
    key: 'indigency',
    title: 'Certificate of Indigency',
    description: 'Resident support certificate for medical, educational, or social-assistance purposes.',
    requirements: ['Valid government ID', 'Interview or barangay verification', 'Purpose of request'],
    processingTime: '1 to 2 business days',
    fee: 'Usually free'
  },
  {
    key: 'business-clearance',
    title: 'Business Clearance',
    description: 'Used for barangay-level business processing and local permit support.',
    requirements: ['Business details', 'Owner valid ID', 'Location or stall information'],
    processingTime: '2 to 3 business days',
    fee: 'Barangay business processing fee'
  }
];
const EMERGENCY_REPORT_TYPES = ['fire', 'crime', 'medical', 'disaster', 'rescue', 'other'];

router.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

const parseBoolean = (value) => ['1', 'true', 'yes', 'on'].includes(cleanText(value).toLowerCase());

const absoluteUploadUrl = (req, filePath, fallback = '/images/logo.jpg') => {
  const value = cleanText(filePath) || fallback;
  return buildAbsoluteUrl(req, value);
};

const buildExcerpt = (value, maxLength = 180) => {
  const text = cleanText(value);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}...`;
};

const normalizeDay = (dateString) => {
  const date = new Date(dateString);
  date.setHours(0, 0, 0, 0);
  return date;
};

const toMinutes = (time) => {
  const [hh, mm] = String(time || '').split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return -1;
  return (hh * 60) + mm;
};

const hasOverlap = (startA, endA, startB, endB) => startA < endB && endA > startB;

const getWebsiteContent = async () => {
  const setting = await SystemSetting.findOne({ key: 'website_content' }).lean();
  const value = setting && setting.value && typeof setting.value === 'object'
    ? setting.value
    : {};

  return {
    ...sharedWebsiteContentDefaults,
    ...value
  };
};

const getDriverCatalog = async () => {
  const setting = await SystemSetting.findOne({ key: 'drivers_catalog' }).lean();
  return Array.isArray(setting && setting.value) ? setting.value : [];
};

const getBookingCatalog = async () => {
  const drivers = await getDriverCatalog();
  return buildVehicleCatalog(drivers);
};

const buildLegalInfo = () => ({
  privacyPolicyUrl: '/privacy',
  termsOfUseUrl: '/terms',
  consentVersion: MOBILE_CONSENT_VERSION
});

const upsertMobilePushToken = (user, token, metadata = {}) => {
  const cleanToken = cleanText(token);
  if (!isExpoPushToken(cleanToken)) {
    return false;
  }

  const nextRecord = {
    token: cleanToken,
    platform: cleanText(metadata.platform),
    deviceName: cleanText(metadata.deviceName),
    permissionStatus: cleanText(metadata.permissionStatus) || 'granted',
    updatedAt: new Date()
  };

  const existing = Array.isArray(user.mobilePushTokens) ? user.mobilePushTokens : [];
  const filtered = existing.filter((item) => cleanText(item && item.token) !== cleanToken).slice(0, 4);
  user.mobilePushTokens = [nextRecord, ...filtered];
  return true;
};

const buildProfileImageUrl = (req, user) => absoluteUploadUrl(
  req,
  user && user.profileImage ? `/uploads/${user.profileImage}` : '/uploads/default-user.jpg',
  '/uploads/default-user.jpg'
);

const removeStoredProfileImage = async (storedValue) => {
  const relative = cleanText(storedValue).replace(/\\/g, '/');
  if (!relative || relative === 'default-user.jpg') {
    return;
  }

  const safeRelative = relative.replace(/^\/+/, '').replace(/^uploads\//, '');
  const targetPath = path.join(__dirname, '..', 'public', 'uploads', safeRelative);
  if (!fs.existsSync(targetPath)) {
    return;
  }

  try {
    await fs.promises.unlink(targetPath);
  } catch (error) {
    console.error('Failed to remove stored profile image:', error.message || error);
  }
};

const serializeUser = (user, req) => ({
  id: String(user._id),
  username: user.username || '',
  fullName: user.fullName || '',
  email: user.email || '',
  contactNumber: user.contactNumber || '',
  address: user.address || '',
  role: user.role || 'user',
  profileImageUrl: buildProfileImageUrl(req, user),
  isActive: user.isActive !== false,
  emailVerified: user.emailVerified !== false,
  lastLogin: user.lastLogin || null,
  lastMobileLogin: user.lastMobileLogin || null,
  createdAt: user.createdAt || null,
  pushNotificationsEnabled: Array.isArray(user.mobilePushTokens) && user.mobilePushTokens.some((item) => isExpoPushToken(item && item.token)),
  consent: {
    privacyAccepted: Boolean(user.acceptedPrivacyAt),
    termsAccepted: Boolean(user.acceptedTermsAt),
    consentVersion: user.consentVersion || ''
  },
  residentId: serializeResidentId(user)
});

const serializeAnnouncement = (announcement, req) => ({
  id: String(announcement._id),
  title: announcement.title || '',
  content: announcement.content || '',
  excerpt: buildExcerpt(announcement.content, 220),
  category: announcement.category || 'general',
  date: announcement.date || announcement.createdAt || null,
  imageUrl: absoluteUploadUrl(req, announcement.image ? `/uploads/${announcement.image}` : ''),
  likes: Number(announcement.likes || 0),
  views: Number(announcement.views || 0),
  important: Boolean(announcement.important),
  pinned: Boolean(announcement.important),
  archived: Boolean(announcement.date && new Date(announcement.date) < new Date(Date.now() - (ANNOUNCEMENT_ARCHIVE_DAYS * 24 * 60 * 60 * 1000)))
});

const serializeService = (service) => ({
  id: String(service._id),
  name: service.name || '',
  description: service.description || '',
  requirements: service.requirements || 'None',
  category: service.category || 'General',
  fee: service.fee || 'Free',
  duration: service.duration || 'Same day',
  officeLocation: service.officeLocation || 'Barangay Hall Main Office',
  whoCanApply: service.whoCanApply || 'All residents or authorized representatives',
  formUrl: service.formUrl || '',
  trackingInfo: service.trackingInfo || 'Visit or message the barangay office to follow up your request.',
  isActive: service.isActive !== false
});

const serializeOfficial = (official, req) => ({
  id: String(official._id),
  name: official.name || '',
  position: official.position || '',
  photoUrl: absoluteUploadUrl(req, official.photo ? `/uploads/${official.photo}` : ''),
  order: Number(official.order || 0)
});

const serializeBooking = (booking) => ({
  id: String(booking._id),
  fullName: booking.fullName || '',
  contactNumber: booking.contactNumber || '',
  bookingEmail: booking.bookingEmail || '',
  facilityType: booking.facilityType || '',
  bookingDate: booking.bookingDate || null,
  startTime: booking.startTime || '',
  endTime: booking.endTime || '',
  purpose: booking.purpose || '',
  vehicleType: booking.vehicleType || '',
  vehicleName: booking.vehicleName || '',
  gymName: booking.gymName || '',
  pickupLocation: booking.pickupLocation || '',
  destination: booking.destination || '',
  driverName: booking.driverName || '',
  driverContact: booking.driverContact || '',
  driverEmail: booking.driverEmail || '',
  ratePerHour: Number(booking.ratePerHour || 0),
  estimatedHours: Number(booking.estimatedHours || 0),
  estimatedAmount: Number(booking.estimatedAmount || 0),
  teamName: booking.teamName || '',
  playersCount: Number(booking.playersCount || 0),
  status: booking.status || 'pending',
  adminRemarks: booking.adminRemarks || '',
  createdAt: booking.createdAt || null,
  updatedAt: booking.updatedAt || null
});

const serializeContactRecord = (contact, req) => ({
  id: String(contact._id),
  name: contact.name || '',
  email: contact.email || '',
  phone: contact.phone || '',
  subject: contact.subject || 'General Inquiry',
  message: contact.message || '',
  type: contact.type || 'general-inquiry',
  concernType: contact.concernType || 'general',
  trackingCode: contact.trackingCode || '',
  status: contact.status || 'submitted',
  adminResponse: contact.adminResponse || '',
  adminRespondedAt: contact.adminRespondedAt || null,
  attachments: Array.isArray(contact.attachments)
    ? contact.attachments.map((item) => ({
      fileName: item.fileName || '',
      fileUrl: absoluteUploadUrl(req, item.filePath || ''),
      uploadedAt: item.uploadedAt || null
    }))
    : [],
  isRead: Boolean(contact.isRead),
  createdAt: contact.createdAt || contact.date || null
});

const serializeServiceRequest = (record, req) => ({
  id: String(record._id),
  requestCode: record.requestCode || '',
  serviceId: String(record.serviceId || ''),
  serviceName: record.serviceName || '',
  serviceCategory: record.serviceCategory || 'General',
  fullName: record.fullName || '',
  email: record.email || '',
  contactNumber: record.contactNumber || '',
  purpose: record.purpose || '',
  details: record.details || '',
  requirementsSnapshot: record.requirementsSnapshot || '',
  status: record.status || 'pending',
  adminResponse: record.adminResponse || '',
  submittedAt: record.submittedAt || record.createdAt || null,
  resolvedAt: record.resolvedAt || null,
  uploadedDocuments: Array.isArray(record.uploadedDocuments)
    ? record.uploadedDocuments.map((item) => ({
      fileName: item.fileName || '',
      fileUrl: absoluteUploadUrl(req, item.filePath || ''),
      uploadedAt: item.uploadedAt || null
    }))
    : [],
  timeline: Array.isArray(record.timeline)
    ? record.timeline.map((item) => ({
      action: item.action || '',
      actorName: item.actorName || '',
      note: item.note || '',
      at: item.at || null
    }))
    : []
});

const serializeDocumentCatalogItem = (item) => ({
  key: item.key,
  title: item.title,
  description: item.description,
  requirements: item.requirements,
  processingTime: item.processingTime,
  fee: item.fee
});

const serializeDocumentRequest = (record, req) => ({
  id: String(record._id),
  requestCode: record.requestCode || '',
  documentType: record.documentType || '',
  title: DOCUMENT_REQUEST_CATALOG.find((item) => item.key === record.documentType)?.title || record.documentType || 'Document Request',
  fullName: record.fullName || '',
  email: record.email || '',
  contactNumber: record.contactNumber || '',
  address: record.address || '',
  purpose: record.purpose || '',
  details: record.details || '',
  deliveryMode: record.deliveryMode || 'pickup',
  requirementsSnapshot: record.requirementsSnapshot || '',
  status: record.status || 'submitted',
  releaseAvailable: Boolean(record.generatedFile && record.generatedFile.filePath),
  adminResponse: record.adminResponse || '',
  submittedAt: record.submittedAt || record.createdAt || null,
  approvedAt: record.approvedAt || null,
  releasedAt: record.releasedAt || null,
  uploadedDocuments: Array.isArray(record.uploadedDocuments)
    ? record.uploadedDocuments.map((item) => ({
      fileName: item.fileName || '',
      fileUrl: absoluteUploadUrl(req, item.filePath || ''),
      uploadedAt: item.uploadedAt || null
    }))
    : [],
  generatedFile: record.generatedFile && record.generatedFile.filePath
    ? {
      fileName: record.generatedFile.fileName || '',
      fileUrl: absoluteUploadUrl(req, record.generatedFile.filePath || ''),
      uploadedAt: record.generatedFile.uploadedAt || null
    }
    : null,
  timeline: Array.isArray(record.timeline)
    ? record.timeline.map((item) => ({
      action: item.action || '',
      actorName: item.actorName || '',
      note: item.note || '',
      at: item.at || null
    }))
    : []
});

const serializeEmergencyReport = (record, req) => ({
  id: String(record._id),
  reportCode: record.reportCode || '',
  emergencyType: record.emergencyType || 'other',
  title: record.title || '',
  details: record.details || '',
  locationLabel: record.locationLabel || '',
  contactNumber: record.contactNumber || '',
  priority: record.priority || 'urgent',
  status: record.status || 'submitted',
  adminResponse: record.adminResponse || '',
  respondedAt: record.respondedAt || null,
  resolvedAt: record.resolvedAt || null,
  attachments: Array.isArray(record.attachments)
    ? record.attachments.map((item) => ({
      fileName: item.fileName || '',
      fileUrl: absoluteUploadUrl(req, item.filePath || ''),
      uploadedAt: item.uploadedAt || null
    }))
    : [],
  timeline: Array.isArray(record.timeline)
    ? record.timeline.map((item) => ({
      action: item.action || '',
      actorName: item.actorName || '',
      note: item.note || '',
      at: item.at || null
    }))
    : [],
  createdAt: record.createdAt || null
});

const serializeEventRecord = (record, options = {}) => {
  const registrations = Array.isArray(options.registrations) ? options.registrations : [];
  const visibleStatuses = ['registered', 'attended', 'waitlisted'];
  const confirmedStatuses = ['registered', 'attended'];
  const visibleRegistrations = registrations.filter((item) => visibleStatuses.includes(String(item.status || '').toLowerCase()));
  const confirmedRegistrations = registrations.filter((item) => confirmedStatuses.includes(String(item.status || '').toLowerCase()));
  const waitlistCount = registrations.filter((item) => String(item.status || '').toLowerCase() === 'waitlisted').length;
  const userRegistration = visibleRegistrations.find((item) => String(item.userId || '') === String(options.userId || ''))
    || registrations.find((item) => String(item.userId || '') === String(options.userId || ''));
  const capacity = Number(record.capacity || 0);
  const registrationCount = confirmedRegistrations.length;
  const availableSlots = capacity > 0 ? Math.max(capacity - registrationCount, 0) : null;
  const isPast = Boolean(record.startAt && new Date(record.startAt).getTime() < Date.now());

  return {
    id: String(record._id),
    title: record.title || '',
    description: record.description || '',
    category: record.category || 'community',
    location: record.location || '',
    startAt: record.startAt || null,
    endAt: record.endAt || null,
    isPublished: record.isPublished !== false,
    isFeatured: Boolean(record.isFeatured),
    contactPerson: record.contactPerson || '',
    registrationEnabled: record.registrationEnabled !== false,
    registrationNotes: record.registrationNotes || '',
    capacity,
    registrationCount,
    waitlistCount,
    availableSlots,
    isPast,
    userRegistration: userRegistration ? {
      id: String(userRegistration._id),
      status: userRegistration.status || 'registered',
      registeredAt: userRegistration.registeredAt || userRegistration.createdAt || null,
      notes: userRegistration.notes || ''
    } : null
  };
};

const serializePollRecord = (record, userId = '') => {
  const votes = Array.isArray(record.votes) ? record.votes : [];
  const voterId = String(userId || '');
  const userVotes = votes.filter((item) => String(item.userId || '') === voterId).map((item) => item.optionId);
  const totalVotes = votes.length;

  return {
    id: String(record._id),
    title: record.title || '',
    description: record.description || '',
    category: record.category || 'community',
    allowMultiple: Boolean(record.allowMultiple),
    isPublished: record.isPublished !== false,
    closesAt: record.closesAt || null,
    totalVotes,
    hasVoted: userVotes.length > 0,
    userVotes,
    options: Array.isArray(record.options)
      ? record.options.map((option) => ({
        optionId: option.optionId,
        label: option.label,
        votes: votes.filter((item) => item.optionId === option.optionId).length
      }))
      : []
  };
};

const serializeResidentId = (user) => ({
  residentIdNumber: user && user.residentIdNumber ? user.residentIdNumber : '',
  residentDigitalCode: user && user.residentDigitalCode ? user.residentDigitalCode : '',
  issuedAt: user && user.residentIdIssuedAt ? user.residentIdIssuedAt : null,
  label: user && user.fullName ? user.fullName : 'Resident'
});

const buildResidentIdPayload = async (user) => {
  const base = serializeResidentId(user);
  if (!base.residentIdNumber || !base.residentDigitalCode) {
    return {
      ...base,
      verificationText: '',
      qrCodeDataUrl: ''
    };
  }

  const qrPayload = {
    type: 'barangay-resident-id',
    barangay: 'Barangay San Antonio',
    residentIdNumber: base.residentIdNumber,
    residentDigitalCode: base.residentDigitalCode,
    label: base.label,
    issuedAt: base.issuedAt ? new Date(base.issuedAt).toISOString() : ''
  };

  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(qrPayload), {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 420,
      color: {
        dark: '#173451',
        light: '#FFFFFF'
      }
    });
  } catch (error) {
    console.error('Resident ID QR generation failed:', error.message || error);
  }

  return {
    ...base,
    verificationText: `${base.residentIdNumber} • ${base.residentDigitalCode}`,
    qrCodeDataUrl
  };
};

const serializeNotification = (item) => ({
  id: String(item._id),
  title: item.title || '',
  body: item.body || '',
  type: item.type || 'system',
  category: item.category || '',
  isRead: Boolean(item.isRead),
  actionUrl: item.actionUrl || '',
  relatedModel: item.relatedModel || '',
  relatedId: item.relatedId || '',
  createdAt: item.createdAt || null
});

const generateSequentialCode = async (Model, prefix) => {
  const now = new Date();
  const year = now.getFullYear();
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const count = await Model.countDocuments({
    createdAt: { $gte: start, $lt: end }
  });
  return `${prefix}-${year}-${String(count + 1).padStart(4, '0')}`;
};

const ensureResidentDigitalIdentity = async (user) => {
  if (!user || user.role !== 'user') {
    return user;
  }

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

  if (dirty && !user.isNew) {
    await user.save();
  }

  return user;
};

const issueMobileWebHandoff = (user) => {
  const token = crypto.randomBytes(24).toString('hex');
  user.mobileWebHandoffTokenHash = hashValue(token);
  user.mobileWebHandoffExpiresAt = new Date(Date.now() + (1000 * 60 * 5));
  return token;
};

const authenticateMobileUser = async (req, res, next) => {
  try {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const token = cleanText(authHeader.slice(7));
    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const user = await User.findOne({
      mobileAccessTokenHash: hashValue(token),
      mobileAccessTokenExpiresAt: { $gt: new Date() },
      isActive: true
    });

    if (!user) {
      return res.status(401).json({ success: false, error: 'Your mobile session has expired. Please sign in again.' });
    }

    req.mobileUser = user;
    return next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, error: 'Unable to validate mobile session.' });
  }
};

const requireResidentUser = (req, res, next) => {
  if (!req.mobileUser || req.mobileUser.role !== 'user') {
    return res.status(403).json({ success: false, error: 'This mobile app currently supports resident accounts only.' });
  }
  return next();
};

const handleUpload = (middleware) => (req, res, next) => {
  middleware(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, error: cleanText(error.message) || 'File upload failed.' });
    }
    return next();
  });
};

const createConcernAttachments = (files) => (Array.isArray(files) ? files : [])
  .map((file) => ({
    fileName: file.originalname || file.filename,
    filePath: `/uploads/mobile/${file.filename}`,
    uploadedAt: new Date()
  }));

const buildAnnouncementNotificationItems = async (user) => {
  const since = new Date(Date.now() - (NOTIFICATION_ANNOUNCEMENT_LOOKBACK_DAYS * 24 * 60 * 60 * 1000));
  const records = await Announcement.find({
    important: true,
    date: { $gte: since }
  }).sort({ date: -1 }).limit(10).lean();

  return records.map((announcement) => ({
    id: `announcement-${announcement._id}`,
    title: `Announcement Alert: ${announcement.title || 'Barangay Update'}`,
    body: buildExcerpt(announcement.content, 140),
    type: 'announcement',
    category: announcement.category || 'notice',
    isRead: Boolean(user && user.lastAnnouncementReadAt && new Date(announcement.date || announcement.createdAt || new Date(0)) <= new Date(user.lastAnnouncementReadAt)),
    actionUrl: `/announcements/${announcement._id}`,
    relatedModel: 'Announcement',
    relatedId: String(announcement._id),
    createdAt: announcement.date || announcement.createdAt || new Date()
  }));
};

const buildEventNotificationItems = async (user) => {
  const upcomingWindow = new Date(Date.now() + (14 * 24 * 60 * 60 * 1000));
  const records = await Event.find({
    isPublished: true,
    startAt: { $gte: new Date(), $lte: upcomingWindow }
  }).sort({ startAt: 1 }).limit(8).lean();

  return records.map((event) => ({
    id: `event-${event._id}`,
    title: `Upcoming Event: ${event.title || 'Barangay Activity'}`,
    body: buildExcerpt(`${event.description || ''} ${event.location ? `Venue: ${event.location}.` : ''}`, 140),
    type: 'event',
    category: event.category || 'community',
    isRead: Boolean(user && user.lastAnnouncementReadAt && new Date(event.startAt || event.createdAt || new Date(0)) <= new Date(user.lastAnnouncementReadAt)),
    actionUrl: '/announcements',
    relatedModel: 'Event',
    relatedId: String(event._id),
    createdAt: event.startAt || event.createdAt || new Date()
  }));
};

const buildPollNotificationItems = async (user) => {
  const userId = user && user._id ? user._id : '';
  const records = await Poll.find({
    isPublished: true,
    $or: [{ closesAt: null }, { closesAt: { $gt: new Date() } }]
  }).sort({ createdAt: -1 }).limit(5).lean();

  return records
    .filter((poll) => {
      const votes = Array.isArray(poll.votes) ? poll.votes : [];
      return !votes.some((vote) => String(vote.userId || '') === String(userId || ''));
    })
    .map((poll) => ({
      id: `poll-${poll._id}`,
      title: `Community Poll: ${poll.title || 'Resident Feedback'}`,
      body: buildExcerpt(poll.description || 'Vote on an open barangay poll from the resident app.', 140),
      type: 'poll',
      category: poll.category || 'community',
      isRead: Boolean(user && user.lastAnnouncementReadAt && new Date(poll.createdAt || new Date(0)) <= new Date(user.lastAnnouncementReadAt)),
      actionUrl: '/home',
      relatedModel: 'Poll',
      relatedId: String(poll._id),
      createdAt: poll.createdAt || new Date()
    }));
};

const answerAssistantQuery = async (query) => {
  const cleaned = cleanText(query).toLowerCase();
  const websiteContent = await getWebsiteContent();
  const services = await Service.find({ isActive: { $ne: false } }).sort({ createdAt: -1 }).limit(12).lean();
  const nextEvent = await Event.findOne({
    isPublished: true,
    startAt: { $gte: new Date() }
  }).sort({ startAt: 1 }).lean();
  const latestAnnouncement = await Announcement.findOne().sort({ important: -1, date: -1 }).lean();

  if (!cleaned) {
    return {
      answer: 'Ask about office hours, document requests, bookings, contact details, or the next barangay event.',
      source: 'assistant-help',
      suggestions: ['What are office hours?', 'How do I request clearance?', 'When is the next barangay event?']
    };
  }

  if (cleaned.includes('office hour') || cleaned.includes('open') || cleaned.includes('schedule')) {
    return {
      answer: `Office hours are ${websiteContent.officeHoursWeekday}. Weekend schedule: ${websiteContent.officeHoursWeekend}.`,
      source: 'website-content',
      suggestions: ['How do I contact the barangay?', 'What documents can I request?']
    };
  }

  const requestedDocument = DOCUMENT_REQUEST_CATALOG.find((item) => (
    cleaned.includes(item.key.replace(/-/g, ' ')) ||
    cleaned.includes(item.title.toLowerCase())
  ));
  if (requestedDocument) {
    return {
      answer: `${requestedDocument.title} requirements: ${requestedDocument.requirements.join(', ')}. Typical processing time: ${requestedDocument.processingTime}.`,
      source: 'document-catalog',
      suggestions: ['Can I upload requirements in the app?', 'How long does document approval take?']
    };
  }

  if (cleaned.includes('contact') || cleaned.includes('phone') || cleaned.includes('email') || cleaned.includes('location')) {
    return {
      answer: `Barangay office contact: ${websiteContent.contactPhonePrimary}, ${websiteContent.contactEmailPrimary}. Office address: ${websiteContent.contactAddress}.`,
      source: 'website-content',
      suggestions: ['What are office hours?', 'How do I send a concern?']
    };
  }

  if (cleaned.includes('event') || cleaned.includes('assembly') || cleaned.includes('meeting')) {
    return {
      answer: nextEvent
        ? `The next published event is "${nextEvent.title}" on ${new Date(nextEvent.startAt).toLocaleString()} at ${nextEvent.location || 'Barangay Hall'}.`
        : 'There is no upcoming published event right now.',
      source: 'events',
      suggestions: ['Show latest announcements', 'How do I book a facility?']
    };
  }

  if (cleaned.includes('booking') || cleaned.includes('vehicle') || cleaned.includes('gym')) {
    return {
      answer: 'Open the Bookings tab to choose a vehicle or basketball gym, pick a date and time, then submit the request for review.',
      source: 'booking-workflow',
      suggestions: ['Can I cancel a booking?', 'What services are available?']
    };
  }

  const matchedService = services.find((service) => cleaned.includes(String(service.name || '').toLowerCase()));
  if (matchedService) {
    return {
      answer: `${matchedService.name}: ${matchedService.description || 'No summary available.'} Requirements: ${matchedService.requirements || 'None listed'}. Processing time: ${matchedService.duration || 'Not specified'}.`,
      source: 'services',
      suggestions: ['How do I submit a service request?', 'Show office hours']
    };
  }

  return {
    answer: latestAnnouncement
      ? `Latest barangay update: ${latestAnnouncement.title}. You can also ask about office hours, contact details, documents, bookings, or events.`
      : 'I can help with office hours, documents, contact details, bookings, and upcoming events.',
    source: 'announcements',
    suggestions: ['What are office hours?', 'How do I request clearance?', 'When is the next barangay event?']
  };
};

router.get('/health', (req, res) => {
  res.json({
    success: true,
    data: {
      service: 'mobile-api',
      timestamp: new Date().toISOString()
    }
  });
});

router.get('/bootstrap', async (req, res) => {
  try {
    const [announcements, services, officials, websiteContent, bookingCatalog, events, polls] = await Promise.all([
      Announcement.find().sort({ important: -1, date: -1 }).limit(8).lean(),
      Service.find({ isActive: { $ne: false } }).sort({ createdAt: -1 }).limit(20).lean(),
      Official.find().sort({ order: 1 }).limit(20).lean(),
      getWebsiteContent(),
      getBookingCatalog(),
      Event.find({ isPublished: true, startAt: { $gte: new Date(Date.now() - (24 * 60 * 60 * 1000)) } }).sort({ startAt: 1 }).limit(8).lean(),
      Poll.find({ isPublished: true, $or: [{ closesAt: null }, { closesAt: { $gt: new Date() } }] }).sort({ createdAt: -1 }).limit(4).lean()
    ]);

    res.json({
      success: true,
      data: {
        announcements: announcements.map((item) => serializeAnnouncement(item, req)),
        services: services.map(serializeService),
        officials: officials.map((item) => serializeOfficial(item, req)),
        events: events.map(serializeEventRecord),
        polls: polls.map((item) => serializePollRecord(item, '')),
        documentCatalog: DOCUMENT_REQUEST_CATALOG.map(serializeDocumentCatalogItem),
        bookingCatalog,
        contact: {
          address: websiteContent.contactAddress,
          phonePrimary: websiteContent.contactPhonePrimary,
          phoneSecondary: websiteContent.contactPhoneSecondary,
          emailPrimary: websiteContent.contactEmailPrimary,
          emailSecondary: websiteContent.contactEmailSecondary,
          officeHoursWeekday: websiteContent.officeHoursWeekday,
          officeHoursWeekend: websiteContent.officeHoursWeekend,
          mapEmbedUrl: websiteContent.mapEmbedUrl
        },
        legal: buildLegalInfo()
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load mobile app data.' });
  }
});

router.get('/announcements', async (req, res) => {
  try {
    const search = cleanText(req.query.search);
    const category = cleanText(req.query.category).toLowerCase();
    const archive = cleanText(req.query.archive).toLowerCase();
    const importantOnly = parseBoolean(req.query.importantOnly);

    const query = {};
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } }
      ];
    }
    if (category && category !== 'all') {
      query.category = category;
    }
    if (importantOnly) {
      query.important = true;
    }

    const announcements = await Announcement.find(query).sort({ important: -1, date: -1 }).lean();
    const archiveCutoff = new Date(Date.now() - (ANNOUNCEMENT_ARCHIVE_DAYS * 24 * 60 * 60 * 1000));
    const filtered = announcements.filter((item) => {
      const isArchived = Boolean(item.date && new Date(item.date) < archiveCutoff);
      if (archive === 'only') return isArchived;
      if (archive === 'exclude') return !isArchived;
      return true;
    });

    const categoryCounts = filtered.reduce((acc, item) => {
      const key = cleanText(item.category).toLowerCase() || 'general';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        items: filtered.map((item) => serializeAnnouncement(item, req)),
        categories: Object.entries(categoryCounts).map(([key, count]) => ({ key, count }))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load announcements.' });
  }
});

router.get('/announcements/:id', async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).json({ success: false, error: 'Announcement not found.' });
    }

    announcement.views = Number(announcement.views || 0) + 1;
    await announcement.save();

    const related = await Announcement.find({
      _id: { $ne: announcement._id },
      category: announcement.category
    }).sort({ date: -1 }).limit(4).lean();

    res.json({
      success: true,
      data: {
        announcement: serializeAnnouncement(announcement, req),
        related: related.map((item) => serializeAnnouncement(item, req))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load announcement.' });
  }
});

router.get('/services', async (req, res) => {
  try {
    const services = await Service.find({ isActive: { $ne: false } }).sort({ category: 1, createdAt: -1 }).lean();
    res.json({
      success: true,
      data: services.map(serializeService)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load services.' });
  }
});

router.get('/services/:id', async (req, res) => {
  try {
    const service = await Service.findById(req.params.id).lean();
    if (!service) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    res.json({
      success: true,
      data: serializeService(service)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load service details.' });
  }
});

router.get('/officials', async (req, res) => {
  try {
    const officials = await Official.find().sort({ order: 1 }).lean();
    res.json({
      success: true,
      data: officials.map((item) => serializeOfficial(item, req))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load officials.' });
  }
});

router.get('/contact', async (req, res) => {
  try {
    const websiteContent = await getWebsiteContent();
    res.json({
      success: true,
      data: {
        address: websiteContent.contactAddress,
        phonePrimary: websiteContent.contactPhonePrimary,
        phoneSecondary: websiteContent.contactPhoneSecondary,
        emailPrimary: websiteContent.contactEmailPrimary,
        emailSecondary: websiteContent.contactEmailSecondary,
        officeHoursWeekday: websiteContent.officeHoursWeekday,
        officeHoursWeekend: websiteContent.officeHoursWeekend,
        mapEmbedUrl: websiteContent.mapEmbedUrl
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load contact details.' });
  }
});

router.get('/booking-catalog', async (req, res) => {
  try {
    const bookingCatalog = await getBookingCatalog();
    res.json({
      success: true,
      data: bookingCatalog
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load booking catalog.' });
  }
});

router.post('/contact', async (req, res) => {
  try {
    const name = cleanText(req.body.name);
    const email = cleanText(req.body.email).toLowerCase();
    const phone = cleanText(req.body.phone);
    const subject = cleanText(req.body.subject) || 'Mobile App Inquiry';
    const message = cleanText(req.body.message);

    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
    }

    const trackingCode = await generateSequentialCode(Contact, 'MSG');
    await Contact.create({
      name,
      email,
      phone,
      subject,
      message,
      type: 'general-inquiry',
      trackingCode
    });

    res.json({
      success: true,
      data: {
        trackingCode,
        message: 'Your message was sent successfully.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to send your message right now.' });
  }
});
router.post('/auth/register', async (req, res) => {
  try {
    const username = cleanText(req.body.username);
    const fullName = cleanText(req.body.fullName);
    const email = cleanText(req.body.email).toLowerCase();
    const password = String(req.body.password || '');
    const confirmPassword = String(req.body.confirmPassword || '');
    const contactNumber = cleanText(req.body.contactNumber);
    const address = cleanText(req.body.address);
    const acceptPrivacy = parseBoolean(req.body.acceptPrivacy);
    const acceptTerms = parseBoolean(req.body.acceptTerms);

    if (!username || !fullName || !email || !password || !confirmPassword) {
      return res.status(400).json({ success: false, error: 'Full name, username, email, and password are required.' });
    }

    if (!acceptPrivacy || !acceptTerms) {
      return res.status(400).json({ success: false, error: 'You must accept the privacy policy and terms of use.' });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'Password must be at least 8 characters long.' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const existingUser = await User.findOne({
      $or: [{ username }, { email }]
    }).lean();

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'Username or email already exists.' });
    }

    const user = new User({
      username,
      password,
      email,
      fullName,
      contactNumber,
      address,
      role: 'user',
      isActive: true,
      emailVerified: false,
      acceptedPrivacyAt: new Date(),
      acceptedTermsAt: new Date(),
      consentVersion: MOBILE_CONSENT_VERSION
    });

    await ensureResidentDigitalIdentity(user);
    const verificationCode = assignEmailVerificationCode(user);
    await user.save();
    await createMobileNotification({
      userId: user._id,
      title: 'Verify your email',
      body: 'Use the verification code sent to your email to activate your mobile resident account.',
      type: 'auth',
      category: 'verification'
    });
    await writeMobileAuditLog(req, user, 'Mobile Registration', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id),
      email
    });

    res.status(201).json({
      success: true,
      data: {
        verificationRequired: true,
        email,
        previewCode: process.env.NODE_ENV === 'production' ? undefined : verificationCode,
        legal: buildLegalInfo()
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to register right now.' });
  }
});

router.post('/auth/verify-email', async (req, res) => {
  try {
    const email = cleanText(req.body.email).toLowerCase();
    const code = cleanText(req.body.code);

    if (!email || !code) {
      return res.status(400).json({ success: false, error: 'Email and verification code are required.' });
    }

    const user = await User.findOne({ email, role: 'user' });
    if (!user) {
      return res.status(404).json({ success: false, error: 'Resident account not found.' });
    }

    if (user.emailVerified) {
      await ensureResidentDigitalIdentity(user);
      const token = issueMobileToken(user);
      await user.save();
      return res.json({
        success: true,
        data: {
          token,
          user: serializeUser(user, req)
        }
      });
    }

    if (!user.emailVerificationCodeHash || !user.emailVerificationExpiresAt || user.emailVerificationExpiresAt <= new Date()) {
      return res.status(400).json({ success: false, error: 'Verification code has expired. Request a new code.' });
    }

    if (hashValue(code) !== user.emailVerificationCodeHash) {
      return res.status(400).json({ success: false, error: 'Invalid verification code.' });
    }

    user.emailVerified = true;
    user.emailVerificationCodeHash = null;
    user.emailVerificationExpiresAt = null;
    await ensureResidentDigitalIdentity(user);
    const token = issueMobileToken(user);
    await user.save();

    await createMobileNotification({
      userId: user._id,
      title: 'Resident account ready',
      body: 'Your email has been verified. You can now use mobile bookings, requests, and tracking.',
      type: 'auth',
      category: 'welcome'
    });
    await writeMobileAuditLog(req, user, 'Verify Mobile Email', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id)
    });

    res.json({
      success: true,
      data: {
        token,
        user: serializeUser(user, req)
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to verify your email right now.' });
  }
});

router.post('/auth/resend-verification', async (req, res) => {
  try {
    const email = cleanText(req.body.email).toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required.' });
    }

    const user = await User.findOne({ email, role: 'user' });
    if (!user) {
      return res.status(404).json({ success: false, error: 'Resident account not found.' });
    }

    const verificationCode = assignEmailVerificationCode(user);
    await user.save();
    await writeMobileAuditLog(req, user, 'Resend Verification Code', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id)
    });

    res.json({
      success: true,
      data: {
        email,
        previewCode: process.env.NODE_ENV === 'production' ? undefined : verificationCode
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to resend the verification code.' });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const identifier = cleanText(req.body.identifier);
    const password = String(req.body.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ success: false, error: 'Username/email and password are required.' });
    }

    const user = await User.findOne({
      $or: [
        { username: identifier },
        { email: identifier.toLowerCase() }
      ]
    });

    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid username/email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, error: 'Your account is inactive. Please contact the barangay office.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid username/email or password.' });
    }

    if (user.role === 'user' && user.emailVerified === false) {
      const verificationCode = assignEmailVerificationCode(user);
      await user.save();
      return res.status(403).json({
        success: false,
        error: 'Please verify your email before signing in.',
        requiresVerification: true,
        previewCode: process.env.NODE_ENV === 'production' ? undefined : verificationCode
      });
    }

    if (user.role === 'user') {
      await ensureResidentDigitalIdentity(user);
    }
    user.lastLogin = new Date();
    const token = issueMobileToken(user);
    await user.save();
    await writeMobileAuditLog(req, user, 'Mobile Login', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id)
    });

    res.json({
      success: true,
      data: {
        token,
        user: serializeUser(user, req)
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to sign in right now.' });
  }
});

router.post('/auth/web-handoff', authenticateMobileUser, async (req, res) => {
  try {
    if (!req.mobileUser || req.mobileUser.role === 'user') {
      return res.status(403).json({ success: false, error: 'Web workspace handoff is available for staff accounts only.' });
    }

    const token = issueMobileWebHandoff(req.mobileUser);
    await req.mobileUser.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Issue Mobile Web Handoff', 'mobile-auth', {
      targetType: 'User',
      targetId: String(req.mobileUser._id),
      role: req.mobileUser.role
    });

    res.json({
      success: true,
      data: {
        url: buildAbsoluteUrl(req, `/admin/mobile-handoff/${token}`),
        role: req.mobileUser.role
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to prepare the web workspace handoff.' });
  }
});

router.post('/auth/forgot-password', async (req, res) => {
  try {
    const email = cleanText(req.body.email).toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required.' });
    }

    const user = await User.findOne({ email, role: 'user' });
    if (!user) {
      return res.json({
        success: true,
        data: {
          message: 'If that resident account exists, a reset code has been prepared.'
        }
      });
    }

    const resetCode = assignMobileResetCode(user);
    await user.save();
    await createMobileNotification({
      userId: user._id,
      title: 'Password reset requested',
      body: 'A mobile password reset code was issued for your resident account.',
      type: 'auth',
      category: 'security'
    });
    await writeMobileAuditLog(req, user, 'Request Mobile Password Reset', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id)
    });

    res.json({
      success: true,
      data: {
        message: 'A password reset code has been prepared for your account.',
        previewCode: process.env.NODE_ENV === 'production' ? undefined : resetCode
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to start password reset right now.' });
  }
});

router.post('/auth/reset-password', async (req, res) => {
  try {
    const email = cleanText(req.body.email).toLowerCase();
    const code = cleanText(req.body.code);
    const newPassword = String(req.body.newPassword || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (!email || !code || !newPassword || !confirmPassword) {
      return res.status(400).json({ success: false, error: 'Email, reset code, and new password are required.' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const user = await User.findOne({ email, role: 'user' });
    if (!user || !user.mobilePasswordResetCodeHash || !user.mobilePasswordResetExpiresAt) {
      return res.status(400).json({ success: false, error: 'Invalid or expired reset request.' });
    }

    if (user.mobilePasswordResetExpiresAt <= new Date()) {
      return res.status(400).json({ success: false, error: 'Reset code has expired. Request a new one.' });
    }

    if (hashValue(code) !== user.mobilePasswordResetCodeHash) {
      return res.status(400).json({ success: false, error: 'Invalid reset code.' });
    }

    user.password = newPassword;
    user.mobilePasswordResetCodeHash = null;
    user.mobilePasswordResetExpiresAt = null;
    user.mustChangePassword = false;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    await writeMobileAuditLog(req, user, 'Reset Mobile Password', 'mobile-auth', {
      targetType: 'User',
      targetId: String(user._id)
    });

    res.json({
      success: true,
      data: {
        message: 'Password reset complete. You can now sign in.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to reset the password right now.' });
  }
});

router.post('/auth/logout', authenticateMobileUser, async (req, res) => {
  try {
    clearMobileToken(req.mobileUser);
    await req.mobileUser.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Mobile Logout', 'mobile-auth', {
      targetType: 'User',
      targetId: String(req.mobileUser._id)
    });

    res.json({
      success: true,
      data: {
        message: 'Signed out successfully.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to sign out right now.' });
  }
});

router.get('/auth/me', authenticateMobileUser, async (req, res) => {
  if (req.mobileUser && req.mobileUser.role === 'user') {
    await ensureResidentDigitalIdentity(req.mobileUser);
  }
  res.json({
    success: true,
    data: {
      user: serializeUser(req.mobileUser, req),
      legal: buildLegalInfo()
    }
  });
});

router.post('/auth/push-token', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const token = cleanText(req.body.token);
    const permissionStatus = cleanText(req.body.permissionStatus);

    if (!token) {
      return res.status(400).json({ success: false, error: 'Push token is required.' });
    }

    if (!upsertMobilePushToken(req.mobileUser, token, {
      platform: req.body.platform,
      deviceName: req.body.deviceName,
      permissionStatus
    })) {
      return res.status(400).json({ success: false, error: 'Invalid Expo push token.' });
    }

    await req.mobileUser.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Register Mobile Push Token', 'mobile-auth', {
      targetType: 'User',
      targetId: String(req.mobileUser._id),
      permissionStatus: permissionStatus || 'granted'
    });

    res.json({
      success: true,
      data: {
        registered: true
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to register push notifications right now.' });
  }
});

router.post('/auth/push-token/remove', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const token = cleanText(req.body.token);
    const currentTokens = Array.isArray(req.mobileUser.mobilePushTokens) ? req.mobileUser.mobilePushTokens : [];
    req.mobileUser.mobilePushTokens = token
      ? currentTokens.filter((item) => cleanText(item && item.token) !== token)
      : [];
    await req.mobileUser.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Remove Mobile Push Token', 'mobile-auth', {
      targetType: 'User',
      targetId: String(req.mobileUser._id)
    });

    res.json({
      success: true,
      data: {
        removed: true
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to update push notification settings right now.' });
  }
});

router.put('/profile', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const fullName = cleanText(req.body.fullName);
    const nextEmail = cleanText(req.body.email).toLowerCase();
    const contactNumber = cleanText(req.body.contactNumber);
    const address = cleanText(req.body.address);

    if (!fullName || !nextEmail) {
      return res.status(400).json({ success: false, error: 'Full name and email are required.' });
    }

    if (!isValidEmail(nextEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const conflict = await User.findOne({
      _id: { $ne: req.mobileUser._id },
      email: nextEmail
    }).lean();

    if (conflict) {
      return res.status(409).json({ success: false, error: 'That email address is already in use.' });
    }

    req.mobileUser.fullName = fullName;
    req.mobileUser.contactNumber = contactNumber;
    req.mobileUser.address = address;

    let previewCode;
    if (nextEmail !== req.mobileUser.email) {
      req.mobileUser.email = nextEmail;
      req.mobileUser.emailVerified = false;
      previewCode = assignEmailVerificationCode(req.mobileUser);
    }

    await req.mobileUser.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Update Mobile Profile', 'mobile-profile', {
      targetType: 'User',
      targetId: String(req.mobileUser._id),
      emailChanged: Boolean(previewCode)
    });

    res.json({
      success: true,
      data: {
        user: serializeUser(req.mobileUser, req),
        verificationRequired: Boolean(previewCode),
        previewCode: process.env.NODE_ENV === 'production' ? undefined : previewCode
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to update profile right now.' });
  }
});

router.post('/profile/photo', authenticateMobileUser, requireResidentUser, handleUpload(mobileUpload.single('profileImage')), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Profile photo is required.' });
    }

    const previousPhoto = cleanText(req.mobileUser.profileImage);
    req.mobileUser.profileImage = `mobile/${req.file.filename}`;
    await req.mobileUser.save();

    if (previousPhoto && previousPhoto !== req.mobileUser.profileImage) {
      await removeStoredProfileImage(previousPhoto);
    }

    await writeMobileAuditLog(req, req.mobileUser, 'Upload Mobile Profile Photo', 'mobile-profile', {
      targetType: 'User',
      targetId: String(req.mobileUser._id)
    });

    res.json({
      success: true,
      data: {
        user: serializeUser(req.mobileUser, req),
        message: 'Profile photo updated successfully.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to upload profile photo right now.' });
  }
});

router.post('/profile/photo/remove', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const previousPhoto = cleanText(req.mobileUser.profileImage);
    req.mobileUser.profileImage = 'default-user.jpg';
    await req.mobileUser.save();

    await removeStoredProfileImage(previousPhoto);
    await writeMobileAuditLog(req, req.mobileUser, 'Remove Mobile Profile Photo', 'mobile-profile', {
      targetType: 'User',
      targetId: String(req.mobileUser._id)
    });

    res.json({
      success: true,
      data: {
        user: serializeUser(req.mobileUser, req),
        message: 'Profile photo removed successfully.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to remove profile photo right now.' });
  }
});

router.post('/profile/change-password', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ success: false, error: 'Current password, new password, and confirmation are required.' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const isMatch = await req.mobileUser.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect.' });
    }

    req.mobileUser.password = newPassword;
    req.mobileUser.mustChangePassword = false;
    req.mobileUser.passwordResetToken = null;
    req.mobileUser.passwordResetExpiresAt = null;
    req.mobileUser.mobilePasswordResetCodeHash = null;
    req.mobileUser.mobilePasswordResetExpiresAt = null;
    await req.mobileUser.save();
    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Password updated',
      body: 'Your resident account password was changed successfully.',
      type: 'auth',
      category: 'security'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Change Mobile Password', 'mobile-profile', {
      targetType: 'User',
      targetId: String(req.mobileUser._id)
    });

    res.json({
      success: true,
      data: {
        message: 'Password updated successfully.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to change password right now.' });
  }
});
router.get('/dashboard', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    await ensureResidentDigitalIdentity(req.mobileUser);

    const [bookings, serviceRequests, documentRequests, concerns, emergencyReports, notifications, announcements, events, polls, eventRegistrations] = await Promise.all([
      Booking.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).lean(),
      ServiceRequest.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).lean(),
      DocumentRequest.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).lean(),
      Contact.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).lean(),
      EmergencyReport.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).lean(),
      MobileNotification.find({ userId: req.mobileUser._id, isRead: false }).sort({ createdAt: -1 }).limit(10).lean(),
      Announcement.find().sort({ important: -1, date: -1 }).limit(5).lean()
      ,
      Event.find({ isPublished: true, startAt: { $gte: new Date(Date.now() - (24 * 60 * 60 * 1000)) } }).sort({ startAt: 1 }).limit(4).lean(),
      Poll.find({ isPublished: true, $or: [{ closesAt: null }, { closesAt: { $gt: new Date() } }] }).sort({ createdAt: -1 }).limit(3).lean(),
      EventRegistration.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(6).populate('eventId', 'title startAt location category').lean()
    ]);

    const eventIds = events.map((item) => item._id);
    const visibleEventRegistrations = eventIds.length > 0
      ? await EventRegistration.find({ eventId: { $in: eventIds } }).lean()
      : [];

    const activeRequestCount = serviceRequests.filter((item) => ['pending', 'in-review', 'approved'].includes(item.status)).length
      + documentRequests.filter((item) => ['submitted', 'in-review', 'approved', 'ready-for-release'].includes(item.status)).length;
    const activeBookingCount = bookings.filter((item) => ['pending', 'approved'].includes(item.status)).length;
    const activeConcernCount = concerns.filter((item) => ['submitted', 'in-review', 'responded'].includes(item.status)).length
      + emergencyReports.filter((item) => ['submitted', 'dispatched', 'in-progress'].includes(item.status)).length;
    const activeEventRegistrationCount = eventRegistrations.filter((item) => ['registered', 'waitlisted'].includes(String(item.status || '').toLowerCase())).length;

    const activityItems = [
      ...bookings.slice(0, 3).map((item) => ({
        id: `booking-${item._id}`,
        type: 'booking',
        title: item.vehicleName || item.gymName || 'Facility Booking',
        status: item.status,
        meta: `${item.facilityType === 'vehicle' ? 'Vehicle' : 'Basketball Gym'} · ${item.startTime}-${item.endTime}`,
        at: item.createdAt || item.bookingDate || new Date(0)
      })),
      ...serviceRequests.slice(0, 3).map((item) => ({
        id: `request-${item._id}`,
        type: 'service-request',
        title: item.serviceName,
        status: item.status,
        meta: item.requestCode,
        at: item.createdAt || new Date(0)
      })),
      ...documentRequests.slice(0, 3).map((item) => ({
        id: `document-${item._id}`,
        type: 'document-request',
        title: DOCUMENT_REQUEST_CATALOG.find((doc) => doc.key === item.documentType)?.title || 'Document Request',
        status: item.status,
        meta: item.requestCode,
        at: item.createdAt || new Date(0)
      })),
      ...concerns.slice(0, 3).map((item) => ({
        id: `concern-${item._id}`,
        type: 'concern',
        title: item.subject || 'Resident concern',
        status: item.status,
        meta: item.trackingCode,
        at: item.createdAt || item.date || new Date(0)
      })),
      ...emergencyReports.slice(0, 3).map((item) => ({
        id: `emergency-${item._id}`,
        type: 'emergency',
        title: item.title || 'Emergency report',
        status: item.status,
        meta: item.reportCode,
        at: item.createdAt || new Date(0)
      })),
      ...eventRegistrations.slice(0, 3).map((item) => ({
        id: `event-registration-${item._id}`,
        type: 'event-registration',
        title: item.eventId && item.eventId.title ? item.eventId.title : 'Event registration',
        status: item.status,
        meta: item.eventId && item.eventId.startAt
          ? `${new Date(item.eventId.startAt).toLocaleDateString()} | ${item.status}`
          : `Event registration | ${item.status}`,
        at: item.createdAt || new Date(0)
      }))
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 6);

    res.json({
      success: true,
      data: {
        user: serializeUser(req.mobileUser, req),
        summary: {
          activeRequests: activeRequestCount,
          bookingStatusOpen: activeBookingCount,
          unreadNotifications: notifications.length,
          openConcerns: activeConcernCount,
          documentRequests: documentRequests.length,
          emergencyReports: emergencyReports.length,
          upcomingEvents: events.length,
          openPolls: polls.length,
          activeEventRegistrations: activeEventRegistrationCount
        },
        savedProfile: {
          fullName: req.mobileUser.fullName || '',
          email: req.mobileUser.email || '',
          contactNumber: req.mobileUser.contactNumber || '',
          address: req.mobileUser.address || ''
        },
        announcements: announcements.map((item) => serializeAnnouncement(item, req)),
        events: events.map((item) => serializeEventRecord(item, {
          registrations: visibleEventRegistrations.filter((entry) => String(entry.eventId) === String(item._id)),
          userId: req.mobileUser._id
        })),
        polls: polls.map((item) => serializePollRecord(item, req.mobileUser._id)),
        documentRequests: documentRequests.map((item) => serializeDocumentRequest(item, req)),
        emergencyReports: emergencyReports.map((item) => serializeEmergencyReport(item, req)),
        residentId: await buildResidentIdPayload(req.mobileUser),
        recentNotifications: notifications.map(serializeNotification),
        activity: activityItems
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load the resident dashboard.' });
  }
});

router.get('/bookings', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const status = cleanText(req.query.status).toLowerCase();
    const query = { userId: req.mobileUser._id };
    if (status && status !== 'all') {
      query.status = status;
    }

    const [bookings, bookingCatalog] = await Promise.all([
      Booking.find(query).sort({ createdAt: -1 }).lean(),
      getBookingCatalog()
    ]);

    res.json({
      success: true,
      data: {
        bookingCatalog,
        bookings: bookings.map(serializeBooking),
        residentProfile: {
          fullName: req.mobileUser.fullName || '',
          email: req.mobileUser.email || '',
          contactNumber: req.mobileUser.contactNumber || ''
        }
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load your booking history.' });
  }
});

router.post('/bookings', authenticateMobileUser, requireResidentUser, async (req, res) => {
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

    const normalizedFullName = cleanText(bookingFullName || req.mobileUser.fullName);
    const normalizedContact = cleanText(contactNumber || req.mobileUser.contactNumber);
    const normalizedEmail = cleanText(bookingEmail || req.mobileUser.email).toLowerCase();

    if (!facilityType || !bookingDate || !startTime || !endTime || !purpose || !normalizedFullName || !normalizedContact || !normalizedEmail) {
      return res.status(400).json({ success: false, error: 'Please complete all required booking fields.' });
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, error: 'Please provide a valid booking email address.' });
    }

    if (!['vehicle', 'basketball_gym'].includes(facilityType)) {
      return res.status(400).json({ success: false, error: 'Invalid facility type.' });
    }

    const bookingCatalog = await getBookingCatalog();
    const selectedVehicle = facilityType === 'vehicle' ? bookingCatalog.vehicleMap[vehicleType] : null;
    const selectedGym = facilityType === 'basketball_gym' ? bookingCatalog.gymMap[gymName] : null;
    if (facilityType === 'vehicle' && !selectedVehicle) {
      return res.status(400).json({ success: false, error: 'Please select a valid vehicle option.' });
    }
    if (facilityType === 'basketball_gym' && !selectedGym) {
      return res.status(400).json({ success: false, error: 'Please select a valid gym option.' });
    }

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes < 0 || endMinutes < 0 || endMinutes <= startMinutes) {
      return res.status(400).json({ success: false, error: 'Invalid booking time range.' });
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

    const existing = await Booking.find(conflictQuery).lean();
    const conflict = existing.some((item) => hasOverlap(startMinutes, endMinutes, toMinutes(item.startTime), toMinutes(item.endTime)));
    if (conflict) {
      return res.status(409).json({ success: false, error: 'The selected booking slot is already reserved.' });
    }

    const estimatedHours = Number(((endMinutes - startMinutes) / 60).toFixed(2));
    const ratePerHour = facilityType === 'vehicle'
      ? Number(selectedVehicle.ratePerHour || 0)
      : Number(selectedGym.ratePerHour || 0);
    const estimatedAmount = Number((estimatedHours * ratePerHour).toFixed(2));

    const booking = await Booking.create({
      userId: req.mobileUser._id,
      fullName: normalizedFullName,
      contactNumber: normalizedContact,
      bookingEmail: normalizedEmail,
      facilityType,
      bookingDate: day,
      startTime,
      endTime,
      purpose: cleanText(purpose),
      vehicleType: facilityType === 'vehicle' ? selectedVehicle.code : '',
      vehicleName: facilityType === 'vehicle' ? selectedVehicle.name : '',
      gymName: facilityType === 'basketball_gym' ? selectedGym.name : '',
      pickupLocation: facilityType === 'vehicle' ? cleanText(pickupLocation) : '',
      destination: facilityType === 'vehicle' ? cleanText(destination) : '',
      driverName: facilityType === 'vehicle' ? (selectedVehicle.driverName || '') : '',
      driverId: facilityType === 'vehicle' ? (selectedVehicle.driverId || '') : '',
      driverContact: facilityType === 'vehicle' ? (selectedVehicle.driverContact || '') : '',
      driverEmail: facilityType === 'vehicle' ? (selectedVehicle.driverEmail || '') : '',
      driverLicense: facilityType === 'vehicle' ? (selectedVehicle.driverLicense || '') : '',
      driverExperience: facilityType === 'vehicle' ? (selectedVehicle.driverExperience || '') : '',
      ratePerHour,
      estimatedHours,
      estimatedAmount,
      teamName: facilityType === 'basketball_gym' ? cleanText(teamName) : '',
      playersCount: facilityType === 'basketball_gym' ? (Number(playersCount) || 0) : 0,
      status: 'pending'
    });

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Booking submitted',
      body: `Your ${facilityType === 'vehicle' ? (booking.vehicleName || 'vehicle') : (booking.gymName || 'gym')} booking is now pending review.`,
      type: 'booking',
      category: facilityType,
      relatedModel: 'Booking',
      relatedId: String(booking._id),
      actionUrl: '/bookings'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Create Mobile Booking', 'mobile-bookings', {
      targetType: 'Booking',
      targetId: String(booking._id),
      facilityType
    });

    res.status(201).json({
      success: true,
      data: serializeBooking(booking)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to submit booking right now.' });
  }
});

router.post('/bookings/:id/cancel', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.id,
      userId: req.mobileUser._id
    });

    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found.' });
    }

    if (!['pending', 'approved'].includes(booking.status)) {
      return res.status(400).json({ success: false, error: 'Only pending or approved bookings can be cancelled.' });
    }

    booking.status = 'cancelled';
    booking.adminRemarks = cleanText(req.body.reason) || booking.adminRemarks || 'Cancelled by resident via mobile app.';
    await booking.save();
    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Booking cancelled',
      body: 'Your facility booking cancellation was recorded successfully.',
      type: 'booking',
      category: 'cancelled',
      relatedModel: 'Booking',
      relatedId: String(booking._id),
      actionUrl: '/bookings'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Cancel Mobile Booking', 'mobile-bookings', {
      targetType: 'Booking',
      targetId: String(booking._id)
    });

    res.json({
      success: true,
      data: serializeBooking(booking)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to cancel the booking right now.' });
  }
});
router.get('/concerns', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const concerns = await Contact.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: concerns.map((item) => serializeContactRecord(item, req))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load your concerns right now.' });
  }
});

router.post('/concerns', authenticateMobileUser, requireResidentUser, handleUpload(mobileUpload.array('attachments', 3)), async (req, res) => {
  try {
    const type = cleanText(req.body.type).toLowerCase() || 'concern';
    const concernType = cleanText(req.body.concernType).toLowerCase() || 'general';
    const subject = cleanText(req.body.subject) || 'Resident Concern';
    const message = cleanText(req.body.message);

    if (!message) {
      return res.status(400).json({ success: false, error: 'Concern details are required.' });
    }

    if (!['general-inquiry', 'complaint', 'concern', 'report'].includes(type)) {
      return res.status(400).json({ success: false, error: 'Invalid concern type.' });
    }

    if (!ALLOWED_CONCERN_TYPES.includes(concernType)) {
      return res.status(400).json({ success: false, error: 'Invalid concern category.' });
    }

    const trackingCode = await generateSequentialCode(Contact, 'CON');
    const attachments = createConcernAttachments(req.files);

    const concern = await Contact.create({
      name: req.mobileUser.fullName,
      email: req.mobileUser.email,
      phone: req.mobileUser.contactNumber || '',
      subject,
      message,
      userId: req.mobileUser._id,
      type,
      concernType,
      trackingCode,
      status: 'submitted',
      attachments,
      isRead: false
    });

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Concern submitted',
      body: `Your ${type.replace('-', ' ')} was submitted with tracking code ${trackingCode}.`,
      type: 'concern',
      category: concernType,
      relatedModel: 'Contact',
      relatedId: String(concern._id),
      actionUrl: '/requests'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Create Mobile Concern', 'mobile-concerns', {
      targetType: 'Contact',
      targetId: String(concern._id),
      trackingCode
    });

    res.status(201).json({
      success: true,
      data: serializeContactRecord(concern, req)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to submit your concern right now.' });
  }
});

router.get('/service-requests', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const [records, services] = await Promise.all([
      ServiceRequest.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).lean(),
      Service.find({ isActive: { $ne: false } }).sort({ category: 1, createdAt: -1 }).lean()
    ]);

    res.json({
      success: true,
      data: {
        catalog: services.map(serializeService),
        requests: records.map((item) => serializeServiceRequest(item, req))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load service requests right now.' });
  }
});

router.post('/service-requests', authenticateMobileUser, requireResidentUser, handleUpload(mobileUpload.array('documents', 5)), async (req, res) => {
  try {
    const serviceId = cleanText(req.body.serviceId);
    const purpose = cleanText(req.body.purpose);
    const details = cleanText(req.body.details);

    if (!serviceId || !purpose) {
      return res.status(400).json({ success: false, error: 'Service selection and request purpose are required.' });
    }

    const service = await Service.findById(serviceId).lean();
    if (!service || service.isActive === false) {
      return res.status(404).json({ success: false, error: 'Selected service is not available.' });
    }

    const requestCode = await generateSequentialCode(ServiceRequest, 'SRQ');
    const uploadedDocuments = createConcernAttachments(req.files);

    const record = await ServiceRequest.create({
      userId: req.mobileUser._id,
      serviceId: service._id,
      requestCode,
      serviceName: service.name || 'Barangay Service',
      serviceCategory: service.category || 'General',
      fullName: req.mobileUser.fullName,
      email: req.mobileUser.email,
      contactNumber: req.mobileUser.contactNumber || '',
      purpose,
      details,
      requirementsSnapshot: service.requirements || 'None',
      uploadedDocuments,
      status: 'pending',
      timeline: [{
        action: 'submitted',
        actorName: req.mobileUser.fullName || req.mobileUser.username || 'Resident',
        note: 'Request submitted from the mobile app.',
        at: new Date()
      }]
    });

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Service request submitted',
      body: `${record.serviceName} request ${requestCode} is now pending review.`,
      type: 'service-request',
      category: record.serviceCategory,
      relatedModel: 'ServiceRequest',
      relatedId: String(record._id),
      actionUrl: '/requests'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Create Mobile Service Request', 'mobile-service-requests', {
      targetType: 'ServiceRequest',
      targetId: String(record._id),
      requestCode
    });

    res.status(201).json({
      success: true,
      data: serializeServiceRequest(record, req)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to submit your service request right now.' });
  }
});

router.get('/documents', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    await ensureResidentDigitalIdentity(req.mobileUser);
    const records = await DocumentRequest.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: {
        catalog: DOCUMENT_REQUEST_CATALOG.map(serializeDocumentCatalogItem),
        residentId: await buildResidentIdPayload(req.mobileUser),
        requests: records.map((item) => serializeDocumentRequest(item, req))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load document requests right now.' });
  }
});

router.post('/documents', authenticateMobileUser, requireResidentUser, handleUpload(mobileUpload.array('documents', 5)), async (req, res) => {
  try {
    await ensureResidentDigitalIdentity(req.mobileUser);
    const documentType = cleanText(req.body.documentType).toLowerCase();
    const purpose = cleanText(req.body.purpose);
    const details = cleanText(req.body.details);
    const deliveryMode = ['pickup', 'download'].includes(cleanText(req.body.deliveryMode).toLowerCase())
      ? cleanText(req.body.deliveryMode).toLowerCase()
      : 'pickup';

    const selectedDocument = DOCUMENT_REQUEST_CATALOG.find((item) => item.key === documentType);
    if (!selectedDocument) {
      return res.status(400).json({ success: false, error: 'Select a valid document request type.' });
    }

    if (!purpose) {
      return res.status(400).json({ success: false, error: 'Document request purpose is required.' });
    }

    const requestCode = await generateSequentialCode(DocumentRequest, 'DOC');
    const uploadedDocuments = createConcernAttachments(req.files);

    const record = await DocumentRequest.create({
      userId: req.mobileUser._id,
      requestCode,
      documentType,
      fullName: req.mobileUser.fullName,
      email: req.mobileUser.email,
      contactNumber: req.mobileUser.contactNumber || '',
      address: req.mobileUser.address || '',
      purpose,
      details,
      deliveryMode,
      requirementsSnapshot: selectedDocument.requirements.join(', '),
      uploadedDocuments,
      status: 'submitted',
      timeline: [{
        action: 'submitted',
        actorName: req.mobileUser.fullName || req.mobileUser.username || 'Resident',
        note: 'Document request submitted from the mobile app.',
        at: new Date()
      }]
    });

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Document request submitted',
      body: `${selectedDocument.title} request ${requestCode} is now waiting for barangay review.`,
      type: 'document-request',
      category: documentType,
      relatedModel: 'DocumentRequest',
      relatedId: String(record._id),
      actionUrl: '/services'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Create Mobile Document Request', 'mobile-documents', {
      targetType: 'DocumentRequest',
      targetId: String(record._id),
      requestCode,
      documentType
    });

    res.status(201).json({
      success: true,
      data: serializeDocumentRequest(record, req)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to submit the document request right now.' });
  }
});

router.post('/documents/:id/cancel', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const record = await DocumentRequest.findOne({ _id: req.params.id, userId: req.mobileUser._id });
    if (!record) {
      return res.status(404).json({ success: false, error: 'Document request not found.' });
    }

    if (!['submitted', 'in-review', 'approved'].includes(record.status)) {
      return res.status(400).json({ success: false, error: 'This document request can no longer be cancelled.' });
    }

    record.status = 'cancelled';
    record.adminResponse = cleanText(req.body.reason) || record.adminResponse || 'Cancelled by resident from the mobile app.';
    record.timeline.push({
      action: 'cancelled',
      actorName: req.mobileUser.fullName || req.mobileUser.username || 'Resident',
      note: record.adminResponse,
      at: new Date()
    });
    await record.save();

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Document request cancelled',
      body: `${record.requestCode} was cancelled successfully.`,
      type: 'document-request',
      category: 'cancelled',
      relatedModel: 'DocumentRequest',
      relatedId: String(record._id),
      actionUrl: '/services'
    });

    res.json({ success: true, data: serializeDocumentRequest(record, req) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to cancel the document request right now.' });
  }
});

router.get('/emergency-reports', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const reports = await EmergencyReport.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: {
        emergencyTypes: EMERGENCY_REPORT_TYPES,
        reports: reports.map((item) => serializeEmergencyReport(item, req))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load emergency reports right now.' });
  }
});

router.post('/emergency-reports', authenticateMobileUser, requireResidentUser, handleUpload(mobileUpload.array('attachments', 4)), async (req, res) => {
  try {
    const emergencyType = cleanText(req.body.emergencyType).toLowerCase();
    const title = cleanText(req.body.title) || 'Emergency report';
    const details = cleanText(req.body.details);
    const locationLabel = cleanText(req.body.locationLabel);
    const contactNumber = cleanText(req.body.contactNumber || req.mobileUser.contactNumber);

    if (!EMERGENCY_REPORT_TYPES.includes(emergencyType)) {
      return res.status(400).json({ success: false, error: 'Select a valid emergency type.' });
    }
    if (!details || !locationLabel) {
      return res.status(400).json({ success: false, error: 'Location and emergency details are required.' });
    }

    const reportCode = await generateSequentialCode(EmergencyReport, 'EMR');
    const attachments = createConcernAttachments(req.files);
    const priority = ['fire', 'medical', 'disaster'].includes(emergencyType) ? 'critical' : 'urgent';

    const report = await EmergencyReport.create({
      userId: req.mobileUser._id,
      reportCode,
      emergencyType,
      title,
      details,
      locationLabel,
      contactNumber,
      attachments,
      priority,
      status: 'submitted',
      timeline: [{
        action: 'submitted',
        actorName: req.mobileUser.fullName || req.mobileUser.username || 'Resident',
        note: 'Emergency report sent from the mobile app.',
        at: new Date()
      }]
    });

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Emergency report received',
      body: `Emergency case ${reportCode} was sent to the barangay desk for immediate review.`,
      type: 'emergency',
      category: emergencyType,
      relatedModel: 'EmergencyReport',
      relatedId: String(report._id),
      actionUrl: '/contact'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Create Mobile Emergency Report', 'mobile-emergency', {
      targetType: 'EmergencyReport',
      targetId: String(report._id),
      reportCode,
      emergencyType
    });

    res.status(201).json({
      success: true,
      data: serializeEmergencyReport(report, req)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to send the emergency report right now.' });
  }
});

router.get('/events', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const includePast = parseBoolean(req.query.includePast);
    const query = { isPublished: true };
    if (!includePast) {
      query.startAt = { $gte: new Date(Date.now() - (24 * 60 * 60 * 1000)) };
    }

    const records = await Event.find(query).sort({ startAt: 1 }).limit(includePast ? 60 : 20).lean();
    const registrations = records.length > 0
      ? await EventRegistration.find({ eventId: { $in: records.map((item) => item._id) } }).lean()
      : [];
    res.json({
      success: true,
      data: records.map((item) => serializeEventRecord(item, {
        registrations: registrations.filter((entry) => String(entry.eventId) === String(item._id)),
        userId: req.mobileUser._id
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load events right now.' });
  }
});

router.post('/events/:id/register', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      isPublished: true
    });
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }
    if (event.registrationEnabled === false) {
      return res.status(400).json({ success: false, error: 'Event registration is disabled for this calendar item.' });
    }
    if (event.startAt && new Date(event.startAt).getTime() < Date.now()) {
      return res.status(400).json({ success: false, error: 'This event has already started or passed.' });
    }

    const activeRegistrations = await countConfirmedEventRegistrations(event._id);
    const nextStatus = Number(event.capacity || 0) > 0 && activeRegistrations >= Number(event.capacity || 0)
      ? 'waitlisted'
      : 'registered';

    let registration = await EventRegistration.findOne({
      eventId: event._id,
      userId: req.mobileUser._id
    });

    if (!registration) {
      registration = await EventRegistration.create({
        eventId: event._id,
        userId: req.mobileUser._id,
        fullName: req.mobileUser.fullName,
        email: req.mobileUser.email,
        contactNumber: req.mobileUser.contactNumber || '',
        notes: cleanText(req.body.notes),
        status: nextStatus,
        registeredAt: new Date(),
        cancelledAt: null
      });
    } else {
      registration.fullName = req.mobileUser.fullName;
      registration.email = req.mobileUser.email;
      registration.contactNumber = req.mobileUser.contactNumber || registration.contactNumber || '';
      registration.notes = cleanText(req.body.notes);
      registration.status = nextStatus;
      registration.registeredAt = registration.registeredAt || new Date();
      registration.cancelledAt = null;
      await registration.save();
    }

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: nextStatus === 'waitlisted' ? 'Event waitlist confirmed' : 'Event registration confirmed',
      body: nextStatus === 'waitlisted'
        ? `You were added to the waitlist for ${event.title}.`
        : `You are registered for ${event.title}.`,
      type: 'event',
      category: event.category || 'community',
      relatedModel: 'Event',
      relatedId: String(event._id),
      actionUrl: '/home'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Register for Mobile Event', 'mobile-events', {
      targetType: 'Event',
      targetId: String(event._id),
      registrationId: String(registration._id),
      status: nextStatus
    });

    const registrations = await EventRegistration.find({ eventId: event._id }).lean();
    res.status(201).json({
      success: true,
      data: serializeEventRecord(event.toObject(), {
        registrations,
        userId: req.mobileUser._id
      })
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to register for this event right now.' });
  }
});

router.post('/events/:id/cancel', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const registration = await EventRegistration.findOne({
      eventId: event._id,
      userId: req.mobileUser._id
    });
    if (!registration || !['registered', 'waitlisted'].includes(String(registration.status || '').toLowerCase())) {
      return res.status(400).json({ success: false, error: 'No active event registration was found for your account.' });
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    registration.notes = cleanText(req.body.reason) || registration.notes;
    await registration.save();

    const promotionResult = await promoteEventWaitlist(event);
    if (promotionResult.promoted.length > 0) {
      await Promise.all(promotionResult.promoted.map((item) => createMobileNotification({
        userId: item.userId,
        title: 'Event slot confirmed',
        body: `A slot opened for ${event.title}. You are now confirmed from the waitlist.`,
        type: 'event',
        category: event.category || 'community',
        relatedModel: 'Event',
        relatedId: String(event._id),
        actionUrl: '/home'
      })));
    }

    await createMobileNotification({
      userId: req.mobileUser._id,
      title: 'Event registration cancelled',
      body: `Your registration for ${event.title} was cancelled.`,
      type: 'event',
      category: event.category || 'community',
      relatedModel: 'Event',
      relatedId: String(event._id),
      actionUrl: '/home'
    });
    await writeMobileAuditLog(req, req.mobileUser, 'Cancel Mobile Event Registration', 'mobile-events', {
      targetType: 'Event',
      targetId: String(event._id),
      registrationId: String(registration._id),
      promotedCount: promotionResult.promoted.length
    });

    const registrations = await EventRegistration.find({ eventId: event._id }).lean();
    res.json({
      success: true,
      data: serializeEventRecord(event.toObject(), {
        registrations,
        userId: req.mobileUser._id
      })
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to cancel event registration right now.' });
  }
});

router.get('/polls', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const records = await Poll.find({
      isPublished: true,
      $or: [{ closesAt: null }, { closesAt: { $gt: new Date(Date.now() - (24 * 60 * 60 * 1000)) } }]
    }).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: records.map((item) => serializePollRecord(item, req.mobileUser._id))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load community polls right now.' });
  }
});

router.post('/polls/:id/vote', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const optionId = cleanText(req.body.optionId);
    const poll = await Poll.findOne({
      _id: req.params.id,
      isPublished: true,
      $or: [{ closesAt: null }, { closesAt: { $gt: new Date() } }]
    });

    if (!poll) {
      return res.status(404).json({ success: false, error: 'Poll not found or already closed.' });
    }

    if (!optionId || !Array.isArray(poll.options) || !poll.options.some((item) => item.optionId === optionId)) {
      return res.status(400).json({ success: false, error: 'Select a valid poll option.' });
    }

    const existingVoteIndex = (poll.votes || []).findIndex((item) => String(item.userId || '') === String(req.mobileUser._id));
    if (existingVoteIndex >= 0 && !poll.allowMultiple) {
      poll.votes[existingVoteIndex].optionId = optionId;
      poll.votes[existingVoteIndex].votedAt = new Date();
    } else if (existingVoteIndex === -1) {
      poll.votes.push({
        userId: req.mobileUser._id,
        optionId,
        votedAt: new Date()
      });
    }

    await poll.save();
    await writeMobileAuditLog(req, req.mobileUser, 'Vote in Mobile Community Poll', 'mobile-polls', {
      targetType: 'Poll',
      targetId: String(poll._id),
      optionId
    });

    res.json({
      success: true,
      data: serializePollRecord(poll, req.mobileUser._id)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to save your poll vote right now.' });
  }
});

router.get('/resident-id', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    await ensureResidentDigitalIdentity(req.mobileUser);
    res.json({
      success: true,
      data: await buildResidentIdPayload(req.mobileUser)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load your digital resident ID right now.' });
  }
});

router.post('/assistant/query', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const question = cleanText(req.body.question);
    const response = await answerAssistantQuery(question);
    await writeMobileAuditLog(req, req.mobileUser, 'Ask Barangay Assistant', 'mobile-assistant', {
      targetType: 'Assistant',
      targetId: req.mobileUser._id,
      question
    });

    res.json({
      success: true,
      data: {
        question,
        ...response
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to answer the assistant question right now.' });
  }
});

router.get('/notifications', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const [userNotifications, announcementAlerts, eventAlerts, pollAlerts] = await Promise.all([
      MobileNotification.find({ userId: req.mobileUser._id }).sort({ createdAt: -1 }).limit(50).lean(),
      buildAnnouncementNotificationItems(req.mobileUser),
      buildEventNotificationItems(req.mobileUser),
      buildPollNotificationItems(req.mobileUser)
    ]);

    const merged = [
      ...userNotifications.map(serializeNotification),
      ...announcementAlerts,
      ...eventAlerts,
      ...pollAlerts
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      success: true,
      data: {
        unreadCount: merged.filter((item) => !item.isRead).length,
        items: merged
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to load notifications right now.' });
  }
});

router.post('/notifications/:id/read', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    if (
      String(req.params.id || '').startsWith('announcement-') ||
      String(req.params.id || '').startsWith('event-') ||
      String(req.params.id || '').startsWith('poll-')
    ) {
      req.mobileUser.lastAnnouncementReadAt = new Date();
      await req.mobileUser.save();
      return res.json({
        success: true,
        data: {
          id: req.params.id,
          isRead: true
        }
      });
    }

    const notification = await MobileNotification.findOne({
      _id: req.params.id,
      userId: req.mobileUser._id
    });

    if (!notification) {
      return res.status(404).json({ success: false, error: 'Notification not found.' });
    }

    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();

    res.json({
      success: true,
      data: {
        id: String(notification._id),
        isRead: true
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to update notification status.' });
  }
});

router.post('/notifications/read-all', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    req.mobileUser.lastAnnouncementReadAt = new Date();
    await req.mobileUser.save();
    await MobileNotification.updateMany(
      { userId: req.mobileUser._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    res.json({
      success: true,
      data: {
        message: 'All notifications marked as read.'
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to update notifications right now.' });
  }
});

router.post('/analytics/event', authenticateMobileUser, requireResidentUser, async (req, res) => {
  try {
    const eventName = cleanText(req.body.eventName) || 'mobile-event';
    const screen = cleanText(req.body.screen) || 'unknown';
    const label = cleanText(req.body.label);

    await writeMobileAuditLog(req, req.mobileUser, `Mobile Analytics: ${eventName}`, 'mobile-analytics', {
      targetType: 'MobileAnalytics',
      targetId: screen,
      eventName,
      screen,
      label
    });

    res.json({
      success: true,
      data: {
        logged: true
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Unable to record analytics event right now.' });
  }
});

module.exports = router;

