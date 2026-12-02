package com.gbl.overlay

import android.content.Context
import android.content.SharedPreferences
import com.google.gson.Gson
import java.io.File
import java.util.concurrent.atomic.AtomicLong
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Process-scoped manager for Anti-Meta Team Builder runs & local persistence.
 *
 * Keeps generation alive across Android app-switching (even if MainActivity pauses/recreates)
 * and atomically saves the latest completed run to `filesDir/antimeta_last_run_v1.json`
 * so results persist until the user explicitly generates again.
 */
object AntiMetaRunManager {
    private const val PERSIST_FILE_NAME: String = "antimeta_last_run_v1.json"
    private const val PERSIST_TMP_FILE_NAME: String = "antimeta_last_run_v1.json.tmp"
    private const val PERSIST_META_FILE_NAME: String = "antimeta_last_run_meta_v1.json"
    private const val PERSIST_META_TMP_FILE_NAME: String = "antimeta_last_run_meta_v1.json.tmp"

    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val diskLock: Any = Any()
    private val runCounter: AtomicLong = AtomicLong(0L)

    @Volatile
    var isRunning: Boolean = false
        private set

    @Volatile
    var startedAtMs: Long = 0L
        private set

    @Volatile
    var activeProgress: OverlayService.Companion.AntiMetaProgressUpdate? = null
        private set

    @Volatile
    var activeTargetLeagues: List<String> = emptyList()
        private set

    @Volatile
    var activeFeaturedList: List<String> = emptyList()
        private set

    @Volatile
    var activeCpTier: String = "GL"
        private set

    @Volatile
    var activeCombatMode: String = "gbl"
        private set

    @Volatile
    var activeFeat1: String = ""
        private set

    @Volatile
    var activeFeat2: String = ""
        private set

    @Volatile
    var activeUseRaidHundoMegaIv: Boolean = false
        private set

    @Volatile
    var activeMaxPerArch: Int = 5
        private set

    @Volatile
    var lastRunMeta: OverlayService.Companion.AntiMetaRunMetadata? = null
        private set

    @Volatile
    var lastErrorMessage: String? = null

    @Volatile
    private var listener: (() -> Unit)? = null

    private var activeJob: Job? = null

    @Volatile
    private var activeRunToken: Long = 0L

    fun setListener(cb: (() -> Unit)?) {
        listener = cb
    }

    private fun notifyListener() {
        listener?.invoke()
    }

    fun computeInputSignature(
        combatMode: String,
        leagues: List<String>,
        feat1: String,
        feat2: String,
        useRaidHundoMegaIv: Boolean
    ): String {
        val normLeagues = leagues.map { OverlayService.normalizeLeagueKeyStatic(it) }.distinct().sorted().joinToString(",")
        return "${combatMode.lowercase()}|$normLeagues|${feat1.trim().lowercase()}|${feat2.trim().lowercase()}|$useRaidHundoMegaIv"
    }

    fun formatDurationCompact(ms: Long): String {
        val totalSec = (ms.coerceAtLeast(0L) / 1000L).toInt()
        if (totalSec < 60) {
            return if (ms < 1000L) "${ms}ms" else "${totalSec}s"
        }
        val mins = totalSec / 60
        val secs = totalSec % 60
        return "${mins}m ${secs}s"
    }

