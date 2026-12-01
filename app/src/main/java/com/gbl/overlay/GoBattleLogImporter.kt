package com.gbl.overlay

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.annotation.Keep
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonParser
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.math.exp

/**
 * Hardened GO Battle Log authenticated ELO meta importer, local cache manager,
 * JSON/CSV exporter, and WorkManager background sync worker.
 *
 * Security & privacy invariants:
 * - Strict HTTPS domain allowlist (`gobattlelog.com`, `gobattlelog.firebaseapp.com`).
 * - Disables file/content/universal WebView access.
 * - Never intercepts, logs, or persists user passwords or raw Firebase tokens.
 * - Stores imported snapshots privately in `filesDir/gobattlelog_elo_meta_cache.json`
 *   and syncs ONLY via the authenticated user's private D1 `/v1/sync/vault`.
 */
object GoBattleLogImporter {
    private const val CACHE_FILENAME = "gobattlelog_elo_meta_cache.json"
    private const val WORK_NAME_PERIODIC = "gbl_log_elo_meta_sync"
    private const val WORK_NAME_IMMEDIATE = "gbl_log_elo_meta_sync_now"
    private const val BASE_URL = "https://gobattlelog.com/"

    private val ALLOWED_TOP_LEVEL_HOSTS: Set<String> = setOf(
        "gobattlelog.com",
        "www.gobattlelog.com",
        "gobattlelog.firebaseapp.com"
    )

    private val OPEN_SLUG_TO_LEAGUE: Map<String, String> = mapOf(
        "great" to "GREAT LEAGUE",
        "ultra" to "ULTRA LEAGUE",
        "master" to "MASTER LEAGUE"
    )

    private val cacheLock = Any()
    @Volatile
    private var cacheHydrated = false
    private val cachedSnapshots = ConcurrentHashMap<String, GoBattleLogMetaSnapshot>()
    private val gson = Gson()

    fun buildSnapshotKey(normLeague: String, eloBucket: String): String {
        val cleanLg = OverlayService.normalizeLeagueKeyStatic(normLeague)
        val cleanB = eloBucket.trim().lowercase(Locale.ROOT).ifEmpty { "unranked" }
        return "$cleanLg|$cleanB"
    }

    fun isConnected(prefs: SharedPreferences): Boolean {
        val dec = OverlayService.decryptSecretWithKeystore(
            prefs.getString(OverlayService.PREFS_KEY_GBL_LOG_CONNECTED_ENC, null)
        )
        return dec == "1" || dec.equals("true", ignoreCase = true)
    }

    fun setConnected(prefs: SharedPreferences, connected: Boolean) {
        val enc = OverlayService.encryptSecretWithKeystore(if (connected) "1" else "0")
        prefs.edit().putString(OverlayService.PREFS_KEY_GBL_LOG_CONNECTED_ENC, enc).apply()
    }

    fun isAuthExpired(prefs: SharedPreferences): Boolean {
        if (!isConnected(prefs)) return false
        val dec = OverlayService.decryptSecretWithKeystore(
            prefs.getString(OverlayService.PREFS_KEY_GBL_LOG_AUTH_EXPIRED_ENC, null)
        )
        return dec == "1" || dec.equals("true", ignoreCase = true)
    }

    fun setAuthExpired(prefs: SharedPreferences, expired: Boolean) {
        val enc = OverlayService.encryptSecretWithKeystore(if (expired) "1" else "0")
        prefs.edit().putString(OverlayService.PREFS_KEY_GBL_LOG_AUTH_EXPIRED_ENC, enc).apply()
    }

    fun isSubActive(prefs: SharedPreferences): Boolean {
        val dec = OverlayService.decryptSecretWithKeystore(
            prefs.getString(OverlayService.PREFS_KEY_GBL_LOG_SUB_ACTIVE_ENC, null)
        )
        return dec == "1" || dec.equals("true", ignoreCase = true)
    }

    fun setSubActive(prefs: SharedPreferences, subActive: Boolean) {
        val enc = OverlayService.encryptSecretWithKeystore(if (subActive) "1" else "0")
        prefs.edit().putString(OverlayService.PREFS_KEY_GBL_LOG_SUB_ACTIVE_ENC, enc).apply()
    }

    fun getEnabledOpenLeagues(prefs: SharedPreferences): Set<String> {
        val raw = prefs.getString(OverlayService.PREFS_KEY_GBL_LOG_ENABLED_OPEN_LEAGUES, "great,ultra,master")
            ?: "great,ultra,master"
        return raw.split(',')
            .map { it.trim().lowercase(Locale.ROOT) }
            .filter { it in OPEN_SLUG_TO_LEAGUE.keys }
            .toSet()
    }

    fun setEnabledOpenLeagues(prefs: SharedPreferences, slugs: Set<String>) {
        val clean = slugs.map { it.trim().lowercase(Locale.ROOT) }
            .filter { it in OPEN_SLUG_TO_LEAGUE.keys }
            .sorted()
            .joinToString(",")
        prefs.edit().putString(OverlayService.PREFS_KEY_GBL_LOG_ENABLED_OPEN_LEAGUES, clean).apply()
    }

    fun getSyncCadenceHours(prefs: SharedPreferences): Int {
        val h = prefs.getInt(OverlayService.PREFS_KEY_GBL_LOG_SYNC_CADENCE_HOURS, 12)
        return if (h == 24) 24 else 12
    }

    fun setSyncCadenceHours(context: Context, prefs: SharedPreferences, hours: Int) {
        val clean = if (hours == 24) 24 else 12
        prefs.edit().putInt(OverlayService.PREFS_KEY_GBL_LOG_SYNC_CADENCE_HOURS, clean).apply()
        if (isConnected(prefs)) {
            schedulePeriodicSync(context, clean)
        }
    }

    fun getLastSyncMs(prefs: SharedPreferences): Long {
        return prefs.getLong(OverlayService.PREFS_KEY_GBL_LOG_LAST_SYNC_MS, 0L)
    }

    fun ensureCacheHydrated(filesDir: File?) {
        if (filesDir == null) return
        if (cacheHydrated) return
        synchronized(cacheLock) {
            if (cacheHydrated) return
            val file = File(filesDir, CACHE_FILENAME)
            if (file.exists()) {
                try {
                    val parsed = gson.fromJson(file.readText(Charsets.UTF_8), GoBattleLogMetaCacheFile::class.java)
                    if (parsed != null && parsed.snapshots.isNotEmpty()) {
                        cachedSnapshots.clear()
                        for ((k, v) in parsed.snapshots) {
                            if (k.isNotBlank()) cachedSnapshots[k] = v
                        }
                    }
                } catch (_: Exception) {}
            }
            cacheHydrated = true
        }
    }

    fun getActiveSnapshotsMap(): Map<String, GoBattleLogMetaSnapshot> {
        OverlayService.appContext?.filesDir?.let { ensureCacheHydrated(it) }
        return cachedSnapshots.entries
            .filter { !it.value.deleted && it.value.sampleSizeEstimate > 0 && it.value.fieldShares.isNotEmpty() }
            .associate { it.key to it.value }
    }

    fun getAllSnapshotsMapIncludingTombstones(): Map<String, GoBattleLogMetaSnapshot> {
        OverlayService.appContext?.filesDir?.let { ensureCacheHydrated(it) }
        return HashMap(cachedSnapshots)
    }

