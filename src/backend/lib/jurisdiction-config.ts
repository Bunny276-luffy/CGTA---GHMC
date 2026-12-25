/**
 * CivicTrust (CGTA---GHMC) — South India Municipal Jurisdiction Engine
 *
 * Routes ANY location across Telangana (TS), Andhra Pradesh (AP), Karnataka (KA),
 * Tamil Nadu (TN), Kerala (KL), and Puducherry (PY) to BOTH:
 *   1. Nearest MINOR Local Office (Ward Office, Town/Gram Panchayat, Municipal Sub-Office,
 *      Engineering Section Depot, Sanitation Ward, or Village/Ward Secretariat)
 *   2. Nearest PARENT MAJOR Office (Municipal Corporation HQ, Zonal Office, Circle Office,
 *      District Collectorate, HMWSSB / Water Board Division, or DISCOM Division)
 *
 * Backed by the indexed SQLite database `data/south-india-civic.db` ingested directly
 * from `southern-zone-latest.osm.pbf` plus all 150 official GHMC wards (6 Zones, 30 Circles).
 */

import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

export interface AdministrativeLevel {
  id: string;
  name: string;
  code: string;
  subLevels?: AdministrativeLevel[];
}

export interface JurisdictionConfig {
  country: string;
  state: string;
  district: string;
  authorityType: "MUNICIPAL_CORPORATION" | "MUNICIPALITY" | "URBAN_DEVELOPMENT" | "GRAM_PANCHAYAT";
  authorityName: string;
  authorityCode: string;
  portalTitle: string;
  hierarchyLabels: string[];
  departments: Array<{
    id: string;
    name: string;
    code: string;
    slaHours: number;
    categories: string[];
  }>;
}

export const DEFAULT_JURISDICTION_CONFIG: JurisdictionConfig = {
  country: "India",
  state: "Telangana",
  district: "Hyderabad",
  authorityType: "MUNICIPAL_CORPORATION",
  authorityName: "Greater Hyderabad Municipal Corporation",
  authorityCode: "GHMC",
  portalTitle: "GHMC Civic Grievance Desk",
  hierarchyLabels: ["Zone", "Circle", "Ward"],
  departments: [
    {
      id: "dept-roads",
      name: "Roads & Maintenance",
      code: "ROADS",
      slaHours: 24,
      categories: ["Roads & Potholes", "Footpath & Pavement", "Manhole Cover"],
    },
    {
      id: "dept-sanitation",
      name: "Sanitation & Waste Management",
      code: "SANI",
      slaHours: 12,
      categories: ["Garbage & Waste", "Open Dumping", "Public Toilet"],
    },
    {
      id: "dept-water",
      name: "Water Supply & Drainage",
      code: "WATER",
      slaHours: 18,
      categories: ["Drainage & Water Leakage", "Pipe Burst", "Water Contamination"],
    },
    {
      id: "dept-electrical",
      name: "Electrical & Streetlights",
      code: "ELEC",
      slaHours: 24,
      categories: ["Street Lighting & Electrical", "Hanging Wires", "Transformer Hazard"],
    },
    {
      id: "dept-veterinary",
      name: "Veterinary & Stray Animal Control",
      code: "VET",
      slaHours: 36,
      categories: ["Veterinary & Stray Animal Control", "Stray Dog Nuisance", "Cattle Obstruction"],
    },
  ],
};

export function getDepartmentForCategory(
  category: string,
  config: JurisdictionConfig = DEFAULT_JURISDICTION_CONFIG
) {
  const catLower = category.toLowerCase();
  for (const dept of config.departments) {
    if (
      dept.categories.some(
        (c) => catLower.includes(c.toLowerCase()) || c.toLowerCase().includes(catLower)
      )
    ) {
      return dept;
    }
  }
  return config.departments[0];
}

// ---------------------------------------------------------------------------
// Real South India Spatial Index (SQLite + GHMC 150 Wards)
// ---------------------------------------------------------------------------

