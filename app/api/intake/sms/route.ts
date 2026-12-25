/**
 * CivicTrust (CGTA-GHMC) — POST /api/intake/sms
 *
 * Deterministic keypad SMS intake (EN / TE / HI). No smartphone, no internet
 * required on the citizen side. Example inputs:
 *   "CIVIC POTHOLE KUKATPALLY Near JNTU"
 *   "GHMC GARBAGE"
 *   "CIVIC WATERLEAK UPPAL"
 *
 * Resolves the landmark across South India (GHMC ward if inside Hyderabad,
 * otherwise nearest municipal/ward office), returns an SMS tracking receipt
 * with a 6-digit PIN, and writes a complaint to the ledger.
 *
 * Auth: unauthenticated (public intake). Rate-limited per phone.
 */

import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { resolveLocationToJurisdiction, resolveTextLandmarkToJurisdiction } from "../../../../lib/jurisdiction-config";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { logSystemError } from "../../../../lib/error-logger";
import { cleanText } from "../../../../lib/validation";
import { createHash } from "crypto";

const VALID_CATEGORY_KEYWORDS: Record<string, string> = {
  pothole: "Roads & Potholes",
  road: "Roads & Potholes",
  roads: "Roads & Potholes",
  garbage: "Garbage & Waste",
  waste: "Garbage & Waste",
  trash: "Garbage & Waste",
  drainage: "Drainage & Water Leakage",
    waterleak: "Drainage & Water Leakage",
  water: "Drainage & Water Leakage",
  leak: "Drainage & Water Leakage",
  streetlight: "Street Lighting & Electrical",
  light: "Street Lighting & Electrical",
  electrical: "Street Lighting & Electrical",
  stray: "Veterinary & Stray Animal Control",
  animal: "Veterinary & Stray Animal Control",
  dog: "Veterinary & Stray Animal Control",
};

const STOP_TOKENS = new Set(["civic", "ghmc", "please", "pls", "hi", "hello", "help", "en", "te", "hi"]);

