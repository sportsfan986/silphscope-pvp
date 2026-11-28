package com.gbl.overlay

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.view.MotionEvent
import android.view.View
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private val DEFAULT_CANVAS_THEME = AppThemePalette(
    id = "duel_scope_midnight",
    label = "Duel Scope Midnight Black",
    description = "",
    isLight = false,
    bgColor = 0xFF050810.toInt(),
    navBarColor = 0xFF03050B.toInt(),
    surfaceColor = 0xFF0B1526.toInt(),
    innerCardColor = 0xFF070D19.toInt(),
    elevatedColor = 0xFF1E293B.toInt(),
    primaryTextColor = 0xFFF8FAFC.toInt(),
    secondaryTextColor = 0xFF94A3B8.toInt(),
    accentColor = 0xFF38BDF8.toInt(),
    secondaryAccentColor = 0xFFFACC15.toInt(),
    buttonAccentColor = 0xFF38BDF8.toInt(),
    secondaryButtonColor = 0xFF1E293B.toInt(),
    overlayBorderColor = 0xFF38BDF8.toInt()
)

/**
 * Native lightweight Canvas chart for Season ELO / Win% Trajectory with
 * 2-axis League Tier color + Format Variant (● Open / ◆ Mega / ▲ Limited) markers,
 * subtle background rotation bands, rank lines, and touch point selection.
 */
class EloTrajectoryCanvasView(context: Context) : View(context) {

    var series: EloTrajectorySeriesKt = EloTrajectorySeriesKt()
        set(value) {
            field = value
            invalidate()
        }

    var chartMode: String = "elo" // "elo" | "winrate"
        set(value) {
            field = value
            invalidate()
        }

    var showEstimatedTicks: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    var showPreR20BackProjection: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    var highlightedFormatKey: String? = null
        set(value) {
            field = value
            invalidate()
        }

    var selectedPointIndex: Int? = null
        set(value) {
            field = value
            invalidate()
        }

    var themePalette: AppThemePalette = DEFAULT_CANVAS_THEME
        set(value) {
            field = value
            invalidate()
        }

    var onPointSelected: ((Int) -> Unit)? = null

