package com.gbl.overlay

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF

/**
 * Shared Canvas geometry, typography, and pill badge rendering helpers for
 * EloChartPngExporter and CreatorCardsPngExporter.
 */
object CanvasThemeDrawUtils {

    fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    fun fitTextWithEllipsis(text: String, paint: Paint, maxWidth: Float): String {
        if (paint.measureText(text) <= maxWidth) return text
        var s = text
        while (s.length > 3 && paint.measureText("$s…") > maxWidth) {
            s = s.dropLast(1)
        }
        return if (s.length <= 3) text.take(3) else "$s…"
    }

    fun drawRoundedCard(
        canvas: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        radius: Float,
        fillColor: Int,
        strokeColor: Int? = null,
        strokeWidthPx: Float = 1f
    ) {
        val rect = RectF(x, y, x + w, y + h)
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = fillColor
        }
        canvas.drawRoundRect(rect, radius, radius, fillPaint)
        if (strokeColor != null && strokeWidthPx > 0f) {
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeWidthPx
                color = strokeColor
            }
            canvas.drawRoundRect(rect, radius, radius, strokePaint)
        }
    }

    fun drawCenteredPill(
        canvas: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        r: Float,
        fillColor: Int,
        strokeColor: Int?,
        strokeW: Float,
        text: String,
        textPaint: Paint
    ) {
        drawRoundedCard(canvas, x, y, w, h, r, fillColor, strokeColor, strokeW)
        val oldAlign = textPaint.textAlign
        textPaint.textAlign = Paint.Align.CENTER
        val fm = textPaint.fontMetrics
        val cy = y + h / 2f - (fm.ascent + fm.descent) / 2f
        canvas.drawText(fitTextWithEllipsis(text, textPaint, w - r), x + w / 2f, cy, textPaint)
        textPaint.textAlign = oldAlign
    }
}
