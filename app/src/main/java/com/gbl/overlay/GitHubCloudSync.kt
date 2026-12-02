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
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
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
import com.gbl.overlay.OverlayService.Companion.AI_TELEMETRY_BRANCH
import com.gbl.overlay.OverlayService.Companion.AI_TELEMETRY_DAILY_INTERVAL_MS
import com.gbl.overlay.OverlayService.Companion.AI_TELEMETRY_MIN_BATTLES_ON_STOP
import com.gbl.overlay.OverlayService.Companion.AiTelemetryBattleRecordV510
import com.gbl.overlay.OverlayService.Companion.AiTelemetryManifest
import com.gbl.overlay.OverlayService.Companion.AiTelemetryManifestEntry
import com.gbl.overlay.OverlayService.Companion.AiTelemetryOppSlotSpec
import com.gbl.overlay.OverlayService.Companion.AiTelemetrySettingsChangeEvent
import com.gbl.overlay.OverlayService.Companion.AiTelemetrySlotSpec
import com.gbl.overlay.OverlayService.Companion.APP_VERSION
import com.gbl.overlay.OverlayService.Companion.APP_VERSION_CODE
import com.gbl.overlay.OverlayService.Companion.CLOUDFLARE_CLIENT_INGEST_KEY
import com.gbl.overlay.OverlayService.Companion.CLOUDFLARE_TELEMETRY_WORKER_URL
import com.gbl.overlay.OverlayService.Companion.DEFAULT_AUTO_UPLOAD_AI_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_USER_SCREEN_NAME
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_USER_SETTINGS_UPDATED_AT
import com.gbl.overlay.OverlayService.Companion.getRequiredScreenNameStatic
import com.gbl.overlay.OverlayService.Companion.BattleAnomalyRecord
import com.gbl.overlay.OverlayService.Companion.BattleSensorTick
import com.gbl.overlay.OverlayService.Companion.DEFAULT_ALT_FAST_DETECT_STRICTNESS
import com.gbl.overlay.OverlayService.Companion.DEFAULT_DEBOUNCE_TOLERANCE_PCT
import com.gbl.overlay.OverlayService.Companion.DEFAULT_ENABLE_ENERGY_TRACKING
import com.gbl.overlay.OverlayService.Companion.DEFAULT_ENABLE_HP_TRACKING
import com.gbl.overlay.OverlayService.Companion.DEFAULT_ENERGY_DEBOUNCE_SAMPLES
import com.gbl.overlay.OverlayService.Companion.DEFAULT_FAST_DETECT_TURN_OFFSET
import com.gbl.overlay.OverlayService.Companion.DEFAULT_HP_DEBOUNCE_SAMPLES
import com.gbl.overlay.OverlayService.Companion.DEFAULT_PROACTIVE_ENERGY_LEAD_MS
import com.gbl.overlay.OverlayService.Companion.DEFAULT_SHIELD_CHIP_TOLERANCE_PCT
import com.gbl.overlay.OverlayService.Companion.DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS
import com.gbl.overlay.OverlayService.Companion.EnergyLedgerEntry
import com.gbl.overlay.OverlayService.Companion.isAiTelemetryUploadInFlight
import com.gbl.overlay.OverlayService.Companion.MOVE_ENERGY_COST
import com.gbl.overlay.OverlayService.Companion.PostCutsceneHpAuditRecord
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_AI_TELEMETRY_V510_MIGRATED
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_AI_TRAINING_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_ALT_FAST_DETECT_STRICTNESS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_AUTO_UPLOAD_AI_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_BATTLE_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DEBOUNCE_TOLERANCE_PCT
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DELETED_LOG_IDS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DELETED_SHOW6_ROSTER_KEYS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DELETED_TEAM_IDS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DEVICE_TELEMETRY_HASH
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_HP_DEBOUNCE_SAMPLES
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_LAST_AI_TELEMETRY_UPLOAD_MS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_LAST_AI_TELEMETRY_UPLOAD_STATUS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_LAST_DEBOUNCE_SETTINGS_SNAPSHOT_V513
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_LAST_DVR_UPLOAD_MS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_LAST_DVR_UPLOAD_PATH
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_PENDING_AI_TELEMETRY_V510
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_PENDING_SETTINGS_CHANGES_V513
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_PERSISTENT_TEAMS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_BATTLE_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_DELETED_LOG_IDS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_OPPONENT_ROSTERS_OF_6
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_PRESETS_OF_3
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_DELETED_TEAM_IDS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_ROSTERS_OF_6
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_SELECTED_PRESET_ID
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SETTINGS_CHANGE_HISTORY_V513
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHIELD_CHIP_TOLERANCE_PCT
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SWAP_THROW_ROLLBACK_WINDOW_MS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SYNC_GIST_ID
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SYNC_GITHUB_TOKEN
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SYNC_GITHUB_USERNAME
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_BUILT_POKEMON_ROSTER
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_DELETED_BUILT_POKEMON_IDS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SYNC_LAST_AT
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_TOTAL_AI_TELEMETRY_UPLOADED_COUNT
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_TOTAL_DVR_UPLOADED_COUNT
import com.gbl.overlay.OverlayService.Companion.runV602ScannerDefaultsMigrationStatic
import com.gbl.overlay.OverlayService.Companion.SyncBattleLogRecord
import com.gbl.overlay.OverlayService.Companion.SyncShow6RosterRecord
import com.gbl.overlay.OverlayService.Companion.SyncTeamPresetRecord
import com.gbl.overlay.OverlayService.Companion.SyncVaultPayload

// =============================================================================
// GitHubCloudSync.kt - GitHub OAuth Device Flow, Gist/Repo Cloud Delta Sync,
// and AI Telemetry & 1-Battle DVR Auto-Upload Engine
// =============================================================================

internal fun OverlayService.Companion.deriveFirstSwapAndSwitchAdvantageStatic(
    events: List<BattleTimelineEvent>?,
    result: String
): Pair<String, String> {
    if (events.isNullOrEmpty()) return "NONE" to "NEUTRAL"
    val sorted = events.sortedBy { it.t }
    val firstSwap = sorted.firstOrNull {
        it.type.equals("SWAP", ignoreCase = true) &&
            it.lastPlayerSwitchWasFaint != true &&
            it.lastOppSwitchWasFaint != true
    }
    val firstActor = when {
        firstSwap == null -> "NONE"
        firstSwap.actor.equals("user", ignoreCase = true) -> "USER"
        firstSwap.actor.equals("opp", ignoreCase = true) -> "OPP"
        else -> "NONE"
    }
    val firstFaintAfterSwap = if (firstSwap != null) {
        sorted.firstOrNull { it.t >= firstSwap.t && it.type.equals("FAINT", ignoreCase = true) }
    } else {
        sorted.firstOrNull { it.type.equals("FAINT", ignoreCase = true) }
    }
    val switchAdv = when {
        firstFaintAfterSwap != null && firstFaintAfterSwap.actor.equals("opp", ignoreCase = true) -> "WON"
        firstFaintAfterSwap != null && firstFaintAfterSwap.actor.equals("user", ignoreCase = true) -> "LOST"
        firstActor == "OPP" && result.equals("WIN", ignoreCase = true) -> "WON"
        firstActor == "USER" && result.equals("LOSS", ignoreCase = true) -> "LOST"
        else -> "NEUTRAL"
    }
    return firstActor to switchAdv
}

internal fun OverlayService.Companion.reconcileSyncVaultPayloads(
    local: SyncVaultPayload,
    remote: SyncVaultPayload
): Triple<SyncVaultPayload, Int, Int> {
    val localLogMap = local.battleLogs.associateBy { it.id }
    val remoteLogMap = remote.battleLogs.associateBy { it.id }
    val localDeletedLogSet = local.deletedLogIds.toSet()
    val remoteDeletedLogSet = remote.deletedLogIds.toSet()

    // Allow restored items (present in active list, absent from that device's deletedIds, with newer updatedAt) to clear tombstones
    val allDeletedLogs = (localDeletedLogSet + remoteDeletedLogSet).filter { id ->
        val l = localLogMap[id]
        val r = remoteLogMap[id]
        val restoredLocally = l != null && id !in localDeletedLogSet && (l.updatedAt > remote.updatedAt || id !in remoteLogMap)
        val restoredRemotely = r != null && id !in remoteDeletedLogSet && (r.updatedAt > local.updatedAt && id !in localDeletedLogSet)
        !(restoredLocally || restoredRemotely)
    }.toSet()

    val localTeamMap = local.teamPresets.associateBy { it.id }
    val remoteTeamMap = remote.teamPresets.associateBy { it.id }
    val localDeletedTeamSet = local.deletedTeamIds.toSet()
    val remoteDeletedTeamSet = remote.deletedTeamIds.toSet()

    val allDeletedTeams = (localDeletedTeamSet + remoteDeletedTeamSet).filter { id ->
        val l = localTeamMap[id]
        val r = remoteTeamMap[id]
        val restoredLocally = l != null && id !in localDeletedTeamSet && (l.updatedAt > remote.updatedAt || id !in remoteTeamMap)
        val restoredRemotely = r != null && id !in remoteDeletedTeamSet && (r.updatedAt > local.updatedAt && id !in localDeletedTeamSet)
        !(restoredLocally || restoredRemotely)
    }.toSet()

    val localBuiltList = local.builtPokemon.orEmpty()
    val remoteBuiltList = remote.builtPokemon.orEmpty()
    val localBuiltMap = localBuiltList.associateBy { it.id }
    val remoteBuiltMap = remoteBuiltList.associateBy { it.id }
    val localDeletedBuiltSet = local.deletedBuiltPokemonIds.orEmpty().toSet()
    val remoteDeletedBuiltSet = remote.deletedBuiltPokemonIds.orEmpty().toSet()
    val allDeletedBuilt = (localDeletedBuiltSet + remoteDeletedBuiltSet).filter { id ->
        val l = localBuiltMap[id]
        val r = remoteBuiltMap[id]
        val restoredLocally = l != null && id !in localDeletedBuiltSet && (l.updatedAt > remote.updatedAt || id !in remoteBuiltMap)
        val restoredRemotely = r != null && id !in remoteDeletedBuiltSet && (r.updatedAt > local.updatedAt && id !in localDeletedBuiltSet)
        !(restoredLocally || restoredRemotely)
    }.toSet()
    val orderedBuiltIds = mutableListOf<String>()
    for (b in localBuiltList) {
        if (b.id.isNotBlank() && b.id !in allDeletedBuilt && !orderedBuiltIds.contains(b.id)) orderedBuiltIds.add(b.id)
    }
    for (b in remoteBuiltList) {
        if (b.id.isNotBlank() && b.id !in allDeletedBuilt && !orderedBuiltIds.contains(b.id)) orderedBuiltIds.add(b.id)
    }
    val mergedBuilt = orderedBuiltIds.mapNotNull { id ->
        val l = localBuiltMap[id]
        val r = remoteBuiltMap[id]
        when {
            l != null && r != null -> if (r.updatedAt > l.updatedAt) r else l
            r != null -> r
            else -> l
        }
    }.sortedByDescending { it.updatedAt }

    val allLogIds = (localLogMap.keys + remoteLogMap.keys) - allDeletedLogs
    var newOrUpdatedLogsFromRemote = 0

    val mergedLogs = allLogIds.mapNotNull { id ->
        val l = localLogMap[id]
        val r = remoteLogMap[id]
        when {
            l != null && r != null -> {
                val lUpd = if (l.updatedAt > 0L) l.updatedAt else l.timestampMs
                val rUpd = if (r.updatedAt > 0L) r.updatedAt else r.timestampMs
                if (rUpd > lUpd) {
                    newOrUpdatedLogsFromRemote++
                    r
                } else l
            }
            r != null -> {
                newOrUpdatedLogsFromRemote++
                r
            }
            else -> l
        }
    }.sortedByDescending { it.timestampMs }

    val orderedIds = mutableListOf<String>()
    for (t in local.teamPresets) {
        if (t.id !in allDeletedTeams && !orderedIds.contains(t.id)) orderedIds.add(t.id)
    }
    for (t in remote.teamPresets) {
        if (t.id !in allDeletedTeams && !orderedIds.contains(t.id)) orderedIds.add(t.id)
    }

    var newOrUpdatedTeamsFromRemote = 0
    val mergedTeams = orderedIds.mapNotNull { id ->
        val l = localTeamMap[id]
        val r = remoteTeamMap[id]
        when {
            l != null && r != null -> {
                val lUpd = if (l.updatedAt > 0L) l.updatedAt else 1L
                val rUpd = if (r.updatedAt > 0L) r.updatedAt else 1L
                if (rUpd > lUpd) {
                    newOrUpdatedTeamsFromRemote++
                    r
                } else l
            }
            r != null -> {
                newOrUpdatedTeamsFromRemote++
                r
            }
            else -> l
        }
    }

    val mergedSettingsUpdatedAt: Long
    val mergedSettings = LinkedHashMap<String, String>()
    if (remote.settingsUpdatedAt > local.settingsUpdatedAt && remote.userSettings.isNotEmpty()) {
        mergedSettingsUpdatedAt = remote.settingsUpdatedAt
        mergedSettings.putAll(local.userSettings)
        mergedSettings.putAll(remote.userSettings)
    } else {
        mergedSettingsUpdatedAt = max(local.settingsUpdatedAt, remote.settingsUpdatedAt)
        mergedSettings.putAll(remote.userSettings)
        mergedSettings.putAll(local.userSettings)
    }
    // Always preserve a non-blank synced Unlock Key / License if one side is empty (e.g. fresh 2nd device)
    for (sensitiveKey in listOf(
        "S:${OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY}",
        "S:${OverlayService.PREFS_KEY_REPLAY_LICENSE_TIER}",
        "S:${OverlayService.PREFS_KEY_REPLAY_LICENSE_JSON}",
        "S:${OverlayService.PREFS_KEY_REPLAY_VAULT_MAP_JSON}"
    )) {
        val curVal = mergedSettings[sensitiveKey]?.trim().orEmpty()
        if (curVal.isEmpty()) {
            val remoteVal = remote.userSettings[sensitiveKey]?.trim().orEmpty()
            val localVal = local.userSettings[sensitiveKey]?.trim().orEmpty()
            val nonBlank = remoteVal.ifEmpty { localVal }
            if (nonBlank.isNotEmpty()) {
                mergedSettings[sensitiveKey] = nonBlank
            }
        }
    }

    val localShow6Rosters = local.show6Rosters.orEmpty()
    val remoteShow6Rosters = remote.show6Rosters.orEmpty()
    val localRosterMap = localShow6Rosters.filter { it.rosterKey.isNotBlank() }.associateBy { it.rosterKey }
    val remoteRosterMap = remoteShow6Rosters.filter { it.rosterKey.isNotBlank() }.associateBy { it.rosterKey }
    val localDeletedRosterSet = local.deletedShow6RosterKeys.orEmpty().toSet()
    val remoteDeletedRosterSet = remote.deletedShow6RosterKeys.orEmpty().toSet()
    val allDeletedRosters = (localDeletedRosterSet + remoteDeletedRosterSet).filter { k ->
        val l = localRosterMap[k]
        val r = remoteRosterMap[k]
        val restoredLocally = l != null && k !in localDeletedRosterSet && (l.updatedAt > remote.updatedAt || k !in remoteRosterMap)
        val restoredRemotely = r != null && k !in remoteDeletedRosterSet && (r.updatedAt > local.updatedAt && k !in localDeletedRosterSet)
        !(restoredLocally || restoredRemotely)
    }.toSet()
    val orderedRosterKeys = mutableListOf<String>()
    for (sr in localShow6Rosters) {
        if (sr.rosterKey.isNotBlank() && sr.rosterKey !in allDeletedRosters && !orderedRosterKeys.contains(sr.rosterKey)) orderedRosterKeys.add(sr.rosterKey)
    }
    for (sr in remoteShow6Rosters) {
        if (sr.rosterKey.isNotBlank() && sr.rosterKey !in allDeletedRosters && !orderedRosterKeys.contains(sr.rosterKey)) orderedRosterKeys.add(sr.rosterKey)
    }
    val mergedShow6Rosters = orderedRosterKeys.mapNotNull { rk ->
        val l = localRosterMap[rk]
        val r = remoteRosterMap[rk]
        when {
            l != null && r != null -> if (r.updatedAt > l.updatedAt) r else l
            r != null -> r
            else -> l
        }
    }.sortedByDescending { it.updatedAt }

    val mergedPayload = SyncVaultPayload(
        schemaVersion = 3,
        updatedAt = System.currentTimeMillis(),
        battleLogs = mergedLogs,
        teamPresets = mergedTeams,
        deletedLogIds = allDeletedLogs.toList(),
        deletedTeamIds = allDeletedTeams.toList(),
        builtPokemon = mergedBuilt,
        deletedBuiltPokemonIds = allDeletedBuilt.toList(),
        show6Rosters = mergedShow6Rosters.takeIf { it.isNotEmpty() },
        deletedShow6RosterKeys = allDeletedRosters.takeIf { it.isNotEmpty() }?.toList(),
        userSettings = mergedSettings,
        settingsUpdatedAt = mergedSettingsUpdatedAt
    )
    return Triple(mergedPayload, newOrUpdatedLogsFromRemote, newOrUpdatedTeamsFromRemote)
}

private val SYNCABLE_STRING_PREF_KEYS: List<String> = listOf(
    PREFS_KEY_USER_SCREEN_NAME,
    OverlayService.PREFS_KEY_CURRENT_USER_ELO,
    OverlayService.PREFS_KEY_APP_THEME_ID,
    OverlayService.PREFS_KEY_AI_ADVICE_HUD_POSITION,
    OverlayService.PREFS_KEY_CHARGE_CIRCLE_PRIORITY_MODE,
    OverlayService.PREFS_KEY_ALT_FAST_DETECT_STRICTNESS,
    OverlayService.PREFS_KEY_DVR_RECORDING_MODE,
    OverlayService.PREFS_KEY_HAPTIC_CATCH_SENSITIVITY,
    OverlayService.PREFS_KEY_HAPTIC_INTENSITY,
    OverlayService.PREFS_KEY_OVERLAY_HUD_MODE,
    OverlayService.PREFS_KEY_COMPACT_HUD_TOOLBAR_MODE,
    OverlayService.PREFS_KEY_HUD_DAMAGE_DISPLAY_MODE,
    OverlayService.PREFS_KEY_SHIELD_CARD_DAMAGE_MODE,
    OverlayService.PREFS_KEY_LEAK_GRAPH_PLACEMENT,
    OverlayService.PREFS_KEY_FREE_DAILY_SPOTLIGHT_MAP,
    OverlayService.PREFS_KEY_GBL_RANK_RAMP_STATE_JSON,
    "opp_count_mode",
    OverlayService.PREFS_KEY_APP_COMBAT_MODE
)

private val SYNCABLE_BOOLEAN_PREF_KEYS = listOf(
    OverlayService.PREFS_KEY_ENABLE_4_CHARGED_MOVES,
    OverlayService.PREFS_KEY_DISABLE_BATTLE_TOASTS,
    OverlayService.PREFS_KEY_SHOW_TACTICAL_RECOMMENDATIONS,
    OverlayService.PREFS_KEY_SHOW_SHIELD_DECISION_OVERLAY,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_MATRIX,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_OPP_ATTACKS,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_MY_ATTACKS,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_COACH,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_STRIP_PACING,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_BACKLINE,
    OverlayService.PREFS_KEY_COMPACT_HUD_SHOW_PACING,
    OverlayService.PREFS_KEY_HIDE_DAMAGE_PERCENTS,
    OverlayService.PREFS_KEY_ENABLE_DYNAMIC_KO_HIGHLIGHT,
    OverlayService.PREFS_KEY_LEAK_GRAPH_LEAD_ONLY,
    OverlayService.PREFS_KEY_ENERGY_CURSOR_LIVE,
    OverlayService.PREFS_KEY_ENERGY_CURSOR_REPLAY,
    OverlayService.PREFS_KEY_ENABLE_HP_TRACKING,
    OverlayService.PREFS_KEY_ENABLE_ENERGY_TRACKING,
    OverlayService.PREFS_KEY_ENABLE_ALT_FAST_MOVE_DETECT,
    OverlayService.PREFS_KEY_ENABLE_AUTO_SHADOW_DETECT,
    OverlayService.PREFS_KEY_VISION_BATTERY_SAVER,
    OverlayService.PREFS_KEY_SHOW_THEME_WATERMARK,
    OverlayService.PREFS_KEY_UNIVERSAL_OVERLAY_TRANSPARENCY,
    OverlayService.PREFS_KEY_ENERGY_UPDATE_TOASTS,
    OverlayService.PREFS_KEY_HAPTIC_MASTER_ENABLED,
    OverlayService.PREFS_KEY_HAPTIC_OPP_SWAP_ENABLED,
    OverlayService.PREFS_KEY_HAPTIC_OPP_CHARGE_WARN_ENABLED,
    OverlayService.PREFS_KEY_HAPTIC_WARN_2F_ENABLED,
    OverlayService.PREFS_KEY_HAPTIC_CATCH_TRIPLE_ENABLED,
    OverlayService.PREFS_KEY_SHOW_ONE_BATTLE_DVR_BTN,
    OverlayService.PREFS_KEY_ALWAYS_ON_DVR_ENABLED,
    OverlayService.PREFS_KEY_ALLOW_MOBILE_DATA_DVR_UPLOAD,
    OverlayService.PREFS_KEY_IS_RANDOM_SCREEN_NAME,
    OverlayService.PREFS_KEY_REPLAY_EVER_PAID,
    PREFS_KEY_AUTO_UPLOAD_AI_LOGS
)

private val SYNCABLE_INT_PREF_KEYS = listOf(
    "overlay_scale_pct",
    OverlayService.PREFS_KEY_OVERLAY_TRANSPARENCY_PCT,
    OverlayService.PREFS_KEY_FAST_DETECT_TURN_OFFSET,
    OverlayService.PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES,
    OverlayService.PREFS_KEY_HP_DEBOUNCE_SAMPLES,
    OverlayService.PREFS_KEY_DEBOUNCE_TOLERANCE_PCT,
    OverlayService.PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS,
    OverlayService.PREFS_KEY_SWAP_THROW_ROLLBACK_WINDOW_MS,
    OverlayService.PREFS_KEY_SHIELD_CHIP_TOLERANCE_PCT,
    OverlayService.PREFS_KEY_HAPTIC_OPP_SWAP_WARN_SEC,
    OverlayService.PREFS_KEY_HAPTIC_CHARGE_TIMING_FASTS,
    OverlayService.PREFS_KEY_GBL_META_LOG_WEIGHT_PCT,
    OverlayService.PREFS_KEY_SHOW6_META_LOG_WEIGHT_PCT,
    OverlayService.PREFS_KEY_LIMITED_STD_BLEND_PCT_GBL,
    OverlayService.PREFS_KEY_LIMITED_STD_BLEND_PCT_SHOW6,
    OverlayService.PREFS_KEY_VIP_LOCAL_DVR_LIMIT,
    OverlayService.PREFS_KEY_COACH_SEARCH_DEPTH
)

private val SYNCABLE_FLOAT_PREF_KEYS = listOf(
    OverlayService.PREFS_KEY_GBL_META_DECAY_FACTOR,
    OverlayService.PREFS_KEY_SHOW6_META_DECAY_FACTOR,
    OverlayService.PREFS_KEY_LIMITED_STD_DECAY_GBL,
    OverlayService.PREFS_KEY_LIMITED_STD_DECAY_SHOW6
)

internal fun OverlayService.Companion.exportSyncableSettingsMapStatic(
    prefs: SharedPreferences
): Map<String, String> {
    val out = LinkedHashMap<String, String>()
    for (k in SYNCABLE_STRING_PREF_KEYS) {
        if (prefs.contains(k)) {
            prefs.getString(k, null)?.let { out["S:$k"] = it }
        }
    }
    for (k in SYNCABLE_BOOLEAN_PREF_KEYS) {
        if (prefs.contains(k)) {
            out["B:$k"] = prefs.getBoolean(k, false).toString()
        }
    }
    for (k in SYNCABLE_INT_PREF_KEYS) {
        if (prefs.contains(k)) {
            out["I:$k"] = prefs.getInt(k, 0).toString()
        }
    }
    for (k in SYNCABLE_FLOAT_PREF_KEYS) {
        if (prefs.contains(k)) {
            out["F:$k"] = prefs.getFloat(k, 0f).toString()
        }
    }
    return out
}

internal fun OverlayService.Companion.applySyncedSettingsMapStatic(
    prefs: SharedPreferences,
    settingsMap: Map<String, String>,
    settingsUpdatedAt: Long
) {
    if (settingsMap.isEmpty()) return
    val hasExplicitHudDmgMode = settingsMap.containsKey("S:${OverlayService.PREFS_KEY_HUD_DAMAGE_DISPLAY_MODE}")
    val editor = prefs.edit()
    for ((typedKey, rawVal) in settingsMap) {
        val sepIdx = typedKey.indexOf(':')
        if (sepIdx <= 0) continue
        val prefix = typedKey.substring(0, sepIdx)
        val key = typedKey.substring(sepIdx + 1)
        when (prefix) {
            "S" -> {
                if (key == PREFS_KEY_USER_SCREEN_NAME) {
                    val clean = OverlayService.sanitizeScreenNameStatic(rawVal)
                    if (clean.isNotEmpty()) editor.putString(key, clean)
                } else if (key == OverlayService.PREFS_KEY_CURRENT_USER_ELO) {
                    val parsedElo = rawVal.trim().toIntOrNull()?.takeIf { it in 300..3800 }
                    if (parsedElo != null) {
                        editor.putString(key, parsedElo.toString())
                    } else {
                        editor.putString(key, "")
                    }
                    OverlayService.activeCurrentUserElo = parsedElo
                } else if (key == OverlayService.PREFS_KEY_HUD_DAMAGE_DISPLAY_MODE) {
                    val normDmg = OverlayService.normalizeHudDamageDisplayModeStatic(rawVal)
                    editor.putString(key, normDmg)
                    editor.putBoolean(OverlayService.PREFS_KEY_HIDE_DAMAGE_PERCENTS, normDmg == OverlayService.HUD_DAMAGE_MODE_COUNTS)
                } else if (key == OverlayService.PREFS_KEY_SHIELD_CARD_DAMAGE_MODE) {
                    editor.putString(key, OverlayService.normalizeShieldCardDamageModeStatic(rawVal))
                } else if (key == OverlayService.PREFS_KEY_LEAK_GRAPH_PLACEMENT) {
                    editor.putString(key, OverlayService.normalizeLeakGraphPlacementStatic(rawVal))
                } else if (key == OverlayService.PREFS_KEY_GBL_RANK_RAMP_STATE_JSON) {
                    val syncGson = Gson()
                    val pulledAnchor = GblRankRampEngine.parseAnchorJson(rawVal, syncGson)
                    val localAnchor = GblRankRampEngine.loadAnchor(prefs, syncGson)
                    if (pulledAnchor != null && (localAnchor == null || pulledAnchor.updatedAt >= localAnchor.updatedAt)) {
                        editor.putString(key, syncGson.toJson(pulledAnchor))
                    }
                } else if (key == "app_combat_mode" || key == OverlayService.PREFS_KEY_APP_COMBAT_MODE) {
                    val normMode = if (rawVal.trim().equals("show6", ignoreCase = true)) "show6" else "gbl"
                    editor.putString(OverlayService.PREFS_KEY_APP_COMBAT_MODE, normMode)
                } else {
                    editor.putString(key, rawVal)
                }
            }
            "B" -> rawVal.toBooleanStrictOrNull()?.let { bVal ->
                if (key == OverlayService.PREFS_KEY_HIDE_DAMAGE_PERCENTS) {
                    if (!hasExplicitHudDmgMode) {
                        val mapped = if (bVal) OverlayService.HUD_DAMAGE_MODE_COUNTS else OverlayService.HUD_DAMAGE_MODE_EXACT
                        if (bVal || !prefs.contains(OverlayService.PREFS_KEY_HUD_DAMAGE_DISPLAY_MODE)) {
                            editor.putBoolean(key, bVal)
                            editor.putString(OverlayService.PREFS_KEY_HUD_DAMAGE_DISPLAY_MODE, mapped)
                        }
                    }
                } else {
                    editor.putBoolean(key, bVal)
                }
            }
            "I" -> rawVal.toIntOrNull()?.let { iVal ->
                editor.putInt(key, if (key == OverlayService.PREFS_KEY_COACH_SEARCH_DEPTH) iVal.coerceIn(0, 4) else iVal)
            }
            "F" -> rawVal.toFloatOrNull()?.let { editor.putFloat(key, it) }
        }
    }
    if (settingsUpdatedAt > 0L) {
        editor.putLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, settingsUpdatedAt)
    }
    editor.apply()
    OverlayService.syncTierThresholdsFromPrefs(prefs)
}

internal fun OverlayService.Companion.resolveSyncBattleLogCombatMode(
    log: SyncBattleLogRecord,
    show6PresetIds: Set<String> = emptySet()
): String {
    if (log.combatMode.equals("show6", ignoreCase = true)) return "show6"
    val lgUpper = log.league.trim().uppercase()
    if (
        lgUpper.contains("SHOW 6") ||
        lgUpper.contains("BATTLE FRONTIER") ||
        lgUpper.startsWith("BF (") ||
        lgUpper.startsWith("BF-")
    ) {
        return "show6"
    }
    val pid = log.presetId.trim()
    if (pid.isNotEmpty() && (pid.startsWith("show6-") || pid in show6PresetIds)) {
        return "show6"
    }
    return "gbl"
}

internal fun OverlayService.Companion.buildLocalSyncVaultPayload(
    prefs: SharedPreferences,
    gson: Gson
): SyncVaultPayload {
    val logsType = object : TypeToken<List<SyncBattleLogRecord>>() {}.type
    val teamsType = object : TypeToken<List<SyncTeamPresetRecord>>() {}.type
    val rostersType = object : TypeToken<List<OverlayService.Companion.Show6RosterPreset>>() {}.type
    val strListType = object : TypeToken<List<String>>() {}.type

    val gblTeamsRaw: List<SyncTeamPresetRecord> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_PERSISTENT_TEAMS, "[]"), teamsType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val show6TeamsRaw: List<SyncTeamPresetRecord> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_PRESETS_OF_3, "[]"), teamsType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val combinedTeamMap: LinkedHashMap<String, SyncTeamPresetRecord> = LinkedHashMap()
    val show6PresetIds = HashSet<String>()
    for (t in gblTeamsRaw) {
        val norm = TeamSyncReconciler.normalizeRecordMode(t.copy(combatMode = "gbl"))
        if (norm.id.isNotBlank()) combinedTeamMap[norm.id] = norm
    }
    for (t in show6TeamsRaw) {
        val norm = TeamSyncReconciler.normalizeRecordMode(t.copy(combatMode = "show6"))
        if (norm.id.isNotBlank()) {
            combinedTeamMap[norm.id] = norm
            show6PresetIds.add(norm.id)
        }
    }
    val teams: List<SyncTeamPresetRecord> = combinedTeamMap.values.toList()

    val gblLogsRaw: List<SyncBattleLogRecord> = try {
        val raw = prefs.getString(PREFS_KEY_BATTLE_LOGS, "[]") ?: "[]"
        val cleanRaw = OverlayService.stripHudThumbnailsFromRawJsonStatic(raw)
        gson.fromJson(cleanRaw, logsType) ?: emptyList()
    } catch (_: Throwable) { emptyList() }
    val show6LogsRaw: List<SyncBattleLogRecord> = try {
        val raw = prefs.getString(PREFS_KEY_SHOW6_BATTLE_LOGS, "[]") ?: "[]"
        val cleanRaw = OverlayService.stripHudThumbnailsFromRawJsonStatic(raw)
        gson.fromJson(cleanRaw, logsType) ?: emptyList()
    } catch (_: Throwable) { emptyList() }
    val combinedLogsMap = LinkedHashMap<String, SyncBattleLogRecord>(gblLogsRaw.size + show6LogsRaw.size)
    for (l in gblLogsRaw) {
        if (l.id.isBlank()) continue
        val resolvedMode = resolveSyncBattleLogCombatMode(l, show6PresetIds)
        combinedLogsMap[l.id] = if (l.combatMode == resolvedMode) l else l.copy(combatMode = resolvedMode)
    }
    for (l in show6LogsRaw) {
        if (l.id.isBlank()) continue
        val stamped = if (l.combatMode.equals("show6", ignoreCase = true)) l else l.copy(combatMode = "show6")
        val existing = combinedLogsMap[l.id]
        if (existing == null || max(stamped.updatedAt, stamped.timestampMs) >= max(existing.updatedAt, existing.timestampMs)) {
            combinedLogsMap[l.id] = stamped
        }
    }
    val logs: List<SyncBattleLogRecord> = combinedLogsMap.values.sortedByDescending { it.timestampMs }

    val builtType = object : TypeToken<List<BuiltPokemonEntry>>() {}.type
    val builtPokemon: List<BuiltPokemonEntry> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_BUILT_POKEMON_ROSTER, "[]"), builtType) ?: emptyList()
    } catch (_: Exception) { emptyList() }

    val gblDelLogs: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_DELETED_LOG_IDS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val show6DelLogs: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_DELETED_LOG_IDS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val delLogs: List<String> = (gblDelLogs + show6DelLogs).filter { it.isNotBlank() }.distinct()

    val gblDelTeams: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_DELETED_TEAM_IDS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val show6DelTeams: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_DELETED_TEAM_IDS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val delTeams: List<String> = (gblDelTeams + show6DelTeams).filter { it.isNotBlank() }.distinct()

    val delBuiltPokemon: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_DELETED_BUILT_POKEMON_IDS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }

    val myShow6Raw: List<OverlayService.Companion.Show6RosterPreset> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_ROSTERS_OF_6, "[]"), rostersType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val oppShow6Raw: List<OverlayService.Companion.Show6RosterPreset> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_OPPONENT_ROSTERS_OF_6, "[]"), rostersType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val delShow6RosterKeys: List<String> = try {
        gson.fromJson(prefs.getString(PREFS_KEY_DELETED_SHOW6_ROSTER_KEYS, "[]"), strListType) ?: emptyList()
    } catch (_: Exception) { emptyList() }
    val delShow6RosterSet = delShow6RosterKeys.toSet()
    val show6Rosters = mutableListOf<SyncShow6RosterRecord>()
    for (r in myShow6Raw) {
        if (r.id.isBlank()) continue
        val rk = "MY_${r.id.trim()}"
        if (rk in delShow6RosterSet) continue
        show6Rosters.add(
            SyncShow6RosterRecord(
                rosterKey = rk,
                side = "my",
                id = r.id.trim(),
                name = r.name,
                league = r.league,
                pokemon = r.pokemon,
                slots = r.slots,
                updatedAt = if (r.updatedAt > 0L) r.updatedAt else 1L,
                notes = r.notes
            )
        )
    }
    for (r in oppShow6Raw) {
        if (r.id.isBlank()) continue
        val rk = "OPP_${r.id.trim()}"
        if (rk in delShow6RosterSet) continue
        show6Rosters.add(
            SyncShow6RosterRecord(
                rosterKey = rk,
                side = "opp",
                id = r.id.trim(),
                name = r.name,
                league = r.league,
                pokemon = r.pokemon,
                slots = r.slots,
                updatedAt = if (r.updatedAt > 0L) r.updatedAt else 1L,
                notes = r.notes
            )
        )
    }

    val settingsMap = exportSyncableSettingsMapStatic(prefs = prefs)
    val settingsUpdAt = prefs.getLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, 0L)
    val extMetaMap = GoBattleLogImporter.getAllSnapshotsMapIncludingTombstones()
    val extMetaUpdAt = prefs.getLong(PREFS_KEY_EXTERNAL_META_UPDATED_AT, 0L)

    return SyncVaultPayload(
        schemaVersion = 3,
        updatedAt = System.currentTimeMillis(),
        battleLogs = logs,
        teamPresets = teams,
        deletedLogIds = delLogs,
        deletedTeamIds = delTeams,
        builtPokemon = builtPokemon,
        deletedBuiltPokemonIds = delBuiltPokemon,
        show6Rosters = show6Rosters.takeIf { it.isNotEmpty() },
        deletedShow6RosterKeys = delShow6RosterKeys.filter { it.isNotBlank() }.distinct().takeIf { it.isNotEmpty() },
        userSettings = settingsMap,
        settingsUpdatedAt = settingsUpdAt,
        externalMetaSnapshots = extMetaMap.takeIf { it.isNotEmpty() },
        externalMetaUpdatedAt = extMetaUpdAt
    )
}

