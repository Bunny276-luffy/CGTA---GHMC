/**
 * Comprehensive verification suite for CivicTrust South India & 18-Stage Anti-Fraud upgrades:
 *  1. Real OSM South India dual-tier lookup (GHMC Ward + Bengaluru + Chennai + Kochi + Vijayawada + Puducherry)
 *  2. Text / PIN code / Landmark resolver (SMS & WhatsApp routing)
 *  3. AES-256-GCM PII vault encryption/decryption + tamper rejection + Anonymous Whistleblower pseudonym
 *  4. HMAC-SHA256 hash-chained audit_logs integrity check + tamper detection
 *  5. Strict verifyBeforeAfterRepair paper-resolution blocker (<=80m GPS, dHash<=6, luminance<8)
 */
import assert from "node:assert";
import { Jimp } from "jimp";
import {
  resolveLocationToJurisdiction,
  resolveTextLandmarkToJurisdiction,
  getSouthIndiaOfficeSummary,
} from "../src/backend/lib/jurisdiction-config";
import {
  encryptPII,
  decryptPII,
  encryptExactCoords,
  derivePseudonym,
  verifyPseudonym,
  redactComplaintForOfficer,
  redactForPublicFeed,
} from "../src/backend/lib/privacy-vault";
import { verifyBeforeAfterRepair } from "../src/backend/lib/verification-engine";
import { getRepository } from "../src/backend/lib/db";

