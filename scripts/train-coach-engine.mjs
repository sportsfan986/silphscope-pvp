#!/usr/bin/env node
/**
 * SilphScope PvP — Zero-Token Local Strategy Preparser & Offline Battle Coach Trainer
 *
 * Processes every deduplicated battle from `.aistudio/telemetry_cache/batches/*.jsonl`
 * and `.aistudio/global_meta_logs.jsonl` locally on PC CPU (0 AI tokens):
 *   1. Reconstructs mid-battle state trajectories (HP, energy, shields, switch clocks, buff/debuff stages).
 *   2. Benchmarks Legacy Heuristic vs Trained 14-Feature Logistic Model using Grouped 5-Fold CV (by battleId).
 *   3. Fits empirical opponent shield & strategy models (`oppShieldPolicy`, `oppStrategyProfile`).
 *   4. Audits user shield discipline & live AI coach adherence (`followedRecommendation` WIN vs LOSS).
 *   5. Builds league-scoped empirical Bayes backline co-occurrence priors (`backlineCoOccurrence`).
 *   6. Emits:
 *      - `.aistudio/telemetry_cache/coach_model_latest.json` (compact OTA pack, promotion-gated)
 *      - `.aistudio/telemetry_cache/coach_training_digest.json` (compact preparser digest for AI chats)
 *      - `.aistudio/telemetry_cache/coach_training_briefing.md` (1-page human/AI briefing)
 *
 * Flags:
 *   --sync-meta       Run `scripts/query-global-meta.mjs --dump` before training
 *   --publish         Push `coach_model_latest.json` to `/v1/admin/coach-model` if promotion gate passes
 *   --force-publish   Push even if promotion gate did not trigger (use only intentionally)
 *   --write-defaults  Update `src/data/coachModelDefaults.ts` bundled constants with trained model
 */

import fs from "node:fs";
import path from "node:path";
import dns from "node:dns";
import { spawnSync } from "node:child_process";
import { COMPACT_PVP_DB } from "../cloudflare/telemetry-worker/overlay-asset.mjs";

// Resilient DNS lookup override for `*.silphscopepvp.com` / workers.dev (mirrors nightly-telemetry-audit.mjs)
const origDnsLookup = dns.lookup.bind(dns);
dns.lookup = function patchedDnsLookup(hostname, options, callback) {
  const cb = typeof options === "function" ? options : callback;
  const opts = typeof options === "function" ? {} : options || {};
  const isWorkerHost =
    typeof hostname === "string" &&
    (hostname.toLowerCase() === "silphscope-telemetry.silphscope-pvp.workers.dev" ||
      hostname.toLowerCase().endsWith("silphscopepvp.com"));

  origDnsLookup(hostname, opts, (err, address, family) => {
    if (!isWorkerHost) return cb(err, address, family);
    const isBogus = (a) =>
      !a || a === "::" || a === "0:0:0:0:0:0:0:0" || a === "0.0.0.0" || a.startsWith("127.");
    if (!err && address) {
      if (Array.isArray(address)) {
        const valid = address.filter((e) => !isBogus(e && e.address));
        valid.sort((a, b) => (a.family === 4 ? -1 : 1) - (b.family === 4 ? -1 : 1));
        if (valid.length > 0 && valid.some((e) => e.family === 4)) return cb(null, valid);
      } else if (!isBogus(address) && family === 4) {
        return cb(null, address, family);
      }
    }
    if (opts && opts.all) {
      return cb(null, [
        { address: "104.21.76.162", family: 4 },
        { address: "172.67.197.119", family: 4 },
      ]);
    }
    return cb(null, "104.21.76.162", 4);
  });
};

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.resolve(ROOT_DIR, ".aistudio", "telemetry_cache");
const BATCHES_DIR = path.join(CACHE_DIR, "batches");
const GLOBAL_META_FILE = path.resolve(ROOT_DIR, ".aistudio", "global_meta_logs.jsonl");
const OUT_MODEL_FILE = path.join(CACHE_DIR, "coach_model_latest.json");
const OUT_DIGEST_FILE = path.join(CACHE_DIR, "coach_training_digest.json");
const OUT_BRIEFING_FILE = path.join(CACHE_DIR, "coach_training_briefing.md");
const TS_DEFAULTS_FILE = path.resolve(ROOT_DIR, "src", "data", "coachModelDefaults.ts");

const DEFAULT_WORKER_URL =
  process.env.SILPHSCOPE_TELEMETRY_WORKER_URL || "https://api.silphscopepvp.com";

const args = new Set(process.argv.slice(2));
const SYNC_META = args.has("--sync-meta");
const PUBLISH = args.has("--publish") || args.has("--force-publish");
const FORCE_PUBLISH = args.has("--force-publish");
const WRITE_DEFAULTS = args.has("--write-defaults");

function loadAdminKey() {
  const fromEnv = (
    process.env.SILPHSCOPE_TELEMETRY_ADMIN_KEY ||
    process.env.SILPHSCOPE_ADMIN_KEY ||
    process.env.ADMIN_API_KEY ||
    ""
  ).trim();
  if (fromEnv) return fromEnv;
  try {
    const envPath = path.resolve(ROOT_DIR, ".env.admin");
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const m = line.match(/^(?:SILPHSCOPE_TELEMETRY_ADMIN_KEY|SILPHSCOPE_ADMIN_KEY|ADMIN_API_KEY)=(.+)$/);
        if (m && m[1]) return m[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  } catch {}
  return "";
}

const ADMIN_API_KEY = loadAdminKey();

// =============================================================================
// 1. Canonical PvP Math Helpers (Synced with COMPACT_PVP_DB & Worker)
// =============================================================================

const TYPE_CHART = {
  normal: { rock: 0.625, steel: 0.625, ghost: 0.390625 },
  fire: { grass: 1.6, ice: 1.6, bug: 1.6, steel: 1.6, fire: 0.625, water: 0.625, rock: 0.625, dragon: 0.625 },
  water: { fire: 1.6, ground: 1.6, rock: 1.6, water: 0.625, grass: 0.625, dragon: 0.625 },
  electric: { water: 1.6, flying: 1.6, electric: 0.625, grass: 0.625, dragon: 0.625, ground: 0.390625 },
  grass: { water: 1.6, ground: 1.6, rock: 1.6, fire: 0.625, grass: 0.625, poison: 0.625, flying: 0.625, bug: 0.625, dragon: 0.625, steel: 0.625 },
  ice: { grass: 1.6, ground: 1.6, flying: 1.6, dragon: 1.6, fire: 0.625, water: 0.625, ice: 0.625, steel: 0.625 },
  fighting: { normal: 1.6, ice: 1.6, rock: 1.6, dark: 1.6, steel: 1.6, poison: 0.625, flying: 0.625, psychic: 0.625, bug: 0.625, fairy: 0.625, ghost: 0.390625 },
  poison: { grass: 1.6, fairy: 1.6, poison: 0.625, ground: 0.625, rock: 0.625, ghost: 0.625, steel: 0.390625 },
  ground: { fire: 1.6, electric: 1.6, poison: 1.6, rock: 1.6, steel: 1.6, grass: 0.625, bug: 0.625, flying: 0.390625 },
  flying: { grass: 1.6, fighting: 1.6, bug: 1.6, electric: 0.625, rock: 0.625, steel: 0.625 },
  psychic: { fighting: 1.6, poison: 1.6, psychic: 0.625, steel: 0.625, dark: 0.390625 },
  bug: { grass: 1.6, psychic: 1.6, dark: 1.6, fire: 0.625, fighting: 0.625, poison: 0.625, flying: 0.625, ghost: 0.625, steel: 0.625, fairy: 0.625 },
  rock: { fire: 1.6, ice: 1.6, flying: 1.6, bug: 1.6, fighting: 0.625, ground: 0.625, steel: 0.625 },
  ghost: { psychic: 1.6, ghost: 1.6, dark: 0.625, normal: 0.390625 },
  dragon: { dragon: 1.6, steel: 0.625, fairy: 0.390625 },
  dark: { psychic: 1.6, ghost: 1.6, fighting: 0.625, dark: 0.625, fairy: 0.625 },
  steel: { ice: 1.6, rock: 1.6, fairy: 1.6, fire: 0.625, water: 0.625, electric: 0.625, steel: 0.625 },
  fairy: { fighting: 1.6, dragon: 1.6, dark: 1.6, fire: 0.625, poison: 0.625, steel: 0.625 },
};

const BLIND_SENTINEL = "__BLIND__";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function cleanSpeciesKey(raw) {
  return String(raw || "")
    .replace(/^Shadow\s+/i, "")
    .replace(/\s*\(Shadow\)/i, "")
    .split("(")[0]
    .trim()
    .toLowerCase();
}

function normalizeLeagueKey(raw) {
  const u = String(raw || "").trim().toUpperCase();
  if (!u) return "GREAT LEAGUE";
  if (u.includes("MASTER") || u.includes("10000")) return "MASTER LEAGUE";
  if (u.includes("ULTRA") || u.includes("2500") || u.includes("CAULDRON")) return "ULTRA LEAGUE";
  if (u.includes("LITTLE") || u.includes("500")) return "LITTLE LEAGUE";
  return "GREAT LEAGUE";
}

function getTypeEff(moveType, defTypes) {
  const atk = String(moveType || "normal").toLowerCase().trim();
  const row = TYPE_CHART[atk] || {};
  let mult = 1.0;
  for (const dt of defTypes || ["normal"]) {
    const d = String(dt || "normal").toLowerCase().trim();
    if (row[d] !== undefined) mult *= row[d];
  }
  return mult;
}

function stageMult(stg) {
  const s = clamp(Math.round(Number(stg) || 0), -4, 4);
  return s >= 0 ? (4 + s) / 4 : 4 / (4 - s);
}

function lookupSpeciesMeta(rawName, leagueStr, specOverride = null) {
  const s = String(rawName || specOverride?.species || "").trim();
  const isShad =
    Boolean(specOverride?.isShadow) || /^Shadow\s+/i.test(s) || /\(Shadow\)/i.test(s);
  const clean = s.replace(/^Shadow\s+/i, "").replace(/\s*\(Shadow\)/i, "").trim();
  const lower = clean.toLowerCase();
  const base = lower.replace(/\s*\([^)]*\)/g, "").trim().replace(/\s+/g, "_");
  const dbEntry =
    COMPACT_PVP_DB.species[lower] ||
    COMPACT_PVP_DB.species[lower.replace(/\s+/g, "_")] ||
    COMPACT_PVP_DB.species[base] || {
      name: clean || "Pokemon",
      speciesId: base || "pokemon",
      baseSpecies: base || "pokemon",
      formLabel: "Base",
      types: ["normal"],
      defaultCp: 1500,
      fastMove: "Tackle",
      fastTurns: 2,
      c1: "Body Slam",
      c2: "Surf",
      c3: "",
      atk: 175,
      def: 175,
      hp: 180,
    };

  const normLg = normalizeLeagueKey(leagueStr);
  const cpCap = normLg === "MASTER LEAGUE" ? 4500 : normLg === "ULTRA LEAGUE" ? 2500 : normLg === "LITTLE LEAGUE" ? 500 : 1500;
  const uAtk = (dbEntry.atk || 175) + 7;
  const uDef = (dbEntry.def || 175) + 14;
  const uHp = (dbEntry.hp || 180) + 14;
  const cpm = clamp(Math.sqrt((cpCap * 10.0) / (uAtk * Math.sqrt(uDef * uHp))), 0.35, 0.8403);

  const fastMove = specOverride?.fastMove || specOverride?.inferredFastMove || dbEntry.fastMove || "Tackle";
  const c1 = specOverride?.chargedMove1 || (specOverride?.confirmedChargedMoves && specOverride.confirmedChargedMoves[0]) || dbEntry.c1 || "Body Slam";
  const c2 = specOverride?.chargedMove2 || (specOverride?.confirmedChargedMoves && specOverride.confirmedChargedMoves[1]) || dbEntry.c2 || "Surf";

  return {
    name: clean || dbEntry.name,
    isShadow: isShad,
    types: Array.isArray(dbEntry.types) && dbEntry.types.length ? dbEntry.types : ["normal"],
    fastMove,
    fastTurns: specOverride?.fastTurns || dbEntry.fastTurns || 2,
    c1,
    c2,
    c3: dbEntry.c3 || "",
    effAtk: uAtk * cpm,
    effDef: uDef * cpm,
    effHp: Math.max(20, Math.floor(uHp * cpm)),
  };
}

