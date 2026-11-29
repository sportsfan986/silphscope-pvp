#!/usr/bin/env node
/**
 * SilphScope PvP — Offline Trainer for Layer B 3D Same-Type Visual Form Weights
 *
 * Scans local DVR `_deep_trace.jsonl` bundles and `.aistudio/telemetry_cache/ingested_batches.json`,
 * extracts labeled 12-float `SameType3dFeatureVector` frames where combat provenance
 * (CHARGED_MOVE / OBS_CP / FAST_MOVE_DHP / CHARGED_EPT / MANUAL) confirmed the true form,
 * fits L2-regularized multinomial logistic regression per base species, and prints
 * drop-in `FormLinearModel(...)` Kotlin literals for `PixelScannerEngine.kt`.
 *
 * Usage:
 *   node scripts/train-visual-form-weights.mjs
 *   node scripts/train-visual-form-weights.mjs --self-test
 */

import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.resolve(ROOT_DIR, ".aistudio", "telemetry_cache");
const STATE_FILE = path.join(CACHE_DIR, "ingested_batches.json");

const FEATURE_NAMES = [
  "bboxAspectHW",
  "comY",
  "comXOffset",
  "upperMassRatio",
  "lowerBaseWidthRatio",
  "centralSolidity",
  "brightWhiteFrac",
  "lowerBrightCloudFrac",
  "darkCharcoalFrac",
  "metallicGreyFrac",
  "upperLowerLumaDiff",
  "hpRowYNorm",
];

function extractBaseSpecies(rawName) {
  const s = String(rawName || "")
    .replace(/\((?:shadow|purified)\)/gi, "")
    .replace(/\bshadow\b/gi, "")
    .trim();
  const parenIdx = s.indexOf("(");
  return (parenIdx >= 0 ? s.slice(0, parenIdx) : s).trim().toLowerCase();
}

function toSpeciesId(rawName) {
  return String(rawName || "")
    .replace(/\((?:shadow|purified)\)/gi, "")
    .replace(/\bshadow\b/gi, "")
    .trim()
    .toLowerCase()
    .replace(/[()]/g, " ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function walkTraceFiles(dirPath, depth = 0, out = []) {
  if (depth > 4 || !fs.existsSync(dirPath)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const full = path.join(dirPath, ent.name);
    if (ent.isDirectory()) {
      walkTraceFiles(full, depth + 1, out);
    } else if (ent.isFile() && ent.name.endsWith("_deep_trace.jsonl")) {
      out.push(full);
    }
  }
  return out;
}

export function fitSoftmaxLinearModels(samples, { epochs = 320, lr = 0.45, l2 = 0.008 } = {}) {
  const classNames = [...new Set(samples.map((s) => s.label))].sort();
  if (classNames.length < 2) {
    throw new Error(`Need at least 2 distinct form classes (got ${classNames.length})`);
  }
  const numClasses = classNames.length;
  const numFeat = FEATURE_NAMES.length;
  const classIndex = new Map(classNames.map((c, idx) => [c, idx]));

  const weights = Array.from({ length: numClasses }, () => new Float64Array(numFeat));
  const biases = new Float64Array(numClasses);

  const n = samples.length;
  for (let epoch = 0; epoch < epochs; epoch++) {
    const stepLr = lr / (1 + 0.012 * epoch);
    const gradW = Array.from({ length: numClasses }, () => new Float64Array(numFeat));
    const gradB = new Float64Array(numClasses);

    for (const s of samples) {
      const target = classIndex.get(s.label);
      const logits = new Float64Array(numClasses);
      let maxLogit = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let z = biases[c];
        const w = weights[c];
        for (let k = 0; k < numFeat; k++) z += w[k] * s.x[k];
        logits[c] = z;
        if (z > maxLogit) maxLogit = z;
      }
      let sumExp = 0;
      const probs = new Float64Array(numClasses);
      for (let c = 0; c < numClasses; c++) {
        const e = Math.exp(Math.max(-25, Math.min(25, logits[c] - maxLogit)));
        probs[c] = e;
        sumExp += e;
      }
      for (let c = 0; c < numClasses; c++) {
        const err = (probs[c] / sumExp) - (c === target ? 1 : 0);
        gradB[c] += err;
        for (let k = 0; k < numFeat; k++) {
          gradW[c][k] += err * s.x[k];
        }
      }
    }

    // Center bias & weights across classes and apply L2 regularization
    for (let c = 0; c < numClasses; c++) {
      biases[c] -= stepLr * (gradB[c] / n);
      for (let k = 0; k < numFeat; k++) {
        weights[c][k] -= stepLr * (gradW[c][k] / n + l2 * weights[c][k]);
      }
    }
  }

  let correct = 0;
  for (const s of samples) {
    let bestC = 0;
    let bestZ = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      let z = biases[c];
      for (let k = 0; k < numFeat; k++) z += weights[c][k] * s.x[k];
      if (z > bestZ) {
        bestZ = z;
        bestC = c;
      }
    }
    if (classNames[bestC] === s.label) correct++;
  }

  return {
    accuracy: n > 0 ? correct / n : 0,
    sampleCount: n,
    models: classNames.map((label, c) => ({
      speciesIdLower: label,
      bias: Number(biases[c].toFixed(4)),
      weights: Array.from(weights[c], (v) => Number(v.toFixed(4))),
    })),
  };
}

