/**
 * microMetaCompleterEngine.ts — v10.20 Micro-Meta Shift Radar, Season Transition Triage,
 * Nemesis Adapter, Pre-Lock Slot Vulnerability Advisor & 2-Stage Top-10 Core Completer (TS)
 *
 * Parity mirror of `app/src/main/java/com/gbl/overlay/MicroMetaCompleterEngine.kt`.
 *
 * Invariants:
 * - Zero cross-season span: all Radar (24h/72h/14d) & Nemesis (7d/14d) windows strictly clamp
 *   to [seasonStartMs, min(nowMs, seasonEndMs)], including 1:00 PM PT rollover-day slices.
 * - Empirical Bayes shrinkage: K_pers = 10|15, K_gbl = 25|40, K_crowd = 40|60, K_nem = 3.
 * - Pass 2 uses full Anti-Meta Parity (`evaluateTrioDeepFogOfWar`: 8 leads x 3 cores + Level 2B).
 */

import {
  type BuiltPokemonEntry,
  type TeamArchetype,
  type TeamMember,
  type TeamPreset,
  extractBaseSpeciesKey,
  getRecommendedMovesForPokemon,
  isMegaAllowedInLeague,
  isMegaOrPrimalSpecies,
  isSpeciesLegacyOrSpecialMove,
  normalizeLeagueName,
  resolveEffectiveMemberForLeague,
  resolveLeagueTempoConfig
} from "./pokemonDb";
import {
  evaluateDiscreteShieldBattleRating,
  evaluatePositionWeightedBr,
  getAvailableMovePoolForPokemon
} from "./combatSimulator";
import { findMatchingBuiltPokemon } from "./ivMatrixEngine";
import {
  type CrowdEloMetaSnapshotWeb,
  type GoBattleLogMetaSnapshotWeb,
  canonicalizeMetaPokemonName,
  computeBlendedSeasonMeta,
  getCachedCrowdEloMetaForLeague,
  getCurrentUserEloWeb,
  getLeagueTopMetaSpeciesNames,
  getStoredGoBattleLogSnapshotsWeb,
  sanitizeUserEloWeb
} from "./teamAndMetaEngine";
import {
  type EmpiricalCoreDistribution,
  type MetaTargetWeight,
  type Stage1CandidateNode,
  type Stage1ShortlistTrio,
  buildEmpiricalCoreDistribution,
  buildStage1CandidatePool,
  buildStage1NodeForMember,
  getPairRating,
  isValidAbbStructure,
  isValidAbcStructure,
  isValidDuoStructure,
  synthesizeStage1Shortlists
} from "./tempoSynthesisEngine";
import {
  DEFAULT_COACH_OPPONENT_PRIORS,
  evaluateTrioDeepFogOfWar
} from "./tempoTurnSimEngine";

export type RadarWindowHours = 24 | 72;
export type NemesisWindowDays = 7 | 14;
export type TargetMetaLensMode = "SEASON_4TIER" | "MICRO_SHIFT" | "NEMESIS";
export type RadarSignalConfidence = "HIGH_SIGNAL" | "EARLY_ROTATION" | "PRIOR_ANCHORED";
export type CarryoverTriageStatus = "READY" | "TWEAK_SLOT_OR_MOVE" | "REBALANCE_HIT";

export interface MicroMetaSeasonBounds {
  startMs: number;
  endMs: number;
}

export interface MicroMetaBattleLogInput {
  id?: string;
  timestampMs: number;
  league?: string;
  result?: string;
  leadMatchup?: string;
  opponents?: string[];
  userPokemon?: string[];
  bmfScore?: number | null;
  userElo?: number | null;
  presetId?: string;
}

export interface MicroMetaSpeciesShiftEntry {
  name: string;
  recentPct: number;
  basePct: number;
  deltaPct: number;
  leadRecentPct: number;
  leadBasePct: number;
  leadDeltaPct: number;
}

export interface MicroMetaBreakoutCoreEntry {
  oppA: string;
  oppB: string;
  recentPct: number;
  basePct: number;
  deltaPct: number;
}

export interface RankedSavedTeamRadarEntry {
  preset: TeamPreset;
  baseCoreBr: number;
  targetCoreBr: number;
  deltaCoreBr: number;
  priorSeasonCoreBr: number | null;
  minSlotTargetBr: number;
  weakestSlotIndex: number;
  weakestSlotName: string;
  triageStatus: CarryoverTriageStatus;
  hasPriorSeasonLogs: boolean;
}

export interface MicroMetaShiftRadarResult {
  league: string;
  windowHours: RadarWindowHours;
  transitionModeActive: boolean;
  isTransitionAutoDefault: boolean;
  isSeasonClampedEarly: boolean;
  seasonAgeHours: number;
  seasonAgeDays: number;
  signalConfidence: RadarSignalConfidence;
  nEffTotal: number;
  nPersonalEff: number;
  nGblEff: number;
  nCrowdEff: number;
  recentLeadShares: Map<string, number>;
  recentFieldShares: Map<string, number>;
  baseLeadShares: Map<string, number>;
  baseFieldShares: Map<string, number>;
  risingSpecies: MicroMetaSpeciesShiftEntry[];
  fallingSpecies: MicroMetaSpeciesShiftEntry[];
  breakoutCores: MicroMetaBreakoutCoreEntry[];
  rankedPresets: RankedSavedTeamRadarEntry[];
}

export interface NemesisThreatEntry {
  name: string;
  wins: number;
  losses: number;
  leadSeen: number;
  leadLosses: number;
  meanBmf: number | null;
  shrunkLossRate: number;
  severityScore: number;
}

export interface NemesisLosingCoreEntry {
  species: string[];
  wins: number;
  losses: number;
  lossRate: number;
}

export interface SeasonNemesisProfileResult {
  league: string;
  windowDays: NemesisWindowDays;
  matchedBattlesCount: number;
  topNemesisThreats: NemesisThreatEntry[];
  topNemesisLeads: NemesisThreatEntry[];
  losingCores: NemesisLosingCoreEntry[];
}

export interface TargetMetaLensResult {
  mode: TargetMetaLensMode;
  league: string;
  windowHours: RadarWindowHours;
  nemesisWindowDays: NemesisWindowDays;
  nemesisFocusPct: number;
  transitionModeActive: boolean;
  label: string;
  leadShares: Map<string, number>;
  fieldShares: Map<string, number>;
  baseLeadShares: Map<string, number>;
  baseFieldShares: Map<string, number>;
  metaTargets: MetaTargetWeight[];
  top25Cores: Array<{ oppA: string; oppB: string; weight: number }>;
  activeNemesisNames: string[];
}

export interface ZeroDustCheckSuggestion {
  kind: "REORDER" | "MOVE_TM";
  title: string;
  detail: string;
  proposedMembers: TeamMember[];
  baselineCoreBr: number;
  proposedCoreBr: number;
  deltaCoreBr: number;
}

export interface PreLockThreatDrag {
  opponent: string;
  dragBr: number;
  roleBr: number;
}

export interface PreLockSlotImpact {
  slotIndex: number;
  roleLabel: string;
  member: TeamMember;
  baseRoleBr: number;
  targetRoleBr: number;
  deltaRoleBr: number;
  impactScore: number;
  isMostImpacted: boolean;
  recommendedKeep: boolean;
  topDragThreats: PreLockThreatDrag[];
}

export interface PreLockAdviceResult {
  league: string;
  slots: PreLockSlotImpact[];
  mostImpactedSlotIndex: number;
  recommendedKeepIndices: number[];
  triageStatus: CarryoverTriageStatus;
  zeroDustQuickFix: ZeroDustCheckSuggestion | null;
}

export interface CoreCompleterOption {
  id: string;
  addedMember: TeamMember;
  addedSlotRoleIndex: number;
  orderedMembers: [TeamMember, TeamMember, TeamMember];
  archetype: TeamArchetype;
  coreBr: number;
  deltaCoreBr: number | null;
  simEv: number;
  deltaSimEv: number | null;
  simWinPct: number;
  deltaVsBestOwnedEv: number | null;
  isOwned: boolean;
  builtPokemonId?: string;
  isAltMoveset: boolean;
  isBestBuddy: boolean;
  plusMoveName: string | null;
  synergyNote: string;
  keyFlips: string[];
}

export interface CoreCompleterResult {
  league: string;
  targetMode: TargetMetaLensMode;
  ownedOnly: boolean;
  baselineCoreBr: number | null;
  baselineSimEv: number | null;
  bestOwnedSimEv: number | null;
  elapsedMs: number;
  options: CoreCompleterOption[];
}

export function computeShrinkageWeight(sampleSize: number, kFactor: number): number {
  const n = Math.max(0, Number(sampleSize) || 0);
  const k = Math.max(1e-6, Number(kFactor) || 1);
  return n > 0 ? n / (n + k) : 0;
}