    private val density = resources.displayMetrics.density
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val dashPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val markerStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 9.5f * density }
    private val bandTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 9f * density; isFakeBoldText = true; textAlign = Paint.Align.CENTER }
    private val diamondPath = Path()
    private val triPath = Path()

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    private fun formatColor(fmt: LeagueFormatClassificationKt): Int =
        if (themePalette.isLight) fmt.colorLight else fmt.colorDark

    private fun resolveYVal(pt: TrajectoryPointKt): Double? {
        if (chartMode == "winrate") return pt.cumWinPct
        if (pt.verifiedElo != null) return pt.verifiedElo.toDouble()
        if (pt.estimateKind == "BRIDGE" || pt.estimateKind == "LIVE_TAIL") {
            return if (showEstimatedTicks) pt.estimatedElo?.toDouble() else null
        }
        if (pt.estimateKind == "PRE_R20_BACKPROJ") {
            return if (showPreR20BackProjection) pt.estimatedElo?.toDouble() else null
        }
        return null
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val pts = series.points
        if (pts.isEmpty()) return super.onTouchEvent(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                parent?.requestDisallowInterceptTouchEvent(true)
                val padL = 44f * density
                val padR = 14f * density
                val plotW = max(1f, width - padL - padR)
                val maxIdx = max(1, pts.size - 1)
                var bestIdx = -1
                var bestDist = Float.MAX_VALUE
                for (i in pts.indices) {
                    if (resolveYVal(pts[i]) == null) continue
                    val px = if (pts.size <= 1) padL + plotW / 2f else padL + (i.toFloat() / maxIdx) * plotW
                    val d = abs(event.x - px)
                    if (d < bestDist) {
                        bestDist = d
                        bestIdx = i
                    }
                }
                if (bestIdx >= 0 && bestIdx != selectedPointIndex) {
                    selectedPointIndex = bestIdx
                    onPointSelected?.invoke(bestIdx)
                }
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        renderChartToCanvas(
            canvas = canvas,
            widthPx = width.toFloat(),
            heightPx = height.toFloat(),
            drawDensity = density,
            showSelectionCrosshair = true
        )
    }

    fun renderChartToCanvas(
        canvas: Canvas,
        widthPx: Float,
        heightPx: Float,
        drawDensity: Float,
        showSelectionCrosshair: Boolean = true
    ) {
        val w = widthPx
        val h = heightPx
        if (w <= 0f || h <= 0f) return

        val pts = series.points
        if (pts.isEmpty()) return

        val isLight = themePalette.isLight
        val padL = 44f * drawDensity
        val padR = 14f * drawDensity
        val padT = 22f * drawDensity
        val padB = 22f * drawDensity
        val plotW = max(1f, w - padL - padR)
        val plotH = max(1f, h - padT - padB)
        val maxIdx = max(1, pts.size - 1)
        textPaint.textSize = 9.5f * drawDensity
        bandTextPaint.textSize = 9f * drawDensity

        fun toX(idx: Int): Float = if (pts.size <= 1) padL + plotW / 2f else padL + (idx.toFloat() / maxIdx) * plotW

        val plottedNodes: List<Pair<TrajectoryPointKt, Double>> = pts.mapNotNull { pt ->
            val yv = resolveYVal(pt)
            if (yv != null) pt to yv else null
        }
        val yValues = plottedNodes.map { it.second }
        val rawMin = if (chartMode == "winrate") {
            max(0.0, min(40.0, yValues.minOrNull() ?: 0.0) - 5.0)
        } else {
            (yValues.minOrNull() ?: 1500.0) - 45.0
        }
        val rawMax = if (chartMode == "winrate") {
            min(100.0, max(60.0, yValues.maxOrNull() ?: 100.0) + 5.0)
        } else {
            (yValues.maxOrNull() ?: 2000.0) + 45.0
        }
        val yMin = if (chartMode == "winrate") floor(rawMin / 5.0) * 5.0 else floor(rawMin / 50.0) * 50.0
        val yMax = if (chartMode == "winrate") {
            ceil(rawMax / 5.0) * 5.0
        } else {
            max(yMin + 100.0, ceil(rawMax / 50.0) * 50.0)
        }

        fun toY(valD: Double): Float {
            val ratio = ((valD - yMin) / max(1.0, yMax - yMin)).coerceIn(0.0, 1.0)
            return (padT + plotH - ratio * plotH).toFloat()
        }

        // 1. Background League Rotation Bands (only when >1 distinct format)
        if (series.distinctFormatCount > 1) {
            for (band in series.rotationBands) {
                val x1 = toX(band.startPointIndex) - if (band.startPointIndex > 0) 4f * drawDensity else 0f
                val x2 = toX(band.endPointIndex) + if (band.endPointIndex < maxIdx) 4f * drawDensity else 0f
                val bw = max(4f, x2 - x1)
                val col = formatColor(band.format)
                val dimmed = highlightedFormatKey != null && highlightedFormatKey != band.format.formatKey
                fillPaint.color = withAlpha(col, if (dimmed) 7 else if (isLight) 22 else 24)
                canvas.drawRect(x1.coerceAtLeast(padL), padT, min(w - padR, x1 + bw), padT + plotH, fillPaint)
                if (bw >= 36f * drawDensity) {
                    bandTextPaint.color = withAlpha(col, if (dimmed) 90 else 240)
                    canvas.drawText("${band.format.symbol} ${band.format.shortLabel}", (x1 + min(w - padR, x1 + bw)) / 2f, padT - 6f * drawDensity, bandTextPaint)
                }
            }
        }

        // 2. Gridlines & Y Labels
        val gridColor = withAlpha(themePalette.secondaryTextColor, if (isLight) 45 else 40)
        linePaint.color = gridColor
        linePaint.strokeWidth = 1f * drawDensity
        textPaint.color = themePalette.secondaryTextColor
        textPaint.textAlign = Paint.Align.RIGHT
        for (step in 0..4) {
            val frac = step / 4.0
            val v = (yMin + frac * (yMax - yMin)).roundToInt()
            val y = toY(v.toDouble())
            canvas.drawLine(padL, y, w - padR, y, linePaint)
            val lbl = if (chartMode == "winrate") "$v%" else "$v"
            canvas.drawText(lbl, padL - 5f * drawDensity, y + 3.5f * drawDensity, textPaint)
        }

        // Rank thresholds or 50% line
        val warnColor = if (isLight) 0xFFB45309.toInt() else 0xFFFBBF24.toInt()
        dashPaint.color = withAlpha(warnColor, 150)
        dashPaint.strokeWidth = 1.2f * drawDensity
        dashPaint.pathEffect = DashPathEffect(floatArrayOf(5f * drawDensity, 4f * drawDensity), 0f)
        if (chartMode == "elo") {
            val thresholds = listOf(2000 to "Ace", 2500 to "Vet", 2750 to "Exp", 3000 to "Leg")
            for ((elo, tag) in thresholds) {
                if (elo.toDouble() in yMin..yMax) {
                    val y = toY(elo.toDouble())
                    canvas.drawLine(padL, y, w - padR, y, dashPaint)
                    textPaint.color = warnColor
                    textPaint.textAlign = Paint.Align.RIGHT
                    canvas.drawText("$tag $elo", w - padR - 2f * drawDensity, y - 3f * drawDensity, textPaint)
                }
            }
        } else if (50.0 in yMin..yMax) {
            val y = toY(50.0)
            canvas.drawLine(padL, y, w - padR, y, dashPaint)
        }

        // 3. Team & League vertical markers
        for (cm in series.changeMarkers) {
            val x = toX(cm.pointIndex)
            val col = if (cm.kind == "TEAM") themePalette.secondaryTextColor else formatColor(cm.format)
            dashPaint.color = withAlpha(col, 115)
            dashPaint.strokeWidth = 1f * drawDensity
            dashPaint.pathEffect = DashPathEffect(floatArrayOf(3f * drawDensity, 3f * drawDensity), 0f)
            canvas.drawLine(x, padT, x, padT + plotH, dashPaint)
        }

        // 4. Rolling 10 Win% dashed overlay in Win% mode
        if (chartMode == "winrate") {
            val rollingPts = pts.filter { !it.isStartBaseline && it.rolling10WinPct != null }
            if (rollingPts.size >= 2) {
                dashPaint.color = withAlpha(themePalette.secondaryAccentColor, 210)
                dashPaint.strokeWidth = 1.6f * drawDensity
                dashPaint.pathEffect = DashPathEffect(floatArrayOf(5f * drawDensity, 3f * drawDensity), 0f)
                val p = Path()
                rollingPts.forEachIndexed { i, pt ->
                    val x = toX(pt.pointIndex)
                    val y = toY(pt.rolling10WinPct ?: 50.0)
                    if (i == 0) p.moveTo(x, y) else p.lineTo(x, y)
                }
                canvas.drawPath(p, dashPaint)
            }
        }

        // 5. Color-coded ELO/Win% Line Segments
        for (i in 1 until plottedNodes.size) {
            val (prevPt, prevY) = plottedNodes[i - 1]
            val (curPt, curY) = plottedNodes[i]
            val isEstSeg = chartMode == "elo" && (curPt.estimateKind != "NONE" || prevPt.estimateKind != "NONE")
            val segCol = formatColor(curPt.format)
            val dimmed = highlightedFormatKey != null &&
                highlightedFormatKey != curPt.format.formatKey &&
                highlightedFormatKey != prevPt.format.formatKey
            val alpha = if (dimmed) 55 else if (isEstSeg) 185 else 245

            if (isEstSeg) {
                dashPaint.color = withAlpha(segCol, alpha)
                dashPaint.strokeWidth = 1.8f * drawDensity
                dashPaint.pathEffect = DashPathEffect(floatArrayOf(5f * drawDensity, 4f * drawDensity), 0f)
                canvas.drawLine(toX(prevPt.pointIndex), toY(prevY), toX(curPt.pointIndex), toY(curY), dashPaint)
            } else {
                linePaint.color = withAlpha(segCol, alpha)
                linePaint.strokeWidth = 2.5f * drawDensity
                canvas.drawLine(toX(prevPt.pointIndex), toY(prevY), toX(curPt.pointIndex), toY(curY), linePaint)
            }
        }

        // 6. Selection crosshair
        val selIdx = if (showSelectionCrosshair) selectedPointIndex else null
        if (selIdx != null && selIdx in pts.indices && resolveYVal(pts[selIdx]) != null) {
            linePaint.color = withAlpha(themePalette.primaryTextColor, 95)
            linePaint.strokeWidth = 1.2f * drawDensity
            val sx = toX(selIdx)
            canvas.drawLine(sx, padT, sx, padT + plotH, linePaint)
        }

        // 7. 2-Axis Markers
        for ((pt, yVal) in plottedNodes) {
            val cx = toX(pt.pointIndex)
            val cy = toY(yVal)
            val isEst = chartMode == "elo" && pt.estimateKind != "NONE"
            val isSelected = showSelectionCrosshair && pt.pointIndex == selIdx
            val col = formatColor(pt.format)
            val dimmed = highlightedFormatKey != null && highlightedFormatKey != pt.format.formatKey
            val alpha = if (dimmed) 60 else 255
            val r = (if (isSelected) 5.5f else if (isEst) 2.8f else 4.2f) * drawDensity

            fillPaint.color = withAlpha(if (isEst) themePalette.innerCardColor else col, alpha)
            markerStrokePaint.color = withAlpha(if (isSelected) themePalette.primaryTextColor else if (isEst) col else themePalette.innerCardColor, alpha)
            markerStrokePaint.strokeWidth = (if (isSelected) 2.0f else 1.3f) * drawDensity

            when (pt.format.shape) {
                "diamond" -> {
                    val d = r * 1.22f
                    markerStrokePaint.color = withAlpha(col, if (dimmed) 40 else 120)
                    canvas.drawCircle(cx, cy, d + 2.2f * drawDensity, markerStrokePaint)
                    diamondPath.reset()
                    diamondPath.moveTo(cx, cy - d)
                    diamondPath.lineTo(cx + d, cy)
                    diamondPath.lineTo(cx, cy + d)
                    diamondPath.lineTo(cx - d, cy)
                    diamondPath.close()
                    canvas.drawPath(diamondPath, fillPaint)
                    markerStrokePaint.color = withAlpha(if (isSelected) themePalette.primaryTextColor else themePalette.innerCardColor, alpha)
                    canvas.drawPath(diamondPath, markerStrokePaint)
                }
                "triangle" -> {
                    val hTri = r * 1.25f
                    val wTri = r * 1.15f
                    triPath.reset()
                    triPath.moveTo(cx, cy - hTri)
                    triPath.lineTo(cx + wTri, cy + hTri * 0.85f)
                    triPath.lineTo(cx - wTri, cy + hTri * 0.85f)
                    triPath.close()
                    canvas.drawPath(triPath, fillPaint)
                    canvas.drawPath(triPath, markerStrokePaint)
                }
                else -> {
                    canvas.drawCircle(cx, cy, r, fillPaint)
                    canvas.drawCircle(cx, cy, r, markerStrokePaint)
                }
            }
        }

        // X-axis date bounds
        val df = SimpleDateFormat("MMM d", Locale.US)
        textPaint.color = themePalette.secondaryTextColor
        textPaint.textAlign = Paint.Align.LEFT
        canvas.drawText(df.format(Date(pts.first().timestampMs)), padL, h - 5f * drawDensity, textPaint)
        textPaint.textAlign = Paint.Align.RIGHT
        canvas.drawText(df.format(Date(pts.last().timestampMs)), w - padR, h - 5f * drawDensity, textPaint)
    }
}

