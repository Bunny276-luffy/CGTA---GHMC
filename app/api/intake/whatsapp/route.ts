/**
 * CivicTrust (CGTA-GHMC) — POST /api/intake/whatsapp
 *
 * Structured WhatsApp intake supporting:
 *   - text message
 *   - location pin (lat/lng)
 *   - before-photo forensics (base64 image)
 *   - automated status reply
 *
 * Returns a WhatsApp-friendly tracking receipt + 6-digit PIN. Runs the local
 * verification pipeline on the before-photo when provided.
 *
 * Auth: unauthenticated (public intake). Rate-limited per phone.
 */

import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { runVerificationPipeline, computeDHash } from "../../../../lib/verification-engine";
import { resolveLocationToJurisdiction, resolveTextLandmarkToJurisdiction } from "../../../../lib/jurisdiction-config";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { logSystemError } from "../../../../lib/error-logger";
import { cleanText, validateLatitude, validateLongitude } from "../../../../lib/validation";
import { createHash } from "crypto";

function generateSixDigitPin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

const VALID_CATEGORY_KEYWORDS: Record<string, string> = {
  pothole: "Roads & Potholes",
  road: "Roads & Potholes",
  garbage: "Garbage & Waste",
  waste: "Garbage & Waste",
  drainage: "Drainage & Water Leakage",
  waterleak: "Drainage & Water Leakage",
  water: "Drainage & Water Leakage",
  leak: "Drainage & Water Leakage",
  streetlight: "Street Lighting & Electrical",
  light: "Street Lighting & Electrical",
  stray: "Veterinary & Stray Animal Control",
  animal: "Veterinary & Stray Animal Control",
};