export function clampWindowBounds(
  seasonBounds: MicroMetaSeasonBounds,
  windowMs: number,
  nowMs: number = Date.now()
): {
  effectiveStartMs: number;
  effectiveEndMs: number;
  seasonAgeMs: number;
  seasonAgeHours: number;
  seasonAgeDays: number;
  isSeasonClampedEarly: boolean;
} {
  const sStart = Math.max(0, Number(seasonBounds.startMs) || 0);
  const sEnd = Number(seasonBounds.endMs) > sStart ? Number(seasonBounds.endMs) : Number.MAX_SAFE_INTEGER;
  const effectiveEndMs = Math.max(sStart, Math.min(nowMs, sEnd));
  const effectiveStartMs = Math.max(sStart, effectiveEndMs - Math.max(1, windowMs));
  const seasonAgeMs = Math.max(0, effectiveEndMs - sStart);
  const seasonAgeHours = seasonAgeMs / 3_600_000;
  const seasonAgeDays = seasonAgeMs / 86_400_000;
  return {
    effectiveStartMs,
    effectiveEndMs,
    seasonAgeMs,
    seasonAgeHours,
    seasonAgeDays,
    isSeasonClampedEarly: seasonAgeDays < 14
  };
}

function buildPvPokePriorDistributions(normLeague: string): {
  lead: Map<string, number>;
  field: Map<string, number>;
  cores: Map<string, number>;
} {
  const species = getLeagueTopMetaSpeciesNames(normLeague, 100);
  const lead = new Map<string, number>();
  const field = new Map<string, number>();
  let sum = 0;
  species.forEach((raw, idx) => {
    const canon = canonicalizeMetaPokemonName(raw, normLeague) || raw;
    const w = Math.exp(-0.05 * idx);
    lead.set(canon, (lead.get(canon) || 0) + w);
    field.set(canon, (field.get(canon) || 0) + w);
    sum += w;
  });
  if (sum > 0) {
    for (const [k, v] of lead.entries()) lead.set(k, v / sum);
    for (const [k, v] of field.entries()) field.set(k, v / sum);
  }
  const top30 = Array.from(field.entries()).slice(0, 30);
  const cores = new Map<string, number>();
  let cSum = 0;
  for (let i = 0; i < top30.length; i++) {
    for (let j = i + 1; j < top30.length; j++) {
      const a = top30[i][0];
      const b = top30[j][0];
      const key = a <= b ? `${a}||${b}` : `${b}||${a}`;
      const w = top30[i][1] * top30[j][1];
      cores.set(key, w);
      cSum += w;
    }
  }
  if (cSum > 0) {
    for (const [k, v] of cores.entries()) cores.set(k, v / cSum);
  }
  return { lead, field, cores };
}

function normalizeDistMap(m: Map<string, number>): Map<string, number> {
  let sum = 0;
  for (const v of m.values()) {
    if (v > 0) sum += v;
  }
  const out = new Map<string, number>();
  if (sum <= 0) return out;
  for (const [k, v] of m.entries()) {
    if (v > 0) out.set(k, v / sum);
  }
  return out;
}

function collectSeasonClampedPersonalStream(
  normLeague: string,
  logs: MicroMetaBattleLogInput[],
  startMs: number,
  endMs: number,
  userElo: number | null
): { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> } {
  const lead = new Map<string, number>();
  const field = new Map<string, number>();
  const cores = new Map<string, number>();
  let nEff = 0;
  const matching = (logs || [])
    .filter((b) => {
      if (!b || !Array.isArray(b.opponents) || b.opponents.length === 0) return false;
      const ts = Number(b.timestampMs) || 0;
      if (ts < startMs || ts > endMs) return false;
      return normalizeLeagueName(b.league || "GREAT LEAGUE") === normLeague;
    })
    .sort((a, b) => (Number(b.timestampMs) || 0) - (Number(a.timestampMs) || 0));

  matching.forEach((b, idx) => {
    const wRec = Math.exp(-0.05 * idx);
    const wElo =
      userElo !== null && typeof b.userElo === "number" && b.userElo > 300
        ? Math.max(0.2, Math.exp(-0.5 * Math.pow((b.userElo - userElo) / 350, 2)))
        : 1.0;
    const w = wRec * wElo;
    nEff += w;
    const opps = (b.opponents || [])
      .slice(0, 3)
      .map((o) => canonicalizeMetaPokemonName(o, normLeague))
      .filter((s) => Boolean(s) && !/^(unknown|waiting)/i.test(s));
    if (opps[0]) lead.set(opps[0], (lead.get(opps[0]) || 0) + w);
    const uniq: string[] = [];
    for (const sp of opps) {
      field.set(sp, (field.get(sp) || 0) + w);
      if (!uniq.includes(sp)) uniq.push(sp);
    }
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const key = uniq[i] <= uniq[j] ? `${uniq[i]}||${uniq[j]}` : `${uniq[j]}||${uniq[i]}`;
        cores.set(key, (cores.get(key) || 0) + w);
      }
    }
  });

  return {
    nEff,
    lead: normalizeDistMap(lead),
    field: normalizeDistMap(field),
    cores: normalizeDistMap(cores)
  };
}

function collectSeasonClampedGblSliceStream(
  normLeague: string,
  snapshotsMap: Record<string, GoBattleLogMetaSnapshotWeb>,
  seasonStartMs: number,
  startMs: number,
  endMs: number,
  userElo: number | null
): { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> } {
  const snaps = Object.values(snapshotsMap || {}).filter(
    (s) => s && !s.deleted && normalizeLeagueName(s.league) === normLeague
  );
  if (snaps.length === 0) {
    return { nEff: 0, lead: new Map(), field: new Map(), cores: new Map() };
  }
  const cleanElo = sanitizeUserEloWeb(userElo);
  let chosen: Array<{ snap: GoBattleLogMetaSnapshotWeb; w: number }> = [];
  if (cleanElo !== null) {
    const ranked = snaps.filter((s) => String(s.eloBucket).toLowerCase() !== "unranked" && s.maxElo > 0);
    const win = ranked.filter((s) => s.maxElo >= cleanElo - 150 && s.minElo <= cleanElo + 150);
    const use = win.length > 0 ? win : ranked.filter((s) => s.maxElo >= cleanElo - 300 && s.minElo <= cleanElo + 300);
    if (use.length > 0) {
      chosen = use.map((snap) => {
        const center = (snap.minElo + snap.maxElo) * 0.5;
        const gW = Math.max(0.05, Math.exp(-0.5 * Math.pow((center - cleanElo) / 100, 2)));
        return { snap, w: gW };
      });
    }
  }
  if (chosen.length === 0) {
    chosen = snaps.map((snap) => ({ snap, w: 1.0 }));
  }

  const lead = new Map<string, number>();
  const field = new Map<string, number>();
  const cores = new Map<string, number>();
  let nEff = 0;

  for (const { snap, w } of chosen) {
    const slices = (snap.dailyHistory || []).filter((sl) => {
      if (!sl || sl.sampleSize <= 0) return false;
      const slEnd = Number(sl.sliceEndMs) || 0;
      const slStart = Number(sl.sliceStartMs) || slEnd;
      if (seasonStartMs > 0 && slEnd > 0 && slEnd <= seasonStartMs) return false;
      if (slEnd > 0 && slEnd < startMs) return false;
      if (slStart > 0 && slStart > endMs) return false;
      return true;
    });
    if (slices.length > 0) {
      for (const sl of slices) {
        const sw = w * sl.sampleSize;
        nEff += sw;
        for (const [sp, sh] of Object.entries(sl.leadShares || {})) {
          const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
          if (c && sh > 0) lead.set(c, (lead.get(c) || 0) + sw * sh);
        }
        for (const [sp, sh] of Object.entries(sl.fieldShares || {})) {
          const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
          if (c && sh > 0) field.set(c, (field.get(c) || 0) + sw * sh);
        }
        for (const cp of sl.corePairs || []) {
          const a = canonicalizeMetaPokemonName(cp.a, normLeague) || cp.a;
          const b = canonicalizeMetaPokemonName(cp.b, normLeague) || cp.b;
          if (a && b && cp.share > 0) {
            const key = a <= b ? `${a}||${b}` : `${b}||${a}`;
            cores.set(key, (cores.get(key) || 0) + sw * cp.share);
          }
        }
      }
    } else if (
      (!snap.dailyHistory || snap.dailyHistory.length === 0) &&
      (Number(snap.newestBattleMs) || Number(snap.capturedAtMs) || 0) >= seasonStartMs &&
      (Number(snap.seasonStartMs) || seasonStartMs) >= seasonStartMs - 86400_000
    ) {
      // Fallback when only a current-season aggregate snapshot exists (no slices yet)
      const sw = w * Math.min(80, Number(snap.sampleSizeEstimate) || 0) * 0.4;
      if (sw > 0) {
        nEff += sw;
        for (const [sp, sh] of Object.entries(snap.leadShares || {})) {
          const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
          if (c && sh > 0) lead.set(c, (lead.get(c) || 0) + sw * sh);
        }
        for (const [sp, sh] of Object.entries(snap.fieldShares || {})) {
          const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
          if (c && sh > 0) field.set(c, (field.get(c) || 0) + sw * sh);
        }
      }
    }
  }

  return {
    nEff,
    lead: normalizeDistMap(lead),
    field: normalizeDistMap(field),
    cores: normalizeDistMap(cores)
  };
}

