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
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.resume
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

import com.gbl.overlay.OverlayService.*
import com.gbl.overlay.OverlayService.Companion.APP_VERSION
import com.gbl.overlay.OverlayService.Companion.activeAlwaysOnDvrEnabled
import com.gbl.overlay.OverlayService.Companion.activeDvrRecordingMode
import com.gbl.overlay.OverlayService.Companion.activeOneBattleDvrArmed
import com.gbl.overlay.OverlayService.Companion.activeOneBattleDvrFrames
import com.gbl.overlay.OverlayService.Companion.activeOneBattleDvrRecording
import com.gbl.overlay.OverlayService.Companion.activeShowOneBattleDvrBtn
import com.gbl.overlay.OverlayService.Companion.isBattleIntroCountdownActive
import com.gbl.overlay.OverlayService.Companion.AiTelemetryBattleRecordV510
import com.gbl.overlay.OverlayService.Companion.BattleDeepTraceFrame
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_ARM_ONE_BATTLE_DVR

// =============================================================================
// BattleDvrEngine.kt - v6.07 1-Battle Hardware H.264 DVR & Frame-Synced
// Deep Analysis Trace Engine
// =============================================================================

// =========================================================================
// v6.07: 1-BATTLE HARDWARE H.264 DVR & FRAME-SYNCED DEEP TRACE ENGINE
// =========================================================================

private val dvrBannerRectReusable = RectF(4f, 2f, 46f, 16f)
private val dvrStampCharsReusable = charArrayOf('#', '0', '0', '0', '0')
private val dvrTraceLineBuilderTl: ThreadLocal<StringBuilder> = ThreadLocal.withInitial { StringBuilder(2048) }

private fun appendJsonEscapedString(sb: StringBuilder, value: String) {
    sb.append('"')
    for (i in 0 until value.length) {
        when (val ch = value[i]) {
            '"' -> sb.append("\\\"")
            '\\' -> sb.append("\\\\")
            '\b' -> sb.append("\\b")
            '\u000C' -> sb.append("\\f")
            '\n' -> sb.append("\\n")
            '\r' -> sb.append("\\r")
            '\t' -> sb.append("\\t")
            else -> {
                if (ch.code < 0x20) {
                    sb.append("\\u00")
                    val hi = (ch.code ushr 4) and 0xF
                    val lo = ch.code and 0xF
                    sb.append(if (hi < 10) ('0' + hi) else ('a' + hi - 10))
                    sb.append(if (lo < 10) ('0' + lo) else ('a' + lo - 10))
                } else {
                    sb.append(ch)
                }
            }
        }
    }
    sb.append('"')
}

private fun appendJsonFiniteFloat(sb: StringBuilder, value: Float) {
    if (value.isNaN() || value.isInfinite()) {
        sb.append("0.0")
    } else {
        sb.append(value)
    }
}

private fun appendJsonIntList(sb: StringBuilder, list: List<Int>) {
    sb.append('[')
    for (i in list.indices) {
        if (i > 0) sb.append(',')
        sb.append(list[i])
    }
    sb.append(']')
}

private fun appendJsonBooleanList(sb: StringBuilder, list: List<Boolean>) {
    sb.append('[')
    for (i in list.indices) {
        if (i > 0) sb.append(',')
        sb.append(list[i])
    }
    sb.append(']')
}

private fun appendJsonStringList(sb: StringBuilder, list: List<String>) {
    sb.append('[')
    for (i in list.indices) {
        if (i > 0) sb.append(',')
        appendJsonEscapedString(sb, list[i])
    }
    sb.append(']')
}

private fun appendJsonFloatList(sb: StringBuilder, list: List<Float>) {
    sb.append('[')
    for (i in list.indices) {
        if (i > 0) sb.append(',')
        appendJsonFiniteFloat(sb, list[i])
    }
    sb.append(']')
}

internal fun appendBattleDeepTraceFrameJson(sb: StringBuilder, f: BattleDeepTraceFrame) {
    sb.append("{\"frameIdx\":").append(f.frameIdx)
    sb.append(",\"timestampMs\":").append(f.timestampMs)
    sb.append(",\"videoElapsedMs\":").append(f.videoElapsedMs)
    sb.append(",\"battleElapsedMs\":").append(f.battleElapsedMs)
    sb.append(",\"rawUserHpPct\":").append(f.rawUserHpPct)
    sb.append(",\"committedUserHpPct\":").append(f.committedUserHpPct)
    sb.append(",\"userHpRowY\":").append(f.userHpRowY)
    sb.append(",\"rawOppHpPct\":").append(f.rawOppHpPct)
    sb.append(",\"committedOppHpPct\":").append(f.committedOppHpPct)
    sb.append(",\"oppHpRowY\":").append(f.oppHpRowY)
    sb.append(",\"leftCircleFillPct\":").append(f.leftCircleFillPct)
    sb.append(",\"rightCircleFillPct\":").append(f.rightCircleFillPct)
    sb.append(",\"userEnergy\":").append(f.userEnergy)
    sb.append(",\"oppEnergy\":").append(f.oppEnergy)
    sb.append(",\"energySource\":"); appendJsonEscapedString(sb, f.energySource)
    sb.append(",\"userEnergyMeter\":").append(f.userEnergyMeter)
    sb.append(",\"userEnergyHp\":").append(f.userEnergyHp)
    sb.append(",\"userConfMeter\":").append(f.userConfMeter)
    sb.append(",\"userConfHp\":").append(f.userConfHp)
    sb.append(",\"oppEnergyMeter\":").append(f.oppEnergyMeter)
    sb.append(",\"oppEnergyHp\":").append(f.oppEnergyHp)
    sb.append(",\"oppConfMeter\":").append(f.oppConfMeter)
    sb.append(",\"oppConfHp\":").append(f.oppConfHp)
    sb.append(",\"oppHpPromoTag\":"); appendJsonEscapedString(sb, f.oppHpPromoTag)
    sb.append(",\"userShields\":").append(f.userShields)
    sb.append(",\"oppShields\":").append(f.oppShields)
    sb.append(",\"userBalls\":").append(f.userBalls)
    sb.append(",\"oppBalls\":").append(f.oppBalls)
    sb.append(",\"activeUserIdx\":").append(f.activeUserIdx)
    sb.append(",\"activeOppIdx\":").append(f.activeOppIdx)
    sb.append(",\"activeUserSpecies\":"); appendJsonEscapedString(sb, f.activeUserSpecies)
    sb.append(",\"activeOppSpecies\":"); appendJsonEscapedString(sb, f.activeOppSpecies)
    sb.append(",\"isCutsceneActive\":").append(f.isCutsceneActive)
    sb.append(",\"pendingChargeActor\":"); appendJsonEscapedString(sb, f.pendingChargeActor)
    sb.append(",\"isTopCountdownActive\":").append(f.isTopCountdownActive)
    sb.append(",\"isIntroCountdownActive\":").append(f.isIntroCountdownActive)
    sb.append(",\"playerSwapRemainingSec\":").append(f.playerSwapRemainingSec)
    sb.append(",\"oppSwapRemainingSec\":").append(f.oppSwapRemainingSec)
    sb.append(",\"ocrOppTopText\":"); appendJsonEscapedString(sb, f.ocrOppTopText)
    sb.append(",\"ocrUserTopText\":"); appendJsonEscapedString(sb, f.ocrUserTopText)
    sb.append(",\"ocrMidBannerText\":"); appendJsonEscapedString(sb, f.ocrMidBannerText)
    sb.append(",\"ocrBottomMovesText\":"); appendJsonEscapedString(sb, f.ocrBottomMovesText)
    sb.append(",\"recommendedPhase\":"); appendJsonEscapedString(sb, f.recommendedPhase)
    sb.append(",\"recommendedAction\":"); appendJsonEscapedString(sb, f.recommendedAction)
    sb.append(",\"recommendedGoal\":"); appendJsonEscapedString(sb, f.recommendedGoal)
    sb.append(",\"userAtkStage\":").append(f.userAtkStage)
    sb.append(",\"userDefStage\":").append(f.userDefStage)
    sb.append(",\"userDisguiseBusted\":").append(f.userDisguiseBusted)
    sb.append(",\"oppAtkStage\":").append(f.oppAtkStage)
    sb.append(",\"oppDefStage\":").append(f.oppDefStage)
    sb.append(",\"oppDisguiseBusted\":").append(f.oppDisguiseBusted)
    sb.append(",\"userSlotHpPct\":"); appendJsonIntList(sb, f.userSlotHpPct)
    sb.append(",\"oppSlotHpPct\":"); appendJsonIntList(sb, f.oppSlotHpPct)
    sb.append(",\"userSlotEnergy\":"); appendJsonIntList(sb, f.userSlotEnergy)
    sb.append(",\"oppSlotEnergy\":"); appendJsonIntList(sb, f.oppSlotEnergy)
    sb.append(",\"userSlotAtkStage\":"); appendJsonIntList(sb, f.userSlotAtkStage)
    sb.append(",\"userSlotDefStage\":"); appendJsonIntList(sb, f.userSlotDefStage)
    sb.append(",\"oppSlotAtkStage\":"); appendJsonIntList(sb, f.oppSlotAtkStage)
    sb.append(",\"oppSlotDefStage\":"); appendJsonIntList(sb, f.oppSlotDefStage)
    sb.append(",\"userSlotMorpekoHangry\":"); appendJsonBooleanList(sb, f.userSlotMorpekoHangry)
    sb.append(",\"oppSlotMorpekoHangry\":"); appendJsonBooleanList(sb, f.oppSlotMorpekoHangry)
    sb.append(",\"oppSlotConfirmedChargedMoves\":[")
    for (i in f.oppSlotConfirmedChargedMoves.indices) {
        if (i > 0) sb.append(',')
        appendJsonStringList(sb, f.oppSlotConfirmedChargedMoves[i])
    }
    sb.append(']')
    sb.append(",\"revealedOppSpecies\":"); appendJsonStringList(sb, f.revealedOppSpecies)
    sb.append(",\"userSlotEverOnField\":"); appendJsonBooleanList(sb, f.userSlotEverOnField)
    sb.append(",\"oppShadowEligible\":").append(f.oppShadowEligible)
    sb.append(",\"oppShadowVerified\":").append(f.oppShadowVerified)
    sb.append(",\"oppShadowLocked\":").append(f.oppShadowLocked)
    sb.append(",\"oppShadowSource\":"); appendJsonEscapedString(sb, f.oppShadowSource)
    sb.append(",\"oppFormVerified\":").append(f.oppFormVerified)
    sb.append(",\"oppFormLocked\":").append(f.oppFormLocked)
    sb.append(",\"oppFormSource\":"); appendJsonEscapedString(sb, f.oppFormSource)
    f.oppFormLockTier?.let { sb.append(",\"oppFormLockTier\":").append(it) }
    f.oppVisualBadgeTypes?.let { sb.append(",\"oppVisualBadgeTypes\":"); appendJsonStringList(sb, it) }
    f.oppVisual3dForm?.let { sb.append(",\"oppVisual3dForm\":"); appendJsonEscapedString(sb, it) }
    f.oppVisual3dConf?.let { sb.append(",\"oppVisual3dConf\":"); appendJsonFiniteFloat(sb, it) }
    f.oppVisual3dFeatures?.let { sb.append(",\"oppVisual3dFeatures\":"); appendJsonFloatList(sb, it) }
    sb.append(",\"oppAuraDensity\":"); appendJsonFiniteFloat(sb, f.oppAuraDensity)
    sb.append(",\"oppAuraFlicker\":"); appendJsonFiniteFloat(sb, f.oppAuraFlicker)
    sb.append(",\"oppObservedCp\":").append(f.oppObservedCp)
    sb.append(",\"oppBestGuessIvs\":"); appendJsonEscapedString(sb, f.oppBestGuessIvs)
    sb.append(",\"oppFastMoveResolved\":"); appendJsonEscapedString(sb, f.oppFastMoveResolved)
    sb.append(",\"oppFastMoveStatus\":"); appendJsonEscapedString(sb, f.oppFastMoveStatus)
    sb.append(",\"liveMyBpDeltaHp\":").append(f.liveMyBpDeltaHp)
    sb.append(",\"liveOppBpDeltaHp\":").append(f.liveOppBpDeltaHp)
    sb.append(",\"phasePlayerTurns\":").append(f.phasePlayerTurns)
    sb.append(",\"phaseOppTurns\":").append(f.phaseOppTurns)
    sb.append('}')
}

