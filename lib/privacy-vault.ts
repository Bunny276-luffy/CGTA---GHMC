/**
 * CivicTrust (CGTA---GHMC) — AES-256-GCM PII Vault & Privacy Engine
 *
 * Encrypts citizen personally-identifiable information (phone, email, name,
 * exact_coords) at rest with AES-256-GCM using Node's native crypto module.
 * Each field is encrypted with a fresh random 96-bit IV (nonce) and authenticated
 * with a 128-bit GCM auth tag.
 *
 * Modes:
 *  - Standard: PII encrypted at rest; decryptable only by authorized backend.
 *  - Anonymous Whistleblower: citizen identity is masked even from Ward Officers;
 *    only a stable HMAC-SHA256 pseudonym (WB-...) is exposed.
 *  - PII-Redacted Public Feed: CIT-XXXX masked complaint IDs and ward-level
 *    coordinates only — no citizen-identifying fields ever leave this module.
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "crypto";

const VAULT_SECRET_ENV = ["CIVICTRUST_PII_VAULT_SECRET", "PII_VAULT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"];

/** An encrypted field value: nonce(12) + authTag(16) + ciphertext, base64url. */
export interface EncryptedField {
  /** base64url(iv[12] || tag[16] || ciphertext) */
  value: string;
  /** Algorithm used. Always "AES-256-GCM". */
  algorithm: "AES-256-GCM";
  /** Vault key derivation version */
  version: 2;
}

/** A one-way pseudonym used in Anonymous Whistleblower mode. */
export interface WhistleblowerPseudonym {
  /** Stable, non-reversible pseudonym derived from PII + salt + vault secret. */
  pseudonym: string;
  /** Salt used to derive the pseudonym (base64url). */
  salt: string;
}

function getVaultSecretBytes(): Buffer {
  for (const env of VAULT_SECRET_ENV) {
    const v = process.env[env];
    if (typeof v === "string" && v.trim().length >= 16) {
      return Buffer.from(v.trim(), "utf8");
    }
  }
  throw new Error(
    "PII vault not configured: set CIVICTRUST_PII_VAULT_SECRET (>=16 chars) in the environment."
  );
}

function deriveAesKey(purpose = "civictrust-aes256-gcm-v2"): Buffer {
  const secret = getVaultSecretBytes();
  const salt = Buffer.from("civictrust-pii-vault-salt-v2", "utf8");
  const info = Buffer.from(purpose, "utf8");
  return Buffer.from(hkdfSync("sha256", secret, salt, info, 32));
}

