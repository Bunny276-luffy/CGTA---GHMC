/**
 * CivicTrust (CGTA---GHMC) — Pure TypeScript RandomForest Inference Engine
 *
 * Loads the dataset-trained JSON decision-tree ensemble exported by
 * `scripts/train_civic_forensics.py` (`models/civic_forensics_model.json`)
 * and executes real multi-class civic defect + ELA tamper inference natively
 * inside Node.js with ZERO Python runtime dependency in production.
 */

import fs from "fs";
import path from "path";

export interface DecisionTreeJson {
  feature: number[];
  threshold: number[];
  children_left: number[];
  children_right: number[];
  value: number[][];
}

export interface CivicForensicsModelJson {
  model_version: string;
  trained_at: string;
  feature_names: string[];
  defect_classes: string[];
  conformal_alpha: number;
  conformal_q90_nonconformity: number;
  before_after_repair_thresholds: {
    max_officer_gps_meters: number;
    min_dhash_distance: number;
    min_luminance_delta: number;
  };
  defect_classifier: {
    type: string;
    n_estimators: number;
    trees: DecisionTreeJson[];
  };
  ela_tamper_classifier: {
    type: string;
    n_estimators: number;
    tamper_probability_threshold: number;
    trees: DecisionTreeJson[];
  };
}

export interface CivicForensicsPrediction {
  available: boolean;
  modelVersion: string;
  predictedDefect: string;
  confidence: number;
  defectProbabilities: Record<string, number>;
  conformalSet: string[];
  elaTamperProbability: number;
  elaTamperFlagged: boolean;
  tamperThreshold: number;
  repairThresholds: {
    maxOfficerGpsMeters: number;
    minDHashDistance: number;
    minLuminanceDelta: number;
  };
  features?: number[];
}

let cachedModel: CivicForensicsModelJson | null = null;
let loadAttempted = false;

export function loadCivicForensicsModel(): CivicForensicsModelJson | null {
  if (loadAttempted) return cachedModel;
  loadAttempted = true;
  try {
    const primaryPath = path.join(process.cwd(), "ml", "civic_forensics_model.json");
    const fallbackPath = path.join(process.cwd(), "models", "civic_forensics_model.json");
    const modelPath = fs.existsSync(primaryPath) ? primaryPath : fallbackPath;
    if (fs.existsSync(modelPath)) {
      cachedModel = JSON.parse(fs.readFileSync(modelPath, "utf-8")) as CivicForensicsModelJson;
      return cachedModel;
    }
  } catch {
    cachedModel = null;
  }
  return null;
}

export function clearCivicForensicsModelCache(): void {
  cachedModel = null;
  loadAttempted = false;
}

function evalTree(tree: DecisionTreeJson, features: number[]): number[] {
  let node = 0;
  for (let depth = 0; depth < 64; depth++) {
    const left = tree.children_left[node];
    const right = tree.children_right[node];
    if (left === -1 && right === -1) {
      return tree.value[node];
    }
    const fIdx = tree.feature[node];
    const thresh = tree.threshold[node];
    const val = features[fIdx] ?? 0;
    node = val <= thresh ? left : right;
  }
  return tree.value[0];
}