/**
 * Native lightweight Canvas chart for Cumulative BMF Luck vs. Execution Skill (WAE).
 */
class LuckVsSkillCanvasView(context: Context) : View(context) {

    var series: LuckVsSkillSeriesKt = LuckVsSkillSeriesKt()
        set(value) {
            field = value
            invalidate()
        }

    var selectedIndex: Int? = null
        set(value) {
            field = value
            invalidate()
        }

    var themePalette: AppThemePalette = DEFAULT_CANVAS_THEME
        set(value) {
            field = value
            invalidate()
        }

    var onPointSelected: ((Int) -> Unit)? = null

    private val density = resources.displayMetrics.density
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val dashPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 9.5f * density }

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val pts = series.points
        if (pts.isEmpty()) return super.onTouchEvent(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                parent?.requestDisallowInterceptTouchEvent(true)
                val padL = 44f * density
                val padR = 14f * density
                val plotW = max(1f, width - padL - padR)
                val maxIdx = max(1, pts.size - 1)
                val frac = ((event.x - padL) / plotW).coerceIn(0f, 1f)
                val idx = (frac * maxIdx).roundToInt().coerceIn(0, pts.size - 1)
                if (idx != selectedIndex) {
                    selectedIndex = idx
                    onPointSelected?.invoke(idx)
                }
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        renderChartToCanvas(
            canvas = canvas,
            widthPx = width.toFloat(),
            heightPx = height.toFloat(),
            drawDensity = density,
            showSelectionCrosshair = true
        )
    }

    fun renderChartToCanvas(
        canvas: Canvas,
        widthPx: Float,
        heightPx: Float,
        drawDensity: Float,
        showSelectionCrosshair: Boolean = true
    ) {
        val w = widthPx
        val h = heightPx
        if (w <= 0f || h <= 0f) return
        val pts = series.points
        if (pts.isEmpty()) return

        val isLight = themePalette.isLight
        val padL = 44f * drawDensity
        val padR = 14f * drawDensity
        val padT = 16f * drawDensity
        val padB = 20f * drawDensity
        val plotW = max(1f, w - padL - padR)
        val plotH = max(1f, h - padT - padB)
        val maxIdx = max(1, pts.size - 1)
        textPaint.textSize = 9.5f * drawDensity

        val allVals = pts.flatMap { listOf(it.cumActualNet, it.cumLuckNet, it.cumSkillWae) }
        val yMin = min(-1.0, allVals.minOrNull() ?: -1.0) - 0.5
        val yMax = max(1.0, allVals.maxOrNull() ?: 1.0) + 0.5

        fun toX(idx: Int): Float = if (pts.size <= 1) padL + plotW / 2f else padL + (idx.toFloat() / maxIdx) * plotW
        fun toY(v: Double): Float {
            val ratio = ((v - yMin) / max(0.5, yMax - yMin)).coerceIn(0.0, 1.0)
            return (padT + plotH - ratio * plotH).toFloat()
        }

        // Zero baseline
        val yZero = toY(0.0)
        dashPaint.color = withAlpha(themePalette.secondaryTextColor, 115)
        dashPaint.strokeWidth = 1.1f * drawDensity
        dashPaint.pathEffect = DashPathEffect(floatArrayOf(4f * drawDensity, 4f * drawDensity), 0f)
        canvas.drawLine(padL, yZero, w - padR, yZero, dashPaint)

        textPaint.color = themePalette.secondaryTextColor
        textPaint.textAlign = Paint.Align.RIGHT
        canvas.drawText("0.0", padL - 5f * drawDensity, yZero + 3f * drawDensity, textPaint)
        canvas.drawText("+${String.format(java.util.Locale.US, "%.1f", yMax)}", padL - 5f * drawDensity, padT + 7f * drawDensity, textPaint)
        canvas.drawText(String.format(java.util.Locale.US, "%.1f", yMin), padL - 5f * drawDensity, h - padB, textPaint)

        val luckCol = if (isLight) 0xFFB45309.toInt() else 0xFFFBBF24.toInt()
        val skillCol = if (isLight) 0xFF047857.toInt() else 0xFF34D399.toInt()
        val actualCol = themePalette.primaryTextColor

        if (pts.size >= 2) {
            val luckPath = Path()
            val skillPath = Path()
            val actPath = Path()
            pts.forEachIndexed { idx, p ->
                val x = toX(idx)
                val yl = toY(p.cumLuckNet)
                val ys = toY(p.cumSkillWae)
                val ya = toY(p.cumActualNet)
                if (idx == 0) {
                    luckPath.moveTo(x, yl); skillPath.moveTo(x, ys); actPath.moveTo(x, ya)
                } else {
                    luckPath.lineTo(x, yl); skillPath.lineTo(x, ys); actPath.lineTo(x, ya)
                }
            }
            dashPaint.color = luckCol
            dashPaint.strokeWidth = 1.9f * drawDensity
            dashPaint.pathEffect = DashPathEffect(floatArrayOf(5f * drawDensity, 4f * drawDensity), 0f)
            canvas.drawPath(luckPath, dashPaint)

            linePaint.color = withAlpha(actualCol, 225)
            linePaint.strokeWidth = 2.0f * drawDensity
            canvas.drawPath(actPath, linePaint)

            linePaint.color = skillCol
            linePaint.strokeWidth = 2.4f * drawDensity
            canvas.drawPath(skillPath, linePaint)
        }

        val sel = if (showSelectionCrosshair) selectedIndex else null
        if (sel != null && sel in pts.indices) {
            linePaint.color = withAlpha(actualCol, 90)
            linePaint.strokeWidth = 1.1f * drawDensity
            val sx = toX(sel)
            canvas.drawLine(sx, padT, sx, padT + plotH, linePaint)
        }

        dotPaint.color = skillCol
        val drawAllDots = pts.size <= 45
        pts.forEachIndexed { idx, p ->
            val isSelectedPt = idx == sel
            val isLastPt = idx == pts.lastIndex
            if (drawAllDots || isSelectedPt || isLastPt) {
                val r = (if (isSelectedPt) 4.2f else if (!drawAllDots) 3.2f else 2.2f) * drawDensity
                canvas.drawCircle(toX(idx), toY(p.cumSkillWae), r, dotPaint)
            }
        }
    }
}

