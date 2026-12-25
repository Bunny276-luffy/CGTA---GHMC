import { NextResponse } from "next/server";
import { getRepository } from "../../../../lib/db";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { tooManyRequests } from "../../../../lib/api-auth";

export async function GET(req: Request) {
  const limit = rateLimit(`public-wards:${getClientIp(req)}`, 30, 60 * 1000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  try {
    const repo = getRepository();
    const all = await repo.getAllComplaints();
    const masked = all.map((c) => ({
      id: `CIT-${String(c.id).slice(0, 4).toUpperCase()}`,
      title: c.title,
      category: c.category,
      status: c.status,
      ward_name: c.ward_name || null,
      zone_id: c.zone_id || null,
      created_at: c.created_at,
    }));

    const wards = Array.from({ length: 150 }, (_, i) => ({
      ward_id: `W${i + 1}`,
      ward_name: `Ward ${i + 1}`,
      zone_id: `Z${Math.floor(i / 30) + 1}`,
    }));

    return NextResponse.json({
      region: "South India",
      authority: "GHMC",
      totalWards: 150,
      zones: 5,
      wards,
      complaints: masked,
      generatedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    return NextResponse.json({ message: e?.message || "Error" }, { status: 500 });
  }
}
