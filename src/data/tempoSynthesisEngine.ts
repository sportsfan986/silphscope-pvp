/**
 * tempoSynthesisEngine.ts — Stage 1 Tempo-Curated Anti-Meta Synthesis (TS)
 *
 * Implements:
 * - 4-Tier empirical recency+ELO weighted meta marginals and joint opponent duo cores C_opp
 *   with N_eff / (N_eff + 25) cold-start shrinkage toward PvPoke Top-40 coverage pairs
 * - Min-Max Core-Breaker pre-filter S_CB(x) preserving top 18% niche breakers
 * - Buff-aware [P05, P95] Winsorized tempo scores Z'_beat, Z'_pace, Z'_bulk in [0, 1]
 * - Stage 1 alt-moveset gating (`allowAltMovesets = isProOrVip`) so Free/Supporter never get empty slots
 * - Hard trio validity constraints (dex uniqueness, Mega Edition allowMegas/requireMega, ML Lv 50 base)
 * - Shortlists top K = 4 trios per (archetype in ['ABC', 'ABB', 'DUO'], tempoSlot) for Stage 2 Turn Sim
 */

import {
  BuiltPokemonEntry,
  ChargedMove,
  FAST_MOVE_STATS,
  LIVE_RANKINGS_LIST,
  LIVE_RANKINGS_MAP,
  POKEMON_DATABASE,
  PokemonStats,
  TeamArchetype,
  TeamMember,
  TeamPreset,
  TempoSlotKind,
  computeEffectiveStatsForLeague,
  extractBaseSpeciesKey,
  findPokemonByName,
  getActiveGamemasterRevisionHash,
  getShadowEligibilityForMember,
  resolveMoveBuffEffect,
  getRecommendedMovesForPokemon,
  getTypeMultiplier,
  isMegaOrPrimalSpecies,
  isPoolDominatedOrIllegalAltChargedMove,
  isReturnMove,
  isShadowPokemonName,
  isSpeciesLegacyOrSpecialMove,
  lookupPokemonDex,
  normalizeLeagueName,
  resolveChargedMove,
  resolveEffectiveChargedMovePower,
  resolveLeagueTempoConfig,
  resolveMegaPlusMove,
  resolveMegaScaledMember,
  stripShadowPrefix,
  synthesizeFallbackMegaRankings,
  toShadowVariantName
} from "./pokemonDb";
import { findMatchingBuiltPokemon } from "./ivMatrixEngine";

export interface ShadowToggleMemberResult {
  member: TeamMember;
  moveAdjustedNote?: string;
  matchedBuiltEntry?: BuiltPokemonEntry;
}

export function buildShadowToggledMember(
  member: TeamMember,
  targetShadow: boolean,
  league: string,
  builtRoster?: BuiltPokemonEntry[]
): ShadowToggleMemberResult {
  const curShadow = isShadowPokemonName(member.name);
  if (
    curShadow === targetShadow &&
    !(targetShadow && (isReturnMove(member.chargedMove1) || isReturnMove(member.chargedMove2)))
  ) {
    return { member };
  }
  const elig = getShadowEligibilityForMember(member);
  if (!elig.eligible) {
    return { member };
  }
  const normLeague = normalizeLeagueName(league);
  const targetName = toShadowVariantName(member.name, targetShadow);
  const rec = getRecommendedMovesForPokemon(targetName, normLeague, member.ivs, Boolean(member.isBestBuddy));
  const cleanName = stripShadowPrefix(rec?.name || targetName);

  const ownedMatches = builtRoster?.length
    ? findMatchingBuiltPokemon(builtRoster, cleanName, normLeague, targetShadow)
    : [];
  const bestOwned =
    ownedMatches.length > 0
      ? [...ownedMatches].sort((a, b) => (b.cp || 0) - (a.cp || 0) || (b.updatedAt || 0) - (a.updatedAt || 0))[0]
      : undefined;

  const fast = bestOwned?.fastMove?.trim() || member.fastMove || rec?.fastMove || "Quick Attack";
  let c1 = bestOwned?.chargedMove1?.trim() || member.chargedMove1 || rec?.chargedMove1 || "Body Slam";
  let c2 = bestOwned?.chargedMove2?.trim() || member.chargedMove2 || rec?.chargedMove2 || "Surf";
  let moveAdjustedNote: string | undefined;

  if (targetShadow) {
    const dbEntry = findPokemonByName(cleanName, normLeague);
    const fallbackPool: string[] = [
      rec?.chargedMove1 || "",
      rec?.chargedMove2 || "",
      ...(dbEntry?.chargedMoves?.map((m) => m.name) || [])
    ].filter((nm) => Boolean(nm) && !isReturnMove(nm));
    if (isReturnMove(c1)) {
      const rep = fallbackPool.find((m) => m.toLowerCase() !== c2.toLowerCase()) || fallbackPool[0] || c2;
      moveAdjustedNote = `Return → ${rep} (Shadows cannot learn Return)`;
      c1 = rep;
    }
    if (isReturnMove(c2)) {
      const rep = fallbackPool.find((m) => m.toLowerCase() !== c1.toLowerCase()) || fallbackPool[0] || c1;
      moveAdjustedNote = moveAdjustedNote
        ? `${moveAdjustedNote}; Return → ${rep}`
        : `Return → ${rep} (Shadows cannot learn Return)`;
      c2 = rep;
    }
  }

  const ivsToUse = bestOwned?.ivs?.trim() || member.ivs;
  const bbToUse = bestOwned !== undefined ? Boolean(bestOwned.isBestBuddy) : Boolean(member.isBestBuddy);
  const displayName = targetShadow ? `Shadow ${cleanName}` : cleanName;
  const scaled = resolveMegaScaledMember(
    {
      ...member,
      name: displayName,
      cp: bestOwned && bestOwned.cp >= 100 ? bestOwned.cp : member.cp,
      fastMove: fast,
      chargedMove1: c1,
      chargedMove2: c2,
      ivs: ivsToUse,
      isBestBuddy: bbToUse,
      builtPokemonId: bestOwned?.id
    },
    normLeague,
    { useRaidHundoMegaIv: false, isBestBuddy: bbToUse }
  );
  return {
    member: {
      ...scaled,
      name: displayName,
      builtPokemonId: bestOwned?.id
    },
    moveAdjustedNote,
    matchedBuiltEntry: bestOwned
  };
}

export function withToggledShadowMask(
  team: TeamPreset,
  mask: number,
  leagueOverride?: string,
  builtRoster?: BuiltPokemonEntry[]
): TeamPreset {
  const league = (leagueOverride || team.league || "GREAT LEAGUE").trim() || "GREAT LEAGUE";
  const nextPokemon = team.pokemon.map((slot, idx) => {
    if (idx >= 3) return slot;
    const wantShadow = ((mask >> idx) & 1) === 1;
    return buildShadowToggledMember(slot, wantShadow, league, builtRoster).member;
  });
  return {
    ...team,
    pokemon: nextPokemon,
    updatedAt: Date.now()
  };
}

export interface TempoBattleLogEntry {
  league?: string;
  opponents?: string[];
  timestampMs?: number;
  userElo?: number | null;
}
import {
  evaluateDiscreteShieldBattleRating,
  getAvailableMovePoolForPokemon
} from "./combatSimulator";

export interface WeightedCoreTarget {
  oppA: string;
  oppB: string;
  weight: number;
}

export interface MetaTargetWeight {
  name: string;
  weight: number;
  roleLeadWeight: number;
  roleSwapWeight: number;
  roleCloserWeight: number;
  rank: number;
}

export type SpeciesMetaTier = "STAPLE" | "BREAKER" | "SPICE";

export interface Stage1CandidateNode {
  id: string;
  name: string;
  baseKey: string;
  dex: number;
  isMega: boolean;
  isShadow: boolean;
  isAltMoveset: boolean;
  isSpiceTechMoveset: boolean;
  dropsLegacyMove: boolean;
  addsHeavySelfDebuff: boolean;
  deltaEvVsStd: number;
  maxCounterFlipGain: number;
  builtPokemonId?: string;
  isLegacyUpgradeTarget: boolean;
  isMlSubCapFiller: boolean;
  apexSiblingStdNodeId?: string;
  metaRank: number;
  metaTier: SpeciesMetaTier;
  standardFastMove: string;
  standardCharged1: string;
  standardCharged2: string;
  member: TeamMember;
  stats: PokemonStats;
  plusMoveName: string | null;
  zBeatRaw: number;
  zPaceRaw: number;
  zBulkRaw: number;
  zBeat: number;
  zPace: number;
  zBulk: number;
  effBulkProd: number;
  bulkRatio: number;
  sCb: number;
  metaEv1v1: number;
  ratingsByTarget: Map<string, { r00: number; r11: number; r22: number; r10: number; r01: number }>;
  types: string[];
  weaknesses: Set<string>;
}

export interface Stage1ShortlistTrio {
  id: string;
  archetype: TeamArchetype;
  tempoSlot: TempoSlotKind;
  league: string;
  slots: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode];
  stage1Score: number;
  zBeat: number;
  zPace: number;
  zBulk: number;
  leadEv: number;
  swapEv: number;
  closerEv: number;
}

export interface EmpiricalCoreDistribution {
  metaTargets: MetaTargetWeight[];
  top25Cores: WeightedCoreTarget[];
  nEff: number;
  alpha: number;
}

export interface CoachLeagueBacklinePriorsLike {
  byLead?: Record<string, Array<{ sp: string; w: number; n: number }>>;
  byPair?: Record<string, Array<{ sp: string; w: number; n: number }>>;
  battles?: number;
}

export interface Stage1SynthesisInput {
  league: string;
  isProOrVip: boolean;
  useRaidHundoMegaIv?: boolean;
  featuredPokemon?: string[];
  metaTargets: MetaTargetWeight[];
  battleLogs?: TempoBattleLogEntry[];
  activeUserElo?: number;
  archetypes?: TeamArchetype[];
  candidatePoolLimit?: number;
  shortlistPerSlot?: number;
  builtRoster?: BuiltPokemonEntry[];
  coachBacklinePriors?: CoachLeagueBacklinePriorsLike | null;
}

const DEFENSIVE_CHECK_TYPES: string[] = [
  "normal", "fire", "water", "electric", "grass", "ice", "fighting",
  "poison", "ground", "flying", "psychic", "bug", "rock", "ghost",
  "dragon", "dark", "steel", "fairy"
];

function computeTypeWeaknesses(types: string[]): Set<string> {
  const out = new Set<string>();
  for (const atkType of DEFENSIVE_CHECK_TYPES) {
    if (getTypeMultiplier(atkType, types) > 1.05) {
      out.add(atkType);
    }
  }
  return out;
}

export function getCanonicalDex(name: string, stats?: PokemonStats): number {
  const fromLookup = lookupPokemonDex(name);
  if (fromLookup && fromLookup > 0) return fromLookup;
  if (stats?.dex && stats.dex > 0) return stats.dex;
  if (stats?.speciesId) {
    const fromId = lookupPokemonDex(stats.speciesId);
    if (fromId && fromId > 0) return fromId;
  }
  const clean = extractBaseSpeciesKey(name, stats?.speciesId, stats?.baseSpecies);
  let h = 0;
  for (let i = 0; i < clean.length; i++) {
    h = ((h << 5) - h + clean.charCodeAt(i)) | 0;
  }
  return 10000 + Math.abs(h % 90000);
}

