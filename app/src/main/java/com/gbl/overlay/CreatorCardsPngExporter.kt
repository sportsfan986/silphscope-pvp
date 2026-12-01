package com.gbl.overlay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Offscreen 2x High-DPI Canvas PNG exporter for #8 Creator & Sharing Suite:
 *  - Team Card Variant A (16:10, 1680x1050) w/ real sprites, Shadow aura/flames, Lv51 Best Buddy, BMF/WAE/EQ
 *  - End-of-Season GBL Wrapped Dual-Format (9:16 1080x1920 & 4:5 1080x1350)
 */
object CreatorCardsPngExporter {

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    private fun posHex(theme: AppThemePalette): Int =
        if (theme.isLight) Color.parseColor("#047857") else Color.parseColor("#34D399")

    private fun negHex(theme: AppThemePalette): Int =
        if (theme.isLight) Color.parseColor("#BE123C") else Color.parseColor("#FB7185")

    private fun warnHex(theme: AppThemePalette): Int =
        if (theme.isLight) Color.parseColor("#B45309") else Color.parseColor("#FBBF24")

    private fun infoHex(theme: AppThemePalette): Int =
        if (theme.isLight) Color.parseColor("#0369A1") else Color.parseColor("#38BDF8")

    private fun shadowPurple(): Int = Color.parseColor("#A855F7")