internal fun OverlayService.toggleArmOneBattleDvrFromOverlay() {
    if (!OverlayService.hasCustomScreenNameForVideoLoggingStatic(prefs)) {
        activeOneBattleDvrArmed = false
        prefs.edit().putBoolean(PREFS_KEY_ARM_ONE_BATTLE_DVR, false).apply()
        showBattleToast("⚠️ Video logging requires a custom ID (not a random ID). Set a custom ID in App Settings first.")
        recalculateAndPushBattleData()
        return
    }
    if (!activeShowOneBattleDvrBtn && activeDvrRecordingMode != OverlayService.DVR_MODE_VIP_AUTO && !activeOneBattleDvrRecording) {
        showBattleToast("Enable '1-Battle DVR Button' in App Settings first.")
        return
    }
    val nextArmed = !activeOneBattleDvrArmed
    activeOneBattleDvrArmed = nextArmed
    prefs.edit().putBoolean(PREFS_KEY_ARM_ONE_BATTLE_DVR, nextArmed).apply()
    if (activeOneBattleDvrRecording) {
        if (nextArmed) {
            showBattleToast("🚩 Flagged Battle for Diagnostic Video & Deep Trace Upload")
        } else {
            showBattleToast("⚪ Cleared Manual Diagnostic Flag (Battle DVR still recording)")
        }
    } else {
        if (nextArmed) {
            showBattleToast("🎥 DVR Armed for 1 Battle (Starts on Countdown)")
        } else {
            showBattleToast("⚪ DVR Disarmed")
        }
    }
    recalculateAndPushBattleData()
    if (nextArmed && ((isBattleActive && !isWaitingForOpponent) || isBattleIntroCountdownActive)) {
        ensureDvrFrameTickerRunning()
    }
}

private val dvrBannerBgPaint by lazy {
    Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(145, 9, 13, 22)
        style = Paint.Style.FILL
    }
}
private val dvrBannerBorderPaint by lazy {
    Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(130, 56, 189, 248)
        style = Paint.Style.STROKE
        strokeWidth = 1.0f
    }
}
private val dvrBannerTextPaint by lazy {
    Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(220, 226, 232, 240)
        textSize = 10.5f
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }
}