function lookupFastStats(moveName, fallbackTurns) {
  const k = String(moveName || "").replace(/\*/g, "").trim().toLowerCase();
  const found = COMPACT_PVP_DB.fastMoves[k] || COMPACT_PVP_DB.fastMoves[k.replace(/-/g, " ")];
  const turns = (found && found.turns) || fallbackTurns || 2;
  return {
    name: String(moveName || "Fast"),
    turns,
    energy: (found && found.energy) || Math.max(3, turns * 4),
    power: found && found.power !== undefined ? found.power : Math.max(3, turns * 3),
    type: (found && found.type) || "normal",
  };
}

function lookupChargedStats(moveName, fallbackType = "normal", fallbackEnergy = 50) {
  const k = String(moveName || "").replace(/\*/g, "").trim().toLowerCase();
  const found = COMPACT_PVP_DB.chargedMoves[k] || COMPACT_PVP_DB.chargedMoves[k.replace(/-/g, " ")];
  return {
    name: String(moveName || "Charged").replace(/\*/g, "").trim(),
    type: (found && found.type) || fallbackType || "normal",
    power: (found && found.power) || 80,
    energy: clamp((found && found.energy) || fallbackEnergy || 50, 35, 100),
  };
}

function lookupMoveBuff(moveName) {
  const k = String(moveName || "").replace(/\*/g, "").trim().toLowerCase();
  const arr = (COMPACT_PVP_DB.moveBuffs && (COMPACT_PVP_DB.moveBuffs[k] || COMPACT_PVP_DB.moveBuffs[k.replace(/_/g, " ")])) || null;
  if (!arr) return { chance: 0, selfAtk: 0, selfDef: 0, oppAtk: 0, oppDef: 0 };
  return { chance: arr[0], selfAtk: arr[1], selfDef: arr[2], oppAtk: arr[3], oppDef: arr[4] };
}

function calcFastDmgPct(atkMeta, defMeta, fastMoveName, atkStg = 0, defStg = 0) {
  const f = lookupFastStats(fastMoveName, atkMeta.fastTurns);
  const stab = atkMeta.types.includes(f.type) ? 1.2 : 1.0;
  const eff = getTypeEff(f.type, defMeta.types);
  const eAtk = atkMeta.effAtk * (atkMeta.isShadow ? 1.2 : 1.0) * stageMult(atkStg);
  const eDef = defMeta.effDef * (defMeta.isShadow ? 0.8333333 : 1.0) * stageMult(defStg);
  const raw = Math.floor(0.5 * f.power * (eAtk / Math.max(10, eDef)) * stab * eff * 1.3) + 1;
  return clamp(Math.round((raw / Math.max(20, defMeta.effHp)) * 100), 1, 40);
}

function calcChargedDmgPct(atkMeta, defMeta, moveName, atkStg = 0, defStg = 0) {
  const m = lookupChargedStats(moveName, atkMeta.types[0]);
  const stab = atkMeta.types.includes(m.type) ? 1.2 : 1.0;
  const eff = getTypeEff(m.type, defMeta.types);
  const eAtk = atkMeta.effAtk * (atkMeta.isShadow ? 1.2 : 1.0) * stageMult(atkStg);
  const eDef = defMeta.effDef * (defMeta.isShadow ? 0.8333333 : 1.0) * stageMult(defStg);
  const raw = Math.floor(0.5 * m.power * (eAtk / Math.max(10, eDef)) * stab * eff * 1.3) + 1;
  return { pct: clamp(Math.round((raw / Math.max(20, defMeta.effHp)) * 100), 5, 100), energy: m.energy, eff };
}

const brCache = new Map();
function calcPairBr(uMeta, oMeta, uSh, oSh, league) {
  if (!uMeta || !oMeta || uMeta.name === BLIND_SENTINEL || oMeta.name === BLIND_SENTINEL) return 500;
  const key = `${league}|${uMeta.name}${uMeta.isShadow ? ":S" : ""}|${oMeta.name}${oMeta.isShadow ? ":S" : ""}|${uSh}v${oSh}`;
  const hit = brCache.get(key);
  if (hit !== undefined) return hit;

  const uFast = lookupFastStats(uMeta.fastMove, uMeta.fastTurns);
  const oFast = lookupFastStats(oMeta.fastMove, oMeta.fastTurns);
  const uFastEff = getTypeEff(uFast.type, oMeta.types);
  const oFastEff = getTypeEff(oFast.type, uMeta.types);
  const uC1 = calcChargedDmgPct(uMeta, oMeta, uMeta.c1, 0, 0).pct;
  const uC2 = calcChargedDmgPct(uMeta, oMeta, uMeta.c2, 0, 0).pct;
  const oC1 = calcChargedDmgPct(oMeta, uMeta, oMeta.c1, 0, 0).pct;
  const oC2 = calcChargedDmgPct(oMeta, uMeta, oMeta.c2, 0, 0).pct;
  const uBest = Math.max(uC1, uC2);
  const oBest = Math.max(oC1, oC2);
  const uEpt = uFast.energy / Math.max(1, uFast.turns);
  const oEpt = oFast.energy / Math.max(1, oFast.turns);
  const avgSh = (uSh + oSh) * 0.5;
  const cWeight = avgSh <= 0.5 ? 1.8 : avgSh <= 1.5 ? 1.3 : 0.85;
  const fWeight = avgSh <= 0.5 ? 95 : avgSh <= 1.5 ? 120 : 155;
  const shBias = (uSh - oSh) * (85 + 0.65 * ((uBest + oBest) * 0.5));
  const delta = (uBest * (uEpt / 3.5) - oBest * (oEpt / 3.5)) * cWeight + (uFastEff - oFastEff) * fWeight + shBias;
  const res = clamp(Math.round(500 + delta), 150, 850);
  brCache.set(key, res);
  return res;
}

// =============================================================================
// 2. Load & Deduplicate All Local Battles (Batches + Global Meta Logs)
// =============================================================================

