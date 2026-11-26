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
  resolveMoveBuffEffect,
  getRecommendedMovesForPokemon,
  getTypeMultiplier,
  resolveChargedMove,
  resolveEffectiveChargedMovePower,
  resolveMegaPlusMove,
  resolveMegaScaledMember
} from "./pokemonDb";
import {
  EmpiricalCoreDistribution,
  Stage1ShortlistTrio
} from "./tempoSynthesisEngine";

export const SIM_TURN_CAP = 480;
export const SWAP_LOCK_TURNS = 90;

export interface CoachOpponentPriors {
  pOppShieldNuke: number;
  pOppShieldBait: number;
  maxBaitRisk: number;
}

export const DEFAULT_COACH_OPPONENT_PRIORS: CoachOpponentPriors = {
  pOppShieldNuke: 0.72,
  pOppShieldBait: 0.35,
  maxBaitRisk: 0.5
};

export interface PackedCombatant {
  name: string;
  effAtk: number;
  effDef: number;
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
  types: string[];
  isShadow: boolean;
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

// Stage multiplier lookup indexed by stage + 4 (`-4..+4` -> `0..8`)
const STAGE_MULTS = new Float32Array([
  0.5, 4 / 7, 4 / 6, 4 / 5, 1.0, 1.25, 1.5, 1.75, 2.0
]);

/**
 * GUARDRAIL #4: Pre-allocated reusable flat scratch buffer for depth-1 fractional buff splits.
 * Zero heap allocations inside the 0..480 turn simulation loop.
 */
const SCRATCH_INT_SLOTS = 24;
const branchIntScratch = new Int16Array(SCRATCH_INT_SLOTS);
const cmpIntScratch = new Int16Array(SCRATCH_INT_SLOTS);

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

