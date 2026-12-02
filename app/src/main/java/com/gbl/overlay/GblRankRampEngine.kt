package com.gbl.overlay

import android.content.SharedPreferences
import com.google.gson.Gson
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

// =============================================================================
// SilphScope PvP — GO Battle League Rank 1–20 Season Ramp Progression Engine
// 1:1 Kotlin mirror of src/data/gblRankRamp.ts (explicit K2 collection types)
// =============================================================================

data class GblRankRequirementKt(
    val fromRank: Int,
    val toRank: Int,
    val kind: String, // "PLAY_BATTLES" | "WIN_BATTLES"
    val target: Int,
    val milestoneBadge: String = ""
)

data class GblRankRampAnchorKt(
    val seasonId: String = "season-curr",
    val seasonStartMs: Long = 0L,
    val anchorRank: Int = 1,
    val anchorProgress: Int = 0,
    val anchorSetBattles: Int = 0,
    val anchorTimeMs: Long = 0L,
    val anchorSource: String = "SEASON_START", // "SEASON_START" | "OCR" | "MANUAL" | "ELO_UNLOCK"
    val rank19WinsTarget: Int = 20, // 20 (Standard) | 25 (Special Season)
    val updatedAt: Long = 0L
)

data class RankLogSampleKt(
    val timestampMs: Long,
    val result: String,
    val gblSetSlotIndex: Int? = null,
    val gblSetGroupKey: String? = null
)

data class GblRankRampStatusKt(
    val isRank20Unlocked: Boolean,
    val currentRank: Int,
    val nextRank: Int?,
    val requirement: GblRankRequirementKt?,
    val progress: Int,
    val target: Int,
    val remaining: Int,
    val setBattles: Int,
    val targetMetAwaitingSetEnd: Boolean,
    val rank19WinsTarget: Int,
    val seasonId: String,
    val preBattleLine: String,
    val idleChipText: String,
    val milestoneTag: String,
    val remainingMinWinsToR20: Int,
    val remainingMinSetsToR20: Int,
    val allSteps: List<GblRankRequirementKt>
)

data class GblOcrNormLineKt(
    val text: String,
    val normLeft: Float,
    val normTop: Float,
    val normRight: Float,
    val normBottom: Float
) {
    val normCenterX: Float get() = (normLeft + normRight) * 0.5f
    val normCenterY: Float get() = (normTop + normBottom) * 0.5f
    val normHeight: Float get() = (normBottom - normTop).coerceAtLeast(0f)
}

data class CurrentSeasonBoundsKt(
    val topNorm: Float,
    val bottomNorm: Float,
    val sectionEndNorm: Float,
    val hasRightColumnStats: Boolean
)

object GblRankRampEngine {

    const val KIND_PLAY_BATTLES = "PLAY_BATTLES"
    const val KIND_WIN_BATTLES = "WIN_BATTLES"

    private val STANDARD_STEPS_PREFIX: List<GblRankRequirementKt> = listOf(
        GblRankRequirementKt(1, 2, KIND_PLAY_BATTLES, 5),
        GblRankRequirementKt(2, 3, KIND_PLAY_BATTLES, 5),
        GblRankRequirementKt(3, 4, KIND_PLAY_BATTLES, 5),
        GblRankRequirementKt(4, 5, KIND_PLAY_BATTLES, 5),
        GblRankRequirementKt(5, 6, KIND_PLAY_BATTLES, 5, "Items Set"),
        GblRankRequirementKt(6, 7, KIND_WIN_BATTLES, 1),
        GblRankRequirementKt(7, 8, KIND_WIN_BATTLES, 1),
        GblRankRequirementKt(8, 9, KIND_WIN_BATTLES, 1),
        GblRankRequirementKt(9, 10, KIND_WIN_BATTLES, 1),
        GblRankRequirementKt(10, 11, KIND_PLAY_BATTLES, 5, "Stardust Set"),
        GblRankRequirementKt(11, 12, KIND_WIN_BATTLES, 5),
        GblRankRequirementKt(12, 13, KIND_WIN_BATTLES, 6),
        GblRankRequirementKt(13, 14, KIND_WIN_BATTLES, 7),
        GblRankRequirementKt(14, 15, KIND_WIN_BATTLES, 8),
        GblRankRequirementKt(15, 16, KIND_PLAY_BATTLES, 5, "Rare Candy Set"),
        GblRankRequirementKt(16, 17, KIND_WIN_BATTLES, 10),
        GblRankRequirementKt(17, 18, KIND_WIN_BATTLES, 15)
    )

