package com.gbl.overlay

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.view.Gravity
import android.view.MotionEvent
import android.view.Surface
import android.view.WindowManager
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonParser
import com.google.gson.reflect.TypeToken
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.coroutines.resume
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

import com.gbl.overlay.OverlayService.*
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.PokemonMeta

// =============================================================================
// PixelScannerEngine.kt - 10Hz Real-Time Pixel & Computer Vision Scanners
// (Pokeballs, Shields, Charge Circles, Prescan Calibration, Floating HP Bars)
// =============================================================================

private val BADGE_RING_RADIAL_MULTS: FloatArray = floatArrayOf(0.58f, 0.78f)
private val PLATE_X_FRACS_OPP: FloatArray = floatArrayOf(0.840f, 0.870f, 0.900f, 0.930f, 0.955f)
private val PLATE_X_FRACS_USER: FloatArray = floatArrayOf(0.045f, 0.075f, 0.105f, 0.135f, 0.165f)

internal fun classifyHpFillBand1To3(pixel: Int, borderLuma: Int = 255): Int {
    val r = (pixel shr 16) and 0xFF
    val g = (pixel shr 8) and 0xFF
    val b = pixel and 0xFF
    // 1. Bright unobstructed HP fill across all 3 zones:
    if (g >= 175 && r <= 120 && b in 105..242 && (g - r) >= 70 && g >= b - 20) return 1
    if (r >= 205 && g in 160..255 && b <= 148 && r >= g - 15 && (r - g) <= 75 && (r - b) >= 82 && (g - b) >= 62) return 2
    if (r >= 185 && g in 40..138 && b in 40..142 && (r - g) >= 68 && (r - b) >= 58 && kotlin.math.abs(g - b) <= 40) return 3
    // 2. Overlay-dimmed HP fill (only when capsule border is dimmed: borderLuma in 125..184):
    if (borderLuma in 125..184) {
        if (g in 52..210 && r <= 95 && b in 42..205 && (g - r) >= 18 && (b - r) >= 10 && kotlin.math.abs(g - b) <= 72) return 1
        if (r in 75..215 && g in 62..200 && b <= 88 && r >= g - 14 && (r - g) <= 55 && (r - b) >= 28 && (g - b) >= 22) return 2
        if (r in 78..210 && g in 20..125 && b in 20..130 && (r - g) >= 28 && (r - b) >= 24 && kotlin.math.abs(g - b) <= 38) return 3
    }
    return 0
}

private fun insertionSortIntSlice(arr: IntArray, size: Int) {
    var i = 1
    while (i < size) {
        val v = arr[i]
        var j = i - 1
        while (j >= 0 && arr[j] > v) {
            arr[j + 1] = arr[j]
            j--
        }
        arr[j + 1] = v
        i++
    }
}

private fun medianFromClusterField(
    clusterIndices: IntArray,
    clusterSize: Int,
    fieldArr: IntArray,
    scratch: IntArray
): Int {
    for (k in 0 until clusterSize) {
        scratch[k] = fieldArr[clusterIndices[k]]
    }
    insertionSortIntSlice(scratch, clusterSize)
    return scratch[clusterSize / 2]
}

private val COUNTDOWN_COS_16: DoubleArray = DoubleArray(16) { i -> kotlin.math.cos((i * 22.5) * Math.PI / 180.0) }
private val COUNTDOWN_SIN_16: DoubleArray = DoubleArray(16) { i -> kotlin.math.sin((i * 22.5) * Math.PI / 180.0) }

internal fun OverlayService.drawBinarizedWhiteTextCropOnto(
    source: Bitmap,
    crop: Rect,
    dstCanvas: Canvas?,
    dstRect: Rect,
    filterPaint: Paint,
    preScaleW: Int = dstRect.width(),
    preScaleH: Int = dstRect.height()
): Int {
    return try {
        val left = crop.left.coerceIn(0, source.width - 1)
        val top = crop.top.coerceIn(0, source.height - 1)
        val cw = crop.width().coerceIn(1, source.width - left)
        val ch = crop.height().coerceIn(1, source.height - top)
        val usePreScale = preScaleW in 1 until (cw * 0.92f).toInt().coerceAtLeast(1) &&
            preScaleH in 1 until ch
        val bwW = if (usePreScale) preScaleW else cw
        val bwH = if (usePreScale) preScaleH else ch
        val totalPx = bwW * bwH
        val bwBmp = ensureReusableOcrBwBitmap(bwW, bwH)
        if (usePreScale) {
            val bwCanvas = reusableOcrBwCanvas ?: Canvas(bwBmp).also { reusableOcrBwCanvas = it }
            reusableOcrBwSrcRect.set(0, 0, bwW, bwH)
            bwCanvas.drawBitmap(source, crop, reusableOcrBwSrcRect, filterPaint)
        }
        val pixels = ensureOcrScratchPixels(totalPx)
        if (usePreScale) {
            bwBmp.getPixels(pixels, 0, bwW, 0, 0, bwW, bwH)
        } else {
            source.getPixels(pixels, 0, bwW, left, top, bwW, bwH)
        }
        val minRgb = if (usePreScale) 178 else 188
        var whiteGlyphCount = 0
        for (i in 0 until totalPx) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val maxCh = max(r, max(g, b))
            val minCh = min(r, min(g, b))
            val isWhiteGlyph = r >= minRgb && g >= minRgb && b >= minRgb && (maxCh - minCh) <= 44
            if (isWhiteGlyph) {
                whiteGlyphCount++
                pixels[i] = Color.BLACK
            } else {
                pixels[i] = Color.WHITE
            }
        }
        if (dstCanvas != null) {
            bwBmp.setPixels(pixels, 0, bwW, 0, 0, bwW, bwH)
            reusableOcrBwSrcRect.set(0, 0, bwW, bwH)
            dstCanvas.drawBitmap(bwBmp, reusableOcrBwSrcRect, dstRect, filterPaint)
        }
        whiteGlyphCount
    } catch (_: Exception) {
        0
    }
}

internal fun OverlayService.createHighContrastWhiteTextBitmap(source: Bitmap, crop: Rect): Bitmap? {
    return try {
        val cw = crop.width().coerceAtLeast(1)
        val ch = crop.height().coerceAtLeast(1)
        val pixels = IntArray(cw * ch)
        source.getPixels(pixels, 0, cw, crop.left, crop.top, cw, ch)
        for (i in pixels.indices) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val maxCh = max(r, max(g, b))
            val minCh = min(r, min(g, b))
            // Pure white nameplate text has high luminance and low saturation
            val isWhiteGlyph = r >= 188 && g >= 188 && b >= 188 && (maxCh - minCh) <= 42
            pixels[i] = if (isWhiteGlyph) Color.BLACK else Color.WHITE
        }
        Bitmap.createBitmap(pixels, cw, ch, Bitmap.Config.ARGB_8888)
    } catch (_: Exception) {
        null
    }
}

/**
 * Interpolates T_swap midway between the last frame where the old Pokémon was seen
 * and the first frame where the new Pokémon is seen (with fallback to prevFrameTimestampMs).
 */
internal fun OverlayService.getMidpointSwapStartTimeMs(lastOldPokemonFrameMs: Long, firstNewPokemonFrameMs: Long = currentFrameTimestampMs): Long {
    if (lastOldPokemonFrameMs > 0L && firstNewPokemonFrameMs > lastOldPokemonFrameMs && (firstNewPokemonFrameMs - lastOldPokemonFrameMs) <= 8000L) {
        return (lastOldPokemonFrameMs + firstNewPokemonFrameMs) / 2L
    }
    return getInterpolatedSwapStartTimeMs()
}

internal fun OverlayService.getInterpolatedSwapStartTimeMs(): Long {
    return if (prevFrameTimestampMs > 0L && currentFrameTimestampMs > prevFrameTimestampMs) {
        (prevFrameTimestampMs + currentFrameTimestampMs) / 2L
    } else {
        currentFrameTimestampMs
    }
}

/**
 * Detects active (unfainted) Pokéball count (1..3, or -1 if HUD is hidden/occluded) from the Pokéball sub-ROI.
 * Calibrated against real 1080x2342 GBL screenshots:
 * - Each single Pokéball icon is ~35-37px wide (0.033w) with a ~23-24px white gap (0.021w) between balls.
 * - Live Pokéballs have a scarlet-red upper half (R>=150, G<=108, B<=108).
 * - Fainted Pokéballs are dark charcoal-grey circles (R in 50..140, G in 35..118, B in 40..118) on the white card.
 * - Cross-verifies red live balls + grey fainted balls so 1 or 2 live balls are confirmed immediately on the first frame
 *   while partial HUD occlusions (where greyBalls == 0) return -1 instead of false-fainting.
 */
internal fun OverlayService.detectActivePokeballCount(screen: Bitmap, searchRect: Rect): Int {
    return try {
        val left = searchRect.left.coerceIn(0, screen.width - 1)
        val right = searchRect.right.coerceIn(0, screen.width)
        val top = searchRect.top.coerceIn(0, screen.height - 1)
        val bottom = searchRect.bottom.coerceIn(0, screen.height)
        val cw = right - left
        val ch = bottom - top
        if (cw <= 4 || ch <= 4) return -1

        val pixels = ensureVisionScratchPixels(cw * ch)
        screen.getPixels(pixels, 0, cw, left, top, cw, ch)

        val rowRedCount = ensureVisionScratchRows(ch)
        for (ry in 0 until ch) {
            val rowOffset = ry * cw
            var count = 0
            for (rx in 0 until cw) {
                val pixel = pixels[rowOffset + rx]
                val r = (pixel shr 16) and 0xFF
                val g = (pixel shr 8) and 0xFF
                val b = pixel and 0xFF
                if (r >= 145 && g <= 112 && b <= 112 && (r - max(g, b)) >= 45 && (r - b) >= 50) {
                    count++
                }
            }
            rowRedCount[ry] = count
        }

        // Lock onto the horizontal row-band containing the circular Pokéball icons
        val bandRadiusY = (screen.height * 0.0045f).toInt().coerceIn(5, 11)
        var bestRy = -1
        var maxBandRed = 0
        for (ry in 0 until ch) {
            val y0 = (ry - bandRadiusY).coerceAtLeast(0)
            val y1 = (ry + bandRadiusY).coerceAtMost(ch - 1)
            var sum = 0
            for (yy in y0..y1) sum += rowRedCount[yy]
            if (sum > maxBandRed) {
                maxBandRed = sum
                bestRy = ry
            }
        }

        // If HUD is hidden during Charged Move camera zoom or switch animation, return 0 (missing overlay)
        if (bestRy < 0 || maxBandRed < 12) return 0

        val yStart = (bestRy - bandRadiusY).coerceAtLeast(0)
        val yEnd = (bestRy + bandRadiusY).coerceAtMost(ch - 1)
        val colRed = ensureVisionScratchColA(cw)
        val colGrey = ensureVisionScratchColB(cw)
        var whiteCardCols = 0
        for (rx in 0 until cw) {
            var cr = 0
            var cg = 0
            var cwPx = 0
            for (ry in yStart..yEnd) {
                val pixel = pixels[ry * cw + rx]
                val r = (pixel shr 16) and 0xFF
                val g = (pixel shr 8) and 0xFF
                val b = pixel and 0xFF
                val maxCh = max(r, max(g, b))
                val minCh = min(r, min(g, b))
                val luma = (r + g + b) / 3
                if (r >= 145 && g <= 112 && b <= 112 && (r - max(g, b)) >= 45 && (r - b) >= 50) {
                    cr++
                } else if (luma in 42..168 && maxCh <= 176 && minCh >= 28 && (maxCh - minCh) <= 48) {
                    // Fainted Pokéball grey circle (supports both dark stadium shadow and bright sky-blended opponent HUD)
                    cg++
                } else if (r >= 190 && g >= 190 && b >= 190 && (maxCh - minCh) <= 38) {
                    cwPx++
                }
            }
            colRed[rx] = cr
            colGrey[rx] = cg
            if (cwPx >= 2) whiteCardCols++
        }

        // Each Pokéball on 1080p is 35-37px wide (0.033w) with a 23-24px gap (0.021w) between balls.
        val maxEdgeGap = (screen.width * 0.003f).toInt().coerceIn(2, 4)
        val minLobeWidth = (screen.width * 0.012f).toInt().coerceAtLeast(8)
        val maxLobeWidth = (screen.width * 0.160f).toInt().coerceAtLeast(50)
        val twoBallLobeThreshold = (screen.width * 0.065f).toInt().coerceAtLeast(55)
        val threeBallLobeThreshold = (screen.width * 0.115f).toInt().coerceAtLeast(105)

        fun countBallLobes(colArr: IntArray, minColHeight: Int, minArea: Int): Int {
            var count = 0
            var inLobe = false
            var lobeStart = 0
            var lobeEnd = 0
            var lobeArea = 0
            var gapCols = 0
            for (rx in 0 until cw) {
                if (colArr[rx] >= minColHeight) {
                    if (!inLobe) {
                        inLobe = true
                        lobeStart = rx
                        lobeEnd = rx
                        lobeArea = colArr[rx]
                    } else {
                        lobeEnd = rx
                        lobeArea += colArr[rx]
                    }
                    gapCols = 0
                } else if (inLobe) {
                    gapCols++
                    if (gapCols > maxEdgeGap) {
                        val wLobe = lobeEnd - lobeStart + 1
                        if (wLobe in minLobeWidth..maxLobeWidth && lobeArea >= minArea) {
                            count += when {
                                wLobe >= threeBallLobeThreshold -> 3
                                wLobe >= twoBallLobeThreshold -> 2
                                else -> 1
                            }
                        }
                        inLobe = false
                        gapCols = 0
                    }
                }
            }
            if (inLobe) {
                val wLobe = lobeEnd - lobeStart + 1
                if (wLobe in minLobeWidth..maxLobeWidth && lobeArea >= minArea) {
                    count += when {
                        wLobe >= threeBallLobeThreshold -> 3
                        wLobe >= twoBallLobeThreshold -> 2
                        else -> 1
                    }
                }
            }
            return count
        }

        val redBalls = countBallLobes(colRed, minColHeight = 2, minArea = 12).coerceIn(0, 3)
        val greyBalls = countBallLobes(colGrey, minColHeight = 2, minArea = 14).coerceIn(0, 2)

        when {
            redBalls == 3 -> 3
            redBalls in 1..2 && (greyBalls >= 1 || (whiteCardCols >= minLobeWidth && maxBandRed >= 22)) -> redBalls
            else -> 0
        }
    } catch (_: Exception) {
        0
    }
}

/**
 * Detects active shield count (0, 1, 2, or -1 if occluded) from the hexagonal shield sub-ROI.
 * Active shields have a distinctive lavender/pink/magenta hue profile (R>=160, B>=160, G<=210, B-G>=28, R-G>=18).
 */
internal fun OverlayService.detectActiveShieldCount(screen: Bitmap, searchRect: Rect): Int {
    return try {
        val left = searchRect.left.coerceIn(0, screen.width - 1)
        val right = searchRect.right.coerceIn(0, screen.width)
        val top = searchRect.top.coerceIn(0, screen.height - 1)
        val bottom = searchRect.bottom.coerceIn(0, screen.height)
        val cw = right - left
        val ch = bottom - top
        if (cw <= 4 || ch <= 4) return -1

        val pixels = ensureVisionScratchPixels(cw * ch)
        screen.getPixels(pixels, 0, cw, left, top, cw, ch)

        val rowPinkCount = ensureVisionScratchRows(ch)
        for (ry in 0 until ch) {
            val rowOffset = ry * cw
            var count = 0
            for (rx in 0 until cw) {
                val pixel = pixels[rowOffset + rx]
                val r = (pixel shr 16) and 0xFF
                val g = (pixel shr 8) and 0xFF
                val b = pixel and 0xFF
                if (r >= 160 && b >= 160 && g <= 210 && (b - g) >= 28 && (r - g) >= 18 && kotlin.math.abs(r - b) <= 65) {
                    count++
                }
            }
            rowPinkCount[ry] = count
        }

        val bandRadiusY = (screen.height * 0.005f).toInt().coerceIn(5, 12)
        var bestRy = -1
        var maxBandPink = 0
        for (ry in 0 until ch) {
            val y0 = (ry - bandRadiusY).coerceAtLeast(0)
            val y1 = (ry + bandRadiusY).coerceAtMost(ch - 1)
            var sum = 0
            for (yy in y0..y1) sum += rowPinkCount[yy]
            if (sum > maxBandPink) {
                maxBandPink = sum
                bestRy = ry
            }
        }

        if (bestRy < 0 || maxBandPink < 8) return 0

        val yStart = (bestRy - bandRadiusY).coerceAtLeast(0)
        val yEnd = (bestRy + bandRadiusY).coerceAtMost(ch - 1)
        val colPink = ensureVisionScratchColA(cw)
        for (rx in 0 until cw) {
            var c = 0
            for (ry in yStart..yEnd) {
                val pixel = pixels[ry * cw + rx]
                val r = (pixel shr 16) and 0xFF
                val g = (pixel shr 8) and 0xFF
                val b = pixel and 0xFF
                if (r >= 160 && b >= 160 && g <= 210 && (b - g) >= 28 && (r - g) >= 18 && kotlin.math.abs(r - b) <= 65) {
                    c++
                }
            }
            colPink[rx] = c
        }

        val maxEdgeGap = (screen.width * 0.003f).toInt().coerceIn(2, 4)
        val minLobeWidth = (screen.width * 0.012f).toInt().coerceAtLeast(8)
        val twoShieldWidth = (screen.width * 0.052f).toInt().coerceAtLeast(50)
        var shieldCount = 0
        var inLobe = false
        var lobeStart = 0
        var lobeEnd = 0
        var lobeArea = 0
        var gapCols = 0

        for (rx in 0 until cw) {
            if (colPink[rx] >= 2) {
                if (!inLobe) {
                    inLobe = true
                    lobeStart = rx
                    lobeEnd = rx
                    lobeArea = colPink[rx]
                } else {
                    lobeEnd = rx
                    lobeArea += colPink[rx]
                }
                gapCols = 0
            } else if (inLobe) {
                gapCols++
                if (gapCols > maxEdgeGap) {
                    val wLobe = lobeEnd - lobeStart + 1
                    if (wLobe >= minLobeWidth && lobeArea >= 10) {
                        shieldCount += if (wLobe >= twoShieldWidth) 2 else 1
                    }
                    inLobe = false
                    gapCols = 0
                }
            }
        }
        if (inLobe) {
            val wLobe = lobeEnd - lobeStart + 1
            if (wLobe >= minLobeWidth && lobeArea >= 10) {
                shieldCount += if (wLobe >= twoShieldWidth) 2 else 1
            }
        }

        shieldCount.coerceIn(0, 2)
    } catch (_: Exception) {
        2
    }
}

/**
 * v3.42: Left-Edge-Anchored, Overlay-Alpha-Aware 2D Floating HP Bar Capsule Scanner.
 * Calibrated frame-by-frame against 1080x2342 & 960x2142 Pokémon GO GBL combat footage:
 * - Opponent HP Bar left edge anchors at [0.500 * screenW, 0.635 * screenW] and Y ∈ [0.18h, 0.48h]
 *   (covering both standard right-anchored bars and wide/floating species like Magnezone at 0.514w).
 * - Player HP Bar left edge anchors at [0.048 * screenW, 0.115 * screenW] and Y ∈ [0.46h, 0.69h].
 * - Single-Pokémon charged-attack camera zooms move the bar to center (xStart ≈ 0.361w), so left-edge anchor
 *   validation automatically rejects all charged-attack camera cuts with 0% false positives!
 * - Full 100%-HP interior bar width is fixed at W_full = 0.278 * screenW (300px on 1080p, 267px on 960p) for all species.
 * - Supports both unobstructed AND semi-transparent-overlay-occluded HP fill colors:
 *   • Spring-Mint Green (>50% HP): bright RGB(28, 254, 187) & overlay-dimmed RGB(13..35, 95..194, 75..170)
 *   • Golden Yellow (20..50% HP): bright RGB(251, 224, 45) & overlay-dimmed RGB(105..199, 92..185, 25..68)
 *   • Coral Red (<20% HP): bright RGB(237, 101, 98) & overlay-dimmed RGB(165..199, 65..110, 50..95)
 * - v3.43: Validates the full 4-sided outer border rectangle (left vertical border, right vertical border at
 *   0.274w..0.296w, top horizontal border line, and bottom horizontal border line) and computes the 100%-HP
 *   interior width directly from the detected outer border rectangle (outerWidth - padInset) for zero bias error.
 * Returns 1..100 (or -1 if no valid floating HP bar capsule is visible in the anchor corridor).
 */
/**
 * v3.67: Type-Agnostic Bottom Charge Move Energy Button Fill Scanner (Left, Right & Single-Move Center).
 * Calibrated frame-by-frame against 1080x2342 Pokémon GO GBL combat footage:
 * - Left Button Center: (0.3083 * w, 0.8932 * h); Right Button Center: (0.6898 * w, 0.8932 * h);
 *   Single-Move Center Fallback: (0.5000 * w, 0.8932 * h); Outer Radius R = 0.0806 * w (87px on 1080p).
 * - Samples left and right outer flanks (avoiding the central white move-type icon of radius ~0.0389 * w)
 *   to locate the horizontal energy fill meniscus across all 18 Pokémon move typings (Dragon blue, Electric yellow,
 *   Steel silver/teal, Fire red/orange, Grass green, Dark, Ghost, Fairy pink, etc.).
 * - Supports both the primary fill layer (1..100%) against the dark-gray unfilled top background AND the darker-shade
 *   overcharge layer (101..200%) that starts over from the bottom once a charge move button reaches 100% full.
 */
/**
 * v3.81: Adaptive 3-2-1-GO Prescan Circle Calibrator + Multi-Device Charge Move Button Fill Scanner.
 * - During the 3-2-1-GO prescan (when buttons are at 0% empty energy), dynamically locates each Charge Move Circle's
 *   center `(cx, cy)`, interior vertical bounds `(yTop, yBot)`, and unfilled dark-circle flank color baseline
 *   (`prescanEmptyLuma`, `prescanEmptySat`) so different devices/aspect ratios (e.g. 1080x2342 vs 960x2142) never
 *   sample outside the circle interior.
 * - Checks an 8-direction radial perimeter band (`rFrac ∈ [1.03, 1.24]`) for Pokémon GO's bright white 100% ready ring
 *   (`luma >= 210, sat <= 42`), locking `fillPct >= 100` whenever >= 5 perimeter arcs glow white and the top interior cap is lit.
 */
/**
 * v3.87: Rejects pre-battle full-screen white transition flashes so circle calibration
 * and energy scanning never trigger on an unstable white screen.
 */
internal fun OverlayService.isWhiteScreenFlash(screen: Bitmap, w: Int, h: Int): Boolean {
    return try {
        val samplePts = arrayOf(
            Pair(0.55f, 0.25f), Pair(0.80f, 0.25f),
            Pair(0.25f, 0.55f), Pair(0.50f, 0.55f), Pair(0.75f, 0.55f),
            Pair(0.25f, 0.72f), Pair(0.50f, 0.72f), Pair(0.75f, 0.72f),
            Pair(0.15f, 0.88f), Pair(0.50f, 0.88f), Pair(0.85f, 0.88f),
            Pair(0.50f, 0.95f)
        )
        var whitePts = 0
        for ((fx, fy) in samplePts) {
            val px = (w * fx).toInt().coerceIn(0, w - 1)
            val py = (h * fy).toInt().coerceIn(0, h - 1)
            val c = screen.getPixel(px, py)
            val r = Color.red(c)
            val g = Color.green(c)
            val b = Color.blue(c)
            val luma = 0.299 * r + 0.587 * g + 0.114 * b
            val sat = max(r, max(g, b)) - min(r, min(g, b))
            if (luma >= 210.0 && sat <= 28) {
                whitePts++
            }
        }
        whitePts >= 8
    } catch (_: Exception) {
        false
    }
}

internal fun OverlayService.detectChargedMoveButtonFillLevels(screen: Bitmap, w: Int, h: Int) {
    // v4.06 / v4.09: Whenever the top 5-second countdown circle OR "Attack incoming!" prompt is active on screen,
    // Pokémon GO hides the bottom combat charge circles completely.
    // Force -1 immediately so neither "NOT NOW" text nor a Pokémon's legs at (0.3095w, 0.8930h) can false-trigger a circle
    // and wipe out cachedOcrPlayerMoveLines during the 5s shield countdown!
    val nowCheckMs = System.currentTimeMillis()
    val isOpponentPromptSuppressingBottomCircles = (isAttackIncomingPromptActive ||
        (lastAttackIncomingOcrDetectedMs > 0L && (nowCheckMs - lastAttackIncomingOcrDetectedMs) <= 2800L)) &&
        !sampledTopRightNameplateVisible
    if (w < 200 || h < 400 || sampledTopCountdownCircleVisible || isTopCountdownCircleActive || isOpponentPromptSuppressingBottomCircles || isWhiteScreenFlash(screen, w, h)) {
        sampledLeftChargeBtnFillPct = -1
        sampledRightChargeBtnFillPct = -1
        sampledCenterChargeBtnFillPct = -1
        isCountdownDimmedState = false
        return
    }

    // v3.87: Run 6-cycle 3-2-1-GO dark-grey border circle calibration while waiting for battle start or at 0E
    val activeUserIdx = (currentPreset?.pokemon?.indexOfFirst { it.name.equals(activeUserPokemonName, ignoreCase = true) } ?: 0).coerceIn(0, 2)
    if (!prescanCircleCalibrated || isWaitingForOpponent || !hasBattleStarted || playerSlotEnergy[activeUserIdx] == 0) {
        tryPrescanCalibrateChargeCircles(screen, w, h)
    } else {
        isCountdownDimmedState = false
    }

    if (isCountdownDimmedState) {
        // Hold strictly at 0% / 0E while the 3-2-1 dimmed dark-grey countdown state is active on screen
        sampledLeftChargeBtnFillPct = 0
        sampledRightChargeBtnFillPct = 0
        sampledCenterChargeBtnFillPct = 0
        return
    }

    val activeLeague = currentPreset?.league ?: "MASTER LEAGUE"
    val userSlotCfg = currentPreset?.pokemon?.getOrNull(activeUserIdx)
    val userMonName = activeUserPokemonName ?: userSlotCfg?.name ?: "Dialga (Origin)"
    val userMeta = getPokemonMeta(userMonName, activeLeague, userMonName.contains("Shadow", ignoreCase = true))
    val fallbackType = userMeta.types.firstOrNull() ?: "normal"
    val m1Name = userSlotCfg?.chargedMove1?.takeIf { it.isNotBlank() } ?: userMeta.chargedMove1
    val m2Name = userSlotCfg?.chargedMove2?.takeIf { it.isNotBlank() } ?: userMeta.chargedMove2
    val userPlusMove = OverlayService.resolveMegaPlusMoveStatic(userMeta.name, activeLeague)
        ?: OverlayService.resolveMegaPlusMoveStatic(userMonName, activeLeague)
    val m1Type = OverlayService.resolveChargedMoveStatsStatic(m1Name, fallbackType).type.trim().lowercase()
    val m2Type = OverlayService.resolveChargedMoveStatsStatic(m2Name, fallbackType).type.trim().lowercase()
    val allowLeftSilver = m1Type == "normal" || m1Type == "steel" || m1Type == "rock"
    val allowRightSilver = m2Type == "normal" || m2Type == "steel" || m2Type == "rock"

    val cy = (h * calibratedCyFrac).toInt()
    if (userPlusMove != null) {
        // v6.20 Super Mega 3-button layout:
        // Left Move 1 at (0.2150w, 0.8930h), Center-Raised Plus Move at (0.5000w, 0.8375h), Right Move 2 at (0.7820w, 0.8930h)
        val plusType = OverlayService.resolveChargedMoveStatsStatic(userPlusMove, fallbackType).type.trim().lowercase()
        val allowPlusSilver = plusType == "normal" || plusType == "steel" || plusType == "rock"
        val threeBtnCy = (h * 0.8930f).toInt()
        val plusCy = (h * 0.8375f).toInt()
        var leftFill = detectSingleChargeButtonFillPct(
            screen = screen,
            cx = (w * 0.2150f).toInt(),
            cy = threeBtnCy,
            w = w,
            h = h,
            emptyBaseLuma = prescanEmptyLumaLeft,
            emptyBaseSat = prescanEmptySatLeft,
            btnSlotKey = activeUserIdx * 2,
            allowSilverLiquid = allowLeftSilver
        )
        var rightFill = detectSingleChargeButtonFillPct(
            screen = screen,
            cx = (w * 0.7820f).toInt(),
            cy = threeBtnCy,
            w = w,
            h = h,
            emptyBaseLuma = prescanEmptyLumaRight,
            emptyBaseSat = prescanEmptySatRight,
            btnSlotKey = activeUserIdx * 2 + 1,
            allowSilverLiquid = allowRightSilver
        )
        val centerPlusFill = detectSingleChargeButtonFillPct(
            screen = screen,
            cx = (w * 0.5000f).toInt(),
            cy = plusCy,
            w = w,
            h = h,
            emptyBaseLuma = (prescanEmptyLumaLeft + prescanEmptyLumaRight) * 0.5,
            emptyBaseSat = (prescanEmptySatLeft + prescanEmptySatRight) * 0.5,
            btnSlotKey = 6 + activeUserIdx,
            allowSilverLiquid = allowPlusSilver
        )
        if (leftFill == -1 && rightFill == -1 && centerPlusFill == -1) {
            // Fallback to 2-button coordinates if the player's Mega is below Mega Level 4 in-game
            leftFill = detectSingleChargeButtonFillPct(
                screen = screen,
                cx = (w * calibratedLeftCxFrac).toInt(),
                cy = cy,
                w = w,
                h = h,
                emptyBaseLuma = prescanEmptyLumaLeft,
                emptyBaseSat = prescanEmptySatLeft,
                btnSlotKey = activeUserIdx * 2,
                allowSilverLiquid = allowLeftSilver
            )
            rightFill = detectSingleChargeButtonFillPct(
                screen = screen,
                cx = (w * calibratedRightCxFrac).toInt(),
                cy = cy,
                w = w,
                h = h,
                emptyBaseLuma = prescanEmptyLumaRight,
                emptyBaseSat = prescanEmptySatRight,
                btnSlotKey = activeUserIdx * 2 + 1,
                allowSilverLiquid = allowRightSilver
            )
        }
        sampledLeftChargeBtnFillPct = leftFill
        sampledRightChargeBtnFillPct = rightFill
        sampledCenterChargeBtnFillPct = centerPlusFill
        return
    }

    sampledCenterChargeBtnFillPct = -1
    val leftCx = (w * calibratedLeftCxFrac).toInt()
    val rightCx = (w * calibratedRightCxFrac).toInt()
    var leftFill = detectSingleChargeButtonFillPct(
        screen = screen,
        cx = leftCx,
        cy = cy,
        w = w,
        h = h,
        emptyBaseLuma = prescanEmptyLumaLeft,
        emptyBaseSat = prescanEmptySatLeft,
        btnSlotKey = activeUserIdx * 2,
        allowSilverLiquid = allowLeftSilver
    )
    val rightFill = detectSingleChargeButtonFillPct(
        screen = screen,
        cx = rightCx,
        cy = cy,
        w = w,
        h = h,
        emptyBaseLuma = prescanEmptyLumaRight,
        emptyBaseSat = prescanEmptySatRight,
        btnSlotKey = activeUserIdx * 2 + 1,
        allowSilverLiquid = allowRightSilver
    )
    val hasSecondMoveConfigured = !userSlotCfg?.chargedMove2.isNullOrBlank() &&
        !userSlotCfg?.chargedMove2.equals(userSlotCfg?.chargedMove1, ignoreCase = true)
    if (!hasSecondMoveConfigured && leftFill == -1 && rightFill == -1) {
        // Fallback ONLY for single-charged-move Pokémon where the button is centered at x ≈ 0.50w
        leftFill = detectSingleChargeButtonFillPct(
            screen = screen,
            cx = (w * calibratedSingleCxFrac).toInt(),
            cy = cy,
            w = w,
            h = h,
            emptyBaseLuma = prescanEmptyLumaLeft,
            emptyBaseSat = prescanEmptySatLeft,
            btnSlotKey = activeUserIdx * 2,
            allowSilverLiquid = allowLeftSilver
        )
    }
    sampledLeftChargeBtnFillPct = leftFill
    sampledRightChargeBtnFillPct = rightFill
}

