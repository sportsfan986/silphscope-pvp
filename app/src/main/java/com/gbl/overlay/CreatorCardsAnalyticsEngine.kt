package com.gbl.overlay

import java.net.URLDecoder
import java.net.URLEncoder
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// =============================================================================
// SilphScope PvP — Creator & Sharing Suite Analytics & ?team= Deep-Link Codec
// 1:1 Kotlin mirror of src/data/creatorCardsAnalytics.ts (K2 explicit type annotations)
// =============================================================================

data class DecodedCompactSlotKt(
    val name: String,
    val isShadow: Boolean,
    val fastMove: String,
    val chargedMove1: String,
    val chargedMove2: String,
    val ivs: String,
    val isBestBuddy: Boolean,
    val plusMoveLevel: Int,
    val cp: Int
)

data class DecodedCompactTeamKt(
    val league: String,
    val slots: List<DecodedCompactSlotKt>,
    val compactString: String
)

data class TeamCardSlotSummaryKt(
    val roleLabel: String, // "LEAD" | "SAFE SWAP" | "CLOSER"
    val rawName: String,
    val displayName: String,
    val isShadow: Boolean,
    val cp: Int,
    val ivs: String,
    val fastMove: String,
    val chargedMove1: String,
    val chargedMove2: String,
    val isBestBuddy: Boolean,
    val plusMoveLevel: Int
)

data class TeamCardSummaryKt(
    val teamName: String,
    val leagueLabel: String,
    val archetype: String,
    val slots: List<TeamCardSlotSummaryKt>,
    val wins: Int,
    val losses: Int,
    val winPct: Int,
    val netEloDelta: Int?,
    val avgBmfPct: Double?,
    val totalWae: Double?,
    val avgWaePct: Double?,
    val avgEq: Int?,
    val avgExecGrade: String, // "S" | "A" | "B" | "C" | "D" | "N/A"
    val timingOptPct: Int?,
    val timingGrade: String,
    val topMetaWinsCount: Int,
    val topMetaTargetsTotal: Int,
    val coreCoveragePct: Int,
    val simEvBr: Int,
    val compactImportString: String,
    val teamShareUrl: String
)

data class GblWrappedTopTeamKt(
    val teamName: String,
    val leagueLabel: String,
    val speciesNames: List<String>,
    val wins: Int,
    val losses: Int,
    val winPct: Int,
    val netEloDelta: Int?,
    val avgWaePct: Double?
)

data class GblWrappedMvpSwapKt(
    val speciesRaw: String,
    val displayName: String,
    val isShadow: Boolean,
    val swapsCount: Int,
    val winPct: Int
)

data class GblWrappedNemesisLeadKt(
    val speciesRaw: String,
    val displayName: String,
    val isShadow: Boolean,
    val games: Int,
    val wins: Int,
    val losses: Int,
    val winPct: Int
)

data class GblWrappedSummaryKt(
    val scopeLabel: String,
    val seasonTitle: String,
    val totalBattles: Int,
    val wins: Int,
    val losses: Int,
    val winPct: Int,
    val peakElo: Int?,
    val finalElo: Int?,
    val netEloDelta: Int?,
    val rankMilestoneLabel: String,
    val sparklineValues: List<Double>,
    val sparklineMode: String, // "elo" | "winrate"
    val topClimberTeam: GblWrappedTopTeamKt?,
    val mvpSafeSwap: GblWrappedMvpSwapKt?,
    val avgBmfPct: Double?,
    val finalLuckNet: Double?,
    val finalSkillWae: Double?,
    val avgEq: Int?,
    val avgExecGrade: String,
    val timingOptPct: Int?,
    val timingGrade: String,
    val nemesisLead: GblWrappedNemesisLeadKt?,
    val unfavorableComebackPct: Double?,
    val unfavorableExpectedBmfPct: Double?,
    val sweetSpotLabel: String,
    val sweetSpotDetail: String
)

data class NormalizedRectKt(
    val x: Double,
    val y: Double,
    val w: Double,
    val h: Double
)