    private val LOBBY_CONTEXT_TOKENS: List<String> = listOf(
        "battles played",
        "current season",
        "stardust",
        "reward",
        "go battle",
        "rank up",
        "new rank",
        "battle streak",
        "/5"
    )

    private val LOBBY_RANK_REGEX = Regex(
        """\brank\s*(?:#|:)?\s*(20|1[0-9]|[1-9])\b(?!\s*(?:/\s*5|%|cp\b|hp\b|,\d|0{2,}))""",
        RegexOption.IGNORE_CASE
    )

    private val RIGHT_COL_STAT_TOKENS: List<String> = listOf(
        "win",
        "battle",
        "streak",
        "stardust"
    )

    private val CURRENT_SEASON_ELO_LIKE_REGEX = Regex(
        """(?<!\d)([1-3][.,\s]?[0-9]{3}|[3-9][0-9]{2})(?!\d)"""
    )

    private val THREE_PLUS_DIGITS_REGEX = Regex("""\d{3,}""")

    private val RANK_TIER_WORD_REGEX = Regex(
        """\b(ace|veteran|expert|legend)\b""",
        RegexOption.IGNORE_CASE
    )

    private val BARE_RANK_NUM_REGEX = Regex("""^(20|1[0-9]|[1-9])$""")

    fun getRequirements(rank19WinsTarget: Int = 20): List<GblRankRequirementKt> {
        val r19 = if (rank19WinsTarget == 25) 25 else 20
        val out = ArrayList<GblRankRequirementKt>(19)
        out.addAll(STANDARD_STEPS_PREFIX)
        out.add(GblRankRequirementKt(18, 19, KIND_WIN_BATTLES, r19, "Elite Charged TM"))
        out.add(GblRankRequirementKt(19, 20, KIND_PLAY_BATTLES, 5, "Encounters + ELO"))
        return out
    }

    fun getRequirementForRank(rank: Int, rank19WinsTarget: Int = 20): GblRankRequirementKt? {
        val clamped = rank.coerceIn(1, 20)
        if (clamped >= 20) return null
        return getRequirements(rank19WinsTarget).getOrNull(clamped - 1)
    }

    fun createDefaultSeasonAnchor(
        seasonId: String,
        seasonStartMs: Long,
        rank19WinsTarget: Int = 20
    ): GblRankRampAnchorKt {
        return GblRankRampAnchorKt(
            seasonId = seasonId.ifBlank { "season-curr" },
            seasonStartMs = seasonStartMs.coerceAtLeast(0L),
            anchorRank = 1,
            anchorProgress = 0,
            anchorSetBattles = 0,
            anchorTimeMs = seasonStartMs.coerceAtLeast(0L),
            anchorSource = "SEASON_START",
            rank19WinsTarget = if (rank19WinsTarget == 25) 25 else 20,
            updatedAt = 0L
        )
    }

    fun parseAnchorJson(raw: String?, gson: Gson): GblRankRampAnchorKt? {
        if (raw.isNullOrBlank()) return null
        return try {
            val parsed = gson.fromJson(raw, GblRankRampAnchorKt::class.java) ?: return null
            val r19 = if (parsed.rank19WinsTarget == 25) 25 else 20
            val rank = parsed.anchorRank.coerceIn(1, 20)
            val maxProg = getRequirementForRank(rank, r19)?.target ?: 0
            val src = when (parsed.anchorSource.uppercase(Locale.US)) {
                "OCR", "MANUAL", "ELO_UNLOCK" -> parsed.anchorSource.uppercase(Locale.US)
                else -> "SEASON_START"
            }
            GblRankRampAnchorKt(
                seasonId = parsed.seasonId.ifBlank { "season-curr" },
                seasonStartMs = parsed.seasonStartMs.coerceAtLeast(0L),
                anchorRank = rank,
                anchorProgress = parsed.anchorProgress.coerceIn(0, maxProg),
                anchorSetBattles = parsed.anchorSetBattles.coerceIn(0, 4),
                anchorTimeMs = parsed.anchorTimeMs.coerceAtLeast(0L),
                anchorSource = src,
                rank19WinsTarget = r19,
                updatedAt = parsed.updatedAt.coerceAtLeast(0L)
            )
        } catch (_: Exception) {
            null
        }
    }

