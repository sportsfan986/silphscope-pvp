/**
 * tempoTurnSimEngine.ts — Stage 2 Zero-GC Turn-by-Turn 3v3 Fog-of-War Simulator & ML Best Buddy Analyzer (TS)
 *
 * Parity mirror of `app/src/main/java/com/gbl/overlay/TempoTurnSimEngine.kt`:
 * - Exact 0.5s PvP turn mechanics: T_swap = 90 turns (45s), 480-turn clock timeout, 0.5/0.5 CMP tie
 * - Guardrail #3: Dynamic Slot 2 vs Slot 3 PIVOT / HIT_AND_RUN evaluation for ABC & DUO (ABB locked to Slot 2)
 * - Guardrail #4: Pre-allocated flat `branchScratchBuf` (Int16Array / Float32Array) with branch depth capped at 1
 * - OTA Coach model opponent shielding priors
 * - 4-Slot Curated Playstyle Tournament Selector (`BEST_OVERALL` + Beatdown / Pace / Bulk + natural badge)
 * - On-Demand 4-Pass Master League Best Buddy Analyzer (`Lv 50` vs `Lv 51` Slot 1 / 2 / 3 with flip tags)
 */

import {
  BuiltPokemonEntry,
  ChargedMove,
  FAST_MOVE_STATS,
  LeadPlaybookAction,
  LeadPlaybookEntry,
  POKEMON_DATABASE,
  PokemonStats,
  TeamArchetype,
  TeamMember,
  TempoSlotKind,
  computeEffectiveStatsForLeague,
  findPokemonByName,
  resolveLeagueTempoConfig,
  resolveMoveBuffEffect,
  getRecommendedMovesForPokemon,
  getShadowEligibilityForMember,
  getTypeMultiplier,
  isAuraWheelMove,
  isMorpekoSpecies,
  isShadowPokemonName,
  resolveChargedMove,
  resolveEffectiveChargedMovePower,
  resolveMegaPlusMove,
  resolveMegaScaledMember,
  stripShadowPrefix,
  toShadowVariantName
} from "./pokemonDb";
import {
  EmpiricalCoreDistribution,
  MetaTargetWeight,
  Stage1CandidateNode,
  Stage1ShortlistTrio,
  buildShadowToggledMember,
  buildStage1NodeForMember,
  isValidAbbStructure,
  isValidAbcStructure,
  isValidDuoStructure,
  isVariantEligibleForSlot
} from "./tempoSynthesisEngine";

export const SIM_TURN_CAP = 480;
export const SWAP_LOCK_TURNS = 90;

export interface CoachOpponentPriors {
  pOppShieldNuke: number;
  pOppShieldBait: number;
  maxBaitRisk: number;
  shieldBias?: number;
  wDmgFracHp?: number;
  wRawDmgFrac?: number;
  wIsLethal?: number;
  wHas2Shields?: number;
  wIsBait?: number;
  wOppEnergyReady?: number;
  baitRateWithShields?: number;
  nukeRateNoShields?: number;
  counterSwapBrDropMedian?: number;
  oppCatchAttemptRate?: number;
  oppOptimalTimingRate?: number;
  minimaxRationalityAlpha?: number;
  activeUserElo?: number;
  abbLeadStayMinBr?: number;
  abbBaitMinBr?: number;
  abcLeadStayMinBr?: number;
  abcSoftLoseMinBr?: number;
  duoLeadStayMinBr?: number;
  duoSoftLoseMinBr?: number;
  counterSwapGainThreshold?: number;
}

export const DEFAULT_COACH_OPPONENT_PRIORS: CoachOpponentPriors = {
  pOppShieldNuke: 0.72,
  pOppShieldBait: 0.35,
  maxBaitRisk: 0.5,
  shieldBias: -1.2194,
  wDmgFracHp: 0.5331,
  wRawDmgFrac: 0.3809,
  wIsLethal: 0.7661,
  wHas2Shields: 0.2358,
  wIsBait: -0.4565,
  wOppEnergyReady: 0.2695,
  baitRateWithShields: 0.728,
  nukeRateNoShields: 0.35,
  counterSwapBrDropMedian: 100,
  oppCatchAttemptRate: 0.091,
  oppOptimalTimingRate: 0.92,
  minimaxRationalityAlpha: 0.65,
  activeUserElo: 2200,
  abbLeadStayMinBr: 560,
  abbBaitMinBr: 465,
  abcLeadStayMinBr: 550,
  abcSoftLoseMinBr: 470,
  duoLeadStayMinBr: 540,
  duoSoftLoseMinBr: 480,
  counterSwapGainThreshold: 45
};

export interface PackedCombatant {
  name: string;
  effAtk: number;
  effDef: number;
  cmpAtk: number;
  maxHp: number;
  fastDmgBase: number;
  fastEnergyGain: number;
  fastTurns: number;
  fastType: string;
  cMovePower: [number, number, number];
  cMoveCost: [number, number, number];
  cMoveTypes: [string, string, string];
  cMoveTypeMult: [number, number, number]; // STAB
  cSelfAtk: [number, number, number];
  cSelfDef: [number, number, number];
  cOppAtk: [number, number, number];
  cOppDef: [number, number, number];
  cBuffChance: [number, number, number];
  cMoveNames?: [string, string, string];
  types: string[];
  isShadow: boolean;
  isMorpeko?: boolean;
  auraWheelMoveIdx?: number;
}

export interface Sim3v3Telemetry {
  rating: number;
  psiBeat: number;
  psiPace: number;
  psiBulk: number;
  turnCount: number;
}

export interface CuratedStage2Result {
  trio: Stage1ShortlistTrio;
  evDeep: number;
  sFinal: number;
  simWinPct: number;
  rawMatrixCoreBr: number;
  psiBeat: number;
  psiPace: number;
  psiBulk: number;
  leadPlaybook: LeadPlaybookEntry[];
  tempoBadge?: string;
}

export interface BestBuddySlotReport {
  slotIndex: number;
  speciesName: string;
  baseCp: number;
  bbCp: number;
  baseEv: number;
  bbEv: number;
  deltaEv: number;
  flipTags: string[];
}

export interface MasterLeagueBestBuddyReport {
  league: string;
  baselineEv: number;
  recommendedSlotIndex: number;
  recommendedDeltaEv: number;
  slots: BestBuddySlotReport[];
}

export interface TeamBulkSynergyProfile {
  shadowCount: number;
  bulkAnchorCount: number;
  glassSlotCount: number;
  avgBulkRatio: number;
  shieldPressureLabel: "Balanced Shields" | "Moderate Shield Demand" | "High Shield Demand (Glass-Heavy)";
  synergyHeadline: string;
}

export interface ShadowMatchupFlip {
  opponent: string;
  baseRating: number;
  altRating: number;
  delta: number;
  roleIndex: number;
  kind: "GAIN" | "DROP";
}

export interface ShadowSlotDiagnostic {
  slotIndex: number;
  baseName: string;
  altName: string;
  currentlyShadow: boolean;
  canToggle: boolean;
  ineligibleReason?: string;
  moveAdjustedNote?: string;
  usedBuiltSpecimen: boolean;
  builtPokemonId?: string;
  soloDeltaEv: number;
  fastBreakpoints: string[];
  fastBulkpoints: string[];
}

export interface ShadowComboEvaluation {
  mask: number;
  label: string;
  members: TeamMember[];
  simEv: number;
  deltaEv: number;
  simWinPct: number;
  deltaWinPct: number;
  coreBr: number;
  deltaCoreBr: number;
  bulkProfile: TeamBulkSynergyProfile;
  moveAdjustedNotes: string[];
  ownedBuiltSlots: number[];
}

export interface TeamShadowWhatIfReport {
  league: string;
  baselineMask: number;
  recommendedMask: number;
  baselineEv: number;
  recommendedEv: number;
  recommendedDeltaEv: number;
  baselineCoreBr: number;
  recommendedCoreBr: number;
  baselineWinPct: number;
  recommendedWinPct: number;
  currentCombo: ShadowComboEvaluation;
  recommendedCombo: ShadowComboEvaluation;
  combos: ShadowComboEvaluation[];
  slotDiagnostics: ShadowSlotDiagnostic[];
  keyGains: ShadowMatchupFlip[];
  keyDrops: ShadowMatchupFlip[];
}

export interface Lead1v1And2v2SimResult {
  r1v1: number;
  r2v2: number;
  sLead: number;
  leadProb: number;
}

export interface BmfV2Sim3v3Result {
  leadProb: number;
  sLead: number;
  ev3v3: number;
  bmfV2: number;
}

// Stage multiplier lookup indexed by stage + 4 (`-4..+4` -> `0..8`)
const STAGE_MULTS = new Float32Array([
  0.5, 4 / 7, 4 / 6, 4 / 5, 1.0, 1.25, 1.5, 1.75, 2.0
]);

/**
 * GUARDRAIL #4: Pre-allocated reusable flat scratch buffer for depth-1 fractional buff splits.
 * Zero heap allocations inside the 0..480 turn simulation loop.
 */
const SCRATCH_INT_SLOTS = 26;
const branchIntScratch = new Int16Array(SCRATCH_INT_SLOTS);
const cmpIntScratch = new Int16Array(SCRATCH_INT_SLOTS);
const leadBranchIntScratch = new Int16Array(14);
const leadCmpIntScratch = new Int16Array(14);
const midBranchIntScratch = new Int16Array(SCRATCH_INT_SLOTS);
const midCmpIntScratch = new Int16Array(SCRATCH_INT_SLOTS);

export type SimDefenseMode = "empirical_skilled" | "empirical_suboptimal" | "strict_minimax";

export type SimMilestoneKind =
  | "SHIELD_USE"
  | "SHIELD_SAVE"
  | "KO_EVENT"
  | "SWAP_LOCK"
  | "ENERGY_THRESHOLD"
  | "ENDGAME_1V1";

export interface MidBattleCompactSimState {
  uIdx: number;
  oIdx: number;
  uHp: number[];
  oHp: number[];
  uE: number[];
  oE: number[];
  uSh: number;
  oSh: number;
  uSwSec: number;
  oSwSec: number;
  uAtkStg?: number[];
  uDefStg?: number[];
  oAtkStg?: number[];
  oDefStg?: number[];
  uCd?: number;
  oCd?: number;
  uMorpekoHangry?: boolean;
  oMorpekoHangry?: boolean;
}

export interface SimMilestone {
  turnOffset: number;
  estSec: number;
  kind: SimMilestoneKind;
  actor: "user" | "opp";
  subject: string;
  target: string;
  moveName: string;
  subjectHpPct: number;
  targetHpPct: number;
  uShieldsLeft: number;
  oShieldsLeft: number;
  energyStat: number;
  lockSec: number;
}

export interface MidBattleRolloutSample {
  stepTurn: number;
  prob: number;
}

export interface MidBattleFullRolloutResult {
  terminalWinProb: number;
  turnCount: number;
  estFinishSec: number;
  winnerSide: "user" | "opp" | "tie";
  finalUHpPct: [number, number, number];
  finalOHpPct: [number, number, number];
  finalUShields: number;
  finalOShields: number;
  samples: MidBattleRolloutSample[];
  milestones: SimMilestone[];
}

const PACKED_COMBATANT_CACHE = new Map<string, PackedCombatant>();
const LEAD_PROB_SIM_CACHE = new Map<string, Lead1v1And2v2SimResult>();
const BMF_V2_SIM_CACHE = new Map<string, BmfV2Sim3v3Result>();

