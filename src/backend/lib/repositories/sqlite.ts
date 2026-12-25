import Database from 'better-sqlite3';
import { randomUUID, createHash, createHmac } from 'crypto';
import path from 'path';
import fs from 'fs';

const AUDIT_CHAIN_SECRET = () =>
  process.env.AUDIT_CHAIN_SECRET ||
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  'civictrust-audit-chain-hmac-key-v2';

function computeAuditHmac(id: string, userId: string, action: string, details: string, prevHash: string): string {
  return createHmac('sha256', AUDIT_CHAIN_SECRET())
    .update(`${prevHash}|${id}|${userId}|${action}|${details}`, 'utf8')
    .digest('hex');
}
import {
  User,
  Complaint,
  Evidence,
  AIReport,
  AuditLog,
  AppNotification,
  CategoryStat,
  VerificationStats,
  DashboardStats,
  DatabaseRepository
} from './types';

// Singleton DB instance
let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (db) return db;

  const dataDir = path.join(process.cwd(), 'database');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'civictrust.db');
  db = new Database(dbPath);
  // Keep the default rollback journal: WAL strands recent commits in a -wal
  // side file that an ungraceful shutdown can lose, which silently reverted
  // this database once. Durability beats write concurrency at this scale.
  db.pragma('synchronous = FULL');
  try {
    const existingCols = new Set(
      (db.prepare('PRAGMA table_info(complaints)').all() as Array<{ name: string }>).map((c) => c.name)
    );
    if (existingCols.size > 0) {
      const additions: Array<[string, string]> = [
        ['parent_office_name', 'TEXT'],
        ['whistleblower_pseudonym', 'TEXT'],
        ['intake_channel', "TEXT DEFAULT 'WEB_APP'"],
        ['state_code', 'TEXT'],
        ['municipality_name', 'TEXT'],
        ['zone_id', 'TEXT'],
        ['circle_id', 'TEXT'],
        ['ward_id', 'TEXT'],
        ['ward_name', 'TEXT'],
        ['nearest_office_name', 'TEXT'],
        ['before_after_delta', 'TEXT'],
        ['auditor_verdict', 'TEXT'],
      ];
      for (const [col, def] of additions) {
        if (!existingCols.has(col)) {
          db.exec(`ALTER TABLE complaints ADD COLUMN ${col} ${def}`);
        }
      }
    }
    const userCols = new Set(
      (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name)
    );
    if (userCols.size > 0) {
      const userAdditions: Array<[string, string]> = [
        ['phone', 'TEXT'],
        ['staff_id', 'TEXT'],
        ['municipality_code', 'TEXT'],
        ['ward_id', 'TEXT'],
        ['ward_name', 'TEXT'],
        ['office_id', 'TEXT'],
        ['office_name', 'TEXT'],
        ['default_anonymous', 'INTEGER DEFAULT 0'],
      ];
      for (const [col, def] of userAdditions) {
        if (!userCols.has(col)) {
          db.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
        }
      }
    }
  } catch {
    // Table may not exist yet before setupDatabase()
  }
  return db;
}

export class SQLiteRepository implements DatabaseRepository {
  
  async getUserByEmail(email: string): Promise<User | null> {
    const stmt = getDb().prepare('SELECT * FROM users WHERE email = ?');
    const user = stmt.get(email) as User | undefined;
    return user || null;
  }

  async getUserById(id: string): Promise<User | null> {
    const stmt = getDb().prepare('SELECT * FROM users WHERE id = ?');
    const user = stmt.get(id) as User | undefined;
    return user || null;
  }