internal fun OverlayService.buildDvrTraceSnapshot(nowMs: Long): BattleDeepTraceFrame {
    val uIdx = (currentPreset?.pokemon?.indexOfFirst { it.name.equals(activeUserPokemonName, ignoreCase = true) } ?: 0).coerceIn(0, 2)
    val activeOppBase = FormResolver.extractBaseSpecies(activeOpponentName).lowercase()
    val dvrOpponentsSnap: List<String>
    val snapRecommendedPhase: String
    val snapRecommendedAction: String
    val snapRecommendedGoal: String
    synchronized(dvrStateLock) {
        dvrOpponentsSnap = detectedOpponents.toList()
        snapRecommendedPhase = lastRecommendedPhase
        snapRecommendedAction = lastRecommendedAction
        snapRecommendedGoal = lastRecommendedGoal
    }
    val oIdx = if (dvrOpponentsSnap.isNotEmpty()) {
        dvrOpponentsSnap.indexOfFirst {
            FormResolver.extractBaseSpecies(it).equals(activeOppBase, ignoreCase = true)
        }.let { if (it in 0..2) it else 0 }
    } else 0

    val battleElapsed = if (battleClockAnchorMs > 0L) (nowMs - battleClockAnchorMs).coerceAtLeast(0L) else 0L
    val pSwapRem = if (playerSwapEndTimeMs > nowMs) ceil((playerSwapEndTimeMs - nowMs) / 1000.0).toInt() else 0
    val oSwapRem = if (oppSwapEndTimeMs > nowMs) ceil((oppSwapEndTimeMs - nowMs) / 1000.0).toInt() else 0
    val oLocked = activeOppBase.isNotEmpty() && userManualShadowLocks.containsKey(activeOppBase)
    val oVerified = oLocked || (activeOppBase.isNotEmpty() && autoVerifiedShadowStates.containsKey(activeOppBase))
    val oSrc = if (oLocked) "MANUAL" else autoShadowProvenance[activeOppBase].orEmpty()
    val activeLg = currentPreset?.league ?: "MASTER LEAGUE"
    val oShadElig = activeOppBase.isEmpty() || FormResolver.isShadowEligibleVariant(
        getPokemonMeta(activeOpponentName, activeLg, false)
    )
    val oFmLocked = activeOppBase.isNotEmpty() && userManualFormLocks.containsKey(activeOppBase)
    val oFmVer = oFmLocked || (activeOppBase.isNotEmpty() && autoVerifiedForms.containsKey(activeOppBase))
    val oFmSrc = if (oFmLocked) "MANUAL" else autoFormProvenance[activeOppBase].orEmpty()
    val oCp = oppSlotObservedCp.getOrElse(oIdx) { -1 }
    val oFastOvr = detectedOppFastMoveOverride.getOrNull(oIdx)?.trim().orEmpty()
    val oFastSt = oppFastMoveStatus.getOrElse(oIdx) { "UNCONFIRMED" }
    val oBgIvs = if (activeOppBase.isNotEmpty() && oCp > 0) {
        IvMatrixEngine.resolveBestGuessOpponentIvProfile(
            speciesName = activeOpponentName,
            league = activeLg,
            isShadow = isOpponentShadow,
            observedCp = oCp
        )?.bestGuessIvs.orEmpty()
    } else ""

    val oFmTier = OverlayService.resolveFormLockTierForProvenanceStatic(if (oFmLocked) "MANUAL" else oFmSrc)
    val oVisBadge = sampledOppTypeBadge.takeIf { it.valid }?.matchedTypes?.takeIf { it.isNotEmpty() }
    val oVis3d = sampledOppSameType3d.takeIf { it.valid && !it.vfxContaminated }
    val oVis3dFeatures = if (OverlayService.ENABLE_VISUAL_FORM_CALIBRATION_LOGGING &&
        oVis3d != null &&
        oVis3d.features != null &&
        oIdx in 0..2 &&
        oppSlot3dCalibTraceCount[oIdx] < 12
    ) {
        oppSlot3dCalibTraceCount[oIdx]++
        oVis3d.features.toFloatList()
    } else null

    return BattleDeepTraceFrame(
        frameIdx = 0,
        timestampMs = nowMs,
        videoElapsedMs = 0L,
        battleElapsedMs = battleElapsed,
        rawUserHpPct = sampledPlayerHpPct,
        committedUserHpPct = playerSlotHpPct.getOrElse(uIdx) { 100 },
        userHpRowY = sampledPlayerHpRowY,
        rawOppHpPct = sampledOppHpPct,
        committedOppHpPct = oppSlotHpPct.getOrElse(oIdx) { 100 },
        oppHpRowY = sampledOppHpRowY,
        leftCircleFillPct = sampledLeftChargeBtnFillPct,
        rightCircleFillPct = sampledRightChargeBtnFillPct,
        userEnergy = playerSlotEnergy.getOrElse(uIdx) { 0 },
        oppEnergy = oppSlotEnergy.getOrElse(oIdx) { 0 },
        energySource = lastEnergyMutationSource,
        userEnergyMeter = userSlotEnergyMeter.getOrElse(uIdx) { playerSlotEnergy.getOrElse(uIdx) { 0 } },
        userEnergyHp = userSlotEnergyHp.getOrElse(uIdx) { playerSlotEnergy.getOrElse(uIdx) { 0 } },
        userConfMeter = userSlotConfMeter.getOrElse(uIdx) { 90 },
        userConfHp = userSlotConfHp.getOrElse(uIdx) { 75 },
        oppEnergyMeter = oppSlotEnergyMeter.getOrElse(oIdx) { oppSlotEnergy.getOrElse(oIdx) { 0 } },
        oppEnergyHp = oppSlotEnergyHp.getOrElse(oIdx) { oppSlotEnergy.getOrElse(oIdx) { 0 } },
        oppConfMeter = oppSlotConfMeter.getOrElse(oIdx) { 88 },
        oppConfHp = oppSlotConfHp.getOrElse(oIdx) { 75 },
        oppHpPromoTag = oppSlotHpPromoBadge.getOrElse(oIdx) { "" },
        userShields = playerShieldsRemaining,
        oppShields = oppShieldsRemaining,
        userBalls = playerPokeballCount,
        oppBalls = oppPokeballCount,
        activeUserIdx = uIdx,
        activeOppIdx = oIdx,
        activeUserSpecies = activeUserPokemonName.orEmpty(),
        activeOppSpecies = formatOpponentNameWithShadow(activeOpponentName),
        userAtkStage = playerSlotAtkStage.getOrElse(uIdx) { 0 },
        userDefStage = playerSlotDefStage.getOrElse(uIdx) { 0 },
        userDisguiseBusted = playerSlotDisguiseBusted.getOrElse(uIdx) { false },
        oppAtkStage = oppSlotAtkStage.getOrElse(oIdx) { 0 },
        oppDefStage = oppSlotDefStage.getOrElse(oIdx) { 0 },
        oppDisguiseBusted = oppSlotDisguiseBusted.getOrElse(oIdx) { false },
        isCutsceneActive = pendingChargedAttackActor.isNotEmpty() || (sampledLeftChargeBtnFillPct == -1 && sampledRightChargeBtnFillPct == -1),
        pendingChargeActor = pendingChargedAttackActor,
        isTopCountdownActive = isTopCountdownCircleActive,
        isIntroCountdownActive = isBattleIntroCountdownActive,
        playerSwapRemainingSec = pSwapRem,
        oppSwapRemainingSec = oSwapRem,
        ocrOppTopText = cachedOcrOppLines.joinToString(" | ") { it.text },
        ocrUserTopText = cachedOcrPlayerTopLines.joinToString(" | ") { it.text },
        ocrMidBannerText = cachedOcrMidBannerLines.joinToString(" | ") { it.text },
        ocrBottomMovesText = cachedOcrPlayerMoveLines.joinToString(" | ") { it.text },
        recommendedPhase = snapRecommendedPhase,
        recommendedAction = snapRecommendedAction,
        recommendedGoal = snapRecommendedGoal,
        userSlotHpPct = playerSlotHpPct.toList(),
        oppSlotHpPct = oppSlotHpPct.toList(),
        userSlotEnergy = playerSlotEnergy.toList(),
        oppSlotEnergy = oppSlotEnergy.toList(),
        userSlotAtkStage = playerSlotAtkStage.toList(),
        userSlotDefStage = playerSlotDefStage.toList(),
        oppSlotAtkStage = oppSlotAtkStage.toList(),
        oppSlotDefStage = oppSlotDefStage.toList(),
        userSlotMorpekoHangry = playerSlotMorpekoHangry.toList(),
        oppSlotMorpekoHangry = oppSlotMorpekoHangry.toList(),
        oppSlotConfirmedChargedMoves = (0..2).map { idx ->
            confirmedOppChargedMoves.getOrNull(idx)?.toList() ?: emptyList()
        },
        revealedOppSpecies = dvrOpponentsSnap.map { formatOpponentNameWithShadow(it) },
        userSlotEverOnField = playerSlotEverOnField.toList(),
        oppShadowEligible = oShadElig,
        oppShadowVerified = oVerified,
        oppShadowLocked = oLocked,
        oppShadowSource = oSrc,
        oppFormVerified = oFmVer,
        oppFormLocked = oFmLocked,
        oppFormSource = oFmSrc,
        oppFormLockTier = oFmTier,
        oppVisualBadgeTypes = oVisBadge,
        oppVisual3dForm = oVis3d?.matchedVariantName?.takeIf { it.isNotBlank() },
        oppVisual3dConf = oVis3d?.confidence,
        oppVisual3dFeatures = oVis3dFeatures,
        oppAuraDensity = oppSlotLastAuraDensity.getOrElse(oIdx) { 0f },
        oppAuraFlicker = oppSlotLastAuraFlicker.getOrElse(oIdx) { 0f },
        oppObservedCp = oCp,
        oppBestGuessIvs = oBgIvs,
        oppFastMoveResolved = oFastOvr,
        oppFastMoveStatus = oFastSt,
        liveMyBpDeltaHp = oppSlotLiveOutBpDeltaHp.getOrElse(oIdx) { 0 },
        liveOppBpDeltaHp = oppSlotLiveInBpDeltaHp.getOrElse(oIdx) { 0 },
        phasePlayerTurns = phasePlayerTurns,
        phaseOppTurns = phaseOppTurns
    )
}

