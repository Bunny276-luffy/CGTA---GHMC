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
| **Spatial Reference DB** | `database/south-india-civic.db` *(read-only, bundled — 14,241 real South India offices & 150 GHMC wards)* |
| **ML Forensics Runtime** | `ml/civic_forensics_model.json` *(pure Node.js/TypeScript inference, zero Python runtime)* |

> Schema applied via `scripts/migrate.ts` (`database/schema.sql`) and staff accounts provisioned via `scripts/seed-accounts.ts`. All connection strings and secrets are configured strictly as environment variables — never committed to source control.

---

## Institutional Governance Interface (High-Contrast Light UI)

Built on a strict **White (`#FFFFFF`) / Off-White (`#F8FAFC`) / Charcoal (`#0F172A`)** municipal palette with semantic status colors: **Blue (`#1D4ED8`)** primary/navigation, **Green (`#15803D`)** verified/resolved/hash-intact, **Yellow (`#CA8A04`)** pending/triage warning, **Orange (`#EA580C`)** SLA escalation/`TPA_REVIEW`, and **Red (`#DC2626`)** emergency/tamper/paper-resolution fraud alert. Zero neon gradients, zero emojis, zero demo quick-fill buttons.

![Landing & Unified Role Gateway](docs/screenshots/01-landing.png)

| Unified Sign-In (`/login`) | Staff & Citizen Sign-Up (`/register?mode=staff`) |
| :---: | :---: |
| ![Unified Sign-In](docs/screenshots/02-login.png) | ![Staff Sign-Up with OfficePicker](docs/screenshots/03-register-staff.png) |

| Public Accountability Ledger (`/public-stats`) | Omnichannel Citizen Desk (`/citizen`) |
| :---: | :---: |
| ![Public Ledger](docs/screenshots/04-public-ledger.png) | ![Citizen Omnichannel Portal](docs/screenshots/05-citizen-portal.png) |

| Ward Officer Console (`/officer` — Real Pothole Photo) | Independent Third-Party Auditor (`/auditor`) |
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
    M["Calibrated JSON RandomForest\ncivic-forensics-verified-v4.0\n(Zero Python Runtime)"]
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

### Omnichannel Intake (`Keypad SMS` & `WhatsApp`)

`POST /api/intake/sms` and `POST /api/intake/whatsapp` are webhook-ready ingestion endpoints paired with an interactive browser simulator that routes reports and generates formatted receipt payloads.
They do not dispatch live outbound carrier SMS (Twilio/MSG91) or Meta WhatsApp Business API messages in this standalone research deployment.

---

## 1. Complete 18-Stage Algorithms & Cryptography Inventory