function setBoundedSimCache<V>(cache: Map<string, V>, key: string, value: V, maxSize: number): void {
  if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

export function packCombatantCachedForLeague(
  member: TeamMember,
  league: string,
  plusMoveLevelOverride?: number
): PackedCombatant {
  const plusLvl = plusMoveLevelOverride ?? member.plusMoveLevel ?? 4;
  const key = `${league}|${member.name}|${member.cp}|${member.ivs ?? ""}|${member.fastMove}|${member.chargedMove1}|${member.chargedMove2}|${plusLvl}|${Boolean(member.isBestBuddy)}`;
  const cached = PACKED_COMBATANT_CACHE.get(key);
  if (cached) return cached;
  const packed = packCombatantForLeague(member, league, plusMoveLevelOverride);
  setBoundedSimCache(PACKED_COMBATANT_CACHE, key, packed, 2048);
  return packed;
}

export function packCombatantForLeague(
  member: TeamMember,
  league: string,
  plusMoveLevelOverride?: number
): PackedCombatant {
  const base = findPokemonByName(member.name) || Object.values(POKEMON_DATABASE)[0];
  const isShadow = member.name.toLowerCase().startsWith("shadow ");
  const scaled = computeEffectiveStatsForLeague(
    base,
    league,
    member.cp > 0 ? member.cp : undefined,
    member.ivs,
    isShadow,
    Boolean(member.isBestBuddy)
  );
  const atkMult = isShadow ? 1.2 : 1.0;
  const defMult = isShadow ? 0.8333333 : 1.0;
  const effAtk = Math.max(10, scaled.baseStats.atk * atkMult);
  const effDef = Math.max(10, scaled.baseStats.def * defMult);
  const maxHp = Math.max(10, scaled.baseStats.hp);

  const fmName = (member.fastMove || base.defaultFastMove.name).toLowerCase();
  const fm = FAST_MOVE_STATS[fmName] || base.defaultFastMove;
  const fmStab = base.types.includes(fm.type) ? 1.2 : 1.0;

  const plusName = resolveMegaPlusMove(member.name, league);
  const plusLvl = plusMoveLevelOverride ?? member.plusMoveLevel ?? 4;
  const c1 = resolveChargedMove(member.chargedMove1 || base.chargedMoves[0]?.name || "Body Slam", base.types[0]);
  const c2 = resolveChargedMove(member.chargedMove2 || base.chargedMoves[1]?.name || c1.name, base.types[0]);
  const c3: ChargedMove = plusName
    ? resolveChargedMove(plusName, base.types[0])
    : { name: "", code: "", type: "normal", power: 0, energyCost: 120 };

  const cMoves = [c1, c2, c3];
  const cPower: [number, number, number] = [0, 0, 0];
  const cCost: [number, number, number] = [120, 120, 120];
  const cTypes: [string, string, string] = [base.types[0] || "normal", base.types[0] || "normal", base.types[0] || "normal"];
  const cStab: [number, number, number] = [1, 1, 1];
  const cSelfAtk: [number, number, number] = [0, 0, 0];
  const cSelfDef: [number, number, number] = [0, 0, 0];
  const cOppAtk: [number, number, number] = [0, 0, 0];
  const cOppDef: [number, number, number] = [0, 0, 0];
  const cChance: [number, number, number] = [0, 0, 0];
  const cNames: [string, string, string] = ["", "", ""];

  for (let i = 0; i < 3; i++) {
    const cm = cMoves[i];
    if (!cm || !cm.name) continue;
    const effP = resolveEffectiveChargedMovePower(cm.power, cm.name, plusLvl);
    if (effP <= 0) continue;
    cNames[i] = cm.name;
    cPower[i] = effP;
    cCost[i] = Math.max(35, Math.min(100, cm.energyCost || 50));
    cTypes[i] = cm.type;
    cStab[i] = base.types.includes(cm.type) ? 1.2 : 1.0;
    const buff = resolveMoveBuffEffect(cm.name);
    if (buff && buff.chance > 0) {
      cSelfAtk[i] = buff.selfAtkDelta;
      cSelfDef[i] = buff.selfDefDelta;
      cOppAtk[i] = buff.oppAtkDelta;
      cOppDef[i] = buff.oppDefDelta;
      cChance[i] = Math.max(0, Math.min(1, buff.chance));
    }
  }

  const isMorpeko = isMorpekoSpecies(member.name) || isMorpekoSpecies(scaled.baseSpecies || scaled.speciesId || scaled.name);
  let awIdx = -1;
  if (isMorpeko) {
    for (let i = 0; i < 3; i++) {
      if (cPower[i] > 0 && isAuraWheelMove(cNames[i])) {
        awIdx = i;
        cStab[i] = 1.2;
        break;
      }
    }
  }

  return {
    name: member.name,
    effAtk,
    effDef,
    cmpAtk: Math.max(10, scaled.baseStats.atk),
    maxHp,
    fastDmgBase: fm.power * fmStab,
    fastEnergyGain: Math.max(1, fm.energyGain || 4),
    fastTurns: Math.max(1, Math.min(5, fm.turns || 2)),
    fastType: fm.type || base.types[0] || "normal",
    cMovePower: cPower,
    cMoveCost: cCost,
    cMoveTypes: cTypes,
    cMoveTypeMult: cStab,
    cSelfAtk,
    cSelfDef,
    cOppAtk,
    cOppDef,
    cBuffChance: cChance,
    cMoveNames: cNames,
    types: base.types,
    isShadow,
    isMorpeko,
    auraWheelMoveIdx: awIdx
  };
}

function effectiveChargedMoveType(atk: PackedCombatant, moveIdx: number, isHangry: number): string {
  if (atk.isMorpeko && moveIdx === (atk.auraWheelMoveIdx ?? -1) && isHangry !== 0) {
    return "dark";
  }
  return atk.cMoveTypes[moveIdx] || atk.types[0] || "normal";
}

function fastDamageScalar(
  atk: PackedCombatant,
  def: PackedCombatant,
  atkStg: number,
  defStg: number,
  typeEff: number
): number {
  const aMult = STAGE_MULTS[(atkStg + 4) | 0] || 1;
  const dMult = STAGE_MULTS[(defStg + 4) | 0] || 1;
  return Math.floor(0.5 * atk.fastDmgBase * ((atk.effAtk * aMult) / (def.effDef * dMult)) * typeEff * 1.3) + 1;
}

function chargedDamageScalar(
  atk: PackedCombatant,
  def: PackedCombatant,
  moveIdx: number,
  atkStg: number,
  defStg: number,
  typeEff: number
): number {
  const pwr = atk.cMovePower[moveIdx];
  if (pwr <= 0) return 0;
  const aMult = STAGE_MULTS[(atkStg + 4) | 0] || 1;
  const dMult = STAGE_MULTS[(defStg + 4) | 0] || 1;
  return Math.floor(0.5 * pwr * atk.cMoveTypeMult[moveIdx] * ((atk.effAtk * aMult) / (def.effDef * dMult)) * typeEff * 1.3) + 1;
}

function getFastTypeMultiplier(atk: PackedCombatant, def: PackedCombatant): number {
  return getTypeMultiplier(atk.fastType || atk.types[0] || "normal", def.types);
}

function getChargedTypeMultiplier(atk: PackedCombatant, def: PackedCombatant, moveIdx: number, isHangry: number = 0): number {
  return getTypeMultiplier(effectiveChargedMoveType(atk, moveIdx, isHangry), def.types);
}

function findSelfDebuffMoveIdx(mon: PackedCombatant): number {
  let bestIdx = -1;
  let bestPwr = -1;
  let bestCost = 999;
  let bestName = "";
  for (let m = 0; m < 3; m++) {
    if (
      mon.cMovePower[m] > 0 &&
      (mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1) &&
      mon.cBuffChance[m] >= 0.5
    ) {
      const pwr = mon.cMovePower[m] * mon.cMoveTypeMult[m];
      const cost = mon.cMoveCost[m];
      const mName = (mon.cMoveNames?.[m] || "").toLowerCase();
      if (
        pwr > bestPwr ||
        (pwr === bestPwr &&
          (cost < bestCost || (cost === bestCost && mName < bestName)))
      ) {
        bestPwr = pwr;
        bestCost = cost;
        bestName = mName;
        bestIdx = m;
      }
    }
  }
  return bestIdx;
}

function hasNonDebuffChargedMove(mon: PackedCombatant): boolean {
  for (let m = 0; m < 3; m++) {
    if (
      mon.cMovePower[m] > 0 &&
      !(mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1)
    ) {
      return true;
    }
  }
  return false;
}

function hasNonDebuffSuperEffectiveChargedMove(mon: PackedCombatant, foe: PackedCombatant): boolean {
  for (let m = 0; m < 3; m++) {
    if (
      mon.cMovePower[m] > 0 &&
      !(mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1) &&
      getChargedTypeMultiplier(mon, foe, m) >= 1.55
    ) {
      return true;
    }
  }
  return false;
}

function scoreHeadToHeadZeroGc(
  cand: PackedCombatant,
  foe: PackedCombatant,
  candHp: number,
  foeHp: number
): number {
  const fEff = getFastTypeMultiplier(cand, foe);
  const oEff = getFastTypeMultiplier(foe, cand);
  const fDpt = fastDamageScalar(cand, foe, 0, 0, fEff) / Math.max(1, cand.fastTurns);
  const oDpt = fastDamageScalar(foe, cand, 0, 0, oEff) / Math.max(1, foe.fastTurns);
  let bestNuke = 0;
  for (let m = 0; m < 3; m++) {
    if (cand.cMovePower[m] > 0) {
      const d = chargedDamageScalar(cand, foe, m, 0, 0, getChargedTypeMultiplier(cand, foe, m));
      const dps = (d / Math.max(35, cand.cMoveCost[m])) * cand.fastEnergyGain / Math.max(1, cand.fastTurns);
      if (dps > bestNuke) bestNuke = dps;
    }
  }
  let foeNuke = 0;
  for (let m = 0; m < 3; m++) {
    if (foe.cMovePower[m] > 0) {
      const d = chargedDamageScalar(foe, cand, m, 0, 0, getChargedTypeMultiplier(foe, cand, m));
      const dps = (d / Math.max(35, foe.cMoveCost[m])) * foe.fastEnergyGain / Math.max(1, foe.fastTurns);
      if (dps > foeNuke) foeNuke = dps;
    }
  }
  const myTtk = foeHp / Math.max(0.5, fDpt + bestNuke * 0.8);
  const foeTtk = candHp / Math.max(0.5, oDpt + foeNuke * 0.8);
  return 500 + ((foeTtk - myTtk) / Math.max(1, foeTtk + myTtk)) * 350;
}

function shouldShieldLogisticZeroGc(
  dmg: number,
  defHpCur: number,
  defMaxHp: number,
  defShields: number,
  mvCost: number,
  oppReadyEn: number,
  priors: CoachOpponentPriors,
  suboptimalOppShield: boolean = false,
  isStabMove: boolean = true
): boolean {
  if (defShields <= 0) return false;
  const dmgFracHp = dmg / Math.max(1, defHpCur);
  const rawDmgFrac = dmg / Math.max(1, defMaxHp);
  const isLethal = dmg >= defHpCur ? 1 : 0;
  if (isLethal === 1 && dmgFracHp >= 0.95 && oppReadyEn >= 30 && !(suboptimalOppShield && !isStabMove)) {
    return true;
  }
  const effThreat = dmgFracHp;
  if (!suboptimalOppShield && effThreat >= priors.maxBaitRisk && rawDmgFrac >= 0.36 && priors.pOppShieldNuke >= 0.55) {
    return true;
  }

  const has2 = defShields >= 2 ? 1 : 0;
  const isBait = mvCost <= 45 && rawDmgFrac < 0.45 ? 1 : 0;
  const eReady = oppReadyEn >= 35 ? 1 : 0;
  const nukeAdj = (priors.pOppShieldNuke - 0.72) * 1.4;
  let mistakeAdj = 0;
  if (suboptimalOppShield) {
    if (has2 === 1 && mvCost <= 45) mistakeAdj += 1.15; // Over-shields early bait move
    if (!isStabMove && mvCost >= 60) mistakeAdj -= 0.55; // Respects unexpected coverage nuke less
  }
  const z =
    (priors.shieldBias ?? -1.2194) +
    nukeAdj +
    mistakeAdj +
    (priors.wDmgFracHp ?? 0.5331) * dmgFracHp +
    (priors.wRawDmgFrac ?? 0.3809) * rawDmgFrac +
    (priors.wIsLethal ?? 0.7661) * isLethal +
    (priors.wHas2Shields ?? 0.2358) * has2 +
    (priors.wIsBait ?? -0.4565) * isBait +
    (priors.wOppEnergyReady ?? 0.2695) * eReady;
  const p = 1 / (1 + Math.exp(-z));
  return p >= 0.48;
}

export function selectMoveZeroGc(
  atk: PackedCombatant,
  def: PackedCombatant,
  atkEn: number,
  atkHpCur: number,
  atkStg: number,
  defStg: number,
  defHpCur: number,
  defShields: number,
  priors: CoachOpponentPriors,
  greedyFirstMove: boolean = false,
  atkHangry: number = 0
): { moveIdx: number; dmg: number } {
  let bestIdx = -1;
  let bestDmg = -1;
  let bestCost = 999;
  let bestBuff = -999;
  let bestStab = 0;
  let bestName = "";
  let cheapestIdx = -1;
  let cheapestCost = 999;
  let cheapestDmg = 0;
  let cheapestBuff = -999;
  let cheapestStab = 0;
  let cheapestName = "";
  let nukeIdx = -1;
  let nukeCost = 999;
  let nukeDmg = -1;
  let nukeBuff = -999;
  let nukeStab = 0;
  let nukeName = "";

  for (let m = 0; m < 3; m++) {
    if (atk.cMovePower[m] <= 0) continue;
    const cost = atk.cMoveCost[m];
    const d = chargedDamageScalar(atk, def, m, atkStg, defStg, getChargedTypeMultiplier(atk, def, m, atkHangry));
    const netBuff = (atk.cSelfAtk[m] + atk.cSelfDef[m] - atk.cOppAtk[m] - atk.cOppDef[m]) * atk.cBuffChance[m];
    const stab = atk.cMoveTypeMult[m];
    const mName = (atk.cMoveNames?.[m] || "").toLowerCase();

    if (
      d > nukeDmg ||
      (d === nukeDmg &&
        (cost < nukeCost ||
          (cost === nukeCost &&
            (netBuff > nukeBuff ||
              (netBuff === nukeBuff &&
                (stab > nukeStab || (stab === nukeStab && mName < nukeName)))))))
    ) {
      nukeDmg = d;
      nukeCost = cost;
      nukeBuff = netBuff;
      nukeStab = stab;
      nukeName = mName;
      nukeIdx = m;
    }
    if (
      cost < cheapestCost ||
      (cost === cheapestCost &&
        (d > cheapestDmg ||
          (d === cheapestDmg &&
            (netBuff > cheapestBuff ||
              (netBuff === cheapestBuff &&
                (stab > cheapestStab || (stab === cheapestStab && mName < cheapestName)))))))
    ) {
      cheapestCost = cost;
      cheapestIdx = m;
      cheapestDmg = d;
      cheapestBuff = netBuff;
      cheapestStab = stab;
      cheapestName = mName;
    }
    if (
      atkEn >= cost &&
      (d > bestDmg ||
        (d === bestDmg &&
          (cost < bestCost ||
            (cost === bestCost &&
              (netBuff > bestBuff ||
                (netBuff === bestBuff &&
                  (stab > bestStab || (stab === bestStab && mName < bestName))))))))
    ) {
      bestDmg = d;
      bestCost = cost;
      bestBuff = netBuff;
      bestStab = stab;
      bestName = mName;
      bestIdx = m;
    }
  }

  if (greedyFirstMove) return { moveIdx: bestIdx, dmg: bestDmg };

  // Morpeko Hunger Switch Policy: evaluate 2-throw type-flip setup (alt -> flipped AW) vs AW -> AW (+1 Atk buff)
  const awIdx = atk.auraWheelMoveIdx ?? -1;
  if (atk.isMorpeko && awIdx >= 0) {
    if (defShields <= 0 && bestIdx >= 0 && bestDmg >= defHpCur) {
      if (cheapestIdx >= 0 && atkEn >= cheapestCost && cheapestDmg >= defHpCur) {
        return { moveIdx: cheapestIdx, dmg: cheapestDmg };
      }
      return { moveIdx: bestIdx, dmg: bestDmg };
    }
    const awCost = atk.cMoveCost[awIdx];
    const curAwType = atkHangry !== 0 ? "dark" : "electric";
    const flipAwType = atkHangry !== 0 ? "electric" : "dark";
    const curAwEff = getTypeMultiplier(curAwType, def.types);
    const flipAwEff = getTypeMultiplier(flipAwType, def.types);
    const awDmgNow = chargedDamageScalar(atk, def, awIdx, atkStg, defStg, curAwEff);

    if (flipAwEff > curAwEff + 0.05) {
      const awAtkAfterAw = Math.max(-4, Math.min(4, atkStg + atk.cSelfAtk[awIdx]));
      const awDmgAfterAw = chargedDamageScalar(atk, def, awIdx, awAtkAfterAw, defStg, flipAwEff);
      const awBuffFastBonus = atkStg < 4 ? Math.max(4.0, def.maxHp * 0.06) : 0.0;
      const awLineDmg = (defShields > 0 ? 1 : awDmgNow) + awDmgAfterAw;
      const awLineVal = (awLineDmg + awBuffFastBonus) / (awCost * 2);
      const awLineKOs = defShields <= 0 && awDmgNow + awDmgAfterAw >= defHpCur;

      let bestFlipAltIdx = -1;
      let bestFlipAltDmg = -1;
      let bestFlipAltCost = 999;
      let bestFlipAltVal = -1;
      for (let altIdx = 0; altIdx < 3; altIdx++) {
        if (altIdx === awIdx || atk.cMovePower[altIdx] <= 0) continue;
        const altCost = atk.cMoveCost[altIdx];
        const altDmg = chargedDamageScalar(
          atk,
          def,
          altIdx,
          atkStg,
          defStg,
          getTypeMultiplier(atk.cMoveTypes[altIdx] || atk.types[0] || "normal", def.types)
        );
        const altAtkAfter =
          atk.cBuffChance[altIdx] >= 0.99 ? Math.max(-4, Math.min(4, atkStg + atk.cSelfAtk[altIdx])) : atkStg;
        const altDefAfter =
          atk.cBuffChance[altIdx] >= 0.99 ? Math.max(-4, Math.min(4, defStg + atk.cOppDef[altIdx])) : defStg;
        const awDmgAfterAlt = chargedDamageScalar(atk, def, awIdx, altAtkAfter, altDefAfter, flipAwEff);
        const altDebuffFastBonus =
          atk.cBuffChance[altIdx] >= 0.99 && atk.cOppDef[altIdx] < 0 && defStg > -4
            ? Math.max(3.0, def.maxHp * 0.045)
            : 0.0;
        const altLineDmg = (defShields > 0 ? 1 : altDmg) + awDmgAfterAlt;
        const altLineVal = (altLineDmg + altDebuffFastBonus) / (altCost + awCost);
        const altLineKOs = defShields <= 0 && altDmg + awDmgAfterAlt >= defHpCur;
        const altBeatsAw =
          (altLineKOs && !awLineKOs) ||
          (altLineKOs && awLineKOs && altCost < awCost) ||
          altLineVal > awLineVal * 1.02;
        if (altBeatsAw && (altLineVal > bestFlipAltVal || (altLineVal === bestFlipAltVal && altCost < bestFlipAltCost))) {
          bestFlipAltIdx = altIdx;
          bestFlipAltDmg = altDmg;
          bestFlipAltCost = altCost;
          bestFlipAltVal = altLineVal;
        }
      }
      if (bestFlipAltIdx >= 0) {
        if (atkEn >= bestFlipAltCost) return { moveIdx: bestFlipAltIdx, dmg: bestFlipAltDmg };
        if (atkHpCur * 100 <= atk.maxHp * 22 && bestIdx >= 0) return { moveIdx: bestIdx, dmg: bestDmg };
        return { moveIdx: -1, dmg: -1 };
      }
      if (atkEn >= awCost) return { moveIdx: awIdx, dmg: awDmgNow };
      if (atkHpCur * 100 > atk.maxHp * 25) return { moveIdx: -1, dmg: -1 };
      return { moveIdx: bestIdx, dmg: bestDmg };
    } else {
      if (atkEn >= awCost) return { moveIdx: awIdx, dmg: awDmgNow };
      if (atkHpCur * 100 > atk.maxHp * 30) return { moveIdx: -1, dmg: -1 };
      return { moveIdx: bestIdx, dmg: bestDmg };
    }
  }

  let chosenIdx = bestIdx;
  let chosenDmg = bestDmg;
  const nukeWorthExtraEnergy =
    cheapestIdx >= 0 &&
    nukeIdx >= 0 &&
    cheapestIdx !== nukeIdx &&
    cheapestCost < nukeCost &&
    nukeDmg * cheapestCost * 100 >= cheapestDmg * nukeCost * 108;

  if (defShields <= 0) {
    if (bestIdx >= 0 && bestDmg >= defHpCur) {
      if (cheapestIdx >= 0 && atkEn >= cheapestCost && cheapestDmg >= defHpCur) {
        chosenIdx = cheapestIdx;
        chosenDmg = cheapestDmg;
      }
    } else if (cheapestIdx >= 0 && nukeIdx >= 0 && cheapestIdx !== nukeIdx && cheapestCost < nukeCost && !nukeWorthExtraEnergy) {
      if (atkEn >= cheapestCost) {
        chosenIdx = cheapestIdx;
        chosenDmg = cheapestDmg;
      } else {
        chosenIdx = -1;
        chosenDmg = -1;
      }
    } else if (
      nukeIdx >= 0 &&
      atkEn < nukeCost &&
      nukeCost <= 80 &&
      atkHpCur * 100 > atk.maxHp * 35 &&
      (bestIdx < 0 || (nukeDmg > bestDmg && nukeDmg * bestCost * 100 >= bestDmg * nukeCost * 112))
    ) {
      chosenIdx = -1;
      chosenDmg = -1;
    }
  } else if (cheapestIdx >= 0 && nukeIdx >= 0 && cheapestIdx !== nukeIdx && cheapestCost < nukeCost && !nukeWorthExtraEnergy) {
    if (atkEn >= cheapestCost) {
      chosenIdx = cheapestIdx;
      chosenDmg = cheapestDmg;
    } else {
      chosenIdx = -1;
      chosenDmg = -1;
    }
  } else {
    const baitRate = priors.baitRateWithShields ?? 0.728;
    if (
      baitRate >= 0.55 &&
      cheapestIdx >= 0 &&
      nukeIdx >= 0 &&
      cheapestIdx !== nukeIdx &&
      cheapestCost < nukeCost &&
      nukeCost - cheapestCost <= 35
    ) {
      if (atkEn < nukeCost) {
        if (atkEn >= cheapestCost && (cheapestDmg >= defHpCur || atkHpCur * 4 <= atk.maxHp)) {
          chosenIdx = bestIdx;
          chosenDmg = bestDmg;
        } else {
          chosenIdx = -1;
          chosenDmg = -1;
        }
      } else {
        const baitCredible = cheapestDmg * 4 >= defHpCur;
        const nukeHasHeavySelfDebuff =
          atk.cBuffChance[nukeIdx] >= 0.5 &&
          (atk.cSelfAtk[nukeIdx] <= -2 || atk.cSelfDef[nukeIdx] <= -2);
        const shouldBaitNow =
          baitCredible && atkEn < nukeCost + 16 && (defShields >= 2 || nukeHasHeavySelfDebuff);
        if (shouldBaitNow) {
          chosenIdx = cheapestIdx;
          chosenDmg = cheapestDmg;
        }
      }
    }
  }

  if (chosenIdx >= 0 && atk.cBuffChance[chosenIdx] >= 0.5 && atk.cSelfDef[chosenIdx] <= -2) {
    const chosenCost = atk.cMoveCost[chosenIdx];
    const doubleCap = Math.min(95, chosenCost * 2);
    if (defShields > 0 && atkEn < doubleCap && atkHpCur * 100 > atk.maxHp * 40 && chosenDmg < defHpCur * 2) {
      return { moveIdx: -1, dmg: -1 };
    }
  }
  return { moveIdx: chosenIdx, dmg: chosenDmg };
}

/**
 * Deterministic Zero-GC 3v3 turn rollout.
 * Supports Level 2A (logistic shield, bait/nuke, optimal timing, 2-turn opponent counter-swap, HIT_AND_RUN gates)
 * and Level 2B (adversarial sacrificial swap-catch via scalar `catchAttemptResistorSlot`).
 */
export function rollout3v3ZeroGc(
  myTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  oppTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  leadAction: LeadPlaybookAction,
  pivotSlotIdx: 1 | 2,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  startTurnOverride: number = 0,
  branchDepth: number = 0,
  initialOverride?: Int16Array | null,
  cmpOrderOverride: -1 | 0 | 1 = 0,
  catchAttemptResistorSlot: number = -1,
  oppSuboptimalBranch: boolean = false,
  allowOppLeadBailout: boolean = false
): Sim3v3Telemetry {
  let myHp0 = initialOverride ? initialOverride[0] : myTeam[0].maxHp;
  let myHp1 = initialOverride ? initialOverride[1] : myTeam[1].maxHp;
  let myHp2 = initialOverride ? initialOverride[2] : myTeam[2].maxHp;
  let oppHp0 = initialOverride ? initialOverride[3] : oppTeam[0].maxHp;
  let oppHp1 = initialOverride ? initialOverride[4] : oppTeam[1].maxHp;
  let oppHp2 = initialOverride ? initialOverride[5] : oppTeam[2].maxHp;

  let myEn0 = initialOverride ? initialOverride[6] : 0;
  let myEn1 = initialOverride ? initialOverride[7] : 0;
  let myEn2 = initialOverride ? initialOverride[8] : 0;
  let oppEn0 = initialOverride ? initialOverride[9] : 0;
  let oppEn1 = initialOverride ? initialOverride[10] : 0;
  let oppEn2 = initialOverride ? initialOverride[11] : 0;

  let myAct = initialOverride ? initialOverride[12] : 0;
  let oppAct = initialOverride ? initialOverride[13] : 0;
  let myAtkStg = initialOverride ? initialOverride[14] : 0;
  let myDefStg = initialOverride ? initialOverride[15] : 0;
  let oppAtkStg = initialOverride ? initialOverride[16] : 0;
  let oppDefStg = initialOverride ? initialOverride[17] : 0;

  let myShields = initialOverride ? initialOverride[18] : 2;
  let oppShields = initialOverride ? initialOverride[19] : 2;
  let mySwapCd = initialOverride ? initialOverride[20] : 0;
  let oppSwapCd = initialOverride ? initialOverride[21] : 0;
  let myFastCd = 0;
  let oppFastCd = 0;

  let mySwappedOnce = initialOverride ? initialOverride[22] : 0;
  let didHitCharge = initialOverride ? initialOverride[23] : 0;
  let myHangry = initialOverride && initialOverride.length > 24 ? initialOverride[24] : 0;
  let oppHangry = initialOverride && initialOverride.length > 25 ? initialOverride[25] : 0;
  let oppPendingSwapTurn = -1;
  let oppSwappedOnce = initialOverride && oppSwapCd > 0 ? 1 : 0;
  let myPendingSwapTurn = -1;
  let oppCatchUsed = 0;

  const debuffMoveIdx = leadAction === "HIT_AND_RUN" ? findSelfDebuffMoveIdx(myTeam[0]) : -1;
  if (leadAction === "HIT_AND_RUN" && !initialOverride && debuffMoveIdx < 0) {
    return finalizeTelemetry(0, 0, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, 0, 0, 0, SIM_TURN_CAP, 0);
  }

  let fastDmgTotal = 0;
  let chargedDmgTotal = 0;
  let chargedThrowsTotal = 0;
  let firstShieldStripTurn = SIM_TURN_CAP;

  for (let turn = startTurnOverride; turn < SIM_TURN_CAP; turn++) {
    const myCur = myTeam[myAct];
    const oppCur = oppTeam[oppAct];
    const myHpCur = myAct === 0 ? myHp0 : myAct === 1 ? myHp1 : myHp2;
    const oppHpCur = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;

    if (leadAction === "HIT_AND_RUN" && myAct === 0 && mySwappedOnce === 0 && didHitCharge === 0 && !initialOverride) {
      if (myHp0 <= 0 || myHp0 * 100 < myTeam[0].maxHp * 30) {
        return finalizeTelemetry(0, turn, myTeam, oppTeam, 0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, 0);
      }
    }

    if (myHpCur <= 0) {
      const candA = myAct === 0 ? 1 : myAct === 1 ? 2 : 0;
      const candB = myAct === 0 ? 2 : myAct === 1 ? 0 : 1;
      const hpA = candA === 0 ? myHp0 : candA === 1 ? myHp1 : myHp2;
      const hpB = candB === 0 ? myHp0 : candB === 1 ? myHp1 : myHp2;
      let nextMy = -1;
      if (hpA > 0 && hpB > 0) {
        const scA = scoreHeadToHeadZeroGc(myTeam[candA], oppCur, hpA, oppHpCur);
        const scB = scoreHeadToHeadZeroGc(myTeam[candB], oppCur, hpB, oppHpCur);
        nextMy = scA >= scB ? candA : candB;
      } else if (hpA > 0) {
        nextMy = candA;
      } else if (hpB > 0) {
        nextMy = candB;
      }
      if (nextMy < 0) {
        return finalizeTelemetry(0, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn);
      }
      myAct = nextMy;
      myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0;
      continue;
    }
    if (oppHpCur <= 0) {
      const candA = oppAct === 0 ? 1 : oppAct === 1 ? 2 : 0;
      const candB = oppAct === 0 ? 2 : oppAct === 1 ? 0 : 1;
      const hpA = candA === 0 ? oppHp0 : candA === 1 ? oppHp1 : oppHp2;
      const hpB = candB === 0 ? oppHp0 : candB === 1 ? oppHp1 : oppHp2;
      let nextOpp = -1;
      if (hpA > 0 && hpB > 0 && !oppSuboptimalBranch) {
        const scA = scoreHeadToHeadZeroGc(oppTeam[candA], myCur, hpA, myHpCur);
        const scB = scoreHeadToHeadZeroGc(oppTeam[candB], myCur, hpB, myHpCur);
        nextOpp = scA >= scB ? candA : candB;
      } else if (hpA > 0) {
        nextOpp = candA;
      } else if (hpB > 0) {
        nextOpp = candB;
      }
      if (nextOpp < 0) {
        return finalizeTelemetry(1, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn);
      }
      oppAct = nextOpp;
      oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0;
      continue;
    }

    if (mySwapCd > 0) mySwapCd--;
    if (oppSwapCd > 0) oppSwapCd--;

    // Voluntary switch action on Lead (Guardrail #3: uses caller-selected pivotSlotIdx 1 or 2)
    if (myAct === 0 && mySwappedOnce === 0 && mySwapCd === 0) {
      const pivotAlive = pivotSlotIdx === 1 ? myHp1 > 0 : myHp2 > 0;
      if (pivotAlive && ((leadAction === "PIVOT" && turn >= 2) || (leadAction === "HIT_AND_RUN" && didHitCharge === 1))) {
        myAct = pivotSlotIdx;
        myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0;
        mySwapCd = SWAP_LOCK_TURNS;
        mySwappedOnce = 1;
        oppPendingSwapTurn = oppSuboptimalBranch ? turn + 8 : turn + 2;
        continue;
      }
    }

    // 2-turn opponent counter-swap reaction symmetry after voluntary PIVOT or post-nuke HIT_AND_RUN
    if (oppPendingSwapTurn >= 0 && turn >= oppPendingSwapTurn && oppSwapCd === 0) {
      oppPendingSwapTurn = -1;
      const curOppScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur);
      const stayInCutoff = oppSuboptimalBranch ? 475 : 520;
      if (curOppScore < stayInCutoff) {
        let bestBench = -1;
        let bestBenchScore = curOppScore;
        for (let b = 0; b < 3; b++) {
          if (b === oppAct) continue;
          const bHp = b === 0 ? oppHp0 : b === 1 ? oppHp1 : oppHp2;
          if (bHp <= 0) continue;
          const sc = scoreHeadToHeadZeroGc(oppTeam[b], myCur, bHp, myHpCur);
          if (sc > bestBenchScore) {
            bestBenchScore = sc;
            bestBench = b;
          }
        }
        const reqDrop = Math.max(priors.counterSwapGainThreshold ?? 45, (priors.counterSwapBrDropMedian ?? 100) * 0.55);
        if (bestBench >= 0 && bestBenchScore - curOppScore >= reqDrop) {
          oppAct = bestBench;
          oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0;
          oppSwapCd = SWAP_LOCK_TURNS;
          continue;
        }
      }
    }

    // Opt-in symmetric opponent lead bailout & user bench response (BMF v2 only; default false preserves Stage-2 parity)
    if (
      allowOppLeadBailout &&
      oppAct === 0 &&
      oppSwappedOnce === 0 &&
      oppSwapCd === 0 &&
      leadAction === "STAY" &&
      turn >= 2 &&
      mySwappedOnce === 0 &&
      oppHp1 > 0
    ) {
      const oppLeadScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur);
      if (oppLeadScore < 465) {
        oppAct = 1;
        oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0;
        oppSwapCd = SWAP_LOCK_TURNS;
        oppSwappedOnce = 1;
        myPendingSwapTurn = turn + 2;
        continue;
      }
    }

    if (allowOppLeadBailout && myPendingSwapTurn >= 0 && turn >= myPendingSwapTurn && mySwapCd === 0) {
      myPendingSwapTurn = -1;
      const curMyScore = scoreHeadToHeadZeroGc(myCur, oppCur, myHpCur, oppHpCur);
      if (curMyScore < 520) {
        let bestBench = -1;
        let bestBenchScore = curMyScore;
        for (let b = 0; b < 3; b++) {
          if (b === myAct) continue;
          const bHp = b === 0 ? myHp0 : b === 1 ? myHp1 : myHp2;
          if (bHp <= 0) continue;
          const sc = scoreHeadToHeadZeroGc(myTeam[b], oppCur, bHp, oppHpCur);
          if (sc > bestBenchScore) {
            bestBenchScore = sc;
            bestBench = b;
          }
        }
        const reqDrop = Math.max(priors.counterSwapGainThreshold ?? 45, (priors.counterSwapBrDropMedian ?? 100) * 0.55);
        if (bestBench >= 0 && bestBenchScore - curMyScore >= reqDrop) {
          myAct = bestBench;
          myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0;
          mySwapCd = SWAP_LOCK_TURNS;
          mySwappedOnce = 1;
          continue;
        }
      }
    }

    const oppEnNowCheck = oppAct === 0 ? oppEn0 : oppAct === 1 ? oppEn1 : oppEn2;
    if (!oppSuboptimalBranch && oppDefStg <= -2 && oppSwapCd === 0 && oppEnNowCheck < 45) {
      const stageIdx = Math.max(0, Math.min(8, oppDefStg + 4));
      const effOppHpDebuffed = Math.max(1, Math.trunc(oppHpCur * (STAGE_MULTS[stageIdx] || 1)));
      const debuffedStayScore = scoreHeadToHeadZeroGc(oppCur, myCur, effOppHpDebuffed, myHpCur);
      let bestBench = -1;
      let bestBenchScore = debuffedStayScore;
      for (let b = 0; b < 3; b++) {
        if (b === oppAct) continue;
        const bHp = b === 0 ? oppHp0 : b === 1 ? oppHp1 : oppHp2;
        if (bHp * 100 <= oppTeam[b].maxHp * 35) continue;
        const sc = scoreHeadToHeadZeroGc(oppTeam[b], myCur, bHp, myHpCur);
        if (sc > bestBenchScore) {
          bestBenchScore = sc;
          bestBench = b;
        }
      }
      if (bestBench >= 0 && bestBenchScore >= debuffedStayScore + 25) {
        oppAct = bestBench;
        oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0;
        oppSwapCd = SWAP_LOCK_TURNS;
        continue;
      }
    }

    const myEnCur = myAct === 0 ? myEn0 : myAct === 1 ? myEn1 : myEn2;
    const oppEnCur = oppAct === 0 ? oppEn0 : oppAct === 1 ? oppEn1 : oppEn2;

    let myReadyMove = -1;
    let myBestDmg = -1;
    if (myFastCd === 0) {
      if (leadAction === "HIT_AND_RUN" && myAct === 0 && mySwappedOnce === 0 && didHitCharge === 0 && debuffMoveIdx >= 0) {
        if (myEnCur >= myCur.cMoveCost[debuffMoveIdx]) {
          myReadyMove = debuffMoveIdx;
          myBestDmg = chargedDamageScalar(myCur, oppCur, debuffMoveIdx, myAtkStg, oppDefStg, getChargedTypeMultiplier(myCur, oppCur, debuffMoveIdx, myHangry));
        }
      } else {
        const picked = selectMoveZeroGc(myCur, oppCur, myEnCur, myHpCur, myAtkStg, oppDefStg, oppHpCur, oppShields, priors, false, myHangry);
        myReadyMove = picked.moveIdx;
        myBestDmg = picked.dmg;
      }
    }

    let oppReadyMove = -1;
    let oppBestDmg = -1;
    if (oppFastCd === 0) {
      const picked = selectMoveZeroGc(oppCur, myCur, oppEnCur, oppHpCur, oppAtkStg, myDefStg, myHpCur, myShields, priors, oppSuboptimalBranch, oppHangry);
      oppReadyMove = picked.moveIdx;
      oppBestDmg = picked.dmg;
    }

    // Optimal fast-move timing 1-turn holds when asymmetrical cadences allow sneaking prevention
    if (
      myReadyMove >= 0 &&
      oppReadyMove < 0 &&
      branchDepth === 0 &&
      myCur.fastTurns !== oppCur.fastTurns &&
      oppCur.fastTurns > 1 &&
      oppFastCd === 0 &&
      myHpCur * 4 > myCur.maxHp &&
      oppHpCur > myBestDmg &&
      myEnCur + myCur.fastEnergyGain <= 100 &&
      !(leadAction === "HIT_AND_RUN" && myAct === 0 && mySwappedOnce === 0)
    ) {
      myReadyMove = -1;
    } else if (
      !oppSuboptimalBranch &&
      (priors.oppOptimalTimingRate ?? 0.92) >= 0.55 &&
      oppReadyMove >= 0 &&
      myReadyMove < 0 &&
      branchDepth === 0 &&
      oppCur.fastTurns !== myCur.fastTurns &&
      myCur.fastTurns > 1 &&
      myFastCd === 0 &&
      oppHpCur * 4 > oppCur.maxHp &&
      myHpCur > oppBestDmg &&
      oppEnCur + oppCur.fastEnergyGain <= 100
    ) {
      oppReadyMove = -1;
    }

    // Level 2B Adversarial Swap-Catch stress event
    if (
      catchAttemptResistorSlot >= 1 &&
      catchAttemptResistorSlot <= 2 &&
      oppCatchUsed === 0 &&
      oppAct === 0 &&
      oppSwapCd === 0 &&
      myReadyMove >= 0 &&
      catchAttemptResistorSlot !== oppAct
    ) {
      const catchHp = catchAttemptResistorSlot === 1 ? oppHp1 : oppHp2;
      if (catchHp > 0 && getChargedTypeMultiplier(myCur, oppTeam[catchAttemptResistorSlot], myReadyMove, myHangry) <= 0.65) {
        oppCatchUsed = 1;
        oppAct = catchAttemptResistorSlot;
        oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0;
        oppSwapCd = SWAP_LOCK_TURNS;
        myBestDmg = chargedDamageScalar(myCur, oppTeam[oppAct], myReadyMove, myAtkStg, 0, getChargedTypeMultiplier(myCur, oppTeam[oppAct], myReadyMove, myHangry));
      }
    }

    const activeOppNow = oppTeam[oppAct];
    const activeOppHpNow = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;
    const activeOppEnNow = oppAct === 0 ? oppEn0 : oppAct === 1 ? oppEn1 : oppEn2;

    // CMP handling including deterministic 0.5/0.5 tie when effAtk matches closely
    const bothFire = myReadyMove >= 0 && oppReadyMove >= 0;
    const myCmpAtk = myCur.cmpAtk;
    const oppCmpAtk = activeOppNow.cmpAtk;
    const isCmpTie = Math.abs(myCmpAtk - oppCmpAtk) <= 1e-4;
    if (bothFire && isCmpTie && branchDepth === 0 && cmpOrderOverride === 0) {
      cmpIntScratch[0] = myHp0; cmpIntScratch[1] = myHp1; cmpIntScratch[2] = myHp2;
      cmpIntScratch[3] = oppHp0; cmpIntScratch[4] = oppHp1; cmpIntScratch[5] = oppHp2;
      cmpIntScratch[6] = myEn0; cmpIntScratch[7] = myEn1; cmpIntScratch[8] = myEn2;
      cmpIntScratch[9] = oppEn0; cmpIntScratch[10] = oppEn1; cmpIntScratch[11] = oppEn2;
      cmpIntScratch[12] = myAct; cmpIntScratch[13] = oppAct;
      cmpIntScratch[14] = myAtkStg; cmpIntScratch[15] = myDefStg;
      cmpIntScratch[16] = oppAtkStg; cmpIntScratch[17] = oppDefStg;
      cmpIntScratch[18] = myShields; cmpIntScratch[19] = oppShields;
      cmpIntScratch[20] = mySwapCd; cmpIntScratch[21] = oppSwapCd;
      cmpIntScratch[22] = mySwappedOnce; cmpIntScratch[23] = didHitCharge;
      cmpIntScratch[24] = myHangry; cmpIntScratch[25] = oppHangry;
      const meFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpIntScratch, 1, -1, oppSuboptimalBranch, allowOppLeadBailout);
      const oppFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpIntScratch, -1, -1, oppSuboptimalBranch, allowOppLeadBailout);
      const avgRating = Math.round(0.5 * meFirst.rating + 0.5 * oppFirst.rating);
      return finalizeTelemetry(avgRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, avgRating);
    }
    const myWinsCmp = cmpOrderOverride > 0 ? true : cmpOrderOverride < 0 ? false : isCmpTie ? true : myCmpAtk > oppCmpAtk;

    const executeMyCharged = (recomputeDmg = false, allowTurnAdvanceBranch = true): number => {
      const m = myReadyMove;
      const cost = myCur.cMoveCost[m];
      if (myAct === 0) myEn0 = Math.max(0, myEn0 - cost);
      else if (myAct === 1) myEn1 = Math.max(0, myEn1 - cost);
      else myEn2 = Math.max(0, myEn2 - cost);
      didHitCharge = 1;
      chargedThrowsTotal++;

      const dmg = recomputeDmg
        ? chargedDamageScalar(myCur, activeOppNow, m, myAtkStg, oppDefStg, getChargedTypeMultiplier(myCur, activeOppNow, m, myHangry))
        : myBestDmg;
      const isMoveStab = (myCur.cMoveTypeMult[m] || 1) > 1.05;
      const willOppShield = shouldShieldLogisticZeroGc(dmg, activeOppHpNow, activeOppNow.maxHp, oppShields, cost, activeOppEnNow, priors, oppSuboptimalBranch, isMoveStab);
      if (willOppShield) {
        oppShields--;
        if (turn < firstShieldStripTurn) firstShieldStripTurn = turn;
        chargedDmgTotal += 1;
        if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - 1);
        else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - 1);
        else oppHp2 = Math.max(0, oppHp2 - 1);
      } else {
        chargedDmgTotal += Math.min(dmg, activeOppHpNow);
        if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - dmg);
        else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - dmg);
        else oppHp2 = Math.max(0, oppHp2 - dmg);
      }
      if (myCur.isMorpeko) myHangry ^= 1;

      const bChance = myCur.cBuffChance[m];
      if (bChance > 0) {
        if (bChance >= 0.99 || branchDepth >= 1) {
          if (bChance >= 0.99) {
            myAtkStg = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
            myDefStg = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
            oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
            oppDefStg = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
          }
        } else if (allowTurnAdvanceBranch) {
          branchIntScratch[0] = myHp0; branchIntScratch[1] = myHp1; branchIntScratch[2] = myHp2;
          branchIntScratch[3] = oppHp0; branchIntScratch[4] = oppHp1; branchIntScratch[5] = oppHp2;
          branchIntScratch[6] = myEn0; branchIntScratch[7] = myEn1; branchIntScratch[8] = myEn2;
          branchIntScratch[9] = oppEn0; branchIntScratch[10] = oppEn1; branchIntScratch[11] = oppEn2;
          branchIntScratch[12] = myAct; branchIntScratch[13] = oppAct;
          branchIntScratch[14] = myAtkStg; branchIntScratch[15] = myDefStg;
          branchIntScratch[16] = oppAtkStg; branchIntScratch[17] = oppDefStg;
          branchIntScratch[18] = myShields; branchIntScratch[19] = oppShields;
          branchIntScratch[20] = mySwapCd; branchIntScratch[21] = oppSwapCd;
          branchIntScratch[22] = mySwappedOnce; branchIntScratch[23] = didHitCharge;
          branchIntScratch[24] = myHangry; branchIntScratch[25] = oppHangry;

          const noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout);
          branchIntScratch[14] = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
          branchIntScratch[15] = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
          branchIntScratch[16] = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
          branchIntScratch[17] = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
          const withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout);

          return Math.round(bChance * withProc.rating + (1 - bChance) * noProc.rating);
        }
      }
      myFastCd = 1;
      return -1;
    };

    const executeOppCharged = (recomputeDmg = false, allowTurnAdvanceBranch = true): number => {
      const m = oppReadyMove;
      const cost = activeOppNow.cMoveCost[m];
      if (oppAct === 0) oppEn0 = Math.max(0, oppEn0 - cost);
      else if (oppAct === 1) oppEn1 = Math.max(0, oppEn1 - cost);
      else oppEn2 = Math.max(0, oppEn2 - cost);

      const dmg = recomputeDmg
        ? chargedDamageScalar(activeOppNow, myCur, m, oppAtkStg, myDefStg, getChargedTypeMultiplier(activeOppNow, myCur, m, oppHangry))
        : oppBestDmg;
      const willMyShield = shouldShieldLogisticZeroGc(dmg, myHpCur, myCur.maxHp, myShields, cost, myEnCur, priors);
      if (willMyShield) {
        myShields--;
        if (myAct === 0) myHp0 = Math.max(0, myHp0 - 1);
        else if (myAct === 1) myHp1 = Math.max(0, myHp1 - 1);
        else myHp2 = Math.max(0, myHp2 - 1);
      } else {
        if (myAct === 0) myHp0 = Math.max(0, myHp0 - dmg);
        else if (myAct === 1) myHp1 = Math.max(0, myHp1 - dmg);
        else myHp2 = Math.max(0, myHp2 - dmg);
      }
      if (activeOppNow.isMorpeko) oppHangry ^= 1;
      const bChance = activeOppNow.cBuffChance[m];
      if (bChance > 0) {
        if (bChance >= 0.99 || branchDepth >= 1) {
          if (bChance >= 0.99) {
            oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + activeOppNow.cSelfAtk[m]));
            oppDefStg = Math.max(-4, Math.min(4, oppDefStg + activeOppNow.cSelfDef[m]));
            myAtkStg = Math.max(-4, Math.min(4, myAtkStg + activeOppNow.cOppAtk[m]));
            myDefStg = Math.max(-4, Math.min(4, myDefStg + activeOppNow.cOppDef[m]));
          }
        } else if (allowTurnAdvanceBranch) {
          branchIntScratch[0] = myHp0; branchIntScratch[1] = myHp1; branchIntScratch[2] = myHp2;
          branchIntScratch[3] = oppHp0; branchIntScratch[4] = oppHp1; branchIntScratch[5] = oppHp2;
          branchIntScratch[6] = myEn0; branchIntScratch[7] = myEn1; branchIntScratch[8] = myEn2;
          branchIntScratch[9] = oppEn0; branchIntScratch[10] = oppEn1; branchIntScratch[11] = oppEn2;
          branchIntScratch[12] = myAct; branchIntScratch[13] = oppAct;
          branchIntScratch[14] = myAtkStg; branchIntScratch[15] = myDefStg;
          branchIntScratch[16] = oppAtkStg; branchIntScratch[17] = oppDefStg;
          branchIntScratch[18] = myShields; branchIntScratch[19] = oppShields;
          branchIntScratch[20] = mySwapCd; branchIntScratch[21] = oppSwapCd;
          branchIntScratch[22] = mySwappedOnce; branchIntScratch[23] = didHitCharge;
          branchIntScratch[24] = myHangry; branchIntScratch[25] = oppHangry;

          const noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout);
          branchIntScratch[16] = Math.max(-4, Math.min(4, oppAtkStg + activeOppNow.cSelfAtk[m]));
          branchIntScratch[17] = Math.max(-4, Math.min(4, oppDefStg + activeOppNow.cSelfDef[m]));
          branchIntScratch[14] = Math.max(-4, Math.min(4, myAtkStg + activeOppNow.cOppAtk[m]));
          branchIntScratch[15] = Math.max(-4, Math.min(4, myDefStg + activeOppNow.cOppDef[m]));
          const withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout);

          return Math.round(bChance * withProc.rating + (1 - bChance) * noProc.rating);
        }
      }
      oppFastCd = 1;
      return -1;
    };

    if (bothFire) {
      if (myWinsCmp) {
        const earlyRating = executeMyCharged(false, false);
        if (earlyRating >= 0) {
          return finalizeTelemetry(earlyRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, earlyRating);
        }
        const remOpp = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;
        if (remOpp > 0) {
          const oppEarly = executeOppCharged(true, true);
          if (oppEarly >= 0) {
            return finalizeTelemetry(oppEarly / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly);
          }
        }
      } else {
        const oppEarly = executeOppCharged(false, false);
        if (oppEarly >= 0) {
          return finalizeTelemetry(oppEarly / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly);
        }
        const remMy = myAct === 0 ? myHp0 : myAct === 1 ? myHp1 : myHp2;
        if (remMy > 0) {
          const earlyRating = executeMyCharged(true, true);
          if (earlyRating >= 0) {
            return finalizeTelemetry(earlyRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, earlyRating);
          }
        }
      }
      continue;
    } else if (myReadyMove >= 0) {
      const earlyRating = executeMyCharged();
      if (earlyRating >= 0) {
        return finalizeTelemetry(earlyRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, earlyRating);
      }
      continue;
    } else if (oppReadyMove >= 0) {
      const oppEarly = executeOppCharged();
      if (oppEarly >= 0) {
        return finalizeTelemetry(oppEarly / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly);
      }
      continue;
    }

    // Fast move ticks
    if (myFastCd === 0) {
      const fDmg = fastDamageScalar(myCur, activeOppNow, myAtkStg, oppDefStg, getFastTypeMultiplier(myCur, activeOppNow));
      fastDmgTotal += Math.min(fDmg, activeOppHpNow);
      if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - fDmg);
      else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - fDmg);
      else oppHp2 = Math.max(0, oppHp2 - fDmg);

      if (myAct === 0) myEn0 = Math.min(100, myEn0 + myCur.fastEnergyGain);
      else if (myAct === 1) myEn1 = Math.min(100, myEn1 + myCur.fastEnergyGain);
      else myEn2 = Math.min(100, myEn2 + myCur.fastEnergyGain);
      myFastCd = myCur.fastTurns - 1;
    } else {
      myFastCd--;
    }

    if (oppFastCd === 0) {
      const oDmg = fastDamageScalar(activeOppNow, myCur, oppAtkStg, myDefStg, getFastTypeMultiplier(activeOppNow, myCur));
      if (myAct === 0) myHp0 = Math.max(0, myHp0 - oDmg);
      else if (myAct === 1) myHp1 = Math.max(0, myHp1 - oDmg);
      else myHp2 = Math.max(0, myHp2 - oDmg);

      if (oppAct === 0) oppEn0 = Math.min(100, oppEn0 + activeOppNow.fastEnergyGain);
      else if (oppAct === 1) oppEn1 = Math.min(100, oppEn1 + activeOppNow.fastEnergyGain);
      else oppEn2 = Math.min(100, oppEn2 + activeOppNow.fastEnergyGain);
      oppFastCd = activeOppNow.fastTurns - 1;
    } else {
      oppFastCd--;
    }
  }

  return finalizeTelemetry(0.5, SIM_TURN_CAP, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn);
}

