export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  password_hash: string;
  phone?: string | null;
  staff_id?: string | null;
  municipality_code?: string | null;
  ward_id?: string | null;
  ward_name?: string | null;
  office_id?: string | null;
  office_name?: string | null;
  default_anonymous?: boolean | number;
  created_at?: Date | string;
  updated_at?: Date | string;
}

export interface Complaint {
  id: string;
  tracking_id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  latitude: number;
  longitude: number;
  address: string;
  severity: string;
  anonymous: boolean | number;
  before_photo_url?: string;
  resolution_photo_url?: string;
  rejection_count?: number;
  citizen_confirmed?: boolean | number;
  closed_by_tpa?: boolean | number;
  created_at?: Date | string;
  updated_at?: Date | string;
  created_by_id: string;
  assigned_officer_id?: string;
  // Omnichannel intake & jurisdiction
  intake_channel?: string;
  state_code?: string;
  municipality_name?: string;
  zone_id?: string;
  circle_id?: string;
  ward_id?: string;
  ward_name?: string;
  nearest_office_name?: string;
  parent_office_name?: string;
  minor_office_name?: string;
  whistleblower_pseudonym?: string;
  // Before/After repair verification & TPA
  before_after_delta?: string;
  auditor_verdict?: string;
}

export interface Evidence {
  id: string;
  complaint_id: string;
  file_url: string;
  file_type: string;
  size_bytes: number;
  metadata?: any;
  uploaded_at?: Date | string;
}

export interface AIReport {
  id: string;
  complaint_id: string;
  exif_data?: any;
  duplicate_detected?: boolean | number;
  duplicate_parent_id?: string | null;
  forgery_score?: number;
  trust_score?: number;
  explainable_report?: string | null;
  priority_predicted?: string;
  image_sha256?: string | null;
  image_phash?: string | null;
  checked_at?: Date | string;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  action: string;
  details: string;
  ip_address?: string;
  prev_hash?: string;
  record_hash?: string;
  timestamp?: Date | string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  message: string;
  read: boolean | number;
  created_at?: Date | string;
}

export interface CategoryStat {
  category: string;
  count: number;
}

export interface VerificationStats {
  totalReports: number;
  avgTrustScore: number;
  highTrust: number;
  lowTrust: number;
  duplicatesFlagged: number;
  manipulationFlagged: number;
}

export interface DashboardStats {
  total: number;
  resolved: number;
  inProgress: number;
  submitted: number;
  assigned: number;
}

export interface SystemErrorLog {
  id: string;
  area: string;
  endpoint?: string | null;
  severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  status?: string;
  message: string;
  details?: string | null;
  timestamp?: Date | string;
}

export interface DatabaseRepository {
  // Users
  getUserByEmail(email: string): Promise<User | null>;
  getUserById(id: string): Promise<User | null>;
  createUser(user: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User>;
  
  // Complaints
  createComplaint(complaint: Omit<Complaint, 'id' | 'created_at' | 'updated_at' | 'tracking_id' | 'status'> & { status?: string }, evidence?: Omit<Evidence, 'id' | 'complaint_id' | 'uploaded_at'>): Promise<Complaint>;
  getComplaintByTrackingId(trackingId: string): Promise<Complaint | null>;
  getComplaintById(complaintId: string): Promise<Complaint | null>;
  getComplaintsByUserId(userId: string): Promise<Complaint[]>;
  getAllComplaints(): Promise<Complaint[]>;
  getComplaintsByOfficerId(officerId: string): Promise<Complaint[]>;
  getComplaintsByOfficerScope?(officerId: string, wardId?: string | null, officeName?: string | null): Promise<Complaint[]>;
  updateComplaintStatus(
    complaintId: string,
    status: string,
    options?: {
      assignedOfficerId?: string | null;
      resolutionPhotoUrl?: string;
      rejectionCount?: number;
      citizenConfirmed?: boolean;
      closedByTpa?: boolean;
      beforeAfterDelta?: string;
      auditorVerdict?: string;
    }
  ): Promise<void>;

  // Users (admin)
  listUsers(limit?: number): Promise<User[]>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  
  // AI Reports
  createAIReport(report: Omit<AIReport, 'id' | 'checked_at'>): Promise<AIReport>;
  getAIReportByComplaintId(complaintId: string): Promise<AIReport | null>;
  getAIReportByImageSha256(imageSha256: string): Promise<AIReport | null>;
  getAIReportsWithPHash(): Promise<Array<{ complaint_id: string; image_phash: string }>>;
  getEvidenceByComplaintId(complaintId: string): Promise<Evidence | null>;
  createComplaintEvidence(
    complaintId: string,
    evidence: { file_url: string; file_type: string; size_bytes: number; metadata?: string }
  ): Promise<void>;

  // Audit
  createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void>;
  getAuditLogs(limit?: number): Promise<AuditLog[]>;
  getLastAuditLogHash(): Promise<string | null>;
  verifyAuditChain?(): Promise<{
    valid: boolean;
    algorithm: string;
    totalEntries: number;
    verifiedEntries: number;
    legacyEntries: number;
    brokenAtId: string | null;
    brokenReason: string | null;
    headHash: string | null;
  }>;

  // System Errors & Logging
  createSystemError(error: Omit<SystemErrorLog, 'id' | 'timestamp'>): Promise<void>;
  getSystemErrors(limit?: number): Promise<SystemErrorLog[]>;

  // Health
  checkHealth(): Promise<{ ok: boolean; latencyMs: number; provider: string; error?: string }>;

  // Notifications (workflow alerts for the complaint owner)
  createNotification(userId: string, message: string): Promise<void>;
  getNotificationsByUserId(userId: string, limit?: number): Promise<AppNotification[]>;
  markNotificationsRead(userId: string): Promise<void>;

  // Analytics (real aggregates — no fabricated numbers anywhere)
  getCategoryStats(): Promise<CategoryStat[]>;
  getVerificationStats(): Promise<VerificationStats>;

  // Analytics
  getDashboardStats(): Promise<DashboardStats>;

  // Setup
  setupDatabase(): Promise<void>;
}
