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
        BULK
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
        val prefs: SharedPreferences? = null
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

    private fun getCanonicalDex(name: String, meta: PokemonMeta?): Int {
        if (meta != null && meta.dex > 0) return meta.dex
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
        activeUserElo: Int = 2200
    ): EmpiricalCoreDistribution {
        val normLeague = OverlayService.normalizeLeagueKeyStatic(league)
        val nowMs = System.currentTimeMillis()
        val halfLifeMs = 14.0 * 86400_000.0
        val eloSigma = 350.0

        val pairWeights = LinkedHashMap<String, Double>()
        var nEff = 0.0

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
                val rec = OverlayService.resolveRecommendedMovesForSpecies(rawOpp, normLeague)
                val canon = rec?.name ?: rawOpp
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
        val poolCap = input.candidatePoolLimit.coerceIn(36, 90)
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
        fun addSpeciesCandidate(rawName: String) {
            val rec = OverlayService.resolveRecommendedMovesForSpecies(rawName, normLeague) ?: return
            val megaFlag = OverlayService.isMegaOrPrimalSpeciesStatic(rec.name)
            if (megaFlag && !tempoCfg.allowMegas) return
            baseSpeciesNames.add(rec.name)
        }

        for (r in rankingsEntries.take(95)) {
            speciesById[r.speciesId.lowercase()]?.let { addSpeciesCandidate(it.name) }
        }
        for (t in input.metaTargets.take(60)) addSpeciesCandidate(t.name)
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
            activeUserElo = input.activeUserElo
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
        for (speciesName in baseSpeciesNames) {
            val rec = OverlayService.resolveRecommendedMovesForSpecies(speciesName, normLeague) ?: continue
            val isMega = OverlayService.isMegaOrPrimalSpeciesStatic(rec.name)
            val isShadow = rec.name.startsWith("Shadow ", ignoreCase = true)
            val baseKey = FormResolver.extractBaseSpecies(OverlayService.stripMegaOrPrimalToBaseNameStatic(rec.name)).lowercase()
            val dex = getCanonicalDex(rec.name, rec)
            val plusMoveName = if (isMega) OverlayService.resolveMegaPlusMoveStatic(rec.name, normLeague, input.prefs) else null

            val scaledStd = OverlayService.resolveMegaScaledMemberStatic(
                TeamMember(
                    name = rec.name,
                    cp = rec.defaultCp,
                    fastMove = rec.defaultFastMove,
                    chargedMove1 = rec.chargedMove1,
                    chargedMove2 = rec.chargedMove2,
                    ivs = if (tempoCfg.isMasterLeague) "15/15/15" else null,
                    plusMoveLevel = if (plusMoveName != null) 4 else null,
                    isBestBuddy = false
                ),
                normLeague,
                useRaidHundoMegaIv = input.useRaidHundoMegaIv,
                isBestBuddy = false
            )
            if (tempoCfg.cpCap < 10000 && scaledStd.cp > tempoCfg.cpCap) continue
            if (tempoCfg.cpCap < 10000 && scaledStd.cp < (tempoCfg.cpCap * 0.72).toInt()) continue

            val variants = ArrayList<Triple<String, Triple<String, String, String>, Boolean>>(3)
            variants.add(Triple("std", Triple(scaledStd.fastMove, scaledStd.chargedMove1, scaledStd.chargedMove2), false))

            // GUARDRAIL #2: Strictly gate alt movesets in Stage 1 candidate expansion
            if (allowAltMovesets) {
                val (fastPool, chargedPool) = OverlayService.getAvailableMovePoolForSpeciesStatic(rec.name, normLeague)
                val seen = HashSet<String>()
                seen.add("${scaledStd.fastMove}|${scaledStd.chargedMove1}|${scaledStd.chargedMove2}".lowercase())
                var altAdded = 0
                for (altFast in fastPool.take(2)) {
                    if (altAdded >= 2) break
                    if (!altFast.equals(scaledStd.fastMove, ignoreCase = true)) {
                        val sig = "$altFast|${scaledStd.chargedMove1}|${scaledStd.chargedMove2}".lowercase()
                        if (seen.add(sig)) {
                            variants.add(Triple("altF${altAdded + 1}", Triple(altFast, scaledStd.chargedMove1, scaledStd.chargedMove2), true))
                            altAdded++
                        }
                    }
                }
                for (altC in chargedPool.take(4)) {
                    if (altAdded >= 2) break
                    if (!altC.equals(scaledStd.chargedMove1, ignoreCase = true) && !altC.equals(scaledStd.chargedMove2, ignoreCase = true)) {
                        val sig = "${scaledStd.fastMove}|${scaledStd.chargedMove1}|$altC".lowercase()
                        if (seen.add(sig)) {
                            variants.add(Triple("altC${altAdded + 1}", Triple(scaledStd.fastMove, scaledStd.chargedMove1, altC), true))
                            altAdded++
                        }
                    }
                }
            }

            val effStats = OverlayService.computeEffectiveCombatStats(rec, normLeague, scaledStd.cp, scaledStd.ivs, false)
            for ((_, moveTriple, isAlt) in variants) {
                val (fMove, c1, c2) = moveTriple
                val memberVar = scaledStd.copy(fastMove = fMove, chargedMove1 = c1, chargedMove2 = c2)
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
                        myIsBestBuddy = false,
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

                expanded.add(
                    Stage1CandidateNode(
                        id = "${rec.name}#$fMove/$c1/$c2",
                        name = rec.name,
                        baseKey = baseKey,
                        dex = dex,
                        isMega = isMega,
                        isShadow = isShadow,
                        isAltMoveset = isAlt,
                        standardFastMove = scaledStd.fastMove,
                        standardCharged1 = scaledStd.chargedMove1,
                        standardCharged2 = scaledStd.chargedMove2,
                        member = memberVar,
                        stats = statsWithMoves,
                        plusMoveName = plusMoveName,
                        zBeatRaw = zBeatRaw,
                        zPaceRaw = zPaceRaw,
                        zBulkRaw = zBulkRaw,
                        zBeat = 0.5,
                        zPace = 0.5,
                        zBulk = 0.5,
                        sCb = sCb,
                        metaEv1v1 = metaEv1v1,
                        ratingsByTarget = ratingsMap,
                        types = statsWithMoves.types,
                        weaknesses = computeTypeWeaknesses(statsWithMoves.types)
                    )
                )
            }
        }

        val cbKeepCount = max(8, ceil(poolCap * 0.18).toInt())
        val byCb = expanded.sortedByDescending { it.sCb }.take(cbKeepCount)
        val byEv = expanded.sortedByDescending { it.metaEv1v1 }
        val keepMap = LinkedHashMap<String, Stage1CandidateNode>()

        if (input.featuredPokemon.isNotEmpty()) {
            val featSet = input.featuredPokemon.map { it.lowercase() }.toSet()
            for (n in expanded) {
                if (featSet.contains(n.name.lowercase())) keepMap[n.id] = n
            }
        }
        for (n in byCb) {
            if (keepMap.size < poolCap) keepMap[n.id] = n
        }
        for (n in byEv) {
            if (keepMap.size < poolCap) keepMap[n.id] = n
        }

        val pruned = keepMap.values.toList()
        val normBeat = winsorizedNormalizePool(pruned.map { it.zBeatRaw })
        val normPace = winsorizedNormalizePool(pruned.map { it.zPaceRaw })
        val normBulk = winsorizedNormalizePool(pruned.map { it.zBulkRaw })
        for (idx in pruned.indices) {
            pruned[idx].zBeat = normBeat[idx]
            pruned[idx].zPace = normPace[idx]
            pruned[idx].zBulk = normBulk[idx]
        }

        return Triple(pruned, coreDist, gmHash)
    }

    private fun getPairRating(n: Stage1CandidateNode, oppName: String, sU: Int, sO: Int): Int {
        val m = n.ratingsByTarget[oppName] ?: return 500
        return when {
            sU == 0 && sO == 0 -> m.r00
            sU == 2 && sO == 2 -> m.r22
            sU == 1 && sO == 0 -> m.r10
            sU == 0 && sO == 1 -> m.r01
            else -> m.r11
        }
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
            TempoSlotKind.BULK
        )
        val keepK = input.shortlistPerSlot.coerceIn(1, 6)
        val featuredLower = input.featuredPokemon.map { it.trim().lowercase() }.filter { it.isNotEmpty() }

        val topNodes = nodes.sortedByDescending { it.metaEv1v1 }.take(32)
        val allTargets = input.metaTargets.take(25)

        val buckets = LinkedHashMap<String, MutableMap<TempoSlotKind, MutableList<Stage1ShortlistTrio>>>()
        for (arch in archetypes) {
            val m = LinkedHashMap<TempoSlotKind, MutableList<Stage1ShortlistTrio>>()
            for (s in slots) m[s] = ArrayList()
            buckets[arch] = m
        }

        for (i in topNodes.indices) {
            val a = topNodes[i]
            for (j in i + 1 until topNodes.size) {
                val b = topNodes[j]
                if (a.dex == b.dex || a.baseKey == b.baseKey) continue
                if (a.isMega && b.isMega) continue
                for (k in j + 1 until topNodes.size) {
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

                    val sharedBC = b.weaknesses.count { c.weaknesses.contains(it) }
                    val sharedAC = a.weaknesses.count { c.weaknesses.contains(it) }
                    val sharedAB = a.weaknesses.count { b.weaknesses.contains(it) }
                    val maxShared = maxOf(sharedBC, sharedAC, sharedAB)

                    val zBeatTrio = (a.zBeat + b.zBeat + c.zBeat) / 3.0
                    val zPaceTrio = (a.zPace + b.zPace + c.zPace) / 3.0
                    val zBulkTrio = (a.zBulk + b.zBulk + c.zBulk) / 3.0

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

                    for (arch in archetypes) {
                        var leadNode = a
                        var back1 = b
                        var back2 = c
                        when (arch) {
                            "ABB" -> {
                                if (maxShared == 0) continue
                                if (sharedAC == maxShared) {
                                    leadNode = b; back1 = a; back2 = c
                                } else if (sharedAB == maxShared) {
                                    leadNode = c; back1 = a; back2 = b
                                }
                                if (back2.metaEv1v1 > back1.metaEv1v1 + 12.0) {
                                    val tmp = back1; back1 = back2; back2 = tmp
                                }
                            }
                            "ABC" -> {
                                if (sharedAB + sharedBC + sharedAC >= 6) continue
                                val ordered = triple.sortedByDescending { it.metaEv1v1 }
                                leadNode = ordered[0]
                                back1 = ordered[1]
                                back2 = ordered[2]
                            }
                            else -> {
                                val ordered = triple.sortedByDescending { it.metaEv1v1 }
                                leadNode = ordered[0]
                                back2 = ordered[1]
                                back1 = ordered[2]
                            }
                        }

                        for (tempoSlot in slots) {
                            val bonus = when (tempoSlot) {
                                TempoSlotKind.BEST_OVERALL -> 0.0
                                TempoSlotKind.BEATDOWN -> 95.0 * zBeatTrio
                                TempoSlotKind.PACE -> 95.0 * zPaceTrio
                                TempoSlotKind.BULK -> 95.0 * zBulkTrio
                            }
                            val cand = Stage1ShortlistTrio(
                                id = "$arch-${tempoSlot.name}-${leadNode.id}-${back1.id}-${back2.id}",
                                archetype = arch,
                                tempoSlot = tempoSlot,
                                league = normLeague,
                                slots = listOf(leadNode, back1, back2),
                                stage1Score = baseScore + bonus,
                                zBeat = zBeatTrio,
                                zPace = zPaceTrio,
                                zBulk = zBulkTrio,
                                leadEv = leadNode.metaEv1v1,
                                swapEv = back1.metaEv1v1,
                                closerEv = back2.metaEv1v1
                            )
                            val bkt = buckets[arch]?.get(tempoSlot) ?: continue
                            bkt.add(cand)
                            bkt.sortByDescending { it.stage1Score }
                            if (bkt.size > keepK * 3) {
                                while (bkt.size > keepK * 3) bkt.removeAt(bkt.lastIndex)
                            }
                        }
                    }
                }
            }
        }

        val finalMap: Map<String, Map<TempoSlotKind, List<Stage1ShortlistTrio>>> = archetypes.associateWith { arch ->
            slots.associateWith { s ->
                val seenTrios = HashSet<String>()
                val deduped = ArrayList<Stage1ShortlistTrio>(keepK)
                for (cand in buckets[arch]?.get(s).orEmpty()) {
                    val key = cand.slots.map { it.dex }.sorted().joinToString(",")
                    if (seenTrios.add(key)) {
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