internal fun OverlayService.Companion.saveReconciledSyncVaultLocally(
    prefs: SharedPreferences,
    gson: Gson,
    payload: SyncVaultPayload
) {
    val normGblTeams = payload.teamPresets
        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) != "show6" }
        .map { TeamSyncReconciler.normalizeRecordMode(it.copy(combatMode = "gbl")) }
    val normShow6Teams = payload.teamPresets
        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) == "show6" }
        .map { TeamSyncReconciler.normalizeRecordMode(it.copy(combatMode = "show6")) }
    val show6PresetIds = normShow6Teams.map { it.id }.toSet()

    val gblLogs = mutableListOf<SyncBattleLogRecord>()
    val show6Logs = mutableListOf<SyncBattleLogRecord>()
    for (l in payload.battleLogs) {
        val m = resolveSyncBattleLogCombatMode(l, show6PresetIds)
        if (m == "show6") show6Logs.add(l.copy(combatMode = "show6")) else gblLogs.add(l.copy(combatMode = "gbl"))
    }

    val compactedGblLogs: List<SyncBattleLogRecord> = OverlayService.compactSyncBattleLogsForStorageStatic(gblLogs)
    val compactedShow6Logs: List<SyncBattleLogRecord> = OverlayService.compactSyncBattleLogsForStorageStatic(show6Logs)
    val editor = prefs.edit()
        .putString(PREFS_KEY_BATTLE_LOGS, gson.toJson(compactedGblLogs))
        .putString(PREFS_KEY_SHOW6_BATTLE_LOGS, gson.toJson(compactedShow6Logs))
        .putString(PREFS_KEY_DELETED_LOG_IDS, gson.toJson(payload.deletedLogIds))
        .putString(PREFS_KEY_SHOW6_DELETED_LOG_IDS, gson.toJson(payload.deletedLogIds))
        .putString(PREFS_KEY_DELETED_TEAM_IDS, gson.toJson(payload.deletedTeamIds.filter { !it.startsWith("show6-preset3-") }))
        .putString(PREFS_KEY_SHOW6_DELETED_TEAM_IDS, gson.toJson(payload.deletedTeamIds.filter { it.startsWith("show6-preset3-") }))
        .putLong(PREFS_KEY_SYNC_LAST_AT, System.currentTimeMillis())
    if (normGblTeams.isNotEmpty() || payload.teamPresets.isNotEmpty()) {
        editor.putString(PREFS_KEY_PERSISTENT_TEAMS, gson.toJson(normGblTeams))
        editor.putString(PREFS_KEY_SHOW6_PRESETS_OF_3, gson.toJson(normShow6Teams))
    }
    if (payload.builtPokemon != null) {
        editor.putString(PREFS_KEY_BUILT_POKEMON_ROSTER, gson.toJson(payload.builtPokemon))
    }
    if (payload.deletedBuiltPokemonIds != null) {
        editor.putString(PREFS_KEY_DELETED_BUILT_POKEMON_IDS, gson.toJson(payload.deletedBuiltPokemonIds))
    }
    if (payload.show6Rosters != null) {
        val myRosters = payload.show6Rosters
            .filter { !it.side.equals("opp", ignoreCase = true) && !it.rosterKey.startsWith("OPP_") }
            .map {
                OverlayService.Companion.Show6RosterPreset(
                    id = it.id.ifBlank { it.rosterKey.removePrefix("MY_") },
                    name = it.name,
                    league = it.league,
                    pokemon = it.pokemon,
                    slots = it.slots,
                    updatedAt = it.updatedAt,
                    notes = it.notes
                )
            }
        val oppRosters = payload.show6Rosters
            .filter { it.side.equals("opp", ignoreCase = true) || it.rosterKey.startsWith("OPP_") }
            .map {
                OverlayService.Companion.Show6RosterPreset(
                    id = it.id.ifBlank { it.rosterKey.removePrefix("OPP_") },
                    name = it.name,
                    league = it.league,
                    pokemon = it.pokemon,
                    slots = it.slots,
                    updatedAt = it.updatedAt,
                    notes = it.notes
                )
            }
        editor.putString(PREFS_KEY_SHOW6_ROSTERS_OF_6, gson.toJson(myRosters))
        editor.putString(PREFS_KEY_SHOW6_OPPONENT_ROSTERS_OF_6, gson.toJson(oppRosters))
    }
    if (payload.deletedShow6RosterKeys != null) {
        editor.putString(PREFS_KEY_DELETED_SHOW6_ROSTER_KEYS, gson.toJson(payload.deletedShow6RosterKeys))
    }
    editor.apply()
    if (payload.userSettings.isNotEmpty()) {
        applySyncedSettingsMapStatic(prefs, payload.userSettings, payload.settingsUpdatedAt)
    }
}

private const val KEYSTORE_SECRET_ENC_PREFIX = "KS_GCM_V1:"
private const val ANDROID_KEYSTORE_ALIAS = "silphscope_keystore_aes_gcm_v1"
private val keystoreLock = Any()
@Volatile private var cachedKeystoreAesKey: javax.crypto.SecretKey? = null
private val keystoreDecryptCache = java.util.concurrent.ConcurrentHashMap<String, String>()

private fun getOrCreateAndroidKeystoreAesKey(): javax.crypto.SecretKey? {
    cachedKeystoreAesKey?.let { return it }
    synchronized(keystoreLock) {
        cachedKeystoreAesKey?.let { return it }
        return try {
            val ks = java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            val existing = ks.getEntry(ANDROID_KEYSTORE_ALIAS, null) as? java.security.KeyStore.SecretKeyEntry
            val key = if (existing != null) {
                existing.secretKey
            } else {
                val keyGenerator = javax.crypto.KeyGenerator.getInstance(
                    android.security.keystore.KeyProperties.KEY_ALGORITHM_AES,
                    "AndroidKeyStore"
                )
                val spec = android.security.keystore.KeyGenParameterSpec.Builder(
                    ANDROID_KEYSTORE_ALIAS,
                    android.security.keystore.KeyProperties.PURPOSE_ENCRYPT or android.security.keystore.KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build()
                keyGenerator.init(spec)
                keyGenerator.generateKey()
            }
            cachedKeystoreAesKey = key
            key
        } catch (_: Throwable) {
            null
        }
    }
}

internal fun OverlayService.Companion.encryptSecretWithKeystore(plaintext: String): String {
    val clean = plaintext.trim()
    if (clean.isEmpty()) return ""
    if (clean.startsWith(KEYSTORE_SECRET_ENC_PREFIX)) return clean
    return try {
        val secretKey = getOrCreateAndroidKeystoreAesKey() ?: return clean
        val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(javax.crypto.Cipher.ENCRYPT_MODE, secretKey)
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(clean.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(1 + iv.size + cipherBytes.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(cipherBytes, 0, combined, 1 + iv.size, cipherBytes.size)
        val out = KEYSTORE_SECRET_ENC_PREFIX + android.util.Base64.encodeToString(combined, android.util.Base64.NO_WRAP)
        if (keystoreDecryptCache.size > 64) keystoreDecryptCache.clear()
        keystoreDecryptCache[out] = clean
        out
    } catch (_: Throwable) {
        clean
    }
}

internal fun OverlayService.Companion.decryptSecretWithKeystore(stored: String?): String {
    val raw = stored?.trim().orEmpty()
    if (raw.isEmpty()) return ""
    if (!raw.startsWith(KEYSTORE_SECRET_ENC_PREFIX)) return raw
    keystoreDecryptCache[raw]?.let { return it }
    return try {
        val b64 = raw.removePrefix(KEYSTORE_SECRET_ENC_PREFIX)
        val combined = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
        if (combined.size <= 13) return ""
        val ivLen = combined[0].toInt() and 0xFF
        if (ivLen !in 12..16 || combined.size <= 1 + ivLen) return ""
        val iv = combined.copyOfRange(1, 1 + ivLen)
        val cipherBytes = combined.copyOfRange(1 + ivLen, combined.size)
        val secretKey = getOrCreateAndroidKeystoreAesKey() ?: return ""
        val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(javax.crypto.Cipher.DECRYPT_MODE, secretKey, javax.crypto.spec.GCMParameterSpec(128, iv))
        val plain = String(cipher.doFinal(cipherBytes), Charsets.UTF_8).trim()
        if (plain.isNotEmpty()) {
            if (keystoreDecryptCache.size > 64) keystoreDecryptCache.clear()
            keystoreDecryptCache[raw] = plain
        }
        plain
    } catch (_: Throwable) {
        ""
    }
}

internal fun getSecretPref(prefs: SharedPreferences, key: String, migratePlaintext: Boolean = true): String {
    val raw = prefs.getString(key, "")?.trim().orEmpty()
    if (raw.isEmpty()) return ""
    if (!raw.startsWith(KEYSTORE_SECRET_ENC_PREFIX)) {
        if (migratePlaintext) {
            val encrypted = OverlayService.encryptSecretWithKeystore(raw)
            if (encrypted.startsWith(KEYSTORE_SECRET_ENC_PREFIX)) {
                prefs.edit().putString(key, encrypted).apply()
            }
        }
        return raw
    }
    return OverlayService.decryptSecretWithKeystore(raw)
}

internal fun setSecretPref(prefs: SharedPreferences, key: String, value: String, removeOnEmpty: Boolean = true) {
    val clean = value.trim()
    if (clean.isEmpty()) {
        if (removeOnEmpty) prefs.edit().remove(key).apply()
    } else {
        prefs.edit().putString(key, OverlayService.encryptSecretWithKeystore(clean)).apply()
    }
}

internal fun OverlayService.Companion.getEffectiveReplayUnlockKey(prefs: SharedPreferences): String =
    getSecretPref(prefs, OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY)

internal fun OverlayService.Companion.setEffectiveReplayUnlockKey(prefs: SharedPreferences, key: String) =
    setSecretPref(prefs, OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY, key)

internal const val PREFS_KEY_COACH_GEMINI_API_KEY = "coach_gemini_api_key"
private const val PREFS_KEY_COACH_AI_NARRATIVE_CACHE = "coach_ai_set_narrative_cache_v1"

internal fun OverlayService.Companion.getEffectiveGeminiApiKey(prefs: SharedPreferences): String =
    getSecretPref(prefs, PREFS_KEY_COACH_GEMINI_API_KEY)

internal fun OverlayService.Companion.setEffectiveGeminiApiKey(prefs: SharedPreferences, key: String) =
    setSecretPref(prefs, PREFS_KEY_COACH_GEMINI_API_KEY, key)

internal fun OverlayService.Companion.getCachedAiSetNarrativeStatic(
    prefs: SharedPreferences,
    setId: String
): String? {
    val cleanId = setId.trim()
    if (cleanId.isEmpty()) return null
    val raw = prefs.getString(PREFS_KEY_COACH_AI_NARRATIVE_CACHE, "")?.trim().orEmpty()
    if (raw.isEmpty()) return null
    return try {
        val obj = org.json.JSONObject(raw)
        obj.optString(cleanId, "").trim().takeIf { it.isNotEmpty() }
    } catch (_: Throwable) {
        null
    }
}

internal fun OverlayService.Companion.putCachedAiSetNarrativeStatic(
    prefs: SharedPreferences,
    setId: String,
    narrative: String
) {
    val cleanId = setId.trim()
    val cleanText = narrative.trim()
    if (cleanId.isEmpty() || cleanText.isEmpty()) return
    try {
        val raw = prefs.getString(PREFS_KEY_COACH_AI_NARRATIVE_CACHE, "")?.trim().orEmpty()
        val obj = if (raw.isNotEmpty()) org.json.JSONObject(raw) else org.json.JSONObject()
        obj.put(cleanId, cleanText)
        val keys: MutableList<String> = mutableListOf()
        val it = obj.keys()
        while (it.hasNext()) keys.add(it.next())
        if (keys.size > 40) {
            for (k in keys.take(keys.size - 40)) {
                if (k != cleanId) obj.remove(k)
            }
        }
        prefs.edit().putString(PREFS_KEY_COACH_AI_NARRATIVE_CACHE, obj.toString()).apply()
    } catch (_: Throwable) {
    }
}

internal fun OverlayService.Companion.buildSetCoachAiPromptStatic(
    rep: OverlayService.SetCoachAuditReportKt
): String {
    val sb = StringBuilder()
    sb.append("You are an elite Pokémon GO PvP coach auditing a trainer's GBL set.\n")
    sb.append("League: ${rep.league} | Record: ${rep.recordLabel} | Grade: ${rep.setGrade} (${rep.setScore}/100)\n")
    sb.append("Timing: ${rep.timingGrade} (${rep.timingAccuracyPct}% Opt, -${rep.totalAvoidableTurnsLeaked}T leaked, +${rep.totalFreeTurnsDenied}T denied)\n")
    sb.append("Flags: caughtThrows=${rep.caughtThrowCount}, wastedResistedOrOverkill=${rep.wastedMoveCount}\n")
    if (rep.trueOppSwapsCount > 0) {
        val reactStr = rep.avgSwapReactionSec?.let { "${it}s" } ?: "—"
        val lockStr = rep.avgSwapPostLockTurns?.let { "+${it}T post-lock" } ?: ""
        sb.append("Swap Reaction: ${rep.counterSwapCount}/${rep.trueOppSwapsCount} instant counter (avg $reactStr $lockStr), ${rep.chipPivotCount} intentional chip/charge pivots.\n")
    }
    if (rep.lossBreakdowns.isNotEmpty()) {
        sb.append("Loss Breakdowns (ordered by winnability):\n")
        for (lb in rep.lossBreakdowns.take(5)) {
            sb.append("- #${lb.battleIndexInSet} vs ${lb.opponentTeamLabel} [${lb.matchupBadge}] (Score ${lb.battleScore}): ${lb.primaryMistakeLine} | ${lb.coachPickLine}")
            if (!lb.secondaryNote.isNullOrBlank()) sb.append(" | ${lb.secondaryNote}")
            sb.append("\n")
        }
    }
    if (rep.topMoments.isNotEmpty()) {
        sb.append("Key Inflections:\n")
        for (m in rep.topMoments.take(5)) {
            val pct = kotlin.math.round(m.deltaFog * 100.0).toInt()
            sb.append("- #${m.battleIndexInSet} (${m.result}) @${kotlin.math.round(m.tSec).toInt()}s [${m.verdict} ${pct}%]: ${m.headline} | Alt: ${m.bestAltSummary}\n")
        }
    }
    sb.append("\nWrite a crisp 3-part coaching debrief (~140-200 words, plain bullets, NO markdown tables):\n")
    sb.append("1. Real Turning Points in Losses vs Hard-RPS Alignment Variance\n")
    sb.append("2. Swap Reaction & Energy/Move Discipline (note caught/resisted throws if any)\n")
    sb.append("3. Concrete Adjustment for Next Set")
    return sb.toString()
}

internal fun OverlayService.Companion.fetchGeminiSetDeepDiveBlocking(
    apiKey: String,
    rep: OverlayService.SetCoachAuditReportKt
): Pair<Boolean, String> {
    val cleanKey = apiKey.trim()
    if (cleanKey.isEmpty()) return false to "Missing Gemini API key."

    val promptText = buildSetCoachAiPromptStatic(rep)
    val reqJson = org.json.JSONObject().apply {
        put(
            "contents",
            org.json.JSONArray().put(
                org.json.JSONObject().put(
                    "parts",
                    org.json.JSONArray().put(
                        org.json.JSONObject().put("text", promptText)
                    )
                )
            )
        )
        put(
            "generationConfig",
            org.json.JSONObject().apply {
                put("temperature", 0.25)
                put("maxOutputTokens", 1024)
            }
        )
    }
    val payloadBytes = reqJson.toString().toByteArray(Charsets.UTF_8)

    fun isModelUnavailableError(status: Int, errMsg: String): Boolean {
        val low = errMsg.lowercase()
        return status == 404 ||
            (status == 400 && (
                low.contains("not found") ||
                    low.contains("no longer available") ||
                    low.contains("deprecated") ||
                    low.contains("not supported")
                ))
    }

    fun tryGenerateWithModel(modelId: String): Triple<Boolean, Boolean, String> {
        val cleanModel = modelId.removePrefix("models/").trim()
        val endpoint = "https://generativelanguage.googleapis.com/v1beta/models/$cleanModel:generateContent"
        var conn: java.net.HttpURLConnection? = null
        return try {
            val url = java.net.URL(endpoint)
            conn = (url.openConnection() as java.net.HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12000
                readTimeout = 20000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                setRequestProperty("x-goog-api-key", cleanKey)
            }
            conn.outputStream.use { os -> os.write(payloadBytes) }
            val status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            val bodyStr = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (status !in 200..299) {
                val errMsg = try {
                    org.json.JSONObject(bodyStr).optJSONObject("error")?.optString("message").orEmpty()
                } catch (_: Throwable) {
                    ""
                }.ifBlank { bodyStr.take(180) }
                return Triple(false, isModelUnavailableError(status, errMsg), "HTTP $status: $errMsg")
            }
            val respObj = org.json.JSONObject(bodyStr)
            val cands = respObj.optJSONArray("candidates")
            val firstCand = cands?.optJSONObject(0)
            val parts = firstCand?.optJSONObject("content")?.optJSONArray("parts")
            val sbText = StringBuilder()
            if (parts != null) {
                for (pi in 0 until parts.length()) {
                    val pt = parts.optJSONObject(pi)?.optString("text", "").orEmpty()
                    if (pt.isNotBlank()) {
                        if (sbText.isNotEmpty()) sbText.append("\n")
                        sbText.append(pt.trim())
                    }
                }
            }
            val out = sbText.toString().trim()
            if (out.isEmpty()) {
                Triple(false, false, "Empty response from Gemini.")
            } else {
                Triple(true, false, out)
            }
        } catch (t: Throwable) {
            Triple(false, false, "Network/Parse error: ${t.message ?: t.javaClass.simpleName}")
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Throwable) {
            }
        }
    }

    fun discoverFlashModels(): List<String> {
        var conn: java.net.HttpURLConnection? = null
        return try {
            val url = java.net.URL("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100")
            conn = (url.openConnection() as java.net.HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10000
                readTimeout = 12000
                setRequestProperty("x-goog-api-key", cleanKey)
            }
            if (conn.responseCode !in 200..299) return emptyList()
            val bodyStr = conn.inputStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val arr = org.json.JSONObject(bodyStr).optJSONArray("models") ?: return emptyList()
            val excludedTokens: List<String> = listOf("tts", "image", "audio", "embedding", "robotics", "computer-use", "live")
            val discovered: MutableList<String> = mutableListOf()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val rawName = obj.optString("name", "").removePrefix("models/").trim()
                val low = rawName.lowercase()
                if (!low.contains("flash") || excludedTokens.any { low.contains(it) }) continue
                val methods = obj.optJSONArray("supportedGenerationMethods") ?: continue
                var supportsGen = false
                for (mi in 0 until methods.length()) {
                    if (methods.optString(mi) == "generateContent") {
                        supportsGen = true
                        break
                    }
                }
                if (supportsGen) discovered.add(rawName)
            }
            discovered.sortedWith(
                compareByDescending<String> { it.lowercase().contains("latest") }
                    .thenByDescending { Regex("(\\d+(?:\\.\\d+)?)").find(it)?.groupValues?.get(1)?.toDoubleOrNull() ?: 0.0 }
                    .thenBy { it.lowercase().contains("lite") }
            ).take(2)
        } catch (_: Throwable) {
            emptyList()
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Throwable) {
            }
        }
    }

    val candidateModels: List<String> = listOf(
        "gemini-flash-latest",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-2.5-flash-lite"
    )
    var lastErr = "Gemini model unavailable."
    for (mId in candidateModels) {
        val (ok, unavailable, resultText) = tryGenerateWithModel(mId)
        if (ok) return true to resultText
        lastErr = resultText
        if (!unavailable) return false to lastErr
    }

    val triedSet = candidateModels.map { it.lowercase() }.toSet()
    for (mId in discoverFlashModels()) {
        if (mId.lowercase() in triedSet) continue
        val (ok, unavailable, resultText) = tryGenerateWithModel(mId)
        if (ok) return true to resultText
        lastErr = resultText
        if (!unavailable) return false to lastErr
    }
    return false to lastErr
}

internal fun OverlayService.Companion.getDeviceIngestTokenStatic(prefs: SharedPreferences): String =
    getSecretPref(prefs, OverlayService.PREFS_KEY_DEVICE_INGEST_TOKEN, migratePlaintext = false)

internal fun OverlayService.Companion.setDeviceIngestTokenStatic(prefs: SharedPreferences, token: String) =
    setSecretPref(prefs, OverlayService.PREFS_KEY_DEVICE_INGEST_TOKEN, token, removeOnEmpty = false)

internal fun OverlayService.Companion.getVaultSessionTokenStatic(prefs: SharedPreferences): String =
    getSecretPref(prefs, OverlayService.PREFS_KEY_VAULT_SESSION_TOKEN)

internal fun OverlayService.Companion.setVaultSessionTokenStatic(prefs: SharedPreferences, token: String) =
    setSecretPref(prefs, OverlayService.PREFS_KEY_VAULT_SESSION_TOKEN, token)

internal fun OverlayService.Companion.applyWorkerClientAuthHeaders(
    builder: Request.Builder,
    prefs: SharedPreferences,
    screenName: String,
    deviceHash: String = getDeviceTelemetryHashStatic(prefs)
): Request.Builder {
    builder.header("X-SilphScope-Client-Key", CLOUDFLARE_CLIENT_INGEST_KEY)
    builder.header("X-Trainer-Screen-Name", screenName)
    if (deviceHash.isNotBlank()) {
        builder.header("X-Device-Hash", deviceHash)
    }
    val devToken = getDeviceIngestTokenStatic(prefs)
    if (devToken.isNotBlank()) {
        builder.header("X-Device-Ingest-Token", devToken)
    }
    val vaultSession = getVaultSessionTokenStatic(prefs)
    if (vaultSession.isNotBlank()) {
        builder.header("X-Vault-Session", vaultSession)
    }
    return builder
}

private data class AppliedVaultDeltaStats(
    val totalLogs: Int,
    val totalTeams: Int,
    val totalBuiltPokemon: Int,
    val totalShow6Rosters: Int,
    val newOrUpdatedLogs: Int,
    val newOrUpdatedTeams: Int,
    val newOrUpdatedBuiltPokemon: Int,
    val newOrUpdatedShow6Rosters: Int,
    val deletedLogIdsList: List<String>,
    val deletedTeamIdsList: List<String>,
    val deletedBuiltPokemonIdsList: List<String>,
    val deletedShow6RosterKeysList: List<String>,
    val mutatedLocally: Boolean,
    val autoPushLocalTeams: List<SyncTeamPresetRecord> = emptyList(),
    val shouldPushTeamOrderGbl: Boolean = false,
    val shouldPushTeamOrderShow6: Boolean = false,
    val updatedOrderState: TeamSyncReconciler.TeamOrderLocalState = TeamSyncReconciler.TeamOrderLocalState(),
    val conflicts: List<TeamSyncReconciler.TeamSyncDeltaConflict> = emptyList()
)

@Volatile
internal var lastCloudVaultSyncMutatedLocally: Boolean = false

@Volatile
internal var pendingTeamSyncConflicts: List<TeamSyncReconciler.TeamSyncDeltaConflict> = emptyList()

@Volatile
internal var lastTeamConflictSnoozedAtMs: Long = 0L

private fun applyCloudflareVaultDeltasLocally(
    prefs: SharedPreferences,
    gson: Gson,
    localPayload: SyncVaultPayload,
    remoteUpsertedLogs: List<SyncBattleLogRecord>,
    remoteDeletedLogIds: List<String>,
    remoteUpsertedTeams: List<SyncTeamPresetRecord>,
    remoteDeletedTeamIds: List<String>,
    remoteDeletedTeamMeta: List<TeamSyncReconciler.DeletedTeamMetaRecord> = emptyList(),
    teamsSnapshotFull: Boolean = false,
    hasTeamBaseline: Boolean = false,
    localOrderState: TeamSyncReconciler.TeamOrderLocalState = TeamSyncReconciler.TeamOrderLocalState(),
    remoteTeamOrder: TeamSyncReconciler.TeamOrderWirePayload? = null,
    teamOrderMismatch: Boolean = false,
    remoteUpsertedBuiltPokemon: List<BuiltPokemonEntry> = emptyList(),
    remoteDeletedBuiltPokemonIds: List<String> = emptyList(),
    remoteUpsertedShow6Rosters: List<SyncShow6RosterRecord> = emptyList(),
    remoteDeletedShow6RosterKeys: List<String> = emptyList(),
    remoteSettings: Map<String, String>?,
    remoteSettingsUpdatedAt: Long
): AppliedVaultDeltaStats {
    val localDelLogs = localPayload.deletedLogIds.toMutableSet()
    val localDelTeams = localPayload.deletedTeamIds.toMutableSet()
    val localDelBuilt = localPayload.deletedBuiltPokemonIds.orEmpty().toMutableSet()
    val localBuiltList = localPayload.builtPokemon.orEmpty()
    val localDelShow6Rosters = localPayload.deletedShow6RosterKeys.orEmpty().toMutableSet()
    val localShow6RosterList = localPayload.show6Rosters.orEmpty()

    var newOrUpdatedTeams = 0
    var teamsMutated = false
    var delTeamsMutated = false
    val finalTeamsCount: Int
    val finalShow6PresetIds: Set<String>
    val finalDeletedTeamsCombined: List<String>
    val autoPushLocalTeamsList: List<SyncTeamPresetRecord>
    val shouldPushTeamOrderGblOut: Boolean
    val shouldPushTeamOrderShow6Out: Boolean
    val updatedOrderStateOut: TeamSyncReconciler.TeamOrderLocalState
    val detectedTeamConflicts: List<TeamSyncReconciler.TeamSyncDeltaConflict>

    val shouldReconcileTeams = teamsSnapshotFull || !hasTeamBaseline || teamOrderMismatch ||
        !localOrderState.hasOrderBaseline ||
        remoteUpsertedTeams.isNotEmpty() || remoteDeletedTeamIds.isNotEmpty()

    if (!shouldReconcileTeams) {
        finalTeamsCount = localPayload.teamPresets.count { it.id.isNotBlank() && it.id !in localDelTeams }
        finalShow6PresetIds = localPayload.teamPresets
            .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) == "show6" }
            .map { it.id }
            .toSet()
        finalDeletedTeamsCombined = localPayload.deletedTeamIds
        autoPushLocalTeamsList = emptyList()
        shouldPushTeamOrderGblOut = false
        shouldPushTeamOrderShow6Out = false
        updatedOrderStateOut = localOrderState
        detectedTeamConflicts = pendingTeamSyncConflicts
    } else {
        val strListType = object : TypeToken<List<String>>() {}.type
        val localGblDelIds: List<String> = try {
            gson.fromJson(prefs.getString(PREFS_KEY_DELETED_TEAM_IDS, "[]"), strListType) ?: emptyList()
        } catch (_: Exception) { emptyList() }
        val localShow6DelIds: List<String> = try {
            gson.fromJson(prefs.getString(PREFS_KEY_SHOW6_DELETED_TEAM_IDS, "[]"), strListType) ?: emptyList()
        } catch (_: Exception) { emptyList() }
        val localGblTeams = localPayload.teamPresets.filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) != "show6" }
        val localShow6Teams = localPayload.teamPresets.filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) == "show6" }
        val baselines = TeamSyncReconciler.loadTeamBaselines(prefs, gson)
        val localDelMeta = TeamSyncReconciler.loadDeletedTeamMeta(prefs, gson)
        val remoteDelMetaMap = remoteDeletedTeamMeta.filter { it.id.isNotBlank() }.associateBy { it.id }

        val recRes = TeamSyncReconciler.reconcileAllTeamsThreeWay(
            localGblTeams = localGblTeams,
            localShow6Teams = localShow6Teams,
            localGblDelIds = localGblDelIds,
            localShow6DelIds = localShow6DelIds,
            localDeletedMeta = localDelMeta,
            baselines = baselines,
            hasExistingBaseline = hasTeamBaseline,
            remoteUpsertedTeams = remoteUpsertedTeams,
            remoteDeletedTeamIds = remoteDeletedTeamIds,
            remoteDeletedMeta = remoteDelMetaMap,
            isFullRemoteSnapshot = teamsSnapshotFull,
            localOrderState = localOrderState,
            remoteTeamOrder = remoteTeamOrder
        )

        newOrUpdatedTeams = recRes.newOrUpdatedCount
        teamsMutated = recRes.mutatedLocally
        delTeamsMutated = recRes.gblDeletedIds != localGblDelIds || recRes.show6DeletedIds != localShow6DelIds
        finalTeamsCount = recRes.gblTeams.size + recRes.show6Teams.size
        finalShow6PresetIds = recRes.show6Teams.map { it.id }.toSet()
        finalDeletedTeamsCombined = (recRes.gblDeletedIds + recRes.show6DeletedIds).distinct()
        autoPushLocalTeamsList = recRes.autoPushLocalTeams
        shouldPushTeamOrderGblOut = recRes.shouldPushTeamOrderGbl
        shouldPushTeamOrderShow6Out = recRes.shouldPushTeamOrderShow6
        updatedOrderStateOut = recRes.updatedOrderState
        detectedTeamConflicts = recRes.conflicts
        pendingTeamSyncConflicts = detectedTeamConflicts

        val tEd = prefs.edit()
        if (recRes.mutatedLocally || !hasTeamBaseline || !localOrderState.hasOrderBaseline) {
            if (recRes.gblTeams.isNotEmpty() || recRes.gblDeletedIds.isNotEmpty()) {
                tEd.putString(PREFS_KEY_PERSISTENT_TEAMS, gson.toJson(recRes.gblTeams))
            }
            if (recRes.show6Teams.isNotEmpty() || recRes.show6DeletedIds.isNotEmpty()) {
                tEd.putString(PREFS_KEY_SHOW6_PRESETS_OF_3, gson.toJson(recRes.show6Teams))
            }
            val curGblSel = prefs.getString("gbl_selected_preset_id", null).orEmpty()
            if (curGblSel.isNotEmpty() && recRes.gblTeams.none { it.id == curGblSel } && recRes.gblTeams.isNotEmpty()) {
                tEd.putString("gbl_selected_preset_id", recRes.gblTeams.first().id)
            }
            val curS6Sel = prefs.getString(PREFS_KEY_SHOW6_SELECTED_PRESET_ID, null).orEmpty()
            if (curS6Sel.isNotEmpty() && recRes.show6Teams.none { it.id == curS6Sel } && recRes.show6Teams.isNotEmpty()) {
                tEd.putString(PREFS_KEY_SHOW6_SELECTED_PRESET_ID, recRes.show6Teams.first().id)
            }
        }
        tEd.putString(PREFS_KEY_DELETED_TEAM_IDS, gson.toJson(recRes.gblDeletedIds))
        tEd.putString(PREFS_KEY_SHOW6_DELETED_TEAM_IDS, gson.toJson(recRes.show6DeletedIds))
        TeamSyncReconciler.saveTeamBaselines(tEd, gson, recRes.updatedBaselines)
        TeamSyncReconciler.saveDeletedTeamMeta(tEd, gson, recRes.updatedDeletedMeta)
        TeamSyncReconciler.saveTeamOrderState(tEd, gson, recRes.updatedOrderState)
        tEd.apply()
    }

    var newOrUpdatedLogs = 0
    var logsMutated = false
    var delLogsMutated = false
    val finalLogsCount: Int

    if (remoteUpsertedLogs.isEmpty() && remoteDeletedLogIds.isEmpty()) {
        finalLogsCount = localPayload.battleLogs.count { it.id.isNotBlank() && it.id !in localDelLogs }
    } else {
        val logMap = LinkedHashMap<String, SyncBattleLogRecord>(localPayload.battleLogs.size + remoteUpsertedLogs.size)
        for (l in localPayload.battleLogs) {
            if (l.id.isNotBlank() && l.id !in localDelLogs) {
                logMap[l.id] = l
            }
        }
        for (delId in remoteDeletedLogIds) {
            if (delId.isNotBlank()) {
                if (localDelLogs.add(delId)) delLogsMutated = true
                if (logMap.remove(delId) != null) logsMutated = true
            }
        }
        for (r in remoteUpsertedLogs) {
            if (r.id.isBlank()) continue
            if (localDelLogs.remove(r.id)) delLogsMutated = true
            val existing = logMap[r.id]
            val resolvedMode = OverlayService.resolveSyncBattleLogCombatMode(r, finalShow6PresetIds)
            val stamped = if (r.combatMode == resolvedMode) r else r.copy(combatMode = resolvedMode)
            if (existing == null) {
                logMap[r.id] = stamped
                newOrUpdatedLogs++
                logsMutated = true
            } else {
                val lUpd = if (existing.updatedAt > 0L) existing.updatedAt else existing.timestampMs
                val rUpd = if (stamped.updatedAt > 0L) stamped.updatedAt else stamped.timestampMs
                if (rUpd > lUpd) {
                    logMap[r.id] = stamped
                    newOrUpdatedLogs++
                    logsMutated = true
                }
            }
        }
        if (logsMutated) {
            val mergedLogs = logMap.values.sortedByDescending { it.timestampMs }
            finalLogsCount = mergedLogs.size
            val gblLogsOut = mutableListOf<SyncBattleLogRecord>()
            val show6LogsOut = mutableListOf<SyncBattleLogRecord>()
            for (entry in mergedLogs) {
                if (OverlayService.resolveSyncBattleLogCombatMode(entry, finalShow6PresetIds) == "show6") {
                    show6LogsOut.add(entry.copy(combatMode = "show6"))
                } else {
                    gblLogsOut.add(entry.copy(combatMode = "gbl"))
                }
            }
            val compactedGblOut: List<SyncBattleLogRecord> = OverlayService.compactSyncBattleLogsForStorageStatic(gblLogsOut)
            val compactedShow6Out: List<SyncBattleLogRecord> = OverlayService.compactSyncBattleLogsForStorageStatic(show6LogsOut)
            prefs.edit()
                .putString(PREFS_KEY_BATTLE_LOGS, gson.toJson(compactedGblOut))
                .putString(PREFS_KEY_SHOW6_BATTLE_LOGS, gson.toJson(compactedShow6Out))
                .apply()
        } else {
            finalLogsCount = logMap.size
        }
    }

    var newOrUpdatedBuilt = 0
    var builtMutated = false
    var delBuiltMutated = false
    val finalBuiltCount: Int

    if (remoteUpsertedBuiltPokemon.isEmpty() && remoteDeletedBuiltPokemonIds.isEmpty()) {
        finalBuiltCount = localBuiltList.count { it.id.isNotBlank() && it.id !in localDelBuilt }
    } else {
        val builtMap = LinkedHashMap<String, BuiltPokemonEntry>(localBuiltList.size + remoteUpsertedBuiltPokemon.size)
        for (b in localBuiltList) {
            if (b.id.isNotBlank() && b.id !in localDelBuilt) {
                builtMap[b.id] = b
            }
        }
        for (delBid in remoteDeletedBuiltPokemonIds) {
            if (delBid.isNotBlank()) {
                if (localDelBuilt.add(delBid)) delBuiltMutated = true
                if (builtMap.remove(delBid) != null) builtMutated = true
            }
        }
        for (r in remoteUpsertedBuiltPokemon) {
            if (r.id.isBlank()) continue
            if (localDelBuilt.remove(r.id)) delBuiltMutated = true
            val existing = builtMap[r.id]
            if (existing == null) {
                builtMap[r.id] = r
                newOrUpdatedBuilt++
                builtMutated = true
            } else {
                val lUpd = if (existing.updatedAt > 0L) existing.updatedAt else 1L
                val rUpd = if (r.updatedAt > 0L) r.updatedAt else 1L
                if (rUpd > lUpd) {
                    builtMap[r.id] = r
                    newOrUpdatedBuilt++
                    builtMutated = true
                }
            }
        }
        val mergedBuilt = builtMap.values.sortedByDescending { it.updatedAt }
        finalBuiltCount = mergedBuilt.size
        if (builtMutated) {
            prefs.edit().putString(PREFS_KEY_BUILT_POKEMON_ROSTER, gson.toJson(mergedBuilt)).apply()
        }
    }

    var newOrUpdatedShow6Rosters = 0
    var show6RostersMutated = false
    var delShow6RostersMutated = false
    val finalShow6RostersCount: Int

    if (remoteUpsertedShow6Rosters.isEmpty() && remoteDeletedShow6RosterKeys.isEmpty()) {
        finalShow6RostersCount = localShow6RosterList.count { it.rosterKey.isNotBlank() && it.rosterKey !in localDelShow6Rosters }
    } else {
        val rosterMap = LinkedHashMap<String, SyncShow6RosterRecord>(localShow6RosterList.size + remoteUpsertedShow6Rosters.size)
        for (sr in localShow6RosterList) {
            if (sr.rosterKey.isNotBlank() && sr.rosterKey !in localDelShow6Rosters) {
                rosterMap[sr.rosterKey] = sr
            }
        }
        for (delRk in remoteDeletedShow6RosterKeys) {
            if (delRk.isNotBlank()) {
                if (localDelShow6Rosters.add(delRk)) delShow6RostersMutated = true
                if (rosterMap.remove(delRk) != null) show6RostersMutated = true
            }
        }
        for (rawR in remoteUpsertedShow6Rosters) {
            val side = if (rawR.side.equals("opp", ignoreCase = true) || rawR.rosterKey.startsWith("OPP_")) "opp" else "my"
            val rid = rawR.id.ifBlank { rawR.rosterKey.removePrefix("MY_").removePrefix("OPP_") }.trim()
            if (rid.isBlank()) continue
            val rk = rawR.rosterKey.ifBlank { "${if (side == "opp") "OPP_" else "MY_"}$rid" }
            val r = rawR.copy(rosterKey = rk, side = side, id = rid)
            if (localDelShow6Rosters.remove(rk)) delShow6RostersMutated = true
            val existing = rosterMap[rk]
            if (existing == null) {
                rosterMap[rk] = r
                newOrUpdatedShow6Rosters++
                show6RostersMutated = true
            } else {
                val lUpd = if (existing.updatedAt > 0L) existing.updatedAt else 1L
                val rUpd = if (r.updatedAt > 0L) r.updatedAt else 1L
                if (rUpd > lUpd) {
                    rosterMap[rk] = r
                    newOrUpdatedShow6Rosters++
                    show6RostersMutated = true
                }
            }
        }
        finalShow6RostersCount = rosterMap.size
        if (show6RostersMutated) {
            val allMerged = rosterMap.values.sortedByDescending { it.updatedAt }
            val myOut = allMerged.filter { it.side == "my" }.map {
                OverlayService.Companion.Show6RosterPreset(
                    id = it.id,
                    name = it.name,
                    league = it.league,
                    pokemon = it.pokemon,
                    slots = it.slots,
                    updatedAt = it.updatedAt,
                    notes = it.notes
                )
            }
            val oppOut = allMerged.filter { it.side == "opp" }.map {
                OverlayService.Companion.Show6RosterPreset(
                    id = it.id,
                    name = it.name,
                    league = it.league,
                    pokemon = it.pokemon,
                    slots = it.slots,
                    updatedAt = it.updatedAt,
                    notes = it.notes
                )
            }
            prefs.edit()
                .putString(PREFS_KEY_SHOW6_ROSTERS_OF_6, gson.toJson(myOut))
                .putString(PREFS_KEY_SHOW6_OPPONENT_ROSTERS_OF_6, gson.toJson(oppOut))
                .apply()
        }
    }

    val delLogsList = if (delLogsMutated) localDelLogs.toList() else localPayload.deletedLogIds
    val delTeamsList = finalDeletedTeamsCombined
    val delBuiltList = if (delBuiltMutated) localDelBuilt.toList() else localPayload.deletedBuiltPokemonIds.orEmpty()
    val delShow6RostersList = if (delShow6RostersMutated) localDelShow6Rosters.toList() else localPayload.deletedShow6RosterKeys.orEmpty()

    if (delLogsMutated || delBuiltMutated || delShow6RostersMutated) {
        val tombEditor = prefs.edit()
        if (delLogsMutated) {
            tombEditor.putString(PREFS_KEY_DELETED_LOG_IDS, gson.toJson(delLogsList))
            tombEditor.putString(PREFS_KEY_SHOW6_DELETED_LOG_IDS, gson.toJson(delLogsList))
        }
        if (delBuiltMutated) tombEditor.putString(PREFS_KEY_DELETED_BUILT_POKEMON_IDS, gson.toJson(delBuiltList))
        if (delShow6RostersMutated) tombEditor.putString(PREFS_KEY_DELETED_SHOW6_ROSTER_KEYS, gson.toJson(delShow6RostersList))
        tombEditor.apply()
    }

    var settingsMutated = false
    val localSettingsUpdAt = prefs.getLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, 0L)
    if (!remoteSettings.isNullOrEmpty() && (localSettingsUpdAt == 0L || remoteSettingsUpdatedAt > localSettingsUpdAt)) {
        OverlayService.applySyncedSettingsMapStatic(prefs, remoteSettings, remoteSettingsUpdatedAt)
        settingsMutated = true
    }

    return AppliedVaultDeltaStats(
        totalLogs = finalLogsCount,
        totalTeams = finalTeamsCount,
        totalBuiltPokemon = finalBuiltCount,
        totalShow6Rosters = finalShow6RostersCount,
        newOrUpdatedLogs = newOrUpdatedLogs,
        newOrUpdatedTeams = newOrUpdatedTeams,
        newOrUpdatedBuiltPokemon = newOrUpdatedBuilt,
        newOrUpdatedShow6Rosters = newOrUpdatedShow6Rosters,
        deletedLogIdsList = delLogsList,
        deletedTeamIdsList = delTeamsList,
        deletedBuiltPokemonIdsList = delBuiltList,
        deletedShow6RosterKeysList = delShow6RostersList,
        mutatedLocally = logsMutated || teamsMutated || builtMutated || show6RostersMutated || settingsMutated,
        autoPushLocalTeams = autoPushLocalTeamsList,
        shouldPushTeamOrderGbl = shouldPushTeamOrderGblOut,
        shouldPushTeamOrderShow6 = shouldPushTeamOrderShow6Out,
        updatedOrderState = updatedOrderStateOut,
        conflicts = detectedTeamConflicts
    )
}

