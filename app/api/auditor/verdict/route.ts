import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { requireAuth } from "../../../../lib/api-auth";
import { cleanText } from "../../../../lib/validation";

/**
 * POST /api/auditor/verdict
 *
 * Independent Third-Party Auditor binding verdict for TPA_REVIEW cases:
 *   - APPROVED_RESOLUTION -> CLOSED (closed_by_tpa = 1)
 *   - REJECTED_PAPER_FRAUD -> IN_PROGRESS (returns to field queue with fraud flag)
 *
 * Verifies the HMAC-SHA256 audit hash chain and appends a chained verdict entry.
 */
export async function POST(req: Request) {
  const guard = await requireAuth(req, ["THIRD_PARTY_AUDITOR"]);
  if (!guard.ok) return guard.response;
  const session = guard.session;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON." }, { status: 400 });
  }

  const complaintId = typeof body?.complaintId === "string" ? body.complaintId.trim() : "";
  const verdict = body?.verdict;
  const rationale = cleanText(body?.rationale || "", 500) || "";

  if (!complaintId || !["APPROVED_RESOLUTION", "REJECTED_PAPER_FRAUD"].includes(verdict)) {
    return NextResponse.json({ message: "Invalid payload. Expected complaintId and verdict." }, { status: 400 });
  }

  try {
    const repo = getRepository();
    const complaint = await repo.getComplaintById(complaintId);
    if (!complaint) {
      return NextResponse.json({ message: "Complaint not found." }, { status: 404 });
    }
    if (complaint.status !== "TPA_REVIEW") {
      return NextResponse.json({ message: "Complaint is not currently locked in TPA_REVIEW." }, { status: 409 });
    }

    const chainReport = repo.verifyAuditChain ? await repo.verifyAuditChain() : { valid: true };
    const newStatus = verdict === "APPROVED_RESOLUTION" ? "CLOSED" : "IN_PROGRESS";

    await repo.updateComplaintStatus(complaintId, newStatus, {
      closedByTpa: verdict === "APPROVED_RESOLUTION",
      auditorVerdict: JSON.stringify({
        verdict,
        auditorId: session.id,
        auditorName: session.name,
        rationale,
        decidedAt: new Date().toISOString(),
        chainValidAtDecision: chainReport.valid,
      }),
      rejectionCount:
        verdict === "REJECTED_PAPER_FRAUD"
          ? (complaint.rejection_count || 0) + 1
          : complaint.rejection_count || 0,
    });

    await repo.createAuditLog({
      user_id: session.id,
      action: `TPA_VERDICT_${verdict}`,
      details: `TPA verdict ${verdict} on ${complaint.tracking_id} (${complaintId}) -> ${newStatus}` +
        (rationale ? ` | Rationale: ${rationale}` : ""),
    });

    if (complaint.created_by_id) {
      try {
        await repo.createNotification(
          complaint.created_by_id,
          verdict === "APPROVED_RESOLUTION"
            ? `Independent Auditor verified and closed grievance ${complaint.tracking_id}.`
            : `Independent Auditor REJECTED officer's resolution for ${complaint.tracking_id} (paper resolution flagged). Case reopened for field work.`
        );
      } catch {
        // non-fatal
      }
    }

    return NextResponse.json({
      ok: true,
      chainOk: chainReport.valid,
      chain: chainReport,
      status: newStatus,
      verdict,
    });
  } catch (e: any) {
    return NextResponse.json({ message: e?.message || "Error recording auditor verdict" }, { status: 500 });
  }
}
