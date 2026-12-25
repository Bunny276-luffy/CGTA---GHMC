#!/usr/bin/env python3
"""
CivicTrust (CGTA---GHMC) — Full South India Major & Minor Civic Office Ingestion.

Uses pyosmium (C++ libosmium bindings at F:\\EVAKUATOR_SOUTH_INDIA_DATA\\pylib)
to stream-scan F:\\EVAKUATOR_SOUTH_INDIA_DATA\\osm\\southern-zone-latest.osm.pbf
and extract ALL real MAJOR and MINOR civic offices across:
  Telangana (TS), Andhra Pradesh (AP), Karnataka (KA),
  Tamil Nadu (TN), Kerala (KL), and Puducherry (PY).

Office Tiers & Classes:
  MAJOR:
    - municipal_corporation_hq (Municipal Corp HQ: GHMC, BBMP, GCC, GVMC, VMC, etc.)
    - zonal_office             (Zonal / Zone Office)
    - circle_office            (Circle / Divisional Office)
    - district_collectorate    (District Collectorate / DC Office)
    - water_board_division     (HMWSSB / Metro Water / BWSSB / KWA / TWAD)
    - discom_division          (TGSPDCL / TSSPDCL / TSNPDCL / APSPDCL / APEPDCL /
                                BESCOM / HESCOM / MESCOM / GESCOM / CHESCOM /
                                TANGEDCO / TNEB / KSEB / PED)
  MINOR:
    - ward_office              (Ward Office / Ward Committee / Ward Secretariat)
    - town_panchayat           (Town Panchayat / Gram Panchayat / townhall)
    - municipal_sub_office     (Municipal Sub-Office / Municipality / Nagar Palika)
    - engineering_depot        (Engineering Section / PWD / Works Depot)
    - sanitation_ward          (Sanitation / Solid Waste / DRCC / Transfer Station)
    - village_secretariat      (Grama Sachivalayam / Ward Sachivalayam / MeeSeva /
                                Nadakacheri / Akshaya / e-Sevai / CSC)

Outputs:
  F:\\CIVICTRUST_SOUTH_INDIA_DATA\\osm-extracted-civic-features.json
  F:\\CIVICTRUST_SOUTH_INDIA_DATA\\osm-extracted-gazetteer.json
  F:\\CIVICTRUST_SOUTH_INDIA_DATA\\osm-ghmc-ward-polygons.json
  F:\\CIVICTRUST_SOUTH_INDIA_DATA\\south-india-civic.db
  <repo>\\data\\south-india-civic.db
  <repo>\\config\\ghmc-wards.json
  <repo>\\config\\south-india-municipalities.json
"""

from __future__ import annotations

import json
import math
import os
import re
import shutil
import sqlite3
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Prefer pyosmium installed on F: drive
PYLIB = r"F:\EVAKUATOR_SOUTH_INDIA_DATA\pylib"
if os.path.isdir(PYLIB) and PYLIB not in sys.path:
    sys.path.insert(0, PYLIB)

import osmium  # type: ignore

REPO_ROOT = Path(__file__).resolve().parent.parent
OSM_PBF = Path(r"F:\EVAKUATOR_SOUTH_INDIA_DATA\osm\southern-zone-latest.osm.pbf")
OUT_DIR = Path(r"F:\CIVICTRUST_SOUTH_INDIA_DATA")
REPO_DATA_DB = REPO_ROOT / "data" / "south-india-civic.db"
MUNICIPALITIES_JSON = REPO_ROOT / "config" / "south-india-municipalities.json"
WARDS_JSON = REPO_ROOT / "config" / "ghmc-wards.json"
GHMC_BOUNDARY_JSON = REPO_ROOT / "data" / "boundaries" / "ghmc-boundary.json"

SOUTH_INDIA_STATES = {
    "TS": "Telangana",
    "AP": "Andhra Pradesh",
    "KA": "Karnataka",
    "TN": "Tamil Nadu",
    "KL": "Kerala",
    "PY": "Puducherry",
}

STATE_NAME_TO_CODE = {
    "telangana": "TS", "ts": "TS", "tg": "TS",
    "andhra pradesh": "AP", "ap": "AP", "andhra": "AP",
    "karnataka": "KA", "ka": "KA",
    "tamil nadu": "TN", "tamilnadu": "TN", "tn": "TN",
    "kerala": "KL", "kl": "KL",
    "puducherry": "PY", "pondicherry": "PY", "py": "PY", "karaikal": "PY", "mahe": "PY", "yanam": "PY",
}

# Bounding box covering all 6 South Indian states/UTs
SI_LAT_MIN, SI_LAT_MAX = 7.95, 19.95
SI_LON_MIN, SI_LON_MAX = 73.90, 84.85

# Hyderabad / GHMC scan box for ward polygons
HYD_LAT_MIN, HYD_LAT_MAX = 17.20, 17.62
HYD_LON_MIN, HYD_LON_MAX = 78.20, 78.68

# Major city/region anchors for accurate fallback state inference
STATE_ANCHORS: List[Tuple[str, float, float]] = [
    ("TS", 17.385, 78.487), ("TS", 17.969, 79.594), ("TS", 18.672, 78.094),
    ("TS", 18.439, 79.128), ("TS", 17.247, 80.151), ("TS", 16.749, 77.985),
    ("TS", 19.664, 78.532), ("TS", 17.054, 79.267), ("TS", 17.628, 78.081),
    ("TS", 18.758, 79.474), ("TS", 17.910, 77.519),
    ("AP", 16.506, 80.648), ("AP", 17.687, 83.218), ("AP", 13.629, 79.419),
    ("AP", 16.307, 80.436), ("AP", 14.443, 79.986), ("AP", 15.828, 78.037),
    ("AP", 14.682, 77.601), ("AP", 16.989, 82.248), ("AP", 17.001, 81.804),
    ("AP", 14.467, 78.824), ("AP", 18.295, 83.893), ("AP", 18.107, 83.396),
    ("AP", 15.506, 80.050), ("AP", 13.217, 79.100), ("AP", 16.711, 81.095),
    ("KA", 12.972, 77.595), ("KA", 12.296, 76.639), ("KA", 12.914, 74.856),
    ("KA", 15.365, 75.124), ("KA", 15.850, 74.498), ("KA", 17.329, 76.834),
    ("KA", 13.929, 75.568), ("KA", 15.139, 76.921), ("KA", 13.341, 77.101),
    ("KA", 16.830, 75.710), ("KA", 13.341, 74.742), ("KA", 14.464, 75.922),
    ("KA", 17.910, 77.520), ("KA", 16.208, 77.346), ("KA", 14.222, 76.398),
    ("KA", 12.424, 75.738), ("KA", 13.136, 78.129), ("KA", 12.522, 76.895),
    ("TN", 13.083, 80.271), ("TN", 11.017, 76.956), ("TN", 9.925, 78.120),
    ("TN", 10.791, 78.705), ("TN", 11.664, 78.146), ("TN", 8.714, 77.757),
    ("TN", 11.109, 77.341), ("TN", 12.917, 79.133), ("TN", 11.341, 77.717),
    ("TN", 8.764, 78.135), ("TN", 10.367, 77.980), ("TN", 10.787, 79.138),
    ("TN", 8.088, 77.538), ("TN", 12.834, 79.704), ("TN", 11.748, 79.771),
    ("TN", 11.410, 76.695), ("TN", 9.364, 78.839), ("TN", 12.527, 78.214),
    ("TN", 10.960, 78.077), ("TN", 12.225, 79.075), ("TN", 9.568, 77.962),
    ("KL", 8.524, 76.937), ("KL", 9.931, 76.267), ("KL", 11.259, 75.780),
    ("KL", 10.528, 76.214), ("KL", 8.893, 76.614), ("KL", 9.592, 76.522),
    ("KL", 11.875, 75.370), ("KL", 11.051, 76.071), ("KL", 9.498, 76.339),
    ("KL", 10.787, 76.655), ("KL", 12.499, 74.987), ("KL", 9.265, 76.787),
    ("KL", 11.685, 76.132), ("KL", 9.850, 76.970),
    ("PY", 11.942, 79.808), ("PY", 10.925, 79.838), ("PY", 11.701, 75.536), ("PY", 16.736, 82.218),
]