    private fun persistCacheLocked(filesDir: File, updatedAtMs: Long) {
        try {
            val payload = GoBattleLogMetaCacheFile(
                schemaVersion = 1,
                updatedAtMs = updatedAtMs,
                snapshots = HashMap(cachedSnapshots)
            )
            val tmp = File(filesDir, "$CACHE_FILENAME.tmp")
            val dest = File(filesDir, CACHE_FILENAME)
            tmp.writeText(gson.toJson(payload), Charsets.UTF_8)
            if (!tmp.renameTo(dest)) {
                dest.writeText(gson.toJson(payload), Charsets.UTF_8)
                tmp.delete()
            }
        } catch (_: Exception) {}
    }

    fun mergeExternalMetaSnapshots(
        filesDir: File,
        prefs: SharedPreferences,
        incoming: Map<String, GoBattleLogMetaSnapshot>,
        explicitUpdatedAtMs: Long? = null,
        replaceAll: Boolean = false
    ): Boolean {
        ensureCacheHydrated(filesDir)
        var mutated = false
        val nowMs = System.currentTimeMillis()
        synchronized(cacheLock) {
            if (replaceAll) {
                cachedSnapshots.clear()
                mutated = true
            }
            for ((rawKey, inc) in incoming) {
                val key = rawKey.trim()
                if (key.isEmpty()) continue
                val cur = cachedSnapshots[key]
                if (cur == null || inc.capturedAtMs >= cur.capturedAtMs) {
                    if (cur != inc) {
                        cachedSnapshots[key] = inc
                        mutated = true
                    }
                }
            }
            if (mutated) {
                val nextUpd = explicitUpdatedAtMs?.takeIf { it > 0L } ?: nowMs
                persistCacheLocked(filesDir, nextUpd)
                prefs.edit().putLong(OverlayService.PREFS_KEY_EXTERNAL_META_UPDATED_AT, nextUpd).apply()
            }
        }
        if (mutated) {
            OverlayService.simulationCacheEpoch++
            OverlayService.clearTeamAndMetaCachesStatic()
        }
        return mutated
    }

    fun clearAllSnapshotsAndDisconnect(context: Context, filesDir: File, prefs: SharedPreferences) {
        ensureCacheHydrated(filesDir)
        val nowMs = System.currentTimeMillis()
        synchronized(cacheLock) {
            val tombstones = LinkedHashMap<String, GoBattleLogMetaSnapshot>()
            for ((k, snap) in cachedSnapshots) {
                tombstones[k] = GoBattleLogMetaSnapshot(
                    league = snap.league,
                    cupKey = snap.cupKey,
                    eloBucket = snap.eloBucket,
                    minElo = snap.minElo,
                    maxElo = snap.maxElo,
                    capturedAtMs = maxOf(nowMs, snap.capturedAtMs + 1L),
                    sampleSizeEstimate = 0,
                    deleted = true
                )
            }
            cachedSnapshots.clear()
            cachedSnapshots.putAll(tombstones)
            persistCacheLocked(filesDir, nowMs)
        }
        setConnected(prefs, false)
        setAuthExpired(prefs, false)
        setSubActive(prefs, false)
        prefs.edit()
            .putLong(OverlayService.PREFS_KEY_EXTERNAL_META_UPDATED_AT, nowMs)
            .putLong(OverlayService.PREFS_KEY_GBL_LOG_LAST_SYNC_MS, 0L)
            .apply()
        cancelPeriodicSync(context)
        try {
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
        } catch (_: Exception) {}
        OverlayService.simulationCacheEpoch++
        OverlayService.clearTeamAndMetaCachesStatic()
    }

    fun getTargetBandsForElo(elo: Int): List<Pair<Int, Int>> {
        val base = (elo / 100) * 100
        return if (elo % 100 < 50) {
            listOf((base - 100).coerceAtLeast(1500) to base.coerceAtLeast(1600), base to (base + 100))
                .distinct()
        } else {
            listOf(base to (base + 100), (base + 100) to (base + 200))
        }
    }

    fun getTargetEloRangeLabelForUser(elo: Int?): String {
        val clean = elo?.takeIf { it in 300..3800 } ?: return "Unranked"
        val bands = getTargetBandsForElo(clean)
        return "${bands.first().first}–${bands.last().second}"
    }

    fun getCachedRankedEloSpanForLeague(league: String): Pair<Int, Int>? {
        val normLg = OverlayService.normalizeLeagueKeyStatic(league)
        val ranked = getActiveSnapshotsMap().values.filter { snap ->
            !snap.deleted &&
                snap.maxElo > 0 &&
                !snap.eloBucket.equals("unranked", ignoreCase = true) &&
                OverlayService.normalizeLeagueKeyStatic(snap.league).equals(normLg, ignoreCase = true)
        }
        if (ranked.isEmpty()) return null
        val minE = ranked.minOf { it.minElo }
        val maxE = ranked.maxOf { it.maxElo }
        return if (maxE > minE) minE to maxE else null
    }