    private fun sanitizePersistedRun(raw: OverlayService.Companion.PersistedAntiMetaRun?): OverlayService.Companion.PersistedAntiMetaRun? {
        if (raw == null) return null
        val rawResults = (raw.results as? List<*>)
            .orEmpty()
            .filterIsInstance<OverlayService.Companion.AntiMetaTeamBuilderResult>()
        val safeResults: List<OverlayService.Companion.AntiMetaTeamBuilderResult> = rawResults.filter { r ->
            val lg = (r.league as? String).orEmpty()
            val abb = (r.top5AbbTeams as? List<*>).orEmpty()
            val abc = (r.top5AbcTeams as? List<*>).orEmpty()
            val duo = (r.top5DuoTeams as? List<*>).orEmpty()
            lg.isNotBlank() && (abb.isNotEmpty() || abc.isNotEmpty() || duo.isNotEmpty())
        }
        if (safeResults.isEmpty()) return null
        val safeLeagues: List<String> = (raw.selectedLeagues as? List<*>)
            .orEmpty()
            .filterIsInstance<String>()
            .filter { it.isNotBlank() }
        val safeMode = (raw.combatMode as? String)?.ifBlank { "gbl" } ?: "gbl"
        val safeTier = (raw.cpTier as? String)?.ifBlank { "GL" } ?: "GL"
        val safeFeat1 = (raw.feat1 as? String).orEmpty()
        val safeFeat2 = (raw.feat2 as? String).orEmpty()
        val safeFilter = (raw.resultsFilterCup as? String)?.ifBlank { "ALL" } ?: "ALL"
        val safeStatus = (raw.statusText as? String).orEmpty()
        val safeGenTier = (raw.tierAtGeneration as? String)?.ifBlank { "free" } ?: "free"
        return raw.copy(
            combatMode = safeMode,
            cpTier = safeTier,
            selectedLeagues = safeLeagues.ifEmpty { safeResults.map { it.league } },
            feat1 = safeFeat1,
            feat2 = safeFeat2,
            resultsFilterCup = safeFilter,
            statusText = safeStatus,
            tierAtGeneration = safeGenTier,
            results = safeResults
        )
    }

    private fun compactResultsForStorage(
        results: List<OverlayService.Companion.AntiMetaTeamBuilderResult>
    ): List<OverlayService.Companion.AntiMetaTeamBuilderResult> {
        return results.map { res ->
            val top50 = (res.top50MetaList as? List<*>).orEmpty()
            if (top50.isNotEmpty()) {
                res.copy(
                    top25MetaNames = emptyList(),
                    top25MetaList = emptyList()
                )
            } else {
                res
            }
        }
    }

    fun extractMetadata(run: OverlayService.Companion.PersistedAntiMetaRun): OverlayService.Companion.AntiMetaRunMetadata {
        val safeResults = (run.results as? List<*>)
            .orEmpty()
            .filterIsInstance<OverlayService.Companion.AntiMetaTeamBuilderResult>()
        val totalTeams = safeResults.sumOf { r ->
            (r.top5AbbTeams as? List<*>).orEmpty().size +
                (r.top5AbcTeams as? List<*>).orEmpty().size +
                (r.top5DuoTeams as? List<*>).orEmpty().size
        }
        return OverlayService.Companion.AntiMetaRunMetadata(
            version = run.version,
            combatMode = (run.combatMode as? String)?.ifBlank { "gbl" } ?: "gbl",
            cpTier = (run.cpTier as? String)?.ifBlank { "GL" } ?: "GL",
            selectedLeagues = (run.selectedLeagues as? List<*>)
                .orEmpty()
                .filterIsInstance<String>()
                .filter { it.isNotBlank() },
            feat1 = (run.feat1 as? String).orEmpty(),
            feat2 = (run.feat2 as? String).orEmpty(),
            useRaidHundoMegaIv = run.useRaidHundoMegaIv,
            resultsFilterCup = (run.resultsFilterCup as? String)?.ifBlank { "ALL" } ?: "ALL",
            statusText = (run.statusText as? String).orEmpty(),
            tierAtGeneration = (run.tierAtGeneration as? String)?.ifBlank { "free" } ?: "free",
            generatedAtMs = run.generatedAtMs,
            cupCount = safeResults.size,
            totalTeamsCount = totalTeams
        )
    }

    private fun sanitizeMetadata(raw: OverlayService.Companion.AntiMetaRunMetadata?): OverlayService.Companion.AntiMetaRunMetadata? {
        if (raw == null || raw.cupCount <= 0 || raw.generatedAtMs <= 0L) return null
        val safeLeagues = (raw.selectedLeagues as? List<*>)
            .orEmpty()
            .filterIsInstance<String>()
            .filter { it.isNotBlank() }
        return raw.copy(
            combatMode = (raw.combatMode as? String)?.ifBlank { "gbl" } ?: "gbl",
            cpTier = (raw.cpTier as? String)?.ifBlank { "GL" } ?: "GL",
            selectedLeagues = safeLeagues,
            feat1 = (raw.feat1 as? String).orEmpty(),
            feat2 = (raw.feat2 as? String).orEmpty(),
            resultsFilterCup = (raw.resultsFilterCup as? String)?.ifBlank { "ALL" } ?: "ALL",
            statusText = (raw.statusText as? String).orEmpty(),
            tierAtGeneration = (raw.tierAtGeneration as? String)?.ifBlank { "free" } ?: "free"
        )
    }

