package com.gbl.overlay

import android.content.SharedPreferences
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.SyncBattleLogRecord
import com.gbl.overlay.OverlayService.TeamMember
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * MicroMetaCompleterEngine.kt — v10.20 Micro-Meta Shift Radar, Season Transition Triage,
 * Nemesis Adapter, Pre-Lock Slot Vulnerability Advisor & 2-Stage Top-10 Core Completer (Kotlin)
 *
 * Parity mirror of `src/data/microMetaCompleterEngine.ts`.
 */
object MicroMetaCompleterEngine {

    enum class RadarWindowHours(val hours: Int) {
        H24(24),
        H72(72)
    }

    enum class NemesisWindowDays(val days: Int) {
        D7(7),
        D14(14)
    }

    enum class TargetMetaLensMode {
        SEASON_4TIER,
        MICRO_SHIFT,
        NEMESIS
    }

    enum class RadarSignalConfidence {
        HIGH_SIGNAL,
        EARLY_ROTATION,
        PRIOR_ANCHORED
    }

    enum class CarryoverTriageStatus {
        READY,
        TWEAK_SLOT_OR_MOVE,
        REBALANCE_HIT
    }

    data class MicroMetaSeasonBounds(
        val startMs: Long,
        val endMs: Long
    )

    data class MicroMetaBattleLogInput(
        val id: String = "",
        val timestampMs: Long,
        val league: String = "GREAT LEAGUE",
        val result: String = "",
        val leadMatchup: String = "",
        val opponents: List<String> = emptyList(),
        val userPokemon: List<String> = emptyList(),
        val bmfScore: Double? = null,
        val userElo: Int? = null,
        val presetId: String = ""
    )

    data class MicroMetaSpeciesShiftEntry(
        val name: String,
        val recentPct: Double,
        val basePct: Double,
        val deltaPct: Double,
        val leadRecentPct: Double,
        val leadBasePct: Double,
        val leadDeltaPct: Double
    )

    data class MicroMetaBreakoutCoreEntry(
        val oppA: String,
        val oppB: String,
        val recentPct: Double,
        val basePct: Double,
        val deltaPct: Double
    )

    data class RankedSavedTeamRadarEntry(
        val preset: TeamPreset,
        val baseCoreBr: Int,
        val targetCoreBr: Int,
        val deltaCoreBr: Int,
        val priorSeasonCoreBr: Int?,
        val minSlotTargetBr: Int,
        val weakestSlotIndex: Int,
        val weakestSlotName: String,
        val triageStatus: CarryoverTriageStatus,
        val hasPriorSeasonLogs: Boolean
    )

    data class MicroMetaShiftRadarResult(
        val league: String,
        val windowHours: RadarWindowHours,
        val transitionModeActive: Boolean,
        val isTransitionAutoDefault: Boolean,
        val isSeasonClampedEarly: Boolean,
        val seasonAgeHours: Double,
        val seasonAgeDays: Double,
        val signalConfidence: RadarSignalConfidence,
        val nEffTotal: Double,
        val nPersonalEff: Double,
        val nGblEff: Double,
        val nCrowdEff: Double,
        val recentLeadShares: Map<String, Double>,
        val recentFieldShares: Map<String, Double>,
        val baseLeadShares: Map<String, Double>,
        val baseFieldShares: Map<String, Double>,
        val risingSpecies: List<MicroMetaSpeciesShiftEntry>,
        val fallingSpecies: List<MicroMetaSpeciesShiftEntry>,
        val breakoutCores: List<MicroMetaBreakoutCoreEntry>,
        val rankedPresets: List<RankedSavedTeamRadarEntry>
    )

    data class NemesisThreatEntry(
        val name: String,
        val wins: Int,
        val losses: Int,
        val leadSeen: Int,
        val leadLosses: Int,
        val meanBmf: Int?,
        val shrunkLossRate: Double,
        val severityScore: Double
    )

    data class NemesisLosingCoreEntry(
        val species: List<String>,
        val wins: Int,
        val losses: Int,
        val lossRate: Double
    )

    data class SeasonNemesisProfileResult(
        val league: String,
        val windowDays: NemesisWindowDays,
        val matchedBattlesCount: Int,
        val topNemesisThreats: List<NemesisThreatEntry>,
        val topNemesisLeads: List<NemesisThreatEntry>,
        val losingCores: List<NemesisLosingCoreEntry>
    )

    data class TargetMetaLensResult(
        val mode: TargetMetaLensMode,
        val league: String,
        val windowHours: RadarWindowHours,
        val nemesisWindowDays: NemesisWindowDays,
        val nemesisFocusPct: Int,
        val transitionModeActive: Boolean,
        val label: String,
        val leadShares: Map<String, Double>,
        val fieldShares: Map<String, Double>,
        val baseLeadShares: Map<String, Double>,
        val baseFieldShares: Map<String, Double>,
        val metaTargets: List<TempoSynthesisEngine.MetaTargetWeight>,
        val top25Cores: List<TempoSynthesisEngine.WeightedCoreTarget>,
        val activeNemesisNames: List<String>
    )

    data class ZeroDustCheckSuggestion(
        val kind: String, // "REORDER" | "MOVE_TM"
        val title: String,
        val detail: String,
        val proposedMembers: List<TeamMember>,
        val baselineCoreBr: Int,
        val proposedCoreBr: Int,
        val deltaCoreBr: Int
    )

    data class PreLockThreatDrag(
        val opponent: String,
        val dragBr: Double,
        val roleBr: Int
    )

    data class PreLockSlotImpact(
        val slotIndex: Int,
        val roleLabel: String,
        val member: TeamMember,
        val baseRoleBr: Int,
        val targetRoleBr: Int,
        val deltaRoleBr: Int,
        val impactScore: Double,
        val isMostImpacted: Boolean,
        val recommendedKeep: Boolean,
        val topDragThreats: List<PreLockThreatDrag>
    )

    data class PreLockAdviceResult(
        val league: String,
        val slots: List<PreLockSlotImpact>,
        val mostImpactedSlotIndex: Int,
        val recommendedKeepIndices: List<Int>,
        val triageStatus: CarryoverTriageStatus,
        val zeroDustQuickFix: ZeroDustCheckSuggestion?
    )

    data class CoreCompleterOption(
        val id: String,
        val addedMember: TeamMember,
        val addedSlotRoleIndex: Int,
        val orderedMembers: List<TeamMember>,
        val archetype: String,
        val coreBr: Int,
        val deltaCoreBr: Int?,
        val simEv: Int,
        val deltaSimEv: Int?,
        val simWinPct: Double,
        val deltaVsBestOwnedEv: Int?,
        val isOwned: Boolean,
        val builtPokemonId: String?,
        val isAltMoveset: Boolean,
        val isBestBuddy: Boolean,
        val plusMoveName: String?,
        val synergyNote: String,
        val keyFlips: List<String>
    )

    data class CoreCompleterResult(
        val league: String,
        val targetMode: TargetMetaLensMode,
        val ownedOnly: Boolean,
        val baselineCoreBr: Int?,
        val baselineSimEv: Int?,
        val bestOwnedSimEv: Int?,
        val elapsedMs: Long,
        val options: List<CoreCompleterOption>
    )

    private data class ClampedWindowInfo(
        val effectiveStartMs: Long,
        val effectiveEndMs: Long,
        val seasonAgeMs: Long,
        val seasonAgeHours: Double,
        val seasonAgeDays: Double,
        val isSeasonClampedEarly: Boolean
    )

    private data class StreamDistBundle(
        val nEff: Double,
        val lead: Map<String, Double>,
        val field: Map<String, Double>,
        val cores: Map<String, Double>
    )

    private val ROLE_LABELS_DEFAULT: List<String> = listOf("Lead", "Safe Swap", "Closer")

    fun computeShrinkageWeight(sampleSize: Double, kFactor: Double): Double {
        val n = max(0.0, sampleSize)
        val k = max(1e-6, kFactor)
        return if (n > 0.0) n / (n + k) else 0.0
    }

    private fun clampWindowBounds(
        seasonBounds: MicroMetaSeasonBounds,
        windowMs: Long,
        nowMs: Long
    ): ClampedWindowInfo {
        val sStart = max(0L, seasonBounds.startMs)
        val sEnd = if (seasonBounds.endMs > sStart) seasonBounds.endMs else Long.MAX_VALUE
        val effectiveEndMs = max(sStart, min(nowMs, sEnd))
        val effectiveStartMs = max(sStart, effectiveEndMs - max(1L, windowMs))
        val seasonAgeMs = max(0L, effectiveEndMs - sStart)
        val seasonAgeHours = seasonAgeMs.toDouble() / 3_600_000.0
        val seasonAgeDays = seasonAgeMs.toDouble() / 86_400_000.0
        return ClampedWindowInfo(
            effectiveStartMs = effectiveStartMs,
            effectiveEndMs = effectiveEndMs,
            seasonAgeMs = seasonAgeMs,
            seasonAgeHours = seasonAgeHours,
            seasonAgeDays = seasonAgeDays,
            isSeasonClampedEarly = seasonAgeDays < 14.0
        )
    }