internal fun OverlayService.ensureDvrFrameTickerRunning() {
    val handler = dvrHandler ?: return
    if (isDvrTickerScheduled) return
    val inBattleWindow = ((isBattleActive && !isWaitingForOpponent) || isBattleIntroCountdownActive) && mediaProjection != null
    val canRecordNow = inBattleWindow && (activeOneBattleDvrRecording || activeAlwaysOnDvrEnabled || activeOneBattleDvrArmed)
    if (!canRecordNow) return
    isDvrTickerScheduled = true
    handler.post(dvrFrameTickRunnable)
}

internal fun OverlayService.stopDvrFrameTickerLocked() {
    isDvrTickerScheduled = false
    dvrTickerAnchorUptimeMs = 0L
    dvrTickerStepIndex = 0L
    dvrHandler?.removeCallbacks(dvrFrameTickRunnable)
}

internal fun OverlayService.runDvrFrameTickOnHandler() {
    val handler = dvrHandler
    val inBattleWindow = ((isBattleActive && !isWaitingForOpponent) || isBattleIntroCountdownActive) && mediaProjection != null
    val canRecordNow = inBattleWindow && (activeOneBattleDvrRecording || activeAlwaysOnDvrEnabled || activeOneBattleDvrArmed)
    if (handler == null || !canRecordNow) {
        stopDvrFrameTickerLocked()
        return
    }

    val nowMs = System.currentTimeMillis()
    if (nowMs - lastBattleResetTimeMs < 600L) {
        dvrTickerAnchorUptimeMs = 0L
        dvrTickerStepIndex = 0L
        isDvrTickerScheduled = true
        handler.postDelayed(dvrFrameTickRunnable, 50L)
        return
    }

    val targetDims = resolveDvrTargetDimensions(544)
    if (targetDims == null || (!hasValidCachedFrame && synchronized(captureLock) { refreshCapturedScreenLocked() } == null)) {
        isDvrTickerScheduled = true
        handler.postDelayed(dvrFrameTickRunnable, 16L)
        return
    }
    val (targetW, targetH) = targetDims

    try {
        if (!activeOneBattleDvrRecording) {
            startDvrEncoderLocked(targetW, targetH, nowMs)
        }
        if (!activeOneBattleDvrRecording) {
            stopDvrFrameTickerLocked()
            return
        }
        if (dvrTickerAnchorUptimeMs <= 0L) {
            dvrTickerAnchorUptimeMs = android.os.SystemClock.uptimeMillis()
            dvrTickerStepIndex = 0L
        }

        val surf = dvrInputSurface
        var drewFrame = false
        var frameNowMs = System.currentTimeMillis()
        if (surf != null) {
            val canvas = try {
                surf.lockHardwareCanvas()
            } catch (_: Exception) {
                surf.lockCanvas(null)
            }
            try {
                drewFrame = drawLatestCapturedScreenToDvrCanvas(canvas, dvrVideoWidth, dvrVideoHeight)
                if (drewFrame) {
                    frameNowMs = System.currentTimeMillis()
                    // v6.41: Minimal top-left corner frame-index pill (`#0042`) for clean Telegram playback;
                    // full telemetry HUD banner is burned back into diagnostic keyframes/contact sheets locally via FFmpeg.
                    val nextNum = dvrFrameCount + 1
                    canvas.drawRoundRect(dvrBannerRectReusable, 3.5f, 3.5f, dvrBannerBgPaint)
                    canvas.drawRoundRect(dvrBannerRectReusable, 3.5f, 3.5f, dvrBannerBorderPaint)
                    if (nextNum < 10000) {
                        dvrStampCharsReusable[1] = ('0'.code + (nextNum / 1000) % 10).toChar()
                        dvrStampCharsReusable[2] = ('0'.code + (nextNum / 100) % 10).toChar()
                        dvrStampCharsReusable[3] = ('0'.code + (nextNum / 10) % 10).toChar()
                        dvrStampCharsReusable[4] = ('0'.code + (nextNum % 10)).toChar()
                        canvas.drawText(dvrStampCharsReusable, 0, 5, 7.5f, 12.5f, dvrBannerTextPaint)
                    } else {
                        canvas.drawText("#$nextNum", 7.5f, 12.5f, dvrBannerTextPaint)
                    }
                }
            } finally {
                surf.unlockCanvasAndPost(canvas)
            }
            if (drewFrame) {
                dvrFrameCount++
                activeOneBattleDvrFrames = dvrFrameCount
                drainDvrEncoderLocked(endOfStream = false)
            }
        }

        if (drewFrame) {
            val vidElapsed = (frameNowMs - dvrRecordingStartMs).coerceAtLeast(0L)
            val snap = latestDvrTraceSnapshot ?: BattleDeepTraceFrame(timestampMs = frameNowMs)
            val liveBattleElapsed = if (battleClockAnchorMs > 0L) {
                (frameNowMs - battleClockAnchorMs).coerceAtLeast(0L)
            } else {
                snap.battleElapsedMs
            }
            val finalTrace = snap.copy(
                frameIdx = dvrFrameCount,
                timestampMs = frameNowMs,
                videoElapsedMs = vidElapsed,
                battleElapsedMs = liveBattleElapsed
            )
            val sb = dvrTraceLineBuilderTl.get() ?: StringBuilder(2048).also { dvrTraceLineBuilderTl.set(it) }
            sb.setLength(0)
            appendBattleDeepTraceFrameJson(sb, finalTrace)
            sb.append('\n')
            dvrTraceWriter?.append(sb)
            val flushEvery = dvrActiveTargetFps.coerceIn(15, 30)
            if (dvrFrameCount % flushEvery == 0) {
                dvrTraceWriter?.flush()
            }
        }
    } catch (_: Exception) {
    }

    val fps = dvrActiveTargetFps.coerceIn(15, 30)
    dvrTickerStepIndex++
    val idealNextUptime = dvrTickerAnchorUptimeMs + (dvrTickerStepIndex * 1000L) / fps
    val afterWorkUptime = android.os.SystemClock.uptimeMillis()
    val nextUptime = if (idealNextUptime > afterWorkUptime) {
        idealNextUptime
    } else {
        val nextTarget = afterWorkUptime + (1000L / fps).coerceAtLeast(16L)
        dvrTickerAnchorUptimeMs = nextTarget
        dvrTickerStepIndex = 0L
        nextTarget
    }
    isDvrTickerScheduled = true
    handler.postAtTime(dvrFrameTickRunnable, nextUptime)
}