function collectLabeledSamplesFromDisk() {
  const searchDirs = [
    path.join(CACHE_DIR, "dvr"),
    path.join(CACHE_DIR, "dvr_replays"),
    path.resolve(ROOT_DIR, "telemetry_logs"),
    path.resolve(ROOT_DIR, "dvr_replays"),
  ];
  const traceFiles = [];
  for (const dir of searchDirs) walkTraceFiles(dir, 0, traceFiles);

  // Also check any dvrBundles index stored inside ingested_batches.json
  if (fs.existsSync(STATE_FILE)) {
    try {
      const state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      const bundles = state?.dvrBundles || {};
      for (const b of Object.values(bundles)) {
        if (b?.localTracePath && fs.existsSync(b.localTracePath) && !traceFiles.includes(b.localTracePath)) {
          traceFiles.push(b.localTracePath);
        }
      }
    } catch {}
  }

  const byBase = new Map();
  let scannedLines = 0;
  for (const file of traceFiles) {
    let raw = "";
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      scannedLines++;
      let frame;
      try {
        frame = JSON.parse(line);
      } catch {
        continue;
      }
      const x = frame?.oppVisual3dFeatures;
      if (!Array.isArray(x) || x.length !== FEATURE_NAMES.length) continue;
      if (x.some((v) => typeof v !== "number" || !Number.isFinite(v))) continue;

      const src = String(frame?.oppFormSource || "");
      const isTrustedGroundTruth =
        frame?.oppFormLocked === true ||
        /CHARGED_MOVE|OBS_CP|FAST_MOVE_DHP|FAST_CADENCE|CHARGED_EPT|MANUAL/i.test(src);
      if (!isTrustedGroundTruth) continue;

      const rawOpp = String(frame?.activeOppPokemon || "");
      const base = extractBaseSpecies(rawOpp);
      const speciesId = toSpeciesId(rawOpp);
      if (!base || !speciesId) continue;

      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base).push({ label: speciesId, x });
    }
  }
  return { traceFileCount: traceFiles.length, scannedLines, byBase };
}

function runSelfTest() {
  const synth = [
    // kyurem_black: dark charcoal dominant, asymmetrical
    { label: "kyurem_black", x: [1.05, 0.48, 0.08, 0.56, 0.70, 0.39, 0.14, 0.05, 0.34, 0.28, 0.02, 0.35] },
    { label: "kyurem_black", x: [1.08, 0.49, 0.09, 0.54, 0.68, 0.41, 0.16, 0.06, 0.31, 0.29, 0.01, 0.36] },
    { label: "kyurem_black", x: [1.02, 0.47, 0.07, 0.55, 0.72, 0.38, 0.12, 0.04, 0.36, 0.25, 0.03, 0.34] },
    { label: "kyurem_black", x: [1.10, 0.50, 0.06, 0.57, 0.67, 0.42, 0.15, 0.07, 0.29, 0.30, 0.00, 0.35] },
    // kyurem_white: bright white plumage & tail plume, low charcoal
    { label: "kyurem_white", x: [0.92, 0.44, -0.09, 0.62, 0.52, 0.36, 0.44, 0.10, 0.06, 0.26, 0.08, 0.35] },
    { label: "kyurem_white", x: [0.90, 0.45, -0.07, 0.60, 0.55, 0.38, 0.41, 0.09, 0.08, 0.28, 0.07, 0.36] },
    { label: "kyurem_white", x: [0.94, 0.43, -0.10, 0.63, 0.50, 0.35, 0.46, 0.11, 0.05, 0.24, 0.09, 0.34] },
    { label: "kyurem_white", x: [0.91, 0.46, -0.08, 0.59, 0.54, 0.37, 0.42, 0.12, 0.07, 0.27, 0.06, 0.35] },
  ];
  const fit = fitSoftmaxLinearModels(synth);
  const hasNan = fit.models.some((m) => !Number.isFinite(m.bias) || m.weights.some((w) => !Number.isFinite(w)));
  if (hasNan || fit.accuracy < 0.95) {
    console.error(`[FAIL] Self-test failed: accuracy=${fit.accuracy}, hasNan=${hasNan}`);
    process.exit(1);
  }
  console.log(
    `[PASS] train-visual-form-weights self-test: classes=${fit.models.length}, samples=${fit.sampleCount}, accuracy=${(fit.accuracy * 100).toFixed(1)}%`
  );
  process.exit(0);
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
} else {
  const { traceFileCount, scannedLines, byBase } = collectLabeledSamplesFromDisk();
  const output = { traceFileCount, scannedLines, species: {} };
  for (const [base, samples] of byBase.entries()) {
    const classCount = new Set(samples.map((s) => s.label)).size;
    if (samples.length < 10 || classCount < 2) {
      output.species[base] = { skipped: true, sampleCount: samples.length, classCount };
      continue;
    }
    output.species[base] = fitSoftmaxLinearModels(samples);
  }
  console.log(JSON.stringify(output, null, 2));
}
