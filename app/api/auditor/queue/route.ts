import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { requireAuth } from "../../../../lib/api-auth";
import { redactComplaintForOfficer } from "../../../../lib/privacy-vault";

/**
 * GET /api/auditor/queue
 *
 * Returns all complaints locked in TPA_REVIEW plus recently audited items
 * for the independent Third-Party Auditor portal (with whistleblower PII masked).
 */
export async function GET(req: Request) {
  const guard = await requireAuth(req, ["THIRD_PARTY_AUDITOR", "ADMIN", "DEPT_HEAD"]);
  if (!guard.ok) return guard.response;

  try {
    const repo = getRepository();
    const all = await repo.getAllComplaints();
    const enriched = await Promise.all(
      all
        .filter((c) => c.status === "TPA_REVIEW" || Boolean(c.auditor_verdict) || Boolean(c.closed_by_tpa))
        .map(async (c) => {
          const aiReport = await repo.getAIReportByComplaintId(c.id);
          const safe = redactComplaintForOfficer(c);
          let parsedDelta: any = null;
          if (c.before_after_delta) {
            try {
              parsedDelta = JSON.parse(c.before_after_delta);
            } catch {
              parsedDelta = { raw: c.before_after_delta };
            }
          }
          return {
            id: safe.id,
            trackingId: safe.tracking_id,
            title: safe.title,
            description: safe.description,
            category: safe.category,
            status: safe.status,
            severity: safe.severity,
            address: safe.address,
            latitude: safe.latitude,
            longitude: safe.longitude,
            anonymous: Boolean(safe.anonymous),
            whistleblowerPseudonym: safe.whistleblower_pseudonym || null,
            intakeChannel: safe.intake_channel || "WEB_APP",
            stateCode: safe.state_code || "TS",
            municipalityName: safe.municipality_name || "Greater Hyderabad Municipal Corporation",
            wardId: safe.ward_id || null,
            wardName: safe.ward_name || null,
            nearestOfficeName: safe.nearest_office_name || null,
            parentOfficeName: safe.parent_office_name || null,
            beforePhotoUrl: safe.before_photo_url || null,
            resolutionPhotoUrl: safe.resolution_photo_url || null,
            beforeAfterDelta: parsedDelta,
            auditorVerdict: safe.auditor_verdict || null,
            closedByTpa: Boolean(safe.closed_by_tpa),
            rejectionCount: safe.rejection_count || 0,
            createdAt: safe.created_at,
            updatedAt: safe.updated_at,
            trustScore: aiReport?.trust_score ?? null,
            forgeryScore: aiReport?.forgery_score ?? null,
            duplicateDetected: Boolean(aiReport?.duplicate_detected),
            explainableReport: aiReport?.explainable_report || null,
          };
        })
    );

    const chain = repo.verifyAuditChain ? await repo.verifyAuditChain() : null;
    const recentLogs = await repo.getAuditLogs(25);

    return NextResponse.json({
      queue: enriched.filter((c) => c.status === "TPA_REVIEW"),
      history: enriched.filter((c) => c.status !== "TPA_REVIEW"),
      chain,
      recentLogs,
    });
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || "Failed to load auditor queue" },
      { status: 500 }
    );
  }
}