    fun loadAnchor(prefs: SharedPreferences, gson: Gson): GblRankRampAnchorKt? {
        val raw = prefs.getString(OverlayService.PREFS_KEY_GBL_RANK_RAMP_STATE_JSON, null)
        return parseAnchorJson(raw, gson)
    }

    fun saveAnchor(
        prefs: SharedPreferences,
        gson: Gson,
        anchor: GblRankRampAnchorKt,
        touchSettingsTimestamp: Boolean = true
    ): String {
        val normalized = GblRankRampAnchorKt(
            seasonId = anchor.seasonId.ifBlank { "season-curr" },
            seasonStartMs = anchor.seasonStartMs.coerceAtLeast(0L),
            anchorRank = anchor.anchorRank.coerceIn(1, 20),
            anchorProgress = anchor.anchorProgress.coerceIn(
                0,
                getRequirementForRank(anchor.anchorRank.coerceIn(1, 20), anchor.rank19WinsTarget)?.target ?: 0
            ),
            anchorSetBattles = anchor.anchorSetBattles.coerceIn(0, 4),
            anchorTimeMs = anchor.anchorTimeMs.coerceAtLeast(0L),
            anchorSource = anchor.anchorSource.uppercase(Locale.US).let {
                if (it in setOf("SEASON_START", "OCR", "MANUAL", "ELO_UNLOCK")) it else "SEASON_START"
            },
            rank19WinsTarget = if (anchor.rank19WinsTarget == 25) 25 else 20,
            updatedAt = anchor.updatedAt.coerceAtLeast(0L)
        )
        val json = gson.toJson(normalized)
        val ed = prefs.edit().putString(OverlayService.PREFS_KEY_GBL_RANK_RAMP_STATE_JSON, json)
        if (touchSettingsTimestamp) {
            ed.putLong(OverlayService.PREFS_KEY_USER_SETTINGS_UPDATED_AT, System.currentTimeMillis())
        }
        ed.apply()
        return json
    }

    fun normalizeAnchorForSeason(
        anchor: GblRankRampAnchorKt?,
        seasonId: String,
        seasonStartMs: Long
    ): GblRankRampAnchorKt {
        val cleanId = seasonId.ifBlank { "season-curr" }
        val cleanStart = seasonStartMs.coerceAtLeast(0L)
        if (anchor == null) {
            return createDefaultSeasonAnchor(cleanId, cleanStart, 20)
        }
        val sameId = anchor.seasonId == cleanId
        val nearStart = anchor.seasonStartMs > 0L &&
            cleanStart > 0L &&
            abs(anchor.seasonStartMs - cleanStart) <= 5L * 86_400_000L
        if (!sameId && !nearStart) {
            return createDefaultSeasonAnchor(cleanId, cleanStart, 20)
        }
        val r19 = if (anchor.rank19WinsTarget == 25) 25 else 20
        val rank = anchor.anchorRank.coerceIn(1, 20)
        val maxProg = getRequirementForRank(rank, r19)?.target ?: 0
        return GblRankRampAnchorKt(
            seasonId = cleanId,
            seasonStartMs = cleanStart,
            anchorRank = rank,
            anchorProgress = anchor.anchorProgress.coerceIn(0, maxProg),
            anchorSetBattles = anchor.anchorSetBattles.coerceIn(0, 4),
            anchorTimeMs = max(cleanStart, anchor.anchorTimeMs),
            anchorSource = anchor.anchorSource,
            rank19WinsTarget = r19,
            updatedAt = anchor.updatedAt.coerceAtLeast(0L)
        )
    }