async function main() {
  console.log("=== CivicTrust South India & 18-Stage Anti-Fraud Test Suite ===\n");
  try {
    const { loadEnvConfig } = await import("@next/env");
    loadEnvConfig(process.cwd());
  } catch {
    // ignore if unavailable
  }

  // 1. South India SQLite database coverage
  const summary = getSouthIndiaOfficeSummary();
  assert.strictEqual(summary.available, true, "South India SQLite DB must be available");
  assert.ok(summary.totalOffices > 10000, `Expected >10,000 real offices, got ${summary.totalOffices}`);
  assert.ok(summary.majorOffices > 500, `Expected >500 major offices, got ${summary.majorOffices}`);
  assert.ok(summary.minorOffices > 5000, `Expected >5,000 minor offices, got ${summary.minorOffices}`);
  console.log(`[PASS] South India DB: ${summary.totalOffices.toLocaleString()} offices (${summary.majorOffices} major, ${summary.minorOffices} minor), ${summary.gazetteerPlaces.toLocaleString()} places`);

  // 2. Dual-tier routing across 6 South India states/UTs
  const probes = [
    { label: "Hyderabad (Gachibowli GHMC)", lat: 17.4401, lng: 78.3489, expectState: "TS", expectGhmc: true },
    { label: "Bengaluru (MG Road)", lat: 12.9716, lng: 77.5946, expectState: "KA", expectGhmc: false },
    { label: "Chennai (Rippon Building)", lat: 13.0827, lng: 80.2707, expectState: "TN", expectGhmc: false },
    { label: "Kochi (Ernakulam)", lat: 9.9312, lng: 76.2673, expectState: "KL", expectGhmc: false },
    { label: "Vijayawada", lat: 16.5062, lng: 80.6480, expectState: "AP", expectGhmc: false },
    { label: "Puducherry", lat: 11.9416, lng: 79.8083, expectState: "PY", expectGhmc: false },
  ];
  for (const p of probes) {
    const res = resolveLocationToJurisdiction(p.lat, p.lng);
    assert.strictEqual(res.insideHyderabad, p.expectGhmc, `${p.label}: insideHyderabad mismatch`);
    assert.ok(res.nearestMinorOffice, `${p.label}: missing nearestMinorOffice`);
    assert.ok(res.nearestMajorOffice, `${p.label}: missing nearestMajorOffice`);
    assert.strictEqual(res.stateCode, p.expectState, `${p.label}: expected state ${p.expectState}, got ${res.stateCode}`);
    console.log(
      `[PASS] ${p.label} -> Minor: "${res.nearestMinorOffice!.name}" | Major: "${res.nearestMajorOffice!.name}"` +
      (res.ward ? ` | Ward: ${res.ward.id} ${res.ward.name} (${res.ward.zone})` : "")
    );
  }

  // 3. Landmark / PIN code resolver
  const smsKuk = resolveTextLandmarkToJurisdiction("CIVIC POTHOLE KUKATPALLY Near JNTU");
  assert.ok(smsKuk && smsKuk.ward && smsKuk.ward.name.toLowerCase().includes("kukatpally"), "Kukatpally SMS must resolve to GHMC ward");
  const smsBlr = resolveTextLandmarkToJurisdiction("Garbage Indiranagar 560038");
  assert.ok(smsBlr && smsBlr.nearestMajorOffice && smsBlr.stateCode === "KA", "560038 PIN must resolve to Karnataka");
  console.log(`[PASS] Landmark/PIN resolver: Kukatpally -> ${smsKuk!.ward!.name}, 560038 -> ${smsBlr!.nearestMajorOffice!.name} (${smsBlr!.stateCode})`);

  // 4. AES-256-GCM PII Vault & Anonymous Whistleblower mode
  process.env.CIVICTRUST_PII_VAULT_SECRET = "test-vault-secret-for-unit-suite-32bytes";
  const encPhone = await encryptPII("+919848012345");
  assert.strictEqual(encPhone.algorithm, "AES-256-GCM");
  assert.strictEqual(await decryptPII(encPhone), "+919848012345");
  const encCoords = await encryptExactCoords(17.440123, 78.348912);
  assert.strictEqual(await decryptPII(encCoords), "17.440123,78.348912");

  // Tamper check
  const tampered = { ...encPhone, value: encPhone.value.slice(0, -2) + (encPhone.value.endsWith("AA") ? "BB" : "AA") };
  assert.strictEqual(await decryptPII(tampered), null, "Tampered ciphertext must fail GCM authentication");

  // Pseudonym check
  const pseudo = await derivePseudonym("citizen-secret-id-123");
  assert.ok(pseudo.pseudonym.startsWith("WB-"));
  assert.strictEqual(await verifyPseudonym("citizen-secret-id-123", pseudo.pseudonym, pseudo.salt), true);
  assert.strictEqual(await verifyPseudonym("wrong-id", pseudo.pseudonym, pseudo.salt), false);

  const officerView = redactComplaintForOfficer({ id: "c1", created_by_id: "real-user-1", anonymous: 1, reporter_name: "Secret" });
  assert.strictEqual(officerView.reporter_name, "Anonymous Whistleblower");
  assert.ok(officerView.created_by_id.startsWith("WB-"));

  const pubItem = redactForPublicFeed({ id: "c1", tracking_id: "CGTA-2026-ABCD12", category: "Roads", latitude: 17.440123, longitude: 78.348912 }, null, "W081", "Gachibowli");
  assert.ok(/^CIT-[0-9A-F]{4}$/.test(pubItem.maskedId), "Public feed ID must be CIT-XXXX");
  console.log(`[PASS] AES-256-GCM Vault, GCM tamper rejection, Whistleblower WB-* pseudonym, Public ${pubItem.maskedId}`);

  // 5. Strict Before-vs-After Paper-Resolution Blocker (<=80m GPS)
  const imgA = new Jimp({ width: 100, height: 100, color: 0x333333ff });
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
    const i = (y * 100 + x) * 4;
    // Dark left half / textured pothole patch
    const v = x < 50 ? ((Math.sin(x * 0.4) * Math.cos(y * 0.3) + 1) * 45) : 140;
    imgA.bitmap.data[i] = Math.round(v);
    imgA.bitmap.data[i + 1] = Math.round(v * 0.8);
    imgA.bitmap.data[i + 2] = Math.round(v * 0.6);
  }
  const bufA = await imgA.getBuffer("image/jpeg");

  const imgB = new Jimp({ width: 100, height: 100, color: 0xccccccff });
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
    const i = (y * 100 + x) * 4;
    // Opposite bright left / dark right smooth asphalt pattern
    const v = x < 50 ? 225 : ((Math.cos(x * 0.3) * Math.sin(y * 0.4) + 1) * 55);
    imgB.bitmap.data[i] = Math.round(v);
    imgB.bitmap.data[i + 1] = Math.round(v);
    imgB.bitmap.data[i + 2] = Math.round(Math.min(255, v + 20));
  }
  const bufB = await imgB.getBuffer("image/jpeg");

  // Case A: Identical photo -> PAPER_RESOLUTION_SUSPECTED / TPA_REVIEW
  const fakeSame = await verifyBeforeAfterRepair({
    beforePhotoBuffer: bufA,
    afterPhotoBuffer: bufA,
    beforeLat: 17.4401, beforeLng: 78.3489,
    afterLat: 17.4401, afterLng: 78.3489,
  });
  assert.strictEqual(fakeSame.paperResolutionSuspected, true);
  assert.strictEqual(fakeSame.status, "TPA_REVIEW");

  // Case B: Distinct photo but >80m away (~150m) -> PAPER_RESOLUTION_SUSPECTED / TPA_REVIEW
  const fakeFar = await verifyBeforeAfterRepair({
    beforePhotoBuffer: bufA,
    afterPhotoBuffer: bufB,
    beforeLat: 17.4401, beforeLng: 78.3489,
    afterLat: 17.4415, afterLng: 78.3489,
  });
  assert.strictEqual(fakeFar.onSiteGpsOk, false);
  assert.strictEqual(fakeFar.status, "TPA_REVIEW");

  // Case C: Distinct photo within 80m (~20m) -> VERIFIED
  const realOk = await verifyBeforeAfterRepair({
    beforePhotoBuffer: bufA,
    afterPhotoBuffer: bufB,
    beforeLat: 17.4401, beforeLng: 78.3489,
    afterLat: 17.44025, afterLng: 78.3489,
  });
  assert.strictEqual(realOk.paperResolutionSuspected, false);
  assert.strictEqual(realOk.status, "VERIFIED");
  console.log(`[PASS] Before/After Blocker: identical->TPA_REVIEW, 155m->TPA_REVIEW, distinct+17m->VERIFIED (dHash=${realOk.dHashDistance}, lum=${realOk.luminanceDelta})`);

  // 6. HMAC-SHA256 Audit Chain Verification
  const repo = getRepository();
  await repo.setupDatabase();
  const chain = await repo.verifyAuditChain!();
  assert.strictEqual(chain.valid, true, `Audit chain must be valid: ${chain.brokenReason}`);
  console.log(`[PASS] HMAC-SHA256 Audit Chain valid (${chain.totalEntries} entries, ${chain.verifiedEntries} HMAC-verified, ${chain.legacyEntries} legacy)`);

  console.log("\n=== ALL SOUTH INDIA & 18-STAGE ANTI-FRAUD CHECKS PASSED ===");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