/**
 * Computes empirical joint opponent duo pairs P_emp(m_i, m_j) from 4-tier ELO & recency-weighted
 * battle logs and blends with synthetic PvPoke Top-40 coverage cores using alpha = N_eff / (N_eff + 25).
 */
export function buildEmpiricalCoreDistribution(
  league: string,
  metaTargets: MetaTargetWeight[],
  battleLogs: TempoBattleLogEntry[] = [],
  activeUserElo: number = 2200,
  coachBacklinePriors?: CoachLeagueBacklinePriorsLike | null
): EmpiricalCoreDistribution {
  const normLeague = normalizeLeagueName(league);
  const nowMs = Date.now();
  const halfLifeMs = 14 * 86400_000;
  const eloSigma = 350;

  const pairWeights = new Map<string, number>();
  let nEff = 0;

  const canonCache = new Map<string, string>();
  const resolveCanon = (raw: string): string => {
    const k = (raw || "").trim().toLowerCase();
    const hit = canonCache.get(k);
    if (hit) return hit;
    const rec = getRecommendedMovesForPokemon(raw, normLeague);
    const res = rec?.name || raw.trim();
    canonCache.set(k, res);
    return res;
  };

  for (const log of battleLogs) {
    if (!log || normalizeLeagueName(log.league || "GREAT LEAGUE") !== normLeague) continue;
    const opps = Array.isArray(log.opponents) ? log.opponents.filter((s: string) => s && s !== "Unknown" && s !== "Waiting...") : [];
    if (opps.length < 2) continue;

    const ageMs = Math.max(0, nowMs - (log.timestampMs || nowMs));
    const wRecency = Math.exp(-Math.LN2 * (ageMs / halfLifeMs));
    const logElo = typeof log.userElo === "number" && log.userElo > 500 ? log.userElo : activeUserElo;
    const eloDiff = logElo - activeUserElo;
    const wElo = Math.exp(-(eloDiff * eloDiff) / (2 * eloSigma * eloSigma));
    const w = wRecency * wElo;
    if (w <= 1e-4) continue;
    nEff += w;

    const uniqueCanon: string[] = [];
    for (const rawOpp of opps) {
      const canon = resolveCanon(rawOpp);
      if (!uniqueCanon.includes(canon)) uniqueCanon.push(canon);
    }
    for (let i = 0; i < uniqueCanon.length; i++) {
      for (let j = i + 1; j < uniqueCanon.length; j++) {
        const a = uniqueCanon[i];
        const b = uniqueCanon[j];
        const key = a <= b ? `${a}||${b}` : `${b}||${a}`;
        pairWeights.set(key, (pairWeights.get(key) || 0) + w);
      }
    }
  }

  // Blend global AI Coach telemetry backlineCoOccurrence priors alongside personal logs
  if (coachBacklinePriors) {
    let telemetryMass = 0;
    const addPriorPair = (rawA: string, rawB: string, pw: number) => {
      if (!rawA || !rawB || pw <= 0) return;
      const ca = resolveCanon(rawA);
      const cb = resolveCanon(rawB);
      if (!ca || !cb || ca === cb) return;
      const key = ca <= cb ? `${ca}||${cb}` : `${cb}||${ca}`;
      pairWeights.set(key, (pairWeights.get(key) || 0) + pw);
      telemetryMass += pw;
    };
    if (coachBacklinePriors.byLead) {
      for (const [leadKey, entries] of Object.entries(coachBacklinePriors.byLead)) {
        for (const e of entries || []) {
          addPriorPair(leadKey, e.sp, e.w * Math.max(1, e.n) * 0.28);
        }
      }
    }
    if (coachBacklinePriors.byPair) {
      for (const [pairKey, entries] of Object.entries(coachBacklinePriors.byPair)) {
        const [lKey, sKey] = pairKey.split("|");
        for (const e of entries || []) {
          const pw = e.w * Math.max(1, e.n) * 0.25;
          if (lKey) addPriorPair(lKey, e.sp, pw);
          if (sKey) addPriorPair(sKey, e.sp, pw);
        }
      }
    }
    if (telemetryMass > 0) {
      nEff += Math.min(22, (coachBacklinePriors.battles || 0) * 0.22);
    }
  }

  // Normalize empirical pairs
  const empTotal = Array.from(pairWeights.values()).reduce((s, v) => s + v, 0);
  const empMap = new Map<string, number>();
  if (empTotal > 0) {
    for (const [k, v] of pairWeights.entries()) {
      empMap.set(k, v / empTotal);
    }
  }

  // Synthetic prior from Top-40 meta usage & type complementarity
  const top40 = metaTargets.slice(0, 40);
  const synRaw = new Map<string, number>();
  let synSum = 0;
  for (let i = 0; i < top40.length; i++) {
    for (let j = i + 1; j < top40.length; j++) {
      const a = top40[i];
      const b = top40[j];
      const key = a.name <= b.name ? `${a.name}||${b.name}` : `${b.name}||${a.name}`;
      const wPair = Math.max(0.0001, a.weight * b.weight);
      synRaw.set(key, wPair);
      synSum += wPair;
    }
  }

  const alpha = nEff / (nEff + 25);
  const blendedPairs: WeightedCoreTarget[] = [];
  const allKeys = new Set<string>([...empMap.keys(), ...synRaw.keys()]);
  for (const key of allKeys) {
    const pEmp = empMap.get(key) || 0;
    const pSyn = synSum > 0 ? (synRaw.get(key) || 0) / synSum : 0;
    const p = alpha * pEmp + (1 - alpha) * pSyn;
    if (p <= 0) continue;
    const [oppA, oppB] = key.split("||");
    if (oppA && oppB && oppA !== oppB) {
      blendedPairs.push({ oppA, oppB, weight: p });
    }
  }

  blendedPairs.sort((a, b) => b.weight - a.weight);
  const top25 = blendedPairs.slice(0, 25);
  const topSum = top25.reduce((s, c) => s + c.weight, 0);
  if (topSum > 0) {
    for (const c of top25) c.weight /= topSum;
  }

  return {
    metaTargets,
    top25Cores: top25,
    nEff,
    alpha
  };
}

/**
 * Resolves species-scoped stats including explicit fastMove / chargedMove1 / chargedMove2.
 */
function buildSpeciesStatsWithMoves(
  name: string,
  league: string,
  member: TeamMember
): PokemonStats {
  const base = findPokemonByName(name, league) || Object.values(POKEMON_DATABASE)[0];
  const isShadow =
    name.trim().toLowerCase().startsWith("shadow ") ||
    name.trim().toLowerCase().includes("(shadow)");
  const scaled = computeEffectiveStatsForLeague(
    base,
    league,
    member.cp > 0 ? member.cp : undefined,
    member.ivs,
    isShadow,
    Boolean(member.isBestBuddy)
  );
  const fastName = member.fastMove || scaled.defaultFastMove.name;
  const fmStats = FAST_MOVE_STATS[fastName.toLowerCase()] || scaled.defaultFastMove;
  const c1Stats: ChargedMove = member.chargedMove1
    ? resolveChargedMove(member.chargedMove1, scaled.types[0])
    : scaled.chargedMoves[0] || resolveChargedMove("Body Slam", "normal");
  const c2Stats: ChargedMove = member.chargedMove2
    ? resolveChargedMove(member.chargedMove2, scaled.types[0])
    : scaled.chargedMoves[1] || c1Stats;

  return {
    ...scaled,
    name: member.name,
    defaultFastMove: fmStats,
    chargedMoves: [c1Stats, c2Stats]
  };
}

/**
 * Computes raw buff-aware Tempo dimensions: Beatdown, Pace & Shield-Breaker, High-Bulk Anchor.
 */
function computeRawTempoMetrics(
  stats: PokemonStats,
  member: TeamMember,
  plusMoveName: string | null
): { zBeatRaw: number; zPaceRaw: number; zBulkRaw: number } {
  const fm = stats.defaultFastMove;
  const turns = Math.max(1, fm.turns || 2);
  const stabFast = stats.types.includes(fm.type) ? 1.2 : 1.0;
  const shadowMult = member.name.toLowerCase().startsWith("shadow ") ? 1.2 : 1.0;
  const shadowDefMult = member.name.toLowerCase().startsWith("shadow ") ? 0.8333333 : 1.0;

  const fastDpt = (fm.power * stabFast * shadowMult) / turns;
  const fastEpt = fm.energyGain / turns;

  // Charged moves (plus optional Move+ Lv4)
  const cMoves = [...stats.chargedMoves.slice(0, 2)];
  if (plusMoveName) {
    const pMove = resolveChargedMove(plusMoveName, stats.types[0]);
    const effPwr = resolveEffectiveChargedMovePower(pMove.power, plusMoveName, member.plusMoveLevel ?? 4);
    cMoves.push({ ...pMove, power: effPwr });
  }

  let bestDpe = 1.0;
  let fastestCycleTurns = 30;
  let fastSelfAtkBuff = 0;
  let pierceScore = 0;

  for (const cm of cMoves) {
    if (!cm) continue;
    const eCost = Math.max(35, cm.energyCost || 50);
    const stabC = stats.types.includes(cm.type) ? 1.2 : 1.0;
    const effP = resolveEffectiveChargedMovePower(cm.power, cm.name, member.plusMoveLevel ?? 4);
    const dpe = (effP * stabC * shadowMult) / eCost;
    if (dpe > bestDpe) bestDpe = dpe;

    const cycleFastCount = Math.ceil(eCost / Math.max(1, fm.energyGain));
    const cycleTurns = cycleFastCount * turns;
    if (cycleTurns < fastestCycleTurns) fastestCycleTurns = cycleTurns;

    const buff = resolveMoveBuffEffect(cm.name);
    if (buff) {
      const chance = Math.max(0, Math.min(1, buff.chance));
      if (buff.selfAtkDelta > 0) fastSelfAtkBuff += buff.selfAtkDelta * chance;
      if (buff.oppDefDelta < 0) {
        pierceScore += Math.abs(buff.oppDefDelta) * chance * (12 / Math.max(8, cycleTurns));
      }
      if (buff.selfAtkDelta > 0 || buff.oppAtkDelta < 0 || buff.selfDefDelta > 0) {
        pierceScore += (Math.max(0, buff.selfAtkDelta) + Math.max(0, -buff.oppAtkDelta) * 0.8) * chance;
      }
    }
  }

  const effAtk = stats.baseStats.atk * shadowMult;
  const effDef = stats.baseStats.def * shadowDefMult;
  const effHp = stats.baseStats.hp;

  // Fast-Move Beatdown: rewards high DPT, atk-stat scaling, self-atk snowball, and punishing fast farm-down
  const zBeatRaw = (fastDpt * (effAtk / 135) * (1 + 0.14 * fastSelfAtkBuff)) / Math.max(0.75, 1.0 + fastEpt * 0.06);

  // Pace & Shield-Breaker: rewards high EPT, fast first charge cycle, efficient DPE, and buff/debuff pressure
  const paceCycleFactor = 18 / Math.max(6, fastestCycleTurns);
  const zPaceRaw = fastEpt * 0.52 + paceCycleFactor * 1.15 + bestDpe * 0.45 + pierceScore * 0.55;

  // High-Bulk Anchor: rewards stat product^(1/3) + defensive buff/debuff mitigation
  let bulkBuffMult = 1.0;
  for (const cm of cMoves) {
    const buff = resolveMoveBuffEffect(cm?.name || "");
    if (buff) {
      const ch = Math.max(0, Math.min(1, buff.chance));
      bulkBuffMult += (Math.max(0, buff.selfDefDelta) * 0.11 + Math.max(0, -buff.oppAtkDelta) * 0.12) * ch;
    }
  }
  const zBulkRaw = Math.cbrt(Math.max(1000, effAtk * effDef * effHp)) * bulkBuffMult;

  return { zBeatRaw, zPaceRaw, zBulkRaw };
}