function collectSeasonClampedCrowdStream(
  normLeague: string,
  crowdSnapshot: CrowdEloMetaSnapshotWeb | null | undefined,
  seasonStartMs: number,
  windowKind: "24h" | "72h" | "14d"
): { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> } {
  if (!crowdSnapshot) return { nEff: 0, lead: new Map(), field: new Map(), cores: new Map() };
  const snapSeasonStart = Number(crowdSnapshot.seasonStartMs) || 0;
  if (snapSeasonStart > 0 && seasonStartMs > 0 && snapSeasonStart + 86400_000 < seasonStartMs) {
    return { nEff: 0, lead: new Map(), field: new Map(), cores: new Map() };
  }
  const winSlice =
    windowKind === "24h"
      ? crowdSnapshot.windows?.w24h
      : windowKind === "72h"
      ? crowdSnapshot.windows?.w72h
      : crowdSnapshot.windows?.w14d;
  if (!winSlice || (Number(winSlice.effectiveSampleSize) || 0) <= 0) {
    return { nEff: 0, lead: new Map(), field: new Map(), cores: new Map() };
  }
  const lead = new Map<string, number>();
  const field = new Map<string, number>();
  const cores = new Map<string, number>();
  for (const [sp, sh] of Object.entries(winSlice.leadShares || {})) {
    const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
    if (c && sh > 0) lead.set(c, (lead.get(c) || 0) + sh);
  }
  for (const [sp, sh] of Object.entries(winSlice.fieldShares || {})) {
    const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
    if (c && sh > 0) field.set(c, (field.get(c) || 0) + sh);
  }
  for (const cp of winSlice.corePairs || []) {
    const a = canonicalizeMetaPokemonName(cp.a, normLeague) || cp.a;
    const b = canonicalizeMetaPokemonName(cp.b, normLeague) || cp.b;
    if (a && b && cp.share > 0) {
      const key = a <= b ? `${a}||${b}` : `${b}||${a}`;
      cores.set(key, (cores.get(key) || 0) + cp.share);
    }
  }
  return {
    nEff: Number(winSlice.effectiveSampleSize) || 0,
    lead: normalizeDistMap(lead),
    field: normalizeDistMap(field),
    cores: normalizeDistMap(cores)
  };
}

function fuseEmpiricalMapsWithShrinkage(params: {
  pers: { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> };
  gbl: { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> };
  crowd: { nEff: number; lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> };
  prior: { lead: Map<string, number>; field: Map<string, number>; cores: Map<string, number> };
  kPers: number;
  kGbl: number;
  kCrowd: number;
  seasonAgeHours: number;
  forceEarlyRegularization: boolean;
}): {
  lead: Map<string, number>;
  field: Map<string, number>;
  cores: Map<string, number>;
  nEffTotal: number;
} {
  const cPers = computeShrinkageWeight(params.pers.nEff, params.kPers);
  const cGbl = computeShrinkageWeight(params.gbl.nEff, params.kGbl);
  const cCrowd = computeShrinkageWeight(params.crowd.nEff, params.kCrowd);

  const rawPers = 0.50 * cPers;
  const rawGbl = 0.30 * cGbl;
  const rawCrowd = 0.20 * cCrowd;
  const rawSum = rawPers + rawGbl + rawCrowd;

  const empConf = Math.min(1.0, cPers * 0.55 + cGbl * 0.30 + cCrowd * 0.25);
  const betaEarly =
    params.forceEarlyRegularization || params.seasonAgeHours < 72
      ? Math.max(0.25, 1.0 - Math.max(0, params.seasonAgeHours) / 72.0)
      : 0.0;
  const wPrior = Math.min(1.0, Math.max(1.0 - empConf, betaEarly * 0.45));
  const wEmp = Math.max(0.0, 1.0 - wPrior);

  const wP = rawSum > 0 ? wEmp * (rawPers / rawSum) : 0;
  const wG = rawSum > 0 ? wEmp * (rawGbl / rawSum) : 0;
  const wC = rawSum > 0 ? wEmp * (rawCrowd / rawSum) : 0;
  const remPrior = Math.max(0, 1.0 - (wP + wG + wC));

  const mergeMap = (mP: Map<string, number>, mG: Map<string, number>, mC: Map<string, number>, mPr: Map<string, number>) => {
    const keys = new Set<string>([...mP.keys(), ...mG.keys(), ...mC.keys(), ...mPr.keys()]);
    const out = new Map<string, number>();
    for (const k of keys) {
      const val =
        wP * (mP.get(k) || 0) +
        wG * (mG.get(k) || 0) +
        wC * (mC.get(k) || 0) +
        remPrior * (mPr.get(k) || 0);
      if (val > 1e-6) out.set(k, val);
    }
    return normalizeDistMap(out);
  };

  return {
    lead: mergeMap(params.pers.lead, params.gbl.lead, params.crowd.lead, params.prior.lead),
    field: mergeMap(params.pers.field, params.gbl.field, params.crowd.field, params.prior.field),
    cores: mergeMap(params.pers.cores, params.gbl.cores, params.crowd.cores, params.prior.cores),
    nEffTotal: params.pers.nEff + params.gbl.nEff + params.crowd.nEff
  };
}

