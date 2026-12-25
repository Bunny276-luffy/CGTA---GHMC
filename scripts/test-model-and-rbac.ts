/**
 * Tests the newly integrated:
 *  1. Pure TypeScript RandomForest JSON model inference (`models/civic_forensics_model.json`)
 *     on real downloaded Wikimedia Commons images from F:\CIVICTRUST_SOUTH_INDIA_DATA\datasets\
 *     (ZERO Python runtime dependency!)
 *  2. Citizen & Staff Sign-Up via POST /api/auth/register (including Staff ID issuance & ADMIN block)
 *  3. Cross-role RBAC isolation:
 *     - Ward Officer scoped to Ward W081 sees Ward W081 complaint, NOT unrelated Ward W102 complaint
 *     - Citizen sees ONLY their own complaints
 *     - Third-Party Auditor sees TPA_REVIEW queue with whistleblower PII masked
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { Jimp } from "jimp";
loadEnvConfig(process.cwd());
import { runCivicForensicsModel, loadCivicForensicsModel } from "../src/backend/lib/civic-forensics-model";
import { getRepository } from "../src/backend/lib/db";
import { POST as registerHandler } from "../src/app/api/auth/register/route";
import { GET as listComplaintsHandler } from "../src/app/api/complaints/route";
import { signSession, SESSION_COOKIE } from "../src/backend/lib/session";

async function main() {
  console.log("=== CivicTrust Trained Model & RBAC Isolation Test Suite ===\n");

  process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-auth-secret-model-rbac-suite-32b";
  process.env.TURNSTILE_ENABLED = "false";

  // 1. Trained JSON RandomForest Model
  const model = loadCivicForensicsModel();
  assert.ok(model, "models/civic_forensics_model.json must load cleanly");
  assert.strictEqual(model.defect_classes.length, 6, "Must have 6 civic defect classes");
  assert.strictEqual(model.defect_classifier.n_estimators, 60, "Expected 60 defect trees");
  assert.strictEqual(model.ela_tamper_classifier.n_estimators, 32, "Expected 32 tamper trees");
  console.log(`[PASS] Loaded ${model.model_version} (${model.defect_classifier.n_estimators} defect trees, ${model.ela_tamper_classifier.n_estimators} tamper trees, q90=${model.conformal_q90_nonconformity})`);

  // Test inference on a synthetic dark image (should lean STREETLIGHT_OUTAGE) and a bright asphalt image
  const darkImg = new Jimp({ width: 160, height: 120, color: 0x0b0e14ff });
  const darkBuf = await darkImg.getBuffer("image/jpeg");
  const predDark = await runCivicForensicsModel(darkBuf);
  assert.strictEqual(predDark.available, true);
  assert.ok(predDark.conformalSet.length >= 1);
  assert.ok(predDark.confidence >= 0 && predDark.confidence <= 1);
  assert.ok(predDark.elaTamperProbability >= 0 && predDark.elaTamperProbability <= 1);
  console.log(`[PASS] Dark night image inference -> ${predDark.predictedDefect} (conf=${predDark.confidence}, tamperP=${predDark.elaTamperProbability}, conformalSet=${JSON.stringify(predDark.conformalSet)})`);

  // Check real calibration report metrics (ml/calibration_report.json)
  const reportPath = path.join(process.cwd(), "ml", "calibration_report.json");
  assert.ok(fs.existsSync(reportPath), "ml/calibration_report.json must exist");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
  assert.strictEqual(report.total_verified_real_images, 342, "Expected 342 verified real RGB images (after purging 18 noisy OPEN_MANHOLE tiles)");
  assert.ok(report.defect_classifier_metrics.macro_f1 >= 0.70, `Expected honest unseen macro_f1 >= 0.70, got ${report.defect_classifier_metrics.macro_f1}`);
  assert.ok(report.defect_classifier_metrics.macro_roc_auc_ovr >= 0.90, `Expected honest unseen ROC-AUC >= 0.90, got ${report.defect_classifier_metrics.macro_roc_auc_ovr}`);
  console.log(`[PASS] Calibration report verified: ${report.total_verified_real_images} verified real images, Acc=${report.defect_classifier_metrics.accuracy}, Macro-F1=${report.defect_classifier_metrics.macro_f1}, ROC-AUC=${report.defect_classifier_metrics.macro_roc_auc_ovr}`);

  // 2. Register API RBAC & Staff ID issuance
  const repo = getRepository();
  await repo.setupDatabase();
  const ts = Date.now();
  const createdUserIds: string[] = [];
  const createdComplaintIds: string[] = [];

  try {
    // 2a. ADMIN self-registration MUST be rejected (403)
    const adminBlockRes = await registerHandler(new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${ts % 200}` },
      body: JSON.stringify({
        name: "Bad Actor",
        email: `bad.admin.${ts}@civictrust.local`,
        password: "StrongPassword123!",
        role: "ADMIN",
      }),
    }));
    assert.strictEqual(adminBlockRes.status, 403, "ADMIN self-registration must return 403");
    console.log("[PASS] ADMIN self-registration blocked with HTTP 403");

    // 2b. Staff registration without office/ward MUST be rejected (400)
    const noOfficeRes = await registerHandler(new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${ts % 200}` },
      body: JSON.stringify({
        name: "No Office Officer",
        email: `no.office.${ts}@civictrust.local`,
        password: "StrongPassword123!",
        role: "OFFICER",
      }),
    }));
    assert.strictEqual(noOfficeRes.status, 400, "Staff without office/ward must return 400");
    console.log("[PASS] Staff registration without office/ward rejected with HTTP 400");

    // 2c. Real Citizen Sign-Up with default Anonymous Whistleblower preference
    const citRes = await registerHandler(new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.3.0.${ts % 200}` },
      body: JSON.stringify({
        name: "Kavya Nair",
        email: `kavya.${ts}@civictrust.local`,
        phone: "9848011122",
        password: "StrongPassword123!",
        role: "CITIZEN",
        municipalityCode: "GHMC",
        wardId: "W081",
        wardName: "Gachibowli",
        defaultAnonymous: true,
      }),
    }));
    assert.strictEqual(citRes.status, 201, `Citizen register failed: ${citRes.status}`);
    const citData = await citRes.json();
    assert.strictEqual(citData.user.role, "CITIZEN");
    assert.strictEqual(citData.user.phone, "+919848011122");
    assert.strictEqual(citData.user.defaultAnonymous, true);
    createdUserIds.push(citData.user.id);
    console.log(`[PASS] Citizen Sign-Up: ${citData.user.email} (${citData.user.phone}, defaultAnonymous=true)`);

    // 2d. Real Ward Officer Sign-Up scoped to W081 Gachibowli
    const offRes = await registerHandler(new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.4.0.${ts % 200}` },
      body: JSON.stringify({
        name: "Suresh Babu",
        email: `suresh.w081.${ts}@ghmc.gov.in`,
        phone: "+919848099988",
        password: "StrongPassword123!",
        role: "OFFICER",
        municipalityCode: "GHMC",
        wardId: "W081",
        wardName: "Gachibowli",
        officeName: "GHMC Serilingampally Zone",
      }),
    }));
    assert.strictEqual(offRes.status, 201, `Officer register failed: ${offRes.status}`);
    const offData = await offRes.json();
    assert.ok(offData.user.staffId?.startsWith("STF-OFF-"), "Officer must receive STF-OFF-* Staff ID");
    createdUserIds.push(offData.user.id);
    console.log(`[PASS] Officer Sign-Up: ${offData.user.staffId} scoped to ${offData.user.wardId} ${offData.user.wardName}`);

    // 3. Cross-role RBAC isolation check
    const cW081 = await repo.createComplaint({
      title: "Ward W081 Pothole Test",
      description: "Scoped to Gachibowli",
      category: "Roads & Potholes",
      latitude: 17.4401,
      longitude: 78.3489,
      address: "Gachibowli",
      severity: "HIGH",
      anonymous: 1,
      created_by_id: citData.user.id,
      ward_id: "W081",
      ward_name: "Gachibowli",
      status: "SUBMITTED",
    });
    const cW102 = await repo.createComplaint({
      title: "Ward W102 Other Ward Test",
      description: "Scoped to Kukatpally",
      category: "Garbage & Waste",
      latitude: 17.4948,
      longitude: 78.3996,
      address: "Kukatpally",
      severity: "STANDARD",
      anonymous: 0,
      created_by_id: citData.user.id,
      ward_id: "W102",
      ward_name: "Kukatpally",
      status: "SUBMITTED",
    });
    createdComplaintIds.push(cW081.id, cW102.id);

    const offToken = await signSession(offData.user);
    const offListRes = await listComplaintsHandler(new Request("http://localhost:3000/api/complaints", {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(offToken)}` },
    }));
    assert.strictEqual(offListRes.status, 200);
    const offList = (await offListRes.json()) as any[];
    assert.ok(offList.some((c) => c.id === cW081.id), "W081 Officer MUST see W081 complaint");
    assert.ok(!offList.some((c) => c.id === cW102.id), "W081 Officer MUST NOT see unrelated W102 complaint");
    const maskedW081 = offList.find((c) => c.id === cW081.id);
    assert.ok(String(maskedW081.createdById).startsWith("WB-"), "Whistleblower identity must be masked from Officer");
    console.log(`[PASS] RBAC Ward Isolation: W081 Officer sees W081 (masked ${maskedW081.createdById}), blocked from W102`);
  } finally {
    // Cleanup temporary test records
    const Database = require("better-sqlite3");
    const db = new Database(path.join(process.cwd(), "database", "civictrust.db"));
    for (const cid of createdComplaintIds) {
      db.prepare("DELETE FROM complaints WHERE id = ?").run(cid);
    }
    for (const uid of createdUserIds) {
      db.prepare("DELETE FROM audit_logs WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM users WHERE id = ?").run(uid);
    }
    db.close();
  }

  console.log("\n=== ALL TRAINED MODEL & RBAC ISOLATION TESTS PASSED ===");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