function finalizeTelemetry(
  _winIndicator: number,
  turn: number,
  myTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  oppTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  myHp0: number, myHp1: number, myHp2: number,
  oppHp0: number, oppHp1: number, oppHp2: number,
  fastDmg: number,
  chargedDmg: number,
  chargedThrows: number,
  firstStripTurn: number,
  overrideRating?: number
): Sim3v3Telemetry {
  const myRemRatio =
    (Math.max(0, myHp0) / myTeam[0].maxHp +
      Math.max(0, myHp1) / myTeam[1].maxHp +
      Math.max(0, myHp2) / myTeam[2].maxHp) / 3;
  const oppRemRatio =
    (Math.max(0, oppHp0) / oppTeam[0].maxHp +
      Math.max(0, oppHp1) / oppTeam[1].maxHp +
      Math.max(0, oppHp2) / oppTeam[2].maxHp) / 3;
  const rating = overrideRating !== undefined
    ? Math.max(0, Math.min(1000, overrideRating))
    : Math.max(0, Math.min(1000, Math.round(500 + (myRemRatio - oppRemRatio) * 500)));
  const totalDmg = Math.max(1, fastDmg + chargedDmg);
  const psiBeat = Math.max(0, Math.min(1, fastDmg / totalDmg));
  const psiPace = Math.max(0, Math.min(1, (chargedThrows * 0.14) + Math.max(0, 1 - firstStripTurn / 120) * 0.55));
  const psiBulk = Math.max(0, Math.min(1, myRemRatio * 1.15));
  return { rating, psiBeat, psiPace, psiBulk, turnCount: turn };
}

/**
 * Evaluates a Stage 1 trio across Fog-of-War Level 2A + Adversarial Level 2B Swap-Catch stress test.
 */