export function computeMicroMetaShiftRadar(params: {
  league: string;
  seasonBounds: MicroMetaSeasonBounds;
  battleLogs: MicroMetaBattleLogInput[];
  savedPresets?: TeamPreset[];
  windowHours?: RadarWindowHours;
  transitionModeOverride?: boolean | null;
  includeArchived?: boolean;
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null;
  gblSnapshotsMap?: Record<string, GoBattleLogMetaSnapshotWeb>;
  userElo?: number | null;
  nowMs?: number;
}): MicroMetaShiftRadarResult {
  const normLeague = normalizeLeagueName(params.league);
  const windowHours: RadarWindowHours = params.windowHours === 24 ? 24 : 72;
  const nowMs = params.nowMs ?? Date.now();
  const userElo = sanitizeUserEloWeb(params.userElo !== undefined ? params.userElo : getCurrentUserEloWeb());
  const effCrowd =
    params.crowdSnapshot !== undefined
      ? params.crowdSnapshot
      : getCachedCrowdEloMetaForLeague(normLeague, userElo);
  const gblSnaps = params.gblSnapshotsMap ?? getStoredGoBattleLogSnapshotsWeb();

  const recentBounds = clampWindowBounds(params.seasonBounds, windowHours * 3600_000, nowMs);
  const baseBounds = clampWindowBounds(params.seasonBounds, 14 * 86_400_000, nowMs);
  const isTransitionAutoDefault = recentBounds.seasonAgeDays < 14;
  const transitionModeActive =
    typeof params.transitionModeOverride === "boolean"
      ? params.transitionModeOverride
      : isTransitionAutoDefault;

  const prior = buildPvPokePriorDistributions(normLeague);
  const persRecent = collectSeasonClampedPersonalStream(
    normLeague,
    params.battleLogs,
    recentBounds.effectiveStartMs,
    recentBounds.effectiveEndMs,
    userElo
  );
  const gblRecent = collectSeasonClampedGblSliceStream(
    normLeague,
    gblSnaps,
    params.seasonBounds.startMs,
    recentBounds.effectiveStartMs,
    recentBounds.effectiveEndMs,
    userElo
  );
  const crowdRecent = collectSeasonClampedCrowdStream(
    normLeague,
    effCrowd,
    params.seasonBounds.startMs,
    windowHours === 24 ? "24h" : "72h"
  );

  const kPers = windowHours === 24 ? 10 : 15;
  const kGbl = windowHours === 24 ? 25 : 40;
  const kCrowd = windowHours === 24 ? 40 : 60;

  const fusedRecent = fuseEmpiricalMapsWithShrinkage({
    pers: persRecent,
    gbl: gblRecent,
    crowd: crowdRecent,
    prior,
    kPers,
    kGbl,
    kCrowd,
    seasonAgeHours: recentBounds.seasonAgeHours,
    forceEarlyRegularization: transitionModeActive
  });

  let baseLeadShares = prior.lead;
  let baseFieldShares = prior.field;
  let baseCoreShares = prior.cores;
  if (!transitionModeActive) {
    const pers14 = collectSeasonClampedPersonalStream(
      normLeague,
      params.battleLogs,
      baseBounds.effectiveStartMs,
      baseBounds.effectiveEndMs,
      userElo
    );
    const gbl14 = collectSeasonClampedGblSliceStream(
      normLeague,
      gblSnaps,
      params.seasonBounds.startMs,
      baseBounds.effectiveStartMs,
      baseBounds.effectiveEndMs,
      userElo
    );
    const crowd14 = collectSeasonClampedCrowdStream(normLeague, effCrowd, params.seasonBounds.startMs, "14d");
    const fused14 = fuseEmpiricalMapsWithShrinkage({
      pers: pers14,
      gbl: gbl14,
      crowd: crowd14,
      prior,
      kPers: 25,
      kGbl: 60,
      kCrowd: 120,
      seasonAgeHours: recentBounds.seasonAgeHours,
      forceEarlyRegularization: false
    });
    baseLeadShares = fused14.lead;
    baseFieldShares = fused14.field;
    baseCoreShares = fused14.cores;
  }

  const allSpecies = new Set<string>([...fusedRecent.field.keys(), ...baseFieldShares.keys()]);
  const shifts: MicroMetaSpeciesShiftEntry[] = [];
  for (const sp of allSpecies) {
    const rF = fusedRecent.field.get(sp) || 0;
    const bF = baseFieldShares.get(sp) || 0;
    const rL = fusedRecent.lead.get(sp) || 0;
    const bL = baseLeadShares.get(sp) || 0;
    shifts.push({
      name: sp,
      recentPct: Number((rF * 100).toFixed(1)),
      basePct: Number((bF * 100).toFixed(1)),
      deltaPct: Number(((rF - bF) * 100).toFixed(1)),
      leadRecentPct: Number((rL * 100).toFixed(1)),
      leadBasePct: Number((bL * 100).toFixed(1)),
      leadDeltaPct: Number(((rL - bL) * 100).toFixed(1))
    });
  }
  const risingSpecies = shifts
    .filter((s) => s.deltaPct >= 0.4)
    .sort((a, b) => b.deltaPct - a.deltaPct || b.recentPct - a.recentPct)
    .slice(0, 8);
  const fallingSpecies = shifts
    .filter((s) => s.deltaPct <= -0.4)
    .sort((a, b) => a.deltaPct - b.deltaPct || b.basePct - a.basePct)
    .slice(0, 8);

  const allCores = new Set<string>([...fusedRecent.cores.keys(), ...baseCoreShares.keys()]);
  const breakoutCores: MicroMetaBreakoutCoreEntry[] = [];
  for (const key of allCores) {
    const rC = fusedRecent.cores.get(key) || 0;
    const bC = baseCoreShares.get(key) || 0;
    const dC = (rC - bC) * 100;
    if (rC >= 0.005 && dC > 0.1) {
      const [oppA, oppB] = key.split("||");
      if (oppA && oppB) {
        breakoutCores.push({
          oppA,
          oppB,
          recentPct: Number((rC * 100).toFixed(1)),
          basePct: Number((bC * 100).toFixed(1)),
          deltaPct: Number(dC.toFixed(1))
        });
      }
    }
  }
  breakoutCores.sort((a, b) => b.deltaPct - a.deltaPct || b.recentPct - a.recentPct);

  const nEffTotal = fusedRecent.nEffTotal;
  const signalConfidence: RadarSignalConfidence =
    nEffTotal >= 60 ? "HIGH_SIGNAL" : nEffTotal >= 12 ? "EARLY_ROTATION" : "PRIOR_ANCHORED";

  // Saved Team Re-Ranker & Carryover Triage
  const eligiblePresets = (params.savedPresets || []).filter((p) => {
    if (!p || !Array.isArray(p.pokemon) || p.pokemon.length < 3) return false;
    if ((p.combatMode || "gbl") === "show6") return false;
    if (!params.includeArchived && p.isArchived) return false;
    const pools = p.assignedLeagues && p.assignedLeagues.length > 0 ? p.assignedLeagues : [p.league];
    return pools.some((lg) => normalizeLeagueName(lg) === normLeague);
  });

  const rankedPresets: RankedSavedTeamRadarEntry[] = eligiblePresets.map((preset) => {
    const resolved = preset.pokemon.slice(0, 3).map((m) => resolveEffectiveMemberForLeague(m, normLeague));
    const hasPriorSeasonLogs = (params.battleLogs || []).some(
      (b) =>
        (Number(b.timestampMs) || 0) < params.seasonBounds.startMs &&
        (b.presetId === preset.id ||
          (!b.presetId &&
            Array.isArray(b.userPokemon) &&
            b.userPokemon.length >= 3 &&
            resolved.every((m, idx) => (b.userPokemon?.[idx] || "").toLowerCase() === m.name.toLowerCase())))
    );
    const { coreBr: targetCoreBr, slotBrs: targetSlotBrs } = evaluateTeamCoreAgainstShares(
      resolved,
      normLeague,
      fusedRecent.lead,
      fusedRecent.field
    );
    const { coreBr: baseCoreBr } = evaluateTeamCoreAgainstShares(
      resolved,
      normLeague,
      baseLeadShares,
      baseFieldShares
    );
    let weakestSlotIndex = 0;
    let minSlotTargetBr = targetSlotBrs[0] ?? 500;
    for (let i = 1; i < targetSlotBrs.length; i++) {
      if (targetSlotBrs[i] < minSlotTargetBr) {
        minSlotTargetBr = targetSlotBrs[i];
        weakestSlotIndex = i;
      }
    }
    const lowSlots = targetSlotBrs.filter((v) => v < 465).length;
    const deltaCoreBr = targetCoreBr - baseCoreBr;
    const triageStatus: CarryoverTriageStatus =
      lowSlots >= 2
        ? "REBALANCE_HIT"
        : deltaCoreBr >= -5 && minSlotTargetBr >= 465
        ? "READY"
        : "TWEAK_SLOT_OR_MOVE";
    return {
      preset,
      baseCoreBr,
      targetCoreBr,
      deltaCoreBr,
      priorSeasonCoreBr: typeof preset.machineAggBr === "number" && preset.machineAggBr > 0 ? preset.machineAggBr : null,
      minSlotTargetBr,
      weakestSlotIndex,
      weakestSlotName: resolved[weakestSlotIndex]?.name || "Slot",
      triageStatus,
      hasPriorSeasonLogs
    };
  });
  rankedPresets.sort((a, b) => b.targetCoreBr - a.targetCoreBr || b.deltaCoreBr - a.deltaCoreBr);

  return {
    league: normLeague,
    windowHours,
    transitionModeActive,
    isTransitionAutoDefault,
    isSeasonClampedEarly: recentBounds.isSeasonClampedEarly,
    seasonAgeHours: recentBounds.seasonAgeHours,
    seasonAgeDays: recentBounds.seasonAgeDays,
    signalConfidence,
    nEffTotal: Number(nEffTotal.toFixed(1)),
    nPersonalEff: Number(persRecent.nEff.toFixed(1)),
    nGblEff: Number(gblRecent.nEff.toFixed(1)),
    nCrowdEff: Number(crowdRecent.nEff.toFixed(1)),
    recentLeadShares: fusedRecent.lead,
    recentFieldShares: fusedRecent.field,
    baseLeadShares,
    baseFieldShares,
    risingSpecies,
    fallingSpecies,
    breakoutCores: breakoutCores.slice(0, 6),
    rankedPresets
  };
}

function evaluateTeamCoreAgainstShares(
  members: TeamMember[],
  league: string,
  leadShares: Map<string, number>,
  fieldShares: Map<string, number>
): { coreBr: number; slotBrs: [number, number, number] } {
  const safe = members.slice(0, 3);
  const topOppField = Array.from(fieldShares.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 35);
  const topOppLead = Array.from(leadShares.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30);

  let leadSum = 0;
  let leadW = 0;
  for (const [opp, p] of topOppLead) {
    leadSum += p * evaluatePositionWeightedBr(safe[0], opp, league).leadBr;
    leadW += p;
  }
  const s0Br = Math.round(leadW > 0 ? leadSum / leadW : 500);

  let swapSum = 0;
  let closeSum = 0;
  let machSum = 0;
  let fW = 0;
  for (const [opp, p] of topOppField) {
    const pw0 = evaluatePositionWeightedBr(safe[0], opp, league);
    const pw1 = evaluatePositionWeightedBr(safe[1], opp, league);
    const pw2 = evaluatePositionWeightedBr(safe[2], opp, league);
    swapSum += p * pw1.swapBr;
    closeSum += p * pw2.closerBr;
    machSum += p * Math.max(pw0.leadBr, pw1.swapBr, pw2.closerBr);
    fW += p;
  }
  const s1Br = Math.round(fW > 0 ? swapSum / fW : 500);
  const s2Br = Math.round(fW > 0 ? closeSum / fW : 500);
  const coreBr = Math.round(fW > 0 ? machSum / fW : 500);
  return { coreBr, slotBrs: [s0Br, s1Br, s2Br] };
}

