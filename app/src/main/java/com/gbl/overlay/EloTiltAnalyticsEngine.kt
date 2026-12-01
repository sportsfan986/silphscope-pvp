package com.gbl.overlay

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// =============================================================================
// SilphScope PvP — Season ELO Trajectory, BMF Luck vs. WAE Skill & Tilt Engine
// 1:1 Kotlin mirror of src/data/eloTiltAnalytics.ts (K2 explicit type annotations)
// =============================================================================

data class LeagueFormatClassificationKt(
    val formatKey: String = "GREAT LEAGUE",
    val leagueLabel: String = "Great League",
    val shortLabel: String = "GL",
    val baseTier: String = "GREAT", // LITTLE | GREAT | ULTRA | MASTER
    val variant: String = "OPEN",   // OPEN | MEGA | LIMITED
    val shape: String = "circle",   // circle | diamond | triangle
    val symbol: String = "●",       // ● | ◆ | ▲
    val colorDark: Int = 0xFF38BDF8.toInt(),
    val colorLight: Int = 0xFF0284C7.toInt()
)

data class EloTiltVisibilityKt(
    val tier: String = "free",
    val canViewCoreTrajectory: Boolean = true,
    val canViewLuckVsWae: Boolean = true,
    val canViewPastSeasons: Boolean = false,
    val canViewTeamMatrix: Boolean = false,
    val canViewFatigueAndTilt: Boolean = false,
    val canViewSetAuditTiltNudge: Boolean = false
)

data class TrajectoryPointKt(
    val pointIndex: Int = 0,
    val isStartBaseline: Boolean = false,
    val battleId: String? = null,
    val setId: String? = null,
    val setNumberInDay: Int? = null,
    val battleIndexInSet: Int? = null,
    val timestampMs: Long = 0L,
    val result: String? = null,
    val verifiedElo: Int? = null,
    val estimatedElo: Int? = null,
    val estimateKind: String = "NONE", // NONE | BRIDGE | LIVE_TAIL | PRE_R20_BACKPROJ
    val eloDeltaFromPrevAnchor: Int? = null,
    val cumWins: Int = 0,
    val cumLosses: Int = 0,
    val cumTotal: Int = 0,
    val cumWinPct: Double? = null,
    val rolling10WinPct: Double? = null,
    val setRecordLabel: String? = null,
    val teamKey: String = "",
    val teamName: String = "",
    val teamMons: List<String> = emptyList(),
    val format: LeagueFormatClassificationKt = LeagueFormatClassificationKt(),
    val isMixedLeagueSet: Boolean = false,
    val leagueMixSummary: String? = null,
    val avgBmfPct: Double? = null,
    val cumWae: Double? = null,
    val timingGrade: String = "N/A"
)

data class TrajectoryChangeMarkerKt(
    val pointIndex: Int = 0,
    val kind: String = "TEAM", // TEAM | LEAGUE | BOTH
    val label: String = "",
    val teamName: String = "",
    val teamMons: List<String> = emptyList(),
    val leagueLabel: String = "",
    val format: LeagueFormatClassificationKt = LeagueFormatClassificationKt()
)

data class LeagueRotationBandKt(
    val format: LeagueFormatClassificationKt = LeagueFormatClassificationKt(),
    val startPointIndex: Int = 0,
    val endPointIndex: Int = 0,
    val setsCount: Int = 0,
    val battlesCount: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val netEloDelta: Int? = null
)

data class LeagueEloImpactRowKt(
    val format: LeagueFormatClassificationKt = LeagueFormatClassificationKt(),
    val setsCount: Int = 0,
    val battlesCount: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val winPct: Int = 0,
    val netEloDelta: Int? = null,
    val avgBmfPct: Double? = null,
    val avgWaePct: Double? = null
)

data class EloTrajectorySeriesKt(
    val points: List<TrajectoryPointKt> = emptyList(),
    val changeMarkers: List<TrajectoryChangeMarkerKt> = emptyList(),
    val rotationBands: List<LeagueRotationBandKt> = emptyList(),
    val leagueImpacts: List<LeagueEloImpactRowKt> = emptyList(),
    val distinctFormatCount: Int = 0,
    val verifiedAnchorCount: Int = 0,
    val hasVerifiedElo: Boolean = false,
    val defaultChartMode: String = "winrate",
    val hasPreR20UnrankedSegment: Boolean = false,
    val firstVerifiedElo: Int? = null,
    val latestVerifiedElo: Int? = null,
    val peakVerifiedElo: Int? = null,
    val minVerifiedElo: Int? = null,
    val netSeasonEloDelta: Int? = null
)

data class LuckSkillPointKt(
    val index: Int = 0,
    val battleId: String = "",
    val timestampMs: Long = 0L,
    val result: String = "WIN",
    val teamName: String = "",
    val leagueLabel: String = "",
    val leadProbPct: Double = 50.0,
    val leadZone: String = "NEUTRAL",
    val bmfPct: Double = 50.0,
    val execWae: Double = 0.0,
    val cumActualNet: Double = 0.0,
    val cumLuckNet: Double = 0.0,
    val cumLeadLuckNet: Double = 0.0,
    val cumBacklineLuckNet: Double = 0.0,
    val cumSkillWae: Double = 0.0,
    val cumAlignFlipWae: Double = 0.0,
    val cumCloseoutWae: Double = 0.0,
    val cumAlignmentResidual: Double = 0.0
)

data class RollingLuckSkillVerdictKt(
    val kind: String = "INSUFFICIENT_DATA",
    val headline: String = "",
    val detail: String = "",
    val windowBattles: Int = 0,
    val rankedBattles: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val avgBmfPct: Double? = null,
    val cumSkillWae: Double? = null,
    val avgWaePct: Double? = null,
    val avgEq: Int? = null,
    val eqAuditedCount: Int = 0,
    val timingOptPct: Int? = null,
    val windowEloDelta: Int? = null
)

data class LuckVsSkillSeriesKt(
    val leadFilter: String = "ALL",
    val points: List<LuckSkillPointKt> = emptyList(),
    val totalRankedWeight: Double = 0.0,
    val finalActualNet: Double = 0.0,
    val finalLuckNet: Double = 0.0,
    val finalLeadLuckNet: Double = 0.0,
    val finalBacklineLuckNet: Double = 0.0,
    val finalSkillWae: Double = 0.0,
    val finalAlignFlipWae: Double = 0.0,
    val finalCloseoutWae: Double = 0.0,
    val avgLeadPct: Double? = null,
    val avgBmfPct: Double? = null,
    val avgWaePct: Double? = null,
    val avgEq: Int? = null,
    val eqAuditedBattles: Int = 0,
    val avgEvLostPct: Double? = null,
    val majorBlunderPct: Int? = null,
    val timingOptPct: Int? = null,
    val timingGrade: String = "N/A",
    val leakedTurnsPerGame: Double? = null,
    val rolling25Verdict: RollingLuckSkillVerdictKt = RollingLuckSkillVerdictKt()
)

data class LeadStateZoneStatsKt(
    val zone: String = "NEUTRAL",
    val label: String = "Neutral Lead",
    val rangeLabel: String = "45–55% Lead EV",
    val icon: String = "⚪",
    val battlesCount: Int = 0,
    val weightedN: Double = 0.0,
    val sharePct: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val actualWinPct: Double? = null,
    val expectedBmfPct: Double? = null,
    val avgLeadPct: Double? = null,
    val totalWae: Double? = null,
    val avgWaePct: Double? = null,
    val alignFlipWae: Double? = null,
    val avgAlignFlipPct: Double? = null,
    val closeoutWae: Double? = null,
    val avgCloseoutPct: Double? = null,
    val avgEq: Int? = null,
    val eqAuditedCount: Int = 0,
    val avgEvLostPct: Double? = null,
    val timingOptPct: Int? = null,
    val timingGrade: String = "N/A",
    val leakedTurnsPerGame: Double? = null,
    val lowSample: Boolean = true
)

data class LeadStatePerformanceSummaryKt(
    val zones: List<LeadStateZoneStatsKt> = emptyList(),
    val totalRankedGames: Int = 0,
    val totalWeightedN: Double = 0.0,
    val overallWinPct: Double? = null,
    val overallBmfPct: Double? = null,
    val overallAvgWaePct: Double? = null,
    val overallAvgEq: Int? = null,
    val overallEqAuditedCount: Int = 0,
    val overallTimingOptPct: Int? = null,
    val overallLeakedTurnsPerGame: Double? = null,
    val diagnosticSummary: String = ""
)

data class TeamAttributionRowKt(
    val teamKey: String = "",
    val teamName: String = "",
    val teamMons: List<String> = emptyList(),
    val primaryFormat: LeagueFormatClassificationKt = LeagueFormatClassificationKt(),
    val games: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val winPct: Int = 0,
    val rankedGames: Int = 0,
    val avgBmfPct: Double? = null,
    val totalWae: Double? = null,
    val avgWaePct: Double? = null,
    val avgEq: Int? = null,
    val eqAuditedCount: Int = 0,
    val timingOptPct: Int? = null,
    val timingGrade: String = "N/A",
    val netEloDelta: Int? = null,
    val tag: String = "BALANCED",
    val tagLabel: String = "⚖️ Balanced"
)

data class SetFatigueBucketKt(
    val bucketKey: String = "1",
    val label: String = "Set #1",
    val setsCount: Int = 0,
    val battlesCount: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val winPct: Int? = null,
    val avgBmfPct: Double? = null,
    val avgWaePct: Double? = null,
    val avgEq: Int? = null,
    val avgSetScore: Int? = null,
    val avgSetGrade: String = "N/A",
    val timingOptPct: Int? = null,
    val leakedTurnsPerGame: Double? = null,
    val blunderRate: Double? = null,
    val lowSample: Boolean = true
)

data class SetCoachTrendPointKt(
    val setId: String = "",
    val dayKey: String = "",
    val setNumberInDay: Int = 1,
    val timestampMs: Long = 0L,
    val setScore: Int = 85,
    val setGrade: String = "A",
    val wins: Int = 0,
    val losses: Int = 0,
    val recordLabel: String = "0W-0L",
    val timingGrade: String = "N/A",
    val eloAfter: Int? = null,
    val simDepth: Int = 2
)

data class TimeOfDayBucketKt(
    val key: String = "MORNING",
    val label: String = "Morning",
    val rangeLabel: String = "5am–11am",
    val icon: String = "🌅",
    val battlesCount: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val winPct: Int? = null,
    val avgWaePct: Double? = null,
    val timingOptPct: Int? = null,
    val lowSample: Boolean = true
)

data class MomentumSliceKt(
    val battlesCount: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val winPct: Int? = null,
    val avgWaePct: Double? = null,
    val blunderRate: Double? = null,
    val lowSample: Boolean = true
)

data class PostLossMomentumStatsKt(
    val postLossRapid: MomentumSliceKt = MomentumSliceKt(),
    val postLossPaced: MomentumSliceKt = MomentumSliceKt(),
    val holeRecovery02: MomentumSliceKt = MomentumSliceKt(),
    val recentLossStreakCount: Int = 0,
    val recentStreakStatus: String = "CALM",
    val recentStreakAvgBmfPct: Double? = null,
    val recentStreakAvgWaePct: Double? = null
)

data class TiltCalloutKt(
    val kind: String = "CALM_STEADY",
    val severity: String = "info",
    val badge: String = "",
    val message: String = ""
)

data class FatigueAndTiltDiagnosticsKt(
    val setBuckets: List<SetFatigueBucketKt> = emptyList(),
    val timeBuckets: List<TimeOfDayBucketKt> = emptyList(),
    val momentum: PostLossMomentumStatsKt = PostLossMomentumStatsKt(),
    val callouts: List<TiltCalloutKt> = emptyList(),
    val setFatigueDetected: Boolean = false,
    val rapidRequeueTiltDetected: Boolean = false
)