internal fun OverlayService.startDvrEncoderLocked(width: Int, height: Int, startMs: Long) {
    releaseDvrResourcesLocked(deleteFiles = true)
    try {
        dvrVideoWidth = width
        dvrVideoHeight = height
        val mp4 = File(cacheDir, "dvr_live_battle.mp4")
        val trace = File(cacheDir, "dvr_live_deep_trace.jsonl")
        if (mp4.exists()) mp4.delete()
        if (trace.exists()) trace.delete()
        dvrMp4File = mp4
        dvrTraceFile = trace
        dvrTraceWriter = trace.bufferedWriter(Charsets.UTF_8)

        val targetFps = if (isPrefsInitialized) {
            OverlayService.getEffectiveDvrFpsForTierStatic(prefs)
        } else {
            15
        }
        dvrActiveTargetFps = targetFps
        val targetBitrate = if (targetFps >= 30) 900_000 else 720_000

        fun buildEncoderFormat(useQpBounds: Boolean): MediaFormat {
            return MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
                setInteger(MediaFormat.KEY_BIT_RATE, targetBitrate)
                setInteger(MediaFormat.KEY_FRAME_RATE, targetFps)
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
                if (useQpBounds) {
                    setInteger(MediaFormat.KEY_BITRATE_MODE, MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR)
                    setInteger(MediaFormat.KEY_VIDEO_QP_I_MIN, 27)
                    setInteger(MediaFormat.KEY_VIDEO_QP_I_MAX, 36)
                    setInteger(MediaFormat.KEY_VIDEO_QP_P_MIN, 29)
                    setInteger(MediaFormat.KEY_VIDEO_QP_P_MAX, 38)
                    setInteger(MediaFormat.KEY_VIDEO_QP_B_MIN, 29)
                    setInteger(MediaFormat.KEY_VIDEO_QP_B_MAX, 38)
                    setInteger("vendor.qti-ext-enc-qp-range.qp-i-min", 27)
                    setInteger("vendor.qti-ext-enc-qp-range.qp-i-max", 36)
                    setInteger("vendor.qti-ext-enc-qp-range.qp-p-min", 29)
                    setInteger("vendor.qti-ext-enc-qp-range.qp-p-max", 38)
                }
            }
        }
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
        try {
            codec.configure(buildEncoderFormat(useQpBounds = true), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        } catch (_: Exception) {
            try { codec.reset() } catch (_: Exception) {}
            codec.configure(buildEncoderFormat(useQpBounds = false), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        }
        val surface = codec.createInputSurface()
        codec.start()

        val muxer = MediaMuxer(mp4.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        dvrMediaCodec = codec
        dvrInputSurface = surface
        dvrMediaMuxer = muxer
        dvrVideoTrackIndex = -1
        dvrMuxerStarted = false
        dvrRecordingStartMs = startMs
        dvrFrameCount = 0
        activeOneBattleDvrFrames = 0
        dvrTickerAnchorUptimeMs = android.os.SystemClock.uptimeMillis()
        dvrTickerStepIndex = 0L
        activeOneBattleDvrRecording = true
    } catch (_: Exception) {
        releaseDvrResourcesLocked(deleteFiles = true)
    }
}

internal fun OverlayService.drainDvrEncoderLocked(endOfStream: Boolean) {
    val codec = dvrMediaCodec ?: return
    val muxer = dvrMediaMuxer ?: return
    try {
        if (endOfStream) {
            try {
                codec.signalEndOfInputStream()
            } catch (_: Exception) {}
        }
        val bufferInfo = MediaCodec.BufferInfo()
        var loops = 0
        while (loops < 60) {
            loops++
            val outIndex = codec.dequeueOutputBuffer(bufferInfo, if (endOfStream) 10_000L else 0L)
            if (outIndex == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (!endOfStream) break
            } else if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                if (!dvrMuxerStarted) {
                    dvrVideoTrackIndex = muxer.addTrack(codec.outputFormat)
                    muxer.start()
                    dvrMuxerStarted = true
                }
            } else if (outIndex >= 0) {
                val encodedData = codec.getOutputBuffer(outIndex)
                if (encodedData != null) {
                    if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
                        bufferInfo.size = 0
                    }
                    if (bufferInfo.size != 0 && dvrMuxerStarted && dvrVideoTrackIndex >= 0) {
                        encodedData.position(bufferInfo.offset)
                        encodedData.limit(bufferInfo.offset + bufferInfo.size)
                        muxer.writeSampleData(dvrVideoTrackIndex, encodedData, bufferInfo)
                    }
                }
                codec.releaseOutputBuffer(outIndex, false)
                if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                    break
                }
            }
        }
    } catch (_: Exception) {}
}

internal fun OverlayService.releaseDvrResourcesLocked(deleteFiles: Boolean) {
    activeOneBattleDvrRecording = false
    activeOneBattleDvrFrames = 0
    dvrFrameCount = 0
    dvrRecordingStartMs = 0L
    try {
        dvrTraceWriter?.flush()
        dvrTraceWriter?.close()
    } catch (_: Exception) {}
    dvrTraceWriter = null

    try {
        dvrInputSurface?.release()
    } catch (_: Exception) {}
    dvrInputSurface = null

    try {
        dvrMediaCodec?.stop()
    } catch (_: Exception) {}
    try {
        dvrMediaCodec?.release()
    } catch (_: Exception) {}
    dvrMediaCodec = null

    try {
        if (dvrMuxerStarted) {
            dvrMediaMuxer?.stop()
        }
    } catch (_: Exception) {}
    try {
        dvrMediaMuxer?.release()
    } catch (_: Exception) {}
    dvrMediaMuxer = null
    dvrVideoTrackIndex = -1
    dvrMuxerStarted = false

    if (deleteFiles) {
        try { dvrMp4File?.delete() } catch (_: Exception) {}
        try { dvrTraceFile?.delete() } catch (_: Exception) {}
        dvrMp4File = null
        dvrTraceFile = null
    }
}

internal fun OverlayService.abortOneBattleDvrAsync(disarm: Boolean) {
    if (disarm) {
        activeOneBattleDvrArmed = false
        if (isPrefsInitialized) {
            prefs.edit().putBoolean(PREFS_KEY_ARM_ONE_BATTLE_DVR, false).apply()
        }
    }
    stopDvrFrameTickerLocked()
    dvrHandler?.post {
        stopDvrFrameTickerLocked()
        releaseDvrResourcesLocked(deleteFiles = true)
    }
}

internal fun OverlayService.finalizeAndUploadOneBattleDvrAsync(
    battleId: String,
    summaryRecord: AiTelemetryBattleRecordV510,
    wasExplicitlyFlaggedForDiag: Boolean = false,
    explicitBugReportNote: String = ""
) {
    activeOneBattleDvrArmed = false
    if (isPrefsInitialized) {
        prefs.edit().putBoolean(PREFS_KEY_ARM_ONE_BATTLE_DVR, false).apply()
    }
    stopDvrFrameTickerLocked()
    val handler = dvrHandler ?: return
    handler.post {
        stopDvrFrameTickerLocked()
        val capturedFrames = dvrFrameCount
        val videoSpanMs = if (dvrRecordingStartMs > 0L) (System.currentTimeMillis() - dvrRecordingStartMs).coerceAtLeast(0L) else 0L
        val battleDurSec = summaryRecord.battleDurationSec ?: 0.0
        val isValidBattleClip = summaryRecord.oppTeamSpecs.isNotEmpty() &&
            (videoSpanMs >= 10_000L || battleDurSec >= 10.0) &&
            capturedFrames >= 15

        if (!isValidBattleClip) {
            releaseDvrResourcesLocked(deleteFiles = true)
            Handler(Looper.getMainLooper()).post {
                if (lastLoggedBattleId == battleId) {
                    lastLoggedBattleHasDvr = false
                    lastLoggedBattleDvrUploadStatus = "DISCARDED_SHORT"
                }
                recalculateAndPushBattleData()
            }
            return@post
        }

        try {
            drainDvrEncoderLocked(endOfStream = true)
        } catch (_: Exception) {}
        val rawMp4 = dvrMp4File
        val rawTrace = dvrTraceFile
        releaseDvrResourcesLocked(deleteFiles = false)
        if (rawMp4 == null && rawTrace == null) return@post

        val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val replaysDir = File(filesDir, "dvr_replays").apply { if (!exists()) mkdirs() }
        val localMp4 = File(replaysDir, "${cleanId}_video.mp4")
        val localTrace = File(replaysDir, "${cleanId}_deep_trace.jsonl")
        try {
            if (rawMp4 != null && rawMp4.exists()) {
                rawMp4.copyTo(localMp4, overwrite = true)
                rawMp4.delete()
            }
            if (rawTrace != null && rawTrace.exists()) {
                rawTrace.copyTo(localTrace, overwrite = true)
                rawTrace.delete()
            }
        } catch (_: Exception) {}

        // Prepend BATTLE_DVR_SUMMARY_HEADER to localTrace so local replay & cloud upload both have full 3v3 metadata
        OverlayService.prependDvrSummaryHeaderIfNeededStatic(
            prefs = prefs,
            gson = gson,
            battleId = battleId,
            summaryRecord = summaryRecord,
            traceFile = localTrace,
            manuallyFlagged = wasExplicitlyFlaggedForDiag,
            userIssueNote = explicitBugReportNote
        )
        OverlayService.enforceLocalDvrReplaysQuotaStatic(filesDir, prefs, gson)

        Handler(Looper.getMainLooper()).post {
            recalculateAndPushBattleData()
            if (wasExplicitlyFlaggedForDiag) {
                showBattleToast("🚩 Uploading Flagged Battle Video & Bug Report...")
            } else {
                showBattleToast("🎬 DVR Saved — Uploading in 12s (Tap 🗑️ Delete in HUD to cancel)")
            }
        }

        schedulePostBattleDvrAutoUploadJob(
            battleId = battleId,
            summaryRecord = summaryRecord,
            wasExplicitlyFlaggedForDiag = wasExplicitlyFlaggedForDiag,
            explicitBugReportNote = explicitBugReportNote,
            initialDelayMs = if (wasExplicitlyFlaggedForDiag) 0L else 12_000L
        )
    }
}