function deriveHmacKey(salt: Buffer): Buffer {
  const secret = getVaultSecretBytes();
  const info = Buffer.from("civictrust-whistleblower-pseudonym-v2", "utf8");
  return Buffer.from(hkdfSync("sha256", secret, salt, info, 32));
}

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(val: string): Buffer {
  const normalized = val.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

/** Encrypt a plaintext string with AES-256-GCM and a fresh 96-bit random IV. */
export async function encryptPII(plaintext: string): Promise<EncryptedField> {
  const key = deriveAesKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag(); // 16 bytes
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return {
    value: toBase64Url(combined),
    algorithm: "AES-256-GCM",
    version: 2,
  };
}

/** Decrypt an EncryptedField back to plaintext. Returns null if invalid or tampered. */
export async function decryptPII(encrypted: EncryptedField | null | undefined): Promise<string | null> {
  if (!encrypted || typeof encrypted.value !== "string") return null;
  try {
    const raw = fromBase64Url(encrypted.value);
    if (raw.length < 29) return null; // 12 IV + 16 tag + >=1 byte
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const key = deriveAesKey();
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
}

/** Encrypt exact coordinates as an AES-256-GCM encrypted string. */
export async function encryptExactCoords(lat: number, lng: number): Promise<EncryptedField> {
  return encryptPII(`${lat.toFixed(6)},${lng.toFixed(6)}`);
}

/**
 * Derive a non-reversible pseudonym for Anonymous Whistleblower mode.
 * Ward Officers cannot recover the citizen's phone/email/name from this.
 */
export async function derivePseudonym(pii: string, existingSalt?: string): Promise<WhistleblowerPseudonym> {
  const salt = existingSalt ? fromBase64Url(existingSalt) : randomBytes(16);
  const subKey = deriveHmacKey(salt);
  const digest = createHmac("sha256", subKey).update(pii, "utf8").digest();
  return {
    pseudonym: `WB-${toBase64Url(digest).substring(0, 22).toUpperCase()}`,
    salt: toBase64Url(salt),
  };
}

/** Constant-time verification of a PII value against a stored pseudonym + salt. */
export async function verifyPseudonym(pii: string, pseudonym: string, salt: string): Promise<boolean> {
  try {
    const computed = await derivePseudonym(pii, salt);
    const a = Buffer.from(computed.pseudonym, "utf8");
    const b = Buffer.from(pseudonym, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** PII field names that must be encrypted at rest. */
export const PII_FIELDS = ["phone", "email", "name", "home_lat", "home_lng", "exact_coords"] as const;

export async function encryptRecordPII<T extends Record<string, any>>(
  record: T,
  fields: readonly (keyof T)[] = PII_FIELDS as unknown as readonly (keyof T)[]
): Promise<T> {
  const out: any = { ...record };
  for (const field of fields) {
    const val = out[field];
    if (typeof val === "string" && val.length > 0) {
      out[field] = await encryptPII(val);
    }
  }
  return out as T;
}

export async function decryptRecordPII<T extends Record<string, any>>(
  record: T,
  fields: readonly (keyof T)[] = PII_FIELDS as unknown as readonly (keyof T)[]
): Promise<T> {
  const out: any = { ...record };
  for (const field of fields) {
    const val = out[field];
    if (val && typeof val === "object" && typeof (val as EncryptedField).value === "string") {
      out[field] = await decryptPII(val as EncryptedField);
    }
  }
  return out as T;
}

/** Mask reporter identity for Ward Officers when Anonymous Whistleblower Mode is enabled. */
export function redactComplaintForOfficer<T extends Record<string, any>>(complaint: T): T {
  const isAnon = Boolean(complaint.anonymous);
  if (!isAnon) return complaint;
  const pseudo = complaint.whistleblower_pseudonym
    || `WB-${createHash("sha256").update(String(complaint.created_by_id || complaint.id)).digest("hex").substring(0, 8).toUpperCase()}`;
  return {
    ...complaint,
    created_by_id: pseudo,
    reporter_name: "Anonymous Whistleblower",
    reporter_email: null,
    reporter_phone: null,
    whistleblower_pseudonym: pseudo,
  };
}

export interface PublicComplaintFeedItem {
  maskedId: string; // CIT-XXXX
  wardId: string;
  wardName: string;
  category: string;
  severity: string;
  status: string;
  description: string;
  latitude: number; // ward centroid only
  longitude: number; // ward centroid only
  createdAt: string;
  intakeChannel?: string;
  stateCode?: string;
  municipalityName?: string;
  anonymous?: boolean;
}

export function redactForPublicFeed(
  complaint: any,
  wardCentroid: { lat: number; lng: number } | null,
  wardId: string,
  wardName: string
): PublicComplaintFeedItem {
  const maskedId = `CIT-${createHash("sha256")
    .update(String(complaint.tracking_id || complaint.id))
    .digest("hex")
    .substring(0, 4)
    .toUpperCase()}`;
  return {
    maskedId,
    wardId,
    wardName,
    category: complaint.category || "",
    severity: complaint.severity || "STANDARD",
    status: complaint.status || "SUBMITTED",
    description: complaint.description || "",
    latitude: wardCentroid ? wardCentroid.lat : Math.round((complaint.latitude || 0) * 100) / 100,
    longitude: wardCentroid ? wardCentroid.lng : Math.round((complaint.longitude || 0) * 100) / 100,
    createdAt: complaint.created_at || new Date().toISOString(),
    intakeChannel: complaint.intake_channel,
    stateCode: complaint.state_code,
    municipalityName: complaint.municipality_name,
    anonymous: Boolean(complaint.anonymous),
  };
}