    fun computeStatusFromBattleLogs(
        anchor: GblRankRampAnchorKt?,
        logs: List<BattleLogEntry>,
        currentUserElo: Int?,
        seasonId: String,
        seasonStartMs: Long,
        seasonEndMs: Long? = null
    ): GblRankRampStatusKt {
        val samples: List<RankLogSampleKt> = logs.map {
            RankLogSampleKt(
                timestampMs = it.timestampMs,
                result = it.result,
                gblSetSlotIndex = it.gblSetSlotIndex,
                gblSetGroupKey = it.gblSetGroupKey
            )
        }
        return computeStatus(anchor, samples, currentUserElo, seasonId, seasonStartMs, seasonEndMs)
    }

    fun computeStatusFromSyncLogs(
        anchor: GblRankRampAnchorKt?,
        logs: List<OverlayService.Companion.SyncBattleLogRecord>,
        currentUserElo: Int?,
        seasonId: String,
        seasonStartMs: Long,
        seasonEndMs: Long? = null
    ): GblRankRampStatusKt {
        val samples: List<RankLogSampleKt> = logs.map {
            RankLogSampleKt(
                timestampMs = it.timestampMs,
                result = it.result,
                gblSetSlotIndex = it.gblSetSlotIndex,
                gblSetGroupKey = it.gblSetGroupKey
            )
        }
        return computeStatus(anchor, samples, currentUserElo, seasonId, seasonStartMs, seasonEndMs)
    }