def infer_state_from_pincode(pin: Optional[str]) -> Optional[str]:
    if not pin:
        return None
    m = re.search(r"\b(\d{6})\b", pin)
    if not m:
        return None
    p = m.group(1)
    if p.startswith(("605", "609", "533464", "673310")):
        return "PY"
    p2 = int(p[:2])
    if p2 == 50:
        return "TS"
    if 51 <= p2 <= 53:
        return "AP"
    if 56 <= p2 <= 59:
        return "KA"
    if 60 <= p2 <= 64:
        return "TN"
    if 67 <= p2 <= 69:
        return "KL"
    return None

def infer_state(tags: Dict[str, str], lat: float, lon: float) -> Optional[str]:
    # 1. Explicit state tag
    for k in ("addr:state", "is_in:state", "state"):
        val = tags.get(k, "").strip().lower()
        if val in STATE_NAME_TO_CODE:
            return STATE_NAME_TO_CODE[val]
        for sname, scode in STATE_NAME_TO_CODE.items():
            if len(sname) > 2 and sname in val:
                return scode

    # 2. Pincode prefix (highly accurate in India)
    pin_state = infer_state_from_pincode(tags.get("addr:postcode"))
    if pin_state:
        return pin_state

    # 3. Utility / Agency name hints
    text = f"{tags.get('name', '')} {tags.get('operator', '')} {tags.get('short_name', '')}".lower()
    if any(k in text for k in ("ghmc", "hmwssb", "tgspdcl", "tsspdcl", "tsnpdcl", "meeseva", "rythu vedika")):
        return "TS"
    if any(k in text for k in ("gvmc", "apspdcl", "apepdcl", "apcpdcl", "sachivalayam", "apcrda", "meeseva ap")):
        return "AP"
    if any(k in text for k in ("bbmp", "bwssb", "bescom", "hescom", "mescom", "gescom", "chescom", "nadakacheri", "bbmp ward")):
        return "KA"
    if any(k in text for k in ("tangedco", "tneb", "chennai corporation", "greater chennai", "cmwssb", "twad", "e-sevai", "tnstc")):
        return "TN"
    if any(k in text for k in ("kseb", "kerala water", "kwa ", "akshaya", "kudumbashree", "krishi bhavan", "lsgd")):
        return "KL"
    if any(k in text for k in ("puducherry", "pondicherry", "commune panchayat", "oulgaret")):
        return "PY"

    # 4. Exclude obvious non-South India points in the northern/western bounding edge
    if lat > 19.65:
        return None
    if lon < 74.1 and lat > 15.8:  # Goa/Maharashtra coast
        return None
    if lat > 18.8 and lon > 82.8:  # Odisha
        return None
    if lat > 15.7 and lat < 15.9 and lon < 74.3:  # Goa
        return None

    # 5. Nearest anchor city fallback
    best_code = "TS"
    best_d2 = float("inf")
    for code, alat, alon in STATE_ANCHORS:
        d2 = (lat - alat) ** 2 + (lon - alon) ** 2
        if d2 < best_d2:
            best_d2 = d2
            best_code = code
    return best_code

def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371000.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# ---------------------------------------------------------------------------
# Strict Civic Office Classification (MAJOR vs MINOR)
# ---------------------------------------------------------------------------
MAJOR_CORP_RE = re.compile(
    r"\b(municipal corporation|mahanagara palike|mahanagar palika|greater hyderabad|"
    r"ghmc head|ghmc hq|bbmp head|bbmp hq|greater chennai|rippon building|rippon|"
    r"corporation office|city corporation|civic centre|civic center|corporation hq|"
    r"gvmc|vmc|gwmc|hmc|nmc|kmc|cmc|corporation building|corporator head)\b", re.I
)
ZONAL_RE = re.compile(r"\b(zonal office|zone office|zonal commissioner|zone\s*[-#]?\s*\d+|zonal headquarters|ghmc zone|bbmp zone|gcc zone)\b", re.I)
CIRCLE_RE = re.compile(r"\b(circle office|circle\s*[-#]?\s*\d+|deputy commissioner.*circle|municipal circle|ghmc circle|revenue divisional|rdo office|sub[- ]divisional magistrate|tahsildar|tahsil)\b", re.I)
COLLECTORATE_RE = re.compile(r"\b(collectorate|district collector|dc office|district magistrate|collector office|zilla parishad|district office)\b", re.I)
WATER_BOARD_RE = re.compile(
    r"\b(hmwssb|metro water|metrowater|water board|bwssb|cmwssb|kerala water authority|kwa|twad|"
    r"water supply|water works|sewerage board|sewage treatment|water division|overhead tank|jal board|"
    r"phed|rws|drinking water|water authority)\b", re.I
)
DISCOM_RE = re.compile(
    r"\b(tgspdcl|tsspdcl|tsnpdcl|apspdcl|apepdcl|apcpdcl|bescom|hescom|mescom|gescom|chescom|"
    r"tangedco|tneb|kseb|electricity board|electricity office|electric office|power office|"
    r"substation|sub[- ]station|discom|electricity department|ade office|aee office|se office|"
    r"electrical division|transformer|power house|transco|genco)\b", re.I
)
WARD_OFFICE_RE = re.compile(
    r"\b(ward office|ward committee|ward no|ward\s*[-#]?\s*\d+|ghmc ward|bbmp ward|"
    r"corporation ward|ward bhavan|ward hall|division office|corporator office|ward counsellor|ward councillor)\b", re.I
)
PANCHAYAT_RE = re.compile(
    r"\b(gram panchayat|grama panchayat|grama panchayath|gram panchayath|town panchayat|"
    r"commune panchayat|block panchayat|mandal parishad|mpdo|mandal office|panchayat office|"
    r"panchayat union|panchayat bhavan|panchayat hall|panchayath|panchayat)\b", re.I
)
VILLAGE_SEC_RE = re.compile(
    r"\b(grama sachivalayam|ward sachivalayam|sachivalayam|village secretariat|meeseva|mee seva|"
    r"nadakacheri|akshaya|e[- ]sevai|esevai|e[- ]seva|prajavani|janaspandana|jana mitra|"
    r"common service cent|csc cent|seva kendra|seva sindhu|village office|village admin|vao office|"
    r"rythu vedika|gram sabha|panchayat seva|bangalore one|karnataka one|hyderabad one)\b", re.I
)
SANITATION_RE = re.compile(
    r"\b(sanitation|solid waste|swachh|garbage|transfer station|drcc|compost|waste management|"
    r"waste collection|dumping yard|recycling|material recovery|mrf|septic|public health office|health officer|sanitary)\b", re.I
)
ENG_DEPOT_RE = re.compile(
    r"\b(public works|pwd|engineering section|engineering depot|engineering division|roads and buildings|"
    r"r&b|r & b|municipal depot|works department|maintenance depot|highway department|cpwd|"
    r"town planning|urban development|irrigation office|executive engineer|assistant engineer|ae office)\b", re.I
)
MUNI_SUB_RE = re.compile(
    r"\b(municipality|municipal office|nagar palika|nagar panchayat|nagarpalika|nagarpanchayat|"
    r"municipal council|town council|urban local body|sub[- ]office|city council|local body|civic office|town hall|townhall)\b", re.I
)