export function evaluateTrioDeepFogOfWar(
  trio: Stage1ShortlistTrio,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  runAdversarialPass2B: boolean = true,
  staticCoreBrOverride?: number
): { evDeep: number; sFinal: number; simWinPct: number; rawMatrixCoreBr: number; psiBeat: number; psiPace: number; psiBulk: number; leadPlaybook: LeadPlaybookEntry[] } {
  const league = trio.league;
  const myTeam: [PackedCombatant, PackedCombatant, PackedCombatant] = [
    packCombatantForLeague(trio.slots[0].member, league),
    packCombatantForLeague(trio.slots[1].member, league),
    packCombatantForLeague(trio.slots[2].member, league)
  ];

  const leadDebuffIdx = findSelfDebuffMoveIdx(myTeam[0]);
  const leadHasNonDebuff = hasNonDebuffChargedMove(myTeam[0]);
  const leadList = coreDist.metaTargets.slice(0, 8);
  const pivotTargets: Array<1 | 2> = trio.archetype === "ABB" ? [1] : [1, 2];

  let totalEv = 0;
  let totalW = 0;
  let beatAcc = 0;
  let paceAcc = 0;
  let bulkAcc = 0;
  const leadPlaybook: LeadPlaybookEntry[] = [];

  const packCache = new Map<string, PackedCombatant>();
  const getOppPacked = (rawName: string): PackedCombatant => {
    const k = rawName.toLowerCase();
    const cached = packCache.get(k);
    if (cached) return cached;
    const rec = getRecommendedMovesForPokemon(rawName, league);
    const m = resolveMegaScaledMember(
      {
        id: `sim-opp-${k}`,
        name: rec?.name || rawName,
        cp: rec?.cp || 1500,
        fastMove: rec?.fastMove || "Quick Attack",
        chargedMove1: rec?.chargedMove1 || "Body Slam",
        chargedMove2: rec?.chargedMove2 || "Surf",
        ivs: rec?.defaultIvs
      },
      league,
      { useRaidHundoMegaIv: false, isBestBuddy: false }
    );
    const p = packCombatantForLeague(m, league);
    packCache.set(k, p);
    return p;
  };

  for (const m1Target of leadList) {
    const pM1 = getOppPacked(m1Target.name);
    const condCores = coreDist.top25Cores
      .filter((c) => c.oppA === m1Target.name || c.oppB === m1Target.name)
      .slice(0, 3);
    const fallbackCores =
      condCores.length > 0
        ? condCores
        : [
            { oppA: m1Target.name, oppB: coreDist.metaTargets[1]?.name || m1Target.name, weight: 0.6 },
            { oppA: m1Target.name, oppB: coreDist.metaTargets[2]?.name || m1Target.name, weight: 0.4 }
          ];

    const buildOppTri = (core: { oppA: string; oppB: string; weight: number }): [PackedCombatant, PackedCombatant, PackedCombatant] => {
      const partnerName = core.oppA === m1Target.name ? core.oppB : core.oppA;
      const thirdName = coreDist.metaTargets.find((x) => x.name !== m1Target.name && x.name !== partnerName)?.name || partnerName;
      return [pM1, getOppPacked(partnerName), getOppPacked(thirdName)];
    };

    const wSkilled = Math.max(
      0.7,
      Math.min(
        0.92,
        (priors.minimaxRationalityAlpha ?? 0.65) + 0.15 + ((priors.activeUserElo ?? 2200) - 2000) * 0.00016
      )
    );

    const evalAction = (action: LeadPlaybookAction, pIdx: 1 | 2) => {
      let actEv = 0;
      let actW = 0;
      let bSum = 0;
      let pSum = 0;
      let kSum = 0;
      let disqualified = false;
      for (const core of fallbackCores) {
        const oppTri = buildOppTri(core);
        const res = rollout3v3ZeroGc(myTeam, oppTri, action, pIdx, priors, 0, 0, null, 0, -1, false);
        if (action === "HIT_AND_RUN" && res.rating === 0) disqualified = true;
        const cw = Math.max(0.05, core.weight);
        actEv += res.rating * cw;
        bSum += res.psiBeat * cw;
        pSum += res.psiPace * cw;
        kSum += res.psiBulk * cw;
        actW += cw;
      }
      const evSkilled = actW > 0 ? actEv / actW : 500;
      const mistakeTri = buildOppTri(fallbackCores[0]);
      const mistakeRes = rollout3v3ZeroGc(myTeam, mistakeTri, action, pIdx, priors, 0, 0, null, 0, -1, true);
      if (action === "HIT_AND_RUN" && mistakeRes.rating === 0) disqualified = true;
      const evMistake = mistakeRes.rating;
      const blendedEv = disqualified ? -1 : wSkilled * evSkilled + (1 - wSkilled) * evMistake;
      return {
        meanEv: blendedEv,
        evSkilled,
        evMistake,
        psiBeat: actW > 0 ? bSum / actW : 0.5,
        psiPace: actW > 0 ? pSum / actW : 0.5,
        psiBulk: actW > 0 ? kSum / actW : 0.5
      };
    };

    const simLead1v1 = Math.round(scoreHeadToHeadZeroGc(myTeam[0], pM1, myTeam[0].maxHp, pM1.maxHp));
    const matrixLead1v1 = trio.slots[0].ratingsByTarget.get(m1Target.name)?.r11 ?? simLead1v1;
    const lead1v1 = Math.round(0.75 * simLead1v1 + 0.25 * matrixLead1v1);
    const stayLockBr =
      trio.archetype === "ABB"
        ? priors.abbLeadStayMinBr ?? 560
        : trio.archetype === "DUO"
        ? Math.min(545, priors.duoLeadStayMinBr ?? 540)
        : Math.min(545, priors.abcLeadStayMinBr ?? 550);
    const minPivotBr =
      trio.archetype === "ABB"
        ? priors.abbBaitMinBr ?? 465
        : trio.archetype === "DUO"
        ? priors.duoSoftLoseMinBr ?? 480
        : priors.abcSoftLoseMinBr ?? 470;

    const stayRes = evalAction("STAY", 1);
    let bestPivotRes = { meanEv: -1, evSkilled: 500, evMistake: 500, psiBeat: 0.5, psiPace: 0.5, psiBulk: 0.5 };
    let bestPivotIdx: 1 | 2 = 1;
    if (lead1v1 < stayLockBr) {
      for (const pIdx of pivotTargets) {
        const pivot1v1 =
          trio.slots[pIdx].ratingsByTarget.get(m1Target.name)?.r11 ??
          Math.round(scoreHeadToHeadZeroGc(myTeam[pIdx], pM1, myTeam[pIdx].maxHp, pM1.maxHp));
        const r = evalAction("PIVOT", pIdx);
        // Anti-Sacrifice PIVOT Guard
        if (pivot1v1 < minPivotBr && !(lead1v1 < 400 && r.meanEv - stayRes.meanEv > 50)) {
          continue;
        }
        if (r.meanEv > bestPivotRes.meanEv) {
          bestPivotRes = r;
          bestPivotIdx = pIdx;
        }
      }
    }

    let bestAction: LeadPlaybookAction = stayRes.meanEv >= bestPivotRes.meanEv ? "STAY" : "PIVOT";
    let bestActionEv = Math.max(stayRes.meanEv, bestPivotRes.meanEv);
    let chosenPivotIdx: 1 | 2 = bestAction === "STAY" ? 1 : bestPivotIdx;
    let bestBeat = bestAction === "STAY" ? stayRes.psiBeat : bestPivotRes.psiBeat;
    let bestPace = bestAction === "STAY" ? stayRes.psiPace : bestPivotRes.psiPace;
    let bestBulk = bestAction === "STAY" ? stayRes.psiBulk : bestPivotRes.psiBulk;

    // 4-Gate HIT_AND_RUN check (suppressed when Lead A has an SE >=1.55x non-debuff move like Moonblast vs Palkia-O)
    const leadHasSeNonDebuff = hasNonDebuffSuperEffectiveChargedMove(myTeam[0], pM1);
    const allowHrEval =
      leadDebuffIdx >= 0 &&
      !leadHasSeNonDebuff &&
      !(stayRes.meanEv >= 550 && leadHasNonDebuff);
    if (allowHrEval) {
      for (const pIdx of pivotTargets) {
        const hr = evalAction("HIT_AND_RUN", pIdx);
        if (hr.meanEv >= Math.max(stayRes.meanEv, bestPivotRes.meanEv) + 15.0 && hr.meanEv > bestActionEv) {
          bestAction = "HIT_AND_RUN";
          bestActionEv = hr.meanEv;
          chosenPivotIdx = pIdx;
          bestBeat = hr.psiBeat;
          bestPace = hr.psiPace;
          bestBulk = hr.psiBulk;
        }
      }
    }

    // Level 2B Adversarial Sacrificial Swap-Catch check
    let catchWarnSuffix = "";
    const pCatch = Math.max(0, Math.min(0.45, priors.oppCatchAttemptRate ?? 0.091));
    if (runAdversarialPass2B && pCatch > 0.01 && bestAction !== "PIVOT") {
      const primaryMoveIdx = bestAction === "HIT_AND_RUN" && leadDebuffIdx >= 0 ? leadDebuffIdx : 0;
      let worstDrop = 0;
      let worstResistorName = "";
      let catchEvSum = 0;
      let catchW = 0;
      for (const core of fallbackCores) {
        const oppTri = buildOppTri(core);
        let rIdx = -1;
        for (const candIdx of [1, 2] as const) {
          if (getChargedTypeMultiplier(myTeam[0], oppTri[candIdx], primaryMoveIdx) <= 0.65) {
            rIdx = candIdx;
            break;
          }
        }
        const cw = Math.max(0.05, core.weight);
        if (rIdx > 0) {
          const caught = rollout3v3ZeroGc(myTeam, oppTri, bestAction, chosenPivotIdx, priors, 0, 0, null, 0, rIdx, false);
          catchEvSum += caught.rating * cw;
          const drop = bestActionEv - caught.rating;
          if (drop > worstDrop) {
            worstDrop = drop;
            worstResistorName = oppTri[rIdx].name;
          }
        } else {
          catchEvSum += bestActionEv * cw;
        }
        catchW += cw;
      }
      if (catchW > 0 && worstDrop > 0) {
        const meanCaught = catchEvSum / catchW;
        bestActionEv = (1 - pCatch) * bestActionEv + pCatch * meanCaught;
        if (worstDrop >= 45 && worstResistorName) {
          catchWarnSuffix = ` · ⚠️ Catch risk → ${worstResistorName}`;
        }
      }
    }

    const wLead = Math.max(0.01, m1Target.roleLeadWeight || m1Target.weight);
    totalEv += bestActionEv * wLead;
    beatAcc += bestBeat * wLead;
    paceAcc += bestPace * wLead;
    bulkAcc += bestBulk * wLead;
    totalW += wLead;

    if (leadPlaybook.length < 8) {
      const baseNote =
        bestAction === "STAY"
          ? lead1v1 >= 585
            ? "Dom farm"
            : lead1v1 >= 530
            ? "1S pressure"
            : "Soft play · hold switch"
          : bestAction === "HIT_AND_RUN"
          ? "1st nuke + bail"
          : bestPivotRes.evMistake - bestPivotRes.evSkilled >= 45
          ? "Bait-punish upside"
          : trio.archetype === "ABB"
          ? "Bait · draw counter"
          : "Safe-swap reset";
      leadPlaybook.push({
        oppLead: m1Target.name,
        action: bestAction,
        pivotTarget: bestAction === "STAY" ? undefined : trio.slots[chosenPivotIdx].name,
        note: `${baseNote}${catchWarnSuffix}`
      });
    }
  }

  const evDeep = totalW > 0 ? totalEv / totalW : 500;
  const sDeepCore = 555 + 1.05 * (evDeep - 500);
  const rawMatrixCoreBr =
    staticCoreBrOverride ?? Math.round(600 + (trio.stage1Score - 500) * 1.1);
  const sFinal = Math.round(0.65 * sDeepCore + 0.35 * rawMatrixCoreBr);
  const simWinPct = Math.round((100 / (1 + Math.exp(-0.006 * (evDeep - 500)))) * 10) / 10;

  return {
    evDeep,
    sFinal,
    simWinPct,
    rawMatrixCoreBr,
    psiBeat: totalW > 0 ? beatAcc / totalW : 0.5,
    psiPace: totalW > 0 ? paceAcc / totalW : 0.5,
    psiBulk: totalW > 0 ? bulkAcc / totalW : 0.5,
    leadPlaybook
  };
}

export interface Stage2ProgressEvent {
  subPhase: "stage2_sim" | "stage2_apex" | "stage2_select";
  arch: TeamArchetype;
  archIndex: number;
  archTotal: number;
  current: number;
  total: number;
  detail: string;
}

/**
 * Multi-Archetype Coordinator (`ABC -> ABB -> DUO`) enforcing:
 * - Cross-archetype `globalUsedUnorderedTrios` disjointness
 * - Tiered species caps (`<= 4` Staple / `<= 2` Off-Meta globally, exempting Featured picks)
 * - Two-stage intra-archetype overlap (`maxShared <= 1` primary, `<= 2 && diff Lead` fallback)
 * - 5 Curated Playstyle Slots (`BEST_OVERALL`, `BEATDOWN`, `PACE`, `BULK`, `SPICE`) w/ calibrated `sFinal`
 */
export function* selectCuratedSlotsAcrossArchetypesGen(
  shortlistsByArchAndSlot: Record<TeamArchetype, Record<TempoSlotKind, Stage1ShortlistTrio[]>>,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  opts?: {
    featuredPokemon?: string[];
    isMasterLeague?: boolean;
    computeStaticCoreBr?: (trio: Stage1ShortlistTrio) => number;
    poolNodes?: Stage1CandidateNode[];
    metaTargets?: MetaTargetWeight[];
    isMonotypeCup?: boolean;
  }
): Generator<
  Stage2ProgressEvent,
  Record<TeamArchetype, Record<TempoSlotKind, CuratedStage2Result | null>>,
  void
> {
  const archOrder: TeamArchetype[] = ["ABC", "ABB", "DUO"];
  const featSet = new Set((opts?.featuredPokemon || []).map((f) => f.trim().toLowerCase()).filter(Boolean));
  const globalUsedUnorderedTrios = new Set<string>();
  const globalSpeciesCounts = new Map<number, number>();
  const globalPairCounts = new Map<string, number>();
  const minViableWinPct = opts?.isMasterLeague ? 50.0 : 48.0;
  const nNorm = opts?.isMasterLeague ? 60 : 120;
  const effTargets = opts?.metaTargets?.length ? opts.metaTargets : coreDist.metaTargets;
  const isMonotypeCup = Boolean(opts?.isMonotypeCup);

  const nodeById = new Map<string, Stage1CandidateNode>();
  const stdNodeByNameLower = new Map<string, Stage1CandidateNode>();
  for (const n of opts?.poolNodes || []) {
    nodeById.set(n.id, n);
    const nKey = n.member.name.trim().toLowerCase();
    if (!n.isAltMoveset && !n.isLegacyUpgradeTarget && !stdNodeByNameLower.has(nKey)) {
      stdNodeByNameLower.set(nKey, n);
    }
  }
  for (const archKey of Object.keys(shortlistsByArchAndSlot) as TeamArchetype[]) {
    const slotMap = shortlistsByArchAndSlot[archKey];
    if (!slotMap) continue;
    for (const sk of Object.keys(slotMap) as TempoSlotKind[]) {
      for (const t of slotMap[sk] || []) {
        for (const n of t.slots) {
          if (!nodeById.has(n.id)) nodeById.set(n.id, n);
          const nKey = n.member.name.trim().toLowerCase();
          if (!n.isAltMoveset && !n.isLegacyUpgradeTarget && !stdNodeByNameLower.has(nKey)) {
            stdNodeByNameLower.set(nKey, n);
          }
        }
      }
    }
  }

  const trioKeyFn = (trio: Stage1ShortlistTrio): string =>
    trio.slots.map((s) => s.dex).sort((a, b) => a - b).join(",");
  const resSlotKey = (trio: Stage1ShortlistTrio): string =>
    trio.slots.map((s) => s.id).join("||");
  const isFeatSlot = (s: { name: string; baseKey: string }): boolean =>
    featSet.has(s.name.toLowerCase()) || featSet.has(s.baseKey.toLowerCase());
  const trioPairEntries = (trio: Stage1ShortlistTrio): Array<[string, boolean]> => {
    const s = trio.slots;
    const pk = (a: number, b: number) => (a <= b ? `${a}|${b}` : `${b}|${a}`);
    return [
      [pk(s[0].dex, s[1].dex), isFeatSlot(s[0]) && isFeatSlot(s[1])],
      [pk(s[0].dex, s[2].dex), isFeatSlot(s[0]) && isFeatSlot(s[2])],
      [pk(s[1].dex, s[2].dex), isFeatSlot(s[1]) && isFeatSlot(s[2])]
    ];
  };
  const toStdNode = (s: Stage1CandidateNode): Stage1CandidateNode => {
    const match = stdNodeByNameLower.get(s.member.name.trim().toLowerCase());
    if (match && match.dex === s.dex && match.member.cp === s.member.cp) {
      return match;
    }
    return {
      ...s,
      id: `${s.name}#${s.standardFastMove}/${s.standardCharged1}/${s.standardCharged2}`,
      isAltMoveset: false,
      isSpiceTechMoveset: false,
      dropsLegacyMove: false,
      addsHeavySelfDebuff: false,
      deltaEvVsStd: 0,
      maxCounterFlipGain: 0,
      member: {
        ...s.member,
        fastMove: s.standardFastMove,
        chargedMove1: s.standardCharged1,
        chargedMove2: s.standardCharged2
      }
    };
  };

  const evalCache = new Map<string, CuratedStage2Result>();
  const evalCached = (trio: Stage1ShortlistTrio): CuratedStage2Result => {
    const ck = `${trio.archetype}::${resSlotKey(trio)}`;
    const prev = evalCache.get(ck);
    if (prev) return prev;
    const staticBr = opts?.computeStaticCoreBr ? opts.computeStaticCoreBr(trio) : undefined;
    const sim = evaluateTrioDeepFogOfWar(trio, coreDist, priors, true, staticBr);
    const wrapped: CuratedStage2Result = {
      trio,
      evDeep: sim.evDeep,
      sFinal: sim.sFinal,
      simWinPct: sim.simWinPct,
      rawMatrixCoreBr: sim.rawMatrixCoreBr,
      psiBeat: sim.psiBeat,
      psiPace: sim.psiPace,
      psiBulk: sim.psiBulk,
      leadPlaybook: sim.leadPlaybook
    };
    evalCache.set(ck, wrapped);
    return wrapped;
  };
  const rebuildTrioWithSlots = (
    base: Stage1ShortlistTrio,
    newSlots: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode],
    idPrefix: string
  ): Stage1ShortlistTrio => ({
    ...base,
    id: `${idPrefix}-${base.archetype}-${base.tempoSlot}-${newSlots.map((n) => n.id).join("-")}`,
    slots: newSlots,
    zBeat: (newSlots[0].zBeat + newSlots[1].zBeat + newSlots[2].zBeat) / 3,
    zPace: (newSlots[0].zPace + newSlots[1].zPace + newSlots[2].zPace) / 3,
    zBulk: (newSlots[0].zBulk + newSlots[1].zBulk + newSlots[2].zBulk) / 3,
    leadEv: newSlots[0].metaEv1v1,
    swapEv: newSlots[1].metaEv1v1,
    closerEv: newSlots[2].metaEv1v1
  });
  const sDeepFromEv = (evDeep: number): number => 600 + 1.25 * (evDeep - 500);

  const results: Record<TeamArchetype, Record<TempoSlotKind, CuratedStage2Result | null>> = {
    ABC: { BEST_OVERALL: null, BEATDOWN: null, PACE: null, BULK: null, SPICE: null },
    ABB: { BEST_OVERALL: null, BEATDOWN: null, PACE: null, BULK: null, SPICE: null },
    DUO: { BEST_OVERALL: null, BEATDOWN: null, PACE: null, BULK: null, SPICE: null }
  };

  for (let archIdx = 0; archIdx < archOrder.length; archIdx++) {
    const arch = archOrder[archIdx];
    const shortlistsBySlot = shortlistsByArchAndSlot[arch];
    const evaluatedPool: CuratedStage2Result[] = [];
    const seenPoolKeys = new Set<string>();
    const seenInputKeys = new Set<string>();
    const allCands = [
      ...(shortlistsBySlot?.BEST_OVERALL || []),
      ...(shortlistsBySlot?.BEATDOWN || []),
      ...(shortlistsBySlot?.PACE || []),
      ...(shortlistsBySlot?.BULK || []),
      ...(shortlistsBySlot?.SPICE || [])
    ];
    const uniqueCands: Stage1ShortlistTrio[] = [];
    for (const trio of allCands) {
      const k = trio.slots
        .map((s) => `${s.dex}:${isShadowPokemonName(s.name) ? "S" : "N"}:${s.member.fastMove}:${s.member.chargedMove1}:${s.member.chargedMove2}`)
        .sort()
        .join("|");
      if (seenInputKeys.has(k)) continue;
      seenInputKeys.add(k);
      uniqueCands.push(trio);
    }
    const uniqueTotal = uniqueCands.length;
    yield {
      subPhase: "stage2_sim",
      arch,
      archIndex: archIdx,
      archTotal: archOrder.length,
      current: 0,
      total: uniqueTotal,
      detail: `Deep 3v3 Turn Sim [${arch}] (0/${uniqueTotal} trios)...`
    };

    for (let candIdx = 0; candIdx < uniqueTotal; candIdx++) {
      const trio = uniqueCands[candIdx];
      yield {
        subPhase: "stage2_sim",
        arch,
        archIndex: archIdx,
        archTotal: archOrder.length,
        current: candIdx + 1,
        total: uniqueTotal,
        detail: `Deep 3v3 Turn Sim [${arch}] (${candIdx + 1}/${uniqueTotal} trios)`
      };
      let candRes = evalCached(trio);
      // Mandatory Stage 2 Head-to-Head Alt-Moveset Gate
      if (trio.slots.some((s) => s.isAltMoveset)) {
        const stdSlots: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode] = [
          trio.slots[0].isAltMoveset ? toStdNode(trio.slots[0]) : trio.slots[0],
          trio.slots[1].isAltMoveset ? toStdNode(trio.slots[1]) : trio.slots[1],
          trio.slots[2].isAltMoveset ? toStdNode(trio.slots[2]) : trio.slots[2]
        ];
        const stdRes = evalCached(rebuildTrioWithSlots(trio, stdSlots, "std"));
        const sDeepAlt = sDeepFromEv(candRes.evDeep);
        const sDeepStd = sDeepFromEv(stdRes.evDeep);
        if (!(sDeepAlt >= sDeepStd + 6.0 && candRes.simWinPct >= stdRes.simWinPct)) {
          candRes = stdRes;
        }
      }
      const rk = resSlotKey(candRes.trio);
      if (!seenPoolKeys.has(rk)) {
        seenPoolKeys.add(rk);
        evaluatedPool.push(candRes);
      }
    }

    // Apex Form Sibling Priority Check
    const apexLosingKeys = new Set<string>();
    const basePoolSnapshot = [...evaluatedPool];
    for (let apexIdx = 0; apexIdx < basePoolSnapshot.length; apexIdx++) {
      const curRes = basePoolSnapshot[apexIdx];
      yield {
        subPhase: "stage2_apex",
        arch,
        archIndex: archIdx,
        archTotal: archOrder.length,
        current: apexIdx + 1,
        total: basePoolSnapshot.length,
        detail: `Deep 3v3 Turn Sim [${arch} · Apex Check] (${apexIdx + 1}/${basePoolSnapshot.length})`
      };
      const sl = curRes.trio.slots;
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const s = sl[sIdx];
        if (isFeatSlot(s) || !s.apexSiblingStdNodeId) continue;
        const apexNode = nodeById.get(s.apexSiblingStdNodeId);
        if (!apexNode) continue;
        if (sl.some((other, idx) => idx !== sIdx && other.dex === apexNode.dex)) continue;
        const apexSlots: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode] = [
          sIdx === 0 ? apexNode : sl[0],
          sIdx === 1 ? apexNode : sl[1],
          sIdx === 2 ? apexNode : sl[2]
        ];
        const apexValid =
          arch === "ABB"
            ? isValidAbbStructure(apexSlots[0], apexSlots[1], apexSlots[2], effTargets)
            : arch === "DUO"
            ? isValidDuoStructure(apexSlots[0], apexSlots[1], apexSlots[2], effTargets, isMonotypeCup)
            : isValidAbcStructure(apexSlots[0], apexSlots[1], apexSlots[2]);
        const apexRes = evalCached(rebuildTrioWithSlots(curRes.trio, apexSlots, "apex"));
        if (sDeepFromEv(curRes.evDeep) < sDeepFromEv(apexRes.evDeep) + 8.0) {
          apexLosingKeys.add(resSlotKey(curRes.trio));
          if (apexValid) {
            const rk = resSlotKey(apexRes.trio);
            if (!seenPoolKeys.has(rk)) {
              seenPoolKeys.add(rk);
              evaluatedPool.push(apexRes);
            }
          }
        }
      }
    }

    // Stage 2 Shadow Sibling Optimization Pass (evaluates Shadow <-> Non-Shadow on Top-14 trios per slot)
    const siblingByFormKey = new Map<string, Stage1CandidateNode>();
    for (const n of nodeById.values()) {
      const fk = `${n.dex}|${n.isShadow ? 1 : 0}`;
      const prev = siblingByFormKey.get(fk);
      if (!prev || ((prev.isAltMoveset || prev.isLegacyUpgradeTarget) && !n.isAltMoveset && !n.isLegacyUpgradeTarget)) {
        siblingByFormKey.set(fk, n);
      }
    }
    const shadowSeedSnapshot = [...evaluatedPool].sort((a, b) => b.sFinal - a.sFinal).slice(0, 14);
    for (let shIdx = 0; shIdx < shadowSeedSnapshot.length; shIdx++) {
      const curRes = shadowSeedSnapshot[shIdx];
      const sl = curRes.trio.slots;
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const s = sl[sIdx];
        if (isFeatSlot(s)) continue;
        if (!getShadowEligibilityForMember(s.member).eligible) continue;
        const targetShadow = !isShadowPokemonName(s.name);
        const formKey = `${s.dex}|${targetShadow ? 1 : 0}`;
        let sibNode = siblingByFormKey.get(formKey);
        if (!sibNode) {
          const toggledMember = buildShadowToggledMember(s.member, targetShadow, curRes.trio.league).member;
          const built = buildStage1NodeForMember(toggledMember, curRes.trio.league, effTargets, coreDist, false);
          if (built) {
            sibNode = built;
            siblingByFormKey.set(formKey, built);
          }
        }
        if (!sibNode) continue;
        if (sl.some((other, idx) => idx !== sIdx && other.dex === sibNode!.dex)) continue;
        const sibSlots: [Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode] = [
          sIdx === 0 ? sibNode : sl[0],
          sIdx === 1 ? sibNode : sl[1],
          sIdx === 2 ? sibNode : sl[2]
        ];
        const sibValid =
          arch === "ABB"
            ? isValidAbbStructure(sibSlots[0], sibSlots[1], sibSlots[2], effTargets)
            : arch === "DUO"
            ? isValidDuoStructure(sibSlots[0], sibSlots[1], sibSlots[2], effTargets, isMonotypeCup)
            : isValidAbcStructure(sibSlots[0], sibSlots[1], sibSlots[2]);
        if (!sibValid) continue;
        const sibTrio = rebuildTrioWithSlots(curRes.trio, sibSlots, "shad");
        const rk = resSlotKey(sibTrio);
        if (seenPoolKeys.has(rk)) continue;
        const sibRes = evalCached(sibTrio);
        seenPoolKeys.add(rk);
        evaluatedPool.push(sibRes);
      }
    }

    const out: Record<TempoSlotKind, CuratedStage2Result | null> = {
      BEST_OVERALL: null,
      BEATDOWN: null,
      PACE: null,
      BULK: null,
      SPICE: null
    };
    if (evaluatedPool.length === 0) {
      results[arch] = out;
      continue;
    }

    yield {
      subPhase: "stage2_select",
      arch,
      archIndex: archIdx,
      archTotal: archOrder.length,
      current: 1,
      total: 1,
      detail: `Locking 5 ${arch} Playstyle Slots...`
    };

    const lockedInArch: CuratedStage2Result[] = [];
    const usedArchTrios = new Set<string>();
    const archPairCounts = new Map<string, number>();
    const archCoreDexCounts = new Map<number, number>();
    const archAllDexCounts = new Map<number, number>();
    let archOffMetaCount = 0;

    const withinExposureCaps = (c: CuratedStage2Result, slot: TempoSlotKind, strictCaps: boolean, strictDexCaps: boolean = true): boolean => {
      const eligibleAll =
        slot === "SPICE"
          ? c.trio.slots.every((s) => (isFeatSlot(s) && s.isMlSubCapFiller && !s.isAltMoveset) || isVariantEligibleForSlot(s, "SPICE"))
          : c.trio.slots.every(
              (s) =>
                (isFeatSlot(s) || !s.isMlSubCapFiller) &&
                !s.isSpiceTechMoveset &&
                (!s.isLegacyUpgradeTarget || (slot === "BEST_OVERALL" && s.deltaEvVsStd >= 25.0)) &&
                (!s.isAltMoveset || isVariantEligibleForSlot(s, "PACE"))
            );
      if (!eligibleAll) return false;
      const tk = trioKeyFn(c.trio);
      if (usedArchTrios.has(tk)) return false;
      if (globalUsedUnorderedTrios.has(tk)) return false;
      if (slot !== "SPICE" && apexLosingKeys.has(resSlotKey(c.trio))) return false;

      const nonFeatOff = c.trio.slots.filter((s) => !isFeatSlot(s) && s.metaTier !== "STAPLE").length;
      const nonFeatSpice = c.trio.slots.filter((s) => !isFeatSlot(s) && s.metaTier === "SPICE").length;
      const hasSpiceTech = c.trio.slots.some((s) => s.isSpiceTechMoveset || (s.isAltMoveset && !isVariantEligibleForSlot(s, "BEST_OVERALL")));
      if (slot === "SPICE") {
        if (!hasSpiceTech && (nonFeatOff < 1 || nonFeatOff > 2)) return false;
      } else {
        if (nonFeatSpice > 0 || nonFeatOff > 1) return false;
        if (strictCaps && nonFeatOff > 0 && archOffMetaCount >= 1) return false;
      }

      for (const s of c.trio.slots) {
        if (isFeatSlot(s)) continue;
        if (s.metaRank > nNorm || s.metaTier === "SPICE") {
          const cnt = globalSpeciesCounts.get(s.dex) || 0;
          if (cnt >= (strictCaps ? 2 : 3)) return false;
        }
        if (strictDexCaps) {
          if ((archAllDexCounts.get(s.dex) || 0) >= 4) return false;
          if (slot !== "SPICE" && (archCoreDexCounts.get(s.dex) || 0) >= 3) return false;
        }
      }
      return true;
    };

    const passesPairAndStyleOverlap = (
      c: CuratedStage2Result,
      allowTwoWithStyle: boolean,
      strictPairCaps: boolean = true
    ): boolean => {
      for (const [pk, bothFeat] of trioPairEntries(c.trio)) {
        if (bothFeat) continue;
        if ((archPairCounts.get(pk) || 0) >= 2) return false;
        if ((globalPairCounts.get(pk) || 0) >= (strictPairCaps ? 3 : 4)) return false;
      }
      for (let i = 0; i < lockedInArch.length; i++) {
        const prev = lockedInArch[i];
        const shared = c.trio.slots.filter((sl) => prev.trio.slots.some((p) => p.dex === sl.dex)).length;
        if (i === 0) {
          if (shared > 2) return false;
        } else {
          const styleCap = featSet.size >= 2 || allowTwoWithStyle ? 2 : 1;
          if (shared > styleCap) return false;
          if (shared === 2 && featSet.size < 2 && c.trio.slots[0].dex === prev.trio.slots[0].dex) return false;
        }
      }
      return true;
    };

    const passesTempoFloor = (c: CuratedStage2Result, slot: TempoSlotKind, minFloor: number): boolean => {
      if (minFloor <= 0 || slot === "SPICE" || slot === "BEST_OVERALL") return true;
      if (slot === "BEATDOWN") return Math.max(c.trio.zBeat, c.psiBeat) >= minFloor;
      if (slot === "PACE") return Math.max(c.trio.zPace, c.psiPace) >= minFloor;
      if (slot === "BULK") return Math.max(c.trio.zBulk, c.psiBulk) >= minFloor;
      return true;
    };

    const overlapPenaltyFn = (c: CuratedStage2Result): number => {
      let maxSh = 0;
      let sameLeadOnTwo = false;
      for (const prev of lockedInArch) {
        const sh = c.trio.slots.filter((sl) => prev.trio.slots.some((p) => p.dex === sl.dex)).length;
        if (sh > maxSh) maxSh = sh;
        if (sh === 2 && c.trio.slots[0].dex === prev.trio.slots[0].dex) sameLeadOnTwo = true;
      }
      return (maxSh >= 2 ? 6.0 : 0.0) + (sameLeadOnTwo ? 3.0 : 0.0);
    };

    const commitWinner = (chosen: CuratedStage2Result, isSpiceSlot: boolean) => {
      lockedInArch.push(chosen);
      usedArchTrios.add(trioKeyFn(chosen.trio));
      globalUsedUnorderedTrios.add(trioKeyFn(chosen.trio));
      for (const [pk, bothFeat] of trioPairEntries(chosen.trio)) {
        if (bothFeat) continue;
        archPairCounts.set(pk, (archPairCounts.get(pk) || 0) + 1);
        globalPairCounts.set(pk, (globalPairCounts.get(pk) || 0) + 1);
      }
      for (const s of chosen.trio.slots) {
        if (!isFeatSlot(s)) {
          archAllDexCounts.set(s.dex, (archAllDexCounts.get(s.dex) || 0) + 1);
          if (!isSpiceSlot) archCoreDexCounts.set(s.dex, (archCoreDexCounts.get(s.dex) || 0) + 1);
          globalSpeciesCounts.set(s.dex, (globalSpeciesCounts.get(s.dex) || 0) + 1);
          if (!isSpiceSlot && s.metaTier !== "STAPLE") archOffMetaCount++;
        }
      }
    };

    const computeNaturalBadge = (c: CuratedStage2Result): string | undefined => {
      const compBeat = 0.5 * c.trio.zBeat + 0.5 * c.psiBeat;
      const compPace = 0.5 * c.trio.zPace + 0.5 * c.psiPace;
      const compBulk = 0.5 * c.trio.zBulk + 0.5 * c.psiBulk;
      const topTempoVal = Math.max(compBeat, compPace, compBulk);
      if (topTempoVal < 0.65) return undefined;
      return compPace === topTempoVal ? "⚡ Pace" : compBeat === topTempoVal ? "⚔️ Beatdown" : "🛡️ Bulk";
    };

    const bulkStabilityAdj = (c: CuratedStage2Result, slot: TempoSlotKind): number => {
      if (slot !== "BEST_OVERALL" && slot !== "PACE") return 0;
      const prof = computeTeamBulkSynergyProfile(c.trio.slots, c.trio.league);
      if (prof.bulkAnchorCount > 0 || prof.glassSlotCount < 2) return 0;
      if (slot === "BEST_OVERALL") {
        return prof.glassSlotCount >= 3 ? -14 : -10;
      }
      return -5;
    };

    const byBestDesc = (a: CuratedStage2Result, b: CuratedStage2Result) =>
      (b.sFinal + bulkStabilityAdj(b, "BEST_OVERALL")) - (a.sFinal + bulkStabilityAdj(a, "BEST_OVERALL")) ||
      b.simWinPct - a.simWinPct;
    const bestCands =
      evaluatedPool.filter((c) => c.simWinPct >= minViableWinPct && withinExposureCaps(c, "BEST_OVERALL", true) && passesPairAndStyleOverlap(c, true, true)).sort(byBestDesc)[0] ||
      evaluatedPool.filter((c) => c.simWinPct >= minViableWinPct && withinExposureCaps(c, "BEST_OVERALL", false) && passesPairAndStyleOverlap(c, true, false)).sort(byBestDesc)[0] ||
      evaluatedPool.filter((c) => withinExposureCaps(c, "BEST_OVERALL", true) && passesPairAndStyleOverlap(c, true, true)).sort(byBestDesc)[0] ||
      evaluatedPool.filter((c) => withinExposureCaps(c, "BEST_OVERALL", false) && passesPairAndStyleOverlap(c, true, false)).sort(byBestDesc)[0] ||
      evaluatedPool.filter((c) => !globalUsedUnorderedTrios.has(trioKeyFn(c.trio)) && !usedArchTrios.has(trioKeyFn(c.trio))).sort(byBestDesc)[0] ||
      [...evaluatedPool].sort(byBestDesc)[0];

    const bestWinner: CuratedStage2Result = { ...bestCands, tempoBadge: computeNaturalBadge(bestCands) };
    out.BEST_OVERALL = bestWinner;
    commitWinner(bestWinner, false);

    const pickCuratedSlot = (
      slot: Exclude<TempoSlotKind, "BEST_OVERALL">,
      badge: string,
      scoreFn: (e: CuratedStage2Result) => number,
      floorEv: number
    ): CuratedStage2Result | null => {
      const rankScore = (e: CuratedStage2Result): number => scoreFn(e) - overlapPenaltyFn(e) + bulkStabilityAdj(e, slot);
      const search = (
        requireViable: boolean,
        strictCaps: boolean,
        allowTwoWithStyle: boolean,
        strictPairCaps: boolean,
        applyFloor: boolean,
        tempoFloor: number,
        capToBest: boolean
      ): CuratedStage2Result | undefined => {
        const list = evaluatedPool
          .filter(
            (c) =>
              (!requireViable || c.simWinPct >= minViableWinPct) &&
              (!capToBest || c.sFinal <= bestWinner.sFinal) &&
              (!applyFloor || c.sFinal >= floorEv) &&
              withinExposureCaps(c, slot, strictCaps) &&
              passesPairAndStyleOverlap(c, allowTwoWithStyle, strictPairCaps) &&
              passesTempoFloor(c, slot, tempoFloor)
          )
          .sort((a, b) => rankScore(b) - rankScore(a) || b.simWinPct - a.simWinPct);
        return list[0];
      };
      const searchStrictPairs = (requireViable: boolean): CuratedStage2Result | undefined =>
        search(requireViable, true, false, true, true, 0.55, false) ||
        search(requireViable, true, true, true, true, 0.55, false) ||
        search(requireViable, true, false, true, true, 0.45, false) ||
        search(requireViable, true, true, true, true, 0.45, false) ||
        search(requireViable, true, true, true, false, 0.45, false) ||
        search(requireViable, true, true, true, false, 0.0, false) ||
        search(requireViable, false, true, true, false, 0.0, slot !== "SPICE") ||
        search(requireViable, false, true, true, false, 0.0, false);

      const searchRelaxedPairs = (requireViable: boolean): CuratedStage2Result | undefined =>
        search(requireViable, false, true, false, false, 0.0, slot !== "SPICE") ||
        search(requireViable, false, true, false, false, 0.0, false);

      const hardCapSafe = (requireViable: boolean): CuratedStage2Result | undefined =>
        [...evaluatedPool]
          .filter(
            (c) =>
              (!requireViable || c.simWinPct >= minViableWinPct) &&
              !usedArchTrios.has(trioKeyFn(c.trio)) &&
              !globalUsedUnorderedTrios.has(trioKeyFn(c.trio)) &&
              c.trio.slots.every(
                (s) =>
                  isFeatSlot(s) ||
                  ((archAllDexCounts.get(s.dex) || 0) < 4 && (slot === "SPICE" || (archCoreDexCounts.get(s.dex) || 0) < 3))
              ) &&
              trioPairEntries(c.trio).every(
                ([pk, bf]) => bf || ((archPairCounts.get(pk) || 0) < 2 && (globalPairCounts.get(pk) || 0) < 3)
              )
          )
          .sort((a, b) => rankScore(b) - rankScore(a) || b.simWinPct - a.simWinPct)[0];

      const picked =
        searchStrictPairs(true) ||
        searchStrictPairs(false) ||
        searchRelaxedPairs(true) ||
        searchRelaxedPairs(false) ||
        hardCapSafe(true) ||
        hardCapSafe(false) ||
        [...evaluatedPool]
          .filter((c) => !usedArchTrios.has(trioKeyFn(c.trio)) && !globalUsedUnorderedTrios.has(trioKeyFn(c.trio)))
          .sort((a, b) => rankScore(b) - rankScore(a) || b.simWinPct - a.simWinPct)[0] ||
        [...evaluatedPool]
          .filter((c) => !usedArchTrios.has(trioKeyFn(c.trio)))
          .sort((a, b) => rankScore(b) - rankScore(a) || b.simWinPct - a.simWinPct)[0];
      if (!picked) return null;
      const tagged = { ...picked, tempoBadge: badge };
      commitWinner(tagged, slot === "SPICE");
      return tagged;
    };

    const floorStandard = Math.max(560, bestWinner.sFinal - 28);
    out.BEATDOWN = pickCuratedSlot("BEATDOWN", "⚔️ Beatdown", (e) => e.sFinal + 20 * e.trio.zBeat + 15 * e.psiBeat, floorStandard);
    out.PACE = pickCuratedSlot("PACE", "⚡ Pace", (e) => e.sFinal + 20 * e.trio.zPace + 15 * e.psiPace, floorStandard);
    out.BULK = pickCuratedSlot("BULK", "🛡️ Bulk", (e) => e.sFinal + 20 * e.trio.zBulk + 15 * e.psiBulk, floorStandard);

    // Ensure BEST_OVERALL is always the highest sFinal across #1..#4 without clamping any score
    let topStyleSlot: "BEATDOWN" | "PACE" | "BULK" | null = null;
    let topStyleRes: CuratedStage2Result | null = out.BEST_OVERALL;
    for (const sk of ["BEATDOWN", "PACE", "BULK"] as const) {
      const cand = out[sk];
      if (!cand) continue;
      if (!topStyleRes || cand.sFinal > topStyleRes.sFinal || (cand.sFinal === topStyleRes.sFinal && cand.simWinPct > topStyleRes.simWinPct)) {
        topStyleSlot = sk;
        topStyleRes = cand;
      }
    }
    if (topStyleSlot && topStyleRes && out.BEST_OVERALL) {
      const prevBest = out.BEST_OVERALL;
      const styleBadge = topStyleSlot === "BEATDOWN" ? "⚔️ Beatdown" : topStyleSlot === "PACE" ? "⚡ Pace" : "🛡️ Bulk";
      out.BEST_OVERALL = { ...topStyleRes, tempoBadge: computeNaturalBadge(topStyleRes) };
      out[topStyleSlot] = { ...prevBest, tempoBadge: styleBadge };
    }

    const updatedBest = out.BEST_OVERALL || bestWinner;
    out.SPICE = pickCuratedSlot(
      "SPICE",
      "🌶️ Spice Core-Breaker",
      (e) => {
        const offC = e.trio.slots.filter((s) => !isFeatSlot(s) && s.metaTier !== "STAPLE").length;
        const techBonus = e.trio.slots.some((s) => s.isSpiceTechMoveset) ? 18 : 0;
        const scbMean = (e.trio.slots[0].sCb + e.trio.slots[1].sCb + e.trio.slots[2].sCb) / 3;
        return e.sFinal + (offC === 2 ? 22 : 0) + techBonus + 0.08 * (scbMean - 500);
      },
      Math.max(545, updatedBest.sFinal - 40)
    );

    results[arch] = out;
  }

  return results;
}

