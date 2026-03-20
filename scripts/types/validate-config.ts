import appConfig from '../../config/app.config.json';
import bookingConfig from '../../config/booking-options.json';
import treasuryConfig from '../../config/treasury.config.json';
import type { AppConfig, BookingOptionsConfig, TreasuryConfig } from './config-contracts';

const typedAppConfig: AppConfig = appConfig;
const typedBookingConfig: BookingOptionsConfig = bookingConfig;
const typedTreasuryConfig: TreasuryConfig = treasuryConfig;

void typedAppConfig;
void typedBookingConfig;
void typedTreasuryConfig;