export interface CivicOfficeMatch {
  id: string;
  name: string;
  tier: "MAJOR" | "MINOR";
  classification: string;
  operator?: string | null;
  state: string;
  stateCode: string;
  city?: string | null;
  district?: string | null;
  pincode?: string | null;
  address?: string | null;
  latitude: number;
  longitude: number;
  distanceMeters: number;
}

export interface WardCentroid {
  id: string;
  wardNumber: number;
  name: string;
  zone: string;
  zoneId: string;
  circleId: string;
  circleName: string;
  lat: number;
  lng: number;
}

export interface JurisdictionResolution {
  insideHyderabad: boolean;
  ward?: WardCentroid;
  nearestOffice?: CivicOfficeMatch; // Minor local office (preferred) or nearest overall
  nearestMinorOffice?: CivicOfficeMatch;
  nearestMajorOffice?: CivicOfficeMatch;
  responsibleOfficerId?: string;
  municipalityCode: string;
  municipalityName: string;
  stateCode: string;
  state: string;
  matchedBy: "GHMC_WARD" | "GPS_NEAREST" | "PINCODE" | "WARD_NAME" | "GAZETTEER" | "OFFICE_NAME";
}

let civicDb: Database.Database | null = null;
let civicDbAttempted = false;
let ghmcWardsCache: WardCentroid[] | null = null;

function getCivicDb(): Database.Database | null {
  if (civicDbAttempted && civicDb) return civicDb;
  civicDbAttempted = true;
  try {
    const dbPath = path.join(process.cwd(), "database", "south-india-civic.db");
    if (fs.existsSync(dbPath)) {
      civicDb = new Database(dbPath, { readonly: true, fileMustExist: true });
      return civicDb;
    }
  } catch {
    civicDb = null;
  }
  return null;
}