export function selectCuratedSlotsAcrossArchetypes(
  shortlistsByArchAndSlot: Record<TeamArchetype, Record<TempoSlotKind, Stage1ShortlistTrio[]>>,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  opts?: {
    featuredPokemon?: string[];
    isMasterLeague?: boolean;
    computeStaticCoreBr?: (trio: Stage1ShortlistTrio) => number;
    poolNodes?: Stage1CandidateNode[];
    metaTargets?: MetaTargetWeight[];
    isMonotypeCup?: boolean;
  }
): Record<TeamArchetype, Record<TempoSlotKind, CuratedStage2Result | null>> {
  const gen = selectCuratedSlotsAcrossArchetypesGen(shortlistsByArchAndSlot, coreDist, priors, opts);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/**
 * Single-archetype compatibility wrapper delegating to `selectCuratedSlotsAcrossArchetypes`.
 */
export function selectFourTempoSlotsForArchetype(
  shortlistsBySlot: Record<TempoSlotKind, Stage1ShortlistTrio[]>,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
): Record<TempoSlotKind, CuratedStage2Result | null> {
  const arch: TeamArchetype =
    shortlistsBySlot.BEST_OVERALL?.[0]?.archetype ||
    shortlistsBySlot.BEATDOWN?.[0]?.archetype ||
    "ABC";
  const emptyBucket = (): Record<TempoSlotKind, Stage1ShortlistTrio[]> => ({
    BEST_OVERALL: [], BEATDOWN: [], PACE: [], BULK: [], SPICE: []
  });
  const combined = {
    ABC: arch === "ABC" ? shortlistsBySlot : emptyBucket(),
    ABB: arch === "ABB" ? shortlistsBySlot : emptyBucket(),
    DUO: arch === "DUO" ? shortlistsBySlot : emptyBucket()
  };
  return selectCuratedSlotsAcrossArchetypes(combined, coreDist, priors)[arch];
}

/**
 * On-Demand 4-Pass Master League Best Buddy Analyzer (`Lv 50` Base vs `Lv 51` Slot 1 / 2 / 3).
 * Compares ΔS_BB, detects CMP ties, fast-move breakpoints (+1 Fast Dmg), and bulkpoints (-1 Fast Taken).
 */
export function analyzeMasterLeagueBestBuddy(
  teamMembers: TeamMember[],
  league: string,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
): MasterLeagueBestBuddyReport {
  const members = teamMembers.slice(0, 3);
  while (members.length < 3) members.push(members[0]);

  const evalTeamPass = (bbIdx: number): { ev: number; packed: [PackedCombatant, PackedCombatant, PackedCombatant] } => {
    const modified = members.map((m, idx) =>
      resolveMegaScaledMember(
        { ...m, isBestBuddy: idx === bbIdx },
        league,
        { useRaidHundoMegaIv: false, isBestBuddy: idx === bbIdx }
      )
    );
    const packed: [PackedCombatant, PackedCombatant, PackedCombatant] = [
      packCombatantForLeague(modified[0], league),
      packCombatantForLeague(modified[1], league),
      packCombatantForLeague(modified[2], league)
    ];

    const leads = coreDist.metaTargets.slice(0, 8);
    let evSum = 0;
    let wSum = 0;
    for (const tgt of leads) {
      const rec = getRecommendedMovesForPokemon(tgt.name, league);
      const pOpp = packCombatantForLeague(
        resolveMegaScaledMember(
          {
            id: `bb-opp-${tgt.name}`,
            name: rec?.name || tgt.name,
            cp: rec?.cp || 4000,
            fastMove: rec?.fastMove || "Dragon Breath",
            chargedMove1: rec?.chargedMove1 || "Outrage",
            chargedMove2: rec?.chargedMove2 || "Crunch",
            ivs: "15/15/15"
          },
          league,
          { isBestBuddy: false }
        ),
        league
      );
      const sim = rollout3v3ZeroGc(packed, [pOpp, pOpp, pOpp], "STAY", 1, priors);
      const w = Math.max(0.01, tgt.weight);
      evSum += sim.rating * w;
      wSum += w;
    }
    return { ev: wSum > 0 ? evSum / wSum : 500, packed };
  };

  const basePass = evalTeamPass(-1);
  const oppBaseline = coreDist.metaTargets.slice(0, 12).map((tgt) => {
    const rec = getRecommendedMovesForPokemon(tgt.name, league);
    return packCombatantForLeague(
      {
        id: `bb-cmp-${tgt.name}`,
        name: rec?.name || tgt.name,
        cp: rec?.cp || 4000,
        fastMove: rec?.fastMove || "Dragon Breath",
        chargedMove1: rec?.chargedMove1 || "Outrage",
        chargedMove2: rec?.chargedMove2 || "Crunch",
        ivs: "15/15/15"
      },
      league
    );
  });

  const slotReports: BestBuddySlotReport[] = [];
  let bestSlotIndex = 0;
  let bestDelta = -Infinity;

  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const pass = evalTeamPass(sIdx);
    const baseSpec = basePass.packed[sIdx];
    const bbSpec = pass.packed[sIdx];
    const mBase = resolveMegaScaledMember({ ...members[sIdx], isBestBuddy: false }, league, { isBestBuddy: false });
    const mBb = resolveMegaScaledMember({ ...members[sIdx], isBestBuddy: true }, league, { isBestBuddy: true });

    let hasMirrorCmp = false;
    let hasFastBp = false;
    let hasBulkPt = false;
    for (const opp of oppBaseline) {
      if (opp.name.toLowerCase() === bbSpec.name.toLowerCase() && bbSpec.effAtk > opp.effAtk && baseSpec.effAtk <= opp.effAtk) {
        hasMirrorCmp = true;
      }
      const fmEff = getFastTypeMultiplier(bbSpec, opp);
      const oFmEff = getFastTypeMultiplier(opp, bbSpec);
      if (fastDamageScalar(bbSpec, opp, 0, 0, fmEff) > fastDamageScalar(baseSpec, opp, 0, 0, fmEff)) {
        hasFastBp = true;
      }
      if (fastDamageScalar(opp, bbSpec, 0, 0, oFmEff) < fastDamageScalar(opp, baseSpec, 0, 0, oFmEff)) {
        hasBulkPt = true;
      }
    }

    const tags: string[] = [];
    if (hasMirrorCmp) tags.push("⚡ Mirror CMP");
    if (hasFastBp) tags.push("⚔️ +1 Fast Dmg");
    if (hasBulkPt) tags.push("🛡️ -1 Fast Taken");
    if (tags.length === 0) tags.push("💧 Minor HP Only");

    const deltaEv = Number((pass.ev - basePass.ev).toFixed(2));
    if (deltaEv > bestDelta) {
      bestDelta = deltaEv;
      bestSlotIndex = sIdx;
    }

    slotReports.push({
      slotIndex: sIdx,
      speciesName: members[sIdx].name,
      baseCp: mBase.cp,
      bbCp: mBb.cp,
      baseEv: Number(basePass.ev.toFixed(1)),
      bbEv: Number(pass.ev.toFixed(1)),
      deltaEv,
      flipTags: tags
    });
  }

  return {
    league,
    baselineEv: Number(basePass.ev.toFixed(1)),
    recommendedSlotIndex: bestSlotIndex,
    recommendedDeltaEv: Number(bestDelta.toFixed(2)),
    slots: slotReports
  };
}

/**
 * Computes PvP shield-demand & bulk-anchor balance across a 3-Pokémon trio.
 * Zero Shadow-count penalty: evaluates physical effective Def*HP ratio vs league median.
 */
export function computeTeamBulkSynergyProfile(
  slots: Array<{ name: string; bulkRatio?: number; cp?: number; ivs?: string; isBestBuddy?: boolean }>,
  league: string = "GREAT LEAGUE"
): TeamBulkSynergyProfile {
  const tempoCfg = resolveLeagueTempoConfig(league);
  const fallbackBulkMedian =
    tempoCfg.cpCap >= 10000 ? 46000 : tempoCfg.cpCap === 2500 ? 32500 : tempoCfg.cpCap <= 500 ? 6500 : 18500;
  let shadowCount = 0;
  let bulkAnchorCount = 0;
  let glassSlotCount = 0;
  let ratioSum = 0;
  let count = 0;

  for (const sl of slots.slice(0, 3)) {
    const isSh = isShadowPokemonName(sl.name);
    if (isSh) shadowCount++;
    let br = typeof sl.bulkRatio === "number" && Number.isFinite(sl.bulkRatio) && sl.bulkRatio > 0 ? sl.bulkRatio : 0;
    if (br <= 0) {
      const stats = findPokemonByName(stripShadowPrefix(sl.name)) || findPokemonByName(sl.name);
      if (stats) {
        const eff = computeEffectiveStatsForLeague(
          stats,
          tempoCfg.league,
          sl.cp && sl.cp > 0 ? sl.cp : undefined,
          sl.ivs,
          isSh,
          sl.isBestBuddy
        );
        const effBulkProd = eff.baseStats.def * (isSh ? 0.8333333 : 1.0) * eff.baseStats.hp;
        br = effBulkProd / Math.max(1, fallbackBulkMedian);
      } else {
        br = isSh ? 0.82 : 1.0;
      }
    }
    if (br >= 1.0) bulkAnchorCount++;
    if (br < 0.72) glassSlotCount++;
    ratioSum += br;
    count++;
  }

  const avgBulkRatio = Number((count > 0 ? ratioSum / count : 1.0).toFixed(2));
  let shieldPressureLabel: TeamBulkSynergyProfile["shieldPressureLabel"] = "Balanced Shields";
  let synergyHeadline = "";
  if (glassSlotCount >= 2 && bulkAnchorCount === 0) {
    shieldPressureLabel = "High Shield Demand (Glass-Heavy)";
    synergyHeadline = `Glass-heavy (${glassSlotCount} fragile slots, 0 Bulk Anchors) · Aggressive shield/swap tempo needed`;
  } else if (glassSlotCount >= 2 || (shadowCount >= 2 && bulkAnchorCount === 0)) {
    shieldPressureLabel = "Moderate Shield Demand";
    synergyHeadline =
      bulkAnchorCount > 0
        ? `${bulkAnchorCount} Bulk Anchor${bulkAnchorCount > 1 ? "s" : ""} · Manage shields carefully for glass threats`
        : `${shadowCount} Shadow / fast-pressure trio (0 Bulk Anchors) · Play ahead on energy`;
  } else {
    synergyHeadline =
      shadowCount > 0
        ? `${bulkAnchorCount} Bulk Anchor${bulkAnchorCount > 1 ? "s" : ""} · Shields free to invest on Shadow pressure`
        : `${bulkAnchorCount} Bulk Anchor${bulkAnchorCount > 1 ? "s" : ""} · Solid tankiness & shield flexibility`;
  }

  return {
    shadowCount,
    bulkAnchorCount,
    glassSlotCount,
    avgBulkRatio,
    shieldPressureLabel,
    synergyHeadline
  };
}