data class ClutchHighlightWindowKt(
    val startSec: Double,
    val endSec: Double,
    val focusSec: Double,
    val label: String,
    val deltaFogPct: Double?
)

data class InflectionInputKt(
    val tSec: Double,
    val deltaFog: Double? = null,
    val headline: String? = null,
    val title: String? = null,
    val actor: String? = null,
    val grade: String? = null
)

object CreatorCardsAnalyticsEngine {

    /**
     * Exact Android 16:9 / 9:16 screen-capture IGN blur coordinates matching BattleDvrEngine & worker.mjs.
     * White Pokemon nameplates sit at y in [0.045h, 0.095h], shields/balls at y in [0.095h, 0.120h],
     * and Trainer handles sit strictly at y in [0.118h, 0.150h] when !isCutsceneActive.
     */
    val HIDE_NAMES_IGN_NORMALIZED_RECTS: List<NormalizedRectKt> = listOf(
        NormalizedRectKt(x = 0.02, y = 0.118, w = 0.36, h = 0.032),
        NormalizedRectKt(x = 0.62, y = 0.118, w = 0.36, h = 0.032)
    )

    val INTRO_HIDE_NAMES_IGN_NORMALIZED_RECTS: List<NormalizedRectKt> = listOf(
        NormalizedRectKt(x = 0.04, y = 0.16, w = 0.42, h = 0.08),
        NormalizedRectKt(x = 0.54, y = 0.16, w = 0.42, h = 0.08)
    )

    private val ROLE_LABELS: List<String> = listOf("LEAD", "SAFE SWAP", "CLOSER")

    private val CP_SUFFIX_REGEX = Regex("""\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$""", RegexOption.IGNORE_CASE)
    private val S_PREFIX_REGEX = Regex("""^S_""", RegexOption.IGNORE_CASE)
    private val SHADOW_PREFIX_REGEX = Regex("""^Shadow\s+""", RegexOption.IGNORE_CASE)
    private val SHADOW_PAREN_REGEX = Regex("""\s*\(Shadow\)\s*""", RegexOption.IGNORE_CASE)
    private val SHADOW_SUFFIX_REGEX = Regex("""_shadow$""", RegexOption.IGNORE_CASE)

    fun cleanCreatorLeagueLabel(raw: String?): String {
        val stripped = (raw ?: "").trim().replace(CP_SUFFIX_REGEX, "").trim()
        if (stripped.isEmpty()) return "Great League"
        val u = stripped.uppercase(Locale.US)
        return when (u) {
            "GREAT LEAGUE" -> "Great League"
            "ULTRA LEAGUE" -> "Ultra League"
            "MASTER LEAGUE" -> "Master League"
            "MEGA MASTER LEAGUE" -> "Mega Master League"
            "MEGA ULTRA LEAGUE" -> "Mega Ultra League"
            "MEGA GREAT LEAGUE" -> "Mega Great League"
            "BATTLE FRONTIER (SPECTRAL)", "BF (SPECTRAL)" -> "BF (Spectral)"
            "BATTLE FRONTIER (CAULDRON)", "BF (CAULDRON)" -> "BF (Cauldron)"
            "BATTLE FRONTIER (MASTER)", "BF (MASTER)" -> "BF (Master)"
            else -> stripped.replace(Regex("""\bBattle\s+Frontier\b""", RegexOption.IGNORE_CASE), "BF")
        }
    }

    fun isShadowSpeciesName(raw: String?): Boolean =
        PokemonSpeciesUtils.isShadowSpeciesName(raw)

    fun stripShadowPrefixAndTag(raw: String?): String =
        PokemonSpeciesUtils.stripShadowPrefixAndTag(raw)

    fun formatShadowShortName(raw: String?, explicitShadow: Boolean? = null): String {
        val isShad = explicitShadow == true || isShadowSpeciesName(raw)
        val clean = stripShadowPrefixAndTag(raw).ifEmpty { "Unknown" }
        return if (isShad) "S_$clean" else clean
    }

    fun scoreToExecGrade(score: Double?): String {
        if (score == null || score.isNaN()) return "N/A"
        return when {
            score >= 91.0 -> "S"
            score >= 82.0 -> "A"
            score >= 70.0 -> "B"
            score >= 56.0 -> "C"
            else -> "D"
        }
    }

