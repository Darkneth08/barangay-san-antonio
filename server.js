require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const os = require('os');
const path = require('path');
const SystemSetting = require('./models/SystemSetting');
const { sharedWebsiteContentDefaults, adminPanelRoles } = require('./utils/appConfig');
const { ensureDefaultUsers } = require('./utils/ensureDefaultUsers');
const app = express();
const isProduction = process.env.NODE_ENV === 'production';

const DEFAULT_SHARED_WEBSITE_CONTENT = sharedWebsiteContentDefaults;

let websiteContentCache = {
  value: DEFAULT_SHARED_WEBSITE_CONTENT,
  expiresAt: 0
};

const getSharedWebsiteContent = async () => {
  const now = Date.now();
  if (websiteContentCache.expiresAt > now && websiteContentCache.value) {
    return websiteContentCache.value;
  }

  const setting = await SystemSetting.findOne({ key: 'website_content' }).lean();
  const rawValue = setting && setting.value && typeof setting.value === 'object' ? setting.value : {};
  const merged = { ...DEFAULT_SHARED_WEBSITE_CONTENT, ...rawValue };
  const normalizedYear = Number(merged.establishedYear);

  websiteContentCache = {
    value: {
      ...merged,
      establishedYear: Number.isFinite(normalizedYear) && normalizedYear > 0 ? normalizedYear : DEFAULT_SHARED_WEBSITE_CONTENT.establishedYear
    },
    expiresAt: now + (60 * 1000)
  };

  return websiteContentCache.value;
};

const ADMIN_ACCESS_ROLES = [
  'super-admin',
  ...adminPanelRoles
];

// Database connection
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('MongoDB connected successfully');
    try {
      const seededAccounts = await ensureDefaultUsers();
      const createdAccounts = seededAccounts.filter((item) => item.created);
      if (createdAccounts.length > 0) {
        console.log(`Default users created: ${createdAccounts.map((item) => `${item.username} (${item.role})`).join(', ')}`);
      }
    } catch (seedError) {
      console.error('Default user seeding failed:', seedError);
    }
  })
  .catch((err) => console.log('MongoDB connection error:', err));

// Middleware
app.disable('x-powered-by');
if (isProduction) {
  app.set('trust proxy', 1);
}
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Session configuration
const sessionSecret = process.env.SESSION_SECRET || 'change-this-session-secret-in-production';
const sessionCookieMaxAge = Number(process.env.SESSION_COOKIE_MAX_AGE_MS) || (1000 * 60 * 60 * 24);
const sessionOptions = {
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
  cookie: {
    maxAge: sessionCookieMaxAge,
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isProduction)
  }
};

app.use(session(sessionOptions));

// Set EJS as view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Make user session available to all templates
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.currentPage = '';
  next();
});

// Shared website content locals (address, contact, service years)
app.use(async (req, res, next) => {
  try {
    const websiteContent = await getSharedWebsiteContent();
    const establishedYear = Number(websiteContent.establishedYear) || DEFAULT_SHARED_WEBSITE_CONTENT.establishedYear;
    const yearsOfService = Math.max(0, new Date().getFullYear() - establishedYear);

    res.locals.websiteContent = websiteContent;
    res.locals.barangayEstablishedYear = establishedYear;
    res.locals.yearsOfService = yearsOfService;
    next();
  } catch (error) {
    const establishedYear = DEFAULT_SHARED_WEBSITE_CONTENT.establishedYear;
    res.locals.websiteContent = { ...DEFAULT_SHARED_WEBSITE_CONTENT };
    res.locals.barangayEstablishedYear = establishedYear;
    res.locals.yearsOfService = Math.max(0, new Date().getFullYear() - establishedYear);
    next();
  }
});

// Maintenance mode guard (configured by super admin)
app.use(async (req, res, next) => {
  try {
    const bypassPaths = ['/admin/super', '/super-admin', '/admin/login', '/admin/logout'];
    const bypass = bypassPaths.some((prefix) => req.path.startsWith(prefix));
    if (bypass) return next();

    const setting = await SystemSetting.findOne({ key: 'maintenance_mode' }).lean();
    const maintenance = setting && setting.value ? setting.value : null;
    if (!maintenance || !maintenance.enabled) return next();

    const sessionUser = req.session.user || null;
    const isSuperAdmin = sessionUser && sessionUser.role === 'super-admin';
    const isAdmin = sessionUser && ADMIN_ACCESS_ROLES.includes(sessionUser.role);
    const allowAdminAccess = Boolean(maintenance.allowAdminAccess);

    if (isSuperAdmin || (allowAdminAccess && isAdmin)) return next();

    return res.status(503).render('error', {
      title: 'System Maintenance',
      message: maintenance.message || 'System is currently under maintenance. Please try again later.',
      user: sessionUser
    });
  } catch (err) {
    console.error('Maintenance middleware error:', err);
    next();
  }
});

// Import routes
const indexRoutes = require('./routes/index');
const adminRoutes = require('./routes/admin');
const superAdminRoutes = require('./routes/superAdmin');
const userRoutes = require('./routes/user');
const authRoutes = require('./routes/auth'); // ADD THIS LINE
const mobileApiRoutes = require('./routes/mobileApi');

// Health check for containers / load balancers
app.get('/healthz', (req, res) => {
  res.status(200).json({
    ok: true,
    uptime: Math.round(process.uptime()),
    env: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

// Use routes
app.use('/', indexRoutes);
app.use('/api/mobile', mobileApiRoutes);
app.use('/super-admin', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const suffix = req.originalUrl.slice('/super-admin'.length);
    return res.redirect(`/admin/super${suffix || ''}`);
  }
  next();
});
app.use('/admin/super', superAdminRoutes);
app.use('/super-admin', superAdminRoutes);
app.use('/admin', adminRoutes);
app.use('/user', userRoutes);
app.use('/', authRoutes); // ADD THIS LINE - for registration page

// 404 page
app.use((req, res) => {
  res.status(404).render('404', { 
    title: 'Page Not Found',
    user: req.session.user || null 
  });
});

const getLanAddresses = () => {
  const interfaces = os.networkInterfaces();
  return Object.values(interfaces)
    .flat()
    .filter((item) => item && item.family === 'IPv4' && item.internal === false)
    .map((item) => item.address)
    .filter(Boolean);
};

const PORT = Number(process.env.PORT) || 3000;
const HOST = String(process.env.HOST || '0.0.0.0').trim() || '0.0.0.0';

app.listen(PORT, HOST, () => {
  const lanAddresses = getLanAddresses();
  console.log(`Server running on http://localhost:${PORT}`);
  if (HOST === '0.0.0.0' && lanAddresses.length > 0) {
    console.log(`LAN access: ${lanAddresses.map((address) => `http://${address}:${PORT}`).join(', ')}`);
  }
});