internal fun OverlayService.schedulePostBattleDvrAutoUploadJob(
    battleId: String,
    summaryRecord: AiTelemetryBattleRecordV510,
    wasExplicitlyFlaggedForDiag: Boolean = false,
    explicitBugReportNote: String = "",
    initialDelayMs: Long = 12_000L
) {
    val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
    val replaysDir = File(filesDir, "dvr_replays").apply { if (!exists()) mkdirs() }
    val localMp4 = File(replaysDir, "${cleanId}_video.mp4")
    val localTrace = File(replaysDir, "${cleanId}_deep_trace.jsonl")
    val shouldUploadDiag = activeAlwaysOnDvrEnabled || wasExplicitlyFlaggedForDiag || summaryRecord.hasHighSeverityAnomaly
    val cleanBugNote = explicitBugReportNote.trim()
    val diagReason = when {
        wasExplicitlyFlaggedForDiag && cleanBugNote.isNotEmpty() && summaryRecord.hasHighSeverityAnomaly ->
            "Manual Flag + HIGH Anomaly (${summaryRecord.anomalyCount}): $cleanBugNote"
        wasExplicitlyFlaggedForDiag && cleanBugNote.isNotEmpty() ->
            "Post-Battle User Bug Report: $cleanBugNote"
        wasExplicitlyFlaggedForDiag && summaryRecord.hasHighSeverityAnomaly ->
            "Manual Flag + HIGH Anomaly (${summaryRecord.anomalyCount})"
        wasExplicitlyFlaggedForDiag -> "Post-Battle User Bug Report Flag"
        summaryRecord.hasHighSeverityAnomaly -> "Auto HIGH-Severity Anomaly (${summaryRecord.anomalyCount})"
        else -> "Always-On Auto DVR"
    }

    pendingPostBattleDvrUploadJob?.cancel()
    pendingPostBattleDvrUploadJob = OverlayService.dvrUploadScope.launch {
        if (initialDelayMs > 0L) {
            // Hold automatic upload so the user can review and tap 🗑️ Delete Video or 🚩 Bug Report in the HUD
            delay(initialDelayMs)
        }
        if ((lastLoggedBattleId == battleId && lastLoggedBattleDvrDeleted) || (!localMp4.exists() && !localTrace.exists())) {
            return@launch
        }

        val networkAllowed = OverlayService.isDvrUploadAllowedOnCurrentNetworkStatic(prefs)
        if (!networkAllowed) {
            if (shouldUploadDiag) {
                try {
                    if (localMp4.exists()) localMp4.copyTo(File(cacheDir, "${cleanId}_video.mp4"), overwrite = true)
                    if (localTrace.exists()) localTrace.copyTo(File(cacheDir, "${cleanId}_deep_trace.jsonl"), overwrite = true)
                } catch (_: Exception) {}
            }
            withContext(Dispatchers.Main) {
                if (lastLoggedBattleId == battleId) {
                    lastLoggedBattleDvrUploadStatus = "WIFI_WAIT"
                    recalculateAndPushBattleData()
                }
                if (shouldUploadDiag) {
                    showBattleToast("📶 DVR queued for Wi-Fi (Mobile Data upload is OFF in Settings)")
                }
            }
            return@launch
        }

        withContext(Dispatchers.Main) {
            if (lastLoggedBattleId == battleId && !lastLoggedBattleDvrDeleted) {
                lastLoggedBattleDvrUploadStatus = "UPLOADING"
                recalculateAndPushBattleData()
            }
        }

        var toastMsg: String? = null
        var toastLong = false

        if (shouldUploadDiag) {
            val (dvrOk, dvrMsg) = OverlayService.uploadBattleDvrBundleToGitHubBlocking(
                prefs = prefs,
                gson = gson,
                battleId = battleId,
                summaryRecord = summaryRecord,
                mp4File = localMp4,
                traceFile = localTrace,
                deleteFilesOnSuccess = false,
                userIssueNote = cleanBugNote,
                uploadReason = diagReason,
                wasExplicitlyFlagged = wasExplicitlyFlaggedForDiag
            )
            if (!dvrOk) {
                // Queue a copy in cacheDir for background retry
                try {
                    if (localMp4.exists()) localMp4.copyTo(File(cacheDir, "${cleanId}_video.mp4"), overwrite = true)
                    if (localTrace.exists()) localTrace.copyTo(File(cacheDir, "${cleanId}_deep_trace.jsonl"), overwrite = true)
                } catch (_: Exception) {}
            } else {
                try {
                    OverlayService.retryPendingCachedDvrBundlesBlocking(cacheDir, prefs, gson)
                } catch (_: Exception) {}
            }
            toastMsg = dvrMsg
            toastLong = dvrOk
        }

        // Auto-upload to Cloud R2 Replay Vault if user has an active Unlock Key (Base / Pro / VIP)
        var vaultOk = false
        try {
            val (vOk, vaultMsg, _) = OverlayService.uploadBattleReplayToR2VaultIfUnlockedBlocking(
                prefs = prefs,
                gson = gson,
                battleId = battleId,
                summaryRecord = summaryRecord,
                mp4File = localMp4,
                traceFile = localTrace
            )
            vaultOk = vOk
            if (vOk && toastMsg == null) {
                toastMsg = vaultMsg
            } else if (!vOk && toastMsg == null && OverlayService.hasCloudDvrUploadAccessStatic(prefs)) {
                toastMsg = vaultMsg
            }
        } catch (_: Exception) {}

        if (!vaultOk && OverlayService.hasCloudDvrUploadAccessStatic(prefs)) {
            try {
                if (localMp4.exists()) localMp4.copyTo(File(cacheDir, "${cleanId}_video.mp4"), overwrite = true)
                if (localTrace.exists()) localTrace.copyTo(File(cacheDir, "${cleanId}_deep_trace.jsonl"), overwrite = true)
            } catch (_: Exception) {}
        }

        try {
            OverlayService.uploadPendingAiTelemetryBatchBlocking(
                prefs = prefs,
                gson = gson,
                forceUpload = true,
                minBattlesRequired = 1
            )
        } catch (_: Exception) {}

        withContext(Dispatchers.Main) {
            if (lastLoggedBattleId == battleId && !lastLoggedBattleDvrDeleted) {
                lastLoggedBattleDvrUploadStatus = if (vaultOk || shouldUploadDiag) "UPLOADED" else "LOCAL_ONLY"
                recalculateAndPushBattleData()
            }
            if (!toastMsg.isNullOrBlank()) {
                showBattleToast(toastMsg, if (toastLong) Toast.LENGTH_LONG else Toast.LENGTH_SHORT)
            }
        }
    }
}

/**
 * v6.42: Populates a headless `OverlayService` replay instance from a `BattleDeepTraceFrame`
 * so `buildBattlePayloadJson(isReplayMode = true)` reconstructs the full 3x3 Matchup Matrix,
 * 9-Shield badge, Fast-Move Pacing, and 2-Line Tactical Coach at any video timestamp!
 */
