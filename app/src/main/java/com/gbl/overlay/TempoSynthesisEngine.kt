package com.gbl.overlay

import android.content.SharedPreferences
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.LIVE_RANKINGS_MAP
import com.gbl.overlay.OverlayService.Companion.PokemonMeta
import com.gbl.overlay.OverlayService.Companion.SyncBattleLogRecord
import com.gbl.overlay.OverlayService.TeamMember
import kotlin.math.cbrt
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

/**
 * TempoSynthesisEngine.kt — Stage 1 Tempo-Curated Anti-Meta Synthesis (Kotlin)
 *
 * Parity mirror of `src/data/tempoSynthesisEngine.ts`:
 * - 4-Tier empirical recency+ELO weighted joint opponent duo cores C_opp w/ alpha = N_eff / (N_eff + 25) shrinkage
 * - Min-Max Core-Breaker pre-filter S_CB(x) preserving top 18% niche core breakers
 * - Buff-aware [P05, P95] Winsorized normalized tempo features Z'_beat, Z'_pace, Z'_bulk in [0, 1]
 * - Stage 1 alt-moveset gating (`allowAltMovesets = isProOrVip`) so Free/Supporter never receive empty slots
 * - Hard trio validity constraints (dex uniqueness, Mega Edition allowMegas/requireMega, ML Lv 50 base)
 */
object TempoSynthesisEngine {

    enum class TempoSlotKind {
        BEST_OVERALL,
        BEATDOWN,
        PACE,
        BULK,
        SPICE
    }

    enum class SpeciesMetaTier {
        STAPLE,
        BREAKER,
        SPICE
    }

    data class WeightedCoreTarget(
        val oppA: String,
        val oppB: String,
        val weight: Double
    )

    data class MetaTargetWeight(
        val name: String,
        val weight: Double,
        val roleLeadWeight: Double,
        val roleSwapWeight: Double,
        val roleCloserWeight: Double,
        val rank: Int
    )

    data class MatchupMatrixTriple(
        val r00: Int,
        val r11: Int,
        val r22: Int,
        val r10: Int,
        val r01: Int
    )

    data class Stage1CandidateNode(
        val id: String,
        val name: String,
        val baseKey: String,
        val dex: Int,
        val isMega: Boolean,
        val isShadow: Boolean,
        val isAltMoveset: Boolean,
        val isSpiceTechMoveset: Boolean = false,
        val dropsLegacyMove: Boolean = false,
        val addsHeavySelfDebuff: Boolean = false,
        var deltaEvVsStd: Double = 0.0,
        var maxCounterFlipGain: Int = 0,
        val builtPokemonId: String? = null,
        val isLegacyUpgradeTarget: Boolean = false,
        val isMlSubCapFiller: Boolean = false,
        var apexSiblingStdNodeId: String? = null,
        val metaRank: Int,
        val metaTier: SpeciesMetaTier,
        val standardFastMove: String,
        val standardCharged1: String,
        val standardCharged2: String,
        val member: TeamMember,
        val stats: PokemonMeta,
        val plusMoveName: String?,
        val zBeatRaw: Double,
        val zPaceRaw: Double,
        val zBulkRaw: Double,
        var zBeat: Double,
        var zPace: Double,
        var zBulk: Double,
        val effBulkProd: Double = 18500.0,
        var bulkRatio: Double = 1.0,
        val sCb: Double,
        val metaEv1v1: Double,
        val ratingsByTarget: Map<String, MatchupMatrixTriple>,
        val types: List<String>,
        val weaknesses: Set<String>
    )

    data class Stage1ShortlistTrio(
        val id: String,
        val archetype: String,
        val tempoSlot: TempoSlotKind,
        val league: String,
        val slots: List<Stage1CandidateNode>,
        val stage1Score: Double,
        val zBeat: Double,
        val zPace: Double,
        val zBulk: Double,
        val leadEv: Double,
        val swapEv: Double,
        val closerEv: Double
    )

    data class EmpiricalCoreDistribution(
        val metaTargets: List<MetaTargetWeight>,
        val top25Cores: List<WeightedCoreTarget>,
        val nEff: Double,
        val alpha: Double
    )

    data class Stage1SynthesisInput(
        val league: String,
        val isProOrVip: Boolean,
        val useRaidHundoMegaIv: Boolean = false,
        val featuredPokemon: List<String> = emptyList(),
        val metaTargets: List<MetaTargetWeight>,
        val battleLogs: List<SyncBattleLogRecord> = emptyList(),
        val activeUserElo: Int = 2200,
        val archetypes: List<String> = listOf("ABC", "ABB", "DUO"),
        val candidatePoolLimit: Int = 70,
        val shortlistPerSlot: Int = 4,
        val prefs: SharedPreferences? = null,
        val builtRoster: List<BuiltPokemonEntry> = emptyList(),
        val coachBacklinePriors: CoachLeagueBacklinePriorsKt? = null,
        val onProgress: ((subPhase: String, current: Int, total: Int, detail: String) -> Unit)? = null,
        val isCancelled: (() -> Boolean)? = null
    )

    data class Stage1SynthesisOutput(
        val shortlistsByArchAndSlot: Map<String, Map<TempoSlotKind, List<Stage1ShortlistTrio>>>,
        val pool: List<Stage1CandidateNode>,
        val coreDist: EmpiricalCoreDistribution,
        val gmHash: String
    )

    private val DEFENSIVE_CHECK_TYPES: List<String> = listOf(
        "normal", "fire", "water", "electric", "grass", "ice", "fighting",
        "poison", "ground", "flying", "psychic", "bug", "rock", "ghost",
        "dragon", "dark", "steel", "fairy"
    )

    private fun computeTypeWeaknesses(types: List<String>): Set<String> {
        val out = LinkedHashSet<String>()
        for (atkType in DEFENSIVE_CHECK_TYPES) {
            if (OverlayService.getTypeEffectivenessStatic(atkType, types) > 1.05) {
                out.add(atkType)
            }
        }
        return out
    }