  async createUser(user: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    const id = randomUUID();
    const stmt = getDb().prepare(
      `INSERT INTO users
         (id, name, email, role, password_hash, phone, staff_id, municipality_code, ward_id, ward_name, office_id, office_name, default_anonymous)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    stmt.run(
      id,
      user.name,
      user.email,
      user.role,
      user.password_hash,
      user.phone || null,
      user.staff_id || null,
      user.municipality_code || null,
      user.ward_id || null,
      user.ward_name || null,
      user.office_id || null,
      user.office_name || null,
      user.default_anonymous ? 1 : 0
    );

    return { ...user, id } as User;
  }

  async createComplaint(
    complaint: Omit<Complaint, 'id' | 'created_at' | 'updated_at' | 'tracking_id' | 'status'> & { status?: string },
    evidence?: Omit<Evidence, 'id' | 'complaint_id' | 'uploaded_at'>
  ): Promise<Complaint> {
    const db = getDb();
    const status = complaint.status || 'SUBMITTED';

    const insertComplaint = db.prepare(`
      INSERT INTO complaints
        (id, tracking_id, title, description, category, status, latitude, longitude, address, severity, anonymous, before_photo_url, created_by_id,
         intake_channel, state_code, municipality_name, zone_id, circle_id, ward_id, ward_name, nearest_office_name, parent_office_name, whistleblower_pseudonym, before_after_delta, auditor_verdict)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvidence = db.prepare(`
      INSERT INTO evidence
        (id, complaint_id, file_url, file_type, size_bytes, metadata)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const crypto = require('crypto') as typeof import('crypto');

    // Tracking IDs are random 4-char codes per the CGTA-YYYY-XXXX format.
    // With a UNIQUE constraint, random collisions become likely as the ledger
    // grows — retry with a fresh ID instead of failing the citizen's submission.
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const id = randomUUID();
      const tracking_id = `CGTA-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 6)}`;

      const transaction = db.transaction(() => {
        insertComplaint.run(
          id,
          tracking_id,
          complaint.title,
          complaint.description,
          complaint.category,
          status,
          complaint.latitude,
          complaint.longitude,
          complaint.address,
          complaint.severity,
          complaint.anonymous ? 1 : 0,
          complaint.before_photo_url || null,
          complaint.created_by_id,
          complaint.intake_channel || 'WEB_APP',
          complaint.state_code || null,
          complaint.municipality_name || null,
          complaint.zone_id || null,
          complaint.circle_id || null,
          complaint.ward_id || null,
          complaint.ward_name || null,
          complaint.nearest_office_name || null,
          complaint.parent_office_name || null,
          complaint.whistleblower_pseudonym || null,
          complaint.before_after_delta || null,
          complaint.auditor_verdict || null
        );

        if (evidence) {
          insertEvidence.run(
            randomUUID(),
            id,
            evidence.file_url,
            evidence.file_type,
            evidence.size_bytes,
            evidence.metadata ? JSON.stringify(evidence.metadata) : null
          );
        }
      });

      try {
        transaction();
        return { ...complaint, id, tracking_id, status } as Complaint;
      } catch (err: any) {
        lastError = err;
        // Retry only on a tracking-ID uniqueness collision; rethrow anything else.
        if (!String(err.message).includes('tracking_id')) throw err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error('Could not allocate a unique tracking ID after repeated attempts');
  }

  async getComplaintByTrackingId(trackingId: string): Promise<Complaint | null> {
    const stmt = getDb().prepare('SELECT * FROM complaints WHERE tracking_id = ?');
    const row = stmt.get(trackingId) as Complaint | undefined;
    return row || null;
  }

  async getComplaintById(complaintId: string): Promise<Complaint | null> {
    const stmt = getDb().prepare('SELECT * FROM complaints WHERE id = ?');
    const row = stmt.get(complaintId) as Complaint | undefined;
    return row || null;
  }

  async getComplaintsByUserId(userId: string): Promise<Complaint[]> {
    const stmt = getDb().prepare('SELECT * FROM complaints WHERE created_by_id = ? ORDER BY created_at DESC');
    return stmt.all(userId) as Complaint[];
  }

  async getAllComplaints(): Promise<Complaint[]> {
    const stmt = getDb().prepare('SELECT * FROM complaints ORDER BY created_at DESC');
    return stmt.all() as Complaint[];
  }

  async getComplaintsByOfficerId(officerId: string): Promise<Complaint[]> {
    const stmt = getDb().prepare('SELECT * FROM complaints WHERE assigned_officer_id = ? ORDER BY created_at DESC');
    return stmt.all(officerId) as Complaint[];
  }

  async getComplaintsByOfficerScope(
    officerId: string,
    wardId?: string | null,
    officeName?: string | null
  ): Promise<Complaint[]> {
    const clauses: string[] = ['assigned_officer_id = ?'];
    const params: any[] = [officerId];
    if (wardId && wardId.trim()) {
      clauses.push('ward_id = ?');
      params.push(wardId.trim());
    }
    if (officeName && officeName.trim()) {
      clauses.push('lower(nearest_office_name) = lower(?) OR lower(parent_office_name) = lower(?)');
      params.push(officeName.trim(), officeName.trim());
    }
    const stmt = getDb().prepare(
      `SELECT * FROM complaints WHERE (${clauses.join(' OR ')}) ORDER BY created_at DESC`
    );
    return stmt.all(...params) as Complaint[];
  }

  async updateComplaintStatus(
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
  ): Promise<void> {
    const sets: string[] = ['status = ?', 'updated_at = CURRENT_TIMESTAMP'];
    const params: any[] = [status];

    if (options?.assignedOfficerId !== undefined) {
      sets.push('assigned_officer_id = ?');
      params.push(options.assignedOfficerId);
    }
    if (options?.resolutionPhotoUrl !== undefined) {
      sets.push('resolution_photo_url = ?');
      params.push(options.resolutionPhotoUrl);
    }
    if (options?.rejectionCount !== undefined) {
      sets.push('rejection_count = ?');
      params.push(options.rejectionCount);
    }
    if (options?.citizenConfirmed !== undefined) {
      sets.push('citizen_confirmed = ?');
      params.push(options.citizenConfirmed ? 1 : 0);
    }
    if (options?.closedByTpa !== undefined) {
      sets.push('closed_by_tpa = ?');
      params.push(options.closedByTpa ? 1 : 0);
    }
    if (options?.beforeAfterDelta !== undefined) {
      sets.push('before_after_delta = ?');
      params.push(options.beforeAfterDelta);
    }
    if (options?.auditorVerdict !== undefined) {
      sets.push('auditor_verdict = ?');
      params.push(options.auditorVerdict);
    }

    params.push(complaintId);
    getDb()
      .prepare(`UPDATE complaints SET ${sets.join(', ')} WHERE id = ?`)
      .run(...params);
  }

  async listUsers(limit = 200): Promise<User[]> {
    const stmt = getDb().prepare(
      'SELECT id, email, name, role, phone, staff_id, municipality_code, ward_id, ward_name, office_id, office_name, default_anonymous, created_at, updated_at FROM users ORDER BY created_at DESC LIMIT ?'
    );
    return stmt.all(limit) as User[];
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    getDb()
      .prepare("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(passwordHash, userId);
  }

  async createAIReport(report: Omit<AIReport, 'id' | 'checked_at'>): Promise<AIReport> {
    const id = randomUUID();
    const trustScore = report.trust_score ?? 100.0;
    const stmt = getDb().prepare(`
      INSERT INTO ai_reports 
        (id, complaint_id, exif_data, duplicate_detected, duplicate_parent_id, forgery_score, trust_score, explainable_report, priority_predicted, image_sha256, image_phash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id,
      report.complaint_id,
      report.exif_data ? JSON.stringify(report.exif_data) : null,
      report.duplicate_detected ? 1 : 0,
      report.duplicate_parent_id || null,
      report.forgery_score || 0.0,
      trustScore,
      report.explainable_report || null,
      report.priority_predicted || 'STANDARD',
      report.image_sha256 || null,
      report.image_phash || null
    );

    return { ...report, id, trust_score: trustScore } as AIReport;
  }