    fun computeStatus(
        anchor: GblRankRampAnchorKt?,
        seasonLogs: List<RankLogSampleKt>,
        currentUserElo: Int?,
        seasonId: String,
        seasonStartMs: Long,
        seasonEndMs: Long? = null
    ): GblRankRampStatusKt {
        val normAnchor = normalizeAnchorForSeason(anchor, seasonId, seasonStartMs)
        val r19Target = normAnchor.rank19WinsTarget
        val allSteps = getRequirements(r19Target)
        val hasVerifiedElo = currentUserElo != null && currentUserElo in 300..3800

        if (hasVerifiedElo || normAnchor.anchorRank >= 20) {
            return GblRankRampStatusKt(
                isRank20Unlocked = true,
                currentRank = 20,
                nextRank = null,
                requirement = null,
                progress = 0,
                target = 0,
                remaining = 0,
                setBattles = 0,
                targetMetAwaitingSetEnd = false,
                rank19WinsTarget = r19Target,
                seasonId = normAnchor.seasonId,
                preBattleLine = "",
                idleChipText = "🎯 R20+",
                milestoneTag = "ELO Unlocked",
                remainingMinWinsToR20 = 0,
                remainingMinSetsToR20 = 0,
                allSteps = allSteps
            )
        }

        var rank = normAnchor.anchorRank
        var progress = normAnchor.anchorProgress
        var setBattles = normAnchor.anchorSetBattles

        val replayMinTs = max(normAnchor.seasonStartMs, normAnchor.anchorTimeMs)
        val replayMaxTs = if (seasonEndMs != null && seasonEndMs > 0L) seasonEndMs else Long.MAX_VALUE

        val orderedLogs: List<RankLogSampleKt> = seasonLogs
            .filter { it.timestampMs > replayMinTs && it.timestampMs <= replayMaxTs }
            .sortedBy { it.timestampMs }

        var prevSlot: Int? = null
        var prevGroupKey: String? = null

        fun completeSetAndMaybePromote() {
            if (rank < 20) {
                val req = allSteps.getOrNull(rank - 1)
                if (req != null && progress >= req.target) {
                    rank += 1
                    progress = 0 // Strict GBL rule: excess wins in a promotion set never overflow
                }
            }
            setBattles = 0
        }

        for (b in orderedLogs) {
            if (rank >= 20) break
            val slot = b.gblSetSlotIndex?.takeIf { it in 1..5 }
            val grp = b.gblSetGroupKey?.trim()?.takeIf { it.isNotEmpty() }

            if (
                setBattles > 0 &&
                ((slot != null && prevSlot != null && slot <= prevSlot) ||
                    (grp != null && prevGroupKey != null && grp != prevGroupKey))
            ) {
                completeSetAndMaybePromote()
                if (rank >= 20) break
            }

            val req = allSteps.getOrNull(rank - 1) ?: break
            setBattles += 1
            val isWin = b.result.trim().equals("WIN", ignoreCase = true)
            if (req.kind == KIND_PLAY_BATTLES) {
                progress = min(req.target, progress + 1)
            } else if (isWin) {
                progress += 1
            }

            prevSlot = slot
            prevGroupKey = grp

            if (setBattles >= 5 || slot == 5) {
                completeSetAndMaybePromote()
            }
        }

        if (rank >= 20) {
            return GblRankRampStatusKt(
                isRank20Unlocked = true,
                currentRank = 20,
                nextRank = null,
                requirement = null,
                progress = 0,
                target = 0,
                remaining = 0,
                setBattles = 0,
                targetMetAwaitingSetEnd = false,
                rank19WinsTarget = r19Target,
                seasonId = normAnchor.seasonId,
                preBattleLine = "",
                idleChipText = "🎯 R20+",
                milestoneTag = "ELO Unlocked",
                remainingMinWinsToR20 = 0,
                remainingMinSetsToR20 = 0,
                allSteps = allSteps
            )
        }

        val activeReq = allSteps[rank - 1]
        val clampedProg = progress.coerceIn(0, activeReq.target)
        val remaining = (activeReq.target - clampedProg).coerceAtLeast(0)
        val targetMetAwaitingSetEnd = remaining == 0 && setBattles in 1..4

        var remWins = if (activeReq.kind == KIND_WIN_BATTLES) remaining else 0
        var remSets = if (activeReq.kind == KIND_PLAY_BATTLES) 1 else max(1, ceil(remaining / 5.0).toInt())
        for (r in (rank + 1)..19) {
            val step = allSteps.getOrNull(r - 1) ?: continue
            if (step.kind == KIND_WIN_BATTLES) {
                remWins += step.target
                remSets += ceil(step.target / 5.0).toInt()
            } else {
                remSets += 1
            }
        }

        val preBattleLine = when {
            activeReq.kind == KIND_PLAY_BATTLES -> when {
                rank == 19 -> "🏅 R19 → R20 · Play $clampedProg/${activeReq.target} · Need $remaining (ELO next!)"
                activeReq.milestoneBadge.isNotEmpty() -> "🏅 R$rank → R${rank + 1} · Play $clampedProg/${activeReq.target} · Need $remaining (${activeReq.milestoneBadge})"
                else -> "🏅 R$rank → R${rank + 1} · Play $clampedProg/${activeReq.target} · Need $remaining more"
            }
            targetMetAwaitingSetEnd -> "🏅 R$rank → R${rank + 1} · ${activeReq.target}/${activeReq.target}W ✓ · Finish set ($setBattles/5)"
            else -> "🏅 R$rank → R${rank + 1} · $clampedProg/${activeReq.target} Wins · Need ${remaining}W"
        }

        val idleChipText = when {
            targetMetAwaitingSetEnd -> "🏅 R$rank · ✓ Set"
            activeReq.kind == KIND_PLAY_BATTLES -> "🏅 R$rank · $clampedProg/${activeReq.target}"
            else -> "🏅 R$rank · $clampedProg/${activeReq.target}W"
        }

        return GblRankRampStatusKt(
            isRank20Unlocked = false,
            currentRank = rank,
            nextRank = rank + 1,
            requirement = activeReq,
            progress = clampedProg,
            target = activeReq.target,
            remaining = remaining,
            setBattles = setBattles,
            targetMetAwaitingSetEnd = targetMetAwaitingSetEnd,
            rank19WinsTarget = r19Target,
            seasonId = normAnchor.seasonId,
            preBattleLine = preBattleLine,
            idleChipText = idleChipText,
            milestoneTag = activeReq.milestoneBadge,
            remainingMinWinsToR20 = remWins,
            remainingMinSetsToR20 = remSets,
            allSteps = allSteps
        )
    }