    private fun normalizeDistMap(m: Map<String, Double>): Map<String, Double> {
        var sum = 0.0
        for (v in m.values) if (v > 0.0) sum += v
        if (sum <= 0.0) return emptyMap()
        val out = LinkedHashMap<String, Double>(m.size)
        for ((k, v) in m) {
            if (v > 0.0) out[k] = v / sum
        }
        return out
    }

    private fun buildPvPokePriorDistributions(normLeague: String): StreamDistBundle {
        val species = OverlayService.getTopMetaPoolForLeagueStatic(normLeague).take(100)
        val lead = LinkedHashMap<String, Double>()
        val field = LinkedHashMap<String, Double>()
        var sum = 0.0
        species.forEachIndexed { idx, raw ->
            val canon = OverlayService.canonicalizeMetaPokemonNameStatic(raw, normLeague).ifBlank { raw }
            val w = exp(-0.05 * idx)
            lead[canon] = (lead[canon] ?: 0.0) + w
            field[canon] = (field[canon] ?: 0.0) + w
            sum += w
        }
        val normLead = normalizeDistMap(lead)
        val normField = normalizeDistMap(field)
        val top30 = normField.entries.take(30)
        val cores = LinkedHashMap<String, Double>()
        for (i in top30.indices) {
            for (j in (i + 1) until top30.size) {
                val a = top30[i].key
                val b = top30[j].key
                val key = if (a <= b) "$a||$b" else "$b||$a"
                cores[key] = top30[i].value * top30[j].value
            }
        }
        return StreamDistBundle(0.0, normLead, normField, normalizeDistMap(cores))
    }

    private fun collectSeasonClampedPersonalStream(
        normLeague: String,
        logs: List<MicroMetaBattleLogInput>,
        startMs: Long,
        endMs: Long,
        userElo: Int?
    ): StreamDistBundle {
        val lead = LinkedHashMap<String, Double>()
        val field = LinkedHashMap<String, Double>()
        val cores = LinkedHashMap<String, Double>()
        var nEff = 0.0
        val matching = logs.filter { b ->
            b.opponents.isNotEmpty() &&
                b.timestampMs in startMs..endMs &&
                OverlayService.normalizeLeagueKeyStatic(b.league) == normLeague
        }.sortedByDescending { it.timestampMs }

        matching.forEachIndexed { idx, b ->
            val wRec = exp(-0.05 * idx)
            val wElo = if (userElo != null && b.userElo != null && b.userElo > 300) {
                max(0.2, exp(-0.5 * ((b.userElo - userElo).toDouble() / 350.0).pow(2.0)))
            } else 1.0
            val w = wRec * wElo
            nEff += w
            val opps = b.opponents.take(3)
                .map { OverlayService.canonicalizeMetaPokemonNameStatic(it, normLeague) }
                .filter { it.isNotBlank() && !it.equals("Unknown", true) && !it.startsWith("Waiting", true) }
            opps.firstOrNull()?.let { lSp ->
                lead[lSp] = (lead[lSp] ?: 0.0) + w
            }
            val uniq = opps.distinct()
            for (sp in uniq) {
                field[sp] = (field[sp] ?: 0.0) + w
            }
            for (i in uniq.indices) {
                for (j in (i + 1) until uniq.size) {
                    val key = if (uniq[i] <= uniq[j]) "${uniq[i]}||${uniq[j]}" else "${uniq[j]}||${uniq[i]}"
                    cores[key] = (cores[key] ?: 0.0) + w
                }
            }
        }
        return StreamDistBundle(nEff, normalizeDistMap(lead), normalizeDistMap(field), normalizeDistMap(cores))
    }

    private fun collectSeasonClampedGblSliceStream(
        normLeague: String,
        snapshotsMap: Map<String, GoBattleLogMetaSnapshot>,
        seasonStartMs: Long,
        startMs: Long,
        endMs: Long,
        userElo: Int?
    ): StreamDistBundle {
        val snaps = snapshotsMap.values.filter {
            !it.deleted && OverlayService.normalizeLeagueKeyStatic(it.league) == normLeague
        }
        if (snaps.isEmpty()) return StreamDistBundle(0.0, emptyMap(), emptyMap(), emptyMap())
        val cleanElo = userElo?.takeIf { it in 300..3800 }
        var chosen: List<Pair<GoBattleLogMetaSnapshot, Double>> = emptyList()
        if (cleanElo != null) {
            val ranked = snaps.filter { !it.eloBucket.equals("unranked", true) && it.maxElo > 0 }
            val win = ranked.filter { it.maxElo >= cleanElo - 150 && it.minElo <= cleanElo + 150 }
            val use = if (win.isNotEmpty()) win else ranked.filter { it.maxElo >= cleanElo - 300 && it.minElo <= cleanElo + 300 }
            if (use.isNotEmpty()) {
                chosen = use.map { snap ->
                    val center = (snap.minElo + snap.maxElo) * 0.5
                    val gW = max(0.05, exp(-0.5 * ((center - cleanElo) / 100.0).pow(2.0)))
                    snap to gW
                }
            }
        }
        if (chosen.isEmpty()) chosen = snaps.map { it to 1.0 }

        val lead = LinkedHashMap<String, Double>()
        val field = LinkedHashMap<String, Double>()
        val cores = LinkedHashMap<String, Double>()
        var nEff = 0.0

        for ((snap, w) in chosen) {
            val slices = snap.dailyHistory.filter { sl ->
                if (sl.sampleSize <= 0) return@filter false
                val slEnd = sl.sliceEndMs
                val slStart = if (sl.sliceStartMs > 0L) sl.sliceStartMs else slEnd
                if (seasonStartMs > 0L && slEnd > 0L && slEnd <= seasonStartMs) return@filter false
                if (slEnd > 0L && slEnd < startMs) return@filter false
                if (slStart > 0L && slStart > endMs) return@filter false
                true
            }
            if (slices.isNotEmpty()) {
                for (sl in slices) {
                    val sw = w * sl.sampleSize
                    nEff += sw
                    for ((sp, sh) in sl.leadShares) {
                        val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
                        if (c.isNotBlank() && sh > 0.0) lead[c] = (lead[c] ?: 0.0) + sw * sh
                    }
                    for ((sp, sh) in sl.fieldShares) {
                        val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
                        if (c.isNotBlank() && sh > 0.0) field[c] = (field[c] ?: 0.0) + sw * sh
                    }
                    for (cp in sl.corePairs) {
                        val a = OverlayService.canonicalizeMetaPokemonNameStatic(cp.a, normLeague).ifBlank { cp.a }
                        val b = OverlayService.canonicalizeMetaPokemonNameStatic(cp.b, normLeague).ifBlank { cp.b }
                        if (a.isNotBlank() && b.isNotBlank() && cp.share > 0.0) {
                            val key = if (a <= b) "$a||$b" else "$b||$a"
                            cores[key] = (cores[key] ?: 0.0) + sw * cp.share
                        }
                    }
                }
            } else if (snap.dailyHistory.isEmpty() &&
                max(snap.newestBattleMs, snap.capturedAtMs) >= seasonStartMs &&
                (snap.seasonStartMs == 0L || snap.seasonStartMs >= seasonStartMs - 86_400_000L)
            ) {
                val sw = w * min(80, snap.sampleSizeEstimate) * 0.4
                if (sw > 0.0) {
                    nEff += sw
                    for ((sp, sh) in snap.leadShares) {
                        val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
                        if (c.isNotBlank() && sh > 0.0) lead[c] = (lead[c] ?: 0.0) + sw * sh
                    }
                    for ((sp, sh) in snap.fieldShares) {
                        val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
                        if (c.isNotBlank() && sh > 0.0) field[c] = (field[c] ?: 0.0) + sw * sh
                    }
                }
            }
        }
        return StreamDistBundle(nEff, normalizeDistMap(lead), normalizeDistMap(field), normalizeDistMap(cores))
    }