/**
 * v3.87: 6-Cycle Multi-Frame Dark-Grey Border Circle Calibrator during 3-2-1-GO.
 * - Detects the dark grey perimeter ring (`rBorderIn = 0.0735w` vs `rBorderOut = 0.0850w`) around empty 0% circles
 *   during both the dimmed 3-2-1 countdown (`peakIconLuma in 48..125`) and un-dimmed 0E state (`peakIconLuma >= 125`).
 * - Averages circle center `(cx, cy)`, vertical bounds `(yTop, yBot)`, and empty interior baseline (`prescanEmptyLuma`, `prescanEmptySat`)
 *   over 6 stable cycles (~600ms) for maximum countdown filtering.
 */
internal fun OverlayService.tryPrescanCalibrateChargeCircles(screen: Bitmap, w: Int, h: Int) {
    try {
        val step = (h / 1000).coerceAtLeast(2)
        val nominalCy = (h * 0.8930f).toInt()
        val flankDx = (w * 0.050f).toInt().coerceAtLeast(14)

        data class CirclePrescanProbe(
            val cx: Int,
            val cy: Int,
            val yTop: Int,
            val yBot: Int,
            val emptyLuma: Double,
            val emptySat: Double,
            val isDimmedCountdown: Boolean
        )

        fun probeEmptyCircleAt(nomCx: Int): CirclePrescanProbe? {
            val rx = (w * 0.022f).toInt().coerceAtLeast(8)
            val ry = (h * 0.015f).toInt().coerceAtLeast(10)
            val maxProbeHalf = max(flankDx + step * 2, (w * 0.095f).toInt()) + rx + 8
            val roiLeft = (nomCx - maxProbeHalf).coerceIn(0, w - 1)
            val roiTop = (nominalCy - maxProbeHalf).coerceIn(0, h - 1)
            val roiRight = (nomCx + maxProbeHalf + 1).coerceIn(roiLeft + 1, w)
            val roiBottom = (nominalCy + maxProbeHalf + 1).coerceIn(roiTop + 1, h)
            val roiW = roiRight - roiLeft
            val roiH = roiBottom - roiTop
            val roiPixels = ensureVisionScratchPixels(roiW * roiH)
            screen.getPixels(roiPixels, 0, roiW, roiLeft, roiTop, roiW, roiH)
            fun pxAt(x: Int, y: Int): Int {
                val cxC = x.coerceIn(0, w - 1)
                val cyC = y.coerceIn(0, h - 1)
                return if (cxC in roiLeft until roiRight && cyC in roiTop until roiBottom) {
                    roiPixels[(cyC - roiTop) * roiW + (cxC - roiLeft)]
                } else {
                    screen.getPixel(cxC, cyC)
                }
            }

            var peakIconLuma = 0.0
            var py = (nominalCy - ry).coerceAtLeast(10)
            val pyMax = (nominalCy + ry).coerceAtMost(h - 10)
            while (py <= pyMax) {
                var px = (nomCx - rx).coerceAtLeast(10)
                val pxMax = (nomCx + rx).coerceAtMost(w - 10)
                while (px <= pxMax) {
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    val luma = 0.299 * r + 0.587 * g + 0.114 * b
                    val sat = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    if (sat <= 65.0 && luma > peakIconLuma) {
                        peakIconLuma = luma
                    }
                    px += step
                }
                py += step
            }
            if (peakIconLuma < 48.0) return null

            val iconThresh = max(44.0, peakIconLuma - max(8.0, peakIconLuma * 0.18))
            var weightedX = 0.0
            var weightedY = 0.0
            var weightSum = 0.0
            py = (nominalCy - ry).coerceAtLeast(10)
            while (py <= pyMax) {
                var px = (nomCx - rx).coerceAtLeast(10)
                val pxMax = (nomCx + rx).coerceAtMost(w - 10)
                while (px <= pxMax) {
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    val luma = 0.299 * r + 0.587 * g + 0.114 * b
                    val sat = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    if (luma >= iconThresh && sat <= 65.0) {
                        val wgt = luma - iconThresh + 2.0
                        weightedX += px * wgt
                        weightedY += py * wgt
                        weightSum += wgt
                    }
                    px += step
                }
                py += step
            }
            if (weightSum <= 0.0) return null
            val foundCx = (((weightedX / weightSum) * 0.55) + (nomCx * 0.45)).roundToInt()
            val rawIconCy = (weightedY / weightSum).roundToInt()
            val seedCy = ((rawIconCy * 0.45) + (nominalCy * 0.55)).roundToInt().coerceIn((h * 0.880f).toInt(), (h * 0.908f).toInt())

            // 2. Sample upper & mid outer annulus flanks to verify uniform 0% dark-gray circle interior
            val flankSamplesLuma = DoubleArray(16)
            val flankSamplesSat = DoubleArray(16)
            var flankIdx = 0
            val dyCheck = (h * 0.012f).toInt().coerceAtLeast(6)
            for (dy in intArrayOf(-dyCheck * 2, -dyCheck, 0, dyCheck)) {
                val sy = (seedCy + dy).coerceIn(10, h - 10)
                for (dx in intArrayOf(-(flankDx + step * 2), -flankDx, flankDx, flankDx + step * 2)) {
                    val sx = (foundCx + dx).coerceIn(10, w - 10)
                    val c = pxAt(sx, sy)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    val l = 0.299 * r + 0.587 * g + 0.114 * b
                    val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    flankSamplesLuma[flankIdx] = l
                    flankSamplesSat[flankIdx] = s
                    flankIdx++
                }
            }
            flankSamplesLuma.sort()
            flankSamplesSat.sort()
            val medLuma = flankSamplesLuma[flankSamplesLuma.size / 2]
            val medSat = flankSamplesSat[flankSamplesSat.size / 2]
            val iqrLuma = flankSamplesLuma[(flankSamplesLuma.size * 0.80).toInt()] - flankSamplesLuma[(flankSamplesLuma.size * 0.20).toInt()]
            if (medLuma !in 24.0..88.0 || medSat > 32.0 || iqrLuma > 22.0) return null
            if (peakIconLuma < medLuma + 6.0) return null

            // 3. Verify the Dark Grey Circular Border around the 7 upper/side perimeter arcs
            val rBorderIn = w * 0.0735
            val rBorderOut = w * 0.0850
            val borderDirs = arrayOf(
                Pair(0.0, -1.0),
                Pair(-0.707, -0.707),
                Pair(0.707, -0.707),
                Pair(-1.0, 0.0),
                Pair(1.0, 0.0),
                Pair(-0.866, -0.50),
                Pair(0.866, -0.50)
            )
            var darkGreyBorderArcs = 0
            for ((ux, uy) in borderDirs) {
                val xIn = (foundCx + ux * rBorderIn).roundToInt().coerceIn(0, w - 1)
                val yIn = (seedCy + uy * rBorderIn).roundToInt().coerceIn(0, h - 1)
                val xOut = (foundCx + ux * rBorderOut).roundToInt().coerceIn(0, w - 1)
                val yOut = (seedCy + uy * rBorderOut).roundToInt().coerceIn(0, h - 1)
                val cIn = pxAt(xIn, yIn)
                val cOut = pxAt(xOut, yOut)
                val rIn = Color.red(cIn); val gIn = Color.green(cIn); val bIn = Color.blue(cIn)
                val rOut = Color.red(cOut); val gOut = Color.green(cOut); val bOut = Color.blue(cOut)
                val lIn = 0.299 * rIn + 0.587 * gIn + 0.114 * bIn
                val sIn = (max(rIn, max(gIn, bIn)) - min(rIn, min(gIn, bIn))).toDouble()
                val lOut = 0.299 * rOut + 0.587 * gOut + 0.114 * bOut
                val rimContrast = kotlin.math.abs(lOut - lIn)
                if (lIn in 28.0..92.0 && sIn <= 32.0 && lOut < 185.0 && rimContrast >= 5.0) {
                    darkGreyBorderArcs++
                }
            }
            if (darkGreyBorderArcs < 5) return null

            val halfSpan = (w * 0.0750f).roundToInt().coerceIn((w * 0.070f).toInt(), (w * 0.082f).toInt())
            return CirclePrescanProbe(
                cx = foundCx,
                cy = seedCy,
                yTop = seedCy - halfSpan,
                yBot = seedCy + halfSpan,
                emptyLuma = medLuma,
                emptySat = medSat,
                isDimmedCountdown = peakIconLuma < 125.0
            )
        }

        val leftProbe = probeEmptyCircleAt((w * 0.3095f).toInt())
        val rightProbe = probeEmptyCircleAt((w * 0.6900f).toInt())
        val singleProbe = if (leftProbe == null && rightProbe == null) probeEmptyCircleAt((w * 0.5000f).toInt()) else null

        val primaryProbe = leftProbe ?: rightProbe ?: singleProbe
        if (primaryProbe == null) {
            isCountdownDimmedState = false
            return
        }

        isCountdownDimmedState = (leftProbe?.isDimmedCountdown == true) ||
            (rightProbe?.isDimmedCountdown == true) ||
            (singleProbe?.isDimmedCountdown == true)

        if (prescanCalibConfirmFrames < CALIBRATION_REQUIRED_CYCLES) {
            val combinedCy = if (leftProbe != null && rightProbe != null) {
                (leftProbe.cy + rightProbe.cy) / 2.0
            } else primaryProbe.cy.toDouble()
            val combinedYTop = if (leftProbe != null && rightProbe != null) {
                (leftProbe.yTop + rightProbe.yTop) / 2.0
            } else primaryProbe.yTop.toDouble()
            val combinedYBot = if (leftProbe != null && rightProbe != null) {
                (leftProbe.yBot + rightProbe.yBot) / 2.0
            } else primaryProbe.yBot.toDouble()

            prescanCalibConfirmFrames++
            prescanAccumCySum += combinedCy
            prescanAccumYTopSum += combinedYTop
            prescanAccumYBotSum += combinedYBot

            val avgCy = prescanAccumCySum / prescanCalibConfirmFrames
            val avgYTop = prescanAccumYTopSum / prescanCalibConfirmFrames
            val avgYBot = prescanAccumYBotSum / prescanCalibConfirmFrames

            calibratedCyFrac = (avgCy.toFloat() / h.toFloat()).coerceIn(0.880f, 0.908f)
            calibratedYTopFrac = (avgYTop.toFloat() / h.toFloat()).coerceIn(0.848f, 0.870f)
            calibratedYBotFrac = (avgYBot.toFloat() / h.toFloat()).coerceIn(0.916f, 0.940f)

            if (leftProbe != null) {
                prescanAccumLeftCount++
                prescanAccumLeftCxSum += leftProbe.cx
                prescanAccumEmptyLumaLeftSum += leftProbe.emptyLuma
                prescanAccumEmptySatLeftSum += leftProbe.emptySat
                calibratedLeftCxFrac = ((prescanAccumLeftCxSum / prescanAccumLeftCount).toFloat() / w.toFloat()).coerceIn(0.285f, 0.335f)
                prescanEmptyLumaLeft = prescanAccumEmptyLumaLeftSum / prescanAccumLeftCount
                prescanEmptySatLeft = prescanAccumEmptySatLeftSum / prescanAccumLeftCount
            }
            if (rightProbe != null) {
                prescanAccumRightCount++
                prescanAccumRightCxSum += rightProbe.cx
                prescanAccumEmptyLumaRightSum += rightProbe.emptyLuma
                prescanAccumEmptySatRightSum += rightProbe.emptySat
                calibratedRightCxFrac = ((prescanAccumRightCxSum / prescanAccumRightCount).toFloat() / w.toFloat()).coerceIn(0.665f, 0.715f)
                prescanEmptyLumaRight = prescanAccumEmptyLumaRightSum / prescanAccumRightCount
                prescanEmptySatRight = prescanAccumEmptySatRightSum / prescanAccumRightCount
            }
            if (singleProbe != null) {
                prescanAccumSingleCount++
                prescanAccumSingleCxSum += singleProbe.cx
                prescanAccumEmptyLumaLeftSum += singleProbe.emptyLuma
                prescanAccumEmptySatLeftSum += singleProbe.emptySat
                calibratedSingleCxFrac = ((prescanAccumSingleCxSum / prescanAccumSingleCount).toFloat() / w.toFloat()).coerceIn(0.475f, 0.525f)
                prescanEmptyLumaLeft = prescanAccumEmptyLumaLeftSum / prescanAccumSingleCount
                prescanEmptySatLeft = prescanAccumEmptySatLeftSum / prescanAccumSingleCount
            }

            if (prescanCalibConfirmFrames >= CALIBRATION_REQUIRED_CYCLES) {
                prescanCircleCalibrated = true
            }
        }
    } catch (_: Exception) {}
}

/**
 * v4.06: Detects the bright white top-right opponent nameplate box (`x ∈ [0.835w, 0.960w], y ∈ [0.058h, 0.092h]`).
 * In Pokémon GO PvP:
 * - During an opponent charged move 5-second countdown (both shielded and unshielded 0-shield), the top-right white
 *   opponent nameplate box and Pokéballs are completely HIDDEN (`false`).
 * - During the post-faint "Switch in a new Pokémon?" countdown, the top-right white opponent nameplate box and
 *   Pokéballs remain VISIBLE (`true`).
 */
internal fun OverlayService.detectTopRightOpponentNameplate(screen: Bitmap, w: Int, h: Int): Boolean {
    if (screen.isRecycled || w < 100 || h < 100) return false
    return try {
        val xFracs = floatArrayOf(0.840f, 0.870f, 0.900f, 0.930f, 0.955f)
        val yFracs = floatArrayOf(0.060f, 0.070f, 0.080f, 0.090f)
        var whitePlateHits = 0
        var rowsWithPlate = 0
        for (yf in yFracs) {
            val py = (h * yf).roundToInt().coerceIn(0, h - 1)
            var rowHits = 0
            for (xf in xFracs) {
                val px = (w * xf).roundToInt().coerceIn(0, w - 1)
                val c = screen.getPixel(px, py)
                val r = Color.red(c)
                val g = Color.green(c)
                val b = Color.blue(c)
                val luma = 0.299 * r + 0.587 * g + 0.114 * b
                val sat = max(r, max(g, b)) - min(r, min(g, b))
                if (luma >= 204.0 && sat <= 26) {
                    whitePlateHits++
                    rowHits++
                }
            }
            if (rowHits >= 3) {
                rowsWithPlate++
            }
        }
        if (sampledOppBalls <= 0 && sampledPlayerBalls <= 0) {
            rowsWithPlate == 4 && whitePlateHits >= 17
        } else {
            rowsWithPlate >= 3 && whitePlateHits >= 12
        }
    } catch (_: Exception) {
        false
    }
}

/**
 * v4.06 / v4.11: Multi-Device 100ms (10 Hz) Radial Pixel Detector for Pokémon GO's Top-Center 5-Second Countdown Circle
 * (`cx = 0.500 * w`, `cyFrac ∈ [0.070..0.088] * h`, `R = 0.0833 * w` -> `cx = 540, cy = 192, R = 90px` on `1080x2342`
 * and `cx = 480, cy = 170, R = 80px` on `960x2142`).
 * Supports both nighttime stadiums (`innerL in 8..58`) and daytime blue-sky/cloud stadiums (`innerL in 58..128`),
 * as well as partial background occlusion behind the translucent inner disk (e.g. Xerneas's glowing antlers crossing
 * 3-5 radial spokes) whenever the bright white countdown digit (`5, 4, 3, 2, 1`) and outer ring ridge are present.
 */
internal fun OverlayService.detectTopCountdownCircle(screen: Bitmap, w: Int, h: Int): Boolean {
    if (screen.isRecycled || w < 100 || h < 100) return false
    return try {
        val cx = w * 0.500
        val radius = w * 0.0833
        val candidateCyFracs = doubleArrayOf(0.070, 0.073, 0.076, 0.078, 0.080, 0.082, 0.085, 0.088)
        val roiPad = kotlin.math.ceil(radius * 1.08).toInt() + 4
        val roiLeft = (cx.roundToInt() - roiPad).coerceIn(0, w - 1)
        val roiRight = (cx.roundToInt() + roiPad + 1).coerceIn(roiLeft + 1, w)
        val roiTop = ((h * 0.070).roundToInt() - roiPad).coerceIn(0, h - 1)
        val roiBottom = ((h * 0.088).roundToInt() + roiPad + 1).coerceIn(roiTop + 1, h)
        val roiW = roiRight - roiLeft
        val roiH = roiBottom - roiTop
        val roiPixels = ensureVisionScratchPixels(roiW * roiH)
        screen.getPixels(roiPixels, 0, roiW, roiLeft, roiTop, roiW, roiH)
        fun pxAt(x: Int, y: Int): Int {
            return if (x in roiLeft until roiRight && y in roiTop until roiBottom) {
                roiPixels[(y - roiTop) * roiW + (x - roiLeft)]
            } else {
                screen.getPixel(x, y)
            }
        }

        for (cyFrac in candidateCyFracs) {
            val cy = h * cyFrac
            var validSpokes = 0
            var antlerOccludedSpokes = 0
            var upperSpokes = 0
            var brightArcSpokes = 0
            var pureWhiteArcSpokes = 0
            var innerLumaSum = 0.0
            var innerCount = 0

            for (i in 0 until 16) {
                val ux = COUNTDOWN_COS_16[i]
                val uy = COUNTDOWN_SIN_16[i]

                var innerL = 0.0
                var innerS = 0.0
                for (rMult in doubleArrayOf(0.44, 0.52, 0.60)) {
                    val px = (cx + ux * radius * rMult).roundToInt().coerceIn(0, w - 1)
                    val py = (cy + uy * radius * rMult).roundToInt().coerceIn(0, h - 1)
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    innerL += (0.299 * r + 0.587 * g + 0.114 * b) / 3.0
                    innerS += (max(r, max(g, b)) - min(r, min(g, b))) / 3.0
                }
                innerLumaSum += innerL
                innerCount++

                var ringPeakL = 0.0
                var ringPeakS = 999.0
                for (rMult in doubleArrayOf(0.72, 0.77, 0.81, 0.85)) {
                    val px = (cx + ux * radius * rMult).roundToInt().coerceIn(0, w - 1)
                    val py = (cy + uy * radius * rMult).roundToInt().coerceIn(0, h - 1)
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    val l = 0.299 * r + 0.587 * g + 0.114 * b
                    val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    if (s <= 56.0 && l > ringPeakL) {
                        ringPeakL = l
                        ringPeakS = s
                    }
                }

                var outerRimL = 0.0
                var outerRimS = 0.0
                for (rMult in doubleArrayOf(0.93, 0.98, 1.03)) {
                    val px = (cx + ux * radius * rMult).roundToInt().coerceIn(0, w - 1)
                    val py = (cy + uy * radius * rMult).roundToInt().coerceIn(0, h - 1)
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    outerRimL += (0.299 * r + 0.587 * g + 0.114 * b) / 3.0
                    outerRimS += (max(r, max(g, b)) - min(r, min(g, b))) / 3.0
                }

                // v4.11: Support both nighttime stadiums (`innerL in 8..58`) and daytime blue-sky/cloud stadiums (`innerL in 58..128`)
                val isNightSpoke = innerL in 8.0..58.0 && innerS <= 54.0 &&
                    outerRimL in 8.0..96.0 && outerRimS <= 64.0 &&
                    ringPeakL >= 34.0 && ringPeakS <= 46.0 &&
                    ringPeakL >= innerL + 12.0 && ringPeakL >= outerRimL + 10.0

                val isDaytimeOrTranslucentSpoke = innerL in 8.0..128.0 && innerS <= 110.0 &&
                    outerRimL in 8.0..165.0 && outerRimS <= 112.0 &&
                    ringPeakL >= 34.0 && ringPeakS <= 52.0 && (
                        (ringPeakL >= 205.0 && ringPeakS <= 22.0 && ringPeakL >= innerL + 45.0 && ringPeakL >= outerRimL + 35.0) ||
                            (ringPeakL >= 125.0 && ringPeakS <= 34.0 && innerL <= 115.0 && ringPeakL >= innerL + 18.0 && ringPeakL >= outerRimL + 6.0)
                        )

                if (isNightSpoke || isDaytimeOrTranslucentSpoke) {
                    validSpokes++
                    if (uy < -0.15) upperSpokes++
                    if (ringPeakL >= 78.0) brightArcSpokes++
                    if (ringPeakL >= 205.0 && ringPeakS <= 22.0) pureWhiteArcSpokes++
                } else if (innerL in 8.0..168.0 &&
                    innerS <= 118.0 &&
                    outerRimL in 8.0..168.0 &&
                    ringPeakL >= 42.0 &&
                    ringPeakS <= 52.0 &&
                    ((ringPeakL >= innerL + 9.0 && ringPeakL >= outerRimL + 8.0) ||
                        (ringPeakL >= 125.0 && ringPeakS <= 36.0))
                ) {
                    antlerOccludedSpokes++
                    if (ringPeakL >= 78.0) brightArcSpokes++
                    if (ringPeakL >= 205.0 && ringPeakS <= 22.0) pureWhiteArcSpokes++
                }

                val rem = 15 - i
                if (validSpokes + rem < 7 ||
                    (validSpokes + rem < 11 && upperSpokes + rem < 6 && validSpokes + antlerOccludedSpokes + rem < 12)
                ) {
                    break
                }
            }

            // Full 16-spoke match, upper-semicircle match, OR antler/cloud-occluded match (8+ valid spokes & 12+ total valid/occluded spokes)
            val passesSpokeGeometry = (validSpokes >= 11 && upperSpokes >= 5) ||
                (upperSpokes >= 6 && validSpokes >= 7) ||
                (validSpokes >= 8 && (validSpokes + antlerOccludedSpokes) >= 12 && brightArcSpokes >= 2)
            if (!passesSpokeGeometry || brightArcSpokes < 1) continue

            val avgInnerL = if (innerCount > 0) innerLumaSum / innerCount else 999.0
            // On daytime skies (`avgInnerL > 62.0`), require at least 2 pure-white remaining countdown arc spokes (`ringPeakL >= 205.0`)
            if (avgInnerL > 62.0 && pureWhiteArcSpokes < 2) continue

            val digitRx = (radius * 0.25).roundToInt().coerceAtLeast(6)
            val digitRy = (radius * 0.26).roundToInt().coerceAtLeast(6)
            val stepD = max(2, (w / 360))
            var centerBrightGlyphHits = 0
            var centerDarkBgHits = 0
            var centerTotal = 0
            var dy = -digitRy
            while (dy <= digitRy) {
                val py = (cy + dy).roundToInt().coerceIn(0, h - 1)
                var dx = -digitRx
                while (dx <= digitRx) {
                    val px = (cx + dx).roundToInt().coerceIn(0, w - 1)
                    val c = pxAt(px, py)
                    val r = Color.red(c)
                    val g = Color.green(c)
                    val b = Color.blue(c)
                    val l = 0.299 * r + 0.587 * g + 0.114 * b
                    val s = max(r, max(g, b)) - min(r, min(g, b))
                    centerTotal++
                    val glyphMinL = if (avgInnerL > 62.0) 175.0 else 115.0
                    if (l >= glyphMinL && s <= 38 && l >= min(avgInnerL, 115.0) + 52.0) {
                        centerBrightGlyphHits++
                    } else if (l in 8.0..125.0 && s <= 110) {
                        centerDarkBgHits++
                    }
                    dx += stepD
                }
                dy += stepD
            }

            val hasCentralDigit = centerBrightGlyphHits >= 3 &&
                centerTotal > 0 &&
                centerDarkBgHits >= (centerTotal * 22) / 100
            val holdsActiveRingTransition = isTopCountdownCircleActive &&
                validSpokes >= 10 &&
                (validSpokes + antlerOccludedSpokes) >= 12 &&
                brightArcSpokes >= 1 &&
                centerDarkBgHits >= (centerTotal * 30) / 100

            if (hasCentralDigit || holdsActiveRingTransition) {
                return true
            }
        }
        false
    } catch (_: Exception) {
        false
    }
}