/**
 * 100% Free "What If Shadow / Non-Shadow" Substitutions Analyzer (all leagues & cups).
 * Evaluates up to 2^3 = 8 combinations on Stage 2 Fog-of-War 3v3 Turn Sim, detects Shadow legality swaps
 * (`Return`), Owned Built Roster specimens, Fast Breakpoints/Bulkpoints, Shield Synergy, and Top-20 matchup flips.
 */
export function analyzeTeamShadowSubstitutions(
  teamMembers: TeamMember[],
  league: string,
  coreDist: EmpiricalCoreDistribution,
  opts?: {
    archetype?: TeamArchetype;
    priors?: CoachOpponentPriors;
    builtRoster?: BuiltPokemonEntry[];
    computeStaticCoreBr?: (members: TeamMember[]) => number;
  }
): TeamShadowWhatIfReport {
  const tempoCfg = resolveLeagueTempoConfig(league);
  const normLeague = tempoCfg.league;
  const priors = opts?.priors || DEFAULT_COACH_OPPONENT_PRIORS;
  const rawMembers = teamMembers.filter(Boolean).slice(0, 3);
  while (rawMembers.length < 3 && rawMembers.length > 0) {
    rawMembers.push({ ...rawMembers[0] });
  }
  const members: [TeamMember, TeamMember, TeamMember] = [
    rawMembers[0] || { id: "s0", name: "Clodsire", cp: 1500, fastMove: "Poison Sting", chargedMove1: "Earthquake", chargedMove2: "Stone Edge", ivs: "0/14/13" },
    rawMembers[1] || { id: "s1", name: "Feraligatr", cp: 1500, fastMove: "Shadow Claw", chargedMove1: "Hydro Cannon", chargedMove2: "Ice Beam", ivs: "0/11/13" },
    rawMembers[2] || { id: "s2", name: "Mandibuzz", cp: 1500, fastMove: "Snarl", chargedMove1: "Dark Pulse", chargedMove2: "Aerial Ace", ivs: "0/13/15" }
  ];

  const eligibilities = members.map((m) => getShadowEligibilityForMember(m));
  let baselineMask = 0;
  for (let i = 0; i < 3; i++) {
    if (isShadowPokemonName(members[i].name)) baselineMask |= 1 << i;
  }

  const reachableMasks: number[] = [];
  for (let mask = 0; mask < 8; mask++) {
    let valid = true;
    for (let i = 0; i < 3; i++) {
      const bitOn = ((mask >> i) & 1) === 1;
      const baseOn = ((baselineMask >> i) & 1) === 1;
      if (bitOn !== baseOn && !eligibilities[i].eligible) {
        valid = false;
        break;
      }
    }
    if (valid) reachableMasks.push(mask);
  }
  if (!reachableMasks.includes(baselineMask)) reachableMasks.unshift(baselineMask);

  const effTargets = coreDist.metaTargets.slice(0, 30);
  const oppPacked = coreDist.metaTargets.slice(0, 20).map((tgt) => {
    const rec = getRecommendedMovesForPokemon(tgt.name, normLeague);
    return packCombatantForLeague(
      resolveMegaScaledMember(
        {
          id: `shad-opp-${tgt.name}`,
          name: rec?.name || tgt.name,
          cp: rec?.cp || tempoCfg.cpCap,
          fastMove: rec?.fastMove || "Tackle",
          chargedMove1: rec?.chargedMove1 || "Body Slam",
          chargedMove2: rec?.chargedMove2 || "Crunch",
          ivs: rec?.defaultIvs || "0/15/15"
        },
        normLeague,
        { isBestBuddy: false }
      ),
      normLeague
    );
  });

  const evalMask = (mask: number): {
    combo: ShadowComboEvaluation;
    packed: [PackedCombatant, PackedCombatant, PackedCombatant];
    slotNotes: Array<string | undefined>;
    builtIds: Array<string | undefined>;
  } => {
    const toggledResults = members.map((m, idx) => {
      const wantShadow = ((mask >> idx) & 1) === 1;
      if (!eligibilities[idx].eligible) return { member: m };
      return buildShadowToggledMember(m, wantShadow, normLeague, opts?.builtRoster);
    });
    const nextMembers: [TeamMember, TeamMember, TeamMember] = [
      toggledResults[0].member,
      toggledResults[1].member,
      toggledResults[2].member
    ];
    const packed: [PackedCombatant, PackedCombatant, PackedCombatant] = [
      packCombatantForLeague(nextMembers[0], normLeague),
      packCombatantForLeague(nextMembers[1], normLeague),
      packCombatantForLeague(nextMembers[2], normLeague)
    ];

    const nodes = nextMembers.map((m) => buildStage1NodeForMember(m, normLeague, effTargets, coreDist, false));
    const staticCoreBr = opts?.computeStaticCoreBr ? opts.computeStaticCoreBr(nextMembers) : undefined;
    let simEv = 500;
    let coreBr = staticCoreBr ?? 500;
    let simWinPct = 50.0;

    if (nodes[0] && nodes[1] && nodes[2]) {
      const arch: TeamArchetype = opts?.archetype || "ABC";
      const trio: Stage1ShortlistTrio = {
        id: `shad-whatif-${mask}`,
        archetype: arch,
        tempoSlot: "BEST_OVERALL",
        league: normLeague,
        slots: [nodes[0], nodes[1], nodes[2]],
        stage1Score: 500,
        zBeat: (nodes[0].zBeat + nodes[1].zBeat + nodes[2].zBeat) / 3,
        zPace: (nodes[0].zPace + nodes[1].zPace + nodes[2].zPace) / 3,
        zBulk: (nodes[0].zBulk + nodes[1].zBulk + nodes[2].zBulk) / 3,
        leadEv: nodes[0].metaEv1v1,
        swapEv: nodes[1].metaEv1v1,
        closerEv: nodes[2].metaEv1v1
      };
      const res = evaluateTrioDeepFogOfWar(trio, coreDist, priors, false, staticCoreBr);
      simEv = Number(res.evDeep.toFixed(1));
      coreBr = res.sFinal;
      simWinPct = Number(res.simWinPct.toFixed(1));
    } else if (oppPacked.length > 0) {
      let evSum = 0;
      let wins = 0;
      let wSum = 0;
      const leads = Math.min(8, oppPacked.length);
      for (let i = 0; i < leads; i++) {
        const opp = oppPacked[i];
        const w = Math.max(0.01, coreDist.metaTargets[i]?.weight || 0.1);
        const sim = rollout3v3ZeroGc(packed, [opp, opp, opp], "STAY", 1, priors);
        evSum += sim.rating * w;
        if (sim.rating > 500) wins += w;
        else if (sim.rating === 500) wins += 0.5 * w;
        wSum += w;
      }
      simEv = Number((wSum > 0 ? evSum / wSum : 500).toFixed(1));
      coreBr = Math.round(staticCoreBr ?? simEv);
      simWinPct = Number((wSum > 0 ? (wins / wSum) * 100 : 50).toFixed(1));
    }

    const bulkProfile = computeTeamBulkSynergyProfile(
      nextMembers.map((m, idx) => ({
        name: m.name,
        bulkRatio: nodes[idx]?.bulkRatio,
        cp: m.cp,
        ivs: m.ivs,
        isBestBuddy: m.isBestBuddy
      })),
      normLeague
    );

    const moveAdjustedNotes: string[] = [];
    const ownedBuiltSlots: number[] = [];
    const slotNotes: Array<string | undefined> = [];
    const builtIds: Array<string | undefined> = [];
    toggledResults.forEach((tr, idx) => {
      slotNotes.push(tr.moveAdjustedNote);
      builtIds.push(tr.matchedBuiltEntry?.id);
      if (tr.moveAdjustedNote) moveAdjustedNotes.push(`Slot ${idx + 1}: ${tr.moveAdjustedNote}`);
      if (tr.matchedBuiltEntry) ownedBuiltSlots.push(idx);
    });

    const label = nextMembers
      .map((m) => {
        const clean = stripShadowPrefix(m.name);
        const shortNm = clean.length > 10 ? clean.slice(0, 9) + "…" : clean;
        return isShadowPokemonName(m.name) ? `Sh.${shortNm}` : shortNm;
      })
      .join(" / ");

    return {
      combo: {
        mask,
        label,
        members: nextMembers,
        simEv,
        deltaEv: 0,
        simWinPct,
        deltaWinPct: 0,
        coreBr,
        deltaCoreBr: 0,
        bulkProfile,
        moveAdjustedNotes,
        ownedBuiltSlots
      },
      packed,
      slotNotes,
      builtIds
    };
  };

  const passByMask = new Map<number, ReturnType<typeof evalMask>>();
  for (const mask of reachableMasks) {
    passByMask.set(mask, evalMask(mask));
  }
  const basePass = passByMask.get(baselineMask) || passByMask.values().next().value!;

  const combos: ShadowComboEvaluation[] = reachableMasks
    .map((m) => {
      const c = passByMask.get(m)!.combo;
      return {
        ...c,
        deltaEv: Number((c.simEv - basePass.combo.simEv).toFixed(1)),
        deltaWinPct: Number((c.simWinPct - basePass.combo.simWinPct).toFixed(1)),
        deltaCoreBr: Math.round(c.coreBr - basePass.combo.coreBr)
      };
    })
    .sort((a, b) => b.simEv - a.simEv || b.coreBr - a.coreBr || b.simWinPct - a.simWinPct);

  const currentCombo = combos.find((c) => c.mask === baselineMask) || combos[0];
  const topCand = combos[0];
  const recommendedCombo =
    topCand.mask !== currentCombo.mask && topCand.simEv - currentCombo.simEv < 0.5 && topCand.coreBr <= currentCombo.coreBr
      ? currentCombo
      : topCand;

  const slotDiagnostics: ShadowSlotDiagnostic[] = [];
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const curShadow = ((baselineMask >> sIdx) & 1) === 1;
    const altMask = baselineMask ^ (1 << sIdx);
    const canToggle = eligibilities[sIdx].eligible && passByMask.has(altMask);
    const altPass = canToggle ? passByMask.get(altMask)! : basePass;
    const soloDeltaEv = canToggle ? Number((altPass.combo.simEv - basePass.combo.simEv).toFixed(1)) : 0;

    const fastBreakpoints: string[] = [];
    const fastBulkpoints: string[] = [];
    if (canToggle) {
      const baseSpec = basePass.packed[sIdx];
      const altSpec = altPass.packed[sIdx];
      for (const opp of oppPacked.slice(0, 12)) {
        const fmEff = getFastTypeMultiplier(altSpec, opp);
        const oFmEff = getFastTypeMultiplier(opp, altSpec);
        const dmgAlt = fastDamageScalar(altSpec, opp, 0, 0, fmEff);
        const dmgBase = fastDamageScalar(baseSpec, opp, 0, 0, fmEff);
        if (dmgAlt > dmgBase && fastBreakpoints.length < 4) {
          fastBreakpoints.push(`+${dmgAlt - dmgBase} fast vs ${opp.name}`);
        }
        const takenAlt = fastDamageScalar(opp, altSpec, 0, 0, oFmEff);
        const takenBase = fastDamageScalar(opp, baseSpec, 0, 0, oFmEff);
        if (takenAlt > takenBase && fastBulkpoints.length < 4) {
          fastBulkpoints.push(`+${takenAlt - takenBase} taken vs ${opp.name}`);
        } else if (takenAlt < takenBase && fastBulkpoints.length < 4) {
          fastBulkpoints.push(`-${takenBase - takenAlt} taken vs ${opp.name}`);
        }
      }
    }

    const altName = toShadowVariantName(members[sIdx].name, !curShadow);
    slotDiagnostics.push({
      slotIndex: sIdx,
      baseName: members[sIdx].name,
      altName,
      currentlyShadow: curShadow,
      canToggle,
      ineligibleReason: eligibilities[sIdx].reason,
      moveAdjustedNote: canToggle ? altPass.slotNotes[sIdx] : undefined,
      usedBuiltSpecimen: Boolean(altPass.builtIds[sIdx]),
      builtPokemonId: altPass.builtIds[sIdx],
      soloDeltaEv,
      fastBreakpoints,
      fastBulkpoints
    });
  }

  // Compare Top-20 1v1 flips between Current Mix and Recommended Mix (or top alternative if already optimal)
  const compareTarget =
    recommendedCombo.mask !== currentCombo.mask
      ? recommendedCombo
      : combos.find((c) => c.mask !== currentCombo.mask) || recommendedCombo;
  const comparePass = passByMask.get(compareTarget.mask) || basePass;
  const allFlips: ShadowMatchupFlip[] = [];
  if (compareTarget.mask !== currentCombo.mask) {
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      if ((((baselineMask ^ compareTarget.mask) >> sIdx) & 1) === 0) continue;
      const baseSlot = basePass.packed[sIdx];
      const altSlot = comparePass.packed[sIdx];
      for (const opp of oppPacked) {
        const rBase = Math.round(rollout1v1LeadZeroGc(baseSlot, opp, 1, priors));
        const rAlt = Math.round(rollout1v1LeadZeroGc(altSlot, opp, 1, priors));
        const delta = rAlt - rBase;
        const crossedWin = (rBase < 500 && rAlt >= 500) || (rBase >= 500 && rAlt < 500);
        if (crossedWin || Math.abs(delta) >= 35) {
          allFlips.push({
            opponent: opp.name,
            baseRating: rBase,
            altRating: rAlt,
            delta,
            roleIndex: sIdx,
            kind: delta >= 0 ? "GAIN" : "DROP"
          });
        }
      }
    }
  }
  const keyGains = allFlips.filter((f) => f.kind === "GAIN").sort((a, b) => b.delta - a.delta).slice(0, 4);
  const keyDrops = allFlips.filter((f) => f.kind === "DROP").sort((a, b) => a.delta - b.delta).slice(0, 4);

  return {
    league: normLeague,
    baselineMask,
    recommendedMask: recommendedCombo.mask,
    baselineEv: currentCombo.simEv,
    recommendedEv: recommendedCombo.simEv,
    recommendedDeltaEv: Number((recommendedCombo.simEv - currentCombo.simEv).toFixed(1)),
    baselineCoreBr: currentCombo.coreBr,
    recommendedCoreBr: recommendedCombo.coreBr,
    baselineWinPct: currentCombo.simWinPct,
    recommendedWinPct: recommendedCombo.simWinPct,
    currentCombo,
    recommendedCombo,
    combos,
    slotDiagnostics,
    keyGains,
    keyDrops
  };
}

function buildPackedCombatantSig(c: PackedCombatant): string {
  return `${c.name}|${c.effAtk.toFixed(2)}|${c.effDef.toFixed(2)}|${c.maxHp}|${c.fastDmgBase.toFixed(2)}|${c.fastEnergyGain}|${c.fastTurns}|${c.cMovePower.join(",")}|${c.cMoveCost.join(",")}`;
}

function rollout1v1LeadZeroGc(
  myLead: PackedCombatant,
  oppLead: PackedCombatant,
  shields: 0 | 1 | 2,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  startTurnOverride: number = 0,
  branchDepth: number = 0,
  initialOverride?: Int16Array | null,
  cmpOrderOverride: -1 | 0 | 1 = 0
): number {
  let myHp = initialOverride ? initialOverride[0] : myLead.maxHp;
  let oppHp = initialOverride ? initialOverride[1] : oppLead.maxHp;
  let myEn = initialOverride ? initialOverride[2] : 0;
  let oppEn = initialOverride ? initialOverride[3] : 0;
  let myAtkStg = initialOverride ? initialOverride[4] : 0;
  let myDefStg = initialOverride ? initialOverride[5] : 0;
  let oppAtkStg = initialOverride ? initialOverride[6] : 0;
  let oppDefStg = initialOverride ? initialOverride[7] : 0;
  let mySh = initialOverride ? initialOverride[8] : shields;
  let oppSh = initialOverride ? initialOverride[9] : shields;
  let myHangry = initialOverride && initialOverride.length > 12 ? initialOverride[12] : 0;
  let oppHangry = initialOverride && initialOverride.length > 13 ? initialOverride[13] : 0;
  let myFastCd = 0;
  let oppFastCd = 0;

  const finalize1v1 = (): number => {
    const myFrac = Math.max(0, myHp) / Math.max(1, myLead.maxHp);
    const oppFrac = Math.max(0, oppHp) / Math.max(1, oppLead.maxHp);
    return Math.max(0, Math.min(1000, Math.round(500 + (myFrac - oppFrac) * 500)));
  };

  for (let turn = startTurnOverride; turn < SIM_TURN_CAP; turn++) {
    if (myHp <= 0 || oppHp <= 0) {
      return finalize1v1();
    }

    let myReady = -1;
    let myDmg = -1;
    if (myFastCd === 0) {
      const p = selectMoveZeroGc(myLead, oppLead, myEn, myHp, myAtkStg, oppDefStg, oppHp, oppSh, priors, false, myHangry);
      myReady = p.moveIdx;
      myDmg = p.dmg;
    }

    let oppReady = -1;
    let oppDmg = -1;
    if (oppFastCd === 0) {
      const p = selectMoveZeroGc(oppLead, myLead, oppEn, oppHp, oppAtkStg, myDefStg, myHp, mySh, priors, false, oppHangry);
      oppReady = p.moveIdx;
      oppDmg = p.dmg;
    }

    if (
      myReady >= 0 &&
      oppReady < 0 &&
      branchDepth === 0 &&
      myLead.fastTurns !== oppLead.fastTurns &&
      oppLead.fastTurns > 1 &&
      oppFastCd === 0 &&
      myHp * 4 > myLead.maxHp &&
      oppHp > myDmg &&
      myEn + myLead.fastEnergyGain <= 100
    ) {
      myReady = -1;
    } else if (
      (priors.oppOptimalTimingRate ?? 0.92) >= 0.55 &&
      oppReady >= 0 &&
      myReady < 0 &&
      branchDepth === 0 &&
      oppLead.fastTurns !== myLead.fastTurns &&
      myLead.fastTurns > 1 &&
      myFastCd === 0 &&
      oppHp * 4 > oppLead.maxHp &&
      myHp > oppDmg &&
      oppEn + oppLead.fastEnergyGain <= 100
    ) {
      oppReady = -1;
    }

    const bothFire = myReady >= 0 && oppReady >= 0;
    const myCmpAtk = myLead.cmpAtk;
    const oppCmpAtk = oppLead.cmpAtk;
    const isCmpTie = Math.abs(myCmpAtk - oppCmpAtk) <= 1e-4;
    if (bothFire && isCmpTie && branchDepth === 0 && cmpOrderOverride === 0) {
      leadCmpIntScratch[0] = myHp; leadCmpIntScratch[1] = oppHp;
      leadCmpIntScratch[2] = myEn; leadCmpIntScratch[3] = oppEn;
      leadCmpIntScratch[4] = myAtkStg; leadCmpIntScratch[5] = myDefStg;
      leadCmpIntScratch[6] = oppAtkStg; leadCmpIntScratch[7] = oppDefStg;
      leadCmpIntScratch[8] = mySh; leadCmpIntScratch[9] = oppSh;
      leadCmpIntScratch[12] = myHangry; leadCmpIntScratch[13] = oppHangry;
      const r1 = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn, 1, leadCmpIntScratch, 1);
      const r2 = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn, 1, leadCmpIntScratch, -1);
      return Math.round(0.5 * r1 + 0.5 * r2);
    }
    const myWinsCmp = cmpOrderOverride > 0 ? true : cmpOrderOverride < 0 ? false : isCmpTie ? true : myCmpAtk > oppCmpAtk;

    const execMy = (recomputeDmg = false, allowTurnAdvanceBranch = true): number => {
      const m = myReady;
      const cost = myLead.cMoveCost[m];
      myEn = Math.max(0, myEn - cost);
      const effDmg = recomputeDmg
        ? chargedDamageScalar(myLead, oppLead, m, myAtkStg, oppDefStg, getChargedTypeMultiplier(myLead, oppLead, m, myHangry))
        : myDmg;
      const isMoveStab = (myLead.cMoveTypeMult[m] || 1) > 1.05;
      const willShield = shouldShieldLogisticZeroGc(effDmg, oppHp, oppLead.maxHp, oppSh, cost, oppEn, priors, false, isMoveStab);
      if (willShield) {
        oppSh--;
        oppHp = Math.max(0, oppHp - 1);
      } else {
        oppHp = Math.max(0, oppHp - effDmg);
      }
      if (myLead.isMorpeko) myHangry ^= 1;
      const bChance = myLead.cBuffChance[m];
      if (bChance > 0) {
        if (bChance >= 0.99) {
          myAtkStg = Math.max(-4, Math.min(4, myAtkStg + myLead.cSelfAtk[m]));
          myDefStg = Math.max(-4, Math.min(4, myDefStg + myLead.cSelfDef[m]));
          oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + myLead.cOppAtk[m]));
          oppDefStg = Math.max(-4, Math.min(4, oppDefStg + myLead.cOppDef[m]));
        } else if (branchDepth === 0 && allowTurnAdvanceBranch) {
          leadBranchIntScratch[0] = myHp; leadBranchIntScratch[1] = oppHp;
          leadBranchIntScratch[2] = myEn; leadBranchIntScratch[3] = oppEn;
          leadBranchIntScratch[4] = myAtkStg; leadBranchIntScratch[5] = myDefStg;
          leadBranchIntScratch[6] = oppAtkStg; leadBranchIntScratch[7] = oppDefStg;
          leadBranchIntScratch[8] = mySh; leadBranchIntScratch[9] = oppSh;
          leadBranchIntScratch[12] = myHangry; leadBranchIntScratch[13] = oppHangry;
          const noProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, leadBranchIntScratch, 0);
          leadBranchIntScratch[4] = Math.max(-4, Math.min(4, myAtkStg + myLead.cSelfAtk[m]));
          leadBranchIntScratch[5] = Math.max(-4, Math.min(4, myDefStg + myLead.cSelfDef[m]));
          leadBranchIntScratch[6] = Math.max(-4, Math.min(4, oppAtkStg + myLead.cOppAtk[m]));
          leadBranchIntScratch[7] = Math.max(-4, Math.min(4, oppDefStg + myLead.cOppDef[m]));
          const withProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, leadBranchIntScratch, 0);
          return Math.round(bChance * withProc + (1 - bChance) * noProc);
        }
      }
      myFastCd = 1;
      return -1;
    };

    const execOpp = (recomputeDmg = false, allowTurnAdvanceBranch = true): number => {
      const m = oppReady;
      const cost = oppLead.cMoveCost[m];
      oppEn = Math.max(0, oppEn - cost);
      const effDmg = recomputeDmg
        ? chargedDamageScalar(oppLead, myLead, m, oppAtkStg, myDefStg, getChargedTypeMultiplier(oppLead, myLead, m, oppHangry))
        : oppDmg;
      const willShield = shouldShieldLogisticZeroGc(effDmg, myHp, myLead.maxHp, mySh, cost, myEn, priors);
      if (willShield) {
        mySh--;
        myHp = Math.max(0, myHp - 1);
      } else {
        myHp = Math.max(0, myHp - effDmg);
      }
      if (oppLead.isMorpeko) oppHangry ^= 1;
      const oChance = oppLead.cBuffChance[m];
      if (oChance > 0) {
        if (oChance >= 0.99) {
          oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + oppLead.cSelfAtk[m]));
          oppDefStg = Math.max(-4, Math.min(4, oppDefStg + oppLead.cSelfDef[m]));
          myAtkStg = Math.max(-4, Math.min(4, myAtkStg + oppLead.cOppAtk[m]));
          myDefStg = Math.max(-4, Math.min(4, myDefStg + oppLead.cOppDef[m]));
        } else if (branchDepth === 0 && allowTurnAdvanceBranch) {
          leadBranchIntScratch[0] = myHp; leadBranchIntScratch[1] = oppHp;
          leadBranchIntScratch[2] = myEn; leadBranchIntScratch[3] = oppEn;
          leadBranchIntScratch[4] = myAtkStg; leadBranchIntScratch[5] = myDefStg;
          leadBranchIntScratch[6] = oppAtkStg; leadBranchIntScratch[7] = oppDefStg;
          leadBranchIntScratch[8] = mySh; leadBranchIntScratch[9] = oppSh;
          leadBranchIntScratch[12] = myHangry; leadBranchIntScratch[13] = oppHangry;
          const noProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, leadBranchIntScratch, 0);
          leadBranchIntScratch[6] = Math.max(-4, Math.min(4, oppAtkStg + oppLead.cSelfAtk[m]));
          leadBranchIntScratch[7] = Math.max(-4, Math.min(4, oppDefStg + oppLead.cSelfDef[m]));
          leadBranchIntScratch[4] = Math.max(-4, Math.min(4, myAtkStg + oppLead.cOppAtk[m]));
          leadBranchIntScratch[5] = Math.max(-4, Math.min(4, myDefStg + oppLead.cOppDef[m]));
          const withProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, leadBranchIntScratch, 0);
          return Math.round(oChance * withProc + (1 - oChance) * noProc);
        }
      }
      oppFastCd = 1;
      return -1;
    };

    if (bothFire) {
      if (myWinsCmp) {
        const early = execMy(false, false);
        if (early >= 0) return early;
        if (oppHp > 0) {
          const oppEarly = execOpp(true, true);
          if (oppEarly >= 0) return oppEarly;
        }
      } else {
        const oppEarly = execOpp(false, false);
        if (oppEarly >= 0) return oppEarly;
        if (myHp > 0) {
          const early = execMy(true, true);
          if (early >= 0) return early;
        }
      }
      continue;
    } else if (myReady >= 0) {
      const early = execMy();
      if (early >= 0) return early;
      continue;
    } else if (oppReady >= 0) {
      const oppEarly = execOpp();
      if (oppEarly >= 0) return oppEarly;
      continue;
    }

    if (myFastCd === 0) {
      const fDmg = fastDamageScalar(myLead, oppLead, myAtkStg, oppDefStg, getFastTypeMultiplier(myLead, oppLead));
      oppHp = Math.max(0, oppHp - fDmg);
      myEn = Math.min(100, myEn + myLead.fastEnergyGain);
      myFastCd = myLead.fastTurns - 1;
    } else {
      myFastCd--;
    }

    if (oppFastCd === 0) {
      const oDmg = fastDamageScalar(oppLead, myLead, oppAtkStg, myDefStg, getFastTypeMultiplier(oppLead, myLead));
      myHp = Math.max(0, myHp - oDmg);
      oppEn = Math.min(100, oppEn + oppLead.fastEnergyGain);
      oppFastCd = oppLead.fastTurns - 1;
    } else {
      oppFastCd--;
    }
  }

  return finalize1v1();
}