function evalForest(trees: DecisionTreeJson[], features: number[], numClasses: number): number[] {
  const sum = new Array<number>(numClasses).fill(0);
  if (trees.length === 0) return sum;
  for (const t of trees) {
    const probs = evalTree(t, features);
    for (let i = 0; i < numClasses; i++) {
      sum[i] += probs[i] ?? 0;
    }
  }
  for (let i = 0; i < numClasses; i++) {
    sum[i] /= trees.length;
  }
  return sum;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Extract the exact 26-feature vector matching `scripts/train_civic_forensics.py`:
 *   RGB means/stds (6), HSV S/V + dark/bright ratios (6),
 *   Sobel edge density/mag + Laplacian variance (3),
 *   4x4 patch variance mean/std/max (3),
 *   Civic color bucket ratios (5),
 *   JPEG Q75 ELA block residuals (3).
 */
export async function extractForensicFeatures(imageBuffer: Buffer): Promise<number[]> {
  const { Jimp } = require("jimp");
  const base = await Jimp.read(imageBuffer);
  base.resize({ w: 128, h: 128 });
  const w = 128;
  const h = 128;
  const n = w * h;
  const data = base.bitmap.data;

  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);
  const gray = new Float32Array(n);

  let sumR = 0, sumG = 0, sumB = 0;
  let sumS = 0, sumV = 0;
  let darkCount = 0, brightCount = 0;
  let asphaltCount = 0, brownCount = 0, greenCount = 0, waterCount = 0, highSatCount = 0;

  const satArr = new Float32Array(n);
  const valArr = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const off = i * 4;
    const rv = data[off];
    const gv = data[off + 1];
    const bv = data[off + 2];
    r[i] = rv; g[i] = gv; b[i] = bv;
    gray[i] = 0.299 * rv + 0.587 * gv + 0.114 * bv;
    sumR += rv; sumG += gv; sumB += bv;

    const rn = rv / 255, gn = gv / 255, bn = bv / 255;
    const cmax = Math.max(rn, gn, bn);
    const cmin = Math.min(rn, gn, bn);
    const delta = cmax - cmin;
    const s = cmax > 1e-6 ? delta / cmax : 0;
    const v = cmax;
    satArr[i] = s; valArr[i] = v;
    sumS += s; sumV += v;
    if (v < 45 / 255) darkCount++;
    if (v > 215 / 255) brightCount++;

    if (s < 0.22 && v >= 0.20 && v <= 0.65) asphaltCount++;
    if (rv > gv * 1.05 && gv > bv * 1.08 && rv > 65 && rv < 210) brownCount++;
    if (gv > rv * 1.08 && gv > bv * 1.08 && gv > 55) greenCount++;
    if (bv >= rv * 1.05 && bv >= gv * 0.98 && v > 0.22) waterCount++;
    if (s > 0.48) highSatCount++;
  }

  const rMean = sumR / n, gMean = sumG / n, bMean = sumB / n;
  const sMean = sumS / n, vMean = sumV / n;

  let varR = 0, varG = 0, varB = 0, varS = 0, varV = 0;
  for (let i = 0; i < n; i++) {
    varR += (r[i] - rMean) ** 2;
    varG += (g[i] - gMean) ** 2;
    varB += (b[i] - bMean) ** 2;
    varS += (satArr[i] - sMean) ** 2;
    varV += (valArr[i] - vMean) ** 2;
  }
  const rStd = Math.sqrt(varR / n);
  const gStd = Math.sqrt(varG / n);
  const bStd = Math.sqrt(varB / n);
  const sStd = Math.sqrt(varS / n);
  const vStd = Math.sqrt(varV / n);

  // Sobel & Laplacian on interior (126x126)
  let edgeCount = 0, magSum = 0, lapSum = 0, lapSqSum = 0;
  const inner = (h - 2) * (w - 2);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
      const gy = Math.abs(gray[idx + w] - gray[idx - w]);
      const mag = (gx + gy) * 0.5;
      if (mag > 22) edgeCount++;
      magSum += mag;
      const lap = gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
    }
  }
  const sobelEdgeDensity = edgeCount / inner;
  const sobelMeanMag = magSum / inner;
  const lapMean = lapSum / inner;
  const laplacianVar = Math.max(0, lapSqSum / inner - lapMean * lapMean);

  // 4x4 patch variance (32x32 tiles)
  const pvars: number[] = [];
  for (let py = 0; py < 128; py += 32) {
    for (let px = 0; px < 128; px += 32) {
      let s = 0, sq = 0;
      const cnt = 32 * 32;
      for (let dy = 0; dy < 32; dy++) {
        for (let dx = 0; dx < 32; dx++) {
          const val = gray[(py + dy) * w + (px + dx)];
          s += val; sq += val * val;
        }
      }
      const m = s / cnt;
      pvars.push(Math.max(0, sq / cnt - m * m));
    }
  }
  const patchVarMean = pvars.reduce((a, c) => a + c, 0) / pvars.length;
  const patchVarStd = Math.sqrt(
    pvars.reduce((a, c) => a + (c - patchVarMean) ** 2, 0) / pvars.length
  );
  const patchVarMax = Math.max(...pvars);

  // JPEG Q75 ELA block residuals
  const recompressedBuf = await base.getBuffer("image/jpeg", { quality: 75 });
  const recompImg = await Jimp.read(recompressedBuf);
  const rData = recompImg.bitmap.data;
  const ediff = new Float32Array(n);
  let elaSum = 0;
  for (let i = 0; i < n; i++) {
    const off = i * 4;
    const d = (Math.abs(data[off] - rData[off]) + Math.abs(data[off + 1] - rData[off + 1]) + Math.abs(data[off + 2] - rData[off + 2])) / 3;
    ediff[i] = d;
    elaSum += d;
  }
  const elaMean = elaSum / n;
  let elaVar = 0;
  for (let i = 0; i < n; i++) elaVar += (ediff[i] - elaMean) ** 2;
  const elaStd = Math.sqrt(elaVar / n);
  const blockMeans: number[] = [];
  for (let py = 0; py < 128; py += 16) {
    for (let px = 0; px < 128; px += 16) {
      let s = 0;
      for (let dy = 0; dy < 16; dy++) {
        for (let dx = 0; dx < 16; dx++) {
          s += ediff[(py + dy) * w + (px + dx)];
        }
      }
      blockMeans.push(s / 256);
    }
  }
  const elaP95Block = percentile(blockMeans, 95);

  // 6 Spatial Road-Surface ROI features (lower half + center crop)
  let topGraySum = 0, botGraySum = 0, botGraySqSum = 0;
  let botAsphaltCount = 0;
  const halfN = 64 * 128;
  const botGray = new Float32Array(halfN);
  let bi = 0;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      topGraySum += gray[y * w + x];
    }
  }
  for (let y = 64; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const idx = y * w + x;
      const gv = gray[idx];
      botGray[bi++] = gv;
      botGraySum += gv;
      botGraySqSum += gv * gv;
      if (satArr[idx] < 0.22 && valArr[idx] >= 0.18 && valArr[idx] <= 0.68) {
        botAsphaltCount++;
      }
    }
  }
  const topGrayMean = topGraySum / halfN;
  const botGrayMean = botGraySum / halfN;
  const botVar = Math.max(0, botGraySqSum / halfN - botGrayMean * botGrayMean);
  const botStd = Math.sqrt(botVar);
  const darkThresh = botGrayMean - 1.15 * botStd;
  let botDarkCavityCount = 0;
  for (let i = 0; i < halfN; i++) {
    if (botGray[i] < darkThresh) botDarkCavityCount++;
  }

  let botLapSum = 0, botLapSq = 0, botLapN = 0;
  let ctrLapSum = 0, ctrLapSq = 0, ctrLapN = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lap = gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      if (y >= 63) {
        botLapSum += lap; botLapSq += lap * lap; botLapN++;
      }
      if (y >= 33 && y < 97 && x >= 33 && x < 97) {
        ctrLapSum += lap; ctrLapSq += lap * lap; ctrLapN++;
      }
    }
  }
  const botLapMean = botLapN ? botLapSum / botLapN : 0;
  const botLapVar = botLapN ? Math.max(0, botLapSq / botLapN - botLapMean * botLapMean) : 0;
  const ctrLapMean = ctrLapN ? ctrLapSum / ctrLapN : 0;
  const ctrLapVar = ctrLapN ? Math.max(0, ctrLapSq / ctrLapN - ctrLapMean * ctrLapMean) : 0;
  const lapDenom = Math.max(1.0, laplacianVar);

  return [
    rMean, gMean, bMean,
    rStd, gStd, bStd,
    sMean, sStd, vMean, vStd,
    darkCount / n, brightCount / n,
    sobelEdgeDensity, sobelMeanMag, laplacianVar,
    patchVarMean, patchVarStd, patchVarMax,
    asphaltCount / n, brownCount / n, greenCount / n,
    waterCount / n, highSatCount / n,
    elaMean, elaStd, elaP95Block,
    botAsphaltCount / halfN,
    botDarkCavityCount / halfN,
    botVar,
    botGrayMean / Math.max(1.0, topGrayMean),
    botLapVar / lapDenom,
    ctrLapVar / lapDenom,
  ];
}