function loadAllBattles() {
  const byId = new Map();

  // Preferred source: rich telemetry batches (`.aistudio/telemetry_cache/batches/*.jsonl`)
  if (fs.existsSync(BATCHES_DIR)) {
    const files = fs.readdirSync(BATCHES_DIR).filter((f) => f.endsWith(".jsonl")).sort();
    for (const f of files) {
      const lines = fs.readFileSync(path.join(BATCHES_DIR, f), "utf8").split(/\r?\n/).filter(Boolean);
      for (const l of lines) {
        let b;
        try {
          b = JSON.parse(l);
        } catch {
          continue;
        }
        const id = String(b.battleId || b.id || "").trim();
        if (!id) continue;
        const result = String(b.result || "").toUpperCase();
        if (result !== "WIN" && result !== "LOSS") continue;
        const uSpecs = Array.isArray(b.userTeamSpecs) ? b.userTeamSpecs : [];
        const oSpecs = Array.isArray(b.oppTeamSpecs) ? b.oppTeamSpecs : [];
        const uNames = uSpecs.map((s) => s.species).filter(Boolean);
        const oNames = oSpecs.map((s) => (s.isShadow && !String(s.species || "").startsWith("Shadow ") ? `Shadow ${s.species}` : s.species)).filter(Boolean);
        if (uNames.length === 0 || oNames.length === 0) continue;

        byId.set(id, {
          battleId: id,
          source: "telemetry_batch",
          screenName: b.uploaderHandle || "unknown",
          league: normalizeLeagueKey(b.league),
          rawLeague: b.league || "GREAT LEAGUE",
          result,
          winLabel: result === "WIN" ? 1 : 0,
          archetype: String(b.teamArchetype || "ABC").toUpperCase(),
          timestampMs: Number(b.timestampMs) || 0,
          durationSec: Number(b.battleDurationSec) || 90,
          uNames,
          oNames,
          uSpecs,
          oSpecs,
          timelineEvents: Array.isArray(b.timelineEvents) ? b.timelineEvents : [],
        });
      }
    }
  }

  // Supplemental source: D1 Global Meta Logs (`.aistudio/global_meta_logs.jsonl`)
  if (fs.existsSync(GLOBAL_META_FILE)) {
    const lines = fs.readFileSync(GLOBAL_META_FILE, "utf8").split(/\r?\n/).filter(Boolean);
    for (const l of lines) {
      let o;
      try {
        o = JSON.parse(l);
      } catch {
        continue;
      }
      const p = o.payload && typeof o.payload === "object" ? o.payload : {};
      const id = String(o.logId || p.id || "").trim();
      if (!id || byId.has(id)) continue;
      const result = String(o.result || p.result || "").toUpperCase();
      if (result !== "WIN" && result !== "LOSS") continue;
      const uNames = (Array.isArray(o.userTeam) && o.userTeam.length ? o.userTeam : p.userPokemon || []).filter(Boolean);
      const oNames = (Array.isArray(o.opponents) && o.opponents.length ? o.opponents : p.opponents || []).filter(Boolean);
      if (uNames.length === 0 || oNames.length === 0) continue;

      byId.set(id, {
        battleId: id,
        source: "global_meta_d1",
        screenName: o.screenName || "unknown",
        league: normalizeLeagueKey(o.league || p.league),
        rawLeague: o.league || p.league || "GREAT LEAGUE",
        result,
        winLabel: result === "WIN" ? 1 : 0,
        archetype: "ABC",
        timestampMs: Number(o.timestampMs || p.timestampMs) || 0,
        durationSec: Number(p.battleDurationSec) || 90,
        uNames,
        oNames,
        uSpecs: [],
        oSpecs: [],
        timelineEvents: Array.isArray(p.timelineEvents) ? p.timelineEvents : [],
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.timestampMs - b.timestampMs);
}

// =============================================================================
// 3. Canonical 14-Feature State Reconstruction & Legacy Evaluator
// =============================================================================

const FEATURE_NAMES = [
  "activeBr",
  "activeHp",
  "activeEnergyReady",
  "shieldLead",
  "shieldMid",
  "shieldEnd",
  "aliveDiff",
  "totalHpDiff",
  "backlineAlign",
  "swapLock",
  "buffStageNet",
  "koRace",
  "benchBankedEnergy",
  "switchAdvantage",
];

// Vetted domain priors (used both as Bayesian shrinkage anchor & fallback defaults)
const PRIOR_WEIGHTS = [
  0.34, // activeBr
  0.85, // activeHp
  0.42, // activeEnergyReady
  0.52, // shieldLead
  0.65, // shieldMid
  0.78, // shieldEnd
  0.95, // aliveDiff
  0.55, // totalHpDiff
  0.48, // backlineAlign
  0.45, // swapLock
  0.52, // buffStageNet
  0.48, // koRace
  0.36, // benchBankedEnergy
  0.32, // switchAdvantage
];
const PRIOR_BIAS = 0.0;

// Minimum monotonic sign guarantees so small data never flips obvious PvP invariants
const MIN_BOUNDS = [0.10, 0.25, 0.08, 0.15, 0.20, 0.25, 0.35, 0.15, 0.15, 0.08, 0.10, 0.05, 0.05, 0.05];
const MAX_BOUNDS = [1.50, 2.50, 1.80, 2.00, 2.20, 2.50, 2.60, 2.00, 1.80, 1.80, 1.80, 1.80, 1.50, 1.50];

function estTurnsToKo(defHpPct, fastDmgPct, fastTurns, fastEnergy, curE, cheapCost, bestChargedDmgPct, defShields) {
  const safeFastDmg = Math.max(0.7, fastDmgPct);
  const tFast = Math.ceil(Math.max(1, defHpPct) / safeFastDmg) * Math.max(1, fastTurns);
  const fNeed = curE >= cheapCost ? 0 : Math.ceil((cheapCost - curE) / Math.max(1, fastEnergy));
  const fPerMove = Math.ceil(cheapCost / Math.max(1, fastEnergy));
  const shieldBurnTurns = defShields * fPerMove * Math.max(1, fastTurns);
  let tCharge = (fNeed * Math.max(1, fastTurns)) + shieldBurnTurns + 1;
  if (bestChargedDmgPct < defHpPct * 0.65) {
    const remHp = Math.max(0, defHpPct - bestChargedDmgPct);
    tCharge += Math.ceil(remHp / safeFastDmg) * Math.max(1, fastTurns);
  }
  return clamp(Math.min(tFast, tCharge), 1, 120);
}

function extract14Features(uMetas, oMetas, st, league) {
  const uAlive = [0, 1, 2].filter((i) => i < uMetas.length && (st.uHp[i] ?? 0) > 0);
  const oAlive = [0, 1, 2].filter((i) => i < oMetas.length && (st.oHp[i] ?? 0) > 0);
  if (uAlive.length === 0) return { terminalProb: 0.02, vec: new Array(14).fill(0) };
  if (oAlive.length === 0) return { terminalProb: 0.98, vec: new Array(14).fill(0) };

  const uActIdx = uAlive.includes(st.uIdx) ? st.uIdx : uAlive[0];
  const oActIdx = oAlive.includes(st.oIdx) ? st.oIdx : oAlive[0];
  const uMon = uMetas[uActIdx];
  const oMon = oMetas[oActIdx];

  const uSh = clamp(st.uSh, 0, 2);
  const oSh = clamp(st.oSh, 0, 2);
  const uAtkStg = clamp(st.uAtkStg?.[uActIdx] ?? 0, -4, 4);
  const uDefStg = clamp(st.uDefStg?.[uActIdx] ?? 0, -4, 4);
  const oAtkStg = clamp(st.oAtkStg?.[oActIdx] ?? 0, -4, 4);
  const oDefStg = clamp(st.oDefStg?.[oActIdx] ?? 0, -4, 4);

  const stageRatio = (stageMult(uAtkStg) * stageMult(uDefStg)) / (stageMult(oAtkStg) * stageMult(oDefStg));
  const buffStageNet = clamp(Math.log(Math.max(0.15, stageRatio)), -1.8, 1.8);

  const baseActiveBr = calcPairBr(uMon, oMon, uSh, oSh, league);
  const stageAdjustedActiveBr = clamp(baseActiveBr + buffStageNet * 180, 150, 850);

  const uHpAct = clamp(st.uHp[uActIdx] ?? 100, 1, 100);
  const oHpAct = clamp(st.oHp[oActIdx] ?? 100, 1, 100);
  const uHpFrac = clamp(uHpAct / 100, 0.04, 1.0);
  const oHpFrac = clamp(oHpAct / 100, 0.04, 1.0);

  const uFastSt = lookupFastStats(uMon.fastMove, uMon.fastTurns);
  const oFastSt = lookupFastStats(oMon.fastMove, oMon.fastTurns);
  const uC1Info = calcChargedDmgPct(uMon, oMon, uMon.c1, uAtkStg, oDefStg);
  const uC2Info = calcChargedDmgPct(uMon, oMon, uMon.c2, uAtkStg, oDefStg);
  const oC1Info = calcChargedDmgPct(oMon, uMon, oMon.c1, oAtkStg, uDefStg);
  const oC2Info = calcChargedDmgPct(oMon, uMon, oMon.c2, oAtkStg, uDefStg);
  const uCheapCost = Math.min(uC1Info.energy, uC2Info.energy);
  const oCheapCost = Math.min(oC1Info.energy, oC2Info.energy);
  const uBestDmg = Math.max(uC1Info.pct, uC2Info.pct);
  const oBestDmg = Math.max(oC1Info.pct, oC2Info.pct);

  const uEAct = st.uE[uActIdx] ?? 0;
  const oEAct = st.oE[oActIdx] ?? 0;
  let uReady = Math.min(2.0, uEAct / Math.max(35, uCheapCost));
  let oReady = Math.min(2.0, oEAct / Math.max(35, oCheapCost));
  if (uHpAct < 15 && uEAct < uCheapCost) uReady *= 0.35;
  if (oHpAct < 15 && oEAct < oCheapCost) oReady *= 0.35;
  let cmpBoost = 0;
  if (uEAct >= uCheapCost && oEAct >= oCheapCost) {
    cmpBoost = uMon.effAtk * stageMult(uAtkStg) >= oMon.effAtk * stageMult(oAtkStg) ? 0.25 : -0.25;
  }
  const activeEnergyReady = clamp(uReady - oReady + cmpBoost, -2.2, 2.2);

  const aliveTotal = uAlive.length + oAlive.length;
  const shDiff = uSh - oSh;
  const shieldLead = shDiff * (aliveTotal >= 5 ? 1 : 0);
  const shieldMid = shDiff * (aliveTotal >= 3 && aliveTotal <= 4 ? 1 : 0);
  const shieldEnd = shDiff * (aliveTotal <= 2 ? 1 : 0);
  const aliveDiff = uAlive.length - oAlive.length;

  const uTotHp = uAlive.reduce((a, i) => a + Math.max(0, st.uHp[i] ?? 0), 0);
  const oTotHp = oAlive.reduce((a, i) => a + Math.max(0, st.oHp[i] ?? 0), 0);
  const totalHpDiff = (uTotHp - oTotHp) / 100;

  const bUSh = Math.min(1, uSh);
  const bOSh = Math.min(1, oSh);
  const pairScore = (ui, oi) => {
    const bR = calcPairBr(uMetas[ui], oMetas[oi], bUSh, bOSh, league);
    const hpS = ((st.uHp[ui] ?? 100) / 100 * 0.5 + 0.5) - ((st.oHp[oi] ?? 100) / 100 * 0.5 + 0.5);
    return bR + hpS * 70 + ((st.uE[ui] ?? 0) - (st.oE[oi] ?? 0)) * 0.45;
  };
  const oBench = oAlive.filter((oi) => oi !== oActIdx);
  let backAvg = stageAdjustedActiveBr;
  if (oBench.length > 0) {
    const sScores = [];
    for (const oi of oBench) {
      const ans = uAlive.map((ui) => pairScore(ui, oi));
      const bestA = Math.max(...ans);
      const worstA = Math.min(...ans);
      const avgA = ans.reduce((a, b) => a + b, 0) / ans.length;
      sScores.push(st.uSwSec <= st.oSwSec + 4 ? 0.62 * bestA + 0.38 * avgA : 0.35 * bestA + 0.65 * worstA);
    }
    backAvg = sScores.reduce((a, b) => a + b, 0) / sScores.length;
  } else {
    const uBench = uAlive.filter((ui) => ui !== uActIdx);
    if (uBench.length > 0) {
      const ans = uBench.map((ui) => pairScore(ui, oActIdx));
      backAvg = 0.65 * Math.max(...ans) + 0.35 * (ans.reduce((a, b) => a + b, 0) / ans.length);
    }
  }
  const backlineAlign = (backAvg - 500) / 100;

  let swapLock = 0;
  if (st.uSwSec > 5 && stageAdjustedActiveBr < 460 && uAlive.length > 1) {
    swapLock -= Math.min(1.0, (460 - stageAdjustedActiveBr) / 160) * Math.min(1.0, st.uSwSec / 35);
  }
  if (st.oSwSec > 5 && stageAdjustedActiveBr > 540 && oAlive.length > 1) {
    swapLock += Math.min(1.0, (stageAdjustedActiveBr - 540) / 160) * Math.min(1.0, st.oSwSec / 35);
  }

  const uFD = calcFastDmgPct(uMon, oMon, uMon.fastMove, uAtkStg, oDefStg);
  const oFD = calcFastDmgPct(oMon, uMon, oMon.fastMove, oAtkStg, uDefStg);
  const uTKo = estTurnsToKo(oHpAct, uFD, uFastSt.turns, uFastSt.energy, uEAct, uCheapCost, uBestDmg, oSh);
  const oTKo = estTurnsToKo(uHpAct, oFD, oFastSt.turns, oFastSt.energy, oEAct, oCheapCost, oBestDmg, uSh);
  const koRace = (oTKo - uTKo) / Math.max(1, oTKo + uTKo);

  const uBenchE = uAlive.filter((ui) => ui !== uActIdx).reduce((acc, ui) => acc + (st.uE[ui] ?? 0), 0);
  const oBenchE = oAlive.filter((oi) => oi !== oActIdx).reduce((acc, oi) => acc + (st.oE[oi] ?? 0), 0);
  const benchBankedEnergy = clamp((uBenchE - oBenchE) / 100, -2.0, 2.0);

  let switchAdvantage = 0;
  if (st.oSwSec > 5 && stageAdjustedActiveBr > 530 && uAlive.length >= 2) switchAdvantage = 1;
  else if (st.uSwSec > 5 && stageAdjustedActiveBr < 470 && oAlive.length >= 2) switchAdvantage = -1;

  return {
    terminalProb: null,
    vec: [
      (stageAdjustedActiveBr - 500) / 100,
      uHpFrac - oHpFrac,
      activeEnergyReady,
      shieldLead,
      shieldMid,
      shieldEnd,
      aliveDiff,
      totalHpDiff,
      backlineAlign,
      swapLock,
      buffStageNet,
      koRace,
      benchBankedEnergy,
      switchAdvantage,
    ],
  };
}

function evalLegacyMidBattleWinProb(uMetas, oMetas, st, league) {
  const uAlive = [0, 1, 2].filter((i) => i < uMetas.length && (st.uHp[i] ?? 0) > 0);
  const oAlive = [0, 1, 2].filter((i) => i < oMetas.length && (st.oHp[i] ?? 0) > 0);
  if (uAlive.length === 0) return 0.02;
  if (oAlive.length === 0) return 0.98;
  const uActIdx = uAlive.includes(st.uIdx) ? st.uIdx : uAlive[0];
  const oActIdx = oAlive.includes(st.oIdx) ? st.oIdx : oAlive[0];
  const uSh = clamp(st.uSh, 0, 2);
  const oSh = clamp(st.oSh, 0, 2);
  const activeRating = calcPairBr(uMetas[uActIdx], oMetas[oActIdx], uSh, oSh, league);
  const uHpFrac = clamp((st.uHp[uActIdx] ?? 100) / 100, 0.04, 1);
  const oHpFrac = clamp((st.oHp[oActIdx] ?? 100) / 100, 0.04, 1);
  const activeHpBias = (uHpFrac - oHpFrac) * 90;
  const activeEnergyBias = ((st.uE[uActIdx] ?? 0) - (st.oE[oActIdx] ?? 0)) * 0.95;
  let swapLockBias = 0;
  if (st.uSwSec > 6 && activeRating < 450 && uAlive.length > 1) {
    swapLockBias -= Math.min(42, (450 - activeRating) * 0.18);
  }
  if (st.oSwSec > 6 && activeRating > 550 && oAlive.length > 1) {
    swapLockBias += Math.min(42, (activeRating - 550) * 0.18);
  }
  const pairScore = (ui, oi) => {
    const baseR = calcPairBr(uMetas[ui], oMetas[oi], 1, 1, league);
    const hpScale = ((st.uHp[ui] ?? 100) / 100 * 0.5 + 0.5) - ((st.oHp[oi] ?? 100) / 100 * 0.5 + 0.5);
    const eBonus = ((st.uE[ui] ?? 0) - (st.oE[oi] ?? 0)) * 0.45;
    return baseR + hpScale * 70 + eBonus;
  };
  const oBench = oAlive.filter((oi) => oi !== oActIdx);
  let backAvg = activeRating;
  if (oBench.length > 0) {
    const slotScores = [];
    for (const oi of oBench) {
      const answers = uAlive.map((ui) => pairScore(ui, oi));
      const bestAns = Math.max(...answers);
      const worstAns = Math.min(...answers);
      const avgAns = answers.reduce((a, b) => a + b, 0) / answers.length;
      slotScores.push(st.uSwSec <= st.oSwSec + 4 ? 0.62 * bestAns + 0.38 * avgAns : 0.35 * bestAns + 0.65 * worstAns);
    }
    backAvg = slotScores.reduce((a, b) => a + b, 0) / slotScores.length;
  } else {
    const uBench = uAlive.filter((ui) => ui !== uActIdx);
    if (uBench.length > 0) {
      const answers = uBench.map((ui) => pairScore(ui, oActIdx));
      backAvg = 0.65 * Math.max(...answers) + 0.35 * (answers.reduce((a, b) => a + b, 0) / answers.length);
    }
  }
  const uTotalHp = uAlive.reduce((acc, i) => acc + Math.max(0, st.uHp[i] ?? 0), 0);
  const oTotalHp = oAlive.reduce((acc, i) => acc + Math.max(0, st.oHp[i] ?? 0), 0);
  const aliveDiffBias = (uAlive.length - oAlive.length) * 105;
  const totalHpBias = ((uTotalHp - oTotalHp) / 300) * 75;
  const shieldDiffBias = (uSh - oSh) * 52;
  const activeWeight = uAlive.length === 1 && oAlive.length === 1 ? 0.85 : 0.40;
  const compositeBr =
    activeWeight * (activeRating + activeHpBias + activeEnergyBias + swapLockBias) +
    (1 - activeWeight) * backAvg +
    aliveDiffBias +
    totalHpBias +
    shieldDiffBias;
  return clamp(1 / (1 + Math.exp(-0.0082 * (compositeBr - 500))), 0.02, 0.98);
}

// =============================================================================
// 4. Normalize Events & Replay Each Battle to Extract Samples + Policy Signals
// =============================================================================

function normalizeEvents(rawEvents, durSec) {
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) return [];
  const sorted = rawEvents
    .map((ev) => ({ ev, t: Math.max(0, Number(ev && ev.t) || 0) }))
    .sort((a, b) => a.t - b.t);
  const maxT = Math.max(Number(durSec) || 0, sorted[sorted.length - 1]?.t || 0);
  const charges = sorted.filter((s) => String(s.ev?.type || "").toUpperCase() === "CHARGED_ATTACK");
  const out = [];
  for (const item of sorted) {
    const typeUpper = String(item.ev?.type || "SWAP").toUpperCase();
    const actorLower = String(item.ev?.actor || "user").toLowerCase() === "opp" ? "opp" : "user";
    if (typeUpper === "SHIELD") {
      const hasParent = charges.some((c) => {
        const ca = String(c.ev?.actor || "user").toLowerCase() === "opp" ? "opp" : "user";
        if (ca === actorLower) return false;
        const dt = item.t - c.t;
        return dt >= -1.0 && dt <= 10.5 && (Boolean(c.ev?.shielded) || (typeof c.ev?.hpDeltaPct === "number" && c.ev.hpDeltaPct <= 2));
      });
      if (hasParent) continue;
    }
    const isSyntheticKo =
      typeUpper === "CHARGED_ATTACK" &&
      item.ev?.turnIndex == null &&
      !item.ev?.moveResolutionSource &&
      item.ev?.preThrowEnergy == null &&
      (item.ev?.hpAfterPct === 0 || (maxT > 3 && item.t >= maxT - 0.5));
    out.push({ ev: item.ev, t: item.t, typeUpper, actorLower, isSyntheticKo });
  }
  return out;
}

function replayAndExtractBattleData(battle) {
  const uMetas = battle.uNames.slice(0, 3).map((nm, i) => lookupSpeciesMeta(nm, battle.league, battle.uSpecs[i]));
  const oMetas = battle.oNames.slice(0, 3).map((nm, i) => lookupSpeciesMeta(nm, battle.league, battle.oSpecs[i]));
  if (uMetas.length === 0 || oMetas.length === 0) return null;

  const findIdx = (metas, rawName) => {
    if (!rawName) return -1;
    const k = cleanSpeciesKey(rawName);
    const exact = metas.findIndex((m) => m.name.toLowerCase() === String(rawName).toLowerCase());
    if (exact >= 0) return exact;
    return metas.findIndex((m) => cleanSpeciesKey(m.name) === k);
  };

  const norm = normalizeEvents(battle.timelineEvents, battle.durationSec);
  if (norm.length === 0) return null;

  const st = {
    uIdx: 0,
    oIdx: 0,
    uHp: [0, 1, 2].map((i) => (i < uMetas.length ? 100 : 0)),
    oHp: [0, 1, 2].map((i) => (i < oMetas.length ? 100 : 0)),
    uE: [0, 0, 0],
    oE: [0, 0, 0],
    uSh: 2,
    oSh: 2,
    uSwSec: 0,
    oSwSec: 0,
    uAtkStg: [0, 0, 0],
    uDefStg: [0, 0, 0],
    oAtkStg: [0, 0, 0],
    oDefStg: [0, 0, 0],
  };

  let prevT = 0;
  const faintedU = [false, false, false];
  const faintedO = [false, false, false];
  const rawSamples = [];
  const oppShieldEvents = [];
  const userShieldEvents = [];
  const oppThrowMoves = [];
  const oppSwapEvents = [];
  const oppCatchEvents = [];
  const oppTimingEvents = [];
  const coachEvents = [];
  let lastOppSwapSec = -999;
  let lastOppSwapInIdx = -1;

  for (let idx = 0; idx < norm.length; idx++) {
    const item = norm[idx];
    const ev = item.ev;
    const dtSec = Math.max(0, Math.round(item.t - prevT));
    prevT = item.t;
    st.uSwSec = Math.max(0, st.uSwSec - dtSec);
    st.oSwSec = Math.max(0, st.oSwSec - dtSec);

    if (item.typeUpper === "CHARGED_ATTACK") {
      if (item.actorLower === "user") {
        const ui = findIdx(uMetas, ev.activePokemon);
        if (ui >= 0) st.uIdx = ui;
        const oi = findIdx(oMetas, ev.defenderPokemon);
        if (oi >= 0) st.oIdx = oi;
      } else {
        const oi = findIdx(oMetas, ev.activePokemon);
        if (oi >= 0) st.oIdx = oi;
        const ui = findIdx(uMetas, ev.defenderPokemon);
        if (ui >= 0) st.uIdx = ui;
      }
    } else if (item.typeUpper === "SWAP") {
      if (item.actorLower === "user") st.uSwSec = 0;
      else st.oSwSec = 0;
    }

    const preUSh = st.uSh;
    const preOSh = st.oSh;
    const preOHp = st.oHp[st.oIdx] ?? 100;
    const preUHp = st.uHp[st.uIdx] ?? 100;
    const preUIdx = st.uIdx;
    const preOIdx = st.oIdx;

    if (Array.isArray(ev.userSlotHpPct)) {
      for (let i = 0; i < 3; i++) {
        const v = ev.userSlotHpPct[i];
        if (typeof v === "number" && v > 0 && !faintedU[i] && i < uMetas.length) st.uHp[i] = clamp(v, 1, 100);
        else if (v === 0 && (faintedU[i] || i === st.uIdx)) st.uHp[i] = 0;
      }
    }
    if (Array.isArray(ev.oppSlotHpPct)) {
      for (let i = 0; i < 3; i++) {
        const v = ev.oppSlotHpPct[i];
        if (typeof v === "number" && v > 0 && !faintedO[i] && i < oMetas.length) st.oHp[i] = clamp(v, 1, 100);
        else if (v === 0 && (faintedO[i] || i === st.oIdx)) st.oHp[i] = 0;
      }
    }
    if (typeof ev.userShieldsRemaining === "number") st.uSh = clamp(ev.userShieldsRemaining, 0, 2);
    if (typeof ev.oppShieldsRemaining === "number") st.oSh = clamp(ev.oppShieldsRemaining, 0, 2);
    if (typeof ev.playerSwapRemainingSec === "number") st.uSwSec = Math.max(0, ev.playerSwapRemainingSec);
    if (typeof ev.oppSwapRemainingSec === "number") st.oSwSec = Math.max(0, ev.oppSwapRemainingSec);

    if (item.typeUpper === "FAINT") {
      if (item.actorLower === "user") {
        const fi = findIdx(uMetas, ev.pokemonFainted || ev.pokemonOut);
        const fSlot = fi >= 0 ? fi : st.uIdx;
        st.uHp[fSlot] = 0;
        st.uE[fSlot] = 0;
        st.uAtkStg[fSlot] = 0;
        st.uDefStg[fSlot] = 0;
        faintedU[fSlot] = true;
        const inI = findIdx(uMetas, ev.pokemonIn);
        if (inI >= 0) st.uIdx = inI;
        else {
          const al = st.uHp.findIndex((h, k) => k < uMetas.length && h > 0);
          if (al >= 0) st.uIdx = al;
        }
      } else {
        const fi = findIdx(oMetas, ev.pokemonFainted || ev.pokemonOut);
        const fSlot = fi >= 0 ? fi : st.oIdx;
        st.oHp[fSlot] = 0;
        st.oE[fSlot] = 0;
        st.oAtkStg[fSlot] = 0;
        st.oDefStg[fSlot] = 0;
        faintedO[fSlot] = true;
        const inI = findIdx(oMetas, ev.pokemonIn);
        if (inI >= 0) st.oIdx = inI;
        else {
          const al = st.oHp.findIndex((h, k) => k < oMetas.length && h > 0);
          if (al >= 0) st.oIdx = al;
        }
      }
    } else if (item.typeUpper === "SWAP") {
      if (item.actorLower === "user") {
        st.uAtkStg[st.uIdx] = 0;
        st.uDefStg[st.uIdx] = 0;
        const inI = findIdx(uMetas, ev.pokemonIn);
        if (inI >= 0) st.uIdx = inI;
        if (typeof ev.playerSwapRemainingSec !== "number" || ev.playerSwapRemainingSec <= 0) st.uSwSec = 45;
      } else {
        const oldBr = calcPairBr(uMetas[st.uIdx], oMetas[st.oIdx], st.uSh, st.oSh, battle.league);
        st.oAtkStg[st.oIdx] = 0;
        st.oDefStg[st.oIdx] = 0;
        const inI = findIdx(oMetas, ev.pokemonIn);
        if (inI >= 0) st.oIdx = inI;
        lastOppSwapSec = item.t;
        lastOppSwapInIdx = st.oIdx;
        const newBr = calcPairBr(uMetas[st.uIdx], oMetas[st.oIdx], st.uSh, st.oSh, battle.league);
        if (item.t <= 15 && preOIdx === 0 && st.oIdx !== 0) {
          oppSwapEvents.push({ phase: "LEAD_SWAP", oldUserBr: oldBr, newUserBr: newBr });
        } else {
          oppSwapEvents.push({ phase: "COUNTER_SWAP", oldUserBr: oldBr, newUserBr: newBr });
        }
        if (typeof ev.oppSwapRemainingSec !== "number" || ev.oppSwapRemainingSec <= 0) st.oSwSec = 45;
      }
    } else if (item.typeUpper === "CHARGED_ATTACK" && !item.isSyntheticKo) {
      const mvName = String(ev.inferredMoveName || "").trim();
      const buff = lookupMoveBuff(mvName);
      if (item.actorLower === "user") {
        const uMeta = uMetas[st.uIdx];
        const oMeta = oMetas[st.oIdx];
        const mvType = lookupChargedStats(mvName, uMeta.types[0]).type;
        const incomingEff = getTypeEff(mvType, oMeta.types);
        if (lastOppSwapSec >= 0 && item.t - lastOppSwapSec <= 3.5 && lastOppSwapInIdx === st.oIdx && incomingEff <= 0.65) {
          oppCatchEvents.push({ caught: 1 });
        } else if (st.oSwSec <= 0) {
          const hasBenchResistor = oMetas.some((bm, k) => k !== st.oIdx && !faintedO[k] && st.oHp[k] > 0 && getTypeEff(mvType, bm.types) <= 0.65);
          if (hasBenchResistor) oppCatchEvents.push({ caught: 0 });
        }
        const dmgCalc = calcChargedDmgPct(uMeta, oMeta, mvName, st.uAtkStg[st.uIdx], st.oDefStg[st.oIdx]);
        const hpBefore = typeof ev.hpBeforePct === "number" && ev.hpBeforePct > 0 ? ev.hpBeforePct : preOHp;
        const rawDmg = typeof ev.expectedMoveDmgPct === "number" && ev.expectedMoveDmgPct > 0 ? ev.expectedMoveDmgPct : dmgCalc.pct;
        const shBefore = typeof ev.oppShieldsRemaining === "number" ? (ev.shielded ? Math.min(2, ev.oppShieldsRemaining + 1) : ev.oppShieldsRemaining) : preOSh;
        if (shBefore > 0) {
          const cheapestE = Math.min(lookupChargedStats(uMeta.c1, uMeta.types[0]).energy, lookupChargedStats(uMeta.c2, uMeta.types[0]).energy);
          const mvEnergy = lookupChargedStats(mvName, uMeta.types[0]).energy;
          const isBait = mvEnergy <= cheapestE && mvEnergy <= 45 && rawDmg < 48;
          oppShieldEvents.push({
            shielded: Boolean(ev.shielded) ? 1 : 0,
            league: battle.league,
            dmgFracOfHp: clamp(rawDmg / Math.max(10, hpBefore), 0, 2.0),
            rawDmgFrac: clamp(rawDmg / 100, 0, 1.0),
            isLethal: rawDmg >= hpBefore - 3 ? 1 : 0,
            has2Shields: shBefore >= 2 ? 1 : 0,
            isBaitMove: isBait ? 1 : 0,
            oppEnergyReady: (st.oE[st.oIdx] ?? 0) >= 35 ? 1 : 0,
          });
        }
        if (buff.chance >= 0.99) {
          st.uAtkStg[st.uIdx] = clamp(st.uAtkStg[st.uIdx] + buff.selfAtk, -4, 4);
          st.uDefStg[st.uIdx] = clamp(st.uDefStg[st.uIdx] + buff.selfDef, -4, 4);
          if (!ev.shielded) {
            st.oAtkStg[st.oIdx] = clamp(st.oAtkStg[st.oIdx] + buff.oppAtk, -4, 4);
            st.oDefStg[st.oIdx] = clamp(st.oDefStg[st.oIdx] + buff.oppDef, -4, 4);
          }
        }
        if (typeof ev.userEnergy === "number") st.uE[st.uIdx] = clamp(ev.userEnergy, 0, 100);
        if (typeof ev.oppEnergy === "number") st.oE[st.oIdx] = clamp(ev.oppEnergy, 0, 100);
        if (typeof ev.hpAfterPct === "number") st.oHp[st.oIdx] = clamp(ev.hpAfterPct, 0, 100);
      } else {
        const oMeta = oMetas[st.oIdx];
        const uMeta = uMetas[st.uIdx];
        if ((uMeta.fastTurns || 2) !== (oMeta.fastTurns || 2) && (uMeta.fastTurns || 2) > 1) {
          oppTimingEvents.push({ clean: ev.hasTimingLeak ? 0 : 1 });
        }
        const dmgCalc = calcChargedDmgPct(oMeta, uMeta, mvName, st.oAtkStg[st.oIdx], st.uDefStg[st.uIdx]);
        const hpBefore = typeof ev.hpBeforePct === "number" && ev.hpBeforePct > 0 ? ev.hpBeforePct : preUHp;
        const rawDmg = typeof ev.expectedMoveDmgPct === "number" && ev.expectedMoveDmgPct > 0 ? ev.expectedMoveDmgPct : dmgCalc.pct;
        const shBefore = typeof ev.userShieldsRemaining === "number" ? (ev.shielded ? Math.min(2, ev.userShieldsRemaining + 1) : ev.userShieldsRemaining) : preUSh;
        if (shBefore > 0) {
          const cheapestE = Math.min(lookupChargedStats(oMeta.c1, oMeta.types[0]).energy, lookupChargedStats(oMeta.c2, oMeta.types[0]).energy);
          const mvEnergy = lookupChargedStats(mvName, oMeta.types[0]).energy;
          const isBait = mvEnergy <= cheapestE && mvEnergy <= 45 && rawDmg < 48;
          userShieldEvents.push({
            shielded: Boolean(ev.shielded) ? 1 : 0,
            winLabel: battle.winLabel,
            league: battle.league,
            dmgFracOfHp: clamp(rawDmg / Math.max(10, hpBefore), 0, 2.0),
            rawDmgFrac: clamp(rawDmg / 100, 0, 1.0),
            isLethal: rawDmg >= hpBefore - 3 ? 1 : 0,
            has2Shields: shBefore >= 2 ? 1 : 0,
            isBaitMove: isBait ? 1 : 0,
            oppEnergyReady: (st.uE[st.uIdx] ?? 0) >= 35 ? 1 : 0,
          });
        }
        const oC1E = lookupChargedStats(oMeta.c1, oMeta.types[0]).energy;
        const oC2E = lookupChargedStats(oMeta.c2, oMeta.types[0]).energy;
        const mvE = lookupChargedStats(mvName, oMeta.types[0]).energy;
        if (Math.abs(oC1E - oC2E) >= 10) {
          oppThrowMoves.push({ uShBefore: shBefore, isCheaper: mvE <= Math.min(oC1E, oC2E) });
        }
        if (buff.chance >= 0.99) {
          st.oAtkStg[st.oIdx] = clamp(st.oAtkStg[st.oIdx] + buff.selfAtk, -4, 4);
          st.oDefStg[st.oIdx] = clamp(st.oDefStg[st.oIdx] + buff.selfDef, -4, 4);
          if (!ev.shielded) {
            st.uAtkStg[st.uIdx] = clamp(st.uAtkStg[st.uIdx] + buff.oppAtk, -4, 4);
            st.uDefStg[st.uIdx] = clamp(st.uDefStg[st.uIdx] + buff.oppDef, -4, 4);
          }
        }
        if (typeof ev.userEnergy === "number") st.uE[st.uIdx] = clamp(ev.userEnergy, 0, 100);
        if (typeof ev.oppEnergy === "number") st.oE[st.oIdx] = clamp(ev.oppEnergy, 0, 100);
        if (typeof ev.hpAfterPct === "number") st.uHp[st.uIdx] = clamp(ev.hpAfterPct, 0, 100);
      }
    }

    const coachPhaseUpper = String(ev.decisionPhase || "MIDGAME").toUpperCase();
    const coachActionStr = String(ev.recommendedAction || "").trim();
    const isPacingOnlyCoachCall =
      coachPhaseUpper === "PACING" ||
      coachPhaseUpper === "PACING_WINDOW" ||
      coachPhaseUpper === "FARM_DOWN" ||
      (coachPhaseUpper === "POST_FAINT_SWAP" && Number(ev.userAliveCount ?? 2) <= 1) ||
      /^(?:Safe farm:|Cadence:|⚡\s*Fast KO:|🛑\s*0F:|🚨\s*1F\s+pre-|⚠️\s*2F\s+pre-)/i.test(coachActionStr);
    if (coachActionStr && typeof ev.followedRecommendation === "boolean" && !isPacingOnlyCoachCall) {
      coachEvents.push({
        battleId: battle.battleId,
        winLabel: battle.winLabel,
        league: battle.league,
        archetype: battle.archetype,
        phase: coachPhaseUpper,
        action: coachActionStr,
        followed: ev.followedRecommendation,
        tSec: item.t,
      });
    }

    // Extract mid-battle feature sample after SWAP / FAINT / real CHARGED_ATTACK (non-terminal)
    if (!item.isSyntheticKo && (item.typeUpper === "CHARGED_ATTACK" || item.typeUpper === "SWAP" || item.typeUpper === "FAINT")) {
      const feat = extract14Features(uMetas, oMetas, st, battle.league);
      if (feat.terminalProb === null) {
        const legacyP = evalLegacyMidBattleWinProb(uMetas, oMetas, st, battle.league);
        rawSamples.push({
          battleId: battle.battleId,
          league: battle.league,
          tSec: item.t,
          label: battle.winLabel,
          vec: feat.vec,
          legacyP,
        });
      }
    }
  }

  // Normalize per-battle sample weights so longer battles do not overpower short battles
  const w = rawSamples.length > 0 ? 1.0 / rawSamples.length : 0;
  for (const s of rawSamples) s.weight = w;

  return {
    samples: rawSamples,
    oppShieldEvents,
    userShieldEvents,
    oppThrowMoves,
    oppSwapEvents,
    oppCatchEvents,
    oppTimingEvents,
    coachEvents,
  };
}

// =============================================================================
// 5. L2-Regularized Logistic Regression w/ Domain-Prior Shrinkage & 5-Fold CV
// =============================================================================

function sigmoid(z) {
  if (z > 20) return 0.99999999;
  if (z < -20) return 0.00000001;
  return 1 / (1 + Math.exp(-z));
}

function fitLogisticWithPrior(samples, priorWeights, priorBias, l2Reg, minBounds, maxBounds, steps = 450, lr = 0.28, biasBounds = [-1.2, 1.2]) {
  const dim = priorWeights.length;
  const w = [...priorWeights];
  let b = clamp(priorBias, biasBounds[0], biasBounds[1]);
  let totalW = 0;
  for (const s of samples) totalW += s.weight;
  if (totalW <= 0) return { weights: w, bias: b };

  // Adam-style adaptive gradient descent on weighted logistic loss + Bayesian L2 prior shrinkage
  const mw = new Array(dim).fill(0);
  const vw = new Array(dim).fill(0);
  let mb = 0;
  let vb = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  for (let step = 1; step <= steps; step++) {
    const gradW = new Array(dim).fill(0);
    let gradB = 0;
    for (const s of samples) {
      let z = b;
      for (let j = 0; j < dim; j++) z += w[j] * s.vec[j];
      const p = sigmoid(z);
      const err = (p - s.label) * s.weight;
      gradB += err;
      for (let j = 0; j < dim; j++) gradW[j] += err * s.vec[j];
    }
    if (biasBounds[1] > biasBounds[0]) {
      gradB = gradB / totalW + l2Reg * (b - priorBias);
      mb = beta1 * mb + (1 - beta1) * gradB;
      vb = beta2 * vb + (1 - beta2) * gradB * gradB;
      const mbHat = mb / (1 - Math.pow(beta1, step));
      const vbHat = vb / (1 - Math.pow(beta2, step));
      b = clamp(b - (lr * 0.25 * mbHat) / (Math.sqrt(vbHat) + eps), biasBounds[0], biasBounds[1]);
    } else {
      b = biasBounds[0];
    }

    for (let j = 0; j < dim; j++) {
      const g = gradW[j] / totalW + l2Reg * (w[j] - priorWeights[j]);
      mw[j] = beta1 * mw[j] + (1 - beta1) * g;
      vw[j] = beta2 * vw[j] + (1 - beta2) * g * g;
      const mHat = mw[j] / (1 - Math.pow(beta1, step));
      const vHat = vw[j] / (1 - Math.pow(beta2, step));
      w[j] -= (lr * 0.25 * mHat) / (Math.sqrt(vHat) + eps);
      if (minBounds && maxBounds) {
        w[j] = clamp(w[j], minBounds[j], maxBounds[j]);
      }
    }
  }
  return { weights: w, bias: b };
}

function predictWinProb(vec, weights, bias, calScale = 1.0, calBias = 0.0) {
  let z = bias;
  for (let j = 0; j < vec.length; j++) z += weights[j] * vec[j];
  const zCal = z * calScale + calBias;
  return clamp(sigmoid(zCal), 0.02, 0.98);
}

function computeMetrics(preds) {
  // preds: [{ p, label, weight }]
  let wSum = 0;
  let brier = 0;
  let logLoss = 0;
  let accW = 0;
  const bins = Array.from({ length: 10 }, () => ({ w: 0, pSum: 0, ySum: 0 }));

  for (const row of preds) {
    const wt = row.weight ?? 1;
    const p = clamp(row.p, 0.001, 0.999);
    wSum += wt;
    brier += wt * (p - row.label) * (p - row.label);
    logLoss += wt * -(row.label * Math.log(p) + (1 - row.label) * Math.log(1 - p));
    if ((p >= 0.5 ? 1 : 0) === row.label) accW += wt;
    const bi = clamp(Math.floor(p * 10), 0, 9);
    bins[bi].w += wt;
    bins[bi].pSum += wt * p;
    bins[bi].ySum += wt * row.label;
  }

  let ece = 0;
  for (const bin of bins) {
    if (bin.w > 0) {
      ece += (bin.w / Math.max(1e-9, wSum)) * Math.abs(bin.pSum / bin.w - bin.ySum / bin.w);
    }
  }
  return {
    brierScore: Number((brier / Math.max(1e-9, wSum)).toFixed(4)),
    logLoss: Number((logLoss / Math.max(1e-9, wSum)).toFixed(4)),
    ece: Number(ece.toFixed(4)),
    accuracyPct: Number(((accW / Math.max(1e-9, wSum)) * 100).toFixed(1)),
  };
}

function runGrouped5FoldCV(samples, l2Reg = 0.025) {
  const battleIds = Array.from(new Set(samples.map((s) => s.battleId)));
  const foldMap = new Map();
  // Deterministic stratified-by-index fold assignment so results are 100% reproducible
  battleIds.forEach((id, i) => foldMap.set(id, i % 5));

  const legacyPreds = [];
  const trainedPreds = [];

  for (let fold = 0; fold < 5; fold++) {
    const trainSet = samples.filter((s) => foldMap.get(s.battleId) !== fold);
    const valSet = samples.filter((s) => foldMap.get(s.battleId) === fold);
    if (valSet.length === 0 || trainSet.length === 0) continue;

    const fitted = fitLogisticWithPrior(trainSet, PRIOR_WEIGHTS, 0.0, l2Reg, MIN_BOUNDS, MAX_BOUNDS, 450, 0.28, [0.0, 0.0]);
    for (const s of valSet) {
      legacyPreds.push({ p: s.legacyP, label: s.label, weight: s.weight });
      trainedPreds.push({
        p: predictWinProb(s.vec, fitted.weights, fitted.bias),
        label: s.label,
        weight: s.weight,
        battleId: s.battleId,
        tSec: s.tSec,
        league: s.league,
      });
    }
  }

  return {
    legacyCv: computeMetrics(legacyPreds),
    trainedCv: computeMetrics(trainedPreds),
    trainedValPreds: trainedPreds,
  };
}

// =============================================================================
// 6. Opponent Shield Policy, User Shield Habits, Backline Co-Occurrence & Coach Audit
// =============================================================================

const SHIELD_PRIOR = [1.0, 0.3, -1.6, 0.35, -0.55, 0.15]; // [dmgFracOfHp, rawDmgFrac, isLethal, has2Shields, isBaitMove, oppEnergyReady]
const SHIELD_PRIOR_BIAS = -0.75;

function fitShieldPolicy(events) {
  if (events.length < 15) {
    return {
      sampleCount: events.length,
      shieldRatePct: events.length ? Number(((events.reduce((a, e) => a + e.shielded, 0) / events.length) * 100).toFixed(1)) : 38.0,
      bias: SHIELD_PRIOR_BIAS,
      weights: {
        dmgFracOfHp: SHIELD_PRIOR[0],
        rawDmgFrac: SHIELD_PRIOR[1],
        isLethal: SHIELD_PRIOR[2],
        has2Shields: SHIELD_PRIOR[3],
        isBaitMove: SHIELD_PRIOR[4],
        oppEnergyReady: SHIELD_PRIOR[5],
      },
    };
  }
  const samples = events.map((e) => ({
    label: e.shielded,
    weight: 1.0,
    vec: [e.dmgFracOfHp, e.rawDmgFrac, e.isLethal, e.has2Shields, e.isBaitMove, e.oppEnergyReady],
  }));
  // Note: for shield prediction, positive isLethal increases shield prob
  const priorW = [1.0, 0.4, 1.3, 0.4, -0.6, 0.2];
  const fit = fitLogisticWithPrior(
    samples,
    priorW,
    -0.95,
    0.04,
    [0.0, -0.5, 0.2, -0.2, -2.0, -0.8],
    [3.0, 2.5, 3.5, 2.0, 0.5, 1.5],
    350,
    0.25,
    [-3.5, 2.5]
  );
  const shieldRatePct = Number(((events.reduce((a, e) => a + e.shielded, 0) / events.length) * 100).toFixed(1));
  return {
    sampleCount: events.length,
    shieldRatePct,
    bias: Number(fit.bias.toFixed(4)),
    weights: {
      dmgFracOfHp: Number(fit.weights[0].toFixed(4)),
      rawDmgFrac: Number(fit.weights[1].toFixed(4)),
      isLethal: Number(fit.weights[2].toFixed(4)),
      has2Shields: Number(fit.weights[3].toFixed(4)),
      isBaitMove: Number(fit.weights[4].toFixed(4)),
      oppEnergyReady: Number(fit.weights[5].toFixed(4)),
    },
  };
}

function buildUserShieldHabitAudit(userShieldEvents) {
  const buckets = [
    { key: "LETHAL", label: "Lethal Move (>=95% of rem HP)", test: (e) => e.dmgFracOfHp >= 0.95 },
    { key: "HEAVY", label: "Heavy Hit (55-94% of rem HP)", test: (e) => e.dmgFracOfHp >= 0.55 && e.dmgFracOfHp < 0.95 },
    { key: "MODERATE", label: "Moderate Hit (30-54% of rem HP)", test: (e) => e.dmgFracOfHp >= 0.30 && e.dmgFracOfHp < 0.55 },
    { key: "LIGHT", label: "Light/Bait (<30% of rem HP)", test: (e) => e.dmgFracOfHp < 0.30 },
  ];
  return buckets.map((b) => {
    const sub = userShieldEvents.filter(b.test);
    const sh = sub.filter((e) => e.shielded === 1);
    const tk = sub.filter((e) => e.shielded === 0);
    const shWinPct = sh.length ? Number(((sh.reduce((a, e) => a + e.winLabel, 0) / sh.length) * 100).toFixed(1)) : null;
    const tkWinPct = tk.length ? Number(((tk.reduce((a, e) => a + e.winLabel, 0) / tk.length) * 100).toFixed(1)) : null;
    return {
      bucket: b.key,
      label: b.label,
      total: sub.length,
      shieldedCount: sh.length,
      tankedCount: tk.length,
      shieldRatePct: sub.length ? Number(((sh.length / sub.length) * 100).toFixed(1)) : 0,
      winRateWhenShieldedPct: shWinPct,
      winRateWhenTankedPct: tkWinPct,
    };
  });
}

function buildBacklineCoOccurrence(battles) {
  // Combine all deduplicated battles (batch + global_meta) by normalized league
  const byLeague = new Map();
  for (const b of battles) {
    if (b.oNames.length < 2) continue;
    const lg = b.league;
    if (!byLeague.has(lg)) byLeague.set(lg, { leadToBack: new Map(), pairToThird: new Map(), speciesCounts: new Map(), total: 0 });
    const store = byLeague.get(lg);
    store.total++;
    const lead = b.oNames[0].trim();
    const back = b.oNames.slice(1, 3).map((s) => s.trim()).filter(Boolean);
    for (const sp of [lead, ...back]) {
      const k = sp.toLowerCase();
      store.speciesCounts.set(k, { name: sp, count: (store.speciesCounts.get(k)?.count || 0) + 1 });
    }
    const leadKey = lead.toLowerCase();
    if (!store.leadToBack.has(leadKey)) store.leadToBack.set(leadKey, new Map());
    const lm = store.leadToBack.get(leadKey);
    for (const mate of back) {
      if (cleanSpeciesKey(mate) === cleanSpeciesKey(lead)) continue;
      const mk = mate.toLowerCase();
      lm.set(mk, { sp: mate, n: (lm.get(mk)?.n || 0) + 1 });
    }
    if (back.length >= 2) {
      const swap = back[0];
      const third = back[1];
      if (cleanSpeciesKey(third) !== cleanSpeciesKey(lead) && cleanSpeciesKey(third) !== cleanSpeciesKey(swap)) {
        const pairKey = `${leadKey}|${swap.toLowerCase()}`;
        if (!store.pairToThird.has(pairKey)) store.pairToThird.set(pairKey, new Map());
        const pm = store.pairToThird.get(pairKey);
        const tk = third.toLowerCase();
        pm.set(tk, { sp: third, n: (pm.get(tk)?.n || 0) + 1 });
      }
    }
  }

  const out = {};
  for (const [lg, store] of byLeague.entries()) {
    const byLead = {};
    // Sort leads by total appearance count to keep compact OTA size (< 10 KB)
    const sortedLeads = Array.from(store.leadToBack.entries())
      .map(([lk, m]) => ({ lk, sum: Array.from(m.values()).reduce((a, x) => a + x.n, 0), m }))
      .filter((x) => x.sum >= 2)
      .sort((a, b) => b.sum - a.sum)
      .slice(0, 32);

    for (const { lk, sum, m } of sortedLeads) {
      const topMates = Array.from(m.values())
        .filter((x) => x.n >= 2 || sum <= 3)
        .sort((a, b) => b.n - a.n)
        .slice(0, 5)
        .map((x) => ({
          sp: x.sp,
          w: Number(((x.n + 0.5) / (sum + 2.5)).toFixed(3)),
          n: x.n,
        }));
      if (topMates.length > 0) byLead[lk] = topMates;
    }

    const byPair = {};
    const sortedPairs = Array.from(store.pairToThird.entries())
      .map(([pk, m]) => ({ pk, sum: Array.from(m.values()).reduce((a, x) => a + x.n, 0), m }))
      .filter((x) => x.sum >= 2)
      .sort((a, b) => b.sum - a.sum)
      .slice(0, 24);
    for (const { pk, sum, m } of sortedPairs) {
      const top3rd = Array.from(m.values())
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
        .map((x) => ({
          sp: x.sp,
          w: Number(((x.n + 0.4) / (sum + 1.8)).toFixed(3)),
          n: x.n,
        }));
      if (top3rd.length > 0) byPair[pk] = top3rd;
    }

    if (Object.keys(byLead).length > 0 || Object.keys(byPair).length > 0) {
      out[lg] = { byLead, byPair, battles: store.total };
    }
  }
  return out;
}

function buildCoachAdherenceAudit(coachEvents) {
  const byBucket = new Map();
  let followedTotal = 0;
  let followedWins = 0;
  let overrideTotal = 0;
  let overrideWins = 0;

  for (const ce of coachEvents) {
    if (ce.followed) {
      followedTotal++;
      followedWins += ce.winLabel;
    } else {
      overrideTotal++;
      overrideWins += ce.winLabel;
    }
    const key = `${ce.archetype}|${ce.phase}`;
    if (!byBucket.has(key)) {
      byBucket.set(key, {
        archetype: ce.archetype,
        phase: ce.phase,
        followedN: 0,
        followedWins: 0,
        overrideN: 0,
        overrideWins: 0,
        sampleActions: new Map(),
      });
    }
    const b = byBucket.get(key);
    if (ce.followed) {
      b.followedN++;
      b.followedWins += ce.winLabel;
    } else {
      b.overrideN++;
      b.overrideWins += ce.winLabel;
    }
    const actNorm = ce.action.replace(/->\s*\S+/, "-> TARGET").slice(0, 42);
    b.sampleActions.set(actNorm, (b.sampleActions.get(actNorm) || 0) + 1);
  }

  const buckets = Array.from(byBucket.values())
    .map((b) => {
      const followWinPct = b.followedN ? Number(((b.followedWins / b.followedN) * 100).toFixed(1)) : null;
      const overrideWinPct = b.overrideN ? Number(((b.overrideWins / b.overrideN) * 100).toFixed(1)) : null;
      const deltaFollowMinusOverride =
        followWinPct !== null && overrideWinPct !== null ? Number((followWinPct - overrideWinPct).toFixed(1)) : null;
      return {
        archetype: b.archetype,
        phase: b.phase,
        total: b.followedN + b.overrideN,
        followedN: b.followedN,
        overrideN: b.overrideN,
        followWinPct,
        overrideWinPct,
        deltaFollowMinusOverride,
      };
    })
    .sort((a, b) => b.total - a.total);

  const blindSpots = buckets.filter(
    (b) => b.followedN >= 4 && b.overrideN >= 4 && b.deltaFollowMinusOverride !== null && b.deltaFollowMinusOverride <= -6.0
  );

  // Derive bounded conservative tacticalCoach parameter adjustments
  const defaultTactical = {
    abbLeadStayMinBr: 560,
    abbBaitMinBr: 465,
    abcLeadStayMinBr: 550,
    abcSoftLoseMinBr: 475,
    shieldLethalMarginPct: 5,
    counterSwapGainThreshold: 45,
  };
  const abbLead = buckets.find((b) => b.archetype === "ABB" && b.phase === "LEAD");
  if (abbLead && abbLead.deltaFollowMinusOverride !== null && abbLead.deltaFollowMinusOverride < -5 && abbLead.followedN >= 5) {
    defaultTactical.abbBaitMinBr = 480; // widen bait pivot slightly if ABB lead stay underperforms
  }
  const abcLead = buckets.find((b) => b.archetype === "ABC" && b.phase === "LEAD");
  if (abcLead && abcLead.deltaFollowMinusOverride !== null && abcLead.deltaFollowMinusOverride < -5 && abcLead.followedN >= 5) {
    defaultTactical.abcSoftLoseMinBr = 485;
  }

  return {
    overall: {
      totalRecommendations: followedTotal + overrideTotal,
      followedN: followedTotal,
      followedWinPct: followedTotal ? Number(((followedWins / followedTotal) * 100).toFixed(1)) : 0,
      overrideN: overrideTotal,
      overrideWinPct: overrideTotal ? Number(((overrideWins / overrideTotal) * 100).toFixed(1)) : 0,
    },
    buckets: buckets.slice(0, 14),
    blindSpots: blindSpots.slice(0, 5),
    recommendedTacticalCoach: defaultTactical,
  };
}

// =============================================================================
// 7. Main Pipeline
// =============================================================================

async function main() {
  if (SYNC_META) {
    console.error("[TRAINER] Syncing global D1 meta logs via query-global-meta.mjs --dump...");
    spawnSync(process.execPath, [path.resolve(ROOT_DIR, "scripts", "query-global-meta.mjs"), "--dump"], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const battles = loadAllBattles();
  const battlesWithTimeline = battles.filter((b) => b.timelineEvents.length > 0);

  const allSamples = [];
  const oppShieldEvents = [];
  const userShieldEvents = [];
  const oppThrowMoves = [];
  const oppSwapEvents = [];
  const oppCatchEvents = [];
  const oppTimingEvents = [];
  const coachEvents = [];

  for (const b of battlesWithTimeline) {
    const ext = replayAndExtractBattleData(b);
    if (!ext) continue;
    allSamples.push(...ext.samples);
    oppShieldEvents.push(...ext.oppShieldEvents);
    userShieldEvents.push(...ext.userShieldEvents);
    oppThrowMoves.push(...ext.oppThrowMoves);
    oppSwapEvents.push(...ext.oppSwapEvents);
    oppCatchEvents.push(...ext.oppCatchEvents);
    oppTimingEvents.push(...ext.oppTimingEvents);
    coachEvents.push(...ext.coachEvents);
  }

  if (allSamples.length < 20) {
    console.error(`[TRAINER] Not enough mid-battle samples (${allSamples.length}) to train.`);
    process.exit(1);
  }

  // 1. Grouped 5-Fold Cross-Validation
  const cv = runGrouped5FoldCV(allSamples, 0.025);

  // 2. Final full-dataset fit w/ domain-prior shrinkage, monotonicity bounds & zero-sum symmetry (bias = 0.0)
  const fullFit = fitLogisticWithPrior(allSamples, PRIOR_WEIGHTS, 0.0, 0.025, MIN_BOUNDS, MAX_BOUNDS, 450, 0.28, [0.0, 0.0]);
  const winProbWeights = { bias: 0.0 };
  FEATURE_NAMES.forEach((nm, idx) => {
    winProbWeights[nm] = Number(fullFit.weights[idx].toFixed(4));
  });

  // 3. Per-league calibration (zero-sum temperature scale only; bias locked at 0.0 for leagues with >= 25 battles)
  const leagueBattlesMap = new Map();
  for (const s of allSamples) {
    if (!leagueBattlesMap.has(s.league)) leagueBattlesMap.set(s.league, new Set());
    leagueBattlesMap.get(s.league).add(s.battleId);
  }
  const leagueCalibration = {};
  for (const [lg, bSet] of leagueBattlesMap.entries()) {
    if (bSet.size < 25) {
      leagueCalibration[lg] = { scale: 1.0, bias: 0.0, battles: bSet.size };
      continue;
    }
    const lgSamples = allSamples.filter((s) => s.league === lg);
    const baseLogits = lgSamples.map((s) => {
      let z = 0.0;
      for (let j = 0; j < s.vec.length; j++) z += fullFit.weights[j] * s.vec[j];
      return { label: s.label, weight: s.weight, vec: [z] };
    });
    const calFit = fitLogisticWithPrior(baseLogits, [1.0], 0.0, 0.12, [0.75], [1.30], 250, 0.18, [0.0, 0.0]);
    leagueCalibration[lg] = {
      scale: Number(calFit.weights[0].toFixed(3)),
      bias: 0.0,
      battles: bSet.size,
    };
  }

  // 4. Opponent & User Strategy Policies
  const oppShieldPolicy = fitShieldPolicy(oppShieldEvents);
  const userShieldPolicy = fitShieldPolicy(userShieldEvents);
  const userShieldHabits = buildUserShieldHabitAudit(userShieldEvents);

  const baitWithSh = oppThrowMoves.filter((x) => x.uShBefore > 0);
  const baitNoSh = oppThrowMoves.filter((x) => x.uShBefore === 0);
  const baitRateWithShields = baitWithSh.length
    ? Number((baitWithSh.filter((x) => x.isCheaper).length / baitWithSh.length).toFixed(3))
    : 0.56;
  const nukeRateNoShields = baitNoSh.length
    ? Number((baitNoSh.filter((x) => !x.isCheaper).length / baitNoSh.length).toFixed(3))
    : 0.68;
  const counterSwaps = oppSwapEvents.filter((s) => s.phase === "COUNTER_SWAP" && s.newUserBr < s.oldUserBr);
  const catchesCount = oppCatchEvents.filter((e) => e.caught === 1).length;
  const oppCatchAttemptRate = Number(clamp((catchesCount + 3.0) / (oppCatchEvents.length + 14.0), 0.08, 0.55).toFixed(3));
  const cleanTimingCount = oppTimingEvents.filter((e) => e.clean === 1).length;
  const oppOptimalTimingRate = Number(clamp((cleanTimingCount + 6.0) / (oppTimingEvents.length + 10.0), 0.25, 0.92).toFixed(3));
  const oppStrategyProfile = {
    baitRateWithShields: clamp(baitRateWithShields, 0.25, 0.85),
    nukeRateNoShields: clamp(nukeRateNoShields, 0.35, 0.92),
    counterSwapBrDropMedian: counterSwaps.length
      ? Math.round(counterSwaps.map((s) => s.oldUserBr - s.newUserBr).sort((a, b) => a - b)[Math.floor(counterSwaps.length / 2)])
      : 95,
    minimaxRationalityAlpha: 0.65,
    oppCatchAttemptRate,
    oppOptimalTimingRate,
  };

  // 5. Empirical Backline Co-Occurrence & Coach Adherence Audit
  const backlineCoOccurrence = buildBacklineCoOccurrence(battles);
  const coachAdherence = buildCoachAdherenceAudit(coachEvents);

  // 6. Worst-Calibrated Battles (Top 10 for Preparser Fault/Strategy Review)
  const battleResiduals = new Map();
  for (const p of cv.trainedValPreds) {
    const cur = battleResiduals.get(p.battleId) || { battleId: p.battleId, league: p.league, label: p.label, sumSq: 0, n: 0, maxErr: 0, maxErrT: 0 };
    const err = Math.abs(p.p - p.label);
    cur.sumSq += err * err;
    cur.n++;
    if (err > cur.maxErr) {
      cur.maxErr = err;
      cur.maxErrT = p.tSec;
    }
    battleResiduals.set(p.battleId, cur);
  }
  const worstCalibratedBattles = Array.from(battleResiduals.values())
    .map((r) => ({
      battleId: r.battleId,
      league: r.league,
      actualResult: r.label === 1 ? "WIN" : "LOSS",
      meanBrier: Number((r.sumSq / Math.max(1, r.n)).toFixed(4)),
      peakSurprisePct: Math.round(r.maxErr * 100),
      peakSurpriseTSec: Number(r.maxErrT.toFixed(1)),
    }))
    .sort((a, b) => b.meanBrier - a.meanBrier)
    .slice(0, 10);

  // 7. Promotion Guardrail
  const brierDelta = Number((cv.legacyCv.brierScore - cv.trainedCv.brierScore).toFixed(4));
  const eceDelta = Number((cv.legacyCv.ece - cv.trainedCv.ece).toFixed(4));
  const promotionEligible =
    battlesWithTimeline.length >= 30 &&
    (brierDelta >= 0.002 || (eceDelta >= 0.01 && brierDelta >= 0));

  const nowIso = new Date().toISOString();
  const modelId = `coach_v1_${nowIso.slice(0, 10).replace(/-/g, "")}_${battlesWithTimeline.length}b`;

  const coachModelPack = {
    modelSchemaVersion: 1,
    modelId,
    trainedAt: nowIso,
    battlesUsed: battlesWithTimeline.length,
    backlineBattlesUsed: battles.length,
    samplesUsed: allSamples.length,
    promotion: {
      eligible: promotionEligible,
      brierImprovement: brierDelta,
      eceImprovement: eceDelta,
      reason: promotionEligible
        ? `CV Brier improved by ${brierDelta >= 0 ? "+" : ""}${brierDelta} (${cv.legacyCv.brierScore} -> ${cv.trainedCv.brierScore})`
        : `Guardrail held (battles=${battlesWithTimeline.length}, brierDelta=${brierDelta})`,
    },
    cvMetrics: {
      legacy: cv.legacyCv,
      trained: cv.trainedCv,
    },
    winProbWeights,
    leagueCalibration,
    oppShieldPolicy,
    oppStrategyProfile,
    tacticalCoach: coachAdherence.recommendedTacticalCoach,
    backlineCoOccurrence,
  };

  const digest = {
    generatedAt: nowIso,
    modelId,
    dataset: {
      totalDeduplicatedBattles: battles.length,
      timelineBattlesTrained: battlesWithTimeline.length,
      midBattleSamples: allSamples.length,
      oppShieldDecisions: oppShieldEvents.length,
      userShieldDecisions: userShieldEvents.length,
      coachRecommendationsEvaluated: coachEvents.length,
    },
    cvBenchmark: {
      legacy: cv.legacyCv,
      trained: cv.trainedCv,
      brierImprovement: brierDelta,
      logLossImprovement: Number((cv.legacyCv.logLoss - cv.trainedCv.logLoss).toFixed(4)),
      eceImprovement: eceDelta,
      promotionEligible,
    },
    winProbWeights,
    oppShieldPolicy,
    userShieldPolicy,
    userShieldHabits,
    oppStrategyProfile,
    coachAdherence,
    worstCalibratedBattles,
  };

  fs.writeFileSync(OUT_MODEL_FILE, JSON.stringify(coachModelPack, null, 2), "utf8");
  fs.writeFileSync(OUT_DIGEST_FILE, JSON.stringify(digest, null, 2), "utf8");

  const modelBytes = Buffer.byteLength(JSON.stringify(coachModelPack), "utf8");
  const md = [
    `# SilphScope PvP — Offline What-If & AI Coach Training Briefing`,
    ``,
    `- **Trained At**: \`${nowIso}\` (\`modelId\`: \`${modelId}\`, OTA Pack Size: \`${(modelBytes / 1024).toFixed(1)} KB\`)`,
    `- **Dataset**: \`${battlesWithTimeline.length}\` timeline battles (\`${allSamples.length}\` mid-battle states) + \`${battles.length}\` total deduplicated compositions`,
    `- **Promotion Gate**: ${promotionEligible ? "✅ **ELIGIBLE FOR OTA PROMOTION**" : "⏸️ **HELD AT BUNDLED BASELINE**"} — ${coachModelPack.promotion.reason}`,
    ``,
    `## 1. 5-Fold Cross-Validation Benchmark (Grouped Strictly by Battle ID)`,
    ``,
    `| Engine | CV Brier Score ↓ | CV Log-Loss ↓ | Calibration ECE ↓ | Accuracy @ 50% ↑ |`,
    `| :--- | :---: | :---: | :---: | :---: |`,
    `| Legacy Static Heuristic | \`${cv.legacyCv.brierScore}\` | \`${cv.legacyCv.logLoss}\` | \`${cv.legacyCv.ece}\` | \`${cv.legacyCv.accuracyPct}%\` |`,
    `| **Trained 14-Feature Model** | **\`${cv.trainedCv.brierScore}\`** (\`${brierDelta >= 0 ? "-" : "+"}${Math.abs(brierDelta).toFixed(4)}\`) | **\`${cv.trainedCv.logLoss}\`** | **\`${cv.trainedCv.ece}\`** | **\`${cv.trainedCv.accuracyPct}%\`** |`,
    ``,
    `## 2. Empirical Opponent & User Strategy Signals`,
    ``,
    `- **Opponent Shielding (${oppShieldPolicy.sampleCount} events)**: \`${oppShieldPolicy.shieldRatePct}%\` shield rate • Bait-with-shields rate \`${Math.round(oppStrategyProfile.baitRateWithShields * 100)}%\` • Nuke-with-0S rate \`${Math.round(oppStrategyProfile.nukeRateNoShields * 100)}%\` • Median counter-swap BR drop \`${oppStrategyProfile.counterSwapBrDropMedian}\` • Catch attempt \`${Math.round(oppCatchAttemptRate * 100)}%\` • Optimal timing \`${Math.round(oppOptimalTimingRate * 100)}%\``,
    `- **User Shielding Habits (${userShieldPolicy.sampleCount} events, \`${userShieldPolicy.shieldRatePct}%\` overall)**:`,
    ...userShieldHabits.map(
      (h) =>
        `  - **${h.label}** (\`n=${h.total}\`): Shield rate \`${h.shieldRatePct}%\` • Win% Shielded: \`${h.winRateWhenShieldedPct ?? "N/A"}%\` vs Tanked: \`${h.winRateWhenTankedPct ?? "N/A"}%\``
    ),
    ``,
    `## 3. Live AI Coach Adherence Audit (\`${coachAdherence.overall.totalRecommendations}\` Decisions)`,
    ``,
    `- **Followed AI Call**: \`${coachAdherence.overall.followedN}\` (\`${coachAdherence.overall.followedWinPct}%\` battle win rate) vs **Overridden**: \`${coachAdherence.overall.overrideN}\` (\`${coachAdherence.overall.overrideWinPct}%\` battle win rate)`,
    ...(coachAdherence.blindSpots.length > 0
      ? coachAdherence.blindSpots.map(
          (bs) =>
            `- ⚠️ **Blind Spot (${bs.archetype} / ${bs.phase})**: Following won \`${bs.followWinPct}%\` (\`n=${bs.followedN}\`) vs Overriding won \`${bs.overrideWinPct}%\` (\`n=${bs.overrideN}\`)`
        )
      : [`- ✅ No statistically significant coach blind spots (\`>= 4\` followed & overridden samples) detected.`]),
    ``,
    `## 4. Top High-Surprise / Upset Battles (Preparsed for Review)`,
    ``,
    ...worstCalibratedBattles.slice(0, 6).map(
      (wb) => `- \`${wb.battleId}\` (${wb.league}, **${wb.actualResult}**): Mean Brier \`${wb.meanBrier}\`, Peak Surprise \`${wb.peakSurprisePct}%\` @ \`T+${wb.peakSurpriseTSec}s\``
    ),
    ``,
  ].join("\n");
  fs.writeFileSync(OUT_BRIEFING_FILE, md, "utf8");

  if (WRITE_DEFAULTS) {
    if (!fs.existsSync(TS_DEFAULTS_FILE)) {
      console.error("[TRAINER] coachModelDefaults.ts does not exist yet; skipping --write-defaults.");
    } else {
      const tsSrc = fs.readFileSync(TS_DEFAULTS_FILE, "utf8");
      const updated = tsSrc.replace(
        /(\/\* TRAINER_MODEL_START \*\/)[\s\S]*?(\/\* TRAINER_MODEL_END \*\/)/,
        `$1\nexport const BUNDLED_COACH_MODEL_DEFAULTS: CoachModelPack = ${JSON.stringify(coachModelPack, null, 2)};\n$2`
      );
      fs.writeFileSync(TS_DEFAULTS_FILE, updated, "utf8");
      console.error(`[TRAINER] Updated bundled defaults in ${TS_DEFAULTS_FILE}`);
    }
  }

  if (PUBLISH) {
    if (!promotionEligible && !FORCE_PUBLISH) {
      console.error("[TRAINER] Skipping OTA publish: promotion guardrail not met.");
    } else if (!ADMIN_API_KEY) {
      console.error("[TRAINER] Skipping OTA publish: ADMIN_API_KEY not found in env or .env.admin.");
    } else {
      try {
        const res = await fetch(`${DEFAULT_WORKER_URL}/v1/admin/coach-model`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ADMIN_API_KEY}`,
            "Content-Type": "application/json",
            "User-Agent": "SilphScopePvP-CoachTrainer/1.0",
          },
          body: JSON.stringify(coachModelPack),
        });
        const bodyTxt = await res.text();
        if (res.ok) {
          console.error(`[TRAINER] Published OTA coach model ${modelId} (${(modelBytes / 1024).toFixed(1)} KB) to Cloudflare KV.`);
        } else {
          console.error(`[TRAINER] OTA publish failed (${res.status}): ${bodyTxt.slice(0, 200)}`);
        }
      } catch (err) {
        console.error(`[TRAINER] OTA publish network error: ${err?.message || err}`);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        modelId,
        modelBytes,
        battlesUsed: coachModelPack.battlesUsed,
        backlineBattlesUsed: coachModelPack.backlineBattlesUsed,
        samplesUsed: coachModelPack.samplesUsed,
        promotion: coachModelPack.promotion,
        cvMetrics: coachModelPack.cvMetrics,
        winProbWeights,
        leagueCalibration,
        oppShieldPolicy,
        oppStrategyProfile,
        tacticalCoach: coachModelPack.tacticalCoach,
        coachAdherenceSummary: coachAdherence.overall,
        coachBlindSpots: coachAdherence.blindSpots,
        userShieldHabits,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("[TRAINER ERROR]", err);
  process.exit(1);
});