    fun getCanonicalDex(name: String, meta: PokemonMeta?): Int {
        val lookedUp = OverlayService.lookupCanonicalPokemonDexStatic(name, meta?.dex ?: 0)
        if (lookedUp > 0) return lookedUp
        if (meta != null && meta.speciesId.isNotBlank()) {
            val fromId = OverlayService.lookupCanonicalPokemonDexStatic(meta.speciesId, 0)
            if (fromId > 0) return fromId
        }
        val clean = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(name)).lowercase()
        var h = 0
        for (ch in clean) {
            h = (h * 31) + ch.code
        }
        return 10000 + kotlin.math.abs(h % 90000)
    }

    fun buildEmpiricalCoreDistribution(
        league: String,
        metaTargets: List<MetaTargetWeight>,
        battleLogs: List<SyncBattleLogRecord> = emptyList(),
        activeUserElo: Int = 2200,
        coachBacklinePriors: CoachLeagueBacklinePriorsKt? = null
    ): EmpiricalCoreDistribution {
        val normLeague = OverlayService.normalizeLeagueKeyStatic(league)
        val nowMs = System.currentTimeMillis()
        val halfLifeMs = 14.0 * 86400_000.0
        val eloSigma = 350.0

        val pairWeights = LinkedHashMap<String, Double>()
        var nEff = 0.0
        val canonCache = HashMap<String, String>()
        fun resolveCanon(raw: String): String {
            val k = raw.trim().lowercase()
            canonCache[k]?.let { return it }
            val rec = OverlayService.resolveRecommendedMovesForSpecies(raw, normLeague)
            val res = rec?.name ?: raw.trim()
            canonCache[k] = res
            return res
        }

        for (log in battleLogs) {
            if (!OverlayService.normalizeLeagueKeyStatic(log.league).equals(normLeague, ignoreCase = true)) continue
            val opps = log.opponents.filter { it.isNotBlank() && !it.equals("Unknown", true) && !it.equals("Waiting...", true) }
            if (opps.size < 2) continue

            val ageMs = max(0.0, (nowMs - log.timestampMs).toDouble())
            val wRecency = exp(-ln(2.0) * (ageMs / halfLifeMs))
            val logElo = (log.userElo?.takeIf { it > 500 } ?: activeUserElo).toDouble()
            val eloDiff = logElo - activeUserElo.toDouble()
            val wElo = exp(-(eloDiff * eloDiff) / (2.0 * eloSigma * eloSigma))
            val w = wRecency * wElo
            if (w <= 1e-4) continue
            nEff += w

            val uniqueCanon = ArrayList<String>(3)
            for (rawOpp in opps) {
                val canon = resolveCanon(rawOpp)
                if (!uniqueCanon.contains(canon)) uniqueCanon.add(canon)
            }
            for (i in uniqueCanon.indices) {
                for (j in i + 1 until uniqueCanon.size) {
                    val a = uniqueCanon[i]
                    val b = uniqueCanon[j]
                    val key = if (a <= b) "$a||$b" else "$b||$a"
                    pairWeights[key] = (pairWeights[key] ?: 0.0) + w
                }
            }
        }

        if (coachBacklinePriors != null) {
            var telemetryMass = 0.0
            fun addPriorPair(rawA: String, rawB: String, pw: Double) {
                if (rawA.isBlank() || rawB.isBlank() || pw <= 0.0) return
                val ca = resolveCanon(rawA)
                val cb = resolveCanon(rawB)
                if (ca.isBlank() || cb.isBlank() || ca == cb) return
                val key = if (ca <= cb) "$ca||$cb" else "$cb||$ca"
                pairWeights[key] = (pairWeights[key] ?: 0.0) + pw
                telemetryMass += pw
            }
            for ((leadKey, entries) in coachBacklinePriors.byLead) {
                for (e in entries) addPriorPair(leadKey, e.sp, e.w * max(1, e.n) * 0.28)
            }
            for ((pairKey, entries) in coachBacklinePriors.byPair) {
                val parts = pairKey.split("|")
                val lKey = parts.getOrNull(0).orEmpty()
                val sKey = parts.getOrNull(1).orEmpty()
                for (e in entries) {
                    val pw = e.w * max(1, e.n) * 0.25
                    if (lKey.isNotBlank()) addPriorPair(lKey, e.sp, pw)
                    if (sKey.isNotBlank()) addPriorPair(sKey, e.sp, pw)
                }
            }
            if (telemetryMass > 0.0) {
                nEff += min(22.0, coachBacklinePriors.battles * 0.22)
            }
        }

        val empTotal = pairWeights.values.sum()
        val empMap = LinkedHashMap<String, Double>()
        if (empTotal > 0.0) {
            for ((k, v) in pairWeights) empMap[k] = v / empTotal
        }

        val top40 = metaTargets.take(40)
        val synRaw = LinkedHashMap<String, Double>()
        var synSum = 0.0
        for (i in top40.indices) {
            for (j in i + 1 until top40.size) {
                val a = top40[i]
                val b = top40[j]
                val key = if (a.name <= b.name) "${a.name}||${b.name}" else "${b.name}||${a.name}"
                val wPair = max(0.0001, a.weight * b.weight)
                synRaw[key] = wPair
                synSum += wPair
            }
        }

        val alpha = nEff / (nEff + 25.0)
        val allKeys = LinkedHashSet<String>()
        allKeys.addAll(empMap.keys)
        allKeys.addAll(synRaw.keys)
        val blended = ArrayList<WeightedCoreTarget>(allKeys.size)
        for (key in allKeys) {
            val pEmp = empMap[key] ?: 0.0
            val pSyn = if (synSum > 0.0) (synRaw[key] ?: 0.0) / synSum else 0.0
            val p = alpha * pEmp + (1.0 - alpha) * pSyn
            if (p <= 0.0) continue
            val parts = key.split("||")
            if (parts.size == 2 && parts[0] != parts[1]) {
                blended.add(WeightedCoreTarget(parts[0], parts[1], p))
            }
        }

        blended.sortByDescending { it.weight }
        val top25 = blended.take(25).toMutableList()
        val topSum = top25.sumOf { it.weight }
        val normalizedTop25: List<WeightedCoreTarget> = if (topSum > 0.0) {
            top25.map { it.copy(weight = it.weight / topSum) }
        } else {
            top25
        }

        return EmpiricalCoreDistribution(
            metaTargets = metaTargets,
            top25Cores = normalizedTop25,
            nEff = nEff,
            alpha = alpha
        )
    }

    private fun computeRawTempoMetrics(
        meta: PokemonMeta,
        member: TeamMember,
        plusMoveName: String?
    ): Triple<Double, Double, Double> {
        val fastName = member.fastMove.ifBlank { meta.defaultFastMove }
        val turns = OverlayService.resolveFastTurnsStatic(fastName, meta.fastTurns.coerceIn(1, 5)).coerceAtLeast(1)
        val fastPower = OverlayService.resolveFastPowerStatic(fastName, turns)
        val fastEnergy = OverlayService.resolveFastEnergyStatic(fastName, turns)
        val fastType = OverlayService.resolveFastTypeStatic(fastName, meta.types.firstOrNull() ?: "normal")
        val stabFast = if (meta.types.any { it.equals(fastType, ignoreCase = true) }) 1.2 else 1.0
        val isShadow = member.name.startsWith("Shadow ", ignoreCase = true)
        val shadowAtk = if (isShadow) 1.2 else 1.0
        val shadowDef = if (isShadow) 0.8333333 else 1.0

        val fastDpt = (fastPower.toDouble() * stabFast * shadowAtk) / turns.toDouble()
        val fastEpt = fastEnergy.toDouble() / turns.toDouble()

        val chargedList = ArrayList<String>(3)
        if (member.chargedMove1.isNotBlank()) chargedList.add(member.chargedMove1)
        if (member.chargedMove2.isNotBlank()) chargedList.add(member.chargedMove2)
        if (!plusMoveName.isNullOrBlank()) chargedList.add(plusMoveName)

        var bestDpe = 1.0
        var fastestCycleTurns = 30
        var fastSelfAtkBuff = 0.0
        var pierceScore = 0.0
        var bulkBuffMult = 1.0
        val plusLvl = member.plusMoveLevel ?: 4

        for (cName in chargedList) {
            val ms = OverlayService.resolveChargedMoveStatsStatic(cName, meta.types.firstOrNull() ?: "normal")
            val eCost = ms.energyCost.coerceAtLeast(35)
            val stabC = if (meta.types.any { it.equals(ms.type, ignoreCase = true) }) 1.2 else 1.0
            val effP = OverlayService.resolveEffectiveChargedMovePowerStatic(ms.power.toDouble(), cName, plusLvl)
            val dpe = (effP * stabC * shadowAtk) / eCost.toDouble()
            if (dpe > bestDpe) bestDpe = dpe

            val cycleFastCount = ceil(eCost.toDouble() / max(1, fastEnergy).toDouble()).toInt()
            val cycleTurns = cycleFastCount * turns
            if (cycleTurns < fastestCycleTurns) fastestCycleTurns = cycleTurns

            val buff = OverlayService.resolveMoveBuffEffectStatic(cName)
            if (buff != null) {
                val ch = buff.chance.coerceIn(0.0, 1.0)
                if (buff.selfAtkDelta > 0) fastSelfAtkBuff += buff.selfAtkDelta.toDouble() * ch
                if (buff.oppDefDelta < 0) {
                    pierceScore += kotlin.math.abs(buff.oppDefDelta).toDouble() * ch * (12.0 / max(8, cycleTurns).toDouble())
                }
                if (buff.selfAtkDelta > 0 || buff.oppAtkDelta < 0 || buff.selfDefDelta > 0) {
                    pierceScore += (max(0, buff.selfAtkDelta).toDouble() + max(0, -buff.oppAtkDelta).toDouble() * 0.8) * ch
                }
                bulkBuffMult += (max(0, buff.selfDefDelta).toDouble() * 0.11 + max(0, -buff.oppAtkDelta).toDouble() * 0.12) * ch
            }
        }

        val effAtk = meta.atk * shadowAtk
        val effDef = meta.def * shadowDef
        val effHp = meta.hp.toDouble()

        val zBeatRaw = (fastDpt * (effAtk / 135.0) * (1.0 + 0.14 * fastSelfAtkBuff)) / max(0.75, 1.0 + fastEpt * 0.06)
        val paceCycleFactor = 18.0 / max(6, fastestCycleTurns).toDouble()
        val zPaceRaw = fastEpt * 0.52 + paceCycleFactor * 1.15 + bestDpe * 0.45 + pierceScore * 0.55
        val zBulkRaw = cbrt(max(1000.0, effAtk * effDef * effHp)) * bulkBuffMult

        return Triple(zBeatRaw, zPaceRaw, zBulkRaw)
    }

    private fun winsorizedNormalizePool(values: List<Double>): List<Double> {
        if (values.isEmpty()) return emptyList()
        val sorted = values.sorted()
        val p05 = sorted[((sorted.size - 1) * 0.05).toInt()]
        val p95 = sorted[((sorted.size - 1) * 0.95).toInt()]
        val span = max(1e-6, p95 - p05)
        return values.map { ((it - p05) / span).coerceIn(0.0, 1.0) }
    }

    fun buildStage1CandidatePool(input: Stage1SynthesisInput): Triple<List<Stage1CandidateNode>, EmpiricalCoreDistribution, String> {
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(input.league, input.prefs)
        val normLeague = tempoCfg.league
        val allowAltMovesets = input.isProOrVip
        val poolCap = input.candidatePoolLimit.coerceIn(40, 110)
        val isMl = tempoCfg.isMasterLeague || tempoCfg.cpCap >= 10000
        val gmHash = OverlayService.getActiveGamemasterRevisionHashStatic()

        val rankingsEntries = (LIVE_RANKINGS_MAP[normLeague] ?: LIVE_RANKINGS_MAP[normLeague.uppercase()])
            ?.values?.sortedByDescending { it.score }
            ?: if (tempoCfg.allowMegas && tempoCfg.cpCap < 10000) {
                OverlayService.synthesizeFallbackMegaRankingsStatic(normLeague)
            } else {
                emptyList()
            }

        val allMeta = OverlayService.getAllPokemonMeta()
        val speciesById = HashMap<String, PokemonMeta>(allMeta.size * 2)
        for (m in allMeta) speciesById[m.speciesId.lowercase()] = m

        val baseSpeciesNames = LinkedHashSet<String>()
        val metaRankByName = HashMap<String, Int>()
        fun recordRank(canonName: String, rankVal: Int) {
            val k = canonName.lowercase()
            val prev = metaRankByName[k]
            if (prev == null || rankVal < prev) metaRankByName[k] = rankVal
        }
        fun addSpeciesCandidate(rawName: String, rankHint: Int? = null) {
            val rec = OverlayService.resolveRecommendedMovesForSpecies(rawName, normLeague) ?: return
            val megaFlag = OverlayService.isMegaOrPrimalSpeciesStatic(rec.name)
            if (megaFlag && !tempoCfg.allowMegas) return
            baseSpeciesNames.add(rec.name)
            if (rankHint != null) recordRank(rec.name, rankHint)
        }

        val hasZygCompleteRank = rankingsEntries.any { it.speciesId.equals("zygarde_complete", ignoreCase = true) }
        val liveMapNorm = LIVE_RANKINGS_MAP[normLeague] ?: LIVE_RANKINGS_MAP[normLeague.uppercase()]
        rankingsEntries.take(95).forEachIndexed { idx, r ->
            val sid = r.speciesId.lowercase()
            val isShad = sid.endsWith("_shadow")
            val baseSid = sid.removeSuffix("_shadow")
            if (tempoCfg.cpCap > 1500 && (baseSid == "zygarde" || baseSid == "zygarde_50" || baseSid == "zygarde_10")) {
                if (baseSid == "zygarde" && !hasZygCompleteRank) {
                    addSpeciesCandidate("Zygarde (Complete)", idx + 1)
                }
                return@forEachIndexed
            }
            val matched = speciesById[sid] ?: speciesById[baseSid]
            if (matched != null) {
                val canonName = if (isShad && !matched.name.startsWith("Shadow ", ignoreCase = true)) {
                    "Shadow ${matched.name}"
                } else {
                    matched.name
                }
                addSpeciesCandidate(canonName, idx + 1)
            } else {
                val fbName = if (isShad) "Shadow ${baseSid.replace('_', ' ')}" else baseSid.replace('_', ' ')
                addSpeciesCandidate(fbName, idx + 1)
            }
        }
        input.metaTargets.take(85).forEachIndexed { idx, t ->
            val targetName = OverlayService.canonicalizeMetaPokemonNameStatic(t.name, normLeague).ifBlank { t.name }
            addSpeciesCandidate(targetName, min(t.rank.coerceAtLeast(1), idx + 1))
        }
        var dualSeeded = 0
        for (existingName in baseSpeciesNames.toList()) {
            if (dualSeeded >= 25) break
            val isShad = OverlayService.isShadowPokemonNameStatic(existingName)
            val siblingName = OverlayService.toShadowVariantNameStatic(existingName, !isShad)
            if (baseSpeciesNames.contains(siblingName)) continue
            val (elig, _) = OverlayService.getShadowEligibilityForMemberStatic(
                TeamMember(name = existingName, cp = 1500, fastMove = "", chargedMove1 = "", chargedMove2 = "")
            )
            if (!elig) continue
            val cleanSib = OverlayService.stripShadowPrefixStatic(siblingName)
            val dbSib = allMeta.firstOrNull {
                it.name.equals(cleanSib, ignoreCase = true) ||
                    it.speciesId.equals(cleanSib.replace(" ", "_"), ignoreCase = true)
            }
            val sibId = dbSib?.let {
                val baseId = it.speciesId.lowercase().removeSuffix("_shadow")
                if (!isShad) "${baseId}_shadow" else baseId
            }
            val sibEntry = if (sibId != null) liveMapNorm?.get(sibId) else null
            val ownedSib = if (input.builtRoster.isNotEmpty()) {
                IvMatrixEngine.findMatchingBuiltPokemon(input.builtRoster, siblingName, normLeague, preferredShadow = !isShad).isNotEmpty()
            } else false
            if ((sibEntry != null && sibEntry.rank in 1..200) || ownedSib) {
                addSpeciesCandidate(siblingName, sibEntry?.rank)
                dualSeeded++
            }
        }
        for (f in input.featuredPokemon) addSpeciesCandidate(f)
        if (tempoCfg.allowMegas) {
            for (m in allMeta) {
                if (OverlayService.isMegaOrPrimalSpeciesStatic(m.name)) addSpeciesCandidate(m.name)
            }
        }

        val coreDist = buildEmpiricalCoreDistribution(
            league = normLeague,
            metaTargets = input.metaTargets,
            battleLogs = input.battleLogs,
            activeUserElo = input.activeUserElo,
            coachBacklinePriors = input.coachBacklinePriors
        )

        val oppScaledMap = LinkedHashMap<String, Pair<TeamMember, Boolean>>()
        for (tgt in input.metaTargets.take(40)) {
            val rec = OverlayService.resolveRecommendedMovesForSpecies(tgt.name, normLeague) ?: continue
            val scaledOpp = OverlayService.resolveMegaScaledMemberStatic(
                TeamMember(
                    name = rec.name,
                    cp = rec.defaultCp,
                    fastMove = rec.defaultFastMove,
                    chargedMove1 = rec.chargedMove1,
                    chargedMove2 = rec.chargedMove2,
                    ivs = if (tempoCfg.isMasterLeague) "15/15/15" else null,
                    isBestBuddy = false
                ),
                normLeague,
                useRaidHundoMegaIv = false,
                isBestBuddy = false
            )
            oppScaledMap[tgt.name] = scaledOpp to rec.name.startsWith("Shadow ", ignoreCase = true)
        }

        val expanded = ArrayList<Stage1CandidateNode>()
        val baseSpeciesList = baseSpeciesNames.toList()
        val totalBaseSpecies = baseSpeciesList.size
        var lastPoolProgressMs = 0L
        input.onProgress?.invoke(
            "pool",
            0,
            totalBaseSpecies,
            "Evaluating Moveset Variants (0/$totalBaseSpecies species)..."
        )
        for ((spIdx, speciesName) in baseSpeciesList.withIndex()) {
            if (input.isCancelled?.invoke() == true) {
                throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
            }
            val nowMs = System.currentTimeMillis()
            if (spIdx == 0 || spIdx == totalBaseSpecies - 1 || nowMs - lastPoolProgressMs >= 120L) {
                lastPoolProgressMs = nowMs
                input.onProgress?.invoke(
                    "pool",
                    spIdx + 1,
                    totalBaseSpecies,
                    "Evaluating Moveset Variants (${spIdx + 1}/$totalBaseSpecies species · ${expanded.size} variants)"
                )
            }
            val rec = OverlayService.resolveRecommendedMovesForSpecies(speciesName, normLeague) ?: continue
            val isMega = OverlayService.isMegaOrPrimalSpeciesStatic(rec.name)
            val isShadow = rec.name.startsWith("Shadow ", ignoreCase = true)
            val baseKey = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(rec.name)).lowercase()
            val dex = getCanonicalDex(rec.name, rec)
            val plusMoveName = if (isMega) OverlayService.resolveMegaPlusMoveStatic(rec.name, normLeague, input.prefs) else null

            val ownedMatches = if (input.builtRoster.isNotEmpty()) {
                IvMatrixEngine.findMatchingBuiltPokemon(input.builtRoster, rec.name, normLeague)
            } else emptyList()
            val bestOwned = ownedMatches.maxWithOrNull(compareBy<BuiltPokemonEntry> { it.cp }.thenBy { it.updatedAt })

            val scaledStd = OverlayService.resolveMegaScaledMemberStatic(
                TeamMember(
                    name = rec.name,
                    cp = if (bestOwned != null && tempoCfg.cpCap < 10000) bestOwned.cp else rec.defaultCp,
                    fastMove = rec.defaultFastMove,
                    chargedMove1 = rec.chargedMove1,
                    chargedMove2 = rec.chargedMove2,
                    ivs = bestOwned?.ivs ?: if (tempoCfg.isMasterLeague) "15/15/15" else null,
                    plusMoveLevel = if (plusMoveName != null) 4 else null,
                    isBestBuddy = false,
                    builtPokemonId = bestOwned?.id
                ),
                normLeague,
                useRaidHundoMegaIv = input.useRaidHundoMegaIv,
                isBestBuddy = false
            )
            if (tempoCfg.cpCap < 10000 && scaledStd.cp > tempoCfg.cpCap) continue
            if (tempoCfg.cpCap < 10000 && scaledStd.cp < (tempoCfg.cpCap * 0.72).toInt()) continue

            val (fastPool, chargedPool) = OverlayService.getAvailableMovePoolForSpeciesStatic(rec.name, normLeague)
            val stdLegacyMoves = listOf(scaledStd.fastMove, scaledStd.chargedMove1, scaledStd.chargedMove2)
                .filter { OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, it) }
                .map { it.replace("*", "").trim().lowercase() }
            val ownsAllStdLegacy = stdLegacyMoves.isEmpty() || bestOwned == null || stdLegacyMoves.all { lm ->
                ownedMatches.any { om ->
                    listOf(om.fastMove, om.chargedMove1, om.chargedMove2).any { m ->
                        m.replace("*", "").trim().lowercase() == lm
                    }
                }
            }

            var baselineFast = scaledStd.fastMove
            var baselineC1 = scaledStd.chargedMove1
            var baselineC2 = scaledStd.chargedMove2
            val baselineBuiltId = bestOwned?.id

            if (!ownsAllStdLegacy && bestOwned != null) {
                val nonLegFast = fastPool.firstOrNull { !OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, it) }
                    ?: (if (!OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, scaledStd.fastMove)) scaledStd.fastMove else fastPool.firstOrNull())
                    ?: scaledStd.fastMove
                val nonLegCharged = chargedPool.filter { !OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, it) }
                    .map { cm -> cm to OverlayService.resolveChargedMoveStatsStatic(cm, rec.types.firstOrNull() ?: "normal") }
                val nonLegBait = nonLegCharged
                    .minWithOrNull(compareBy<Pair<String, OverlayService.Companion.MoveStats>> { it.second.energyCost }.thenByDescending { it.second.power })
                    ?.first
                    ?: (if (!OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, scaledStd.chargedMove1)) scaledStd.chargedMove1 else scaledStd.chargedMove2)
                val nonLegNuke = nonLegCharged
                    .filter { !it.first.equals(nonLegBait, ignoreCase = true) }
                    .maxByOrNull { it.second.power.toDouble() / max(35, it.second.energyCost) }
                    ?.first
                    ?: nonLegBait
                baselineFast = nonLegFast
                baselineC1 = nonLegBait
                baselineC2 = nonLegNuke
            }

            data class VariantSpec(
                val suffix: String,
                val fast: String,
                val c1: String,
                val c2: String,
                val isAlt: Boolean,
                val isSpiceTech: Boolean,
                val isLegacyUpgrade: Boolean,
                val builtId: String?
            )
            val variants = ArrayList<VariantSpec>(5)
            variants.add(VariantSpec("std", baselineFast, baselineC1, baselineC2, false, false, false, baselineBuiltId))
            if (!ownsAllStdLegacy && bestOwned != null) {
                variants.add(VariantSpec("leg-upg", scaledStd.fastMove, scaledStd.chargedMove1, scaledStd.chargedMove2, false, false, true, null))
            }

            // GUARDRAIL #2: Strictly gate alt movesets in Stage 1 candidate expansion
            if (allowAltMovesets) {
                val seen = HashSet<String>()
                for (vs in variants) seen.add("${vs.fast}|${vs.c1}|${vs.c2}".lowercase())
                val defType = rec.types.firstOrNull() ?: "normal"
                val c1Stats = OverlayService.resolveChargedMoveStatsStatic(baselineC1, defType)
                val c2Stats = OverlayService.resolveChargedMoveStatsStatic(baselineC2, defType)
                var altAdded = 0

                for (altFast in fastPool.take(2)) {
                    if (altAdded >= 1) break
                    if (!altFast.equals(baselineFast, ignoreCase = true)) {
                        val sig = "$altFast|$baselineC1|$baselineC2".lowercase()
                        if (seen.add(sig)) {
                            variants.add(VariantSpec("altF${altAdded + 1}", altFast, baselineC1, baselineC2, true, false, false, baselineBuiltId))
                            altAdded++
                        }
                    }
                }
                val remCharged = chargedPool
                    .filter { !it.equals(baselineC1, ignoreCase = true) && !it.equals(baselineC2, ignoreCase = true) }
                    .filter {
                        !OverlayService.isPoolDominatedOrIllegalAltChargedMoveStatic(
                            moveName = it,
                            poolMoveNames = chargedPool,
                            recommendedMoveNames = listOf(rec.chargedMove1, rec.chargedMove2),
                            speciesTypes = rec.types,
                            cpCap = tempoCfg.cpCap
                        )
                    }
                    .map { cm -> cm to OverlayService.resolveChargedMoveStatsStatic(cm, defType) }
                    .sortedWith(
                        compareByDescending<Pair<String, OverlayService.Companion.MoveStats>> {
                            if (!it.second.type.equals(c1Stats.type, true) && !it.second.type.equals(c2Stats.type, true)) 1 else 0
                        }.thenByDescending { it.second.power.toDouble() / max(35, it.second.energyCost) }
                    )
                val c1IsLegacy = OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, baselineC1)
                val c2IsLegacy = OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, baselineC2)
                val c1Energy = if (c1Stats.energyCost > 0) c1Stats.energyCost else 50
                val c2Energy = if (c2Stats.energyCost > 0) c2Stats.energyCost else 50
                for ((altC, altCStats) in remCharged.take(3)) {
                    if (altAdded >= 3) break
                    val altEnergy = if (altCStats.energyCost > 0) altCStats.energyCost else 50
                    val replaceSlot2 = when {
                        c1IsLegacy && !c2IsLegacy -> !(altEnergy <= 45 && c1Energy >= 55 && c2Energy >= 55)
                        c2IsLegacy && !c1IsLegacy -> c1Energy <= 45 && altEnergy >= 55
                        else -> c2Energy >= c1Energy
                    }
                    val nextC1 = if (replaceSlot2) baselineC1 else altC
                    val nextC2 = if (replaceSlot2) altC else baselineC2
                    val sig = "$baselineFast|$nextC1|$nextC2".lowercase()
                    if (seen.add(sig)) {
                        variants.add(VariantSpec("altC${altAdded + 1}", baselineFast, nextC1, nextC2, true, false, false, baselineBuiltId))
                        altAdded++
                    }
                }

                // 2-move non-legacy surprise coverage pair (e.g., Aqua Tail + Fire Blast, Iron Head + Outrage) for #5 Spice
                val nonLegPool = chargedPool
                    .filter {
                        !OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, it) &&
                            !OverlayService.isPoolDominatedOrIllegalAltChargedMoveStatic(
                                moveName = it,
                                poolMoveNames = chargedPool,
                                recommendedMoveNames = listOf(rec.chargedMove1, rec.chargedMove2),
                                speciesTypes = rec.types,
                                cpCap = tempoCfg.cpCap
                            )
                    }
                    .map { cm -> cm to OverlayService.resolveChargedMoveStatsStatic(cm, defType) }
                val offBaselineNonLeg = nonLegPool
                    .filter { !it.first.equals(baselineC1, true) && !it.first.equals(baselineC2, true) }
                    .sortedWith(
                        compareByDescending<Pair<String, OverlayService.Companion.MoveStats>> {
                            if (!it.second.type.equals(c1Stats.type, true) && !it.second.type.equals(c2Stats.type, true)) 1 else 0
                        }.thenByDescending { it.second.power.toDouble() / max(35, if (it.second.energyCost > 0) it.second.energyCost else 50) }
                    )
                val closerSearchPool = if (offBaselineNonLeg.isNotEmpty()) offBaselineNonLeg else nonLegPool
                for ((closerName, closerStats) in closerSearchPool) {
                    val baitCandidates = nonLegPool
                        .filter {
                            !it.first.equals(closerName, true) &&
                                !it.second.type.equals(closerStats.type, true) &&
                                (if (it.second.energyCost > 0) it.second.energyCost else 50) <= 55
                        }
                        .sortedByDescending { pair ->
                            val eCost = if (pair.second.energyCost > 0) pair.second.energyCost else 50
                            val hasStab = if (rec.types.any { it.equals(pair.second.type, true) }) 0.30 else 0.0
                            hasStab + (55 - eCost) * 0.025 + (pair.second.power.toDouble() / max(35, eCost)) * 0.35
                        }
                    var addedSpiceTech = false
                    for ((baitName, _) in baitCandidates) {
                        val sig = "$baselineFast|$baitName|$closerName".lowercase()
                        val revSig = "$baselineFast|$closerName|$baitName".lowercase()
                        if (!seen.contains(sig) && !seen.contains(revSig)) {
                            seen.add(sig)
                            variants.add(VariantSpec("spiceTech", baselineFast, baitName, closerName, true, true, false, baselineBuiltId))
                            addedSpiceTech = true
                            break
                        }
                    }
                    if (addedSpiceTech) break
                }
            }

            val baseLegacySet = listOf(baselineFast, baselineC1, baselineC2)
                .filter { OverlayService.isSpeciesLegacyOrSpecialMoveStatic(rec.name, it) }
                .map { it.replace("*", "").trim().lowercase() }
            fun hasHeavyDebuff(m1: String, m2: String): Boolean = listOf(m1, m2).any { mn ->
                val bf = OverlayService.resolveMoveBuffEffectStatic(mn)
                bf.chance >= 0.5 && (bf.selfAtkDelta <= -2 || bf.selfDefDelta <= -2)
            }
            val baseHadHeavyDebuff = hasHeavyDebuff(baselineC1, baselineC2)
            val speciesVarNodes = ArrayList<Stage1CandidateNode>(variants.size)

            val effStats = OverlayService.resolveRecommendedMovesForSpecies(
                rec.name,
                normLeague,
                scaledStd.cp.takeIf { it > 0 },
                scaledStd.ivs,
                false
            ) ?: rec
            for (v in variants) {
                val fMove = v.fast
                val c1 = v.c1
                val c2 = v.c2
                val memberVar = scaledStd.copy(fastMove = fMove, chargedMove1 = c1, chargedMove2 = c2, builtPokemonId = v.builtId)
                val statsWithMoves = effStats.copy(
                    defaultFastMove = fMove,
                    fastTurns = OverlayService.resolveFastTurnsStatic(fMove, effStats.fastTurns),
                    chargedMove1 = c1,
                    chargedMove2 = c2
                )
                val (zBeatRaw, zPaceRaw, zBulkRaw) = computeRawTempoMetrics(statsWithMoves, memberVar, plusMoveName)

                val ratingsMap = LinkedHashMap<String, MatchupMatrixTriple>()
                var evWeighted = 0.0
                var wSum = 0.0
                for (tgt in input.metaTargets.take(35)) {
                    val oppPair = oppScaledMap[tgt.name] ?: continue
                    val oppM = oppPair.first
                    fun eval(sU: Int, sO: Int): Int = OverlayService.calculateMatchupRatingStatic(
                        myName = memberVar.name,
                        oppName = oppM.name,
                        userShields = sU,
                        oppShields = sO,
                        league = normLeague,
                        myFastMove = memberVar.fastMove,
                        myCharged1 = memberVar.chargedMove1,
                        myCharged2 = memberVar.chargedMove2,
                        myCp = memberVar.cp,
                        myIvs = memberVar.ivs,
                        myPlusMoveLevel = memberVar.plusMoveLevel,
                        myIsBestBuddy = memberVar.isBestBuddy == true,
                        oppIvs = oppM.ivs,
                        oppCp = oppM.cp,
                        oppIsBestBuddy = false,
                        oppFastMove = oppM.fastMove,
                        oppCharged1 = oppM.chargedMove1,
                        oppCharged2 = oppM.chargedMove2
                    )
                    val r00 = eval(0, 0)
                    val r11 = eval(1, 1)
                    val r22 = eval(2, 2)
                    val r10 = eval(1, 0)
                    val r01 = eval(0, 1)
                    ratingsMap[tgt.name] = MatchupMatrixTriple(r00, r11, r22, r10, r01)
                    evWeighted += r11.toDouble() * tgt.weight
                    wSum += tgt.weight
                }

                val metaEv1v1 = if (wSum > 0.0) evWeighted / wSum else 500.0
                var sCb = 0.0
                for (c in coreDist.top25Cores) {
                    val ra = ratingsMap[c.oppA]?.r11 ?: 500
                    val rb = ratingsMap[c.oppB]?.r11 ?: 500
                    sCb += c.weight * min(ra, rb).toDouble()
                }

                val rawMetaRank = metaRankByName[rec.name.lowercase()] ?: metaRankByName[speciesName.lowercase()] ?: 999
                val staticLeagueRank = when {
                    isMl -> rec.mlRank
                    tempoCfg.cpCap == 2500 -> rec.ulRank
                    else -> rec.glRank
                }
                val metaRank = if (rankingsEntries.isEmpty() && staticLeagueRank in 1..900) {
                    max(rawMetaRank, staticLeagueRank)
                } else {
                    rawMetaRank
                }
                val metaTier = when {
                    metaRank <= if (isMl) 25 else 45 -> SpeciesMetaTier.STAPLE
                    metaRank <= if (isMl) 55 else 110 -> SpeciesMetaTier.BREAKER
                    else -> SpeciesMetaTier.SPICE
                }
                val isMlSubCapFiller = tempoCfg.cpCap >= 10000 && !isMega && memberVar.cp < 3850 && metaRank > 35

                val vLowSet = setOf(fMove, c1, c2).map { it.replace("*", "").trim().lowercase() }.toSet()
                val dropsLegacy = !v.isLegacyUpgrade && baseLegacySet.any { !vLowSet.contains(it) }
                val addsDebuff = !baseHadHeavyDebuff && hasHeavyDebuff(c1, c2)

                val effBulkProd = statsWithMoves.def * (if (isShadow) 0.8333333 else 1.0) * statsWithMoves.hp.toDouble()
                speciesVarNodes.add(
                    Stage1CandidateNode(
                        id = "${rec.name}#$fMove/$c1/$c2",
                        name = rec.name,
                        baseKey = baseKey,
                        dex = dex,
                        isMega = isMega,
                        isShadow = isShadow,
                        isAltMoveset = v.isAlt,
                        isSpiceTechMoveset = v.isSpiceTech,
                        dropsLegacyMove = dropsLegacy,
                        addsHeavySelfDebuff = addsDebuff,
                        deltaEvVsStd = 0.0,
                        maxCounterFlipGain = 0,
                        builtPokemonId = v.builtId,
                        isLegacyUpgradeTarget = v.isLegacyUpgrade,
                        isMlSubCapFiller = isMlSubCapFiller,
                        metaRank = metaRank,
                        metaTier = metaTier,
                        standardFastMove = baselineFast,
                        standardCharged1 = baselineC1,
                        standardCharged2 = baselineC2,
                        member = memberVar,
                        stats = statsWithMoves,
                        plusMoveName = plusMoveName,
                        zBeatRaw = zBeatRaw,
                        zPaceRaw = zPaceRaw,
                        zBulkRaw = zBulkRaw,
                        zBeat = 0.5,
                        zPace = 0.5,
                        zBulk = 0.5,
                        effBulkProd = effBulkProd,
                        bulkRatio = 1.0,
                        sCb = sCb,
                        metaEv1v1 = metaEv1v1,
                        ratingsByTarget = ratingsMap,
                        types = statsWithMoves.types,
                        weaknesses = computeTypeWeaknesses(statsWithMoves.types)
                    )
                )
            }
            val stdRef = speciesVarNodes.firstOrNull()
            if (stdRef != null) {
                val top25Meta = input.metaTargets.take(25)
                for (vn in speciesVarNodes) {
                    if (vn !== stdRef) {
                        vn.deltaEvVsStd = vn.metaEv1v1 - stdRef.metaEv1v1
                        var maxFlip = 0
                        for (tgt in top25Meta) {
                            val sr = stdRef.ratingsByTarget[tgt.name] ?: continue
                            val vr = vn.ratingsByTarget[tgt.name] ?: continue
                            if (sr.r11 < 520 || sr.r00 < 520) {
                                val g = max(vr.r00 - sr.r00, vr.r11 - sr.r11)
                                if (g > maxFlip) maxFlip = g
                            }
                        }
                        vn.maxCounterFlipGain = maxFlip
                    }
                    expanded.add(vn)
                }
            }
        }

        val keepMap = LinkedHashMap<String, Stage1CandidateNode>()
        val featSet = input.featuredPokemon.map { it.lowercase() }.toSet()
        for (n in expanded) {
            if (featSet.contains(n.name.lowercase()) && !n.isAltMoveset && !n.isLegacyUpgradeTarget) keepMap[n.id] = n
        }

        val stapleBudget = min(poolCap, if (isMl) 32 else 54)
        val byEvAll = expanded.sortedByDescending { it.metaEv1v1 }
        var stapleRetained = 0
        val seenStapleForm = HashSet<String>()
        for (n in byEvAll) {
            if (n.metaTier != SpeciesMetaTier.STAPLE || n.isAltMoveset || n.isLegacyUpgradeTarget) continue
            val formKey = "${n.baseKey}|${if (n.isShadow) "shadow" else "normal"}"
            if (seenStapleForm.add(formKey)) {
                keepMap[n.id] = n
                stapleRetained++
                if (stapleRetained >= stapleBudget) break
            }
        }

        val offMetaPoolCap = max(4, ceil(poolCap * 0.22).toInt())
        val spicePoolCap = max(2, ceil(poolCap * 0.15).toInt())
        var offMetaCount = keepMap.values.count { it.metaTier != SpeciesMetaTier.STAPLE && !it.isAltMoveset && !it.isLegacyUpgradeTarget }
        var spiceCount = keepMap.values.count { it.metaTier == SpeciesMetaTier.SPICE && !it.isAltMoveset && !it.isLegacyUpgradeTarget }
        val byCb = expanded.sortedByDescending { it.sCb }
        for (n in byCb) {
            if (keepMap.size >= poolCap || offMetaCount >= offMetaPoolCap) break
            if (keepMap.containsKey(n.id) || n.isAltMoveset || n.isLegacyUpgradeTarget || n.metaTier == SpeciesMetaTier.STAPLE) continue
            if (n.metaTier == SpeciesMetaTier.SPICE && spiceCount >= spicePoolCap) continue
            keepMap[n.id] = n
            offMetaCount++
            if (n.metaTier == SpeciesMetaTier.SPICE) spiceCount++
        }
        for (n in byEvAll) {
            if (keepMap.size >= poolCap) break
            if (keepMap.containsKey(n.id) || n.isAltMoveset || n.isLegacyUpgradeTarget) continue
            if (n.metaTier != SpeciesMetaTier.STAPLE) {
                if (offMetaCount >= offMetaPoolCap) continue
                if (n.metaTier == SpeciesMetaTier.SPICE && spiceCount >= spicePoolCap) continue
                offMetaCount++
                if (n.metaTier == SpeciesMetaTier.SPICE) spiceCount++
            }
            keepMap[n.id] = n
        }
        if (allowAltMovesets || expanded.any { it.isLegacyUpgradeTarget }) {
            val keptSpeciesNames = keepMap.values
                .filter { !it.isAltMoveset && !it.isLegacyUpgradeTarget }
                .map { it.name.lowercase() }
                .toSet()
            for (spNameLower in keptSpeciesNames) {
                val vars = expanded.filter {
                    it.name.lowercase() == spNameLower && (it.isAltMoveset || it.isLegacyUpgradeTarget)
                }
                vars.firstOrNull { it.isLegacyUpgradeTarget }?.let { keepMap[it.id] = it }
                val bestStyle = vars.filter { it.isAltMoveset && !it.isSpiceTechMoveset && isVariantEligibleForSlot(it, TempoSlotKind.PACE) }
                    .maxByOrNull { it.deltaEvVsStd }
                if (bestStyle != null) keepMap[bestStyle.id] = bestStyle
                val bestSpice = vars.filter { it.isAltMoveset && it !== bestStyle && isVariantEligibleForSlot(it, TempoSlotKind.SPICE) }
                    .maxWithOrNull(compareBy<Stage1CandidateNode> { it.maxCounterFlipGain }.thenBy { it.deltaEvVsStd })
                if (bestSpice != null) keepMap[bestSpice.id] = bestSpice
                val bestCovAlt = vars.filter { it.isAltMoveset && it !== bestStyle && it !== bestSpice && (it.isSpiceTechMoveset || isVariantEligibleForSlot(it, TempoSlotKind.SPICE)) }
                    .maxWithOrNull(compareBy<Stage1CandidateNode> { it.maxCounterFlipGain }.thenBy { it.deltaEvVsStd })
                if (bestCovAlt != null) keepMap[bestCovAlt.id] = bestCovAlt
            }
        }

        val pruned = keepMap.values.toList()
        val bestStdByDex = HashMap<Int, Stage1CandidateNode>()
        for (n in pruned) {
            if (n.isAltMoveset || n.isLegacyUpgradeTarget) continue
            val prev = bestStdByDex[n.dex]
            if (prev == null || n.metaRank < prev.metaRank || (n.metaRank == prev.metaRank && n.metaEv1v1 > prev.metaEv1v1)) {
                bestStdByDex[n.dex] = n
            }
        }
        val apexByName = HashMap<String, String>()
        for (n in pruned) {
            if (n.isAltMoveset || n.isLegacyUpgradeTarget) continue
            val apex = bestStdByDex[n.dex]
            if (apex != null &&
                !apex.name.equals(n.name, ignoreCase = true) &&
                !OverlayService.stripShadowPrefixStatic(apex.name).equals(OverlayService.stripShadowPrefixStatic(n.name), ignoreCase = true) &&
                apex.metaRank + 10 <= n.metaRank
            ) {
                apexByName[n.name.lowercase()] = apex.id
            }
        }
        for (n in pruned) {
            apexByName[n.name.lowercase()]?.let { n.apexSiblingStdNodeId = it }
        }
        val stdBulks = pruned
            .filter { !it.isAltMoveset && !it.isLegacyUpgradeTarget && it.effBulkProd > 0.0 }
            .map { it.effBulkProd }
            .sorted()
        val fallbackBulkMedian = when {
            tempoCfg.cpCap >= 10000 -> 46000.0
            tempoCfg.cpCap == 2500 -> 32500.0
            tempoCfg.cpCap <= 500 -> 6500.0
            else -> 18500.0
        }
        val leagueMedianBulkProd = if (stdBulks.isNotEmpty()) stdBulks[stdBulks.size / 2] else fallbackBulkMedian

        val normBeat = winsorizedNormalizePool(pruned.map { it.zBeatRaw })
        val normPace = winsorizedNormalizePool(pruned.map { it.zPaceRaw })
        val normBulk = winsorizedNormalizePool(pruned.map { it.zBulkRaw })
        for (idx in pruned.indices) {
            pruned[idx].zBeat = normBeat[idx]
            pruned[idx].zPace = normPace[idx]
            pruned[idx].zBulk = normBulk[idx]
            pruned[idx].bulkRatio = pruned[idx].effBulkProd / max(1.0, leagueMedianBulkProd)
        }

        return Triple(pruned, coreDist, gmHash)
    }

    internal fun buildStage1NodeForMember(
        rawMember: TeamMember,
        league: String,
        metaTargets: List<MetaTargetWeight>,
        coreDist: EmpiricalCoreDistribution,
        useRaidHundoMegaIv: Boolean = false
    ): Stage1CandidateNode? {
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(league)
        val normLeague = tempoCfg.league
        val rec = OverlayService.resolveRecommendedMovesForSpecies(rawMember.name, normLeague)
        val speciesName = rec?.name?.takeIf { it.isNotBlank() } ?: rawMember.name
        val resolved = OverlayService.resolveMegaScaledMemberStatic(
            rawMember.copy(
                name = speciesName,
                fastMove = rawMember.fastMove.ifBlank { rec?.defaultFastMove ?: "Quick Attack" },
                chargedMove1 = rawMember.chargedMove1.ifBlank { rec?.chargedMove1 ?: "Body Slam" },
                chargedMove2 = rawMember.chargedMove2.ifBlank { rec?.chargedMove2 ?: "Surf" },
                ivs = rawMember.ivs ?: if (tempoCfg.isMasterLeague) "15/15/15" else null
            ),
            normLeague,
            useRaidHundoMegaIv = useRaidHundoMegaIv,
            isBestBuddy = rawMember.isBestBuddy == true
        )
        val baseMeta = OverlayService.resolveRecommendedMovesForSpecies(
            speciesName,
            normLeague,
            resolved.cp.takeIf { it > 0 },
            resolved.ivs,
            resolved.isBestBuddy == true
        ) ?: rec ?: return null
        val statsWithMoves = baseMeta.copy(
            defaultFastMove = resolved.fastMove,
            fastTurns = OverlayService.resolveFastTurnsStatic(resolved.fastMove, baseMeta.fastTurns),
            chargedMove1 = resolved.chargedMove1,
            chargedMove2 = resolved.chargedMove2
        )
        val isMega = OverlayService.isMegaOrPrimalSpeciesStatic(speciesName)
        val isShadow = speciesName.startsWith("Shadow ", ignoreCase = true)
        val plusMoveName = if (isMega) OverlayService.resolveMegaPlusMoveStatic(speciesName, normLeague, null) else null
        val (zBeatRaw, zPaceRaw, zBulkRaw) = computeRawTempoMetrics(statsWithMoves, resolved, plusMoveName)
        val baseKey = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(speciesName)).lowercase()
        val dex = getCanonicalDex(speciesName, statsWithMoves)

        val ratingsMap = LinkedHashMap<String, MatchupMatrixTriple>()
        var evWeighted = 0.0
        var wSum = 0.0
        for (tgt in metaTargets.take(35)) {
            val oppRec = OverlayService.resolveRecommendedMovesForSpecies(tgt.name, normLeague)
            val oppM = OverlayService.resolveMegaScaledMemberStatic(
                TeamMember(
                    name = oppRec?.name ?: tgt.name,
                    cp = oppRec?.defaultCp ?: 1500,
                    fastMove = oppRec?.defaultFastMove ?: "Quick Attack",
                    chargedMove1 = oppRec?.chargedMove1 ?: "Body Slam",
                    chargedMove2 = oppRec?.chargedMove2 ?: "Surf",
                    ivs = if (tempoCfg.isMasterLeague) "15/15/15" else null,
                    isBestBuddy = false
                ),
                normLeague,
                useRaidHundoMegaIv = false,
                isBestBuddy = false
            )
            fun evalS(uS: Int, oS: Int): Int = OverlayService.calculateMatchupRatingStatic(
                myName = resolved.name,
                oppName = oppM.name,
                userShields = uS,
                oppShields = oS,
                league = normLeague,
                myFastMove = resolved.fastMove,
                myCharged1 = resolved.chargedMove1,
                myCharged2 = resolved.chargedMove2,
                myCp = resolved.cp,
                myIvs = resolved.ivs,
                myPlusMoveLevel = resolved.plusMoveLevel,
                myIsBestBuddy = resolved.isBestBuddy == true,
                oppIvs = oppM.ivs,
                oppCp = oppM.cp,
                oppIsBestBuddy = false,
                oppFastMove = oppM.fastMove,
                oppCharged1 = oppM.chargedMove1,
                oppCharged2 = oppM.chargedMove2
            )
            val r00 = evalS(0, 0)
            val r11 = evalS(1, 1)
            val r22 = evalS(2, 2)
            val r10 = evalS(1, 0)
            val r01 = evalS(0, 1)
            ratingsMap[tgt.name] = MatchupMatrixTriple(r00, r11, r22, r10, r01)
            evWeighted += r11.toDouble() * tgt.weight
            wSum += tgt.weight
        }
        val metaEv1v1 = if (wSum > 0.0) evWeighted / wSum else 500.0
        var sCb = 0.0
        for (c in coreDist.top25Cores) {
            val ra = ratingsMap[c.oppA]?.r11 ?: 500
            val rb = ratingsMap[c.oppB]?.r11 ?: 500
            sCb += c.weight * min(ra, rb).toDouble()
        }
        val effBulkProd = statsWithMoves.def * (if (isShadow) 0.8333333 else 1.0) * statsWithMoves.hp.toDouble()
        val fallbackBulkMedian = when {
            tempoCfg.cpCap >= 10000 -> 46000.0
            tempoCfg.cpCap == 2500 -> 32500.0
            tempoCfg.cpCap <= 500 -> 6500.0
            else -> 18500.0
        }
        return Stage1CandidateNode(
            id = "$speciesName#${resolved.fastMove}/${resolved.chargedMove1}/${resolved.chargedMove2}#${resolved.ivs ?: "def"}#${if (resolved.isBestBuddy == true) 1 else 0}",
            name = speciesName,
            baseKey = baseKey,
            dex = dex,
            isMega = isMega,
            isShadow = isShadow,
            isAltMoveset = false,
            isSpiceTechMoveset = false,
            dropsLegacyMove = false,
            addsHeavySelfDebuff = false,
            deltaEvVsStd = 0.0,
            maxCounterFlipGain = 0,
            builtPokemonId = resolved.builtPokemonId,
            isLegacyUpgradeTarget = false,
            isMlSubCapFiller = false,
            metaRank = 1,
            metaTier = SpeciesMetaTier.STAPLE,
            standardFastMove = rec?.defaultFastMove ?: resolved.fastMove,
            standardCharged1 = rec?.chargedMove1 ?: resolved.chargedMove1,
            standardCharged2 = rec?.chargedMove2 ?: resolved.chargedMove2,
            member = resolved,
            stats = statsWithMoves,
            plusMoveName = plusMoveName,
            zBeatRaw = zBeatRaw,
            zPaceRaw = zPaceRaw,
            zBulkRaw = zBulkRaw,
            zBeat = 0.5,
            zPace = 0.5,
            zBulk = 0.5,
            effBulkProd = effBulkProd,
            bulkRatio = effBulkProd / max(1.0, fallbackBulkMedian),
            sCb = sCb,
            metaEv1v1 = metaEv1v1,
            ratingsByTarget = ratingsMap,
            types = statsWithMoves.types,
            weaknesses = computeTypeWeaknesses(statsWithMoves.types)
        )
    }

    internal fun getPairRating(n: Stage1CandidateNode, oppName: String, sU: Int, sO: Int): Int {
        val m = n.ratingsByTarget[oppName] ?: return 500
        return when {
            sU == 0 && sO == 0 -> m.r00
            sU == 2 && sO == 2 -> m.r22
            sU == 1 && sO == 0 -> m.r10
            sU == 0 && sO == 1 -> m.r01
            else -> m.r11
        }
    }

    private fun sharedTypeCount(a: Stage1CandidateNode, b: Stage1CandidateNode): Int {
        var c = 0
        for (t in a.types) if (b.types.any { it.equals(t, ignoreCase = true) }) c++
        return c
    }

    private fun sharedWeaknessesList(a: Stage1CandidateNode, b: Stage1CandidateNode): List<String> {
        return a.weaknesses.filter { b.weaknesses.contains(it) }
    }

    fun isValidAbcStructure(
        lead: Stage1CandidateNode,
        swap: Stage1CandidateNode,
        closer: Stage1CandidateNode
    ): Boolean {
        if (sharedTypeCount(swap, closer) > 0) return false
        val shBC = sharedWeaknessesList(swap, closer)
        if (shBC.isNotEmpty()) return false
        val shAB = sharedWeaknessesList(lead, swap)
        val shAC = sharedWeaknessesList(lead, closer)
        if (shAB.size > 1 || shAC.size > 1) return false
        for (w in shAB) {
            if (closer.weaknesses.contains(w) || OverlayService.getTypeEffectivenessStatic(w, closer.types) > 0.65) return false
        }
        for (w in shAC) {
            if (swap.weaknesses.contains(w) || OverlayService.getTypeEffectivenessStatic(w, swap.types) > 0.65) return false
        }
        var sharedTypePairs = 0
        if (sharedTypeCount(lead, swap) > 0) {
            if (shAB.isNotEmpty()) return false
            sharedTypePairs++
        }
        if (sharedTypeCount(lead, closer) > 0) {
            if (shAC.isNotEmpty()) return false
            sharedTypePairs++
        }
        return sharedTypePairs <= 1
    }

    fun isValidAbbStructure(
        lead: Stage1CandidateNode,
        back1: Stage1CandidateNode,
        back2: Stage1CandidateNode,
        targets: List<MetaTargetWeight>
    ): Boolean {
        val shBC = sharedWeaknessesList(back1, back2)
        if (shBC.isEmpty()) return false
        for (w in shBC) {
            if (lead.weaknesses.contains(w)) return false
        }
        if (shBC.any { OverlayService.getTypeEffectivenessStatic(it, lead.types) < 0.85 }) {
            return true
        }
        val top25 = targets.take(25)
        for (w in shBC) {
            var sum = 0
            var cnt = 0
            for (t in top25) {
                val sp = OverlayService.resolveRecommendedMovesForSpecies(t.name, "GREAT LEAGUE")
                if (sp != null && sp.types.any { it.equals(w, ignoreCase = true) }) {
                    sum += getPairRating(lead, t.name, 1, 1)
                    cnt++
                }
            }
            if (cnt == 0 || sum.toDouble() / cnt.toDouble() < 560.0) return false
        }
        return true
    }

    fun isVariantEligibleForSlot(
        node: Stage1CandidateNode,
        slotKind: TempoSlotKind
    ): Boolean {
        if (node.isMlSubCapFiller && slotKind != TempoSlotKind.SPICE) {
            return false
        }
        if (node.isSpiceTechMoveset && slotKind != TempoSlotKind.SPICE) {
            return false
        }
        if (node.isLegacyUpgradeTarget) {
            return slotKind == TempoSlotKind.BEST_OVERALL && node.deltaEvVsStd >= 25.0
        }
        if (!node.isAltMoveset) return true
        val debuffTax = if (node.addsHeavySelfDebuff) 8.0 else 0.0
        if (slotKind == TempoSlotKind.BEST_OVERALL) {
            val req = (if (node.dropsLegacyMove) 30.0 else 15.0) + debuffTax
            return node.deltaEvVsStd >= req
        }
        if (slotKind == TempoSlotKind.SPICE) {
            val minSpiceEv = if (node.isSpiceTechMoveset && node.dropsLegacyMove) -35.0 else -20.0
            return (node.maxCounterFlipGain >= 65 || node.deltaEvVsStd >= 4.0) && node.deltaEvVsStd >= minSpiceEv
        }
        val styleReq = (if (node.dropsLegacyMove) 25.0 else 12.0) + debuffTax
        if (node.deltaEvVsStd >= styleReq) return true
        if (!node.dropsLegacyMove && !node.addsHeavySelfDebuff && node.deltaEvVsStd >= 8.0 && node.maxCounterFlipGain >= 100) {
            return true
        }
        return false
    }

    fun isValidDuoStructure(
        core1: Stage1CandidateNode,
        pivot: Stage1CandidateNode,
        core2: Stage1CandidateNode,
        targets: List<MetaTargetWeight>,
        isMonotypeCup: Boolean = false
    ): Boolean {
        if (!isMonotypeCup && (sharedTypeCount(pivot, core1) > 0 || sharedTypeCount(pivot, core2) > 0)) {
            return false
        }
        if (sharedWeaknessesList(core1, core2).isNotEmpty()) return false
        val top20 = targets.take(20)
        var c1Losses = 0
        var c1Cov = 0
        var c2Losses = 0
        var c2Cov = 0
        var jointSoft1P = 0
        var jointHard1P = 0
        val weakPts = ArrayList<Int>(top20.size)
        val pivotRatings = ArrayList<Int>(top20.size)
        var pivotHardWalls = 0

        for ((idx, t) in top20.withIndex()) {
            val r1 = getPairRating(core1, t.name, 1, 1)
            val r2 = getPairRating(core2, t.name, 1, 1)
            val rP = getPairRating(pivot, t.name, 1, 1)
            if (idx < 15) {
                if (r1 < 485 && rP < 485) jointSoft1P++
                if (r1 < 470 && rP < 470) jointHard1P++
            }
            pivotRatings.add(rP)
            if (rP < 365) pivotHardWalls++
            if (r1 < 475 || max(r1, r2) < 510) weakPts.add(rP)
            if (r1 < 485) {
                c1Losses++
                if (r2 >= 515) c1Cov++
            }
            if (r2 < 485) {
                c2Losses++
                if (r1 >= 515) c2Cov++
            }
        }
        if (!isMonotypeCup && (jointHard1P >= 2 || jointSoft1P > 3)) return false
        val totalLosses = c1Losses + c2Losses
        if (totalLosses > 0) {
            val combined = (c1Cov + c2Cov).toDouble() / totalLosses.toDouble()
            val cov1 = if (c1Losses > 0) c1Cov.toDouble() / c1Losses.toDouble() else 1.0
            val cov2 = if (c2Losses > 0) c2Cov.toDouble() / c2Losses.toDouble() else 1.0
            if (combined < 0.60 || min(cov1, cov2) < 0.45) return false
        }
        val shP1 = sharedWeaknessesList(pivot, core1)
        val shP2 = sharedWeaknessesList(pivot, core2)
        if (shP1.any { shP2.contains(it) || core2.weaknesses.contains(it) }) return false
        if (!isMonotypeCup) {
            if (shP1.isNotEmpty() || shP2.size > 1) return false
            if (shP2.size == 1 && (core1.weaknesses.contains(shP2[0]) || OverlayService.getTypeEffectivenessStatic(shP2[0], core1.types) > 0.65)) {
                return false
            }
        }
        if (weakPts.isNotEmpty() && weakPts.average() < 485.0) return false
        if (pivotRatings.isNotEmpty()) {
            pivotRatings.sort()
            val p15 = pivotRatings[(pivotRatings.size * 0.15).toInt().coerceIn(0, pivotRatings.lastIndex)]
            if (p15 < 385) return false
            if (pivotHardWalls > ceil(top20.size * 0.20).toInt()) return false
        }
        return true
    }

    private fun computeDuoSafeSwapNeutralityBonus(
        core1: Stage1CandidateNode,
        pivot: Stage1CandidateNode,
        core2: Stage1CandidateNode,
        targets: List<MetaTargetWeight>
    ): Double {
        val top20 = targets.take(20)
        if (top20.isEmpty()) return 0.0
        val pivotRatings = ArrayList<Int>(top20.size)
        val weakPts = ArrayList<Int>(top20.size)
        for (t in top20) {
            val r1 = getPairRating(core1, t.name, 1, 1)
            val r2 = getPairRating(core2, t.name, 1, 1)
            val rP = getPairRating(pivot, t.name, 1, 1)
            pivotRatings.add(rP)
            if (r1 < 475 || max(r1, r2) < 510) weakPts.add(rP)
        }
        pivotRatings.sort()
        val p15 = pivotRatings[(pivotRatings.size * 0.15).toInt().coerceIn(0, pivotRatings.lastIndex)]
        val weakAvg = if (weakPts.isNotEmpty()) weakPts.average() else pivot.metaEv1v1
        val pivotBulkStability = (min(1.15, pivot.bulkRatio) - 0.85) * 10.0
        return (p15 - 400) * 0.12 + (weakAvg - 500.0) * 0.08 + pivot.zPace * 14.0 + pivotBulkStability
    }

    fun synthesizeStage1Shortlists(input: Stage1SynthesisInput): Stage1SynthesisOutput {
        val (nodes, coreDist, gmHash) = buildStage1CandidatePool(input)
        val tempoCfg = OverlayService.resolveLeagueTempoConfigStatic(input.league, input.prefs)
        val normLeague = tempoCfg.league
        val archetypes: List<String> = input.archetypes.ifEmpty { listOf("ABC", "ABB", "DUO") }
        val slots: List<TempoSlotKind> = listOf(
            TempoSlotKind.BEST_OVERALL,
            TempoSlotKind.BEATDOWN,
            TempoSlotKind.PACE,
            TempoSlotKind.BULK,
            TempoSlotKind.SPICE
        )
        val keepK = input.shortlistPerSlot.coerceIn(1, 18)
        val featuredLower = input.featuredPokemon.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        fun isFeatNode(n: Stage1CandidateNode): Boolean =
            featuredLower.any { f -> n.name.lowercase() == f || n.baseKey == f }

        val chosenSpeciesNodes = ArrayList<Stage1CandidateNode>(78)
        val addedFormKeys = HashSet<String>()
        val uniqueBaseSpecies = HashSet<String>()
        fun formKeyOf(n: Stage1CandidateNode): String = "${n.baseKey}|${if (n.isShadow) "shadow" else "normal"}"
        fun addSpeciesGroup(stdNode: Stage1CandidateNode) {
            val fk = formKeyOf(stdNode)
            if (!addedFormKeys.add(fk)) return
            uniqueBaseSpecies.add(stdNode.baseKey)
            chosenSpeciesNodes.add(stdNode)
            val spVars = nodes.filter { it.name.equals(stdNode.name, ignoreCase = true) && it !== stdNode }
            val bestUpg = spVars.firstOrNull { it.isLegacyUpgradeTarget && it.deltaEvVsStd >= 25.0 }
            if (bestUpg != null && chosenSpeciesNodes.size < 78) {
                chosenSpeciesNodes.add(bestUpg)
            }
            val bestStyleAlt = spVars
                .filter { it.isAltMoveset && !it.isSpiceTechMoveset && isVariantEligibleForSlot(it, TempoSlotKind.PACE) }
                .maxByOrNull { it.deltaEvVsStd }
            if (bestStyleAlt != null && chosenSpeciesNodes.size < 78) {
                chosenSpeciesNodes.add(bestStyleAlt)
            }
            val bestSpiceAlt = spVars
                .filter { it !== bestStyleAlt && isVariantEligibleForSlot(it, TempoSlotKind.SPICE) }
                .maxWithOrNull(compareBy<Stage1CandidateNode> { it.maxCounterFlipGain }.thenBy { it.deltaEvVsStd })
            if (bestSpiceAlt != null && chosenSpeciesNodes.size < 78) {
                chosenSpeciesNodes.add(bestSpiceAlt)
            }
        }
        for (n in nodes.filter { !it.isAltMoveset && !it.isLegacyUpgradeTarget && isFeatNode(it) }) {
            addSpeciesGroup(n)
        }
        val stapleSorted = nodes
            .filter { !it.isAltMoveset && !it.isLegacyUpgradeTarget && it.metaTier == SpeciesMetaTier.STAPLE }
            .sortedWith(compareBy<Stage1CandidateNode> { it.metaRank }.thenByDescending { it.metaEv1v1 })
        var stapleAdded = 0
        for (n in stapleSorted) {
            if (stapleAdded >= 28) break
            if (!uniqueBaseSpecies.contains(n.baseKey)) {
                addSpeciesGroup(n)
                stapleAdded++
            }
        }
        var dualSibsAdded = 0
        for (n in stapleSorted) {
            if (dualSibsAdded >= 10 || chosenSpeciesNodes.size >= 74) break
            val fk = formKeyOf(n)
            if (uniqueBaseSpecies.contains(n.baseKey) && !addedFormKeys.contains(fk)) {
                addSpeciesGroup(n)
                dualSibsAdded++
            }
        }
        var offMetaAdded = 0
        for (n in nodes.filter { !it.isAltMoveset && !it.isLegacyUpgradeTarget && it.metaTier != SpeciesMetaTier.STAPLE }
            .sortedByDescending { it.sCb }) {
            if (offMetaAdded >= 10 || uniqueBaseSpecies.size >= 38) break
            if (!uniqueBaseSpecies.contains(n.baseKey)) {
                addSpeciesGroup(n)
                offMetaAdded++
            }
        }
        val topNodes = chosenSpeciesNodes.take(78)
        val allTargets = input.metaTargets.take(25)
        val typeDom = HashMap<String, Int>()
        val seenTypeBase = HashSet<String>()
        for (n in topNodes) {
            if (n.isAltMoveset || n.isLegacyUpgradeTarget || !seenTypeBase.add(n.baseKey)) continue
            for (tp in n.types) typeDom[tp] = (typeDom[tp] ?: 0) + 1
        }
        val uniqueSpeciesCnt = max(1, uniqueBaseSpecies.size)
        val isMonotypeCup = typeDom.values.any { it.toDouble() / uniqueSpeciesCnt > 0.70 }

        val buckets = LinkedHashMap<String, MutableMap<TempoSlotKind, MutableList<Stage1ShortlistTrio>>>()
        for (arch in archetypes) {
            val m = LinkedHashMap<TempoSlotKind, MutableList<Stage1ShortlistTrio>>()
            for (s in slots) m[s] = ArrayList()
            buckets[arch] = m
        }

        var combosChecked = 0
        var lastShortlistProgressMs = 0L
        input.onProgress?.invoke(
            "shortlist",
            0,
            topNodes.size,
            "Shortlisting Playstyle Trios (0/${topNodes.size} seeds)..."
        )
        for (i in topNodes.indices) {
            if (input.isCancelled?.invoke() == true) {
                throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
            }
            val nowSlMs = System.currentTimeMillis()
            if (i == 0 || i == topNodes.lastIndex || nowSlMs - lastShortlistProgressMs >= 120L) {
                lastShortlistProgressMs = nowSlMs
                input.onProgress?.invoke(
                    "shortlist",
                    i + 1,
                    topNodes.size,
                    "Shortlisting Playstyle Trios (${i + 1}/${topNodes.size} seeds · $combosChecked trios)"
                )
            }
            val a = topNodes[i]
            for (j in i + 1 until topNodes.size) {
                val b = topNodes[j]
                if (a.dex == b.dex || a.baseKey == b.baseKey) continue
                if (a.isMega && b.isMega) continue
                for (k in j + 1 until topNodes.size) {
                    combosChecked++
                    if ((combosChecked and 511) == 0 && input.isCancelled?.invoke() == true) {
                        throw kotlinx.coroutines.CancellationException("Anti-Meta generation cancelled")
                    }
                    val c = topNodes[k]
                    if (a.dex == c.dex || b.dex == c.dex || a.baseKey == c.baseKey || b.baseKey == c.baseKey) continue
                    val megaCount = (if (a.isMega) 1 else 0) + (if (b.isMega) 1 else 0) + (if (c.isMega) 1 else 0)
                    if (megaCount > (if (tempoCfg.allowMegas) 1 else 0)) continue
                    if (tempoCfg.requireMega && megaCount < 1) continue

                    val triple = listOf(a, b, c)
                    if (featuredLower.isNotEmpty()) {
                        val hasAll = featuredLower.all { f ->
                            triple.any { n -> n.name.lowercase() == f || n.baseKey == f }
                        }
                        if (!hasAll) continue
                    }

                    val nonFeatOffMeta = triple.count { !isFeatNode(it) && it.metaTier != SpeciesMetaTier.STAPLE }
                    val nonFeatSpice = triple.count { !isFeatNode(it) && it.metaTier == SpeciesMetaTier.SPICE }
                    val hasSpiceTechVar = triple.any { it.isSpiceTechMoveset || (it.isAltMoveset && !isVariantEligibleForSlot(it, TempoSlotKind.BEST_OVERALL)) }
                    if (nonFeatOffMeta > 2) continue

                    val zBeatTrio = (a.zBeat + b.zBeat + c.zBeat) / 3.0
                    val zPaceTrio = (a.zPace + b.zPace + c.zPace) / 3.0
                    val zBulkTrio = (a.zBulk + b.zBulk + c.zBulk) / 3.0
                    val sCbTrio = (a.sCb + b.sCb + c.sCb) / 3.0

                    var teamEv = 0.0
                    var wTotal = 0.0
                    var weakPenalty = 0.0
                    for (t in allTargets) {
                        val rA = getPairRating(a, t.name, 1, 1)
                        val rB = getPairRating(b, t.name, 0, 1)
                        val rC = getPairRating(c, t.name, 1, 0)
                        val best = maxOf(rA, rB, rC)
                        val avg = (rA + rB + rC) / 3.0
                        teamEv += t.weight * (0.65 * best + 0.35 * avg)
                        if (best < 470) weakPenalty += t.weight * (470 - best).toDouble()
                        wTotal += t.weight
                    }
                    val normEv = if (wTotal > 0.0) teamEv / wTotal else 500.0
                    val normPen = if (wTotal > 0.0) weakPenalty / wTotal else 0.0
                    val baseScore = normEv - 0.55 * normPen

                    val perms = listOf(
                        Triple(a, b, c),
                        Triple(b, a, c),
                        Triple(c, a, b)
                    )

                    for (arch in archetypes) {
                        var chosenOrder: Triple<Stage1CandidateNode, Stage1CandidateNode, Stage1CandidateNode>? = null
                        when (arch) {
                            "ABB" -> {
                                var bestS = -1e9
                                for ((leadC, o1, o2) in perms) {
                                    val (b1, b2) = if (o2.metaEv1v1 > o1.metaEv1v1 + 12.0) o2 to o1 else o1 to o2
                                    if (isValidAbbStructure(leadC, b1, b2, allTargets)) {
                                        val s = leadC.metaEv1v1 + 0.3 * b1.metaEv1v1
                                        if (s > bestS) {
                                            bestS = s
                                            chosenOrder = Triple(leadC, b1, b2)
                                        }
                                    }
                                }
                            }
                            "ABC" -> {
                                var bestS = -1e9
                                for ((leadC, o1, o2) in perms) {
                                    val (b1, b2) = if (o1.metaEv1v1 >= o2.metaEv1v1 - 12.0) o1 to o2 else o2 to o1
                                    if (isValidAbcStructure(leadC, b1, b2)) {
                                        val s = leadC.metaEv1v1 + 0.25 * b1.metaEv1v1
                                        if (s > bestS) {
                                            bestS = s
                                            chosenOrder = Triple(leadC, b1, b2)
                                        }
                                    }
                                }
                            }
                            else -> {
                                var bestS = -1e9
                                for ((pivC, o1, o2) in perms) {
                                    val (c1, c2) = if (o1.metaEv1v1 >= o2.metaEv1v1) o1 to o2 else o2 to o1
                                    if (isValidDuoStructure(c1, pivC, c2, allTargets, isMonotypeCup)) {
                                        val s = c1.metaEv1v1 + 0.35 * c2.metaEv1v1 + 0.2 * pivC.metaEv1v1 +
                                            computeDuoSafeSwapNeutralityBonus(c1, pivC, c2, allTargets)
                                        if (s > bestS) {
                                            bestS = s
                                            chosenOrder = Triple(c1, pivC, c2)
                                        }
                                    }
                                }
                            }
                        }
                        val order = chosenOrder ?: continue
                        val leadNode = order.first
                        val back1 = order.second
                        val back2 = order.third

                        for (tempoSlot in slots) {
                            if (!triple.all { (isFeatNode(it) && it.isMlSubCapFiller && !it.isAltMoveset) || isVariantEligibleForSlot(it, tempoSlot) }) continue
                            if (tempoSlot == TempoSlotKind.SPICE) {
                                if (!hasSpiceTechVar && (nonFeatOffMeta < 1 || nonFeatOffMeta > 2)) continue
                            } else {
                                if (nonFeatSpice > 0 || nonFeatOffMeta > 1) continue
                            }
                            val spiceBoost = if (triple.any { it.isSpiceTechMoveset }) 16.0 else 0.0
                            val sc = when (tempoSlot) {
                                TempoSlotKind.BEST_OVERALL -> baseScore
                                TempoSlotKind.BEATDOWN -> baseScore + 95.0 * zBeatTrio
                                TempoSlotKind.PACE -> baseScore + 95.0 * zPaceTrio
                                TempoSlotKind.BULK -> baseScore + 95.0 * zBulkTrio
                                TempoSlotKind.SPICE -> 0.55 * baseScore + 0.45 * sCbTrio + (if (nonFeatOffMeta == 2) 45.0 else 0.0) + spiceBoost
                            }
                            val cand = Stage1ShortlistTrio(
                                id = "$arch-${tempoSlot.name}-${leadNode.id}-${back1.id}-${back2.id}",
                                archetype = arch,
                                tempoSlot = tempoSlot,
                                league = normLeague,
                                slots = listOf(leadNode, back1, back2),
                                stage1Score = sc,
                                zBeat = zBeatTrio,
                                zPace = zPaceTrio,
                                zBulk = zBulkTrio,
                                leadEv = leadNode.metaEv1v1,
                                swapEv = back1.metaEv1v1,
                                closerEv = back2.metaEv1v1
                            )
                            val bkt = buckets[arch]?.get(tempoSlot) ?: continue
                            bkt.add(cand)
                        }
                    }
                }
            }
        }

        val maxBucketDex = max(4, ceil(keepK * 0.45).toInt())
        val finalMap: Map<String, Map<TempoSlotKind, List<Stage1ShortlistTrio>>> = archetypes.associateWith { arch ->
            slots.associateWith { s ->
                val rawList = buckets[arch]?.get(s).orEmpty().sortedByDescending { it.stage1Score }
                val seenTrios = HashSet<String>()
                val bucketPairCounts = HashMap<String, Int>()
                val bucketDexCounts = HashMap<Int, Int>()
                val deduped = ArrayList<Stage1ShortlistTrio>(keepK)
                val overflow = ArrayList<Stage1ShortlistTrio>()
                fun pk(x: Int, y: Int): String = if (x <= y) "$x|$y" else "$y|$x"
                for (cand in rawList) {
                    val d0 = cand.slots[0].dex
                    val d1 = cand.slots[1].dex
                    val d2 = cand.slots[2].dex
                    val key = listOf(d0, d1, d2).sorted().joinToString(",")
                    if (!seenTrios.add(key)) continue
                    val pairs = listOf(pk(d0, d1), pk(d0, d2), pk(d1, d2))
                    val okPairs = pairs.all { (bucketPairCounts[it] ?: 0) < 3 }
                    val okDex = cand.slots.all { isFeatNode(it) || (bucketDexCounts[it.dex] ?: 0) < maxBucketDex }
                    if (okPairs && okDex) {
                        deduped.add(cand)
                        for (p in pairs) bucketPairCounts[p] = (bucketPairCounts[p] ?: 0) + 1
                        for (sl in cand.slots) {
                            if (!isFeatNode(sl)) bucketDexCounts[sl.dex] = (bucketDexCounts[sl.dex] ?: 0) + 1
                        }
                        if (deduped.size >= keepK) break
                    } else {
                        overflow.add(cand)
                    }
                }
                if (deduped.size < keepK) {
                    for (cand in overflow) {
                        deduped.add(cand)
                        if (deduped.size >= keepK) break
                    }
                }
                deduped
            }
        }

        return Stage1SynthesisOutput(
            shortlistsByArchAndSlot = finalMap,
            pool = nodes,
            coreDist = coreDist,
            gmHash = gmHash
        )
    }
}