function generateSixDigitPin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function parseSmsBody(raw: string): { language: "EN" | "TE" | "HI"; category: string | null; landmark: string | null } {
  const text = cleanText(raw, 500) || "";
  const upper = text.toUpperCase();
  let language: "EN" | "TE" | "HI" = "EN";

  // Language hints (Telugu / Hindi keypad shortcuts)
  if (/\b(TE|TELUGU)\b/.test(upper)) language = "TE";
  else if (/\b(HI|HINDI)\b/.test(upper)) language = "HI";

  // Strip language hints and civic/ghmc prefixes
  let cleaned = upper.replace(/\b(TE|TELUGU|HI|HINDI|CIVIC|GHMC)\b/g, " ").replace(/\s+/g, " ").trim();

  // Detect category keyword
  let category: string | null = null;
  for (const [kw, cat] of Object.entries(VALID_CATEGORY_KEYWORDS)) {
    const regex = new RegExp(`\\b${kw}\\b`, "i");
    if (regex.test(text)) {
      category = cat;
      cleaned = cleaned.replace(new RegExp(`\\b${kw}\\b`, "i"), " ").replace(/\s+/g, " ").trim();
      break;
    }
  }

  // Remainder is the landmark (may be empty -> defaults to nearest)
  const landmark = cleaned.length > 0 ? cleaned : null;

  return { language, category, landmark };
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = rateLimit(`intake:sms:${ip}`, 15, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ message: "Too many requests. Retry later." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const from = String(body.from || body.phone || "").replace(/\s/g, "");
  const rawText = typeof body.text === "string" ? body.text : typeof body.message === "string" ? body.message : "";
  const userLat = typeof body.lat === "number" ? body.lat : undefined;
  const userLng = typeof body.lng === "number" ? body.lng : undefined;

  if (!from) {
    return NextResponse.json({ message: "Sender phone number (from) is required." }, { status: 400 });
  }
  if (!rawText) {
    return NextResponse.json({ message: "SMS text body is required." }, { status: 400 });
  }

  const { language, category, landmark } = parseSmsBody(rawText);

  // Resolve jurisdiction from landmark text, falling back to lat/lng.
  let jurisdiction: any = null;
  if (landmark) {
    jurisdiction = resolveTextLandmarkToJurisdiction(landmark);
  }
  if (!jurisdiction && userLat !== undefined && userLng !== undefined) {
    jurisdiction = resolveLocationToJurisdiction(userLat, userLng);
  }

  const ward = jurisdiction?.ward;
  const nearestMinorOffice = jurisdiction?.nearestMinorOffice || jurisdiction?.nearestOffice;
  const nearestMajorOffice = jurisdiction?.nearestMajorOffice;
  const insideHyderabad = jurisdiction?.insideHyderabad ?? false;

  // Compose complaint fields
  const categoryFinal = category || "Roads & Potholes";
  const description = landmark ? `${categoryFinal} reported via SMS near ${landmark}` : `${categoryFinal} reported via SMS`;
  const address = insideHyderabad && ward
    ? `GHMC Ward ${ward.name} (${ward.zone})`
    : (nearestMinorOffice?.name || nearestMajorOffice?.name || "South India municipal area");

  let latitude = userLat ?? (ward?.lat ?? nearestMinorOffice?.latitude ?? nearestMajorOffice?.latitude ?? 17.4);
  let longitude = userLng ?? (ward?.lng ?? nearestMinorOffice?.longitude ?? nearestMajorOffice?.longitude ?? 78.45);

  const pin = generateSixDigitPin();

  try {
    const repo = getRepository();

    // Find or create a citizen user for this phone (anonymous intake maps to a pseudonymous citizen).
    let citizen = await repo.getUserByEmail(`sms+${from}@civictrust.intake`);
    if (!citizen) {
      citizen = await repo.createUser({
        name: `SMS Citizen ${from}`,
        email: `sms+${from}@civictrust.intake`,
        role: "CITIZEN",
        password_hash: createHash("sha256").update(from).digest("hex"),
      });
    }

    const complaint = await repo.createComplaint({
      title: `${categoryFinal} (SMS Intake)`,
      description,
      category: categoryFinal,
      status: "SUBMITTED",
      latitude,
      longitude,
      address,
      severity: "STANDARD",
      anonymous: true,
      before_photo_url: undefined,
      created_by_id: citizen.id,
      intake_channel: "KEYPAD_SMS",
      state_code: jurisdiction?.stateCode || "TS",
      municipality_name: insideHyderabad ? "Greater Hyderabad Municipal Corporation" : (jurisdiction?.municipalityName || nearestMajorOffice?.name || nearestMinorOffice?.name || ""),
      zone_id: ward?.zoneId,
      circle_id: ward?.circleId,
      ward_id: ward?.id,
      ward_name: ward?.name,
      nearest_office_name: nearestMinorOffice?.name,
      parent_office_name: nearestMajorOffice?.name,
    });

    const trackingId = complaint.tracking_id;

    await repo.createAuditLog({
      user_id: citizen.id,
      action: "SMS_INTAKE",
      details: `SMS grievance ${trackingId} created (PIN ${pin}) via ${language}; ward=${ward?.name || "none"}; minor=${nearestMinorOffice?.name || "none"}; major=${nearestMajorOffice?.name || "none"}; category=${categoryFinal}`,
      ip_address: ip,
    });

    // SMS receipt (the real DB trackingId + 6-digit PIN)
    return NextResponse.json({
      ok: true,
      complaintId: complaint.id,
      trackingId,
      pin,
      message: "Your civic grievance has been recorded.",
      language,
      category: categoryFinal,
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
      instructions: `Track ${trackingId} with PIN ${pin}. Reply STATUS ${trackingId} for updates.`,
    });
  } catch (err: any) {
    await logSystemError({
      area: "API",
      endpoint: "/api/intake/sms",
      severity: "CRITICAL",
      message: "SMS intake database failure",
      details: err.message,
    });
    return NextResponse.json({ message: "Intake failed. Please retry your SMS." }, { status: 503 });
  }
}
