-- CivicTrust Database Schema (PostgreSQL)

-- Create custom enum types
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('CITIZEN', 'OFFICER', 'ADMIN', 'DEPT_HEAD', 'THIRD_PARTY_AUDITOR');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE ticket_status AS ENUM ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'TPA_REVIEW', 'CLOSED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Enable UUID extension if not already enabled (safely ignored if non-superuser in cloud environments)
DO $$ BEGIN
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
EXCEPTION
    WHEN OTHERS THEN null;
END $$;

-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role user_role DEFAULT 'CITIZEN'::user_role,
    phone VARCHAR(32),
    staff_id VARCHAR(64),
    municipality_code VARCHAR(64),
    ward_id VARCHAR(32),
    ward_name VARCHAR(128),
    office_id VARCHAR(64),
    office_name VARCHAR(200),
    default_anonymous BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Complaints/Grievances Table
CREATE TABLE IF NOT EXISTS complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tracking_id VARCHAR(50) UNIQUE NOT NULL, -- Format: CGTA-YYYY-XXXX
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    status ticket_status DEFAULT 'SUBMITTED'::ticket_status,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    address TEXT NOT NULL,
    severity VARCHAR(50) DEFAULT 'STANDARD', -- EMERGENCY, HIGH, STANDARD, LOW
    anonymous BOOLEAN DEFAULT FALSE,
    before_photo_url TEXT,
    resolution_photo_url TEXT,
    rejection_count INT DEFAULT 0,
    citizen_confirmed BOOLEAN DEFAULT FALSE,
    closed_by_tpa BOOLEAN DEFAULT FALSE,
    -- Omnichannel intake & jurisdiction
    intake_channel VARCHAR(32) DEFAULT 'WEB_APP', -- WEB_APP | KEYPAD_SMS | WHATSAPP | VOICE_SOS
    state_code VARCHAR(8),
    municipality_name VARCHAR(128),
    zone_id VARCHAR(32),
    circle_id VARCHAR(32),
    ward_id VARCHAR(32),
    ward_name VARCHAR(128),
    nearest_office_name VARCHAR(160),
    parent_office_name VARCHAR(200),
    whistleblower_pseudonym VARCHAR(128),
    -- Before/After repair verification & TPA
    before_after_delta TEXT, -- perceptual hash / luminance delta JSON summary
    auditor_verdict TEXT, -- auditor verdict JSON summary
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_officer_id UUID REFERENCES users(id) ON DELETE SET NULL
);

-- Evidence Table (Attachments)
CREATE TABLE IF NOT EXISTS evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    size_bytes INT NOT NULL,
    metadata JSONB, -- For saving raw EXIF tags
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- AI Reports Table (13-Stage Verification Output)
CREATE TABLE IF NOT EXISTS ai_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID UNIQUE NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    exif_data JSONB,
    duplicate_detected BOOLEAN DEFAULT FALSE,
    duplicate_parent_id VARCHAR(50),
    forgery_score DOUBLE PRECISION DEFAULT 0.0,
    trust_score DOUBLE PRECISION DEFAULT 100.0,
    explainable_report TEXT,
    priority_predicted VARCHAR(50) DEFAULT 'STANDARD',
    image_sha256 VARCHAR(64),
    image_phash VARCHAR(64),
    checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs Table (Immutable Public Audit Ledger)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    ip_address VARCHAR(100),
    -- Tamper-evident hash chain
    prev_hash VARCHAR(64),
    record_hash VARCHAR(64),
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- System Error Log Table (Structured Operational Errors)
CREATE TABLE IF NOT EXISTS system_errors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    area VARCHAR(100) NOT NULL,
    endpoint VARCHAR(255),
    severity VARCHAR(50) DEFAULT 'ERROR',
    status VARCHAR(50) DEFAULT 'UNRESOLVED',
    message TEXT NOT NULL,
    details TEXT,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices for faster query lookups
CREATE INDEX IF NOT EXISTS idx_complaints_tracking_id ON complaints(tracking_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_created_by_id ON complaints(created_by_id);
CREATE INDEX IF NOT EXISTS idx_evidence_complaint_id ON evidence(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_system_errors_timestamp ON system_errors(timestamp);
CREATE INDEX IF NOT EXISTS idx_system_errors_severity ON system_errors(severity);
CREATE INDEX IF NOT EXISTS idx_ai_reports_image_sha256 ON ai_reports(image_sha256);
CREATE INDEX IF NOT EXISTS idx_ai_reports_image_phash ON ai_reports(image_phash);

-- Ensure backward-compatible columns exist on older tables without data loss
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS rejection_count INT DEFAULT 0;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS citizen_confirmed BOOLEAN DEFAULT FALSE;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS closed_by_tpa BOOLEAN DEFAULT FALSE;
ALTER TABLE ai_reports ADD COLUMN IF NOT EXISTS image_sha256 VARCHAR(64);
ALTER TABLE ai_reports ADD COLUMN IF NOT EXISTS image_phash VARCHAR(64);
-- Stage 1 omnichannel + jurisdiction + audit chain columns
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS intake_channel VARCHAR(32) DEFAULT 'WEB_APP';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS state_code VARCHAR(8);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS municipality_name VARCHAR(128);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS zone_id VARCHAR(32);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS circle_id VARCHAR(32);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ward_id VARCHAR(32);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ward_name VARCHAR(128);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS nearest_office_name VARCHAR(160);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS parent_office_name VARCHAR(200);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS whistleblower_pseudonym VARCHAR(128);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS before_after_delta TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS auditor_verdict TEXT;
ALTER TABLE complaints ALTER COLUMN before_after_delta TYPE TEXT;
ALTER TABLE complaints ALTER COLUMN auditor_verdict TYPE TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(32);
ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_id VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS municipality_code VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS ward_id VARCHAR(32);
ALTER TABLE users ADD COLUMN IF NOT EXISTS ward_name VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS office_id VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS office_name VARCHAR(200);
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_anonymous BOOLEAN DEFAULT FALSE;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS prev_hash VARCHAR(64);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64);