    private fun sanitizeCodecField(raw: String?): String {
        return (raw ?: "").trim()
            .replace(Regex("""[|;~?#&]"""), " ")
            .replace(Regex("""\s+"""), " ")
    }

    private fun toCompactLeagueCode(rawLeague: String?): String {
        return when (cleanCreatorLeagueLabel(rawLeague).uppercase(Locale.US)) {
            "GREAT LEAGUE" -> "gl"
            "ULTRA LEAGUE" -> "ul"
            "MASTER LEAGUE" -> "ml"
            "MEGA GREAT LEAGUE" -> "mgl"
            "MEGA ULTRA LEAGUE" -> "mul"
            "MEGA MASTER LEAGUE" -> "mml"
            "LITTLE CUP" -> "lc"
            else -> sanitizeCodecField(rawLeague ?: "GREAT LEAGUE")
        }
    }

    private fun fromCompactLeagueCode(code: String?): String {
        val clean = (code ?: "").trim()
        return when (clean.lowercase(Locale.US)) {
            "gl" -> "GREAT LEAGUE"
            "ul" -> "ULTRA LEAGUE"
            "ml" -> "MASTER LEAGUE"
            "mgl" -> "MEGA GREAT LEAGUE"
            "mul" -> "MEGA ULTRA LEAGUE"
            "mml" -> "MEGA MASTER LEAGUE"
            "lc" -> "LITTLE CUP"
            else -> clean.uppercase(Locale.US).ifEmpty { "GREAT LEAGUE" }
        }
    }

    fun encodeCompactTeamImportString(league: String, pokemon: List<PokemonSlot>): String {
        val lgCode = toCompactLeagueCode(league)
        val slotTokens: List<String> = pokemon.take(3).map { m ->
            val sh = isShadowSpeciesName(m.name)
            val base = sanitizeCodecField(stripShadowPrefixAndTag(m.name))
            val speciesTok = if (sh) "S_$base" else base
            val fastTok = sanitizeCodecField(m.fastMove)
            val c1 = sanitizeCodecField(m.chargedMove1)
            val c2 = sanitizeCodecField(m.chargedMove2)
            val ivTok = sanitizeCodecField(m.ivs ?: "")
            val bb = if (m.isBestBuddy == true) "1" else "0"
            val plusLv = (m.plusMoveLevel ?: 0).coerceIn(0, 4)
            val cpVal = if (m.cp > 0) m.cp else 0
            listOf(speciesTok, fastTok, c1, c2, ivTok, bb, plusLv.toString(), cpVal.toString()).joinToString("~")
        }
        return "$lgCode|${slotTokens.joinToString(";")}"
    }

    fun encodeCompactTeamImportString(preset: TeamPreset): String =
        encodeCompactTeamImportString(preset.league, preset.pokemon)