  for (let i = 0; i < 3; i++) {
    const cm = cMoves[i];
    if (!cm || !cm.name) continue;
    const effP = resolveEffectiveChargedMovePower(cm.power, cm.name, plusLvl);
    if (effP <= 0) continue;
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

  return {
    name: member.name,
    effAtk,
    effDef,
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
    types: base.types,
    isShadow
  };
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

function getChargedTypeMultiplier(atk: PackedCombatant, def: PackedCombatant, moveIdx: number): number {
  return getTypeMultiplier(atk.cMoveTypes[moveIdx] || atk.types[0] || "normal", def.types);
}

/**
 * Deterministic Zero-GC 3v3 turn rollout.
 * Uses pre-allocated flat `branchIntScratch` when evaluating 1 fractional buff split (`branchDepth === 0`).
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
  cmpOrderOverride: -1 | 0 | 1 = 0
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

  let fastDmgTotal = 0;
  let chargedDmgTotal = 0;
  let chargedThrowsTotal = 0;
  let firstShieldStripTurn = SIM_TURN_CAP;

  for (let turn = startTurnOverride; turn < SIM_TURN_CAP; turn++) {
    const myCur = myTeam[myAct];
    const oppCur = oppTeam[oppAct];
    const myHpCur = myAct === 0 ? myHp0 : myAct === 1 ? myHp1 : myHp2;
    const oppHpCur = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;

    if (myHpCur <= 0) {
      const nextMy = myAct === 0 ? (myHp1 > 0 ? 1 : myHp2 > 0 ? 2 : -1)
        : myAct === 1 ? (myHp2 > 0 ? 2 : myHp0 > 0 ? 0 : -1)
        : (myHp0 > 0 ? 0 : myHp1 > 0 ? 1 : -1);
      if (nextMy < 0) {
        return finalizeTelemetry(0, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn);
      }
      myAct = nextMy;
      myAtkStg = 0; myDefStg = 0; myFastCd = 0;
      continue;
    }
    if (oppHpCur <= 0) {
      const nextOpp = oppAct === 0 ? (oppHp1 > 0 ? 1 : oppHp2 > 0 ? 2 : -1)
        : oppAct === 1 ? (oppHp2 > 0 ? 2 : oppHp0 > 0 ? 0 : -1)
        : (oppHp0 > 0 ? 0 : oppHp1 > 0 ? 1 : -1);
      if (nextOpp < 0) {
        return finalizeTelemetry(1, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn);
      }
      oppAct = nextOpp;
      oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0;
      continue;
    }

    if (mySwapCd > 0) mySwapCd--;
    if (oppSwapCd > 0) oppSwapCd--;

    // Voluntary switch action on Lead (Guardrail #3: uses caller-selected pivotSlotIdx 1 or 2)
    if (myAct === 0 && mySwappedOnce === 0 && mySwapCd === 0) {
      const pivotAlive = pivotSlotIdx === 1 ? myHp1 > 0 : myHp2 > 0;
      if (pivotAlive && ((leadAction === "PIVOT" && turn >= 2) || (leadAction === "HIT_AND_RUN" && didHitCharge === 1))) {
        myAct = pivotSlotIdx;
        myAtkStg = 0; myDefStg = 0; myFastCd = 0;
        mySwapCd = SWAP_LOCK_TURNS;
        mySwappedOnce = 1;
        continue;
      }
    }

    const myEnCur = myAct === 0 ? myEn0 : myAct === 1 ? myEn1 : myEn2;
    const oppEnCur = oppAct === 0 ? oppEn0 : oppAct === 1 ? oppEn1 : oppEn2;

    // Pick best ready charged move
    let myReadyMove = -1;
    let myBestDmg = -1;
    if (myFastCd === 0) {
      for (let m = 0; m < 3; m++) {
        if (myCur.cMovePower[m] > 0 && myEnCur >= myCur.cMoveCost[m]) {
          const d = chargedDamageScalar(myCur, oppCur, m, myAtkStg, oppDefStg, getChargedTypeMultiplier(myCur, oppCur, m));
          if (d > myBestDmg) {
            myBestDmg = d;
            myReadyMove = m;
          }
        }
      }
    }

    let oppReadyMove = -1;
    let oppBestDmg = -1;
    if (oppFastCd === 0) {
      for (let m = 0; m < 3; m++) {
        if (oppCur.cMovePower[m] > 0 && oppEnCur >= oppCur.cMoveCost[m]) {
          const d = chargedDamageScalar(oppCur, myCur, m, oppAtkStg, myDefStg, getChargedTypeMultiplier(oppCur, myCur, m));
          if (d > oppBestDmg) {
            oppBestDmg = d;
            oppReadyMove = m;
          }
        }
      }
    }

    // CMP handling including deterministic 0.5/0.5 tie when effAtk matches closely
    const bothFire = myReadyMove >= 0 && oppReadyMove >= 0;
    const myCmpAtk = myCur.effAtk * (STAGE_MULTS[myAtkStg + 4] || 1);
    const oppCmpAtk = oppCur.effAtk * (STAGE_MULTS[oppAtkStg + 4] || 1);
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
      const meFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpIntScratch, 1);
      const oppFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpIntScratch, -1);
      const avgRating = Math.round(0.5 * meFirst.rating + 0.5 * oppFirst.rating);
      return finalizeTelemetry(avgRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, avgRating);
    }
    const myWinsCmp = cmpOrderOverride > 0 ? true : cmpOrderOverride < 0 ? false : isCmpTie ? true : myCmpAtk > oppCmpAtk;

    const executeMyCharged = (): number => {
      const m = myReadyMove;
      const cost = myCur.cMoveCost[m];
      if (myAct === 0) myEn0 = Math.max(0, myEn0 - cost);
      else if (myAct === 1) myEn1 = Math.max(0, myEn1 - cost);
      else myEn2 = Math.max(0, myEn2 - cost);
      didHitCharge = 1;
      chargedThrowsTotal++;

      const dmg = myBestDmg;
      const effThreat = dmg / Math.max(1, oppHpCur);
      const willOppShield =
        oppShields > 0 &&
        (effThreat >= priors.maxBaitRisk || (effThreat >= 0.36 && priors.pOppShieldNuke >= 0.55));
      if (willOppShield) {
        oppShields--;
        if (turn < firstShieldStripTurn) firstShieldStripTurn = turn;
        chargedDmgTotal += 1;
        if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - 1);
        else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - 1);
        else oppHp2 = Math.max(0, oppHp2 - 1);
      } else {
        chargedDmgTotal += Math.min(dmg, oppHpCur);
        if (oppAct === 0) oppHp0 = Math.max(0, oppHp0 - dmg);
        else if (oppAct === 1) oppHp1 = Math.max(0, oppHp1 - dmg);
        else oppHp2 = Math.max(0, oppHp2 - dmg);
      }

      const bChance = myCur.cBuffChance[m];
      if (bChance > 0) {
        if (bChance >= 0.99 || branchDepth >= 1) {
          const factor = bChance >= 0.99 ? 1 : 0;
          if (factor > 0) {
            myAtkStg = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
            myDefStg = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
            oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
            oppDefStg = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
          }
        } else {
          // GUARDRAIL #4: Depth-1 deterministic p_b * proc + (1 - p_b) * no-proc via flat scratch buffer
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

          const noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch);
          branchIntScratch[14] = Math.max(-4, Math.min(4, myAtkStg + myCur.cSelfAtk[m]));
          branchIntScratch[15] = Math.max(-4, Math.min(4, myDefStg + myCur.cSelfDef[m]));
          branchIntScratch[16] = Math.max(-4, Math.min(4, oppAtkStg + myCur.cOppAtk[m]));
          branchIntScratch[17] = Math.max(-4, Math.min(4, oppDefStg + myCur.cOppDef[m]));
          const withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, branchIntScratch);

          return Math.round(bChance * withProc.rating + (1 - bChance) * noProc.rating);
        }
      }
      myFastCd = 1;
      return -1;
    };

    const executeOppCharged = () => {
      const m = oppReadyMove;
      const cost = oppCur.cMoveCost[m];
      if (oppAct === 0) oppEn0 = Math.max(0, oppEn0 - cost);
      else if (oppAct === 1) oppEn1 = Math.max(0, oppEn1 - cost);
      else oppEn2 = Math.max(0, oppEn2 - cost);

      const dmg = oppBestDmg;
      const willMyShield = myShields > 0 && dmg >= myHpCur * 0.48;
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
      const bChance = oppCur.cBuffChance[m];
      if (bChance >= 0.99) {
        oppAtkStg = Math.max(-4, Math.min(4, oppAtkStg + oppCur.cSelfAtk[m]));
        oppDefStg = Math.max(-4, Math.min(4, oppDefStg + oppCur.cSelfDef[m]));
        myAtkStg = Math.max(-4, Math.min(4, myAtkStg + oppCur.cOppAtk[m]));
        myDefStg = Math.max(-4, Math.min(4, myDefStg + oppCur.cOppDef[m]));
      }
      oppFastCd = 1;
    };

    if (bothFire) {
      if (myWinsCmp) {
        const earlyRating = executeMyCharged();
        if (earlyRating >= 0) {
          return finalizeTelemetry(earlyRating / 1000, turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, earlyRating);
        }
        const remOpp = oppAct === 0 ? oppHp0 : oppAct === 1 ? oppHp1 : oppHp2;
        if (remOpp > 0) executeOppCharged();
      } else {
        executeOppCharged();
        const remMy = myAct === 0 ? myHp0 : myAct === 1 ? myHp1 : myHp2;
        if (remMy > 0) {
          const earlyRating = executeMyCharged();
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
      executeOppCharged();
      continue;
    }

    // Fast move ticks
    if (myFastCd === 0) {
      const fDmg = fastDamageScalar(myCur, oppCur, myAtkStg, oppDefStg, getFastTypeMultiplier(myCur, oppCur));
      fastDmgTotal += Math.min(fDmg, oppHpCur);
      if (oppAct === 0) { oppHp0 = Math.max(0, oppHp0 - fDmg); oppEn0 = oppEn0; }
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
      const oDmg = fastDamageScalar(oppCur, myCur, oppAtkStg, myDefStg, getFastTypeMultiplier(oppCur, myCur));
      if (myAct === 0) myHp0 = Math.max(0, myHp0 - oDmg);
      else if (myAct === 1) myHp1 = Math.max(0, myHp1 - oDmg);
      else myHp2 = Math.max(0, myHp2 - oDmg);

      if (oppAct === 0) oppEn0 = Math.min(100, oppEn0 + oppCur.fastEnergyGain);
      else if (oppAct === 1) oppEn1 = Math.min(100, oppEn1 + oppCur.fastEnergyGain);
      else oppEn2 = Math.min(100, oppEn2 + oppCur.fastEnergyGain);
      oppFastCd = oppCur.fastTurns - 1;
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
 * Evaluates a Stage 1 trio across Fog-of-War Level 1 opponent cores (Blind-3 grouped by opponent Lead M1),
 * checking both Slot 2 and Slot 3 pivot targets on `ABC` & `DUO` (Guardrail #3).
 */
export function evaluateTrioDeepFogOfWar(
  trio: Stage1ShortlistTrio,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
): { evDeep: number; psiBeat: number; psiPace: number; psiBulk: number; leadPlaybook: LeadPlaybookEntry[] } {
  const league = trio.league;
  const myTeam: [PackedCombatant, PackedCombatant, PackedCombatant] = [
    packCombatantForLeague(trio.slots[0].member, league),
    packCombatantForLeague(trio.slots[1].member, league),
    packCombatantForLeague(trio.slots[2].member, league)
  ];

  // Group opponent cores conditioned on Lead M1
  const leadList = coreDist.metaTargets.slice(0, 8);
  const pivotTargets: Array<1 | 2> = trio.archetype === "ABB" ? [1] : [1, 2];
  const actions: LeadPlaybookAction[] = ["STAY", "PIVOT", "HIT_AND_RUN"];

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
    // Find top 2 companion cores containing or paired with m1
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

    let bestAction: LeadPlaybookAction = "STAY";
    let bestPivotIdx: 1 | 2 = 1;
    let bestActionEv = -1;
    let bestBeat = 0.5;
    let bestPace = 0.5;
    let bestBulk = 0.5;

    for (const action of actions) {
      const allowedPivots: Array<1 | 2> = action === "STAY" ? [1] : pivotTargets;
      for (const pIdx of allowedPivots) {
        let actEv = 0;
        let actW = 0;
        let bSum = 0;
        let pSum = 0;
        let kSum = 0;
        for (const core of fallbackCores) {
          const partnerName = core.oppA === m1Target.name ? core.oppB : core.oppA;
          const thirdName = coreDist.metaTargets.find((x) => x.name !== m1Target.name && x.name !== partnerName)?.name || partnerName;
          const oppTri: [PackedCombatant, PackedCombatant, PackedCombatant] = [
            pM1,
            getOppPacked(partnerName),
            getOppPacked(thirdName)
          ];
          const res = rollout3v3ZeroGc(myTeam, oppTri, action, pIdx, priors);
          const cw = Math.max(0.05, core.weight);
          actEv += res.rating * cw;
          bSum += res.psiBeat * cw;
          pSum += res.psiPace * cw;
          kSum += res.psiBulk * cw;
          actW += cw;
        }
        const meanEv = actW > 0 ? actEv / actW : 500;
        if (meanEv > bestActionEv) {
          bestActionEv = meanEv;
          bestAction = action;
          bestPivotIdx = pIdx;
          bestBeat = actW > 0 ? bSum / actW : 0.5;
          bestPace = actW > 0 ? pSum / actW : 0.5;
          bestBulk = actW > 0 ? kSum / actW : 0.5;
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
      leadPlaybook.push({
        oppLead: m1Target.name,
        action: bestAction,
        pivotTarget: bestAction === "STAY" ? undefined : trio.slots[bestPivotIdx].name,
        note: `${bestAction === "STAY" ? "Stay & press alignment" : bestAction === "HIT_AND_RUN" ? `Throw 1 charged, pivot → ${trio.slots[bestPivotIdx].name}` : `Safe pivot → ${trio.slots[bestPivotIdx].name}`}`
      });
    }
  }

  return {
    evDeep: totalW > 0 ? totalEv / totalW : 500,
    psiBeat: totalW > 0 ? beatAcc / totalW : 0.5,
    psiPace: totalW > 0 ? paceAcc / totalW : 0.5,
    psiBulk: totalW > 0 ? bulkAcc / totalW : 0.5,
    leadPlaybook
  };
}

/**
 * Selects the 4 distinct Curated Playstyle Slots (`BEST_OVERALL`, `BEATDOWN`, `PACE`, `BULK`)
 * for an archetype from Stage 1 shortlists, annotating `BEST_OVERALL` with secondary natural
 * tempo badges when `max_k (0.5 * Z'_k + 0.5 * psi_k^sim) >= 0.65`.
 */
export function selectFourTempoSlotsForArchetype(
  shortlistsBySlot: Record<TempoSlotKind, Stage1ShortlistTrio[]>,
  coreDist: EmpiricalCoreDistribution,
  priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
): Record<TempoSlotKind, CuratedStage2Result | null> {
  const evaluatedPool: CuratedStage2Result[] = [];
  const seenTrioKeys = new Set<string>();
  const allCandidates = [
    ...(shortlistsBySlot.BEST_OVERALL || []),
    ...(shortlistsBySlot.BEATDOWN || []),
    ...(shortlistsBySlot.PACE || []),
    ...(shortlistsBySlot.BULK || [])
  ];

  for (const trio of allCandidates) {
    const key = trio.slots.map((s) => `${s.dex}:${s.member.fastMove}:${s.member.chargedMove1}:${s.member.chargedMove2}`).sort().join("|");
    if (seenTrioKeys.has(key)) continue;
    seenTrioKeys.add(key);
    const sim = evaluateTrioDeepFogOfWar(trio, coreDist, priors);
    evaluatedPool.push({
      trio,
      evDeep: sim.evDeep,
      psiBeat: sim.psiBeat,
      psiPace: sim.psiPace,
      psiBulk: sim.psiBulk,
      leadPlaybook: sim.leadPlaybook
    });
  }

  const out: Record<TempoSlotKind, CuratedStage2Result | null> = {
    BEST_OVERALL: null,
    BEATDOWN: null,
    PACE: null,
    BULK: null
  };
  if (evaluatedPool.length === 0) return out;

  const evVals = evaluatedPool.map((e) => e.evDeep);
  const minEv = Math.min(...evVals);
  const spanEv = Math.max(1e-3, Math.max(...evVals) - minEv);
  const usedSpeciesKey = new Set<string>();
  const trioSpeciesKey = (c: CuratedStage2Result) =>
    c.trio.slots.map((s) => s.dex).sort((a, b) => a - b).join(",");

  // 1. BEST_OVERALL — 0 tempo bias
  const bestOverall = [...evaluatedPool].sort((a, b) => b.evDeep - a.evDeep)[0];
  const compBeatBest = 0.5 * bestOverall.trio.zBeat + 0.5 * bestOverall.psiBeat;
  const compPaceBest = 0.5 * bestOverall.trio.zPace + 0.5 * bestOverall.psiPace;
  const compBulkBest = 0.5 * bestOverall.trio.zBulk + 0.5 * bestOverall.psiBulk;
  const topTempoVal = Math.max(compBeatBest, compPaceBest, compBulkBest);
  let naturalBadge: string | undefined;
  if (topTempoVal >= 0.65) {
    naturalBadge =
      compPaceBest === topTempoVal
        ? "⚡ Pace"
        : compBeatBest === topTempoVal
        ? "⚔️ Beatdown"
        : "🛡️ Bulk";
  }
  out.BEST_OVERALL = { ...bestOverall, tempoBadge: naturalBadge };
  usedSpeciesKey.add(trioSpeciesKey(bestOverall));

  const pickTempoSlot = (
    slot: Exclude<TempoSlotKind, "BEST_OVERALL">,
    badge: string,
    getComp: (e: CuratedStage2Result) => number
  ): CuratedStage2Result => {
    const scoreFn = (e: CuratedStage2Result) => {
      const nEv = (e.evDeep - minEv) / spanEv;
      return 0.55 * nEv + 0.45 * getComp(e);
    };
    const distinct = evaluatedPool
      .filter((e) => !usedSpeciesKey.has(trioSpeciesKey(e)))
      .sort((a, b) => scoreFn(b) - scoreFn(a));
    const chosen = (distinct[0] || [...evaluatedPool].sort((a, b) => scoreFn(b) - scoreFn(a))[0]);
    usedSpeciesKey.add(trioSpeciesKey(chosen));
    return { ...chosen, tempoBadge: badge };
  };

  out.BEATDOWN = pickTempoSlot("BEATDOWN", "⚔️ Beatdown", (e) => 0.5 * e.trio.zBeat + 0.5 * e.psiBeat);
  out.PACE = pickTempoSlot("PACE", "⚡ Pace", (e) => 0.5 * e.trio.zPace + 0.5 * e.psiPace);
  out.BULK = pickTempoSlot("BULK", "🛡️ Bulk", (e) => 0.5 * e.trio.zBulk + 0.5 * e.psiBulk);

  return out;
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