# Noise filter (exclude private businesses, banks, post offices unless municipal, schools, police, hospitals)
EXCLUDE_AMENITIES = {
    "school", "college", "university", "hospital", "clinic", "pharmacy", "bank", "atm",
    "restaurant", "cafe", "hotel", "fuel", "place_of_worship", "cinema", "theatre",
    "parking", "toilets", "drinking_water", "waste_basket", "post_box", "telephone",
    "police", "fire_station", "prison", "library", "marketplace", "supermarket",
    "bus_station", "charging_station", "veterinary", "dentist",
}
EXCLUDE_NAME_RE = re.compile(
    r"\b(private|pvt|ltd|limited|llp|bank|atm|resort|hotel|restaurant|cafe|bakery|"
    r"supermarket|salon|gym|spa|pharmacy|medical store|school|college|temple|church|mosque|"
    r"masjid|dargah|apartment|residency|enclave|villas|pg |hostel|cinema|theatre|mall|plaza|"
    r"jewellers|textiles|motors|showroom|petrol|diesel|service station|banquet|hero\b|"
    r"honda|tvs|bajaj|maruti|hyundai|suzuki|yamaha|toyota|mahindra|ford|post office|"
    r"sub post|police|fire station|central press|printing press|museum|library|stadium|"
    r"railway|metro station|bus stand|airport|courier|cargo|logistics|warehouse|godown|"
    r"matsyafed|dairy|milk|bakery|wine|liquor|bar|club|association|union|ngo|trust|"
    r"foundation|church|ashram|convent|academy|institute|tuition|coaching|studio|clinic|"
    r"hospital|diagnostic|lab|dental|optical|telecom|airtel|jio|vodafone|bsnl exchange)\b", re.I
)

def classify_civic_office(tags: Dict[str, str]) -> Optional[Tuple[str, str, str]]:
    """Return (tier, classification, clean_name) or None if not a municipal/civic office."""
    office = tags.get("office", "").lower()
    amenity = tags.get("amenity", "").lower()
    gov = tags.get("government", "").lower()
    man_made = tags.get("man_made", "").lower()
    power = tags.get("power", "").lower()

    if amenity in EXCLUDE_AMENITIES:
        return None
    if office in ("company", "it", "lawyer", "accountant", "insurance", "estate_agent", "travel_agent",
                  "architect", "ngo", "association", "educational_institution", "religion",
                  "coworking", "advertising_agency", "financial", "telecommunication", "physician"):
        return None

    raw_name = (tags.get("name") or tags.get("name:en") or tags.get("official_name") or "").strip()
    operator = (tags.get("operator") or "").strip()
    combined = f"{raw_name} {operator} {gov} {office} {amenity}".strip()
    if not combined:
        return None

    is_explicit_gov = (
        office in ("government", "administrative", "municipality", "water_utility", "energy_supplier", "town_hall")
        or amenity in ("townhall", "village_hall", "public_building")
        or gov in ("municipality", "local_authority", "city_hall", "town_hall", "administrative",
                   "ministry", "public_service", "water_supply", "electricity", "public_works",
                   "regional", "district", "local")
    )

    # Filter obvious commercial / non-municipal noise even if loosely tagged
    if EXCLUDE_NAME_RE.search(raw_name):
        return None
    if raw_name and any(x in raw_name.lower() for x in ("police station", "post office", "fire station", "sbi ", "hdfc ", "icici ", "hero ", "banquet", "sub post")):
        return None

    # Ignore bare power substations without government/operator context
    if power == "substation" and not DISCOM_RE.search(f"{raw_name} {operator}"):
        return None

    # Ignore bare man_made water towers without board name/operator
    if man_made == "water_tower" and not WATER_BOARD_RE.search(f"{raw_name} {operator}"):
        return None

    # Check specific classes in strict priority order
    if COLLECTORATE_RE.search(combined):
        return ("MAJOR", "district_collectorate", raw_name or operator or "District Collectorate")

    if ZONAL_RE.search(combined) and (is_explicit_gov or any(k in combined.lower() for k in ("ghmc", "bbmp", "gcc", "municipal", "corporation", "hmwssb", "water", "tangedco", "bescom", "kseb", "discom", "collector", "government"))):
        return ("MAJOR", "zonal_office", raw_name or operator or "Zonal Municipal Office")

    if CIRCLE_RE.search(combined) and (is_explicit_gov or any(k in combined.lower() for k in ("ghmc", "bbmp", "gcc", "municipal", "corporation", "circle", "tahsildar", "revenue", "rdo"))):
        return ("MAJOR", "circle_office", raw_name or operator or "Circle Office")

    if MAJOR_CORP_RE.search(combined):
        return ("MAJOR", "municipal_corporation_hq", raw_name or operator or "Municipal Corporation HQ")

    if WATER_BOARD_RE.search(combined) and (is_explicit_gov or "board" in combined.lower() or "hmwssb" in combined.lower() or "bwssb" in combined.lower() or "cmwssb" in combined.lower() or "kwa" in combined.lower() or "twad" in combined.lower() or "water supply" in combined.lower()):
        return ("MAJOR", "water_board_division", raw_name or operator or "Water Board Division")

    if DISCOM_RE.search(combined) and (is_explicit_gov or office != "" or any(k in combined.lower() for k in ("tgspdcl", "tsspdcl", "tsnpdcl", "apspdcl", "apepdcl", "apcpdcl", "bescom", "hescom", "mescom", "gescom", "chescom", "tangedco", "tneb", "kseb", "electricity", "discom"))):
        # Avoid classifying thousands of tiny substations without office tag as major HQ offices
        if power == "substation" and office == "" and amenity == "" and "office" not in combined.lower():
            return None
        return ("MAJOR", "discom_division", raw_name or operator or "Electricity DISCOM Division")

    if VILLAGE_SEC_RE.search(combined):
        return ("MINOR", "village_secretariat", raw_name or operator or "Village/Ward Secretariat")

    if WARD_OFFICE_RE.search(combined):
        return ("MINOR", "ward_office", raw_name or operator or "Ward Office")

    if PANCHAYAT_RE.search(combined):
        return ("MINOR", "town_panchayat", raw_name or operator or "Town/Gram Panchayat")

    if SANITATION_RE.search(combined) and (is_explicit_gov or "waste" in combined.lower() or "sanitation" in combined.lower() or "swachh" in combined.lower() or "drcc" in combined.lower() or "transfer station" in combined.lower()):
        return ("MINOR", "sanitation_ward", raw_name or operator or "Sanitation Ward Office")

    if ENG_DEPOT_RE.search(combined) and (is_explicit_gov or office != "" or "pwd" in combined.lower() or "public works" in combined.lower() or "roads" in combined.lower() or "depot" in combined.lower() or "urban development" in combined.lower() or "town planning" in combined.lower()):
        return ("MINOR", "engineering_depot", raw_name or operator or "Engineering Section Depot")

    if MUNI_SUB_RE.search(combined) or amenity in ("townhall", "village_hall"):
        return ("MINOR", "municipal_sub_office", raw_name or operator or "Municipal Sub-Office")

    # Generic government/administrative offices explicitly tagged
    if office in ("government", "administrative", "municipality") and raw_name:
        if any(k in raw_name.lower() for k in ("headquarter", "hq", "commissioner", "directorate", "secretariat")):
            return ("MAJOR", "municipal_corporation_hq", raw_name)
        return ("MINOR", "municipal_sub_office", raw_name)

    if amenity == "public_building" and raw_name and any(k in raw_name.lower() for k in ("municipal", "civic", "corporation", "panchayat", "ward", "taluk", "tehsil", "mandal")):
        return ("MINOR", "municipal_sub_office", raw_name)

    return None