data class EloTiltAnalyticsReportKt(
    val visibility: EloTiltVisibilityKt = EloTiltVisibilityKt(),
    val trajectory: EloTrajectorySeriesKt = EloTrajectorySeriesKt(),
    val luckVsSkillFull: LuckVsSkillSeriesKt = LuckVsSkillSeriesKt(),
    val luckVsSkillLast25: LuckVsSkillSeriesKt = LuckVsSkillSeriesKt(),
    val leadState: LeadStatePerformanceSummaryKt = LeadStatePerformanceSummaryKt(),
    val teamMatrix: List<TeamAttributionRowKt> = emptyList(),
    val fatigueAndTilt: FatigueAndTiltDiagnosticsKt = FatigueAndTiltDiagnosticsKt(),
    val setGradeSeries: List<SetCoachTrendPointKt> = emptyList()
)

object EloTiltAnalyticsEngine {

    private fun round1(v: Double): Double = (v * 10.0).roundToInt() / 10.0
    private fun round2(v: Double): Double = (v * 100.0).roundToInt() / 100.0
    private fun round3(v: Double): Double = (v * 1000.0).roundToInt() / 1000.0
    private fun round4(v: Double): Double = (v * 10000.0).roundToInt() / 10000.0

    fun resolveEloTiltVisibility(rawTier: String?): EloTiltVisibilityKt {
        val t = (rawTier ?: "free").trim().lowercase(Locale.US)
        val isSupporterPlus = t == "supporter" || t == "base" || t == "pro" || t == "comp" || t == "vip"
        val isProPlus = t == "pro" || t == "comp" || t == "vip"
        return EloTiltVisibilityKt(
            tier = t.ifEmpty { "free" },
            canViewCoreTrajectory = true,
            canViewLuckVsWae = true,
            canViewPastSeasons = isSupporterPlus,
            canViewTeamMatrix = isSupporterPlus,
            canViewFatigueAndTilt = isProPlus,
            canViewSetAuditTiltNudge = t == "vip"
        )
    }

    fun sanitizeTrajectoryElo(raw: Int?): Int? {
        if (raw == null) return null
        return if (raw in 300..3800) raw else null
    }

    fun classifyLeagueFormat(rawLeague: String?): LeagueFormatClassificationKt {
        val stripped = OverlayService.stripLeagueCpSuffixStatic(rawLeague ?: "GREAT LEAGUE")
        val upper = stripped.ifBlank { "GREAT LEAGUE" }.uppercase(Locale.US)
        val display = OverlayService.formatLeagueDisplayLabelStatic(stripped.ifBlank { "GREAT LEAGUE" })
        val cpCap = OverlayService.getLeagueCpCapStatic(upper, null)

        val baseTier: String = when {
            cpCap <= 500 || upper.contains("LITTLE") -> "LITTLE"
            cpCap <= 1500 || (upper.contains("GREAT") && !upper.contains("ULTRA") && !upper.contains("MASTER")) -> "GREAT"
            cpCap <= 2500 || upper.contains("ULTRA") -> "ULTRA"
            else -> "MASTER"
        }

        val variant: String = when {
            upper.contains("MEGA") -> "MEGA"
            upper == "GREAT LEAGUE" || upper == "ULTRA LEAGUE" || upper == "MASTER LEAGUE" || upper == "LITTLE CUP" -> "OPEN"
            else -> "LIMITED"
        }

        val shape: String = when (variant) {
            "OPEN" -> "circle"
            "MEGA" -> "diamond"
            else -> "triangle"
        }
        val symbol: String = when (variant) {
            "OPEN" -> "●"
            "MEGA" -> "◆"
            else -> "▲"
        }

        val (colorDark, colorLight) = when (baseTier) {
            "GREAT" -> 0xFF38BDF8.toInt() to 0xFF0284C7.toInt()
            "ULTRA" -> 0xFFFACC15.toInt() to 0xFFB45309.toInt()
            "MASTER" -> 0xFFC084FC.toInt() to 0xFF7C3AED.toInt()
            else -> 0xFF34D399.toInt() to 0xFF059669.toInt()
        }

        val shortLabel: String = when {
            upper == "GREAT LEAGUE" -> "GL"
            upper == "ULTRA LEAGUE" -> "UL"
            upper == "MASTER LEAGUE" -> "ML"
            upper == "MEGA GREAT LEAGUE" -> "Mega GL"
            upper == "MEGA ULTRA LEAGUE" -> "Mega UL"
            upper == "MEGA MASTER LEAGUE" -> "Mega ML"
            upper == "MASTER PREMIER" -> "ML Premier"
            upper == "ULTRA PREMIER" -> "UL Premier"
            display.length > 14 -> display
                .replace(Regex("\\s+Edition$", RegexOption.IGNORE_CASE), "")
                .replace(Regex("\\s+League$", RegexOption.IGNORE_CASE), "")
                .take(14)
                .trim()
            else -> display
        }

        return LeagueFormatClassificationKt(
            formatKey = upper,
            leagueLabel = display,
            shortLabel = shortLabel,
            baseTier = baseTier,
            variant = variant,
            shape = shape,
            symbol = symbol,
            colorDark = colorDark,
            colorLight = colorLight
        )
    }