export function evaluateLead1v1And2v2SimZeroGc(
  myLead: PackedCombatant,
  oppLead: PackedCombatant,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
): Lead1v1And2v2SimResult {
  const key = `${buildPackedCombatantSig(myLead)}||${buildPackedCombatantSig(oppLead)}`;
  const cached = LEAD_PROB_SIM_CACHE.get(key);
  if (cached) return cached;

  const r1v1 = rollout1v1LeadZeroGc(myLead, oppLead, 1, priors);
  const r2v2 = rollout1v1LeadZeroGc(myLead, oppLead, 2, priors);
  const sLead = Number((0.5 * r1v1 + 0.5 * r2v2).toFixed(2));
  const leadProb = Number((1.0 / (1.0 + Math.exp(-0.006 * (sLead - 500.0)))).toFixed(4));
  const res: Lead1v1And2v2SimResult = { r1v1, r2v2, sLead, leadProb };
  setBoundedSimCache(LEAD_PROB_SIM_CACHE, key, res, 4096);
  return res;
}

export function evaluateMatchup3v3BmfV2ZeroGc(params: {
  myTeam: [PackedCombatant, PackedCombatant, PackedCombatant];
  oppLead: PackedCombatant;
  oppSwap: PackedCombatant;
  oppThirds: ReadonlyArray<{ combatant: PackedCombatant; weight: number }>;
  archetype?: TeamArchetype;
  priors?: CoachOpponentPriors;
}): BmfV2Sim3v3Result {
  const { myTeam, oppLead, oppSwap, oppThirds } = params;
  const archetype = params.archetype || "ABC";
  const priors = params.priors || DEFAULT_COACH_OPPONENT_PRIORS;
  const thirdKey = oppThirds.map((t) => `${buildPackedCombatantSig(t.combatant)}@${t.weight.toFixed(2)}`).join(";");
  const cacheKey = `${archetype}||${myTeam.map(buildPackedCombatantSig).join("::")}||${buildPackedCombatantSig(oppLead)}||${buildPackedCombatantSig(oppSwap)}||${thirdKey}`;
  const cached = BMF_V2_SIM_CACHE.get(cacheKey);
  if (cached) return cached;

  const leadRes = evaluateLead1v1And2v2SimZeroGc(myTeam[0], oppLead, priors);
  const stayLockBr =
    archetype === "ABB"
      ? (priors.abbLeadStayMinBr ?? 560)
      : archetype === "DUO"
      ? Math.min(545, priors.duoLeadStayMinBr ?? 540)
      : Math.min(545, priors.abcLeadStayMinBr ?? 550);
  const pivotTriggerBr =
    archetype === "DUO"
      ? Math.min(priors.duoSoftLoseMinBr ?? 480, stayLockBr)
      : Math.min(470, stayLockBr);

  let chosenAction: LeadPlaybookAction = "STAY";
  let chosenPivotIdx: 1 | 2 = 1;
  if (leadRes.sLead < pivotTriggerBr) {
    const pivotTargets: Array<1 | 2> = archetype === "ABB" ? [1] : [1, 2];
    let bestPIdx: 1 | 2 = 1;
    let bestPScore = -Infinity;
    for (const pIdx of pivotTargets) {
      const sc = scoreHeadToHeadZeroGc(myTeam[pIdx], oppLead, myTeam[pIdx].maxHp, oppLead.maxHp);
      if (sc > bestPScore) {
        bestPScore = sc;
        bestPIdx = pIdx;
      }
    }
    chosenPivotIdx = bestPIdx;
    const debuffIdx = findSelfDebuffMoveIdx(myTeam[0]);
    const hasSeNonDebuff = hasNonDebuffSuperEffectiveChargedMove(myTeam[0], oppLead);
    if (debuffIdx >= 0 && !hasSeNonDebuff && leadRes.sLead >= 380) {
      const hrProbe = rollout3v3ZeroGc(myTeam, [oppLead, oppLead, oppLead], "HIT_AND_RUN", bestPIdx, priors, 0, 0, null, 0, -1, false, false);
      chosenAction = hrProbe.rating > 0 ? "HIT_AND_RUN" : "PIVOT";
    } else {
      chosenAction = "PIVOT";
    }
  }

  const effectiveThirds = oppThirds.length > 0 ? oppThirds : [{ combatant: oppSwap, weight: 1.0 }];
  let evAcc = 0;
  let wSum = 0;
  for (const t of effectiveThirds) {
    const wt = Math.max(0.01, t.weight);
    const sim = rollout3v3ZeroGc(
      myTeam,
      [oppLead, oppSwap, t.combatant],
      chosenAction,
      chosenPivotIdx,
      priors,
      0,
      0,
      null,
      0,
      -1,
      false,
      true
    );
    evAcc += sim.rating * wt;
    wSum += wt;
  }

  const ev3v3 = Number((wSum > 0 ? evAcc / wSum : 500).toFixed(2));
  const bmfV2 = Number((1.0 / (1.0 + Math.exp(-0.006 * (ev3v3 - 500.0)))).toFixed(4));
  const out: BmfV2Sim3v3Result = {
    leadProb: leadRes.leadProb,
    sLead: leadRes.sLead,
    ev3v3,
    bmfV2
  };
  setBoundedSimCache(BMF_V2_SIM_CACHE, cacheKey, out, 4096);
  return out;
}

function shouldShieldStrictMinimaxZeroGc(
  dmg: number,
  defHpCur: number,
  defMaxHp: number,
  defShields: number,
  defEnCur: number,
  def: PackedCombatant,
  oppReadyEn: number
): boolean {
  if (defShields <= 0) return false;
  if (dmg >= defHpCur) return true;
  const rawDmgFrac = dmg / Math.max(1, defMaxHp);
  const hpDmgFrac = dmg / Math.max(1, defHpCur);
  if (rawDmgFrac >= 0.44 && hpDmgFrac >= 0.5) return true;
  let cheapestCost = 100;
  for (let i = 0; i < 3; i++) {
    if (def.cMovePower[i] > 0 && def.cMoveCost[i] < cheapestCost) {
      cheapestCost = def.cMoveCost[i];
    }
  }
  if (hpDmgFrac >= 0.5 && defEnCur >= cheapestCost && oppReadyEn >= 30) return true;
  return false;
}

function buildMidMilestoneEstSec(turnOffset: number, baseStartSec: number, chargedThrowsSoFar: number): number {
  return Number((baseStartSec + turnOffset * 0.5 + chargedThrowsSoFar * 4.5).toFixed(1));
}

function computeFastIntermediateWinProbZeroGc(
  myTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  oppTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  myHp0: number,
  myHp1: number,
  myHp2: number,
  oppHp0: number,
  oppHp1: number,
  oppHp2: number,
  myEn0: number,
  myEn1: number,
  myEn2: number,
  oppEn0: number,
  oppEn1: number,
  oppEn2: number,
  myShields: number,
  oppShields: number,
  myAct: number,
  oppAct: number
): number {
  const myAlive = (myHp0 > 0 ? 1 : 0) + (myHp1 > 0 ? 1 : 0) + (myHp2 > 0 ? 1 : 0);
  const oppAlive = (oppHp0 > 0 ? 1 : 0) + (oppHp1 > 0 ? 1 : 0) + (oppHp2 > 0 ? 1 : 0);
  if (oppAlive === 0) return 0.96;
  if (myAlive === 0) return 0.04;
  const myFrac =
    (myHp0 / Math.max(1, myTeam[0].maxHp) +
      myHp1 / Math.max(1, myTeam[1].maxHp) +
      myHp2 / Math.max(1, myTeam[2].maxHp)) /
    3;
  const oppFrac =
    (oppHp0 / Math.max(1, oppTeam[0].maxHp) +
      oppHp1 / Math.max(1, oppTeam[1].maxHp) +
      oppHp2 / Math.max(1, oppTeam[2].maxHp)) /
    3;
  const myActiveEn = myAct === 0 ? myEn0 : myAct === 1 ? myEn1 : myEn2;
  const oppActiveEn = oppAct === 0 ? oppEn0 : oppAct === 1 ? oppEn1 : oppEn2;
  const myActiveHp = myAct === 0 ? myHp0 : myAct === 1 ? myHp1 : myHp2;
  const oppActiveHp = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;
  const muScore =
    scoreHeadToHeadZeroGc(
      myTeam[myAct],
      oppTeam[oppAct],
      Math.max(1, myActiveHp),
      Math.max(1, oppActiveHp)
    ) - 500;
  const z =
    2.6 * (myFrac - oppFrac) +
    0.58 * (myShields - oppShields) +
    0.45 * (myAlive - oppAlive) +
    0.008 * (myActiveEn - oppActiveEn) +
    0.0022 * muScore;
  const p = 1 / (1 + Math.exp(-z));
  return Number(Math.max(0.02, Math.min(0.98, p)).toFixed(4));
}