internal fun OverlayService.Companion.syncWithCloudflareVaultBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    forceFullPull: Boolean = false,
    forceFullPush: Boolean = false,
    explicitResolvedTeams: List<SyncTeamPresetRecord>? = null,
    explicitDeletedTeamIds: List<String>? = null,
    explicitDeletedTeamTimestamps: Map<String, Long>? = null,
    explicitResolvedTeamOrder: TeamSyncReconciler.TeamOrderWirePayload? = null
): Pair<Boolean, String> {
    lastCloudVaultSyncMutatedLocally = false
    val rawName = getRequiredScreenNameStatic(prefs)
    val safeUser = sanitizeScreenNameStatic(rawName)
    if (!isValidScreenNameStatic(safeUser)) {
        return false to "Choose a Trainer ID in Settings first to enable SilphScope Cloud Vault sync."
    }

    val alreadyMigrated = prefs.getBoolean(OverlayService.PREFS_KEY_D1_VAULT_MIGRATED_V731, false)
    val isInitialMigration = !alreadyMigrated
    val hasExplicitResolution = explicitResolvedTeams != null || explicitDeletedTeamIds != null || explicitResolvedTeamOrder != null
    val hasTeamBaseline = prefs.contains(OverlayService.PREFS_KEY_CLOUD_TEAM_BASELINES_V794)
    val teamBaselines = TeamSyncReconciler.loadTeamBaselines(prefs, gson)
    val localDelMetaMap = TeamSyncReconciler.loadDeletedTeamMeta(prefs, gson)
    val localOrderState = TeamSyncReconciler.loadTeamOrderState(prefs, gson)
    val localPayload = buildLocalSyncVaultPayload(prefs, gson)
    val clientTeamsDigest = TeamSyncReconciler.computeVaultTeamsDigest(localPayload.teamPresets)
    val localGblIds = localPayload.teamPresets
        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) != "show6" }
        .map { it.id }
    val localShow6Ids = localPayload.teamPresets
        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) == "show6" }
        .map { it.id }
    val clientTeamOrderDigest = TeamSyncReconciler.computeTeamOrderDigest(localGblIds, localShow6Ids)

    val savedCursorMs = prefs.getLong(OverlayService.PREFS_KEY_CLOUD_SYNC_CURSOR_MS, 0L)
    // Auto-recover full history from Cloud if local battle logs were cleared while a cursor was cached
    val cursorMs = if (isInitialMigration || forceFullPull || (localPayload.battleLogs.isEmpty() && savedCursorMs > 0L)) {
        0L
    } else {
        savedCursorMs
    }
    val lastPushedMs = if (isInitialMigration || forceFullPush) 0L else prefs.getLong(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_MS, 0L)
    val lastPushedSettingsMs = if (isInitialMigration || forceFullPush) 0L else prefs.getLong(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_SETTINGS_MS, 0L)

    val tombstonesSig = (
        localPayload.deletedLogIds.sorted().joinToString(",") + "|" +
            localPayload.deletedTeamIds.sorted().joinToString(",") + "|" +
            localPayload.deletedBuiltPokemonIds.orEmpty().sorted().joinToString(",") + "|" +
            localPayload.deletedShow6RosterKeys.orEmpty().sorted().joinToString(",")
        ).hashCode().toString()
    val prevTombstonesSig = prefs.getString(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_TOMBSTONES_SIG, "") ?: ""
    val tombstonesChanged = isInitialMigration || forceFullPush ||
        (
            tombstonesSig != prevTombstonesSig && (
                localPayload.deletedLogIds.isNotEmpty() ||
                    localPayload.deletedTeamIds.isNotEmpty() ||
                    !localPayload.deletedBuiltPokemonIds.isNullOrEmpty() ||
                    !localPayload.deletedShow6RosterKeys.isNullOrEmpty()
                )
            )

    val logsToPush = if (isInitialMigration || forceFullPush) {
        localPayload.battleLogs
    } else {
        localPayload.battleLogs.filter { max(it.updatedAt, it.timestampMs) > lastPushedMs }
    }
    val teamsToPush: List<SyncTeamPresetRecord> = when {
        hasExplicitResolution -> explicitResolvedTeams.orEmpty()
        !hasTeamBaseline -> emptyList() // Pull-before-push when upgrading / first baseline sync
        else -> localPayload.teamPresets.filter { t ->
            !TeamSyncReconciler.isUntouchedFactoryPreset(t) &&
                (TeamSyncReconciler.computeCanonicalTeamContentSig(t) != teamBaselines[t.id]?.sig || forceFullPush)
        }
    }
    val builtListLocal = localPayload.builtPokemon.orEmpty()
    val builtToPush = if (isInitialMigration || forceFullPush) {
        builtListLocal
    } else {
        builtListLocal.filter { it.updatedAt > lastPushedMs }
    }
    val show6RosterListLocal = localPayload.show6Rosters.orEmpty()
    val show6RostersToPush = if (isInitialMigration || forceFullPush) {
        show6RosterListLocal
    } else {
        show6RosterListLocal.filter { it.updatedAt > lastPushedMs }
    }
    val delLogsToPush = if (tombstonesChanged) localPayload.deletedLogIds else emptyList()
    val delTeamsToPush: List<String> = when {
        hasExplicitResolution -> explicitDeletedTeamIds.orEmpty()
        !hasTeamBaseline -> emptyList()
        else -> {
            val delCandidates = LinkedHashSet<String>()
            for ((tid, meta) in localDelMetaMap) {
                if (tid in localPayload.deletedTeamIds && (meta.updatedAt > lastPushedMs || tombstonesChanged || forceFullPush)) {
                    delCandidates.add(tid)
                }
            }
            if (forceFullPush && delCandidates.isEmpty()) {
                delCandidates.addAll(localPayload.deletedTeamIds)
            }
            delCandidates.toList()
        }
    }
    val delTeamTimestampsToPush: Map<String, Long> = when {
        hasExplicitResolution -> explicitDeletedTeamTimestamps.orEmpty()
        else -> delTeamsToPush.associateWith { tid -> localDelMetaMap[tid]?.updatedAt ?: System.currentTimeMillis() }
    }
    val mainTeamOrderToPush: TeamSyncReconciler.TeamOrderWirePayload? = when {
        explicitResolvedTeamOrder != null -> explicitResolvedTeamOrder
        !localOrderState.hasOrderBaseline -> null
        else -> {
            val gblOrderChanged = localGblIds != localOrderState.gblBaselineOrder && localOrderState.gblLocalUpdatedAt > 0L
            val s6OrderChanged = localShow6Ids != localOrderState.show6BaselineOrder && localOrderState.show6LocalUpdatedAt > 0L
            if (gblOrderChanged || s6OrderChanged || forceFullPush) {
                TeamSyncReconciler.TeamOrderWirePayload(
                    gbl = if (gblOrderChanged || forceFullPush) localGblIds else emptyList(),
                    gblUpdatedAt = if (gblOrderChanged || forceFullPush) max(localOrderState.gblLocalUpdatedAt, 1L) else 0L,
                    show6 = if (s6OrderChanged || forceFullPush) localShow6Ids else emptyList(),
                    show6UpdatedAt = if (s6OrderChanged || forceFullPush) max(localOrderState.show6LocalUpdatedAt, 1L) else 0L
                )
            } else null
        }
    }
    val delBuiltToPush = if (tombstonesChanged) localPayload.deletedBuiltPokemonIds.orEmpty() else emptyList()
    val delShow6RostersToPush = if (tombstonesChanged) localPayload.deletedShow6RosterKeys.orEmpty() else emptyList()
    val shouldPushSettings = isInitialMigration || forceFullPush ||
        (localPayload.settingsUpdatedAt > lastPushedSettingsMs && localPayload.userSettings.isNotEmpty())
    val lastPushedExtMetaMs = if (isInitialMigration || forceFullPush) 0L else prefs.getLong(OverlayService.PREFS_KEY_D1_LAST_PUSHED_EXT_META_MS, 0L)
    val shouldPushExtMeta = !localPayload.externalMetaSnapshots.isNullOrEmpty() &&
        (isInitialMigration || forceFullPush || localPayload.externalMetaUpdatedAt > lastPushedExtMetaMs)

    val pushStartedAtMs = System.currentTimeMillis()
    val hadLegacyGhCreds = !alreadyMigrated && (
        prefs.contains(PREFS_KEY_SYNC_GITHUB_TOKEN) ||
            prefs.contains(PREFS_KEY_SYNC_GIST_ID) ||
            prefs.contains(PREFS_KEY_SYNC_GITHUB_USERNAME)
        )
    val devHash = getDeviceTelemetryHashStatic(prefs)
    val unlockKey = getEffectiveReplayUnlockKey(prefs)
    val vaultSession = getVaultSessionTokenStatic(prefs)
    val httpClient = buildTelemetryHttpClientStatic(15L, 30L, 25L)

    return try {
        val reqMap = LinkedHashMap<String, Any?>()
        reqMap["screenName"] = safeUser
        reqMap["deviceHash"] = devHash
        if (unlockKey.isNotBlank()) reqMap["unlockKey"] = unlockKey
        if (vaultSession.isNotBlank()) reqMap["sessionToken"] = vaultSession
        reqMap["sinceServerMs"] = cursorMs
        reqMap["isInitialMigration"] = isInitialMigration
        reqMap["migratedFromGithub"] = hadLegacyGhCreds
        reqMap["teamsDigest"] = clientTeamsDigest
        reqMap["teamOrderDigest"] = clientTeamOrderDigest
        reqMap["requestFullTeamSnapshot"] = (!hasTeamBaseline || forceFullPull || hasExplicitResolution)
        reqMap["battleLogs"] = logsToPush
        reqMap["teamPresets"] = teamsToPush
        if (mainTeamOrderToPush != null) {
            reqMap["teamOrder"] = mainTeamOrderToPush
        }
        reqMap["builtPokemon"] = builtToPush
        if (show6RostersToPush.isNotEmpty()) {
            reqMap["show6Rosters"] = show6RostersToPush
        }
        reqMap["deletedLogIds"] = delLogsToPush
        reqMap["deletedTeamIds"] = delTeamsToPush
        if (delTeamTimestampsToPush.isNotEmpty()) {
            reqMap["deletedTeamTimestamps"] = delTeamTimestampsToPush
        }
        reqMap["deletedBuiltPokemonIds"] = delBuiltToPush
        if (delShow6RostersToPush.isNotEmpty()) {
            reqMap["deletedShow6RosterKeys"] = delShow6RostersToPush
        }
        if (shouldPushSettings) {
            reqMap["userSettings"] = localPayload.userSettings
            reqMap["settingsUpdatedAt"] = max(localPayload.settingsUpdatedAt, 1L)
        }
        if (shouldPushExtMeta) {
            reqMap["externalMetaSnapshots"] = localPayload.externalMetaSnapshots
            reqMap["externalMetaUpdatedAt"] = max(localPayload.externalMetaUpdatedAt, 1L)
        }

        val reqBody = gson.toJson(reqMap)
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val reqBuilder = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/sync/vault")
                .post(reqBody),
            prefs,
            safeUser,
            devHash
        )
        if (unlockKey.isNotBlank()) {
            reqBuilder.header("X-SilphScope-Unlock-Key", unlockKey)
        }
        val req = reqBuilder.build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val root = try { JsonParser.parseString(bodyStr).asJsonObject } catch (_: Exception) { null }
            val ok = resp.isSuccessful && (root?.get("ok")?.asBoolean == true)
            if (!ok) {
                val hasPw = root?.get("hasPassword")?.takeIf { !it.isJsonNull }?.asBoolean ?: false
                val reqPw = root?.get("requiresPassword")?.takeIf { !it.isJsonNull }?.asBoolean ?: false
                if (reqPw || hasPw) {
                    prefs.edit()
                        .putBoolean(OverlayService.PREFS_KEY_VAULT_HAS_PASSWORD, hasPw || reqPw)
                        .putBoolean(OverlayService.PREFS_KEY_VAULT_REQUIRES_PASSWORD, reqPw)
                        .apply()
                }
                val err = root?.get("error")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
                if (reqPw) {
                    return false to "🔑 Vault @$safeUser is password-protected. Tap '🔑 Sign In with Vault Password' in Settings to sync."
                }
                return false to (err.ifBlank { "Cloud sync error (HTTP ${resp.code})" })
            }

            val rObj = root!!
            val devToken = rObj.get("deviceIngestToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (devToken.isNotBlank()) {
                setDeviceIngestTokenStatic(prefs, devToken)
            }
            val retSession = rObj.get("sessionToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (retSession.isNotBlank()) {
                setVaultSessionTokenStatic(prefs, retSession)
            }
            val hasPassword = rObj.get("hasPassword")?.takeIf { !it.isJsonNull }?.asBoolean ?: false
            val serverSyncMs = rObj.get("serverSyncMs")?.takeIf { !it.isJsonNull }?.asLong ?: 0L

            // Sync down verified membership tier & Unlock Key if active/everPaid on server
            val rawTier = rObj.get("tier")?.takeIf { !it.isJsonNull }?.asString?.lowercase() ?: "free"
            val normTier = if (rawTier == "base") "supporter" else rawTier
            val active = rObj.get("active")?.takeIf { !it.isJsonNull }?.asBoolean ?: false
            val everPaid = rObj.get("everPaid")?.takeIf { !it.isJsonNull }?.asBoolean ?: (active && isPaidOrAlumniTierStatic(normTier))
            val cachedTierNow = (prefs.getString(OverlayService.PREFS_KEY_REPLAY_LICENSE_TIER, "free") ?: "free").lowercase()
            if (active || everPaid || cachedTierNow == "comp") {
                val licEditor = prefs.edit()
                applyServerLicenseMetadataToEditorStatic(licEditor, rObj, active, normTier, everPaid)
                licEditor.apply()
            }

            val logsType = object : TypeToken<List<SyncBattleLogRecord>>() {}.type
            val teamsType = object : TypeToken<List<SyncTeamPresetRecord>>() {}.type
            val builtType = object : TypeToken<List<BuiltPokemonEntry>>() {}.type
            val show6RosterType = object : TypeToken<List<SyncShow6RosterRecord>>() {}.type
            val strListType = object : TypeToken<List<String>>() {}.type
            val mapType = object : TypeToken<Map<String, String>>() {}.type

            val upsertedLogs: List<SyncBattleLogRecord> = try {
                rObj.get("battleLogs")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, logsType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val deletedLogs: List<String> = try {
                rObj.get("deletedLogIds")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, strListType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val upsertedTeams: List<SyncTeamPresetRecord> = try {
                rObj.get("teamPresets")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, teamsType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val deletedTeams: List<String> = try {
                rObj.get("deletedTeamIds")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, strListType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val delMetaListType = object : TypeToken<List<TeamSyncReconciler.DeletedTeamMetaRecord>>() {}.type
            val deletedTeamMetaList: List<TeamSyncReconciler.DeletedTeamMetaRecord> = try {
                rObj.get("deletedTeamMeta")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, delMetaListType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val teamsSnapshotFull = rObj.get("teamsSnapshotFull")?.takeIf { !it.isJsonNull }?.asBoolean ?: false
            val remoteTeamOrder: TeamSyncReconciler.TeamOrderWirePayload? = try {
                rObj.get("teamOrder")?.takeIf { it.isJsonObject }?.let { gson.fromJson(it, TeamSyncReconciler.TeamOrderWirePayload::class.java) }
            } catch (_: Exception) { null }
            val serverTeamOrderDigest = rObj.get("serverTeamOrderDigest")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            val teamOrderMismatch = (serverTeamOrderDigest.isNotBlank() && serverTeamOrderDigest != clientTeamOrderDigest) || !localOrderState.hasOrderBaseline
            val upsertedBuilt: List<BuiltPokemonEntry> = try {
                rObj.get("builtPokemon")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, builtType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val deletedBuilt: List<String> = try {
                rObj.get("deletedBuiltPokemonIds")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, strListType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val upsertedShow6Rosters: List<SyncShow6RosterRecord> = try {
                rObj.get("show6Rosters")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, show6RosterType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val deletedShow6Rosters: List<String> = try {
                rObj.get("deletedShow6RosterKeys")?.takeIf { it.isJsonArray }?.let { gson.fromJson(it, strListType) } ?: emptyList()
            } catch (_: Exception) { emptyList() }
            val pulledSettings: Map<String, String>? = try {
                rObj.get("userSettings")?.takeIf { it.isJsonObject }?.let { gson.fromJson(it, mapType) }
            } catch (_: Exception) { null }
            val pulledSettingsUpdAt = rObj.get("settingsUpdatedAt")?.takeIf { !it.isJsonNull }?.asLong ?: 0L
            val extMetaType = object : TypeToken<Map<String, GoBattleLogMetaSnapshot>>() {}.type
            val pulledExtMeta: Map<String, GoBattleLogMetaSnapshot>? = try {
                rObj.get("externalMetaSnapshots")?.takeIf { it.isJsonObject }?.let { gson.fromJson(it, extMetaType) }
            } catch (_: Exception) { null }
            val pulledExtMetaUpdAt = rObj.get("externalMetaUpdatedAt")?.takeIf { !it.isJsonNull }?.asLong ?: 0L
            var extMetaMutatedLocally = false
            if (!pulledExtMeta.isNullOrEmpty()) {
                val filesDir = OverlayService.appContext?.filesDir
                if (filesDir != null) {
                    extMetaMutatedLocally = GoBattleLogImporter.mergeExternalMetaSnapshots(
                        filesDir = filesDir,
                        prefs = prefs,
                        incoming = pulledExtMeta,
                        explicitUpdatedAtMs = pulledExtMetaUpdAt.takeIf { it > 0L }
                    )
                }
            }

            val applied = applyCloudflareVaultDeltasLocally(
                prefs = prefs,
                gson = gson,
                localPayload = localPayload,
                remoteUpsertedLogs = upsertedLogs,
                remoteDeletedLogIds = deletedLogs,
                remoteUpsertedTeams = upsertedTeams,
                remoteDeletedTeamIds = deletedTeams,
                remoteDeletedTeamMeta = deletedTeamMetaList,
                teamsSnapshotFull = teamsSnapshotFull,
                hasTeamBaseline = hasTeamBaseline,
                localOrderState = localOrderState,
                remoteTeamOrder = remoteTeamOrder,
                teamOrderMismatch = teamOrderMismatch,
                remoteUpsertedBuiltPokemon = upsertedBuilt,
                remoteDeletedBuiltPokemonIds = deletedBuilt,
                remoteUpsertedShow6Rosters = upsertedShow6Rosters,
                remoteDeletedShow6RosterKeys = deletedShow6Rosters,
                remoteSettings = pulledSettings,
                remoteSettingsUpdatedAt = pulledSettingsUpdAt
            )
            lastCloudVaultSyncMutatedLocally = applied.mutatedLocally || extMetaMutatedLocally

            // Record baselines for teams & team order we just explicitly pushed
            if (teamsToPush.isNotEmpty() || delTeamsToPush.isNotEmpty() || mainTeamOrderToPush != null) {
                val baseAfterPush = TeamSyncReconciler.loadTeamBaselines(prefs, gson)
                val delMetaAfterPush = TeamSyncReconciler.loadDeletedTeamMeta(prefs, gson)
                for (pt in teamsToPush) {
                    val normPt = TeamSyncReconciler.normalizeRecordMode(pt)
                    baseAfterPush[normPt.id] = TeamSyncReconciler.TeamSyncBaselineRecord(
                        id = normPt.id,
                        sig = TeamSyncReconciler.computeCanonicalTeamContentSig(normPt),
                        name = TeamSyncReconciler.safeStr(normPt.name),
                        combatMode = normPt.combatMode,
                        updatedAt = normPt.updatedAt
                    )
                    delMetaAfterPush.remove(normPt.id)
                }
                for (dtId in delTeamsToPush) {
                    baseAfterPush.remove(dtId)
                }
                val bEd = prefs.edit()
                TeamSyncReconciler.saveTeamBaselines(bEd, gson, baseAfterPush)
                TeamSyncReconciler.saveDeletedTeamMeta(bEd, gson, delMetaAfterPush)
                if (mainTeamOrderToPush != null && (serverTeamOrderDigest.isEmpty() || serverTeamOrderDigest == clientTeamOrderDigest)) {
                    val ordAfterPush = TeamSyncReconciler.loadTeamOrderState(prefs, gson).copy(
                        hasOrderBaseline = true,
                        gblBaselineOrder = if (mainTeamOrderToPush.gbl.isNotEmpty()) localGblIds else localOrderState.gblBaselineOrder,
                        show6BaselineOrder = if (mainTeamOrderToPush.show6.isNotEmpty()) localShow6Ids else localOrderState.show6BaselineOrder
                    )
                    TeamSyncReconciler.saveTeamOrderState(bEd, gson, ordAfterPush)
                }
                bEd.apply()
            }

            var finalCursorMs = serverSyncMs
            val needsFollowUpOrder = (applied.shouldPushTeamOrderGbl || applied.shouldPushTeamOrderShow6) && !hasExplicitResolution
            if ((applied.autoPushLocalTeams.isNotEmpty() || needsFollowUpOrder) && !hasExplicitResolution) {
                try {
                    val refreshedPayload = buildLocalSyncVaultPayload(prefs, gson)
                    val refreshedGblIds = refreshedPayload.teamPresets
                        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) != "show6" }
                        .map { it.id }
                    val refreshedShow6Ids = refreshedPayload.teamPresets
                        .filter { TeamSyncReconciler.normTeamCombatMode(it.combatMode, it.id, it.league) == "show6" }
                        .map { it.id }
                    val followMap = LinkedHashMap<String, Any?>()
                    followMap["screenName"] = safeUser
                    followMap["deviceHash"] = devHash
                    if (unlockKey.isNotBlank()) followMap["unlockKey"] = unlockKey
                    if (vaultSession.isNotBlank()) followMap["sessionToken"] = vaultSession
                    followMap["sinceServerMs"] = serverSyncMs
                    followMap["teamsDigest"] = TeamSyncReconciler.computeVaultTeamsDigest(refreshedPayload.teamPresets)
                    followMap["teamOrderDigest"] = TeamSyncReconciler.computeTeamOrderDigest(refreshedGblIds, refreshedShow6Ids)
                    if (applied.autoPushLocalTeams.isNotEmpty()) {
                        followMap["teamPresets"] = applied.autoPushLocalTeams
                    }
                    if (needsFollowUpOrder) {
                        val nowFollowMs = System.currentTimeMillis()
                        followMap["teamOrder"] = TeamSyncReconciler.TeamOrderWirePayload(
                            gbl = if (applied.shouldPushTeamOrderGbl) refreshedGblIds else emptyList(),
                            gblUpdatedAt = if (applied.shouldPushTeamOrderGbl) max(applied.updatedOrderState.gblLocalUpdatedAt, nowFollowMs) else 0L,
                            show6 = if (applied.shouldPushTeamOrderShow6) refreshedShow6Ids else emptyList(),
                            show6UpdatedAt = if (applied.shouldPushTeamOrderShow6) max(applied.updatedOrderState.show6LocalUpdatedAt, nowFollowMs) else 0L
                        )
                    }
                    val followReq = applyWorkerClientAuthHeaders(
                        Request.Builder()
                            .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/sync/vault")
                            .post(gson.toJson(followMap).toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())),
                        prefs,
                        safeUser,
                        devHash
                    )
                    if (unlockKey.isNotBlank()) followReq.header("X-SilphScope-Unlock-Key", unlockKey)
                    httpClient.newCall(followReq.build()).execute().use { fResp ->
                        val fBody = fResp.body?.string().orEmpty()
                        val fObj = try { JsonParser.parseString(fBody).asJsonObject } catch (_: Exception) { null }
                        if (fResp.isSuccessful && fObj?.get("ok")?.asBoolean == true) {
                            val fSyncMs = fObj.get("serverSyncMs")?.takeIf { !it.isJsonNull }?.asLong ?: 0L
                            if (fSyncMs > finalCursorMs) finalCursorMs = fSyncMs
                            val fBase = TeamSyncReconciler.loadTeamBaselines(prefs, gson)
                            for (pt in applied.autoPushLocalTeams) {
                                val normPt = TeamSyncReconciler.normalizeRecordMode(pt)
                                fBase[normPt.id] = TeamSyncReconciler.TeamSyncBaselineRecord(
                                    id = normPt.id,
                                    sig = TeamSyncReconciler.computeCanonicalTeamContentSig(normPt),
                                    name = TeamSyncReconciler.safeStr(normPt.name),
                                    combatMode = normPt.combatMode,
                                    updatedAt = normPt.updatedAt
                                )
                            }
                            val fEd = prefs.edit()
                            TeamSyncReconciler.saveTeamBaselines(fEd, gson, fBase)
                            if (needsFollowUpOrder) {
                                val fOrderState = TeamSyncReconciler.loadTeamOrderState(prefs, gson).copy(
                                    hasOrderBaseline = true,
                                    gblBaselineOrder = if (applied.shouldPushTeamOrderGbl) refreshedGblIds else applied.updatedOrderState.gblBaselineOrder,
                                    show6BaselineOrder = if (applied.shouldPushTeamOrderShow6) refreshedShow6Ids else applied.updatedOrderState.show6BaselineOrder
                                )
                                TeamSyncReconciler.saveTeamOrderState(fEd, gson, fOrderState)
                            }
                            fEd.apply()
                        }
                    }
                } catch (_: Exception) {}
            }

            if (applied.conflicts.isEmpty()) {
                val postV761 = runV761MultiMetaTeamMergeMigrationStatic(prefs, gson)
                val postV773 = runV773MegaStandardTeamMergeMigrationStatic(prefs, gson)
                if (postV761 || postV773) {
                    lastCloudVaultSyncMutatedLocally = true
                }
            }

            val updatedTombstonesSig = (
                applied.deletedLogIdsList.sorted().joinToString(",") + "|" +
                    applied.deletedTeamIdsList.sorted().joinToString(",") + "|" +
                    applied.deletedBuiltPokemonIdsList.sorted().joinToString(",") + "|" +
                    applied.deletedShow6RosterKeysList.sorted().joinToString(",")
                ).hashCode().toString()

            val stateEditor = prefs.edit()
                .putBoolean(OverlayService.PREFS_KEY_D1_VAULT_MIGRATED_V731, true)
                .putBoolean(OverlayService.PREFS_KEY_VAULT_HAS_PASSWORD, hasPassword)
                .putBoolean(OverlayService.PREFS_KEY_VAULT_REQUIRES_PASSWORD, false)
                .putLong(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_MS, pushStartedAtMs)
                .putString(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_TOMBSTONES_SIG, updatedTombstonesSig)
                .putLong(PREFS_KEY_SYNC_LAST_AT, System.currentTimeMillis())

            if (finalCursorMs > 0L) {
                stateEditor.putLong(OverlayService.PREFS_KEY_CLOUD_SYNC_CURSOR_MS, finalCursorMs)
            }
            if (shouldPushSettings) {
                stateEditor.putLong(
                    OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_SETTINGS_MS,
                    max(localPayload.settingsUpdatedAt, pushStartedAtMs)
                )
            }
            if (shouldPushExtMeta) {
                stateEditor.putLong(
                    OverlayService.PREFS_KEY_D1_LAST_PUSHED_EXT_META_MS,
                    max(localPayload.externalMetaUpdatedAt, pushStartedAtMs)
                )
            }
            // Permanently retire & purge legacy GitHub sync credentials once migrated to Cloudflare D1
            if (hadLegacyGhCreds || !alreadyMigrated) {
                stateEditor
                    .remove(PREFS_KEY_SYNC_GITHUB_TOKEN)
                    .remove(PREFS_KEY_SYNC_GIST_ID)
                    .remove(PREFS_KEY_SYNC_GITHUB_USERNAME)
                    .remove(OverlayService.PREFS_KEY_SYNC_GITHUB_USER_ID)
                    .remove("pending_github_device_code")
                    .remove("pending_github_device_expires_at")
            }
            stateEditor.apply()

            val pwBadge = if (hasPassword) "🔒 Password-Secured" else "⚠️ Set Vault Password in Settings"
            val conflictNote = if (applied.conflicts.isNotEmpty()) " · ⚠️ ${applied.conflicts.size} team delta(s) need review" else ""
            true to "Delta Synced (@$safeUser)! (${applied.totalLogs} battles, +${applied.newOrUpdatedLogs} from other devices, ${logsToPush.size} pushed · ${applied.totalTeams} teams, +${applied.newOrUpdatedTeams} updated · ${applied.totalBuiltPokemon} built, +${applied.newOrUpdatedBuiltPokemon} updated · ${applied.totalShow6Rosters} Show-6 rosters, +${applied.newOrUpdatedShow6Rosters} updated · $pwBadge$conflictNote)"
        }
    } catch (e: Exception) {
        false to "Cloud sync failed: ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.getDeviceTelemetryHashStatic(prefs: SharedPreferences): String {
    val existing = prefs.getString(PREFS_KEY_DEVICE_TELEMETRY_HASH, null)?.trim().orEmpty()
    if (existing.length >= 8) return existing
    val randomBytes = ByteArray(16)
    java.security.SecureRandom().nextBytes(randomBytes)
    val hash = randomBytes.joinToString("") { "%02x".format(it) }
    prefs.edit().putString(PREFS_KEY_DEVICE_TELEMETRY_HASH, hash).apply()
    return hash
}

/**
 * v5.13 / v6.02: Builds a comprehensive snapshot of all user-configurable debounce filters, tolerances,
 * proactive lead windows, swap-and-throw rollback window, alt fast move strictness, shield chip tolerance,
 * and active post-cutscene / KO settling delay constants.
 */
internal fun OverlayService.Companion.buildDebounceAndSettlingSettingsMapStatic(
    prefs: SharedPreferences,
    scanHzMode: String = "10HZ_HP",
    scanTurnOffsetMs: Long = 0L
): Map<String, Any> {
    runV602ScannerDefaultsMigrationStatic(prefs)
    val hpSamples = prefs.getInt(PREFS_KEY_HP_DEBOUNCE_SAMPLES, DEFAULT_HP_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val energySamples = prefs.getInt(PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES, DEFAULT_ENERGY_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val tolPct = prefs.getInt(PREFS_KEY_DEBOUNCE_TOLERANCE_PCT, DEFAULT_DEBOUNCE_TOLERANCE_PCT).coerceIn(0, 3)
    val leadMs = prefs.getInt(PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS, DEFAULT_PROACTIVE_ENERGY_LEAD_MS).coerceIn(0, 450)
    val guiHapticLeadMs = prefs.getInt(PREFS_KEY_PREDICTIVE_GUI_HAPTIC_LEAD_MS, DEFAULT_PREDICTIVE_GUI_HAPTIC_LEAD_MS).coerceIn(100, 500)
    val circlePriority = prefs.getString("charge_circle_priority_mode", "smart_hybrid") ?: "smart_hybrid"
    val altFastDetect = prefs.getBoolean("enable_alt_fast_move_detect", true)
    val autoShadowDetect = prefs.getBoolean(PREFS_KEY_ENABLE_AUTO_SHADOW_DETECT, DEFAULT_ENABLE_AUTO_SHADOW_DETECT)
    val fastTurnOffset = prefs.getInt("fast_detect_turn_offset", DEFAULT_FAST_DETECT_TURN_OFFSET).coerceIn(0, 3)
    val hpTracking = prefs.getBoolean("enable_hp_tracking", DEFAULT_ENABLE_HP_TRACKING)
    val energyTracking = prefs.getBoolean("enable_energy_tracking", DEFAULT_ENABLE_ENERGY_TRACKING)
    val swapRollbackMs = prefs.getInt(PREFS_KEY_SWAP_THROW_ROLLBACK_WINDOW_MS, DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS).let {
        if (it in listOf(0, 3000, 4000, 5000)) it else DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS
    }
    val altFastStrictness = (prefs.getString(PREFS_KEY_ALT_FAST_DETECT_STRICTNESS, DEFAULT_ALT_FAST_DETECT_STRICTNESS) ?: DEFAULT_ALT_FAST_DETECT_STRICTNESS)
        .lowercase().let { if (it in listOf("strict", "balanced", "aggressive")) it else DEFAULT_ALT_FAST_DETECT_STRICTNESS }
    val shieldChipTolPct = prefs.getInt(PREFS_KEY_SHIELD_CHIP_TOLERANCE_PCT, DEFAULT_SHIELD_CHIP_TOLERANCE_PCT).let {
        if (it in listOf(6, 10, 14)) it else DEFAULT_SHIELD_CHIP_TOLERANCE_PCT
    }
    return mapOf(
        "appVersion" to APP_VERSION,
        "versionCode" to APP_VERSION_CODE,
        "scanHzMode" to scanHzMode,
        "turnOffsetMs" to scanTurnOffsetMs,
        "hpTrackingEnabled" to hpTracking,
        "energyTrackingEnabled" to energyTracking,
        "hpDebounceSamples" to hpSamples,
        "hpDebounceWindowMs" to (hpSamples * 100),
        "energyDebounceSamples" to energySamples,
        "energyDebounceWindowMs" to (energySamples * 100),
        "debounceTolerancePct" to tolPct,
        "proactiveEnergyLeadMs" to leadMs,
        "predictiveGuiHapticLeadMs" to guiHapticLeadMs,
        "chargeCirclePriorityMode" to circlePriority,
        "altFastMoveDetectEnabled" to altFastDetect,
        "autoShadowDetectEnabled" to autoShadowDetect,
        "fastDetectTurnOffset" to fastTurnOffset,
        "swapThrowRollbackWindowMs" to swapRollbackMs,
        "altFastDetectStrictness" to altFastStrictness,
        "shieldChipTolerancePct" to shieldChipTolPct,
        "postChargeReturnSettleMinMs" to 1800,
        "postCutsceneHpSettleWindowMs" to 4500,
        "koConfirmFrames" to 6,
        "koConfirmSettlingDelayMs" to 600,
        "topCountdownConfirmFrames" to 2,
        "topCountdownClearFrames" to 3,
        "faintSyncWindowSec" to 25.0
    )
}

internal fun OverlayService.Companion.computeDebounceSettingsProfileSignatureStatic(prefs: SharedPreferences): String {
    runV602ScannerDefaultsMigrationStatic(prefs)
    val hpSamples = prefs.getInt(PREFS_KEY_HP_DEBOUNCE_SAMPLES, DEFAULT_HP_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val energySamples = prefs.getInt(PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES, DEFAULT_ENERGY_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val tolPct = prefs.getInt(PREFS_KEY_DEBOUNCE_TOLERANCE_PCT, DEFAULT_DEBOUNCE_TOLERANCE_PCT).coerceIn(0, 3)
    val leadMs = prefs.getInt(PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS, DEFAULT_PROACTIVE_ENERGY_LEAD_MS).let {
        if (it in listOf(0, 200, 300, 400)) it else DEFAULT_PROACTIVE_ENERGY_LEAD_MS
    }
    val circlePriority = (prefs.getString("charge_circle_priority_mode", "smart_hybrid") ?: "smart_hybrid").uppercase()
    val altFastDetect = if (prefs.getBoolean("enable_alt_fast_move_detect", true)) 1 else 0
    val autoShadowDetect = if (prefs.getBoolean(PREFS_KEY_ENABLE_AUTO_SHADOW_DETECT, DEFAULT_ENABLE_AUTO_SHADOW_DETECT)) 1 else 0
    val fastTurnOffset = prefs.getInt("fast_detect_turn_offset", DEFAULT_FAST_DETECT_TURN_OFFSET).coerceIn(0, 3)
    val swapRollbackMs = prefs.getInt(PREFS_KEY_SWAP_THROW_ROLLBACK_WINDOW_MS, DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS)
    val altFastStrictness = (prefs.getString(PREFS_KEY_ALT_FAST_DETECT_STRICTNESS, DEFAULT_ALT_FAST_DETECT_STRICTNESS) ?: DEFAULT_ALT_FAST_DETECT_STRICTNESS).uppercase()
    val shieldChipTolPct = prefs.getInt(PREFS_KEY_SHIELD_CHIP_TOLERANCE_PCT, DEFAULT_SHIELD_CHIP_TOLERANCE_PCT)
    return "HP${hpSamples}_E${energySamples}_TOL${tolPct}_LEAD${leadMs}_${circlePriority}_ALT${altFastDetect}_SHAD${autoShadowDetect}_${altFastStrictness}_OFF${fastTurnOffset}_SWAP${swapRollbackMs}_CHIP${shieldChipTolPct}_FAINT25"
}

internal fun OverlayService.Companion.loadPendingSettingsChangesStatic(prefs: SharedPreferences, gson: Gson): List<AiTelemetrySettingsChangeEvent> {
    val raw = prefs.getString(PREFS_KEY_PENDING_SETTINGS_CHANGES_V513, null) ?: return emptyList()
    return try {
        val type = object : TypeToken<List<AiTelemetrySettingsChangeEvent>>() {}.type
        val parsed: List<AiTelemetrySettingsChangeEvent> = gson.fromJson(raw, type) ?: emptyList()
        parsed.distinctBy { it.id }.sortedBy { it.timestampMs }
    } catch (_: Exception) {
        emptyList()
    }
}

internal fun OverlayService.Companion.loadSettingsChangeHistoryStatic(prefs: SharedPreferences, gson: Gson): List<AiTelemetrySettingsChangeEvent> {
    val raw = prefs.getString(PREFS_KEY_SETTINGS_CHANGE_HISTORY_V513, null) ?: return emptyList()
    return try {
        val type = object : TypeToken<List<AiTelemetrySettingsChangeEvent>>() {}.type
        val parsed: List<AiTelemetrySettingsChangeEvent> = gson.fromJson(raw, type) ?: emptyList()
        parsed.distinctBy { it.id }.sortedBy { it.timestampMs }
    } catch (_: Exception) {
        emptyList()
    }
}

/**
 * v5.13: Detects any change to user settings that pertain to debounce filters, error tolerances,
 * proactive energy lead windows, circle priority mode, or fast-move turn offset, records a timestamped
 * `AiTelemetrySettingsChangeEvent`, queues it for inclusion with the next battle log & telemetry batch,
 * and optionally uploads `users/<safeUser>/settings_changes.jsonl` immediately in the background.
 */
internal fun OverlayService.Companion.recordDebounceSettingsChangeIfNeededStatic(
    prefs: SharedPreferences,
    gson: Gson,
    triggerSource: String = "settings_ui",
    triggerImmediateUpload: Boolean = false
): AiTelemetrySettingsChangeEvent? {
    return try {
        val currentFullMap = buildDebounceAndSettlingSettingsMapStatic(prefs)
        val trackedKeys = listOf(
            "hpTrackingEnabled",
            "energyTrackingEnabled",
            "hpDebounceSamples",
            "hpDebounceWindowMs",
            "energyDebounceSamples",
            "energyDebounceWindowMs",
            "debounceTolerancePct",
            "proactiveEnergyLeadMs",
            "chargeCirclePriorityMode",
            "altFastMoveDetectEnabled",
            "fastDetectTurnOffset",
            "swapThrowRollbackWindowMs",
            "altFastDetectStrictness",
            "shieldChipTolerancePct",
            "postChargeReturnSettleMinMs",
            "postCutsceneHpSettleWindowMs",
            "koConfirmFrames",
            "koConfirmSettlingDelayMs",
            "topCountdownConfirmFrames",
            "topCountdownClearFrames",
            "faintSyncWindowSec"
        )
        val currentTracked = trackedKeys.associateWith { k -> currentFullMap[k] ?: "" }
        val prevRaw = prefs.getString(PREFS_KEY_LAST_DEBOUNCE_SETTINGS_SNAPSHOT_V513, null)
        if (prevRaw.isNullOrBlank()) {
            prefs.edit().putString(PREFS_KEY_LAST_DEBOUNCE_SETTINGS_SNAPSHOT_V513, gson.toJson(currentTracked)).apply()
            return null
        }
        val mapType = object : TypeToken<Map<String, Any>>() {}.type
        val prevMap: Map<String, Any> = try {
            gson.fromJson(prevRaw, mapType) ?: emptyMap()
        } catch (_: Exception) {
            emptyMap()
        }
        val changedKeys = mutableListOf<String>()
        val prevDiff = mutableMapOf<String, Any>()
        val newDiff = mutableMapOf<String, Any>()
        for (k in trackedKeys) {
            val oldVal = prevMap[k]?.toString()?.removeSuffix(".0") ?: ""
            val newVal = currentTracked[k]?.toString()?.removeSuffix(".0") ?: ""
            if (oldVal != newVal) {
                changedKeys.add(k)
                prevDiff[k] = prevMap[k] ?: oldVal
                newDiff[k] = currentTracked[k] ?: newVal
            }
        }
        if (changedKeys.isEmpty()) return null

        val nowMs = System.currentTimeMillis()
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val screenName = getRequiredScreenNameStatic(prefs).ifEmpty { "trainer_$devHash" }
        val sig = computeDebounceSettingsProfileSignatureStatic(prefs)
        val event = AiTelemetrySettingsChangeEvent(
            id = "cfg_${nowMs}_${(100..999).random()}",
            timestampMs = nowMs,
            appVersion = APP_VERSION,
            uploaderHandle = screenName,
            deviceHash = devHash,
            triggerSource = triggerSource,
            changedKeys = changedKeys,
            previousSettings = prevDiff,
            newSettings = newDiff,
            settingsProfileSignature = sig,
            activeDebouncesAndDelays = currentTracked
        )
        val pendingList = (loadPendingSettingsChangesStatic(prefs, gson) + event).distinctBy { it.id }.takeLast(100)
        val historyList = (loadSettingsChangeHistoryStatic(prefs, gson) + event).distinctBy { it.id }.takeLast(200)
        prefs.edit()
            .putString(PREFS_KEY_LAST_DEBOUNCE_SETTINGS_SNAPSHOT_V513, gson.toJson(currentTracked))
            .putString(PREFS_KEY_PENDING_SETTINGS_CHANGES_V513, gson.toJson(pendingList))
            .putString(PREFS_KEY_SETTINGS_CHANGE_HISTORY_V513, gson.toJson(historyList))
            .putLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, nowMs)
            .apply()

        if (triggerImmediateUpload && prefs.getBoolean(PREFS_KEY_AUTO_UPLOAD_AI_LOGS, DEFAULT_AUTO_UPLOAD_AI_LOGS)) {
            kotlinx.coroutines.CoroutineScope(Dispatchers.IO + kotlinx.coroutines.SupervisorJob()).launch {
                try {
                    uploadSettingsChangeHistoryBlocking(prefs, gson)
                } catch (_: Exception) {}
            }
        }
        event
    } catch (_: Exception) {
        null
    }
}

internal fun OverlayService.Companion.uploadSettingsChangeHistoryBlocking(prefs: SharedPreferences, gson: Gson): Boolean {
    val pendingChanges = loadPendingSettingsChangesStatic(prefs, gson)
    if (pendingChanges.isEmpty()) return true
    val historyChanges = loadSettingsChangeHistoryStatic(prefs, gson).ifEmpty { pendingChanges }
    val devHash = getDeviceTelemetryHashStatic(prefs)
    val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
    val jsonlContent = historyChanges.joinToString("\n") { ev ->
        val savedVer = ev.appVersion.takeIf { it.isNotBlank() && it != "5.13" && it != "6.02" } ?: APP_VERSION
        val enriched = if (ev.uploaderHandle.isBlank() || ev.uploaderHandle == "anonymous" || ev.uploaderHandle.startsWith("trainer_")) {
            ev.copy(uploaderHandle = safeUser, deviceHash = devHash, appVersion = savedVer)
        } else {
            ev.copy(appVersion = savedVer)
        }
        gson.toJson(enriched)
    } + "\n"

    val httpClient = buildTelemetryHttpClientStatic(20L, 45L, 30L)
    val payloadJson = gson.toJson(
        mapOf(
            "appVersion" to APP_VERSION,
            "versionCode" to APP_VERSION_CODE,
            "deviceId" to devHash,
            "jsonl" to jsonlContent
        )
    )
    val req = applyWorkerClientAuthHeaders(
        Request.Builder()
            .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/settings-changes")
            .post(payloadJson.toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())),
        prefs,
        safeUser,
        devHash
    ).build()

    val ok = try {
        httpClient.newCall(req).execute().use { resp -> resp.isSuccessful }
    } catch (_: Exception) {
        false
    }
    if (ok) {
        val uploadedIds = pendingChanges.map { it.id }.toSet()
        val remaining = loadPendingSettingsChangesStatic(prefs, gson).filter { it.id !in uploadedIds }
        prefs.edit().putString(PREFS_KEY_PENDING_SETTINGS_CHANGES_V513, gson.toJson(remaining)).apply()
    }
    return ok
}

/**
 * v5.10 / v6.27 One-Time Migration: Wipes legacy pre-5.10 AI training logs (`gbl_ai_training_logs_v1`)
 * and enables Always-On Cloudflare Telemetry (`PREFS_KEY_AUTO_UPLOAD_AI_LOGS = true`) by default.
 */
internal fun OverlayService.Companion.runV510AiTelemetryMigrationAndWipeStatic(prefs: SharedPreferences) {
    val v627Migrated = prefs.getBoolean("gbl_cloudflare_telemetry_v627_migrated", false)
    if (prefs.getBoolean(PREFS_KEY_AI_TELEMETRY_V510_MIGRATED, false) && v627Migrated) return
    val editor = prefs.edit()
        .remove(PREFS_KEY_AI_TRAINING_LOGS)
        .putBoolean(PREFS_KEY_AI_TELEMETRY_V510_MIGRATED, true)
        .putBoolean("gbl_cloudflare_telemetry_v627_migrated", true)
        .putBoolean(PREFS_KEY_AUTO_UPLOAD_AI_LOGS, true)
    // Auto-seed Screen Name from existing GitHub username if valid and not yet set
    if (prefs.getString(PREFS_KEY_USER_SCREEN_NAME, "").isNullOrBlank()) {
        val ghUser = OverlayService.sanitizeScreenNameStatic(prefs.getString(PREFS_KEY_SYNC_GITHUB_USERNAME, null))
        if (ghUser.isNotEmpty()) {
            editor.putString(PREFS_KEY_USER_SCREEN_NAME, ghUser)
        }
    }
    editor.apply()
}

@Volatile
private var cachedPendingAiRawRef: String? = null
@Volatile
private var cachedPendingAiBattlesCount: Int = 0
@Volatile
private var cachedPendingAiAnomaliesCount: Int = 0

internal fun OverlayService.Companion.getPendingAiTelemetryCountsFastStatic(
    prefs: SharedPreferences,
    gson: Gson
): Pair<Int, Int> {
    val raw = prefs.getString(PREFS_KEY_PENDING_AI_TELEMETRY_V510, null)
    if (raw.isNullOrBlank() || raw == "[]") {
        cachedPendingAiRawRef = raw
        cachedPendingAiBattlesCount = 0
        cachedPendingAiAnomaliesCount = 0
        return 0 to 0
    }
    if (raw === cachedPendingAiRawRef) {
        return cachedPendingAiBattlesCount to cachedPendingAiAnomaliesCount
    }
    val parsed = loadPendingAiTelemetryLogsStatic(prefs, gson)
    val bCount = parsed.size
    val aCount = parsed.sumOf { it.anomalies.size }
    cachedPendingAiRawRef = raw
    cachedPendingAiBattlesCount = bCount
    cachedPendingAiAnomaliesCount = aCount
    return bCount to aCount
}

internal fun OverlayService.Companion.loadPendingAiTelemetryLogsStatic(prefs: SharedPreferences, gson: Gson): List<AiTelemetryBattleRecordV510> {
    val raw = prefs.getString(PREFS_KEY_PENDING_AI_TELEMETRY_V510, null) ?: return emptyList()
    return try {
        val cleanRaw = if (raw.contains("\"hudThumbnailWebpBase64\"")) {
            OverlayService.stripHudThumbnailsFromRawJsonStatic(raw)
        } else {
            raw
        }
        val type = object : TypeToken<List<AiTelemetryBattleRecordV510>>() {}.type
        val parsed: List<AiTelemetryBattleRecordV510> = gson.fromJson(cleanRaw, type) ?: emptyList()
        val deduped = parsed.distinctBy { it.battleId }.sortedBy { it.timestampMs }
        cachedPendingAiRawRef = raw
        cachedPendingAiBattlesCount = deduped.size
        cachedPendingAiAnomaliesCount = deduped.sumOf { it.anomalies.size }
        deduped
    } catch (_: Throwable) {
        emptyList()
    }
}

internal fun OverlayService.Companion.updatePendingAiTelemetryCacheStatic(
    jsonStr: String,
    records: List<AiTelemetryBattleRecordV510>
) {
    cachedPendingAiRawRef = jsonStr
    cachedPendingAiBattlesCount = records.size
    cachedPendingAiAnomaliesCount = records.sumOf { it.anomalies.size }
}

internal fun OverlayService.Companion.serializeBoundedPendingAiTelemetryStatic(
    gson: Gson,
    logs: List<AiTelemetryBattleRecordV510>,
    maxRecords: Int = 60,
    maxChars: Int = 4_000_000
): Pair<List<AiTelemetryBattleRecordV510>, String> {
    val normalized: List<AiTelemetryBattleRecordV510> = logs
        .distinctBy { it.battleId }
        .sortedBy { it.timestampMs }
        .takeLast(maxRecords)
        .map { rec ->
            val strippedEvents = OverlayService.stripHudThumbnailsFromTimelineEventsStatic(rec.timelineEvents)
            if (strippedEvents === rec.timelineEvents) rec else rec.copy(timelineEvents = strippedEvents)
        }
    if (normalized.isEmpty()) {
        return emptyList<AiTelemetryBattleRecordV510>() to "[]"
    }
    return try {
        val keptRecordsDesc = mutableListOf<AiTelemetryBattleRecordV510>()
        val keptJsonsDesc = mutableListOf<String>()
        var totalChars = 2 // '[' + ']'
        for (i in normalized.lastIndex downTo 0) {
            val rec = normalized[i]
            var itemJson = gson.toJson(rec)
            var effectiveRec = rec
            if (keptRecordsDesc.isEmpty() && itemJson.length + 2 > maxChars) {
                val strippedAnoms = rec.anomalies.map { a ->
                    if (a.screenshotWebpBase64 == null) a else a.copy(screenshotWebpBase64 = null)
                }
                effectiveRec = rec.copy(anomalies = strippedAnoms)
                itemJson = gson.toJson(effectiveRec)
            }
            val addedChars = itemJson.length + (if (keptJsonsDesc.isEmpty()) 0 else 1)
            if (totalChars + addedChars > maxChars) {
                if (keptRecordsDesc.isEmpty()) {
                    keptRecordsDesc.add(effectiveRec)
                    keptJsonsDesc.add(itemJson)
                }
                break
            }
            keptRecordsDesc.add(effectiveRec)
            keptJsonsDesc.add(itemJson)
            totalChars += addedChars
        }
        val keptAsc = keptRecordsDesc.asReversed().toList()
        val jsonStr = "[" + keptJsonsDesc.asReversed().joinToString(",") + "]"
        keptAsc to jsonStr
    } catch (_: OutOfMemoryError) {
        try {
            val minimal: List<AiTelemetryBattleRecordV510> = normalized.takeLast(10).map { rec ->
                rec.copy(
                    timelineEvents = OverlayService.stripHudThumbnailsFromTimelineEventsStatic(rec.timelineEvents),
                    anomalies = rec.anomalies.map { a ->
                        if (a.screenshotWebpBase64 == null) a else a.copy(screenshotWebpBase64 = null)
                    }
                )
            }
            val fallbackJson = gson.toJson(minimal)
            minimal to fallbackJson
        } catch (_: Throwable) {
            emptyList<AiTelemetryBattleRecordV510>() to "[]"
        }
    } catch (_: Throwable) {
        emptyList<AiTelemetryBattleRecordV510>() to "[]"
    }
}

internal fun OverlayService.Companion.savePendingAiTelemetryLogsStatic(
    prefs: SharedPreferences,
    gson: Gson,
    logs: List<AiTelemetryBattleRecordV510>
) {
    val (kept, jsonStr) = serializeBoundedPendingAiTelemetryStatic(gson, logs)
    updatePendingAiTelemetryCacheStatic(jsonStr, kept)
    prefs.edit().putString(PREFS_KEY_PENDING_AI_TELEMETRY_V510, jsonStr).apply()
}

/**
 * Inspects a completed battle's timeline events, slot specs, and move/energy/HP/shield states
 * to automatically detect anomalies (e.g. charged move thrown with less energy tracked than move cost
 * like the Xerneas fast-move energy issue, unexpected HP drops vs PvPoke damage, shield desyncs,
 * circle-fill drift, or fallback species/moves).
 * v5.13: Attaches lightweight cropped WebP HUD thumbnails (`screenshotWebpBase64`) to up to 3 `HIGH` severity anomalies.
 */
internal fun OverlayService.Companion.detectBattleAnomaliesStatic(
    league: String,
    userTeamSpecs: List<AiTelemetrySlotSpec>,
    oppTeamSpecs: List<AiTelemetryOppSlotSpec>,
    timelineEvents: List<BattleTimelineEvent>
): List<BattleAnomalyRecord> {
    val anomalies = mutableListOf<BattleAnomalyRecord>()
    var attachedHighScreenshots = 0

    // 1. Check species & move specs for fallback / missing GameMaster entries
    for (u in userTeamSpecs) {
        if (u.species.isBlank() || u.fastMove.equals("Fast Attack", ignoreCase = true) ||
            u.chargedMove1.equals("Charged Move 1", ignoreCase = true) ||
            u.chargedMove1.equals("Struggle", ignoreCase = true)
        ) {
            anomalies.add(
                BattleAnomalyRecord(
                    type = "FALLBACK_SPECIES_OR_MOVE",
                    severity = "HIGH",
                    tSec = 0.0,
                    actor = "user",
                    species = u.species,
                    fastMove = u.fastMove,
                    moveName = u.chargedMove1,
                    detail = "User slot #${u.slotIndex + 1} (${u.species}) resolved to fallback move (${u.fastMove} / ${u.chargedMove1})"
                )
            )
        }
    }
    for (o in oppTeamSpecs) {
        if (o.species.equals("Waiting...", ignoreCase = true) ||
            o.inferredFastMove.equals("Fast Attack", ignoreCase = true)
        ) {
            anomalies.add(
                BattleAnomalyRecord(
                    type = "FALLBACK_SPECIES_OR_MOVE",
                    severity = "HIGH",
                    tSec = 0.0,
                    actor = "opp",
                    species = o.species,
                    fastMove = o.inferredFastMove,
                    detail = "Opponent slot #${o.slotIndex + 1} (${o.species}) resolved to fallback fast move (${o.inferredFastMove})"
                )
            )
        }
    }

    var prevUserShields = 2
    var prevOppShields = 2
    var lastActiveUserSpecies = userTeamSpecs.firstOrNull()?.species.orEmpty()
    var lastActiveOppSpecies = oppTeamSpecs.firstOrNull()?.species.orEmpty()
    var prevActiveUserHp = 100
    var prevActiveOppHp = 100
    data class OppThrowAuditState(
        val tSec: Double,
        val reqEnergy: Int,
        val rawPreEnergy: Int,
        val residualAfter: Int,
        val fastTurns: Int,
        val fastEnergy: Int,
        val phaseResetSeq: Int
    )
    val lastOppThrowBySpecies = mutableMapOf<String, OppThrowAuditState>()
    var phaseResetSeq = 0

    val sortedEvents = timelineEvents.sortedBy { it.t }
    for (ev in sortedEvents) {
        if (ev.type.equals("SWAP", ignoreCase = true) ||
            ev.type.equals("SWITCH", ignoreCase = true) ||
            ev.type.equals("FAINT", ignoreCase = true)
        ) {
            phaseResetSeq++
            if (ev.actor.equals("user", ignoreCase = true) && !ev.pokemonIn.isNullOrBlank()) {
                lastActiveUserSpecies = ev.pokemonIn
                prevActiveUserHp = 100
            } else if (ev.actor.equals("opp", ignoreCase = true) && !ev.pokemonIn.isNullOrBlank()) {
                lastActiveOppSpecies = ev.pokemonIn
                prevActiveOppHp = 100
            }
        }

        if (ev.type.equals("CHARGED_ATTACK", ignoreCase = true)) {
            val isUser = ev.actor.equals("user", ignoreCase = true)
            val attackerSpecies = ev.activePokemon?.takeIf { it.isNotBlank() }
                ?: (if (isUser) lastActiveUserSpecies else lastActiveOppSpecies)
            val moveName = ev.inferredMoveName.orEmpty()
            val userSpec = userTeamSpecs.find { it.species.equals(attackerSpecies, ignoreCase = true) }
            val oppSpec = oppTeamSpecs.find {
                it.species.equals(attackerSpecies, ignoreCase = true) ||
                    it.species.equals(attackerSpecies.removePrefix("Shadow ").trim(), ignoreCase = true)
            }
            val fastMoveName = if (isUser) {
                userSpec?.fastMove
            } else {
                ev.oppFastMove?.takeIf { it.isNotBlank() } ?: oppSpec?.inferredFastMove
            }
            val fastTurns = if (isUser) {
                userSpec?.fastTurns
            } else {
                ev.oppFastTurns ?: oppSpec?.fastTurns
            }
            val fastEnergy = if (isUser) {
                userSpec?.fastEnergy
            } else {
                ev.oppFastEnergy ?: oppSpec?.fastEnergy
            }

            val reqEnergy = ev.requiredMoveEnergy ?: if (moveName.isNotBlank()) {
                val mStats = resolveChargedMoveStatsStatic(moveName, "normal")
                (mStats.energyCost.takeIf { it > 0 } ?: MOVE_ENERGY_COST[moveName] ?: 45).coerceIn(35, 100)
            } else null
            val preEnergy = ev.preThrowEnergy
            val rawPreEnergy = if (!isUser) (ev.rawPreFloorEnergy ?: ev.preThrowEnergy) else ev.preThrowEnergy
            val deficit = ev.energyDeficit ?: if (preEnergy != null && reqEnergy != null && preEnergy < reqEnergy) {
                reqEnergy - preEnergy
            } else 0
            val rawDeficit = if (!isUser && rawPreEnergy != null && reqEnergy != null && rawPreEnergy < reqEnergy) {
                reqEnergy - rawPreEnergy
            } else 0
            val effectiveDeficit = max(deficit, rawDeficit)

            // A. ENERGY_DEFICIT_THROW: Move thrown when tracked (or raw pre-floor) energy < required move energy
            if (effectiveDeficit > 0 && (rawPreEnergy ?: preEnergy) != null && reqEnergy != null) {
                val shownPreEnergy = rawPreEnergy ?: preEnergy!!
                val oneMoveE = (fastEnergy ?: 4).coerceAtLeast(2)
                val sev = if (effectiveDeficit >= max(8, oneMoveE * 2)) "HIGH" else "WARN"
                val thumb = if (sev == "HIGH" && attachedHighScreenshots < 3 && !ev.hudThumbnailWebpBase64.isNullOrBlank()) {
                    attachedHighScreenshots++
                    ev.hudThumbnailWebpBase64
                } else null
                val auditSuffix = if (!isUser) {
                    ", rawPre=${shownPreEnergy}E, floor=+${ev.floorAddedEnergy ?: 0}E, meter=${ev.oppEnergyMeterBefore ?: "?"}E, hp=${ev.oppEnergyHpBefore ?: "?"}E"
                } else ""
                anomalies.add(
                    BattleAnomalyRecord(
                        type = "ENERGY_DEFICIT_THROW",
                        severity = sev,
                        tSec = ev.t,
                        actor = ev.actor,
                        species = attackerSpecies,
                        fastMove = fastMoveName,
                        moveName = moveName,
                        moveResolutionSource = ev.moveResolutionSource,
                        detectedEnergyBefore = shownPreEnergy,
                        requiredMoveEnergy = reqEnergy,
                        energyDeficit = effectiveDeficit,
                        residualEnergyAfter = if (isUser) ev.userEnergy else ev.oppEnergy,
                        leftCircleFillPct = ev.leftCircleFillBeforePct,
                        rightCircleFillPct = ev.rightCircleFillBeforePct,
                        rawPreFloorEnergy = ev.rawPreFloorEnergy,
                        fastTurns = fastTurns,
                        fastEnergy = fastEnergy,
                        floorAddedEnergy = ev.floorAddedEnergy,
                        detail = "${ev.actor.uppercase()} $attackerSpecies threw $moveName (${reqEnergy}E) with only ${shownPreEnergy}E tracked (deficit -${effectiveDeficit}E; fast=${fastMoveName ?: "?"} ${fastTurns ?: "?"}t/${fastEnergy ?: "?"}e, src=${ev.moveResolutionSource ?: "?"}$auditSuffix)",
                        screenshotWebpBase64 = thumb
                    )
                )
            }

            // A2. ENERGY_OVERCOUNT_OR_UNDEDUCTED: Audit impossible opponent energy gain above physical phase max or un-deducted cap overflow
            if (isUser) {
                phaseResetSeq++
            }
            if (!isUser && attackerSpecies.isNotBlank() && reqEnergy != null) {
                val speciesKey = attackerSpecies.lowercase()
                val effTurns = (fastTurns ?: 2).coerceIn(1, 5)
                val effFastE = (fastEnergy ?: 8).coerceIn(2, 20)
                val residualNow = (ev.oppEnergy ?: 0).coerceIn(0, 100)
                val preThrowCheckE = (rawPreEnergy ?: preEnergy ?: 0).coerceIn(0, 100)
                val prevThrow = lastOppThrowBySpecies[speciesKey]
                val sameUnbrokenPhase = prevThrow != null && prevThrow.phaseResetSeq == phaseResetSeq
                val (isOvercount, overcountTag) = OverlayService.evaluateOppEnergyOvercountStatic(
                    preThrowCheckE = preThrowCheckE,
                    residualNow = residualNow,
                    reqEnergy = reqEnergy,
                    effTurns = effTurns,
                    effFastE = effFastE,
                    phaseElapsedMs = ev.phaseElapsedMs,
                    phaseStartOppEnergy = ev.phaseStartOppEnergy,
                    prevThrowResidualAfter = prevThrow?.residualAfter,
                    sameUnbrokenPhaseSincePrevThrow = sameUnbrokenPhase
                )
                if (isOvercount && overcountTag != null) {
                    if (overcountTag.startsWith("CAP_CEILING:")) {
                        val residualMaxAllowed = overcountTag.substringAfter(":").toIntOrNull() ?: (100 - reqEnergy + effFastE).coerceIn(0, 100)
                        anomalies.add(
                            BattleAnomalyRecord(
                                type = "ENERGY_OVERCOUNT_OR_UNDEDUCTED",
                                severity = if (residualNow - residualMaxAllowed >= effFastE * 2) "HIGH" else "WARN",
                                tSec = ev.t,
                                actor = "opp",
                                species = attackerSpecies,
                                fastMove = fastMoveName,
                                moveName = moveName,
                                moveResolutionSource = ev.moveResolutionSource,
                                detectedEnergyBefore = preThrowCheckE,
                                requiredMoveEnergy = reqEnergy,
                                residualEnergyAfter = residualNow,
                                rawPreFloorEnergy = ev.rawPreFloorEnergy,
                                fastTurns = effTurns,
                                fastEnergy = effFastE,
                                detail = "OPP $attackerSpecies kept residual ${residualNow}E after $moveName (${reqEnergy}E) exceeding 100E-cap ceiling (${residualMaxAllowed}E)"
                            )
                        )
                    } else if (overcountTag.startsWith("PHASE_GAIN:")) {
                        val parts = overcountTag.split(":")
                        val baseE = parts.getOrNull(1)?.toIntOrNull() ?: 0
                        val gainedE = parts.getOrNull(2)?.toIntOrNull() ?: (preThrowCheckE - baseE)
                        val maxPhysE = parts.getOrNull(3)?.toIntOrNull() ?: 0
                        anomalies.add(
                            BattleAnomalyRecord(
                                type = "ENERGY_OVERCOUNT_OR_UNDEDUCTED",
                                severity = if (gainedE - maxPhysE >= effFastE * 2) "HIGH" else "WARN",
                                tSec = ev.t,
                                actor = "opp",
                                species = attackerSpecies,
                                fastMove = fastMoveName,
                                moveName = moveName,
                                moveResolutionSource = ev.moveResolutionSource,
                                detectedEnergyBefore = preThrowCheckE,
                                requiredMoveEnergy = reqEnergy,
                                residualEnergyAfter = residualNow,
                                rawPreFloorEnergy = ev.rawPreFloorEnergy,
                                fastTurns = effTurns,
                                fastEnergy = effFastE,
                                detail = "OPP $attackerSpecies gained +${gainedE}E in phase (${baseE}E -> ${preThrowCheckE}E) in ${ev.phaseElapsedMs}ms, exceeding max ${maxPhysE}E (${fastMoveName ?: "?"} ${effTurns}t/${effFastE}e)"
                            )
                        )
                    }
                }
                lastOppThrowBySpecies[speciesKey] = OppThrowAuditState(
                    tSec = ev.t,
                    reqEnergy = reqEnergy,
                    rawPreEnergy = preThrowCheckE,
                    residualAfter = residualNow,
                    fastTurns = effTurns,
                    fastEnergy = effFastE,
                    phaseResetSeq = phaseResetSeq
                )
            }

            // B. ENERGY_CAP_DRIFT: User threw charged move confirmed by OCR/HP, but pre-throw circle fills were both < 85%
            // v6.02: Suppress false ENERGY_CAP_DRIFT when tracked energy (preEnergy) already proves the move was ready (>= reqEnergy)
            val trackedEnergyReady = preEnergy != null && reqEnergy != null && preEnergy >= reqEnergy
            if (isUser &&
                !trackedEnergyReady &&
                (ev.moveResolutionSource == "BANNER_OCR" || ev.moveResolutionSource == "HP_DELTA") &&
                ev.leftCircleFillBeforePct != null &&
                ev.rightCircleFillBeforePct != null &&
                ev.leftCircleFillBeforePct in 1..84 &&
                ev.rightCircleFillBeforePct in 0..84
            ) {
                anomalies.add(
                    BattleAnomalyRecord(
                        type = "ENERGY_CAP_DRIFT",
                        severity = "WARN",
                        tSec = ev.t,
                        actor = "user",
                        species = attackerSpecies,
                        fastMove = fastMoveName,
                        moveName = moveName,
                        moveResolutionSource = ev.moveResolutionSource,
                        detectedEnergyBefore = preEnergy,
                        requiredMoveEnergy = reqEnergy,
                        leftCircleFillPct = ev.leftCircleFillBeforePct,
                        rightCircleFillPct = ev.rightCircleFillBeforePct,
                        detail = "User $attackerSpecies threw $moveName (${ev.moveResolutionSource}) while pre-throw circle fills read L=${ev.leftCircleFillBeforePct}% / R=${ev.rightCircleFillBeforePct}% (<85% ready gate)"
                    )
                )
            }

            // C. SHIELD_DESYNC & UNEXPECTED_HP_DELTA
            val hpBefore = ev.hpBeforePct
            val hpAfter = ev.hpAfterPct
            val actualDrop = ev.hpDeltaPct ?: if (hpBefore != null && hpAfter != null) max(0, hpBefore - hpAfter) else null
            val expectedDmg = ev.expectedMoveDmgPct
            val wasShielded = ev.shielded == true

            if (hpBefore != null && hpAfter != null && actualDrop != null) {
                val defShieldsBefore = if (isUser) prevOppShields else prevUserShields
                val defShieldsAfter = if (isUser) ev.oppShieldsRemaining else ev.userShieldsRemaining
                if (!wasShielded && hpBefore >= 20 && (expectedDmg == null || expectedDmg >= 15) && actualDrop <= 2) {
                    val zeroShieldsAvailable = defShieldsBefore != null && defShieldsBefore <= 0
                    if (zeroShieldsAvailable) {
                        anomalies.add(
                            BattleAnomalyRecord(
                                type = "POST_CUTSCENE_HP_SCAN_MISS",
                                severity = "WARN",
                                tSec = ev.t,
                                actor = ev.actor,
                                species = attackerSpecies,
                                moveName = moveName,
                                hpBeforePct = hpBefore,
                                hpAfterPct = hpAfter,
                                actualHpDropPct = actualDrop,
                                expectedDmgPct = expectedDmg,
                                shieldsBefore = defShieldsBefore,
                                shieldsAfter = defShieldsAfter,
                                detail = "Unshielded $moveName from ${ev.actor.uppercase()} $attackerSpecies logged ${actualDrop}% HP drop (${hpBefore}% -> ${hpAfter}%, expected ~${expectedDmg ?: "?"}%) with 0 shields remaining (post-cutscene HP bar scan miss)"
                            )
                        )
                    } else {
                        val thumb = if (attachedHighScreenshots < 3 && !ev.hudThumbnailWebpBase64.isNullOrBlank()) {
                            attachedHighScreenshots++
                            ev.hudThumbnailWebpBase64
                        } else null
                        anomalies.add(
                            BattleAnomalyRecord(
                                type = "SHIELD_DESYNC",
                                severity = "HIGH",
                                tSec = ev.t,
                                actor = ev.actor,
                                species = attackerSpecies,
                                moveName = moveName,
                                hpBeforePct = hpBefore,
                                hpAfterPct = hpAfter,
                                actualHpDropPct = actualDrop,
                                expectedDmgPct = expectedDmg,
                                shieldsBefore = defShieldsBefore,
                                shieldsAfter = defShieldsAfter,
                                detail = "Unshielded $moveName from ${ev.actor.uppercase()} $attackerSpecies caused only ${actualDrop}% HP drop (${hpBefore}% -> ${hpAfter}%, expected ~${expectedDmg ?: "?"}%) without shield decrement",
                                screenshotWebpBase64 = thumb
                            )
                        )
                    }
                } else if (wasShielded && actualDrop >= 12 && hpAfter > 0) {
                    anomalies.add(
                        BattleAnomalyRecord(
                            type = "SHIELD_DESYNC",
                            severity = "WARN",
                            tSec = ev.t,
                            actor = ev.actor,
                            species = attackerSpecies,
                            moveName = moveName,
                            hpBeforePct = hpBefore,
                            hpAfterPct = hpAfter,
                            actualHpDropPct = actualDrop,
                            expectedDmgPct = expectedDmg,
                            shieldsBefore = if (isUser) prevOppShields else prevUserShields,
                            shieldsAfter = if (isUser) ev.oppShieldsRemaining else ev.userShieldsRemaining,
                            detail = "Charged move $moveName from ${ev.actor.uppercase()} $attackerSpecies was marked shielded, but defender HP dropped ${actualDrop}% (${hpBefore}% -> ${hpAfter}%)"
                        )
                    )
                } else if (!wasShielded && hpAfter > 0 && expectedDmg != null && kotlin.math.abs(actualDrop - expectedDmg) >= 20) {
                    val diff = kotlin.math.abs(actualDrop - expectedDmg)
                    val isConfirmedUndercharge = OverlayService.isConfirmedBannerUnderchargeStatic(
                        moveResolutionSource = ev.moveResolutionSource,
                        actualDropPct = actualDrop,
                        expectedDmgPct = expectedDmg
                    )
                    val sev = when {
                        isConfirmedUndercharge -> "INFO"
                        diff >= 32 -> "HIGH"
                        else -> "WARN"
                    }
                    val thumb = if (!isConfirmedUndercharge && sev == "HIGH" && attachedHighScreenshots < 3 && !ev.hudThumbnailWebpBase64.isNullOrBlank()) {
                        attachedHighScreenshots++
                        ev.hudThumbnailWebpBase64
                    } else null
                    anomalies.add(
                        BattleAnomalyRecord(
                            type = if (isConfirmedUndercharge) "POSSIBLE_UNDERCHARGE" else "UNEXPECTED_HP_DELTA",
                            severity = sev,
                            tSec = ev.t,
                            actor = ev.actor,
                            species = attackerSpecies,
                            moveName = moveName,
                            moveResolutionSource = ev.moveResolutionSource,
                            hpBeforePct = hpBefore,
                            hpAfterPct = hpAfter,
                            actualHpDropPct = actualDrop,
                            expectedDmgPct = expectedDmg,
                            detail = if (isConfirmedUndercharge) {
                                "Confirmed $moveName (BANNER_OCR) from ${ev.actor.uppercase()} $attackerSpecies dropped defender HP by ${actualDrop}% (${hpBefore}% -> ${hpAfter}%) vs full-Excellent ${expectedDmg}% — likely minigame undercharge"
                            } else {
                                "Unshielded $moveName from ${ev.actor.uppercase()} $attackerSpecies dropped defender HP by ${actualDrop}% (${hpBefore}% -> ${hpAfter}%) vs expected PvPoke ${expectedDmg}% (diff ${diff}%)"
                            },
                            screenshotWebpBase64 = thumb
                        )
                    )
                }
            }
        }

        prevUserShields = ev.userShieldsRemaining
        prevOppShields = ev.oppShieldsRemaining
    }

    return anomalies
}

/**
 * v6.02: Zero-Lag Post-Battle Multi-Profile Shadow Telemetry Engine.
 * Runs AFTER battle completion on the compact 10Hz scalar sensor trace (`sensorTicks`) and timeline checkpoints
 * so live combat runs at 0% extra CPU overhead while telemetry benchmarks all candidate settings profiles
 * and single-parameter variations on the exact same battle.
 */
internal fun OverlayService.Companion.evaluateShadowSettingsProfilesStatic(
    prefs: SharedPreferences,
    league: String,
    userTeamSpecs: List<AiTelemetrySlotSpec>,
    oppTeamSpecs: List<AiTelemetryOppSlotSpec>,
    timelineEvents: List<BattleTimelineEvent>,
    sensorTicks: List<BattleSensorTick>
): Map<String, Any> {
    val startNs = System.nanoTime()
    data class ShadowProfileSpec(
        val id: String,
        val hpSamples: Int,
        val energySamples: Int,
        val tolPct: Int,
        val leadMs: Int,
        val circlePriority: String,
        val altFastStrictness: String,
        val fastTurnOffset: Int,
        val swapRollbackWindowMs: Int,
        val shieldChipTolPct: Int
    )

    val userHpSamples = prefs.getInt(PREFS_KEY_HP_DEBOUNCE_SAMPLES, DEFAULT_HP_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val userEnergySamples = prefs.getInt(PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES, DEFAULT_ENERGY_DEBOUNCE_SAMPLES).coerceIn(2, 4)
    val userTolPct = prefs.getInt(PREFS_KEY_DEBOUNCE_TOLERANCE_PCT, DEFAULT_DEBOUNCE_TOLERANCE_PCT).coerceIn(0, 3)
    val userLeadMs = prefs.getInt(PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS, DEFAULT_PROACTIVE_ENERGY_LEAD_MS).coerceIn(0, 400)
    val userCirclePriority = prefs.getString("charge_circle_priority_mode", "smart_hybrid") ?: "smart_hybrid"
    val userFastOffset = prefs.getInt("fast_detect_turn_offset", DEFAULT_FAST_DETECT_TURN_OFFSET).coerceIn(0, 3)
    val userSwapRollbackMs = prefs.getInt(PREFS_KEY_SWAP_THROW_ROLLBACK_WINDOW_MS, DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS).let {
        if (it in listOf(0, 3000, 4000, 5000)) it else DEFAULT_SWAP_THROW_ROLLBACK_WINDOW_MS
    }
    val userAltStrictness = (prefs.getString(PREFS_KEY_ALT_FAST_DETECT_STRICTNESS, DEFAULT_ALT_FAST_DETECT_STRICTNESS) ?: DEFAULT_ALT_FAST_DETECT_STRICTNESS)
        .lowercase().let { if (it in listOf("strict", "balanced", "aggressive")) it else DEFAULT_ALT_FAST_DETECT_STRICTNESS }
    val userShieldChipTol = prefs.getInt(PREFS_KEY_SHIELD_CHIP_TOLERANCE_PCT, DEFAULT_SHIELD_CHIP_TOLERANCE_PCT).let {
        if (it in listOf(6, 10, 14)) it else DEFAULT_SHIELD_CHIP_TOLERANCE_PCT
    }

    fun evalSingleProfile(spec: ShadowProfileSpec): Map<String, Any> {
        // 1. Evaluate 10Hz sensor trace debounce stability & false-glitch count under (hpSamples, energySamples, tolPct, leadMs)
        var hpConfirmations = 0
        var hpGlitchReversals = 0
        var energyConfirmations = 0
        var proactiveRollbacks = 0
        var candHp = -1
        var candHpCount = 0
        var confirmedHp = 100
        var prevConfirmedHp = 100
        var candFill = -1
        var candFillCount = 0
        var lastFillConfirmMs = 0L

        for (tick in sensorTicks) {
            if (tick.isCutsceneActive) {
                candHpCount = 0
                candFillCount = 0
                continue
            }
            if (tick.playerHpPct in 1..100) {
                if (candHp in 1..100 && kotlin.math.abs(tick.playerHpPct - candHp) <= spec.tolPct) {
                    candHpCount++
                    candHp = ((candHp + tick.playerHpPct) / 2.0).roundToInt()
                } else {
                    candHp = tick.playerHpPct
                    candHpCount = 1
                }
                if (candHpCount == spec.hpSamples) {
                    hpConfirmations++
                    if (candHp > confirmedHp + 3 && confirmedHp < prevConfirmedHp - 3) {
                        hpGlitchReversals++
                    }
                    prevConfirmedHp = confirmedHp
                    confirmedHp = candHp
                }
            }
            val fill = max(tick.leftFillPct, tick.rightFillPct)
            if (fill in 1..300) {
                if (candFill in 1..300 && kotlin.math.abs(fill - candFill) <= spec.tolPct) {
                    candFillCount++
                    candFill = ((candFill + fill) / 2.0).roundToInt()
                } else {
                    candFill = fill
                    candFillCount = 1
                }
                if (candFillCount == spec.energySamples) {
                    energyConfirmations++
                    if (spec.leadMs > 0 && lastFillConfirmMs > 0L) {
                        val dt = tick.tMs - lastFillConfirmMs
                        if (dt in (1500L - spec.leadMs)..2400L && dt > 1500L + 500L - spec.leadMs) {
                            proactiveRollbacks++
                        }
                    }
                    lastFillConfirmMs = tick.tMs
                }
            }
        }

        // 2. Transform timelineEvents according to profile's (swapRollbackWindowMs, shieldChipTolPct, altFastStrictness, fastTurnOffset)
        var swapThrowRollbacks = 0
        var shieldChipSaves = 0
        val simEvents = timelineEvents.mapIndexed { idx, ev ->
            if (!ev.type.equals("CHARGED_ATTACK", ignoreCase = true)) {
                ev
            } else {
                var modEv = ev
                // Evaluate swap-and-throw rollback window effect
                if (ev.moveResolutionSource == "POST_THROW_SWAP_ROLLBACK") {
                    if (spec.swapRollbackWindowMs <= 0) {
                        // Without swap rollback, restore pre-rollback deficit/mismatch
                        modEv = modEv.copy(
                            energyDeficit = max(8, modEv.energyDeficit ?: 0),
                            moveResolutionSource = "DEFAULT_FALLBACK"
                        )
                    } else {
                        swapThrowRollbacks++
                    }
                } else if (spec.swapRollbackWindowMs > 0) {
                    val nextSwap = timelineEvents.drop(idx + 1).firstOrNull {
                        (it.type == "SWAP" || it.type == "FAINT") &&
                            it.actor.equals(ev.actor, ignoreCase = true) &&
                            ((it.t - ev.t) * 1000.0) in 0.0..spec.swapRollbackWindowMs.toDouble()
                    }
                    if (nextSwap != null && ((modEv.energyDeficit ?: 0) > 0 || (modEv.expectedMoveDmgPct != null && modEv.hpDeltaPct != null && kotlin.math.abs(modEv.expectedMoveDmgPct - modEv.hpDeltaPct) >= 20))) {
                        swapThrowRollbacks++
                        modEv = modEv.copy(
                            energyDeficit = 0,
                            expectedMoveDmgPct = modEv.hpDeltaPct,
                            moveResolutionSource = "POST_THROW_SWAP_ROLLBACK"
                        )
                    }
                }
                // Evaluate shieldChipTolerancePct effect on unshielded 1-fast-move pre-zoom chip
                val actualDrop = modEv.hpDeltaPct ?: 0
                val expDmg = modEv.expectedMoveDmgPct ?: 0
                val preShields = if (modEv.actor.equals("user", ignoreCase = true)) modEv.oppShieldsRemaining else modEv.userShieldsRemaining
                if (modEv.shielded != true && actualDrop in 1..spec.shieldChipTolPct && expDmg >= 35 && preShields > 0) {
                    shieldChipSaves++
                    modEv = modEv.copy(
                        shielded = true,
                        hpDeltaPct = 1,
                        hpAfterPct = max(1, (modEv.hpBeforePct ?: 100) - 1)
                    )
                } else if (modEv.shielded == true && actualDrop > spec.shieldChipTolPct && actualDrop <= 14) {
                    modEv = modEv.copy(shielded = false)
                }
                modEv
            }
        }

        // Evaluate altFastDetectStrictness & fastTurnOffset false-override risk on oppTeamSpecs
        val simOppSpecs = oppTeamSpecs.map { oSpec ->
            val isNonStd = oSpec.fastMoveStatus.equals("confirmed_non_standard", ignoreCase = true) ||
                oSpec.inferredFastMove.startsWith("Hidden Power", ignoreCase = true)
            if (isNonStd && spec.altFastStrictness == "strict" && oSpec.inferredFastMove.startsWith("Hidden Power", ignoreCase = true)) {
                val spNorm = oSpec.species.lowercase()
                val stdFast = when {
                    spNorm.contains("ho-oh") || spNorm.contains("ho oh") || spNorm.contains("skeledirge") || spNorm.contains("talonflame") -> "Incinerate"
                    spNorm.contains("gastrodon") || spNorm.contains("rhyperior") -> "Mud Slap"
                    spNorm.contains("togekiss") -> "Charm"
                    spNorm.contains("suicune") -> "Snarl"
                    spNorm.contains("regigigas") -> "Lock On"
                    else -> "Tackle"
                }
                val stdTurns = resolveFastTurnsStatic(stdFast, 2).coerceIn(1, 5)
                val stdE = resolveFastEnergyStatic(stdFast, stdTurns).coerceIn(2, 20)
                oSpec.copy(
                    inferredFastMove = stdFast,
                    fastMoveStatus = "confirmed_standard",
                    fastTurns = stdTurns,
                    fastEnergy = stdE
                )
            } else {
                oSpec
            }
        }

        val simAnomalies = detectBattleAnomaliesStatic(
            league = league,
            userTeamSpecs = userTeamSpecs,
            oppTeamSpecs = simOppSpecs,
            timelineEvents = simEvents
        )
        val highCount = simAnomalies.count { it.severity == "HIGH" }
        val warnCount = simAnomalies.count { it.severity == "WARN" }
        val byType = simAnomalies.groupingBy { it.type }.eachCount()
        val totalDeficit = simEvents.filter { it.type == "CHARGED_ATTACK" }.sumOf { (it.energyDeficit ?: 0).coerceAtLeast(0) }
        val unshieldedCharged = simEvents.filter { it.type == "CHARGED_ATTACK" && it.shielded != true && it.hpDeltaPct != null && it.expectedMoveDmgPct != null }
        val meanHpError = if (unshieldedCharged.isNotEmpty()) {
            ((unshieldedCharged.sumOf { kotlin.math.abs((it.hpDeltaPct ?: 0) - (it.expectedMoveDmgPct ?: 0)) }.toDouble() / unshieldedCharged.size) * 10.0).roundToInt() / 10.0
        } else 0.0
        val qualityScore = (100.0 - highCount * 22.0 - warnCount * 8.0 - hpGlitchReversals * 4.0 - proactiveRollbacks * 1.5 - meanHpError * 0.5).coerceIn(0.0, 100.0)
        val roundedScore = (qualityScore * 10.0).roundToInt() / 10.0

        return mapOf(
            "profileId" to spec.id,
            "qualityScore" to roundedScore,
            "anomalyCount" to simAnomalies.size,
            "highSeverityCount" to highCount,
            "warnSeverityCount" to warnCount,
            "anomaliesByType" to byType,
            "totalEnergyDeficit" to totalDeficit,
            "meanUnshieldedHpErrorPct" to meanHpError,
            "swapThrowRollbacksTriggered" to swapThrowRollbacks,
            "shieldChipSavesTriggered" to shieldChipSaves,
            "hpConfirmations" to hpConfirmations,
            "hpGlitchReversals" to hpGlitchReversals,
            "energyConfirmations" to energyConfirmations,
            "proactiveRollbacks" to proactiveRollbacks
        )
    }

    val baseSpec = ShadowProfileSpec(
        id = "user_selected",
        hpSamples = userHpSamples,
        energySamples = userEnergySamples,
        tolPct = userTolPct,
        leadMs = userLeadMs,
        circlePriority = userCirclePriority,
        altFastStrictness = userAltStrictness,
        fastTurnOffset = userFastOffset,
        swapRollbackWindowMs = userSwapRollbackMs,
        shieldChipTolPct = userShieldChipTol
    )

    val namedProfiles = listOf(
        baseSpec,
        ShadowProfileSpec("v715_ai_tuned_default", 2, 2, 1, 300, "smart_hybrid", "aggressive", 1, 4000, 10),
        ShadowProfileSpec("v602_recommended_default", 2, 2, 1, 300, "smart_hybrid", "strict", 1, 4000, 10),
        ShadowProfileSpec("low_latency_fast", 2, 2, 2, 400, "smart_hybrid", "balanced", 0, 3000, 10),
        ShadowProfileSpec("high_stability_strict", 3, 3, 1, 200, "highest_contrast", "strict", 2, 5000, 14),
        ShadowProfileSpec("balanced_alt_fast", 2, 2, 1, 250, "smart_hybrid", "balanced", 1, 4000, 10),
        ShadowProfileSpec("no_swap_rollback_baseline", 2, 2, 1, 300, "smart_hybrid", "aggressive", 0, 0, 6)
    )

    val profileResults = namedProfiles.associate { it.id to evalSingleProfile(it) }

    // Single-parameter sensitivity sweeps (holding v715_ai_tuned_default fixed while varying 1 parameter at a time, @ 100ms/10fps scan basis)
    val recDefault = namedProfiles[1]
    val paramSweeps = mapOf(
        "hpDebounceSamples" to listOf(2, 3, 4).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "hp_$v", hpSamples = v))["qualityScore"]!!
        },
        "energyDebounceSamples" to listOf(2, 3, 4).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "en_$v", energySamples = v))["qualityScore"]!!
        },
        "debounceTolerancePct" to listOf(0, 1, 2, 3).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "tol_$v", tolPct = v))["qualityScore"]!!
        },
        "proactiveEnergyLeadMs" to listOf(0, 100, 150, 200, 250, 300, 350, 400).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "lead_$v", leadMs = v))["qualityScore"]!!
        },
        "predictiveGuiHapticLeadMs" to listOf(100, 200, 250, 300, 350, 400, 450).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "guilead_$v", leadMs = v))["qualityScore"]!!
        },
        "hpDebounceWindowMs" to listOf(200, 300, 400).associate { v ->
            val equivSamples = (v / 100).coerceIn(2, 4)
            v.toString() to evalSingleProfile(recDefault.copy(id = "hpw_$v", hpSamples = equivSamples))["qualityScore"]!!
        },
        "energyDebounceWindowMs" to listOf(200, 300, 400).associate { v ->
            val equivSamples = (v / 100).coerceIn(2, 4)
            v.toString() to evalSingleProfile(recDefault.copy(id = "enw_$v", energySamples = equivSamples))["qualityScore"]!!
        },
        "swapThrowRollbackWindowMs" to listOf(0, 3000, 4000, 5000).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "swap_$v", swapRollbackWindowMs = v))["qualityScore"]!!
        },
        "altFastDetectStrictness" to listOf("strict", "balanced", "aggressive").associate { v ->
            v to evalSingleProfile(recDefault.copy(id = "alt_$v", altFastStrictness = v))["qualityScore"]!!
        },
        "shieldChipTolerancePct" to listOf(6, 10, 14).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "chip_$v", shieldChipTolPct = v))["qualityScore"]!!
        },
        "fastDetectTurnOffset" to listOf(0, 1, 2, 3).associate { v ->
            v.toString() to evalSingleProfile(recDefault.copy(id = "off_$v", fastTurnOffset = v))["qualityScore"]!!
        }
    )

    val bestProfileEntry = profileResults.entries.maxByOrNull {
        (it.value["qualityScore"] as? Number)?.toDouble() ?: 0.0
    }
    val elapsedMs = ((System.nanoTime() - startNs) / 100_000L) / 10.0

    return mapOf(
        "evalDurationMs" to elapsedMs,
        "sensorTickCount" to sensorTicks.size,
        "bestProfileId" to (bestProfileEntry?.key ?: "v602_recommended_default"),
        "bestProfileScore" to (bestProfileEntry?.value?.get("qualityScore") ?: 100.0),
        "userSelectedScore" to (profileResults["user_selected"]?.get("qualityScore") ?: 100.0),
        "profiles" to profileResults,
        "parameterSensitivitySweeps" to paramSweeps
    )
}

