const { loadJsonConfig, loadYamlConfig } = require('./configLoader');

const DEFAULT_APP_CONFIG = {
  appName: 'Barangay San Antonio Website',
  tooling: {
    typescript: true,
    sqlReporting: true,
    pythonHelpers: true,
    structuredConfig: true
  },
  sharedWebsiteContentDefaults: {
    establishedYear: 1950,
    contactAddress: '3JRH+HC4, Davao City, Davao del Sur, Philippines',
    contactPhonePrimary: '(082) 221 9563',
    contactPhoneSecondary: '+63 917 123 4567',
    contactEmailPrimary: 'info@barangaysanantonio.gov.ph',
    contactEmailSecondary: 'support@barangaysanantonio.gov.ph',
    officeHoursWeekday: 'Monday - Friday: 8:00 AM - 5:00 PM',
    officeHoursWeekend: 'Saturday: 8:00 AM - 12:00 PM',
    mapEmbedUrl: 'https://maps.google.com/maps?q=7.0913968,125.6285826&z=17&output=embed'
  }
};

const DEFAULT_BOOKING_CONFIG = {
  vehicles: {},
  gyms: {}
};

const DEFAULT_ROLE_CONFIG = {
  adminPanelRoles: ['admin', 'treasurer', 'assistant-treasurer', 'secretary', 'assistant-secretary'],
  roleLabels: {
    'super-admin': 'Super Admin',
    admin: 'Admin User',
    treasurer: 'Treasurer',
    'assistant-treasurer': 'Assistant Treasurer',
    secretary: 'Secretary',
    'assistant-secretary': 'Assistant Secretary',
    user: 'Public User'
  },
  defaultRolePermissions: {
    'super-admin': ['manage-system'],
    admin: ['manage-content', 'manage-announcements', 'manage-officials', 'manage-services', 'manage-correspondence', 'manage-bookings'],
    treasurer: ['manage-bookings', 'manage-drivers', 'manage-collections', 'manage-disbursements', 'manage-budgets'],
    'assistant-treasurer': ['manage-bookings', 'manage-drivers', 'manage-collections'],
    secretary: ['manage-content', 'manage-announcements', 'manage-officials', 'manage-services', 'manage-correspondence'],
    'assistant-secretary': ['manage-content', 'manage-announcements', 'manage-correspondence'],
    user: ['view-announcements', 'view-services', 'send-messages']
  }
};

const DEFAULT_TREASURY_CONFIG = {
  statuses: ['draft', 'pending', 'returned', 'approved', 'rejected', 'completed', 'archived', 'cancelled'],
  reconciliationStatuses: ['unreconciled', 'reconciled'],
  referencePrefixes: {
    collections: 'COL',
    disbursements: 'DIS',
    budgets: 'BUD'
  },
  emptyState: {
    collections: 'No collection entries yet. Record your first payment collection.',
    disbursements: 'No disbursements yet. Add a disbursement request or payment record.',
    budgets: 'No budget allocations yet. Create your first budget line.'
  }
};

const appConfig = loadJsonConfig('app.config.json', DEFAULT_APP_CONFIG);
const bookingConfig = loadJsonConfig('booking-options.json', DEFAULT_BOOKING_CONFIG);
const roleConfig = loadYamlConfig('roles.permissions.yml', DEFAULT_ROLE_CONFIG);
const treasuryConfig = loadJsonConfig('treasury.config.json', DEFAULT_TREASURY_CONFIG);

module.exports = {
  appConfig,
  bookingConfig,
  roleConfig,
  treasuryConfig,
  sharedWebsiteContentDefaults: appConfig.sharedWebsiteContentDefaults || DEFAULT_APP_CONFIG.sharedWebsiteContentDefaults,
  adminPanelRoles: Array.isArray(roleConfig.adminPanelRoles) ? roleConfig.adminPanelRoles : DEFAULT_ROLE_CONFIG.adminPanelRoles,
  roleLabels: roleConfig.roleLabels || DEFAULT_ROLE_CONFIG.roleLabels,
  defaultRolePermissions: roleConfig.defaultRolePermissions || DEFAULT_ROLE_CONFIG.defaultRolePermissions
};
