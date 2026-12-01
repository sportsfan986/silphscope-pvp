package com.gbl.overlay

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.view.Surface
import androidx.core.content.FileProvider
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteBuffer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pure background (Dispatchers.IO) #6 720x1280 @ 30fps Creator Stage 9:16 Highlight Clip Exporter.
 * Decodes [startSec, endSec] from an existing H.264 DVR MP4, composites synced HUD telemetry from
 * _deep_trace.jsonl + top ELO/Swing header + smart frosted Trainer IGN blur onto 720x1280 Canvas
 * via MediaCodec Surface input, and muxes to cacheDir/shared_clips/.
 * Zero extra VirtualDisplay, zero WebView snapshots, zero main-thread blocking.
 */
object HighlightClipExporter {

    private const val OUT_WIDTH = 720
    private const val OUT_HEIGHT = 1280
    private const val OUT_FPS = 30
    private const val FRAME_INTERVAL_US = 33_333L

    data class ClipExportRequest(
        val sourceMp4: File,
        val traceFile: File? = null,
        val startSec: Double = 0.0,
        val endSec: Double = 15.0,
        val hideNames: Boolean = true,
        val leagueLabel: String = "Great League",
        val eloLabel: String = "",
        val swingBanner: String = "Clutch Highlight",
        val theme: AppThemePalette,
        val mp4TimeCompressionRatio: Double = 1.0
    )

    data class ClipExportResult(
        val outputFile: File,
        val durationSec: Double,
        val frameCount: Int
    )