export function detectSeasonNemesisProfile(params: {
  league: string;
  seasonBounds: MicroMetaSeasonBounds;
  battleLogs: MicroMetaBattleLogInput[];
  windowDays?: NemesisWindowDays;
  nowMs?: number;
}): SeasonNemesisProfileResult {
  const normLeague = normalizeLeagueName(params.league);
  const windowDays: NemesisWindowDays = params.windowDays === 7 ? 7 : 14;
  const nowMs = params.nowMs ?? Date.now();
  const bounds = clampWindowBounds(params.seasonBounds, windowDays * 86_400_000, nowMs);

  const inLogs = (params.battleLogs || []).filter((b) => {
    if (!b || !Array.isArray(b.opponents) || b.opponents.length === 0) return false;
    const ts = Number(b.timestampMs) || 0;
    if (ts < bounds.effectiveStartMs || ts > bounds.effectiveEndMs) return false;
    return normalizeLeagueName(b.league || "GREAT LEAGUE") === normLeague;
  });

  const statsMap = new Map<
    string,
    { name: string; wins: number; losses: number; leadSeen: number; leadLosses: number; bmfSum: number; bmfCnt: number }
  >();
  const coreMap = new Map<string, { species: string[]; wins: number; losses: number }>();

  for (const b of inLogs) {
    const res = String(b.result || "").toUpperCase();
    const isWin = res === "WIN";
    const isLoss = res === "LOSS";
    if (!isWin && !isLoss) continue;

    const rawOpps = (b.opponents || [])
      .slice(0, 3)
      .map((o) => canonicalizeMetaPokemonName(o, normLeague))
      .filter((s) => Boolean(s) && !/^(unknown|waiting)/i.test(s));
    const distinctOpps = Array.from(new Set(rawOpps));
    const leadSp = rawOpps[0] || "";
    const bmf = typeof b.bmfScore === "number" && Number.isFinite(b.bmfScore) ? b.bmfScore : null;

    for (const sp of distinctOpps) {
      const rec = statsMap.get(sp) || {
        name: sp,
        wins: 0,
        losses: 0,
        leadSeen: 0,
        leadLosses: 0,
        bmfSum: 0,
        bmfCnt: 0
      };
      if (isWin) rec.wins += 1;
      else rec.losses += 1;
      if (sp === leadSp) {
        rec.leadSeen += 1;
        if (isLoss) rec.leadLosses += 1;
      }
      if (bmf !== null) {
        rec.bmfSum += bmf;
        rec.bmfCnt += 1;
      }
      statsMap.set(sp, rec);
    }

    if (distinctOpps.length >= 2) {
      const sortedKey = [...distinctOpps].sort().join("||");
      const cRec = coreMap.get(sortedKey) || { species: [...distinctOpps].sort(), wins: 0, losses: 0 };
      if (isWin) cRec.wins += 1;
      else cRec.losses += 1;
      coreMap.set(sortedKey, cRec);
    }
  }

  const allScored: NemesisThreatEntry[] = Array.from(statsMap.values())
    .filter((r) => r.wins + r.losses >= 2 && r.losses >= 1)
    .map((r) => {
      const shrunkLossRate = (r.losses + 1.5) / (r.wins + r.losses + 3.0);
      const meanBmfRaw = r.bmfCnt > 0 ? r.bmfSum / r.bmfCnt : null;
      const meanBmfProb = meanBmfRaw !== null ? (meanBmfRaw > 1.5 ? meanBmfRaw / 1000 : meanBmfRaw) : null;
      const bmfPenalty =
        meanBmfProb !== null ? Math.min(1, Math.max(0, (0.5 - meanBmfProb) * 5)) * 0.12 : 0;
      const leadLossRate = r.leadSeen > 0 ? r.leadLosses / r.leadSeen : 0;
      const leadBonus = leadLossRate >= 0.65 ? 0.06 : 0;
      const severityScore = Number((shrunkLossRate + bmfPenalty + leadBonus).toFixed(4));
      return {
        name: r.name,
        wins: r.wins,
        losses: r.losses,
        leadSeen: r.leadSeen,
        leadLosses: r.leadLosses,
        meanBmf: meanBmfProb !== null ? Math.min(100, Math.max(0, Math.round(meanBmfProb * 100))) : null,
        shrunkLossRate: Number(shrunkLossRate.toFixed(4)),
        severityScore
      };
    })
    .sort((a, b) => b.severityScore - a.severityScore || b.losses - a.losses);

  const topNemesisLeads = allScored
    .filter((r) => r.leadSeen >= 2 && r.leadLosses >= 1)
    .sort((a, b) => {
      const ra = (a.leadLosses + 1.5) / (a.leadSeen + 3.0);
      const rb = (b.leadLosses + 1.5) / (b.leadSeen + 3.0);
      return rb !== ra ? rb - ra : b.leadLosses - a.leadLosses;
    })
    .slice(0, 5);

  const losingCores: NemesisLosingCoreEntry[] = Array.from(coreMap.values())
    .filter((c) => c.losses >= 2 || (c.wins + c.losses >= 2 && c.losses > c.wins))
    .map((c) => ({
      species: c.species,
      wins: c.wins,
      losses: c.losses,
      lossRate: Number((c.losses / Math.max(1, c.wins + c.losses)).toFixed(3))
    }))
    .sort((a, b) => b.losses - a.losses || b.lossRate - a.lossRate)
    .slice(0, 5);

  return {
    league: normLeague,
    windowDays,
    matchedBattlesCount: inLogs.length,
    topNemesisThreats: allScored.slice(0, 8),
    topNemesisLeads,
    losingCores
  };
}

export function buildTargetMetaLens(params: {
  mode: TargetMetaLensMode;
  league: string;
  seasonBounds: MicroMetaSeasonBounds;
  battleLogs: MicroMetaBattleLogInput[];
  windowHours?: RadarWindowHours;
  nemesisWindowDays?: NemesisWindowDays;
  nemesisFocusPct?: number;
  manualNemesisNames?: string[];
  transitionModeOverride?: boolean | null;
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null;
  gblSnapshotsMap?: Record<string, GoBattleLogMetaSnapshotWeb>;
  userElo?: number | null;
  nowMs?: number;
}): TargetMetaLensResult {
  const normLeague = normalizeLeagueName(params.league);
  const windowHours: RadarWindowHours = params.windowHours === 24 ? 24 : 72;
  const nemesisWindowDays: NemesisWindowDays = params.nemesisWindowDays === 7 ? 7 : 14;
  const nemesisFocusPct = Math.max(50, Math.min(100, Math.round(params.nemesisFocusPct ?? 65)));
  const nowMs = params.nowMs ?? Date.now();
  const userElo = sanitizeUserEloWeb(params.userElo !== undefined ? params.userElo : getCurrentUserEloWeb());
  const effCrowd =
    params.crowdSnapshot !== undefined
      ? params.crowdSnapshot
      : getCachedCrowdEloMetaForLeague(normLeague, userElo);

  const inSeasonLogs = (params.battleLogs || []).filter((b) => {
    const ts = Number(b.timestampMs) || 0;
    return ts >= params.seasonBounds.startMs && ts <= Math.min(nowMs, params.seasonBounds.endMs);
  });
  const seasonDist = computeBlendedSeasonMeta(
    normLeague,
    inSeasonLogs.map((l) => ({
      timestampMs: l.timestampMs,
      league: l.league || normLeague,
      opponents: l.opponents || []
    })),
    params.seasonBounds,
    undefined,
    effCrowd,
    false
  );

  const radar = computeMicroMetaShiftRadar({
    league: normLeague,
    seasonBounds: params.seasonBounds,
    battleLogs: inSeasonLogs,
    windowHours,
    transitionModeOverride: params.transitionModeOverride,
    crowdSnapshot: effCrowd,
    gblSnapshotsMap: params.gblSnapshotsMap,
    userElo,
    nowMs
  });

  let leadShares = new Map<string, number>(seasonDist.leadProbabilities);
  let fieldShares = new Map<string, number>(seasonDist.fieldProbabilities);
  let baseLeadShares = new Map<string, number>(seasonDist.leadProbabilities);
  let baseFieldShares = new Map<string, number>(seasonDist.fieldProbabilities);
  let activeNemesisNames: string[] = [];
  let label = "🌐 4-Tier Season Meta";

  if (params.mode === "MICRO_SHIFT") {
    leadShares = radar.recentLeadShares;
    fieldShares = radar.recentFieldShares;
    baseLeadShares = radar.baseLeadShares;
    baseFieldShares = radar.baseFieldShares;
    label = radar.transitionModeActive
      ? `🌱 Season Transition (${windowHours}h vs Day-1 Prior)`
      : `🔥 Live ${windowHours}h Micro-Meta Shift`;
  } else if (params.mode === "NEMESIS") {
    const nemProf = detectSeasonNemesisProfile({
      league: normLeague,
      seasonBounds: params.seasonBounds,
      battleLogs: inSeasonLogs,
      windowDays: nemesisWindowDays,
      nowMs
    });
    const manualClean = (params.manualNemesisNames || [])
      .slice(0, 3)
      .map((s) => canonicalizeMetaPokemonName(s, normLeague) || s.trim())
      .filter(Boolean);
    const nemWeightMap = new Map<string, number>();
    for (const m of manualClean) {
      nemWeightMap.set(m, (nemWeightMap.get(m) || 0) + 1.0);
    }
    if (manualClean.length < 3) {
      for (const t of nemProf.topNemesisThreats.slice(0, 5)) {
        if (!nemWeightMap.has(t.name)) {
          nemWeightMap.set(t.name, t.severityScore);
        }
      }
    }
    if (nemWeightMap.size === 0) {
      for (const r of radar.risingSpecies.slice(0, 3)) {
        nemWeightMap.set(r.name, Math.max(0.2, r.recentPct / 100));
      }
    }
    const pNem = normalizeDistMap(nemWeightMap);
    activeNemesisNames = Array.from(pNem.keys()).slice(0, 4);
    const gamma = nemesisFocusPct / 100;
    const blendedField = new Map<string, number>();
    const blendedLead = new Map<string, number>();
    const allF = new Set<string>([...pNem.keys(), ...seasonDist.fieldProbabilities.keys()]);
    for (const sp of allF) {
      const v = gamma * (pNem.get(sp) || 0) + (1 - gamma) * (seasonDist.fieldProbabilities.get(sp) || 0);
      if (v > 1e-6) blendedField.set(sp, v);
    }
    const allL = new Set<string>([...pNem.keys(), ...seasonDist.leadProbabilities.keys()]);
    for (const sp of allL) {
      const v = gamma * (pNem.get(sp) || 0) + (1 - gamma) * (seasonDist.leadProbabilities.get(sp) || 0);
      if (v > 1e-6) blendedLead.set(sp, v);
    }
    fieldShares = normalizeDistMap(blendedField);
    leadShares = normalizeDistMap(blendedLead);
    baseLeadShares = new Map(seasonDist.leadProbabilities);
    baseFieldShares = new Map(seasonDist.fieldProbabilities);
    label = `😈 Nemesis Focus (${nemesisFocusPct}% Threats + ${100 - nemesisFocusPct}% Season)`;
  }

  const sortedTargets = Array.from(fieldShares.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40);
  const metaTargets: MetaTargetWeight[] = sortedTargets.map(([name, weight], idx) => {
    const lW = leadShares.get(name) || weight;
    return {
      name,
      weight,
      roleLeadWeight: lW,
      roleSwapWeight: weight,
      roleCloserWeight: weight,
      rank: idx + 1
    };
  });

  const empCore = buildEmpiricalCoreDistribution(
    normLeague,
    metaTargets,
    inSeasonLogs.map((l) => ({
      league: l.league || normLeague,
      opponents: l.opponents || [],
      timestampMs: l.timestampMs,
      userElo: l.userElo
    })),
    userElo ?? 2200
  );

  return {
    mode: params.mode,
    league: normLeague,
    windowHours,
    nemesisWindowDays,
    nemesisFocusPct,
    transitionModeActive: radar.transitionModeActive,
    label,
    leadShares,
    fieldShares,
    baseLeadShares,
    baseFieldShares,
    metaTargets,
    top25Cores: empCore.top25Cores,
    activeNemesisNames
  };
}