    private fun atomicWriteText(target: File, tmp: File, content: String) {
        tmp.writeText(content)
        if (!tmp.renameTo(target)) {
            target.writeText(content)
            try {
                tmp.delete()
            } catch (_: Throwable) {}
        }
    }

    fun releaseMemoryCache() {
        lastRunMeta = null
    }

    fun loadLastRunMetaFromFilesDir(filesDir: File, gson: Gson): OverlayService.Companion.AntiMetaRunMetadata? {
        val payloadFile = File(filesDir, PERSIST_FILE_NAME)
        if (!payloadFile.exists()) {
            lastRunMeta = null
            return null
        }
        lastRunMeta?.let { return it }
        return synchronized(diskLock) {
            lastRunMeta?.let { return@synchronized it }
            if (!payloadFile.exists()) {
                lastRunMeta = null
                return@synchronized null
            }
            val metaFile = File(filesDir, PERSIST_META_FILE_NAME)
            if (metaFile.exists()) {
                try {
                    val metaJson = metaFile.readText()
                    if (metaJson.isNotBlank()) {
                        val parsedMeta = sanitizeMetadata(
                            gson.fromJson(metaJson, OverlayService.Companion.AntiMetaRunMetadata::class.java)
                        )
                        if (parsedMeta != null) {
                            lastRunMeta = parsedMeta
                            return@synchronized parsedMeta
                        }
                    }
                } catch (_: Throwable) {
                    try {
                        metaFile.delete()
                    } catch (_: Throwable) {}
                }
            }
            // One-time upgrade backfill from legacy payload-only file without retaining full payload in RAM.
            try {
                val json = payloadFile.readText()
                if (json.isBlank()) return@synchronized null
                val parsed = sanitizePersistedRun(
                    gson.fromJson(json, OverlayService.Companion.PersistedAntiMetaRun::class.java)
                )
                if (parsed == null) {
                    try {
                        payloadFile.delete()
                    } catch (_: Throwable) {}
                    try {
                        metaFile.delete()
                    } catch (_: Throwable) {}
                    lastRunMeta = null
                    return@synchronized null
                }
                val extracted = extractMetadata(parsed)
                try {
                    atomicWriteText(
                        target = metaFile,
                        tmp = File(filesDir, PERSIST_META_TMP_FILE_NAME),
                        content = gson.toJson(extracted)
                    )
                } catch (_: Throwable) {}
                lastRunMeta = extracted
                extracted
            } catch (_: Throwable) {
                try {
                    payloadFile.delete()
                } catch (_: Throwable) {}
                try {
                    metaFile.delete()
                } catch (_: Throwable) {}
                lastRunMeta = null
                null
            }
        }
    }

    fun loadLastRunMeta(context: Context, gson: Gson): OverlayService.Companion.AntiMetaRunMetadata? {
        return loadLastRunMetaFromFilesDir(context.applicationContext.filesDir, gson)
    }

    fun hasPersistedRunForMode(context: Context, gson: Gson, combatMode: String): Boolean {
        val meta = loadLastRunMeta(context, gson) ?: return false
        return meta.combatMode.equals(combatMode, ignoreCase = true) && meta.cupCount > 0
    }