    fun decodeCompactTeamImportString(rawInput: String): DecodedCompactTeamKt? {
        var cleaned = rawInput.trim()
        if (cleaned.isEmpty()) return null
        if (cleaned.startsWith("http://", ignoreCase = true) ||
            cleaned.startsWith("https://", ignoreCase = true) ||
            cleaned.startsWith("silphscope://", ignoreCase = true) ||
            cleaned.contains("team=")
        ) {
            try {
                val idx = cleaned.indexOf("team=")
                if (idx >= 0) {
                    val after = cleaned.substring(idx + 5).substringBefore('&').substringBefore('#')
                    cleaned = URLDecoder.decode(after, "UTF-8").trim()
                }
            } catch (_: Exception) {
                return null
            }
        } else if (cleaned.contains("%7C", ignoreCase = true) || cleaned.contains("%7E", ignoreCase = true)) {
            try {
                cleaned = URLDecoder.decode(cleaned, "UTF-8").trim()
            } catch (_: Exception) {}
        }
        val pipeIdx = cleaned.indexOf('|')
        if (pipeIdx <= 0) return null
        val lgCode = cleaned.substring(0, pipeIdx).trim()
        val body = cleaned.substring(pipeIdx + 1).trim()
        if (body.isEmpty()) return null

        val rawSlots: List<String> = body.split(';', ',').filter { it.trim().isNotEmpty() }.take(3)
        if (rawSlots.isEmpty()) return null

        val slots: List<DecodedCompactSlotKt> = rawSlots.map { rawSlot ->
            val parts = rawSlot.split("~")
            val rawSpecies = (parts.getOrNull(0) ?: "").trim()
            val isShadow = isShadowSpeciesName(rawSpecies)
            val cleanName = stripShadowPrefixAndTag(rawSpecies)
            val fastMove = (parts.getOrNull(1) ?: "").trim()
            val chargedMove1 = (parts.getOrNull(2) ?: "").trim()
            val chargedMove2 = (parts.getOrNull(3) ?: "").trim()
            val ivs = (parts.getOrNull(4) ?: "").trim()
            val isBestBuddy = (parts.getOrNull(5) ?: "0").trim() == "1"
            val plusMoveLevel = (parts.getOrNull(6)?.toIntOrNull() ?: 4).coerceIn(0, 4)
            val cp = (parts.getOrNull(7)?.toIntOrNull() ?: 0).takeIf { it in 10..99999 } ?: 0
            DecodedCompactSlotKt(
                name = cleanName,
                isShadow = isShadow,
                fastMove = fastMove,
                chargedMove1 = chargedMove1,
                chargedMove2 = chargedMove2,
                ivs = ivs,
                isBestBuddy = isBestBuddy,
                plusMoveLevel = plusMoveLevel,
                cp = cp
            )
        }.filter { it.name.isNotEmpty() }

        if (slots.isEmpty()) return null
        val compactString = encodeCompactTeamImportString(
            fromCompactLeagueCode(lgCode),
            slots.map { s ->
                PokemonSlot(
                    name = if (s.isShadow) "Shadow ${s.name}" else s.name,
                    cp = s.cp,
                    fastMove = s.fastMove,
                    chargedMove1 = s.chargedMove1,
                    chargedMove2 = s.chargedMove2,
                    ivs = s.ivs.ifEmpty { null },
                    isBestBuddy = s.isBestBuddy,
                    plusMoveLevel = s.plusMoveLevel
                )
            }
        )
        return DecodedCompactTeamKt(
            league = fromCompactLeagueCode(lgCode),
            slots = slots,
            compactString = compactString
        )
    }

    fun buildTeamShareUrl(preset: TeamPreset): String {
        val compact = encodeCompactTeamImportString(preset)
        return "https://silphscopepvp.com/?view=teams&team=${URLEncoder.encode(compact, "UTF-8").replace("+", "%20")}"
    }

    fun computeClutchHighlightWindow(
        rawDurationSec: Double,
        inflections: List<InflectionInputKt>,
        fallbackLabel: String = "Clutch Highlight"
    ): ClutchHighlightWindowKt {
        val dur = if (rawDurationSec.isFinite() && rawDurationSec > 1.0) max(6.0, rawDurationSec) else 90.0
        val targetLen = min(22.0, max(10.0, min(18.0, dur * 0.45)))

        val bestInf = inflections
            .filter { it.tSec.isFinite() }
            .maxByOrNull { abs(it.deltaFog ?: 0.0) }

        val focusSec = if (bestInf != null) {
            bestInf.tSec.coerceIn(2.0, max(2.0, dur - 2.0))
        } else {
            min(dur * 0.6, max(dur * 0.35, dur - 12.0))
        }

        var startSec = max(0.0, ((focusSec - targetLen * 0.58) * 10.0).roundToInt() / 10.0)
        var endSec = min(dur, ((startSec + targetLen) * 10.0).roundToInt() / 10.0)
        if (endSec - startSec < 8.0 && dur >= 8.0) {
            startSec = max(0.0, ((dur - min(15.0, dur)) * 10.0).roundToInt() / 10.0)
            endSec = ((dur * 10.0).roundToInt() / 10.0)
        }

        val dFog = bestInf?.deltaFog
        val label = when {
            !bestInf?.headline.isNullOrBlank() -> bestInf!!.headline!!.trim()
            !bestInf?.title.isNullOrBlank() -> bestInf!!.title!!.trim()
            dFog != null && abs(dFog) >= 0.05 -> {
                val pct = (abs(dFog) * 100.0).roundToInt()
                val dir = if (dFog >= 0) "+" else "-"
                "$dir$pct% Win-Odds Swing @ ${focusSec.roundToInt()}s"
            }
            else -> fallbackLabel
        }

        return ClutchHighlightWindowKt(
            startSec = startSec,
            endSec = endSec,
            focusSec = ((focusSec * 10.0).roundToInt() / 10.0),
            label = label,
            deltaFogPct = dFog?.let { (it * 1000.0).roundToInt() / 10.0 }
        )
    }