export function evaluateCarryoverZeroDustChecks(params: {
  members: TeamMember[];
  league: string;
  targetLens: TargetMetaLensResult;
}): ZeroDustCheckSuggestion | null {
  const safe = (params.members || []).slice(0, 3).map((m) => resolveEffectiveMemberForLeague(m, params.league));
  if (safe.length < 3) return null;
  const baseEval = evaluateTeamCoreAgainstShares(safe, params.league, params.targetLens.leadShares, params.targetLens.fieldShares);

  let bestSuggestion: ZeroDustCheckSuggestion | null = null;
  let bestGain = 5; // Minimum +6 BR gain to avoid noisy swaps

  const perms: Array<[number, number, number]> = [
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0]
  ];
  for (const [i0, i1, i2] of perms) {
    const cand = [safe[i0], safe[i1], safe[i2]];
    const ev = evaluateTeamCoreAgainstShares(cand, params.league, params.targetLens.leadShares, params.targetLens.fieldShares);
    const gain = ev.coreBr - baseEval.coreBr;
    if (gain > bestGain) {
      bestGain = gain;
      bestSuggestion = {
        kind: "REORDER",
        title: `0-Dust Reorder (${cand[0].name} Lead)`,
        detail: `Reorder existing team to ${cand.map((c) => c.name).join(" / ")} for +${gain} Core BR (0 Stardust).`,
        proposedMembers: cand,
        baselineCoreBr: baseEval.coreBr,
        proposedCoreBr: ev.coreBr,
        deltaCoreBr: gain
      };
    }
  }

  for (let idx = 0; idx < 3; idx++) {
    const cur = safe[idx];
    const pool = getAvailableMovePoolForPokemon(cur.name, params.league);
    const nonLegacyFast = pool.fastMoves
      .map((f) => f.name)
      .filter((fn) => fn.toLowerCase() !== cur.fastMove.toLowerCase() && !isSpeciesLegacyOrSpecialMove(cur.name, fn))
      .slice(0, 2);
    for (const fm of nonLegacyFast) {
      const cand = safe.map((m, i) => (i === idx ? { ...m, fastMove: fm } : m));
      const ev = evaluateTeamCoreAgainstShares(cand, params.league, params.targetLens.leadShares, params.targetLens.fieldShares);
      const gain = ev.coreBr - baseEval.coreBr;
      if (gain > bestGain) {
        bestGain = gain;
        bestSuggestion = {
          kind: "MOVE_TM",
          title: `0-Dust Fast TM (${cur.name} -> ${fm})`,
          detail: `TM ${cur.name} to ${fm} for +${gain} Core BR (0 Stardust).`,
          proposedMembers: cand,
          baselineCoreBr: baseEval.coreBr,
          proposedCoreBr: ev.coreBr,
          deltaCoreBr: gain
        };
      }
    }
    const nonLegacyCharged = pool.chargedMoves
      .map((c) => c.name)
      .filter(
        (cn) =>
          cn.toLowerCase() !== cur.chargedMove1.toLowerCase() &&
          cn.toLowerCase() !== cur.chargedMove2.toLowerCase() &&
          !isSpeciesLegacyOrSpecialMove(cur.name, cn)
      )
      .slice(0, 3);
    for (const cm of nonLegacyCharged) {
      for (const slotC of [1, 2] as const) {
        const replaced = slotC === 1 ? cur.chargedMove1 : cur.chargedMove2;
        if (isSpeciesLegacyOrSpecialMove(cur.name, replaced)) continue;
        const cand = safe.map((m, i) =>
          i === idx
            ? {
                ...m,
                chargedMove1: slotC === 1 ? cm : m.chargedMove1,
                chargedMove2: slotC === 2 ? cm : m.chargedMove2
              }
            : m
        );
        const ev = evaluateTeamCoreAgainstShares(cand, params.league, params.targetLens.leadShares, params.targetLens.fieldShares);
        const gain = ev.coreBr - baseEval.coreBr;
        if (gain > bestGain) {
          bestGain = gain;
          bestSuggestion = {
            kind: "MOVE_TM",
            title: `0-Dust Charged TM (${cur.name} -> ${cm})`,
            detail: `Swap ${replaced} -> ${cm} on ${cur.name} for +${gain} Core BR (0 Stardust).`,
            proposedMembers: cand,
            baselineCoreBr: baseEval.coreBr,
            proposedCoreBr: ev.coreBr,
            deltaCoreBr: gain
          };
        }
      }
    }
  }

  return bestSuggestion;
}

export function evaluatePreLockSlotImpacts(params: {
  members: TeamMember[];
  league: string;
  targetLens: TargetMetaLensResult;
}): PreLockAdviceResult {
  const safe = (params.members || []).slice(0, 3).map((m) => resolveEffectiveMemberForLeague(m, params.league));
  const roleLabels = ["Lead", "Safe Swap", "Closer"];
  const topTargetOpps = Array.from(params.targetLens.fieldShares.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 35);
  const topTargetLeads = Array.from(params.targetLens.leadShares.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30);

  const rawSlots: PreLockSlotImpact[] = safe.map((member, idx) => {
    const calcRole = (leadMap: Map<string, number>, fieldMap: Map<string, number>) => {
      const entries = (idx === 0 ? Array.from(leadMap.entries()) : Array.from(fieldMap.entries()))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 35);
      let mu = 0;
      let wTot = 0;
      const vals: Array<{ p: number; v: number }> = [];
      for (const [opp, p] of entries) {
        const pw = evaluatePositionWeightedBr(member, opp, params.league);
        const v = idx === 0 ? pw.leadBr : idx === 1 ? pw.swapBr : pw.closerBr;
        mu += p * v;
        wTot += p;
        vals.push({ p, v });
      }
      const mean = wTot > 0 ? mu / wTot : 500;
      if (idx === 1 && wTot > 0) {
        let varSum = 0;
        for (const item of vals) {
          const d = item.v - mean;
          varSum += (item.p / wTot) * d * d;
        }
        return Math.round(mean - 0.5 * Math.sqrt(Math.max(0, varSum)));
      }
      return Math.round(mean);
    };

    const baseRoleBr = calcRole(params.targetLens.baseLeadShares, params.targetLens.baseFieldShares);
    const targetRoleBr = calcRole(params.targetLens.leadShares, params.targetLens.fieldShares);
    const deltaRoleBr = targetRoleBr - baseRoleBr;
    const impactScore = Number((0.65 * deltaRoleBr + 0.35 * (targetRoleBr - 500)).toFixed(2));

    const dragSource = idx === 0 ? topTargetLeads : topTargetOpps;
    const baseMap = idx === 0 ? params.targetLens.baseLeadShares : params.targetLens.baseFieldShares;
    const drags: PreLockThreatDrag[] = [];
    for (const [opp, tProb] of dragSource) {
      const pw = evaluatePositionWeightedBr(member, opp, params.league);
      const rBr = Math.round(idx === 0 ? pw.leadBr : idx === 1 ? pw.swapBr : pw.closerBr);
      const bProb = baseMap.get(opp) || 0;
      const dragBr =
        params.targetLens.mode === "NEMESIS"
          ? tProb * Math.max(0, 520 - rBr)
          : Math.max(0, tProb - bProb) * Math.max(0, 500 - rBr);
      if (dragBr > 0.25 && rBr < 495) {
        drags.push({ opponent: opp, dragBr: Number(dragBr.toFixed(2)), roleBr: rBr });
      }
    }
    drags.sort((a, b) => b.dragBr - a.dragBr || a.roleBr - b.roleBr);

    return {
      slotIndex: idx,
      roleLabel: roleLabels[idx] || `Slot ${idx + 1}`,
      member,
      baseRoleBr,
      targetRoleBr,
      deltaRoleBr,
      impactScore,
      isMostImpacted: false,
      recommendedKeep: true,
      topDragThreats: drags.slice(0, 3)
    };
  });

  let mostImpactedSlotIndex = 0;
  let minImpact = Infinity;
  for (const s of rawSlots) {
    if (s.impactScore < minImpact) {
      minImpact = s.impactScore;
      mostImpactedSlotIndex = s.slotIndex;
    }
  }
  const recommendedKeepIndices: number[] = [];
  for (const s of rawSlots) {
    if (s.slotIndex === mostImpactedSlotIndex && rawSlots.length === 3) {
      s.isMostImpacted = true;
      s.recommendedKeep = false;
    } else {
      s.isMostImpacted = false;
      s.recommendedKeep = true;
      recommendedKeepIndices.push(s.slotIndex);
    }
  }

  const lowCount = rawSlots.filter((s) => s.targetRoleBr < 465).length;
  const meanDelta = rawSlots.reduce((acc, s) => acc + s.deltaRoleBr, 0) / Math.max(1, rawSlots.length);
  const triageStatus: CarryoverTriageStatus =
    lowCount >= 2 ? "REBALANCE_HIT" : meanDelta >= -5 && lowCount === 0 ? "READY" : "TWEAK_SLOT_OR_MOVE";
  const zeroDustQuickFix = evaluateCarryoverZeroDustChecks({
    members: safe,
    league: params.league,
    targetLens: params.targetLens
  });

  return {
    league: params.league,
    slots: rawSlots,
    mostImpactedSlotIndex,
    recommendedKeepIndices,
    triageStatus,
    zeroDustQuickFix
  };
}