export function rollout3v3FromStateZeroGc(
  myTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  oppTeam: [PackedCombatant, PackedCombatant, PackedCombatant],
  initialState: MidBattleCompactSimState,
  defenseMode: SimDefenseMode = "empirical_skilled",
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
  captureTrace: boolean = true,
  baseStartSec: number = 0,
  branchDepth: number = 0,
  cmpOrderOverride: -1 | 0 | 1 = 0,
  stateArrOverride?: Int16Array | null
): MidBattleFullRolloutResult {
  const arr = stateArrOverride || null;
  const pctToHp = (pct: number, maxHp: number) =>
    pct > 0 ? Math.max(1, Math.min(maxHp, Math.round((Math.min(100, pct) / 100) * maxHp))) : 0;

  let myHp0 = arr ? arr[0] : pctToHp(initialState.uHp[0] ?? 0, myTeam[0].maxHp);
  let myHp1 = arr ? arr[1] : pctToHp(initialState.uHp[1] ?? 0, myTeam[1].maxHp);
  let myHp2 = arr ? arr[2] : pctToHp(initialState.uHp[2] ?? 0, myTeam[2].maxHp);
  let oppHp0 = arr ? arr[3] : pctToHp(initialState.oHp[0] ?? 0, oppTeam[0].maxHp);
  let oppHp1 = arr ? arr[4] : pctToHp(initialState.oHp[1] ?? 0, oppTeam[1].maxHp);
  let oppHp2 = arr ? arr[5] : pctToHp(initialState.oHp[2] ?? 0, oppTeam[2].maxHp);

  let myEn0 = arr ? arr[6] : Math.max(0, Math.min(100, Math.round(initialState.uE[0] ?? 0)));
  let myEn1 = arr ? arr[7] : Math.max(0, Math.min(100, Math.round(initialState.uE[1] ?? 0)));
  let myEn2 = arr ? arr[8] : Math.max(0, Math.min(100, Math.round(initialState.uE[2] ?? 0)));
  let oppEn0 = arr ? arr[9] : Math.max(0, Math.min(100, Math.round(initialState.oE[0] ?? 0)));
  let oppEn1 = arr ? arr[10] : Math.max(0, Math.min(100, Math.round(initialState.oE[1] ?? 0)));
  let oppEn2 = arr ? arr[11] : Math.max(0, Math.min(100, Math.round(initialState.oE[2] ?? 0)));

  let myAct = arr ? arr[12] : Math.max(0, Math.min(2, initialState.uIdx | 0));
  let oppAct = arr ? arr[13] : Math.max(0, Math.min(2, initialState.oIdx | 0));
  let myAtkStg = arr ? arr[14] : Math.max(-4, Math.min(4, initialState.uAtkStg?.[myAct] ?? 0));
  let myDefStg = arr ? arr[15] : Math.max(-4, Math.min(4, initialState.uDefStg?.[myAct] ?? 0));
  let oppAtkStg = arr ? arr[16] : Math.max(-4, Math.min(4, initialState.oAtkStg?.[oppAct] ?? 0));
  let oppDefStg = arr ? arr[17] : Math.max(-4, Math.min(4, initialState.oDefStg?.[oppAct] ?? 0));

  let myShields = arr ? arr[18] : Math.max(0, Math.min(2, initialState.uSh | 0));
  let oppShields = arr ? arr[19] : Math.max(0, Math.min(2, initialState.oSh | 0));
  let mySwapCd = arr ? arr[20] : Math.max(0, Math.min(SWAP_LOCK_TURNS, Math.round((initialState.uSwSec ?? 0) * 2)));
  let oppSwapCd = arr ? arr[21] : Math.max(0, Math.min(SWAP_LOCK_TURNS, Math.round((initialState.oSwSec ?? 0) * 2)));
  let myFastCd = arr ? arr[22] : Math.max(0, Math.min(4, initialState.uCd ?? 0));
  let oppFastCd = arr ? arr[23] : Math.max(0, Math.min(4, initialState.oCd ?? 0));
  let myHangry = arr && arr.length > 24 ? arr[24] : (initialState.uMorpekoHangry ? 1 : 0);
  let oppHangry = arr && arr.length > 25 ? arr[25] : (initialState.oMorpekoHangry ? 1 : 0);

  const getMyHp = (i: number) => (i === 0 ? myHp0 : i === 1 ? myHp1 : myHp2);
  const getOppHp = (i: number) => (i === 0 ? oppHp0 : i === 1 ? oppHp1 : oppHp2);
  const getMyEn = (i: number) => (i === 0 ? myEn0 : i === 1 ? myEn1 : myEn2);
  const getOppEn = (i: number) => (i === 0 ? oppEn0 : i === 1 ? oppEn1 : oppEn2);

  if (getMyHp(myAct) <= 0) {
    for (let i = 0; i < 3; i++) {
      if (getMyHp(i) > 0) {
        myAct = i;
        myHangry = 0;
        break;
      }
    }
  }
  if (getOppHp(oppAct) <= 0) {
    for (let i = 0; i < 3; i++) {
      if (getOppHp(i) > 0) {
        oppAct = i;
        oppHangry = 0;
        break;
      }
    }
  }

  const samples: MidBattleRolloutSample[] = [];
  const milestones: SimMilestone[] = [];
  let endgameLogged = false;
  let uEnergyHighLogged = false;
  let oEnergyHighLogged = false;
  let chargedThrowsTotal = 0;
  const maxRelTurns = Math.max(24, Math.min(SIM_TURN_CAP, SIM_TURN_CAP - Math.floor(baseStartSec * 1.4)));
  const oppSuboptimal = defenseMode === "empirical_suboptimal";

  const pushMilestone = (m: SimMilestone) => {
    if (!captureTrace) return;
    if (m.kind === "ENDGAME_1V1") {
      if (!endgameLogged && milestones.length < 12) {
        milestones.push(m);
        endgameLogged = true;
      }
      return;
    }
    if (milestones.length < 11) {
      milestones.push(m);
    }
  };

  if (captureTrace) {
    samples.push({
      stepTurn: 0,
      prob: computeFastIntermediateWinProbZeroGc(
        myTeam,
        oppTeam,
        myHp0,
        myHp1,
        myHp2,
        oppHp0,
        oppHp1,
        oppHp2,
        myEn0,
        myEn1,
        myEn2,
        oppEn0,
        oppEn1,
        oppEn2,
        myShields,
        oppShields,
        myAct,
        oppAct
      )
    });
  }

  let endTurn = 0;
  for (let turn = 0; turn < maxRelTurns; turn++) {
    endTurn = turn;
    if (myFastCd > 0) myFastCd--;
    if (oppFastCd > 0) oppFastCd--;
    if (mySwapCd > 0) mySwapCd--;
    if (oppSwapCd > 0) oppSwapCd--;

    // Post-KO replacement for user
    if (getMyHp(myAct) <= 0) {
      const oppCur = oppTeam[oppAct];
      const oppHpCur = getOppHp(oppAct);
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < 3; i++) {
        const hp = getMyHp(i);
        if (hp > 0) {
          const sc = scoreHeadToHeadZeroGc(myTeam[i], oppCur, hp, Math.max(1, oppHpCur));
          if (sc > bestScore) {
            bestScore = sc;
            bestIdx = i;
          }
        }
      }
      if (bestIdx < 0) break;
      myAct = bestIdx;
      myAtkStg = 0;
      myDefStg = 0;
      myFastCd = 0;
      myHangry = 0;
    }

    // Post-KO replacement for opponent
    if (getOppHp(oppAct) <= 0) {
      const myCur = myTeam[myAct];
      const myHpCur = getMyHp(myAct);
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < 3; i++) {
        const hp = getOppHp(i);
        if (hp > 0) {
          const sc = scoreHeadToHeadZeroGc(oppTeam[i], myCur, hp, Math.max(1, myHpCur));
          if (sc > bestScore) {
            bestScore = sc;
            bestIdx = i;
          }
        }
      }
      if (bestIdx < 0) break;
      oppAct = bestIdx;
      oppAtkStg = 0;
      oppDefStg = 0;
      oppFastCd = 0;
      oppHangry = 0;
    }

    const myAliveNow = (myHp0 > 0 ? 1 : 0) + (myHp1 > 0 ? 1 : 0) + (myHp2 > 0 ? 1 : 0);
    const oppAliveNow = (oppHp0 > 0 ? 1 : 0) + (oppHp1 > 0 ? 1 : 0) + (oppHp2 > 0 ? 1 : 0);
    if (captureTrace && myAliveNow === 1 && oppAliveNow === 1 && !endgameLogged) {
      const mHpPct = Math.round((getMyHp(myAct) * 100) / Math.max(1, myTeam[myAct].maxHp));
      const oHpPct = Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppTeam[oppAct].maxHp));
      pushMilestone({
        turnOffset: turn,
        estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
        kind: "ENDGAME_1V1",
        actor: "user",
        subject: myTeam[myAct].name,
        target: oppTeam[oppAct].name,
        moveName: "",
        subjectHpPct: mHpPct,
        targetHpPct: oHpPct,
        uShieldsLeft: myShields,
        oShieldsLeft: oppShields,
        energyStat: getMyEn(myAct),
        lockSec: 0
      });
    }

    // Voluntary mid-battle counter-swap check
    if (oppSwapCd === 0 && oppAliveNow >= 2 && turn > 1) {
      const oppCur = oppTeam[oppAct];
      const myCur = myTeam[myAct];
      const oppHpCur = getOppHp(oppAct);
      const myHpCur = getMyHp(myAct);
      const curOppScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur);
      let bestAltIdx = -1;
      let bestAltScore = curOppScore;
      for (let i = 0; i < 3; i++) {
        if (i === oppAct) continue;
        const hp = getOppHp(i);
        if (hp * 4 < oppTeam[i].maxHp) continue;
        const sc = scoreHeadToHeadZeroGc(oppTeam[i], myCur, hp, myHpCur);
        if (sc > bestAltScore) {
          bestAltScore = sc;
          bestAltIdx = i;
        }
      }
      if (bestAltIdx >= 0 && curOppScore < 430 && bestAltScore >= curOppScore + 105) {
        oppAct = bestAltIdx;
        oppSwapCd = SWAP_LOCK_TURNS;
        oppAtkStg = 0;
        oppDefStg = 0;
        oppFastCd = 0;
        oppHangry = 0;
        pushMilestone({
          turnOffset: turn,
          estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
          kind: "SWAP_LOCK",
          actor: "opp",
          subject: oppTeam[oppAct].name,
          target: myCur.name,
          moveName: "",
          subjectHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppTeam[oppAct].maxHp)),
          targetHpPct: Math.round((myHpCur * 100) / Math.max(1, myCur.maxHp)),
          uShieldsLeft: myShields,
          oShieldsLeft: oppShields,
          energyStat: getOppEn(oppAct),
          lockSec: 45
        });
        continue;
      }
    }

    if (mySwapCd === 0 && myAliveNow >= 2 && turn > 1) {
      const myCur = myTeam[myAct];
      const oppCur = oppTeam[oppAct];
      const myHpCur = getMyHp(myAct);
      const oppHpCur = getOppHp(oppAct);
      const curMyScore = scoreHeadToHeadZeroGc(myCur, oppCur, myHpCur, oppHpCur);
      let bestAltIdx = -1;
      let bestAltScore = curMyScore;
      for (let i = 0; i < 3; i++) {
        if (i === myAct) continue;
        const hp = getMyHp(i);
        if (hp * 4 < myTeam[i].maxHp) continue;
        const sc = scoreHeadToHeadZeroGc(myTeam[i], oppCur, hp, oppHpCur);
        if (sc > bestAltScore) {
          bestAltScore = sc;
          bestAltIdx = i;
        }
      }
      if (bestAltIdx >= 0 && curMyScore < 430 && bestAltScore >= curMyScore + 105) {
        myAct = bestAltIdx;
        mySwapCd = SWAP_LOCK_TURNS;
        myAtkStg = 0;
        myDefStg = 0;
        myFastCd = 0;
        myHangry = 0;
        pushMilestone({
          turnOffset: turn,
          estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
          kind: "SWAP_LOCK",
          actor: "user",
          subject: myTeam[myAct].name,
          target: oppCur.name,
          moveName: "",
          subjectHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myTeam[myAct].maxHp)),
          targetHpPct: Math.round((oppHpCur * 100) / Math.max(1, oppCur.maxHp)),
          uShieldsLeft: myShields,
          oShieldsLeft: oppShields,
          energyStat: getMyEn(myAct),
          lockSec: 45
        });
        continue;
      }
    }

    const myCur = myTeam[myAct];
    const oppCur = oppTeam[oppAct];
    const myHpCur = getMyHp(myAct);
    const oppHpCur = getOppHp(oppAct);
    const myEnCur = getMyEn(myAct);
    const oppEnCur = getOppEn(oppAct);

    const myChoice =
      myFastCd === 0
        ? selectMoveZeroGc(myCur, oppCur, myEnCur, myHpCur, myAtkStg, oppDefStg, oppHpCur, oppShields, priors, oppAliveNow === 1, myHangry)
        : { moveIdx: -1, dmg: -1 };
    const oppChoice =
      oppFastCd === 0
        ? selectMoveZeroGc(oppCur, myCur, oppEnCur, oppHpCur, oppAtkStg, myDefStg, myHpCur, myShields, priors, myAliveNow === 1, oppHangry)
        : { moveIdx: -1, dmg: -1 };

    let myReadyMove = myChoice.moveIdx;
    let oppReadyMove = oppChoice.moveIdx;

    // Preserve surplus fast-move farm-downs when opponent has 0 shields & 1 fast move finishes them
    if (myReadyMove >= 0 && oppShields === 0 && oppAliveNow > 1) {
      const fDmg = fastDamageScalar(myCur, oppCur, myAtkStg, oppDefStg, getFastTypeMultiplier(myCur, oppCur));
      if (fDmg * 2 >= oppHpCur && myEnCur < 88 && oppEnCur < 35) {
        myReadyMove = -1;
      }
    }

    const bothFire = myReadyMove >= 0 && oppReadyMove >= 0;
    const myCmpAtk = myCur.cmpAtk;
    const oppCmpAtk = oppCur.cmpAtk;
    const isCmpTie = bothFire && Math.abs(myCmpAtk - oppCmpAtk) <= 0.15;

    if (!captureTrace && branchDepth === 0 && isCmpTie && cmpOrderOverride === 0) {
      midCmpIntScratch[0] = myHp0; midCmpIntScratch[1] = myHp1; midCmpIntScratch[2] = myHp2;
      midCmpIntScratch[3] = oppHp0; midCmpIntScratch[4] = oppHp1; midCmpIntScratch[5] = oppHp2;
      midCmpIntScratch[6] = myEn0; midCmpIntScratch[7] = myEn1; midCmpIntScratch[8] = myEn2;
      midCmpIntScratch[9] = oppEn0; midCmpIntScratch[10] = oppEn1; midCmpIntScratch[11] = oppEn2;
      midCmpIntScratch[12] = myAct; midCmpIntScratch[13] = oppAct;
      midCmpIntScratch[14] = myAtkStg; midCmpIntScratch[15] = myDefStg;
      midCmpIntScratch[16] = oppAtkStg; midCmpIntScratch[17] = oppDefStg;
      midCmpIntScratch[18] = myShields; midCmpIntScratch[19] = oppShields;
      midCmpIntScratch[20] = mySwapCd; midCmpIntScratch[21] = oppSwapCd;
      midCmpIntScratch[22] = myFastCd; midCmpIntScratch[23] = oppFastCd;
      midCmpIntScratch[24] = myHangry; midCmpIntScratch[25] = oppHangry;
      const aRes = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 1, midCmpIntScratch);
      const bRes = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, -1, midCmpIntScratch);
      return {
        ...aRes,
        terminalWinProb: Number((0.5 * aRes.terminalWinProb + 0.5 * bRes.terminalWinProb).toFixed(4))
      };
    }

    const myWinsCmp = cmpOrderOverride > 0 ? true : cmpOrderOverride < 0 ? false : isCmpTie ? true : myCmpAtk > oppCmpAtk;

    const executeMyCharged = (recomputeDmg = false, allowTurnAdvanceBranch = true): MidBattleFullRolloutResult | null => {
      const m = myReadyMove;
      const cost = myCur.cMoveCost[m];
      if (myAct === 0) myEn0 = Math.max(0, myEn0 - cost);
      else if (myAct === 1) myEn1 = Math.max(0, myEn1 - cost);
      else myEn2 = Math.max(0, myEn2 - cost);
      chargedThrowsTotal++;

      const dmg = recomputeDmg
        ? chargedDamageScalar(myCur, oppCur, m, myAtkStg, oppDefStg, getChargedTypeMultiplier(myCur, oppCur, m, myHangry))
        : myChoice.dmg;
      const curOppHp = getOppHp(oppAct);
      const curOppEn = getOppEn(oppAct);
      const isMoveStab = (myCur.cMoveTypeMult[m] || 1) > 1.05;
      const willOppShield =
        defenseMode === "strict_minimax"
          ? shouldShieldStrictMinimaxZeroGc(dmg, curOppHp, oppCur.maxHp, oppShields, curOppEn, oppCur, getMyEn(myAct) + cost)
          : shouldShieldLogisticZeroGc(dmg, curOppHp, oppCur.maxHp, oppShields, cost, curOppEn, priors, oppSuboptimal, isMoveStab);
      const mvName = myCur.cMoveNames?.[m] || myCur.cMoveTypes[m] || "Charged";
      if (willOppShield) {
        oppShields--;
        if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - 1);
        else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - 1);
        else oppHp2 = Math.max(0, oppHp2 - 1);
        pushMilestone({
          turnOffset: turn,
          estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
          kind: "SHIELD_USE",
          actor: "opp",
          subject: oppCur.name,
          target: myCur.name,
          moveName: mvName,
          subjectHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
          targetHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
          uShieldsLeft: myShields,
          oShieldsLeft: oppShields,
          energyStat: cost,
          lockSec: 0
        });
      } else {
        const hadShBefore = oppShields > 0;
        const hpBefore = curOppHp;
        const newOppHp = Math.max(0, curOppHp - dmg);
        if (oppAct === 0) oppHp0 = newOppHp;
        else if (oppAct === 1) oppHp1 = newOppHp;
        else oppHp2 = newOppHp;
        if (newOppHp === 0) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "KO_EVENT",
            actor: "user",
            subject: myCur.name,
            target: oppCur.name,
            moveName: mvName,
            subjectHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
            targetHpPct: 0,
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: getMyEn(myAct),
            lockSec: 0
          });
        } else if (hadShBefore && dmg >= Math.round(hpBefore * 0.25)) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "SHIELD_SAVE",
            actor: "opp",
            subject: oppCur.name,
            target: myCur.name,
            moveName: mvName,
            subjectHpPct: Math.round((newOppHp * 100) / Math.max(1, oppCur.maxHp)),
            targetHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: cost,
            lockSec: 0
          });
        }
      }

      if (myCur.isMorpeko) myHangry ^= 1;

      const bChance = myCur.cBuffChance[m];
      if (bChance > 0) {
        if (bChance >= 0.99) {
          myAtkStg = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
          myDefStg = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
          oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
          oppDefStg = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
        } else if (!captureTrace && branchDepth === 0 && allowTurnAdvanceBranch) {
          midBranchIntScratch[0] = myHp0; midBranchIntScratch[1] = myHp1; midBranchIntScratch[2] = myHp2;
          midBranchIntScratch[3] = oppHp0; midBranchIntScratch[4] = oppHp1; midBranchIntScratch[5] = oppHp2;
          midBranchIntScratch[6] = myEn0; midBranchIntScratch[7] = myEn1; midBranchIntScratch[8] = myEn2;
          midBranchIntScratch[9] = oppEn0; midBranchIntScratch[10] = oppEn1; midBranchIntScratch[11] = oppEn2;
          midBranchIntScratch[12] = myAct; midBranchIntScratch[13] = oppAct;
          midBranchIntScratch[14] = myAtkStg; midBranchIntScratch[15] = myDefStg;
          midBranchIntScratch[16] = oppAtkStg; midBranchIntScratch[17] = oppDefStg;
          midBranchIntScratch[18] = myShields; midBranchIntScratch[19] = oppShields;
          midBranchIntScratch[20] = mySwapCd; midBranchIntScratch[21] = oppSwapCd;
          midBranchIntScratch[22] = 1; midBranchIntScratch[23] = oppFastCd;
          midBranchIntScratch[24] = myHangry; midBranchIntScratch[25] = oppHangry;
          const noProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midBranchIntScratch);
          midBranchIntScratch[14] = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
          midBranchIntScratch[15] = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
          midBranchIntScratch[16] = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
          midBranchIntScratch[17] = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
          const withProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midBranchIntScratch);
          return {
            ...noProc,
            terminalWinProb: Number((bChance * withProc.terminalWinProb + (1 - bChance) * noProc.terminalWinProb).toFixed(4))
          };
        }
      }
      myFastCd = 1;
      return null;
    };

    const executeOppCharged = (recomputeDmg = false, allowTurnAdvanceBranch = true): MidBattleFullRolloutResult | null => {
      const m = oppReadyMove;
      const cost = oppCur.cMoveCost[m];
      if (oppAct === 0) oppEn0 = Math.max(0, oppEn0 - cost);
      else if (oppAct === 1) oppEn1 = Math.max(0, oppEn1 - cost);
      else oppEn2 = Math.max(0, oppEn2 - cost);
      chargedThrowsTotal++;

      const dmg = recomputeDmg
        ? chargedDamageScalar(oppCur, myCur, m, oppAtkStg, myDefStg, getChargedTypeMultiplier(oppCur, myCur, m, oppHangry))
        : oppChoice.dmg;
      const curMyHp = getMyHp(myAct);
      const curMyEn = getMyEn(myAct);
      const willMyShield = shouldShieldStrictMinimaxZeroGc(dmg, curMyHp, myCur.maxHp, myShields, curMyEn, myCur, getOppEn(oppAct) + cost);
      const mvName = oppCur.cMoveNames?.[m] || oppCur.cMoveTypes[m] || "Charged";
      if (willMyShield) {
        myShields--;
        if (myAct === 0) myHp0 = Math.max(0, myHp0 - 1);
        else if (myAct === 1) myHp1 = Math.max(0, myHp1 - 1);
        else myHp2 = Math.max(0, myHp2 - 1);
        pushMilestone({
          turnOffset: turn,
          estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
          kind: "SHIELD_USE",
          actor: "user",
          subject: myCur.name,
          target: oppCur.name,
          moveName: mvName,
          subjectHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
          targetHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
          uShieldsLeft: myShields,
          oShieldsLeft: oppShields,
          energyStat: cost,
          lockSec: 0
        });
      } else {
        const hadShBefore = myShields > 0;
        const hpBefore = curMyHp;
        const newMyHp = Math.max(0, curMyHp - dmg);
        if (myAct === 0) myHp0 = newMyHp;
        else if (myAct === 1) myHp1 = newMyHp;
        else myHp2 = newMyHp;
        if (newMyHp === 0) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "KO_EVENT",
            actor: "opp",
            subject: oppCur.name,
            target: myCur.name,
            moveName: mvName,
            subjectHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
            targetHpPct: 0,
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: getOppEn(oppAct),
            lockSec: 0
          });
        } else if (hadShBefore && dmg >= Math.round(hpBefore * 0.25)) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "SHIELD_SAVE",
            actor: "user",
            subject: myCur.name,
            target: oppCur.name,
            moveName: mvName,
            subjectHpPct: Math.round((newMyHp * 100) / Math.max(1, myCur.maxHp)),
            targetHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: cost,
            lockSec: 0
          });
        }
      }
      if (oppCur.isMorpeko) oppHangry ^= 1;
      const oChance = oppCur.cBuffChance[m];
      if (oChance > 0) {
        if (oChance >= 0.99) {
          oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + oppCur.cSelfAtk[m]));
          oppDefStg = Math.max(-4, Math.min(4, oppDefStg + oppCur.cSelfDef[m]));
          myAtkStg = Math.max(-4, Math.min(4, myAtkStg + oppCur.cOppAtk[m]));
          myDefStg = Math.max(-4, Math.min(4, myDefStg + oppCur.cOppDef[m]));
        } else if (!captureTrace && branchDepth === 0 && allowTurnAdvanceBranch) {
          midBranchIntScratch[0] = myHp0; midBranchIntScratch[1] = myHp1; midBranchIntScratch[2] = myHp2;
          midBranchIntScratch[3] = oppHp0; midBranchIntScratch[4] = oppHp1; midBranchIntScratch[5] = oppHp2;
          midBranchIntScratch[6] = myEn0; midBranchIntScratch[7] = myEn1; midBranchIntScratch[8] = myEn2;
          midBranchIntScratch[9] = oppEn0; midBranchIntScratch[10] = oppEn1; midBranchIntScratch[11] = oppEn2;
          midBranchIntScratch[12] = myAct; midBranchIntScratch[13] = oppAct;
          midBranchIntScratch[14] = myAtkStg; midBranchIntScratch[15] = myDefStg;
          midBranchIntScratch[16] = oppAtkStg; midBranchIntScratch[17] = oppDefStg;
          midBranchIntScratch[18] = myShields; midBranchIntScratch[19] = oppShields;
          midBranchIntScratch[20] = mySwapCd; midBranchIntScratch[21] = oppSwapCd;
          midBranchIntScratch[22] = myFastCd; midBranchIntScratch[23] = 1;
          midBranchIntScratch[24] = myHangry; midBranchIntScratch[25] = oppHangry;
          const noProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midBranchIntScratch);
          midBranchIntScratch[16] = Math.max(-4, Math.min(4, oppAtkStg + oppCur.cSelfAtk[m]));
          midBranchIntScratch[17] = Math.max(-4, Math.min(4, oppDefStg + oppCur.cSelfDef[m]));
          midBranchIntScratch[14] = Math.max(-4, Math.min(4, myAtkStg + oppCur.cOppAtk[m]));
          midBranchIntScratch[15] = Math.max(-4, Math.min(4, myDefStg + oppCur.cOppDef[m]));
          const withProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, initialState, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midBranchIntScratch);
          return {
            ...noProc,
            terminalWinProb: Number((oChance * withProc.terminalWinProb + (1 - oChance) * noProc.terminalWinProb).toFixed(4))
          };
        }
      }
      oppFastCd = 1;
      return null;
    };

    if (bothFire) {
      if (myWinsCmp) {
        const early = executeMyCharged(false, false);
        if (early) return early;
        if (getOppHp(oppAct) > 0) {
          const oppEarly = executeOppCharged(true, true);
          if (oppEarly) return oppEarly;
        }
      } else {
        const oppEarly = executeOppCharged(false, false);
        if (oppEarly) return oppEarly;
        if (getMyHp(myAct) > 0) {
          const early = executeMyCharged(true, true);
          if (early) return early;
        }
      }
    } else if (myReadyMove >= 0) {
      const early = executeMyCharged();
      if (early) return early;
    } else if (oppReadyMove >= 0) {
      const oppEarly = executeOppCharged();
      if (oppEarly) return oppEarly;
    } else {
      if (myFastCd === 0) {
        const fDmg = fastDamageScalar(myCur, oppCur, myAtkStg, oppDefStg, getFastTypeMultiplier(myCur, oppCur));
        const newOppHp = Math.max(0, getOppHp(oppAct) - fDmg);
        if (oppAct === 0) oppHp0 = newOppHp;
        else if (oppAct === 1) oppHp1 = newOppHp;
        else oppHp2 = newOppHp;
        const newEn = Math.min(100, getMyEn(myAct) + myCur.fastEnergyGain);
        if (myAct === 0) myEn0 = newEn;
        else if (myAct === 1) myEn1 = newEn;
        else myEn2 = newEn;
        myFastCd = myCur.fastTurns;
        if (newOppHp === 0) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "KO_EVENT",
            actor: "user",
            subject: myCur.name,
            target: oppCur.name,
            moveName: "Fast Move",
            subjectHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
            targetHpPct: 0,
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: newEn,
            lockSec: 0
          });
        } else if (!uEnergyHighLogged && newEn >= 75) {
          uEnergyHighLogged = true;
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "ENERGY_THRESHOLD",
            actor: "user",
            subject: myCur.name,
            target: oppCur.name,
            moveName: "",
            subjectHpPct: Math.round((getMyHp(myAct) * 100) / Math.max(1, myCur.maxHp)),
            targetHpPct: Math.round((newOppHp * 100) / Math.max(1, oppCur.maxHp)),
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: newEn,
            lockSec: 0
          });
        }
      }
      if (oppFastCd === 0) {
        const fDmg = fastDamageScalar(oppCur, myCur, oppAtkStg, myDefStg, getFastTypeMultiplier(oppCur, myCur));
        const newMyHp = Math.max(0, getMyHp(myAct) - fDmg);
        if (myAct === 0) myHp0 = newMyHp;
        else if (myAct === 1) myHp1 = newMyHp;
        else myHp2 = newMyHp;
        const newEn = Math.min(100, getOppEn(oppAct) + oppCur.fastEnergyGain);
        if (oppAct === 0) oppEn0 = newEn;
        else if (oppAct === 1) oppEn1 = newEn;
        else oppEn2 = newEn;
        oppFastCd = oppCur.fastTurns;
        if (newMyHp === 0) {
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "KO_EVENT",
            actor: "opp",
            subject: oppCur.name,
            target: myCur.name,
            moveName: "Fast Move",
            subjectHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
            targetHpPct: 0,
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: newEn,
            lockSec: 0
          });
        } else if (!oEnergyHighLogged && newEn >= 75) {
          oEnergyHighLogged = true;
          pushMilestone({
            turnOffset: turn,
            estSec: buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
            kind: "ENERGY_THRESHOLD",
            actor: "opp",
            subject: oppCur.name,
            target: myCur.name,
            moveName: "",
            subjectHpPct: Math.round((getOppHp(oppAct) * 100) / Math.max(1, oppCur.maxHp)),
            targetHpPct: Math.round((newMyHp * 100) / Math.max(1, myCur.maxHp)),
            uShieldsLeft: myShields,
            oShieldsLeft: oppShields,
            energyStat: newEn,
            lockSec: 0
          });
        }
      }
    }

    if (captureTrace && turn > 0 && turn % 8 === 0 && samples.length < 18) {
      samples.push({
        stepTurn: turn,
        prob: computeFastIntermediateWinProbZeroGc(
          myTeam,
          oppTeam,
          myHp0,
          myHp1,
          myHp2,
          oppHp0,
          oppHp1,
          oppHp2,
          myEn0,
          myEn1,
          myEn2,
          oppEn0,
          oppEn1,
          oppEn2,
          myShields,
          oppShields,
          myAct,
          oppAct
        )
      });
    }

    const myRem = (myHp0 > 0 ? 1 : 0) + (myHp1 > 0 ? 1 : 0) + (myHp2 > 0 ? 1 : 0);
    const oppRem = (oppHp0 > 0 ? 1 : 0) + (oppHp1 > 0 ? 1 : 0) + (oppHp2 > 0 ? 1 : 0);
    if (myRem === 0 || oppRem === 0) break;
  }

  const myAliveEnd = (myHp0 > 0 ? 1 : 0) + (myHp1 > 0 ? 1 : 0) + (myHp2 > 0 ? 1 : 0);
  const oppAliveEnd = (oppHp0 > 0 ? 1 : 0) + (oppHp1 > 0 ? 1 : 0) + (oppHp2 > 0 ? 1 : 0);
  const myFracEnd =
    (myHp0 / Math.max(1, myTeam[0].maxHp) +
      myHp1 / Math.max(1, myTeam[1].maxHp) +
      myHp2 / Math.max(1, myTeam[2].maxHp)) /
    3;
  const oppFracEnd =
    (oppHp0 / Math.max(1, oppTeam[0].maxHp) +
      oppHp1 / Math.max(1, oppTeam[1].maxHp) +
      oppHp2 / Math.max(1, oppTeam[2].maxHp)) /
    3;
  const myBankedEnFrac =
    ((myHp0 > 0 ? myEn0 : 0) + (myHp1 > 0 ? myEn1 : 0) + (myHp2 > 0 ? myEn2 : 0)) / 300;
  const oppBankedEnFrac =
    ((oppHp0 > 0 ? oppEn0 : 0) + (oppHp1 > 0 ? oppEn1 : 0) + (oppHp2 > 0 ? oppEn2 : 0)) / 300;

  let terminalWinProb = 0.5;
  let winnerSide: "user" | "opp" | "tie" = "tie";
  if (oppAliveEnd === 0 && myAliveEnd > 0) {
    winnerSide = "user";
    const effMargin =
      0.035 + 1.15 * myFracEnd + 0.09 * myShields + 0.08 * myBankedEnFrac + 0.04 * (myAliveEnd - 1);
    terminalWinProb = Math.max(0.53, Math.min(0.98, 1 / (1 + Math.exp(-5.2 * effMargin))));
  } else if (myAliveEnd === 0 && oppAliveEnd > 0) {
    winnerSide = "opp";
    const effMargin = -(
      0.035 + 1.15 * oppFracEnd + 0.09 * oppShields + 0.08 * oppBankedEnFrac + 0.04 * (oppAliveEnd - 1)
    );
    terminalWinProb = Math.max(0.02, Math.min(0.47, 1 / (1 + Math.exp(-5.2 * effMargin))));
  } else {
    const diff = myFracEnd - oppFracEnd + 0.08 * (myShields - oppShields) + 0.04 * (myAliveEnd - oppAliveEnd);
    terminalWinProb = Math.max(0.05, Math.min(0.95, 1 / (1 + Math.exp(-4.2 * diff))));
    if (terminalWinProb > 0.52) winnerSide = "user";
    else if (terminalWinProb < 0.48) winnerSide = "opp";
  }
  terminalWinProb = Number(terminalWinProb.toFixed(4));

  if (captureTrace) {
    samples.push({ stepTurn: Math.max(1, endTurn), prob: terminalWinProb });
  }

  return {
    terminalWinProb,
    turnCount: Math.max(1, endTurn),
    estFinishSec: buildMidMilestoneEstSec(Math.max(1, endTurn), baseStartSec, chargedThrowsTotal),
    winnerSide,
    finalUHpPct: [
      Math.round((myHp0 * 100) / Math.max(1, myTeam[0].maxHp)),
      Math.round((myHp1 * 100) / Math.max(1, myTeam[1].maxHp)),
      Math.round((myHp2 * 100) / Math.max(1, myTeam[2].maxHp))
    ],
    finalOHpPct: [
      Math.round((oppHp0 * 100) / Math.max(1, oppTeam[0].maxHp)),
      Math.round((oppHp1 * 100) / Math.max(1, oppTeam[1].maxHp)),
      Math.round((oppHp2 * 100) / Math.max(1, oppTeam[2].maxHp))
    ],
    finalUShields: myShields,
    finalOShields: oppShields,
    samples,
    milestones
  };
}
