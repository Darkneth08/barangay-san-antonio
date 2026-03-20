const { adminPanelRoles } = require('../utils/appConfig');

const ADMIN_ACCESS_ROLES = [
  'super-admin',
  ...adminPanelRoles
];

const getForceChangeRedirect = (role) => {
  if (role === 'super-admin') return '/admin/super/settings?error=Password reset required. Please set a new password before continuing.';
  if (role === 'user') return '/user/profile?error=Password reset required. Please set a new password before continuing.';
  return '/admin/profile?error=Password reset required. Please set a new password before continuing.';
};

const isAllowedDuringPasswordReset = (req) => {
  const url = String(req.originalUrl || req.url || '');
  if (url.startsWith('/admin/logout')) return true;
  if (url.startsWith('/admin/profile')) return true;
  if (url.startsWith('/user/profile')) return true;
  if (url.startsWith('/admin/super/settings')) return true;
  if (url.startsWith('/super-admin/settings')) return true;
  return false;
};

const enforcePasswordChange = (req, res, next) => {
  if (req.session.user && req.session.forcePasswordChange && !isAllowedDuringPasswordReset(req)) {
    return res.redirect(getForceChangeRedirect(req.session.user.role));
  }
  return next();
};

// Check if user is authenticated
const isAuthenticated = (req, res, next) => {
  if (req.session.user) {
    return enforcePasswordChange(req, res, next);
  }
  res.redirect('/admin/login');
};

// Check if user is super admin
const isSuperAdmin = (req, res, next) => {
  if (req.session.user && req.session.user.role === 'super-admin') {
    return enforcePasswordChange(req, res, next);
  }
  res.status(403).render('error', { 
    message: 'Access denied. Super Admin privileges required.',
    title: 'Access Denied'
  });
};

// Check if user is admin or super admin
const isAdmin = (req, res, next) => {
  if (req.session.user && ADMIN_ACCESS_ROLES.includes(req.session.user.role)) {
    return enforcePasswordChange(req, res, next);
  }
  res.status(403).render('error', { 
    message: 'Access denied. Admin privileges required.',
    title: 'Access Denied'
  });
};

// Check if user has specific role
const hasRole = (roles) => {
  return (req, res, next) => {
    if (req.session.user && roles.includes(req.session.user.role)) {
      return enforcePasswordChange(req, res, next);
    }
    res.status(403).render('error', { 
      message: 'Access denied. Insufficient permissions.',
      title: 'Access Denied'
    });
  };
};

module.exports = {
  isAuthenticated,
  isSuperAdmin,
  isAdmin,
  hasRole
};