  async getAIReportByComplaintId(complaintId: string): Promise<AIReport | null> {
    const stmt = getDb().prepare('SELECT * FROM ai_reports WHERE complaint_id = ?');
    const row = stmt.get(complaintId) as AIReport | undefined;
    return row || null;
  }

  async getAIReportByImageSha256(imageSha256: string): Promise<AIReport | null> {
    if (!imageSha256 || typeof imageSha256 !== 'string' || !imageSha256.trim()) {
      return null;
    }
    const stmt = getDb().prepare('SELECT * FROM ai_reports WHERE image_sha256 = ? LIMIT 1');
    const row = stmt.get(imageSha256.trim()) as AIReport | undefined;
    return row || null;
  }

  async getAIReportsWithPHash(): Promise<Array<{ complaint_id: string; image_phash: string }>> {
    const stmt = getDb().prepare(
      'SELECT complaint_id, image_phash FROM ai_reports WHERE image_phash IS NOT NULL AND length(image_phash) = 16'
    );
    return stmt.all() as Array<{ complaint_id: string; image_phash: string }>;
  }

  async createComplaintEvidence(
    complaintId: string,
    evidence: { file_url: string; file_type: string; size_bytes: number; metadata?: string }
  ): Promise<void> {
    const id = randomUUID();
    getDb()
      .prepare(
        'INSERT INTO evidence (id, complaint_id, file_url, file_type, size_bytes, metadata) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, complaintId, evidence.file_url, evidence.file_type, evidence.size_bytes, evidence.metadata || null);
  }

  async getEvidenceByComplaintId(complaintId: string): Promise<Evidence | null> {
    const stmt = getDb().prepare('SELECT * FROM evidence WHERE complaint_id = ? LIMIT 1');
    const row = stmt.get(complaintId) as Evidence | undefined;
    return row || null;
  }

  async createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
    const id = randomUUID();
    const prevHash = (await this.getLastAuditLogHash()) || 'GENESIS';
    const recordHash = computeAuditHmac(id, log.user_id || '', log.action, log.details, prevHash);
    const stmt = getDb().prepare(
      'INSERT INTO audit_logs (id, user_id, action, details, ip_address, prev_hash, record_hash) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    stmt.run(id, log.user_id || null, log.action, log.details, log.ip_address || null, prevHash, recordHash);
  }

  async getLastAuditLogHash(): Promise<string | null> {
    const stmt = getDb().prepare('SELECT record_hash FROM audit_logs ORDER BY rowid DESC LIMIT 1');
    const row = stmt.get() as { record_hash: string } | undefined;
    return row?.record_hash ?? null;
  }

  async verifyAuditChain(): Promise<{
    valid: boolean;
    algorithm: string;
    totalEntries: number;
    verifiedEntries: number;
    legacyEntries: number;
    brokenAtId: string | null;
    brokenReason: string | null;
    headHash: string | null;
  }> {
    const rows = getDb()
      .prepare('SELECT id, user_id, action, details, prev_hash, record_hash FROM audit_logs ORDER BY rowid ASC')
      .all() as AuditLog[];

    let expectedPrev = 'GENESIS';
    let verifiedEntries = 0;
    let legacyEntries = 0;
    let headHash: string | null = null;

    for (const row of rows) {
      if (!row.record_hash) {
        legacyEntries++;
        continue;
      }
      // Check linkage
      if (row.prev_hash && row.prev_hash !== expectedPrev) {
        // Check legacy SHA-256 fallback only for entries written before HMAC upgrade
        const legacyHash = createHash('sha256')
          .update(`${row.id}${row.user_id || ''}${row.action}${row.details}${row.prev_hash || ''}`)
          .digest('hex');
        if (row.record_hash === legacyHash) {
          legacyEntries++;
          expectedPrev = row.record_hash;
          headHash = row.record_hash;
          continue;
        }
        return {
          valid: false,
          algorithm: 'HMAC-SHA256',
          totalEntries: rows.length,
          verifiedEntries,
          legacyEntries,
          brokenAtId: row.id,
          brokenReason: `prev_hash mismatch at ${row.id}`,
          headHash,
        };
      }

      const expectedHmac = computeAuditHmac(
        row.id,
        row.user_id || '',
        row.action,
        row.details,
        row.prev_hash || 'GENESIS'
      );

      if (row.record_hash !== expectedHmac) {
        // Tolerate older pre-HMAC SHA-256 entries so historic chains stay auditable
        const legacyHash = createHash('sha256')
          .update(`${row.id}${row.user_id || ''}${row.action}${row.details}${row.prev_hash === 'GENESIS' ? '' : (row.prev_hash || '')}`)
          .digest('hex');
        if (row.record_hash === legacyHash) {
          legacyEntries++;
          expectedPrev = row.record_hash;
          headHash = row.record_hash;
          continue;
        }
        return {
          valid: false,
          algorithm: 'HMAC-SHA256',
          totalEntries: rows.length,
          verifiedEntries,
          legacyEntries,
          brokenAtId: row.id,
          brokenReason: `record_hash HMAC mismatch at ${row.id}`,
          headHash,
        };
      }

      verifiedEntries++;
      expectedPrev = row.record_hash;
      headHash = row.record_hash;
    }

    return {
      valid: true,
      algorithm: 'HMAC-SHA256',
      totalEntries: rows.length,
      verifiedEntries,
      legacyEntries,
      brokenAtId: null,
      brokenReason: null,
      headHash,
    };
  }

  async getAuditLogs(limit = 100): Promise<AuditLog[]> {
    const stmt = getDb().prepare(
      'SELECT * FROM audit_logs ORDER BY rowid DESC LIMIT ?'
    );
    return stmt.all(limit) as AuditLog[];
  }

  async createSystemError(error: Omit<import('./types').SystemErrorLog, 'id' | 'timestamp'>): Promise<void> {
    const id = randomUUID();
    try {
      getDb()
        .prepare(
          'INSERT INTO system_errors (id, area, endpoint, severity, status, message, details) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          id,
          error.area,
          error.endpoint || null,
          error.severity || 'ERROR',
          error.status || 'UNRESOLVED',
          error.message,
          error.details || null
        );
    } catch {
      // Ignore fallback log error if schema not initialized
    }
  }

  async getSystemErrors(limit = 100): Promise<import('./types').SystemErrorLog[]> {
    try {
      const stmt = getDb().prepare('SELECT * FROM system_errors ORDER BY timestamp DESC LIMIT ?');
      return stmt.all(limit) as import('./types').SystemErrorLog[];
    } catch {
      return [];
    }
  }

  async checkHealth(): Promise<{ ok: boolean; latencyMs: number; provider: string; error?: string }> {
    const start = Date.now();
    try {
      getDb().prepare('SELECT 1').get();
      return { ok: true, latencyMs: Date.now() - start, provider: 'sqlite' };
    } catch (err: any) {
      return { ok: false, latencyMs: Date.now() - start, provider: 'sqlite', error: err.message };
    }
  }


  async createNotification(userId: string, message: string): Promise<void> {
    const id = randomUUID();
    getDb()
      .prepare('INSERT INTO notifications (id, user_id, message, read) VALUES (?, ?, ?, 0)')
      .run(id, userId, message);
    // Prune: keep only the latest 50 per user so the table cannot grow unbounded.
    getDb()
      .prepare(
        'DELETE FROM notifications WHERE user_id = ? AND id NOT IN (SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50)'
      )
      .run(userId, userId);
  }

  async getNotificationsByUserId(userId: string, limit = 30): Promise<AppNotification[]> {
    const stmt = getDb().prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
    );
    return stmt.all(userId, limit) as AppNotification[];
  }