    fun buildTeamCardFilename(teamName: String, nowMs: Long = System.currentTimeMillis()): String {
        val slug = teamName.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
            .take(28)
            .trim('-')
            .ifEmpty { "team" }
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))
        return "silphscope-team-$slug-$dateStr.png"
    }

    fun buildGblWrappedFilename(
        scopeLabel: String,
        format: String,
        nowMs: Long = System.currentTimeMillis()
    ): String {
        val slug = scopeLabel.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
            .take(24)
            .trim('-')
            .ifEmpty { "season" }
        val fmtSlug = if (format == "9:16") "9x16" else "4x5"
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))
        return "silphscope-wrapped-$slug-$fmtSlug-$dateStr.png"
    }

    private fun fitText(text: String, paint: Paint, maxWidth: Float): String {
        if (paint.measureText(text) <= maxWidth) return text
        var s = text
        while (s.length > 3 && paint.measureText("$s…") > maxWidth) {
            s = s.dropLast(1)
        }
        return if (s.length <= 3) text.take(3) else "$s…"
    }

    private fun drawPill(
        canvas: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        r: Float,
        fill: Int,
        stroke: Int?,
        strokeW: Float,
        text: String,
        textPaint: Paint
    ) {
        val rect = RectF(x, y, x + w, y + h)
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = fill
        }
        canvas.drawRoundRect(rect, r, r, fillPaint)
        if (stroke != null && strokeW > 0f) {
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW
                color = stroke
            }
            canvas.drawRoundRect(rect, r, r, strokePaint)
        }
        val oldAlign = textPaint.textAlign
        textPaint.textAlign = Paint.Align.CENTER
        val fm = textPaint.fontMetrics
        val cy = y + h / 2f - (fm.ascent + fm.descent) / 2f
        canvas.drawText(fitText(text, textPaint, w - r), x + w / 2f, cy, textPaint)
        textPaint.textAlign = oldAlign
    }

    private fun drawShadowAuraAndFlames(canvas: Canvas, cx: Float, cy: Float, radius: Float, scale: Float) {
        val purple = Color.parseColor("#A855F7")
        val deepPurple = Color.parseColor("#7E22CE")
        val violet = Color.parseColor("#C084FC")
        val radialPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                cx,
                cy,
                radius * 1.18f,
                intArrayOf(withAlpha(purple, 155), withAlpha(deepPurple, 85), withAlpha(deepPurple, 0)),
                floatArrayOf(0f, 0.56f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawCircle(cx, cy, radius * 1.18f, radialPaint)

        val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f * scale
            color = withAlpha(violet, 145)
        }
        canvas.drawCircle(cx, cy, radius * 0.9f, ringPaint)

        // Flame wisps
        val flamePaint1 = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = withAlpha(violet, 180) }
        val p1 = Path().apply {
            moveTo(cx - radius * 0.52f, cy - radius * 0.25f)
            quadTo(cx - radius * 0.88f, cy - radius * 0.72f, cx - radius * 0.24f, cy - radius * 0.88f)
            quadTo(cx - radius * 0.42f, cy - radius * 0.54f, cx - radius * 0.14f, cy - radius * 0.38f)
            close()
        }
        canvas.drawPath(p1, flamePaint1)

        val flamePaint2 = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = withAlpha(Color.parseColor("#E9D5FF"), 145) }
        val p2 = Path().apply {
            moveTo(cx + radius * 0.48f, cy - radius * 0.22f)
            quadTo(cx + radius * 0.88f, cy - radius * 0.68f, cx + radius * 0.22f, cy - radius * 0.86f)
            quadTo(cx + radius * 0.42f, cy - radius * 0.50f, cx + radius * 0.12f, cy - radius * 0.36f)
            close()
        }
        canvas.drawPath(p2, flamePaint2)
    }

    private fun drawSpriteOrFallback(
        canvas: Canvas,
        cx: Float,
        cy: Float,
        size: Float,
        rawName: String,
        isShadow: Boolean,
        spriteBmp: Bitmap?,
        theme: AppThemePalette,
        scale: Float,
        isBestBuddy: Boolean = false,
        showShadowBadge: Boolean = true
    ) {
        val spec = PokemonSpriteLoader.resolveSpriteSpec(rawName, isShadow)
        if (spec.isShadow) {
            drawShadowAuraAndFlames(canvas, cx, cy, size * 0.58f, scale)
        } else {
            val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = withAlpha(spec.primaryColor, 36) }
            canvas.drawCircle(cx, cy, size * 0.48f, halo)
        }

        if (spriteBmp != null && !spriteBmp.isRecycled) {
            val aspect = spriteBmp.width.toFloat() / max(1, spriteBmp.height).toFloat()
            val drawW: Float
            val drawH: Float
            if (aspect >= 1f) {
                drawW = size
                drawH = size / aspect
            } else {
                drawH = size
                drawW = size * aspect
            }
            val dst = RectF(cx - drawW / 2f, cy - drawH / 2f, cx + drawW / 2f, cy + drawH / 2f)
            val bmpPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            canvas.drawBitmap(spriteBmp, Rect(0, 0, spriteBmp.width, spriteBmp.height), dst, bmpPaint)
        } else {
            val bgP = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = withAlpha(spec.primaryColor, 72) }
            val stP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2f * scale
                color = spec.primaryColor
            }
            canvas.drawCircle(cx, cy, size * 0.36f, bgP)
            canvas.drawCircle(cx, cy, size * 0.36f, stP)
            val monoP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = size * 0.28f
                textAlign = Paint.Align.CENTER
            }
            val fm = monoP.fontMetrics
            canvas.drawText(spec.monogram, cx, cy - (fm.ascent + fm.descent) / 2f, monoP)
        }

        if (spec.isShadow && showShadowBadge) {
            val bx = cx - size * 0.48f
            val by = cy - size * 0.46f
            val pillP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 9.5f * scale
            }
            drawPill(
                canvas, bx, by, 54f * scale, 18f * scale, 9f * scale,
                Color.parseColor("#581C87"), Color.parseColor("#D8B4FE"), 1.2f * scale,
                "🔥 SHAD", pillP
            )
        }

        if (isBestBuddy) {
            val bx = cx + size * 0.14f
            val by = cy - size * 0.46f
            val pillP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#FDE68A")
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 9.5f * scale
            }
            drawPill(
                canvas, bx, by, 44f * scale, 18f * scale, 9f * scale,
                Color.parseColor("#78350F"), Color.parseColor("#FBBF24"), 1.2f * scale,
                "🏅Lv51", pillP
            )
        }
    }

    /**
     * Renders #8 Variant A: 3-Column Tactical Showcase (16:10, 1680x1050 at 2x scale).
     */
    suspend fun renderTeamCardVariantABitmap(
        context: Context,
        summary: TeamCardSummaryKt,
        theme: AppThemePalette
    ): Bitmap {
        val cardW = 840f
        val cardH = 525f
        val s = 2f
        val wPx = (cardW * s).roundToInt()
        val hPx = (cardH * s).roundToInt()
        val bitmap = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        // Load sprites concurrently-sequentially on IO
        val slotBitmaps: List<Bitmap?> = summary.slots.map { slot ->
            PokemonSpriteLoader.loadSpriteBitmapOrNull(context, slot.rawName, 220, slot.isShadow)
        }

        // Background + radial accents
        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, wPx.toFloat(), hPx.toFloat(),
                theme.bgColor, theme.surfaceColor, Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, wPx.toFloat(), hPx.toFloat(), bgPaint)

        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f * s
            color = theme.overlayBorderColor
        }
        canvas.drawRoundRect(RectF(3f * s, 3f * s, wPx - 3f * s, hPx - 3f * s), 18f * s, 18f * s, borderPaint)

        val pad = 24f * s
        val pos = posHex(theme)
        val neg = negHex(theme)
        val warn = warnHex(theme)
        val info = infoHex(theme)

        // Top Header Bar
        val leagueW = 148f * s
        val pillTxt = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = info
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 10.5f * s
        }
        drawPill(
            canvas, pad, pad, leagueW, 24f * s, 12f * s,
            withAlpha(info, 36), info, 1.3f * s,
            summary.leagueLabel.uppercase(Locale.US), pillTxt
        )

        val archCol = if (summary.archetype == "ABB") Color.parseColor("#C084FC") else pos
        pillTxt.color = archCol
        drawPill(
            canvas, pad + leagueW + 8f * s, pad, 56f * s, 24f * s, 12f * s,
            withAlpha(archCol, 36), archCol, 1.3f * s,
            summary.archetype, pillTxt
        )

        val hasLogged = summary.wins + summary.losses > 0
        val recordTxt = if (hasLogged) "${summary.wins}W–${summary.losses}L (${summary.winPct}%)" else "NEW TEAM"
        val eloDelta = summary.netEloDelta
        val eloTxt = if (eloDelta != null) "${if (eloDelta >= 0) "+" else ""}$eloDelta ELO" else "Sim EV ${summary.simEvBr}"
        val recordCol = if (hasLogged) (if (summary.winPct >= 50) pos else neg) else info
        pillTxt.color = recordCol
        val recW = 198f * s
        drawPill(
            canvas, wPx - pad - recW, pad, recW, 24f * s, 12f * s,
            withAlpha(recordCol, 36), recordCol, 1.3f * s,
            "$recordTxt · $eloTxt", pillTxt
        )

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.primaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 21f * s
        }
        canvas.drawText(fitText(summary.teamName, titlePaint, wPx - pad * 2f - 210f * s), pad, pad + 50f * s, titlePaint)

        // Brand tag on top right
        val brandTop = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.accentColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 11f * s
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("SILPHSCOPE PVP • TACTICAL CARD", wPx - pad, pad + 47f * s, brandTop)

        // 3 Pokemon Tactical Columns
        val colsTop = pad + 64f * s
        val colsH = 290f * s
        val gap = 14f * s
        val colW = (wPx - pad * 2f - gap * 2f) / 3f

        summary.slots.take(3).forEachIndexed { idx, slot ->
            val cx = pad + idx * (colW + gap)
            val cy = colsTop
            val isLead = idx == 0
            val roleCol = if (isLead) info else if (idx == 1) pos else warn

            val cardFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = theme.innerCardColor }
            val cardStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = (if (slot.isShadow) 1.9f else 1.4f) * s
                color = if (slot.isShadow) withAlpha(shadowPurple(), 170) else withAlpha(roleCol, 130)
            }
            val colRect = RectF(cx, cy, cx + colW, cy + colsH)
            canvas.drawRoundRect(colRect, 14f * s, 14f * s, cardFill)
            canvas.drawRoundRect(colRect, 14f * s, 14f * s, cardStroke)

            val roleP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = roleCol
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 9.5f * s
            }
            drawPill(
                canvas, cx + 10f * s, cy + 10f * s, 82f * s, 18f * s, 9f * s,
                withAlpha(roleCol, 36), roleCol, 1f * s,
                slot.roleLabel, roleP
            )

            val cpP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (slot.isBestBuddy) warn else theme.secondaryTextColor
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 10.5f * s
                textAlign = Paint.Align.RIGHT
            }
            canvas.drawText(
                "CP ${slot.cp}${if (slot.isBestBuddy) " · Lv51" else ""}",
                cx + colW - 10f * s, cy + 23f * s, cpP
            )

            drawSpriteOrFallback(
                canvas = canvas,
                cx = cx + colW / 2f,
                cy = cy + 90f * s,
                size = 96f * s,
                rawName = slot.rawName,
                isShadow = slot.isShadow,
                spriteBmp = slotBitmaps.getOrNull(idx),
                theme = theme,
                scale = s,
                isBestBuddy = slot.isBestBuddy
            )

            val nameP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (slot.isShadow) Color.parseColor("#E9D5FF") else theme.primaryTextColor
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 14.5f * s
                textAlign = Paint.Align.CENTER
            }
            canvas.drawText(fitText(slot.displayName, nameP, colW - 18f * s), cx + colW / 2f, cy + 162f * s, nameP)

            val ivP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.secondaryTextColor
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 10f * s
                textAlign = Paint.Align.CENTER
            }
            val plusLabel = if (slot.plusMoveLevel > 0) "  •  Move+${slot.plusMoveLevel}" else ""
            canvas.drawText("IVs ${slot.ivs}$plusLabel", cx + colW / 2f, cy + 180f * s, ivP)

            val moveLabels: List<String> = listOf(slot.fastMove, slot.chargedMove1, slot.chargedMove2)
                .filter { it.isNotBlank() && it != "—" }
            moveLabels.take(3).forEachIndexed { mIdx, mv ->
                val my = cy + 196f * s + mIdx * 26f * s
                val mvColor = if (mIdx == 0) info else if (slot.plusMoveLevel > 0 && mIdx == 1) warn else pos
                val mvP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = theme.primaryTextColor
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                    textSize = 10f * s
                }
                drawPill(
                    canvas, cx + 10f * s, my, colW - 20f * s, 21f * s, 6f * s,
                    withAlpha(theme.surfaceColor, 225), withAlpha(mvColor, 145), 1.1f * s,
                    mv, mvP
                )
            }
        }

        // Bottom 4-KPI Strip
        val kpiTop = colsTop + colsH + 14f * s
        val kpiH = 66f * s
        val kpiGap = 12f * s
        val kpiW = (wPx - pad * 2f - kpiGap * 3f) / 4f
        val kpis = listOf(
            Triple(
                "BMF v2 & TOTAL WAE",
                if (summary.avgBmfPct != null) {
                    val wStr = if (summary.totalWae != null) "${if (summary.totalWae >= 0) "+" else ""}${String.format(Locale.US, "%.1f", summary.totalWae)}" else "—"
                    "${summary.avgBmfPct.roundToInt()}% · $wStr"
                } else "Awaiting Logs",
                info
            ),
            Triple(
                "EXECUTION & TIMING",
                if (summary.avgEq != null) "${summary.avgExecGrade} (${summary.avgEq} EQ)" else "${summary.timingOptPct ?: 0}% Timing (${summary.timingGrade})",
                if (summary.avgExecGrade == "S" || summary.avgExecGrade == "A") pos else info
            ),
            Triple(
                "CORE META COVERAGE",
                "${summary.topMetaWinsCount}/${summary.topMetaTargetsTotal} (${summary.coreCoveragePct}%)",
                if (summary.coreCoveragePct >= 65) pos else warn
            ),
            Triple(
                "1-TAP TEAM IMPORT",
                "silphscopepvp.com/?team=…",
                theme.accentColor
            )
        )
        kpis.forEachIndexed { i, (label, valStr, valCol) ->
            val kx = pad + i * (kpiW + kpiGap)
            val boxFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = theme.elevatedColor }
            val boxStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 1.2f * s
                color = theme.overlayBorderColor
            }
            val r = RectF(kx, kpiTop, kx + kpiW, kpiTop + kpiH)
            canvas.drawRoundRect(r, 11f * s, 11f * s, boxFill)
            canvas.drawRoundRect(r, 11f * s, 11f * s, boxStroke)

            val lblP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.secondaryTextColor
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 9f * s
            }
            canvas.drawText(label, kx + 10f * s, kpiTop + 20f * s, lblP)
            val valP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = valCol
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 13.5f * s
            }
            canvas.drawText(fitText(valStr, valP, kpiW - 20f * s), kx + 10f * s, kpiTop + 46f * s, valP)
        }

        // Footer
        val footY = hPx - 14f * s
        val footP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.secondaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 10f * s
        }
        canvas.drawText("Free Team Card • Scan or Tap ?team= Link to Import", pad, footY, footP)
        val rightFootP = Paint(footP).apply {
            color = theme.accentColor
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("SilphScope PvP  •  silphscopepvp.com", wPx - pad, footY, rightFootP)

        return bitmap
    }

    /**
     * Renders #8 End-of-Season GBL Wrapped Dual-Format PNG:
     *  - "9:16" => 1080x1920 (Stories / Shorts / Reels / TikTok)
     *  - "4:5"  => 1080x1350 (Discord / Reddit / X Social Feed)
     */
    suspend fun renderGblWrappedBitmap(
        context: Context,
        summary: GblWrappedSummaryKt,
        format: String,
        theme: AppThemePalette
    ): Bitmap {
        val isStory = format == "9:16"
        val cardW = 540f
        val cardH = if (isStory) 960f else 675f
        val s = 2f
        val wPx = (cardW * s).roundToInt()
        val hPx = (cardH * s).roundToInt()
        val bitmap = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        // Load sprites for Top Climber trio, MVP Safe-Swap & Nemesis Lead
        val climberBmps: List<Bitmap?> = (summary.topClimberTeam?.speciesNames ?: emptyList()).take(3).map { sp ->
            PokemonSpriteLoader.loadSpriteBitmapOrNull(context, sp, 160, null)
        }
        val swapBmp: Bitmap? = summary.mvpSafeSwap?.let {
            PokemonSpriteLoader.loadSpriteBitmapOrNull(context, it.speciesRaw, 128, it.isShadow)
        }
        val nemesisBmp: Bitmap? = summary.nemesisLead?.let {
            PokemonSpriteLoader.loadSpriteBitmapOrNull(context, it.speciesRaw, 128, it.isShadow)
        }

        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(0f, 0f, wPx.toFloat(), hPx.toFloat(), theme.bgColor, theme.surfaceColor, Shader.TileMode.CLAMP)
        }
        canvas.drawRect(0f, 0f, wPx.toFloat(), hPx.toFloat(), bgPaint)

        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f * s
            color = theme.overlayBorderColor
        }
        canvas.drawRoundRect(RectF(3f * s, 3f * s, wPx - 3f * s, hPx - 3f * s), 18f * s, 18f * s, borderPaint)

        val pad = 22f * s
        val pos = posHex(theme)
        val neg = negHex(theme)
        val warn = warnHex(theme)
        val info = infoHex(theme)

        // Header
        val pillP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = warn
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 10f * s
        }
        drawPill(canvas, pad, pad, 134f * s, 22f * s, 11f * s, withAlpha(warn, 38), warn, 1.2f * s, "🏆 GBL WRAPPED", pillP)
        pillP.color = info
        drawPill(canvas, pad + 142f * s, pad, 140f * s, 22f * s, 11f * s, withAlpha(info, 34), info, 1.2f * s, summary.rankMilestoneLabel, pillP)

        val seasonP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.primaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = (if (isStory) 22f else 19f) * s
        }
        canvas.drawText(fitText(summary.seasonTitle, seasonP, wPx - pad * 2f), pad, pad + 48f * s, seasonP)
        val scopeP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.secondaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 11f * s
        }
        canvas.drawText("${summary.scopeLabel} · ${summary.totalBattles} Battles Audited", pad, pad + 66f * s, scopeP)

        // Hero ELO / Record & Sparkline Card
        val heroTop = pad + 80f * s
        val heroH = (if (isStory) 172f else 124f) * s
        val heroRect = RectF(pad, heroTop, wPx - pad, heroTop + heroH)
        canvas.drawRoundRect(heroRect, 14f * s, 14f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = theme.innerCardColor })
        canvas.drawRoundRect(heroRect, 14f * s, 14f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 1.4f * s; color = withAlpha(info, 120)
        })

        val eloBig = if (summary.peakElo != null) "PEAK ${summary.peakElo} ELO" else "${summary.winPct}% WIN RATE"
        val eloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = pos
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textSize = (if (isStory) 24f else 20f) * s
        }
        canvas.drawText(eloBig, pad + 14f * s, heroTop + 34f * s, eloPaint)

        val deltaTxt = summary.netEloDelta?.let { "Net ${if (it >= 0) "+" else ""}$it ELO · " } ?: ""
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.primaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 12f * s
        }
        canvas.drawText("$deltaTxt${summary.wins}W–${summary.losses}L (${summary.winPct}%)", pad + 14f * s, heroTop + 54f * s, subPaint)

        // Mini Sparkline
        val pts = summary.sparklineValues
        if (pts.size >= 2) {
            val sx = pad + 14f * s
            val sw = wPx - pad * 2f - 28f * s
            val sy = heroTop + 68f * s
            val sh = heroH - 80f * s
            val minV = pts.minOrNull() ?: 0.0
            val maxV = pts.maxOrNull() ?: 100.0
            val span = max(1.0, maxV - minV)
            val path = Path()
            pts.forEachIndexed { i, v ->
                val px = sx + (i.toFloat() / max(1, pts.size - 1)) * sw
                val py = sy + sh - ((v - minV) / span).toFloat() * sh
                if (i == 0) path.moveTo(px, py) else path.lineTo(px, py)
            }
            val spPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2.6f * s
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
                color = info
            }
            canvas.drawPath(path, spPaint)
        }

        // Top Climber Team Showcase
        val teamTop = heroTop + heroH + 14f * s
        val teamH = (if (isStory) 168f else 124f) * s
        val teamRect = RectF(pad, teamTop, wPx - pad, teamTop + teamH)
        canvas.drawRoundRect(teamRect, 14f * s, 14f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = theme.innerCardColor })
        canvas.drawRoundRect(teamRect, 14f * s, 14f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 1.4f * s; color = withAlpha(pos, 120)
        })
        val secHdrP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = pos
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 10.5f * s
        }
        canvas.drawText("🔥 TOP CLIMBER SQUAD", pad + 14f * s, teamTop + 20f * s, secHdrP)

        val tc = summary.topClimberTeam
        if (tc != null) {
            val tcNameP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.primaryTextColor
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 14f * s
            }
            canvas.drawText(
                fitText("${tc.teamName} (${tc.wins}W–${tc.losses}L · ${tc.winPct}%)", tcNameP, wPx - pad * 2f - 28f * s),
                pad + 14f * s, teamTop + 40f * s, tcNameP
            )
            val spSize = (if (isStory) 68f else 52f) * s
            val spY = teamTop + (if (isStory) 104f else 84f) * s
            tc.speciesNames.take(3).forEachIndexed { idx, sp ->
                val spCx = pad + 82f * s + idx * 165f * s
                drawSpriteOrFallback(
                    canvas, spCx, spY, spSize, sp, CreatorCardsAnalyticsEngine.isShadowSpeciesName(sp),
                    climberBmps.getOrNull(idx), theme, s, showShadowBadge = false
                )
                val spLblP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = if (CreatorCardsAnalyticsEngine.isShadowSpeciesName(sp)) Color.parseColor("#E9D5FF") else theme.secondaryTextColor
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                    textSize = 10f * s
                    textAlign = Paint.Align.CENTER
                }
                canvas.drawText(fitText(CreatorCardsAnalyticsEngine.formatShadowShortName(sp), spLblP, 130f * s), spCx, spY + spSize * 0.62f, spLblP)
            }
        } else {
            val emptyP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.secondaryTextColor
                textSize = 11f * s
            }
            canvas.drawText("Log 3+ games with a Team Preset to highlight your Top Climber.", pad + 14f * s, teamTop + 56f * s, emptyP)
        }

        // 2x2 Grid: MVP Safe-Swap | Luck vs Skill | Nemesis Lead | Unfavorable & Sweet Spot
        val gridTop = teamTop + teamH + 14f * s
        val gridFooterGap = 38f * s
        val boxGap = 12f * s
        val availGridH = hPx - pad - gridFooterGap - gridTop
        val boxW = (wPx - pad * 2f - boxGap) / 2f
        val boxH = max(84f * s, (availGridH - boxGap) / 2f)

        data class WrappedCardBox(val title: String, val headline: String, val sub: String, val col: Int, val raw: String?, val isSh: Boolean, val bmp: Bitmap?)
        val swapVal = summary.mvpSafeSwap?.let { "${it.displayName} (${it.winPct}%)" } ?: "Log Swaps"
        val swapSub = summary.mvpSafeSwap?.let { "${it.swapsCount} Safe Swaps" } ?: "Awaiting Data"
        val luckStr = summary.avgBmfPct?.let { "${it.roundToInt()}% BMF" } ?: "—"
        val skillStr = summary.finalSkillWae?.let { "${if (it >= 0) "+" else ""}${String.format(Locale.US, "%.1f", it)} WAE" } ?: "Grade ${summary.avgExecGrade}"
        val nemVal = summary.nemesisLead?.let { "vs ${it.displayName}" } ?: "No Nemesis"
        val nemSub = summary.nemesisLead?.let { "${it.wins}W–${it.losses}L (${it.winPct}%)" } ?: "Balanced Leads"
        val comebkStr = summary.unfavorableComebackPct?.let { "${it.roundToInt()}% Comeback" } ?: summary.sweetSpotLabel

        val boxes = listOf(
            WrappedCardBox("🛡️ MVP SAFE-SWAP", swapVal, swapSub, info, summary.mvpSafeSwap?.speciesRaw, summary.mvpSafeSwap?.isShadow == true, swapBmp),
            WrappedCardBox("⚖️ LUCK VS SKILL", "$luckStr · $skillStr", "Exec ${summary.avgExecGrade} · Timing ${summary.timingGrade}", pos, null, false, null),
            WrappedCardBox("😈 NEMESIS LEAD", nemVal, nemSub, neg, summary.nemesisLead?.speciesRaw, summary.nemesisLead?.isShadow == true, nemesisBmp),
            WrappedCardBox("⚡ CLUTCH & SWEET SPOT", comebkStr, "${summary.sweetSpotLabel} (${summary.sweetSpotDetail})", warn, null, false, null)
        )

        boxes.forEachIndexed { idx, b ->
            val colIdx = idx % 2
            val rowIdx = idx / 2
            val bx = pad + colIdx * (boxW + boxGap)
            val by = gridTop + rowIdx * (boxH + boxGap)
            val r = RectF(bx, by, bx + boxW, by + boxH)
            canvas.drawRoundRect(r, 12f * s, 12f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = theme.elevatedColor })
            canvas.drawRoundRect(r, 12f * s, 12f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE; strokeWidth = 1.2f * s; color = withAlpha(b.col, 130)
            })
            val btP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.secondaryTextColor
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = 9.5f * s
            }
            canvas.drawText(b.title, bx + 12f * s, by + 20f * s, btP)

            var tx = bx + 12f * s
            if (b.raw != null) {
                val spSz = (if (isStory) 48f else 40f) * s
                drawSpriteOrFallback(
                    canvas, bx + 14f * s + spSz / 2f, by + boxH * 0.60f,
                    spSz, b.raw, b.isSh, b.bmp, theme, s, showShadowBadge = false
                )
                tx = bx + 20f * s + spSz
            }
            val hvP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = b.col
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = (if (isStory) 13f else 11.5f) * s
            }
            canvas.drawText(fitText(b.headline, hvP, bx + boxW - tx - 10f * s), tx, by + boxH * 0.54f, hvP)
            val svP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = theme.primaryTextColor
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = (if (isStory) 11f else 10f) * s
            }
            canvas.drawText(fitText(b.sub, svP, bx + boxW - tx - 10f * s), tx, by + boxH * 0.78f, svP)
        }

        // Footer
        val footY = hPx - 14f * s
        val footP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.secondaryTextColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 10f * s
        }
        canvas.drawText("${if (isStory) "9:16 Story" else "4:5 Social"}  •  #GBLWrapped", pad, footY, footP)
        val rFootP = Paint(footP).apply {
            color = theme.accentColor
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("SilphScope PvP  •  silphscopepvp.com", wPx - pad, footY, rFootP)

        return bitmap
    }
}
