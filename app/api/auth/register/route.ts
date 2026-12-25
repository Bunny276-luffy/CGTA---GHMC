import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getRepository } from "../../../../lib/db";
import { hashPassword } from "../../../../lib/crypto";
import { buildSessionCookieHeaders, signSession, SessionUser } from "../../../../lib/session";
import { rateLimit, getClientIp } from "../../../../lib/rate-limit";
import { isEmail, validatePasswordPolicy, cleanText } from "../../../../lib/validation";
import { verifyCaptchaToken } from "../../../../lib/captcha";
import { logSystemError } from "../../../../lib/error-logger";

const ALLOWED_SELF_REGISTER_ROLES = new Set([
  "CITIZEN",
  "OFFICER",
  "DEPT_HEAD",
  "THIRD_PARTY_AUDITOR",
]);

function generateStaffId(role: string): string {
  const prefix =
    role === "OFFICER"
      ? "OFF"
      : role === "DEPT_HEAD"
      ? "DEP"
      : role === "THIRD_PARTY_AUDITOR"
      ? "AUD"
      : "STF";
  return `STF-${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[^\d+]/g, "").trim();
  if (!digits) return null;
  if (/^\+91\d{10}$/.test(digits)) return digits;
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  if (/^91\d{10}$/.test(digits)) return `+${digits}`;
  return null;
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const body = await req.json().catch(() => ({}) as any);
    const { email: rawEmail, password, name: rawName, captchaToken } = body;
    const requestedRole =
      typeof body.role === "string" ? body.role.trim().toUpperCase() : "CITIZEN";

    // ADMIN self-registration is strictly forbidden
    if (!ALLOWED_SELF_REGISTER_ROLES.has(requestedRole)) {
      return NextResponse.json(
        {
          message:
            "Forbidden: self-registration supports Citizen, Ward Officer, Department Head, and Third-Party Auditor accounts only. Admin accounts must be provisioned.",
        },
        { status: 403 }
      );
    }

    const role = requestedRole;
    const isStaff = role !== "CITIZEN";

    const limit = rateLimit(`register:ip:${ip}`, 20, 60 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { message: `Too many registration attempts. Please retry in ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const captchaResult = await verifyCaptchaToken(captchaToken, ip);
    if (!captchaResult.ok) {
      await logSystemError({
        area: "AUTH",
        endpoint: "/api/auth/register",
        severity: "WARNING",
        message: `CAPTCHA check failed during registration from IP ${ip}: ${captchaResult.message}`,
      });
      return NextResponse.json(
        { message: captchaResult.message || "CAPTCHA verification failed." },
        { status: captchaResult.status || 400 }
      );
    }

    const name = cleanText(rawName, 100);
    if (!name) {
      return NextResponse.json({ message: "A valid full name is required." }, { status: 400 });
    }
    if (!isEmail(rawEmail)) {
      return NextResponse.json({ message: "A valid email address is required." }, { status: 400 });
    }
    if (!validatePasswordPolicy(password)) {
      return NextResponse.json(
        { message: "Password must be at least 8 characters and contain letters and numbers." },
        { status: 400 }
      );
    }

    const phone = normalizePhone(body.phone);
    if (body.phone && String(body.phone).trim().length > 0 && !phone) {
      return NextResponse.json(
        { message: "Enter a valid 10-digit Indian mobile number (e.g. +919848012345)." },
        { status: 400 }
      );
    }

    const municipalityCode = cleanText(body.municipalityCode || "", 40) || null;
    const wardId = cleanText(body.wardId || "", 40) || null;
    const wardName = cleanText(body.wardName || "", 120) || null;
    const officeId = cleanText(body.officeId || "", 60) || null;
    const officeName = cleanText(body.officeName || "", 180) || null;
    const defaultAnonymous = !isStaff && Boolean(body.defaultAnonymous);

    if (isStaff && !officeName && !wardName) {
      return NextResponse.json(
        {
          message:
            "Staff accounts must select an assigned South India Municipal Office or GHMC Ward from the directory.",
        },
        { status: 400 }
      );
    }

    const email = rawEmail.toLowerCase();
    const staffId = isStaff ? generateStaffId(role) : null;

    let user: SessionUser;
    try {
      const repo = getRepository();
      await repo.setupDatabase();

      const existingUser = await repo.getUserByEmail(email);
      if (existingUser) {
        return NextResponse.json(
          { message: "An account with this email already exists." },
          { status: 409 }
        );
      }

      const createdUser = await repo.createUser({
        name,
        email,
        role,
        password_hash: hashPassword(password),
        phone,
        staff_id: staffId,
        municipality_code: municipalityCode,
        ward_id: wardId,
        ward_name: wardName,
        office_id: officeId,
        office_name: officeName,
        default_anonymous: defaultAnonymous ? 1 : 0,
      });

      user = {
        id: createdUser.id,
        email: createdUser.email,
        name: createdUser.name,
        role: createdUser.role,
        phone: createdUser.phone ?? null,
        staffId: createdUser.staff_id ?? null,
        municipalityCode: createdUser.municipality_code ?? null,
        wardId: createdUser.ward_id ?? null,
        wardName: createdUser.ward_name ?? null,
        officeId: createdUser.office_id ?? null,
        officeName: createdUser.office_name ?? null,
        defaultAnonymous: Boolean(createdUser.default_anonymous),
      };

      await repo.createAuditLog({
        user_id: user.id,
        action: isStaff ? "REGISTER_STAFF" : "REGISTER_USER",
        details: isStaff
          ? `${role} ${name} registered (Staff ID: ${staffId}, Scope: ${wardName || officeName})`
          : `Citizen ${name} registered (Default Ward/Area: ${wardName || officeName || "South India"})`,
        ip_address: ip,
      });
    } catch (dbError: any) {
      await logSystemError({
        area: "DATABASE",
        endpoint: "/api/auth/register",
        severity: "CRITICAL",
        message: `Database failure during registration for ${email}`,
        details: dbError.message,
      });
      return NextResponse.json(
        { message: "Service temporarily unavailable. Please try again." },
        { status: 503 }
      );
    }

    const token = await signSession(user);

    const res = NextResponse.json(
      {
        message: isStaff
          ? `Staff account created. Assigned ID: ${staffId}`
          : "Citizen account created successfully.",
        user,
        token,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
    for (const cookie of buildSessionCookieHeaders(token, req)) {
      res.headers.append("Set-Cookie", cookie);
    }
    return res;
  } catch (error: any) {
    await logSystemError({
      area: "SYSTEM",
      endpoint: "/api/auth/register",
      severity: "ERROR",
      message: `Unhandled exception during registration: ${error.message}`,
    });
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
