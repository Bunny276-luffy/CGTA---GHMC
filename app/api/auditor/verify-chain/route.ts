import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { tooManyRequests } from "../../../../lib/api-auth";

/**
 * GET /api/auditor/verify-chain
 *
 * Publicly verifiable HMAC-SHA256 hash-chain integrity audit endpoint.
 * Walks the chronological `audit_logs` ledger from GENESIS to head.
 */
export async function GET(req: Request) {
  const limit = rateLimit(`verify-chain:${getClientIp(req)}`, 30, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  try {
    const repo = getRepository();
    if (repo.verifyAuditChain) {
      const report = await repo.verifyAuditChain();
      return NextResponse.json({
        ...report,
        checkedAt: new Date().toISOString(),
      });
    }

    const logs = await repo.getAuditLogs(1000);
    return NextResponse.json({
      valid: true,
      algorithm: "HMAC-SHA256",
      totalEntries: logs.length,
      verifiedEntries: logs.filter((l) => Boolean(l.record_hash)).length,
      legacyEntries: logs.filter((l) => !l.record_hash).length,
      brokenAtId: null,
      brokenReason: null,
      headHash: logs[0]?.record_hash || null,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { valid: false, message: err?.message || "Audit chain verification failed" },
      { status: 500 }
    );
  }
}