    private fun getLocalDayKey(tsMs: Long): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return fmt.format(Date(tsMs))
    }

    private fun computeTimingGradeFromCounts(eligible: Int, optimal: Int, leaked: Int): String {
        if (eligible <= 0) return "N/A"
        val pct = ((optimal * 100.0) / eligible).roundToInt()
        return when {
            leaked == 0 && pct >= 95 -> "S"
            pct >= 82 && leaked <= 3 -> "A"
            pct >= 68 && leaked <= 6 -> "B"
            pct >= 50 -> "C"
            else -> "D"
        }
    }

    private data class CanonicalTeamMetaKt(
        val teamKey: String,
        val teamName: String,
        val teamMons: List<String>
    )

    private fun buildCanonicalTeamMeta(entry: BattleLogEntry, presets: List<TeamPreset>): CanonicalTeamMetaKt {
        val matched: TeamPreset? = presets.find { p ->
            (entry.presetId.isNotBlank() && p.id == entry.presetId) ||
                (entry.userTeamName.isNotBlank() && p.name.equals(entry.userTeamName, ignoreCase = true))
        }
        val rawMons: List<String> = if (entry.userPokemon.isNotEmpty()) {
            entry.userPokemon.take(3).map { it.trim() }.filter { it.isNotEmpty() }
        } else {
            matched?.pokemon?.take(3)?.map { it.name.trim() }?.filter { it.isNotEmpty() } ?: emptyList()
        }
        val teamName = matched?.name?.takeIf { it.isNotBlank() }
            ?: entry.userTeamName.trim().takeIf { it.isNotBlank() }
            ?: rawMons.joinToString(" / ").takeIf { it.isNotBlank() }
            ?: "Unnamed Team"
        val monsSig = rawMons.joinToString(",") { it.lowercase(Locale.US) }
        val teamKey = if (monsSig.isNotEmpty()) monsSig else "name:${teamName.lowercase(Locale.US)}"
        return CanonicalTeamMetaKt(teamKey = teamKey, teamName = teamName, teamMons = rawMons)
    }

    fun computeBattleRequeueRestSec(prevTsMs: Long, nextTsMs: Long, nextDurationSec: Double?): Double? {
        val deltaMs = nextTsMs - prevTsMs
        if (deltaMs <= 0L || deltaMs > 30L * 60_000L) return null
        if (getLocalDayKey(prevTsMs) != getLocalDayKey(nextTsMs)) return null
        val dur = nextDurationSec ?: return null
        if (dur < 20.0 || dur > 360.0) return null
        return (deltaMs / 1000.0) - dur
    }

    private data class QualityV2ComponentsKt(
        val leadProb: Double,
        val leadZone: String,
        val leadLuck: Double,
        val backlineLuck: Double,
        val alignFlipWae: Double,
        val closeoutWae: Double,
        val totalWae: Double
    )

    private fun resolveQualityZoneKt(q: OverlayService.BattleQualityMetadata): String {
        val z = q.leadZone
        if (z == "FAVORABLE" || z == "NEUTRAL" || z == "UNFAVORABLE") {
            return if (q.schemaVer >= 2) z else classifyLeadZoneKt(q.pPre)
        }
        val lp = if (q.schemaVer >= 2) q.leadProb else q.pPre
        return classifyLeadZoneKt(lp)
    }

    private fun extractQualityV2ComponentsKt(
        q: OverlayService.BattleQualityMetadata,
        isWin: Boolean
    ): QualityV2ComponentsKt {
        val isV2 = q.schemaVer >= 2
        val leadProb = if (isV2) q.leadProb else q.pPre
        val leadZone = resolveQualityZoneKt(q)
        val leadLuck = if (isV2) q.leadLuck else round4(leadProb - 0.5)
        val backlineLuck = if (isV2) q.backlineLuck else round4(q.pPre - leadProb)
        val numericR = if (isWin) 1.0 else 0.0
        val totalWae = if (isV2) q.execWae else round4(numericR - q.pPre)
        val alignFlipWae = if (isV2) q.alignFlipWae else round4(q.pExec - q.pPre)
        val closeoutWae = if (isV2) q.closeoutWae else round4(totalWae - alignFlipWae)
        return QualityV2ComponentsKt(
            leadProb = leadProb,
            leadZone = leadZone,
            leadLuck = leadLuck,
            backlineLuck = backlineLuck,
            alignFlipWae = alignFlipWae,
            closeoutWae = closeoutWae,
            totalWae = totalWae
        )
    }

    private fun defaultResolveQuality(entry: BattleLogEntry, presets: List<TeamPreset>): OverlayService.BattleQualityMetadata? {
        if (entry.opponents.isEmpty() && entry.quality == null && entry.bmfScore != null && entry.execWae != null) {
            val isWin = entry.result.equals("WIN", ignoreCase = true)
            val lp = round4(entry.bmfScore)
            val totalWae = round4((if (isWin) 1.0 else 0.0) - lp)
            return OverlayService.BattleQualityMetadata(
                schemaVer = QUALITY_SCHEMA_VER_KT,
                bmfScore = lp,
                pPre = lp,
                leadProb = lp,
                leadZone = classifyLeadZoneKt(lp),
                leadLuck = round4(lp - 0.5),
                backlineLuck = 0.0,
                alignFlipWae = 0.0,
                closeoutWae = totalWae,
                bmfPercentage = round1(lp * 100.0),
                pExec = lp,
                execWae = totalWae,
                pWin = lp,
                deltaQ = totalWae,
                weight = 1.0,
                weightedResidual = totalWae
            )
        }
        return OverlayService.resolveLogEntryQualityStatic(entry, presets)
    }

    fun buildEloTrajectorySeries(
        entries: List<BattleLogEntry>,
        presets: List<TeamPreset>,
        currentUserElo: Int?,
        isCurrentSeasonScope: Boolean,
        combatMode: String,
        showEstimatedTicks: Boolean,
        showPreR20BackProjection: Boolean,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?
    ): EloTrajectorySeriesKt {
        val cleanLiveElo = if (combatMode == "show6") null else sanitizeTrajectoryElo(currentUserElo)
        val ordered: List<BattleLogEntry> = entries.sortedBy { it.timestampMs }
        if (ordered.isEmpty()) {
            return EloTrajectorySeriesKt()
        }

        val sets: List<CoachSetAcrossDaysKt> = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(ordered) { e ->
            getLocalDayKey(e.timestampMs)
        }
        val entryIdxById: MutableMap<String, Int> = mutableMapOf()
        ordered.forEachIndexed { idx, e -> entryIdxById[e.id] = idx }

        data class FormatCountAcc(
            var count: Int,
            var lastOrder: Int,
            val fmt: LeagueFormatClassificationKt
        )

        data class SetMetaInternal(
            val setId: String,
            val setNumberInDay: Int,
            val startIdx: Int,
            val endIdx: Int,
            val entries: List<BattleLogEntry>,
            val wins: Int,
            val losses: Int,
            val recordLabel: String,
            val primaryFormat: LeagueFormatClassificationKt,
            val isMixedLeague: Boolean,
            val leagueMixSummary: String?,
            var startElo: Int?,
            var endElo: Int?,
            var eloDelta: Int?,
            val avgBmfPct: Double?,
            val timingGrade: String
        )

        val setMetas: MutableList<SetMetaInternal> = mutableListOf()
        for (s in sets) {
            val firstIdx = entryIdxById[s.entries.first().id] ?: 0
            val lastIdx = entryIdxById[s.entries.last().id] ?: firstIdx
            val wins = s.entries.count { it.result.equals("WIN", ignoreCase = true) }
            val losses = s.entries.count { it.result.equals("LOSS", ignoreCase = true) }

            val formatCounts: MutableMap<String, FormatCountAcc> = mutableMapOf()
            var bmfSum = 0.0
            var bmfW = 0.0
            var elig = 0
            var opt = 0
            var leak = 0

            s.entries.forEachIndexed { localIdx, e ->
                val fmt = classifyLeagueFormat(e.league)
                val prev = formatCounts[fmt.formatKey]
                if (prev != null) {
                    prev.count += 1
                    prev.lastOrder = localIdx
                } else {
                    formatCounts[fmt.formatKey] = FormatCountAcc(1, localIdx, fmt)
                }
                val q = qualityResolver(e)
                if (q != null && q.weight > 0.0) {
                    bmfSum += q.weight * q.pPre
                    bmfW += q.weight
                }
                val mt = e.coachAudit?.moveTiming
                if (mt != null && mt.eligibleCount > 0) {
                    elig += mt.eligibleCount
                    opt += mt.optimalCount + mt.tacticalOverrideCount
                    leak += mt.avoidableTurnsLeaked
                }
            }

            val sortedFormats: List<FormatCountAcc> = formatCounts.values.sortedWith(
                compareByDescending<FormatCountAcc> { it.count }.thenByDescending { it.lastOrder }
            )
            val primaryFormat = sortedFormats.firstOrNull()?.fmt ?: classifyLeagueFormat("GREAT LEAGUE")
            val isMixed = sortedFormats.size > 1
            val mixSummary = if (isMixed) {
                sortedFormats.joinToString(", ") { "${it.fmt.shortLabel} (${it.count}/${s.entries.size})" }
            } else null

            val battleElos: List<Int?> = s.entries.map {
                if (combatMode == "show6") null else sanitizeTrajectoryElo(it.userElo)
            }
            val explicitPostSetElo: Int? = if (combatMode == "show6") null else s.entries.mapNotNull {
                sanitizeTrajectoryElo(it.postSetElo)
            }.lastOrNull()
            val firstNonNull = battleElos.firstOrNull { it != null }
            val lastNonNull = battleElos.lastOrNull { it != null }
            val isR20Backfill = battleElos.firstOrNull() == null && lastNonNull != null

            setMetas.add(
                SetMetaInternal(
                    setId = s.setId,
                    setNumberInDay = s.setNumberByDay[s.dayKeys.firstOrNull().orEmpty()] ?: 1,
                    startIdx = firstIdx,
                    endIdx = lastIdx,
                    entries = s.entries,
                    wins = wins,
                    losses = losses,
                    recordLabel = "${wins}W-${losses}L",
                    primaryFormat = primaryFormat,
                    isMixedLeague = isMixed,
                    leagueMixSummary = mixSummary,
                    startElo = if (isR20Backfill) null else firstNonNull,
                    endElo = explicitPostSetElo ?: if (isR20Backfill) lastNonNull else null,
                    eloDelta = null,
                    avgBmfPct = if (bmfW > 0.0) round1((bmfSum / bmfW) * 100.0) else null,
                    timingGrade = computeTimingGradeFromCounts(elig, opt, leak)
                )
            )
        }

        val firstRankedSetIdx = setMetas.indexOfFirst { it.startElo != null }
        for (k in setMetas.indices) {
            val cur = setMetas[k]
            if (cur.endElo != null) continue
            if (k + 1 < setMetas.size) {
                val next = setMetas[k + 1]
                val nextFirstElo = next.startElo ?: next.entries.mapNotNull {
                    if (combatMode == "show6") null else sanitizeTrajectoryElo(it.userElo)
                }.firstOrNull()
                if (combatMode != "show6" && nextFirstElo != null) {
                    if (cur.startElo != null || (cur.entries.size >= 5 && firstRankedSetIdx > 0 && k == firstRankedSetIdx - 1)) {
                        cur.endElo = nextFirstElo
                    }
                }
            } else if (isCurrentSeasonScope && cleanLiveElo != null) {
                if (cur.startElo == null || cleanLiveElo != cur.startElo || cur.entries.size >= 5) {
                    cur.endElo = cleanLiveElo
                }
            }
        }
        for (sm in setMetas) {
            val sE = sm.startElo
            val eE = sm.endElo
            if (sE != null && eE != null) sm.eloDelta = eE - sE
        }

        val firstSet = setMetas.first()
        val needsStartBaseline = combatMode != "show6" &&
            firstSet.startElo != null &&
            (setMetas.any { it.endElo != null } || setMetas.size > 1)

        val points: MutableList<TrajectoryPointKt> = mutableListOf()
        if (needsStartBaseline && firstSet.startElo != null) {
            val firstTeam = buildCanonicalTeamMeta(ordered.first(), presets)
            points.add(
                TrajectoryPointKt(
                    pointIndex = 0,
                    isStartBaseline = true,
                    battleId = ordered.first().id,
                    setId = firstSet.setId,
                    setNumberInDay = firstSet.setNumberInDay,
                    battleIndexInSet = 0,
                    timestampMs = ordered.first().timestampMs,
                    result = null,
                    verifiedElo = firstSet.startElo,
                    estimatedElo = firstSet.startElo,
                    estimateKind = "NONE",
                    setRecordLabel = "Start Anchor",
                    teamKey = firstTeam.teamKey,
                    teamName = firstTeam.teamName,
                    teamMons = firstTeam.teamMons,
                    format = firstSet.primaryFormat,
                    isMixedLeagueSet = firstSet.isMixedLeague,
                    leagueMixSummary = firstSet.leagueMixSummary,
                    cumWae = 0.0,
                    timingGrade = "N/A"
                )
            )
        }

        val setMetaByBattleIdx: MutableMap<Int, Pair<SetMetaInternal, Int>> = mutableMapOf()
        for (sm in setMetas) {
            sm.entries.forEachIndexed { localIdx, e ->
                entryIdxById[e.id]?.let { bIdx ->
                    setMetaByBattleIdx[bIdx] = sm to (localIdx + 1)
                }
            }
        }

        var cumWins = 0
        var cumLosses = 0
        var cumWae = 0.0
        val recentRes: MutableList<Int> = mutableListOf()
        var prevStampedBattleElo: Int? = firstSet.startElo

        for (i in ordered.indices) {
            val e = ordered[i]
            val isWin = e.result.equals("WIN", ignoreCase = true)
            if (isWin) cumWins++ else cumLosses++
            val cumTotal = cumWins + cumLosses
            recentRes.add(if (isWin) 1 else 0)
            if (recentRes.size > 10) recentRes.removeAt(0)
            val rolling10 = round1((recentRes.sum() * 100.0) / recentRes.size)

            val q = qualityResolver(e)
            if (q != null && q.weight > 0.0) {
                cumWae += q.weight * q.execWae
            }

            val link = setMetaByBattleIdx[i]
            val sm = link?.first ?: firstSet
            val localSlot = link?.second ?: 1
            val isEndOfSet = i == sm.endIdx
            val battleStampedElo = if (combatMode == "show6") null else sanitizeTrajectoryElo(e.userElo)

            var verifiedElo: Int? = null
            if (combatMode != "show6") {
                if (isEndOfSet && sm.endElo != null) {
                    verifiedElo = sm.endElo
                } else if (battleStampedElo != null && prevStampedBattleElo != null &&
                    battleStampedElo != prevStampedBattleElo && i > sm.startIdx
                ) {
                    verifiedElo = battleStampedElo
                } else if (!needsStartBaseline && i == 0 && battleStampedElo != null && sm.endElo == null) {
                    verifiedElo = battleStampedElo
                }
            }
            if (battleStampedElo != null) prevStampedBattleElo = battleStampedElo

            val tm = buildCanonicalTeamMeta(e, presets)
            points.add(
                TrajectoryPointKt(
                    pointIndex = points.size,
                    isStartBaseline = false,
                    battleId = e.id,
                    setId = sm.setId,
                    setNumberInDay = sm.setNumberInDay,
                    battleIndexInSet = localSlot,
                    timestampMs = e.timestampMs,
                    result = if (isWin) "WIN" else "LOSS",
                    verifiedElo = verifiedElo,
                    estimatedElo = verifiedElo,
                    estimateKind = "NONE",
                    eloDeltaFromPrevAnchor = null,
                    cumWins = cumWins,
                    cumLosses = cumLosses,
                    cumTotal = cumTotal,
                    cumWinPct = round1((cumWins * 100.0) / cumTotal),
                    rolling10WinPct = rolling10,
                    setRecordLabel = sm.recordLabel,
                    teamKey = tm.teamKey,
                    teamName = tm.teamName,
                    teamMons = tm.teamMons,
                    format = sm.primaryFormat,
                    isMixedLeagueSet = sm.isMixedLeague,
                    leagueMixSummary = sm.leagueMixSummary,
                    avgBmfPct = if (q != null && q.weight > 0.0) round1(q.pPre * 100.0) else sm.avgBmfPct,
                    cumWae = round2(cumWae),
                    timingGrade = e.coachAudit?.moveTiming?.grade ?: sm.timingGrade
                )
            )
        }

        val anchorIndices: MutableList<Int> = mutableListOf()
        points.forEachIndexed { idx, pt -> if (pt.verifiedElo != null) anchorIndices.add(idx) }

        for (a in 1 until anchorIndices.size) {
            val prevPt = points[anchorIndices[a - 1]]
            val curPt = points[anchorIndices[a]]
            if (prevPt.verifiedElo != null && curPt.verifiedElo != null) {
                points[anchorIndices[a]] = curPt.copy(eloDeltaFromPrevAnchor = curPt.verifiedElo - prevPt.verifiedElo)
            }
        }

        val firstAnchorIdx = anchorIndices.firstOrNull() ?: -1
        val lastAnchorIdx = anchorIndices.lastOrNull() ?: -1
        val hasVerifiedElo = anchorIndices.isNotEmpty() && combatMode != "show6"
        val hasPreR20Unranked = hasVerifiedElo && firstAnchorIdx > 0 && !points.first().isStartBaseline

        if (showEstimatedTicks && hasVerifiedElo) {
            for (a in 0 until anchorIndices.size - 1) {
                val startI = anchorIndices[a]
                val endI = anchorIndices[a + 1]
                val eStart = points[startI].verifiedElo ?: continue
                val eEnd = points[endI].verifiedElo ?: continue
                val span = endI - startI
                if (span <= 1) continue

                var w = 0
                var l = 0
                for (j in (startI + 1)..endI) {
                    if (points[j].result == "WIN") w++ else if (points[j].result == "LOSS") l++
                }
                val net = w - l
                val dE = eEnd - eStart
                val k = if (net != 0) (dE.toDouble() / net.toDouble()).coerceIn(10.0, 22.0) else 14.5
                val residual = (dE.toDouble() - k * net) / span.toDouble()
                var running = eStart.toDouble()
                for (j in (startI + 1) until endI) {
                    val step = if (points[j].result == "WIN") k else -k
                    running += step + residual
                    points[j] = points[j].copy(
                        estimatedElo = running.roundToInt().coerceIn(300, 3800),
                        estimateKind = "BRIDGE"
                    )
                }
                points[endI] = points[endI].copy(estimatedElo = eEnd)
            }
            if (lastAnchorIdx in 0 until points.size - 1) {
                var running = (points[lastAnchorIdx].verifiedElo ?: 1500).toDouble()
                for (j in (lastAnchorIdx + 1) until points.size) {
                    val step = if (points[j].result == "WIN") 14.5 else -14.5
                    running = (running + step).coerceIn(300.0, 3800.0)
                    points[j] = points[j].copy(
                        estimatedElo = running.roundToInt(),
                        estimateKind = "LIVE_TAIL"
                    )
                }
            }
        }

        if (showPreR20BackProjection && hasPreR20Unranked && firstAnchorIdx > 0) {
            var running = (points[firstAnchorIdx].verifiedElo ?: 2000).toDouble()
            for (j in (firstAnchorIdx - 1) downTo 0) {
                val progress = j.toDouble() / max(1, firstAnchorIdx).toDouble()
                val kStep = 14.5 + 5.0 * (1.0 - progress)
                val delta = if (points[j + 1].result == "WIN") kStep else -kStep
                running = (running - delta).coerceIn(1100.0, 3200.0)
                points[j] = points[j].copy(
                    estimatedElo = running.roundToInt(),
                    estimateKind = "PRE_R20_BACKPROJ"
                )
            }
        }

        val changeMarkers: MutableList<TrajectoryChangeMarkerKt> = mutableListOf()
        val battlePointsStart = if (needsStartBaseline) 1 else 0
        var prevTeamKey = ""
        var prevFormatKey = ""
        for (idx in battlePointsStart until points.size) {
            val pt = points[idx]
            if (idx == battlePointsStart) {
                prevTeamKey = pt.teamKey
                prevFormatKey = pt.format.formatKey
                continue
            }
            val teamChanged = pt.teamKey != prevTeamKey
            val leagueChanged = pt.format.formatKey != prevFormatKey
            if (teamChanged || leagueChanged) {
                val kind = when {
                    teamChanged && leagueChanged -> "BOTH"
                    leagueChanged -> "LEAGUE"
                    else -> "TEAM"
                }
                val label = when (kind) {
                    "LEAGUE" -> "${pt.format.symbol} ${pt.format.shortLabel}"
                    "TEAM" -> "🔄 ${pt.teamName.take(14)}"
                    else -> "${pt.format.symbol} ${pt.format.shortLabel} · ${pt.teamName.take(10)}"
                }
                changeMarkers.add(
                    TrajectoryChangeMarkerKt(
                        pointIndex = pt.pointIndex,
                        kind = kind,
                        label = label,
                        teamName = pt.teamName,
                        teamMons = pt.teamMons,
                        leagueLabel = pt.format.leagueLabel,
                        format = pt.format
                    )
                )
                prevTeamKey = pt.teamKey
                prevFormatKey = pt.format.formatKey
            }
        }

        val rotationBands: MutableList<LeagueRotationBandKt> = mutableListOf()
        val offset = if (needsStartBaseline) 1 else 0
        for (sm in setMetas) {
            val pStart = sm.startIdx + offset
            val pEnd = sm.endIdx + offset
            val lastBand = rotationBands.lastOrNull()
            if (lastBand != null && lastBand.format.formatKey == sm.primaryFormat.formatKey) {
                val smDelta = sm.eloDelta
                val combinedDelta = when {
                    lastBand.netEloDelta != null && smDelta != null -> lastBand.netEloDelta + smDelta
                    lastBand.netEloDelta != null -> lastBand.netEloDelta
                    else -> smDelta
                }
                rotationBands[rotationBands.lastIndex] = lastBand.copy(
                    endPointIndex = pEnd,
                    setsCount = lastBand.setsCount + 1,
                    battlesCount = lastBand.battlesCount + sm.entries.size,
                    wins = lastBand.wins + sm.wins,
                    losses = lastBand.losses + sm.losses,
                    netEloDelta = combinedDelta
                )
            } else {
                rotationBands.add(
                    LeagueRotationBandKt(
                        format = sm.primaryFormat,
                        startPointIndex = pStart,
                        endPointIndex = pEnd,
                        setsCount = 1,
                        battlesCount = sm.entries.size,
                        wins = sm.wins,
                        losses = sm.losses,
                        netEloDelta = sm.eloDelta
                    )
                )
            }
        }

        data class ImpactAcc(
            val format: LeagueFormatClassificationKt,
            var setsCount: Int = 0,
            var battlesCount: Int = 0,
            var wins: Int = 0,
            var losses: Int = 0,
            var eloDeltaSum: Int = 0,
            var hasEloDelta: Boolean = false,
            var bmfSum: Double = 0.0,
            var waeSum: Double = 0.0,
            var wSum: Double = 0.0
        )

        val impactMap: MutableMap<String, ImpactAcc> = mutableMapOf()
        for (sm in setMetas) {
            val key = sm.primaryFormat.formatKey
            val acc = impactMap.getOrPut(key) { ImpactAcc(sm.primaryFormat) }
            acc.setsCount += 1
            acc.battlesCount += sm.entries.size
            acc.wins += sm.wins
            acc.losses += sm.losses
            sm.eloDelta?.let {
                acc.eloDeltaSum += it
                acc.hasEloDelta = true
            }
            for (e in sm.entries) {
                val q = qualityResolver(e)
                if (q != null && q.weight > 0.0) {
                    acc.bmfSum += q.weight * q.pPre
                    acc.waeSum += q.weight * q.execWae
                    acc.wSum += q.weight
                }
            }
        }

        val leagueImpacts: List<LeagueEloImpactRowKt> = impactMap.values
            .sortedByDescending { it.battlesCount }
            .map { x ->
                LeagueEloImpactRowKt(
                    format = x.format,
                    setsCount = x.setsCount,
                    battlesCount = x.battlesCount,
                    wins = x.wins,
                    losses = x.losses,
                    winPct = if (x.battlesCount > 0) ((x.wins * 100.0) / x.battlesCount).roundToInt() else 0,
                    netEloDelta = if (x.hasEloDelta) x.eloDeltaSum else null,
                    avgBmfPct = if (x.wSum > 0.0) round1((x.bmfSum / x.wSum) * 100.0) else null,
                    avgWaePct = if (x.wSum > 0.0) round1((x.waeSum / x.wSum) * 100.0) else null
                )
            }

        val verifiedValues: List<Int> = anchorIndices.mapNotNull { points[it].verifiedElo }
        val firstElo = verifiedValues.firstOrNull()
        val latestElo = verifiedValues.lastOrNull()
        val peakElo = verifiedValues.maxOrNull()
        val minElo = verifiedValues.minOrNull()
        val netDelta = if (firstElo != null && latestElo != null && verifiedValues.size >= 2) {
            latestElo - firstElo
        } else null

        return EloTrajectorySeriesKt(
            points = points.toList(),
            changeMarkers = changeMarkers.toList(),
            rotationBands = rotationBands.toList(),
            leagueImpacts = leagueImpacts,
            distinctFormatCount = leagueImpacts.size,
            verifiedAnchorCount = anchorIndices.size,
            hasVerifiedElo = hasVerifiedElo,
            defaultChartMode = if (hasVerifiedElo) "elo" else "winrate",
            hasPreR20UnrankedSegment = hasPreR20Unranked,
            firstVerifiedElo = firstElo,
            latestVerifiedElo = latestElo,
            peakVerifiedElo = peakElo,
            minVerifiedElo = minElo,
            netSeasonEloDelta = netDelta
        )
    }

    fun computeRollingLuckSkillVerdict(
        entries: List<BattleLogEntry>,
        presets: List<TeamPreset>,
        windowLimit: Int,
        currentUserElo: Int?,
        isCurrentSeasonScope: Boolean,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?
    ): RollingLuckSkillVerdictKt {
        val ordered = entries.sortedBy { it.timestampMs }
        val slice = if (ordered.size > windowLimit) ordered.takeLast(windowLimit) else ordered

        var wins = 0
        var losses = 0
        var ranked = 0
        var bmfSum = 0.0
        var waeSum = 0.0
        var wSum = 0.0
        var eqSum = 0.0
        var eqWSum = 0.0
        var eqAuditedCount = 0
        var elig = 0
        var opt = 0

        for (e in slice) {
            if (e.result.equals("WIN", ignoreCase = true)) wins++ else losses++
            val q = qualityResolver(e)
            if (q != null && q.weight > 0.0) {
                ranked++
                bmfSum += q.weight * q.pPre
                waeSum += q.weight * q.execWae
                wSum += q.weight
            }
            val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(e.coachAudit)
            if (eqRes.eqAvailable && eqRes.eqRaw != null) {
                val eqW = if (q != null && q.weight > 0.0) q.weight else 1.0
                eqSum += eqW * eqRes.eqRaw
                eqWSum += eqW
                eqAuditedCount++
            }
            val mt = e.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                elig += mt.eligibleCount
                opt += mt.optimalCount + mt.tacticalOverrideCount
            }
        }

        val elosInSlice = slice.mapNotNull { sanitizeTrajectoryElo(it.userElo) }
        val explicitLastPost = slice.mapNotNull { sanitizeTrajectoryElo(it.postSetElo) }.lastOrNull()
        val startSliceElo = elosInSlice.firstOrNull()
        val cleanLive = sanitizeTrajectoryElo(currentUserElo)
        val endSliceElo = if (isCurrentSeasonScope && cleanLive != null) cleanLive
        else explicitLastPost ?: if (elosInSlice.size >= 2) elosInSlice.last() else null
        val windowDelta = if (startSliceElo != null && endSliceElo != null &&
            (elosInSlice.size >= 2 || endSliceElo != startSliceElo)
        ) endSliceElo - startSliceElo else null

        val avgBmfPct = if (wSum > 0.0) round1((bmfSum / wSum) * 100.0) else null
        val cumWae = if (wSum > 0.0) round2(waeSum) else null
        val avgWaePct = if (wSum > 0.0) round1((waeSum / wSum) * 100.0) else null
        val avgEq = if (eqWSum > 0.0) (eqSum / eqWSum).roundToInt() else null
        val timingOptPct = if (elig > 0) ((opt * 100.0) / elig).roundToInt() else null

        if (ranked < 5 || avgBmfPct == null || cumWae == null) {
            return RollingLuckSkillVerdictKt(
                kind = "INSUFFICIENT_DATA",
                headline = "Log ${max(0, 5 - ranked)} more complete battles for Luck vs. Skill diagnosis",
                detail = "Need at least 5 battles with opponent species revealed to separate matchmaking RNG (BMF v2) from execution skill (WAE).",
                windowBattles = slice.size,
                rankedBattles = ranked,
                wins = wins,
                losses = losses,
                avgBmfPct = avgBmfPct,
                cumSkillWae = cumWae,
                avgWaePct = avgWaePct,
                avgEq = avgEq,
                eqAuditedCount = eqAuditedCount,
                timingOptPct = timingOptPct,
                windowEloDelta = windowDelta
            )
        }

        val eloPrefix = if (windowDelta != null) "${if (windowDelta >= 0) "+$windowDelta" else "$windowDelta"} ELO across " else ""
        val waeSign = if (cumWae >= 0.0) "+" else ""
        val waeFmt = String.format(Locale.US, "%.1f", cumWae)
        val eqTail = if (avgEq != null) " · EQ $avgEq" else ""
        val timingTail = if (timingOptPct != null) " · $timingOptPct% optimal timing" else ""

        val (kind, headline, detail) = when {
            avgBmfPct < 46.0 && cumWae >= 0.6 -> Triple(
                "UNLUCKY_STRONG_PLAY",
                "🛡️ Rough Matchmaking Luck, Strong Execution — Stay the Course",
                "${eloPrefix}your last ${slice.size} battles (${wins}W-${losses}L): Avg BMF v2 was only $avgBmfPct%, yet you generated $waeSign$waeFmt Execution WAE$eqTail$timingTail. Don't panic-swap your team!"
            )
            avgBmfPct > 54.0 && cumWae <= -0.6 -> Triple(
                "LUCKY_SLOPPY_PLAY",
                "⚠️ Favorable Matchups Masking Execution Leaks",
                "${eloPrefix}your last ${slice.size} battles (${wins}W-${losses}L): Avg BMF v2 was $avgBmfPct%, but Execution WAE was $waeSign$waeFmt$eqTail$timingTail. Review recent shield & swap turning points before climbing higher."
            )
            cumWae >= 1.0 && avgBmfPct >= 46.0 -> Triple(
                "SKILL_SURGE",
                "🚀 Climbing on Sharp Execution",
                "${eloPrefix}your last ${slice.size} battles (${wins}W-${losses}L): $waeSign$waeFmt Execution WAE on $avgBmfPct% Avg BMF v2$eqTail$timingTail. Your shield calls and pacing are driving real gains."
            )
            cumWae <= -1.0 && avgBmfPct >= 46.0 -> Triple(
                "EXECUTION_DIP",
                "🎯 Execution Drag (Not Bad Alignment)",
                "${eloPrefix}your last ${slice.size} battles (${wins}W-${losses}L): Matchups averaged $avgBmfPct% BMF v2, but Execution WAE slipped to $waeSign$waeFmt$eqTail$timingTail. Check recent Set Audits for shield or timing habits."
            )
            else -> Triple(
                "NEUTRAL_VARIANCE",
                "⚖️ Balanced Matchups & Steady Execution",
                "${eloPrefix}your last ${slice.size} battles (${wins}W-${losses}L): Avg BMF v2 $avgBmfPct% with $waeSign$waeFmt Execution WAE$eqTail$timingTail. Results closely match matchup expectations."
            )
        }

        return RollingLuckSkillVerdictKt(
            kind = kind,
            headline = headline,
            detail = detail,
            windowBattles = slice.size,
            rankedBattles = ranked,
            wins = wins,
            losses = losses,
            avgBmfPct = avgBmfPct,
            cumSkillWae = cumWae,
            avgWaePct = avgWaePct,
            avgEq = avgEq,
            eqAuditedCount = eqAuditedCount,
            timingOptPct = timingOptPct,
            windowEloDelta = windowDelta
        )
    }

    fun buildLuckVsSkillSeries(
        entries: List<BattleLogEntry>,
        presets: List<TeamPreset>,
        windowMode: String,
        currentUserElo: Int?,
        isCurrentSeasonScope: Boolean,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?,
        leadFilter: String = "ALL"
    ): LuckVsSkillSeriesKt {
        val ordered = entries.sortedBy { it.timestampMs }
        val scoped = if (windowMode == "last25" && ordered.size > 25) ordered.takeLast(25) else ordered

        val points: MutableList<LuckSkillPointKt> = mutableListOf()
        var cumActual = 0.0
        var cumLuck = 0.0
        var cumLeadLuck = 0.0
        var cumBacklineLuck = 0.0
        var cumSkill = 0.0
        var cumAlignFlip = 0.0
        var cumCloseout = 0.0
        var cumRes = 0.0
        var totalW = 0.0
        var bmfSum = 0.0
        var leadProbSum = 0.0
        var eqSum = 0.0
        var eqWSum = 0.0
        var eqAuditedBattles = 0
        var evLostSum = 0.0
        var majorBlunderBattles = 0
        var elig = 0
        var opt = 0
        var leak = 0
        var auditedTimingBattles = 0

        for (e in scoped) {
            val q = qualityResolver(e) ?: continue
            if (q.weight <= 0.0) continue
            val isWin = e.result.equals("WIN", ignoreCase = true)
            val v2 = extractQualityV2ComponentsKt(q, isWin)
            if (leadFilter != "ALL" && v2.leadZone != leadFilter) continue
            val r = if (isWin) 1.0 else 0.0

            cumActual += q.weight * (r - 0.5)
            cumLuck += q.weight * (q.pPre - 0.5)
            cumLeadLuck += q.weight * v2.leadLuck
            cumBacklineLuck += q.weight * v2.backlineLuck
            cumSkill += q.weight * v2.totalWae
            cumAlignFlip += q.weight * v2.alignFlipWae
            cumCloseout += q.weight * v2.closeoutWae
            cumRes += q.weight * (r - q.pPre)
            totalW += q.weight
            bmfSum += q.weight * q.pPre
            leadProbSum += q.weight * v2.leadProb

            val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(e.coachAudit)
            if (eqRes.eqAvailable && eqRes.eqRaw != null && eqRes.evLost != null) {
                eqSum += q.weight * eqRes.eqRaw
                eqWSum += q.weight
                evLostSum += q.weight * eqRes.evLost
                eqAuditedBattles++
                if (eqRes.majorBlunderCount > 0) majorBlunderBattles++
            }
            val mt = e.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                elig += mt.eligibleCount
                opt += mt.optimalCount + mt.tacticalOverrideCount
                leak += mt.avoidableTurnsLeaked
                auditedTimingBattles++
            }

            val tm = buildCanonicalTeamMeta(e, presets)
            points.add(
                LuckSkillPointKt(
                    index = points.size + 1,
                    battleId = e.id,
                    timestampMs = e.timestampMs,
                    result = if (isWin) "WIN" else "LOSS",
                    teamName = tm.teamName,
                    leagueLabel = OverlayService.formatLeagueDisplayLabelStatic(e.league),
                    leadProbPct = round1(v2.leadProb * 100.0),
                    leadZone = v2.leadZone,
                    bmfPct = round1(q.pPre * 100.0),
                    execWae = round3(v2.totalWae),
                    cumActualNet = round2(cumActual),
                    cumLuckNet = round2(cumLuck),
                    cumLeadLuckNet = round2(cumLeadLuck),
                    cumBacklineLuckNet = round2(cumBacklineLuck),
                    cumSkillWae = round2(cumSkill),
                    cumAlignFlipWae = round2(cumAlignFlip),
                    cumCloseoutWae = round2(cumCloseout),
                    cumAlignmentResidual = round2(cumRes)
                )
            )
        }

        return LuckVsSkillSeriesKt(
            leadFilter = leadFilter,
            points = points.toList(),
            totalRankedWeight = round2(totalW),
            finalActualNet = round2(cumActual),
            finalLuckNet = round2(cumLuck),
            finalLeadLuckNet = round2(cumLeadLuck),
            finalBacklineLuckNet = round2(cumBacklineLuck),
            finalSkillWae = round2(cumSkill),
            finalAlignFlipWae = round2(cumAlignFlip),
            finalCloseoutWae = round2(cumCloseout),
            avgLeadPct = if (totalW > 0.0) round1((leadProbSum / totalW) * 100.0) else null,
            avgBmfPct = if (totalW > 0.0) round1((bmfSum / totalW) * 100.0) else null,
            avgWaePct = if (totalW > 0.0) round1((cumSkill / totalW) * 100.0) else null,
            avgEq = if (eqWSum > 0.0) (eqSum / eqWSum).roundToInt() else null,
            eqAuditedBattles = eqAuditedBattles,
            avgEvLostPct = if (eqWSum > 0.0) round1((evLostSum / eqWSum) * 100.0) else null,
            majorBlunderPct = if (eqAuditedBattles > 0) ((majorBlunderBattles * 100.0) / eqAuditedBattles).roundToInt() else null,
            timingOptPct = if (elig > 0) ((opt * 100.0) / elig).roundToInt() else null,
            timingGrade = computeTimingGradeFromCounts(elig, opt, leak),
            leakedTurnsPerGame = if (auditedTimingBattles > 0) round1(leak.toDouble() / auditedTimingBattles) else null,
            rolling25Verdict = computeRollingLuckSkillVerdict(
                entries = ordered,
                presets = presets,
                windowLimit = 25,
                currentUserElo = currentUserElo,
                isCurrentSeasonScope = isCurrentSeasonScope,
                qualityResolver = qualityResolver
            )
        )
    }

    fun buildLeadStatePerformance(
        entries: List<BattleLogEntry>,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?
    ): LeadStatePerformanceSummaryKt {
        data class ZoneDef(val zone: String, val label: String, val rangeLabel: String, val icon: String)
        val zoneDefs: List<ZoneDef> = listOf(
            ZoneDef("FAVORABLE", "Favorable Lead", "≥55% Lead EV", "🟢"),
            ZoneDef("NEUTRAL", "Neutral Lead", "45–55% Lead EV", "⚪"),
            ZoneDef("UNFAVORABLE", "Unfavorable Lead", "<45% Lead EV", "🔴")
        )
        data class ZoneAcc(
            var battlesCount: Int = 0,
            var wins: Int = 0,
            var losses: Int = 0,
            var winWeighted: Double = 0.0,
            var bmfWeighted: Double = 0.0,
            var leadWeighted: Double = 0.0,
            var waeSum: Double = 0.0,
            var alignFlipSum: Double = 0.0,
            var closeoutSum: Double = 0.0,
            var wSum: Double = 0.0,
            var eqSum: Double = 0.0,
            var eqWSum: Double = 0.0,
            var evLostSum: Double = 0.0,
            var eqAudited: Int = 0,
            var elig: Int = 0,
            var opt: Int = 0,
            var leak: Int = 0,
            var timingBattles: Int = 0
        )
        val accMap: LinkedHashMap<String, ZoneAcc> = linkedMapOf(
            "FAVORABLE" to ZoneAcc(),
            "NEUTRAL" to ZoneAcc(),
            "UNFAVORABLE" to ZoneAcc()
        )

        var totalRankedGames = 0
        var totalWeightedN = 0.0
        var totalWinsWeighted = 0.0
        var totalBmfWeighted = 0.0
        var totalWaeWeighted = 0.0
        var totalEqSum = 0.0
        var totalEqWSum = 0.0
        var totalEqAudited = 0
        var totalElig = 0
        var totalOpt = 0
        var totalLeak = 0
        var totalTimingBattles = 0

        for (e in entries) {
            val q = qualityResolver(e) ?: continue
            if (q.weight <= 0.0) continue
            val isWin = e.result.equals("WIN", ignoreCase = true)
            val r = if (isWin) 1.0 else 0.0
            val v2 = extractQualityV2ComponentsKt(q, isWin)
            val acc = accMap[v2.leadZone] ?: continue

            acc.battlesCount++
            if (isWin) acc.wins++ else acc.losses++
            acc.winWeighted += q.weight * r
            acc.bmfWeighted += q.weight * q.pPre
            acc.leadWeighted += q.weight * v2.leadProb
            acc.waeSum += q.weight * v2.totalWae
            acc.alignFlipSum += q.weight * v2.alignFlipWae
            acc.closeoutSum += q.weight * v2.closeoutWae
            acc.wSum += q.weight

            totalRankedGames++
            totalWeightedN += q.weight
            totalWinsWeighted += q.weight * r
            totalBmfWeighted += q.weight * q.pPre
            totalWaeWeighted += q.weight * v2.totalWae

            val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(e.coachAudit)
            if (eqRes.eqAvailable && eqRes.eqRaw != null && eqRes.evLost != null) {
                acc.eqSum += q.weight * eqRes.eqRaw
                acc.eqWSum += q.weight
                acc.evLostSum += q.weight * eqRes.evLost
                acc.eqAudited++
                totalEqSum += q.weight * eqRes.eqRaw
                totalEqWSum += q.weight
                totalEqAudited++
            }

            val mt = e.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                acc.elig += mt.eligibleCount
                acc.opt += mt.optimalCount + mt.tacticalOverrideCount
                acc.leak += mt.avoidableTurnsLeaked
                acc.timingBattles++
                totalElig += mt.eligibleCount
                totalOpt += mt.optimalCount + mt.tacticalOverrideCount
                totalLeak += mt.avoidableTurnsLeaked
                totalTimingBattles++
            }
        }

        val zones: List<LeadStateZoneStatsKt> = zoneDefs.map { zd ->
            val a = accMap[zd.zone]!!
            val sharePct = if (totalRankedGames > 0) ((a.battlesCount * 100.0) / totalRankedGames).roundToInt() else 0
            LeadStateZoneStatsKt(
                zone = zd.zone,
                label = zd.label,
                rangeLabel = zd.rangeLabel,
                icon = zd.icon,
                battlesCount = a.battlesCount,
                weightedN = round2(a.wSum),
                sharePct = sharePct,
                wins = a.wins,
                losses = a.losses,
                actualWinPct = if (a.wSum > 0.0) round1((a.winWeighted / a.wSum) * 100.0) else null,
                expectedBmfPct = if (a.wSum > 0.0) round1((a.bmfWeighted / a.wSum) * 100.0) else null,
                avgLeadPct = if (a.wSum > 0.0) round1((a.leadWeighted / a.wSum) * 100.0) else null,
                totalWae = if (a.wSum > 0.0) round2(a.waeSum) else null,
                avgWaePct = if (a.wSum > 0.0) round1((a.waeSum / a.wSum) * 100.0) else null,
                alignFlipWae = if (a.wSum > 0.0) round2(a.alignFlipSum) else null,
                avgAlignFlipPct = if (a.wSum > 0.0) round1((a.alignFlipSum / a.wSum) * 100.0) else null,
                closeoutWae = if (a.wSum > 0.0) round2(a.closeoutSum) else null,
                avgCloseoutPct = if (a.wSum > 0.0) round1((a.closeoutSum / a.wSum) * 100.0) else null,
                avgEq = if (a.eqWSum > 0.0) (a.eqSum / a.eqWSum).roundToInt() else null,
                eqAuditedCount = a.eqAudited,
                avgEvLostPct = if (a.eqWSum > 0.0) round1((a.evLostSum / a.eqWSum) * 100.0) else null,
                timingOptPct = if (a.elig > 0) ((a.opt * 100.0) / a.elig).roundToInt() else null,
                timingGrade = computeTimingGradeFromCounts(a.elig, a.opt, a.leak),
                leakedTurnsPerGame = if (a.timingBattles > 0) round1(a.leak.toDouble() / a.timingBattles) else null,
                lowSample = a.battlesCount < 5
            )
        }

        val fav = zones[0]
        val neu = zones[1]
        val unfav = zones[2]
        fun fmtPct(v: Double?): String = if (v == null) "—" else "${if (v >= 0.0) "+" else ""}${String.format(Locale.US, "%.1f", v)}%"
        val diagnosticSummary = when {
            totalRankedGames == 0 -> "Log battles with 1+ opponent species revealed to unlock your 3-zone Lead-State breakdown."
            fav.battlesCount >= 4 && fav.avgWaePct != null && fav.avgWaePct <= -6.0 -> {
                val closeTail = if (fav.avgCloseoutPct != null) ", ${fmtPct(fav.avgCloseoutPct)} Closeout" else ""
                "Closing leak on Favorable leads (${fmtPct(fav.avgWaePct)} WAE$closeTail): tighten shield discipline and safe-swap alignment counters when ahead."
            }
            unfav.battlesCount >= 4 && unfav.avgWaePct != null && unfav.avgWaePct >= 6.0 -> {
                val alignTail = if (unfav.avgAlignFlipPct != null) ", ${fmtPct(unfav.avgAlignFlipPct)} Align Flip" else ""
                "Elite Unfavorable-lead recovery (${fmtPct(unfav.avgWaePct)} WAE$alignTail): your pivot reads are rescuing tough leads."
            }
            else -> {
                val sufficient = zones.filter { it.battlesCount >= 3 && it.avgWaePct != null }
                if (sufficient.isNotEmpty()) {
                    val best = sufficient.maxBy { it.avgWaePct ?: -999.0 }
                    val worst = sufficient.minBy { it.avgWaePct ?: 999.0 }
                    if (best.zone != worst.zone && (best.avgWaePct ?: 0.0) - (worst.avgWaePct ?: 0.0) >= 5.0) {
                        val eqTail = if (worst.avgEq != null) ", EQ ${worst.avgEq}" else ""
                        "Strongest in ${best.label}s (${fmtPct(best.avgWaePct)} WAE); biggest upside in ${worst.label}s (${fmtPct(worst.avgWaePct)} WAE$eqTail)."
                    } else {
                        val eqTail = if (totalEqAudited > 0 && totalEqWSum > 0.0) " · Overall EQ ${(totalEqSum / totalEqWSum).roundToInt()}" else ""
                        "Steady conversion across zones (${fav.sharePct}% Fav / ${neu.sharePct}% Neu / ${unfav.sharePct}% Unfav leads$eqTail)."
                    }
                } else {
                    "Lead distribution: ${fav.sharePct}% Favorable · ${neu.sharePct}% Neutral · ${unfav.sharePct}% Unfavorable ($totalRankedGames ranked games)."
                }
            }
        }

        return LeadStatePerformanceSummaryKt(
            zones = zones,
            totalRankedGames = totalRankedGames,
            totalWeightedN = round2(totalWeightedN),
            overallWinPct = if (totalWeightedN > 0.0) round1((totalWinsWeighted / totalWeightedN) * 100.0) else null,
            overallBmfPct = if (totalWeightedN > 0.0) round1((totalBmfWeighted / totalWeightedN) * 100.0) else null,
            overallAvgWaePct = if (totalWeightedN > 0.0) round1((totalWaeWeighted / totalWeightedN) * 100.0) else null,
            overallAvgEq = if (totalEqWSum > 0.0) (totalEqSum / totalEqWSum).roundToInt() else null,
            overallEqAuditedCount = totalEqAudited,
            overallTimingOptPct = if (totalElig > 0) ((totalOpt * 100.0) / totalElig).roundToInt() else null,
            overallLeakedTurnsPerGame = if (totalTimingBattles > 0) round1(totalLeak.toDouble() / totalTimingBattles) else null,
            diagnosticSummary = diagnosticSummary
        )
    }

    fun buildTeamAttributionMatrix(
        entries: List<BattleLogEntry>,
        presets: List<TeamPreset>,
        currentUserElo: Int?,
        isCurrentSeasonScope: Boolean,
        combatMode: String,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?
    ): List<TeamAttributionRowKt> {
        val ordered = entries.sortedBy { it.timestampMs }
        if (ordered.isEmpty()) return emptyList()

        val setEloSum: MutableMap<String, Int> = mutableMapOf()
        val setEloHasAny: MutableSet<String> = mutableSetOf()
        if (combatMode != "show6") {
            val sets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(ordered) { getLocalDayKey(it.timestampMs) }
            val cleanLive = sanitizeTrajectoryElo(currentUserElo)
            val setBounds = sets.map { s ->
                val elos = s.entries.map { sanitizeTrajectoryElo(it.userElo) }
                val explicitPost = s.entries.mapNotNull { sanitizeTrajectoryElo(it.postSetElo) }.lastOrNull()
                val isR20 = elos.firstOrNull() == null && elos.any { it != null }
                val start = if (isR20) null else elos.firstOrNull { it != null }
                val backfill = explicitPost ?: if (isR20) elos.lastOrNull { it != null } else null
                start to backfill
            }
            sets.forEachIndexed { idx, s ->
                val (startElo, backfillEnd) = setBounds[idx]
                val endElo = backfillEnd ?: if (idx + 1 < sets.size) {
                    setBounds[idx + 1].first
                } else if (isCurrentSeasonScope && cleanLive != null && (startElo != cleanLive || s.entries.size >= 5)) {
                    cleanLive
                } else null

                if (startElo != null && endElo != null) {
                    val delta = endElo - startElo
                    val counts: MutableMap<String, Int> = mutableMapOf()
                    for (e in s.entries) {
                        val tk = buildCanonicalTeamMeta(e, presets).teamKey
                        counts[tk] = (counts[tk] ?: 0) + 1
                    }
                    val topKey = counts.entries.maxByOrNull { it.value }?.key
                    if (topKey != null) {
                        setEloSum[topKey] = (setEloSum[topKey] ?: 0) + delta
                        setEloHasAny.add(topKey)
                    }
                }
            }
        }

        data class TeamAcc(
            val teamKey: String,
            var teamName: String,
            var teamMons: List<String>,
            val leagueCounts: MutableMap<String, Pair<Int, LeagueFormatClassificationKt>> = mutableMapOf(),
            var games: Int = 0,
            var wins: Int = 0,
            var losses: Int = 0,
            var rankedGames: Int = 0,
            var bmfSum: Double = 0.0,
            var waeSum: Double = 0.0,
            var wSum: Double = 0.0,
            var eqSum: Double = 0.0,
            var eqWSum: Double = 0.0,
            var eqAuditedCount: Int = 0,
            var elig: Int = 0,
            var opt: Int = 0,
            var leak: Int = 0
        )

        val accMap: MutableMap<String, TeamAcc> = mutableMapOf()
        for (e in ordered) {
            val tm = buildCanonicalTeamMeta(e, presets)
            val acc = accMap.getOrPut(tm.teamKey) {
                TeamAcc(tm.teamKey, tm.teamName, tm.teamMons)
            }
            if (tm.teamName != "Unnamed Team") acc.teamName = tm.teamName
            if (tm.teamMons.size > acc.teamMons.size) acc.teamMons = tm.teamMons

            val fmt = classifyLeagueFormat(e.league)
            val prevL = acc.leagueCounts[fmt.formatKey]
            acc.leagueCounts[fmt.formatKey] = ((prevL?.first ?: 0) + 1) to fmt

            acc.games++
            if (e.result.equals("WIN", ignoreCase = true)) acc.wins++ else acc.losses++

            val q = qualityResolver(e)
            if (q != null && q.weight > 0.0) {
                acc.rankedGames++
                acc.bmfSum += q.weight * q.pPre
                acc.waeSum += q.weight * q.execWae
                acc.wSum += q.weight
            }
            val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(e.coachAudit)
            if (eqRes.eqAvailable && eqRes.eqRaw != null) {
                val eqW = if (q != null && q.weight > 0.0) q.weight else 1.0
                acc.eqSum += eqW * eqRes.eqRaw
                acc.eqWSum += eqW
                acc.eqAuditedCount++
            }
            val mt = e.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                acc.elig += mt.eligibleCount
                acc.opt += mt.optimalCount + mt.tacticalOverrideCount
                acc.leak += mt.avoidableTurnsLeaked
            }
        }

        return accMap.values.map { acc ->
            val primaryFmt = acc.leagueCounts.values.maxByOrNull { it.first }?.second
                ?: classifyLeagueFormat("GREAT LEAGUE")
            val avgBmf = if (acc.wSum > 0.0) round1((acc.bmfSum / acc.wSum) * 100.0) else null
            val totalWae = if (acc.wSum > 0.0) round2(acc.waeSum) else null
            val avgWae = if (acc.wSum > 0.0) round1((acc.waeSum / acc.wSum) * 100.0) else null
            val avgEq = if (acc.eqWSum > 0.0) (acc.eqSum / acc.eqWSum).roundToInt() else null
            val timingOpt = if (acc.elig > 0) ((acc.opt * 100.0) / acc.elig).roundToInt() else null
            val timingGrade = computeTimingGradeFromCounts(acc.elig, acc.opt, acc.leak)
            val netDelta = if (acc.teamKey in setEloHasAny) setEloSum[acc.teamKey] else null

            val (tag, tagLabel) = when {
                avgWae != null && avgWae >= 5.0 -> "SKILL_CARRY" to "🎯 Skill Carry"
                avgBmf != null && avgWae != null && avgBmf >= 56.0 && avgWae <= -3.0 -> "LEAD_CARRIED" to "🍀 Lead-Carried"
                avgBmf != null && avgBmf <= 44.0 -> "TOUGH_ALIGNMENT" to "🧱 Tough Alignment"
                else -> "BALANCED" to "⚖️ Balanced"
            }

            TeamAttributionRowKt(
                teamKey = acc.teamKey,
                teamName = acc.teamName,
                teamMons = acc.teamMons,
                primaryFormat = primaryFmt,
                games = acc.games,
                wins = acc.wins,
                losses = acc.losses,
                winPct = if (acc.games > 0) ((acc.wins * 100.0) / acc.games).roundToInt() else 0,
                rankedGames = acc.rankedGames,
                avgBmfPct = avgBmf,
                totalWae = totalWae,
                avgWaePct = avgWae,
                avgEq = avgEq,
                eqAuditedCount = acc.eqAuditedCount,
                timingOptPct = timingOpt,
                timingGrade = timingGrade,
                netEloDelta = netDelta,
                tag = tag,
                tagLabel = tagLabel
            )
        }.sortedWith(
            compareByDescending<TeamAttributionRowKt> { it.games }.thenByDescending { it.avgWaePct ?: -999.0 }
        )
    }

    fun buildFatigueAndTiltDiagnostics(
        entries: List<BattleLogEntry>,
        qualityResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata?
    ): FatigueAndTiltDiagnosticsKt {
        val ordered = entries.sortedBy { it.timestampMs }
        val sets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(ordered) { getLocalDayKey(it.timestampMs) }

        data class SetAcc(
            var setsCount: Int = 0,
            var battlesCount: Int = 0,
            var wins: Int = 0,
            var losses: Int = 0,
            var bmfSum: Double = 0.0,
            var waeSum: Double = 0.0,
            var wSum: Double = 0.0,
            var eqSum: Double = 0.0,
            var eqWSum: Double = 0.0,
            var setScoreSum: Int = 0,
            var setScoreCnt: Int = 0,
            var elig: Int = 0,
            var opt: Int = 0,
            var leak: Int = 0,
            var timingBattles: Int = 0,
            var blunders: Int = 0,
            var auditedBattles: Int = 0
        )

        val bucketKeys: List<String> = listOf("1", "2", "3", "4", "5", "6+")
        val setAccMap: MutableMap<String, SetAcc> = mutableMapOf()
        for (k in bucketKeys) setAccMap[k] = SetAcc()

        var holeGames = 0
        var holeWins = 0
        var holeLosses = 0
        var holeWaeSum = 0.0
        var holeWSum = 0.0
        var holeBlunders = 0
        var holeAudited = 0

        for (s in sets) {
            val dayKey = s.dayKeys.firstOrNull().orEmpty()
            val dayNum = s.setNumberByDay[dayKey] ?: 1
            val bk = when {
                dayNum <= 1 -> "1"
                dayNum == 2 -> "2"
                dayNum == 3 -> "3"
                dayNum == 4 -> "4"
                dayNum == 5 -> "5"
                else -> "6+"
            }
            val acc = setAccMap[bk]!!
            acc.setsCount++

            val setRep = OverlayService.auditFiveBattleSetStatic(
                setId = s.setId,
                setNumberInDay = dayNum,
                entries = s.entries,
                useCachedAuditOnly = true
            )
            if (setRep != null) {
                acc.setScoreSum += setRep.setScore
                acc.setScoreCnt++
            }

            var setLossesSoFar = 0
            var setWinsSoFar = 0
            s.entries.forEachIndexed { idxInSet, e ->
                val isWin = e.result.equals("WIN", ignoreCase = true)
                val inHole = idxInSet >= 2 && setWinsSoFar == 0 && setLossesSoFar >= 2

                acc.battlesCount++
                if (isWin) acc.wins++ else acc.losses++

                val q = qualityResolver(e)
                if (q != null && q.weight > 0.0) {
                    acc.bmfSum += q.weight * q.pPre
                    acc.waeSum += q.weight * q.execWae
                    acc.wSum += q.weight
                }
                val audit = e.coachAudit
                var battleBlunders = 0
                if (audit != null) {
                    acc.auditedBattles++
                    if (audit.moveTiming.eligibleCount > 0) {
                        acc.elig += audit.moveTiming.eligibleCount
                        acc.opt += audit.moveTiming.optimalCount + audit.moveTiming.tacticalOverrideCount
                        acc.leak += audit.moveTiming.avoidableTurnsLeaked
                        acc.timingBattles++
                    }
                    battleBlunders = audit.inflections.count { it.verdict == "BLUNDER" }
                    acc.blunders += battleBlunders
                    val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(audit)
                    if (eqRes.eqAvailable && eqRes.eqRaw != null) {
                        val eqW = if (q != null && q.weight > 0.0) q.weight else 1.0
                        acc.eqSum += eqW * eqRes.eqRaw
                        acc.eqWSum += eqW
                    }
                }

                if (inHole) {
                    holeGames++
                    if (isWin) holeWins++ else holeLosses++
                    if (q != null && q.weight > 0.0) {
                        holeWaeSum += q.weight * q.execWae
                        holeWSum += q.weight
                    }
                    if (audit != null) {
                        holeAudited++
                        holeBlunders += battleBlunders
                    }
                }

                if (isWin) setWinsSoFar++ else setLossesSoFar++
            }
        }

        val setBuckets: List<SetFatigueBucketKt> = bucketKeys
            .filter { it != "6+" || (setAccMap["6+"]?.battlesCount ?: 0) > 0 }
            .map { k ->
                val a = setAccMap[k]!!
                val avgScore = if (a.setScoreCnt > 0) (a.setScoreSum.toDouble() / a.setScoreCnt).roundToInt() else null
                val avgGrade = when {
                    avgScore == null -> "N/A"
                    avgScore >= 91 -> "S"
                    avgScore >= 81 -> "A"
                    avgScore >= 70 -> "B"
                    avgScore >= 58 -> "C"
                    else -> "D"
                }
                SetFatigueBucketKt(
                    bucketKey = k,
                    label = if (k == "6+") "Set #6+" else "Set #$k",
                    setsCount = a.setsCount,
                    battlesCount = a.battlesCount,
                    wins = a.wins,
                    losses = a.losses,
                    winPct = if (a.battlesCount > 0) ((a.wins * 100.0) / a.battlesCount).roundToInt() else null,
                    avgBmfPct = if (a.wSum > 0.0) round1((a.bmfSum / a.wSum) * 100.0) else null,
                    avgWaePct = if (a.wSum > 0.0) round1((a.waeSum / a.wSum) * 100.0) else null,
                    avgEq = if (a.eqWSum > 0.0) (a.eqSum / a.eqWSum).roundToInt() else null,
                    avgSetScore = avgScore,
                    avgSetGrade = avgGrade,
                    timingOptPct = if (a.elig > 0) ((a.opt * 100.0) / a.elig).roundToInt() else null,
                    leakedTurnsPerGame = if (a.timingBattles > 0) round1(a.leak.toDouble() / a.timingBattles) else null,
                    blunderRate = if (a.auditedBattles > 0) round2(a.blunders.toDouble() / a.auditedBattles) else null,
                    lowSample = a.battlesCount < 8
                )
            }

        data class TodDef(val key: String, val label: String, val range: String, val icon: String)
        val todDefs: List<TodDef> = listOf(
            TodDef("MORNING", "Morning", "5am–11am", "🌅"),
            TodDef("AFTERNOON", "Afternoon", "11am–5pm", "☀️"),
            TodDef("EVENING", "Evening", "5pm–11pm", "🌆"),
            TodDef("LATE_NIGHT", "Late Night", "11pm–5am", "🌙")
        )
        data class TodAcc(
            var battlesCount: Int = 0,
            var wins: Int = 0,
            var losses: Int = 0,
            var waeSum: Double = 0.0,
            var wSum: Double = 0.0,
            var elig: Int = 0,
            var opt: Int = 0
        )
        val todAccMap: MutableMap<String, TodAcc> = mutableMapOf()
        for (d in todDefs) todAccMap[d.key] = TodAcc()

        var rapidCount = 0; var rapidWins = 0; var rapidLosses = 0; var rapidWae = 0.0; var rapidW = 0.0; var rapidBl = 0; var rapidAud = 0
        var pacedCount = 0; var pacedWins = 0; var pacedLosses = 0; var pacedWae = 0.0; var pacedW = 0.0; var pacedBl = 0; var pacedAud = 0
        val cal = Calendar.getInstance()

        ordered.forEachIndexed { idx, e ->
            cal.timeInMillis = e.timestampMs
            val hr = cal.get(Calendar.HOUR_OF_DAY)
            val tKey = when (hr) {
                in 5..10 -> "MORNING"
                in 11..16 -> "AFTERNOON"
                in 17..22 -> "EVENING"
                else -> "LATE_NIGHT"
            }
            val ta = todAccMap[tKey]!!
            val isWin = e.result.equals("WIN", ignoreCase = true)
            ta.battlesCount++
            if (isWin) ta.wins++ else ta.losses++

            val q = qualityResolver(e)
            if (q != null && q.weight > 0.0) {
                ta.waeSum += q.weight * q.execWae
                ta.wSum += q.weight
            }
            val audit = e.coachAudit
            var bBlunders = 0
            if (audit != null) {
                if (audit.moveTiming.eligibleCount > 0) {
                    ta.elig += audit.moveTiming.eligibleCount
                    ta.opt += audit.moveTiming.optimalCount + audit.moveTiming.tacticalOverrideCount
                }
                bBlunders = audit.inflections.count { it.verdict == "BLUNDER" }
            }

            if (idx > 0 && ordered[idx - 1].result.equals("LOSS", ignoreCase = true)) {
                val restSec = computeBattleRequeueRestSec(ordered[idx - 1].timestampMs, e.timestampMs, e.battleDurationSec)
                if (restSec != null) {
                    if (restSec >= -15.0 && restSec < 45.0) {
                        rapidCount++
                        if (isWin) rapidWins++ else rapidLosses++
                        if (q != null && q.weight > 0.0) { rapidWae += q.weight * q.execWae; rapidW += q.weight }
                        if (audit != null) { rapidAud++; rapidBl += bBlunders }
                    } else if (restSec >= 45.0) {
                        pacedCount++
                        if (isWin) pacedWins++ else pacedLosses++
                        if (q != null && q.weight > 0.0) { pacedWae += q.weight * q.execWae; pacedW += q.weight }
                        if (audit != null) { pacedAud++; pacedBl += bBlunders }
                    }
                }
            }
        }

        val timeBuckets: List<TimeOfDayBucketKt> = todDefs.map { d ->
            val a = todAccMap[d.key]!!
            TimeOfDayBucketKt(
                key = d.key,
                label = d.label,
                rangeLabel = d.range,
                icon = d.icon,
                battlesCount = a.battlesCount,
                wins = a.wins,
                losses = a.losses,
                winPct = if (a.battlesCount > 0) ((a.wins * 100.0) / a.battlesCount).roundToInt() else null,
                avgWaePct = if (a.wSum > 0.0) round1((a.waeSum / a.wSum) * 100.0) else null,
                timingOptPct = if (a.elig > 0) ((a.opt * 100.0) / a.elig).roundToInt() else null,
                lowSample = a.battlesCount < 8
            )
        }

        fun makeSlice(c: Int, w: Int, l: Int, ws: Double, wsum: Double, bl: Int, aud: Int, minN: Int): MomentumSliceKt =
            MomentumSliceKt(
                battlesCount = c,
                wins = w,
                losses = l,
                winPct = if (c > 0) ((w * 100.0) / c).roundToInt() else null,
                avgWaePct = if (wsum > 0.0) round1((ws / wsum) * 100.0) else null,
                blunderRate = if (aud > 0) round2(bl.toDouble() / aud) else null,
                lowSample = c < minN
            )

        val postLossRapid = makeSlice(rapidCount, rapidWins, rapidLosses, rapidWae, rapidW, rapidBl, rapidAud, 5)
        val postLossPaced = makeSlice(pacedCount, pacedWins, pacedLosses, pacedWae, pacedW, pacedBl, pacedAud, 5)
        val holeRec = makeSlice(holeGames, holeWins, holeLosses, holeWaeSum, holeWSum, holeBlunders, holeAudited, 5)

        var streakCount = 0
        for (i in ordered.indices.reversed()) {
            if (ordered[i].result.equals("LOSS", ignoreCase = true)) streakCount++ else break
        }
        var streakStatus = "CALM"
        var streakAvgBmf: Double? = null
        var streakAvgWae: Double? = null
        if (streakCount >= 3) {
            val streakList = ordered.takeLast(streakCount)
            var sBmf = 0.0; var sWae = 0.0; var sAlign = 0.0; var sW = 0.0
            var sEqSum = 0.0; var sEqW = 0.0; var sEqAudited = 0; var sBl = 0
            for (se in streakList) {
                val q = qualityResolver(se)
                if (q != null && q.weight > 0.0) {
                    val v2 = extractQualityV2ComponentsKt(q, false)
                    sBmf += q.weight * q.pPre
                    sWae += q.weight * v2.totalWae
                    sAlign += q.weight * v2.alignFlipWae
                    sW += q.weight
                }
                val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(se.coachAudit)
                if (eqRes.eqAvailable && eqRes.eqRaw != null) {
                    val ew = if (q != null && q.weight > 0.0) q.weight else 1.0
                    sEqSum += ew * eqRes.eqRaw
                    sEqW += ew
                    sEqAudited++
                }
                sBl += se.coachAudit?.inflections?.count { it.verdict == "BLUNDER" } ?: 0
            }
            val avgB = if (sW > 0.0) sBmf / sW else null
            val avgW = if (sW > 0.0) sWae / sW else null
            val avgAlign = if (sW > 0.0) sAlign / sW else null
            val avgStreakEq = if (sEqW > 0.0) sEqSum / sEqW else null
            streakAvgBmf = avgB?.let { round1(it * 100.0) }
            streakAvgWae = avgW?.let { round1(it * 100.0) }
            if (avgB != null && avgB <= 0.44 && sBl <= 1 &&
                ((sEqAudited >= 2 && avgStreakEq != null && avgStreakEq >= 86.0) ||
                    (sEqAudited == 0 && (avgAlign == null || avgAlign >= -0.04)))
            ) {
                streakStatus = "BAD_LUCK_SHIELD"
            } else if ((avgW != null && avgW <= -0.10) || sBl >= 2) {
                streakStatus = "EXECUTION_TILT"
            }
        }

        val s1 = setAccMap["1"]!!; val s2 = setAccMap["2"]!!
        val s4 = setAccMap["4"]!!; val s5 = setAccMap["5"]!!
        val earlyN = s1.battlesCount + s2.battlesCount
        val lateN = s4.battlesCount + s5.battlesCount
        val earlyW = s1.wSum + s2.wSum
        val lateW = s4.wSum + s5.wSum
        val earlyWaePct = if (earlyW > 0.0) ((s1.waeSum + s2.waeSum) / earlyW) * 100.0 else null
        val lateWaePct = if (lateW > 0.0) ((s4.waeSum + s5.waeSum) / lateW) * 100.0 else null
        val earlyElig = s1.elig + s2.elig
        val lateElig = s4.elig + s5.elig
        val earlyTim = if (earlyElig >= 6) (((s1.opt + s2.opt) * 100.0) / earlyElig).roundToInt() else null
        val lateTim = if (lateElig >= 6) (((s4.opt + s5.opt) * 100.0) / lateElig).roundToInt() else null

        val waeDropFatigue = earlyWaePct != null && lateWaePct != null && (lateWaePct - earlyWaePct) <= -6.0
        val timDropFatigue = earlyTim != null && lateTim != null && (lateTim - earlyTim) <= -8
        val setFatigueDetected = earlyN >= 8 && lateN >= 8 && (waeDropFatigue || timDropFatigue)

        val rapidRequeueTiltDetected = postLossRapid.battlesCount >= 5 &&
            postLossRapid.avgWaePct != null && postLossRapid.avgWaePct <= -6.0 &&
            (postLossPaced.avgWaePct == null || postLossRapid.avgWaePct < postLossPaced.avgWaePct - 3.0)

        val callouts: MutableList<TiltCalloutKt> = mutableListOf()
        if (streakStatus == "EXECUTION_TILT") {
            val waeNote = streakAvgWae?.let { " (WAE ${String.format(Locale.US, "%.1f", it)}%)" } ?: ""
            callouts.add(
                TiltCalloutKt(
                    kind = "EXECUTION_TILT",
                    severity = "caution",
                    badge = "🧘 Reset Recommended (${streakCount}L Streak)",
                    message = "Execution dipped across your last $streakCount losses$waeNote. Take a 10–15m reset before queueing your next set."
                )
            )
        } else if (streakStatus == "BAD_LUCK_SHIELD") {
            val waeTxt = streakAvgWae?.let { "${if (it >= 0.0) "+" else ""}${String.format(Locale.US, "%.1f", it)}% WAE" } ?: "clean"
            callouts.add(
                TiltCalloutKt(
                    kind = "BAD_LUCK_SHIELD",
                    severity = "positive",
                    badge = "🛡️ Not Tilt — Bad BMF Luck (${streakCount}L)",
                    message = "Your last $streakCount losses averaged just ${streakAvgBmf}% BMF while execution held steady ($waeTxt). Stick with your gameplan."
                )
            )
        }

        if (rapidRequeueTiltDetected) {
            val pacedCmp = postLossPaced.avgWaePct?.let {
                " vs. ${if (it >= 0.0) "+" else ""}${String.format(Locale.US, "%.1f", it)}% when pausing ≥45s"
            } ?: ""
            callouts.add(
                TiltCalloutKt(
                    kind = "RAPID_REQUEUE",
                    severity = "caution",
                    badge = "⏱️ Rapid Post-Loss Requeue Dip",
                    message = "Immediate requeues (<45s after a loss) average ${postLossRapid.avgWaePct}% WAE across ${postLossRapid.battlesCount} games$pacedCmp. Pause briefly after tough losses."
                )
            )
        }

        if (setFatigueDetected) {
            val eWr = (((s1.wins + s2.wins) * 100.0) / max(1, earlyN)).roundToInt()
            val lWr = (((s4.wins + s5.wins) * 100.0) / max(1, lateN)).roundToInt()
            val lWaeStr = lateWaePct?.let { "${String.format(Locale.US, "%.1f", it)}% WAE" } ?: "lower timing"
            val eWaeStr = earlyWaePct?.let { "${if (it >= 0.0) "+" else ""}${String.format(Locale.US, "%.1f", it)}% WAE" } ?: "sharp timing"
            callouts.add(
                TiltCalloutKt(
                    kind = "SET_FATIGUE",
                    severity = "caution",
                    badge = "🔋 Sets #4–#5 Fatigue Detected",
                    message = "Late daily sets drop to $lWr% WR / $lWaeStr vs. $eWr% WR / $eWaeStr in Sets #1–#2. Splitting sets across 2 sessions can protect ELO."
                )
            )
        }

        if (callouts.isEmpty()) {
            callouts.add(
                TiltCalloutKt(
                    kind = "CALM_STEADY",
                    severity = "info",
                    badge = "✅ Composure Steady",
                    message = if (ordered.size < 15) {
                        "No tilt or fatigue flags detected yet — keep logging full sets to unlock deeper Set #1–#5 & requeue baselines."
                    } else {
                        "No execution tilt, late-set fatigue, or rapid-requeue leaks detected across your current filter."
                    }
                )
            )
        }

        return FatigueAndTiltDiagnosticsKt(
            setBuckets = setBuckets,
            timeBuckets = timeBuckets,
            momentum = PostLossMomentumStatsKt(
                postLossRapid = postLossRapid,
                postLossPaced = postLossPaced,
                holeRecovery02 = holeRec,
                recentLossStreakCount = streakCount,
                recentStreakStatus = streakStatus,
                recentStreakAvgBmfPct = streakAvgBmf,
                recentStreakAvgWaePct = streakAvgWae
            ),
            callouts = callouts.take(3),
            setFatigueDetected = setFatigueDetected,
            rapidRequeueTiltDetected = rapidRequeueTiltDetected
        )
    }

    fun buildSetCoachGradeTrendSeries(entries: List<BattleLogEntry>): List<SetCoachTrendPointKt> {
        val ordered: List<BattleLogEntry> = entries.sortedBy { it.timestampMs }
        if (ordered.size < 2) return emptyList()
        val sets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(ordered) { getLocalDayKey(it.timestampMs) }
        val out: MutableList<SetCoachTrendPointKt> = mutableListOf()
        for (s in sets) {
            val dayKey = s.dayKeys.firstOrNull().orEmpty().ifEmpty {
                getLocalDayKey(s.entries.firstOrNull()?.timestampMs ?: 0L)
            }
            val dayNum = s.setNumberByDay[dayKey] ?: 1
            val rep = OverlayService.auditFiveBattleSetStatic(
                setId = s.setId,
                setNumberInDay = dayNum,
                entries = s.entries,
                useCachedAuditOnly = true
            ) ?: continue
            var eloAfter: Int? = null
            for (i in s.entries.indices.reversed()) {
                val eVal = sanitizeTrajectoryElo(s.entries[i].userElo)
                if (eVal != null) {
                    eloAfter = eVal
                    break
                }
            }
            val lastTs = s.entries.lastOrNull()?.timestampMs ?: 0L
            out.add(
                SetCoachTrendPointKt(
                    setId = s.setId,
                    dayKey = dayKey,
                    setNumberInDay = dayNum,
                    timestampMs = lastTs,
                    setScore = rep.setScore,
                    setGrade = rep.setGrade,
                    wins = rep.wins,
                    losses = rep.losses,
                    recordLabel = rep.recordLabel,
                    timingGrade = rep.timingGrade,
                    eloAfter = eloAfter,
                    simDepth = rep.simDepth
                )
            )
        }
        return out
    }

    fun computeReport(
        entries: List<BattleLogEntry>,
        presets: List<TeamPreset> = emptyList(),
        currentUserElo: Int? = null,
        membershipTier: String? = "free",
        combatMode: String = "gbl",
        isCurrentSeasonScope: Boolean = true,
        showEstimatedTicks: Boolean = false,
        showPreR20BackProjection: Boolean = false,
        qualityResolver: ((BattleLogEntry) -> OverlayService.BattleQualityMetadata?)? = null
    ): EloTiltAnalyticsReportKt {
        val rawResolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata? =
            qualityResolver ?: { e -> defaultResolveQuality(e, presets) }
        val memoQualityByKey = HashMap<String, OverlayService.BattleQualityMetadata?>(entries.size.coerceAtLeast(16))
        val resolver: (BattleLogEntry) -> OverlayService.BattleQualityMetadata? = { e ->
            val mKey = e.id.ifBlank { "${e.timestampMs}|${e.result}|${e.opponents.joinToString(",")}" }
            if (memoQualityByKey.containsKey(mKey)) {
                memoQualityByKey[mKey]
            } else {
                val resolved = rawResolver(e)
                memoQualityByKey[mKey] = resolved
                resolved
            }
        }

        val visibility = resolveEloTiltVisibility(membershipTier)
        val trajectory = buildEloTrajectorySeries(
            entries = entries,
            presets = presets,
            currentUserElo = currentUserElo,
            isCurrentSeasonScope = isCurrentSeasonScope,
            combatMode = combatMode,
            showEstimatedTicks = showEstimatedTicks,
            showPreR20BackProjection = showPreR20BackProjection,
            qualityResolver = resolver
        )
        val luckFull = buildLuckVsSkillSeries(
            entries = entries,
            presets = presets,
            windowMode = "full",
            currentUserElo = currentUserElo,
            isCurrentSeasonScope = isCurrentSeasonScope,
            qualityResolver = resolver
        )
        val luck25 = buildLuckVsSkillSeries(
            entries = entries,
            presets = presets,
            windowMode = "last25",
            currentUserElo = currentUserElo,
            isCurrentSeasonScope = isCurrentSeasonScope,
            qualityResolver = resolver
        )
        val leadState = buildLeadStatePerformance(entries, resolver)
        val teamMatrix = buildTeamAttributionMatrix(
            entries = entries,
            presets = presets,
            currentUserElo = currentUserElo,
            isCurrentSeasonScope = isCurrentSeasonScope,
            combatMode = combatMode,
            qualityResolver = resolver
        )
        val fatigueAndTilt = buildFatigueAndTiltDiagnostics(entries, resolver)
        val setGradeSeries: List<SetCoachTrendPointKt> = buildSetCoachGradeTrendSeries(entries)

        return EloTiltAnalyticsReportKt(
            visibility = visibility,
            trajectory = trajectory,
            luckVsSkillFull = luckFull,
            luckVsSkillLast25 = luck25,
            leadState = leadState,
            teamMatrix = teamMatrix,
            fatigueAndTilt = fatigueAndTilt,
            setGradeSeries = setGradeSeries
        )
    }
}
