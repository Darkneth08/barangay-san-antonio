export interface ToolingConfig {
  typescript: boolean;
  sqlReporting: boolean;
  pythonHelpers: boolean;
  structuredConfig: boolean;
}

export interface SharedWebsiteContentDefaults {
  establishedYear: number;
  contactAddress: string;
  contactPhonePrimary: string;
  contactPhoneSecondary: string;
  contactEmailPrimary: string;
  contactEmailSecondary: string;
  officeHoursWeekday: string;
  officeHoursWeekend: string;
  mapEmbedUrl: string;
}

export interface AppConfig {
  appName: string;
  tooling: ToolingConfig;
  sharedWebsiteContentDefaults: SharedWebsiteContentDefaults;
}

export interface BookingOption {
  code: string;
  name: string;
  ratePerHour: number;
  driverName?: string;
  driverContact?: string;
  driverLicense?: string;
  driverExperience?: string;
}

export interface BookingOptionsConfig {
  vehicles: Record<string, BookingOption>;
  gyms: Record<string, BookingOption>;
}

export interface TreasuryConfig {
  statuses: string[];
  reconciliationStatuses: string[];
  referencePrefixes: Record<string, string>;
  emptyState: Record<string, string>;
}