/**
 * v6.07: Builds Post-Cutscene Dual-HP Rescan Audits (+220ms / +650ms / +1200ms),
 * Turn-by-Turn Energy Mutation Ledger entries, and HP/Energy diagnostic summary metrics
 * from the 10Hz scalar sensor trace (`sensorTicks`) and timeline checkpoints.
 */
internal fun OverlayService.Companion.buildEnhancedHpAndEnergyDiagnosticsStatic(
    userTeamSpecs: List<AiTelemetrySlotSpec>,
    oppTeamSpecs: List<AiTelemetryOppSlotSpec>,
    timelineEvents: List<BattleTimelineEvent>,
    sensorTicks: List<BattleSensorTick>
): Triple<List<PostCutsceneHpAuditRecord>, List<EnergyLedgerEntry>, Map<String, Any>> {
    if (sensorTicks.isEmpty()) {
        return Triple(emptyList(), emptyList(), emptyMap())
    }
    val t0Ms = sensorTicks.first().tMs
    val audits = mutableListOf<PostCutsceneHpAuditRecord>()
    for (ev in timelineEvents) {
        if (!ev.type.equals("CHARGED_ATTACK", ignoreCase = true)) continue
        val evRelMs = (ev.t * 1000.0).toLong()
        val evAbsMs = t0Ms + evRelMs
        val cutsceneTickAfterInit = sensorTicks.firstOrNull { it.tMs in (evAbsMs - 500L)..(evAbsMs + 6000L) && it.isCutsceneActive }
        val postCutsceneAnchorMs = if (cutsceneTickAfterInit != null) {
            sensorTicks.firstOrNull { it.tMs > cutsceneTickAfterInit.tMs && !it.isCutsceneActive && it.tMs <= evAbsMs + 14000L }?.tMs
                ?: evAbsMs
        } else {
            sensorTicks.firstOrNull { it.tMs >= evAbsMs && !it.isCutsceneActive && it.tMs <= evAbsMs + 4000L }?.tMs
                ?: evAbsMs
        }
        val preCutsceneEndMs = cutsceneTickAfterInit?.tMs ?: evAbsMs
        val preTick = sensorTicks.lastOrNull { it.tMs <= preCutsceneEndMs - 400L && !it.isCutsceneActive }
            ?: sensorTicks.lastOrNull { it.tMs <= preCutsceneEndMs && !it.isCutsceneActive }
            ?: sensorTicks.lastOrNull { it.tMs <= evAbsMs }
        val tick220 = sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 100L)..(postCutsceneAnchorMs + 420L) && !it.isCutsceneActive }
            ?: sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 100L)..(postCutsceneAnchorMs + 420L) }
        val tick650 = sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 430L)..(postCutsceneAnchorMs + 920L) && !it.isCutsceneActive }
            ?: sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 430L)..(postCutsceneAnchorMs + 920L) }
        val tick1200 = sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 930L)..(postCutsceneAnchorMs + 1750L) && !it.isCutsceneActive }
            ?: sensorTicks.firstOrNull { it.tMs in (postCutsceneAnchorMs + 930L)..(postCutsceneAnchorMs + 1750L) }
        val postCommittedTick = tick1200 ?: tick650 ?: tick220 ?: sensorTicks.firstOrNull { it.tMs >= postCutsceneAnchorMs && !it.isCutsceneActive }
            ?: sensorTicks.firstOrNull { it.tMs >= postCutsceneAnchorMs }

        val isUserAtk = ev.actor.equals("user", ignoreCase = true)
        val atkSpecies = ev.activePokemon.orEmpty()
        val defSpecies = if (isUserAtk) {
            oppTeamSpecs.getOrNull(postCommittedTick?.activeOppIdx ?: 0)?.species.orEmpty()
        } else {
            userTeamSpecs.getOrNull(postCommittedTick?.activeUserIdx ?: 0)?.species.orEmpty()
        }
        val userPre = if (!isUserAtk && ev.hpBeforePct != null) ev.hpBeforePct else (preTick?.committedPlayerHpPct ?: 100)
        val oppPre = if (isUserAtk && ev.hpBeforePct != null) ev.hpBeforePct else (preTick?.committedOppHpPct ?: 100)
        val userAfter = if (!isUserAtk && ev.hpAfterPct != null) ev.hpAfterPct else (postCommittedTick?.committedPlayerHpPct ?: userPre)
        val oppAfter = if (isUserAtk && ev.hpAfterPct != null) ev.hpAfterPct else (postCommittedTick?.committedOppHpPct ?: oppPre)

        audits.add(
            PostCutsceneHpAuditRecord(
                tSec = ev.t,
                actor = ev.actor,
                attackerSpecies = atkSpecies,
                defenderSpecies = defSpecies,
                moveName = ev.inferredMoveName.orEmpty(),
                shielded = ev.shielded == true,
                expectedDmgPct = ev.expectedMoveDmgPct,
                userHpPre = userPre,
                userHpScan220ms = tick220?.playerHpPct ?: -1,
                userHpScan650ms = tick650?.playerHpPct ?: -1,
                userHpScan1200ms = tick1200?.playerHpPct ?: -1,
                userHpCommittedAfter = userAfter,
                userHpRowY = postCommittedTick?.playerHpRowY ?: -1,
                oppHpPre = oppPre,
                oppHpScan220ms = tick220?.oppHpPct ?: -1,
                oppHpScan650ms = tick650?.oppHpPct ?: -1,
                oppHpScan1200ms = tick1200?.oppHpPct ?: -1,
                oppHpCommittedAfter = oppAfter,
                oppHpRowY = postCommittedTick?.oppHpRowY ?: -1
            )
        )
    }

    val ledger = mutableListOf<EnergyLedgerEntry>()
    val sourceCounts = mutableMapOf<String, Int>()
    var prevUserE = sensorTicks.first().userEnergy
    var prevOppE = sensorTicks.first().oppEnergy
    var prevUserIdx = sensorTicks.first().activeUserIdx
    var prevOppIdx = sensorTicks.first().activeOppIdx
    var turnsSinceCutscene = 0
    var lastTurnStepMs = t0Ms

    var rawVsCommittedUserDiffFrames = 0
    var rawVsCommittedOppDiffFrames = 0
    val validUserYs = mutableListOf<Int>()
    val validOppYs = mutableListOf<Int>()

    for (tick in sensorTicks) {
        if (tick.isCutsceneActive) {
            turnsSinceCutscene = 0
            lastTurnStepMs = tick.tMs
        } else {
            if (tick.tMs - lastTurnStepMs >= 500L) {
                turnsSinceCutscene += ((tick.tMs - lastTurnStepMs) / 500L).toInt().coerceIn(1, 4)
                lastTurnStepMs = tick.tMs
            }
            if (tick.playerHpPct in 1..100 && kotlin.math.abs(tick.playerHpPct - tick.committedPlayerHpPct) >= 5) {
                rawVsCommittedUserDiffFrames++
            }
            if (tick.oppHpPct in 1..100 && kotlin.math.abs(tick.oppHpPct - tick.committedOppHpPct) >= 5) {
                rawVsCommittedOppDiffFrames++
            }
            if (tick.playerHpRowY > 0) validUserYs.add(tick.playerHpRowY)
            if (tick.oppHpRowY > 0) validOppYs.add(tick.oppHpRowY)
        }

        val relSec = ((tick.tMs - t0Ms).coerceAtLeast(0L) / 100.0).roundToInt() / 10.0
        if (tick.userEnergy != prevUserE || tick.activeUserIdx != prevUserIdx) {
            val src = when {
                tick.activeUserIdx != prevUserIdx -> "SWAP_BANK"
                tick.energyMutationSource.isNotBlank() && tick.energyMutationSource != "NONE" -> tick.energyMutationSource
                tick.userEnergy < prevUserE -> "POST_THROW_DEDUCT"
                tick.leftFillPct in 1..300 || tick.rightFillPct in 1..300 -> "CIRCLE_FILL_SYNC"
                else -> "FAST_CADENCE"
            }
            sourceCounts[src] = (sourceCounts[src] ?: 0) + 1
            if (ledger.size < 250) {
                ledger.add(
                    EnergyLedgerEntry(
                        tSec = relSec,
                        actor = "user",
                        slotIdx = tick.activeUserIdx,
                        species = userTeamSpecs.getOrNull(tick.activeUserIdx)?.species.orEmpty(),
                        energyBefore = prevUserE,
                        energyAfter = tick.userEnergy,
                        deltaEnergy = tick.userEnergy - prevUserE,
                        source = src,
                        turnsSinceLastCutscene = turnsSinceCutscene,
                        leftCircleFillPct = tick.leftFillPct,
                        rightCircleFillPct = tick.rightFillPct
                    )
                )
            }
            prevUserE = tick.userEnergy
            prevUserIdx = tick.activeUserIdx
        }
        if (tick.oppEnergy != prevOppE || tick.activeOppIdx != prevOppIdx) {
            val src = when {
                tick.activeOppIdx != prevOppIdx -> "SWAP_BANK"
                tick.oppEnergy < prevOppE -> "POST_THROW_DEDUCT"
                else -> "FAST_CADENCE"
            }
            sourceCounts["OPP_$src"] = (sourceCounts["OPP_$src"] ?: 0) + 1
            if (ledger.size < 250) {
                ledger.add(
                    EnergyLedgerEntry(
                        tSec = relSec,
                        actor = "opp",
                        slotIdx = tick.activeOppIdx,
                        species = oppTeamSpecs.getOrNull(tick.activeOppIdx)?.species.orEmpty(),
                        energyBefore = prevOppE,
                        energyAfter = tick.oppEnergy,
                        deltaEnergy = tick.oppEnergy - prevOppE,
                        source = src,
                        turnsSinceLastCutscene = turnsSinceCutscene,
                        leftCircleFillPct = -1,
                        rightCircleFillPct = -1
                    )
                )
            }
            prevOppE = tick.oppEnergy
            prevOppIdx = tick.activeOppIdx
        }
    }

    val userYMin = validUserYs.minOrNull() ?: -1
    val userYMax = validUserYs.maxOrNull() ?: -1
    val oppYMin = validOppYs.minOrNull() ?: -1
    val oppYMax = validOppYs.maxOrNull() ?: -1
    val summary = mapOf<String, Any>(
        "rawVsCommittedUserHpDivergenceFrames" to rawVsCommittedUserDiffFrames,
        "rawVsCommittedOppHpDivergenceFrames" to rawVsCommittedOppDiffFrames,
        "userHpRowYMin" to userYMin,
        "userHpRowYMax" to userYMax,
        "userHpRowYSpanPx" to if (userYMin > 0 && userYMax >= userYMin) (userYMax - userYMin) else 0,
        "oppHpRowYMin" to oppYMin,
        "oppHpRowYMax" to oppYMax,
        "oppHpRowYSpanPx" to if (oppYMin > 0 && oppYMax >= oppYMin) (oppYMax - oppYMin) else 0,
        "postCutsceneAuditCount" to audits.size,
        "energyLedgerCount" to ledger.size,
        "energyMutationsBySource" to sourceCounts
    )
    return Triple(audits, ledger, summary)
}