    /**
     * Parses `RANK 1`..`RANK 20` from GBL Lobby / Rank-Up ML Kit OCR lines.
     * Requires GBL context tokens so Pokémon names, CP numbers, or HUD badges are never misread.
     */
    fun parseGblRankFromLobbyTextLines(lines: List<String>): Int? {
        if (lines.isEmpty()) return null
        val joinedLower = lines.joinToString(" ").lowercase(Locale.US)
        if (LOBBY_CONTEXT_TOKENS.none { joinedLower.contains(it) }) return null
        for (line in lines) {
            val trimmed = line.trim()
            if (trimmed.isEmpty()) continue
            val m = LOBBY_RANK_REGEX.find(trimmed) ?: continue
            val num = m.groupValues.getOrNull(1)?.toIntOrNull()
            if (num != null && num in 1..20) {
                return num
            }
        }
        return null
    }

    /**
     * Locates the `CURRENT SEASON` section header and its lower boundary (`Ends in`, `SEE SCHEDULE`, or `LAST SEASON`)
     * so pre-Rank 20 badge OCR and Rank 20+ ELO OCR never leak into `LAST SEASON` cards below.
     */
    fun findCurrentSeasonBounds(lines: List<GblOcrNormLineKt>): CurrentSeasonBoundsKt? {
        if (lines.isEmpty()) return null
        var topNorm = -1f
        var bottomNorm = -1f
        for (line in lines) {
            val lTxt = line.text.lowercase(Locale.US)
            if (lTxt.contains("current season")) {
                topNorm = line.normTop.coerceIn(0.14f, 0.92f)
                bottomNorm = line.normBottom.coerceIn(0.14f, 0.94f)
                break
            }
        }
        if (topNorm < 0f) {
            for (line in lines) {
                val lTxt = line.text.lowercase(Locale.US)
                if (!lTxt.contains("current")) continue
                val cCy = line.normCenterY
                val mate = lines.firstOrNull { other ->
                    other !== line &&
                        other.text.lowercase(Locale.US).contains("season") &&
                        abs(other.normCenterY - cCy) <= 0.022f
                }
                if (mate != null) {
                    topNorm = minOf(line.normTop, mate.normTop).coerceIn(0.14f, 0.92f)
                    bottomNorm = maxOf(line.normBottom, mate.normBottom).coerceIn(0.14f, 0.94f)
                    break
                }
            }
        }
        if (topNorm < 0f) return null

        var sectionEndNorm = 1.0f
        for (line in lines) {
            if (line.normTop <= bottomNorm + 0.01f) continue
            val lTxt = line.text.lowercase(Locale.US)
            if (lTxt.contains("last season") || lTxt.contains("see schedule") || lTxt.contains("ends in")) {
                if (line.normTop < sectionEndNorm) {
                    sectionEndNorm = line.normTop
                }
            } else if (lTxt.contains("last")) {
                val lCy = line.normCenterY
                val mate = lines.firstOrNull { other ->
                    other !== line &&
                        other.normTop > bottomNorm + 0.01f &&
                        other.text.lowercase(Locale.US).contains("season") &&
                        abs(other.normCenterY - lCy) <= 0.022f
                }
                if (mate != null) {
                    val splitTop = minOf(line.normTop, mate.normTop)
                    if (splitTop < sectionEndNorm) {
                        sectionEndNorm = splitTop
                    }
                }
            }
        }

        val statsMaxY = minOf(bottomNorm + 0.24f, sectionEndNorm)
        val hasRightColumnStats = lines.any { line ->
            line.normLeft >= 0.30f &&
                line.normCenterY >= (bottomNorm - 0.005f) &&
                line.normCenterY <= statsMaxY &&
                RIGHT_COL_STAT_TOKENS.any { tok -> line.text.lowercase(Locale.US).contains(tok) }
        }

        return CurrentSeasonBoundsKt(
            topNorm = topNorm,
            bottomNorm = bottomNorm,
            sectionEndNorm = sectionEndNorm,
            hasRightColumnStats = hasRightColumnStats
        )
    }

