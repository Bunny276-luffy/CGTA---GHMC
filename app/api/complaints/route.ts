import { NextResponse } from "next/server";
import { getRepository } from "../../../lib/db";
import { requireAuth, tooManyRequests } from "../../../lib/api-auth";
import { rateLimit, getClientIp } from "../../../lib/rate-limit";
import { Complaint } from "../../../lib/repositories/types";
import { evaluateSla, getDepartmentForCategory } from "../../../lib/config";
import { redactComplaintForOfficer } from "../../../lib/privacy-vault";

function serializeComplaint(c: Complaint, role?: string) {
  const safe = role === "OFFICER" ? redactComplaintForOfficer(c) : c;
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
    whistleblowerPseudonym: safe.whistleblower_pseudonym ?? null,
    intakeChannel: safe.intake_channel ?? "WEB_APP",
    stateCode: safe.state_code ?? "TS",
    municipalityName: safe.municipality_name ?? null,
    wardId: safe.ward_id ?? null,
    wardName: safe.ward_name ?? null,
    nearestOfficeName: safe.nearest_office_name ?? null,
    parentOfficeName: safe.parent_office_name ?? null,
    beforePhotoUrl: safe.before_photo_url,
    resolutionPhotoUrl: safe.resolution_photo_url,
    rejectionCount: safe.rejection_count ?? 0,
    beforeAfterDelta: safe.before_after_delta ?? null,
    auditorVerdict: safe.auditor_verdict ?? null,
    createdAt: safe.created_at,
    updatedAt: safe.updated_at,
    createdById: role === "OFFICER" && safe.anonymous ? (safe.whistleblower_pseudonym || "WB-ANON") : safe.created_by_id,
    assignedOfficerId: safe.assigned_officer_id,
    sla: evaluateSla(safe.created_at, safe.severity),
    suggestedDepartment: getDepartmentForCategory(safe.category)?.name ?? null
  };
}

/**
 * GET /api/complaints?scope=mine|assigned|all
 *
 * Role-scoped listing. The session role caps what can be requested:
 * - CITIZEN: own complaints (scope ignored)
 * - OFFICER: complaints assigned to them (scope ignored)
 * - ADMIN / DEPT_HEAD: every complaint in the ledger
 */
export async function GET(req: Request) {
  const guard = await requireAuth(req, ["CITIZEN", "OFFICER", "ADMIN", "DEPT_HEAD"]);
  if (!guard.ok) return guard.response;
  const session = guard.session;

  const limit = rateLimit(`list:${getClientIp(req)}`, 120, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  try {
    const repo = getRepository();
    const role = session.role.toUpperCase();

    let complaints: Complaint[];
    if (role === "OFFICER") {
      if (repo.getComplaintsByOfficerScope && (session.wardId || session.officeName)) {
        complaints = await repo.getComplaintsByOfficerScope(
          session.id,
          session.wardId,
          session.officeName
        );
      } else {
        complaints = await repo.getComplaintsByOfficerId(session.id);
      }
    } else if (role === "ADMIN" || role === "DEPT_HEAD") {
      complaints = await repo.getAllComplaints();
    } else {
      complaints = await repo.getComplaintsByUserId(session.id);
    }

    return NextResponse.json(complaints.map((c) => serializeComplaint(c, role)));
  } catch (dbError: any) {
    console.error("COMPLAINTS LIST ERROR:", dbError.message);
    return NextResponse.json(
      { message: "Service temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }
}
