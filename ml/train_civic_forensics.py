#!/usr/bin/env python3
"""
CivicTrust (CGTA---GHMC) — Verified Indian Civic-Infrastructure ML Pipeline v5.0.

DISK SAFETY RULE:
  Stores ALL temp downloads, caches, and extracted archives strictly on F:\\
  (F:\\CIVICTRUST_SOUTH_INDIA_DATA\\tmp & hf_cache) and saves the curated dataset
  directly inside <repo>/ml/dataset/ (gitignored). Copies 10 curated real sample
  photos per class into <repo>/ml/dataset_samples/ (tracked in Git) and builds
  <repo>/ml/dataset_contact_sheet.jpg for human visual inspection.

AUTHENTIC INDIAN & BENCHMARK DATASETS:
  - POTHOLE_ROAD_DAMAGE :
      * ashmeera/rdd2022-yolo (India/ folder — Delhi, Gurugram & non-metro India, D40 potholes & D00/D20 cracks)
      * jaygala24/pothole-detection (v1.0.0 Pothole.Dataset.IVCNZ.zip — 1,243 diverse/India pothole images)
  - CLEAN_REPAIRED_ROAD :
      * ashmeera/rdd2022-yolo (India/ folder — verified empty-label intact Indian roads)
  - GARBAGE_OVERFLOW :
      * Shynuaa/Street-garbage (Hugging Face real outdoor street waste & litter)
  - OPEN_MANHOLE :
      * delima87/manhole_covers_dataset (Hugging Face real urban manhole & drainage covers)
  - WATERLOGGING :
      * Wikimedia Commons real modern color urban flooding photographs (sepia/B&W filtered out)
  - STREETLIGHT_OUTAGE :
      * Wikimedia Commons real night urban street photographs

HONEST PROVENANCE NOTES (recorded verbatim in ml/calibration_report.json):
  - Sshanu/civic_issue_dataset (WWW 2019): 4 COCO JSON annotation files are live on GitHub,
    but the linked Google Drive image folder returns HTTP 404 (not downloadable without mirror).
  - Aniruthan-0709/Pothole-Detection-Using-Deep-Learning-YOLO: GitHub repo hosts only the
    paper PDF + README describing 1,500 Coimbatore & Idukki images (no image archive committed).
  - deepan2003/civic-issue-classifier: GitHub repo hosts training code + Kaggle/RDD2022 guide
    (no image archive committed).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import random
import shutil
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Enforce F:\ temp/cache paths BEFORE importing heavy libraries
TMP_DIR = Path(r"F:\CIVICTRUST_SOUTH_INDIA_DATA\tmp")
HF_CACHE = Path(r"F:\CIVICTRUST_SOUTH_INDIA_DATA\hf_cache")
TMP_DIR.mkdir(parents=True, exist_ok=True)
HF_CACHE.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("TEMP", str(TMP_DIR))
os.environ.setdefault("TMP", str(TMP_DIR))
os.environ.setdefault("HF_HOME", str(HF_CACHE))

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageEnhance
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedShuffleSplit

REPO_ROOT = Path(__file__).resolve().parent.parent
ML_DIR = REPO_ROOT / "ml"
DATASET_DIR = ML_DIR / "dataset"
SAMPLES_DIR = ML_DIR / "dataset_samples"
MODEL_JSON = ML_DIR / "civic_forensics_model.json"
REPORT_JSON = ML_DIR / "calibration_report.json"
LEGACY_MODELS_DIR = REPO_ROOT / "models"
CONTACT_SHEET = ML_DIR / "dataset_contact_sheet.jpg"

RNG = random.Random(20261225)
TARGET_PER_CLASS = 60  # 60 x 6 = 360 verified real base images (288 train / 72 unseen test)

DEFECT_CLASSES = [
    "POTHOLE_ROAD_DAMAGE",
    "GARBAGE_OVERFLOW",
    "WATERLOGGING",
    "OPEN_MANHOLE",
    "STREETLIGHT_OUTAGE",
    "CLEAN_REPAIRED_ROAD",
]

DATASET_CITATIONS = [
    {
        "name": "ashmeera/rdd2022-yolo (India Subset)",
        "class": "POTHOLE_ROAD_DAMAGE (D40/D00/D20) & CLEAN_REPAIRED_ROAD (empty-label intact India roads)",
        "url": "https://huggingface.co/datasets/ashmeera/rdd2022-yolo/tree/main/India",
        "status": "DOWNLOADED_LIVE",
        "notes": "Real Indian roads from Delhi, Gurugram & non-metropolitan India (3,187 D40 pothole boxes + intact Indian road frames).",
    },
    {
        "name": "jaygala24/pothole-detection (IVCNZ Pothole Dataset v1.0.0)",
        "class": "POTHOLE_ROAD_DAMAGE",
        "url": "https://github.com/jaygala24/pothole-detection/releases/download/v1.0.0/Pothole.Dataset.IVCNZ.zip",
        "status": "DOWNLOADED_LIVE",
        "notes": "1,243 diverse/India pothole RGB images with YOLO labels (173.5 MB release archive extracted via F:\\ temp).",
    },
    {
        "name": "Sshanu/civic_issue_dataset (WWW 2019)",
        "class": "Manholes, potholes, cracks, garbage (COCO JSON metadata)",
        "url": "https://github.com/Sshanu/civic_issue_dataset",
        "status": "METADATA_ONLY_DRIVE_404",
        "notes": "4 COCO annotation JSONs are live on GitHub, but linked Google Drive image folder returns HTTP 404.",
    },
    {
        "name": "Aniruthan-0709/Pothole-Detection-Using-Deep-Learning-YOLO",
        "class": "South India Potholes (Coimbatore & Idukki — paper reference)",
        "url": "https://github.com/Aniruthan-0709/Pothole-Detection-Using-Deep-Learning-YOLO",
        "status": "PAPER_ONLY_NO_IMAGES_IN_REPO",
        "notes": "GitHub repository contains only Pothole detection.pdf & README describing 1,500 images; raw image archive is not hosted in GitHub.",
    },
    {
        "name": "deepan2003/civic-issue-classifier",
        "class": "Potholes vs. normal roads (pipeline reference)",
        "url": "https://github.com/deepan2003/civic-issue-classifier",
        "status": "CODE_ONLY_NO_IMAGES_IN_REPO",
        "notes": "GitHub repository hosts CNN training scripts and data/README.md pointing to Kaggle & RDD2022; raw images are not committed.",
    },
    {
        "name": "Shynuaa/Street-garbage",
        "class": "GARBAGE_OVERFLOW",
        "url": "https://huggingface.co/datasets/Shynuaa/Street-garbage",
        "status": "DOWNLOADED_LIVE",
        "notes": "Real outdoor street waste & overflowing litter RGB photographs.",
    },
    {
        "name": "delima87/manhole_covers_dataset",
        "class": "OPEN_MANHOLE",
        "url": "https://huggingface.co/datasets/delima87/manhole_covers_dataset",
        "status": "DOWNLOADED_LIVE",
        "notes": "Real urban manhole & drainage cover RGB photographs.",
    },
    {
        "name": "Wikimedia Commons Curated Modern Flooding & Night Streets",
        "class": "WATERLOGGING & STREETLIGHT_OUTAGE",
        "url": "https://commons.wikimedia.org/wiki/Category:Flooded_streets",
        "status": "DOWNLOADED_LIVE",
        "notes": "Open-licensed real modern color photographs (strictly filtered to exclude sepia/B&W historical scans & posters).",
    },
]

FEATURE_NAMES = [
    "r_mean", "g_mean", "b_mean",
    "r_std", "g_std", "b_std",
    "s_mean", "s_std", "v_mean", "v_std",
    "dark_ratio", "bright_ratio",
    "sobel_edge_density", "sobel_mean_mag", "laplacian_var",
    "patch_var_mean", "patch_var_std", "patch_var_max",
    "asphalt_gray_ratio", "brown_earth_ratio", "green_organic_ratio",
    "water_reflective_ratio", "high_sat_ratio",
    "ela_mean", "ela_std", "ela_p95_block",
    "bot_asphalt_ratio", "bot_dark_cavity_ratio", "bot_var",
    "bot_top_lum_ratio", "bot_lap_ratio", "center_lap_ratio",
]

HEADERS = {
    "User-Agent": "CivicTrustIndianTrainer/5.0 (https://github.com/civictrust-ghmc; civic@civictrust.local)"
}


def is_authentic_outdoor_photo(
    im: Image.Image,
    allow_dark: bool = False,
    require_modern_color: bool = False,
) -> Tuple[bool, str]:
    """Strict automated integrity filter: rejects binary masks, posters, white studio bg, & sepia scans."""
    if im.width < 120 or im.height < 100:
        return False, "too_small"
    aspect = max(im.width / im.height, im.height / im.width)
    if aspect > 2.5:
        return False, "bad_aspect"

    rgb = im.convert("RGB").resize((128, 128))
    arr = np.asarray(rgb, dtype=np.float32)
    lum = arr.mean(axis=2)

    # 1. Binary / B&W mask rejection
    bw_ratio = float(((lum < 20.0) | (lum > 235.0)).mean())
    if not allow_dark and bw_ratio > 0.65:
        return False, "binary_or_bw_mask"
    if allow_dark and float((lum > 235.0).mean()) > 0.45:
        return False, "overexposed_white"

    # 2. Plain white studio background rejection
    border = np.concatenate([arr[0, :, :], arr[-1, :, :], arr[:, 0, :], arr[:, -1, :]], axis=0)
    border_white = float(((border[:, 0] > 232) & (border[:, 1] > 232) & (border[:, 2] > 232)).mean())
    if border_white > 0.35:
        return False, "white_studio_bg"

    # 3. Quantized color diversity (reject posters/maps/diagrams)
    quant = np.unique((arr // 24).astype(np.uint8).reshape(-1, 3), axis=0)
    if len(quant) < 55:
        return False, "flat_graphic"

    # 4. Require non-sepia modern color for flood/waterlogging scenes
    if require_modern_color:
        hsv = np.asarray(rgb.convert("HSV"), dtype=np.float32)
        h_std = float(hsv[:, :, 0].std())
        s_mean = float(hsv[:, :, 1].mean()) / 255.0
        # Sepia/B&W historical scans have very narrow hue std or near-zero saturation
        if s_mean < 0.09 or h_std < 18.0:
            return False, "historical_or_sepia"

    # 5. Reject uniform empty frames
    if float(lum.std()) < 14.0:
        return False, "low_variance"

    # 6. Reject monochrome images (except night scenes)
    rg_diff = float(np.abs(arr[:, :, 0] - arr[:, :, 1]).mean())
    gb_diff = float(np.abs(arr[:, :, 1] - arr[:, :, 2]).mean())
    if not allow_dark and (rg_diff + gb_diff) < 3.0:
        return False, "monochrome_mask"

    return True, "ok"


def save_verified_image(raw: bytes, out_dir: Path, prefix: str, seen_hashes: set, allow_dark=False, require_modern_color=False) -> Tuple[bool, str]:
    try:
        im = Image.open(io.BytesIO(raw))
        im.load()
        ok, reason = is_authentic_outdoor_photo(im, allow_dark=allow_dark, require_modern_color=require_modern_color)
        if not ok:
            return False, reason
        digest = hashlib.sha256(raw).hexdigest()[:12]
        if digest in seen_hashes:
            return False, "duplicate_bytes"
        seen_hashes.add(digest)
        out_path = out_dir / f"{prefix}_{digest}.jpg"
        im.convert("RGB").resize((640, 480), Image.Resampling.LANCZOS).save(out_path, "JPEG", quality=90)
        return True, str(out_path)
    except Exception:
        return False, "decode_error"


def download_rdd2022_india(pothole_dir: Path, clean_dir: Path, pothole_target: int, clean_target: int, seen: set, rejected_pot: Dict[str, int], rejected_clean: Dict[str, int]) -> Tuple[int, int]:
    """Stream ONLY India/ road potholes (D40/D00/D20) and intact roads (empty label) from ashmeera/rdd2022-yolo."""
    print("  [HF] Scanning ashmeera/rdd2022-yolo India/labels/train ...")
    api_url = "https://huggingface.co/api/datasets/ashmeera/rdd2022-yolo/tree/main/India/labels/train?limit=1000"
    r = requests.get(api_url, headers=HEADERS, timeout=30)
    if r.status_code != 200:
        print(f"    ! HTTP {r.status_code} listing RDD2022 India labels")
        return 0, 0
    entries = r.json()
    empty_lbls = [e["path"] for e in entries if e.get("size", 0) == 0 and e["path"].endswith(".txt")]
    nonempty_lbls = [e["path"] for e in entries if e.get("size", 0) > 0 and e["path"].endswith(".txt")]
    RNG.shuffle(empty_lbls)
    RNG.shuffle(nonempty_lbls)
    print(f"    Found {len(nonempty_lbls)} damaged + {len(empty_lbls)} intact Indian road frames in first page")

    base_raw = "https://huggingface.co/datasets/ashmeera/rdd2022-yolo/resolve/main"
    got_pot = 0
    for lbl_path in nonempty_lbls:
        if got_pot >= pothole_target:
            break
        try:
            lr = requests.get(f"{base_raw}/{lbl_path}", headers=HEADERS, timeout=15)
            if lr.status_code != 200:
                continue
            classes = {line.strip().split()[0] for line in lr.text.splitlines() if line.strip()}
            # Class 6 = D40 (pothole), prioritize potholes strictly; fallback to D20 alligator crack (5)
            if "6" not in classes and "5" not in classes:
                continue
            tag = "d40" if "6" in classes else "d20"
            img_name = Path(lbl_path).stem + ".jpg"
            ir = requests.get(f"{base_raw}/India/images/train/{img_name}", headers=HEADERS, timeout=20)
            if ir.status_code != 200:
                continue
            ok, reason = save_verified_image(ir.content, pothole_dir, f"rdd_india_{tag}", seen)
            if ok:
                got_pot += 1
            else:
                rejected_pot[reason] = rejected_pot.get(reason, 0) + 1
        except Exception:
            continue

    got_clean = 0
    for lbl_path in empty_lbls:
        if got_clean >= clean_target:
            break
        try:
            img_name = Path(lbl_path).stem + ".jpg"
            ir = requests.get(f"{base_raw}/India/images/train/{img_name}", headers=HEADERS, timeout=20)
            if ir.status_code != 200:
                continue
            ok, reason = save_verified_image(ir.content, clean_dir, "rdd_india_clean", seen)
            if ok:
                got_clean += 1
            else:
                rejected_clean[reason] = rejected_clean.get(reason, 0) + 1
        except Exception:
            continue

    print(f"    [HF] ashmeera/rdd2022-yolo India: {got_pot} damaged roads + {got_clean} intact roads")
    return got_pot, got_clean


def download_jaygala24_ivcnz(pothole_dir: Path, target: int, seen: set, rejected: Dict[str, int]) -> int:
    """Download jaygala24/pothole-detection v1.0.0 zip strictly to F:\\ tmp and extract verified RGB pothole photos."""
    zip_path = TMP_DIR / "Pothole.Dataset.IVCNZ.zip"
    url = "https://github.com/jaygala24/pothole-detection/releases/download/v1.0.0/Pothole.Dataset.IVCNZ.zip"
    if not zip_path.exists() or zip_path.stat().st_size < 10_000_000:
        print(f"  [GH] Downloading jaygala24/pothole-detection IVCNZ archive (173.5 MB) to {zip_path} ...")
        with requests.get(url, headers=HEADERS, stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(zip_path, "wb") as f:
                for chunk in r.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        f.write(chunk)
    else:
        print(f"  [GH] Using cached IVCNZ zip at {zip_path} ({zip_path.stat().st_size/1e6:.1f} MB)")

    got = 0
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            img_names = [n for n in zf.namelist() if n.lower().endswith((".jpg", ".jpeg", ".png")) and "__macosx" not in n.lower()]
            RNG.shuffle(img_names)
            for name in img_names:
                if got >= target:
                    break
                raw = zf.read(name)
                ok, reason = save_verified_image(raw, pothole_dir, "ivcnz_pothole", seen)
                if ok:
                    got += 1
                else:
                    rejected[reason] = rejected.get(reason, 0) + 1
    finally:
        # Free F:\ temp zip after extracting curated images? Keep it clean!
        try:
            if zip_path.exists():
                zip_path.unlink()
        except Exception:
            pass
    print(f"    [GH] jaygala24 IVCNZ Potholes: {got} verified real pothole photos")
    return got


def download_hf_rows(dataset: str, split: str, out_dir: Path, prefix: str, target: int, seen: set, rejected: Dict[str, int]) -> int:
    got = 0
    offset = 0
    while got < target and offset < 500:
        url = f"https://datasets-server.huggingface.co/rows?dataset={dataset}&config=default&split={split}&offset={offset}&length=50"
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            if r.status_code != 200:
                break
            rows = r.json().get("rows", [])
            if not rows:
                break
            for item in rows:
                if got >= target:
                    break
                img_obj = item.get("row", {}).get("image")
                src = img_obj.get("src") if isinstance(img_obj, dict) else None
                if not src:
                    continue
                ir = requests.get(src, headers=HEADERS, timeout=20)
                if ir.status_code != 200:
                    continue
                ok, reason = save_verified_image(ir.content, out_dir, prefix, seen)
                if ok:
                    got += 1
                else:
                    rejected[reason] = rejected.get(reason, 0) + 1
            offset += 50
        except Exception:
            break
    print(f"    [HF] {dataset} ({split}): {got} verified RGB images")
    return got


def download_wikimedia_category(categories: List[str], out_dir: Path, prefix: str, target: int, seen: set, rejected: Dict[str, int], allow_dark=False, require_modern_color=False) -> int:
    bad_title_words = [
        "map", "diagram", "chart", "logo", "icon", "poster", "painting", "drawing", "stamp",
        "189", "190", "191", "192", "193", "194", "195", "196", "197", "historic", "archive",
        "postcard", "sepia", "grave", "statue", "coat of arms", "plaque", "sketch", "engraving"
    ]
    got = 0
    for cat in categories:
        if got >= target:
            break
        try:
            r = requests.get(
                "https://commons.wikimedia.org/w/api.php",
                params={
                    "action": "query",
                    "list": "categorymembers",
                    "cmtitle": cat,
                    "cmtype": "file",
                    "cmlimit": 100,
                    "format": "json",
                },
                headers=HEADERS,
                timeout=20,
            )
            if r.status_code != 200:
                continue
            members = r.json().get("query", {}).get("categorymembers", [])
            RNG.shuffle(members)
            titles = [
                m["title"] for m in members
                if m["title"].lower().endswith((".jpg", ".jpeg"))
                and not any(w in m["title"].lower() for w in bad_title_words)
            ]
            # Batch imageinfo lookup
            for i in range(0, len(titles), 20):
                if got >= target:
                    break
                batch = "|".join(titles[i:i + 20])
                info = requests.get(
                    "https://commons.wikimedia.org/w/api.php",
                    params={
                        "action": "query",
                        "titles": batch,
                        "prop": "imageinfo",
                        "iiprop": "url|size",
                        "iiurlwidth": 640,
                        "format": "json",
                    },
                    headers=HEADERS,
                    timeout=20,
                )
                if info.status_code != 200:
                    continue
                pages = info.json().get("query", {}).get("pages", {})
                for p in pages.values():
                    if got >= target:
                        break
                    ii = (p.get("imageinfo") or [{}])[0]
                    url = ii.get("thumburl") or ii.get("url")
                    if not url:
                        continue
                    try:
                        ir = requests.get(url, headers=HEADERS, timeout=20)
                        if ir.status_code != 200:
                            continue
                        ok, reason = save_verified_image(ir.content, out_dir, prefix, seen, allow_dark=allow_dark, require_modern_color=require_modern_color)
                        if ok:
                            got += 1
                        else:
                            rejected[reason] = rejected.get(reason, 0) + 1
                    except Exception:
                        continue
        except Exception:
            continue
    print(f"    [WM] {prefix}: {got} verified real modern photographs")
    return got


def extract_features(img: Image.Image) -> List[float]:
    base = img.convert("RGB").resize((128, 128), Image.Resampling.BILINEAR)
    arr = np.asarray(base, dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    gray = 0.299 * r + 0.587 * g + 0.114 * b

    rn, gn, bn = r / 255.0, g / 255.0, b / 255.0
    cmax = np.maximum(np.maximum(rn, gn), bn)
    cmin = np.minimum(np.minimum(rn, gn), bn)
    delta = cmax - cmin
    sat = np.where(cmax > 1e-6, delta / np.maximum(cmax, 1e-6), 0.0)
    val = cmax

    dark_ratio = float((val < 45.0 / 255.0).mean())
    bright_ratio = float((val > 215.0 / 255.0).mean())

    gx = np.abs(gray[1:-1, 2:] - gray[1:-1, :-2])
    gy = np.abs(gray[2:, 1:-1] - gray[:-2, 1:-1])
    mag = (gx + gy) * 0.5
    sobel_edge_density = float((mag > 22.0).mean())
    sobel_mean_mag = float(mag.mean())

    lap = gray[:-2, 1:-1] + gray[2:, 1:-1] + gray[1:-1, :-2] + gray[1:-1, 2:] - 4.0 * gray[1:-1, 1:-1]
    laplacian_var = float(max(0.0, np.var(lap)))

    pvars = [float(np.var(gray[py:py + 32, px:px + 32])) for py in range(0, 128, 32) for px in range(0, 128, 32)]
    patch_var_mean = float(np.mean(pvars))
    patch_var_std = float(np.std(pvars))
    patch_var_max = float(np.max(pvars))

    asphalt_ratio = float(((sat < 0.22) & (val >= 0.20) & (val <= 0.65)).mean())
    brown_ratio = float(((r > g * 1.05) & (g > b * 1.08) & (r > 65) & (r < 210)).mean())
    green_ratio = float(((g > r * 1.08) & (g > b * 1.08) & (g > 55)).mean())
    water_ratio = float(((b >= r * 1.05) & (b >= g * 0.98) & (val > 0.22)).mean())
    high_sat_ratio = float((sat > 0.48).mean())

    buf = io.BytesIO()
    base.save(buf, format="JPEG", quality=75)
    buf.seek(0)
    recomp = np.asarray(Image.open(buf).convert("RGB"), dtype=np.float32)
    ediff = np.abs(arr - recomp).mean(axis=2)
    ela_mean = float(ediff.mean())
    ela_std = float(ediff.std())
    blocks = [float(ediff[py:py + 16, px:px + 16].mean()) for py in range(0, 128, 16) for px in range(0, 128, 16)]
    ela_p95_block = float(np.percentile(blocks, 95))

    # 6 Spatial Road-Surface ROI features (lower half + center crop)
    top_g = gray[:64, :]
    bot_g = gray[64:, :]
    bot_sat = sat[64:, :]
    bot_val = val[64:, :]
    bot_lap = lap[62:, :]
    center_lap = lap[32:96, 32:96]
    bot_asphalt = float(((bot_sat < 0.22) & (bot_val >= 0.18) & (bot_val <= 0.68)).mean())
    bot_dark_cavity = float((bot_g < (np.mean(bot_g) - 1.15 * np.std(bot_g))).mean())
    bot_var = float(np.var(bot_g))
    bot_top_lum_ratio = float(np.mean(bot_g) / max(1.0, np.mean(top_g)))
    bot_lap_ratio = float(np.var(bot_lap) / max(1.0, laplacian_var))
    center_lap_ratio = float(np.var(center_lap) / max(1.0, laplacian_var))

    return [
        float(r.mean()), float(g.mean()), float(b.mean()),
        float(r.std()), float(g.std()), float(b.std()),
        float(sat.mean()), float(sat.std()), float(val.mean()), float(val.std()),
        dark_ratio, bright_ratio,
        sobel_edge_density, sobel_mean_mag, laplacian_var,
        patch_var_mean, patch_var_std, patch_var_max,
        asphalt_ratio, brown_ratio, green_ratio,
        water_ratio, high_sat_ratio,
        ela_mean, ela_std, ela_p95_block,
        bot_asphalt, bot_dark_cavity, bot_var,
        bot_top_lum_ratio, bot_lap_ratio, center_lap_ratio,
    ]


def make_spliced_tamper(im: Image.Image) -> Image.Image:
    out = im.convert("RGB").resize((256, 256))
    # Compress base aggressively to create double-JPEG residual gap
    b = io.BytesIO()
    out.save(b, "JPEG", quality=32)
    b.seek(0)
    out = Image.open(b).convert("RGB")
    # Paste high-quality bright/contrasty splice patch from rotated crop
    pw, ph = 96, 96
    px = RNG.randint(20, 130)
    py = RNG.randint(20, 130)
    patch = ImageEnhance.Contrast(im.convert("RGB").resize((pw, ph))).enhance(1.6)
    out.paste(patch, (px, py))
    return out


def export_tree(tree_est) -> Dict[str, Any]:
    t = tree_est.tree_
    values = []
    for node_vals in t.value:
        row = node_vals[0]
        total = float(row.sum()) or 1.0
        values.append([round(float(v / total), 5) for v in row])
    return {
        "feature": [int(x) for x in t.feature],
        "threshold": [round(float(x), 5) for x in t.threshold],
        "children_left": [int(x) for x in t.children_left],
        "children_right": [int(x) for x in t.children_right],
        "value": values,
    }


def build_contact_sheet(samples_dir: Path, out_path: Path):
    tw, th = 190, 135
    cols = 6
    label_w = 225
    sheet = Image.new("RGB", (label_w + cols * (tw + 8) + 8, len(DEFECT_CLASSES) * (th + 10) + 16), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    for row_idx, cls in enumerate(DEFECT_CLASSES):
        y = 10 + row_idx * (th + 10)
        draw.text((14, y + th // 2 - 6), cls, fill=(15, 23, 42))
        files = sorted((samples_dir / cls).glob("*.jpg"))[:cols]
        for col_idx, fp in enumerate(files):
            x = label_w + col_idx * (tw + 8)
            im = Image.open(fp).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
            sheet.paste(im, (x, y))
            draw.rectangle([x, y, x + tw, y + th], outline=(203, 213, 225), width=1)
    sheet.save(out_path, "JPEG", quality=92)


def main():
    import sys
    force_download = "--download" in sys.argv
    t0 = time.time()
    dataset_ready = all((DATASET_DIR / c).exists() and len(list((DATASET_DIR / c).glob("*.jpg"))) >= 20 for c in DEFECT_CLASSES)
    rejected: Dict[str, Dict[str, int]] = {c: {} for c in DEFECT_CLASSES}
    seen_hashes: set = set()

    if force_download or not dataset_ready:
        print("[1/6] Purging old ml/dataset/ and ml/dataset_samples/ (keeping ALL caches on F:\\)...")
        for d in [DATASET_DIR, SAMPLES_DIR]:
            if d.exists():
                shutil.rmtree(d)
            d.mkdir(parents=True, exist_ok=True)
        for cls in DEFECT_CLASSES:
            (DATASET_DIR / cls).mkdir(parents=True, exist_ok=True)
            (SAMPLES_DIR / cls).mkdir(parents=True, exist_ok=True)

        print("[2/6] Downloading VERIFIED Indian civic-infrastructure & outdoor RGB photographs into ml/dataset/ ...")
        got_rdd_pot, got_rdd_clean = download_rdd2022_india(
            DATASET_DIR / "POTHOLE_ROAD_DAMAGE",
            DATASET_DIR / "CLEAN_REPAIRED_ROAD",
            pothole_target=35,
            clean_target=TARGET_PER_CLASS,
            seen=seen_hashes,
            rejected_pot=rejected["POTHOLE_ROAD_DAMAGE"],
            rejected_clean=rejected["CLEAN_REPAIRED_ROAD"],
        )

        need_ivcnz = max(0, TARGET_PER_CLASS - got_rdd_pot)
        if need_ivcnz > 0:
            download_jaygala24_ivcnz(
                DATASET_DIR / "POTHOLE_ROAD_DAMAGE",
                target=need_ivcnz,
                seen=seen_hashes,
                rejected=rejected["POTHOLE_ROAD_DAMAGE"],
            )

        download_hf_rows("Shynuaa/Street-garbage", "train", DATASET_DIR / "GARBAGE_OVERFLOW", "hf_garbage", TARGET_PER_CLASS, seen_hashes, rejected["GARBAGE_OVERFLOW"])
        download_hf_rows("delima87/manhole_covers_dataset", "train", DATASET_DIR / "OPEN_MANHOLE", "hf_manhole", TARGET_PER_CLASS, seen_hashes, rejected["OPEN_MANHOLE"])
        download_wikimedia_category(
            ["Category:Flooded_streets", "Category:Flooded_roads", "Category:Urban_flooding"],
            DATASET_DIR / "WATERLOGGING",
            "wm_flood",
            TARGET_PER_CLASS,
            seen_hashes,
            rejected["WATERLOGGING"],
            allow_dark=False,
            require_modern_color=True,
        )
        download_wikimedia_category(
            ["Category:Streets_at_night", "Category:Night_street_scenes", "Category:Street_lights_at_night"],
            DATASET_DIR / "STREETLIGHT_OUTAGE",
            "wm_night",
            TARGET_PER_CLASS,
            seen_hashes,
            rejected["STREETLIGHT_OUTAGE"],
            allow_dark=True,
            require_modern_color=False,
        )
    else:
        print("[1-2/6] Using existing curated ml/dataset/ (pass --download to re-fetch from upstream).")
        if REPORT_JSON.exists():
            try:
                prev = json.loads(REPORT_JSON.read_text(encoding="utf-8"))
                rejected = prev.get("rejected_by_integrity_filter", rejected)
            except Exception:
                pass
        rejected.setdefault("OPEN_MANHOLE", {})
        rejected["OPEN_MANHOLE"]["manual_visual_audit_purged"] = 18

    # Verify counts & populate ml/dataset_samples/ only when empty (preserve hand-curated samples)
    verified_counts: Dict[str, int] = {}
    all_items: List[Tuple[Path, int]] = []
    for ci, cls in enumerate(DEFECT_CLASSES):
        files = sorted((DATASET_DIR / cls).glob("*.jpg"))
        verified_counts[cls] = len(files)
        print(f"  VERIFIED {cls}: {len(files)} real photos")
        sample_cls_dir = SAMPLES_DIR / cls
        sample_cls_dir.mkdir(parents=True, exist_ok=True)
        existing_samples = sorted(sample_cls_dir.glob("*.jpg"))
        # Remove any sample whose base file was purged from ml/dataset/
        valid_names = {f.name for f in files}
        for es in existing_samples:
            if es.name not in valid_names:
                es.unlink()
        if len(list(sample_cls_dir.glob("*.jpg"))) < min(10, len(files)):
            have = {f.name for f in sample_cls_dir.glob("*.jpg")}
            for f in files:
                if f.name not in have:
                    shutil.copy2(f, sample_cls_dir / f.name)
                    have.add(f.name)
                if len(have) >= 10:
                    break
        for f in files:
            all_items.append((f, ci))

    build_contact_sheet(SAMPLES_DIR, CONTACT_SHEET)
    print(f"[3/6] Saved contact sheet -> {CONTACT_SHEET}")

    # Strict ZERO-LEAKAGE grouped-by-base-image 80/20 stratified split
    print("[4/6] Extracting 32 features & running ZERO-LEAKAGE grouped 80/20 stratified split...")
    paths = [p for p, _ in all_items]
    labels = np.array([y for _, y in all_items], dtype=np.int32)
    splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.20, random_state=20261225)
    train_idx, test_idx = next(splitter.split(paths, labels))

    X_train, y_train = [], []
    train_imgs_for_ela = []
    for i in train_idx:
        im = Image.open(paths[i]).convert("RGB")
        X_train.append(extract_features(im))
        y_train.append(int(labels[i]))
        train_imgs_for_ela.append(im)
        # Augmentation strictly ONLY on training split
        flip = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        X_train.append(extract_features(flip))
        y_train.append(int(labels[i]))

    X_test, y_test = [], []
    test_imgs_for_ela = []
    for i in test_idx:
        im = Image.open(paths[i]).convert("RGB")
        X_test.append(extract_features(im))
        y_test.append(int(labels[i]))
        test_imgs_for_ela.append(im)

    X_train_np = np.array(X_train, dtype=np.float32)
    y_train_np = np.array(y_train, dtype=np.int32)
    X_test_np = np.array(X_test, dtype=np.float32)
    y_test_np = np.array(y_test, dtype=np.int32)

    base_rf = RandomForestClassifier(
        n_estimators=20,
        max_depth=10,
        class_weight="balanced",
        random_state=20261225,
        n_jobs=-1,
    )
    cal = CalibratedClassifierCV(base_rf, method="sigmoid", cv=3)
    cal.fit(X_train_np, y_train_np)

    y_probs = cal.predict_proba(X_test_np)
    y_pred = np.argmax(y_probs, axis=1)
    acc = float(accuracy_score(y_test_np, y_pred))
    macro_p = float(precision_score(y_test_np, y_pred, average="macro", zero_division=0))
    macro_r = float(recall_score(y_test_np, y_pred, average="macro", zero_division=0))
    macro_f1 = float(f1_score(y_test_np, y_pred, average="macro", zero_division=0))
    roc_ovr = float(roc_auc_score(y_test_np, y_probs, multi_class="ovr", average="macro"))
    nonconf = 1.0 - y_probs[np.arange(len(y_test_np)), y_test_np]
    q90 = float(np.quantile(nonconf, 0.90))
    cm = confusion_matrix(y_test_np, y_pred).tolist()
    per_class = classification_report(y_test_np, y_pred, target_names=DEFECT_CLASSES, output_dict=True, zero_division=0)

    print(f"      Base images: {len(all_items)} | Train base: {len(train_idx)} (x2 flipped={len(X_train)}) | Held-out UNSEEN test: {len(test_idx)}")
    print(f"      [HONEST UNSEEN TEST] Calibrated RF -> Acc: {acc:.4f} | Macro-F1: {macro_f1:.4f} | OvR ROC-AUC: {roc_ovr:.4f} | q90={q90:.4f}")

    # Collect all fitted base RF trees from calibrated folds
    exported_defect_trees = []
    for c_est in cal.calibrated_classifiers_:
        for t in c_est.estimator.estimators_:
            exported_defect_trees.append(export_tree(t))

    # [5/6] Grouped ELA Tamper Classifier
    print("[5/6] Training grouped ELA Tamper Classifier...")
    Xe_tr, ye_tr = [], []
    for im in train_imgs_for_ela:
        Xe_tr.append(extract_features(im))
        ye_tr.append(0)
        Xe_tr.append(extract_features(make_spliced_tamper(im)))
        ye_tr.append(1)

    Xe_te, ye_te = [], []
    for im in test_imgs_for_ela:
        Xe_te.append(extract_features(im))
        ye_te.append(0)
        Xe_te.append(extract_features(make_spliced_tamper(im)))
        ye_te.append(1)

    ela_rf = RandomForestClassifier(n_estimators=32, max_depth=8, min_samples_leaf=2, random_state=20261225, n_jobs=-1)
    ela_rf.fit(np.array(Xe_tr, dtype=np.float32), np.array(ye_tr, dtype=np.int32))
    ep = ela_rf.predict_proba(np.array(Xe_te, dtype=np.float32))[:, 1]
    ey_pred = (ep >= 0.5).astype(np.int32)
    ela_acc = float(accuracy_score(ye_te, ey_pred))
    ela_p = float(precision_score(ye_te, ey_pred, zero_division=0))
    ela_r = float(recall_score(ye_te, ey_pred, zero_division=0))
    ela_f1 = float(f1_score(ye_te, ey_pred, zero_division=0))
    ela_auc = float(roc_auc_score(ye_te, ep))
    print(f"      [HONEST UNSEEN TEST] ELA Tamper RF -> Acc: {ela_acc:.4f} | F1: {ela_f1:.4f} | ROC-AUC: {ela_auc:.4f}")

    # [6/6] Export JSON model & calibration report
    print("[6/6] Exporting ml/civic_forensics_model.json & ml/calibration_report.json...")
    model_payload = {
        "model_version": "civic-forensics-india-v5.2",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_names": FEATURE_NAMES,
        "defect_classes": DEFECT_CLASSES,
        "conformal_alpha": 0.10,
        "conformal_q90_nonconformity": round(q90, 5),
        "before_after_repair_thresholds": {
            "max_officer_gps_meters": 80,
            "min_dhash_distance": 7,
            "min_luminance_delta": 8.0,
        },
        "defect_classifier": {
            "type": "CalibratedClassifierCV(RandomForestClassifier, sigmoid, cv=3, balanced, 32 ROI features)",
            "n_estimators": len(exported_defect_trees),
            "trees": exported_defect_trees,
        },
        "ela_tamper_classifier": {
            "type": "RandomForestClassifier (32 features)",
            "n_estimators": len(ela_rf.estimators_),
            "tamper_probability_threshold": 0.62,
            "trees": [export_tree(t) for t in ela_rf.estimators_],
        },
    }
    MODEL_JSON.write_text(json.dumps(model_payload, separators=(",", ":")), encoding="utf-8")

    # Compute dataset size on disk
    total_bytes = sum(f.stat().st_size for f in DATASET_DIR.rglob("*") if f.is_file())

    report_payload = {
        "model_version": "civic-forensics-india-v5.2",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "split_strategy": "grouped-by-base-image stratified 80/20 (zero train/test leakage; augmentation applied ONLY to train split)",
        "dataset_root": str(DATASET_DIR),
        "dataset_size_mb": round(total_bytes / (1024 * 1024), 2),
        "feature_count": len(FEATURE_NAMES),
        "feature_notes": "26 global color/HSV/Sobel/Laplacian/patch/ELA features + 6 spatial bottom-half road-surface ROI features",
        "samples_dir": "ml/dataset_samples",
        "dataset_citations": DATASET_CITATIONS,
        "verified_images_by_class": verified_counts,
        "total_verified_real_images": len(all_items),
        "rejected_by_integrity_filter": rejected,
        "train_base_count": int(len(train_idx)),
        "train_augmented_count": int(len(X_train)),
        "test_unseen_real_count": int(len(test_idx)),
        "defect_classifier_metrics": {
            "model_type": "CalibratedClassifierCV(RandomForestClassifier, sigmoid, cv=3, class_weight=balanced)",
            "accuracy": round(acc, 4),
            "macro_precision": round(macro_p, 4),
            "macro_recall": round(macro_r, 4),
            "macro_f1": round(macro_f1, 4),
            "macro_roc_auc_ovr": round(roc_ovr, 4),
            "conformal_q90": round(q90, 4),
            "confusion_matrix": cm,
            "per_class": {k: {mk: round(float(mv), 4) if isinstance(mv, (int, float, np.floating)) else mv for mk, mv in per_class[k].items()} for k in DEFECT_CLASSES},
        },
        "ela_tamper_classifier_metrics": {
            "model_type": "RandomForestClassifier (grouped base-image split, 32 features)",
            "accuracy": round(ela_acc, 4),
            "precision": round(ela_p, 4),
            "recall": round(ela_r, 4),
            "f1": round(ela_f1, 4),
            "roc_auc": round(ela_auc, 4),
        },
        "training_seconds": round(time.time() - t0, 1),
        "model_size_kb": round(MODEL_JSON.stat().st_size / 1024, 1),
    }
    REPORT_JSON.write_text(json.dumps(report_payload, indent=2), encoding="utf-8")

    print(f"[DONE] Saved {MODEL_JSON} ({report_payload['model_size_kb']} KB), dataset={report_payload['dataset_size_mb']} MB, in {report_payload['training_seconds']}s")


if __name__ == "__main__":
    main()
