package com.gbl.overlay

import com.gbl.overlay.OverlayService.Companion.LIVE_RANKINGS_MAP
import com.gbl.overlay.OverlayService.TeamMember
import com.gbl.overlay.TempoSynthesisEngine.EmpiricalCoreDistribution
import com.gbl.overlay.TempoSynthesisEngine.Stage1ShortlistTrio
import com.gbl.overlay.TempoSynthesisEngine.TempoSlotKind
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * TempoTurnSimEngine.kt — Stage 2 Zero-GC Turn-by-Turn 3v3 Fog-of-War Simulator & ML Best Buddy Analyzer
 *
 * Parity mirror of `src/data/tempoTurnSimEngine.ts`:
 * - Exact 0.5s PvP turn mechanics: T_swap = 90 turns (45s), 480-turn clock timeout, 0.5/0.5 CMP tie
 * - Guardrail #3: Evaluates Slot 2 vs Slot 3 PIVOT / HIT_AND_RUN targets on ABC & DUO (ABB locked to Slot 2)
 * - Guardrail #4: Reusable flat IntArray scratch buffer (`branchIntScratch`) w/ depth-1 cap on fractional buff splits
 * - OTA Coach opponent shielding priors + Blind-3 FoW grouping + 4-slot curated selector
 * - On-Demand 4-Pass Master League Best Buddy Analyzer (`Lv 50` vs `Lv 51` Slot 1 / 2 / 3)
 */
object TempoTurnSimEngine {

    const val SIM_TURN_CAP: Int = 480
    const val SWAP_LOCK_TURNS: Int = 90

    data class CoachOpponentPriors(
        val pOppShieldNuke: Double = 0.72,
        val pOppShieldBait: Double = 0.35,
        val maxBaitRisk: Double = 0.50,
        val shieldBias: Double = -1.2194,
        val wDmgFracHp: Double = 0.5331,
        val wRawDmgFrac: Double = 0.3809,
        val wIsLethal: Double = 0.7661,
        val wHas2Shields: Double = 0.2358,
        val wIsBait: Double = -0.4565,
        val wOppEnergyReady: Double = 0.2695,
        val baitRateWithShields: Double = 0.728,
        val nukeRateNoShields: Double = 0.35,
        val counterSwapBrDropMedian: Int = 100,
        val oppCatchAttemptRate: Double = 0.091,
        val oppOptimalTimingRate: Double = 0.92,
        val minimaxRationalityAlpha: Double = 0.65,
        val activeUserElo: Int = 2200,
        val abbLeadStayMinBr: Int = 560,
        val abbBaitMinBr: Int = 465,
        val abcLeadStayMinBr: Int = 550,
        val abcSoftLoseMinBr: Int = 470,
        val counterSwapGainThreshold: Int = 45
    )

    val DEFAULT_COACH_OPPONENT_PRIORS: CoachOpponentPriors = CoachOpponentPriors()

    class PackedCombatant(
        val name: String,
        val effAtk: Double,
        val effDef: Double,
        val maxHp: Int,
        val fastDmgBase: Double,
        val fastEnergyGain: Int,
        val fastTurns: Int,
        val fastType: String,
        val cMovePower: DoubleArray,
        val cMoveCost: IntArray,
        val cMoveTypes: Array<String>,
        val cMoveTypeMult: DoubleArray,
        val cSelfAtk: IntArray,
        val cSelfDef: IntArray,
        val cOppAtk: IntArray,
        val cOppDef: IntArray,
        val cBuffChance: DoubleArray,
        val types: List<String>,
        val isShadow: Boolean
    )

    data class Sim3v3Telemetry(
        val rating: Int,
        val psiBeat: Double,
        val psiPace: Double,
        val psiBulk: Double,
        val turnCount: Int
    )

    data class CuratedStage2Result(
        val trio: Stage1ShortlistTrio,
        val evDeep: Double,
        val sFinal: Int,
        val simWinPct: Double,
        val rawMatrixCoreBr: Int,
        val psiBeat: Double,
        val psiPace: Double,
        val psiBulk: Double,
        val leadPlaybook: List<LeadPlaybookEntry>,
        val tempoBadge: String? = null
    )

    data class BestBuddySlotReport(
        val slotIndex: Int,
        val speciesName: String,
        val baseCp: Int,
        val bbCp: Int,
        val baseEv: Double,
        val bbEv: Double,
        val deltaEv: Double,
        val flipTags: List<String>
    )

    data class MasterLeagueBestBuddyReport(
        val league: String,
        val baselineEv: Double,
        val recommendedSlotIndex: Int,
        val recommendedDeltaEv: Double,
        val slots: List<BestBuddySlotReport>
    )

    private val STAGE_MULTS: DoubleArray = doubleArrayOf(
        0.5, 4.0 / 7.0, 4.0 / 6.0, 4.0 / 5.0, 1.0, 1.25, 1.5, 1.75, 2.0
    )