| Stage | Verification / Security Layer | Exact Algorithm / Primitive | Module |
|---:|---|---|---|
| **1** | File Signature Validation | Magic-byte inspection (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP) | `lib/verification-engine.ts` |
| **2** | Image Quality & Resolution | Luminance mean/variance, aspect-ratio & blur check via Laplacian variance | `lib/verification-engine.ts` |
| **3** | EXIF Metadata Forensics | Binary APP1/TIFF EXIF parser (`exif-parser`) + editing software tag scan + timezone offset (`0x9010–0x9012`) | `lib/verification-engine.ts` |
| **4** | Splice / Tamper Detection | **JPEG Error Level Analysis (ELA)** at Q75 + 16×16 block residual 95th percentile + trained **ELA `RandomForestClassifier`** (32 trees) | `lib/verification-engine.ts`, `lib/civic-forensics-model.ts` |
| **5** | EXIF GPS Consistency | **Haversine** great-circle distance (`<= 250m` strict tolerance; missing EXIF requires live browser GPS + officer on-site check) | `lib/verification-engine.ts` |
| **6** | Jurisdiction Geofencing | **Ray-Casting Point-in-Polygon** + collinear segment check against GHMC boundary (`data/boundaries/ghmc-boundary.json`) | `lib/verification-engine.ts` |
| **7** | EXIF Timestamp Freshness | Temporal delta validation (`<= 120m` tight match, `<= 48h` hard cap, rejects future-dated & stale recycled photos) | `lib/verification-engine.ts` |
| **8** | Evidence Text Extraction | **Tesseract.js** OCR for street signs, landmark boards & timestamps | `lib/verification-engine.ts` |
| **9** | Civic Defect Classification | **32-feature** (26 global color/HSV/Sobel/Laplacian/patch/ELA + **6 spatial lower-half road-surface ROI** features) + **`CalibratedClassifierCV(RandomForestClassifier, sigmoid, cv=3, balanced)`** (60 trees) + **Split Conformal Prediction (`q90`)** + optional YOLOS-Tiny | `lib/civic-forensics-model.ts`, `ml/train_civic_forensics.py` |
| **10** | Duplicate / Recycled Blocker | **64-bit Perceptual `dHash`** + **Hamming distance (`<= 6`)** across complaints (`DUPLICATE_EVIDENCE` lock) | `lib/verification-engine.ts` |
| **11** | Context Cross-Correlation | Multi-signal consistency scoring across category, defect prediction, location, and text | `lib/verification-engine.ts` |
| **12** | Weighted Trust Score | Deterministic 0–100 composite trust score (capped penalties for ELA/duplicate/EXIF anomalies) | `lib/verification-engine.ts` |
| **13** | Explainable Verification Report | Human-readable structured forensic report (`explainable_report`) with full signal provenance | `lib/verification-engine.ts` |
| **14** | Single-Use Replay Guard | CSPRNG **192-bit verification token (`crypto.randomBytes(24)`)**, atomically burned on submit + **SHA-256** evidence digest | `lib/verification-engine.ts`, `lib/repositories/` |
| **15** | Dual-Tier Spatial Routing | Nearest-neighbor **Haversine** index over **14,241 real OSM offices** + **19,562 places** + **150 GHMC wards** + PIN/landmark resolver | `lib/jurisdiction-config.ts` |
| **16** | Before-vs-After Fraud Blocker | Officer **live GPS (`<= 80m`)** + **perceptual `dHash` distance (`> 6`)** + **structural luminance delta (`>= 8.0`)** → failure locks straight to `TPA_REVIEW` (`PAPER_RESOLUTION_SUSPECTED`) | `lib/verification-engine.ts` |
| **17** | After-Photo Timestamp Lock | Rejects resolution photos whose EXIF capture timestamp precedes complaint creation | `lib/verification-engine.ts` |
| **18** | Closure Gate & Tamper-Evident Audit | Mandatory Citizen confirmation or Third-Party Auditor verdict + **HMAC-SHA256 hash-chained `audit_logs` (`prev_hash → record_hash`)** + **AES-256-GCM PII Vault** (96-bit IV, 128-bit GCM tag, HKDF-SHA256, non-reversible `WB-*` pseudonym) + **`scrypt`** salted password hashing | `lib/privacy-vault.ts`, `lib/repositories/sqlite.ts` |

---

## 2. Verified Indian Civic Datasets & Zero-Leakage Benchmarks (`civic-forensics-india-v5.2`)