/**
 * v6.29: Resilient DNS resolver for `silphscope-telemetry.silphscope-pvp.workers.dev`.
 * - Filters out unspecified/sinkholed IPv6/IPv4 records (`::`, `0:0:0:0:0:0:0:0`, `0.0.0.0`, `127.0.0.1`)
 *   that cause Android's `Dns.SYSTEM` to attempt connecting to `[::]:443` (localhost) and fail with
 *   `ConnectException: Failed to connect to silphscope-telemetry.silphscope-pvp.workers.dev/0:0:0:0:0:0:0:0:443`.
 * - Prioritizes IPv4 (`Inet4Address`) over IPv6 (`Inet6Address`).
 * - Falls back to Cloudflare DoH (`1.1.1.1`) and verified Cloudflare anycast IPv4 edge routes
 *   (`104.21.76.162`, `172.67.197.119`) if router/ISP/Private DNS blocks `*.workers.dev`.
 */
private val TELEMETRY_RESILIENT_DNS = object : okhttp3.Dns {
    override fun lookup(hostname: String): List<java.net.InetAddress> {
        val result = ArrayList<java.net.InetAddress>()
        try {
            val sysAddrs = okhttp3.Dns.SYSTEM.lookup(hostname)
            for (addr in sysAddrs) {
                val hostAddr = addr.hostAddress.orEmpty()
                val isBogus = addr.isAnyLocalAddress ||
                    addr.isLoopbackAddress ||
                    addr.isLinkLocalAddress ||
                    addr.isMulticastAddress ||
                    hostAddr == "::" ||
                    hostAddr == "0:0:0:0:0:0:0:0" ||
                    hostAddr == "0.0.0.0" ||
                    hostAddr.startsWith("127.") ||
                    hostAddr == "::1"
                if (!isBogus) {
                    result.add(addr)
                }
            }
        } catch (_: Exception) {
        }

        // Prioritize IPv4 (Inet4Address) before IPv6 (Inet6Address) to avoid broken IPv6 tunnels / :: sinkholes
        result.sortWith(compareBy { if (it is java.net.Inet4Address) 0 else 1 })

        if (hostname.equals("silphscope-telemetry.silphscope-pvp.workers.dev", ignoreCase = true) ||
            hostname.endsWith("silphscopepvp.com", ignoreCase = true)
        ) {
            if (result.none { it is java.net.Inet4Address }) {
                try {
                    val dohUrl = java.net.URL("https://1.1.1.1/dns-query?name=$hostname&type=A")
                    val conn = (dohUrl.openConnection() as java.net.HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 4000
                        readTimeout = 4000
                        setRequestProperty("Accept", "application/dns-json")
                    }
                    if (conn.responseCode in 200..299) {
                        val body = conn.inputStream.bufferedReader().use { it.readText() }
                        val ipRegex = Regex(""""data"\s*:\s*"(\d{1,3}(?:\.\d{1,3}){3})"""")
                        for (m in ipRegex.findAll(body)) {
                            val ipStr = m.groupValues[1]
                            val parts = ipStr.split(".").mapNotNull { it.toIntOrNull() }
                            if (parts.size == 4 && parts.all { it in 0..255 } && parts[0] != 0 && parts[0] != 127) {
                                val bytes = ByteArray(4) { idx -> parts[idx].toByte() }
                                result.add(0, java.net.InetAddress.getByAddress(hostname, bytes))
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }
            // Append verified Cloudflare anycast IPv4 edge addresses as guaranteed fallback routes
            try {
                val edgeIps = listOf(
                    byteArrayOf(104.toByte(), 21.toByte(), 56.toByte(), 111.toByte()),
                    byteArrayOf(172.toByte(), 67.toByte(), 184.toByte(), 167.toByte()),
                    byteArrayOf(104.toByte(), 21.toByte(), 76.toByte(), 162.toByte()),
                    byteArrayOf(172.toByte(), 67.toByte(), 197.toByte(), 119.toByte())
                )
                for (ipBytes in edgeIps) {
                    val cfAddr = java.net.InetAddress.getByAddress(hostname, ipBytes)
                    if (result.none { it.hostAddress == cfAddr.hostAddress }) {
                        result.add(cfAddr)
                    }
                }
            } catch (_: Exception) {
            }
        }

        if (result.isEmpty()) {
            return okhttp3.Dns.SYSTEM.lookup(hostname)
        }
        return result
    }
}

private val CLOUDFLARE_INGEST_BASE_URLS = listOf(
    OverlayService.CLOUDFLARE_TELEMETRY_WORKER_URL,
    OverlayService.CLOUDFLARE_DVR_VAULT_URL,
    "https://silphscope-telemetry.silphscope-pvp.workers.dev"
)

internal fun OverlayService.Companion.buildTelemetryHttpClientStatic(
    connectTimeoutSec: Long = 30L,
    writeTimeoutSec: Long = 180L,
    readTimeoutSec: Long = 90L
): OkHttpClient {
    return OkHttpClient.Builder()
        .dns(TELEMETRY_RESILIENT_DNS)
        .retryOnConnectionFailure(true)
        .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
        .connectTimeout(connectTimeoutSec, java.util.concurrent.TimeUnit.SECONDS)
        .writeTimeout(writeTimeoutSec, java.util.concurrent.TimeUnit.SECONDS)
        .readTimeout(readTimeoutSec, java.util.concurrent.TimeUnit.SECONDS)
        .build()
}

internal fun OverlayService.Companion.isDvrUploadAllowedOnCurrentNetworkStatic(prefs: SharedPreferences): Boolean {
    val allowMobile = prefs.getBoolean(OverlayService.PREFS_KEY_ALLOW_MOBILE_DATA_DVR_UPLOAD, OverlayService.DEFAULT_ALLOW_MOBILE_DATA_DVR_UPLOAD)
    if (allowMobile) return true
    val ctx = OverlayService.appContext ?: return true
    return try {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager ?: return true
        val activeNet = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(activeNet) ?: return false
        val isWifiOrEthernet = caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET)
        if (isWifiOrEthernet) return true
        val isCellular = caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR)
        if (isCellular) return false
        val isUnmetered = caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        isUnmetered || !cm.isActiveNetworkMetered
    } catch (_: Exception) {
        true
    }
}

internal fun OverlayService.Companion.countPendingCachedDvrBundlesStatic(cacheDir: File): Int {
    val files = cacheDir.listFiles() ?: return 0
    return files.count { f ->
        f.isFile && f.name.endsWith("_video.mp4") && f.name != "dvr_live_battle.mp4" && f.length() > 0L
    }
}

internal fun OverlayService.Companion.retryPendingCachedDvrBundlesBlocking(
    cacheDir: File,
    prefs: SharedPreferences,
    gson: Gson
): Pair<Int, String> {
    if (!isDvrUploadAllowedOnCurrentNetworkStatic(prefs)) {
        return 0 to "📶 Waiting for Wi-Fi to upload cached DVR videos"
    }
    if (OverlayService.isDvrUploadInFlight) {
        return 0 to ""
    }
    val mp4Files = (cacheDir.listFiles() ?: emptyArray())
        .filter { f -> f.isFile && f.name.endsWith("_video.mp4") && f.name != "dvr_live_battle.mp4" && f.length() > 0L }
        .sortedBy { it.lastModified() }
    if (mp4Files.isEmpty()) {
        return 0 to ""
    }

    val pendingLogs = loadPendingAiTelemetryLogsStatic(prefs, gson)
    val devHash = getDeviceTelemetryHashStatic(prefs)
    val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
        .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)

    var uploadedCount = 0
    var lastMsg = ""
    for (mp4File in mp4Files) {
        val cleanId = mp4File.name.removeSuffix("_video.mp4")
        val traceFile = File(cacheDir, "${cleanId}_deep_trace.jsonl")
        var summaryRecord = pendingLogs.firstOrNull {
            it.battleId.replace(Regex("[^a-zA-Z0-9_-]"), "") == cleanId
        }
        if (summaryRecord == null && traceFile.exists()) {
            try {
                val firstLine = traceFile.bufferedReader(Charsets.UTF_8).use { it.readLine() }.orEmpty()
                if (firstLine.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")) {
                    val obj = JsonParser.parseString(firstLine).asJsonObject
                    if (obj.has("battleSummary") && obj.get("battleSummary").isJsonObject) {
                        summaryRecord = gson.fromJson(obj.get("battleSummary"), AiTelemetryBattleRecordV510::class.java)
                    }
                }
            } catch (_: Exception) {}
        }
        if (summaryRecord == null) {
            var inferredUserLead = ""
            var inferredOppLead = ""
            if (traceFile.exists()) {
                try {
                    val lines = traceFile.readLines(Charsets.UTF_8).filter { it.isNotBlank() && !it.startsWith("{\"recordType\":") }
                    val lastFrameJson = lines.lastOrNull()
                    if (!lastFrameJson.isNullOrBlank()) {
                        val fObj = JsonParser.parseString(lastFrameJson).asJsonObject
                        inferredUserLead = fObj.get("userSpecies")?.asString.orEmpty()
                        inferredOppLead = fObj.get("oppSpecies")?.asString.orEmpty()
                    }
                } catch (_: Exception) {}
            }
            summaryRecord = AiTelemetryBattleRecordV510(
                schemaVersion = APP_VERSION,
                battleId = cleanId,
                timestampMs = mp4File.lastModified().takeIf { it > 0L } ?: System.currentTimeMillis(),
                appVersion = APP_VERSION,
                uploaderHandle = safeUser,
                deviceHash = devHash,
                teamName = "Recovered DVR Battle",
                result = "UNKNOWN",
                settingsProfileSignature = computeDebounceSettingsProfileSignatureStatic(prefs),
                userTeamSpecs = if (inferredUserLead.isNotBlank()) listOf(AiTelemetrySlotSpec(slotIndex = 0, species = inferredUserLead)) else emptyList(),
                oppTeamSpecs = if (inferredOppLead.isNotBlank()) listOf(AiTelemetryOppSlotSpec(slotIndex = 0, species = inferredOppLead)) else emptyList(),
                dvrVideoPath = "recordings/$safeUser/${cleanId}_video.mp4",
                dvrDeepTracePath = "recordings/$safeUser/${cleanId}_deep_trace.jsonl"
            )
        }
        val (ok, msg) = uploadBattleDvrBundleToGitHubBlocking(
            prefs = prefs,
            gson = gson,
            battleId = summaryRecord.battleId,
            summaryRecord = summaryRecord,
            mp4File = mp4File,
            traceFile = traceFile,
            deleteFilesOnSuccess = false
        )
        lastMsg = msg
        if (ok) {
            var vaultOk = !hasCloudDvrUploadAccessStatic(prefs)
            if (!vaultOk) {
                try {
                    val (vOk, _, _) = uploadBattleReplayToR2VaultIfUnlockedBlocking(
                        prefs = prefs,
                        gson = gson,
                        battleId = summaryRecord.battleId,
                        summaryRecord = summaryRecord,
                        mp4File = mp4File,
                        traceFile = traceFile
                    )
                    vaultOk = vOk
                } catch (_: Exception) {}
            }
            if (vaultOk) {
                try { mp4File.delete() } catch (_: Exception) {}
                try { traceFile.delete() } catch (_: Exception) {}
                uploadedCount++
            }
        }
    }
    return uploadedCount to lastMsg
}

/**
 * v6.29: Auto-uploads the 1-Battle Full-Screen DVR `.mp4` video and its frame-synced `_deep_trace.jsonl`
 * in a single multipart request to the SilphScope Cloudflare Worker (`POST /v1/dvr`), which stores both
 * in Cloudflare Storage (`recordings/<screenName>/<battleId>_video.mp4` & `_deep_trace.jsonl`).
 */
private fun buildEnrichedDvrSummaryRecord(
    summaryRecord: AiTelemetryBattleRecordV510,
    resolvedVer: String,
    safeUser: String,
    manuallyFlagged: Boolean,
    cleanNote: String
): AiTelemetryBattleRecordV510 {
    val enrichedAnomalies = if (manuallyFlagged && summaryRecord.anomalies.none { it.type == "USER_MANUAL_ISSUE_REPORT" }) {
        summaryRecord.anomalies + BattleAnomalyRecord(
            type = "USER_MANUAL_ISSUE_REPORT",
            severity = "HIGH",
            tSec = 0.0,
            actor = "user",
            species = summaryRecord.userTeamSpecs.firstOrNull()?.species.orEmpty(),
            detail = if (cleanNote.isNotEmpty()) "User-flagged DVR issue report: $cleanNote" else "User manually flagged this battle for diagnostic review."
        )
    } else {
        summaryRecord.anomalies
    }
    return summaryRecord.copy(
        appVersion = resolvedVer,
        schemaVersion = resolvedVer,
        uploaderHandle = safeUser,
        anomalies = enrichedAnomalies,
        anomalyCount = enrichedAnomalies.size,
        hasHighSeverityAnomaly = summaryRecord.hasHighSeverityAnomaly || manuallyFlagged
    )
}

private fun buildBattleDvrSummaryHeaderJsonLine(
    gson: Gson,
    appVersion: String,
    battleId: String,
    screenName: String,
    videoRepoPath: String,
    traceRepoPath: String,
    manuallyFlagged: Boolean,
    userIssueNote: String,
    uploadReason: String?,
    enrichedSummary: AiTelemetryBattleRecordV510
): String {
    val map = linkedMapOf<String, Any>(
        "recordType" to "BATTLE_DVR_SUMMARY_HEADER",
        "appVersion" to appVersion,
        "versionCode" to APP_VERSION_CODE,
        "battleId" to battleId,
        "screenName" to screenName,
        "videoRepoPath" to videoRepoPath,
        "traceRepoPath" to traceRepoPath,
        "manuallyFlagged" to manuallyFlagged,
        "userIssueNote" to userIssueNote,
        "battleSummary" to enrichedSummary
    )
    if (uploadReason != null) {
        map["uploadReason"] = uploadReason
    }
    return gson.toJson(map) + "\n"
}

internal fun OverlayService.Companion.uploadBattleDvrBundleToGitHubBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String,
    summaryRecord: AiTelemetryBattleRecordV510,
    mp4File: File,
    traceFile: File,
    deleteFilesOnSuccess: Boolean = true,
    userIssueNote: String = "",
    uploadReason: String = "",
    wasExplicitlyFlagged: Boolean = false
): Pair<Boolean, String> {
    OverlayService.isDvrUploadInFlight = true
    return try {
        if (!isDvrUploadAllowedOnCurrentNetworkStatic(prefs)) {
            return false to "📶 DVR queued for Wi-Fi (enable 'Upload Over Mobile Data' in Settings to upload on cellular)"
        }
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val cleanBattleId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val videoRepoPath = "recordings/$safeUser/${cleanBattleId}_video.mp4"
        val traceRepoPath = "recordings/$safeUser/${cleanBattleId}_deep_trace.jsonl"

        val httpClient = buildTelemetryHttpClientStatic(30L, 180L, 90L)

        // Prepend Battle Summary Header Line 0 to deep_trace.jsonl
        val resolvedDvrVer = summaryRecord.appVersion.takeIf { it.isNotBlank() && it != "5.10" } ?: APP_VERSION
        val cleanNote = userIssueNote.trim()
        val enrichedSummary = buildEnrichedDvrSummaryRecord(summaryRecord, resolvedDvrVer, safeUser, wasExplicitlyFlagged, cleanNote)
        val headerJson = buildBattleDvrSummaryHeaderJsonLine(
            gson = gson,
            appVersion = resolvedDvrVer,
            battleId = battleId,
            screenName = safeUser,
            videoRepoPath = videoRepoPath,
            traceRepoPath = traceRepoPath,
            manuallyFlagged = wasExplicitlyFlagged,
            userIssueNote = cleanNote,
            uploadReason = uploadReason,
            enrichedSummary = enrichedSummary
        )
        val traceBodyText = if (traceFile.exists()) traceFile.readText(Charsets.UTF_8) else ""
        val alreadyHasHeader = traceBodyText.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")
        val combinedTraceText = if (alreadyHasHeader) {
            if (wasExplicitlyFlagged || cleanNote.isNotEmpty()) {
                val nlIdx = traceBodyText.indexOf('\n')
                if (nlIdx >= 0) headerJson + traceBodyText.substring(nlIdx + 1) else headerJson
            } else {
                traceBodyText
            }
        } else {
            headerJson + traceBodyText
        }
        if ((!alreadyHasHeader || wasExplicitlyFlagged || cleanNote.isNotEmpty()) && traceFile.exists()) {
            try {
                traceFile.writeText(combinedTraceText, Charsets.UTF_8)
            } catch (_: Exception) {}
        }
        val frameCount = combinedTraceText.lineSequence().count {
            it.isNotBlank() && !it.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")
        }

        val userList = summaryRecord.userTeamSpecs.map { it.species }.filter { it.isNotBlank() }.joinToString(", ")
        val oppList = summaryRecord.oppTeamSpecs.map { it.species }.filter { it.isNotBlank() }.joinToString(", ")
        val matchupSummary = buildString {
            if (userList.isNotBlank()) append("$userList vs ")
            append(oppList.ifBlank { "Opponent" })
            if (summaryRecord.anomalyCount > 0) {
                append(" • ${summaryRecord.anomalyCount} anomalies")
            }
        }

        val metadataJson = gson.toJson(
            mapOf(
                "battleId" to cleanBattleId,
                "screenName" to safeUser,
                "deviceId" to devHash,
                "appVersion" to resolvedDvrVer,
                "versionCode" to APP_VERSION_CODE,
                "league" to OverlayService.stripLeagueCpSuffixStatic(summaryRecord.league),
                "result" to summaryRecord.result,
                "matchupSummary" to matchupSummary,
                "frameCount" to frameCount,
                "userIssueNote" to userIssueNote,
                "uploadReason" to uploadReason,
                "manuallyFlagged" to wasExplicitlyFlagged,
                "wasExplicitlyFlagged" to wasExplicitlyFlagged
            )
        )

        val hasVideo = mp4File.exists() && mp4File.length() > 0L
        var uploadOk = false
        var httpCode = 0
        var lastErrorMsg = ""

        for (attempt in 1..3) {
            val baseUrl = CLOUDFLARE_INGEST_BASE_URLS.getOrElse(attempt - 1) { CLOUDFLARE_TELEMETRY_WORKER_URL }
            try {
                val multipartBuilder = MultipartBody.Builder()
                    .setType(MultipartBody.FORM)
                    .addFormDataPart("metadata", metadataJson)
                    .addFormDataPart(
                        "deep_trace",
                        "${cleanBattleId}_deep_trace.jsonl",
                        combinedTraceText.toRequestBody("application/x-ndjson; charset=utf-8".toMediaTypeOrNull())
                    )
                if (hasVideo) {
                    multipartBuilder.addFormDataPart(
                        "video",
                        "${cleanBattleId}_video.mp4",
                        mp4File.asRequestBody("video/mp4".toMediaTypeOrNull())
                    )
                }
                val req = applyWorkerClientAuthHeaders(
                    Request.Builder()
                        .url("$baseUrl/v1/dvr")
                        .post(multipartBuilder.build()),
                    prefs,
                    safeUser,
                    devHash
                ).build()

                httpClient.newCall(req).execute().use { resp ->
                    httpCode = resp.code
                    uploadOk = resp.isSuccessful
                    if (!uploadOk) {
                        val errBody = try { resp.body?.string().orEmpty() } catch (_: Exception) { "" }
                        val parsedErr = try { JsonParser.parseString(errBody).asJsonObject.get("error")?.asString.orEmpty() } catch (_: Exception) { "" }
                        if (parsedErr.isNotBlank()) lastErrorMsg = parsedErr
                    }
                }
                if (uploadOk || (httpCode in 400..499 && httpCode != 404 && httpCode != 429)) {
                    break
                }
            } catch (e: Exception) {
                lastErrorMsg = e.localizedMessage ?: e.javaClass.simpleName
            }
            if (attempt < 3) {
                try { Thread.sleep(1500L * attempt) } catch (_: Exception) {}
            }
        }

        val nowMs = System.currentTimeMillis()
        if (uploadOk) {
            val prevCount = prefs.getInt(PREFS_KEY_TOTAL_DVR_UPLOADED_COUNT, 0)
            prefs.edit()
                .putLong(PREFS_KEY_LAST_DVR_UPLOAD_MS, nowMs)
                .putString(PREFS_KEY_LAST_DVR_UPLOAD_PATH, videoRepoPath)
                .putInt(PREFS_KEY_TOTAL_DVR_UPLOADED_COUNT, prevCount + 1)
                .apply()
            val prevMap = loadReplayVaultMapStatic(prefs, gson)
            val prevEntry = prevMap[cleanBattleId]
            if (prevEntry != null || wasExplicitlyFlagged) {
                prevMap[cleanBattleId] = (prevEntry ?: OverlayService.Companion.ReplayVaultEntryMeta(battleId = cleanBattleId)).copy(
                    manuallyFlagged = wasExplicitlyFlagged,
                    userIssueNote = if (wasExplicitlyFlagged) cleanNote else ""
                )
                saveReplayVaultMapStatic(prefs, gson, prevMap)
            }
            if (deleteFilesOnSuccess) {
                try { mp4File.delete() } catch (_: Exception) {}
                try { traceFile.delete() } catch (_: Exception) {}
            }
            true to "🎥 Uploaded 1-Battle Video & Deep Trace ($cleanBattleId) as @$safeUser!"
        } else if (httpCode > 0) {
            val errSuffix = if (lastErrorMsg.isNotBlank()) ": $lastErrorMsg" else ""
            false to "⚠️ 1-Battle DVR upload queued for retry (HTTP $httpCode$errSuffix)"
        } else {
            false to "⚠️ DVR upload queued for retry (${lastErrorMsg.ifBlank { "Network error" }})"
        }
    } catch (e: Exception) {
        false to "⚠️ DVR upload queued for retry: ${e.localizedMessage ?: "Network error"}"
    } finally {
        OverlayService.isDvrUploadInFlight = false
    }
}

internal fun OverlayService.Companion.prependDvrSummaryHeaderIfNeededStatic(
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String,
    summaryRecord: AiTelemetryBattleRecordV510,
    traceFile: File,
    manuallyFlagged: Boolean = false,
    userIssueNote: String = ""
) {
    if (!traceFile.exists()) return
    try {
        val text = traceFile.readText(Charsets.UTF_8)
        val alreadyHasHeader = text.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")
        val cleanNote = userIssueNote.trim()
        if (alreadyHasHeader && !manuallyFlagged && cleanNote.isEmpty()) return
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val resolvedVer = summaryRecord.appVersion.takeIf { it.isNotBlank() && it != "5.10" } ?: APP_VERSION
        val enrichedSummary = buildEnrichedDvrSummaryRecord(summaryRecord, resolvedVer, safeUser, manuallyFlagged, cleanNote)
        val headerJson = buildBattleDvrSummaryHeaderJsonLine(
            gson = gson,
            appVersion = resolvedVer,
            battleId = battleId,
            screenName = safeUser,
            videoRepoPath = "recordings/$safeUser/${cleanId}_video.mp4",
            traceRepoPath = "recordings/$safeUser/${cleanId}_deep_trace.jsonl",
            manuallyFlagged = manuallyFlagged,
            userIssueNote = cleanNote,
            uploadReason = null,
            enrichedSummary = enrichedSummary
        )
        val updatedText = if (alreadyHasHeader) {
            val nlIdx = text.indexOf('\n')
            if (nlIdx >= 0) headerJson + text.substring(nlIdx + 1) else headerJson
        } else {
            headerJson + text
        }
        traceFile.writeText(updatedText, Charsets.UTF_8)
    } catch (_: Exception) {}
}

@Volatile
private var cachedReplayVaultMapRawRef: String? = null
@Volatile
private var cachedReplayVaultMapSnapshot: Map<String, OverlayService.Companion.ReplayVaultEntryMeta> = emptyMap()

internal fun OverlayService.Companion.loadReplayVaultMapStatic(
    prefs: SharedPreferences,
    gson: Gson
): MutableMap<String, OverlayService.Companion.ReplayVaultEntryMeta> {
    val rawPref = prefs.getString(OverlayService.PREFS_KEY_REPLAY_VAULT_MAP_JSON, null)
    if (rawPref.isNullOrBlank() || rawPref == "{}") {
        cachedReplayVaultMapRawRef = rawPref
        cachedReplayVaultMapSnapshot = emptyMap()
        return LinkedHashMap()
    }
    if (rawPref === cachedReplayVaultMapRawRef) {
        return LinkedHashMap(cachedReplayVaultMapSnapshot)
    }
    val raw = rawPref.trim()
    if (raw.isEmpty()) return LinkedHashMap()
    return try {
        val type = object : TypeToken<MutableMap<String, OverlayService.Companion.ReplayVaultEntryMeta>>() {}.type
        val parsed = gson.fromJson<MutableMap<String, OverlayService.Companion.ReplayVaultEntryMeta>>(raw, type) ?: LinkedHashMap()
        cachedReplayVaultMapRawRef = rawPref
        cachedReplayVaultMapSnapshot = LinkedHashMap(parsed)
        parsed
    } catch (_: Exception) {
        LinkedHashMap()
    }
}

internal fun OverlayService.Companion.saveReplayVaultMapStatic(
    prefs: SharedPreferences,
    gson: Gson,
    map: Map<String, OverlayService.Companion.ReplayVaultEntryMeta>
) {
    val jsonStr = gson.toJson(map)
    cachedReplayVaultMapRawRef = jsonStr
    cachedReplayVaultMapSnapshot = LinkedHashMap(map)
    prefs.edit().putString(OverlayService.PREFS_KEY_REPLAY_VAULT_MAP_JSON, jsonStr).apply()
}

internal fun OverlayService.Companion.isPaidOrAlumniTierStatic(tier: String): Boolean {
    return tier == "supporter" || tier == "base" || tier == "pro" || tier == "vip"
}

internal fun OverlayService.Companion.isPaidOrAlumniTierStatic(prefs: SharedPreferences): Boolean {
    return isPaidOrAlumniTierStatic(getEffectiveReplayTierStatic(prefs))
}

internal fun OverlayService.Companion.getMaxCloudRollingDvrBattlesForTierStatic(prefs: SharedPreferences): Int {
    return when (getEffectiveReplayTierStatic(prefs)) {
        "vip" -> 150
        "pro" -> 50
        "comp" -> prefs.getInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_CLOUD, 15).coerceIn(0, 50)
        else -> 0
    }
}