export async function runCivicForensicsModel(imageBuffer: Buffer): Promise<CivicForensicsPrediction> {
  const model = loadCivicForensicsModel();
  if (!model) {
    return {
      available: false,
      modelVersion: "unavailable",
      predictedDefect: "UNKNOWN",
      confidence: 0,
      defectProbabilities: {},
      conformalSet: [],
      elaTamperProbability: 0,
      elaTamperFlagged: false,
      tamperThreshold: 0.62,
      repairThresholds: {
        maxOfficerGpsMeters: 80,
        minDHashDistance: 7,
        minLuminanceDelta: 8.0,
      },
    };
  }

  const features = await extractForensicFeatures(imageBuffer);
  const classes = model.defect_classes;
  const defectProbsArr = evalForest(model.defect_classifier.trees, features, classes.length);
  const tamperProbsArr = evalForest(model.ela_tamper_classifier.trees, features, 2);

  let bestIdx = 0;
  let bestProb = -1;
  const defectProbabilities: Record<string, number> = {};
  const conformalSet: string[] = [];

  for (let i = 0; i < classes.length; i++) {
    const p = Number(defectProbsArr[i].toFixed(4));
    defectProbabilities[classes[i]] = p;
    if (p > bestProb) {
      bestProb = p;
      bestIdx = i;
    }
    if (1 - p <= model.conformal_q90_nonconformity) {
      conformalSet.push(classes[i]);
    }
  }
  if (conformalSet.length === 0) conformalSet.push(classes[bestIdx]);

  const elaTamperProbability = Number((tamperProbsArr[1] ?? 0).toFixed(4));
  const tamperThreshold = model.ela_tamper_classifier.tamper_probability_threshold ?? 0.62;

  return {
    available: true,
    modelVersion: model.model_version,
    predictedDefect: classes[bestIdx],
    confidence: Number(bestProb.toFixed(4)),
    defectProbabilities,
    conformalSet,
    elaTamperProbability,
    elaTamperFlagged: elaTamperProbability >= tamperThreshold,
    tamperThreshold,
    repairThresholds: {
      maxOfficerGpsMeters: model.before_after_repair_thresholds?.max_officer_gps_meters ?? 80,
      minDHashDistance: model.before_after_repair_thresholds?.min_dhash_distance ?? 7,
      minLuminanceDelta: model.before_after_repair_thresholds?.min_luminance_delta ?? 8.0,
    },
    features,
  };
}