    fun schedulePeriodicSync(context: Context, cadenceHours: Int) {
        val hours = if (cadenceHours == 24) 24L else 12L
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = PeriodicWorkRequestBuilder<GoBattleLogSyncWorker>(hours, TimeUnit.HOURS)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            WORK_NAME_PERIODIC,
            ExistingPeriodicWorkPolicy.UPDATE,
            req
        )
    }

    fun cancelPeriodicSync(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME_PERIODIC)
        WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME_IMMEDIATE)
    }

    fun enqueueImmediateSync(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = OneTimeWorkRequestBuilder<GoBattleLogSyncWorker>()
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_NAME_IMMEDIATE,
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    private fun normalizeAlphaNum(raw: String): String =
        raw.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]"), "")

    internal data class DiscoveredSlugOption(
        val slug: String,
        val league: String,
        val cup: String,
        val label: String
    )

    internal fun selectTargetSlugsToSync(
        prefs: SharedPreferences,
        discovered: List<DiscoveredSlugOption>
    ): List<Pair<String, String>> {
        val enabledOpen = getEnabledOpenLeagues(prefs)
        val pinnedRawJson = prefs.getString(OverlayService.PREFS_KEY_PINNED_GBL_METAS, "[]") ?: "[]"
        val pinnedIds: List<String> = try {
            gson.fromJson(pinnedRawJson, object : TypeToken<List<String>>() {}.type) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
        val catalog: List<OverlayService.Companion.LimitedMetaFormat> = OverlayService.getLimitedMetaCatalogStatic(prefs)
        val pinnedNormTokens = HashSet<String>()
        for (pid in pinnedIds) {
            pinnedNormTokens.add(normalizeAlphaNum(pid))
            catalog.firstOrNull { it.id.equals(pid, ignoreCase = true) }?.let { fmt ->
                pinnedNormTokens.add(normalizeAlphaNum(fmt.cup))
                pinnedNormTokens.add(normalizeAlphaNum(fmt.title))
                pinnedNormTokens.add(normalizeAlphaNum(fmt.leagueKey))
            }
        }

        val out = LinkedHashMap<String, String>()
        for (opt in discovered) {
            val lgSlug = opt.league.trim().lowercase(Locale.ROOT)
            val cupSlug = opt.cup.trim().lowercase(Locale.ROOT)
            if (cupSlug.isEmpty() || cupSlug == "open" || cupSlug == "classic") {
                if (lgSlug in enabledOpen) {
                    val normLeague = OPEN_SLUG_TO_LEAGUE[lgSlug] ?: continue
                    out[opt.slug] = normLeague
                }
            } else if (pinnedNormTokens.isNotEmpty()) {
                val cupNoDate = cupSlug.replace(Regex("\\d+$"), "")
                val cupTok = normalizeAlphaNum(cupNoDate)
                val labelTok = normalizeAlphaNum(opt.label)
                val matchedFormat = catalog.firstOrNull { fmt ->
                    fmt.id in pinnedIds && (
                        normalizeAlphaNum(fmt.cup) == cupTok ||
                            normalizeAlphaNum(fmt.cup) == normalizeAlphaNum(cupSlug) ||
                            (labelTok.isNotEmpty() && normalizeAlphaNum(fmt.title).contains(labelTok)) ||
                            (cupTok.isNotEmpty() && normalizeAlphaNum(fmt.title).contains(cupTok))
                        )
                }
                val directTokenMatch = (cupTok.isNotEmpty() && pinnedNormTokens.any { it.contains(cupTok) || cupTok.contains(it) }) ||
                    (labelTok.isNotEmpty() && pinnedNormTokens.any { it.contains(labelTok) || labelTok.contains(it) })
                if (matchedFormat != null) {
                    out[opt.slug] = OverlayService.normalizeLeagueKeyStatic(matchedFormat.leagueKey)
                } else if (directTokenMatch) {
                    val cpLabel = opt.label.trim().uppercase(Locale.ROOT)
                    if (cpLabel.isNotEmpty()) {
                        out[opt.slug] = OverlayService.normalizeLeagueKeyStatic(cpLabel)
                    }
                }
            }
        }
        // Fallback if DOM options haven't populated custom cups yet: always include enabled open leagues
        if (out.isEmpty()) {
            for (lgSlug in enabledOpen) {
                OPEN_SLUG_TO_LEAGUE[lgSlug]?.let { out[lgSlug] = it }
            }
        }
        return out.entries.map { it.key to it.value }
    }

    private data class ParsedRawRecord(
        val timeSec: Double,
        val rating: Int,
        val oppTeam: String
    )

    internal fun aggregateLeagueRecordsToSnapshots(
        cupSlug: String,
        normLeague: String,
        recordsJsonArray: String,
        seasonStartMs: Long,
        currentUserElo: Int?,
        existingSnapshots: Map<String, GoBattleLogMetaSnapshot>,
        nowMs: Long = System.currentTimeMillis()
    ): Map<String, GoBattleLogMetaSnapshot> {
        val rawArr = try {
            JsonParser.parseString(recordsJsonArray).asJsonArray
        } catch (_: Exception) {
            return emptyMap()
        }

        val seasonStartSec = seasonStartMs / 1000.0
        val nowSec = nowMs / 1000.0
        val parsed = ArrayList<ParsedRawRecord>(rawArr.size())
        for (el in rawArr) {
            if (!el.isJsonObject) continue
            val obj = el.asJsonObject
            val t = obj.get("time")?.takeIf { !it.isJsonNull }?.asDouble ?: continue
            if (seasonStartSec > 0.0 && t < seasonStartSec) continue
            val oppStr = obj.get("oppo_team")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
            if (oppStr.isEmpty()) continue
            val rating = obj.get("rating")?.takeIf { !it.isJsonNull }?.asInt ?: 0
            parsed.add(ParsedRawRecord(t, rating, oppStr))
        }
        if (parsed.isEmpty()) return emptyMap()

        val out = LinkedHashMap<String, GoBattleLogMetaSnapshot>()
        val cleanElo = currentUserElo?.takeIf { it in 300..3800 }

        fun buildBucketSnapshot(eloBucket: String, minElo: Int, maxElo: Int, bucketRecords: List<ParsedRawRecord>): GoBattleLogMetaSnapshot? {
            val newestFirst = bucketRecords.sortedByDescending { it.timeSec }.take(400)
            if (newestFirst.isEmpty()) return null

            val leadW = LinkedHashMap<String, Double>()
            val backW = LinkedHashMap<String, Double>()
            val fieldW = LinkedHashMap<String, Double>()
            val coreW = LinkedHashMap<Pair<String, String>, Double>()
            val leadBackW = LinkedHashMap<Pair<String, String>, Double>()
            var leadTot = 0.0
            var backTot = 0.0
            var fieldTot = 0.0
            var coreTot = 0.0
            var lbTot = 0.0
            var newestBattleMs = 0L

            for (r in newestFirst) {
                val ageDays = ((nowSec - r.timeSec) / 86400.0).coerceAtLeast(0.0)
                val w = exp(-ageDays / 10.0)
                val rMs = (r.timeSec * 1000.0).toLong()
                if (rMs > newestBattleMs) newestBattleMs = rMs

                val parts = r.oppTeam.split('/')
                val mons = parts.map { part ->
                    val spId = part.substringBefore(':').trim()
                    if (spId.isEmpty() || spId == "?") "" else OverlayService.canonicalizeMetaPokemonNameStatic(spId, normLeague)
                }
                val lead = mons.getOrNull(0).orEmpty()
                val b1 = mons.getOrNull(1).orEmpty()
                val b2 = mons.getOrNull(2).orEmpty()

                if (lead.isNotEmpty()) {
                    leadW[lead] = (leadW[lead] ?: 0.0) + w
                    leadTot += w
                    fieldW[lead] = (fieldW[lead] ?: 0.0) + w
                    fieldTot += w
                }
                for (b in listOf(b1, b2)) {
                    if (b.isNotEmpty()) {
                        backW[b] = (backW[b] ?: 0.0) + w
                        backTot += w
                        fieldW[b] = (fieldW[b] ?: 0.0) + w
                        fieldTot += w
                    }
                }
                val present = listOf(lead, b1, b2).filter { it.isNotEmpty() }.distinct()
                for (i in present.indices) {
                    for (j in (i + 1) until present.size) {
                        val a = present[i]
                        val b = present[j]
                        val pk = if (a.compareTo(b, ignoreCase = true) <= 0) a to b else b to a
                        coreW[pk] = (coreW[pk] ?: 0.0) + w
                        coreTot += w
                    }
                }
                if (lead.isNotEmpty()) {
                    for (b in listOf(b1, b2).distinct()) {
                        if (b.isNotEmpty() && !b.equals(lead, ignoreCase = true)) {
                            val lbk = lead to b
                            leadBackW[lbk] = (leadBackW[lbk] ?: 0.0) + w
                            lbTot += w
                        }
                    }
                }
            }
            if (fieldTot <= 0.0) return null

            fun topShares(m: Map<String, Double>, tot: Double, limit: Int): Map<String, Double> {
                if (tot <= 0.0) return emptyMap()
                return m.entries
                    .sortedByDescending { it.value }
                    .take(limit)
                    .associate { it.key to ((it.value / tot) * 10000.0).toInt() / 10000.0 }
            }

            val topCores = if (coreTot > 0.0) {
                coreW.entries
                    .sortedByDescending { it.value }
                    .take(40)
                    .map { GoBattleLogCorePair(it.key.first, it.key.second, ((it.value / coreTot) * 10000.0).toInt() / 10000.0) }
            } else emptyList()

            val topLeadBacks = if (lbTot > 0.0) {
                leadBackW.entries
                    .sortedByDescending { it.value }
                    .take(40)
                    .map { GoBattleLogLeadBackPair(it.key.first, it.key.second, ((it.value / lbTot) * 10000.0).toInt() / 10000.0) }
            } else emptyList()

            // Build up to 14 UTC daily thin slices (strictly clamped >= seasonStartMs for rollover-day safety)
            val utcDayFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val dayBuckets = LinkedHashMap<String, MutableList<ParsedRawRecord>>()
            for (r in bucketRecords) {
                val rMs = (r.timeSec * 1000.0).toLong()
                if (seasonStartMs > 0L && rMs < seasonStartMs) continue
                val dKey = utcDayFmt.format(Date(rMs))
                dayBuckets.getOrPut(dKey) { ArrayList() }.add(r)
            }
            val sliceMap = LinkedHashMap<String, GoBattleLogDailySlice>()
            val existingKey = buildSnapshotKey(normLeague, eloBucket)
            val prevSlices = existingSnapshots[existingKey]?.dailyHistory.orEmpty()
            val cutoff16dMs = nowMs - 16L * 86_400_000L
            for (ps in prevSlices) {
                if (ps.dayKey.isBlank() || ps.sampleSize <= 0) continue
                if (seasonStartMs > 0L && ps.sliceEndMs > 0L && ps.sliceEndMs <= seasonStartMs) continue
                if (ps.sliceEndMs in 1 until cutoff16dMs) continue
                sliceMap[ps.dayKey] = ps
            }
            for ((dKey, recsInDay) in dayBuckets) {
                val sLeadW = LinkedHashMap<String, Double>()
                val sBackW = LinkedHashMap<String, Double>()
                val sFieldW = LinkedHashMap<String, Double>()
                val sCoreW = LinkedHashMap<Pair<String, String>, Double>()
                var sLeadTot = 0.0
                var sBackTot = 0.0
                var sFieldTot = 0.0
                var sCoreTot = 0.0
                var minSliceMs = Long.MAX_VALUE
                var maxSliceMs = 0L
                for (r in recsInDay) {
                    val rMs = (r.timeSec * 1000.0).toLong()
                    if (rMs < minSliceMs) minSliceMs = rMs
                    if (rMs > maxSliceMs) maxSliceMs = rMs
                    val parts = r.oppTeam.split('/')
                    val mons = parts.map { part ->
                        val spId = part.substringBefore(':').trim()
                        if (spId.isEmpty() || spId == "?") "" else OverlayService.canonicalizeMetaPokemonNameStatic(spId, normLeague)
                    }
                    val lead = mons.getOrNull(0).orEmpty()
                    val b1 = mons.getOrNull(1).orEmpty()
                    val b2 = mons.getOrNull(2).orEmpty()
                    if (lead.isNotEmpty()) {
                        sLeadW[lead] = (sLeadW[lead] ?: 0.0) + 1.0
                        sLeadTot += 1.0
                        sFieldW[lead] = (sFieldW[lead] ?: 0.0) + 1.0
                        sFieldTot += 1.0
                    }
                    for (b in listOf(b1, b2)) {
                        if (b.isNotEmpty()) {
                            sBackW[b] = (sBackW[b] ?: 0.0) + 1.0
                            sBackTot += 1.0
                            sFieldW[b] = (sFieldW[b] ?: 0.0) + 1.0
                            sFieldTot += 1.0
                        }
                    }
                    val present = listOf(lead, b1, b2).filter { it.isNotEmpty() }.distinct()
                    for (i in present.indices) {
                        for (j in (i + 1) until present.size) {
                            val a = present[i]
                            val b = present[j]
                            val pk = if (a.compareTo(b, ignoreCase = true) <= 0) a to b else b to a
                            sCoreW[pk] = (sCoreW[pk] ?: 0.0) + 1.0
                            sCoreTot += 1.0
                        }
                    }
                }
                if (sFieldTot > 0.0) {
                    val sliceCores = if (sCoreTot > 0.0) {
                        sCoreW.entries
                            .sortedByDescending { it.value }
                            .take(12)
                            .map { GoBattleLogCorePair(it.key.first, it.key.second, ((it.value / sCoreTot) * 10000.0).toInt() / 10000.0) }
                    } else emptyList()
                    sliceMap[dKey] = GoBattleLogDailySlice(
                        dayKey = dKey,
                        sliceStartMs = if (minSliceMs == Long.MAX_VALUE) 0L else minSliceMs,
                        sliceEndMs = maxSliceMs,
                        seasonStartMs = seasonStartMs,
                        sampleSize = recsInDay.size,
                        leadShares = topShares(sLeadW, sLeadTot, 20),
                        backShares = topShares(sBackW, sBackTot, 20),
                        fieldShares = topShares(sFieldW, sFieldTot, 35),
                        corePairs = sliceCores
                    )
                }
            }
            val finalDailyHistory = sliceMap.values
                .sortedWith(compareByDescending<GoBattleLogDailySlice> { it.sliceEndMs }.thenByDescending { it.dayKey })
                .take(14)

            return GoBattleLogMetaSnapshot(
                league = normLeague,
                cupKey = cupSlug,
                eloBucket = eloBucket,
                minElo = minElo,
                maxElo = maxElo,
                capturedAtMs = nowMs,
                newestBattleMs = newestBattleMs,
                seasonStartMs = seasonStartMs,
                sampleSizeEstimate = newestFirst.size,
                leadShares = topShares(leadW, leadTot, 100),
                backShares = topShares(backW, backTot, 100),
                fieldShares = topShares(fieldW, fieldTot, 100),
                corePairs = topCores,
                leadBackPairs = topLeadBacks,
                dailyHistory = finalDailyHistory,
                sourceMethod = "league_history_json_auth",
                deleted = false
            )
        }

        if (cleanElo == null) {
            // Unranked-only before ELO is established
            val unrankedRecs = parsed.filter { it.rating == 0 }
            buildBucketSnapshot("unranked", 0, 0, unrankedRecs)?.let { snap ->
                out[buildSnapshotKey(normLeague, "unranked")] = snap
            }
        } else {
            // Ranked-only after ELO is established: 2 centered 100-ELO bands (+ early-season <30 backstop)
            val targetBands = getTargetBandsForElo(cleanElo).toMutableList()
            val byRating = parsed.filter { it.rating > 0 }.groupBy { it.rating }
            var combinedCount = targetBands.sumOf { (minE, _) -> byRating[minE]?.size ?: 0 }
            if (combinedCount < 30) {
                val adjacent = byRating.keys
                    .filter { r -> targetBands.none { it.first == r } && kotlin.math.abs((r + 50) - cleanElo) <= 350 }
                    .sortedBy { r -> kotlin.math.abs((r + 50) - cleanElo) }
                for (adj in adjacent) {
                    targetBands.add(adj to (adj + 100))
                    combinedCount += (byRating[adj]?.size ?: 0)
                    if (combinedCount >= 30) break
                }
            }
            val selectedBuckets = HashSet<String>()
            for ((minE, maxE) in targetBands.distinct()) {
                val bucketName = "$minE-$maxE"
                val recsForBand = byRating[minE].orEmpty()
                buildBucketSnapshot(bucketName, minE, maxE, recsForBand)?.let { snap ->
                    val k = buildSnapshotKey(normLeague, bucketName)
                    out[k] = snap
                    selectedBuckets.add(k)
                }
            }
            // Tombstone stale Unranked or out-of-window bands for this league so D1 stays lean
            for ((k, oldSnap) in existingSnapshots) {
                if (!oldSnap.deleted &&
                    OverlayService.normalizeLeagueKeyStatic(oldSnap.league).equals(normLeague, ignoreCase = true) &&
                    k !in selectedBuckets
                ) {
                    out[k] = GoBattleLogMetaSnapshot(
                        league = normLeague,
                        cupKey = cupSlug,
                        eloBucket = oldSnap.eloBucket,
                        minElo = oldSnap.minElo,
                        maxElo = oldSnap.maxElo,
                        capturedAtMs = maxOf(nowMs, oldSnap.capturedAtMs + 1L),
                        sampleSizeEstimate = 0,
                        deleted = true
                    )
                }
            }
        }
        return out
    }

    fun exportSnapshotsToJsonString(): String {
        val active = getActiveSnapshotsMap().values.sortedWith(
            compareBy<GoBattleLogMetaSnapshot> { it.league }.thenBy { it.minElo }
        )
        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val wrapper = mapOf(
            "schemaVersion" to 1,
            "exportedAtIso" to isoFmt.format(Date()),
            "snapshots" to active
        )
        return Gson().newBuilder().setPrettyPrinting().create().toJson(wrapper)
    }

    fun exportSnapshotsToCsvString(): String {
        val active = getActiveSnapshotsMap().values.sortedWith(
            compareBy<GoBattleLogMetaSnapshot> { it.league }.thenBy { it.minElo }
        )
        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        fun esc(v: Any?): String {
            val s = v?.toString().orEmpty()
            return if (s.contains(',') || s.contains('"') || s.contains('\n')) "\"${s.replace("\"", "\"\"")}\"" else s
        }
        val sb = StringBuilder()
        sb.appendLine("league,elo_bucket,min_elo,max_elo,sample_size,captured_at_iso,species,field_pct,lead_pct,back_pct")
        for (snap in active) {
            val iso = if (snap.capturedAtMs > 0L) isoFmt.format(Date(snap.capturedAtMs)) else ""
            for ((sp, fSh) in snap.fieldShares.entries.sortedByDescending { it.value }) {
                val lSh = snap.leadShares[sp] ?: 0.0
                val bSh = snap.backShares[sp] ?: 0.0
                sb.appendLine(
                    listOf(
                        esc(snap.league),
                        esc(snap.eloBucket),
                        snap.minElo,
                        snap.maxElo,
                        snap.sampleSizeEstimate,
                        esc(iso),
                        esc(sp),
                        String.format(Locale.US, "%.2f", fSh * 100.0),
                        String.format(Locale.US, "%.2f", lSh * 100.0),
                        String.format(Locale.US, "%.2f", bSh * 100.0)
                    ).joinToString(",")
                )
            }
        }
        if (active.any { it.corePairs.isNotEmpty() }) {
            sb.appendLine()
            sb.appendLine("# CORES")
            sb.appendLine("league,elo_bucket,min_elo,max_elo,sample_size,mon_a,mon_b,share_pct")
            for (snap in active) {
                for (c in snap.corePairs) {
                    sb.appendLine(
                        listOf(
                            esc(snap.league),
                            esc(snap.eloBucket),
                            snap.minElo,
                            snap.maxElo,
                            snap.sampleSizeEstimate,
                            esc(c.a),
                            esc(c.b),
                            String.format(Locale.US, "%.2f", c.share * 100.0)
                        ).joinToString(",")
                    )
                }
            }
        }
        if (active.any { it.leadBackPairs.isNotEmpty() }) {
            sb.appendLine()
            sb.appendLine("# LEAD_BACK")
            sb.appendLine("league,elo_bucket,min_elo,max_elo,sample_size,lead,back,share_pct")
            for (snap in active) {
                for (lb in snap.leadBackPairs) {
                    sb.appendLine(
                        listOf(
                            esc(snap.league),
                            esc(snap.eloBucket),
                            snap.minElo,
                            snap.maxElo,
                            snap.sampleSizeEstimate,
                            esc(lb.lead),
                            esc(lb.back),
                            String.format(Locale.US, "%.2f", lb.share * 100.0)
                        ).joinToString(",")
                    )
                }
            }
        }
        return sb.toString()
    }

    private fun splitCsvLineSimple(line: String): List<String> {
        val out = mutableListOf<String>()
        val cur = StringBuilder()
        var inQuotes = false
        var i = 0
        while (i < line.length) {
            val ch = line[i]
            if (inQuotes) {
                if (ch == '"' && i + 1 < line.length && line[i + 1] == '"') {
                    cur.append('"')
                    i += 2
                    continue
                } else if (ch == '"') {
                    inQuotes = false
                } else {
                    cur.append(ch)
                }
            } else {
                when (ch) {
                    '"' -> inQuotes = true
                    ',' -> {
                        out.add(cur.toString().trim())
                        cur.setLength(0)
                    }
                    else -> cur.append(ch)
                }
            }
            i++
        }
        out.add(cur.toString().trim())
        return out
    }

    fun parseAndImportSnapshotsContent(
        rawText: String,
        filesDir: File,
        prefs: SharedPreferences
    ): Pair<Int, String?> {
        val txt = rawText.trim()
        if (txt.isEmpty()) return 0 to "Empty file or input."
        val incoming = LinkedHashMap<String, GoBattleLogMetaSnapshot>()

        fun canonSpecies(raw: String, lg: String): String {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) return ""
            return OverlayService.canonicalizeMetaPokemonNameStatic(trimmed, lg).ifBlank { trimmed }
        }

        if (txt.startsWith("{") || txt.startsWith("[")) {
            try {
                val snapType = object : TypeToken<GoBattleLogMetaSnapshot>() {}.type
                val parsedEl = JsonParser.parseString(txt)
                val candidates = mutableListOf<GoBattleLogMetaSnapshot>()
                if (parsedEl.isJsonArray) {
                    for (el in parsedEl.asJsonArray) {
                        if (el.isJsonObject && el.asJsonObject.has("fieldShares")) {
                            candidates.add(gson.fromJson(el, snapType))
                        }
                    }
                } else if (parsedEl.isJsonObject) {
                    val obj = parsedEl.asJsonObject
                    val snapField = obj.get("snapshots")
                    if (snapField != null && snapField.isJsonArray) {
                        for (el in snapField.asJsonArray) {
                            if (el.isJsonObject) candidates.add(gson.fromJson(el, snapType))
                        }
                    } else if (snapField != null && snapField.isJsonObject) {
                        for ((_, el) in snapField.asJsonObject.entrySet()) {
                            if (el.isJsonObject) candidates.add(gson.fromJson(el, snapType))
                        }
                    } else if (obj.has("fieldShares") && obj.has("league")) {
                        candidates.add(gson.fromJson(obj, snapType))
                    }
                }
                if (candidates.isEmpty()) {
                    return 0 to "No valid GO Battle Log snapshot objects found in JSON."
                }
                for (rawSnap in candidates) {
                    val normLg = OverlayService.normalizeLeagueKeyStatic(rawSnap.league.ifBlank { "GREAT LEAGUE" })
                    val eloB = rawSnap.eloBucket.ifBlank { if (rawSnap.maxElo > 0) "${rawSnap.minElo}-${rawSnap.maxElo}" else "unranked" }.lowercase(Locale.ROOT)
                    val key = buildSnapshotKey(normLg, eloB)
                    fun normMap(src: Map<String, Double>): Map<String, Double> {
                        val acc = LinkedHashMap<String, Double>()
                        for ((k, v) in src) {
                            val c = canonSpecies(k, normLg)
                            if (c.isNotEmpty() && v > 0.0) {
                                val pct = if (v > 1.0) v / 100.0 else v
                                acc[c] = (acc[c] ?: 0.0) + pct
                            }
                        }
                        return acc
                    }
                    incoming[key] = rawSnap.copy(
                        league = normLg,
                        cupKey = rawSnap.cupKey.ifBlank { normLg.lowercase(Locale.ROOT) },
                        eloBucket = eloB,
                        capturedAtMs = if (rawSnap.capturedAtMs > 0L) rawSnap.capturedAtMs else System.currentTimeMillis(),
                        sampleSizeEstimate = rawSnap.sampleSizeEstimate.coerceAtLeast(1),
                        leadShares = normMap(rawSnap.leadShares),
                        backShares = normMap(rawSnap.backShares),
                        fieldShares = normMap(rawSnap.fieldShares),
                        corePairs = rawSnap.corePairs.mapNotNull { c ->
                            val ca = canonSpecies(c.a, normLg)
                            val cb = canonSpecies(c.b, normLg)
                            if (ca.isNotEmpty() && cb.isNotEmpty() && c.share > 0.0) GoBattleLogCorePair(ca, cb, if (c.share > 1.0) c.share / 100.0 else c.share) else null
                        },
                        leadBackPairs = rawSnap.leadBackPairs.mapNotNull { lb ->
                            val cl = canonSpecies(lb.lead, normLg)
                            val cb = canonSpecies(lb.back, normLg)
                            if (cl.isNotEmpty() && cb.isNotEmpty() && lb.share > 0.0) GoBattleLogLeadBackPair(cl, cb, if (lb.share > 1.0) lb.share / 100.0 else lb.share) else null
                        },
                        sourceMethod = rawSnap.sourceMethod.ifBlank { "json_import" },
                        deleted = false
                    )
                }
            } catch (e: Exception) {
                return 0 to "Invalid JSON: ${e.message}"
            }
        } else {
            val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            var section = "species"
            var headerSeen = false
            val leadAcc = LinkedHashMap<String, MutableMap<String, Double>>()
            val backAcc = LinkedHashMap<String, MutableMap<String, Double>>()
            val fieldAcc = LinkedHashMap<String, MutableMap<String, Double>>()
            val coresAcc = LinkedHashMap<String, MutableList<GoBattleLogCorePair>>()
            val lbAcc = LinkedHashMap<String, MutableList<GoBattleLogLeadBackPair>>()
            val baseSnaps = LinkedHashMap<String, GoBattleLogMetaSnapshot>()

            for (rawLine in txt.lineSequence()) {
                val ln = rawLine.trim()
                if (ln.isEmpty()) continue
                if (ln.startsWith("# CORES")) {
                    section = "cores"
                    headerSeen = false
                    continue
                }
                if (ln.startsWith("# LEAD_BACK")) {
                    section = "lead_back"
                    headerSeen = false
                    continue
                }
                if (ln.startsWith("#")) continue
                val cols = splitCsvLineSimple(ln)
                if (!headerSeen && (cols.firstOrNull() ?: "").contains("league", ignoreCase = true)) {
                    headerSeen = true
                    continue
                }
                if (cols.size < 7) continue
                val normLg = OverlayService.normalizeLeagueKeyStatic(cols[0].ifBlank { "GREAT LEAGUE" })
                val eloB = cols[1].trim().lowercase(Locale.ROOT).ifEmpty { "unranked" }
                val minE = cols[2].toIntOrNull() ?: 0
                val maxE = cols[3].toIntOrNull() ?: 0
                val sampleSz = (cols[4].toIntOrNull() ?: 0).coerceAtLeast(1)
                val key = buildSnapshotKey(normLg, eloB)
                if (!baseSnaps.containsKey(key)) {
                    baseSnaps[key] = GoBattleLogMetaSnapshot(
                        league = normLg,
                        cupKey = normLg.lowercase(Locale.ROOT),
                        eloBucket = eloB,
                        minElo = minE,
                        maxElo = maxE,
                        capturedAtMs = System.currentTimeMillis(),
                        sampleSizeEstimate = sampleSz,
                        sourceMethod = "csv_import",
                        deleted = false
                    )
                    leadAcc[key] = LinkedHashMap()
                    backAcc[key] = LinkedHashMap()
                    fieldAcc[key] = LinkedHashMap()
                    coresAcc[key] = mutableListOf()
                    lbAcc[key] = mutableListOf()
                }
                when {
                    section == "species" && cols.size >= 10 -> {
                        val parsedDate = try { isoFmt.parse(cols[5])?.time ?: 0L } catch (_: Exception) { 0L }
                        if (parsedDate > 0L) {
                            baseSnaps[key] = baseSnaps[key]!!.copy(capturedAtMs = parsedDate)
                        }
                        val sp = canonSpecies(cols[6], normLg)
                        val fPct = cols[7].toDoubleOrNull() ?: 0.0
                        val lPct = cols[8].toDoubleOrNull() ?: 0.0
                        val bPct = cols[9].toDoubleOrNull() ?: 0.0
                        if (sp.isNotEmpty() && fPct > 0.0) {
                            fieldAcc[key]!![sp] = fPct / 100.0
                            if (lPct > 0.0) leadAcc[key]!![sp] = lPct / 100.0
                            if (bPct > 0.0) backAcc[key]!![sp] = bPct / 100.0
                        }
                    }
                    section == "cores" && cols.size >= 8 -> {
                        val a = canonSpecies(cols[5], normLg)
                        val b = canonSpecies(cols[6], normLg)
                        val sh = cols[7].toDoubleOrNull() ?: 0.0
                        if (a.isNotEmpty() && b.isNotEmpty() && sh > 0.0) {
                            coresAcc[key]!!.add(GoBattleLogCorePair(a, b, sh / 100.0))
                        }
                    }
                    section == "lead_back" && cols.size >= 8 -> {
                        val l = canonSpecies(cols[5], normLg)
                        val b = canonSpecies(cols[6], normLg)
                        val sh = cols[7].toDoubleOrNull() ?: 0.0
                        if (l.isNotEmpty() && b.isNotEmpty() && sh > 0.0) {
                            lbAcc[key]!!.add(GoBattleLogLeadBackPair(l, b, sh / 100.0))
                        }
                    }
                }
            }
            for ((key, base) in baseSnaps) {
                incoming[key] = base.copy(
                    leadShares = leadAcc[key].orEmpty(),
                    backShares = backAcc[key].orEmpty(),
                    fieldShares = fieldAcc[key].orEmpty(),
                    corePairs = coresAcc[key].orEmpty(),
                    leadBackPairs = lbAcc[key].orEmpty()
                )
            }
            if (incoming.isEmpty()) {
                return 0 to "No valid CSV snapshot rows found."
            }
        }
        mergeExternalMetaSnapshots(filesDir, prefs, incoming)
        return incoming.size to null
    }

    private fun buildExtractorScript(targetSlugsJson: String?): String {
        val targetArg = targetSlugsJson ?: "null"
        return """
            (function() {
              if (window.__sspvpGblHooked) return;
              window.__sspvpGblHooked = true;
              var explicitTargets = $targetArg;
              var startedExtraction = false;

              function readOptions() {
                var opts = [];
                var lgSel = document.getElementById('league');
                var cupSel = document.getElementById('cup');
                var curLg = lgSel ? String(lgSel.value || 'great').toLowerCase() : 'great';
                var lgs = lgSel ? Array.from(lgSel.options).map(function(o){ return String(o.value || '').toLowerCase(); }).filter(Boolean) : ['great','ultra','master'];
                var cups = cupSel ? Array.from(cupSel.options).map(function(o){ return { value: String(o.value || '').toLowerCase(), label: String(o.label || o.textContent || o.value || '').trim() }; }).filter(function(c){ return c.value; }) : [{ value: 'open', label: 'Open' }];
                lgs.forEach(function(lg) {
                  opts.push({ slug: lg, league: lg, cup: 'open', label: lg });
                });
                cups.forEach(function(c) {
                  if (c.value !== 'open' && c.value !== 'classic') {
                    opts.push({ slug: curLg + '-' + c.value, league: curLg, cup: c.value, label: c.label });
                  }
                });
                return opts;
              }

              async function runExtraction(user) {
                if (startedExtraction) return;
                startedExtraction = true;
                try {
                  var token = await user.getIdToken(true);
                  var headers = { 'Authorization': 'Bearer ' + token };
                  var accRes = await fetch('/user/access', { headers: headers });
                  var subActive = false;
                  if (accRes.ok) {
                    var accJson = await accRes.json();
                    subActive = Boolean(accJson && accJson.sub_active);
                  }
                  var targetsJson = explicitTargets;
                  if (!targetsJson && window.SilphScopeGblBridge && window.SilphScopeGblBridge.resolveTargetSlugsJson) {
                    var opts = readOptions();
                    targetsJson = JSON.parse(window.SilphScopeGblBridge.resolveTargetSlugsJson(JSON.stringify(opts)));
                  }
                  if (!Array.isArray(targetsJson) || targetsJson.length === 0) {
                    targetsJson = [{ slug: 'great', league: 'GREAT LEAGUE' }, { slug: 'ultra', league: 'ULTRA LEAGUE' }, { slug: 'master', league: 'MASTER LEAGUE' }];
                  }
                  var results = [];
                  for (var i = 0; i < targetsJson.length; i++) {
                    var item = targetsJson[i];
                    var url = '/league_history?league=' + encodeURIComponent(item.slug) + '&n=5000&start_mmr=0&end_mmr=3500';
                    var r = await fetch(url, { headers: headers });
                    if (r.status === 401 || r.status === 403) {
                      window.SilphScopeGblBridge.onAuthExpired('http_' + r.status);
                      return;
                    }
                    if (!r.ok) continue;
                    var j = await r.json();
                    if (!j || j.status !== 'success') continue;
                    var recs = j.records;
                    if (typeof recs === 'string') {
                      var r2 = await fetch(recs);
                      if (!r2.ok) continue;
                      var j2 = await r2.json();
                      recs = (j2 && j2.records) ? j2.records : [];
                    }
                    if (Array.isArray(recs) && recs.length > 0) {
                      results.push({ slug: item.slug, league: item.league, records: recs });
                    }
                  }
                  window.SilphScopeGblBridge.onExtractionSuccess(Boolean(subActive), JSON.stringify(results));
                } catch (err) {
                  window.SilphScopeGblBridge.onExtractionError(String(err && err.message ? err.message : err));
                }
              }

              var checks = 0;
              var timer = setInterval(function() {
                checks++;
                try {
                  if (window.firebase && typeof firebase.auth === 'function') {
                    var auth = firebase.auth();
                    if (auth && auth.currentUser) {
                      clearInterval(timer);
                      runExtraction(auth.currentUser);
                      return;
                    }
                    if (!window.__sspvpAuthListenerAdded && auth && typeof auth.onAuthStateChanged === 'function') {
                      window.__sspvpAuthListenerAdded = true;
                      auth.onAuthStateChanged(function(u) {
                        if (u) {
                          clearInterval(timer);
                          runExtraction(u);
                        } else if (checks > 25 && explicitTargets !== null) {
                          clearInterval(timer);
                          window.SilphScopeGblBridge.onAuthExpired('firebase_signed_out');
                        }
                      });
                    }
                  }
                  if (checks > 35 && explicitTargets !== null) {
                    clearInterval(timer);
                    window.SilphScopeGblBridge.onAuthExpired('firebase_auth_timeout');
                  }
                } catch (e) {}
              }, 300);
            })();
        """.trimIndent()
    }

    @Keep
    private class GoBattleLogJsBridge(
        private val prefs: SharedPreferences,
        private val onSlugsResolved: (String) -> String,
        private val onSuccess: (Boolean, String) -> Unit,
        private val onAuthExpired: (String) -> Unit,
        private val onError: (String) -> Unit
    ) {
        @Keep
        @JavascriptInterface
        fun resolveTargetSlugsJson(discoveredOptsJson: String): String {
            return onSlugsResolved(discoveredOptsJson)
        }

        @Keep
        @JavascriptInterface
        fun onExtractionSuccess(subActive: Boolean, resultsJson: String) {
            onSuccess(subActive, resultsJson)
        }

        @Keep
        @JavascriptInterface
        fun onAuthExpired(reason: String) {
            onAuthExpired(reason)
        }

        @Keep
        @JavascriptInterface
        fun onExtractionError(message: String) {
            onError(message)
        }
    }

    private fun isAllowedTopLevelUrl(uri: Uri?): Boolean {
        if (uri == null) return false
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return false
        if (scheme != "https") return false
        val host = uri.host?.lowercase(Locale.ROOT) ?: return false
        return host in ALLOWED_TOP_LEVEL_HOSTS
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureHardenedWebView(webView: WebView) {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(false)
        }
        val cm = CookieManager.getInstance()
        cm.setAcceptCookie(true)
        cm.setAcceptThirdPartyCookies(webView, true)
    }

    private fun processExtractedPayload(
        context: Context,
        prefs: SharedPreferences,
        subActive: Boolean,
        resultsJson: String
    ): Pair<Int, Int> {
        val seasonStartMs = OverlayService.loadCurrentSeasonStartMsStatic(prefs)
        val curElo = OverlayService.getCurrentUserEloStatic(prefs)
        val arr: JsonArray = try {
            JsonParser.parseString(resultsJson).asJsonArray
        } catch (_: Exception) {
            return 0 to 0
        }
        val existingAll = getAllSnapshotsMapIncludingTombstones()
        val combinedNew = LinkedHashMap<String, GoBattleLogMetaSnapshot>()
        var totalBattlesCounted = 0
        var activeBucketCount = 0
        val nowMs = System.currentTimeMillis()
        for (el in arr) {
            if (!el.isJsonObject) continue
            val obj = el.asJsonObject
            val slug = obj.get("slug")?.asString?.trim().orEmpty()
            val normLg = obj.get("league")?.asString?.trim().orEmpty()
            val recsArr = obj.get("records")?.takeIf { it.isJsonArray }?.toString() ?: continue
            if (slug.isEmpty() || normLg.isEmpty()) continue
            val leagueSnaps = aggregateLeagueRecordsToSnapshots(
                cupSlug = slug,
                normLeague = normLg,
                recordsJsonArray = recsArr,
                seasonStartMs = seasonStartMs,
                currentUserElo = curElo,
                existingSnapshots = existingAll,
                nowMs = nowMs
            )
            combinedNew.putAll(leagueSnaps)
        }
        for (s in combinedNew.values) {
            if (!s.deleted) {
                activeBucketCount++
                totalBattlesCounted += s.sampleSizeEstimate
            }
        }
        if (combinedNew.isNotEmpty()) {
            mergeExternalMetaSnapshots(context.filesDir, prefs, combinedNew, explicitUpdatedAtMs = nowMs)
        }
        setConnected(prefs, true)
        setAuthExpired(prefs, false)
        setSubActive(prefs, subActive)
        prefs.edit().putLong(OverlayService.PREFS_KEY_GBL_LOG_LAST_SYNC_MS, nowMs).apply()
        schedulePeriodicSync(context, getSyncCadenceHours(prefs))
        try {
            CookieManager.getInstance().flush()
        } catch (_: Exception) {}
        return activeBucketCount to totalBattlesCounted
    }

    fun showGoBattleLogAuthDialog(
        activity: Activity,
        prefs: SharedPreferences,
        onCompleted: (Boolean, String) -> Unit
    ) {
        val mainHandler = Handler(Looper.getMainLooper())
        val density = activity.resources.displayMetrics.density
        val pad = (12 * density).toInt()

        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        val statusTv = TextView(activity).apply {
            text = "Sign in to GO Battle Log below (sessions stay inside Android's encrypted WebView IndexedDB; passwords are never read or stored)."
            textSize = 12f
            setTextColor(Color.parseColor("#CBD5E1"))
            setPadding(0, 0, 0, (8 * density).toInt())
        }
        val progress = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        }
        val webView = WebView(activity).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (440 * density).toInt()
            )
        }
        root.addView(statusTv)
        root.addView(progress)
        root.addView(webView)

        var dialogRef: AlertDialog? = null
        var finished = false

        fun cleanupAndFinish(ok: Boolean, msg: String) {
            if (finished) return
            finished = true
            mainHandler.post {
                try {
                    webView.stopLoading()
                    webView.loadUrl("about:blank")
                    (webView.parent as? ViewGroup)?.removeView(webView)
                    webView.destroy()
                } catch (_: Exception) {}
                try {
                    dialogRef?.dismiss()
                } catch (_: Exception) {}
                onCompleted(ok, msg)
            }
        }

        configureHardenedWebView(webView)
        val bridge = GoBattleLogJsBridge(
            prefs = prefs,
            onSlugsResolved = { optsJson ->
                val discovered = try {
                    gson.fromJson<List<DiscoveredSlugOption>>(
                        optsJson,
                        object : TypeToken<List<DiscoveredSlugOption>>() {}.type
                    ) ?: emptyList()
                } catch (_: Exception) {
                    emptyList()
                }
                val targets = selectTargetSlugsToSync(prefs, discovered).map { (slug, lg) ->
                    mapOf("slug" to slug, "league" to lg)
                }
                mainHandler.post {
                    statusTv.text = "Authenticated! Syncing ${targets.size} active league/cup feed(s)…"
                }
                gson.toJson(targets)
            },
            onSuccess = { subActive, resultsJson ->
                Thread {
                    val (buckets, battles) = processExtractedPayload(activity.applicationContext, prefs, subActive, resultsJson)
                    val rangeLabel = getTargetEloRangeLabelForUser(OverlayService.getCurrentUserEloStatic(prefs))
                    val tierTag = if (subActive) "Premium" else "Standard"
                    cleanupAndFinish(
                        buckets > 0,
                        if (buckets > 0) {
                            "Synced $buckets ELO bracket snapshot(s) ($battles battles, $rangeLabel, $tierTag)"
                        } else {
                            "Signed in, but no matching current-season battles found for your selected leagues/ELO ($rangeLabel)."
                        }
                    )
                }.start()
            },
            onAuthExpired = { reason ->
                mainHandler.post {
                    statusTv.text = "Waiting for sign-in ($reason)…"
                }
            },
            onError = { err ->
                cleanupAndFinish(false, "GO Battle Log sync failed: $err")
            }
        )
        webView.addJavascriptInterface(bridge, "SilphScopeGblBridge")
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url
                return !isAllowedTopLevelUrl(uri)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                progress.visibility = View.GONE
                val u = url?.lowercase(Locale.ROOT).orEmpty()
                if (u.startsWith("https://gobattlelog.com") || u.startsWith("https://www.gobattlelog.com")) {
                    view?.evaluateJavascript(buildExtractorScript(null), null)
                }
            }
        }

        val dialog = AlertDialog.Builder(activity)
            .setTitle("🌐 GO Battle Log ELO Meta Sign-In")
            .setView(root)
            .setNegativeButton("Cancel") { _, _ ->
                cleanupAndFinish(false, "Cancelled")
            }
            .setOnCancelListener {
                cleanupAndFinish(false, "Cancelled")
            }
            .create()
        dialogRef = dialog
        dialog.show()
        webView.loadUrl(BASE_URL)
    }

    internal suspend fun syncInOffscreenWebView(
        context: Context,
        prefs: SharedPreferences
    ): Pair<Boolean, String> {
        val resultDeferred = CompletableDeferred<Pair<Boolean, String>>()
        withContext(Dispatchers.Main) {
            var webView: WebView? = null
            try {
                withTimeout(15_000L) {
                    val wv = WebView(context.applicationContext)
                    webView = wv
                    configureHardenedWebView(wv)
                    val bridge = GoBattleLogJsBridge(
                        prefs = prefs,
                        onSlugsResolved = { optsJson ->
                            val discovered = try {
                                gson.fromJson<List<DiscoveredSlugOption>>(
                                    optsJson,
                                    object : TypeToken<List<DiscoveredSlugOption>>() {}.type
                                ) ?: emptyList()
                            } catch (_: Exception) {
                                emptyList()
                            }
                            val targets = selectTargetSlugsToSync(prefs, discovered).map { (slug, lg) ->
                                mapOf("slug" to slug, "league" to lg)
                            }
                            gson.toJson(targets)
                        },
                        onSuccess = { subActive, resultsJson ->
                            if (!resultDeferred.isCompleted) {
                                resultDeferred.complete(true to "$subActive||$resultsJson")
                            }
                        },
                        onAuthExpired = { reason ->
                            if (!resultDeferred.isCompleted) {
                                resultDeferred.complete(false to "AUTH_EXPIRED:$reason")
                            }
                        },
                        onError = { err ->
                            if (!resultDeferred.isCompleted) {
                                resultDeferred.complete(false to "ERROR:$err")
                            }
                        }
                    )
                    wv.addJavascriptInterface(bridge, "SilphScopeGblBridge")
                    wv.webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                            return !isAllowedTopLevelUrl(request?.url)
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            val u = url?.lowercase(Locale.ROOT).orEmpty()
                            if (u.startsWith("https://gobattlelog.com") || u.startsWith("https://www.gobattlelog.com")) {
                                view?.evaluateJavascript(buildExtractorScript(null), null)
                            }
                        }
                    }
                    wv.loadUrl(BASE_URL)
                    resultDeferred.await()
                }
            } catch (e: Exception) {
                if (!resultDeferred.isCompleted) {
                    resultDeferred.complete(false to "TIMEOUT:${e.message ?: "15s timeout"}")
                }
            } finally {
                try {
                    webView?.stopLoading()
                    webView?.loadUrl("about:blank")
                    webView?.destroy()
                } catch (_: Exception) {}
            }
        }

        val (rawOk, payload) = resultDeferred.await()
        if (!rawOk) {
            if (payload.startsWith("AUTH_EXPIRED:")) {
                setAuthExpired(prefs, true)
                return false to "Session expired ($payload)"
            }
            return false to payload
        }
        val sepIdx = payload.indexOf("||")
        if (sepIdx <= 0) return false to "Malformed payload"
        val subActive = payload.substring(0, sepIdx).toBoolean()
        val resultsJson = payload.substring(sepIdx + 2)
        return withContext(Dispatchers.IO) {
            val (buckets, battles) = processExtractedPayload(context, prefs, subActive, resultsJson)
            if (buckets > 0) {
                val rangeLabel = getTargetEloRangeLabelForUser(OverlayService.getCurrentUserEloStatic(prefs))
                true to "Synced $buckets bracket(s) ($battles battles, $rangeLabel)"
            } else {
                true to "Up to date (0 matching new-season battles)"
            }
        }
    }
}

@Keep
class GoBattleLogSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences("gbl_overlay_prefs", Context.MODE_PRIVATE)
        if (!GoBattleLogImporter.isConnected(prefs)) {
            return Result.success()
        }
        OverlayService.appContext = applicationContext
        OverlayService.syncTierThresholdsFromPrefs(prefs)
        val (ok, msg) = GoBattleLogImporter.syncInOffscreenWebView(applicationContext, prefs)
        if (!ok) {
            return if (GoBattleLogImporter.isAuthExpired(prefs)) {
                Result.failure()
            } else {
                Result.retry()
            }
        }
        // Trigger private Cloudflare D1 Vault Sync on IO if Trainer ID is configured
        withContext(Dispatchers.IO) {
            try {
                if (OverlayService.hasValidScreenNameStatic(prefs)) {
                    OverlayService.syncWithCloudflareVaultBlocking(prefs, Gson())
                }
            } catch (_: Exception) {}
        }
        return Result.success()
    }
}