    /**
     * Parses the bare Rank `1..20` numeral inside the left shield badge of `CURRENT SEASON`
     * when no Rank 20+ ELO or tier word (`ACE`, `VETERAN`, etc.) is present in the left column.
     */
    fun parseCurrentSeasonRankBadge(
        lines: List<GblOcrNormLineKt>,
        bounds: CurrentSeasonBoundsKt
    ): Int? {
        if (!bounds.hasRightColumnStats) return null
        val maxY = minOf(bounds.bottomNorm + 0.22f, bounds.sectionEndNorm - 0.004f)
        if (maxY <= bounds.bottomNorm) return null

        val leftColumnLines: List<GblOcrNormLineKt> = lines.filter { line ->
            line.normLeft >= 0.06f &&
                line.normRight <= 0.44f &&
                line.normCenterY > bounds.bottomNorm &&
                line.normCenterY <= maxY
        }
        if (leftColumnLines.any { line ->
                CURRENT_SEASON_ELO_LIKE_REGEX.containsMatchIn(line.text) ||
                    RANK_TIER_WORD_REGEX.containsMatchIn(line.text)
            }
        ) {
            return null
        }

        for (line in leftColumnLines) {
            if (line.normLeft < 0.08f ||
                line.normRight > 0.38f ||
                line.normCenterX !in 0.12f..0.34f ||
                line.normCenterY <= (bounds.bottomNorm + 0.005f) ||
                line.normHeight < 0.011f
            ) {
                continue
            }
            val trimmed = line.text.trim()
            if (!BARE_RANK_NUM_REGEX.matches(trimmed)) continue
            val hasSameRowLeftSibling = leftColumnLines.any { other ->
                other !== line &&
                    abs(other.normCenterY - line.normCenterY) <= 0.018f &&
                    other.text.any { ch -> ch.isDigit() || ch == ',' || ch == '+' || ch == '-' }
            }
            if (hasSameRowLeftSibling) continue
            val parsed = trimmed.toIntOrNull()
            if (parsed != null && parsed in 1..20) {
                return parsed
            }
        }
        return null
    }

    /**
     * Parses a focused 2x-upscaled badge crop's OCR lines for a bare Rank `1..20` numeral.
     */
    fun parseFocusedBadgeRankText(lines: List<String>): Int? {
        if (lines.isEmpty()) return null
        val joined = lines.joinToString(" ")
        if (THREE_PLUS_DIGITS_REGEX.containsMatchIn(joined) ||
            CURRENT_SEASON_ELO_LIKE_REGEX.containsMatchIn(joined) ||
            RANK_TIER_WORD_REGEX.containsMatchIn(joined)
        ) {
            return null
        }
        for (line in lines) {
            val trimmed = line.trim()
            if (!BARE_RANK_NUM_REGEX.matches(trimmed)) continue
            val parsed = trimmed.toIntOrNull()
            if (parsed != null && parsed in 1..20) {
                return parsed
            }
        }
        return null
    }

    /**
     * Suppresses Rank 20+ ELO prompts/alerts while the trainer is pre-Rank 20 (`!isRank20Unlocked`)
     * or has explicitly muted ELO prompts as unranked, as long as no ELO is currently locked.
     */
    fun shouldSuppressPreRank20EloPrompt(
        currentUserElo: Int?,
        unrankedMuted: Boolean,
        rankRampStatus: GblRankRampStatusKt?
    ): Boolean {
        return currentUserElo == null &&
            (unrankedMuted || (rankRampStatus != null && !rankRampStatus.isRank20Unlocked))
    }

    fun toHudMap(status: GblRankRampStatusKt): Map<String, Any?> {
        return mapOf(
            "isRank20Unlocked" to status.isRank20Unlocked,
            "currentRank" to status.currentRank,
            "nextRank" to status.nextRank,
            "reqKind" to (status.requirement?.kind ?: ""),
            "progress" to status.progress,
            "target" to status.target,
            "remaining" to status.remaining,
            "setBattles" to status.setBattles,
            "targetMetAwaitingSetEnd" to status.targetMetAwaitingSetEnd,
            "rank19WinsTarget" to status.rank19WinsTarget,
            "preBattleLine" to status.preBattleLine,
            "idleChipText" to status.idleChipText,
            "milestoneTag" to status.milestoneTag
        )
    }
}
