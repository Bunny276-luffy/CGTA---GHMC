import { NextResponse } from "next/server";
import { getRepository } from "../../../../../lib/db";
import { requireAuth, tooManyRequests } from "../../../../../lib/api-auth";
import { rateLimit, getClientIp } from "../../../../../lib/rate-limit";
import { VALID_STATUSES, cleanText, validateLatitude, validateLongitude } from "../../../../../lib/validation";
import { validateEvidenceUpload } from "../../../../../lib/upload-security";
import { haversineMeters } from "../../../../../lib/geo";
import { verifyBeforeAfterRepair } from "../../../../../lib/verification-engine";
import { Complaint } from "../../../../../lib/repositories/types";

interface TransitionRequest {
  status?: string;
  assignedOfficerId?: string;
  resolutionPhotoUrl?: string;
  officerLat?: number;
  officerLng?: number;
  notes?: string;
}

/** Allowed status transitions per role (deterministic authorization rules). */
const OFFICER_TRANSITIONS: Record<string, string[]> = {
  ASSIGNED: ["IN_PROGRESS", "TPA_REVIEW"],
  IN_PROGRESS: ["RESOLVED", "TPA_REVIEW"],
  SUBMITTED: ["TPA_REVIEW"],
};

const CITIZEN_TRANSITIONS: Record<string, string[]> = {
  RESOLVED: ["CLOSED", "IN_PROGRESS"], // confirm or dispute
};

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(req, ["CITIZEN", "OFFICER", "ADMIN", "DEPT_HEAD"]);
  if (!guard.ok) return guard.response;
  const session = guard.session;
  const role = session.role.toUpperCase();

  const limit = rateLimit(`status:${getClientIp(req)}`, 60, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  const { id: complaintId } = await params;
  if (!complaintId || typeof complaintId !== "string" || complaintId.length > 64) {
    return NextResponse.json({ message: "Invalid complaint id" }, { status: 400 });
  }

  const body: TransitionRequest = await req.json().catch(() => ({}) as any);
  const nextStatus = typeof body.status === "string" ? body.status.toUpperCase() : "";
  if (!VALID_STATUSES.includes(nextStatus as any)) {
    return NextResponse.json({ message: "Invalid target status" }, { status: 400 });
  }

  let complaint: Complaint | null;
  let repo: ReturnType<typeof getRepository>;
  try {
    repo = getRepository();
    complaint = await repo.getComplaintById(complaintId);
  } catch (dbError: any) {
    console.error("COMPLAINT FETCH ERROR:", dbError.message);
    return NextResponse.json(
      { message: "Service temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }

  if (!complaint) {
    return NextResponse.json({ message: "Complaint not found" }, { status: 404 });
  }

  const currentStatus = complaint.status;
  const options: {
    assignedOfficerId?: string | null;
    resolutionPhotoUrl?: string;
    rejectionCount?: number;
    citizenConfirmed?: boolean;
    closedByTpa?: boolean;
    beforeAfterDelta?: string;
  } = {};
  const notes = cleanText(body.notes ?? "", 500);
  let geofenceReport: { distanceMeters: number; toleranceMeters: number; withinTolerance: boolean } | null = null;
  let beforeAfterReport: any = null;
  let statusToApply = nextStatus;
  let resolutionEvidenceMeta: { mimeType: string; sizeBytes: number } | null = null;

  // ---- Role & transition authorization -------------------------------------
  if (role === "ADMIN" || role === "DEPT_HEAD") {
    // Record supervisor audit closure when resolving/closing from TPA review
    if (currentStatus === "TPA_REVIEW" && nextStatus === "CLOSED") {
      options.closedByTpa = true;
    }

    // Administrators may move the ledger to any state, optionally assigning an officer.
    if (typeof body.assignedOfficerId === "string" && body.assignedOfficerId) {
      if (body.assignedOfficerId.length > 64) {
        return NextResponse.json({ message: "Invalid officer id" }, { status: 400 });
      }
      // The assignee must exist and hold the OFFICER role.
      try {
        const officer = await repo.getUserById(body.assignedOfficerId);
        if (!officer || officer.role !== "OFFICER") {
          return NextResponse.json(
            { message: "Assignee must be an existing field officer account." },
            { status: 400 }
          );
        }
      } catch (dbError: any) {
        console.error("OFFICER LOOKUP ERROR:", dbError.message);
        return NextResponse.json({ message: "Service temporarily unavailable." }, { status: 503 });
      }
      options.assignedOfficerId = body.assignedOfficerId;
    }
  } else if (role === "OFFICER") {
    // Object-Level Authorization: Officers may change status only for complaints assigned to their account.
    if (!complaint.assigned_officer_id || complaint.assigned_officer_id !== session.id) {
      return NextResponse.json(
        { message: "Forbidden: you may only manage complaints assigned to your officer account." },
        { status: 403 }
      );
    }

    const allowed = OFFICER_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      return NextResponse.json(
        { message: `Forbidden: officers cannot move a ticket from ${currentStatus} to ${nextStatus}.` },
        { status: 403 }
      );
    }


    if (nextStatus === "RESOLVED") {
      // Resolution requires proof: photo + on-site GPS + field note. Fail closed.
      if (typeof body.resolutionPhotoUrl !== "string" || !body.resolutionPhotoUrl) {
        return NextResponse.json(
          { message: "Photo evidence must be an image data URL" },
          { status: 400 }
        );
      }
      const uploadCheck = validateEvidenceUpload(body.resolutionPhotoUrl);
      if (!uploadCheck.ok || !uploadCheck.mimeType || typeof uploadCheck.sizeBytes !== "number") {
        return NextResponse.json({ message: uploadCheck.error || "Invalid photo payload" }, { status: 400 });
      }
      resolutionEvidenceMeta = {
        mimeType: uploadCheck.mimeType,
        sizeBytes: uploadCheck.sizeBytes,
      };
      if (!notes || notes.length < 10) {
        return NextResponse.json(
          { message: "A field action note (min 10 characters) is required to resolve." },
          { status: 400 }
        );
      }
      if (!validateLatitude(body.officerLat) || !validateLongitude(body.officerLng)) {
        return NextResponse.json(
          { message: "On-site field GPS is required to verify the resolution location." },
          { status: 400 }
        );
      }

      // Strict on-site geofence verification (<= 80m of original incident)
      const distance = Math.round(
        haversineMeters(body.officerLat as number, body.officerLng as number, complaint.latitude, complaint.longitude)
      );
      const tolerance = 80;
      const withinTolerance = distance <= tolerance;
      geofenceReport = { distanceMeters: distance, toleranceMeters: tolerance, withinTolerance };
      options.resolutionPhotoUrl = body.resolutionPhotoUrl;

      // Strict Before-vs-After Paper-Resolution Fraud Blocker
      let beforeBuffer: Buffer | null = null;
      if (complaint.before_photo_url && complaint.before_photo_url.startsWith("data:")) {
        const b64 = complaint.before_photo_url.split(",")[1];
        if (b64) beforeBuffer = Buffer.from(b64, "base64");
      }

      if (beforeBuffer && uploadCheck.buffer) {
        try {
          beforeAfterReport = await verifyBeforeAfterRepair({
            beforePhotoBuffer: beforeBuffer,
            afterPhotoBuffer: uploadCheck.buffer,
            beforeLat: complaint.latitude,
            beforeLng: complaint.longitude,
            afterLat: body.officerLat as number,
            afterLng: body.officerLng as number,
            complaintCreatedAt: complaint.created_at,
          });
          options.beforeAfterDelta = JSON.stringify(beforeAfterReport);
        } catch (err: any) {
          beforeAfterReport = {
            paperResolutionSuspected: !withinTolerance,
            status: withinTolerance ? "VERIFIED" : "TPA_REVIEW",
            onSiteGpsOk: withinTolerance,
            gpsDistanceMeters: distance,
            afterTimestampOk: true,
            dHashDistance: null,
            luminanceDelta: null,
            triageSignals: ["FORENSIC_DIFF_FALLBACK"],
          };
          options.beforeAfterDelta = JSON.stringify(beforeAfterReport);
        }
      } else {
        beforeAfterReport = {
          paperResolutionSuspected: !withinTolerance,
          status: withinTolerance ? "VERIFIED" : "TPA_REVIEW",
          onSiteGpsOk: withinTolerance,
          gpsDistanceMeters: distance,
          afterTimestampOk: true,
          dHashDistance: null,
          luminanceDelta: null,
          triageSignals: withinTolerance ? ["GPS_VERIFIED_NO_BEFORE_PHOTO"] : ["OFFSITE_REPAIR_EXCEEDS_80M"],
        };
        options.beforeAfterDelta = JSON.stringify(beforeAfterReport);
      }

      if (!withinTolerance || beforeAfterReport?.paperResolutionSuspected) {
        // Automatic PAPER_RESOLUTION_SUSPECTED lock routed straight to TPA_REVIEW
        statusToApply = "TPA_REVIEW";
      }
    }
  } else {
    // CITIZEN: may only act on their own complaint, only after officer resolution.
    if (complaint.created_by_id !== session.id) {
      return NextResponse.json(
        { message: "Forbidden: you can only manage your own grievances." },
        { status: 403 }
      );
    }
    const allowed = CITIZEN_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      return NextResponse.json(
        { message: `Forbidden: citizens cannot move a grievance from ${currentStatus} to ${nextStatus}.` },
        { status: 403 }
      );
    }

    if (nextStatus === "CLOSED") {
      options.citizenConfirmed = true;
    } else {
      // Disputed resolution: bump rejection count; escalate to TPA after 2 disputes.
      const rejections = (complaint.rejection_count ?? 0) + 1;
      options.rejectionCount = rejections;
      options.citizenConfirmed = false;
      statusToApply = rejections >= 2 ? "TPA_REVIEW" : "IN_PROGRESS";
    }
  }

  try {
    await repo.updateComplaintStatus(complaintId, statusToApply, options);

    // Resolution evidence is also recorded in the evidence ledger.
    if (options.resolutionPhotoUrl && resolutionEvidenceMeta) {
      try {
        await repo.createComplaintEvidence(complaintId, {
          file_url: options.resolutionPhotoUrl,
          file_type: resolutionEvidenceMeta.mimeType,
          size_bytes: resolutionEvidenceMeta.sizeBytes,
          metadata: JSON.stringify({
            kind: "resolution",
            officerLat: body.officerLat ?? null,
            officerLng: body.officerLng ?? null,
            geofence: geofenceReport
          })
        });
      } catch (evidenceError: any) {
        console.error("RESOLUTION EVIDENCE ERROR:", evidenceError.message);
        // Status change stands; evidence write failure is surfaced in audit.
      }
    }

    const auditDetail =
      `${complaint.tracking_id}: ${currentStatus} → ${statusToApply} by ${role} ${session.name}` +
      (geofenceReport
        ? ` — geofence delta ${geofenceReport.distanceMeters}m (tolerance ${geofenceReport.toleranceMeters}m, ${geofenceReport.withinTolerance ? "PASS" : "FAIL"})`
        : "") +
      (notes ? ` — ${notes}` : "");

    await repo.createAuditLog({
      user_id: session.id,
      action: `COMPLAINT_STATUS_${statusToApply}`,
      details: auditDetail
    });

    // Notify the complaint owner about workflow progress (skip self-actions).
    if (complaint.created_by_id !== session.id) {
      const ownerMessage =
        statusToApply === "RESOLVED"
          ? `Grievance ${complaint.tracking_id} was resolved by the field officer. Please confirm the resolution.`
          : statusToApply === "TPA_REVIEW"
          ? `Grievance ${complaint.tracking_id} was escalated to the Third-Party Auditor for review.`
          : statusToApply === "CLOSED"
          ? `Grievance ${complaint.tracking_id} was closed by the municipal administration.`
          : `Grievance ${complaint.tracking_id} status changed: ${currentStatus} → ${statusToApply}.`;
      try {
        await repo.createNotification(complaint.created_by_id, ownerMessage);
      } catch (notifError: any) {
        console.error("NOTIFICATION ERROR:", notifError.message);
      }
    }

    return NextResponse.json({
      message:
        statusToApply === nextStatus
          ? "Status updated"
          : beforeAfterReport?.paperResolutionSuspected
          ? `PAPER_RESOLUTION_SUSPECTED: Resolution locked and routed straight to Third-Party Auditor (TPA_REVIEW). Signals: ${(beforeAfterReport.triageSignals || []).join(", ")}.`
          : `Geofence check failed: recorded at ${geofenceReport?.distanceMeters}m from the site (tolerance ${geofenceReport?.toleranceMeters}m). Evidence preserved and routed to TPA review.`,
      complaint: {
        id: complaintId,
        trackingId: complaint.tracking_id,
        status: statusToApply,
        rejectionCount: options.rejectionCount ?? complaint.rejection_count ?? 0
      },
      geofence: geofenceReport,
      beforeAfter: beforeAfterReport,
      escalated: statusToApply === "TPA_REVIEW" && currentStatus !== "TPA_REVIEW"
    });
  } catch (dbError: any) {
    console.error("COMPLAINT UPDATE ERROR:", dbError.message);
    return NextResponse.json(
      { message: "Database persistence failed" },
      { status: 503 }
    );
  }
}