function winsorizedNormalizePool(values: number[]): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const p05 = sorted[Math.floor((sorted.length - 1) * 0.05)] ?? sorted[0];
  const p95 = sorted[Math.floor((sorted.length - 1) * 0.95)] ?? sorted[sorted.length - 1];
  const span = Math.max(1e-6, p95 - p05);
  return values.map((v) => Math.max(0, Math.min(1, (v - p05) / span)));
}

export interface Stage1ProgressEvent {
  subPhase: "pool" | "shortlist";
  current: number;
  total: number;
  detail: string;
}

/**
 * Generates candidate pool (Stage 1) with Guardrail #2 (`allowAltMovesets = isProOrVip` strictly enforced here).
 */
export function* buildStage1CandidatePoolGen(input: Stage1SynthesisInput): Generator<
  Stage1ProgressEvent,
  {
    nodes: Stage1CandidateNode[];
    coreDist: EmpiricalCoreDistribution;
    gmHash: string;
  },
  void
> {
  const tempoCfg = resolveLeagueTempoConfig(input.league);
  const normLeague = tempoCfg.league;
  const allowAltMovesets = Boolean(input.isProOrVip);
  const useRaidHundo = Boolean(input.useRaidHundoMegaIv);
  const poolCap = Math.max(40, Math.min(110, input.candidatePoolLimit ?? 84));
  const isMl = tempoCfg.isMasterLeague || tempoCfg.cpCap >= 10000;
  const gmHash = getActiveGamemasterRevisionHash();

  let rankingList = LIVE_RANKINGS_LIST[normLeague] || LIVE_RANKINGS_LIST[normLeague.toUpperCase()] || [];
  if (rankingList.length === 0 && tempoCfg.allowMegas && tempoCfg.cpCap < 10000) {
    rankingList = synthesizeFallbackMegaRankings(normLeague);
  }

  const baseSpeciesNames = new Set<string>();
  const metaRankByName = new Map<string, number>();
  const recordRank = (canonName: string, rankVal: number) => {
    const k = canonName.toLowerCase();
    const prev = metaRankByName.get(k);
    if (prev === undefined || rankVal < prev) metaRankByName.set(k, rankVal);
  };
  const addSpeciesCandidate = (rawName: string, rankHint?: number) => {
    const rec = getRecommendedMovesForPokemon(rawName, normLeague);
    if (!rec) return;
    const megaFlag = isMegaOrPrimalSpecies(rec.name);
    if (megaFlag && !tempoCfg.allowMegas) return;
    baseSpeciesNames.add(rec.name);
    if (rankHint !== undefined) recordRank(rec.name, rankHint);
  };

  const speciesById = new Map<string, PokemonStats>();
  for (const p of Object.values(POKEMON_DATABASE)) {
    speciesById.set(p.speciesId.toLowerCase(), p);
  }
  const hasZygCompleteRank = rankingList.some((x) => x.speciesId.toLowerCase() === "zygarde_complete");
  const liveMapNorm = LIVE_RANKINGS_MAP[normLeague] || LIVE_RANKINGS_MAP[normLeague.toUpperCase()];
  rankingList.slice(0, 95).forEach((r, idx) => {
    const sid = r.speciesId.toLowerCase();
    const isShad = sid.endsWith("_shadow");
    const baseSid = sid.replace(/_shadow$/, "");
    if (tempoCfg.cpCap > 1500 && (baseSid === "zygarde" || baseSid === "zygarde_50" || baseSid === "zygarde_10")) {
      if (baseSid === "zygarde" && !hasZygCompleteRank) {
        addSpeciesCandidate("Zygarde (Complete)", idx + 1);
      }
      return;
    }
    const dbMatch = speciesById.get(sid) || speciesById.get(baseSid);
    if (dbMatch) {
      const canonName =
        isShad && !dbMatch.name.toLowerCase().startsWith("shadow ")
          ? `Shadow ${dbMatch.name}`
          : dbMatch.name;
      addSpeciesCandidate(canonName, idx + 1);
    } else {
      const fallbackName = isShad ? `Shadow ${baseSid.replace(/_/g, " ")}` : baseSid.replace(/_/g, " ");
      addSpeciesCandidate(fallbackName, idx + 1);
    }
  });
  input.metaTargets.slice(0, 85).forEach((t, idx) => {
    const cleanT = (t.name || "").replace(/^Shadow\s+/i, "").trim();
    const targetName = tempoCfg.cpCap > 1500 && /^zygarde(?:\s|\(|_|$)/i.test(cleanT) ? "Zygarde (Complete)" : t.name;
    addSpeciesCandidate(targetName, Math.min(t.rank || idx + 1, idx + 1));
  });
  // Dual-form Shadow/Normal sibling seeding for top Shadow-eligible species
  let dualSeeded = 0;
  for (const existingName of Array.from(baseSpeciesNames)) {
    if (dualSeeded >= 25) break;
    const isShad = isShadowPokemonName(existingName);
    const siblingName = toShadowVariantName(existingName, !isShad);
    if (baseSpeciesNames.has(siblingName)) continue;
    const elig = getShadowEligibilityForMember({
      id: "seed-check",
      name: existingName,
      cp: 1500,
      fastMove: "",
      chargedMove1: "",
      chargedMove2: ""
    });
    if (!elig.eligible) continue;
    const dbSib = findPokemonByName(stripShadowPrefix(siblingName), normLeague);
    const sibId = dbSib
      ? !isShad
        ? `${dbSib.speciesId.toLowerCase().replace(/_shadow$/, "")}_shadow`
        : dbSib.speciesId.toLowerCase().replace(/_shadow$/, "")
      : "";
    const sibEntry = sibId ? liveMapNorm?.get(sibId) : undefined;
    const ownedSib = input.builtRoster?.length
      ? findMatchingBuiltPokemon(input.builtRoster, siblingName, normLeague, !isShad).length > 0
      : false;
    if ((sibEntry && (sibEntry.rank ?? 999) <= 200) || ownedSib) {
      addSpeciesCandidate(siblingName, sibEntry?.rank);
      dualSeeded++;
    }
  }
  if (Array.isArray(input.featuredPokemon)) {
    for (const f of input.featuredPokemon) addSpeciesCandidate(f);
  }
  if (tempoCfg.allowMegas) {
    for (const p of Object.values(POKEMON_DATABASE)) {
      if (isMegaOrPrimalSpecies(p.name)) addSpeciesCandidate(p.name);
    }
  }

  const coreDist = buildEmpiricalCoreDistribution(
    normLeague,
    input.metaTargets,
    input.battleLogs || [],
    input.activeUserElo ?? 2200,
    input.coachBacklinePriors
  );

  // Pre-build opponent stats lookup
  const oppStatsMap = new Map<string, { stats: PokemonStats; isShadow: boolean; member: TeamMember }>();
  for (const tgt of input.metaTargets.slice(0, 40)) {
    const rec = getRecommendedMovesForPokemon(tgt.name, normLeague);
    if (!rec) continue;
    const scaled = resolveMegaScaledMember(
      {
        id: `opp-${tgt.name}`,
        name: rec.name,
        cp: rec.cp,
        fastMove: rec.fastMove,
        chargedMove1: rec.chargedMove1,
        chargedMove2: rec.chargedMove2,
        ivs: rec.defaultIvs
      },
      normLeague,
      { useRaidHundoMegaIv: false, isBestBuddy: false }
    );
    const stats = buildSpeciesStatsWithMoves(rec.name, normLeague, scaled);
    oppStatsMap.set(tgt.name, {
      stats,
      isShadow: rec.name.toLowerCase().startsWith("shadow "),
      member: scaled
    });
  }

  const expandedNodes: Stage1CandidateNode[] = [];
  const baseSpeciesList = Array.from(baseSpeciesNames);
  const totalBaseSpecies = baseSpeciesList.length;
  yield {
    subPhase: "pool",
    current: 0,
    total: totalBaseSpecies,
    detail: `Evaluating Moveset Variants (0/${totalBaseSpecies} species)...`
  };
  for (let spIdx = 0; spIdx < totalBaseSpecies; spIdx++) {
    const speciesName = baseSpeciesList[spIdx];
    yield {
      subPhase: "pool",
      current: spIdx + 1,
      total: totalBaseSpecies,
      detail: `Evaluating Moveset Variants (${spIdx + 1}/${totalBaseSpecies} species · ${expandedNodes.length} variants)`
    };
    const rec = getRecommendedMovesForPokemon(speciesName, normLeague);
    if (!rec) continue;
    const rawEntry = findPokemonByName(rec.name);
    if (!rawEntry) continue;
    const isMega = isMegaOrPrimalSpecies(rec.name);
    const isShadow = rec.name.toLowerCase().startsWith("shadow ");
    const baseKey = extractBaseSpeciesKey(rec.name, rawEntry.speciesId, rawEntry.baseSpecies);
    const dex = getCanonicalDex(rec.name, rawEntry);
    const plusMoveName = isMega ? resolveMegaPlusMove(rec.name, normLeague) : null;

    const ownedMatches = input.builtRoster?.length
      ? findMatchingBuiltPokemon(input.builtRoster, rec.name, normLeague)
      : [];
    const bestOwned = ownedMatches.length > 0
      ? [...ownedMatches].sort((a, b) => (b.cp || 0) - (a.cp || 0) || (b.updatedAt || 0) - (a.updatedAt || 0))[0]
      : undefined;

    // ML uses strict Level 50 base before Best Buddy Analyzer runs in Stage 2
    const scaledStd = resolveMegaScaledMember(
      {
        id: `${baseKey}-std`,
        name: rec.name,
        cp: bestOwned && tempoCfg.cpCap < 10000 ? bestOwned.cp : rec.cp,
        fastMove: rec.fastMove,
        chargedMove1: rec.chargedMove1,
        chargedMove2: rec.chargedMove2,
        ivs: bestOwned?.ivs || (tempoCfg.isMasterLeague ? "15/15/15" : rec.defaultIvs),
        isBestBuddy: false,
        plusMoveLevel: plusMoveName ? 4 : undefined,
        builtPokemonId: bestOwned?.id
      },
      normLeague,
      { useRaidHundoMegaIv: useRaidHundo, isBestBuddy: false }
    );
    if (tempoCfg.cpCap < 10000 && scaledStd.cp > tempoCfg.cpCap) continue;
    if (tempoCfg.cpCap < 10000 && scaledStd.cp < Math.round(tempoCfg.cpCap * 0.72)) continue;

    const pool = getAvailableMovePoolForPokemon(rec.name, normLeague);
    const stdLegacyMoves = [scaledStd.fastMove, scaledStd.chargedMove1, scaledStd.chargedMove2]
      .filter((mv) => isSpeciesLegacyOrSpecialMove(rec.name, mv))
      .map((mv) => mv.replace(/\*/g, "").trim().toLowerCase());
    const ownsAllStdLegacy =
      stdLegacyMoves.length === 0 ||
      !bestOwned ||
      stdLegacyMoves.every((lm) =>
        ownedMatches.some((om) =>
          [om.fastMove, om.chargedMove1, om.chargedMove2].some(
            (m) => (m || "").replace(/\*/g, "").trim().toLowerCase() === lm
          )
        )
      );

    let baselineFast = scaledStd.fastMove;
    let baselineC1 = scaledStd.chargedMove1;
    let baselineC2 = scaledStd.chargedMove2;
    const baselineBuiltId = bestOwned?.id;

    if (!ownsAllStdLegacy && bestOwned) {
      const nonLegFast =
        pool.fastMoves.find((f) => !isSpeciesLegacyOrSpecialMove(rec.name, f.name))?.name ||
        (!isSpeciesLegacyOrSpecialMove(rec.name, scaledStd.fastMove) ? scaledStd.fastMove : pool.fastMoves[0]?.name) ||
        scaledStd.fastMove;
      const nonLegCharged = pool.chargedMoves.filter((c) => !isSpeciesLegacyOrSpecialMove(rec.name, c.name));
      const nonLegBait =
        [...nonLegCharged].sort((a, b) => a.energyCost - b.energyCost || b.power - a.power)[0]?.name ||
        (!isSpeciesLegacyOrSpecialMove(rec.name, scaledStd.chargedMove1) ? scaledStd.chargedMove1 : scaledStd.chargedMove2);
      const nonLegNuke =
        [...nonLegCharged]
          .filter((c) => c.name.toLowerCase() !== nonLegBait.toLowerCase())
          .sort((a, b) => (b.power / Math.max(35, b.energyCost)) - (a.power / Math.max(35, a.energyCost)))[0]?.name ||
        nonLegBait;
      baselineFast = nonLegFast;
      baselineC1 = nonLegBait;
      baselineC2 = nonLegNuke;
    }

    const movesetVariants: Array<{
      suffix: string;
      fast: string;
      c1: string;
      c2: string;
      isAlt: boolean;
      isSpiceTech: boolean;
      isLegacyUpgrade: boolean;
      builtId?: string;
    }> = [
      {
        suffix: "std",
        fast: baselineFast,
        c1: baselineC1,
        c2: baselineC2,
        isAlt: false,
        isSpiceTech: false,
        isLegacyUpgrade: false,
        builtId: baselineBuiltId
      }
    ];
    if (!ownsAllStdLegacy && bestOwned) {
      movesetVariants.push({
        suffix: "leg-upg",
        fast: scaledStd.fastMove,
        c1: scaledStd.chargedMove1,
        c2: scaledStd.chargedMove2,
        isAlt: false,
        isSpiceTech: false,
        isLegacyUpgrade: true,
        builtId: undefined
      });
    }

    // GUARDRAIL #2: Enforce allowAltMovesets directly in Stage 1 expansion!
    if (allowAltMovesets) {
      const seenCombo = new Set<string>(
        movesetVariants.map((mv) => `${mv.fast}|${mv.c1}|${mv.c2}`.toLowerCase())
      );
      const c1Obj = resolveChargedMove(baselineC1, rawEntry.types[0]);
      const c2Obj = resolveChargedMove(baselineC2, rawEntry.types[0]);
      const c1Type = c1Obj.type;
      const c2Type = c2Obj.type;
      let altAdded = 0;

      for (const altFast of pool.fastMoves.slice(0, 2)) {
        if (altAdded >= 1) break;
        const fastNm = altFast.name;
        if (fastNm.toLowerCase() !== baselineFast.toLowerCase()) {
          const combo = `${fastNm}|${baselineC1}|${baselineC2}`.toLowerCase();
          if (!seenCombo.has(combo)) {
            seenCombo.add(combo);
            movesetVariants.push({
              suffix: `altF${altAdded + 1}`,
              fast: fastNm,
              c1: baselineC1,
              c2: baselineC2,
              isAlt: true,
              isSpiceTech: false,
              isLegacyUpgrade: false,
              builtId: baselineBuiltId
            });
            altAdded++;
          }
        }
      }

      // Filter out dominated / illegal charged moves (e.g. Twister vs Outrage, non-recommended Return)
      const allChargedNames = pool.chargedMoves.map((cm) => cm.name);
      const recChargedNames = [rec.chargedMove1, rec.chargedMove2];
      const eligibleChargedPool = pool.chargedMoves.filter(
        (cm) =>
          !isPoolDominatedOrIllegalAltChargedMove(
            cm.name,
            allChargedNames,
            recChargedNames,
            rawEntry.types,
            tempoCfg.cpCap
          )
      );
      const remainingCharged = eligibleChargedPool
        .filter(
          (altC) =>
            altC.name.toLowerCase() !== baselineC1.toLowerCase() &&
            altC.name.toLowerCase() !== baselineC2.toLowerCase()
        )
        .sort((a, b) => {
          const aNewType = a.type !== c1Type && a.type !== c2Type ? 1 : 0;
          const bNewType = b.type !== c1Type && b.type !== c2Type ? 1 : 0;
          if (bNewType !== aNewType) return bNewType - aNewType;
          return (b.power / Math.max(35, b.energyCost)) - (a.power / Math.max(35, a.energyCost));
        });
      const c1IsLegacy = isSpeciesLegacyOrSpecialMove(rec.name, baselineC1);
      const c2IsLegacy = isSpeciesLegacyOrSpecialMove(rec.name, baselineC2);
      const c1Energy = c1Obj.energyCost || 50;
      const c2Energy = c2Obj.energyCost || 50;

      for (const altC of remainingCharged.slice(0, 3)) {
        if (altAdded >= 3) break;
        const cNm = altC.name;
        const altEnergy = altC.energyCost || 50;
        let replaceSlot2: boolean;
        if (c1IsLegacy && !c2IsLegacy) {
          replaceSlot2 = !(altEnergy <= 45 && c1Energy >= 55 && c2Energy >= 55);
        } else if (c2IsLegacy && !c1IsLegacy) {
          replaceSlot2 = c1Energy <= 45 && altEnergy >= 55;
        } else {
          replaceSlot2 = c2Energy >= c1Energy;
        }
        const nextC1 = replaceSlot2 ? baselineC1 : cNm;
        const nextC2 = replaceSlot2 ? cNm : baselineC2;
        const combo = `${baselineFast}|${nextC1}|${nextC2}`.toLowerCase();
        if (!seenCombo.has(combo)) {
          seenCombo.add(combo);
          movesetVariants.push({
            suffix: `altC${altAdded + 1}`,
            fast: baselineFast,
            c1: nextC1,
            c2: nextC2,
            isAlt: true,
            isSpiceTech: false,
            isLegacyUpgrade: false,
            builtId: baselineBuiltId
          });
          altAdded++;
        }
      }

      // 2-move non-legacy surprise coverage pair (e.g., Aqua Tail + Fire Blast, Iron Head + Outrage) for #5 Spice
      const nonLegacyPool = eligibleChargedPool.filter((cm) => !isSpeciesLegacyOrSpecialMove(rec.name, cm.name));
      const offBaselineNonLegacy = nonLegacyPool
        .filter(
          (cm) =>
            cm.name.toLowerCase() !== baselineC1.toLowerCase() &&
            cm.name.toLowerCase() !== baselineC2.toLowerCase()
        )
        .sort((a, b) => {
          const aNewType = a.type !== c1Type && a.type !== c2Type ? 1 : 0;
          const bNewType = b.type !== c1Type && b.type !== c2Type ? 1 : 0;
          if (bNewType !== aNewType) return bNewType - aNewType;
          return b.power / Math.max(35, b.energyCost || 50) - a.power / Math.max(35, a.energyCost || 50);
        });
      const closerSearchPool = offBaselineNonLegacy.length > 0 ? offBaselineNonLegacy : nonLegacyPool;
      for (const surpriseCloser of closerSearchPool) {
        const baitCandidates = nonLegacyPool
          .filter(
            (cm) =>
              cm.name.toLowerCase() !== surpriseCloser.name.toLowerCase() &&
              cm.type.toLowerCase() !== surpriseCloser.type.toLowerCase() &&
              (cm.energyCost || 50) <= 55
          )
          .sort((a, b) => {
            const aStab = rawEntry.types.some((t) => t.toLowerCase() === a.type.toLowerCase()) ? 0.3 : 0.0;
            const bStab = rawEntry.types.some((t) => t.toLowerCase() === b.type.toLowerCase()) ? 0.3 : 0.0;
            const aScore =
              aStab +
              (55 - (a.energyCost || 50)) * 0.025 +
              (a.power / Math.max(35, a.energyCost || 50)) * 0.35;
            const bScore =
              bStab +
              (55 - (b.energyCost || 50)) * 0.025 +
              (b.power / Math.max(35, b.energyCost || 50)) * 0.35;
            return bScore - aScore;
          });
        let addedSpiceTech = false;
        for (const baitPartner of baitCandidates) {
          const combo = `${baselineFast}|${baitPartner.name}|${surpriseCloser.name}`.toLowerCase();
          const revCombo = `${baselineFast}|${surpriseCloser.name}|${baitPartner.name}`.toLowerCase();
          if (!seenCombo.has(combo) && !seenCombo.has(revCombo)) {
            seenCombo.add(combo);
            movesetVariants.push({
              suffix: "spiceTech",
              fast: baselineFast,
              c1: baitPartner.name,
              c2: surpriseCloser.name,
              isAlt: true,
              isSpiceTech: true,
              isLegacyUpgrade: false,
              builtId: baselineBuiltId
            });
            addedSpiceTech = true;
            break;
          }
        }
        if (addedSpiceTech) break;
      }
    }

    const baseLegacyList = [baselineFast, baselineC1, baselineC2]
      .filter((mv) => isSpeciesLegacyOrSpecialMove(rec.name, mv))
      .map((mv) => mv.replace(/\*/g, "").trim().toLowerCase());
    const hasHeavyDebuffInMoves = (m1Name: string, m2Name: string): boolean =>
      [m1Name, m2Name].some((mn) => {
        const bf = resolveMoveBuffEffect(mn);
        return Boolean(bf && bf.chance >= 0.5 && (bf.selfAtkDelta <= -2 || bf.selfDefDelta <= -2));
      });
    const baseHadHeavyDebuff = hasHeavyDebuffInMoves(baselineC1, baselineC2);
    const speciesVariantNodes: Stage1CandidateNode[] = [];

    for (const v of movesetVariants) {
      const memberVariant: TeamMember = {
        ...scaledStd,
        id: `${baseKey}-${v.suffix}`,
        fastMove: v.fast,
        chargedMove1: v.c1,
        chargedMove2: v.c2,
        builtPokemonId: v.builtId
      };
      const stats = buildSpeciesStatsWithMoves(rec.name, normLeague, memberVariant);
      const { zBeatRaw, zPaceRaw, zBulkRaw } = computeRawTempoMetrics(stats, memberVariant, plusMoveName);

      const ratingsByTarget = new Map<string, { r00: number; r11: number; r22: number; r10: number; r01: number }>();
      let metaEvWeighted = 0;
      let wSum = 0;

      for (const tgt of input.metaTargets.slice(0, 35)) {
        const opp = oppStatsMap.get(tgt.name);
        if (!opp) continue;
        const r00 = evaluateDiscreteShieldBattleRating(memberVariant, opp.member, 0, 0, normLeague);
        const r11 = evaluateDiscreteShieldBattleRating(memberVariant, opp.member, 1, 1, normLeague);
        const r22 = evaluateDiscreteShieldBattleRating(memberVariant, opp.member, 2, 2, normLeague);
        const r10 = evaluateDiscreteShieldBattleRating(memberVariant, opp.member, 1, 0, normLeague);
        const r01 = evaluateDiscreteShieldBattleRating(memberVariant, opp.member, 0, 1, normLeague);
        ratingsByTarget.set(tgt.name, { r00, r11, r22, r10, r01 });
        metaEvWeighted += r11 * tgt.weight;
        wSum += tgt.weight;
      }

      const metaEv1v1 = wSum > 0 ? metaEvWeighted / wSum : 500;
      let sCb = 0;
      for (const c of coreDist.top25Cores) {
        const ra = ratingsByTarget.get(c.oppA)?.r11 ?? 500;
        const rb = ratingsByTarget.get(c.oppB)?.r11 ?? 500;
        sCb += c.weight * Math.min(ra, rb);
      }

      const metaRank = metaRankByName.get(rec.name.toLowerCase()) ?? metaRankByName.get(speciesName.toLowerCase()) ?? 999;
      const metaTier: SpeciesMetaTier =
        metaRank <= (isMl ? 25 : 45)
          ? "STAPLE"
          : metaRank <= (isMl ? 55 : 110)
          ? "BREAKER"
          : "SPICE";
      const isMlSubCapFiller = tempoCfg.cpCap >= 10000 && !isMega && memberVariant.cp < 3850 && metaRank > 35;

      const vLowSet = new Set([v.fast, v.c1, v.c2].map((m) => (m || "").replace(/\*/g, "").trim().toLowerCase()));
      const dropsLegacyMove = !v.isLegacyUpgrade && baseLegacyList.some((lm) => !vLowSet.has(lm));
      const addsHeavySelfDebuff = !baseHadHeavyDebuff && hasHeavyDebuffInMoves(v.c1, v.c2);

      const effBulkProd = stats.baseStats.def * (isShadow ? 0.8333333 : 1.0) * stats.baseStats.hp;
      speciesVariantNodes.push({
        id: `${rec.name}#${v.fast}/${v.c1}/${v.c2}`,
        name: rec.name,
        baseKey,
        dex,
        isMega,
        isShadow,
        isAltMoveset: v.isAlt,
        isSpiceTechMoveset: v.isSpiceTech,
        dropsLegacyMove,
        addsHeavySelfDebuff,
        deltaEvVsStd: 0,
        maxCounterFlipGain: 0,
        builtPokemonId: v.builtId,
        isLegacyUpgradeTarget: v.isLegacyUpgrade,
        isMlSubCapFiller,
        metaRank,
        metaTier,
        standardFastMove: baselineFast,
        standardCharged1: baselineC1,
        standardCharged2: baselineC2,
        member: memberVariant,
        stats,
        plusMoveName,
        zBeatRaw,
        zPaceRaw,
        zBulkRaw,
        zBeat: 0.5,
        zPace: 0.5,
        zBulk: 0.5,
        effBulkProd,
        bulkRatio: 1.0,
        sCb,
        metaEv1v1,
        ratingsByTarget,
        types: stats.types,
        weaknesses: computeTypeWeaknesses(stats.types)
      });
    }

    const stdRefNode = speciesVariantNodes[0];
    if (stdRefNode) {
      const top25Meta = input.metaTargets.slice(0, 25);
      for (const vn of speciesVariantNodes) {
        if (vn !== stdRefNode) {
          vn.deltaEvVsStd = vn.metaEv1v1 - stdRefNode.metaEv1v1;
          let maxFlip = 0;
          for (const tgt of top25Meta) {
            const sr = stdRefNode.ratingsByTarget.get(tgt.name);
            const vr = vn.ratingsByTarget.get(tgt.name);
            if (!sr || !vr) continue;
            if (sr.r11 < 520 || sr.r00 < 520) {
              const g = Math.max(vr.r00 - sr.r00, vr.r11 - sr.r11);
              if (g > maxFlip) maxFlip = g;
            }
          }
          vn.maxCounterFlipGain = maxFlip;
        }
        expandedNodes.push(vn);
      }
    }
  }

  // Min-Max Core-Breaker Pre-Filter + Tiered Staple Guarantee
  const keepMap = new Map<string, Stage1CandidateNode>();
  const featSet = new Set((input.featuredPokemon || []).map((f) => f.toLowerCase()));
  for (const n of expandedNodes) {
    if (featSet.has(n.name.toLowerCase()) && !n.isAltMoveset && !n.isLegacyUpgradeTarget) keepMap.set(n.id, n);
  }

  // Always retain Top-28 ML / Top-50 GL+UL form-aware staples first (keeping Shadow + Normal siblings distinct)
  const stapleBudget = Math.min(poolCap, isMl ? 32 : 54);
  const byEvAll = [...expandedNodes].sort((a, b) => b.metaEv1v1 - a.metaEv1v1);
  let stapleSpeciesRetained = 0;
  const seenStapleForm = new Set<string>();
  for (const n of byEvAll) {
    if (n.metaTier !== "STAPLE" || n.isAltMoveset || n.isLegacyUpgradeTarget) continue;
    const formKey = `${n.baseKey}|${n.isShadow ? "shadow" : "normal"}`;
    if (!seenStapleForm.has(formKey)) {
      seenStapleForm.add(formKey);
      keepMap.set(n.id, n);
      stapleSpeciesRetained++;
      if (stapleSpeciesRetained >= stapleBudget) break;
    }
  }

  // Inject bounded off-meta (<=22%) / deep-spice (<=15%) Core-Breakers sorted by S_CB
  const offMetaPoolCap = Math.max(4, Math.ceil(poolCap * 0.22));
  const spicePoolCap = Math.max(2, Math.ceil(poolCap * 0.15));
  let offMetaCount = Array.from(keepMap.values()).filter((x) => x.metaTier !== "STAPLE" && !x.isAltMoveset && !x.isLegacyUpgradeTarget).length;
  let spiceCount = Array.from(keepMap.values()).filter((x) => x.metaTier === "SPICE" && !x.isAltMoveset && !x.isLegacyUpgradeTarget).length;
  const byCb = [...expandedNodes].sort((a, b) => b.sCb - a.sCb);
  for (const n of byCb) {
    if (keepMap.size >= poolCap || offMetaCount >= offMetaPoolCap) break;
    if (keepMap.has(n.id) || n.isAltMoveset || n.isLegacyUpgradeTarget || n.metaTier === "STAPLE") continue;
    if (n.metaTier === "SPICE" && spiceCount >= spicePoolCap) continue;
    keepMap.set(n.id, n);
    offMetaCount++;
    if (n.metaTier === "SPICE") spiceCount++;
  }

  for (const n of byEvAll) {
    if (keepMap.size >= poolCap) break;
    if (keepMap.has(n.id) || n.isAltMoveset || n.isLegacyUpgradeTarget) continue;
    if (n.metaTier !== "STAPLE") {
      if (offMetaCount >= offMetaPoolCap) continue;
      if (n.metaTier === "SPICE" && spiceCount >= spicePoolCap) continue;
      offMetaCount++;
      if (n.metaTier === "SPICE") spiceCount++;
    }
    keepMap.set(n.id, n);
  }
  // Retain eligible Style/Spice alt variants and Legacy Upgrade targets per kept species form name
  if (allowAltMovesets || expandedNodes.some((n) => n.isLegacyUpgradeTarget)) {
    const keptSpeciesNames = new Set(
      Array.from(keepMap.values())
        .filter((x) => !x.isAltMoveset && !x.isLegacyUpgradeTarget)
        .map((x) => x.name.toLowerCase())
    );
    for (const spNameLower of keptSpeciesNames) {
      const vars = expandedNodes.filter(
        (n) => n.name.toLowerCase() === spNameLower && (n.isAltMoveset || n.isLegacyUpgradeTarget)
      );
      const upg = vars.find((n) => n.isLegacyUpgradeTarget);
      if (upg) keepMap.set(upg.id, upg);
      const bestStyle = vars
        .filter((n) => n.isAltMoveset && !n.isSpiceTechMoveset && isVariantEligibleForSlot(n, "PACE"))
        .sort((a, b) => b.deltaEvVsStd - a.deltaEvVsStd)[0];
      if (bestStyle) keepMap.set(bestStyle.id, bestStyle);
      const bestSpice = vars
        .filter((n) => n.isAltMoveset && n !== bestStyle && isVariantEligibleForSlot(n, "SPICE"))
        .sort((a, b) => b.maxCounterFlipGain - a.maxCounterFlipGain || b.deltaEvVsStd - a.deltaEvVsStd)[0];
      if (bestSpice) keepMap.set(bestSpice.id, bestSpice);
      // Also retain best off-type coverage alt move if distinct from bestStyle & bestSpice
      const bestCoverageAlt = vars
        .filter((n) => n.isAltMoveset && n !== bestStyle && n !== bestSpice && (n.isSpiceTechMoveset || isVariantEligibleForSlot(n, "SPICE")))
        .sort((a, b) => b.maxCounterFlipGain - a.maxCounterFlipGain || b.deltaEvVsStd - a.deltaEvVsStd)[0];
      if (bestCoverageAlt) keepMap.set(bestCoverageAlt.id, bestCoverageAlt);
    }
  }

  const pruned = Array.from(keepMap.values());
  // Annotate sibling forms sharing national dex when an apex form outranks a sibling by >= 10 spots
  const bestStdByDex = new Map<number, Stage1CandidateNode>();
  for (const n of pruned) {
    if (n.isAltMoveset || n.isLegacyUpgradeTarget) continue;
    const prev = bestStdByDex.get(n.dex);
    if (!prev || n.metaRank < prev.metaRank || (n.metaRank === prev.metaRank && n.metaEv1v1 > prev.metaEv1v1)) {
      bestStdByDex.set(n.dex, n);
    }
  }
  const apexByName = new Map<string, string>();
  for (const n of pruned) {
    if (n.isAltMoveset || n.isLegacyUpgradeTarget) continue;
    const apex = bestStdByDex.get(n.dex);
    if (
      apex &&
      apex.name.toLowerCase() !== n.name.toLowerCase() &&
      stripShadowPrefix(apex.name).toLowerCase() !== stripShadowPrefix(n.name).toLowerCase() &&
      apex.metaRank + 10 <= n.metaRank
    ) {
      apexByName.set(n.name.toLowerCase(), apex.id);
    }
  }
  for (const n of pruned) {
    const apexId = apexByName.get(n.name.toLowerCase());
    if (apexId) n.apexSiblingStdNodeId = apexId;
  }

  const stdBulks = pruned
    .filter((n) => !n.isAltMoveset && !n.isLegacyUpgradeTarget && n.effBulkProd > 0)
    .map((n) => n.effBulkProd)
    .sort((a, b) => a - b);
  const fallbackBulkMedian = tempoCfg.cpCap >= 10000 ? 46000 : tempoCfg.cpCap === 2500 ? 32500 : tempoCfg.cpCap <= 500 ? 6500 : 18500;
  const leagueMedianBulkProd = stdBulks.length > 0 ? stdBulks[Math.floor(stdBulks.length / 2)] : fallbackBulkMedian;

  const normBeat = winsorizedNormalizePool(pruned.map((n) => n.zBeatRaw));
  const normPace = winsorizedNormalizePool(pruned.map((n) => n.zPaceRaw));
  const normBulk = winsorizedNormalizePool(pruned.map((n) => n.zBulkRaw));

  pruned.forEach((n, idx) => {
    n.zBeat = normBeat[idx] ?? 0.5;
    n.zPace = normPace[idx] ?? 0.5;
    n.zBulk = normBulk[idx] ?? 0.5;
    n.bulkRatio = n.effBulkProd / Math.max(1, leagueMedianBulkProd);
  });

  return { nodes: pruned, coreDist, gmHash };
}

export function buildStage1CandidatePool(input: Stage1SynthesisInput): {
  nodes: Stage1CandidateNode[];
  coreDist: EmpiricalCoreDistribution;
  gmHash: string;
} {
  const gen = buildStage1CandidatePoolGen(input);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

export function buildStage1NodeForMember(
  rawMember: TeamMember,
  league: string,
  metaTargets: MetaTargetWeight[],
  coreDist: EmpiricalCoreDistribution,
  useRaidHundoMegaIv: boolean = false
): Stage1CandidateNode | null {
  const tempoCfg = resolveLeagueTempoConfig(league);
  const normLeague = tempoCfg.league;
  const rec = getRecommendedMovesForPokemon(rawMember.name, normLeague);
  const speciesName = rec?.name || rawMember.name;
  const resolved = resolveMegaScaledMember(
    {
      ...rawMember,
      name: speciesName,
      fastMove: rawMember.fastMove || rec?.fastMove || "Quick Attack",
      chargedMove1: rawMember.chargedMove1 || rec?.chargedMove1 || "Body Slam",
      chargedMove2: rawMember.chargedMove2 || rec?.chargedMove2 || "Surf",
      ivs: rawMember.ivs || (tempoCfg.isMasterLeague ? "15/15/15" : rec?.defaultIvs)
    },
    normLeague,
    { useRaidHundoMegaIv, isBestBuddy: Boolean(rawMember.isBestBuddy) }
  );
  const baseStats = findPokemonByName(speciesName, normLeague) || Object.values(POKEMON_DATABASE)[0];
  if (!baseStats) return null;
  const statsWithMoves = buildSpeciesStatsWithMoves(speciesName, normLeague, resolved);
  const isMega = isMegaOrPrimalSpecies(speciesName);
  const isShadow = speciesName.toLowerCase().startsWith("shadow ");
  const plusMoveName = isMega ? resolveMegaPlusMove(speciesName, normLeague) : null;
  const { zBeatRaw, zPaceRaw, zBulkRaw } = computeRawTempoMetrics(statsWithMoves, resolved, plusMoveName);
  const baseKey = extractBaseSpeciesKey(speciesName, statsWithMoves.speciesId, statsWithMoves.baseSpecies);
  const dex = getCanonicalDex(speciesName, statsWithMoves);

  const ratingsMap = new Map<string, { r00: number; r11: number; r22: number; r10: number; r01: number }>();
  let evWeighted = 0;
  let wSum = 0;
  for (const tgt of metaTargets.slice(0, 35)) {
    const oppRec = getRecommendedMovesForPokemon(tgt.name, normLeague);
    const oppMember = resolveMegaScaledMember(
      {
        id: `opp-${tgt.name}`,
        name: oppRec?.name || tgt.name,
        cp: oppRec?.cp || 1500,
        fastMove: oppRec?.fastMove || "Quick Attack",
        chargedMove1: oppRec?.chargedMove1 || "Body Slam",
        chargedMove2: oppRec?.chargedMove2 || "Surf",
        ivs: tempoCfg.isMasterLeague ? "15/15/15" : oppRec?.defaultIvs
      },
      normLeague,
      { useRaidHundoMegaIv: false, isBestBuddy: false }
    );
    const evalS = (uS: number, oS: number) =>
      evaluateDiscreteShieldBattleRating(resolved, oppMember, uS, oS, normLeague);
    const r00 = evalS(0, 0);
    const r11 = evalS(1, 1);
    const r22 = evalS(2, 2);
    const r10 = evalS(1, 0);
    const r01 = evalS(0, 1);
    ratingsMap.set(tgt.name, { r00, r11, r22, r10, r01 });
    evWeighted += r11 * tgt.weight;
    wSum += tgt.weight;
  }
  const metaEv1v1 = wSum > 0 ? evWeighted / wSum : 500;
  let sCb = 0;
  for (const c of coreDist.top25Cores) {
    const ra = ratingsMap.get(c.oppA)?.r11 ?? 500;
    const rb = ratingsMap.get(c.oppB)?.r11 ?? 500;
    sCb += c.weight * Math.min(ra, rb);
  }
  const metaRank = 1;
  const effBulkProd = statsWithMoves.baseStats.def * (isShadow ? 0.8333333 : 1.0) * statsWithMoves.baseStats.hp;
  const fallbackBulkMedian = tempoCfg.cpCap >= 10000 ? 46000 : tempoCfg.cpCap === 2500 ? 32500 : tempoCfg.cpCap <= 500 ? 6500 : 18500;
  return {
    id: `${speciesName}#${resolved.fastMove}/${resolved.chargedMove1}/${resolved.chargedMove2}#${resolved.ivs || "def"}#${resolved.isBestBuddy ? 1 : 0}`,
    name: speciesName,
    baseKey,
    dex,
    isMega,
    isShadow,
    isAltMoveset: false,
    isSpiceTechMoveset: false,
    dropsLegacyMove: false,
    addsHeavySelfDebuff: false,
    deltaEvVsStd: 0,
    maxCounterFlipGain: 0,
    builtPokemonId: resolved.builtPokemonId,
    isLegacyUpgradeTarget: false,
    isMlSubCapFiller: false,
    metaRank,
    metaTier: "STAPLE",
    standardFastMove: rec?.fastMove || resolved.fastMove,
    standardCharged1: rec?.chargedMove1 || resolved.chargedMove1,
    standardCharged2: rec?.chargedMove2 || resolved.chargedMove2,
    member: resolved,
    stats: statsWithMoves,
    plusMoveName,
    zBeatRaw,
    zPaceRaw,
    zBulkRaw,
    zBeat: 0.5,
    zPace: 0.5,
    zBulk: 0.5,
    effBulkProd,
    bulkRatio: effBulkProd / Math.max(1, fallbackBulkMedian),
    sCb,
    metaEv1v1,
    ratingsByTarget: ratingsMap,
    types: statsWithMoves.types,
    weaknesses: computeTypeWeaknesses(statsWithMoves.types)
  };
}

export function getPairRating(a: Stage1CandidateNode, oppName: string, sUser: 0 | 1 | 2, sOpp: 0 | 1 | 2): number {
  const r = a.ratingsByTarget.get(oppName);
  if (!r) return 500;
  if (sUser === 0 && sOpp === 0) return r.r00;
  if (sUser === 2 && sOpp === 2) return r.r22;
  if (sUser === 1 && sOpp === 0) return r.r10;
  if (sUser === 0 && sOpp === 1) return r.r01;
  return r.r11;
}

function sharedTypeCount(a: Stage1CandidateNode, b: Stage1CandidateNode): number {
  let c = 0;
  for (const t of a.types) {
    if (b.types.includes(t)) c++;
  }
  return c;
}

function sharedWeaknessesList(a: Stage1CandidateNode, b: Stage1CandidateNode): string[] {
  const out: string[] = [];
  for (const w of a.weaknesses) {
    if (b.weaknesses.has(w)) out.push(w);
  }
  return out;
}

export function isValidAbcStructure(
  lead: Stage1CandidateNode,
  swap: Stage1CandidateNode,
  closer: Stage1CandidateNode
): boolean {
  if (sharedTypeCount(swap, closer) > 0) return false;
  const shBC = sharedWeaknessesList(swap, closer);
  if (shBC.length > 0) return false;

  const shAB = sharedWeaknessesList(lead, swap);
  const shAC = sharedWeaknessesList(lead, closer);
  if (shAB.length > 1 || shAC.length > 1) return false;

  for (const w of shAB) {
    if (closer.weaknesses.has(w) || getTypeMultiplier(w, closer.types) > 0.65) return false;
  }
  for (const w of shAC) {
    if (swap.weaknesses.has(w) || getTypeMultiplier(w, swap.types) > 0.65) return false;
  }

  let sharedTypePairs = 0;
  if (sharedTypeCount(lead, swap) > 0) {
    if (shAB.length > 0) return false;
    sharedTypePairs++;
  }
  if (sharedTypeCount(lead, closer) > 0) {
    if (shAC.length > 0) return false;
    sharedTypePairs++;
  }
  return sharedTypePairs <= 1;
}

export function isValidAbbStructure(
  lead: Stage1CandidateNode,
  back1: Stage1CandidateNode,
  back2: Stage1CandidateNode,
  targets: MetaTargetWeight[]
): boolean {
  const shBC = sharedWeaknessesList(back1, back2);
  if (shBC.length === 0) return false;
  // Zero triple-weakness invariant: Lead A must NOT share ANY shared backline weakness
  for (const w of shBC) {
    if (lead.weaknesses.has(w)) return false;
  }
  // True counter/resistance cover: either resist >=1 shared weakness, or average >=560 against counters of every shared weakness
  if (shBC.some((w) => getTypeMultiplier(w, lead.types) < 0.85)) {
    return true;
  }
  const top25 = targets.slice(0, 25);
  for (const w of shBC) {
    let sum = 0;
    let cnt = 0;
    for (const t of top25) {
      const sp = findPokemonByName(t.name);
      if (sp && sp.types.includes(w)) {
        sum += getPairRating(lead, t.name, 1, 1);
        cnt++;
      }
    }
    if (cnt === 0 || sum / cnt < 560) return false;
  }
  return true;
}

export function isVariantEligibleForSlot(
  node: Stage1CandidateNode,
  slotKind: TempoSlotKind
): boolean {
  if (node.isMlSubCapFiller && slotKind !== "SPICE") {
    return false;
  }
  if (node.isSpiceTechMoveset && slotKind !== "SPICE") {
    return false;
  }
  if (node.isLegacyUpgradeTarget) {
    return slotKind === "BEST_OVERALL" && node.deltaEvVsStd >= 25.0;
  }
  if (!node.isAltMoveset) return true;
  const debuffTax = node.addsHeavySelfDebuff ? 8.0 : 0.0;
  if (slotKind === "BEST_OVERALL") {
    const req = (node.dropsLegacyMove ? 30.0 : 15.0) + debuffTax;
    return node.deltaEvVsStd >= req;
  }
  if (slotKind === "SPICE") {
    const minSpiceEv = node.isSpiceTechMoveset && node.dropsLegacyMove ? -35.0 : -20.0;
    return (node.maxCounterFlipGain >= 65 || node.deltaEvVsStd >= 4.0) && node.deltaEvVsStd >= minSpiceEv;
  }
  const styleReq = (node.dropsLegacyMove ? 25.0 : 12.0) + debuffTax;
  if (node.deltaEvVsStd >= styleReq) return true;
  if (!node.dropsLegacyMove && !node.addsHeavySelfDebuff && node.deltaEvVsStd >= 8.0 && node.maxCounterFlipGain >= 100) {
    return true;
  }
  return false;
}

export function isValidDuoStructure(
  core1: Stage1CandidateNode,
  pivot: Stage1CandidateNode,
  core2: Stage1CandidateNode,
  targets: MetaTargetWeight[],
  isMonotypeCup: boolean = false
): boolean {
  // Symmetric Pivot typing disjointness vs both Core1 and Core2 outside monotype cups
  if (!isMonotypeCup && (sharedTypeCount(pivot, core1) > 0 || sharedTypeCount(pivot, core2) > 0)) {
    return false;
  }
  // Complementary Outers (Slot 1 & Slot 3): 0 shared net SE weaknesses + >= 60% mutual loss coverage
  if (sharedWeaknessesList(core1, core2).length > 0) return false;
  const top20 = targets.slice(0, 20);
  let c1Losses = 0;
  let c1Covered = 0;
  let c2Losses = 0;
  let c2Covered = 0;
  let jointSoft1P = 0;
  let jointHard1P = 0;
  const weakPointRatings: number[] = [];
  const pivotAllRatings: number[] = [];
  let pivotHardWalls = 0;

  for (let idx = 0; idx < top20.length; idx++) {
    const t = top20[idx];
    const r1 = getPairRating(core1, t.name, 1, 1);
    const r2 = getPairRating(core2, t.name, 1, 1);
    const rP = getPairRating(pivot, t.name, 1, 1);
    if (idx < 15) {
      if (r1 < 485 && rP < 485) jointSoft1P++;
      if (r1 < 470 && rP < 470) jointHard1P++;
    }
    pivotAllRatings.push(rP);
    if (rP < 365) pivotHardWalls++;
    if (r1 < 475 || Math.max(r1, r2) < 510) {
      weakPointRatings.push(rP);
    }
    if (r1 < 485) {
      c1Losses++;
      if (r2 >= 515) c1Covered++;
    }
    if (r2 < 485) {
      c2Losses++;
      if (r1 >= 515) c2Covered++;
    }
  }
  if (!isMonotypeCup && (jointHard1P >= 2 || jointSoft1P > 3)) return false;
  const totalLosses = c1Losses + c2Losses;
  if (totalLosses > 0) {
    const combinedCov = (c1Covered + c2Covered) / totalLosses;
    const cov1 = c1Losses > 0 ? c1Covered / c1Losses : 1.0;
    const cov2 = c2Losses > 0 ? c2Covered / c2Losses : 1.0;
    if (combinedCov < 0.6 || Math.min(cov1, cov2) < 0.45) return false;
  }
  const shP1 = sharedWeaknessesList(pivot, core1);
  const shP2 = sharedWeaknessesList(pivot, core2);
  for (const w of shP1) {
    if (shP2.includes(w) || core2.weaknesses.has(w)) return false;
  }
  if (!isMonotypeCup) {
    if (shP1.length > 0) return false;
    if (shP2.length > 1) return false;
    if (shP2.length === 1) {
      const w2 = shP2[0];
      if (core1.weaknesses.has(w2) || getTypeMultiplier(w2, core1.types) > 0.65) return false;
    }
  }
  if (weakPointRatings.length > 0) {
    const weakAvg = weakPointRatings.reduce((s, v) => s + v, 0) / weakPointRatings.length;
    if (weakAvg < 485) return false;
  }
  if (pivotAllRatings.length > 0) {
    pivotAllRatings.sort((a, b) => a - b);
    const p15 = pivotAllRatings[Math.floor(pivotAllRatings.length * 0.15)] ?? 400;
    if (p15 < 385) return false;
    if (pivotHardWalls > Math.ceil(top20.length * 0.2)) return false;
  }
  return true;
}

function computeDuoSafeSwapNeutralityBonus(
  core1: Stage1CandidateNode,
  pivot: Stage1CandidateNode,
  core2: Stage1CandidateNode,
  targets: MetaTargetWeight[]
): number {
  const top20 = targets.slice(0, 20);
  if (top20.length === 0) return 0;
  const pivotRatings: number[] = [];
  const weakPts: number[] = [];
  for (const t of top20) {
    const r1 = getPairRating(core1, t.name, 1, 1);
    const r2 = getPairRating(core2, t.name, 1, 1);
    const rP = getPairRating(pivot, t.name, 1, 1);
    pivotRatings.push(rP);
    if (r1 < 475 || Math.max(r1, r2) < 510) weakPts.push(rP);
  }
  pivotRatings.sort((a, b) => a - b);
  const p15 = pivotRatings[Math.floor(pivotRatings.length * 0.15)] ?? 400;
  const weakAvg = weakPts.length > 0 ? weakPts.reduce((s, v) => s + v, 0) / weakPts.length : pivot.metaEv1v1;
  const pivotBulkStability = (Math.min(1.15, pivot.bulkRatio || 1.0) - 0.85) * 10.0;
  return (p15 - 400) * 0.12 + (weakAvg - 500) * 0.08 + pivot.zPace * 14.0 + pivotBulkStability;
}

/**
 * Generates Stage 1 shortlists (top K = 14 trios per (archetype, tempoSlot in BEST_OVERALL..SPICE)).
 */
export function* synthesizeStage1ShortlistsGen(
  input: Stage1SynthesisInput
): Generator<
  Stage1ProgressEvent,
  {
    shortlistsByArchAndSlot: Record<TeamArchetype, Record<TempoSlotKind, Stage1ShortlistTrio[]>>;
    pool: Stage1CandidateNode[];
    coreDist: EmpiricalCoreDistribution;
    gmHash: string;
  },
  void
> {
  const { nodes, coreDist, gmHash } = yield* buildStage1CandidatePoolGen(input);
  const tempoCfg = resolveLeagueTempoConfig(input.league);
  const normLeague = tempoCfg.league;
  const archetypes: TeamArchetype[] = input.archetypes?.length ? input.archetypes : ["ABC", "ABB", "DUO"];
  const slots: TempoSlotKind[] = ["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"];
  const keepK = Math.max(1, Math.min(18, input.shortlistPerSlot ?? 14));
  const featuredLower = (input.featuredPokemon || []).map((f) => f.trim().toLowerCase()).filter(Boolean);
  const isFeaturedNode = (n: Stage1CandidateNode): boolean =>
    featuredLower.some((f) => n.name.toLowerCase() === f || n.baseKey === f);

  // Retain Featured + top 28 STAPLE + up to 10 dual-form Shadow/Normal siblings + top 10 BREAKER/SPICE
  const chosenSpeciesNodes: Stage1CandidateNode[] = [];
  const addedFormKeys = new Set<string>();
  const uniqueBaseSpecies = new Set<string>();
  const formKeyOf = (n: Stage1CandidateNode): string => `${n.baseKey}|${n.isShadow ? "shadow" : "normal"}`;
  const addSpeciesGroup = (stdNode: Stage1CandidateNode) => {
    const fk = formKeyOf(stdNode);
    if (addedFormKeys.has(fk)) return;
    addedFormKeys.add(fk);
    uniqueBaseSpecies.add(stdNode.baseKey);
    chosenSpeciesNodes.push(stdNode);
    const spVars = nodes.filter((x) => x.name.toLowerCase() === stdNode.name.toLowerCase() && x !== stdNode);
    const bestUpgrade = spVars.find((x) => x.isLegacyUpgradeTarget && x.deltaEvVsStd >= 25.0);
    if (bestUpgrade && chosenSpeciesNodes.length < 78) {
      chosenSpeciesNodes.push(bestUpgrade);
    }
    const bestStyleAlt = spVars
      .filter((x) => x.isAltMoveset && !x.isSpiceTechMoveset && isVariantEligibleForSlot(x, "PACE"))
      .sort((a, b) => b.deltaEvVsStd - a.deltaEvVsStd)[0];
    if (bestStyleAlt && chosenSpeciesNodes.length < 78) {
      chosenSpeciesNodes.push(bestStyleAlt);
    }
    const bestSpiceAlt = spVars
      .filter((x) => x !== bestStyleAlt && isVariantEligibleForSlot(x, "SPICE"))
      .sort((a, b) => b.maxCounterFlipGain - a.maxCounterFlipGain || b.deltaEvVsStd - a.deltaEvVsStd)[0];
    if (bestSpiceAlt && chosenSpeciesNodes.length < 78) {
      chosenSpeciesNodes.push(bestSpiceAlt);
    }
  };

  for (const n of nodes.filter((x) => !x.isAltMoveset && !x.isLegacyUpgradeTarget && isFeaturedNode(x))) {
    addSpeciesGroup(n);
  }
  const stapleSorted = nodes
    .filter((x) => !x.isAltMoveset && !x.isLegacyUpgradeTarget && x.metaTier === "STAPLE")
    .sort((a, b) => a.metaRank - b.metaRank || b.metaEv1v1 - a.metaEv1v1);
  let stapleAdded = 0;
  for (const n of stapleSorted) {
    if (stapleAdded >= 28) break;
    if (!uniqueBaseSpecies.has(n.baseKey)) {
      addSpeciesGroup(n);
      stapleAdded++;
    }
  }
  let dualSibsAdded = 0;
  for (const n of stapleSorted) {
    if (dualSibsAdded >= 10 || chosenSpeciesNodes.length >= 74) break;
    const fk = formKeyOf(n);
    if (uniqueBaseSpecies.has(n.baseKey) && !addedFormKeys.has(fk)) {
      addSpeciesGroup(n);
      dualSibsAdded++;
    }
  }
  let offMetaAdded = 0;
  for (const n of nodes.filter((x) => !x.isAltMoveset && !x.isLegacyUpgradeTarget && x.metaTier !== "STAPLE").sort((a, b) => b.sCb - a.sCb)) {
    if (offMetaAdded >= 10 || uniqueBaseSpecies.size >= 38) break;
    if (!uniqueBaseSpecies.has(n.baseKey)) {
      addSpeciesGroup(n);
      offMetaAdded++;
    }
  }
  const topNodes = chosenSpeciesNodes.slice(0, 78);
  const allTargets = input.metaTargets.slice(0, 25);
  const typeDominance = new Map<string, number>();
  const seenTypeBase = new Set<string>();
  for (const n of topNodes) {
    if (n.isAltMoveset || n.isLegacyUpgradeTarget || seenTypeBase.has(n.baseKey)) continue;
    seenTypeBase.add(n.baseKey);
    for (const tp of n.types) typeDominance.set(tp, (typeDominance.get(tp) || 0) + 1);
  }
  const uniqueSpeciesInPool = Math.max(1, uniqueBaseSpecies.size);
  const isMonotypeCup = Array.from(typeDominance.values()).some((cnt) => cnt / uniqueSpeciesInPool > 0.7);

  const shortlistsByArchAndSlot: Record<TeamArchetype, Record<TempoSlotKind, Stage1ShortlistTrio[]>> = {
    ABC: { BEST_OVERALL: [], BEATDOWN: [], PACE: [], BULK: [], SPICE: [] },
    ABB: { BEST_OVERALL: [], BEATDOWN: [], PACE: [], BULK: [], SPICE: [] },
    DUO: { BEST_OVERALL: [], BEATDOWN: [], PACE: [], BULK: [], SPICE: [] }
  };

  let combosChecked = 0;
  yield {
    subPhase: "shortlist",
    current: 0,
    total: topNodes.length,
    detail: `Shortlisting Playstyle Trios (0/${topNodes.length} seeds)...`
  };
  for (let i = 0; i < topNodes.length; i++) {
    yield {
      subPhase: "shortlist",
      current: i + 1,
      total: topNodes.length,
      detail: `Shortlisting Playstyle Trios (${i + 1}/${topNodes.length} seeds · ${combosChecked} trios)`
    };
    const a = topNodes[i];
    for (let j = i + 1; j < topNodes.length; j++) {
      const b = topNodes[j];
      if (a.dex === b.dex || a.baseKey === b.baseKey) continue;
      if (a.isMega && b.isMega) continue;

      for (let k = j + 1; k < topNodes.length; k++) {
        combosChecked++;
        const c = topNodes[k];
        if (a.dex === c.dex || b.dex === c.dex || a.baseKey === c.baseKey || b.baseKey === c.baseKey) continue;
        const megaCount = (a.isMega ? 1 : 0) + (b.isMega ? 1 : 0) + (c.isMega ? 1 : 0);
        if (megaCount > (tempoCfg.allowMegas ? 1 : 0)) continue;
        if (tempoCfg.requireMega && megaCount < 1) continue;

        const triple = [a, b, c];
        if (featuredLower.length > 0) {
          const hasAll = featuredLower.every((f) =>
            triple.some((n) => n.name.toLowerCase() === f || n.baseKey === f)
          );
          if (!hasAll) continue;
        }

        const nonFeatOffMeta = triple.filter((n) => !isFeaturedNode(n) && n.metaTier !== "STAPLE").length;
        const nonFeatSpice = triple.filter((n) => !isFeaturedNode(n) && n.metaTier === "SPICE").length;
        const hasSpiceTechVariant = triple.some((n) => n.isSpiceTechMoveset || (n.isAltMoveset && !isVariantEligibleForSlot(n, "BEST_OVERALL")));
        if (nonFeatOffMeta > 2) continue;

        const zBeatTrio = (a.zBeat + b.zBeat + c.zBeat) / 3;
        const zPaceTrio = (a.zPace + b.zPace + c.zPace) / 3;
        const zBulkTrio = (a.zBulk + b.zBulk + c.zBulk) / 3;
        const sCbTrio = (a.sCb + b.sCb + c.sCb) / 3;

        let teamEv = 0;
        let wTotal = 0;
        let weakCoveragePenalty = 0;
        for (const t of allTargets) {
          const rA = getPairRating(a, t.name, 1, 1);
          const rB = getPairRating(b, t.name, 0, 1);
          const rC = getPairRating(c, t.name, 1, 0);
          const best = Math.max(rA, rB, rC);
          const avg = (rA + rB + rC) / 3;
          teamEv += t.weight * (0.65 * best + 0.35 * avg);
          if (best < 470) weakCoveragePenalty += t.weight * (470 - best);
          wTotal += t.weight;
        }
        const normEv = wTotal > 0 ? teamEv / wTotal : 500;
        const normPenalty = wTotal > 0 ? weakCoveragePenalty / wTotal : 0;
        const baseScore = normEv - 0.55 * normPenalty;

        const perms: Array<[Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode]> = [
          [a, b, c],
          [b, a, c],
          [c, a, b]
        ];

        for (const arch of archetypes) {
          let chosenOrder: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode] | null = null;

          if (arch === "ABB") {
            let bestLeadScore = -1e9;
            for (const [leadCand, o1, o2] of perms) {
              let b1 = o1;
              let b2 = o2;
              if (b2.metaEv1v1 > b1.metaEv1v1 + 12) {
                b1 = o2; b2 = o1;
              }
              if (isValidAbbStructure(leadCand, b1, b2, allTargets)) {
                const s = leadCand.metaEv1v1 + 0.3 * b1.metaEv1v1;
                if (s > bestLeadScore) {
                  bestLeadScore = s;
                  chosenOrder = [leadCand, b1, b2];
                }
              }
            }
          } else if (arch === "ABC") {
            let bestAbcScore = -1e9;
            for (const [leadCand, o1, o2] of perms) {
              const b1 = o1.metaEv1v1 >= o2.metaEv1v1 - 12 ? o1 : o2;
              const b2 = b1 === o1 ? o2 : o1;
              if (isValidAbcStructure(leadCand, b1, b2)) {
                const s = leadCand.metaEv1v1 + 0.25 * b1.metaEv1v1;
                if (s > bestAbcScore) {
                  bestAbcScore = s;
                  chosenOrder = [leadCand, b1, b2];
                }
              }
            }
          } else {
            let bestDuoScore = -1e9;
            for (const [pivotCand, o1, o2] of perms) {
              const c1 = o1.metaEv1v1 >= o2.metaEv1v1 ? o1 : o2;
              const c2 = c1 === o1 ? o2 : o1;
              if (isValidDuoStructure(c1, pivotCand, c2, allTargets, isMonotypeCup)) {
                const s =
                  c1.metaEv1v1 +
                  0.35 * c2.metaEv1v1 +
                  0.2 * pivotCand.metaEv1v1 +
                  computeDuoSafeSwapNeutralityBonus(c1, pivotCand, c2, allTargets);
                if (s > bestDuoScore) {
                  bestDuoScore = s;
                  chosenOrder = [c1, pivotCand, c2];
                }
              }
            }
          }
          if (!chosenOrder) continue;

          const [leadNode, back1, back2] = chosenOrder;
          for (const tempoSlot of slots) {
            if (!triple.every((n) => (isFeaturedNode(n) && n.isMlSubCapFiller && !n.isAltMoveset) || isVariantEligibleForSlot(n, tempoSlot))) continue;
            if (tempoSlot === "SPICE") {
              if (!hasSpiceTechVariant && (nonFeatOffMeta < 1 || nonFeatOffMeta > 2)) continue;
            } else {
              if (nonFeatSpice > 0 || nonFeatOffMeta > 1) continue;
            }

            const spiceTechBoost = triple.some((n) => n.isSpiceTechMoveset) ? 16 : 0;
            const score =
              tempoSlot === "BEST_OVERALL"
                ? baseScore
                : tempoSlot === "BEATDOWN"
                ? baseScore + 95 * zBeatTrio
                : tempoSlot === "PACE"
                ? baseScore + 95 * zPaceTrio
                : tempoSlot === "BULK"
                ? baseScore + 95 * zBulkTrio
                : 0.55 * baseScore + 0.45 * sCbTrio + (nonFeatOffMeta === 2 ? 45 : 0) + spiceTechBoost;

            const candidate: Stage1ShortlistTrio = {
              id: `${arch}-${tempoSlot}-${leadNode.id}-${back1.id}-${back2.id}`,
              archetype: arch,
              tempoSlot,
              league: normLeague,
              slots: [leadNode, back1, back2],
              stage1Score: score,
              zBeat: zBeatTrio,
              zPace: zPaceTrio,
              zBulk: zBulkTrio,
              leadEv: leadNode.metaEv1v1,
              swapEv: back1.metaEv1v1,
              closerEv: back2.metaEv1v1
            };

            const bucket = shortlistsByArchAndSlot[arch][tempoSlot];
            bucket.push(candidate);
          }
        }
      }
    }
  }

  const maxBucketDex = Math.max(4, Math.ceil(keepK * 0.45));
  for (const arch of archetypes) {
    for (const s of slots) {
      const rawList = shortlistsByArchAndSlot[arch][s];
      rawList.sort((x, y) => y.stage1Score - x.stage1Score);
      const seenTrios = new Set<string>();
      const bucketPairCounts = new Map<string, number>();
      const bucketDexCounts = new Map<number, number>();
      const deduped: Stage1ShortlistTrio[] = [];
      const overflow: Stage1ShortlistTrio[] = [];
      for (const cand of rawList) {
        const d = [cand.slots[0].dex, cand.slots[1].dex, cand.slots[2].dex];
        const key = [...d].sort((x, y) => x - y).join(",");
        if (seenTrios.has(key)) continue;
        seenTrios.add(key);
        const pk = (x: number, y: number) => (x <= y ? `${x}|${y}` : `${y}|${x}`);
        const pairs = [pk(d[0], d[1]), pk(d[0], d[2]), pk(d[1], d[2])];
        const okPairs = pairs.every((p) => (bucketPairCounts.get(p) || 0) < 3);
        const okDex = cand.slots.every((sl) => isFeaturedNode(sl) || (bucketDexCounts.get(sl.dex) || 0) < maxBucketDex);
        if (okPairs && okDex) {
          deduped.push(cand);
          for (const p of pairs) bucketPairCounts.set(p, (bucketPairCounts.get(p) || 0) + 1);
          for (const sl of cand.slots) {
            if (!isFeaturedNode(sl)) bucketDexCounts.set(sl.dex, (bucketDexCounts.get(sl.dex) || 0) + 1);
          }
          if (deduped.length >= keepK) break;
        } else {
          overflow.push(cand);
        }
      }
      if (deduped.length < keepK) {
        for (const cand of overflow) {
          deduped.push(cand);
          if (deduped.length >= keepK) break;
        }
      }
      shortlistsByArchAndSlot[arch][s] = deduped;
    }
  }

  return {
    shortlistsByArchAndSlot,
    pool: nodes,
    coreDist,
    gmHash
  };
}

export function synthesizeStage1Shortlists(
  input: Stage1SynthesisInput
): {
  shortlistsByArchAndSlot: Record<TeamArchetype, Record<TempoSlotKind, Stage1ShortlistTrio[]>>;
  pool: Stage1CandidateNode[];
  coreDist: EmpiricalCoreDistribution;
  gmHash: string;
} {
  const gen = synthesizeStage1ShortlistsGen(input);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}
