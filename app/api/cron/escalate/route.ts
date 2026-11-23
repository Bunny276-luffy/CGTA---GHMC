import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { runEscalationEvaluation } from "../../../../lib/escalation";
import { logSystemError } from "../../../../lib/error-logger";

/**
 * GET/POST /api/cron/escalate
 *
 * Secure scheduled endpoint for triggering deterministic SLA evaluation.
 * Designed for Render Cron Jobs, GitHub Actions, or external monitoring agents.
 *
 * Security Requirements:
 * - Requires Authorization: Bearer <CRON_SECRET> header.
 * - Fails closed: If CRON_SECRET is not configured or token is invalid, returns 401 Unauthorized.
 * - Uses timing-safe string comparison to prevent timing attacks.
 */
export async function GET(req: Request) {
  return handleCronEscalation(req);
}

export async function POST(req: Request) {
  return handleCronEscalation(req);
}

async function handleCronEscalation(req: Request) {
  const configuredSecret = process.env.CRON_SECRET;

  if (!configuredSecret || typeof configuredSecret !== "string" || configuredSecret.trim().length === 0) {
    await logSystemError({
      area: "SYSTEM",
      endpoint: "/api/cron/escalate",
      severity: "WARNING",
      message: "Scheduled SLA escalation rejected: CRON_SECRET is not configured in environment.",
    });
    return NextResponse.json(
      { message: "Unauthorized: cron service is not configured on this server." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedSecret = match ? match[1].trim() : "";

  const configuredHash = createHash("sha256").update(configuredSecret).digest();
  const providedHash = createHash("sha256").update(providedSecret).digest();

  const isAuthorized = timingSafeEqual(configuredHash, providedHash);

  if (!isAuthorized) {
    return NextResponse.json(
      { message: "Unauthorized: invalid cron authorization token." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const outcome = await runEscalationEvaluation();
    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      checked: outcome.checked,
      escalated: outcome.escalated,
      details: outcome.details,
    }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (err: any) {
    await logSystemError({
      area: "SYSTEM",
      endpoint: "/api/cron/escalate",
      severity: "ERROR",
      message: `Scheduled SLA escalation execution failed: ${err.message}`,
    });
    return NextResponse.json(
      { success: false, message: "Escalation evaluation failed.", error: err.message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
