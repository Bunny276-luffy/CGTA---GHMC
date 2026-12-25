import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getRepository } from "../../../../lib/db";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { tooManyRequests } from "../../../../lib/api-auth";
import { getSouthIndiaOfficeSummary } from "../../../../lib/jurisdiction-config";
import { redactForPublicFeed } from "../../../../lib/privacy-vault";

/**
 * GET /api/public/stats
 *
 * Public, aggregate-only transparency endpoint. Returns real counts from the
 * ledger — when the ledger is empty the numbers are zero. No personal data,
 * no fabricated figures.
 */
export async function GET(req: Request) {
  const limit = rateLimit(`public-stats:${getClientIp(req)}`, 30, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  try {
    const repo = getRepository();
    const [stats, categories, verification, allComplaints, chain] = await Promise.all([
      repo.getDashboardStats(),
      repo.getCategoryStats(),
      repo.getVerificationStats(),
      repo.getAllComplaints(),
      repo.verifyAuditChain ? repo.verifyAuditChain() : Promise.resolve(null),
    ]);

    const publicFeed = allComplaints.slice(0, 20).map((c) =>
      redactForPublicFeed(c, null, c.ward_id || "SOUTH-IN", c.ward_name || c.municipality_name || "South India")
    );

    const southIndia = getSouthIndiaOfficeSummary();
    let modelCalibration: any = null;
    try {
      const primaryReport = path.join(process.cwd(), "ml", "calibration_report.json");
      const fallbackReport = path.join(process.cwd(), "models", "calibration_report.json");
      const reportPath = fs.existsSync(primaryReport) ? primaryReport : fallbackReport;
      if (fs.existsSync(reportPath)) {
        modelCalibration = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
      }
    } catch {
      modelCalibration = null;
    }

    return NextResponse.json({
      complaints: {
        total: stats.total,
        submitted: stats.submitted,
        assigned: stats.assigned,
        inProgress: stats.inProgress,
        resolved: stats.resolved,
        tpaReview: Math.max(0, stats.total - stats.submitted - stats.assigned - stats.inProgress - stats.resolved)
      },
      categories,
      verification: {
        evidenceAudited: verification.totalReports,
        avgTrustScore: verification.avgTrustScore,
        highTrust: verification.highTrust,
        lowTrust: verification.lowTrust,
        duplicatesFlagged: verification.duplicatesFlagged,
        manipulationFlagged: verification.manipulationFlagged
      },
      auditChain: chain,
      southIndia,
      modelCalibration,
      publicFeed,
      generatedAt: new Date().toISOString()
    });
  } catch (dbError: any) {
    console.error("PUBLIC STATS ERROR:", dbError.message);
    return NextResponse.json(
      { message: "Service temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }
}