    private fun collectSeasonClampedCrowdStream(
        normLeague: String,
        crowdSnapshot: OverlayService.Companion.CrowdEloMetaSnapshot?,
        seasonStartMs: Long,
        windowKind: String
    ): StreamDistBundle {
        if (crowdSnapshot == null) return StreamDistBundle(0.0, emptyMap(), emptyMap(), emptyMap())
        if (crowdSnapshot.seasonStartMs > 0L && seasonStartMs > 0L && crowdSnapshot.seasonStartMs + 86_400_000L < seasonStartMs) {
            return StreamDistBundle(0.0, emptyMap(), emptyMap(), emptyMap())
        }
        val winSlice = when (windowKind) {
            "24h" -> crowdSnapshot.windows?.w24h
            "72h" -> crowdSnapshot.windows?.w72h
            else -> crowdSnapshot.windows?.w14d
        } ?: return StreamDistBundle(0.0, emptyMap(), emptyMap(), emptyMap())
        if (winSlice.effectiveSampleSize <= 0.0) return StreamDistBundle(0.0, emptyMap(), emptyMap(), emptyMap())

        val lead = LinkedHashMap<String, Double>()
        val field = LinkedHashMap<String, Double>()
        val cores = LinkedHashMap<String, Double>()
        for ((sp, sh) in winSlice.leadShares) {
            val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
            if (c.isNotBlank() && sh > 0.0) lead[c] = (lead[c] ?: 0.0) + sh
        }
        for ((sp, sh) in winSlice.fieldShares) {
            val c = OverlayService.canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp }
            if (c.isNotBlank() && sh > 0.0) field[c] = (field[c] ?: 0.0) + sh
        }
        for (cp in winSlice.corePairs) {
            val a = OverlayService.canonicalizeMetaPokemonNameStatic(cp.a, normLeague).ifBlank { cp.a }
            val b = OverlayService.canonicalizeMetaPokemonNameStatic(cp.b, normLeague).ifBlank { cp.b }
            if (a.isNotBlank() && b.isNotBlank() && cp.share > 0.0) {
                val key = if (a <= b) "$a||$b" else "$b||$a"
                cores[key] = (cores[key] ?: 0.0) + cp.share
            }
        }
        return StreamDistBundle(
            winSlice.effectiveSampleSize,
            normalizeDistMap(lead),
            normalizeDistMap(field),
            normalizeDistMap(cores)
        )
    }

    private fun fuseEmpiricalMapsWithShrinkage(
        pers: StreamDistBundle,
        gbl: StreamDistBundle,
        crowd: StreamDistBundle,
        prior: StreamDistBundle,
        kPers: Double,
        kGbl: Double,
        kCrowd: Double,
        seasonAgeHours: Double,
        forceEarlyRegularization: Boolean
    ): StreamDistBundle {
        val cPers = computeShrinkageWeight(pers.nEff, kPers)
        val cGbl = computeShrinkageWeight(gbl.nEff, kGbl)
        val cCrowd = computeShrinkageWeight(crowd.nEff, kCrowd)

        val rawPers = 0.50 * cPers
        val rawGbl = 0.30 * cGbl
        val rawCrowd = 0.20 * cCrowd
        val rawSum = rawPers + rawGbl + rawCrowd

        val empConf = min(1.0, cPers * 0.55 + cGbl * 0.30 + cCrowd * 0.25)
        val betaEarly = if (forceEarlyRegularization || seasonAgeHours < 72.0) {
            max(0.25, 1.0 - max(0.0, seasonAgeHours) / 72.0)
        } else 0.0
        val wPrior = min(1.0, max(1.0 - empConf, betaEarly * 0.45))
        val wEmp = max(0.0, 1.0 - wPrior)

        val wP = if (rawSum > 0.0) wEmp * (rawPers / rawSum) else 0.0
        val wG = if (rawSum > 0.0) wEmp * (rawGbl / rawSum) else 0.0
        val wC = if (rawSum > 0.0) wEmp * (rawCrowd / rawSum) else 0.0
        val remPrior = max(0.0, 1.0 - (wP + wG + wC))

        fun mergeMap(
            mP: Map<String, Double>,
            mG: Map<String, Double>,
            mC: Map<String, Double>,
            mPr: Map<String, Double>
        ): Map<String, Double> {
            val keys = LinkedHashSet<String>()
            keys.addAll(mP.keys)
            keys.addAll(mG.keys)
            keys.addAll(mC.keys)
            keys.addAll(mPr.keys)
            val out = LinkedHashMap<String, Double>(keys.size)
            for (k in keys) {
                val valW = wP * (mP[k] ?: 0.0) + wG * (mG[k] ?: 0.0) + wC * (mC[k] ?: 0.0) + remPrior * (mPr[k] ?: 0.0)
                if (valW > 1e-6) out[k] = valW
            }
            return normalizeDistMap(out)
        }

        return StreamDistBundle(
            nEff = pers.nEff + gbl.nEff + crowd.nEff,
            lead = mergeMap(pers.lead, gbl.lead, crowd.lead, prior.lead),
            field = mergeMap(pers.field, gbl.field, crowd.field, prior.field),
            cores = mergeMap(pers.cores, gbl.cores, crowd.cores, prior.cores)
        )
    }

    private fun evalPosWeightedBr(member: TeamMember, oppName: String, league: String): Triple<Double, Double, Double> =
        OverlayService.evaluatePositionWeightedBrStatic(member, oppName, league)

    private fun evaluateTeamCoreAgainstShares(
        members: List<TeamMember>,
        league: String,
        leadShares: Map<String, Double>,
        fieldShares: Map<String, Double>
    ): Pair<Int, List<Int>> {
        val safe = members.take(3)
        if (safe.size < 3) return 500 to listOf(500, 500, 500)
        val topLead = leadShares.entries.sortedByDescending { it.value }.take(30)
        val topField = fieldShares.entries.sortedByDescending { it.value }.take(35)

        var leadSum = 0.0
        var leadW = 0.0
        for ((opp, p) in topLead) {
            leadSum += p * evalPosWeightedBr(safe[0], opp, league).first
            leadW += p
        }
        val s0 = (if (leadW > 0.0) leadSum / leadW else 500.0).roundToInt()

        var swapSum = 0.0
        var closeSum = 0.0
        var machSum = 0.0
        var fW = 0.0
        for ((opp, p) in topField) {
            val pw0 = evalPosWeightedBr(safe[0], opp, league)
            val pw1 = evalPosWeightedBr(safe[1], opp, league)
            val pw2 = evalPosWeightedBr(safe[2], opp, league)
            swapSum += p * pw1.second
            closeSum += p * pw2.third
            machSum += p * max(pw0.first, max(pw1.second, pw2.third))
            fW += p
        }
        val s1 = (if (fW > 0.0) swapSum / fW else 500.0).roundToInt()
        val s2 = (if (fW > 0.0) closeSum / fW else 500.0).roundToInt()
        val core = (if (fW > 0.0) machSum / fW else 500.0).roundToInt()
        return core to listOf(s0, s1, s2)
    }

    private fun round1(v: Double): Double = (v * 10.0).roundToInt() / 10.0

    fun computeMicroMetaShiftRadar(
        league: String,
        seasonBounds: MicroMetaSeasonBounds,
        battleLogs: List<MicroMetaBattleLogInput>,
        savedPresets: List<TeamPreset> = emptyList(),
        windowHours: RadarWindowHours = RadarWindowHours.H72,
        transitionModeOverride: Boolean? = null,
        includeArchived: Boolean = false,
        crowdSnapshot: OverlayService.Companion.CrowdEloMetaSnapshot? = null,
        gblSnapshotsMap: Map<String, GoBattleLogMetaSnapshot> = GoBattleLogImporter.getActiveSnapshotsMap(),
        userElo: Int? = OverlayService.activeCurrentUserElo,
        nowMs: Long = System.currentTimeMillis()
    ): MicroMetaShiftRadarResult {
        val normLeague = OverlayService.normalizeLeagueKeyStatic(league)
        val cleanElo = userElo?.takeIf { it in 300..3800 }
        val recentBounds = clampWindowBounds(seasonBounds, windowHours.hours * 3_600_000L, nowMs)
        val baseBounds = clampWindowBounds(seasonBounds, 14L * 86_400_000L, nowMs)
        val isTransitionAutoDefault = recentBounds.seasonAgeDays < 14.0
        val transitionModeActive = transitionModeOverride ?: isTransitionAutoDefault

        val prior = buildPvPokePriorDistributions(normLeague)
        val persRecent = collectSeasonClampedPersonalStream(normLeague, battleLogs, recentBounds.effectiveStartMs, recentBounds.effectiveEndMs, cleanElo)
        val gblRecent = collectSeasonClampedGblSliceStream(normLeague, gblSnapshotsMap, seasonBounds.startMs, recentBounds.effectiveStartMs, recentBounds.effectiveEndMs, cleanElo)
        val crowdRecent = collectSeasonClampedCrowdStream(normLeague, crowdSnapshot, seasonBounds.startMs, if (windowHours == RadarWindowHours.H24) "24h" else "72h")

        val kPers = if (windowHours == RadarWindowHours.H24) 10.0 else 15.0
        val kGbl = if (windowHours == RadarWindowHours.H24) 25.0 else 40.0
        val kCrowd = if (windowHours == RadarWindowHours.H24) 40.0 else 60.0

        val fusedRecent = fuseEmpiricalMapsWithShrinkage(
            pers = persRecent,
            gbl = gblRecent,
            crowd = crowdRecent,
            prior = prior,
            kPers = kPers,
            kGbl = kGbl,
            kCrowd = kCrowd,
            seasonAgeHours = recentBounds.seasonAgeHours,
            forceEarlyRegularization = transitionModeActive
        )

        val baseBundle = if (transitionModeActive) {
            prior
        } else {
            val pers14 = collectSeasonClampedPersonalStream(normLeague, battleLogs, baseBounds.effectiveStartMs, baseBounds.effectiveEndMs, cleanElo)
            val gbl14 = collectSeasonClampedGblSliceStream(normLeague, gblSnapshotsMap, seasonBounds.startMs, baseBounds.effectiveStartMs, baseBounds.effectiveEndMs, cleanElo)
            val crowd14 = collectSeasonClampedCrowdStream(normLeague, crowdSnapshot, seasonBounds.startMs, "14d")
            fuseEmpiricalMapsWithShrinkage(
                pers = pers14,
                gbl = gbl14,
                crowd = crowd14,
                prior = prior,
                kPers = 25.0,
                kGbl = 60.0,
                kCrowd = 120.0,
                seasonAgeHours = recentBounds.seasonAgeHours,
                forceEarlyRegularization = false
            )
        }

        val allSpecies = LinkedHashSet<String>().apply {
            addAll(fusedRecent.field.keys)
            addAll(baseBundle.field.keys)
        }
        val shifts = allSpecies.map { sp ->
            val rF = fusedRecent.field[sp] ?: 0.0
            val bF = baseBundle.field[sp] ?: 0.0
            val rL = fusedRecent.lead[sp] ?: 0.0
            val bL = baseBundle.lead[sp] ?: 0.0
            MicroMetaSpeciesShiftEntry(
                name = sp,
                recentPct = round1(rF * 100.0),
                basePct = round1(bF * 100.0),
                deltaPct = round1((rF - bF) * 100.0),
                leadRecentPct = round1(rL * 100.0),
                leadBasePct = round1(bL * 100.0),
                leadDeltaPct = round1((rL - bL) * 100.0)
            )
        }
        val risingSpecies = shifts
            .filter { it.deltaPct >= 0.4 }
            .sortedWith(compareByDescending<MicroMetaSpeciesShiftEntry> { it.deltaPct }.thenByDescending { it.recentPct })
            .take(8)
        val fallingSpecies = shifts
            .filter { it.deltaPct <= -0.4 }
            .sortedWith(compareBy<MicroMetaSpeciesShiftEntry> { it.deltaPct }.thenByDescending { it.basePct })
            .take(8)

        val allCores = LinkedHashSet<String>().apply {
            addAll(fusedRecent.cores.keys)
            addAll(baseBundle.cores.keys)
        }
        val breakoutCores = ArrayList<MicroMetaBreakoutCoreEntry>()
        for (key in allCores) {
            val rC = fusedRecent.cores[key] ?: 0.0
            val bC = baseBundle.cores[key] ?: 0.0
            val dC = (rC - bC) * 100.0
            if (rC >= 0.005 && dC > 0.1) {
                val parts = key.split("||")
                if (parts.size == 2 && parts[0].isNotBlank() && parts[1].isNotBlank()) {
                    breakoutCores.add(
                        MicroMetaBreakoutCoreEntry(parts[0], parts[1], round1(rC * 100.0), round1(bC * 100.0), round1(dC))
                    )
                }
            }
        }
        breakoutCores.sortWith(compareByDescending<MicroMetaBreakoutCoreEntry> { it.deltaPct }.thenByDescending { it.recentPct })

        val nEffTotal = fusedRecent.nEff
        val signalConfidence = when {
            nEffTotal >= 60.0 -> RadarSignalConfidence.HIGH_SIGNAL
            nEffTotal >= 12.0 -> RadarSignalConfidence.EARLY_ROTATION
            else -> RadarSignalConfidence.PRIOR_ANCHORED
        }

        val eligiblePresets = savedPresets.filter { p ->
            p.pokemon.size >= 3 &&
                !p.combatMode.equals("show6", true) &&
                (includeArchived || !p.isArchived) &&
                (p.assignedLeagues?.takeIf { it.isNotEmpty() } ?: listOf(p.league)).any {
                    OverlayService.normalizeLeagueKeyStatic(it) == normLeague
                }
        }
        val rankedPresets = eligiblePresets.map { preset ->
            val resolved = preset.pokemon.take(3).map { sl ->
                OverlayService.resolveEffectiveTeamMemberForLeagueStatic(
                    TeamMember(sl.name, sl.cp, sl.fastMove, sl.chargedMove1, sl.chargedMove2, sl.ivs, sl.plusMoveLevel, sl.isBestBuddy, sl.builtPokemonId, sl.megaFormName),
                    normLeague
                )
            }
            val hasPriorLogs = battleLogs.any { b ->
                b.timestampMs < seasonBounds.startMs &&
                    (b.presetId == preset.id || (b.presetId.isBlank() && b.userPokemon.size >= 3 &&
                        resolved.indices.all { i -> b.userPokemon[i].equals(resolved[i].name, true) }))
            }
            val (targetCoreBr, targetSlotBrs) = evaluateTeamCoreAgainstShares(resolved, normLeague, fusedRecent.lead, fusedRecent.field)
            val (baseCoreBr, _) = evaluateTeamCoreAgainstShares(resolved, normLeague, baseBundle.lead, baseBundle.field)
            var weakestIdx = 0
            var minSlotBr = targetSlotBrs.getOrElse(0) { 500 }
            for (i in 1 until targetSlotBrs.size) {
                if (targetSlotBrs[i] < minSlotBr) {
                    minSlotBr = targetSlotBrs[i]
                    weakestIdx = i
                }
            }
            val lowSlots = targetSlotBrs.count { it < 465 }
            val deltaCoreBr = targetCoreBr - baseCoreBr
            val triage = when {
                lowSlots >= 2 -> CarryoverTriageStatus.REBALANCE_HIT
                deltaCoreBr >= -5 && minSlotBr >= 465 -> CarryoverTriageStatus.READY
                else -> CarryoverTriageStatus.TWEAK_SLOT_OR_MOVE
            }
            RankedSavedTeamRadarEntry(
                preset = preset,
                baseCoreBr = baseCoreBr,
                targetCoreBr = targetCoreBr,
                deltaCoreBr = deltaCoreBr,
                priorSeasonCoreBr = preset.machineAggBr.takeIf { it > 0 },
                minSlotTargetBr = minSlotBr,
                weakestSlotIndex = weakestIdx,
                weakestSlotName = resolved.getOrNull(weakestIdx)?.name ?: "Slot",
                triageStatus = triage,
                hasPriorSeasonLogs = hasPriorLogs
            )
        }.sortedWith(compareByDescending<RankedSavedTeamRadarEntry> { it.targetCoreBr }.thenByDescending { it.deltaCoreBr })

        return MicroMetaShiftRadarResult(
            league = normLeague,
            windowHours = windowHours,
            transitionModeActive = transitionModeActive,
            isTransitionAutoDefault = isTransitionAutoDefault,
            isSeasonClampedEarly = recentBounds.isSeasonClampedEarly,
            seasonAgeHours = recentBounds.seasonAgeHours,
            seasonAgeDays = recentBounds.seasonAgeDays,
            signalConfidence = signalConfidence,
            nEffTotal = round1(nEffTotal),
            nPersonalEff = round1(persRecent.nEff),
            nGblEff = round1(gblRecent.nEff),
            nCrowdEff = round1(crowdRecent.nEff),
            recentLeadShares = fusedRecent.lead,
            recentFieldShares = fusedRecent.field,
            baseLeadShares = baseBundle.lead,
            baseFieldShares = baseBundle.field,
            risingSpecies = risingSpecies,
            fallingSpecies = fallingSpecies,
            breakoutCores = breakoutCores.take(6),
            rankedPresets = rankedPresets
        )
    }

    fun detectSeasonNemesisProfile(
        league: String,
        seasonBounds: MicroMetaSeasonBounds,
        battleLogs: List<MicroMetaBattleLogInput>,
        windowDays: NemesisWindowDays = NemesisWindowDays.D14,
        nowMs: Long = System.currentTimeMillis()
    ): SeasonNemesisProfileResult {
        val normLeague = OverlayService.normalizeLeagueKeyStatic(league)
        val bounds = clampWindowBounds(seasonBounds, windowDays.days * 86_400_000L, nowMs)
        val inLogs = battleLogs.filter { b ->
            b.opponents.isNotEmpty() &&
                b.timestampMs in bounds.effectiveStartMs..bounds.effectiveEndMs &&
                OverlayService.normalizeLeagueKeyStatic(b.league) == normLeague
        }

        data class Acc(
            val name: String,
            var wins: Int = 0,
            var losses: Int = 0,
            var leadSeen: Int = 0,
            var leadLosses: Int = 0,
            var bmfSum: Double = 0.0,
            var bmfCnt: Int = 0
        )
        data class CoreAcc(val species: List<String>, var wins: Int = 0, var losses: Int = 0)

        val statsMap = LinkedHashMap<String, Acc>()
        val coreMap = LinkedHashMap<String, CoreAcc>()

        for (b in inLogs) {
            val isWin = b.result.equals("WIN", true)
            val isLoss = b.result.equals("LOSS", true)
            if (!isWin && !isLoss) continue
            val rawOpps = b.opponents.take(3)
                .map { OverlayService.canonicalizeMetaPokemonNameStatic(it, normLeague) }
                .filter { it.isNotBlank() && !it.equals("Unknown", true) && !it.startsWith("Waiting", true) }
            val distinctOpps = rawOpps.distinct()
            val leadSp = rawOpps.firstOrNull().orEmpty()
            val bmf = b.bmfScore?.takeIf { !it.isNaN() }

            for (sp in distinctOpps) {
                val rec = statsMap.getOrPut(sp) { Acc(sp) }
                if (isWin) rec.wins++ else rec.losses++
                if (sp == leadSp) {
                    rec.leadSeen++
                    if (isLoss) rec.leadLosses++
                }
                if (bmf != null) {
                    rec.bmfSum += bmf
                    rec.bmfCnt++
                }
            }
            if (distinctOpps.size >= 2) {
                val sorted = distinctOpps.sorted()
                val key = sorted.joinToString("||")
                val cRec = coreMap.getOrPut(key) { CoreAcc(sorted) }
                if (isWin) cRec.wins++ else cRec.losses++
            }
        }

        val allScored = statsMap.values
            .filter { it.wins + it.losses >= 2 && it.losses >= 1 }
            .map { r ->
                val shrunk = (r.losses + 1.5) / (r.wins + r.losses + 3.0)
                val meanBmfRaw = if (r.bmfCnt > 0) r.bmfSum / r.bmfCnt else null
                val meanBmfProb = meanBmfRaw?.let { if (it > 1.5) it / 1000.0 else it }
                val bmfPen = if (meanBmfProb != null) ((0.50 - meanBmfProb) * 5.0).coerceIn(0.0, 1.0) * 0.12 else 0.0
                val leadRate = if (r.leadSeen > 0) r.leadLosses.toDouble() / r.leadSeen.toDouble() else 0.0
                val leadBonus = if (leadRate >= 0.65) 0.06 else 0.0
                val sev = ((shrunk + bmfPen + leadBonus) * 10000.0).roundToInt() / 10000.0
                NemesisThreatEntry(
                    name = r.name,
                    wins = r.wins,
                    losses = r.losses,
                    leadSeen = r.leadSeen,
                    leadLosses = r.leadLosses,
                    meanBmf = meanBmfProb?.let { (it * 100.0).roundToInt().coerceIn(0, 100) },
                    shrunkLossRate = (shrunk * 10000.0).roundToInt() / 10000.0,
                    severityScore = sev
                )
            }
            .sortedWith(compareByDescending<NemesisThreatEntry> { it.severityScore }.thenByDescending { it.losses })

        val topLeads = allScored
            .filter { it.leadSeen >= 2 && it.leadLosses >= 1 }
            .sortedWith(
                compareByDescending<NemesisThreatEntry> { (it.leadLosses + 1.5) / (it.leadSeen + 3.0) }
                    .thenByDescending { it.leadLosses }
            )
            .take(5)

        val losingCores = coreMap.values
            .filter { it.losses >= 2 || (it.wins + it.losses >= 2 && it.losses > it.wins) }
            .map { c ->
                val tot = max(1, c.wins + c.losses)
                NemesisLosingCoreEntry(c.species, c.wins, c.losses, ((c.losses.toDouble() / tot) * 1000.0).roundToInt() / 1000.0)
            }
            .sortedWith(compareByDescending<NemesisLosingCoreEntry> { it.losses }.thenByDescending { it.lossRate })
            .take(5)

        return SeasonNemesisProfileResult(
            league = normLeague,
            windowDays = windowDays,
            matchedBattlesCount = inLogs.size,
            topNemesisThreats = allScored.take(8),
            topNemesisLeads = topLeads,
            losingCores = losingCores
        )
    }

    fun buildTargetMetaLens(
        mode: TargetMetaLensMode,
        league: String,
        seasonBounds: MicroMetaSeasonBounds,
        battleLogs: List<MicroMetaBattleLogInput>,
        windowHours: RadarWindowHours = RadarWindowHours.H72,
        nemesisWindowDays: NemesisWindowDays = NemesisWindowDays.D14,
        nemesisFocusPct: Int = 65,
        manualNemesisNames: List<String> = emptyList(),
        transitionModeOverride: Boolean? = null,
        crowdSnapshot: OverlayService.Companion.CrowdEloMetaSnapshot? = null,
        gblSnapshotsMap: Map<String, GoBattleLogMetaSnapshot> = GoBattleLogImporter.getActiveSnapshotsMap(),
        userElo: Int? = OverlayService.activeCurrentUserElo,
        nowMs: Long = System.currentTimeMillis()
    ): TargetMetaLensResult {
        val normLeague = OverlayService.normalizeLeagueKeyStatic(league)
        val cleanFocusPct = nemesisFocusPct.coerceIn(50, 100)
        val cleanElo = userElo?.takeIf { it in 300..3800 }
        val inSeasonLogs = battleLogs.filter { it.timestampMs in seasonBounds.startMs..min(nowMs, seasonBounds.endMs) }
        val seasonDist = OverlayService.computeBlendedSeasonMetaStatic(
            league = normLeague,
            seasonLogs = inSeasonLogs.map { it.timestampMs to it.opponents },
            isShow6 = false,
            crowdSnapshot = crowdSnapshot
        )
        val radar = computeMicroMetaShiftRadar(
            league = normLeague,
            seasonBounds = seasonBounds,
            battleLogs = inSeasonLogs,
            windowHours = windowHours,
            transitionModeOverride = transitionModeOverride,
            crowdSnapshot = crowdSnapshot,
            gblSnapshotsMap = gblSnapshotsMap,
            userElo = cleanElo,
            nowMs = nowMs
        )

        var leadShares: Map<String, Double> = seasonDist.leadWeights
        var fieldShares: Map<String, Double> = seasonDist.fieldWeights
        var baseLeadShares: Map<String, Double> = seasonDist.leadWeights
        var baseFieldShares: Map<String, Double> = seasonDist.fieldWeights
        var activeNemesisNames: List<String> = emptyList()
        var label = "🌐 4-Tier Season Meta"

        if (mode == TargetMetaLensMode.MICRO_SHIFT) {
            leadShares = radar.recentLeadShares
            fieldShares = radar.recentFieldShares
            baseLeadShares = radar.baseLeadShares
            baseFieldShares = radar.baseFieldShares
            label = if (radar.transitionModeActive) {
                "🌱 Season Transition (${windowHours.hours}h vs Day-1 Prior)"
            } else {
                "🔥 Live ${windowHours.hours}h Micro-Meta Shift"
            }
        } else if (mode == TargetMetaLensMode.NEMESIS) {
            val nemProf = detectSeasonNemesisProfile(normLeague, seasonBounds, inSeasonLogs, nemesisWindowDays, nowMs)
            val manualClean = manualNemesisNames.take(3).mapNotNull { raw ->
                val c = OverlayService.canonicalizeMetaPokemonNameStatic(raw, normLeague).ifBlank { raw.trim() }
                c.takeIf { it.isNotEmpty() }
            }
            val nemWeightMap = LinkedHashMap<String, Double>()
            for (m in manualClean) nemWeightMap[m] = (nemWeightMap[m] ?: 0.0) + 1.0
            if (manualClean.size < 3) {
                for (t in nemProf.topNemesisThreats.take(5)) {
                    if (!nemWeightMap.containsKey(t.name)) nemWeightMap[t.name] = t.severityScore
                }
            }
            if (nemWeightMap.isEmpty()) {
                for (r in radar.risingSpecies.take(3)) nemWeightMap[r.name] = max(0.2, r.recentPct / 100.0)
            }
            val pNem = normalizeDistMap(nemWeightMap)
            activeNemesisNames = pNem.keys.take(4)
            val gamma = cleanFocusPct / 100.0
            val blendedField = LinkedHashMap<String, Double>()
            val blendedLead = LinkedHashMap<String, Double>()
            val allF = LinkedHashSet<String>().apply { addAll(pNem.keys); addAll(seasonDist.fieldWeights.keys) }
            for (sp in allF) {
                val v = gamma * (pNem[sp] ?: 0.0) + (1.0 - gamma) * (seasonDist.fieldWeights[sp] ?: 0.0)
                if (v > 1e-6) blendedField[sp] = v
            }
            val allL = LinkedHashSet<String>().apply { addAll(pNem.keys); addAll(seasonDist.leadWeights.keys) }
            for (sp in allL) {
                val v = gamma * (pNem[sp] ?: 0.0) + (1.0 - gamma) * (seasonDist.leadWeights[sp] ?: 0.0)
                if (v > 1e-6) blendedLead[sp] = v
            }
            fieldShares = normalizeDistMap(blendedField)
            leadShares = normalizeDistMap(blendedLead)
            baseLeadShares = seasonDist.leadWeights
            baseFieldShares = seasonDist.fieldWeights
            label = "😈 Nemesis Focus ($cleanFocusPct% Threats + ${100 - cleanFocusPct}% Season)"
        }

        val sortedTargets = fieldShares.entries.sortedByDescending { it.value }.take(40)
        val metaTargets = sortedTargets.mapIndexed { idx, (name, weight) ->
            val lW = leadShares[name] ?: weight
            TempoSynthesisEngine.MetaTargetWeight(name, weight, lW, weight, weight, idx + 1)
        }
        val empCore = TempoSynthesisEngine.buildEmpiricalCoreDistribution(
            league = normLeague,
            metaTargets = metaTargets,
            battleLogs = inSeasonLogs.map {
                SyncBattleLogRecord(
                    id = it.id,
                    timestampMs = it.timestampMs,
                    league = it.league,
                    userTeamName = "",
                    userPokemon = it.userPokemon,
                    opponents = it.opponents,
                    result = it.result,
                    leadMatchup = it.leadMatchup,
                    userElo = it.userElo
                )
            },
            activeUserElo = cleanElo ?: 2200
        )
        return TargetMetaLensResult(
            mode = mode,
            league = normLeague,
            windowHours = windowHours,
            nemesisWindowDays = nemesisWindowDays,
            nemesisFocusPct = cleanFocusPct,
            transitionModeActive = radar.transitionModeActive,
            label = label,
            leadShares = leadShares,
            fieldShares = fieldShares,
            baseLeadShares = baseLeadShares,
            baseFieldShares = baseFieldShares,
            metaTargets = metaTargets,
            top25Cores = empCore.top25Cores,
            activeNemesisNames = activeNemesisNames
        )
    }

    fun evaluateCarryoverZeroDustChecks(
        members: List<TeamMember>,
        league: String,
        targetLens: TargetMetaLensResult
    ): ZeroDustCheckSuggestion? {
        val safe = members.take(3).map { OverlayService.resolveEffectiveTeamMemberForLeagueStatic(it, league) }
        if (safe.size < 3) return null
        val (baseCoreBr, _) = evaluateTeamCoreAgainstShares(safe, league, targetLens.leadShares, targetLens.fieldShares)
        var best: ZeroDustCheckSuggestion? = null
        var bestGain = 5
        val perms: List<Triple<Int, Int, Int>> = listOf(
            Triple(0, 2, 1), Triple(1, 0, 2), Triple(1, 2, 0), Triple(2, 0, 1), Triple(2, 1, 0)
        )
        for ((i0, i1, i2) in perms) {
            val cand = listOf(safe[i0], safe[i1], safe[i2])
            val (cBr, _) = evaluateTeamCoreAgainstShares(cand, league, targetLens.leadShares, targetLens.fieldShares)
            val gain = cBr - baseCoreBr
            if (gain > bestGain) {
                bestGain = gain
                best = ZeroDustCheckSuggestion(
                    kind = "REORDER",
                    title = "0-Dust Reorder (${cand[0].name} Lead)",
                    detail = "Reorder existing team to ${cand.joinToString(" / ") { it.name }} for +$gain Core BR (0 Stardust).",
                    proposedMembers = cand,
                    baselineCoreBr = baseCoreBr,
                    proposedCoreBr = cBr,
                    deltaCoreBr = gain
                )
            }
        }
        for (idx in 0 until 3) {
            val cur = safe[idx]
            val (fastPool, chargedPool) = OverlayService.getAvailableMovePoolForSpeciesStatic(cur.name, league)
            for (fm in fastPool.filter { !it.equals(cur.fastMove, true) && !OverlayService.isSpeciesLegacyOrSpecialMoveStatic(cur.name, it) }.take(2)) {
                val cand = safe.mapIndexed { i, m -> if (i == idx) m.copy(fastMove = fm) else m }
                val (cBr, _) = evaluateTeamCoreAgainstShares(cand, league, targetLens.leadShares, targetLens.fieldShares)
                val gain = cBr - baseCoreBr
                if (gain > bestGain) {
                    bestGain = gain
                    best = ZeroDustCheckSuggestion(
                        kind = "MOVE_TM",
                        title = "0-Dust Fast TM (${cur.name} -> $fm)",
                        detail = "TM ${cur.name} to $fm for +$gain Core BR (0 Stardust).",
                        proposedMembers = cand,
                        baselineCoreBr = baseCoreBr,
                        proposedCoreBr = cBr,
                        deltaCoreBr = gain
                    )
                }
            }
            for (cm in chargedPool.filter { !it.equals(cur.chargedMove1, true) && !it.equals(cur.chargedMove2, true) && !OverlayService.isSpeciesLegacyOrSpecialMoveStatic(cur.name, it) }.take(3)) {
                for (slotC in 1..2) {
                    val replaced = if (slotC == 1) cur.chargedMove1 else cur.chargedMove2
                    if (OverlayService.isSpeciesLegacyOrSpecialMoveStatic(cur.name, replaced)) continue
                    val cand = safe.mapIndexed { i, m ->
                        if (i == idx) m.copy(chargedMove1 = if (slotC == 1) cm else m.chargedMove1, chargedMove2 = if (slotC == 2) cm else m.chargedMove2) else m
                    }
                    val (cBr, _) = evaluateTeamCoreAgainstShares(cand, league, targetLens.leadShares, targetLens.fieldShares)
                    val gain = cBr - baseCoreBr
                    if (gain > bestGain) {
                        bestGain = gain
                        best = ZeroDustCheckSuggestion(
                            kind = "MOVE_TM",
                            title = "0-Dust Charged TM (${cur.name} -> $cm)",
                            detail = "Swap $replaced -> $cm on ${cur.name} for +$gain Core BR (0 Stardust).",
                            proposedMembers = cand,
                            baselineCoreBr = baseCoreBr,
                            proposedCoreBr = cBr,
                            deltaCoreBr = gain
                        )
                    }
                }
            }
        }
        return best
    }

    fun evaluatePreLockSlotImpacts(
        members: List<TeamMember>,
        league: String,
        targetLens: TargetMetaLensResult
    ): PreLockAdviceResult {
        val safe = members.take(3).map { OverlayService.resolveEffectiveTeamMemberForLeagueStatic(it, league) }
        val topTargetOpps = targetLens.fieldShares.entries.sortedByDescending { it.value }.take(35)
        val topTargetLeads = targetLens.leadShares.entries.sortedByDescending { it.value }.take(30)

        val slots = safe.mapIndexed { idx, member ->
            fun calcRole(leadMap: Map<String, Double>, fieldMap: Map<String, Double>): Int {
                val entries = (if (idx == 0) leadMap else fieldMap).entries.sortedByDescending { it.value }.take(35)
                var mu = 0.0
                var wTot = 0.0
                val vals = ArrayList<Pair<Double, Double>>(entries.size)
                for ((opp, p) in entries) {
                    val pw = evalPosWeightedBr(member, opp, league)
                    val v = when (idx) {
                        0 -> pw.first
                        1 -> pw.second
                        else -> pw.third
                    }
                    mu += p * v
                    wTot += p
                    vals.add(p to v)
                }
                val mean = if (wTot > 0.0) mu / wTot else 500.0
                if (idx == 1 && wTot > 0.0) {
                    var varSum = 0.0
                    for ((p, v) in vals) {
                        val d = v - mean
                        varSum += (p / wTot) * d * d
                    }
                    return (mean - 0.5 * sqrt(max(0.0, varSum))).roundToInt()
                }
                return mean.roundToInt()
            }

            val baseRoleBr = calcRole(targetLens.baseLeadShares, targetLens.baseFieldShares)
            val targetRoleBr = calcRole(targetLens.leadShares, targetLens.fieldShares)
            val deltaRoleBr = targetRoleBr - baseRoleBr
            val impactScore = ((0.65 * deltaRoleBr + 0.35 * (targetRoleBr - 500)) * 100.0).roundToInt() / 100.0

            val dragSrc = if (idx == 0) topTargetLeads else topTargetOpps
            val baseMap = if (idx == 0) targetLens.baseLeadShares else targetLens.baseFieldShares
            val drags = ArrayList<PreLockThreatDrag>()
            for ((opp, tProb) in dragSrc) {
                val pw = evalPosWeightedBr(member, opp, league)
                val rBr = (when (idx) { 0 -> pw.first; 1 -> pw.second; else -> pw.third }).roundToInt()
                val bProb = baseMap[opp] ?: 0.0
                val dragBr = if (targetLens.mode == TargetMetaLensMode.NEMESIS) {
                    tProb * max(0, 520 - rBr)
                } else {
                    max(0.0, tProb - bProb) * max(0, 500 - rBr)
                }
                if (dragBr > 0.25 && rBr < 495) {
                    drags.add(PreLockThreatDrag(opp, (dragBr * 100.0).roundToInt() / 100.0, rBr))
                }
            }
            drags.sortWith(compareByDescending<PreLockThreatDrag> { it.dragBr }.thenBy { it.roleBr })

            PreLockSlotImpact(
                slotIndex = idx,
                roleLabel = ROLE_LABELS_DEFAULT.getOrElse(idx) { "Slot ${idx + 1}" },
                member = member,
                baseRoleBr = baseRoleBr,
                targetRoleBr = targetRoleBr,
                deltaRoleBr = deltaRoleBr,
                impactScore = impactScore,
                isMostImpacted = false,
                recommendedKeep = true,
                topDragThreats = drags.take(3)
            )
        }

        var mostIdx = 0
        var minImpact = Double.MAX_VALUE
        for (s in slots) {
            if (s.impactScore < minImpact) {
                minImpact = s.impactScore
                mostIdx = s.slotIndex
            }
        }
        val keepIndices = ArrayList<Int>(2)
        val finalSlots = slots.map { s ->
            val isWorst = s.slotIndex == mostIdx && slots.size == 3
            if (!isWorst) keepIndices.add(s.slotIndex)
            s.copy(isMostImpacted = isWorst, recommendedKeep = !isWorst)
        }
        val lowCount = finalSlots.count { it.targetRoleBr < 465 }
        val meanDelta = finalSlots.sumOf { it.deltaRoleBr }.toDouble() / max(1, finalSlots.size)
        val triage = when {
            lowCount >= 2 -> CarryoverTriageStatus.REBALANCE_HIT
            meanDelta >= -5.0 && lowCount == 0 -> CarryoverTriageStatus.READY
            else -> CarryoverTriageStatus.TWEAK_SLOT_OR_MOVE
        }
        val quickFix = evaluateCarryoverZeroDustChecks(safe, league, targetLens)
        return PreLockAdviceResult(league, finalSlots, mostIdx, keepIndices, triage, quickFix)
    }

    fun completeCoreTop10(
        lockedMembers: List<TeamMember>,
        league: String,
        targetLens: TargetMetaLensResult,
        ownedOnly: Boolean = false,
        builtRoster: List<BuiltPokemonEntry> = emptyList(),
        battleLogs: List<MicroMetaBattleLogInput> = emptyList(),
        activeUserElo: Int? = OverlayService.activeCurrentUserElo,
        baselineTeam: List<TeamMember>? = null,
        prefs: SharedPreferences? = null
    ): CoreCompleterResult {
        val t0 = System.currentTimeMillis()
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(league)
        val normLeague = tempoCfg.league
        val locked = lockedMembers.take(2).map { OverlayService.resolveEffectiveTeamMemberForLeagueStatic(it, normLeague) }
        val cleanElo = activeUserElo?.takeIf { it in 300..3800 } ?: 2200

        if (locked.isEmpty()) {
            return CoreCompleterResult(normLeague, targetLens.mode, ownedOnly, null, null, null, 0L, emptyList())
        }

        val stage1Input = TempoSynthesisEngine.Stage1SynthesisInput(
            league = normLeague,
            isProOrVip = true,
            useRaidHundoMegaIv = false,
            featuredPokemon = locked.map { it.name },
            metaTargets = targetLens.metaTargets,
            battleLogs = battleLogs.map {
                SyncBattleLogRecord(
                    id = it.id,
                    timestampMs = it.timestampMs,
                    league = it.league,
                    userTeamName = "",
                    userPokemon = it.userPokemon,
                    opponents = it.opponents,
                    result = it.result,
                    leadMatchup = it.leadMatchup,
                    userElo = it.userElo
                )
            },
            activeUserElo = cleanElo,
            candidatePoolLimit = 96,
            shortlistPerSlot = 8,
            prefs = prefs,
            builtRoster = builtRoster
        )
        val (poolNodes, coreDist, _) = TempoSynthesisEngine.buildStage1CandidatePool(stage1Input)
        val coreDistTarget = TempoSynthesisEngine.EmpiricalCoreDistribution(
            metaTargets = targetLens.metaTargets,
            top25Cores = if (targetLens.top25Cores.isNotEmpty()) targetLens.top25Cores else coreDist.top25Cores,
            nEff = coreDist.nEff,
            alpha = coreDist.alpha
        )

        var baselineCoreBr: Int? = null
        var baselineSimEv: Int? = null
        if (baselineTeam != null && baselineTeam.size >= 3) {
            val baseResolved = baselineTeam.take(3).map { OverlayService.resolveEffectiveTeamMemberForLeagueStatic(it, normLeague) }
            val bNodes = baseResolved.mapNotNull { m ->
                TempoSynthesisEngine.buildStage1NodeForMember(m, normLeague, targetLens.metaTargets, coreDistTarget, false)
            }
            if (bNodes.size == 3) {
                val baseTrio = TempoSynthesisEngine.Stage1ShortlistTrio(
                    id = "baseline-team",
                    archetype = "ABC",
                    tempoSlot = TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL,
                    league = normLeague,
                    slots = bNodes,
                    stage1Score = 500.0,
                    zBeat = 0.5,
                    zPace = 0.5,
                    zBulk = 0.5,
                    leadEv = bNodes[0].metaEv1v1,
                    swapEv = bNodes[1].metaEv1v1,
                    closerEv = bNodes[2].metaEv1v1
                )
                val baseSim = TempoTurnSimEngine.evaluateTrioDeepFogOfWar(
                    baseTrio,
                    coreDistTarget,
                    TempoTurnSimEngine.DEFAULT_COACH_OPPONENT_PRIORS.copy(activeUserElo = cleanElo),
                    runAdversarialPass2B = true
                )
                baselineCoreBr = baseSim.sFinal
                baselineSimEv = baseSim.evDeep.roundToInt()
            }
        }

        val allTargets = targetLens.metaTargets.take(25)
        val shortlisted = ArrayList<Pair<TempoSynthesisEngine.Stage1ShortlistTrio, TempoSynthesisEngine.Stage1CandidateNode>>()

        if (locked.size == 1) {
            val synth = TempoSynthesisEngine.synthesizeStage1Shortlists(
                stage1Input.copy(archetypes = listOf("ABC", "ABB", "DUO"), shortlistPerSlot = 6)
            )
            val seenKeys = HashSet<String>()
            val combined = ArrayList<TempoSynthesisEngine.Stage1ShortlistTrio>()
            val lockedBase = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(locked[0].name)).lowercase()
            for (arch in listOf("ABC", "ABB", "DUO")) {
                val list = synth.shortlistsByArchAndSlot[arch]?.get(TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL).orEmpty()
                for (t in list) {
                    if (ownedOnly) {
                        val allOwned = t.slots.all { sl ->
                            sl.baseKey == lockedBase ||
                                !sl.builtPokemonId.isNullOrBlank() ||
                                IvMatrixEngine.findMatchingBuiltPokemon(builtRoster, sl.name, normLeague).isNotEmpty()
                        }
                        if (!allOwned) continue
                    }
                    val key = t.slots.map { "${it.dex}:${if (it.isShadow) 1 else 0}" }.sorted().joinToString(",")
                    if (seenKeys.add(key)) combined.add(t)
                }
            }
            combined.sortByDescending { it.stage1Score }
            for (t in combined.take(24)) {
                val added = t.slots.firstOrNull { it.baseKey != lockedBase } ?: t.slots[2]
                shortlisted.add(t to added)
            }
        } else {
            val lNode0 = TempoSynthesisEngine.buildStage1NodeForMember(locked[0], normLeague, targetLens.metaTargets, coreDistTarget, false)
            val lNode1 = TempoSynthesisEngine.buildStage1NodeForMember(locked[1], normLeague, targetLens.metaTargets, coreDistTarget, false)
            if (lNode0 == null || lNode1 == null) {
                return CoreCompleterResult(normLeague, targetLens.mode, ownedOnly, baselineCoreBr, baselineSimEv, null, 0L, emptyList())
            }
            val lockedBases = setOf(lNode0.baseKey, lNode1.baseKey)
            val lockedDexes = setOf(lNode0.dex, lNode1.dex)
            val lockedMegaCount = (if (lNode0.isMega) 1 else 0) + (if (lNode1.isMega) 1 else 0)
            val allowMegaCand = tempoCfg.allowMegas && lockedMegaCount == 0

            val candidateNodes = ArrayList<TempoSynthesisEngine.Stage1CandidateNode>()
            if (ownedOnly) {
                val seenSig = HashSet<String>()
                for (b in builtRoster) {
                    if (IvMatrixEngine.findMatchingBuiltPokemon(listOf(b), b.speciesName, normLeague).isEmpty()) continue
                    val rec = OverlayService.resolveRecommendedMovesForSpecies(b.speciesName, normLeague) ?: continue
                    val bKey = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(rec.name)).lowercase()
                    if (bKey in lockedBases) continue
                    if (OverlayService.isMegaOrPrimalSpeciesStatic(rec.name) && !allowMegaCand) continue
                    val m = TeamMember(
                        name = rec.name,
                        cp = if (b.cp > 0) b.cp else rec.defaultCp,
                        fastMove = b.fastMove.ifBlank { rec.defaultFastMove },
                        chargedMove1 = b.chargedMove1.ifBlank { rec.chargedMove1 },
                        chargedMove2 = b.chargedMove2.ifBlank { rec.chargedMove2 },
                        ivs = b.ivs.ifBlank { OverlayService.formatDefaultIvsForLeague(rec, normLeague) },
                        plusMoveLevel = b.plusMoveLevel ?: 4,
                        isBestBuddy = b.isBestBuddy,
                        builtPokemonId = b.id
                    )
                    val sig = "${rec.name}|${m.fastMove}|${m.chargedMove1}|${m.chargedMove2}|${m.ivs}|${if (m.isBestBuddy == true) 1 else 0}"
                    if (seenSig.add(sig)) {
                        TempoSynthesisEngine.buildStage1NodeForMember(m, normLeague, targetLens.metaTargets, coreDistTarget, false)?.let {
                            candidateNodes.add(it)
                        }
                    }
                }
            } else {
                for (n in poolNodes) {
                    if (n.baseKey in lockedBases || n.dex in lockedDexes) continue
                    if (n.isMega && !allowMegaCand) continue
                    if (tempoCfg.requireMega && lockedMegaCount == 0 && !n.isMega) continue
                    val ownedMatches = IvMatrixEngine.findMatchingBuiltPokemon(builtRoster, n.name, normLeague)
                    if (ownedMatches.isNotEmpty() && !n.isAltMoveset) {
                        val bestB = ownedMatches.maxWithOrNull(compareBy<BuiltPokemonEntry> { it.cp }.thenBy { it.updatedAt })!!
                        val upg = n.member.copy(
                            cp = if (bestB.cp > 0) bestB.cp else n.member.cp,
                            ivs = bestB.ivs.ifBlank { n.member.ivs },
                            isBestBuddy = bestB.isBestBuddy,
                            plusMoveLevel = bestB.plusMoveLevel ?: n.member.plusMoveLevel,
                            builtPokemonId = bestB.id
                        )
                        candidateNodes.add(n.copy(member = upg, builtPokemonId = bestB.id))
                    } else {
                        candidateNodes.add(n)
                    }
                }
            }

            val rawTrios = ArrayList<Pair<TempoSynthesisEngine.Stage1ShortlistTrio, TempoSynthesisEngine.Stage1CandidateNode>>()
            for (cand in candidateNodes) {
                var teamEv = 0.0
                var wTotal = 0.0
                var weakPen = 0.0
                for (t in allTargets) {
                    val rA = TempoSynthesisEngine.getPairRating(lNode0, t.name, 1, 1)
                    val rB = TempoSynthesisEngine.getPairRating(lNode1, t.name, 0, 1)
                    val rC = TempoSynthesisEngine.getPairRating(cand, t.name, 1, 0)
                    val best = max(rA, max(rB, rC))
                    val avg = (rA + rB + rC) / 3.0
                    teamEv += t.weight * (0.65 * best + 0.35 * avg)
                    if (best < 470) weakPen += t.weight * (470 - best)
                    wTotal += t.weight
                }
                val normEv = if (wTotal > 0.0) teamEv / wTotal else 500.0
                val normPen = if (wTotal > 0.0) weakPen / wTotal else 0.0
                val baseScore = normEv - 0.55 * normPen

                val perms = listOf(
                    listOf(lNode0, lNode1, cand),
                    listOf(lNode0, cand, lNode1),
                    listOf(lNode1, lNode0, cand),
                    listOf(lNode1, cand, lNode0),
                    listOf(cand, lNode0, lNode1),
                    listOf(cand, lNode1, lNode0)
                )
                var bestArch = "ABC"
                var bestOrder = listOf(lNode0, lNode1, cand)
                var bestOrderScore = -1e9
                var foundStructural = false

                for (p in perms) {
                    if (TempoSynthesisEngine.isValidAbbStructure(p[0], p[1], p[2], allTargets)) {
                        val s = p[0].metaEv1v1 + 0.3 * p[1].metaEv1v1 + 12.0
                        if (!foundStructural || s > bestOrderScore) {
                            bestOrderScore = s; bestArch = "ABB"; bestOrder = p; foundStructural = true
                        }
                    }
                    if (TempoSynthesisEngine.isValidAbcStructure(p[0], p[1], p[2])) {
                        val s = p[0].metaEv1v1 + 0.25 * p[1].metaEv1v1 + 10.0
                        if (!foundStructural || s > bestOrderScore) {
                            bestOrderScore = s; bestArch = "ABC"; bestOrder = p; foundStructural = true
                        }
                    }
                    if (TempoSynthesisEngine.isValidDuoStructure(p[0], p[1], p[2], allTargets, false)) {
                        val s = p[0].metaEv1v1 + 0.35 * p[2].metaEv1v1 + 0.2 * p[1].metaEv1v1 + 11.0
                        if (!foundStructural || s > bestOrderScore) {
                            bestOrderScore = s; bestArch = "DUO"; bestOrder = p; foundStructural = true
                        }
                    }
                }
                if (!foundStructural) {
                    for (p in perms) {
                        val s = p[0].metaEv1v1 * 0.45 + p[1].metaEv1v1 * 0.30 + p[2].metaEv1v1 * 0.25
                        if (s > bestOrderScore) {
                            bestOrderScore = s; bestArch = "ABC"; bestOrder = p
                        }
                    }
                }

                val trio = TempoSynthesisEngine.Stage1ShortlistTrio(
                    id = "comp-$bestArch-${cand.id}",
                    archetype = bestArch,
                    tempoSlot = TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL,
                    league = normLeague,
                    slots = bestOrder,
                    stage1Score = baseScore + (if (foundStructural) 8.0 else 0.0),
                    zBeat = (bestOrder[0].zBeat + bestOrder[1].zBeat + bestOrder[2].zBeat) / 3.0,
                    zPace = (bestOrder[0].zPace + bestOrder[1].zPace + bestOrder[2].zPace) / 3.0,
                    zBulk = (bestOrder[0].zBulk + bestOrder[1].zBulk + bestOrder[2].zBulk) / 3.0,
                    leadEv = bestOrder[0].metaEv1v1,
                    swapEv = bestOrder[1].metaEv1v1,
                    closerEv = bestOrder[2].metaEv1v1
                )
                rawTrios.add(trio to cand)
            }
            rawTrios.sortByDescending { it.first.stage1Score }
            val seenAdded = HashSet<String>()
            for (item in rawTrios) {
                val formKey = "${item.second.baseKey}|${if (item.second.isShadow) "S" else "N"}"
                if (seenAdded.add(formKey)) {
                    shortlisted.add(item)
                    if (shortlisted.size >= 24) break
                }
            }
        }

        val stage2Priors = TempoTurnSimEngine.DEFAULT_COACH_OPPONENT_PRIORS.copy(activeUserElo = cleanElo)
        val evaluated = shortlisted.map { (trio, addedNode) ->
            val res = TempoTurnSimEngine.evaluateTrioDeepFogOfWar(trio, coreDistTarget, stage2Priors, runAdversarialPass2B = true)
            val addedIdx = trio.slots.indexOfFirst { it.id == addedNode.id }.let { if (it >= 0) it else 2 }
            val isOwned = !addedNode.builtPokemonId.isNullOrBlank() ||
                IvMatrixEngine.findMatchingBuiltPokemon(builtRoster, addedNode.name, normLeague).isNotEmpty()
            val flips = res.leadPlaybook.take(3).map { lp ->
                "${lp.oppLead}: ${lp.action}${if (!lp.pivotTarget.isNullOrBlank()) "→${lp.pivotTarget}" else ""}"
            }
            val evInt = res.evDeep.roundToInt()
            CoreCompleterOption(
                id = trio.id,
                addedMember = addedNode.member,
                addedSlotRoleIndex = addedIdx,
                orderedMembers = trio.slots.map { it.member },
                archetype = trio.archetype,
                coreBr = res.sFinal,
                deltaCoreBr = baselineCoreBr?.let { res.sFinal - it },
                simEv = evInt,
                deltaSimEv = baselineSimEv?.let { evInt - it },
                simWinPct = res.simWinPct,
                deltaVsBestOwnedEv = null,
                isOwned = isOwned,
                builtPokemonId = addedNode.builtPokemonId,
                isAltMoveset = addedNode.isAltMoveset,
                isBestBuddy = addedNode.member.isBestBuddy == true,
                plusMoveName = addedNode.plusMoveName,
                synergyNote = "${trio.archetype} • ${addedNode.name} (${ROLE_LABELS_DEFAULT.getOrElse(addedIdx) { "Closer" }})",
                keyFlips = flips
            )
        }.sortedWith(compareByDescending<CoreCompleterOption> { it.coreBr }.thenByDescending { it.simEv })

        val collapsedEvaluated = ArrayList<CoreCompleterOption>(evaluated.size)
        val seenCollapseKeys = HashSet<String>()
        for (opt in evaluated) {
            val collapseKey = if (locked.size >= 2) {
                FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(opt.addedMember.name)).lowercase()
            } else {
                opt.orderedMembers.map {
                    FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(it.name)).lowercase()
                }.sorted().joinToString(",")
            }
            if (seenCollapseKeys.add(collapseKey)) {
                collapsedEvaluated.add(opt)
            }
        }

        val bestOwnedSimEv = collapsedEvaluated.firstOrNull { it.isOwned }?.simEv
        val finalOptions = collapsedEvaluated.take(10).map { opt ->
            opt.copy(deltaVsBestOwnedEv = bestOwnedSimEv?.let { opt.simEv - it })
        }

        return CoreCompleterResult(
            league = normLeague,
            targetMode = targetLens.mode,
            ownedOnly = ownedOnly,
            baselineCoreBr = baselineCoreBr,
            baselineSimEv = baselineSimEv,
            bestOwnedSimEv = bestOwnedSimEv,
            elapsedMs = System.currentTimeMillis() - t0,
            options = finalOptions
        )
    }
}