internal fun OverlayService.Companion.hasCloudDvrUploadAccessStatic(prefs: SharedPreferences): Boolean {
    val tier = getEffectiveReplayTierStatic(prefs)
    return tier == "pro" || tier == "vip" || (tier == "comp" && getMaxCloudRollingDvrBattlesForTierStatic(prefs) > 0)
}

internal fun OverlayService.Companion.getMaxLocalPinnedDvrBattlesForTierStatic(prefs: SharedPreferences): Int {
    return when (getEffectiveReplayTierStatic(prefs)) {
        "vip" -> 25
        "pro" -> 10
        "supporter" -> 5
        "comp" -> prefs.getInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL_PINS, 5).coerceIn(2, 10)
        else -> 2
    }
}

internal fun OverlayService.Companion.applyServerLicenseMetadataToEditorStatic(
    editor: SharedPreferences.Editor,
    root: com.google.gson.JsonObject,
    active: Boolean,
    normTier: String,
    everPaid: Boolean
): String {
    val effTier = if (active) normTier else if (everPaid) "supporter" else "free"
    val sig = root.get("signature")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
    val licObj = root.get("license")?.takeIf { it.isJsonObject }?.asJsonObject
    val limObj = root.get("limits")?.takeIf { it.isJsonObject }?.asJsonObject ?: licObj
    val resolvedKey = licObj?.get("key")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
    val expiresAt = licObj?.get("expiresAt")?.takeIf { !it.isJsonNull }?.asString.orEmpty()

    editor
        .putString(OverlayService.PREFS_KEY_REPLAY_LICENSE_TIER, effTier)
        .putBoolean(OverlayService.PREFS_KEY_REPLAY_EVER_PAID, everPaid)
    if (sig.isNotBlank()) {
        editor.putString(OverlayService.PREFS_KEY_REPLAY_OFFLINE_SIG, sig)
    } else if (effTier == "free") {
        editor.remove(OverlayService.PREFS_KEY_REPLAY_OFFLINE_SIG)
    }
    if (expiresAt.isNotBlank()) {
        editor.putString(OverlayService.PREFS_KEY_REPLAY_EXPIRES_AT, expiresAt)
    } else if (effTier == "free") {
        editor.remove(OverlayService.PREFS_KEY_REPLAY_EXPIRES_AT)
    }
    if (resolvedKey.isNotBlank()) {
        editor.putString(OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY, encryptSecretWithKeystore(resolvedKey))
    } else if (effTier == "free") {
        editor.remove(OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY)
    }
    if (effTier == "comp" && limObj != null) {
        val cLocal = limObj.get("maxLocalBattles")?.takeIf { !it.isJsonNull }?.asInt?.coerceIn(5, 100) ?: 25
        val cPins = limObj.get("maxLocalPinnedBattles")?.takeIf { !it.isJsonNull }?.asInt?.coerceIn(2, 10)
            ?: kotlin.math.max(2, kotlin.math.min(10, (cLocal * 0.2).roundToInt()))
        val cCloud = limObj.get("maxRollingBattles")?.takeIf { !it.isJsonNull }?.asInt?.coerceIn(0, 50) ?: 15
        editor
            .putInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL, cLocal)
            .putInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL_PINS, cPins)
            .putInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_CLOUD, cCloud)
    } else if (effTier == "free") {
        editor
            .remove(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL)
            .remove(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL_PINS)
            .remove(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_CLOUD)
    }
    return effTier
}

internal fun OverlayService.Companion.getEffectiveReplayTierStatic(prefs: SharedPreferences): String {
    val rawTier = (prefs.getString(OverlayService.PREFS_KEY_REPLAY_LICENSE_TIER, "free") ?: "free").lowercase()
    val everPaid = prefs.getBoolean(OverlayService.PREFS_KEY_REPLAY_EVER_PAID, false)
    val offlineSig = prefs.getString(OverlayService.PREFS_KEY_REPLAY_OFFLINE_SIG, "")?.trim().orEmpty()
    val expiresAtStr = prefs.getString(OverlayService.PREFS_KEY_REPLAY_EXPIRES_AT, "")?.trim().orEmpty()

    // Anti-Spoofing: Only hit Keystore-encrypted unlock/session secrets when unverified paid/comp tier is claimed
    if (rawTier != "free" && !everPaid && offlineSig.isEmpty()) {
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val vaultSession = if (unlockKey.isEmpty()) getVaultSessionTokenStatic(prefs) else ""
        if (unlockKey.isEmpty() && vaultSession.isEmpty()) {
            return "free"
        }
    }

    // Check offline expiration:
    // - Comp DVR keys drop cleanly back to "free" (NEVER graduate to "supporter" / Alumni)
    // - Pro/VIP keys graduate to "supporter" (Alumni)
    if (expiresAtStr.isNotEmpty() && (rawTier == "pro" || rawTier == "vip" || rawTier == "comp")) {
        try {
            val expMs = java.time.Instant.parse(expiresAtStr).toEpochMilli()
            if (expMs < System.currentTimeMillis()) {
                return if (rawTier == "comp") "free" else "supporter"
            }
        } catch (_: Exception) {}
    }

    return when (rawTier) {
        "vip" -> "vip"
        "pro" -> "pro"
        "supporter", "base" -> "supporter"
        "comp" -> "comp"
        else -> if (everPaid) "supporter" else "free"
    }
}

internal fun OverlayService.Companion.getMaxLocalDvrBattlesForTierStatic(prefs: SharedPreferences): Int {
    return when (getEffectiveReplayTierStatic(prefs)) {
        "vip" -> prefs.getInt(OverlayService.PREFS_KEY_VIP_LOCAL_DVR_LIMIT, OverlayService.DEFAULT_VIP_LOCAL_DVR_LIMIT).coerceIn(25, 200)
        "pro" -> 50
        "supporter" -> 25
        "comp" -> prefs.getInt(OverlayService.PREFS_KEY_REPLAY_COMP_MAX_LOCAL, 25).coerceIn(5, 100)
        else -> 5
    }
}

internal fun OverlayService.Companion.getEffectiveDvrFpsForTierStatic(prefs: SharedPreferences): Int {
    if (prefs.contains(OverlayService.PREFS_KEY_VIP_DVR_FPS_MODE) &&
        prefs.getInt(OverlayService.PREFS_KEY_VIP_DVR_FPS_MODE, OverlayService.DEFAULT_VIP_DVR_FPS_MODE) != 30
    ) {
        prefs.edit().putInt(OverlayService.PREFS_KEY_VIP_DVR_FPS_MODE, 30).apply()
    }
    return if (getEffectiveReplayTierStatic(prefs) == "vip") 30 else 15
}

internal fun OverlayService.Companion.enforceLocalDvrReplaysQuotaStatic(
    filesDir: File,
    prefs: SharedPreferences,
    gson: Gson
) {
    val replaysDir = File(filesDir, "dvr_replays")
    if (!replaysDir.exists()) return
    val tier = getEffectiveReplayTierStatic(prefs)
    val maxUnpinnedLocal = getMaxLocalDvrBattlesForTierStatic(prefs)
    val maxPinnedLocal = getMaxLocalPinnedDvrBattlesForTierStatic(prefs)
    val maxLocalBytes = when (tier) {
        "vip" -> (maxUnpinnedLocal + maxPinnedLocal).toLong() * 35L * 1024L * 1024L
        "pro" -> 1800L * 1024L * 1024L
        "supporter" -> 900L * 1024L * 1024L
        "comp" -> ((maxUnpinnedLocal + maxPinnedLocal).toLong() * 30L).coerceAtLeast(240L) * 1024L * 1024L
        else -> 240L * 1024L * 1024L
    }
    val vaultMap = loadReplayVaultMapStatic(prefs, gson)

    val mp4Files = (replaysDir.listFiles { f -> f.isFile && f.name.endsWith("_video.mp4") }?.toList() ?: emptyList())
        .sortedByDescending { it.lastModified() }

    var pinnedCount = 0
    var unpinnedCount = 0
    val protectedPinnedIds = HashSet<String>()
    val keptMp4 = mutableListOf<File>()
    for (mp4 in mp4Files) {
        val cleanId = mp4.name.removeSuffix("_video.mp4")
        val meta = vaultMap[cleanId]
        val isPinnedEligible = meta?.isPinned == true && pinnedCount < maxPinnedLocal
        if (isPinnedEligible) {
            pinnedCount++
            protectedPinnedIds.add(cleanId)
            keptMp4.add(mp4)
        } else {
            unpinnedCount++
            if (unpinnedCount > maxUnpinnedLocal) {
                try { mp4.delete() } catch (_: Exception) {}
                try { File(replaysDir, "${cleanId}_deep_trace.jsonl").delete() } catch (_: Exception) {}
            } else {
                keptMp4.add(mp4)
            }
        }
    }

    var totalBytes = keptMp4.sumOf { mp4 ->
        val cleanId = mp4.name.removeSuffix("_video.mp4")
        val tr = File(replaysDir, "${cleanId}_deep_trace.jsonl")
        mp4.length() + (if (tr.exists()) tr.length() else 0L)
    }
    for (i in keptMp4.indices.reversed()) {
        if (totalBytes <= maxLocalBytes) break
        val mp4 = keptMp4[i]
        val cleanId = mp4.name.removeSuffix("_video.mp4")
        val isPinned = cleanId in protectedPinnedIds
        if (!isPinned && keptMp4.size > 1) {
            val tr = File(replaysDir, "${cleanId}_deep_trace.jsonl")
            val freed = mp4.length() + (if (tr.exists()) tr.length() else 0L)
            try { mp4.delete() } catch (_: Exception) {}
            try { tr.delete() } catch (_: Exception) {}
            totalBytes = (totalBytes - freed).coerceAtLeast(0L)
        }
    }
}