/**
 * Native lightweight Canvas chart for 3-Zone Lead-State Performance
 * comparing Expected BMF v2% vs Actual Win% across Favorable (>=55%), Neutral (45-55%), and Unfavorable (<45%) leads.
 */
class LeadStatePerformanceCanvasView(context: Context) : View(context) {

    var summary: LeadStatePerformanceSummaryKt = LeadStatePerformanceSummaryKt()
        set(value) {
            field = value
            invalidate()
        }

    var themePalette: AppThemePalette = DEFAULT_CANVAS_THEME
        set(value) {
            field = value
            invalidate()
        }

    private val density = resources.displayMetrics.density
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val dashPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 9.5f * density }
    private val rectF = android.graphics.RectF()

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        renderChartToCanvas(
            canvas = canvas,
            widthPx = width.toFloat(),
            heightPx = height.toFloat(),
            drawDensity = density
        )
    }

    fun renderChartToCanvas(
        canvas: Canvas,
        widthPx: Float,
        heightPx: Float,
        drawDensity: Float
    ) {
        val w = widthPx
        val h = heightPx
        if (w <= 0f || h <= 0f) return
        val zones = summary.zones
        if (zones.isEmpty()) return

        val isLight = themePalette.isLight
        val posCol = if (isLight) 0xFF047857.toInt() else 0xFF34D399.toInt()
        val negCol = if (isLight) 0xFFBE123C.toInt() else 0xFFFB7185.toInt()
        val warnCol = if (isLight) 0xFFB45309.toInt() else 0xFFFBBF24.toInt()
        val infoCol = if (isLight) 0xFF0369A1.toInt() else 0xFF38BDF8.toInt()

        val padL = 42f * drawDensity
        val padR = 16f * drawDensity
        val padT = 20f * drawDensity
        val padB = 34f * drawDensity
        val plotW = max(1f, w - padL - padR)
        val plotH = max(1f, h - padT - padB)
        val baseY = padT + plotH

        // Gridlines 0%, 25%, 50%, 75%, 100%
        linePaint.color = withAlpha(themePalette.secondaryTextColor, if (isLight) 45 else 40)
        linePaint.strokeWidth = 1f * drawDensity
        textPaint.textSize = 9.5f * drawDensity
        textPaint.color = themePalette.secondaryTextColor
        textPaint.isFakeBoldText = false
        textPaint.textAlign = Paint.Align.RIGHT
        for (pct in intArrayOf(0, 25, 50, 75, 100)) {
            val gy = (baseY - (pct / 100.0) * plotH).toFloat()
            canvas.drawLine(padL, gy, w - padR, gy, linePaint)
            canvas.drawText("$pct%", padL - 5f * drawDensity, gy + 3.5f * drawDensity, textPaint)
        }

        // 50% highlight line
        val y50 = (baseY - 0.5 * plotH).toFloat()
        dashPaint.color = withAlpha(warnCol, 120)
        dashPaint.strokeWidth = 1.1f * drawDensity
        dashPaint.pathEffect = DashPathEffect(floatArrayOf(4f * drawDensity, 4f * drawDensity), 0f)
        canvas.drawLine(padL, y50, w - padR, y50, dashPaint)

        // Legend top right
        textPaint.textAlign = Paint.Align.RIGHT
        textPaint.isFakeBoldText = true
        textPaint.color = infoCol
        canvas.drawText("▢ Exp BMF v2%", w - padR - 86f * drawDensity, 12f * drawDensity, textPaint)
        textPaint.color = posCol
        canvas.drawText("■ Actual WR%", w - padR, 12f * drawDensity, textPaint)

        val groupW = plotW / max(1, zones.size)
        val barW = min(38f * drawDensity, groupW * 0.28f)
        val gapBars = 8f * drawDensity
        val rCorner = 4f * drawDensity

        zones.forEachIndexed { idx, z ->
            val cx = padL + groupW * (idx + 0.5f)
            val expVal = (z.expectedBmfPct ?: 0.0).coerceIn(0.0, 100.0)
            val actVal = (z.actualWinPct ?: 0.0).coerceIn(0.0, 100.0)
            val expH = max(2f * drawDensity, ((expVal / 100.0) * plotH).toFloat())
            val actH = max(2f * drawDensity, ((actVal / 100.0) * plotH).toFloat())
            val expY = baseY - expH
            val actY = baseY - actH
            val alpha = when {
                z.battlesCount == 0 -> 80
                z.lowSample -> 165
                else -> 245
            }
            val actCol = when {
                z.actualWinPct == null || z.expectedBmfPct == null -> themePalette.secondaryTextColor
                actVal >= expVal -> posCol
                else -> negCol
            }

            // Expected BMF bar
            rectF.set(cx - gapBars / 2f - barW, expY, cx - gapBars / 2f, baseY)
            fillPaint.color = withAlpha(infoCol, (alpha * 0.30f).roundToInt())
            canvas.drawRoundRect(rectF, rCorner, rCorner, fillPaint)
            strokePaint.color = withAlpha(infoCol, alpha)
            strokePaint.strokeWidth = 1.3f * drawDensity
            canvas.drawRoundRect(rectF, rCorner, rCorner, strokePaint)

            textPaint.textAlign = Paint.Align.CENTER
            textPaint.textSize = 9.5f * drawDensity
            textPaint.color = withAlpha(infoCol, alpha)
            val expLbl = z.expectedBmfPct?.let { "${it.roundToInt()}%" } ?: "—"
            canvas.drawText(expLbl, rectF.centerX(), max(12f * drawDensity, expY - 5f * drawDensity), textPaint)

            // Actual Win% bar
            rectF.set(cx + gapBars / 2f, actY, cx + gapBars / 2f + barW, baseY)
            fillPaint.color = withAlpha(actCol, (alpha * 0.88f).roundToInt())
            canvas.drawRoundRect(rectF, rCorner, rCorner, fillPaint)

            textPaint.color = withAlpha(actCol, alpha)
            val actLbl = z.actualWinPct?.let { "${it.roundToInt()}%" } ?: "—"
            canvas.drawText(actLbl, rectF.centerX(), max(12f * drawDensity, actY - 5f * drawDensity), textPaint)

            // X-axis Zone & WAE sublabels
            textPaint.color = themePalette.primaryTextColor
            textPaint.textSize = 9.5f * drawDensity
            val shortLbl = z.label.replace(" Lead", "")
            canvas.drawText("${z.icon} $shortLbl (${z.sharePct}%, n=${z.battlesCount})", cx, baseY + 13f * drawDensity, textPaint)

            val waeCol = if (z.avgWaePct != null && z.avgWaePct < 0.0) negCol else posCol
            textPaint.color = if (z.avgWaePct != null) waeCol else themePalette.secondaryTextColor
            textPaint.textSize = 8.8f * drawDensity
            val waeS = z.avgWaePct?.let { "${if (it >= 0) "+" else ""}$it%" } ?: "—"
            val alignS = z.avgAlignFlipPct?.let { " · Align ${if (it >= 0) "+" else ""}$it%" } ?: ""
            canvas.drawText("WAE $waeS$alignS", cx, baseY + 25f * drawDensity, textPaint)
        }
    }
}
