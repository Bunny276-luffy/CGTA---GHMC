import { randomBytes, createHash } from "crypto";
import { Pool, PoolConfig } from "pg";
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

declare global {
  // eslint-disable-next-line no-var
  var __civictrust_pg_pool__: Pool | undefined;
}

let poolInstance: Pool | null = null;

function getPoolConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL;
  const isProduction = process.env.NODE_ENV === "production";

  let ssl: any = false;
  if (
    process.env.DATABASE_SSL === "true" ||
    (isProduction && connectionString && !connectionString.includes("localhost") && !connectionString.includes("127.0.0.1"))
  ) {
    ssl = {
      rejectUnauthorized: process.env.DB_REJECT_UNAUTHORIZED === "true",
    };
  }

  return {
    connectionString: connectionString || undefined,
    ssl,
    max: process.env.DB_POOL_MAX ? parseInt(process.env.DB_POOL_MAX, 10) : 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  };
}

export function getPool(): Pool {
  if (poolInstance) {
    return poolInstance;
  }

  if (global.__civictrust_pg_pool__) {
    poolInstance = global.__civictrust_pg_pool__;
    return poolInstance;
  }

  const config = getPoolConfig();
  const pool = new Pool(config);

  pool.on("error", (err) => {
    console.error("Unexpected error on idle PostgreSQL client pool:", err.message);
  });

  poolInstance = pool;
  if (process.env.NODE_ENV !== "production") {
    global.__civictrust_pg_pool__ = pool;
  }

  return poolInstance;
}

/**
 * Resets and terminates the active PostgreSQL connection pool.
 * Idempotent: ensures the same pool is not closed twice.
 * Only resets resources created or managed by this module.
 */
export async function resetPool(): Promise<void> {
  const poolToClose = poolInstance || global.__civictrust_pg_pool__;
  poolInstance = null;
  global.__civictrust_pg_pool__ = undefined;

  if (poolToClose && !poolToClose.ending && !poolToClose.ended) {
    try {
      await poolToClose.end();
    } catch {
      // Ignore if pool is already ending or ended
    }
  }
}