internal fun OverlayService.Companion.registerUniqueScreenNameBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    desiredScreenName: String,
    email: String = ""
): Pair<Boolean, String> {
    return try {
        val cleanName = sanitizeScreenNameStatic(desiredScreenName)
        if (cleanName.isEmpty()) {
            return false to "⚠️ Enter a valid Trainer ID (3–24 letters/numbers, not 'anonymous')."
        }
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val httpClient = buildTelemetryHttpClientStatic(12L, 20L, 15L)
        val reqBody = gson.toJson(
            mapOf(
                "screenName" to cleanName,
                "deviceHash" to devHash,
                "email" to email.trim()
            )
        ).toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/users/register-name")
                .post(reqBody),
            prefs,
            cleanName,
            devHash
        ).build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            if (!resp.isSuccessful && bodyStr.isBlank()) {
                return false to "⚠️ Registration check failed (HTTP ${resp.code})"
            }
            val root = JsonParser.parseString(bodyStr).asJsonObject
            val devToken = root.get("deviceIngestToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (devToken.isNotBlank()) {
                setDeviceIngestTokenStatic(prefs, devToken)
            }
            val available = root.get("available")?.asBoolean ?: false
            val err = root.get("error")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (!available) {
                return false to (err.ifBlank { "⚠️ '@$cleanName' is already registered by another player." })
            }
            prefs.edit()
                .putString(PREFS_KEY_USER_SCREEN_NAME, cleanName)
                .putBoolean(PREFS_KEY_IS_RANDOM_SCREEN_NAME, false)
                .putString(PREFS_KEY_SCREEN_NAME_REGISTERED_V700, cleanName)
                .apply {
                    if (email.isNotBlank()) putString(PREFS_KEY_CLAIM_EMAIL, email.trim())
                }
                .apply()

            val promoObj = root.get("seasonPromo")?.takeIf { it.isJsonObject }?.asJsonObject
            val introEligible = promoObj?.get("introPromoEligible")?.asBoolean ?: false
            val daysLeft = promoObj?.get("daysRemaining")?.asInt ?: 0
            val promoNote = if (introEligible) {
                " • 🎉 Eligible for Day 15+ First-Season Promo ($3 Pro / $5 VIP for remaining ${daysLeft}d of season)!"
            } else {
                " • Ready for Season Pass / Supporter checkout."
            }
            true to "✅ '@$cleanName' verified & locked to your device!$promoNote"
        }
    } catch (e: Exception) {
        false to "⚠️ Name check error: ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.requestEmailClaimCodeBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    claimEmail: String
): Pair<Boolean, String> {
    return try {
        val emailToUse = claimEmail.trim().lowercase()
        if (emailToUse.isEmpty() || !emailToUse.contains("@")) {
            return false to "⚠️ Enter your Checkout Email first."
        }
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val reqBody = gson.toJson(mapOf<String, Any>("email" to emailToUse))
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/license/claim/start")
                .post(reqBody),
            prefs,
            safeUser,
            devHash
        ).build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val root = try {
                if (bodyStr.isNotBlank()) JsonParser.parseString(bodyStr).asJsonObject else null
            } catch (_: Exception) {
                null
            }
            val ok = resp.isSuccessful && (root?.get("ok")?.asBoolean == true)
            if (ok) {
                prefs.edit().putString(OverlayService.PREFS_KEY_CLAIM_EMAIL, emailToUse).apply()
                val msg = root?.get("message")?.takeIf { !it.isJsonNull }?.asString
                    ?: "6-digit claim code sent! Check your email."
                true to "📧 $msg"
            } else {
                val err = root?.get("error")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
                false to "⚠️ ${err.ifBlank { "Could not send claim code (HTTP ${resp.code})" }}"
            }
        }
    } catch (e: Exception) {
        false to "⚠️ Claim code request failed: ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.confirmEmailClaimCodeBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    claimEmail: String,
    claimCode: String
): Pair<Boolean, String> {
    return try {
        val emailToUse = claimEmail.trim().lowercase()
        val codeToUse = claimCode.trim()
        if (emailToUse.isEmpty() || !emailToUse.contains("@")) {
            return false to "⚠️ Enter your Checkout Email first."
        }
        if (codeToUse.length != 6 || !codeToUse.all { it.isDigit() }) {
            return false to "⚠️ Enter the 6-digit claim code from your email."
        }
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val customUser = getRequiredScreenNameStatic(prefs)
            .takeIf { it.isNotBlank() && !isRandomDebugIdStatic(prefs) }
            .orEmpty()
            .replace(Regex("[^a-zA-Z0-9_-]"), "")
            .take(24)
        val headerUser = customUser.ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val reqMap = mutableMapOf<String, Any>(
            "email" to emailToUse,
            "code" to codeToUse,
            "deviceHash" to devHash
        )
        if (customUser.isNotEmpty()) reqMap["screenName"] = customUser
        val reqBody = gson.toJson(reqMap)
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/license/claim/confirm")
                .post(reqBody),
            prefs,
            headerUser,
            devHash
        ).build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val root = try {
                if (bodyStr.isNotBlank()) JsonParser.parseString(bodyStr).asJsonObject else null
            } catch (_: Exception) {
                null
            }
            if (!resp.isSuccessful || root?.get("ok")?.asBoolean != true) {
                val err = root?.get("error")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
                return false to "⚠️ ${err.ifBlank { "Claim verification failed (HTTP ${resp.code})" }}"
            }
            val devToken = root.get("deviceIngestToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (devToken.isNotBlank()) {
                setDeviceIngestTokenStatic(prefs, devToken)
            }
            val sessionTok = root.get("sessionToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (sessionTok.isNotBlank()) {
                setVaultSessionTokenStatic(prefs, sessionTok)
            }
            val rawTier = root.get("tier")?.asString?.lowercase() ?: "free"
            val tier = if (rawTier == "base") "supporter" else rawTier
            val active = root.get("active")?.asBoolean ?: false
            val everPaid = root.get("everPaid")?.asBoolean ?: (active && isPaidOrAlumniTierStatic(tier))
            val licObj = root.get("license")?.takeIf { it.isJsonObject }?.asJsonObject
            val resolvedKey = licObj?.get("key")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            val label = licObj?.get("label")?.takeIf { !it.isJsonNull }?.asString ?: tier.uppercase()
            val serverScreenName = root.get("screenName")?.takeIf { !it.isJsonNull }?.asString.orEmpty()

            val prevKey = getEffectiveReplayUnlockKey(prefs)
            val editor = prefs.edit()
                .putString(OverlayService.PREFS_KEY_REPLAY_LICENSE_JSON, bodyStr)
                .putLong(OverlayService.PREFS_KEY_LAST_LICENSE_BG_VERIFY_MS, System.currentTimeMillis())
                .putString(OverlayService.PREFS_KEY_CLAIM_EMAIL, emailToUse)
            val effTier = applyServerLicenseMetadataToEditorStatic(editor, root, active, tier, everPaid)
            if (resolvedKey.isNotEmpty()) {
                editor.putString(OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY, encryptSecretWithKeystore(resolvedKey))
            }
            if (serverScreenName.isNotBlank() && (getRequiredScreenNameStatic(prefs).isBlank() || isRandomDebugIdStatic(prefs))) {
                editor.putString(OverlayService.PREFS_KEY_USER_SCREEN_NAME, serverScreenName)
                editor.putBoolean(OverlayService.PREFS_KEY_IS_RANDOM_SCREEN_NAME, false)
            }
            if (resolvedKey.isNotEmpty() && resolvedKey != prevKey) {
                editor.putLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, System.currentTimeMillis())
            }
            editor.apply()

            val finalUser = serverScreenName.ifBlank { customUser.ifBlank { headerUser } }
            if (active && effTier != "free" && hasCloudDvrUploadAccessStatic(prefs)) {
                syncCloudReplayListBlocking(prefs, gson)
            }
            true to "✅ Active Tier: $label (@$finalUser • 📴 Offline-Ready)"
        }
    } catch (e: Exception) {
        false to "⚠️ Claim verification failed: ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.verifyReplayUnlockKeyBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    inputKey: String = "",
    claimEmail: String = "",
    claimCode: String = ""
): Pair<Boolean, String> {
    val trimmedCode = claimCode.trim()
    if (inputKey.trim().isEmpty() && trimmedCode.isNotEmpty()) {
        val emailFallback = claimEmail.trim().ifEmpty {
            prefs.getString(OverlayService.PREFS_KEY_CLAIM_EMAIL, "")?.trim().orEmpty()
        }
        return confirmEmailClaimCodeBlocking(prefs, gson, emailFallback, trimmedCode)
    }
    return try {
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val keyToUse = inputKey.trim().ifEmpty {
            getEffectiveReplayUnlockKey(prefs)
        }
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val emailToUse = claimEmail.trim().ifEmpty {
            prefs.getString(OverlayService.PREFS_KEY_CLAIM_EMAIL, "")?.trim().orEmpty()
        }
        val reqMap = mutableMapOf<String, Any>(
            "unlockKey" to keyToUse,
            "deviceHash" to devHash
        )
        if (emailToUse.isNotEmpty()) reqMap["claimEmail"] = emailToUse
        val reqBody = gson.toJson(reqMap)
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val reqBuilder = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/license/verify")
                .post(reqBody)
                .header("X-SilphScope-Unlock-Key", keyToUse),
            prefs,
            safeUser,
            devHash
        )
        if (emailToUse.isNotEmpty()) reqBuilder.header("X-Claim-Email", emailToUse)
        val req = reqBuilder.build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                return false to "Verification failed (HTTP ${resp.code})"
            }
            val root = JsonParser.parseString(bodyStr).asJsonObject
            val devToken = root.get("deviceIngestToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (devToken.isNotBlank()) {
                setDeviceIngestTokenStatic(prefs, devToken)
            }
            val rawTier = root.get("tier")?.asString?.lowercase() ?: "free"
            val tier = if (rawTier == "base") "supporter" else rawTier
            val active = root.get("active")?.asBoolean ?: false
            val everPaid = root.get("everPaid")?.asBoolean ?: (active && isPaidOrAlumniTierStatic(tier))
            val err = root.get("error")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            val licObj = root.get("license")?.takeIf { it.isJsonObject }?.asJsonObject
            val resolvedKey = licObj?.get("key")?.takeIf { !it.isJsonNull }?.asString?.ifBlank { keyToUse } ?: keyToUse
            val label = licObj?.get("label")?.takeIf { !it.isJsonNull }?.asString ?: tier.uppercase()

            val prevKey = getEffectiveReplayUnlockKey(prefs)
            val newKeyVal = if (active) resolvedKey else ""
            val editor = prefs.edit()
                .putString(OverlayService.PREFS_KEY_REPLAY_LICENSE_JSON, bodyStr)
                .putLong(OverlayService.PREFS_KEY_LAST_LICENSE_BG_VERIFY_MS, System.currentTimeMillis())
            val effTier = applyServerLicenseMetadataToEditorStatic(editor, root, active, tier, everPaid)
            if (newKeyVal.isNotEmpty()) {
                editor.putString(OverlayService.PREFS_KEY_REPLAY_UNLOCK_KEY, encryptSecretWithKeystore(newKeyVal))
            }
            if (emailToUse.isNotEmpty()) {
                editor.putString(OverlayService.PREFS_KEY_CLAIM_EMAIL, emailToUse)
            }
            if (newKeyVal.isNotEmpty() && newKeyVal != prevKey) {
                editor.putLong(PREFS_KEY_USER_SETTINGS_UPDATED_AT, System.currentTimeMillis())
            }
            editor.apply()

            if (active && effTier != "free") {
                if (hasCloudDvrUploadAccessStatic(prefs)) {
                    syncCloudReplayListBlocking(prefs, gson)
                }
                val hasVaultSess = getVaultSessionTokenStatic(prefs).isNotBlank()
                val syncNote = if (hasVaultSess) " • ☁️ Cloudflare Vault" else " • 📴 Offline-Ready"
                true to "✅ Active Tier: $label (@$safeUser$syncNote)"
            } else if (err.isNotBlank()) {
                false to "⚠️ $err"
            } else {
                true to "ℹ️ Free Tier active (5 Local Replays + 2 ⭐ Local Pins • GL/ML 1-Team Anti-Meta)"
            }
        }
    } catch (e: Exception) {
        val cachedTier = getEffectiveReplayTierStatic(prefs)
        if (cachedTier != "free") {
            true to "📴 Offline Mode — Cached ${cachedTier.uppercase()} tier active"
        } else {
            false to "⚠️ License check failed: ${e.localizedMessage ?: "Network error"}"
        }
    }
}

internal fun OverlayService.Companion.setOrLoginVaultPasswordBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    passwordInput: String,
    isSettingNewPassword: Boolean,
    currentPassword: String = "",
    targetScreenName: String = ""
): Pair<Boolean, String> {
    return try {
        val cleanPw = passwordInput.trim()
        if (isSettingNewPassword && (cleanPw.length < 8 || cleanPw.length > 128)) {
            return false to "⚠️ Vault Password must be between 8 and 128 characters."
        }
        if (!isSettingNewPassword && cleanPw.isEmpty()) {
            return false to "⚠️ Enter your Vault Password to sign in."
        }

        val devHash = getDeviceTelemetryHashStatic(prefs)
        val prevUser = sanitizeScreenNameStatic(getRequiredScreenNameStatic(prefs))
        val desiredUser = if (targetScreenName.isNotBlank()) {
            sanitizeScreenNameStatic(targetScreenName)
        } else {
            prevUser
        }
        if (!isValidScreenNameStatic(desiredUser)) {
            return false to "⚠️ Choose a custom Trainer ID (3–24 letters/numbers) first."
        }

        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val vaultSession = getVaultSessionTokenStatic(prefs)
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)

        val endpoint = if (isSettingNewPassword) "/v1/auth/set-password" else "/v1/auth/login"
        val reqMap = mutableMapOf<String, Any>(
            "screenName" to desiredUser,
            "deviceHash" to devHash
        )
        if (unlockKey.isNotBlank()) reqMap["unlockKey"] = unlockKey
        if (vaultSession.isNotBlank()) reqMap["sessionToken"] = vaultSession
        if (isSettingNewPassword) {
            reqMap["newPassword"] = cleanPw
            if (currentPassword.isNotBlank()) {
                reqMap["currentPassword"] = currentPassword.trim()
            }
        } else {
            reqMap["password"] = cleanPw
        }

        val reqBody = gson.toJson(reqMap)
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val reqBuilder = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL$endpoint")
                .post(reqBody),
            prefs,
            desiredUser,
            devHash
        )
        if (unlockKey.isNotBlank()) {
            reqBuilder.header("X-SilphScope-Unlock-Key", unlockKey)
        }
        val req = reqBuilder.build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val root = try { JsonParser.parseString(bodyStr).asJsonObject } catch (_: Exception) { null }
            val ok = resp.isSuccessful && (root?.get("ok")?.asBoolean == true)
            if (!ok) {
                val err = root?.get("error")?.takeIf { !it.isJsonNull }?.asString ?: "HTTP ${resp.code}"
                return false to "⚠️ $err"
            }

            val resolvedName = root?.get("screenName")?.takeIf { !it.isJsonNull }?.asString
                ?.let { sanitizeScreenNameStatic(it) }
                ?.takeIf { isValidScreenNameStatic(it) }
                ?: desiredUser
            val sessionTok = root?.get("sessionToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (sessionTok.isNotBlank()) {
                setVaultSessionTokenStatic(prefs, sessionTok)
            }

            val editor = prefs.edit()
                .putBoolean(OverlayService.PREFS_KEY_VAULT_HAS_PASSWORD, true)
                .putBoolean(OverlayService.PREFS_KEY_VAULT_REQUIRES_PASSWORD, false)
                .putLong(OverlayService.PREFS_KEY_VAULT_PW_PROMPT_SNOOZED_UNTIL, 0L)

            if (!resolvedName.equals(prevUser, ignoreCase = true)) {
                editor
                    .putString(PREFS_KEY_USER_SCREEN_NAME, resolvedName)
                    .putBoolean(OverlayService.PREFS_KEY_IS_RANDOM_SCREEN_NAME, OverlayService.isRandomScreenNameFormatStatic(resolvedName))
                    .putLong(OverlayService.PREFS_KEY_CLOUD_SYNC_CURSOR_MS, 0L)
                    .putLong(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_MS, 0L)
                    .putLong(OverlayService.PREFS_KEY_CLOUD_LAST_PUSHED_SETTINGS_MS, 0L)
                    .remove(OverlayService.PREFS_KEY_CLOUD_TEAM_BASELINES_V794)
            }

            if (!isSettingNewPassword && root != null) {
                val rawTier = root.get("tier")?.asString?.lowercase() ?: "free"
                val tier = if (rawTier == "base") "supporter" else rawTier
                val active = root.get("active")?.asBoolean ?: false
                val everPaid = root.get("everPaid")?.asBoolean ?: (active && isPaidOrAlumniTierStatic(tier))
                val effTier = applyServerLicenseMetadataToEditorStatic(editor, root, active, tier, everPaid)
                editor.apply()
                return true to "✅ Signed in to @$resolvedName Cloud Vault (${effTier.uppercase()})!"
            }

            editor.apply()
            true to "🔐 Vault Password saved for @$resolvedName! Your Cloud Sync Vault is now locked & ready across devices and the Web Simulator."
        }
    } catch (e: Exception) {
        false to "⚠️ ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.updateVaultVisibilitySettingBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    publicVisibility: String
): Pair<Boolean, String> {
    return try {
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val reqMap = mutableMapOf<String, Any>(
            "publicVisibility" to publicVisibility,
            "unlockKey" to unlockKey,
            "deviceHash" to devHash
        )
        val reqBody = gson.toJson(reqMap)
            .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/settings")
                .post(reqBody)
                .header("X-SilphScope-Unlock-Key", unlockKey),
            prefs,
            safeUser,
            devHash
        ).build()
        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val root = try { JsonParser.parseString(bodyStr).asJsonObject } catch (_: Exception) { null }
            val ok = resp.isSuccessful && (root?.get("ok")?.asBoolean == true)
            if (!ok) {
                val err = root?.get("error")?.takeIf { !it.isJsonNull }?.asString ?: "HTTP ${resp.code}"
                return false to "⚠️ $err"
            }
            prefs.edit().putString("gbl_vault_public_visibility_v701", publicVisibility).apply()
            true to "✅ Updated @$safeUser's DVR Vault visibility to: $publicVisibility"
        }
    } catch (e: Exception) {
        false to "⚠️ ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.syncCloudReplayListBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    forceFullPull: Boolean = false
): Pair<Boolean, String> {
    return try {
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val existingMap = loadReplayVaultMapStatic(prefs, gson)
        val savedReplayUser = prefs.getString(OverlayService.PREFS_KEY_REPLAY_LIST_SYNC_USER, "") ?: ""
        val savedReplayCursorMs = if (!forceFullPull &&
            savedReplayUser.equals(safeUser, ignoreCase = true) &&
            existingMap.isNotEmpty()
        ) {
            prefs.getLong(OverlayService.PREFS_KEY_REPLAY_LIST_SYNC_CURSOR_MS, 0L)
        } else {
            0L
        }
        val listUrl = if (savedReplayCursorMs > 0L) {
            "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/list?since=$savedReplayCursorMs&delta=1"
        } else {
            "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/list"
        }
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url(listUrl)
                .get()
                .header("X-SilphScope-Unlock-Key", unlockKey),
            prefs,
            safeUser,
            devHash
        ).build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                return false to "HTTP ${resp.code}"
            }
            val root = JsonParser.parseString(bodyStr).asJsonObject
            val devToken = root.get("deviceIngestToken")?.takeIf { !it.isJsonNull }?.asString.orEmpty()
            if (devToken.isNotBlank()) {
                setDeviceIngestTokenStatic(prefs, devToken)
            }
            val tier = root.get("tier")?.asString?.lowercase() ?: "free"
            val active = root.get("active")?.asBoolean ?: false
            val updatedAtMs = root.get("updatedAtMs")?.takeIf { !it.isJsonNull }?.asLong ?: 0L
            val metaEditor = prefs.edit()
                .putString(OverlayService.PREFS_KEY_REPLAY_LIST_SYNC_USER, safeUser)
            if (updatedAtMs > 0L) {
                metaEditor.putLong(OverlayService.PREFS_KEY_REPLAY_LIST_SYNC_CURSOR_MS, updatedAtMs)
            }
            if (active) {
                metaEditor.putString(OverlayService.PREFS_KEY_REPLAY_LICENSE_TIER, tier)
                if (isPaidOrAlumniTierStatic(tier)) {
                    metaEditor.putBoolean(OverlayService.PREFS_KEY_REPLAY_EVER_PAID, true)
                }
            }
            metaEditor.apply()

            if (root.get("unchanged")?.takeIf { !it.isJsonNull }?.asBoolean == true) {
                return true to "Cloud replays up to date (${existingMap.size} cached)"
            }

            val isDelta = root.get("delta")?.takeIf { !it.isJsonNull }?.asBoolean == true
            val map = if (isDelta) existingMap else LinkedHashMap()

            if (isDelta) {
                root.getAsJsonArray("deletedBattleIds")?.forEach { el ->
                    val bId = el?.takeIf { !it.isJsonNull }?.asString.orEmpty()
                    if (bId.isNotBlank()) map.remove(bId)
                }
                val activeShares = root.getAsJsonArray("activeShareIds")?.mapNotNull { el ->
                    el?.takeIf { !it.isJsonNull }?.asString?.takeIf { it.isNotBlank() }
                }?.toSet()
                if (activeShares != null) {
                    val toRemove = map.entries.filter { (_, v) -> v.shareId.isNotBlank() && v.shareId !in activeShares }.map { it.key }
                    for (k in toRemove) map.remove(k)
                }
            }

            val itemsArr = (if (isDelta) root.getAsJsonArray("upsertedItems") else root.getAsJsonArray("items")) ?: JsonArray()
            for (el in itemsArr) {
                if (!el.isJsonObject) continue
                val obj = el.asJsonObject
                val bId = obj.get("battleId")?.asString.orEmpty()
                val sId = obj.get("shareId")?.asString.orEmpty()
                if (bId.isBlank() || sId.isBlank()) continue
                val issueNoteStr = obj.get("userIssueNote")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
                val isFlaggedBool = (obj.get("manuallyFlagged")?.takeIf { !it.isJsonNull }?.asBoolean ?: false) || issueNoteStr.isNotEmpty()
                val rawShareUrl = obj.get("shareUrl")?.asString ?: "$CLOUDFLARE_TELEMETRY_WORKER_URL/watch/$sId"
                val finalShareUrl = if (rawShareUrl.contains("lg=")) rawShareUrl else if (rawShareUrl.contains("?")) "$rawShareUrl&lg=between_lead" else "$rawShareUrl?lg=between_lead"
                map[bId] = OverlayService.Companion.ReplayVaultEntryMeta(
                    battleId = bId,
                    shareId = sId,
                    shareUrl = finalShareUrl,
                    videoStreamUrl = obj.get("videoStreamUrl")?.asString ?: "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/stream/$sId/video.mp4",
                    traceStreamUrl = obj.get("traceStreamUrl")?.asString ?: "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/stream/$sId/trace.jsonl",
                    isPinned = obj.get("isPinned")?.asBoolean ?: false,
                    isPublic = obj.get("isPublic")?.asBoolean ?: false,
                    hideNames = obj.get("hideNames")?.asBoolean ?: false,
                    manuallyFlagged = isFlaggedBool,
                    userIssueNote = issueNoteStr,
                    uploadedAtMs = System.currentTimeMillis()
                )
            }
            saveReplayVaultMapStatic(prefs, gson, map)
            true to if (isDelta) {
                "Delta synced +${itemsArr.size()} cloud replays (${map.size} total)"
            } else {
                "Synced ${itemsArr.size()} cloud replays"
            }
        }
    } catch (e: Exception) {
        false to (e.localizedMessage ?: "Sync error")
    }
}

internal fun OverlayService.Companion.uploadBattleReplayToR2VaultIfUnlockedBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String,
    summaryRecord: AiTelemetryBattleRecordV510?,
    mp4File: File,
    traceFile: File,
    isPinned: Boolean = false
): Triple<Boolean, String, OverlayService.Companion.ReplayVaultEntryMeta?> {
    return try {
        val tier = getEffectiveReplayTierStatic(prefs)
        if (!hasCloudDvrUploadAccessStatic(prefs)) {
            val denyMsg = when (tier) {
                "supporter" -> "Supporter tier (25 local replays + 5 ⭐ local pins + 365d pinned cloud retention)"
                "comp" -> "Comp DVR tier (local-only buffer; cloud upload disabled for this key)"
                else -> "Free tier (5 local replays + 2 ⭐ local pins)"
            }
            return Triple(false, denyMsg, null)
        }
        if (!isDvrUploadAllowedOnCurrentNetworkStatic(prefs)) {
            return Triple(false, "📶 DVR saved locally (Wi-Fi Only mode — enable Mobile Data Upload in Settings to upload on cellular)", null)
        }
        if (!mp4File.exists() || mp4File.length() <= 0L) {
            return Triple(false, "Local MP4 file not found", null)
        }
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val cleanBattleId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val traceText = if (traceFile.exists()) traceFile.readText(Charsets.UTF_8) else ""
        val frameCount = traceText.lineSequence().count {
            it.isNotBlank() && !it.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")
        }

        val userList = summaryRecord?.userTeamSpecs?.map { it.species }?.filter { it.isNotBlank() }?.joinToString(", ").orEmpty()
        val oppList = summaryRecord?.oppTeamSpecs?.map { it.species }?.filter { it.isNotBlank() }?.joinToString(", ").orEmpty()
        val matchupSummary = buildString {
            if (userList.isNotBlank()) append("$userList vs ")
            append(oppList.ifBlank { "Opponent" })
        }

        val metadataJson = gson.toJson(
            mapOf(
                "battleId" to cleanBattleId,
                "screenName" to safeUser,
                "deviceId" to devHash,
                "deviceHash" to devHash,
                "unlockKey" to unlockKey,
                "appVersion" to APP_VERSION,
                "versionCode" to APP_VERSION_CODE,
                "league" to OverlayService.stripLeagueCpSuffixStatic(summaryRecord?.league ?: "GBL"),
                "result" to (summaryRecord?.result ?: "BATTLE"),
                "matchupSummary" to matchupSummary,
                "frameCount" to frameCount,
                "isPinned" to isPinned
            )
        )

        val httpClient = buildTelemetryHttpClientStatic(30L, 180L, 90L)
        var lastCode = 0
        var lastErr = ""
        for (attempt in 1..3) {
            val baseUrl = CLOUDFLARE_INGEST_BASE_URLS.getOrElse(attempt - 1) { CLOUDFLARE_TELEMETRY_WORKER_URL }
            try {
                val multipart = MultipartBody.Builder()
                    .setType(MultipartBody.FORM)
                    .addFormDataPart("metadata", metadataJson)
                    .addFormDataPart(
                        "video",
                        "${cleanBattleId}_video.mp4",
                        mp4File.asRequestBody("video/mp4".toMediaTypeOrNull())
                    )
                    .apply {
                        if (traceText.isNotBlank()) {
                            addFormDataPart(
                                "deep_trace",
                                "${cleanBattleId}_deep_trace.jsonl",
                                traceText.toRequestBody("application/x-ndjson; charset=utf-8".toMediaTypeOrNull())
                            )
                        }
                    }
                    .build()

                val vaultSession = getVaultSessionTokenStatic(prefs)
                val req = applyWorkerClientAuthHeaders(
                    Request.Builder()
                        .url("$baseUrl/v1/replays/upload")
                        .post(multipart)
                        .header("X-SilphScope-Unlock-Key", unlockKey)
                        .apply {
                            if (vaultSession.isNotBlank()) header("X-Vault-Session", vaultSession)
                        },
                    prefs,
                    safeUser,
                    devHash
                ).build()

                httpClient.newCall(req).execute().use { resp ->
                    lastCode = resp.code
                    val bodyStr = resp.body?.string().orEmpty()
                    if (resp.isSuccessful) {
                        val root = JsonParser.parseString(bodyStr).asJsonObject
                        val shareId = root.get("shareId")?.asString.orEmpty()
                        val rawShareUrl = root.get("shareUrl")?.asString ?: "${OverlayService.CLOUDFLARE_DVR_VAULT_URL}/watch/$shareId"
                        val shareUrl = if (rawShareUrl.contains("lg=")) rawShareUrl else if (rawShareUrl.contains("?")) "$rawShareUrl&lg=between_lead" else "$rawShareUrl?lg=between_lead"
                        val map = loadReplayVaultMapStatic(prefs, gson)
                        val prevEntry = map[cleanBattleId]
                        val entry = OverlayService.Companion.ReplayVaultEntryMeta(
                            battleId = cleanBattleId,
                            shareId = shareId,
                            shareUrl = shareUrl,
                            videoStreamUrl = "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/stream/$shareId/video.mp4",
                            traceStreamUrl = "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/stream/$shareId/trace.jsonl",
                            isPinned = root.get("isPinned")?.asBoolean ?: isPinned,
                            isPublic = root.get("isPublic")?.asBoolean ?: false,
                            hideNames = false,
                            manuallyFlagged = prevEntry?.manuallyFlagged ?: false,
                            userIssueNote = prevEntry?.userIssueNote.orEmpty(),
                            uploadedAtMs = System.currentTimeMillis()
                        )
                        map[cleanBattleId] = entry
                        saveReplayVaultMapStatic(prefs, gson, map)
                        return Triple(true, "☁️ Saved to Cloud Replay Vault ($cleanBattleId)", entry)
                    } else {
                        val parsedErr = try { JsonParser.parseString(bodyStr).asJsonObject.get("error")?.asString.orEmpty() } catch (_: Exception) { "" }
                        if (parsedErr.isNotBlank()) lastErr = parsedErr
                    }
                }
                if (lastCode in 400..499 && lastCode != 404 && lastCode != 429) {
                    break
                }
            } catch (e: Exception) {
                lastErr = e.localizedMessage ?: e.javaClass.simpleName
            }
            if (attempt < 3) {
                try { Thread.sleep(1500L * attempt) } catch (_: Exception) {}
            }
        }
        val detail = if (lastCode > 0) {
            if (lastErr.isNotBlank()) "HTTP $lastCode: $lastErr" else "HTTP $lastCode"
        } else {
            lastErr.ifBlank { "Network error" }
        }
        Triple(false, "⚠️ Cloud Replay Vault upload failed ($detail)", null)
    } catch (e: Exception) {
        Triple(false, "⚠️ Vault upload error: ${e.localizedMessage ?: "Network error"}", null)
    }
}

internal fun OverlayService.Companion.retryUnuploadedLocalDvrReplaysBlocking(
    filesDir: File,
    prefs: SharedPreferences,
    gson: Gson,
    battleLogs: List<BattleLogEntry> = emptyList()
): Int {
    if (!OverlayService.hasCloudDvrUploadAccessStatic(prefs)) return 0
    if (!isDvrUploadAllowedOnCurrentNetworkStatic(prefs)) return 0
    val replaysDir = File(filesDir, "dvr_replays")
    if (!replaysDir.exists()) return 0
    val mp4Files = (replaysDir.listFiles() ?: emptyArray())
        .filter { f -> f.isFile && f.name.endsWith("_video.mp4") && f.length() > 0L }
        .sortedBy { it.lastModified() }
    if (mp4Files.isEmpty()) return 0

    val vaultMap = loadReplayVaultMapStatic(prefs, gson)
    val battleLogsById = battleLogs.associateBy {
        it.id.replace(Regex("[^a-zA-Z0-9_-]"), "")
    }

    var uploaded = 0
    for (mp4File in mp4Files) {
        val cleanId = mp4File.name.removeSuffix("_video.mp4")
        val existing = vaultMap[cleanId]
        if (existing != null && existing.shareId.isNotBlank()) continue
        val traceFile = File(replaysDir, "${cleanId}_deep_trace.jsonl")
        var summaryRecord: AiTelemetryBattleRecordV510? = null
        if (traceFile.exists()) {
            try {
                val firstLine = traceFile.bufferedReader(Charsets.UTF_8).use { it.readLine() }.orEmpty()
                if (firstLine.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")) {
                    val obj = JsonParser.parseString(firstLine).asJsonObject
                    if (obj.has("battleSummary") && obj.get("battleSummary").isJsonObject) {
                        summaryRecord = gson.fromJson(obj.get("battleSummary"), AiTelemetryBattleRecordV510::class.java)
                    }
                }
            } catch (_: Exception) {}
        }
        if (summaryRecord == null) {
            val logEntry = battleLogsById[cleanId]
            if (logEntry != null) {
                summaryRecord = AiTelemetryBattleRecordV510(
                    schemaVersion = APP_VERSION,
                    battleId = cleanId,
                    timestampMs = logEntry.timestampMs,
                    appVersion = APP_VERSION,
                    league = logEntry.league,
                    result = logEntry.result,
                    teamName = logEntry.userTeamName,
                    userTeamSpecs = logEntry.userPokemon.filter { it.isNotBlank() }
                        .mapIndexed { idx, sp -> AiTelemetrySlotSpec(slotIndex = idx, species = sp) },
                    oppTeamSpecs = logEntry.opponents.filter { it.isNotBlank() }
                        .mapIndexed { idx, sp -> AiTelemetryOppSlotSpec(slotIndex = idx, species = sp) }
                )
            }
        }
        val (ok, _, _) = uploadBattleReplayToR2VaultIfUnlockedBlocking(
            prefs = prefs,
            gson = gson,
            battleId = cleanId,
            summaryRecord = summaryRecord,
            mp4File = mp4File,
            traceFile = traceFile
        )
        if (ok) uploaded++
    }
    return uploaded
}

internal fun OverlayService.Companion.togglePinOrPrivacyReplayBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String,
    isPinned: Boolean? = null,
    isPublic: Boolean? = null,
    hideNames: Boolean? = null,
    filesDir: File? = null
): Pair<Boolean, String> {
    val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
    val tier = getEffectiveReplayTierStatic(prefs)
    val maxLocalPins = getMaxLocalPinnedDvrBattlesForTierStatic(prefs)
    val map = loadReplayVaultMapStatic(prefs, gson)
    val existing = map[cleanId] ?: OverlayService.Companion.ReplayVaultEntryMeta(battleId = cleanId)
    if (isPinned == true && !existing.isPinned) {
        val replaysDir = filesDir?.let { File(it, "dvr_replays") }
        val localFilesPresent = replaysDir?.exists() == true
        val currentLocalPins = map.entries.count { (id, v) ->
            v.isPinned && id != cleanId &&
                (!localFilesPresent || File(replaysDir!!, "${id}_video.mp4").exists() || v.shareId.isBlank())
        }
        if (currentLocalPins >= maxLocalPins && (existing.shareId.isBlank() || tier == "free" || tier == "comp" || tier == "supporter")) {
            return false to "⭐ Local pin limit reached ($maxLocalPins max on your tier). Unstar an older replay or upgrade!"
        }
    }
    val nextPinned = isPinned ?: existing.isPinned
    val nextPublic = isPublic ?: existing.isPublic
    val nextHide = hideNames ?: existing.hideNames
    map[cleanId] = existing.copy(isPinned = nextPinned, isPublic = nextPublic, hideNames = nextHide)
    saveReplayVaultMapStatic(prefs, gson, map)

    if (existing.shareId.isBlank()) {
        return true to when {
            isPinned != null -> if (nextPinned) "⭐ Starred locally ($maxLocalPins max)" else "☆ Unstarred locally"
            isPublic != null -> if (nextPublic) "🌐 Marked Public locally" else "🔒 Marked Private locally"
            else -> "Updated locally"
        }
    }

    if (tier == "comp" && isPinned != null && isPublic == null && hideNames == null) {
        return true to if (nextPinned) {
            "⭐ Starred locally ($maxLocalPins max — Cloud starring requires Pro/VIP)"
        } else {
            "☆ Unstarred locally"
        }
    }

    return try {
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        val payload = mutableMapOf<String, Any>(
            "battleId" to cleanId,
            "shareId" to existing.shareId,
            "unlockKey" to unlockKey
        )
        if (isPinned != null && tier != "comp") payload["isPinned"] = isPinned
        if (isPublic != null) payload["isPublic"] = isPublic
        if (hideNames != null) payload["hideNames"] = hideNames

        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/pin")
                .post(gson.toJson(payload).toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull()))
                .header("X-SilphScope-Unlock-Key", unlockKey),
            prefs,
            safeUser,
            devHash
        ).build()

        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                val errObj = try { JsonParser.parseString(bodyStr).asJsonObject.get("error")?.asString } catch (_: Exception) { null }
                return false to "⚠️ ${errObj ?: "HTTP ${resp.code}"}"
            }
            true to when {
                isPinned != null -> if (nextPinned) "⭐ Starred in Cloud Replay Vault!" else "☆ Unstarred in Cloud Replay Vault"
                isPublic != null -> if (nextPublic) "🌐 Video set to Public in Cloud Vault!" else "🔒 Video set to Private in Cloud Vault"
                else -> if (nextHide) "🕵️ Trainer Names Hidden on Share Link" else "👤 Trainer Names Visible on Share Link"
            }
        }
    } catch (e: Exception) {
        false to "⚠️ ${e.localizedMessage ?: "Network error"}"
    }
}