internal fun OverlayService.applyDeepTraceFrameForReplay(
    frame: BattleDeepTraceFrame,
    preThrowOppEnergyHint: Int = 0,
    startWindowOppEnergy: Int = -1,
    isOppChargeWindow: Boolean = false,
    forceShieldDecisionActive: Boolean = false,
    usedBannerTextInCharge: String? = null,
    preThrowUserEnergyHint: Int = 0,
    startWindowUserEnergy: Int = -1,
    isUserChargeWindow: Boolean = false,
    isUserMinigamePhase: Boolean = false,
    userUsedBannerTextInCharge: String? = null,
    prevBeforeLeftFill: Int = -1,
    prevBeforeRightFill: Int = -1,
    revealedOpponentsAtFrame: List<String>? = null,
    userSlotsEverOnFieldAtFrame: List<Boolean>? = null
) {
    val now = System.currentTimeMillis()
    val uIdx = frame.activeUserIdx.coerceIn(0, 2)
    val oIdx = frame.activeOppIdx.coerceIn(0, 2)

    if (frame.activeUserSpecies.isNotBlank()) {
        activeUserPokemonName = frame.activeUserSpecies
    }

    if (revealedOpponentsAtFrame != null) {
        synchronized(dvrStateLock) {
            detectedOpponents.clear()
            val seenBase = mutableSetOf<String>()
            for (rawOpp in revealedOpponentsAtFrame) {
                val isShad = rawOpp.contains("Shadow", ignoreCase = true)
                val clean = rawOpp
                    .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
                    .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
                    .trim()
                if (clean.isBlank() || clean.equals("Waiting...", ignoreCase = true) || clean.equals("Opponent", ignoreCase = true)) {
                    continue
                }
                val base = FormResolver.extractBaseSpecies(clean).lowercase()
                if (isShad) {
                    manualShadowOverrides[base] = true
                }
                if (seenBase.add(base) && detectedOpponents.size < 3) {
                    detectedOpponents.add(clean)
                }
            }
        }
    }

    val rawFrameOpp = frame.activeOppSpecies.trim()
    val hasValidFrameOpp = rawFrameOpp.isNotBlank() &&
        !rawFrameOpp.equals("Waiting...", ignoreCase = true) &&
        !rawFrameOpp.equals("Opponent", ignoreCase = true)

    if (hasValidFrameOpp) {
        val isShad = rawFrameOpp.contains("Shadow", ignoreCase = true)
        val cleanOpp = rawFrameOpp
            .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
            .trim()
        val base = FormResolver.extractBaseSpecies(cleanOpp).lowercase()
        val matchedDetected = synchronized(dvrStateLock) {
            val found = detectedOpponents.firstOrNull {
                FormResolver.extractBaseSpecies(it).equals(base, ignoreCase = true)
            }
            if (found == null) {
                if (detectedOpponents.size < 3) {
                    detectedOpponents.add(cleanOpp)
                } else if (oIdx in detectedOpponents.indices) {
                    detectedOpponents[oIdx] = cleanOpp
                }
            }
            found
        }
        if (frame.oppShadowLocked) {
            userManualShadowLocks[base] = isShad
        } else if (frame.oppShadowVerified) {
            userManualShadowLocks.remove(base)
            autoVerifiedShadowStates[base] = isShad
        }
        if (frame.oppShadowSource.isNotBlank()) {
            autoShadowProvenance[base] = frame.oppShadowSource
        }
        manualShadowOverrides[base] = isShad
        isWaitingForOpponent = false
        activeOpponentName = matchedDetected ?: cleanOpp
        activeOpponentSpecies = base
        isOpponentShadow = resolveEffectiveOpponentShadow(base, isShad)
    } else if (detectedOpponents.isNotEmpty()) {
        val fallbackOpp = detectedOpponents.getOrElse(oIdx.coerceIn(0, detectedOpponents.size - 1)) { detectedOpponents.first() }
        val base = FormResolver.extractBaseSpecies(fallbackOpp).lowercase()
        val isFallbackShad = fallbackOpp.contains("Shadow", ignoreCase = true)
        isWaitingForOpponent = false
        activeOpponentName = fallbackOpp
        activeOpponentSpecies = base
        isOpponentShadow = resolveEffectiveOpponentShadow(base, isFallbackShad)
    } else {
        isWaitingForOpponent = true
        activeOpponentName = "Waiting..."
    }

    for (i in 0..2) {
        playerSlotHpPct[i] = frame.userSlotHpPct.getOrElse(i) {
            if (i == uIdx) frame.committedUserHpPct.coerceIn(0, 100) else playerSlotHpPct[i]
        }
        oppSlotHpPct[i] = frame.oppSlotHpPct.getOrElse(i) {
            if (i == oIdx) frame.committedOppHpPct.coerceIn(0, 100) else oppSlotHpPct[i]
        }
        playerSlotEnergy[i] = frame.userSlotEnergy.getOrElse(i) {
            if (i == uIdx) frame.userEnergy.coerceIn(0, 100) else playerSlotEnergy[i]
        }
        oppSlotEnergy[i] = frame.oppSlotEnergy.getOrElse(i) {
            if (i == oIdx) frame.oppEnergy.coerceIn(0, 100) else oppSlotEnergy[i]
        }
        playerFaintedSlots[i] = (i != uIdx) && (playerSlotHpPct[i] <= 0)
        oppFaintedSlots[i] = (i < detectedOpponents.size) && (i != oIdx) && (oppSlotHpPct[i] <= 0)
        if (userSlotsEverOnFieldAtFrame != null) {
            playerSlotEverOnField[i] = userSlotsEverOnFieldAtFrame.getOrElse(i) { i == uIdx } ||
                i == uIdx ||
                playerSlotEnergy[i] > 0 ||
                playerFaintedSlots[i]
        }
        playerSlotAtkStage[i] = frame.userSlotAtkStage.getOrElse(i) {
            if (i == uIdx) frame.userAtkStage.coerceIn(-4, 4) else playerSlotAtkStage[i]
        }
        playerSlotDefStage[i] = frame.userSlotDefStage.getOrElse(i) {
            if (i == uIdx) frame.userDefStage.coerceIn(-4, 4) else playerSlotDefStage[i]
        }
        oppSlotAtkStage[i] = frame.oppSlotAtkStage.getOrElse(i) {
            if (i == oIdx) frame.oppAtkStage.coerceIn(-4, 4) else oppSlotAtkStage[i]
        }
        oppSlotDefStage[i] = frame.oppSlotDefStage.getOrElse(i) {
            if (i == oIdx) frame.oppDefStage.coerceIn(-4, 4) else oppSlotDefStage[i]
        }
        playerSlotMorpekoHangry[i] = frame.userSlotMorpekoHangry.getOrElse(i) { false }
        oppSlotMorpekoHangry[i] = frame.oppSlotMorpekoHangry.getOrElse(i) { false }
        if (frame.oppSlotConfirmedChargedMoves.isNotEmpty()) {
            val slotMoves = frame.oppSlotConfirmedChargedMoves.getOrNull(i).orEmpty()
            confirmedOppChargedMoves.getOrNull(i)?.apply {
                clear()
                addAll(slotMoves.filter { it.isNotBlank() })
            }
        }
    }
    playerSlotDisguiseBusted[uIdx] = frame.userDisguiseBusted
    oppSlotDisguiseBusted[oIdx] = frame.oppDisguiseBusted
    if (frame.oppObservedCp > 0) {
        oppSlotObservedCp[oIdx] = frame.oppObservedCp
    }
    oppSlotLiveOutBpDeltaHp[oIdx] = frame.liveMyBpDeltaHp
    oppSlotLiveInBpDeltaHp[oIdx] = frame.liveOppBpDeltaHp
    if (frame.oppFastMoveStatus.isNotBlank()) {
        oppFastMoveStatus[oIdx] = frame.oppFastMoveStatus
        oppFastMoveConfirmed[oIdx] = frame.oppFastMoveStatus.startsWith("confirmed", ignoreCase = true)
    }
    if (frame.oppFastMoveResolved.isNotBlank()) {
        detectedOppFastMoveOverride[oIdx] = frame.oppFastMoveResolved
    }

    playerShieldsRemaining = frame.userShields.coerceIn(0, 2)
    oppShieldsRemaining = frame.oppShields.coerceIn(0, 2)
    playerPokeballCount = frame.userBalls.coerceIn(0, 3)
    oppPokeballCount = frame.oppBalls.coerceIn(0, 3)

    sampledPlayerHpPct = frame.rawUserHpPct
    sampledOppHpPct = frame.rawOppHpPct
    sampledLeftChargeBtnFillPct = frame.leftCircleFillPct
    sampledRightChargeBtnFillPct = frame.rightCircleFillPct
    lastEnergyMutationSource = frame.energySource
    pendingChargedAttackActor = frame.pendingChargeActor
    phasePlayerTurns = frame.phasePlayerTurns
    phaseOppTurns = frame.phaseOppTurns
    isTopCountdownCircleActive = frame.isTopCountdownActive
    playerSwapEndTimeMs = if (frame.playerSwapRemainingSec > 0) now + frame.playerSwapRemainingSec * 1000L else 0L
    oppSwapEndTimeMs = if (frame.oppSwapRemainingSec > 0) now + frame.oppSwapRemainingSec * 1000L else 0L

    val combinedBanner = "${frame.ocrMidBannerText} ${frame.ocrBottomMovesText}".lowercase()
    val hasUsedBanner = combinedBanner.contains(" used ") || !usedBannerTextInCharge.isNullOrBlank()
    val hasIncomingBanner = combinedBanner.contains("attack incoming") ||
        combinedBanner.contains("protect shield") ||
        combinedBanner.contains("shields remaining")
    isAttackIncomingPromptActive = forceShieldDecisionActive || (!hasUsedBanner && !isOppChargeWindow && (
        frame.isTopCountdownActive ||
            hasIncomingBanner ||
            frame.recommendedPhase.equals("SHIELD_CALL", ignoreCase = true)
        ))

    val activeLeague = currentPreset?.league ?: "MASTER LEAGUE"
    if (isOppChargeWindow) {
        val oppMeta = getPokemonMeta(activeOpponentName, activeLeague, isOpponentShadow)
        val availPool = OverlayService.getAvailableMovePoolForSpeciesStatic(oppMeta.name, activeLeague).second
        val candMoves = (availPool + listOf(oppMeta.chargedMove1, oppMeta.chargedMove2))
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.equals("None", ignoreCase = true) }
            .distinct()
        val moveCosts = candMoves.associateWith { mName ->
            val mStats = OverlayService.resolveChargedMoveStatsStatic(mName, oppMeta.types.firstOrNull() ?: "normal")
            (mStats.energyCost.takeIf { it > 0 } ?: OverlayService.MOVE_ENERGY_COST[mName] ?: 45).coerceIn(35, 100)
        }
        val defaultMoves = listOf(oppMeta.chargedMove1, oppMeta.chargedMove2).filter { it.isNotBlank() }
        val cheapestOppCost = defaultMoves.mapNotNull { moveCosts[it] }.minOrNull()
            ?: moveCosts.values.minOrNull()
            ?: 35
        val startWinE = if (startWindowOppEnergy >= 0) startWindowOppEnergy else oppSlotEnergy[oIdx]
        val preThrowOppE = when {
            startWinE >= cheapestOppCost && (preThrowOppEnergyHint <= 0 || startWinE >= preThrowOppEnergyHint) ->
                startWinE.coerceIn(cheapestOppCost, 100)
            else ->
                kotlin.math.max(preThrowOppEnergyHint, startWinE + cheapestOppCost).coerceIn(cheapestOppCost, 100)
        }
        pendingChargedAttackOppSlotIdx = oIdx
        pendingChargedAttackUserSlotIdx = uIdx
        if (!usedBannerTextInCharge.isNullOrBlank()) {
            // Validated by "<Opponent> used <Move>!" OCR: Deduct exact move cost immediately!
            val rawAfterUsed = Regex("(?i)\\bused\\s+([^!.]+)").find(usedBannerTextInCharge)?.groupValues?.getOrNull(1)?.trim()
                ?: usedBannerTextInCharge.substringAfter(" used ", "").replace("!", "").replace(".", "").trim()
            val matchedCandCost = moveCosts.entries.firstOrNull { (mName, _) ->
                rawAfterUsed.equals(mName, ignoreCase = true) || (mName.isNotBlank() && rawAfterUsed.contains(mName, ignoreCase = true))
            }?.value ?: run {
                val s = OverlayService.resolveChargedMoveStatsStatic(rawAfterUsed, oppMeta.types.firstOrNull() ?: "normal")
                s.energyCost.takeIf { it > 0 } ?: OverlayService.MOVE_ENERGY_COST[rawAfterUsed]
            }
            val ocrMoveCost = (matchedCandCost ?: cheapestOppCost).coerceIn(35, 100)
            val effPre = kotlin.math.max(preThrowOppE, ocrMoveCost).coerceIn(ocrMoveCost, 100)
            oppSlotEnergy[oIdx] = (effPre - ocrMoveCost).coerceIn(0, 100)
            pendingChargedAttackPreOppEnergy = effPre
            pendingChargedAttackDeductedEnergy = ocrMoveCost
        } else {
            // Hold pre-throw energy on the GUI until "<Opponent> used <Move>!" OCR or impact resolution (never deduct provisionally early)
            oppSlotEnergy[oIdx] = preThrowOppE
            pendingChargedAttackPreOppEnergy = preThrowOppE
            pendingChargedAttackDeductedEnergy = 0
        }
    } else if (isAttackIncomingPromptActive) {
        pendingChargedAttackOppSlotIdx = oIdx
        pendingChargedAttackUserSlotIdx = uIdx
        pendingChargedAttackPreOppEnergy = preThrowOppEnergyHint.coerceIn(0, 100)
        pendingChargedAttackDeductedEnergy = 0
    } else {
        pendingChargedAttackPreOppEnergy = 0
        if (!isUserChargeWindow) {
            pendingChargedAttackDeductedEnergy = 0
        }
    }

    if (isUserChargeWindow) {
        val preset = currentPreset
        val uCfg = preset?.pokemon?.getOrNull(uIdx)
        val uMonName = uCfg?.name ?: activeUserPokemonName ?: "Player"
        val uShad = uMonName.contains("Shadow", ignoreCase = true)
        val uMeta = getPokemonMeta(uMonName, activeLeague, uShad)
        val uMove1 = uCfg?.chargedMove1?.takeIf { it.isNotBlank() } ?: uMeta.chargedMove1
        val uMove2 = uCfg?.chargedMove2?.takeIf { it.isNotBlank() } ?: uMeta.chargedMove2
        val hasSecondUMove = uMove2.isNotBlank() && !uMove2.equals(uMove1, ignoreCase = true)
        val uCost1 = (OverlayService.resolveChargedMoveStatsStatic(uMove1, uMeta.types.firstOrNull() ?: "normal").energyCost
            .takeIf { it > 0 } ?: OverlayService.MOVE_ENERGY_COST[uMove1] ?: 50).coerceIn(35, 100)
        val uCost2 = if (hasSecondUMove) {
            (OverlayService.resolveChargedMoveStatsStatic(uMove2, uMeta.types.firstOrNull() ?: "normal").energyCost
                .takeIf { it > 0 } ?: OverlayService.MOVE_ENERGY_COST[uMove2] ?: 50).coerceIn(35, 100)
        } else uCost1
        val cheapestUserCost = kotlin.math.min(uCost1, uCost2).coerceIn(35, 100)
        val provisionalUserCost = when {
            hasSecondUMove && prevBeforeRightFill >= 95 && prevBeforeLeftFill in 0 until 92 -> uCost2
            prevBeforeLeftFill >= 95 && (!hasSecondUMove || prevBeforeRightFill in 0 until 92) -> uCost1
            else -> cheapestUserCost
        }
        val startWinUserE = if (startWindowUserEnergy >= 0) startWindowUserEnergy else playerSlotEnergy[uIdx]
        val preThrowUserE = when {
            startWinUserE >= cheapestUserCost && (preThrowUserEnergyHint <= 0 || startWinUserE >= preThrowUserEnergyHint) ->
                startWinUserE.coerceIn(cheapestUserCost, 100)
            else ->
                kotlin.math.max(preThrowUserEnergyHint, startWinUserE + provisionalUserCost).coerceIn(cheapestUserCost, 100)
        }
        pendingChargedAttackUserSlotIdx = uIdx
        pendingChargedAttackOppSlotIdx = oIdx
        if (!userUsedBannerTextInCharge.isNullOrBlank()) {
            // Validated by "<Player> used <Move>!" OCR: Deduct exact move cost immediately!
            val rawAfterUsed = Regex("(?i)\\bused\\s+([^!.]+)").find(userUsedBannerTextInCharge)?.groupValues?.getOrNull(1)?.trim()
                ?: userUsedBannerTextInCharge.substringAfter(" used ", "").replace("!", "").replace(".", "").trim()
            val ocrUserCost = when {
                uMove2.isNotBlank() && (rawAfterUsed.equals(uMove2, ignoreCase = true) || rawAfterUsed.contains(uMove2, ignoreCase = true)) -> uCost2
                uMove1.isNotBlank() && (rawAfterUsed.equals(uMove1, ignoreCase = true) || rawAfterUsed.contains(uMove1, ignoreCase = true)) -> uCost1
                else -> {
                    val s = OverlayService.resolveChargedMoveStatsStatic(rawAfterUsed, uMeta.types.firstOrNull() ?: "normal")
                    (s.energyCost.takeIf { it > 0 } ?: OverlayService.MOVE_ENERGY_COST[rawAfterUsed] ?: provisionalUserCost).coerceIn(35, 100)
                }
            }
            val effPreU = kotlin.math.max(preThrowUserE, ocrUserCost).coerceIn(ocrUserCost, 100)
            val resU = (effPreU - ocrUserCost).coerceIn(0, 100)
            playerSlotEnergy[uIdx] = resU
            playerSlotEnergyAnchor[uIdx] = resU
            pendingChargedAttackDeductedEnergy = ocrUserCost
        } else {
            // Hold pre-throw energy on the GUI until "<Player> used <Move>!" OCR or impact resolution (never deduct provisionally early)
            playerSlotEnergy[uIdx] = preThrowUserE
            playerSlotEnergyAnchor[uIdx] = preThrowUserE
            pendingChargedAttackDeductedEnergy = 0
        }
    }

    replayFrameLegacyPhase = frame.recommendedPhase
    replayFrameLegacyAction = frame.recommendedAction
    replayFrameLegacyGoal = frame.recommendedGoal
}