    private fun buildTeamSignature(names: List<String>): String {
        return names.take(3).joinToString("|") { raw ->
            val sh = isShadowSpeciesName(raw)
            val base = stripShadowPrefixAndTag(raw).lowercase(Locale.US)
            if (sh) "s_$base" else base
        }
    }

    fun buildTeamCardSummary(
        preset: TeamPreset,
        filteredLogs: List<BattleLogEntry>,
        eloReport: EloTiltAnalyticsReportKt? = null
    ): TeamCardSummaryKt {
        val isMegaLg = OverlayService.isMegaAllowedInLeagueStatic(preset.league)
        val slots: List<TeamCardSlotSummaryKt> = (0 until 3).map { idx ->
            val m = preset.pokemon.getOrNull(idx)
            val rawName = m?.name ?: "TBD"
            val sh = isShadowSpeciesName(rawName)
            val rawPlus = m?.plusMoveLevel ?: 0
            val megaPlusMove = if (isMegaLg) OverlayService.resolveMegaPlusMoveStatic(rawName, preset.league) else null
            val hasEligiblePlusMove = megaPlusMove != null && (
                megaPlusMove.equals(m?.chargedMove1, ignoreCase = true) ||
                    megaPlusMove.equals(m?.chargedMove2, ignoreCase = true) ||
                    m?.chargedMove1?.endsWith("+") == true ||
                    m?.chargedMove2?.endsWith("+") == true
                )
            TeamCardSlotSummaryKt(
                roleLabel = ROLE_LABELS.getOrElse(idx) { "CLOSER" },
                rawName = rawName,
                displayName = formatShadowShortName(rawName, sh),
                isShadow = sh,
                cp = if (m != null && m.cp > 0) m.cp else 1500,
                ivs = m?.ivs?.takeIf { it.isNotBlank() } ?: "—",
                fastMove = m?.fastMove ?: "—",
                chargedMove1 = m?.chargedMove1 ?: "—",
                chargedMove2 = m?.chargedMove2 ?: "",
                isBestBuddy = m?.isBestBuddy == true,
                plusMoveLevel = if (hasEligiblePlusMove && rawPlus in 1..4) rawPlus else 0
            )
        }

        val targetSig = buildTeamSignature(preset.pokemon.map { it.name })
        val matrixRow: TeamAttributionRowKt? = eloReport?.teamMatrix?.firstOrNull { r ->
            (preset.name.isNotEmpty() && r.teamName.equals(preset.name, ignoreCase = true)) ||
                buildTeamSignature(r.teamMons) == targetSig
        }

        val matchingLogs = filteredLogs.filter { e ->
            e.presetId == preset.id ||
                (targetSig.isNotEmpty() && buildTeamSignature(e.userPokemon) == targetSig)
        }

        val wins = matrixRow?.wins ?: matchingLogs.count { it.result.equals("WIN", ignoreCase = true) }
        val losses = matrixRow?.losses ?: matchingLogs.count { !it.result.equals("WIN", ignoreCase = true) }
        val games = wins + losses
        val winPct = if (games > 0) ((wins.toDouble() / games) * 100.0).roundToInt() else 0

        var auditScoreSum = 0.0
        var auditScoreCnt = 0
        for (log in matchingLogs) {
            val mt = log.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                auditScoreSum += mt.optimalOrTacticalPct.toDouble()
                auditScoreCnt++
            }
        }
        val avgExecScore: Double? = if (auditScoreCnt > 0) auditScoreSum / auditScoreCnt else matrixRow?.avgEq?.toDouble()

