import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
import Database from "better-sqlite3";
import path from "path";
import { getRepository } from "../src/backend/lib/db";
import { hashPassword } from "../src/backend/lib/crypto";

const PW = process.env.LOCAL_TEST_PW || "CivicTest@2026";

const ACCOUNTS = [
  { email: "citizen@civictrust.local", name: "Ananya Reddy", role: "CITIZEN", ward_id: "W081", ward_name: "Gachibowli", office_name: null, staff_id: null },
  { email: "officer@civictrust.local", name: "Suresh Babu", role: "OFFICER", ward_id: "W081", ward_name: "Gachibowli", office_name: "GHMC Serilingampally Zone", staff_id: "STF-OFF-W081" },
  { email: "dept@civictrust.local", name: "Praveen Kumar", role: "DEPT_HEAD", ward_id: null, ward_name: null, office_name: "GHMC Central Roads Division", staff_id: "STF-DEP-0001" },
  { email: "auditor@civictrust.local", name: "Dr. Meera Iyer", role: "THIRD_PARTY_AUDITOR", ward_id: null, ward_name: null, office_name: "Independent Civic Audit Authority", staff_id: "STF-AUD-0001" },
  { email: "admin@civictrust.local", name: "Municipal Commissioner Desk", role: "ADMIN", ward_id: null, ward_name: null, office_name: "GHMC Headquarters", staff_id: "STF-ADM-0001" },
];

async function main() {
  const repo = getRepository();
  await repo.setupDatabase();
  const db = new Database(path.join(process.cwd(), "database", "civictrust.db"));
  const hash = hashPassword(PW);
  for (const a of ACCOUNTS) {
    const existing = await repo.getUserByEmail(a.email);
    if (existing) {
      db.prepare(
        "UPDATE users SET password_hash = ?, role = ?, ward_id = COALESCE(ward_id, ?), ward_name = COALESCE(ward_name, ?), office_name = COALESCE(office_name, ?), staff_id = COALESCE(staff_id, ?) WHERE id = ?"
      ).run(hash, a.role, a.ward_id, a.ward_name, a.office_name, a.staff_id, existing.id);
      console.log(`Updated ${a.role} ${a.email}`);
    } else {
      await repo.createUser({
        name: a.name,
        email: a.email,
        role: a.role,
        password_hash: hash,
        municipality_code: "GHMC",
        ward_id: a.ward_id,
        ward_name: a.ward_name,
        office_name: a.office_name,
        staff_id: a.staff_id,
      });
      console.log(`Created ${a.role} ${a.email}`);
    }
  }
  db.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