internal fun OverlayService.Companion.deleteBattleDvrRecordingStatic(
    filesDir: File,
    cacheDir: File,
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String
) {
    val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
    if (cleanId.isBlank()) return
    try {
        val replaysDir = File(filesDir, "dvr_replays")
        File(replaysDir, "${cleanId}_video.mp4").delete()
        File(replaysDir, "${cleanId}_deep_trace.jsonl").delete()
        File(cacheDir, "${cleanId}_video.mp4").delete()
        File(cacheDir, "${cleanId}_deep_trace.jsonl").delete()
    } catch (_: Exception) {}
    try {
        val pendingQueue = loadPendingAiTelemetryLogsStatic(prefs, gson).toMutableList()
        val pIdx = pendingQueue.indexOfFirst { it.battleId == cleanId }
        if (pIdx >= 0) {
            pendingQueue[pIdx] = pendingQueue[pIdx].copy(dvrVideoPath = null, dvrDeepTracePath = null)
            savePendingAiTelemetryLogsStatic(prefs, gson, pendingQueue)
        }
    } catch (_: Exception) {}
}

internal fun OverlayService.Companion.submitManualDvrIssueReportBlocking(
    filesDir: File,
    cacheDir: File,
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String,
    league: String = "Great League",
    result: String = "UNKNOWN",
    userTeamNames: List<String> = emptyList(),
    oppTeamNames: List<String> = emptyList(),
    userIssueNote: String = ""
): Pair<Boolean, String> {
    val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
    val replaysDir = File(filesDir, "dvr_replays")
    var mp4File = File(replaysDir, "${cleanId}_video.mp4")
    var traceFile = File(replaysDir, "${cleanId}_deep_trace.jsonl")

    // If not in local ring buffer anymore, check if it's in Cloud R2 Vault and download to temp files
    if (!mp4File.exists()) {
        val vaultMeta = loadReplayVaultMapStatic(prefs, gson)[cleanId]
        if (vaultMeta != null && vaultMeta.videoStreamUrl.isNotBlank()) {
            try {
                val httpClient = buildTelemetryHttpClientStatic(20L, 90L, 60L)
                val tmpMp4 = File(cacheDir, "issue_${cleanId}_video.mp4")
                val tmpTrace = File(cacheDir, "issue_${cleanId}_deep_trace.jsonl")
                httpClient.newCall(Request.Builder().url(vaultMeta.videoStreamUrl).get().build()).execute().use { r ->
                    if (r.isSuccessful) {
                        r.body?.byteStream()?.use { input ->
                            tmpMp4.outputStream().use { out -> input.copyTo(out) }
                        }
                    }
                }
                if (vaultMeta.traceStreamUrl.isNotBlank()) {
                    httpClient.newCall(Request.Builder().url(vaultMeta.traceStreamUrl).get().build()).execute().use { r ->
                        if (r.isSuccessful) {
                            tmpTrace.writeText(r.body?.string().orEmpty(), Charsets.UTF_8)
                        }
                    }
                }
                if (tmpMp4.exists() && tmpMp4.length() > 0L) {
                    mp4File = tmpMp4
                    traceFile = tmpTrace
                }
            } catch (_: Exception) {}
        }
    }

    if (!mp4File.exists() && !traceFile.exists()) {
        return false to "⚠️ No DVR video or trace found for this battle."
    }

    val devHash = getDeviceTelemetryHashStatic(prefs)
    val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
        .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)

    val pendingLogs = loadPendingAiTelemetryLogsStatic(prefs, gson)
    var existingSummary = pendingLogs.firstOrNull {
        it.battleId.replace(Regex("[^a-zA-Z0-9_-]"), "") == cleanId
    }
    if (existingSummary == null && traceFile.exists()) {
        try {
            val firstLine = traceFile.bufferedReader(Charsets.UTF_8).use { it.readLine() }.orEmpty()
            if (firstLine.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")) {
                val obj = JsonParser.parseString(firstLine).asJsonObject
                if (obj.has("battleSummary") && obj.get("battleSummary").isJsonObject) {
                    existingSummary = gson.fromJson(obj.get("battleSummary"), AiTelemetryBattleRecordV510::class.java)
                }
            }
        } catch (_: Exception) {}
    }

    val summaryRecord = existingSummary?.copy(
        schemaVersion = APP_VERSION,
        appVersion = APP_VERSION,
        uploaderHandle = safeUser,
        deviceHash = devHash,
        league = league.ifBlank { existingSummary.league },
        result = if (result != "UNKNOWN" && result.isNotBlank()) result else existingSummary.result,
        userTeamSpecs = if (existingSummary.userTeamSpecs.isNotEmpty()) existingSummary.userTeamSpecs else userTeamNames.mapIndexed { idx, s -> AiTelemetrySlotSpec(slotIndex = idx, species = s) },
        oppTeamSpecs = if (existingSummary.oppTeamSpecs.isNotEmpty()) existingSummary.oppTeamSpecs else oppTeamNames.mapIndexed { idx, s -> AiTelemetryOppSlotSpec(slotIndex = idx, species = s) },
        dvrVideoPath = "recordings/$safeUser/${cleanId}_video.mp4",
        dvrDeepTracePath = "recordings/$safeUser/${cleanId}_deep_trace.jsonl"
    ) ?: AiTelemetryBattleRecordV510(
        schemaVersion = APP_VERSION,
        battleId = cleanId,
        timestampMs = System.currentTimeMillis(),
        appVersion = APP_VERSION,
        uploaderHandle = safeUser,
        deviceHash = devHash,
        league = league,
        teamName = "Manual Issue Report",
        result = result,
        settingsProfileSignature = computeDebounceSettingsProfileSignatureStatic(prefs),
        userTeamSpecs = userTeamNames.mapIndexed { idx, s -> AiTelemetrySlotSpec(slotIndex = idx, species = s) },
        oppTeamSpecs = oppTeamNames.mapIndexed { idx, s -> AiTelemetryOppSlotSpec(slotIndex = idx, species = s) },
        dvrVideoPath = "recordings/$safeUser/${cleanId}_video.mp4",
        dvrDeepTracePath = "recordings/$safeUser/${cleanId}_deep_trace.jsonl"
    )

    return uploadBattleDvrBundleToGitHubBlocking(
        prefs = prefs,
        gson = gson,
        battleId = cleanId,
        summaryRecord = summaryRecord,
        mp4File = mp4File,
        traceFile = traceFile,
        deleteFilesOnSuccess = mp4File.parentFile == cacheDir,
        userIssueNote = userIssueNote.trim(),
        uploadReason = "Manual Replay Issue Report",
        wasExplicitlyFlagged = userIssueNote.trim().isNotEmpty()
    )
}

internal fun OverlayService.Companion.unflagDvrIssueReportBlocking(
    filesDir: File,
    cacheDir: File,
    prefs: SharedPreferences,
    gson: Gson,
    battleId: String
): Pair<Boolean, String> {
    val cleanId = battleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
    if (cleanId.isBlank()) {
        return false to "⚠️ Invalid battle ID."
    }

    val devHash = getDeviceTelemetryHashStatic(prefs)
    val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
        .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)

    // 1. Strip manual flag & USER_MANUAL_ISSUE_REPORT anomaly from local & cached deep_trace.jsonl files
    val candidateTraceFiles = listOf(
        File(File(filesDir, "dvr_replays"), "${cleanId}_deep_trace.jsonl"),
        File(cacheDir, "${cleanId}_deep_trace.jsonl"),
        File(cacheDir, "issue_${cleanId}_deep_trace.jsonl")
    )
    for (tf in candidateTraceFiles) {
        if (!tf.exists()) continue
        try {
            val text = tf.readText(Charsets.UTF_8)
            if (text.startsWith("{\"recordType\":\"BATTLE_DVR_SUMMARY_HEADER\"")) {
                val nlIdx = text.indexOf('\n')
                val firstLine = if (nlIdx >= 0) text.substring(0, nlIdx) else text
                val rest = if (nlIdx >= 0) text.substring(nlIdx) else "\n"
                val obj = JsonParser.parseString(firstLine).asJsonObject
                obj.addProperty("manuallyFlagged", false)
                obj.addProperty("userIssueNote", "")
                obj.addProperty("uploadReason", "Unflagged by User")
                if (obj.has("battleSummary") && obj.get("battleSummary").isJsonObject) {
                    val sumObj = obj.getAsJsonObject("battleSummary")
                    val parsedSum = gson.fromJson(sumObj, AiTelemetryBattleRecordV510::class.java)
                    if (parsedSum != null) {
                        val cleanedAnoms = parsedSum.anomalies.filter { it.type != "USER_MANUAL_ISSUE_REPORT" }
                        val updatedSum = parsedSum.copy(
                            anomalies = cleanedAnoms,
                            anomalyCount = cleanedAnoms.size,
                            hasHighSeverityAnomaly = cleanedAnoms.any { it.severity == "HIGH" }
                        )
                        obj.add("battleSummary", JsonParser.parseString(gson.toJson(updatedSum)))
                    }
                }
                tf.writeText(gson.toJson(obj) + rest, Charsets.UTF_8)
            }
        } catch (_: Exception) {}
    }

    // 2. Strip USER_MANUAL_ISSUE_REPORT from pending AI telemetry queue in SharedPreferences
    try {
        val pendingQueue = loadPendingAiTelemetryLogsStatic(prefs, gson).toMutableList()
        var changed = false
        for (i in pendingQueue.indices) {
            val rec = pendingQueue[i]
            if (rec.battleId.replace(Regex("[^a-zA-Z0-9_-]"), "") == cleanId &&
                rec.anomalies.any { it.type == "USER_MANUAL_ISSUE_REPORT" }
            ) {
                val cleanedAnoms = rec.anomalies.filter { it.type != "USER_MANUAL_ISSUE_REPORT" }
                pendingQueue[i] = rec.copy(
                    anomalies = cleanedAnoms,
                    anomalyCount = cleanedAnoms.size,
                    hasHighSeverityAnomaly = cleanedAnoms.any { it.severity == "HIGH" }
                )
                changed = true
            }
        }
        if (changed) {
            savePendingAiTelemetryLogsStatic(prefs, gson, pendingQueue)
        }
    } catch (_: Exception) {}

    // 3. Clear manuallyFlagged & userIssueNote in local ReplayVaultMap and notify Cloudflare Telemetry Worker (`POST /v1/dvr/unflag`)
    val vaultMap = try { loadReplayVaultMapStatic(prefs, gson) } catch (_: Exception) { mutableMapOf() }
    val vaultMeta = vaultMap[cleanId]
    if (vaultMeta != null && (vaultMeta.manuallyFlagged || vaultMeta.userIssueNote.isNotEmpty())) {
        vaultMap[cleanId] = vaultMeta.copy(manuallyFlagged = false, userIssueNote = "")
        saveReplayVaultMapStatic(prefs, gson, vaultMap)
    }
    val shareId = vaultMeta?.shareId.orEmpty()
    val unlockKey = getEffectiveReplayUnlockKey(prefs)
    val payloadJson = gson.toJson(
        mapOf(
            "battleId" to cleanId,
            "shareId" to shareId,
            "screenName" to safeUser,
            "deviceHash" to devHash,
            "unlockKey" to unlockKey
        )
    )
    val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
    var remoteOk = false
    for (attempt in 1..2) {
        val baseUrl = CLOUDFLARE_INGEST_BASE_URLS.getOrElse(attempt - 1) { CLOUDFLARE_TELEMETRY_WORKER_URL }
        try {
            val req = applyWorkerClientAuthHeaders(
                Request.Builder()
                    .url("$baseUrl/v1/dvr/unflag")
                    .post(payloadJson.toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())),
                prefs,
                safeUser,
                devHash
            ).build()
            httpClient.newCall(req).execute().use { resp ->
                if (resp.isSuccessful) {
                    remoteOk = true
                }
            }
            if (remoteOk) break
        } catch (_: Exception) {}
    }

    return if (remoteOk) {
        true to "⚪ Issue report unflagged & retracted."
    } else {
        true to "⚪ Issue report unflagged locally (offline)."
    }
}

/**
 * v6.29: Uploads pending Always-On lower-resolution AI training & anomaly battle records
 * directly to the SilphScope Cloudflare Worker (`POST /v1/telemetry`) attributed to the user's
 * mandatory Unique Debug ID (zero GitHub login required).
 */
internal fun OverlayService.Companion.uploadPendingAiTelemetryBatchBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    forceUpload: Boolean = false,
    minBattlesRequired: Int = 1
): Pair<Boolean, String> {
    if (isAiTelemetryUploadInFlight) {
        return false to "AI Telemetry upload already in progress..."
    }
    recordDebounceSettingsChangeIfNeededStatic(prefs, gson, "telemetry_upload_check", triggerImmediateUpload = false)
    val pending = loadPendingAiTelemetryLogsStatic(prefs, gson)
    val pendingSettingsChanges = loadPendingSettingsChangesStatic(prefs, gson)
    if (pending.isEmpty()) {
        if (pendingSettingsChanges.isNotEmpty()) {
            val cfgOk = try { uploadSettingsChangeHistoryBlocking(prefs, gson) } catch (_: Exception) { false }
            if (cfgOk) {
                return true to "Uploaded ${pendingSettingsChanges.size} debounce/settling settings change${if (pendingSettingsChanges.size == 1) "" else "s"} to Cloudflare"
            }
        }
        return true to "No pending AI telemetry battles to upload (0 queued)."
    }
    if (!forceUpload && pending.size < minBattlesRequired) {
        return false to "Waiting for $minBattlesRequired battles (${pending.size}/$minBattlesRequired queued)."
    }

    isAiTelemetryUploadInFlight = true
    try {
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val nowMs = System.currentTimeMillis()

        val currentProfileSig = computeDebounceSettingsProfileSignatureStatic(prefs)
        val allRecentChanges = loadSettingsChangeHistoryStatic(prefs, gson).takeLast(20)
        val enrichedPending: List<AiTelemetryBattleRecordV510> = pending.mapIndexed { idx, rec ->
            val recordedVer = rec.appVersion.takeIf { it.isNotBlank() && it != "5.10" } ?: APP_VERSION
            val strippedTimeline = OverlayService.stripHudThumbnailsFromTimelineEventsStatic(rec.timelineEvents)
            val baseRec = rec.copy(
                uploaderHandle = safeUser,
                deviceHash = devHash,
                appVersion = recordedVer,
                schemaVersion = recordedVer,
                timelineEvents = strippedTimeline
            )
            val withSig = if (baseRec.settingsProfileSignature.isBlank()) {
                baseRec.copy(settingsProfileSignature = currentProfileSig)
            } else baseRec
            if (idx == pending.lastIndex && withSig.settingsChanges.isEmpty() && allRecentChanges.isNotEmpty()) {
                withSig.copy(settingsChanges = allRecentChanges)
            } else withSig
        }

        val maxChunkRecords = 25
        val maxChunkJsonlChars = 8 * 1024 * 1024
        val chunks = mutableListOf<Pair<List<AiTelemetryBattleRecordV510>, List<String>>>()
        var currentChunkRecs = mutableListOf<AiTelemetryBattleRecordV510>()
        var currentChunkLines = mutableListOf<String>()
        var currentChunkChars = 0

        for (rec in enrichedPending) {
            var effectiveRec = rec
            var line = gson.toJson(effectiveRec)
            if (line.length > maxChunkJsonlChars) {
                effectiveRec = effectiveRec.copy(
                    anomalies = effectiveRec.anomalies.map { a ->
                        if (a.screenshotWebpBase64 == null) a else a.copy(screenshotWebpBase64 = null)
                    }
                )
                line = gson.toJson(effectiveRec)
            }
            val projectedChars = currentChunkChars + line.length + 1
            if (currentChunkRecs.isNotEmpty() &&
                (currentChunkRecs.size >= maxChunkRecords || projectedChars > maxChunkJsonlChars)
            ) {
                chunks.add(currentChunkRecs to currentChunkLines)
                currentChunkRecs = mutableListOf()
                currentChunkLines = mutableListOf()
                currentChunkChars = 0
            }
            currentChunkRecs.add(effectiveRec)
            currentChunkLines.add(line)
            currentChunkChars += line.length + 1
        }
        if (currentChunkRecs.isNotEmpty()) {
            chunks.add(currentChunkRecs to currentChunkLines)
        }

        val httpClient = buildTelemetryHttpClientStatic(25L, 60L, 45L)
        var totalUploadedThisRun = 0
        var totalAnomaliesThisRun = 0
        var settingsUploaded = false
        var lastStatusMsg = ""

        for ((chunkIdx, chunkPair) in chunks.withIndex()) {
            val chunkRecords = chunkPair.first
            val chunkLines = chunkPair.second
            val batchId = if (chunks.size == 1) {
                "batch_${nowMs}_${safeUser}_${devHash}"
            } else {
                "batch_${nowMs}_${chunkIdx + 1}_${safeUser}_${devHash}"
            }
            val jsonlContent = chunkLines.joinToString("\n") + "\n"
            val totalAnomalies = chunkRecords.sumOf { it.anomalyCount }
            val highSevCount = chunkRecords.count { it.hasHighSeverityAnomaly }
            val anomalySummary = if (totalAnomalies > 0) {
                "$totalAnomalies anomalies ($highSevCount HIGH) across ${chunkRecords.size} battles"
            } else ""

            val payloadJson = gson.toJson(
                mapOf(
                    "batchId" to batchId,
                    "recordCount" to chunkRecords.size,
                    "appVersion" to APP_VERSION,
                    "versionCode" to APP_VERSION_CODE,
                    "deviceId" to devHash,
                    "anomalySummary" to anomalySummary,
                    "jsonl" to jsonlContent
                )
            )

            var uploadedOk = false
            var httpCode = 0
            var lastErr = ""
            for (attempt in 1..3) {
                val baseUrl = CLOUDFLARE_INGEST_BASE_URLS.getOrElse(attempt - 1) { CLOUDFLARE_TELEMETRY_WORKER_URL }
                try {
                    val req = applyWorkerClientAuthHeaders(
                        Request.Builder()
                            .url("$baseUrl/v1/telemetry")
                            .post(payloadJson.toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())),
                        prefs,
                        safeUser,
                        devHash
                    ).build()

                    httpClient.newCall(req).execute().use { resp ->
                        httpCode = resp.code
                        uploadedOk = resp.isSuccessful
                        val respBodyStr = try { resp.body?.string().orEmpty() } catch (_: Exception) { "" }
                        if (uploadedOk && respBodyStr.isNotBlank()) {
                            applyRemoteDailyTuningConfigStatic(prefs, gson, respBodyStr)
                        } else if (!uploadedOk && respBodyStr.isNotBlank()) {
                            val parsedErr = try { JsonParser.parseString(respBodyStr).asJsonObject.get("error")?.asString.orEmpty() } catch (_: Exception) { "" }
                            if (parsedErr.isNotBlank()) lastErr = parsedErr
                        }
                    }
                    if (uploadedOk || (httpCode in 400..499 && httpCode != 404 && httpCode != 429)) {
                        break
                    }
                } catch (e: Exception) {
                    lastErr = e.localizedMessage ?: e.javaClass.simpleName
                }
                if (attempt < 3) {
                    try { Thread.sleep(1500L * attempt) } catch (_: Exception) {}
                }
            }

            if (!uploadedOk) {
                val detail = if (httpCode > 0) {
                    if (lastErr.isNotBlank()) "HTTP $httpCode: $lastErr" else "HTTP $httpCode"
                } else {
                    lastErr.ifBlank { "Network error" }
                }
                if (totalUploadedThisRun > 0) {
                    return false to "Uploaded $totalUploadedThisRun battles, then paused ($detail). Remaining queued for retry."
                }
                return false to "Telemetry upload failed ($detail). Queued for automatic retry."
            }

            if (!settingsUploaded) {
                try {
                    uploadSettingsChangeHistoryBlocking(prefs, gson)
                } catch (_: Exception) {}
                settingsUploaded = true
            }

            val uploadedIds = chunkRecords.map { it.battleId }.toSet()
            val uploadedCount = chunkRecords.size
            totalUploadedThisRun += uploadedCount
            totalAnomaliesThisRun += totalAnomalies
            val remaining = loadPendingAiTelemetryLogsStatic(prefs, gson).filter { it.battleId !in uploadedIds }
            val totalUploadedSoFar = prefs.getInt(PREFS_KEY_TOTAL_AI_TELEMETRY_UPLOADED_COUNT, 0) + uploadedCount
            lastStatusMsg = "Uploaded $totalUploadedThisRun battle${if (totalUploadedThisRun == 1) "" else "s"} ($totalAnomaliesThisRun anomal${if (totalAnomaliesThisRun == 1) "y" else "ies"}) as @$safeUser to Cloudflare" +
                if (remaining.isNotEmpty()) " — ${remaining.size} still queued" else ""
            savePendingAiTelemetryLogsStatic(prefs, gson, remaining)
            prefs.edit()
                .remove(PREFS_KEY_PENDING_SETTINGS_CHANGES_V513)
                .putLong(PREFS_KEY_LAST_AI_TELEMETRY_UPLOAD_MS, nowMs)
                .putInt(PREFS_KEY_TOTAL_AI_TELEMETRY_UPLOADED_COUNT, totalUploadedSoFar)
                .putString(PREFS_KEY_LAST_AI_TELEMETRY_UPLOAD_STATUS, lastStatusMsg)
                .apply()
        }

        return true to lastStatusMsg
    } catch (e: Exception) {
        return false to "Telemetry upload error: ${e.localizedMessage ?: "Network error"}"
    } finally {
        isAiTelemetryUploadInFlight = false
    }
}

/**
 * v7.23: Applies the remote Daily AI Auto-Tuned Settings & Post-Battle Survey Question Pool
 * returned by `GET /v1/tuning-config` or embedded inside `POST /v1/telemetry` responses.
 */
internal fun OverlayService.Companion.applyRemoteDailyTuningConfigStatic(
    prefs: SharedPreferences,
    gson: Gson,
    rawJsonString: String
): Boolean {
    return try {
        val rootObj = JsonParser.parseString(rawJsonString).asJsonObject
        val cfgObj = if (rootObj.has("dailyTuningConfig") && rootObj.get("dailyTuningConfig").isJsonObject) {
            rootObj.getAsJsonObject("dailyTuningConfig")
        } else {
            rootObj
        }
        val editor = prefs.edit()
        var changed = false

        if (cfgObj.has("tunedSettings") && cfgObj.get("tunedSettings").isJsonObject) {
            val ts = cfgObj.getAsJsonObject("tunedSettings")
            if (ts.has("proactiveEnergyLeadMs")) {
                val v = ts.get("proactiveEnergyLeadMs").asInt.coerceIn(0, 450)
                editor.putInt(PREFS_KEY_PROACTIVE_ENERGY_LEAD_MS, v)
                changed = true
            }
            if (ts.has("predictiveGuiHapticLeadMs")) {
                val v = ts.get("predictiveGuiHapticLeadMs").asInt.coerceIn(100, 500)
                editor.putInt(OverlayService.PREFS_KEY_PREDICTIVE_GUI_HAPTIC_LEAD_MS, v)
                changed = true
            }
            if (ts.has("hpDebounceSamples")) {
                val v = ts.get("hpDebounceSamples").asInt.coerceIn(2, 4)
                editor.putInt(PREFS_KEY_HP_DEBOUNCE_SAMPLES, v)
                editor.putInt(OverlayService.PREFS_KEY_HP_DEBOUNCE_WINDOW_MS, v * 100)
                changed = true
            }
            if (ts.has("hpDebounceTolerancePct")) {
                val v = ts.get("hpDebounceTolerancePct").asInt.coerceIn(0, 3)
                editor.putInt(PREFS_KEY_DEBOUNCE_TOLERANCE_PCT, v)
                editor.putFloat(OverlayService.PREFS_KEY_HP_DEBOUNCE_TOLERANCE_PCT_F, v.toFloat().coerceAtLeast(1.0f))
                changed = true
            }
            if (ts.has("energyDebounceSamples")) {
                val v = ts.get("energyDebounceSamples").asInt.coerceIn(2, 4)
                editor.putInt(PREFS_KEY_ENERGY_DEBOUNCE_SAMPLES, v)
                editor.putInt(OverlayService.PREFS_KEY_ENERGY_DEBOUNCE_WINDOW_MS, v * 100)
                changed = true
            }
        }

        if (cfgObj.has("questions") && cfgObj.get("questions").isJsonArray) {
            val qArr = cfgObj.getAsJsonArray("questions")
            if (qArr.size() > 0) {
                editor.putString(OverlayService.PREFS_KEY_DYNAMIC_TUNING_QUESTIONS_JSON, gson.toJson(qArr))
                changed = true
            }
        }

        val embeddedCoachObj = when {
            rootObj.has("coachModel") && rootObj.get("coachModel").isJsonObject -> rootObj.getAsJsonObject("coachModel")
            cfgObj.has("coachModel") && cfgObj.get("coachModel").isJsonObject -> cfgObj.getAsJsonObject("coachModel")
            else -> null
        }
        if (embeddedCoachObj != null) {
            if (OverlayService.applyCoachModelJsonStatic(prefs, gson.toJson(embeddedCoachObj), persist = true)) {
                changed = true
            }
        }

        if (changed) {
            editor.putLong(OverlayService.PREFS_KEY_LAST_TUNING_CONFIG_SYNC_MS, System.currentTimeMillis()).apply()
            OverlayService.syncTierThresholdsFromPrefs(prefs)
        }
        changed
    } catch (_: Exception) {
        false
    }
}

internal fun OverlayService.Companion.syncDailyTuningAndQuestionPoolAsync(
    prefs: SharedPreferences,
    gson: Gson,
    forceSync: Boolean = false,
    onComplete: ((Boolean, String) -> Unit)? = null
) {
    OverlayService.reloadCoachModelFromPrefsStatic(prefs)
    val nowMs = System.currentTimeMillis()
    val lastSyncMs = prefs.getLong(OverlayService.PREFS_KEY_LAST_TUNING_CONFIG_SYNC_MS, 0L)
    if (!forceSync && (nowMs - lastSyncMs) < 6L * 60L * 60L * 1000L) {
        onComplete?.invoke(false, OverlayService.getActiveCoachModelStatic().modelId)
        return
    }

    kotlinx.coroutines.CoroutineScope(Dispatchers.IO + kotlinx.coroutines.SupervisorJob()).launch {
        var coachSynced = false
        try {
            val httpClient = buildTelemetryHttpClientStatic(10L, 15L, 15L)
            for (baseUrl in CLOUDFLARE_INGEST_BASE_URLS) {
                try {
                    val req = Request.Builder()
                        .url("$baseUrl/v1/tuning-config")
                        .get()
                        .build()
                    var ok = false
                    var hasEmbeddedCoachModel = false
                    httpClient.newCall(req).execute().use { resp ->
                        if (resp.isSuccessful) {
                            val bodyStr = resp.body?.string().orEmpty()
                            if (bodyStr.isNotBlank()) {
                                hasEmbeddedCoachModel = bodyStr.contains("\"coachModel\"")
                                val applied = applyRemoteDailyTuningConfigStatic(prefs, gson, bodyStr)
                                ok = true
                                if (applied && hasEmbeddedCoachModel && OverlayService.isUsingOtaCoachModelStatic(prefs)) {
                                    coachSynced = true
                                }
                            }
                        }
                    }
                    if (!coachSynced && (ok || forceSync)) {
                        try {
                            val cmReq = Request.Builder()
                                .url("$baseUrl/v1/coach-model")
                                .get()
                                .build()
                            httpClient.newCall(cmReq).execute().use { cmResp ->
                                if (cmResp.isSuccessful) {
                                    val cmBody = cmResp.body?.string().orEmpty()
                                    if (cmBody.isNotBlank()) {
                                        if (OverlayService.applyCoachModelJsonStatic(prefs, cmBody, persist = true)) {
                                            coachSynced = true
                                        }
                                    }
                                }
                            }
                        } catch (_: Exception) {}
                    }
                    if (ok || coachSynced) break
                } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
        onComplete?.invoke(
            coachSynced,
            if (coachSynced) OverlayService.getActiveCoachModelStatic().modelId else "Sync failed"
        )
    }
}

/**
 * Trigger #1 (Once Daily on App Launch):
 * Runs in background on app launch if `autoUploadEnabled`,
 * at least 1 battle is pending, and `nowMs - lastUploadMs >= 24h` (or `>= 5` battles pending).
 */
internal fun OverlayService.Companion.triggerAutoUploadOnAppLaunchAsync(
    prefs: SharedPreferences,
    gson: Gson,
    onComplete: ((Boolean, String) -> Unit)? = null
) {
    syncDailyTuningAndQuestionPoolAsync(prefs, gson, forceSync = false)
    val autoEnabled = prefs.getBoolean(PREFS_KEY_AUTO_UPLOAD_AI_LOGS, DEFAULT_AUTO_UPLOAD_AI_LOGS)
    if (!autoEnabled) return
    val pending = loadPendingAiTelemetryLogsStatic(prefs, gson)
    if (pending.isEmpty()) return
    val nowMs = System.currentTimeMillis()
    val lastUploadMs = prefs.getLong(PREFS_KEY_LAST_AI_TELEMETRY_UPLOAD_MS, 0L)
    val isDailyDue = (nowMs - lastUploadMs) >= AI_TELEMETRY_DAILY_INTERVAL_MS
    val hasFiveReady = pending.size >= AI_TELEMETRY_MIN_BATTLES_ON_STOP
    if (!isDailyDue && !hasFiveReady) return

    kotlinx.coroutines.CoroutineScope(Dispatchers.IO + kotlinx.coroutines.SupervisorJob()).launch {
        val (ok, msg) = uploadPendingAiTelemetryBatchBlocking(
            prefs = prefs,
            gson = gson,
            forceUpload = true,
            minBattlesRequired = 1
        )
        if (onComplete != null) {
            Handler(Looper.getMainLooper()).post {
                try {
                    onComplete.invoke(ok, msg)
                } catch (_: Exception) {}
            }
        }
    }
}

/**
 * Trigger #2 (On Overlay Stop if >= 5 Battles Ready Since Last Upload):
 * Runs in background whenever the floating overlay is stopped and at least 5 battles are queued.
 */
internal fun OverlayService.Companion.triggerAutoUploadOnOverlayStopAsync(
    prefs: SharedPreferences,
    gson: Gson,
    onComplete: ((Boolean, String) -> Unit)? = null
) {
    val autoEnabled = prefs.getBoolean(PREFS_KEY_AUTO_UPLOAD_AI_LOGS, DEFAULT_AUTO_UPLOAD_AI_LOGS)
    if (!autoEnabled) return
    val pending = loadPendingAiTelemetryLogsStatic(prefs, gson)
    if (pending.size < AI_TELEMETRY_MIN_BATTLES_ON_STOP) return

    kotlinx.coroutines.CoroutineScope(Dispatchers.IO + kotlinx.coroutines.SupervisorJob()).launch {
        val (ok, msg) = uploadPendingAiTelemetryBatchBlocking(
            prefs = prefs,
            gson = gson,
            forceUpload = false,
            minBattlesRequired = AI_TELEMETRY_MIN_BATTLES_ON_STOP
        )
        if (onComplete != null) {
            Handler(Looper.getMainLooper()).post {
                try {
                    onComplete.invoke(ok, msg)
                } catch (_: Exception) {}
            }
        }
    }
}

internal fun OverlayService.Companion.createSetReelShareLinkBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    league: String,
    setAudit: OverlayService.SetCoachAuditReportKt,
    battlesPayload: List<Map<String, Any?>>
): Pair<Boolean, String> {
    return try {
        val tier = getEffectiveReplayTierStatic(prefs)
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        if (tier != "vip" && !safeUser.equals("sportsfan986", ignoreCase = true)) {
            return false to "🎬 5-Battle Set Highlight Reels require VIP / Coach tier."
        }
        val payload: Map<String, Any?> = mapOf(
            "screenName" to safeUser,
            "league" to league,
            "unlockKey" to unlockKey,
            "setAudit" to setAudit,
            "battles" to battlesPayload
        )
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/share-set")
                .post(gson.toJson(payload).toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull()))
                .header("X-SilphScope-Unlock-Key", unlockKey),
            prefs,
            safeUser,
            devHash
        ).build()
        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val obj = try { JsonParser.parseString(bodyStr).asJsonObject } catch (_: Exception) { null }
            if (!resp.isSuccessful || obj == null || obj.get("ok")?.asBoolean != true) {
                val err = obj?.get("error")?.asString ?: "HTTP ${resp.code}"
                return false to "⚠️ $err"
            }
            val shareUrl = obj.get("shareUrl")?.asString.orEmpty()
            if (shareUrl.isBlank()) false to "⚠️ Empty share URL returned"
            else true to shareUrl
        }
    } catch (e: Exception) {
        false to "⚠️ Network error: ${e.message ?: "offline"}"
    }
}

internal fun OverlayService.Companion.createCoachReviewLinkBlocking(
    prefs: SharedPreferences,
    gson: Gson,
    shareId: String
): Pair<Boolean, String> {
    val cleanShare = shareId.trim()
    if (cleanShare.isBlank()) return false to "⚠️ Upload this DVR replay to Cloud Vault first."
    return try {
        val tier = getEffectiveReplayTierStatic(prefs)
        val devHash = getDeviceTelemetryHashStatic(prefs)
        val safeUser = getRequiredScreenNameStatic(prefs).ifBlank { "trainer_$devHash" }
            .replace(Regex("[^a-zA-Z0-9_-]"), "").take(24)
        val unlockKey = getEffectiveReplayUnlockKey(prefs)
        if (tier != "vip" && !safeUser.equals("sportsfan986", ignoreCase = true)) {
            return false to "🎓 External Coach Review Links require VIP / Coach tier."
        }
        val payload: Map<String, Any?> = mapOf(
            "screenName" to safeUser,
            "shareId" to cleanShare,
            "unlockKey" to unlockKey
        )
        val httpClient = buildTelemetryHttpClientStatic(15L, 25L, 20L)
        val req = applyWorkerClientAuthHeaders(
            Request.Builder()
                .url("$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/replays/review-token")
                .post(gson.toJson(payload).toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull()))
                .header("X-SilphScope-Unlock-Key", unlockKey),
            prefs,
            safeUser,
            devHash
        ).build()
        httpClient.newCall(req).execute().use { resp ->
            val bodyStr = resp.body?.string().orEmpty()
            val obj = try { JsonParser.parseString(bodyStr).asJsonObject } catch (_: Exception) { null }
            if (!resp.isSuccessful || obj == null || obj.get("ok")?.asBoolean != true) {
                val err = obj?.get("error")?.asString ?: "HTTP ${resp.code}"
                return false to "⚠️ $err"
            }
            val revUrl = obj.get("reviewUrl")?.asString.orEmpty()
            if (revUrl.isBlank()) false to "⚠️ Empty review URL returned"
            else true to revUrl
        }
    } catch (e: Exception) {
        false to "⚠️ Network error: ${e.message ?: "offline"}"
    }
}