        val topMetaTotal = max(1, preset.topMetaTargetsTotal)
        val topMetaWins = preset.topMetaWinsCount.coerceIn(0, topMetaTotal)
        val coreCoveragePct = ((topMetaWins.toDouble() / topMetaTotal) * 100.0).roundToInt()
        val simEvBr = if (preset.machineAggBr > 0) preset.machineAggBr else preset.leadAggBr

        return TeamCardSummaryKt(
            teamName = preset.name.ifBlank { "Custom GBL Team" }.trim(),
            leagueLabel = cleanCreatorLeagueLabel(preset.league),
            archetype = preset.archetype.ifBlank { "ABC" }.uppercase(Locale.US),
            slots = slots,
            wins = wins,
            losses = losses,
            winPct = winPct,
            netEloDelta = matrixRow?.netEloDelta,
            avgBmfPct = matrixRow?.avgBmfPct,
            totalWae = matrixRow?.totalWae,
            avgWaePct = matrixRow?.avgWaePct,
            avgEq = matrixRow?.avgEq,
            avgExecGrade = scoreToExecGrade(avgExecScore),
            timingOptPct = matrixRow?.timingOptPct,
            timingGrade = matrixRow?.timingGrade ?: "N/A",
            topMetaWinsCount = topMetaWins,
            topMetaTargetsTotal = topMetaTotal,
            coreCoveragePct = coreCoveragePct,
            simEvBr = simEvBr,
            compactImportString = encodeCompactTeamImportString(preset),
            teamShareUrl = buildTeamShareUrl(preset)
        )
    }

    private fun eloToRankBadge(peakElo: Int?, rankRampStatus: GblRankRampStatusKt?): String {
        if (peakElo != null && peakElo >= 3000) return "LEGEND"
        if (peakElo != null && peakElo >= 2750) return "EXPERT"
        if (peakElo != null && peakElo >= 2500) return "VETERAN"
        if (peakElo != null && peakElo >= 2000) return "ACE"
        if (peakElo != null && peakElo > 0) return "RANK 20"
        if (rankRampStatus != null && !rankRampStatus.isRank20Unlocked) {
            return "RANK ${rankRampStatus.currentRank}"
        }
        return "GBL SEASON"
    }

    private data class SwapAggKt(val raw: String, var count: Int = 0, var wins: Int = 0)
    private data class OppLeadAggKt(val raw: String, var games: Int = 0, var wins: Int = 0, var losses: Int = 0)

    fun buildGblWrappedSummary(
        filteredLogs: List<BattleLogEntry>,
        allModeLogs: List<BattleLogEntry>,
        presets: List<TeamPreset>,
        eloReport: EloTiltAnalyticsReportKt,
        rankRampStatus: GblRankRampStatusKt?,
        scopeLabel: String,
        seasonTitle: String
    ): GblWrappedSummaryKt {
        val logs = if (filteredLogs.isNotEmpty()) filteredLogs else allModeLogs
        val wins = logs.count { it.result.equals("WIN", ignoreCase = true) }
        val losses = logs.size - wins
        val winPct = if (logs.isNotEmpty()) ((wins.toDouble() / logs.size) * 100.0).roundToInt() else 0

        val traj = eloReport.trajectory
        val verifiedPoints = traj.points.filter { !it.isStartBaseline && it.verifiedElo != null }
        val peakElo = traj.peakVerifiedElo ?: verifiedPoints.maxOfOrNull { it.verifiedElo ?: 0 }
        val finalElo = traj.latestVerifiedElo ?: verifiedPoints.lastOrNull()?.verifiedElo
        val netEloDelta = traj.netSeasonEloDelta

        val useEloSpark = traj.hasVerifiedElo && verifiedPoints.size >= 2
        val rawSpark: List<Double> = if (useEloSpark) {
            traj.points
                .filter { !it.isStartBaseline && (it.verifiedElo ?: it.estimatedElo) != null }
                .map { ((it.verifiedElo ?: it.estimatedElo)!!).toDouble() }
        } else {
            traj.points
                .filter { !it.isStartBaseline && it.cumWinPct != null }
                .map { it.cumWinPct!! }
        }
        val sparklineValues: List<Double> = if (rawSpark.size > 24) {
            val step = (rawSpark.size - 1).toDouble() / 23.0
            (0 until 24).map { i -> rawSpark[min(rawSpark.size - 1, (i * step).roundToInt())] }
        } else {
            rawSpark
        }
        val sparklineMode = if (useEloSpark) "elo" else "winrate"

        val topRow: TeamAttributionRowKt? = eloReport.teamMatrix
            .filter { it.games >= 3 }
            .sortedWith { a, b ->
                val eA = a.netEloDelta
                val eB = b.netEloDelta
                if (eA != null && eB != null && eA != eB) eB - eA
                else {
                    val wA = a.avgWaePct ?: -99.0
                    val wB = b.avgWaePct ?: -99.0
                    if (abs(wB - wA) > 0.01) wB.compareTo(wA) else b.winPct - a.winPct
                }
            }
            .firstOrNull()
            ?: eloReport.teamMatrix.maxByOrNull { it.winPct }

        val topClimberTeam: GblWrappedTopTeamKt? = if (topRow != null) {
            val matchedPreset = presets.firstOrNull { p ->
                (topRow.teamName.isNotEmpty() && p.name.equals(topRow.teamName, ignoreCase = true)) ||
                    buildTeamSignature(p.pokemon.map { it.name }) == buildTeamSignature(topRow.teamMons)
            }
            val speciesNames: List<String> = (matchedPreset?.pokemon?.map { it.name } ?: topRow.teamMons)
                .filter { it.isNotBlank() }
                .take(3)
            GblWrappedTopTeamKt(
                teamName = topRow.teamName.ifBlank { "Top Squad" },
                leagueLabel = cleanCreatorLeagueLabel(topRow.primaryFormat.leagueLabel),
                speciesNames = speciesNames,
                wins = topRow.wins,
                losses = topRow.losses,
                winPct = topRow.winPct,
                netEloDelta = topRow.netEloDelta,
                avgWaePct = topRow.avgWaePct
            )
        } else null

        val swapCounts: MutableMap<String, SwapAggKt> = HashMap()
        for (log in logs) {
            if (!log.firstSwapActor.equals("USER", ignoreCase = true)) continue
            val swapSpecies = log.userPokemon.getOrNull(1)
            if (swapSpecies.isNullOrBlank() || swapSpecies.equals("Unknown", ignoreCase = true)) continue
            val isSh = isShadowSpeciesName(swapSpecies)
            val key = (if (isSh) "s_" else "") + stripShadowPrefixAndTag(swapSpecies).lowercase(Locale.US)
            val prev = swapCounts.getOrPut(key) { SwapAggKt(raw = swapSpecies) }
            prev.count++
            if (log.result.equals("WIN", ignoreCase = true)) prev.wins++
        }
        val topSwapEntry = swapCounts.values.maxByOrNull { entry ->
            (entry.wins.toDouble() / max(1, entry.count)) * 100.0 + min(10, entry.count)
        }
        val mvpSafeSwap: GblWrappedMvpSwapKt? = if (topSwapEntry != null) {
            GblWrappedMvpSwapKt(
                speciesRaw = topSwapEntry.raw,
                displayName = formatShadowShortName(topSwapEntry.raw),
                isShadow = isShadowSpeciesName(topSwapEntry.raw),
                swapsCount = topSwapEntry.count,
                winPct = ((topSwapEntry.wins.toDouble() / max(1, topSwapEntry.count)) * 100.0).roundToInt()
            )
        } else null

        val leadOppAgg: MutableMap<String, OppLeadAggKt> = HashMap()
        for (log in logs) {
            val oppLead = log.opponents.firstOrNull()
            if (oppLead.isNullOrBlank() || oppLead.equals("Unknown", ignoreCase = true)) continue
            val isSh = isShadowSpeciesName(oppLead)
            val key = (if (isSh) "s_" else "") + stripShadowPrefixAndTag(oppLead).lowercase(Locale.US)
            val prev = leadOppAgg.getOrPut(key) { OppLeadAggKt(raw = oppLead) }
            prev.games++
            if (log.result.equals("WIN", ignoreCase = true)) prev.wins++ else prev.losses++
        }
        val topNem = leadOppAgg.values
            .filter { it.games >= 2 && it.losses > 0 }
            .sortedWith { a, b ->
                if (b.losses != a.losses) b.losses - a.losses
                else (a.wins.toDouble() / a.games).compareTo(b.wins.toDouble() / b.games)
            }
            .firstOrNull()
            ?: leadOppAgg.values.maxByOrNull { it.losses }
        val nemesisLead: GblWrappedNemesisLeadKt? = if (topNem != null) {
            GblWrappedNemesisLeadKt(
                speciesRaw = topNem.raw,
                displayName = formatShadowShortName(topNem.raw),
                isShadow = isShadowSpeciesName(topNem.raw),
                games = topNem.games,
                wins = topNem.wins,
                losses = topNem.losses,
                winPct = ((topNem.wins.toDouble() / max(1, topNem.games)) * 100.0).roundToInt()
            )
        } else null

        val luck = eloReport.luckVsSkillFull
        var execSum = 0.0
        var execCnt = 0
        for (log in logs) {
            val mt = log.coachAudit?.moveTiming
            if (mt != null && mt.eligibleCount > 0) {
                execSum += mt.optimalOrTacticalPct.toDouble()
                execCnt++
            }
        }
        val avgExecScore: Double? = if (execCnt > 0) execSum / execCnt else luck.avgEq?.toDouble()
        val unfavZone = eloReport.leadState.zones.firstOrNull { it.zone == "UNFAVORABLE" }
        val bestTime = eloReport.fatigueAndTilt.timeBuckets
            .filter { it.battlesCount >= 3 && it.winPct != null }
            .maxByOrNull { it.winPct ?: 0 }
        val bestSet = eloReport.fatigueAndTilt.setBuckets
            .filter { it.battlesCount >= 3 && it.winPct != null }
            .maxByOrNull { it.winPct ?: 0 }

        val sweetParts: MutableList<String> = mutableListOf()
        if (bestTime != null) sweetParts.add(bestTime.label)
        if (bestSet != null) sweetParts.add(bestSet.label)
        val sweetSpotLabel = if (sweetParts.isNotEmpty()) sweetParts.joinToString(" · ") else "All Sets"
        val peakWr = bestTime?.winPct ?: bestSet?.winPct ?: winPct

        return GblWrappedSummaryKt(
            scopeLabel = cleanCreatorLeagueLabel(scopeLabel).ifBlank { scopeLabel },
            seasonTitle = cleanCreatorLeagueLabel(seasonTitle).ifBlank { "GBL Season" },
            totalBattles = logs.size,
            wins = wins,
            losses = losses,
            winPct = winPct,
            peakElo = peakElo,
            finalElo = finalElo,
            netEloDelta = netEloDelta,
            rankMilestoneLabel = eloToRankBadge(peakElo, rankRampStatus),
            sparklineValues = sparklineValues,
            sparklineMode = sparklineMode,
            topClimberTeam = topClimberTeam,
            mvpSafeSwap = mvpSafeSwap,
            avgBmfPct = luck.avgBmfPct,
            finalLuckNet = if (luck.points.isNotEmpty()) luck.finalLuckNet else null,
            finalSkillWae = if (luck.points.isNotEmpty()) luck.finalSkillWae else null,
            avgEq = luck.avgEq,
            avgExecGrade = scoreToExecGrade(avgExecScore),
            timingOptPct = luck.timingOptPct,
            timingGrade = luck.timingGrade,
            nemesisLead = nemesisLead,
            unfavorableComebackPct = unfavZone?.actualWinPct,
            unfavorableExpectedBmfPct = unfavZone?.expectedBmfPct,
            sweetSpotLabel = sweetSpotLabel,
            sweetSpotDetail = "$peakWr% Peak WR"
        )
    }
}