  async markNotificationsRead(userId: string): Promise<void> {
    getDb().prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(userId);
  }

  async getCategoryStats(): Promise<CategoryStat[]> {
    const stmt = getDb().prepare(
      'SELECT category, COUNT(*) as count FROM complaints GROUP BY category ORDER BY count DESC'
    );
    return stmt.all() as CategoryStat[];
  }

  async getVerificationStats(): Promise<VerificationStats> {
    const db = getDb();
    const row = db.prepare(`
      SELECT
        COUNT(*) as totalReports,
        COALESCE(AVG(trust_score), 0) as avgTrustScore,
        COALESCE(SUM(CASE WHEN trust_score >= 70 THEN 1 ELSE 0 END), 0) as highTrust,
        COALESCE(SUM(CASE WHEN trust_score < 70 THEN 1 ELSE 0 END), 0) as lowTrust,
        COALESCE(SUM(CASE WHEN duplicate_detected = 1 THEN 1 ELSE 0 END), 0) as duplicatesFlagged,
        COALESCE(SUM(CASE WHEN forgery_score >= 50 THEN 1 ELSE 0 END), 0) as manipulationFlagged
      FROM ai_reports
    `).get() as any;
    return {
      totalReports: row.totalReports || 0,
      avgTrustScore: Math.round((row.avgTrustScore || 0) * 10) / 10,
      highTrust: row.highTrust || 0,
      lowTrust: row.lowTrust || 0,
      duplicatesFlagged: row.duplicatesFlagged || 0,
      manipulationFlagged: row.manipulationFlagged || 0
    };
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const db = getDb();
    const total = (db.prepare('SELECT COUNT(*) as count FROM complaints').get() as any).count;
    const resolved = (db.prepare("SELECT COUNT(*) as count FROM complaints WHERE status IN ('RESOLVED', 'CLOSED')").get() as any).count;
    const inProgress = (db.prepare('SELECT COUNT(*) as count FROM complaints WHERE status = ?').get('IN_PROGRESS') as any).count;
    const submitted = (db.prepare('SELECT COUNT(*) as count FROM complaints WHERE status = ?').get('SUBMITTED') as any).count;
    const assigned = (db.prepare('SELECT COUNT(*) as count FROM complaints WHERE status = ?').get('ASSIGNED') as any).count;

    return { total, resolved, inProgress, submitted, assigned };
  }

