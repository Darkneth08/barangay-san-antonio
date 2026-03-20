const { appConfig, bookingConfig, roleConfig, treasuryConfig } = require('../utils/appConfig');

const errors = [];

const ensure = (condition, message) => {
  if (!condition) errors.push(message);
};

ensure(typeof appConfig.appName === 'string' && appConfig.appName.trim(), 'app.config.json: appName is required');
ensure(appConfig.sharedWebsiteContentDefaults && typeof appConfig.sharedWebsiteContentDefaults === 'object', 'app.config.json: sharedWebsiteContentDefaults is required');
ensure(bookingConfig && bookingConfig.vehicles && typeof bookingConfig.vehicles === 'object', 'booking-options.json: vehicles map is required');
ensure(bookingConfig && bookingConfig.gyms && typeof bookingConfig.gyms === 'object', 'booking-options.json: gyms map is required');
ensure(Array.isArray(roleConfig.adminPanelRoles) && roleConfig.adminPanelRoles.length > 0, 'roles.permissions.yml: adminPanelRoles must be a non-empty array');
ensure(roleConfig.roleLabels && typeof roleConfig.roleLabels === 'object', 'roles.permissions.yml: roleLabels map is required');
ensure(roleConfig.defaultRolePermissions && typeof roleConfig.defaultRolePermissions === 'object', 'roles.permissions.yml: defaultRolePermissions map is required');
ensure(Array.isArray(treasuryConfig.statuses) && treasuryConfig.statuses.length > 0, 'treasury.config.json: statuses must be a non-empty array');
ensure(Array.isArray(treasuryConfig.reconciliationStatuses) && treasuryConfig.reconciliationStatuses.length > 0, 'treasury.config.json: reconciliationStatuses must be a non-empty array');
ensure(treasuryConfig.referencePrefixes && typeof treasuryConfig.referencePrefixes === 'object', 'treasury.config.json: referencePrefixes map is required');
ensure(treasuryConfig.emptyState && typeof treasuryConfig.emptyState === 'object', 'treasury.config.json: emptyState map is required');

if (errors.length > 0) {
  console.error('Configuration validation failed:');
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}

console.log('Configuration validation passed.');
