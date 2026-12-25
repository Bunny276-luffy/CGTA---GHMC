import { NextResponse } from "next/server";
import {
  resolveLocationToJurisdiction,
  resolveTextLandmarkToJurisdiction,
  searchSouthIndiaJurisdictions,
  getSouthIndiaOfficeSummary,
} from "../../../../lib/jurisdiction-config";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { tooManyRequests } from "../../../../lib/api-auth";

/**
 * GET /api/public/jurisdictions
 *   ?summary=1               -> South India ingested office counts
 *   ?lat=17.44&lng=78.35     -> Dual-tier nearest Minor + Major office lookup
 *   ?resolve=500032          -> Resolve landmark / ward / pincode
 *   ?q=kukatpally&state=TS   -> Autocomplete search across wards, offices, places
 */
export async function GET(req: Request) {
  const limit = rateLimit(`jurisdictions:${getClientIp(req)}`, 60, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  const { searchParams } = new URL(req.url);
  if (searchParams.get("summary") === "1") {
    return NextResponse.json(getSouthIndiaOfficeSummary());
  }

  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  if (latParam !== null && lngParam !== null) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return NextResponse.json({ message: "Invalid coordinates." }, { status: 400 });
    }
    return NextResponse.json(resolveLocationToJurisdiction(lat, lng));
  }

  const resolveText = searchParams.get("resolve");
  if (resolveText) {
    const res = resolveTextLandmarkToJurisdiction(resolveText);
    if (!res) {
      return NextResponse.json({ matched: false, message: "No matching jurisdiction found." }, { status: 404 });
    }
    return NextResponse.json({ matched: true, ...res });
  }

  const q = searchParams.get("q") || "";
  const state = searchParams.get("state") || undefined;
  const max = Number(searchParams.get("limit") || 15);
  return NextResponse.json(searchSouthIndiaJurisdictions(q, state, Number.isFinite(max) ? max : 15));
}