function loadGhmcWards(): WardCentroid[] {
  if (ghmcWardsCache && ghmcWardsCache.length > 0) return ghmcWardsCache;
  try {
    const file = path.join(process.cwd(), "src", "backend", "config", "ghmc-wards.json");
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf-8"));
      if (raw && Array.isArray(raw.wards)) {
        ghmcWardsCache = raw.wards.map((w: any) => ({
          id: w.id,
          wardNumber: w.ward_number || 0,
          name: w.name,
          zone: w.zone,
          zoneId: w.zone_id,
          circleId: w.circle_id,
          circleName: w.circle_name || w.zone,
          lat: w.centroid.lat,
          lng: w.centroid.lng,
        }));
        return ghmcWardsCache!;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function rowToOffice(row: any, lat: number, lng: number): CivicOfficeMatch {
  return {
    id: row.id,
    name: row.name,
    tier: row.tier === "MAJOR" ? "MAJOR" : "MINOR",
    classification: row.classification,
    operator: row.operator || null,
    state: row.state,
    stateCode: row.state_code,
    city: row.city || null,
    district: row.district || null,
    pincode: row.pincode || null,
    address: row.address || null,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceMeters: Math.round(haversineMeters(lat, lng, row.latitude, row.longitude)),
  };
}

function findNearestOfficeByTier(
  lat: number,
  lng: number,
  tier: "MAJOR" | "MINOR"
): CivicOfficeMatch | undefined {
  const db = getCivicDb();
  if (!db) return undefined;

  // Expanding bounding-box search using idx_civic_lat_lng for sub-millisecond performance
  const deltas = [0.05, 0.15, 0.5, 1.5, 5.0];
  const stmt = db.prepare(
    `SELECT * FROM civic_offices
     WHERE tier = ? AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
       AND lower(name) NOT LIKE '%india post%'
       AND lower(name) NOT LIKE '%post office%'
     LIMIT 300`
  );

  for (const d of deltas) {
    const rows = stmt.all(tier, lat - d, lat + d, lng - d, lng + d) as any[];
    if (rows.length > 0) {
      let best: CivicOfficeMatch | undefined;
      for (const r of rows) {
        const candidate = rowToOffice(r, lat, lng);
        if (!best || candidate.distanceMeters < best.distanceMeters) {
          best = candidate;
        }
      }
      if (best) return best;
    }
  }
  return undefined;
}

const STATE_NAMES: Record<string, string> = {
  TS: "Telangana",
  AP: "Andhra Pradesh",
  KA: "Karnataka",
  TN: "Tamil Nadu",
  KL: "Kerala",
  PY: "Puducherry",
};

/**
 * Resolve any South India (lat, lng) to BOTH its nearest Minor Local Office
 * and Parent Major Municipal/Collectorate/Utility Office, plus exact GHMC Ward
 * when inside Greater Hyderabad.
 */
export function resolveLocationToJurisdiction(
  lat: number,
  lng: number,
  matchedByOverride?: JurisdictionResolution["matchedBy"]
): JurisdictionResolution {
  const wards = loadGhmcWards();
  const GHMC_BOX = { minLat: 17.28, maxLat: 17.56, minLng: 78.25, maxLng: 78.63 };
  const insideHyderabadBox =
    lat >= GHMC_BOX.minLat &&
    lat <= GHMC_BOX.maxLat &&
    lng >= GHMC_BOX.minLng &&
    lng <= GHMC_BOX.maxLng;

  let nearestWard: WardCentroid | undefined;
  let nearestWardDist = Infinity;
  if (insideHyderabadBox) {
    for (const w of wards) {
      const d = haversineMeters(lat, lng, w.lat, w.lng);
      if (d < nearestWardDist) {
        nearestWardDist = d;
        nearestWard = w;
      }
    }
  }

  const nearestMinorOffice = findNearestOfficeByTier(lat, lng, "MINOR");
  const nearestMajorOffice = findNearestOfficeByTier(lat, lng, "MAJOR");

  if (insideHyderabadBox && nearestWard && nearestWardDist <= 4500) {
    return {
      insideHyderabad: true,
      ward: nearestWard,
      nearestMinorOffice,
      nearestMajorOffice,
      nearestOffice: nearestMinorOffice || nearestMajorOffice,
      municipalityCode: "GHMC",
      municipalityName: "Greater Hyderabad Municipal Corporation",
      stateCode: "TS",
      state: "Telangana",
      responsibleOfficerId: `officer-${nearestWard.zoneId.toLowerCase()}`,
      matchedBy: matchedByOverride || "GHMC_WARD",
    };
  }

  const primary = nearestMajorOffice || nearestMinorOffice;
  const stateCode = primary?.stateCode || "TS";
  const state = primary?.state || STATE_NAMES[stateCode] || "South India";
  const municipalityName =
    nearestMajorOffice?.name || nearestMinorOffice?.name || `${state} Local Body`;

  return {
    insideHyderabad: false,
    nearestMinorOffice,
    nearestMajorOffice,
    nearestOffice: nearestMinorOffice || nearestMajorOffice,
    municipalityCode: stateCode === "TS" && insideHyderabadBox ? "GHMC" : `${stateCode}-ULB`,
    municipalityName,
    stateCode,
    state,
    responsibleOfficerId: undefined,
    matchedBy: matchedByOverride || "GPS_NEAREST",
  };
}

/**
 * Resolve free-text landmark, ward name, South India city/town, or 6-digit PIN code
 * to full dual-tier jurisdiction (Minor Local Office + Parent Major Office).
 */
export function resolveTextLandmarkToJurisdiction(text: string): JurisdictionResolution | null {
  if (!text || typeof text !== "string") return null;
  const clean = text.trim();
  const lower = clean.toLowerCase();
  if (!lower) return null;

  const db = getCivicDb();

  // 1. Exact 6-digit Indian PIN code lookup
  const pinMatch = clean.match(/\b(\d{6})\b/);
  if (pinMatch && db) {
    const pin = pinMatch[1];
    const officeRow = db
      .prepare("SELECT * FROM civic_offices WHERE pincode = ? LIMIT 1")
      .get(pin) as any;
    if (officeRow) {
      return resolveLocationToJurisdiction(officeRow.latitude, officeRow.longitude, "PINCODE");
    }
    const gazRow = db
      .prepare("SELECT * FROM gazetteer WHERE pincode = ? LIMIT 1")
      .get(pin) as any;
    if (gazRow) {
      return resolveLocationToJurisdiction(gazRow.latitude, gazRow.longitude, "PINCODE");
    }
  }

  // 2. GHMC 150 Ward name match (longest match first to avoid partial shadowing)
  const wards = loadGhmcWards();
  const sortedWards = [...wards].sort((a, b) => b.name.length - a.name.length);
  for (const w of sortedWards) {
    const wn = w.name.toLowerCase();
    if (wn.length >= 4 && (lower === wn || lower.includes(wn))) {
      return resolveLocationToJurisdiction(w.lat, w.lng, "WARD_NAME");
    }
  }

  // 3. Direct South India Gazetteer city/town/suburb match (extract candidate tokens)
  if (db) {
    const exactGaz = db
      .prepare(
        `SELECT * FROM gazetteer
         WHERE lower(name) = ?
         ORDER BY CASE place_type WHEN 'city' THEN 1 WHEN 'town' THEN 2 WHEN 'suburb' THEN 3 ELSE 4 END
         LIMIT 1`
      )
      .get(lower) as any;
    if (exactGaz) {
      return resolveLocationToJurisdiction(exactGaz.latitude, exactGaz.longitude, "GAZETTEER");
    }

    // Check individual words & bigrams inside free-form SMS text (e.g. "POTHOLE BENGALURU INDIRANAGAR")
    const tokens = clean
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !/^(civic|ghmc|pothole|road|garbage|waste|water|leak|drainage|streetlight|light|stray|near|from|help|status|ward)$/i.test(t));

    // Try bigrams then unigrams
    const candidates: string[] = [];
    for (let i = 0; i < tokens.length - 1; i++) {
      candidates.push(`${tokens[i]} ${tokens[i + 1]}`);
    }
    candidates.push(...tokens);

    const gazStmt = db.prepare(
      `SELECT * FROM gazetteer
       WHERE lower(name) = ?
       ORDER BY CASE place_type WHEN 'city' THEN 1 WHEN 'town' THEN 2 WHEN 'suburb' THEN 3 ELSE 4 END
       LIMIT 1`
    );
    for (const c of candidates) {
      const row = gazStmt.get(c.toLowerCase()) as any;
      if (row) {
        return resolveLocationToJurisdiction(row.latitude, row.longitude, "GAZETTEER");
      }
    }

    // 4. Direct civic office name LIKE match
    const officeStmt = db.prepare(
      `SELECT * FROM civic_offices
       WHERE lower(name) LIKE ? OR lower(city) LIKE ?
       ORDER BY CASE tier WHEN 'MAJOR' THEN 1 ELSE 2 END
       LIMIT 1`
    );
    for (const c of candidates) {
      const pat = `%${c.toLowerCase()}%`;
      const row = officeStmt.get(pat, pat) as any;
      if (row) {
        return resolveLocationToJurisdiction(row.latitude, row.longitude, "OFFICE_NAME");
      }
    }
  }

  return null;
}

/**
 * Search South India offices, cities, and GHMC wards for live UI autocomplete.
 */
export function searchSouthIndiaJurisdictions(
  query: string,
  stateCode?: string,
  limit = 15
): {
  wards: WardCentroid[];
  offices: CivicOfficeMatch[];
  places: Array<{ id: string; name: string; placeType: string; stateCode: string; state: string; pincode: string | null; latitude: number; longitude: number }>;
} {
  const q = (query || "").trim().toLowerCase();
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const st = stateCode && stateCode !== "ALL" ? stateCode.toUpperCase() : null;

  const wards = (!st || st === "TS")
    ? loadGhmcWards()
        .filter((w) => !q || w.name.toLowerCase().includes(q) || w.zone.toLowerCase().includes(q) || w.circleName.toLowerCase().includes(q))
        .slice(0, safeLimit)
    : [];

  const db = getCivicDb();
  if (!db) {
    return { wards, offices: [], places: [] };
  }

  const pat = `%${q}%`;
  const officesRaw = (st
    ? db
        .prepare(
          `SELECT * FROM civic_offices
           WHERE state_code = ? AND (lower(name) LIKE ? OR lower(coalesce(city,'')) LIKE ? OR coalesce(pincode,'') LIKE ?)
           ORDER BY CASE tier WHEN 'MAJOR' THEN 1 ELSE 2 END
           LIMIT ?`
        )
        .all(st, pat, pat, pat, safeLimit)
    : db
        .prepare(
          `SELECT * FROM civic_offices
           WHERE lower(name) LIKE ? OR lower(coalesce(city,'')) LIKE ? OR coalesce(pincode,'') LIKE ?
           ORDER BY CASE tier WHEN 'MAJOR' THEN 1 ELSE 2 END
           LIMIT ?`
        )
        .all(pat, pat, pat, safeLimit)) as any[];

  const placesRaw = (st
    ? db
        .prepare(
          `SELECT * FROM gazetteer
           WHERE state_code = ? AND (lower(name) LIKE ? OR coalesce(pincode,'') LIKE ?)
           ORDER BY CASE place_type WHEN 'city' THEN 1 WHEN 'town' THEN 2 WHEN 'suburb' THEN 3 ELSE 4 END
           LIMIT ?`
        )
        .all(st, pat, pat, safeLimit)
    : db
        .prepare(
          `SELECT * FROM gazetteer
           WHERE lower(name) LIKE ? OR coalesce(pincode,'') LIKE ?
           ORDER BY CASE place_type WHEN 'city' THEN 1 WHEN 'town' THEN 2 WHEN 'suburb' THEN 3 ELSE 4 END
           LIMIT ?`
        )
        .all(pat, pat, safeLimit)) as any[];

  return {
    wards,
    offices: officesRaw.map((r) => rowToOffice(r, r.latitude, r.longitude)),
    places: placesRaw.map((p) => ({
      id: p.id,
      name: p.name,
      placeType: p.place_type,
      stateCode: p.state_code,
      state: p.state,
      pincode: p.pincode || null,
      latitude: p.latitude,
      longitude: p.longitude,
    })),
  };
}

/** Return summary statistics from the ingested South India SQLite database. */
export function getSouthIndiaOfficeSummary() {
  const db = getCivicDb();
  if (!db) {
    return { available: false, totalOffices: 0, majorOffices: 0, minorOffices: 0, gazetteerPlaces: 0, byState: [] as any[], byClassification: [] as any[] };
  }
  const totalOffices = (db.prepare("SELECT COUNT(*) as c FROM civic_offices").get() as any).c;
  const majorOffices = (db.prepare("SELECT COUNT(*) as c FROM civic_offices WHERE tier='MAJOR'").get() as any).c;
  const minorOffices = (db.prepare("SELECT COUNT(*) as c FROM civic_offices WHERE tier='MINOR'").get() as any).c;
  const gazetteerPlaces = (db.prepare("SELECT COUNT(*) as c FROM gazetteer").get() as any).c;
  const byState = db.prepare(
    "SELECT state_code as stateCode, state, tier, COUNT(*) as count FROM civic_offices GROUP BY state_code, state, tier ORDER BY state_code"
  ).all();
  const byClassification = db.prepare(
    "SELECT tier, classification, COUNT(*) as count FROM civic_offices GROUP BY tier, classification ORDER BY count DESC"
  ).all();
  return { available: true, totalOffices, majorOffices, minorOffices, gazetteerPlaces, byState, byClassification };
}
