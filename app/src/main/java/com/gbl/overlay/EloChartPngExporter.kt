package com.gbl.overlay

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/**
 * Offscreen 2x high-DPI PNG card renderer & exporter for Season ELO Trajectory,
 * BMF Luck vs. WAE Skill, and combined Season Snapshot cards.
 * Zero storage permissions required on API 31+ (FileProvider cache + MediaStore Pictures).
 */
object EloChartPngExporter {

    const val KIND_TRAJECTORY = "trajectory"
    const val KIND_LUCK_VS_SKILL = "luck_vs_skill"
    const val KIND_LEAD_STATE = "lead_state"
    const val KIND_SEASON_SNAPSHOT = "season_snapshot"

    data class ExportRequest(
        val kind: String,
        val theme: AppThemePalette,
        val scopeLabel: String,
        val wins: Int,
        val losses: Int,
        val chartMode: String,
        val showEstimatedTicks: Boolean,
        val showPreR20: Boolean,
        val highlightedFormatKey: String?,
        val trajectory: EloTrajectorySeriesKt,
        val luckSeries: LuckVsSkillSeriesKt? = null,
        val luckWindowLabel: String = "",
        val leadState: LeadStatePerformanceSummaryKt? = null
    )

    fun formatScopeLabel(
        timeframeFilter: String,
        currentSeasonName: String,
        leagueFilter: String
    ): String {
        val tf = timeframeFilter.trim().uppercase(Locale.US)
        val baseLabel = when (tf) {
            "DAY" -> "Today"
            "YESTERDAY" -> "Yesterday"
            "WEEK" -> "Last 7 Days"
            "CURRENT_MONTH" -> "This Month"
            "LAST_30_DAYS" -> "Last 30 Days"
            "CURRENT_SEASON" -> currentSeasonName.ifBlank { "Current Season" }.trim()
            "PREVIOUS_SEASON" -> "Previous Season"
            else -> "All-Time"
        }
        val rawLg = leagueFilter.trim()
        val upperLg = rawLg.uppercase(Locale.US)
        if (rawLg.isEmpty() || upperLg == "ALL" || upperLg == "ALL LEAGUES" || upperLg == "ALL_LEAGUES") {
            return baseLabel
        }
        var cleanLg = rawLg.replace(Regex("\\s*\\(\\d{3,5}\\)"), "").trim()
        if (cleanLg.uppercase(Locale.US).startsWith("TIER:")) {
            cleanLg = when (cleanLg.substring(5).trim().uppercase(Locale.US)) {
                "GREAT" -> "Great League"
                "ULTRA" -> "Ultra League"
                "MASTER" -> "Master League"
                "LITTLE" -> "Little Cup"
                else -> cleanLg
            }
        } else if (cleanLg.uppercase(Locale.US) == "OLD_CUPS") {
            cleanLg = "Older Cups"
        }
        return if (cleanLg.isNotEmpty()) "$baseLabel · $cleanLg" else baseLabel
    }