internal fun OverlayService.detectSingleChargeButtonFillPct(
    screen: Bitmap,
    cx: Int,
    cy: Int,
    w: Int,
    h: Int,
    emptyBaseLuma: Double = 52.0,
    emptyBaseSat: Double = 22.0,
    btnSlotKey: Int = -1,
    allowSilverLiquid: Boolean = false
): Int {
    return try {
        val stepY = (h / 1100).coerceAtLeast(2)
        val flankDx1 = (w * 0.0485f).toInt().coerceAtLeast(14)
        val flankDx2 = (w * 0.0565f).toInt().coerceAtLeast(18)
        val capDx = (w * 0.0185f).toInt().coerceAtLeast(6)

        var actualCx = cx
        var actualCy = cy
        var maxCenterIconLuma = 0.0
        val searchRx = (w * 0.016f).toInt().coerceAtLeast(6)
        val searchRy = (h * 0.012f).toInt().coerceAtLeast(8)
        val cPatchLeft = (cx - searchRx).coerceIn(0, w - 1)
        val cPatchRight = (cx + searchRx + 1).coerceIn(cPatchLeft + 1, w)
        val cPatchTop = (cy - searchRy).coerceIn(0, h - 1)
        val cPatchBottom = (cy + searchRy + 1).coerceIn(cPatchTop + 1, h)
        val cPatchW = cPatchRight - cPatchLeft
        val cPatchH = cPatchBottom - cPatchTop
        val cPatchPx = ensureVisionScratchPixels(cPatchW * cPatchH)
        screen.getPixels(cPatchPx, 0, cPatchW, cPatchLeft, cPatchTop, cPatchW, cPatchH)
        var iconWx = 0.0
        var iconWy = 0.0
        var iconWSum = 0.0
        for (dy in -searchRy..searchRy step stepY) {
            val py = (cy + dy).coerceIn(0, h - 1)
            for (dx in -searchRx..searchRx step stepY) {
                val px = (cx + dx).coerceIn(0, w - 1)
                val c = if (px in cPatchLeft until cPatchRight && py in cPatchTop until cPatchBottom) {
                    cPatchPx[(py - cPatchTop) * cPatchW + (px - cPatchLeft)]
                } else {
                    screen.getPixel(px, py)
                }
                val r = Color.red(c)
                val g = Color.green(c)
                val b = Color.blue(c)
                val l = 0.299 * r + 0.587 * g + 0.114 * b
                val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                if (l > maxCenterIconLuma) maxCenterIconLuma = l
                if (!prescanCircleCalibrated && l >= 155.0 && s <= 65.0) {
                    val wgt = l - 140.0
                    iconWx += px * wgt
                    iconWy += py * wgt
                    iconWSum += wgt
                }
            }
        }
        if (maxCenterIconLuma < 48.0) {
            return -1
        }
        // v3.87 / v4.11: If the 3-2-1 start-of-battle countdown dimming curtain is active (maxCenterIconLuma < 125.0),
        // ONLY allow a 0% dark-grey circle match while waiting for battle start (`isWaitingForOpponent || !hasBattleStarted`).
        // During active combat (`!isWaitingForOpponent && hasBattleStarted`), a genuine visible Charge Move Button ALWAYS
        // has a bright white center type icon (`maxCenterIconLuma >= 125.0`). Returning 0 when `maxCenterIconLuma < 125.0`
        // during active combat caused the dark translucent "Attack incoming! Use a Protect Shield?" card over Metagross's
        // stadium line (`maxCenterIconLuma = 119.8`) or Xerneas's hind legs (`maxCenterIconLuma = 65.4..67.6`) to falsely
        // report `0%` visible circles instead of `-1` (hidden), blocking both bottom OCR and the Shield Decision Overlay!
        if (maxCenterIconLuma < 125.0) {
            if (!isWaitingForOpponent && hasBattleStarted) {
                return -1
            }
            val cL = screen.getPixel((actualCx - flankDx1).coerceIn(0, w - 1), actualCy.coerceIn(0, h - 1))
            val cR = screen.getPixel((actualCx + flankDx1).coerceIn(0, w - 1), actualCy.coerceIn(0, h - 1))
            val lL = 0.299 * Color.red(cL) + 0.587 * Color.green(cL) + 0.114 * Color.blue(cL)
            val sL = max(Color.red(cL), max(Color.green(cL), Color.blue(cL))) - min(Color.red(cL), min(Color.green(cL), Color.blue(cL)))
            val lR = 0.299 * Color.red(cR) + 0.587 * Color.green(cR) + 0.114 * Color.blue(cR)
            val sR = max(Color.red(cR), max(Color.green(cR), Color.blue(cR))) - min(Color.red(cR), min(Color.green(cR), Color.blue(cR)))
            return if (lL in 24.0..88.0 && sL <= 32 && lR in 24.0..88.0 && sR <= 32) 0 else -1
        }
        if (!prescanCircleCalibrated && iconWSum > 0.0) {
            actualCx = (((iconWx / iconWSum) * 0.50) + (cx * 0.50)).roundToInt()
            actualCy = (((iconWy / iconWSum) * 0.50) + (cy * 0.50)).roundToInt().coerceIn((h * 0.882f).toInt(), (h * 0.908f).toInt())
        }

        // Standard <100% un-enlarged circle radius (~0.0750 * w = 81px on 1080p)
        val defaultCircleRadPx = (w * 0.0750f).roundToInt().coerceIn((w * 0.070f).toInt(), (w * 0.082f).toInt())
        val halfSpanPx = if (prescanCircleCalibrated) {
            (((calibratedYBotFrac - calibratedYTopFrac) * 0.5f) * h).roundToInt().coerceIn((w * 0.070f).toInt(), (w * 0.082f).toInt())
        } else {
            defaultCircleRadPx
        }
        val yTop = (actualCy - halfSpanPx).coerceIn(8, h - 16)
        val yBot = (actualCy + halfSpanPx).coerceIn(yTop + 20, h - 8)
        val span = (yBot - yTop).coerceAtLeast(1)
        val radiusY = (span * 0.50).coerceAtLeast(10.0)
        val radiusPx = (w * calibratedRadiusWFrac).toDouble()
        val iconHalfH = (radiusY * 0.58).toInt().coerceAtLeast(16)

        val maxRoiHalf = kotlin.math.ceil(max(radiusPx * 1.60, w * 0.095)).toInt() + 10
        val roiLeft = (actualCx - maxRoiHalf).coerceIn(0, w - 1)
        val roiRight = (actualCx + maxRoiHalf + 1).coerceIn(roiLeft + 1, w)
        val roiTop = (actualCy - maxRoiHalf).coerceIn(0, h - 1)
        val roiBottom = (actualCy + maxRoiHalf + 1).coerceIn(roiTop + 1, h)
        val roiW = roiRight - roiLeft
        val roiH = roiBottom - roiTop
        val roiPixels = ensureVisionScratchPixels(roiW * roiH)
        screen.getPixels(roiPixels, 0, roiW, roiLeft, roiTop, roiW, roiH)
        fun pxAt(x: Int, y: Int): Int {
            return if (x in roiLeft until roiRight && y in roiTop until roiBottom) {
                roiPixels[(y - roiTop) * roiW + (x - roiLeft)]
            } else {
                screen.getPixel(x.coerceIn(0, w - 1), y.coerceIn(0, h - 1))
            }
        }

        // 1. v3.99 / v4.10 3-Ring Radial Perimeter Detector around `(actualCx, actualCy)`:
        //    - 1st Fill (`0..99%`): Dark-grey perimeter border (no white border).
        //    - 2nd Fill (`100..199%`): Main circle border filled in bright solid white (`rMult ∈ [0.98, 1.24]`), no second outer circle.
        //    - 3rd Fill (`200..300%`): Second concentric white/translucent circle outside the main circle (`rMult2 ∈ [1.35, 1.46]`)
        //      separated by a dark annular gap (`gMult ∈ [1.26, 1.32]`).
        val ringDirs = arrayOf(
            Pair(0.0, -1.0),       // Top
            Pair(0.0, 1.0),        // Bottom
            Pair(-1.0, 0.0),       // Left
            Pair(1.0, 0.0),        // Right
            Pair(-0.707, -0.707),  // Top-Left
            Pair(0.707, -0.707),   // Top-Right
            Pair(-0.707, 0.707),   // Bottom-Left
            Pair(0.707, 0.707)     // Bottom-Right
        )
        var whiteRingArcs = 0
        var upperWhiteRingArcs = 0
        var horizontalSideWhiteArcs = 0
        var outerSecondRingArcs = 0
        var upperOrSideOuterRingArcs = 0
        var exteriorWhiteArcs = 0
        for ((ux, uy) in ringDirs) {
            var arcHasWhite = false
            var rMult = 0.98
            while (rMult <= 1.24) {
                val rx = (actualCx + ux * radiusPx * rMult).roundToInt().coerceIn(0, w - 1)
                val ry = (actualCy + uy * radiusPx * rMult).roundToInt().coerceIn(0, h - 1)
                val c = pxAt(rx, ry)
                val r = Color.red(c)
                val g = Color.green(c)
                val b = Color.blue(c)
                val l = 0.299 * r + 0.587 * g + 0.114 * b
                val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                if (l >= 208.0 && s <= 42.0) {
                    arcHasWhite = true
                    break
                }
                rMult += 0.035
            }
            // Guard against full-screen white flash: check exterior well outside the 2nd outer ring (rMult = 1.54)
            val extX = (actualCx + ux * radiusPx * 1.54).roundToInt().coerceIn(0, w - 1)
            val extY = (actualCy + uy * radiusPx * 1.54).roundToInt().coerceIn(0, h - 1)
            val extC = pxAt(extX, extY)
            val extR = Color.red(extC); val extG = Color.green(extC); val extB = Color.blue(extC)
            val extL = 0.299 * extR + 0.587 * extG + 0.114 * extB
            val extS = max(extR, max(extG, extB)) - min(extR, min(extG, extB))
            if (extL >= 210.0 && extS <= 28) {
                exteriorWhiteArcs++
            }
            if (arcHasWhite) {
                whiteRingArcs++
                if (uy < -0.5) {
                    upperWhiteRingArcs++
                }
                if (kotlin.math.abs(uy) < 0.1) {
                    horizontalSideWhiteArcs++
                }
                // Sample the dark annular gap between the main white circle border and the 2nd outer circle (rMult ∈ [1.26, 1.32])
                var gapL = 255.0
                for (gMult in doubleArrayOf(1.26, 1.29, 1.32)) {
                    val gx = (actualCx + ux * radiusPx * gMult).roundToInt().coerceIn(0, w - 1)
                    val gy = (actualCy + uy * radiusPx * gMult).roundToInt().coerceIn(0, h - 1)
                    val gc = pxAt(gx, gy)
                    val gl = 0.299 * Color.red(gc) + 0.587 * Color.green(gc) + 0.114 * Color.blue(gc)
                    if (gl < gapL) gapL = gl
                }
                // Sample background just outside the 2nd outer circle (rMult ∈ [1.50, 1.54])
                var outBgL = 255.0
                for (oMult in doubleArrayOf(1.50, 1.54)) {
                    val ox = (actualCx + ux * radiusPx * oMult).roundToInt().coerceIn(0, w - 1)
                    val oyBg = (actualCy + uy * radiusPx * oMult).roundToInt().coerceIn(0, h - 1)
                    val oc = pxAt(ox, oyBg)
                    val ol = 0.299 * Color.red(oc) + 0.587 * Color.green(oc) + 0.114 * Color.blue(oc)
                    if (ol < outBgL) outBgL = ol
                }
                // Check for the 2nd concentric outer circle at rMult2 ∈ [1.35, 1.46] (r ≈ 118..127px on 1080p)
                if (gapL <= 148.0) {
                    var rMult2 = 1.35
                    while (rMult2 <= 1.46) {
                        val rx2 = (actualCx + ux * radiusPx * rMult2).roundToInt().coerceIn(0, w - 1)
                        val ry2 = (actualCy + uy * radiusPx * rMult2).roundToInt().coerceIn(0, h - 1)
                        val c2 = pxAt(rx2, ry2)
                        val r2 = Color.red(c2)
                        val g2 = Color.green(c2)
                        val b2 = Color.blue(c2)
                        val l2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2
                        val s2 = (max(r2, max(g2, b2)) - min(r2, min(g2, b2))).toDouble()
                        if (l2 >= 135.0 && s2 <= 42.0 && l2 >= gapL + 22.0 && l2 >= outBgL + 16.0) {
                            outerSecondRingArcs++
                            if (uy <= 0.1) {
                                upperOrSideOuterRingArcs++
                            }
                            break
                        }
                        rMult2 += 0.025
                    }
                }
            }
        }
        // Measure top interior cap to verify it is genuinely filled with liquid
        val topCheckYStart = (yTop + stepY * 2).coerceIn(4, h - 8)
        val topCheckYEnd = (yTop + stepY * 5).coerceIn(topCheckYStart + 1, h - 6)
        var topLumaSum = 0.0
        var topSatSum = 0.0
        var topCount = 0
        val topCapHalfDx = (halfSpanPx * 0.36).roundToInt().coerceAtLeast(capDx)
        var ty = topCheckYStart
        while (ty <= topCheckYEnd) {
            for (dx in intArrayOf(-topCapHalfDx, -capDx, 0, capDx, topCapHalfDx)) {
                val px = (actualCx + dx).coerceIn(0, w - 1)
                val c = pxAt(px, ty)
                val r = Color.red(c)
                val g = Color.green(c)
                val b = Color.blue(c)
                topLumaSum += 0.299 * r + 0.587 * g + 0.114 * b
                topSatSum += (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                topCount++
            }
            ty += stepY
        }
        val avgTopLuma = if (topCount > 0) topLumaSum / topCount else 0.0
        val avgTopSat = if (topCount > 0) topSatSum / topCount else 0.0

        // v4.06: Only treat exteriorWhiteArcs as a full-screen white flash when >= 7 of 8 exterior points are pure white
        // AND the interior top cap is also washed out in pure white (prevents Xerneas Geomancy floor spotlights outside the
        // circle perimeter from falsely aborting Giga Impact with -1!).
        if (exteriorWhiteArcs >= 7 && avgTopLuma >= 205.0 && avgTopSat <= 28.0) {
            return -1
        }

        // Enlarged Ready-Circle Interior Radius (`>= 100%` buttons expand to `readyHalfSpanPx ≈ 0.0835 * w = 90px` on 1080p)
        val readyHalfSpanPx = (w * 0.0835f).roundToInt().coerceIn((w * 0.078f).toInt(), (w * 0.089f).toInt())

        // v4.07: Interior Flank Spotlight-Wash Rejection & Normal-Type Opaque Silver-Grey Band Count:
        // During Xerneas's Geomancy animation, blinding pure-white floor spotlights (`luma = 215..255, sat = 0..12`)
        // expand directly underneath the semi-transparent Giga Impact / Moonblast circles.
        // Sample left and right flanks (`±flankDx1`) across 7 vertical bands (`20%..80%`):
        // - If >= 3 of the 14 flank points have spotlight-wash luma (`luma >= 204.0 && sat <= 26.0`), discard (`-1`)
        //   immediately so spotlight bleed never creates a false 91..100% meniscus or white-ring trigger!
        // - Count `cleanSilverBands` (`luma in 158.0..188.0 && sat <= 18.0`) to verify genuine 100% READY opaque
        //   Normal-type silver-grey buttons (`Giga Impact` at `>=100%` has `luma = 169..178, sat = 2..14` uniformly).
        var spotlightWashedBands = 0
        var cleanSilverBands = 0
        for (pctCheck in intArrayOf(20, 30, 40, 50, 60, 70, 80)) {
            val pyCheck = (yBot - (pctCheck * span) / 100.0).roundToInt().coerceIn(yTop + 4, yBot - 4)
            for (dxCheck in intArrayOf(-flankDx1, flankDx1)) {
                val pxCheck = (actualCx + dxCheck).coerceIn(0, w - 1)
                val cCheck = pxAt(pxCheck, pyCheck)
                val rC = Color.red(cCheck); val gC = Color.green(cCheck); val bC = Color.blue(cCheck)
                val lC = 0.299 * rC + 0.587 * gC + 0.114 * bC
                val sC = (max(rC, max(gC, bC)) - min(rC, min(gC, bC))).toDouble()
                if (lC >= 204.0 && sC <= 26.0) {
                    spotlightWashedBands++
                } else if (lC in 158.0..188.0 && sC <= 18.0) {
                    cleanSilverBands++
                }
            }
        }
        if (spotlightWashedBands >= 3) {
            return -1
        }

        val lowerContinuityEarlyY = (yBot - (span * 0.24).toInt()).coerceIn(yTop + 4, yBot - 4)
        var lowerFlankEarlyLuma = 0.0
        var lowerFlankEarlySat = 0.0
        for (dx in intArrayOf(-flankDx1, flankDx1)) {
            val cLow = pxAt((actualCx + dx).coerceIn(0, w - 1), lowerContinuityEarlyY)
            val rl = Color.red(cLow); val gl = Color.green(cLow); val bl = Color.blue(cLow)
            lowerFlankEarlyLuma += (0.299 * rl + 0.587 * gl + 0.114 * bl) * 0.5
            lowerFlankEarlySat += (max(rl, max(gl, bl)) - min(rl, min(gl, bl))) * 0.5
        }
        val isLowerQuarterEarlyFilled = (lowerFlankEarlyLuma in (emptyBaseLuma + 12.0).coerceAtLeast(62.0)..192.0 &&
            !(lowerFlankEarlyLuma >= 188.0 && lowerFlankEarlySat <= 28.0)) ||
            lowerFlankEarlySat > (emptyBaseSat + 10.0).coerceAtLeast(22.0)

        val hasAuthoritativeWhiteRing = whiteRingArcs >= 6 && upperWhiteRingArcs >= 2 && horizontalSideWhiteArcs >= 1
        val hasSecondOuterCircle = hasAuthoritativeWhiteRing && outerSecondRingArcs >= 5 && upperOrSideOuterRingArcs >= 3
        // v4.07 / v4.10: Require either a saturated colored top cap (`avgTopSat >= 42.0`) OR a uniform opaque Normal-type
        // silver-grey interior (`allowSilverLiquid`, `whiteRingArcs >= 7`, `upperWhiteRingArcs >= 3`, `avgTopLuma in 155..185`, `cleanSilverBands >= 10`)
        // so a white floor spotlight washing over an empty Moonblast or partial Giga Impact can never trigger 100%!
        val isColoredTopCapFilled = avgTopLuma > (emptyBaseLuma + 16.0).coerceAtLeast(68.0) &&
            avgTopSat >= max(42.0, emptyBaseSat + 16.0)
        val isNormalSilverTopCapFilled = allowSilverLiquid &&
            whiteRingArcs >= 7 &&
            upperWhiteRingArcs >= 3 &&
            avgTopLuma in 155.0..185.0 &&
            avgTopSat <= 20.0 &&
            cleanSilverBands >= 10 &&
            isLowerQuarterEarlyFilled
        val isTopCapFilled = isColoredTopCapFilled || isNormalSilverTopCapFilled

        if (hasAuthoritativeWhiteRing && isTopCapFilled) {
            val rOverInterior = readyHalfSpanPx * 0.94
            val yTopOverScan = (actualCy - (readyHalfSpanPx * 0.90)).roundToInt().coerceIn(8, h - 16)
            val yBotOverScan = (actualCy + (readyHalfSpanPx * 0.90)).roundToInt().coerceIn(yTopOverScan + 10, h - 8)
            val yBotOverUv = actualCy + readyHalfSpanPx
            val overUvSpan = (readyHalfSpanPx * 2).coerceAtLeast(1)
            val vDelta = (h * 0.0038f).roundToInt().coerceIn(max(6, stepY * 3), 12)
            val iconBandHalfH = (readyHalfSpanPx * 0.50).roundToInt().coerceAtLeast(iconHalfH)
            val iconSafeFlankDx = max(flankDx1, (readyHalfSpanPx * 0.62).roundToInt())

            var topRefR = 0.0; var topRefG = 0.0; var topRefB = 0.0; var topRefLuma = 0.0; var topRefSat = 0.0; var topRefN = 0
            var botRefR = 0.0; var botRefG = 0.0; var botRefB = 0.0; var botRefLuma = 0.0; var botRefSat = 0.0; var botRefN = 0
            val topRefDx = (readyHalfSpanPx * 0.28).roundToInt().coerceAtLeast(8)
            val botRefDx = (readyHalfSpanPx * 0.36).roundToInt().coerceAtLeast(10)
            for (pct in intArrayOf(86, 90, 93)) {
                val ry = (yBotOverUv - (pct * overUvSpan) / 100.0).roundToInt().coerceIn(8, h - 8)
                for (dx in intArrayOf(-topRefDx, topRefDx)) {
                    val px = (actualCx + dx).coerceIn(0, w - 1)
                    val c = pxAt(px, ry)
                    val r = Color.red(c); val g = Color.green(c); val b = Color.blue(c)
                    val l = 0.299 * r + 0.587 * g + 0.114 * b
                    val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    if (!(l >= 205.0 && s <= 35.0)) {
                        topRefR += r; topRefG += g; topRefB += b; topRefLuma += l; topRefSat += s; topRefN++
                    }
                }
            }
            for (pct in intArrayOf(10, 14, 18)) {
                val ry = (yBotOverUv - (pct * overUvSpan) / 100.0).roundToInt().coerceIn(8, h - 8)
                for (dx in intArrayOf(-botRefDx, botRefDx)) {
                    val px = (actualCx + dx).coerceIn(0, w - 1)
                    val c = pxAt(px, ry)
                    val r = Color.red(c); val g = Color.green(c); val b = Color.blue(c)
                    val l = 0.299 * r + 0.587 * g + 0.114 * b
                    val s = (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                    if (!(l >= 205.0 && s <= 35.0)) {
                        botRefR += r; botRefG += g; botRefB += b; botRefLuma += l; botRefSat += s; botRefN++
                    }
                }
            }
            if (topRefN > 0) {
                topRefR /= topRefN; topRefG /= topRefN; topRefB /= topRefN; topRefLuma /= topRefN; topRefSat /= topRefN
            }
            if (botRefN > 0) {
                botRefR /= botRefN; botRefG /= botRefN; botRefB /= botRefN; botRefLuma /= botRefN; botRefSat /= botRefN
            }
            val topBotLumaDiff = topRefLuma - botRefLuma
            val topBotSatDiff = botRefSat - topRefSat
            val topBotRgbDiff = kotlin.math.abs(topRefR - botRefR) + kotlin.math.abs(topRefG - botRefG) + kotlin.math.abs(topRefB - botRefB)
            val hasTwoLayerCapSeparation = topRefN > 0 && botRefN > 0 && (topBotLumaDiff >= 5.5 || topBotSatDiff >= 12.0 || topBotRgbDiff >= 16.0)

            var bestOverY = -1
            var bestOverScore = 0.0
            var oy = yTopOverScan
            while (oy <= yBotOverScan) {
                val inIconBand = kotlin.math.abs(oy - actualCy) <= iconBandHalfH
                if (!inIconBand || hasTwoLayerCapSeparation) {
                    val maxAbsDy = max(kotlin.math.abs((oy - vDelta) - actualCy), kotlin.math.abs((oy + vDelta) - actualCy)).toDouble()
                    val chordHalfW = kotlin.math.sqrt((rOverInterior * rOverInterior - maxAbsDy * maxAbsDy).coerceAtLeast(1.0))
                    val rimMarginPx = if (inIconBand) max(8, (w * 0.0080f).roundToInt()) else max(5, (w * 0.0050f).roundToInt())
                    val safeOuterDx = (chordHalfW - rimMarginPx).toInt()
                    val minSafeDx = if (inIconBand) iconSafeFlankDx else max(4, (w * 0.0045f).roundToInt())
                    if (safeOuterDx >= minSafeDx + 2) {
                        val safeInnerDx = if (inIconBand) {
                            max(minSafeDx, safeOuterDx - max(5, (w * 0.0050f).roundToInt()))
                        } else {
                            max(minSafeDx, safeOuterDx / 2)
                        }
                        val xOffs = intArrayOf(-safeOuterDx, -safeInnerDx, safeInnerDx, safeOuterDx)
                        val yU = (oy - vDelta).coerceIn(0, h - 1)
                        val yM = oy.coerceIn(0, h - 1)
                        val yD = (oy + vDelta).coerceIn(0, h - 1)

                        var rUp = 0.0; var gUp = 0.0; var bUp = 0.0; var lUpL = 0.0; var lUpR = 0.0
                        var rMid = 0.0; var gMid = 0.0; var bMid = 0.0; var sMid = 0.0
                        var rDn = 0.0; var gDn = 0.0; var bDn = 0.0; var lDnL = 0.0; var lDnR = 0.0
                        var hasWhiteIconBleed = false
                        for (dx in xOffs) {
                            val px = (actualCx + dx).coerceIn(0, w - 1)
                            val cU = pxAt(px, yU)
                            val cM = pxAt(px, yM)
                            val cD = pxAt(px, yD)
                            val ru = Color.red(cU); val gu = Color.green(cU); val bu = Color.blue(cU)
                            val rm = Color.red(cM); val gm = Color.green(cM); val bm = Color.blue(cM)
                            val rd = Color.red(cD); val gd = Color.green(cD); val bd = Color.blue(cD)
                            val lu = 0.299 * ru + 0.587 * gu + 0.114 * bu
                            val ld = 0.299 * rd + 0.587 * gd + 0.114 * bd
                            val su = (max(ru, max(gu, bu)) - min(ru, min(gu, bu))).toDouble()
                            val sd = (max(rd, max(gd, bd)) - min(rd, min(gd, bd))).toDouble()
                            val sm = (max(rm, max(gm, bm)) - min(rm, min(gm, bm))).toDouble()
                            // Only reject pure-white icon bleed inside the center icon band
                            if (inIconBand && ((lu >= 210.0 && su <= 28.0) || (ld >= 210.0 && sd <= 28.0))) {
                                hasWhiteIconBleed = true
                            }
                            rUp += ru; gUp += gu; bUp += bu
                            rMid += rm; gMid += gm; bMid += bm; sMid += sm
                            rDn += rd; gDn += gd; bDn += bd
                            if (dx < 0) {
                                lUpL += lu
                                lDnL += ld
                            } else {
                                lUpR += lu
                                lDnR += ld
                            }
                        }
                        if (!hasWhiteIconBleed) {
                            val n = xOffs.size.toDouble()
                            rUp /= n; gUp /= n; bUp /= n
                            rMid /= n; gMid /= n; bMid /= n; sMid /= n
                            rDn /= n; gDn /= n; bDn /= n
                            lUpL *= 0.5; lUpR *= 0.5; lDnL *= 0.5; lDnR *= 0.5

                            val lumaUp = 0.299 * rUp + 0.587 * gUp + 0.114 * bUp
                            val lumaMid = 0.299 * rMid + 0.587 * gMid + 0.114 * bMid
                            val lumaDn = 0.299 * rDn + 0.587 * gDn + 0.114 * bDn
                            val satUp = max(rUp, max(gUp, bUp)) - min(rUp, min(gUp, bUp))
                            val satDn = max(rDn, max(gDn, bDn)) - min(rDn, min(gDn, bDn))

                            val matchesRefBands = if (inIconBand && topRefN > 0 && botRefN > 0) {
                                kotlin.math.abs(lumaUp - topRefLuma) <= 22.0 &&
                                    kotlin.math.abs(lumaDn - botRefLuma) <= 22.0
                            } else {
                                true
                            }

                            val bothAreColoredLiquid = lumaUp in 68.0..215.0 &&
                                lumaDn in 60.0..205.0 &&
                                ((satUp >= 16.0 && satDn >= 20.0) ||
                                    (lumaUp >= 115.0 && lumaDn >= 95.0 && isLowerQuarterEarlyFilled))
                            val isSymmetric = kotlin.math.abs(lUpL - lUpR) <= 24.0 && kotlin.math.abs(lDnL - lDnR) <= 24.0
                            val lumaDrop = lumaUp - lumaDn
                            val satGain = satDn - satUp
                            val rgbDiff = kotlin.math.abs(rUp - rDn) + kotlin.math.abs(gUp - gDn) + kotlin.math.abs(bUp - bDn)
                            val meniscusRidge = max(0.0, lumaMid - max(lumaUp, lumaDn))
                            val hasWhiteMeniscus = lumaMid >= 152.0 && sMid <= 95.0 && meniscusRidge >= 8.0
                            val minFlankDrop = if (inIconBand) 9.0 else 6.0
                            val minLumaDrop = if (inIconBand) 11.0 else 7.5
                            val minRgbDiff = if (inIconBand) 24.0 else 17.0
                            val bothFlanksDrop = (lUpL - lDnL >= minFlankDrop) && (lUpR - lDnR >= minFlankDrop)
                            val passesStep = (bothFlanksDrop && lumaDrop >= minLumaDrop && rgbDiff >= minRgbDiff) ||
                                (hasWhiteMeniscus && (lumaDrop >= 4.0 || satGain >= 12.0) && rgbDiff >= 14.0 && (lUpL - lDnL >= 3.0) && (lUpR - lDnR >= 3.0))

                            if (matchesRefBands && bothAreColoredLiquid && isSymmetric && passesStep) {
                                val midTarget = 0.5 * (lumaUp + lumaDn)
                                val midCenterBonus = max(0.0, 12.0 - kotlin.math.abs(lumaMid - midTarget) * 0.5)
                                val iconBandPenalty = if (inIconBand) 0.82 else 1.0
                                val score = (max(0.0, lumaDrop) * 2.0 + max(0.0, satGain) * 0.5 + rgbDiff * 0.8 + midCenterBonus + (if (hasWhiteMeniscus) meniscusRidge * 1.8 else 0.0)) * iconBandPenalty
                                if (score > bestOverScore) {
                                    bestOverScore = score
                                    bestOverY = oy
                                }
                            }
                        }
                    }
                }
                oy += stepY
            }
            if (bestOverY != -1) {
                val overPct = (((yBotOverUv - bestOverY) * 100.0) / overUvSpan).roundToInt().coerceIn(1, 99)
                if (btnSlotKey in 0..5 && overPct in 12..68 && topRefN > 0 && botRefN > 0 && topBotLumaDiff >= 7.0) {
                    val prev1 = firstFillTopCapLuma[btnSlotKey]
                    val prev2 = secondFillBotCapLuma[btnSlotKey]
                    firstFillTopCapLuma[btnSlotKey] = if (prev1 < 0.0) topRefLuma else (prev1 * 0.65 + topRefLuma * 0.35)
                    secondFillBotCapLuma[btnSlotKey] = if (prev2 < 0.0) botRefLuma else (prev2 * 0.65 + botRefLuma * 0.35)
                }
                return if (hasSecondOuterCircle) {
                    200 + overPct
                } else {
                    100 + overPct
                }
            }
            if (hasSecondOuterCircle) {
                return 200
            }
            return 100
        }

        // 2. Primary Fill Layer (1..97%): Scan vertically from yTop to yBot using prescan empty-circle baseline
        //    v3.97: Widen icon exclusion height (`radiusY * 0.68`) so yD never grazes the top tip of the white center icon at 77..79%,
        //    require colored saturation below the meniscus, and verify lower-flank continuity below any candidate > 42% fill.
        val maxAllowedUnfilledLuma = if (prescanCircleCalibrated) {
            (emptyBaseLuma + 34.0).coerceIn(72.0, 98.0)
        } else {
            95.0
        }
        val maxAllowedUnfilledSat = if (prescanCircleCalibrated) {
            (emptyBaseSat + 45.0).coerceIn(48.0, 82.0)
        } else {
            80.0
        }
        val r1IconHalfH = (radiusY * 0.68).toInt().coerceAtLeast(20)
        val lowerContinuityY = (yBot - (span * 0.24).toInt()).coerceIn(yTop + 4, yBot - 4)
        var lowerFlankLuma = 0.0
        var lowerFlankSat = 0.0
        for (dx in intArrayOf(-flankDx1, flankDx1)) {
            val cLow = pxAt((actualCx + dx).coerceIn(0, w - 1), lowerContinuityY)
            val rl = Color.red(cLow); val gl = Color.green(cLow); val bl = Color.blue(cLow)
            lowerFlankLuma += (0.299 * rl + 0.587 * gl + 0.114 * bl) * 0.5
            lowerFlankSat += (max(rl, max(gl, bl)) - min(rl, min(gl, bl))) * 0.5
        }
        val isLowerQuarterFilled = (lowerFlankLuma in (emptyBaseLuma + 12.0).coerceAtLeast(62.0)..192.0 &&
            !(lowerFlankLuma >= 188.0 && lowerFlankSat <= 28.0)) ||
            lowerFlankSat > (emptyBaseSat + 10.0).coerceAtLeast(22.0)

        var bestY = -1
        var bestScore = 0.0
        var y = yTop + stepY * 2
        while (y <= yBot - stepY * 2) {
            val dyNorm = ((y - actualCy).toDouble() / radiusY).coerceIn(-0.96, 0.96)
            val chordHalfW = (halfSpanPx * kotlin.math.sqrt((1.0 - dyNorm * dyNorm).coerceAtLeast(0.06))).toInt()
            val maxInsideDx = (chordHalfW - (w * 0.0085f).toInt()).coerceAtLeast(6)
            val xOffsets = if (kotlin.math.abs(y - actualCy) <= r1IconHalfH) {
                val innerFlank = min(flankDx1, (maxInsideDx - 4).coerceAtLeast(10))
                val outerFlank = min(flankDx2, maxInsideDx.coerceAtLeast(innerFlank + 2))
                intArrayOf(-outerFlank, -innerFlank, innerFlank, outerFlank)
            } else {
                val d1 = min(capDx, max(3, maxInsideDx / 2))
                val d2 = min((w * 0.032f).toInt(), maxInsideDx)
                intArrayOf(-d2, -d1, d1, d2)
            }
            val yU1 = (y - stepY * 2).coerceIn(yTop + 2, yBot - 1)
            val yU2 = (y - stepY).coerceIn(yTop + 2, yBot - 1)
            val yM = y.coerceIn(yTop + 2, yBot - 2)
            val yD1 = (y + stepY).coerceIn(yTop + 2, yBot - 1)
            val yD2 = (y + stepY * 2).coerceIn(yTop + 2, yBot - 1)
            var rUp = 0.0; var gUp = 0.0; var bUp = 0.0
            var rMid = 0.0; var gMid = 0.0; var bMid = 0.0
            var rDn = 0.0; var gDn = 0.0; var bDn = 0.0
            var leftFlankDnLuma = 0.0; var rightFlankDnLuma = 0.0
            var leftFlankUpLuma = 0.0; var rightFlankUpLuma = 0.0
            var leftFlankMidLuma = 0.0; var rightFlankMidLuma = 0.0
            var leftCnt = 0; var rightCnt = 0
            for (dx in xOffsets) {
                val px = (actualCx + dx).coerceIn(0, w - 1)
                val cu1 = pxAt(px, yU1)
                val cu2 = pxAt(px, yU2)
                val cm = pxAt(px, yM)
                val cd1 = pxAt(px, yD1)
                val cd2 = pxAt(px, yD2)
                val ru = Color.red(cu1) + Color.red(cu2)
                val gu = Color.green(cu1) + Color.green(cu2)
                val bu = Color.blue(cu1) + Color.blue(cu2)
                val rm = Color.red(cm).toDouble()
                val gm = Color.green(cm).toDouble()
                val bm = Color.blue(cm).toDouble()
                val rd = Color.red(cd1) + Color.red(cd2)
                val gd = Color.green(cd1) + Color.green(cd2)
                val bd = Color.blue(cd1) + Color.blue(cd2)
                rUp += ru; gUp += gu; bUp += bu
                rMid += rm; gMid += gm; bMid += bm
                rDn += rd; gDn += gd; bDn += bd
                val lu = (0.299 * ru + 0.587 * gu + 0.114 * bu) * 0.5
                val lm = 0.299 * rm + 0.587 * gm + 0.114 * bm
                val ld = (0.299 * rd + 0.587 * gd + 0.114 * bd) * 0.5
                if (dx < 0) {
                    leftFlankUpLuma += lu
                    leftFlankMidLuma += lm
                    leftFlankDnLuma += ld
                    leftCnt++
                } else if (dx > 0) {
                    rightFlankUpLuma += lu
                    rightFlankMidLuma += lm
                    rightFlankDnLuma += ld
                    rightCnt++
                }
            }
            val denom = (xOffsets.size * 2).toDouble()
            val midDenom = xOffsets.size.toDouble().coerceAtLeast(1.0)
            rUp /= denom; gUp /= denom; bUp /= denom
            rMid /= midDenom; gMid /= midDenom; bMid /= midDenom
            rDn /= denom; gDn /= denom; bDn /= denom

            val lUp = if (leftCnt > 0) leftFlankUpLuma / leftCnt else 0.0
            val rUpFlank = if (rightCnt > 0) rightFlankUpLuma / rightCnt else 0.0
            val lMid = if (leftCnt > 0) leftFlankMidLuma / leftCnt else 0.0
            val rMidFlank = if (rightCnt > 0) rightFlankMidLuma / rightCnt else 0.0
            val lDn = if (leftCnt > 0) leftFlankDnLuma / leftCnt else 0.0
            val rDnFlank = if (rightCnt > 0) rightFlankDnLuma / rightCnt else 0.0

            // v4.06 / v4.10: Unilateral White Floor Spotlight Rejection & Normal-Type Silver-Grey Liquid Support:
            val leftSpotlightWashed = leftCnt > 0 && rightCnt > 0 &&
                (lUp >= 188.0 || lDn >= 195.0) &&
                rUpFlank <= maxAllowedUnfilledLuma + 10.0 &&
                rDnFlank in 52.0..186.0
            val rightSpotlightWashed = leftCnt > 0 && rightCnt > 0 &&
                (rUpFlank >= 188.0 || rDnFlank >= 195.0) &&
                lUp <= maxAllowedUnfilledLuma + 10.0 &&
                lDn in 52.0..186.0

            val lumaUp = when {
                leftSpotlightWashed -> rUpFlank
                rightSpotlightWashed -> lUp
                else -> 0.299 * rUp + 0.587 * gUp + 0.114 * bUp
            }
            val lumaMid = when {
                leftSpotlightWashed -> rMidFlank
                rightSpotlightWashed -> lMid
                else -> 0.299 * rMid + 0.587 * gMid + 0.114 * bMid
            }
            val lumaDn = when {
                leftSpotlightWashed -> rDnFlank
                rightSpotlightWashed -> lDn
                else -> 0.299 * rDn + 0.587 * gDn + 0.114 * bDn
            }
            val satUp = max(rUp, max(gUp, bUp)) - min(rUp, min(gUp, bUp))
            val satMid = max(rMid, max(gMid, bMid)) - min(rMid, min(gMid, bMid))
            val satDn = max(rDn, max(gDn, bDn)) - min(rDn, min(gDn, bDn))
            val rawGrad = kotlin.math.abs(rDn - rUp) + kotlin.math.abs(gDn - gUp) + kotlin.math.abs(bDn - bUp)
            val grad = when {
                leftSpotlightWashed || rightSpotlightWashed -> max(rawGrad, kotlin.math.abs(lumaDn - lumaUp) * 3.0)
                else -> rawGrad
            }
            // v4.10: Restore v4.07 horizontal flank symmetry tolerance (<= 44.0) so tall Pokémon legs/auras
            // behind one side of the semi-transparent button (e.g. Xerneas left leg behind Moonblast) never cause --% dropouts!
            val isHorizontallySymmetric = if (leftCnt > 0 && rightCnt > 0 && !leftSpotlightWashed && !rightSpotlightWashed) {
                kotlin.math.abs(lUp - rUpFlank) <= 44.0 && kotlin.math.abs(lDn - rDnFlank) <= 44.0
            } else true

            val candFillPct = (((yBot - y) * 100.0) / span).roundToInt()
            val passesContinuity = candFillPct <= 42 || isLowerQuarterFilled

            // Horizontal White/Light-Tinted Meniscus Bar Detector at yM:
            val hasHorizontalMeniscusBar = lumaMid >= lumaUp + 6.0 &&
                lumaMid >= lumaDn - 4.0 &&
                (leftSpotlightWashed || rightSpotlightWashed || kotlin.math.abs(lMid - rMidFlank) <= 22.0) &&
                !(lumaMid >= 205.0 && satMid <= 20.0 && kotlin.math.abs(lDn - rDnFlank) > 20.0)
            val meniscusBarBonus = if (hasHorizontalMeniscusBar) {
                val ridgeBoost = max(0.0, lumaMid - max(lumaUp, lumaDn)).coerceAtMost(14.0)
                14.0 + ridgeBoost * 0.7
            } else 0.0

            val isNotWhiteIconTip = !(lumaDn >= 195.0 && satDn <= 32.0)
            val isNotSpotlightBleedBelow = !(lumaDn >= 152.0 && satDn <= 40.0)
            val isUnfilledAbove = lumaUp in 16.0..(maxAllowedUnfilledLuma + 6.0) &&
                satUp < maxAllowedUnfilledSat &&
                (avgTopLuma <= maxAllowedUnfilledLuma + 14.0 || lumaUp <= maxAllowedUnfilledLuma)
            val isBottomCrescent = y >= yBot - (span * 0.18).toInt()
            val minGrad = if (isBottomCrescent) 18.0 else 24.0
            val isColoredLiquidBelow = ((lumaDn > lumaUp + 3.5 && satDn >= 18.0) ||
                (satDn > satUp + 6.0 && satDn >= 22.0) ||
                (grad >= 32.0 && lumaDn >= 34.0 && satDn >= 20.0)) &&
                isNotSpotlightBleedBelow
            // v4.10: Gate silver-grey liquid strictly on `allowSilverLiquid` (Normal/Steel/Rock moves only)
            // and require tight horizontal uniformity (<= 18.0) so angled arena floor spotlight beams on Xerneas
            // never fake a 59%..79% fill on Giga Impact!
            val isNormalSilverLiquidBelow = allowSilverLiquid &&
                lumaDn in max(106.0, emptyBaseLuma + 32.0)..148.0 &&
                satDn <= 28.0 &&
                lumaDn > lumaUp + 14.0 &&
                grad >= 28.0 &&
                kotlin.math.abs(lDn - rDnFlank) <= 18.0 &&
                kotlin.math.abs(lUp - rUpFlank) <= 18.0 &&
                (isLowerQuarterFilled || isBottomCrescent)
            val isFilledBelow = isNotWhiteIconTip && (isColoredLiquidBelow || isNormalSilverLiquidBelow)
            val totalCandidateScore = grad + meniscusBarBonus
            if (passesContinuity && isHorizontallySymmetric && isUnfilledAbove && isFilledBelow && grad >= minGrad && totalCandidateScore > bestScore) {
                bestScore = totalCandidateScore
                bestY = y
            }
            y += stepY
        }

        if (bestY != -1) {
            return (((yBot - bestY) * 100.0) / span).roundToInt().coerceIn(1, 97)
        }

        // 3. Explicit 0% Empty Baseline Check (v4.06: Requires dark-grey circular perimeter border verification
        //    so rectangular white text like "NOT NOW" at (0.50w, 0.8932h) or overlay labels never return 0%!)
        var emptyLumaSum = 0.0
        var emptySatSum = 0.0
        var emptySamples = 0
        for (dy in intArrayOf(-span / 4, 0, span / 4)) {
            val py = (actualCy + dy).coerceIn(yTop + 4, yBot - 4)
            for (dx in intArrayOf(-flankDx1, flankDx1)) {
                val px = (actualCx + dx).coerceIn(0, w - 1)
                val c = pxAt(px, py)
                val r = Color.red(c)
                val g = Color.green(c)
                val b = Color.blue(c)
                emptyLumaSum += 0.299 * r + 0.587 * g + 0.114 * b
                emptySatSum += (max(r, max(g, b)) - min(r, min(g, b))).toDouble()
                emptySamples++
            }
        }
        if (emptySamples > 0) {
            val avgEmptyLuma = emptyLumaSum / emptySamples
            val avgEmptySat = emptySatSum / emptySamples
            if (avgEmptyLuma in 16.0..(maxAllowedUnfilledLuma + 10.0) &&
                avgEmptySat < (maxAllowedUnfilledSat + 8.0) &&
                maxCenterIconLuma >= 150.0 &&
                whiteRingArcs < 5
            ) {
                val rBorderIn = w * 0.0735
                val rBorderOut = w * 0.0850
                val borderDirs = arrayOf(
                    Pair(0.0, -1.0),
                    Pair(-0.707, -0.707),
                    Pair(0.707, -0.707),
                    Pair(-1.0, 0.0),
                    Pair(1.0, 0.0),
                    Pair(-0.866, -0.50),
                    Pair(0.866, -0.50)
                )
                var darkGreyBorderArcs = 0
                for ((ux, uy) in borderDirs) {
                    val xIn = (actualCx + ux * rBorderIn).roundToInt().coerceIn(0, w - 1)
                    val yIn = (actualCy + uy * rBorderIn).roundToInt().coerceIn(0, h - 1)
                    val xOut = (actualCx + ux * rBorderOut).roundToInt().coerceIn(0, w - 1)
                    val yOut = (actualCy + uy * rBorderOut).roundToInt().coerceIn(0, h - 1)
                    val cIn = pxAt(xIn, yIn)
                    val cOut = pxAt(xOut, yOut)
                    val rIn = Color.red(cIn); val gIn = Color.green(cIn); val bIn = Color.blue(cIn)
                    val rOut = Color.red(cOut); val gOut = Color.green(cOut); val bOut = Color.blue(cOut)
                    val lIn = 0.299 * rIn + 0.587 * gIn + 0.114 * bIn
                    val sIn = (max(rIn, max(gIn, bIn)) - min(rIn, min(gIn, bIn))).toDouble()
                    val lOut = 0.299 * rOut + 0.587 * gOut + 0.114 * bOut
                    val rimContrast = kotlin.math.abs(lOut - lIn)
                    if (lIn in 28.0..92.0 && sIn <= 32.0 && lOut < 185.0 && rimContrast >= 5.0) {
                        darkGreyBorderArcs++
                    }
                }
                if (darkGreyBorderArcs >= 5) {
                    return 0
                }
            }
        }
        -1
    } catch (_: Exception) {
        -1
    }
}

internal fun OverlayService.computeExpectedCirclePctForEnergy(energy: Int, moveCost: Int): Pair<Int, Boolean> {
    val c = moveCost.coerceIn(35, 100)
    val e = energy.coerceIn(0, 100)
    return when {
        e <= 0 -> 0 to false
        e < c -> ((e * 100.0) / c.toDouble()).roundToInt().coerceIn(1, 99) to false
        e <= 2 * c -> (100 + (((e - c) * 100.0) / c.toDouble()).roundToInt().coerceIn(0, 99)) to false
        else -> (200 + (((e - 2 * c) * 100.0) / c.toDouble()).roundToInt().coerceIn(0, 100)) to true
    }
}

internal fun OverlayService.scorePostThrowCircleFit(
    leftFillPct: Int,
    rightFillPct: Int,
    cost1: Int,
    cost2: Int,
    hasSecondMove: Boolean,
    candidateEnergy: Int
): Double {
    val c1 = cost1.coerceIn(35, 100)
    val c2 = if (hasSecondMove && cost2 > 0) cost2.coerceIn(35, 100) else c1
    var errSum = 0.0
    var count = 0
    if (leftFillPct in 0..300) {
        val (expLeftPct, _) = computeExpectedCirclePctForEnergy(candidateEnergy, c1)
        val errDirect = kotlin.math.abs(leftFillPct - expLeftPct) * (c1 / 100.0)
        errSum += errDirect
        count++
    }
    if (hasSecondMove && rightFillPct in 0..300 && cost2 > 0) {
        val (expRightPct, _) = computeExpectedCirclePctForEnergy(candidateEnergy, c2)
        val errDirect = kotlin.math.abs(rightFillPct - expRightPct) * (c2 / 100.0)
        errSum += errDirect
        count++
    }
    return if (count > 0) errSum / count.toDouble() else 999.0
}

/**
 * v3.99: Pure Visual 3-Ring Single-Bar Energy Solver (`0..100E`, Zero Assumed Energy Gains):
 * - Keys STRICTLY off the single slower (higher-cost) charge move bar (`debouncedSlowestPct` in `0..300%`, `slowestMoveCost`).
 * - Removes all assumed / timer-based / fast-move cadence energy stepping.
 * - Maps the three visual fill tiers directly:
 *   1. 1st Fill (`0..99%`, dark-grey circle border): `round((pct * slowCost) / 100.0)` (`0 .. slowCost - 1`)
 *   2. 2nd Fill (`100..199%`, circle border filled in white): `slowCost + round(((pct - 100) * slowCost) / 100.0)` (`slowCost .. min(100, 2 * slowCost)`)
 *   3. 3rd Fill (`200..300%`, second outer circle outside the circle border): `2 * slowCost + round(((pct - 200) * slowCost) / 100.0)` (`2 * slowCost .. 100`)
 */
internal fun OverlayService.resolveSub50AndMultiRoundEnergy(
    slotIdx: Int,
    slowestIsRight: Boolean,
    slowestMoveCost: Int,
    fasterMoveCost: Int,
    hasSecondUserMove: Boolean,
    debouncedSlowestPct: Int,
    debouncedFasterPct: Int,
    curE: Int,
    userFastEnergy: Int,
    userMoveDurationMs: Long,
    nowMs: Long,
    canAdvanceMonotonically: Boolean,
    primaryContrastRank: Int = 9,
    secondaryContrastRank: Int = 9
): Int {
    val slowCost = slowestMoveCost.coerceIn(35, 100)
    val fastCost = fasterMoveCost.coerceIn(35, 100)
    val clampedCurE = curE.coerceIn(0, 100)
    // v6.23: Eliminate off-grid +4E jump allowance (which clamped 3E + 18E + 4E = 25E instead of 21E = 3 + 2*9E)
    // and enforce a single-move step cap when within 1 fast move duration of the last confirmed fast move.
    val isSteadySingleMoveWindow = clampedCurE > 0 &&
        lastConfirmedPlayerFastMoveMs > 0L &&
        (nowMs - lastConfirmedPlayerFastMoveMs) in 1L..(userMoveDurationMs + 450L)
    val maxFastStep = if (isSteadySingleMoveWindow) {
        userFastEnergy
    } else {
        max(14, userFastEnergy * 2)
    }
    val maxAllowedSingleJumpE = if (clampedCurE > 0) {
        (clampedCurE + maxFastStep).coerceAtMost(100)
    } else if (playerSlotTurnsOnField[slotIdx] <= 4) {
        max(22, userFastEnergy * 3).coerceAtMost(100)
    } else {
        100
    }

    // v4.06 / v4.08 / v6.23: Compute dual-circle cross-check energy from the secondary charge move circle (`fastCost`),
    // applying a -3% meniscus/bottom-chord geometry offset across intermediate 1st-round fills (22..84%).
    val fasterResolvedE: Int = if (hasSecondUserMove && debouncedFasterPct in 0..300) {
        when (debouncedFasterPct) {
            in 0..99 -> {
                val adjFasterPct = if (debouncedFasterPct in 22..84) (debouncedFasterPct - 3).coerceAtLeast(1) else debouncedFasterPct
                val f1Raw = (((adjFasterPct * fastCost) / 100.0).roundToInt()).coerceIn(0, fastCost - 1)
                snapPlayerEnergyToValidStep(
                    slotIdx = slotIdx,
                    rawEnergy = f1Raw,
                    fastMoveEnergy = userFastEnergy,
                    minBound = 0,
                    maxBound = fastCost - 1
                )
            }
            in 100..199 -> {
                if (debouncedFasterPct > peakFastestSecondFillPct[slotIdx]) {
                    peakFastestSecondFillPct[slotIdx] = debouncedFasterPct
                }
                val f2Max = min(100, 2 * fastCost)
                val adjFasterOverPct = OverlayService.adjustSecondFillOverPctStatic(debouncedFasterPct - 100)
                val f2Raw = (fastCost + ((adjFasterOverPct * fastCost) / 100.0).roundToInt()).coerceIn(fastCost, f2Max)
                snapPlayerEnergyToValidStep(
                    slotIdx = slotIdx,
                    rawEnergy = f2Raw,
                    fastMoveEnergy = userFastEnergy,
                    minBound = fastCost,
                    maxBound = f2Max
                )
            }
            else -> {
                val f3Floor = min(100, 2 * fastCost)
                fasterMeterInThirdFill[slotIdx] = fastCost < 50
                val f3Raw = (2 * fastCost + (((debouncedFasterPct - 200) * fastCost) / 100.0).roundToInt()).coerceIn(f3Floor, 100)
                snapPlayerEnergyToValidStep(
                    slotIdx = slotIdx,
                    rawEnergy = f3Raw,
                    fastMoveEnergy = userFastEnergy,
                    minBound = f3Floor,
                    maxBound = 100
                )
            }
        }
    } else -1

    // v4.09 / v4.10: Dual-Circle Physical White-Ring Bounds & Contrast-Gated Cross-Check:
    // A circle's <100% dark-grey border (`debouncedFasterPct in 0..94`) is an upper bound (`energy <= fastCost - 1`),
    // and a >=100% white border (`debouncedFasterPct >= 100`) is a lower bound (`energy >= fastCost`).
    // However, a lower-contrast secondary circle (`secondaryContrastRank > primaryContrastRank`, e.g. Normal Giga Impact #17
    // vs Fairy Moonblast #3) can NEVER drive energy upward when the primary circle is temporarily -1!
    val secondaryCanOverridePrimary = secondaryContrastRank <= primaryContrastRank
    val physicalMaxFromSecondary = if (hasSecondUserMove && debouncedFasterPct in 0..94) {
        (fastCost - 1).coerceAtLeast(0)
    } else {
        100
    }
    val physicalMinFromSecondary = if (hasSecondUserMove && debouncedFasterPct >= 100) {
        fastCost.coerceAtMost(100)
    } else {
        0
    }

    if (hasSecondUserMove && fastCost < slowCost && fasterResolvedE >= 0 && debouncedFasterPct in 1..94) {
        val expectedSlowPct = ((debouncedFasterPct * fastCost).toDouble() / slowCost.toDouble()).roundToInt()
        val primaryRawClaimE = if (debouncedSlowestPct in 0..300) ((debouncedSlowestPct * slowCost) / 100.0).roundToInt() else -1
        val primaryViolatesSecondaryDarkBorder = primaryRawClaimE >= fastCost || debouncedSlowestPct >= 100
        if (primaryViolatesSecondaryDarkBorder ||
            (secondaryCanOverridePrimary && (debouncedSlowestPct !in 0..300 || debouncedSlowestPct > expectedSlowPct + 14))
        ) {
            val clampedFast = min(fasterResolvedE, maxAllowedSingleJumpE).coerceIn(0, physicalMaxFromSecondary)
            return if (secondaryCanOverridePrimary) clampedFast else min(clampedCurE, physicalMaxFromSecondary)
        }
    }

    if (debouncedSlowestPct !in 0..300) {
        slowestUnDebouncedFrames[slotIdx] = (slowestUnDebouncedFrames[slotIdx] + 1).coerceAtMost(30)
        val secondaryCanStepWhenPrimaryMissing = secondaryCanOverridePrimary ||
            secondaryContrastRank <= 10 ||
            (secondaryContrastRank <= 14 && slowestUnDebouncedFrames[slotIdx] >= 4)
        if (secondaryCanStepWhenPrimaryMissing && fasterResolvedE >= 0) {
            val clampedFast = min(fasterResolvedE, maxAllowedSingleJumpE).coerceIn(physicalMinFromSecondary, physicalMaxFromSecondary)
            if (clampedFast >= 100) playerSlotEnergyAnchor[slotIdx] = 100
            return clampedFast
        }
        return clampedCurE
    }
    slowestUnDebouncedFrames[slotIdx] = 0

    if (debouncedSlowestPct in 0..99) {
        slowestMeterInThirdFill[slotIdx] = false
        fasterMeterInThirdFill[slotIdx] = false
        peakSecondFillPct[slotIdx] = 0
        peakFastestSecondFillPct[slotIdx] = 0
        leftMeterFilledTwiceLatched[slotIdx] = false
        rightMeterFilledTwiceLatched[slotIdx] = false
        val r1MaxAllowed = min(slowCost - 1, physicalMaxFromSecondary).coerceAtLeast(0)
        val r1MinAllowed = physicalMinFromSecondary.coerceAtMost(r1MaxAllowed)
        val adjSlowestPct = if (debouncedSlowestPct in 22..84) (debouncedSlowestPct - 3).coerceAtLeast(1) else debouncedSlowestPct
        val r1RawE = (((adjSlowestPct * slowCost) / 100.0).roundToInt()).coerceIn(r1MinAllowed, r1MaxAllowed)
        val r1SnappedE = snapPlayerEnergyToValidStep(
            slotIdx = slotIdx,
            rawEnergy = r1RawE,
            fastMoveEnergy = userFastEnergy,
            minBound = r1MinAllowed,
            maxBound = r1MaxAllowed
        )
        val resolvedE = if (secondaryCanOverridePrimary && fasterResolvedE > r1SnappedE && (r1SnappedE + userFastEnergy) <= fasterResolvedE) {
            fasterResolvedE
        } else {
            r1SnappedE
        }
        val maxR1Bound = if (secondaryCanOverridePrimary) {
            min(physicalMaxFromSecondary, max(slowCost - 1, fasterResolvedE.coerceAtMost(100)))
        } else {
            r1MaxAllowed
        }
        return min(resolvedE, maxAllowedSingleJumpE).coerceIn(r1MinAllowed, maxR1Bound.coerceAtLeast(r1MinAllowed))
    }

    if (debouncedSlowestPct in 100..199) {
        slowestMeterInThirdFill[slotIdx] = false
        if (debouncedSlowestPct > peakSecondFillPct[slotIdx]) {
            peakSecondFillPct[slotIdx] = debouncedSlowestPct
        }
        // Enforce physicalMaxFromSecondary (e.g. Xerneas Moonblast 50E in 2nd Fill capped at <= 79E when Giga Impact 80E has no white ring!)
        val r2Max = min(min(100, 2 * slowCost), physicalMaxFromSecondary).coerceAtLeast(slowCost)
        val r2Min = max(slowCost, physicalMinFromSecondary).coerceAtMost(r2Max)
        val adjSlowestOverPct = OverlayService.adjustSecondFillOverPctStatic(debouncedSlowestPct - 100)
        val r2RawE = (slowCost + ((adjSlowestOverPct * slowCost) / 100.0).roundToInt()).coerceIn(r2Min, r2Max)
        val r2SnappedE = snapPlayerEnergyToValidStep(
            slotIdx = slotIdx,
            rawEnergy = r2RawE,
            fastMoveEnergy = userFastEnergy,
            minBound = r2Min,
            maxBound = r2Max
        )
        val resolvedR2 = if (secondaryCanOverridePrimary && fasterResolvedE > r2SnappedE && (r2SnappedE + userFastEnergy) <= fasterResolvedE) {
            fasterResolvedE.coerceAtMost(r2Max)
        } else {
            r2SnappedE
        }
        val clampedR2 = min(resolvedR2, maxAllowedSingleJumpE).coerceIn(r2Min, r2Max)
        if (clampedR2 >= 100) playerSlotEnergyAnchor[slotIdx] = 100
        return clampedR2
    }

    // debouncedSlowestPct in 200..300 (3rd Fill: second concentric outer circle detected outside main white circle)
    val r3Max = physicalMaxFromSecondary.coerceIn(slowCost, 100)
    val r3Floor = min(min(100, 2 * slowCost), r3Max)
    slowestMeterInThirdFill[slotIdx] = slowCost < 50
    if (slowestIsRight) rightMeterFilledTwiceLatched[slotIdx] = true else leftMeterFilledTwiceLatched[slotIdx] = true
    if (debouncedSlowestPct > peakSecondFillPct[slotIdx]) {
        peakSecondFillPct[slotIdx] = debouncedSlowestPct
    }
    val r3RawE = (2 * slowCost + (((debouncedSlowestPct - 200) * slowCost) / 100.0).roundToInt()).coerceIn(r3Floor, r3Max)
    val r3SnappedE = snapPlayerEnergyToValidStep(
        slotIdx = slotIdx,
        rawEnergy = r3RawE,
        fastMoveEnergy = userFastEnergy,
        minBound = r3Floor,
        maxBound = r3Max
    )
    val clampedR3 = min(r3SnappedE, maxAllowedSingleJumpE).coerceIn(r3Floor, r3Max)
    if (clampedR3 >= 100) playerSlotEnergyAnchor[slotIdx] = 100
    return clampedR3
}

/**
 * v3.99 / v4.00: Pure Visual 3-Ring Single-Bar Post-Throw Energy & Round Resync Solver + Post-Throw Discharge Anchor Snap:
 * Reads post-throw energy directly from the slower charge move bar (`0..99%`, `100..199%`, `200..300%`)
 * and snaps to the nearest valid fast-move increment (`expectedPostEnergy + k * userFastEnergy`).
 */
internal fun OverlayService.resolvePostThrowCircleEnergyAndResyncRound(
    slotIdx: Int,
    slowestIsRight: Boolean,
    slowestMoveCost: Int,
    fasterMoveCost: Int,
    hasSecondUserMove: Boolean,
    debouncedSlowestPct: Int,
    debouncedFasterPct: Int,
    expectedPostEnergy: Int,
    userFastEnergy: Int,
    nowMs: Long
): Int {
    val slowCost = slowestMoveCost.coerceIn(35, 100)
    val fastCost = fasterMoveCost.coerceIn(35, 100)
    val dischargeAnchor = expectedPostEnergy.coerceIn(0, 100)
    playerSlotEnergyAnchor[slotIdx] = dischargeAnchor

    val rawCirclePostE = when {
        debouncedSlowestPct in 0..99 -> {
            val rawE = (((debouncedSlowestPct * slowCost) / 100.0).roundToInt()).coerceIn(0, slowCost - 1)
            snapPlayerEnergyToValidStep(slotIdx, rawE, userFastEnergy, 0, slowCost - 1)
        }
        debouncedSlowestPct in 100..199 -> {
            val r2Max = min(100, 2 * slowCost)
            val rawE = (slowCost + (((debouncedSlowestPct - 100) * slowCost) / 100.0).roundToInt()).coerceIn(slowCost, r2Max)
            snapPlayerEnergyToValidStep(slotIdx, rawE, userFastEnergy, slowCost, r2Max)
        }
        debouncedSlowestPct in 200..300 -> {
            val r3Floor = min(100, 2 * slowCost)
            val rawE = (2 * slowCost + (((debouncedSlowestPct - 200) * slowCost) / 100.0).roundToInt()).coerceIn(r3Floor, 100)
            snapPlayerEnergyToValidStep(slotIdx, rawE, userFastEnergy, r3Floor, 100)
        }
        else -> dischargeAnchor
    }

    // v5.12: Lock post-throw residual energy to `dischargeAnchor` so circle transition over-reads coming out of
    // a charged move cutscene can never inflate residual energy or synthesize phantom post-cutscene fast moves.
    val finalPostE = if (rawCirclePostE <= dischargeAnchor) {
        dischargeAnchor
    } else {
        dischargeAnchor
    }.coerceIn(0, 100)
    playerSlotEnergyAnchor[slotIdx] = finalPostE
    resetSlotEnergyTracking(
        slotIdx = slotIdx,
        initialEnergy = finalPostE,
        cost1 = if (slowestIsRight) fastCost else slowCost,
        cost2 = if (slowestIsRight) slowCost else fastCost,
        clearThirdFillLatches = finalPostE < 2 * slowCost
    )
    if (debouncedSlowestPct in 101..300) {
        peakSecondFillPct[slotIdx] = max(peakSecondFillPct[slotIdx], debouncedSlowestPct)
    }
    confirmedSlowestFillPct[slotIdx] = debouncedSlowestPct
    if (debouncedFasterPct in 0..300) confirmedFastestFillPct[slotIdx] = debouncedFasterPct
    return finalPostE
}

/**
 * v5.12 / v5.13: Retroactively syncs the most recent unshielded `CHARGED_ATTACK` event when a `FAINT` occurs
 * within 16.0 seconds of the charged attack (eliminating `UNEXPECTED_HP_DELTA` & `SHIELD_DESYNC` when
 * the defender faints and their HP bar disappears before settling at 0%, including match-ending KOs).
 */
internal fun OverlayService.syncRecentUnshieldedChargedAttackOnFaint(faintedActor: String, eventElapsedSec: Double) {
    val expectedAttacker = if (faintedActor == "opp") "user" else "opp"
    val lastChargeIdx = battleTimelineEvents.indexOfLast {
        it.type == "CHARGED_ATTACK" && it.actor == expectedAttacker
    }
    fun clearProvisionalShieldForDefender(defActor: String, chargeElapsedSec: Double, autoDec: Boolean) {
        if (autoDec) {
            if (defActor == "user") {
                playerShieldsRemaining = (playerShieldsRemaining + 1).coerceIn(0, 2)
                lastPlayerShieldDecrementChargeStartMs = 0L
                lastPlayerShieldDecrementWallMs = 0L
            } else {
                oppShieldsRemaining = (oppShieldsRemaining + 1).coerceIn(0, 2)
                lastOppShieldDecrementChargeStartMs = 0L
                lastOppShieldDecrementWallMs = 0L
            }
            val spShieldIdx = battleTimelineEvents.indexOfLast {
                it.type.equals("SHIELD", ignoreCase = true) &&
                    it.actor.equals(defActor, ignoreCase = true) &&
                    kotlin.math.abs(it.t - chargeElapsedSec) <= 1.5
            }
            if (spShieldIdx >= 0) battleTimelineEvents.removeAt(spShieldIdx)
        }
        if (defActor == "user") {
            lastOppChargedWasProvisionalShield = false
            lastOppChargedAutoDecrementedShield = false
        } else {
            lastUserChargedWasProvisionalShield = false
            lastUserChargedAutoDecrementedShield = false
        }
    }
    if (lastChargeIdx >= 0) {
        val ev = battleTimelineEvents[lastChargeIdx]
        val dt = (eventElapsedSec - ev.t).coerceAtLeast(0.0)
        if (dt <= 35.0 && ev.shielded == true) {
            if (faintedActor == "user" && lastOppChargedWasProvisionalShield) {
                clearProvisionalShieldForDefender("user", ev.t, lastOppChargedAutoDecrementedShield)
            } else if (faintedActor == "opp" && lastUserChargedWasProvisionalShield) {
                clearProvisionalShieldForDefender("opp", ev.t, lastUserChargedAutoDecrementedShield)
            }
        }
    }
    syncRecentUnshieldedChargedAttackOnFaintInList(
        events = battleTimelineEvents,
        faintedActor = faintedActor,
        eventElapsedSec = eventElapsedSec,
        userHpList = playerSlotHpPct.toList(),
        oppHpList = oppSlotHpPct.toList(),
        userShieldsRemaining = playerShieldsRemaining,
        oppShieldsRemaining = oppShieldsRemaining
    )
}

internal fun OverlayService.syncRecentUnshieldedChargedAttackOnFaintInList(
    events: MutableList<BattleTimelineEvent>,
    faintedActor: String,
    eventElapsedSec: Double,
    userHpList: List<Int>? = null,
    oppHpList: List<Int>? = null,
    userShieldsRemaining: Int? = null,
    oppShieldsRemaining: Int? = null
) {
    val expectedAttacker = if (faintedActor == "opp") "user" else "opp"
    val lastChargeIdx = events.indexOfLast {
        it.type == "CHARGED_ATTACK" && it.actor == expectedAttacker
    }
    if (lastChargeIdx < 0) return
    val ev = events[lastChargeIdx]
    val dt = (eventElapsedSec - ev.t).coerceAtLeast(0.0)
    // v6.02 / v7.93: Extended from 16.0s -> 25.0s -> 35.0s so slow post-faint switch / victory-screen fades still sync 0% HP after an unshielded KO charged move
    if (dt > 35.0) return
    val wasExplicitlyShielded = if (faintedActor == "opp") {
        events.drop(lastChargeIdx + 1).any { it.type == "SHIELD" && it.actor == "opp" }
    } else {
        events.drop(lastChargeIdx + 1).any { it.type == "SHIELD" && it.actor == "user" }
    }
    if (wasExplicitlyShielded) return
    val hpBefore = (ev.hpBeforePct ?: 100).coerceIn(1, 100)
    if ((ev.hpAfterPct ?: 0) > 0 || ev.shielded == true) {
        events[lastChargeIdx] = ev.copy(
            shielded = false,
            pokemonShielded = null,
            hpAfterPct = 0,
            hpDeltaPct = hpBefore,
            userSlotHpPct = userHpList ?: ev.userSlotHpPct,
            oppSlotHpPct = oppHpList ?: ev.oppSlotHpPct,
            userShieldsRemaining = userShieldsRemaining ?: ev.userShieldsRemaining,
            oppShieldsRemaining = oppShieldsRemaining ?: ev.oppShieldsRemaining
        )
    }
}

internal fun OverlayService.computeAuthoritativeCircleEnergy(
    leftFillPct: Int,
    rightFillPct: Int,
    cost1: Int,
    cost2: Int,
    hasSecondMove: Boolean,
    leftInThirdFill: Boolean = false,
    rightInThirdFill: Boolean = false,
    move1Name: String = "",
    move2Name: String = "",
    fallbackSpeciesType: String = "normal"
): Int {
    val validLeft = leftFillPct in 0..300
    val validRight = hasSecondMove && rightFillPct in 0..300 && cost2 > 0
    if (!validLeft && !validRight) return -1

    val c1 = cost1.coerceIn(35, 100)
    val c2 = if (validRight) cost2.coerceIn(35, 100) else c1
    val rightIsPrimaryMove = validRight && shouldSelectRightCircleAsPrimary(
        move1Name = move1Name,
        move1Cost = c1,
        move2Name = move2Name,
        move2Cost = c2,
        hasSecondMove = validRight,
        fallbackSpeciesType = fallbackSpeciesType
    )

    val chosenPct = if (rightIsPrimaryMove) rightFillPct else if (validLeft) leftFillPct else rightFillPct
    val chosenCost = if (rightIsPrimaryMove) c2 else if (validLeft) c1 else c2

    return when {
        chosenPct <= 0 -> 0
        chosenPct in 1..99 -> (((chosenPct * chosenCost) / 100.0).roundToInt()).coerceIn(0, chosenCost - 1)
        chosenPct in 100..199 -> (chosenCost + (((chosenPct - 100) * chosenCost) / 100.0).roundToInt()).coerceIn(chosenCost, min(100, 2 * chosenCost))
        else -> (2 * chosenCost + (((chosenPct - 200) * chosenCost) / 100.0).roundToInt()).coerceIn(min(100, 2 * chosenCost), 100)
    }
}

internal fun OverlayService.detectFloatingHpBarPct(
    screen: Bitmap,
    searchRect: Rect,
    fullScreenWidth: Int,
    isOpponent: Boolean = true,
    postCutsceneDefenderZoom: Boolean = false
): Int {
    if (isOpponent) {
        sampledOppHasPendingDmg = false
        sampledOppPendingDmgPct = 0
        sampledOppHpLeftX = -1
        sampledOppHpRightX = -1
    } else {
        sampledPlayerHasPendingDmg = false
        sampledPlayerPendingDmgPct = 0
        sampledPlayerHpLeftX = -1
        sampledPlayerHpRightX = -1
    }
    return try {
        val left = searchRect.left.coerceIn(0, screen.width - 1)
        val right = searchRect.right.coerceIn(0, screen.width)
        val corridorTop = searchRect.top.coerceIn(0, screen.height - 1)
        val corridorBottom = searchRect.bottom.coerceIn(0, screen.height)
        val cw = right - left
        val corridorCh = corridorBottom - corridorTop
        if (cw <= 24 || corridorCh <= 14) return -1

        val minOuterW = (fullScreenWidth * 0.258f).toInt().coerceAtLeast(52)
        val maxOuterW = (fullScreenWidth * 0.312f).toInt().coerceAtLeast(minOuterW + 8)
        val padInset = max(4, (fullScreenWidth * 0.0085f).roundToInt())
        val padSide = max(3, padInset / 2)
        val minOuterH = max(14, (fullScreenWidth * 0.015f).toInt())
        val maxOuterH = max(minOuterH + 14, (fullScreenWidth * 0.044f).toInt())
        val minFillH = max(3, (fullScreenWidth * 0.003f).toInt())
        val maxFillH = max(26, (fullScreenWidth * 0.028f).toInt())

        // Expected left-edge X anchor in full-screen coordinates (relX = absX - left)
        // v7.05 / v8.08: Expanded absAnchorMaxX/MinX during post-cutscene camera zoom pans so zoomed defender HP bars
        // shifting across center-screen (e.g. player bar at 0.394w..0.676w, opp bar at 0.363w..0.647w) remain detectable.
        val absAnchorMinX = if (isOpponent) {
            (fullScreenWidth * if (postCutsceneDefenderZoom) 0.310f else 0.400f).toInt()
        } else {
            (fullScreenWidth * 0.018f).toInt()
        }
        val absAnchorMaxX = if (isOpponent) {
            (fullScreenWidth * 0.715f).toInt()
        } else {
            (fullScreenWidth * if (postCutsceneDefenderZoom) 0.480f else 0.260f).toInt()
        }
        val relAnchorMinX = (absAnchorMinX - left).coerceIn(0, cw - 1)
        val relAnchorMaxX = (absAnchorMaxX - left).coerceIn(relAnchorMinX, cw - 1)
        val minAllowedAbsFillY = (screen.height * 0.065f).toInt()

        val prevStableHpForLock = if (isOpponent) {
            val activeOppBase = FormResolver.extractBaseSpecies(activeOpponentName).lowercase()
            val oppIdx = if (detectedOpponents.isNotEmpty()) {
                detectedOpponents.indexOfFirst {
                    FormResolver.extractBaseSpecies(it).equals(activeOppBase, ignoreCase = true)
                }.let { if (it in 0..2) it else 0 }
            } else 0
            confirmedOppSlotHpPct.getOrElse(oppIdx) { 100 }.coerceIn(1, 100)
        } else {
            val userIdx = (currentPreset?.pokemon?.indexOfFirst { it.name.equals(activeUserPokemonName, ignoreCase = true) } ?: 0).coerceIn(0, 2)
            confirmedPlayerSlotHpPct.getOrElse(userIdx) { 100 }.coerceIn(1, 100)
        }

        fun scanCorridorRange(top: Int, bottom: Int): Int {
            val ch = bottom - top
            if (ch <= 14) return -1
            val pixels = ensureVisionScratchPixels(cw * ch)
            screen.getPixels(pixels, 0, cw, left, top, cw, ch)

        fun pixelLuma(pixel: Int): Int {
            val r = (pixel shr 16) and 0xFF
            val g = (pixel shr 8) and 0xFF
            val b = pixel and 0xFF
            return (r + g + b) / 3
        }

        // v3.83/v6.26/v7.05: Neutral White/Grey Capsule Border Classifier (including #0B111E overlay-dimmed borders,
        // pink/bright Tinkaton anti-aliasing, and blue/indigo night-sky or Primal Kyogre/Lugia translucent borders).
        // Explicitly rejects yellow/cream fur & feathers (e.g., Ninetales tails, Pidgeot wings)
        // where G >= R - 25 and (G - B) >= 55, as well as dark background trees/hills (luma < 95).
        fun isBorderPixel(pixel: Int, refDarkLuma: Int = 40): Boolean {
            val r = (pixel shr 16) and 0xFF
            val g = (pixel shr 8) and 0xFF
            val b = pixel and 0xFF
            val maxCh = max(r, max(g, b))
            val minCh = min(r, min(g, b))
            val luma = (r + g + b) / 3
            if (luma >= 175) {
                if (g >= r - 25 && (g - b) >= 55) return false
                return (maxCh - minCh) <= 115 && (g - b) <= 64 && b >= 125
            }
            if (luma >= 95) {
                if ((luma - refDarkLuma) < 16) return false
                val isNeutralGrey = (maxCh - minCh) <= 52 &&
                    (g - b) <= 32 &&
                    (r - b) <= 44 &&
                    r >= 82 && g >= 82 && b >= 82
                // v7.05: Semi-translucent white capsule border rendered over indigo night sky or blue Pokémon models (Primal Kyogre, Lugia):
                val isCoolTranslucentBorder = (luma - refDarkLuma) >= 18 &&
                    (maxCh - minCh) <= 115 &&
                    b >= 115 && g >= 90 && r >= 72 &&
                    b >= g - 12 && b >= r
                return isNeutralGrey || isCoolTranslucentBorder
            }
            return false
        }

        // v3.55/v6.26: Border-Luma-Scaled Multi-Band HP Pixel Classifier:
        // - Bright active HP fill (Green=1, Yellow=2, Coral Red=3) is always valid.
        //   v6.26: Yellow (band 2) allows b <= 148 when (r - b) >= 82 && (g - b) >= 62 so Tinkaton's
        //   pink hair bow behind her semi-transparent Yellow HP bar (B = 131..144) is never rejected.
        // - Overlay-dimmed HP fill (under #0B111E) is ONLY enabled when borderLuma in 125..184.
        fun classifyHpPixel(pixel: Int, borderLuma: Int = 255): Int {
            val band13 = classifyHpFillBand1To3(pixel, borderLuma)
            if (band13 != 0) return band13
            val r = (pixel shr 16) and 0xFF
            val g = (pixel shr 8) and 0xFF
            val b = pixel and 0xFF
            // 3. Orange Pending-Damage Sliver (r >> g >> b) & Depleted Dark Translucent Track:
            if (r >= 130 && g in 60..172 && b <= 68 && (r - g) >= 55 && (g - b) >= 38) return 4
            val maxCh = max(r, max(g, b))
            val minCh = min(r, min(g, b))
            val luma = (r + g + b) / 3
            if (luma in 8..172 && maxCh <= 205 && (maxCh - minCh) <= 118) return 4
            return 0
        }

        var candCount = 0

        var ry = max(0, minAllowedAbsFillY - top)
        while (ry < ch) {
            val rowOffset = ry * cw
            var rx = relAnchorMinX
            var jumpedTwo = false
            while (rx <= relAnchorMaxX) {
                var looseBand = classifyHpFillBand1To3(pixels[rowOffset + rx], 140)
                if (looseBand == 0) {
                    rx += 2
                    jumpedTwo = true
                    continue
                }
                if (jumpedTwo && rx > relAnchorMinX) {
                    val prevBand = classifyHpFillBand1To3(pixels[rowOffset + rx - 1], 140)
                    if (prevBand != 0) {
                        rx--
                        looseBand = prevBand
                    }
                }
                jumpedTwo = false
                if (true) {
                    // 1. Verify Left Outer Border (1..10px left of rx) and peak-align to brightest stroke pixel
                    var leftBorderX = -1
                    var innerPadLuma = 90
                    var px = max(0, rx - 5)
                    while (px <= max(0, rx - 1)) {
                        innerPadLuma = min(innerPadLuma, pixelLuma(pixels[rowOffset + px]))
                        px++
                    }
                    var bx = rx - 1
                    val minBx = max(0, rx - 10)
                    while (bx >= minBx) {
                        if (isBorderPixel(pixels[rowOffset + bx], innerPadLuma)) {
                            leftBorderX = bx
                            if (bx - 1 >= 0 &&
                                isBorderPixel(pixels[rowOffset + bx - 1], innerPadLuma) &&
                                pixelLuma(pixels[rowOffset + bx - 1]) > pixelLuma(pixels[rowOffset + bx])
                            ) {
                                leftBorderX = bx - 1
                            }
                            break
                        }
                        bx--
                    }

                    if (leftBorderX != -1) {
                        // 2. Verify Right Outer Border at leftBorderX + minOuterW .. maxOuterW and peak-align
                        var rightBorderX = -1
                        var rbx = min(cw - 1, leftBorderX + minOuterW)
                        val maxRbx = min(cw - 1, leftBorderX + maxOuterW)
                        while (rbx <= maxRbx) {
                            var insideLuma = 90
                            var ipx = max(0, rbx - 6)
                            while (ipx <= max(0, rbx - 2)) {
                                insideLuma = min(insideLuma, pixelLuma(pixels[rowOffset + ipx]))
                                ipx++
                            }
                            if (isBorderPixel(pixels[rowOffset + rbx], insideLuma)) {
                                rightBorderX = rbx
                                if (rbx + 1 < cw &&
                                    isBorderPixel(pixels[rowOffset + rbx + 1], insideLuma) &&
                                    pixelLuma(pixels[rowOffset + rbx + 1]) > pixelLuma(pixels[rowOffset + rbx])
                                ) {
                                    rightBorderX = rbx + 1
                                }
                                break
                            }
                            rbx++
                        }

                        if (rightBorderX != -1) {
                            val borderLuma = min(
                                pixelLuma(pixels[rowOffset + leftBorderX]),
                                pixelLuma(pixels[rowOffset + rightBorderX])
                            )
                            // 3. Skip the 3..4px dark translucent inner left padding gap (leftBorderX + padSide)
                            //    so a yellow tail behind the left inner gap is never mistaken for a 3% Yellow bar
                            var xStart = -1
                            var initBand = 0
                            val searchStart = min(cw - 1, leftBorderX + padSide)
                            val searchEnd = min(cw - 1, leftBorderX + padSide + 6)
                            var sx = searchStart
                            while (sx <= searchEnd) {
                                val b = classifyHpPixel(pixels[rowOffset + sx], borderLuma)
                                if (b in 1..3) {
                                    xStart = sx
                                    initBand = b
                                    break
                                }
                                sx++
                            }

                            if (xStart != -1) {
                                val outerW = rightBorderX - leftBorderX
                                val fullInteriorW = max(1, outerW - padInset)
                                val trackEndX = rightBorderX - max(2, padInset / 2)
                                val maxScanX = min(cw - 1, trackEndX)

                                // 4. Lock onto the authoritative color band & reference RGB of the leftmost HP bar portion
                                val secondBand = if (xStart + 1 <= maxScanX) classifyHpPixel(pixels[rowOffset + xStart + 1], borderLuma) else initBand
                                val leftBand = if (secondBand in 1..3) secondBand else initBand
                                var refRSum = 0
                                var refGSum = 0
                                var refBSum = 0
                                var refCount = 0
                                var sxRef = xStart
                                val maxRefX = min(maxScanX, xStart + 3)
                                while (sxRef <= maxRefX) {
                                    val pRef = pixels[rowOffset + sxRef]
                                    if (classifyHpPixel(pRef, borderLuma) == leftBand || sxRef == xStart) {
                                        refRSum += (pRef shr 16) and 0xFF
                                        refGSum += (pRef shr 8) and 0xFF
                                        refBSum += pRef and 0xFF
                                        refCount++
                                    }
                                    sxRef++
                                }
                                var refR = refRSum / max(1, refCount)
                                var refG = refGSum / max(1, refCount)
                                var refB = refBSum / max(1, refCount)

                                // 5. Scan rightward across ONLY the leftmost colored HP bar portion;
                                //    stop immediately if the color steps into an Orange pending-damage sliver or depleted track.
                                //    If the bar emerges from underneath the #0B111E overlay into unobstructed screen, update refRGB.
                                var xEnd = xStart
                                var gap = 0
                                var scanX = xStart + 1
                                while (scanX <= maxScanX) {
                                    val p = pixels[rowOffset + scanX]
                                    val cls = classifyHpPixel(p, borderLuma)
                                    val r = (p shr 16) and 0xFF
                                    val g = (p shr 8) and 0xFF
                                    val b = p and 0xFF
                                    val curLuma = (r + g + b) / 3
                                    val refLuma = (refR + refG + refB) / 3
                                    if (cls == leftBand && curLuma > refLuma + 42) {
                                        refR = r
                                        refG = g
                                        refB = b
                                    }
                                    val isPendingDamageStep = when (leftBand) {
                                        2 -> ((r - g) - (refR - refG)) > 28 || (refG - g) > 36
                                        3 -> ((g - b) - (refG - refB)) > 28
                                        else -> false
                                    }
                                    if (cls == leftBand && !isPendingDamageStep) {
                                        xEnd = scanX
                                        gap = 0
                                        scanX++
                                    } else if (isPendingDamageStep) {
                                        break
                                    } else if (gap < 7) {
                                        gap++
                                        scanX++
                                    } else {
                                        break
                                    }
                                }

                                // v3.54: Measure contiguous Orange Pending-Damage Sliver immediately right of xEnd
                                var pendingW = 0
                                var pendingGap = 0
                                var pxScan = xEnd + 1
                                val maxPendingScanX = min(maxScanX, xEnd + max(65, fullInteriorW / 3))
                                while (pxScan <= maxPendingScanX) {
                                    val p = pixels[rowOffset + pxScan]
                                    val r = (p shr 16) and 0xFF
                                    val g = (p shr 8) and 0xFF
                                    val b = p and 0xFF
                                    val isOrangePending = (r >= 130 && g in 42..182 && b <= 88 && (r - b) >= 52 && (r - g) >= 18 && (g - b) >= 16) ||
                                        (borderLuma < 185 && r in 65..205 && g in 28..145 && b <= 72 && (r - b) >= 28 && (r - g) >= 12) ||
                                        (leftBand == 2 && r >= 145 && b <= 92 && (r - b) >= 55 && (((r - g) - (refR - refG)) > 26 || (refG - g) > 34)) ||
                                        (leftBand == 3 && r >= 150 && g >= 62 && b <= 88 && ((g - b) - (refG - refB)) > 26)
                                    if (isOrangePending) {
                                        pendingW = (pxScan - (xEnd + 1)) + 1
                                        pendingGap = 0
                                        pxScan++
                                    } else if (pendingGap < 2) {
                                        pendingGap++
                                        pxScan++
                                    } else {
                                        break
                                    }
                                }

                                val wFill = xEnd - xStart + 1
                                val minRequiredInteriorW = (fullScreenWidth * 0.245f).toInt()
                                val candHpFraction = if (fullInteriorW > 0) (wFill.toFloat() / fullInteriorW.toFloat()).coerceIn(0.01f, 1.0f) else 0f
                                val candHpPctApprox = (candHpFraction * 100f).roundToInt().coerceIn(1, 100)
                                // v6.12: Enforce Pokémon GO HP bar shader color-to-percentage physical law:
                                // Green (band 1) is strictly >50% HP (46..100% with anti-aliasing tolerance),
                                // Yellow (band 2) is strictly 20..50% HP (16..56%),
                                // Coral Red (band 3) is strictly <=20% HP (1..25%).
                                // Rejects Tinkaton pink hammer/body (>25% width in band 3) and Zygarde green scales (<46% width in band 1).
                                val isBandConsistentWithPct = when (leftBand) {
                                    1 -> candHpPctApprox in 46..100
                                    2 -> candHpPctApprox in 16..56
                                    3 -> candHpPctApprox in 1..25
                                    else -> false
                                }
                                if (wFill >= 2 && fullInteriorW >= minRequiredInteriorW && isBandConsistentWithPct) {
                                    // v7.05: Skip up to 3px of green/yellow anti-aliased right cap at 94%-98% HP before measuring darkTrackStartX
                                    var capAdjust = 0
                                    while (capAdjust < 3 && (xEnd + pendingW + 1 + capAdjust) <= trackEndX) {
                                        val cp = pixels[rowOffset + xEnd + pendingW + 1 + capAdjust]
                                        val cr = (cp shr 16) and 0xFF
                                        val cg = (cp shr 8) and 0xFF
                                        val cb = cp and 0xFF
                                        val cLuma = (cr + cg + cb) / 3
                                        if (cLuma >= 110 && cg >= cr - 15 && cg >= cb + 15) {
                                            capAdjust++
                                        } else {
                                            break
                                        }
                                    }
                                    val effectiveWFill = wFill + capAdjust
                                    val effectiveHpFrac = (effectiveWFill.toFloat() / fullInteriorW.toFloat()).coerceIn(0.0f, 1.0f)
                                    val expectedDarkFraction = (1.0f - effectiveHpFrac).coerceIn(0.0f, 1.0f)

                                    val darkTrackStartX = xEnd + pendingW + 1 + capAdjust
                                    val darkTrackSpan = max(0, trackEndX - darkTrackStartX + 1)
                                    var darkPx = 0
                                    var brightWhitePx = 0
                                    var dx = darkTrackStartX
                                    while (dx <= trackEndX) {
                                        val p = pixels[rowOffset + dx]
                                        val r = (p shr 16) and 0xFF
                                        val g = (p shr 8) and 0xFF
                                        val b = p and 0xFF
                                        val pLuma = (r + g + b) / 3
                                        val maxCh = max(r, max(g, b))
                                        val minCh = min(r, min(g, b))
                                        val chroma = maxCh - minCh
                                        // Genuine depleted dark track pixel in Pokémon GO (neutral dark grey/black or translucent-dimmed Tinkaton pink bow):
                                        val isDarkTrack = (pLuma <= 85 && chroma <= 45) ||
                                            (borderLuma >= 175 && pLuma <= 112 && chroma <= 36) ||
                                            (borderLuma < 185 && pLuma <= 65) ||
                                            (classifyHpPixel(p, borderLuma) == 4 && pLuma <= 95)
                                        if (isDarkTrack) darkPx++
                                        // Bright Pokémon body pixel (e.g. Solgaleo white mane/chest/legs):
                                        if (pLuma >= 145 || (pLuma >= 130 && (chroma > 45 || r > 150))) brightWhitePx++
                                        dx++
                                    }

                                    // v3.90: Solgaleo Body Rejection & Dark Track Interior Verification:
                                    // 1. Minimum interior width floor enforced (fullInteriorW >= 0.245 * fullScreenWidth).
                                    // 2. Bright Pokémon body pixels (pLuma >= 145) must not bleed into the depleted track.
                                    // 3. Dark track interior must match (100% - HP%) ± 10%.
                                    val maxAllowedBright = max(3, (darkTrackSpan * 0.10f).toInt())
                                    val darkFraction = (darkPx + pendingW).toFloat() / fullInteriorW.toFloat()
                                    val darkDiff = kotlin.math.abs(darkFraction - expectedDarkFraction)

                                    val isValidDarkTrack = if (darkTrackSpan >= 4) {
                                        brightWhitePx <= maxAllowedBright &&
                                            (darkPx.toFloat() / max(1, darkTrackSpan).toFloat()) >= 0.75f &&
                                            darkDiff <= 0.10f
                                    } else {
                                        // Full bar (HP >= ~99%): remainder span is 0..3px
                                        brightWhitePx <= 2 && (darkDiff <= 0.08f || (expectedDarkFraction <= 0.05f && darkFraction <= 0.05f))
                                    }

                                    if (isValidDarkTrack) {
                                        ensureHpCandidateCapacity(candCount + 1)
                                        hpCandRy[candCount] = ry
                                        hpCandLb[candCount] = leftBorderX
                                        hpCandRb[candCount] = rightBorderX
                                        hpCandXs[candCount] = xStart
                                        hpCandXe[candCount] = xEnd + capAdjust
                                        hpCandWf[candCount] = effectiveWFill
                                        hpCandFiw[candCount] = fullInteriorW
                                        hpCandBand[candCount] = leftBand
                                        hpCandBl[candCount] = borderLuma
                                        hpCandPw[candCount] = pendingW
                                        candCount++
                                        break
                                    }
                                }
                            }
                        }
                    }
                    rx++
                } else {
                    rx++
                }
            }
            ry += 2
        }

        if (candCount < 2) return -1

        // v3.90: Previous stable HP% lookup for multi-candidate proximity prioritization
        val prevStableHp = if (isOpponent) {
            val activeOppBase = FormResolver.extractBaseSpecies(activeOpponentName).lowercase()
            val oppIdx = if (detectedOpponents.isNotEmpty()) {
                detectedOpponents.indexOfFirst {
                    FormResolver.extractBaseSpecies(it).equals(activeOppBase, ignoreCase = true)
                }.let { if (it in 0..2) it else 0 }
            } else 0
            confirmedOppSlotHpPct.getOrElse(oppIdx) { 100 }.coerceIn(1, 100)
        } else {
            val userIdx = (currentPreset?.pokemon?.indexOfFirst { it.name.equals(activeUserPokemonName, ignoreCase = true) } ?: 0).coerceIn(0, 2)
            confirmedPlayerSlotHpPct.getOrElse(userIdx) { 100 }.coerceIn(1, 100)
        }

        // v3.83/v3.90/v6.26: Fixed-Height Enclosed Rectangle Verification, Exterior Color-Bleed Rejection & Bright-Border Prioritization:
        var bestClusterSize = 0
        var bestDeltaHp = Int.MAX_VALUE
        var bestIsBrightCluster = false
        for (i in 0 until candCount) {
            val aRy = hpCandRy[i]
            val aLb = hpCandLb[i]
            val aRb = hpCandRb[i]
            val aWf = hpCandWf[i]
            val aBand = hpCandBand[i]
            var cSize = 0
            var yMinC = Int.MAX_VALUE
            var yMaxC = Int.MIN_VALUE
            for (j in 0 until candCount) {
                val cRy = hpCandRy[j]
                if (kotlin.math.abs(cRy - aRy) <= 34 &&
                    kotlin.math.abs(hpCandLb[j] - aLb) <= 5 &&
                    kotlin.math.abs(hpCandRb[j] - aRb) <= 5 &&
                    kotlin.math.abs(hpCandWf[j] - aWf) <= 8 &&
                    hpCandBand[j] == aBand
                ) {
                    hpClusterIndices[cSize++] = j
                    if (cRy < yMinC) yMinC = cRy
                    if (cRy > yMaxC) yMaxC = cRy
                    if (cSize > 18) break
                }
            }
            if (cSize in 2..18) {
                val fillH = yMaxC - yMinC
                if (fillH in minFillH..maxFillH) {
                    val lb = medianFromClusterField(hpClusterIndices, cSize, hpCandLb, hpSortScratch)
                    val rb = medianFromClusterField(hpClusterIndices, cSize, hpCandRb, hpSortScratch)
                    val xs = medianFromClusterField(hpClusterIndices, cSize, hpCandXs, hpSortScratch)
                    val xe = medianFromClusterField(hpClusterIndices, cSize, hpCandXe, hpSortScratch)
                    val medBorderLuma = medianFromClusterField(hpClusterIndices, cSize, hpCandBl, hpSortScratch)
                    val spanSamples = max(1, (rb - lb - 12) / 3)
                    val midSpanX = (lb + rb) / 2
                    val midY = (yMinC + yMaxC) / 2

                    var topBorderCount = 0
                    var by = max(0, yMinC - 22)
                    while (by < yMinC) {
                        val bRowOffset = by * cw
                        val innerPadY1 = min(ch - 1, max(by + 1, yMinC - 1))
                        val innerPadY2 = min(ch - 1, max(by + 2, yMinC - 2))
                        var bCnt = 0
                        var leftHalfBCnt = 0
                        var rightHalfBCnt = 0
                        var leftHalfSamples = 0
                        var rightHalfSamples = 0
                        var sbx = lb + 6
                        while (sbx <= rb - 6) {
                            var refDark = min(
                                pixelLuma(pixels[innerPadY1 * cw + sbx]),
                                pixelLuma(pixels[innerPadY2 * cw + sbx])
                            )
                            if (sbx > xe + 2) {
                                refDark = min(refDark, pixelLuma(pixels[midY * cw + sbx]))
                            }
                            if (sbx <= midSpanX) leftHalfSamples++ else rightHalfSamples++
                            if (isBorderPixel(pixels[bRowOffset + sbx], refDark)) {
                                bCnt++
                                if (sbx <= midSpanX) leftHalfBCnt++ else rightHalfBCnt++
                            }
                            sbx += 3
                        }
                        if (bCnt >= (spanSamples * 0.55f).toInt() &&
                            leftHalfBCnt >= max(1, (leftHalfSamples * 0.40f).toInt()) &&
                            rightHalfBCnt >= max(1, (rightHalfSamples * 0.40f).toInt())
                        ) {
                            if (topBorderCount < hpTopBordersScratch.size) {
                                hpTopBordersScratch[topBorderCount++] = by
                            }
                        }
                        by++
                    }

                    var botBorderCount = 0
                    by = yMaxC + 1
                    val maxBy = min(ch - 1, yMaxC + 22)
                    while (by <= maxBy) {
                        val bRowOffset = by * cw
                        val innerPadY1 = max(0, min(by - 1, yMaxC + 1))
                        val innerPadY2 = max(0, min(by - 2, yMaxC + 2))
                        var bCnt = 0
                        var leftHalfBCnt = 0
                        var rightHalfBCnt = 0
                        var leftHalfSamples = 0
                        var rightHalfSamples = 0
                        var sbx = lb + 6
                        while (sbx <= rb - 6) {
                            var refDark = min(
                                pixelLuma(pixels[innerPadY1 * cw + sbx]),
                                pixelLuma(pixels[innerPadY2 * cw + sbx])
                            )
                            if (sbx > xe + 2) {
                                refDark = min(refDark, pixelLuma(pixels[midY * cw + sbx]))
                            }
                            if (sbx <= midSpanX) leftHalfSamples++ else rightHalfSamples++
                            if (isBorderPixel(pixels[bRowOffset + sbx], refDark)) {
                                bCnt++
                                if (sbx <= midSpanX) leftHalfBCnt++ else rightHalfBCnt++
                            }
                            sbx += 3
                        }
                        if (bCnt >= (spanSamples * 0.55f).toInt() &&
                            leftHalfBCnt >= max(1, (leftHalfSamples * 0.40f).toInt()) &&
                            rightHalfBCnt >= max(1, (rightHalfSamples * 0.40f).toInt())
                        ) {
                            if (botBorderCount < hpBotBordersScratch.size) {
                                hpBotBordersScratch[botBorderCount++] = by
                            }
                        }
                        by++
                    }

                    var matchedTopY = -1
                    var matchedBotY = -1
                    for (tIdx in 0 until topBorderCount) {
                        val ty = hpTopBordersScratch[tIdx]
                        for (bIdx in 0 until botBorderCount) {
                            val botY = hpBotBordersScratch[bIdx]
                            val outerH = botY - ty
                            if (outerH in minOuterH..maxOuterH) {
                                matchedTopY = ty
                                matchedBotY = botY
                                break
                            }
                        }
                        if (matchedTopY != -1) break
                    }

                    if (matchedTopY != -1 && matchedBotY != -1) {
                        val fillSpan = max(1, xe - xs + 1)
                        val stepX = max(1, fillSpan / 8)
                        var aboveSamples = 0
                        var aboveSameColor = 0
                        var belowSamples = 0
                        var belowSameColor = 0
                        val aboveY = max(0, matchedTopY - 4)
                        val belowY = min(ch - 1, matchedBotY + 4)
                        var sx = xs
                        while (sx <= xe) {
                            if (matchedTopY >= 4) {
                                aboveSamples++
                                if (classifyHpPixel(pixels[aboveY * cw + sx], medBorderLuma) == aBand) {
                                    aboveSameColor++
                                }
                            }
                            if (matchedBotY + 4 < ch) {
                                belowSamples++
                                if (classifyHpPixel(pixels[belowY * cw + sx], medBorderLuma) == aBand) {
                                    belowSameColor++
                                }
                            }
                            sx += stepX
                        }

                        var leftSamples = 0
                        var leftSameColor = 0
                        val leftOutX = max(0, lb - 5)
                        if (lb >= 5) {
                            var sy = yMinC
                            while (sy <= yMaxC) {
                                leftSamples++
                                if (classifyHpPixel(pixels[sy * cw + leftOutX], medBorderLuma) == aBand) {
                                    leftSameColor++
                                }
                                sy += 2
                            }
                        }

                        val bleedsVertically = (aboveSamples > 0 && (aboveSameColor.toFloat() / aboveSamples.toFloat()) > 0.45f) &&
                            (belowSamples > 0 && (belowSameColor.toFloat() / belowSamples.toFloat()) > 0.45f)
                        val bleedsLeft = leftSamples > 0 && (leftSameColor.toFloat() / leftSamples.toFloat()) > 0.45f

                        if (!bleedsVertically && !bleedsLeft) {
                            val clusterMedWFill = medianFromClusterField(hpClusterIndices, cSize, hpCandWf, hpSortScratch)
                            val clusterMedFullW = medianFromClusterField(hpClusterIndices, cSize, hpCandFiw, hpSortScratch).coerceAtLeast(1)
                            val candClusterHp = ((clusterMedWFill.toFloat() / clusterMedFullW.toFloat()) * 100f).roundToInt().coerceIn(1, 100)
                            val deltaHp = kotlin.math.abs(candClusterHp - prevStableHp)
                            val isBrightCluster = medBorderLuma >= 180 && cSize >= 3

                            val isBetter = when {
                                bestClusterSize == 0 -> true
                                isBrightCluster && !bestIsBrightCluster -> true
                                !isBrightCluster && bestIsBrightCluster -> false
                                deltaHp < bestDeltaHp -> true
                                deltaHp == bestDeltaHp && cSize > bestClusterSize -> true
                                else -> false
                            }

                            if (isBetter) {
                                for (k in 0 until cSize) hpBestClusterIndices[k] = hpClusterIndices[k]
                                bestDeltaHp = deltaHp
                                bestClusterSize = cSize
                                bestIsBrightCluster = isBrightCluster
                            }
                        }
                    }
                }
            }
        }

        if (bestClusterSize <= 0) return -1
        val medianWFill = medianFromClusterField(hpBestClusterIndices, bestClusterSize, hpCandWf, hpSortScratch)
        val medianFullInteriorW = medianFromClusterField(hpBestClusterIndices, bestClusterSize, hpCandFiw, hpSortScratch).coerceAtLeast(1)
        val medianPendingW = medianFromClusterField(hpBestClusterIndices, bestClusterSize, hpCandPw, hpSortScratch)
        val minValidPendingPx = max(2, (medianFullInteriorW * 0.008f).roundToInt())
        val hasPendingDmg = medianPendingW >= minValidPendingPx
        val pendingPct = if (hasPendingDmg) {
            ((medianPendingW.toFloat() / medianFullInteriorW.toFloat()) * 100f).roundToInt().coerceIn(1, 35)
        } else 0
        val medianRowY = top + hpCandRy[hpBestClusterIndices[bestClusterSize / 2]]
        val medianAbsLeftX = left + medianFromClusterField(hpBestClusterIndices, bestClusterSize, hpCandLb, hpSortScratch)
        val medianAbsRightX = left + medianFromClusterField(hpBestClusterIndices, bestClusterSize, hpCandRb, hpSortScratch)
        if (isOpponent) {
            sampledOppHasPendingDmg = hasPendingDmg
            sampledOppPendingDmgPct = pendingPct
            sampledOppHpRowY = medianRowY
            sampledOppHpLeftX = medianAbsLeftX
            sampledOppHpRightX = medianAbsRightX
        } else {
            sampledPlayerHasPendingDmg = hasPendingDmg
            sampledPlayerPendingDmgPct = pendingPct
            sampledPlayerHpRowY = medianRowY
            sampledPlayerHpLeftX = medianAbsLeftX
            sampledPlayerHpRightX = medianAbsRightX
        }
        return ((medianWFill.toFloat() / medianFullInteriorW.toFloat()) * 100f).roundToInt().coerceIn(1, 100)
        }

        val nowMs = currentFrameTimestampMs.takeIf { it > 0L } ?: System.currentTimeMillis()
        val curSpecies = if (isOpponent) {
            FormResolver.extractBaseSpecies(activeOpponentName).lowercase()
        } else {
            (activeUserPokemonName ?: currentPreset?.pokemon?.firstOrNull()?.name ?: "").lowercase()
        }

        val fullHp = scanCorridorRange(corridorTop, corridorBottom)
        if (fullHp in 1..100) {
            if (isOpponent) {
                lastValidOppHpRowY = sampledOppHpRowY
                lastValidOppHpRowTimeMs = nowMs
                lastValidOppHpRowSpecies = curSpecies
            } else {
                lastValidPlayerHpRowY = sampledPlayerHpRowY
                lastValidPlayerHpRowTimeMs = nowMs
                lastValidPlayerHpRowSpecies = curSpecies
            }
        }
        fullHp
    } catch (_: Exception) {
        if (isOpponent) {
            sampledOppHpRowY = -1
            sampledOppHpLeftX = -1
            sampledOppHpRightX = -1
        } else {
            sampledPlayerHpRowY = -1
            sampledPlayerHpLeftX = -1
            sampledPlayerHpRightX = -1
        }
        -1
    }
}

private val PURPLE_OR_SHADOW_CONF_SPECIES: Set<String> = setOf(
    "gengar", "haunter", "gastly", "sableye", "clodsire", "toxapex", "mareanie",
    "drifblim", "drifloon", "muk", "grimer", "crobat", "golbat", "zubat",
    "spiritomb", "goodra", "sliggoo", "goomy", "gligar", "gliscor",
    "tinkaton", "tinkatuff", "tinkatink", "tapu fini", "mismagius", "misdreavus",
    "dusknoir", "dusclops", "giratina", "ceruledge", "nidoking", "nidorino",
    "swalot", "gulpin", "weezing", "koffing", "venomoth", "venonat",
    "arbok", "ekans", "chandelure", "lampent", "litwick", "sinistcha",
    "polteageist", "drapion", "skorupi", "skuntank", "stunky", "toxicroak",
    "croagunk", "dragalge", "malamar", "inkay", "espeon", "mewtwo", "genesect",
    "rattata", "raticate", "delcatty", "purrloin", "liepard", "pecharunt",
    "munkidori", "fezandipiti", "okidogi", "lunala", "nihilego", "poipole",
    "naganadel", "eternatus", "corviknight", "umbreon", "jellicent",
    "annihilape", "dragapult", "flutter mane"
)

private val PURPLE_VFX_FAST_MOVES: Set<String> = setOf(
    "shadow claw", "hex", "lick", "astonish",
    "poison jab", "poison sting", "acid",
    "confusion", "psywave"
)

private val PURPLE_VFX_CHARGED_MOVES: Set<String> = setOf(
    "shadow sneak", "shadow ball", "shadow punch", "shadow bone", "shadow force",
    "poltergeist", "ominous wind", "night shade", "rage fist", "moongeist beam",
    "brutal swing", "dark pulse", "foul play", "crunch", "night slash", "payback", "obstruct",
    "sludge bomb", "sludge wave", "sludge", "acid spray", "poison fang", "cross poison", "gunk shot",
    "psystrike", "psychic", "psyshock"
)

internal data class ShadowAuraScanSample(
    val valid: Boolean = false,
    val fgBleedBlocked: Boolean = false,
    val vfxContaminated: Boolean = false,
    val isPurpleConfounderSpecies: Boolean = false,
    val haloDensity: Float = 0f,
    val movingAuraDensity: Float = 0f,
    val upperPlumeDensity: Float = 0f,
    val corePurpleDensity: Float = 0f,
    val cellFlickerRatio: Float = 0f
)

private const val AURA_FLAG_SMOKE = 1
private const val AURA_FLAG_VFX = 2

private fun classifyShadowAuraPixel(px: Int, absY: Int, oppHpRowY: Int): Int {
    val r = (px shr 16) and 0xFF
    val g = (px shr 8) and 0xFF
    val b = px and 0xFF
    val maxCh = max(r, max(g, b))
    val minCh = min(r, min(g, b))
    val delta = maxCh - minCh
    val valPct = (maxCh * 100) / 255
    val satPct = if (maxCh == 0) 0 else (delta * 100) / maxCh
    val hueDeg = if (delta >= 12) {
        val rawH = when (maxCh) {
            r -> (60 * (g - b)) / delta + (if (g < b) 360 else 0)
            g -> (60 * (b - r)) / delta + 120
            else -> (60 * (r - g)) / delta + 240
        }
        ((rawH % 360) + 360) % 360
    } else {
        -1
    }

    var flags = 0
    if (delta >= 18 &&
        hueDeg in 248..278 &&
        satPct in 46..88 &&
        valPct in 27..75 &&
        (b - g) >= 20 &&
        (r - g) >= 8
    ) {
        flags = flags or AURA_FLAG_SMOKE
    }
    if ((hueDeg in 277..332 && satPct >= 38 && valPct >= 78) ||
        (valPct >= 93 && satPct <= 18 && absY >= oppHpRowY)
    ) {
        flags = flags or AURA_FLAG_VFX
    }
    return flags
}

/**
 * Zero-allocation 3D Battlefield HSV Shadow Aura Scanner anchored to `oppHpRowY`.
 * Enforces all 3 visual confounder filters empirically calibrated on GBL DVR traces:
 * 1. Shifted opponent ROI (`x in 0.520w..0.855w`, `y in oppHpRowY-0.045h..min(0.525h, oppHpRowY+0.135h)`)
 *    plus temporal RGB motion gating (`movingAuraDensity`) to eliminate Tinkaton hammer and static purple bodies.
 * 2. Foreground Shadow / Galarian Moltres bleed gate (species check + direct `12x8` lower-left motion probe).
 * 3. Ghost / purple attack VFX rejection (`PURPLE_VFX_FAST_MOVES` active battle gate + bright VFX pixel cutoff).
 */
internal fun OverlayService.scanOpponent3dShadowAura(
    screen: Bitmap,
    w: Int,
    h: Int,
    oppHpRowY: Int,
    oppBaseSpecies: String,
    isUserActiveShadow: Boolean,
    userFastMoveName: String,
    nowMs: Long,
    oppDisplayName: String = "",
    oppSlotIdx: Int = -1
): ShadowAuraScanSample {
    val normSpecies = oppBaseSpecies.trim().lowercase()
    val displayLower = oppDisplayName.trim().lowercase()
    val isAlolanMuk = normSpecies == "muk" && displayLower.contains("alolan")
    val isPurpleConf = (normSpecies in PURPLE_OR_SHADOW_CONF_SPECIES) && !isAlolanMuk

    val activeUserLower = (activeUserPokemonName ?: "").lowercase()
    val isFgGalarianMoltres = activeUserLower.contains("moltres") && activeUserLower.contains("galarian")
    if (isUserActiveShadow || isFgGalarianMoltres) {
        oppAuraHasPrevRgb = false
        return ShadowAuraScanSample(
            valid = false,
            fgBleedBlocked = true,
            isPurpleConfounderSpecies = isPurpleConf
        )
    }

    val fastLower = userFastMoveName.trim().lowercase()
    val lastTimelineChgMoveLower = battleTimelineEvents
        .lastOrNull { it.type == "CHARGED_ATTACK" }
        ?.inferredMoveName
        ?.trim()
        ?.lowercase()
        .orEmpty()
    val recentPurpleChargedVfx = lastChargedAttackLoggedMs > 0L &&
        (nowMs - lastChargedAttackLoggedMs) in 0L..2200L &&
        (lastUserChargeResolvedMoveName.trim().lowercase() in PURPLE_VFX_CHARGED_MOVES ||
            lastDetectedBannerMoveName.trim().lowercase() in PURPLE_VFX_CHARGED_MOVES ||
            lastTimelineChgMoveLower in PURPLE_VFX_CHARGED_MOVES)
    if (recentPurpleChargedVfx) {
        oppAuraHasPrevRgb = false
        return ShadowAuraScanSample(
            valid = false,
            vfxContaminated = true,
            isPurpleConfounderSpecies = isPurpleConf
        )
    }
    val recentPlayerFast = (lastConfirmedPlayerFastMoveMs > 0L && (nowMs - lastConfirmedPlayerFastMoveMs) in 0L..2200L) ||
        (lastPlayerSwitchTimeMs > 0L && (nowMs - lastPlayerSwitchTimeMs) in 0L..1600L)
    val cleanPostOppEntryBeforePlayerFast = lastOppSwitchTimeMs > 0L &&
        (nowMs - lastOppSwitchTimeMs) in 120L..1650L &&
        (oppSlotIdx !in 0..2 || userOutFastMoveCount.getOrElse(oppSlotIdx) { 0 } == 0) &&
        (confirmedPhasePlayerTurns == 0 || lastConfirmedPlayerFastMoveMs < lastOppSwitchTimeMs)
    val cleanPostCutsceneBeforePlayerFast = fastLower !in PURPLE_VFX_FAST_MOVES &&
        lastChargedAttackLoggedMs > 0L &&
        (nowMs - lastChargedAttackLoggedMs) in 180L..1500L &&
        (confirmedPhasePlayerTurns == 0 || lastConfirmedPlayerFastMoveMs < lastChargedAttackLoggedMs)
    val frozenDuringShieldPrompt = isAttackIncomingPromptActive &&
        (lastConfirmedPlayerFastMoveMs <= 0L || (nowMs - lastConfirmedPlayerFastMoveMs) > 650L)
    if (fastLower in PURPLE_VFX_FAST_MOVES &&
        hasBattleStarted &&
        !isPlayerInIdleFallback &&
        !cleanPostOppEntryBeforePlayerFast &&
        !cleanPostCutsceneBeforePlayerFast &&
        !frozenDuringShieldPrompt
    ) {
        oppAuraHasPrevRgb = false
        return ShadowAuraScanSample(
            valid = false,
            vfxContaminated = true,
            isPurpleConfounderSpecies = isPurpleConf
        )
    }

    if (screen.isRecycled || w < 200 || h < 400) {
        oppAuraHasPrevRgb = false
        return ShadowAuraScanSample(valid = false, isPurpleConfounderSpecies = isPurpleConf)
    }
    val minHpY = (h * 0.24f).toInt()
    val maxHpY = (h * 0.50f).toInt()
    if (oppHpRowY !in minHpY..maxHpY) {
        oppAuraHasPrevRgb = false
        return ShadowAuraScanSample(valid = false, isPurpleConfounderSpecies = isPurpleConf)
    }

    return try {
        if (oppAuraPrevSpeciesKey != normSpecies) {
            oppAuraHasPrevRgb = false
        }
        val hadPrev = oppAuraHasPrevRgb

        // 1. Direct Foreground Lower-Left Shadow Bleed Probe (12x8 grid in [0.20..0.47w, 0.45..0.62h])
        val fgX0 = (w * 0.20f).toInt().coerceIn(0, w - 2)
        val fgX1 = (w * 0.47f).toInt().coerceIn(fgX0 + 1, w - 1)
        val fgY0 = (h * 0.45f).toInt().coerceIn(0, h - 2)
        val fgY1 = (h * 0.62f).toInt().coerceIn(fgY0 + 1, h - 1)
        val fgCw = fgX1 - fgX0 + 1
        val fgCh = fgY1 - fgY0 + 1
        val fgGridW = 12
        val fgGridH = 8
        val fgPixels = ensureVisionScratchPixels(fgCw * fgGridH)
        var fgSmokeCount = 0
        var fgMovingSmokeCount = 0
        for (gy in 0 until fgGridH) {
            val ry = (((gy + 0.5f) * fgCh.toFloat()) / fgGridH.toFloat()).toInt().coerceIn(0, fgCh - 1)
            val rowOff = gy * fgCw
            screen.getPixels(fgPixels, rowOff, fgCw, fgX0, fgY0 + ry, fgCw, 1)
            for (gx in 0 until fgGridW) {
                val rx = (((gx + 0.5f) * fgCw.toFloat()) / fgGridW.toFloat()).toInt().coerceIn(0, fgCw - 1)
                val px = fgPixels[rowOff + rx]
                val idx = gy * fgGridW + gx
                val isSmoke = (classifyShadowAuraPixel(px, fgY0 + ry, oppHpRowY) and AURA_FLAG_SMOKE) != 0
                if (isSmoke) {
                    fgSmokeCount++
                    if (hadPrev) {
                        val prevPx = oppAuraPrevFgRgb[idx]
                        val rgbDiff = kotlin.math.abs(((px shr 16) and 0xFF) - ((prevPx shr 16) and 0xFF)) +
                            kotlin.math.abs(((px shr 8) and 0xFF) - ((prevPx shr 8) and 0xFF)) +
                            kotlin.math.abs((px and 0xFF) - (prevPx and 0xFF))
                        if (rgbDiff >= 18) {
                            fgMovingSmokeCount++
                        }
                    }
                }
                oppAuraPrevFgRgb[idx] = px
            }
        }

        // 2. Opponent 3D ROI (24x16 grid in [0.520w..0.855w, max(0.180h, oppHpRowY-0.045h)..min(0.525h, oppHpRowY+0.135h)])
        val x0 = (w * 0.520f).toInt().coerceIn(0, w - 2)
        val x1 = (w * 0.855f).toInt().coerceIn(x0 + 1, w - 1)
        val y0 = max((h * 0.180f).toInt(), oppHpRowY - (h * 0.045f).toInt()).coerceIn(0, h - 2)
        val y1 = min((h * 0.525f).toInt(), oppHpRowY + (h * 0.135f).toInt()).coerceIn(y0 + 1, h - 1)
        val cw = x1 - x0 + 1
        val ch = y1 - y0 + 1
        if (cw < 24 || ch < 24) {
            oppAuraHasPrevRgb = false
            return ShadowAuraScanSample(valid = false, isPurpleConfounderSpecies = isPurpleConf)
        }

        val gridW = 24
        val gridH = 16
        val pixels = ensureVisionScratchPixels(cw * gridH)
        val totalSamples = gridW * gridH
        var smokeHits = 0
        var movingSmokeHits = 0
        var vfxHits = 0
        for (gy in 0 until gridH) {
            val ry = (((gy + 0.5f) * ch.toFloat()) / gridH.toFloat()).toInt().coerceIn(0, ch - 1)
            val absY = y0 + ry
            val rowOff = gy * cw
            screen.getPixels(pixels, rowOff, cw, x0, absY, cw, 1)
            for (rx in 0 until gridW) {
                val rxPos = (((rx + 0.5f) * cw.toFloat()) / gridW.toFloat()).toInt().coerceIn(0, cw - 1)
                val px = pixels[rowOff + rxPos]
                val flags = classifyShadowAuraPixel(px, absY, oppHpRowY)
                if ((flags and AURA_FLAG_VFX) != 0) {
                    vfxHits++
                }
                val isSmoke = (flags and AURA_FLAG_SMOKE) != 0
                val idx = gy * gridW + rx
                if (isSmoke) {
                    smokeHits++
                    if (hadPrev) {
                        val prevPx = oppAuraPrevSampleRgb[idx]
                        val rgbDiff = kotlin.math.abs(((px shr 16) and 0xFF) - ((prevPx shr 16) and 0xFF)) +
                            kotlin.math.abs(((px shr 8) and 0xFF) - ((prevPx shr 8) and 0xFF)) +
                            kotlin.math.abs((px and 0xFF) - (prevPx and 0xFF))
                        if (rgbDiff >= 16) {
                            movingSmokeHits++
                        }
                    }
                }
                oppAuraPrevSampleRgb[idx] = px
            }
        }

        oppAuraHasPrevRgb = true
        oppAuraPrevSpeciesKey = normSpecies

        if (!hadPrev) {
            return ShadowAuraScanSample(valid = false, isPurpleConfounderSpecies = isPurpleConf)
        }

        val fgTotal = (fgGridW * fgGridH).toFloat()
        if ((fgSmokeCount.toFloat() / fgTotal) >= 0.30f && (fgMovingSmokeCount.toFloat() / fgTotal) >= 0.13f) {
            return ShadowAuraScanSample(
                valid = false,
                fgBleedBlocked = true,
                isPurpleConfounderSpecies = isPurpleConf
            )
        }
        if ((vfxHits.toFloat() / totalSamples.toFloat()) >= 0.055f) {
            return ShadowAuraScanSample(
                valid = false,
                vfxContaminated = true,
                isPurpleConfounderSpecies = isPurpleConf
            )
        }

        val haloDensity = smokeHits.toFloat() / totalSamples.toFloat()
        val movingAuraDensity = movingSmokeHits.toFloat() / totalSamples.toFloat()
        val flickerRatio = if (smokeHits > 0) movingSmokeHits.toFloat() / smokeHits.toFloat() else 0f

        ShadowAuraScanSample(
            valid = true,
            fgBleedBlocked = false,
            vfxContaminated = false,
            isPurpleConfounderSpecies = isPurpleConf,
            haloDensity = haloDensity,
            movingAuraDensity = movingAuraDensity,
            upperPlumeDensity = haloDensity,
            corePurpleDensity = haloDensity,
            cellFlickerRatio = flickerRatio
        )
    } catch (_: Exception) {
        oppAuraHasPrevRgb = false
        ShadowAuraScanSample(valid = false, isPurpleConfounderSpecies = isPurpleConf)
    }
}

// =============================================================================
// Visual Dual-Form Identification: Layer A (2D Type Badges) + Layer B (3D Form)
// =============================================================================

internal data class TypeBadgeColorProto(
    val type: String,
    val hueDeg: Float,
    val satPct: Float,
    val valPct: Float,
    val r: Int,
    val g: Int,
    val b: Int
)

internal data class TypeBadgeSlotSample(
    val valid: Boolean = false,
    val hasWhiteGlyph: Boolean = false,
    val whiteGlyphRatio: Float = 0f,
    val medR: Int = 0,
    val medG: Int = 0,
    val medB: Int = 0,
    val hueDeg: Float = 0f,
    val satPct: Float = 0f,
    val valPct: Float = 0f,
    val ringUniformity: Float = 0f
)

internal data class TypeBadgeScanSample(
    val valid: Boolean = false,
    val isDualBadgeObserved: Boolean = false,
    val matchedVariantName: String? = null,
    val matchedTypes: List<String> = emptyList(),
    val topScore: Float = 0f,
    val margin: Float = 0f,
    val leftSlot: TypeBadgeSlotSample = TypeBadgeSlotSample(),
    val rightSlot: TypeBadgeSlotSample = TypeBadgeSlotSample(),
    val plateTopY: Int = -1,
    val plateWhiteLuma: Float = 240f
)

internal data class SameType3dFeatureVector(
    val bboxAspectHW: Float = 1f,
    val comY: Float = 0.5f,
    val comXOffset: Float = 0f,
    val upperMassRatio: Float = 0.5f,
    val lowerBaseWidthRatio: Float = 0.5f,
    val centralSolidity: Float = 0.4f,
    val brightWhiteFrac: Float = 0f,
    val lowerBrightCloudFrac: Float = 0f,
    val darkCharcoalFrac: Float = 0f,
    val metallicGreyFrac: Float = 0f,
    val upperLowerLumaDiff: Float = 0f,
    val hpRowYNorm: Float = 0.35f
) {
    fun toFloatList(): List<Float> = listOf(
        bboxAspectHW,
        comY,
        comXOffset,
        upperMassRatio,
        lowerBaseWidthRatio,
        centralSolidity,
        brightWhiteFrac,
        lowerBrightCloudFrac,
        darkCharcoalFrac,
        metallicGreyFrac,
        upperLowerLumaDiff,
        hpRowYNorm
    )
}

internal data class FormLinearModel(
    val speciesIdLower: String,
    val formDisplayHint: String,
    val bias: Float,
    val weights: FloatArray
)

internal data class SameType3dScanSample(
    val valid: Boolean = false,
    val vfxContaminated: Boolean = false,
    val matchedVariantName: String? = null,
    val confidence: Float = 0f,
    val margin: Float = 0f,
    val features: SameType3dFeatureVector? = null,
    val probBySpeciesId: Map<String, Float> = emptyMap()
)

private val BADGE_COS_12: FloatArray = FloatArray(12) { i -> kotlin.math.cos((i * 30.0) * Math.PI / 180.0).toFloat() }
private val BADGE_SIN_12: FloatArray = FloatArray(12) { i -> kotlin.math.sin((i * 30.0) * Math.PI / 180.0).toFloat() }

internal object VisualFormClassifier {
    val SAME_TYPE_3D_FORM_SPECIES: Set<String> = setOf(
        "kyurem", "dialga", "palkia", "giratina",
        "landorus", "tornadus", "thundurus", "enamorus",
        "deoxys", "zygarde", "mewtwo"
    )

    val TYPE_BADGE_PROTOS: Map<String, TypeBadgeColorProto> = mapOf(
        "psychic" to TypeBadgeColorProto("psychic", 349f, 45f, 91f, 232, 129, 147),
        "fighting" to TypeBadgeColorProto("fighting", 337f, 70f, 78f, 200, 61, 114),
        "fairy" to TypeBadgeColorProto("fairy", 298f, 38f, 90f, 222, 144, 225),
        "poison" to TypeBadgeColorProto("poison", 282f, 50f, 79f, 172, 102, 202),
        "ghost" to TypeBadgeColorProto("ghost", 235f, 43f, 74f, 107, 115, 189),
        "dark" to TypeBadgeColorProto("dark", 230f, 19f, 48f, 98, 102, 121),
        "flying" to TypeBadgeColorProto("flying", 220f, 27f, 87f, 162, 180, 222),
        "dragon" to TypeBadgeColorProto("dragon", 203f, 81f, 71f, 34, 125, 180),
        "water" to TypeBadgeColorProto("water", 203f, 47f, 82f, 110, 171, 209),
        "steel" to TypeBadgeColorProto("steel", 189f, 37f, 68f, 108, 159, 171),
        "ice" to TypeBadgeColorProto("ice", 169f, 31f, 86f, 151, 219, 207),
        "fire" to TypeBadgeColorProto("fire", 29f, 59f, 92f, 233, 160, 99),
        "ground" to TypeBadgeColorProto("ground", 16f, 38f, 75f, 192, 139, 120),
        "electric" to TypeBadgeColorProto("electric", 54f, 58f, 96f, 244, 224, 98),
        "grass" to TypeBadgeColorProto("grass", 118f, 53f, 76f, 95, 194, 92),
        "bug" to TypeBadgeColorProto("bug", 84f, 64f, 76f, 146, 194, 70),
        "rock" to TypeBadgeColorProto("rock", 44f, 35f, 78f, 199, 182, 129),
        "normal" to TypeBadgeColorProto("normal", 60f, 10f, 66f, 160, 165, 165)
    )

    // 12-feature linear weights: [bboxAspectHW, comY, comXOffset, upperMassRatio, lowerBaseWidthRatio,
    //   centralSolidity, brightWhiteFrac, lowerBrightCloudFrac, darkCharcoalFrac, metallicGreyFrac,
    //   upperLowerLumaDiff, hpRowYNorm]
    val SAME_TYPE_3D_MODELS: Map<String, List<FormLinearModel>> = mapOf(
        "kyurem" to listOf(
            FormLinearModel("kyurem_black", "Black", -1.30f, floatArrayOf(0.55f, 0.25f, 0.80f, 0.20f, 0.35f, 0.45f, -0.45f, -0.40f, 2.95f, 0.20f, -0.85f, 0.0f)),
            FormLinearModel("kyurem_white", "White", -0.85f, floatArrayOf(0.85f, -0.45f, -0.45f, 0.95f, -0.30f, -0.25f, 2.25f, 0.30f, -2.65f, 0.10f, 1.35f, 0.0f)),
            FormLinearModel("kyurem", "Base", 0.85f, floatArrayOf(-1.10f, 0.35f, -0.25f, -0.95f, 0.45f, 0.35f, -0.55f, 0.0f, 0.20f, 0.85f, -0.30f, 0.0f))
        ),
        "giratina" to listOf(
            FormLinearModel("giratina_origin", "Origin", 1.30f, floatArrayOf(0.45f, -2.35f, 0.0f, 2.10f, -2.05f, -0.95f, 0.15f, -0.40f, 0.45f, 0.25f, 0.40f, -1.10f)),
            FormLinearModel("giratina_altered", "Altered", -1.30f, floatArrayOf(-0.45f, 2.35f, 0.0f, -2.10f, 2.05f, 0.95f, -0.15f, 0.40f, -0.45f, -0.25f, -0.40f, 1.10f))
        ),
        "dialga" to listOf(
            FormLinearModel("dialga_origin", "Origin", -0.95f, floatArrayOf(2.15f, -1.35f, 0.0f, 1.65f, -1.45f, -0.75f, 0.25f, 0.0f, -0.15f, -0.45f, 0.55f, -0.60f)),
            FormLinearModel("dialga", "Altered", 0.95f, floatArrayOf(-2.15f, 1.35f, 0.0f, -1.65f, 1.45f, 0.75f, -0.25f, 0.0f, 0.15f, 0.45f, -0.55f, 0.60f))
        ),
        "palkia" to listOf(
            FormLinearModel("palkia_origin", "Origin", 0.70f, floatArrayOf(-1.95f, 1.25f, 0.0f, -1.45f, 1.65f, 0.70f, -0.75f, 0.0f, 0.85f, 0.15f, -0.40f, 0.45f)),
            FormLinearModel("palkia", "Altered", -0.70f, floatArrayOf(1.95f, -1.25f, 0.0f, 1.45f, -1.65f, -0.70f, 0.75f, 0.0f, -0.85f, -0.15f, 0.40f, -0.45f))
        ),
        "landorus" to listOf(
            FormLinearModel("landorus", "Incarnate", -2.30f, floatArrayOf(1.25f, 0.10f, 0.0f, -0.55f, 0.20f, 0.45f, 1.35f, 3.40f, -0.40f, 0.0f, -1.75f, 0.0f)),
            FormLinearModel("landorus_therian", "Therian", 2.30f, floatArrayOf(-1.25f, -0.10f, 0.0f, 0.55f, -0.20f, -0.45f, -1.35f, -3.40f, 0.40f, 0.0f, 1.75f, 0.0f))
        ),
        "tornadus" to listOf(
            FormLinearModel("tornadus_incarnate", "Incarnate", -2.15f, floatArrayOf(1.15f, 0.10f, 0.0f, -0.50f, 0.20f, 0.40f, 1.30f, 3.30f, -0.40f, 0.0f, -1.70f, 0.0f)),
            FormLinearModel("tornadus_therian", "Therian", 2.15f, floatArrayOf(-1.15f, -0.10f, 0.0f, 0.50f, -0.20f, -0.40f, -1.30f, -3.30f, 0.40f, 0.0f, 1.70f, 0.0f))
        ),
        "thundurus" to listOf(
            FormLinearModel("thundurus_incarnate", "Incarnate", -2.15f, floatArrayOf(1.15f, 0.10f, 0.0f, -0.50f, 0.20f, 0.40f, 1.30f, 3.30f, -0.40f, 0.0f, -1.70f, 0.0f)),
            FormLinearModel("thundurus_therian", "Therian", 2.15f, floatArrayOf(-1.15f, -0.10f, 0.0f, 0.50f, -0.20f, -0.40f, -1.30f, -3.30f, 0.40f, 0.0f, 1.70f, 0.0f))
        ),
        "enamorus" to listOf(
            FormLinearModel("enamorus", "Incarnate", -2.10f, floatArrayOf(1.10f, 0.10f, 0.0f, -0.45f, 0.20f, 0.35f, 1.25f, 3.25f, -0.35f, 0.0f, -1.65f, 0.0f)),
            FormLinearModel("enamorus_therian", "Therian", 2.10f, floatArrayOf(-1.10f, -0.10f, 0.0f, 0.45f, -0.20f, -0.35f, -1.25f, -3.25f, 0.35f, 0.0f, 1.65f, 0.0f))
        ),
        "deoxys" to listOf(
            FormLinearModel("deoxys_defense", "Defense", -0.95f, floatArrayOf(-0.90f, 0.25f, 0.0f, 0.20f, 1.40f, 2.60f, 0.0f, 0.0f, 0.0f, 0.20f, 0.0f, 0.0f)),
            FormLinearModel("deoxys_normal", "Normal", 0.30f, floatArrayOf(0.55f, -0.10f, 0.0f, 0.0f, -0.60f, -1.45f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f)),
            FormLinearModel("deoxys_attack", "Attack", 0.40f, floatArrayOf(0.90f, -0.20f, 0.0f, 0.10f, -1.10f, -2.10f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f)),
            FormLinearModel("deoxys_speed", "Speed", 0.00f, floatArrayOf(1.10f, -0.25f, 0.0f, 0.25f, -1.00f, -1.80f, 0.0f, 0.0f, 0.15f, 0.0f, 0.0f, 0.0f))
        ),
        "zygarde" to listOf(
            FormLinearModel("zygarde_complete", "Complete", -3.15f, floatArrayOf(2.10f, -0.75f, 0.0f, 1.40f, 0.50f, 1.45f, 0.65f, 0.0f, 1.15f, 0.0f, 0.40f, -0.60f)),
            FormLinearModel("zygarde", "50% Forme", 0.10f, floatArrayOf(0.15f, 0.10f, 0.0f, -0.25f, 0.45f, -0.35f, -0.20f, 0.0f, -0.10f, 0.0f, -0.15f, 0.10f)),
            FormLinearModel("zygarde_10", "10% Forme", 3.05f, floatArrayOf(-2.25f, 1.55f, 0.0f, -1.55f, -0.35f, -0.65f, -0.45f, 0.0f, -0.35f, 0.0f, -0.35f, 0.90f))
        ),
        "mewtwo" to listOf(
            FormLinearModel("mewtwo_armored", "Armored", -1.10f, floatArrayOf(-0.65f, 0.10f, 0.0f, 0.45f, 0.35f, 1.35f, 0.25f, 0.0f, 0.35f, 2.95f, 0.20f, 0.0f)),
            FormLinearModel("mewtwo", "Base", 1.10f, floatArrayOf(0.65f, -0.10f, 0.0f, -0.45f, -0.35f, -1.35f, -0.25f, 0.0f, -0.35f, -2.95f, -0.20f, 0.0f))
        )
    )

    fun rgbToHsvTriple(r: Int, g: Int, b: Int): Triple<Float, Float, Float> {
        val maxCh = max(r, max(g, b))
        val minCh = min(r, min(g, b))
        val delta = maxCh - minCh
        val valPct = (maxCh * 100f) / 255f
        val satPct = if (maxCh == 0) 0f else (delta * 100f) / maxCh.toFloat()
        val hueDeg = if (delta >= 4) {
            val rawH = when (maxCh) {
                r -> (60f * (g - b)) / delta.toFloat() + (if (g < b) 360f else 0f)
                g -> (60f * (b - r)) / delta.toFloat() + 120f
                else -> (60f * (r - g)) / delta.toFloat() + 240f
            }
            ((rawH % 360f) + 360f) % 360f
        } else {
            0f
        }
        return Triple(hueDeg, satPct, valPct)
    }

    internal fun isBadgeWhiteGlyphPixel(
        r: Int,
        g: Int,
        b: Int,
        annulusLuma: Float,
        annulusSatPct: Float
    ): Boolean {
        val maxCh = max(r, max(g, b))
        val minCh = min(r, min(g, b))
        val l = 0.299f * r + 0.587f * g + 0.114f * b
        if (maxCh >= 200 && (maxCh - minCh) <= 48 && l >= annulusLuma + 20f) {
            return true
        }
        // Bright saturated badges (especially Electric yellow, annulusLuma ~220-240) cannot exceed annulusLuma + 20 <= 255;
        // identify their white inner lightning-bolt glyph via low chroma + bright luminance above the yellow ring.
        return annulusLuma >= 210f &&
            annulusSatPct >= 38f &&
            maxCh >= 220 &&
            (maxCh - minCh) <= 38 &&
            l >= min(244f, annulusLuma + 8f)
    }

    /**
     * Scores how well an empirical 2D badge ring sample matches a given Pokémon type,
     * combining circular Hue, S/V distance, RGB distance, and calibrated RGB channel sign tie-breakers.
     * Higher score = stronger match (0.0 .. ~1.0).
     */
    fun scoreSingleTypeBadge(sample: TypeBadgeSlotSample, rawTargetType: String): Float {
        if (!sample.valid || !sample.hasWhiteGlyph) return -2.0f
        val t = rawTargetType.trim().lowercase()
        val proto = TYPE_BADGE_PROTOS[t] ?: return -2.0f

        val rawHueDiff = kotlin.math.abs(sample.hueDeg - proto.hueDeg)
        val hueDiff = min(rawHueDiff, 360f - rawHueDiff)
        val satWeight = when {
            t == "normal" && sample.satPct <= 22f -> 0.0f
            proto.satPct < 22f || sample.satPct < 22f -> 0.25f
            else -> 1.0f
        }
        val huePenalty = (hueDiff / 42f) * satWeight
        val satPenalty = kotlin.math.abs(sample.satPct - proto.satPct) / 26f
        val valPenalty = kotlin.math.abs(sample.valPct - proto.valPct) / 24f
        val rgbDist = (
            kotlin.math.abs(sample.medR - proto.r) +
                kotlin.math.abs(sample.medG - proto.g) +
                kotlin.math.abs(sample.medB - proto.b)
            ) / 95f

        var tieBreakBonus = 0f
        when (t) {
            "ice" -> {
                if (sample.medG > sample.medB + 3 && sample.valPct >= 75f) tieBreakBonus += 0.45f
                else if (sample.medB >= sample.medG) tieBreakBonus -= 0.45f
                if (sample.satPct <= 18f) tieBreakBonus -= 0.40f
            }
            "steel" -> {
                if (sample.medB >= sample.medG - 2 && sample.valPct <= 78f && sample.satPct in 24f..50f) tieBreakBonus += 0.40f
                else if (sample.medG > sample.medB + 6 && sample.valPct >= 80f) tieBreakBonus -= 0.40f
            }
            "dragon" -> {
                if (sample.satPct >= 62f && sample.medR <= 68 && sample.medB >= 145) tieBreakBonus += 0.42f
                else if (sample.satPct < 54f || sample.medR >= 85) tieBreakBonus -= 0.35f
            }
            "water" -> {
                if (sample.satPct in 36f..62f && sample.medR in 72..145 && sample.medG >= 140) tieBreakBonus += 0.38f
                else if (sample.satPct >= 66f && sample.medR <= 60) tieBreakBonus -= 0.38f
                if (sample.satPct <= 18f) tieBreakBonus -= 0.40f
            }
            "fire" -> {
                if (sample.satPct <= 18f) tieBreakBonus -= 0.40f
            }
            "normal" -> {
                if (sample.satPct <= 18f && sample.valPct in 46f..82f) tieBreakBonus += 0.55f
                else if (sample.satPct >= 28f) tieBreakBonus -= 0.50f
            }
            "ghost" -> {
                if (sample.hueDeg in 215f..255f && (sample.medB - sample.medR) >= 48) tieBreakBonus += 0.42f
                else if (sample.hueDeg in 268f..310f) tieBreakBonus -= 0.45f
            }
            "poison" -> {
                if (sample.hueDeg in 266f..300f && (sample.medR - sample.medG) >= 40) tieBreakBonus += 0.42f
                else if (sample.hueDeg in 215f..255f) tieBreakBonus -= 0.45f
            }
            "psychic" -> {
                if ((sample.hueDeg >= 332f || sample.hueDeg <= 14f) && sample.medG >= 102 && sample.satPct <= 58f) tieBreakBonus += 0.40f
            }
            "fighting" -> {
                if ((sample.hueDeg >= 320f || sample.hueDeg <= 8f) && sample.satPct >= 56f && sample.medG <= 96) tieBreakBonus += 0.45f
                else if (sample.medG >= 115) tieBreakBonus -= 0.40f
            }
            "fairy" -> {
                if (sample.hueDeg in 282f..325f && sample.medB >= 188 && sample.medG >= 120) tieBreakBonus += 0.40f
            }
            "dark" -> {
                if (sample.satPct <= 30f && sample.valPct in 32f..62f) tieBreakBonus += 0.38f
            }
            "electric" -> {
                if (sample.hueDeg in 42f..66f && sample.satPct >= 42f && sample.valPct >= 86f && sample.medR >= 220 && sample.medG >= 195 && sample.medB <= 145) {
                    tieBreakBonus += 0.45f
                } else if (sample.hueDeg !in 30f..75f || sample.valPct < 75f) {
                    tieBreakBonus -= 0.40f
                }
            }
        }

        val dist = 1.25f * huePenalty + 0.70f * satPenalty + 0.65f * valPenalty + 0.80f * rgbDist
        return (1.20f - dist + tieBreakBonus).coerceIn(-2.0f, 1.8f)
    }

    /**
     * Resolves among the legal distinct-type variants of an OCR-identified base species.
     * Pokémon GO renders types [Primary, Secondary] left-to-right on BOTH sides:
     *  - Opponent dual-type: leftSlot = Primary, rightSlot = Secondary; single-type: leftSlot empty, rightSlot = Primary.
     *  - Player dual-type: leftSlot = Primary, rightSlot = Secondary; single-type: leftSlot = Primary, rightSlot empty.
     */
    fun classifyLegalFormByTypeBadges(
        eligibleVariants: List<PokemonMeta>,
        leftSlot: TypeBadgeSlotSample,
        rightSlot: TypeBadgeSlotSample,
        isOpponent: Boolean
    ): TypeBadgeScanSample {
        if (eligibleVariants.size <= 1) return TypeBadgeScanSample(valid = false)
        val distinctTypeKeys = eligibleVariants.map { v ->
            v.types.take(2).map { it.trim().lowercase() }
        }.distinct()
        if (distinctTypeKeys.size <= 1) return TypeBadgeScanSample(valid = false)

        val outerSlot = if (isOpponent) rightSlot else leftSlot
        val innerSlot = if (isOpponent) leftSlot else rightSlot
        if (!outerSlot.valid || !outerSlot.hasWhiteGlyph) {
            return TypeBadgeScanSample(
                valid = false,
                leftSlot = leftSlot,
                rightSlot = rightSlot
            )
        }
        val observedDual = innerSlot.valid && innerSlot.hasWhiteGlyph

        data class TupleCandidate(
            val typesKey: List<String>,
            val variants: List<PokemonMeta>,
            val score: Float
        )

        val grouped: Map<List<String>, List<PokemonMeta>> = eligibleVariants.groupBy { v ->
            v.types.take(2).map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        }
        val scoredTuples: MutableList<TupleCandidate> = mutableListOf()
        for ((types, vars) in grouped) {
            if (types.isEmpty()) continue
            val isTupleDual = types.size >= 2
            val countPenalty = if (isTupleDual != observedDual) -1.65f else 0.15f
            val rawScore = if (isTupleDual) {
                if (observedDual) {
                    0.5f * (scoreSingleTypeBadge(leftSlot, types[0]) + scoreSingleTypeBadge(rightSlot, types[1]))
                } else {
                    scoreSingleTypeBadge(outerSlot, types[0]) - 0.5f
                }
            } else {
                scoreSingleTypeBadge(outerSlot, types[0])
            }
            scoredTuples.add(TupleCandidate(types, vars, rawScore + countPenalty))
        }
        if (scoredTuples.size <= 1) return TypeBadgeScanSample(valid = false, leftSlot = leftSlot, rightSlot = rightSlot)
        scoredTuples.sortByDescending { it.score }

        val best = scoredTuples[0]
        val second = scoredTuples[1]
        val margin = best.score - second.score
        // Only lock if the winning type tuple uniquely identifies a single form variant (or leave Layer B for same-type twins)
        if (best.variants.size != 1 || best.score < 0.25f || margin < 0.18f) {
            return TypeBadgeScanSample(
                valid = false,
                isDualBadgeObserved = observedDual,
                topScore = best.score,
                margin = margin,
                leftSlot = leftSlot,
                rightSlot = rightSlot
            )
        }
        return TypeBadgeScanSample(
            valid = true,
            isDualBadgeObserved = observedDual,
            matchedVariantName = best.variants.first().name,
            matchedTypes = best.typesKey,
            topScore = best.score,
            margin = margin,
            leftSlot = leftSlot,
            rightSlot = rightSlot
        )
    }

    /**
     * Evaluates the 12-float Shiny-invariant & Shadow-masked feature vector against
     * the pure-Kotlin linear weights for CP-eligible same-type forms of `baseSpecies`.
     */
    fun classifySameType3dFeatures(
        baseSpecies: String,
        eligibleVariants: List<PokemonMeta>,
        features: SameType3dFeatureVector,
        isObservedShadow: Boolean = false
    ): SameType3dScanSample {
        val baseLower = baseSpecies.trim().lowercase()
        val models = SAME_TYPE_3D_MODELS[baseLower] ?: return SameType3dScanSample(valid = false, features = features)
        val eligibleById: Map<String, PokemonMeta> = eligibleVariants.associateBy { it.speciesId.lowercase() }
        val activePairs: List<Pair<FormLinearModel, PokemonMeta>> = models.mapNotNull { model ->
            val v = eligibleById[model.speciesIdLower]
                ?: eligibleVariants.firstOrNull {
                    it.formLabel.equals(model.formDisplayHint, ignoreCase = true) ||
                        it.name.contains(model.formDisplayHint, ignoreCase = true)
                }
            if (v == null) return@mapNotNull null
            if (isObservedShadow && !FormResolver.isShadowEligibleVariant(v)) return@mapNotNull null
            model to v
        }.distinctBy { it.second.speciesId.lowercase() }

        if (activePairs.size == 1 && isObservedShadow && eligibleVariants.size >= 2) {
            val soleMatch = activePairs.first().second
            val probs: MutableMap<String, Float> = LinkedHashMap()
            probs[soleMatch.speciesId.lowercase()] = 0.99f
            return SameType3dScanSample(
                valid = true,
                vfxContaminated = false,
                matchedVariantName = soleMatch.name,
                confidence = 0.99f,
                margin = 0.98f,
                features = features,
                probBySpeciesId = probs
            )
        }

        if (activePairs.size <= 1) {
            return SameType3dScanSample(valid = false, features = features)
        }

        val x = features.toFloatList()
        val logits = FloatArray(activePairs.size)
        var maxLogit = Float.NEGATIVE_INFINITY
        for (i in activePairs.indices) {
            val m = activePairs[i].first
            var z = m.bias
            val wCount = min(m.weights.size, x.size)
            for (k in 0 until wCount) {
                z += m.weights[k] * x[k]
            }
            logits[i] = z
            if (z > maxLogit) maxLogit = z
        }

        val expScores = DoubleArray(activePairs.size)
        var expSum = 0.0
        for (i in activePairs.indices) {
            val e = kotlin.math.exp((logits[i] - maxLogit).toDouble().coerceIn(-20.0, 20.0))
            expScores[i] = e
            expSum += e
        }
        val probs: MutableMap<String, Float> = LinkedHashMap()
        var bestIdx = 0
        var bestProb = -1f
        var secondProb = 0f
        for (i in activePairs.indices) {
            val p = if (expSum > 0.0) (expScores[i] / expSum).toFloat() else (1f / activePairs.size.toFloat())
            probs[activePairs[i].second.speciesId.lowercase()] = p
            if (p > bestProb) {
                secondProb = bestProb.coerceAtLeast(0f)
                bestProb = p
                bestIdx = i
            } else if (p > secondProb) {
                secondProb = p
            }
        }
        val margin = (bestProb - secondProb).coerceAtLeast(0f)
        return SameType3dScanSample(
            valid = true,
            vfxContaminated = false,
            matchedVariantName = activePairs[bestIdx].second.name,
            confidence = bestProb,
            margin = margin,
            features = features,
            probBySpeciesId = probs
        )
    }
}

private fun OverlayService.sampleSingleBadgeCircle(
    pixels: IntArray,
    cw: Int,
    ch: Int,
    cropLeft: Int,
    cropTop: Int,
    cxNominal: Int,
    cyNominal: Int,
    radiusPx: Int,
    plateWhiteLuma: Float
): TypeBadgeSlotSample {
    if (radiusPx < 6) return TypeBadgeSlotSample(valid = false)
    val lumaScale = (240f / plateWhiteLuma.coerceIn(110f, 250f)).coerceIn(0.95f, 1.95f)
    val fineSearchR = (radiusPx * 0.25f).roundToInt().coerceIn(2, 6)
    var bestCx = cxNominal
    var bestCy = cyNominal
    var bestCenterWhiteHits = -1
    val glyphCheckR = (radiusPx * 0.42f).roundToInt().coerceAtLeast(3)
    val stepG = max(1, glyphCheckR / 3)
    for (dy0 in -fineSearchR..fineSearchR step max(1, fineSearchR / 2)) {
        for (dx0 in -fineSearchR..fineSearchR step max(1, fineSearchR / 2)) {
            val candCx = cxNominal + dx0
            val candCy = cyNominal + dy0
            var wHits = 0
            var gy = -glyphCheckR
            while (gy <= glyphCheckR) {
                val ry = candCy + gy - cropTop
                if (ry in 0 until ch) {
                    val rowOff = ry * cw
                    var gx = -glyphCheckR
                    while (gx <= glyphCheckR) {
                        if (gx * gx + gy * gy <= glyphCheckR * glyphCheckR) {
                            val rx = candCx + gx - cropLeft
                            if (rx in 0 until cw) {
                                val px = pixels[rowOff + rx]
                                val r = (((px shr 16) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                                val g = (((px shr 8) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                                val b = ((px and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                                val maxCh = max(r, max(g, b))
                                val minCh = min(r, min(g, b))
                                if (maxCh >= 204 && (maxCh - minCh) <= 46) {
                                    wHits++
                                }
                            }
                        }
                        gx += stepG
                    }
                }
                gy += stepG
            }
            if (wHits > bestCenterWhiteHits) {
                bestCenterWhiteHits = wHits
                bestCx = candCx
                bestCy = candCy
            }
        }
    }

    // 1. Sample 12-spoke colored annulus (0.54r .. 0.84r)
    val rSamplesR = IntArray(24)
    val rSamplesG = IntArray(24)
    val rSamplesB = IntArray(24)
    var rCount = 0
    for (spoke in 0 until 12) {
        val ux = BADGE_COS_12[spoke]
        val uy = BADGE_SIN_12[spoke]
        for (rMult in BADGE_RING_RADIAL_MULTS) {
            val rx = (bestCx + ux * radiusPx * rMult).roundToInt() - cropLeft
            val ry = (bestCy + uy * radiusPx * rMult).roundToInt() - cropTop
            if (rx in 0 until cw && ry in 0 until ch) {
                val px = pixels[ry * cw + rx]
                val rr = (((px shr 16) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                val gg = (((px shr 8) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                val bb = ((px and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                rSamplesR[rCount] = rr
                rSamplesG[rCount] = gg
                rSamplesB[rCount] = bb
                rCount++
            }
        }
    }
    if (rCount < 12) return TypeBadgeSlotSample(valid = false)
    rSamplesR.sort(0, rCount)
    rSamplesG.sort(0, rCount)
    rSamplesB.sort(0, rCount)
    val medR = rSamplesR[rCount / 2]
    val medG = rSamplesG[rCount / 2]
    val medB = rSamplesB[rCount / 2]
    val iqrR = rSamplesR[(rCount * 3) / 4] - rSamplesR[rCount / 4]
    val iqrG = rSamplesG[(rCount * 3) / 4] - rSamplesG[rCount / 4]
    val iqrB = rSamplesB[(rCount * 3) / 4] - rSamplesB[rCount / 4]
    val maxIqr = max(iqrR, max(iqrG, iqrB))
    val annulusLuma = (0.299f * medR + 0.587f * medG + 0.114f * medB)
    val (hueDeg, satPct, valPct) = VisualFormClassifier.rgbToHsvTriple(medR, medG, medB)

    // 2. Inner white-glyph contrast ratio check (r <= 0.44r)
    var totalCenter = 0
    var whiteGlyphPx = 0
    val stepCenter = max(1, glyphCheckR / 4)
    var gy = -glyphCheckR
    while (gy <= glyphCheckR) {
        val ry = bestCy + gy - cropTop
        if (ry in 0 until ch) {
            val rowOff = ry * cw
            var gx = -glyphCheckR
            while (gx <= glyphCheckR) {
                if (gx * gx + gy * gy <= glyphCheckR * glyphCheckR) {
                    val rx = bestCx + gx - cropLeft
                    if (rx in 0 until cw) {
                        val px = pixels[rowOff + rx]
                        val r = (((px shr 16) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                        val g = (((px shr 8) and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                        val b = ((px and 0xFF) * lumaScale).roundToInt().coerceIn(0, 255)
                        val maxCh = max(r, max(g, b))
                        val minCh = min(r, min(g, b))
                        totalCenter++
                        if (VisualFormClassifier.isBadgeWhiteGlyphPixel(r, g, b, annulusLuma, satPct)) {
                            whiteGlyphPx++
                        }
                    }
                }
                gx += stepCenter
            }
        }
        gy += stepCenter
    }
    val whiteRatio = if (totalCenter > 0) whiteGlyphPx.toFloat() / totalCenter.toFloat() else 0f
    val hasWhiteGlyph = whiteRatio >= 0.14f && maxIqr <= 62 && (satPct >= 7f || valPct in 36f..78f)
    val uniformity = (1f - (maxIqr / 80f)).coerceIn(0f, 1f)

    return TypeBadgeSlotSample(
        valid = true,
        hasWhiteGlyph = hasWhiteGlyph,
        whiteGlyphRatio = whiteRatio,
        medR = medR,
        medG = medG,
        medB = medB,
        hueDeg = hueDeg,
        satPct = satPct,
        valPct = valPct,
        ringUniformity = uniformity
    )
}

/**
 * Layer A — Zero-Alloc Plate-Top 2D Type-Badge Scanner.
 * Anchors vertically to the detected top edge of the white Nameplate HUD card (`plateTopY`),
 * extracts left-to-right `[Primary, Secondary]` badge slots (`R1=0.9053w, R2=0.9580w` opp;
 * `L1=0.0440w, L2=0.0958w` player), compensates for translucent HUD dimming via `plateWhiteLuma`,
 * and disambiguates among legal candidate type tuples for `baseSpecies`.
 */
internal fun OverlayService.scanNameplateTypeBadges(
    screen: Bitmap,
    w: Int,
    h: Int,
    baseSpecies: String,
    eligibleVariants: List<PokemonMeta>,
    isOpponent: Boolean,
    hudTopPx: Int = Int.MAX_VALUE
): TypeBadgeScanSample {
    if (screen.isRecycled || w < 200 || h < 400 || eligibleVariants.size <= 1) {
        return TypeBadgeScanSample(valid = false)
    }
    val distinctTuples = eligibleVariants.map { v -> v.types.take(2).map { it.trim().lowercase() } }.distinct()
    if (distinctTuples.size <= 1) return TypeBadgeScanSample(valid = false)

    return try {
        val cropLeft = (w * if (isOpponent) 0.820f else 0.015f).toInt().coerceIn(0, w - 2)
        val cropRight = (w * if (isOpponent) 0.985f else 0.220f).toInt().coerceIn(cropLeft + 10, w)
        val cropTop = 0
        val cropBot = (h * 0.140f).toInt().coerceIn(32, h)
        val cw = cropRight - cropLeft
        val ch = cropBot - cropTop
        if (cw < 20 || ch < 32) return TypeBadgeScanSample(valid = false)

        val pixels = ensureVisionScratchPixels(cw * ch)
        screen.getPixels(pixels, 0, cw, cropLeft, cropTop, cw, ch)

        val plateXFracs = if (isOpponent) PLATE_X_FRACS_OPP else PLATE_X_FRACS_USER
        val plateRelXs = IntArray(plateXFracs.size) { i ->
            ((w * plateXFracs[i]).roundToInt() - cropLeft).coerceIn(0, cw - 1)
        }
        val minPlateY = (h * 0.015f).toInt().coerceIn(4, ch - 12)
        val maxPlateY = (h * 0.118f).toInt().coerceIn(minPlateY + 4, ch - 10)
        var plateTopY = -1
        var plateWhiteLumaSum = 0f
        var plateWhiteSamples = 0
        for (ry in minPlateY..maxPlateY) {
            var hits = 0
            for (rx in plateRelXs) {
                val px = pixels[ry * cw + rx]
                val r = (px shr 16) and 0xFF
                val g = (px shr 8) and 0xFF
                val b = px and 0xFF
                val luma = 0.299f * r + 0.587f * g + 0.114f * b
                val sat = max(r, max(g, b)) - min(r, min(g, b))
                if (luma >= 125f && sat <= 34) hits++
            }
            if (hits >= 4) {
                var sustainedWhiteRows = 0
                for (dy in 2..8 step 2) {
                    val sy = (ry + dy).coerceAtMost(ch - 1)
                    var subHits = 0
                    for (rx in plateRelXs) {
                        val px = pixels[sy * cw + rx]
                        val r = (px shr 16) and 0xFF
                        val g = (px shr 8) and 0xFF
                        val b = px and 0xFF
                        val luma = 0.299f * r + 0.587f * g + 0.114f * b
                        val sat = max(r, max(g, b)) - min(r, min(g, b))
                        if (luma >= 125f && sat <= 34) {
                            subHits++
                            plateWhiteLumaSum += luma
                            plateWhiteSamples++
                        }
                    }
                    if (subHits >= 4) sustainedWhiteRows++
                }
                if (sustainedWhiteRows >= 3) {
                    plateTopY = ry
                    break
                }
                plateWhiteLumaSum = 0f
                plateWhiteSamples = 0
            }
        }
        if (plateTopY < 0 || plateWhiteSamples <= 0) {
            return TypeBadgeScanSample(valid = false)
        }
        val plateWhiteLuma = (plateWhiteLumaSum / plateWhiteSamples.toFloat()).coerceIn(110f, 255f)
        val badgeRadius = (w * 0.0255f).roundToInt().coerceIn(8, 36)
        val badgeCy = (plateTopY - (w * 0.035f)).roundToInt()
        if (badgeCy - badgeRadius < 2 || badgeCy + badgeRadius >= ch) {
            return TypeBadgeScanSample(valid = false)
        }
        // Guard against opaque/heavy HUD overlap over the top badge row
        if (hudTopPx <= badgeCy + badgeRadius && plateWhiteLuma < 115f) {
            return TypeBadgeScanSample(valid = false)
        }

        val leftCx = (w * if (isOpponent) 0.9053f else 0.0440f).roundToInt()
        val rightCx = (w * if (isOpponent) 0.9580f else 0.0958f).roundToInt()

        val leftSample = sampleSingleBadgeCircle(
            pixels = pixels,
            cw = cw,
            ch = ch,
            cropLeft = cropLeft,
            cropTop = cropTop,
            cxNominal = leftCx,
            cyNominal = badgeCy,
            radiusPx = badgeRadius,
            plateWhiteLuma = plateWhiteLuma
        )
        val rightSample = sampleSingleBadgeCircle(
            pixels = pixels,
            cw = cw,
            ch = ch,
            cropLeft = cropLeft,
            cropTop = cropTop,
            cxNominal = rightCx,
            cyNominal = badgeCy,
            radiusPx = badgeRadius,
            plateWhiteLuma = plateWhiteLuma
        )

        VisualFormClassifier.classifyLegalFormByTypeBadges(
            eligibleVariants = eligibleVariants,
            leftSlot = leftSample,
            rightSlot = rightSample,
            isOpponent = isOpponent
        ).copy(
            plateTopY = plateTopY,
            plateWhiteLuma = plateWhiteLuma
        )
    } catch (_: Exception) {
        TypeBadgeScanSample(valid = false)
    }
}

/**
 * Layer B — Zero-Bloat Shiny- & Shadow-Safe 3D Same-Type Visual Classifier (`< 0.40 ms/frame`).
 * Masks Shadow-aura pixels (`classifyShadowAuraPixel`), rejects post-cutscene VFX clouds and
 * zoomed frames, clamps right of `0.885w` to exclude the Opponent Trainer Avatar, and computes
 * a 12-float hue-agnostic geometric/achromatic descriptor vector evaluated via linear weights.
 */
internal fun OverlayService.scanOpponent3dSameTypeForm(
    screen: Bitmap,
    w: Int,
    h: Int,
    oppHpRowY: Int,
    oppHpLeftX: Int,
    oppHpRightX: Int,
    oppBaseSpecies: String,
    eligibleVariants: List<PokemonMeta>,
    isObservedShadow: Boolean,
    nowMs: Long
): SameType3dScanSample {
    val normSpecies = oppBaseSpecies.trim().lowercase()
    if (normSpecies !in VisualFormClassifier.SAME_TYPE_3D_FORM_SPECIES ||
        eligibleVariants.size <= 1 ||
        screen.isRecycled ||
        w < 200 ||
        h < 400
    ) {
        return SameType3dScanSample(valid = false)
    }
    val minHpY = (h * 0.21f).toInt()
    val maxHpY = (h * 0.50f).toInt()
    if (oppHpRowY !in minHpY..maxHpY || oppHpLeftX < (w * 0.50f).toInt()) {
        return SameType3dScanSample(valid = false)
    }
    if (lastChargedAttackLoggedMs > 0L && (nowMs - lastChargedAttackLoggedMs) in 0L..2400L) {
        return SameType3dScanSample(valid = false, vfxContaminated = true)
    }

    return try {
        val hpCx = if (oppHpLeftX > 0 && oppHpRightX > oppHpLeftX) {
            (oppHpLeftX + oppHpRightX) / 2
        } else {
            (w * 0.72f).toInt()
        }
        val x0 = max((w * 0.505f).toInt(), hpCx - (w * 0.145f).toInt()).coerceIn(0, w - 2)
        val x1 = min((w * 0.885f).toInt(), hpCx + (w * 0.145f).toInt()).coerceIn(x0 + 24, w - 1)
        val y0 = max((h * 0.165f).toInt(), oppHpRowY + (h * 0.010f).toInt()).coerceIn(0, h - 2)
        val y1 = min((h * 0.535f).toInt(), oppHpRowY + (h * 0.195f).toInt()).coerceIn(y0 + 24, h - 1)
        val cw = x1 - x0 + 1
        val ch = y1 - y0 + 1
        if (cw < 24 || ch < 24) return SameType3dScanSample(valid = false)

        val gridW = 32
        val gridH = 28
        val pixels = ensureVisionScratchPixels(cw * gridH)
        val total = gridW * gridH
        val gridRgb = oppSameType3dGridRgb
        val gridAuraFlags = oppSameType3dGridFlags

        var vfxHits = 0
        var topBgR = 0; var topBgG = 0; var topBgB = 0; var topBgN = 0
        var botBgR = 0; var botBgG = 0; var botBgB = 0; var botBgN = 0

        for (gy in 0 until gridH) {
            val ry = (((gy + 0.5f) * ch.toFloat()) / gridH.toFloat()).toInt().coerceIn(0, ch - 1)
            val absY = y0 + ry
            val rowOff = gy * cw
            screen.getPixels(pixels, rowOff, cw, x0, absY, cw, 1)
            val isTopHalf = gy < (gridH / 2)
            for (gx in 0 until gridW) {
                val rxPos = (((gx + 0.5f) * cw.toFloat()) / gridW.toFloat()).toInt().coerceIn(0, cw - 1)
                val px = pixels[rowOff + rxPos]
                val idx = gy * gridW + gx
                gridRgb[idx] = px
                val flags = classifyShadowAuraPixel(px, absY, oppHpRowY)
                gridAuraFlags[idx] = flags
                if ((flags and AURA_FLAG_VFX) != 0) vfxHits++

                val isBorder = gx <= 1 || gx >= gridW - 2 || gy == 0
                if (isBorder && flags == 0) {
                    val r = (px shr 16) and 0xFF
                    val g = (px shr 8) and 0xFF
                    val b = px and 0xFF
                    if (isTopHalf) {
                        topBgR += r; topBgG += g; topBgB += b; topBgN++
                    } else {
                        botBgR += r; botBgG += g; botBgB += b; botBgN++
                    }
                }
            }
        }

        if (vfxHits.toFloat() / total.toFloat() >= 0.045f) {
            return SameType3dScanSample(valid = false, vfxContaminated = true)
        }
        if (topBgN < 4 || botBgN < 4) {
            return SameType3dScanSample(valid = false)
        }

        val bgTR = topBgR / topBgN; val bgTG = topBgG / topBgN; val bgTB = topBgB / topBgN
        val bgBR = botBgR / botBgN; val bgBG = botBgG / botBgN; val bgBB = botBgB / botBgN

        val hadPrevSame = oppSameType3dHasPrev && oppSameType3dPrevSpecies == normSpecies
        var fgCount = 0
        var minGx = gridW; var maxGx = -1
        var minGy = gridH; var maxGy = -1
        var sumGx = 0f; var sumGy = 0f
        var upperMass = 0
        var botMinGx = gridW; var botMaxGx = -1
        var brightWhiteHits = 0
        var lowerBrightCloudHits = 0
        var lowerFgHits = 0
        var darkCharcoalHits = 0
        var metallicGreyHits = 0
        var upperLumaSum = 0f; var upperLumaN = 0
        var lowerLumaSum = 0f; var lowerLumaN = 0

        for (gy in 0 until gridH) {
            val isTopHalf = gy < (gridH / 2)
            val isBottomCloudBand = gy >= ((gridH * 68) / 100)
            val bgR = if (isTopHalf) bgTR else bgBR
            val bgG = if (isTopHalf) bgTG else bgBG
            val bgB = if (isTopHalf) bgTB else bgBB
            for (gx in 0 until gridW) {
                val idx = gy * gridW + gx
                val px = gridRgb[idx]
                val prevPx = oppSameType3dPrevRgb[idx]
                oppSameType3dPrevRgb[idx] = px
                if ((gridAuraFlags[idx] and (AURA_FLAG_SMOKE or AURA_FLAG_VFX)) != 0) continue

                val r = (px shr 16) and 0xFF
                val g = (px shr 8) and 0xFF
                val b = px and 0xFF
                val bgDist = kotlin.math.abs(r - bgR) + kotlin.math.abs(g - bgG) + kotlin.math.abs(b - bgB)
                val motionDist = if (hadPrevSame) {
                    kotlin.math.abs(r - ((prevPx shr 16) and 0xFF)) +
                        kotlin.math.abs(g - ((prevPx shr 8) and 0xFF)) +
                        kotlin.math.abs(b - (prevPx and 0xFF))
                } else 0
                val isFg = bgDist >= 44 || (motionDist >= 16 && bgDist >= 24)
                if (!isFg) continue

                fgCount++
                if (gx < minGx) minGx = gx
                if (gx > maxGx) maxGx = gx
                if (gy < minGy) minGy = gy
                if (gy > maxGy) maxGy = gy
                sumGx += gx.toFloat()
                sumGy += gy.toFloat()
                if (isTopHalf) upperMass++
                if (gy >= (gridH * 70) / 100) {
                    if (gx < botMinGx) botMinGx = gx
                    if (gx > botMaxGx) botMaxGx = gx
                }

                val maxCh = max(r, max(g, b))
                val minCh = min(r, min(g, b))
                val valNorm = maxCh / 255f
                val satNorm = if (maxCh == 0) 0f else (maxCh - minCh).toFloat() / maxCh.toFloat()
                val luma = 0.299f * r + 0.587f * g + 0.114f * b

                if (valNorm > 0.75f && satNorm < 0.24f) brightWhiteHits++
                if (isBottomCloudBand) {
                    lowerFgHits++
                    if (valNorm > 0.76f && satNorm < 0.24f) lowerBrightCloudHits++
                }
                if (valNorm < 0.28f) darkCharcoalHits++
                if (valNorm in 0.32f..0.72f && satNorm < 0.18f) metallicGreyHits++

                if (isTopHalf) {
                    upperLumaSum += luma
                    upperLumaN++
                } else {
                    lowerLumaSum += luma
                    lowerLumaN++
                }
            }
        }
        oppSameType3dHasPrev = true
        oppSameType3dPrevSpecies = normSpecies

        val fgRatio = fgCount.toFloat() / total.toFloat()
        if (fgCount < 28 || fgRatio !in 0.06f..0.82f || maxGx <= minGx || maxGy <= minGy) {
            return SameType3dScanSample(valid = false)
        }

        val boxW = (maxGx - minGx + 1).toFloat()
        val boxH = (maxGy - minGy + 1).toFloat()
        val bboxAspectHW = (boxH / boxW).coerceIn(0.3f, 2.5f)
        val comY = ((sumGy / fgCount.toFloat()) / (gridH - 1).toFloat()).coerceIn(0f, 1f)
        val comXOffset = (((sumGx / fgCount.toFloat()) / (gridW - 1).toFloat()) - 0.5f).coerceIn(-0.5f, 0.5f)
        val upperMassRatio = (upperMass.toFloat() / fgCount.toFloat()).coerceIn(0f, 1f)
        val lowerBaseWidthRatio = if (botMaxGx >= botMinGx) {
            ((botMaxGx - botMinGx + 1).toFloat() / gridW.toFloat()).coerceIn(0f, 1f)
        } else 0f
        val centralSolidity = (fgCount.toFloat() / (boxW * boxH)).coerceIn(0f, 1f)
        val brightWhiteFrac = (brightWhiteHits.toFloat() / fgCount.toFloat()).coerceIn(0f, 1f)
        val lowerBrightCloudFrac = if (lowerFgHits >= 4) {
            (lowerBrightCloudHits.toFloat() / lowerFgHits.toFloat()).coerceIn(0f, 1f)
        } else 0f
        val darkCharcoalFrac = (darkCharcoalHits.toFloat() / fgCount.toFloat()).coerceIn(0f, 1f)
        val metallicGreyFrac = (metallicGreyHits.toFloat() / fgCount.toFloat()).coerceIn(0f, 1f)
        val meanUpper = if (upperLumaN > 0) upperLumaSum / upperLumaN.toFloat() else 128f
        val meanLower = if (lowerLumaN > 0) lowerLumaSum / lowerLumaN.toFloat() else 128f
        val upperLowerLumaDiff = ((meanUpper - meanLower) / 255f).coerceIn(-1f, 1f)
        val hpRowYNorm = (oppHpRowY.toFloat() / h.toFloat()).coerceIn(0f, 1f)

        val features = SameType3dFeatureVector(
            bboxAspectHW = bboxAspectHW,
            comY = comY,
            comXOffset = comXOffset,
            upperMassRatio = upperMassRatio,
            lowerBaseWidthRatio = lowerBaseWidthRatio,
            centralSolidity = centralSolidity,
            brightWhiteFrac = brightWhiteFrac,
            lowerBrightCloudFrac = lowerBrightCloudFrac,
            darkCharcoalFrac = darkCharcoalFrac,
            metallicGreyFrac = metallicGreyFrac,
            upperLowerLumaDiff = upperLowerLumaDiff,
            hpRowYNorm = hpRowYNorm
        )
        VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = normSpecies,
            eligibleVariants = eligibleVariants,
            features = features,
            isObservedShadow = isObservedShadow
        )
    } catch (_: Exception) {
        SameType3dScanSample(valid = false)
    }
}