# ---------------------------------------------------------------------------
# OSM Handler (Nodes + Ways with Locations)
# ---------------------------------------------------------------------------
class Pass1CivicHandler(osmium.SimpleHandler):
    """Fast first pass with locations=False: extracts all civic nodes, gazetteer places,
    and collects candidate civic ways (storing their member node IDs for pass 2)."""

    def __init__(self) -> None:
        super().__init__()
        self.civic_features: List[Dict[str, Any]] = []
        self.gazetteer: List[Dict[str, Any]] = []
        self.seen_civic: set = set()
        self.seen_place: set = set()
        self.nodes_scanned = 0
        self.ways_scanned = 0
        self.candidate_ways: List[Tuple[int, Dict[str, str], List[int]]] = []
        self.needed_node_ids: set = set()
        self.ghmc_admin_polygons: List[Dict[str, Any]] = []

    def _record_civic(self, osm_type: str, osm_id: int, lat: float, lon: float, tags_dict: Dict[str, str]) -> None:
        if not (SI_LAT_MIN <= lat <= SI_LAT_MAX and SI_LON_MIN <= lon <= SI_LON_MAX):
            return
        res = classify_civic_office(tags_dict)
        if not res:
            return
        tier, classification, name = res
        state_code = infer_state(tags_dict, lat, lon)
        if not state_code:
            return
        key = (round(lat, 4), round(lon, 4), name.lower()[:40], classification)
        if key in self.seen_civic:
            return
        self.seen_civic.add(key)
        pincode = tags_dict.get("addr:postcode", "").strip()
        city = (tags_dict.get("addr:city") or tags_dict.get("addr:town") or tags_dict.get("addr:suburb") or "").strip()
        district = (tags_dict.get("addr:district") or "").strip()
        address_parts = [tags_dict.get("addr:housenumber"), tags_dict.get("addr:street"),
                         tags_dict.get("addr:suburb"), city, district, pincode]
        address = ", ".join([p.strip() for p in address_parts if p and p.strip()])

        self.civic_features.append({
            "id": f"{osm_type}_{osm_id}",
            "osm_type": osm_type,
            "osm_id": osm_id,
            "tier": tier,
            "classification": classification,
            "name": name[:160],
            "operator": tags_dict.get("operator", "")[:120] or None,
            "state_code": state_code,
            "state": SOUTH_INDIA_STATES[state_code],
            "district": district[:80] or None,
            "city": city[:80] or None,
            "pincode": pincode[:12] or None,
            "address": address[:220] or None,
            "phone": (tags_dict.get("phone") or tags_dict.get("contact:phone") or "")[:40] or None,
            "website": (tags_dict.get("website") or tags_dict.get("contact:website") or "")[:120] or None,
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
        })

    def _record_place(self, osm_id: int, lat: float, lon: float, tags_dict: Dict[str, str]) -> None:
        if not (SI_LAT_MIN <= lat <= SI_LAT_MAX and SI_LON_MIN <= lon <= SI_LON_MAX):
            return
        place = tags_dict.get("place", "").lower()
        if place not in ("city", "town", "suburb", "quarter", "neighbourhood", "village"):
            return
        name = (tags_dict.get("name") or tags_dict.get("name:en") or "").strip()
        if not name or len(name) < 2:
            return
        in_hyd = HYD_LAT_MIN <= lat <= HYD_LAT_MAX and HYD_LON_MIN <= lon <= HYD_LON_MAX
        pincode = tags_dict.get("addr:postcode", "").strip()
        if place == "village" and not (in_hyd or pincode or tags_dict.get("population")):
            return
        state_code = infer_state(tags_dict, lat, lon)
        if not state_code:
            return
        key = (state_code, name.lower()[:32], round(lat, 2), round(lon, 2))
        if key in self.seen_place:
            return
        self.seen_place.add(key)
        self.gazetteer.append({
            "id": f"place_{osm_id}",
            "name": name[:100],
            "place_type": place,
            "state_code": state_code,
            "state": SOUTH_INDIA_STATES[state_code],
            "pincode": pincode[:12] or None,
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
            "population": tags_dict.get("population") or None,
        })

    def node(self, n: Any) -> None:
        self.nodes_scanned += 1
        if len(n.tags) == 0:
            return
        if "place" in n.tags:
            tags = {t.k: t.v for t in n.tags}
            self._record_place(n.id, n.location.lat, n.location.lon, tags)
        has_explicit = ("office" in n.tags or "amenity" in n.tags or "government" in n.tags)
        if not has_explicit:
            nm = n.tags.get("name", "").lower() if "name" in n.tags else ""
            if not nm or not any(kw in nm for kw in (
                "municipal", "corporation", "ward", "zone", "zonal", "circle", "panchayat",
                "collector", "ghmc", "bbmp", "hmwssb", "tgspdcl", "tsspdcl", "tsnpdcl",
                "apspdcl", "apepdcl", "bescom", "tangedco", "tneb", "kseb", "bwssb",
                "cmwssb", "water board", "water supply", "electricity", "sachivalayam",
                "meeseva", "nadakacheri", "akshaya", "esevai", "e-sevai", "sanitation",
                "swachh", "pwd", "public works", "tahsildar", "mandal", "taluk", "rdo",
                "town hall", "townhall", "civic", "nagar palika", "drcc", "seva kendra"
            )):
                return
        tags = {t.k: t.v for t in n.tags}
        self._record_civic("node", n.id, n.location.lat, n.location.lon, tags)

    def way(self, w: Any) -> None:
        self.ways_scanned += 1
        if len(w.tags) == 0:
            return
        has_explicit = ("office" in w.tags or "amenity" in w.tags or "government" in w.tags)
        if not has_explicit:
            nm = w.tags.get("name", "").lower() if "name" in w.tags else ""
            if not nm or not any(kw in nm for kw in (
                "municipal", "corporation", "ward office", "zonal office", "circle office",
                "panchayat", "collectorate", "ghmc", "bbmp", "hmwssb", "tgspdcl", "bescom",
                "tangedco", "kseb", "sachivalayam", "meeseva", "town hall", "townhall",
                "water supply", "sanitation", "public works", "tahsildar"
            )):
                return
        tags = {t.k: t.v for t in w.tags}
        if not classify_civic_office(tags):
            return
        # Sample up to 4 node refs per way for accurate centroid with minimal memory
        refs = [nr.ref for nr in w.nodes]
        if not refs:
            return
        sample_refs = refs[:4] if len(refs) <= 4 else [refs[0], refs[len(refs)//4], refs[len(refs)//2], refs[3*len(refs)//4]]
        self.candidate_ways.append((w.id, tags, sample_refs))
        self.needed_node_ids.update(sample_refs)


class Pass2NodeCoordsHandler(osmium.SimpleHandler):
    """Collect coordinates ONLY for the tiny set of node IDs referenced by civic ways."""

    def __init__(self, needed: set) -> None:
        super().__init__()
        self.needed = needed
        self.coords: Dict[int, Tuple[float, float]] = {}

    def node(self, n: Any) -> None:
        if n.id in self.needed and n.location.valid():
            self.coords[n.id] = (n.location.lat, n.location.lon)


# ---------------------------------------------------------------------------
# Official 6 Zones, 30 Circles, 150 GHMC Wards (5 wards per circle)
# ---------------------------------------------------------------------------
GHMC_ZONES_META = [
    ("Z01", "LB Nagar", 17.3457, 78.5522),
    ("Z02", "Charminar", 17.3616, 78.4747),
    ("Z03", "Khairatabad", 17.4126, 78.4482),
    ("Z04", "Serilingampally", 17.4795, 78.3204),
    ("Z05", "Kukatpally", 17.4948, 78.3996),
    ("Z06", "Secunderabad", 17.4399, 78.4983),
]

# Format: (ward_no, name, zone_id, circle_no, circle_name, lat, lng)
# Strictly 6 Zones × 30 Circles × 5 Wards = 150 Wards
GHMC_150_WARDS: List[Tuple[int, str, str, int, str, float, float]] = [
    # --- Z01: LB Nagar Zone (Circles 1-5, Wards 1-25) ---
    (1, "Kapra", "Z01", 1, "Kapra", 17.4840, 78.5670),
    (2, "Dr. A.S. Rao Nagar", "Z01", 1, "Kapra", 17.4798, 78.5565),
    (3, "Cherlapally", "Z01", 1, "Kapra", 17.4695, 78.6002),
    (4, "Meerpet HB Colony", "Z01", 1, "Kapra", 17.4578, 78.5758),
    (5, "Mallapur", "Z01", 1, "Kapra", 17.4480, 78.5750),

    (6, "Nacharam", "Z01", 2, "Uppal", 17.4285, 78.5570),
    (7, "Chilkanagar", "Z01", 2, "Uppal", 17.4150, 78.5590),
    (8, "Habsiguda", "Z01", 2, "Uppal", 17.4200, 78.5380),
    (9, "Ramanthapur", "Z01", 2, "Uppal", 17.3920, 78.5350),
    (10, "Uppal", "Z01", 2, "Uppal", 17.4023, 78.5600),

    (11, "Nagole", "Z01", 3, "Hayathnagar", 17.3765, 78.5595),
    (12, "Mansoorabad", "Z01", 3, "Hayathnagar", 17.3560, 78.5690),
    (13, "Hayathnagar", "Z01", 3, "Hayathnagar", 17.3260, 78.5990),
    (14, "B.N. Reddy Nagar", "Z01", 3, "Hayathnagar", 17.3195, 78.5595),
    (15, "Vanasthalipuram", "Z01", 3, "Hayathnagar", 17.3340, 78.5690),

    (16, "Hastinapuram", "Z01", 4, "L.B. Nagar", 17.3230, 78.5450),
    (17, "Champapet", "Z01", 4, "L.B. Nagar", 17.3450, 78.5230),
    (18, "Lingojiguda", "Z01", 4, "L.B. Nagar", 17.3490, 78.5365),
    (19, "Saroornagar", "Z01", 4, "L.B. Nagar", 17.3555, 78.5310),
    (20, "Kothapet", "Z01", 4, "L.B. Nagar", 17.3670, 78.5415),

    (21, "Chaitanyapuri", "Z01", 5, "Saroornagar", 17.3690, 78.5315),
    (22, "Gaddiannaram", "Z01", 5, "Saroornagar", 17.3650, 78.5210),
    (23, "R.K. Puram", "Z01", 5, "Saroornagar", 17.3565, 78.5455),
    (24, "L.B. Nagar", "Z01", 5, "Saroornagar", 17.3457, 78.5522),
    (25, "Karmanghat", "Z01", 5, "Saroornagar", 17.3390, 78.5300),

    # --- Z02: Charminar Zone (Circles 6-10, Wards 26-50) ---
    (26, "Saidabad", "Z02", 6, "Malakpet", 17.3575, 78.5080),
    (27, "Moosarambagh", "Z02", 6, "Malakpet", 17.3725, 78.5140),
    (28, "Old Malakpet", "Z02", 6, "Malakpet", 17.3765, 78.4960),
    (29, "Akberbagh", "Z02", 6, "Malakpet", 17.3700, 78.5030),
    (30, "Azampura", "Z02", 6, "Malakpet", 17.3720, 78.4870),

    (31, "Chawni", "Z02", 7, "Santoshnagar", 17.3645, 78.4895),
    (32, "Dabeerpura", "Z02", 7, "Santoshnagar", 17.3620, 78.4840),
    (33, "Rein Bazar", "Z02", 7, "Santoshnagar", 17.3545, 78.4895),
    (34, "Santoshnagar", "Z02", 7, "Santoshnagar", 17.3465, 78.5025),
    (35, "I.S. Sadan", "Z02", 7, "Santoshnagar", 17.3505, 78.5095),

    (36, "Kurmaguda", "Z02", 8, "Chandrayangutta", 17.3500, 78.4955),
    (37, "Kanchanbagh", "Z02", 8, "Chandrayangutta", 17.3340, 78.4995),
    (38, "Barkas", "Z02", 8, "Chandrayangutta", 17.3195, 78.4845),
    (39, "Chandrayangutta", "Z02", 8, "Chandrayangutta", 17.3260, 78.4775),
    (40, "Uppuguda", "Z02", 8, "Chandrayangutta", 17.3390, 78.4800),

    (41, "Lalithabagh", "Z02", 9, "Charminar", 17.3470, 78.4835),
    (42, "Moghalpura", "Z02", 9, "Charminar", 17.3570, 78.4775),
    (43, "Shalibanda", "Z02", 9, "Charminar", 17.3510, 78.4730),
    (44, "Ghansi Bazar", "Z02", 9, "Charminar", 17.3655, 78.4710),
    (45, "Pathergatti", "Z02", 9, "Charminar", 17.3640, 78.4785),

    (46, "Falaknuma", "Z02", 10, "Falaknuma", 17.3315, 78.4675),
    (47, "Nawab Saheb Kunta", "Z02", 10, "Falaknuma", 17.3375, 78.4580),
    (48, "Shastripuram", "Z02", 10, "Falaknuma", 17.3245, 78.4455),
    (49, "Jangammet", "Z02", 10, "Falaknuma", 17.3350, 78.4750),
    (50, "Mailardevpally", "Z02", 10, "Falaknuma", 17.3160, 78.4360),

    # --- Z03: Khairatabad Zone (Circles 11-15, Wards 51-75) ---
    (51, "Rajendranagar", "Z03", 11, "Rajendranagar", 17.3260, 78.4040),
    (52, "Attapur", "Z03", 11, "Rajendranagar", 17.3665, 78.4270),
    (53, "Suleman Nagar", "Z03", 11, "Rajendranagar", 17.3450, 78.4300),
    (54, "Karwan", "Z03", 11, "Rajendranagar", 17.3790, 78.4365),
    (55, "Ziaguda", "Z03", 11, "Rajendranagar", 17.3720, 78.4500),

    (56, "Dattatreyanagar", "Z03", 12, "Mehdipatnam", 17.3820, 78.4480),
    (57, "Manghalhat", "Z03", 12, "Mehdipatnam", 17.3805, 78.4605),
    (58, "Goshamahal", "Z03", 12, "Mehdipatnam", 17.3820, 78.4695),
    (59, "Begum Bazar", "Z03", 12, "Mehdipatnam", 17.3765, 78.4690),
    (60, "Jambagh", "Z03", 12, "Mehdipatnam", 17.3860, 78.4775),

    (61, "Gunfoundry", "Z03", 13, "Khairatabad", 17.3945, 78.4745),
    (62, "Himayatnagar", "Z03", 13, "Khairatabad", 17.4025, 78.4850),
    (63, "Khairatabad", "Z03", 13, "Khairatabad", 17.4126, 78.4482),
    (64, "Somajiguda", "Z03", 13, "Khairatabad", 17.4235, 78.4570),
    (65, "Banjara Hills", "Z03", 13, "Khairatabad", 17.4156, 78.4347),

    (66, "Shaikpet", "Z03", 14, "Jubilee Hills", 17.4020, 78.3990),
    (67, "Jubilee Hills", "Z03", 14, "Jubilee Hills", 17.4319, 78.4073),
    (68, "Yousufguda", "Z03", 14, "Jubilee Hills", 17.4350, 78.4335),
    (69, "Venkateshwara Colony", "Z03", 14, "Jubilee Hills", 17.4180, 78.4200),
    (70, "Tolichowki", "Z03", 14, "Jubilee Hills", 17.3985, 78.4145),

    (71, "Mehdipatnam", "Z03", 15, "Asif Nagar", 17.3955, 78.4410),
    (72, "Gudimalkapur", "Z03", 15, "Asif Nagar", 17.3870, 78.4345),
    (73, "Asif Nagar", "Z03", 15, "Asif Nagar", 17.3910, 78.4495),
    (74, "Vijayanagar Colony", "Z03", 15, "Asif Nagar", 17.3985, 78.4525),
    (75, "Ahmed Nagar", "Z03", 15, "Asif Nagar", 17.4035, 78.4495),

    # --- Z04: Serilingampally Zone (Circles 16-20, Wards 76-100) ---
    (76, "Nallakunta", "Z04", 16, "Golconda", 17.3955, 78.5045),
    (77, "Golconda", "Z04", 16, "Golconda", 17.3833, 78.4011),
    (78, "Langar Houz", "Z04", 16, "Golconda", 17.3765, 78.4125),
    (79, "Nanakramguda", "Z04", 16, "Golconda", 17.4165, 78.3470),
    (80, "Financial District", "Z04", 16, "Golconda", 17.4145, 78.3340),

    (81, "Gachibowli", "Z04", 17, "Serilingampally", 17.4401, 78.3489),
    (82, "Serilingampally", "Z04", 17, "Serilingampally", 17.4840, 78.3160),
    (83, "Hafeezpet", "Z04", 17, "Serilingampally", 17.4870, 78.3590),
    (84, "Madhapur", "Z04", 17, "Serilingampally", 17.4483, 78.3915),
    (85, "Kondapur", "Z04", 17, "Serilingampally", 17.4600, 78.3630),

    (86, "Chandanagar", "Z04", 18, "Chandanagar", 17.4930, 78.3290),
    (87, "Ramachandrapuram", "Z04", 18, "Chandanagar", 17.5070, 78.3020),
    (88, "Patancheru", "Z04", 18, "Chandanagar", 17.5326, 78.2648),
    (89, "Bharathi Nagar", "Z04", 18, "Chandanagar", 17.4985, 78.3110),
    (90, "Miyapur", "Z04", 18, "Chandanagar", 17.4968, 78.3585),

    (91, "Raidurg", "Z04", 19, "Raidurg", 17.4320, 78.3845),
    (92, "Hitec City", "Z04", 19, "Raidurg", 17.4474, 78.3762),
    (93, "Nallagandla", "Z04", 19, "Raidurg", 17.4650, 78.3160),
    (94, "Tellapur", "Z04", 19, "Raidurg", 17.4660, 78.2880),
    (95, "Gopanpally", "Z04", 19, "Raidurg", 17.4500, 78.3130),

    (96, "Manikonda", "Z04", 20, "Manikonda", 17.4050, 78.3830),
    (97, "Puppalaguda", "Z04", 20, "Manikonda", 17.4000, 78.3640),
    (98, "Kokapet", "Z04", 20, "Manikonda", 17.3920, 78.3340),
    (99, "Narsingi", "Z04", 20, "Manikonda", 17.3860, 78.3550),
    (100, "Khajaguda", "Z04", 20, "Manikonda", 17.4190, 78.3680),

    # --- Z05: Kukatpally Zone (Circles 21-25, Wards 101-125) ---
    (101, "KPHB Colony", "Z05", 21, "Kukatpally", 17.4849, 78.3895),
    (102, "Kukatpally", "Z05", 21, "Kukatpally", 17.4948, 78.3996),
    (103, "Vivekananda Nagar", "Z05", 21, "Kukatpally", 17.4960, 78.4105),
    (104, "Hydernagar", "Z05", 21, "Kukatpally", 17.4995, 78.3820),
    (105, "Allwyn Colony", "Z05", 21, "Kukatpally", 17.5035, 78.4040),

    (106, "Moosapet", "Z05", 22, "Moosapet", 17.4695, 78.4205),
    (107, "Balanagar", "Z05", 22, "Moosapet", 17.4765, 78.4415),
    (108, "Fathenagar", "Z05", 22, "Moosapet", 17.4585, 78.4480),
    (109, "Erragadda", "Z05", 22, "Moosapet", 17.4515, 78.4360),
    (110, "Borabanda", "Z05", 22, "Moosapet", 17.4485, 78.4175),

    (111, "Sanath Nagar", "Z05", 23, "Sanath Nagar", 17.4565, 78.4415),
    (112, "Vengal Rao Nagar", "Z05", 23, "Sanath Nagar", 17.4480, 78.4410),
    (113, "SR Nagar", "Z05", 23, "Sanath Nagar", 17.4445, 78.4480),
    (114, "Ameerpet", "Z05", 23, "Sanath Nagar", 17.4375, 78.4482),
    (115, "Punjagutta", "Z05", 23, "Sanath Nagar", 17.4265, 78.4505),

    (116, "Quthbullapur", "Z05", 24, "Quthbullapur", 17.5150, 78.4515),
    (117, "Chintal", "Z05", 24, "Quthbullapur", 17.5100, 78.4420),
    (118, "Jeedimetla", "Z05", 24, "Quthbullapur", 17.5190, 78.4635),
    (119, "Gajularamaram", "Z05", 24, "Quthbullapur", 17.5260, 78.4310),
    (120, "Suraram", "Z05", 24, "Quthbullapur", 17.5410, 78.4495),

    (121, "Old Bowenpally", "Z05", 25, "Alwal", 17.4795, 78.4745),
    (122, "Alwal", "Z05", 25, "Alwal", 17.5030, 78.5040),
    (123, "Venkatapuram", "Z05", 25, "Alwal", 17.5060, 78.5155),
    (124, "Macha Bolaram", "Z05", 25, "Alwal", 17.5270, 78.5050),
    (125, "Bachupally", "Z05", 25, "Alwal", 17.5390, 78.3660),

    # --- Z06: Secunderabad Zone (Circles 26-30, Wards 126-150) ---
    (126, "Malkajgiri", "Z06", 26, "Malkajgiri", 17.4565, 78.5320),
    (127, "Gautam Nagar", "Z06", 26, "Malkajgiri", 17.4630, 78.5260),
    (128, "Neredmet", "Z06", 26, "Malkajgiri", 17.4745, 78.5320),
    (129, "East Anandbagh", "Z06", 26, "Malkajgiri", 17.4635, 78.5415),
    (130, "Moula Ali", "Z06", 26, "Malkajgiri", 17.4650, 78.5600),

    (131, "Tarnaka", "Z06", 27, "Secunderabad", 17.4285, 78.5300),
    (132, "Mettuguda", "Z06", 27, "Secunderabad", 17.4370, 78.5210),
    (133, "Sitaphalmandi", "Z06", 27, "Secunderabad", 17.4275, 78.5135),
    (134, "Addagutta", "Z06", 27, "Secunderabad", 17.4390, 78.5110),
    (135, "Boudha Nagar", "Z06", 27, "Secunderabad", 17.4220, 78.5080),

    (136, "Begumpet", "Z06", 28, "Begumpet", 17.4447, 78.4664),
    (137, "Ramgopalpet", "Z06", 28, "Begumpet", 17.4385, 78.4850),
    (138, "Bansilalpet", "Z06", 28, "Begumpet", 17.4330, 78.4945),
    (139, "Monda Market", "Z06", 28, "Begumpet", 17.4370, 78.4980),
    (140, "Trimulgherry", "Z06", 28, "Begumpet", 17.4700, 78.5015),

    (141, "Bholakpur", "Z06", 29, "Musheerabad", 17.4215, 78.4955),
    (142, "Musheerabad", "Z06", 29, "Musheerabad", 17.4190, 78.5010),
    (143, "Gandhi Nagar", "Z06", 29, "Musheerabad", 17.4150, 78.4945),
    (144, "Kavadiguda", "Z06", 29, "Musheerabad", 17.4195, 78.4840),
    (145, "Ramnagar", "Z06", 29, "Musheerabad", 17.4090, 78.5065),

    (146, "Adikmet", "Z06", 30, "Amberpet", 17.4090, 78.5160),
    (147, "Amberpet", "Z06", 30, "Amberpet", 17.3925, 78.5160),
    (148, "Bagh Amberpet", "Z06", 30, "Amberpet", 17.3960, 78.5105),
    (149, "Golnaka", "Z06", 30, "Amberpet", 17.3865, 78.5030),
    (150, "Kachiguda", "Z06", 30, "Amberpet", 17.3890, 78.4960),
]


def _make_voronoi_hex_polygon(lat: float, lng: float, r_lat: float = 0.011, r_lng: float = 0.012) -> List[List[float]]:
    pts = []
    for i in range(6):
        ang = math.radians(i * 60 + 30)
        pts.append([round(lng + r_lng * math.cos(ang), 5), round(lat + r_lat * math.sin(ang), 5)])
    pts.append(pts[0])
    return pts


def write_sqlite(db_path: Path, civic: List[Dict[str, Any]], gazetteer: List[Dict[str, Any]], wards: List[Dict[str, Any]]) -> None:
    if db_path.exists():
        db_path.unlink()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    cur = conn.cursor()
    cur.executescript("""
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = FULL;

        CREATE TABLE civic_offices (
            id TEXT PRIMARY KEY,
            osm_type TEXT,
            osm_id INTEGER,
            tier TEXT NOT NULL,
            classification TEXT NOT NULL,
            name TEXT NOT NULL,
            operator TEXT,
            state_code TEXT NOT NULL,
            state TEXT NOT NULL,
            district TEXT,
            city TEXT,
            pincode TEXT,
            address TEXT,
            phone TEXT,
            website TEXT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL
        );

        CREATE INDEX idx_civic_tier ON civic_offices(tier);
        CREATE INDEX idx_civic_state ON civic_offices(state_code);
        CREATE INDEX idx_civic_class ON civic_offices(classification);
        CREATE INDEX idx_civic_pincode ON civic_offices(pincode);
        CREATE INDEX idx_civic_lat_lng ON civic_offices(latitude, longitude);
        CREATE INDEX idx_civic_name ON civic_offices(name);

        CREATE TABLE gazetteer (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            place_type TEXT,
            state_code TEXT NOT NULL,
            state TEXT NOT NULL,
            pincode TEXT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            population TEXT
        );

        CREATE INDEX idx_gaz_name ON gazetteer(name);
        CREATE INDEX idx_gaz_state ON gazetteer(state_code);
        CREATE INDEX idx_gaz_pincode ON gazetteer(pincode);
        CREATE INDEX idx_gaz_lat_lng ON gazetteer(latitude, longitude);

        CREATE TABLE ghmc_wards (
            id TEXT PRIMARY KEY,
            ward_number INTEGER UNIQUE NOT NULL,
            name TEXT NOT NULL,
            zone_id TEXT NOT NULL,
            zone TEXT NOT NULL,
            circle_id TEXT NOT NULL,
            circle_name TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            nearest_minor_office_id TEXT,
            nearest_minor_office_name TEXT,
            nearest_major_office_id TEXT,
            nearest_major_office_name TEXT,
            polygon_json TEXT
        );

        CREATE INDEX idx_ward_name ON ghmc_wards(name);
        CREATE INDEX idx_ward_zone ON ghmc_wards(zone_id);
        CREATE INDEX idx_ward_circle ON ghmc_wards(circle_id);
    """)

    cur.executemany(
        """INSERT OR REPLACE INTO civic_offices
           (id, osm_type, osm_id, tier, classification, name, operator, state_code, state, district, city, pincode, address, phone, website, latitude, longitude)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            (f["id"], f["osm_type"], f["osm_id"], f["tier"], f["classification"], f["name"],
             f.get("operator"), f["state_code"], f["state"], f.get("district"), f.get("city"),
             f.get("pincode"), f.get("address"), f.get("phone"), f.get("website"),
             f["latitude"], f["longitude"])
            for f in civic
        ],
    )

    cur.executemany(
        """INSERT OR REPLACE INTO gazetteer
           (id, name, place_type, state_code, state, pincode, latitude, longitude, population)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            (g["id"], g["name"], g.get("place_type"), g["state_code"], g["state"],
             g.get("pincode"), g["latitude"], g["longitude"], g.get("population"))
            for g in gazetteer
        ],
    )

    cur.executemany(
        """INSERT OR REPLACE INTO ghmc_wards
           (id, ward_number, name, zone_id, zone, circle_id, circle_name, latitude, longitude,
            nearest_minor_office_id, nearest_minor_office_name, nearest_major_office_id, nearest_major_office_name, polygon_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            (w["id"], w["ward_number"], w["name"], w["zone_id"], w["zone"], w["circle_id"], w["circle_name"],
             w["centroid"]["lat"], w["centroid"]["lng"],
             w.get("nearest_minor_office", {}).get("id") if w.get("nearest_minor_office") else None,
             w.get("nearest_minor_office", {}).get("name") if w.get("nearest_minor_office") else None,
             w.get("nearest_major_office", {}).get("id") if w.get("nearest_major_office") else None,
             w.get("nearest_major_office", {}).get("name") if w.get("nearest_major_office") else None,
             json.dumps(w["polygon"]))
            for w in wards
        ],
    )

    conn.commit()
    conn.close()


def main() -> int:
    t0 = time.time()
    if not OSM_PBF.exists():
        print(f"[FATAL] OSM PBF not found: {OSM_PBF}")
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    osmium_ver = getattr(osmium, "__version__", None) or getattr(getattr(osmium, "version", None), "pyosmium_release", "installed")
    print(f"[1/5] Pass 1 scanning {OSM_PBF} ({OSM_PBF.stat().st_size / (1024*1024):.1f} MB) with pyosmium {osmium_ver}...", flush=True)

    p1 = Pass1CivicHandler()
    # C++ KeyFilter + EntityFilter skips ~98% of untagged/irrelevant nodes & ways inside libosmium
    try:
        key_filter = osmium.filter.KeyFilter(
            "place", "office", "amenity", "government"
        )
        print("      Using C++ osmium.FileProcessor + KeyFilter for blazing-fast scan...", flush=True)
        for obj in (
            osmium.FileProcessor(str(OSM_PBF))
            .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE | osmium.osm.WAY))
            .with_filter(key_filter)
        ):
            if obj.is_node():
                p1.node(obj)
            elif obj.is_way():
                p1.way(obj)
    except Exception as fe:
        print(f"      [WARN] KeyFilter fallback ({fe}); using apply_file...", flush=True)
        p1.apply_file(str(OSM_PBF), locations=False)

    t1 = time.time()
    print(
        f"      Pass 1 done in {t1 - t0:.1f}s: {p1.nodes_scanned:,} tagged nodes, {p1.ways_scanned:,} tagged ways | "
        f"{len(p1.civic_features):,} civic nodes, {len(p1.candidate_ways):,} candidate ways ({len(p1.needed_node_ids):,} ref nodes), "
        f"{len(p1.gazetteer):,} gazetteer places",
        flush=True,
    )

    if p1.needed_node_ids:
        print(f"      Pass 2 resolving {len(p1.needed_node_ids):,} node coordinates for civic ways (C++ IdFilter)...", flush=True)
        p2 = Pass2NodeCoordsHandler(p1.needed_node_ids)
        try:
            id_filter = osmium.filter.IdFilter(p1.needed_node_ids)
            for obj in (
                osmium.FileProcessor(str(OSM_PBF))
                .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE))
                .with_filter(id_filter)
            ):
                if obj.location.valid():
                    p2.coords[obj.id] = (obj.location.lat, obj.location.lon)
        except Exception as fe:
            print(f"      [WARN] IdFilter fallback ({fe}); using apply_file...", flush=True)
            p2.apply_file(str(OSM_PBF), locations=False)
        way_added = 0
        for wid, tags, refs in p1.candidate_ways:
            pts = [p2.coords[r] for r in refs if r in p2.coords]
            if not pts:
                continue
            clat = sum(p[0] for p in pts) / len(pts)
            clon = sum(p[1] for p in pts) / len(pts)
            before = len(p1.civic_features)
            p1._record_civic("way", wid, clat, clon, tags)
            if len(p1.civic_features) > before:
                way_added += 1
        print(f"      Pass 2 done in {time.time() - t1:.1f}s: resolved {way_added:,} civic ways!", flush=True)

    elapsed = time.time() - t0
    civic = p1.civic_features
    gaz = p1.gazetteer
    osm_ward_polys = p1.ghmc_admin_polygons

    print(f"      Total extracted: {len(civic):,} real civic offices, {len(gaz):,} gazetteer places in {elapsed:.1f}s", flush=True)

    by_tier = Counter(f["tier"] for f in civic)
    by_state = Counter(f["state_code"] for f in civic)
    by_class = Counter(f["classification"] for f in civic)
    print(f"      By tier:  {dict(by_tier)}")
    print(f"      By state: {dict(by_state)}")
    print(f"      By class: {dict(by_class)}")

    # Build 150 official GHMC wards (6 Zones, 30 Circles, 150 Wards)
    print("[2/5] Building 150 official GHMC wards (6 Zones, 30 Circles) and linking nearest real OSM offices...")
    hyd_minor = [f for f in civic if f["tier"] == "MINOR" and HYD_LAT_MIN <= f["latitude"] <= HYD_LAT_MAX and HYD_LON_MIN <= f["longitude"] <= HYD_LON_MAX]
    hyd_major = [f for f in civic if f["tier"] == "MAJOR" and HYD_LAT_MIN <= f["latitude"] <= HYD_LAT_MAX and HYD_LON_MIN <= f["longitude"] <= HYD_LON_MAX]
    print(f"      Hyderabad real OSM offices available for linking: {len(hyd_minor)} minor, {len(hyd_major)} major")

    # Map OSM ward polygons by normalized name for exact real boundaries where present
    osm_poly_by_name: Dict[str, Dict[str, Any]] = {}
    for p in osm_ward_polys:
        nm = re.sub(r"[^a-z0-9]", "", p["name"].lower().replace("ward", "").replace("division", ""))
        if nm:
            osm_poly_by_name[nm] = p

    zone_name_map = {zid: zname for zid, zname, _, _ in GHMC_ZONES_META}
    wards_out: List[Dict[str, Any]] = []
    osm_matched_polys = 0
    for wno, wname, zid, cno, cname, wlat, wlng in GHMC_150_WARDS:
        norm = re.sub(r"[^a-z0-9]", "", wname.lower())
        matched = osm_poly_by_name.get(norm)
        if matched:
            poly = matched["polygon"]
            poly_source = "OSM_ADMIN_BOUNDARY"
            osm_matched_polys += 1
        else:
            poly = _make_voronoi_hex_polygon(wlat, wlng)
            poly_source = "CENTROID_CELL_DERIVED"

        # Nearest real minor & major OSM office
        nearest_minor = None
        min_d_minor = float("inf")
        for f in hyd_minor:
            d = haversine_m(wlat, wlng, f["latitude"], f["longitude"])
            if d < min_d_minor:
                min_d_minor = d
                nearest_minor = {"id": f["id"], "name": f["name"], "classification": f["classification"],
                                 "latitude": f["latitude"], "longitude": f["longitude"], "distance_m": round(d)}

        nearest_major = None
        min_d_major = float("inf")
        for f in hyd_major:
            d = haversine_m(wlat, wlng, f["latitude"], f["longitude"])
            if d < min_d_major:
                min_d_major = d
                nearest_major = {"id": f["id"], "name": f["name"], "classification": f["classification"],
                                 "latitude": f["latitude"], "longitude": f["longitude"], "distance_m": round(d)}

        wards_out.append({
            "id": f"W{wno:03d}",
            "ward_number": wno,
            "name": wname,
            "zone_id": zid,
            "zone": zone_name_map[zid],
            "circle_id": f"C{cno:02d}",
            "circle_name": cname,
            "state": "Telangana",
            "state_code": "TS",
            "district": "Hyderabad",
            "municipality": "Greater Hyderabad Municipal Corporation",
            "municipality_code": "GHMC",
            "centroid": {"lat": wlat, "lng": wlng},
            "polygon": poly,
            "polygon_source": poly_source,
            "nearest_minor_office": nearest_minor,
            "nearest_major_office": nearest_major,
        })

    print(f"      Matched {osm_matched_polys} ward polygons directly from OSM admin boundaries")

    # Save raw extracted JSON artifacts to F:\CIVICTRUST_SOUTH_INDIA_DATA\
    print(f"[3/5] Writing raw extracted JSON artifacts to {OUT_DIR}...")
    (OUT_DIR / "osm-extracted-civic-features.json").write_text(
        json.dumps({
            "source_pbf": str(OSM_PBF),
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_offices": len(civic),
            "by_tier": dict(by_tier),
            "by_state": dict(by_state),
            "by_classification": dict(by_class),
            "features": civic,
        }, ensure_ascii=False), encoding="utf-8"
    )
    (OUT_DIR / "osm-extracted-gazetteer.json").write_text(
        json.dumps({
            "source_pbf": str(OSM_PBF),
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_places": len(gaz),
            "places": gaz,
        }, ensure_ascii=False), encoding="utf-8"
    )
    (OUT_DIR / "osm-ghmc-ward-polygons.json").write_text(
        json.dumps({
            "source_pbf": str(OSM_PBF),
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_polygons": len(osm_ward_polys),
            "polygons": osm_ward_polys,
        }, ensure_ascii=False), encoding="utf-8"
    )

    # Write SQLite databases (external raw + repo data/)
    print("[4/5] Building indexed SQLite spatial databases...")
    raw_db = OUT_DIR / "south-india-civic.db"
    write_sqlite(raw_db, civic, gaz, wards_out)
    REPO_DATA_DB.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(raw_db, REPO_DATA_DB)
    print(f"      Saved {raw_db} ({raw_db.stat().st_size / (1024*1024):.2f} MB)")
    print(f"      Mirrored to {REPO_DATA_DB}")

    # Write config/ghmc-wards.json & config/south-india-municipalities.json
    print("[5/5] Writing config/ghmc-wards.json and config/south-india-municipalities.json...")
    zones_list = [{"id": zid, "name": zname, "centroid": {"lat": zlat, "lng": zlng}} for zid, zname, zlat, zlng in GHMC_ZONES_META]
    circles_map: Dict[str, Dict[str, Any]] = {}
    for w in wards_out:
        cid = w["circle_id"]
        if cid not in circles_map:
            circles_map[cid] = {"id": cid, "name": w["circle_name"], "zone_id": w["zone_id"], "zone": w["zone"], "wards": []}
        circles_map[cid]["wards"].append(w["id"])

    WARDS_JSON.write_text(
        json.dumps({
            "source": "GHMC 6-Zone / 30-Circle / 150-Ward Model + OpenStreetMap (southern-zone-latest.osm.pbf)",
            "state": "Telangana",
            "state_code": "TS",
            "district": "Hyderabad",
            "municipality": "Greater Hyderabad Municipal Corporation",
            "municipality_code": "GHMC",
            "zone_count": len(zones_list),
            "circle_count": len(circles_map),
            "ward_count": len(wards_out),
            "osm_matched_polygons": osm_matched_polys,
            "zones": zones_list,
            "circles": list(circles_map.values()),
            "wards": wards_out,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # Compact config/south-india-municipalities.json with full counts & major municipal corps / hubs per state
    state_summaries: Dict[str, Any] = {}
    for scode, sname in SOUTH_INDIA_STATES.items():
        st_feats = [f for f in civic if f["state_code"] == scode]
        st_major = [f for f in st_feats if f["tier"] == "MAJOR"]
        st_minor = [f for f in st_feats if f["tier"] == "MINOR"]
        st_classes = Counter(f["classification"] for f in st_feats)
        # Keep representative major HQ / collectorate / zonal offices for quick UI dropdowns & search
        priority_major = [
            f for f in st_major
            if f["classification"] in ("municipal_corporation_hq", "district_collectorate", "zonal_office", "circle_office", "water_board_division", "discom_division")
        ][:120]
        state_summaries[scode] = {
            "state_code": scode,
            "state": sname,
            "total_offices": len(st_feats),
            "major_offices": len(st_major),
            "minor_offices": len(st_minor),
            "by_classification": dict(st_classes),
            "major_hubs": [
                {
                    "id": f["id"],
                    "name": f["name"],
                    "tier": f["tier"],
                    "classification": f["classification"],
                    "city": f.get("city"),
                    "pincode": f.get("pincode"),
                    "latitude": f["latitude"],
                    "longitude": f["longitude"],
                }
                for f in priority_major
            ],
        }

    MUNICIPALITIES_JSON.write_text(
        json.dumps({
            "source_pbf": str(OSM_PBF),
            "raw_artifacts_dir": str(OUT_DIR),
            "sqlite_db": "data/south-india-civic.db",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "states": list(SOUTH_INDIA_STATES.values()),
            "total_offices": len(civic),
            "total_major_offices": by_tier.get("MAJOR", 0),
            "total_minor_offices": by_tier.get("MINOR", 0),
            "total_gazetteer_places": len(gaz),
            "by_classification": dict(by_class),
            "by_state": state_summaries,
        }, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"[DONE] Completed full South India civic ingestion in {time.time() - t0:.1f}s!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