    fun buildExportFileName(
        kind: String,
        scopeLabel: String,
        nowMs: Long = System.currentTimeMillis()
    ): String {
        val kindSlug = when (kind) {
            KIND_TRAJECTORY -> "elo-trajectory"
            KIND_LUCK_VS_SKILL -> "luck-vs-skill"
            KIND_LEAD_STATE -> "lead-state"
            else -> "season-snapshot"
        }
        val cleaned = scopeLabel.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
        val scopeSlug = cleaned.take(28).trim('-').ifEmpty { "season" }
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))
        return "silphscope-$kindSlug-$scopeSlug-$dateStr.png"
    }

    private fun wrapTextLines(text: String, paint: Paint, maxWidth: Float, maxLines: Int = 3): List<String> {
        val words = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (words.isEmpty()) return emptyList()
        val lines = ArrayList<String>()
        var current = words[0]
        for (i in 1 until words.size) {
            val candidate = "$current ${words[i]}"
            if (paint.measureText(candidate) <= maxWidth) {
                current = candidate
            } else {
                lines.add(current)
                current = words[i]
                if (lines.size >= maxLines - 1) {
                    var rest = words.subList(i, words.size).joinToString(" ")
                    while (rest.length > 4 && paint.measureText("$rest…") > maxWidth) {
                        rest = rest.dropLast(1)
                    }
                    lines.add(if (paint.measureText(rest) <= maxWidth) rest else "$rest…")
                    return lines
                }
            }
        }
        lines.add(current)
        return lines
    }

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    fun renderCardBitmap(context: Context, req: ExportRequest): Bitmap {
        val theme = req.theme
        val isLight = theme.isLight
        val posCol = if (isLight) 0xFF047857.toInt() else 0xFF34D399.toInt()
        val negCol = if (isLight) 0xFFBE123C.toInt() else 0xFFFB7185.toInt()
        val warnCol = if (isLight) 0xFFB45309.toInt() else 0xFFFBBF24.toInt()
        val infoCol = if (isLight) 0xFF0369A1.toInt() else 0xFF38BDF8.toInt()
        val borderCol = withAlpha(theme.secondaryTextColor, if (isLight) 75 else 65)

        val widthPx = 1680f
        val s = 2.0f
        val outerPad = 24f * s
        val contentW = widthPx - outerPad * 2f

        val includeTraj = (req.kind == KIND_TRAJECTORY || req.kind == KIND_SEASON_SNAPSHOT) &&
            req.trajectory.points.isNotEmpty()
        val luckData = req.luckSeries
        val includeLuck = (req.kind == KIND_LUCK_VS_SKILL || req.kind == KIND_SEASON_SNAPSHOT) &&
            luckData != null && luckData.points.isNotEmpty()
        val leadData = req.leadState
        val includeLead = req.kind == KIND_LEAD_STATE && leadData != null && leadData.totalRankedGames > 0
        val includeLeadStrip = (req.kind == KIND_SEASON_SNAPSHOT || req.kind == KIND_LUCK_VS_SKILL) &&
            leadData != null && leadData.totalRankedGames > 0

        val trajPlotH = 260f * s
        val trajBoxH = trajPlotH + 16f * s
        val luckPlotH = 210f * s
        val luckBoxH = luckPlotH + 16f * s
        val leadPlotH = 200f * s
        val leadBoxH = leadPlotH + 16f * s

        val pillTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 11f * s
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val bodyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 11.5f * s
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }

        // Pre-compute wrapped League Impact pills
        data class PillBox(
            val row: LeagueEloImpactRowKt,
            val eloText: String,
            val recText: String,
            val x: Float,
            val y: Float,
            val w: Float,
            val h: Float
        )
        val pills = ArrayList<PillBox>()
        var impactSectionH = 0f
        if (includeTraj && req.trajectory.leagueImpacts.isNotEmpty()) {
            val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            var curX = labelPaint.measureText("LEAGUE IMPACT: ") + 6f * s
            var curY = 0f
            val pillH = 24f * s
            val gapX = 8f * s
            val gapY = 6f * s
            for (imp in req.trajectory.leagueImpacts) {
                val eloStr = imp.netEloDelta?.let { " ${if (it >= 0) "+$it" else "$it"} ELO" } ?: ""
                val recStr = " (${imp.winPct}% · ${imp.wins}W-${imp.losses}L)"
                val baseStr = "${imp.format.symbol} ${imp.format.shortLabel}"
                val fullW = ceil(
                    (18f * s + pillTextPaint.measureText(baseStr) +
                        (if (eloStr.isNotEmpty()) pillTextPaint.measureText(eloStr) else 0f) +
                        pillTextPaint.measureText(recStr)).toDouble()
                ).toFloat()
                if (curX + fullW > contentW && curX > 0f) {
                    curX = 0f
                    curY += pillH + gapY
                }
                pills.add(PillBox(imp, eloStr, recStr, curX, curY, fullW, pillH))
                curX += fullW + gapX
            }
            impactSectionH = curY + pillH + 10f * s
        }

        val verdictDetailLines: List<String> = if (includeLuck && luckData != null) {
            wrapTextLines(luckData.rolling25Verdict.detail, bodyPaint, contentW - 28f * s, 3)
        } else {
            emptyList()
        }
        val verdictBoxH = if (includeLuck) (30f * s + verdictDetailLines.size * 16f * s + 10f * s) else 0f

        val leadDiagLines: List<String> = if (includeLead && leadData != null) {
            wrapTextLines(leadData.diagnosticSummary, bodyPaint, contentW - 28f * s, 2)
        } else {
            emptyList()
        }
        val leadDiagBoxH = if (includeLead) (28f * s + leadDiagLines.size * 16f * s + 8f * s) else 0f
        val leadStripH = if (includeLeadStrip) 72f * s else 0f
        val luckSubSplitH = if (includeLuck) 22f * s else 0f

        var totalH = outerPad
        val headerH = 64f * s
        totalH += headerH + 12f * s
        if (includeTraj) {
            totalH += trajBoxH + 10f * s + impactSectionH
        }
        if (includeTraj && includeLuck) {
            totalH += 14f * s
        }
        if (includeLuck) {
            if (req.kind == KIND_SEASON_SNAPSHOT) totalH += 24f * s
            totalH += verdictBoxH + 10f * s + 22f * s + luckSubSplitH + luckBoxH + 8f * s
        }
        if (includeLead) {
            totalH += leadDiagBoxH + 10f * s + leadBoxH + 10f * s + 80f * s
        }
        if (includeLeadStrip) {
            totalH += leadStripH + 8f * s
        }
        totalH += 34f * s + outerPad

        val heightPx = ceil(totalH.toDouble()).toInt().coerceAtLeast((360 * s).toInt())
        val bitmap = Bitmap.createBitmap(widthPx.toInt(), heightPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 20f * s
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            color = theme.primaryTextColor
        }
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 12.5f * s
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            color = theme.secondaryTextColor
        }
        val monoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 12f * s
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }

        // Background + outer surface card
        canvas.drawColor(theme.bgColor)
        val outerRect = RectF(8f * s, 8f * s, widthPx - 8f * s, heightPx - 8f * s)
        fillPaint.color = theme.surfaceColor
        canvas.drawRoundRect(outerRect, 18f * s, 18f * s, fillPaint)
        strokePaint.color = borderCol
        strokePaint.strokeWidth = 1.5f * s
        canvas.drawRoundRect(outerRect, 18f * s, 18f * s, strokePaint)

        var y = outerPad + 4f * s
        val totalGames = req.wins + req.losses
        val winPct = if (totalGames > 0) ((req.wins * 100.0) / totalGames).toInt() else 0

        val cardTitle = when (req.kind) {
            KIND_SEASON_SNAPSHOT -> "Season ELO & Skill Snapshot"
            KIND_LUCK_VS_SKILL -> "Matchmaking Luck (BMF v2) vs. Skill (WAE & EQ)"
            KIND_LEAD_STATE -> "3-Zone Lead-State Performance"
            else -> if (req.chartMode == "elo") "Season ELO Trajectory" else "Filtered Win% Trajectory"
        }
        canvas.drawText(cardTitle, outerPad, y + 18f * s, titlePaint)

        // Stat pill top right
        val statParts = ArrayList<String>()
        if (includeTraj && req.trajectory.netSeasonEloDelta != null && req.chartMode == "elo") {
            val d = req.trajectory.netSeasonEloDelta
            val dStr = if (d >= 0) "+$d" else "$d"
            val pkStr = req.trajectory.peakVerifiedElo?.let { " · Peak $it" } ?: ""
            statParts.add("$dStr ELO$pkStr")
        }
        if (includeLuck && luckData != null) {
            val wStr = "${if (luckData.finalSkillWae >= 0) "+" else ""}${String.format(Locale.US, "%.2f", luckData.finalSkillWae)}W"
            val bStr = luckData.avgBmfPct?.let { " · BMF $it%" } ?: ""
            val eqStr = luckData.avgEq?.let { " · EQ $it" } ?: ""
            val timStr = luckData.timingOptPct?.let { " · Tim $it%" } ?: ""
            statParts.add("Skill $wStr$bStr$eqStr$timStr")
        } else if (includeLead && leadData != null) {
            val parts = listOfNotNull(
                leadData.overallAvgWaePct?.let { "${if (it >= 0) "+" else ""}$it% WAE" },
                leadData.overallAvgEq?.let { "EQ $it" },
                leadData.overallTimingOptPct?.let { "Tim $it%" }
            )
            if (parts.isNotEmpty()) statParts.add(parts.joinToString(" · "))
        }
        if (statParts.isNotEmpty()) {
            val badgeTxt = statParts.joinToString("  |  ")
            val badgeW = min(460f * s, monoPaint.measureText(badgeTxt) + 22f * s)
            val badgeH = 26f * s
            val bx = widthPx - outerPad - badgeW
            val badgeCol = when {
                includeTraj && req.trajectory.netSeasonEloDelta != null && req.chartMode == "elo" ->
                    if (req.trajectory.netSeasonEloDelta >= 0) posCol else negCol
                luckData != null && luckData.finalSkillWae >= 0 -> posCol
                includeLead && (leadData?.overallAvgWaePct ?: 0.0) >= 0.0 -> posCol
                else -> warnCol
            }
            val bRect = RectF(bx, y, bx + badgeW, y + badgeH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(bRect, 8f * s, 8f * s, fillPaint)
            strokePaint.color = badgeCol
            strokePaint.strokeWidth = 1.2f * s
            canvas.drawRoundRect(bRect, 8f * s, 8f * s, strokePaint)
            monoPaint.color = badgeCol
            canvas.drawText(badgeTxt, bx + 11f * s, y + 17.5f * s, monoPaint)
        }

        val scopeSub = "${req.scopeLabel}  •  ${req.wins}W–${req.losses}L ($winPct% across $totalGames battles)"
        canvas.drawText(scopeSub, outerPad, y + 40f * s, subPaint)

        strokePaint.color = borderCol
        strokePaint.strokeWidth = 1f * s
        canvas.drawLine(outerPad, y + 54f * s, widthPx - outerPad, y + 54f * s, strokePaint)

        y += headerH + 12f * s

        // Trajectory section
        if (includeTraj) {
            val tRect = RectF(outerPad, y, outerPad + contentW, y + trajBoxH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(tRect, 12f * s, 12f * s, fillPaint)
            strokePaint.color = borderCol
            strokePaint.strokeWidth = 1f * s
            canvas.drawRoundRect(tRect, 12f * s, 12f * s, strokePaint)

            val trajView = EloTrajectoryCanvasView(context.applicationContext).apply {
                themePalette = theme
                series = req.trajectory
                chartMode = req.chartMode
                showEstimatedTicks = req.showEstimatedTicks
                showPreR20BackProjection = req.showPreR20
                highlightedFormatKey = req.highlightedFormatKey
            }
            canvas.save()
            canvas.translate(outerPad + 8f * s, y + 8f * s)
            trajView.renderChartToCanvas(
                canvas = canvas,
                widthPx = contentW - 16f * s,
                heightPx = trajPlotH,
                drawDensity = s,
                showSelectionCrosshair = false
            )
            canvas.restore()
            y += trajBoxH + 10f * s

            if (pills.isNotEmpty()) {
                val lblPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    textSize = 10.5f * s
                    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    color = theme.secondaryTextColor
                }
                canvas.drawText("LEAGUE IMPACT:", outerPad, y + 15.5f * s, lblPaint)
                for (pill in pills) {
                    val px = outerPad + pill.x
                    val py = y + pill.y
                    val pRect = RectF(px, py, px + pill.w, py + pill.h)
                    fillPaint.color = theme.innerCardColor
                    canvas.drawRoundRect(pRect, 8f * s, 8f * s, fillPaint)
                    strokePaint.color = borderCol
                    strokePaint.strokeWidth = 1f * s
                    canvas.drawRoundRect(pRect, 8f * s, 8f * s, strokePaint)

                    var tx = px + 9f * s
                    val ty = py + 15.5f * s
                    val symCol = if (isLight) pill.row.format.colorLight else pill.row.format.colorDark
                    pillTextPaint.color = symCol
                    canvas.drawText(pill.row.format.symbol, tx, ty, pillTextPaint)
                    tx += pillTextPaint.measureText("${pill.row.format.symbol} ")

                    pillTextPaint.color = theme.primaryTextColor
                    canvas.drawText(pill.row.format.shortLabel, tx, ty, pillTextPaint)
                    tx += pillTextPaint.measureText(pill.row.format.shortLabel)

                    if (pill.eloText.isNotEmpty()) {
                        pillTextPaint.color = if ((pill.row.netEloDelta ?: 0) >= 0) posCol else negCol
                        canvas.drawText(pill.eloText, tx, ty, pillTextPaint)
                        tx += pillTextPaint.measureText(pill.eloText)
                    }
                    pillTextPaint.color = theme.secondaryTextColor
                    canvas.drawText(pill.recText, tx, ty, pillTextPaint)
                }
                y += impactSectionH
            }
        }

        if (includeTraj && includeLuck) {
            y += 14f * s
        }

        // Luck vs Skill section
        if (includeLuck && luckData != null) {
            if (req.kind == KIND_SEASON_SNAPSHOT) {
                val secPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    textSize = 14f * s
                    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    color = theme.primaryTextColor
                }
                val suffix = if (req.luckWindowLabel.isNotBlank()) " · ${req.luckWindowLabel}" else ""
                canvas.drawText("Matchmaking Luck (BMF) vs. Execution Skill (WAE)$suffix", outerPad, y + 14f * s, secPaint)
                y += 24f * s
            }

            val vKind = luckData.rolling25Verdict.kind
            val vCol = when (vKind) {
                "UNLUCKY_STRONG_PLAY", "SKILL_SURGE" -> posCol
                "LUCKY_SLOPPY_PLAY", "EXECUTION_DIP" -> warnCol
                else -> infoCol
            }
            val vRect = RectF(outerPad, y, outerPad + contentW, y + verdictBoxH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(vRect, 10f * s, 10f * s, fillPaint)
            strokePaint.color = vCol
            strokePaint.strokeWidth = 1.2f * s
            canvas.drawRoundRect(vRect, 10f * s, 10f * s, strokePaint)

            val vHeadPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 12.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = vCol
            }
            canvas.drawText(luckData.rolling25Verdict.headline, outerPad + 14f * s, y + 20f * s, vHeadPaint)
            bodyPaint.color = theme.primaryTextColor
            verdictDetailLines.forEachIndexed { idx, line ->
                canvas.drawText(line, outerPad + 14f * s, y + (40f + idx * 16f) * s, bodyPaint)
            }
            y += verdictBoxH + 10f * s

            val legPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 11.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val legActual = "━━ Actual Net: ${if (luckData.finalActualNet >= 0) "+" else ""}${String.format(Locale.US, "%.2f", luckData.finalActualNet)} W"
            val legLuck = "┄┄ Matchup Luck (BMF): ${if (luckData.finalLuckNet >= 0) "+" else ""}${String.format(Locale.US, "%.2f", luckData.finalLuckNet)} W" +
                (luckData.avgBmfPct?.let { " ($it% avg)" } ?: "")
            val legSkill = "━━ Execution Skill (WAE): ${if (luckData.finalSkillWae >= 0) "+" else ""}${String.format(Locale.US, "%.2f", luckData.finalSkillWae)} W" +
                (luckData.avgWaePct?.let { " (${if (it >= 0) "+" else ""}$it%)" } ?: "")

            var lx = outerPad
            val ly = y + 12f * s
            legPaint.color = theme.primaryTextColor
            canvas.drawText(legActual, lx, ly, legPaint)
            lx += legPaint.measureText(legActual) + 20f * s
            legPaint.color = warnCol
            canvas.drawText(legLuck, lx, ly, legPaint)
            lx += legPaint.measureText(legLuck) + 20f * s
            legPaint.color = posCol
            canvas.drawText(legSkill, lx, ly, legPaint)
            y += 22f * s

            val subPaintMono = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                color = theme.secondaryTextColor
            }
            fun fmtS(v: Double): String = "${if (v >= 0) "+" else ""}${String.format(Locale.US, "%.2f", v)}W"
            val subParts = ArrayList<String>()
            subParts.add("Lead ${fmtS(luckData.finalLeadLuckNet)} + Back ${fmtS(luckData.finalBacklineLuckNet)}")
            subParts.add("Align ${fmtS(luckData.finalAlignFlipWae)} + Close ${fmtS(luckData.finalCloseoutWae)}")
            luckData.avgEq?.let { subParts.add("🧠 EQ $it/100") }
            luckData.timingOptPct?.let { subParts.add("⏱️ Tim $it% (${luckData.timingGrade})") }
            canvas.drawText(subParts.joinToString("  •  "), outerPad, y + 13f * s, subPaintMono)
            y += 22f * s

            val lRect = RectF(outerPad, y, outerPad + contentW, y + luckBoxH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(lRect, 12f * s, 12f * s, fillPaint)
            strokePaint.color = borderCol
            strokePaint.strokeWidth = 1f * s
            canvas.drawRoundRect(lRect, 12f * s, 12f * s, strokePaint)

            val luckView = LuckVsSkillCanvasView(context.applicationContext).apply {
                themePalette = theme
                series = luckData
            }
            canvas.save()
            canvas.translate(outerPad + 8f * s, y + 8f * s)
            luckView.renderChartToCanvas(
                canvas = canvas,
                widthPx = contentW - 16f * s,
                heightPx = luckPlotH,
                drawDensity = s,
                showSelectionCrosshair = false
            )
            canvas.restore()
            y += luckBoxH + 8f * s
        }

        // Standalone 3-Zone Lead-State section
        if (includeLead && leadData != null) {
            val dRect = RectF(outerPad, y, outerPad + contentW, y + leadDiagBoxH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(dRect, 10f * s, 10f * s, fillPaint)
            strokePaint.color = infoCol
            strokePaint.strokeWidth = 1.2f * s
            canvas.drawRoundRect(dRect, 10f * s, 10f * s, strokePaint)

            val dHeadPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 12f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = infoCol
            }
            canvas.drawText("🎯 Lead-State Diagnosis", outerPad + 14f * s, y + 19f * s, dHeadPaint)
            bodyPaint.color = theme.primaryTextColor
            leadDiagLines.forEachIndexed { idx, line ->
                canvas.drawText(line, outerPad + 14f * s, y + (38f + idx * 16f) * s, bodyPaint)
            }
            y += leadDiagBoxH + 10f * s

            val cRect = RectF(outerPad, y, outerPad + contentW, y + leadBoxH)
            fillPaint.color = theme.innerCardColor
            canvas.drawRoundRect(cRect, 12f * s, 12f * s, fillPaint)
            strokePaint.color = borderCol
            strokePaint.strokeWidth = 1f * s
            canvas.drawRoundRect(cRect, 12f * s, 12f * s, strokePaint)

            val leadView = LeadStatePerformanceCanvasView(context.applicationContext).apply {
                themePalette = theme
                summary = leadData
            }
            canvas.save()
            canvas.translate(outerPad + 8f * s, y + 8f * s)
            leadView.renderChartToCanvas(
                canvas = canvas,
                widthPx = contentW - 16f * s,
                heightPx = leadPlotH,
                drawDensity = s
            )
            canvas.restore()
            y += leadBoxH + 10f * s

            val colGap = 12f * s
            val zBoxW = (contentW - colGap * 2f) / 3f
            val zBoxH = 72f * s
            val zTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 11.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = theme.primaryTextColor
            }
            val zMonoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            }
            leadData.zones.forEachIndexed { idx, z ->
                val zx = outerPad + idx * (zBoxW + colGap)
                val zRect = RectF(zx, y, zx + zBoxW, y + zBoxH)
                fillPaint.color = theme.innerCardColor
                canvas.drawRoundRect(zRect, 10f * s, 10f * s, fillPaint)
                strokePaint.color = borderCol
                strokePaint.strokeWidth = 1f * s
                canvas.drawRoundRect(zRect, 10f * s, 10f * s, strokePaint)

                canvas.drawText("${z.icon} ${z.label} (${z.sharePct}%)", zx + 10f * s, y + 18f * s, zTitlePaint)
                zMonoPaint.color = infoCol
                canvas.drawText(
                    "WR ${z.actualWinPct ?: "—"}% vs BMF ${z.expectedBmfPct ?: "—"}% (n=${z.battlesCount})",
                    zx + 10f * s,
                    y + 39f * s,
                    zMonoPaint
                )
                zMonoPaint.color = if ((z.avgWaePct ?: 0.0) >= 0.0) posCol else negCol
                val waeS = z.avgWaePct?.let { "${if (it >= 0) "+" else ""}$it%" } ?: "—"
                val eqS = z.avgEq?.let { "EQ $it" } ?: "EQ —"
                val timS = z.timingOptPct?.let { "Tim $it%" } ?: "Tim —"
                canvas.drawText("WAE $waeS · $eqS · $timS", zx + 10f * s, y + 58f * s, zMonoPaint)
            }
            y += zBoxH + 8f * s
        }

        // Embedded 3-Zone Lead-State strip inside Season Snapshot / Luck vs Skill PNGs
        if (includeLeadStrip && leadData != null) {
            val stripHdrPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = theme.secondaryTextColor
            }
            canvas.drawText("3-ZONE LEAD-STATE SPLIT (ACTUAL WR VS BMF v2 · WAE · EQ)", outerPad, y + 11f * s, stripHdrPaint)
            val stripY = y + 16f * s
            val colGap = 10f * s
            val zBoxW = (contentW - colGap * 2f) / 3f
            val zBoxH = 50f * s
            val zTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = theme.primaryTextColor
            }
            val zMonoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textSize = 10.5f * s
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            }
            leadData.zones.forEachIndexed { idx, z ->
                val zx = outerPad + idx * (zBoxW + colGap)
                val zRect = RectF(zx, stripY, zx + zBoxW, stripY + zBoxH)
                fillPaint.color = theme.innerCardColor
                canvas.drawRoundRect(zRect, 8f * s, 8f * s, fillPaint)
                strokePaint.color = borderCol
                strokePaint.strokeWidth = 1f * s
                canvas.drawRoundRect(zRect, 8f * s, 8f * s, strokePaint)

                canvas.drawText(
                    "${z.icon} ${z.label.replace(" Lead", "")} (${z.sharePct}%, n=${z.battlesCount})",
                    zx + 9f * s,
                    stripY + 17f * s,
                    zTitlePaint
                )
                zMonoPaint.color = if (z.avgWaePct != null && z.avgWaePct < 0.0) negCol else posCol
                val waeS = z.avgWaePct?.let { "${if (it >= 0) "+" else ""}$it%" } ?: "—"
                val eqS = z.avgEq?.let { " · EQ $it" } ?: ""
                canvas.drawText(
                    "WR ${z.actualWinPct ?: "—"}% vs ${z.expectedBmfPct ?: "—"}% · WAE $waeS$eqS",
                    zx + 9f * s,
                    stripY + 37f * s,
                    zMonoPaint
                )
            }
            y += leadStripH + 8f * s
        }

        // Footer
        strokePaint.color = borderCol
        strokePaint.strokeWidth = 1f * s
        canvas.drawLine(outerPad, heightPx - outerPad - 22f * s, widthPx - outerPad, heightPx - outerPad - 22f * s, strokePaint)

        val footPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 11f * s
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            color = theme.secondaryTextColor
        }
        val fy = heightPx - outerPad - 3f * s
        canvas.drawText("● Open   ◆ Mega   ▲ Limited Cup", outerPad, fy, footPaint)

        val dateLabel = SimpleDateFormat("MMM d, yyyy", Locale.US).format(Date())
        val brandText = "SilphScope PvP  •  silphscopepvp.com  •  $dateLabel"
        footPaint.color = theme.accentColor
        canvas.drawText(brandText, widthPx - outerPad - footPaint.measureText(brandText), fy, footPaint)

        return bitmap
    }

    fun writePngToShareCache(context: Context, bitmap: Bitmap, fileName: String): Uri {
        val dir = File(context.cacheDir, "shared_charts")
        if (!dir.exists()) dir.mkdirs()

        // Keep share cache clean (prune oldest files if > 10)
        val existing = dir.listFiles()?.sortedBy { it.lastModified() }.orEmpty()
        if (existing.size > 10) {
            existing.take(existing.size - 10).forEach { f ->
                try { f.delete() } catch (_: Exception) {}
            }
        }

        val outFile = File(dir, fileName)
        FileOutputStream(outFile).use { fos ->
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)) {
                throw IllegalStateException("PNG compression failed.")
            }
            fos.flush()
        }
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
    }

    fun savePngToGallery(context: Context, bitmap: Bitmap, fileName: String): Pair<Boolean, String> {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/SilphScope PvP")
            put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val itemUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            ?: return false to "❌ Unable to create MediaStore image entry."
        return try {
            val out = resolver.openOutputStream(itemUri)
                ?: throw IllegalStateException("Failed to open gallery output stream.")
            out.use { os ->
                if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, os)) {
                    throw IllegalStateException("PNG compression failed.")
                }
                os.flush()
            }
            val doneValues = ContentValues().apply {
                put(MediaStore.Images.Media.IS_PENDING, 0)
            }
            resolver.update(itemUri, doneValues, null, null)
            true to "💾 Saved $fileName to Pictures/SilphScope PvP!"
        } catch (e: Exception) {
            try { resolver.delete(itemUri, null, null) } catch (_: Exception) {}
            false to "❌ Failed to save PNG: ${e.message ?: "unknown error"}"
        }
    }

    fun launchSharePngIntent(context: Context, uri: Uri, chooserTitle: String, caption: String) {
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TEXT, caption)
            clipData = ClipData.newRawUri(chooserTitle, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(sendIntent, chooserTitle).apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(chooser)
    }
}
