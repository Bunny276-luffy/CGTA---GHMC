# CivicTrust (`CGTA---GHMC`)

### Solving "Paper-Resolution Fraud" & Empowering Low-Network, Keypad-Phone Citizens Across South India

> **CivicTrust turns every civic complaint — from a pothole photographed in Gachibowli to a keypad SMS sent from a feature phone in Kukatpally or a WhatsApp pin dropped in Bengaluru — into a cryptographically verifiable, anti-fraud accountability chain.**

> [!IMPORTANT]
> **Golden-Governance Vision.** Traditional municipal grievance portals fail citizens in two predictable ways: **(1) "Paper-Resolution Fraud"**, where tickets are closed with recycled/off-site photos and zero real repair, and **(2) Digital Exclusion**, where rural, elderly, and keypad-phone citizens are locked out. CivicTrust solves both by locking officer closure behind **80m on-site GPS + post-complaint EXIF timestamp + perceptual `dHash` & luminance delta**, auto-escalating suspected paper resolutions to an **independent Third-Party Auditor (`TPA_REVIEW`)**, routing every report across **14,241 real South India municipal offices**, and supporting **Web App, Keypad SMS, WhatsApp, `EN / TE / HI` voice dictation, and `IndexedDB` offline queuing**.

> [!NOTE]
> **Non-Governmental Simulation & Data Provenance Disclaimer.** CivicTrust is an independent open engineering platform modeled on the **GHMC 6-Zone / 30-Circle / 150-Ward** administrative framework and real public **OpenStreetMap** South India civic infrastructure (`southern-zone-latest.osm.pbf`). *(Note: GHMC subsequently reorganized beyond 6 zones / 150 wards; this deployment remains aligned to the 6-zone / 30-circle / 150-ward model.)* It is **not** an official GHMC, Government of Telangana, or state-government deployment.

## Live Cloud Deployment