    fun loadLastRunFromFilesDir(filesDir: File, gson: Gson): OverlayService.Companion.PersistedAntiMetaRun? {
        val payloadFile = File(filesDir, PERSIST_FILE_NAME)
        val metaFile = File(filesDir, PERSIST_META_FILE_NAME)
        return synchronized(diskLock) {
            if (!payloadFile.exists()) {
                lastRunMeta = null
                return@synchronized null
            }
            try {
                val json = payloadFile.readText()
                if (json.isBlank()) {
                    lastRunMeta = null
                    return@synchronized null
                }
                val parsed = sanitizePersistedRun(
                    gson.fromJson(json, OverlayService.Companion.PersistedAntiMetaRun::class.java)
                )
                if (parsed == null) {
                    try {
                        payloadFile.delete()
                    } catch (_: Throwable) {}
                    try {
                        metaFile.delete()
                    } catch (_: Throwable) {}
                    lastRunMeta = null
                    return@synchronized null
                }
                var currentMeta = lastRunMeta
                if (currentMeta == null && metaFile.exists()) {
                    currentMeta = try {
                        val mJson = metaFile.readText()
                        if (mJson.isNotBlank()) {
                            sanitizeMetadata(
                                gson.fromJson(mJson, OverlayService.Companion.AntiMetaRunMetadata::class.java)
                            )
                        } else null
                    } catch (_: Throwable) {
                        null
                    }
                }
                val resolvedRun = if (currentMeta != null && currentMeta.generatedAtMs == parsed.generatedAtMs) {
                    lastRunMeta = currentMeta
                    val filterFromMeta = currentMeta.resultsFilterCup.ifBlank { "ALL" }
                    if (filterFromMeta != parsed.resultsFilterCup) parsed.copy(resultsFilterCup = filterFromMeta) else parsed
                } else {
                    val freshMeta = extractMetadata(parsed)
                    lastRunMeta = freshMeta
                    parsed
                }
                resolvedRun
            } catch (_: Throwable) {
                try {
                    payloadFile.delete()
                } catch (_: Throwable) {}
                try {
                    metaFile.delete()
                } catch (_: Throwable) {}
                lastRunMeta = null
                null
            }
        }
    }

    fun loadLastRunFromDisk(context: Context, gson: Gson): OverlayService.Companion.PersistedAntiMetaRun? {
        return loadLastRunFromFilesDir(context.applicationContext.filesDir, gson)
    }

    fun saveLastRunToFilesDirBlocking(
        filesDir: File,
        gson: Gson,
        run: OverlayService.Companion.PersistedAntiMetaRun
    ) {
        val sanitized = sanitizePersistedRun(run) ?: return
        val compacted = sanitized.copy(results = compactResultsForStorage(sanitized.results))
        val meta = extractMetadata(compacted)
        synchronized(diskLock) {
            try {
                atomicWriteText(
                    target = File(filesDir, PERSIST_FILE_NAME),
                    tmp = File(filesDir, PERSIST_TMP_FILE_NAME),
                    content = gson.toJson(compacted)
                )
                atomicWriteText(
                    target = File(filesDir, PERSIST_META_FILE_NAME),
                    tmp = File(filesDir, PERSIST_META_TMP_FILE_NAME),
                    content = gson.toJson(meta)
                )
                lastRunMeta = meta
            } catch (_: Throwable) {}
        }
    }

    fun saveLastRunBlocking(
        context: Context,
        gson: Gson,
        run: OverlayService.Companion.PersistedAntiMetaRun
    ) {
        saveLastRunToFilesDirBlocking(context.applicationContext.filesDir, gson, run)
    }

    fun updatePersistedFilterCupInFilesDir(filesDir: File, gson: Gson, filterCup: String) {
        val safeFilter = filterCup.ifBlank { "ALL" }
        synchronized(diskLock) {
            val current = loadLastRunMetaFromFilesDir(filesDir, gson) ?: return
            val updated = current.copy(resultsFilterCup = safeFilter)
            lastRunMeta = updated
            try {
                atomicWriteText(
                    target = File(filesDir, PERSIST_META_FILE_NAME),
                    tmp = File(filesDir, PERSIST_META_TMP_FILE_NAME),
                    content = gson.toJson(updated)
                )
            } catch (_: Throwable) {}
        }
    }

    fun updatePersistedFilterCup(context: Context, gson: Gson, filterCup: String) {
        val safeFilter = filterCup.ifBlank { "ALL" }
        lastRunMeta = lastRunMeta?.copy(resultsFilterCup = safeFilter)
        val appCtx = context.applicationContext
        scope.launch(Dispatchers.IO) {
            updatePersistedFilterCupInFilesDir(appCtx.filesDir, gson, safeFilter)
        }
    }

