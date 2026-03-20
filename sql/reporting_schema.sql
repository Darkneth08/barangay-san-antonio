-- SQL-ready reporting schema for future analytics or warehouse sync.
-- This does not replace MongoDB runtime storage.

CREATE TABLE users_report (
  user_id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(100) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role_name VARCHAR(50) NOT NULL,
  email_address VARCHAR(150),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP,
  last_login_at TIMESTAMP
);

CREATE TABLE bookings_report (
  booking_id VARCHAR(64) PRIMARY KEY,
  requester_name VARCHAR(150) NOT NULL,
  facility_type VARCHAR(50) NOT NULL,
  facility_name VARCHAR(150),
  booking_date DATE NOT NULL,
  start_time VARCHAR(20),
  end_time VARCHAR(20),
  estimated_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  status_name VARCHAR(30) NOT NULL,
  created_at TIMESTAMP
);

CREATE TABLE treasury_records_report (
  record_id VARCHAR(64) PRIMARY KEY,
  section_name VARCHAR(30) NOT NULL,
  reference_no VARCHAR(40) NOT NULL,
  title VARCHAR(200) NOT NULL,
  party_name VARCHAR(150),
  category_name VARCHAR(120),
  fund_source VARCHAR(120),
  budget_line VARCHAR(150),
  payment_method VARCHAR(80),
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  entry_date DATE,
  due_date DATE,
  status_name VARCHAR(30) NOT NULL,
  reconciliation_status VARCHAR(30) NOT NULL,
  created_by VARCHAR(100),
  approved_by VARCHAR(100),
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);

CREATE TABLE contact_messages_report (
  message_id VARCHAR(64) PRIMARY KEY,
  sender_name VARCHAR(150) NOT NULL,
  sender_email VARCHAR(150),
  subject_line VARCHAR(200),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP
);