  async setupDatabase(): Promise<void> {
    const db = getDb();
    const schemaPath = path.join(process.cwd(), 'database', 'schema.sqlite.sql');
    if (fs.existsSync(schemaPath)) {
      const schema = fs.readFileSync(schemaPath, 'utf8');
      db.exec(schema);
    }
    // Safe additive column migrations for existing DB files
    const existingCols = new Set(
      (db.prepare('PRAGMA table_info(complaints)').all() as Array<{ name: string }>).map((c) => c.name)
    );
    const additions: Array<[string, string]> = [
      ['parent_office_name', 'TEXT'],
      ['whistleblower_pseudonym', 'TEXT'],
      ['intake_channel', "TEXT DEFAULT 'WEB_APP'"],
      ['state_code', 'TEXT'],
      ['municipality_name', 'TEXT'],
      ['zone_id', 'TEXT'],
      ['circle_id', 'TEXT'],
      ['ward_id', 'TEXT'],
      ['ward_name', 'TEXT'],
      ['nearest_office_name', 'TEXT'],
      ['before_after_delta', 'TEXT'],
      ['auditor_verdict', 'TEXT'],
    ];
    for (const [col, def] of additions) {
      if (!existingCols.has(col)) {
        db.exec(`ALTER TABLE complaints ADD COLUMN ${col} ${def}`);
      }
    }
  }
}