| Component | Service / URL |
|---|---|
| **Production App** | [`https://civictrust.onrender.com`](https://civictrust.onrender.com) *(Render)* |
| **Cloud Database** | **Neon PostgreSQL** (`ap-southeast-1`, SSL required, pooled connection via `DATABASE_URL`) |
| **Spatial Reference DB** | `data/south-india-civic.db` *(read-only, bundled — 14,241 real South India offices & 150 GHMC wards)* |
| **ML Forensics Runtime** | `models/civic_forensics_model.json` *(pure Node.js/TypeScript inference, zero Python runtime)* |

> Schema applied via `scripts/migrate.ts` (`schema.sql`) and staff accounts provisioned via `scripts/seed-accounts.ts`. All connection strings and secrets are configured strictly as environment variables — never committed to source control.

---

## Live Governance Command Interface

![Landing & Unified Role Gateway](docs/screenshots/01-landing.png)

| Unified Sign-In (`/login`) | Staff & Citizen Sign-Up (`/register?mode=staff`) |
| :---: | :---: |
| ![Unified Sign-In](docs/screenshots/02-login.png) | ![Staff Sign-Up with OfficePicker](docs/screenshots/03-register-staff.png) |

| Public Accountability Ledger (`/public-stats`) | Omnichannel Citizen Desk (`/citizen`) |
| :---: | :---: |
| ![Public Ledger](docs/screenshots/04-public-ledger.png) | ![Citizen Omnichannel Portal](docs/screenshots/05-citizen-portal.png) |

| Ward Officer Console (`/officer`) | Independent Third-Party Auditor (`/auditor`) |
| :---: | :---: |
| ![Ward Officer Console](docs/screenshots/06-officer-portal.png) | ![Third-Party Auditor Console](docs/screenshots/08-auditor-portal.png) |

| Department Head Oversight (`/dept-head`) | Admin Security & Health (`/admin`) |
| :---: | :---: |
| ![Dept Head Oversight](docs/screenshots/07-dept-head-portal.png) | ![Admin Console](docs/screenshots/09-admin-portal.png) |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Intake["Omnichannel Citizen Intake"]
    W["Web App\n(EN/TE/HI Voice + IndexedDB Outbox)"]
    S["Keypad SMS\n(/api/intake/sms)"]
    WA["WhatsApp\n(/api/intake/whatsapp)"]
  end

  subgraph Verify["18-Stage Verification & Forensics"]
    M["Trained JSON RandomForest\ncivic-forensics-bench-v3.0\n(Zero Python Runtime)"]
    V["lib/verification-engine.ts\nEXIF <=250m & <=48h, dHash <=6,\nELA Splice, Tesseract OCR, YOLOS-Tiny,\nSingle-Use Token Lock"]
    PV["lib/privacy-vault.ts\nAES-256-GCM PII Vault\nWB-* Whistleblower Pseudonym\nCIT-XXXX Public Redaction"]
  end

  subgraph Route["Dual-Tier Spatial Routing"]
    DB["data/south-india-civic.db\n(14,241 Real OSM Offices\n19,562 Places · 150 GHMC Wards)"]
    MIN["Nearest Minor Local Office\n(Ward / Panchayat / Secretariat)"]
    MAJ["Parent Major Office\n(Corp HQ / Collectorate / DISCOM)"]
  end

  subgraph Gov["Anti-Fraud Closure & Audit"]
    OFF["Ward Officer Portal\n(<=80m GPS + After-Photo Check)"]
    BA["verifyBeforeAfterRepair\n(dHash <=6 or Lum Delta <8\n-> PAPER_RESOLUTION_SUSPECTED)"]
    TPA["Third-Party Auditor\n(/auditor — Side-by-Side Diff)"]
    LEDGER["HMAC-SHA256 Hash-Chained\naudit_logs (/api/auditor/verify-chain)"]
  end

  W --> V
  S --> DB
  WA --> V
  M --> V
  V --> PV
  PV --> DB
  DB --> MIN
  DB --> MAJ
  MIN --> OFF
  OFF --> BA
  BA -->|Suspicious / Offsite| TPA
  BA -->|Verified On-Site| LEDGER
  TPA -->|Binding Verdict| LEDGER
```

---

## 1. Real South India Municipal Infrastructure (`14,241` OSM Offices)

Extracted directly from `southern-zone-latest.osm.pbf` (**536.3 MB**) using C++ `pyosmium` two-pass `KeyFilter` + `IdFilter` streaming in **[scripts/ingest-south-india-civic.py](scripts/ingest-south-india-civic.py)** (**24.3s scan**), stored in `data/south-india-civic.db` (**7.61 MB** read-only lookup bundled directly via `outputFileTracingIncludes`):

| State / UT | Major Offices | Minor Local Offices | Total Real Offices |
|---|---:|---:|---:|
| **Kerala (`KL`)** | 980 | 10,428 | **11,408** |
| **Karnataka (`KA`)** | 116 | 673 | **789** |
| **Tamil Nadu (`TN`)** | 115 | 542 | **657** |
| **Telangana (`TS`)** | 59 | 509 | **568** |
| **Andhra Pradesh (`AP`)** | 57 | 453 | **510** |
| **Puducherry (`PY`)** | 18 | 291 | **309** |
| **South India Total** | **1,345 Major** | **12,896 Minor** | **14,241** |

- **Gazetteer Index:** **19,562** real cities, towns, suburbs, neighbourhoods, and pincode-mapped places.
- **150 Official GHMC Wards:** **6 Zones** (`LB Nagar`, `Charminar`, `Khairatabad`, `Serilingampally`, `Kukatpally`, `Secunderabad`) × **30 Circles** × **5 Wards** in `config/ghmc-wards.json`, each linked to its nearest real minor & major OSM office.
- **Dual-Tier Routing (`lib/jurisdiction-config.ts`):** Every complaint routes simultaneously to both the **Nearest Minor Local Office** (`ward_office`, `town_panchayat`, `municipal_sub_office`, `engineering_depot`, `sanitation_ward`, `village_secretariat` — MeeSeva / Grama & Ward Sachivalayam / Nadakacheri / Akshaya / e-Sevai) AND its **Parent Major Office** (`municipal_corporation_hq`, `zonal_office`, `circle_office`, `district_collectorate`, `water_board_division` — HMWSSB/BWSSB/CMWSSB/KWA, `discom_division` — TGSPDCL/APSPDCL/BESCOM/TANGEDCO/KSEB). India Post locations are explicitly excluded from civic routing.

---

## 2. Benchmark-Trained 18-Stage Classifier (`civic-forensics-bench-v3.0`)

Trained in **[scripts/train_civic_forensics.py](scripts/train_civic_forensics.py)** on **240 real open-source civic photographs** (**40 per class × 6 classes, 0 fallback textures**), exported as pure JSON decision trees (**`models/civic_forensics_model.json`, 232.5 KB**) and executed natively in Node.js/TypeScript (**[lib/civic-forensics-model.ts](lib/civic-forensics-model.ts)**) with **zero Python runtime dependency**.

### Dataset Provenance

| Source Dataset | Class Coverage | License / Access | Real Images Used |
|---|---|---|---:|
| [`biankatpas/Cracks-and-Potholes-in-Road-Images-Dataset`](https://github.com/biankatpas/Cracks-and-Potholes-in-Road-Images-Dataset) | `POTHOLE_ROAD_DAMAGE` | Open GitHub benchmark | 20 |
| [`pedropro/TACO` (Trash Annotations in Context)](https://github.com/pedropro/TACO) | `GARBAGE_OVERFLOW` | Open-source litter benchmark | 20 |
| [Wikimedia Commons Curated Civic Categories](https://commons.wikimedia.org/wiki/Category:Potholes) | All 6 defect classes | CC-BY / CC0 / Public Domain | 200 |
| Paired Authentic vs. Double-JPEG Spliced ELA Corpus | `ELA_TAMPER` | Derived from real base photos | 216 pairs |

### Held-Out Test Benchmarks (`models/calibration_report.json`)

- **Model:** `RandomForestClassifier` (40 trees, depth 8 — selected over `ExtraTreesClassifier` on Macro-F1: `0.8180` vs `0.8062`)
- **Overall Accuracy:** **`81.94%`** | **Macro-F1:** **`81.80%`** | **Macro-Precision:** **`82.05%`** | **Macro-Recall:** **`81.94%`**
- **Multi-Class OvR ROC-AUC:** **`0.9612` (96.12%)** | **Conformal `q90` (`alpha=0.10`):** **`0.7597`**
- **ELA Tamper Binary (`RandomForestClassifier`, 32 trees, depth 8):** **ROC-AUC `0.7253`** | **F1 `67.86%`** | **Accuracy `66.67%`** *(supporting forensic signal, never standalone proof of fraud)*

| Civic Defect Class | Precision | Recall | F1-Score | Test Support |
|---|---:|---:|---:|---:|
| `POTHOLE_ROAD_DAMAGE` | 87.50% | 87.50% | **87.50%** | 24 |
| `GARBAGE_OVERFLOW` | 84.00% | 87.50% | **85.71%** | 24 |
| `CLEAN_REPAIRED_ROAD` | 78.57% | 91.67% | **84.62%** | 24 |
| `STREETLIGHT_OUTAGE` | 83.33% | 83.33% | **83.33%** | 24 |
| `OPEN_MANHOLE` | 85.00% | 70.83% | **77.27%** | 24 |
| `WATERLOGGING` | 73.91% | 70.83% | **72.34%** | 24 |

### Security, Anti-Fraud & Privacy Invariants

- **Single-Use Cryptographic Verification Tokens:** `crypto.randomBytes(24)`, atomically burned upon submit.
- **Strict Spatio-Temporal Locks:** `dHash` duplicate blocker (`Hamming distance <= 6`), EXIF GPS consistency (`<= 250m`; missing EXIF flags mandatory on-site officer verification), EXIF timestamp freshness (`<= 120m` tight match, `<= 48h` hard cap, rejects future-dated photos).
- **Strict Paper-Resolution Blocker (`verifyBeforeAfterRepair`):** Officer resolution requires live GPS `<= 80m`, post-complaint EXIF timestamp (when present), and `dHash > 6` + structural luminance delta `>= 8.0`. Failure automatically locks the case into `TPA_REVIEW`.
- **AES-256-GCM PII Vault (`lib/privacy-vault.ts`):** Random 96-bit IV + GCM auth tag encrypting citizen PII & exact coordinates; **Anonymous Whistleblower Mode** exposes only non-reversible `WB-*` HMAC-SHA256 pseudonyms even to Ward Officers; public feeds show only **`CIT-XXXX`** masked IDs.
- **HMAC-SHA256 Hash-Chained Audit Ledger:** Chronological (`rowid ASC`) `prev_hash` → `record_hash` verified live at `GET /api/auditor/verify-chain`.
- **Zero Demo Clutter:** No `"Use demo"` / `"Demo credentials"` quick-fill buttons anywhere in the UI. `ADMIN` self-registration is strictly blocked (`HTTP 403`).

---

## 3. Governance Portals & Local Test Accounts

| Portal | Route | Role | Primary Capabilities |
|---|---|---|---|
| **Landing & Gateway** | `/` | Public | Dark slate executive command overview, 6-panel Unified Role Gateway, 18-stage workflow |
| **Unified Sign In** | `/login` | Public | Single authentication gateway with safe `?next=` return redirects |
| **Citizen & Staff Sign Up** | `/register` | Public | Citizen Sign-Up (`+91` mobile, ward, whistleblower toggle) & Staff Sign-Up (`OFFICER`, `DEPT_HEAD`, `THIRD_PARTY_AUDITOR`) with searchable 14,241-office `OfficePicker` & `STF-*` Staff ID |
| **Citizen / Omnichannel** | `/citizen` | `CITIZEN` | `Web App` \| `Keypad SMS` \| `WhatsApp`, `EN/TE/HI` voice dictation, `IndexedDB` offline outbox, South India search, whistleblower mode |
| **Ward Officer** | `/officer` | `OFFICER` | Ward-scoped RBAC queue, `<=80m` GPS check, before/after fraud lock |
| **Dept Head** | `/dept-head` | `DEPT_HEAD` | Workload balancing, SLA overdue monitoring, officer assignments |
| **Third-Party Auditor** | `/auditor` | `THIRD_PARTY_AUDITOR` | Locked `TPA_REVIEW` queue, side-by-side Before/After forensic diff, HMAC chain verifier, binding Approve/Reject verdict |
| **Admin Console** | `/admin` | `ADMIN` | All 6 subsystem health checks, audit logs, staff directory, policy governance |
| **Public Ledger** | `/public-stats` | Public | Live SQLite aggregates, South India coverage table, `CIT-XXXX` feed, HMAC chain badge |
| **Public Tracker** | `/track` | Public | Track any `CGTA-YYYY-XXXXXX` ticket with dual-tier office routing |

### Local Operational Accounts (Documentation Only — Not in UI)

| Role | Email | Password | Assigned Scope |
|---|---|---|---|
| `CITIZEN` | `citizen@civictrust.local` | `CivicTest@2026` | Ward `W081` Gachibowli |
| `OFFICER` | `officer@civictrust.local` | `CivicTest@2026` | `STF-OFF-W081` · Ward `W081` Gachibowli |
| `DEPT_HEAD` | `dept@civictrust.local` | `CivicTest@2026` | `STF-DEP-0001` · GHMC Central Roads Division |
| `THIRD_PARTY_AUDITOR` | `auditor@civictrust.local` | `CivicTest@2026` | `STF-AUD-0001` · Independent Civic Audit Authority |
| `ADMIN` | `admin@civictrust.local` | `CivicTest@2026` | `STF-ADM-0001` · GHMC Headquarters |

---

## 4. Cloud Production Deployment (`Vercel` + `Supabase PostgreSQL`)

CivicTrust enforces strict production safety (`lib/db.ts` forbids SQLite when `NODE_ENV=production`) while keeping `data/south-india-civic.db` bundled via `outputFileTracingIncludes` in `next.config.js` as a **read-only spatial reference lookup** with **zero `F:\` path dependency**.

### Required Production Environment Variables (see `.env.example`)

```env
DATABASE_PROVIDER=postgres
DATABASE_URL=postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres
DB_POOL_MAX=5
DATABASE_SSL=true
DB_REJECT_UNAUTHORIZED=false
AUTH_SECRET=<64-hex-char-random-secret>
NEXTAUTH_SECRET=<64-hex-char-random-secret>
AUDIT_CHAIN_SECRET=<64-hex-char-random-secret>
CIVICTRUST_PII_VAULT_SECRET=<64-hex-char-random-secret>
APP_TIMEZONE=Asia/Kolkata
NEXT_PUBLIC_TURNSTILE_SITE_KEY=<cloudflare-site-key>
TURNSTILE_SECRET_KEY=<cloudflare-secret-key>
```

---

## 5. Local Verification Commands

```bash
# Type-check & production build
npx tsc --noEmit
npm run build

# Verification & security suites
npx tsx scripts/test-model-and-rbac.ts
npx tsx scripts/test-south-india-strict.ts
npx tsx scripts/test-e2e-workflow.ts
npx tsx scripts/test-seed-accounts.ts

# Re-train civic forensics model on open-source benchmarks
python -u scripts/train_civic_forensics.py

# Re-run South India OSM ingestion (requires southern-zone-latest.osm.pbf)
python -u scripts/ingest-south-india-civic.py
```