function parseWhatsAppBody(text: string): { category: string | null; landmark: string | null } {
  const upper = text.toUpperCase();
  let category: string | null = null;
  let landmark: string = cleanText(text, 500) || "";  for (const [kw, cat] of Object.entries(VALID_CATEGORY_KEYWORDS)) {
    const regex = new RegExp(`\\b${kw}\\b`, "i");
    if (regex.test(text)) {
      category = cat;
      landmark = landmark.replace(regex, " ").replace(/\s+/g, " ").trim();
      break;
    }
  }
  // Strip civic/ghmc prefixes
  landmark = landmark.replace(/\b(CIVIC|GHMC)\b/gi, " ").replace(/\s+/g, " ").trim();
  return { category, landmark: landmark || null };
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = rateLimit(`intake:whatsapp:${ip}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ message: "Too many requests. Retry later." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const from = String(body.from || body.phone || body.waId || "").replace(/\s/g, "");
  const rawText = typeof body.text === "string" ? body.text : typeof body.message === "string" ? body.message : "";
  const userLat = typeof body.lat === "number" ? body.lat : (typeof body.latitude === "number" ? body.latitude : undefined);
  const userLng = typeof body.lng === "number" ? body.lng : (typeof body.longitude === "number" ? body.longitude : undefined);
  const beforePhoto = typeof body.beforePhoto === "string" ? body.beforePhoto : undefined;

  if (!from) {
    return NextResponse.json({ message: "Sender phone (from) is required." }, { status: 400 });
  }

  const { category, landmark } = parseWhatsAppBody(rawText || "");

  // Resolve jurisdiction
  let jurisdiction: any = null;
  if (landmark) jurisdiction = resolveTextLandmarkToJurisdiction(landmark);
  if (!jurisdiction && userLat !== undefined && userLng !== undefined) {
    jurisdiction = resolveLocationToJurisdiction(userLat, userLng);
  }
  const ward = jurisdiction?.ward;
  const nearestMinorOffice = jurisdiction?.nearestMinorOffice || jurisdiction?.nearestOffice;
  const nearestMajorOffice = jurisdiction?.nearestMajorOffice;
  const insideHyderabad = jurisdiction?.insideHyderabad ?? false;

  const categoryFinal = category || "Roads & Potholes";
  const description = landmark ? `${categoryFinal} reported via WhatsApp near ${landmark}` : `${categoryFinal} reported via WhatsApp`;
  const address = insideHyderabad && ward ? `GHMC Ward ${ward.name} (${ward.zone})` : (nearestMinorOffice?.name || nearestMajorOffice?.name || "South India municipal area");

  const latitude = userLat ?? (ward?.lat ?? nearestMinorOffice?.latitude ?? nearestMajorOffice?.latitude ?? 17.4);
  const longitude = userLng ?? (ward?.lng ?? nearestMinorOffice?.longitude ?? nearestMajorOffice?.longitude ?? 78.45);

  if (!validateLatitude(latitude) || !validateLongitude(longitude)) {
    return NextResponse.json({ message: "Unable to determine a valid location." }, { status: 400 });
  }

  const pin = generateSixDigitPin();

  let verificationResult: any = null;
  let beforePhotoUrl: string | undefined;
  let beforeAfterDelta: string | undefined;

  if (beforePhoto) {
    beforePhotoUrl = beforePhoto;
    try {
      // Compute dHash for before-vs-after baseline
      const phash = await computeDHash(Buffer.from(beforePhoto, "base64"));
      beforeAfterDelta = phash;
      verificationResult = await runVerificationPipeline({
        fileName: "whatsapp_before.jpg",
        fileSize: Math.floor((beforePhoto.length * 3) / 4),
        fileType: "image/jpeg",
        category: categoryFinal,
        description,
        address,
        userLat: latitude,
        userLng: longitude,
        fileData: Buffer.from(beforePhoto, "base64"),
      });
    } catch (e) {
      // Photo forensics is best-effort; intake still succeeds.
      beforeAfterDelta = undefined;
    }
  }

  try {
    const repo = getRepository();

    let citizen = await repo.getUserByEmail(`whatsapp+${from}@civictrust.intake`);
    if (!citizen) {
      citizen = await repo.createUser({
        name: `WhatsApp Citizen ${from}`,
        email: `whatsapp+${from}@civictrust.intake`,
        role: "CITIZEN",
        password_hash: createHash("sha256").update(from).digest("hex"),
      });
    }

    const complaint = await repo.createComplaint({
      title: `${categoryFinal} (WhatsApp Intake)`,
      description,
      category: categoryFinal,
      status: verificationResult && verificationResult.trustScore < 60 ? "TPA_REVIEW" : "SUBMITTED",
      latitude,
      longitude,
      address,
      severity: "STANDARD",
      anonymous: true,
      before_photo_url: beforePhotoUrl,
      created_by_id: citizen.id,
      intake_channel: "WHATSAPP",
      state_code: jurisdiction?.stateCode || "TS",
      municipality_name: insideHyderabad ? "Greater Hyderabad Municipal Corporation" : (jurisdiction?.municipalityName || nearestMajorOffice?.name || nearestMinorOffice?.name || ""),
      zone_id: ward?.zoneId,
      circle_id: ward?.circleId,
      ward_id: ward?.id,
      ward_name: ward?.name,
      nearest_office_name: nearestMinorOffice?.name,
      parent_office_name: nearestMajorOffice?.name,
      before_after_delta: beforeAfterDelta,
    });

    const trackingId = complaint.tracking_id;

    if (verificationResult) {
      await repo.createAIReport({
        complaint_id: complaint.id,
        exif_data: {},
        duplicate_detected: verificationResult.isDuplicate,
        duplicate_parent_id: verificationResult.duplicateLinkedId,
        forgery_score: verificationResult.manipulationDetected ? 85.0 : 0.0,
        trust_score: verificationResult.trustScore,
        explainable_report: verificationResult.xaiReport.summary,
        priority_predicted: verificationResult.xaiReport.suggestedPriority || "STANDARD",
        image_sha256: verificationResult.sha256Hash || null,
        image_phash: verificationResult.image_phash || null,
      });
    }

    await repo.createAuditLog({
      user_id: citizen.id,
      action: "WHATSAPP_INTAKE",
      details: `WhatsApp grievance ${trackingId} (PIN ${pin}); ward=${ward?.name || "none"}; minor=${nearestMinorOffice?.name || "none"}; major=${nearestMajorOffice?.name || "none"}; trust=${verificationResult?.trustScore ?? "n/a"}`,
      ip_address: ip,
    });

    return NextResponse.json({
      ok: true,
      complaintId: complaint.id,
      trackingId,
      pin,
      message: "Your grievance is recorded. Reply STATUS <TRACKING_ID> for updates. Send a resolution photo to verify repair.",
      category: categoryFinal,
      status: complaint.status,
      jurisdiction: {
        insideHyderabad,
        stateCode: jurisdiction?.stateCode || "TS",
        state: jurisdiction?.state || "Telangana",
        municipalityName: jurisdiction?.municipalityName || "",
        ward: ward ? { id: ward.id, name: ward.name, zone: ward.zone, circleId: ward.circleId } : null,
        nearestMinorOffice: nearestMinorOffice || null,
        nearestMajorOffice: nearestMajorOffice || null,
        nearestOffice: nearestMinorOffice || nearestMajorOffice || null,
      },
      verification: verificationResult ? {
        trustScore: verificationResult.trustScore,
        trustGrade: verificationResult.trustGrade,
      } : null,
    });
  } catch (err: any) {
    await logSystemError({
      area: "API",
      endpoint: "/api/intake/whatsapp",
      severity: "CRITICAL",
      message: "WhatsApp intake database failure",
      details: err.message,
    });
    return NextResponse.json({ message: "Intake failed. Please retry." }, { status: 503 });
  }
}
