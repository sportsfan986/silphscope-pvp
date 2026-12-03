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
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

import com.gbl.overlay.OverlayService.*
import com.gbl.overlay.OverlayService.Companion.activeCurrentUserElo
import com.gbl.overlay.OverlayService.Companion.activeGblMetaDecayFactor
import com.gbl.overlay.OverlayService.Companion.activeGblMetaLogWeightPct
import com.gbl.overlay.OverlayService.Companion.activeLimitedStdBlendPctGbl
import com.gbl.overlay.OverlayService.Companion.activeLimitedStdDecayGbl
import com.gbl.overlay.OverlayService.Companion.activeShow6MetaDecayFactor
import com.gbl.overlay.OverlayService.Companion.activeShow6MetaLogWeightPct
import com.gbl.overlay.OverlayService.Companion.activeShow6UsageWeightPct
import com.gbl.overlay.OverlayService.Companion.ALL_18_TYPES
import com.gbl.overlay.OverlayService.Companion.AntiMetaAltMovesetInfo
import com.gbl.overlay.OverlayService.Companion.AntiMetaTeamBuilderResult
import com.gbl.overlay.OverlayService.Companion.AntiMetaTeamOption
import com.gbl.overlay.OverlayService.Companion.BacklineCandidatePrediction
import com.gbl.overlay.OverlayService.Companion.BacklinePredictionResult
import com.gbl.overlay.OverlayService.Companion.BATTLE_FRONTIER_CORES_MAP
import com.gbl.overlay.OverlayService.Companion.BlendedMetaCoreEntry
import com.gbl.overlay.OverlayService.Companion.BlendedMetaPokemonEntry
import com.gbl.overlay.OverlayService.Companion.BlendedSeasonMetaDistribution
import com.gbl.overlay.OverlayService.Companion.BlendedSpeciesMovesetProfile
import com.gbl.overlay.OverlayService.Companion.CACHED_GBL_STD_SEASON_LOGS
import com.gbl.overlay.OverlayService.Companion.CLOUDFLARE_TELEMETRY_WORKER_URL
import com.gbl.overlay.OverlayService.Companion.CRITICAL_META_TYPES
import com.gbl.overlay.OverlayService.Companion.CrowdEloMetaSnapshot
import com.gbl.overlay.OverlayService.Companion.CrowdSpeciesMoveEntry
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_POKEMON_DATABASE
import com.gbl.overlay.OverlayService.Companion.FeaturedRankRangeSpec
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.getCurrentUserEloStatic
import com.gbl.overlay.OverlayService.Companion.getLeagueCpCapStatic
import com.gbl.overlay.OverlayService.Companion.isBattleFrontierLeagueStatic
import com.gbl.overlay.OverlayService.Companion.isMegaAllowedInLeagueStatic
import com.gbl.overlay.OverlayService.Companion.lastPrecomputedTeamSignature
import com.gbl.overlay.OverlayService.Companion.LIVE_RANKINGS_MAP
import com.gbl.overlay.OverlayService.Companion.MovesetUpgradeSuggestion
import com.gbl.overlay.OverlayService.Companion.normalizeLeagueKeyStatic
import com.gbl.overlay.OverlayService.Companion.POKEMON_META_DATABASE
import com.gbl.overlay.OverlayService.Companion.PRECOMPUTED_TOP200_9X9_CACHE
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_BATTLE_LOGS
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_CROWD_ELO_META_CACHE_JSON
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_GBL_SEASONS_JSON
import com.gbl.overlay.OverlayService.Companion.PREFS_KEY_SHOW6_BATTLE_LOGS
import com.gbl.overlay.OverlayService.Companion.remapLegacyLeagueForModeStatic
import com.gbl.overlay.OverlayService.Companion.RESOLVED_SPECIES_CACHE
import com.gbl.overlay.OverlayService.Companion.resolveCachedSameCpStandardLogsForCupStatic
import com.gbl.overlay.OverlayService.Companion.RoleUpgradeSuggestion
import com.gbl.overlay.OverlayService.Companion.RoleWeightedTop100MetaDist
import com.gbl.overlay.OverlayService.Companion.sanitizeUserEloStatic
import com.gbl.overlay.OverlayService.Companion.SilphScopeTopMetaEntry
import com.gbl.overlay.OverlayService.Companion.SyncBattleLogRecord
import com.gbl.overlay.OverlayService.Companion.TeamArchetypeEvaluationResult
import com.gbl.overlay.OverlayService.Companion.TeamMovesetRecommendationsResult
import com.gbl.overlay.OverlayService.Companion.TeamRoleRecommendationsResult
import com.gbl.overlay.OverlayService.Companion.TOP_30_RANKED_POOL_CACHE
import com.gbl.overlay.OverlayService.Companion.TOP_META_POOL_CACHE

// =============================================================================
// TeamAndMetaEngine.kt - Precomputed 9x9 Matrix, BMF/WAE Battle Quality,
// Blended Season Meta, Backline Predictor, Role/Moveset Upgraders & Anti-Meta Builder
// =============================================================================

internal fun OverlayService.Companion.getTop200MetaPoolForLeagueStatic(league: String): List<String> {
    val normLeague = normalizeLeagueKeyStatic(league)
    val candidates = getTop100MetaCandidatesForLeagueStatic(normLeague, 200).map { it.name }.distinct()
    if (candidates.isNotEmpty()) return candidates
    return getTopMetaPoolForLeagueStatic(league)
}

internal fun OverlayService.Companion.buildUserSlotCacheKey(
    league: String,
    userName: String,
    fastMove: String?,
    charged1: String?,
    charged2: String?,
    cp: Int?,
    ivs: String?,
    oppName: String,
    plusMoveLevel: Int? = 4
): String {
    val normLeague = getLeagueAbbreviationStatic(league)
    val pLvl = (plusMoveLevel ?: 4).coerceIn(0, 4)
    val uSig = "${userName.lowercase().trim()}|${fastMove.orEmpty().lowercase().trim()}|${charged1.orEmpty().lowercase().trim()}|${charged2.orEmpty().lowercase().trim()}|${cp ?: 0}|${ivs.orEmpty().trim()}|+$pLvl"
    val oSig = oppName.lowercase().trim()
    return "$normLeague||$uSig||$oSig"
}

/**
 * Fast single-moveset rough shield rating used in real time ONLY for non-Top-200 spice opponents
 * that were not in the precomputed Top-200 9x9 matrix cache.
 */
internal fun OverlayService.Companion.calculateFastRoughMatchupRatingStatic(
    myName: String,
    oppName: String,
    userShields: Int,
    oppShields: Int,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4
): Int {
    val sUser = userShields.coerceIn(0, 2)
    val sOpp = oppShields.coerceIn(0, 2)
    val effectiveUserPlusLvl = (myPlusMoveLevel ?: 4).coerceIn(0, 4)
    val myShadow = myName.trim().startsWith("Shadow ", ignoreCase = true) || myName.contains("(Shadow)", ignoreCase = true)
    val oppShadow = oppName.trim().startsWith("Shadow ", ignoreCase = true) || oppName.contains("(Shadow)", ignoreCase = true)

    val myMeta = resolveRecommendedMovesForSpecies(myName, league, myCp, myIvs)
        ?: POKEMON_META_DATABASE.first().let { computeEffectiveCombatStats(it, league, myCp, myIvs) }
    val oppMeta = resolveRecommendedMovesForSpecies(oppName, league)
        ?: POKEMON_META_DATABASE.first().let { computeEffectiveCombatStats(it, league) }

    val uFast = myFastMove?.takeIf { it.isNotBlank() } ?: myMeta.defaultFastMove
    val uC1 = myCharged1?.takeIf { it.isNotBlank() } ?: myMeta.chargedMove1
    val uC2 = myCharged2?.takeIf { it.isNotBlank() } ?: myMeta.chargedMove2

    val userC1Stats = resolveChargedMoveStatsStatic(uC1, myMeta.types.firstOrNull() ?: "normal")
    val userC2Stats = resolveChargedMoveStatsStatic(uC2, myMeta.types.firstOrNull() ?: "normal")
    val userC1Pct = calculateChargedMoveDamagePctStatic(myMeta, oppMeta, uC1, myShadow, oppShadow)
    val userC2Pct = calculateChargedMoveDamagePctStatic(myMeta, oppMeta, uC2, myShadow, oppShadow)
    val userPlusMove = if (effectiveUserPlusLvl <= 0) {
        null
    } else {
        resolveMegaPlusMoveStatic(myMeta.name, league) ?: resolveMegaPlusMoveStatic(myName, league)
    }
    val oppPlusMove = resolveMegaPlusMoveStatic(oppMeta.name, league) ?: resolveMegaPlusMoveStatic(oppName, league)
    val userC3Stats = userPlusMove?.let { resolveChargedMoveStatsStatic(it, myMeta.types.firstOrNull() ?: "normal") }
    val userC3Pct = userPlusMove?.let { calculateChargedMoveDamagePctStatic(myMeta, oppMeta, it, myShadow, oppShadow, plusMoveLevel = effectiveUserPlusLvl) } ?: 0
    val bestUserCharged = max(max(userC1Pct, userC2Pct), userC3Pct)

    val oppC1Stats = resolveChargedMoveStatsStatic(oppMeta.chargedMove1, oppMeta.types.firstOrNull() ?: "normal")
    val oppC2Stats = resolveChargedMoveStatsStatic(oppMeta.chargedMove2, oppMeta.types.firstOrNull() ?: "normal")
    val oppC1Pct = calculateChargedMoveDamagePctStatic(oppMeta, myMeta, oppMeta.chargedMove1, oppShadow, myShadow)
    val oppC2Pct = calculateChargedMoveDamagePctStatic(oppMeta, myMeta, oppMeta.chargedMove2, oppShadow, myShadow)
    val oppC3Stats = oppPlusMove?.let { resolveChargedMoveStatsStatic(it, oppMeta.types.firstOrNull() ?: "normal") }
    val oppC3Pct = oppPlusMove?.let { calculateChargedMoveDamagePctStatic(oppMeta, myMeta, it, oppShadow, myShadow, plusMoveLevel = 4) } ?: 0
    val bestOppCharged = max(max(oppC1Pct, oppC2Pct), oppC3Pct)

    val uFastKey = uFast.lowercase().trim()
    val userFastType = resolveFastTypeStatic(uFastKey, myMeta.types.firstOrNull() ?: "normal")
    val userFastTurns = resolveFastTurnsStatic(uFastKey, myMeta.fastTurns).coerceAtLeast(1)
    val userFastEnergy = resolveFastEnergyStatic(uFastKey, userFastTurns).coerceAtLeast(1)
    val userFastEpt = userFastEnergy.toDouble() / userFastTurns.toDouble()

    val oFastKey = oppMeta.defaultFastMove.lowercase().trim()
    val oppFastType = resolveFastTypeStatic(oFastKey, oppMeta.types.firstOrNull() ?: "normal")
    val oppFastTurns = resolveFastTurnsStatic(oFastKey, oppMeta.fastTurns).coerceAtLeast(1)
    val oppFastEnergy = resolveFastEnergyStatic(oFastKey, oppFastTurns).coerceAtLeast(1)
    val oppFastEpt = oppFastEnergy.toDouble() / oppFastTurns.toDouble()

    val userFastEff = getTypeEffectivenessStatic(userFastType, oppMeta.types)
    val oppFastEff = getTypeEffectivenessStatic(oppFastType, myMeta.types)

    val myIsMorpeko = isMorpekoSpeciesStatic(myMeta.baseSpecies)
    val oppIsMorpeko = isMorpekoSpeciesStatic(oppMeta.baseSpecies)
    val userAwElecPct = if (myIsMorpeko) calculateChargedMoveDamagePctStatic(myMeta, oppMeta, "Aura Wheel", myShadow, oppShadow, isMorpekoHangry = false) else 0
    val userAwDarkPct = if (myIsMorpeko) calculateChargedMoveDamagePctStatic(myMeta, oppMeta, "Aura Wheel", myShadow, oppShadow, isMorpekoHangry = true) else 0
    val oppAwElecPct = if (oppIsMorpeko) calculateChargedMoveDamagePctStatic(oppMeta, myMeta, "Aura Wheel", oppShadow, myShadow, isMorpekoHangry = false) else 0
    val oppAwDarkPct = if (oppIsMorpeko) calculateChargedMoveDamagePctStatic(oppMeta, myMeta, "Aura Wheel", oppShadow, myShadow, isMorpekoHangry = true) else 0

    val userSim = simulateTurnByTurnChargedCycleStatic(
        c1Name = uC1,
        c1Pct = userC1Pct,
        c1Stats = userC1Stats,
        c2Name = uC2,
        c2Pct = userC2Pct,
        c2Stats = userC2Stats,
        fastEpt = userFastEpt,
        defShields = sOpp,
        attackerTypes = myMeta.types,
        c3Name = userPlusMove,
        c3Pct = userC3Pct,
        c3Stats = userC3Stats,
        isMorpeko = myIsMorpeko,
        auraWheelElectricPct = userAwElecPct,
        auraWheelDarkPct = userAwDarkPct
    )
    val oppSim = simulateTurnByTurnChargedCycleStatic(
        c1Name = oppMeta.chargedMove1,
        c1Pct = oppC1Pct,
        c1Stats = oppC1Stats,
        c2Name = oppMeta.chargedMove2,
        c2Pct = oppC2Pct,
        c2Stats = oppC2Stats,
        fastEpt = oppFastEpt,
        defShields = sUser,
        attackerTypes = oppMeta.types,
        c3Name = oppPlusMove,
        c3Pct = oppC3Pct,
        c3Stats = oppC3Stats,
        isMorpeko = oppIsMorpeko,
        auraWheelElectricPct = oppAwElecPct,
        auraWheelDarkPct = oppAwDarkPct
    )
    val userRawPressure = userSim.effectivePressure * userSim.effectiveFreqMult
    val oppRawPressure = oppSim.effectivePressure * oppSim.effectiveFreqMult

    val avgShields = (sUser + sOpp) * 0.5
    val fastWeight = if (avgShields <= 1.0) 95.0 + avgShields * 25.0 else 120.0 + (avgShields - 1.0) * 35.0
    val shieldDiff = (sUser - sOpp).toDouble()
    val shieldAdvantageDelta = shieldDiff * (85.0 + 0.65 * ((bestOppCharged + bestUserCharged) * 0.5))

    val totalDelta = 2.0 * (userRawPressure - oppRawPressure) + (userFastEff - oppFastEff) * fastWeight + shieldAdvantageDelta
    return (500.0 + totalDelta).roundToInt().coerceIn(150, 850)
}

/**
 * Precomputes the full 9x9 weighted move-combo shield matrix for the 3 members of the active team
 * against the Top 200 League Meta so the overlay serves accurate 9x9 battle ratings in O(1) time.
 */
internal fun OverlayService.Companion.precomputeActiveTeamTop200MatrixStatic(preset: OverlayService.TeamPreset?) {
    if (preset == null || preset.pokemon.isEmpty()) return
    val sig = "${preset.league}|" + preset.pokemon.joinToString(";") {
        "${it.name}|${it.fastMove}|${it.chargedMove1}|${it.chargedMove2}|${it.cp}|${it.ivs}|${it.isBestBuddy == true}|${(it.plusMoveLevel ?: 4).coerceIn(0, 4)}"
    }
    if (sig == lastPrecomputedTeamSignature && PRECOMPUTED_TOP200_9X9_CACHE.isNotEmpty()) return

    val top200List = getTop200MetaPoolForLeagueStatic(preset.league)
    for (slot in preset.pokemon.take(3)) {
        for (oppName in top200List) {
            val key = buildUserSlotCacheKey(
                league = preset.league,
                userName = slot.name,
                fastMove = slot.fastMove,
                charged1 = slot.chargedMove1,
                charged2 = slot.chargedMove2,
                cp = slot.cp,
                ivs = slot.ivs,
                oppName = oppName,
                plusMoveLevel = slot.plusMoveLevel
            )
            if (!PRECOMPUTED_TOP200_9X9_CACHE.containsKey(key)) {
                PRECOMPUTED_TOP200_9X9_CACHE[key] = calculateAllShieldPermutationsStatic(
                    myName = slot.name,
                    oppName = oppName,
                    league = preset.league,
                    myFastMove = slot.fastMove,
                    myCharged1 = slot.chargedMove1,
                    myCharged2 = slot.chargedMove2,
                    myCp = slot.cp,
                    myIvs = slot.ivs,
                    myPlusMoveLevel = slot.plusMoveLevel
                )
            }
            // Also precompute Shadow counterpart if opponent is non-Shadow and Shadow-eligible
            if (!oppName.startsWith("Shadow ", ignoreCase = true)) {
                val shadowOppName = "Shadow $oppName"
                val shadKey = buildUserSlotCacheKey(
                    league = preset.league,
                    userName = slot.name,
                    fastMove = slot.fastMove,
                    charged1 = slot.chargedMove1,
                    charged2 = slot.chargedMove2,
                    cp = slot.cp,
                    ivs = slot.ivs,
                    oppName = shadowOppName,
                    plusMoveLevel = slot.plusMoveLevel
                )
                if (!PRECOMPUTED_TOP200_9X9_CACHE.containsKey(shadKey)) {
                    PRECOMPUTED_TOP200_9X9_CACHE[shadKey] = calculateAllShieldPermutationsStatic(
                        myName = slot.name,
                        oppName = shadowOppName,
                        league = preset.league,
                        myFastMove = slot.fastMove,
                        myCharged1 = slot.chargedMove1,
                        myCharged2 = slot.chargedMove2,
                        myCp = slot.cp,
                        myIvs = slot.ivs,
                        myPlusMoveLevel = slot.plusMoveLevel
                    )
                }
            }
        }
    }
    lastPrecomputedTeamSignature = sig
}

private val fallbackRoughMatchupLock = Any()
private var fallbackRoughMatchupEpoch = -1
private var fallbackRoughMatchupDbSize = -1
private val FALLBACK_ROUGH_MATCHUP_CACHE = object : LinkedHashMap<String, Int>(256, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Int>?): Boolean = size > 1536
}

internal fun OverlayService.Companion.clearTeamAndMetaCachesStatic() {
    synchronized(fallbackRoughMatchupLock) {
        FALLBACK_ROUGH_MATCHUP_CACHE.clear()
        fallbackRoughMatchupEpoch = -1
        fallbackRoughMatchupDbSize = -1
    }
    synchronized(seasonLogsParseCacheLock) {
        SAME_CP_LIMITED_LOGS_CACHE.clear()
    }
    synchronized(backlinePredCacheLock) {
        BACKLINE_PREDICTION_CACHE.clear()
    }
}

internal fun OverlayService.Companion.trimHeavySimCachesForLowMemoryStatic(isOverlayActive: Boolean) {
    clearTeamAndMetaCachesStatic()
    TempoTurnSimEngine.clearTransientSimCaches()
    RESOLVED_SPECIES_CACHE.clear()
    TOP_META_POOL_CACHE.clear()
    TOP_30_RANKED_POOL_CACHE.clear()
    synchronized(METRICS_V2_ENTRY_LOCK_KT) {
        METRICS_V2_ENTRY_CACHE_KT.clear()
    }
    COACH_SPEC_DEFAULT_CACHE_KT.clear()
    CANONICAL_META_NAME_CACHE_KT.clear()
    if (!isOverlayActive) {
        PRECOMPUTED_TOP200_9X9_CACHE.clear()
        lastPrecomputedTeamSignature = ""
    }
}

/**
 * O(1) lookup from the precomputed Top-200 9x9 shield matrix cache, with fast real-time rough math fallback
 * for non-Top-200 opponents.
 */
internal fun OverlayService.Companion.getOverlayRealtimeMatchupRatingStatic(
    myName: String,
    oppName: String,
    userShields: Int,
    oppShields: Int,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4
): Int {
    val sUser = userShields.coerceIn(0, 2)
    val sOpp = oppShields.coerceIn(0, 2)
    val code = "${sUser}v${sOpp}"
    val key = buildUserSlotCacheKey(league, myName, myFastMove, myCharged1, myCharged2, myCp, myIvs, oppName, myPlusMoveLevel)
    PRECOMPUTED_TOP200_9X9_CACHE[key]?.get(code)?.let { return it }

    val dbSize = DYNAMIC_POKEMON_DATABASE.size
    val simEpoch = simulationCacheEpoch
    val fallbackKey = "$key|$code"
    if (dbSize > 0) {
        synchronized(fallbackRoughMatchupLock) {
            if (fallbackRoughMatchupDbSize != dbSize || fallbackRoughMatchupEpoch != simEpoch) {
                FALLBACK_ROUGH_MATCHUP_CACHE.clear()
                fallbackRoughMatchupDbSize = dbSize
                fallbackRoughMatchupEpoch = simEpoch
            } else {
                FALLBACK_ROUGH_MATCHUP_CACHE[fallbackKey]?.let { return it }
            }
        }
    }

    val computed = calculateFastRoughMatchupRatingStatic(
        myName = myName,
        oppName = oppName,
        userShields = sUser,
        oppShields = sOpp,
        league = league,
        myFastMove = myFastMove,
        myCharged1 = myCharged1,
        myCharged2 = myCharged2,
        myCp = myCp,
        myIvs = myIvs,
        myPlusMoveLevel = myPlusMoveLevel
    )
    if (dbSize > 0) {
        synchronized(fallbackRoughMatchupLock) {
            FALLBACK_ROUGH_MATCHUP_CACHE[fallbackKey] = computed
        }
    }
    return computed
}

/**
 * Phase 1: Blind Matchup Favorability (BMF / Pre-Match Expectation):
 * - If oppTeam.firstSwap is null/missing -> returns { bmf = null, pPre = null, bmfPercentage = null, weight = 0.0 }
 * - If oppTeam.finalSeen is null/missing (unrevealed 3rd) -> weight w = 0.75 + meta-average prior (R_bar_swap, R_bar_close)
 * - If all 3 resolved -> weight w = 1.0
 * - S_lead = 0.50 * Rating_1v1(lead, oppLead) + 0.50 * Rating_2v2(lead, oppLead)
 * - S_back = 0.70 * max(Score_A, Score_B) + 0.30 * min(Score_A, Score_B)
 */
internal const val QUALITY_SCHEMA_VER_KT: Int = 3

internal fun classifyLeadZoneKt(leadProb: Double): String = when {
    leadProb >= 0.55 -> "FAVORABLE"
    leadProb < 0.45 -> "UNFAVORABLE"
    else -> "NEUTRAL"
}

internal data class DecisionQualityEqResultKt(
    val eqAvailable: Boolean = false,
    val eqScore: Int? = null,
    val eqRaw: Double? = null,
    val evLost: Double? = null,
    val evLostPct: Double? = null,
    val majorBlunderCount: Int = 0
)

/**
 * Computes outcome-independent Decision Quality (EQ) from Depth-2/3 Expectiminimax `coachAudit.inflections`.
 * Sign guard: `inf.deltaFog = wAfterFog - wBestAltFog` is negative on mistakes, so EV lost is `max(0.0, -deltaFog)`.
 * Formula: EQ_raw = 100.0 * exp(-1.35 * sum(max(0.0, -deltaFog))).
 */
internal fun OverlayService.Companion.computeBattleDecisionQualityEqStatic(
    coachAudit: OverlayService.BattleCoachAuditSummary?
): DecisionQualityEqResultKt {
    if (coachAudit == null || coachAudit.schemaVer < 4) {
        return DecisionQualityEqResultKt(eqAvailable = false)
    }
    var evLost = 0.0
    var majorBlunderCount = 0
    for (inf in coachAudit.inflections) {
        val loss = max(0.0, -inf.deltaFog)
        evLost += loss
        if (loss >= 0.12) majorBlunderCount++
    }
    val eqRaw = 100.0 * kotlin.math.exp(-1.35 * evLost)
    val eqScore = eqRaw.roundToInt().coerceIn(1, 100)
    return DecisionQualityEqResultKt(
        eqAvailable = true,
        eqScore = eqScore,
        eqRaw = (eqRaw * 100.0).roundToInt() / 100.0,
        evLost = (evLost * 10000.0).roundToInt() / 10000.0,
        evLostPct = (evLost * 1000.0).roundToInt() / 10.0,
        majorBlunderCount = majorBlunderCount
    )
}

private fun isValidOppSpeciesNameKt(raw: String?): Boolean {
    val t = raw?.trim().orEmpty()
    if (t.isEmpty()) return false
    val low = t.lowercase()
    return low != "unknown" && low != "waiting..." && low != "no opponents recorded"
}

private fun round4Kt(v: Double): Double = (v * 10000.0).roundToInt() / 10000.0

private fun OverlayService.Companion.buildUserPackedTeamForBmfV2Kt(
    myRoster: Triple<String, String, String>,
    myTeamSlots: List<OverlayService.TeamMember>?,
    normLeague: String
): Array<TempoTurnSimEngine.PackedCombatant> {
    val names = arrayOf(myRoster.first, myRoster.second, myRoster.third)
    return Array(3) { idx ->
        val name = names[idx]
        val slot = myTeamSlots?.getOrNull(idx)
        val isBb = slot?.isBestBuddy == true
        val rec = resolveRecommendedMovesForSpecies(name, normLeague, null, slot?.ivs, isBb)
        val recDefaultIvs = when (normLeague) {
            "MASTER LEAGUE" -> "15/15/15"
            "ULTRA LEAGUE" -> rec?.defaultIvsUl
            else -> rec?.defaultIvsGl
        }
        val rawMember = OverlayService.TeamMember(
            name = slot?.name?.trim()?.takeIf { it.isNotEmpty() } ?: rec?.name ?: name,
            cp = slot?.cp?.takeIf { it > 0 } ?: rec?.defaultCp ?: 1500,
            fastMove = slot?.fastMove?.trim()?.takeIf { it.isNotEmpty() } ?: rec?.defaultFastMove ?: "Quick Attack",
            chargedMove1 = slot?.chargedMove1?.trim()?.takeIf { it.isNotEmpty() } ?: rec?.chargedMove1 ?: "Body Slam",
            chargedMove2 = slot?.chargedMove2?.trim()?.takeIf { it.isNotEmpty() } ?: rec?.chargedMove2 ?: "Surf",
            ivs = slot?.ivs?.takeIf { it.isNotBlank() } ?: recDefaultIvs,
            plusMoveLevel = slot?.plusMoveLevel ?: 4,
            isBestBuddy = isBb,
            megaFormName = slot?.megaFormName
        )
        val scaledMember = resolveMegaScaledMemberStatic(rawMember, normLeague, useRaidHundoMegaIv = false, isBestBuddy = isBb)
        TempoTurnSimEngine.packCombatantCachedForLeague(scaledMember, normLeague, slot?.plusMoveLevel)
    }
}

private fun OverlayService.Companion.buildOppPackedMemberForBmfV2Kt(
    oppName: String,
    oppObservedMoves: List<OpponentObservedMoves>?,
    normLeague: String
): TempoTurnSimEngine.PackedCombatant {
    val cleanKey = coachCleanSpeciesKeyKt(oppName)
    val obs = oppObservedMoves?.find {
        it.species.equals(oppName, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == cleanKey
    }
    val customIvs = obs?.bestGuessIvs?.trim()?.takeIf { it.isNotEmpty() }
    val rec = resolveRecommendedMovesForSpecies(oppName, normLeague, null, customIvs, false)
    val recDefaultIvs = when (normLeague) {
        "MASTER LEAGUE" -> "15/15/15"
        "ULTRA LEAGUE" -> rec?.defaultIvsUl
        else -> rec?.defaultIvsGl
    }
    val obsFast = obs?.fastMove?.trim().orEmpty()
    val obsC1 = obs?.chargedMoves?.getOrNull(0)?.trim().orEmpty()
    val obsC2 = obs?.chargedMoves?.getOrNull(1)?.trim().orEmpty()
    val c1 = obsC1.ifEmpty { rec?.chargedMove1 ?: "Body Slam" }
    val c2 = obsC2.ifEmpty {
        val rc2 = rec?.chargedMove2
        if (!rc2.isNullOrBlank() && !rc2.equals(c1, ignoreCase = true)) rc2 else (rec?.chargedMove1 ?: "Surf")
    }
    val rawMember = OverlayService.TeamMember(
        name = rec?.name ?: oppName,
        cp = obs?.observedCp?.takeIf { it > 0 } ?: rec?.defaultCp ?: 1500,
        fastMove = obsFast.ifEmpty { rec?.defaultFastMove ?: "Quick Attack" },
        chargedMove1 = c1,
        chargedMove2 = c2,
        ivs = customIvs ?: recDefaultIvs,
        plusMoveLevel = 4,
        isBestBuddy = false
    )
    val scaledMember = resolveMegaScaledMemberStatic(rawMember, normLeague, useRaidHundoMegaIv = false, isBestBuddy = false)
    return TempoTurnSimEngine.packCombatantCachedForLeague(scaledMember, normLeague)
}

/**
 * Phase 1: Blind Matchup Favorability v2 (3v3 Sim / IV-Aware BMF v2 + Lead P Split)
 */
internal fun OverlayService.Companion.calculateBlindMatchupFavorabilityStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    myTeamSlots: List<TeamMember>? = null,
    metaPool: List<String>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    archetype: String? = null,
    battleDurationSec: Double? = null
): BlindMatchupFavorabilityResult {
    val normLeague = normalizeLeagueKeyStatic(league)
    val fallbackMons = getTopMetaPoolForLeagueStatic(normLeague).take(3)
    val myLead = myTeam.getOrNull(0)?.trim()?.takeIf { it.isNotEmpty() } ?: fallbackMons.getOrElse(0) { "Azumarill" }
    val mySwap = myTeam.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() } ?: myLead
    val myClose = myTeam.getOrNull(2)?.trim()?.takeIf { it.isNotEmpty() } ?: mySwap

    val oppLead = oppTeam.getOrNull(0)?.trim().orEmpty()
    val oppSwap = oppTeam.getOrNull(1)?.trim().orEmpty()
    val oppClose = oppTeam.getOrNull(2)?.trim().orEmpty()

    if (!isValidOppSpeciesNameKt(oppLead)) {
        return BlindMatchupFavorabilityResult(
            schemaVer = QUALITY_SCHEMA_VER_KT,
            bmf = null,
            pPre = null,
            leadProb = null,
            leadZone = "NEUTRAL",
            bmfPercentage = null,
            weight = 0.0,
            sLead = null,
            sBack = null,
            compositeM = null,
            isUnrevealedThird = false,
            isOneMonConcede = false
        )
    }

    if (!isValidOppSpeciesNameKt(oppSwap)) {
        if (battleDurationSec != null && battleDurationSec < 15.0) {
            return BlindMatchupFavorabilityResult(
                schemaVer = QUALITY_SCHEMA_VER_KT,
                bmf = null,
                pPre = null,
                leadProb = null,
                leadZone = "NEUTRAL",
                bmfPercentage = null,
                weight = 0.0,
                sLead = null,
                sBack = null,
                compositeM = null,
                isUnrevealedThird = false,
                isOneMonConcede = false
            )
        }
        val myPacked = buildUserPackedTeamForBmfV2Kt(Triple(myLead, mySwap, myClose), myTeamSlots, normLeague)
        val oppLeadP = buildOppPackedMemberForBmfV2Kt(oppLead, oppObservedMoves, normLeague)
        val leadRes = TempoTurnSimEngine.evaluateLead1v1And2v2SimZeroGc(myPacked[0], oppLeadP)
        val lp = leadRes.leadProb
        return BlindMatchupFavorabilityResult(
            schemaVer = QUALITY_SCHEMA_VER_KT,
            bmf = lp,
            pPre = lp,
            leadProb = lp,
            leadZone = classifyLeadZoneKt(lp),
            bmfPercentage = (lp * 1000.0).roundToInt() / 10.0,
            weight = 0.5,
            sLead = leadRes.sLead,
            sBack = leadRes.sLead,
            compositeM = leadRes.sLead,
            isUnrevealedThird = false,
            isOneMonConcede = true
        )
    }

    val unrevealedThird = !isValidOppSpeciesNameKt(oppClose)
    val weight = if (unrevealedThird) 0.75 else 1.0

    val myPacked = buildUserPackedTeamForBmfV2Kt(Triple(myLead, mySwap, myClose), myTeamSlots, normLeague)
    val oppLeadP = buildOppPackedMemberForBmfV2Kt(oppLead, oppObservedMoves, normLeague)
    val oppSwapP = buildOppPackedMemberForBmfV2Kt(oppSwap, oppObservedMoves, normLeague)

    val oppThirds: List<Pair<TempoTurnSimEngine.PackedCombatant, Double>> = if (!unrevealedThird) {
        listOf(buildOppPackedMemberForBmfV2Kt(oppClose, oppObservedMoves, normLeague) to 1.0)
    } else {
        val activePool = if (!metaPool.isNullOrEmpty()) metaPool else getTopMetaPoolForLeagueStatic(normLeague)
        val priors = selectCorrelatedBacklinePriorsKt(listOf(oppLead, oppSwap), activePool, normLeague)
        priors.take(5).mapIndexed { idx, sp ->
            buildOppPackedMemberForBmfV2Kt(sp, null, normLeague) to CORRELATED_PRIOR_WEIGHTS_KT.getOrElse(idx) { 0.12 }
        }
    }

    val sim3v3 = TempoTurnSimEngine.evaluateMatchup3v3BmfV2ZeroGc(
        myTeam = myPacked,
        oppLead = oppLeadP,
        oppSwap = oppSwapP,
        oppThirds = oppThirds,
        archetype = archetype ?: "ABC"
    )

    return BlindMatchupFavorabilityResult(
        schemaVer = QUALITY_SCHEMA_VER_KT,
        bmf = sim3v3.bmfV2,
        pPre = sim3v3.bmfV2,
        leadProb = sim3v3.leadProb,
        leadZone = classifyLeadZoneKt(sim3v3.leadProb),
        bmfPercentage = (sim3v3.bmfV2 * 1000.0).roundToInt() / 10.0,
        weight = weight,
        sLead = sim3v3.sLead,
        sBack = sim3v3.ev3v3,
        compositeM = sim3v3.ev3v3,
        isUnrevealedThird = unrevealedThird,
        isOneMonConcede = false
    )
}

/**
 * Phase 2: Dynamic Execution WAE Engine (Zero-Gap Additive Attribution)
 *
 * - If event timeline data is absent (e.g., manual entries or legacy matches), sets P_exec = P_pre.
 * - If timeline events exist:
 *   - Partitions the battle duration into active head-to-head intervals k bounded by swap and faint timestamps.
 *   - For each interval, resolves the active pairing's asymmetric shield rating
 *     R_k = Rating_{s_user v s_opp}(userActive, oppActive) using discrete shield counts at that timestamp.
 *   - Weights each interval by its fractional duration tau_k = Delta_t_k / t_total:
 *       S_actual = sum(tau_k * R_k)
 *       P_exec = 1 / (1 + exp(-0.006 * (S_actual - 500)))
 * - Total WAE (Zero-Gap): Result - P_pre = (P_exec - P_pre) + (Result - P_exec)
 */
internal fun OverlayService.Companion.calculateDynamicExecutionWAEStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    result: String = "WIN",
    timelineEvents: List<BattleTimelineEvent>? = null,
    totalDurationSec: Double? = null,
    explicitUserFaints: Int? = null,
    explicitOppFaints: Int? = null,
    explicitUserShieldsRemaining: Int? = null,
    explicitOppShieldsRemaining: Int? = null,
    myTeamSlots: List<TeamMember>? = null,
    metaPool: List<String>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    archetype: String? = null,
    precomputedBmf: BlindMatchupFavorabilityResult? = null
): DynamicExecutionWAEResult? {
    val bmfRes = precomputedBmf ?: calculateBlindMatchupFavorabilityStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        myTeamSlots = myTeamSlots,
        metaPool = metaPool,
        oppObservedMoves = oppObservedMoves,
        archetype = archetype,
        battleDurationSec = totalDurationSec
    )
    val pPre = bmfRes.pPre ?: return null
    val leadProb = bmfRes.leadProb ?: pPre
    val leadZone = bmfRes.leadZone
    val leadLuck = round4Kt(leadProb - 0.5)
    val backlineLuck = round4Kt(pPre - leadProb)
    val weight = bmfRes.weight
    if (weight <= 0.0) return null

    val fallbackMons = getTopMetaPoolForLeagueStatic(league).take(3)
    val myLead = myTeam.getOrNull(0)?.trim()?.takeIf { it.isNotEmpty() } ?: fallbackMons.getOrElse(0) { "Azumarill" }
    val mySwap = myTeam.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() } ?: fallbackMons.getOrElse(1) { "Clodsire" }
    val myClose = myTeam.getOrNull(2)?.trim()?.takeIf { it.isNotEmpty() } ?: fallbackMons.getOrElse(2) { "Feraligatr" }
    val myRoster = listOf(myLead, mySwap, myClose).filter { it.isNotEmpty() }

    val oppLead = oppTeam.getOrNull(0)?.trim().orEmpty()
    val oppSwap = oppTeam.getOrNull(1)?.trim().orEmpty()
    val oppClose = oppTeam.getOrNull(2)?.trim().orEmpty()
    val oppRoster = listOf(oppLead, oppSwap, oppClose).filter { it.isNotEmpty() }

    fun resolveUserSlotOverrides(monName: String): TeamMember? {
        val base = FormResolver.extractBaseSpecies(monName)
        return myTeamSlots?.find {
            it.name.equals(monName, ignoreCase = true) ||
                FormResolver.extractBaseSpecies(it.name).equals(base, ignoreCase = true)
        }
    }

    val hasTimeline = !timelineEvents.isNullOrEmpty()
    val rawIntervals = mutableListOf<ExecutionIntervalSegment>()

    var sActual: Double? = null
    var pExec = pPre

    var derivedUserFaints = 0
    var derivedOppFaints = 0
    var runningUserShields = 2
    var runningOppShields = 2

    if (!timelineEvents.isNullOrEmpty()) {
        val sortedEvents = timelineEvents.sortedBy { max(0.0, it.t) }

        var userActive = myLead
        var oppActive = oppLead
        var intervalStartT = 0.0
        var intervalUserShields = 2
        var intervalOppShields = 2

        val userFaintedNames = mutableSetOf<String>()
        val oppFaintedNames = mutableSetOf<String>()

        for (ev in sortedEvents) {
            val evT = max(0.0, ev.t)
            val evType = ev.type.uppercase()
            val evActor = ev.actor.lowercase()

            if (evType == "SHIELD") {
                runningUserShields = ev.userShieldsRemaining.coerceIn(0, 2)
                runningOppShields = ev.oppShieldsRemaining.coerceIn(0, 2)
                val activeMon = (ev.activePokemon ?: ev.pokemonShielded)?.trim().orEmpty()
                if (activeMon.isNotEmpty()) {
                    if (evActor == "user") userActive = activeMon
                    else if (evActor == "opp") oppActive = activeMon
                }
                if (kotlin.math.abs(evT - intervalStartT) < 1e-6) {
                    intervalUserShields = runningUserShields
                    intervalOppShields = runningOppShields
                }
                continue
            }

            if (evType == "SWAP" || evType == "FAINT") {
                if (evT > intervalStartT) {
                    val duration = evT - intervalStartT
                    val uSlot = resolveUserSlotOverrides(userActive)
                    val rVal = calculateMatchupRatingStatic(
                        myName = userActive,
                        oppName = oppActive,
                        userShields = intervalUserShields,
                        oppShields = intervalOppShields,
                        league = league,
                        myFastMove = uSlot?.fastMove,
                        myCharged1 = uSlot?.chargedMove1,
                        myCharged2 = uSlot?.chargedMove2,
                        myCp = uSlot?.cp,
                        myIvs = uSlot?.ivs,
                        myPlusMoveLevel = uSlot?.plusMoveLevel,
                        myIsBestBuddy = uSlot?.isBestBuddy == true
                    ).toDouble()
                    rawIntervals.add(
                        ExecutionIntervalSegment(
                            tStart = intervalStartT,
                            tEnd = evT,
                            duration = duration,
                            tau = 0.0,
                            userActive = userActive,
                            oppActive = oppActive,
                            userShields = intervalUserShields,
                            oppShields = intervalOppShields,
                            rating = rVal
                        )
                    )
                }

                runningUserShields = ev.userShieldsRemaining.coerceIn(0, 2)
                runningOppShields = ev.oppShieldsRemaining.coerceIn(0, 2)

                if (evType == "FAINT") {
                    if (evActor == "user") {
                        derivedUserFaints++
                        val faintedMon = (ev.pokemonFainted ?: ev.pokemonOut ?: userActive).trim()
                        if (faintedMon.isNotEmpty()) userFaintedNames.add(faintedMon.lowercase())
                        val explicitIn = ev.pokemonIn?.trim().orEmpty()
                        if (explicitIn.isNotEmpty()) {
                            userActive = explicitIn
                        } else {
                            val replacement = myRoster.find { !userFaintedNames.contains(it.lowercase()) }
                            if (replacement != null) userActive = replacement
                        }
                    } else {
                        derivedOppFaints++
                        val faintedMon = (ev.pokemonFainted ?: ev.pokemonOut ?: oppActive).trim()
                        if (faintedMon.isNotEmpty()) oppFaintedNames.add(faintedMon.lowercase())
                        val explicitIn = ev.pokemonIn?.trim().orEmpty()
                        if (explicitIn.isNotEmpty()) {
                            oppActive = explicitIn
                        } else {
                            val replacement = oppRoster.find { !oppFaintedNames.contains(it.lowercase()) }
                            if (replacement != null) oppActive = replacement
                        }
                    }
                } else if (evType == "SWAP") {
                    val nextMon = ev.pokemonIn?.trim().orEmpty()
                    if (nextMon.isNotEmpty()) {
                        if (evActor == "user") userActive = nextMon
                        else oppActive = nextMon
                    }
                }

                intervalStartT = evT
                intervalUserShields = runningUserShields
                intervalOppShields = runningOppShields
            }
        }

        val maxEventT = sortedEvents.maxOfOrNull { max(0.0, it.t) } ?: 0.0
        val resolvedTotalDuration = if (totalDurationSec != null && totalDurationSec > maxEventT) {
            totalDurationSec
        } else {
            maxEventT
        }

        if (resolvedTotalDuration > intervalStartT) {
            val duration = resolvedTotalDuration - intervalStartT
            val uSlot = resolveUserSlotOverrides(userActive)
            val rVal = calculateMatchupRatingStatic(
                myName = userActive,
                oppName = oppActive,
                userShields = intervalUserShields,
                oppShields = intervalOppShields,
                league = league,
                myFastMove = uSlot?.fastMove,
                myCharged1 = uSlot?.chargedMove1,
                myCharged2 = uSlot?.chargedMove2,
                myCp = uSlot?.cp,
                myIvs = uSlot?.ivs,
                myPlusMoveLevel = uSlot?.plusMoveLevel,
                myIsBestBuddy = uSlot?.isBestBuddy == true
            ).toDouble()
            rawIntervals.add(
                ExecutionIntervalSegment(
                    tStart = intervalStartT,
                    tEnd = resolvedTotalDuration,
                    duration = duration,
                    tau = 0.0,
                    userActive = userActive,
                    oppActive = oppActive,
                    userShields = intervalUserShields,
                    oppShields = intervalOppShields,
                    rating = rVal
                )
            )
        }

        val totalPartitionDuration = rawIntervals.sumOf { it.duration }
        if (totalPartitionDuration > 0.0 && rawIntervals.isNotEmpty()) {
            val computedSActual = rawIntervals.sumOf { iv ->
                val tau = iv.duration / totalPartitionDuration
                tau * iv.rating
            }
            sActual = (computedSActual * 100.0).roundToInt() / 100.0
            pExec = 1.0 / (1.0 + kotlin.math.exp(-0.006 * (computedSActual - 500.0)))
        }
    }

    val totalPartitionDuration = rawIntervals.sumOf { it.duration }
    val finalIntervals = rawIntervals.map { iv ->
        iv.copy(tau = if (totalPartitionDuration > 0.0) iv.duration / totalPartitionDuration else 0.0)
    }

    val userFaints = (explicitUserFaints ?: derivedUserFaints).coerceIn(0, 3)
    val oppFaints = (explicitOppFaints ?: derivedOppFaints).coerceIn(0, 3)
    val userShieldsRemaining = (explicitUserShieldsRemaining ?: if (hasTimeline) runningUserShields else 0).coerceIn(0, 2)
    val oppShieldsRemaining = (explicitOppShieldsRemaining ?: if (hasTimeline) runningOppShields else 0).coerceIn(0, 2)

    val isWin = result.equals("WIN", ignoreCase = true)
    val numericResult = if (isWin) 1.0 else 0.0
    val roundedPExec = round4Kt(pExec)
    val totalWae = round4Kt(numericResult - pPre)
    val alignFlipWae = round4Kt(roundedPExec - pPre)
    val closeoutWae = round4Kt(totalWae - alignFlipWae)
    val weightedResidual = round4Kt(totalWae * weight)

    return DynamicExecutionWAEResult(
        schemaVer = QUALITY_SCHEMA_VER_KT,
        execWae = totalWae,
        weightedResidual = weightedResidual,
        pExec = roundedPExec,
        pPre = pPre,
        leadProb = leadProb,
        leadZone = leadZone,
        leadLuck = leadLuck,
        backlineLuck = backlineLuck,
        alignFlipWae = alignFlipWae,
        closeoutWae = closeoutWae,
        isOneMonConcede = bmfRes.isOneMonConcede,
        sActual = sActual,
        deltaQBase = totalWae,
        deltaQFinal = totalWae,
        weight = weight,
        faintMarginScaled = false,
        shieldPenaltyApplied = 0.0,
        userFaints = userFaints,
        oppFaints = oppFaints,
        userShieldsRemaining = userShieldsRemaining,
        oppShieldsRemaining = oppShieldsRemaining,
        intervals = finalIntervals
    )
}

internal fun OverlayService.Companion.computeContextualEventFlagsStatic(
    result: String,
    userShieldsRemaining: Int?,
    oppShieldsRemaining: Int?,
    userFaints: Int?,
    isUnrevealedThird: Boolean,
    isOneMonConcede: Boolean = false
): List<String> {
    val isWin = result.equals("WIN", ignoreCase = true)
    val flags = mutableListOf<String>()

    if (!isWin) {
        if (userShieldsRemaining == 2) {
            flags.add("⚠️ Double Shield Pocket")
        } else if (userShieldsRemaining == 1) {
            flags.add("⚠️ Shield in Pocket")
        }
    } else {
        if (userFaints == 0) {
            flags.add("🧹 Clean Sweep")
        }
        if (userShieldsRemaining != null && oppShieldsRemaining != null && userShieldsRemaining > oppShieldsRemaining) {
            flags.add("🛡️ Shield Advantage")
        }
    }

    if (isOneMonConcede) {
        flags.add("⚡ 50% Conf")
    } else if (isUnrevealedThird) {
        flags.add("⚡ 75% Conf")
    }

    return flags
}

internal fun OverlayService.Companion.calculateBattleQuality(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    result: String = "WIN",
    myTeamSlots: List<TeamMember>? = null,
    metaPool: List<String>? = null,
    timelineEvents: List<BattleTimelineEvent>? = null,
    totalDurationSec: Double? = null,
    explicitUserFaints: Int? = null,
    explicitOppFaints: Int? = null,
    explicitUserShieldsRemaining: Int? = null,
    explicitOppShieldsRemaining: Int? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    archetype: String? = null
): BattleQualityMetadata? {
    val bmfRes = calculateBlindMatchupFavorabilityStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        myTeamSlots = myTeamSlots,
        metaPool = metaPool,
        oppObservedMoves = oppObservedMoves,
        archetype = archetype,
        battleDurationSec = totalDurationSec
    )
    val pPre = bmfRes.pPre ?: return null
    val leadProb = bmfRes.leadProb ?: pPre
    val leadZone = bmfRes.leadZone
    val bmfPct = bmfRes.bmfPercentage ?: return null
    val sLead = bmfRes.sLead ?: return null
    val sBack = bmfRes.sBack ?: return null
    val mScore = bmfRes.compositeM ?: return null
    if (bmfRes.weight <= 0.0) return null

    val execRes = calculateDynamicExecutionWAEStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        result = result,
        timelineEvents = timelineEvents,
        totalDurationSec = totalDurationSec,
        explicitUserFaints = explicitUserFaints,
        explicitOppFaints = explicitOppFaints,
        explicitUserShieldsRemaining = explicitUserShieldsRemaining,
        explicitOppShieldsRemaining = explicitOppShieldsRemaining,
        myTeamSlots = myTeamSlots,
        metaPool = metaPool,
        oppObservedMoves = oppObservedMoves,
        archetype = archetype,
        precomputedBmf = bmfRes
    ) ?: return null

    val pWin = execRes.pExec
    val isWin = result.equals("WIN", ignoreCase = true)

    // Phase 3: Primary Performance Badges derived from P_pre (BMF)
    val (badgeLabel, badgeColorHex) = if (isWin) {
        when {
            pPre < 0.40 -> "Clutch Win" to "#22d3ee"
            pPre <= 0.60 -> "Skill Win" to "#4ade80"
            else -> "Expected Win" to "#94a3b8"
        }
    } else {
        when {
            pPre > 0.60 -> "Blunder Loss" to "#f43f5e"
            pPre >= 0.40 -> "Tough Loss" to "#fb923c"
            else -> "Expected Loss" to "#94a3b8"
        }
    }

    val hasTimeline = !timelineEvents.isNullOrEmpty()
    val hasExplicitFaints = explicitUserFaints != null
    val hasExplicitShields = explicitUserShieldsRemaining != null || explicitOppShieldsRemaining != null

    val contextualFlags = computeContextualEventFlagsStatic(
        result = result,
        userShieldsRemaining = if (hasTimeline || hasExplicitShields) execRes.userShieldsRemaining else null,
        oppShieldsRemaining = if (hasTimeline || hasExplicitShields) execRes.oppShieldsRemaining else null,
        userFaints = if (hasTimeline || hasExplicitFaints) execRes.userFaints else null,
        isUnrevealedThird = bmfRes.isUnrevealedThird,
        isOneMonConcede = bmfRes.isOneMonConcede
    )

    return BattleQualityMetadata(
        schemaVer = QUALITY_SCHEMA_VER_KT,
        bmfScore = pPre,
        pPre = pPre,
        leadProb = leadProb,
        leadZone = leadZone,
        leadLuck = execRes.leadLuck,
        backlineLuck = execRes.backlineLuck,
        alignFlipWae = execRes.alignFlipWae,
        closeoutWae = execRes.closeoutWae,
        bmfPercentage = bmfPct,
        sActual = execRes.sActual,
        pExec = execRes.pExec,
        execWae = execRes.execWae,
        pWin = pWin,
        expWinPct = (pWin * 100.0).roundToInt(),
        deltaQ = execRes.execWae,
        weight = bmfRes.weight,
        weightedResidual = execRes.weightedResidual,
        badgeLabel = badgeLabel,
        badgeColorHex = badgeColorHex,
        badges = listOf(badgeLabel),
        contextualFlags = contextualFlags,
        flags = contextualFlags,
        unrevealedThird = bmfRes.isUnrevealedThird,
        isOneMonConcede = bmfRes.isOneMonConcede,
        sLead = sLead,
        sBack = sBack,
        compositeScore = mScore,
        faintMarginScaled = false,
        shieldPenaltyApplied = 0.0,
        userFaints = execRes.userFaints,
        oppFaints = execRes.oppFaints,
        userShieldsRemaining = execRes.userShieldsRemaining,
        oppShieldsRemaining = execRes.oppShieldsRemaining
    )
}

private val METRICS_V2_ENTRY_LOCK_KT = Any()
private val METRICS_V2_ENTRY_CACHE_KT = java.util.LinkedHashMap<String, OverlayService.BattleQualityMetadata?>(4096)

private fun adaptSyntheticQualityToV2Kt(
    q: OverlayService.BattleQualityMetadata,
    result: String
): OverlayService.BattleQualityMetadata {
    val isWin = result.equals("WIN", ignoreCase = true)
    val numericResult = if (isWin) 1.0 else 0.0
    val pPre = round4Kt(q.pPre)
    val leadProb = round4Kt(if (q.schemaVer >= 2) q.leadProb else pPre)
    val pExec = round4Kt(q.pExec)
    val totalWae = round4Kt(numericResult - pPre)
    val alignFlipWae = round4Kt(pExec - pPre)
    val closeoutWae = round4Kt(totalWae - alignFlipWae)
    val leadLuck = round4Kt(leadProb - 0.5)
    val backlineLuck = round4Kt(pPre - leadProb)
    val weight = q.weight
    val (badgeLabel, badgeColorHex) = if (isWin) {
        when {
            pPre < 0.40 -> "Clutch Win" to "#22d3ee"
            pPre <= 0.60 -> "Skill Win" to "#4ade80"
            else -> "Expected Win" to "#94a3b8"
        }
    } else {
        when {
            pPre > 0.60 -> "Blunder Loss" to "#f43f5e"
            pPre >= 0.40 -> "Tough Loss" to "#fb923c"
            else -> "Expected Loss" to "#94a3b8"
        }
    }
    return q.copy(
        schemaVer = QUALITY_SCHEMA_VER_KT,
        bmfScore = pPre,
        pPre = pPre,
        bmfPercentage = (pPre * 1000.0).roundToInt() / 10.0,
        leadProb = leadProb,
        leadZone = classifyLeadZoneKt(leadProb),
        leadLuck = leadLuck,
        backlineLuck = backlineLuck,
        alignFlipWae = alignFlipWae,
        closeoutWae = closeoutWae,
        pExec = pExec,
        pWin = pExec,
        execWae = totalWae,
        deltaQ = totalWae,
        weightedResidual = round4Kt(totalWae * weight),
        badgeLabel = badgeLabel,
        badgeColorHex = badgeColorHex,
        badges = listOf(badgeLabel),
        faintMarginScaled = false,
        shieldPenaltyApplied = 0.0
    )
}

private data class EntryQualityContextKt(
    val isNowWin: Boolean,
    val matchedPreset: TeamPreset?,
    val leagueStr: String,
    val myMons: List<String>,
    val oppsList: List<String>,
    val safeTimeline: List<BattleTimelineEvent>,
    val cacheKey: String
)

private fun OverlayService.Companion.buildEntryQualityContextKt(
    entry: BattleLogEntry,
    presets: List<TeamPreset>,
    timelineOverride: List<BattleTimelineEvent>?
): EntryQualityContextKt {
    val isNowWin = entry.result.equals("WIN", ignoreCase = true)
    val safePresetId = entry.presetId.orEmpty()
    val safeTeamName = entry.userTeamName.orEmpty()
    val matchedPreset = presets.find {
        (safePresetId.isNotBlank() && it.id == safePresetId) ||
            (safeTeamName.isNotBlank() && it.name.equals(safeTeamName, ignoreCase = true))
    }
    val oppsList = entry.opponents.map { it.trim() }.filter { it.isNotEmpty() }
    val leagueStr = entry.league.ifBlank { "GREAT LEAGUE" }
    val rawUserMons = entry.userPokemon.map { it.trim() }.filter { it.isNotEmpty() }
    val myMons = when {
        rawUserMons.size >= 3 -> rawUserMons
        matchedPreset != null && matchedPreset.pokemon.isNotEmpty() -> matchedPreset.pokemon.map { it.name }
        rawUserMons.isNotEmpty() -> rawUserMons
        else -> getTopMetaPoolForLeagueStatic(leagueStr).take(3)
    }
    val safeTimeline = timelineOverride ?: entry.timelineEvents
    val obsSig = entry.oppObservedMoves.orEmpty().joinToString(",") {
        "${it.species}:${it.fastMove.orEmpty()}:${it.chargedMoves.joinToString("/")}:${it.observedCp ?: ""}:${it.bestGuessIvs.orEmpty()}"
    }
    val cacheKey = if (entry.id.isNotBlank()) {
        "${entry.id}|${entry.updatedAt}|${if (isNowWin) "W" else "L"}|${normalizeLeagueKeyStatic(leagueStr)}|${matchedPreset?.id ?: safePresetId}|${myMons.joinToString(",")}|${oppsList.joinToString(",")}|${entry.battleDurationSec ?: ""}|$obsSig|${safeTimeline.size}"
    } else ""
    return EntryQualityContextKt(
        isNowWin = isNowWin,
        matchedPreset = matchedPreset,
        leagueStr = leagueStr,
        myMons = myMons,
        oppsList = oppsList,
        safeTimeline = safeTimeline,
        cacheKey = cacheKey
    )
}

private fun isSyntheticLegacyQualityKt(q: OverlayService.BattleQualityMetadata): Boolean {
    return q.sLead == 500.0 &&
        q.sBack == 500.0 &&
        ((q.schemaVer < QUALITY_SCHEMA_VER_KT && kotlin.math.abs(q.pPre - 0.5) > 1e-4) ||
            q.badges.isEmpty())
}

internal fun OverlayService.Companion.isEntryMetricsV2ResolvedStatic(
    entry: BattleLogEntry,
    presets: List<TeamPreset> = emptyList(),
    timelineOverride: List<BattleTimelineEvent>? = null,
    requirePersisted: Boolean = false
): Boolean {
    val firstValidOpp = entry.opponents.firstOrNull { it.trim().isNotEmpty() }
    if (!isValidOppSpeciesNameKt(firstValidOpp)) return true
    val isNowWin = entry.result.equals("WIN", ignoreCase = true)
    val existingQ = entry.quality
    if (existingQ != null && existingQ.schemaVer == QUALITY_SCHEMA_VER_KT && (existingQ.deltaQ >= 0.0) == isNowWin) {
        return true
    }
    if (existingQ != null && isSyntheticLegacyQualityKt(existingQ)) {
        return true
    }
    if (!requirePersisted) {
        val ctx = buildEntryQualityContextKt(entry, presets, timelineOverride)
        if (ctx.cacheKey.isNotEmpty()) {
            synchronized(METRICS_V2_ENTRY_LOCK_KT) {
                if (METRICS_V2_ENTRY_CACHE_KT.containsKey(ctx.cacheKey)) {
                    return true
                }
            }
        }
    }
    return false
}

internal fun OverlayService.Companion.resolveLogEntryQualityStatic(
    entry: BattleLogEntry,
    presets: List<TeamPreset> = emptyList(),
    timelineOverride: List<BattleTimelineEvent>? = null,
    cacheOnly: Boolean = false
): OverlayService.BattleQualityMetadata? {
    val isNowWin = entry.result.equals("WIN", ignoreCase = true)
    val existingQ = entry.quality
    if (existingQ != null && existingQ.schemaVer == QUALITY_SCHEMA_VER_KT) {
        val wasCachedWin = existingQ.deltaQ >= 0.0
        if (wasCachedWin == isNowWin) {
            return existingQ
        }
    }
    if (existingQ != null && isSyntheticLegacyQualityKt(existingQ)) {
        return adaptSyntheticQualityToV2Kt(existingQ, entry.result)
    }

    val ctx = buildEntryQualityContextKt(entry, presets, timelineOverride)
    val cacheKey = ctx.cacheKey
    if (cacheKey.isNotEmpty()) {
        synchronized(METRICS_V2_ENTRY_LOCK_KT) {
            if (METRICS_V2_ENTRY_CACHE_KT.containsKey(cacheKey)) {
                return METRICS_V2_ENTRY_CACHE_KT[cacheKey]
            }
        }
    }

    if (cacheOnly) {
        return existingQ?.let { adaptSyntheticQualityToV2Kt(it, entry.result) }
    }

    val serviceSlots = ctx.matchedPreset?.pokemon?.map {
        TeamMember(
            name = it.name,
            cp = it.cp,
            fastMove = it.fastMove,
            chargedMove1 = it.chargedMove1,
            chargedMove2 = it.chargedMove2,
            ivs = it.ivs,
            plusMoveLevel = it.plusMoveLevel,
            isBestBuddy = it.isBestBuddy,
            builtPokemonId = it.builtPokemonId,
            megaFormName = it.megaFormName
        )
    }

    val hasTimeline = ctx.safeTimeline.isNotEmpty()
    val computed = calculateBattleQuality(
        myTeam = ctx.myMons,
        oppTeam = ctx.oppsList,
        league = ctx.leagueStr,
        result = if (isNowWin) "WIN" else "LOSS",
        myTeamSlots = serviceSlots,
        timelineEvents = ctx.safeTimeline.takeIf { it.isNotEmpty() },
        totalDurationSec = entry.battleDurationSec,
        explicitUserFaints = entry.userFaints ?: (if (hasTimeline) existingQ?.userFaints else null),
        explicitOppFaints = entry.oppFaints ?: (if (hasTimeline) existingQ?.oppFaints else null),
        explicitUserShieldsRemaining = entry.userShieldsRemaining ?: (if (hasTimeline) existingQ?.userShieldsRemaining else null),
        explicitOppShieldsRemaining = entry.oppShieldsRemaining ?: (if (hasTimeline) existingQ?.oppShieldsRemaining else null),
        oppObservedMoves = entry.oppObservedMoves,
        archetype = ctx.matchedPreset?.archetype
    )

    if (cacheKey.isNotEmpty()) {
        synchronized(METRICS_V2_ENTRY_LOCK_KT) {
            if (METRICS_V2_ENTRY_CACHE_KT.size >= 4096) {
                val it = METRICS_V2_ENTRY_CACHE_KT.entries.iterator()
                if (it.hasNext()) { it.next(); it.remove() }
            }
            METRICS_V2_ENTRY_CACHE_KT[cacheKey] = computed
        }
    }
    return computed
}

internal fun OverlayService.Companion.calculateAggregateWAEStatic(qualities: List<BattleQualityMetadata?>): AggregateWAEResult {
    var weightedWaeSum = 0.0
    var weightedLuckSum = 0.0
    var totalWeight = 0.0
    var rankedCount = 0

    for (q in qualities) {
        if (q == null || q.weight <= 0.0) continue
        weightedWaeSum += q.weight * q.execWae
        weightedLuckSum += q.weight * q.pPre
        totalWeight += q.weight
        rankedCount++
    }

    if (totalWeight <= 0.0 || rankedCount == 0) {
        return AggregateWAEResult(
            waePct = 0.0,
            formatted = "—%",
            isPositive = true,
            luckPct = 50.0,
            luckFormatted = "—%",
            rankedCount = 0,
            totalWeight = 0.0
        )
    }

    val rawWaePct = (weightedWaeSum / totalWeight) * 100.0
    val roundedWae = (rawWaePct * 10.0).roundToInt() / 10.0
    val isPositive = roundedWae >= 0.0
    val sign = if (roundedWae >= 0.0) "+" else "-"
    val formatted = String.format(java.util.Locale.US, "%s%.1f%%", sign, kotlin.math.abs(roundedWae))

    val rawLuckPct = (weightedLuckSum / totalWeight) * 100.0
    val roundedLuck = (rawLuckPct * 10.0).roundToInt() / 10.0
    val luckFormatted = String.format(java.util.Locale.US, "%.1f%%", roundedLuck)

    return AggregateWAEResult(
        waePct = roundedWae,
        formatted = formatted,
        isPositive = isPositive,
        luckPct = roundedLuck,
        luckFormatted = luckFormatted,
        rankedCount = rankedCount,
        totalWeight = totalWeight
    )
}

// =============================================================================
// Phase 1 Coaching Engine & Hybrid OTA Coach Model Pack (`coach-model-v1`)
// =============================================================================

internal data class CoachWinProbWeightsKt(
    val bias: Double = 0.0,
    val activeBr: Double = 0.1,
    val activeHp: Double = 0.5347,
    val activeEnergyReady: Double = 0.4451,
    val shieldLead: Double = 0.2518,
    val shieldMid: Double = 0.4024,
    val shieldEnd: Double = 0.6375,
    val aliveDiff: Double = 0.9127,
    val totalHpDiff: Double = 0.6852,
    val backlineAlign: Double = 0.1665,
    val swapLock: Double = 0.3582,
    val buffStageNet: Double = 0.5073,
    val koRace: Double = 0.3849,
    val benchBankedEnergy: Double = 0.2637,
    val switchAdvantage: Double = 0.1412
)

internal data class CoachLeagueCalibrationEntryKt(
    val scale: Double = 1.0,
    val bias: Double = 0.0,
    val battles: Int = 0
)

internal data class CoachShieldPolicyWeightsKt(
    val dmgFracOfHp: Double = 0.4539,
    val rawDmgFrac: Double = 0.3774,
    val isLethal: Double = 0.7853,
    val has2Shields: Double = 0.301,
    val isBaitMove: Double = -0.4752,
    val oppEnergyReady: Double = 0.2665
)

internal data class CoachShieldPolicyKt(
    val sampleCount: Int = 1269,
    val shieldRatePct: Double = 40.7,
    val bias: Double = -1.1851,
    val weights: CoachShieldPolicyWeightsKt = CoachShieldPolicyWeightsKt()
)

internal data class CoachOppStrategyProfileKt(
    val baitRateWithShields: Double = 0.706,
    val nukeRateNoShields: Double = 0.35,
    val counterSwapBrDropMedian: Int = 114,
    val minimaxRationalityAlpha: Double = 0.65,
    val oppCatchAttemptRate: Double = 0.095,
    val oppOptimalTimingRate: Double = 0.92
)

internal data class CoachTacticalThresholdsKt(
    val abbLeadStayMinBr: Int = 560,
    val abbBaitMinBr: Int = 465,
    val abcLeadStayMinBr: Int = 550,
    val abcSoftLoseMinBr: Int = 475,
    val duoLeadStayMinBr: Int = 540,
    val duoSoftLoseMinBr: Int = 480,
    val shieldLethalMarginPct: Int = 5,
    val counterSwapGainThreshold: Int = 45
)

data class CoachPriorEntryKt(
    val sp: String = "",
    val w: Double = 0.0,
    val n: Int = 0
)

data class CoachLeagueBacklinePriorsKt(
    val byLead: Map<String, List<CoachPriorEntryKt>> = emptyMap(),
    val byPair: Map<String, List<CoachPriorEntryKt>> = emptyMap(),
    val battles: Int = 0
)

internal data class CoachModelPackKt(
    val modelSchemaVersion: Int = 1,
    val modelId: String = "coach_v1_20261202_295b",
    val trainedAt: String = "2026-12-02T12:14:05.344Z",
    val battlesUsed: Int = 295,
    val backlineBattlesUsed: Int = 667,
    val samplesUsed: Int = 5289,
    val winProbWeights: CoachWinProbWeightsKt = CoachWinProbWeightsKt(),
    val leagueCalibration: Map<String, CoachLeagueCalibrationEntryKt> = emptyMap(),
    val oppShieldPolicy: CoachShieldPolicyKt = CoachShieldPolicyKt(),
    val oppStrategyProfile: CoachOppStrategyProfileKt = CoachOppStrategyProfileKt(),
    val tacticalCoach: CoachTacticalThresholdsKt = CoachTacticalThresholdsKt(),
    val backlineCoOccurrence: Map<String, CoachLeagueBacklinePriorsKt> = emptyMap()
)

private const val BUNDLED_COACH_BACKLINE_CO_JSON: String = """{"ULTRA LEAGUE":{"byLead":{"tinkaton":[{"sp":"Skeledirge","w":0.146,"n":6},{"sp":"Feraligatr","w":0.101,"n":4},{"sp":"Shadow Feraligatr","w":0.079,"n":3},{"sp":"Moltres (Galarian)","w":0.079,"n":3},{"sp":"Mewtwo (Armored)","w":0.056,"n":2}],"ampharos":[{"sp":"Florges","w":0.155,"n":5},{"sp":"Skeledirge","w":0.127,"n":4},{"sp":"Shadow Typhlosion","w":0.099,"n":3},{"sp":"Guzzlord","w":0.07,"n":2},{"sp":"Kommo-o","w":0.07,"n":2}],"melmetal":[{"sp":"Florges","w":0.134,"n":4},{"sp":"Shadow Feraligatr","w":0.104,"n":3},{"sp":"Shadow Snorlax","w":0.104,"n":3},{"sp":"Feraligatr","w":0.075,"n":2},{"sp":"Jellicent","w":0.075,"n":2}],"corviknight":[{"sp":"Skeledirge","w":0.094,"n":2},{"sp":"Tinkaton","w":0.094,"n":2}],"florges":[{"sp":"Skeledirge","w":0.216,"n":5},{"sp":"Empoleon","w":0.098,"n":2},{"sp":"Kommo-o","w":0.098,"n":2},{"sp":"Feraligatr","w":0.098,"n":2}],"virizion":[{"sp":"Feraligatr","w":0.2,"n":4},{"sp":"Ampharos","w":0.156,"n":3},{"sp":"Florges","w":0.111,"n":2},{"sp":"Skeledirge","w":0.111,"n":2},{"sp":"Shadow Greninja","w":0.111,"n":2}],"kommo-o":[{"sp":"Empoleon","w":0.179,"n":3},{"sp":"Typhlosion","w":0.128,"n":2},{"sp":"Tinkaton","w":0.128,"n":2},{"sp":"Blastoise","w":0.128,"n":2}],"guzzlord":[{"sp":"Typhlosion","w":0.128,"n":2}],"shadow feraligatr":[{"sp":"Skeledirge","w":0.179,"n":3},{"sp":"Corviknight","w":0.128,"n":2},{"sp":"Regidrago","w":0.128,"n":2},{"sp":"Florges","w":0.128,"n":2}],"giratina (altered)":[{"sp":"Feraligatr","w":0.189,"n":3},{"sp":"Swampert","w":0.135,"n":2},{"sp":"Skeledirge","w":0.135,"n":2}],"skeledirge":[{"sp":"Guzzlord","w":0.212,"n":3}],"jellicent":[{"sp":"Moltres (Galarian)","w":0.152,"n":2}],"seismitoad":[{"sp":"Skeledirge","w":0.152,"n":2}],"empoleon":[{"sp":"Skeledirge","w":0.152,"n":2},{"sp":"Feraligatr","w":0.152,"n":2}],"dusknoir":[{"sp":"Empoleon","w":0.172,"n":2}],"feraligatr":[{"sp":"Tinkaton","w":0.2,"n":2}],"greninja":[{"sp":"Giratina (Altered)","w":0.238,"n":2},{"sp":"Tinkaton","w":0.238,"n":2}],"regidrago":[{"sp":"Skeledirge","w":0.429,"n":4}],"shadow golurk":[{"sp":"Tinkaton","w":0.238,"n":2}],"shadow ampharos":[{"sp":"Charizard","w":0.238,"n":2}],"shadow giratina (altered)":[{"sp":"Empoleon","w":0.294,"n":2}],"primarina":[{"sp":"Giratina (Altered)","w":0.412,"n":3},{"sp":"Florges","w":0.294,"n":2}]},"byPair":{"florges|skeledirge":[{"sp":"Ampharos","w":0.241,"n":1},{"sp":"Kommo-o","w":0.241,"n":1},{"sp":"Shadow Lapras","w":0.241,"n":1}],"virizion|feraligatr":[{"sp":"Skeledirge","w":0.241,"n":1},{"sp":"Typhlosion","w":0.241,"n":1},{"sp":"Ampharos","w":0.241,"n":1}],"tinkaton|skeledirge":[{"sp":"Shadow Greninja","w":0.241,"n":1},{"sp":"Mewtwo (Armored)","w":0.241,"n":1},{"sp":"Goodra","w":0.241,"n":1}],"melmetal|florges":[{"sp":"Feraligatr","w":0.292,"n":1},{"sp":"Shadow Feraligatr","w":0.292,"n":1},{"sp":"Shadow Swampert","w":0.292,"n":1}],"ampharos|skeledirge":[{"sp":"Feraligatr","w":0.292,"n":1},{"sp":"Primarina","w":0.292,"n":1},{"sp":"Shadow Walrein","w":0.292,"n":1}],"ampharos|shadow typhlosion":[{"sp":"Shadow Feraligatr","w":0.292,"n":1},{"sp":"Guzzlord","w":0.292,"n":1},{"sp":"Florges","w":0.292,"n":1}],"kommo-o|typhlosion":[{"sp":"Empoleon","w":0.632,"n":2}],"florges|empoleon":[{"sp":"Greninja","w":0.368,"n":1},{"sp":"Feraligatr","w":0.368,"n":1}],"greninja|giratina (altered)":[{"sp":"Tinkaton","w":0.368,"n":1},{"sp":"Mewtwo (Armored)","w":0.368,"n":1}],"shadow giratina (altered)|empoleon":[{"sp":"Shadow Nidoqueen","w":0.368,"n":1},{"sp":"Florges","w":0.368,"n":1}],"primarina|florges":[{"sp":"Giratina (Altered)","w":0.632,"n":2}],"skeledirge|guzzlord":[{"sp":"Lapras","w":0.368,"n":1},{"sp":"Ampharos","w":0.368,"n":1}],"shadow feraligatr|regidrago":[{"sp":"Skeledirge","w":0.632,"n":2}],"virizion|ampharos":[{"sp":"Shadow Greninja","w":0.368,"n":1},{"sp":"Swampert","w":0.368,"n":1}],"shadow golurk|tinkaton":[{"sp":"Moltres (Galarian)","w":0.368,"n":1},{"sp":"Dondozo","w":0.368,"n":1}],"regidrago|skeledirge":[{"sp":"Primarina","w":0.368,"n":1},{"sp":"Lapras","w":0.368,"n":1}],"kommo-o|blastoise":[{"sp":"Clefable","w":0.368,"n":1},{"sp":"Jirachi","w":0.368,"n":1}],"corviknight|tinkaton":[{"sp":"Swampert","w":0.368,"n":1},{"sp":"Seismitoad","w":0.368,"n":1}],"melmetal|shadow feraligatr":[{"sp":"Shadow Snorlax","w":0.368,"n":1},{"sp":"Florges","w":0.368,"n":1}],"tinkaton|shadow feraligatr":[{"sp":"Skeledirge","w":0.368,"n":1},{"sp":"Moltres (Galarian)","w":0.368,"n":1}],"tinkaton|feraligatr":[{"sp":"Shadow Dusknoir","w":0.368,"n":1},{"sp":"Virizion","w":0.368,"n":1}],"shadow ampharos|charizard":[{"sp":"Cresselia","w":0.368,"n":1},{"sp":"Empoleon","w":0.368,"n":1}],"giratina (altered)|feraligatr":[{"sp":"Skeledirge","w":0.632,"n":2}]},"battles":330},"GREAT LEAGUE":{"byLead":{"melmetal":[{"sp":"Azumarill","w":0.2,"n":2},{"sp":"Shadow Kanto Ninetales","w":0.2,"n":2}],"charjabug":[{"sp":"Jellicent","w":0.217,"n":2}],"dunsparce":[{"sp":"Ferrothorn","w":0.273,"n":1},{"sp":"Jumpluff","w":0.273,"n":1},{"sp":"Shadow Blastoise","w":0.273,"n":1}],"shadow gallade":[{"sp":"Pelipper","w":0.273,"n":1},{"sp":"Masquerain","w":0.273,"n":1},{"sp":"Lucario","w":0.273,"n":1}],"dusknoir":[{"sp":"Cradily","w":0.333,"n":1},{"sp":"Lanturn","w":0.333,"n":1}],"abomasnow":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Talonflame","w":0.333,"n":1}],"ninetales (alolan)":[{"sp":"Dubwool","w":0.333,"n":1},{"sp":"Politoed","w":0.333,"n":1}],"solrock":[{"sp":"Morpeko","w":0.333,"n":1},{"sp":"Clodsire","w":0.333,"n":1}],"thievul":[{"sp":"Corviknight","w":0.333,"n":1},{"sp":"Kanto Ninetales","w":0.333,"n":1}],"slowbro":[{"sp":"Magcargo","w":0.333,"n":1},{"sp":"Cloyster","w":0.333,"n":1}],"diggersby":[{"sp":"Muk (Alolan)","w":0.333,"n":1},{"sp":"Castform","w":0.333,"n":1}],"decidueye (hisuian)":[{"sp":"Nidoqueen","w":0.333,"n":1},{"sp":"Shadow Obstagoon","w":0.333,"n":1}],"shadow greninja":[{"sp":"Skeledirge","w":0.333,"n":1},{"sp":"Nidoqueen","w":0.333,"n":1}],"azumarill":[{"sp":"Mimikyu","w":0.333,"n":1},{"sp":"Charjabug","w":0.333,"n":1}],"whiscash":[{"sp":"Oranguru","w":0.333,"n":1},{"sp":"Talonflame","w":0.333,"n":1}],"cradily":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Registeel","w":0.333,"n":1}],"talonflame":[{"sp":"Tinkaton","w":0.333,"n":1},{"sp":"Morpeko","w":0.333,"n":1}],"malamar":[{"sp":"Jellicent","w":0.333,"n":1},{"sp":"Wigglytuff","w":0.333,"n":1}]},"byPair":{"melmetal|azumarill":[{"sp":"Altaria","w":0.368,"n":1},{"sp":"Shadow Sableye","w":0.368,"n":1}]},"battles":98},"MASTER LEAGUE":{"byLead":{"zacian (crowned sword)":[{"sp":"Palkia (Origin)","w":0.29,"n":22},{"sp":"Kyogre","w":0.097,"n":7},{"sp":"Kyurem (White)","w":0.097,"n":7},{"sp":"Necrozma (Dawn Wings)","w":0.084,"n":6},{"sp":"Kyurem (Black)","w":0.084,"n":6}],"palkia (origin)":[{"sp":"Zacian (Crowned Sword)","w":0.241,"n":9},{"sp":"Ho-Oh","w":0.165,"n":6},{"sp":"Metagross","w":0.114,"n":4},{"sp":"Kyurem (White)","w":0.089,"n":3},{"sp":"Ursaluna","w":0.063,"n":2}],"kyurem (white)":[{"sp":"Zacian (Crowned Sword)","w":0.298,"n":8},{"sp":"Kyogre","w":0.228,"n":6},{"sp":"Palkia (Origin)","w":0.158,"n":4},{"sp":"Lugia","w":0.088,"n":2}],"keldeo (resolute)":[{"sp":"Zacian (Crowned Sword)","w":0.2,"n":4},{"sp":"Xerneas","w":0.111,"n":2},{"sp":"Palkia (Origin)","w":0.111,"n":2},{"sp":"Reshiram","w":0.111,"n":2},{"sp":"Lugia","w":0.111,"n":2}],"xerneas":[{"sp":"Reshiram","w":0.244,"n":5},{"sp":"Zekrom","w":0.156,"n":3},{"sp":"Palkia (Origin)","w":0.156,"n":3},{"sp":"Kyogre","w":0.111,"n":2},{"sp":"Keldeo (Resolute)","w":0.111,"n":2}],"dialga (origin)":[{"sp":"Palkia (Origin)","w":0.256,"n":5},{"sp":"Kyogre","w":0.163,"n":3},{"sp":"Groudon","w":0.116,"n":2},{"sp":"Lugia","w":0.116,"n":2}],"shadow mewtwo":[{"sp":"Ho-Oh","w":0.171,"n":3},{"sp":"Kyurem (Black)","w":0.122,"n":2},{"sp":"Kyurem (White)","w":0.122,"n":2}],"lunala":[{"sp":"Palkia (Origin)","w":0.22,"n":4},{"sp":"Dialga (Origin)","w":0.22,"n":4},{"sp":"Zacian (Crowned Sword)","w":0.122,"n":2},{"sp":"Kyogre","w":0.122,"n":2},{"sp":"Xerneas","w":0.122,"n":2}],"zekrom":[{"sp":"Zacian (Crowned Sword)","w":0.189,"n":3},{"sp":"Kyurem (White)","w":0.135,"n":2},{"sp":"Lunala","w":0.135,"n":2},{"sp":"Palkia (Origin)","w":0.135,"n":2},{"sp":"Metagross","w":0.135,"n":2}],"metagross":[{"sp":"Palkia (Origin)","w":0.297,"n":5},{"sp":"Kyurem (White)","w":0.135,"n":2},{"sp":"Keldeo (Resolute)","w":0.135,"n":2},{"sp":"Kyogre","w":0.135,"n":2}],"kyogre":[{"sp":"Zacian (Crowned Sword)","w":0.226,"n":3},{"sp":"Kyurem (White)","w":0.161,"n":2},{"sp":"Xerneas","w":0.161,"n":2},{"sp":"Dialga (Origin)","w":0.161,"n":2}],"shadow garchomp":[{"sp":"Rhyperior","w":0.2,"n":2},{"sp":"Lunala","w":0.2,"n":2},{"sp":"Palkia (Origin)","w":0.2,"n":2}],"ursaluna":[{"sp":"Kyogre","w":0.28,"n":3},{"sp":"Metagross","w":0.2,"n":2},{"sp":"Palkia (Origin)","w":0.2,"n":2}],"groudon":[{"sp":"Zacian (Crowned Sword)","w":0.238,"n":2},{"sp":"Kyogre","w":0.238,"n":2}],"reshiram":[{"sp":"Palkia (Origin)","w":0.238,"n":2}],"mewtwo":[{"sp":"Zacian (Crowned Sword)","w":0.238,"n":2},{"sp":"Kyurem (White)","w":0.238,"n":2}],"kyurem (black)":[{"sp":"Ho-Oh","w":0.263,"n":2}],"landorus (therian)":[{"sp":"Zacian (Crowned Sword)","w":0.294,"n":2}],"zacian (crowned)":[{"sp":"Kyurem (White)","w":0.385,"n":2}],"gyarados (mega)":[{"sp":"Landorus (Therian)","w":0.333,"n":1},{"sp":"Togekiss","w":0.333,"n":1}],"tyranitar (mega)":[{"sp":"Zeraora","w":0.333,"n":1},{"sp":"Thundurus (Incarnate)","w":0.333,"n":1}],"dragonite (mega)":[{"sp":"Metagross","w":0.333,"n":1},{"sp":"Groudon","w":0.333,"n":1}],"garchomp (mega)":[{"sp":"Zacian (Crowned)","w":0.333,"n":1},{"sp":"Palkia (Origin)","w":0.333,"n":1}]},"byPair":{"zacian (crowned sword)|palkia (origin)":[{"sp":"Kyurem (Black)","w":0.187,"n":2},{"sp":"Ho-Oh","w":0.109,"n":1},{"sp":"Metagross","w":0.109,"n":1}],"palkia (origin)|zacian (crowned sword)":[{"sp":"Metagross","w":0.436,"n":3},{"sp":"Ho-Oh","w":0.308,"n":2},{"sp":"Kyurem (White)","w":0.179,"n":1}],"zacian (crowned sword)|necrozma (dawn wings)":[{"sp":"Palkia (Origin)","w":0.353,"n":2},{"sp":"Kyurem (White)","w":0.353,"n":2},{"sp":"Zygarde","w":0.206,"n":1}],"metagross|palkia (origin)":[{"sp":"Keldeo (Resolute)","w":0.353,"n":2},{"sp":"Kyurem (White)","w":0.206,"n":1},{"sp":"Reshiram","w":0.206,"n":1}],"kyurem (white)|kyogre":[{"sp":"Zacian (Crowned Sword)","w":0.586,"n":3},{"sp":"Metagross","w":0.241,"n":1}],"xerneas|reshiram":[{"sp":"Zekrom","w":0.586,"n":3},{"sp":"Palkia (Origin)","w":0.241,"n":1}],"kyurem (white)|zacian (crowned sword)":[{"sp":"Kyogre","w":0.414,"n":2},{"sp":"Palkia (Origin)","w":0.414,"n":2}],"shadow mewtwo|ho-oh":[{"sp":"Kyogre","w":0.292,"n":1},{"sp":"Garchomp","w":0.292,"n":1},{"sp":"Kyurem (White)","w":0.292,"n":1}],"dialga (origin)|kyogre":[{"sp":"Shadow Rhyperior","w":0.292,"n":1},{"sp":"Lunala","w":0.292,"n":1},{"sp":"Palkia (Origin)","w":0.292,"n":1}],"zacian (crowned sword)|kyurem (black)":[{"sp":"Shadow Mewtwo","w":0.5,"n":2},{"sp":"Palkia (Origin)","w":0.292,"n":1}],"zacian (crowned sword)|kyogre":[{"sp":"Palkia (Origin)","w":0.5,"n":2},{"sp":"Kyurem (Black)","w":0.292,"n":1}],"zacian (crowned sword)|lunala":[{"sp":"Palkia (Origin)","w":0.5,"n":2},{"sp":"Keldeo (Resolute)","w":0.292,"n":1}],"zacian (crowned)|kyurem (white)":[{"sp":"Mewtwo (Mega Y)","w":0.368,"n":1},{"sp":"Palkia (Origin)","w":0.368,"n":1}],"lunala|zacian (crowned sword)":[{"sp":"Palkia (Origin)","w":0.632,"n":2}],"dialga (origin)|palkia (origin)":[{"sp":"Yveltal","w":0.368,"n":1},{"sp":"Groudon","w":0.368,"n":1}],"keldeo (resolute)|zacian (crowned sword)":[{"sp":"Xerneas","w":0.632,"n":2}],"kyogre|xerneas":[{"sp":"Reshiram","w":0.368,"n":1},{"sp":"Zacian (Crowned Sword)","w":0.368,"n":1}],"zacian (crowned sword)|ho-oh":[{"sp":"Kyogre","w":0.368,"n":1},{"sp":"Palkia (Origin)","w":0.368,"n":1}],"palkia (origin)|ho-oh":[{"sp":"Zacian (Crowned Sword)","w":0.368,"n":1},{"sp":"Xerneas","w":0.368,"n":1}],"landorus (therian)|zacian (crowned sword)":[{"sp":"Palkia (Origin)","w":0.368,"n":1},{"sp":"Eternatus","w":0.368,"n":1}],"xerneas|kyogre":[{"sp":"Groudon","w":0.368,"n":1},{"sp":"Reshiram","w":0.368,"n":1}],"ursaluna|metagross":[{"sp":"Kyurem (White)","w":0.368,"n":1},{"sp":"Kyogre","w":0.368,"n":1}],"kyurem (white)|palkia (origin)":[{"sp":"Reshiram","w":0.368,"n":1},{"sp":"Lugia","w":0.368,"n":1}],"mewtwo|zacian (crowned sword)":[{"sp":"Kyurem (White)","w":0.632,"n":2}]},"battles":212},"LITTLE LEAGUE":{"byLead":{"nidoqueen":[{"sp":"Azumarill","w":0.385,"n":2}],"muk (alolan)":[{"sp":"Shadow Scizor","w":0.333,"n":1},{"sp":"Doublade","w":0.333,"n":1}],"clodsire":[{"sp":"Dedenne","w":0.333,"n":1},{"sp":"Golbat","w":0.333,"n":1}],"shadow sableye":[{"sp":"Nidoqueen","w":0.333,"n":1},{"sp":"Tinkaton","w":0.333,"n":1}],"lokix":[{"sp":"Tinkaton","w":0.333,"n":1},{"sp":"Togekiss","w":0.333,"n":1}],"gardevoir":[{"sp":"Shadow Toxicroak","w":0.333,"n":1},{"sp":"Shadow Cacturne","w":0.333,"n":1}],"shadow forretress":[{"sp":"Shadow Drapion","w":0.333,"n":1},{"sp":"Clodsire","w":0.333,"n":1}],"jellicent":[{"sp":"Shadow Trevenant","w":0.333,"n":1},{"sp":"Thievul","w":0.333,"n":1}],"morpeko":[{"sp":"Shadow Forretress","w":0.333,"n":1},{"sp":"Mimikyu","w":0.333,"n":1}],"shadow dusknoir":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Mawile","w":0.333,"n":1}],"haunter":[{"sp":"Wigglytuff","w":0.333,"n":1},{"sp":"Crustle","w":0.333,"n":1}],"persian":[{"sp":"Shadow Forretress","w":0.333,"n":1},{"sp":"Tentacruel","w":0.333,"n":1}],"cramorant":[{"sp":"Shadow Kanto Ninetales","w":0.333,"n":1},{"sp":"Marowak","w":0.333,"n":1}]},"byPair":{},"battles":17}}"""

private val BUNDLED_LEAGUE_CALIBRATION_KT: Map<String, CoachLeagueCalibrationEntryKt> = mapOf(
    "GREAT LEAGUE" to CoachLeagueCalibrationEntryKt(scale = 0.886, bias = 0.0, battles = 71),
    "ULTRA LEAGUE" to CoachLeagueCalibrationEntryKt(scale = 0.933, bias = 0.0, battles = 139),
    "MASTER LEAGUE" to CoachLeagueCalibrationEntryKt(scale = 1.031, bias = 0.0, battles = 82)
)

private fun parseBacklineCoOccurrenceObjKt(coObj: com.google.gson.JsonObject?): Map<String, CoachLeagueBacklinePriorsKt> {
    if (coObj == null) return emptyMap()
    val out: LinkedHashMap<String, CoachLeagueBacklinePriorsKt> = LinkedHashMap()
    fun parsePriorMap(mapObj: com.google.gson.JsonObject?): Map<String, List<CoachPriorEntryKt>> {
        if (mapObj == null) return emptyMap()
        val m: LinkedHashMap<String, List<CoachPriorEntryKt>> = LinkedHashMap()
        for (entryKey in mapObj.keySet()) {
            val arrEl = mapObj.get(entryKey)
            if (arrEl == null || !arrEl.isJsonArray) continue
            val list: MutableList<CoachPriorEntryKt> = mutableListOf()
            for (el in arrEl.asJsonArray) {
                if (!el.isJsonObject) continue
                val o = el.asJsonObject
                val sp = o.get("sp")?.asString?.trim().orEmpty()
                val w = o.get("w")?.asDouble ?: 0.0
                val n = o.get("n")?.asInt ?: 0
                if (sp.isNotEmpty() && w.isFinite() && w > 0.0) {
                    list.add(CoachPriorEntryKt(sp = sp, w = w.coerceIn(0.0, 1.0), n = n.coerceAtLeast(0)))
                }
            }
            if (list.isNotEmpty()) m[entryKey.trim().lowercase()] = list
        }
        return m
    }
    for (lgKey in coObj.keySet()) {
        val lgEl = coObj.get(lgKey)
        if (lgEl == null || !lgEl.isJsonObject) continue
        val lgObj = lgEl.asJsonObject
        val byLead: Map<String, List<CoachPriorEntryKt>> = parsePriorMap(lgObj.get("byLead")?.takeIf { it.isJsonObject }?.asJsonObject)
        val byPair: Map<String, List<CoachPriorEntryKt>> = parsePriorMap(lgObj.get("byPair")?.takeIf { it.isJsonObject }?.asJsonObject)
        val battles = lgObj.get("battles")?.asInt ?: 0
        out[lgKey.trim().uppercase()] = CoachLeagueBacklinePriorsKt(byLead = byLead, byPair = byPair, battles = battles)
    }
    return out
}

private val BUNDLED_COACH_MODEL_DEFAULTS_KT: CoachModelPackKt by lazy {
    val parsedCo: Map<String, CoachLeagueBacklinePriorsKt> = try {
        val el = JsonParser.parseString(BUNDLED_COACH_BACKLINE_CO_JSON)
        parseBacklineCoOccurrenceObjKt(el.takeIf { it.isJsonObject }?.asJsonObject)
    } catch (_: Exception) {
        emptyMap()
    }
    CoachModelPackKt(
        leagueCalibration = BUNDLED_LEAGUE_CALIBRATION_KT,
        backlineCoOccurrence = parsedCo
    )
}

private val coachModelLockKt = Any()
@Volatile
private var activeCoachModelKt: CoachModelPackKt? = null

internal fun sanitizeAndClampCoachModelObjKt(rawRoot: com.google.gson.JsonObject?): CoachModelPackKt? {
    if (rawRoot == null) return null
    val src: com.google.gson.JsonObject = when {
        rawRoot.has("coachModel") && rawRoot.get("coachModel").isJsonObject -> rawRoot.getAsJsonObject("coachModel")
        else -> rawRoot
    }
    val def = BUNDLED_COACH_MODEL_DEFAULTS_KT
    fun clampD(obj: com.google.gson.JsonObject?, k: String, fallback: Double, lo: Double, hi: Double): Double {
        if (obj == null || !obj.has(k) || obj.get(k).isJsonNull) return fallback
        val v = try { obj.get(k).asDouble } catch (_: Exception) { fallback }
        return if (v.isFinite()) v.coerceIn(lo, hi) else fallback
    }
    fun clampI(obj: com.google.gson.JsonObject?, k: String, fallback: Int, lo: Int, hi: Int): Int {
        if (obj == null || !obj.has(k) || obj.get(k).isJsonNull) return fallback
        val v = try { obj.get(k).asDouble.roundToInt() } catch (_: Exception) { fallback }
        return v.coerceIn(lo, hi)
    }
    val wObj = src.get("winProbWeights")?.takeIf { it.isJsonObject }?.asJsonObject ?: return null
    val dw = def.winProbWeights
    val weights = CoachWinProbWeightsKt(
        bias = 0.0, // Strict zero-sum mirror symmetry guarantee
        activeBr = clampD(wObj, "activeBr", dw.activeBr, 0.02, 2.5),
        activeHp = clampD(wObj, "activeHp", dw.activeHp, 0.02, 2.5),
        activeEnergyReady = clampD(wObj, "activeEnergyReady", dw.activeEnergyReady, 0.02, 2.5),
        shieldLead = clampD(wObj, "shieldLead", dw.shieldLead, 0.02, 2.5),
        shieldMid = clampD(wObj, "shieldMid", dw.shieldMid, 0.02, 2.5),
        shieldEnd = clampD(wObj, "shieldEnd", dw.shieldEnd, 0.02, 2.5),
        aliveDiff = clampD(wObj, "aliveDiff", dw.aliveDiff, 0.02, 2.5),
        totalHpDiff = clampD(wObj, "totalHpDiff", dw.totalHpDiff, 0.02, 2.5),
        backlineAlign = clampD(wObj, "backlineAlign", dw.backlineAlign, 0.02, 2.5),
        swapLock = clampD(wObj, "swapLock", dw.swapLock, 0.02, 2.5),
        buffStageNet = clampD(wObj, "buffStageNet", dw.buffStageNet, 0.02, 2.5),
        koRace = clampD(wObj, "koRace", dw.koRace, 0.02, 2.5),
        benchBankedEnergy = clampD(wObj, "benchBankedEnergy", dw.benchBankedEnergy, 0.02, 2.5),
        switchAdvantage = clampD(wObj, "switchAdvantage", dw.switchAdvantage, 0.02, 2.5)
    )

    val calMap: LinkedHashMap<String, CoachLeagueCalibrationEntryKt> = LinkedHashMap(def.leagueCalibration)
    src.get("leagueCalibration")?.takeIf { it.isJsonObject }?.asJsonObject?.let { calObj ->
        for (lg in calObj.keySet()) {
            val e = calObj.get(lg)?.takeIf { it.isJsonObject }?.asJsonObject ?: continue
            calMap[lg.trim().uppercase()] = CoachLeagueCalibrationEntryKt(
                scale = clampD(e, "scale", 1.0, 0.45, 2.0),
                bias = 0.0,
                battles = clampI(e, "battles", 0, 0, 1_000_000)
            )
        }
    }

    val spObj = src.get("oppShieldPolicy")?.takeIf { it.isJsonObject }?.asJsonObject
    val spWObj = spObj?.get("weights")?.takeIf { it.isJsonObject }?.asJsonObject
    val dSp = def.oppShieldPolicy
    val dSpW = dSp.weights
    val oppShieldPolicy = CoachShieldPolicyKt(
        sampleCount = clampI(spObj, "sampleCount", dSp.sampleCount, 0, 1_000_000),
        shieldRatePct = clampD(spObj, "shieldRatePct", dSp.shieldRatePct, 5.0, 95.0),
        bias = clampD(spObj, "bias", dSp.bias, -3.5, 2.0),
        weights = CoachShieldPolicyWeightsKt(
            dmgFracOfHp = clampD(spWObj, "dmgFracOfHp", dSpW.dmgFracOfHp, 0.0, 2.5),
            rawDmgFrac = clampD(spWObj, "rawDmgFrac", dSpW.rawDmgFrac, 0.0, 2.5),
            isLethal = clampD(spWObj, "isLethal", dSpW.isLethal, 0.0, 3.0),
            has2Shields = clampD(spWObj, "has2Shields", dSpW.has2Shields, -1.5, 1.5),
            isBaitMove = clampD(spWObj, "isBaitMove", dSpW.isBaitMove, -2.0, 1.0),
            oppEnergyReady = clampD(spWObj, "oppEnergyReady", dSpW.oppEnergyReady, -1.5, 1.5)
        )
    )

    val stObj = src.get("oppStrategyProfile")?.takeIf { it.isJsonObject }?.asJsonObject
    val dSt = def.oppStrategyProfile
    val oppStrategy = CoachOppStrategyProfileKt(
        baitRateWithShields = clampD(stObj, "baitRateWithShields", dSt.baitRateWithShields, 0.1, 0.95),
        nukeRateNoShields = clampD(stObj, "nukeRateNoShields", dSt.nukeRateNoShields, 0.1, 0.95),
        counterSwapBrDropMedian = clampI(stObj, "counterSwapBrDropMedian", dSt.counterSwapBrDropMedian, 45, 160),
        minimaxRationalityAlpha = clampD(stObj, "minimaxRationalityAlpha", dSt.minimaxRationalityAlpha, 0.25, 0.95),
        oppCatchAttemptRate = clampD(stObj, "oppCatchAttemptRate", dSt.oppCatchAttemptRate, 0.08, 0.55),
        oppOptimalTimingRate = clampD(stObj, "oppOptimalTimingRate", dSt.oppOptimalTimingRate, 0.25, 0.92)
    )

    val tcObj = src.get("tacticalCoach")?.takeIf { it.isJsonObject }?.asJsonObject
    val dTc = def.tacticalCoach
    val tacticalCoach = CoachTacticalThresholdsKt(
        abbLeadStayMinBr = clampI(tcObj, "abbLeadStayMinBr", dTc.abbLeadStayMinBr, 480, 640),
        abbBaitMinBr = clampI(tcObj, "abbBaitMinBr", dTc.abbBaitMinBr, 380, 540),
        abcLeadStayMinBr = clampI(tcObj, "abcLeadStayMinBr", dTc.abcLeadStayMinBr, 480, 640),
        abcSoftLoseMinBr = clampI(tcObj, "abcSoftLoseMinBr", dTc.abcSoftLoseMinBr, 380, 540),
        duoLeadStayMinBr = clampI(tcObj, "duoLeadStayMinBr", dTc.duoLeadStayMinBr, 480, 620),
        duoSoftLoseMinBr = clampI(tcObj, "duoSoftLoseMinBr", dTc.duoSoftLoseMinBr, 400, 540),
        shieldLethalMarginPct = clampI(tcObj, "shieldLethalMarginPct", dTc.shieldLethalMarginPct, 1, 12),
        counterSwapGainThreshold = clampI(tcObj, "counterSwapGainThreshold", dTc.counterSwapGainThreshold, 20, 95)
    )

    val parsedCo = parseBacklineCoOccurrenceObjKt(src.get("backlineCoOccurrence")?.takeIf { it.isJsonObject }?.asJsonObject)
    val mergedCo: Map<String, CoachLeagueBacklinePriorsKt> = if (parsedCo.isNotEmpty()) parsedCo else def.backlineCoOccurrence

    return CoachModelPackKt(
        modelSchemaVersion = clampI(src, "modelSchemaVersion", def.modelSchemaVersion, 1, 99),
        modelId = src.get("modelId")?.takeIf { !it.isJsonNull }?.asString?.trim()?.takeIf { it.isNotEmpty() } ?: def.modelId,
        trainedAt = src.get("trainedAt")?.takeIf { !it.isJsonNull }?.asString?.trim()?.takeIf { it.isNotEmpty() } ?: def.trainedAt,
        battlesUsed = clampI(src, "battlesUsed", def.battlesUsed, 0, 1_000_000),
        backlineBattlesUsed = clampI(src, "backlineBattlesUsed", def.backlineBattlesUsed, 0, 1_000_000),
        samplesUsed = clampI(src, "samplesUsed", def.samplesUsed, 0, 10_000_000),
        winProbWeights = weights,
        leagueCalibration = calMap,
        oppShieldPolicy = oppShieldPolicy,
        oppStrategyProfile = oppStrategy,
        tacticalCoach = tacticalCoach,
        backlineCoOccurrence = mergedCo
    )
}

internal fun OverlayService.Companion.getActiveCoachModelStatic(): CoachModelPackKt {
    val cur = activeCoachModelKt
    if (cur != null) return cur
    return synchronized(coachModelLockKt) {
        activeCoachModelKt ?: BUNDLED_COACH_MODEL_DEFAULTS_KT.also { activeCoachModelKt = it }
    }
}

internal fun OverlayService.Companion.applyCoachModelJsonStatic(
    prefs: SharedPreferences?,
    rawJson: String,
    persist: Boolean = true
): Boolean {
    if (rawJson.isBlank()) return false
    return try {
        val el = JsonParser.parseString(rawJson)
        if (!el.isJsonObject) return false
        val rootObj = el.asJsonObject
        val clamped = sanitizeAndClampCoachModelObjKt(rootObj) ?: return false
        synchronized(coachModelLockKt) {
            activeCoachModelKt = clamped
        }
        if (persist && prefs != null) {
            val storeStr = if (rootObj.has("coachModel") && rootObj.get("coachModel").isJsonObject) {
                rootObj.getAsJsonObject("coachModel").toString()
            } else {
                rawJson
            }
            prefs.edit()
                .putString(OverlayService.PREFS_KEY_COACH_MODEL_JSON, storeStr)
                .putLong(OverlayService.PREFS_KEY_COACH_MODEL_SYNC_MS, System.currentTimeMillis())
                .apply()
        }
        true
    } catch (_: Exception) {
        false
    }
}

internal fun OverlayService.Companion.reloadCoachModelFromPrefsStatic(prefs: SharedPreferences?): Boolean {
    if (prefs == null) return false
    val saved = prefs.getString(OverlayService.PREFS_KEY_COACH_MODEL_JSON, null)?.trim().orEmpty()
    if (saved.isEmpty()) return false
    return applyCoachModelJsonStatic(prefs, saved, persist = false)
}

internal fun OverlayService.Companion.isUsingOtaCoachModelStatic(prefs: SharedPreferences?): Boolean {
    if (prefs == null) return false
    return !prefs.getString(OverlayService.PREFS_KEY_COACH_MODEL_JSON, null).isNullOrBlank()
}

private data class CoachNormEventKt(
    val ev: BattleTimelineEvent,
    val t: Double,
    val typeUpper: String,
    val actorLower: String,
    val isSyntheticKo: Boolean
)

private data class CoachCombatantSpecKt(
    val name: String,
    val meta: OverlayService.Companion.PokemonMeta,
    val isShadow: Boolean,
    val fastMoveName: String,
    val fastTurns: Int,
    val fastEnergy: Int,
    val cheapestChargedEnergy: Int,
    val plusMoveLevel: Int = 4
)

private val COACH_SPEC_DEFAULT_CACHE_KT = java.util.concurrent.ConcurrentHashMap<String, CoachCombatantSpecKt>()

private val COACH_SELF_DEBUFF_CLOSER_RE = Regex(
    """\b(close combat|wild charge|brave bird|superpower|draco meteor|overheat|v-create|leaf storm|psycho boost)\b""",
    RegexOption.IGNORE_CASE
)

private fun coachGcdIntKt(a: Int, b: Int): Int {
    var x = kotlin.math.abs(a).coerceAtLeast(1)
    var y = kotlin.math.abs(b).coerceAtLeast(1)
    while (y != 0) {
        val t = y
        y = x % y
        x = t
    }
    return x.coerceAtLeast(1)
}

private fun coachCleanSpeciesKeyKt(raw: String?): String {
    return (raw ?: "")
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
        .split("(")
        .firstOrNull()
        .orEmpty()
        .trim()
        .lowercase()
}

private fun OverlayService.Companion.resolveCoachCombatantSpecStatic(
    rawName: String,
    league: String,
    slotOverride: TeamMember? = null,
    oppObserved: OpponentObservedMoves? = null
): CoachCombatantSpecKt {
    val normLg = normalizeLeagueKeyStatic(league)
    val safeName = rawName.ifBlank { "Azumarill" }
    val canCache = slotOverride == null && (oppObserved == null || (oppObserved.fastMove.isNullOrBlank() && oppObserved.chargedMoves.isEmpty()))
    val cacheKey = if (canCache) "$normLg|${safeName.trim().lowercase()}|$simulationCacheEpoch" else ""
    if (cacheKey.isNotEmpty()) {
        COACH_SPEC_DEFAULT_CACHE_KT[cacheKey]?.let { return it }
    }
    val isShadow = safeName.trim().startsWith("Shadow ", ignoreCase = true) ||
        safeName.contains("(Shadow)", ignoreCase = true)
    val meta = resolveRecommendedMovesForSpecies(
        rawName = safeName,
        league = normLg,
        customCp = slotOverride?.cp,
        customIvs = slotOverride?.ivs,
        isBestBuddy = slotOverride?.isBestBuddy == true
    ) ?: POKEMON_META_DATABASE.first().let {
        computeEffectiveCombatStats(it, normLg, slotOverride?.cp, slotOverride?.ivs, slotOverride?.isBestBuddy == true)
    }

    val fastName = slotOverride?.fastMove?.takeIf { it.isNotBlank() }
        ?: oppObserved?.fastMove?.takeIf { it.isNotBlank() }
        ?: meta.defaultFastMove
    val fastTurns = resolveFastTurnsStatic(fastName, meta.fastTurns).coerceIn(1, 5)
    val fastEnergy = resolveFastEnergyStatic(fastName, fastTurns).coerceAtLeast(1)

    val chargedCandidates: MutableList<String> = mutableListOf()
    if (!slotOverride?.chargedMove1.isNullOrBlank()) chargedCandidates.add(slotOverride!!.chargedMove1)
    if (!slotOverride?.chargedMove2.isNullOrBlank()) chargedCandidates.add(slotOverride!!.chargedMove2)
    if (oppObserved != null && oppObserved.chargedMoves.isNotEmpty()) {
        for (cm in oppObserved.chargedMoves) {
            if (cm.isNotBlank() && chargedCandidates.none { it.equals(cm, ignoreCase = true) }) {
                chargedCandidates.add(cm)
            }
        }
    }
    val plusMoveLvl = (slotOverride?.plusMoveLevel ?: 4).coerceIn(0, 4)
    val megaPlusMove = if (plusMoveLvl > 0) resolveMegaPlusMoveStatic(meta.name, normLg) else null
    if (!megaPlusMove.isNullOrBlank() && chargedCandidates.none { it.equals(megaPlusMove, ignoreCase = true) }) {
        chargedCandidates.add(megaPlusMove)
    }
    for (cm in listOf(meta.chargedMove1, meta.chargedMove2, meta.chargedMove3)) {
        if (cm.isNotBlank() && chargedCandidates.none { it.equals(cm, ignoreCase = true) }) {
            chargedCandidates.add(cm)
        }
    }
    val defType = meta.types.firstOrNull() ?: "normal"
    val cheapestCost = if (chargedCandidates.isNotEmpty()) {
        chargedCandidates.take(3).minOf { nm ->
            resolveChargedMoveStatsStatic(nm, defType).energyCost.coerceIn(35, 100)
        }
    } else {
        45
    }
    val metaWithPlus = if (!megaPlusMove.isNullOrBlank() && !meta.chargedMove3.equals(megaPlusMove, ignoreCase = true)) {
        meta.copy(chargedMove3 = megaPlusMove)
    } else meta

    val spec = CoachCombatantSpecKt(
        name = safeName,
        meta = metaWithPlus,
        isShadow = isShadow,
        fastMoveName = fastName,
        fastTurns = fastTurns,
        fastEnergy = fastEnergy,
        cheapestChargedEnergy = cheapestCost,
        plusMoveLevel = plusMoveLvl
    )
    if (cacheKey.isNotEmpty()) {
        if (COACH_SPEC_DEFAULT_CACHE_KT.size >= 400) COACH_SPEC_DEFAULT_CACHE_KT.clear()
        COACH_SPEC_DEFAULT_CACHE_KT[cacheKey] = spec
    }
    return spec
}

private fun OverlayService.Companion.estimateCoachFastDmgPctDoubleStatic(
    attacker: CoachCombatantSpecKt,
    defender: CoachCombatantSpecKt
): Double {
    val fastPower = resolveFastPowerStatic(attacker.fastMoveName, attacker.fastTurns)
    val fastType = resolveFastTypeStatic(attacker.fastMoveName, attacker.meta.types.firstOrNull() ?: "normal")
    val stab = if (attacker.meta.types.any { it.equals(fastType, ignoreCase = true) }) 1.2 else 1.0
    val typeEff = getTypeEffectivenessStatic(fastType, defender.meta.types)
    val eAtk = attacker.meta.atk * (if (attacker.isShadow) 1.2 else 1.0)
    val eDef = (defender.meta.def * (if (defender.isShadow) 0.8333333 else 1.0)).coerceAtLeast(10.0)
    val raw = floor(0.5 * fastPower * (eAtk / eDef) * stab * typeEff * 1.3) + 1.0
    return ((raw / defender.meta.hp.toDouble().coerceAtLeast(20.0)) * 100.0).coerceIn(0.6, 100.0)
}

private fun OverlayService.Companion.estimateCoachFastDmgPctStatic(
    attacker: CoachCombatantSpecKt,
    defender: CoachCombatantSpecKt
): Int {
    return estimateCoachFastDmgPctDoubleStatic(attacker, defender).roundToInt().coerceIn(1, 100)
}

private fun estTurnsToKoCoachKt(
    defHpPct: Double,
    fastDmgPct: Double,
    fastTurns: Int,
    fastEnergy: Int,
    curE: Int,
    cheapCost: Int,
    bestChargedDmgPct: Double,
    defShields: Int
): Int {
    val safeFastDmg = fastDmgPct.coerceAtLeast(0.7)
    val tFast = ceil(defHpPct.coerceAtLeast(1.0) / safeFastDmg).toInt() * fastTurns.coerceAtLeast(1)
    val fNeed = if (curE >= cheapCost) 0 else ceil((cheapCost - curE).toDouble() / fastEnergy.coerceAtLeast(1).toDouble()).toInt()
    val fPerMove = ceil(cheapCost.toDouble() / fastEnergy.coerceAtLeast(1).toDouble()).toInt()
    val shieldBurnTurns = defShields * fPerMove * fastTurns.coerceAtLeast(1)
    var tCharge = fNeed * fastTurns.coerceAtLeast(1) + shieldBurnTurns + 1
    if (bestChargedDmgPct < defHpPct * 0.65) {
        val remHp = (defHpPct - bestChargedDmgPct).coerceAtLeast(0.0)
        tCharge += ceil(remHp / safeFastDmg).toInt() * fastTurns.coerceAtLeast(1)
    }
    return min(tFast, tCharge).coerceIn(1, 120)
}

private fun OverlayService.Companion.applyMoveBuffStagesForCoachKt(
    moveName: String,
    shielded: Boolean,
    selfAtk: IntArray,
    selfDef: IntArray,
    selfIdx: Int,
    oppAtk: IntArray,
    oppDef: IntArray,
    oppIdx: Int
) {
    val eff = resolveMoveBuffEffectStatic(moveName)
    if (eff.chance < 0.99) return
    if (eff.selfAtkDelta != 0) selfAtk[selfIdx] = (selfAtk[selfIdx] + eff.selfAtkDelta).coerceIn(-4, 4)
    if (eff.selfDefDelta != 0) selfDef[selfIdx] = (selfDef[selfIdx] + eff.selfDefDelta).coerceIn(-4, 4)
    if (eff.oppAtkDelta != 0) oppAtk[oppIdx] = (oppAtk[oppIdx] + eff.oppAtkDelta).coerceIn(-4, 4)
    if (eff.oppDefDelta != 0) oppDef[oppIdx] = (oppDef[oppIdx] + eff.oppDefDelta).coerceIn(-4, 4)
}

private fun OverlayService.Companion.estimateOppShieldProbCoachKt(
    dmgPct: Double,
    defHpPct: Double,
    defShields: Int,
    isBaitMove: Boolean,
    oppEnergyReady: Boolean
): Double {
    if (defShields <= 0) return 0.0
    val pol = getActiveCoachModelStatic().oppShieldPolicy
    val w = pol.weights
    val dmgFracOfHp = (dmgPct / defHpPct.coerceAtLeast(10.0)).coerceIn(0.0, 2.0)
    val rawDmgFrac = (dmgPct / 100.0).coerceIn(0.0, 1.0)
    val isLethal = if (dmgPct >= defHpPct - 3.0) 1.0 else 0.0
    val has2Shields = if (defShields >= 2) 1.0 else 0.0
    val z = (
        pol.bias +
            w.dmgFracOfHp * dmgFracOfHp +
            w.rawDmgFrac * rawDmgFrac +
            w.isLethal * isLethal +
            w.has2Shields * has2Shields +
            w.isBaitMove * (if (isBaitMove) 1.0 else 0.0) +
            w.oppEnergyReady * (if (oppEnergyReady) 1.0 else 0.0)
        ).coerceIn(-12.0, 12.0)
    return (1.0 / (1.0 + kotlin.math.exp(-z))).coerceIn(0.05, 0.95)
}

private fun normalizeCoachTimelineEventsKt(
    events: List<BattleTimelineEvent>?,
    totalDurationSec: Double?
): List<CoachNormEventKt> {
    if (events.isNullOrEmpty()) return emptyList()
    val sorted = events.sortedBy { max(0.0, it.t) }
    val maxT = max(totalDurationSec ?: 0.0, sorted.maxOfOrNull { max(0.0, it.t) } ?: 0.0)
    val chargedEvents = sorted.filter { it.type.equals("CHARGED_ATTACK", ignoreCase = true) }

    val out: MutableList<CoachNormEventKt> = mutableListOf()
    for (ev in sorted) {
        val tSec = max(0.0, ev.t)
        val typeUpper = ev.type.uppercase()
        val actorLower = if (ev.actor.equals("opp", ignoreCase = true)) "opp" else "user"

        if (typeUpper == "SHIELD") {
            val hasParentCharge = chargedEvents.any { c ->
                val cActor = if (c.actor.equals("opp", ignoreCase = true)) "opp" else "user"
                if (cActor == actorLower) return@any false
                val dt = tSec - max(0.0, c.t)
                if (dt < -1.0 || dt > 10.5) return@any false
                c.shielded == true || (c.hpDeltaPct != null && c.hpDeltaPct <= 2)
            }
            if (hasParentCharge) continue
        }

        val isSyntheticKo = typeUpper == "CHARGED_ATTACK" &&
            ev.turnIndex == null &&
            ev.moveResolutionSource.isNullOrBlank() &&
            ev.preThrowEnergy == null &&
            ((ev.hpAfterPct != null && ev.hpAfterPct <= 0) || (maxT > 3.0 && tSec >= maxT - 0.5))

        out.add(CoachNormEventKt(ev = ev, t = tSec, typeUpper = typeUpper, actorLower = actorLower, isSyntheticKo = isSyntheticKo))
    }
    return out
}

internal const val COACH_AUDIT_SCHEMA_VER_KT: Int = 11

internal fun OverlayService.Companion.resolveEffectiveCoachSearchDepthStatic(
    rawTier: String?,
    requestedDepth: Int = 0
): Int {
    val tier = rawTier?.trim()?.lowercase().orEmpty().ifEmpty { "free" }
    val maxDepth = when (tier) {
        "vip" -> 4
        "pro", "comp" -> 3
        else -> 2
    }
    return if (requestedDepth in 2..4) {
        requestedDepth.coerceIn(2, maxDepth)
    } else {
        maxDepth
    }
}

internal fun OverlayService.Companion.formatCompactSwapReactionPillStatic(
    counterSwaps: Int,
    avgPostLockTurns: Double?,
    chipPivots: Int,
    stayedIn: Int
): String {
    val sw = counterSwaps.coerceAtLeast(0)
    val ch = chipPivots.coerceAtLeast(0)
    val st = stayedIn.coerceAtLeast(0)
    val parts: MutableList<String> = mutableListOf()
    if (sw > 0) {
        val lagVal = if (avgPostLockTurns != null && avgPostLockTurns.isFinite()) avgPostLockTurns else 0.0
        val lagStr = if (kotlin.math.abs(lagVal - lagVal.roundToInt()) < 0.05) {
            lagVal.roundToInt().toString()
        } else {
            String.format(java.util.Locale.US, "%.1f", lagVal)
        }
        parts.add("${sw}Sw(+${lagStr}T)")
    }
    if (ch > 0) parts.add("${ch}Ch")
    if (st > 0) parts.add("${st}St")
    return if (parts.isNotEmpty()) "⚡ ${parts.joinToString(" · ")}" else ""
}

internal fun OverlayService.Companion.compactTimelineEventsForStorageStatic(
    events: List<OverlayService.BattleTimelineEvent>?
): List<OverlayService.BattleTimelineEvent> {
    if (events.isNullOrEmpty()) return emptyList()
    return events.take(80).map { ev ->
        ev.copy(
            recommendedAction = null,
            recommendedGoal = null,
            decisionPhase = null,
            recommendedTargetPokemon = null,
            moveResolutionSource = null,
            hudThumbnailWebpBase64 = null
        )
    }
}

/**
 * Strips bulky Base64 HUD WebP thumbnails from timeline events while preserving all
 * analytical/telemetry fields (used after anomaly detection has already extracted up to
 * 3 HIGH-severity anomaly thumbnails).
 */
internal fun OverlayService.Companion.stripHudThumbnailsFromTimelineEventsStatic(
    events: List<OverlayService.BattleTimelineEvent>?
): List<OverlayService.BattleTimelineEvent> {
    if (events.isNullOrEmpty()) return emptyList()
    return events.map { ev ->
        if (ev.hudThumbnailWebpBase64 == null) ev else ev.copy(hudThumbnailWebpBase64 = null)
    }
}

/**
 * Retains compacted, thumbnail-free timelineEvents on the newest [maxLogsWithTimeline] logs
 * and clears timelineEvents on older logs so SharedPreferences & D1 sync stay compact.
 */
internal fun OverlayService.Companion.compactSyncBattleLogsForStorageStatic(
    logs: List<OverlayService.Companion.SyncBattleLogRecord>,
    maxLogsWithTimeline: Int = 300
): List<OverlayService.Companion.SyncBattleLogRecord> {
    if (logs.isEmpty()) return emptyList()
    return logs
        .sortedByDescending { it.timestampMs }
        .mapIndexed { idx, rec ->
            when {
                rec.timelineEvents.isEmpty() -> rec
                idx < maxLogsWithTimeline -> rec.copy(
                    timelineEvents = compactTimelineEventsForStorageStatic(rec.timelineEvents)
                )
                else -> rec.copy(timelineEvents = emptyList())
            }
        }
}

/**
 * Streaming token-by-token JSON scrubber that removes `"hudThumbnailWebpBase64"` properties
 * from raw JSON without materializing full Gson object trees in memory.
 * Preserves `"screenshotWebpBase64"` on anomaly records and preserves exact number literals.
 */
internal fun OverlayService.Companion.stripHudThumbnailsFromRawJsonStatic(rawJson: String): String {
    if (rawJson.isBlank() || !rawJson.contains("\"hudThumbnailWebpBase64\"")) return rawJson
    return try {
        val sw = java.io.StringWriter((rawJson.length / 4).coerceIn(1024, 512 * 1024))
        val reader = com.google.gson.stream.JsonReader(java.io.StringReader(rawJson))
        reader.setStrictness(com.google.gson.Strictness.LENIENT)
        val writer = com.google.gson.stream.JsonWriter(sw)

        fun copyValue(r: com.google.gson.stream.JsonReader, w: com.google.gson.stream.JsonWriter) {
            when (r.peek()) {
                com.google.gson.stream.JsonToken.BEGIN_ARRAY -> {
                    r.beginArray()
                    w.beginArray()
                    while (r.hasNext()) {
                        copyValue(r, w)
                    }
                    r.endArray()
                    w.endArray()
                }
                com.google.gson.stream.JsonToken.BEGIN_OBJECT -> {
                    r.beginObject()
                    w.beginObject()
                    while (r.hasNext()) {
                        val name = r.nextName()
                        if (name == "hudThumbnailWebpBase64") {
                            r.skipValue()
                        } else {
                            w.name(name)
                            copyValue(r, w)
                        }
                    }
                    r.endObject()
                    w.endObject()
                }
                com.google.gson.stream.JsonToken.STRING -> w.value(r.nextString())
                com.google.gson.stream.JsonToken.NUMBER -> w.jsonValue(r.nextString())
                com.google.gson.stream.JsonToken.BOOLEAN -> w.value(r.nextBoolean())
                com.google.gson.stream.JsonToken.NULL -> {
                    r.nextNull()
                    w.nullValue()
                }
                else -> r.skipValue()
            }
        }

        if (reader.peek() != com.google.gson.stream.JsonToken.END_DOCUMENT) {
            copyValue(reader, writer)
        }
        writer.flush()
        sw.toString()
    } catch (_: Throwable) {
        rawJson
    }
}

/**
 * Self-healing startup scrubber: removes legacy `"hudThumbnailWebpBase64"` Base64 WebP blobs
 * from persisted battle log and pending telemetry SharedPreferences keys before any Gson
 * deserialization or battle save can trigger an OOM.
 */
internal fun OverlayService.Companion.scrubLegacyHudThumbnailsFromPrefsStatic(prefs: SharedPreferences): Boolean {
    val keys: List<String> = listOf(
        OverlayService.PREFS_KEY_BATTLE_LOGS,
        OverlayService.PREFS_KEY_SHOW6_BATTLE_LOGS,
        OverlayService.PREFS_KEY_PENDING_AI_TELEMETRY_V510,
        OverlayService.PREFS_KEY_DELETED_LOGS_TRASH,
        OverlayService.PREFS_KEY_SHOW6_DELETED_BATTLES_TRASH
    )
    var mutated = false
    val editor = prefs.edit()
    for (key in keys) {
        val raw = try {
            prefs.getString(key, null)
        } catch (_: Throwable) {
            null
        }
        if (!raw.isNullOrEmpty() && raw.contains("\"hudThumbnailWebpBase64\"")) {
            val scrubbed = stripHudThumbnailsFromRawJsonStatic(raw)
            if (scrubbed != raw) {
                editor.putString(key, scrubbed)
                mutated = true
            }
        }
    }
    if (mutated) {
        editor.apply()
    }
    return mutated
}

internal fun OverlayService.Companion.computeAggregateCoachMetricsStatic(
    entries: List<BattleLogEntry>
): OverlayService.AggregateCoachMetricsSummaryKt {
    var auditedBattles = 0
    var execScoreSum = 0
    var eligibleThrows = 0
    var optimalOrTactical = 0
    var totalAvoidableTurnsLeaked = 0
    var trueOppSwaps = 0
    var counterSwaps = 0
    var chipPivots = 0
    var stayedIn = 0
    var postLockTurnsSum = 0
    var postLockTurnsCnt = 0

    for (entry in entries) {
        val audit = entry.coachAudit ?: continue
        val mt = audit.moveTiming
        val sr = audit.swapReaction
        val hasTelemetry = mt.eligibleCount > 0 || audit.inflections.isNotEmpty() || sr.trueOppSwaps > 0
        if (!hasTelemetry) continue

        auditedBattles++
        val isWin = entry.result.equals("WIN", ignoreCase = true)
        execScoreSum += computeSingleBattleCoachScoreKt(isWin, audit).first

        eligibleThrows += mt.eligibleCount
        optimalOrTactical += mt.optimalCount + mt.tacticalOverrideCount
        totalAvoidableTurnsLeaked += mt.avoidableTurnsLeaked

        if (sr.trueOppSwaps > 0) {
            trueOppSwaps += sr.trueOppSwaps
            counterSwaps += sr.instantCounterCount
            chipPivots += sr.chipOrChargePivotCount
            stayedIn += sr.stayedInCount
            for (se in sr.events) {
                if (se.classification == "INSTANT_COUNTER" && se.postLockTurns != null) {
                    postLockTurnsSum += se.postLockTurns
                    postLockTurnsCnt++
                }
            }
        }
    }

    val avgCoachScore = if (auditedBattles > 0) (execScoreSum.toDouble() / auditedBattles).roundToInt() else 0
    val avgCoachGrade = when {
        auditedBattles == 0 -> "—"
        avgCoachScore >= 91 -> "S"
        avgCoachScore >= 81 -> "A"
        avgCoachScore >= 70 -> "B"
        avgCoachScore >= 58 -> "C"
        else -> "D"
    }
    val avgTimingPct = if (eligibleThrows > 0) ((optimalOrTactical * 100.0) / eligibleThrows).roundToInt() else 0
    val leakedTurnsPerBattle = if (auditedBattles > 0) {
        ((totalAvoidableTurnsLeaked.toDouble() / auditedBattles) * 10.0).roundToInt() / 10.0
    } else 0.0
    val avgTimingGrade = when {
        eligibleThrows == 0 -> "N/A"
        totalAvoidableTurnsLeaked == 0 && avgTimingPct >= 95 -> "S"
        avgTimingPct >= 82 && leakedTurnsPerBattle <= 0.8 -> "A"
        avgTimingPct >= 68 && leakedTurnsPerBattle <= 1.6 -> "B"
        avgTimingPct >= 50 -> "C"
        else -> "D"
    }
    val avgPostLockTurns: Double? = if (postLockTurnsCnt > 0) {
        ((postLockTurnsSum.toDouble() / postLockTurnsCnt) * 10.0).roundToInt() / 10.0
    } else null
    val swapPill = if (trueOppSwaps > 0) {
        formatCompactSwapReactionPillStatic(counterSwaps, avgPostLockTurns, chipPivots, stayedIn)
            .ifEmpty { "$trueOppSwaps opp swaps" }
    } else {
        "No swaps yet"
    }

    return OverlayService.AggregateCoachMetricsSummaryKt(
        auditedBattles = auditedBattles,
        avgCoachScore = avgCoachScore,
        avgCoachGrade = avgCoachGrade,
        avgTimingPct = avgTimingPct,
        avgTimingGrade = avgTimingGrade,
        leakedTurnsPerBattle = leakedTurnsPerBattle,
        trueOppSwaps = trueOppSwaps,
        counterSwaps = counterSwaps,
        chipPivots = chipPivots,
        stayedIn = stayedIn,
        avgPostLockTurns = avgPostLockTurns,
        swapPill = swapPill
    )
}

internal fun shortPokeCoachNameKt(raw: String): String {
    val s = raw.trim()
    if (s.isEmpty()) return "Opp"
    val isSh = s.startsWith("Shadow ", ignoreCase = true) || s.contains("(Shadow)", ignoreCase = true)
    val core = s
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Crowned\\s+Sword\\)", RegexOption.IGNORE_CASE), "-C")
        .replace(Regex("\\s*\\(Crowned\\s+Shield\\)", RegexOption.IGNORE_CASE), "-C")
        .replace(Regex("\\s*\\(Crowned\\)", RegexOption.IGNORE_CASE), "-C")
        .replace(Regex("\\s*\\(Origin\\)", RegexOption.IGNORE_CASE), "-O")
        .replace(Regex("\\s*\\(Altered\\)", RegexOption.IGNORE_CASE), "-A")
        .replace(Regex("\\s*\\(Therian\\)", RegexOption.IGNORE_CASE), "-T")
        .replace(Regex("\\s*\\(Incarnate\\)", RegexOption.IGNORE_CASE), "-I")
        .replace(Regex("\\s*\\(Dusk\\s+Mane\\)", RegexOption.IGNORE_CASE), "-DM")
        .replace(Regex("\\s*\\(Dawn\\s+Wings\\)", RegexOption.IGNORE_CASE), "-DW")
        .replace(Regex("\\s*\\(White\\)", RegexOption.IGNORE_CASE), "-W")
        .replace(Regex("\\s*\\(Black\\)", RegexOption.IGNORE_CASE), "-B")
        .trim()
    return if (isSh && !core.startsWith("S-", ignoreCase = true)) "S-$core" else core
}

internal fun OverlayService.Companion.computeRevealedOppCountAtSecStatic(
    timelineEvents: List<OverlayService.BattleTimelineEvent>?,
    opponents: List<String>,
    tSec: Double
): Int {
    val seenKeys: MutableSet<String> = mutableSetOf()
    fun addSeen(raw: String?) {
        val k = coachCleanSpeciesKeyKt(raw.orEmpty())
        if (k.isNotEmpty() && k != "unknown" && k != "opp") seenKeys.add(k)
    }
    addSeen(opponents.firstOrNull())
    if (!timelineEvents.isNullOrEmpty()) {
        val cutoff = tSec + 0.05
        for (ev in timelineEvents.sortedBy { it.t }) {
            if (ev.t > cutoff) break
            val actor = ev.actor.lowercase()
            val tU = ev.type.uppercase()
            if (actor == "opp") {
                when (tU) {
                    "SWAP", "FAINT" -> {
                        addSeen(ev.pokemonOut)
                        addSeen(ev.pokemonFainted)
                        addSeen(ev.pokemonIn)
                    }
                    "CHARGED_ATTACK" -> addSeen(ev.activePokemon)
                    "SHIELD" -> addSeen(ev.activePokemon ?: ev.pokemonShielded)
                }
            } else if (actor == "user" && tU == "CHARGED_ATTACK") {
                addSeen(ev.defenderPokemon)
            }
        }
    }
    return seenKeys.size.coerceIn(1, 3)
}

internal fun formatShadowNotationKt(raw: String): String {
    if (raw.isBlank()) return raw
    return raw
        .replace(
            Regex("([A-Za-z0-9'.-]+(?:\\s+\\((?!Shadow\\))[^)]+\\))?)\\s*\\(\\s*Shadow\\s*\\)", RegexOption.IGNORE_CASE),
            "S_$1"
        )
        .replace(
            Regex("\\bShadow\\s+(?!(?:Ball|Claw|Sneak|Punch|Force|Bone)\\b)", RegexOption.IGNORE_CASE),
            "S_"
        )
        .replace(Regex("\\bS_S_", RegexOption.IGNORE_CASE), "S_")
}

internal fun condenseCoachTextKt(raw: String, maxLen: Int = 155): String {
    val compact = formatShadowNotationKt(raw.trim())
        .replace(Regex("\\(\\s*Galarian\\s*\\)", RegexOption.IGNORE_CASE), "(G)")
        .replace(Regex("\\(\\s*Alolan\\s*\\)", RegexOption.IGNORE_CASE), "(A)")
        .replace(Regex("\\(\\s*Hisuian\\s*\\)", RegexOption.IGNORE_CASE), "(H)")
        .replace(Regex("\\(\\s*Paldean\\s*\\)", RegexOption.IGNORE_CASE), "(P)")
        .replace(Regex("\\(\\s*Origin\\s*\\)", RegexOption.IGNORE_CASE), "(O)")
        .replace(Regex("\\(\\s*Altered\\s*\\)", RegexOption.IGNORE_CASE), "(Alt)")
        .replace(Regex("\\(\\s*Crowned\\s*\\)", RegexOption.IGNORE_CASE), "(Cr)")
        .replace(Regex("\\s+in\\s+last\\s+2\\s+sets", RegexOption.IGNORE_CASE), " recent")
        .replace(Regex("\\s+dropped\\s+holding\\s+unused\\s+shields", RegexOption.IGNORE_CASE), " fainted w/ shields")
        .replace(Regex("reserve\\s+shields\\s+for\\s+", RegexOption.IGNORE_CASE), "save shields for ")
        .replace(Regex("\\s+—\\s+Solid\\s+Fav/Neu\\s*\\(", RegexOption.IGNORE_CASE), " · Solid Fav/Neu (")
        .replace(Regex("\\s+—\\s+main\\s+climb\\s+lever\\s+is\\s+", RegexOption.IGNORE_CASE), "; fix ")
        .replace(Regex("most\\s+leaked\\s+throwing\\s+", RegexOption.IGNORE_CASE), "leaked ")
        .replace(Regex("Toughest\\s+Opponents:\\s*", RegexOption.IGNORE_CASE), "Threats: ")
    if (compact.length <= maxLen) return compact
    val clipped = compact.take(maxLen - 1)
    val lastSpace = clipped.lastIndexOf(' ')
    return if (lastSpace >= (maxLen / 2)) clipped.substring(0, lastSpace).trimEnd(',', ';', ':', '-', '·') else clipped
}

internal data class WhatIfInflectionContextMetaKt(
    val contextKind: String,
    val incomingOppMoveName: String?,
    val chosenSwapIdx: Int?,
    val hasTimingLeak: Boolean = false,
    val chosenUserMoveName: String? = null,
    val isPostFaintSendIn: Boolean = false
)

internal fun OverlayService.Companion.extractInflectionWhatIfMetaStatic(
    inf: OverlayService.BattleInflectionPoint,
    myTeam: List<String>
): WhatIfInflectionContextMetaKt {
    val sum = inf.actualSummary.trim()
    if (inf.kind == "SHIELD" || inf.kind == "NO_SHIELD") {
        var mv: String? = null
        for (marker in listOf("'s ", "Shielded ", "Tanked ")) {
            val idx = sum.indexOf(marker)
            if (idx >= 0) {
                mv = sum.substring(idx + marker.length)
                    .substringBefore(" holding shield")
                    .substringBefore(" ->")
                    .substringBefore(" (")
                    .trim()
                    .takeIf { it.isNotEmpty() }
                break
            }
        }
        return WhatIfInflectionContextMetaKt(inf.kind, mv, null)
    }
    if (inf.kind == "SWAP") {
        val isFaintSend = sum.contains("Sent in ", ignoreCase = true) || sum.contains("post-faint", ignoreCase = true)
        if (sum.startsWith("Stayed in w/", ignoreCase = true) || sum.startsWith("Held ", ignoreCase = true)) {
            return WhatIfInflectionContextMetaKt("SWAP", null, inf.chosenSwapIdx ?: -1)
        }
        var chosenIdx: Int? = inf.chosenSwapIdx
        if (chosenIdx == null) {
            val marker = when {
                sum.contains("Swapped to ") -> "Swapped to "
                sum.contains("Sent in ") -> "Sent in "
                else -> ""
            }
            if (marker.isNotEmpty()) {
                val spRaw = sum.substring(sum.indexOf(marker) + marker.length)
                    .substringBefore(" vs ")
                    .substringBefore(" (")
                    .trim()
                val idx = myTeam.indexOfFirst {
                    it.equals(spRaw, ignoreCase = true) || coachCleanSpeciesKeyKt(it) == coachCleanSpeciesKeyKt(spRaw)
                }
                if (idx >= 0) chosenIdx = idx
            }
        }
        return WhatIfInflectionContextMetaKt("SWAP", null, chosenIdx, isPostFaintSendIn = isFaintSend)
    }
    if (inf.kind == "CHARGED_THROW") {
        val isLeak = sum.contains("leaked", ignoreCase = true) || sum.contains("on align", ignoreCase = true)
        val storedMv = inf.chosenUserMoveName?.trim()?.takeIf {
            it.isNotEmpty() && !it.equals("Charged Attack", ignoreCase = true) && !it.equals("Charged Move", ignoreCase = true)
        }
        val parsedMv = when {
            sum.startsWith("Threw ") -> sum.removePrefix("Threw ")
                .substringBefore(" on alignment")
                .substringBefore(" early vs")
                .substringBefore(" into ")
                .substringBefore(" vs ")
                .substringBefore(" (")
                .trim()
            sum.contains("Won CMP w/ ") -> sum.substringAfter("Won CMP w/ ")
                .substringBefore(" to KO")
                .substringBefore(" (")
                .trim()
            sum.contains(" landed ") -> sum.substringAfter(" landed ")
                .substringBefore(" vs ")
                .substringBefore(" (")
                .trim()
            sum.contains(" threw ") -> sum.substringAfter(" threw ")
                .substringBefore(" into ")
                .substringBefore(" vs ")
                .substringBefore(" (")
                .trim()
            sum.contains(" w/ ") -> sum.substringAfter(" w/ ")
                .substringBefore(" vs ")
                .substringBefore(" (")
                .trim()
            else -> ""
        }.takeIf {
            it.isNotEmpty() && !it.equals("Charged Attack", ignoreCase = true) && !it.equals("Charged Move", ignoreCase = true)
        }
        return WhatIfInflectionContextMetaKt("CHARGED_THROW", null, null, hasTimingLeak = isLeak, chosenUserMoveName = storedMv ?: parsedMv)
    }
    return WhatIfInflectionContextMetaKt("CUSTOM", null, null)
}

internal fun OverlayService.Companion.getOptimalThrowTapSequenceStatic(
    userFastTurns: Int,
    oppFastTurns: Int,
    phi0: Int = 0,
    maxCount: Int = 3
): List<Int> {
    val mTurns = userFastTurns.coerceIn(1, 5)
    val nTurns = oppFastTurns.coerceIn(1, 5)
    val phi = ((phi0 % nTurns) + nTurns) % nTurns
    if (nTurns <= 1 || mTurns == nTurns) return emptyList()
    var minUnavoidable = nTurns - 1
    for (kCand in 1..nTurns) {
        val rCand = (((kCand * mTurns + phi) % nTurns) + nTurns) % nTurns
        val fCand = (((nTurns - 1 - rCand) % nTurns) + nTurns) % nTurns
        if (fCand < minUnavoidable) minUnavoidable = fCand
    }
    if (phi == 0) {
        minUnavoidable = min(minUnavoidable, coachGcdIntKt(mTurns, nTurns) - 1)
    }
    if (minUnavoidable >= nTurns - 1) return emptyList()
    val out: MutableList<Int> = mutableListOf()
    var k = 1
    while (k <= 15 && out.size < maxCount) {
        val r = (((k * mTurns + phi) % nTurns) + nTurns) % nTurns
        val f = (((nTurns - 1 - r) % nTurns) + nTurns) % nTurns
        if (f == minUnavoidable) out.add(k)
        k++
    }
    return out
}

internal fun OverlayService.Companion.auditFastMoveTimingStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    timelineEvents: List<BattleTimelineEvent>?,
    totalDurationSec: Double? = null,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): MoveTimingAuditSummary {
    val normLeague = normalizeLeagueKeyStatic(league)
    val myLead = myTeam.firstOrNull()?.trim().orEmpty().ifBlank { "Azumarill" }
    val oppLead = oppTeam.firstOrNull()?.trim().orEmpty().ifBlank { "Clodsire" }

    val events = normalizeCoachTimelineEventsKt(timelineEvents, totalDurationSec)
    if (events.isEmpty()) return MoveTimingAuditSummary()

    fun findUserSlot(sp: String): TeamMember? {
        val k = coachCleanSpeciesKeyKt(sp)
        return myTeamSlots?.find { it.name.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.name) == k }
    }

    fun findOppObs(sp: String): OpponentObservedMoves? {
        val k = coachCleanSpeciesKeyKt(sp)
        return oppObservedMoves?.find { it.species.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == k }
    }

    var userActive = myLead
    var oppActive = oppLead
    var phaseStartUserEnergy = 0
    var phaseStartUserHp = 100
    var phi0 = 0
    var lastPhaseTs = 0.0
    var lastOppSwapTs = -99.0

    fun resolveEventActiveUserHp(evNow: BattleTimelineEvent, speciesHint: String, fallback: Int): Int {
        val uIdxNow = myTeam.indexOfFirst {
            it.equals(speciesHint, ignoreCase = true) || coachCleanSpeciesKeyKt(it) == coachCleanSpeciesKeyKt(speciesHint)
        }.takeIf { it in 0..2 }
        val slotHp = uIdxNow?.let { evNow.userSlotHpPct?.getOrNull(it) }?.takeIf { it > 0 }
        return (slotHp ?: evNow.userSlotHpPct?.lastOrNull { it in 1..100 } ?: fallback).coerceIn(1, 100)
    }

    val throwsList: MutableList<MoveTimingThrowAudit> = mutableListOf()
    var optimalCount = 0
    var tacticalCount = 0
    var leakCount = 0
    var unverifiedCount = 0
    var totalLeaked = 0
    var totalDenied = 0

    for (norm in events) {
        val ev = norm.ev
        if (norm.typeUpper == "SWAP" || norm.typeUpper == "FAINT") {
            val oSpec = resolveCoachCombatantSpecStatic(oppActive, normLeague, oppObserved = findOppObs(oppActive))
            val dtTurns = max(0, ((norm.t - lastPhaseTs) * 2.0).roundToInt())
            phi0 = if (norm.typeUpper == "FAINT") 0 else (phi0 + dtTurns) % max(1, oSpec.fastTurns)
            if (norm.typeUpper == "SWAP" && norm.actorLower == "opp") lastOppSwapTs = norm.t
            if (norm.actorLower == "user") {
                val nextMon = ev.pokemonIn?.trim().orEmpty()
                if (nextMon.isNotEmpty()) userActive = nextMon
                phaseStartUserEnergy = (ev.userEnergy ?: 0).coerceIn(0, 100)
                phaseStartUserHp = resolveEventActiveUserHp(ev, userActive, 100)
            } else {
                val nextMon = ev.pokemonIn?.trim().orEmpty()
                if (nextMon.isNotEmpty()) oppActive = nextMon
                if (norm.typeUpper == "FAINT") {
                    phaseStartUserEnergy = (ev.userEnergy ?: phaseStartUserEnergy).coerceIn(0, 100)
                    phaseStartUserHp = resolveEventActiveUserHp(ev, userActive, phaseStartUserHp)
                } else {
                    phi0 = 0
                }
            }
            lastPhaseTs = norm.t
            continue
        }

        if (norm.typeUpper != "CHARGED_ATTACK" || norm.isSyntheticKo) continue

        val uAct = (if (norm.actorLower == "user" && !ev.activePokemon.isNullOrBlank()) ev.activePokemon.orEmpty() else userActive).ifBlank { userActive }
        val oAct = (if (norm.actorLower == "opp") ev.activePokemon ?: oppActive else ev.defenderPokemon ?: oppActive).ifBlank { oppActive }

        val uSpec = resolveCoachCombatantSpecStatic(uAct, normLeague, slotOverride = findUserSlot(uAct))
        val oSpec = resolveCoachCombatantSpecStatic(oAct, normLeague, oppObserved = findOppObs(oAct))
        val mTurns = uSpec.fastTurns
        val nTurns = oSpec.fastTurns

        if (norm.actorLower == "user") {
            val mvName = ev.inferredMoveName?.trim().orEmpty().ifBlank { "Charged Attack" }
            val deficit = (ev.energyDeficit ?: 0).coerceAtLeast(0)
            val isGlitch = deficit >= uSpec.fastEnergy || ev.moveResolutionSource == "POST_THROW_SWAP_ROLLBACK"
            if (isGlitch) {
                unverifiedCount++
                throwsList.add(
                    MoveTimingThrowAudit(
                        tSec = ((norm.t * 100.0).roundToInt() / 100.0),
                        oppSpecies = oAct,
                        moveName = mvName,
                        verdict = "UNVERIFIED_VISION",
                        note = "Skipped (${ev.moveResolutionSource ?: "energy mismatch"})"
                    )
                )
            } else {
                val tapsInPhase = if ((ev.phasePlayerTurnsAtThrow ?: 0) > 0) {
                    max(1, ((ev.phasePlayerTurnsAtThrow ?: mTurns).toDouble() / mTurns.toDouble()).roundToInt())
                } else {
                    val preE = ev.preThrowEnergy ?: ev.requiredMoveEnergy ?: 45
                    val gainedE = max(uSpec.fastEnergy, preE - phaseStartUserEnergy)
                    max(1, (gainedE.toDouble() / max(1, uSpec.fastEnergy).toDouble()).roundToInt())
                }
                val r = (((tapsInPhase * mTurns + phi0) % nTurns) + nTurns) % nTurns
                val freeTurns = (((nTurns - 1 - r) % nTurns) + nTurns) % nTurns

                var minUnavoidable = nTurns - 1
                for (kCand in 1..nTurns) {
                    val rCand = (((kCand * mTurns + phi0) % nTurns) + nTurns) % nTurns
                    val fCand = (((nTurns - 1 - rCand) % nTurns) + nTurns) % nTurns
                    if (fCand < minUnavoidable) minUnavoidable = fCand
                }
                if (phi0 == 0) {
                    minUnavoidable = min(minUnavoidable, coachGcdIntKt(mTurns, nTurns) - 1)
                }

                val avoidableLeaked = max(0, freeTurns - minUnavoidable)
                val freeDenied = if (nTurns > 1 && minUnavoidable < nTurns - 1) max(0, nTurns - 1 - freeTurns) else 0

                var overrideReason: String? = null
                if (avoidableLeaked > 0) {
                    val preE = ev.preThrowEnergy ?: ev.requiredMoveEnergy ?: 45
                    val oppFastDmg = estimateCoachFastDmgPctStatic(oSpec, uSpec)
                    val actHp = resolveEventActiveUserHp(ev, uAct, phaseStartUserHp)
                    val oppE = (ev.oppEnergy ?: 0).coerceIn(0, 100)
                    val winsCmp = uSpec.meta.atk >= oSpec.meta.atk
                    val isAfkOppPhase = (tapsInPhase >= 4 && actHp >= phaseStartUserHp) ||
                        (ev.shielded != true && ev.oppShieldsRemaining >= 1 &&
                            ((ev.hpAfterPct != null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?: 0) >= 45))

                    overrideReason = when {
                        isAfkOppPhase -> "OPPONENT_IDLE_PHASE"
                        ev.shielded != true && ev.oppShieldsRemaining == 0 &&
                            ((ev.hpAfterPct != null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?: 0) >= (ev.hpBeforePct ?: 100)) ->
                            "LETHAL_KO"
                        preE + uSpec.fastEnergy > 100 -> "OVERCAP_PREVENTION"
                        r == 0 && oppE >= oSpec.cheapestChargedEnergy && winsCmp -> "CMP_TIE_WIN"
                        actHp <= (oppFastDmg * 1.5).roundToInt() || (oppE >= oSpec.cheapestChargedEnergy && !winsCmp) ->
                            "SURVIVAL_ANTI_KO"
                        (ev.oppSwapRemainingSec ?: 1) == 0 && norm.t >= 12.0 && (lastOppSwapTs > 0.0 || norm.t >= 45.0) ->
                            "CATCH_OR_SWAP_WINDOW"
                        COACH_SELF_DEBUFF_CLOSER_RE.containsMatchIn(mvName) && actHp <= 28 ->
                            "SELF_DEBUFF_EXIT"
                        else -> null
                    }
                }

                val verdict: String
                val note: String
                when {
                    avoidableLeaked == 0 -> {
                        verdict = "OPTIMAL"
                        optimalCount++
                        totalDenied += freeDenied
                        note = if (nTurns == 1 || mTurns == nTurns) {
                            "Neutral ${mTurns}t/${nTurns}t (${tapsInPhase}F)"
                        } else {
                            "Opt ${tapsInPhase}F (-${freeDenied}T denied)"
                        }
                    }
                    overrideReason != null -> {
                        verdict = "TACTICAL_OVERRIDE"
                        tacticalCount++
                        note = "Tact: ${overrideReason.replace('_', ' ').lowercase()}"
                    }
                    else -> {
                        verdict = if (r == 0 && avoidableLeaked >= 2) "ALIGNMENT_LEAK" else "SUBOPTIMAL"
                        leakCount++
                        totalLeaked += avoidableLeaked
                        val optSeq: List<Int> = getOptimalThrowTapSequenceStatic(mTurns, nTurns, phi0, 3)
                        val nextOptTap = optSeq.firstOrNull { it > tapsInPhase } ?: optSeq.firstOrNull() ?: (tapsInPhase + 1)
                        val tapPairStr = if (optSeq.size >= 2) "#${optSeq[0]}/#${optSeq[1]}" else "#$nextOptTap"
                        note = if (r == 0) {
                            "Align leak -${avoidableLeaked}T (throw $tapPairStr)"
                        } else {
                            "Leak -${avoidableLeaked}T vs ${oSpec.fastMoveName} ($tapPairStr)"
                        }
                    }
                }

                val effectiveAvoidableLeaked = if (overrideReason != null) 0 else avoidableLeaked
                throwsList.add(
                    MoveTimingThrowAudit(
                        tSec = ((norm.t * 100.0).roundToInt() / 100.0),
                        userSpecies = uAct,
                        oppSpecies = oAct,
                        moveName = mvName,
                        userFastTurns = mTurns,
                        oppFastTurns = nTurns,
                        tapsInPhase = tapsInPhase,
                        avoidableTurnsLeaked = effectiveAvoidableLeaked,
                        freeTurnsDenied = freeDenied,
                        verdict = verdict,
                        overrideReason = overrideReason,
                        note = note
                    )
                )
            }
        }

        phi0 = 0
        lastPhaseTs = norm.t
        if (norm.actorLower == "user") {
            phaseStartUserEnergy = (ev.userEnergy ?: 0).coerceIn(0, 100)
            phaseStartUserHp = resolveEventActiveUserHp(ev, uAct, phaseStartUserHp)
        } else {
            if (ev.userEnergy != null) phaseStartUserEnergy = ev.userEnergy.coerceIn(0, 100)
            val hpAft = ev.hpAfterPct?.takeIf { it > 0 }?.coerceIn(1, 100)
            phaseStartUserHp = hpAft ?: resolveEventActiveUserHp(ev, uAct, phaseStartUserHp)
        }
    }

    val eligible = optimalCount + tacticalCount + leakCount
    if (eligible == 0) {
        return MoveTimingAuditSummary(
            grade = "N/A",
            unverifiedCount = unverifiedCount,
            throws = throwsList
        )
    }
    val pct = (((optimalCount + tacticalCount) * 100.0) / eligible.toDouble()).roundToInt()
    val grade = when {
        totalLeaked == 0 && pct >= 95 -> "S"
        pct >= 80 && totalLeaked <= 2 -> "A"
        pct >= 65 && totalLeaked <= 4 -> "B"
        pct >= 45 -> "C"
        else -> "D"
    }
    return MoveTimingAuditSummary(
        grade = grade,
        optimalOrTacticalPct = pct,
        optimalCount = optimalCount,
        tacticalOverrideCount = tacticalCount,
        leakThrowCount = leakCount,
        eligibleCount = eligible,
        unverifiedCount = unverifiedCount,
        avoidableTurnsLeaked = totalLeaked,
        freeTurnsDenied = totalDenied,
        throws = throwsList
    )
}

private const val BLIND_SLOT_SENTINEL_KT: String = "__BLIND__"
private val CORRELATED_PRIOR_WEIGHTS_KT: DoubleArray = doubleArrayOf(0.30, 0.24, 0.19, 0.15, 0.12)
private val CORE_CHECK_TYPES_KT: List<String> = listOf(
    "water", "fire", "grass", "electric", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"
)

private data class TripleWinProbKt(
    val wBlind: Double,
    val wFog: Double,
    val wHind: Double
)

private fun OverlayService.Companion.selectCorrelatedBacklinePriorsKt(
    revealedPrefix: List<String>,
    metaPool: List<String>,
    league: String
): List<String> {
    val normLg = normalizeLeagueKeyStatic(league)
    val lgCo = getActiveCoachModelStatic().backlineCoOccurrence[normLg]
    val gblBlend = resolveGaussianBlendedGblSnapshotStatic(normLg, activeCurrentUserElo)
    val revKeys: List<String> = revealedPrefix.map { coachCleanSpeciesKeyKt(it) }.filter { it.isNotEmpty() }

    val empiricalBoostMap: LinkedHashMap<String, Double> = LinkedHashMap()
    if (lgCo != null && revKeys.isNotEmpty()) {
        val leadKey = revealedPrefix[0].trim().lowercase()
        val leadEntries: List<CoachPriorEntryKt> = lgCo.byLead[leadKey].orEmpty()
        for (e in leadEntries) {
            val k = coachCleanSpeciesKeyKt(e.sp)
            if (k.isNotEmpty() && k !in revKeys) {
                empiricalBoostMap[k] = max(empiricalBoostMap[k] ?: 0.0, e.w * 260.0)
            }
        }
        if (revealedPrefix.size >= 2) {
            val pairKey = "$leadKey|${revealedPrefix[1].trim().lowercase()}"
            val pairEntries: List<CoachPriorEntryKt> = lgCo.byPair[pairKey].orEmpty()
            for (e in pairEntries) {
                val k = coachCleanSpeciesKeyKt(e.sp)
                if (k.isNotEmpty() && k !in revKeys) {
                    empiricalBoostMap[k] = max(empiricalBoostMap[k] ?: 0.0, e.w * 340.0)
                }
            }
        }
    }
    if (gblBlend != null && revKeys.isNotEmpty()) {
        val leadBase = revKeys[0]
        for (lb in gblBlend.leadBackPairs) {
            if (coachCleanSpeciesKeyKt(lb.lead) == leadBase) {
                val bk = coachCleanSpeciesKeyKt(lb.back)
                if (bk.isNotEmpty() && bk !in revKeys) {
                    empiricalBoostMap[bk] = (empiricalBoostMap[bk] ?: 0.0) + lb.share * 320.0
                }
            }
        }
        for (cp in gblBlend.corePairs) {
            val aK = coachCleanSpeciesKeyKt(cp.a)
            val bK = coachCleanSpeciesKeyKt(cp.b)
            if (aK in revKeys && bK.isNotEmpty() && bK !in revKeys) {
                empiricalBoostMap[bK] = (empiricalBoostMap[bK] ?: 0.0) + cp.share * 220.0
            } else if (bK in revKeys && aK.isNotEmpty() && aK !in revKeys) {
                empiricalBoostMap[aK] = (empiricalBoostMap[aK] ?: 0.0) + cp.share * 220.0
            }
        }
    }

    val mergedPool: MutableList<String> = metaPool.toMutableList()
    if (gblBlend != null && revKeys.isNotEmpty()) {
        val leadBase = revKeys[0]
        for (lb in gblBlend.leadBackPairs) {
            if (coachCleanSpeciesKeyKt(lb.lead) == leadBase && lb.back.isNotBlank()) {
                if (mergedPool.none { coachCleanSpeciesKeyKt(it) == coachCleanSpeciesKeyKt(lb.back) }) {
                    mergedPool.add(lb.back)
                }
            }
        }
    }
    if (lgCo != null && revKeys.isNotEmpty()) {
        val extraNames: MutableList<String> = mutableListOf()
        lgCo.byLead[revealedPrefix[0].trim().lowercase()]?.forEach { extraNames.add(it.sp) }
        if (revealedPrefix.size >= 2) {
            lgCo.byPair["${revealedPrefix[0].trim().lowercase()}|${revealedPrefix[1].trim().lowercase()}"]?.forEach { extraNames.add(it.sp) }
        }
        for (sp in extraNames) {
            if (mergedPool.none { coachCleanSpeciesKeyKt(it) == coachCleanSpeciesKeyKt(sp) }) {
                mergedPool.add(sp)
            }
        }
    }

    val candidates: List<String> = mergedPool.filter { m -> coachCleanSpeciesKeyKt(m) !in revKeys }
    if (candidates.size <= 1 || revealedPrefix.isEmpty()) return candidates.take(5)

    val leadTypes: List<String> = resolveCoachCombatantSpecStatic(revealedPrefix[0], league).meta.types
    val swapTypes: List<String>? = if (revealedPrefix.size >= 2) {
        resolveCoachCombatantSpecStatic(revealedPrefix[1], league).meta.types
    } else null
    val leadWeak: List<String> = CORE_CHECK_TYPES_KT.filter { getTypeEffectivenessStatic(it, leadTypes) >= 1.59 }
    val swapWeak: List<String> = if (swapTypes != null) {
        CORE_CHECK_TYPES_KT.filter { getTypeEffectivenessStatic(it, swapTypes) >= 1.59 }
    } else emptyList()

    return candidates.mapIndexed { rankIdx, cand ->
        val cTypes: List<String> = resolveCoachCombatantSpecStatic(cand, league).meta.types
        var score: Double = (candidates.size - rankIdx) * 8.0 + (empiricalBoostMap[coachCleanSpeciesKeyKt(cand)] ?: 0.0)
        if (cTypes.firstOrNull()?.equals(leadTypes.firstOrNull(), ignoreCase = true) == false) {
            score += 28.0
        }
        val covLead: Int = leadWeak.count { wt -> getTypeEffectivenessStatic(wt, cTypes) <= 0.63 }
        score += min(84, covLead * 42).toDouble()
        if (swapTypes != null) {
            if (cTypes.firstOrNull()?.equals(swapTypes.firstOrNull(), ignoreCase = true) == false) {
                score += 14.0
            }
            val covSwap: Int = swapWeak.count { wt -> getTypeEffectivenessStatic(wt, cTypes) <= 0.63 }
            score += min(48, covSwap * 24).toDouble()
        }
        Triple(cand, rankIdx, score)
    }.sortedWith(
        compareByDescending<Triple<String, Int, Double>> { it.third }.thenBy { it.second }
    ).take(5).map { it.first }
}

private fun OverlayService.Companion.evaluateMidBattleStateWinProbStatic(
    myRoster: List<String>,
    oppRoster: List<String>,
    state: MidBattleCompactState,
    league: String,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): Double {
    val normLeague = normalizeLeagueKeyStatic(league)
    val uAlive: List<Int> = (0..2).filter { it < myRoster.size && state.uHp.getOrElse(it) { 0 } > 0 }
    val oAlive: List<Int> = (0..2).filter { it < oppRoster.size && state.oHp.getOrElse(it) { 0 } > 0 }
    if (uAlive.isEmpty()) return 0.02
    if (oAlive.isEmpty()) return 0.98

    val uActIdx = if (state.uIdx in uAlive) state.uIdx else uAlive.first()
    val oActIdx = if (state.oIdx in oAlive) state.oIdx else oAlive.first()
    val uMon = myRoster.getOrElse(uActIdx) { myRoster.first() }
    val oMon = oppRoster.getOrElse(oActIdx) { oppRoster.first() }
    val uSlot = myTeamSlots?.find { coachCleanSpeciesKeyKt(it.name) == coachCleanSpeciesKeyKt(uMon) }
    val oObs = oppObservedMoves?.find { coachCleanSpeciesKeyKt(it.species) == coachCleanSpeciesKeyKt(oMon) }

    fun evalRatingKt(uName: String, oName: String, uS: Int, oS: Int, slot: TeamMember?, oObsItem: OpponentObservedMoves? = null): Double {
        if (uName == BLIND_SLOT_SENTINEL_KT || oName == BLIND_SLOT_SENTINEL_KT) return 500.0
        val oFast = oObsItem?.fastMove?.takeIf { it.isNotBlank() }
        val oC1 = oObsItem?.chargedMoves?.getOrNull(0)?.takeIf { it.isNotBlank() }
        val oC2 = oObsItem?.chargedMoves?.getOrNull(1)?.takeIf { it.isNotBlank() }
        return calculateMatchupRatingStatic(
            myName = uName,
            oppName = oName,
            userShields = uS,
            oppShields = oS,
            league = normLeague,
            myFastMove = slot?.fastMove,
            myCharged1 = slot?.chargedMove1,
            myCharged2 = slot?.chargedMove2,
            myCp = slot?.cp,
            myIvs = slot?.ivs,
            myPlusMoveLevel = slot?.plusMoveLevel,
            myIsBestBuddy = slot?.isBestBuddy == true,
            oppFastMove = oFast,
            oppCharged1 = oC1,
            oppCharged2 = oC2
        ).toDouble()
    }

    val uSh = state.uSh.coerceIn(0, 2)
    val oSh = state.oSh.coerceIn(0, 2)
    val uAtkStg = state.uAtkStg.getOrElse(uActIdx) { 0 }.coerceIn(-4, 4)
    val uDefStg = state.uDefStg.getOrElse(uActIdx) { 0 }.coerceIn(-4, 4)
    val oAtkStg = state.oAtkStg.getOrElse(oActIdx) { 0 }.coerceIn(-4, 4)
    val oDefStg = state.oDefStg.getOrElse(oActIdx) { 0 }.coerceIn(-4, 4)

    val stageRatio = (getPvpStageMultiplierStatic(uAtkStg) * getPvpStageMultiplierStatic(uDefStg)) /
        (getPvpStageMultiplierStatic(oAtkStg) * getPvpStageMultiplierStatic(oDefStg)).coerceAtLeast(0.1)
    val buffStageNet = kotlin.math.ln(stageRatio.coerceAtLeast(0.15)).coerceIn(-1.8, 1.8)

    val baseActiveBr = evalRatingKt(uMon, oMon, uSh, oSh, uSlot, oObs)
    val stageAdjustedActiveBr = (baseActiveBr + buffStageNet * 180.0).coerceIn(150.0, 850.0)

    val uHpAct = state.uHp.getOrElse(uActIdx) { 100 }.coerceIn(1, 100)
    val oHpAct = state.oHp.getOrElse(oActIdx) { 100 }.coerceIn(1, 100)
    val uHpFrac = (uHpAct / 100.0).coerceIn(0.04, 1.0)
    val oHpFrac = (oHpAct / 100.0).coerceIn(0.04, 1.0)

    val uSpec = if (uMon == BLIND_SLOT_SENTINEL_KT) null else resolveCoachCombatantSpecStatic(uMon, normLeague, slotOverride = uSlot)
    val oSpec = if (oMon == BLIND_SLOT_SENTINEL_KT) null else resolveCoachCombatantSpecStatic(oMon, normLeague, oppObserved = oObs)
    val uCheapE = uSpec?.cheapestChargedEnergy ?: 45
    val oCheapE = oSpec?.cheapestChargedEnergy ?: 45
    val uEAct = state.uE.getOrElse(uActIdx) { 0 }.coerceIn(0, 100)
    val oEAct = state.oE.getOrElse(oActIdx) { 0 }.coerceIn(0, 100)

    var uReady = (uEAct.toDouble() / max(35, uCheapE).toDouble()).coerceAtMost(2.0)
    var oReady = (oEAct.toDouble() / max(35, oCheapE).toDouble()).coerceAtMost(2.0)
    if (uHpAct < 15 && uEAct < uCheapE) uReady *= 0.35
    if (oHpAct < 15 && oEAct < oCheapE) oReady *= 0.35
    var cmpBoost = 0.0
    if (uSpec != null && oSpec != null && uEAct >= uCheapE && oEAct >= oCheapE) {
        val uEffAtk = uSpec.meta.atk
        val oEffAtk = oSpec.meta.atk
        cmpBoost = if (uEffAtk >= oEffAtk) 0.25 else -0.25
    }
    val activeEnergyReady = (uReady - oReady + cmpBoost).coerceIn(-2.2, 2.2)

    val aliveTotal = uAlive.size + oAlive.size
    val shDiff = (uSh - oSh).toDouble()
    val shieldLead = if (aliveTotal >= 5) shDiff else 0.0
    val shieldMid = if (aliveTotal in 3..4) shDiff else 0.0
    val shieldEnd = if (aliveTotal <= 2) shDiff else 0.0
    val aliveDiff = (uAlive.size - oAlive.size).toDouble()

    val uTotalHp = uAlive.sumOf { state.uHp.getOrElse(it) { 0 }.coerceAtLeast(0) }
    val oTotalHp = oAlive.sumOf { state.oHp.getOrElse(it) { 0 }.coerceAtLeast(0) }
    val totalHpDiff = (uTotalHp - oTotalHp) / 100.0

    val bUSh = min(1, uSh)
    val bOSh = min(1, oSh)
    fun pairScoreKt(ui: Int, oi: Int): Double {
        val us = myTeamSlots?.find { coachCleanSpeciesKeyKt(it.name) == coachCleanSpeciesKeyKt(myRoster[ui]) }
        val oo = oppObservedMoves?.find { coachCleanSpeciesKeyKt(it.species) == coachCleanSpeciesKeyKt(oppRoster[oi]) }
        val baseR = evalRatingKt(myRoster[ui], oppRoster[oi], bUSh, bOSh, us, oo)
        val hpScale = (state.uHp.getOrElse(ui) { 100 } / 100.0 * 0.5 + 0.5) -
            (state.oHp.getOrElse(oi) { 100 } / 100.0 * 0.5 + 0.5)
        val eBonus = (state.uE.getOrElse(ui) { 0 } - state.oE.getOrElse(oi) { 0 }) * 0.45
        return baseR + hpScale * 70.0 + eBonus
    }

    val oBenchIndices: List<Int> = oAlive.filter { it != oActIdx }
    var backAvg = stageAdjustedActiveBr
    if (oBenchIndices.isNotEmpty()) {
        val slotScores: List<Double> = oBenchIndices.map { oi ->
            val answers: List<Double> = uAlive.map { ui -> pairScoreKt(ui, oi) }
            val bestAns: Double = answers.maxOrNull() ?: stageAdjustedActiveBr
            val worstAns: Double = answers.minOrNull() ?: stageAdjustedActiveBr
            val avgAns: Double = answers.average()
            if (state.uSwSec <= state.oSwSec + 4) {
                0.62 * bestAns + 0.38 * avgAns
            } else {
                0.35 * bestAns + 0.65 * worstAns
            }
        }
        backAvg = slotScores.average()
    } else {
        val uBenchIndices: List<Int> = uAlive.filter { it != uActIdx }
        if (uBenchIndices.isNotEmpty()) {
            val answers: List<Double> = uBenchIndices.map { ui -> pairScoreKt(ui, oActIdx) }
            val bestAns: Double = answers.maxOrNull() ?: stageAdjustedActiveBr
            val avgAns: Double = answers.average()
            backAvg = 0.65 * bestAns + 0.35 * avgAns
        }
    }
    val backlineAlign = (backAvg - 500.0) / 100.0

    var swapLock = 0.0
    if (state.uSwSec > 5 && stageAdjustedActiveBr < 460.0 && uAlive.size > 1) {
        swapLock -= min(1.0, (460.0 - stageAdjustedActiveBr) / 160.0) * min(1.0, state.uSwSec / 35.0)
    }
    if (state.oSwSec > 5 && stageAdjustedActiveBr > 540.0 && oAlive.size > 1) {
        swapLock += min(1.0, (stageAdjustedActiveBr - 540.0) / 160.0) * min(1.0, state.oSwSec / 35.0)
    }

    var koRace = 0.0
    if (uSpec != null && oSpec != null) {
        val uFD = ((estimateCoachFastDmgPctDoubleStatic(uSpec, oSpec) * getPvpStageMultiplierStatic(uAtkStg)) / getPvpStageMultiplierStatic(oDefStg)).coerceAtLeast(0.7)
        val oFD = ((estimateCoachFastDmgPctDoubleStatic(oSpec, uSpec) * getPvpStageMultiplierStatic(oAtkStg)) / getPvpStageMultiplierStatic(uDefStg)).coerceAtLeast(0.7)
        var uBestChg = 40.0
        for (mv in listOf(uSlot?.chargedMove1, uSlot?.chargedMove2, uSpec.meta.chargedMove1, uSpec.meta.chargedMove2).filterNotNull()) {
            if (mv.isBlank()) continue
            val d = (calculateChargedMoveDamagePctStatic(uSpec.meta, oSpec.meta, mv, uSpec.isShadow, oSpec.isShadow).toDouble() * getPvpStageMultiplierStatic(uAtkStg)) / getPvpStageMultiplierStatic(oDefStg)
            if (d > uBestChg) uBestChg = d
        }
        var oBestChg = 40.0
        for (mv in (oObs?.chargedMoves.orEmpty() + listOf(oSpec.meta.chargedMove1, oSpec.meta.chargedMove2))) {
            if (mv.isBlank()) continue
            val d = (calculateChargedMoveDamagePctStatic(oSpec.meta, uSpec.meta, mv, oSpec.isShadow, uSpec.isShadow).toDouble() * getPvpStageMultiplierStatic(oAtkStg)) / getPvpStageMultiplierStatic(uDefStg)
            if (d > oBestChg) oBestChg = d
        }
        val uTKo = estTurnsToKoCoachKt(oHpAct.toDouble(), uFD, uSpec.fastTurns, uSpec.fastEnergy, uEAct, uCheapE, uBestChg, oSh)
        val oTKo = estTurnsToKoCoachKt(uHpAct.toDouble(), oFD, oSpec.fastTurns, oSpec.fastEnergy, oEAct, oCheapE, oBestChg, uSh)
        koRace = (oTKo - uTKo).toDouble() / max(1, oTKo + uTKo).toDouble()
    }

    val uBenchE = uAlive.filter { it != uActIdx }.sumOf { state.uE.getOrElse(it) { 0 } }
    val oBenchE = oAlive.filter { it != oActIdx }.sumOf { state.oE.getOrElse(it) { 0 } }
    val benchBankedEnergy = ((uBenchE - oBenchE) / 100.0).coerceIn(-2.0, 2.0)

    val switchAdvantage = when {
        state.oSwSec > 5 && stageAdjustedActiveBr > 530.0 && uAlive.size >= 2 -> 1.0
        state.uSwSec > 5 && stageAdjustedActiveBr < 470.0 && oAlive.size >= 2 -> -1.0
        else -> 0.0
    }

    val model = getActiveCoachModelStatic()
    val w = model.winProbWeights
    val cal = model.leagueCalibration[normLeague] ?: CoachLeagueCalibrationEntryKt(scale = 1.0, bias = 0.0, battles = 0)
    val fActiveBr = (stageAdjustedActiveBr - 500.0) / 100.0
    val fActiveHp = uHpFrac - oHpFrac

    val z = w.bias +
        w.activeBr * fActiveBr +
        w.activeHp * fActiveHp +
        w.activeEnergyReady * activeEnergyReady +
        w.shieldLead * shieldLead +
        w.shieldMid * shieldMid +
        w.shieldEnd * shieldEnd +
        w.aliveDiff * aliveDiff +
        w.totalHpDiff * totalHpDiff +
        w.backlineAlign * backlineAlign +
        w.swapLock * swapLock +
        w.buffStageNet * buffStageNet +
        w.koRace * koRace +
        w.benchBankedEnergy * benchBankedEnergy +
        w.switchAdvantage * switchAdvantage

    val zCal = (z * (if (cal.scale > 0.0) cal.scale else 1.0) + cal.bias).coerceIn(-18.0, 18.0)
    val prob = 1.0 / (1.0 + kotlin.math.exp(-zCal))
    return ((prob.coerceIn(0.02, 0.98) * 10000.0).roundToInt() / 10000.0)
}

private fun OverlayService.Companion.evaluateFogAndHindsightWinProbStatic(
    myRoster: List<String>,
    oppActualRoster: List<String>,
    revealedOppCount: Int,
    state: MidBattleCompactState,
    league: String,
    metaPriors: List<String>,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): TripleWinProbKt {
    val fullOpp: List<String> = if (oppActualRoster.size >= 3) {
        oppActualRoster.take(3)
    } else {
        oppActualRoster + metaPriors.take((3 - oppActualRoster.size).coerceAtLeast(0))
    }
    val wHind = evaluateMidBattleStateWinProbStatic(myRoster, fullOpp, state, league, myTeamSlots, oppObservedMoves)
    if (revealedOppCount >= 3 || oppActualRoster.size < 2) {
        return TripleWinProbKt(wBlind = wHind, wFog = wHind, wHind = wHind)
    }
    val revealedPrefix: List<String> = oppActualRoster.take(revealedOppCount.coerceAtLeast(1))
    val blindRoster: List<String> = if (revealedPrefix.size == 1) {
        listOf(revealedPrefix[0], BLIND_SLOT_SENTINEL_KT, BLIND_SLOT_SENTINEL_KT)
    } else {
        listOf(revealedPrefix[0], revealedPrefix[1], BLIND_SLOT_SENTINEL_KT)
    }
    val wBlind = evaluateMidBattleStateWinProbStatic(myRoster, blindRoster, state, league, myTeamSlots, oppObservedMoves)

    val priors: List<String> = selectCorrelatedBacklinePriorsKt(revealedPrefix, metaPriors, league)
    if (priors.isEmpty()) return TripleWinProbKt(wBlind = wBlind, wFog = wHind, wHind = wHind)

    var wSum = 0.0
    var wTot = 0.0
    for (pi in priors.indices) {
        val pThird = priors[pi]
        val pSecond = priors[(pi + 1) % priors.size]
        val wt = CORRELATED_PRIOR_WEIGHTS_KT.getOrElse(pi) { 0.12 }
        val assumed = if (revealedPrefix.size == 1) {
            listOf(revealedPrefix[0], pSecond, pThird)
        } else {
            listOf(revealedPrefix[0], revealedPrefix[1], pThird)
        }
        wSum += wt * evaluateMidBattleStateWinProbStatic(myRoster, assumed, state, league, myTeamSlots, oppObservedMoves)
        wTot += wt
    }
    val wFog = ((wSum / wTot.coerceAtLeast(0.01)) * 10000.0).roundToInt() / 10000.0
    return TripleWinProbKt(wBlind = wBlind, wFog = wFog, wHind = wHind)
}

internal fun resolveCoachOpponentPriorsKt(userElo: Int? = null): TempoTurnSimEngine.CoachOpponentPriors {
    val coach = OverlayService.getActiveCoachModelStatic()
    val spW = coach.oppShieldPolicy.weights
    return TempoTurnSimEngine.CoachOpponentPriors(
        pOppShieldNuke = (coach.oppShieldPolicy.shieldRatePct / 55.0).coerceIn(0.15, 0.95),
        pOppShieldBait = coach.oppStrategyProfile.baitRateWithShields.coerceIn(0.10, 0.90),
        maxBaitRisk = TempoTurnSimEngine.DEFAULT_COACH_OPPONENT_PRIORS.maxBaitRisk,
        shieldBias = coach.oppShieldPolicy.bias,
        wDmgFracHp = spW.dmgFracOfHp,
        wRawDmgFrac = spW.rawDmgFrac,
        wIsLethal = spW.isLethal,
        wHas2Shields = spW.has2Shields,
        wIsBait = spW.isBaitMove,
        wOppEnergyReady = spW.oppEnergyReady,
        baitRateWithShields = coach.oppStrategyProfile.baitRateWithShields,
        nukeRateNoShields = coach.oppStrategyProfile.nukeRateNoShields,
        counterSwapBrDropMedian = coach.oppStrategyProfile.counterSwapBrDropMedian,
        oppCatchAttemptRate = coach.oppStrategyProfile.oppCatchAttemptRate,
        oppOptimalTimingRate = coach.oppStrategyProfile.oppOptimalTimingRate,
        minimaxRationalityAlpha = coach.oppStrategyProfile.minimaxRationalityAlpha,
        activeUserElo = userElo ?: 2200,
        abbLeadStayMinBr = coach.tacticalCoach.abbLeadStayMinBr,
        abbBaitMinBr = coach.tacticalCoach.abbBaitMinBr,
        abcLeadStayMinBr = coach.tacticalCoach.abcLeadStayMinBr,
        abcSoftLoseMinBr = coach.tacticalCoach.abcSoftLoseMinBr,
        duoLeadStayMinBr = coach.tacticalCoach.duoLeadStayMinBr,
        duoSoftLoseMinBr = coach.tacticalCoach.duoSoftLoseMinBr,
        counterSwapGainThreshold = coach.tacticalCoach.counterSwapGainThreshold
    )
}

internal fun OverlayService.Companion.packTeamForCoachSimKt(
    roster: List<String>,
    league: String,
    teamSlots: List<OverlayService.TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): Array<TempoTurnSimEngine.PackedCombatant> {
    val r0 = roster.getOrElse(0) { "Azumarill" }.ifBlank { "Azumarill" }
    val r1 = roster.getOrElse(1) { r0 }.ifBlank { r0 }
    val r2 = roster.getOrElse(2) { r1 }.ifBlank { r1 }
    val padded: List<String> = listOf(r0, r1, r2)
    return Array(3) { idx ->
        val rawName = padded[idx]
        val k = coachCleanSpeciesKeyKt(rawName)
        val slot = teamSlots?.find {
            it.name.equals(rawName, ignoreCase = true) || coachCleanSpeciesKeyKt(it.name) == k
        }
        val obs = oppObservedMoves?.find {
            it.species.equals(rawName, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == k
        }
        val spec = resolveCoachCombatantSpecStatic(rawName, league, slotOverride = slot, oppObserved = obs)
        val ch1 = slot?.chargedMove1?.takeIf { it.isNotBlank() }
            ?: obs?.chargedMoves?.getOrNull(0)?.takeIf { it.isNotBlank() }
            ?: spec.meta.chargedMove1
        val ch2 = slot?.chargedMove2?.takeIf { it.isNotBlank() }
            ?: obs?.chargedMoves?.getOrNull(1)?.takeIf { it.isNotBlank() }
            ?: spec.meta.chargedMove2
        val member = slot?.copy(
            fastMove = slot.fastMove.ifBlank { spec.fastMoveName },
            chargedMove1 = ch1,
            chargedMove2 = ch2
        ) ?: OverlayService.TeamMember(
            name = spec.meta.name.ifBlank { rawName },
            cp = 0,
            fastMove = spec.fastMoveName,
            chargedMove1 = ch1,
            chargedMove2 = ch2,
            isBestBuddy = false
        )
        TempoTurnSimEngine.packCombatantCachedForLeague(member, league, slot?.plusMoveLevel)
    }
}

internal fun inferCausalTagFromInflectionKt(inf: OverlayService.BattleInflectionPoint): String {
    inf.causalTag?.takeIf { it.isNotBlank() }?.let { return it }
    val txt = "${inf.actualSummary} ${inf.bestAltSummary}".lowercase()
    if ((inf.revealedOppCount ?: 3) < 3 && inf.deltaHind <= -0.14 && inf.deltaFog >= -0.05) {
        return "BACKLINE_PUNISH"
    }
    if (inf.kind == "SHIELD" || inf.kind == "NO_SHIELD" ||
        txt.contains("shield") || txt.contains("endgame") || txt.contains("0s") || txt.contains("1s")
    ) {
        return "SHIELD_CASCADE"
    }
    if (inf.kind == "SWAP" || txt.contains("swap") || txt.contains("pivot") || txt.contains("lock") || txt.contains("align")) {
        return "SWITCH_LOCK"
    }
    if (txt.contains("farm-down") || txt.contains("overfarm") || txt.contains("fainted holding") || txt.contains("wasted")) {
        return "ENERGY_WASTE"
    }
    return "TEMPO_FLIP"
}

private data class CausalDiffClauseKt(
    val causalTag: String,
    val actualClause: String,
    val altClause: String,
    val hindsightPrefix: String
)

private fun classifyCounterfactualCausalDiffKt(
    infKind: String,
    revAtT: Int,
    actRes: TempoTurnSimEngine.MidBattleFullRolloutResult,
    altRes: TempoTurnSimEngine.MidBattleFullRolloutResult,
    altOppTeam: List<String>,
    actualOppTeam: List<String>,
    uMon: String,
    oMon: String,
    isWinLine: Boolean,
    hindAltRes: TempoTurnSimEngine.MidBattleFullRolloutResult?,
    preSt: OverlayService.MidBattleCompactState? = null,
    actHpAfter: Int? = null
): CausalDiffClauseKt {
    val actShUse = actRes.milestones.count { it.kind == "SHIELD_USE" && it.actor == "user" }
    val altShUse = altRes.milestones.count { it.kind == "SHIELD_USE" && it.actor == "user" }
    val actKoU = actRes.milestones.firstOrNull { it.kind == "KO_EVENT" && it.actor == "opp" }
    val altKoO = altRes.milestones.firstOrNull { it.kind == "KO_EVENT" && it.actor == "user" }
    val actSwapOpp = actRes.milestones.firstOrNull { it.kind == "SWAP_LOCK" && it.actor == "opp" }
    val altSwapOpp = altRes.milestones.firstOrNull { it.kind == "SWAP_LOCK" && it.actor == "opp" }
    val altEndgame = altRes.milestones.firstOrNull { it.kind == "ENDGAME_1V1" }
    val aliveOppIdx = if (preSt != null) {
        listOf(2, 1, 0).firstOrNull { oi -> oi != preSt.oIdx && (preSt.oHp.getOrElse(oi) { 0 } > 0) } ?: preSt.oIdx
    } else 2
    val aliveOppMon = shortPokeCoachNameKt(altOppTeam.getOrElse(aliveOppIdx) { oMon }.ifBlank { "opp backline" })

    var hindsightPrefix = ""
    if (revAtT < 3 && actualOppTeam.getOrNull(2)?.isNotBlank() == true) {
        val back3 = shortPokeCoachNameKt(actualOppTeam[2])
        if (hindAltRes != null && (hindAltRes.terminalWinProb - altRes.terminalWinProb) <= -0.10 && !isWinLine) {
            hindsightPrefix = "Hindsight vs. actual $back3 backline: "
        } else if (hindAltRes != null && hindAltRes.winnerSide == "user" && actRes.winnerSide == "opp" && isWinLine) {
            hindsightPrefix = "Hindsight vs. actual $back3 backline: "
        }
    }

    if (infKind == "SHIELD" || infKind == "NO_SHIELD" ||
        (altRes.finalUShields > actRes.finalUShields && altRes.winnerSide != actRes.winnerSide)
    ) {
        val altAliveStr = if (altEndgame != null) {
            "${shortPokeCoachNameKt(altEndgame.subject)} ${altRes.finalUShields}S"
        } else {
            "${altRes.finalUShields}S endgame"
        }
        val koTarget = shortPokeCoachNameKt(actKoU?.target ?: altKoO?.target ?: uMon)
        if (infKind == "NO_SHIELD") {
            val hpB = preSt?.uHp?.getOrElse(preSt.uIdx) { 100 } ?: 100
            val didFaint = actHpAfter?.let { it <= 0 } ?: true
            val shHeld = preSt?.uSh ?: 1
            val actualClause = if (didFaint) {
                "$uMon dropped early holding $shHeld unused shield${if (shHeld == 1) "" else "s"}"
            } else {
                "$uMon absorbed heavy chip (${hpB}→${actHpAfter}% HP) holding ${shHeld}S"
            }
            return CausalDiffClauseKt(
                causalTag = "SHIELD_CASCADE",
                actualClause = actualClause,
                altClause = "keeps ${shortPokeCoachNameKt(altKoO?.subject ?: koTarget)} alive for $altAliveStr win-con",
                hindsightPrefix = hindsightPrefix
            )
        }
        if (actShUse > altShUse || altRes.finalUShields > actRes.finalUShields) {
            return CausalDiffClauseKt(
                causalTag = "SHIELD_CASCADE",
                actualClause = "left $aliveOppMon facing 0S late",
                altClause = "keeps $altAliveStr vs $aliveOppMon",
                hindsightPrefix = hindsightPrefix
            )
        }
    }

    if (infKind == "SWAP" || (actSwapOpp != null && altSwapOpp == null)) {
        val oppSwMon = shortPokeCoachNameKt(actSwapOpp?.subject ?: aliveOppMon.ifBlank { "counter" })
        if (actSwapOpp != null) {
            return CausalDiffClauseKt(
                causalTag = "SWITCH_LOCK",
                actualClause = "locked into $oppSwMon 45s counter-swap alignment",
                altClause = "keeps alignment flexibility & dodges $oppSwMon sweep",
                hindsightPrefix = hindsightPrefix
            )
        }
        return CausalDiffClauseKt(
            causalTag = "SWITCH_LOCK",
            actualClause = "conceded alignment vs $aliveOppMon",
            altClause = "flips switch alignment (${altRes.turnCount}T sim ${if (altRes.winnerSide == "user") "win" else "edge"})",
            hindsightPrefix = hindsightPrefix
        )
    }

    if (revAtT < 3 && hindsightPrefix.isNotEmpty()) {
        val back3 = shortPokeCoachNameKt(actualOppTeam.getOrElse(2) { altOppTeam.getOrElse(2) { "backline" } })
        return CausalDiffClauseKt(
            causalTag = "BACKLINE_PUNISH",
            actualClause = "exposed win-con before $back3 revealed",
            altClause = "preserves coverage into unrevealed $back3",
            hindsightPrefix = hindsightPrefix
        )
    }

    val hasHighEnergyKo = actRes.milestones.any { it.kind == "ENERGY_THRESHOLD" && it.actor == "user" } && actRes.winnerSide == "opp"
    if (infKind == "CHARGED_THROW" && hasHighEnergyKo) {
        return CausalDiffClauseKt(
            causalTag = "ENERGY_WASTE",
            actualClause = "missed energy-farm window & lost pace",
            altClause = "converts surplus energy into shield-strip pressure",
            hindsightPrefix = hindsightPrefix
        )
    }

    val firstAltKo = if (altKoO != null) {
        "${shortPokeCoachNameKt(altKoO.subject)} KOs ${shortPokeCoachNameKt(altKoO.target)}"
    } else {
        "wins endgame race"
    }
    return CausalDiffClauseKt(
        causalTag = "TEMPO_FLIP",
        actualClause = "lost fast/charged pacing in midgame race",
        altClause = "$firstAltKo (${(altRes.terminalWinProb * 100.0).roundToInt()}% sim)",
        hindsightPrefix = hindsightPrefix
    )
}

private fun buildInflectionWhyLinesKt(
    inf: OverlayService.BattleInflectionPoint,
    myRoster: List<String>,
    oppRoster: List<String>,
    league: String = "GREAT LEAGUE",
    revAtT: Int,
    preSt: MidBattleCompactState,
    actualBr: OverlayService.WhatIfBranchOptionKt?,
    bestAltBr: OverlayService.WhatIfBranchOptionKt,
    rolloutDeltaFog: Double,
    myTeamSlots: List<OverlayService.TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): Triple<String, String, String> {
    val uMon = shortPokeCoachNameKt(myRoster.getOrElse(preSt.uIdx) { myRoster.firstOrNull().orEmpty() }.ifEmpty { "Active" })
    val oMon = shortPokeCoachNameKt(oppRoster.getOrElse(preSt.oIdx) { oppRoster.firstOrNull().orEmpty() }.ifEmpty { "Opp" })
    val actSt = actualBr?.resultingState
    val actEvPct = ((actualBr?.wFog ?: inf.wAfterFog) * 100.0).roundToInt()
    val altEvPct = (bestAltBr.wFog * 100.0).roundToInt()
    val sum = inf.actualSummary

    val myPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(myRoster, league, myTeamSlots, null)
    val priors = resolveCoachOpponentPriorsKt()
    val topPriorOppRoster: List<String> = if (revAtT < 3 && !bestAltBr.priorRiskSpecies.isNullOrBlank()) {
        listOf(
            oppRoster.getOrElse(0) { "Azumarill" },
            if (revAtT >= 2 && oppRoster.getOrNull(1)?.isNotBlank() == true) oppRoster[1] else bestAltBr.priorRiskSpecies,
            oppRoster.getOrNull(2)?.takeIf { it.isNotBlank() } ?: bestAltBr.priorRiskSpecies
        )
    } else oppRoster
    val fogOppPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(topPriorOppRoster, league, null, oppObservedMoves)
    val actualOppPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(oppRoster, league, null, oppObservedMoves)
    val actStateIn = actSt ?: preSt
    val altStateIn = bestAltBr.resultingState
    val actFull = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, fogOppPacked, actStateIn, "empirical_skilled", priors, true, inf.tSec)
    val altFull = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, fogOppPacked, altStateIn, "empirical_skilled", priors, true, inf.tSec)
    val hindAltFull = if (revAtT < 3) {
        TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, actualOppPacked, altStateIn, "empirical_skilled", priors, true, inf.tSec)
    } else null

    val causal = classifyCounterfactualCausalDiffKt(
        infKind = inf.kind,
        revAtT = revAtT,
        actRes = actFull,
        altRes = altFull,
        altOppTeam = topPriorOppRoster,
        actualOppTeam = oppRoster,
        uMon = uMon,
        oMon = oMon,
        isWinLine = rolloutDeltaFog >= 0.0,
        hindAltRes = hindAltFull,
        preSt = preSt,
        actHpAfter = actSt?.uHp?.getOrElse(preSt.uIdx) { preSt.uHp[preSt.uIdx] }
    )

    val core: String = when (inf.kind) {
        "SHIELD" -> {
            val keptHp = actSt?.uHp?.getOrElse(preSt.uIdx) { preSt.uHp[preSt.uIdx] } ?: preSt.uHp[preSt.uIdx]
            val shLeft = actSt?.uSh ?: (preSt.uSh - 1).coerceAtLeast(0)
            "Shielded $uMon ($keptHp% HP, ${shLeft}S left)"
        }
        "NO_SHIELD" -> {
            val hpB = preSt.uHp.getOrElse(preSt.uIdx) { 100 }
            val hpA = actSt?.uHp?.getOrElse(preSt.uIdx) { (hpB - 30).coerceAtLeast(0) } ?: (hpB - 30).coerceAtLeast(0)
            if (hpA <= 0) "$uMon fainted w/ ${preSt.uSh}S" else "$uMon ${hpB}→${hpA}% HP"
        }
        "SWAP" -> when {
            sum.contains("Sent in ", ignoreCase = true) || sum.contains("post-faint", ignoreCase = true) -> {
                val inIdx = actSt?.uIdx ?: inf.chosenSwapIdx ?: preSt.uIdx
                "Sent in ${shortPokeCoachNameKt(myRoster.getOrElse(inIdx) { uMon })} vs $oMon"
            }
            sum.startsWith("Stayed in", ignoreCase = true) || sum.startsWith("Held ", ignoreCase = true) ->
                "Stayed $uMon vs $oMon"
            else -> "Swapped to ${shortPokeCoachNameKt(myRoster.getOrElse(actSt?.uIdx ?: preSt.uIdx) { uMon })}"
        }
        else -> when {
            sum.contains("leaked", ignoreCase = true) -> "Leaked turns vs $oMon"
            sum.contains("missed Farm-Down") -> "Threw early vs low-$oMon"
            else -> "Threw ${inf.chosenUserMoveName?.ifBlank { "charged move" } ?: "charged move"} vs $oMon"
        }
    }

    val actualParts: MutableList<String> = mutableListOf(core)
    if (rolloutDeltaFog < 0.0 && causal.actualClause.isNotEmpty()) actualParts.add(causal.actualClause)
    else if (rolloutDeltaFog >= 0.0 && causal.altClause.isNotEmpty()) actualParts.add("outpaced opp endgame")
    actualParts.add("$actEvPct% EV")

    val rawActualWhy = condenseCoachTextKt("${causal.hindsightPrefix}${actualParts.joinToString(" · ")}", 185)
    val altCleanLbl = bestAltBr.label.replace(Regex("^[🔄🛡️⏭️🧲⚖️⚡⏱️]+\\s*"), "").trim()
        .ifBlank { bestAltBr.detail.ifBlank { "Alt line" } }
    val rawAltWhy = condenseCoachTextKt(
        "${causal.hindsightPrefix}$altCleanLbl: ${causal.altClause} ($altEvPct% vs $actEvPct% EV)",
        185
    )
    return Triple(rawActualWhy, rawAltWhy, causal.causalTag)
}

internal fun OverlayService.Companion.computeWinProbabilityTimelineStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    result: String,
    timelineEvents: List<BattleTimelineEvent>?,
    totalDurationSec: Double? = null,
    moveTimingAudit: MoveTimingAuditSummary? = null,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    searchDepth: Int = 2
): Pair<List<WinProbPoint>, List<BattleInflectionPoint>> {
    val effDepth = searchDepth.coerceIn(1, 4)
    val normLeague = normalizeLeagueKeyStatic(league)
    val fallbackMons = getTopMetaPoolForLeagueStatic(normLeague).take(3)
    val myLead = myTeam.getOrNull(0)?.trim().orEmpty().ifBlank { fallbackMons.getOrElse(0) { "Azumarill" } }
    val mySwap = myTeam.getOrNull(1)?.trim().orEmpty().ifBlank { myLead }
    val myClose = myTeam.getOrNull(2)?.trim().orEmpty().ifBlank { mySwap }
    val myRoster: List<String> = listOf(myLead, mySwap, myClose).filter { it.isNotEmpty() }
    val oppRoster: List<String> = oppTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
    if (oppRoster.isEmpty()) return emptyList<WinProbPoint>() to emptyList<BattleInflectionPoint>()

    val metaPriors: List<String> = resolveBlendedCoachMetaPriorsKt(normLeague)
    val normalized = normalizeCoachTimelineEventsKt(timelineEvents, totalDurationSec)
    val initialStateKt = MidBattleCompactState(
        uIdx = 0,
        oIdx = 0,
        uHp = listOf(100, 100, 100),
        oHp = listOf(100, 100, 100),
        uE = listOf(0, 0, 0),
        oE = listOf(0, 0, 0),
        uSh = 2,
        oSh = 2,
        uSwSec = 0,
        oSwSec = 0
    )
    val initProb = evaluateFogAndHindsightWinProbStatic(
        myRoster = myRoster,
        oppActualRoster = oppRoster,
        revealedOppCount = 1,
        state = initialStateKt,
        league = normLeague,
        metaPriors = metaPriors,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = oppObservedMoves
    )
    val isWin = result.equals("WIN", ignoreCase = true)

    fun round3Kt(v: Double): Double = (v * 1000.0).roundToInt() / 1000.0
    if (normalized.isEmpty()) {
        val tEnd = max(10.0, totalDurationSec ?: 90.0)
        return listOf(
            WinProbPoint(0.0, round3Kt(initProb.wFog), round3Kt(initProb.wHind), null, round3Kt(initProb.wBlind)),
            WinProbPoint((tEnd * 10.0).roundToInt() / 10.0, if (isWin) 1.0 else 0.0, if (isWin) 1.0 else 0.0, null, if (isWin) 1.0 else 0.0)
        ) to emptyList()
    }

    fun findIdx(roster: List<String>, raw: String?): Int {
        if (raw.isNullOrBlank()) return -1
        val exact = roster.indexOfFirst { it.equals(raw, ignoreCase = true) }
        if (exact >= 0) return exact
        val k = coachCleanSpeciesKeyKt(raw)
        return roster.indexOfFirst { coachCleanSpeciesKeyKt(it) == k }
    }

    var uIdx = 0
    var oIdx = 0
    val uHp = intArrayOf(100, 100, 100)
    val oHp = intArrayOf(100, 100, 100)
    val uE = intArrayOf(0, 0, 0)
    val oE = intArrayOf(0, 0, 0)
    val uAtkStg = intArrayOf(0, 0, 0)
    val uDefStg = intArrayOf(0, 0, 0)
    val oAtkStg = intArrayOf(0, 0, 0)
    val oDefStg = intArrayOf(0, 0, 0)
    var uSh = 2
    var oSh = 2
    var uSwSec = 0
    var oSwSec = 0
    var uMorpekoHangry = false
    var oMorpekoHangry = false
    var revealedOppCount = 1

    val curve: MutableList<WinProbPoint> = mutableListOf(
        WinProbPoint(0.0, round3Kt(initProb.wFog), round3Kt(initProb.wHind), null, round3Kt(initProb.wBlind))
    )
    val candInflections: MutableList<BattleInflectionPoint> = mutableListOf()
    val timingByTDec: Map<Int, MoveTimingThrowAudit> =
        (moveTimingAudit?.throws ?: emptyList()).associateBy { (it.tSec * 10.0).roundToInt() }

    var prevProb: TripleWinProbKt = initProb
    var prevEventT = 0.0
    var bestSubThresholdUnsh: Pair<Double, BattleInflectionPoint>? = null
    val faintedUserSlots = BooleanArray(3) { false }
    val faintedOppSlots = BooleanArray(3) { false }
    var phaseStartUserHpInf = 100
    var phaseStartUserEnergyInf = 0

    fun findUSlotTimeline(sp: String): TeamMember? {
        val k = coachCleanSpeciesKeyKt(sp)
        return myTeamSlots?.find { it.name.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.name) == k }
    }
    fun findOObsTimeline(sp: String): OpponentObservedMoves? {
        val k = coachCleanSpeciesKeyKt(sp)
        return oppObservedMoves?.find { it.species.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == k }
    }

    fun snapState(): MidBattleCompactState = MidBattleCompactState(
        uIdx = uIdx,
        oIdx = oIdx,
        uHp = uHp.toList(),
        oHp = oHp.toList(),
        uE = uE.toList(),
        oE = oE.toList(),
        uSh = uSh,
        oSh = oSh,
        uSwSec = uSwSec,
        oSwSec = oSwSec,
        uAtkStg = uAtkStg.toList(),
        uDefStg = uDefStg.toList(),
        oAtkStg = oAtkStg.toList(),
        oDefStg = oDefStg.toList(),
        uMorpekoHangry = uMorpekoHangry,
        oMorpekoHangry = oMorpekoHangry
    )

    fun isSlotProvenAliveAfter(curIdx: Int, slotIdx: Int, isUser: Boolean): Boolean {
        val roster = if (isUser) myRoster else oppRoster
        val sp = roster.getOrNull(slotIdx)?.trim().orEmpty()
        val spKey = if (sp.isNotEmpty()) coachCleanSpeciesKeyKt(sp) else ""
        for (j in (curIdx + 1) until normalized.size) {
            val fut = normalized[j]
            if (fut.isSyntheticKo) continue
            val fe = fut.ev
            val sHpArr = if (isUser) fe.userSlotHpPct else fe.oppSlotHpPct
            if ((sHpArr?.getOrNull(slotIdx) ?: -1) > 0) return true
            if (spKey.isEmpty()) continue
            val side = if (isUser) "user" else "opp"
            if (fut.typeUpper == "SWAP" && fut.actorLower == side) {
                if (coachCleanSpeciesKeyKt(fe.pokemonIn.orEmpty()) == spKey ||
                    coachCleanSpeciesKeyKt(fe.pokemonOut.orEmpty()) == spKey
                ) return true
            } else if (fut.typeUpper == "FAINT" && fut.actorLower == side) {
                if (coachCleanSpeciesKeyKt(fe.pokemonIn.orEmpty()) == spKey) return true
                if (coachCleanSpeciesKeyKt(fe.pokemonFainted.orEmpty()) == spKey ||
                    coachCleanSpeciesKeyKt(fe.pokemonOut.orEmpty()) == spKey
                ) return false
            } else if (fut.typeUpper == "CHARGED_ATTACK") {
                if (fut.actorLower == side && coachCleanSpeciesKeyKt(fe.activePokemon.orEmpty()) == spKey) return true
                if (fut.actorLower != side && coachCleanSpeciesKeyKt(fe.defenderPokemon.orEmpty()) == spKey) return true
            }
        }
        return false
    }

    var prevEventWasCharged = false
    var lastVoluntaryOppSwapT = -999.0

    for ((idx, item) in normalized.withIndex()) {
        val ev = item.ev
        val dtSecRaw = max(0.0, item.t - prevEventT)
        val dtSec = dtSecRaw.roundToInt().coerceAtLeast(0)
        prevEventT = item.t
        uSwSec = (uSwSec - dtSec).coerceAtLeast(0)
        oSwSec = (oSwSec - dtSec).coerceAtLeast(0)

        if (dtSecRaw > 0.5 && !item.isSyntheticKo && uHp[uIdx] > 0 && oHp[oIdx] > 0) {
            val activeSec = if (prevEventWasCharged) max(0.0, dtSecRaw - 9.5) else dtSecRaw
            if (activeSec >= 0.5) {
                val uSpStep = resolveCoachCombatantSpecStatic(myRoster.getOrElse(uIdx) { myLead }, normLeague, slotOverride = findUSlotTimeline(myRoster.getOrElse(uIdx) { myLead }))
                val oSpStep = resolveCoachCombatantSpecStatic(oppRoster.getOrElse(oIdx) { oppRoster.first() }, normLeague, oppObserved = findOObsTimeline(oppRoster.getOrElse(oIdx) { oppRoster.first() }))
                val uAddE = ((activeSec / max(0.5, uSpStep.fastTurns * 0.5)) * uSpStep.fastEnergy).roundToInt()
                val oAddE = ((activeSec / max(0.5, oSpStep.fastTurns * 0.5)) * oSpStep.fastEnergy).roundToInt()
                uE[uIdx] = (uE[uIdx] + uAddE).coerceIn(0, 100)
                oE[oIdx] = (oE[oIdx] + oAddE).coerceIn(0, 100)
            }
        }

        if (item.typeUpper == "CHARGED_ATTACK") {
            if (item.actorLower == "user") {
                val uAct = findIdx(myRoster, ev.activePokemon)
                if (uAct >= 0) uIdx = uAct
                val oDef = findIdx(oppRoster, ev.defenderPokemon)
                if (oDef >= 0) {
                    oIdx = oDef
                    revealedOppCount = max(revealedOppCount, oDef + 1)
                }
            } else {
                val oAct = findIdx(oppRoster, ev.activePokemon)
                if (oAct >= 0) {
                    oIdx = oAct
                    revealedOppCount = max(revealedOppCount, oAct + 1)
                }
                val uDef = findIdx(myRoster, ev.defenderPokemon)
                if (uDef >= 0) uIdx = uDef
            }
        } else if (item.typeUpper == "SWAP") {
            if (item.actorLower == "user") uSwSec = 0 else oSwSec = 0
        }
        if (uHp[uIdx] <= 0) {
            (0 until min(3, myRoster.size)).firstOrNull { uHp[it] > 0 }?.let { uIdx = it }
        }
        if (oHp[oIdx] <= 0) {
            (0 until min(3, oppRoster.size)).firstOrNull { oHp[it] > 0 }?.let { oIdx = it }
        }
        val basePreState = snapState()
        val preState: MidBattleCompactState = if (item.typeUpper == "CHARGED_ATTACK") {
            if (item.actorLower == "user") {
                val uSpPre = resolveCoachCombatantSpecStatic(myRoster.getOrElse(basePreState.uIdx) { myLead }, normLeague, slotOverride = findUSlotTimeline(myRoster.getOrElse(basePreState.uIdx) { myLead }))
                val mvPreNm = ev.inferredMoveName?.trim().orEmpty()
                val inferredCost = if (mvPreNm.isNotEmpty() && !mvPreNm.equals("Charged Attack", true) && !mvPreNm.equals("Charged Move", true)) {
                    resolveChargedMoveStatsStatic(mvPreNm, uSpPre.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
                } else {
                    (ev.requiredMoveEnergy ?: 45).coerceIn(35, 100)
                }
                val postRecE = ev.userEnergy?.let { (it.coerceAtLeast(0) + inferredCost).coerceIn(0, 100) } ?: 0
                val preE = (ev.preThrowEnergy ?: if (postRecE > 0) postRecE else (ev.requiredMoveEnergy ?: 0)).coerceIn(0, 100)
                val updUE = basePreState.uE.toMutableList()
                if (preE > updUE[basePreState.uIdx]) updUE[basePreState.uIdx] = preE
                val updUHp = basePreState.uHp.toMutableList()
                val slotUHpNow = ev.userSlotHpPct?.getOrNull(basePreState.uIdx) ?: -1
                if (slotUHpNow > 0 && updUHp[basePreState.uIdx] <= 0) {
                    updUHp[basePreState.uIdx] = slotUHpNow.coerceIn(1, 100)
                }
                val updOHp = basePreState.oHp.toMutableList()
                ev.hpBeforePct?.takeIf { it > 0 }?.let { updOHp[basePreState.oIdx] = it.coerceIn(1, 100) }
                val updOE = basePreState.oE.toMutableList()
                ev.oppEnergy?.let { updOE[basePreState.oIdx] = it.coerceIn(0, 100) }
                basePreState.copy(uHp = updUHp, oHp = updOHp, uE = updUE, oE = updOE)
            } else {
                val updUHp = basePreState.uHp.toMutableList()
                ev.hpBeforePct?.takeIf { it > 0 }?.let { updUHp[basePreState.uIdx] = it.coerceIn(1, 100) }
                val updUE = basePreState.uE.toMutableList()
                ev.userEnergy?.let { updUE[basePreState.uIdx] = it.coerceIn(0, 100) }
                val updOE = basePreState.oE.toMutableList()
                val oSpPre = resolveCoachCombatantSpecStatic(oppRoster.getOrElse(basePreState.oIdx) { oppRoster.first() }, normLeague, oppObserved = findOObsTimeline(oppRoster.getOrElse(basePreState.oIdx) { oppRoster.first() }))
                val oMvPreNm = ev.inferredMoveName?.trim().orEmpty()
                val oInfCost = if (oMvPreNm.isNotEmpty() && !oMvPreNm.equals("Charged Attack", true) && !oMvPreNm.equals("Charged Move", true)) {
                    resolveChargedMoveStatsStatic(oMvPreNm, oSpPre.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
                } else 45
                ev.oppEnergy?.let {
                    updOE[basePreState.oIdx] = max(updOE[basePreState.oIdx], (it.coerceAtLeast(0) + oInfCost).coerceIn(0, 100))
                }
                basePreState.copy(uHp = updUHp, uE = updUE, oE = updOE)
            }
        } else {
            basePreState
        }

        val candOppName = if (item.actorLower == "opp") ev.pokemonIn ?: ev.activePokemon.orEmpty() else ev.defenderPokemon.orEmpty()
        val oMatchIdx = findIdx(oppRoster, candOppName)
        if (oMatchIdx >= 0 && oMatchIdx + 1 > revealedOppCount) {
            revealedOppCount = oMatchIdx + 1
        }

        ev.userSlotHpPct?.let { arr ->
            for (i in 0..2) {
                val v = arr.getOrNull(i) ?: continue
                if (v > 0) {
                    if (!faintedUserSlots[i] || isSlotProvenAliveAfter(idx, i, isUser = true)) {
                        faintedUserSlots[i] = false
                        uHp[i] = v.coerceIn(1, 100)
                    }
                } else if (v == 0) {
                    val keepAlive = isSlotProvenAliveAfter(idx, i, isUser = true) ||
                        (!faintedUserSlots[i] && i != uIdx && item.typeUpper != "FAINT")
                    if (!keepAlive) uHp[i] = 0 else if (uHp[i] <= 0) uHp[i] = 1
                }
            }
        }
        ev.oppSlotHpPct?.let { arr ->
            for (i in 0..2) {
                val v = arr.getOrNull(i) ?: continue
                if (v > 0) {
                    if (!faintedOppSlots[i] || isSlotProvenAliveAfter(idx, i, isUser = false)) {
                        faintedOppSlots[i] = false
                        oHp[i] = v.coerceIn(1, 100)
                    }
                } else if (v == 0) {
                    val keepAlive = isSlotProvenAliveAfter(idx, i, isUser = false) ||
                        (!faintedOppSlots[i] && i != oIdx && item.typeUpper != "FAINT")
                    if (!keepAlive) oHp[i] = 0 else if (oHp[i] <= 0) oHp[i] = 1
                }
            }
        }
        uSh = ev.userShieldsRemaining.coerceIn(0, 2)
        oSh = ev.oppShieldsRemaining.coerceIn(0, 2)
        ev.playerSwapRemainingSec?.let { uSwSec = it.coerceAtLeast(0) }
        ev.oppSwapRemainingSec?.let { oSwSec = it.coerceAtLeast(0) }

        when (item.typeUpper) {
            "FAINT" -> {
                if (item.actorLower == "user") {
                    val fIdx = findIdx(myRoster, ev.pokemonFainted ?: ev.pokemonOut).takeIf { it >= 0 } ?: uIdx
                    uHp[fIdx] = 0
                    uE[fIdx] = 0
                    uAtkStg[fIdx] = 0
                    uDefStg[fIdx] = 0
                    if (fIdx == uIdx) uMorpekoHangry = false
                    if (!isSlotProvenAliveAfter(idx, fIdx, isUser = true)) faintedUserSlots[fIdx] = true
                    val inIdx = findIdx(myRoster, ev.pokemonIn)
                    val nextUIdx = if (inIdx >= 0) inIdx else (uHp.indexOfFirst { it > 0 }.takeIf { it >= 0 } ?: uIdx)
                    if (nextUIdx != uIdx) uMorpekoHangry = false
                    uIdx = nextUIdx
                } else {
                    val fIdx = findIdx(oppRoster, ev.pokemonFainted ?: ev.pokemonOut).takeIf { it >= 0 } ?: oIdx
                    oHp[fIdx] = 0
                    oE[fIdx] = 0
                    oAtkStg[fIdx] = 0
                    oDefStg[fIdx] = 0
                    if (fIdx == oIdx) oMorpekoHangry = false
                    if (!isSlotProvenAliveAfter(idx, fIdx, isUser = false)) faintedOppSlots[fIdx] = true
                    val inIdx = findIdx(oppRoster, ev.pokemonIn)
                    if (inIdx >= 0) {
                        if (inIdx != oIdx) oMorpekoHangry = false
                        oIdx = inIdx
                        revealedOppCount = max(revealedOppCount, inIdx + 1)
                    } else {
                        oHp.indexOfFirst { it > 0 }.takeIf { it >= 0 }?.let {
                            if (it != oIdx) oMorpekoHangry = false
                            oIdx = it
                        }
                    }
                }
            }
            "SWAP" -> {
                val inIdx = findIdx(if (item.actorLower == "user") myRoster else oppRoster, ev.pokemonIn)
                if (item.actorLower == "user") {
                    uAtkStg[uIdx] = 0
                    uDefStg[uIdx] = 0
                    uMorpekoHangry = false
                    if (inIdx >= 0) uIdx = inIdx
                    if ((ev.playerSwapRemainingSec ?: 0) <= 0) uSwSec = 45
                } else {
                    if (ev.lastOppSwitchWasFaint != true) lastVoluntaryOppSwapT = item.t
                    oAtkStg[oIdx] = 0
                    oDefStg[oIdx] = 0
                    oMorpekoHangry = false
                    if (inIdx >= 0) {
                        oIdx = inIdx
                        revealedOppCount = max(revealedOppCount, inIdx + 1)
                    }
                    if ((ev.oppSwapRemainingSec ?: 0) <= 0) oSwSec = 45
                }
            }
            "CHARGED_ATTACK" -> {
                val mvStageName = ev.inferredMoveName?.trim().orEmpty()
                if (!item.isSyntheticKo && mvStageName.isNotEmpty()) {
                    if (item.actorLower == "user") {
                        applyMoveBuffStagesForCoachKt(mvStageName, ev.shielded == true, uAtkStg, uDefStg, uIdx, oAtkStg, oDefStg, oIdx)
                    } else {
                        applyMoveBuffStagesForCoachKt(mvStageName, ev.shielded == true, oAtkStg, oDefStg, oIdx, uAtkStg, uDefStg, uIdx)
                    }
                }
                if (!item.isSyntheticKo) {
                    if (item.actorLower == "user" && isMorpekoSpeciesStatic(myRoster.getOrNull(uIdx))) {
                        uMorpekoHangry = !uMorpekoHangry
                    } else if (item.actorLower == "opp" && isMorpekoSpeciesStatic(oppRoster.getOrNull(oIdx))) {
                        oMorpekoHangry = !oMorpekoHangry
                    }
                }
                ev.userEnergy?.let { uE[uIdx] = it.coerceIn(0, 100) }
                ev.oppEnergy?.let { oE[oIdx] = it.coerceIn(0, 100) }
                ev.hpAfterPct?.let { hpA ->
                    if (item.actorLower == "user") {
                        val evSlot = ev.oppSlotHpPct?.getOrNull(oIdx)
                        if (hpA > 0) {
                            oHp[oIdx] = hpA.coerceIn(1, 100)
                        } else if ((evSlot ?: 0) > 0 || isSlotProvenAliveAfter(idx, oIdx, isUser = false)) {
                            oHp[oIdx] = (evSlot?.takeIf { it > 0 } ?: oHp[oIdx]).coerceIn(1, 100)
                        } else {
                            oHp[oIdx] = 0
                        }
                    } else {
                        val evSlot = ev.userSlotHpPct?.getOrNull(uIdx)
                        if (hpA > 0) {
                            uHp[uIdx] = hpA.coerceIn(1, 100)
                        } else if ((evSlot ?: 0) > 0 || isSlotProvenAliveAfter(idx, uIdx, isUser = true)) {
                            uHp[uIdx] = (evSlot?.takeIf { it > 0 } ?: uHp[uIdx]).coerceIn(1, 100)
                        } else {
                            uHp[uIdx] = 0
                        }
                    }
                }
            }
        }

        val curState = snapState()
        val postProb = evaluateFogAndHindsightWinProbStatic(
            myRoster, oppRoster, revealedOppCount, curState, normLeague, metaPriors, myTeamSlots, oppObservedMoves
        )
        if (item.typeUpper == "CHARGED_ATTACK" || item.typeUpper == "SWAP" || item.typeUpper == "FAINT") {
            curve.add(WinProbPoint((item.t * 10.0).roundToInt() / 10.0, round3Kt(postProb.wFog), round3Kt(postProb.wHind), null, round3Kt(postProb.wBlind)))
        }

        if (!item.isSyntheticKo && item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp" && preState.uSh > 0) {
            val mvName = ev.inferredMoveName ?: "Charged Attack"
            val didShield = ev.shielded == true
            val uMon = myRoster.getOrElse(preState.uIdx) { myLead }
            val oMon = oppRoster.getOrElse(preState.oIdx) { oppRoster.first() }
            val altUHp = curState.uHp.toMutableList()
            val altUE = curState.uE.toMutableList()
            var altUIdx = curState.uIdx
            val altUSh: Int
            val hpBefore = ev.hpBeforePct ?: preState.uHp[preState.uIdx]
            if (didShield) {
                val uSpec = resolveCoachCombatantSpecStatic(uMon, normLeague)
                val oSpec = resolveCoachCombatantSpecStatic(oMon, normLeague)
                val dmgPct = ev.expectedMoveDmgPct?.takeIf { it > 0 }
                    ?: calculateChargedMoveDamagePctStatic(oSpec.meta, uSpec.meta, mvName, oSpec.isShadow, uSpec.isShadow)
                altUSh = preState.uSh.coerceIn(0, 2)
                altUHp[preState.uIdx] = (hpBefore - dmgPct).coerceAtLeast(0)
                if (altUHp[preState.uIdx] <= 0) {
                    altUE[preState.uIdx] = 0
                    val nxt = altUHp.indices.firstOrNull { it != preState.uIdx && altUHp[it] > 0 }
                    if (nxt != null) altUIdx = nxt
                }
            } else {
                altUSh = (preState.uSh - 1).coerceIn(0, 2)
                altUHp[preState.uIdx] = (hpBefore - 1).coerceAtLeast(1)
            }
            val altState = curState.copy(uIdx = altUIdx, uHp = altUHp, uE = altUE, uSh = altUSh)
            val altProb = evaluateFogAndHindsightWinProbStatic(
                myRoster, oppRoster, revealedOppCount, altState, normLeague, metaPriors, myTeamSlots, oppObservedMoves
            )
            val dFog = ((postProb.wFog - altProb.wFog) * 10000.0).roundToInt() / 10000.0
            val dHind = ((postProb.wHind - altProb.wHind) * 10000.0).roundToInt() / 10000.0
            if (max(kotlin.math.abs(dFog), kotlin.math.abs(dHind)) >= 0.09) {
                val (verdict, badge) = when {
                    dFog <= -0.18 -> "BLUNDER" to "??"
                    dFog <= -0.10 -> "INACCURACY" to "?!"
                    dFog >= -0.05 && dHind <= -0.18 -> "SOUND_EV_PUNISH" to "🎲"
                    dFog >= 0.15 -> "BRILLIANT" to "!!"
                    else -> "GOOD_PIVOT" to "!"
                }
                candInflections.add(
                    BattleInflectionPoint(
                        id = "inf_${idx}_${(item.t * 10.0).roundToInt()}",
                        tSec = (item.t * 10.0).roundToInt() / 10.0,
                        kind = if (didShield) "SHIELD" else "NO_SHIELD",
                        verdict = verdict,
                        badge = badge,
                        wBeforeFog = prevProb.wFog,
                        wAfterFog = postProb.wFog,
                        deltaFog = dFog,
                        wBeforeHind = prevProb.wHind,
                        wAfterHind = postProb.wHind,
                        deltaHind = dHind,
                        actualSummary = if (didShield) {
                            "Shielded $oMon's $mvName (${(postProb.wFog * 100).roundToInt()}% EV)"
                        } else {
                            "Tanked $oMon's $mvName -> ${curState.uHp[preState.uIdx]}% HP (${(postProb.wFog * 100).roundToInt()}% EV)"
                        },
                        bestAltSummary = if (didShield) {
                            "Tank $mvName & save shield (${(altProb.wFog * 100).roundToInt()}% EV)"
                        } else {
                            "Shield $mvName to preserve $uMon (${(altProb.wFog * 100).roundToInt()}% EV)"
                        },
                        revealedOppCount = revealedOppCount,
                        stateSnapshot = preState
                    )
                )
            } else if (!didShield && (altProb.wFog - postProb.wFog) >= 0.025) {
                val swing = ((altProb.wFog - postProb.wFog) * 10000.0).roundToInt() / 10000.0
                if (bestSubThresholdUnsh == null || swing > bestSubThresholdUnsh.first) {
                    bestSubThresholdUnsh = swing to BattleInflectionPoint(
                        id = "inf_unsh_${idx}_${(item.t * 10.0).roundToInt()}",
                        tSec = (item.t * 10.0).roundToInt() / 10.0,
                        kind = "NO_SHIELD",
                        verdict = "INACCURACY",
                        badge = "?!",
                        wBeforeFog = prevProb.wFog,
                        wAfterFog = postProb.wFog,
                        deltaFog = -swing,
                        wBeforeHind = prevProb.wHind,
                        wAfterHind = postProb.wHind,
                        deltaHind = ((postProb.wHind - altProb.wHind) * 10000.0).roundToInt() / 10000.0,
                        actualSummary = "Tanked $oMon's $mvName holding shield (${(postProb.wFog * 100).roundToInt()}% EV)",
                        bestAltSummary = "Best unused-shield spot: Shield $mvName (+${(swing * 100).roundToInt()}% odds)",
                        revealedOppCount = revealedOppCount,
                        stateSnapshot = preState
                    )
                }
            }
        } else if (!item.isSyntheticKo && item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user") {
            val timingRow = timingByTDec[(item.t * 10.0).roundToInt()]
            var userChargeEmitted = false
            if (timingRow != null && (timingRow.verdict == "ALIGNMENT_LEAK" || timingRow.verdict == "SUBOPTIMAL") && timingRow.avoidableTurnsLeaked >= 2) {
                val oppSpec = resolveCoachCombatantSpecStatic(timingRow.oppSpecies, normLeague, oppObserved = findOObsTimeline(timingRow.oppSpecies))
                val leakedE = ((timingRow.avoidableTurnsLeaked.toDouble() / max(1, oppSpec.fastTurns).toDouble()) * oppSpec.fastEnergy).roundToInt()
                val altOE = curState.oE.toMutableList()
                altOE[curState.oIdx] = (altOE[curState.oIdx] - leakedE).coerceAtLeast(0)
                val altProb = evaluateFogAndHindsightWinProbStatic(
                    myRoster, oppRoster, revealedOppCount, curState.copy(oE = altOE), normLeague, metaPriors, myTeamSlots, oppObservedMoves
                )
                val effDFog = min(-0.08, ((postProb.wFog - altProb.wFog) * 10000.0).roundToInt() / 10000.0)
                val effDHind = min(-0.08, ((postProb.wHind - altProb.wHind) * 10000.0).roundToInt() / 10000.0)
                val isBlunder = effDFog <= -0.18
                val optTaps: List<Int> = getOptimalThrowTapSequenceStatic(timingRow.userFastTurns, timingRow.oppFastTurns.coerceAtLeast(oppSpec.fastTurns), 0, 3)
                val nextOpt = optTaps.firstOrNull { it > timingRow.tapsInPhase } ?: optTaps.firstOrNull() ?: (timingRow.tapsInPhase + 1)
                val tapHint = if (optTaps.size >= 2) "#${optTaps[0]} or #${optTaps[1]}" else "#$nextOpt"
                candInflections.add(
                    BattleInflectionPoint(
                        id = "inf_t_${idx}_${(item.t * 10.0).roundToInt()}",
                        tSec = (item.t * 10.0).roundToInt() / 10.0,
                        kind = "CHARGED_THROW",
                        verdict = if (isBlunder) "BLUNDER" else "INACCURACY",
                        badge = if (isBlunder) "??" else "?!",
                        wBeforeFog = prevProb.wFog,
                        wAfterFog = postProb.wFog,
                        deltaFog = effDFog,
                        wBeforeHind = prevProb.wHind,
                        wAfterHind = postProb.wHind,
                        deltaHind = effDHind,
                        actualSummary = "Threw ${timingRow.moveName} on alignment — leaked ${timingRow.avoidableTurnsLeaked}T (+${leakedE}E)",
                        bestAltSummary = "Throw on tap $tapHint (deny -${timingRow.avoidableTurnsLeaked}T leak)",
                        revealedOppCount = revealedOppCount,
                        stateSnapshot = preState,
                        chosenUserMoveName = timingRow.moveName
                    )
                )
                userChargeEmitted = true
            }
            val oAliveAfter = (0 until min(3, oppRoster.size)).count { curState.oHp.getOrElse(it) { 0 } > 0 }
            if (!userChargeEmitted && oAliveAfter > 0 && preState.oHp[preState.oIdx] > 0 && preState.uHp[preState.uIdx] > 0) {
                val mvName = ev.inferredMoveName?.trim().orEmpty().ifBlank { "Charged Move" }
                val uMonO = myRoster.getOrElse(preState.uIdx) { myLead }
                val oMonO = oppRoster.getOrElse(preState.oIdx) { oppRoster.first() }
                val uSpO = resolveCoachCombatantSpecStatic(uMonO, normLeague, slotOverride = findUSlotTimeline(uMonO))
                val oSpO = resolveCoachCombatantSpecStatic(oMonO, normLeague, oppObserved = findOObsTimeline(oMonO))
                val mObjU = resolveChargedMoveStatsStatic(mvName, uSpO.meta.types.firstOrNull() ?: "normal")
                val mCostU = mObjU.energyCost.coerceIn(35, 100)
                val typeMultU = OverlayService.getTypeEffectivenessStatic(mObjU.type, oSpO.meta.types)
                val calcDmgU = calculateChargedMoveDamagePctStatic(uSpO.meta, oSpO.meta, mvName, uSpO.isShadow, oSpO.isShadow)
                val actualUnshieldedDmg = if (ev.shielded != true && ev.hpBeforePct != null && ev.hpAfterPct != null && curState.oHp[curState.oIdx] > 0) {
                    max(0, ev.hpBeforePct - curState.oHp[curState.oIdx])
                } else calcDmgU
                val dtSinceOppSwap = item.t - lastVoluntaryOppSwapT

                if (dtSinceOppSwap in 0.0..2.2) {
                    var bestHoldProb = evaluateFogAndHindsightWinProbStatic(myRoster, oppRoster, revealedOppCount, preState, normLeague, metaPriors, myTeamSlots, oppObservedMoves)
                    var bestHoldLbl = "hold energy"
                    if (preState.uSwSec <= 0 && myRoster.size >= 2) {
                        for (ui in 0 until min(3, myRoster.size)) {
                            if (ui == preState.uIdx || preState.uHp.getOrElse(ui) { 0 } <= 0) continue
                            val pivSt = preState.copy(uIdx = ui, uSwSec = 45)
                            val pPiv = evaluateFogAndHindsightWinProbStatic(myRoster, oppRoster, revealedOppCount, pivSt, normLeague, metaPriors, myTeamSlots, oppObservedMoves)
                            if (pPiv.wFog > bestHoldProb.wFog) {
                                bestHoldProb = pPiv
                                bestHoldLbl = "pivot to ${myRoster[ui]}"
                            }
                        }
                    }
                    val holdGain = ((bestHoldProb.wFog - postProb.wFog) * 10000.0).roundToInt() / 10000.0
                    if (typeMultU <= 0.70 || (ev.shielded != true && actualUnshieldedDmg <= 20 && mCostU >= 45) || holdGain >= 0.08) {
                        val minPen = if (typeMultU <= 0.45 && ev.shielded != true) 0.17 else 0.10
                        val catchLoss = ((max(minPen, holdGain) * 10000.0).roundToInt() / 10000.0)
                        val isBl = catchLoss >= 0.16
                        val resTag = if (typeMultU <= 0.70) ", resisted" else ""
                        val dtStr = String.format(java.util.Locale.US, "%.1f", dtSinceOppSwap)
                        candInflections.add(
                            BattleInflectionPoint(
                                id = "inf_ct_${idx}_${(item.t * 10.0).roundToInt()}",
                                tSec = (item.t * 10.0).roundToInt() / 10.0,
                                kind = "CHARGED_THROW",
                                verdict = if (isBl) "BLUNDER" else "INACCURACY",
                                badge = if (isBl) "??" else "?!",
                                wBeforeFog = prevProb.wFog,
                                wAfterFog = postProb.wFog,
                                deltaFog = -catchLoss,
                                wBeforeHind = prevProb.wHind,
                                wAfterHind = postProb.wHind,
                                deltaHind = ((postProb.wHind - bestHoldProb.wHind) * 10000.0).roundToInt() / 10000.0,
                                actualSummary = "Threw $mvName into $oMonO swap-in (+${dtStr}s$resTag)",
                                bestAltSummary = "Hold ${preState.uE[preState.uIdx]}E & $bestHoldLbl (${(bestHoldProb.wFog * 100).roundToInt()}% EV)",
                                revealedOppCount = revealedOppCount,
                                stateSnapshot = preState,
                                chosenUserMoveName = mvName,
                                causalTag = "ENERGY_WASTE"
                            )
                        )
                        userChargeEmitted = true
                    }
                }

                if (!userChargeEmitted && ev.shielded != true && typeMultU <= 0.63 && actualUnshieldedDmg <= 18 && mCostU >= 45 && preState.uHp[preState.uIdx] >= 22) {
                    val uCandsRes: List<String> = listOf(uSpO.meta.chargedMove1, uSpO.meta.chargedMove2, uSpO.meta.chargedMove3)
                        .map { it.trim() }.filter { it.isNotEmpty() && !it.equals(mvName, true) }.distinct()
                    val betterMove = uCandsRes.firstOrNull { cmNm ->
                        val cSt = resolveChargedMoveStatsStatic(cmNm, uSpO.meta.types.firstOrNull() ?: "normal")
                        val cCost = cSt.energyCost.coerceIn(35, 100)
                        val cMult = OverlayService.getTypeEffectivenessStatic(cSt.type, oSpO.meta.types)
                        cMult >= 0.95 && (cCost - preState.uE[preState.uIdx]) <= 3 * uSpO.fastEnergy
                    }
                    if (betterMove != null) {
                        val rLoss = if (typeMultU <= 0.42) 0.16 else 0.10
                        candInflections.add(
                            BattleInflectionPoint(
                                id = "inf_res_${idx}_${(item.t * 10.0).roundToInt()}",
                                tSec = (item.t * 10.0).roundToInt() / 10.0,
                                kind = "CHARGED_THROW",
                                verdict = if (rLoss >= 0.16) "BLUNDER" else "INACCURACY",
                                badge = if (rLoss >= 0.16) "??" else "?!",
                                wBeforeFog = prevProb.wFog,
                                wAfterFog = postProb.wFog,
                                deltaFog = -rLoss,
                                wBeforeHind = prevProb.wHind,
                                wAfterHind = postProb.wHind,
                                deltaHind = -rLoss,
                                actualSummary = "Threw resisted $mvName vs $oMonO (-${actualUnshieldedDmg}% HP)",
                                bestAltSummary = "Build to $betterMove or bank ${preState.uE[preState.uIdx]}E",
                                revealedOppCount = revealedOppCount,
                                stateSnapshot = preState,
                                chosenUserMoveName = mvName,
                                causalTag = "ENERGY_WASTE"
                            )
                        )
                        userChargeEmitted = true
                    }
                }

                val uFastDmgO = max(1, estimateCoachFastDmgPctStatic(uSpO, oSpO))
                val oFastDmgO = max(1, estimateCoachFastDmgPctStatic(oSpO, uSpO))
                val fastsToKoOpp = kotlin.math.ceil(preState.oHp[preState.oIdx].toDouble() / uFastDmgO.toDouble()).toInt()

                if (!userChargeEmitted && ev.shielded != true && preState.oHp[preState.oIdx] in 1..12 && mCostU >= 60 && oAliveAfter >= 1) {
                    val uCandsOvk: List<String> = listOf(uSpO.meta.chargedMove1, uSpO.meta.chargedMove2, uSpO.meta.chargedMove3)
                        .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                    val cheaperKill = uCandsOvk.firstOrNull { cmNm ->
                        val cSt = resolveChargedMoveStatsStatic(cmNm, uSpO.meta.types.firstOrNull() ?: "normal")
                        val cCost = cSt.energyCost.coerceIn(35, 100)
                        cCost <= mCostU - 15 && calculateChargedMoveDamagePctStatic(uSpO.meta, oSpO.meta, cmNm, uSpO.isShadow, oSpO.isShadow) >= preState.oHp[preState.oIdx]
                    }
                    val canSafeFd = fastsToKoOpp <= 2 && preState.oE[preState.oIdx] < oSpO.cheapestChargedEnergy
                    if (cheaperKill != null || canSafeFd) {
                        val chCost = cheaperKill?.let { resolveChargedMoveStatsStatic(it, uSpO.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100) } ?: 45
                        candInflections.add(
                            BattleInflectionPoint(
                                id = "inf_ovk_${idx}_${(item.t * 10.0).roundToInt()}",
                                tSec = (item.t * 10.0).roundToInt() / 10.0,
                                kind = "CHARGED_THROW",
                                verdict = "INACCURACY",
                                badge = "?!",
                                wBeforeFog = prevProb.wFog,
                                wAfterFog = postProb.wFog,
                                deltaFog = -0.10,
                                wBeforeHind = prevProb.wHind,
                                wAfterHind = postProb.wHind,
                                deltaHind = -0.10,
                                actualSummary = "Overkilled ${preState.oHp[preState.oIdx]}% HP $oMonO w/ $mvName (${mCostU}E)",
                                bestAltSummary = if (canSafeFd) "Farm down (+${fastsToKoOpp}F) & bank ${preState.uE[preState.uIdx]}E" else "Throw $cheaperKill (${chCost}E) to bank energy",
                                revealedOppCount = revealedOppCount,
                                stateSnapshot = preState,
                                chosenUserMoveName = mvName,
                                causalTag = "ENERGY_WASTE"
                            )
                        )
                        userChargeEmitted = true
                    }
                }

                var farmCandSt: MidBattleCompactState? = null
                var farmLbl = ""
                var isFarmDownSpot = false
                val preUEInf = preState.uE[preState.uIdx]
                val preOEInf = preState.oE[preState.oIdx]
                val actUHpInf = preState.uHp[preState.uIdx]
                val isAfkOppInf = ((preUEInf - phaseStartUserEnergyInf) >= 4 * uSpO.fastEnergy && actUHpInf >= phaseStartUserHpInf) ||
                    (ev.shielded != true && ev.oppShieldsRemaining >= 1 &&
                        ((ev.hpAfterPct != null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?: 0) >= 45))
                val oMovesFarmCand: List<String> = (findOObsTimeline(oMonO)?.chargedMoves.orEmpty() +
                    listOf(oSpO.meta.chargedMove1, oSpO.meta.chargedMove2, oSpO.meta.chargedMove3))
                    .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                fun pickOppBestFarmHit(availE: Int): Pair<Int, Int> {
                    var bestCost = oSpO.cheapestChargedEnergy
                    var bestDmg = 0
                    if (availE >= oSpO.cheapestChargedEnergy) {
                        for (cmNm in oMovesFarmCand) {
                            val cc = resolveChargedMoveStatsStatic(cmNm, oSpO.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
                            if (cc <= availE) {
                                val cd = calculateChargedMoveDamagePctStatic(oSpO.meta, uSpO.meta, cmNm, oSpO.isShadow, uSpO.isShadow)
                                if (cd > bestDmg) { bestDmg = cd; bestCost = cc }
                            }
                        }
                    }
                    return bestCost to bestDmg
                }
                if (!userChargeEmitted && fastsToKoOpp in 1..3 && !isAfkOppInf) {
                    val oppFastsDur = (fastsToKoOpp * uSpO.fastTurns) / max(1, oSpO.fastTurns)
                    val oppEAtFd = (preOEInf + max(0, oppFastsDur - 1) * oSpO.fastEnergy).coerceIn(0, 100)
                    val (_, fdOppDmg) = pickOppBestFarmHit(oppEAtFd)
                    var uHpEnd = preState.uHp[preState.uIdx] - oppFastsDur * oFastDmgO
                    var fdUSh = preState.uSh
                    var allowFd = uHpEnd > 8
                    if (allowFd && fdOppDmg > 0) {
                        if (fdUSh <= 0 && (fdOppDmg >= uHpEnd || fdOppDmg >= 35)) {
                            allowFd = false
                        } else if (fdUSh > 0 && (fdOppDmg >= uHpEnd || fdOppDmg >= 42)) {
                            fdUSh = (fdUSh - 1).coerceIn(0, 2)
                            uHpEnd = (uHpEnd - 1).coerceAtLeast(1)
                        } else {
                            uHpEnd = (uHpEnd - fdOppDmg).coerceAtLeast(0)
                            if (uHpEnd <= 8) allowFd = false
                        }
                    }
                    if (allowFd) {
                        isFarmDownSpot = true
                        val fuHp = preState.uHp.toMutableList(); fuHp[preState.uIdx] = uHpEnd
                        val fuE = preState.uE.toMutableList(); fuE[preState.uIdx] = (fuE[preState.uIdx] + fastsToKoOpp * uSpO.fastEnergy).coerceIn(0, 100)
                        val foHp = preState.oHp.toMutableList(); foHp[preState.oIdx] = 0
                        val foE = preState.oE.toMutableList(); foE[preState.oIdx] = 0
                        val nxtO = (0 until min(3, oppRoster.size)).firstOrNull { it != preState.oIdx && foHp[it] > 0 } ?: preState.oIdx
                        farmCandSt = preState.copy(oIdx = nxtO, uHp = fuHp, uE = fuE, oHp = foHp, oE = foE, uSh = fdUSh)
                        farmLbl = "Farm down (+${fastsToKoOpp}F) & bank ${fuE[preState.uIdx]}E"
                    }
                } else if (!userChargeEmitted && !isAfkOppInf &&
                    preUEInf < 85 &&
                    (preUEInf + 2 * uSpO.fastEnergy) <= 100 &&
                    preState.uHp[preState.uIdx] > 35 &&
                    curState.oHp[curState.oIdx] > 15 &&
                    curState.oSh > 0
                ) {
                    val oppFastsDur = max(1, (2 * uSpO.fastTurns) / max(1, oSpO.fastTurns))
                    var uHpEnd = (preState.uHp[preState.uIdx] - oppFastsDur * oFastDmgO).coerceAtLeast(0)
                    val oHpEnd = (preState.oHp[preState.oIdx] - 2 * uFastDmgO).coerceAtLeast(0)
                    var ovUSh = preState.uSh
                    var ovOEn = (preOEInf + oppFastsDur * oSpO.fastEnergy).coerceIn(0, 100)
                    val oppEAtOv = (preOEInf + max(0, oppFastsDur - 1) * oSpO.fastEnergy).coerceIn(0, 100)
                    val (ovOppCost, ovOppDmg) = pickOppBestFarmHit(oppEAtOv)
                    if (ovOppDmg > 0) {
                        ovOEn = (ovOEn - ovOppCost).coerceAtLeast(0)
                        if (ovUSh > 0 && (ovOppDmg >= uHpEnd || ovOppDmg >= 45)) {
                            ovUSh = (ovUSh - 1).coerceIn(0, 2)
                            uHpEnd = (uHpEnd - 1).coerceAtLeast(1)
                        } else {
                            uHpEnd = (uHpEnd - ovOppDmg).coerceAtLeast(0)
                        }
                    }
                    if (uHpEnd > 12 && oHpEnd > 0) {
                        val fuHp = preState.uHp.toMutableList(); fuHp[preState.uIdx] = uHpEnd
                        val fuE = preState.uE.toMutableList(); fuE[preState.uIdx] = (fuE[preState.uIdx] + 2 * uSpO.fastEnergy).coerceIn(0, 100)
                        val foHp = preState.oHp.toMutableList(); foHp[preState.oIdx] = oHpEnd
                        val foE = preState.oE.toMutableList(); foE[preState.oIdx] = ovOEn
                        farmCandSt = preState.copy(uHp = fuHp, uE = fuE, oHp = foHp, oE = foE, uSh = ovUSh)
                        farmLbl = "Overfarm +2 ${uSpO.fastMoveName} before throwing"
                    }
                }
                if (farmCandSt != null) {
                    val farmProb = evaluateFogAndHindsightWinProbStatic(myRoster, oppRoster, revealedOppCount, farmCandSt, normLeague, metaPriors, myTeamSlots, oppObservedMoves)
                    val farmGain = ((farmProb.wFog - postProb.wFog) * 10000.0).roundToInt() / 10000.0
                    if (farmGain >= (if (isFarmDownSpot) 0.065 else 0.08)) {
                        candInflections.add(
                            BattleInflectionPoint(
                                id = "inf_ovf_${idx}_${(item.t * 10.0).roundToInt()}",
                                tSec = (item.t * 10.0).roundToInt() / 10.0,
                                kind = "CHARGED_THROW",
                                verdict = if (farmGain >= 0.16) "BLUNDER" else "INACCURACY",
                                badge = if (farmGain >= 0.16) "??" else "?!",
                                wBeforeFog = prevProb.wFog,
                                wAfterFog = postProb.wFog,
                                deltaFog = -farmGain,
                                wBeforeHind = prevProb.wHind,
                                wAfterHind = postProb.wHind,
                                deltaHind = ((postProb.wHind - farmProb.wHind) * 10000.0).roundToInt() / 10000.0,
                                actualSummary = if (isFarmDownSpot) "Threw $mvName vs low-HP $oMonO — missed Farm-Down" else "Threw $mvName early vs $oMonO — missed overfarm",
                                bestAltSummary = "$farmLbl (+${(farmGain * 100).roundToInt()}% odds)",
                                revealedOppCount = revealedOppCount,
                                stateSnapshot = preState,
                                chosenUserMoveName = mvName
                            )
                        )
                        userChargeEmitted = true
                    }
                }
            }
            val oppFundedE = preState.oE[preState.oIdx]
            val isKoOrKillHit = (ev.hpAfterPct ?: curState.oHp[preState.oIdx]) <= 0 || curState.oHp[preState.oIdx] <= 0
            if (!userChargeEmitted && isKoOrKillHit && oppFundedE >= 35 && preState.oHp[preState.oIdx] > 0 && preState.uHp[preState.uIdx] > 0) {
                val mvName = ev.inferredMoveName?.trim().orEmpty().ifBlank { "Charged Attack" }
                val uMonO = myRoster.getOrElse(preState.uIdx) { myLead }
                val oMonO = oppRoster.getOrElse(preState.oIdx) { oppRoster.first() }
                val uSpO = resolveCoachCombatantSpecStatic(uMonO, normLeague, slotOverride = findUSlotTimeline(uMonO))
                val oSpO = resolveCoachCombatantSpecStatic(oMonO, normLeague, oppObserved = findOObsTimeline(oMonO))
                val oMovesCand: List<String> = (findOObsTimeline(oMonO)?.chargedMoves.orEmpty() +
                    listOf(oSpO.meta.chargedMove1, oSpO.meta.chargedMove2, oSpO.meta.chargedMove3))
                    .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                var oppBestMv = ""
                var oppBestCost = oSpO.cheapestChargedEnergy
                var oppBestDmg = -1
                if (oppFundedE >= oSpO.cheapestChargedEnergy) {
                    for (cmNm in oMovesCand) {
                        val cmSt = resolveChargedMoveStatsStatic(cmNm, oSpO.meta.types.firstOrNull() ?: "normal")
                        val cmCost = cmSt.energyCost.coerceIn(35, 100)
                        if (cmCost <= oppFundedE) {
                            val d = calculateChargedMoveDamagePctStatic(oSpO.meta, uSpO.meta, cmNm, oSpO.isShadow, uSpO.isShadow)
                            if (d > oppBestDmg) {
                                oppBestDmg = d
                                oppBestMv = cmNm
                                oppBestCost = cmCost
                            }
                        }
                    }
                }
                if (oppBestMv.isNotEmpty() && oppBestDmg > 0) {
                    val loseUHp = preState.uHp.toMutableList()
                    val loseUE = preState.uE.toMutableList()
                    val loseOHp = preState.oHp.toMutableList()
                    val loseOE = preState.oE.toMutableList()
                    var loseUSh = preState.uSh
                    var loseUIdx = preState.uIdx
                    var loseOIdx = preState.oIdx
                    loseOE[preState.oIdx] = (loseOE[preState.oIdx] - oppBestCost).coerceAtLeast(0)
                    if (loseUSh > 0 && (oppBestDmg >= loseUHp[preState.uIdx] || oppBestDmg >= 42)) {
                        loseUSh = (loseUSh - 1).coerceIn(0, 2)
                        loseUHp[preState.uIdx] = (loseUHp[preState.uIdx] - 1).coerceAtLeast(1)
                    } else {
                        loseUHp[preState.uIdx] = (loseUHp[preState.uIdx] - oppBestDmg).coerceAtLeast(0)
                    }
                    if (loseUHp[preState.uIdx] <= 0) {
                        loseUE[preState.uIdx] = 0
                        loseUIdx = (0 until min(3, myRoster.size)).firstOrNull { it != preState.uIdx && loseUHp[it] > 0 } ?: preState.uIdx
                    } else {
                        val uThrowCost = resolveChargedMoveStatsStatic(mvName, uSpO.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
                        loseUE[preState.uIdx] = (loseUE[preState.uIdx] - uThrowCost).coerceAtLeast(0)
                        val uThrowDmg = ev.expectedMoveDmgPct?.takeIf { it > 0 }
                            ?: calculateChargedMoveDamagePctStatic(uSpO.meta, oSpO.meta, mvName, uSpO.isShadow, oSpO.isShadow)
                        loseOHp[preState.oIdx] = (loseOHp[preState.oIdx] - uThrowDmg).coerceAtLeast(0)
                        if (loseOHp[preState.oIdx] <= 0) {
                            loseOE[preState.oIdx] = 0
                            loseOIdx = (0 until min(3, oppRoster.size)).firstOrNull { it != preState.oIdx && loseOHp[it] > 0 } ?: preState.oIdx
                        }
                    }
                    val loseSt = preState.copy(uIdx = loseUIdx, oIdx = loseOIdx, uHp = loseUHp, oHp = loseOHp, uE = loseUE, oE = loseOE, uSh = loseUSh)
                    val loseProb = evaluateFogAndHindsightWinProbStatic(myRoster, oppRoster, revealedOppCount, loseSt, normLeague, metaPriors, myTeamSlots, oppObservedMoves)
                    val cmpSwing = ((postProb.wFog - loseProb.wFog) * 10000.0).roundToInt() / 10000.0
                    if (cmpSwing >= 0.12) {
                        candInflections.add(
                            BattleInflectionPoint(
                                id = "inf_cmp_${idx}_${(item.t * 10.0).roundToInt()}",
                                tSec = (item.t * 10.0).roundToInt() / 10.0,
                                kind = "CHARGED_THROW",
                                verdict = if (cmpSwing >= 0.18) "BRILLIANT" else "GOOD_PIVOT",
                                badge = if (cmpSwing >= 0.18) "!!" else "!",
                                wBeforeFog = prevProb.wFog,
                                wAfterFog = postProb.wFog,
                                deltaFog = cmpSwing,
                                wBeforeHind = prevProb.wHind,
                                wAfterHind = postProb.wHind,
                                deltaHind = ((postProb.wHind - loseProb.wHind) * 10000.0).roundToInt() / 10000.0,
                                actualSummary = "Won CMP w/ $mvName to KO ${oppFundedE}E $oMonO (${(postProb.wFog * 100).roundToInt()}% EV)",
                                bestAltSummary = "Lose CMP / eat $oppBestMv (${(loseProb.wFog * 100).roundToInt()}% EV)",
                                revealedOppCount = revealedOppCount,
                                stateSnapshot = preState,
                                chosenUserMoveName = mvName
                            )
                        )
                        userChargeEmitted = true
                    }
                }
            }
        } else if (item.typeUpper == "SWAP" && item.actorLower == "user" && myRoster.size >= 2) {
            val chosenIdx = curState.uIdx
            val altCandidates: List<Int> = (listOf(preState.uIdx, 0, 1, 2)).distinct().filter {
                it != chosenIdx && it < myRoster.size && preState.uHp.getOrElse(it) { 0 } > 0
            }
            if (altCandidates.isNotEmpty()) {
                var bestAlt = postProb
                var bestAltLbl = ""
                for (altI in altCandidates) {
                    val altP = evaluateFogAndHindsightWinProbStatic(
                        myRoster, oppRoster, revealedOppCount,
                        curState.copy(uIdx = altI, uSwSec = if (altI == preState.uIdx) 0 else 45),
                        normLeague, metaPriors, myTeamSlots, oppObservedMoves
                    )
                    if (bestAltLbl.isEmpty() || altP.wFog > bestAlt.wFog) {
                        bestAlt = altP
                        bestAltLbl = if (altI == preState.uIdx) "Stay in with ${myRoster[preState.uIdx]}" else "Pivot to ${myRoster[altI]}"
                    }
                }
                val dFog = ((postProb.wFog - bestAlt.wFog) * 10000.0).roundToInt() / 10000.0
                val dHind = ((postProb.wHind - bestAlt.wHind) * 10000.0).roundToInt() / 10000.0
                if (max(kotlin.math.abs(dFog), kotlin.math.abs(dHind)) >= 0.10) {
                    val (verdict, badge) = when {
                        dFog <= -0.18 -> "BLUNDER" to "??"
                        dFog <= -0.10 -> "INACCURACY" to "?!"
                        dFog >= -0.05 && dHind <= -0.18 -> "SOUND_EV_PUNISH" to "🎲"
                        dFog >= 0.15 -> "BRILLIANT" to "!!"
                        else -> "GOOD_PIVOT" to "!"
                    }
                    candInflections.add(
                        BattleInflectionPoint(
                            id = "inf_sw_${idx}_${(item.t * 10.0).roundToInt()}",
                            tSec = (item.t * 10.0).roundToInt() / 10.0,
                            kind = "SWAP",
                            verdict = verdict,
                            badge = badge,
                            wBeforeFog = prevProb.wFog,
                            wAfterFog = postProb.wFog,
                            deltaFog = dFog,
                            wBeforeHind = prevProb.wHind,
                            wAfterHind = postProb.wHind,
                            deltaHind = dHind,
                            actualSummary = "Swapped to ${myRoster[chosenIdx]} vs ${oppRoster.getOrElse(curState.oIdx) { oppRoster.first() }}",
                            bestAltSummary = "$bestAltLbl (${(bestAlt.wFog * 100).roundToInt()}% EV)",
                            revealedOppCount = revealedOppCount,
                            chosenSwapIdx = chosenIdx,
                            stateSnapshot = preState
                        )
                    )
                }
            }
        } else if (item.typeUpper == "FAINT" && item.actorLower == "user" && myRoster.size >= 2) {
            val fSlot = findIdx(myRoster, ev.pokemonFainted ?: ev.pokemonOut).takeIf { it >= 0 } ?: preState.uIdx
            val aliveSendInSlots: List<Int> = (0..2).filter { it < myRoster.size && curState.uHp.getOrElse(it) { 0 } > 0 }
            if (aliveSendInSlots.size >= 2) {
                val chosenIdx = curState.uIdx
                val altSlots: List<Int> = aliveSendInSlots.filter { it != chosenIdx }
                var bestAlt = postProb
                var bestAltLbl = ""
                for (altI in altSlots) {
                    val altP = evaluateFogAndHindsightWinProbStatic(
                        myRoster, oppRoster, revealedOppCount,
                        curState.copy(uIdx = altI),
                        normLeague, metaPriors, myTeamSlots, oppObservedMoves
                    )
                    if (bestAltLbl.isEmpty() || altP.wFog > bestAlt.wFog) {
                        bestAlt = altP
                        bestAltLbl = "Send in ${myRoster[altI]}"
                    }
                }
                val dFog = ((postProb.wFog - bestAlt.wFog) * 10000.0).roundToInt() / 10000.0
                val dHind = ((postProb.wHind - bestAlt.wHind) * 10000.0).roundToInt() / 10000.0
                if (max(kotlin.math.abs(dFog), kotlin.math.abs(dHind)) >= 0.05) {
                    val (verdict, badge) = when {
                        dFog <= -0.18 -> "BLUNDER" to "??"
                        dFog <= -0.07 -> "INACCURACY" to "?!"
                        dFog >= -0.04 && dHind <= -0.16 -> "SOUND_EV_PUNISH" to "🎲"
                        dFog >= 0.14 -> "BRILLIANT" to "!!"
                        else -> "GOOD_PIVOT" to "!"
                    }
                    val sendInPreUHp = curState.uHp.toMutableList().also { if (fSlot < it.size) it[fSlot] = 0 }
                    val sendInPreState = curState.copy(uIdx = fSlot, uHp = sendInPreUHp)
                    candInflections.add(
                        BattleInflectionPoint(
                            id = "inf_fi_${idx}_${(item.t * 10.0).roundToInt()}",
                            tSec = (item.t * 10.0).roundToInt() / 10.0,
                            kind = "SWAP",
                            verdict = verdict,
                            badge = badge,
                            wBeforeFog = prevProb.wFog,
                            wAfterFog = postProb.wFog,
                            deltaFog = dFog,
                            wBeforeHind = prevProb.wHind,
                            wAfterHind = postProb.wHind,
                            deltaHind = dHind,
                            actualSummary = "Sent in ${myRoster[chosenIdx]} (post-faint) vs ${oppRoster.getOrElse(curState.oIdx) { oppRoster.first() }}",
                            bestAltSummary = "$bestAltLbl (${(bestAlt.wFog * 100).roundToInt()}% EV)",
                            revealedOppCount = revealedOppCount,
                            chosenSwapIdx = chosenIdx,
                            stateSnapshot = sendInPreState
                        )
                    )
                }
            }
        }

        // Universal Sharp-Graph-Inflection Guarantee (iff an alternative choice shifts battle odds >= 6%)
        val curveJump = max(kotlin.math.abs(postProb.wFog - prevProb.wFog), kotlin.math.abs(postProb.wHind - prevProb.wHind))
        val alreadyNear = candInflections.any { kotlin.math.abs(it.tSec - item.t) < 1.2 }
        val isOppSwapTurn = item.typeUpper == "SWAP" && item.actorLower == "opp"
        var userQuickCounterSwapped = false
        if (isOppSwapTurn && ev.lastOppSwitchWasFaint != true) {
            val uSpSw = resolveCoachCombatantSpecStatic(myRoster.getOrElse(curState.uIdx) { myLead }, normLeague, slotOverride = findUSlotTimeline(myRoster.getOrElse(curState.uIdx) { myLead }))
            val quickWinSec = max(3.5, uSpSw.fastTurns * 0.5 + 1.2)
            for (j in (idx + 1) until normalized.size) {
                val fut = normalized[j]
                if (fut.t - item.t > quickWinSec) break
                if (fut.typeUpper == "FAINT") break
                if (fut.typeUpper == "SWAP" && fut.actorLower == "user" && fut.ev.lastPlayerSwitchWasFaint != true) {
                    userQuickCounterSwapped = true
                    break
                }
            }
        }
        val oAliveSharp = (0 until min(3, oppRoster.size)).count { curState.oHp.getOrElse(it) { 0 } > 0 }
        val isTerminalUserKoSharp = item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user" && oAliveSharp == 0
        if (!item.isSyntheticKo && !userQuickCounterSwapped && !isTerminalUserKoSharp && curveJump >= 0.10 && !alreadyNear && (item.typeUpper == "CHARGED_ATTACK" || item.typeUpper == "SWAP" || item.typeUpper == "FAINT")) {
            val decisionState = if (isOppSwapTurn) curState else preState
            val evalCtx = when {
                item.typeUpper == "SWAP" && (!isOppSwapTurn || decisionState.uSwSec <= 0) -> "SWAP"
                item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp" -> if (ev.shielded == true) "SHIELD" else "NO_SHIELD"
                item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user" -> "CHARGED_THROW"
                else -> "CUSTOM"
            }
            val chUserMvSharp = if (item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user") {
                ev.inferredMoveName?.trim()?.takeIf { it.isNotEmpty() }
            } else null
            val sharpBranches: List<OverlayService.WhatIfBranchOptionKt> = evaluateCounterfactualWhatIfBranchesStatic(
                myTeam = myRoster,
                oppTeam = oppRoster,
                league = normLeague,
                preState = decisionState,
                revealedOppCount = revealedOppCount,
                contextKind = evalCtx,
                incomingOppMoveName = if (item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp") ev.inferredMoveName else null,
                chosenSwapIdx = if (item.typeUpper == "SWAP") (if (item.actorLower == "user") curState.uIdx else -1) else null,
                actualWAfterFog = postProb.wFog,
                myTeamSlots = myTeamSlots,
                oppObservedMoves = oppObservedMoves,
                allowTimingLeakSplit = false,
                chosenUserMoveName = chUserMvSharp,
                searchDepth = effDepth
            )
            val allowFarm2Branch = item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user"
            val altBranches: List<OverlayService.WhatIfBranchOptionKt> = sharpBranches.filter {
                !it.isActualChoice && (allowFarm2Branch || it.actionKind != "FARM_2_FAST")
            }
            val bestAlt = altBranches.firstOrNull()
            val worstCandidates: List<OverlayService.WhatIfBranchOptionKt> = sharpBranches.filter { !it.isActualChoice && (allowFarm2Branch || it.actionKind != "FARM_2_FAST") }
            val worstAlt = worstCandidates.lastOrNull()
            val bestGain = if (bestAlt != null) ((bestAlt.wFog - postProb.wFog) * 10000.0).roundToInt() / 10000.0 else 0.0
            val posEdge = if (worstAlt != null) ((postProb.wFog - worstAlt.wFog) * 10000.0).roundToInt() / 10000.0 else 0.0
            val oSpecS = resolveCoachCombatantSpecStatic(oppRoster.getOrElse(decisionState.oIdx) { oppRoster.first() }, normLeague, oppObserved = findOObsTimeline(oppRoster.getOrElse(decisionState.oIdx) { oppRoster.first() }))
            val oppRemThreat = curState.oHp.any { it > 0 } || preState.oE[preState.oIdx] >= oSpecS.cheapestChargedEnergy
            fun formatSharpThrowSumKt(isPositive: Boolean): String {
                val uMonS = myRoster.getOrElse(decisionState.uIdx) { myLead }
                val oMonS = oppRoster.getOrElse(decisionState.oIdx) { oppRoster.first() }
                val mvU = chUserMvSharp ?: "Charged Attack"
                val wasSh = ev.shielded == true || ev.oppShieldsRemaining < preState.oSh
                val oHpB = ev.hpBeforePct ?: preState.oHp[preState.oIdx]
                val oHpA = curState.oHp[decisionState.oIdx]
                return when {
                    wasSh -> if (isPositive) "$uMonS drew $oMonS's shield w/ $mvU (${(postProb.wFog * 100).roundToInt()}% EV)"
                        else "$uMonS threw $mvU into $oMonS's shield (${(postProb.wFog * 100).roundToInt()}% EV)"
                    oHpA <= 0 -> "$uMonS KO'd $oMonS w/ $mvU (${(postProb.wFog * 100).roundToInt()}% EV)"
                    else -> "$uMonS landed $mvU vs $oMonS (${oHpB}→${oHpA}% HP, ${(postProb.wFog * 100).roundToInt()}% EV)"
                }
            }
            if (bestAlt != null && bestGain >= 0.08) {
                val heldEnergyFaint = item.typeUpper == "FAINT" && item.actorLower == "user" && preState.uE[preState.uIdx] >= 35
                val uMonS = myRoster.getOrElse(decisionState.uIdx) { myLead }
                val oMonS = oppRoster.getOrElse(decisionState.oIdx) { oppRoster.first() }
                val infKind = when {
                    item.typeUpper == "SWAP" -> "SWAP"
                    item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp" -> if (ev.shielded == true) "SHIELD" else "NO_SHIELD"
                    else -> "CHARGED_THROW"
                }
                val isUserSwapTurn = item.typeUpper == "SWAP" && item.actorLower == "user"
                val isUserChargeTurn = item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "user"
                val swappedInMonS = myRoster.getOrElse(curState.uIdx) { uMonS }
                val actualSum = when {
                    heldEnergyFaint -> "$uMonS fainted holding ${preState.uE[preState.uIdx]}E vs $oMonS (${(postProb.wFog * 100).roundToInt()}% EV)"
                    isUserSwapTurn -> "Swapped to $swappedInMonS vs $oMonS (${(postProb.wFog * 100).roundToInt()}% EV)"
                    isOppSwapTurn -> "Stayed in w/ $uMonS vs swapped-in $oMonS (${(postProb.wFog * 100).roundToInt()}% EV)"
                    isUserChargeTurn -> formatSharpThrowSumKt(false)
                    else -> "$uMonS vs $oMonS @${item.t.roundToInt()}s (${(postProb.wFog * 100).roundToInt()}% EV)"
                }
                val dF = -bestGain
                candInflections.add(
                    BattleInflectionPoint(
                        id = "inf_sh_${idx}_${(item.t * 10.0).roundToInt()}",
                        tSec = (item.t * 10.0).roundToInt() / 10.0,
                        kind = infKind,
                        verdict = if (dF <= -0.18) "BLUNDER" else "INACCURACY",
                        badge = if (dF <= -0.18) "??" else "?!",
                        wBeforeFog = prevProb.wFog,
                        wAfterFog = postProb.wFog,
                        deltaFog = dF,
                        wBeforeHind = prevProb.wHind,
                        wAfterHind = postProb.wHind,
                        deltaHind = ((postProb.wHind - bestAlt.wHind) * 10000.0).roundToInt() / 10000.0,
                        actualSummary = actualSum,
                        bestAltSummary = "${bestAlt.label} (${(bestAlt.wFog * 100).roundToInt()}% odds)",
                        revealedOppCount = revealedOppCount,
                        chosenSwapIdx = if (isUserSwapTurn) curState.uIdx else if (isOppSwapTurn) -1 else null,
                        stateSnapshot = decisionState,
                        chosenUserMoveName = chUserMvSharp
                    )
                )
            } else if (
                item.typeUpper != "FAINT" &&
                oppRemThreat &&
                (item.typeUpper == "SWAP" || item.typeUpper == "CHARGED_ATTACK") &&
                (postProb.wFog - prevProb.wFog) >= 0.12 &&
                posEdge >= 0.08 &&
                worstAlt != null
            ) {
                val uMonS = myRoster.getOrElse(decisionState.uIdx) { myLead }
                val oMonS = oppRoster.getOrElse(decisionState.oIdx) { oppRoster.first() }
                val infKind = when {
                    item.typeUpper == "SWAP" -> "SWAP"
                    item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp" -> if (ev.shielded == true) "SHIELD" else "NO_SHIELD"
                    else -> "CHARGED_THROW"
                }
                val isOppChargePos = item.typeUpper == "CHARGED_ATTACK" && item.actorLower == "opp"
                val isUserSwapPos = item.typeUpper == "SWAP" && item.actorLower == "user"
                val oppPosMv = ev.inferredMoveName?.trim().orEmpty().ifBlank { "Charged Move" }
                val posActualSummary = when {
                    isOppChargePos -> if (ev.shielded == true) {
                        "Shielded $oMonS's $oppPosMv (${(postProb.wFog * 100).roundToInt()}% EV)"
                    } else {
                        "Tanked $oMonS's $oppPosMv -> ${curState.uHp[decisionState.uIdx]}% HP (${(postProb.wFog * 100).roundToInt()}% EV)"
                    }
                    isUserSwapPos -> "Swapped to ${myRoster.getOrElse(curState.uIdx) { uMonS }} vs $oMonS (${(postProb.wFog * 100).roundToInt()}% EV)"
                    isOppSwapTurn -> "Held $uMonS vs swapped-in $oMonS (${(postProb.wFog * 100).roundToInt()}% EV)"
                    else -> formatSharpThrowSumKt(true)
                }
                candInflections.add(
                    BattleInflectionPoint(
                        id = "inf_shp_${idx}_${(item.t * 10.0).roundToInt()}",
                        tSec = (item.t * 10.0).roundToInt() / 10.0,
                        kind = infKind,
                        verdict = if (posEdge >= 0.16) "BRILLIANT" else "GOOD_PIVOT",
                        badge = if (posEdge >= 0.16) "!!" else "!",
                        wBeforeFog = prevProb.wFog,
                        wAfterFog = postProb.wFog,
                        deltaFog = posEdge,
                        wBeforeHind = prevProb.wHind,
                        wAfterHind = postProb.wHind,
                        deltaHind = ((postProb.wHind - worstAlt.wHind) * 10000.0).roundToInt() / 10000.0,
                        actualSummary = posActualSummary,
                        bestAltSummary = "vs ${worstAlt.label} (${(worstAlt.wFog * 100).roundToInt()}% odds)",
                        revealedOppCount = revealedOppCount,
                        chosenSwapIdx = if (isUserSwapPos) curState.uIdx else if (isOppSwapTurn) -1 else null,
                        stateSnapshot = decisionState,
                        chosenUserMoveName = chUserMvSharp
                    )
                )
            }
        }

        prevProb = postProb
        prevEventWasCharged = item.typeUpper == "CHARGED_ATTACK" && !item.isSyntheticKo
        phaseStartUserHpInf = curState.uHp[curState.uIdx]
        phaseStartUserEnergyInf = curState.uE[curState.uIdx]
    }

    if (uSh >= 1 && bestSubThresholdUnsh != null && candInflections.none { it.kind == "NO_SHIELD" && it.deltaFog < 0.0 }) {
        candInflections.add(bestSubThresholdUnsh.second)
    }

    val lastT = max(totalDurationSec ?: 0.0, normalized.lastOrNull()?.t ?: 0.0)
    if (lastT > 0.0) {
        curve.add(WinProbPoint((lastT * 10.0).roundToInt() / 10.0, if (isWin) 1.0 else 0.0, if (isWin) 1.0 else 0.0, null, if (isWin) 1.0 else 0.0))
    }

    val topVerifyCands: List<BattleInflectionPoint> = candInflections
        .sortedByDescending { max(kotlin.math.abs(it.deltaFog), kotlin.math.abs(it.deltaHind) * 0.85) }
        .take(8)

    val verifiedInflections: List<BattleInflectionPoint> = topVerifyCands.mapNotNull { inf ->
        val snap = inf.stateSnapshot ?: return@mapNotNull inf
        try {
            val infMeta = extractInflectionWhatIfMetaStatic(inf, myRoster)
            val revAtT = inf.revealedOppCount ?: computeRevealedOppCountAtSecStatic(timelineEvents, oppRoster, inf.tSec)
            val deepBranches: List<OverlayService.WhatIfBranchOptionKt> = evaluateCounterfactualWhatIfBranchesStatic(
                myTeam = myRoster,
                oppTeam = oppRoster,
                league = normLeague,
                preState = snap,
                revealedOppCount = revAtT,
                contextKind = infMeta.contextKind,
                incomingOppMoveName = infMeta.incomingOppMoveName,
                chosenSwapIdx = infMeta.chosenSwapIdx,
                actualWAfterFog = inf.wAfterFog,
                myTeamSlots = myTeamSlots,
                oppObservedMoves = oppObservedMoves,
                allowTimingLeakSplit = infMeta.hasTimingLeak,
                chosenUserMoveName = infMeta.chosenUserMoveName,
                isPostFaintSendIn = infMeta.isPostFaintSendIn,
                searchDepth = effDepth
            )
            val actualBr = deepBranches.firstOrNull { it.isActualChoice }
            val allowFarm2Row = inf.kind == "CHARGED_THROW"
            val altCands: List<OverlayService.WhatIfBranchOptionKt> = deepBranches.filter {
                !it.isActualChoice && (allowFarm2Row || it.actionKind != "FARM_2_FAST")
            }
            if (inf.kind == "NO_SHIELD" && snap.uSh == 0 && altCands.isEmpty()) {
                return@mapNotNull null
            }
            val bestAltBr = if (inf.deltaFog >= 0.0) {
                altCands.minByOrNull { it.wFog }
            } else {
                altCands.firstOrNull()
            }
            if (bestAltBr == null) {
                return@mapNotNull if (min(inf.wBeforeFog, inf.wAfterFog) >= 0.90) null else inf
            }
            val actWFog = actualBr?.wFog ?: inf.wAfterFog
            val actWHind = actualBr?.wHind ?: inf.wAfterHind
            val isDomainRule = inf.actualSummary.contains("swap-in") ||
                inf.actualSummary.startsWith("Threw resisted ") ||
                inf.actualSummary.startsWith("Overkilled ")
            val isTimingLeakRule = inf.actualSummary.contains("leaked ")
            var rolloutDeltaFog = ((actWFog - bestAltBr.wFog) * 10000.0).roundToInt() / 10000.0
            val rolloutDeltaHind = ((actWHind - bestAltBr.wHind) * 10000.0).roundToInt() / 10000.0
            if (isDomainRule) {
                rolloutDeltaFog = min(rolloutDeltaFog, min(-0.09, inf.deltaFog))
            }
            val highConfWin = min(inf.wBeforeFog, actWFog) >= 0.90 || (inf.wBeforeFog >= 0.90 && inf.wAfterFog >= 0.90)
            if (highConfWin && kotlin.math.abs(rolloutDeltaFog) < 0.05 && kotlin.math.abs(rolloutDeltaHind) < 0.05) {
                return@mapNotNull null
            }
            val isSoundPunish = rolloutDeltaFog >= -0.04 && rolloutDeltaHind <= -0.16
            if (!isDomainRule && !isTimingLeakRule && !isSoundPunish && rolloutDeltaFog > -0.065 && rolloutDeltaFog < 0.06) {
                return@mapNotNull null
            }
            val (vVerdict, vBadge) = when {
                rolloutDeltaFog <= -0.16 -> "BLUNDER" to "??"
                rolloutDeltaFog <= -0.065 -> "INACCURACY" to "?!"
                isSoundPunish -> "SOUND_EV_PUNISH" to "🎲"
                rolloutDeltaFog >= 0.14 -> "BRILLIANT" to "!!"
                rolloutDeltaFog >= 0.06 -> "GOOD_PIVOT" to "!"
                else -> inf.verdict to inf.badge
            }
            val syncedActualSummary = inf.actualSummary.replace(Regex("\\(\\d+%\\s*EV\\)$"), "(${(actWFog * 100).roundToInt()}% EV)")
            val syncedBestAltSummary = if (rolloutDeltaFog < 0.0 && !isDomainRule && !isTimingLeakRule) {
                "${bestAltBr.label} (${(bestAltBr.wFog * 100).roundToInt()}% EV)"
            } else {
                inf.bestAltSummary.replace(Regex("\\(\\d+%\\s*(?:EV|odds)\\)$"), "(${(bestAltBr.wFog * 100).roundToInt()}% EV)")
            }
            val syncedInf = inf.copy(
                wAfterFog = actWFog,
                wAfterHind = actWHind,
                actualSummary = syncedActualSummary,
                bestAltSummary = syncedBestAltSummary
            )
            val (actualWhy, altWhy, cTag) = buildInflectionWhyLinesKt(
                inf = syncedInf,
                myRoster = myRoster,
                oppRoster = oppRoster,
                league = normLeague,
                revAtT = revAtT,
                preSt = snap,
                actualBr = actualBr,
                bestAltBr = bestAltBr,
                rolloutDeltaFog = rolloutDeltaFog,
                myTeamSlots = myTeamSlots,
                oppObservedMoves = oppObservedMoves
            )
            syncedInf.copy(
                verdict = vVerdict,
                badge = vBadge,
                deltaFog = rolloutDeltaFog,
                deltaHind = rolloutDeltaHind,
                revealedOppCount = revAtT,
                chosenSwapIdx = infMeta.chosenSwapIdx ?: inf.chosenSwapIdx,
                pvSummary = actualBr?.pvSummary ?: "",
                actualWhy = actualWhy,
                altWhy = altWhy,
                causalTag = inf.causalTag ?: cTag,
                wAltLow = bestAltBr.wFogLow,
                wAltHigh = bestAltBr.wFogHigh
            )
        } catch (_: Exception) {
            inf
        }
    }

    val topInflections: List<BattleInflectionPoint> = verifiedInflections
        .sortedByDescending { max(kotlin.math.abs(it.deltaFog), kotlin.math.abs(it.deltaHind) * 0.85) }
        .take(6)
        .sortedBy { it.tSec }

    val finalCurve: List<WinProbPoint> = if (curve.size > 20) {
        val keepIdx = java.util.TreeSet<Int>()
        keepIdx.add(0)
        keepIdx.add(curve.lastIndex)
        for (inf in topInflections) {
            var bestI = -1
            var bestDt = 0.251
            for (ci in curve.indices) {
                val dt = kotlin.math.abs(curve[ci].tSec - inf.tSec)
                if (dt <= 0.25 && dt < bestDt) {
                    bestDt = dt
                    bestI = ci
                }
            }
            if (bestI >= 0) keepIdx.add(bestI)
        }
        val remSlots = (20 - keepIdx.size).coerceAtLeast(0)
        if (remSlots > 0 && curve.size > 2) {
            for (s in 1..remSlots) {
                keepIdx.add(((s.toDouble() * curve.lastIndex.toDouble()) / (remSlots + 1).toDouble()).roundToInt().coerceIn(0, curve.lastIndex))
            }
        }
        keepIdx.map { curve[it] }.sortedBy { it.tSec }
    } else {
        curve
    }

    return finalCurve to topInflections
}

internal fun OverlayService.Companion.formatInflectionShortActionStatic(
    kind: String,
    verdict: String,
    actualSummary: String,
    deltaFog: Double
): String {
    val sum = actualSummary.trim()
    fun extractAfter(needle: String): String {
        val idx = sum.indexOf(needle)
        return if (idx >= 0) sum.substring(idx + needle.length) else ""
    }
    fun stripTail(raw: String): String {
        return raw
            .substringBefore(" ->")
            .substringBefore(" (")
            .substringBefore(" on align")
            .trim()
    }
    val icon = when {
        verdict == "SOUND_EV_PUNISH" -> "🟡"
        deltaFog >= 0.0 -> "🟢"
        verdict == "BLUNDER" || deltaFog <= -0.16 -> "🔴"
        else -> "🟠"
    }
    return when (kind) {
        "SHIELD" -> {
            val rawMove = extractAfter("'s ").ifEmpty { extractAfter("Shielded ") }
            val moveName = stripTail(rawMove).ifEmpty { "Charged Move" }
            when {
                verdict == "SOUND_EV_PUNISH" -> "🟡 Backline Punish: Shielded $moveName"
                deltaFog < 0.0 -> "$icon ${if (verdict == "INACCURACY") "Over-Shielded" else "Wasted Shield"}: $moveName"
                else -> "🟢 Smart Shield: $moveName"
            }
        }
        "NO_SHIELD" -> {
            val rawMove = extractAfter("'s ").ifEmpty { extractAfter("Tanked ") }
            val moveName = stripTail(rawMove).ifEmpty { "Charged Move" }
            when {
                verdict == "SOUND_EV_PUNISH" -> "🟡 Backline Punish: Tanked $moveName"
                deltaFog < 0.0 -> if (sum.contains("holding shield")) "🛡️ Unused Shield vs $moveName" else "$icon Missed Shield: $moveName"
                else -> "🟢 Good Tank: $moveName"
            }
        }
        "SWAP" -> {
            if (sum.startsWith("Stayed in w/", ignoreCase = true) || sum.startsWith("Held ", ignoreCase = true)) {
                val oppMon = shortPokeCoachNameKt(sum.substringAfter("vs swapped-in ", sum.substringAfter(" vs ", "Opp")).substringBefore(" (").trim().ifEmpty { "Opp" })
                if (deltaFog >= 0.0) "🟢 Held vs Swap-In: $oppMon" else "$icon Stayed vs Swap-In: $oppMon"
            } else if (sum.contains("fainted holding")) {
                "$icon Fainted Holding Energy"
            } else {
                val sendAfter = extractAfter("Sent in ")
                if (sendAfter.isNotEmpty()) {
                    val spSend = shortPokeCoachNameKt(sendAfter.substringBefore(" vs ").substringBefore(" (").trim().ifEmpty { "Opp" })
                    when {
                        verdict == "SOUND_EV_PUNISH" -> "🟡 Unlucky Send-In → $spSend"
                        deltaFog < 0.0 -> "$icon Risky Send-In → $spSend"
                        else -> "🟢 Send-In → $spSend"
                    }
                } else {
                    val rawAfter = extractAfter("Swapped to ")
                    if (rawAfter.isBlank()) {
                        val oppMon = shortPokeCoachNameKt(sum.substringAfter("vs ", "").substringBefore(" (").trim().ifEmpty { "Opp" })
                        if (deltaFog < 0.0) "$icon Held Switch vs $oppMon" else "🟢 Good Switch vs $oppMon"
                    } else {
                        val species = shortPokeCoachNameKt(rawAfter.substringBefore(" vs ").substringBefore(" (").trim().ifEmpty { "Opp" })
                        when {
                            verdict == "SOUND_EV_PUNISH" -> "🟡 Unlucky Swap → $species"
                            deltaFog < 0.0 -> "$icon Risky Swap → $species"
                            verdict == "BRILLIANT" -> "🟢 Counter-Swap → $species"
                            else -> "🟢 Good Swap → $species"
                        }
                    }
                }
            }
        }
        else -> {
            val landedM = Regex("^(.+?)\\s+landed\\s+(.+?)\\s+vs\\s+([^(]+)").find(sum)
            val koM = Regex("^(.+?)\\s+KO'd\\s+(.+?)\\s+w/\\s+([^(]+)").find(sum)
            val drewShM = Regex("^(.+?)\\s+drew\\s+(.+?)'s\\s+shield\\s+w/\\s+([^(]+)").find(sum)
            val intoShM = Regex("^(.+?)\\s+threw\\s+(.+?)\\s+into\\s+(.+?)'s\\s+shield").find(sum)
            val vsM = if (!sum.contains("Threw ")) Regex("^(.+?)\\s+vs\\s+([^(@]+)").find(sum) else null
            when {
                sum.contains("Won CMP", ignoreCase = true) -> {
                    val rawMove = extractAfter("Won CMP w/ ")
                    val moveName = rawMove.substringBefore(" to KO").substringBefore(" (").trim().ifEmpty { "Charged Move" }
                    "$icon Clutch CMP KO: $moveName"
                }
                sum.contains("missed Farm-Down") -> "🔋 Missed Farm-Down"
                sum.contains("missed overfarm") -> "🔋 Early Throw (Overfarm)"
                sum.contains("fainted holding") -> "$icon Fainted Holding Energy"
                landedM != null -> "$icon ${shortPokeCoachNameKt(landedM.groupValues[1])}: ${landedM.groupValues[2].trim()} → ${shortPokeCoachNameKt(landedM.groupValues[3])}"
                koM != null -> "$icon ${shortPokeCoachNameKt(koM.groupValues[1])}: ${koM.groupValues[3].trim()} KO'd ${shortPokeCoachNameKt(koM.groupValues[2])}"
                drewShM != null -> "$icon ${shortPokeCoachNameKt(drewShM.groupValues[1])}: ${drewShM.groupValues[3].trim()} Drew Shield"
                intoShM != null -> "$icon ${shortPokeCoachNameKt(intoShM.groupValues[1])}: ${intoShM.groupValues[2].trim()} Shielded"
                vsM != null -> "$icon ${shortPokeCoachNameKt(vsM.groupValues[1])} vs ${shortPokeCoachNameKt(vsM.groupValues[2])}"
                else -> {
                    val rawMove = extractAfter("Threw ")
                    val moveName = stripTail(rawMove).ifEmpty { "Charged Move" }
                    "🟠 Leaked Turns: $moveName"
                }
            }
        }
    }
}

internal fun OverlayService.Companion.generateAutoBattleAnnotationsStatic(
    moveTiming: MoveTimingAuditSummary,
    inflections: List<BattleInflectionPoint>
): List<ReplayAnnotation> {
    val notes: MutableList<ReplayAnnotation> = mutableListOf()
    for (inf in inflections) {
        val pctFog = (inf.deltaFog * 100.0).roundToInt()
        val pctHind = (inf.deltaHind * 100.0).roundToInt()
        val sFog = if (pctFog >= 0) "+$pctFog" else "$pctFog"
        val sHind = if (pctHind >= 0) "+$pctHind" else "$pctHind"
        val shortAction = formatInflectionShortActionStatic(inf.kind, inf.verdict, inf.actualSummary, inf.deltaFog)
        val pctStr = if (inf.verdict == "SOUND_EV_PUNISH") {
            "$sHind% Hind • $sFog% EV"
        } else {
            "$sFog% EV${if (pctHind != pctFog) " • $sHind% Hind" else ""}"
        }
        val cat = when (inf.kind) {
            "SHIELD", "NO_SHIELD" -> "SHIELD"
            "SWAP" -> "SWAP"
            else -> "TIMING"
        }
        notes.add(
            ReplayAnnotation(
                id = "auto_${inf.id}",
                tSec = inf.tSec,
                frameIdx = inf.frameIdx,
                authorRole = "auto_engine",
                authorHandle = null,
                category = cat,
                badge = inf.badge,
                deltaWinProb = inf.deltaFog,
                headline = "@${inf.tSec.roundToInt()}s $shortAction ($pctStr)",
                detail = "${inf.actualSummary}. Alt: ${inf.bestAltSummary}."
            )
        )
    }
    for (th in moveTiming.throws) {
        if ((th.verdict == "ALIGNMENT_LEAK" || th.verdict == "SUBOPTIMAL") && th.avoidableTurnsLeaked > 0) {
            val near = notes.any { kotlin.math.abs(it.tSec - th.tSec) < 1.2 && it.category == "TIMING" }
            if (!near) {
                val turns = th.avoidableTurnsLeaked
                notes.add(
                    ReplayAnnotation(
                        id = "auto_mt_${(th.tSec * 10.0).roundToInt()}",
                        tSec = th.tSec,
                        authorRole = "auto_engine",
                        authorHandle = null,
                        category = "TIMING",
                        badge = if (th.verdict == "ALIGNMENT_LEAK") "⏱️⚠️" else "⏱️",
                        deltaWinProb = null,
                        headline = "@${th.tSec.roundToInt()}s ⏱️ Leaked $turns Turn${if (turns == 1) "" else "s"}: ${th.moveName} vs ${th.oppSpecies}",
                        detail = th.note
                    )
                )
            }
        }
    }
    if (moveTiming.eligibleCount >= 2 && moveTiming.avoidableTurnsLeaked == 0) {
        notes.add(
            ReplayAnnotation(
                id = "auto_mt_perfect",
                tSec = moveTiming.throws.firstOrNull()?.tSec ?: 0.0,
                authorRole = "auto_engine",
                authorHandle = null,
                category = "TIMING",
                badge = "⏱️✨",
                deltaWinProb = null,
                headline = "S-Tier Fast-Move Timing (${moveTiming.optimalCount}/${moveTiming.eligibleCount} Optimal • Denied ${moveTiming.freeTurnsDenied}T)",
                detail = "Zero avoidable fast-move turns leaked across the match."
            )
        )
    }
    return notes.sortedBy { it.tSec }.take(4)
}

internal fun OverlayService.Companion.auditSwapReactionsStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    timelineEvents: List<OverlayService.BattleTimelineEvent>?,
    totalDurationSec: Double? = null,
    myTeamSlots: List<OverlayService.TeamMember>? = null
): OverlayService.SwapReactionAuditSummary {
    val myLead = myTeam.getOrNull(0)?.trim().orEmpty().ifBlank { "Azumarill" }
    val myRoster: List<String> = myTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
    val normLeague = normalizeLeagueKeyStatic(league)
    val normalized: List<CoachNormEventKt> = normalizeCoachTimelineEventsKt(timelineEvents, totalDurationSec)
    if (normalized.isEmpty() || myRoster.size < 2) {
        return OverlayService.SwapReactionAuditSummary()
    }
    var uIdx = 0
    var uSwSec = 0
    var prevT = 0.0
    val uAlive = BooleanArray(3) { it < myRoster.size }
    fun findUIdx(sp: String?): Int {
        val k = coachCleanSpeciesKeyKt(sp.orEmpty())
        if (k.isEmpty()) return -1
        return myRoster.indexOfFirst { coachCleanSpeciesKeyKt(it) == k }
    }
    fun findUSlot(sp: String): OverlayService.TeamMember? {
        val k = coachCleanSpeciesKeyKt(sp)
        return myTeamSlots?.find { it.name.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.name) == k }
    }

    val events: MutableList<OverlayService.SwapReactionEvent> = mutableListOf()
    for ((idx, item) in normalized.withIndex()) {
        val ev = item.ev
        val dt = (item.t - prevT).roundToInt().coerceAtLeast(0)
        prevT = item.t
        uSwSec = (uSwSec - dt).coerceAtLeast(0)
        ev.playerSwapRemainingSec?.let { uSwSec = it.coerceAtLeast(0) }

        if (item.typeUpper == "FAINT" && item.actorLower == "user") {
            val fIdx = findUIdx(ev.pokemonFainted ?: ev.pokemonOut)
            if (fIdx in 0..2) uAlive[fIdx] = false
            val inI = findUIdx(ev.pokemonIn)
            if (inI >= 0) uIdx = inI
        } else if (item.typeUpper == "SWAP" && item.actorLower == "user") {
            val inI = findUIdx(ev.pokemonIn)
            if (inI >= 0) uIdx = inI
            if ((ev.playerSwapRemainingSec ?: 0) <= 0) uSwSec = 45
        } else if (item.typeUpper == "SWAP" && item.actorLower == "opp") {
            val aliveCnt = uAlive.count { it }
            val isVoluntaryOppSwap = ev.lastOppSwitchWasFaint != true
            if (isVoluntaryOppSwap && uSwSec <= 0 && aliveCnt >= 2) {
                val uActiveBefore = myRoster.getOrElse(uIdx) { myLead }
                val uSp = resolveCoachCombatantSpecStatic(uActiveBefore, normLeague, slotOverride = findUSlot(uActiveBefore))
                val instantWinSec = max(3.2, uSp.fastTurns * 0.5 + 1.1)
                var sawUserCharge = false
                var matchedSwap: CoachNormEventKt? = null
                for (j in (idx + 1) until normalized.size) {
                    val fut = normalized[j]
                    if (fut.t - item.t > 15.0) break
                    if (fut.typeUpper == "FAINT") break
                    if (fut.typeUpper == "SWAP" && fut.actorLower == "opp") break
                    if (fut.typeUpper == "CHARGED_ATTACK" && fut.actorLower == "user") sawUserCharge = true
                    if (fut.typeUpper == "SWAP" && fut.actorLower == "user" && fut.ev.lastPlayerSwitchWasFaint != true) {
                        matchedSwap = fut
                        break
                    }
                }
                val oppIn = (ev.pokemonIn ?: ev.activePokemon ?: "Opp").trim().ifBlank { "Opp" }
                if (matchedSwap != null) {
                    val rSec = (max(0.0, matchedSwap.t - item.t) * 10.0).roundToInt() / 10.0
                    val lockSec = uSp.fastTurns * 0.5
                    val extraFasts = max(0, kotlin.math.floor((rSec - lockSec) / max(0.5, lockSec)).toInt())
                    if (!sawUserCharge && rSec <= instantWinSec) {
                        val postLockT = ((rSec - lockSec) / 0.5).roundToInt().coerceAtLeast(0)
                        events.add(
                            OverlayService.SwapReactionEvent(
                                oppSwapSec = (item.t * 10.0).roundToInt() / 10.0,
                                userSwapSec = (matchedSwap.t * 10.0).roundToInt() / 10.0,
                                oppPokemonIn = oppIn,
                                userActiveBefore = uActiveBefore,
                                userPokemonIn = matchedSwap.ev.pokemonIn,
                                reactionSec = rSec,
                                userFastTurns = uSp.fastTurns,
                                postLockTurns = postLockT,
                                extraFastMoves = extraFasts,
                                classification = "INSTANT_COUNTER"
                            )
                        )
                    } else {
                        events.add(
                            OverlayService.SwapReactionEvent(
                                oppSwapSec = (item.t * 10.0).roundToInt() / 10.0,
                                userSwapSec = (matchedSwap.t * 10.0).roundToInt() / 10.0,
                                oppPokemonIn = oppIn,
                                userActiveBefore = uActiveBefore,
                                userPokemonIn = matchedSwap.ev.pokemonIn,
                                reactionSec = rSec,
                                userFastTurns = uSp.fastTurns,
                                postLockTurns = null,
                                extraFastMoves = extraFasts,
                                classification = "CHIP_OR_CHARGE_PIVOT"
                            )
                        )
                    }
                } else {
                    events.add(
                        OverlayService.SwapReactionEvent(
                            oppSwapSec = (item.t * 10.0).roundToInt() / 10.0,
                            userSwapSec = null,
                            oppPokemonIn = oppIn,
                            userActiveBefore = uActiveBefore,
                            userPokemonIn = null,
                            reactionSec = null,
                            userFastTurns = uSp.fastTurns,
                            postLockTurns = null,
                            extraFastMoves = null,
                            classification = "STAYED_IN"
                        )
                    )
                }
            }
        }
    }

    val instantEvs: List<OverlayService.SwapReactionEvent> = events.filter { it.classification == "INSTANT_COUNTER" }
    val chipEvs: List<OverlayService.SwapReactionEvent> = events.filter { it.classification == "CHIP_OR_CHARGE_PIVOT" }
    val stayEvs: List<OverlayService.SwapReactionEvent> = events.filter { it.classification == "STAYED_IN" }
    val avgReact = if (instantEvs.isNotEmpty()) {
        ((instantEvs.sumOf { it.reactionSec ?: 0.0 } / instantEvs.size) * 10.0).roundToInt() / 10.0
    } else null
    val avgPostT = if (instantEvs.isNotEmpty()) {
        ((instantEvs.sumOf { (it.postLockTurns ?: 0).toDouble() } / instantEvs.size) * 10.0).roundToInt() / 10.0
    } else null

    return OverlayService.SwapReactionAuditSummary(
        trueOppSwaps = events.size,
        instantCounterCount = instantEvs.size,
        chipOrChargePivotCount = chipEvs.size,
        stayedInCount = stayEvs.size,
        avgReactionSec = avgReact,
        avgPostLockTurns = avgPostT,
        events = events
    )
}

internal fun OverlayService.Companion.computeBattleCoachAuditStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    result: String,
    timelineEvents: List<BattleTimelineEvent>?,
    totalDurationSec: Double? = null,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    gblSetSlotIndex: Int? = null,
    gblSetGroupKey: String? = null,
    searchDepth: Int = 2
): BattleCoachAuditSummary? {
    if (oppTeam.firstOrNull().isNullOrBlank()) return null
    val effDepth = searchDepth.coerceIn(1, 4)
    val timing = auditFastMoveTimingStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        timelineEvents = timelineEvents,
        totalDurationSec = totalDurationSec,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = oppObservedMoves
    )
    val swapReaction = auditSwapReactionsStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        timelineEvents = timelineEvents,
        totalDurationSec = totalDurationSec,
        myTeamSlots = myTeamSlots
    )
    val (curve, inflections) = computeWinProbabilityTimelineStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        result = result,
        timelineEvents = timelineEvents,
        totalDurationSec = totalDurationSec,
        moveTimingAudit = timing,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = oppObservedMoves,
        searchDepth = effDepth
    )
    return BattleCoachAuditSummary(
        schemaVer = COACH_AUDIT_SCHEMA_VER_KT,
        searchDepthUsed = effDepth,
        gblSetSlotIndex = gblSetSlotIndex,
        gblSetGroupKey = gblSetGroupKey,
        moveTiming = timing,
        winProbCurve = curve,
        inflections = inflections,
        annotations = emptyList(),
        swapReaction = swapReaction
    )
}

internal fun OverlayService.Companion.resolveCoachAnnotationsStatic(
    audit: BattleCoachAuditSummary
): List<ReplayAnnotation> {
    val autoNotes = generateAutoBattleAnnotationsStatic(audit.moveTiming, audit.inflections)
    val manualNotes = audit.annotations.filter { it.authorRole != "auto_engine" }
    return (autoNotes + manualNotes).sortedBy { it.tSec }
}

internal fun OverlayService.Companion.resolveEntryCoachAuditStatic(
    entry: BattleLogEntry,
    myTeamSlots: List<TeamMember>? = null,
    aiEvents: List<BattleTimelineEvent>? = null,
    targetSearchDepth: Int? = null
): BattleCoachAuditSummary? {
    val effTargetDepth = targetSearchDepth?.coerceIn(2, 4)
    entry.coachAudit?.takeIf {
        it.schemaVer >= COACH_AUDIT_SCHEMA_VER_KT && (effTargetDepth == null || it.searchDepthUsed == effTargetDepth)
    }?.let { return it }
    val events: List<BattleTimelineEvent> = entry.timelineEvents.ifEmpty { aiEvents ?: emptyList() }
    if (events.isEmpty() || entry.opponents.isEmpty()) {
        return entry.coachAudit?.takeIf { it.schemaVer >= 1 }
    }
    val myMons: List<String> = entry.userPokemon.ifEmpty { myTeamSlots?.map { it.name } ?: emptyList() }
    if (myMons.isEmpty()) return entry.coachAudit?.takeIf { it.schemaVer >= 1 }
    val rebuilt = computeBattleCoachAuditStatic(
        myTeam = myMons,
        oppTeam = entry.opponents,
        league = entry.league,
        result = entry.result,
        timelineEvents = events,
        totalDurationSec = entry.battleDurationSec,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = entry.oppObservedMoves,
        gblSetSlotIndex = entry.gblSetSlotIndex,
        gblSetGroupKey = entry.gblSetGroupKey,
        searchDepth = effTargetDepth ?: 2
    )
    val manualNotes = entry.coachAudit?.annotations?.filter { it.authorRole != "auto_engine" }.orEmpty()
    return if (manualNotes.isNotEmpty()) rebuilt?.copy(annotations = manualNotes) else rebuilt
}

internal fun OverlayService.Companion.isMeaningfulCoachingBattleStatic(
    audit: OverlayService.BattleCoachAuditSummary?
): Boolean {
    if (audit == null) return false
    if (audit.moveTiming.avoidableTurnsLeaked >= 2) return true
    return audit.inflections.any { inf ->
        max(kotlin.math.abs(inf.deltaFog), kotlin.math.abs(inf.deltaHind) * 0.85) >= 0.12
    }
}

internal fun OverlayService.Companion.computeFreeDailySpotlightBattleIdsStatic(
    logs: List<BattleLogEntry>,
    savedDailyMap: Map<String, String> = emptyMap(),
    aiTimelineLookup: Map<String, List<BattleTimelineEvent>> = emptyMap(),
    teamSlotsLookup: Map<String, List<TeamMember>> = emptyMap()
): Set<String> {
    val logIds: Set<String> = logs.map { it.id }.toSet()
    val spotlights: MutableSet<String> = mutableSetOf()
    val claimedDays: MutableSet<String> = mutableSetOf()
    for ((dateKey, battleId) in savedDailyMap) {
        if (battleId.isNotBlank()) {
            claimedDays.add(dateKey)
            if (battleId in logIds) {
                spotlights.add(battleId)
            }
        }
    }
    val sdf = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
    val byDay: Map<String, List<BattleLogEntry>> = logs
        .sortedBy { it.timestampMs }
        .groupBy { sdf.format(java.util.Date(it.timestampMs)) }
    for ((dateKey, dayLogs) in byDay) {
        if (dateKey in claimedDays) continue
        val picked = dayLogs.firstOrNull { item ->
            val audit = item.coachAudit ?: resolveEntryCoachAuditStatic(
                entry = item,
                myTeamSlots = teamSlotsLookup[item.presetId],
                aiEvents = aiTimelineLookup[item.id]
            )
            isMeaningfulCoachingBattleStatic(audit)
        }
        if (picked != null) {
            spotlights.add(picked.id)
        }
    }
    return spotlights
}

internal fun OverlayService.Companion.computeFreeSetSpotlightBattleIdsStatic(
    logs: List<BattleLogEntry>,
    aiTimelineLookup: Map<String, List<BattleTimelineEvent>> = emptyMap(),
    teamSlotsLookup: Map<String, List<TeamMember>> = emptyMap()
): Set<String> {
    return computeFreeDailySpotlightBattleIdsStatic(
        logs = logs,
        savedDailyMap = emptyMap(),
        aiTimelineLookup = aiTimelineLookup,
        teamSlotsLookup = teamSlotsLookup
    )
}

internal fun OverlayService.Companion.resolveCoachingVisibilityStatic(
    rawTier: String?,
    isFreeSetSpotlight: Boolean
): CoachVisibilitySpec {
    val tier = (rawTier ?: "free").lowercase()
    val isFullCoachTier = (tier == "pro" || tier == "vip" || tier == "comp")
    val isFreeDailyUnlocked = (tier == "free" && isFreeSetSpotlight)
    return when {
        isFullCoachTier || isFreeDailyUnlocked -> CoachVisibilitySpec(
            tier = if (isFullCoachTier) tier else "free",
            showTimingGrade = true,
            showFullCurve = true,
            maxInflections = 99,
            showAllAnnotations = true,
            showTimingAnnotations = true,
            isFreeSetSpotlight = isFreeDailyUnlocked,
            canUseInteractiveWhatIf = true,
            canViewSetAudit = tier == "vip",
            showSetAuditTeaser = tier == "pro" || tier == "comp",
            canAddSelfNotes = isFullCoachTier
        )
        tier == "supporter" || tier == "base" -> CoachVisibilitySpec(
            tier = "supporter",
            showTimingGrade = true,
            showFullCurve = false,
            maxInflections = 1,
            showAllAnnotations = false,
            showTimingAnnotations = true,
            isFreeSetSpotlight = false,
            canUseInteractiveWhatIf = false,
            canViewSetAudit = false,
            showSetAuditTeaser = false,
            canAddSelfNotes = false
        )
        else -> CoachVisibilitySpec(
            tier = "free",
            showTimingGrade = false,
            showFullCurve = false,
            maxInflections = 0,
            showAllAnnotations = false,
            showTimingAnnotations = false,
            isFreeSetSpotlight = false,
            canUseInteractiveWhatIf = false,
            canViewSetAudit = false,
            showSetAuditTeaser = false,
            canAddSelfNotes = false
        )
    }
}

internal fun OverlayService.Companion.buildOpenInSimulatorUrlStatic(
    league: String,
    myTeamSlots: List<TeamMember>,
    oppTeam: List<String>,
    state: MidBattleCompactState,
    tSec: Double? = null
): String {
    val root = org.json.JSONObject()
    root.put("v", 1)
    root.put("lg", normalizeLeagueKeyStatic(league))
    if (tSec != null && tSec >= 0.0) {
        root.put("t", (tSec * 10.0).roundToInt() / 10.0)
    }
    val myArr = org.json.JSONArray()
    for (slot in myTeamSlots.take(3)) {
        val o = org.json.JSONObject()
        o.put("n", slot.name)
        if (slot.cp > 0) o.put("cp", slot.cp)
        if (!slot.ivs.isNullOrBlank()) o.put("iv", slot.ivs)
        if (slot.fastMove.isNotBlank()) o.put("fm", slot.fastMove)
        if (slot.chargedMove1.isNotBlank()) o.put("c1", slot.chargedMove1)
        if (slot.chargedMove2.isNotBlank()) o.put("c2", slot.chargedMove2)
        myArr.put(o)
    }
    root.put("my", myArr)
    val oppArr = org.json.JSONArray()
    for (op in oppTeam.take(3)) {
        if (op.isNotBlank()) oppArr.put(op)
    }
    root.put("opp", oppArr)
    val stObj = org.json.JSONObject()
    stObj.put("uIdx", state.uIdx.coerceIn(0, 2))
    stObj.put("oIdx", state.oIdx.coerceIn(0, 2))
    stObj.put("uHp", org.json.JSONArray((0..2).map { state.uHp.getOrElse(it) { 100 }.coerceIn(0, 100) }))
    stObj.put("oHp", org.json.JSONArray((0..2).map { state.oHp.getOrElse(it) { 100 }.coerceIn(0, 100) }))
    stObj.put("uE", org.json.JSONArray((0..2).map { state.uE.getOrElse(it) { 0 }.coerceIn(0, 100) }))
    stObj.put("oE", org.json.JSONArray((0..2).map { state.oE.getOrElse(it) { 0 }.coerceIn(0, 100) }))
    stObj.put("uSh", state.uSh.coerceIn(0, 2))
    stObj.put("oSh", state.oSh.coerceIn(0, 2))
    stObj.put("uSwSec", state.uSwSec.coerceIn(0, 45))
    stObj.put("oSwSec", state.oSwSec.coerceIn(0, 45))
    root.put("st", stObj)
    val b64 = java.util.Base64.getUrlEncoder().withoutPadding()
        .encodeToString(root.toString().toByteArray(Charsets.UTF_8))
    return "https://silphscopepvp.com/?view=app&simState=$b64"
}

private data class CoachEnsembleScenarioKt(
    val oppRoster: List<String>,
    val oSpecs: List<CoachCombatantSpecKt>,
    val weight: Double,
    val isActualHindsight: Boolean
)

private data class CoachRolloutSampleKt(
    val stepTurn: Int,
    val prob: Double
)

private data class CoachRolloutResultKt(
    val endState: MidBattleCompactState,
    val endProb: Double,
    val samples: List<CoachRolloutSampleKt>
)

private data class CoachExpectiminimaxResultKt(
    val wFog: Double,
    val wFogLow: Double,
    val wFogHigh: Double,
    val wHind: Double,
    val pvSummary: String,
    val searchDepth: Int,
    val priorRiskSpecies: String? = null,
    val priorRiskWeightPct: Int? = null
)

private fun OverlayService.Companion.normalizeCompactStateForWhatIfKt(raw: MidBattleCompactState): MidBattleCompactState {
    return MidBattleCompactState(
        uIdx = raw.uIdx.coerceIn(0, 2),
        oIdx = raw.oIdx.coerceIn(0, 2),
        uHp = List(3) { i -> raw.uHp.getOrElse(i) { 100 }.coerceIn(0, 100) },
        oHp = List(3) { i -> raw.oHp.getOrElse(i) { 100 }.coerceIn(0, 100) },
        uE = List(3) { i -> raw.uE.getOrElse(i) { 0 }.coerceIn(0, 100) },
        oE = List(3) { i -> raw.oE.getOrElse(i) { 0 }.coerceIn(0, 100) },
        uSh = raw.uSh.coerceIn(0, 2),
        oSh = raw.oSh.coerceIn(0, 2),
        uSwSec = raw.uSwSec.coerceIn(0, 45),
        oSwSec = raw.oSwSec.coerceIn(0, 45),
        uAtkStg = List(3) { i -> raw.uAtkStg.getOrElse(i) { 0 }.coerceIn(-4, 4) },
        uDefStg = List(3) { i -> raw.uDefStg.getOrElse(i) { 0 }.coerceIn(-4, 4) },
        oAtkStg = List(3) { i -> raw.oAtkStg.getOrElse(i) { 0 }.coerceIn(-4, 4) },
        oDefStg = List(3) { i -> raw.oDefStg.getOrElse(i) { 0 }.coerceIn(-4, 4) },
        uCd = raw.uCd.coerceIn(0, 5),
        oCd = raw.oCd.coerceIn(0, 5),
        uMorpekoHangry = raw.uMorpekoHangry,
        oMorpekoHangry = raw.oMorpekoHangry
    )
}

private fun OverlayService.Companion.buildWeightedOppEnsembleScenariosKt(
    oppActualRoster: List<String>,
    revealedOppCount: Int,
    league: String,
    metaPriors: List<String>,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    maxScenarios: Int = 4
): Pair<List<String>, List<CoachEnsembleScenarioKt>> {
    fun findObs(sp: String): OpponentObservedMoves? {
        val k = coachCleanSpeciesKeyKt(sp)
        return oppObservedMoves?.find { it.species.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == k }
    }
    val actualRoster: List<String> = (if (oppActualRoster.size >= 3) {
        oppActualRoster.take(3)
    } else {
        oppActualRoster + metaPriors.filter { m -> oppActualRoster.none { r -> coachCleanSpeciesKeyKt(r) == coachCleanSpeciesKeyKt(m) } }
            .take((3 - oppActualRoster.size).coerceAtLeast(0))
    }).ifEmpty { listOf("Clodsire", "Azumarill", "Feraligatr") }

    if (revealedOppCount >= 3 || oppActualRoster.size < 2) {
        val specs: List<CoachCombatantSpecKt> = actualRoster.map { resolveCoachCombatantSpecStatic(it, league, oppObserved = findObs(it)) }
        return actualRoster to listOf(CoachEnsembleScenarioKt(actualRoster, specs, 1.0, isActualHindsight = true))
    }

    val revealedPrefix: List<String> = oppActualRoster.take(revealedOppCount.coerceAtLeast(1))
    val priors: List<String> = selectCorrelatedBacklinePriorsKt(revealedPrefix, metaPriors, league).take(maxScenarios)
    if (priors.isEmpty()) {
        val specs: List<CoachCombatantSpecKt> = actualRoster.map { resolveCoachCombatantSpecStatic(it, league, oppObserved = findObs(it)) }
        return actualRoster to listOf(CoachEnsembleScenarioKt(actualRoster, specs, 1.0, isActualHindsight = true))
    }

    var wTot = 0.0
    val rawList: MutableList<CoachEnsembleScenarioKt> = mutableListOf()
    for (pi in priors.indices) {
        val pThird = priors[pi]
        val pSecond = priors[(pi + 1) % priors.size]
        val wt = CORRELATED_PRIOR_WEIGHTS_KT.getOrElse(pi) { 0.12 }
        val assumed: List<String> = if (revealedPrefix.size == 1) {
            listOf(revealedPrefix[0], pSecond, pThird)
        } else {
            listOf(revealedPrefix[0], revealedPrefix[1], pThird)
        }
        val specs: List<CoachCombatantSpecKt> = assumed.map { resolveCoachCombatantSpecStatic(it, league, oppObserved = findObs(it)) }
        rawList.add(CoachEnsembleScenarioKt(assumed, specs, wt, isActualHindsight = false))
        wTot += wt
    }
    val normDenom = wTot.coerceAtLeast(0.01)
    return actualRoster to rawList.map { it.copy(weight = it.weight / normDenom) }
}

private fun OverlayService.Companion.rolloutSingleScenarioOneTurnKt(
    myRoster: List<String>,
    uSpecs: List<CoachCombatantSpecKt>,
    oppRoster: List<String>,
    oSpecs: List<CoachCombatantSpecKt>,
    league: String,
    startState: MidBattleCompactState,
    maxTurns: Int,
    policyMode: String,
    sampleEveryTurns: Int = 4,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): CoachRolloutResultKt {
    val st = normalizeCompactStateForWhatIfKt(startState)
    var uIdx = st.uIdx.coerceIn(0, (myRoster.size - 1).coerceAtLeast(0))
    var oIdx = st.oIdx.coerceIn(0, (oppRoster.size - 1).coerceAtLeast(0))
    val uHpF = DoubleArray(3) { i -> if (i < myRoster.size) st.uHp[i].toDouble().coerceAtLeast(0.0) else 0.0 }
    val oHpF = DoubleArray(3) { i -> if (i < oppRoster.size) st.oHp[i].toDouble().coerceAtLeast(0.0) else 0.0 }
    val uEF = DoubleArray(3) { i -> if (uHpF[i] > 0.0) st.uE[i].toDouble().coerceAtLeast(0.0) else 0.0 }
    val oEF = DoubleArray(3) { i -> if (oHpF[i] > 0.0) st.oE[i].toDouble().coerceAtLeast(0.0) else 0.0 }
    val uAtkStg = IntArray(3) { i -> st.uAtkStg.getOrElse(i) { 0 }.coerceIn(-4, 4) }
    val uDefStg = IntArray(3) { i -> st.uDefStg.getOrElse(i) { 0 }.coerceIn(-4, 4) }
    val oAtkStg = IntArray(3) { i -> st.oAtkStg.getOrElse(i) { 0 }.coerceIn(-4, 4) }
    val oDefStg = IntArray(3) { i -> st.oDefStg.getOrElse(i) { 0 }.coerceIn(-4, 4) }
    var uSh = st.uSh.coerceIn(0, 2)
    var oSh = st.oSh.coerceIn(0, 2)
    var uSwTurns = st.uSwSec * 2
    var oSwTurns = st.oSwSec * 2
    var uCd = st.uCd
    var oCd = st.oCd

    fun aliveCnt(arr: DoubleArray, sz: Int): Int {
        var c = 0
        for (i in 0 until sz) if (arr[i] > 0.0) c++
        return c
    }
    fun pickReplU(exc: Int, oppMon: String): Int {
        val alive: List<Int> = (0 until min(3, myRoster.size)).filter { it != exc && uHpF[it] > 0.0 }
        if (alive.isEmpty()) return exc
        return alive.maxByOrNull { calculateMatchupRatingStatic(myRoster[it], oppMon, uSh, oSh, league) } ?: alive.first()
    }
    fun pickReplO(exc: Int, userMon: String): Int {
        val alive: List<Int> = (0 until min(3, oppRoster.size)).filter { it != exc && oHpF[it] > 0.0 }
        if (alive.isEmpty()) return exc
        return alive.minByOrNull { calculateMatchupRatingStatic(userMon, oppRoster[it], uSh, oSh, league) } ?: alive.first()
    }
    fun snapKt(): MidBattleCompactState = MidBattleCompactState(
        uIdx = uIdx,
        oIdx = oIdx,
        uHp = List(3) { i -> uHpF[i].roundToInt().coerceIn(0, 100) },
        oHp = List(3) { i -> oHpF[i].roundToInt().coerceIn(0, 100) },
        uE = List(3) { i -> uEF[i].roundToInt().coerceIn(0, 100) },
        oE = List(3) { i -> oEF[i].roundToInt().coerceIn(0, 100) },
        uSh = uSh,
        oSh = oSh,
        uSwSec = (uSwTurns / 2).coerceIn(0, 45),
        oSwSec = (oSwTurns / 2).coerceIn(0, 45),
        uAtkStg = uAtkStg.toList(),
        uDefStg = uDefStg.toList(),
        oAtkStg = oAtkStg.toList(),
        oDefStg = oDefStg.toList(),
        uCd = uCd,
        oCd = oCd,
        uMorpekoHangry = st.uMorpekoHangry,
        oMorpekoHangry = st.oMorpekoHangry
    )

    if (uHpF[uIdx] <= 0.0) uIdx = pickReplU(uIdx, oppRoster[oIdx])
    if (oHpF[oIdx] <= 0.0) oIdx = (0 until min(3, oppRoster.size)).firstOrNull { oHpF[it] > 0.0 } ?: oIdx

    val samples: MutableList<CoachRolloutSampleKt> = mutableListOf()
    val model = getActiveCoachModelStatic()
    val oppProfile = model.oppStrategyProfile
    val shieldThreshold = if (policyMode == "aggressive_shield") 0.34 else 0.62

    for (turn in 1..maxTurns) {
        if (aliveCnt(uHpF, myRoster.size) == 0 || aliveCnt(oHpF, oppRoster.size) == 0) {
            val winP = if (aliveCnt(oHpF, oppRoster.size) == 0) 0.99 else 0.01
            samples.add(CoachRolloutSampleKt(turn, winP))
            return CoachRolloutResultKt(snapKt(), winP, samples)
        }
        if (uSwTurns > 0) uSwTurns--
        if (oSwTurns > 0) oSwTurns--

        val uSp = uSpecs.getOrElse(uIdx) { uSpecs.first() }
        val oSp = oSpecs.getOrElse(oIdx) { oSpecs.first() }
        if (uCd <= 0) uCd = max(1, uSp.fastTurns)
        if (oCd <= 0) oCd = max(1, oSp.fastTurns)
        uCd--
        oCd--

        if (uCd == 0 && uHpF[uIdx] > 0.0 && oHpF[oIdx] > 0.0) {
            val stagedFD = ((estimateCoachFastDmgPctDoubleStatic(uSp, oSp) * getPvpStageMultiplierStatic(uAtkStg[uIdx])) / getPvpStageMultiplierStatic(oDefStg[oIdx])).coerceAtLeast(0.6)
            oHpF[oIdx] = (oHpF[oIdx] - stagedFD).coerceAtLeast(0.0)
            uEF[uIdx] = (uEF[uIdx] + uSp.fastEnergy).coerceAtMost(100.0)
        }
        if (oCd == 0 && oHpF[oIdx] > 0.0 && uHpF[uIdx] > 0.0) {
            val stagedFD = ((estimateCoachFastDmgPctDoubleStatic(oSp, uSp) * getPvpStageMultiplierStatic(oAtkStg[oIdx])) / getPvpStageMultiplierStatic(uDefStg[uIdx])).coerceAtLeast(0.6)
            uHpF[uIdx] = (uHpF[uIdx] - stagedFD).coerceAtLeast(0.0)
            oEF[oIdx] = (oEF[oIdx] + oSp.fastEnergy).coerceAtMost(100.0)
        }

        var eventThisTurn = false
        if (uHpF[uIdx] <= 0.0 && oHpF[oIdx] > 0.0) {
            uEF[uIdx] = 0.0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uCd = 0
            uIdx = pickReplU(uIdx, oppRoster[oIdx]); eventThisTurn = true
        } else if (oHpF[oIdx] <= 0.0 && uHpF[uIdx] > 0.0) {
            oEF[oIdx] = 0.0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oCd = 0
            oIdx = pickReplO(oIdx, myRoster[uIdx]); eventThisTurn = true
        } else if (uHpF[uIdx] <= 0.0 && oHpF[oIdx] <= 0.0) {
            uEF[uIdx] = 0.0; oEF[oIdx] = 0.0
            uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0
            uCd = 0; oCd = 0
            uIdx = pickReplU(uIdx, oppRoster[oIdx]); oIdx = pickReplO(oIdx, myRoster[uIdx]); eventThisTurn = true
        }

        if (aliveCnt(uHpF, myRoster.size) == 0 || aliveCnt(oHpF, oppRoster.size) == 0) {
            val winP = if (aliveCnt(oHpF, oppRoster.size) == 0) 0.99 else 0.01
            samples.add(CoachRolloutSampleKt(turn, winP))
            return CoachRolloutResultKt(snapKt(), winP, samples)
        }

        val curBrNow = calculateMatchupRatingStatic(myRoster[uIdx], oppRoster[oIdx], uSh, oSh, league).toDouble()
        if (uSwTurns <= 0 && curBrNow < 385.0 && aliveCnt(uHpF, myRoster.size) > 1 && uCd == 0) {
            val bestU = pickReplU(uIdx, oppRoster[oIdx])
            if (bestU != uIdx && calculateMatchupRatingStatic(myRoster[bestU], oppRoster[oIdx], uSh, oSh, league) >= curBrNow + 95.0) {
                uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uIdx = bestU; uSwTurns = 90; uCd = 0; eventThisTurn = true
            }
        } else if (oSwTurns <= 0 && curBrNow > 615.0 && aliveCnt(oHpF, oppRoster.size) > 1 && oCd == 0) {
            val bestO = pickReplO(oIdx, myRoster[uIdx])
            if (bestO != oIdx && calculateMatchupRatingStatic(myRoster[uIdx], oppRoster[bestO], uSh, oSh, league) <= curBrNow - oppProfile.counterSwapBrDropMedian) {
                oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oIdx = bestO; oSwTurns = 90; oCd = 0; eventThisTurn = true
            }
        }

        val uAct = uSpecs.getOrElse(uIdx) { uSpecs.first() }
        val oAct = oSpecs.getOrElse(oIdx) { oSpecs.first() }
        val uStagedFastNow = ((estimateCoachFastDmgPctDoubleStatic(uAct, oAct) * getPvpStageMultiplierStatic(uAtkStg[uIdx])) / getPvpStageMultiplierStatic(oDefStg[oIdx])).coerceAtLeast(0.7)
        val fastsToKoOpp = ceil(oHpF[oIdx] / uStagedFastNow).toInt()
        val holdForFarmDown = fastsToKoOpp <= 2 && uHpF[uIdx] > 18.0 && oEF[oIdx] < oAct.cheapestChargedEnergy && uEF[uIdx] < 85.0

        val uReady = !holdForFarmDown && uCd == 0 && uEF[uIdx] >= uAct.cheapestChargedEnergy && uHpF[uIdx] > 0.0 && oHpF[oIdx] > 0.0
        val oReady = oCd == 0 && oEF[oIdx] >= oAct.cheapestChargedEnergy && uHpF[uIdx] > 0.0 && oHpF[oIdx] > 0.0

        fun resolveStrike(isUserActor: Boolean) {
            val aSp = if (isUserActor) uSpecs.getOrElse(uIdx) { uSpecs.first() } else oSpecs.getOrElse(oIdx) { oSpecs.first() }
            val dSp = if (isUserActor) oSpecs.getOrElse(oIdx) { oSpecs.first() } else uSpecs.getOrElse(uIdx) { uSpecs.first() }
            val aE = if (isUserActor) uEF[uIdx] else oEF[oIdx]
            val aAtk = if (isUserActor) uAtkStg[uIdx] else oAtkStg[oIdx]
            val dDef = if (isUserActor) oDefStg[oIdx] else uDefStg[uIdx]
            val defSh = if (isUserActor) oSh else uSh
            val defHp = if (isUserActor) oHpF[oIdx] else uHpF[uIdx]
            val defType = aSp.meta.types.firstOrNull() ?: "normal"
            val mCands: List<String> = listOf(aSp.meta.chargedMove1, aSp.meta.chargedMove2, aSp.meta.chargedMove3)
                .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
            val affordable = mCands.mapNotNull { mv ->
                val c = resolveChargedMoveStatsStatic(mv, defType).energyCost.coerceIn(35, 100)
                if (c <= aE + 0.01) {
                    val d = max(3, ((calculateChargedMoveDamagePctStatic(aSp.meta, dSp.meta, mv, aSp.isShadow, dSp.isShadow, plusMoveLevel = aSp.plusMoveLevel).toDouble() * getPvpStageMultiplierStatic(aAtk)) / getPvpStageMultiplierStatic(dDef)).roundToInt())
                    Triple(mv, c, d)
                } else null
            }.sortedByDescending { it.third }
            if (affordable.isEmpty()) return

            var picked = affordable.first()
            if (affordable.size >= 2 && defSh > 0) {
                val cheapest = affordable.minByOrNull { it.second } ?: picked
                if (cheapest.second < picked.second) {
                    val useBait = if (policyMode == "aggressive_shield") oppProfile.baitRateWithShields >= 0.5 else oppProfile.baitRateWithShields >= 0.72
                    if (useBait) picked = cheapest
                }
            } else if (defSh == 0 && picked.third >= defHp) {
                picked = affordable.filter { it.third >= defHp }.minByOrNull { it.second } ?: picked
            }
            val minCost = affordable.minOf { it.second }
            val isBaitFlag = affordable.size >= 2 && picked.second <= minCost && picked.third < 48

            if (isUserActor) {
                uEF[uIdx] = (uEF[uIdx] - picked.second).coerceAtLeast(0.0)
                val pSh = estimateOppShieldProbCoachKt(picked.third.toDouble(), oHpF[oIdx], oSh, isBaitFlag, oEF[oIdx] >= dSp.cheapestChargedEnergy)
                val didShield = oSh > 0 && (pSh >= shieldThreshold || picked.third >= oHpF[oIdx] * 0.85)
                applyMoveBuffStagesForCoachKt(picked.first, didShield, uAtkStg, uDefStg, uIdx, oAtkStg, oDefStg, oIdx)
                if (didShield) {
                    oSh = (oSh - 1).coerceIn(0, 2); oHpF[oIdx] = (oHpF[oIdx] - 1.0).coerceAtLeast(1.0)
                } else {
                    oHpF[oIdx] = (oHpF[oIdx] - picked.third).coerceAtLeast(0.0)
                    if (oHpF[oIdx] <= 0.0) {
                        oEF[oIdx] = 0.0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oCd = 0
                        oIdx = pickReplO(oIdx, myRoster[uIdx])
                    }
                }
            } else {
                oEF[oIdx] = (oEF[oIdx] - picked.second).coerceAtLeast(0.0)
                val pSh = estimateOppShieldProbCoachKt(picked.third.toDouble(), uHpF[uIdx], uSh, isBaitFlag, uEF[uIdx] >= dSp.cheapestChargedEnergy)
                val didShield = uSh > 0 && (pSh >= shieldThreshold || picked.third >= uHpF[uIdx] * 0.85)
                applyMoveBuffStagesForCoachKt(picked.first, didShield, oAtkStg, oDefStg, oIdx, uAtkStg, uDefStg, uIdx)
                if (didShield) {
                    uSh = (uSh - 1).coerceIn(0, 2); uHpF[uIdx] = (uHpF[uIdx] - 1.0).coerceAtLeast(1.0)
                } else {
                    uHpF[uIdx] = (uHpF[uIdx] - picked.third).coerceAtLeast(0.0)
                    if (uHpF[uIdx] <= 0.0) {
                        uEF[uIdx] = 0.0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uCd = 0
                        uIdx = pickReplU(uIdx, oppRoster[oIdx])
                    }
                }
            }
            eventThisTurn = true
        }

        if (uReady && oReady) {
            val uAtkEff = uAct.meta.atk
            val oAtkEff = oAct.meta.atk
            if (uAtkEff >= oAtkEff) {
                resolveStrike(true)
                if (uHpF[uIdx] > 0.0 && oHpF[oIdx] > 0.0 && oEF[oIdx] >= oSpecs[oIdx].cheapestChargedEnergy) resolveStrike(false)
            } else {
                resolveStrike(false)
                if (uHpF[uIdx] > 0.0 && oHpF[oIdx] > 0.0 && uEF[uIdx] >= uSpecs[uIdx].cheapestChargedEnergy) resolveStrike(true)
            }
        } else if (uReady) resolveStrike(true) else if (oReady) resolveStrike(false)

        if (aliveCnt(uHpF, myRoster.size) == 0 || aliveCnt(oHpF, oppRoster.size) == 0) {
            val winP = if (aliveCnt(oHpF, oppRoster.size) == 0) 0.99 else 0.01
            samples.add(CoachRolloutSampleKt(turn, winP))
            return CoachRolloutResultKt(snapKt(), winP, samples)
        }
        if (eventThisTurn || turn % sampleEveryTurns == 0 || turn == maxTurns) {
            val p = evaluateMidBattleStateWinProbStatic(myRoster, oppRoster, snapKt(), league, myTeamSlots, oppObservedMoves)
            samples.add(CoachRolloutSampleKt(turn, p))
        }
    }
    val finalSt = snapKt()
    val endProb = evaluateMidBattleStateWinProbStatic(myRoster, oppRoster, finalSt, league, myTeamSlots, oppObservedMoves)
    return CoachRolloutResultKt(finalSt, endProb, samples)
}

private fun OverlayService.Companion.evaluateBranchExpectiminimaxKt(
    myRoster: List<String>,
    uSpecs: List<CoachCombatantSpecKt>,
    actualRoster: List<String>,
    scenarios: List<CoachEnsembleScenarioKt>,
    league: String,
    branchState: MidBattleCompactState,
    searchDepth: Int = 3,
    allowCounterSwapAtRoot: Boolean = false,
    revealedOppCount: Int = 3,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): CoachExpectiminimaxResultKt {
    val alpha = getActiveCoachModelStatic().oppStrategyProfile.minimaxRationalityAlpha
    val priors = resolveCoachOpponentPriorsKt()
    val uPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(myRoster, league, myTeamSlots, null)
    val oPackedCache: MutableMap<String, Array<TempoTurnSimEngine.PackedCombatant>> = mutableMapOf()
    fun getOppPackedKt(oppRoster: List<String>): Array<TempoTurnSimEngine.PackedCombatant> =
        oPackedCache.getOrPut(oppRoster.joinToString("|")) {
            OverlayService.packTeamForCoachSimKt(oppRoster, league, null, oppObservedMoves)
        }
    val oActualSpecs: List<CoachCombatantSpecKt> = actualRoster.map { resolveCoachCombatantSpecStatic(it, league) }

    fun evalLeafEnsemble(
        st: MidBattleCompactState,
        oppRoster: List<String>,
        oSpecs: List<CoachCombatantSpecKt>,
        turnsHorizon: Int
    ): Triple<Double, Double, Double> {
        val imm = evaluateMidBattleStateWinProbStatic(myRoster, oppRoster, st, league, myTeamSlots, oppObservedMoves)
        if (searchDepth <= 1) return Triple(imm, imm, imm)
        val oPacked = getOppPackedKt(oppRoster)
        val rEmp = TempoTurnSimEngine.rollout3v3FromStateZeroGc(uPacked, oPacked, st, "empirical_skilled", priors, false, 0.0)
        val rSub = TempoTurnSimEngine.rollout3v3FromStateZeroGc(uPacked, oPacked, st, "empirical_suboptimal", priors, false, 0.0)
        val rMinimax = TempoTurnSimEngine.rollout3v3FromStateZeroGc(uPacked, oPacked, st, "strict_minimax", priors, false, 0.0)
        val simBlend = 0.50 * rEmp.terminalWinProb + 0.25 * rSub.terminalWinProb + 0.25 * rMinimax.terminalWinProb
        val mean = 0.72 * simBlend + 0.28 * imm
        return Triple(
            mean,
            min(imm, min(rEmp.terminalWinProb, min(rSub.terminalWinProb, rMinimax.terminalWinProb))),
            max(imm, max(rEmp.terminalWinProb, max(rSub.terminalWinProb, rMinimax.terminalWinProb)))
        )
    }

    fun evalDepth2UserNode(
        stAfterOpp: MidBattleCompactState,
        oppRoster: List<String>,
        oSpecs: List<CoachCombatantSpecKt>
    ): Pair<Double, String> {
        val uAlive: List<Int> = (0..2).filter { it < myRoster.size && stAfterOpp.uHp.getOrElse(it) { 0 } > 0 }
        val oAlive: List<Int> = (0..2).filter { it < oppRoster.size && stAfterOpp.oHp.getOrElse(it) { 0 } > 0 }
        if (uAlive.isEmpty()) return 0.02 to "Loss"
        if (oAlive.isEmpty()) return 0.98 to "Win"

        val uIdx = if (stAfterOpp.uIdx in uAlive) stAfterOpp.uIdx else uAlive.first()
        val oIdx = if (stAfterOpp.oIdx in oAlive) stAfterOpp.oIdx else oAlive.first()
        val uSp = uSpecs.getOrElse(uIdx) { uSpecs.first() }
        val oSp = oSpecs.getOrElse(oIdx) { oSpecs.first() }
        val followHorizon = if (searchDepth >= 4) 48 else if (searchDepth >= 3) 28 else 16

        val cands: MutableList<Pair<MidBattleCompactState, String>> = mutableListOf(
            stAfterOpp to "Pace w/ ${uSp.name}"
        )
        val uCandidateMoves: List<String> = listOf(uSp.meta.chargedMove1, uSp.meta.chargedMove2)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
        for (mv in uCandidateMoves) {
            val mCost = resolveChargedMoveStatsStatic(mv, uSp.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
            if (stAfterOpp.uE.getOrElse(uIdx) { 0 } >= mCost) {
                val dmg = max(4, ((calculateChargedMoveDamagePctStatic(uSp.meta, oSp.meta, mv, uSp.isShadow, oSp.isShadow).toDouble() *
                    getPvpStageMultiplierStatic(stAfterOpp.uAtkStg.getOrElse(uIdx) { 0 })) /
                    getPvpStageMultiplierStatic(stAfterOpp.oDefStg.getOrElse(oIdx) { 0 })).roundToInt())
                val tUE = stAfterOpp.uE.toMutableList(); tUE[uIdx] = (tUE[uIdx] - mCost).coerceAtLeast(0)
                val tOHp = stAfterOpp.oHp.toMutableList()
                val tOE = stAfterOpp.oE.toMutableList()
                var tOSh = stAfterOpp.oSh
                var tOIdx = oIdx
                if (tOSh > 0 && dmg >= 38) {
                    tOSh = (tOSh - 1).coerceIn(0, 2); tOHp[oIdx] = (tOHp[oIdx] - 1).coerceAtLeast(1)
                } else {
                    tOHp[oIdx] = (tOHp[oIdx] - dmg).coerceAtLeast(0)
                    if (tOHp[oIdx] <= 0) {
                        tOE[oIdx] = 0
                        tOIdx = (0 until min(3, oppRoster.size)).firstOrNull { it != oIdx && tOHp[it] > 0 } ?: oIdx
                    }
                }
                cands.add(stAfterOpp.copy(oIdx = tOIdx, oHp = tOHp, uE = tUE, oE = tOE, oSh = tOSh) to "Throw $mv")
            }
        }
        if (stAfterOpp.uSwSec <= 0 && uAlive.size >= 2) {
            if (searchDepth >= 4) {
                val rankedPivots: List<Int> = uAlive
                    .filter { it != uIdx }
                    .sortedByDescending {
                        calculateMatchupRatingStatic(myRoster[it], oppRoster[oIdx], stAfterOpp.uSh, stAfterOpp.oSh, league)
                    }
                    .take(2)
                for (pBi in rankedPivots) {
                    val uA = stAfterOpp.uAtkStg.toMutableList(); val uD = stAfterOpp.uDefStg.toMutableList()
                    if (uIdx < uA.size) uA[uIdx] = 0; if (uIdx < uD.size) uD[uIdx] = 0
                    cands.add(stAfterOpp.copy(uIdx = pBi, uSwSec = 45, uAtkStg = uA, uDefStg = uD) to "Pivot -> ${myRoster[pBi]}")
                }
            } else {
                val bestBi = uAlive.filter { it != uIdx }.maxByOrNull {
                    calculateMatchupRatingStatic(myRoster[it], oppRoster[oIdx], stAfterOpp.uSh, stAfterOpp.oSh, league)
                }
                if (bestBi != null) {
                    val uA = stAfterOpp.uAtkStg.toMutableList(); val uD = stAfterOpp.uDefStg.toMutableList()
                    if (uIdx < uA.size) uA[uIdx] = 0; if (uIdx < uD.size) uD[uIdx] = 0
                    cands.add(stAfterOpp.copy(uIdx = bestBi, uSwSec = 45, uAtkStg = uA, uDefStg = uD) to "Pivot -> ${myRoster[bestBi]}")
                }
            }
        }

        var bestV = -1.0
        var bestD = cands.first().second
        val candCap = if (searchDepth >= 4) 4 else 3
        for ((cst, cdesc) in cands.take(candCap)) {
            val evalSt = if (searchDepth >= 4) {
                rolloutSingleScenarioOneTurnKt(
                    myRoster = myRoster,
                    uSpecs = uSpecs,
                    oppRoster = oppRoster,
                    oSpecs = oSpecs,
                    league = league,
                    startState = cst,
                    maxTurns = 6,
                    policyMode = "aggressive_shield",
                    sampleEveryTurns = 6,
                    myTeamSlots = myTeamSlots,
                    oppObservedMoves = oppObservedMoves
                ).endState
            } else cst
            val ev = evalLeafEnsemble(evalSt, oppRoster, oSpecs, followHorizon).first
            if (ev > bestV) { bestV = ev; bestD = cdesc }
        }
        return bestV to bestD
    }

    data class ScenTreeResKt(
        val expected: Double,
        val lo: Double,
        val hi: Double,
        val oppDesc: String,
        val userDesc: String,
        val unrevealedPriorThreat: String? = null
    )
    fun evalScenarioTree(oppRoster: List<String>, oSpecs: List<CoachCombatantSpecKt>, isPriorScenario: Boolean): ScenTreeResKt {
        val baseSt = normalizeCompactStateForWhatIfKt(branchState)
        val uAlive: List<Int> = (0..2).filter { it < myRoster.size && baseSt.uHp.getOrElse(it) { 0 } > 0 }
        val oAlive: List<Int> = (0..2).filter { it < oppRoster.size && baseSt.oHp.getOrElse(it) { 0 } > 0 }
        if (uAlive.isEmpty()) return ScenTreeResKt(0.02, 0.02, 0.02, "Fainted", "")
        if (oAlive.isEmpty()) return ScenTreeResKt(0.98, 0.98, 0.98, "Opp KO", "")

        val curU = myRoster.getOrElse(baseSt.uIdx) { myRoster.first() }
        val curO = oppRoster.getOrElse(baseSt.oIdx) { oppRoster.first() }
        val curBr = calculateMatchupRatingStatic(curU, curO, baseSt.uSh, baseSt.oSh, league)

        val stayAdv = rolloutSingleScenarioOneTurnKt(myRoster, uSpecs, oppRoster, oSpecs, league, baseSt, 10, "aggressive_shield", 10, myTeamSlots, oppObservedMoves)
        val (d2StayV, d2StayD) = if (searchDepth >= 2) evalDepth2UserNode(stayAdv.endState, oppRoster, oSpecs) else (stayAdv.endProb to "")
        data class OppBrKt(val v: Double, val w: Double, val desc: String, val follow: String, val unrevealedThreat: String? = null)
        val oppBranches: MutableList<OppBrKt> = mutableListOf(
            OppBrKt(
                v = d2StayV,
                w = 1.0,
                desc = "Opp stays",
                follow = d2StayD,
                unrevealedThreat = if (isPriorScenario && baseSt.oIdx >= revealedOppCount && baseSt.oIdx < oppRoster.size && curBr <= 440) {
                    oppRoster[baseSt.oIdx]
                } else null
            )
        )

        if ((allowCounterSwapAtRoot || baseSt.oSwSec <= 0) && baseSt.oSwSec <= 0 && oAlive.size >= 2) {
            var bestCounterOi = -1
            var worstBr = curBr
            for (oi in oAlive) {
                if (oi == baseSt.oIdx) continue
                val cBr = calculateMatchupRatingStatic(curU, oppRoster[oi], baseSt.uSh, baseSt.oSh, league)
                if (cBr <= curBr - 65 && cBr < worstBr) { worstBr = cBr; bestCounterOi = oi }
            }
            if (bestCounterOi >= 0) {
                val oA = baseSt.oAtkStg.toMutableList(); val oD = baseSt.oDefStg.toMutableList()
                if (baseSt.oIdx < oA.size) oA[baseSt.oIdx] = 0; if (baseSt.oIdx < oD.size) oD[baseSt.oIdx] = 0
                val cSw = baseSt.copy(oIdx = bestCounterOi, oSwSec = 45, oAtkStg = oA, oDefStg = oD)
                val advSw = rolloutSingleScenarioOneTurnKt(myRoster, uSpecs, oppRoster, oSpecs, league, cSw, 8, "aggressive_shield", 8, myTeamSlots, oppObservedMoves)
                val (d2SwV, d2SwD) = if (searchDepth >= 2) evalDepth2UserNode(advSw.endState, oppRoster, oSpecs) else (advSw.endProb to "")
                val isUnrevealedCounter = isPriorScenario && bestCounterOi >= revealedOppCount
                val counterMon = oppRoster[bestCounterOi]
                oppBranches.add(
                    OppBrKt(
                        v = d2SwV,
                        w = 2.2,
                        desc = if (isUnrevealedCounter) {
                            "Risks potential ${shortPokeCoachNameKt(counterMon)} backline"
                        } else {
                            "Opp swaps -> ${shortPokeCoachNameKt(counterMon)}"
                        },
                        follow = if (isUnrevealedCounter) "" else d2SwD,
                        unrevealedThreat = if (isUnrevealedCounter) counterMon else null
                    )
                )
            }
        }
        var minVal = oppBranches[0].v
        var worstBr = oppBranches[0]
        var pSum = 0.0; var wTot = 0.0
        for (ob in oppBranches) {
            if (ob.v < minVal) { minVal = ob.v; worstBr = ob }
            pSum += ob.w * ob.v; wTot += ob.w
        }
        val expected = (alpha * minVal + (1.0 - alpha) * (pSum / wTot.coerceAtLeast(0.01))).coerceIn(0.02, 0.98)
        val fullSpread = evalLeafEnsemble(baseSt, oppRoster, oSpecs, 48)
        return ScenTreeResKt(
            expected = (expected * 10000.0).roundToInt() / 10000.0,
            lo = (min(expected, fullSpread.second) * 10000.0).roundToInt() / 10000.0,
            hi = (max(expected, fullSpread.third) * 10000.0).roundToInt() / 10000.0,
            oppDesc = worstBr.desc,
            userDesc = worstBr.follow,
            unrevealedPriorThreat = worstBr.unrevealedThreat
        )
    }

    val hindRes = evalScenarioTree(actualRoster, oActualSpecs, isPriorScenario = false)
    var wSum = 0.0
    val distVals: MutableList<Pair<Double, Double>> = mutableListOf()
    var topScenRes = hindRes
    var topWt = -1.0
    val priorThreatWeights: MutableMap<String, Pair<String, Double>> = mutableMapOf()
    for (sc in scenarios) {
        val res = if (sc.isActualHindsight) hindRes else evalScenarioTree(sc.oppRoster, sc.oSpecs, isPriorScenario = true)
        wSum += sc.weight * res.expected
        distVals.add(res.lo to sc.weight * 0.5)
        distVals.add(res.hi to sc.weight * 0.5)
        if (sc.weight > topWt) { topWt = sc.weight; topScenRes = res }
        val uThreat = res.unrevealedPriorThreat
        if (!sc.isActualHindsight && !uThreat.isNullOrBlank()) {
            val tKey = coachCleanSpeciesKeyKt(uThreat)
            val prev = priorThreatWeights[tKey]
            priorThreatWeights[tKey] = (prev?.first ?: uThreat) to ((prev?.second ?: 0.0) + sc.weight)
        }
    }
    var priorRiskSpecies: String? = null
    var priorRiskWeightPct: Int? = null
    if (revealedOppCount < 3 && priorThreatWeights.isNotEmpty()) {
        val bestThreat = priorThreatWeights.values.maxByOrNull { it.second }
        if (bestThreat != null && bestThreat.second >= 0.15) {
            priorRiskSpecies = bestThreat.first
            priorRiskWeightPct = (bestThreat.second * 100.0).roundToInt()
        }
    }
    distVals.sortBy { it.first }
    var cum = 0.0
    var p15Opt: Double? = null
    var p85Opt: Double? = null
    for ((v, wt) in distVals) {
        cum += wt
        if (p15Opt == null && cum >= 0.15) p15Opt = v
        if (p85Opt == null && cum >= 0.85) p85Opt = v
    }
    val p15 = p15Opt ?: distVals.firstOrNull()?.first ?: wSum
    val p85 = p85Opt ?: distVals.lastOrNull()?.first ?: wSum
    val wFog = ((wSum.coerceIn(0.02, 0.98)) * 10000.0).roundToInt() / 10000.0
    val wFogLow = ((min(wFog, p15)) * 1000.0).roundToInt() / 1000.0
    val wFogHigh = ((max(wFog, p85)) * 1000.0).roundToInt() / 1000.0
    val pvParts = listOf(topScenRes.oppDesc, topScenRes.userDesc).filter { it.isNotBlank() }.joinToString(" -> ")
    val pvSummary = "PV: ${pvParts.ifEmpty { "Hold tempo" }} (${(wFog * 100).roundToInt()}% [${(wFogLow * 100).roundToInt()}-${(wFogHigh * 100).roundToInt()}%])"
    return CoachExpectiminimaxResultKt(
        wFog = wFog,
        wFogLow = wFogLow,
        wFogHigh = wFogHigh,
        wHind = hindRes.expected,
        pvSummary = pvSummary,
        searchDepth = searchDepth,
        priorRiskSpecies = priorRiskSpecies,
        priorRiskWeightPct = priorRiskWeightPct
    )
}

internal fun OverlayService.Companion.evaluateCounterfactualWhatIfBranchesStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    preState: MidBattleCompactState,
    revealedOppCount: Int = 3,
    contextKind: String = "CUSTOM",
    incomingOppMoveName: String? = null,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null,
    chosenSwapIdx: Int? = null,
    actualWAfterFog: Double? = null,
    allowTimingLeakSplit: Boolean = false,
    chosenUserMoveName: String? = null,
    isPostFaintSendIn: Boolean = false,
    searchDepth: Int = 3
): List<OverlayService.WhatIfBranchOptionKt> {
    val normLeague = normalizeLeagueKeyStatic(league)
    val fallbackMons: List<String> = getTopMetaPoolForLeagueStatic(normLeague).take(3)
    val myLead = myTeam.getOrNull(0)?.trim().orEmpty().ifBlank { fallbackMons.getOrElse(0) { "Azumarill" } }
    val mySwap = myTeam.getOrNull(1)?.trim().orEmpty().ifBlank { myLead }
    val myClose = myTeam.getOrNull(2)?.trim().orEmpty().ifBlank { mySwap }
    val myRoster: List<String> = listOf(myLead, mySwap, myClose).filter { it.isNotEmpty() }

    val rawOpp: List<String> = oppTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
    val metaPriors: List<String> = resolveBlendedCoachMetaPriorsKt(normLeague)
    val effRevOpp = revealedOppCount.coerceIn(1, 3)

    val normBase = normalizeCompactStateForWhatIfKt(preState)
    var normUIdx = normBase.uIdx.coerceIn(0, (myRoster.size - 1).coerceAtLeast(0))
    val oppRosterSizeHint = max(rawOpp.size, 3)
    var normOIdx = normBase.oIdx.coerceIn(0, oppRosterSizeHint - 1)
    val normUHp = normBase.uHp.toMutableList()
    val normOHp = normBase.oHp.toMutableList()
    val wasPreFaintActive = normUHp.getOrElse(normUIdx) { 100 } <= 0
    val isFaintSendIn = isPostFaintSendIn || (contextKind == "SWAP" && wasPreFaintActive)
    if (normUHp[normUIdx] <= 0) {
        val aliveU = myRoster.indices.firstOrNull { normUHp.getOrElse(it) { 0 } > 0 }
        if (aliveU != null) normUIdx = aliveU else normUHp[normUIdx] = 25
    }
    if (normOHp[normOIdx] <= 0) {
        val aliveO = (0 until oppRosterSizeHint).firstOrNull { normOHp.getOrElse(it) { 0 } > 0 }
        if (aliveO != null) normOIdx = aliveO else normOHp[normOIdx] = 25
    }
    val rawBaseSt = normBase.copy(uIdx = normUIdx, oIdx = normOIdx, uHp = normUHp, oHp = normOHp)

    fun findUSlot(sp: String): TeamMember? =
        myTeamSlots?.find { it.name.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.name) == coachCleanSpeciesKeyKt(sp) }
    fun findOObs(sp: String): OpponentObservedMoves? =
        oppObservedMoves?.find { it.species.equals(sp, ignoreCase = true) || coachCleanSpeciesKeyKt(it.species) == coachCleanSpeciesKeyKt(sp) }

    val effDepth = searchDepth.coerceIn(1, 4)
    val (actualRoster, scenarios) = buildWeightedOppEnsembleScenariosKt(
        oppActualRoster = rawOpp,
        revealedOppCount = effRevOpp,
        league = normLeague,
        metaPriors = metaPriors,
        oppObservedMoves = oppObservedMoves,
        maxScenarios = if (effDepth >= 4) 6 else if (effDepth == 3) 4 else 3
    )
    val oppRoster = actualRoster
    val uIdx = rawBaseSt.uIdx
    val oIdx = rawBaseSt.oIdx.coerceIn(0, (oppRoster.size - 1).coerceAtLeast(0))
    val uMon = myRoster.getOrElse(uIdx) { myLead }
    val oMon = oppRoster.getOrElse(oIdx) { oppRoster.first() }

    val uSpecs: List<CoachCombatantSpecKt> = myRoster.map { resolveCoachCombatantSpecStatic(it, normLeague, slotOverride = findUSlot(it)) }
    val uSlot = findUSlot(uMon)
    val uSpec = uSpecs.getOrElse(uIdx) { uSpecs.first() }
    val oObs = findOObs(oMon)
    val oSpec = resolveCoachCombatantSpecStatic(oMon, normLeague, oppObserved = oObs)
    val validChosenUserMv = chosenUserMoveName?.trim()?.takeIf {
        it.isNotEmpty() && !it.equals("Charged Attack", ignoreCase = true) && !it.equals("Charged Move", ignoreCase = true)
    }
    val chosenUserMvMinE = if (contextKind == "CHARGED_THROW" && validChosenUserMv != null) {
        resolveChargedMoveStatsStatic(validChosenUserMv, uSpec.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
    } else 0
    val minUserThrowEnergy = max(uSpec.cheapestChargedEnergy, chosenUserMvMinE)
    val baseSt = when {
        contextKind == "SWAP" && chosenSwapIdx != -1 -> rawBaseSt.copy(uSwSec = 0)
        contextKind == "CHARGED_THROW" && rawBaseSt.uE[uIdx] < minUserThrowEnergy -> {
            val patchedUE = rawBaseSt.uE.toMutableList()
            patchedUE[uIdx] = minUserThrowEnergy
            rawBaseSt.copy(uE = patchedUE)
        }
        else -> rawBaseSt
    }

    fun evalDeep(st: MidBattleCompactState, allowCounterSwapAtRoot: Boolean): CoachExpectiminimaxResultKt =
        evaluateBranchExpectiminimaxKt(
            myRoster = myRoster,
            uSpecs = uSpecs,
            actualRoster = oppRoster,
            scenarios = scenarios,
            league = normLeague,
            branchState = st,
            searchDepth = effDepth,
            allowCounterSwapAtRoot = allowCounterSwapAtRoot,
            revealedOppCount = effRevOpp,
            myTeamSlots = myTeamSlots,
            oppObservedMoves = oppObservedMoves
        )

    fun pickBestAliveSlot(hpList: List<Int>, excludeIdx: Int, targetOpp: String, uSh: Int, oSh: Int): Int {
        val alive: List<Int> = (0 until min(3, myRoster.size)).filter { it != excludeIdx && hpList.getOrElse(it) { 0 } > 0 }
        if (alive.isEmpty()) return excludeIdx
        return alive.maxByOrNull { calculateMatchupRatingStatic(myRoster[it], targetOpp, uSh, oSh, normLeague) } ?: alive.first()
    }

    val raw: MutableList<OverlayService.WhatIfBranchOptionKt> = mutableListOf()
    val hasIncoming = !isFaintSendIn && (
        contextKind == "SHIELD" ||
            contextKind == "NO_SHIELD" ||
            !incomingOppMoveName.isNullOrBlank() ||
            (contextKind == "CUSTOM" && baseSt.oE[oIdx] >= oSpec.cheapestChargedEnergy)
        )

    if (hasIncoming && baseSt.oHp[oIdx] > 0 && baseSt.uHp[uIdx] > 0) {
        val oppCandidates: List<String> = (oObs?.chargedMoves.orEmpty() + listOf(oSpec.meta.chargedMove1, oSpec.meta.chargedMove2, oSpec.meta.chargedMove3))
            .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val maxAffordableE = max(oSpec.cheapestChargedEnergy, baseSt.oE[oIdx])
        val affordableCandidates: List<String> = oppCandidates.filter {
            resolveChargedMoveStatsStatic(it, oSpec.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100) <= maxAffordableE
        }.ifEmpty { oppCandidates }
        val chosenIncoming = incomingOppMoveName?.takeIf { it.isNotBlank() }
            ?: affordableCandidates.maxByOrNull { calculateChargedMoveDamagePctStatic(oSpec.meta, uSpec.meta, it, oSpec.isShadow, uSpec.isShadow) }
            ?: "Charged Attack"
        val moveStats = resolveChargedMoveStatsStatic(chosenIncoming, oSpec.meta.types.firstOrNull() ?: "normal")
        val moveCost = moveStats.energyCost.coerceIn(35, 100)
        val dmgPct = ((calculateChargedMoveDamagePctStatic(oSpec.meta, uSpec.meta, chosenIncoming, oSpec.isShadow, uSpec.isShadow).toDouble() *
            getPvpStageMultiplierStatic(baseSt.oAtkStg.getOrElse(oIdx) { 0 })) /
            getPvpStageMultiplierStatic(baseSt.uDefStg.getOrElse(uIdx) { 0 })).roundToInt().coerceAtLeast(1)

        var shieldWFog: Double? = null
        if (baseSt.uSh > 0) {
            val shUHp = baseSt.uHp.toMutableList(); shUHp[uIdx] = (shUHp[uIdx] - 1).coerceAtLeast(1)
            val shOE = baseSt.oE.toMutableList(); shOE[oIdx] = (shOE[oIdx] - moveCost).coerceAtLeast(0)
            val shOA = baseSt.oAtkStg.toIntArray(); val shOD = baseSt.oDefStg.toIntArray()
            val shUA = baseSt.uAtkStg.toIntArray(); val shUD = baseSt.uDefStg.toIntArray()
            applyMoveBuffStagesForCoachKt(chosenIncoming, true, shOA, shOD, oIdx, shUA, shUD, uIdx)
            val shSt = baseSt.copy(uSh = (baseSt.uSh - 1).coerceIn(0, 2), uHp = shUHp, oE = shOE,
                oAtkStg = shOA.toList(), oDefStg = shOD.toList(), uAtkStg = shUA.toList(), uDefStg = shUD.toList())
            val res = evalDeep(shSt, false)
            shieldWFog = res.wFog
            raw.add(
                OverlayService.WhatIfBranchOptionKt(
                    id = "branch_shield",
                    actionKind = "SHIELD",
                    label = "🛡️ Shield $chosenIncoming",
                    detail = "Preserve ${shortPokeCoachNameKt(uMon)} (${shUHp[uIdx]}% HP, ${shSt.uSh}S left)",
                    pvSummary = res.pvSummary,
                    priorRiskSpecies = res.priorRiskSpecies,
                    priorRiskWeightPct = res.priorRiskWeightPct,
                    isActualChoice = contextKind == "SHIELD",
                    wFog = res.wFog,
                    wHind = res.wHind,
                    wFogLow = res.wFogLow,
                    wFogHigh = res.wFogHigh,
                    searchDepth = res.searchDepth,
                    resultingState = shSt
                )
            )
        }

        val noShUHp = baseSt.uHp.toMutableList(); val noShUE = baseSt.uE.toMutableList(); val noShOE = baseSt.oE.toMutableList()
        noShOE[oIdx] = (noShOE[oIdx] - moveCost).coerceAtLeast(0)
        noShUHp[uIdx] = (noShUHp[uIdx] - dmgPct).coerceAtLeast(0)
        val nOA = baseSt.oAtkStg.toIntArray(); val nOD = baseSt.oDefStg.toIntArray()
        val nUA = baseSt.uAtkStg.toIntArray(); val nUD = baseSt.uDefStg.toIntArray()
        applyMoveBuffStagesForCoachKt(chosenIncoming, false, nOA, nOD, oIdx, nUA, nUD, uIdx)
        var noShUIdx = uIdx
        if (noShUHp[uIdx] <= 0) {
            noShUE[uIdx] = 0; nUA[uIdx] = 0; nUD[uIdx] = 0
            noShUIdx = pickBestAliveSlot(noShUHp, uIdx, oMon, baseSt.uSh, baseSt.oSh)
        }
        val noShSt = baseSt.copy(uIdx = noShUIdx, uHp = noShUHp, uE = noShUE, oE = noShOE,
            oAtkStg = nOA.toList(), oDefStg = nOD.toList(), uAtkStg = nUA.toList(), uDefStg = nUD.toList())
        val nRes = evalDeep(noShSt, false)
        raw.add(
            OverlayService.WhatIfBranchOptionKt(
                id = "branch_noshield",
                actionKind = "NO_SHIELD",
                label = "💥 Tank $chosenIncoming (${baseSt.uSh}S saved)",
                detail = if (noShUHp[uIdx] <= 0) "${shortPokeCoachNameKt(uMon)} faints -> ${shortPokeCoachNameKt(myRoster[noShUIdx])}" else "${shortPokeCoachNameKt(uMon)} drops to ${noShUHp[uIdx]}% HP",
                pvSummary = nRes.pvSummary,
                priorRiskSpecies = nRes.priorRiskSpecies,
                priorRiskWeightPct = nRes.priorRiskWeightPct,
                isActualChoice = contextKind == "NO_SHIELD",
                wFog = nRes.wFog,
                wHind = nRes.wHind,
                wFogLow = nRes.wFogLow,
                wFogHigh = nRes.wFogHigh,
                searchDepth = nRes.searchDepth,
                resultingState = noShSt
            )
        )

        val bestNonCatchWFog = max(shieldWFog ?: 0.0, nRes.wFog)
        if (baseSt.uSwSec <= 0 && myRoster.size >= 2 && bestNonCatchWFog < 0.88) {
            for (bi in myRoster.indices) {
                if (bi == uIdx || baseSt.uHp.getOrElse(bi) { 0 } <= 0 || coachCleanSpeciesKeyKt(myRoster[bi]) == coachCleanSpeciesKeyKt(uMon)) continue
                val catchSpec = resolveCoachCombatantSpecStatic(myRoster[bi], normLeague, slotOverride = findUSlot(myRoster[bi]))
                val cDmg = ((calculateChargedMoveDamagePctStatic(oSpec.meta, catchSpec.meta, chosenIncoming, oSpec.isShadow, catchSpec.isShadow).toDouble() *
                    getPvpStageMultiplierStatic(baseSt.oAtkStg.getOrElse(oIdx) { 0 })) /
                    getPvpStageMultiplierStatic(baseSt.uDefStg.getOrElse(bi) { 0 })).roundToInt().coerceAtLeast(1)
                val cHp = baseSt.uHp.toMutableList(); val cUE = baseSt.uE.toMutableList(); val cOE = baseSt.oE.toMutableList()
                cHp[bi] = (cHp[bi] - cDmg).coerceAtLeast(0); cOE[oIdx] = (cOE[oIdx] - moveCost).coerceAtLeast(0)
                val cUA = baseSt.uAtkStg.toIntArray(); val cUD = baseSt.uDefStg.toIntArray()
                val cOA = baseSt.oAtkStg.toIntArray(); val cOD = baseSt.oDefStg.toIntArray()
                cUA[uIdx] = 0; cUD[uIdx] = 0
                applyMoveBuffStagesForCoachKt(chosenIncoming, false, cOA, cOD, oIdx, cUA, cUD, bi)
                val nextU = if (cHp[bi] > 0) bi else {
                    cUE[bi] = 0; cUA[bi] = 0; cUD[bi] = 0
                    if (cHp[uIdx] > 0) uIdx else pickBestAliveSlot(cHp, bi, oMon, baseSt.uSh, baseSt.oSh)
                }
                val cSt = baseSt.copy(uIdx = nextU, uHp = cHp, uE = cUE, oE = cOE, uSwSec = 45,
                    uAtkStg = cUA.toList(), uDefStg = cUD.toList(), oAtkStg = cOA.toList(), oDefStg = cOD.toList())
                val cRes = evalDeep(cSt, true)
                if ((cRes.wFog - bestNonCatchWFog) < 0.05) continue
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_catch_$bi",
                        actionKind = "CATCH_ON_SLOT",
                        label = "🪤 Catch $chosenIncoming on ${myRoster[bi]}",
                        detail = if (cHp[bi] > 0) "${shortPokeCoachNameKt(myRoster[bi])} takes -$cDmg% -> ${cHp[bi]}% HP" else "Sac-catch on ${shortPokeCoachNameKt(myRoster[bi])}",
                        pvSummary = cRes.pvSummary,
                        priorRiskSpecies = cRes.priorRiskSpecies,
                        priorRiskWeightPct = cRes.priorRiskWeightPct,
                        isActualChoice = false,
                        wFog = cRes.wFog,
                        wHind = cRes.wHind,
                        wFogLow = cRes.wFogLow,
                        wFogHigh = cRes.wFogHigh,
                        searchDepth = cRes.searchDepth,
                        resultingState = cSt
                    )
                )
            }
        }
    }

    val isIncomingCutsceneLock = contextKind == "SHIELD" || contextKind == "NO_SHIELD"
    if (!isIncomingCutsceneLock && !isFaintSendIn && baseSt.uHp[uIdx] > 0 && baseSt.oHp[oIdx] > 0) {
        val rawUMoves = listOfNotNull(uSlot?.chargedMove1, uSlot?.chargedMove2, uSpec.meta.chargedMove1, uSpec.meta.chargedMove2)
            .map { it.trim() }.filter { it.isNotEmpty() }.distinct().toMutableList()
        if (validChosenUserMv != null && rawUMoves.none { it.equals(validChosenUserMv, ignoreCase = true) }) {
            rawUMoves.add(0, validChosenUserMv)
        }
        val uMoves: List<String> = rawUMoves.take(2)
        val affordableUMoves: List<String> = uMoves.filter { mv ->
            val mCostCheck = resolveChargedMoveStatsStatic(mv, uSpec.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
            baseSt.uE[uIdx] >= mCostCheck
        }
        val matchedThrowIdx = if (validChosenUserMv != null) {
            affordableUMoves.indexOfFirst { it.equals(validChosenUserMv, ignoreCase = true) }.takeIf { it >= 0 } ?: 0
        } else 0
        var tIdx = 0
        for (mv in affordableUMoves) {
            val mStats = resolveChargedMoveStatsStatic(mv, uSpec.meta.types.firstOrNull() ?: "normal")
            val mCost = mStats.energyCost.coerceIn(35, 100)
            val isActualThrow = tIdx == matchedThrowIdx
            val dmgPct = ((calculateChargedMoveDamagePctStatic(uSpec.meta, oSpec.meta, mv, uSpec.isShadow, oSpec.isShadow).toDouble() *
                getPvpStageMultiplierStatic(baseSt.uAtkStg.getOrElse(uIdx) { 0 })) /
                getPvpStageMultiplierStatic(baseSt.oDefStg.getOrElse(oIdx) { 0 })).roundToInt().coerceAtLeast(1)
            val baseUE = baseSt.uE.toMutableList(); baseUE[uIdx] = (baseUE[uIdx] - mCost).coerceAtLeast(0)

            val shSt: MidBattleCompactState
            val shRes: CoachExpectiminimaxResultKt
            val respDesc: String
            if (baseSt.oSh <= 0) {
                val tkOHp = baseSt.oHp.toMutableList(); val tkOE = baseSt.oE.toMutableList()
                val tkUA = baseSt.uAtkStg.toIntArray(); val tkUD = baseSt.uDefStg.toIntArray()
                val tkOA = baseSt.oAtkStg.toIntArray(); val tkOD = baseSt.oDefStg.toIntArray()
                applyMoveBuffStagesForCoachKt(mv, false, tkUA, tkUD, uIdx, tkOA, tkOD, oIdx)
                tkOHp[oIdx] = (tkOHp[oIdx] - dmgPct).coerceAtLeast(0)
                var nextOIdx = oIdx
                if (tkOHp[oIdx] <= 0) {
                    tkOE[oIdx] = 0; tkOA[oIdx] = 0; tkOD[oIdx] = 0
                    nextOIdx = (0 until min(3, oppRoster.size)).firstOrNull { it != oIdx && tkOHp[it] > 0 } ?: oIdx
                }
                shSt = baseSt.copy(oIdx = nextOIdx, oHp = tkOHp, uE = baseUE, oE = tkOE,
                    uAtkStg = tkUA.toList(), uDefStg = tkUD.toList(), oAtkStg = tkOA.toList(), oDefStg = tkOD.toList())
                shRes = evalDeep(shSt, false)
                respDesc = "Unshielded (-$dmgPct% dmg)"
            } else {
                val shOHp = baseSt.oHp.toMutableList(); shOHp[oIdx] = (shOHp[oIdx] - 1).coerceAtLeast(1)
                val sUA = baseSt.uAtkStg.toIntArray(); val sUD = baseSt.uDefStg.toIntArray()
                val sOA = baseSt.oAtkStg.toIntArray(); val sOD = baseSt.oDefStg.toIntArray()
                applyMoveBuffStagesForCoachKt(mv, true, sUA, sUD, uIdx, sOA, sOD, oIdx)
                val shCand = baseSt.copy(oSh = (baseSt.oSh - 1).coerceIn(0, 2), oHp = shOHp, uE = baseUE,
                    uAtkStg = sUA.toList(), uDefStg = sUD.toList(), oAtkStg = sOA.toList(), oDefStg = sOD.toList())

                val tkOHp = baseSt.oHp.toMutableList(); val tkOE = baseSt.oE.toMutableList()
                val tUA = baseSt.uAtkStg.toIntArray(); val tUD = baseSt.uDefStg.toIntArray()
                val tOA = baseSt.oAtkStg.toIntArray(); val tOD = baseSt.oDefStg.toIntArray()
                applyMoveBuffStagesForCoachKt(mv, false, tUA, tUD, uIdx, tOA, tOD, oIdx)
                tkOHp[oIdx] = (tkOHp[oIdx] - dmgPct).coerceAtLeast(0)
                var nextOIdx = oIdx
                if (tkOHp[oIdx] <= 0) {
                    tkOE[oIdx] = 0; tOA[oIdx] = 0; tOD[oIdx] = 0
                    nextOIdx = (0 until min(3, oppRoster.size)).firstOrNull { it != oIdx && tkOHp[it] > 0 } ?: oIdx
                }
                val tkCand = baseSt.copy(oIdx = nextOIdx, oHp = tkOHp, uE = baseUE, oE = tkOE,
                    uAtkStg = tUA.toList(), uDefStg = tUD.toList(), oAtkStg = tOA.toList(), oDefStg = tOD.toList())

                val rSh = evalDeep(shCand, false)
                val rTk = evalDeep(tkCand, false)
                val pOppSh = estimateOppShieldProbCoachKt(dmgPct.toDouble(), baseSt.oHp[oIdx].toDouble(), baseSt.oSh, uMoves.size >= 2 && mCost <= 40 && dmgPct < 48, baseSt.oE[oIdx] >= oSpec.cheapestChargedEnergy)
                val oppSh = (rSh.wFog <= rTk.wFog) || (pOppSh >= 0.72)
                if (oppSh) {
                    shSt = shCand; shRes = rSh; respDesc = "Opp shields (~${(pOppSh * 100).roundToInt()}% prob, ${shCand.oSh}S left)"
                } else {
                    shSt = tkCand; shRes = rTk; respDesc = "Lands unshielded (-$dmgPct%)"
                }
            }

            if (contextKind == "CHARGED_THROW" && allowTimingLeakSplit && isActualThrow && uSpec.fastTurns != oSpec.fastTurns && oSpec.fastTurns > 1) {
                val optSeq: List<Int> = getOptimalThrowTapSequenceStatic(uSpec.fastTurns, oSpec.fastTurns, 0, 2)
                val optLbl = if (optSeq.size >= 2) "#${optSeq[0]}/#${optSeq[1]}" else "#${optSeq.firstOrNull() ?: 2}"
                val leakOSt = shSt.copy(
                    oE = shSt.oE.toMutableList().also { arr ->
                        if (shSt.oHp.getOrElse(shSt.oIdx) { 0 } > 0) arr[shSt.oIdx] = (arr[shSt.oIdx] + oSpec.fastEnergy).coerceIn(0, 100)
                    },
                    uHp = shSt.uHp.toMutableList().also { arr ->
                        if (arr.getOrElse(shSt.uIdx) { 0 } > 0) arr[shSt.uIdx] = (arr[shSt.uIdx] - estimateCoachFastDmgPctStatic(oSpec, uSpec)).coerceAtLeast(1)
                    }
                )
                val lkRes = evalDeep(leakOSt, false)
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_opt_timing",
                        actionKind = "OPTIMAL_TIMING",
                        label = "⏱️ Optimal Tap ($optLbl) -> $mv",
                        detail = "Deny free opp ${oSpec.fastMoveName} • $respDesc",
                        pvSummary = shRes.pvSummary,
                        priorRiskSpecies = shRes.priorRiskSpecies,
                        priorRiskWeightPct = shRes.priorRiskWeightPct,
                        isActualChoice = false,
                        wFog = shRes.wFog,
                        wHind = shRes.wHind,
                        wFogLow = shRes.wFogLow,
                        wFogHigh = shRes.wFogHigh,
                        searchDepth = shRes.searchDepth,
                        resultingState = shSt
                    )
                )
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_throw_$tIdx",
                        actionKind = if (tIdx == 0) "THROW_MOVE_1" else "THROW_MOVE_2",
                        label = "▶ Off-Sync $mv (Leaked)",
                        detail = "Opp gains +${oSpec.fastEnergy}E free fast move",
                        pvSummary = lkRes.pvSummary,
                        priorRiskSpecies = lkRes.priorRiskSpecies,
                        priorRiskWeightPct = lkRes.priorRiskWeightPct,
                        isActualChoice = true,
                        wFog = lkRes.wFog,
                        wHind = lkRes.wHind,
                        wFogLow = lkRes.wFogLow,
                        wFogHigh = lkRes.wFogHigh,
                        searchDepth = lkRes.searchDepth,
                        resultingState = leakOSt
                    )
                )
            } else {
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_throw_$tIdx",
                        actionKind = if (tIdx == 0) "THROW_MOVE_1" else "THROW_MOVE_2",
                        label = "⚡ Throw $mv (${mCost}E)",
                        detail = respDesc,
                        pvSummary = shRes.pvSummary,
                        priorRiskSpecies = shRes.priorRiskSpecies,
                        priorRiskWeightPct = shRes.priorRiskWeightPct,
                        isActualChoice = contextKind == "CHARGED_THROW" && isActualThrow,
                        wFog = shRes.wFog,
                        wHind = shRes.wHind,
                        wFogLow = shRes.wFogLow,
                        wFogHigh = shRes.wFogHigh,
                        searchDepth = shRes.searchDepth,
                        resultingState = shSt
                    )
                )
            }
            tIdx++
        }

        val actualThrowBr = raw.firstOrNull { it.isActualChoice }
        val actualWinsMatch = actualThrowBr != null &&
            (0 until min(3, oppRoster.size)).all { oi -> actualThrowBr.resultingState.oHp.getOrElse(oi) { 0 } <= 0 }
        if (!actualWinsMatch) {
            val uFDmg = ((estimateCoachFastDmgPctDoubleStatic(uSpec, oSpec) * getPvpStageMultiplierStatic(baseSt.uAtkStg.getOrElse(uIdx) { 0 })) / getPvpStageMultiplierStatic(baseSt.oDefStg.getOrElse(oIdx) { 0 })).coerceAtLeast(0.7)
            val oFDmg = ((estimateCoachFastDmgPctDoubleStatic(oSpec, uSpec) * getPvpStageMultiplierStatic(baseSt.oAtkStg.getOrElse(oIdx) { 0 })) / getPvpStageMultiplierStatic(baseSt.uDefStg.getOrElse(uIdx) { 0 })).coerceAtLeast(0.7)
            val fastsToKoOpp = ceil(baseSt.oHp[oIdx].toDouble() / uFDmg).toInt()
            val fdOppFasts = (fastsToKoOpp * uSpec.fastTurns) / max(1, oSpec.fastTurns)
            val oMovesFarm: List<String> = (oObs?.chargedMoves.orEmpty() + listOf(oSpec.meta.chargedMove1, oSpec.meta.chargedMove2, oSpec.meta.chargedMove3))
                .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
            fun pickOppBestFarmHitKt(availE: Int): Pair<Int, Int> {
                var bestCost = oSpec.cheapestChargedEnergy
                var bestDmg = 0
                if (availE >= oSpec.cheapestChargedEnergy) {
                    for (cmNm in oMovesFarm) {
                        val cc = resolveChargedMoveStatsStatic(cmNm, oSpec.meta.types.firstOrNull() ?: "normal").energyCost.coerceIn(35, 100)
                        if (cc <= availE) {
                            val cd = ((calculateChargedMoveDamagePctStatic(oSpec.meta, uSpec.meta, cmNm, oSpec.isShadow, uSpec.isShadow).toDouble() *
                                getPvpStageMultiplierStatic(baseSt.oAtkStg.getOrElse(oIdx) { 0 })) /
                                getPvpStageMultiplierStatic(baseSt.uDefStg.getOrElse(uIdx) { 0 })).roundToInt()
                            if (cd > bestDmg) { bestDmg = cd; bestCost = cc }
                        }
                    }
                }
                return bestCost to bestDmg
            }
            val oppEAtFd = (baseSt.oE[oIdx] + max(0, fdOppFasts - 1) * oSpec.fastEnergy).coerceIn(0, 100)
            val (_, fdOppDmg) = pickOppBestFarmHitKt(oppEAtFd)
            var fdUHpStart = (baseSt.uHp[uIdx] - fdOppFasts * oFDmg).roundToInt()
            var fdUShStart = baseSt.uSh
            var canCleanFarmDown = fastsToKoOpp in 1..3 && fdUHpStart > 5
            if (canCleanFarmDown && fdOppDmg > 0) {
                if (fdUShStart <= 0 && (fdOppDmg >= fdUHpStart || fdOppDmg >= 35)) {
                    canCleanFarmDown = false
                } else if (fdUShStart > 0 && (fdOppDmg >= fdUHpStart || fdOppDmg >= 42)) {
                    fdUShStart = (fdUShStart - 1).coerceIn(0, 2)
                    fdUHpStart = (fdUHpStart - 1).coerceAtLeast(1)
                } else {
                    fdUHpStart = (fdUHpStart - fdOppDmg).coerceAtLeast(0)
                    if (fdUHpStart <= 5) canCleanFarmDown = false
                }
            }

            if (canCleanFarmDown) {
                val fdUHp = baseSt.uHp.toMutableList(); val fdUE = baseSt.uE.toMutableList()
                val fdOHp = baseSt.oHp.toMutableList(); val fdOE = baseSt.oE.toMutableList()
                val fdOA = baseSt.oAtkStg.toIntArray(); val fdOD = baseSt.oDefStg.toIntArray()
                fdUHp[uIdx] = fdUHpStart.coerceAtLeast(1)
                fdUE[uIdx] = (fdUE[uIdx] + fastsToKoOpp * uSpec.fastEnergy).coerceIn(0, 100)
                fdOHp[oIdx] = 0; fdOE[oIdx] = 0; fdOA[oIdx] = 0; fdOD[oIdx] = 0
                val fdOIdx = (0 until min(3, oppRoster.size)).firstOrNull { it != oIdx && fdOHp[it] > 0 } ?: oIdx
                val fdSt = baseSt.copy(oIdx = fdOIdx, uSh = fdUShStart, uHp = fdUHp, oHp = fdOHp, uE = fdUE, oE = fdOE, oAtkStg = fdOA.toList(), oDefStg = fdOD.toList())
                val fdRes = evalDeep(fdSt, false)
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_farm_down",
                        actionKind = "FARM_DOWN",
                        label = "🔋 Farm Down & Bank ${fdUE[uIdx]}E",
                        detail = "Save energy (${fastsToKoOpp}x ${uSpec.fastMoveName}) -> ${fdUHp[uIdx]}% HP",
                        pvSummary = fdRes.pvSummary,
                        priorRiskSpecies = fdRes.priorRiskSpecies,
                        priorRiskWeightPct = fdRes.priorRiskWeightPct,
                        isActualChoice = false,
                        wFog = fdRes.wFog,
                        wHind = fdRes.wHind,
                        wFogLow = fdRes.wFogLow,
                        wFogHigh = fdRes.wFogHigh,
                        searchDepth = fdRes.searchDepth,
                        resultingState = fdSt
                    )
                )
            } else if ((baseSt.uE[uIdx] + 2 * uSpec.fastEnergy) <= 100) {
                val dtTurns = 2 * uSpec.fastTurns
                val oppFasts = max(1, dtTurns / max(1, oSpec.fastTurns))
                val fUHp = baseSt.uHp.toMutableList(); val fOHp = baseSt.oHp.toMutableList()
                val fUE = baseSt.uE.toMutableList(); val fOE = baseSt.oE.toMutableList()
                val fUA = baseSt.uAtkStg.toIntArray(); val fUD = baseSt.uDefStg.toIntArray()
                val fOA = baseSt.oAtkStg.toIntArray(); val fOD = baseSt.oDefStg.toIntArray()
                fUHp[uIdx] = (fUHp[uIdx] - oppFasts * oFDmg).roundToInt().coerceAtLeast(0)
                fOHp[oIdx] = (fOHp[oIdx] - 2.0 * uFDmg).roundToInt().coerceAtLeast(0)
                fOE[oIdx] = (fOE[oIdx] + oppFasts * oSpec.fastEnergy).coerceIn(0, 100)
                var fUSh = baseSt.uSh
                val oppEAtOv = (baseSt.oE[oIdx] + max(0, oppFasts - 1) * oSpec.fastEnergy).coerceIn(0, 100)
                val (ovCost, ovDmg) = pickOppBestFarmHitKt(oppEAtOv)
                if (ovDmg > 0 && fUHp[uIdx] > 0) {
                    fOE[oIdx] = (fOE[oIdx] - ovCost).coerceAtLeast(0)
                    if (fUSh > 0 && (ovDmg >= fUHp[uIdx] || ovDmg >= 45)) {
                        fUSh = (fUSh - 1).coerceIn(0, 2)
                        fUHp[uIdx] = (fUHp[uIdx] - 1).coerceAtLeast(1)
                    } else {
                        fUHp[uIdx] = (fUHp[uIdx] - ovDmg).coerceAtLeast(0)
                    }
                }
                val fUIdx = if (fUHp[uIdx] > 0) {
                    fUE[uIdx] = (fUE[uIdx] + 2 * uSpec.fastEnergy).coerceIn(0, 100); uIdx
                } else {
                    fUE[uIdx] = 0; fUA[uIdx] = 0; fUD[uIdx] = 0
                    pickBestAliveSlot(fUHp, uIdx, oMon, fUSh, baseSt.oSh)
                }
                val fOIdx = if (fOHp[oIdx] > 0) {
                    oIdx
                } else {
                    fOE[oIdx] = 0; fOA[oIdx] = 0; fOD[oIdx] = 0
                    (0 until min(3, oppRoster.size)).firstOrNull { it != oIdx && fOHp[it] > 0 } ?: oIdx
                }
                val fSt = baseSt.copy(uIdx = fUIdx, oIdx = fOIdx, uSh = fUSh, uHp = fUHp, oHp = fOHp, uE = fUE, oE = fOE,
                    uAtkStg = fUA.toList(), uDefStg = fUD.toList(), oAtkStg = fOA.toList(), oDefStg = fOD.toList())
                val fRes = evalDeep(fSt, false)
                raw.add(
                    OverlayService.WhatIfBranchOptionKt(
                        id = "branch_farm2",
                        actionKind = "FARM_2_FAST",
                        label = "🔋 Overfarm +2 ${uSpec.fastMoveName}",
                        detail = "${shortPokeCoachNameKt(uMon)}: ${fUE[uIdx]}E/${fUHp[uIdx]}% HP • ${shortPokeCoachNameKt(oMon)}: ${fOE[oIdx]}E/${fOHp[oIdx]}% HP",
                        pvSummary = fRes.pvSummary,
                        priorRiskSpecies = fRes.priorRiskSpecies,
                        priorRiskWeightPct = fRes.priorRiskWeightPct,
                        isActualChoice = false,
                        wFog = fRes.wFog,
                        wHind = fRes.wHind,
                        wFogLow = fRes.wFogLow,
                        wFogHigh = fRes.wFogHigh,
                        searchDepth = fRes.searchDepth,
                        resultingState = fSt
                    )
                )
            }
        }
    }

    if (!isIncomingCutsceneLock && (isFaintSendIn || baseSt.uSwSec <= 0) && myRoster.size >= 2) {
        if (contextKind == "SWAP" && !isFaintSendIn) {
            val staySt = baseSt.copy(uSwSec = 0)
            val stRes = evalDeep(staySt, false)
            raw.add(
                OverlayService.WhatIfBranchOptionKt(
                    id = "branch_stay_in",
                    actionKind = "STAY_IN",
                    label = "⚖️ Stay in w/ $uMon",
                    detail = "Hold switch vs ${shortPokeCoachNameKt(oMon)}",
                    pvSummary = stRes.pvSummary,
                    priorRiskSpecies = stRes.priorRiskSpecies,
                    priorRiskWeightPct = stRes.priorRiskWeightPct,
                    isActualChoice = chosenSwapIdx == -1,
                    wFog = stRes.wFog,
                    wHind = stRes.wHind,
                    wFogLow = stRes.wFogLow,
                    wFogHigh = stRes.wFogHigh,
                    searchDepth = stRes.searchDepth,
                    resultingState = staySt
                )
            )
        }
        for (bi in myRoster.indices) {
            if (isFaintSendIn) {
                if (baseSt.uHp.getOrElse(bi) { 0 } <= 0) continue
            } else if (bi == uIdx || baseSt.uHp.getOrElse(bi) { 0 } <= 0 || coachCleanSpeciesKeyKt(myRoster[bi]) == coachCleanSpeciesKeyKt(uMon)) {
                continue
            }
            val sUA = baseSt.uAtkStg.toIntArray(); val sUD = baseSt.uDefStg.toIntArray()
            if (!isFaintSendIn) {
                sUA[uIdx] = 0; sUD[uIdx] = 0
            }
            val swSt = baseSt.copy(
                uIdx = bi,
                uSwSec = if (isFaintSendIn) baseSt.uSwSec else 45,
                uAtkStg = sUA.toList(),
                uDefStg = sUD.toList()
            )
            val sRes = evalDeep(swSt, true)
            raw.add(
                OverlayService.WhatIfBranchOptionKt(
                    id = "branch_swap_$bi",
                    actionKind = "SWAP_SLOT",
                    label = if (isFaintSendIn) "🔄 Send in ${myRoster[bi]}" else "🔄 Pivot to ${myRoster[bi]}",
                    detail = when {
                        isFaintSendIn -> "Post-faint send-in (switch unlocked)"
                        baseSt.oSwSec <= 0 -> "45s switch lock"
                        else -> "Opp locked (${baseSt.oSwSec}s)"
                    },
                    pvSummary = sRes.pvSummary,
                    priorRiskSpecies = sRes.priorRiskSpecies,
                    priorRiskWeightPct = sRes.priorRiskWeightPct,
                    isActualChoice = contextKind == "SWAP" && (chosenSwapIdx != null && bi == chosenSwapIdx),
                    wFog = sRes.wFog,
                    wHind = sRes.wHind,
                    wFogLow = sRes.wFogLow,
                    wFogHigh = sRes.wFogHigh,
                    searchDepth = sRes.searchDepth,
                    resultingState = swSt
                )
            )
        }
    }

    if (raw.isEmpty()) {
        val baseEval = evalDeep(baseSt, false)
        raw.add(
            OverlayService.WhatIfBranchOptionKt(
                id = "branch_hold",
                actionKind = "FARM_2_FAST",
                label = "⚖️ Hold Current Board",
                detail = "${shortPokeCoachNameKt(uMon)} vs ${shortPokeCoachNameKt(oMon)}",
                pvSummary = baseEval.pvSummary,
                priorRiskSpecies = baseEval.priorRiskSpecies,
                priorRiskWeightPct = baseEval.priorRiskWeightPct,
                isActualChoice = true,
                wFog = baseEval.wFog,
                wHind = baseEval.wHind,
                wFogLow = baseEval.wFogLow,
                wFogHigh = baseEval.wFogHigh,
                searchDepth = baseEval.searchDepth,
                resultingState = baseSt
            )
        )
    }

    val bestBranch = raw.maxByOrNull { it.wFog }
    val actualBranch = raw.firstOrNull { it.isActualChoice }
    val baseFog: Double = when {
        actualBranch != null -> actualBranch.wFog
        actualWAfterFog != null -> actualWAfterFog
        else -> evalDeep(baseSt, false).wFog
    }

    fun buildBranchWhyLineKt(b: OverlayService.WhatIfBranchOptionKt): String {
        val parts: MutableList<String> = mutableListOf()
        if (b.detail.isNotBlank()) parts.add(b.detail)
        val pSpec = b.priorRiskSpecies
        if (!pSpec.isNullOrBlank()) {
            val pTag = b.priorRiskWeightPct?.let { " ($it% prior)" } ?: ""
            parts.add("Risks potential ${shortPokeCoachNameKt(pSpec)} backline$pTag")
        } else if (!b.pvSummary.isNullOrBlank() && b.pvSummary.contains("Opp swaps -> ")) {
            val swAfter = b.pvSummary.substringAfter("Opp swaps -> ").substringBefore(" -> ")
                .replace(Regex("\\s*\\(\\d+%.*$"), "").trim()
            if (swAfter.isNotBlank()) parts.add("Opp swaps → ${shortPokeCoachNameKt(swAfter)}")
        }
        parts.add("${(b.wFog * 100.0).roundToInt()}% EV")
        return parts.joinToString(" · ")
    }

    return raw.map { b ->
        b.copy(
            whyLine = buildBranchWhyLineKt(b),
            isRecommendedBest = bestBranch != null && b.id == bestBranch.id,
            deltaVsActualFog = ((b.wFog - baseFog) * 10000.0).roundToInt() / 10000.0
        )
    }.sortedWith(
        compareByDescending<OverlayService.WhatIfBranchOptionKt> { it.isRecommendedBest }
            .thenByDescending { it.isActualChoice }
            .thenByDescending { it.wFog }
    )
}

internal fun OverlayService.Companion.simulateWhatIfForwardCurveRichStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    startSec: Double,
    endSec: Double,
    anchorActualWFog: Double? = null,
    anchorActualWHind: Double? = null,
    branchState: MidBattleCompactState,
    revealedOppCount: Int = 2,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): OverlayService.WhatIfForwardCurveResultKt {
    val normLeague = normalizeLeagueKeyStatic(league)
    val myRoster: List<String> = myTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
    if (myRoster.isEmpty()) return OverlayService.WhatIfForwardCurveResultKt()
    val rawOpp: List<String> = oppTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
    val metaPriors: List<String> = resolveBlendedCoachMetaPriorsKt(normLeague)
    val revOpp = revealedOppCount.coerceIn(1, 3)
    val safeStart = startSec.coerceAtLeast(0.0)
    val safeEnd = max(safeStart + 1.0, endSec)

    val initSt = normalizeCompactStateForWhatIfKt(branchState)
    val (actualRoster, scenarios) = buildWeightedOppEnsembleScenariosKt(
        oppActualRoster = rawOpp,
        revealedOppCount = revOpp,
        league = normLeague,
        metaPriors = metaPriors,
        oppObservedMoves = oppObservedMoves,
        maxScenarios = 4
    )
    val imm = evaluateFogAndHindsightWinProbStatic(
        myRoster = myRoster,
        oppActualRoster = actualRoster,
        revealedOppCount = revOpp,
        state = initSt,
        league = normLeague,
        metaPriors = metaPriors,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = oppObservedMoves
    )
    fun round3Kt(v: Double): Double = (v * 1000.0).roundToInt() / 1000.0

    val priors = resolveCoachOpponentPriorsKt()
    val elo = priors.activeUserElo
    val wSkilled = (0.58 + ((elo - 1600) / 1400.0) * 0.34).coerceIn(0.55, 0.92)
    val wSubopt = 1.0 - wSkilled
    val myPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(myRoster, normLeague, myTeamSlots, null)
    val oActualPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(actualRoster, normLeague, null, oppObservedMoves)

    data class CohortRunFullKt(
        val wt: Double,
        val isHind: Boolean,
        val samples: List<TempoTurnSimEngine.MidBattleRolloutSample>,
        val endProb: Double,
        val finishSec: Double
    )
    val empCohort: MutableList<CohortRunFullKt> = mutableListOf()
    val minCohort: MutableList<CohortRunFullKt> = mutableListOf()
    var maxSimTurns = 24

    for (sc in scenarios) {
        val oPacked: Array<TempoTurnSimEngine.PackedCombatant> = OverlayService.packTeamForCoachSimKt(sc.oppRoster, normLeague, null, oppObservedMoves)
        val rSkilled = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oPacked, initSt, "empirical_skilled", priors, true, safeStart)
        val rSub = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oPacked, initSt, "empirical_suboptimal", priors, true, safeStart)
        val rMin = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oPacked, initSt, "strict_minimax", priors, true, safeStart)
        maxSimTurns = max(maxSimTurns, max(rSkilled.turnCount, max(rSub.turnCount, rMin.turnCount)))
        empCohort.add(CohortRunFullKt(sc.weight * wSkilled, sc.isActualHindsight, rSkilled.samples, rSkilled.terminalWinProb, rSkilled.estFinishSec))
        empCohort.add(CohortRunFullKt(sc.weight * wSubopt, sc.isActualHindsight, rSub.samples, rSub.terminalWinProb, rSub.estFinishSec))
        minCohort.add(CohortRunFullKt(sc.weight, sc.isActualHindsight, rMin.samples, rMin.terminalWinProb, rMin.estFinishSec))
    }

    val hindCohort: List<CohortRunFullKt> = if (scenarios.any { it.isActualHindsight }) {
        empCohort.filter { it.isHind }
    } else {
        val rHS = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oActualPacked, initSt, "empirical_skilled", priors, true, safeStart)
        val rHU = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oActualPacked, initSt, "empirical_suboptimal", priors, true, safeStart)
        listOf(
            CohortRunFullKt(wSkilled, true, rHS.samples, rHS.terminalWinProb, rHS.estFinishSec),
            CohortRunFullKt(wSubopt, true, rHU.samples, rHU.terminalWinProb, rHU.estFinishSec)
        )
    }

    fun getProbAtTurn(item: CohortRunFullKt, turn: Int): Double {
        for (s in item.samples) if (s.stepTurn >= turn) return s.prob
        return item.endProb
    }

    val remBattleFrac = ((safeEnd - safeStart) / 150.0).coerceIn(0.06, 1.0)
    val unrevealedBonus = if (revOpp >= 3) 0.0 else if (revOpp == 2) 0.04 else 0.08
    fun computeMoeAtFrac(frac: Double): Double =
        kotlin.math.sqrt(frac.coerceIn(0.0, 1.0)) * (0.03 + 0.13 * remBattleFrac + unrevealedBonus)

    val anchorFog = round3Kt(anchorActualWFog ?: imm.wFog)
    val anchorHind = round3Kt(anchorActualWHind ?: imm.wHind)
    val immFog = round3Kt(imm.wFog)
    val points: MutableList<OverlayService.WinProbPoint> = mutableListOf(
        OverlayService.WinProbPoint(
            tSec = (safeStart * 10.0).roundToInt() / 10.0,
            wFog = anchorFog,
            wHind = anchorHind,
            wLow = anchorFog,
            wHigh = anchorFog,
            wMinimax = anchorFog,
            wInnerLow = anchorFog,
            wInnerHigh = anchorFog
        ),
        OverlayService.WinProbPoint(
            tSec = (min(safeEnd, safeStart + 0.5) * 10.0).roundToInt() / 10.0,
            wFog = immFog,
            wHind = round3Kt(imm.wHind),
            wLow = immFog,
            wHigh = immFog,
            wMinimax = immFog,
            wInnerLow = immFog,
            wInnerHigh = immFog
        )
    )

    val sampleStep = max(4, maxSimTurns / 16)
    var turn = sampleStep
    while (turn < maxSimTurns) {
        val plotFrac = (turn.toDouble() / max(1, maxSimTurns).toDouble()).coerceIn(0.02, 0.96)
        val tP = ((safeStart + 0.5 + plotFrac * max(0.5, safeEnd - safeStart - 0.5)) * 10.0).roundToInt() / 10.0
        if (tP > points.last().tSec + 0.1) {
            var fogMean = 0.0
            val dist: MutableList<Pair<Double, Double>> = mutableListOf()
            for (c in empCohort) {
                val v = getProbAtTurn(c, turn)
                fogMean += c.wt * v
                dist.add(v to c.wt)
            }
            var minMean = 0.0
            for (m in minCohort) minMean += m.wt * getProbAtTurn(m, turn)
            dist.sortBy { it.first }
            var cum = 0.0
            var p15Opt: Double? = null
            var p85Opt: Double? = null
            for ((v, wt) in dist) {
                cum += wt
                if (p15Opt == null && cum >= 0.15) p15Opt = v
                if (p85Opt == null && cum >= 0.85) p85Opt = v
            }
            val p15 = p15Opt ?: dist.firstOrNull()?.first ?: fogMean
            val p85 = p85Opt ?: dist.lastOrNull()?.first ?: fogMean
            val hTot = hindCohort.sumOf { it.wt }
            val hindMean = if (hTot > 0.0) hindCohort.sumOf { it.wt * getProbAtTurn(it, turn) } / hTot else fogMean
            val moe = computeMoeAtFrac(plotFrac)
            val innerLo = min(fogMean, min(minMean, p15))
            val innerHi = max(fogMean, max(minMean, p85))
            points.add(
                OverlayService.WinProbPoint(
                    tSec = tP,
                    wFog = round3Kt(fogMean.coerceIn(0.01, 0.99)),
                    wHind = round3Kt(hindMean.coerceIn(0.01, 0.99)),
                    wLow = round3Kt((innerLo - moe).coerceIn(0.01, 0.99)),
                    wHigh = round3Kt((innerHi + moe).coerceIn(0.01, 0.99)),
                    wMinimax = round3Kt(minMean.coerceIn(0.01, 0.99)),
                    wInnerLow = round3Kt(innerLo.coerceIn(0.01, 0.99)),
                    wInnerHigh = round3Kt(innerHi.coerceIn(0.01, 0.99))
                )
            )
        }
        turn += sampleStep
    }

    var endFogMean = 0.0
    var estFinishAcc = 0.0
    val endDist: MutableList<Pair<Double, Double>> = mutableListOf()
    for (c in empCohort) {
        endFogMean += c.wt * c.endProb
        estFinishAcc += c.wt * c.finishSec
        endDist.add(c.endProb to c.wt)
    }
    var endMinMean = 0.0
    for (m in minCohort) endMinMean += m.wt * m.endProb
    endDist.sortBy { it.first }
    var endCum = 0.0
    var e15Opt: Double? = null
    var e85Opt: Double? = null
    for ((v, wt) in endDist) {
        endCum += wt
        if (e15Opt == null && endCum >= 0.15) e15Opt = v
        if (e85Opt == null && endCum >= 0.85) e85Opt = v
    }
    val e15 = e15Opt ?: endDist.firstOrNull()?.first ?: endFogMean
    val e85 = e85Opt ?: endDist.lastOrNull()?.first ?: endFogMean
    val endHTot = hindCohort.sumOf { it.wt }
    val endHindMean = if (endHTot > 0.0) hindCohort.sumOf { it.wt * it.endProb } / endHTot else endFogMean
    val roundedEnd = round3Kt(endFogMean.coerceIn(0.01, 0.99))
    val roundedMinEnd = round3Kt(endMinMean.coerceIn(0.01, 0.99))
    val endMoe = computeMoeAtFrac(1.0)
    val endInnerLo = round3Kt(min(roundedEnd, min(roundedMinEnd, e15)).coerceIn(0.01, 0.99))
    val endInnerHi = round3Kt(max(roundedEnd, max(roundedMinEnd, e85)).coerceIn(0.01, 0.99))
    val finalTSec = (safeEnd * 10.0).roundToInt() / 10.0
    val lastPt = OverlayService.WinProbPoint(
        tSec = finalTSec,
        wFog = roundedEnd,
        wHind = round3Kt(endHindMean.coerceIn(0.01, 0.99)),
        wLow = round3Kt((endInnerLo - endMoe).coerceIn(0.01, 0.99)),
        wHigh = round3Kt((endInnerHi + endMoe).coerceIn(0.01, 0.99)),
        wMinimax = roundedMinEnd,
        wInnerLow = endInnerLo,
        wInnerHigh = endInnerHi
    )
    if (points.last().tSec < finalTSec - 0.15) points.add(lastPt) else points[points.lastIndex] = lastPt
    return OverlayService.WhatIfForwardCurveResultKt(
        points = points,
        estFinishSec = if (estFinishAcc > 0.0) (estFinishAcc * 10.0).roundToInt() / 10.0 else finalTSec,
        minimaxEndWinProb = roundedMinEnd,
        moeEndPct = (endMoe * 100.0).roundToInt(),
        projectedEndWinProb = roundedEnd
    )
}

internal fun OverlayService.Companion.simulateWhatIfForwardCurveStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    startSec: Double,
    endSec: Double,
    anchorActualWFog: Double? = null,
    anchorActualWHind: Double? = null,
    branchState: MidBattleCompactState,
    revealedOppCount: Int = 2,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): List<OverlayService.WinProbPoint> =
    simulateWhatIfForwardCurveRichStatic(
        myTeam = myTeam,
        oppTeam = oppTeam,
        league = league,
        startSec = startSec,
        endSec = endSec,
        anchorActualWFog = anchorActualWFog,
        anchorActualWHind = anchorActualWHind,
        branchState = branchState,
        revealedOppCount = revealedOppCount,
        myTeamSlots = myTeamSlots,
        oppObservedMoves = oppObservedMoves
    ).points

internal fun OverlayService.Companion.simulateAlternateTimelineScriptStatic(
    myTeam: List<String>,
    oppTeam: List<String>,
    league: String,
    startSec: Double,
    revealedOppCount: Int = 3,
    inflectionKind: String = "SHIELD",
    actualState: MidBattleCompactState,
    altState: MidBattleCompactState,
    useActualHindsight: Boolean = false,
    myTeamSlots: List<TeamMember>? = null,
    oppObservedMoves: List<OpponentObservedMoves>? = null
): OverlayService.AlternateTimelineScriptResultKt {
    val normLeague = normalizeLeagueKeyStatic(league)
    val myRoster: List<String> = myTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
        .let { list -> listOf(list.getOrElse(0) { "Azumarill" }, list.getOrElse(1) { list.getOrElse(0) { "Azumarill" } }, list.getOrElse(2) { list.getOrElse(1) { list.getOrElse(0) { "Azumarill" } } }) }
    val actualOpp: List<String> = oppTeam.map { it.trim() }.filter { it.isNotEmpty() }.take(3)
        .let { list -> listOf(list.getOrElse(0) { "Azumarill" }, list.getOrElse(1) { list.getOrElse(0) { "Azumarill" } }, list.getOrElse(2) { list.getOrElse(1) { list.getOrElse(0) { "Azumarill" } } }) }
    val revOpp = revealedOppCount.coerceIn(1, 3)
    val useHind = useActualHindsight || revOpp >= 3

    val chosenOpp: List<String> = if (!useHind && revOpp < 3) {
        val priorsList = resolveBlendedCoachMetaPriorsKt(normLeague).filter { cand ->
            actualOpp.take(revOpp).none { coachCleanSpeciesKeyKt(it) == coachCleanSpeciesKeyKt(cand) }
        }
        val p1 = priorsList.firstOrNull() ?: actualOpp[1]
        val p2 = priorsList.getOrNull(1) ?: p1
        if (revOpp == 1) listOf(actualOpp[0], p1, p2) else listOf(actualOpp[0], actualOpp[1], p1)
    } else actualOpp

    val priors = resolveCoachOpponentPriorsKt()
    val myPacked = packTeamForCoachSimKt(myRoster, normLeague, myTeamSlots, null)
    val oppPacked = packTeamForCoachSimKt(chosenOpp, normLeague, null, oppObservedMoves)
    val actSt = normalizeCompactStateForWhatIfKt(actualState)
    val altSt = normalizeCompactStateForWhatIfKt(altState)

    val actRes = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oppPacked, actSt, "empirical_skilled", priors, true, startSec)
    val altRes = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oppPacked, altSt, "empirical_skilled", priors, true, startSec)
    val altMin = TempoTurnSimEngine.rollout3v3FromStateZeroGc(myPacked, oppPacked, altSt, "strict_minimax", priors, false, startSec)

    val causal = classifyCounterfactualCausalDiffKt(
        infKind = inflectionKind,
        revAtT = revOpp,
        actRes = actRes,
        altRes = altRes,
        altOppTeam = chosenOpp,
        actualOppTeam = actualOpp,
        uMon = shortPokeCoachNameKt(myRoster.getOrElse(altSt.uIdx) { myRoster[0] }),
        oMon = shortPokeCoachNameKt(chosenOpp.getOrElse(altSt.oIdx) { chosenOpp[0] }),
        isWinLine = altRes.terminalWinProb >= actRes.terminalWinProb,
        hindAltRes = if (useHind && revOpp < 3) altRes else null
    )

    val steps: MutableList<OverlayService.AlternateTimelineStepKt> = altRes.milestones.mapIndexed { idx, m ->
        val subj = shortPokeCoachNameKt(m.subject)
        val targ = shortPokeCoachNameKt(m.target)
        val mv = m.moveName.ifBlank { "Charged" }
        val txt = when (m.kind) {
            "SHIELD_USE" -> "$subj shields $mv from $targ"
            "SHIELD_SAVE" -> "$subj saves shield vs $mv (${m.subjectHpPct}% HP left)"
            "KO_EVENT" -> "$subj KOs $targ w/ ${m.moveName.ifBlank { "Fast Move" }}"
            "SWAP_LOCK" -> "${if (m.actor == "user") "You pivot" else "Opp swaps"} -> $subj (45s lock)"
            "ENERGY_THRESHOLD" -> "$subj reaches ${m.energyStat}E vs $targ"
            else -> "1v1 Endgame: $subj (${m.subjectHpPct}% HP, ${m.uShieldsLeft}S) vs $targ (${m.targetHpPct}% HP, ${m.oShieldsLeft}S)"
        }
        OverlayService.AlternateTimelineStepKt(
            stepNum = idx + 1,
            tSec = m.estSec,
            kind = m.kind,
            actor = m.actor,
            text = txt,
            hpReadout = "${m.subjectHpPct}%/${m.targetHpPct}%",
            shieldsReadout = "${m.uShieldsLeft}S-${m.oShieldsLeft}S"
        )
    }.toMutableList()

    if (steps.isEmpty()) {
        val label = if (altRes.winnerSide == "user") "Victory" else if (altRes.winnerSide == "opp") "Loss" else "Close finish"
        steps.add(
            OverlayService.AlternateTimelineStepKt(
                stepNum = 1,
                tSec = altRes.estFinishSec,
                kind = "ENDGAME_1V1",
                actor = "user",
                text = "$label in ${altRes.turnCount}T (${altRes.finalUShields}S vs ${altRes.finalOShields}S left)",
                hpReadout = "${altRes.finalUHpPct.sum()}/${altRes.finalOHpPct.sum()}%",
                shieldsReadout = "${altRes.finalUShields}S-${altRes.finalOShields}S"
            )
        )
    }

    val oppBackMon = shortPokeCoachNameKt(chosenOpp.getOrElse(2) { chosenOpp.getOrElse(1) { "Backline" } })
    val prefix = if (altRes.winnerSide == "user") "Alternate Line Wins" else "Alternate Line"
    return OverlayService.AlternateTimelineScriptResultKt(
        headline = condenseCoachTextKt("$prefix: ${causal.altClause}", 140),
        causalTag = causal.causalTag,
        oppBacklineLabel = if (revOpp < 3) {
            if (useHind) "👁️ Actual Backline (Hindsight: $oppBackMon)" else "🌫️ FoW Prior: $oppBackMon"
        } else "Revealed Backline ($oppBackMon)",
        usingActualHindsight = useHind && revOpp < 3,
        isEarlyFogPrior = revOpp < 3,
        endWinProbPct = (altRes.terminalWinProb * 100.0).roundToInt(),
        minimaxEndWinProbPct = (altMin.terminalWinProb * 100.0).roundToInt(),
        estFinishSec = altRes.estFinishSec,
        steps = steps
    )
}

internal fun OverlayService.Companion.groupDayBattlesIntoCoachSetsStatic(
    dayEntries: List<BattleLogEntry>,
    dayKey: String
): List<Triple<String, Int, List<BattleLogEntry>>> {
    if (dayEntries.isEmpty()) return emptyList()
    val ordered: List<BattleLogEntry> = dayEntries.sortedBy { it.timestampMs }
    val chunks: MutableList<List<BattleLogEntry>> = mutableListOf()
    var cur: MutableList<BattleLogEntry> = mutableListOf()
    for (entry in ordered) {
        val prev = cur.lastOrNull()
        val firstSlot = cur.firstOrNull()?.gblSetSlotIndex?.takeIf { it in 1..5 }
        val maxLen = if (firstSlot != null) (6 - firstSlot) else 5
        val startForLen = cur.size >= maxLen
        val startForReset = cur.isNotEmpty() && (
            entry.gblSetSlotIndex == 1 ||
                prev?.gblSetSlotIndex == 5 ||
                (entry.gblSetSlotIndex != null && prev?.gblSetSlotIndex != null && entry.gblSetSlotIndex <= prev.gblSetSlotIndex)
            )
        val keysDiffer = !entry.gblSetGroupKey.isNullOrBlank() &&
            !cur.firstOrNull()?.gblSetGroupKey.isNullOrBlank() &&
            entry.gblSetGroupKey != cur.first().gblSetGroupKey
        val isSlotCont = prev?.gblSetSlotIndex != null &&
            entry.gblSetSlotIndex != null &&
            entry.gblSetSlotIndex > prev.gblSetSlotIndex
        val startForGroup = keysDiffer && !isSlotCont
        if (cur.isNotEmpty() && (startForLen || startForGroup || startForReset)) {
            chunks.add(cur.toList())
            cur = mutableListOf(entry)
        } else {
            cur.add(entry)
        }
    }
    if (cur.isNotEmpty()) chunks.add(cur.toList())
    val safeDay = dayKey.replace(Regex("[^a-zA-Z0-9_-]"), "_")
    return chunks.mapIndexed { idx, list ->
        Triple("${safeDay}_set_${idx + 1}_${list.first().id}", idx + 1, list)
    }
}

internal data class CoachSetAcrossDaysKt(
    val setId: String,
    val entries: List<BattleLogEntry>,
    val dayKeys: List<String>,
    val spansMultipleDays: Boolean,
    val setNumberByDay: Map<String, Int>
)

internal fun OverlayService.Companion.groupBattlesIntoCoachSetsAcrossDaysStatic(
    allEntries: List<BattleLogEntry>,
    getDayKeyFn: (BattleLogEntry) -> String
): List<CoachSetAcrossDaysKt> {
    if (allEntries.isEmpty()) return emptyList()
    val ordered: List<BattleLogEntry> = allEntries.sortedBy { it.timestampMs }
    val chunks: MutableList<List<BattleLogEntry>> = mutableListOf()
    var cur: MutableList<BattleLogEntry> = mutableListOf()
    val localCal = java.util.Calendar.getInstance()
    for (entry in ordered) {
        val prev = cur.lastOrNull()
        val firstSlot = cur.firstOrNull()?.gblSetSlotIndex?.takeIf { it in 1..5 }
        val maxLen = if (firstSlot != null) (6 - firstSlot) else 5
        val startForLen = cur.size >= maxLen
        val startForReset = cur.isNotEmpty() && (
            entry.gblSetSlotIndex == 1 ||
                prev?.gblSetSlotIndex == 5 ||
                (entry.gblSetSlotIndex != null && prev?.gblSetSlotIndex != null && entry.gblSetSlotIndex <= prev.gblSetSlotIndex)
            )
        val gapMs = if (prev != null) entry.timestampMs - prev.timestampMs else 0L
        val firstDayKey = cur.firstOrNull()?.let { getDayKeyFn(it) }.orEmpty()
        val entryDayKey = getDayKeyFn(entry)
        val sameDayAsStart = cur.isNotEmpty() && entryDayKey == firstDayKey
        val entryLocalHour = if (cur.isNotEmpty() && !sameDayAsStart) {
            localCal.timeInMillis = entry.timestampMs
            localCal.get(java.util.Calendar.HOUR_OF_DAY)
        } else -1
        val isMidnightContinuation = cur.isNotEmpty() && !sameDayAsStart && prev != null &&
            entryLocalHour == 0 && gapMs >= 0L && (
            (prev.gblSetSlotIndex != null && entry.gblSetSlotIndex != null && prev.gblSetSlotIndex < 5 && entry.gblSetSlotIndex > prev.gblSetSlotIndex && gapMs <= 2L * 3600_000L) ||
                (prev.gblSetSlotIndex == null && entry.gblSetSlotIndex == null && gapMs <= 60L * 60_000L)
            )
        val startForDayBoundary = cur.isNotEmpty() && !sameDayAsStart && !isMidnightContinuation
        val keysDiffer = !entry.gblSetGroupKey.isNullOrBlank() &&
            !cur.firstOrNull()?.gblSetGroupKey.isNullOrBlank() &&
            entry.gblSetGroupKey != cur.first().gblSetGroupKey
        val isSameDaySlotContinuation = sameDayAsStart &&
            prev?.gblSetSlotIndex != null &&
            entry.gblSetSlotIndex != null &&
            entry.gblSetSlotIndex > prev.gblSetSlotIndex
        val startForGroup = keysDiffer && !isMidnightContinuation && !isSameDaySlotContinuation
        if (cur.isNotEmpty() && (startForLen || startForReset || startForDayBoundary || startForGroup)) {
            chunks.add(cur.toList())
            cur = mutableListOf(entry)
        } else {
            cur.add(entry)
        }
    }
    if (cur.isNotEmpty()) chunks.add(cur.toList())

    val countPerDay: MutableMap<String, Int> = mutableMapOf()
    return chunks.map { list ->
        val dayKeys: MutableList<String> = mutableListOf()
        for (e in list) {
            val dk = getDayKeyFn(e)
            if (dk.isNotBlank() && dk !in dayKeys) dayKeys.add(dk)
        }
        val setNumByDay: MutableMap<String, Int> = mutableMapOf()
        for (dk in dayKeys) {
            val nextNum = (countPerDay[dk] ?: 0) + 1
            countPerDay[dk] = nextNum
            setNumByDay[dk] = nextNum
        }
        val anchorDay = dayKeys.firstOrNull().orEmpty().ifBlank { "day" }.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        CoachSetAcrossDaysKt(
            setId = "gset_${anchorDay}_${list.first().id}",
            entries = list,
            dayKeys = dayKeys.toList(),
            spansMultipleDays = dayKeys.size > 1,
            setNumberByDay = setNumByDay.toMap()
        )
    }
}

private fun coachExtractCleanMoveNameKt(rawSummary: String?): String {
    val sum = (rawSummary ?: "").trim()
    val cand = when {
        sum.contains("'s ") -> sum.substring(sum.indexOf("'s ") + 3)
        sum.contains("Shielded ") -> sum.substring(sum.indexOf("Shielded ") + 9)
        sum.contains("Tanked ") -> sum.substring(sum.indexOf("Tanked ") + 7)
        sum.contains("Threw ") -> sum.substring(sum.indexOf("Threw ") + 6)
        else -> ""
    }
    return cand
        .substringBefore(" ->")
        .substringBefore(" (")
        .substringBefore(" —")
        .substringBefore(" on align")
        .trim()
        .ifEmpty { "Charged Move" }
}

internal fun OverlayService.Companion.formatSetMomentChipLabelStatic(m: OverlayService.SetHighlightMomentKt): String {
    val isL = if (m.result.equals("LOSS", ignoreCase = true)) " Loss" else ""
    val t = m.tSec.roundToInt()
    val pct = ((if (m.verdict == "SOUND_EV_PUNISH") m.deltaHind else m.deltaFog) * 100.0).roundToInt()
    val sign = if (pct >= 0) "+" else ""
    val uMon = m.userPokemonName.trim().ifEmpty { "Active" }
    val mv = m.moveName.trim().ifEmpty { coachExtractCleanMoveNameKt(m.headline) }
    val hpTag = m.userHpBeforePct?.let { " (${it}% HP)" } ?: ""
    val shTag = m.userShieldsBefore?.let { " (${it}S)" } ?: ""
    return when {
        m.kind == "SHIELD" && m.deltaFog < 0.0 ->
            "🟠 #${m.battleIndexInSet}$isL: $uMon$hpTag over-shielded $mv @${t}s ($pct%)"
        m.kind == "NO_SHIELD" && m.deltaFog < 0.0 ->
            "🔴 #${m.battleIndexInSet}$isL: $uMon$shTag didn't shield $mv @${t}s ($pct%)"
        m.kind == "SWAP" && m.deltaFog < 0.0 -> {
            val shortAct = formatInflectionShortActionStatic(m.kind, m.verdict, m.headline, m.deltaFog).removePrefix("🔴 ").trim()
            "🔴 #${m.battleIndexInSet}$isL: $shortAct @${t}s ($pct%)"
        }
        m.kind == "CHARGED_THROW" && m.deltaFog < 0.0 -> {
            val uPref = if (m.userPokemonName.isNotBlank()) "${m.userPokemonName.trim()} " else ""
            "⏱️ #${m.battleIndexInSet}$isL: ${uPref}leaked turns ($mv) @${t}s ($pct%)"
        }
        else -> {
            val shortAct = formatInflectionShortActionStatic(m.kind, m.verdict, m.headline, m.deltaFog)
            "#${m.battleIndexInSet} vs ${m.opponentLead} @${t}s • $shortAct ($sign$pct%)"
        }
    }
}

internal fun computeSingleBattleCoachScoreKt(
    isWin: Boolean,
    audit: OverlayService.BattleCoachAuditSummary
): Pair<Int, String> {
    val mt = audit.moveTiming
    val infs = audit.inflections
    val minCurveFog = audit.winProbCurve.minOfOrNull { it.wFog } ?: 0.5
    val timingCushion = if (isWin && minCurveFog >= 0.72) 0.6 else 1.0
    val timingPen = min(12.0, mt.avoidableTurnsLeaked.toDouble() * 2.5) * timingCushion

    var infDeductions = 0.0
    var rawRewards = 0.0
    for (inf in infs) {
        val cushion = if (isWin && inf.wAfterFog >= 0.75) 0.55 else 1.0
        val lossMag = max(0.0, -inf.deltaFog)
        when {
            inf.verdict == "BLUNDER" -> {
                val magScale = ((lossMag - 0.16) / 0.34).coerceIn(0.0, 1.0)
                infDeductions += (14.0 + magScale * 10.0) * cushion
            }
            inf.verdict == "INACCURACY" -> {
                val magScale = ((lossMag - 0.065) / 0.095).coerceIn(0.0, 1.0)
                infDeductions += (6.0 + magScale * 4.0) * cushion
            }
            inf.verdict == "BRILLIANT" && inf.deltaFog >= 0.14 -> rawRewards += 6.0
            inf.verdict == "GOOD_PIVOT" && inf.deltaFog >= 0.07 -> rawRewards += 2.5
        }
    }
    if ((mt.eligibleCount >= 3 && mt.avoidableTurnsLeaked == 0 && mt.optimalOrTacticalPct >= 95) ||
        mt.freeTurnsDenied >= 2
    ) {
        rawRewards += 3.0
    }

    val cappedDeductions = min(52.0, timingPen + infDeductions)
    val cappedRewards = min(10.0, rawRewards)
    val score = (92.0 - cappedDeductions + cappedRewards).roundToInt().coerceIn(25, 100)
    val grade = when {
        score >= 91 -> "S"
        score >= 81 -> "A"
        score >= 70 -> "B"
        score >= 58 -> "C"
        else -> "D"
    }
    return score to grade
}

private fun buildSingleLossBreakdownKt(
    entry: BattleLogEntry,
    battleIndexInSet: Int,
    battleScore: Int,
    audit: OverlayService.BattleCoachAuditSummary
): OverlayService.SetLossBreakdownItemKt {
    val q = OverlayService.Companion.resolveLogEntryQualityStatic(entry, cacheOnly = true) ?: entry.quality
    val pPre: Double? = q?.pPre ?: entry.bmfScore
    val bmfPct: Int? = pPre?.let { (it * 100.0).roundToInt() }
    val matchupTag = when {
        bmfPct != null && bmfPct >= 56 -> "THROWN_FAVOR"
        bmfPct != null && bmfPct <= 44 -> "HARD_RPS"
        else -> "EVEN_SWING"
    }
    val matchupBadge = when (matchupTag) {
        "THROWN_FAVOR" -> "🔥 Winnable Favor (${bmfPct}% BMF)"
        "HARD_RPS" -> "🎲 Tough RPS (${bmfPct}% BMF)"
        else -> "⚖️ Even Matchup" + (if (bmfPct != null) " (${bmfPct}% BMF)" else "")
    }

    val oppTeamLabel = entry.opponents
        .filter { it.isNotBlank() && !it.equals("unknown", ignoreCase = true) }
        .take(3)
        .joinToString(" / ") { shortPokeCoachNameKt(it) }
        .ifEmpty { "Opponent" }

    val negInfs: List<OverlayService.BattleInflectionPoint> = audit.inflections
        .filter { it.verdict == "BLUNDER" || it.verdict == "INACCURACY" }
        .sortedBy { it.deltaFog }
    val worstLeak = negInfs.getOrNull(0)
    val secondLeak = negInfs.getOrNull(1)
    val mt = audit.moveTiming

    val primaryMistakeLine: String
    val coachPickLine: String
    var jumpTSec: Double? = null
    if (worstLeak != null) {
        primaryMistakeLine = "@${worstLeak.tSec.roundToInt()}s ${worstLeak.actualSummary} (${(worstLeak.deltaFog * 100.0).roundToInt()}% EV)"
        coachPickLine = "Coach Pick: ${worstLeak.altWhy?.takeIf { it.isNotBlank() } ?: worstLeak.bestAltSummary}"
        jumpTSec = worstLeak.tSec
    } else if (mt.avoidableTurnsLeaked >= 2) {
        primaryMistakeLine = "Fast-move timing leaked -${mt.avoidableTurnsLeaked}T (${mt.optimalOrTacticalPct}% optimal)"
        coachPickLine = "Coach Pick: Throw off fast-move alignment to deny free opponent energy"
    } else {
        primaryMistakeLine = if (matchupTag == "HARD_RPS") {
            "Solid execution into tough team alignment — no major unforced blunders"
        } else {
            "Tight endgame race with no single ≥7% EV blunder"
        }
        coachPickLine = "Coach Pick: Stay the course — avoid panic-swapping team over alignment variance"
    }

    val secondaryNote: String? = when {
        secondLeak != null ->
            "Also @${secondLeak.tSec.roundToInt()}s: ${secondLeak.actualSummary} (${(secondLeak.deltaFog * 100.0).roundToInt()}% EV) → ${secondLeak.bestAltSummary}"
        worstLeak != null && mt.avoidableTurnsLeaked >= 2 ->
            "Timing leaked -${mt.avoidableTurnsLeaked}T (${mt.optimalOrTacticalPct}% optimal)"
        else -> null
    }

    return OverlayService.SetLossBreakdownItemKt(
        battleId = entry.id,
        battleIndexInSet = battleIndexInSet,
        opponentTeamLabel = oppTeamLabel,
        bmfPct = bmfPct,
        matchupTag = matchupTag,
        matchupBadge = matchupBadge,
        battleScore = battleScore,
        primaryMistakeLine = primaryMistakeLine,
        coachPickLine = coachPickLine,
        secondaryNote = secondaryNote,
        jumpTSec = jumpTSec
    )
}

internal fun OverlayService.Companion.auditFiveBattleSetStatic(
    setId: String,
    setNumberInDay: Int,
    entries: List<BattleLogEntry>,
    aiTimelineLookup: Map<String, List<BattleTimelineEvent>> = emptyMap(),
    teamSlotsLookup: Map<String, List<TeamMember>> = emptyMap(),
    previousSetReport: OverlayService.SetCoachAuditReportKt? = null,
    useCachedAuditOnly: Boolean = false
): OverlayService.SetCoachAuditReportKt? {
    if (entries.size < 2) return null
    var anyTelemetry = false
    var wins = 0
    var losses = 0
    var eligibleThrows = 0
    var optimalOrTacticalThrows = 0
    var totalAvoidableTurnsLeaked = 0
    var totalFreeTurnsDenied = 0
    var blunderCount = 0
    var inaccuracyCount = 0
    var brilliantCount = 0
    var soundEvPunishCount = 0
    var shieldBlunders = 0
    var overShieldCount = 0
    var missedShieldCount = 0
    var swapBlunders = 0
    var timingLeakInflections = 0
    var estimatedWinsSwungByLeaks = 0

    data class DirectionalSpotKt(
        val bNum: Int,
        val isLoss: Boolean,
        val tSec: Double,
        val uMon: String,
        val oMon: String,
        val uSlotIdx: Int,
        val closerName: String,
        val uHpBefore: Int?,
        val uShBefore: Int?,
        val moveName: String,
        val deltaFog: Double,
        val headline: String,
        val bestAltSummary: String
    )
    val overShieldSpots: MutableList<DirectionalSpotKt> = mutableListOf()
    val missedShieldSpots: MutableList<DirectionalSpotKt> = mutableListOf()
    val swapErrSpots: MutableList<DirectionalSpotKt> = mutableListOf()
    val timingLeakExamples: MutableList<Pair<Int, String>> = mutableListOf()
    val momentCandidates: MutableList<OverlayService.SetHighlightMomentKt> = mutableListOf()
    data class SetCausalBucketKt(var count: Int = 0, var lossCount: Int = 0, var deltaSum: Double = 0.0, var bestImpact: Double = -1.0, var bestLesson: String = "")
    val causalBuckets: MutableMap<String, SetCausalBucketKt> = mutableMapOf()
    var caughtThrowCount = 0
    var wastedMoveCount = 0
    var trueOppSwapsCount = 0
    var counterSwapCount = 0
    var chipPivotCount = 0
    var stayedInCount = 0
    var minSimDepth = 0
    var swapReactSum = 0.0
    var swapReactCnt = 0
    var swapLockTurnsSum = 0
    var swapLockTurnsCnt = 0
    val battleScores: MutableList<Int> = mutableListOf()
    val lossBreakdowns: MutableList<OverlayService.SetLossBreakdownItemKt> = mutableListOf()

    for ((bIdx, entry) in entries.withIndex()) {
        val isWin = entry.result.equals("WIN", ignoreCase = true)
        val isLoss = entry.result.equals("LOSS", ignoreCase = true)
        if (isWin) wins++ else if (isLoss) losses++

        val audit: OverlayService.BattleCoachAuditSummary = entry.coachAudit?.takeIf { it.schemaVer >= 1 }
            ?: (if (!useCachedAuditOnly) {
                resolveEntryCoachAuditStatic(
                    entry = entry,
                    myTeamSlots = teamSlotsLookup[entry.presetId],
                    aiEvents = aiTimelineLookup[entry.id]
                )
            } else null)
            ?: continue
        val dUsed = audit.searchDepthUsed.coerceIn(2, 4)
        minSimDepth = if (minSimDepth == 0) dUsed else min(minSimDepth, dUsed)
        val mt = audit.moveTiming
        val infs = audit.inflections
        if (mt.eligibleCount > 0 || infs.isNotEmpty() || audit.swapReaction.trueOppSwaps > 0) anyTelemetry = true

        eligibleThrows += mt.eligibleCount
        optimalOrTacticalThrows += mt.optimalCount + mt.tacticalOverrideCount
        totalAvoidableTurnsLeaked += mt.avoidableTurnsLeaked
        totalFreeTurnsDenied += mt.freeTurnsDenied

        val sr = audit.swapReaction
        if (sr.trueOppSwaps > 0) {
            trueOppSwapsCount += sr.trueOppSwaps
            counterSwapCount += sr.instantCounterCount
            chipPivotCount += sr.chipOrChargePivotCount
            stayedInCount += sr.stayedInCount
            for (se in sr.events) {
                if (se.classification == "INSTANT_COUNTER" && se.reactionSec != null) {
                    swapReactSum += se.reactionSec
                    swapReactCnt++
                    if (se.postLockTurns != null) {
                        swapLockTurnsSum += se.postLockTurns
                        swapLockTurnsCnt++
                    }
                }
            }
        }

        val (bScore, _) = computeSingleBattleCoachScoreKt(isWin, audit)
        battleScores.add(bScore)
        if (isLoss) {
            lossBreakdowns.add(
                buildSingleLossBreakdownKt(
                    entry = entry,
                    battleIndexInSet = bIdx + 1,
                    battleScore = bScore,
                    audit = audit
                )
            )
        }

        for (th in mt.throws) {
            if ((th.verdict == "ALIGNMENT_LEAK" || th.verdict == "SUBOPTIMAL") && th.avoidableTurnsLeaked > 0) {
                timingLeakExamples.add(th.avoidableTurnsLeaked to "#${bIdx + 1} vs ${th.oppSpecies} (-${th.avoidableTurnsLeaked}T)")
            }
        }

        var hasSevereBlunder = false
        for (inf in infs) {
            when (inf.verdict) {
                "BLUNDER" -> { blunderCount++; hasSevereBlunder = true }
                "INACCURACY" -> inaccuracyCount++
                "BRILLIANT" -> brilliantCount++
                "SOUND_EV_PUNISH" -> soundEvPunishCount++
            }
            if (inf.actualSummary.contains("swap-in")) caughtThrowCount++
            else if (inf.actualSummary.startsWith("Threw resisted ") || inf.actualSummary.startsWith("Overkilled ")) wastedMoveCount++
            val snap = inf.stateSnapshot
            val uSlotIdx = snap?.uIdx ?: 0
            val closerName = entry.userPokemon.getOrNull(2)?.trim().orEmpty()
            val uMon = (if (snap != null) entry.userPokemon.getOrNull(snap.uIdx) else null)
                ?.trim()?.ifEmpty { null }
                ?: entry.userPokemon.firstOrNull().orEmpty().trim()
            val oMon = (if (snap != null) entry.opponents.getOrNull(snap.oIdx) else null)
                ?.trim()?.ifEmpty { null }
                ?: entry.opponents.firstOrNull().orEmpty().ifBlank { "Opponent" }
            val uHpBefore: Int? = snap?.uHp?.getOrNull(snap.uIdx)
            val uShBefore: Int? = snap?.uSh
            val moveName = coachExtractCleanMoveNameKt(inf.actualSummary)

            val isErr = inf.verdict == "BLUNDER" || inf.verdict == "INACCURACY"
            if (isErr || inf.deltaFog <= -0.05 || inf.verdict == "SOUND_EV_PUNISH") {
                val cTag = inferCausalTagFromInflectionKt(inf)
                val bkt = causalBuckets.getOrPut(cTag) { SetCausalBucketKt() }
                bkt.count++
                if (isLoss) bkt.lossCount++
                val imp = kotlin.math.abs(min(0.0, if (inf.verdict == "SOUND_EV_PUNISH") inf.deltaHind else inf.deltaFog))
                bkt.deltaSum += imp
                val candLesson = condenseCoachTextKt(
                    inf.altWhy?.takeIf { it.isNotBlank() } ?: inf.actualWhy?.takeIf { it.isNotBlank() } ?: inf.bestAltSummary.ifBlank { inf.actualSummary },
                    140
                )
                if (imp > bkt.bestImpact && candLesson.isNotBlank()) {
                    bkt.bestImpact = imp
                    bkt.bestLesson = candLesson
                }
            }
            if (isErr && inf.kind == "SHIELD") {
                shieldBlunders++
                overShieldCount++
                overShieldSpots.add(
                    DirectionalSpotKt(bIdx + 1, isLoss, inf.tSec, uMon, oMon, uSlotIdx, closerName, uHpBefore, uShBefore, moveName, inf.deltaFog, inf.actualSummary, inf.bestAltSummary)
                )
            } else if (isErr && inf.kind == "NO_SHIELD") {
                shieldBlunders++
                missedShieldCount++
                missedShieldSpots.add(
                    DirectionalSpotKt(bIdx + 1, isLoss, inf.tSec, uMon, oMon, uSlotIdx, closerName, uHpBefore, uShBefore, moveName, inf.deltaFog, inf.actualSummary, inf.bestAltSummary)
                )
            } else if (isErr && inf.kind == "SWAP") {
                swapBlunders++
                swapErrSpots.add(
                    DirectionalSpotKt(bIdx + 1, isLoss, inf.tSec, uMon, oMon, uSlotIdx, closerName, uHpBefore, uShBefore, moveName, inf.deltaFog, inf.actualSummary, inf.bestAltSummary)
                )
            }
            if (inf.kind == "CHARGED_THROW") timingLeakInflections++

            momentCandidates.add(
                OverlayService.SetHighlightMomentKt(
                    battleId = entry.id,
                    battleIndexInSet = bIdx + 1,
                    opponentLead = entry.opponents.firstOrNull().orEmpty().ifBlank { "Opponent" },
                    result = entry.result,
                    tSec = inf.tSec,
                    kind = inf.kind,
                    verdict = inf.verdict,
                    badge = inf.badge,
                    deltaFog = inf.deltaFog,
                    deltaHind = inf.deltaHind,
                    headline = inf.actualSummary,
                    bestAltSummary = inf.bestAltSummary,
                    userPokemonName = uMon,
                    oppPokemonName = oMon,
                    userHpBeforePct = uHpBefore,
                    userShieldsBefore = uShBefore,
                    moveName = moveName,
                    stateSnapshot = inf.stateSnapshot
                )
            )
        }
        if (isLoss && (hasSevereBlunder || mt.avoidableTurnsLeaked >= 3)) {
            estimatedWinsSwungByLeaks++
        }
    }

    if (!anyTelemetry) return null
    overShieldSpots.sortBy { it.deltaFog }
    missedShieldSpots.sortBy { it.deltaFog }
    swapErrSpots.sortBy { it.deltaFog }
    timingLeakExamples.sortByDescending { it.first }
    lossBreakdowns.sortWith(
        compareByDescending<OverlayService.SetLossBreakdownItemKt> { it.bmfPct ?: 50 }
            .thenBy { it.battleScore }
    )

    val timingAccuracyPct = if (eligibleThrows > 0) ((optimalOrTacticalThrows * 100.0) / eligibleThrows).roundToInt() else 0
    val timingGrade = when {
        eligibleThrows == 0 -> "N/A"
        totalAvoidableTurnsLeaked == 0 && timingAccuracyPct >= 95 -> "S"
        timingAccuracyPct >= 82 && totalAvoidableTurnsLeaked <= 3 -> "A"
        timingAccuracyPct >= 68 && totalAvoidableTurnsLeaked <= 6 -> "B"
        timingAccuracyPct >= 50 -> "C"
        else -> "D"
    }
    val setScore = if (battleScores.isNotEmpty()) {
        battleScores.average().roundToInt().coerceIn(25, 100)
    } else 85
    val setGrade = when {
        setScore >= 91 -> "S"
        setScore >= 81 -> "A"
        setScore >= 70 -> "B"
        setScore >= 58 -> "C"
        else -> "D"
    }
    val avgSwapReactionSec: Double? = if (swapReactCnt > 0) {
        ((swapReactSum / swapReactCnt) * 10.0).roundToInt() / 10.0
    } else null
    val avgSwapPostLockTurns: Double? = if (swapLockTurnsCnt > 0) {
        ((swapLockTurnsSum.toDouble() / swapLockTurnsCnt) * 10.0).roundToInt() / 10.0
    } else null

    val primaryHabit = when {
        shieldBlunders >= 2 || (shieldBlunders >= 1 && shieldBlunders >= swapBlunders && totalAvoidableTurnsLeaked < 4) -> "SHIELD_DISCIPLINE"
        totalAvoidableTurnsLeaked >= 3 || (eligibleThrows >= 3 && timingAccuracyPct < 75) -> "FAST_MOVE_ALIGNMENT"
        swapBlunders >= 1 -> "SAFE_SWAP_PIVOT"
        soundEvPunishCount >= 1 && blunderCount == 0 -> "BACKLINE_RNG_VARIANCE"
        else -> "CHAMPIONSHIP_EXECUTION"
    }

    val coachingHeadline = when {
        overShieldCount > 0 && missedShieldCount > 0 ->
            "🛡️ $overShieldCount Over-Shield${if (overShieldCount == 1) "" else "s"} & $missedShieldCount Missed Shield${if (missedShieldCount == 1) "" else "s"} (${wins}W-${losses}L)"
        overShieldCount > 0 ->
            "🛡️ Used Shield & Shouldn't ${overShieldCount}x (${wins}W-${losses}L)"
        missedShieldCount > 0 ->
            "💥 Held Shield & Needed It ${missedShieldCount}x (${wins}W-${losses}L)"
        primaryHabit == "FAST_MOVE_ALIGNMENT" ->
            "⏱️ Fast-Move Timing Leaked ${totalAvoidableTurnsLeaked}T Across ${entries.size} Battles (${wins}W-${losses}L)"
        primaryHabit == "SAFE_SWAP_PIVOT" ->
            "🔄 Safe-Swap Alignment Cost $swapBlunders Pivot${if (swapBlunders == 1) "" else "s"} (${wins}W-${losses}L)"
        primaryHabit == "BACKLINE_RNG_VARIANCE" ->
            "🎲 Strong Process Punished by Off-Meta Backline (${soundEvPunishCount}x • ${wins}W-${losses}L)"
        else ->
            "✅ Clean Fundamentals Across ${entries.size} Battles (${wins}W-${losses}L • Grade $setGrade)"
    }

    val bullets: MutableList<String> = mutableListOf()
    if (overShieldSpots.isNotEmpty()) {
        val topStr = overShieldSpots.take(2).joinToString(" · ") { s ->
            val monLbl = s.uMon.ifEmpty { "Active" }
            val hpTag = s.uHpBefore?.let { " ($it% HP)" } ?: ""
            "$monLbl$hpTag shielded ${s.oMon}'s ${s.moveName} (#${s.bNum} @${s.tSec.roundToInt()}s, ${(s.deltaFog * 100.0).roundToInt()}%)"
        }
        val extra = if (overShieldCount > 2) " +${overShieldCount - 2} more" else ""
        bullets.add("Used Shield & Shouldn't (${overShieldCount}x): $topStr$extra")
    }
    if (missedShieldSpots.isNotEmpty()) {
        val topStr = missedShieldSpots.take(2).joinToString(" · ") { s ->
            val monLbl = s.uMon.ifEmpty { "Active" }
            val shTag = s.uShBefore?.let { " (${it}S held)" } ?: ""
            val lTag = if (s.isLoss) " Loss" else ""
            "$monLbl$shTag tanked ${s.oMon}'s ${s.moveName} (#${s.bNum}$lTag @${s.tSec.roundToInt()}s, ${(s.deltaFog * 100.0).roundToInt()}%)"
        }
        val extra = if (missedShieldCount > 2) " +${missedShieldCount - 2} more" else ""
        bullets.add("Held Shield & Needed It (${missedShieldCount}x): $topStr$extra")
    }
    if (swapErrSpots.isNotEmpty()) {
        val topStr = swapErrSpots.take(2).joinToString(" · ") { s ->
            val lTag = if (s.isLoss) " Loss" else ""
            "#${s.bNum}$lTag @${s.tSec.roundToInt()}s ${s.headline} (${(s.deltaFog * 100.0).roundToInt()}%) → ${s.bestAltSummary}"
        }
        bullets.add("Costly Swap (${swapBlunders}x): $topStr")
    }
    if (caughtThrowCount > 0 || wastedMoveCount > 0) {
        val partsCw: MutableList<String> = mutableListOf()
        if (caughtThrowCount > 0) partsCw.add("${caughtThrowCount}× threw into opp swap-in")
        if (wastedMoveCount > 0) partsCw.add("${wastedMoveCount}× resisted/overkill move")
        bullets.add("Energy Efficiency: ${partsCw.joinToString(" · ")}.")
    }
    if (eligibleThrows > 0) {
        val exStr = if (timingLeakExamples.isNotEmpty()) {
            ": " + timingLeakExamples.take(2).joinToString(", ") { it.second }
        } else ""
        bullets.add("Timing $timingGrade ($timingAccuracyPct% Opt, -${totalAvoidableTurnsLeaked}T leaked$exStr / +${totalFreeTurnsDenied}T denied).")
    }
    if (soundEvPunishCount > 0 && bullets.size < 3) {
        bullets.add("Backline Variance (${soundEvPunishCount}x): Solid Fog-of-War plays were punished by unrevealed off-meta 3rds.")
    }
    if (brilliantCount > 0 && bullets.size < 4 && overShieldCount == 0 && missedShieldCount == 0) {
        bullets.add("Generated $brilliantCount clutch high-EV decision${if (brilliantCount == 1) "" else "s"} with zero costly shield blunders.")
    }

    val setDeltaSummary = if (previousSetReport != null) {
        val tTrend = if (totalAvoidableTurnsLeaked <= previousSetReport.totalAvoidableTurnsLeaked) "✅" else "⚠️"
        "📈 vs Set #${previousSetReport.setNumberInDay}: Timing ${previousSetReport.timingAccuracyPct}%→${timingAccuracyPct}% (-${previousSetReport.totalAvoidableTurnsLeaked}T→-${totalAvoidableTurnsLeaked}T $tTrend) · Over-Shields ${previousSetReport.overShieldCount}→$overShieldCount · Missed ${previousSetReport.missedShieldCount}→$missedShieldCount"
    } else ""

    val sameMonOver = overShieldSpots.firstOrNull { o ->
        o.uMon.isNotBlank() && missedShieldSpots.any { m -> coachCleanSpeciesKeyKt(m.uMon) == coachCleanSpeciesKeyKt(o.uMon) }
    }
    val nextSetCue = when {
        sameMonOver != null -> {
            val sameMonMiss = missedShieldSpots.first { m -> coachCleanSpeciesKeyKt(m.uMon) == coachCleanSpeciesKeyKt(sameMonOver.uMon) }
            val hpB = sameMonOver.uHpBefore
            val hpThresh = if (hpB != null && hpB >= 55) " above ${(hpB - 15).coerceIn(45, 65)}% HP" else " while healthy"
            "🎯 Next-Set Cue: Delay shielding on ${sameMonOver.uMon} — tank early hits$hpThresh so you keep a shield for KO range (${sameMonMiss.moveName})."
        }
        overShieldCount >= missedShieldCount && overShieldSpots.isNotEmpty() -> {
            val s0 = overShieldSpots.first()
            val hpPhrase = if ((s0.uHpBefore ?: 0) >= 45) " above 45% HP" else ""
            if (s0.uSlotIdx == 2) {
                "🎯 Next-Set Cue: Let ${s0.uMon.ifEmpty { "your closer" }} tank non-lethal baits$hpPhrase and save shields for lethal nuke counts."
            } else {
                val monLbl = s0.uMon.ifEmpty { "your Lead" }
                val closerLbl = s0.closerName.ifBlank { "your closer" }
                "🎯 Next-Set Cue: Let $monLbl tank non-lethal hits$hpPhrase so $closerLbl keeps ≥1 shield."
            }
        }
        missedShieldSpots.isNotEmpty() -> {
            val m0 = missedShieldSpots.first()
            "🎯 Next-Set Cue: Respect ${m0.moveName} on ${m0.uMon.ifEmpty { "your win-con" }} — spend shields before fainting with shields unused."
        }
        swapErrSpots.isNotEmpty() ->
            "🎯 Next-Set Cue: ${swapErrSpots.first().bestAltSummary} instead of locking a fragile counter-swap clock."
        totalAvoidableTurnsLeaked >= 3 ->
            "🎯 Next-Set Cue: Pause 1 extra fast attack off alignment before throwing charged moves unless lethal or anti-KO."
        else ->
            "🎯 Next-Set Cue: Keep matching this shield & fast-move discipline."
    }

    val leaksFirst: List<OverlayService.SetHighlightMomentKt> = momentCandidates
        .filter { it.verdict == "BLUNDER" || it.verdict == "INACCURACY" }
        .sortedBy { it.deltaFog }
    val positives: List<OverlayService.SetHighlightMomentKt> = momentCandidates
        .filter { it.verdict != "BLUNDER" && it.verdict != "INACCURACY" }
        .sortedByDescending { max(kotlin.math.abs(it.deltaFog), kotlin.math.abs(it.deltaHind) * 0.85) }
    val topMoments: List<OverlayService.SetHighlightMomentKt> =
        (leaksFirst.take(maxOf(4, 5 - positives.size)) + positives).take(5)

    // Calm Set-level Tilt / Bad-BMF-Luck Nudge (suppressed on normal sets)
    var setBmfSum = 0.0
    var setWaeSum = 0.0
    var setWSum = 0.0
    var setRankedCount = 0
    var setEqSum = 0.0
    var setEqWSum = 0.0
    var setEqAudited = 0
    var rapidPostLossCount = 0
    for (i in entries.indices) {
        val e = entries[i]
        val q = resolveLogEntryQualityStatic(e, cacheOnly = true) ?: e.quality
        val pPre = q?.pPre ?: e.bmfScore
        val execWae = q?.execWae ?: e.execWae
        val wt = q?.weight ?: if (pPre != null) 1.0 else 0.0
        if (pPre != null && execWae != null && wt > 0.0) {
            setBmfSum += wt * pPre
            setWaeSum += wt * execWae
            setWSum += wt
            setRankedCount++
        }
        val eqRes = computeBattleDecisionQualityEqStatic(e.coachAudit)
        if (eqRes.eqAvailable && eqRes.eqRaw != null) {
            val ew = if (wt > 0.0) wt else 1.0
            setEqSum += ew * eqRes.eqRaw
            setEqWSum += ew
            setEqAudited++
        }
        if (i > 0 && entries[i - 1].result.equals("LOSS", ignoreCase = true)) {
            val dur = e.battleDurationSec
            val deltaSec = (e.timestampMs - entries[i - 1].timestampMs) / 1000.0
            if (dur != null && dur in 20.0..360.0 && deltaSec > 0.0 && deltaSec <= 1800.0) {
                val restSec = deltaSec - dur
                if (restSec >= -15.0 && restSec < 45.0) {
                    rapidPostLossCount++
                }
            }
        }
    }
    val avgSetBmf = if (setWSum > 0.0) setBmfSum / setWSum else null
    val avgSetWae = if (setWSum > 0.0) setWaeSum / setWSum else null
    val avgSetEq = if (setEqWSum > 0.0) setEqSum / setEqWSum else null
    val tiltOrLuckNudge: OverlayService.SetTiltOrLuckNudgeKt? = when {
        losses >= 3 && setRankedCount >= 3 && avgSetBmf != null && avgSetWae != null &&
            avgSetBmf < 0.44 && blunderCount <= 1 &&
            (avgSetWae >= -0.02 || (setEqAudited >= 3 && avgSetEq != null && avgSetEq >= 86.0)) -> {
            val bmfStr = String.format(java.util.Locale.US, "%.1f", avgSetBmf * 100.0)
            val waePct = avgSetWae * 100.0
            val waeStr = (if (waePct >= 0.0) "+" else "") + String.format(java.util.Locale.US, "%.1f", waePct)
            OverlayService.SetTiltOrLuckNudgeKt(
                kind = "BAD_LUCK_STAY_COURSE",
                badge = "🍀 Bad Matchup Luck — Stay the Course",
                message = "Avg BMF was $bmfStr% across this set while your Execution WAE held steady ($waeStr%). Tough alignment RNG — don't panic-swap your team."
            )
        }
        losses >= 3 && rapidPostLossCount >= 2 && avgSetWae != null && avgSetWae <= -0.08 -> {
            val waeStr = String.format(java.util.Locale.US, "%.1f", avgSetWae * 100.0)
            OverlayService.SetTiltOrLuckNudgeKt(
                kind = "RAPID_REQUEUE_TILT",
                badge = "⏱️ Rapid Requeue Dip",
                message = "Queued ${rapidPostLossCount}× within <45s after losses with $waeStr% avg WAE. A 5–10m breather between tough games helps reset rhythm."
            )
        }
        setNumberInDay >= 4 && losses >= 3 && avgSetWae != null && avgSetWae <= -0.08 &&
            (blunderCount >= 2 || (eligibleThrows >= 3 && timingAccuracyPct < 70)) -> {
            val waeStr = String.format(java.util.Locale.US, "%.1f", avgSetWae * 100.0)
            OverlayService.SetTiltOrLuckNudgeKt(
                kind = "SET_FATIGUE",
                badge = "🔋 Late-Set Fatigue (Set #$setNumberInDay)",
                message = "Execution ($waeStr% WAE) and decision sharpness dipped in Set #$setNumberInDay. Consider pausing before queuing another set."
            )
        }
        else -> null
    }

    val causalLabelsKt: Map<String, String> = mapOf(
        "SHIELD_CASCADE" to "Shield Deprivation / Endgame Cascade",
        "SWITCH_LOCK" to "Switch-Lock / Alignment Cascade",
        "TEMPO_FLIP" to "Energy & Pacing Threshold Flip",
        "ENERGY_WASTE" to "Wasted Energy / Missed Farm-Down",
        "BACKLINE_PUNISH" to "Unrevealed Backline Coverage Punish"
    )
    val causalRootCauses: List<OverlayService.SetCausalRootCauseItemKt> = causalBuckets.entries
        .sortedWith(compareByDescending<Map.Entry<String, SetCausalBucketKt>> { it.value.lossCount }
            .thenByDescending { it.value.count }
            .thenByDescending { it.value.deltaSum })
        .take(4)
        .map { (tag, st) ->
            val lbl = causalLabelsKt[tag] ?: "Endgame Swing"
            OverlayService.SetCausalRootCauseItemKt(
                tag = tag,
                label = lbl,
                count = st.count,
                lossCount = st.lossCount,
                avgDeltaPct = if (st.count > 0) ((st.deltaSum * 100.0) / st.count).roundToInt().toDouble() else 0.0,
                topLesson = st.bestLesson.ifBlank { "Review ${lbl.lowercase()} turning points" }
            )
        }

    return OverlayService.SetCoachAuditReportKt(
        setId = setId,
        setNumberInDay = setNumberInDay,
        league = entries.firstOrNull { it.league.isNotBlank() }?.league ?: "GREAT LEAGUE",
        battleIds = entries.map { it.id },
        isCompleteSet = entries.size >= 5,
        wins = wins,
        losses = losses,
        recordLabel = "${wins}W-${losses}L",
        setScore = setScore,
        setGrade = setGrade,
        simDepth = if (minSimDepth > 0) minSimDepth else 2,
        timingGrade = timingGrade,
        eligibleThrows = eligibleThrows,
        optimalOrTacticalThrows = optimalOrTacticalThrows,
        timingAccuracyPct = timingAccuracyPct,
        totalAvoidableTurnsLeaked = totalAvoidableTurnsLeaked,
        totalFreeTurnsDenied = totalFreeTurnsDenied,
        blunderCount = blunderCount,
        inaccuracyCount = inaccuracyCount,
        brilliantCount = brilliantCount,
        soundEvPunishCount = soundEvPunishCount,
        shieldBlunders = shieldBlunders,
        overShieldCount = overShieldCount,
        missedShieldCount = missedShieldCount,
        swapBlunders = swapBlunders,
        caughtThrowCount = caughtThrowCount,
        wastedMoveCount = wastedMoveCount,
        timingLeakInflections = timingLeakInflections,
        estimatedWinsSwungByLeaks = estimatedWinsSwungByLeaks,
        trueOppSwapsCount = trueOppSwapsCount,
        counterSwapCount = counterSwapCount,
        chipPivotCount = chipPivotCount,
        stayedInCount = stayedInCount,
        avgSwapReactionSec = avgSwapReactionSec,
        avgSwapPostLockTurns = avgSwapPostLockTurns,
        primaryHabit = primaryHabit,
        coachingHeadline = coachingHeadline,
        coachingBullets = bullets.take(4),
        setDeltaSummary = setDeltaSummary,
        nextSetCue = nextSetCue,
        tiltOrLuckNudge = tiltOrLuckNudge,
        topMoments = topMoments,
        causalRootCauses = causalRootCauses,
        lossBreakdowns = lossBreakdowns
    )
}

internal fun OverlayService.Companion.computeTeamStrategyPlaybookStatic(
    teamSlots: List<String>,
    archetype: String,
    safeSwapBr: Int,
    matchedEntries: List<BattleLogEntry>
): OverlayService.TeamStrategyPlaybookKt? {
    if (matchedEntries.size < 2) return null

    val slotNames: List<String> = listOf(
        teamSlots.getOrNull(0)?.trim().orEmpty().ifBlank { "Lead" },
        teamSlots.getOrNull(1)?.trim().orEmpty().ifBlank { "Safe Swap" },
        teamSlots.getOrNull(2)?.trim().orEmpty().ifBlank { "Closer" }
    )
    val slotKeys: List<String> = slotNames.map { coachCleanSpeciesKeyKt(it) }
    val arch = archetype.uppercase().ifBlank { "ABC" }

    val newestFirst: List<BattleLogEntry> = matchedEntries.sortedByDescending { it.timestampMs }
    val windowEntries: List<BattleLogEntry> = newestFirst.take(25)
    val windowCount = windowEntries.size
    val recentEntries: List<BattleLogEntry> = windowEntries.take(minOf(10, windowCount))
    val priorEntries: List<BattleLogEntry> = if (windowCount > 10) windowEntries.drop(10) else emptyList()
    val latest5Entries: List<BattleLogEntry> = windowEntries.take(minOf(5, windowCount))
    val priorMidEntries: List<BattleLogEntry> = if (windowCount > 5) windowEntries.drop(5) else emptyList()

    data class PlaybookBlockStatsKt(
        val count: Int,
        val wins: Int,
        val losses: Int,
        val auditedBattles: Int,
        val eligibleThrows: Int,
        val optThrows: Int,
        val avoidableTurnsLeaked: Int,
        val timingPct: Int,
        val grade: String,
        val overShields: Int,
        val missedShields: Int,
        val swapBlunders: Int,
        val overPerSet: Double,
        val missedPerSet: Double,
        val leakedPerSet: Double
    )

    fun summarizePlaybookBlock(block: List<BattleLogEntry>): PlaybookBlockStatsKt {
        var bWins = 0
        var bLosses = 0
        var auditedBattles = 0
        var eligibleThrows = 0
        var optThrows = 0
        var avoidableTurnsLeaked = 0
        var blunders = 0
        var inaccuracies = 0
        var brilliants = 0
        var overShields = 0
        var missedShields = 0
        var swapBlunders = 0
        var totalBattlePen = 0

        for (b in block) {
            val bIsWin = b.result.equals("WIN", ignoreCase = true)
            if (bIsWin) bWins++
            else if (b.result.equals("LOSS", ignoreCase = true)) bLosses++

            val audit = b.coachAudit?.takeIf { it.schemaVer >= 1 } ?: continue
            auditedBattles++

            val mt = audit.moveTiming
            if (mt.eligibleCount > 0) {
                eligibleThrows += mt.eligibleCount
                optThrows += mt.optimalCount + mt.tacticalOverrideCount
            }
            avoidableTurnsLeaked += mt.avoidableTurnsLeaked

            var bPen = 0.0
            val minCurveFog = audit.winProbCurve.minOfOrNull { it.wFog } ?: 0.5
            bPen += mt.avoidableTurnsLeaked.toDouble() * 4.0 * (if (bIsWin && minCurveFog >= 0.70) 0.5 else 1.0)

            for (inf in audit.inflections) {
                val isErr = inf.verdict == "BLUNDER" || inf.verdict == "INACCURACY"
                val cushionMult = if (bIsWin && inf.wAfterFog >= 0.70) 0.5 else 1.0
                when (inf.verdict) {
                    "BLUNDER" -> { blunders++; bPen += 22.0 * cushionMult }
                    "INACCURACY" -> { inaccuracies++; bPen += 9.0 * cushionMult }
                    "BRILLIANT" -> { brilliants++; bPen -= 4.0 }
                }
                when {
                    inf.kind == "SHIELD" && isErr -> overShields++
                    inf.kind == "NO_SHIELD" && isErr -> missedShields++
                    inf.kind == "SWAP" && isErr -> swapBlunders++
                }
            }
            totalBattlePen += bPen.roundToInt().coerceIn(-8, 30)
        }

        val timingPct = if (eligibleThrows > 0) ((optThrows * 100.0) / eligibleThrows).roundToInt() else -1
        val grade = if (auditedBattles == 0) {
            "N/A"
        } else {
            val penPer5 = (totalBattlePen * 5.0) / auditedBattles
            val score = (100.0 - penPer5).roundToInt().coerceIn(0, 100)
            when {
                score >= 92 -> "S"
                score >= 80 -> "A"
                score >= 66 -> "B"
                score >= 50 -> "C"
                else -> "D"
            }
        }
        val overPerSet = if (auditedBattles > 0) (overShields * 5.0) / auditedBattles else 0.0
        val missedPerSet = if (auditedBattles > 0) (missedShields * 5.0) / auditedBattles else 0.0
        val leakedPerSet = if (auditedBattles > 0) (avoidableTurnsLeaked * 5.0) / auditedBattles else 0.0

        return PlaybookBlockStatsKt(
            count = block.size,
            wins = bWins,
            losses = bLosses,
            auditedBattles = auditedBattles,
            eligibleThrows = eligibleThrows,
            optThrows = optThrows,
            avoidableTurnsLeaked = avoidableTurnsLeaked,
            timingPct = timingPct,
            grade = grade,
            overShields = overShields,
            missedShields = missedShields,
            swapBlunders = swapBlunders,
            overPerSet = overPerSet,
            missedPerSet = missedPerSet,
            leakedPerSet = leakedPerSet
        )
    }

    val recentBlock = summarizePlaybookBlock(recentEntries)
    val priorBlock = summarizePlaybookBlock(priorEntries)
    val latest5Block = summarizePlaybookBlock(latest5Entries)
    val priorMidBlock = summarizePlaybookBlock(priorMidEntries)
    val winBlock = summarizePlaybookBlock(windowEntries)

    var wins = 0
    var losses = 0
    val recentW = recentBlock.wins
    val recentL = recentBlock.losses
    val latest5W = latest5Block.wins
    val latest5L = latest5Block.losses
    var auditedBattlesCount = 0

    var favW = 0; var favL = 0; var neuW = 0; var neuL = 0; var negW = 0; var negL = 0
    var favWinW = 0.0; var favLossW = 0.0; var negWinW = 0.0; var negLossW = 0.0
    var recentFavW = 0; var recentFavL = 0
    var earlySwapBadW = 0.0; var earlySwapGoodW = 0.0

    val overW = DoubleArray(3); val missedW = DoubleArray(3); val smartW = DoubleArray(3)
    val overRaw = IntArray(3); val missedRaw = IntArray(3)
    val overRecentRaw = IntArray(3); val overPriorRaw = IntArray(3)
    val missedRecentRaw = IntArray(3); val missedPriorRaw = IntArray(3)
    val overHpWSum = DoubleArray(3); val missedHpWSum = DoubleArray(3)
    val favLossOverSlotW = DoubleArray(3); val favLossMissedSlotW = DoubleArray(3); var favLossSwapW = 0.0

    var timingOptW = 0.0; var timingEligW = 0.0
    data class TimingSpotAccumKt(
        var w: Double,
        var recentW: Double,
        val opp: String,
        val mon: String,
        var turns: Int,
        var recentTurns: Int
    )
    val timingLeakBySpot: MutableMap<String, TimingSpotAccumKt> = mutableMapOf()
    data class OppThreatAccumKt(
        val name: String,
        var w: Int,
        var l: Int,
        var recentW: Int,
        var recentL: Int,
        var winW: Double,
        var lossW: Double
    )
    val oppStats: MutableMap<String, OppThreatAccumKt> = mutableMapOf()

    fun findSlotIdx(monName: String?, fallbackIdx: Int): Int {
        val k = coachCleanSpeciesKeyKt(monName)
        if (k.isNotEmpty()) {
            val idx = slotKeys.indexOfFirst { sk -> sk.isNotEmpty() && (sk == k || sk.contains(k) || k.contains(sk)) }
            if (idx >= 0) return idx
        }
        return fallbackIdx.coerceIn(0, 2)
    }

    for ((i, entry) in windowEntries.withIndex()) {
        val isRecent2Sets = i < 10
        val w = Math.pow(0.88, i.toDouble())

        val isWin = entry.result.equals("WIN", ignoreCase = true)
        val isLoss = entry.result.equals("LOSS", ignoreCase = true)
        if (isWin) wins++ else if (isLoss) losses++

        val lmU = entry.leadMatchup.uppercase()
        when (lmU) {
            "FAVORABLE" -> if (isWin) {
                favW++; favWinW += w
                if (isRecent2Sets) recentFavW++
            } else if (isLoss) {
                favL++; favLossW += w
                if (isRecent2Sets) recentFavL++
            }
            "NEGATIVE" -> if (isWin) {
                negW++; negWinW += w
            } else if (isLoss) {
                negL++; negLossW += w
            }
            else -> if (isWin) neuW++ else if (isLoss) neuL++
        }

        val seenOpps: MutableSet<String> = mutableSetOf()
        for (rawOpp in entry.opponents) {
            val oppK = coachCleanSpeciesKeyKt(rawOpp)
            if (oppK.isEmpty() || !seenOpps.add(oppK)) continue
            val cur = oppStats.getOrPut(oppK) { OppThreatAccumKt(rawOpp.trim(), 0, 0, 0, 0, 0.0, 0.0) }
            if (isWin) {
                cur.w++; cur.winW += w
                if (isRecent2Sets) cur.recentW++
            } else if (isLoss) {
                cur.l++; cur.lossW += w
                if (isRecent2Sets) cur.recentL++
            }
        }

        // ANR GUARD: Read ONLY cached coachAudit (never compute synchronously on UI thread)
        val audit = entry.coachAudit?.takeIf { it.schemaVer >= 1 } ?: continue
        auditedBattlesCount++

        val mt = audit.moveTiming
        if (mt.eligibleCount > 0) {
            timingEligW += mt.eligibleCount.toDouble() * w
            timingOptW += (mt.optimalCount + mt.tacticalOverrideCount).toDouble() * w
            for (th in mt.throws) {
                if ((th.verdict == "ALIGNMENT_LEAK" || th.verdict == "SUBOPTIMAL") && th.avoidableTurnsLeaked > 0) {
                    val k = "${th.oppSpecies}_${th.moveName}"
                    val acc = timingLeakBySpot.getOrPut(k) {
                        TimingSpotAccumKt(0.0, 0.0, th.oppSpecies.ifBlank { "Opp" }, th.moveName.ifBlank { "Charged" }, 0, 0)
                    }
                    acc.w += th.avoidableTurnsLeaked.toDouble() * w
                    acc.turns += th.avoidableTurnsLeaked
                    if (isRecent2Sets) {
                        acc.recentW += th.avoidableTurnsLeaked.toDouble() * w
                        acc.recentTurns += th.avoidableTurnsLeaked
                    }
                }
            }
        }

        for (inf in audit.inflections) {
            val snap = inf.stateSnapshot
            val monFromEntry = if (snap != null) entry.userPokemon.getOrNull(snap.uIdx) else entry.userPokemon.firstOrNull()
            val sIdx = findSlotIdx(monFromEntry, snap?.uIdx ?: 0)
            val isErr = inf.verdict == "BLUNDER" || inf.verdict == "INACCURACY"
            when {
                inf.kind == "SHIELD" && isErr -> {
                    overW[sIdx] += w
                    overRaw[sIdx]++
                    if (isRecent2Sets) overRecentRaw[sIdx]++ else overPriorRaw[sIdx]++
                    val hpB = snap?.uHp?.getOrNull(snap.uIdx)?.toDouble() ?: 50.0
                    overHpWSum[sIdx] += hpB * w
                    if (lmU == "FAVORABLE" && isLoss) favLossOverSlotW[sIdx] += w
                }
                inf.kind == "SHIELD" && inf.deltaFog >= 0.08 -> smartW[sIdx] += w
                inf.kind == "NO_SHIELD" && isErr -> {
                    missedW[sIdx] += w
                    missedRaw[sIdx]++
                    if (isRecent2Sets) missedRecentRaw[sIdx]++ else missedPriorRaw[sIdx]++
                    val hpM = snap?.uHp?.getOrNull(snap.uIdx)?.toDouble() ?: 35.0
                    missedHpWSum[sIdx] += hpM * w
                    if (lmU == "FAVORABLE" && isLoss) favLossMissedSlotW[sIdx] += w
                }
                inf.kind == "SWAP" -> {
                    if (isErr && lmU == "FAVORABLE" && isLoss) favLossSwapW += w
                    if (inf.tSec <= 35.0) {
                        if (isErr && inf.bestAltSummary.contains("stay in", ignoreCase = true)) earlySwapBadW += w
                        else if (!isErr && inf.deltaFog >= 0.10) earlySwapGoodW += w
                    }
                }
            }
        }
    }

    val hasPriorAudited = windowCount > 10 && recentBlock.auditedBattles >= 3 && priorBlock.auditedBattles >= 2
    fun isOverCleaned(s: Int): Boolean = hasPriorAudited && (
        (overRecentRaw[s] == 0 && overPriorRaw[s] >= 2) ||
            (overRecentRaw[s] <= 1 && recentBlock.auditedBattles >= 6 && overPriorRaw[s] >= 4)
        )
    fun isMissCleaned(s: Int): Boolean = hasPriorAudited && (
        (missedRecentRaw[s] == 0 && missedPriorRaw[s] >= 2) ||
            (missedRecentRaw[s] <= 1 && recentBlock.auditedBattles >= 6 && missedPriorRaw[s] >= 4)
        )

    val activeOverScore = DoubleArray(3) { s -> if (isOverCleaned(s)) 0.0 else overW[s] }
    val activeMissScore = DoubleArray(3) { s -> if (isMissCleaned(s)) 0.0 else missedW[s] }

    var bestCleanedPrior = 0
    var bestCleanedNote = ""
    for (s in 0..2) {
        if (isOverCleaned(s) && overPriorRaw[s] > bestCleanedPrior) {
            bestCleanedPrior = overPriorRaw[s]
            bestCleanedNote = "${slotNames[s]} over-shielding cleaned up (${overRecentRaw[s]}x last 2 sets vs ${overPriorRaw[s]}x prior)"
        }
        if (isMissCleaned(s) && missedPriorRaw[s] > bestCleanedPrior) {
            bestCleanedPrior = missedPriorRaw[s]
            bestCleanedNote = "${slotNames[s]} missed shields cleaned up (${missedRecentRaw[s]}x last 2 sets vs ${missedPriorRaw[s]}x prior)"
        }
    }
    val anyShieldCleaned = bestCleanedNote.isNotEmpty()
    val isTimingCleaned = hasPriorAudited &&
        priorBlock.leakedPerSet >= 2.5 &&
        recentBlock.leakedPerSet <= 0.8 &&
        recentBlock.timingPct >= 0

    var overIdx = 0
    var missedIdx = 2
    for (s in 0..2) {
        if (activeOverScore[s] > activeOverScore[overIdx]) overIdx = s
        if (activeMissScore[s] > activeMissScore[missedIdx]) missedIdx = s
    }
    var altMissIdx = -1
    for (s in 0..2) {
        if (s != overIdx && !isMissCleaned(s) && activeMissScore[s] > 0.0 &&
            (missedRecentRaw[s] >= 1 || missedRaw[s] >= 2) &&
            (altMissIdx < 0 || activeMissScore[s] > activeMissScore[altMissIdx])
        ) {
            altMissIdx = s
        }
    }

    fun fmtLeakCount(recentCnt: Int, totalCnt: Int): String =
        if (windowCount > 10 && recentCnt >= 2) "🔥 ${recentCnt}x in last 2 sets (${totalCnt}x/${windowCount}G)"
        else "${totalCnt}x"

    val cleanedTail = if (anyShieldCleaned) " · ✅ $bestCleanedNote" else ""
    val shieldRuleLine = when {
        activeOverScore[overIdx] > 0.0 && activeMissScore[missedIdx] > 0.0 && overIdx == missedIdx -> {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val avgMissHp = (missedHpWSum[missedIdx] / max(0.01, missedW[missedIdx])).roundToInt()
            val overLbl = fmtLeakCount(overRecentRaw[overIdx], overRaw[overIdx])
            val missLbl = fmtLeakCount(missedRecentRaw[missedIdx], missedRaw[missedIdx])
            val altSuffix = if (altMissIdx >= 0) "; also keep ≥1S for ${slotNames[altMissIdx]} (${missedRaw[altMissIdx]}x missed)" else ""
            if (avgOverHp > avgMissHp + 8) {
                "${slotNames[overIdx]} shield-timing flip: tank early hits while healthy ($overLbl at avg $avgOverHp% HP) so you save that shield for KO range ($missLbl dropped holding shields at avg $avgMissHp% HP)$altSuffix$cleanedTail."
            } else {
                val altShort = if (altMissIdx >= 0) "; also keep ≥1S for ${slotNames[altMissIdx]}" else ""
                "${slotNames[overIdx]} shield selection ($overLbl bait/chip shields at avg $avgOverHp% HP vs $missLbl unshielded nukes holding shields): tank low-threat moves above ~55% HP and shield nuke move counts$altShort$cleanedTail."
            }
        }
        activeOverScore[overIdx] > 0.0 && activeMissScore[missedIdx] > 0.0 -> {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val overLbl = fmtLeakCount(overRecentRaw[overIdx], overRaw[overIdx])
            val missLbl = fmtLeakCount(missedRecentRaw[missedIdx], missedRaw[missedIdx])
            "Cap ${slotNames[overIdx]} at 0–1S ($overLbl, avg $avgOverHp% HP) and reserve shields for ${slotNames[missedIdx]} ($missLbl dropped holding shields)$cleanedTail."
        }
        activeOverScore[overIdx] > 0.0 -> {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val overLbl = fmtLeakCount(overRecentRaw[overIdx], overRaw[overIdx])
            val beneficiary = if (overIdx == 2) slotNames[1] else slotNames[2]
            "${slotNames[overIdx]} over-shielded $overLbl (avg $avgOverHp% HP) — tank non-lethal hits above 45% HP so $beneficiary keeps ≥1S$cleanedTail."
        }
        activeMissScore[missedIdx] > 0.0 -> {
            val avgMissHp = (missedHpWSum[missedIdx] / max(0.01, missedW[missedIdx])).roundToInt()
            val missLbl = fmtLeakCount(missedRecentRaw[missedIdx], missedRaw[missedIdx])
            "${slotNames[missedIdx]} dropped $missLbl holding unused shields (avg $avgMissHp% HP) — spend shields before fainting with shields left$cleanedTail."
        }
        anyShieldCleaned || (hasPriorAudited && priorBlock.overShields + priorBlock.missedShields >= 2 && recentBlock.overShields + recentBlock.missedShields <= 1) -> {
            val priorTotSh = priorBlock.overShields + priorBlock.missedShields
            val recentTotSh = recentBlock.overShields + recentBlock.missedShields
            val cleanHead = bestCleanedNote.ifBlank { "Shield leaks cleaned up (${recentTotSh}x last 2 sets vs ${priorTotSh}x prior)" }
            "✅ $cleanHead — keep letting ${slotNames[0]} tank non-lethal hits above 45% HP so ${slotNames[2]} holds ≥1S."
        }
        auditedBattlesCount > 0 ->
            "Clean shield discipline ($auditedBattlesCount audited in last ${windowCount}G): keep letting ${slotNames[0]} tank non-lethal hits and preserve ≥1S for ${slotNames[2]}."
        else -> {
            val roleLbl = if (arch == "ABB") "Sweeper" else "Closer"
            "$arch baseline: let ${slotNames[0]} absorb early neutral hits so ${slotNames[2]} ($roleLbl) enters endgame with shield advantage."
        }
    }

    val favTot = favW + favL
    val favPct = if (favTot > 0) ((favW * 100.0) / favTot).roundToInt() else 0
    val favWTot = favWinW + favLossW
    val favWeightedPct = if (favWTot > 0.0) ((favWinW * 100.0) / favWTot).roundToInt() else 0
    val neuTot = neuW + neuL
    val neuPct = if (neuTot > 0) ((neuW * 100.0) / neuTot).roundToInt() else 0
    val negTot = negW + negL
    val negPct = if (negTot > 0) ((negW * 100.0) / negTot).roundToInt() else 0
    val negWTot = negWinW + negLossW
    val negWeightedPct = if (negWTot > 0.0) ((negWinW * 100.0) / negWTot).roundToInt() else 0
    val recentFavTot = recentFavW + recentFavL
    val recentFavPct = if (recentFavTot > 0) ((recentFavW * 100.0) / recentFavTot).roundToInt() else 0

    val flagFavConversion = favTot >= 3 &&
        favWeightedPct < 58 &&
        !(windowCount > 10 && recentFavTot >= 3 && recentFavPct >= 66)
    val maxFavOverW = (0..2).maxOf { s -> if (isOverCleaned(s)) 0.0 else favLossOverSlotW[s] }
    val maxFavMissedW = (0..2).maxOf { s -> if (isMissCleaned(s)) 0.0 else favLossMissedSlotW[s] }

    val leadActionTip = when {
        windowCount > 10 && favTot >= 4 && favPct < 60 && (favWeightedPct >= 66 || (recentFavTot >= 3 && recentFavPct >= 68)) && recentFavW >= 3 ->
            "✅ Winning-lead conversion surged to $recentFavW-$recentFavL ($recentFavPct%) in last 2 sets — keep protecting switch alignment and endgame shields."
        flagFavConversion -> when {
            favLossSwapW > max(maxFavOverW, maxFavMissedW) ->
                "Converting $favWeightedPct% recent-weighted of winning leads — protect switch alignment instead of counter-swapping into hard punishes."
            maxFavOverW >= maxFavMissedW && maxFavOverW > 0.0 -> {
                var fOverIdx = 0
                for (s in 1..2) {
                    val curScore = if (isOverCleaned(s)) 0.0 else favLossOverSlotW[s]
                    val bestScore = if (isOverCleaned(fOverIdx)) 0.0 else favLossOverSlotW[fOverIdx]
                    if (curScore > bestScore) fOverIdx = s
                }
                val keepIdx = if (fOverIdx == 2) 0 else 2
                "Converting $favWeightedPct% recent-weighted of winning leads — avoid early over-shields on ${slotNames[fOverIdx]} so ${slotNames[keepIdx]} keeps endgame shields."
            }
            maxFavMissedW > 0.0 -> {
                var fMissIdx = 0
                for (s in 1..2) {
                    val curScore = if (isMissCleaned(s)) 0.0 else favLossMissedSlotW[s]
                    val bestScore = if (isMissCleaned(fMissIdx)) 0.0 else favLossMissedSlotW[fMissIdx]
                    if (curScore > bestScore) fMissIdx = s
                }
                "Converting $favWeightedPct% recent-weighted of winning leads — spend shields on ${slotNames[fMissIdx]} before dropping with shields unused."
            }
            else ->
                "Converting $favWeightedPct% recent-weighted of winning leads — preserve switch timer or ≥1 shield after winning the 1v1."
        }
        negTot >= 3 && negWeightedPct < 45 -> if (earlySwapBadW > earlySwapGoodW) {
            "Solid Fav/Neu ($favPct%/$neuPct%) — main climb lever is Bad leads ($negPct%): build chip/catch energy on ${slotNames[0]} before pivoting ${slotNames[1]}."
        } else {
            "Solid Fav/Neu ($favPct%/$neuPct%) — main climb lever is Bad leads ($negPct%): pivot ${slotNames[1]} ($safeSwapBr Swap BR) promptly to flip switch or win shield advantage for ${slotNames[2]}."
        }
        negTot >= 2 && earlySwapBadW > earlySwapGoodW ->
            "Charging energy / catching with ${slotNames[0]} beat blind instant swaps to ${slotNames[1]} ($negPct% recovery on bad leads)."
        negTot >= 2 && negWeightedPct >= 50 ->
            "Strong $negPct% recovery on lost leads via ${slotNames[1]} pivot — keep leveraging switch advantage."
        negTot >= 2 ->
            "On lost leads, pivot promptly to ${slotNames[1]} ($safeSwapBr Swap BR) before surrendering two moves of energy."
        else ->
            "Preserve ${slotNames[0]} → ${slotNames[1]} energy-catch rhythm on neutral/bad leads."
    }
    val favTag = if (favTot > 0) " ($favPct%)" else ""
    val neuTag = if (neuTot > 0) " ($neuPct%)" else ""
    val negTag = if (negTot > 0) " ($negPct%)" else ""
    val leadPlanLine = "Fav $favW-$favL$favTag · Neu $neuW-$neuL$neuTag · Bad $negW-$negL$negTag — $leadActionTip"

    fun fmtRate(v: Double): String {
        val rounded = v.roundToInt()
        return if (kotlin.math.abs(v - rounded.toDouble()) < 0.05) rounded.toString() else String.format(java.util.Locale.US, "%.1f", v)
    }

    val setTrendLine = when {
        windowCount > 10 -> {
            val priorLabel = when {
                priorBlock.count > 10 -> "Prior 3 Sets (${priorBlock.count}G)"
                priorBlock.count > 5 -> "Prior 2 Sets (${priorBlock.count}G)"
                else -> "Prior ${priorBlock.count}G"
            }
            val recGradeStr = if (recentBlock.auditedBattles > 0) ", Grade ${recentBlock.grade}" else ""
            val priGradeStr = if (priorBlock.auditedBattles > 0) ", Grade ${priorBlock.grade}" else ""
            when {
                recentBlock.auditedBattles > 0 && priorBlock.auditedBattles > 0 -> {
                    val recTimingStr = if (recentBlock.timingPct >= 0) "${recentBlock.timingPct}%" else "N/A"
                    val priTimingStr = if (priorBlock.timingPct >= 0) "${priorBlock.timingPct}%" else "N/A"
                    val tArrow = if (recentBlock.leakedPerSet <= priorBlock.leakedPerSet + 0.05) "✅" else "⚠️"
                    "Last 2 Sets (${recentBlock.wins}W-${recentBlock.losses}L$recGradeStr) vs $priorLabel (${priorBlock.wins}W-${priorBlock.losses}L$priGradeStr): Timing $priTimingStr→$recTimingStr (-${fmtRate(recentBlock.leakedPerSet)}T/set $tArrow) · Over ${fmtRate(priorBlock.overPerSet)}→${fmtRate(recentBlock.overPerSet)}/set · Missed ${fmtRate(priorBlock.missedPerSet)}→${fmtRate(recentBlock.missedPerSet)}/set"
                }
                recentBlock.auditedBattles > 0 -> {
                    val recTimingStr = if (recentBlock.timingPct >= 0) "${recentBlock.timingPct}%" else "N/A"
                    "Last 2 Sets (${recentBlock.wins}W-${recentBlock.losses}L$recGradeStr): Timing $recTimingStr (-${fmtRate(recentBlock.leakedPerSet)}T/set) · ${recentBlock.overShields} Over-Shields · ${recentBlock.missedShields} Missed vs $priorLabel (${priorBlock.wins}W-${priorBlock.losses}L)"
                }
                else ->
                    "Last 2 Sets (${recentBlock.wins}W-${recentBlock.losses}L) vs $priorLabel (${priorBlock.wins}W-${priorBlock.losses}L) · Run HUD overlay in battle for Coach Grade & Timing trends."
            }
        }
        windowCount > 5 -> {
            val recGradeStr = if (latest5Block.auditedBattles > 0) ", Grade ${latest5Block.grade}" else ""
            val priGradeStr = if (priorMidBlock.auditedBattles > 0) ", Grade ${priorMidBlock.grade}" else ""
            when {
                latest5Block.auditedBattles > 0 && priorMidBlock.auditedBattles > 0 -> {
                    val recTimingStr = if (latest5Block.timingPct >= 0) "${latest5Block.timingPct}%" else "N/A"
                    val priTimingStr = if (priorMidBlock.timingPct >= 0) "${priorMidBlock.timingPct}%" else "N/A"
                    val tArrow = if (latest5Block.leakedPerSet <= priorMidBlock.leakedPerSet + 0.05) "✅" else "⚠️"
                    "Latest Set (${latest5Block.wins}W-${latest5Block.losses}L$recGradeStr) vs Prior ${priorMidBlock.count}G (${priorMidBlock.wins}W-${priorMidBlock.losses}L$priGradeStr): Timing $priTimingStr→$recTimingStr (-${fmtRate(latest5Block.leakedPerSet)}T/set $tArrow) · Over ${latest5Block.overShields} · Missed ${latest5Block.missedShields}"
                }
                latest5Block.auditedBattles > 0 -> {
                    val recTimingStr = if (latest5Block.timingPct >= 0) "${latest5Block.timingPct}%" else "N/A"
                    "Latest Set (${latest5Block.wins}W-${latest5Block.losses}L$recGradeStr): Timing $recTimingStr · ${latest5Block.overShields} Over-Shields · ${latest5Block.missedShields} Missed vs Prior ${priorMidBlock.count}G (${priorMidBlock.wins}W-${priorMidBlock.losses}L)"
                }
                else ->
                    "Latest Set (${latest5Block.wins}W-${latest5Block.losses}L) vs Prior ${priorMidBlock.count}G (${priorMidBlock.wins}W-${priorMidBlock.losses}L)."
            }
        }
        winBlock.auditedBattles > 0 -> {
            val tStr = if (winBlock.timingPct >= 0) "${winBlock.timingPct}%" else "N/A"
            "Current Set (${winBlock.wins}W-${winBlock.losses}L so far, Grade ${winBlock.grade}): Timing $tStr · ${winBlock.overShields} Over-Shields · ${winBlock.missedShields} Missed"
        }
        else ->
            "Current Set (${winBlock.wins}W-${winBlock.losses}L across $windowCount battles)."
    }

    val topActiveTimingSpot = timingLeakBySpot.values
        .filter { if (windowCount > 10) it.recentW > 0.0 else it.w > 0.0 }
        .maxByOrNull { if (windowCount > 10) it.recentW else it.w }
    val maxActiveShieldScore = max(activeOverScore[overIdx], activeMissScore[missedIdx])
    val hasHotOver = activeOverScore[overIdx] > 0.0 && (windowCount <= 10 || overRecentRaw[overIdx] >= 2)
    val hasHotMiss = activeMissScore[missedIdx] > 0.0 && (windowCount <= 10 || missedRecentRaw[missedIdx] >= 2)
    val totalLeakedTurns = timingLeakBySpot.values.sumOf { it.turns }

    val nextSetCue = when {
        activeOverScore[overIdx] > 0.0 && activeMissScore[missedIdx] > 0.0 && overIdx == missedIdx -> {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val thresh = (avgOverHp - 15).coerceIn(45, 65)
            val hotTag = if (windowCount > 10 && (overRecentRaw[overIdx] + missedRecentRaw[missedIdx]) >= 2) "🔥 " else ""
            val altTail = if (altMissIdx >= 0) " or ${slotNames[altMissIdx]}" else ""
            "🎯 Next-Set Cue: ${hotTag}Delay shielding on ${slotNames[overIdx]} — tank hits above $thresh% HP and save shields for KO range$altTail."
        }
        activeOverScore[overIdx] >= activeMissScore[missedIdx] &&
            activeOverScore[overIdx] > 0.0 &&
            (hasHotOver || recentBlock.avoidableTurnsLeaked < 4) -> {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val thresh = (avgOverHp - 15).coerceIn(45, 65)
            val beneficiary = if (overIdx == 2) slotNames[1] else slotNames[2]
            val hotTag = if (windowCount > 10 && overRecentRaw[overIdx] >= 2) "🔥 " else ""
            "🎯 Next-Set Cue: ${hotTag}Let ${slotNames[overIdx]} tank hits above $thresh% HP so $beneficiary keeps ≥1S."
        }
        activeMissScore[missedIdx] > 0.0 && (hasHotMiss || recentBlock.avoidableTurnsLeaked < 4) -> {
            val avgMissHp = (missedHpWSum[missedIdx] / max(0.01, missedW[missedIdx])).roundToInt()
            val hotTag = if (windowCount > 10 && missedRecentRaw[missedIdx] >= 2) "🔥 " else ""
            "🎯 Next-Set Cue: ${hotTag}Spend a shield on ${slotNames[missedIdx]} before KO range ($avgMissHp% HP) instead of dropping holding unused shields."
        }
        topActiveTimingSpot != null &&
            (recentBlock.avoidableTurnsLeaked >= 3 || (windowCount <= 10 && totalLeakedTurns >= 2)) -> {
            val hotTag = if (windowCount > 10 && topActiveTimingSpot.recentTurns >= 2) "🔥 " else ""
            "🎯 Next-Set Cue: ${hotTag}Pause 1 extra fast move before throwing ${topActiveTimingSpot.mon} vs ${topActiveTimingSpot.opp} (stop leaking free turns)."
        }
        maxActiveShieldScore > 0.0 -> if (activeOverScore[overIdx] >= activeMissScore[missedIdx] && activeOverScore[overIdx] > 0.0) {
            val avgOverHp = (overHpWSum[overIdx] / max(0.01, overW[overIdx])).roundToInt()
            val thresh = (avgOverHp - 15).coerceIn(45, 65)
            val beneficiary = if (overIdx == 2) slotNames[1] else slotNames[2]
            "🎯 Next-Set Cue: Let ${slotNames[overIdx]} tank hits above $thresh% HP so $beneficiary keeps ≥1S."
        } else {
            val avgMissHp = (missedHpWSum[missedIdx] / max(0.01, missedW[missedIdx])).roundToInt()
            "🎯 Next-Set Cue: Spend a shield on ${slotNames[missedIdx]} before KO range ($avgMissHp% HP) instead of dropping holding unused shields."
        }
        flagFavConversion ->
            "🎯 Next-Set Cue: Convert winning leads — preserve switch timer or ≥1S for ${slotNames[2]} after winning the 1v1."
        hasPriorAudited && (anyShieldCleaned || isTimingCleaned) ->
            "🎯 Next-Set Cue: ✅ Habits locked in over last 2 sets (${recentW}W-${recentL}L) — keep anchoring ≥1S for ${slotNames[2]}."
        auditedBattlesCount > 0 ->
            "🎯 Next-Set Cue: Solid fundamentals (${recentW}W-${recentL}L recently) — keep anchoring ≥1S for ${slotNames[2]} and tracking fast-move timing."
        else ->
            "🎯 Next-Set Cue: Anchor shields for ${slotNames[2]} and track opponent fast-move timing."
    }

    val topThreats: List<String> = oppStats.values
        .filter { it.lossW > it.winW && (it.l > it.w || (it.l == it.w && it.l >= 2 && it.lossW >= it.winW * 1.15)) }
        .sortedWith(
            compareByDescending<OppThreatAccumKt> { it.lossW - it.winW * 0.85 }
                .thenByDescending { it.l - it.w }
        )
        .take(3)
        .map { o ->
            if (windowCount > 10 && o.recentL >= 2 && o.recentW == 0 && o.w > 0) {
                "${o.name} (${o.w}-${o.l}, 🔥0-${o.recentL} recent)"
            } else {
                "${o.name} (${o.w}-${o.l})"
            }
        }
    val topTimingLeak = timingLeakBySpot.values.sortedWith(
        compareByDescending<TimingSpotAccumKt> { if (it.recentW > 0.0) 1 else 0 }
            .thenByDescending { it.w }
    ).firstOrNull()
    val weightedTimingPct = if (timingEligW > 0.0) ((timingOptW * 100.0) / timingEligW).roundToInt() else 0
    val timingPart = when {
        timingEligW <= 0.0 -> "Run HUD overlay in battle for weighted fast-move timing audit"
        isTimingCleaned -> "Timing $weightedTimingPct% Opt (✅ cleaned up to ${recentBlock.timingPct}% in last 2 sets vs ${priorBlock.timingPct}% prior)"
        topTimingLeak != null && (windowCount <= 10 || topTimingLeak.recentW > 0.0 || recentBlock.avoidableTurnsLeaked > 0) -> {
            val recNote = if (windowCount > 10 && topTimingLeak.recentTurns >= 2) ", 🔥 ${topTimingLeak.recentTurns}T recent" else ""
            "Timing $weightedTimingPct% Opt (most leaked throwing ${topTimingLeak.mon} vs ${topTimingLeak.opp}$recNote)"
        }
        else -> "Timing $weightedTimingPct% Opt (clean throw alignment)"
    }
    val threatPart = if (topThreats.isNotEmpty()) {
        "Toughest Opponents: ${topThreats.joinToString(", ")}"
    } else {
        "No losing opponent matchups yet"
    }

    val headerSummaryLabel = when {
        windowCount > 10 -> "📋 Strategy Playbook (Last $windowCount: ${wins}W-${losses}L · Last 2 Sets: ${recentW}W-${recentL}L)"
        windowCount >= 6 -> "📋 Strategy Playbook (Last $windowCount: ${wins}W-${losses}L · Latest Set: ${latest5W}W-${latest5L}L)"
        else -> "📋 Strategy Playbook (Last $windowCount: ${wins}W-${losses}L)"
    }

    val playbookCausalCounts: MutableMap<String, Pair<Int, Int>> = mutableMapOf()
    for (e in windowEntries) {
        val eLoss = e.result.equals("LOSS", ignoreCase = true)
        for (inf in e.coachAudit?.inflections.orEmpty()) {
            if (inf.verdict == "BLUNDER" || inf.verdict == "INACCURACY" || inf.deltaFog <= -0.06) {
                val tg = inferCausalTagFromInflectionKt(inf)
                val prev = playbookCausalCounts[tg] ?: (0 to 0)
                playbookCausalCounts[tg] = (prev.first + 1) to (prev.second + (if (eLoss) 1 else 0))
            }
        }
    }
    val pbCausalNames: Map<String, String> = mapOf(
        "SHIELD_CASCADE" to "shield-cascade endgames",
        "SWITCH_LOCK" to "45s switch-lock traps",
        "TEMPO_FLIP" to "midgame tempo threshold flips",
        "ENERGY_WASTE" to "wasted KO/farm energy",
        "BACKLINE_PUNISH" to "unrevealed backline punishes"
    )
    val topPbCausal = playbookCausalCounts.entries.maxWithOrNull(
        compareBy<Map.Entry<String, Pair<Int, Int>>> { it.value.second }.thenBy { it.value.first }
    )
    val causalSummaryLine = topPbCausal?.let { (tg, cnts) ->
        formatShadowNotationKt("🔍 Top Causal Leak: ${cnts.first}× (${cnts.second}L) traced to ${pbCausalNames[tg] ?: "endgame swings"}.")
    }

    return OverlayService.TeamStrategyPlaybookKt(
        totalBattles = matchedEntries.size,
        windowBattlesCount = windowCount,
        wins = wins,
        losses = losses,
        windowRecordLabel = "${wins}W-${losses}L",
        recentBattlesCount = recentEntries.size,
        recentRecordLabel = "${recentW}W-${recentL}L",
        headerSummaryLabel = headerSummaryLabel,
        auditedBattlesCount = auditedBattlesCount,
        nextSetCue = formatShadowNotationKt(nextSetCue),
        shieldRuleLine = formatShadowNotationKt(shieldRuleLine),
        leadPlanLine = formatShadowNotationKt(leadPlanLine),
        setTrendLine = formatShadowNotationKt(setTrendLine),
        timingAndThreatsLine = formatShadowNotationKt("$timingPart · $threatPart."),
        causalSummaryLine = causalSummaryLine
    )
}

internal fun OverlayService.Companion.upsertManualReplayAnnotationStatic(
    audit: BattleCoachAuditSummary,
    id: String? = null,
    tSec: Double,
    authorRole: String = "trainer",
    authorHandle: String? = null,
    category: String = "GENERAL",
    detail: String
): BattleCoachAuditSummary {
    val cleanDetail = detail.replace(Regex("[\\u0000-\\u001F\\u007F<>]"), "").trim().take(200)
    if (cleanDetail.isEmpty()) return audit
    val cleanHandle = authorHandle.orEmpty().replace(Regex("[\\u0000-\\u001F\\u007F<>]"), "").trim().take(24)
    val clampedT = ((tSec.coerceIn(0.0, 600.0)) * 10.0).roundToInt() / 10.0
    val role = if (authorRole == "coach") "coach" else "trainer"
    val cat = if (category in listOf("SHIELD", "SWAP", "TIMING", "GENERAL")) category else "GENERAL"
    val badge = if (role == "coach") "🎓" else "📝"
    val headline = "@${clampedT.roundToInt()}s $badge ${if (role == "coach") cleanHandle.ifBlank { "Coach" } else "Self-Note"}"
    val noteId = id?.takeIf { it.isNotBlank() } ?: "man_${role}_${(clampedT * 10.0).roundToInt()}_${System.currentTimeMillis().toString(36)}"
    val nextNote = ReplayAnnotation(
        id = noteId,
        tSec = clampedT,
        authorRole = role,
        authorHandle = cleanHandle.ifBlank { null },
        category = cat,
        badge = badge,
        deltaWinProb = null,
        headline = headline,
        detail = cleanDetail,
        createdAtMs = System.currentTimeMillis()
    )
    val existingManual: List<ReplayAnnotation> = audit.annotations.filter { it.authorRole != "auto_engine" }
    val updated: MutableList<ReplayAnnotation> = existingManual.toMutableList()
    val existIdx = updated.indexOfFirst { it.id == noteId }
    if (existIdx >= 0) updated[existIdx] = nextNote else updated.add(nextNote)
    val capped: List<ReplayAnnotation> = updated.takeLast(5).sortedBy { it.tSec }
    return audit.copy(annotations = capped)
}

internal fun OverlayService.Companion.deleteManualReplayAnnotationStatic(
    audit: BattleCoachAuditSummary,
    annotationId: String
): BattleCoachAuditSummary {
    val cleanId = annotationId.trim()
    if (cleanId.isEmpty()) return audit
    val rem: List<ReplayAnnotation> = audit.annotations.filter { it.authorRole != "auto_engine" && it.id != cleanId }.sortedBy { it.tSec }
    return audit.copy(annotations = rem)
}

internal fun OverlayService.Companion.computePreBattleLeadAdviceCardStatic(
    preset: OverlayService.TeamPreset,
    activeUserSlotIdx: Int,
    seasonSyncLogs: List<SyncBattleLogRecord>,
    crowdSnapshot: CrowdEloMetaSnapshot?,
    matchedPresetEntries: List<BattleLogEntry>,
    prefs: SharedPreferences?,
    userElo: Int?,
    isShow6: Boolean
): OverlayService.PreBattleLeadAdviceCardKt? {
    if (preset.pokemon.isEmpty()) return null
    val normLeague = normalizeLeagueKeyStatic(preset.league)
    val leagueShort = getLeagueAbbreviationStatic(normLeague)
    val safeLeadIdx = activeUserSlotIdx.coerceIn(0, max(0, preset.pokemon.size - 1))
    val myLead = preset.pokemon.getOrNull(safeLeadIdx) ?: return null
    val benchIndices: List<Int> = preset.pokemon.indices.filter { it != safeLeadIdx }
    val pivotIdx = if (1 in benchIndices) 1 else (benchIndices.firstOrNull() ?: safeLeadIdx)
    val closerSlot = preset.pokemon.getOrNull(2) ?: myLead
    val arch = preset.archetype.uppercase().ifBlank { "ABC" }
    val safeSwapBrEst = if (preset.safeSwapBr > 0) preset.safeSwapBr else 500

    val playbook = computeTeamStrategyPlaybookStatic(
        teamSlots = preset.pokemon.take(3).map { it.name },
        archetype = arch,
        safeSwapBr = safeSwapBrEst,
        matchedEntries = matchedPresetEntries
    )
    val nextSetCue = playbook?.nextSetCue
        ?.takeIf { it.isNotBlank() }
        ?.replace(Regex("^🎯\\s*Next-Set Cue:\\s*"), "🎯 ")
        ?: "🎯 [$arch] Keep ≥1S for ${closerSlot.name} · Pause 1 extra fast off alignment."
    val teamReminders: List<String> = buildList {
        if (playbook != null) {
            playbook.shieldRuleLine.trim().takeIf { it.isNotEmpty() }?.let { raw ->
                val clean = raw.replace(Regex("^(?:🛡️|🛡)?\\s*(Shield\\s*Rule:\\s*)?", RegexOption.IGNORE_CASE), "")
                if (clean.isNotEmpty()) add("🛡️ Shield: ${condenseCoachTextKt(clean, 155)}")
            }
            playbook.leadPlanLine.trim().takeIf { it.isNotEmpty() }?.let { raw ->
                val clean = raw.replace(Regex("^(?:🧭)?\\s*(Lead\\s*Plan:\\s*)?", RegexOption.IGNORE_CASE), "")
                if (clean.isNotEmpty()) add("🧭 Plan: ${condenseCoachTextKt(clean, 155)}")
            }
            playbook.timingAndThreatsLine.trim().takeIf { it.isNotEmpty() }?.let { raw ->
                val clean = raw.replace(Regex("^(?:⏱️|⏱)?\\s*(Timing\\s*&\\s*Threats:\\s*)?", RegexOption.IGNORE_CASE), "")
                if (clean.isNotEmpty()) add("⏱️ Watch: ${condenseCoachTextKt(clean, 155)}")
            }
        }
    }.take(3)

    val seasonPairs: List<Pair<Long, List<String>>> = seasonSyncLogs.map { it.timestampMs to it.opponents }
    val dist = computeBlendedSeasonMetaStatic(
        league = preset.league,
        seasonLogs = seasonPairs,
        isShow6 = isShow6,
        crowdSnapshot = crowdSnapshot
    )

    data class FamLeadCandKt(var bestSpecies: String, var bestWeight: Double, var totalWeight: Double)
    val famLeadMap: LinkedHashMap<String, FamLeadCandKt> = linkedMapOf()
    for ((sp, wVal) in dist.leadWeights) {
        if (wVal <= 0.0005) continue
        val baseKey = FormResolver.extractBaseSpecies(sp).lowercase().ifBlank { sp.trim().lowercase() }
        val cur = famLeadMap[baseKey]
        if (cur == null) {
            famLeadMap[baseKey] = FamLeadCandKt(sp, wVal, wVal)
        } else {
            cur.totalWeight += wVal
            if (wVal > cur.bestWeight) {
                cur.bestSpecies = sp
                cur.bestWeight = wVal
            }
        }
    }

    val topMetaFamilies: List<Pair<String, FamLeadCandKt>> = famLeadMap.entries
        .sortedByDescending { it.value.totalWeight }
        .take(5)
        .map { it.key to it.value }

    data class LeadRecordAccumKt(
        var displayName: String,
        var allW: Int = 0,
        var allL: Int = 0,
        var recentW: Int = 0,
        var recentL: Int = 0,
        var winW: Double = 0.0,
        var lossW: Double = 0.0
    )
    val leadRecByBase: LinkedHashMap<String, LeadRecordAccumKt> = linkedMapOf()
    val sortedPresetLogs: List<BattleLogEntry> = matchedPresetEntries.sortedByDescending { it.timestampMs }
    sortedPresetLogs.forEachIndexed { idx, entry ->
        val rawLead = entry.opponents.firstOrNull()?.trim().orEmpty()
        if (rawLead.isEmpty() ||
            rawLead.equals("Waiting...", ignoreCase = true) ||
            rawLead.equals("Unknown", ignoreCase = true) ||
            rawLead.equals("Opponent", ignoreCase = true)
        ) return@forEachIndexed
        val baseKey = FormResolver.extractBaseSpecies(rawLead).lowercase().ifBlank { rawLead.lowercase() }
        val rec = leadRecByBase.getOrPut(baseKey) { LeadRecordAccumKt(rawLead) }
        val isWin = entry.result.equals("WIN", ignoreCase = true)
        val isLoss = entry.result.equals("LOSS", ignoreCase = true)
        if (isWin) {
            rec.allW++
            if (idx < 25) {
                rec.recentW++
                rec.winW += Math.pow(0.88, idx.toDouble())
            }
        } else if (isLoss) {
            rec.allL++
            if (idx < 25) {
                rec.recentL++
                rec.lossW += Math.pow(0.88, idx.toDouble())
            }
        }
    }

    val topMetaKeys: Set<String> = topMetaFamilies.map { it.first }.toSet()
    val troubleEntry = leadRecByBase.entries
        .filter { (baseK, st) ->
            baseK !in topMetaKeys && st.lossW > st.winW && (st.recentL > st.recentW || (st.recentL == st.recentW && st.recentL >= 2 && st.lossW >= st.winW * 1.15))
        }
        .maxByOrNull { (_, st) -> (st.lossW - st.winW * 0.85) }

    data class CandidateSpecKt(
        val baseKey: String,
        val species: String,
        val share: Double,
        val isTrouble: Boolean,
        val surgeTag: String = ""
    )
    val surgeByBaseKey: Map<String, String> = if (!isShow6) {
        try {
            val nowMs = System.currentTimeMillis()
            val sStart = prefs?.let { loadCurrentSeasonStartMsStatic(it) } ?: 0L
            val radar = MicroMetaCompleterEngine.computeMicroMetaShiftRadar(
                league = normLeague,
                seasonBounds = MicroMetaCompleterEngine.MicroMetaSeasonBounds(sStart, Long.MAX_VALUE),
                battleLogs = seasonSyncLogs.map {
                    MicroMetaCompleterEngine.MicroMetaBattleLogInput(
                        id = it.id,
                        timestampMs = it.timestampMs,
                        league = it.league,
                        result = it.result,
                        leadMatchup = it.leadMatchup,
                        opponents = it.opponents,
                        userPokemon = it.userPokemon,
                        userElo = it.userElo,
                        presetId = it.presetId
                    )
                },
                windowHours = MicroMetaCompleterEngine.RadarWindowHours.H72,
                crowdSnapshot = crowdSnapshot,
                userElo = userElo,
                nowMs = nowMs
            )
            val m = LinkedHashMap<String, String>()
            for (r in radar.risingSpecies) {
                if (r.leadDeltaPct >= 2.5) {
                    val bK = FormResolver.extractBaseSpecies(r.name).lowercase().ifBlank { r.name.lowercase() }
                    m.putIfAbsent(bK, "🔥 +${r.leadDeltaPct.roundToInt()}% 72h")
                }
            }
            m
        } catch (_: Exception) {
            emptyMap()
        }
    } else emptyMap()

    val candidates: MutableList<CandidateSpecKt> = topMetaFamilies.map { (bKey, fam) ->
        CandidateSpecKt(
            baseKey = bKey,
            species = fam.bestSpecies,
            share = fam.totalWeight,
            isTrouble = false,
            surgeTag = surgeByBaseKey[bKey].orEmpty()
        )
    }.toMutableList()
    if (troubleEntry != null) {
        val tBaseKey = troubleEntry.key
        val tDisplay = troubleEntry.value.displayName
        val famShare = famLeadMap[tBaseKey]?.totalWeight ?: 0.0
        candidates.add(
            CandidateSpecKt(
                baseKey = tBaseKey,
                species = tDisplay,
                share = famShare,
                isTrouble = true,
                surgeTag = surgeByBaseKey[tBaseKey].orEmpty()
            )
        )
    } else if (surgeByBaseKey.isNotEmpty()) {
        val topSurgeOutside = surgeByBaseKey.entries.firstOrNull { it.key !in topMetaKeys }
        if (topSurgeOutside != null) {
            val fam = famLeadMap[topSurgeOutside.key]
            if (fam != null) {
                candidates.add(
                    CandidateSpecKt(
                        baseKey = topSurgeOutside.key,
                        species = fam.bestSpecies,
                        share = fam.totalWeight,
                        isTrouble = false,
                        surgeTag = topSurgeOutside.value
                    )
                )
            }
        }
    }

    val myLeadMeta = resolveRecommendedMovesForSpecies(myLead.name, normLeague)
    val myLeadTypes: List<String> = myLeadMeta?.types ?: emptyList()
    val myLeadFastName = myLead.fastMove.ifBlank { myLeadMeta?.defaultFastMove.orEmpty() }
    val myLeadFastTurns = resolveFastTurnsStatic(myLeadFastName, myLeadMeta?.fastTurns ?: 2).coerceAtLeast(1)
    val myLeadFastAbbr = abbrMoveInitialsStatic(myLeadFastName.ifBlank { "Fast" })
    val packedMyLead = TempoTurnSimEngine.packCombatantCachedForLeague(myLead, normLeague)

    fun evalMemberBr(member: OverlayService.TeamMember, oppName: String, uS: Int, oS: Int): Int {
        return getOverlayRealtimeMatchupRatingStatic(
            myName = member.name,
            oppName = oppName,
            userShields = uS,
            oppShields = oS,
            league = normLeague,
            myFastMove = member.fastMove,
            myCharged1 = member.chargedMove1,
            myCharged2 = member.chargedMove2,
            myCp = member.cp,
            myIvs = member.ivs,
            myPlusMoveLevel = member.plusMoveLevel
        )
    }

    val rows: List<OverlayService.PreBattleLeadAdviceRowKt> = candidates.map { cand ->
        val oppSp = cand.species
        val curBr = evalMemberBr(myLead, oppSp, 1, 1)
        val br0s = evalMemberBr(myLead, oppSp, 0, 0)
        val verdict = when {
            curBr >= 525 -> "WIN"
            curBr <= 470 -> "BAD"
            else -> "NEU"
        }

        val oppMeta = resolveRecommendedMovesForSpecies(oppSp, normLeague)
        val oppTypes: List<String> = oppMeta?.types ?: emptyList()
        val oppPriType = oppTypes.firstOrNull() ?: "normal"
        val moveset = resolveBlendedSpeciesMovesetStatic(
            oppName = oppSp,
            league = normLeague,
            seasonSyncLogs = seasonSyncLogs,
            crowdSnapshot = crowdSnapshot,
            prefs = prefs,
            userElo = userElo
        )
        val fastName = moveset.primaryFastMove.ifBlank { oppMeta?.defaultFastMove.orEmpty() }
        val fastType = resolveFastTypeStatic(fastName, oppPriType)
        val fastTurns = resolveFastTurnsStatic(fastName, oppMeta?.fastTurns ?: 2).coerceAtLeast(1)
        val fastEnergy = resolveFastEnergyStatic(fastName, fastTurns).coerceAtLeast(1)
        val fullFast = fastName.ifBlank { "Fast" }
        val shortFast = abbrMoveCompactStatic(fullFast)
        val cadenceMismatch = if (myLeadFastTurns != fastTurns) " (${myLeadFastTurns}v${fastTurns}t)" else ""
        val oppFastEffVsLead = getTypeEffectivenessStatic(fastType, myLeadTypes)

        val c1Raw = moveset.primaryCharged1.ifBlank { oppMeta?.chargedMove1.orEmpty() }
        val c2Raw = moveset.primaryCharged2.ifBlank { oppMeta?.chargedMove2.orEmpty() }
        val cStatsList: List<OverlayService.Companion.MoveStats> = listOf(c1Raw, c2Raw)
            .filter { it.isNotBlank() }
            .distinctBy { it.lowercase() }
            .map { mv -> resolveChargedMoveStatsStatic(mv, oppPriType) }
            .sortedBy { it.energyCost }

        val fullChargedParts: List<String> = cStatsList.take(2).map { ms ->
            val cnt = kotlin.math.ceil(ms.energyCost.toDouble() / fastEnergy.toDouble()).toInt().coerceAtLeast(1)
            "${cnt}f ${ms.name}"
        }
        val compactChargedParts: List<String> = cStatsList.take(2).map { ms ->
            val cnt = kotlin.math.ceil(ms.energyCost.toDouble() / fastEnergy.toDouble()).toInt().coerceAtLeast(1)
            "${cnt}f ${abbrMoveCompactStatic(ms.name)}"
        }
        val initChargedParts: List<String> = cStatsList.take(2).map { ms ->
            val cnt = kotlin.math.ceil(ms.energyCost.toDouble() / fastEnergy.toDouble()).toInt().coerceAtLeast(1)
            "${cnt}f ${abbrMoveInitialsStatic(ms.name)}"
        }
        val fullFastLabel = "${fastTurns}t $fullFast$cadenceMismatch"
        val shortFastLabel = "${fastTurns}t $shortFast$cadenceMismatch"
        val fullChargedStr = fullChargedParts.joinToString(" / ").ifBlank { "5f Charged" }
        val compactChargedStr = compactChargedParts.joinToString(" / ").ifBlank { "5f Chg" }
        val initChargedStr = initChargedParts.joinToString(" / ").ifBlank { "5f Chg" }
        val fastCadenceLabel: String
        val moveCountLabel: String
        if ("$fullFastLabel · $fullChargedStr".length <= 58) {
            fastCadenceLabel = fullFastLabel
            moveCountLabel = fullChargedStr
        } else if ("$shortFastLabel · $fullChargedStr".length <= 58) {
            fastCadenceLabel = shortFastLabel
            moveCountLabel = fullChargedStr
        } else if ("$shortFastLabel · $compactChargedStr".length <= 58) {
            fastCadenceLabel = shortFastLabel
            moveCountLabel = compactChargedStr
        } else {
            fastCadenceLabel = shortFastLabel
            moveCountLabel = initChargedStr
        }

        val cheapestMove = cStatsList.firstOrNull()
        val fCheapest = if (cheapestMove != null) {
            kotlin.math.ceil(cheapestMove.energyCost.toDouble() / fastEnergy.toDouble()).toInt().coerceAtLeast(1)
        } else 5

        var bestCatchIdx: Int? = null
        var bestCatchScore = 0.0
        if (cheapestMove != null && benchIndices.isNotEmpty()) {
            val leadThreatEff = getTypeEffectivenessStatic(cheapestMove.type, myLeadTypes)
            for (bIdx in benchIndices) {
                val bMember = preset.pokemon[bIdx]
                val bTypes = resolveRecommendedMovesForSpecies(bMember.name, normLeague)?.types ?: emptyList()
                val bCatchEff = getTypeEffectivenessStatic(cheapestMove.type, bTypes)
                if (bCatchEff <= 0.65 && leadThreatEff >= 1.0) {
                    val bBr = evalMemberBr(bMember, oppSp, 1, 1)
                    val score = (if (bCatchEff <= 0.45) 100.0 else 60.0) + (bBr - 450.0) * 0.25
                    if (bBr >= 460 && score > bestCatchScore) {
                        bestCatchScore = score
                        bestCatchIdx = bIdx
                    }
                }
            }
        }

        var actionLabel: String
        val shieldLabel: String
        when (verdict) {
            "WIN" -> {
                actionLabel = if (br0s >= 545) "STAY·FARM" else "STAY"
                shieldLabel = if (br0s >= 515) "0S" else "1S"
            }
            "NEU" -> {
                val pivotBr = evalMemberBr(preset.pokemon[pivotIdx], oppSp, 1, 1)
                val catchMaxBr = if (arch == "DUO") 510 else 495
                if (arch == "ABB" && benchIndices.isNotEmpty() && pivotIdx != safeLeadIdx && pivotBr >= 485) {
                    actionLabel = "CHIP→${abbrPokeCompactStatic(preset.pokemon[pivotIdx].name)}"
                    shieldLabel = "0S"
                } else if (bestCatchIdx != null && curBr < catchMaxBr && fCheapest in 3..8) {
                    actionLabel = "CATCH@${fCheapest}F→${abbrPokeCompactStatic(preset.pokemon[bestCatchIdx].name)}"
                    shieldLabel = "0S"
                } else {
                    actionLabel = "STAY·PLAY"
                    shieldLabel = if (br0s >= 490) "0S" else "1S"
                }
            }
            else -> {
                if (bestCatchIdx != null && oppFastEffVsLead <= 1.05 && fCheapest in 3..8) {
                    actionLabel = "CATCH@${fCheapest}F→${abbrPokeCompactStatic(preset.pokemon[bestCatchIdx].name)}"
                    shieldLabel = "0S"
                } else if (benchIndices.isNotEmpty()) {
                    var bestBenchIdx = benchIndices.first()
                    var bestBenchBr = evalMemberBr(preset.pokemon[bestBenchIdx], oppSp, 1, 1)
                    for (bIdx in benchIndices.drop(1)) {
                        val bBr = evalMemberBr(preset.pokemon[bIdx], oppSp, 1, 1)
                        if (bBr > bestBenchBr) {
                            bestBenchBr = bBr
                            bestBenchIdx = bIdx
                        }
                    }
                    val pivotBr = evalMemberBr(preset.pokemon[pivotIdx], oppSp, 1, 1)
                    val pivotBiasMargin = if (arch == "DUO") 12 else 35
                    val chosenSwapIdx = if (pivotIdx != safeLeadIdx && (arch == "ABB" || pivotBr >= bestBenchBr - pivotBiasMargin)) {
                        pivotIdx
                    } else {
                        bestBenchIdx
                    }
                    actionLabel = "SWAP→${abbrPokeCompactStatic(preset.pokemon[chosenSwapIdx].name)}"
                    shieldLabel = "0S"
                } else {
                    actionLabel = "STAY"
                    shieldLabel = "0S"
                }
            }
        }

        val playbookMatch = preset.leadPlaybook?.firstOrNull { pb ->
            pb.oppLead.equals(oppSp, ignoreCase = true) ||
                FormResolver.extractBaseSpecies(pb.oppLead).equals(cand.baseKey, ignoreCase = true)
        }
        if (playbookMatch != null) {
            actionLabel = when (playbookMatch.action.uppercase()) {
                "HIT_AND_RUN" -> {
                    val pTarget = playbookMatch.pivotTarget?.takeIf { it.isNotBlank() }?.let { abbrPokeCompactStatic(it) }
                    if (pTarget != null) "HIT&RUN→$pTarget" else "HIT&RUN"
                }
                "PIVOT" -> {
                    val pTarget = playbookMatch.pivotTarget?.takeIf { it.isNotBlank() }?.let { abbrPokeCompactStatic(it) }
                    if (pTarget != null) "PIVOT→$pTarget" else actionLabel
                }
                else -> "STAY·PLAY"
            }
        }

        val sharePct = (cand.share * 100.0).roundToInt()
        val shareLabel = if (sharePct >= 1) "${sharePct}%" else ""
        val personalRec = leadRecByBase[cand.baseKey]
        val allTotal = (personalRec?.allW ?: 0) + (personalRec?.allL ?: 0)
        val allPct = if (allTotal > 0) ((personalRec!!.allW.toDouble() / allTotal.toDouble()) * 100.0).roundToInt() else -1
        val recordLabel = if (allTotal > 0) {
            "$allPct% · ${personalRec!!.recentW}-${personalRec.recentL}"
        } else ""

        val packedOppLead = TempoTurnSimEngine.packCombatantCachedForLeague(
            OverlayService.TeamMember(
                name = oppSp,
                cp = 0,
                fastMove = fullFast,
                chargedMove1 = c1Raw,
                chargedMove2 = c2Raw
            ),
            normLeague
        )
        val timeline0s = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(packedMyLead, packedOppLead)

        OverlayService.PreBattleLeadAdviceRowKt(
            species = oppSp,
            shareLabel = shareLabel,
            recordLabel = recordLabel,
            verdict = verdict,
            isTroubleLead = cand.isTrouble,
            fastCadenceLabel = fastCadenceLabel,
            moveCountLabel = moveCountLabel,
            actionLabel = actionLabel,
            shieldLabel = shieldLabel,
            surgeTag = cand.surgeTag,
            timeline0s = timeline0s
        )
    }

    val customNoteTrimmed: String = formatShadowNotationKt(
        preset.customCoachingAdvice.orEmpty().trim().replace(Regex("\\s+"), " ").take(320)
    )

    return OverlayService.PreBattleLeadAdviceCardKt(
        activeLeadName = myLead.name,
        activeLeadFastTurns = myLeadFastTurns,
        leagueShort = leagueShort,
        nextSetCue = formatShadowNotationKt(nextSetCue),
        teamReminders = teamReminders,
        rows = rows,
        customCoachingAdvice = customNoteTrimmed,
        activeLeadFastAbbr = myLeadFastAbbr
    )
}

internal fun OverlayService.Companion.buildPreBattleLeadAdviceMapForHudStatic(
    card: OverlayService.PreBattleLeadAdviceCardKt,
    accessTierStr: String,
    freeLeadsUsed: Int,
    dailyLimit: Int
): Map<String, Any?> {
    val normTier = accessTierStr.lowercase().trim()
    val isFreeRef = normTier == "free_ref"
    val hasProCoach = normTier == "full"

    val rawMaxKo = card.rows.mapNotNull { it.timeline0s?.koTurn }.maxOrNull() ?: 30
    val sharedMaxTurn = (((rawMaxKo + 4) / 5) * 5).coerceIn(20, 60)

    val rawMax1st = card.rows.mapNotNull { it.timeline0s?.firstRaceMaxTurn }.maxOrNull() ?: 16
    val freeSharedMaxTurn = (((rawMax1st + 4) / 5) * 5).coerceIn(12, 24)

    val rowMaps: List<Map<String, Any?>> = card.rows.map { r ->
        val tl = r.timeline0s
        if (isFreeRef) {
            val tlFreeMap: Map<String, Any?>? = if (tl != null) {
                mapOf(
                    "oppFastAbbr" to tl.oppFastAbbr,
                    "oppFastTurns" to tl.oppFastTurns,
                    "myFastAbbr" to tl.myFastAbbr,
                    "myFastTurns" to tl.myFastTurns,
                    "oppFirstTurn" to tl.oppFirstTurn,
                    "oppFirstCnt" to tl.oppFirstCnt,
                    "oppAltFirstTurn" to tl.oppAltFirstTurn,
                    "myFirstTurn" to tl.myFirstTurn,
                    "myFirstCnt" to tl.myFirstCnt,
                    "cmpFirstTurn" to tl.cmpFirstTurn,
                    "raceBadgeLabel" to tl.raceBadgeLabel,
                    "firstRaceMaxTurn" to tl.firstRaceMaxTurn
                )
            } else null
            mapOf(
                "species" to r.species,
                "shareLabel" to r.shareLabel,
                "recordLabel" to r.recordLabel,
                "verdict" to "",
                "isTroubleLead" to false,
                "fastCadenceLabel" to r.fastCadenceLabel,
                "moveCountLabel" to r.moveCountLabel,
                "actionLabel" to "",
                "shieldLabel" to "",
                "timeline0s" to tlFreeMap
            )
        } else {
            val tlFullMap: Map<String, Any?>? = if (tl != null) {
                val hpCurvePts: List<List<Number>> = tl.hpCurve.map { pt ->
                    listOf<Number>(pt.turn, pt.myHpPct, pt.oppHpPct)
                }
                val oppMovesMaps: List<Map<String, Any?>> = tl.oppMoves.map { m ->
                    mapOf(
                        "turn" to m.turn,
                        "cnt" to m.countLabel,
                        "abbr" to m.moveAbbr,
                        "dmg" to m.dmgPct,
                        "ko" to m.isKo,
                        "wonCmp" to m.wonCmp,
                        "lostCmp" to m.lostCmp,
                        "ghost" to m.isGhost
                    )
                }
                val oppAltsMaps: List<Map<String, Any?>> = tl.oppAlts.map { a ->
                    mapOf(
                        "turn" to a.turn,
                        "cnt" to a.countLabel,
                        "abbr" to a.moveAbbr,
                        "dmg" to a.dmgPct,
                        "effective" to a.isEffective,
                        "ghost" to a.isGhost
                    )
                }
                val myMovesMaps: List<Map<String, Any?>> = tl.myMoves.map { m ->
                    mapOf(
                        "turn" to m.turn,
                        "cnt" to m.countLabel,
                        "abbr" to m.moveAbbr,
                        "dmg" to m.dmgPct,
                        "ko" to m.isKo,
                        "wonCmp" to m.wonCmp,
                        "lostCmp" to m.lostCmp,
                        "ghost" to m.isGhost
                    )
                }
                val cmpMaps: List<Map<String, Any?>> = tl.cmpEvents.map { c ->
                    mapOf(
                        "turn" to c.turn,
                        "winner" to c.winner
                    )
                }
                mapOf(
                    "oppFastAbbr" to tl.oppFastAbbr,
                    "oppFastTurns" to tl.oppFastTurns,
                    "oppFastDpt" to tl.oppFastDpt,
                    "oppFastPerHitPct" to tl.oppFastPerHitPct,
                    "oppFastHeavy" to tl.oppFastHeavy,
                    "myFastAbbr" to tl.myFastAbbr,
                    "myFastTurns" to tl.myFastTurns,
                    "myFastDpt" to tl.myFastDpt,
                    "myFastPerHitPct" to tl.myFastPerHitPct,
                    "myFastHeavy" to tl.myFastHeavy,
                    "cmpStat" to tl.cmpStat,
                    "koTurn" to tl.koTurn,
                    "koWinner" to tl.koWinner,
                    "koBadgeLabel" to tl.koBadgeLabel,
                    "hpCurve" to hpCurvePts,
                    "oppMoves" to oppMovesMaps,
                    "oppAlts" to oppAltsMaps,
                    "myMoves" to myMovesMaps,
                    "cmpEvents" to cmpMaps
                )
            } else null
            mapOf(
                "species" to r.species,
                "shareLabel" to r.shareLabel,
                "recordLabel" to r.recordLabel,
                "verdict" to r.verdict,
                "isTroubleLead" to r.isTroubleLead,
                "fastCadenceLabel" to r.fastCadenceLabel,
                "moveCountLabel" to r.moveCountLabel,
                "actionLabel" to r.actionLabel,
                "shieldLabel" to r.shieldLabel,
                "surgeTag" to (if (hasProCoach) r.surgeTag else ""),
                "timeline0s" to tlFullMap
            )
        }
    }

    return mapOf(
        "activeLeadName" to card.activeLeadName,
        "activeLeadFastTurns" to card.activeLeadFastTurns,
        "activeLeadFastAbbr" to card.activeLeadFastAbbr,
        "leagueShort" to card.leagueShort,
        "accessTier" to normTier,
        "dailyUsed" to freeLeadsUsed,
        "dailyLimit" to dailyLimit,
        "playbookLocked" to !hasProCoach,
        "sharedMaxTurn" to sharedMaxTurn,
        "freeSharedMaxTurn" to freeSharedMaxTurn,
        "nextSetCue" to if (hasProCoach) card.nextSetCue else "",
        "teamReminders" to if (isFreeRef) emptyList<String>() else card.teamReminders,
        "customCoachingAdvice" to if (hasProCoach) card.customCoachingAdvice else "",
        "rows" to rowMaps
    )
}

internal fun OverlayService.Companion.isLimitedCupFormatStatic(league: String): Boolean {
    val u = league.trim().uppercase()
    if (u == "GREAT LEAGUE" || u == "ULTRA LEAGUE" || u == "MASTER LEAGUE") return false
    if (u == "GREAT LEAGUE (1500)" || u == "ULTRA LEAGUE (2500)" || u == "MASTER LEAGUE (10000)") return false
    if (u.startsWith("BATTLE FRONTIER") || u.startsWith("BF (")) return false
    return true
}

internal fun OverlayService.Companion.getSameCpStandardLeagueKeyStatic(league: String): String {
    val cpCap = getLeagueCpCapStatic(league)
    return when {
        cpCap <= 1500 -> "GREAT LEAGUE"
        cpCap == 2500 -> "ULTRA LEAGUE"
        else -> "MASTER LEAGUE"
    }
}

private val seasonStartCacheLock = Any()
private var cachedSeasonStartRawJson: String? = null
private var cachedSeasonStartMsValue: Long = 1772571600000L

internal fun OverlayService.Companion.loadCurrentSeasonStartMsStatic(prefs: SharedPreferences?): Long {
    val defaultStartMs = 1772571600000L // GBL Season 26 start fallback
    if (prefs == null) return defaultStartMs
    val raw = prefs.getString(PREFS_KEY_GBL_SEASONS_JSON, null) ?: return defaultStartMs
    synchronized(seasonStartCacheLock) {
        if (raw == cachedSeasonStartRawJson) {
            return cachedSeasonStartMsValue
        }
    }
    val resolved = try {
        val arr = JsonParser.parseString(raw).asJsonArray
        val nowMs = System.currentTimeMillis()
        var latestStart = defaultStartMs
        for (el in arr) {
            if (!el.isJsonObject) continue
            val sMs = el.asJsonObject.get("startMs")?.takeIf { !it.isJsonNull }?.asLong ?: continue
            if (sMs in 1000000000000L..nowMs && sMs >= latestStart) {
                latestStart = sMs
            }
        }
        latestStart
    } catch (_: Exception) {
        defaultStartMs
    }
    synchronized(seasonStartCacheLock) {
        cachedSeasonStartRawJson = raw
        cachedSeasonStartMsValue = resolved
    }
    return resolved
}

private val seasonLogsParseCacheLock = Any()
private var cachedGblLogsRawJson: String = ""
private var cachedGblLogsParsed: List<SyncBattleLogRecord> = emptyList()
private var cachedShow6LogsRawJson: String = ""
private var cachedShow6LogsParsed: List<SyncBattleLogRecord> = emptyList()

private data class SeasonLeagueFilterKey(
    val isShow6: Boolean,
    val rawJsonIdentityHash: Int,
    val rawJsonLength: Int,
    val targetNorm: String,
    val targetRemapped: String,
    val empiricalLimit: Int?,
    val seasonStartMs: Long
)
private val SEASON_LEAGUE_LOGS_CACHE = object : LinkedHashMap<SeasonLeagueFilterKey, Pair<String, List<Pair<Long, List<String>>>>>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<SeasonLeagueFilterKey, Pair<String, List<Pair<Long, List<String>>>>>?): Boolean = size > 24
}

private data class SameCpLimitedFilterKey(
    val normCup: String,
    val stdLogsSize: Int,
    val stdLogsHash: Int,
    val newestTs: Long,
    val oldestTs: Long,
    val dbSize: Int,
    val simEpoch: Int,
    val cupRankCount: Int
)
private val SAME_CP_LIMITED_LOGS_CACHE = object : LinkedHashMap<SameCpLimitedFilterKey, List<Pair<Long, List<String>>>>(8, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<SameCpLimitedFilterKey, List<Pair<Long, List<String>>>>?): Boolean = size > 16
}

internal fun OverlayService.Companion.loadSeasonLogsForLeagueStatic(
    prefs: SharedPreferences?,
    gson: Gson,
    league: String,
    isShow6: Boolean = false,
    empiricalLimit: Int? = null
): List<Pair<Long, List<String>>> {
    if (prefs == null) return emptyList()
    val prefKey = if (isShow6) PREFS_KEY_SHOW6_BATTLE_LOGS else PREFS_KEY_BATTLE_LOGS
    val rawJson = prefs.getString(prefKey, "[]") ?: "[]"
    if (rawJson.length <= 2) return emptyList()

    val targetNorm = normalizeLeagueKeyStatic(league)
    val targetRemapped = remapLegacyLeagueForModeStatic(league, isShow6)
    val seasonStartMs = loadCurrentSeasonStartMsStatic(prefs)
    val filterKey = SeasonLeagueFilterKey(
        isShow6 = isShow6,
        rawJsonIdentityHash = System.identityHashCode(rawJson),
        rawJsonLength = rawJson.length,
        targetNorm = targetNorm,
        targetRemapped = targetRemapped,
        empiricalLimit = empiricalLimit,
        seasonStartMs = seasonStartMs
    )

    val records: List<SyncBattleLogRecord> = synchronized(seasonLogsParseCacheLock) {
        SEASON_LEAGUE_LOGS_CACHE[filterKey]?.let { (cachedRaw, cachedOut) ->
            if (cachedRaw == rawJson) return cachedOut
        }
        if (isShow6) {
            if (rawJson == cachedShow6LogsRawJson) {
                cachedShow6LogsParsed
            } else {
                val parsed: List<SyncBattleLogRecord> = try {
                    gson.fromJson(rawJson, object : TypeToken<List<SyncBattleLogRecord>>() {}.type) ?: emptyList()
                } catch (_: Exception) {
                    emptyList()
                }
                cachedShow6LogsRawJson = rawJson
                cachedShow6LogsParsed = parsed
                parsed
            }
        } else {
            if (rawJson == cachedGblLogsRawJson) {
                cachedGblLogsParsed
            } else {
                val parsed: List<SyncBattleLogRecord> = try {
                    gson.fromJson(rawJson, object : TypeToken<List<SyncBattleLogRecord>>() {}.type) ?: emptyList()
                } catch (_: Exception) {
                    emptyList()
                }
                cachedGblLogsRawJson = rawJson
                cachedGblLogsParsed = parsed
                parsed
            }
        }
    }
    if (records.isEmpty()) return emptyList()

    val matching = records.filter { rec ->
        val recNorm = normalizeLeagueKeyStatic(rec.league)
        val recRemap = remapLegacyLeagueForModeStatic(rec.league, isShow6)
        val leagueMatches = rec.league.equals(league, ignoreCase = true) ||
            recNorm.equals(targetNorm, ignoreCase = true) ||
            recRemap.equals(targetRemapped, ignoreCase = true)
        val validOpps = rec.opponents.any { it.isNotBlank() && !it.equals("Waiting...", ignoreCase = true) }
        val inSeason = if (empiricalLimit != null) true else rec.timestampMs >= seasonStartMs
        leagueMatches && validOpps && inSeason
    }.sortedByDescending { it.timestampMs }

    val sliced = if (empiricalLimit != null && empiricalLimit > 0) matching.take(empiricalLimit) else matching
    val result = sliced.map { it.timestampMs to it.opponents }
    synchronized(seasonLogsParseCacheLock) {
        SEASON_LEAGUE_LOGS_CACHE[filterKey] = rawJson to result
    }
    return result
}

internal fun OverlayService.Companion.loadSameCpStandardSeasonLogsForLimitedCupStatic(
    prefs: SharedPreferences?,
    gson: Gson,
    league: String,
    isShow6: Boolean = false
): List<Pair<Long, List<String>>> {
    if (prefs == null || isShow6 || !isLimitedCupFormatStatic(league)) return emptyList()
    val stdLeague = getSameCpStandardLeagueKeyStatic(league)
    val rawStdLogs = loadSeasonLogsForLeagueStatic(prefs, gson, stdLeague, isShow6 = false, empiricalLimit = null)
    CACHED_GBL_STD_SEASON_LOGS[stdLeague] = rawStdLogs
    if (rawStdLogs.isEmpty()) return emptyList()
    val normCup = normalizeLeagueKeyStatic(league)
    val dbSize = DYNAMIC_POKEMON_DATABASE.size
    val limKey = SameCpLimitedFilterKey(
        normCup = normCup,
        stdLogsSize = rawStdLogs.size,
        stdLogsHash = rawStdLogs.hashCode(),
        newestTs = rawStdLogs.firstOrNull()?.first ?: 0L,
        oldestTs = rawStdLogs.lastOrNull()?.first ?: 0L,
        dbSize = dbSize,
        simEpoch = simulationCacheEpoch,
        cupRankCount = getLeagueRankingsCount(normCup)
    )
    if (dbSize > 0) {
        synchronized(seasonLogsParseCacheLock) {
            SAME_CP_LIMITED_LOGS_CACHE[limKey]?.let { return it }
        }
    }
    val eligiblePool = getTop100MetaCandidatesForLeagueStatic(normCup, 350).map { it.name }
        .ifEmpty { getTopMetaPoolForLeagueStatic(league) }
    val eligibleBaseSet = eligiblePool.map { FormResolver.extractBaseSpecies(it).lowercase() }.toSet()
    val computed = if (eligibleBaseSet.isEmpty()) {
        rawStdLogs
    } else {
        rawStdLogs.mapNotNull { (ts, opps) ->
            val filteredOpps = opps.filter { o ->
                val b = FormResolver.extractBaseSpecies(o).lowercase()
                b.isNotEmpty() && b in eligibleBaseSet
            }
            if (filteredOpps.isNotEmpty()) ts to filteredOpps else null
        }
    }
    if (dbSize > 0) {
        synchronized(seasonLogsParseCacheLock) {
            SAME_CP_LIMITED_LOGS_CACHE[limKey] = computed
        }
    }
    return computed
}

internal fun OverlayService.Companion.computePositionWeightedBrStatic(
    slot: TeamMember,
    oppName: String,
    league: String,
    role: String // "LEAD" | "SWAP" | "CLOSER"
): Double {
    fun br(sU: Int, sO: Int): Double = calculateMatchupRatingStatic(
        myName = slot.name,
        oppName = oppName,
        userShields = sU,
        oppShields = sO,
        league = league,
        myFastMove = slot.fastMove,
        myCharged1 = slot.chargedMove1,
        myCharged2 = slot.chargedMove2,
        myCp = slot.cp,
        myIvs = slot.ivs,
        myPlusMoveLevel = slot.plusMoveLevel,
        myIsBestBuddy = slot.isBestBuddy == true
    ).toDouble()

    return when (role.uppercase()) {
        "LEAD" -> 0.45 * br(1, 1) + 0.35 * br(2, 2) + 0.10 * br(0, 0) + 0.05 * br(1, 2) + 0.05 * br(2, 1)
        "SWAP" -> 0.40 * br(1, 1) + 0.20 * br(1, 0) + 0.20 * br(0, 1) + 0.10 * br(2, 1) + 0.10 * br(0, 0)
        else -> 0.50 * br(0, 0) + 0.20 * br(1, 0) + 0.15 * br(0, 1) + 0.15 * br(1, 1)
    }
}

internal fun OverlayService.Companion.computeWeightedRoleBrTripletStatic(
    b00: Double,
    b01: Double,
    b10: Double,
    b11: Double,
    b12: Double,
    b21: Double,
    b22: Double
): Triple<Double, Double, Double> {
    val leadBr = 0.45 * b11 + 0.35 * b22 + 0.10 * b00 + 0.05 * b12 + 0.05 * b21
    val swapBr = 0.40 * b11 + 0.20 * b10 + 0.20 * b01 + 0.10 * b21 + 0.10 * b00
    val closerBr = 0.50 * b00 + 0.20 * b10 + 0.15 * b01 + 0.15 * b11
    return Triple(leadBr, swapBr, closerBr)
}

internal fun OverlayService.Companion.evaluatePositionWeightedBrStatic(
    slot: TeamMember,
    oppName: String,
    league: String,
    fastMove: String = slot.fastMove,
    charged1: String = slot.chargedMove1,
    charged2: String = slot.chargedMove2
): Triple<Double, Double, Double> {
    val isBb = slot.isBestBuddy == true
    val b00 = calculateMatchupRatingStatic(slot.name, oppName, 0, 0, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b01 = calculateMatchupRatingStatic(slot.name, oppName, 0, 1, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b10 = calculateMatchupRatingStatic(slot.name, oppName, 1, 0, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b11 = calculateMatchupRatingStatic(slot.name, oppName, 1, 1, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b12 = calculateMatchupRatingStatic(slot.name, oppName, 1, 2, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b21 = calculateMatchupRatingStatic(slot.name, oppName, 2, 1, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    val b22 = calculateMatchupRatingStatic(slot.name, oppName, 2, 2, league, fastMove, charged1, charged2, slot.cp, slot.ivs, slot.plusMoveLevel, myIsBestBuddy = isBb).toDouble()
    return computeWeightedRoleBrTripletStatic(b00, b01, b10, b11, b12, b21, b22)
}

private val CACHED_CROWD_ELO_META_BY_LEAGUE = java.util.concurrent.ConcurrentHashMap<String, CrowdEloMetaSnapshot>()
private val CACHED_CROWD_ELO_MISS_KEYS: MutableSet<String> = java.util.Collections.synchronizedSet(HashSet())
private val crowdEloJsonParseLock = Any()
private var cachedCrowdEloRawPrefsJson: String? = null
private var cachedCrowdEloParsedRoot: com.google.gson.JsonObject? = null
private val CACHED_CROWD_META_LAST_FETCH_MS = java.util.concurrent.ConcurrentHashMap<String, Long>()
private val CROWD_META_HTTP_CLIENT: OkHttpClient by lazy {
    OkHttpClient.Builder()
        .connectTimeout(6, java.util.concurrent.TimeUnit.SECONDS)
        .readTimeout(8, java.util.concurrent.TimeUnit.SECONDS)
        .build()
}

internal fun OverlayService.Companion.loadSeasonSyncLogsForLeagueStatic(
    prefs: SharedPreferences?,
    gson: Gson,
    league: String,
    isShow6: Boolean = false,
    empiricalLimit: Int? = null
): List<SyncBattleLogRecord> {
    if (prefs == null) return emptyList()
    val prefKey = if (isShow6) PREFS_KEY_SHOW6_BATTLE_LOGS else PREFS_KEY_BATTLE_LOGS
    val rawJson = prefs.getString(prefKey, "[]") ?: "[]"
    if (rawJson.length <= 2) return emptyList()

    val targetNorm = normalizeLeagueKeyStatic(league)
    val targetRemapped = remapLegacyLeagueForModeStatic(league, isShow6)
    val seasonStartMs = loadCurrentSeasonStartMsStatic(prefs)

    val records: List<SyncBattleLogRecord> = synchronized(seasonLogsParseCacheLock) {
        if (isShow6) {
            if (rawJson == cachedShow6LogsRawJson) {
                cachedShow6LogsParsed
            } else {
                val parsed: List<SyncBattleLogRecord> = try {
                    gson.fromJson(rawJson, object : TypeToken<List<SyncBattleLogRecord>>() {}.type) ?: emptyList()
                } catch (_: Exception) {
                    emptyList()
                }
                cachedShow6LogsRawJson = rawJson
                cachedShow6LogsParsed = parsed
                parsed
            }
        } else {
            if (rawJson == cachedGblLogsRawJson) {
                cachedGblLogsParsed
            } else {
                val parsed: List<SyncBattleLogRecord> = try {
                    gson.fromJson(rawJson, object : TypeToken<List<SyncBattleLogRecord>>() {}.type) ?: emptyList()
                } catch (_: Exception) {
                    emptyList()
                }
                cachedGblLogsRawJson = rawJson
                cachedGblLogsParsed = parsed
                parsed
            }
        }
    }
    if (records.isEmpty()) return emptyList()

    val matching = records.filter { rec ->
        val recNorm = normalizeLeagueKeyStatic(rec.league)
        val recRemap = remapLegacyLeagueForModeStatic(rec.league, isShow6)
        val leagueMatches = rec.league.equals(league, ignoreCase = true) ||
            recNorm.equals(targetNorm, ignoreCase = true) ||
            recRemap.equals(targetRemapped, ignoreCase = true)
        val validOpps = rec.opponents.any { it.isNotBlank() && !it.equals("Waiting...", ignoreCase = true) }
        val inSeason = if (empiricalLimit != null) true else rec.timestampMs >= seasonStartMs
        leagueMatches && validOpps && inSeason
    }.sortedByDescending { it.timestampMs }

    return if (empiricalLimit != null && empiricalLimit > 0) matching.take(empiricalLimit) else matching
}

internal fun OverlayService.Companion.resolveNonStandardObservedMovesStatic(
    opp: OpponentObservedMoves,
    league: String
): Pair<String?, List<String>> {
    val sp = opp.species.trim()
    if (sp.isEmpty() || sp.equals("Waiting...", ignoreCase = true)) return null to emptyList()
    val normLeague = normalizeLeagueKeyStatic(league)
    val stdMeta = resolveRecommendedMovesForSpecies(sp, normLeague)
    val stdFast = stdMeta?.defaultFastMove?.trim().orEmpty()
    val stdC1 = stdMeta?.chargedMove1?.trim().orEmpty()
    val stdC2 = stdMeta?.chargedMove2?.trim().orEmpty()

    val statusUpper = opp.fastStatus?.trim()?.uppercase().orEmpty()
    val obsFast = opp.fastMove?.trim().orEmpty()
    val nonStdFast: String? = when {
        statusUpper == "CONFIRMED_NONSTD" && obsFast.isNotEmpty() && !obsFast.equals("UNKNOWN", ignoreCase = true) -> obsFast
        obsFast.isNotEmpty() &&
            !obsFast.equals("UNKNOWN", ignoreCase = true) &&
            statusUpper != "UNCONFIRMED" &&
            stdFast.isNotEmpty() &&
            !obsFast.equals(stdFast, ignoreCase = true) -> obsFast
        else -> null
    }

    val nonStdCharged = opp.chargedMoves
        .map { it.trim() }
        .filter { cm ->
            cm.isNotEmpty() &&
                !cm.endsWith("+") &&
                (stdC1.isEmpty() || !cm.equals(stdC1, ignoreCase = true)) &&
                (stdC2.isEmpty() || !cm.equals(stdC2, ignoreCase = true))
        }
        .distinctBy { it.lowercase() }

    return nonStdFast to nonStdCharged
}

internal fun parseCrowdEloMetaResponseJson(
    rawJson: String,
    fetchedAtMs: Long = System.currentTimeMillis()
): CrowdEloMetaSnapshot? {
    if (rawJson.isBlank()) return null
    return try {
        val root = JsonParser.parseString(rawJson).asJsonObject
        if (root.has("ok") && !root.get("ok").asBoolean) return null
        val league = root.get("league")?.asString?.trim().orEmpty()
        if (league.isEmpty()) return null
        val seasonId = root.get("seasonId")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
        val seasonStartMs = root.get("seasonStartMs")?.takeIf { !it.isJsonNull }?.asLong ?: 0L
        val combatMode = root.get("combatMode")?.takeIf { !it.isJsonNull }?.asString?.trim()?.ifEmpty { "gbl" } ?: "gbl"
        val eloBucket = root.get("eloBucket")?.takeIf { !it.isJsonNull }?.asInt
        val totalRows = root.get("totalRows")?.takeIf { !it.isJsonNull }?.asInt ?: 0
        val eloTaggedRows = root.get("eloTaggedRows")?.takeIf { !it.isJsonNull }?.asInt ?: 0
        val effectiveSampleSize = root.get("effectiveSampleSize")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0
        val uniqueTrainers = root.get("uniqueTrainers")?.takeIf { !it.isJsonNull }?.asInt ?: 0

        fun readShareMapFromObj(parentObj: com.google.gson.JsonObject, objName: String): Map<String, Double> {
            val out = LinkedHashMap<String, Double>()
            val obj = parentObj.get(objName)?.takeIf { it.isJsonObject }?.asJsonObject ?: return out
            for ((k, v) in obj.entrySet()) {
                val d = if (v != null && !v.isJsonNull && v.isJsonPrimitive) v.asDouble else 0.0
                if (k.isNotBlank() && d > 0.0) out[k] = d
            }
            return out
        }

        fun readShareMap(objName: String): Map<String, Double> = readShareMapFromObj(root, objName)

        fun parseWindowSlice(winObj: com.google.gson.JsonObject?): OverlayService.Companion.CrowdMetaWindowSlice? {
            if (winObj == null) return null
            val coresList = ArrayList<GoBattleLogCorePair>()
            val rawCores = winObj.get("corePairs")?.takeIf { it.isJsonArray }?.asJsonArray
            if (rawCores != null) {
                for (ce in rawCores) {
                    if (!ce.isJsonObject) continue
                    val co = ce.asJsonObject
                    val a = co.get("a")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
                    val b = co.get("b")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
                    val sh = co.get("share")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0
                    if (a.isNotEmpty() && b.isNotEmpty() && sh > 0.0) {
                        coresList.add(GoBattleLogCorePair(a, b, sh))
                    }
                }
            }
            return OverlayService.Companion.CrowdMetaWindowSlice(
                cutoffMs = winObj.get("cutoffMs")?.takeIf { !it.isJsonNull }?.asLong ?: 0L,
                totalRows = winObj.get("totalRows")?.takeIf { !it.isJsonNull }?.asInt ?: 0,
                effectiveSampleSize = winObj.get("effectiveSampleSize")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0,
                leadShares = readShareMapFromObj(winObj, "leadShares"),
                backShares = readShareMapFromObj(winObj, "backShares"),
                fieldShares = readShareMapFromObj(winObj, "fieldShares"),
                corePairs = coresList
            )
        }

        val windowsObj = root.get("windows")?.takeIf { it.isJsonObject }?.asJsonObject
        val windowsBundle = if (windowsObj != null) {
            OverlayService.Companion.CrowdMetaWindowsBundle(
                w24h = parseWindowSlice(windowsObj.get("w24h")?.takeIf { it.isJsonObject }?.asJsonObject),
                w72h = parseWindowSlice(windowsObj.get("w72h")?.takeIf { it.isJsonObject }?.asJsonObject),
                w14d = parseWindowSlice(windowsObj.get("w14d")?.takeIf { it.isJsonObject }?.asJsonObject)
            )
        } else null

        val speciesMovesOut = LinkedHashMap<String, CrowdSpeciesMoveEntry>()
        val smObj = root.get("speciesMoves")?.takeIf { it.isJsonObject }?.asJsonObject
        if (smObj != null) {
            for ((spName, rawEl) in smObj.entrySet()) {
                if (spName.isBlank() || rawEl == null || !rawEl.isJsonObject) continue
                val recObj = rawEl.asJsonObject
                val fastW = recObj.get("fastTotalWeight")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0
                val chargedW = recObj.get("chargedTotalWeight")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0
                val fastMap = LinkedHashMap<String, Double>()
                recObj.get("fast")?.takeIf { it.isJsonObject }?.asJsonObject?.entrySet()?.forEach { (mk, mv) ->
                    val dv = if (mv != null && !mv.isJsonNull) mv.asDouble else 0.0
                    if (mk.isNotBlank() && dv > 0.0) fastMap[mk] = dv
                }
                val chargedMap = LinkedHashMap<String, Double>()
                recObj.get("charged")?.takeIf { it.isJsonObject }?.asJsonObject?.entrySet()?.forEach { (mk, mv) ->
                    val dv = if (mv != null && !mv.isJsonNull) mv.asDouble else 0.0
                    if (mk.isNotBlank() && dv > 0.0) chargedMap[mk] = dv
                }
                speciesMovesOut[spName] = CrowdSpeciesMoveEntry(
                    fastTotalWeight = fastW,
                    chargedTotalWeight = chargedW,
                    fast = fastMap,
                    charged = chargedMap
                )
            }
        }

        CrowdEloMetaSnapshot(
            league = league,
            seasonId = seasonId,
            seasonStartMs = seasonStartMs,
            combatMode = combatMode,
            eloBucket = eloBucket,
            totalRows = totalRows,
            eloTaggedRows = eloTaggedRows,
            effectiveSampleSize = effectiveSampleSize,
            uniqueTrainers = uniqueTrainers,
            fetchedAtMs = fetchedAtMs,
            leadShares = readShareMap("leadShares"),
            backShares = readShareMap("backShares"),
            fieldShares = readShareMap("fieldShares"),
            windows = windowsBundle,
            speciesMoves = speciesMovesOut
        )
    } catch (_: Exception) {
        null
    }
}

internal fun OverlayService.Companion.loadCrowdEloMetaForLeagueStatic(
    prefs: SharedPreferences?,
    league: String,
    userElo: Int? = activeCurrentUserElo
): CrowdEloMetaSnapshot? {
    val normLeague = normalizeLeagueKeyStatic(league)
    val eloBucket = userElo?.takeIf { it in 300..3800 }?.let { ((it / 50.0).roundToInt() * 50).coerceIn(300, 3800) }
    val exactKey = "$normLeague|${eloBucket ?: "all"}"
    CACHED_CROWD_ELO_META_BY_LEAGUE[exactKey]?.let { return it }

    if (prefs != null) {
        try {
            val rawMapJson = prefs.getString(PREFS_KEY_CROWD_ELO_META_CACHE_JSON, null)
            val rootObj: com.google.gson.JsonObject? = synchronized(crowdEloJsonParseLock) {
                if (rawMapJson != cachedCrowdEloRawPrefsJson) {
                    CACHED_CROWD_ELO_MISS_KEYS.clear()
                    cachedCrowdEloRawPrefsJson = rawMapJson
                    cachedCrowdEloParsedRoot = if (!rawMapJson.isNullOrBlank()) {
                        try { JsonParser.parseString(rawMapJson).asJsonObject } catch (_: Exception) { null }
                    } else {
                        null
                    }
                }
                cachedCrowdEloParsedRoot
            }
            if (rootObj != null && exactKey !in CACHED_CROWD_ELO_MISS_KEYS) {
                val bestEl = rootObj.get(exactKey) ?: rootObj.get("$normLeague|all")
                if (bestEl != null && bestEl.isJsonObject) {
                    val obj = bestEl.asJsonObject
                    val snap = Gson().fromJson(obj, CrowdEloMetaSnapshot::class.java)
                    if (snap != null && snap.league.isNotBlank()) {
                        CACHED_CROWD_ELO_META_BY_LEAGUE[exactKey] = snap
                        return snap
                    }
                }
                CACHED_CROWD_ELO_MISS_KEYS.add(exactKey)
            }
        } catch (_: Exception) {}
    }

    return CACHED_CROWD_ELO_META_BY_LEAGUE.entries.firstOrNull { (k, v) ->
        k.startsWith("$normLeague|") && v.fieldShares.isNotEmpty()
    }?.value
}

internal fun OverlayService.Companion.refreshCrowdEloMetaCacheAsync(
    prefs: SharedPreferences,
    league: String,
    userElo: Int? = activeCurrentUserElo,
    forceRefresh: Boolean = false,
    onUpdated: (() -> Unit)? = null
) {
    val normLeague = normalizeLeagueKeyStatic(league)
    val eloBucket = userElo?.takeIf { it in 300..3800 }?.let { ((it / 50.0).roundToInt() * 50).coerceIn(300, 3800) }
    val cacheKey = "$normLeague|${eloBucket ?: "all"}"
    val nowMs = System.currentTimeMillis()
    val lastFetch = CACHED_CROWD_META_LAST_FETCH_MS[cacheKey] ?: 0L
    if (!forceRefresh && (nowMs - lastFetch) < 5 * 60_000L && CACHED_CROWD_ELO_META_BY_LEAGUE.containsKey(cacheKey)) {
        return
    }
    CACHED_CROWD_META_LAST_FETCH_MS[cacheKey] = nowMs

    Thread {
        try {
            val encodedLeague = java.net.URLEncoder.encode(normLeague, "UTF-8")
            val eloQuery = if (eloBucket != null) "&elo=$eloBucket" else ""
            val url = "$CLOUDFLARE_TELEMETRY_WORKER_URL/v1/meta/crowd-elo?league=$encodedLeague$eloQuery&mode=gbl"
            val req = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .build()
            CROWD_META_HTTP_CLIENT.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@Thread
                val body = resp.body?.string().orEmpty()
                val parsed = parseCrowdEloMetaResponseJson(body, System.currentTimeMillis()) ?: return@Thread
                CACHED_CROWD_ELO_META_BY_LEAGUE[cacheKey] = parsed
                CACHED_CROWD_ELO_META_BY_LEAGUE["$normLeague|latest"] = parsed
                CACHED_CROWD_ELO_MISS_KEYS.clear()
                synchronized(crowdEloJsonParseLock) {
                    cachedCrowdEloRawPrefsJson = null
                    cachedCrowdEloParsedRoot = null
                }
                try {
                    val existingRaw = prefs.getString(PREFS_KEY_CROWD_ELO_META_CACHE_JSON, null)
                    val rootObj = if (!existingRaw.isNullOrBlank()) {
                        try { JsonParser.parseString(existingRaw).asJsonObject } catch (_: Exception) { com.google.gson.JsonObject() }
                    } else {
                        com.google.gson.JsonObject()
                    }
                    val gsonInst = Gson()
                    rootObj.add(cacheKey, JsonParser.parseString(gsonInst.toJson(parsed)))
                    rootObj.add("$normLeague|all", JsonParser.parseString(gsonInst.toJson(parsed)))
                    prefs.edit().putString(PREFS_KEY_CROWD_ELO_META_CACHE_JSON, rootObj.toString()).apply()
                } catch (_: Exception) {}
                simulationCacheEpoch++
                clearTeamAndMetaCachesStatic()
                if (onUpdated != null) {
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        try { onUpdated.invoke() } catch (_: Exception) {}
                    }
                }
            }
        } catch (_: Exception) {}
    }.start()
}

internal fun OverlayService.Companion.resolveBlendedSpeciesMovesetStatic(
    oppName: String,
    league: String,
    seasonSyncLogs: List<SyncBattleLogRecord> = emptyList(),
    crowdSnapshot: CrowdEloMetaSnapshot? = null,
    prefs: SharedPreferences? = null,
    userElo: Int? = activeCurrentUserElo
): BlendedSpeciesMovesetProfile {
    val normLeague = normalizeLeagueKeyStatic(league)
    val meta = resolveRecommendedMovesForSpecies(oppName, normLeague)
    val canonicalSpecies = meta?.name?.takeIf { it.isNotBlank() } ?: oppName.trim()
    val stdFast = meta?.defaultFastMove?.trim().orEmpty()
    val stdC1 = meta?.chargedMove1?.trim().orEmpty()
    val stdC2 = meta?.chargedMove2?.trim().orEmpty()
    val (poolFastRaw, poolChargedRaw) = getAvailableMovePoolForSpeciesStatic(canonicalSpecies, normLeague)
    val legalFastList: List<String> = (listOf(stdFast) + poolFastRaw)
        .map { it.trim() }
        .filter { it.isNotEmpty() && !it.equals("Struggle", ignoreCase = true) }
        .distinctBy { it.lowercase() }
    val legalChargedList: List<String> = (listOf(stdC1, stdC2) + poolChargedRaw)
        .map { it.trim() }
        .filter { it.isNotEmpty() && !it.endsWith("+") && !it.equals("Struggle", ignoreCase = true) && !it.equals("Frustration", ignoreCase = true) }
        .distinctBy { it.lowercase() }

    val fastCanonicalByLower = legalFastList.associateBy { it.lowercase() }
    val chargedCanonicalByLower = legalChargedList.associateBy { it.lowercase() }

    val fastCounts = LinkedHashMap<String, Double>()
    val chargedCounts = LinkedHashMap<String, Double>()

    // 1. PvPoke Baseline Dirichlet Prior
    for (fm in legalFastList) {
        fastCounts[fm] = if (fm.equals(stdFast, ignoreCase = true)) 3.0 else 0.20
    }
    for (cm in legalChargedList) {
        val isStd = cm.equals(stdC1, ignoreCase = true) || cm.equals(stdC2, ignoreCase = true)
        chargedCounts[cm] = if (isStd) 3.5 else 0.25
    }

    // 2. Personal Current-Season Battle Logs (Across all ELO bands, weighted by recency & proximity to current ELO)
    val isShow6Mode = prefs?.getString("gbl_app_combat_mode_v1", "gbl") == "show6"
    val lambda = (if (isShow6Mode) activeShow6MetaDecayFactor else activeGblMetaDecayFactor).toDouble().coerceIn(0.0, 0.25)
    val targetElo = (userElo ?: getCurrentUserEloStatic(prefs) ?: activeCurrentUserElo)?.takeIf { it in 300..3800 }
    val targetBase = FormResolver.extractBaseSpecies(canonicalSpecies).lowercase()
    val targetIsShadow = canonicalSpecies.contains("Shadow", ignoreCase = true)

    val matchingSeasonLogs = seasonSyncLogs
        .filter { rec ->
            normalizeLeagueKeyStatic(rec.league).equals(normLeague, ignoreCase = true) &&
                !rec.oppObservedMoves.isNullOrEmpty()
        }
        .sortedByDescending { it.timestampMs }

    matchingSeasonLogs.forEachIndexed { idx, rec ->
        val recW = kotlin.math.exp(-lambda * idx.toDouble())
        val entryElo = rec.userElo?.takeIf { it in 300..3800 }
        val eloW = when {
            targetElo == null -> 1.0
            entryElo != null -> max(0.25, kotlin.math.exp(-((entryElo - targetElo) / 225.0).let { d -> d * d }))
            else -> 0.60
        }
        val obsW = 1.6 * recW * eloW
        val obsList = rec.oppObservedMoves ?: return@forEachIndexed
        for (obs in obsList) {
            val obsSp = obs.species.trim()
            if (obsSp.isEmpty()) continue
            val sameExact = obsSp.equals(canonicalSpecies, ignoreCase = true) || obsSp.equals(oppName.trim(), ignoreCase = true)
            val sameBase = FormResolver.extractBaseSpecies(obsSp).lowercase() == targetBase
            if (!sameExact && !(sameBase && obsSp.contains("Shadow", ignoreCase = true) == targetIsShadow)) continue

            val fStatus = obs.fastStatus?.trim()?.uppercase().orEmpty()
            val obsFastRaw = obs.fastMove?.trim().orEmpty()
            if (obsFastRaw.isNotEmpty() && !obsFastRaw.equals("UNKNOWN", ignoreCase = true) &&
                (fStatus == "CONFIRMED_STD" || fStatus == "CONFIRMED_NONSTD" || fStatus.startsWith("CONFIRMED"))
            ) {
                val canonF = fastCanonicalByLower[obsFastRaw.lowercase()] ?: obsFastRaw
                fastCounts[canonF] = (fastCounts[canonF] ?: 0.0) + obsW
            }
            for (cmRaw in obs.chargedMoves.distinctBy { it.lowercase() }) {
                val cm = cmRaw.trim()
                if (cm.isEmpty() || cm.endsWith("+")) continue
                val canonC = chargedCanonicalByLower[cm.lowercase()] ?: cm
                chargedCounts[canonC] = (chargedCounts[canonC] ?: 0.0) + obsW
            }
        }
    }

    // 3. Crowd D1 ELO-Weighted Telemetry (includes user's own uploaded logs)
    val resolvedCrowd = crowdSnapshot ?: loadCrowdEloMetaForLeagueStatic(prefs, normLeague, targetElo)
    val crowdEntry = resolvedCrowd?.speciesMoves?.entries?.firstOrNull { (spK, _) ->
        spK.equals(canonicalSpecies, ignoreCase = true) ||
            spK.equals(oppName.trim(), ignoreCase = true) ||
            (FormResolver.extractBaseSpecies(spK).lowercase() == targetBase && spK.contains("Shadow", ignoreCase = true) == targetIsShadow)
    }?.value
    if (crowdEntry != null) {
        val fTot = crowdEntry.fastTotalWeight
        if (fTot > 0.0 && crowdEntry.fast.isNotEmpty()) {
            val cStrengthF = min(7.5, fTot * 0.55)
            for ((fmRaw, fmW) in crowdEntry.fast) {
                val canonF = fastCanonicalByLower[fmRaw.lowercase()] ?: fmRaw
                fastCounts[canonF] = (fastCounts[canonF] ?: 0.0) + cStrengthF * (fmW / fTot).coerceIn(0.0, 1.0)
            }
        }
        val cTot = crowdEntry.chargedTotalWeight
        if (cTot > 0.0 && crowdEntry.charged.isNotEmpty()) {
            val cStrengthC = min(13.0, cTot * 0.55)
            for ((cmRaw, cmW) in crowdEntry.charged) {
                val canonC = chargedCanonicalByLower[cmRaw.lowercase()] ?: cmRaw
                val shareOfSpecies = (cmW / cTot).coerceIn(0.0, 1.0)
                chargedCounts[canonC] = (chargedCounts[canonC] ?: 0.0) + cStrengthC * shareOfSpecies * 0.5
            }
        }
    }

    val fastSum = fastCounts.values.sum().takeIf { it > 0.0 } ?: 1.0
    val fastWeights = fastCounts.entries
        .sortedByDescending { it.value }
        .associate { it.key to (it.value / fastSum) }
    val chargedSum = chargedCounts.values.sum().takeIf { it > 0.0 } ?: 1.0
    val chargedWeights = chargedCounts.entries
        .sortedByDescending { it.value }
        .associate { it.key to (it.value / chargedSum) }

    val orderedFast: List<String> = fastWeights.keys.toList()
    val orderedCharged: List<String> = chargedWeights.keys.toList()
    val primaryFast = orderedFast.firstOrNull() ?: stdFast
    val primaryC1 = orderedCharged.getOrNull(0) ?: stdC1
    val primaryC2 = orderedCharged.getOrNull(1) ?: stdC2.ifBlank { primaryC1 }

    val altFastCand = orderedFast.getOrNull(1)?.takeIf { (fastWeights[it] ?: 0.0) >= 0.16 }
    val altChargedCand = orderedCharged.getOrNull(2)?.takeIf { (chargedWeights[it] ?: 0.0) >= 0.15 }
    val altShare = max(altFastCand?.let { fastWeights[it] } ?: 0.0, (altChargedCand?.let { chargedWeights[it] } ?: 0.0) * 1.4).coerceIn(0.0, 0.40)

    return BlendedSpeciesMovesetProfile(
        species = canonicalSpecies,
        primaryFastMove = primaryFast,
        primaryCharged1 = primaryC1,
        primaryCharged2 = primaryC2,
        fastMoveWeights = fastWeights,
        chargedMoveWeights = chargedWeights,
        orderedFastMoves = orderedFast,
        orderedChargedMoves = orderedCharged,
        altComboFastMove = if (altFastCand != null || altChargedCand != null) (altFastCand ?: primaryFast) else null,
        altComboCharged1 = if (altFastCand != null || altChargedCand != null) primaryC1 else null,
        altComboCharged2 = if (altFastCand != null || altChargedCand != null) (altChargedCand ?: primaryC2) else null,
        altComboShare = if (altFastCand != null || altChargedCand != null) altShare else 0.0
    )
}

private val CANONICAL_META_SPECIES_ALIASES_KT: Map<String, String> = mapOf(
    "ho_oh" to "Ho-Oh",
    "kommo_o" to "Kommo-o",
    "hakamo_o" to "Hakamo-o",
    "jangmo_o" to "Jangmo-o",
    "porygon_z" to "Porygon-Z",
    "porygon2" to "Porygon2",
    "mr_mime" to "Mr. Mime",
    "mr_rime" to "Mr. Rime",
    "mime_jr" to "Mime Jr.",
    "tapu_fini" to "Tapu Fini",
    "tapu_bulu" to "Tapu Bulu",
    "tapu_koko" to "Tapu Koko",
    "tapu_lele" to "Tapu Lele",
    "zacian_crowned_sword" to "Zacian (Crowned Sword)",
    "zacian (crowned sword)" to "Zacian (Crowned Sword)",
    "zamazenta_crowned_shield" to "Zamazenta (Crowned Shield)",
    "zamazenta (crowned shield)" to "Zamazenta (Crowned Shield)",
    "zygarde_complete" to "Zygarde (Complete)",
    "zygarde (complete forme)" to "Zygarde (Complete)",
    "zygarde (complete)" to "Zygarde (Complete)",
    "keldeo" to "Keldeo (Resolute)",
    "keldeo_ordinary" to "Keldeo (Ordinary)",
    "keldeo_resolute" to "Keldeo (Resolute)",
    "palkia_origin" to "Palkia (Origin)",
    "dialga_origin" to "Dialga (Origin)",
    "giratina_origin" to "Giratina (Origin)",
    "giratina_altered" to "Giratina (Altered)",
    "kyurem_white" to "Kyurem (White)",
    "kyurem_black" to "Kyurem (Black)",
    "necrozma_dusk_mane" to "Necrozma (Dusk Mane)",
    "necrozma_dawn_wings" to "Necrozma (Dawn Wings)",
    "landorus_therian" to "Landorus (Therian)",
    "landorus_incarnate" to "Landorus (Incarnate)",
    "thundurus_therian" to "Thundurus (Therian)",
    "thundurus_incarnate" to "Thundurus (Incarnate)",
    "tornadus_therian" to "Tornadus (Therian)",
    "tornadus_incarnate" to "Tornadus (Incarnate)",
    "enamorus_incarnate" to "Enamorus (Incarnate)",
    "enamorus_therian" to "Enamorus (Therian)",
    "urshifu_rapid_strike" to "Urshifu (Rapid Strike)",
    "urshifu_single_strike" to "Urshifu (Single Strike)",
    "meloetta_aria" to "Meloetta (Aria)",
    "deoxys_defense" to "Deoxys (Defense)",
    "deoxys_attack" to "Deoxys (Attack)",
    "deoxys_speed" to "Deoxys (Speed)",
    "deoxys_normal" to "Deoxys (Normal)",
    "morpeko_full_belly" to "Morpeko",
    "morpeko (full belly)" to "Morpeko",
    "oinkologne_female" to "Oinkologne (Female)",
    "oinkologne_male" to "Oinkologne",
    "gastrodon_east" to "Gastrodon",
    "gastrodon_west" to "Gastrodon",
    "lycanroc_midnight" to "Lycanroc (Midnight)",
    "lycanroc_midday" to "Lycanroc (Midday)",
    "lycanroc_dusk" to "Lycanroc (Dusk)",
    "wormadam_trash" to "Wormadam (Trash)",
    "wormadam_sandy" to "Wormadam (Sandy)",
    "wormadam_plant" to "Wormadam (Plant)",
    "castform_sunny" to "Castform (Sunny)",
    "castform_rainy" to "Castform (Rainy)",
    "castform_snowy" to "Castform (Snowy)",
    "cherrim_sunshine" to "Cherrim (Sunshine)",
    "cherrim_overcast" to "Cherrim (Overcast)",
    "oricorio_pom_pom" to "Oricorio (Pom-Pom)",
    "oricorio_baile" to "Oricorio (Baile)",
    "oricorio_pau" to "Oricorio (Pa'u)",
    "oricorio_sensu" to "Oricorio (Sensu)",
    "toxtricity_amped" to "Toxtricity",
    "toxtricity_low_key" to "Toxtricity"
)

private val REGIONAL_SUFFIX_TO_PREFIX_KT: Map<String, String> = mapOf(
    "alolan" to "Alolan",
    "alola" to "Alolan",
    "galarian" to "Galarian",
    "galar" to "Galarian",
    "hisuian" to "Hisuian",
    "hisui" to "Hisuian",
    "paldean" to "Paldean",
    "paldea" to "Paldean"
)

internal fun OverlayService.Companion.isSuboptimalZygardeMetaFormStatic(rawNameOrId: String, league: String): Boolean {
    if (getLeagueCpCapStatic(normalizeLeagueKeyStatic(league)) <= 1500) return false
    val low = rawNameOrId.trim()
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("_shadow$", RegexOption.IGNORE_CASE), "")
        .trim()
        .lowercase()
    return low == "zygarde_50" || low == "zygarde_10" ||
        low == "zygarde (50% forme)" || low == "zygarde (50%)" || low == "zygarde 50%" ||
        low == "zygarde (10% forme)" || low == "zygarde (10%)" || low == "zygarde 10%"
}

private val CANONICAL_META_NAME_CACHE_KT: java.util.concurrent.ConcurrentHashMap<String, String> =
    java.util.concurrent.ConcurrentHashMap(512)
@Volatile
private var lastCanonicalMetaCacheEpochKt: String = ""

internal fun OverlayService.Companion.canonicalizeMetaPokemonNameStatic(rawName: String, league: String? = null): String {
    val trimmed = rawName.trim()
    if (trimmed.isEmpty() || trimmed.equals("unknown", ignoreCase = true) || trimmed.equals("waiting...", ignoreCase = true) || trimmed == "?") {
        return ""
    }
    val epoch = "${LIVE_RANKINGS_MAP["GREAT LEAGUE"]?.size ?: 0}|${LIVE_RANKINGS_MAP["ULTRA LEAGUE"]?.size ?: 0}|${LIVE_RANKINGS_MAP["MASTER LEAGUE"]?.size ?: 0}|${DYNAMIC_POKEMON_DATABASE.size}"
    if (epoch != lastCanonicalMetaCacheEpochKt) {
        CANONICAL_META_NAME_CACHE_KT.clear()
        lastCanonicalMetaCacheEpochKt = epoch
    } else if (CANONICAL_META_NAME_CACHE_KT.size >= 4096) {
        CANONICAL_META_NAME_CACHE_KT.clear()
    }
    val cacheKey = "$trimmed|${league.orEmpty()}"
    CANONICAL_META_NAME_CACHE_KT[cacheKey]?.let { return it }
    val resolved = canonicalizeMetaPokemonNameUncachedStatic(trimmed, league)
    CANONICAL_META_NAME_CACHE_KT[cacheKey] = resolved
    return resolved
}

private fun OverlayService.Companion.canonicalizeMetaPokemonNameUncachedStatic(trimmed: String, league: String?): String {
    var isShadow = trimmed.startsWith("Shadow ", ignoreCase = true) ||
        trimmed.contains("(Shadow)", ignoreCase = true) ||
        trimmed.lowercase().endsWith("_shadow")
    var work = trimmed
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
        .replace(Regex("_shadow$", RegexOption.IGNORE_CASE), "")
        .trim()
    if (work.isEmpty()) return ""

    val lowerWork = work.lowercase()
    val targetLeagueEarly = normalizeLeagueKeyStatic(league?.takeIf { it.isNotBlank() } ?: "MASTER LEAGUE")
    if (lowerWork == "zygarde" || lowerWork.startsWith("zygarde ") || lowerWork.startsWith("zygarde(") || lowerWork.startsWith("zygarde_")) {
        val zCanon = if (getLeagueCpCapStatic(targetLeagueEarly) > 1500) {
            "Zygarde (Complete)"
        } else {
            resolveRecommendedMovesForSpecies(if (isShadow) "Shadow $work" else work, targetLeagueEarly)
                ?.name?.trim()?.replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")?.trim()
                ?.takeIf { it.isNotEmpty() } ?: "Zygarde (50% Forme)"
        }
        return if (isShadow && !zCanon.startsWith("Shadow ", ignoreCase = true)) "Shadow $zCanon" else zCanon
    }

    CANONICAL_META_SPECIES_ALIASES_KT[lowerWork]?.let { aliased ->
        work = aliased
    } ?: run {
        // Check exact speciesId match inside all known PokemonMeta
        val bySpeciesId = getAllPokemonMeta().firstOrNull {
            it.speciesId.equals(lowerWork, ignoreCase = true) ||
                it.speciesId.equals("${lowerWork}_shadow", ignoreCase = true)
        }
        if (bySpeciesId != null) {
            work = bySpeciesId.name.replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "").trim()
        } else if (work.contains('_')) {
            var megaSuffix = ""
            var rawStem = work
            Regex("_mega_([xy])$", RegexOption.IGNORE_CASE).find(rawStem)?.let { m ->
                megaSuffix = " (Mega ${m.groupValues[1].uppercase()})"
                rawStem = rawStem.substring(0, m.range.first)
            } ?: Regex("_mega$", RegexOption.IGNORE_CASE).find(rawStem)?.let { m ->
                megaSuffix = " (Mega)"
                rawStem = rawStem.substring(0, m.range.first)
            } ?: Regex("_primal$", RegexOption.IGNORE_CASE).find(rawStem)?.let { m ->
                megaSuffix = " (Primal)"
                rawStem = rawStem.substring(0, m.range.first)
            }
            val parts = rawStem.lowercase().split('_').filter { it.isNotEmpty() }
            if (megaSuffix.isEmpty() && parts.size >= 2 && REGIONAL_SUFFIX_TO_PREFIX_KT.containsKey(parts.last())) {
                val regPrefix = REGIONAL_SUFFIX_TO_PREFIX_KT[parts.last()]!!
                val baseTitle = parts.dropLast(1).joinToString(" ") { p ->
                    p.replaceFirstChar { ch -> ch.uppercase() }
                }
                work = "$regPrefix $baseTitle"
            } else {
                work = parts.joinToString(" ") { p -> p.replaceFirstChar { ch -> ch.uppercase() } } + megaSuffix
            }
        }
    }

    // Normalize "Species (Alolan/Galarian/Hisuian/Paldean)" -> "Alolan/Galarian/Hisuian/Paldean Species"
    Regex("^(.+?)\\s*\\((Alolan|Galarian|Hisuian|Paldean)\\)$", RegexOption.IGNORE_CASE).matchEntire(work)?.let { m ->
        val reg = m.groupValues[2].lowercase().replaceFirstChar { it.uppercase() }
        work = "$reg ${m.groupValues[1].trim()}"
    }
    work = canonicalizeMegaFormDisplayNameStatic(work)

    val targetLeague = league?.takeIf { it.isNotBlank() } ?: "MASTER LEAGUE"
    val resolved = resolveRecommendedMovesForSpecies(if (isShadow) "Shadow $work" else work, targetLeague)
    if (resolved == null) {
        val alnumClean = work.replace(Regex("[^A-Za-z0-9]"), "")
        val hasBadDigit = Regex("\\d").containsMatchIn(work.replace(Regex("porygon2", RegexOption.IGNORE_CASE), ""))
        if (alnumClean.length < 3 || work.none { it.isLetter() } || hasBadDigit) {
            return ""
        }
    }
    var finalName = resolved?.name?.trim()?.takeIf { it.isNotEmpty() }
        ?: if (isShadow && !work.startsWith("Shadow ", ignoreCase = true)) "Shadow $work" else work
    if (isMegaOrPrimalSpeciesStatic(finalName)) {
        val hasSh = finalName.startsWith("Shadow ", ignoreCase = true)
        val body = canonicalizeMegaFormDisplayNameStatic(finalName.replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), ""))
        finalName = if (hasSh) "Shadow $body" else body
    }
    if (isShadow && !finalName.startsWith("Shadow ", ignoreCase = true)) {
        return "Shadow $finalName"
    }
    return finalName
}

internal data class FourTierMetaWeights(
    val wPersonal: Double,
    val wStdCup: Double,
    val wSheet: Double,
    val wGblLog: Double,
    val wSilphCrowd: Double,
    val wPvPoke: Double
)

internal fun compute4TierMetaWeightsStatic(
    nPersonal: Int,
    personalCapMax: Double,
    hasGblSnapshot: Boolean,
    nGblSample: Int,
    gblAgeHours: Double,
    hasSilphCrowd: Boolean,
    nSilphEffective: Double,
    limitedStdRawW: Double = 0.0,
    isShow6: Boolean = false,
    sheetRawW: Double = 0.0
): FourTierMetaWeights {
    val cap = personalCapMax.coerceIn(0.50, 0.75)
    val wPersonal = if (nPersonal > 0) {
        if (isShow6) {
            cap * min(1.0, nPersonal.toDouble() / 50.0)
        } else {
            cap * (1.0 - exp(-(nPersonal.toDouble() / 12.5).pow(1.6)))
        }
    } else 0.0

    if (isShow6) {
        val remAfterPers = (1.0 - wPersonal).coerceAtLeast(0.0)
        val wSheet = (remAfterPers * sheetRawW.coerceIn(0.0, 1.0)).coerceIn(0.0, remAfterPers)
        val wPvPoke = (remAfterPers - wSheet).coerceAtLeast(0.0)
        return FourTierMetaWeights(
            wPersonal = wPersonal,
            wStdCup = 0.0,
            wSheet = wSheet,
            wGblLog = 0.0,
            wSilphCrowd = 0.0,
            wPvPoke = wPvPoke
        )
    }

    // Reserve >= 10% hard PvPoke floor before splitting remaining budget E across GBL & SilphScope
    val budgetE = (1.0 - wPersonal - 0.10).coerceAtLeast(0.0)
    val fGbl = if (hasGblSnapshot && nGblSample > 0) {
        exp(-(max(0.0, gblAgeHours - 24.0)) / 120.0)
    } else 0.0
    val cGbl = if (hasGblSnapshot && nGblSample > 0) {
        (nGblSample.toDouble() / (nGblSample.toDouble() + 40.0)) * fGbl
    } else 0.0
    val uGbl = 0.78 * cGbl

    val cSilph = if (hasSilphCrowd && nSilphEffective > 0.0) {
        nSilphEffective / (nSilphEffective + 200.0)
    } else 0.0
    val uSilph = (if (uGbl > 0.0) 0.55 else 0.80) * cSilph

    val uMid = uGbl + uSilph
    val scaleMid = if (uMid > 0.88) 0.88 / uMid else 1.0
    var wGbl = budgetE * uGbl * scaleMid
    var wSilph = budgetE * uSilph * scaleMid
    var wPvPoke = (1.0 - wPersonal - wGbl - wSilph).coerceAtLeast(0.0)

    var wStdCup = 0.0
    if (limitedStdRawW > 0.0) {
        val nonPersonal = (1.0 - wPersonal).coerceAtLeast(0.0)
        if (nonPersonal > 0.0) {
            wStdCup = min(limitedStdRawW, nonPersonal * 0.65)
            val shrink = ((nonPersonal - wStdCup) / nonPersonal).coerceIn(0.0, 1.0)
            wGbl *= shrink
            wSilph *= shrink
            wPvPoke *= shrink
        }
    }

    val total = (wPersonal + wStdCup + wGbl + wSilph + wPvPoke).takeIf { it > 0.0 } ?: 1.0
    return FourTierMetaWeights(
        wPersonal = wPersonal / total,
        wStdCup = wStdCup / total,
        wGblLog = wGbl / total,
        wSilphCrowd = wSilph / total,
        wPvPoke = wPvPoke / total,
        wSheet = 0.0
    )
}

internal data class BlendedGblSnapshot(
    val normLeague: String,
    val eloRangeLabel: String,
    val effectiveSampleSize: Int,
    val newestCapturedAtMs: Long,
    val ageHours: Double,
    val leadShares: Map<String, Double>,
    val backShares: Map<String, Double>,
    val fieldShares: Map<String, Double>,
    val corePairs: List<GoBattleLogCorePair>,
    val leadBackPairs: List<GoBattleLogLeadBackPair>
)

internal fun OverlayService.Companion.resolveGaussianBlendedGblSnapshotStatic(
    normLeague: String,
    userElo: Int?,
    nowMs: Long = System.currentTimeMillis()
): BlendedGblSnapshot? {
    val allMap = GoBattleLogImporter.getActiveSnapshotsMap()
    if (allMap.isEmpty()) return null

    val matchingActive = allMap.values.filter { snap ->
        !snap.deleted &&
            snap.sampleSizeEstimate > 0 &&
            snap.fieldShares.isNotEmpty() &&
            normalizeLeagueKeyStatic(snap.league).equals(normLeague, ignoreCase = true)
    }
    if (matchingActive.isEmpty()) return null

    val cleanElo = userElo?.takeIf { it in 300..3800 }
    val selectedWithWeights: List<Pair<GoBattleLogMetaSnapshot, Double>> = if (cleanElo != null) {
        val rankedAll = matchingActive.filter { !it.eloBucket.equals("unranked", ignoreCase = true) && it.maxElo > 0 }
        // Overlapping [elo - 150, elo + 150] ranked buckets (normally the 2 centered 100-ELO ranges)
        val inWindow = rankedAll.filter { snap ->
            snap.maxElo >= (cleanElo - 150) && snap.minElo <= (cleanElo + 150)
        }.ifEmpty {
            // Early-season / ELO-jump fallback: nearest ranked bucket within +/- 300 if any
            rankedAll.filter { snap -> snap.maxElo >= (cleanElo - 300) && snap.minElo <= (cleanElo + 300) }
        }
        val chosenRanked = if (inWindow.isNotEmpty()) {
            inWindow.map { snap ->
                val center = (snap.minElo + snap.maxElo) * 0.5
                val dist = center - cleanElo.toDouble()
                val gW = exp(-0.5 * (dist / 100.0).pow(2.0)) * min(1.0, snap.sampleSizeEstimate.toDouble() / 40.0)
                snap to gW.coerceAtLeast(0.05)
            }
        } else {
            emptyList()
        }
        if (chosenRanked.isNotEmpty()) chosenRanked else {
            matchingActive.filter { it.eloBucket.equals("unranked", ignoreCase = true) || it.maxElo == 0 }
                .map { it to 1.0 }
        }
    } else {
        matchingActive.filter { it.eloBucket.equals("unranked", ignoreCase = true) || it.maxElo == 0 }
            .map { it to 1.0 }
    }

    if (selectedWithWeights.isEmpty()) return null

    val leadAcc = LinkedHashMap<String, Double>()
    val backAcc = LinkedHashMap<String, Double>()
    val fieldAcc = LinkedHashMap<String, Double>()
    val coreAcc = LinkedHashMap<Pair<String, String>, Double>()
    val leadBackAcc = LinkedHashMap<Pair<String, String>, Double>()
    var totalWeight = 0.0
    var totalSample = 0
    var newestCapturedMs = 0L
    var minBand = Int.MAX_VALUE
    var maxBand = 0
    var hasUnrankedOnly = true

    for ((snap, wt) in selectedWithWeights) {
        if (wt <= 0.0) continue
        totalWeight += wt
        totalSample += snap.sampleSizeEstimate
        if (snap.capturedAtMs > newestCapturedMs) newestCapturedMs = snap.capturedAtMs
        if (!snap.eloBucket.equals("unranked", ignoreCase = true) && snap.maxElo > 0) {
            hasUnrankedOnly = false
            if (snap.minElo < minBand) minBand = snap.minElo
            if (snap.maxElo > maxBand) maxBand = snap.maxElo
        }
        for ((sp, sh) in snap.leadShares) {
            val c = canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp.trim() }
            if (c.isNotEmpty() && sh > 0.0) leadAcc[c] = (leadAcc[c] ?: 0.0) + wt * sh
        }
        for ((sp, sh) in snap.backShares) {
            val c = canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp.trim() }
            if (c.isNotEmpty() && sh > 0.0) backAcc[c] = (backAcc[c] ?: 0.0) + wt * sh
        }
        for ((sp, sh) in snap.fieldShares) {
            val c = canonicalizeMetaPokemonNameStatic(sp, normLeague).ifBlank { sp.trim() }
            if (c.isNotEmpty() && sh > 0.0) fieldAcc[c] = (fieldAcc[c] ?: 0.0) + wt * sh
        }
        for (cp in snap.corePairs) {
            val a = canonicalizeMetaPokemonNameStatic(cp.a, normLeague).ifBlank { cp.a.trim() }
            val b = canonicalizeMetaPokemonNameStatic(cp.b, normLeague).ifBlank { cp.b.trim() }
            if (a.isNotEmpty() && b.isNotEmpty() && cp.share > 0.0) {
                val key = if (a.compareTo(b, ignoreCase = true) <= 0) a to b else b to a
                coreAcc[key] = (coreAcc[key] ?: 0.0) + wt * cp.share
            }
        }
        for (lb in snap.leadBackPairs) {
            val l = canonicalizeMetaPokemonNameStatic(lb.lead, normLeague).ifBlank { lb.lead.trim() }
            val b = canonicalizeMetaPokemonNameStatic(lb.back, normLeague).ifBlank { lb.back.trim() }
            if (l.isNotEmpty() && b.isNotEmpty() && lb.share > 0.0) {
                val key = l to b
                leadBackAcc[key] = (leadBackAcc[key] ?: 0.0) + wt * lb.share
            }
        }
    }

    if (fieldAcc.isEmpty() || totalWeight <= 0.0) return null

    fun normalizeShares(m: Map<String, Double>): Map<String, Double> {
        val sum = m.values.sum().takeIf { it > 0.0 } ?: return emptyMap()
        return m.mapValues { it.value / sum }
    }

    val eloRangeLabel = if (hasUnrankedOnly || minBand == Int.MAX_VALUE) {
        "Unranked"
    } else {
        "$minBand–$maxBand"
    }
    val ageHours = if (newestCapturedMs > 0L) ((nowMs - newestCapturedMs).coerceAtLeast(0L) / 3_600_000.0) else 0.0

    val normCores = coreAcc.entries
        .sortedByDescending { it.value }
        .take(40)
        .map { GoBattleLogCorePair(it.key.first, it.key.second, it.value / totalWeight) }
    val normLeadBacks = leadBackAcc.entries
        .sortedByDescending { it.value }
        .take(40)
        .map { GoBattleLogLeadBackPair(it.key.first, it.key.second, it.value / totalWeight) }

    return BlendedGblSnapshot(
        normLeague = normLeague,
        eloRangeLabel = eloRangeLabel,
        effectiveSampleSize = totalSample,
        newestCapturedAtMs = newestCapturedMs,
        ageHours = ageHours,
        leadShares = normalizeShares(leadAcc),
        backShares = normalizeShares(backAcc),
        fieldShares = normalizeShares(fieldAcc),
        corePairs = normCores,
        leadBackPairs = normLeadBacks
    )
}

private fun OverlayService.Companion.resolveBlendedCoachMetaPriorsKt(normLeague: String): List<String> {
    val gblBlend = resolveGaussianBlendedGblSnapshotStatic(normLeague, activeCurrentUserElo)
    val crowdSnap = loadCrowdEloMetaForLeagueStatic(null, normLeague, activeCurrentUserElo)
    if (gblBlend == null && crowdSnap == null) {
        return getTopMetaPoolForLeagueStatic(normLeague).take(12)
    }
    val dist = computeBlendedSeasonMetaStatic(
        league = normLeague,
        seasonLogs = emptyList(),
        isShow6 = false,
        crowdSnapshot = crowdSnap
    )
    return dist.backWeights.entries
        .sortedByDescending { it.value }
        .map { it.key }
        .filter { it.isNotBlank() }
        .take(12)
        .ifEmpty { getTopMetaPoolForLeagueStatic(normLeague).take(12) }
}

internal fun OverlayService.Companion.computeBlendedSeasonMetaStatic(
    league: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    isShow6: Boolean = false,
    customLogWeightPct: Int? = null,
    customDecayFactor: Double? = null,
    sameCpStandardLogs: List<Pair<Long, List<String>>> = emptyList(),
    customLimitedStdBlendPct: Int? = null,
    customLimitedStdDecay: Double? = null,
    customSheetWeightPct: Int? = null,
    empiricalOnlyLimit: Int? = null,
    crowdSnapshot: CrowdEloMetaSnapshot? = null
): BlendedSeasonMetaDistribution {
    val normKey = normalizeLeagueKeyStatic(league)
    val rankedPool = TOP_30_RANKED_POOL_CACHE[normKey] ?: run {
        val computed = getTop100MetaCandidatesForLeagueStatic(normKey, 120)
            .map { it.name }
            .ifEmpty { getTopMetaPoolForLeagueStatic(league) }
        if (DYNAMIC_POKEMON_DATABASE.isNotEmpty()) {
            TOP_30_RANKED_POOL_CACHE[normKey] = computed
        }
        computed
    }

    val pvpokeRankMap = LinkedHashMap<String, Int>()
    rankedPool.forEachIndexed { idx, name ->
        pvpokeRankMap.putIfAbsent(name, idx + 1)
    }
    val eligibleLowerMap = rankedPool.associateBy { it.lowercase() }
    val eligibleBaseMap = rankedPool.associateBy { FormResolver.extractBaseSpecies(it).lowercase() }

    val rawMeta = LinkedHashMap<String, Double>()
    var rawMetaSum = 0.0
    rankedPool.forEachIndexed { idx, name ->
        val w = kotlin.math.exp(-0.045 * idx.toDouble())
        rawMeta[name] = (rawMeta[name] ?: 0.0) + w
        rawMetaSum += w
    }
    val pMeta = rawMeta.mapValues { (_, v) -> if (rawMetaSum > 0.0) v / rawMetaSum else 0.0 }

    // Sort current-season logs newest-first (Personal Logs = Recency weighted only, NOT ELO-filtered)
    val sortedAllLogs = seasonLogs
        .filter { it.second.any { opp -> opp.isNotBlank() && !opp.equals("Waiting...", ignoreCase = true) } }
        .sortedByDescending { it.first }
    val sortedLogs = if (empiricalOnlyLimit != null && empiricalOnlyLimit > 0) {
        sortedAllLogs.take(empiricalOnlyLimit)
    } else {
        sortedAllLogs
    }

    val nMatches = sortedLogs.size
    val lambda = (customDecayFactor ?: (if (isShow6) activeShow6MetaDecayFactor.toDouble() else activeGblMetaDecayFactor.toDouble()))
        .coerceIn(0.0, 0.25)

    val rawHistLead = LinkedHashMap<String, Double>()
    var rawHistLeadSum = 0.0
    val rawHistBack = LinkedHashMap<String, Double>()
    var rawHistBackSum = 0.0
    val rawHistField = LinkedHashMap<String, Double>()
    var rawHistFieldSum = 0.0
    val rawSeenCounts = LinkedHashMap<String, Int>()

    sortedLogs.forEachIndexed { idx, (_, opps) ->
        val recencyWeight = if (empiricalOnlyLimit != null) 1.0 else kotlin.math.exp(-lambda * idx.toDouble())
        val cleanedOpps = opps.mapNotNull { raw ->
            val tr = raw.trim()
            if (tr.isEmpty() || tr.equals("Waiting...", ignoreCase = true)) null
            else {
                val c = canonicalizeMetaPokemonNameStatic(tr, normKey)
                c.takeIf { it.isNotEmpty() }
            }
        }
        cleanedOpps.firstOrNull()?.let { leadName ->
            val canonical = eligibleLowerMap[leadName.lowercase()] ?: leadName
            rawHistLead[canonical] = (rawHistLead[canonical] ?: 0.0) + recencyWeight
            rawHistLeadSum += recencyWeight
        }
        cleanedOpps.drop(1).forEach { backName ->
            val canonical = eligibleLowerMap[backName.lowercase()] ?: backName
            rawHistBack[canonical] = (rawHistBack[canonical] ?: 0.0) + recencyWeight
            rawHistBackSum += recencyWeight
        }
        cleanedOpps.forEach { oppRaw ->
            val canonical = eligibleLowerMap[oppRaw.lowercase()] ?: oppRaw
            rawHistField[canonical] = (rawHistField[canonical] ?: 0.0) + recencyWeight
            rawHistFieldSum += recencyWeight
            rawSeenCounts[canonical] = (rawSeenCounts[canonical] ?: 0) + 1
        }
    }

    // GBL Blind 3 Limited Cup Same-CP Standard League Blending (eligible species only, starts at 50% default and fades out as cup logs grow)
    val isLimitedCup = !isShow6 && isLimitedCupFormatStatic(league)
    val resolvedStdLogs = if (isLimitedCup) {
        sameCpStandardLogs.ifEmpty { resolveCachedSameCpStandardLogsForCupStatic(league) }
    } else emptyList()
    val sortedStdLogs = if (empiricalOnlyLimit == null && isLimitedCup && resolvedStdLogs.isNotEmpty()) {
        resolvedStdLogs
            .filter { it.second.any { opp -> opp.isNotBlank() && !opp.equals("Waiting...", ignoreCase = true) } }
            .sortedByDescending { it.first }
    } else emptyList()

    val rawStdLead = LinkedHashMap<String, Double>()
    var rawStdLeadSum = 0.0
    val rawStdBack = LinkedHashMap<String, Double>()
    var rawStdBackSum = 0.0
    val rawStdField = LinkedHashMap<String, Double>()
    var rawStdFieldSum = 0.0

    sortedStdLogs.forEachIndexed { idx, (_, opps) ->
        val recW = kotlin.math.exp(-lambda * idx.toDouble())
        val cleaned = opps.mapNotNull { raw ->
            val tr = raw.trim()
            if (tr.isEmpty() || tr.equals("Waiting...", ignoreCase = true)) null
            else eligibleLowerMap[tr.lowercase()] ?: eligibleBaseMap[FormResolver.extractBaseSpecies(tr).lowercase()]
        }
        cleaned.firstOrNull()?.let { lName ->
            rawStdLead[lName] = (rawStdLead[lName] ?: 0.0) + recW
            rawStdLeadSum += recW
        }
        cleaned.drop(1).forEach { bName ->
            rawStdBack[bName] = (rawStdBack[bName] ?: 0.0) + recW
            rawStdBackSum += recW
        }
        cleaned.forEach { fName ->
            rawStdField[fName] = (rawStdField[fName] ?: 0.0) + recW
            rawStdFieldSum += recW
        }
    }

    // Show 6 Battle Frontier Google Spreadsheet usage distribution
    val rawSheetField = LinkedHashMap<String, Double>()
    var rawSheetSum = 0.0
    if (isShow6 && empiricalOnlyLimit == null) {
        for (sp in rankedPool) {
            val uPct = getShow6UsagePctStatic(normKey, sp)
            if (uPct > 0.0) {
                rawSheetField[sp] = uPct
                rawSheetSum += uPct
            }
        }
    }

    // Crowd D1 ELO-Weighted distribution (includes caller's own D1 uploads)
    val effCrowd = if (!isShow6 && empiricalOnlyLimit == null) {
        crowdSnapshot ?: loadCrowdEloMetaForLeagueStatic(null, normKey, activeCurrentUserElo)
    } else null
    val hasValidCrowd = effCrowd != null && effCrowd.effectiveSampleSize >= 5.0 && effCrowd.fieldShares.isNotEmpty()
    val crowdLeadShares = LinkedHashMap<String, Double>()
    val crowdBackShares = LinkedHashMap<String, Double>()
    val crowdFieldShares = LinkedHashMap<String, Double>()
    if (hasValidCrowd && effCrowd != null) {
        for ((sp, sh) in effCrowd.leadShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            crowdLeadShares[canon] = (crowdLeadShares[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in effCrowd.backShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            crowdBackShares[canon] = (crowdBackShares[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in effCrowd.fieldShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            crowdFieldShares[canon] = (crowdFieldShares[canon] ?: 0.0) + sh
        }
    }

    // Tier 2: GO Battle Log ELO-banded external meta (strictly private, 2-band Gaussian)
    val gblBlend = if (!isShow6 && empiricalOnlyLimit == null) {
        resolveGaussianBlendedGblSnapshotStatic(normKey, activeCurrentUserElo)
    } else null
    val hasValidGbl = gblBlend != null && gblBlend.effectiveSampleSize > 0 && gblBlend.fieldShares.isNotEmpty()
    val gblLeadShares = LinkedHashMap<String, Double>()
    val gblBackShares = LinkedHashMap<String, Double>()
    val gblFieldShares = LinkedHashMap<String, Double>()
    if (hasValidGbl && gblBlend != null) {
        for ((sp, sh) in gblBlend.leadShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            gblLeadShares[canon] = (gblLeadShares[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in gblBlend.backShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            gblBackShares[canon] = (gblBackShares[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in gblBlend.fieldShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normKey).ifBlank { sp.trim() }
            if (c0.isEmpty()) continue
            val canon = eligibleLowerMap[c0.lowercase()] ?: c0
            gblFieldShares[canon] = (gblFieldShares[canon] ?: 0.0) + sh
        }
    }

    val maxLogW = ((customLogWeightPct ?: if (isShow6) activeShow6MetaLogWeightPct else activeGblMetaLogWeightPct)
        .let { if (isShow6) it.coerceIn(0, 100) else it.coerceIn(50, 75) }) / 100.0
    val stdBlendMaxW = ((customLimitedStdBlendPct ?: activeLimitedStdBlendPctGbl).coerceIn(0, 100)) / 100.0
    val stdDecayBeta = (customLimitedStdDecay ?: activeLimitedStdDecayGbl.toDouble()).coerceIn(0.01, 0.30)
    val sheetPrefW = ((customSheetWeightPct ?: activeShow6UsageWeightPct).coerceIn(0, 100)) / 100.0

    val wHist: Double
    val wStdCup: Double
    val wSheet: Double
    val wGblLog: Double
    val wCrowd: Double
    val wMeta: Double

    if (empiricalOnlyLimit != null) {
        wHist = if (nMatches > 0) 1.0 else 0.0
        wStdCup = 0.0
        wSheet = 0.0
        wGblLog = 0.0
        wCrowd = 0.0
        wMeta = if (nMatches > 0) 0.0 else 1.0
    } else {
        val rawWStd = if (isLimitedCup && rawStdFieldSum > 0.0) {
            stdBlendMaxW * exp(-stdDecayBeta * nMatches.toDouble())
        } else 0.0
        val rawSheetRatio = if (isShow6 && rawSheetSum > 0.0) sheetPrefW else 0.0
        val tiers = compute4TierMetaWeightsStatic(
            nPersonal = nMatches,
            personalCapMax = maxLogW,
            hasGblSnapshot = hasValidGbl,
            nGblSample = gblBlend?.effectiveSampleSize ?: 0,
            gblAgeHours = gblBlend?.ageHours ?: 0.0,
            hasSilphCrowd = hasValidCrowd,
            nSilphEffective = effCrowd?.effectiveSampleSize ?: 0.0,
            limitedStdRawW = rawWStd,
            isShow6 = isShow6,
            sheetRawW = rawSheetRatio
        )
        wHist = tiers.wPersonal
        wStdCup = tiers.wStdCup
        wSheet = tiers.wSheet
        wGblLog = tiers.wGblLog
        wCrowd = tiers.wSilphCrowd
        wMeta = tiers.wPvPoke
    }

    val allSpecies = if (empiricalOnlyLimit != null && nMatches > 0) {
        (rawHistField.keys + rawHistLead.keys + rawHistBack.keys).distinct()
    } else {
        (pMeta.keys + rawHistLead.keys + rawHistField.keys + rawStdField.keys + rawSheetField.keys +
            gblFieldShares.keys + gblLeadShares.keys + crowdFieldShares.keys + crowdLeadShares.keys).distinct()
    }

    val leadWeights = LinkedHashMap<String, Double>()
    val fieldWeights = LinkedHashMap<String, Double>()
    val backWeights = LinkedHashMap<String, Double>()

    for (sp in allSpecies) {
        val mProb = pMeta[sp] ?: 0.0
        val sProb = if (rawSheetSum > 0.0) (rawSheetField[sp] ?: 0.0) / rawSheetSum else mProb
        val lHistProb = if (rawHistLeadSum > 0.0) (rawHistLead[sp] ?: 0.0) / rawHistLeadSum else mProb
        val fHistProb = if (rawHistFieldSum > 0.0) (rawHistField[sp] ?: 0.0) / rawHistFieldSum else mProb
        val bHistProb = if (rawHistBackSum > 0.0) (rawHistBack[sp] ?: 0.0) / rawHistBackSum else fHistProb

        val lStdProb = if (rawStdLeadSum > 0.0) (rawStdLead[sp] ?: 0.0) / rawStdLeadSum else mProb
        val fStdProb = if (rawStdFieldSum > 0.0) (rawStdField[sp] ?: 0.0) / rawStdFieldSum else mProb
        val bStdProb = if (rawStdBackSum > 0.0) (rawStdBack[sp] ?: 0.0) / rawStdBackSum else fStdProb

        val fGblProb = if (hasValidGbl) (gblFieldShares[sp] ?: 0.0) else mProb
        val lGblProb = if (hasValidGbl && gblLeadShares.isNotEmpty()) (gblLeadShares[sp] ?: 0.0) else fGblProb
        val bGblProb = if (hasValidGbl && gblBackShares.isNotEmpty()) (gblBackShares[sp] ?: 0.0) else fGblProb

        val fCrowdProb = if (hasValidCrowd) (crowdFieldShares[sp] ?: 0.0) else mProb
        val lCrowdProb = if (hasValidCrowd && crowdLeadShares.isNotEmpty()) (crowdLeadShares[sp] ?: 0.0) else fCrowdProb
        val bCrowdProb = if (hasValidCrowd && crowdBackShares.isNotEmpty()) (crowdBackShares[sp] ?: 0.0) else fCrowdProb

        leadWeights[sp] = wHist * lHistProb + wStdCup * lStdProb + wSheet * sProb + wGblLog * lGblProb + wCrowd * lCrowdProb + wMeta * mProb
        fieldWeights[sp] = wHist * fHistProb + wStdCup * fStdProb + wSheet * sProb + wGblLog * fGblProb + wCrowd * fCrowdProb + wMeta * mProb
        backWeights[sp] = wHist * bHistProb + wStdCup * bStdProb + wSheet * sProb + wGblLog * bGblProb + wCrowd * bCrowdProb + wMeta * mProb
    }

    val lTotal = leadWeights.values.sum().takeIf { it > 0.0 } ?: 1.0
    val fTotal = fieldWeights.values.sum().takeIf { it > 0.0 } ?: 1.0
    val bTotal = backWeights.values.sum().takeIf { it > 0.0 } ?: 1.0

    val pvPct = (wMeta * 100.0).roundToInt()
    val gblPct = (wGblLog * 100.0).roundToInt()
    val crowdPct = (wCrowd * 100.0).roundToInt()

    return BlendedSeasonMetaDistribution(
        leadWeights = leadWeights.mapValues { it.value / lTotal },
        fieldWeights = fieldWeights.mapValues { it.value / fTotal },
        backWeights = backWeights.mapValues { it.value / bTotal },
        seasonMatchCount = nMatches,
        sameCpStdMatchCount = sortedStdLogs.size,
        histWeightPct = (wHist * 100.0).roundToInt(),
        stdCupWeightPct = (wStdCup * 100.0).roundToInt(),
        sheetWeightPct = (wSheet * 100.0).roundToInt(),
        metaWeightPct = pvPct,
        rawSeenCounts = rawSeenCounts,
        pvpokeRankMap = pvpokeRankMap,
        crowdWeightPct = crowdPct,
        crowdMatchCount = if (hasValidCrowd) (effCrowd?.totalRows ?: 0) else 0,
        crowdTargetElo = effCrowd?.eloBucket,
        gblLogWeightPct = gblPct,
        gblLogSampleCount = if (hasValidGbl) (gblBlend?.effectiveSampleSize ?: 0) else 0,
        gblLogEloRangeLabel = if (hasValidGbl) gblBlend?.eloRangeLabel else null,
        gblLogAgeHours = if (hasValidGbl) gblBlend?.ageHours else null,
        pvpokeWeightPct = pvPct
    )
}

internal fun OverlayService.Companion.buildTopMetaPokemonEntriesStatic(
    dist: BlendedSeasonMetaDistribution,
    limit: Int = 35
): List<BlendedMetaPokemonEntry> {
    return dist.fieldWeights.entries
        .filter { it.value > 0.0005 }
        .sortedByDescending { it.value }
        .take(limit)
        .mapIndexed { idx, (name, fProb) ->
            val lProb = dist.leadWeights[name] ?: 0.0
            val bProb = dist.backWeights[name] ?: fProb
            BlendedMetaPokemonEntry(
                rank = idx + 1,
                name = name,
                blendedSharePct = ((fProb * 1000.0).roundToInt() / 10.0),
                leadSharePct = ((lProb * 1000.0).roundToInt() / 10.0),
                backSharePct = ((bProb * 1000.0).roundToInt() / 10.0),
                logSeenCount = dist.rawSeenCounts[name] ?: 0,
                pvpokeRank = dist.pvpokeRankMap[name]
            )
        }
}

/**
 * v6.00: In-App Personalized & Blended Top Meta Cores Engine.
 * Combines:
 * 1. Recency-weighted empirical pair co-occurrence from current-season battle logs,
 * 2. Same-CP Standard League eligible pair co-occurrence (for Limited Cups),
 * 3. In-app PvPoke defensive type-coverage & role synergy pairs from the Top 36 league candidates, and
 * 4. Imported Battle Frontier Google Spreadsheet Core usage (when in Show 6 mode).
 */
internal fun OverlayService.Companion.computeBlendedSeasonMetaCoresStatic(
    league: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    isShow6: Boolean = false,
    customLogWeightPct: Int? = null,
    customDecayFactor: Double? = null,
    sameCpStandardLogs: List<Pair<Long, List<String>>> = emptyList(),
    customLimitedStdBlendPct: Int? = null,
    customLimitedStdDecay: Double? = null,
    customSheetWeightPct: Int? = null,
    empiricalOnlyLimit: Int? = null,
    maxCores: Int = 20,
    precomputedDist: BlendedSeasonMetaDistribution? = null
): List<BlendedMetaCoreEntry> {
    val dist = precomputedDist ?: computeBlendedSeasonMetaStatic(
        league = league,
        seasonLogs = seasonLogs,
        isShow6 = isShow6,
        customLogWeightPct = customLogWeightPct,
        customDecayFactor = customDecayFactor,
        sameCpStandardLogs = sameCpStandardLogs,
        customLimitedStdBlendPct = customLimitedStdBlendPct,
        customLimitedStdDecay = customLimitedStdDecay,
        customSheetWeightPct = customSheetWeightPct,
        empiricalOnlyLimit = empiricalOnlyLimit
    )
    val normKey = normalizeLeagueKeyStatic(league)
    val lambda = (customDecayFactor ?: (if (isShow6) activeShow6MetaDecayFactor.toDouble() else activeGblMetaDecayFactor.toDouble()))
        .coerceIn(0.0, 0.25)

    fun canonicalPairKey(a: String, b: String): Pair<String, String> {
        return if (a.compareTo(b, ignoreCase = true) <= 0) a to b else b to a
    }

    val topSpecies = dist.fieldWeights.entries.sortedByDescending { it.value }.map { it.key }.take(40)
    val canonicalByBase = LinkedHashMap<String, String>()
    for (sp in topSpecies) {
        canonicalByBase.putIfAbsent(FormResolver.extractBaseSpecies(sp).lowercase(), sp)
    }

    fun resolveCanonicalSpecies(raw: String): String {
        val tr = raw.trim()
        val b = FormResolver.extractBaseSpecies(tr).lowercase()
        return canonicalByBase[b] ?: tr
    }

    // 1. Empirical pair weights & raw counts from season logs
    val sortedAll = seasonLogs
        .filter { it.second.size >= 2 }
        .sortedByDescending { it.first }
    val sortedLogs = if (empiricalOnlyLimit != null && empiricalOnlyLimit > 0) sortedAll.take(empiricalOnlyLimit) else sortedAll

    val histPairWeights = LinkedHashMap<Pair<String, String>, Double>()
    val histPairCounts = LinkedHashMap<Pair<String, String>, Int>()
    var histPairSum = 0.0

    sortedLogs.forEachIndexed { idx, (_, opps) ->
        val recW = if (empiricalOnlyLimit != null) 1.0 else kotlin.math.exp(-lambda * idx.toDouble())
        val distinctOpps = opps.map { resolveCanonicalSpecies(it) }
            .filter { it.isNotBlank() && !it.equals("Waiting...", ignoreCase = true) }
            .distinctBy { FormResolver.extractBaseSpecies(it).lowercase() }
        for (i in 0 until distinctOpps.size) {
            for (j in (i + 1) until distinctOpps.size) {
                val pk = canonicalPairKey(distinctOpps[i], distinctOpps[j])
                histPairWeights[pk] = (histPairWeights[pk] ?: 0.0) + recW
                histPairCounts[pk] = (histPairCounts[pk] ?: 0) + 1
                histPairSum += recW
            }
        }
    }

    if (empiricalOnlyLimit != null && histPairCounts.isNotEmpty()) {
        val totalMatches = max(1, sortedLogs.size)
        return histPairWeights.entries
            .sortedByDescending { it.value }
            .take(maxCores)
            .mapIndexed { idx, (pair, _) ->
                val cnt = histPairCounts[pair] ?: 1
                val pct = ((cnt * 1000.0) / totalMatches.toDouble()).roundToInt() / 10.0
                BlendedMetaCoreEntry(
                    rank = idx + 1,
                    monA = pair.first,
                    monB = pair.second,
                    blendedPairPct = pct,
                    logPairCount = cnt,
                    synergyScore = 82,
                    roleArchetype = "Logged Core"
                )
            }
    }

    // 2. Same-CP Standard League eligible pair weights for GBL Blind 3 Limited Cups
    val stdPairWeights = LinkedHashMap<Pair<String, String>, Double>()
    var stdPairSum = 0.0
    val resolvedCoreStdLogs = if (!isShow6 && isLimitedCupFormatStatic(league)) {
        sameCpStandardLogs.ifEmpty { resolveCachedSameCpStandardLogsForCupStatic(league) }
    } else emptyList()
    if (empiricalOnlyLimit == null && !isShow6 && isLimitedCupFormatStatic(league) && resolvedCoreStdLogs.isNotEmpty()) {
        resolvedCoreStdLogs.sortedByDescending { it.first }.forEachIndexed { idx, (_, opps) ->
            val recW = kotlin.math.exp(-lambda * idx.toDouble())
            val distinctOpps = opps.map { resolveCanonicalSpecies(it) }
                .filter { it.isNotBlank() && !it.equals("Waiting...", ignoreCase = true) }
                .distinctBy { FormResolver.extractBaseSpecies(it).lowercase() }
            for (i in 0 until distinctOpps.size) {
                for (j in (i + 1) until distinctOpps.size) {
                    val pk = canonicalPairKey(distinctOpps[i], distinctOpps[j])
                    stdPairWeights[pk] = (stdPairWeights[pk] ?: 0.0) + recW
                    stdPairSum += recW
                }
            }
        }
    }

    // 3. Show 6 Battle Frontier Spreadsheet Core weights
    val sheetPairWeights = LinkedHashMap<Pair<String, String>, Double>()
    var sheetPairSum = 0.0
    if (isShow6 && empiricalOnlyLimit == null) {
        val bfCores = BATTLE_FRONTIER_CORES_MAP[normKey] ?: BATTLE_FRONTIER_CORES_MAP["GREAT LEAGUE"].orEmpty()
        for (c in bfCores) {
            val pk = canonicalPairKey(resolveCanonicalSpecies(c.monA), resolveCanonicalSpecies(c.monB))
            if (!FormResolver.extractBaseSpecies(pk.first).equals(FormResolver.extractBaseSpecies(pk.second), ignoreCase = true)) {
                sheetPairWeights[pk] = (sheetPairWeights[pk] ?: 0.0) + c.usagePct
                sheetPairSum += c.usagePct
            }
        }
    }

    // 3b. GO Battle Log ELO-banded Common Cores (private user cache)
    val gblCoreWeights = LinkedHashMap<Pair<String, String>, Double>()
    var gblCoreSum = 0.0
    if (!isShow6 && empiricalOnlyLimit == null && dist.gblLogWeightPct > 0) {
        val gblBlend = resolveGaussianBlendedGblSnapshotStatic(normKey, activeCurrentUserElo)
        if (gblBlend != null) {
            for (cp in gblBlend.corePairs) {
                val pk = canonicalPairKey(resolveCanonicalSpecies(cp.a), resolveCanonicalSpecies(cp.b))
                if (!FormResolver.extractBaseSpecies(pk.first).equals(FormResolver.extractBaseSpecies(pk.second), ignoreCase = true) && cp.share > 0.0) {
                    gblCoreWeights[pk] = (gblCoreWeights[pk] ?: 0.0) + cp.share
                    gblCoreSum += cp.share
                }
            }
        }
    }

    // 4. In-App Synthetic Defensive & Role Synergy Core Priors across top 26 field species
    val synPairWeights = LinkedHashMap<Pair<String, String>, Double>()
    val synPairSynergyScore = LinkedHashMap<Pair<String, String>, Int>()
    var synPairSum = 0.0
    val topPoolForCores = topSpecies.take(26)
    val metaTypesMap = HashMap<String, List<String>>()
    val weaksMap = HashMap<String, Set<String>>()
    val resistsMap = HashMap<String, Set<String>>()
    for (sp in topPoolForCores) {
        val m = resolveRecommendedMovesForSpecies(sp, normKey)
        val tList = m?.types ?: listOf("normal")
        metaTypesMap[sp] = tList
        val wks = ALL_18_TYPES.filter { atkT -> getTypeEffectivenessStatic(atkT, tList) >= 1.4 }.toSet()
        val rss = ALL_18_TYPES.filter { atkT -> getTypeEffectivenessStatic(atkT, tList) <= 0.7 }.toSet()
        weaksMap[sp] = wks
        resistsMap[sp] = rss
    }

    for (i in 0 until topPoolForCores.size) {
        for (j in (i + 1) until topPoolForCores.size) {
            val a = topPoolForCores[i]
            val b = topPoolForCores[j]
            if (FormResolver.extractBaseSpecies(a).equals(FormResolver.extractBaseSpecies(b), ignoreCase = true)) continue
            val wA = weaksMap[a] ?: emptySet()
            val rA = resistsMap[a] ?: emptySet()
            val wB = weaksMap[b] ?: emptySet()
            val rB = resistsMap[b] ?: emptySet()
            val sharedWeak = wA.intersect(wB).size
            if (sharedWeak >= 2) continue
            val aCoversB = wB.count { it in rA }
            val bCoversA = wA.count { it in rB }
            val coverageFactor = 1.0 + 0.32 * (aCoversB + bCoversA) - 0.38 * sharedWeak
            if (coverageFactor <= 0.65) continue
            val pA = dist.fieldWeights[a] ?: 0.01
            val pB = dist.fieldWeights[b] ?: 0.01
            val synW = kotlin.math.sqrt(pA * pB) * coverageFactor
            val pk = canonicalPairKey(a, b)
            synPairWeights[pk] = synW
            synPairSum += synW
            val synScore = (68 + (aCoversB + bCoversA) * 7 - sharedWeak * 9).coerceIn(50, 99)
            synPairSynergyScore[pk] = synScore
        }
    }

    val wHist = dist.histWeightPct / 100.0
    val wStd = dist.stdCupWeightPct / 100.0
    val wSheet = dist.sheetWeightPct / 100.0
    val wGblCore = if (gblCoreSum > 0.0) dist.gblLogWeightPct / 100.0 else 0.0
    val wMeta = (dist.metaWeightPct + dist.crowdWeightPct + (if (gblCoreSum <= 0.0) dist.gblLogWeightPct else 0)) / 100.0

    val allPairs = (histPairWeights.keys + stdPairWeights.keys + sheetPairWeights.keys + gblCoreWeights.keys + synPairWeights.keys).distinct()
    val combined = LinkedHashMap<Pair<String, String>, Double>()
    for (pk in allPairs) {
        val hP = if (histPairSum > 0.0) (histPairWeights[pk] ?: 0.0) / histPairSum else 0.0
        val stP = if (stdPairSum > 0.0) (stdPairWeights[pk] ?: 0.0) / stdPairSum else 0.0
        val shP = if (sheetPairSum > 0.0) (sheetPairWeights[pk] ?: 0.0) / sheetPairSum else 0.0
        val gP = if (gblCoreSum > 0.0) (gblCoreWeights[pk] ?: 0.0) / gblCoreSum else 0.0
        val syP = if (synPairSum > 0.0) (synPairWeights[pk] ?: 0.0) / synPairSum else 0.0
        val score = wHist * hP + wStd * stP + wSheet * shP + wGblCore * gP + wMeta * syP
        if (score > 0.0) {
            combined[pk] = score
        }
    }

    val totalScore = combined.values.sum().takeIf { it > 0.0 } ?: 1.0
    return combined.entries
        .sortedByDescending { it.value }
        .take(maxCores)
        .mapIndexed { idx, (pair, rawVal) ->
            val normPct = ((rawVal / totalScore) * 240.0).coerceIn(0.8, 68.0)
            val roundedPct = (normPct * 10.0).roundToInt() / 10.0
            val cnt = histPairCounts[pair] ?: 0
            val synScore = synPairSynergyScore[pair] ?: if (cnt > 0) min(96, 78 + cnt * 3) else 76
            val archLabel = when {
                cnt >= 2 -> "Personal Core (${cnt}x)"
                isShow6 && sheetPairWeights.containsKey(pair) -> "Frontier Core"
                gblCoreWeights.containsKey(pair) && (gblCoreWeights[pair] ?: 0.0) > 0.0 ->
                    "ELO Pocket Core${dist.gblLogEloRangeLabel?.let { " ($it)" } ?: ""}"
                synScore >= 85 -> "Synergy Core"
                else -> "Meta Core"
            }
            BlendedMetaCoreEntry(
                rank = idx + 1,
                monA = pair.first,
                monB = pair.second,
                blendedPairPct = roundedPct,
                logPairCount = cnt,
                synergyScore = synScore,
                roleArchetype = archLabel
            )
        }
}

private val backlinePredCacheLock = Any()
private val BACKLINE_PREDICTION_CACHE = object : LinkedHashMap<String, BacklinePredictionResult>(32, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, BacklinePredictionResult>?): Boolean = size > 64
}

/**
 * v6.00 Pillar 1 & Pillar 2: Live Opponent Backline Predictor & Swap Hard-Counter Risk Evaluator.
 */
internal fun OverlayService.Companion.predictOpponentBacklineStatic(
    league: String,
    revealedOpponents: List<String>,
    myTeamSlots: List<TeamMember>,
    myActiveSlotIdx: Int,
    playerFaintedSlots: BooleanArray,
    isShow6: Boolean,
    knownShow6UnrevealedPool: List<String>,
    seasonLogs: List<Pair<Long, List<String>>>,
    sameCpStandardLogs: List<Pair<Long, List<String>>>
): BacklinePredictionResult {
    val cleanRevealed = revealedOpponents
        .map { it.trim() }
        .filter { it.isNotEmpty() && !it.equals("Waiting...", ignoreCase = true) }
        .distinctBy { FormResolver.extractBaseSpecies(it).lowercase() }

    if (cleanRevealed.isEmpty() || cleanRevealed.size >= 3) {
        return BacklinePredictionResult(
            candidates = emptyList(),
            swapPunishRiskPct = 0,
            swapPunishThreatCode = "NONE",
            hudLine2Text = ""
        )
    }

    val dbSize = DYNAMIC_POKEMON_DATABASE.size
    val normLeague = normalizeLeagueKeyStatic(league)
    val simEpoch = simulationCacheEpoch
    val leagueRankCount = getLeagueRankingsCount(normLeague)
    val bfCoresCount = if (isShow6) (BATTLE_FRONTIER_CORES_MAP[normLeague]?.size ?: BATTLE_FRONTIER_CORES_MAP["GREAT LEAGUE"]?.size ?: 0) else 0
    val faintMask = (if (playerFaintedSlots.getOrElse(0) { false }) 1 else 0) or
        (if (playerFaintedSlots.getOrElse(1) { false }) 2 else 0) or
        (if (playerFaintedSlots.getOrElse(2) { false }) 4 else 0)
    val teamSig = myTeamSlots.joinToString(";") {
        "${it.name}|${it.fastMove}|${it.chargedMove1}|${it.chargedMove2}|${it.cp}|${it.ivs}|${(it.plusMoveLevel ?: 4).coerceIn(0, 4)}"
    }
    val gblBlendForPred = if (!isShow6) resolveGaussianBlendedGblSnapshotStatic(normLeague, activeCurrentUserElo) else null
    val blendParamsSig = if (isShow6) {
        "s6:$activeShow6MetaLogWeightPct:$activeShow6MetaDecayFactor:$activeShow6UsageWeightPct:$bfCoresCount"
    } else {
        "gbl:$activeGblMetaLogWeightPct:$activeGblMetaDecayFactor:$activeLimitedStdBlendPctGbl:$activeLimitedStdDecayGbl:${gblBlendForPred?.newestCapturedAtMs ?: 0L}:${gblBlendForPred?.eloRangeLabel ?: "none"}"
    }
    val cacheKey = buildString(320) {
        append(normLeague).append('|')
        append(cleanRevealed.joinToString(",")).append('|')
        append(teamSig).append('|')
        append(myActiveSlotIdx).append('|')
        append(faintMask).append('|')
        append(isShow6).append('|')
        append(knownShow6UnrevealedPool.joinToString(",")).append('|')
        append(seasonLogs.size).append(':').append(seasonLogs.hashCode()).append(':').append(seasonLogs.firstOrNull()?.first ?: 0L).append('|')
        append(sameCpStandardLogs.size).append(':').append(sameCpStandardLogs.hashCode()).append(':').append(sameCpStandardLogs.firstOrNull()?.first ?: 0L).append('|')
        append(blendParamsSig).append('|')
        append(dbSize).append(':').append(simEpoch).append(':').append(leagueRankCount).append(':').append(lastPrecomputedTeamSignature.hashCode())
    }
    if (dbSize > 0) {
        synchronized(backlinePredCacheLock) {
            BACKLINE_PREDICTION_CACHE[cacheKey]?.let { return it }
        }
    }

    val dist = computeBlendedSeasonMetaStatic(
        league = league,
        seasonLogs = seasonLogs,
        isShow6 = isShow6,
        sameCpStandardLogs = sameCpStandardLogs
    )
    val cores = computeBlendedSeasonMetaCoresStatic(
        league = league,
        seasonLogs = seasonLogs,
        isShow6 = isShow6,
        sameCpStandardLogs = sameCpStandardLogs,
        maxCores = 30,
        precomputedDist = dist
    )

    val revealedBases = cleanRevealed.map { FormResolver.extractBaseSpecies(it).lowercase() }.filter { it.isNotEmpty() }.toSet()
    // GBL & Show 6 Species Clause: an opponent team can never run two Pokémon sharing the same Pokédex base species
    // (e.g., Shadow Feraligatr + Feraligatr, Corviknight + Shadow Corviknight, or Alolan Ninetales + Kantonian Ninetales).
    // Consolidate same-Pokédex-family variants BEFORE taking top 24, keeping the preferred/highest-weighted variant
    // while preserving the family's combined field/backline prior so Shadow-split meta staples aren't underweighted.
    val familyPriorMap = LinkedHashMap<String, Double>()
    val rawCandidateList = if (isShow6 && knownShow6UnrevealedPool.isNotEmpty()) {
        val seenFamilies = HashSet<String>()
        val deduped = ArrayList<String>()
        for (sp in knownShow6UnrevealedPool) {
            val baseKey = FormResolver.extractBaseSpecies(sp).lowercase()
            if (baseKey.isEmpty() || baseKey in revealedBases) continue
            val prior = (dist.backWeights[sp] ?: dist.fieldWeights[sp] ?: 0.02).coerceAtLeast(0.008)
            familyPriorMap[baseKey] = (familyPriorMap[baseKey] ?: 0.0) + prior
            if (seenFamilies.add(baseKey)) {
                deduped.add(sp)
            }
        }
        deduped
    } else {
        val sortedBackEntries = dist.backWeights.entries.sortedByDescending { it.value }
        val repByFamily = LinkedHashMap<String, String>()
        for ((sp, w) in sortedBackEntries) {
            val baseKey = FormResolver.extractBaseSpecies(sp).lowercase()
            if (baseKey.isEmpty() || baseKey in revealedBases) continue
            familyPriorMap[baseKey] = (familyPriorMap[baseKey] ?: 0.0) + w.coerceAtLeast(0.0)
            repByFamily.putIfAbsent(baseKey, sp)
        }
        repByFamily.entries
            .sortedByDescending { familyPriorMap[it.key] ?: 0.0 }
            .map { it.value }
            .take(24)
    }
    val candidatePool = rawCandidateList

    if (candidatePool.isEmpty()) {
        return BacklinePredictionResult(
            candidates = emptyList(),
            swapPunishRiskPct = 0,
            swapPunishThreatCode = "NONE",
            hudLine2Text = ""
        )
    }

    // Compute weakness types of revealed opponents so we can boost backline candidates that cover them
    val revealedWeaknesses = HashSet<String>()
    for (rev in cleanRevealed) {
        val rMeta = resolveRecommendedMovesForSpecies(rev, normLeague)
        val rTypes = rMeta?.types ?: listOf("normal")
        for (t in ALL_18_TYPES) {
            if (getTypeEffectivenessStatic(t, rTypes) >= 1.4) {
                revealedWeaknesses.add(t)
            }
        }
    }

    // Identify user's primary bench swap slot
    val aliveBenchIdx = (0..2).filter { !playerFaintedSlots.getOrElse(it) { false } && it != myActiveSlotIdx }
    val primarySwapSlot = aliveBenchIdx.firstOrNull()?.let { myTeamSlots.getOrNull(it) } ?: myTeamSlots.getOrNull(1)

    val rawScores = LinkedHashMap<String, Double>()
    val hardCountersSwapMap = HashMap<String, Boolean>()

    for (cand in candidatePool) {
        val candBase = FormResolver.extractBaseSpecies(cand).lowercase()
        var corePartnerBoost = 0.0
        for (rev in cleanRevealed) {
            val revBase = FormResolver.extractBaseSpecies(rev).lowercase()
            val matchedCore = cores.firstOrNull { c ->
                val aB = FormResolver.extractBaseSpecies(c.monA).lowercase()
                val bB = FormResolver.extractBaseSpecies(c.monB).lowercase()
                (aB == candBase && bB == revBase) || (aB == revBase && bB == candBase)
            }
            if (matchedCore != null) {
                corePartnerBoost += matchedCore.blendedPairPct * 0.035 + matchedCore.logPairCount * 0.18
            }
        }
        val lgCoModel = getActiveCoachModelStatic().backlineCoOccurrence[normLeague]
        if (lgCoModel != null && cleanRevealed.isNotEmpty()) {
            val leadK = cleanRevealed[0].trim().lowercase()
            lgCoModel.byLead[leadK]?.firstOrNull { FormResolver.extractBaseSpecies(it.sp).lowercase() == candBase }?.let { pe ->
                corePartnerBoost += pe.w * 8.5
            }
            if (cleanRevealed.size >= 2) {
                val pairK = "$leadK|${cleanRevealed[1].trim().lowercase()}"
                lgCoModel.byPair[pairK]?.firstOrNull { FormResolver.extractBaseSpecies(it.sp).lowercase() == candBase }?.let { pe ->
                    corePartnerBoost += pe.w * 11.0
                }
            }
        }
        if (gblBlendForPred != null && cleanRevealed.isNotEmpty() && dist.gblLogWeightPct > 0) {
            val leadBase = FormResolver.extractBaseSpecies(cleanRevealed[0]).lowercase()
            val gblLeadBoost = gblBlendForPred.leadBackPairs
                .firstOrNull {
                    FormResolver.extractBaseSpecies(it.lead).lowercase() == leadBase &&
                        FormResolver.extractBaseSpecies(it.back).lowercase() == candBase
                }?.share ?: 0.0
            if (gblLeadBoost > 0.0) {
                corePartnerBoost += gblLeadBoost * (dist.gblLogWeightPct / 22.0) * 14.0
            }
        }

        val candMeta = resolveRecommendedMovesForSpecies(cand, normLeague)
        val candTypes = candMeta?.types ?: listOf("normal")
        val coveredCount = revealedWeaknesses.count { wk -> getTypeEffectivenessStatic(wk, candTypes) <= 0.7 }
        val coverageBoost = 1.0 + coveredCount * 0.22
        val fieldPrior = (familyPriorMap[candBase] ?: dist.backWeights[cand] ?: dist.fieldWeights[cand] ?: 0.02).coerceAtLeast(0.008)

        val score = (0.55 * corePartnerBoost + 0.45 * (fieldPrior * 12.0)) * coverageBoost
        rawScores[cand] = if (score.isFinite()) score.coerceAtLeast(0.01) else 0.01

        if (primarySwapSlot != null) {
            val swapBrVsCand = getOverlayRealtimeMatchupRatingStatic(
                myName = primarySwapSlot.name,
                oppName = cand,
                userShields = 1,
                oppShields = 1,
                league = normLeague,
                myFastMove = primarySwapSlot.fastMove,
                myCharged1 = primarySwapSlot.chargedMove1,
                myCharged2 = primarySwapSlot.chargedMove2,
                myCp = primarySwapSlot.cp,
                myIvs = primarySwapSlot.ivs,
                myPlusMoveLevel = primarySwapSlot.plusMoveLevel
            )
            hardCountersSwapMap[cand] = swapBrVsCand <= 375
        } else {
            hardCountersSwapMap[cand] = false
        }
    }

    val totalRaw = rawScores.values.sum().takeIf { it.isFinite() && it > 0.0 } ?: 1.0
    val unrevealedSlotsCount = (3 - cleanRevealed.size).coerceIn(1, 2)
    // Enforce distinct Pokédex species AND distinct compact HUD codes so two slots never look identical or violate Species Clause
    val seenPredBases = HashSet<String>(revealedBases)
    val seenPredCodes = HashSet<String>()
    val sortedCands = ArrayList<Map.Entry<String, Double>>()
    for (entry in rawScores.entries.sortedByDescending { it.value }) {
        val bKey = FormResolver.extractBaseSpecies(entry.key).lowercase()
        val codeKey = abbrPokeCompactStatic(entry.key).uppercase()
        if (bKey.isEmpty() || !seenPredBases.add(bKey)) continue
        if (codeKey.isEmpty() || codeKey == "OPP" || !seenPredCodes.add(codeKey)) continue
        sortedCands.add(entry)
    }

    if (sortedCands.isEmpty()) {
        return BacklinePredictionResult(
            candidates = emptyList(),
            swapPunishRiskPct = 0,
            swapPunishThreatCode = "NONE",
            hudLine2Text = ""
        )
    }

    var swapPunishProbSum = 0.0
    var topPunishThreatCode = ""
    for ((cand, sc) in sortedCands.take(6)) {
        val p = sc / totalRaw
        if (hardCountersSwapMap[cand] == true) {
            swapPunishProbSum += p
            if (topPunishThreatCode.isEmpty()) {
                topPunishThreatCode = abbrPokeCompactStatic(cand)
            }
        }
    }
    val swapPunishRiskPct = (swapPunishProbSum * 100.0 * (if (unrevealedSlotsCount == 2) 1.35 else 1.0))
        .takeIf { it.isFinite() }
        ?.roundToInt()
        ?.coerceIn(5, 95) ?: 5

    var prevPct = 99
    val topPredictions = sortedCands.take(3).mapIndexed { i, (cand, sc) ->
        val rawShare = (sc / totalRaw)
        val rawScaled = (rawShare * (if (unrevealedSlotsCount == 2) 155.0 else 115.0))
            .takeIf { it.isFinite() }
            ?.roundToInt()
            ?.coerceIn(12, 89) ?: 12
        val monotonicPct = min(prevPct, rawScaled).coerceIn(12, 89)
        prevPct = monotonicPct
        BacklineCandidatePrediction(
            name = cand,
            code = abbrPokeCompactStatic(cand),
            likelihoodPct = monotonicPct,
            hardCountersMySwap = hardCountersSwapMap[cand] == true,
            bestRoleVsMe = if (i == 0) "Core" else "Cover"
        )
    }

    val top2Str = topPredictions.take(2).joinToString(" · ") { "${it.code} ${it.likelihoodPct}%" }
    val riskTag = when {
        swapPunishRiskPct >= 55 -> "Rsk:HI"
        swapPunishRiskPct >= 35 -> "Rsk:MD"
        else -> "Rsk:LO"
    }
    val prefix = if (cleanRevealed.size == 1) "🔮 Back:" else "🔮 3rd:"
    val hudLine2 = "$prefix $top2Str | $riskTag"

    val result = BacklinePredictionResult(
        candidates = topPredictions,
        swapPunishRiskPct = swapPunishRiskPct,
        swapPunishThreatCode = topPunishThreatCode.ifEmpty { topPredictions.firstOrNull()?.code ?: "BACK" },
        hudLine2Text = hudLine2
    )
    if (dbSize > 0) {
        synchronized(backlinePredCacheLock) {
            BACKLINE_PREDICTION_CACHE[cacheKey] = result
        }
    }
    return result
}

internal fun OverlayService.Companion.abbrPokeCompactStatic(name: String, isShadow: Boolean = false): String {
    if (name.isBlank() || name.equals("Waiting...", ignoreCase = true)) return "OPP"
    val sh = isShadow || name.startsWith("Shadow ", ignoreCase = true) || name.contains("(Shadow)", ignoreCase = true)
    val clean = name
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
        .trim()
    val lower = clean.lowercase()
    val mapped = when {
        lower.contains("palkia") && lower.contains("origin") -> "PAL-O"
        lower.contains("dialga") && lower.contains("origin") -> "DIA-O"
        lower.contains("giratina") && lower.contains("origin") -> "GIR-O"
        lower.contains("giratina") && lower.contains("altered") -> "GIR-A"
        lower.contains("zacian") && lower.contains("crowned") -> "ZAC-C"
        lower.contains("zamazenta") && lower.contains("crowned") -> "ZAM-C"
        lower.contains("necrozma") && lower.contains("dusk") -> "NDM"
        lower.contains("necrozma") && lower.contains("dawn") -> "NDW"
        lower.contains("kyurem") && lower.contains("white") -> "KYU-W"
        lower.contains("kyurem") && lower.contains("black") -> "KYU-B"
        lower.contains("landorus") && lower.contains("therian") -> "LND-T"
        lower.contains("enamorus") && lower.contains("therian") -> "ENM-T"
        lower.contains("keldeo") -> "KELD"
        lower.contains("ho-oh") || lower == "ho oh" -> "HO-OH"
        lower.contains("zygarde") -> "ZYG"
        lower.contains("xerneas") -> "XERN"
        lower.contains("yveltal") -> "YVEL"
        lower.contains("solgaleo") -> "SOLG"
        lower.contains("lunala") -> "LUNA"
        lower.contains("mewtwo") -> "M2"
        lower.contains("kyogre") -> "KYOG"
        lower.contains("groudon") -> "GROU"
        lower.contains("rhyperior") -> "RHYP"
        lower.contains("florges") -> "FLRG"
        lower.contains("primarina") -> "PRIM"
        lower.contains("feraligatr") -> "FERAL"
        lower.contains("clodsire") -> "CLOD"
        lower.contains("mandibuzz") -> "MANDI"
        lower.contains("annihilape") -> "APE"
        lower.contains("azumarill") -> "AZU"
        lower.contains("bastiodon") -> "BASTI"
        lower.contains("wigglytuff") -> "WIGG"
        lower.contains("talonflame") -> "TALON"
        lower.contains("weezing") && lower.contains("galar") -> "GWEEZ"
        lower.contains("corsola") && lower.contains("galar") -> "GCORS"
        lower.contains("moltres") && lower.contains("galar") -> "GMOLT"
        lower.contains("stunfisk") && lower.contains("galar") -> "GFISK"
        lower.contains("ninetales") && lower.contains("alola") -> "A9T"
        lower.contains("sandslash") && lower.contains("alola") -> "ASAND"
        lower.contains("muk") && lower.contains("alola") -> "AMUK"
        lower.contains("marowak") && lower.contains("alola") -> "AWAK"
        lower.contains("deoxys") && lower.contains("defense") -> "DD"
        lower.contains("urshifu") && lower.contains("single") -> "URS-S"
        lower.contains("urshifu") && lower.contains("rapid") -> "URS-R"
        else -> {
            val base = clean
                .replace(Regex("^(Kanto|Alolan|Galarian|Hisuian|Paldean|Mega|Primal)\\s+", RegexOption.IGNORE_CASE), "")
                .split(Regex("[\\s(]+"))
                .firstOrNull()
                ?.uppercase() ?: "MON"
            base.take(5)
        }
    }
    return if (sh && !mapped.startsWith("S-")) {
        "S${mapped.replace("-", "").take(4)}"
    } else {
        mapped.take(5)
    }
}

internal fun OverlayService.Companion.abbrMoveInitialsStatic(moveName: String): String {
    val trimmed = moveName.trim()
    if (trimmed.isEmpty()) return "Chg"
    val lower = trimmed.lowercase()
    val known = when (lower) {
        "earthquake" -> "EQ"
        "superpower" -> "SP"
        "overheat" -> "OH"
        "moonblast" -> "MB"
        "flamethrower" -> "FT"
        "thunderbolt" -> "TB"
        "megahorn" -> "MH"
        "aeroblast" -> "AB"
        "psystrike" -> "Pst"
        "psyshock" -> "Psh"
        "outrage" -> "Out"
        "avalanche" -> "Ava"
        "blizzard" -> "Blz"
        "hurricane" -> "Hur"
        "crunch" -> "Crn"
        "psychic" -> "Psy"
        "surf" -> "Srf"
        "swift" -> "Swf"
        "scald" -> "Scl"
        "sludge" -> "Slg"
        "thunder" -> "Thd"
        "return" -> "Ret"
        "frustration" -> "Fru"
        "bulldoze" -> "Bdz"
        "dig" -> "Dig"
        "fly" -> "Fly"
        "hex" -> "Hex"
        else -> null
    }
    if (known != null) return known
    val words = trimmed.split(Regex("[\\s-]+")).filter { it.isNotBlank() }
    if (words.size >= 2) {
        return words.take(3).joinToString("") { it.first().uppercaseChar().toString() }
    }
    return trimmed.take(3).replaceFirstChar { it.uppercaseChar() }
}

internal fun OverlayService.Companion.abbrMoveCompactStatic(moveName: String): String {
    if (moveName.isBlank()) return "Move"
    val lower = moveName.trim().lowercase()
    return when (lower) {
        "spacial rend" -> "SpRend"
        "aqua tail" -> "AqTail"
        "roar of time" -> "RoTime"
        "iron head" -> "IrHead"
        "draco meteor" -> "DrMet"
        "close combat" -> "ClsCmb"
        "wild charge" -> "WldChg"
        "play rough" -> "PlyRgh"
        "behemoth blade" -> "BhBlde"
        "behemoth bash" -> "BhBash"
        "sacred fire" -> "SacFir"
        "brave bird" -> "BrvBrd"
        "sunsteel strike" -> "SunStk"
        "moongeist beam" -> "MnBeam"
        "dark pulse" -> "DrkPls"
        "outrage" -> "Outrg"
        "fusion bolt" -> "FsBolt"
        "fusion flare" -> "FsFlar"
        "glaciate" -> "Glciat"
        "freeze shock" -> "FrzShk"
        "ice burn" -> "IceBrn"
        "secret sword" -> "SecSw"
        "sacred sword" -> "SacSw"
        "sandsear storm" -> "SndStm"
        "stone edge" -> "StnEdg"
        "superpower" -> "SprPwr"
        "rock slide" -> "RckSld"
        "mud bomb" -> "MdBomb"
        "rock wrecker" -> "RckWrk"
        "breaking swipe" -> "BrkSwp"
        "surf" -> "Surf"
        "crunch" -> "Crunch"
        "earthquake" -> "Eq"
        "moonblast" -> "Mnblst"
        "geomancy" -> "Geomn"
        "oblivion wing" -> "ObWing"
        "focus blast" -> "FocBls"
        "psystrike" -> "Psystk"
        "shadow ball" -> "ShBall"
        "origin pulse" -> "OrPuls"
        "precipice blades" -> "PrBlde"
        "fire punch" -> "FirPnc"
        "ice punch" -> "IcePnc"
        "thunder punch" -> "ThdPnc"
        "dynamic punch" -> "DynPnc"
        "hydro cannon" -> "HydCan"
        "ice beam" -> "IceBm"
        "foul play" -> "FlPlay"
        "aerial ace" -> "AerAce"
        "night slash" -> "NgtSlh"
        "icy wind" -> "IcyWnd"
        "swift" -> "Swift"
        "body slam" -> "BdySlm"
        "disarming voice" -> "DisVc"
        "psyshock" -> "Psysck"
        "meteor mash" -> "MetMsh"
        "nature's madness" -> "NatMad"
        "dazzling gleam" -> "DazGlm"
        "sludge wave" -> "SlgWav"
        "sludge bomb" -> "SlgBmb"
        "overheat" -> "OvrHt"
        "blast burn" -> "BlsBrn"
        "frenzy plant" -> "FrzPlt"
        "leaf blade" -> "LfBlde"
        "drill run" -> "DrlRun"
        "high horsepower" -> "HiHors"
        "scald" -> "Scald"
        "liquidation" -> "Liquid"
        "rage fist" -> "RgFist"
        "aura wheel" -> "AuWhl"
        "brutal swing" -> "BrtSwg"
        "trailblaze" -> "Trlblz"
        "flame charge" -> "FlmChg"
        else -> {
            val clean = moveName.replace(Regex("[()\\-]"), " ").trim()
            val words = clean.split(Regex("\\s+")).filter { it.isNotEmpty() }
            if (words.size >= 2) {
                (words[0].take(3) + words[1].take(3)).take(6)
            } else {
                clean.take(6)
            }
        }
    }
}

internal fun OverlayService.Companion.evaluateOrAutoOrderTeamStatic(
    slots: List<TeamMember>,
    league: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    autoReorder: Boolean,
    manualArchetypeOverride: String? = null
): TeamArchetypeEvaluationResult {
    val padded = if (slots.size >= 3) slots.take(3) else {
        val top = getTopMetaPoolForLeagueStatic(league)
        (slots + listOf(
            TeamMember(top.getOrElse(0) { "Clodsire" }, 1500, "Poison Sting", "Earthquake", "Stone Edge"),
            TeamMember(top.getOrElse(1) { "Feraligatr" }, 1500, "Shadow Claw", "Hydro Cannon", "Ice Beam"),
            TeamMember(top.getOrElse(2) { "Mandibuzz" }, 1500, "Snarl", "Dark Pulse", "Aerial Ace")
        )).take(3)
    }

    val dist = computeBlendedSeasonMetaStatic(league, seasonLogs)

    fun getTypesFor(slot: TeamMember): List<String> {
        val meta = resolveRecommendedMovesForSpecies(slot.name, league)
        return meta?.types?.map { it.lowercase() }?.ifEmpty { listOf("normal") } ?: listOf("normal")
    }

    fun getWeaknesses(types: List<String>): Set<String> {
        return ALL_18_TYPES.filter { atkType ->
            getTypeEffectivenessStatic(atkType, types) > 1.05
        }.toSet()
    }

    fun resistsAll(types: List<String>, sharedWeaknesses: Set<String>): Boolean {
        if (sharedWeaknesses.isEmpty()) return false
        val resistedCount = sharedWeaknesses.count { wType ->
            getTypeEffectivenessStatic(wType, types) < 0.95
        }
        val notWeakToAny = sharedWeaknesses.all { wType ->
            getTypeEffectivenessStatic(wType, types) <= 1.05
        }
        return resistedCount == sharedWeaknesses.size || (resistedCount >= 1 && notWeakToAny && sharedWeaknesses.size >= 2)
    }

    // Single-pass per-slot role BR precomputation against all opponents in dist
    val allOpps = (dist.leadWeights.keys + dist.fieldWeights.keys).distinct()
    val slotLeadBrMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val slotSwapBrMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val slotCloserBrMap = Array(3) { HashMap<String, Double>(allOpps.size) }

    for (i in 0 until 3) {
        val slot = padded[i]
        for (opp in allOpps) {
            val (lBr, sBr, cBr) = evaluatePositionWeightedBrStatic(slot, opp, league)
            slotLeadBrMap[i][opp] = lBr
            slotSwapBrMap[i][opp] = sBr
            slotCloserBrMap[i][opp] = cBr
        }
    }

    fun computeSwapStatsForIndex(idx: Int): Pair<Double, Double> {
        var mu = 0.0
        val map = slotSwapBrMap[idx]
        for ((opp, prob) in dist.fieldWeights) {
            if (prob <= 0.0) continue
            mu += prob * (map[opp] ?: 500.0)
        }
        var variance = 0.0
        for ((opp, prob) in dist.fieldWeights) {
            if (prob <= 0.0) continue
            val diff = (map[opp] ?: mu) - mu
            variance += prob * diff * diff
        }
        val sigma = kotlin.math.sqrt(max(0.0, variance))
        return (mu - 0.5 * sigma) to mu
    }

    fun computeCloserStatsForIndex(idx: Int): Double {
        var mu = 0.0
        val map = slotCloserBrMap[idx]
        for ((opp, prob) in dist.fieldWeights) {
            if (prob <= 0.0) continue
            mu += prob * (map[opp] ?: 500.0)
        }
        return mu
    }

    fun computeBaitVsSweeperScore(slot: TeamMember, swapSafeScore: Double, closerMean: Double): Pair<Double, Double> {
        val c1Stats = resolveChargedMoveStatsStatic(slot.chargedMove1)
        val c2Stats = resolveChargedMoveStatsStatic(slot.chargedMove2)
        val plusMove = resolveMegaPlusMoveStatic(slot.name, league)
        val c3Stats = plusMove?.let { resolveChargedMoveStatsStatic(it) }
        val minEnergy = min(min(c1Stats.energyCost, c2Stats.energyCost), c3Stats?.energyCost ?: Int.MAX_VALUE).toDouble()
        val maxPower = max(max(c1Stats.power, c2Stats.power), c3Stats?.power ?: 0).toDouble()
        val isShadow = slot.name.contains("Shadow", ignoreCase = true)
        val baitScore = swapSafeScore + (55.0 - minEnergy) * 1.4 - (if (isShadow) 8.0 else 0.0)
        val sweeperScore = closerMean + (maxPower - 80.0) * 0.45 + (if (isShadow) 14.0 else 0.0)
        return baitScore to sweeperScore
    }

    val typesList = padded.map { getTypesFor(it) }
    val weakList = padded.indices.map { getWeaknesses(typesList[it]) }

    // Check candidate B-pairs: (1,2) with Lead 0, (0,2) with Lead 1, (0,1) with Lead 2
    val candidatePairs = listOf(
        Triple(0, 1, 2),
        Triple(1, 0, 2),
        Triple(2, 0, 1)
    )

    var detectedAbbTriplet: Triple<Int, Int, Int>? = null
    var detectedSharedWeaknesses: List<String> = emptyList()
    var bestSharedScore = -1

    for ((aIdx, b1Idx, b2Idx) in candidatePairs) {
        val shared = weakList[b1Idx].intersect(weakList[b2Idx])
        val hasCritical = shared.any { it in CRITICAL_META_TYPES }
        if ((shared.size >= 2 || (shared.size == 1 && hasCritical)) && resistsAll(typesList[aIdx], shared)) {
            val score = shared.size * 10 + (if (aIdx == 0) 3 else 0)
            if (score > bestSharedScore) {
                bestSharedScore = score
                detectedAbbTriplet = Triple(aIdx, b1Idx, b2Idx)
                detectedSharedWeaknesses = shared.map { it.replaceFirstChar { c -> c.uppercase() } }
            }
        }
    }

    // Detect Symmetric Yin-Yang Duo-Core: Core 1 and Core 2 cover each other's weaknesses while Pivot acts as Safe Swap
    fun countCoveredWeaknesses(defenderTypes: List<String>, partnerWeaknesses: Set<String>): Int {
        return partnerWeaknesses.count { wType ->
            getTypeEffectivenessStatic(wType, defenderTypes) < 0.95
        }
    }

    fun hasSharedUnresistedWeakness(typesA: List<String>, typesB: List<String>): Boolean {
        val wA = getWeaknesses(typesA)
        val wB = getWeaknesses(typesB)
        return wA.intersect(wB).isNotEmpty()
    }

    val swapScores = (0 until 3).map { computeSwapStatsForIndex(it).first }
    val closerMeans = (0 until 3).map { computeCloserStatsForIndex(it) }

    var detectedDuoTriplet: Triple<Int, Int, Int>? = null // (core1Idx, pivotIdx, core2Idx)
    var detectedDuoCoveredTypes: List<String> = emptyList()
    var bestDuoScore = -1.0

    val duoPairs = listOf(
        Triple(0, 1, 2), // Core (0, 2) + Pivot 1
        Triple(0, 2, 1), // Core (0, 1) + Pivot 2
        Triple(1, 0, 2)  // Core (1, 2) + Pivot 0
    )
    for ((cA, piv, cB) in duoPairs) {
        if (hasSharedUnresistedWeakness(typesList[cA], typesList[cB])) continue
        val aCoversB = countCoveredWeaknesses(typesList[cA], weakList[cB])
        val bCoversA = countCoveredWeaknesses(typesList[cB], weakList[cA])
        if (aCoversB >= 1 && bCoversA >= 1 && (aCoversB + bCoversA) >= 3) {
            val symScore = (aCoversB + bCoversA) * 18.0 + swapScores[piv] * 0.12 + (if (piv == 1) 8.0 else 0.0)
            if (symScore > bestDuoScore) {
                bestDuoScore = symScore
                detectedDuoTriplet = Triple(cA, piv, cB)
                val mutCovered = (weakList[cB].filter { getTypeEffectivenessStatic(it, typesList[cA]) < 0.95 } +
                    weakList[cA].filter { getTypeEffectivenessStatic(it, typesList[cB]) < 0.95 })
                    .distinct()
                    .map { it.replaceFirstChar { c -> c.uppercase() } }
                detectedDuoCoveredTypes = mutCovered
            }
        }
    }

    val cleanOverride = manualArchetypeOverride?.trim()?.uppercase()?.takeIf { it == "ABB" || it == "ABC" || it == "DUO" }
    val archetype: String = cleanOverride ?: when {
        detectedAbbTriplet != null -> "ABB"
        detectedDuoTriplet != null -> "DUO"
        else -> "ABC"
    }

    if (archetype == "ABB" && detectedSharedWeaknesses.isEmpty()) {
        val backShared = weakList[1].intersect(weakList[2])
        detectedSharedWeaknesses = backShared.map { it.replaceFirstChar { c -> c.uppercase() } }
    } else if (archetype == "DUO") {
        if (detectedDuoCoveredTypes.isEmpty()) {
            val mutCovered = (weakList[2].filter { getTypeEffectivenessStatic(it, typesList[0]) < 0.95 } +
                weakList[0].filter { getTypeEffectivenessStatic(it, typesList[2]) < 0.95 })
                .distinct()
                .map { it.replaceFirstChar { c -> c.uppercase() } }
            detectedDuoCoveredTypes = mutCovered
        }
        detectedSharedWeaknesses = detectedDuoCoveredTypes
    }

    val finalOrderIndices: List<Int>
    if (archetype == "ABB") {
        if (autoReorder) {
            val (aIdx, bA, bB) = detectedAbbTriplet ?: Triple(0, 1, 2)
            val (baitA, sweepA) = computeBaitVsSweeperScore(padded[bA], swapScores[bA], closerMeans[bA])
            val (baitB, sweepB) = computeBaitVsSweeperScore(padded[bB], swapScores[bB], closerMeans[bB])
            val b1First = (baitA + sweepB) >= (baitB + sweepA)
            finalOrderIndices = if (b1First) listOf(aIdx, bA, bB) else listOf(aIdx, bB, bA)
        } else {
            finalOrderIndices = listOf(0, 1, 2)
        }
    } else if (archetype == "DUO") {
        if (autoReorder) {
            val (cA, piv, cB) = detectedDuoTriplet ?: run {
                // Pick highest Swap BR member as Pivot (Slot 2) and place the 2 core partners at Slots 1 & 3
                val bestPiv = (0..2).maxByOrNull { swapScores[it] } ?: 1
                val others = (0..2).filter { it != bestPiv }
                Triple(others[0], bestPiv, others[1])
            }
            var leadA = 0.0
            var leadB = 0.0
            for ((opp, prob) in dist.leadWeights) {
                if (prob <= 0.0) continue
                leadA += prob * (slotLeadBrMap[cA][opp] ?: 500.0)
                leadB += prob * (slotLeadBrMap[cB][opp] ?: 500.0)
            }
            finalOrderIndices = if (leadA >= leadB) listOf(cA, piv, cB) else listOf(cB, piv, cA)
        } else {
            finalOrderIndices = listOf(0, 1, 2)
        }
    } else {
        if (autoReorder) {
            // Keep Slot 1 (index 0) fixed; place higher Swap BR backline member in Slot 2
            finalOrderIndices = if (swapScores[1] >= swapScores[2]) listOf(0, 1, 2) else listOf(0, 2, 1)
        } else {
            finalOrderIndices = listOf(0, 1, 2)
        }
    }

    val i1 = finalOrderIndices[0]
    val i2 = finalOrderIndices[1]
    val i3 = finalOrderIndices[2]
    val ordered = finalOrderIndices.map { padded[it] }
    val slot1 = ordered[0]
    val slot2 = ordered[1]
    val slot3 = ordered[2]

    var leadAgg = 0.0
    for ((opp, prob) in dist.leadWeights) {
        if (prob <= 0.0) continue
        leadAgg += prob * (slotLeadBrMap[i1][opp] ?: 500.0)
    }

    var machAgg = 0.0
    for ((opp, prob) in dist.fieldWeights) {
        if (prob <= 0.0) continue
        val r1 = slotLeadBrMap[i1][opp] ?: 500.0
        val r2 = slotSwapBrMap[i2][opp] ?: 500.0
        val r3 = slotCloserBrMap[i3][opp] ?: 500.0
        machAgg += prob * max(r1, max(r2, r3))
    }

    val leadAggVal = leadAgg.roundToInt().coerceIn(150, 850)
    val machAggVal = machAgg.roundToInt().coerceIn(150, 850)
    val safeSwapBrVal = swapScores[i2].roundToInt().coerceIn(150, 850)
    val closerSwapBrVal = swapScores[i3].roundToInt().coerceIn(150, 850)
    val closerBrVal = closerMeans[i3].roundToInt().coerceIn(150, 850)

    // Audit Top 50 Meta Targets for Key Wins, Key Threats (with BR1/BR2/BR3), and Core Breakers (with BR1/BR2/BR3)
    val top50MetaThreats = dist.fieldWeights.entries
        .sortedByDescending { it.value }
        .map { it.key }
        .take(50)
        .ifEmpty { getTopMetaPoolForLeagueStatic(league).take(50) }
    val targetAuditTotal = top50MetaThreats.size.takeIf { it > 0 } ?: 50

    fun formatThreatWithMemberBrs(threatName: String): String {
        val r0 = slotLeadBrMap[i1][threatName] ?: 500.0
        val r1 = slotSwapBrMap[i2][threatName] ?: 500.0
        val r2 = slotCloserBrMap[i3][threatName] ?: 500.0
        val oppBr0 = (1000.0 - r0).roundToInt().coerceIn(100, 900)
        val oppBr1 = (1000.0 - r1).roundToInt().coerceIn(100, 900)
        val oppBr2 = (1000.0 - r2).roundToInt().coerceIn(100, 900)
        return "$threatName($oppBr0/$oppBr1/$oppBr2)"
    }

    val beatenTargets = ArrayList<String>()
    val coreBreakersRaw = ArrayList<String>()
    val keyThreatsRaw = ArrayList<String>()
    val seenThreatLower = HashSet<String>()

    for (threat in top50MetaThreats) {
        val canonThreat = canonicalizeMetaPokemonNameStatic(threat, league).ifBlank { threat }
        val tKey = canonThreat.lowercase()
        if (tKey.isEmpty() || !seenThreatLower.add(tKey)) continue
        val r0 = slotLeadBrMap[i1][threat] ?: slotLeadBrMap[i1][canonThreat] ?: 500.0
        val r1 = slotSwapBrMap[i2][threat] ?: slotSwapBrMap[i2][canonThreat] ?: 500.0
        val r2 = slotCloserBrMap[i3][threat] ?: slotCloserBrMap[i3][canonThreat] ?: 500.0
        val maxBr = max(r0, max(r1, r2))
        val minBackBr = min(r1, r2)

        if (maxBr >= 525.0) {
            beatenTargets.add(canonThreat)
        }

        if (r0 < 495.0 && r1 < 495.0 && r2 < 495.0) {
            coreBreakersRaw.add(canonThreat)
        } else if ((r0 < 475.0 && minBackBr < 485.0) || maxBr < 512.0) {
            keyThreatsRaw.add(canonThreat)
        }
    }

    if (keyThreatsRaw.isEmpty()) {
        val sortedTough = top50MetaThreats
            .filter { it !in coreBreakersRaw }
            .map { t ->
                val r0 = slotLeadBrMap[i1][t] ?: 500.0
                val r1 = slotSwapBrMap[i2][t] ?: 500.0
                val r2 = slotCloserBrMap[i3][t] ?: 500.0
                t to (min(r0, (r1 + r2) / 2.0) + max(r0, max(r1, r2)) * 0.35)
            }
            .sortedBy { it.second }
        for ((tName, _) in sortedTough.take(3)) {
            keyThreatsRaw.add(tName)
        }
    }

    val keyThreatsFormatted = keyThreatsRaw.take(6).map { formatThreatWithMemberBrs(it) }
    val coreBreakersFormatted = coreBreakersRaw.take(6).map { formatThreatWithMemberBrs(it) }

    val roleLabels = when (archetype) {
        "ABB" -> listOf("Lead (A)", "Bait Swap (B1)", "Sweeper (B2)")
        "DUO" -> listOf("Lead (Core 1)", "Pivot (Swap)", "Co-Core (Core 2)")
        else -> listOf("Lead", "Safe Swap", "Closer")
    }

    val altMovesetSlots = ordered.mapIndexed { sIdx, m ->
        val stdMeta = resolveRecommendedMovesForSpecies(m.name, league, m.cp, m.ivs)
        val stdFast = stdMeta?.defaultFastMove ?: m.fastMove
        val stdC1 = stdMeta?.chargedMove1 ?: m.chargedMove1
        val stdC2 = stdMeta?.chargedMove2 ?: m.chargedMove2
        val stdPair = listOf(stdC1.lowercase(), stdC2.lowercase()).sorted().joinToString("+")
        val curPair = listOf(m.chargedMove1.lowercase(), m.chargedMove2.lowercase()).sorted().joinToString("+")
        val isAlt = !stdFast.equals(m.fastMove, ignoreCase = true) || stdPair != curPair
        AntiMetaAltMovesetInfo(
            slotIndex = sIdx,
            roleLabel = roleLabels[sIdx],
            pokemonName = m.name,
            isAltMoveset = isAlt,
            standardFastMove = stdFast,
            standardCharged1 = stdC1,
            standardCharged2 = stdC2,
            fastMove = m.fastMove,
            chargedMove1 = m.chargedMove1,
            chargedMove2 = m.chargedMove2,
            roleBrDelta = 0,
            coreBrDelta = 0
        )
    }

    val winsPreview = beatenTargets.take(5).joinToString(", ").ifEmpty { "Broad neutral coverage" }
    val threatsPreview = keyThreatsFormatted.take(4).joinToString(", ").ifEmpty { "None prominent" }
    val breakersPreview = if (coreBreakersFormatted.isNotEmpty()) {
        coreBreakersFormatted.take(4).joinToString(", ")
    } else {
        "None (0 hard core breakers in Top 50)"
    }
    val altNotes = altMovesetSlots
        .filter { it.isAltMoveset }
        .map {
            val plusMove = resolveMegaPlusMoveStatic(it.pokemonName, league)
            val plusTag = if (plusMove != null) " + $plusMove [Mega4]" else ""
            "${it.pokemonName} (${it.fastMove} + ${it.chargedMove1}/${it.chargedMove2}$plusTag)"
        }
    val altSuffix = if (altNotes.isNotEmpty()) " • Alt Moveset Tech: ${altNotes.joinToString("; ")}." else ""

    val synergySummary = when (archetype) {
        "ABB" -> {
            val sharedStr = if (detectedSharedWeaknesses.isNotEmpty()) detectedSharedWeaknesses.joinToString("/").uppercase() else "BACKLINE"
            "ABB Lineup: ${slot1.name} (Lead A) covers backline $sharedStr weakness for ${slot2.name} (Bait B1) & ${slot3.name} (Sweeper B2). Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
        }
        "DUO" -> {
            val covStr = if (detectedSharedWeaknesses.isNotEmpty()) " (${detectedSharedWeaknesses.joinToString("/")} covered)" else ""
            "Duo-Core (Yin-Yang 1⇄3): ${slot1.name} (Core 1 Lead, $leadAggVal BR) & ${slot3.name} (Core 2 Co-Core, $closerBrVal BR) mutually cover each other's weaknesses$covStr, with ${slot2.name} ($safeSwapBrVal BR) as the Safe Swap Pivot. Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
        }
        else -> {
            "ABC Balanced Core: ${slot1.name} Lead ($leadAggVal BR) + ${slot2.name} Safe Swap ($safeSwapBrVal BR) + ${slot3.name} Closer ($closerBrVal BR). Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
        }
    }

    val reasonSummary = when (archetype) {
        "ABB" -> {
            val sharedStr = if (detectedSharedWeaknesses.isNotEmpty()) detectedSharedWeaknesses.joinToString("/") else "Backline"
            "⚡ Auto-Detected ABB Lineup (Shared $sharedStr weakness covered by ${slot1.name}) → #1 Lead (A): ${slot1.name} (Lead BR $leadAggVal) • #2 Bait Swap (B1): ${slot2.name} (Swap BR $safeSwapBrVal) • #3 Sweeper (B2): ${slot3.name} (Closer BR $closerBrVal) • $synergySummary"
        }
        "DUO" -> {
            "☯️ Auto-Detected Duo-Core Lineup (Yin-Yang 1st & 3rd Core) → #1 Core 1 Lead: ${slot1.name} (Lead BR $leadAggVal) • #2 Safe Swap Pivot: ${slot2.name} (Swap BR $safeSwapBrVal) • #3 Core 2 Co-Core: ${slot3.name} (Closer BR $closerBrVal) • $synergySummary"
        }
        else -> {
            "⚡ Auto-Detected ABC Balanced Core → #1 Lead kept: ${slot1.name} (Lead BR $leadAggVal) • #2 Safe Swap moved to Slot 2: ${slot2.name} (Swap BR $safeSwapBrVal) • #3 Closer: ${slot3.name} (Closer BR $closerBrVal) • $synergySummary"
        }
    }

    return TeamArchetypeEvaluationResult(
        orderedSlots = ordered,
        archetype = archetype,
        leadAggBr = leadAggVal,
        machineAggBr = machAggVal,
        safeSwapBr = safeSwapBrVal,
        closerSwapBr = closerSwapBrVal,
        closerBr = closerBrVal,
        sharedWeaknesses = detectedSharedWeaknesses,
        histWeightPct = dist.histWeightPct,
        seasonMatchCount = dist.seasonMatchCount,
        reasonSummary = reasonSummary,
        topMetaTargetsTotal = targetAuditTotal,
        topMetaWinsCount = beatenTargets.size,
        keyMetaTargetsBeaten = beatenTargets.take(6),
        keyThreats = keyThreatsFormatted,
        coreBreakers = coreBreakersFormatted,
        altMovesetSlots = altMovesetSlots,
        synergySummary = synergySummary
    )
}

internal fun OverlayService.Companion.getTop100MetaCandidatesForLeagueStatic(league: String, maxLimit: Int = 200): List<TeamMember> {
    val normLeague = normalizeLeagueKeyStatic(league)
    val isBfCup = isBattleFrontierLeagueStatic(normLeague)
    val allowMega = isMegaAllowedInLeagueStatic(normLeague)
    val cpCap = getLeagueCpCapStatic(normLeague)
    val isGreat = cpCap <= 1500
    val isUltra = cpCap == 2500

    val allMeta = getAllPokemonMeta()
    val bySpeciesId = allMeta.associateBy { it.speciesId.lowercase() }
    val result = ArrayList<TeamMember>(maxLimit)
    val seenNames = HashSet<String>()
    var rankingsMap = LIVE_RANKINGS_MAP[normLeague]
    if ((rankingsMap == null || rankingsMap.isEmpty()) &&
        OverlayService.resolveLeagueTempoConfigStatic(normLeague).allowMegas &&
        cpCap < 10000
    ) {
        val synth = OverlayService.synthesizeFallbackMegaRankingsStatic(normLeague)
        if (synth.isNotEmpty()) {
            val map = java.util.concurrent.ConcurrentHashMap<String, OverlayService.Companion.PokemonRankingEntry>(synth.size)
            for (e in synth) map[e.speciesId.lowercase()] = e
            LIVE_RANKINGS_MAP[normLeague] = map
            rankingsMap = map
        }
    }

    fun isMegaOrPrimal(name: String, speciesId: String): Boolean {
        return isMegaOrPrimalSpeciesStatic(name) || isMegaOrPrimalSpeciesStatic(speciesId)
    }

    fun addCandidateFromName(candidateName: String) {
        if (result.size >= maxLimit) return
        if (!isGreat && isSuboptimalZygardeMetaFormStatic(candidateName, normLeague)) return
        val cleanKey = candidateName.trim().lowercase()
        if (cleanKey.isEmpty() || !seenNames.add(cleanKey)) return
        val resolved = resolveRecommendedMovesForSpecies(candidateName, normLeague) ?: return
        val baseId = resolved.speciesId.lowercase().removeSuffix("_shadow")
        val inCupRankings = rankingsMap?.containsKey(baseId) == true || rankingsMap?.containsKey("${baseId}_shadow") == true
        if (!allowMega && !inCupRankings && isMegaOrPrimal(resolved.name, resolved.speciesId)) {
            seenNames.remove(cleanKey)
            return
        }
        val scaled = resolved
        val finalDisplayName = if (candidateName.startsWith("Shadow ", ignoreCase = true) && !scaled.name.startsWith("Shadow ", ignoreCase = true)) {
            "Shadow ${scaled.name}"
        } else {
            scaled.name
        }
        val ivDefault = when {
            isGreat -> scaled.defaultIvsGl
            isUltra -> scaled.defaultIvsUl
            else -> "15/15/15"
        }
        result.add(
            TeamMember(
                name = finalDisplayName,
                cp = scaled.defaultCp,
                fastMove = scaled.defaultFastMove,
                chargedMove1 = scaled.chargedMove1,
                chargedMove2 = scaled.chargedMove2,
                ivs = ivDefault
            )
        )
    }

    if (rankingsMap != null && rankingsMap.isNotEmpty()) {
        val sortedEntries = rankingsMap.values.sortedBy { it.rank }
        for (entry in sortedEntries) {
            if (result.size >= maxLimit) break
            val rawId = entry.speciesId.lowercase()
            val isShad = rawId.endsWith("_shadow")
            val baseId = rawId.removeSuffix("_shadow")
            if (!isGreat && (baseId == "zygarde" || baseId == "zygarde_50" || baseId == "zygarde_10")) {
                if (baseId == "zygarde" && rankingsMap.containsKey("zygarde_complete") != true) {
                    addCandidateFromName(if (isShad) "Shadow Zygarde (Complete)" else "Zygarde (Complete)")
                }
                continue
            }
            val meta = bySpeciesId[rawId] ?: bySpeciesId[baseId]
            if (meta != null) {
                if (isShad && !FormResolver.isShadowEligibleVariant(meta)) continue
                val displayName = if (isShad && !meta.name.startsWith("Shadow ", ignoreCase = true)) {
                    "Shadow ${meta.name}"
                } else {
                    meta.name
                }
                addCandidateFromName(displayName)
            }
        }
        if (isBfCup && result.size >= 15) {
            return result.take(maxLimit)
        }
    }

    if (isBfCup && result.isEmpty()) {
        val bfSeed = when {
            normLeague == "BATTLE FRONTIER (SPECTRAL)" -> listOf(
                "Ninetales (Alolan)", "Weezing (Galarian)", "Dewgong", "Piloswine", "Shadow Piloswine",
                "Ledian", "Jellicent", "Arctibax", "Talonflame", "Shadow Scizor", "Scizor",
                "Shadowcharizard", "Swalot", "Golisopod", "Shadow Gligar", "Gligar", "Drifblim",
                "Shadow Drifblim", "Sandslash (Alolan)", "Shadow Sandslash (Alolan)"
            )
            normLeague == "BATTLE FRONTIER (CAULDRON)" -> listOf(
                "Weezing (Galarian)", "Guzzlord", "Drapion", "Shadow Drapion", "Tentacruel",
                "Skuntank", "Shadow Skuntank", "Dragalge", "Overqwil", "Nidoqueen", "Shadow Nidoqueen",
                "Qwilfish (Hisuian)", "Venusaur", "Shadow Venusaur", "Muk (Alolan)", "Toxicroak",
                "Swalot", "Salazzle", "Golbat", "Crobat"
            )
            cpCap >= 10000 -> listOf(
                "Rhyperior", "Shadow Rhyperior", "Florges", "Zacian", "Kyurem", "Gyarados",
                "Shadow Gyarados", "Dragonite", "Shadow Dragonite", "Landorus (Therian)", "Garchomp",
                "Shadow Garchomp", "Primarina", "Mamoswine", "Shadow Mamoswine", "Metagross",
                "Togekiss", "Excadrill", "Ursaluna", "Goodra"
            )
            else -> emptyList()
        }
        for (name in bfSeed) {
            if (result.size >= maxLimit) break
            addCandidateFromName(name)
        }
        if (result.isNotEmpty()) {
            return result.take(maxLimit)
        }
    }

    if (result.size < maxLimit) {
        val sortedFallback = allMeta
            .filter {
                !it.speciesId.endsWith("_shadow", ignoreCase = true) &&
                    !it.name.startsWith("Shadow ", ignoreCase = true) &&
                    !(!isGreat && isSuboptimalZygardeMetaFormStatic(it.speciesId, normLeague))
            }
            .sortedBy {
                when {
                    isGreat -> it.glRank
                    isUltra -> it.ulRank
                    else -> it.mlRank
                }
            }
        for (meta in sortedFallback) {
            if (result.size >= maxLimit) break
            val (_, shadowPreferred) = FormResolver.getEffectiveRankAndShadowForVariant(meta, normLeague)
            if (shadowPreferred && FormResolver.isShadowEligibleVariant(meta)) {
                addCandidateFromName("Shadow ${meta.name}")
                if (result.size < maxLimit) addCandidateFromName(meta.name)
            } else {
                addCandidateFromName(meta.name)
                if (result.size < maxLimit && FormResolver.isShadowEligibleVariant(meta)) {
                    addCandidateFromName("Shadow ${meta.name}")
                }
            }
        }
    }

    if (result.size < maxLimit) {
        for (meta in allMeta) {
            if (result.size >= maxLimit) break
            if (!isGreat && isSuboptimalZygardeMetaFormStatic(meta.speciesId, normLeague)) continue
            if (!allowMega && isMegaOrPrimal(meta.name, meta.speciesId)) continue
            addCandidateFromName(meta.name)
            if (result.size < maxLimit && !meta.name.startsWith("Shadow ", ignoreCase = true)) {
                addCandidateFromName("Shadow ${meta.name}")
            }
        }
    }

    return result.take(maxLimit)
}

/**
 * Simulates the Top 200 Meta Pokémon for the active league across all 3 team roles
 * (#1 Lead, #2 Safe Swap, #3 Closer) against the Top 100 blended season meta and returns
 * the top 5 upgrades per role ranked by full team synergy (ΔCore BR + defensive weakness coverage)
 * and role rating delta (ΔRole BR), while enforcing the GBL Species Clause and including Shadow variants.
 */
internal fun OverlayService.Companion.recommendTop3UpgradesPerRoleStatic(
    slots: List<TeamMember>,
    league: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    manualArchetypeOverride: String? = null
): TeamRoleRecommendationsResult {
    val baselineEval = evaluateOrAutoOrderTeamStatic(
        slots = slots,
        league = league,
        seasonLogs = seasonLogs,
        autoReorder = false,
        manualArchetypeOverride = manualArchetypeOverride
    )
    val currentSlots = baselineEval.orderedSlots
    val dist = computeBlendedSeasonMetaStatic(league, seasonLogs)
    val allOpps = (dist.leadWeights.keys + dist.fieldWeights.keys).distinct()

    fun getTypesFor(name: String): List<String> {
        val meta = resolveRecommendedMovesForSpecies(name, league)
        return meta?.types?.map { it.lowercase() }?.ifEmpty { listOf("normal") } ?: listOf("normal")
    }

    fun getWeaknesses(types: List<String>): Set<String> {
        return ALL_18_TYPES.filter { atkType ->
            getTypeEffectivenessStatic(atkType, types) > 1.05
        }.toSet()
    }

    fun getResistances(types: List<String>): Set<String> {
        return ALL_18_TYPES.filter { atkType ->
            getTypeEffectivenessStatic(atkType, types) < 0.95
        }.toSet()
    }

    // Precompute current 3 slots' per-opponent BR maps and type profiles
    val curLeadMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val curSwapMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val curCloserMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val curTypes = currentSlots.map { getTypesFor(it.name) }
    val curWeaks = curTypes.map { getWeaknesses(it) }
    val curResists = curTypes.map { getResistances(it) }

    for (i in 0 until 3) {
        val s = currentSlots[i]
        for (opp in allOpps) {
            val (lBr, sBr, cBr) = evaluatePositionWeightedBrStatic(s, opp, league)
            curLeadMap[i][opp] = lBr
            curSwapMap[i][opp] = sBr
            curCloserMap[i][opp] = cBr
        }
    }

    val candidates = getTop100MetaCandidatesForLeagueStatic(league, 200)

    data class PrecomputedCandidate(
        val member: TeamMember,
        val baseSpecies: String,
        val isMega: Boolean,
        val types: List<String>,
        val weaknesses: Set<String>,
        val resistances: Set<String>,
        val leadMap: Map<String, Double>,
        val swapMap: Map<String, Double>,
        val closerMap: Map<String, Double>,
        val leadAggBr: Int,
        val safeSwapBr: Int,
        val closerMeanBr: Int
    )

    val precomputedPool = candidates.map { cand ->
        val lMap = HashMap<String, Double>(allOpps.size)
        val sMap = HashMap<String, Double>(allOpps.size)
        val cMap = HashMap<String, Double>(allOpps.size)

        for (opp in allOpps) {
            val (lBr, sBr, cBr) = evaluatePositionWeightedBrStatic(cand, opp, league)
            lMap[opp] = lBr
            sMap[opp] = sBr
            cMap[opp] = cBr
        }

        var lMean = 0.0
        for ((opp, prob) in dist.leadWeights) {
            if (prob > 0.0) lMean += prob * (lMap[opp] ?: 500.0)
        }

        var sMean = 0.0
        var cMean = 0.0
        for ((opp, prob) in dist.fieldWeights) {
            if (prob > 0.0) {
                sMean += prob * (sMap[opp] ?: 500.0)
                cMean += prob * (cMap[opp] ?: 500.0)
            }
        }
        var sVar = 0.0
        for ((opp, prob) in dist.fieldWeights) {
            if (prob > 0.0) {
                val d = (sMap[opp] ?: sMean) - sMean
                sVar += prob * d * d
            }
        }
        val sSigma = kotlin.math.sqrt(max(0.0, sVar))
        val safeSwapVal = (sMean - 0.5 * sSigma).roundToInt().coerceIn(150, 850)

        val cTypes = getTypesFor(cand.name)
        PrecomputedCandidate(
            member = cand,
            baseSpecies = FormResolver.extractBaseSpecies(cand.name),
            isMega = isMegaOrPrimalSpeciesStatic(cand.name),
            types = cTypes,
            weaknesses = getWeaknesses(cTypes),
            resistances = getResistances(cTypes),
            leadMap = lMap,
            swapMap = sMap,
            closerMap = cMap,
            leadAggBr = lMean.roundToInt().coerceIn(150, 850),
            safeSwapBr = safeSwapVal,
            closerMeanBr = cMean.roundToInt().coerceIn(150, 850)
        )
    }

    fun rankUpgradesForSlot(slotIdx: Int): List<RoleUpgradeSuggestion> {
        val otherIdx1 = (slotIdx + 1) % 3
        val otherIdx2 = (slotIdx + 2) % 3
        val otherBase1 = FormResolver.extractBaseSpecies(currentSlots[otherIdx1].name)
        val otherBase2 = FormResolver.extractBaseSpecies(currentSlots[otherIdx2].name)
        val otherHasMega = listOf(currentSlots[otherIdx1].name, currentSlots[otherIdx2].name).any {
            isMegaOrPrimalSpeciesStatic(it)
        }
        val currentSlotMember = currentSlots[slotIdx]
        val isAbb = baselineEval.archetype == "ABB"
        val roleTitle = when (slotIdx) {
            0 -> if (isAbb) "Lead (A)" else "Lead"
            1 -> if (isAbb) "Bait Swap (B1)" else "Safe Swap"
            else -> if (isAbb) "Sweeper (B2)" else "Closer"
        }
        val baselineRoleBr = when (slotIdx) {
            0 -> baselineEval.leadAggBr
            1 -> baselineEval.safeSwapBr
            else -> baselineEval.closerSwapBr
        }

        val scored = ArrayList<RoleUpgradeSuggestion>()

        for (cand in precomputedPool) {
            // Enforce GBL Species Clause against the other 2 slots
            if (cand.baseSpecies.equals(otherBase1, ignoreCase = true) ||
                cand.baseSpecies.equals(otherBase2, ignoreCase = true)
            ) continue
            // Exclude identical Pokemon already in this slot
            if (cand.member.name.equals(currentSlotMember.name, ignoreCase = true)) continue
            // Enforce 1-Mega limit
            if (cand.isMega && otherHasMega) continue

            val newRoleBr = when (slotIdx) {
                0 -> cand.leadAggBr
                1 -> cand.safeSwapBr
                else -> ((cand.safeSwapBr * 0.55) + (cand.closerMeanBr * 0.45)).roundToInt()
            }
            val roleDelta = newRoleBr - baselineRoleBr

            var newMachSum = 0.0
            for ((opp, prob) in dist.fieldWeights) {
                if (prob <= 0.0) continue
                val r0 = if (slotIdx == 0) (cand.leadMap[opp] ?: 500.0) else (curLeadMap[0][opp] ?: 500.0)
                val r1 = if (slotIdx == 1) (cand.swapMap[opp] ?: 500.0) else (curSwapMap[1][opp] ?: 500.0)
                val r2 = if (slotIdx == 2) (cand.closerMap[opp] ?: 500.0) else (curCloserMap[2][opp] ?: 500.0)
                newMachSum += prob * max(r0, max(r1, r2))
            }
            val newMachBr = newMachSum.roundToInt().coerceIn(150, 850)
            val machDelta = newMachBr - baselineEval.machineAggBr
            val newLeadBr = if (slotIdx == 0) cand.leadAggBr else baselineEval.leadAggBr

            // Evaluate defensive coverage synergy with the other two teammates
            val otherWeaksUnion = curWeaks[otherIdx1].union(curWeaks[otherIdx2])
            val otherWeaksShared = curWeaks[otherIdx1].intersect(curWeaks[otherIdx2])
            val coveredSharedCount = otherWeaksShared.count { it in cand.resistances }
            val coveredUnionCount = otherWeaksUnion.count { it in cand.resistances }
            val tripleWeakCount = cand.weaknesses.intersect(otherWeaksShared).size

            val (synergyBonus, synergyTag) = when {
                slotIdx == 0 && otherWeaksShared.isNotEmpty() && coveredSharedCount == otherWeaksShared.size ->
                    12.0 to "Covers ${otherWeaksShared.take(2).joinToString("/").uppercase()} Core"
                slotIdx != 0 && curWeaks[0].any { it in cand.resistances } && tripleWeakCount == 0 -> {
                    val coveredLeadTypes = curWeaks[0].filter { it in cand.resistances }.take(2).joinToString("/").uppercase()
                    9.0 to "Covers $coveredLeadTypes"
                }
                coveredUnionCount >= 2 && tripleWeakCount == 0 ->
                    6.0 to "Strong Core Synergy"
                tripleWeakCount > 0 ->
                    (-14.0 * tripleWeakCount) to "Shared Weakness Risk"
                else ->
                    0.0 to "Meta Upgrade"
            }

            val composite = 0.55 * machDelta.toDouble() + 0.45 * roleDelta.toDouble() + synergyBonus
            val newArch = if (slotIdx == 0 && otherWeaksShared.isNotEmpty() && coveredSharedCount == otherWeaksShared.size) {
                "ABB"
            } else {
                baselineEval.archetype
            }

            scored.add(
                RoleUpgradeSuggestion(
                    slotIndex = slotIdx,
                    roleTitle = roleTitle,
                    candidate = cand.member,
                    newRoleBr = newRoleBr,
                    roleBrDelta = roleDelta,
                    newMachineAggBr = newMachBr,
                    machineBrDelta = machDelta,
                    newLeadAggBr = newLeadBr,
                    newArchetype = newArch,
                    compositeScore = composite,
                    synergyTag = synergyTag
                )
            )
        }

        scored.sortByDescending { it.compositeScore }

        // Pick top 5 distinct baseSpecies so the 5 chips give diverse species options
        val picked = ArrayList<RoleUpgradeSuggestion>(5)
        val usedBase = HashSet<String>()
        for (item in scored) {
            val b = FormResolver.extractBaseSpecies(item.candidate.name)
            if (usedBase.add(b)) {
                picked.add(item)
                if (picked.size >= 5) break
            }
        }
        if (picked.size < 5) {
            for (item in scored) {
                if (picked.none { it.candidate.name.equals(item.candidate.name, ignoreCase = true) }) {
                    picked.add(item)
                    if (picked.size >= 5) break
                }
            }
        }
        return picked
    }

    return TeamRoleRecommendationsResult(
        baselineEval = baselineEval,
        candidatePoolSize = precomputedPool.size,
        leadUpgrades = rankUpgradesForSlot(0),
        safeSwapUpgrades = rankUpgradesForSlot(1),
        closerUpgrades = rankUpgradesForSlot(2)
    )
}

internal fun OverlayService.Companion.recommendTop3MovesetsForTeamStatic(
    slots: List<TeamMember>,
    league: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    manualArchetypeOverride: String? = null
): TeamMovesetRecommendationsResult {
    val baselineEval = evaluateOrAutoOrderTeamStatic(
        slots = slots,
        league = league,
        seasonLogs = seasonLogs,
        autoReorder = false,
        manualArchetypeOverride = manualArchetypeOverride
    )
    val curSlots = baselineEval.orderedSlots
    val dist = computeBlendedSeasonMetaStatic(league, seasonLogs)
    val allOpps = (dist.leadWeights.keys + dist.fieldWeights.keys).distinct()
    val isAbb = baselineEval.archetype.equals("ABB", ignoreCase = true)

    val curLeadMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val curSwapMap = Array(3) { HashMap<String, Double>(allOpps.size) }
    val curCloserMap = Array(3) { HashMap<String, Double>(allOpps.size) }

    for (i in 0..2) {
        val m = curSlots.getOrNull(i) ?: continue
        for (opp in allOpps) {
            val (lBr, sBr, cBr) = evaluatePositionWeightedBrStatic(m, opp, league)
            curLeadMap[i][opp] = lBr
            curSwapMap[i][opp] = sBr
            curCloserMap[i][opp] = cBr
        }
    }

    var totalCombosEvaluated = 0

    fun evaluateSlotMovesets(slotIdx: Int): List<MovesetUpgradeSuggestion> {
        val m = curSlots.getOrNull(slotIdx) ?: return emptyList()
        val roleTitle = when (slotIdx) {
            0 -> if (isAbb) "Lead (A)" else "Lead"
            1 -> if (isAbb) "Bait Swap (B1)" else "Safe Swap"
            else -> if (isAbb) "Sweeper (B2)" else "Closer"
        }
        val baselineRoleBr = when (slotIdx) {
            0 -> baselineEval.leadAggBr
            1 -> baselineEval.safeSwapBr
            else -> baselineEval.closerSwapBr
        }

        val (rawFastPool, rawChargedPool) = getAvailableMovePoolForSpeciesStatic(m.name, league)
        val fastPool = rawFastPool
            .filter { it.isNotBlank() && !it.equals("Struggle", ignoreCase = true) }
            .distinctBy { it.lowercase() }
            .take(4)
            .ifEmpty { listOf(m.fastMove) }
        val chargedPool = rawChargedPool
            .filter {
                it.isNotBlank() &&
                    !it.equals("Struggle", ignoreCase = true) &&
                    !it.equals("Frustration", ignoreCase = true)
            }
            .distinctBy { it.lowercase() }
            .take(6)
            .ifEmpty {
                listOfNotNull(
                    m.chargedMove1.takeIf { it.isNotBlank() },
                    m.chargedMove2.takeIf { it.isNotBlank() }
                ).distinctBy { it.lowercase() }
            }

        val slotMeta = resolveRecommendedMovesForSpecies(m.name, league, m.cp, m.ivs)
        val slotTypes = slotMeta?.types ?: emptyList()
        val rawPairs = mutableListOf<Pair<String, String>>()
        if (chargedPool.size <= 1) {
            val only = chargedPool.firstOrNull() ?: m.chargedMove1
            rawPairs.add(only to only)
        } else {
            for (i in 0 until chargedPool.size) {
                for (j in (i + 1) until chargedPool.size) {
                    rawPairs.add(chargedPool[i] to chargedPool[j])
                }
            }
        }
        val nonDominatedPairs = rawPairs.filterNot { (c1, c2) ->
            isDominatedSameTypeChargedPairStatic(c1, c2, slotTypes)
        }
        val cPairs = if (nonDominatedPairs.isNotEmpty()) nonDominatedPairs else rawPairs
        val hasDualTypeOption = cPairs.any { (c1, c2) ->
            val t1 = resolveChargedMoveStatsStatic(c1, slotTypes.firstOrNull() ?: "normal").type
            val t2 = resolveChargedMoveStatsStatic(c2, slotTypes.firstOrNull() ?: "normal").type
            !t1.equals(t2, ignoreCase = true)
        }

        val curFastNorm = m.fastMove.trim().lowercase()
        val curChargedSet = setOf(m.chargedMove1.trim().lowercase(), m.chargedMove2.trim().lowercase())
        val scored = mutableListOf<MovesetUpgradeSuggestion>()

        for (fMove in fastPool) {
            for ((rawC1Move, rawC2Move) in cPairs) {
                val (c1Move, c2Move) = OverlayService.orderDefaultChargedMovesStatic(m.name, rawC1Move, rawC2Move)
                val propFastNorm = fMove.trim().lowercase()
                val propChargedSet = setOf(c1Move.trim().lowercase(), c2Move.trim().lowercase())
                if (propFastNorm == curFastNorm && propChargedSet == curChargedSet) {
                    continue
                }
                totalCombosEvaluated++

                val candLeadMap = HashMap<String, Double>(allOpps.size)
                val candSwapMap = HashMap<String, Double>(allOpps.size)
                val candCloserMap = HashMap<String, Double>(allOpps.size)

                for (opp in allOpps) {
                    val (lBr, sBr, cBr) = evaluatePositionWeightedBrStatic(m, opp, league, fMove, c1Move, c2Move)
                    candLeadMap[opp] = lBr
                    candSwapMap[opp] = sBr
                    candCloserMap[opp] = cBr
                }

                var leadSum = 0.0
                for ((opp, prob) in dist.leadWeights) {
                    if (prob > 0.0) leadSum += prob * (candLeadMap[opp] ?: 500.0)
                }

                var swapSum = 0.0
                var closerSum = 0.0
                for ((opp, prob) in dist.fieldWeights) {
                    if (prob > 0.0) {
                        swapSum += prob * (candSwapMap[opp] ?: 500.0)
                        closerSum += prob * (candCloserMap[opp] ?: 500.0)
                    }
                }
                var swapVarianceSum = 0.0
                for ((opp, prob) in dist.fieldWeights) {
                    if (prob > 0.0) {
                        val diff = (candSwapMap[opp] ?: swapSum) - swapSum
                        swapVarianceSum += prob * diff * diff
                    }
                }
                val swapStdDev = kotlin.math.sqrt(max(0.0, swapVarianceSum))
                val candSafeSwapBr = (swapSum - 0.5 * swapStdDev).roundToInt().coerceIn(150, 850)
                val candLeadAggBr = leadSum.roundToInt().coerceIn(150, 850)
                val candCloserBr = closerSum.roundToInt().coerceIn(150, 850)
                val candCloserSwapBr = ((candSafeSwapBr * 0.55) + (candCloserBr * 0.45)).roundToInt().coerceIn(150, 850)

                val newRoleBr = when (slotIdx) {
                    0 -> candLeadAggBr
                    1 -> candSafeSwapBr
                    else -> candCloserSwapBr
                }
                val roleDelta = newRoleBr - baselineRoleBr

                var newMachSum = 0.0
                for ((opp, prob) in dist.fieldWeights) {
                    if (prob <= 0.0) continue
                    val r0 = if (slotIdx == 0) (candLeadMap[opp] ?: 500.0) else (curLeadMap[0][opp] ?: 500.0)
                    val r1 = if (slotIdx == 1) (candSwapMap[opp] ?: 500.0) else (curSwapMap[1][opp] ?: 500.0)
                    val r2 = if (slotIdx == 2) (candCloserMap[opp] ?: 500.0) else (curCloserMap[2][opp] ?: 500.0)
                    newMachSum += prob * max(r0, max(r1, r2))
                }
                val newMachBr = newMachSum.roundToInt().coerceIn(150, 850)
                val machDelta = newMachBr - baselineEval.machineAggBr
                val newLeadBr = if (slotIdx == 0) candLeadAggBr else baselineEval.leadAggBr
                val leadDelta = newLeadBr - baselineEval.leadAggBr

                val c1S = resolveChargedMoveStatsStatic(c1Move, slotTypes.firstOrNull() ?: "normal")
                val c2S = resolveChargedMoveStatsStatic(c2Move, slotTypes.firstOrNull() ?: "normal")
                val isSameTypePair = !c1Move.equals(c2Move, ignoreCase = true) && c1S.type.equals(c2S.type, ignoreCase = true)
                val roleCoverageAdj = when {
                    !isSameTypePair -> 0.0
                    slotIdx == 1 && hasDualTypeOption -> -2.2 // Safe Swap prefers dual-type coverage when available
                    else -> 0.0
                }

                val composite = 0.55 * machDelta.toDouble() + 0.45 * roleDelta.toDouble() + roleCoverageAdj
                scored.add(
                    MovesetUpgradeSuggestion(
                        slotIndex = slotIdx,
                        roleTitle = roleTitle,
                        pokemonName = m.name,
                        currentFastMove = m.fastMove,
                        currentCharged1 = m.chargedMove1,
                        currentCharged2 = m.chargedMove2,
                        proposedFastMove = fMove,
                        proposedCharged1 = c1Move,
                        proposedCharged2 = c2Move,
                        currentRoleBr = baselineRoleBr,
                        newRoleBr = newRoleBr,
                        roleBrDelta = roleDelta,
                        currentMachineAggBr = baselineEval.machineAggBr,
                        newMachineAggBr = newMachBr,
                        machineBrDelta = machDelta,
                        currentLeadAggBr = baselineEval.leadAggBr,
                        newLeadAggBr = newLeadBr,
                        leadBrDelta = leadDelta,
                        compositeScore = composite
                    )
                )
            }
        }

        scored.sortByDescending { it.compositeScore }
        return scored.take(3)
    }

    val s1Moves = evaluateSlotMovesets(0)
    val s2Moves = evaluateSlotMovesets(1)
    val s3Moves = evaluateSlotMovesets(2)
    val top3Overall = (s1Moves + s2Moves + s3Moves)
        .sortedByDescending { it.compositeScore }
        .take(3)

    return TeamMovesetRecommendationsResult(
        baselineEval = baselineEval,
        combosEvaluated = totalCombosEvaluated,
        slot1Movesets = s1Moves,
        slot2Movesets = s2Moves,
        slot3Movesets = s3Moves,
        top3OverallMovesets = top3Overall
    )
}

internal fun OverlayService.Companion.parseFeaturedRankRangeQueryStatic(rawInput: String): FeaturedRankRangeSpec? {
    val cleaned = rawInput.trim()
        .replace(Regex("^(rank|ranked|#)\\s*", RegexOption.IGNORE_CASE), "")
        .trim()
    if (cleaned.isEmpty()) return null

    // Pattern 1: "200-" or "200+" => #200 or lower
    Regex("^(\\d{1,3})\\s*[-+]$").matchEntire(cleaned)?.let { m ->
        val minR = (m.groupValues[1].toIntOrNull() ?: 1).coerceIn(1, 500)
        return FeaturedRankRangeSpec(
            raw = rawInput.trim(),
            minRank = minR,
            maxRank = 999,
            label = "Rank #$minR+"
        )
    }

    // Pattern 2: "-10" or "<=10" => Top N (#1 to #N)
    Regex("^(?:[-]|<=?)\\s*(\\d{1,3})$").matchEntire(cleaned)?.let { m ->
        val maxR = (m.groupValues[1].toIntOrNull() ?: 10).coerceIn(1, 500)
        return FeaturedRankRangeSpec(
            raw = rawInput.trim(),
            minRank = 1,
            maxRank = maxR,
            label = "Top $maxR (#1–#$maxR)"
        )
    }

    // Pattern 3: "100-200" => #100 to #200
    Regex("^(\\d{1,3})\\s*-\\s*(\\d{1,3})$").matchEntire(cleaned)?.let { m ->
        val a = (m.groupValues[1].toIntOrNull() ?: 1).coerceIn(1, 500)
        val b = (m.groupValues[2].toIntOrNull() ?: 500).coerceIn(1, 500)
        val minR = min(a, b)
        val maxR = max(a, b)
        return FeaturedRankRangeSpec(
            raw = rawInput.trim(),
            minRank = minR,
            maxRank = maxR,
            label = "Rank #$minR–#$maxR"
        )
    }

    return null
}

internal fun OverlayService.Companion.getLeagueAbbreviationStatic(league: String): String {
    return when {
        league.contains("SPECTRAL", ignoreCase = true) -> "BF-Spec"
        league.contains("CAULDRON", ignoreCase = true) -> "BF-Caul"
        league.contains("FRONTIER", ignoreCase = true) || league.startsWith("BF (", ignoreCase = true) -> "BF-ML"
        league.contains("MEGA", ignoreCase = true) -> "MML"
        league.contains("GREAT", ignoreCase = true) -> "GL"
        league.contains("ULTRA", ignoreCase = true) -> "UL"
        else -> "ML"
    }
}

internal fun OverlayService.Companion.formatAntiMetaDefaultTeamNameStatic(league: String, timestampMs: Long = System.currentTimeMillis()): String {
    val abbr = getLeagueAbbreviationStatic(league)
    val dateStr = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date(timestampMs))
    return "$abbr Anti-Meta $dateStr"
}

internal fun OverlayService.Companion.computeRoleWeightedTop100MetaStatic(
    normLeague: String,
    seasonLogs: List<Pair<Long, List<String>>>,
    crowdSnapshot: CrowdEloMetaSnapshot? = null
): RoleWeightedTop100MetaDist {
    val top100Candidates = getTop100MetaCandidatesForLeagueStatic(normLeague, 100)
    val top100Species = ArrayList<String>(100)
    val seenLower = HashSet<String>()
    for (cand in top100Candidates) {
        val rawN = cand.name.trim()
        val n = canonicalizeMetaPokemonNameStatic(rawN, normLeague).ifBlank { rawN }
        if (n.isNotEmpty() && seenLower.add(n.lowercase())) {
            top100Species.add(n)
        }
    }
    if (top100Species.size < 50) {
        for (fallbackName in getTopMetaPoolForLeagueStatic(normLeague)) {
            val n = canonicalizeMetaPokemonNameStatic(fallbackName, normLeague).ifBlank { fallbackName }
            if (n.isNotEmpty() && seenLower.add(n.lowercase())) {
                top100Species.add(n)
            }
        }
    }

    val fastGeneralistMoves = setOf(
        "shadow claw", "lick", "rollout", "psywave", "snarl",
        "dragon breath", "counter", "karate chop", "poison sting",
        "mud shot", "water shuriken", "sand attack", "lock-on",
        "thunder shock", "fairy wind"
    )

    val synLead = LinkedHashMap<String, Double>()
    val synSwap = LinkedHashMap<String, Double>()
    val synCloser = LinkedHashMap<String, Double>()
    val synField = LinkedHashMap<String, Double>()
    var sumSynL = 0.0
    var sumSynS = 0.0
    var sumSynC = 0.0
    var sumSynF = 0.0

    val candidateByName = top100Candidates.associateBy { it.name.lowercase() }

    top100Species.forEachIndexed { idx, monName ->
        val rankTierBoost = when {
            idx < 15 -> 1.35
            idx < 35 -> 1.20
            idx < 55 -> 1.08
            else -> 0.85
        }
        val baseW = kotlin.math.exp(-0.022 * idx.toDouble()) * rankTierBoost
        val candMember = candidateByName[monName.lowercase()]
        val fastLower = candMember?.fastMove?.lowercase() ?: ""
        val c1Stats = resolveChargedMoveStatsStatic(candMember?.chargedMove1 ?: "")
        val c2Stats = resolveChargedMoveStatsStatic(candMember?.chargedMove2 ?: "")
        val plusMove = resolveMegaPlusMoveStatic(monName, normLeague)
        val c3Stats = plusMove?.let { resolveChargedMoveStatsStatic(it) }
        val minEnergy = min(min(c1Stats.energyCost, c2Stats.energyCost), c3Stats?.energyCost ?: Int.MAX_VALUE)
        val maxPower = max(max(c1Stats.power, c2Stats.power), c3Stats?.power ?: 0)
        val isShadow = monName.startsWith("Shadow ", ignoreCase = true)

        val leadMult = (if (minEnergy <= 45) 1.22 else 1.0) *
            (if (idx < 25) 1.18 else 1.0) *
            (if (!isShadow) 1.06 else 0.96)
        val swapMult = (if (fastLower in fastGeneralistMoves) 1.28 else 1.0) *
            (if (minEnergy <= 45) 1.12 else 0.95) *
            (if (idx < 40) 1.12 else 1.0)
        val closerMult = (if (maxPower >= 95) 1.26 else 1.0) *
            (if (isShadow) 1.16 else 1.0) *
            (if (idx < 35) 1.12 else 1.0)

        val wL = baseW * leadMult
        val wS = baseW * swapMult
        val wC = baseW * closerMult
        val wF = baseW * ((leadMult + swapMult + closerMult) / 3.0)

        synLead[monName] = (synLead[monName] ?: 0.0) + wL
        synSwap[monName] = (synSwap[monName] ?: 0.0) + wS
        synCloser[monName] = (synCloser[monName] ?: 0.0) + wC
        synField[monName] = (synField[monName] ?: 0.0) + wF

        sumSynL += wL
        sumSynS += wS
        sumSynC += wC
        sumSynF += wF
    }

    val pSynL = synLead.mapValues { (_, v) -> if (sumSynL > 0.0) v / sumSynL else 0.0 }
    val pSynS = synSwap.mapValues { (_, v) -> if (sumSynS > 0.0) v / sumSynS else 0.0 }
    val pSynC = synCloser.mapValues { (_, v) -> if (sumSynC > 0.0) v / sumSynC else 0.0 }
    val pSynF = synField.mapValues { (_, v) -> if (sumSynF > 0.0) v / sumSynF else 0.0 }

    val sortedLogs = seasonLogs
        .filter { it.second.any { opp -> opp.isNotBlank() && !opp.equals("Waiting...", ignoreCase = true) } }
        .sortedByDescending { it.first }

    val nMatches = sortedLogs.size
    val lambda = activeGblMetaDecayFactor.toDouble().coerceIn(0.0, 0.25)
    val maxLogW = (activeGblMetaLogWeightPct.coerceIn(50, 75)) / 100.0
    val isLimCup = isLimitedCupFormatStatic(normLeague)
    val stdLogsForCup = if (isLimCup) resolveCachedSameCpStandardLogsForCupStatic(normLeague) else emptyList()

    val histLead = LinkedHashMap<String, Double>()
    val histSwap = LinkedHashMap<String, Double>()
    val histCloser = LinkedHashMap<String, Double>()
    val histField = LinkedHashMap<String, Double>()
    var sumHL = 0.0
    var sumHS = 0.0
    var sumHC = 0.0
    var sumHF = 0.0

    val canonByLowerPre = top100Species.associateBy { it.lowercase() }
    fun canonPersonalRoleOpp(raw: String): String {
        val tr = raw.trim()
        if (tr.isEmpty() || tr.equals("Waiting...", ignoreCase = true)) return ""
        canonByLowerPre[tr.lowercase()]?.let { return it }
        val c = canonicalizeMetaPokemonNameStatic(tr, normLeague)
        if (c.isEmpty()) return ""
        return canonByLowerPre[c.lowercase()] ?: c
    }

    sortedLogs.forEachIndexed { idx, (_, opps) ->
        val recW = kotlin.math.exp(-lambda * idx.toDouble())
        val cleaned = opps.take(3).map { canonPersonalRoleOpp(it) }.filter { it.isNotEmpty() }
        cleaned.getOrNull(0)?.let { o0 ->
            histLead[o0] = (histLead[o0] ?: 0.0) + recW
            sumHL += recW
        }
        cleaned.getOrNull(1)?.let { o1 ->
            histSwap[o1] = (histSwap[o1] ?: 0.0) + recW
            sumHS += recW
        }
        cleaned.getOrNull(2)?.let { o2 ->
            histCloser[o2] = (histCloser[o2] ?: 0.0) + recW
            sumHC += recW
        }
        cleaned.forEach { op ->
            histField[op] = (histField[op] ?: 0.0) + recW
            sumHF += recW
        }
    }

    val stdLead = LinkedHashMap<String, Double>()
    val stdSwap = LinkedHashMap<String, Double>()
    val stdCloser = LinkedHashMap<String, Double>()
    val stdField = LinkedHashMap<String, Double>()
    var sumSL = 0.0
    var sumSS = 0.0
    var sumSC = 0.0
    var sumSF = 0.0

    val eligibleByBase = top100Species.associateBy { FormResolver.extractBaseSpecies(it).lowercase() }
    stdLogsForCup.sortedByDescending { it.first }.forEachIndexed { idx, (_, opps) ->
        val recW = kotlin.math.exp(-lambda * idx.toDouble())
        val cleaned = opps.take(3).mapNotNull { raw ->
            val tr = raw.trim()
            if (tr.isEmpty() || tr.equals("Waiting...", ignoreCase = true)) null
            else candidateByName[tr.lowercase()]?.name ?: eligibleByBase[FormResolver.extractBaseSpecies(tr).lowercase()]
        }
        cleaned.getOrNull(0)?.let { o0 ->
            stdLead[o0] = (stdLead[o0] ?: 0.0) + recW
            sumSL += recW
        }
        cleaned.getOrNull(1)?.let { o1 ->
            stdSwap[o1] = (stdSwap[o1] ?: 0.0) + recW
            sumSS += recW
        }
        cleaned.getOrNull(2)?.let { o2 ->
            stdCloser[o2] = (stdCloser[o2] ?: 0.0) + recW
            sumSC += recW
        }
        cleaned.forEach { op ->
            stdField[op] = (stdField[op] ?: 0.0) + recW
            sumSF += recW
        }
    }

    val effCrowd = crowdSnapshot ?: loadCrowdEloMetaForLeagueStatic(null, normLeague, activeCurrentUserElo)
    val hasValidCrowd = effCrowd != null && effCrowd.effectiveSampleSize >= 5.0 && effCrowd.fieldShares.isNotEmpty()
    val crowdByBaseOrLower = HashMap<String, String>()
    for (sp in top100Species) {
        crowdByBaseOrLower.putIfAbsent(sp.lowercase(), sp)
    }
    val crowdLead = LinkedHashMap<String, Double>()
    val crowdSwap = LinkedHashMap<String, Double>()
    val crowdCloser = LinkedHashMap<String, Double>()
    val crowdField = LinkedHashMap<String, Double>()
    if (hasValidCrowd && effCrowd != null) {
        for ((sp, sh) in effCrowd.fieldShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            crowdField[canon] = (crowdField[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in effCrowd.leadShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            crowdLead[canon] = (crowdLead[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in effCrowd.backShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            crowdSwap[canon] = (crowdSwap[canon] ?: 0.0) + sh
            crowdCloser[canon] = (crowdCloser[canon] ?: 0.0) + sh
        }
    }

    val gblBlend = resolveGaussianBlendedGblSnapshotStatic(normLeague, activeCurrentUserElo)
    val hasValidGbl = gblBlend != null && gblBlend.effectiveSampleSize > 0 && gblBlend.fieldShares.isNotEmpty()
    val gblLead = LinkedHashMap<String, Double>()
    val gblSwap = LinkedHashMap<String, Double>()
    val gblCloser = LinkedHashMap<String, Double>()
    val gblField = LinkedHashMap<String, Double>()
    if (hasValidGbl && gblBlend != null) {
        for ((sp, sh) in gblBlend.fieldShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            gblField[canon] = (gblField[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in gblBlend.leadShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            gblLead[canon] = (gblLead[canon] ?: 0.0) + sh
        }
        for ((sp, sh) in gblBlend.backShares) {
            val c0 = canonicalizeMetaPokemonNameStatic(sp, normLeague)
            if (c0.isEmpty()) continue
            val canon = crowdByBaseOrLower[c0.lowercase()] ?: c0
            gblSwap[canon] = (gblSwap[canon] ?: 0.0) + sh
            gblCloser[canon] = (gblCloser[canon] ?: 0.0) + sh
        }
    }

    fun normalizeRoleShareMapInPlace(map: MutableMap<String, Double>) {
        var sum = 0.0
        for (v in map.values) if (v > 0.0) sum += v
        if (sum > 0.0) {
            for ((k, v) in map.entries) {
                map[k] = v / sum
            }
        }
    }
    normalizeRoleShareMapInPlace(crowdField)
    normalizeRoleShareMapInPlace(crowdLead)
    normalizeRoleShareMapInPlace(crowdSwap)
    normalizeRoleShareMapInPlace(crowdCloser)
    normalizeRoleShareMapInPlace(gblField)
    normalizeRoleShareMapInPlace(gblLead)
    normalizeRoleShareMapInPlace(gblSwap)
    normalizeRoleShareMapInPlace(gblCloser)

    val stdBlendMaxW = (activeLimitedStdBlendPctGbl.coerceIn(0, 100)) / 100.0
    val stdDecayBeta = activeLimitedStdDecayGbl.toDouble().coerceIn(0.01, 0.30)
    val rawWStd = if (isLimCup && sumSF > 0.0) {
        stdBlendMaxW * exp(-stdDecayBeta * nMatches.toDouble())
    } else 0.0

    val tiers = compute4TierMetaWeightsStatic(
        nPersonal = nMatches,
        personalCapMax = maxLogW,
        hasGblSnapshot = hasValidGbl,
        nGblSample = gblBlend?.effectiveSampleSize ?: 0,
        gblAgeHours = gblBlend?.ageHours ?: 0.0,
        hasSilphCrowd = hasValidCrowd,
        nSilphEffective = effCrowd?.effectiveSampleSize ?: 0.0,
        limitedStdRawW = rawWStd,
        isShow6 = false
    )
    val wHist = tiers.wPersonal
    val wStd = tiers.wStdCup
    val wGblLog = tiers.wGblLog
    val wCrowd = tiers.wSilphCrowd
    val wMeta = tiers.wPvPoke

    val allSpecies = (top100Species + histField.keys + histLead.keys + stdField.keys +
        gblField.keys + gblLead.keys + crowdField.keys + crowdLead.keys).distinctBy { it.lowercase() }

    fun blendRoleMap(
        synMap: Map<String, Double>,
        hMap: Map<String, Double>,
        hSum: Double,
        sMap: Map<String, Double>,
        sSum: Double,
        gMap: Map<String, Double>,
        cMap: Map<String, Double>
    ): Map<String, Double> {
        val out = LinkedHashMap<String, Double>()
        var total = 0.0
        for (sp in allSpecies) {
            val mP = synMap[sp] ?: 0.0
            val hP = when {
                hSum > 0.0 -> (hMap[sp] ?: 0.0) / hSum
                sumHF > 0.0 -> (histField[sp] ?: 0.0) / sumHF
                else -> mP
            }
            val sP = when {
                sSum > 0.0 -> (sMap[sp] ?: 0.0) / sSum
                sumSF > 0.0 -> (stdField[sp] ?: 0.0) / sumSF
                else -> mP
            }
            val gP = when {
                !hasValidGbl -> mP
                gMap.isNotEmpty() -> gMap[sp] ?: 0.0
                else -> gblField[sp] ?: 0.0
            }
            val cP = when {
                !hasValidCrowd -> mP
                cMap.isNotEmpty() -> cMap[sp] ?: 0.0
                else -> crowdField[sp] ?: 0.0
            }
            val v = wHist * hP + wStd * sP + wGblLog * gP + wCrowd * cP + wMeta * mP
            if (v > 0.0) {
                out[sp] = v
                total += v
            }
        }
        val denom = if (total > 0.0) total else 1.0
        return out.mapValues { it.value / denom }
    }

    val leadWeights = blendRoleMap(pSynL, histLead, sumHL, stdLead, sumSL, gblLead, crowdLead)
    val swapWeights = blendRoleMap(pSynS, histSwap, sumHS, stdSwap, sumSS, gblSwap, crowdSwap)
    val closerWeights = blendRoleMap(pSynC, histCloser, sumHC, stdCloser, sumSC, gblCloser, crowdCloser)
    val fieldWeights = blendRoleMap(pSynF, histField, sumHF, stdField, sumSF, gblField, crowdField)

    val sortedField = fieldWeights.entries.sortedByDescending { it.value }.map { it.key }
    val top50Threats = sortedField.take(50).ifEmpty { top100Species.take(50) }
    val top25Threats = top50Threats.take(25).ifEmpty { top100Species.take(25) }
    val refOpps = top25Threats.take(12).ifEmpty { top100Species.take(12) }

    val top50MetaList = top50Threats.mapIndexed { i, name ->
        val pct = ((fieldWeights[name] ?: 0.0) * 1000.0).roundToInt() / 10.0
        val cand = candidateByName[name.lowercase()]
        var sumBr = 0.0
        var wSum = 0.0
        for (opp in refOpps) {
            if (opp.equals(name, ignoreCase = true)) continue
            val w = fieldWeights[opp] ?: 0.04
            val b11 = calculateMatchupRatingStatic(
                name, opp, 1, 1, normLeague,
                cand?.fastMove, cand?.chargedMove1, cand?.chargedMove2,
                cand?.cp, cand?.ivs, cand?.plusMoveLevel,
                myIsBestBuddy = cand?.isBestBuddy == true
            ).toDouble()
            sumBr += w * b11
            wSum += w
        }
        val rawAvgBr = if (wSum > 0.0) sumBr / wSum else (542.0 - i * 1.1)
        val rankPrior = 548.0 - i * 1.05
        val metaBr = (0.60 * rawAvgBr + 0.40 * rankPrior).roundToInt().coerceIn(420, 650)
        SilphScopeTopMetaEntry(rank = i + 1, name = name, weightPct = pct, metaBr = metaBr)
    }
    val top25MetaList = top50MetaList.take(25)

    val pvPct = (wMeta * 100.0).roundToInt()
    val gblPct = (wGblLog * 100.0).roundToInt()
    val crowdPct = (wCrowd * 100.0).roundToInt()

    return RoleWeightedTop100MetaDist(
        leadWeights = leadWeights,
        swapWeights = swapWeights,
        closerWeights = closerWeights,
        fieldWeights = fieldWeights,
        top25Threats = top25Threats,
        top25MetaList = top25MetaList,
        top50Threats = top50Threats,
        top50MetaList = top50MetaList,
        top100Species = top100Species,
        wHistPct = (wHist * 100.0).roundToInt(),
        wMetaPct = ((wMeta + wCrowd + wGblLog) * 100.0).roundToInt(),
        seasonMatchCount = nMatches,
        wCrowdPct = crowdPct,
        crowdMatchCount = if (hasValidCrowd) (effCrowd?.totalRows ?: 0) else 0,
        crowdTargetElo = effCrowd?.eloBucket,
        wGblLogPct = gblPct,
        gblLogSampleCount = if (hasValidGbl) (gblBlend?.effectiveSampleSize ?: 0) else 0,
        gblLogEloRangeLabel = if (hasValidGbl) gblBlend?.eloRangeLabel else null,
        wPvPokePct = pvPct
    )
}

/**
 * Generates the Best 5 ABB and Best 5 ABC Anti-Meta team options for the selected league
 * that MUST include the 0, 1, or 2 user-selected featured Pokémon (or rank-range queries
 * such as `200-`, `-10`, `100-200`), building around performance against the Top-100
 * role-weighted synthetic meta blended with season logs, auditing Beats X/25 Top Meta
 * (plus Key Wins, Key Threats & Core Breakers with per-slot BRs in parentheses), and
 * simulating alternate Fast + Charged movesets for all 3 team members on top candidate lineups.
 */
internal fun OverlayService.Companion.generateAntiMetaTeamOptionsStatic(
    league: String,
    featuredPokemonNames: List<String>,
    seasonLogs: List<Pair<Long, List<String>>> = emptyList(),
    maxTeamsPerArchetype: Int = 5,
    allowAltMovesets: Boolean = true,
    seasonSyncLogs: List<SyncBattleLogRecord> = emptyList(),
    crowdSnapshot: CrowdEloMetaSnapshot? = null,
    prefsForCrowd: SharedPreferences? = null,
    useRaidHundoMegaIv: Boolean = false,
    builtRosterOverride: List<BuiltPokemonEntry>? = null,
    onProgress: ((OverlayService.Companion.AntiMetaProgressUpdate) -> Unit)? = null,
    isCancelled: (() -> Boolean)? = null,
    cupIndex: Int = 0,
    totalCups: Int = 1
): AntiMetaTeamBuilderResult {
    val t0 = System.currentTimeMillis()
    val normLeague = normalizeLeagueKeyStatic(league)
    val safeTotalCups = max(1, totalCups)
    val safeCupIndex = cupIndex.coerceIn(0, safeTotalCups - 1)
    fun checkCancelled() {
        if (isCancelled?.invoke() == true) {
            throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
        }
    }
    var lastProgressEmitMs = 0L
    var lastEmittedPassIdx = -1
    fun emitProgress(
        passIndex: Int,
        totalPasses: Int,
        passTitle: String,
        detail: String,
        cupFraction: Double,
        force: Boolean = false
    ) {
        val cb = onProgress ?: return
        val now = System.currentTimeMillis()
        if (!force && passIndex == lastEmittedPassIdx && now - lastProgressEmitMs < 120L) {
            return
        }
        lastProgressEmitMs = now
        lastEmittedPassIdx = passIndex
        val clampedFrac = cupFraction.coerceIn(0.0, 1.0)
        val overallPct = (((safeCupIndex + clampedFrac) / safeTotalCups.toDouble()) * 100.0)
            .roundToInt()
            .coerceIn(0, 100)
        cb(
            OverlayService.Companion.AntiMetaProgressUpdate(
                cupIndex = safeCupIndex,
                totalCups = safeTotalCups,
                league = normLeague,
                passIndex = passIndex,
                totalPasses = totalPasses,
                passTitle = passTitle,
                detail = detail,
                overallPct = overallPct
            )
        )
    }
    checkCancelled()
    val allowMega = isMegaAllowedInLeagueStatic(normLeague)
    val cpCap = getLeagueCpCapStatic(normLeague)
    val isGreat = cpCap <= 1500
    val isUltra = cpCap == 2500

    emitProgress(
        passIndex = 1,
        totalPasses = 6,
        passTitle = "Meta Matrix & Opponent Profiles",
        detail = "Loading 4-tier role-weighted meta & opponent move profiles...",
        cupFraction = 0.01,
        force = true
    )

    val effCrowd = crowdSnapshot ?: loadCrowdEloMetaForLeagueStatic(prefsForCrowd, normLeague, activeCurrentUserElo)
    val effSyncLogs = if (seasonSyncLogs.isNotEmpty()) {
        seasonSyncLogs
    } else if (prefsForCrowd != null) {
        loadSeasonSyncLogsForLeagueStatic(prefsForCrowd, Gson(), normLeague, isShow6 = false, empiricalLimit = null)
    } else {
        emptyList()
    }
    val roleMeta = computeRoleWeightedTop100MetaStatic(normLeague, seasonLogs, effCrowd)
    val extendedRankedPool = getTop100MetaCandidatesForLeagueStatic(normLeague, 360)
    val rankByNameLower = HashMap<String, Int>(extendedRankedPool.size)
    extendedRankedPool.forEachIndexed { index, member ->
        rankByNameLower.putIfAbsent(member.name.lowercase(), index + 1)
    }
    val topMetaPool = extendedRankedPool.take(60)
    val top25MetaThreats = roleMeta.top25Threats
    val top50SeenPre = HashSet<String>(64)
    val top50MetaThreats = roleMeta.top50Threats.mapNotNull { t ->
        val c = canonicalizeMetaPokemonNameStatic(t, normLeague).ifBlank { t }
        if (c.isNotEmpty() && top50SeenPre.add(c.lowercase())) c else null
    }
    val targetAuditTotal = top50MetaThreats.size.takeIf { it > 0 } ?: 50

    fun isMegaOrPrimal(name: String, speciesId: String = ""): Boolean {
        return isMegaOrPrimalSpeciesStatic(name) || isMegaOrPrimalSpeciesStatic(speciesId)
    }

    fun buildMemberFromName(rawName: String): TeamMember? {
        val trimmed = rawName.trim()
        if (trimmed.isEmpty()) return null
        val resolved = resolveRecommendedMovesForSpecies(trimmed, normLeague) ?: return null
        if (!allowMega && isMegaOrPrimal(resolved.name, resolved.speciesId)) return null
        val scaled = resolved
        val finalDisplayName = if (trimmed.startsWith("Shadow ", ignoreCase = true) && !scaled.name.startsWith("Shadow ", ignoreCase = true)) {
            "Shadow ${scaled.name}"
        } else {
            scaled.name
        }
        val ivDefault = when {
            isGreat -> scaled.defaultIvsGl
            isUltra -> scaled.defaultIvsUl
            else -> "15/15/15"
        }
        return TeamMember(
            name = finalDisplayName,
            cp = scaled.defaultCp,
            fastMove = scaled.defaultFastMove,
            chargedMove1 = scaled.chargedMove1,
            chargedMove2 = scaled.chargedMove2,
            ivs = ivDefault
        )
    }

    data class ResolvedFeaturedSlotConstraint(
        val isRange: Boolean,
        val displayLabel: String,
        val fixedMember: TeamMember? = null,
        val rangeSpec: FeaturedRankRangeSpec? = null,
        val rangePool: List<TeamMember> = emptyList()
    )

    val slotConstraints = ArrayList<ResolvedFeaturedSlotConstraint>(2)
    val featuredBaseSet = HashSet<String>()
    var featuredHasMega = false

    for (raw in featuredPokemonNames.take(2)) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) continue
        val parsedRange = parseFeaturedRankRangeQueryStatic(trimmed)
        if (parsedRange != null) {
            val minIdx = (parsedRange.minRank - 1).coerceAtLeast(0)
            val maxIdx = min(extendedRankedPool.size - 1, parsedRange.maxRank - 1)
            val subList = if (minIdx <= maxIdx && extendedRankedPool.isNotEmpty()) {
                extendedRankedPool.subList(minIdx, maxIdx + 1)
            } else {
                extendedRankedPool.takeLast(min(20, extendedRankedPool.size))
            }
            val pickedRangeMembers = subList.take(18)
            if (pickedRangeMembers.isNotEmpty()) {
                slotConstraints.add(
                    ResolvedFeaturedSlotConstraint(
                        isRange = true,
                        displayLabel = parsedRange.label,
                        rangeSpec = parsedRange,
                        rangePool = pickedRangeMembers
                    )
                )
            }
            continue
        }

        val member = buildMemberFromName(trimmed) ?: continue
        val baseSp = FormResolver.extractBaseSpecies(member.name).lowercase()
        if (!featuredBaseSet.add(baseSp)) continue
        val memberIsMega = isMegaOrPrimal(member.name)
        if (memberIsMega && featuredHasMega) {
            featuredBaseSet.remove(baseSp)
            continue
        }
        if (memberIsMega) featuredHasMega = true
        slotConstraints.add(
            ResolvedFeaturedSlotConstraint(
                isRange = false,
                displayLabel = member.name,
                fixedMember = member
            )
        )
    }

    val resolvedFeatured = slotConstraints.mapNotNull { it.fixedMember }
    val rangeCandidates = slotConstraints.flatMap { it.rangePool }
    val usesTempoPipeline = slotConstraints.none { it.isRange }
    val totalPassesForRun = if (usesTempoPipeline) 6 else 3
    val pass1EndFrac = if (usesTempoPipeline) 0.18 else 0.45
    val pass2EndFrac = if (usesTempoPipeline) 0.24 else 0.70

    val candidatePool = ArrayList<TeamMember>(84)
    val seenNames = HashSet<String>()
    for (c in (resolvedFeatured + rangeCandidates + topMetaPool)) {
        val k = c.name.lowercase()
        if (seenNames.add(k)) {
            candidatePool.add(c)
        }
    }

    val allOpps = (roleMeta.leadWeights.keys + roleMeta.fieldWeights.keys + top50MetaThreats).distinct()
    val oppMovesetProfiles = HashMap<String, BlendedSpeciesMovesetProfile>(allOpps.size)
    for (opp in allOpps) {
        checkCancelled()
        oppMovesetProfiles[opp] = resolveBlendedSpeciesMovesetStatic(
            oppName = opp,
            league = normLeague,
            seasonSyncLogs = effSyncLogs,
            crowdSnapshot = effCrowd,
            prefs = prefsForCrowd,
            userElo = activeCurrentUserElo
        )
    }

    data class CandidateSlotEval(
        val member: TeamMember,
        val baseSpecies: String,
        val isMega: Boolean,
        val weaknesses: List<String>,
        val doubleWeaknesses: List<String>,
        val resistances: List<String>,
        val leadBr: Int,
        val swapBr: Int,
        val closerBr: Int,
        val leadByOpp: Map<String, Double>,
        val swapByOpp: Map<String, Double>,
        val closerByOpp: Map<String, Double>
    )

    fun evaluateCandidateAgainstRoleMeta(
        cand: TeamMember,
        baseSpecies: String,
        isMega: Boolean,
        weaknesses: List<String>,
        doubleWeaknesses: List<String>,
        resistances: List<String>
    ): CandidateSlotEval {
        val leadByOpp = HashMap<String, Double>(allOpps.size)
        val swapByOpp = HashMap<String, Double>(allOpps.size)
        val closerByOpp = HashMap<String, Double>(allOpps.size)

        for (opp in allOpps) {
            val prof = oppMovesetProfiles[opp]
            val pFast = prof?.primaryFastMove?.takeIf { it.isNotBlank() }
            val pC1 = prof?.primaryCharged1?.takeIf { it.isNotBlank() }
            val pC2 = prof?.primaryCharged2?.takeIf { it.isNotBlank() }
            val altShare = prof?.altComboShare?.coerceIn(0.0, 0.45) ?: 0.0
            val aFast = prof?.altComboFastMove?.takeIf { it.isNotBlank() } ?: pFast
            val aC1 = prof?.altComboCharged1?.takeIf { it.isNotBlank() } ?: pC1
            val aC2 = prof?.altComboCharged2?.takeIf { it.isNotBlank() } ?: pC2
            val hasAltCombo = prof != null && altShare >= 0.16 && (
                !aFast.equals(pFast, ignoreCase = true) ||
                    !aC1.equals(pC1, ignoreCase = true) ||
                    !aC2.equals(pC2, ignoreCase = true)
                )

            fun blendedOppRating(sUser: Int, sOpp: Int): Double {
                val primary = calculateMatchupRatingStatic(
                    cand.name, opp, sUser, sOpp, normLeague,
                    cand.fastMove, cand.chargedMove1, cand.chargedMove2, cand.cp, cand.ivs,
                    cand.plusMoveLevel, myIsBestBuddy = cand.isBestBuddy == true,
                    oppFastMove = pFast, oppCharged1 = pC1, oppCharged2 = pC2
                ).toDouble()
                if (!hasAltCombo) return primary
                val alt = calculateMatchupRatingStatic(
                    cand.name, opp, sUser, sOpp, normLeague,
                    cand.fastMove, cand.chargedMove1, cand.chargedMove2, cand.cp, cand.ivs,
                    cand.plusMoveLevel, myIsBestBuddy = cand.isBestBuddy == true,
                    oppFastMove = aFast, oppCharged1 = aC1, oppCharged2 = aC2
                ).toDouble()
                return (1.0 - altShare) * primary + altShare * alt
            }

            val (lBr, sBr, cBr) = computeWeightedRoleBrTripletStatic(
                blendedOppRating(0, 0),
                blendedOppRating(0, 1),
                blendedOppRating(1, 0),
                blendedOppRating(1, 1),
                blendedOppRating(1, 2),
                blendedOppRating(2, 1),
                blendedOppRating(2, 2)
            )
            leadByOpp[opp] = lBr
            swapByOpp[opp] = sBr
            closerByOpp[opp] = cBr
        }

        var leadSum = 0.0
        for ((oppName, prob) in roleMeta.leadWeights) {
            if (prob > 0.0) leadSum += prob * (leadByOpp[oppName] ?: 500.0)
        }
        var swapMean = 0.0
        for ((oppName, prob) in roleMeta.swapWeights) {
            if (prob > 0.0) swapMean += prob * (swapByOpp[oppName] ?: 500.0)
        }
        var swapVar = 0.0
        for ((oppName, prob) in roleMeta.swapWeights) {
            if (prob > 0.0) {
                val d = (swapByOpp[oppName] ?: swapMean) - swapMean
                swapVar += prob * d * d
            }
        }
        val swapSigma = kotlin.math.sqrt(max(0.0, swapVar))
        val safeSwapVal = (swapMean - 0.35 * swapSigma).roundToInt().coerceIn(150, 850)

        var closerSum = 0.0
        for ((oppName, prob) in roleMeta.closerWeights) {
            if (prob > 0.0) closerSum += prob * (closerByOpp[oppName] ?: 500.0)
        }

        return CandidateSlotEval(
            member = cand,
            baseSpecies = baseSpecies,
            isMega = isMega,
            weaknesses = weaknesses,
            doubleWeaknesses = doubleWeaknesses,
            resistances = resistances,
            leadBr = leadSum.roundToInt().coerceIn(150, 850),
            swapBr = safeSwapVal,
            closerBr = closerSum.roundToInt().coerceIn(150, 850),
            leadByOpp = leadByOpp,
            swapByOpp = swapByOpp,
            closerByOpp = closerByOpp
        )
    }

    val slotEvalCache = HashMap<String, CandidateSlotEval>(candidatePool.size)
    val totalCandPool = max(1, candidatePool.size)
    emitProgress(
        passIndex = 1,
        totalPasses = totalPassesForRun,
        passTitle = "Meta Matrix & Opponent Profiles",
        detail = "Evaluating 0/$totalCandPool candidates vs ${allOpps.size} meta threats...",
        cupFraction = 0.02,
        force = true
    )

    for ((candIdx, cand) in candidatePool.withIndex()) {
        checkCancelled()
        val key = cand.name.lowercase()
        val baseSpecies = FormResolver.extractBaseSpecies(cand.name).lowercase()
        val meta = resolveRecommendedMovesForSpecies(cand.name, normLeague)
        val types = meta?.types?.map { it.lowercase() }?.ifEmpty { listOf("normal") } ?: listOf("normal")

        val weaknesses = ArrayList<String>()
        val doubleWeaknesses = ArrayList<String>()
        val resistances = ArrayList<String>()
        for (atkType in ALL_18_TYPES) {
            val m = getTypeEffectivenessStatic(atkType, types)
            if (m > 1.9) {
                weaknesses.add(atkType)
                doubleWeaknesses.add(atkType)
            } else if (m > 1.05) {
                weaknesses.add(atkType)
            } else if (m < 0.95) {
                resistances.add(atkType)
            }
        }

        slotEvalCache[key] = evaluateCandidateAgainstRoleMeta(
            cand = cand,
            baseSpecies = baseSpecies,
            isMega = isMegaOrPrimal(cand.name),
            weaknesses = weaknesses,
            doubleWeaknesses = doubleWeaknesses,
            resistances = resistances
        )
        val frac = 0.02 + (pass1EndFrac - 0.02) * ((candIdx + 1).toDouble() / totalCandPool.toDouble())
        emitProgress(
            passIndex = 1,
            totalPasses = totalPassesForRun,
            passTitle = "Meta Matrix & Opponent Profiles",
            detail = "Evaluating ${candIdx + 1}/$totalCandPool candidates vs ${allOpps.size} meta threats",
            cupFraction = frac,
            force = (candIdx == candidatePool.lastIndex)
        )
    }

    fun buildTeamOptionFromEvals(
        m0: CandidateSlotEval,
        m1: CandidateSlotEval,
        m2: CandidateSlotEval,
        archetype: String,
        sharedWeaks: List<String>,
        idPrefix: String,
        sig: String,
        altMovesetSlots: List<AntiMetaAltMovesetInfo> = emptyList()
    ): AntiMetaTeamOption {
        var coreSum = 0.0
        for ((oppName, prob) in roleMeta.fieldWeights) {
            if (prob <= 0.0) continue
            val r0 = m0.leadByOpp[oppName] ?: 500.0
            val r1 = m1.swapByOpp[oppName] ?: 500.0
            val r2 = m2.closerByOpp[oppName] ?: 500.0
            coreSum += prob * max(r0, max(r1, r2))
        }
        val machineAggBr = coreSum.roundToInt().coerceIn(150, 850)

        val beatenTargets = ArrayList<String>()
        val coreBreakers = ArrayList<String>()
        val coreBreakerSpecies = HashSet<String>()
        val keyThreats = ArrayList<String>()
        val seenThreatLower = HashSet<String>()

        fun formatThreatWithSlotBrs(threatName: String, r0: Double, r1: Double, r2: Double): String {
            val oppBr0 = (1000.0 - r0).roundToInt().coerceIn(100, 900)
            val oppBr1 = (1000.0 - r1).roundToInt().coerceIn(100, 900)
            val oppBr2 = (1000.0 - r2).roundToInt().coerceIn(100, 900)
            return "$threatName($oppBr0/$oppBr1/$oppBr2)"
        }

        for (threat in top50MetaThreats) {
            val canonThreat = canonicalizeMetaPokemonNameStatic(threat, normLeague).ifBlank { threat }
            val tKey = canonThreat.lowercase()
            if (tKey.isEmpty() || !seenThreatLower.add(tKey)) continue
            val r0 = m0.leadByOpp[threat] ?: m0.leadByOpp[canonThreat] ?: 500.0
            val r1 = m1.swapByOpp[threat] ?: m1.swapByOpp[canonThreat] ?: 500.0
            val r2 = m2.closerByOpp[threat] ?: m2.closerByOpp[canonThreat] ?: 500.0
            val maxBr = max(r0, max(r1, r2))
            val minBackBr = min(r1, r2)
            val formattedThreat = formatThreatWithSlotBrs(canonThreat, r0, r1, r2)

            if (maxBr >= 525.0) {
                beatenTargets.add(canonThreat)
            }

            if (r0 < 495.0 && r1 < 495.0 && r2 < 495.0) {
                coreBreakers.add(formattedThreat)
                coreBreakerSpecies.add(canonThreat)
            } else if ((r0 < 475.0 && minBackBr < 485.0) || maxBr < 512.0) {
                keyThreats.add(formattedThreat)
            }
        }

        if (keyThreats.isEmpty()) {
            val sortedTough = top50MetaThreats
                .filter { it !in coreBreakerSpecies }
                .map { t ->
                    val r0 = m0.leadByOpp[t] ?: 500.0
                    val r1 = m1.swapByOpp[t] ?: 500.0
                    val r2 = m2.closerByOpp[t] ?: 500.0
                    formatThreatWithSlotBrs(t, r0, r1, r2) to (min(r0, (r1 + r2) / 2.0) + max(r0, max(r1, r2)) * 0.35)
                }
                .sortedBy { it.second }
            for ((formatted, _) in sortedTough.take(3)) {
                keyThreats.add(formatted)
            }
        }

        var unresistedTripleWeakPenalty = 0.0
        for (atkType in ALL_18_TYPES) {
            val weakCount = listOf(m0, m1, m2).count { atkType in it.weaknesses }
            val resistCount = listOf(m0, m1, m2).count { atkType in it.resistances }
            if (weakCount >= 2 && resistCount == 0) {
                unresistedTripleWeakPenalty += if (weakCount == 3) 35.0 else 14.0
            }
        }

        val duoSymmetryBonus = if (archetype == "DUO") sharedWeaks.size * 4.5 else 0.0
        val rawComposite = 0.48 * machineAggBr.toDouble() +
            0.20 * m0.leadBr.toDouble() +
            0.16 * m1.swapBr.toDouble() +
            0.16 * m2.closerBr.toDouble() +
            beatenTargets.size * 1.65 +
            duoSymmetryBonus -
            coreBreakers.size * 7.5 -
            keyThreats.size * 1.8 -
            (if (archetype == "ABC" || archetype == "DUO") unresistedTripleWeakPenalty else 0.0)
        val compositeAntiMetaScore = (rawComposite * 10.0).roundToInt() / 10.0

        val winsPreview = beatenTargets.take(5).joinToString(", ").ifEmpty { "Broad neutral coverage" }
        val threatsPreview = keyThreats.take(4).joinToString(", ").ifEmpty { "None prominent" }
        val breakersPreview = if (coreBreakers.isNotEmpty()) {
            coreBreakers.take(4).joinToString(", ")
        } else {
            "None (0 hard core breakers in Top 50)"
        }
        val altNotes = altMovesetSlots
            .filter { it.isAltMoveset }
            .map {
            val plusMove = resolveMegaPlusMoveStatic(it.pokemonName, league)
            val plusTag = if (plusMove != null) " + $plusMove [Mega4]" else ""
            "${it.pokemonName} (${it.fastMove} + ${it.chargedMove1}/${it.chargedMove2}$plusTag)"
        }
        val altSuffix = if (altNotes.isNotEmpty()) " • Alt Moveset Tech: ${altNotes.joinToString("; ")}." else ""

        val teamMembers = listOf(m0.member, m1.member, m2.member)
        val matchedFeaturedNames = ArrayList<String>()
        val matchedFeaturedRanks = LinkedHashMap<String, Int>()
        for (constraint in slotConstraints) {
            if (!constraint.isRange && constraint.fixedMember != null) {
                val fn = constraint.fixedMember.name
                if (teamMembers.any { it.name.equals(fn, ignoreCase = true) }) {
                    matchedFeaturedNames.add(fn)
                    rankByNameLower[fn.lowercase()]?.let { r -> matchedFeaturedRanks[fn] = r }
                }
            } else if (constraint.isRange && constraint.rangeSpec != null) {
                val rangeNamesLower = constraint.rangePool.map { it.name.lowercase() }.toSet()
                val matched = teamMembers.firstOrNull { it.name.lowercase() in rangeNamesLower }
                if (matched != null && matched.name !in matchedFeaturedNames) {
                    matchedFeaturedNames.add(matched.name)
                    rankByNameLower[matched.name.lowercase()]?.let { r -> matchedFeaturedRanks[matched.name] = r }
                }
            }
        }

        val synergySummary = when (archetype) {
            "ABB" -> "ABB Lineup: ${m0.member.name} (Lead A) covers backline ${sharedWeaks.joinToString("/") { it.uppercase() }} weakness for ${m1.member.name} (Bait B1) & ${m2.member.name} (Sweeper B2). Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
            "DUO" -> {
                val covStr = if (sharedWeaks.isNotEmpty()) " (${sharedWeaks.joinToString("/") { it.uppercase() }} covered)" else ""
                "Duo-Core (Yin-Yang 1⇄3): ${m0.member.name} (Core 1 Lead, ${m0.leadBr} BR) & ${m2.member.name} (Core 2 Co-Core, ${m2.closerBr} BR) mutually cover each other's weaknesses$covStr, with ${m1.member.name} (${m1.swapBr} BR) as the Safe Swap Pivot. Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
            }
            else -> "ABC Balanced Core: ${m0.member.name} Lead (${m0.leadBr} BR) + ${m1.member.name} Safe Swap (${m1.swapBr} BR) + ${m2.member.name} Closer (${m2.closerBr} BR). Beats ${beatenTargets.size}/$targetAuditTotal Top Meta. Key Wins: $winsPreview. Key Threats: $threatsPreview. Core Breakers: $breakersPreview.$altSuffix"
        }

        return AntiMetaTeamOption(
            id = "$idPrefix-$sig",
            archetype = archetype,
            rank = 0,
            league = normLeague,
            pokemon = teamMembers,
            featuredNamesIncluded = matchedFeaturedNames,
            featuredRankMap = matchedFeaturedRanks,
            leadAggBr = m0.leadBr,
            machineAggBr = machineAggBr,
            safeSwapBr = m1.swapBr,
            closerSwapBr = m2.swapBr,
            closerBr = m2.closerBr,
            sharedWeaknesses = sharedWeaks,
            compositeAntiMetaScore = compositeAntiMetaScore,
            topMetaTargetsTotal = targetAuditTotal,
            topMetaWinsCount = beatenTargets.size,
            keyMetaTargetsBeaten = beatenTargets.take(6),
            keyThreats = keyThreats.take(5),
            coreBreakers = coreBreakers.take(5),
            altMovesetSlots = altMovesetSlots,
            synergySummary = synergySummary
        )
    }

    val abbCandidates = ArrayList<AntiMetaTeamOption>()
    val abcCandidates = ArrayList<AntiMetaTeamOption>()
    val duoCandidates = ArrayList<AntiMetaTeamOption>()
    val seenTrios = HashSet<String>()
    var candidatesEvaluated = 0

    val triosToEvaluate = ArrayList<Triple<TeamMember, TeamMember, TeamMember>>()
    val topStandardPool = topMetaPool.take(40)

    fun addValidTrioIfLegal(c1: TeamMember, c2: TeamMember, c3: TeamMember) {
        val e1 = slotEvalCache[c1.name.lowercase()] ?: return
        val e2 = slotEvalCache[c2.name.lowercase()] ?: return
        val e3 = slotEvalCache[c3.name.lowercase()] ?: return
        if (e1.baseSpecies == e2.baseSpecies || e1.baseSpecies == e3.baseSpecies || e2.baseSpecies == e3.baseSpecies) return
        val megaCount = (if (e1.isMega) 1 else 0) + (if (e2.isMega) 1 else 0) + (if (e3.isMega) 1 else 0)
        if (megaCount > 1) return
        triosToEvaluate.add(Triple(c1, c2, c3))
    }

    when (slotConstraints.size) {
        2 -> {
            val poolA = if (slotConstraints[0].isRange) slotConstraints[0].rangePool.take(12) else listOfNotNull(slotConstraints[0].fixedMember)
            val poolB = if (slotConstraints[1].isRange) slotConstraints[1].rangePool.take(12) else listOfNotNull(slotConstraints[1].fixedMember)
            val thirdPool = if (slotConstraints[0].isRange && slotConstraints[1].isRange) topStandardPool.take(18) else candidatePool.take(45)
            for (f1 in poolA) {
                for (f2 in poolB) {
                    for (c3 in thirdPool) {
                        addValidTrioIfLegal(f1, f2, c3)
                    }
                }
            }
        }
        1 -> {
            val c0 = slotConstraints[0]
            val poolA = if (c0.isRange) c0.rangePool.take(14) else listOfNotNull(c0.fixedMember)
            val partnerLimit = if (c0.isRange) min(22, topStandardPool.size) else min(48, candidatePool.size)
            val partnerPool = if (c0.isRange) topStandardPool else candidatePool
            for (f1 in poolA) {
                for (i in 0 until partnerLimit) {
                    val c2 = partnerPool[i]
                    for (j in (i + 1) until partnerLimit) {
                        val c3 = partnerPool[j]
                        addValidTrioIfLegal(f1, c2, c3)
                    }
                }
            }
        }
        else -> {
            val poolLimit = min(32, candidatePool.size)
            for (i in 0 until poolLimit) {
                val c1 = candidatePool[i]
                for (j in (i + 1) until poolLimit) {
                    val c2 = candidatePool[j]
                    val maxK = if (i < 10) min(50, candidatePool.size) else poolLimit
                    for (k in (j + 1) until maxK) {
                        val c3 = candidatePool[k]
                        addValidTrioIfLegal(c1, c2, c3)
                    }
                }
            }
        }
    }

    val indexPermutations = listOf(
        Triple(0, 1, 2),
        Triple(1, 0, 2),
        Triple(2, 0, 1)
    )
    val all6Perms = listOf(
        Triple(0, 1, 2),
        Triple(0, 2, 1),
        Triple(1, 0, 2),
        Triple(1, 2, 0),
        Triple(2, 0, 1),
        Triple(2, 1, 0)
    )

    val totalTriosToEval = max(1, triosToEvaluate.size)
    emitProgress(
        passIndex = 2,
        totalPasses = totalPassesForRun,
        passTitle = "Archetype Trio Screening",
        detail = "Screening 0/${triosToEvaluate.size} trios for ABB / ABC / Duo...",
        cupFraction = pass1EndFrac,
        force = true
    )

    for ((trioIdx, trio) in triosToEvaluate.withIndex()) {
        if ((trioIdx and 255) == 0) {
            checkCancelled()
            val frac = pass1EndFrac + (pass2EndFrac - pass1EndFrac) * ((trioIdx + 1).toDouble() / totalTriosToEval.toDouble())
            emitProgress(
                passIndex = 2,
                totalPasses = totalPassesForRun,
                passTitle = "Archetype Trio Screening",
                detail = "Screening ${trioIdx + 1}/${triosToEvaluate.size} trios ($candidatesEvaluated unique)",
                cupFraction = frac
            )
        }
        val list3 = listOf(trio.first, trio.second, trio.third)
        val sig = list3.map { it.name.lowercase() }.sorted().joinToString("||")
        if (!seenTrios.add(sig)) continue
        candidatesEvaluated++

        val e0 = slotEvalCache[list3[0].name.lowercase()] ?: continue
        val e1 = slotEvalCache[list3[1].name.lowercase()] ?: continue
        val e2 = slotEvalCache[list3[2].name.lowercase()] ?: continue
        val evals = listOf(e0, e1, e2)

        var bestAbbOrder: Triple<Int, Int, Int>? = null
        var bestAbbShared: List<String> = emptyList()
        var bestAbbStructureScore = Double.NEGATIVE_INFINITY

        for ((leadIdx, bI, bJ) in indexPermutations) {
            val wI = evals[bI].weaknesses.toSet()
            val shared = evals[bJ].weaknesses.filter { it in wI }
            if (shared.isEmpty()) continue

            val hasSharedDouble = shared.any { w ->
                w in evals[bI].doubleWeaknesses || w in evals[bJ].doubleWeaknesses
            }
            val hasCritical = shared.any { it in CRITICAL_META_TYPES }
            val qualifiesOverlap = shared.size >= 2 || (shared.size >= 1 && (hasSharedDouble || hasCritical))
            if (!qualifiesOverlap) continue

            val leadResists = evals[leadIdx].resistances.toSet()
            val leadWeaks = evals[leadIdx].weaknesses.toSet()
            val resistedByLead = shared.filter { it in leadResists }
            val leadNotWeak = shared.all { it !in leadWeaks }

            if (resistedByLead.isNotEmpty() && leadNotWeak) {
                val b1First = evals[bI].swapBr >= evals[bJ].swapBr
                val ordered = if (b1First) Triple(leadIdx, bI, bJ) else Triple(leadIdx, bJ, bI)
                val sScore = resistedByLead.size * 40.0 +
                    shared.size * 25.0 +
                    evals[ordered.first].leadBr * 0.40 +
                    evals[ordered.second].swapBr * 0.35 +
                    evals[ordered.third].closerBr * 0.25
                if (sScore > bestAbbStructureScore) {
                    bestAbbStructureScore = sScore
                    bestAbbOrder = ordered
                    bestAbbShared = shared
                }
            }
        }

        var bestAbcOrder = Triple(0, 1, 2)
        var bestAbcRoleSum = Double.NEGATIVE_INFINITY
        for ((lIdx, sIdx, cIdx) in all6Perms) {
            val roleSum = 0.40 * evals[lIdx].leadBr + 0.32 * evals[sIdx].swapBr + 0.28 * evals[cIdx].closerBr
            if (roleSum > bestAbcRoleSum) {
                bestAbcRoleSum = roleSum
                bestAbcOrder = Triple(lIdx, sIdx, cIdx)
            }
        }

        // Evaluate Symmetric Yin-Yang Duo-Core (1st & 3rd cover each other's weaknesses; 2nd is Safe Swap Pivot)
        var bestDuoOrder: Triple<Int, Int, Int>? = null
        var bestDuoCovered: List<String> = emptyList()
        var bestDuoStructureScore = Double.NEGATIVE_INFINITY

        for ((pivotIdx, cI, cJ) in indexPermutations) {
            val wI = evals[cI].weaknesses.toSet()
            val wJ = evals[cJ].weaknesses.toSet()
            if (wI.intersect(wJ).isNotEmpty()) continue // Core partners cannot share an unresisted weakness
            val rI = evals[cI].resistances.toSet()
            val rJ = evals[cJ].resistances.toSet()
            val coveredByI = wJ.filter { it in rI }
            val coveredByJ = wI.filter { it in rJ }
            if (coveredByI.isNotEmpty() && coveredByJ.isNotEmpty() && (coveredByI.size + coveredByJ.size) >= 3) {
                val c1First = (evals[cI].leadBr + evals[cJ].closerBr) >= (evals[cJ].leadBr + evals[cI].closerBr)
                val ordered = if (c1First) Triple(cI, pivotIdx, cJ) else Triple(cJ, pivotIdx, cI)
                val dScore = (coveredByI.size + coveredByJ.size) * 32.0 +
                    evals[ordered.first].leadBr * 0.35 +
                    evals[ordered.second].swapBr * 0.38 +
                    evals[ordered.third].closerBr * 0.27
                if (dScore > bestDuoStructureScore) {
                    bestDuoStructureScore = dScore
                    bestDuoOrder = ordered
                    bestDuoCovered = (coveredByI + coveredByJ).distinct()
                }
            }
        }

        if (bestDuoOrder != null) {
            duoCandidates.add(
                buildTeamOptionFromEvals(
                    evals[bestDuoOrder.first],
                    evals[bestDuoOrder.second],
                    evals[bestDuoOrder.third],
                    "DUO",
                    bestDuoCovered,
                    "anti-meta-duo",
                    sig
                )
            )
        }

        if (bestAbbOrder != null) {
            abbCandidates.add(
                buildTeamOptionFromEvals(
                    evals[bestAbbOrder.first],
                    evals[bestAbbOrder.second],
                    evals[bestAbbOrder.third],
                    "ABB",
                    bestAbbShared,
                    "anti-meta-abb",
                    sig
                )
            )
        } else {
            abcCandidates.add(
                buildTeamOptionFromEvals(
                    evals[bestAbcOrder.first],
                    evals[bestAbcOrder.second],
                    evals[bestAbcOrder.third],
                    "ABC",
                    emptyList(),
                    "anti-meta-abc",
                    sig
                )
            )
        }
    }

    if (abbCandidates.size < 8 || abcCandidates.size < 8 || duoCandidates.size < 8) {
        for (trio in triosToEvaluate.take(90)) {
            val list3 = listOf(trio.first, trio.second, trio.third)
            val e0 = slotEvalCache[list3[0].name.lowercase()] ?: continue
            val e1 = slotEvalCache[list3[1].name.lowercase()] ?: continue
            val e2 = slotEvalCache[list3[2].name.lowercase()] ?: continue
            val evals = listOf(e0, e1, e2)
            val sig = list3.map { it.name.lowercase() }.sorted().joinToString("||")

            if (abbCandidates.size < 8 && abbCandidates.none { it.id.endsWith(sig) }) {
                for ((leadIdx, bI, bJ) in indexPermutations) {
                    val wI = evals[bI].weaknesses.toSet()
                    val shared = evals[bJ].weaknesses.filter { it in wI }
                    if (shared.isNotEmpty()) {
                        val ordered = if (evals[bI].swapBr >= evals[bJ].swapBr) Triple(leadIdx, bI, bJ) else Triple(leadIdx, bJ, bI)
                        abbCandidates.add(
                            buildTeamOptionFromEvals(
                                evals[ordered.first],
                                evals[ordered.second],
                                evals[ordered.third],
                                "ABB",
                                shared,
                                "anti-meta-abb-fallback",
                                sig
                            )
                        )
                        break
                    }
                }
            }

            if (duoCandidates.size < 8 && duoCandidates.none { it.id.endsWith(sig) }) {
                for ((pivotIdx, cI, cJ) in indexPermutations) {
                    val wI = evals[cI].weaknesses.toSet()
                    val wJ = evals[cJ].weaknesses.toSet()
                    val rI = evals[cI].resistances.toSet()
                    val rJ = evals[cJ].resistances.toSet()
                    val covered = (wJ.filter { it in rI } + wI.filter { it in rJ }).distinct()
                    if (covered.size >= 2 && wI.intersect(wJ).size <= 1) {
                        val ordered = if (evals[cI].leadBr >= evals[cJ].leadBr) Triple(cI, pivotIdx, cJ) else Triple(cJ, pivotIdx, cI)
                        duoCandidates.add(
                            buildTeamOptionFromEvals(
                                evals[ordered.first],
                                evals[ordered.second],
                                evals[ordered.third],
                                "DUO",
                                covered,
                                "anti-meta-duo-fallback",
                                sig
                            )
                        )
                        break
                    }
                }
            }

            if (abcCandidates.size < 8 && abcCandidates.none { it.id.endsWith(sig) }) {
                val m0 = e0
                val m1 = if (e1.swapBr >= e2.swapBr) e1 else e2
                val m2 = if (e1.swapBr >= e2.swapBr) e2 else e1
                abcCandidates.add(
                    buildTeamOptionFromEvals(m0, m1, m2, "ABC", emptyList(), "anti-meta-abc-fallback", sig)
                )
            }
        }
    }

    abbCandidates.sortByDescending { it.compositeAntiMetaScore }
    abcCandidates.sortByDescending { it.compositeAntiMetaScore }
    duoCandidates.sortByDescending { it.compositeAntiMetaScore }

    fun pickTopDiverseFinalists(list: List<AntiMetaTeamOption>, maxCount: Int): List<AntiMetaTeamOption> {
        val picked = ArrayList<AntiMetaTeamOption>(maxCount)
        val memberUsage = HashMap<String, Int>()
        val nonFeaturedLimit = if (slotConstraints.size == 2 && slotConstraints.none { it.isRange }) maxCount else 2

        for (item in list) {
            if (picked.size >= maxCount) break
            val nonFeaturedNames = item.pokemon
                .map { it.name.lowercase() }
                .filter { n -> resolvedFeatured.none { f -> f.name.equals(n, ignoreCase = true) } }
            val overused = nonFeaturedNames.any { n -> (memberUsage[n] ?: 0) >= nonFeaturedLimit }
            if (overused && list.size - picked.size > maxCount) continue
            for (n in nonFeaturedNames) {
                memberUsage[n] = (memberUsage[n] ?: 0) + 1
            }
            picked.add(item)
        }

        if (picked.size < maxCount) {
            for (item in list) {
                if (picked.size >= maxCount) break
                if (picked.any { it.id == item.id }) continue
                picked.add(item)
            }
        }
        return picked
    }

    // Stage 2: 3-Slot Alternate Moveset Simulation & Optimizer on top finalists
    var movesetCombosSimulated = 0
    val movesetVariantCache = HashMap<String, CandidateSlotEval>()

    fun getOrComputeMovesetVariantEval(
        baseEval: CandidateSlotEval,
        fMove: String,
        c1Move: String,
        c2Move: String
    ): CandidateSlotEval {
        val cPairKey = listOf(c1Move.lowercase(), c2Move.lowercase()).sorted().joinToString("+")
        val stdPairKey = listOf(
            baseEval.member.chargedMove1.lowercase(),
            baseEval.member.chargedMove2.lowercase()
        ).sorted().joinToString("+")
        if (fMove.equals(baseEval.member.fastMove, ignoreCase = true) && cPairKey == stdPairKey) {
            return baseEval
        }
        val cacheKey = "${baseEval.member.name.lowercase()}|${fMove.lowercase()}|$cPairKey"
        movesetVariantCache[cacheKey]?.let { return it }

        movesetCombosSimulated++
        val variantMember = baseEval.member.copy(
            fastMove = fMove,
            chargedMove1 = c1Move,
            chargedMove2 = c2Move
        )
        val computed = evaluateCandidateAgainstRoleMeta(
            cand = variantMember,
            baseSpecies = baseEval.baseSpecies,
            isMega = baseEval.isMega,
            weaknesses = baseEval.weaknesses,
            doubleWeaknesses = baseEval.doubleWeaknesses,
            resistances = baseEval.resistances
        )
        movesetVariantCache[cacheKey] = computed
        return computed
    }

    fun optimizeTeamOptionMovesets(option: AntiMetaTeamOption): AntiMetaTeamOption {
        val p0 = option.pokemon.getOrNull(0) ?: return option
        val p1 = option.pokemon.getOrNull(1) ?: return option
        val p2 = option.pokemon.getOrNull(2) ?: return option
        val b0 = slotEvalCache[p0.name.lowercase()]?.takeIf { it.member.name.equals(p0.name, ignoreCase = true) } ?: return option
        val b1 = slotEvalCache[p1.name.lowercase()]?.takeIf { it.member.name.equals(p1.name, ignoreCase = true) } ?: return option
        val b2 = slotEvalCache[p2.name.lowercase()]?.takeIf { it.member.name.equals(p2.name, ignoreCase = true) } ?: return option
        val baseEvals = listOf(b0, b1, b2)
        val curEvals = mutableListOf(b0, b1, b2)
        val roleLabels = when (option.archetype) {
            "ABB" -> listOf("Lead (A)", "Bait Swap (B1)", "Sweeper (B2)")
            "DUO" -> listOf("Lead (Core 1)", "Pivot (Swap)", "Co-Core (Core 2)")
            else -> listOf("Lead", "Safe Swap", "Closer")
        }

        for (slotIdx in 0..2) {
            val stdEval = baseEvals[slotIdx]
            val (rawFast, rawCharged) = getAvailableMovePoolForSpeciesStatic(stdEval.member.name, normLeague)
            val fastPool = rawFast
                .filter { it.isNotBlank() && !it.equals("Struggle", ignoreCase = true) }
                .distinctBy { it.lowercase() }
                .take(3)
                .ifEmpty { listOf(stdEval.member.fastMove) }
            val rawChargedDistinct = rawCharged
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .distinctBy { it.lowercase() }
            val stdTypes = resolveRecommendedMovesForSpecies(stdEval.member.name, normLeague)?.types ?: emptyList()
            val stdChargedPair = listOf(stdEval.member.chargedMove1, stdEval.member.chargedMove2)
            val chargedPool = rawChargedDistinct
                .filter {
                    !isPoolDominatedOrIllegalAltChargedMoveStatic(
                        moveName = it,
                        poolMoveNames = rawChargedDistinct,
                        recommendedMoveNames = stdChargedPair,
                        speciesTypes = stdTypes,
                        cpCap = cpCap
                    )
                }
                .take(5)
                .ifEmpty { stdChargedPair.filter { it.isNotBlank() }.distinctBy { it.lowercase() } }

            val rawChargedPairs = ArrayList<Pair<String, String>>()
            if (chargedPool.size <= 1) {
                val only = chargedPool.firstOrNull() ?: stdEval.member.chargedMove1
                rawChargedPairs.add(only to only)
            } else {
                for (i in 0 until chargedPool.size) {
                    for (j in (i + 1) until chargedPool.size) {
                        rawChargedPairs.add(chargedPool[i] to chargedPool[j])
                    }
                }
            }
            val nonDomPairs = rawChargedPairs.filterNot { (c1, c2) ->
                isDominatedSameTypeChargedPairStatic(c1, c2, stdTypes)
            }
            val chargedPairs = if (nonDomPairs.isNotEmpty()) nonDomPairs else rawChargedPairs
            val hasDualTypeOption = chargedPairs.any { (c1, c2) ->
                val t1 = resolveChargedMoveStatsStatic(c1, stdTypes.firstOrNull() ?: "normal").type
                val t2 = resolveChargedMoveStatsStatic(c2, stdTypes.firstOrNull() ?: "normal").type
                !t1.equals(t2, ignoreCase = true)
            }

            var bestSlotEval = curEvals[slotIdx]
            val baselineTeam = buildTeamOptionFromEvals(
                curEvals[0],
                curEvals[1],
                curEvals[2],
                option.archetype,
                option.sharedWeaknesses,
                option.id,
                "opt"
            )
            var bestScore = baselineTeam.compositeAntiMetaScore
            val stdLow1 = stdEval.member.chargedMove1.lowercase()
            val stdLow2 = stdEval.member.chargedMove2.lowercase()

            for (fMove in fastPool) {
                val fastChanged = !fMove.equals(stdEval.member.fastMove, ignoreCase = true)
                for ((c1, c2) in chargedPairs) {
                    val c1InStd = c1.lowercase() == stdLow1 || c1.lowercase() == stdLow2
                    val c2InStd = c2.lowercase() == stdLow1 || c2.lowercase() == stdLow2
                    val chargedDiffCount = (if (c1InStd) 0 else 1) + (if (c2InStd) 0 else 1)
                    if (fastChanged && chargedDiffCount > 0) continue
                    if (chargedDiffCount > 1) continue

                    val candEval = getOrComputeMovesetVariantEval(stdEval, fMove, c1, c2)
                    if (candEval === stdEval) continue

                    val t0Eval = if (slotIdx == 0) candEval else curEvals[0]
                    val t1Eval = if (slotIdx == 1) candEval else curEvals[1]
                    val t2Eval = if (slotIdx == 2) candEval else curEvals[2]
                    val trialTeam = buildTeamOptionFromEvals(
                        t0Eval,
                        t1Eval,
                        t2Eval,
                        option.archetype,
                        option.sharedWeaknesses,
                        option.id,
                        "opt"
                    )
                    val c1S = resolveChargedMoveStatsStatic(c1, stdTypes.firstOrNull() ?: "normal")
                    val c2S = resolveChargedMoveStatsStatic(c2, stdTypes.firstOrNull() ?: "normal")
                    val isSameTypePair = !c1.equals(c2, ignoreCase = true) && c1S.type.equals(c2S.type, ignoreCase = true)
                    val roleAdj = if (isSameTypePair && slotIdx == 1 && hasDualTypeOption) -1.2 else 0.0
                    val effectiveTrialScore = trialTeam.compositeAntiMetaScore + roleAdj
                    if (effectiveTrialScore > bestScore + 6.0) {
                        bestScore = effectiveTrialScore
                        bestSlotEval = candEval
                    }
                }
            }
            curEvals[slotIdx] = bestSlotEval
        }

        val baseTeam = buildTeamOptionFromEvals(
            baseEvals[0],
            baseEvals[1],
            baseEvals[2],
            option.archetype,
            option.sharedWeaknesses,
            option.id,
            "base"
        )

        val altSlots = (0..2).map { sIdx ->
            val stdM = baseEvals[sIdx].member
            val optM = curEvals[sIdx].member
            val stdPair = listOf(stdM.chargedMove1.lowercase(), stdM.chargedMove2.lowercase()).sorted().joinToString("+")
            val optPair = listOf(optM.chargedMove1.lowercase(), optM.chargedMove2.lowercase()).sorted().joinToString("+")
            val isAlt = !stdM.fastMove.equals(optM.fastMove, ignoreCase = true) || stdPair != optPair
            val stdRoleBr = when (sIdx) {
                0 -> baseEvals[0].leadBr
                1 -> baseEvals[1].swapBr
                else -> baseEvals[2].closerBr
            }
            val optRoleBr = when (sIdx) {
                0 -> curEvals[0].leadBr
                1 -> curEvals[1].swapBr
                else -> curEvals[2].closerBr
            }
            AntiMetaAltMovesetInfo(
                slotIndex = sIdx,
                roleLabel = roleLabels[sIdx],
                pokemonName = optM.name,
                isAltMoveset = isAlt,
                standardFastMove = stdM.fastMove,
                standardCharged1 = stdM.chargedMove1,
                standardCharged2 = stdM.chargedMove2,
                fastMove = optM.fastMove,
                chargedMove1 = optM.chargedMove1,
                chargedMove2 = optM.chargedMove2,
                roleBrDelta = optRoleBr - stdRoleBr,
                coreBrDelta = 0
            )
        }

        val finalTeam = buildTeamOptionFromEvals(
            curEvals[0],
            curEvals[1],
            curEvals[2],
            option.archetype,
            option.sharedWeaknesses,
            option.id,
            "final",
            altSlots
        )
        val coreDelta = finalTeam.machineAggBr - baseTeam.machineAggBr
        val enrichedAltSlots = altSlots.map { a ->
            if (a.isAltMoveset) a.copy(coreBrDelta = coreDelta) else a
        }
        return if (allowAltMovesets) {
            finalTeam.copy(
                id = option.id,
                altMovesetSlots = enrichedAltSlots
            )
        } else {
            // Free / Supporter Tier: Keep standard PvPoke movesets on the team, but attach enrichedAltSlots so the UI can show a teaser badge (+XX BR gain available in Legend Pro!)
            baseTeam.copy(
                id = option.id,
                altMovesetSlots = enrichedAltSlots
            )
        }
    }

    fun buildCuratedTempoTeamsKt(): Triple<List<AntiMetaTeamOption>, List<AntiMetaTeamOption>, List<AntiMetaTeamOption>>? {
        if (slotConstraints.any { it.isRange }) return null
        return try {
            val seenSeed = HashSet<String>()
            val seededMetaNames = ArrayList<String>(80)
            for (nm in top50MetaThreats + extendedRankedPool.take(85).map { it.name }) {
                if (seenSeed.add(nm.lowercase())) {
                    seededMetaNames.add(nm)
                    if (seededMetaNames.size >= 80) break
                }
            }
            val metaTargets = seededMetaNames.mapIndexed { idx, name ->
                val fw = roleMeta.fieldWeights[name] ?: (1.0 / max(1, seededMetaNames.size))
                TempoSynthesisEngine.MetaTargetWeight(
                    name = name,
                    weight = fw,
                    roleLeadWeight = roleMeta.leadWeights[name] ?: fw,
                    roleSwapWeight = roleMeta.swapWeights[name] ?: fw,
                    roleCloserWeight = roleMeta.closerWeights[name] ?: fw,
                    rank = idx + 1
                )
            }
            val coach = getActiveCoachModelStatic()
            val spW = coach.oppShieldPolicy.weights
            val coachLgKey = when {
                cpCap >= 10000 -> "MASTER LEAGUE"
                cpCap == 2500 -> "ULTRA LEAGUE"
                cpCap <= 500 -> "LITTLE LEAGUE"
                else -> "GREAT LEAGUE"
            }
            val coachBackPriors = coach.backlineCoOccurrence[normLeague.uppercase()]
                ?: coach.backlineCoOccurrence[coachLgKey]
            val priors = TempoTurnSimEngine.CoachOpponentPriors(
                pOppShieldNuke = (coach.oppShieldPolicy.shieldRatePct / 55.0).coerceIn(0.15, 0.95),
                pOppShieldBait = coach.oppStrategyProfile.baitRateWithShields.coerceIn(0.10, 0.90),
                maxBaitRisk = 0.50,
                shieldBias = coach.oppShieldPolicy.bias,
                wDmgFracHp = spW.dmgFracOfHp,
                wRawDmgFrac = spW.rawDmgFrac,
                wIsLethal = spW.isLethal,
                wHas2Shields = spW.has2Shields,
                wIsBait = spW.isBaitMove,
                wOppEnergyReady = spW.oppEnergyReady,
                baitRateWithShields = coach.oppStrategyProfile.baitRateWithShields,
                nukeRateNoShields = coach.oppStrategyProfile.nukeRateNoShields,
                counterSwapBrDropMedian = coach.oppStrategyProfile.counterSwapBrDropMedian,
                oppCatchAttemptRate = coach.oppStrategyProfile.oppCatchAttemptRate,
                oppOptimalTimingRate = coach.oppStrategyProfile.oppOptimalTimingRate,
                minimaxRationalityAlpha = coach.oppStrategyProfile.minimaxRationalityAlpha,
                activeUserElo = activeCurrentUserElo ?: 2200,
                abbLeadStayMinBr = coach.tacticalCoach.abbLeadStayMinBr,
                abbBaitMinBr = coach.tacticalCoach.abbBaitMinBr,
                abcLeadStayMinBr = coach.tacticalCoach.abcLeadStayMinBr,
                abcSoftLoseMinBr = coach.tacticalCoach.abcSoftLoseMinBr,
                duoLeadStayMinBr = coach.tacticalCoach.duoLeadStayMinBr,
                duoSoftLoseMinBr = coach.tacticalCoach.duoSoftLoseMinBr,
                counterSwapGainThreshold = coach.tacticalCoach.counterSwapGainThreshold
            )
            val fixedNames = slotConstraints.mapNotNull { it.fixedMember?.name }
            val effBuiltRoster = builtRosterOverride ?: loadBuiltPokemonRosterStatic(prefsForCrowd)
            emitProgress(
                passIndex = 3,
                totalPasses = 6,
                passTitle = "Tempo Candidate Pool & Alt Movesets",
                detail = "Building tempo-weighted candidate pool & alt movesets...",
                cupFraction = 0.24,
                force = true
            )
            val s1 = TempoSynthesisEngine.synthesizeStage1Shortlists(
                TempoSynthesisEngine.Stage1SynthesisInput(
                    league = normLeague,
                    isProOrVip = allowAltMovesets,
                    useRaidHundoMegaIv = useRaidHundoMegaIv,
                    featuredPokemon = fixedNames,
                    metaTargets = metaTargets,
                    battleLogs = effSyncLogs,
                    activeUserElo = activeCurrentUserElo ?: 2200,
                    archetypes = listOf("ABC", "ABB", "DUO"),
                    candidatePoolLimit = 96,
                    shortlistPerSlot = 12,
                    prefs = prefsForCrowd,
                    builtRoster = effBuiltRoster,
                    coachBacklinePriors = coachBackPriors,
                    onProgress = { subPhase, cur, tot, detail ->
                        val denom = max(1, tot).toDouble()
                        val ratio = (cur.toDouble() / denom).coerceIn(0.0, 1.0)
                        if (subPhase == "pool") {
                            emitProgress(
                                passIndex = 3,
                                totalPasses = 6,
                                passTitle = "Tempo Candidate Pool & Alt Movesets",
                                detail = detail,
                                cupFraction = 0.24 + (0.56 - 0.24) * ratio,
                                force = (cur == 0 || cur >= tot)
                            )
                        } else {
                            emitProgress(
                                passIndex = 4,
                                totalPasses = 6,
                                passTitle = "Playstyle Shortlist Synthesis",
                                detail = detail,
                                cupFraction = 0.56 + (0.66 - 0.56) * ratio,
                                force = (cur == 0 || cur >= tot)
                            )
                        }
                    },
                    isCancelled = isCancelled
                )
            )
            val nodeSlotEvalCache = HashMap<String, CandidateSlotEval>()
            fun toEval(n: TempoSynthesisEngine.Stage1CandidateNode): CandidateSlotEval? {
                val ivTag = n.member.ivs
                val cacheK = "${n.name.lowercase()}|${n.member.cp}|$ivTag"
                var baseEv = nodeSlotEvalCache[cacheK]
                if (baseEv == null) {
                    val legacyEv = slotEvalCache[n.name.lowercase()]
                    if (legacyEv != null &&
                        legacyEv.member.name.equals(n.name, ignoreCase = true) &&
                        legacyEv.member.cp == n.member.cp &&
                        legacyEv.member.ivs == ivTag
                    ) {
                        baseEv = legacyEv
                        nodeSlotEvalCache[cacheK] = baseEv
                    }
                }
                if (baseEv == null) {
                    val wList = ArrayList<String>()
                    val dwList = ArrayList<String>()
                    val rList = ArrayList<String>()
                    val lTypes = n.types.map { it.lowercase() }.ifEmpty { listOf("normal") }
                    for (atkType in ALL_18_TYPES) {
                        val mult = getTypeEffectivenessStatic(atkType, lTypes)
                        if (mult > 1.9) {
                            wList.add(atkType)
                            dwList.add(atkType)
                        } else if (mult > 1.05) {
                            wList.add(atkType)
                        } else if (mult < 0.95) {
                            rList.add(atkType)
                        }
                    }
                    baseEv = evaluateCandidateAgainstRoleMeta(
                        cand = n.member,
                        baseSpecies = n.baseKey.ifBlank { FormResolver.extractBaseSpecies(n.name).lowercase() },
                        isMega = n.isMega,
                        weaknesses = wList,
                        doubleWeaknesses = dwList,
                        resistances = rList
                    )
                    nodeSlotEvalCache[cacheK] = baseEv
                }
                return getOrComputeMovesetVariantEval(baseEv, n.member.fastMove, n.member.chargedMove1, n.member.chargedMove2)
            }
            val isMlCup = OverlayService.resolveLeagueTempoConfigStatic(normLeague, prefsForCrowd).cpCap >= 10000
            emitProgress(
                passIndex = 5,
                totalPasses = 6,
                passTitle = "Deep 3v3 Fog-of-War Turn Sim",
                detail = "Simulating curated 3v3 matchups across ABC / ABB / Duo...",
                cupFraction = 0.66,
                force = true
            )
            val crossSelected = TempoTurnSimEngine.selectCuratedSlotsAcrossArchetypes(
                shortlistsByArchAndSlot = s1.shortlistsByArchAndSlot,
                coreDist = s1.coreDist,
                priors = priors,
                featuredPokemon = fixedNames,
                isMasterLeague = isMlCup,
                poolNodes = s1.pool,
                metaTargets = metaTargets,
                computeStaticCoreBr = { trio ->
                    val e0 = toEval(trio.slots[0])
                    val e1 = toEval(trio.slots[1])
                    val e2 = toEval(trio.slots[2])
                    if (e0 != null && e1 != null && e2 != null) {
                        buildTeamOptionFromEvals(e0, e1, e2, trio.archetype, emptyList(), "s1", trio.id, emptyList()).machineAggBr
                    } else {
                        (600.0 + (trio.stage1Score - 500.0) * 1.1).roundToInt()
                    }
                },
                onProgress = { subPhase, arch, cur, tot, detail ->
                    val archIdx = when (arch) {
                        "ABC" -> 0
                        "ABB" -> 1
                        else -> 2
                    }
                    val archStart = 0.66 + (0.28 / 3.0) * archIdx
                    val archSpan = 0.28 / 3.0
                    val ratio = (cur.toDouble() / max(1, tot).toDouble()).coerceIn(0.0, 1.0)
                    val subFrac = when (subPhase) {
                        "stage2_sim" -> 0.72 * ratio
                        "stage2_apex" -> 0.72 + 0.22 * ratio
                        else -> 0.96
                    }
                    emitProgress(
                        passIndex = 5,
                        totalPasses = 6,
                        passTitle = "Deep 3v3 Fog-of-War Turn Sim",
                        detail = detail,
                        cupFraction = archStart + archSpan * subFrac,
                        force = (cur == 0 || subPhase == "stage2_select")
                    )
                },
                isCancelled = isCancelled
            )
            val slotOrder = listOf(
                TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL,
                TempoSynthesisEngine.TempoSlotKind.BEATDOWN,
                TempoSynthesisEngine.TempoSlotKind.PACE,
                TempoSynthesisEngine.TempoSlotKind.BULK,
                TempoSynthesisEngine.TempoSlotKind.SPICE
            )
            val renderedTrioSigs = HashSet<String>()
            var pass6TeamsDone = 0
            val pass6TeamsTotal = 15
            emitProgress(
                passIndex = 6,
                totalPasses = 6,
                passTitle = "Finalizing Cards & Preset Parity Audit",
                detail = "Auditing curated ABB / ABC / Duo cards...",
                cupFraction = 0.94,
                force = true
            )
            fun unorderedSigForTeam(members: List<TeamMember>): String =
                members.map { FormResolver.extractBaseSpecies(stripMegaOrPrimalToBaseNameStatic(it.name)).lowercase() }.sorted().joinToString("|")
            fun mapArch(arch: String, fallbackList: List<AntiMetaTeamOption>): List<AntiMetaTeamOption> {
                val selected = crossSelected[arch].orEmpty()
                val mapped = ArrayList<AntiMetaTeamOption>(5)
                val roleLabels = when (arch) {
                    "ABB" -> listOf("Lead A", "Bait B1", "Sweeper B2")
                    "DUO" -> listOf("Core 1", "Pivot", "Core 2")
                    else -> listOf("Lead A", "Safe Swap B", "Closer C")
                }
                val orderedEntries = ArrayList<Pair<TempoSynthesisEngine.TempoSlotKind, TempoTurnSimEngine.CuratedStage2Result>>(5)
                selected[TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL]?.let {
                    orderedEntries.add(TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL to it)
                }
                val styleEntries = listOf(
                    TempoSynthesisEngine.TempoSlotKind.BEATDOWN,
                    TempoSynthesisEngine.TempoSlotKind.PACE,
                    TempoSynthesisEngine.TempoSlotKind.BULK
                )
                    .mapNotNull { sk -> selected[sk]?.let { sk to it } }
                    .sortedWith(compareByDescending<Pair<TempoSynthesisEngine.TempoSlotKind, TempoTurnSimEngine.CuratedStage2Result>> { it.second.sFinal }.thenByDescending { it.second.simWinPct })
                orderedEntries.addAll(styleEntries)
                selected[TempoSynthesisEngine.TempoSlotKind.SPICE]?.let {
                    orderedEntries.add(TempoSynthesisEngine.TempoSlotKind.SPICE to it)
                }

                for ((idx, entryPair) in orderedEntries.withIndex()) {
                    checkCancelled()
                    val slotKind = entryPair.first
                    val cur = entryPair.second
                    val e0 = toEval(cur.trio.slots[0]) ?: continue
                    val e1 = toEval(cur.trio.slots[1]) ?: continue
                    val e2 = toEval(cur.trio.slots[2]) ?: continue
                    val sharedW = if (arch == "ABB") e1.weaknesses.filter { it in e2.weaknesses } else emptyList()
                    val altSlots = (0..2).map { sIdx ->
                        val sl = cur.trio.slots[sIdx]
                        val ev = if (sIdx == 0) e0 else if (sIdx == 1) e1 else e2
                        val roleBrVal = when (sIdx) { 0 -> ev.leadBr; 1 -> ev.swapBr; else -> ev.closerBr }
                        val stdBrApprox = if (sl.deltaEvVsStd.isFinite()) roleBrVal - sl.deltaEvVsStd.roundToInt() else roleBrVal
                        AntiMetaAltMovesetInfo(
                            slotIndex = sIdx,
                            roleLabel = roleLabels[sIdx],
                            pokemonName = sl.name,
                            isAltMoveset = sl.isAltMoveset || sl.isLegacyUpgradeTarget,
                            standardFastMove = sl.standardFastMove,
                            standardCharged1 = sl.standardCharged1,
                            standardCharged2 = sl.standardCharged2,
                            fastMove = sl.member.fastMove,
                            chargedMove1 = sl.member.chargedMove1,
                            chargedMove2 = sl.member.chargedMove2,
                            roleBrDelta = if (sl.isAltMoveset || sl.isLegacyUpgradeTarget) (roleBrVal - stdBrApprox).takeIf { it != 0 } ?: sl.deltaEvVsStd.roundToInt() else 0,
                            coreBrDelta = if (sl.isAltMoveset || sl.isLegacyUpgradeTarget) sl.deltaEvVsStd.roundToInt() else 0
                        )
                    }
                    val built = buildTeamOptionFromEvals(
                        e0, e1, e2, arch, sharedW,
                        "tempo-${arch.lowercase()}-${slotKind.name.lowercase()}",
                        cur.trio.id,
                        altSlots
                    )
                    val builtMembers = cur.trio.slots.map { sl ->
                        val bId = sl.builtPokemonId
                        if (!bId.isNullOrBlank()) sl.member.copy(builtPokemonId = bId) else sl.member.copy()
                    }
                    val presetParity = evaluateOrAutoOrderTeamStatic(
                        slots = builtMembers,
                        league = normLeague,
                        seasonLogs = seasonLogs,
                        autoReorder = false,
                        manualArchetypeOverride = arch
                    )
                    pass6TeamsDone++
                    emitProgress(
                        passIndex = 6,
                        totalPasses = 6,
                        passTitle = "Finalizing Cards & Preset Parity Audit",
                        detail = "Auditing $arch card ${idx + 1}/${orderedEntries.size} ($pass6TeamsDone/$pass6TeamsTotal)",
                        cupFraction = 0.94 + 0.06 * (pass6TeamsDone.toDouble() / pass6TeamsTotal.toDouble()).coerceIn(0.0, 1.0)
                    )
                    renderedTrioSigs.add(unorderedSigForTeam(builtMembers))
                    val badgePrefix = if (!cur.tempoBadge.isNullOrBlank()) "[${cur.tempoBadge}] " else ""
                    mapped.add(
                        built.copy(
                            rank = idx + 1,
                            pokemon = builtMembers,
                            leadAggBr = presetParity.leadAggBr,
                            machineAggBr = presetParity.machineAggBr,
                            safeSwapBr = presetParity.safeSwapBr,
                            closerSwapBr = presetParity.closerSwapBr,
                            closerBr = presetParity.closerBr,
                            topMetaTargetsTotal = presetParity.topMetaTargetsTotal,
                            topMetaWinsCount = presetParity.topMetaWinsCount,
                            keyMetaTargetsBeaten = presetParity.keyMetaTargetsBeaten,
                            keyThreats = presetParity.keyThreats,
                            coreBreakers = presetParity.coreBreakers,
                            rawMatrixCoreBr = presetParity.machineAggBr,
                            simEv = cur.sFinal,
                            simWinPct = cur.simWinPct,
                            tempoSlot = slotKind.name,
                            tempoBadge = cur.tempoBadge,
                            useRaidHundoMegaIv = useRaidHundoMegaIv,
                            leadPlaybook = cur.leadPlaybook,
                            compositeAntiMetaScore = ((cur.evDeep / 10.0) * 10.0).roundToInt() / 10.0,
                            synergySummary = "$badgePrefix${built.synergySummary}"
                        )
                    )
                }
                if (mapped.isNotEmpty()) return mapped
                val dedupedFallback = fallbackList.filter { cand ->
                    val sig = unorderedSigForTeam(cand.pokemon)
                    renderedTrioSigs.add(sig)
                }.ifEmpty { fallbackList }
                return dedupedFallback.take(5).mapIndexed { i, t ->
                    t.copy(rank = i + 1, tempoSlot = slotOrder.getOrElse(i) { TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL }.name)
                }
            }
            val rawAbb = pickTopDiverseFinalists(abbCandidates, 5)
            val rawAbc = pickTopDiverseFinalists(abcCandidates, 5)
            val rawDuo = pickTopDiverseFinalists(duoCandidates, 5)
            Triple(mapArch("ABB", rawAbb), mapArch("ABC", rawAbc), mapArch("DUO", rawDuo))
        } catch (ce: kotlinx.coroutines.CancellationException) {
            throw ce
        } catch (_: Exception) {
            null
        }
    }

    val capCount = maxTeamsPerArchetype.coerceIn(1, 5)
    val curatedResult = buildCuratedTempoTeamsKt()
    val slotNamesOrder = listOf("BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE")
    val abbPicked = if (curatedResult == null) pickTopDiverseFinalists(abbCandidates, 5) else emptyList()
    val abcPicked = if (curatedResult == null) pickTopDiverseFinalists(abcCandidates, 5) else emptyList()
    val duoPicked = if (curatedResult == null) pickTopDiverseFinalists(duoCandidates, 5) else emptyList()
    val fallbackTotal = max(1, abbPicked.size + abcPicked.size + duoPicked.size)
    var fallbackDone = 0
    fun optimizeFallbackArch(archLabel: String, picked: List<AntiMetaTeamOption>): List<AntiMetaTeamOption> {
        return picked.map { opt ->
            checkCancelled()
            fallbackDone++
            emitProgress(
                passIndex = totalPassesForRun,
                totalPasses = totalPassesForRun,
                passTitle = "Optimizing Alternate Movesets",
                detail = "Optimizing $archLabel movesets ($fallbackDone/$fallbackTotal finalists)",
                cupFraction = 0.70 + 0.30 * (fallbackDone.toDouble() / fallbackTotal.toDouble()),
                force = (fallbackDone == 1 || fallbackDone == fallbackTotal)
            )
            optimizeTeamOptionMovesets(opt)
        }
            .sortedByDescending { it.compositeAntiMetaScore }
            .mapIndexed { i, t -> t.copy(tempoSlot = slotNamesOrder.getOrElse(i) { "BEST_OVERALL" }) }
    }
    val abbFinalists = curatedResult?.first ?: optimizeFallbackArch("ABB", abbPicked)
    val abcFinalists = curatedResult?.second ?: optimizeFallbackArch("ABC", abcPicked)
    val duoFinalists = curatedResult?.third ?: optimizeFallbackArch("DUO", duoPicked)

    val top5Abb = abbFinalists.take(capCount).mapIndexed { idx, item -> item.copy(rank = idx + 1) }
    val top5Abc = abcFinalists.take(capCount).mapIndexed { idx, item -> item.copy(rank = idx + 1) }
    val top5Duo = duoFinalists.take(capCount).mapIndexed { idx, item -> item.copy(rank = idx + 1) }
    val elapsed = max(1L, System.currentTimeMillis() - t0)
    emitProgress(
        passIndex = totalPassesForRun,
        totalPasses = totalPassesForRun,
        passTitle = if (usesTempoPipeline) "Finalizing Cards & Preset Parity Audit" else "Optimizing Alternate Movesets",
        detail = "Completed ${OverlayService.formatLeagueDisplayLabelStatic(normLeague)} in ${elapsed}ms",
        cupFraction = 1.0,
        force = true
    )

    return AntiMetaTeamBuilderResult(
        league = normLeague,
        leagueAbbr = getLeagueAbbreviationStatic(normLeague),
        featuredPokemon = slotConstraints.map { it.displayLabel },
        top5AbbTeams = top5Abb,
        top5AbcTeams = top5Abc,
        top5DuoTeams = top5Duo,
        candidatesEvaluated = candidatesEvaluated,
        movesetCombosSimulated = movesetCombosSimulated,
        metaTargetCount = targetAuditTotal,
        top25MetaNames = roleMeta.top25Threats,
        top25MetaList = roleMeta.top25MetaList,
        top50MetaList = roleMeta.top50MetaList,
        metaSummaryLabel = buildString {
            append("4-Tier Meta (${roleMeta.wHistPct}% Personal")
            if (roleMeta.wGblLogPct > 0) {
                val rangeTag = roleMeta.gblLogEloRangeLabel?.let { " $it" } ?: ""
                append(" / ${roleMeta.wGblLogPct}% GO Battle Log$rangeTag")
            }
            if (roleMeta.wCrowdPct > 0 && roleMeta.crowdMatchCount > 0) {
                val eloTag = roleMeta.crowdTargetElo?.let { " ELO $it" } ?: ""
                append(" / ${roleMeta.wCrowdPct}% SilphScope$eloTag")
            }
            append(" / ${roleMeta.wPvPokePct}% PvPoke • Auditing Top $targetAuditTotal Threats)")
        },
        elapsedMs = elapsed
    )
}

internal fun OverlayService.Companion.buildPostBattleHudSummaryMapStatic(
    entry: SyncBattleLogRecord,
    presetSlots: List<OverlayService.TeamMember>?,
    coachAudit: OverlayService.BattleCoachAuditSummary?,
    accessLevel: String = "full",
    isDailySpotlightUnlocked: Boolean = false,
    dailySpotlightUsedToday: Boolean = false
): Map<String, Any?>? {
    if (coachAudit == null || coachAudit.winProbCurve.size < 2) return null
    val isWin = entry.result.equals("WIN", ignoreCase = true)
    val isLoss = entry.result.equals("LOSS", ignoreCase = true)
    val mt = coachAudit.moveTiming
    val (score, battleGrade) = computeSingleBattleCoachScoreKt(isWin, coachAudit)

    val oppSummary = entry.opponents
        .filter { it.isNotBlank() && !it.equals("Unknown", ignoreCase = true) }
        .joinToString(" / ") { OverlayService.abbrPokeCompactStatic(it) }
        .ifBlank { "Opponent" }

    val endTSec = max(
        coachAudit.winProbCurve.lastOrNull()?.tSec ?: 10.0,
        entry.battleDurationSec ?: 10.0
    )
    val evalPool: List<Triple<OverlayService.BattleInflectionPoint, OverlayService.WhatIfBranchOptionKt?, OverlayService.WhatIfBranchOptionKt?>> =
        coachAudit.inflections.map { inf ->
            val snap = inf.stateSnapshot
            val meta = extractInflectionWhatIfMetaStatic(inf, entry.userPokemon)
            val revOppAtInf = inf.revealedOppCount ?: computeRevealedOppCountAtSecStatic(entry.timelineEvents, entry.opponents, inf.tSec)
            val fallbackUserThrowMv = if (inf.kind == "CHARGED_THROW" && meta.chosenUserMoveName.isNullOrBlank()) {
                entry.timelineEvents.firstOrNull { ev ->
                    ev.type.equals("CHARGED_ATTACK", ignoreCase = true) &&
                        ev.actor.equals("user", ignoreCase = true) &&
                        kotlin.math.abs(ev.t - inf.tSec) <= 1.0
                }?.inferredMoveName?.trim()?.takeIf {
                    it.isNotEmpty() && !it.equals("Charged Attack", ignoreCase = true) && !it.equals("Charged Move", ignoreCase = true)
                }
            } else null
            val branches: List<OverlayService.WhatIfBranchOptionKt> = if (snap != null) {
                evaluateCounterfactualWhatIfBranchesStatic(
                    myTeam = entry.userPokemon,
                    oppTeam = entry.opponents,
                    league = entry.league,
                    preState = snap,
                    revealedOppCount = revOppAtInf,
                    contextKind = meta.contextKind,
                    incomingOppMoveName = meta.incomingOppMoveName,
                    chosenSwapIdx = meta.chosenSwapIdx,
                    actualWAfterFog = inf.wAfterFog,
                    myTeamSlots = presetSlots,
                    oppObservedMoves = entry.oppObservedMoves,
                    allowTimingLeakSplit = meta.hasTimingLeak,
                    chosenUserMoveName = meta.chosenUserMoveName ?: fallbackUserThrowMv,
                    isPostFaintSendIn = meta.isPostFaintSendIn,
                    searchDepth = 3
                )
            } else emptyList()

            val actualBr = branches.firstOrNull { it.isActualChoice }
            val allowFarm2 = inf.kind == "CHARGED_THROW"
            val altCandidates: List<OverlayService.WhatIfBranchOptionKt> = branches
                .filter { !it.isActualChoice && (allowFarm2 || it.actionKind != "FARM_2_FAST") }
            val bestAlt: OverlayService.WhatIfBranchOptionKt? = if (inf.deltaFog >= 0.0) {
                val targetMag = kotlin.math.abs(inf.deltaFog)
                val isCmpInf = inf.actualSummary.contains("Won CMP", ignoreCase = true)
                val negCands = altCandidates.filter { it.deltaVsActualFog <= -0.04 }
                val cmpPref = if (isCmpInf) {
                    negCands.filter { it.actionKind == "NO_SHIELD" || it.actionKind == "SHIELD" }
                        .minByOrNull { kotlin.math.abs(kotlin.math.abs(it.deltaVsActualFog) - targetMag) }
                } else null
                cmpPref
                    ?: negCands.minByOrNull { kotlin.math.abs(kotlin.math.abs(it.deltaVsActualFog) - targetMag) }
                    ?: altCandidates.minByOrNull { it.deltaVsActualFog }
            } else {
                altCandidates.maxByOrNull { it.deltaVsActualFog }
            }
            Triple(inf, actualBr, bestAlt)
        }

    data class EvalBranchRichKt(
        val inf: OverlayService.BattleInflectionPoint,
        val actualBr: OverlayService.WhatIfBranchOptionKt?,
        val bestAlt: OverlayService.WhatIfBranchOptionKt?,
        val curvePts: List<Map<String, Any>>,
        val richCurve: OverlayService.WhatIfForwardCurveResultKt?
    )
    val evaluatedAll: List<EvalBranchRichKt> =
        evalPool.map { (inf, actualBr, bestAlt) ->
            val snap = inf.stateSnapshot
            val revOppAtInf = inf.revealedOppCount ?: computeRevealedOppCountAtSecStatic(entry.timelineEvents, entry.opponents, inf.tSec)
            val richCurve: OverlayService.WhatIfForwardCurveResultKt? = if (bestAlt != null && snap != null) {
                simulateWhatIfForwardCurveRichStatic(
                    myTeam = entry.userPokemon,
                    oppTeam = entry.opponents,
                    league = entry.league,
                    startSec = inf.tSec,
                    endSec = endTSec,
                    anchorActualWFog = inf.wBeforeFog,
                    anchorActualWHind = inf.wBeforeHind,
                    branchState = bestAlt.resultingState,
                    revealedOppCount = revOppAtInf,
                    myTeamSlots = presetSlots,
                    oppObservedMoves = entry.oppObservedMoves
                )
            } else null
            val whatIfCurvePts: List<Map<String, Any>> = richCurve?.points?.map { pt ->
                mapOf(
                    "t" to ((pt.tSec * 10.0).roundToInt() / 10.0),
                    "w" to ((pt.wFog * 1000.0).roundToInt() / 1000.0),
                    "lo" to (((pt.wLow ?: pt.wFog) * 1000.0).roundToInt() / 1000.0),
                    "hi" to (((pt.wHigh ?: pt.wFog) * 1000.0).roundToInt() / 1000.0),
                    "ilo" to (((pt.wInnerLow ?: pt.wLow ?: pt.wFog) * 1000.0).roundToInt() / 1000.0),
                    "ihi" to (((pt.wInnerHigh ?: pt.wHigh ?: pt.wFog) * 1000.0).roundToInt() / 1000.0),
                    "min" to (((pt.wMinimax ?: pt.wFog) * 1000.0).roundToInt() / 1000.0)
                )
            } ?: emptyList()
            EvalBranchRichKt(inf, actualBr, bestAlt, whatIfCurvePts, richCurve)
        }

    val nonTrivialEval = evaluatedAll.filter { item ->
        val alt = item.bestAlt
        kotlin.math.abs(item.inf.deltaFog) >= 0.05 || kotlin.math.abs(alt?.deltaVsActualFog ?: 0.0) >= 0.04
    }
    val sourceEval = nonTrivialEval.ifEmpty { evaluatedAll }
    val posPool = sourceEval
        .filter { item ->
            val d3 = if (item.actualBr != null && item.bestAlt != null) (item.actualBr.wFog - item.bestAlt.wFog) else item.inf.deltaFog
            d3 > 0.0 || item.inf.deltaFog > 0.0
        }
        .sortedByDescending { item ->
            val d3 = if (item.actualBr != null && item.bestAlt != null) (item.actualBr.wFog - item.bestAlt.wFog) else item.inf.deltaFog
            val swing = max(d3, item.inf.wAfterFog - item.inf.wBeforeFog)
            val flipBonus = if (isWin && item.inf.wAfterFog >= 0.65 && item.inf.wBeforeFog <= 0.50) 0.20 else 0.0
            swing + flipBonus
        }
    val negPool = sourceEval
        .filter { item ->
            val alt = item.bestAlt
            val d3 = if (item.actualBr != null && alt != null) (item.actualBr.wFog - alt.wFog) else item.inf.deltaFog
            d3 < 0.0 || (alt?.deltaVsActualFog ?: 0.0) >= 0.05
        }
        .sortedByDescending { item ->
            val alt = item.bestAlt
            val d3 = if (item.actualBr != null && alt != null) (item.actualBr.wFog - alt.wFog) else item.inf.deltaFog
            max(kotlin.math.abs(d3), alt?.deltaVsActualFog ?: 0.0)
        }
    val pickedEval: MutableList<EvalBranchRichKt> = mutableListOf()
    val usedIds: MutableSet<String> = mutableSetOf()
    fun addEvalItem(item: EvalBranchRichKt?) {
        if (item != null && pickedEval.size < 3 && usedIds.add(item.inf.id)) {
            pickedEval.add(item)
        }
    }
    addEvalItem(posPool.firstOrNull())
    for (negItem in negPool) {
        if (pickedEval.size >= 3) break
        addEvalItem(negItem)
    }
    val remainderPool = (posPool.drop(1) + negPool).sortedByDescending { item ->
        val alt = item.bestAlt
        val d3 = if (item.actualBr != null && alt != null) (item.actualBr.wFog - alt.wFog) else item.inf.deltaFog
        max(kotlin.math.abs(d3), kotlin.math.abs(alt?.deltaVsActualFog ?: 0.0))
    }
    for (rem in remainderPool) {
        if (pickedEval.size >= 3) break
        addEvalItem(rem)
    }
    val topEval = pickedEval.sortedBy { it.inf.tSec }

    val turningPointMaps: List<Map<String, Any?>> = topEval.map { item ->
        val inf = item.inf
        val actualBr = item.actualBr
        val bestAlt = item.bestAlt
        val whatIfCurvePts = item.curvePts
        val richCurve = item.richCurve
        val snap = inf.stateSnapshot
        val revOppAtInf = inf.revealedOppCount ?: computeRevealedOppCountAtSecStatic(entry.timelineEvents, entry.opponents, inf.tSec)
        val depth3DeltaFog = if (actualBr != null && bestAlt != null) {
            ((actualBr.wFog - bestAlt.wFog) * 10000.0).roundToInt() / 10000.0
        } else inf.deltaFog
        val hudVerdict = when {
            depth3DeltaFog <= -0.16 -> "BLUNDER"
            depth3DeltaFog <= -0.07 -> "INACCURACY"
            depth3DeltaFog >= 0.14 -> "BRILLIANT"
            depth3DeltaFog >= 0.0 -> "GOOD_PIVOT"
            else -> inf.verdict
        }
        val whyTriple = if (bestAlt != null && snap != null) {
            buildInflectionWhyLinesKt(
                inf = inf,
                myRoster = entry.userPokemon,
                oppRoster = entry.opponents,
                league = entry.league,
                revAtT = revOppAtInf,
                preSt = snap,
                actualBr = actualBr,
                bestAltBr = bestAlt,
                rolloutDeltaFog = depth3DeltaFog,
                myTeamSlots = presetSlots,
                oppObservedMoves = entry.oppObservedMoves
            )
        } else {
            Triple(
                inf.actualWhy ?: actualBr?.whyLine.orEmpty(),
                inf.altWhy ?: bestAlt?.whyLine.orEmpty(),
                inferCausalTagFromInflectionKt(inf)
            )
        }
        val hudActWhy = whyTriple.first
        val hudAltWhy = whyTriple.second
        val hudCausalTag = whyTriple.third
        val rawShort = formatInflectionShortActionStatic(inf.kind, hudVerdict, inf.actualSummary, depth3DeltaFog)
        val rawAlt = bestAlt?.label ?: ""
        mapOf(
            "id" to inf.id,
            "tSec" to inf.tSec,
            "shortLabel" to condenseCoachTextKt(rawShort, 64),
            "verdict" to hudVerdict,
            "deltaFogPct" to (depth3DeltaFog * 100.0).roundToInt(),
            "actualWhy" to condenseCoachTextKt(hudActWhy.ifBlank { inf.actualWhy.orEmpty() }, 185),
            "altLabel" to condenseCoachTextKt(rawAlt, 48),
            "altWhy" to condenseCoachTextKt(hudAltWhy.ifBlank { bestAlt?.whyLine.orEmpty() }, 185),
            "altDeltaPct" to ((bestAlt?.deltaVsActualFog ?: 0.0) * 100.0).roundToInt(),
            "altEndPct" to (((richCurve?.projectedEndWinProb ?: bestAlt?.wFog ?: actualBr?.wFog ?: inf.wAfterFog)) * 100.0).roundToInt(),
            "altMinPct" to (((richCurve?.minimaxEndWinProb ?: bestAlt?.wFog ?: inf.wAfterFog)) * 100.0).roundToInt(),
            "altMoePct" to (richCurve?.moeEndPct ?: 8),
            "estFinishSec" to ((richCurve?.estFinishSec ?: endTSec).roundToInt()),
            "causalTag" to hudCausalTag,
            "pvSummary" to (actualBr?.pvSummary ?: inf.pvSummary ?: ""),
            "whatIfCurve" to whatIfCurvePts
        )
    }

    var defaultActiveTpIdx = if (turningPointMaps.isNotEmpty()) 0 else -1
    var bestGainScore = Int.MIN_VALUE
    turningPointMaps.forEachIndexed { idx, tp ->
        val dPct = (tp["altDeltaPct"] as? Int) ?: 0
        val ePct = (tp["altEndPct"] as? Int) ?: 0
        val hasCurve = (tp["whatIfCurve"] as? List<*>)?.isNotEmpty() == true
        if (hasCurve && kotlin.math.abs(dPct) >= 4) {
            val priority = if (isLoss) {
                dPct + (if (ePct >= 52) 40 else 0)
            } else {
                (if (dPct >= 6) 35 + dPct else kotlin.math.abs(dPct))
            }
            if (priority > bestGainScore) {
                bestGainScore = priority
                defaultActiveTpIdx = idx
            }
        }
    }

    val bullets: MutableList<String> = mutableListOf()
    val unusedShieldInf = coachAudit.inflections.firstOrNull {
        it.actualSummary.contains("unused shield", ignoreCase = true) ||
            (it.bestAltSummary.contains("shield", ignoreCase = true) && it.kind == "NO_SHIELD" && it.deltaFog <= -0.08)
    }
    val worstLeakThrow = mt.throws
        .filter { it.avoidableTurnsLeaked > 0 && it.userFastTurns != it.oppFastTurns }
        .maxByOrNull { it.avoidableTurnsLeaked }
    val worstLeakOptStr = if (worstLeakThrow != null) {
        val optSeq = getOptimalThrowTapSequenceStatic(
            userFastTurns = worstLeakThrow.userFastTurns,
            oppFastTurns = worstLeakThrow.oppFastTurns,
            phi0 = 0,
            maxCount = 2
        )
        if (optSeq.isNotEmpty()) "#${optSeq.joinToString("/#")}" else ""
    } else ""
    val deniedSuffix = if (mt.freeTurnsDenied > 0) " · Denied ${mt.freeTurnsDenied}T" else ""

    if (isWin) {
        val heroPlay = posPool.firstOrNull()
        if (heroPlay != null) {
            val hInf = heroPlay.inf
            val hAct = heroPlay.actualBr
            val hAlt = heroPlay.bestAlt
            val hDelta = if (hAct != null && hAlt != null) (hAct.wFog - hAlt.wFog) else hInf.deltaFog
            val hShort = condenseCoachTextKt(
                formatInflectionShortActionStatic(hInf.kind, hInf.verdict, hInf.actualSummary, hDelta)
                    .replace(Regex("^[🟢🟡🟠🔴]\\s*"), ""),
                42
            )
            val hPct = (hDelta * 100.0).roundToInt()
            val hWhyBrief = condenseCoachTextKt(
                (hInf.actualWhy ?: hAct?.whyLine.orEmpty()).substringBefore(" · "),
                36
            ).takeIf { it.isNotBlank() }?.let { " — $it" }.orEmpty()
            bullets.add("🟢 Key Win @${hInf.tSec.roundToInt()}s: $hShort (+${hPct}% EV)$hWhyBrief")
        } else {
            bullets.add("🟢 Wire-to-Wire Win: Grade $battleGrade control vs $oppSummary")
        }

        val topFix = negPool.firstOrNull { item ->
            val alt = item.bestAlt
            (alt?.deltaVsActualFog ?: 0.0) >= 0.06 || item.inf.deltaFog <= -0.08
        }
        val tapFixTag = if (worstLeakThrow != null && worstLeakOptStr.isNotEmpty()) {
            " (-${mt.avoidableTurnsLeaked}T: tap $worstLeakOptStr)"
        } else if (mt.avoidableTurnsLeaked > 0) {
            " (-${mt.avoidableTurnsLeaked}T leaked)"
        } else ""
        if (topFix != null && topFix.bestAlt != null) {
            val fInf = topFix.inf
            val fAlt = topFix.bestAlt
            val fLbl = condenseCoachTextKt(fAlt.label.replace(Regex("^[🛡️💥🪤⚡🔋⏱️⚖️🔄]\\s*"), ""), 42)
            val fGain = (fAlt.deltaVsActualFog * 100.0).roundToInt()
            bullets.add("🎯 Improve @${fInf.tSec.roundToInt()}s: $fLbl (+${fGain}%)$tapFixTag")
        } else if (unusedShieldInf != null) {
            bullets.add("🎯 Improve @${unusedShieldInf.tSec.roundToInt()}s: ${condenseCoachTextKt(unusedShieldInf.bestAltSummary, 44)}$tapFixTag")
        } else if (worstLeakThrow != null) {
            val uShort = shortPokeCoachNameKt(
                worstLeakThrow.userSpecies.ifBlank { entry.userPokemon.firstOrNull().orEmpty() }
            )
            val tapPart = if (worstLeakOptStr.isNotEmpty()) "throw $worstLeakOptStr" else "watch alignment"
            bullets.add("🎯 Timing Polish: $uShort (${worstLeakThrow.userFastTurns}T/${worstLeakThrow.oppFastTurns}T) $tapPart (-${worstLeakThrow.avoidableTurnsLeaked}T)")
        } else {
            bullets.add("✅ Clean Execution: Zero ≥6% EV leaks · Timing ${mt.grade} (${mt.optimalOrTacticalPct}% opt$deniedSuffix)")
        }
    } else {
        val punishInf = coachAudit.inflections.firstOrNull { it.verdict == "SOUND_EV_PUNISH" }
        val worstSlip = negPool.firstOrNull()
        val hasBlunder = coachAudit.inflections.any { it.deltaFog <= -0.10 }
        if (punishInf != null && !hasBlunder) {
            val pHind = (punishInf.deltaHind * 100.0).roundToInt()
            val pFog = (punishInf.deltaFog * 100.0).roundToInt()
            bullets.add("🎲 Backline Punish @${punishInf.tSec.roundToInt()}s: Grade $battleGrade ($pHind% Hind vs ${if (pFog >= 0) "+$pFog" else "$pFog"}% EV)")
        } else if (worstSlip != null) {
            val sInf = worstSlip.inf
            val sAct = worstSlip.actualBr
            val sAlt = worstSlip.bestAlt
            val sDelta = if (sAct != null && sAlt != null) (sAct.wFog - sAlt.wFog) else sInf.deltaFog
            val sShort = condenseCoachTextKt(
                formatInflectionShortActionStatic(sInf.kind, sInf.verdict, sInf.actualSummary, sDelta)
                    .replace(Regex("^[🟢🟡🟠🔴]\\s*"), ""),
                42
            )
            val sPct = (sDelta * 100.0).roundToInt()
            val sWhyBrief = condenseCoachTextKt(
                (sInf.actualWhy ?: sAct?.whyLine.orEmpty()).substringBefore(" · "),
                34
            ).takeIf { it.isNotBlank() }?.let { " — $it" }.orEmpty()
            bullets.add("📉 Slipped @${sInf.tSec.roundToInt()}s: $sShort (${sPct}% EV)$sWhyBrief")
        } else if (isLoss && (battleGrade == "S" || battleGrade == "A")) {
            bullets.add("🎲 Tough Matchup: Grade $battleGrade process vs $oppSummary")
        } else {
            bullets.add("📉 Close Loss vs $oppSummary: Grade $battleGrade · Timing ${mt.grade}")
        }

        val winnableTp = turningPointMaps
            .filter { ((it["altEndPct"] as? Int) ?: 0) >= 50 && ((it["altDeltaPct"] as? Int) ?: 0) >= 6 }
            .maxByOrNull { (it["altDeltaPct"] as? Int) ?: 0 }
        if (winnableTp != null) {
            val tSecInt = ((winnableTp["tSec"] as? Double) ?: 0.0).roundToInt()
            val altLbl = (winnableTp["altLabel"] as? String).orEmpty()
            val ePct = (winnableTp["altEndPct"] as? Int) ?: 50
            bullets.add("💡 Winnable @${tSecInt}s: $altLbl -> $ePct% odds")
        } else if (unusedShieldInf != null || (entry.userShieldsRemaining ?: 0) >= 1) {
            val spotNote = if (unusedShieldInf != null) {
                "@${unusedShieldInf.tSec.roundToInt()}s ${condenseCoachTextKt(unusedShieldInf.bestAltSummary, 44)}"
            } else {
                "Ended holding ${entry.userShieldsRemaining ?: 1} unused shield(s)"
            }
            bullets.add("💡 Unused Shield: $spotNote")
        } else if (worstLeakThrow != null) {
            val uShort = shortPokeCoachNameKt(
                worstLeakThrow.userSpecies.ifBlank { entry.userPokemon.firstOrNull().orEmpty() }
            )
            val tapPart = if (worstLeakOptStr.isNotEmpty()) "tap $worstLeakOptStr" else "clean alignment"
            bullets.add("💡 Timing Fix: $uShort (${worstLeakThrow.userFastTurns}T/${worstLeakThrow.oppFastTurns}T) $tapPart (-${worstLeakThrow.avoidableTurnsLeaked}T)")
        } else {
            bullets.add("🎯 Timing ${mt.grade} (${mt.optimalOrTacticalPct}% opt$deniedSuffix) · Review key turns above")
        }
    }

    val curveMaps: List<Map<String, Any?>> = coachAudit.winProbCurve.map { pt ->
        mapOf(
            "t" to ((pt.tSec * 10.0).roundToInt() / 10.0),
            "f" to ((pt.wFog * 1000.0).roundToInt() / 1000.0),
            "h" to ((pt.wHind * 1000.0).roundToInt() / 1000.0),
            "b" to pt.wBlind?.let { (it * 1000.0).roundToInt() / 1000.0 }
        )
    }

    val normAccess = accessLevel.lowercase()
    if (normAccess == "free_teaser") {
        val timingTeaserStr = when {
            mt.avoidableTurnsLeaked > 0 -> "🔒 Timing: -${mt.avoidableTurnsLeaked}T Leaked"
            mt.eligibleCount > 0 -> "🔒 Timing Grade (${mt.eligibleCount} Throws)"
            else -> "🔒 Timing Grade"
        }
        val winnableFlipTp = turningPointMaps
            .filter { ((it["altEndPct"] as? Int) ?: 0) >= 50 && ((it["altDeltaPct"] as? Int) ?: 0) >= 6 }
            .maxByOrNull { (it["altDeltaPct"] as? Int) ?: 0 }
        val fallbackTp = winnableFlipTp ?: turningPointMaps.firstOrNull()
        val tpTeaserStr = if (fallbackTp != null) {
            val tSecInt = ((fallbackTp["tSec"] as? Double) ?: 0.0).roundToInt()
            if (winnableFlipTp != null) {
                "💡 Winnable Flip @${tSecInt}s -> 🔒 Pro"
            } else {
                "💡 Key Turning Point @${tSecInt}s -> 🔒 Pro"
            }
        } else ""
        val dailyFooterStr = if (dailySpotlightUsedToday) {
            "✅ Today's Free Deep Dive used — open Battle Log"
        } else {
            "🎁 First meaningful match today unlocks your Free Deep Dive"
        }
        return mapOf(
            "battleId" to entry.id,
            "result" to entry.result,
            "oppSummary" to oppSummary,
            "battleGrade" to battleGrade,
            "timingGrade" to "",
            "timingPct" to 0,
            "leakedTurns" to mt.avoidableTurnsLeaked,
            "curve" to emptyList<Map<String, Any?>>(),
            "turningPoints" to emptyList<Map<String, Any?>>(),
            "defaultActiveTpIdx" to -1,
            "teachableBullets" to emptyList<String>(),
            "accessLevel" to "free_teaser",
            "isDailySpotlightUnlocked" to false,
            "dailySpotlightUsedToday" to dailySpotlightUsedToday,
            "timingTeaser" to timingTeaserStr,
            "tpTeaser" to tpTeaserStr,
            "dailyStatusFooter" to dailyFooterStr
        )
    }

    if (normAccess == "supporter") {
        val topOneTpList: List<Map<String, Any?>> = turningPointMaps.take(1).map { tp ->
            tp.toMutableMap().apply {
                put("whatIfCurve", emptyList<Map<String, Any>>())
            }
        }
        return mapOf(
            "battleId" to entry.id,
            "result" to entry.result,
            "oppSummary" to oppSummary,
            "battleGrade" to battleGrade,
            "timingGrade" to mt.grade,
            "timingPct" to mt.optimalOrTacticalPct,
            "leakedTurns" to mt.avoidableTurnsLeaked,
            "curve" to emptyList<Map<String, Any?>>(),
            "turningPoints" to topOneTpList,
            "defaultActiveTpIdx" to -1,
            "teachableBullets" to bullets.take(2),
            "accessLevel" to "supporter",
            "isDailySpotlightUnlocked" to false,
            "dailySpotlightUsedToday" to false
        )
    }

    return mapOf(
        "battleId" to entry.id,
        "result" to entry.result,
        "oppSummary" to oppSummary,
        "battleGrade" to battleGrade,
        "timingGrade" to mt.grade,
        "timingPct" to mt.optimalOrTacticalPct,
        "leakedTurns" to mt.avoidableTurnsLeaked,
        "curve" to curveMaps,
        "turningPoints" to turningPointMaps,
        "defaultActiveTpIdx" to defaultActiveTpIdx,
        "teachableBullets" to bullets.take(2),
        "accessLevel" to "full",
        "isDailySpotlightUnlocked" to isDailySpotlightUnlocked,
        "dailySpotlightUsedToday" to dailySpotlightUsedToday
    )
}

internal data class PersonalBestTempoSummaryKt(
    val slot: String,
    val winRatePct: Int,
    val games: Int
)

internal fun OverlayService.Companion.computePersonalBestTempoSlotStatic(
    logs: List<BattleLogEntry>,
    presets: List<TeamPreset>,
    league: String
): PersonalBestTempoSummaryKt? {
    val normLg = normalizeLeagueKeyStatic(league)
    val inLg = logs.filter { normalizeLeagueKeyStatic(it.league) == normLg }
    if (inLg.size < 15) return null
    val presetById = presets.associateBy { it.id }

    val winsMap = HashMap<String, Int>()
    val gamesMap = HashMap<String, Int>()
    for (log in inLg) {
        val pSlot = presetById[log.presetId]?.tempoSlot?.uppercase()
        val bucket = when {
            pSlot == "BEATDOWN" || pSlot == "PACE" || pSlot == "BULK" -> pSlot
            else -> {
                var dptSum = 0.0
                var eptSum = 0.0
                var cnt = 0
                for (sp in log.userPokemon.take(3)) {
                    val rec = resolveRecommendedMovesForSpecies(sp, normLg) ?: continue
                    val fm = rec.defaultFastMove
                    val turns = resolveFastTurnsStatic(fm, rec.fastTurns.coerceIn(1, 5)).coerceIn(1, 5)
                    val pwr = resolveFastPowerStatic(fm, turns).toDouble()
                    val en = resolveFastEnergyStatic(fm, turns).toDouble()
                    dptSum += pwr / turns.toDouble()
                    eptSum += en / turns.toDouble()
                    cnt++
                }
                if (cnt == 0) "BULK"
                else {
                    val meanDpt = dptSum / cnt.toDouble()
                    val meanEpt = eptSum / cnt.toDouble()
                    when {
                        meanDpt >= 3.6 -> "BEATDOWN"
                        meanEpt >= 3.6 -> "PACE"
                        else -> "BULK"
                    }
                }
            }
        }
        gamesMap[bucket] = (gamesMap[bucket] ?: 0) + 1
        if (log.result.equals("WIN", ignoreCase = true)) {
            winsMap[bucket] = (winsMap[bucket] ?: 0) + 1
        }
    }

    var bestSlot: String? = null
    var bestWr = -1.0
    var bestGames = 0
    for (slot in listOf("BEATDOWN", "PACE", "BULK")) {
        val g = gamesMap[slot] ?: 0
        if (g < 5) continue
        val wr = (winsMap[slot] ?: 0).toDouble() / g.toDouble()
        if (wr >= 0.52 && wr > bestWr) {
            bestWr = wr
            bestSlot = slot
            bestGames = g
        }
    }
    return bestSlot?.let {
        PersonalBestTempoSummaryKt(slot = it, winRatePct = (bestWr * 100.0).roundToInt(), games = bestGames)
    }
}

internal fun OverlayService.Companion.runTeamShadowWhatIfAnalysisStatic(
    members: List<TeamMember>,
    league: String,
    syncLogs: List<SyncBattleLogRecord> = emptyList(),
    userElo: Int = 2200,
    archetype: String = "ABC",
    builtRoster: List<BuiltPokemonEntry> = emptyList()
): TempoTurnSimEngine.TeamShadowWhatIfReport {
    val normLeague = normalizeLeagueKeyStatic(league)
    val metaCands = getTop100MetaCandidatesForLeagueStatic(normLeague, 40)
    val metaTargets: List<TempoSynthesisEngine.MetaTargetWeight> = metaCands.mapIndexed { mIdx, c ->
        val w = kotlin.math.max(0.005, 1.0 / (mIdx + 3.0))
        TempoSynthesisEngine.MetaTargetWeight(
            name = c.name,
            weight = w,
            roleLeadWeight = w,
            roleSwapWeight = w,
            roleCloserWeight = w,
            rank = mIdx + 1
        )
    }
    val coreDist = TempoSynthesisEngine.buildEmpiricalCoreDistribution(
        normLeague,
        metaTargets,
        syncLogs,
        userElo
    )
    return TempoTurnSimEngine.analyzeTeamShadowSubstitutions(
        teamMembers = members,
        league = normLeague,
        coreDist = coreDist,
        archetype = archetype,
        builtRoster = builtRoster,
        computeStaticCoreBr = { mems ->
            evaluateOrAutoOrderTeamStatic(mems, normLeague, emptyList(), autoReorder = false).machineAggBr
        }
    )
}