    fun cancelActiveRun() {
        activeRunToken = runCounter.incrementAndGet()
        activeJob?.cancel()
        activeJob = null
        isRunning = false
        activeProgress = null
        notifyListener()
    }

    fun sliceTeamsForTier(
        list: List<OverlayService.Companion.AntiMetaTeamOption>,
        tier: String
    ): List<OverlayService.Companion.AntiMetaTeamOption> {
        return when (tier) {
            "pro", "vip" -> list.take(5)
            "supporter" -> {
                val picked = list.filter { it.tempoSlot == "BEST_OVERALL" || it.tempoSlot == "BULK" }
                if (picked.isNotEmpty()) picked.take(2) else list.take(2)
            }
            else -> {
                val picked = list.filter { it.tempoSlot == "BEST_OVERALL" }
                if (picked.isNotEmpty()) picked.take(1) else list.take(1)
            }
        }
    }

    fun startRun(
        appContext: Context,
        prefs: SharedPreferences,
        gson: Gson,
        combatMode: String,
        cpTier: String,
        targetLeagues: List<String>,
        feat1: String,
        feat2: String,
        tier: String,
        useRaidHundoMegaIv: Boolean,
        seasonLogsByLeague: Map<String, List<Pair<Long, List<String>>>>,
        builtRoster: List<BuiltPokemonEntry>
    ) {
        val token = runCounter.incrementAndGet()
        activeRunToken = token
        activeJob?.cancel()

        val safeLeagues = targetLeagues.distinctBy { OverlayService.normalizeLeagueKeyStatic(it) }
        val f1 = feat1.trim()
        val f2 = feat2.trim()
        val featuredList = listOf(f1, f2).filter { it.isNotEmpty() }
        val maxPerArch = when (tier) {
            "pro", "vip" -> 5
            "supporter" -> 2
            else -> 1
        }
        val allowAlt = tier == "pro" || tier == "vip"

        isRunning = true
        startedAtMs = System.currentTimeMillis()
        lastErrorMessage = null
        activeCombatMode = combatMode
        activeCpTier = cpTier
        activeTargetLeagues = safeLeagues
        activeFeat1 = f1
        activeFeat2 = f2
        activeFeaturedList = featuredList
        activeUseRaidHundoMegaIv = useRaidHundoMegaIv
        activeMaxPerArch = maxPerArch
        activeProgress = OverlayService.Companion.AntiMetaProgressUpdate(
            cupIndex = 0,
            totalCups = safeLeagues.size.coerceAtLeast(1),
            league = safeLeagues.firstOrNull() ?: "GREAT LEAGUE",
            passIndex = 1,
            totalPasses = 6,
            passTitle = "Meta Matrix & Opponent Profiles",
            detail = "Preparing ${safeLeagues.joinToString(", ") { OverlayService.formatLeagueDisplayLabelStatic(it) }}...",
            overallPct = 0
        )
        notifyListener()

        val safeAppCtx = appContext.applicationContext
        val job = scope.launch {
            try {
                val rawResults: List<OverlayService.Companion.AntiMetaTeamBuilderResult> = safeLeagues.mapIndexed { idx, lg ->
                    if (!isActive || activeRunToken != token) {
                        throw CancellationException("Anti-Meta run superseded")
                    }
                    val normLg = OverlayService.normalizeLeagueKeyStatic(lg)
                    val seasonLogs = seasonLogsByLeague[normLg]
                        ?: seasonLogsByLeague[lg]
                        ?: emptyList()
                    val syncLogsForBuilder = OverlayService.loadSeasonSyncLogsForLeagueStatic(
                        prefs = prefs,
                        gson = gson,
                        league = lg,
                        isShow6 = false,
                        empiricalLimit = null
                    )
                    OverlayService.generateAntiMetaTeamOptionsStatic(
                        league = lg,
                        featuredPokemonNames = featuredList,
                        seasonLogs = seasonLogs,
                        maxTeamsPerArchetype = 5,
                        allowAltMovesets = allowAlt,
                        seasonSyncLogs = syncLogsForBuilder,
                        prefsForCrowd = prefs,
                        useRaidHundoMegaIv = useRaidHundoMegaIv,
                        builtRosterOverride = builtRoster,
                        onProgress = { upd ->
                            if (activeRunToken == token) {
                                activeProgress = upd
                                notifyListener()
                            }
                        },
                        isCancelled = { !isActive || activeRunToken != token },
                        cupIndex = idx,
                        totalCups = safeLeagues.size
                    )
                }

                if (!isActive || activeRunToken != token) {
                    throw CancellationException("Anti-Meta run superseded")
                }

                val results = rawResults.map { res ->
                    res.copy(
                        top5AbbTeams = sliceTeamsForTier(res.top5AbbTeams, tier),
                        top5AbcTeams = sliceTeamsForTier(res.top5AbcTeams, tier),
                        top5DuoTeams = sliceTeamsForTier(res.top5DuoTeams, tier)
                    )
                }

                val firstRes = results.firstOrNull()
                val cupNamesPreview = safeLeagues.joinToString(", ") { OverlayService.formatLeagueDisplayLabelStatic(it) }
                val tierTag = when (tier) {
                    "vip" -> "👑 VIP (5 Slots/Arch · 15 Teams)"
                    "pro" -> "🏆 PRO (5 Slots/Arch · 15 Teams)"
                    "supporter" -> "🏅 SUPPORTER (Best + Bulk/Arch • Std Moves)"
                    "comp" -> "🎁 COMP (Best Overall/Arch • All Metas • Std Moves)"
                    else -> "🆓 FREE (Best Overall/Arch • GL/ML • Std Moves)"
                }
                val statusText = if (firstRes != null) {
                    val featLabel = if (firstRes.featuredPokemon.isEmpty()) {
                        "0 Featured Picks (Full Meta)"
                    } else {
                        "Featuring ${firstRes.featuredPokemon.joinToString(" + ")}"
                    }
                    val totalTrios = results.sumOf { it.candidatesEvaluated }
                    val totalAltCombos = results.sumOf { it.movesetCombosSimulated }
                    val totalMs = results.sumOf { it.elapsedMs }
                    val durStr = formatDurationCompact(totalMs)
                    if (results.size > 1) {
                        "✅ [$tierTag] Generated across ${results.size} Cups ($cupNamesPreview) • $featLabel • $totalTrios trios + $totalAltCombos alt moveset sims in $durStr"
                    } else {
                        val defaultNamePreview = OverlayService.formatAntiMetaDefaultTeamNameStatic(firstRes.league)
                        "✅ [$tierTag] Generated Top ${firstRes.top5AbbTeams.size} ABB, Top ${firstRes.top5AbcTeams.size} ABC & Top ${firstRes.top5DuoTeams.size} Duo-Core Teams ($featLabel • ${firstRes.candidatesEvaluated} trios + ${firstRes.movesetCombosSimulated} alt moveset sims in $durStr)\n• ${firstRes.metaSummaryLabel} • Default Name: \"$defaultNamePreview\""
                    }
                } else {
                    ""
                }

                val persisted = OverlayService.Companion.PersistedAntiMetaRun(
                    version = 1,
                    combatMode = combatMode,
                    cpTier = cpTier,
                    selectedLeagues = safeLeagues,
                    feat1 = f1,
                    feat2 = f2,
                    useRaidHundoMegaIv = useRaidHundoMegaIv,
                    resultsFilterCup = "ALL",
                    statusText = statusText,
                    tierAtGeneration = tier,
                    generatedAtMs = System.currentTimeMillis(),
                    results = results
                )
                saveLastRunBlocking(safeAppCtx, gson, persisted)
            } catch (_: CancellationException) {
                // Cooperative cancel: leave previously saved storage run intact
            } catch (t: Throwable) {
                if (activeRunToken == token) {
                    lastErrorMessage = "⚠️ Anti-Meta generation failed: ${t.message ?: t::class.java.simpleName}"
                }
            } finally {
                if (activeRunToken == token) {
                    isRunning = false
                    activeProgress = null
                    activeJob = null
                    OverlayService.trimHeavySimCachesForLowMemoryStatic(
                        isOverlayActive = OverlayService.isInstanceRunning
                    )
                    notifyListener()
                }
            }
        }
        activeJob = job
    }
}