    // GUARDRAIL #4: Thread-local reusable flat primitive buffer for depth-1 fractional buff splits (zero GC in 0..480 loop)
    private val scratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(24)
    }
    private val cmpScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(24)
    }

    fun packCombatantForLeague(
        member: TeamMember,
        league: String,
        plusMoveLevelOverride: Int? = null
    ): PackedCombatant {
        val isShadow = member.name.startsWith("Shadow ", ignoreCase = true)
        val raw = OverlayService.resolveRecommendedMovesForSpecies(
            member.name,
            league,
            member.cp.takeIf { it > 0 },
            member.ivs,
            member.isBestBuddy == true
        ) ?: OverlayService.getAllPokemonMeta().first()
        val scaled = OverlayService.computeEffectiveCombatStats(
            raw,
            league,
            member.cp.takeIf { it > 0 },
            member.ivs,
            member.isBestBuddy == true
        )
        val atkMult = if (isShadow) 1.2 else 1.0
        val defMult = if (isShadow) 0.8333333 else 1.0
        val effAtk = max(10.0, scaled.atk * atkMult)
        val effDef = max(10.0, scaled.def * defMult)
        val maxHp = max(10, scaled.hp)

        val fmName = member.fastMove.ifBlank { scaled.defaultFastMove }
        val fmTurns = OverlayService.resolveFastTurnsStatic(fmName, scaled.fastTurns.coerceIn(1, 5)).coerceIn(1, 5)
        val fmPower = OverlayService.resolveFastPowerStatic(fmName, fmTurns).toDouble()
        val fmEnergy = OverlayService.resolveFastEnergyStatic(fmName, fmTurns).coerceAtLeast(1)
        val fmType = OverlayService.resolveFastTypeStatic(fmName, scaled.types.firstOrNull() ?: "normal")
        val fmStab = if (scaled.types.any { it.equals(fmType, ignoreCase = true) }) 1.2 else 1.0

        val plusName = OverlayService.resolveMegaPlusMoveStatic(member.name, league)
        val plusLvl = plusMoveLevelOverride ?: member.plusMoveLevel ?: 4
        val cNames = arrayOf(
            member.chargedMove1.ifBlank { scaled.chargedMove1 },
            member.chargedMove2.ifBlank { scaled.chargedMove2 },
            plusName.orEmpty()
        )
        val cPower = DoubleArray(3)
        val cCost = IntArray(3) { 120 }
        val cTypes = Array(3) { scaled.types.firstOrNull() ?: "normal" }
        val cStab = DoubleArray(3) { 1.0 }
        val cSelfAtk = IntArray(3)
        val cSelfDef = IntArray(3)
        val cOppAtk = IntArray(3)
        val cOppDef = IntArray(3)
        val cChance = DoubleArray(3)

        for (i in 0..2) {
            val cName = cNames[i]
            if (cName.isBlank()) continue
            val ms = OverlayService.resolveChargedMoveStatsStatic(cName, scaled.types.firstOrNull() ?: "normal")
            val effP = OverlayService.resolveEffectiveChargedMovePowerStatic(ms.power.toDouble(), cName, plusLvl)
            if (effP <= 0.0) continue
            cPower[i] = effP
            cCost[i] = ms.energyCost.coerceIn(35, 100)
            cTypes[i] = ms.type
            cStab[i] = if (scaled.types.any { it.equals(ms.type, ignoreCase = true) }) 1.2 else 1.0
            val buff = OverlayService.resolveMoveBuffEffectStatic(cName)
            if (buff != null && buff.chance > 0.0) {
                cSelfAtk[i] = buff.selfAtkDelta
                cSelfDef[i] = buff.selfDefDelta
                cOppAtk[i] = buff.oppAtkDelta
                cOppDef[i] = buff.oppDefDelta
                cChance[i] = buff.chance.coerceIn(0.0, 1.0)
            }
        }

        return PackedCombatant(
            name = member.name,
            effAtk = effAtk,
            effDef = effDef,
            maxHp = maxHp,
            fastDmgBase = fmPower * fmStab,
            fastEnergyGain = fmEnergy,
            fastTurns = fmTurns,
            fastType = fmType,
            cMovePower = cPower,
            cMoveCost = cCost,
            cMoveTypes = cTypes,
            cMoveTypeMult = cStab,
            cSelfAtk = cSelfAtk,
            cSelfDef = cSelfDef,
            cOppAtk = cOppAtk,
            cOppDef = cOppDef,
            cBuffChance = cChance,
            types = scaled.types,
            isShadow = isShadow
        )
    }

    private fun fastDamageScalar(
        atk: PackedCombatant,
        def: PackedCombatant,
        atkStg: Int,
        defStg: Int,
        typeEff: Double
    ): Int {
        val aMult = STAGE_MULTS[(atkStg + 4).coerceIn(0, 8)]
        val dMult = STAGE_MULTS[(defStg + 4).coerceIn(0, 8)]
        return floor(0.5 * atk.fastDmgBase * ((atk.effAtk * aMult) / (def.effDef * dMult)) * typeEff * 1.3).toInt() + 1
    }

    private fun chargedDamageScalar(
        atk: PackedCombatant,
        def: PackedCombatant,
        moveIdx: Int,
        atkStg: Int,
        defStg: Int,
        typeEff: Double
    ): Int {
        val pwr = atk.cMovePower[moveIdx]
        if (pwr <= 0.0) return 0
        val aMult = STAGE_MULTS[(atkStg + 4).coerceIn(0, 8)]
        val dMult = STAGE_MULTS[(defStg + 4).coerceIn(0, 8)]
        return floor(0.5 * pwr * atk.cMoveTypeMult[moveIdx] * ((atk.effAtk * aMult) / (def.effDef * dMult)) * typeEff * 1.3).toInt() + 1
    }

    private fun findSelfDebuffMoveIdx(mon: PackedCombatant): Int {
        var bestIdx = -1
        var bestPwr = -1.0
        for (m in 0..2) {
            if (mon.cMovePower[m] > 0.0 && (mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1) && mon.cBuffChance[m] >= 0.5) {
                val pwr = mon.cMovePower[m] * mon.cMoveTypeMult[m]
                if (pwr > bestPwr) {
                    bestPwr = pwr
                    bestIdx = m
                }
            }
        }
        return bestIdx
    }

    private fun hasNonDebuffChargedMove(mon: PackedCombatant): Boolean {
        for (m in 0..2) {
            if (mon.cMovePower[m] > 0.0 && !(mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1)) {
                return true
            }
        }
        return false
    }

    private fun scoreHeadToHeadZeroGc(
        cand: PackedCombatant,
        foe: PackedCombatant,
        candHp: Int,
        foeHp: Int
    ): Double {
        val fEff = OverlayService.getTypeEffectivenessStatic(cand.fastType, foe.types)
        val oEff = OverlayService.getTypeEffectivenessStatic(foe.fastType, cand.types)
        val fDpt = fastDamageScalar(cand, foe, 0, 0, fEff).toDouble() / max(1, cand.fastTurns).toDouble()
        val oDpt = fastDamageScalar(foe, cand, 0, 0, oEff).toDouble() / max(1, foe.fastTurns).toDouble()
        var bestNuke = 0.0
        for (m in 0..2) {
            if (cand.cMovePower[m] > 0.0) {
                val d = chargedDamageScalar(cand, foe, m, 0, 0, OverlayService.getTypeEffectivenessStatic(cand.cMoveTypes[m], foe.types))
                val dps = (d.toDouble() / max(35, cand.cMoveCost[m]).toDouble()) * cand.fastEnergyGain.toDouble() / max(1, cand.fastTurns).toDouble()
                if (dps > bestNuke) bestNuke = dps
            }
        }
        var foeNuke = 0.0
        for (m in 0..2) {
            if (foe.cMovePower[m] > 0.0) {
                val d = chargedDamageScalar(foe, cand, m, 0, 0, OverlayService.getTypeEffectivenessStatic(foe.cMoveTypes[m], cand.types))
                val dps = (d.toDouble() / max(35, foe.cMoveCost[m]).toDouble()) * foe.fastEnergyGain.toDouble() / max(1, foe.fastTurns).toDouble()
                if (dps > foeNuke) foeNuke = dps
            }
        }
        val myTtk = foeHp.toDouble() / max(0.5, fDpt + bestNuke * 0.8)
        val foeTtk = candHp.toDouble() / max(0.5, oDpt + foeNuke * 0.8)
        return 500.0 + ((foeTtk - myTtk) / max(1.0, foeTtk + myTtk)) * 350.0
    }

    private fun shouldShieldLogisticZeroGc(
        dmg: Int,
        defHpCur: Int,
        defMaxHp: Int,
        defShields: Int,
        mvCost: Int,
        oppReadyEn: Int,
        priors: CoachOpponentPriors,
        suboptimalOppShield: Boolean = false,
        isStabMove: Boolean = true
    ): Boolean {
        if (defShields <= 0) return false
        val dmgFracHp = dmg.toDouble() / max(1, defHpCur).toDouble()
        val rawDmgFrac = dmg.toDouble() / max(1, defMaxHp).toDouble()
        val isLethal = if (dmg >= defHpCur) 1.0 else 0.0
        if (isLethal == 1.0 && dmgFracHp >= 0.95 && oppReadyEn >= 30 && !(suboptimalOppShield && !isStabMove)) return true
        if (!suboptimalOppShield && dmgFracHp >= priors.maxBaitRisk && rawDmgFrac >= 0.36 && priors.pOppShieldNuke >= 0.55) return true

        val has2 = if (defShields >= 2) 1.0 else 0.0
        val isBait = if (mvCost <= 45 && rawDmgFrac < 0.45) 1.0 else 0.0
        val eReady = if (oppReadyEn >= 35) 1.0 else 0.0
        val nukeAdj = (priors.pOppShieldNuke - 0.72) * 1.4
        var mistakeAdj = 0.0
        if (suboptimalOppShield) {
            if (has2 == 1.0 && mvCost <= 45) mistakeAdj += 1.15
            if (!isStabMove && mvCost >= 60) mistakeAdj -= 0.55
        }
        val z = priors.shieldBias +
            nukeAdj +
            mistakeAdj +
            priors.wDmgFracHp * dmgFracHp +
            priors.wRawDmgFrac * rawDmgFrac +
            priors.wIsLethal * isLethal +
            priors.wHas2Shields * has2 +
            priors.wIsBait * isBait +
            priors.wOppEnergyReady * eReady
        val p = 1.0 / (1.0 + kotlin.math.exp(-z))
        return p >= 0.48
    }

    private fun selectMoveZeroGc(
        atk: PackedCombatant,
        def: PackedCombatant,
        atkEn: Int,
        atkHpCur: Int,
        atkStg: Int,
        defStg: Int,
        defHpCur: Int,
        defShields: Int,
        priors: CoachOpponentPriors,
        greedyFirstMove: Boolean = false
    ): Pair<Int, Int> {
        var bestIdx = -1
        var bestDmg = -1
        var cheapestIdx = -1
        var cheapestCost = 999
        var cheapestDmg = 0
        var nukeCost = 0

        for (m in 0..2) {
            if (atk.cMovePower[m] <= 0.0) continue
            val cost = atk.cMoveCost[m]
            val d = chargedDamageScalar(atk, def, m, atkStg, defStg, OverlayService.getTypeEffectivenessStatic(atk.cMoveTypes[m], def.types))
            if (cost > nukeCost) nukeCost = cost
            if (cost < cheapestCost) {
                cheapestCost = cost
                cheapestIdx = m
                cheapestDmg = d
            }
            if (atkEn >= cost && d > bestDmg) {
                bestDmg = d
                bestIdx = m
            }
        }

        if (bestIdx < 0) return -1 to -1
        if (greedyFirstMove) return bestIdx to bestDmg
        if (defShields > 0 &&
            priors.baitRateWithShields >= 0.55 &&
            cheapestIdx >= 0 &&
            cheapestCost < nukeCost &&
            nukeCost - cheapestCost <= 30 &&
            atkEn >= cheapestCost
        ) {
            if (atkEn >= nukeCost) return cheapestIdx to cheapestDmg
            if (cheapestDmg >= defHpCur || atkHpCur * 5 <= atk.maxHp) return bestIdx to bestDmg
            return -1 to -1
        }
        return bestIdx to bestDmg
    }

    fun rollout3v3ZeroGc(
        myTeam: Array<PackedCombatant>,
        oppTeam: Array<PackedCombatant>,
        leadAction: String,
        pivotSlotIdx: Int,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        startTurnOverride: Int = 0,
        branchDepth: Int = 0,
        initialOverride: IntArray? = null,
        cmpOrderOverride: Int = 0,
        catchAttemptResistorSlot: Int = -1,
        oppSuboptimalBranch: Boolean = false
    ): Sim3v3Telemetry {
        var myHp0 = initialOverride?.get(0) ?: myTeam[0].maxHp
        var myHp1 = initialOverride?.get(1) ?: myTeam[1].maxHp
        var myHp2 = initialOverride?.get(2) ?: myTeam[2].maxHp
        var oppHp0 = initialOverride?.get(3) ?: oppTeam[0].maxHp
        var oppHp1 = initialOverride?.get(4) ?: oppTeam[1].maxHp
        var oppHp2 = initialOverride?.get(5) ?: oppTeam[2].maxHp

        var myEn0 = initialOverride?.get(6) ?: 0
        var myEn1 = initialOverride?.get(7) ?: 0
        var myEn2 = initialOverride?.get(8) ?: 0
        var oppEn0 = initialOverride?.get(9) ?: 0
        var oppEn1 = initialOverride?.get(10) ?: 0
        var oppEn2 = initialOverride?.get(11) ?: 0

        var myAct = initialOverride?.get(12) ?: 0
        var oppAct = initialOverride?.get(13) ?: 0
        var myAtkStg = initialOverride?.get(14) ?: 0
        var myDefStg = initialOverride?.get(15) ?: 0
        var oppAtkStg = initialOverride?.get(16) ?: 0
        var oppDefStg = initialOverride?.get(17) ?: 0

        var myShields = initialOverride?.get(18) ?: 2
        var oppShields = initialOverride?.get(19) ?: 2
        var mySwapCd = initialOverride?.get(20) ?: 0
        var oppSwapCd = initialOverride?.get(21) ?: 0
        var myFastCd = 0
        var oppFastCd = 0

        var mySwappedOnce = initialOverride?.get(22) ?: 0
        var didHitCharge = initialOverride?.get(23) ?: 0
        var oppPendingSwapTurn = -1
        var oppCatchUsed = 0

        val debuffMoveIdx = if (leadAction == "HIT_AND_RUN") findSelfDebuffMoveIdx(myTeam[0]) else -1
        if (leadAction == "HIT_AND_RUN" && initialOverride == null && debuffMoveIdx < 0) {
            return finalizeTelemetry(0, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, 0, 0, 0, SIM_TURN_CAP, 0)
        }

        var fastDmgTotal = 0
        var chargedDmgTotal = 0
        var chargedThrowsTotal = 0
        var firstShieldStripTurn = SIM_TURN_CAP

        val scratch = scratchTl.get() ?: IntArray(24)

        for (turn in startTurnOverride until SIM_TURN_CAP) {
            val myCur = myTeam[myAct]
            val oppCur = oppTeam[oppAct]
            val myHpCur = when (myAct) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
            val oppHpCur = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }

            if (leadAction == "HIT_AND_RUN" && myAct == 0 && mySwappedOnce == 0 && didHitCharge == 0 && initialOverride == null) {
                if (myHp0 <= 0 || myHp0 * 100 < myTeam[0].maxHp * 30) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, 0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, 0)
                }
            }

            if (myHpCur <= 0) {
                val nextMy = when (myAct) {
                    0 -> if (myHp1 > 0) 1 else if (myHp2 > 0) 2 else -1
                    1 -> if (myHp2 > 0) 2 else if (myHp0 > 0) 0 else -1
                    else -> if (myHp0 > 0) 0 else if (myHp1 > 0) 1 else -1
                }
                if (nextMy < 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, null)
                }
                myAct = nextMy
                myAtkStg = 0; myDefStg = 0; myFastCd = 0
                continue
            }
            if (oppHpCur <= 0) {
                val nextOpp = when (oppAct) {
                    0 -> if (oppHp1 > 0) 1 else if (oppHp2 > 0) 2 else -1
                    1 -> if (oppHp2 > 0) 2 else if (oppHp0 > 0) 0 else -1
                    else -> if (oppHp0 > 0) 0 else if (oppHp1 > 0) 1 else -1
                }
                if (nextOpp < 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, null)
                }
                oppAct = nextOpp
                oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0
                continue
            }

            if (mySwapCd > 0) mySwapCd--
            if (oppSwapCd > 0) oppSwapCd--

            if (myAct == 0 && mySwappedOnce == 0 && mySwapCd == 0) {
                val pivotAlive = if (pivotSlotIdx == 1) myHp1 > 0 else myHp2 > 0
                if (pivotAlive && ((leadAction == "PIVOT" && turn >= 2) || (leadAction == "HIT_AND_RUN" && didHitCharge == 1))) {
                    myAct = pivotSlotIdx
                    myAtkStg = 0; myDefStg = 0; myFastCd = 0
                    mySwapCd = SWAP_LOCK_TURNS
                    mySwappedOnce = 1
                    oppPendingSwapTurn = if (oppSuboptimalBranch) turn + 8 else turn + 2
                    continue
                }
            }

            if (oppPendingSwapTurn >= 0 && turn >= oppPendingSwapTurn && oppSwapCd == 0) {
                oppPendingSwapTurn = -1
                val curOppScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur)
                val stayInCutoff = if (oppSuboptimalBranch) 475.0 else 520.0
                if (curOppScore < stayInCutoff) {
                    var bestBench = -1
                    var bestBenchScore = curOppScore
                    for (b in 0..2) {
                        if (b == oppAct) continue
                        val bHp = when (b) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                        if (bHp <= 0) continue
                        val sc = scoreHeadToHeadZeroGc(oppTeam[b], myCur, bHp, myHpCur)
                        if (sc > bestBenchScore) {
                            bestBenchScore = sc
                            bestBench = b
                        }
                    }
                    val reqDrop = max(priors.counterSwapGainThreshold.toDouble(), priors.counterSwapBrDropMedian * 0.55)
                    if (bestBench >= 0 && bestBenchScore - curOppScore >= reqDrop) {
                        oppAct = bestBench
                        oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0
                        oppSwapCd = SWAP_LOCK_TURNS
                        continue
                    }
                }
            }

            val myEnCur = when (myAct) { 0 -> myEn0; 1 -> myEn1; else -> myEn2 }
            val oppEnCur = when (oppAct) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }

            var myReadyMove = -1
            var myBestDmg = -1
            if (myFastCd == 0) {
                if (leadAction == "HIT_AND_RUN" && myAct == 0 && mySwappedOnce == 0 && didHitCharge == 0 && debuffMoveIdx >= 0) {
                    if (myEnCur >= myCur.cMoveCost[debuffMoveIdx]) {
                        myReadyMove = debuffMoveIdx
                        val eff = OverlayService.getTypeEffectivenessStatic(myCur.cMoveTypes[debuffMoveIdx], oppCur.types)
                        myBestDmg = chargedDamageScalar(myCur, oppCur, debuffMoveIdx, myAtkStg, oppDefStg, eff)
                    }
                } else {
                    val picked = selectMoveZeroGc(myCur, oppCur, myEnCur, myHpCur, myAtkStg, oppDefStg, oppHpCur, oppShields, priors, false)
                    myReadyMove = picked.first
                    myBestDmg = picked.second
                }
            }

            var oppReadyMove = -1
            var oppBestDmg = -1
            if (oppFastCd == 0) {
                val picked = selectMoveZeroGc(oppCur, myCur, oppEnCur, oppHpCur, oppAtkStg, myDefStg, myHpCur, myShields, priors, oppSuboptimalBranch)
                oppReadyMove = picked.first
                oppBestDmg = picked.second
            }

            if (myReadyMove >= 0 && oppReadyMove < 0 && branchDepth == 0 &&
                myCur.fastTurns != oppCur.fastTurns && oppCur.fastTurns > 1 && oppFastCd == 0 &&
                myHpCur * 4 > myCur.maxHp && oppHpCur > myBestDmg &&
                myEnCur + myCur.fastEnergyGain <= 100 &&
                !(leadAction == "HIT_AND_RUN" && myAct == 0 && mySwappedOnce == 0)
            ) {
                myReadyMove = -1
            } else if (!oppSuboptimalBranch && priors.oppOptimalTimingRate >= 0.55 && oppReadyMove >= 0 && myReadyMove < 0 &&
                branchDepth == 0 && oppCur.fastTurns != myCur.fastTurns && myCur.fastTurns > 1 &&
                myFastCd == 0 && oppHpCur * 4 > oppCur.maxHp && myHpCur > oppBestDmg &&
                oppEnCur + oppCur.fastEnergyGain <= 100
            ) {
                oppReadyMove = -1
            }

            if (catchAttemptResistorSlot in 1..2 && oppCatchUsed == 0 && oppAct == 0 && oppSwapCd == 0 && myReadyMove >= 0 && catchAttemptResistorSlot != oppAct) {
                val catchHp = if (catchAttemptResistorSlot == 1) oppHp1 else oppHp2
                if (catchHp > 0 && OverlayService.getTypeEffectivenessStatic(myCur.cMoveTypes[myReadyMove], oppTeam[catchAttemptResistorSlot].types) <= 0.65) {
                    oppCatchUsed = 1
                    oppAct = catchAttemptResistorSlot
                    oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0
                    oppSwapCd = SWAP_LOCK_TURNS
                    val catchEff = OverlayService.getTypeEffectivenessStatic(myCur.cMoveTypes[myReadyMove], oppTeam[oppAct].types)
                    myBestDmg = chargedDamageScalar(myCur, oppTeam[oppAct], myReadyMove, myAtkStg, 0, catchEff)
                }
            }

            val activeOppNow = oppTeam[oppAct]
            val activeOppHpNow = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
            val activeOppEnNow = when (oppAct) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }

            val bothFire = myReadyMove >= 0 && oppReadyMove >= 0
            val myCmpAtk = myCur.effAtk * STAGE_MULTS[(myAtkStg + 4).coerceIn(0, 8)]
            val oppCmpAtk = activeOppNow.effAtk * STAGE_MULTS[(oppAtkStg + 4).coerceIn(0, 8)]
            val isCmpTie = kotlin.math.abs(myCmpAtk - oppCmpAtk) <= 1e-4
            if (bothFire && isCmpTie && branchDepth == 0 && cmpOrderOverride == 0) {
                val cmpScratch = cmpScratchTl.get() ?: IntArray(24)
                cmpScratch[0] = myHp0; cmpScratch[1] = myHp1; cmpScratch[2] = myHp2
                cmpScratch[3] = oppHp0; cmpScratch[4] = oppHp1; cmpScratch[5] = oppHp2
                cmpScratch[6] = myEn0; cmpScratch[7] = myEn1; cmpScratch[8] = myEn2
                cmpScratch[9] = oppEn0; cmpScratch[10] = oppEn1; cmpScratch[11] = oppEn2
                cmpScratch[12] = myAct; cmpScratch[13] = oppAct
                cmpScratch[14] = myAtkStg; cmpScratch[15] = myDefStg
                cmpScratch[16] = oppAtkStg; cmpScratch[17] = oppDefStg
                cmpScratch[18] = myShields; cmpScratch[19] = oppShields
                cmpScratch[20] = mySwapCd; cmpScratch[21] = oppSwapCd
                cmpScratch[22] = mySwappedOnce; cmpScratch[23] = didHitCharge
                val meFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpScratch, 1, -1, oppSuboptimalBranch)
                val oppFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpScratch, -1, -1, oppSuboptimalBranch)
                val avgRating = (0.5 * meFirst.rating + 0.5 * oppFirst.rating).roundToInt()
                return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, avgRating)
            }
            val myWinsCmp = when {
                cmpOrderOverride > 0 -> true
                cmpOrderOverride < 0 -> false
                isCmpTie -> true
                else -> myCmpAtk > oppCmpAtk
            }

            fun executeMyCharged(): Int {
                val m = myReadyMove
                val cost = myCur.cMoveCost[m]
                when (myAct) {
                    0 -> myEn0 = max(0, myEn0 - cost)
                    1 -> myEn1 = max(0, myEn1 - cost)
                    else -> myEn2 = max(0, myEn2 - cost)
                }
                didHitCharge = 1
                chargedThrowsTotal++

                val dmg = myBestDmg
                val isMoveStab = myCur.cMoveTypeMult[m] > 1.05
                val willOppShield = shouldShieldLogisticZeroGc(dmg, activeOppHpNow, activeOppNow.maxHp, oppShields, cost, activeOppEnNow, priors, oppSuboptimalBranch, isMoveStab)
                if (willOppShield) {
                    oppShields--
                    if (turn < firstShieldStripTurn) firstShieldStripTurn = turn
                    chargedDmgTotal += 1
                    when (oppAct) {
                        0 -> oppHp0 = max(0, oppHp0 - 1)
                        1 -> oppHp1 = max(0, oppHp1 - 1)
                        else -> oppHp2 = max(0, oppHp2 - 1)
                    }
                } else {
                    chargedDmgTotal += min(dmg, activeOppHpNow)
                    when (oppAct) {
                        0 -> oppHp0 = max(0, oppHp0 - dmg)
                        1 -> oppHp1 = max(0, oppHp1 - dmg)
                        else -> oppHp2 = max(0, oppHp2 - dmg)
                    }
                }

                val bChance = myCur.cBuffChance[m]
                if (bChance > 0.0) {
                    if (bChance >= 0.99 || branchDepth >= 1) {
                        if (bChance >= 0.99) {
                            myAtkStg = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                            myDefStg = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                            oppAtkStg = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                            oppDefStg = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                        }
                    } else {
                        scratch[0] = myHp0; scratch[1] = myHp1; scratch[2] = myHp2
                        scratch[3] = oppHp0; scratch[4] = oppHp1; scratch[5] = oppHp2
                        scratch[6] = myEn0; scratch[7] = myEn1; scratch[8] = myEn2
                        scratch[9] = oppEn0; scratch[10] = oppEn1; scratch[11] = oppEn2
                        scratch[12] = myAct; scratch[13] = oppAct
                        scratch[14] = myAtkStg; scratch[15] = myDefStg
                        scratch[16] = oppAtkStg; scratch[17] = oppDefStg
                        scratch[18] = myShields; scratch[19] = oppShields
                        scratch[20] = mySwapCd; scratch[21] = oppSwapCd
                        scratch[22] = mySwappedOnce; scratch[23] = didHitCharge

                        val noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch)
                        scratch[14] = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                        scratch[15] = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                        scratch[16] = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                        scratch[17] = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch)
                        return (bChance * withProc.rating + (1.0 - bChance) * noProc.rating).roundToInt()
                    }
                }
                myFastCd = 1
                return -1
            }

            fun executeOppCharged() {
                val m = oppReadyMove
                val cost = activeOppNow.cMoveCost[m]
                when (oppAct) {
                    0 -> oppEn0 = max(0, oppEn0 - cost)
                    1 -> oppEn1 = max(0, oppEn1 - cost)
                    else -> oppEn2 = max(0, oppEn2 - cost)
                }
                val dmg = oppBestDmg
                val willMyShield = shouldShieldLogisticZeroGc(dmg, myHpCur, myCur.maxHp, myShields, cost, myEnCur, priors, false, true)
                if (willMyShield) {
                    myShields--
                    when (myAct) {
                        0 -> myHp0 = max(0, myHp0 - 1)
                        1 -> myHp1 = max(0, myHp1 - 1)
                        else -> myHp2 = max(0, myHp2 - 1)
                    }
                } else {
                    when (myAct) {
                        0 -> myHp0 = max(0, myHp0 - dmg)
                        1 -> myHp1 = max(0, myHp1 - dmg)
                        else -> myHp2 = max(0, myHp2 - dmg)
                    }
                }
                if (activeOppNow.cBuffChance[m] >= 0.99) {
                    oppAtkStg = (oppAtkStg + activeOppNow.cSelfAtk[m]).coerceIn(-4, 4)
                    oppDefStg = (oppDefStg + activeOppNow.cSelfDef[m]).coerceIn(-4, 4)
                    myAtkStg = (myAtkStg + activeOppNow.cOppAtk[m]).coerceIn(-4, 4)
                    myDefStg = (myDefStg + activeOppNow.cOppDef[m]).coerceIn(-4, 4)
                }
                oppFastCd = 1
            }

            if (bothFire) {
                if (myWinsCmp) {
                    val early = executeMyCharged()
                    if (early >= 0) {
                        return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, early)
                    }
                    val remOpp = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                    if (remOpp > 0) executeOppCharged()
                } else {
                    executeOppCharged()
                    val remMy = when (myAct) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
                    if (remMy > 0) {
                        val early = executeMyCharged()
                        if (early >= 0) {
                            return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, early)
                        }
                    }
                }
                continue
            } else if (myReadyMove >= 0) {
                val early = executeMyCharged()
                if (early >= 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, early)
                }
                continue
            } else if (oppReadyMove >= 0) {
                executeOppCharged()
                continue
            }

            if (myFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(myCur.fastType, activeOppNow.types)
                val fDmg = fastDamageScalar(myCur, activeOppNow, myAtkStg, oppDefStg, eff)
                fastDmgTotal += min(fDmg, activeOppHpNow)
                when (oppAct) {
                    0 -> oppHp0 = max(0, oppHp0 - fDmg)
                    1 -> oppHp1 = max(0, oppHp1 - fDmg)
                    else -> oppHp2 = max(0, oppHp2 - fDmg)
                }
                when (myAct) {
                    0 -> myEn0 = min(100, myEn0 + myCur.fastEnergyGain)
                    1 -> myEn1 = min(100, myEn1 + myCur.fastEnergyGain)
                    else -> myEn2 = min(100, myEn2 + myCur.fastEnergyGain)
                }
                myFastCd = myCur.fastTurns - 1
            } else {
                myFastCd--
            }

            if (oppFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(activeOppNow.fastType, myCur.types)
                val oDmg = fastDamageScalar(activeOppNow, myCur, oppAtkStg, myDefStg, eff)
                when (myAct) {
                    0 -> myHp0 = max(0, myHp0 - oDmg)
                    1 -> myHp1 = max(0, myHp1 - oDmg)
                    else -> myHp2 = max(0, myHp2 - oDmg)
                }
                when (oppAct) {
                    0 -> oppEn0 = min(100, oppEn0 + activeOppNow.fastEnergyGain)
                    1 -> oppEn1 = min(100, oppEn1 + activeOppNow.fastEnergyGain)
                    else -> oppEn2 = min(100, oppEn2 + activeOppNow.fastEnergyGain)
                }
                oppFastCd = activeOppNow.fastTurns - 1
            } else {
                oppFastCd--
            }
        }

        return finalizeTelemetry(SIM_TURN_CAP, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, null)
    }

    private fun finalizeTelemetry(
        turn: Int,
        myTeam: Array<PackedCombatant>,
        oppTeam: Array<PackedCombatant>,
        myHp0: Int, myHp1: Int, myHp2: Int,
        oppHp0: Int, oppHp1: Int, oppHp2: Int,
        fastDmg: Int,
        chargedDmg: Int,
        chargedThrows: Int,
        firstStripTurn: Int,
        overrideRating: Int?
    ): Sim3v3Telemetry {
        val myRemRatio = (max(0, myHp0).toDouble() / myTeam[0].maxHp +
            max(0, myHp1).toDouble() / myTeam[1].maxHp +
            max(0, myHp2).toDouble() / myTeam[2].maxHp) / 3.0
        val oppRemRatio = (max(0, oppHp0).toDouble() / oppTeam[0].maxHp +
            max(0, oppHp1).toDouble() / oppTeam[1].maxHp +
            max(0, oppHp2).toDouble() / oppTeam[2].maxHp) / 3.0
        val rating = (overrideRating ?: (500.0 + (myRemRatio - oppRemRatio) * 500.0).roundToInt()).coerceIn(0, 1000)
        val totalDmg = max(1, fastDmg + chargedDmg).toDouble()
        val psiBeat = (fastDmg.toDouble() / totalDmg).coerceIn(0.0, 1.0)
        val psiPace = (chargedThrows * 0.14 + max(0.0, 1.0 - firstStripTurn / 120.0) * 0.55).coerceIn(0.0, 1.0)
        val psiBulk = (myRemRatio * 1.15).coerceIn(0.0, 1.0)
        return Sim3v3Telemetry(rating, psiBeat, psiPace, psiBulk, turn)
    }

    fun evaluateTrioDeepFogOfWar(
        trio: Stage1ShortlistTrio,
        coreDist: EmpiricalCoreDistribution,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        runAdversarialPass2B: Boolean = true,
        staticCoreBrOverride: Int? = null
    ): CuratedStage2Result {
        val league = trio.league
        val myTeam: Array<PackedCombatant> = arrayOf(
            packCombatantForLeague(trio.slots[0].member, league),
            packCombatantForLeague(trio.slots[1].member, league),
            packCombatantForLeague(trio.slots[2].member, league)
        )
        val leadDebuffIdx = findSelfDebuffMoveIdx(myTeam[0])
        val leadHasNonDebuff = hasNonDebuffChargedMove(myTeam[0])
        val leadList = coreDist.metaTargets.take(8)
        val pivotTargets: List<Int> = if (trio.archetype == "ABB") listOf(1) else listOf(1, 2)
        val wSkilled = (priors.minimaxRationalityAlpha + 0.15 + (priors.activeUserElo - 2000) * 0.00016).coerceIn(0.70, 0.92)

        val packCache = LinkedHashMap<String, PackedCombatant>()
        fun getOppPacked(rawName: String): PackedCombatant {
            val k = rawName.lowercase()
            packCache[k]?.let { return it }
            val rec = OverlayService.resolveRecommendedMovesForSpecies(rawName, league)
            val m = OverlayService.resolveMegaScaledMemberStatic(
                TeamMember(
                    name = rec?.name ?: rawName,
                    cp = rec?.defaultCp ?: 1500,
                    fastMove = rec?.defaultFastMove ?: "Quick Attack",
                    chargedMove1 = rec?.chargedMove1 ?: "Body Slam",
                    chargedMove2 = rec?.chargedMove2 ?: "Surf"
                ),
                league,
                useRaidHundoMegaIv = false,
                isBestBuddy = false
            )
            val p = packCombatantForLeague(m, league)
            packCache[k] = p
            return p
        }

        var totalEv = 0.0
        var totalW = 0.0
        var beatAcc = 0.0
        var paceAcc = 0.0
        var bulkAcc = 0.0
        val leadPlaybook = ArrayList<LeadPlaybookEntry>(8)

        data class ActionEval(
            val meanEv: Double,
            val evSkilled: Double,
            val evMistake: Double,
            val psiBeat: Double,
            val psiPace: Double,
            val psiBulk: Double
        )

        for (m1 in leadList) {
            val pM1 = getOppPacked(m1.name)
            val condCores = coreDist.top25Cores.filter { it.oppA == m1.name || it.oppB == m1.name }.take(3)
            val fallbackCores = condCores.ifEmpty {
                listOf(
                    TempoSynthesisEngine.WeightedCoreTarget(m1.name, coreDist.metaTargets.getOrNull(1)?.name ?: m1.name, 0.6),
                    TempoSynthesisEngine.WeightedCoreTarget(m1.name, coreDist.metaTargets.getOrNull(2)?.name ?: m1.name, 0.4)
                )
            }

            fun buildOppTri(core: TempoSynthesisEngine.WeightedCoreTarget): Array<PackedCombatant> {
                val partner = if (core.oppA == m1.name) core.oppB else core.oppA
                val third = coreDist.metaTargets.firstOrNull { it.name != m1.name && it.name != partner }?.name ?: partner
                return arrayOf(pM1, getOppPacked(partner), getOppPacked(third))
            }

            fun evalAction(action: String, pIdx: Int): ActionEval {
                var actEv = 0.0
                var actW = 0.0
                var bSum = 0.0
                var pSum = 0.0
                var kSum = 0.0
                var disqualified = false
                for (core in fallbackCores) {
                    val oppTri = buildOppTri(core)
                    val res = rollout3v3ZeroGc(myTeam, oppTri, action, pIdx, priors, 0, 0, null, 0, -1, false)
                    if (action == "HIT_AND_RUN" && res.rating == 0) disqualified = true
                    val cw = max(0.05, core.weight)
                    actEv += res.rating * cw
                    bSum += res.psiBeat * cw
                    pSum += res.psiPace * cw
                    kSum += res.psiBulk * cw
                    actW += cw
                }
                val evSkilled = if (actW > 0.0) actEv / actW else 500.0
                val mRes = rollout3v3ZeroGc(myTeam, buildOppTri(fallbackCores[0]), action, pIdx, priors, 0, 0, null, 0, -1, true)
                if (action == "HIT_AND_RUN" && mRes.rating == 0) disqualified = true
                val evMistake = mRes.rating.toDouble()
                val blendedEv = if (disqualified) -1.0 else wSkilled * evSkilled + (1.0 - wSkilled) * evMistake
                return ActionEval(
                    meanEv = blendedEv,
                    evSkilled = evSkilled,
                    evMistake = evMistake,
                    psiBeat = if (actW > 0.0) bSum / actW else 0.5,
                    psiPace = if (actW > 0.0) pSum / actW else 0.5,
                    psiBulk = if (actW > 0.0) kSum / actW else 0.5
                )
            }

            val lead1v1 = trio.slots[0].ratingsByTarget[m1.name]?.r11
                ?: scoreHeadToHeadZeroGc(myTeam[0], pM1, myTeam[0].maxHp, pM1.maxHp).roundToInt()
            val stayLockBr = if (trio.archetype == "ABB") priors.abbLeadStayMinBr else min(545, priors.abcLeadStayMinBr)
            val minPivotBr = if (trio.archetype == "ABB") priors.abbBaitMinBr else priors.abcSoftLoseMinBr

            val stayRes = evalAction("STAY", 1)
            var bestPivotRes = ActionEval(-1.0, 500.0, 500.0, 0.5, 0.5, 0.5)
            var bestPivotIdx = 1
            if (lead1v1 < stayLockBr) {
                for (pIdx in pivotTargets) {
                    val pivot1v1 = trio.slots[pIdx].ratingsByTarget[m1.name]?.r11
                        ?: scoreHeadToHeadZeroGc(myTeam[pIdx], pM1, myTeam[pIdx].maxHp, pM1.maxHp).roundToInt()
                    val r = evalAction("PIVOT", pIdx)
                    if (pivot1v1 < minPivotBr && !(lead1v1 < 400 && r.meanEv - stayRes.meanEv > 50.0)) {
                        continue
                    }
                    if (r.meanEv > bestPivotRes.meanEv) {
                        bestPivotRes = r
                        bestPivotIdx = pIdx
                    }
                }
            }

            var bestAction = if (stayRes.meanEv >= bestPivotRes.meanEv) "STAY" else "PIVOT"
            var bestActionEv = max(stayRes.meanEv, bestPivotRes.meanEv)
            var chosenPivotIdx = if (bestAction == "STAY") 1 else bestPivotIdx
            var bestBeat = if (bestAction == "STAY") stayRes.psiBeat else bestPivotRes.psiBeat
            var bestPace = if (bestAction == "STAY") stayRes.psiPace else bestPivotRes.psiPace
            var bestBulk = if (bestAction == "STAY") stayRes.psiBulk else bestPivotRes.psiBulk

            val allowHrEval = leadDebuffIdx >= 0 && !(stayRes.meanEv >= 550.0 && leadHasNonDebuff)
            if (allowHrEval) {
                val stayOrPivotMax = max(stayRes.meanEv, bestPivotRes.meanEv)
                for (pIdx in pivotTargets) {
                    val hr = evalAction("HIT_AND_RUN", pIdx)
                    if (hr.meanEv >= stayOrPivotMax + 15.0 && hr.meanEv > bestActionEv) {
                        bestAction = "HIT_AND_RUN"
                        bestActionEv = hr.meanEv
                        chosenPivotIdx = pIdx
                        bestBeat = hr.psiBeat
                        bestPace = hr.psiPace
                        bestBulk = hr.psiBulk
                    }
                }
            }

            var catchWarnSuffix = ""
            val pCatch = priors.oppCatchAttemptRate.coerceIn(0.0, 0.45)
            if (runAdversarialPass2B && pCatch > 0.01 && bestAction != "PIVOT") {
                val primaryMoveIdx = if (bestAction == "HIT_AND_RUN" && leadDebuffIdx >= 0) leadDebuffIdx else 0
                var worstDrop = 0.0
                var worstResistorName = ""
                var catchEvSum = 0.0
                var catchW = 0.0
                for (core in fallbackCores) {
                    val oppTri = buildOppTri(core)
                    var rIdx = -1
                    for (candIdx in 1..2) {
                        if (OverlayService.getTypeEffectivenessStatic(myTeam[0].cMoveTypes[primaryMoveIdx], oppTri[candIdx].types) <= 0.65) {
                            rIdx = candIdx
                            break
                        }
                    }
                    val cw = max(0.05, core.weight)
                    if (rIdx > 0) {
                        val caught = rollout3v3ZeroGc(myTeam, oppTri, bestAction, chosenPivotIdx, priors, 0, 0, null, 0, rIdx, false)
                        catchEvSum += caught.rating * cw
                        val drop = bestActionEv - caught.rating
                        if (drop > worstDrop) {
                            worstDrop = drop
                            worstResistorName = oppTri[rIdx].name
                        }
                    } else {
                        catchEvSum += bestActionEv * cw
                    }
                    catchW += cw
                }
                if (catchW > 0.0 && worstDrop > 0.0) {
                    val meanCaught = catchEvSum / catchW
                    bestActionEv = (1.0 - pCatch) * bestActionEv + pCatch * meanCaught
                    if (worstDrop >= 45.0 && worstResistorName.isNotEmpty()) {
                        catchWarnSuffix = " · ⚠️ Catch risk → $worstResistorName"
                    }
                }
            }

            val wLead = max(0.01, if (m1.roleLeadWeight > 0.0) m1.roleLeadWeight else m1.weight)
            totalEv += bestActionEv * wLead
            beatAcc += bestBeat * wLead
            paceAcc += bestPace * wLead
            bulkAcc += bestBulk * wLead
            totalW += wLead

            if (leadPlaybook.size < 8) {
                val targetName = trio.slots[chosenPivotIdx].name
                val baseNote = when (bestAction) {
                    "STAY" -> when {
                        lead1v1 >= 585 -> "Dom farm"
                        lead1v1 >= 530 -> "1S pressure"
                        else -> "Soft play · hold switch"
                    }
                    "HIT_AND_RUN" -> "1st nuke + bail"
                    else -> when {
                        bestPivotRes.evMistake - bestPivotRes.evSkilled >= 45.0 -> "Bait-punish upside"
                        trio.archetype == "ABB" -> "Bait · draw counter"
                        else -> "Safe-swap reset"
                    }
                }
                leadPlaybook.add(
                    LeadPlaybookEntry(
                        oppLead = m1.name,
                        action = bestAction,
                        pivotTarget = if (bestAction == "STAY") null else targetName,
                        note = "$baseNote$catchWarnSuffix"
                    )
                )
            }
        }

        val evDeep = if (totalW > 0.0) totalEv / totalW else 500.0
        val sDeepCore = 600.0 + 1.25 * (evDeep - 500.0)
        val rawMatrixCoreBr = staticCoreBrOverride ?: (600.0 + (trio.stage1Score - 500.0) * 1.1).roundToInt()
        val sFinal = (0.65 * sDeepCore + 0.35 * rawMatrixCoreBr).roundToInt()
        val simWinPct = ((100.0 / (1.0 + kotlin.math.exp(-0.006 * (evDeep - 500.0)))) * 10.0).roundToInt() / 10.0

        return CuratedStage2Result(
            trio = trio,
            evDeep = evDeep,
            sFinal = sFinal,
            simWinPct = simWinPct,
            rawMatrixCoreBr = rawMatrixCoreBr,
            psiBeat = if (totalW > 0.0) beatAcc / totalW else 0.5,
            psiPace = if (totalW > 0.0) paceAcc / totalW else 0.5,
            psiBulk = if (totalW > 0.0) bulkAcc / totalW else 0.5,
            leadPlaybook = leadPlaybook
        )
    }

    fun selectCuratedSlotsAcrossArchetypes(
        shortlistsByArchAndSlot: Map<String, Map<TempoSlotKind, List<Stage1ShortlistTrio>>>,
        coreDist: EmpiricalCoreDistribution,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        featuredPokemon: List<String> = emptyList(),
        isMasterLeague: Boolean = false,
        computeStaticCoreBr: ((Stage1ShortlistTrio) -> Int)? = null
    ): Map<String, Map<TempoSlotKind, CuratedStage2Result?>> {
        val archOrder: List<String> = listOf("ABC", "ABB", "DUO")
        val featSet: Set<String> = featuredPokemon.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        val globalUsedUnorderedTrios = HashSet<String>()
        val globalSpeciesCounts = HashMap<Int, Int>()
        fun trioKeyFn(trio: Stage1ShortlistTrio): String = trio.slots.map { it.dex }.sorted().joinToString(",")
        fun isFeatSlot(s: TempoSynthesisEngine.Stage1CandidateNode): Boolean =
            featSet.contains(s.name.lowercase()) || featSet.contains(s.baseKey.lowercase())
        fun trioPairKeys(trio: Stage1ShortlistTrio): List<String> {
            val d = trio.slots.map { it.dex }
            fun pk(a: Int, b: Int): String = if (a <= b) "$a|$b" else "$b|$a"
            return listOf(pk(d[0], d[1]), pk(d[0], d[2]), pk(d[1], d[2]))
        }

        val results = LinkedHashMap<String, Map<TempoSlotKind, CuratedStage2Result?>>()

        for (arch in archOrder) {
            val shortlistsBySlot = shortlistsByArchAndSlot[arch].orEmpty()
            val evaluatedPool = ArrayList<CuratedStage2Result>()
            val seenKeys = HashSet<String>()
            val allCands = ArrayList<Stage1ShortlistTrio>()
            for (slot in TempoSlotKind.values()) {
                allCands.addAll(shortlistsBySlot[slot].orEmpty())
            }
            for (trio in allCands) {
                val k = trio.slots.map { "${it.dex}:${it.member.fastMove}:${it.member.chargedMove1}:${it.member.chargedMove2}" }.sorted().joinToString("|")
                if (!seenKeys.add(k)) continue
                val staticBr = computeStaticCoreBr?.invoke(trio)
                evaluatedPool.add(evaluateTrioDeepFogOfWar(trio, coreDist, priors, true, staticBr))
            }
            if (evaluatedPool.isEmpty()) {
                results[arch] = TempoSlotKind.values().associateWith { null }
                continue
            }

            val lockedInArch = ArrayList<CuratedStage2Result>(5)
            val usedArchTrios = HashSet<String>()
            val archPairCounts = HashMap<String, Int>()
            var archOffMetaCount = 0

            fun withinExposureCaps(c: CuratedStage2Result, slot: TempoSlotKind, strictCaps: Boolean): Boolean {
                if (!c.trio.slots.all { TempoSynthesisEngine.isVariantEligibleForSlot(it, slot) }) return false
                val tk = trioKeyFn(c.trio)
                if (usedArchTrios.contains(tk)) return false
                if (globalUsedUnorderedTrios.contains(tk)) return false
                val nonFeatOff = c.trio.slots.count { !isFeatSlot(it) && it.metaTier != TempoSynthesisEngine.SpeciesMetaTier.STAPLE }
                val nonFeatSpice = c.trio.slots.count { !isFeatSlot(it) && it.metaTier == TempoSynthesisEngine.SpeciesMetaTier.SPICE }
                val hasSpiceTech = c.trio.slots.any { it.isSpiceTechMoveset || (it.isAltMoveset && !TempoSynthesisEngine.isVariantEligibleForSlot(it, TempoSlotKind.BEST_OVERALL)) }
                if (slot == TempoSlotKind.SPICE) {
                    if (!hasSpiceTech && (nonFeatOff < 1 || nonFeatOff > 2)) return false
                } else {
                    if (nonFeatSpice > 0 || nonFeatOff > 1) return false
                    if (strictCaps && nonFeatOff > 0 && archOffMetaCount >= 1) return false
                }
                for (s in c.trio.slots) {
                    if (isFeatSlot(s)) continue
                    val cnt = globalSpeciesCounts[s.dex] ?: 0
                    if (s.metaTier == TempoSynthesisEngine.SpeciesMetaTier.STAPLE) {
                        if (cnt >= if (strictCaps) 4 else 5) return false
                    } else {
                        if (cnt >= if (strictCaps) 2 else 3) return false
                    }
                }
                return true
            }

            fun passesPairAndStyleOverlap(c: CuratedStage2Result, allowTwoWithStyle: Boolean): Boolean {
                val sl = c.trio.slots
                val pairs = listOf(
                    Triple(sl[0].dex, sl[1].dex, isFeatSlot(sl[0]) && isFeatSlot(sl[1])),
                    Triple(sl[0].dex, sl[2].dex, isFeatSlot(sl[0]) && isFeatSlot(sl[2])),
                    Triple(sl[1].dex, sl[2].dex, isFeatSlot(sl[1]) && isFeatSlot(sl[2]))
                )
                for ((d1, d2, bothFeat) in pairs) {
                    if (bothFeat) continue
                    val pk = if (d1 <= d2) "$d1|$d2" else "$d2|$d1"
                    if ((archPairCounts[pk] ?: 0) >= 2) return false
                }
                for (i in lockedInArch.indices) {
                    val prev = lockedInArch[i]
                    val shared = c.trio.slots.count { s -> prev.trio.slots.any { p -> p.dex == s.dex } }
                    if (i == 0) {
                        if (shared > 2) return false
                    } else {
                        val styleCap = if (featSet.size >= 2 || allowTwoWithStyle) 2 else 1
                        if (shared > styleCap) return false
                        if (shared == 2 && featSet.size < 2 && c.trio.slots[0].dex == prev.trio.slots[0].dex) return false
                    }
                }
                return true
            }

            fun passesTempoFloor(c: CuratedStage2Result, slot: TempoSlotKind, minFloor: Double): Boolean {
                if (minFloor <= 0.0 || slot == TempoSlotKind.SPICE || slot == TempoSlotKind.BEST_OVERALL) return true
                return when (slot) {
                    TempoSlotKind.BEATDOWN -> max(c.trio.zBeat, c.psiBeat) >= minFloor
                    TempoSlotKind.PACE -> max(c.trio.zPace, c.psiPace) >= minFloor
                    TempoSlotKind.BULK -> max(c.trio.zBulk, c.psiBulk) >= minFloor
                    else -> true
                }
            }

            fun overlapPenaltyFn(c: CuratedStage2Result): Double {
                var maxSh = 0
                var sameLeadOnTwo = false
                for (prev in lockedInArch) {
                    val sh = c.trio.slots.count { s -> prev.trio.slots.any { p -> p.dex == s.dex } }
                    if (sh > maxSh) maxSh = sh
                    if (sh == 2 && c.trio.slots[0].dex == prev.trio.slots[0].dex) sameLeadOnTwo = true
                }
                return (if (maxSh >= 2) 6.0 else 0.0) + (if (sameLeadOnTwo) 3.0 else 0.0)
            }

            fun commitWinner(chosen: CuratedStage2Result, isSpiceSlot: Boolean) {
                lockedInArch.add(chosen)
                usedArchTrios.add(trioKeyFn(chosen.trio))
                globalUsedUnorderedTrios.add(trioKeyFn(chosen.trio))
                for (pk in trioPairKeys(chosen.trio)) {
                    archPairCounts[pk] = (archPairCounts[pk] ?: 0) + 1
                }
                for (s in chosen.trio.slots) {
                    if (!isFeatSlot(s)) {
                        globalSpeciesCounts[s.dex] = (globalSpeciesCounts[s.dex] ?: 0) + 1
                        if (!isSpiceSlot && s.metaTier != TempoSynthesisEngine.SpeciesMetaTier.STAPLE) archOffMetaCount++
                    }
                }
            }

            val bestCands =
                evaluatedPool.filter { withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, true) }.maxByOrNull { it.sFinal }
                    ?: evaluatedPool.filter { withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, false) }.maxByOrNull { it.sFinal }
                    ?: evaluatedPool.filter { !globalUsedUnorderedTrios.contains(trioKeyFn(it.trio)) && !usedArchTrios.contains(trioKeyFn(it.trio)) }.maxByOrNull { it.sFinal }
                    ?: evaluatedPool.maxBy { it.sFinal }

            val compBeat = 0.5 * bestCands.trio.zBeat + 0.5 * bestCands.psiBeat
            val compPace = 0.5 * bestCands.trio.zPace + 0.5 * bestCands.psiPace
            val compBulk = 0.5 * bestCands.trio.zBulk + 0.5 * bestCands.psiBulk
            val maxTempo = maxOf(compBeat, compPace, compBulk)
            val natBadge = if (maxTempo >= 0.65) {
                when (maxTempo) {
                    compPace -> "⚡ Pace"
                    compBeat -> "⚔️ Beatdown"
                    else -> "🛡️ Bulk"
                }
            } else null
            val bestWinner = bestCands.copy(tempoBadge = natBadge)
            commitWinner(bestWinner, false)

            fun pickCuratedSlot(
                slot: TempoSlotKind,
                badge: String,
                floorEv: Int,
                scoreFn: (CuratedStage2Result) -> Double
            ): CuratedStage2Result? {
                fun rankScore(e: CuratedStage2Result): Double = scoreFn(e) - overlapPenaltyFn(e)
                fun search(strictCaps: Boolean, allowTwoWithStyle: Boolean, applyFloor: Boolean, tempoFloor: Double): CuratedStage2Result? {
                    return evaluatedPool
                        .filter {
                            (!applyFloor || it.sFinal >= floorEv) &&
                                withinExposureCaps(it, slot, strictCaps) &&
                                passesPairAndStyleOverlap(it, allowTwoWithStyle) &&
                                passesTempoFloor(it, slot, tempoFloor)
                        }
                        .maxByOrNull { rankScore(it) }
                }
                val picked = search(true, false, true, 0.55)
                    ?: search(true, true, true, 0.55)
                    ?: search(true, false, true, 0.45)
                    ?: search(true, true, true, 0.45)
                    ?: search(true, true, false, 0.45)
                    ?: search(false, true, false, 0.0)
                    ?: evaluatedPool.filter { !usedArchTrios.contains(trioKeyFn(it.trio)) && !globalUsedUnorderedTrios.contains(trioKeyFn(it.trio)) }.maxByOrNull { rankScore(it) }
                    ?: evaluatedPool.filter { !usedArchTrios.contains(trioKeyFn(it.trio)) }.maxByOrNull { rankScore(it) }
                    ?: return null
                val bounded = if (picked.sFinal > bestWinner.sFinal) picked.copy(sFinal = bestWinner.sFinal) else picked
                val tagged = bounded.copy(tempoBadge = badge)
                commitWinner(tagged, slot == TempoSlotKind.SPICE)
                return tagged
            }

            val floorStandard = max(585, bestWinner.sFinal - 28)
            val outMap = LinkedHashMap<TempoSlotKind, CuratedStage2Result?>()
            outMap[TempoSlotKind.BEST_OVERALL] = bestWinner
            outMap[TempoSlotKind.BEATDOWN] = pickCuratedSlot(TempoSlotKind.BEATDOWN, "⚔️ Beatdown", floorStandard) { it.sFinal + 20.0 * it.trio.zBeat + 15.0 * it.psiBeat }
            outMap[TempoSlotKind.PACE] = pickCuratedSlot(TempoSlotKind.PACE, "⚡ Pace", floorStandard) { it.sFinal + 20.0 * it.trio.zPace + 15.0 * it.psiPace }
            outMap[TempoSlotKind.BULK] = pickCuratedSlot(TempoSlotKind.BULK, "🛡️ Bulk", floorStandard) { it.sFinal + 20.0 * it.trio.zBulk + 15.0 * it.psiBulk }
            outMap[TempoSlotKind.SPICE] = pickCuratedSlot(
                TempoSlotKind.SPICE,
                "🌶️ Spice Core-Breaker",
                max(570, bestWinner.sFinal - 40)
            ) {
                val offC = it.trio.slots.count { s -> !isFeatSlot(s) && s.metaTier != TempoSynthesisEngine.SpeciesMetaTier.STAPLE }
                val techBonus = if (it.trio.slots.any { s -> s.isSpiceTechMoveset }) 18.0 else 0.0
                val scbMean = (it.trio.slots[0].sCb + it.trio.slots[1].sCb + it.trio.slots[2].sCb) / 3.0
                it.sFinal + (if (offC == 2) 22.0 else 0.0) + techBonus + 0.08 * (scbMean - 500.0)
            }
            results[arch] = outMap
        }
        return results
    }

    fun selectFourTempoSlotsForArchetype(
        shortlistsBySlot: Map<TempoSlotKind, List<Stage1ShortlistTrio>>,
        coreDist: EmpiricalCoreDistribution,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
    ): Map<TempoSlotKind, CuratedStage2Result?> {
        val arch = shortlistsBySlot[TempoSlotKind.BEST_OVERALL]?.firstOrNull()?.archetype
            ?: shortlistsBySlot[TempoSlotKind.BEATDOWN]?.firstOrNull()?.archetype
            ?: "ABC"
        val emptyMap = TempoSlotKind.values().associateWith { emptyList<Stage1ShortlistTrio>() }
        val combined = mapOf(
            "ABC" to if (arch == "ABC") shortlistsBySlot else emptyMap,
            "ABB" to if (arch == "ABB") shortlistsBySlot else emptyMap,
            "DUO" to if (arch == "DUO") shortlistsBySlot else emptyMap
        )
        return selectCuratedSlotsAcrossArchetypes(combined, coreDist, priors)[arch].orEmpty()
    }

    fun analyzeMasterLeagueBestBuddy(
        teamMembers: List<TeamMember>,
        league: String,
        coreDist: EmpiricalCoreDistribution,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
    ): MasterLeagueBestBuddyReport {
        val members = ArrayList<TeamMember>(3)
        for (i in 0..2) {
            members.add(teamMembers.getOrElse(i) { teamMembers.first() })
        }

        fun evalPass(bbIdx: Int): Pair<Double, Array<PackedCombatant>> {
            val modified = members.mapIndexed { idx, m ->
                OverlayService.resolveMegaScaledMemberStatic(m.copy(isBestBuddy = idx == bbIdx), league, false, idx == bbIdx)
            }
            val packed = arrayOf(
                packCombatantForLeague(modified[0], league),
                packCombatantForLeague(modified[1], league),
                packCombatantForLeague(modified[2], league)
            )
            var evSum = 0.0
            var wSum = 0.0
            for (tgt in coreDist.metaTargets.take(8)) {
                val rec = OverlayService.resolveRecommendedMovesForSpecies(tgt.name, league)
                val pOpp = packCombatantForLeague(
                    OverlayService.resolveMegaScaledMemberStatic(
                        TeamMember(
                            name = rec?.name ?: tgt.name,
                            cp = rec?.defaultCp ?: 4000,
                            fastMove = rec?.defaultFastMove ?: "Dragon Breath",
                            chargedMove1 = rec?.chargedMove1 ?: "Outrage",
                            chargedMove2 = rec?.chargedMove2 ?: "Crunch",
                            ivs = "15/15/15"
                        ),
                        league,
                        useRaidHundoMegaIv = false,
                        isBestBuddy = false
                    ),
                    league
                )
                val sim = rollout3v3ZeroGc(packed, arrayOf(pOpp, pOpp, pOpp), "STAY", 1, priors)
                val w = max(0.01, tgt.weight)
                evSum += sim.rating * w
                wSum += w
            }
            return (if (wSum > 0.0) evSum / wSum else 500.0) to packed
        }

        val (baseEv, basePacked) = evalPass(-1)
        val oppBaseline = coreDist.metaTargets.take(12).map { tgt ->
            val rec = OverlayService.resolveRecommendedMovesForSpecies(tgt.name, league)
            packCombatantForLeague(
                TeamMember(
                    name = rec?.name ?: tgt.name,
                    cp = rec?.defaultCp ?: 4000,
                    fastMove = rec?.defaultFastMove ?: "Dragon Breath",
                    chargedMove1 = rec?.chargedMove1 ?: "Outrage",
                    chargedMove2 = rec?.chargedMove2 ?: "Crunch",
                    ivs = "15/15/15"
                ),
                league
            )
        }

        val reports = ArrayList<BestBuddySlotReport>(3)
        var bestSlot = 0
        var bestDelta = Double.NEGATIVE_INFINITY

        for (sIdx in 0..2) {
            val (bbEv, bbPacked) = evalPass(sIdx)
            val baseSpec = basePacked[sIdx]
            val bbSpec = bbPacked[sIdx]
            val mBase = OverlayService.resolveMegaScaledMemberStatic(members[sIdx].copy(isBestBuddy = false), league, false, false)
            val mBb = OverlayService.resolveMegaScaledMemberStatic(members[sIdx].copy(isBestBuddy = true), league, false, true)

            var hasMirrorCmp = false
            var hasFastBp = false
            var hasBulkPt = false
            for (opp in oppBaseline) {
                if (opp.name.equals(bbSpec.name, ignoreCase = true) && bbSpec.effAtk > opp.effAtk && baseSpec.effAtk <= opp.effAtk) {
                    hasMirrorCmp = true
                }
                val fmEff = OverlayService.getTypeEffectivenessStatic(bbSpec.fastType, opp.types)
                val oFmEff = OverlayService.getTypeEffectivenessStatic(opp.fastType, bbSpec.types)
                if (fastDamageScalar(bbSpec, opp, 0, 0, fmEff) > fastDamageScalar(baseSpec, opp, 0, 0, fmEff)) {
                    hasFastBp = true
                }
                if (fastDamageScalar(opp, bbSpec, 0, 0, oFmEff) < fastDamageScalar(opp, baseSpec, 0, 0, oFmEff)) {
                    hasBulkPt = true
                }
            }

            val tags = ArrayList<String>(3)
            if (hasMirrorCmp) tags.add("⚡ Mirror CMP")
            if (hasFastBp) tags.add("⚔️ +1 Fast Dmg")
            if (hasBulkPt) tags.add("🛡️ -1 Fast Taken")
            if (tags.isEmpty()) tags.add("💧 Minor HP Only")

            val delta = ((bbEv - baseEv) * 100.0).roundToInt() / 100.0
            if (delta > bestDelta) {
                bestDelta = delta
                bestSlot = sIdx
            }
            reports.add(
                BestBuddySlotReport(
                    slotIndex = sIdx,
                    speciesName = members[sIdx].name,
                    baseCp = mBase.cp,
                    bbCp = mBb.cp,
                    baseEv = (baseEv * 10.0).roundToInt() / 10.0,
                    bbEv = (bbEv * 10.0).roundToInt() / 10.0,
                    deltaEv = delta,
                    flipTags = tags
                )
            )
        }

        return MasterLeagueBestBuddyReport(
            league = league,
            baselineEv = (baseEv * 10.0).roundToInt() / 10.0,
            recommendedSlotIndex = bestSlot,
            recommendedDeltaEv = (bestDelta * 100.0).roundToInt() / 100.0,
            slots = reports
        )
    }
}