Trained in **[ml/train_civic_forensics.py](ml/train_civic_forensics.py)** using strictly `F:\` temp/cache directories (`TEMP`, `TMP`, `HF_HOME` redirected to `F:\CIVICTRUST_SOUTH_INDIA_DATA\...`), storing the **28.75 MB** curated dataset at `ml/dataset/` (gitignored). **10 real sample photos per class** live inside **[ml/dataset_samples/](ml/dataset_samples/)** (including both **Indian `RDD2022`** and **`IVCNZ`** potholes, plus pure **`OPEN_MANHOLE`** & `"MADE IN INDIA"` drainage covers after purging 18 noisy negative-class tiles) and the full visual contact sheet is tracked at **[ml/dataset_contact_sheet.jpg](ml/dataset_contact_sheet.jpg)**:

![Verified Indian Civic Dataset Contact Sheet](ml/dataset_contact_sheet.jpg)

### Indian Civic Dataset Provenance & Honest Availability Audit

| Source Repository / Dataset | Status | Real Images Used | Provenance / Audit Notes |
|---|---|---:|---|
| **[`ashmeera/rdd2022-yolo` (India Subset)](https://huggingface.co/datasets/ashmeera/rdd2022-yolo/tree/main/India)** | **DOWNLOADED LIVE** | **95** (`35` damaged + `60` intact) | Authentic Delhi, Gurugram & non-metro Indian roads (`D40` potholes, `D20` alligator cracks, empty-label intact Indian roads). |
| **[`jaygala24/pothole-detection` (IVCNZ v1.0.0)](https://github.com/jaygala24/pothole-detection/releases/download/v1.0.0/Pothole.Dataset.IVCNZ.zip)** | **DOWNLOADED LIVE** | **25** | 173.5 MB GitHub release zip extracted via `F:\` temp (1,243 diverse/India pothole images + YOLO labels). |
| **[`Shynuaa/Street-garbage`](https://huggingface.co/datasets/Shynuaa/Street-garbage)** | **DOWNLOADED LIVE** | **60** | Real outdoor street waste & litter RGB scenes (`26` duplicate bytes + `14` flat graphics rejected). |
| **[`delima87/manhole_covers_dataset`](https://huggingface.co/datasets/delima87/manhole_covers_dataset)** | **DOWNLOADED LIVE** | **42** | Visually audited pure urban manhole & drainage grates (`125` flat graphics auto-rejected + **`18` noisy traffic-sign/door/plaque tiles manually purged**). |
| **[Wikimedia Commons Modern Flooding](https://commons.wikimedia.org/wiki/Category:Flooded_streets) & [Night Streets](https://commons.wikimedia.org/wiki/Category:Streets_at_night)** | **DOWNLOADED LIVE** | **120** (`60` + `60`) | Open-licensed modern color photos (`4` historical/sepia flood scans filtered out). |
| **[`Sshanu/civic_issue_dataset` (WWW 2019)](https://github.com/Sshanu/civic_issue_dataset)** | *Metadata Only* | 0 | 4 COCO annotation JSONs are live on GitHub, but the linked Google Drive image folder returns **HTTP 404**. |
| **[`Aniruthan-0709/Pothole-Detection-Using-Deep-Learning-YOLO`](https://github.com/Aniruthan-0709/Pothole-Detection-Using-Deep-Learning-YOLO)** | *Paper Only* | 0 | GitHub repo contains `Pothole detection.pdf` & README describing 1,500 Coimbatore/Idukki images; raw image archive is not hosted in the repo. |
| **[`deepan2003/civic-issue-classifier`](https://github.com/deepan2003/civic-issue-classifier)** | *Code Only* | 0 | GitHub repo contains CNN scripts & Kaggle/RDD2022 setup guide; no images committed. |

### Honest Held-Out Unseen Test Metrics (`ml/calibration_report.json`)

> **Zero-Leakage Evaluation Protocol:** Stratified **grouped-by-base-image 80/20 split** — `273` base training images (`546` with horizontal flip applied **only** to train) and **`69` completely unseen real base test images**. Because `POTHOLE_ROAD_DAMAGE` and `CLEAN_REPAIRED_ROAD` share the exact same Indian dashcam domain (`ashmeera/rdd2022-yolo/India`), this is a realistic same-domain benchmark with zero shortcut leakage.

- **Defect Classifier:** `CalibratedClassifierCV(RandomForestClassifier, sigmoid, cv=3, class_weight=balanced)` — **60 trees, 32 global + spatial road-surface ROI features** (`ml/civic_forensics_model.json`, **367.1 KB**)
  - **Accuracy:** **`73.91%`** *(up from `69.44%` after purging noisy `OPEN_MANHOLE` tiles)* | **Macro-Precision:** **`72.66%`** | **Macro-Recall:** **`75.00%`** | **Macro-F1:** **`73.40%`** *(+6.27%!)*
  - **Multi-Class OvR ROC-AUC:** **`0.9098` (90.98%)** | **Conformal `q90` (`alpha=0.10`):** **`0.8298`**
- **ELA Tamper Binary Classifier:** `RandomForestClassifier` (32 trees, 32 features, grouped base-image split)
  - **Accuracy:** **`74.64%`** | **Precision:** **`73.61%`** | **Recall:** **`76.81%`** | **F1:** **`75.18%`** | **ROC-AUC:** **`0.8055`** *(supporting forensic signal, never standalone proof of fraud)*

| Civic Defect Class | Precision | Recall | F1-Score | Unseen Test Support |
|---|---:|---:|---:|---:|
| `OPEN_MANHOLE` | 90.00% | 100.00% | **94.74%** | 9 |
| `STREETLIGHT_OUTAGE` | 85.71% | 100.00% | **92.31%** | 12 |
| `GARBAGE_OVERFLOW` | 76.92% | 83.33% | **80.00%** | 12 |
| `WATERLOGGING` | 66.67% | 66.67% | **66.67%** | 12 |
| `CLEAN_REPAIRED_ROAD` | 66.67% | 66.67% | **66.67%** | 12 |
| `POTHOLE_ROAD_DAMAGE` | 50.00% | 33.33% | **40.00%** | 12 |

---

## 3. Real South India Municipal Infrastructure (`14,241` OSM Offices)

Extracted directly from `southern-zone-latest.osm.pbf` (**536.3 MB**) using C++ `pyosmium` two-pass `KeyFilter` + `IdFilter` streaming in **[scripts/ingest-south-india-civic.py](scripts/ingest-south-india-civic.py)** (**24.3s scan**), stored in `data/south-india-civic.db` & `database/south-india-civic.db` (**7.61 MB** read-only lookup bundled via `outputFileTracingIncludes`):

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
- **150 Official GHMC Wards:** **6 Zones** (`LB Nagar`, `Charminar`, `Khairatabad`, `Serilingampally`, `Kukatpally`, `Secunderabad`) × **30 Circles** × **5 Wards** in `config/ghmc-wards.json`.
- **Dual-Tier Routing (`lib/jurisdiction-config.ts`):** Every complaint routes simultaneously to both the **Nearest Minor Local Office** (`ward_office`, `town_panchayat`, `municipal_sub_office`, `engineering_depot`, `sanitation_ward`, `village_secretariat`) AND its **Parent Major Office** (`municipal_corporation_hq`, `zonal_office`, `circle_office`, `district_collectorate`, `water_board_division`, `discom_division`). India Post locations are explicitly excluded.

---

## 4. Clean Modular Repository Structure

```text
CGTA---GHMC-main/
├── src/
│   ├── app/              # Next.js 15 App Router pages (Light UI) & REST API routes
│   ├── components/       # CommandHeader, OfficePicker, OmnichannelConsole, sections/
│   ├── backend/
│   │   ├── lib/          # 18-stage verification engine, privacy vault, pure-TS RF model, repositories/
│   │   └── config/       # ghmc-wards.json, south-india-municipalities.json
│   └── middleware.ts     # RBAC & session route guard
├── ml/                   # train_civic_forensics.py, civic_forensics_model.json, calibration_report.json, dataset_samples/, dataset/ (gitignored)
├── database/             # schema.sql, schema.sqlite.sql, south-india-civic.db, civictrust.db, boundaries/ghmc-boundary.json
├── scripts/              # Automated test suites, DB migrations, account seeding, OSM ingestion
├── docs/screenshots/     # Live 1440×900 Institutional Light UI screenshots (real civic photos)
├── public/               # Static assets (root required by Next.js)
├── next.config.js        # Next.js config & outputFileTracingIncludes (root required)
├── postcss.config.mjs    # PostCSS/Tailwind config (root required)
└── tsconfig.json         # TypeScript paths (@/lib -> ./src/backend/lib) (root required)
```

---

## 5. Governance Portals & Local Test Accounts

| Portal | Route | Role | Primary Capabilities |
|---|---|---|---|
| **Landing & Gateway** | `/` | Public | Institutional Light UI overview, 6-panel Unified Role Gateway, 18-stage workflow |
| **Unified Sign In** | `/login` | Public | Single authentication gateway with safe `?next=` return redirects |
| **Citizen & Staff Sign Up** | `/register` | Public | Citizen Sign-Up & Staff Sign-Up (`OFFICER`, `DEPT_HEAD`, `THIRD_PARTY_AUDITOR`) with searchable 14,241-office `OfficePicker` & `STF-*` Staff ID |
| **Citizen / Omnichannel** | `/citizen` | `CITIZEN` | `Web App` \| `Keypad SMS` \| `WhatsApp`, `EN/TE/HI` voice dictation, `IndexedDB` offline outbox, South India search, whistleblower mode |
| **Ward Officer** | `/officer` | `OFFICER` | Ward-scoped RBAC queue, `<=80m` GPS check, before/after fraud lock |
| **Dept Head** | `/dept-head` | `DEPT_HEAD` | Workload balancing, SLA overdue monitoring, officer assignments |
| **Third-Party Auditor** | `/auditor` | `THIRD_PARTY_AUDITOR` | Locked `TPA_REVIEW` queue, side-by-side Before/After forensic diff, HMAC chain verifier, binding Approve/Reject verdict |
| **Admin Console** | `/admin` | `ADMIN` | Subsystem health checks, audit logs, staff directory, policy governance |
| **Public Ledger** | `/public-stats` | Public | Live ledger aggregates, South India coverage table, `CIT-XXXX` feed, HMAC chain badge |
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

## 6. Cloud Production Deployment (`Render` / `Vercel` + `Neon PostgreSQL`)

CivicTrust forbids SQLite when `NODE_ENV=production` (`lib/db.ts`) while bundling `data/south-india-civic.db` & `database/south-india-civic.db` via `outputFileTracingIncludes` in `next.config.js` as a **read-only spatial reference lookup** with **zero `F:\` path dependency**.

Required environment variables (see `.env.example`):

```env
DATABASE_PROVIDER=postgres
DATABASE_URL=postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require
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

## 7. Local Verification Commands

```bash
# Type-check & production build
npx tsc --noEmit
npm run build

# Verification & security suites
npx tsx scripts/test-model-and-rbac.ts
npx tsx scripts/test-south-india-strict.ts
npx tsx scripts/test-e2e-workflow.ts
npx tsx scripts/test-seed-accounts.ts
npx tsx scripts/test-complaint-status-persistence.ts
npx tsx scripts/test-ai-trust-score-persistence.ts

# Re-train verified civic forensics model (purges masks/junk, writes ml/dataset_samples/)
python -u ml/train_civic_forensics.py

# Re-run South India OSM ingestion (requires southern-zone-latest.osm.pbf)
python -u scripts/ingest-south-india-civic.py
```
