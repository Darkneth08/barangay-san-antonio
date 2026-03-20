const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const AuditLog = require('../models/AuditLog');
const MobileNotification = require('../models/MobileNotification');
const User = require('../models/User');

const MOBILE_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const MOBILE_CODE_TTL_MS = 1000 * 60 * 15;
const MOBILE_CONSENT_VERSION = '2026-03';

const cleanText = (value) => String(value || '').trim();
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanText(email));
const hashValue = (value) => crypto.createHash('sha256').update(String(value || '')).digest('hex');
const generateToken = () => crypto.randomBytes(24).toString('hex');
const generateNumericCode = () => String(Math.floor(100000 + Math.random() * 900000));

const ensureUploadDir = () => {
  const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'mobile');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  return uploadDir;
};

const mobileStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, ensureUploadDir()),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '');
    cb(null, `mobile-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

const mobileUpload = multer({
  storage: mobileStorage,
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = /\.(jpe?g|png|gif|pdf|doc|docx|xls|xlsx)$/i;
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!allowedExtensions.test(ext)) {
      return cb(new Error('Only image, PDF, Word, or Excel files are allowed.'));
    }
    return cb(null, true);
  }
});

const issueMobileToken = (user) => {
  const token = generateToken();
  user.mobileAccessTokenHash = hashValue(token);
  user.mobileAccessTokenIssuedAt = new Date();
  user.mobileAccessTokenExpiresAt = new Date(Date.now() + MOBILE_TOKEN_TTL_MS);
  user.lastMobileLogin = new Date();
  return token;
};

const clearMobileToken = (user) => {
  user.mobileAccessTokenHash = null;
  user.mobileAccessTokenIssuedAt = null;
  user.mobileAccessTokenExpiresAt = null;
};

const assignEmailVerificationCode = (user) => {
  const code = generateNumericCode();
  user.emailVerificationCodeHash = hashValue(code);
  user.emailVerificationExpiresAt = new Date(Date.now() + MOBILE_CODE_TTL_MS);
  return code;
};

const assignMobileResetCode = (user) => {
  const code = generateNumericCode();
  user.mobilePasswordResetCodeHash = hashValue(code);
  user.mobilePasswordResetExpiresAt = new Date(Date.now() + MOBILE_CODE_TTL_MS);
  return code;
};

const isExpoPushToken = (token) => /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(cleanText(token));

const sendExpoPushMessages = async (messages) => {
  if (!Array.isArray(messages) || messages.length === 0) {
    return;
  }

  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(messages)
    });

    if (!response.ok) {
      console.error('Expo push request failed:', response.status, response.statusText);
    }
  } catch (error) {
    console.error('Expo push delivery failed:', error.message || error);
  }
};

const createMobileNotification = async ({
  userId,
  title,
  body,
  type = 'system',
  category = '',
  relatedModel = '',
  relatedId = '',
  actionUrl = '',
  metadata = {}
}) => {
  if (!userId || !title || !body) return null;
  const record = await MobileNotification.create({
    userId,
    title: cleanText(title),
    body: cleanText(body),
    type,
    category: cleanText(category),
    relatedModel: cleanText(relatedModel),
    relatedId: cleanText(relatedId),
    actionUrl: cleanText(actionUrl),
    metadata
  });

  try {
    const user = await User.findById(userId).select('mobilePushTokens').lean();
    const tokens = Array.isArray(user && user.mobilePushTokens)
      ? user.mobilePushTokens
          .map((item) => cleanText(item && item.token))
          .filter((token) => isExpoPushToken(token))
      : [];

    if (tokens.length > 0) {
      await sendExpoPushMessages(tokens.map((token) => ({
        to: token,
        sound: 'default',
        title: cleanText(title),
        body: cleanText(body),
        data: {
          category: cleanText(category),
          type: cleanText(type),
          actionUrl: cleanText(actionUrl),
          relatedModel: cleanText(relatedModel),
          relatedId: cleanText(relatedId)
        }
      })));
    }
  } catch (error) {
    console.error('Mobile push fanout failed:', error.message || error);
  }

  return record;
};

const writeMobileAuditLog = async (req, actor, action, module, details = {}, status = 'success') => {
  try {
    await AuditLog.create({
      actor: actor && actor._id ? actor._id : null,
      actorName: actor ? (actor.username || actor.fullName || actor.email || 'resident') : 'guest',
      action,
      module,
      targetType: cleanText(details.targetType),
      targetId: cleanText(details.targetId),
      details,
      status,
      ipAddress: cleanText(req.headers['x-forwarded-for'] || req.ip),
      userAgent: cleanText(req.headers['user-agent'])
    });
  } catch (error) {
    console.error('Mobile audit log failed:', error);
  }
};

const buildAbsoluteUrl = (req, relativePath) => {
  const cleanPath = cleanText(relativePath);
  if (!cleanPath) return '';
  if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
  const pathValue = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  return `${req.protocol}://${req.get('host')}${pathValue}`;
};

module.exports = {
  MOBILE_TOKEN_TTL_MS,
  MOBILE_CODE_TTL_MS,
  MOBILE_CONSENT_VERSION,
  cleanText,
  isValidEmail,
  hashValue,
  generateToken,
  generateNumericCode,
  mobileUpload,
  issueMobileToken,
  clearMobileToken,
  assignEmailVerificationCode,
  assignMobileResetCode,
  createMobileNotification,
  writeMobileAuditLog,
  buildAbsoluteUrl,
  isExpoPushToken
};