    private fun withAlpha(color: Int, alpha255: Int): Int =
        Color.argb(alpha255.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    private fun parseTraceFrames(traceFile: File?): List<OverlayService.Companion.BattleDeepTraceFrame> {
        if (traceFile == null || !traceFile.exists()) return emptyList()
        val gson = Gson()
        val out: MutableList<OverlayService.Companion.BattleDeepTraceFrame> = mutableListOf()
        try {
            traceFile.bufferedReader().useLines { lines ->
                lines.forEach { raw ->
                    val trimmed = raw.trim()
                    if (trimmed.startsWith("{")) {
                        try {
                            val parsed = gson.fromJson(trimmed, OverlayService.Companion.BattleDeepTraceFrame::class.java)
                            if (parsed != null) out.add(parsed)
                        } catch (_: Exception) {}
                    }
                }
            }
        } catch (_: Exception) {}
        out.sortBy { if (it.videoElapsedMs > 0L) it.videoElapsedMs else it.battleElapsedMs }
        return out
    }

    private fun findNearestTraceFrame(
        frames: List<OverlayService.Companion.BattleDeepTraceFrame>,
        targetMs: Long
    ): OverlayService.Companion.BattleDeepTraceFrame? {
        if (frames.isEmpty()) return null
        var lo = 0
        var hi = frames.size - 1
        var bestIdx = 0
        while (lo <= hi) {
            val mid = (lo + hi) ushr 1
            val f = frames[mid]
            val fMs = if (f.videoElapsedMs > 0L) f.videoElapsedMs else f.battleElapsedMs
            if (fMs <= targetMs) {
                bestIdx = mid
                lo = mid + 1
            } else {
                hi = mid - 1
            }
        }
        return frames[bestIdx]
    }

    private fun yuvImageToArgbBitmap(
        image: Image,
        reuseBitmap: Bitmap?,
        pixelBufferHolder: Array<IntArray?>
    ): Bitmap {
        val crop = image.cropRect
        val w = crop.width().coerceAtLeast(2)
        val h = crop.height().coerceAtLeast(2)
        val bmp = if (reuseBitmap != null && !reuseBitmap.isRecycled && reuseBitmap.width == w && reuseBitmap.height == h) {
            reuseBitmap
        } else {
            Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        }
        var argb = pixelBufferHolder[0]
        if (argb == null || argb.size != w * h) {
            argb = IntArray(w * h)
            pixelBufferHolder[0] = argb
        }

        val planes = image.planes
        val yBuf: ByteBuffer = planes[0].buffer
        val uBuf: ByteBuffer = planes[1].buffer
        val vBuf: ByteBuffer = planes[2].buffer

        val yRowStride = planes[0].rowStride
        val yPixStride = planes[0].pixelStride
        val uRowStride = planes[1].rowStride
        val uPixStride = planes[1].pixelStride
        val vRowStride = planes[2].rowStride
        val vPixStride = planes[2].pixelStride

        val yCap = yBuf.limit()
        val uCap = uBuf.limit()
        val vCap = vBuf.limit()

        var outIdx = 0
        for (row in 0 until h) {
            val srcY = crop.top + row
            val yRowOffset = srcY * yRowStride
            val uvRowOffset = (srcY ushr 1) * uRowStride
            val vRowOffset = (srcY ushr 1) * vRowStride
            for (col in 0 until w) {
                val srcX = crop.left + col
                val yIdx = (yRowOffset + srcX * yPixStride).coerceIn(0, yCap - 1)
                val uvCol = srcX ushr 1
                val uIdx = (uvRowOffset + uvCol * uPixStride).coerceIn(0, uCap - 1)
                val vIdx = (vRowOffset + uvCol * vPixStride).coerceIn(0, vCap - 1)

                val yVal = (yBuf.get(yIdx).toInt() and 0xFF) - 16
                val uVal = (uBuf.get(uIdx).toInt() and 0xFF) - 128
                val vVal = (vBuf.get(vIdx).toInt() and 0xFF) - 128

                val y1192 = if (yVal < 0) 0 else 1192 * yVal
                var r = y1192 + 1634 * vVal
                var g = y1192 - 833 * vVal - 400 * uVal
                var b = y1192 + 2066 * uVal

                r = (r ushr 10).coerceIn(0, 255)
                g = (g ushr 10).coerceIn(0, 255)
                b = (b ushr 10).coerceIn(0, 255)
                argb[outIdx++] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        bmp.setPixels(argb, 0, w, 0, 0, w, h)
        return bmp
    }

    private fun drawCreatorStageFrame(
        canvas: Canvas,
        videoBitmap: Bitmap,
        trace: OverlayService.Companion.BattleDeepTraceFrame?,
        req: ClipExportRequest
    ) {
        val w = OUT_WIDTH.toFloat()
        val h = OUT_HEIGHT.toFloat()
        val theme = req.theme
        val posColor = if (theme.isLight) Color.parseColor("#047857") else Color.parseColor("#34D399")
        val negColor = if (theme.isLight) Color.parseColor("#BE123C") else Color.parseColor("#FB7185")
        val warnColor = if (theme.isLight) Color.parseColor("#B45309") else Color.parseColor("#FBBF24")
        val infoColor = if (theme.isLight) Color.parseColor("#0369A1") else Color.parseColor("#38BDF8")

        // Stage background
        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, w, h,
                Color.parseColor("#060A12"), Color.parseColor("#0B1220"), Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, w, h, bgPaint)

        // Top Header Bar (y: 0..176)
        val topBarRect = RectF(20f, 20f, w - 20f, 174f)
        canvas.drawRoundRect(topBarRect, 18f, 18f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#111827") })
        canvas.drawRoundRect(topBarRect, 18f, 18f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 2f; color = withAlpha(infoColor, 140)
        })

        val cleanLeague = CreatorCardsAnalyticsEngine.cleanCreatorLeagueLabel(req.leagueLabel)
        val lgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = infoColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 24f
        }
        canvas.drawText(cleanLeague.uppercase(Locale.US), 38f, 62f, lgPaint)

        if (req.eloLabel.isNotBlank()) {
            val eloP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = posColor
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 24f
                textAlign = Paint.Align.RIGHT
            }
            canvas.drawText(req.eloLabel, w - 38f, 62f, eloP)
        }

        // Clutch Swing Banner Pill
        val swingBg = RectF(38f, 84f, w - 38f, 144f)
        canvas.drawRoundRect(swingBg, 14f, 14f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = withAlpha(warnColor, 42) })
        canvas.drawRoundRect(swingBg, 14f, 14f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 1.6f; color = withAlpha(warnColor, 180)
        })
        val swingP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = warnColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 24f
            textAlign = Paint.Align.CENTER
        }
        val swingTxt = if (req.swingBanner.length > 36) "${req.swingBanner.take(35)}…" else req.swingBanner
        canvas.drawText("🔥 $swingTxt", w / 2f, 123f, swingP)

        // Centered Gameplay Stage (y: 192..1000) preserving aspect ratio without cropping battle edges
        val stageTop = 192f
        val stageBottom = 1004f
        val stageW = w - 28f
        val stageH = stageBottom - stageTop
        val vidAspect = videoBitmap.width.toFloat() / max(1, videoBitmap.height).toFloat()
        var drawW = stageW
        var drawH = drawW / vidAspect
        if (drawH > stageH) {
            drawH = stageH
            drawW = drawH * vidAspect
        }
        val vx = (w - drawW) / 2f
        val vy = stageTop + (stageH - drawH) / 2f
        val videoDst = RectF(vx, vy, vx + drawW, vy + drawH)

        canvas.drawRoundRect(
            RectF(vx - 3f, vy - 3f, vx + drawW + 3f, vy + drawH + 3f),
            16f, 16f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE; strokeWidth = 2.5f; color = withAlpha(theme.accentColor, 175)
            }
        )
        canvas.drawBitmap(
            videoBitmap,
            Rect(0, 0, videoBitmap.width, videoBitmap.height),
            videoDst,
            Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        )

        // Smart Frosted IGN Blur (Hides Trainer handles only when !isCutsceneActive; keeps Pokemon names/shields crisp)
        val isCutscene = trace?.isCutsceneActive == true
        if (req.hideNames && !isCutscene) {
            val blurFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(232, 12, 19, 34) }
            val blurStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE; strokeWidth = 1.4f; color = Color.argb(170, 56, 189, 248)
            }
            val blurLbl = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#CBD5E1")
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textSize = 13f
                textAlign = Paint.Align.CENTER
            }
            for (nr in CreatorCardsAnalyticsEngine.HIDE_NAMES_IGN_NORMALIZED_RECTS) {
                val rx = vx + (nr.x * drawW).toFloat()
                val ry = vy + (nr.y * drawH).toFloat()
                val rw = (nr.w * drawW).toFloat()
                val rh = (nr.h * drawH).toFloat()
                val blurRect = RectF(rx, ry, rx + rw, ry + rh)
                canvas.drawRoundRect(blurRect, 7f, 7f, blurFill)
                canvas.drawRoundRect(blurRect, 7f, 7f, blurStroke)
                val fm = blurLbl.fontMetrics
                canvas.drawText("•••••", blurRect.centerX(), blurRect.centerY() - (fm.ascent + fm.descent) / 2f, blurLbl)
            }
        }

        // Bottom Synced Duel Scope HUD Bar (y: 1020..1260)
        val hudRect = RectF(20f, 1020f, w - 20f, 1260f)
        canvas.drawRoundRect(hudRect, 18f, 18f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#111827") })
        canvas.drawRoundRect(hudRect, 18f, 18f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 2f; color = withAlpha(posColor, 140)
        })

        val uName = CreatorCardsAnalyticsEngine.formatShadowShortName(trace?.activeUserSpecies?.ifBlank { "You" } ?: "You")
        val oName = CreatorCardsAnalyticsEngine.formatShadowShortName(trace?.activeOppSpecies?.ifBlank { "Opponent" } ?: "Opponent")
        val uHp = (trace?.committedUserHpPct ?: 100).coerceIn(0, 100)
        val oHp = (trace?.committedOppHpPct ?: 100).coerceIn(0, 100)
        val uEn = (trace?.userEnergy ?: 0).coerceIn(0, 100)
        val oEn = (trace?.oppEnergy ?: 0).coerceIn(0, 100)
        val uSh = (trace?.userShields ?: 0).coerceIn(0, 2)
        val oSh = (trace?.oppShields ?: 0).coerceIn(0, 2)

        val halfW = (w - 84f) / 2f
        val leftX = 38f
        val rightX = 38f + halfW + 16f

        val monTitleP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 21f
        }
        val statMonoP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#CBD5E1")
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textSize = 19f
        }

        // Player column
        canvas.drawText("YOU • ${uName.take(14)}", leftX, 1058f, monTitleP)
        drawHpBar(canvas, leftX, 1072f, halfW, 18f, uHp, posColor)
        canvas.drawText("HP $uHp%  •  ${uEn}E  •  ${"🛡️".repeat(uSh).ifEmpty { "0🛡️" }}", leftX, 1118f, statMonoP)

        // Opponent column
        canvas.drawText("OPP • ${oName.take(14)}", rightX, 1058f, monTitleP)
        drawHpBar(canvas, rightX, 1072f, halfW, 18f, oHp, negColor)
        canvas.drawText("HP $oHp%  •  ${oEn}E  •  ${"🛡️".repeat(oSh).ifEmpty { "0🛡️" }}", rightX, 1118f, statMonoP)

        // Pacing / Coach Action line
        val actionTxt = when {
            !trace?.pendingChargeActor.isNullOrBlank() -> "⚡ CHARGED MOVE CUTSCENE (${trace?.pendingChargeActor?.uppercase(Locale.US)})"
            !trace?.recommendedAction.isNullOrBlank() -> "🎯 ${trace?.recommendedAction}: ${trace?.recommendedGoal.orEmpty()}".trim()
            else -> "Duel Scope Synced H.264 Highlight"
        }
        val actRect = RectF(38f, 1140f, w - 38f, 1196f)
        canvas.drawRoundRect(actRect, 12f, 12f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#1E293B") })
        val actP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = infoColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 20f
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText(if (actionTxt.length > 44) "${actionTxt.take(43)}…" else actionTxt, w / 2f, 1175f, actP)

        // Bottom watermark
        val wmP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = theme.accentColor
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textSize = 18f
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText("SILPHSCOPE PVP  •  silphscopepvp.com", w / 2f, 1236f, wmP)
    }

    private fun drawHpBar(canvas: Canvas, x: Float, y: Float, w: Float, h: Float, pct: Int, fillCol: Int) {
        val bg = RectF(x, y, x + w, y + h)
        canvas.drawRoundRect(bg, h / 2f, h / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0F172A") })
        val fillW = (w * (pct.coerceIn(0, 100) / 100f)).coerceAtLeast(if (pct > 0) h else 0f)
        if (fillW > 0f) {
            val fg = RectF(x, y, x + fillW, y + h)
            canvas.drawRoundRect(fg, h / 2f, h / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillCol })
        }
    }

    suspend fun export9x16HighlightClip(
        context: Context,
        req: ClipExportRequest,
        onProgress: (Float) -> Unit,
        isCancelled: () -> Boolean
    ): ClipExportResult = withContext(Dispatchers.IO) {
        require(req.sourceMp4.exists()) { "Source DVR video file missing." }
        val clipsDir = File(context.cacheDir, "shared_clips")
        if (!clipsDir.exists()) clipsDir.mkdirs()
        // Keep clip cache clean (max 6 files)
        val existing = clipsDir.listFiles()?.sortedBy { it.lastModified() }.orEmpty()
        if (existing.size > 6) {
            existing.take(existing.size - 6).forEach { try { it.delete() } catch (_: Exception) {} }
        }
        val outFile = File(clipsDir, "silphscope_clip_${System.currentTimeMillis()}.mp4")

        val traceFrames = parseTraceFrames(req.traceFile)
        val extractor = MediaExtractor()
        var decoder: MediaCodec? = null
        var encoder: MediaCodec? = null
        var encoderSurface: Surface? = null
        var muxer: MediaMuxer? = null
        var reusableBitmap: Bitmap? = null
        val pixelHolder: Array<IntArray?> = arrayOf(null)

        try {
            extractor.setDataSource(req.sourceMp4.absolutePath)
            var videoTrackIdx = -1
            var inputFormat: MediaFormat? = null
            for (i in 0 until extractor.trackCount) {
                val fmt = extractor.getTrackFormat(i)
                val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
                if (mime.startsWith("video/")) {
                    videoTrackIdx = i
                    inputFormat = fmt
                    break
                }
            }
            require(videoTrackIdx >= 0 && inputFormat != null) { "No video track found in DVR MP4." }
            extractor.selectTrack(videoTrackIdx)

            val durUs = if (inputFormat.containsKey(MediaFormat.KEY_DURATION)) {
                inputFormat.getLong(MediaFormat.KEY_DURATION)
            } else 90_000_000L

            val ratio = if (req.mp4TimeCompressionRatio.isFinite() && req.mp4TimeCompressionRatio > 0.05) {
                req.mp4TimeCompressionRatio
            } else 1.0
            val startUs = ((req.startSec / ratio) * 1_000_000.0).roundToInt().toLong().coerceIn(0L, max(0L, durUs - 1_000_000L))
            val endUs = ((req.endSec / ratio) * 1_000_000.0).roundToInt().toLong().coerceIn(startUs + 1_000_000L, durUs)
            val spanUs = max(1L, endUs - startUs)

            extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

            val decMime = inputFormat.getString(MediaFormat.KEY_MIME) ?: MediaFormat.MIMETYPE_VIDEO_AVC
            inputFormat.setInteger(
                MediaFormat.KEY_COLOR_FORMAT,
                MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible
            )
            decoder = MediaCodec.createDecoderByType(decMime)
            decoder.configure(inputFormat, null, null, 0)
            decoder.start()

            // Configure H.264 720x1280 @ 30fps encoder with Surface input
            fun configureEncoder(bitrate: Int): MediaCodec {
                val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
                val outFmt = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, OUT_WIDTH, OUT_HEIGHT).apply {
                    setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
                    setInteger(MediaFormat.KEY_BIT_RATE, bitrate)
                    setInteger(MediaFormat.KEY_FRAME_RATE, OUT_FPS)
                    setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        setInteger(MediaFormat.KEY_MAX_B_FRAMES, 0)
                    }
                }
                enc.configure(outFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                return enc
            }

            encoder = try {
                configureEncoder(3_200_000)
            } catch (_: Exception) {
                configureEncoder(2_000_000)
            }
            encoderSurface = encoder.createInputSurface()
            encoder.start()

            muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            var muxerTrackIdx = -1
            var muxerStarted = false
            var encodedFrameCount = 0

            fun drainEncoder(endOfStream: Boolean) {
                if (endOfStream) {
                    try { encoder.signalEndOfInputStream() } catch (_: Exception) {}
                }
                val encInfo = MediaCodec.BufferInfo()
                while (true) {
                    val outIdx = encoder.dequeueOutputBuffer(encInfo, if (endOfStream) 10_000L else 0L)
                    if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                        if (!endOfStream) break
                    } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        if (!muxerStarted) {
                            muxerTrackIdx = muxer.addTrack(encoder.outputFormat)
                            muxer.start()
                            muxerStarted = true
                        }
                    } else if (outIdx >= 0) {
                        val buf = encoder.getOutputBuffer(outIdx)
                        if (buf != null && encInfo.size > 0) {
                            if ((encInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
                                encInfo.size = 0
                            } else if (muxerStarted && muxerTrackIdx >= 0) {
                                buf.position(encInfo.offset)
                                buf.limit(encInfo.offset + encInfo.size)
                                encInfo.presentationTimeUs = encodedFrameCount * FRAME_INTERVAL_US
                                muxer.writeSampleData(muxerTrackIdx, buf, encInfo)
                                encodedFrameCount++
                            }
                        }
                        encoder.releaseOutputBuffer(outIdx, false)
                        if ((encInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break
                    }
                }
            }

            val decInfo = MediaCodec.BufferInfo()
            var decInputDone = false
            var decOutputDone = false
            var drawnFrames = 0
            var nextTargetSampleUs = startUs

            while (!decOutputDone) {
                if (isCancelled()) {
                    throw IllegalStateException("Clip export cancelled by user.")
                }

                if (!decInputDone) {
                    val inIdx = decoder.dequeueInputBuffer(10_000L)
                    if (inIdx >= 0) {
                        val inBuf = decoder.getInputBuffer(inIdx)
                        val sampleSize = if (inBuf != null) extractor.readSampleData(inBuf, 0) else -1
                        val sampleTime = extractor.sampleTime
                        if (sampleSize < 0 || sampleTime > endUs + 500_000L) {
                            decoder.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            decInputDone = true
                        } else {
                            decoder.queueInputBuffer(inIdx, 0, sampleSize, sampleTime, 0)
                            extractor.advance()
                        }
                    }
                }

                val outIdx = decoder.dequeueOutputBuffer(decInfo, 10_000L)
                if (outIdx >= 0) {
                    val ptsUs = decInfo.presentationTimeUs
                    val eos = (decInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
                    val inRange = !eos && ptsUs >= startUs && ptsUs <= endUs && decInfo.size > 0
                    if (inRange) {
                        val img = decoder.getOutputImage(outIdx)
                        if (img != null) {
                            try {
                                reusableBitmap = yuvImageToArgbBitmap(img, reusableBitmap, pixelHolder)
                                val realTimeMs = ((ptsUs / 1000.0) * ratio).roundToInt().toLong()
                                val nearestTrace = findNearestTraceFrame(traceFrames, realTimeMs)

                                // Emit 1 or more 30fps frames if source DVR was recorded at 15fps
                                val repeats = if (ptsUs >= nextTargetSampleUs) {
                                    var cnt = 0
                                    while (nextTargetSampleUs <= ptsUs && cnt < 4) {
                                        cnt++
                                        nextTargetSampleUs += FRAME_INTERVAL_US
                                    }
                                    cnt.coerceAtLeast(1)
                                } else 1

                                for (rep in 0 until repeats) {
                                    val c = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                        encoderSurface.lockHardwareCanvas()
                                    } else {
                                        encoderSurface.lockCanvas(null)
                                    }
                                    try {
                                        drawCreatorStageFrame(c, reusableBitmap!!, nearestTrace, req)
                                    } finally {
                                        encoderSurface.unlockCanvasAndPost(c)
                                    }
                                    drainEncoder(false)
                                    drawnFrames++
                                }

                                val frac = ((ptsUs - startUs).toFloat() / spanUs.toFloat()).coerceIn(0f, 0.98f)
                                onProgress(frac)
                            } finally {
                                img.close()
                            }
                        }
                    }
                    decoder.releaseOutputBuffer(outIdx, false)
                    if (eos || ptsUs > endUs) {
                        decOutputDone = true
                    }
                }
            }

            drainEncoder(true)
            onProgress(1f)
            val actualDurSec = max(1.0, drawnFrames.toDouble() / OUT_FPS.toDouble())
            ClipExportResult(outputFile = outFile, durationSec = actualDurSec, frameCount = drawnFrames)
        } finally {
            try { reusableBitmap?.recycle() } catch (_: Exception) {}
            try { decoder?.stop() } catch (_: Exception) {}
            try { decoder?.release() } catch (_: Exception) {}
            try { encoder?.stop() } catch (_: Exception) {}
            try { encoder?.release() } catch (_: Exception) {}
            try { encoderSurface?.release() } catch (_: Exception) {}
            try { muxer?.stop() } catch (_: Exception) {}
            try { muxer?.release() } catch (_: Exception) {}
            try { extractor.release() } catch (_: Exception) {}
        }
    }

    fun saveClipToGallery(
        context: Context,
        mp4File: File,
        displayName: String = "silphscope_highlight_${System.currentTimeMillis()}.mp4"
    ): Pair<Boolean, String> {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, displayName)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/SilphScope PvP")
            put(MediaStore.Video.Media.IS_PENDING, 1)
        }
        val itemUri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
            ?: return false to "❌ Unable to create MediaStore video entry."
        return try {
            val out = resolver.openOutputStream(itemUri)
                ?: throw IllegalStateException("Failed to open video output stream.")
            out.use { os ->
                mp4File.inputStream().use { ins -> ins.copyTo(os) }
                os.flush()
            }
            resolver.update(itemUri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
            true to "💾 Saved $displayName to Movies/SilphScope PvP!"
        } catch (e: Exception) {
            try { resolver.delete(itemUri, null, null) } catch (_: Exception) {}
            false to "❌ Failed to save video: ${e.message ?: "unknown error"}"
        }
    }

    fun launchShareClipIntent(
        context: Context,
        mp4File: File,
        chooserTitle: String = "Share 9:16 Highlight Clip",
        caption: String = "Check out my clutch battle highlight on SilphScope PvP!"
    ) {
        val uri: Uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", mp4File)
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "video/mp4"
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