export function completeCoreTop10(params: {
  lockedMembers: TeamMember[];
  league: string;
  targetLens: TargetMetaLensResult;
  ownedOnly?: boolean;
  builtRoster?: BuiltPokemonEntry[];
  battleLogs?: MicroMetaBattleLogInput[];
  activeUserElo?: number | null;
  baselineTeam?: TeamMember[] | null;
}): CoreCompleterResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const tempoCfg = resolveLeagueTempoConfig(params.league);
  const normLeague = tempoCfg.league;
  const builtRoster = params.builtRoster || [];
  const ownedOnly = Boolean(params.ownedOnly);
  const locked = (params.lockedMembers || []).slice(0, 2).map((m) => resolveEffectiveMemberForLeague(m, normLeague));
  const userElo = sanitizeUserEloWeb(params.activeUserElo !== undefined ? params.activeUserElo : getCurrentUserEloWeb()) ?? 2200;

  if (locked.length === 0) {
    return {
      league: normLeague,
      targetMode: params.targetLens.mode,
      ownedOnly,
      baselineCoreBr: null,
      baselineSimEv: null,
      bestOwnedSimEv: null,
      elapsedMs: 0,
      options: []
    };
  }

  const stage1Input = {
    league: normLeague,
    isProOrVip: true,
    useRaidHundoMegaIv: false,
    featuredPokemon: locked.map((m) => m.name),
    metaTargets: params.targetLens.metaTargets,
    battleLogs: (params.battleLogs || []).map((l) => ({
      league: l.league || normLeague,
      opponents: l.opponents || [],
      timestampMs: l.timestampMs,
      userElo: l.userElo
    })),
    activeUserElo: userElo,
    candidatePoolLimit: 96,
    shortlistPerSlot: 8,
    builtRoster
  };
  const { nodes: poolNodes, coreDist } = buildStage1CandidatePool(stage1Input);
  const coreDistTarget: EmpiricalCoreDistribution = {
    metaTargets: params.targetLens.metaTargets,
    top25Cores: params.targetLens.top25Cores.length > 0 ? params.targetLens.top25Cores : coreDist.top25Cores,
    nEff: coreDist.nEff,
    alpha: coreDist.alpha
  };

  let baselineCoreBr: number | null = null;
  let baselineSimEv: number | null = null;
  if (params.baselineTeam && params.baselineTeam.length >= 3) {
    const baseResolved = params.baselineTeam.slice(0, 3).map((m) => resolveEffectiveMemberForLeague(m, normLeague));
    const bNodes = baseResolved.map((m) =>
      buildStage1NodeForMember(m, normLeague, params.targetLens.metaTargets, coreDistTarget, false)
    );
    if (bNodes.every(Boolean)) {
      const slotsTuple = [bNodes[0]!, bNodes[1]!, bNodes[2]!] as [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode];
      const baseTrio: Stage1ShortlistTrio = {
        id: "baseline-team",
        archetype: "ABC",
        tempoSlot: "BEST_OVERALL",
        league: normLeague,
        slots: slotsTuple,
        stage1Score: 500,
        zBeat: 0.5,
        zPace: 0.5,
        zBulk: 0.5,
        leadEv: slotsTuple[0].metaEv1v1,
        swapEv: slotsTuple[1].metaEv1v1,
        closerEv: slotsTuple[2].metaEv1v1
      };
      const baseSim = evaluateTrioDeepFogOfWar(baseTrio, coreDistTarget, { ...DEFAULT_COACH_OPPONENT_PRIORS, activeUserElo: userElo }, true);
      baselineCoreBr = baseSim.sFinal;
      baselineSimEv = Math.round(baseSim.evDeep);
    }
  }

  const allTargets = params.targetLens.metaTargets.slice(0, 25);
  const shortlistedTrios: Array<{ trio: Stage1ShortlistTrio; addedNode: Stage1CandidateNode }> = [];

  if (locked.length === 1) {
    const synth = synthesizeStage1Shortlists({
      ...stage1Input,
      archetypes: ["ABC", "ABB", "DUO"],
      shortlistPerSlot: 6
    });
    const seenKeys = new Set<string>();
    const combined: Stage1ShortlistTrio[] = [];
    for (const arch of ["ABC", "ABB", "DUO"] as TeamArchetype[]) {
      for (const t of synth.shortlistsByArchAndSlot[arch].BEST_OVERALL) {
        if (ownedOnly) {
          const nonLockedOwned = t.slots.every(
            (sl) =>
              sl.baseKey === extractBaseSpeciesKey(locked[0].name) ||
              Boolean(sl.builtPokemonId) ||
              findMatchingBuiltPokemon(builtRoster, sl.name, normLeague).length > 0
          );
          if (!nonLockedOwned) continue;
        }
        const key = [...t.slots.map((s) => `${s.dex}:${s.isShadow ? 1 : 0}`)].sort().join(",");
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          combined.push(t);
        }
      }
    }
    combined.sort((a, b) => b.stage1Score - a.stage1Score);
    const lBase = extractBaseSpeciesKey(locked[0].name);
    for (const t of combined.slice(0, 24)) {
      const added = t.slots.find((s) => s.baseKey !== lBase) || t.slots[2];
      shortlistedTrios.push({ trio: t, addedNode: added });
    }
  } else {
    const lNode0 = buildStage1NodeForMember(locked[0], normLeague, params.targetLens.metaTargets, coreDistTarget, false);
    const lNode1 = buildStage1NodeForMember(locked[1], normLeague, params.targetLens.metaTargets, coreDistTarget, false);
    if (!lNode0 || !lNode1) {
      return {
        league: normLeague,
        targetMode: params.targetLens.mode,
        ownedOnly,
        baselineCoreBr,
        baselineSimEv,
        bestOwnedSimEv: null,
        elapsedMs: 0,
        options: []
      };
    }

    const lockedBases = new Set<string>([lNode0.baseKey, lNode1.baseKey]);
    const lockedDexes = new Set<number>([lNode0.dex, lNode1.dex]);
    const lockedMegaCount = (lNode0.isMega ? 1 : 0) + (lNode1.isMega ? 1 : 0);
    const allowMegaCand = tempoCfg.allowMegas && isMegaAllowedInLeague(normLeague) && lockedMegaCount === 0;

    // Build candidate nodes (when ownedOnly, build exact node per builtRoster entry for normLeague so Built IV/BB/Move+ apply)
    const candidateNodes: Stage1CandidateNode[] = [];
    if (ownedOnly) {
      const seenOwnedSig = new Set<string>();
      for (const b of builtRoster) {
        const matches = findMatchingBuiltPokemon([b], b.speciesName, normLeague);
        if (matches.length === 0) continue;
        const rec = getRecommendedMovesForPokemon(b.speciesName, normLeague);
        if (!rec) continue;
        const baseKey = extractBaseSpeciesKey(rec.name);
        if (lockedBases.has(baseKey)) continue;
        if (isMegaOrPrimalSpecies(rec.name) && !allowMegaCand) continue;
        const member: TeamMember = {
          id: `built-${b.id}`,
          name: rec.name,
          cp: b.cp > 0 ? b.cp : rec.cp,
          fastMove: b.fastMove || rec.fastMove,
          chargedMove1: b.chargedMove1 || rec.chargedMove1,
          chargedMove2: b.chargedMove2 || rec.chargedMove2,
          ivs: b.ivs || rec.defaultIvs,
          isBestBuddy: Boolean(b.isBestBuddy),
          plusMoveLevel: b.plusMoveLevel ?? 4,
          builtPokemonId: b.id
        };
        const sig = `${rec.name}|${member.fastMove}|${member.chargedMove1}|${member.chargedMove2}|${member.ivs}|${member.isBestBuddy ? 1 : 0}`;
        if (!seenOwnedSig.add(sig)) continue;
        const node = buildStage1NodeForMember(member, normLeague, params.targetLens.metaTargets, coreDistTarget, false);
        if (node) candidateNodes.push(node);
      }
    } else {
      for (const n of poolNodes) {
        if (lockedBases.has(n.baseKey) || lockedDexes.has(n.dex)) continue;
        if (n.isMega && !allowMegaCand) continue;
        if (tempoCfg.requireMega && lockedMegaCount === 0 && !n.isMega) continue;
        const ownedMatches = findMatchingBuiltPokemon(builtRoster, n.name, normLeague);
        if (ownedMatches.length > 0 && !n.isAltMoveset) {
          const bestB = [...ownedMatches].sort((a, b) => (b.cp || 0) - (a.cp || 0))[0];
          const upgradedMember: TeamMember = {
            ...n.member,
            cp: bestB.cp > 0 ? bestB.cp : n.member.cp,
            ivs: bestB.ivs || n.member.ivs,
            isBestBuddy: Boolean(bestB.isBestBuddy),
            plusMoveLevel: bestB.plusMoveLevel ?? n.member.plusMoveLevel ?? 4,
            builtPokemonId: bestB.id
          };
          candidateNodes.push({ ...n, member: upgradedMember, builtPokemonId: bestB.id });
        } else {
          candidateNodes.push(n);
        }
      }
    }

    const rawTrios: Array<{ trio: Stage1ShortlistTrio; addedNode: Stage1CandidateNode }> = [];
    for (const cand of candidateNodes) {
      let teamEv = 0;
      let wTotal = 0;
      let weakPen = 0;
      for (const t of allTargets) {
        const rA = getPairRating(lNode0, t.name, 1, 1);
        const rB = getPairRating(lNode1, t.name, 0, 1);
        const rC = getPairRating(cand, t.name, 1, 0);
        const best = Math.max(rA, rB, rC);
        const avg = (rA + rB + rC) / 3;
        teamEv += t.weight * (0.65 * best + 0.35 * avg);
        if (best < 470) weakPen += t.weight * (470 - best);
        wTotal += t.weight;
      }
      const normEv = wTotal > 0 ? teamEv / wTotal : 500;
      const normPen = wTotal > 0 ? weakPen / wTotal : 0;
      const baseScore = normEv - 0.55 * normPen;

      const perms: Array<[Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode]> = [
        [lNode0, lNode1, cand],
        [lNode0, cand, lNode1],
        [lNode1, lNode0, cand],
        [lNode1, cand, lNode0],
        [cand, lNode0, lNode1],
        [cand, lNode1, lNode0]
      ];
      let bestArch: TeamArchetype = "ABC";
      let bestOrder: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode] = [lNode0, lNode1, cand];
      let bestOrderScore = -1e9;
      let foundStructural = false;

      for (const p of perms) {
        if (isValidAbbStructure(p[0], p[1], p[2], allTargets)) {
          const s = p[0].metaEv1v1 + 0.3 * p[1].metaEv1v1 + 12;
          if (!foundStructural || s > bestOrderScore) {
            bestOrderScore = s;
            bestArch = "ABB";
            bestOrder = p;
            foundStructural = true;
          }
        }
        if (isValidAbcStructure(p[0], p[1], p[2])) {
          const s = p[0].metaEv1v1 + 0.25 * p[1].metaEv1v1 + 10;
          if (!foundStructural || s > bestOrderScore) {
            bestOrderScore = s;
            bestArch = "ABC";
            bestOrder = p;
            foundStructural = true;
          }
        }
        if (isValidDuoStructure(p[0], p[1], p[2], allTargets, false)) {
          const s = p[0].metaEv1v1 + 0.35 * p[2].metaEv1v1 + 0.2 * p[1].metaEv1v1 + 11;
          if (!foundStructural || s > bestOrderScore) {
            bestOrderScore = s;
            bestArch = "DUO";
            bestOrder = p;
            foundStructural = true;
          }
        }
      }
      if (!foundStructural) {
        // Fallback: pick best role ordering by 1v1 EV when locked pair restricts strict structural disjointness
        for (const p of perms) {
          const s = p[0].metaEv1v1 * 0.45 + p[1].metaEv1v1 * 0.3 + p[2].metaEv1v1 * 0.25;
          if (s > bestOrderScore) {
            bestOrderScore = s;
            bestArch = "ABC";
            bestOrder = p;
          }
        }
      }
      rawTrios.push({
        addedNode: cand,
        trio: {
          id: `comp-${bestArch}-${cand.id}`,
          archetype: bestArch,
          tempoSlot: "BEST_OVERALL",
          league: normLeague,
          slots: bestOrder,
          stage1Score: baseScore + (foundStructural ? 8 : 0),
          zBeat: (bestOrder[0].zBeat + bestOrder[1].zBeat + bestOrder[2].zBeat) / 3,
          zPace: (bestOrder[0].zPace + bestOrder[1].zPace + bestOrder[2].zPace) / 3,
          zBulk: (bestOrder[0].zBulk + bestOrder[1].zBulk + bestOrder[2].zBulk) / 3,
          leadEv: bestOrder[0].metaEv1v1,
          swapEv: bestOrder[1].metaEv1v1,
          closerEv: bestOrder[2].metaEv1v1
        }
      });
    }

    rawTrios.sort((a, b) => b.trio.stage1Score - a.trio.stage1Score);
    const seenBaseAdded = new Set<string>();
    for (const item of rawTrios) {
      const formKey = `${item.addedNode.baseKey}|${item.addedNode.isShadow ? "S" : "N"}`;
      if (seenBaseAdded.has(formKey)) continue;
      seenBaseAdded.add(formKey);
      shortlistedTrios.push(item);
      if (shortlistedTrios.length >= 24) break;
    }
  }

  // Stage 2: Full Anti-Meta Parity (`8 leads x 3 conditional cores + Level 2B swap-catch`)
  const stage2Priors = { ...DEFAULT_COACH_OPPONENT_PRIORS, activeUserElo: userElo };
  const evaluated = shortlistedTrios.map(({ trio, addedNode }) => {
    const res = evaluateTrioDeepFogOfWar(trio, coreDistTarget, stage2Priors, true);
    const addedIdx = trio.slots.findIndex((s) => s.id === addedNode.id);
    const isOwned = Boolean(addedNode.builtPokemonId) || findMatchingBuiltPokemon(builtRoster, addedNode.name, normLeague).length > 0;
    const keyFlips = res.leadPlaybook
      .slice(0, 3)
      .map((lp) => `${lp.oppLead}: ${lp.action}${lp.pivotTarget ? `→${lp.pivotTarget}` : ""}`);
    return {
      id: trio.id,
      addedMember: addedNode.member,
      addedSlotRoleIndex: addedIdx >= 0 ? addedIdx : 2,
      orderedMembers: [trio.slots[0].member, trio.slots[1].member, trio.slots[2].member] as [TeamMember, TeamMember, TeamMember],
      archetype: trio.archetype,
      coreBr: res.sFinal,
      deltaCoreBr: baselineCoreBr !== null ? res.sFinal - baselineCoreBr : null,
      simEv: Math.round(res.evDeep),
      deltaSimEv: baselineSimEv !== null ? Math.round(res.evDeep) - baselineSimEv : null,
      simWinPct: res.simWinPct,
      deltaVsBestOwnedEv: null as number | null,
      isOwned,
      builtPokemonId: addedNode.builtPokemonId,
      isAltMoveset: addedNode.isAltMoveset,
      isBestBuddy: Boolean(addedNode.member.isBestBuddy),
      plusMoveName: addedNode.plusMoveName,
      synergyNote: `${trio.archetype} • ${addedNode.name} (${["Lead", "Safe Swap", "Closer"][addedIdx >= 0 ? addedIdx : 2]})`,
      keyFlips
    };
  });

  evaluated.sort((a, b) => b.coreBr - a.coreBr || b.simEv - a.simEv);
  const collapsedEvaluated: CoreCompleterOption[] = [];
  const seenCollapseKeys = new Set<string>();
  for (const e of evaluated) {
    const ck =
      locked.length >= 2
        ? extractBaseSpeciesKey(e.addedMember.name)
        : [...e.orderedMembers.map((m) => extractBaseSpeciesKey(m.name))].sort().join(",");
    if (seenCollapseKeys.has(ck)) continue;
    seenCollapseKeys.add(ck);
    collapsedEvaluated.push(e);
  }
  const bestOwnedOpt = collapsedEvaluated.find((e) => e.isOwned);
  const bestOwnedSimEv = bestOwnedOpt ? bestOwnedOpt.simEv : null;
  if (bestOwnedSimEv !== null) {
    for (const opt of collapsedEvaluated) {
      opt.deltaVsBestOwnedEv = opt.simEv - bestOwnedSimEv;
    }
  }

  const elapsedMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0);
  return {
    league: normLeague,
    targetMode: params.targetLens.mode,
    ownedOnly,
    baselineCoreBr,
    baselineSimEv,
    bestOwnedSimEv,
    elapsedMs,
    options: collapsedEvaluated.slice(0, 10)
  };
}
