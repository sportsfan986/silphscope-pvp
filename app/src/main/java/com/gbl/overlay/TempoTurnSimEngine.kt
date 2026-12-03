package com.gbl.overlay

import com.gbl.overlay.OverlayService.Companion.LIVE_RANKINGS_MAP
import com.gbl.overlay.OverlayService.TeamMember
import com.gbl.overlay.TempoSynthesisEngine.EmpiricalCoreDistribution
import com.gbl.overlay.TempoSynthesisEngine.Stage1ShortlistTrio
import com.gbl.overlay.TempoSynthesisEngine.TempoSlotKind
import kotlin.math.exp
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
        val duoLeadStayMinBr: Int = 540,
        val duoSoftLoseMinBr: Int = 480,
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
        val isShadow: Boolean,
        val cMoveNames: Array<String> = arrayOf("", "", ""),
        val cmpAtk: Double = effAtk,
        val fastMoveName: String = "",
        val isMorpeko: Boolean = false,
        val auraWheelMoveIdx: Int = -1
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

    data class TeamBulkSynergyProfile(
        val shadowCount: Int,
        val bulkAnchorCount: Int,
        val glassSlotCount: Int,
        val avgBulkRatio: Double,
        val shieldPressureLabel: String,
        val synergyHeadline: String
    )

    data class ShadowMatchupFlip(
        val opponent: String,
        val baseRating: Int,
        val altRating: Int,
        val delta: Int,
        val roleIndex: Int,
        val kind: String
    )

    data class ShadowSlotDiagnostic(
        val slotIndex: Int,
        val baseName: String,
        val altName: String,
        val currentlyShadow: Boolean,
        val canToggle: Boolean,
        val ineligibleReason: String?,
        val moveAdjustedNote: String?,
        val usedBuiltSpecimen: Boolean,
        val builtPokemonId: String?,
        val soloDeltaEv: Double,
        val fastBreakpoints: List<String>,
        val fastBulkpoints: List<String>
    )

    data class ShadowComboEvaluation(
        val mask: Int,
        val label: String,
        val members: List<TeamMember>,
        val simEv: Double,
        val deltaEv: Double,
        val simWinPct: Double,
        val deltaWinPct: Double,
        val coreBr: Int,
        val deltaCoreBr: Int,
        val bulkProfile: TeamBulkSynergyProfile,
        val moveAdjustedNotes: List<String>,
        val ownedBuiltSlots: List<Int>
    )

    data class TeamShadowWhatIfReport(
        val league: String,
        val baselineMask: Int,
        val recommendedMask: Int,
        val baselineEv: Double,
        val recommendedEv: Double,
        val recommendedDeltaEv: Double,
        val baselineCoreBr: Int,
        val recommendedCoreBr: Int,
        val baselineWinPct: Double,
        val recommendedWinPct: Double,
        val currentCombo: ShadowComboEvaluation,
        val recommendedCombo: ShadowComboEvaluation,
        val combos: List<ShadowComboEvaluation>,
        val slotDiagnostics: List<ShadowSlotDiagnostic>,
        val keyGains: List<ShadowMatchupFlip>,
        val keyDrops: List<ShadowMatchupFlip>
    )

    data class Lead1v1And2v2SimResult(
        val r1v1: Int,
        val r2v2: Int,
        val sLead: Double,
        val leadProb: Double
    )

    data class BmfV2Sim3v3Result(
        val leadProb: Double,
        val sLead: Double,
        val ev3v3: Double,
        val bmfV2: Double
    )

    private val STAGE_MULTS: DoubleArray = doubleArrayOf(
        0.5, 4.0 / 7.0, 4.0 / 6.0, 4.0 / 5.0, 1.0, 1.25, 1.5, 1.75, 2.0
    )

    // GUARDRAIL #4: Thread-local reusable flat primitive buffer for depth-1 fractional buff splits (zero GC in 0..480 loop)
    private val scratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(26)
    }
    private val cmpScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(26)
    }
    private val leadScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(14)
    }
    private val leadCmpScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(14)
    }
    private val midScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(26)
    }
    private val midCmpScratchTl: ThreadLocal<IntArray> = object : ThreadLocal<IntArray>() {
        override fun initialValue(): IntArray = IntArray(26)
    }

    data class SimMilestone(
        val turnOffset: Int,
        val estSec: Double,
        val kind: String,
        val actor: String,
        val subject: String,
        val target: String,
        val moveName: String,
        val subjectHpPct: Int,
        val targetHpPct: Int,
        val uShieldsLeft: Int,
        val oShieldsLeft: Int,
        val energyStat: Int,
        val lockSec: Int
    )

    data class MidBattleRolloutSample(
        val stepTurn: Int,
        val prob: Double
    )

    data class MidBattleFullRolloutResult(
        val terminalWinProb: Double,
        val turnCount: Int,
        val estFinishSec: Double,
        val winnerSide: String,
        val finalUHpPct: List<Int>,
        val finalOHpPct: List<Int>,
        val finalUShields: Int,
        val finalOShields: Int,
        val samples: List<MidBattleRolloutSample>,
        val milestones: List<SimMilestone>
    )

    private val cacheLock = Any()
    private val PACKED_COMBATANT_CACHE: LinkedHashMap<String, PackedCombatant> = LinkedHashMap(256, 0.75f, true)
    private val LEAD_PROB_SIM_CACHE: LinkedHashMap<String, Lead1v1And2v2SimResult> = LinkedHashMap(256, 0.75f, true)
    private val BMF_V2_SIM_CACHE: LinkedHashMap<String, BmfV2Sim3v3Result> = LinkedHashMap(256, 0.75f, true)

    fun clearTransientSimCaches() {
        synchronized(cacheLock) {
            PACKED_COMBATANT_CACHE.clear()
            LEAD_PROB_SIM_CACHE.clear()
            BMF_V2_SIM_CACHE.clear()
        }
    }

    fun packCombatantCachedForLeague(
        member: TeamMember,
        league: String,
        plusMoveLevelOverride: Int? = null
    ): PackedCombatant {
        val plusLvl = plusMoveLevelOverride ?: member.plusMoveLevel ?: 4
        val key = "$league|${member.name}|${member.cp}|${member.ivs.orEmpty()}|${member.fastMove}|${member.chargedMove1}|${member.chargedMove2}|$plusLvl|${member.isBestBuddy == true}"
        synchronized(cacheLock) {
            PACKED_COMBATANT_CACHE[key]?.let { return it }
        }
        val packed = packCombatantForLeague(member, league, plusMoveLevelOverride)
        synchronized(cacheLock) {
            if (PACKED_COMBATANT_CACHE.size >= 2048) {
                val it = PACKED_COMBATANT_CACHE.entries.iterator()
                if (it.hasNext()) { it.next(); it.remove() }
            }
            PACKED_COMBATANT_CACHE[key] = packed
        }
        return packed
    }

    fun packCombatantForLeague(
        member: TeamMember,
        league: String,
        plusMoveLevelOverride: Int? = null
    ): PackedCombatant {
        val isShadow = member.name.startsWith("Shadow ", ignoreCase = true)
        val scaled = OverlayService.resolveRecommendedMovesForSpecies(
            member.name,
            league,
            member.cp.takeIf { it > 0 },
            member.ivs,
            member.isBestBuddy == true
        ) ?: OverlayService.computeEffectiveCombatStats(
            OverlayService.getAllPokemonMeta().first(),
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

        val isMorpeko = OverlayService.isMorpekoSpeciesStatic(member.name) ||
            OverlayService.isMorpekoSpeciesStatic(scaled.baseSpecies)
        val awIdx = if (isMorpeko) {
            (0..2).firstOrNull { idx ->
                cPower[idx] > 0.0 && OverlayService.isAuraWheelMoveStatic(cNames[idx])
            } ?: -1
        } else -1
        if (isMorpeko && awIdx in 0..2) {
            cStab[awIdx] = 1.2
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
            isShadow = isShadow,
            cMoveNames = cNames,
            cmpAtk = max(10.0, scaled.atk),
            fastMoveName = fmName,
            isMorpeko = isMorpeko,
            auraWheelMoveIdx = awIdx
        )
    }

    private fun effectiveChargedMoveType(atk: PackedCombatant, moveIdx: Int, isHangry: Int): String {
        if (atk.isMorpeko && moveIdx == atk.auraWheelMoveIdx && isHangry != 0) {
            return "dark"
        }
        return atk.cMoveTypes[moveIdx]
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
        var bestCost = 999
        var bestName = ""
        for (m in 0..2) {
            if (mon.cMovePower[m] > 0.0 && (mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1) && mon.cBuffChance[m] >= 0.5) {
                val pwr = mon.cMovePower[m] * mon.cMoveTypeMult[m]
                val cost = mon.cMoveCost[m]
                val mName = mon.cMoveNames[m].lowercase()
                if (pwr > bestPwr || (pwr == bestPwr && (cost < bestCost || (cost == bestCost && mName < bestName)))) {
                    bestPwr = pwr
                    bestCost = cost
                    bestName = mName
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

    private fun hasNonDebuffSuperEffectiveChargedMove(mon: PackedCombatant, foe: PackedCombatant): Boolean {
        for (m in 0..2) {
            if (mon.cMovePower[m] > 0.0 &&
                !(mon.cSelfAtk[m] <= -1 || mon.cSelfDef[m] <= -1) &&
                OverlayService.getTypeEffectivenessStatic(mon.cMoveTypes[m], foe.types) >= 1.55
            ) {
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

    internal fun selectMoveZeroGc(
        atk: PackedCombatant,
        def: PackedCombatant,
        atkEn: Int,
        atkHpCur: Int,
        atkStg: Int,
        defStg: Int,
        defHpCur: Int,
        defShields: Int,
        priors: CoachOpponentPriors,
        greedyFirstMove: Boolean = false,
        atkHangry: Int = 0
    ): Pair<Int, Int> {
        var bestIdx = -1
        var bestDmg = -1
        var bestCost = 999
        var bestBuff = -999.0
        var bestStab = 0.0
        var bestName = ""
        var cheapestIdx = -1
        var cheapestCost = 999
        var cheapestDmg = 0
        var cheapestBuff = -999.0
        var cheapestStab = 0.0
        var cheapestName = ""
        var nukeIdx = -1
        var nukeCost = 999
        var nukeDmg = -1
        var nukeBuff = -999.0
        var nukeStab = 0.0
        var nukeName = ""

        for (m in 0..2) {
            if (atk.cMovePower[m] <= 0.0) continue
            val cost = atk.cMoveCost[m]
            val mType = effectiveChargedMoveType(atk, m, atkHangry)
            val d = chargedDamageScalar(atk, def, m, atkStg, defStg, OverlayService.getTypeEffectivenessStatic(mType, def.types))
            val netBuff = (atk.cSelfAtk[m] + atk.cSelfDef[m] - atk.cOppAtk[m] - atk.cOppDef[m]).toDouble() * atk.cBuffChance[m]
            val stab = atk.cMoveTypeMult[m]
            val mName = atk.cMoveNames[m].lowercase()

            if (d > nukeDmg ||
                (d == nukeDmg &&
                    (cost < nukeCost ||
                        (cost == nukeCost &&
                            (netBuff > nukeBuff ||
                                (netBuff == nukeBuff &&
                                    (stab > nukeStab || (stab == nukeStab && mName < nukeName)))))))
            ) {
                nukeDmg = d
                nukeCost = cost
                nukeBuff = netBuff
                nukeStab = stab
                nukeName = mName
                nukeIdx = m
            }
            if (cost < cheapestCost ||
                (cost == cheapestCost &&
                    (d > cheapestDmg ||
                        (d == cheapestDmg &&
                            (netBuff > cheapestBuff ||
                                (netBuff == cheapestBuff &&
                                    (stab > cheapestStab || (stab == cheapestStab && mName < cheapestName)))))))
            ) {
                cheapestCost = cost
                cheapestIdx = m
                cheapestDmg = d
                cheapestBuff = netBuff
                cheapestStab = stab
                cheapestName = mName
            }
            if (atkEn >= cost &&
                (d > bestDmg ||
                    (d == bestDmg &&
                        (cost < bestCost ||
                            (cost == bestCost &&
                                (netBuff > bestBuff ||
                                    (netBuff == bestBuff &&
                                        (stab > bestStab || (stab == bestStab && mName < bestName))))))))
            ) {
                bestDmg = d
                bestCost = cost
                bestBuff = netBuff
                bestStab = stab
                bestName = mName
                bestIdx = m
            }
        }

        if (greedyFirstMove) return bestIdx to bestDmg

        // Morpeko Hunger Switch Policy: evaluate 2-throw type-flip setup (alt -> flipped AW) vs AW -> AW (+1 Atk buff)
        if (atk.isMorpeko && atk.auraWheelMoveIdx >= 0) {
            if (defShields <= 0 && bestIdx >= 0 && bestDmg >= defHpCur) {
                if (cheapestIdx >= 0 && atkEn >= cheapestCost && cheapestDmg >= defHpCur) {
                    return cheapestIdx to cheapestDmg
                }
                return bestIdx to bestDmg
            }
            val awIdx = atk.auraWheelMoveIdx
            val awCost = atk.cMoveCost[awIdx]
            val curAwType = if (atkHangry != 0) "dark" else "electric"
            val flipAwType = if (atkHangry != 0) "electric" else "dark"
            val curAwEff = OverlayService.getTypeEffectivenessStatic(curAwType, def.types)
            val flipAwEff = OverlayService.getTypeEffectivenessStatic(flipAwType, def.types)
            val awDmgNow = chargedDamageScalar(atk, def, awIdx, atkStg, defStg, curAwEff)

            if (flipAwEff > curAwEff + 0.05) {
                val awAtkAfterAw = (atkStg + atk.cSelfAtk[awIdx]).coerceIn(-4, 4)
                val awDmgAfterAw = chargedDamageScalar(atk, def, awIdx, awAtkAfterAw, defStg, flipAwEff)
                val awBuffFastBonus = if (atkStg < 4) max(4.0, def.maxHp * 0.06) else 0.0
                val awLineDmg = (if (defShields > 0) 1 else awDmgNow) + awDmgAfterAw
                val awLineVal = (awLineDmg.toDouble() + awBuffFastBonus) / (awCost * 2).toDouble()
                val awLineKOs = (defShields <= 0 && awDmgNow + awDmgAfterAw >= defHpCur)

                var bestFlipAltIdx = -1
                var bestFlipAltDmg = -1
                var bestFlipAltCost = 999
                var bestFlipAltVal = -1.0
                for (altIdx in 0..2) {
                    if (altIdx == awIdx || atk.cMovePower[altIdx] <= 0.0) continue
                    val altCost = atk.cMoveCost[altIdx]
                    val altDmg = chargedDamageScalar(
                        atk, def, altIdx, atkStg, defStg,
                        OverlayService.getTypeEffectivenessStatic(atk.cMoveTypes[altIdx], def.types)
                    )
                    val altAtkAfter = if (atk.cBuffChance[altIdx] >= 0.99) (atkStg + atk.cSelfAtk[altIdx]).coerceIn(-4, 4) else atkStg
                    val altDefAfter = if (atk.cBuffChance[altIdx] >= 0.99) (defStg + atk.cOppDef[altIdx]).coerceIn(-4, 4) else defStg
                    val awDmgAfterAlt = chargedDamageScalar(atk, def, awIdx, altAtkAfter, altDefAfter, flipAwEff)
                    val altDebuffFastBonus = if (atk.cBuffChance[altIdx] >= 0.99 && atk.cOppDef[altIdx] < 0 && defStg > -4) {
                        max(3.0, def.maxHp * 0.045)
                    } else 0.0
                    val altLineDmg = (if (defShields > 0) 1 else altDmg) + awDmgAfterAlt
                    val altLineVal = (altLineDmg.toDouble() + altDebuffFastBonus) / (altCost + awCost).toDouble()
                    val altLineKOs = (defShields <= 0 && altDmg + awDmgAfterAlt >= defHpCur)
                    val altBeatsAw = (altLineKOs && !awLineKOs) ||
                        (altLineKOs && awLineKOs && altCost < awCost) ||
                        (altLineVal > awLineVal * 1.02)
                    if (altBeatsAw && (altLineVal > bestFlipAltVal || (altLineVal == bestFlipAltVal && altCost < bestFlipAltCost))) {
                        bestFlipAltIdx = altIdx
                        bestFlipAltDmg = altDmg
                        bestFlipAltCost = altCost
                        bestFlipAltVal = altLineVal
                    }
                }
                if (bestFlipAltIdx >= 0) {
                    if (atkEn >= bestFlipAltCost) return bestFlipAltIdx to bestFlipAltDmg
                    if (atkHpCur * 100 <= atk.maxHp * 22 && bestIdx >= 0) return bestIdx to bestDmg
                    return -1 to -1
                }
                if (atkEn >= awCost) return awIdx to awDmgNow
                if (atkHpCur * 100 > atk.maxHp * 25) return -1 to -1
                return bestIdx to bestDmg
            } else {
                if (atkEn >= awCost) return awIdx to awDmgNow
                if (atkHpCur * 100 > atk.maxHp * 30) return -1 to -1
                return bestIdx to bestDmg
            }
        }

        var chosenIdx = bestIdx
        var chosenDmg = bestDmg
        val nukeWorthExtraEnergy =
            cheapestIdx >= 0 &&
            nukeIdx >= 0 &&
            cheapestIdx != nukeIdx &&
            cheapestCost < nukeCost &&
            nukeDmg * cheapestCost * 100 >= cheapestDmg * nukeCost * 108

        if (defShields <= 0) {
            if (bestIdx >= 0 && bestDmg >= defHpCur) {
                if (cheapestIdx >= 0 && atkEn >= cheapestCost && cheapestDmg >= defHpCur) {
                    chosenIdx = cheapestIdx
                    chosenDmg = cheapestDmg
                }
            } else if (cheapestIdx >= 0 && nukeIdx >= 0 && cheapestIdx != nukeIdx && cheapestCost < nukeCost && !nukeWorthExtraEnergy) {
                if (atkEn >= cheapestCost) {
                    chosenIdx = cheapestIdx
                    chosenDmg = cheapestDmg
                } else {
                    chosenIdx = -1
                    chosenDmg = -1
                }
            } else if (nukeIdx >= 0 &&
                atkEn < nukeCost &&
                nukeCost <= 80 &&
                atkHpCur * 100 > atk.maxHp * 35 &&
                (bestIdx < 0 || (nukeDmg > bestDmg && nukeDmg * bestCost * 100 >= bestDmg * nukeCost * 112))
            ) {
                chosenIdx = -1
                chosenDmg = -1
            }
        } else if (cheapestIdx >= 0 && nukeIdx >= 0 && cheapestIdx != nukeIdx && cheapestCost < nukeCost && !nukeWorthExtraEnergy) {
            if (atkEn >= cheapestCost) {
                chosenIdx = cheapestIdx
                chosenDmg = cheapestDmg
            } else {
                chosenIdx = -1
                chosenDmg = -1
            }
        } else if (priors.baitRateWithShields >= 0.55 &&
            cheapestIdx >= 0 &&
            nukeIdx >= 0 &&
            cheapestIdx != nukeIdx &&
            cheapestCost < nukeCost &&
            nukeCost - cheapestCost <= 35
        ) {
            if (atkEn < nukeCost) {
                if (atkEn >= cheapestCost && (cheapestDmg >= defHpCur || atkHpCur * 4 <= atk.maxHp)) {
                    chosenIdx = bestIdx
                    chosenDmg = bestDmg
                } else {
                    chosenIdx = -1
                    chosenDmg = -1
                }
            } else {
                val baitCredible = cheapestDmg * 4 >= defHpCur
                val nukeHasHeavySelfDebuff = atk.cBuffChance[nukeIdx] >= 0.5 &&
                    (atk.cSelfAtk[nukeIdx] <= -2 || atk.cSelfDef[nukeIdx] <= -2)
                val shouldBaitNow = baitCredible && atkEn < nukeCost + 16 && (defShields >= 2 || nukeHasHeavySelfDebuff)
                if (shouldBaitNow) {
                    chosenIdx = cheapestIdx
                    chosenDmg = cheapestDmg
                }
            }
        }

        if (chosenIdx >= 0 && atk.cBuffChance[chosenIdx] >= 0.5 && atk.cSelfDef[chosenIdx] <= -2) {
            val chosenCost = atk.cMoveCost[chosenIdx]
            val doubleCap = min(95, chosenCost * 2)
            if (defShields > 0 && atkEn < doubleCap && atkHpCur * 100 > atk.maxHp * 40 && chosenDmg < defHpCur * 2) {
                return -1 to -1
            }
        }
        return chosenIdx to chosenDmg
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
        oppSuboptimalBranch: Boolean = false,
        allowOppLeadBailout: Boolean = false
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
        var myHangry = if (initialOverride != null && initialOverride.size > 24) initialOverride[24] else 0
        var oppHangry = if (initialOverride != null && initialOverride.size > 25) initialOverride[25] else 0
        var oppPendingSwapTurn = -1
        var oppSwappedOnce = if (initialOverride != null && oppSwapCd > 0) 1 else 0
        var myPendingSwapTurn = -1
        var oppCatchUsed = 0

        val debuffMoveIdx = if (leadAction == "HIT_AND_RUN") findSelfDebuffMoveIdx(myTeam[0]) else -1
        if (leadAction == "HIT_AND_RUN" && initialOverride == null && debuffMoveIdx < 0) {
            return finalizeTelemetry(0, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, 0, 0, 0, SIM_TURN_CAP, 0)
        }

        var fastDmgTotal = 0
        var chargedDmgTotal = 0
        var chargedThrowsTotal = 0
        var firstShieldStripTurn = SIM_TURN_CAP

        val scratch = scratchTl.get() ?: IntArray(26)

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
                val candA = when (myAct) { 0 -> 1; 1 -> 2; else -> 0 }
                val candB = when (myAct) { 0 -> 2; 1 -> 0; else -> 1 }
                val hpA = when (candA) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
                val hpB = when (candB) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
                val nextMy = when {
                    hpA > 0 && hpB > 0 -> {
                        val scA = scoreHeadToHeadZeroGc(myTeam[candA], oppCur, hpA, oppHpCur)
                        val scB = scoreHeadToHeadZeroGc(myTeam[candB], oppCur, hpB, oppHpCur)
                        if (scA >= scB) candA else candB
                    }
                    hpA > 0 -> candA
                    hpB > 0 -> candB
                    else -> -1
                }
                if (nextMy < 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, null)
                }
                myAct = nextMy
                myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0
                continue
            }
            if (oppHpCur <= 0) {
                val candA = when (oppAct) { 0 -> 1; 1 -> 2; else -> 0 }
                val candB = when (oppAct) { 0 -> 2; 1 -> 0; else -> 1 }
                val hpA = when (candA) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                val hpB = when (candB) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                val nextOpp = when {
                    hpA > 0 && hpB > 0 && !oppSuboptimalBranch -> {
                        val scA = scoreHeadToHeadZeroGc(oppTeam[candA], myCur, hpA, myHpCur)
                        val scB = scoreHeadToHeadZeroGc(oppTeam[candB], myCur, hpB, myHpCur)
                        if (scA >= scB) candA else candB
                    }
                    hpA > 0 -> candA
                    hpB > 0 -> candB
                    else -> -1
                }
                if (nextOpp < 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, null)
                }
                oppAct = nextOpp
                oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0
                continue
            }

            if (mySwapCd > 0) mySwapCd--
            if (oppSwapCd > 0) oppSwapCd--

            if (myAct == 0 && mySwappedOnce == 0 && mySwapCd == 0) {
                val pivotAlive = if (pivotSlotIdx == 1) myHp1 > 0 else myHp2 > 0
                if (pivotAlive && ((leadAction == "PIVOT" && turn >= 2) || (leadAction == "HIT_AND_RUN" && didHitCharge == 1))) {
                    myAct = pivotSlotIdx
                    myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0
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
                        oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0
                        oppSwapCd = SWAP_LOCK_TURNS
                        continue
                    }
                }
            }

            if (allowOppLeadBailout && oppAct == 0 && oppSwappedOnce == 0 && oppSwapCd == 0 &&
                leadAction == "STAY" && turn >= 2 && mySwappedOnce == 0 && oppHp1 > 0
            ) {
                val oppLeadScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur)
                if (oppLeadScore < 465.0) {
                    oppAct = 1
                    oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0
                    oppSwapCd = SWAP_LOCK_TURNS
                    oppSwappedOnce = 1
                    myPendingSwapTurn = turn + 2
                    continue
                }
            }

            if (allowOppLeadBailout && myPendingSwapTurn >= 0 && turn >= myPendingSwapTurn && mySwapCd == 0) {
                myPendingSwapTurn = -1
                val curMyScore = scoreHeadToHeadZeroGc(myCur, oppCur, myHpCur, oppHpCur)
                if (curMyScore < 520.0) {
                    var bestBench = -1
                    var bestBenchScore = curMyScore
                    for (b in 0..2) {
                        if (b == myAct) continue
                        val bHp = when (b) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
                        if (bHp <= 0) continue
                        val sc = scoreHeadToHeadZeroGc(myTeam[b], oppCur, bHp, oppHpCur)
                        if (sc > bestBenchScore) {
                            bestBenchScore = sc
                            bestBench = b
                        }
                    }
                    val reqDrop = max(priors.counterSwapGainThreshold.toDouble(), priors.counterSwapBrDropMedian * 0.55)
                    if (bestBench >= 0 && bestBenchScore - curMyScore >= reqDrop) {
                        myAct = bestBench
                        myAtkStg = 0; myDefStg = 0; myFastCd = 0; myHangry = 0
                        mySwapCd = SWAP_LOCK_TURNS
                        mySwappedOnce = 1
                        continue
                    }
                }
            }

            val oppEnNowCheck = when (oppAct) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }
            if (!oppSuboptimalBranch && oppDefStg <= -2 && oppSwapCd == 0 && oppEnNowCheck < 45) {
                val effOppHpDebuffed = (oppHpCur * STAGE_MULTS[(oppDefStg + 4).coerceIn(0, 8)]).toInt().coerceAtLeast(1)
                val debuffedStayScore = scoreHeadToHeadZeroGc(oppCur, myCur, effOppHpDebuffed, myHpCur)
                var bestBench = -1
                var bestBenchScore = debuffedStayScore
                for (b in 0..2) {
                    if (b == oppAct) continue
                    val bHp = when (b) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                    if (bHp * 100 <= oppTeam[b].maxHp * 35) continue
                    val sc = scoreHeadToHeadZeroGc(oppTeam[b], myCur, bHp, myHpCur)
                    if (sc > bestBenchScore) {
                        bestBenchScore = sc
                        bestBench = b
                    }
                }
                if (bestBench >= 0 && bestBenchScore >= debuffedStayScore + 25.0) {
                    oppAct = bestBench
                    oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0
                    oppSwapCd = SWAP_LOCK_TURNS
                    continue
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
                        val eff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(myCur, debuffMoveIdx, myHangry), oppCur.types)
                        myBestDmg = chargedDamageScalar(myCur, oppCur, debuffMoveIdx, myAtkStg, oppDefStg, eff)
                    }
                } else {
                    val picked = selectMoveZeroGc(myCur, oppCur, myEnCur, myHpCur, myAtkStg, oppDefStg, oppHpCur, oppShields, priors, false, myHangry)
                    myReadyMove = picked.first
                    myBestDmg = picked.second
                }
            }

            var oppReadyMove = -1
            var oppBestDmg = -1
            if (oppFastCd == 0) {
                val picked = selectMoveZeroGc(oppCur, myCur, oppEnCur, oppHpCur, oppAtkStg, myDefStg, myHpCur, myShields, priors, oppSuboptimalBranch, oppHangry)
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
                val myMoveEffType = effectiveChargedMoveType(myCur, myReadyMove, myHangry)
                if (catchHp > 0 && OverlayService.getTypeEffectivenessStatic(myMoveEffType, oppTeam[catchAttemptResistorSlot].types) <= 0.65) {
                    oppCatchUsed = 1
                    oppAct = catchAttemptResistorSlot
                    oppAtkStg = 0; oppDefStg = 0; oppFastCd = 0; oppHangry = 0
                    oppSwapCd = SWAP_LOCK_TURNS
                    val catchEff = OverlayService.getTypeEffectivenessStatic(myMoveEffType, oppTeam[oppAct].types)
                    myBestDmg = chargedDamageScalar(myCur, oppTeam[oppAct], myReadyMove, myAtkStg, 0, catchEff)
                }
            }

            val activeOppNow = oppTeam[oppAct]
            val activeOppHpNow = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
            val activeOppEnNow = when (oppAct) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }

            val bothFire = myReadyMove >= 0 && oppReadyMove >= 0
            val myCmpAtk = myCur.cmpAtk
            val oppCmpAtk = activeOppNow.cmpAtk
            val isCmpTie = kotlin.math.abs(myCmpAtk - oppCmpAtk) <= 1e-4
            if (bothFire && isCmpTie && branchDepth == 0 && cmpOrderOverride == 0) {
                val cmpScratch = cmpScratchTl.get() ?: IntArray(26)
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
                cmpScratch[24] = myHangry; cmpScratch[25] = oppHangry
                val meFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpScratch, 1, -1, oppSuboptimalBranch, allowOppLeadBailout)
                val oppFirst = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn, 1, cmpScratch, -1, -1, oppSuboptimalBranch, allowOppLeadBailout)
                val avgRating = (0.5 * meFirst.rating + 0.5 * oppFirst.rating).roundToInt()
                return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, avgRating)
            }
            val myWinsCmp = when {
                cmpOrderOverride > 0 -> true
                cmpOrderOverride < 0 -> false
                isCmpTie -> true
                else -> myCmpAtk > oppCmpAtk
            }

            fun executeMyCharged(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): Int {
                val m = myReadyMove
                val cost = myCur.cMoveCost[m]
                when (myAct) {
                    0 -> myEn0 = max(0, myEn0 - cost)
                    1 -> myEn1 = max(0, myEn1 - cost)
                    else -> myEn2 = max(0, myEn2 - cost)
                }
                didHitCharge = 1
                chargedThrowsTotal++

                val dmg = if (recomputeDmg) {
                    val mEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(myCur, m, myHangry), activeOppNow.types)
                    chargedDamageScalar(myCur, activeOppNow, m, myAtkStg, oppDefStg, mEff)
                } else myBestDmg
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
                if (myCur.isMorpeko) myHangry = myHangry xor 1

                val bChance = myCur.cBuffChance[m]
                if (bChance > 0.0) {
                    if (bChance >= 0.99 || branchDepth >= 1) {
                        if (bChance >= 0.99) {
                            myAtkStg = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                            myDefStg = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                            oppAtkStg = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                            oppDefStg = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                        }
                    } else if (allowTurnAdvanceBranch) {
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
                        scratch[24] = myHangry; scratch[25] = oppHangry

                        val noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout)
                        scratch[14] = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                        scratch[15] = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                        scratch[16] = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                        scratch[17] = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout)
                        return (bChance * withProc.rating + (1.0 - bChance) * noProc.rating).roundToInt()
                    }
                }
                myFastCd = 1
                return -1
            }

            fun executeOppCharged(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): Int {
                val m = oppReadyMove
                val cost = activeOppNow.cMoveCost[m]
                when (oppAct) {
                    0 -> oppEn0 = max(0, oppEn0 - cost)
                    1 -> oppEn1 = max(0, oppEn1 - cost)
                    else -> oppEn2 = max(0, oppEn2 - cost)
                }
                val dmg = if (recomputeDmg) {
                    val oEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(activeOppNow, m, oppHangry), myCur.types)
                    chargedDamageScalar(activeOppNow, myCur, m, oppAtkStg, myDefStg, oEff)
                } else oppBestDmg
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
                if (activeOppNow.isMorpeko) oppHangry = oppHangry xor 1
                val oChance = activeOppNow.cBuffChance[m]
                if (oChance > 0.0) {
                    if (oChance >= 0.99) {
                        oppAtkStg = (oppAtkStg + activeOppNow.cSelfAtk[m]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + activeOppNow.cSelfDef[m]).coerceIn(-4, 4)
                        myAtkStg = (myAtkStg + activeOppNow.cOppAtk[m]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + activeOppNow.cOppDef[m]).coerceIn(-4, 4)
                    } else if (branchDepth == 0 && allowTurnAdvanceBranch) {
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
                        scratch[24] = myHangry; scratch[25] = oppHangry

                        val noProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout)
                        scratch[16] = (oppAtkStg + activeOppNow.cSelfAtk[m]).coerceIn(-4, 4)
                        scratch[17] = (oppDefStg + activeOppNow.cSelfDef[m]).coerceIn(-4, 4)
                        scratch[14] = (myAtkStg + activeOppNow.cOppAtk[m]).coerceIn(-4, 4)
                        scratch[15] = (myDefStg + activeOppNow.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout3v3ZeroGc(myTeam, oppTeam, leadAction, pivotSlotIdx, priors, turn + 1, 1, scratch, 0, -1, oppSuboptimalBranch, allowOppLeadBailout)
                        return (oChance * withProc.rating + (1.0 - oChance) * noProc.rating).roundToInt()
                    }
                }
                oppFastCd = 1
                return -1
            }

            if (bothFire) {
                if (myWinsCmp) {
                    val early = executeMyCharged(recomputeDmg = false, allowTurnAdvanceBranch = false)
                    if (early >= 0) {
                        return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, early)
                    }
                    val remOpp = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
                    if (remOpp > 0) {
                        val oppEarly = executeOppCharged(recomputeDmg = true, allowTurnAdvanceBranch = true)
                        if (oppEarly >= 0) {
                            return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly)
                        }
                    }
                } else {
                    val oppEarly = executeOppCharged(recomputeDmg = false, allowTurnAdvanceBranch = false)
                    if (oppEarly >= 0) {
                        return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly)
                    }
                    val remMy = when (myAct) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
                    if (remMy > 0) {
                        val early = executeMyCharged(recomputeDmg = true, allowTurnAdvanceBranch = true)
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
                val oppEarly = executeOppCharged()
                if (oppEarly >= 0) {
                    return finalizeTelemetry(turn, myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2, fastDmgTotal, chargedDmgTotal, chargedThrowsTotal, firstShieldStripTurn, oppEarly)
                }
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

            val simLead1v1 = scoreHeadToHeadZeroGc(myTeam[0], pM1, myTeam[0].maxHp, pM1.maxHp).roundToInt()
            val matrixLead1v1 = trio.slots[0].ratingsByTarget[m1.name]?.r11 ?: simLead1v1
            val lead1v1 = (0.75 * simLead1v1 + 0.25 * matrixLead1v1).roundToInt()
            val stayLockBr = when (trio.archetype) {
                "ABB" -> priors.abbLeadStayMinBr
                "DUO" -> min(545, priors.duoLeadStayMinBr)
                else -> min(545, priors.abcLeadStayMinBr)
            }
            val minPivotBr = when (trio.archetype) {
                "ABB" -> priors.abbBaitMinBr
                "DUO" -> priors.duoSoftLoseMinBr
                else -> priors.abcSoftLoseMinBr
            }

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

            val leadHasSeNonDebuff = hasNonDebuffSuperEffectiveChargedMove(myTeam[0], pM1)
            val allowHrEval = leadDebuffIdx >= 0 && !leadHasSeNonDebuff && !(stayRes.meanEv >= 550.0 && leadHasNonDebuff)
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
        val sDeepCore = 555.0 + 1.05 * (evDeep - 500.0)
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
        computeStaticCoreBr: ((Stage1ShortlistTrio) -> Int)? = null,
        poolNodes: List<TempoSynthesisEngine.Stage1CandidateNode> = emptyList(),
        metaTargets: List<TempoSynthesisEngine.MetaTargetWeight> = emptyList(),
        isMonotypeCup: Boolean = false,
        onProgress: ((subPhase: String, arch: String, current: Int, total: Int, detail: String) -> Unit)? = null,
        isCancelled: (() -> Boolean)? = null
    ): Map<String, Map<TempoSlotKind, CuratedStage2Result?>> {
        val archOrder: List<String> = listOf("ABC", "ABB", "DUO")
        val featSet: Set<String> = featuredPokemon.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        val globalUsedUnorderedTrios = HashSet<String>()
        val globalSpeciesCounts = HashMap<Int, Int>()
        val globalPairCounts = HashMap<String, Int>()
        val minViableWinPct = if (isMasterLeague) 50.0 else 48.0
        val nNorm = if (isMasterLeague) 60 else 120
        val effTargets = if (metaTargets.isNotEmpty()) metaTargets else coreDist.metaTargets

        val nodeById = HashMap<String, TempoSynthesisEngine.Stage1CandidateNode>()
        val stdNodeByNameLower = HashMap<String, TempoSynthesisEngine.Stage1CandidateNode>()
        for (n in poolNodes) {
            nodeById[n.id] = n
            if (!n.isAltMoveset && !n.isLegacyUpgradeTarget) {
                stdNodeByNameLower.putIfAbsent(n.member.name.trim().lowercase(), n)
            }
        }
        for (slotMap in shortlistsByArchAndSlot.values) {
            for (trios in slotMap.values) {
                for (t in trios) {
                    for (n in t.slots) {
                        nodeById.putIfAbsent(n.id, n)
                        if (!n.isAltMoveset && !n.isLegacyUpgradeTarget) {
                            stdNodeByNameLower.putIfAbsent(n.member.name.trim().lowercase(), n)
                        }
                    }
                }
            }
        }

        fun trioKeyFn(trio: Stage1ShortlistTrio): String = trio.slots.map { it.dex }.sorted().joinToString(",")
        fun resSlotKey(trio: Stage1ShortlistTrio): String = trio.slots.joinToString("||") { it.id }
        fun isFeatSlot(s: TempoSynthesisEngine.Stage1CandidateNode): Boolean =
            featSet.contains(s.name.lowercase()) || featSet.contains(s.baseKey.lowercase())
        fun trioPairEntries(trio: Stage1ShortlistTrio): List<Pair<String, Boolean>> {
            val sl = trio.slots
            fun pk(a: Int, b: Int): String = if (a <= b) "$a|$b" else "$b|$a"
            return listOf(
                pk(sl[0].dex, sl[1].dex) to (isFeatSlot(sl[0]) && isFeatSlot(sl[1])),
                pk(sl[0].dex, sl[2].dex) to (isFeatSlot(sl[0]) && isFeatSlot(sl[2])),
                pk(sl[1].dex, sl[2].dex) to (isFeatSlot(sl[1]) && isFeatSlot(sl[2]))
            )
        }
        fun toStdNode(s: TempoSynthesisEngine.Stage1CandidateNode): TempoSynthesisEngine.Stage1CandidateNode {
            val match = stdNodeByNameLower[s.member.name.trim().lowercase()]
            if (match != null && match.dex == s.dex && match.member.cp == s.member.cp) {
                return match
            }
            return s.copy(
                id = "${s.name}#${s.standardFastMove}/${s.standardCharged1}/${s.standardCharged2}",
                isAltMoveset = false,
                isSpiceTechMoveset = false,
                dropsLegacyMove = false,
                addsHeavySelfDebuff = false,
                deltaEvVsStd = 0.0,
                maxCounterFlipGain = 0,
                member = s.member.copy(
                    fastMove = s.standardFastMove,
                    chargedMove1 = s.standardCharged1,
                    chargedMove2 = s.standardCharged2
                )
            )
        }

        val evalCache = HashMap<String, CuratedStage2Result>()
        fun evalCached(trio: Stage1ShortlistTrio): CuratedStage2Result {
            val ck = "${trio.archetype}::${resSlotKey(trio)}"
            evalCache[ck]?.let { return it }
            val staticBr = computeStaticCoreBr?.invoke(trio)
            return evaluateTrioDeepFogOfWar(trio, coreDist, priors, true, staticBr).also { evalCache[ck] = it }
        }
        fun rebuildTrioWithSlots(base: Stage1ShortlistTrio, newSlots: List<TempoSynthesisEngine.Stage1CandidateNode>, idPrefix: String): Stage1ShortlistTrio {
            return base.copy(
                id = "$idPrefix-${base.archetype}-${base.tempoSlot.name}-${newSlots.joinToString("-") { it.id }}",
                slots = newSlots,
                zBeat = (newSlots[0].zBeat + newSlots[1].zBeat + newSlots[2].zBeat) / 3.0,
                zPace = (newSlots[0].zPace + newSlots[1].zPace + newSlots[2].zPace) / 3.0,
                zBulk = (newSlots[0].zBulk + newSlots[1].zBulk + newSlots[2].zBulk) / 3.0,
                leadEv = newSlots[0].metaEv1v1,
                swapEv = newSlots[1].metaEv1v1,
                closerEv = newSlots[2].metaEv1v1
            )
        }
        fun sDeepFromEv(evDeep: Double): Double = 600.0 + 1.25 * (evDeep - 500.0)

        val results = LinkedHashMap<String, Map<TempoSlotKind, CuratedStage2Result?>>()

        var lastStage2ProgMs = 0L
        for (arch in archOrder) {
            if (isCancelled?.invoke() == true) {
                throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
            }
            val shortlistsBySlot = shortlistsByArchAndSlot[arch].orEmpty()
            val evaluatedPool = ArrayList<CuratedStage2Result>()
            val seenPoolKeys = HashSet<String>()
            val seenInputKeys = HashSet<String>()
            val allCands = ArrayList<Stage1ShortlistTrio>()
            for (slot in TempoSlotKind.values()) {
                allCands.addAll(shortlistsBySlot[slot].orEmpty())
            }
            val uniqueCands = ArrayList<Stage1ShortlistTrio>(allCands.size)
            for (trio in allCands) {
                val inputKey = trio.slots.map {
                    "${it.dex}:${if (OverlayService.isShadowPokemonNameStatic(it.name)) "S" else "N"}:${it.member.fastMove}:${it.member.chargedMove1}:${it.member.chargedMove2}"
                }.sorted().joinToString("|")
                if (seenInputKeys.add(inputKey)) {
                    uniqueCands.add(trio)
                }
            }
            val uniqueTotal = uniqueCands.size
            onProgress?.invoke(
                "stage2_sim",
                arch,
                0,
                uniqueTotal,
                "Deep 3v3 Turn Sim [$arch] (0/$uniqueTotal trios)..."
            )
            for ((candIdx, trio) in uniqueCands.withIndex()) {
                if (isCancelled?.invoke() == true) {
                    throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
                }
                val nowMs = System.currentTimeMillis()
                if (candIdx == 0 || candIdx == uniqueTotal - 1 || nowMs - lastStage2ProgMs >= 120L) {
                    lastStage2ProgMs = nowMs
                    onProgress?.invoke(
                        "stage2_sim",
                        arch,
                        candIdx + 1,
                        uniqueTotal,
                        "Deep 3v3 Turn Sim [$arch] (${candIdx + 1}/$uniqueTotal trios)"
                    )
                }
                var candRes = evalCached(trio)
                if (trio.slots.any { it.isAltMoveset }) {
                    val stdSlots = trio.slots.map { if (it.isAltMoveset) toStdNode(it) else it }
                    val stdTrio = rebuildTrioWithSlots(trio, stdSlots, "std")
                    val stdRes = evalCached(stdTrio)
                    val sDeepAlt = sDeepFromEv(candRes.evDeep)
                    val sDeepStd = sDeepFromEv(stdRes.evDeep)
                    if (!(sDeepAlt >= sDeepStd + 6.0 && candRes.simWinPct >= stdRes.simWinPct)) {
                        candRes = stdRes
                    }
                }
                val resolvedKey = resSlotKey(candRes.trio)
                if (seenPoolKeys.add(resolvedKey)) {
                    evaluatedPool.add(candRes)
                }
            }

            val apexLosingKeys = HashSet<String>()
            val basePoolSnapshot = evaluatedPool.toList()
            for ((apexIdx, curRes) in basePoolSnapshot.withIndex()) {
                if (isCancelled?.invoke() == true) {
                    throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
                }
                val nowMs = System.currentTimeMillis()
                if (apexIdx == 0 || apexIdx == basePoolSnapshot.lastIndex || nowMs - lastStage2ProgMs >= 120L) {
                    lastStage2ProgMs = nowMs
                    onProgress?.invoke(
                        "stage2_apex",
                        arch,
                        apexIdx + 1,
                        basePoolSnapshot.size,
                        "Deep 3v3 Turn Sim [$arch · Apex Check] (${apexIdx + 1}/${basePoolSnapshot.size})"
                    )
                }
                val slotsList = curRes.trio.slots
                for (sIdx in slotsList.indices) {
                    val s = slotsList[sIdx]
                    if (isFeatSlot(s)) continue
                    val apexId = s.apexSiblingStdNodeId ?: continue
                    val apexNode = nodeById[apexId] ?: continue
                    if (slotsList.indices.any { idx -> idx != sIdx && slotsList[idx].dex == apexNode.dex }) continue
                    val apexSlots = slotsList.toMutableList().apply { this[sIdx] = apexNode }
                    val apexValid = when (arch) {
                        "ABB" -> TempoSynthesisEngine.isValidAbbStructure(apexSlots[0], apexSlots[1], apexSlots[2], effTargets)
                        "DUO" -> TempoSynthesisEngine.isValidDuoStructure(apexSlots[0], apexSlots[1], apexSlots[2], effTargets, isMonotypeCup)
                        else -> TempoSynthesisEngine.isValidAbcStructure(apexSlots[0], apexSlots[1], apexSlots[2])
                    }
                    val apexTrio = rebuildTrioWithSlots(curRes.trio, apexSlots, "apex")
                    val apexRes = evalCached(apexTrio)
                    if (sDeepFromEv(curRes.evDeep) < sDeepFromEv(apexRes.evDeep) + 8.0) {
                        apexLosingKeys.add(resSlotKey(curRes.trio))
                        if (apexValid) {
                            val rk = resSlotKey(apexRes.trio)
                            if (seenPoolKeys.add(rk)) {
                                evaluatedPool.add(apexRes)
                            }
                        }
                    }
                }
            }

            // Stage 2 Shadow Sibling Optimization Pass (evaluates Shadow <-> Non-Shadow on Top-14 trios per slot)
            val siblingByFormKey = HashMap<String, TempoSynthesisEngine.Stage1CandidateNode>()
            for (n in nodeById.values) {
                val fk = "${n.dex}|${if (n.isShadow) 1 else 0}"
                val prev = siblingByFormKey[fk]
                if (prev == null || ((prev.isAltMoveset || prev.isLegacyUpgradeTarget) && !n.isAltMoveset && !n.isLegacyUpgradeTarget)) {
                    siblingByFormKey[fk] = n
                }
            }
            val shadowSeedSnapshot = evaluatedPool.sortedByDescending { it.sFinal }.take(14)
            for (curRes in shadowSeedSnapshot) {
                if (isCancelled?.invoke() == true) {
                    throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
                }
                val slotsList = curRes.trio.slots
                for (sIdx in slotsList.indices) {
                    val s = slotsList[sIdx]
                    if (isFeatSlot(s)) continue
                    val canToggle = OverlayService.getShadowEligibilityForMemberStatic(s.member).first
                    if (!canToggle) continue
                    val targetShadow = !OverlayService.isShadowPokemonNameStatic(s.name)
                    val formKey = "${s.dex}|${if (targetShadow) 1 else 0}"
                    var sibNode = siblingByFormKey[formKey]
                    if (sibNode == null) {
                        val toggledMember = OverlayService.buildShadowToggledMemberStatic(s.member, targetShadow, curRes.trio.league).member
                        val built = TempoSynthesisEngine.buildStage1NodeForMember(toggledMember, curRes.trio.league, effTargets, coreDist, false)
                        if (built != null) {
                            sibNode = built
                            siblingByFormKey[formKey] = built
                        }
                    }
                    if (sibNode == null) continue
                    if (slotsList.indices.any { idx -> idx != sIdx && slotsList[idx].dex == sibNode.dex }) continue
                    val sibSlots = slotsList.toMutableList().apply { this[sIdx] = sibNode }
                    val sibValid = when (arch) {
                        "ABB" -> TempoSynthesisEngine.isValidAbbStructure(sibSlots[0], sibSlots[1], sibSlots[2], effTargets)
                        "DUO" -> TempoSynthesisEngine.isValidDuoStructure(sibSlots[0], sibSlots[1], sibSlots[2], effTargets, isMonotypeCup)
                        else -> TempoSynthesisEngine.isValidAbcStructure(sibSlots[0], sibSlots[1], sibSlots[2])
                    }
                    if (!sibValid) continue
                    val sibTrio = rebuildTrioWithSlots(curRes.trio, sibSlots, "shad")
                    val rk = resSlotKey(sibTrio)
                    if (seenPoolKeys.add(rk)) {
                        evaluatedPool.add(evalCached(sibTrio))
                    }
                }
            }

            if (evaluatedPool.isEmpty()) {
                results[arch] = TempoSlotKind.values().associateWith { null }
                continue
            }

            onProgress?.invoke(
                "stage2_select",
                arch,
                1,
                1,
                "Locking 5 $arch Playstyle Slots..."
            )
            val lockedInArch = ArrayList<CuratedStage2Result>(5)
            val usedArchTrios = HashSet<String>()
            val archPairCounts = HashMap<String, Int>()
            val archCoreDexCounts = HashMap<Int, Int>()
            val archAllDexCounts = HashMap<Int, Int>()
            var archOffMetaCount = 0

            fun withinExposureCaps(c: CuratedStage2Result, slot: TempoSlotKind, strictCaps: Boolean, strictDexCaps: Boolean = true): Boolean {
                val eligibleAll = if (slot == TempoSlotKind.SPICE) {
                    c.trio.slots.all { (isFeatSlot(it) && it.isMlSubCapFiller && !it.isAltMoveset) || TempoSynthesisEngine.isVariantEligibleForSlot(it, TempoSlotKind.SPICE) }
                } else {
                    c.trio.slots.all {
                        (isFeatSlot(it) || !it.isMlSubCapFiller) &&
                            !it.isSpiceTechMoveset &&
                            (!it.isLegacyUpgradeTarget || (slot == TempoSlotKind.BEST_OVERALL && it.deltaEvVsStd >= 25.0)) &&
                            (!it.isAltMoveset || TempoSynthesisEngine.isVariantEligibleForSlot(it, TempoSlotKind.PACE))
                    }
                }
                if (!eligibleAll) return false
                val tk = trioKeyFn(c.trio)
                if (usedArchTrios.contains(tk)) return false
                if (globalUsedUnorderedTrios.contains(tk)) return false
                if (slot != TempoSlotKind.SPICE && apexLosingKeys.contains(resSlotKey(c.trio))) return false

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
                    if (s.metaRank > nNorm || s.metaTier == TempoSynthesisEngine.SpeciesMetaTier.SPICE) {
                        val cnt = globalSpeciesCounts[s.dex] ?: 0
                        if (cnt >= if (strictCaps) 2 else 3) return false
                    }
                    if (strictDexCaps) {
                        if ((archAllDexCounts[s.dex] ?: 0) >= 4) return false
                        if (slot != TempoSlotKind.SPICE && (archCoreDexCounts[s.dex] ?: 0) >= 3) return false
                    }
                }
                return true
            }

            fun passesPairAndStyleOverlap(c: CuratedStage2Result, allowTwoWithStyle: Boolean, strictPairCaps: Boolean = true): Boolean {
                for ((pk, bothFeat) in trioPairEntries(c.trio)) {
                    if (bothFeat) continue
                    if ((archPairCounts[pk] ?: 0) >= 2) return false
                    if ((globalPairCounts[pk] ?: 0) >= if (strictPairCaps) 3 else 4) return false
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
                for ((pk, bothFeat) in trioPairEntries(chosen.trio)) {
                    if (bothFeat) continue
                    archPairCounts[pk] = (archPairCounts[pk] ?: 0) + 1
                    globalPairCounts[pk] = (globalPairCounts[pk] ?: 0) + 1
                }
                for (s in chosen.trio.slots) {
                    if (!isFeatSlot(s)) {
                        archAllDexCounts[s.dex] = (archAllDexCounts[s.dex] ?: 0) + 1
                        if (!isSpiceSlot) archCoreDexCounts[s.dex] = (archCoreDexCounts[s.dex] ?: 0) + 1
                        globalSpeciesCounts[s.dex] = (globalSpeciesCounts[s.dex] ?: 0) + 1
                        if (!isSpiceSlot && s.metaTier != TempoSynthesisEngine.SpeciesMetaTier.STAPLE) archOffMetaCount++
                    }
                }
            }

            fun computeNaturalBadge(c: CuratedStage2Result): String? {
                val compBeat = 0.5 * c.trio.zBeat + 0.5 * c.psiBeat
                val compPace = 0.5 * c.trio.zPace + 0.5 * c.psiPace
                val compBulk = 0.5 * c.trio.zBulk + 0.5 * c.psiBulk
                val maxTempo = maxOf(compBeat, compPace, compBulk)
                return if (maxTempo >= 0.65) {
                    when (maxTempo) {
                        compPace -> "⚡ Pace"
                        compBeat -> "⚔️ Beatdown"
                        else -> "🛡️ Bulk"
                    }
                } else null
            }

            fun bulkStabilityAdj(c: CuratedStage2Result, slot: TempoSlotKind): Double {
                if (slot != TempoSlotKind.BEST_OVERALL && slot != TempoSlotKind.PACE) return 0.0
                val prof = computeTeamBulkSynergyProfileFromNodes(c.trio.slots, c.trio.league)
                if (prof.bulkAnchorCount > 0 || prof.glassSlotCount < 2) return 0.0
                return if (slot == TempoSlotKind.BEST_OVERALL) {
                    if (prof.glassSlotCount >= 3) -14.0 else -10.0
                } else -5.0
            }

            val bestCmp = compareByDescending<CuratedStage2Result> { it.sFinal.toDouble() + bulkStabilityAdj(it, TempoSlotKind.BEST_OVERALL) }
                .thenByDescending { it.simWinPct }
            val bestCands =
                evaluatedPool.filter { it.simWinPct >= minViableWinPct && withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, true) && passesPairAndStyleOverlap(it, true, true) }.sortedWith(bestCmp).firstOrNull()
                    ?: evaluatedPool.filter { it.simWinPct >= minViableWinPct && withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, false) && passesPairAndStyleOverlap(it, true, false) }.sortedWith(bestCmp).firstOrNull()
                    ?: evaluatedPool.filter { withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, true) && passesPairAndStyleOverlap(it, true, true) }.sortedWith(bestCmp).firstOrNull()
                    ?: evaluatedPool.filter { withinExposureCaps(it, TempoSlotKind.BEST_OVERALL, false) && passesPairAndStyleOverlap(it, true, false) }.sortedWith(bestCmp).firstOrNull()
                    ?: evaluatedPool.filter { !globalUsedUnorderedTrios.contains(trioKeyFn(it.trio)) && !usedArchTrios.contains(trioKeyFn(it.trio)) }.sortedWith(bestCmp).firstOrNull()
                    ?: evaluatedPool.sortedWith(bestCmp).first()

            val bestWinner = bestCands.copy(tempoBadge = computeNaturalBadge(bestCands))
            commitWinner(bestWinner, false)

            fun pickCuratedSlot(
                slot: TempoSlotKind,
                badge: String,
                floorEv: Int,
                scoreFn: (CuratedStage2Result) -> Double
            ): CuratedStage2Result? {
                fun rankScore(e: CuratedStage2Result): Double = scoreFn(e) - overlapPenaltyFn(e) + bulkStabilityAdj(e, slot)
                val slotCmp = compareByDescending<CuratedStage2Result> { rankScore(it) }.thenByDescending { it.simWinPct }
                fun search(
                    requireViable: Boolean,
                    strictCaps: Boolean,
                    allowTwoWithStyle: Boolean,
                    strictPairCaps: Boolean,
                    applyFloor: Boolean,
                    tempoFloor: Double,
                    capToBest: Boolean
                ): CuratedStage2Result? {
                    return evaluatedPool
                        .filter {
                            (!requireViable || it.simWinPct >= minViableWinPct) &&
                                (!capToBest || it.sFinal <= bestWinner.sFinal) &&
                                (!applyFloor || it.sFinal >= floorEv) &&
                                withinExposureCaps(it, slot, strictCaps) &&
                                passesPairAndStyleOverlap(it, allowTwoWithStyle, strictPairCaps) &&
                                passesTempoFloor(it, slot, tempoFloor)
                        }
                        .sortedWith(slotCmp)
                        .firstOrNull()
                }
                fun searchStrictPairs(requireViable: Boolean): CuratedStage2Result? =
                    search(requireViable, true, false, true, true, 0.55, false)
                        ?: search(requireViable, true, true, true, true, 0.55, false)
                        ?: search(requireViable, true, false, true, true, 0.45, false)
                        ?: search(requireViable, true, true, true, true, 0.45, false)
                        ?: search(requireViable, true, true, true, false, 0.45, false)
                        ?: search(requireViable, true, true, true, false, 0.0, false)
                        ?: search(requireViable, false, true, true, false, 0.0, slot != TempoSlotKind.SPICE)
                        ?: search(requireViable, false, true, true, false, 0.0, false)

                fun searchRelaxedPairs(requireViable: Boolean): CuratedStage2Result? =
                    search(requireViable, false, true, false, false, 0.0, slot != TempoSlotKind.SPICE)
                        ?: search(requireViable, false, true, false, false, 0.0, false)

                fun hardCapSafe(requireViable: Boolean): CuratedStage2Result? =
                    evaluatedPool
                        .filter { c ->
                            (!requireViable || c.simWinPct >= minViableWinPct) &&
                                !usedArchTrios.contains(trioKeyFn(c.trio)) &&
                                !globalUsedUnorderedTrios.contains(trioKeyFn(c.trio)) &&
                                c.trio.slots.all { s ->
                                    isFeatSlot(s) ||
                                        ((archAllDexCounts[s.dex] ?: 0) < 4 && (slot == TempoSlotKind.SPICE || (archCoreDexCounts[s.dex] ?: 0) < 3))
                                } &&
                                trioPairEntries(c.trio).all { (pk, bf) ->
                                    bf || ((archPairCounts[pk] ?: 0) < 2 && (globalPairCounts[pk] ?: 0) < 3)
                                }
                        }
                        .sortedWith(slotCmp)
                        .firstOrNull()

                val picked = searchStrictPairs(true)
                    ?: searchStrictPairs(false)
                    ?: searchRelaxedPairs(true)
                    ?: searchRelaxedPairs(false)
                    ?: hardCapSafe(true)
                    ?: hardCapSafe(false)
                    ?: evaluatedPool.filter { !usedArchTrios.contains(trioKeyFn(it.trio)) && !globalUsedUnorderedTrios.contains(trioKeyFn(it.trio)) }.sortedWith(slotCmp).firstOrNull()
                    ?: evaluatedPool.filter { !usedArchTrios.contains(trioKeyFn(it.trio)) }.sortedWith(slotCmp).firstOrNull()
                    ?: return null
                val tagged = picked.copy(tempoBadge = badge)
                commitWinner(tagged, slot == TempoSlotKind.SPICE)
                return tagged
            }

            val floorStandard = max(560, bestWinner.sFinal - 28)
            val outMap = LinkedHashMap<TempoSlotKind, CuratedStage2Result?>()
            outMap[TempoSlotKind.BEST_OVERALL] = bestWinner
            outMap[TempoSlotKind.BEATDOWN] = pickCuratedSlot(TempoSlotKind.BEATDOWN, "⚔️ Beatdown", floorStandard) { it.sFinal + 20.0 * it.trio.zBeat + 15.0 * it.psiBeat }
            outMap[TempoSlotKind.PACE] = pickCuratedSlot(TempoSlotKind.PACE, "⚡ Pace", floorStandard) { it.sFinal + 20.0 * it.trio.zPace + 15.0 * it.psiPace }
            outMap[TempoSlotKind.BULK] = pickCuratedSlot(TempoSlotKind.BULK, "🛡️ Bulk", floorStandard) { it.sFinal + 20.0 * it.trio.zBulk + 15.0 * it.psiBulk }

            var topStyleSlot: TempoSlotKind? = null
            var topStyleRes: CuratedStage2Result? = outMap[TempoSlotKind.BEST_OVERALL]
            for (sk in listOf(TempoSlotKind.BEATDOWN, TempoSlotKind.PACE, TempoSlotKind.BULK)) {
                val cand = outMap[sk] ?: continue
                if (topStyleRes == null || cand.sFinal > topStyleRes.sFinal || (cand.sFinal == topStyleRes.sFinal && cand.simWinPct > topStyleRes.simWinPct)) {
                    topStyleSlot = sk
                    topStyleRes = cand
                }
            }
            if (topStyleSlot != null && topStyleRes != null) {
                val prevBest = outMap[TempoSlotKind.BEST_OVERALL]!!
                val styleBadge = when (topStyleSlot) {
                    TempoSlotKind.BEATDOWN -> "⚔️ Beatdown"
                    TempoSlotKind.PACE -> "⚡ Pace"
                    TempoSlotKind.BULK -> "🛡️ Bulk"
                    else -> prevBest.tempoBadge
                }
                outMap[TempoSlotKind.BEST_OVERALL] = topStyleRes.copy(tempoBadge = computeNaturalBadge(topStyleRes))
                outMap[topStyleSlot] = prevBest.copy(tempoBadge = styleBadge)
            }

            val updatedBest = outMap[TempoSlotKind.BEST_OVERALL] ?: bestWinner
            outMap[TempoSlotKind.SPICE] = pickCuratedSlot(
                TempoSlotKind.SPICE,
                "🌶️ Spice Core-Breaker",
                max(545, updatedBest.sFinal - 40)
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

    private fun computeTeamBulkSynergyProfileFromNodes(
        nodes: List<TempoSynthesisEngine.Stage1CandidateNode>,
        league: String
    ): TeamBulkSynergyProfile {
        return computeTeamBulkSynergyProfile(
            members = nodes.map { it.member },
            league = league,
            knownBulkRatios = nodes.map { it.bulkRatio }
        )
    }

    fun computeTeamBulkSynergyProfile(
        members: List<TeamMember>,
        league: String = "GREAT LEAGUE",
        knownBulkRatios: List<Double>? = null
    ): TeamBulkSynergyProfile {
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(league)
        val fallbackBulkMedian = when {
            tempoCfg.cpCap >= 10000 -> 46000.0
            tempoCfg.cpCap == 2500 -> 32500.0
            tempoCfg.cpCap <= 500 -> 6500.0
            else -> 18500.0
        }
        var shadowCount = 0
        var bulkAnchorCount = 0
        var glassSlotCount = 0
        var ratioSum = 0.0
        var count = 0

        for ((idx, m) in members.take(3).withIndex()) {
            val isSh = OverlayService.isShadowPokemonNameStatic(m.name)
            if (isSh) shadowCount++
            val knownBr = knownBulkRatios?.getOrNull(idx)
            var br = if (knownBr != null && !knownBr.isNaN() && knownBr > 0.0) knownBr else 0.0
            if (br <= 0.0) {
                val stats = OverlayService.resolveRecommendedMovesForSpecies(
                    OverlayService.stripShadowPrefixStatic(m.name),
                    tempoCfg.league,
                    if (m.cp > 0) m.cp else null,
                    m.ivs,
                    m.isBestBuddy == true
                )
                if (stats != null) {
                    val effBulkProd = stats.def * (if (isSh) 0.8333333 else 1.0) * stats.hp.toDouble()
                    br = effBulkProd / max(1.0, fallbackBulkMedian)
                } else {
                    br = if (isSh) 0.82 else 1.0
                }
            }
            if (br >= 1.0) bulkAnchorCount++
            if (br < 0.72) glassSlotCount++
            ratioSum += br
            count++
        }

        val avgBulkRatio = ((if (count > 0) ratioSum / count else 1.0) * 100.0).roundToInt() / 100.0
        val shieldPressureLabel: String
        val synergyHeadline: String
        if (glassSlotCount >= 2 && bulkAnchorCount == 0) {
            shieldPressureLabel = "High Shield Demand (Glass-Heavy)"
            synergyHeadline = "Glass-heavy ($glassSlotCount fragile slots, 0 Bulk Anchors) · Aggressive shield/swap tempo needed"
        } else if (glassSlotCount >= 2 || (shadowCount >= 2 && bulkAnchorCount == 0)) {
            shieldPressureLabel = "Moderate Shield Demand"
            synergyHeadline = if (bulkAnchorCount > 0) {
                "$bulkAnchorCount Bulk Anchor${if (bulkAnchorCount > 1) "s" else ""} · Manage shields carefully for glass threats"
            } else {
                "$shadowCount Shadow / fast-pressure trio (0 Bulk Anchors) · Play ahead on energy"
            }
        } else {
            shieldPressureLabel = "Balanced Shields"
            synergyHeadline = if (shadowCount > 0) {
                "$bulkAnchorCount Bulk Anchor${if (bulkAnchorCount > 1) "s" else ""} · Shields free to invest on Shadow pressure"
            } else {
                "$bulkAnchorCount Bulk Anchor${if (bulkAnchorCount > 1) "s" else ""} · Solid tankiness & shield flexibility"
            }
        }

        return TeamBulkSynergyProfile(
            shadowCount = shadowCount,
            bulkAnchorCount = bulkAnchorCount,
            glassSlotCount = glassSlotCount,
            avgBulkRatio = avgBulkRatio,
            shieldPressureLabel = shieldPressureLabel,
            synergyHeadline = synergyHeadline
        )
    }

    private data class ShadowEvalMaskPass(
        val combo: ShadowComboEvaluation,
        val packed: List<PackedCombatant>,
        val slotNotes: List<String?>,
        val builtIds: List<String?>
    )

    fun analyzeTeamShadowSubstitutions(
        teamMembers: List<TeamMember>,
        league: String,
        coreDist: EmpiricalCoreDistribution,
        archetype: String = "ABC",
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        builtRoster: List<BuiltPokemonEntry> = emptyList(),
        computeStaticCoreBr: ((List<TeamMember>) -> Int)? = null
    ): TeamShadowWhatIfReport {
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(league)
        val normLeague = tempoCfg.league
        val rawMembers = teamMembers.take(3).toMutableList()
        while (rawMembers.size < 3 && rawMembers.isNotEmpty()) {
            rawMembers.add(rawMembers[0].copy())
        }
        val members: List<TeamMember> = if (rawMembers.size >= 3) {
            rawMembers.take(3)
        } else {
            listOf(
                TeamMember("Clodsire", 1500, "Poison Sting", "Earthquake", "Stone Edge", "0/14/13"),
                TeamMember("Feraligatr", 1500, "Shadow Claw", "Hydro Cannon", "Ice Beam", "0/11/13"),
                TeamMember("Mandibuzz", 1500, "Snarl", "Dark Pulse", "Aerial Ace", "0/13/15")
            )
        }

        val eligibilities: List<Pair<Boolean, String?>> = members.map {
            OverlayService.getShadowEligibilityForMemberStatic(it)
        }
        var baselineMask = 0
        for (i in 0..2) {
            if (OverlayService.isShadowPokemonNameStatic(members[i].name)) {
                baselineMask = baselineMask or (1 shl i)
            }
        }

        val reachableMasks = ArrayList<Int>(8)
        for (mask in 0..7) {
            var valid = true
            for (i in 0..2) {
                val bitOn = ((mask shr i) and 1) == 1
                val baseOn = ((baselineMask shr i) and 1) == 1
                if (bitOn != baseOn && !eligibilities[i].first) {
                    valid = false
                    break
                }
            }
            if (valid) reachableMasks.add(mask)
        }
        if (!reachableMasks.contains(baselineMask)) reachableMasks.add(0, baselineMask)

        val effTargets: List<TempoSynthesisEngine.MetaTargetWeight> = coreDist.metaTargets.take(30)
        val oppPacked: List<PackedCombatant> = coreDist.metaTargets.take(20).map { tgt ->
            val rec = OverlayService.resolveRecommendedMovesForSpecies(tgt.name, normLeague)
            packCombatantForLeague(
                OverlayService.resolveMegaScaledMemberStatic(
                    TeamMember(
                        name = rec?.name ?: tgt.name,
                        cp = rec?.defaultCp ?: tempoCfg.cpCap,
                        fastMove = rec?.defaultFastMove ?: "Tackle",
                        chargedMove1 = rec?.chargedMove1 ?: "Body Slam",
                        chargedMove2 = rec?.chargedMove2 ?: "Crunch",
                        ivs = rec?.let { OverlayService.formatDefaultIvsForLeague(it, normLeague) } ?: "0/15/15"
                    ),
                    normLeague,
                    useRaidHundoMegaIv = false,
                    isBestBuddy = false
                ),
                normLeague
            )
        }

        fun evalMask(mask: Int): ShadowEvalMaskPass {
            val toggledResults: List<ShadowToggleMemberResultKt> = members.mapIndexed { idx, m ->
                val wantShadow = ((mask shr idx) and 1) == 1
                if (!eligibilities[idx].first) {
                    ShadowToggleMemberResultKt(member = m)
                } else {
                    OverlayService.buildShadowToggledMemberStatic(m, wantShadow, normLeague, builtRoster)
                }
            }
            val nextMembers: List<TeamMember> = toggledResults.map { it.member }
            val packed: List<PackedCombatant> = nextMembers.map { packCombatantForLeague(it, normLeague) }
            val nodes: List<TempoSynthesisEngine.Stage1CandidateNode?> = nextMembers.map { m ->
                TempoSynthesisEngine.buildStage1NodeForMember(m, normLeague, effTargets, coreDist, false)
            }
            val staticCoreBr: Int? = computeStaticCoreBr?.invoke(nextMembers)
            var simEv = 500.0
            var coreBr = staticCoreBr ?: 500
            var simWinPct = 50.0

            val n0 = nodes[0]
            val n1 = nodes[1]
            val n2 = nodes[2]
            if (n0 != null && n1 != null && n2 != null) {
                val trio = Stage1ShortlistTrio(
                    id = "shad-whatif-$mask",
                    archetype = archetype,
                    tempoSlot = TempoSlotKind.BEST_OVERALL,
                    league = normLeague,
                    slots = listOf(n0, n1, n2),
                    stage1Score = 500.0,
                    zBeat = (n0.zBeat + n1.zBeat + n2.zBeat) / 3.0,
                    zPace = (n0.zPace + n1.zPace + n2.zPace) / 3.0,
                    zBulk = (n0.zBulk + n1.zBulk + n2.zBulk) / 3.0,
                    leadEv = n0.metaEv1v1,
                    swapEv = n1.metaEv1v1,
                    closerEv = n2.metaEv1v1
                )
                val res = evaluateTrioDeepFogOfWar(trio, coreDist, priors, runAdversarialPass2B = false, staticCoreBrOverride = staticCoreBr)
                simEv = (res.evDeep * 10.0).roundToInt() / 10.0
                coreBr = res.sFinal
                simWinPct = (res.simWinPct * 10.0).roundToInt() / 10.0
            } else if (oppPacked.isNotEmpty()) {
                var evSum = 0.0
                var wins = 0.0
                var wSum = 0.0
                val pArr = arrayOf(packed[0], packed[1], packed[2])
                val leads = min(8, oppPacked.size)
                for (i in 0 until leads) {
                    val opp = oppPacked[i]
                    val w = max(0.01, coreDist.metaTargets.getOrNull(i)?.weight ?: 0.1)
                    val sim = rollout3v3ZeroGc(pArr, arrayOf(opp, opp, opp), "STAY", 1, priors)
                    evSum += sim.rating * w
                    if (sim.rating > 500) wins += w else if (sim.rating == 500) wins += 0.5 * w
                    wSum += w
                }
                simEv = (((if (wSum > 0.0) evSum / wSum else 500.0)) * 10.0).roundToInt() / 10.0
                coreBr = staticCoreBr ?: simEv.roundToInt()
                simWinPct = (((if (wSum > 0.0) (wins / wSum) * 100.0 else 50.0)) * 10.0).roundToInt() / 10.0
            }

            val bulkProfile = computeTeamBulkSynergyProfile(
                members = nextMembers,
                league = normLeague,
                knownBulkRatios = nodes.map { it?.bulkRatio ?: -1.0 }
            )

            val moveAdjustedNotes = ArrayList<String>()
            val ownedBuiltSlots = ArrayList<Int>()
            val slotNotes = ArrayList<String?>(3)
            val builtIds = ArrayList<String?>(3)
            toggledResults.forEachIndexed { idx, tr ->
                slotNotes.add(tr.moveAdjustedNote)
                builtIds.add(tr.matchedBuiltEntry?.id)
                if (!tr.moveAdjustedNote.isNullOrBlank()) {
                    moveAdjustedNotes.add("Slot ${idx + 1}: ${tr.moveAdjustedNote}")
                }
                if (tr.matchedBuiltEntry != null) {
                    ownedBuiltSlots.add(idx)
                }
            }

            val label = nextMembers.joinToString(" / ") { m ->
                val clean = OverlayService.stripShadowPrefixStatic(m.name)
                val shortNm = if (clean.length > 10) clean.take(9) + "…" else clean
                if (OverlayService.isShadowPokemonNameStatic(m.name)) "Sh.$shortNm" else shortNm
            }

            return ShadowEvalMaskPass(
                combo = ShadowComboEvaluation(
                    mask = mask,
                    label = label,
                    members = nextMembers,
                    simEv = simEv,
                    deltaEv = 0.0,
                    simWinPct = simWinPct,
                    deltaWinPct = 0.0,
                    coreBr = coreBr,
                    deltaCoreBr = 0,
                    bulkProfile = bulkProfile,
                    moveAdjustedNotes = moveAdjustedNotes,
                    ownedBuiltSlots = ownedBuiltSlots
                ),
                packed = packed,
                slotNotes = slotNotes,
                builtIds = builtIds
            )
        }

        val passByMask = LinkedHashMap<Int, ShadowEvalMaskPass>(reachableMasks.size)
        for (mask in reachableMasks) {
            passByMask[mask] = evalMask(mask)
        }
        val basePass = passByMask[baselineMask] ?: passByMask.values.first()

        val combos: List<ShadowComboEvaluation> = reachableMasks.mapNotNull { m ->
            val c = passByMask[m]?.combo ?: return@mapNotNull null
            c.copy(
                deltaEv = ((c.simEv - basePass.combo.simEv) * 10.0).roundToInt() / 10.0,
                deltaWinPct = ((c.simWinPct - basePass.combo.simWinPct) * 10.0).roundToInt() / 10.0,
                deltaCoreBr = c.coreBr - basePass.combo.coreBr
            )
        }.sortedWith(
            compareByDescending<ShadowComboEvaluation> { it.simEv }
                .thenByDescending { it.coreBr }
                .thenByDescending { it.simWinPct }
        )

        val currentCombo = combos.firstOrNull { it.mask == baselineMask } ?: combos.first()
        val topCand = combos.first()
        val recommendedCombo = if (topCand.mask != currentCombo.mask && topCand.simEv - currentCombo.simEv < 0.5 && topCand.coreBr <= currentCombo.coreBr) {
            currentCombo
        } else {
            topCand
        }

        val slotDiagnostics = ArrayList<ShadowSlotDiagnostic>(3)
        for (sIdx in 0..2) {
            val curShadow = ((baselineMask shr sIdx) and 1) == 1
            val altMask = baselineMask xor (1 shl sIdx)
            val canToggle = eligibilities[sIdx].first && passByMask.containsKey(altMask)
            val altPass = if (canToggle) passByMask[altMask]!! else basePass
            val soloDeltaEv = if (canToggle) ((altPass.combo.simEv - basePass.combo.simEv) * 10.0).roundToInt() / 10.0 else 0.0

            val fastBreakpoints = ArrayList<String>()
            val fastBulkpoints = ArrayList<String>()
            if (canToggle) {
                val baseSpec = basePass.packed[sIdx]
                val altSpec = altPass.packed[sIdx]
                for (opp in oppPacked.take(12)) {
                    val fmEff = OverlayService.getTypeEffectivenessStatic(altSpec.fastType, opp.types)
                    val oFmEff = OverlayService.getTypeEffectivenessStatic(opp.fastType, altSpec.types)
                    val dmgAlt = fastDamageScalar(altSpec, opp, 0, 0, fmEff)
                    val dmgBase = fastDamageScalar(baseSpec, opp, 0, 0, fmEff)
                    if (dmgAlt > dmgBase && fastBreakpoints.size < 4) {
                        fastBreakpoints.add("+${dmgAlt - dmgBase} fast vs ${opp.name}")
                    }
                    val takenAlt = fastDamageScalar(opp, altSpec, 0, 0, oFmEff)
                    val takenBase = fastDamageScalar(opp, baseSpec, 0, 0, oFmEff)
                    if (takenAlt > takenBase && fastBulkpoints.size < 4) {
                        fastBulkpoints.add("+${takenAlt - takenBase} taken vs ${opp.name}")
                    } else if (takenAlt < takenBase && fastBulkpoints.size < 4) {
                        fastBulkpoints.add("-${takenBase - takenAlt} taken vs ${opp.name}")
                    }
                }
            }

            slotDiagnostics.add(
                ShadowSlotDiagnostic(
                    slotIndex = sIdx,
                    baseName = members[sIdx].name,
                    altName = OverlayService.toShadowVariantNameStatic(members[sIdx].name, !curShadow),
                    currentlyShadow = curShadow,
                    canToggle = canToggle,
                    ineligibleReason = eligibilities[sIdx].second,
                    moveAdjustedNote = if (canToggle) altPass.slotNotes.getOrNull(sIdx) else null,
                    usedBuiltSpecimen = !altPass.builtIds.getOrNull(sIdx).isNullOrBlank(),
                    builtPokemonId = altPass.builtIds.getOrNull(sIdx),
                    soloDeltaEv = soloDeltaEv,
                    fastBreakpoints = fastBreakpoints,
                    fastBulkpoints = fastBulkpoints
                )
            )
        }

        val compareTarget = if (recommendedCombo.mask != currentCombo.mask) {
            recommendedCombo
        } else {
            combos.firstOrNull { it.mask != currentCombo.mask } ?: recommendedCombo
        }
        val comparePass = passByMask[compareTarget.mask] ?: basePass
        val allFlips = ArrayList<ShadowMatchupFlip>()
        if (compareTarget.mask != currentCombo.mask) {
            for (sIdx in 0..2) {
                if ((((baselineMask xor compareTarget.mask) shr sIdx) and 1) == 0) continue
                val baseSlot = basePass.packed[sIdx]
                val altSlot = comparePass.packed[sIdx]
                for (opp in oppPacked) {
                    val rBase = rollout1v1LeadZeroGc(baseSlot, opp, 1, priors)
                    val rAlt = rollout1v1LeadZeroGc(altSlot, opp, 1, priors)
                    val delta = rAlt - rBase
                    val crossedWin = (rBase < 500 && rAlt >= 500) || (rBase >= 500 && rAlt < 500)
                    if (crossedWin || kotlin.math.abs(delta) >= 35) {
                        allFlips.add(
                            ShadowMatchupFlip(
                                opponent = opp.name,
                                baseRating = rBase,
                                altRating = rAlt,
                                delta = delta,
                                roleIndex = sIdx,
                                kind = if (delta >= 0) "GAIN" else "DROP"
                            )
                        )
                    }
                }
            }
        }
        val keyGains: List<ShadowMatchupFlip> = allFlips.filter { it.kind == "GAIN" }.sortedByDescending { it.delta }.take(4)
        val keyDrops: List<ShadowMatchupFlip> = allFlips.filter { it.kind == "DROP" }.sortedBy { it.delta }.take(4)

        return TeamShadowWhatIfReport(
            league = normLeague,
            baselineMask = baselineMask,
            recommendedMask = recommendedCombo.mask,
            baselineEv = currentCombo.simEv,
            recommendedEv = recommendedCombo.simEv,
            recommendedDeltaEv = ((recommendedCombo.simEv - currentCombo.simEv) * 10.0).roundToInt() / 10.0,
            baselineCoreBr = currentCombo.coreBr,
            recommendedCoreBr = recommendedCombo.coreBr,
            baselineWinPct = currentCombo.simWinPct,
            recommendedWinPct = recommendedCombo.simWinPct,
            currentCombo = currentCombo,
            recommendedCombo = recommendedCombo,
            combos = combos,
            slotDiagnostics = slotDiagnostics,
            keyGains = keyGains,
            keyDrops = keyDrops
        )
    }

    private fun buildPackedCombatantSig(c: PackedCombatant): String {
        val effA = String.format(java.util.Locale.US, "%.2f", c.effAtk)
        val effD = String.format(java.util.Locale.US, "%.2f", c.effDef)
        val fBase = String.format(java.util.Locale.US, "%.2f", c.fastDmgBase)
        return "${c.name}|$effA|$effD|${c.maxHp}|$fBase|${c.fastEnergyGain}|${c.fastTurns}|${c.cMovePower.joinToString(",")}|${c.cMoveCost.joinToString(",")}"
    }

    private fun rollout1v1LeadZeroGc(
        myLead: PackedCombatant,
        oppLead: PackedCombatant,
        shields: Int,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        startTurnOverride: Int = 0,
        branchDepth: Int = 0,
        initialOverride: IntArray? = null,
        cmpOrderOverride: Int = 0
    ): Int {
        var myHp = initialOverride?.get(0) ?: myLead.maxHp
        var oppHp = initialOverride?.get(1) ?: oppLead.maxHp
        var myEn = initialOverride?.get(2) ?: 0
        var oppEn = initialOverride?.get(3) ?: 0
        var myAtkStg = initialOverride?.get(4) ?: 0
        var myDefStg = initialOverride?.get(5) ?: 0
        var oppAtkStg = initialOverride?.get(6) ?: 0
        var oppDefStg = initialOverride?.get(7) ?: 0
        var mySh = initialOverride?.get(8) ?: shields
        var oppSh = initialOverride?.get(9) ?: shields
        var myHangry = if (initialOverride != null && initialOverride.size > 12) initialOverride[12] else 0
        var oppHangry = if (initialOverride != null && initialOverride.size > 13) initialOverride[13] else 0
        var myFastCd = 0
        var oppFastCd = 0

        val scratch = leadScratchTl.get() ?: IntArray(14)
        val cmpScratch = leadCmpScratchTl.get() ?: IntArray(14)

        fun finalize1v1(): Int {
            val myFrac = max(0, myHp).toDouble() / max(1, myLead.maxHp).toDouble()
            val oppFrac = max(0, oppHp).toDouble() / max(1, oppLead.maxHp).toDouble()
            return (500.0 + (myFrac - oppFrac) * 500.0).roundToInt().coerceIn(0, 1000)
        }

        for (turn in startTurnOverride until SIM_TURN_CAP) {
            if (myHp <= 0 || oppHp <= 0) return finalize1v1()

            var myReady = -1
            var myDmg = -1
            if (myFastCd == 0) {
                val p = selectMoveZeroGc(myLead, oppLead, myEn, myHp, myAtkStg, oppDefStg, oppHp, oppSh, priors, false, myHangry)
                myReady = p.first
                myDmg = p.second
            }

            var oppReady = -1
            var oppDmg = -1
            if (oppFastCd == 0) {
                val p = selectMoveZeroGc(oppLead, myLead, oppEn, oppHp, oppAtkStg, myDefStg, myHp, mySh, priors, false, oppHangry)
                oppReady = p.first
                oppDmg = p.second
            }

            if (myReady >= 0 && oppReady < 0 && branchDepth == 0 &&
                myLead.fastTurns != oppLead.fastTurns && oppLead.fastTurns > 1 && oppFastCd == 0 &&
                myHp * 4 > myLead.maxHp && oppHp > myDmg && myEn + myLead.fastEnergyGain <= 100
            ) {
                myReady = -1
            } else if (priors.oppOptimalTimingRate >= 0.55 && oppReady >= 0 && myReady < 0 && branchDepth == 0 &&
                oppLead.fastTurns != myLead.fastTurns && myLead.fastTurns > 1 && myFastCd == 0 &&
                oppHp * 4 > oppLead.maxHp && myHp > oppDmg && oppEn + oppLead.fastEnergyGain <= 100
            ) {
                oppReady = -1
            }

            val bothFire = myReady >= 0 && oppReady >= 0
            val myCmpAtk = myLead.cmpAtk
            val oppCmpAtk = oppLead.cmpAtk
            val isCmpTie = kotlin.math.abs(myCmpAtk - oppCmpAtk) <= 1e-4
            if (bothFire && isCmpTie && branchDepth == 0 && cmpOrderOverride == 0) {
                cmpScratch[0] = myHp; cmpScratch[1] = oppHp
                cmpScratch[2] = myEn; cmpScratch[3] = oppEn
                cmpScratch[4] = myAtkStg; cmpScratch[5] = myDefStg
                cmpScratch[6] = oppAtkStg; cmpScratch[7] = oppDefStg
                cmpScratch[8] = mySh; cmpScratch[9] = oppSh
                cmpScratch[12] = myHangry; cmpScratch[13] = oppHangry
                val r1 = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn, 1, cmpScratch, 1)
                val r2 = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn, 1, cmpScratch, -1)
                return (0.5 * r1 + 0.5 * r2).roundToInt()
            }
            val myWinsCmp = when {
                cmpOrderOverride > 0 -> true
                cmpOrderOverride < 0 -> false
                isCmpTie -> true
                else -> myCmpAtk > oppCmpAtk
            }

            fun execMy(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): Int {
                val m = myReady
                val cost = myLead.cMoveCost[m]
                myEn = max(0, myEn - cost)
                val effDmg = if (recomputeDmg) {
                    val mEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(myLead, m, myHangry), oppLead.types)
                    chargedDamageScalar(myLead, oppLead, m, myAtkStg, oppDefStg, mEff)
                } else myDmg
                val isMoveStab = myLead.cMoveTypeMult[m] > 1.05
                val willShield = shouldShieldLogisticZeroGc(effDmg, oppHp, oppLead.maxHp, oppSh, cost, oppEn, priors, false, isMoveStab)
                if (willShield) {
                    oppSh--
                    oppHp = max(0, oppHp - 1)
                } else {
                    oppHp = max(0, oppHp - effDmg)
                }
                if (myLead.isMorpeko) myHangry = myHangry xor 1
                val bChance = myLead.cBuffChance[m]
                if (bChance > 0.0) {
                    if (bChance >= 0.99) {
                        myAtkStg = (myAtkStg + myLead.cSelfAtk[m]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + myLead.cSelfDef[m]).coerceIn(-4, 4)
                        oppAtkStg = (oppAtkStg + myLead.cOppAtk[m]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + myLead.cOppDef[m]).coerceIn(-4, 4)
                    } else if (branchDepth == 0 && allowTurnAdvanceBranch) {
                        scratch[0] = myHp; scratch[1] = oppHp
                        scratch[2] = myEn; scratch[3] = oppEn
                        scratch[4] = myAtkStg; scratch[5] = myDefStg
                        scratch[6] = oppAtkStg; scratch[7] = oppDefStg
                        scratch[8] = mySh; scratch[9] = oppSh
                        scratch[12] = myHangry; scratch[13] = oppHangry
                        val noProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, scratch, 0)
                        scratch[4] = (myAtkStg + myLead.cSelfAtk[m]).coerceIn(-4, 4)
                        scratch[5] = (myDefStg + myLead.cSelfDef[m]).coerceIn(-4, 4)
                        scratch[6] = (oppAtkStg + myLead.cOppAtk[m]).coerceIn(-4, 4)
                        scratch[7] = (oppDefStg + myLead.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, scratch, 0)
                        return (bChance * withProc + (1.0 - bChance) * noProc).roundToInt()
                    }
                }
                myFastCd = 1
                return -1
            }

            fun execOpp(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): Int {
                val m = oppReady
                val cost = oppLead.cMoveCost[m]
                oppEn = max(0, oppEn - cost)
                val effDmg = if (recomputeDmg) {
                    val oEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(oppLead, m, oppHangry), myLead.types)
                    chargedDamageScalar(oppLead, myLead, m, oppAtkStg, myDefStg, oEff)
                } else oppDmg
                val willShield = shouldShieldLogisticZeroGc(effDmg, myHp, myLead.maxHp, mySh, cost, myEn, priors, false, true)
                if (willShield) {
                    mySh--
                    myHp = max(0, myHp - 1)
                } else {
                    myHp = max(0, myHp - effDmg)
                }
                if (oppLead.isMorpeko) oppHangry = oppHangry xor 1
                val oChance = oppLead.cBuffChance[m]
                if (oChance > 0.0) {
                    if (oChance >= 0.99) {
                        oppAtkStg = (oppAtkStg + oppLead.cSelfAtk[m]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + oppLead.cSelfDef[m]).coerceIn(-4, 4)
                        myAtkStg = (myAtkStg + oppLead.cOppAtk[m]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + oppLead.cOppDef[m]).coerceIn(-4, 4)
                    } else if (branchDepth == 0 && allowTurnAdvanceBranch) {
                        scratch[0] = myHp; scratch[1] = oppHp
                        scratch[2] = myEn; scratch[3] = oppEn
                        scratch[4] = myAtkStg; scratch[5] = myDefStg
                        scratch[6] = oppAtkStg; scratch[7] = oppDefStg
                        scratch[8] = mySh; scratch[9] = oppSh
                        scratch[12] = myHangry; scratch[13] = oppHangry
                        val noProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, scratch, 0)
                        scratch[6] = (oppAtkStg + oppLead.cSelfAtk[m]).coerceIn(-4, 4)
                        scratch[7] = (oppDefStg + oppLead.cSelfDef[m]).coerceIn(-4, 4)
                        scratch[4] = (myAtkStg + oppLead.cOppAtk[m]).coerceIn(-4, 4)
                        scratch[5] = (myDefStg + oppLead.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout1v1LeadZeroGc(myLead, oppLead, shields, priors, turn + 1, 1, scratch, 0)
                        return (oChance * withProc + (1.0 - oChance) * noProc).roundToInt()
                    }
                }
                oppFastCd = 1
                return -1
            }

            if (bothFire) {
                if (myWinsCmp) {
                    val early = execMy(recomputeDmg = false, allowTurnAdvanceBranch = false)
                    if (early >= 0) return early
                    if (oppHp > 0) {
                        val oppEarly = execOpp(recomputeDmg = true, allowTurnAdvanceBranch = true)
                        if (oppEarly >= 0) return oppEarly
                    }
                } else {
                    val oppEarly = execOpp(recomputeDmg = false, allowTurnAdvanceBranch = false)
                    if (oppEarly >= 0) return oppEarly
                    if (myHp > 0) {
                        val early = execMy(recomputeDmg = true, allowTurnAdvanceBranch = true)
                        if (early >= 0) return early
                    }
                }
                continue
            } else if (myReady >= 0) {
                val early = execMy()
                if (early >= 0) return early
                continue
            } else if (oppReady >= 0) {
                val oppEarly = execOpp()
                if (oppEarly >= 0) return oppEarly
                continue
            }

            if (myFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(myLead.fastType, oppLead.types)
                val fDmg = fastDamageScalar(myLead, oppLead, myAtkStg, oppDefStg, eff)
                oppHp = max(0, oppHp - fDmg)
                myEn = min(100, myEn + myLead.fastEnergyGain)
                myFastCd = myLead.fastTurns - 1
            } else {
                myFastCd--
            }

            if (oppFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(oppLead.fastType, myLead.types)
                val oDmg = fastDamageScalar(oppLead, myLead, oppAtkStg, myDefStg, eff)
                myHp = max(0, myHp - oDmg)
                oppEn = min(100, oppEn + oppLead.fastEnergyGain)
                oppFastCd = oppLead.fastTurns - 1
            } else {
                oppFastCd--
            }
        }

        return finalize1v1()
    }

    fun evaluateLead1v1And2v2SimZeroGc(
        myLead: PackedCombatant,
        oppLead: PackedCombatant,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
    ): Lead1v1And2v2SimResult {
        val key = "${buildPackedCombatantSig(myLead)}||${buildPackedCombatantSig(oppLead)}"
        synchronized(cacheLock) {
            LEAD_PROB_SIM_CACHE[key]?.let { return it }
        }
        val r1v1 = rollout1v1LeadZeroGc(myLead, oppLead, 1, priors)
        val r2v2 = rollout1v1LeadZeroGc(myLead, oppLead, 2, priors)
        val sLead = ((0.5 * r1v1 + 0.5 * r2v2) * 100.0).roundToInt() / 100.0
        val rawProb = 1.0 / (1.0 + kotlin.math.exp(-0.006 * (sLead - 500.0)))
        val leadProb = (rawProb * 10000.0).roundToInt() / 10000.0
        val res = Lead1v1And2v2SimResult(r1v1 = r1v1, r2v2 = r2v2, sLead = sLead, leadProb = leadProb)
        synchronized(cacheLock) {
            if (LEAD_PROB_SIM_CACHE.size >= 4096) {
                val it = LEAD_PROB_SIM_CACHE.entries.iterator()
                if (it.hasNext()) { it.next(); it.remove() }
            }
            LEAD_PROB_SIM_CACHE[key] = res
        }
        return res
    }

    fun evaluateMatchup3v3BmfV2ZeroGc(
        myTeam: Array<PackedCombatant>,
        oppLead: PackedCombatant,
        oppSwap: PackedCombatant,
        oppThirds: List<Pair<PackedCombatant, Double>>,
        archetype: String = "ABC",
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
    ): BmfV2Sim3v3Result {
        val thirdKey = oppThirds.joinToString(";") {
            "${buildPackedCombatantSig(it.first)}@${String.format(java.util.Locale.US, "%.2f", it.second)}"
        }
        val cacheKey = "$archetype||${myTeam.joinToString("::") { buildPackedCombatantSig(it) }}||${buildPackedCombatantSig(oppLead)}||${buildPackedCombatantSig(oppSwap)}||$thirdKey"
        synchronized(cacheLock) {
            BMF_V2_SIM_CACHE[cacheKey]?.let { return it }
        }

        val leadRes = evaluateLead1v1And2v2SimZeroGc(myTeam[0], oppLead, priors)
        val stayLockBr = when (archetype) {
            "ABB" -> priors.abbLeadStayMinBr
            "DUO" -> min(545, priors.duoLeadStayMinBr)
            else -> min(545, priors.abcLeadStayMinBr)
        }
        val pivotTriggerBr = if (archetype == "DUO") min(priors.duoSoftLoseMinBr, stayLockBr) else min(470, stayLockBr)

        var chosenAction = "STAY"
        var chosenPivotIdx = 1
        if (leadRes.sLead < pivotTriggerBr.toDouble()) {
            val pivotTargets: List<Int> = if (archetype == "ABB") listOf(1) else listOf(1, 2)
            var bestPIdx = 1
            var bestPScore = Double.NEGATIVE_INFINITY
            for (pIdx in pivotTargets) {
                val sc = scoreHeadToHeadZeroGc(myTeam[pIdx], oppLead, myTeam[pIdx].maxHp, oppLead.maxHp)
                if (sc > bestPScore) {
                    bestPScore = sc
                    bestPIdx = pIdx
                }
            }
            chosenPivotIdx = bestPIdx
            val debuffIdx = findSelfDebuffMoveIdx(myTeam[0])
            val hasSeNonDebuff = hasNonDebuffSuperEffectiveChargedMove(myTeam[0], oppLead)
            if (debuffIdx >= 0 && !hasSeNonDebuff && leadRes.sLead >= 380.0) {
                val hrProbe = rollout3v3ZeroGc(myTeam, arrayOf(oppLead, oppLead, oppLead), "HIT_AND_RUN", bestPIdx, priors, 0, 0, null, 0, -1, false, false)
                chosenAction = if (hrProbe.rating > 0) "HIT_AND_RUN" else "PIVOT"
            } else {
                chosenAction = "PIVOT"
            }
        }

        val effectiveThirds: List<Pair<PackedCombatant, Double>> = if (oppThirds.isNotEmpty()) oppThirds else listOf(oppSwap to 1.0)
        var evAcc = 0.0
        var wSum = 0.0
        for ((thirdCombatant, rawW) in effectiveThirds) {
            val wt = max(0.01, rawW)
            val sim = rollout3v3ZeroGc(
                myTeam,
                arrayOf(oppLead, oppSwap, thirdCombatant),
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
            )
            evAcc += sim.rating * wt
            wSum += wt
        }

        val ev3v3 = ((if (wSum > 0.0) evAcc / wSum else 500.0) * 100.0).roundToInt() / 100.0
        val rawBmf = 1.0 / (1.0 + kotlin.math.exp(-0.006 * (ev3v3 - 500.0)))
        val bmfV2 = (rawBmf * 10000.0).roundToInt() / 10000.0
        val out = BmfV2Sim3v3Result(
            leadProb = leadRes.leadProb,
            sLead = leadRes.sLead,
            ev3v3 = ev3v3,
            bmfV2 = bmfV2
        )
        synchronized(cacheLock) {
            if (BMF_V2_SIM_CACHE.size >= 4096) {
                val it = BMF_V2_SIM_CACHE.entries.iterator()
                if (it.hasNext()) { it.next(); it.remove() }
            }
            BMF_V2_SIM_CACHE[cacheKey] = out
        }
        return out
    }

    private fun shouldShieldStrictMinimaxZeroGc(
        dmg: Int,
        defHpCur: Int,
        defMaxHp: Int,
        defShields: Int,
        defEnCur: Int,
        def: PackedCombatant,
        oppReadyEn: Int
    ): Boolean {
        if (defShields <= 0) return false
        if (dmg >= defHpCur) return true
        val rawDmgFrac = dmg.toDouble() / max(1, defMaxHp).toDouble()
        val hpDmgFrac = dmg.toDouble() / max(1, defHpCur).toDouble()
        if (rawDmgFrac >= 0.44 && hpDmgFrac >= 0.50) return true
        var cheapestCost = 100
        for (i in 0..2) {
            if (def.cMovePower[i] > 0.0 && def.cMoveCost[i] < cheapestCost) {
                cheapestCost = def.cMoveCost[i]
            }
        }
        return hpDmgFrac >= 0.50 && defEnCur >= cheapestCost && oppReadyEn >= 30
    }

    private fun buildMidMilestoneEstSec(turnOffset: Int, baseStartSec: Double, chargedThrowsSoFar: Int): Double {
        return ((baseStartSec + turnOffset * 0.5 + chargedThrowsSoFar * 4.5) * 10.0).roundToInt() / 10.0
    }

    private fun computeFastIntermediateWinProbZeroGc(
        myTeam: Array<PackedCombatant>,
        oppTeam: Array<PackedCombatant>,
        myHp0: Int,
        myHp1: Int,
        myHp2: Int,
        oppHp0: Int,
        oppHp1: Int,
        oppHp2: Int,
        myEn0: Int,
        myEn1: Int,
        myEn2: Int,
        oppEn0: Int,
        oppEn1: Int,
        oppEn2: Int,
        myShields: Int,
        oppShields: Int,
        myAct: Int,
        oppAct: Int
    ): Double {
        val myAlive = (if (myHp0 > 0) 1 else 0) + (if (myHp1 > 0) 1 else 0) + (if (myHp2 > 0) 1 else 0)
        val oppAlive = (if (oppHp0 > 0) 1 else 0) + (if (oppHp1 > 0) 1 else 0) + (if (oppHp2 > 0) 1 else 0)
        if (oppAlive == 0) return 0.96
        if (myAlive == 0) return 0.04
        val myFrac = (myHp0.toDouble() / max(1, myTeam[0].maxHp) +
            myHp1.toDouble() / max(1, myTeam[1].maxHp) +
            myHp2.toDouble() / max(1, myTeam[2].maxHp)) / 3.0
        val oppFrac = (oppHp0.toDouble() / max(1, oppTeam[0].maxHp) +
            oppHp1.toDouble() / max(1, oppTeam[1].maxHp) +
            oppHp2.toDouble() / max(1, oppTeam[2].maxHp)) / 3.0
        val myActiveEn = when (myAct) { 0 -> myEn0; 1 -> myEn1; else -> myEn2 }
        val oppActiveEn = when (oppAct) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }
        val myActiveHp = when (myAct) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
        val oppActiveHp = when (oppAct) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
        val muScore = scoreHeadToHeadZeroGc(myTeam[myAct], oppTeam[oppAct], max(1, myActiveHp), max(1, oppActiveHp)) - 500.0
        val z = 2.6 * (myFrac - oppFrac) +
            0.58 * (myShields - oppShields) +
            0.45 * (myAlive - oppAlive) +
            0.008 * (myActiveEn - oppActiveEn) +
            0.0022 * muScore
        val p = 1.0 / (1.0 + kotlin.math.exp(-z))
        return (p.coerceIn(0.02, 0.98) * 10000.0).roundToInt() / 10000.0
    }

    fun rollout3v3FromStateZeroGc(
        myTeam: Array<PackedCombatant>,
        oppTeam: Array<PackedCombatant>,
        state: OverlayService.MidBattleCompactState,
        defenseMode: String = "empirical_skilled",
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS,
        captureTrace: Boolean = true,
        baseStartSec: Double = 0.0,
        branchDepth: Int = 0,
        cmpOrderOverride: Int = 0,
        stateArrOverride: IntArray? = null
    ): MidBattleFullRolloutResult {
        fun pctToHp(pct: Int, maxHp: Int): Int =
            if (pct > 0) ((pct.coerceIn(1, 100) * maxHp) / 100.0).roundToInt().coerceIn(1, maxHp) else 0

        var myHp0 = stateArrOverride?.get(0) ?: pctToHp(state.uHp.getOrElse(0) { 0 }, myTeam[0].maxHp)
        var myHp1 = stateArrOverride?.get(1) ?: pctToHp(state.uHp.getOrElse(1) { 0 }, myTeam[1].maxHp)
        var myHp2 = stateArrOverride?.get(2) ?: pctToHp(state.uHp.getOrElse(2) { 0 }, myTeam[2].maxHp)
        var oppHp0 = stateArrOverride?.get(3) ?: pctToHp(state.oHp.getOrElse(0) { 0 }, oppTeam[0].maxHp)
        var oppHp1 = stateArrOverride?.get(4) ?: pctToHp(state.oHp.getOrElse(1) { 0 }, oppTeam[1].maxHp)
        var oppHp2 = stateArrOverride?.get(5) ?: pctToHp(state.oHp.getOrElse(2) { 0 }, oppTeam[2].maxHp)

        var myEn0 = stateArrOverride?.get(6) ?: state.uE.getOrElse(0) { 0 }.coerceIn(0, 100)
        var myEn1 = stateArrOverride?.get(7) ?: state.uE.getOrElse(1) { 0 }.coerceIn(0, 100)
        var myEn2 = stateArrOverride?.get(8) ?: state.uE.getOrElse(2) { 0 }.coerceIn(0, 100)
        var oppEn0 = stateArrOverride?.get(9) ?: state.oE.getOrElse(0) { 0 }.coerceIn(0, 100)
        var oppEn1 = stateArrOverride?.get(10) ?: state.oE.getOrElse(1) { 0 }.coerceIn(0, 100)
        var oppEn2 = stateArrOverride?.get(11) ?: state.oE.getOrElse(2) { 0 }.coerceIn(0, 100)

        var myAct = stateArrOverride?.get(12) ?: state.uIdx.coerceIn(0, 2)
        var oppAct = stateArrOverride?.get(13) ?: state.oIdx.coerceIn(0, 2)
        var myAtkStg = stateArrOverride?.get(14) ?: state.uAtkStg.getOrElse(myAct) { 0 }.coerceIn(-4, 4)
        var myDefStg = stateArrOverride?.get(15) ?: state.uDefStg.getOrElse(myAct) { 0 }.coerceIn(-4, 4)
        var oppAtkStg = stateArrOverride?.get(16) ?: state.oAtkStg.getOrElse(oppAct) { 0 }.coerceIn(-4, 4)
        var oppDefStg = stateArrOverride?.get(17) ?: state.oDefStg.getOrElse(oppAct) { 0 }.coerceIn(-4, 4)

        var myShields = stateArrOverride?.get(18) ?: state.uSh.coerceIn(0, 2)
        var oppShields = stateArrOverride?.get(19) ?: state.oSh.coerceIn(0, 2)
        var mySwapCd = stateArrOverride?.get(20) ?: (state.uSwSec * 2).coerceIn(0, SWAP_LOCK_TURNS)
        var oppSwapCd = stateArrOverride?.get(21) ?: (state.oSwSec * 2).coerceIn(0, SWAP_LOCK_TURNS)
        var myFastCd = stateArrOverride?.get(22) ?: state.uCd.coerceIn(0, 4)
        var oppFastCd = stateArrOverride?.get(23) ?: state.oCd.coerceIn(0, 4)
        var myHangry = if (stateArrOverride != null && stateArrOverride.size > 24) {
            stateArrOverride[24]
        } else if (state.uMorpekoHangry) 1 else 0
        var oppHangry = if (stateArrOverride != null && stateArrOverride.size > 25) {
            stateArrOverride[25]
        } else if (state.oMorpekoHangry) 1 else 0

        fun getMyHp(i: Int): Int = when (i) { 0 -> myHp0; 1 -> myHp1; else -> myHp2 }
        fun getOppHp(i: Int): Int = when (i) { 0 -> oppHp0; 1 -> oppHp1; else -> oppHp2 }
        fun getMyEn(i: Int): Int = when (i) { 0 -> myEn0; 1 -> myEn1; else -> myEn2 }
        fun getOppEn(i: Int): Int = when (i) { 0 -> oppEn0; 1 -> oppEn1; else -> oppEn2 }

        if (getMyHp(myAct) <= 0) {
            for (i in 0..2) if (getMyHp(i) > 0) { myAct = i; myHangry = 0; break }
        }
        if (getOppHp(oppAct) <= 0) {
            for (i in 0..2) if (getOppHp(i) > 0) { oppAct = i; oppHangry = 0; break }
        }

        val samples: MutableList<MidBattleRolloutSample> = ArrayList(20)
        val milestones: MutableList<SimMilestone> = ArrayList(12)
        var endgameLogged = false
        var uEnergyHighLogged = false
        var oEnergyHighLogged = false
        var chargedThrowsTotal = 0
        val maxRelTurns = (SIM_TURN_CAP - floor(baseStartSec * 1.4).toInt()).coerceIn(24, SIM_TURN_CAP)
        val oppSuboptimal = defenseMode == "empirical_suboptimal"

        fun pushMilestone(m: SimMilestone) {
            if (!captureTrace) return
            if (m.kind == "ENDGAME_1V1") {
                if (!endgameLogged && milestones.size < 12) {
                    milestones.add(m)
                    endgameLogged = true
                }
                return
            }
            if (milestones.size < 11) milestones.add(m)
        }

        if (captureTrace) {
            samples.add(
                MidBattleRolloutSample(
                    stepTurn = 0,
                    prob = computeFastIntermediateWinProbZeroGc(
                        myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2,
                        myEn0, myEn1, myEn2, oppEn0, oppEn1, oppEn2, myShields, oppShields, myAct, oppAct
                    )
                )
            )
        }

        var endTurn = 0
        val midScratch = midScratchTl.get()!!
        val midCmpScratch = midCmpScratchTl.get()!!

        for (turn in 0 until maxRelTurns) {
            endTurn = turn
            if (myFastCd > 0) myFastCd--
            if (oppFastCd > 0) oppFastCd--
            if (mySwapCd > 0) mySwapCd--
            if (oppSwapCd > 0) oppSwapCd--

            if (getMyHp(myAct) <= 0) {
                val oppCur = oppTeam[oppAct]
                val oppHpCur = getOppHp(oppAct)
                var bestIdx = -1
                var bestScore = -1.0
                for (i in 0..2) {
                    val hp = getMyHp(i)
                    if (hp > 0) {
                        val sc = scoreHeadToHeadZeroGc(myTeam[i], oppCur, hp, max(1, oppHpCur))
                        if (sc > bestScore) { bestScore = sc; bestIdx = i }
                    }
                }
                if (bestIdx < 0) break
                myAct = bestIdx
                myAtkStg = 0
                myDefStg = 0
                myFastCd = 0
                myHangry = 0
            }

            if (getOppHp(oppAct) <= 0) {
                val myCur = myTeam[myAct]
                val myHpCur = getMyHp(myAct)
                var bestIdx = -1
                var bestScore = -1.0
                for (i in 0..2) {
                    val hp = getOppHp(i)
                    if (hp > 0) {
                        val sc = scoreHeadToHeadZeroGc(oppTeam[i], myCur, hp, max(1, myHpCur))
                        if (sc > bestScore) { bestScore = sc; bestIdx = i }
                    }
                }
                if (bestIdx < 0) break
                oppAct = bestIdx
                oppAtkStg = 0
                oppDefStg = 0
                oppFastCd = 0
                oppHangry = 0
            }

            val myAliveNow = (if (myHp0 > 0) 1 else 0) + (if (myHp1 > 0) 1 else 0) + (if (myHp2 > 0) 1 else 0)
            val oppAliveNow = (if (oppHp0 > 0) 1 else 0) + (if (oppHp1 > 0) 1 else 0) + (if (oppHp2 > 0) 1 else 0)
            if (captureTrace && myAliveNow == 1 && oppAliveNow == 1 && !endgameLogged) {
                pushMilestone(
                    SimMilestone(
                        turnOffset = turn,
                        estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                        kind = "ENDGAME_1V1",
                        actor = "user",
                        subject = myTeam[myAct].name,
                        target = oppTeam[oppAct].name,
                        moveName = "",
                        subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myTeam[myAct].maxHp)).roundToInt(),
                        targetHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppTeam[oppAct].maxHp)).roundToInt(),
                        uShieldsLeft = myShields,
                        oShieldsLeft = oppShields,
                        energyStat = getMyEn(myAct),
                        lockSec = 0
                    )
                )
            }

            if (oppSwapCd == 0 && oppAliveNow >= 2 && turn > 1) {
                val oppCur = oppTeam[oppAct]
                val myCur = myTeam[myAct]
                val oppHpCur = getOppHp(oppAct)
                val myHpCur = getMyHp(myAct)
                val curOppScore = scoreHeadToHeadZeroGc(oppCur, myCur, oppHpCur, myHpCur)
                var bestAltIdx = -1
                var bestAltScore = curOppScore
                for (i in 0..2) {
                    if (i == oppAct) continue
                    val hp = getOppHp(i)
                    if (hp * 4 < oppTeam[i].maxHp) continue
                    val sc = scoreHeadToHeadZeroGc(oppTeam[i], myCur, hp, myHpCur)
                    if (sc > bestAltScore) { bestAltScore = sc; bestAltIdx = i }
                }
                if (bestAltIdx >= 0 && curOppScore < 430.0 && bestAltScore >= curOppScore + 105.0) {
                    oppAct = bestAltIdx
                    oppSwapCd = SWAP_LOCK_TURNS
                    oppAtkStg = 0
                    oppDefStg = 0
                    oppFastCd = 0
                    oppHangry = 0
                    pushMilestone(
                        SimMilestone(
                            turnOffset = turn,
                            estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                            kind = "SWAP_LOCK",
                            actor = "opp",
                            subject = oppTeam[oppAct].name,
                            target = myCur.name,
                            moveName = "",
                            subjectHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppTeam[oppAct].maxHp)).roundToInt(),
                            targetHpPct = ((myHpCur * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                            uShieldsLeft = myShields,
                            oShieldsLeft = oppShields,
                            energyStat = getOppEn(oppAct),
                            lockSec = 45
                        )
                    )
                    continue
                }
            }

            if (mySwapCd == 0 && myAliveNow >= 2 && turn > 1) {
                val myCur = myTeam[myAct]
                val oppCur = oppTeam[oppAct]
                val myHpCur = getMyHp(myAct)
                val oppHpCur = getOppHp(oppAct)
                val curMyScore = scoreHeadToHeadZeroGc(myCur, oppCur, myHpCur, oppHpCur)
                var bestAltIdx = -1
                var bestAltScore = curMyScore
                for (i in 0..2) {
                    if (i == myAct) continue
                    val hp = getMyHp(i)
                    if (hp * 4 < myTeam[i].maxHp) continue
                    val sc = scoreHeadToHeadZeroGc(myTeam[i], oppCur, hp, oppHpCur)
                    if (sc > bestAltScore) { bestAltScore = sc; bestAltIdx = i }
                }
                if (bestAltIdx >= 0 && curMyScore < 430.0 && bestAltScore >= curMyScore + 105.0) {
                    myAct = bestAltIdx
                    mySwapCd = SWAP_LOCK_TURNS
                    myAtkStg = 0
                    myDefStg = 0
                    myFastCd = 0
                    myHangry = 0
                    pushMilestone(
                        SimMilestone(
                            turnOffset = turn,
                            estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                            kind = "SWAP_LOCK",
                            actor = "user",
                            subject = myTeam[myAct].name,
                            target = oppCur.name,
                            moveName = "",
                            subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myTeam[myAct].maxHp)).roundToInt(),
                            targetHpPct = ((oppHpCur * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                            uShieldsLeft = myShields,
                            oShieldsLeft = oppShields,
                            energyStat = getMyEn(myAct),
                            lockSec = 45
                        )
                    )
                    continue
                }
            }

            val myCur = myTeam[myAct]
            val oppCur = oppTeam[oppAct]
            val myHpCur = getMyHp(myAct)
            val oppHpCur = getOppHp(oppAct)
            val myEnCur = getMyEn(myAct)
            val oppEnCur = getOppEn(oppAct)

            val myChoice = if (myFastCd == 0) {
                selectMoveZeroGc(myCur, oppCur, myEnCur, myHpCur, myAtkStg, oppDefStg, oppHpCur, oppShields, priors, oppAliveNow == 1, myHangry)
            } else -1 to -1
            val oppChoice = if (oppFastCd == 0) {
                selectMoveZeroGc(oppCur, myCur, oppEnCur, oppHpCur, oppAtkStg, myDefStg, myHpCur, myShields, priors, myAliveNow == 1, oppHangry)
            } else -1 to -1

            var myReadyMove = myChoice.first
            val oppReadyMove = oppChoice.first

            if (myReadyMove >= 0 && oppShields == 0 && oppAliveNow > 1) {
                val eff = OverlayService.getTypeEffectivenessStatic(myCur.fastType, oppCur.types)
                val fDmg = fastDamageScalar(myCur, oppCur, myAtkStg, oppDefStg, eff)
                if (fDmg * 2 >= oppHpCur && myEnCur < 88 && oppEnCur < 35) {
                    myReadyMove = -1
                }
            }

            val bothFire = myReadyMove >= 0 && oppReadyMove >= 0
            val myCmpAtk = myCur.cmpAtk
            val oppCmpAtk = oppCur.cmpAtk
            val isCmpTie = bothFire && kotlin.math.abs(myCmpAtk - oppCmpAtk) <= 0.15

            if (!captureTrace && branchDepth == 0 && isCmpTie && cmpOrderOverride == 0) {
                midCmpScratch[0] = myHp0; midCmpScratch[1] = myHp1; midCmpScratch[2] = myHp2
                midCmpScratch[3] = oppHp0; midCmpScratch[4] = oppHp1; midCmpScratch[5] = oppHp2
                midCmpScratch[6] = myEn0; midCmpScratch[7] = myEn1; midCmpScratch[8] = myEn2
                midCmpScratch[9] = oppEn0; midCmpScratch[10] = oppEn1; midCmpScratch[11] = oppEn2
                midCmpScratch[12] = myAct; midCmpScratch[13] = oppAct
                midCmpScratch[14] = myAtkStg; midCmpScratch[15] = myDefStg
                midCmpScratch[16] = oppAtkStg; midCmpScratch[17] = oppDefStg
                midCmpScratch[18] = myShields; midCmpScratch[19] = oppShields
                midCmpScratch[20] = mySwapCd; midCmpScratch[21] = oppSwapCd
                midCmpScratch[22] = myFastCd; midCmpScratch[23] = oppFastCd
                midCmpScratch[24] = myHangry; midCmpScratch[25] = oppHangry
                val aRes = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 1, midCmpScratch)
                val bRes = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, -1, midCmpScratch)
                val avgP = ((0.5 * aRes.terminalWinProb + 0.5 * bRes.terminalWinProb) * 10000.0).roundToInt() / 10000.0
                return aRes.copy(terminalWinProb = avgP)
            }

            val myWinsCmp = if (cmpOrderOverride > 0) true else if (cmpOrderOverride < 0) false else if (isCmpTie) true else myCmpAtk > oppCmpAtk

            fun executeMyCharged(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): MidBattleFullRolloutResult? {
                val m = myReadyMove
                val cost = myCur.cMoveCost[m]
                when (myAct) {
                    0 -> myEn0 = max(0, myEn0 - cost)
                    1 -> myEn1 = max(0, myEn1 - cost)
                    else -> myEn2 = max(0, myEn2 - cost)
                }
                chargedThrowsTotal++
                val dmg = if (recomputeDmg) {
                    val mEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(myCur, m, myHangry), oppCur.types)
                    chargedDamageScalar(myCur, oppCur, m, myAtkStg, oppDefStg, mEff)
                } else myChoice.second
                val curOppHp = getOppHp(oppAct)
                val curOppEn = getOppEn(oppAct)
                val isMoveStab = myCur.cMoveTypeMult[m] > 1.05
                val willOppShield = if (defenseMode == "strict_minimax") {
                    shouldShieldStrictMinimaxZeroGc(dmg, curOppHp, oppCur.maxHp, oppShields, curOppEn, oppCur, getMyEn(myAct) + cost)
                } else {
                    shouldShieldLogisticZeroGc(dmg, curOppHp, oppCur.maxHp, oppShields, cost, curOppEn, priors, oppSuboptimal, isMoveStab)
                }
                val mvName = myCur.cMoveNames.getOrElse(m) { "" }.ifBlank { myCur.cMoveTypes[m] }
                if (willOppShield) {
                    oppShields--
                    when (oppAct) {
                        0 -> oppHp0 = max(0, oppHp0 - 1)
                        1 -> oppHp1 = max(0, oppHp1 - 1)
                        else -> oppHp2 = max(0, oppHp2 - 1)
                    }
                    pushMilestone(
                        SimMilestone(
                            turnOffset = turn,
                            estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                            kind = "SHIELD_USE",
                            actor = "opp",
                            subject = oppCur.name,
                            target = myCur.name,
                            moveName = mvName,
                            subjectHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                            targetHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                            uShieldsLeft = myShields,
                            oShieldsLeft = oppShields,
                            energyStat = cost,
                            lockSec = 0
                        )
                    )
                } else {
                    val hadShBefore = oppShields > 0
                    val hpBefore = curOppHp
                    val newOppHp = max(0, curOppHp - dmg)
                    when (oppAct) {
                        0 -> oppHp0 = newOppHp
                        1 -> oppHp1 = newOppHp
                        else -> oppHp2 = newOppHp
                    }
                    if (newOppHp == 0) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "KO_EVENT",
                                actor = "user",
                                subject = myCur.name,
                                target = oppCur.name,
                                moveName = mvName,
                                subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                targetHpPct = 0,
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = getMyEn(myAct),
                                lockSec = 0
                            )
                        )
                    } else if (hadShBefore && dmg * 4 >= hpBefore) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "SHIELD_SAVE",
                                actor = "opp",
                                subject = oppCur.name,
                                target = myCur.name,
                                moveName = mvName,
                                subjectHpPct = ((newOppHp * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                targetHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = cost,
                                lockSec = 0
                            )
                        )
                    }
                }
                if (myCur.isMorpeko) myHangry = myHangry xor 1
                val bChance = myCur.cBuffChance[m]
                if (bChance > 0.0) {
                    if (bChance >= 0.99) {
                        myAtkStg = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                        oppAtkStg = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                    } else if (!captureTrace && branchDepth == 0 && allowTurnAdvanceBranch) {
                        midScratch[0] = myHp0; midScratch[1] = myHp1; midScratch[2] = myHp2
                        midScratch[3] = oppHp0; midScratch[4] = oppHp1; midScratch[5] = oppHp2
                        midScratch[6] = myEn0; midScratch[7] = myEn1; midScratch[8] = myEn2
                        midScratch[9] = oppEn0; midScratch[10] = oppEn1; midScratch[11] = oppEn2
                        midScratch[12] = myAct; midScratch[13] = oppAct
                        midScratch[14] = myAtkStg; midScratch[15] = myDefStg
                        midScratch[16] = oppAtkStg; midScratch[17] = oppDefStg
                        midScratch[18] = myShields; midScratch[19] = oppShields
                        midScratch[20] = mySwapCd; midScratch[21] = oppSwapCd
                        midScratch[22] = 1; midScratch[23] = oppFastCd
                        midScratch[24] = myHangry; midScratch[25] = oppHangry
                        val noProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midScratch)
                        midScratch[14] = (myAtkStg + myCur.cSelfAtk[m]).coerceIn(-4, 4)
                        midScratch[15] = (myDefStg + myCur.cSelfDef[m]).coerceIn(-4, 4)
                        midScratch[16] = (oppAtkStg + myCur.cOppAtk[m]).coerceIn(-4, 4)
                        midScratch[17] = (oppDefStg + myCur.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midScratch)
                        val avgP = ((bChance * withProc.terminalWinProb + (1.0 - bChance) * noProc.terminalWinProb) * 10000.0).roundToInt() / 10000.0
                        return noProc.copy(terminalWinProb = avgP)
                    }
                }
                myFastCd = 1
                return null
            }

            fun executeOppCharged(recomputeDmg: Boolean = false, allowTurnAdvanceBranch: Boolean = true): MidBattleFullRolloutResult? {
                val m = oppReadyMove
                val cost = oppCur.cMoveCost[m]
                when (oppAct) {
                    0 -> oppEn0 = max(0, oppEn0 - cost)
                    1 -> oppEn1 = max(0, oppEn1 - cost)
                    else -> oppEn2 = max(0, oppEn2 - cost)
                }
                chargedThrowsTotal++
                val dmg = if (recomputeDmg) {
                    val oEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(oppCur, m, oppHangry), myCur.types)
                    chargedDamageScalar(oppCur, myCur, m, oppAtkStg, myDefStg, oEff)
                } else oppChoice.second
                val curMyHp = getMyHp(myAct)
                val curMyEn = getMyEn(myAct)
                val willMyShield = shouldShieldStrictMinimaxZeroGc(dmg, curMyHp, myCur.maxHp, myShields, curMyEn, myCur, getOppEn(oppAct) + cost)
                val mvName = oppCur.cMoveNames.getOrElse(m) { "" }.ifBlank { oppCur.cMoveTypes[m] }
                if (willMyShield) {
                    myShields--
                    when (myAct) {
                        0 -> myHp0 = max(0, myHp0 - 1)
                        1 -> myHp1 = max(0, myHp1 - 1)
                        else -> myHp2 = max(0, myHp2 - 1)
                    }
                    pushMilestone(
                        SimMilestone(
                            turnOffset = turn,
                            estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                            kind = "SHIELD_USE",
                            actor = "user",
                            subject = myCur.name,
                            target = oppCur.name,
                            moveName = mvName,
                            subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                            targetHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                            uShieldsLeft = myShields,
                            oShieldsLeft = oppShields,
                            energyStat = cost,
                            lockSec = 0
                        )
                    )
                } else {
                    val hadShBefore = myShields > 0
                    val hpBefore = curMyHp
                    val newMyHp = max(0, curMyHp - dmg)
                    when (myAct) {
                        0 -> myHp0 = newMyHp
                        1 -> myHp1 = newMyHp
                        else -> myHp2 = newMyHp
                    }
                    if (newMyHp == 0) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "KO_EVENT",
                                actor = "opp",
                                subject = oppCur.name,
                                target = myCur.name,
                                moveName = mvName,
                                subjectHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                targetHpPct = 0,
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = getOppEn(oppAct),
                                lockSec = 0
                            )
                        )
                    } else if (hadShBefore && dmg * 4 >= hpBefore) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "SHIELD_SAVE",
                                actor = "user",
                                subject = myCur.name,
                                target = oppCur.name,
                                moveName = mvName,
                                subjectHpPct = ((newMyHp * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                targetHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = cost,
                                lockSec = 0
                            )
                        )
                    }
                }
                if (oppCur.isMorpeko) oppHangry = oppHangry xor 1
                val oChance = oppCur.cBuffChance[m]
                if (oChance > 0.0) {
                    if (oChance >= 0.99) {
                        oppAtkStg = (oppAtkStg + oppCur.cSelfAtk[m]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + oppCur.cSelfDef[m]).coerceIn(-4, 4)
                        myAtkStg = (myAtkStg + oppCur.cOppAtk[m]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + oppCur.cOppDef[m]).coerceIn(-4, 4)
                    } else if (!captureTrace && branchDepth == 0 && allowTurnAdvanceBranch) {
                        midScratch[0] = myHp0; midScratch[1] = myHp1; midScratch[2] = myHp2
                        midScratch[3] = oppHp0; midScratch[4] = oppHp1; midScratch[5] = oppHp2
                        midScratch[6] = myEn0; midScratch[7] = myEn1; midScratch[8] = myEn2
                        midScratch[9] = oppEn0; midScratch[10] = oppEn1; midScratch[11] = oppEn2
                        midScratch[12] = myAct; midScratch[13] = oppAct
                        midScratch[14] = myAtkStg; midScratch[15] = myDefStg
                        midScratch[16] = oppAtkStg; midScratch[17] = oppDefStg
                        midScratch[18] = myShields; midScratch[19] = oppShields
                        midScratch[20] = mySwapCd; midScratch[21] = oppSwapCd
                        midScratch[22] = myFastCd; midScratch[23] = 1
                        midScratch[24] = myHangry; midScratch[25] = oppHangry
                        val noProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midScratch)
                        midScratch[16] = (oppAtkStg + oppCur.cSelfAtk[m]).coerceIn(-4, 4)
                        midScratch[17] = (oppDefStg + oppCur.cSelfDef[m]).coerceIn(-4, 4)
                        midScratch[14] = (myAtkStg + oppCur.cOppAtk[m]).coerceIn(-4, 4)
                        midScratch[15] = (myDefStg + oppCur.cOppDef[m]).coerceIn(-4, 4)
                        val withProc = rollout3v3FromStateZeroGc(myTeam, oppTeam, state, defenseMode, priors, false, baseStartSec + turn * 0.5, 1, 0, midScratch)
                        val avgP = ((oChance * withProc.terminalWinProb + (1.0 - oChance) * noProc.terminalWinProb) * 10000.0).roundToInt() / 10000.0
                        return noProc.copy(terminalWinProb = avgP)
                    }
                }
                oppFastCd = 1
                return null
            }

            if (bothFire) {
                if (myWinsCmp) {
                    executeMyCharged(recomputeDmg = false, allowTurnAdvanceBranch = false)?.let { return it }
                    if (getOppHp(oppAct) > 0) executeOppCharged(recomputeDmg = true, allowTurnAdvanceBranch = true)?.let { return it }
                } else {
                    executeOppCharged(recomputeDmg = false, allowTurnAdvanceBranch = false)?.let { return it }
                    if (getMyHp(myAct) > 0) executeMyCharged(recomputeDmg = true, allowTurnAdvanceBranch = true)?.let { return it }
                }
            } else if (myReadyMove >= 0) {
                executeMyCharged()?.let { return it }
            } else if (oppReadyMove >= 0) {
                executeOppCharged()?.let { return it }
            } else {
                if (myFastCd == 0) {
                    val eff = OverlayService.getTypeEffectivenessStatic(myCur.fastType, oppCur.types)
                    val fDmg = fastDamageScalar(myCur, oppCur, myAtkStg, oppDefStg, eff)
                    val newOppHp = max(0, getOppHp(oppAct) - fDmg)
                    when (oppAct) {
                        0 -> oppHp0 = newOppHp
                        1 -> oppHp1 = newOppHp
                        else -> oppHp2 = newOppHp
                    }
                    val newEn = min(100, getMyEn(myAct) + myCur.fastEnergyGain)
                    when (myAct) {
                        0 -> myEn0 = newEn
                        1 -> myEn1 = newEn
                        else -> myEn2 = newEn
                    }
                    myFastCd = myCur.fastTurns
                    if (newOppHp == 0) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "KO_EVENT",
                                actor = "user",
                                subject = myCur.name,
                                target = oppCur.name,
                                moveName = "Fast Move",
                                subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                targetHpPct = 0,
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = newEn,
                                lockSec = 0
                            )
                        )
                    } else if (!uEnergyHighLogged && newEn >= 75) {
                        uEnergyHighLogged = true
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "ENERGY_THRESHOLD",
                                actor = "user",
                                subject = myCur.name,
                                target = oppCur.name,
                                moveName = "",
                                subjectHpPct = ((getMyHp(myAct) * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                targetHpPct = ((newOppHp * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = newEn,
                                lockSec = 0
                            )
                        )
                    }
                }
                if (oppFastCd == 0) {
                    val eff = OverlayService.getTypeEffectivenessStatic(oppCur.fastType, myCur.types)
                    val fDmg = fastDamageScalar(oppCur, myCur, oppAtkStg, myDefStg, eff)
                    val newMyHp = max(0, getMyHp(myAct) - fDmg)
                    when (myAct) {
                        0 -> myHp0 = newMyHp
                        1 -> myHp1 = newMyHp
                        else -> myHp2 = newMyHp
                    }
                    val newEn = min(100, getOppEn(oppAct) + oppCur.fastEnergyGain)
                    when (oppAct) {
                        0 -> oppEn0 = newEn
                        1 -> oppEn1 = newEn
                        else -> oppEn2 = newEn
                    }
                    oppFastCd = oppCur.fastTurns
                    if (newMyHp == 0) {
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "KO_EVENT",
                                actor = "opp",
                                subject = oppCur.name,
                                target = myCur.name,
                                moveName = "Fast Move",
                                subjectHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                targetHpPct = 0,
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = newEn,
                                lockSec = 0
                            )
                        )
                    } else if (!oEnergyHighLogged && newEn >= 75) {
                        oEnergyHighLogged = true
                        pushMilestone(
                            SimMilestone(
                                turnOffset = turn,
                                estSec = buildMidMilestoneEstSec(turn, baseStartSec, chargedThrowsTotal),
                                kind = "ENERGY_THRESHOLD",
                                actor = "opp",
                                subject = oppCur.name,
                                target = myCur.name,
                                moveName = "",
                                subjectHpPct = ((getOppHp(oppAct) * 100.0) / max(1, oppCur.maxHp)).roundToInt(),
                                targetHpPct = ((newMyHp * 100.0) / max(1, myCur.maxHp)).roundToInt(),
                                uShieldsLeft = myShields,
                                oShieldsLeft = oppShields,
                                energyStat = newEn,
                                lockSec = 0
                            )
                        )
                    }
                }
            }

            if (captureTrace && turn > 0 && turn % 8 == 0 && samples.size < 18) {
                samples.add(
                    MidBattleRolloutSample(
                        stepTurn = turn,
                        prob = computeFastIntermediateWinProbZeroGc(
                            myTeam, oppTeam, myHp0, myHp1, myHp2, oppHp0, oppHp1, oppHp2,
                            myEn0, myEn1, myEn2, oppEn0, oppEn1, oppEn2, myShields, oppShields, myAct, oppAct
                        )
                    )
                )
            }

            val myRem = (if (myHp0 > 0) 1 else 0) + (if (myHp1 > 0) 1 else 0) + (if (myHp2 > 0) 1 else 0)
            val oppRem = (if (oppHp0 > 0) 1 else 0) + (if (oppHp1 > 0) 1 else 0) + (if (oppHp2 > 0) 1 else 0)
            if (myRem == 0 || oppRem == 0) break
        }

        val myAliveEnd = (if (myHp0 > 0) 1 else 0) + (if (myHp1 > 0) 1 else 0) + (if (myHp2 > 0) 1 else 0)
        val oppAliveEnd = (if (oppHp0 > 0) 1 else 0) + (if (oppHp1 > 0) 1 else 0) + (if (oppHp2 > 0) 1 else 0)
        val myFracEnd = (myHp0.toDouble() / max(1, myTeam[0].maxHp) +
            myHp1.toDouble() / max(1, myTeam[1].maxHp) +
            myHp2.toDouble() / max(1, myTeam[2].maxHp)) / 3.0
        val oppFracEnd = (oppHp0.toDouble() / max(1, oppTeam[0].maxHp) +
            oppHp1.toDouble() / max(1, oppTeam[1].maxHp) +
            oppHp2.toDouble() / max(1, oppTeam[2].maxHp)) / 3.0
        val myBankedEnFrac = ((if (myHp0 > 0) myEn0 else 0) + (if (myHp1 > 0) myEn1 else 0) + (if (myHp2 > 0) myEn2 else 0)).toDouble() / 300.0
        val oppBankedEnFrac = ((if (oppHp0 > 0) oppEn0 else 0) + (if (oppHp1 > 0) oppEn1 else 0) + (if (oppHp2 > 0) oppEn2 else 0)).toDouble() / 300.0

        var terminalWinProb = 0.5
        var winnerSide = "tie"
        if (oppAliveEnd == 0 && myAliveEnd > 0) {
            winnerSide = "user"
            val effMargin = 0.035 + 1.15 * myFracEnd + 0.09 * myShields + 0.08 * myBankedEnFrac + 0.04 * (myAliveEnd - 1)
            terminalWinProb = (1.0 / (1.0 + exp(-5.2 * effMargin))).coerceIn(0.53, 0.98)
        } else if (myAliveEnd == 0 && oppAliveEnd > 0) {
            winnerSide = "opp"
            val effMargin = -(0.035 + 1.15 * oppFracEnd + 0.09 * oppShields + 0.08 * oppBankedEnFrac + 0.04 * (oppAliveEnd - 1))
            terminalWinProb = (1.0 / (1.0 + exp(-5.2 * effMargin))).coerceIn(0.02, 0.47)
        } else {
            val diff = (myFracEnd - oppFracEnd) + 0.08 * (myShields - oppShields) + 0.04 * (myAliveEnd - oppAliveEnd)
            terminalWinProb = (1.0 / (1.0 + exp(-4.2 * diff))).coerceIn(0.05, 0.95)
            winnerSide = if (terminalWinProb > 0.52) "user" else if (terminalWinProb < 0.48) "opp" else "tie"
        }
        terminalWinProb = (terminalWinProb * 10000.0).roundToInt() / 10000.0

        if (captureTrace) {
            samples.add(MidBattleRolloutSample(stepTurn = max(1, endTurn), prob = terminalWinProb))
        }

        return MidBattleFullRolloutResult(
            terminalWinProb = terminalWinProb,
            turnCount = max(1, endTurn),
            estFinishSec = buildMidMilestoneEstSec(max(1, endTurn), baseStartSec, chargedThrowsTotal),
            winnerSide = winnerSide,
            finalUHpPct = listOf(
                ((myHp0 * 100.0) / max(1, myTeam[0].maxHp)).roundToInt(),
                ((myHp1 * 100.0) / max(1, myTeam[1].maxHp)).roundToInt(),
                ((myHp2 * 100.0) / max(1, myTeam[2].maxHp)).roundToInt()
            ),
            finalOHpPct = listOf(
                ((oppHp0 * 100.0) / max(1, oppTeam[0].maxHp)).roundToInt(),
                ((oppHp1 * 100.0) / max(1, oppTeam[1].maxHp)).roundToInt(),
                ((oppHp2 * 100.0) / max(1, oppTeam[2].maxHp)).roundToInt()
            ),
            finalUShields = myShields,
            finalOShields = oppShields,
            samples = samples,
            milestones = milestones
        )
    }

    data class Lead0sTimelineChargeNode(
        val turn: Int,
        val fastCount: Int,
        val countLabel: String,
        val moveAbbr: String,
        val dmgPct: Int,
        val isKo: Boolean,
        val wonCmp: Boolean = false,
        val lostCmp: Boolean = false,
        val isGhost: Boolean = false
    )

    data class Lead0sTimelineAltNode(
        val turn: Int,
        val fastCount: Int,
        val countLabel: String,
        val moveAbbr: String,
        val dmgPct: Int,
        val isEffective: Boolean,
        val isGhost: Boolean = false
    )

    data class Lead0sTimelineCmpEvent(
        val turn: Int,
        val winner: String
    )

    data class Lead0sTimelineHpPoint(
        val turn: Double,
        val myHpPct: Int,
        val oppHpPct: Int
    )

    data class Lead0sTimelineResult(
        val oppFastAbbr: String,
        val oppFastTurns: Int,
        val oppFastDpt: Double,
        val oppFastPerHitPct: Double,
        val oppFastHeavy: Boolean,
        val myFastAbbr: String,
        val myFastTurns: Int,
        val myFastDpt: Double,
        val myFastPerHitPct: Double,
        val myFastHeavy: Boolean,
        val cmpStat: String,
        val koTurn: Int,
        val koWinner: String,
        val koBadgeLabel: String,
        val firstRaceMaxTurn: Int,
        val oppFirstTurn: Int,
        val oppFirstCnt: String,
        val oppAltFirstTurn: Int?,
        val myFirstTurn: Int,
        val myFirstCnt: String,
        val cmpFirstTurn: Int?,
        val raceBadgeLabel: String,
        val hpCurve: List<Lead0sTimelineHpPoint>,
        val oppMoves: List<Lead0sTimelineChargeNode>,
        val oppAlts: List<Lead0sTimelineAltNode>,
        val myMoves: List<Lead0sTimelineChargeNode>,
        val cmpEvents: List<Lead0sTimelineCmpEvent>
    )

    fun rollout1v1Lead0sTimelineStatic(
        myLead: PackedCombatant,
        oppLead: PackedCombatant,
        priors: CoachOpponentPriors = DEFAULT_COACH_OPPONENT_PRIORS
    ): Lead0sTimelineResult {
        val myMaxHp = max(1, myLead.maxHp)
        val oppMaxHp = max(1, oppLead.maxHp)
        val myFastTurnsSafe = max(1, myLead.fastTurns)
        val oppFastTurnsSafe = max(1, oppLead.fastTurns)

        val oppFastEff = OverlayService.getTypeEffectivenessStatic(oppLead.fastType, myLead.types)
        val oppFastBaseDmg = fastDamageScalar(oppLead, myLead, 0, 0, oppFastEff)
        val oppFastPerHitPct = ((oppFastBaseDmg.toDouble() / myMaxHp.toDouble()) * 1000.0).roundToInt() / 10.0
        val oppFastDpt = ((oppFastPerHitPct / oppFastTurnsSafe.toDouble()) * 10.0).roundToInt() / 10.0
        val oppFastHeavy = oppFastPerHitPct >= 10.0

        val myFastEff = OverlayService.getTypeEffectivenessStatic(myLead.fastType, oppLead.types)
        val myFastBaseDmg = fastDamageScalar(myLead, oppLead, 0, 0, myFastEff)
        val myFastPerHitPct = ((myFastBaseDmg.toDouble() / oppMaxHp.toDouble()) * 1000.0).roundToInt() / 10.0
        val myFastDpt = ((myFastPerHitPct / myFastTurnsSafe.toDouble()) * 10.0).roundToInt() / 10.0
        val myFastHeavy = myFastPerHitPct >= 10.0

        val oppFastAbbr = OverlayService.abbrMoveInitialsStatic(oppLead.fastMoveName.ifBlank { "Fast" })
        val myFastAbbr = OverlayService.abbrMoveInitialsStatic(myLead.fastMoveName.ifBlank { "Fast" })

        val cmpStat = when {
            kotlin.math.abs(myLead.cmpAtk - oppLead.cmpAtk) <= 0.05 -> "tie"
            myLead.cmpAtk > oppLead.cmpAtk -> "win"
            else -> "loss"
        }

        val validOppMoveIndices: List<Int> = (0..2).filter { idx ->
            oppLead.cMovePower[idx] > 0.0 && oppLead.cMoveCost[idx] in 35..100
        }

        fun classifyOppMove(idx: Int): Pair<Int, Boolean> {
            val eff = OverlayService.getTypeEffectivenessStatic(oppLead.cMoveTypes[idx], myLead.types)
            val rawDmg = chargedDamageScalar(oppLead, myLead, idx, 0, 0, eff)
            val dmgPct = ((rawDmg.toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
            val hasGuaranteedBuff = oppLead.cBuffChance[idx] >= 0.99 &&
                (oppLead.cSelfAtk[idx] > 0 || oppLead.cSelfDef[idx] > 0 || oppLead.cOppAtk[idx] < 0 || oppLead.cOppDef[idx] < 0)
            val isEffective = (eff >= 0.99 && dmgPct >= 25) || hasGuaranteedBuff
            return dmgPct to isEffective
        }

        var myHp = myMaxHp
        var oppHp = oppMaxHp
        var myEn = 0
        var oppEn = 0
        var myAtkStg = 0
        var myDefStg = 0
        var oppAtkStg = 0
        var oppDefStg = 0
        var myFastCd = 0
        var oppFastCd = 0
        var myHangry = 0
        var oppHangry = 0
        var myFastsSinceThrow = 0
        var oppFastsSinceThrow = 0

        var prevMyHpPct = 100
        var prevOppHpPct = 100
        val hpCurve: MutableList<Lead0sTimelineHpPoint> = mutableListOf(Lead0sTimelineHpPoint(0.0, 100, 100))
        val oppMoves: MutableList<Lead0sTimelineChargeNode> = mutableListOf()
        val myMoves: MutableList<Lead0sTimelineChargeNode> = mutableListOf()
        val cmpEvents: MutableList<Lead0sTimelineCmpEvent> = mutableListOf()
        val oppThrownIndices: MutableList<Int> = mutableListOf()
        val oppAltReadyByIdx: LinkedHashMap<Int, MutableList<Pair<Int, Int>>> = linkedMapOf()
        val oppAltCycleTriggered: BooleanArray = BooleanArray(3)

        fun toMyPct(hp: Int): Int = ((max(0, hp).toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(0, prevMyHpPct)
        fun toOppPct(hp: Int): Int = ((max(0, hp).toDouble() / oppMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(0, prevOppHpPct)

        fun appendHpPoint(t: Double, nextMyPct: Int, nextOppPct: Int) {
            val clampedMy = nextMyPct.coerceIn(0, prevMyHpPct)
            val clampedOpp = nextOppPct.coerceIn(0, prevOppHpPct)
            val last = hpCurve.lastOrNull()
            if (last != null && kotlin.math.abs(last.turn - t) < 0.01 && last.myHpPct == clampedMy && last.oppHpPct == clampedOpp) {
                return
            }
            hpCurve.add(Lead0sTimelineHpPoint(t, clampedMy, clampedOpp))
            prevMyHpPct = clampedMy
            prevOppHpPct = clampedOpp
        }

        var endTurn = 1
        for (turn in 0 until SIM_TURN_CAP) {
            endTurn = turn
            if (myHp <= 0 || oppHp <= 0) break

            var myReady = -1
            var myDmg = -1
            if (myFastCd == 0) {
                val p = selectMoveZeroGc(myLead, oppLead, myEn, myHp, myAtkStg, oppDefStg, oppHp, 0, priors, false, myHangry)
                myReady = p.first
                myDmg = p.second
            }

            var oppReady = -1
            var oppDmg = -1
            if (oppFastCd == 0) {
                val p = selectMoveZeroGc(oppLead, myLead, oppEn, oppHp, oppAtkStg, myDefStg, myHp, 0, priors, false, oppHangry)
                oppReady = p.first
                oppDmg = p.second
            }

            if (myReady >= 0 && oppReady < 0 &&
                myFastTurnsSafe != oppFastTurnsSafe && oppFastTurnsSafe > 1 && oppFastCd == 0 &&
                myHp * 4 > myMaxHp && oppHp > myDmg && myEn + myLead.fastEnergyGain <= 100
            ) {
                myReady = -1
            } else if (priors.oppOptimalTimingRate >= 0.55 && oppReady >= 0 && myReady < 0 &&
                oppFastTurnsSafe != myFastTurnsSafe && myFastTurnsSafe > 1 && myFastCd == 0 &&
                oppHp * 4 > oppMaxHp && myHp > oppDmg && oppEn + oppLead.fastEnergyGain <= 100
            ) {
                oppReady = -1
            }

            val bothFire = myReady >= 0 && oppReady >= 0
            if (bothFire) {
                val winner = when (cmpStat) {
                    "win" -> "me"
                    "loss" -> "opp"
                    else -> "tie"
                }
                cmpEvents.add(Lead0sTimelineCmpEvent(turn = max(1, turn), winner = winner))
                val preMyPct = toMyPct(myHp)
                val preOppPct = toOppPct(oppHp)
                appendHpPoint(turn.toDouble(), preMyPct, preOppPct)

                val myMoveIdx = myReady
                val oppMoveIdx = oppReady
                val myPctVal = ((myDmg.toDouble() / oppMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                val oppPctVal = ((oppDmg.toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                val myCnt = max(1, myFastsSinceThrow)
                val oppCnt = max(1, oppFastsSinceThrow)
                val myAbbr = OverlayService.abbrMoveInitialsStatic(myLead.cMoveNames.getOrNull(myMoveIdx).orEmpty())
                val oppAbbr = OverlayService.abbrMoveInitialsStatic(oppLead.cMoveNames.getOrNull(oppMoveIdx).orEmpty())

                fun applyMyOnCmp(won: Boolean, lost: Boolean) {
                    myEn = max(0, myEn - myLead.cMoveCost[myMoveIdx])
                    val effMyDmg = if (!won && myLead.isMorpeko) {
                        val mEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(myLead, myMoveIdx, myHangry), oppLead.types)
                        chargedDamageScalar(myLead, oppLead, myMoveIdx, myAtkStg, oppDefStg, mEff)
                    } else myDmg
                    oppHp = max(0, oppHp - effMyDmg)
                    if (myLead.isMorpeko) myHangry = myHangry xor 1
                    if (myLead.cBuffChance[myMoveIdx] >= 0.99) {
                        myAtkStg = (myAtkStg + myLead.cSelfAtk[myMoveIdx]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + myLead.cSelfDef[myMoveIdx]).coerceIn(-4, 4)
                        oppAtkStg = (oppAtkStg + myLead.cOppAtk[myMoveIdx]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + myLead.cOppDef[myMoveIdx]).coerceIn(-4, 4)
                    }
                    val effMyPct = ((effMyDmg.toDouble() / oppMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                    myFastCd = 1
                    myFastsSinceThrow = 0
                    myMoves.add(
                        Lead0sTimelineChargeNode(
                            turn = max(1, turn),
                            fastCount = myCnt,
                            countLabel = "${myCnt}F",
                            moveAbbr = myAbbr,
                            dmgPct = effMyPct,
                            isKo = oppHp <= 0,
                            wonCmp = won,
                            lostCmp = lost
                        )
                    )
                }

                fun applyOppOnCmp(won: Boolean, lost: Boolean) {
                    oppEn = max(0, oppEn - oppLead.cMoveCost[oppMoveIdx])
                    val effOppDmg = if (!won && oppLead.isMorpeko) {
                        val oEff = OverlayService.getTypeEffectivenessStatic(effectiveChargedMoveType(oppLead, oppMoveIdx, oppHangry), myLead.types)
                        chargedDamageScalar(oppLead, myLead, oppMoveIdx, oppAtkStg, myDefStg, oEff)
                    } else oppDmg
                    myHp = max(0, myHp - effOppDmg)
                    if (oppLead.isMorpeko) oppHangry = oppHangry xor 1
                    if (oppLead.cBuffChance[oppMoveIdx] >= 0.99) {
                        oppAtkStg = (oppAtkStg + oppLead.cSelfAtk[oppMoveIdx]).coerceIn(-4, 4)
                        oppDefStg = (oppDefStg + oppLead.cSelfDef[oppMoveIdx]).coerceIn(-4, 4)
                        myAtkStg = (myAtkStg + oppLead.cOppAtk[oppMoveIdx]).coerceIn(-4, 4)
                        myDefStg = (myDefStg + oppLead.cOppDef[oppMoveIdx]).coerceIn(-4, 4)
                    }
                    val effOppPct = ((effOppDmg.toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                    oppFastCd = 1
                    oppFastsSinceThrow = 0
                    oppAltCycleTriggered.fill(false)
                    oppThrownIndices.add(oppMoveIdx)
                    oppMoves.add(
                        Lead0sTimelineChargeNode(
                            turn = max(1, turn),
                            fastCount = oppCnt,
                            countLabel = "${oppCnt}F",
                            moveAbbr = oppAbbr,
                            dmgPct = effOppPct,
                            isKo = myHp <= 0,
                            wonCmp = won,
                            lostCmp = lost
                        )
                    )
                }

                if (winner != "opp") {
                    applyMyOnCmp(won = (winner == "me"), lost = false)
                    if (oppHp > 0) {
                        applyOppOnCmp(won = false, lost = (winner == "me"))
                    } else {
                        // Still emit losing CMP queued move dimmed for visual CMP clarity
                        oppThrownIndices.add(oppMoveIdx)
                        oppMoves.add(
                            Lead0sTimelineChargeNode(
                                turn = max(1, turn),
                                fastCount = oppCnt,
                                countLabel = "${oppCnt}F",
                                moveAbbr = oppAbbr,
                                dmgPct = oppPctVal,
                                isKo = false,
                                wonCmp = false,
                                lostCmp = true
                            )
                        )
                    }
                } else {
                    applyOppOnCmp(won = true, lost = false)
                    if (myHp > 0) {
                        applyMyOnCmp(won = false, lost = true)
                    } else {
                        myMoves.add(
                            Lead0sTimelineChargeNode(
                                turn = max(1, turn),
                                fastCount = myCnt,
                                countLabel = "${myCnt}F",
                                moveAbbr = myAbbr,
                                dmgPct = myPctVal,
                                isKo = false,
                                wonCmp = false,
                                lostCmp = true
                            )
                        )
                    }
                }
                appendHpPoint(turn.toDouble(), toMyPct(myHp), toOppPct(oppHp))
                if (myHp <= 0 || oppHp <= 0) {
                    endTurn = max(1, turn)
                    break
                }
                continue
            } else if (myReady >= 0) {
                val preMyPct = toMyPct(myHp)
                val preOppPct = toOppPct(oppHp)
                appendHpPoint(turn.toDouble(), preMyPct, preOppPct)
                val m = myReady
                myEn = max(0, myEn - myLead.cMoveCost[m])
                oppHp = max(0, oppHp - myDmg)
                if (myLead.isMorpeko) myHangry = myHangry xor 1
                if (myLead.cBuffChance[m] >= 0.99) {
                    myAtkStg = (myAtkStg + myLead.cSelfAtk[m]).coerceIn(-4, 4)
                    myDefStg = (myDefStg + myLead.cSelfDef[m]).coerceIn(-4, 4)
                    oppAtkStg = (oppAtkStg + myLead.cOppAtk[m]).coerceIn(-4, 4)
                    oppDefStg = (oppDefStg + myLead.cOppDef[m]).coerceIn(-4, 4)
                }
                val cnt = max(1, myFastsSinceThrow)
                val dmgPct = ((myDmg.toDouble() / oppMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                myMoves.add(
                    Lead0sTimelineChargeNode(
                        turn = max(1, turn),
                        fastCount = cnt,
                        countLabel = "${cnt}F",
                        moveAbbr = OverlayService.abbrMoveInitialsStatic(myLead.cMoveNames.getOrNull(m).orEmpty()),
                        dmgPct = dmgPct,
                        isKo = oppHp <= 0
                    )
                )
                myFastCd = 1
                myFastsSinceThrow = 0
                appendHpPoint(turn.toDouble(), toMyPct(myHp), toOppPct(oppHp))
                if (oppHp <= 0) {
                    endTurn = max(1, turn)
                    break
                }
                continue
            } else if (oppReady >= 0) {
                val preMyPct = toMyPct(myHp)
                val preOppPct = toOppPct(oppHp)
                appendHpPoint(turn.toDouble(), preMyPct, preOppPct)
                val m = oppReady
                oppEn = max(0, oppEn - oppLead.cMoveCost[m])
                myHp = max(0, myHp - oppDmg)
                if (oppLead.isMorpeko) oppHangry = oppHangry xor 1
                if (oppLead.cBuffChance[m] >= 0.99) {
                    oppAtkStg = (oppAtkStg + oppLead.cSelfAtk[m]).coerceIn(-4, 4)
                    oppDefStg = (oppDefStg + oppLead.cSelfDef[m]).coerceIn(-4, 4)
                    myAtkStg = (myAtkStg + oppLead.cOppAtk[m]).coerceIn(-4, 4)
                    myDefStg = (myDefStg + oppLead.cOppDef[m]).coerceIn(-4, 4)
                }
                val cnt = max(1, oppFastsSinceThrow)
                val dmgPct = ((oppDmg.toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 160)
                oppThrownIndices.add(m)
                oppMoves.add(
                    Lead0sTimelineChargeNode(
                        turn = max(1, turn),
                        fastCount = cnt,
                        countLabel = "${cnt}F",
                        moveAbbr = OverlayService.abbrMoveInitialsStatic(oppLead.cMoveNames.getOrNull(m).orEmpty()),
                        dmgPct = dmgPct,
                        isKo = myHp <= 0
                    )
                )
                oppFastCd = 1
                oppFastsSinceThrow = 0
                oppAltCycleTriggered.fill(false)
                appendHpPoint(turn.toDouble(), toMyPct(myHp), toOppPct(oppHp))
                if (myHp <= 0) {
                    endTurn = max(1, turn)
                    break
                }
                continue
            }

            if (oppFastCd == 0 && oppFastTurnsSafe >= 4 && oppFastHeavy) {
                appendHpPoint(max(0.0, turn - 0.1), toMyPct(myHp), toOppPct(oppHp))
            }

            if (myFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(myLead.fastType, oppLead.types)
                val fDmg = fastDamageScalar(myLead, oppLead, myAtkStg, oppDefStg, eff)
                oppHp = max(0, oppHp - fDmg)
                myEn = min(100, myEn + myLead.fastEnergyGain)
                myFastsSinceThrow++
                myFastCd = myFastTurnsSafe - 1
            } else {
                myFastCd--
            }

            if (oppFastCd == 0) {
                val eff = OverlayService.getTypeEffectivenessStatic(oppLead.fastType, myLead.types)
                val oDmg = fastDamageScalar(oppLead, myLead, oppAtkStg, myDefStg, eff)
                myHp = max(0, myHp - oDmg)
                oppEn = min(100, oppEn + oppLead.fastEnergyGain)
                oppFastsSinceThrow++
                oppFastCd = oppFastTurnsSafe - 1
                for (altIdx in validOppMoveIndices) {
                    if (!oppAltCycleTriggered[altIdx] && oppEn >= oppLead.cMoveCost[altIdx]) {
                        oppAltCycleTriggered[altIdx] = true
                        val readyT = turn + oppFastTurnsSafe
                        oppAltReadyByIdx.getOrPut(altIdx) { mutableListOf() }.add(readyT to oppFastsSinceThrow)
                    }
                }
            } else {
                oppFastCd--
            }

            if (myHp <= 0 || oppHp <= 0) {
                endTurn = max(1, turn + 1)
                appendHpPoint(endTurn.toDouble(), toMyPct(myHp), toOppPct(oppHp))
                break
            } else if ((oppFastCd == oppFastTurnsSafe - 1 && oppFastTurnsSafe >= 4 && oppFastHeavy) || (turn > 0 && turn % 5 == 0)) {
                appendHpPoint(turn.toDouble(), toMyPct(myHp), toOppPct(oppHp))
            }
        }

        val koTurn = max(1, endTurn)
        appendHpPoint(koTurn.toDouble(), toMyPct(myHp), toOppPct(oppHp))

        val koWinner: String
        val koBadgeLabel: String
        if (myHp > 0 && oppHp <= 0) {
            koWinner = "me"
            val remPct = ((myHp.toDouble() / myMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
            koBadgeLabel = "W ${remPct}%·${myEn}E"
        } else if (oppHp > 0 && myHp <= 0) {
            koWinner = "opp"
            val remPct = ((oppHp.toDouble() / oppMaxHp.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
            koBadgeLabel = "L -${remPct}%·${oppEn}E"
        } else {
            koWinner = "tie"
            koBadgeLabel = "T 0%·0E"
        }

        val primaryOppIdx: Int = oppThrownIndices
            .groupingBy { it }
            .eachCount()
            .maxByOrNull { it.value }
            ?.key
            ?: validOppMoveIndices.maxByOrNull { idx -> classifyOppMove(idx).first }
            ?: 0

        val oppMoveListFinal: MutableList<Lead0sTimelineChargeNode> = oppMoves.toMutableList()
        if (oppMoveListFinal.isEmpty() && validOppMoveIndices.isNotEmpty()) {
            val idx = primaryOppIdx
            val cost = oppLead.cMoveCost[idx]
            val fCnt = kotlin.math.ceil(cost.toDouble() / max(1, oppLead.fastEnergyGain).toDouble()).toInt().coerceAtLeast(1)
            val ghostTurn = fCnt * oppFastTurnsSafe
            val (dmgPct, _) = classifyOppMove(idx)
            oppMoveListFinal.add(
                Lead0sTimelineChargeNode(
                    turn = ghostTurn,
                    fastCount = fCnt,
                    countLabel = "${fCnt}F",
                    moveAbbr = OverlayService.abbrMoveInitialsStatic(oppLead.cMoveNames.getOrNull(idx).orEmpty()),
                    dmgPct = dmgPct,
                    isKo = false,
                    isGhost = true
                )
            )
        }

        val oppAlts: MutableList<Lead0sTimelineAltNode> = mutableListOf()
        val secondaryOppIdx: Int? = validOppMoveIndices.firstOrNull { it != primaryOppIdx }
        if (secondaryOppIdx != null) {
            val (altDmgPct, altEffective) = classifyOppMove(secondaryOppIdx)
            val altAbbr = OverlayService.abbrMoveInitialsStatic(oppLead.cMoveNames.getOrNull(secondaryOppIdx).orEmpty())
            val primaryTurnSet: Set<Int> = oppMoveListFinal.map { it.turn }.toSet()
            val readyEvents = oppAltReadyByIdx[secondaryOppIdx].orEmpty()
                .filter { (t, _) -> t <= koTurn && t !in primaryTurnSet }
                .take(3)
            for ((t, fCnt) in readyEvents) {
                oppAlts.add(
                    Lead0sTimelineAltNode(
                        turn = t,
                        fastCount = fCnt,
                        countLabel = "${fCnt}F",
                        moveAbbr = altAbbr,
                        dmgPct = altDmgPct,
                        isEffective = altEffective,
                        isGhost = false
                    )
                )
            }
            if (oppAlts.isEmpty()) {
                val altCost = oppLead.cMoveCost[secondaryOppIdx]
                val altCnt = kotlin.math.ceil(altCost.toDouble() / max(1, oppLead.fastEnergyGain).toDouble()).toInt().coerceAtLeast(1)
                val altTurn = altCnt * oppFastTurnsSafe
                if (altTurn !in primaryTurnSet) {
                    oppAlts.add(
                        Lead0sTimelineAltNode(
                            turn = altTurn,
                            fastCount = altCnt,
                            countLabel = "${altCnt}F",
                            moveAbbr = altAbbr,
                            dmgPct = altDmgPct,
                            isEffective = altEffective,
                            isGhost = altTurn > koTurn
                        )
                    )
                }
            }
        }

        val cheapestOppIdx = validOppMoveIndices.minByOrNull { oppLead.cMoveCost[it] } ?: primaryOppIdx
        val oppCheapCost = oppLead.cMoveCost.getOrElse(cheapestOppIdx) { 50 }
        val oppCheapCnt = kotlin.math.ceil(oppCheapCost.toDouble() / max(1, oppLead.fastEnergyGain).toDouble()).toInt().coerceAtLeast(1)
        val oppCheapTurn = oppCheapCnt * oppFastTurnsSafe
        val oppFirstPrimary = oppMoveListFinal.firstOrNull()
        val oppFirstTurn = oppFirstPrimary?.turn ?: oppCheapTurn
        val oppFirstCnt = oppFirstPrimary?.countLabel ?: "${oppCheapCnt}F"
        val oppAltFirstTurn = oppAlts.firstOrNull()?.turn ?: (if (oppCheapTurn < oppFirstTurn) oppCheapTurn else null)

        val validMyMoveIndices: List<Int> = (0..2).filter { myLead.cMovePower[it] > 0.0 && myLead.cMoveCost[it] in 35..100 }
        val cheapestMyCost = validMyMoveIndices.minOfOrNull { myLead.cMoveCost[it] } ?: 45
        val myCheapCnt = kotlin.math.ceil(cheapestMyCost.toDouble() / max(1, myLead.fastEnergyGain).toDouble()).toInt().coerceAtLeast(1)
        val myFirstPrimary = myMoves.firstOrNull()
        val myFirstTurn = myFirstPrimary?.turn ?: (myCheapCnt * myFastTurnsSafe)
        val myFirstCnt = myFirstPrimary?.countLabel ?: "${myCheapCnt}F"

        val cmpFirstTurn = cmpEvents.firstOrNull()?.turn ?: (if (myFirstTurn == oppFirstTurn) myFirstTurn else null)
        val deltaRace = oppFirstTurn - myFirstTurn
        val raceBadgeLabel = when {
            deltaRace > 0 -> "ME -${deltaRace}t"
            deltaRace < 0 -> "OPP ${deltaRace}t"
            else -> "CMP"
        }
        val firstRaceMaxTurn = max(oppFirstTurn, myFirstTurn)

        return Lead0sTimelineResult(
            oppFastAbbr = oppFastAbbr,
            oppFastTurns = oppFastTurnsSafe,
            oppFastDpt = oppFastDpt,
            oppFastPerHitPct = oppFastPerHitPct,
            oppFastHeavy = oppFastHeavy,
            myFastAbbr = myFastAbbr,
            myFastTurns = myFastTurnsSafe,
            myFastDpt = myFastDpt,
            myFastPerHitPct = myFastPerHitPct,
            myFastHeavy = myFastHeavy,
            cmpStat = cmpStat,
            koTurn = koTurn,
            koWinner = koWinner,
            koBadgeLabel = koBadgeLabel,
            firstRaceMaxTurn = firstRaceMaxTurn,
            oppFirstTurn = oppFirstTurn,
            oppFirstCnt = oppFirstCnt,
            oppAltFirstTurn = oppAltFirstTurn,
            myFirstTurn = myFirstTurn,
            myFirstCnt = myFirstCnt,
            cmpFirstTurn = cmpFirstTurn,
            raceBadgeLabel = raceBadgeLabel,
            hpCurve = hpCurve,
            oppMoves = oppMoveListFinal,
            oppAlts = oppAlts,
            myMoves = myMoves,
            cmpEvents = cmpEvents
        )
    }
}