export class PostgresRepository implements DatabaseRepository {
  async getUserByEmail(email: string): Promise<User | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    return res.rows.length > 0 ? (res.rows[0] as User) : null;
  }

  async getUserById(id: string): Promise<User | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows.length > 0 ? (res.rows[0] as User) : null;
  }

  async createUser(user: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    const pool = getPool();
    const res = await pool.query(
      `INSERT INTO users
         (name, email, role, password_hash, phone, staff_id, municipality_code, ward_id, ward_name, office_id, office_name, default_anonymous)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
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
        Boolean(user.default_anonymous),
      ]
    );
    return res.rows[0] as User;
  }

  async createComplaint(
    complaint: Omit<Complaint, 'id' | 'created_at' | 'updated_at' | 'tracking_id' | 'status'> & { status?: string },
    evidence?: Omit<Evidence, 'id' | 'complaint_id' | 'uploaded_at'>
  ): Promise<Complaint> {
    const pool = getPool();
    const client = await pool.connect();
    try {
      // Tracking IDs are random per the CGTA-YYYY-XXXXXX format. With a UNIQUE
      // constraint, random collisions become likely as the ledger grows —
      // retry with a fresh ID instead of failing the citizen's submission.
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          await client.query("BEGIN");

          const tracking_id = `CGTA-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase().slice(0, 6)}`;
          const status = complaint.status || 'SUBMITTED';

          const compRes = await client.query(
            `INSERT INTO complaints
              (tracking_id, title, description, category, status, latitude, longitude, address, severity, anonymous, before_photo_url, created_by_id,
               intake_channel, state_code, municipality_name, zone_id, circle_id, ward_id, ward_name, nearest_office_name, parent_office_name, whistleblower_pseudonym, before_after_delta, auditor_verdict)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
             RETURNING *`,
            [
              tracking_id,
              complaint.title,
              complaint.description,
              complaint.category,
              status,
              complaint.latitude,
              complaint.longitude,
              complaint.address,
              complaint.severity,
              Boolean(complaint.anonymous),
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
            ]
          );

          const newComplaint = compRes.rows[0] as Complaint;

          if (evidence) {
            await client.query(
              `INSERT INTO evidence
                (complaint_id, file_url, file_type, size_bytes, metadata)
               VALUES ($1, $2, $3, $4, $5)`,
              [
                newComplaint.id,
                evidence.file_url,
                evidence.file_type,
                evidence.size_bytes,
                evidence.metadata ? JSON.stringify(evidence.metadata) : null
              ]
            );
          }

          await client.query("COMMIT");
          return newComplaint;
        } catch (err: any) {
          await client.query("ROLLBACK").catch(() => {});
          lastError = err;
          // Retry only on a tracking-ID uniqueness collision; rethrow anything else.
          if (!String(err.message).includes('tracking_id')) throw err;
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error('Could not allocate a unique tracking ID after repeated attempts');
    } finally {
      client.release();
    }
  }

  async getComplaintByTrackingId(trackingId: string): Promise<Complaint | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM complaints WHERE tracking_id = $1', [trackingId]);
    return res.rows.length > 0 ? (res.rows[0] as Complaint) : null;
  }

  async getComplaintById(complaintId: string): Promise<Complaint | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM complaints WHERE id = $1', [complaintId]);
    return res.rows.length > 0 ? (res.rows[0] as Complaint) : null;
  }

  async getComplaintsByUserId(userId: string): Promise<Complaint[]> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM complaints WHERE created_by_id = $1 ORDER BY created_at DESC', [userId]);
    return res.rows as Complaint[];
  }

  async getAllComplaints(): Promise<Complaint[]> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM complaints ORDER BY created_at DESC');
    return res.rows as Complaint[];
  }

  async getComplaintsByOfficerId(officerId: string): Promise<Complaint[]> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM complaints WHERE assigned_officer_id = $1 ORDER BY created_at DESC', [officerId]);
    return res.rows as Complaint[];
  }

  async getComplaintsByOfficerScope(
    officerId: string,
    wardId?: string | null,
    officeName?: string | null
  ): Promise<Complaint[]> {
    const pool = getPool();
    const clauses: string[] = ['assigned_officer_id = $1'];
    const params: any[] = [officerId];
    let idx = 2;
    if (wardId && wardId.trim()) {
      clauses.push(`ward_id = $${idx++}`);
      params.push(wardId.trim());
    }
    if (officeName && officeName.trim()) {
      clauses.push(`(lower(nearest_office_name) = lower($${idx}) OR lower(parent_office_name) = lower($${idx}))`);
      params.push(officeName.trim());
      idx++;
    }
    const res = await pool.query(
      `SELECT * FROM complaints WHERE (${clauses.join(' OR ')}) ORDER BY created_at DESC`,
      params
    );
    return res.rows as Complaint[];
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
    const pool = getPool();
    const sets: string[] = ['status = $1', 'updated_at = CURRENT_TIMESTAMP'];
    const params: any[] = [status];
    let idx = 2;

    if (options?.assignedOfficerId !== undefined) {
      sets.push(`assigned_officer_id = $${idx++}`);
      params.push(options.assignedOfficerId);
    }
    if (options?.resolutionPhotoUrl !== undefined) {
      sets.push(`resolution_photo_url = $${idx++}`);
      params.push(options.resolutionPhotoUrl);
    }
    if (options?.rejectionCount !== undefined) {
      sets.push(`rejection_count = $${idx++}`);
      params.push(options.rejectionCount);
    }
    if (options?.citizenConfirmed !== undefined) {
      sets.push(`citizen_confirmed = $${idx++}`);
      params.push(options.citizenConfirmed);
    }
    if (options?.closedByTpa !== undefined) {
      sets.push(`closed_by_tpa = $${idx++}`);
      params.push(options.closedByTpa);
    }
    if (options?.beforeAfterDelta !== undefined) {
      sets.push(`before_after_delta = $${idx++}`);
      params.push(options.beforeAfterDelta);
    }
    if (options?.auditorVerdict !== undefined) {
      sets.push(`auditor_verdict = $${idx++}`);
      params.push(options.auditorVerdict);
    }

    params.push(complaintId);
    await pool.query(
      `UPDATE complaints SET ${sets.join(', ')} WHERE id = $${idx}`,
      params
    );
  }

  async listUsers(limit = 200): Promise<User[]> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT id, email, name, role, phone, staff_id, municipality_code, ward_id, ward_name, office_id, office_name, default_anonymous, created_at, updated_at FROM users ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return res.rows as User[];
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const pool = getPool();
    await pool.query(
      'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [passwordHash, userId]
    );
  }

  async createAIReport(report: Omit<AIReport, 'id' | 'checked_at'>): Promise<AIReport> {
    const pool = getPool();
    const res = await pool.query(
      `INSERT INTO ai_reports 
        (complaint_id, exif_data, duplicate_detected, duplicate_parent_id, forgery_score, trust_score, explainable_report, priority_predicted, image_sha256, image_phash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        report.complaint_id,
        report.exif_data ? JSON.stringify(report.exif_data) : null,
        report.duplicate_detected || false,
        report.duplicate_parent_id || null,
        report.forgery_score || 0.0,
        report.trust_score ?? 100.0,
        report.explainable_report || null,
        report.priority_predicted || 'STANDARD',
        report.image_sha256 || null,
        report.image_phash || null
      ]
    );
    return res.rows[0] as AIReport;
  }

  async getAIReportByComplaintId(complaintId: string): Promise<AIReport | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM ai_reports WHERE complaint_id = $1', [complaintId]);
    return res.rows.length > 0 ? (res.rows[0] as AIReport) : null;
  }

  async getAIReportByImageSha256(imageSha256: string): Promise<AIReport | null> {
    if (!imageSha256 || typeof imageSha256 !== 'string' || !imageSha256.trim()) {
      return null;
    }
    const pool = getPool();
    const res = await pool.query('SELECT * FROM ai_reports WHERE image_sha256 = $1 LIMIT 1', [imageSha256.trim()]);
    return res.rows.length > 0 ? (res.rows[0] as AIReport) : null;
  }

  async getAIReportsWithPHash(): Promise<Array<{ complaint_id: string; image_phash: string }>> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT complaint_id, image_phash FROM ai_reports WHERE image_phash IS NOT NULL AND length(image_phash) = 16'
    );
    return res.rows as Array<{ complaint_id: string; image_phash: string }>;
  }

  async createComplaintEvidence(
    complaintId: string,
    evidence: { file_url: string; file_type: string; size_bytes: number; metadata?: string }
  ): Promise<void> {
    const pool = getPool();
    await pool.query(
      `INSERT INTO evidence (complaint_id, file_url, file_type, size_bytes, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [complaintId, evidence.file_url, evidence.file_type, evidence.size_bytes, evidence.metadata || null]
    );
  }

  async getEvidenceByComplaintId(complaintId: string): Promise<Evidence | null> {
    const pool = getPool();
    const res = await pool.query('SELECT * FROM evidence WHERE complaint_id = $1 LIMIT 1', [complaintId]);
    return res.rows.length > 0 ? (res.rows[0] as Evidence) : null;
  }

  async createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
    const pool = getPool();
    const prevHash = await this.getLastAuditLogHash();
    const recordHash = createHash("sha256")
      .update(`${crypto.randomUUID()}${log.user_id || ""}${log.action}${log.details}${prevHash || ""}`)
      .digest("hex");
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details, ip_address, prev_hash, record_hash) VALUES ($1, $2, $3, $4, $5, $6)',
      [log.user_id || null, log.action, log.details, log.ip_address || null, prevHash || null, recordHash]
    );
  }

  async getLastAuditLogHash(): Promise<string | null> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT record_hash FROM audit_logs ORDER BY timestamp DESC, id DESC LIMIT 1'
    );
    return res.rows.length > 0 ? (res.rows[0].record_hash as string) : null;
  }

  async getAuditLogs(limit = 100): Promise<AuditLog[]> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT $1',
      [limit]
    );
    return res.rows as AuditLog[];
  }

  async createSystemError(error: Omit<import('./types').SystemErrorLog, 'id' | 'timestamp'>): Promise<void> {
    try {
      const pool = getPool();
      await pool.query(
        'INSERT INTO system_errors (area, endpoint, severity, status, message, details) VALUES ($1, $2, $3, $4, $5, $6)',
        [
          error.area,
          error.endpoint || null,
          error.severity || 'ERROR',
          error.status || 'UNRESOLVED',
          error.message,
          error.details || null
        ]
      );
    } catch {
      // Ignore error if schema not initialized yet
    }
  }

  async getSystemErrors(limit = 100): Promise<import('./types').SystemErrorLog[]> {
    try {
      const pool = getPool();
      const res = await pool.query('SELECT * FROM system_errors ORDER BY timestamp DESC LIMIT $1', [limit]);
      return res.rows as import('./types').SystemErrorLog[];
    } catch {
      return [];
    }
  }

  async checkHealth(): Promise<{ ok: boolean; latencyMs: number; provider: string; error?: string }> {
    const start = Date.now();
    try {
      const pool = getPool();
      await pool.query('SELECT 1');
      return { ok: true, latencyMs: Date.now() - start, provider: 'postgres' };
    } catch (err: any) {
      return { ok: false, latencyMs: Date.now() - start, provider: 'postgres', error: err?.message || String(err) };
    }
  }


  async createNotification(userId: string, message: string): Promise<void> {
    const pool = getPool();
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [userId, message]
    );
    // Prune: keep only the latest 50 per user so the table cannot grow unbounded.
    await pool.query(
      'DELETE FROM notifications WHERE user_id = $1 AND id NOT IN (SELECT id FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50)',
      [userId]
    );
  }

  async getNotificationsByUserId(userId: string, limit = 30): Promise<AppNotification[]> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit]
    );
    return res.rows as AppNotification[];
  }

  async markNotificationsRead(userId: string): Promise<void> {
    const pool = getPool();
    await pool.query('UPDATE notifications SET read = TRUE WHERE user_id = $1', [userId]);
  }

  async getCategoryStats(): Promise<CategoryStat[]> {
    const pool = getPool();
    const res = await pool.query(
      'SELECT category, COUNT(*)::int as count FROM complaints GROUP BY category ORDER BY count DESC'
    );
    return res.rows as CategoryStat[];
  }

  async getVerificationStats(): Promise<VerificationStats> {
    const pool = getPool();
    const res = await pool.query(`
      SELECT
        COUNT(*)::int as "totalReports",
        COALESCE(ROUND(AVG(trust_score)::numeric, 1), 0)::float8 as "avgTrustScore",
        COALESCE(SUM(CASE WHEN trust_score >= 70 THEN 1 ELSE 0 END), 0)::int as "highTrust",
        COALESCE(SUM(CASE WHEN trust_score < 70 THEN 1 ELSE 0 END), 0)::int as "lowTrust",
        COALESCE(SUM(CASE WHEN duplicate_detected THEN 1 ELSE 0 END), 0)::int as "duplicatesFlagged",
        COALESCE(SUM(CASE WHEN forgery_score >= 50 THEN 1 ELSE 0 END), 0)::int as "manipulationFlagged"
      FROM ai_reports
    `);
    return res.rows[0] as VerificationStats;
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const pool = getPool();
    const totalRes = await pool.query('SELECT COUNT(*) FROM complaints');
    const resolvedRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status IN ('RESOLVED', 'CLOSED')");
    const inProgressRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'IN_PROGRESS'");
    const submittedRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'SUBMITTED'");
    const assignedRes = await pool.query("SELECT COUNT(*) FROM complaints WHERE status = 'ASSIGNED'");

    return {
      total: parseInt(totalRes.rows[0].count, 10),
      resolved: parseInt(resolvedRes.rows[0].count, 10),
      inProgress: parseInt(inProgressRes.rows[0].count, 10),
      submitted: parseInt(submittedRes.rows[0].count, 10),
      assigned: parseInt(assignedRes.rows[0].count, 10),
    };
  }

  async setupDatabase(): Promise<void> {
    const fs = require('fs');
    const path = require('path');
    const schemaPath = path.join(process.cwd(), "database", "schema.sql");
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`schema.sql not found at ${schemaPath}`);
    }
    const sqlContent = fs.readFileSync(schemaPath, "utf8");
    const pool = getPool();
    await pool.query(sqlContent);
  }
}
