package com.gbl.overlay

import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Kotlin JVM Golden Parity Tests for SilphScope PvP v9.22+ Tempo Synthesis,
 * Mega Edition Move+, and Master League Best Buddy Analyzer.
 * Guardrail #6: Supports both workspace root and `app/` Gradle working directories.
 */
class TempoGoldenParityTest {

    private fun loadGoldenVectorsJson(): com.google.gson.JsonObject {
        val candidates = listOf(
            File("docs/fixtures/tempo_golden_vectors.json"),
            File("../docs/fixtures/tempo_golden_vectors.json")
        )
        val file = candidates.firstOrNull { it.exists() && it.isFile }
            ?: error("Could not locate tempo_golden_vectors.json from cwd=${File(".").absolutePath}")
        return JsonParser.parseString(file.readText()).asJsonObject
    }

    @Test
    fun testPlusMovePowerScalingParity() {
        val root = loadGoldenVectorsJson()
        val cases = root.getAsJsonArray("plusMovePowerCases")
        for (el in cases) {
            val obj = el.asJsonObject
            val moveName = obj.get("moveName").asString
            val rawPower = obj.get("rawPower").asDouble
            val level = obj.get("plusMoveLevel").asInt
            val expected = obj.get("expectedPower").asDouble
            val got = OverlayService.resolveEffectiveChargedMovePowerStatic(rawPower, moveName, level)
            assertEquals("Move+ power mismatch for $moveName Lv$level", expected, got, 0.001)
        }
    }

    @Test
    fun testEmpiricalShrinkageFormula() {
        val root = loadGoldenVectorsJson()
        for (el in root.getAsJsonArray("shrinkageCases")) {
            val obj = el.asJsonObject
            val nEff = obj.get("nEff").asDouble
            val expected = obj.get("expectedAlpha").asDouble
            val got = nEff / (nEff + 25.0)
            assertEquals("Shrinkage alpha mismatch for nEff=$nEff", expected, got, 1e-9)
        }
    }

    @Test
    fun testLeagueTempoConfigs() {
        val root = loadGoldenVectorsJson()
        for (el in elArray(root, "leagueTempoConfigs")) {
            val obj = el.asJsonObject
            val league = obj.get("league").asString
            val cfg = OverlayService.resolveLeagueTempoConfigStatic(league, null)
            assertEquals("allowMegas mismatch for $league", obj.get("allowMegas").asBoolean, cfg.allowMegas)
            assertEquals("requireMega mismatch for $league", obj.get("requireMega").asBoolean, cfg.requireMega)
            assertEquals("cpCap mismatch for $league", obj.get("cpCap").asInt, cfg.cpCap)
        }
    }

    private fun elArray(obj: com.google.gson.JsonObject, key: String) = obj.getAsJsonArray(key)

    @Test
    fun testMirrorCmpTieAndLv51BestBuddyWin() {
        val root = loadGoldenVectorsJson()
        val mv = root.getAsJsonObject("mirrorCmpVector")
        val species = mv.get("species").asString
        val league = mv.get("league").asString
        val fm = mv.get("fastMove").asString
        val c1 = mv.get("chargedMove1").asString
        val c2 = mv.get("chargedMove2").asString
        val ivs = mv.get("ivs").asString

        val m50 = OverlayService.TeamMember(species, 4683, fm, c1, c2, ivs = ivs, isBestBuddy = false)
        val m51 = OverlayService.TeamMember(species, 4738, fm, c1, c2, ivs = ivs, isBestBuddy = true)
        val p50 = TempoTurnSimEngine.packCombatantForLeague(m50, league)
        val p51 = TempoTurnSimEngine.packCombatantForLeague(m51, league)

        assertTrue("Lv 51 effAtk (${p51.effAtk}) must exceed Lv 50 effAtk (${p50.effAtk})", p51.effAtk > p50.effAtk)

        val resTie = TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(p50, p50, p50), arrayOf(p50, p50, p50), "STAY", 1)
        val resWin = TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(p51, p50, p50), arrayOf(p50, p50, p50), "STAY", 1)
        assertEquals("Symmetric mirror should resolve to 500 EV", 500, resTie.rating)
        assertTrue("Lv 51 Best Buddy should score >= Lv 50 mirror (${resWin.rating} vs ${resTie.rating})", resWin.rating >= resTie.rating)
    }

    @Test
    fun testExclusiveBestBuddyInPlaceTogglePreservesId() {
        val preset = TeamPreset(
            id = "ml-fixed-preset-id",
            name = "ML Test",
            league = "MASTER LEAGUE",
            pokemon = listOf(
                PokemonSlot("Palkia (Origin)", 4683, "Dragon Breath", "Aqua Tail", "Spacial Rend", "15/15/15"),
                PokemonSlot("Zacian (Crowned)", 4658, "Metal Claw", "Behemoth Blade", "Close Combat", "15/15/15"),
                PokemonSlot("Dialga (Origin)", 4624, "Dragon Breath", "Roar of Time", "Iron Head", "15/15/15")
            )
        )
        val bb0 = OverlayService.withExclusiveBestBuddySlotStatic(preset, 0)
        val bb1 = OverlayService.withExclusiveBestBuddySlotStatic(bb0, 1)
        assertEquals("In-place Best Buddy toggle must preserve preset id", preset.id, bb1.id)
        assertEquals("Only slot index 1 should have BB ribbon", 1, OverlayService.getBestBuddySlotIndexStatic(bb1.pokemon))
    }

    @Test
    fun testMegaScaledMemberUnderCapAndFreeAltGate() {
        val root = loadGoldenVectorsJson()
        val ms = root.getAsJsonObject("megaScalingVector")
        val scaled = OverlayService.resolveMegaScaledMemberStatic(
            OverlayService.TeamMember(ms.get("megaSpecies").asString, 1500, "Dragon Breath", "Sky Attack", "Moonblast", ms.get("raidHundoIvs").asString),
            ms.get("league").asString,
            useRaidHundoMegaIv = true,
            isBestBuddy = false
        )
        assertTrue("Mega Raid Hundo CP (${scaled.cp}) must respect cup cap ${ms.get("maxCp").asInt}", scaled.cp <= ms.get("maxCp").asInt)

        val antiMetaFree = OverlayService.generateAntiMetaTeamOptionsStatic(
            league = "GREAT LEAGUE",
            featuredPokemonNames = emptyList(),
            maxTeamsPerArchetype = 4,
            allowAltMovesets = false
        )
        assertTrue("Free tier ABC slot must be non-empty", antiMetaFree.top5AbcTeams.isNotEmpty())
        assertTrue("Free tier ABB slot must be non-empty", antiMetaFree.top5AbbTeams.isNotEmpty())
        assertTrue("Free tier DUO slot must be non-empty", antiMetaFree.top5DuoTeams.isNotEmpty())
        val allFree = antiMetaFree.top5AbcTeams + antiMetaFree.top5AbbTeams + antiMetaFree.top5DuoTeams
        assertTrue("Free tier must never inject alt movesets", allFree.all { opt -> opt.altMovesetSlots.none { it.isAltMoveset } })
    }

    @Test
    fun testV931StructuralBoundariesAndSpiceExposure() {
        val all18 = listOf(
            "normal", "fire", "water", "electric", "grass", "ice",
            "fighting", "poison", "ground", "flying", "psychic", "bug",
            "rock", "ghost", "dragon", "dark", "steel", "fairy"
        )
        fun weakSetOf(sp: String, lg: String): Set<String> {
            val types = OverlayService.resolveRecommendedMovesForSpecies(sp, lg)?.types.orEmpty()
            return all18.filter { atk -> OverlayService.getTypeEffectivenessStatic(atk, types) > 1.1 }.toSet()
        }

        val mlPro = OverlayService.generateAntiMetaTeamOptionsStatic("MASTER LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)
        val glPro = OverlayService.generateAntiMetaTeamOptionsStatic("GREAT LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)

        for (res in listOf(mlPro to "MASTER LEAGUE", glPro to "GREAT LEAGUE")) {
            val builderRes = res.first
            val lg = res.second
            for (abc in builderRes.top5AbcTeams) {
                val sharedBc = weakSetOf(abc.pokemon[1].name, lg).intersect(weakSetOf(abc.pokemon[2].name, lg))
                assertTrue("ABC ${abc.pokemon.joinToString("/") { it.name }} must not share backline weakness ($sharedBc)", sharedBc.isEmpty())
            }
            for (abb in builderRes.top5AbbTeams) {
                assertTrue("ABB ${abb.pokemon.joinToString("/") { it.name }} must have shared weakness", abb.sharedWeaknesses.isNotEmpty())
            }
            for (archList in listOf(builderRes.top5AbcTeams, builderRes.top5AbbTeams, builderRes.top5DuoTeams)) {
                val topBr = archList[0].simEv ?: archList[0].machineAggBr
                for (opt in archList) {
                    val curBr = opt.simEv ?: opt.machineAggBr
                    if (opt.tempoSlot != "SPICE") {
                        assertTrue("Best Overall Sim EV ($topBr) must be >= ${opt.tempoSlot} ($curBr)", topBr >= curBr)
                    }
                    val swp = opt.simWinPct ?: 0.0
                    assertTrue("Expected valid simWinPct on ${opt.id}, got $swp", swp > 0.0 && swp < 100.0)
                }
            }
        }

        assertEquals("ML Pro must emit 5 ABC slots", 5, mlPro.top5AbcTeams.size)
        assertEquals("ML Pro must emit 5 ABB slots", 5, mlPro.top5AbbTeams.size)
        assertEquals("ML Pro must emit 5 DUO slots", 5, mlPro.top5DuoTeams.size)
        val abcSlots = mlPro.top5AbcTeams.map { it.tempoSlot }.toSet()
        for (reqSlot in listOf("BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE")) {
            assertTrue("ML Pro ABC missing slot $reqSlot", abcSlots.contains(reqSlot))
        }
        val mlAll15 = mlPro.top5AbcTeams + mlPro.top5AbbTeams + mlPro.top5DuoTeams
        val unorderedMl = mlAll15.map { opt -> opt.pokemon.map { it.name.lowercase() }.sorted().joinToString("|") }.toSet()
        assertEquals("Expected 15/15 unique unordered ML trios across all archetypes, got ${unorderedMl.size}", 15, unorderedMl.size)

        for (archTeams in listOf(mlPro.top5AbcTeams, mlPro.top5AbbTeams, mlPro.top5DuoTeams)) {
            val pairCounts = HashMap<String, Int>()
            for (card in archTeams) {
                val names = card.pokemon.map { it.name.lowercase() }
                for ((i, j) in listOf(0 to 1, 0 to 2, 1 to 2)) {
                    val pk = if (names[i] <= names[j]) "${names[i]}|${names[j]}" else "${names[j]}|${names[i]}"
                    val next = (pairCounts[pk] ?: 0) + 1
                    pairCounts[pk] = next
                    assertTrue("Pair $pk exceeded cap of 2 in ${card.archetype}: $next", next <= 2)
                }
                for (pb in card.leadPlaybook.orEmpty()) {
                    assertTrue("Playbook note on ${card.id} vs ${pb.oppLead} must be non-empty", !pb.note.isNullOrBlank())
                }
            }
        }
        for (duo in mlPro.top5DuoTeams) {
            val sh12 = weakSetOf(duo.pokemon[0].name, "MASTER LEAGUE").intersect(weakSetOf(duo.pokemon[1].name, "MASTER LEAGUE"))
            val sh13 = weakSetOf(duo.pokemon[0].name, "MASTER LEAGUE").intersect(weakSetOf(duo.pokemon[2].name, "MASTER LEAGUE"))
            assertTrue("DUO Lead/Pivot (${duo.pokemon[0].name}/${duo.pokemon[1].name}) must share 0 SE weaknesses", sh12.isEmpty())
            assertTrue("DUO Outers (${duo.pokemon[0].name}/${duo.pokemon[2].name}) must share 0 SE weaknesses", sh13.isEmpty())
        }
    }

    @Test
    fun testV932DynamicSpacialRendBuiltRosterAndStayLockParity() {
        val mlPalkia = OverlayService.generateAntiMetaTeamOptionsStatic(
            league = "MASTER LEAGUE",
            featuredPokemonNames = listOf("Palkia (Origin)"),
            maxTeamsPerArchetype = 5,
            allowAltMovesets = true
        )
        val bestPalkiaCard = mlPalkia.top5AbcTeams.first()
        val palkiaSlot = bestPalkiaCard.pokemon.firstOrNull { it.name == "Palkia (Origin)" }
        assertTrue("Featured Palkia (Origin) must appear in Best Overall ABC", palkiaSlot != null)
        val chargedSet = setOf(palkiaSlot!!.chargedMove1.lowercase(), palkiaSlot.chargedMove2.lowercase())
        assertTrue("ML #1 Palkia must keep Aqua Tail + Spacial Rend, got $chargedSet", chargedSet.contains("spacial rend") && chargedSet.contains("aqua tail"))

        val mlMetaList = mlPalkia.top25MetaNames.mapIndexed { idx, name ->
            val w = 1.0 / mlPalkia.top25MetaNames.size.coerceAtLeast(1)
            TempoSynthesisEngine.MetaTargetWeight(name, w, w, w, w, idx + 1)
        }
        val (s1Nodes, _, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput(
                league = "MASTER LEAGUE",
                isProOrVip = true,
                featuredPokemon = listOf("Palkia (Origin)", "Necrozma (Dusk Mane)"),
                metaTargets = mlMetaList
            )
        )
        assertTrue(
            "Stage 1 must dynamically expand Fire Blast surprise coverage on Palkia (Origin)",
            s1Nodes.any { it.name == "Palkia (Origin)" && it.isAltMoveset && (it.member.chargedMove1.equals("Fire Blast", true) || it.member.chargedMove2.equals("Fire Blast", true)) }
        )
        assertTrue(
            "Stage 1 must dynamically expand alt/tech coverage on Necrozma (Dusk Mane)",
            s1Nodes.any { it.name == "Necrozma (Dusk Mane)" && it.isAltMoveset }
        )

        val dialgaNode = s1Nodes.firstOrNull { it.name == "Dialga (Origin)" && !it.isAltMoveset }
        val metagrossNode = s1Nodes.firstOrNull { it.name == "Metagross" && !it.isAltMoveset }
        val palkiaNode = s1Nodes.firstOrNull { it.name == "Palkia (Origin)" && !it.isAltMoveset }
        if (dialgaNode != null && metagrossNode != null && palkiaNode != null) {
            assertTrue("DUO must reject Dialga-O + Metagross ABA shared Ground weakness", !TempoSynthesisEngine.isValidDuoStructure(dialgaNode, metagrossNode, palkiaNode, mlMetaList, false))
        }

        val ownedNonLegPalkia = BuiltPokemonEntry(
            id = "owned-palkia-no-sr",
            speciesName = "Palkia (Origin)",
            isShadow = false,
            atkIv = 15, defIv = 14, staIv = 15,
            ivs = "15/14/15",
            league = "MASTER LEAGUE",
            cpCap = 10000,
            cp = 4660,
            level = 50.0,
            isBestBuddy = false,
            fastMove = "Dragon Breath",
            chargedMove1 = "Aqua Tail",
            chargedMove2 = "Fire Blast"
        )
        val (builtNodes, _, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput(
                league = "MASTER LEAGUE",
                isProOrVip = true,
                featuredPokemon = listOf("Palkia (Origin)"),
                metaTargets = mlMetaList,
                builtRoster = listOf(ownedNonLegPalkia)
            )
        )
        val ownedStd = builtNodes.firstOrNull { it.name == "Palkia (Origin)" && !it.isAltMoveset && !it.isLegacyUpgradeTarget }
        val upgradeTarget = builtNodes.firstOrNull { it.name == "Palkia (Origin)" && it.isLegacyUpgradeTarget }
        assertEquals("Owned non-legacy Palkia must bind builtPokemonId", ownedNonLegPalkia.id, ownedStd?.builtPokemonId)
        assertTrue("Ideal Spacial Rend legacy upgrade target must be synthesized", upgradeTarget != null && (upgradeTarget.member.chargedMove1.equals("Spacial Rend", true) || upgradeTarget.member.chargedMove2.equals("Spacial Rend", true)))

        val (gNodes, gCoreDist, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput(
                league = "MASTER LEAGUE",
                isProOrVip = false,
                featuredPokemon = listOf("Groudon", "Keldeo (Resolute)", "Necrozma (Dusk Mane)"),
                metaTargets = mlMetaList
            )
        )
        val gNode = gNodes.firstOrNull { it.name == "Groudon" }
        val kNode = gNodes.firstOrNull { it.name == "Keldeo (Resolute)" }
        val nNode = gNodes.firstOrNull { it.name == "Necrozma (Dusk Mane)" }
        if (gNode != null && kNode != null && nNode != null) {
            val deepRes = TempoTurnSimEngine.evaluateTrioDeepFogOfWar(
                TempoSynthesisEngine.Stage1ShortlistTrio(
                    id = "test-groudon-keldeo-dm",
                    archetype = "ABC",
                    tempoSlot = TempoSynthesisEngine.TempoSlotKind.BEST_OVERALL,
                    league = "MASTER LEAGUE",
                    slots = listOf(gNode, kNode, nNode),
                    stage1Score = 600.0,
                    zBeat = 0.5, zPace = 0.5, zBulk = 0.5,
                    leadEv = gNode.metaEv1v1, swapEv = kNode.metaEv1v1, closerEv = nNode.metaEv1v1
                ),
                gCoreDist
            )
            for (row in deepRes.leadPlaybook) {
                if (row.oppLead.contains("Zacian", true) || row.oppLead.contains("Ho-Oh", true)) {
                    assertTrue("Winning/even Groudon lead vs ${row.oppLead} must never PIVOT into counter Keldeo-R", row.action != "PIVOT")
                }
                assertTrue("Playbook row vs ${row.oppLead} must include tactical note", !row.note.isNullOrBlank())
            }
        }
    }

    @Test
    fun testV931HitAndRunSelfDebuffGate() {
        val baseOpp = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Palkia (Origin)", 4683, "Dragon Breath", "Aqua Tail", "Spacial Rend", "15/15/15"),
            "MASTER LEAGUE"
        )
        val prim = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Primarina", 3618, "Waterfall", "Hydro Cannon", "Moonblast", "15/15/15"),
            "MASTER LEAGUE"
        )
        val groudon = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Groudon", 4652, "Mud Shot", "Precipice Blades", "Fire Punch", "15/15/15"),
            "MASTER LEAGUE"
        )
        val zacian = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Zacian (Crowned)", 4658, "Metal Claw", "Behemoth Blade", "Close Combat", "15/15/15"),
            "MASTER LEAGUE"
        )
        assertEquals("Primarina lacks self-debuff nuke for HIT_AND_RUN", 0, TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(prim, baseOpp, baseOpp), arrayOf(baseOpp, baseOpp, baseOpp), "HIT_AND_RUN", 1).rating)
        assertEquals("Groudon lacks self-debuff nuke for HIT_AND_RUN", 0, TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(groudon, baseOpp, baseOpp), arrayOf(baseOpp, baseOpp, baseOpp), "HIT_AND_RUN", 1).rating)
        assertTrue("Zacian w/ Close Combat must qualify for HIT_AND_RUN", TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(zacian, baseOpp, baseOpp), arrayOf(baseOpp, baseOpp, baseOpp), "HIT_AND_RUN", 1).rating > 0)
    }

    @Test
    fun testV933CrossLeagueUnclampedCanonicalMovesetsAndPairDiversity() {
        assertEquals("Morpeko must normalize to dex 877", 877, TempoSynthesisEngine.getCanonicalDex("Morpeko", null))
        assertEquals("Morpeko (Full Belly) must normalize to dex 877", 877, TempoSynthesisEngine.getCanonicalDex("Morpeko (Full Belly)", null))

        val blastoiseRec = OverlayService.resolveRecommendedMovesForSpecies("Blastoise", "GREAT LEAGUE")
        assertEquals("Blastoise must default to Rollout", "Rollout", blastoiseRec?.defaultFastMove)
        val cramorantRec = OverlayService.resolveRecommendedMovesForSpecies("Cramorant", "GREAT LEAGUE")
        assertEquals("Cramorant must default to Wing Attack", "Wing Attack", cramorantRec?.defaultFastMove)
        val sNineRec = OverlayService.resolveRecommendedMovesForSpecies("Shadow Ninetales", "GREAT LEAGUE")
        assertEquals("Shadow Ninetales must default to Fire Spin", "Fire Spin", sNineRec?.defaultFastMove)
        assertTrue(
            "Shadow Ninetales must include Weather Ball (Fire)",
            sNineRec != null && (sNineRec.chargedMove1 == "Weather Ball (Fire)" || sNineRec.chargedMove2 == "Weather Ball (Fire)")
        )
        val mimikyuCharged = OverlayService.getAvailableMovePoolForSpeciesStatic("Mimikyu", "GREAT LEAGUE").second
        assertTrue("Mimikyu pool must not contain illegal Thunder", mimikyuCharged.none { it.equals("Thunder", true) })

        val mlPro = OverlayService.generateAntiMetaTeamOptionsStatic("MASTER LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)
        val ulPro = OverlayService.generateAntiMetaTeamOptionsStatic("ULTRA LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)
        val glPro = OverlayService.generateAntiMetaTeamOptionsStatic("GREAT LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)

        for ((lgName, resObj) in listOf("MASTER LEAGUE" to mlPro, "ULTRA LEAGUE" to ulPro, "GREAT LEAGUE" to glPro)) {
            val isMl = lgName == "MASTER LEAGUE"
            val minWin = if (isMl) 50.0 else 48.0
            val globalPairCounts = HashMap<String, Int>()
            val all15 = resObj.top5AbcTeams + resObj.top5AbbTeams + resObj.top5DuoTeams
            val unordered = all15.map { c -> c.pokemon.map { TempoSynthesisEngine.getCanonicalDex(it.name, null) }.sorted().joinToString(",") }.toSet()
            assertEquals("$lgName: all emitted trios must be unique across archetypes", all15.size, unordered.size)

            for (archList in listOf(resObj.top5AbcTeams, resObj.top5AbbTeams, resObj.top5DuoTeams)) {
                val coreCards = archList.take(4).filter { it.tempoSlot != "SPICE" }
                for (i in 1 until coreCards.size) {
                    val prevSc = coreCards[i - 1].simEv ?: coreCards[i - 1].machineAggBr
                    val curSc = coreCards[i].simEv ?: coreCards[i].machineAggBr
                    assertTrue(
                        "$lgName ${coreCards[i].archetype} #${i} ($prevSc) must be >= #${i + 1} ($curSc)",
                        prevSc >= curSc
                    )
                }
                if (archList.size >= 4) {
                    val distinctScores = archList.map { it.simEv ?: it.machineAggBr }.toSet()
                    assertTrue("$lgName ${archList[0].archetype} scores must not clamp all cards to one value", distinctScores.size >= 2)
                }
                val archCoreDexCounts = HashMap<Int, Int>()
                val archAllDexCounts = HashMap<Int, Int>()
                val archPairCounts = HashMap<String, Int>()
                for (card in archList) {
                    val isCore = card.tempoSlot != "SPICE"
                    if (isCore) {
                        val swp = card.simWinPct ?: 0.0
                        assertTrue("$lgName ${card.id} simWinPct ($swp%) must be >= $minWin%", swp >= minWin)
                    }
                    val dexs = card.pokemon.map { TempoSynthesisEngine.getCanonicalDex(it.name, null) }
                    for (idx in 0..2) {
                        val d = dexs[idx]
                        val nextAll = (archAllDexCounts[d] ?: 0) + 1
                        archAllDexCounts[d] = nextAll
                        assertTrue("$lgName ${card.archetype} dex $d appeared $nextAll times in #1-#5 (max 4)", nextAll <= 4)
                        if (isCore) {
                            val nextCore = (archCoreDexCounts[d] ?: 0) + 1
                            archCoreDexCounts[d] = nextCore
                            assertTrue("$lgName ${card.archetype} dex $d appeared $nextCore times in #1-#4 (max 3)", nextCore <= 3)
                            if (isMl) {
                                assertTrue("Open ML #1-#4 must prefer Palkia (Origin) over base Palkia", card.pokemon[idx].name != "Palkia")
                                assertTrue(
                                    "Open ML #1-#4 must exclude non-Mega sub-cap filler (${card.pokemon[idx].name})",
                                    !card.pokemon[idx].name.equals("Gyarados", true) && !card.pokemon[idx].name.equals("Swampert", true)
                                )
                            }
                        }
                        val altInfo = card.altMovesetSlots.getOrNull(idx)
                        if (altInfo != null) {
                            assertEquals("$lgName ${card.id} slot $idx name mismatch", card.pokemon[idx].name, altInfo.pokemonName)
                            if (isMl) {
                                assertTrue(
                                    "$lgName ${card.id} must never emit Return",
                                    !card.pokemon[idx].chargedMove1.equals("Return", true) && !card.pokemon[idx].chargedMove2.equals("Return", true)
                                )
                            }
                        }
                    }
                    for ((i, j) in listOf(0 to 1, 0 to 2, 1 to 2)) {
                        val pk = if (dexs[i] <= dexs[j]) "${dexs[i]}|${dexs[j]}" else "${dexs[j]}|${dexs[i]}"
                        val nextA = (archPairCounts[pk] ?: 0) + 1
                        archPairCounts[pk] = nextA
                        assertTrue("$lgName ${card.archetype} pair $pk exceeded 2 ($nextA)", nextA <= 2)
                        val nextG = (globalPairCounts[pk] ?: 0) + 1
                        globalPairCounts[pk] = nextG
                        assertTrue("$lgName global pair $pk exceeded 3 ($nextG)", nextG <= 3)
                    }
                }
            }
        }

        val glTargets = glPro.top25MetaNames.mapIndexed { idx, name ->
            val w = 1.0 / glPro.top25MetaNames.size.coerceAtLeast(1)
            TempoSynthesisEngine.MetaTargetWeight(name, w, w, w, w, idx + 1)
        }
        val (glPoolNodes, _, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput("GREAT LEAGUE", false, false, listOf("Ampharos", "Tinkaton", "Melmetal"), glTargets)
        )
        val amphNode = glPoolNodes.firstOrNull { it.name == "Ampharos" }
        val tinkNode = glPoolNodes.firstOrNull { it.name == "Tinkaton" }
        val melmNode = glPoolNodes.firstOrNull { it.name == "Melmetal" }
        if (amphNode != null && tinkNode != null && melmNode != null) {
            assertTrue("ABB must reject triple-Ground-weak Ampharos + Tinkaton + Melmetal", !TempoSynthesisEngine.isValidAbbStructure(amphNode, tinkNode, melmNode, glTargets))
        }

        val ulTargets = ulPro.top25MetaNames.mapIndexed { idx, name ->
            val w = 1.0 / ulPro.top25MetaNames.size.coerceAtLeast(1)
            TempoSynthesisEngine.MetaTargetWeight(name, w, w, w, w, idx + 1)
        }
        val (ulPoolNodes, _, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput("ULTRA LEAGUE", false, false, listOf("Politoed", "Tinkaton", "Florges"), ulTargets)
        )
        val poliNode = ulPoolNodes.firstOrNull { it.name == "Politoed" }
        val tinkUlNode = ulPoolNodes.firstOrNull { it.name == "Tinkaton" }
        val florgesNode = ulPoolNodes.firstOrNull { it.name == "Florges" }
        if (poliNode != null && tinkUlNode != null && florgesNode != null) {
            assertTrue("DUO must reject shared-Fairy Politoed / Tinkaton / Florges", !TempoSynthesisEngine.isValidDuoStructure(poliNode, tinkUlNode, florgesNode, ulTargets, false))
        }
    }

    @Test
    fun testV934ZygardeCompleteHitAndRunSeGuardAndMetaCanonicalization() {
        val zygMl = OverlayService.resolveRecommendedMovesForSpecies("Zygarde", "MASTER LEAGUE")
        val zygUl = OverlayService.resolveRecommendedMovesForSpecies("Zygarde", "ULTRA LEAGUE")
        val zygGl = OverlayService.resolveRecommendedMovesForSpecies("Zygarde", "GREAT LEAGUE")
        val zyg50 = OverlayService.resolveRecommendedMovesForSpecies("Zygarde (50% Forme)", "MASTER LEAGUE")
        val zyg10 = OverlayService.resolveRecommendedMovesForSpecies("Zygarde (10% Forme)", "GREAT LEAGUE")
        assertEquals("Bare Zygarde in ML must resolve to Zygarde (Complete)", "Zygarde (Complete)", zygMl?.name)
        assertTrue("Bare Zygarde in ML must have Complete CP > 4000", (zygMl?.defaultCp ?: 0) > 4000)
        assertEquals("Bare Zygarde in UL must resolve to Zygarde (Complete)", "Zygarde (Complete)", zygUl?.name)
        assertEquals("Bare Zygarde in GL must pick highest GL-ranked form (50% Forme offline)", "Zygarde (50% Forme)", zygGl?.name)
        assertEquals("Explicit Zygarde (50% Forme) must stay 50%", "Zygarde (50% Forme)", zyg50?.name)
        assertEquals("Explicit Zygarde (10% Forme) must stay 10%", "Zygarde (10% Forme)", zyg10?.name)

        val xTargets = listOf(
            TempoSynthesisEngine.MetaTargetWeight("Palkia (Origin)", 0.25, 0.25, 0.2, 0.2, 1),
            TempoSynthesisEngine.MetaTargetWeight("Zacian (Crowned)", 0.2, 0.2, 0.2, 0.2, 2),
            TempoSynthesisEngine.MetaTargetWeight("Ho-Oh", 0.2, 0.2, 0.2, 0.2, 3),
            TempoSynthesisEngine.MetaTargetWeight("Dialga (Origin)", 0.15, 0.15, 0.2, 0.2, 4),
            TempoSynthesisEngine.MetaTargetWeight("Lunala", 0.2, 0.2, 0.2, 0.2, 5)
        )
        val (s1Xern, xCoreDist, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput("MASTER LEAGUE", false, false, listOf("Xerneas", "Lunala", "Ho-Oh"), xTargets)
        )
        val xNode = s1Xern.firstOrNull { it.name == "Xerneas" }
        val lNode = s1Xern.firstOrNull { it.name == "Lunala" }
        val hNode = s1Xern.firstOrNull { it.name == "Ho-Oh" }
        if (xNode != null && lNode != null && hNode != null) {
            val deepX = TempoTurnSimEngine.evaluateTrioDeepFogOfWar(
                TempoSynthesisEngine.Stage1ShortlistTrio(
                    id = "test-xerneas-palkia-hr",
                    archetype = "ABB",
                    tempoSlot = TempoSynthesisEngine.TempoSlotKind.BEATDOWN,
                    league = "MASTER LEAGUE",
                    slots = listOf(xNode, lNode, hNode),
                    stage1Score = 600.0,
                    zBeat = 0.5, zPace = 0.5, zBulk = 0.5,
                    leadEv = xNode.metaEv1v1, swapEv = lNode.metaEv1v1, closerEv = hNode.metaEv1v1
                ),
                xCoreDist
            )
            val vsPalkia = deepX.leadPlaybook.firstOrNull { it.oppLead == "Palkia (Origin)" }
            assertTrue("Xerneas w/ SE Moonblast vs Palkia-O must suppress HIT_AND_RUN (got ${vsPalkia?.action})", vsPalkia != null && vsPalkia.action != "HIT_AND_RUN")
        }

        assertEquals("Salamence (Mega)", OverlayService.canonicalizeMetaPokemonNameStatic("Mega Salamence", "MEGA MASTER LEAGUE"))
        assertEquals("Salamence (Mega)", OverlayService.canonicalizeMetaPokemonNameStatic("salamence_mega", "MEGA MASTER LEAGUE"))
        assertEquals("Salamence (Mega)", OverlayService.canonicalizeMetaPokemonNameStatic("Salamence Mega", "MEGA MASTER LEAGUE"))
        assertEquals("Salamence (Mega)", OverlayService.canonicalizeMetaPokemonNameStatic("Salamence (Mega)", "MEGA MASTER LEAGUE"))
        assertEquals("Kyogre", OverlayService.canonicalizeMetaPokemonNameStatic("Kyog", "MASTER LEAGUE"))

        val roleWithLogs = OverlayService.computeRoleWeightedTop100MetaStatic(
            normLeague = "MASTER LEAGUE",
            seasonLogs = listOf(System.currentTimeMillis() to listOf("Kyog", "Kyogre", "Shadow Kyogre"))
        )
        assertTrue("Corrupted 'Kyog' must be merged into 'Kyogre'", !roleWithLogs.fieldWeights.containsKey("Kyog"))
        assertTrue("'Kyogre' must exist in fieldWeights", roleWithLogs.fieldWeights.containsKey("Kyogre"))
        assertTrue("'Shadow Kyogre' must remain separate from Normal 'Kyogre'", roleWithLogs.fieldWeights.containsKey("Shadow Kyogre"))

        // Zygarde 50% vs Complete canonicalization & live rankings pool filtering
        assertEquals("Zygarde (Complete)", OverlayService.canonicalizeMetaPokemonNameStatic("Zygarde", "MASTER LEAGUE"))
        assertEquals("Zygarde (Complete)", OverlayService.canonicalizeMetaPokemonNameStatic("zygarde", "MASTER LEAGUE"))
        assertEquals("Zygarde (Complete)", OverlayService.canonicalizeMetaPokemonNameStatic("Zygarde (50% Forme)", "MASTER LEAGUE"))
        assertEquals("Zygarde (Complete)", OverlayService.canonicalizeMetaPokemonNameStatic("Zygarde (50% Forme)", "ULTRA LEAGUE"))
        assertEquals("Zygarde (50% Forme)", OverlayService.canonicalizeMetaPokemonNameStatic("Zygarde (50% Forme)", "GREAT LEAGUE"))
        assertEquals("Zygarde (10% Forme)", OverlayService.canonicalizeMetaPokemonNameStatic("Zygarde (10% Forme)", "GREAT LEAGUE"))

        val prevMlMap = OverlayService.LIVE_RANKINGS_MAP["MASTER LEAGUE"]
        try {
            val mockMl = java.util.concurrent.ConcurrentHashMap<String, OverlayService.Companion.PokemonRankingEntry>()
            val mockIds = listOf(
                "palkia_origin" to 96.0,
                "zacian_crowned_sword" to 95.5,
                "ho_oh" to 94.8,
                "dialga_origin" to 94.4,
                "xerneas" to 94.1,
                "lunala" to 93.9,
                "kyogre" to 93.7,
                "groudon" to 93.6,
                "zygarde_complete" to 93.5,
                "necrozma_dawn_wings" to 93.0,
                "necrozma_dusk_mane" to 92.8,
                "zygarde" to 87.2,
                "zygarde_10" to 71.0
            )
            mockIds.forEachIndexed { idx, (sid, sc) ->
                mockMl[sid] = OverlayService.Companion.PokemonRankingEntry(
                    speciesId = sid,
                    score = sc,
                    moves = OverlayService.Companion.RankingMoves(fastMoves = emptyList(), chargedMoves = emptyList()),
                    rank = if (sid == "zygarde") 38 else if (sid == "zygarde_10") 180 else idx + 1
                )
            }
            OverlayService.LIVE_RANKINGS_MAP["MASTER LEAGUE"] = mockMl
            OverlayService.TOP_30_RANKED_POOL_CACHE.remove("MASTER LEAGUE")
            OverlayService.TOP_META_POOL_CACHE.remove("MASTER LEAGUE")

            val mlPoolNames = OverlayService.getTop100MetaCandidatesForLeagueStatic("MASTER LEAGUE", 60).map { it.name }
            assertTrue("ML candidates must contain Zygarde (Complete)", mlPoolNames.contains("Zygarde (Complete)"))
            assertTrue("ML candidates must exclude Zygarde (50% Forme)", !mlPoolNames.contains("Zygarde (50% Forme)"))
            assertTrue("ML candidates must exclude Zygarde (10% Forme)", !mlPoolNames.contains("Zygarde (10% Forme)"))

            val mlRole = OverlayService.computeRoleWeightedTop100MetaStatic(
                normLeague = "MASTER LEAGUE",
                seasonLogs = listOf(System.currentTimeMillis() to listOf("Zygarde", "Zygarde (50% Forme)", "Palkia (Origin)"))
            )
            assertTrue("ML top50Threats must contain Zygarde (Complete)", mlRole.top50Threats.contains("Zygarde (Complete)"))
            assertTrue("ML top50Threats must exclude Zygarde (50% Forme)", !mlRole.top50Threats.contains("Zygarde (50% Forme)"))
            assertTrue("ML fieldWeights must exclude Zygarde (50% Forme)", !mlRole.fieldWeights.containsKey("Zygarde (50% Forme)"))
            assertEquals(
                "Explicit species lookup for Zygarde (50% Forme) stays preserved",
                "Zygarde (50% Forme)",
                OverlayService.resolveRecommendedMovesForSpecies("Zygarde (50% Forme)", "MASTER LEAGUE")?.name
            )
        } finally {
            if (prevMlMap != null) {
                OverlayService.LIVE_RANKINGS_MAP["MASTER LEAGUE"] = prevMlMap
            } else {
                OverlayService.LIVE_RANKINGS_MAP.remove("MASTER LEAGUE")
            }
            OverlayService.TOP_30_RANKED_POOL_CACHE.remove("MASTER LEAGUE")
            OverlayService.TOP_META_POOL_CACHE.remove("MASTER LEAGUE")
        }
    }

    @Test
    fun testKingambitZacianPlaybookDuoSharedCounterAndZeroSaveCoreDrift() {
        val mlPro = OverlayService.generateAntiMetaTeamOptionsStatic("MASTER LEAGUE", emptyList(), maxTeamsPerArchetype = 5, allowAltMovesets = true)
        for (card in listOf(mlPro.top5AbcTeams.first(), mlPro.top5DuoTeams.first())) {
            assertTrue("Card ${card.id} must populate Stage-2 simEv", card.simEv != null && card.simEv!! > 0)
            val saved = OverlayService.evaluateOrAutoOrderTeamStatic(
                slots = card.pokemon,
                league = "MASTER LEAGUE",
                seasonLogs = emptyList(),
                autoReorder = false,
                manualArchetypeOverride = card.archetype
            )
            assertEquals("${card.id}: Matrix Core BR must have 0 drift on save", saved.machineAggBr, card.machineAggBr)
            assertEquals("${card.id}: Lead BR must match on save", saved.leadAggBr, card.leadAggBr)
            assertEquals("${card.id}: Safe Swap BR must match on save", saved.safeSwapBr, card.safeSwapBr)
            assertEquals("${card.id}: Closer BR must match on save", saved.closerBr, card.closerBr)
        }

        val mlMetaList = mlPro.top25MetaNames.mapIndexed { idx, name ->
            val w = 1.0 / mlPro.top25MetaNames.size.coerceAtLeast(1)
            TempoSynthesisEngine.MetaTargetWeight(name, w, w, w, w, idx + 1)
        }
        val (s1King, kingCoreDist, _) = TempoSynthesisEngine.buildStage1CandidatePool(
            TempoSynthesisEngine.Stage1SynthesisInput("MASTER LEAGUE", true, false, listOf("Kingambit", "Palkia (Origin)", "Necrozma (Dawn Wings)"), mlMetaList)
        )
        val kingNode = s1King.firstOrNull { it.name == "Kingambit" && !it.isAltMoveset } ?: s1King.firstOrNull { it.name == "Kingambit" }
        val palkiaNode = s1King.firstOrNull { it.name == "Palkia (Origin)" && !it.isAltMoveset }
        val ndwNode = s1King.firstOrNull { it.name == "Necrozma (Dawn Wings)" && !it.isAltMoveset }
        if (kingNode != null && palkiaNode != null && ndwNode != null) {
            assertTrue(
                "DUO must reject Kingambit / Palkia-O / Necrozma-DW shared Zacian+Fairy counter pair",
                !TempoSynthesisEngine.isValidDuoStructure(kingNode, palkiaNode, ndwNode, mlMetaList, false)
            )
            val zacDist = kingCoreDist.copy(
                metaTargets = listOf(
                    TempoSynthesisEngine.MetaTargetWeight("Zacian (Crowned)", 0.35, 0.35, 0.25, 0.25, 1)
                ) + kingCoreDist.metaTargets.filter { !it.name.contains("Zacian", ignoreCase = true) }
            )
            val deepKing = TempoTurnSimEngine.evaluateTrioDeepFogOfWar(
                TempoSynthesisEngine.Stage1ShortlistTrio(
                    id = "test-kingambit-zacian",
                    archetype = "DUO",
                    tempoSlot = TempoSynthesisEngine.TempoSlotKind.BEATDOWN,
                    league = "MASTER LEAGUE",
                    slots = listOf(kingNode, palkiaNode, ndwNode),
                    stage1Score = 600.0,
                    zBeat = 0.5, zPace = 0.5, zBulk = 0.5,
                    leadEv = kingNode.metaEv1v1, swapEv = palkiaNode.metaEv1v1, closerEv = ndwNode.metaEv1v1
                ),
                zacDist
            )
            val vsZac = deepKing.leadPlaybook.firstOrNull { it.oppLead.contains("Zacian", ignoreCase = true) }
            assertTrue("Kingambit lead vs Zacian (Crowned) must not lock STAY (got ${vsZac?.action})", vsZac != null && vsZac.action != "STAY")
        }
    }

    @Test
    fun testMetricsV2ZeroGapEqAndLeadProbParity() {
        val root = loadGoldenVectorsJson()
        val m2 = root.getAsJsonObject("metricsV2GoldenCases")
        val mv = root.getAsJsonObject("mirrorCmpVector")
        val species = mv.get("species").asString
        val league = mv.get("league").asString
        val fm = mv.get("fastMove").asString
        val c1 = mv.get("chargedMove1").asString
        val c2 = mv.get("chargedMove2").asString
        val ivs = mv.get("ivs").asString

        val p50 = TempoTurnSimEngine.packCombatantCachedForLeague(OverlayService.TeamMember(species, 4683, fm, c1, c2, ivs, isBestBuddy = false), league)
        val p51 = TempoTurnSimEngine.packCombatantCachedForLeague(OverlayService.TeamMember(species, 4738, fm, c1, c2, ivs, isBestBuddy = true), league)
        val eqLead = TempoTurnSimEngine.evaluateLead1v1And2v2SimZeroGc(p50, p50)
        val bbLead = TempoTurnSimEngine.evaluateLead1v1And2v2SimZeroGc(p51, p50)
        assertEquals("Mirror Lead P must equal 0.5000", 0.5, eqLead.leadProb, 1e-4)
        assertTrue("Lv 51 Best Buddy Lead P (${bbLead.leadProb}) must be >= 0.50", bbLead.leadProb >= 0.5)

        val gl = m2.getAsJsonObject("glCoreMatchup")
        val glLeague = gl.get("league").asString
        val myTeam = gl.getAsJsonArray("myTeam").map { it.asString }
        val oppTeam = gl.getAsJsonArray("oppTeam").map { it.asString }
        val metaPool = gl.getAsJsonArray("metaPool").map { it.asString }

        val fullQ = OverlayService.calculateBattleQuality(
            myTeam = myTeam,
            oppTeam = oppTeam,
            league = glLeague,
            result = "WIN",
            metaPool = metaPool,
            timelineEvents = listOf(
                OverlayService.BattleTimelineEvent(type = "SWAP", actor = "user", t = 6.0, pokemonIn = "Clodsire", userShieldsRemaining = 2, oppShieldsRemaining = 2),
                OverlayService.BattleTimelineEvent(type = "FAINT", actor = "opp", t = 75.0, pokemonFainted = "Talonflame", pokemonIn = "Serperior", userShieldsRemaining = 1, oppShieldsRemaining = 1)
            ),
            totalDurationSec = 125.0
        )!!
        assertEquals(QUALITY_SCHEMA_VER_KT, fullQ.schemaVer)
        assertEquals(1.0, fullQ.weight, 1e-6)
        assertEquals(0.5, fullQ.leadLuck + fullQ.backlineLuck + fullQ.execWae, 1e-3)
        assertEquals(fullQ.execWae, fullQ.alignFlipWae + fullQ.closeoutWae, 1e-3)

        val unrevQ = OverlayService.calculateBattleQuality(
            myTeam = myTeam,
            oppTeam = oppTeam.take(2),
            league = glLeague,
            result = "LOSS",
            metaPool = metaPool
        )!!
        assertEquals(0.75, unrevQ.weight, 1e-6)
        assertTrue(unrevQ.unrevealedThird)

        val oneMonQ = OverlayService.calculateBattleQuality(
            myTeam = myTeam,
            oppTeam = listOf(oppTeam.first()),
            league = glLeague,
            result = "WIN",
            totalDurationSec = 22.0
        )!!
        assertEquals(0.5, oneMonQ.weight, 1e-6)
        assertTrue(oneMonQ.isOneMonConcede)
        assertTrue(oneMonQ.contextualFlags.contains("⚡ 50% Conf"))

        val dcQ = OverlayService.calculateBattleQuality(
            myTeam = myTeam,
            oppTeam = listOf(oppTeam.first()),
            league = glLeague,
            result = "LOSS",
            totalDurationSec = 9.0
        )
        assertTrue("1-mon <15s disconnect must return null", dcQ == null)

        for (el in m2.getAsJsonArray("eqCases")) {
            val ec = el.asJsonObject
            val deltas = ec.getAsJsonArray("deltas").map { it.asDouble }
            val infs = deltas.mapIndexed { idx, d ->
                OverlayService.BattleInflectionPoint(
                    id = "eq-$idx", tSec = 20.0 + idx * 10.0, kind = "SHIELD",
                    verdict = if (d <= -0.16) "BLUNDER" else "GOOD", badge = "",
                    wBeforeFog = 0.5, wAfterFog = 0.5, deltaFog = d,
                    wBeforeHind = 0.5, wAfterHind = 0.5, deltaHind = d,
                    actualSummary = "", bestAltSummary = ""
                )
            }
            val eqRes = OverlayService.computeBattleDecisionQualityEqStatic(
                OverlayService.BattleCoachAuditSummary(schemaVer = 8, inflections = infs)
            )
            assertTrue(eqRes.eqAvailable)
            val s = eqRes.eqScore ?: 0
            assertTrue("EQ $s out of range", s >= ec.get("expectedMin").asInt && s <= ec.get("expectedMax").asInt)
        }
        assertTrue(!OverlayService.computeBattleDecisionQualityEqStatic(null).eqAvailable)
    }

    @Test
    fun testFullBattleCausalWhatIfAndSetRootCausesParity() {
        val root = loadGoldenVectorsJson()
        val cw = root.getAsJsonObject("causalWhatIfCases")
        val cwLeague = cw.get("league").asString
        val cwMyTeam = cw.getAsJsonArray("myTeam").map { it.asString }
        val cwOppTeam = cw.getAsJsonArray("oppTeam").map { it.asString }

        fun parseCompactState(obj: com.google.gson.JsonObject): OverlayService.MidBattleCompactState =
            OverlayService.MidBattleCompactState(
                uIdx = obj.get("uIdx").asInt,
                oIdx = obj.get("oIdx").asInt,
                uHp = obj.getAsJsonArray("uHp").map { it.asInt },
                oHp = obj.getAsJsonArray("oHp").map { it.asInt },
                uE = obj.getAsJsonArray("uE").map { it.asInt },
                oE = obj.getAsJsonArray("oE").map { it.asInt },
                uSh = obj.get("uSh").asInt,
                oSh = obj.get("oSh").asInt,
                uSwSec = obj.get("uSwSec").asInt,
                oSwSec = obj.get("oSwSec").asInt
            )

        val actCascadeState = parseCompactState(cw.getAsJsonObject("shieldCascadeStateActual"))
        val altCascadeState = parseCompactState(cw.getAsJsonObject("shieldCascadeStateAlt"))
        val earlyUnrevState = parseCompactState(cw.getAsJsonObject("earlyUnrevealedState"))

        assertEquals(11, COACH_AUDIT_SCHEMA_VER_KT)

        val cwMyPacked = OverlayService.packTeamForCoachSimKt(cwMyTeam, cwLeague)
        val cwOppPacked = OverlayService.packTeamForCoachSimKt(cwOppTeam, cwLeague)

        val actRoll = TempoTurnSimEngine.rollout3v3FromStateZeroGc(cwMyPacked, cwOppPacked, actCascadeState, "empirical_skilled")
        val altRoll = TempoTurnSimEngine.rollout3v3FromStateZeroGc(cwMyPacked, cwOppPacked, altCascadeState, "empirical_skilled")
        assertTrue(
            "1S endgame (${altRoll.terminalWinProb}) must beat 0S (${actRoll.terminalWinProb})",
            altRoll.terminalWinProb > actRoll.terminalWinProb
        )
        assertTrue("turnCount=${altRoll.turnCount} must be in 1..480", altRoll.turnCount in 1..480)
        assertTrue("milestones=${altRoll.milestones.size} must be in 1..12", altRoll.milestones.size in 1..12)
        assertTrue(
            "Rollout must log ENDGAME_1V1, KO_EVENT, or SHIELD_USE",
            altRoll.milestones.any { it.kind == "ENDGAME_1V1" || it.kind == "KO_EVENT" || it.kind == "SHIELD_USE" }
        )

        val fogScript = OverlayService.simulateAlternateTimelineScriptStatic(
            myTeam = cwMyTeam,
            oppTeam = cwOppTeam,
            league = cwLeague,
            startSec = 12.0,
            revealedOppCount = 1,
            inflectionKind = "SHIELD",
            actualState = earlyUnrevState,
            altState = altCascadeState,
            useActualHindsight = false
        )
        val hindScript = OverlayService.simulateAlternateTimelineScriptStatic(
            myTeam = cwMyTeam,
            oppTeam = cwOppTeam,
            league = cwLeague,
            startSec = 12.0,
            revealedOppCount = 1,
            inflectionKind = "SHIELD",
            actualState = earlyUnrevState,
            altState = altCascadeState,
            useActualHindsight = true
        )
        assertTrue("revealedOppCount=1 must mark isEarlyFogPrior=true", fogScript.isEarlyFogPrior)
        assertTrue("default script must stay FoW honest", !fogScript.usingActualHindsight)
        assertTrue("Expected FoW Prior label, got ${fogScript.oppBacklineLabel}", fogScript.oppBacklineLabel.contains("FoW Prior"))
        assertTrue("1-tap toggle must switch to hindsight", hindScript.usingActualHindsight)
        assertTrue("Expected Actual Backline label, got ${hindScript.oppBacklineLabel}", hindScript.oppBacklineLabel.contains("Actual Backline"))

        val earlyCurve = OverlayService.simulateWhatIfForwardCurveRichStatic(
            myTeam = cwMyTeam,
            oppTeam = cwOppTeam,
            league = cwLeague,
            startSec = 15.0,
            endSec = 135.0,
            branchState = earlyUnrevState,
            revealedOppCount = 1
        )
        val lateCurve = OverlayService.simulateWhatIfForwardCurveRichStatic(
            myTeam = cwMyTeam,
            oppTeam = cwOppTeam,
            league = cwLeague,
            startSec = 105.0,
            endSec = 135.0,
            branchState = altCascadeState,
            revealedOppCount = 3
        )
        assertEquals("X-axis end must remain locked to actual endSec", 135.0, earlyCurve.points.last().tSec, 0.1)
        assertTrue("estFinishSec=${earlyCurve.estFinishSec} must exceed 15s", earlyCurve.estFinishSec > 15.0)
        assertTrue(
            "Early FoW MoE (${earlyCurve.moeEndPct}%) must exceed late full-info MoE (${lateCurve.moeEndPct}%)",
            earlyCurve.moeEndPct > lateCurve.moeEndPct
        )
        for (pt in earlyCurve.points) {
            val lo = pt.wLow ?: pt.wFog
            val ilo = pt.wInnerLow ?: lo
            val ihi = pt.wInnerHigh ?: (pt.wHigh ?: pt.wFog)
            val hi = pt.wHigh ?: pt.wFog
            assertTrue("wMinimax must be present", pt.wMinimax != null)
            assertTrue(
                "Feathered band invariant broken at t=${pt.tSec}: $lo <= $ilo <= $ihi <= $hi",
                lo <= ilo + 1e-3 && ilo <= ihi + 1e-3 && ihi <= hi + 1e-3
            )
        }

        fun mkSynthSetEntry(idx: Int, isLoss: Boolean): BattleLogEntry {
            val infs = if (isLoss) {
                listOf(
                    OverlayService.BattleInflectionPoint(
                        id = "inf_$idx",
                        tSec = 42.0,
                        kind = "SHIELD",
                        verdict = "BLUNDER",
                        badge = "??",
                        wBeforeFog = 0.58,
                        wAfterFog = 0.32,
                        deltaFog = -0.26,
                        wBeforeHind = 0.58,
                        wAfterHind = 0.32,
                        deltaHind = -0.26,
                        actualSummary = "Over-shielded",
                        bestAltSummary = "Save shield",
                        altWhy = "Save 1S for Feraligatr endgame",
                        causalTag = "SHIELD_CASCADE"
                    )
                )
            } else emptyList()
            return BattleLogEntry(
                id = "cw_b_$idx",
                league = cwLeague,
                result = if (isLoss) "LOSS" else "WIN",
                userPokemon = cwMyTeam,
                opponents = cwOppTeam,
                coachAudit = OverlayService.BattleCoachAuditSummary(
                    schemaVer = 9,
                    winProbCurve = emptyList(),
                    inflections = infs
                )
            )
        }
        val setRep = OverlayService.auditFiveBattleSetStatic(
            setId = "cw_set_1",
            setNumberInDay = 1,
            entries = listOf(
                mkSynthSetEntry(1, true),
                mkSynthSetEntry(2, true),
                mkSynthSetEntry(3, false),
                mkSynthSetEntry(4, true),
                mkSynthSetEntry(5, false)
            ),
            useCachedAuditOnly = true
        )
        assertTrue("Set audit must produce causalRootCauses", setRep != null && setRep.causalRootCauses.isNotEmpty())
        assertEquals("SHIELD_CASCADE", setRep!!.causalRootCauses[0].tag)
        assertEquals(3, setRep.causalRootCauses[0].lossCount)

        // 21. Coach Depth Tiers (D2/D3/D4), Swap Reaction Pill & Aggregate Metrics (schemaVer=11)
        assertEquals(4, OverlayService.resolveEffectiveCoachSearchDepthStatic("vip", 0))
        assertEquals(2, OverlayService.resolveEffectiveCoachSearchDepthStatic("vip", 2))
        assertEquals(3, OverlayService.resolveEffectiveCoachSearchDepthStatic("pro", 0))
        assertEquals(3, OverlayService.resolveEffectiveCoachSearchDepthStatic("pro", 4))
        assertEquals(2, OverlayService.resolveEffectiveCoachSearchDepthStatic("free", 4))

        assertEquals("⚡ 1Sw(+4T) · 1Ch · 2St", OverlayService.formatCompactSwapReactionPillStatic(1, 4.0, 1, 2))
        assertEquals("⚡ 6Ch · 2St", OverlayService.formatCompactSwapReactionPillStatic(0, null, 6, 2))
        assertEquals("", OverlayService.formatCompactSwapReactionPillStatic(0, null, 0, 0))

        for (d in listOf(2, 3, 4)) {
            val resD = OverlayService.evaluateCounterfactualWhatIfBranchesStatic(
                myTeam = cwMyTeam,
                oppTeam = cwOppTeam,
                league = cwLeague,
                preState = altCascadeState,
                revealedOppCount = 2,
                contextKind = "SHIELD",
                searchDepth = d
            )
            assertTrue("Depth $d must produce >=2 branches", resD.size >= 2)
            assertEquals(d, resD.first().searchDepth)
        }
        val auditD4 = OverlayService.computeBattleCoachAuditStatic(
            myTeam = listOf("Palkia-Origin", "Dialga-Origin", "Ho-Oh"),
            oppTeam = listOf("Landorus-Therian", "Kyogre", "Dialga-Origin"),
            league = "MASTER LEAGUE",
            result = "WIN",
            timelineEvents = listOf(
                OverlayService.BattleTimelineEvent(t = 8.0, type = "SWAP", actor = "opp", pokemonOut = "Landorus-Therian", pokemonIn = "Kyogre", lastOppSwitchWasFaint = false),
                OverlayService.BattleTimelineEvent(t = 10.5, type = "SWAP", actor = "user", pokemonOut = "Palkia-Origin", pokemonIn = "Dialga-Origin", lastPlayerSwitchWasFaint = false)
            ),
            totalDurationSec = 65.0,
            searchDepth = 4
        )
        assertEquals(11, auditD4?.schemaVer)
        assertEquals(4, auditD4?.searchDepthUsed)
        assertTrue((auditD4?.swapReaction?.events?.firstOrNull()?.extraFastMoves ?: -1) >= 0)

        val cleanWinEntry = BattleLogEntry(
            id = "clean_win_agg",
            league = "MASTER LEAGUE",
            result = "WIN",
            userPokemon = listOf("Palkia-Origin", "Dialga-Origin", "Ho-Oh"),
            opponents = listOf("Landorus-Therian", "Kyogre", "Zacian"),
            coachAudit = OverlayService.BattleCoachAuditSummary(
                schemaVer = 11,
                searchDepthUsed = 4,
                moveTiming = OverlayService.MoveTimingAuditSummary(
                    grade = "S",
                    optimalOrTacticalPct = 100,
                    optimalCount = 5,
                    tacticalOverrideCount = 0,
                    avoidableTurnsLeaked = 0,
                    eligibleCount = 5,
                    freeTurnsDenied = 2
                ),
                winProbCurve = listOf(
                    OverlayService.WinProbPoint(tSec = 0.0, wFog = 0.55, wHind = 0.55),
                    OverlayService.WinProbPoint(tSec = 80.0, wFog = 0.96, wHind = 0.96)
                )
            )
        )
        val aggSummary = OverlayService.computeAggregateCoachMetricsStatic(
            listOf(
                cleanWinEntry,
                BattleLogEntry(id = "d4_loss", league = "MASTER LEAGUE", result = "LOSS", coachAudit = auditD4)
            )
        )
        assertEquals(2, aggSummary.auditedBattles)
        assertTrue(aggSummary.avgCoachScore >= 70)
        assertTrue(aggSummary.swapPill.startsWith("⚡ "))
    }

    @Test
    fun testMicroMetaRadarAndCoreCompleterParity() {
        val root = loadGoldenVectorsJson()
        val mmVec = root.getAsJsonObject("microMetaParity")
        val league = mmVec.get("league").asString
        val sStart = mmVec.get("seasonStartMs").asLong
        val sEnd = mmVec.get("seasonEndMs").asLong
        val earlyNow = mmVec.get("earlyDay2NowMs").asLong
        val midNow = mmVec.get("midSeasonNowMs").asLong
        val sBounds = MicroMetaCompleterEngine.MicroMetaSeasonBounds(sStart, sEnd)

        val teamSpecies = mmVec.getAsJsonArray("teamSpecies").map { it.asString }
        val nemesisTargets = mmVec.getAsJsonArray("nemesisTargets").map { it.asString }
        val ownedSpecies = mmVec.getAsJsonArray("ownedSpecies").map { it.asString }

        // 23. Season-Boundary Clamp + Days 1-14 Transition + |arch=1 Team Sig
        val priorLogs = (0 until 4).map { i ->
            MicroMetaCompleterEngine.MicroMetaBattleLogInput(
                id = "prior-$i",
                timestampMs = sStart - (i + 2) * 3_600_000L,
                league = league,
                result = "LOSS",
                leadMatchup = "NEGATIVE",
                opponents = listOf("Serperior", "Talonflame", "Diggersby"),
                userPokemon = teamSpecies
            )
        }
        val radarEarly = MicroMetaCompleterEngine.computeMicroMetaShiftRadar(
            league = league,
            seasonBounds = sBounds,
            battleLogs = priorLogs,
            windowHours = MicroMetaCompleterEngine.RadarWindowHours.H72,
            gblSnapshotsMap = emptyMap(),
            nowMs = earlyNow
        )
        assertTrue(radarEarly.isTransitionAutoDefault)
        assertTrue(radarEarly.transitionModeActive)
        assertTrue(radarEarly.isSeasonClampedEarly)
        assertEquals(0.0, radarEarly.nPersonalEff, 1e-6)
        assertEquals(MicroMetaCompleterEngine.RadarSignalConfidence.PRIOR_ANCHORED, radarEarly.signalConfidence)

        val radarMid = MicroMetaCompleterEngine.computeMicroMetaShiftRadar(
            league = league,
            seasonBounds = sBounds,
            battleLogs = priorLogs,
            windowHours = MicroMetaCompleterEngine.RadarWindowHours.H72,
            gblSnapshotsMap = emptyMap(),
            nowMs = midNow
        )
        assertTrue(!radarMid.isTransitionAutoDefault)

        val slotsRec = teamSpecies.map { nm ->
            OverlayService.Companion.SyncTeamSlot(
                name = nm,
                cp = 1500,
                fastMove = "Bubble",
                chargedMove1 = "Play Rough",
                chargedMove2 = "Hydro Pump"
            )
        }
        val sigActive = TeamSyncReconciler.computeCanonicalTeamContentSig(
            OverlayService.Companion.SyncTeamPresetRecord(
                id = "t1", name = "GL Core", league = league, pokemon = slotsRec, archetype = "ABC", isArchived = false
            )
        )
        val sigArchived = TeamSyncReconciler.computeCanonicalTeamContentSig(
            OverlayService.Companion.SyncTeamPresetRecord(
                id = "t1", name = "GL Core", league = league, pokemon = slotsRec, archetype = "ABC", isArchived = true
            )
        )
        assertTrue(!sigActive.contains("|arch=1"))
        assertTrue(sigArchived.endsWith("|arch=1"))

        // 24. Empirical Bayes Shrinkage & Nemesis Slider (50% vs 100%)
        for (el in mmVec.getAsJsonArray("shrinkageCases")) {
            val sc = el.asJsonObject
            val got = MicroMetaCompleterEngine.computeShrinkageWeight(sc.get("n").asDouble, sc.get("k").asDouble)
            assertEquals(sc.get("expected").asDouble, got, 1e-6)
        }
        val lens50 = MicroMetaCompleterEngine.buildTargetMetaLens(
            league = league,
            mode = MicroMetaCompleterEngine.TargetMetaLensMode.NEMESIS,
            seasonBounds = sBounds,
            battleLogs = emptyList(),
            nemesisFocusPct = 50,
            manualNemesisNames = nemesisTargets,
            gblSnapshotsMap = emptyMap(),
            nowMs = midNow
        )
        val lens100 = MicroMetaCompleterEngine.buildTargetMetaLens(
            league = league,
            mode = MicroMetaCompleterEngine.TargetMetaLensMode.NEMESIS,
            seasonBounds = sBounds,
            battleLogs = emptyList(),
            nemesisFocusPct = 100,
            manualNemesisNames = nemesisTargets,
            gblSnapshotsMap = emptyMap(),
            nowMs = midNow
        )
        val serp50 = lens50.fieldShares["Serperior"] ?: 0.0
        val serp100 = lens100.fieldShares["Serperior"] ?: 0.0
        assertTrue("Expected 100% Nemesis share ($serp100) > 50% ($serp50)", serp100 > serp50 && serp100 > 0.3)

        // 25. Pre-Lock 3-Slot Impact Advisor
        fun mkMember(sp: String): OverlayService.TeamMember {
            val rec = OverlayService.resolveRecommendedMovesForSpecies(sp, league)
            return OverlayService.TeamMember(
                name = rec?.name ?: sp,
                cp = rec?.defaultCp ?: 1500,
                fastMove = rec?.defaultFastMove ?: "Quick Attack",
                chargedMove1 = rec?.chargedMove1 ?: "Body Slam",
                chargedMove2 = rec?.chargedMove2 ?: "Surf",
                ivs = OverlayService.formatDefaultIvsForLeague(rec, league)
            )
        }
        val baseTeam = teamSpecies.map(::mkMember)
        val preLockRes = MicroMetaCompleterEngine.evaluatePreLockSlotImpacts(baseTeam, league, lens100)
        assertEquals(3, preLockRes.slots.size)
        assertEquals(2, preLockRes.recommendedKeepIndices.size)
        assertTrue(!preLockRes.recommendedKeepIndices.contains(preLockRes.mostImpactedSlotIndex))

        // 26. Core Completer Top-10 & Owned Only
        val locked2 = preLockRes.recommendedKeepIndices.map { baseTeam[it] }
        val fullComp = MicroMetaCompleterEngine.completeCoreTop10(
            lockedMembers = locked2,
            league = league,
            targetLens = lens100,
            ownedOnly = false,
            builtRoster = emptyList(),
            battleLogs = emptyList(),
            baselineTeam = baseTeam
        )
        assertTrue("Expected 1..10 completer options, got ${fullComp.options.size}", fullComp.options.size in 1..10)

        val ownedRoster = ownedSpecies.mapIndexed { idx, sp ->
            val rec = OverlayService.resolveRecommendedMovesForSpecies(sp, league)
            BuiltPokemonEntry(
                id = "built-${idx + 1}",
                speciesName = rec?.name ?: sp,
                isShadow = false,
                atkIv = 0,
                defIv = 15,
                staIv = 15,
                ivs = "0/15/15",
                league = league,
                cpCap = 1500,
                cp = rec?.defaultCp ?: 1498,
                level = 25.0,
                isBestBuddy = false,
                fastMove = rec?.defaultFastMove.orEmpty(),
                chargedMove1 = rec?.chargedMove1.orEmpty(),
                chargedMove2 = rec?.chargedMove2.orEmpty(),
                updatedAt = midNow
            )
        }
        val ownedComp = MicroMetaCompleterEngine.completeCoreTop10(
            lockedMembers = locked2,
            league = league,
            targetLens = lens100,
            ownedOnly = true,
            builtRoster = ownedRoster,
            battleLogs = emptyList(),
            baselineTeam = baseTeam
        )
        assertTrue("Owned Only must include matching built entries", ownedComp.options.isNotEmpty())
        assertTrue(ownedComp.options.all { it.isOwned && it.addedMember.name in ownedSpecies })
    }

    @Test
    fun testPhase4ParityVectors() {
        val root = loadGoldenVectorsJson()
        val p4 = root.getAsJsonObject("phase4ParityCases")
        val mmVec = root.getAsJsonObject("microMetaParity")
        val sStart = mmVec.get("seasonStartMs").asLong
        val sEnd = mmVec.get("seasonEndMs").asLong
        val midNow = mmVec.get("midSeasonNowMs").asLong
        val sBounds = MicroMetaCompleterEngine.MicroMetaSeasonBounds(sStart, sEnd)

        // 27. Hybrid Forms (Morpeko, Aegislash, Cramorant, Mimikyu) + Shielded Debuffs + SequenceEval
        for (el in p4.getAsJsonArray("sequenceAndHybridPairs")) {
            val obj = el.asJsonObject
            val myName = obj.get("myName").asString
            val oppName = obj.get("oppName").asString
            val league = obj.get("league").asString
            val label = obj.get("label").asString
            val r0 = OverlayService.calculateMatchupRatingStatic(myName, oppName, 0, 0, league)
            val r1 = OverlayService.calculateMatchupRatingStatic(myName, oppName, 1, 1, league)
            val r2 = OverlayService.calculateMatchupRatingStatic(myName, oppName, 2, 2, league)
            assertTrue("BR out of bounds for $label: $r0/$r1/$r2", r0 in 100..1000 && r1 in 100..1000 && r2 in 100..1000)

            val myC = TempoTurnSimEngine.packCombatantForLeague(
                OverlayService.TeamMember(myName, 1500, "", "", "", null), league
            )
            val opC = TempoTurnSimEngine.packCombatantForLeague(
                OverlayService.TeamMember(oppName, 1500, "", "", "", null), league
            )
            val ro = TempoTurnSimEngine.rollout3v3ZeroGc(arrayOf(myC, myC, myC), arrayOf(opC, opC, opC), "ABC", 1)
            assertTrue("Rollout rating out of bounds for $label: ${ro.rating}", ro.rating in 1..1000)
        }

        // 28. Un-shadowed cmpAtk + Show-6 3-Branch Symmetry
        val sCmp = p4.getAsJsonObject("shadowCmpPair")
        val cmpLeague = sCmp.get("league").asString
        val ivs = sCmp.get("ivs").asString
        val shC = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember(sCmp.get("shadowName").asString, 1500, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs),
            cmpLeague
        )
        val nmC = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember(sCmp.get("normalName").asString, 1500, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs),
            cmpLeague
        )
        assertEquals(shC.cmpAtk, nmC.cmpAtk, 1e-4)
        assertTrue(shC.effAtk > nmC.effAtk * 1.15)

        val s6 = p4.getAsJsonObject("show6SymmetryCase")
        val rosterA = s6.getAsJsonArray("rosterA").map { it.asString }
        val show6Res = OverlayService.evaluateShow6Pick3MatchupStatic(s6.get("league").asString, rosterA, rosterA)
        assertTrue(show6Res.top3AbcTeams.isNotEmpty())
        assertTrue(kotlin.math.abs(show6Res.top3AbcTeams[0].viabilityWeightedBr - 500) <= 120)

        // 29. Nemesis bmfScore Scaling Parity (0.36 vs 360.0)
        val nemCase = p4.getAsJsonObject("nemesisBmfScaleCase")
        val nemLeague = nemCase.get("league").asString
        val nemSp = nemCase.get("targetSpecies").asString
        val teamSp = mmVec.getAsJsonArray("teamSpecies").map { it.asString }
        fun mkNemLogs(bmfVal: Double) = (0..2).map { i ->
            MicroMetaCompleterEngine.MicroMetaBattleLogInput(
                id = "nem-$i",
                timestampMs = midNow - i * 600_000L,
                league = nemLeague,
                result = "LOSS",
                leadMatchup = "NEGATIVE",
                opponents = listOf(nemSp, "Azumarill", "Clodsire"),
                userPokemon = teamSp,
                bmfScore = bmfVal
            )
        }
        val nemUnit = MicroMetaCompleterEngine.detectSeasonNemesisProfile(
            league = nemLeague,
            seasonBounds = sBounds,
            battleLogs = mkNemLogs(nemCase.get("bmfUnit").asDouble),
            nowMs = midNow
        )
        val nemMilli = MicroMetaCompleterEngine.detectSeasonNemesisProfile(
            league = nemLeague,
            seasonBounds = sBounds,
            battleLogs = mkNemLogs(nemCase.get("bmfMilli").asDouble),
            nowMs = midNow
        )
        assertTrue(nemUnit.topNemesisThreats.isNotEmpty() && nemMilli.topNemesisThreats.isNotEmpty())
        assertEquals(nemUnit.topNemesisThreats[0].severityScore, nemMilli.topNemesisThreats[0].severityScore, 1e-6)
        assertEquals(nemUnit.topNemesisThreats[0].meanBmf, nemMilli.topNemesisThreats[0].meanBmf)

        // 30. Team Digest Whitespace & Case Normalization Parity
        val tdNorm = p4.getAsJsonObject("teamDigestNormalization")
        val slotsRec = teamSp.map { nm ->
            OverlayService.Companion.SyncTeamSlot(nm, 1500, "Bubble", "Play Rough", "Hydro Pump", "0/15/15")
        }
        val recRaw = OverlayService.Companion.SyncTeamPresetRecord(
            id = tdNorm.get("id").asString,
            name = tdNorm.get("name").asString,
            league = tdNorm.get("league").asString,
            pokemon = slotsRec,
            archetype = tdNorm.get("archetypeRaw").asString,
            customCoachingAdvice = tdNorm.get("adviceRaw").asString
        )
        val recNorm = recRaw.copy(
            name = tdNorm.get("name").asString.trim(),
            archetype = tdNorm.get("archetypeNorm").asString,
            customCoachingAdvice = tdNorm.get("adviceNorm").asString
        )
        assertEquals(
            TeamSyncReconciler.computeCanonicalTeamContentSig(recRaw),
            TeamSyncReconciler.computeCanonicalTeamContentSig(recNorm)
        )
        assertEquals(
            TeamSyncReconciler.computeVaultTeamsDigest(listOf(recRaw)),
            TeamSyncReconciler.computeVaultTeamsDigest(listOf(recNorm))
        )
    }

    @Test
    fun testAntiMetaPassProgressCancellationAndPersistedRunRoundTrip() {
        val progressEvents = ArrayList<OverlayService.Companion.AntiMetaProgressUpdate>()
        val res = OverlayService.generateAntiMetaTeamOptionsStatic(
            league = "GREAT LEAGUE",
            featuredPokemonNames = emptyList(),
            maxTeamsPerArchetype = 5,
            allowAltMovesets = true,
            onProgress = { upd -> progressEvents.add(upd) },
            cupIndex = 0,
            totalCups = 1
        )
        assertTrue("Expected progress events across passes", progressEvents.size >= 6)
        val seenPasses = progressEvents.map { it.passIndex }.toSet()
        assertTrue("Expected passes 1..6 to be observed (got $seenPasses)", (1..6).all { it in seenPasses })
        assertEquals("Final progress event must reach 100%", 100, progressEvents.last().overallPct)

        var cancelCalls = 0
        var caughtCancel = false
        try {
            OverlayService.generateAntiMetaTeamOptionsStatic(
                league = "GREAT LEAGUE",
                featuredPokemonNames = emptyList(),
                maxTeamsPerArchetype = 5,
                allowAltMovesets = true,
                isCancelled = {
                    cancelCalls++
                    cancelCalls >= 15
                }
            )
        } catch (_: kotlinx.coroutines.CancellationException) {
            caughtCancel = true
        }
        assertTrue("Cooperative cancellation must throw CancellationException without being swallowed", caughtCancel)

        val gson = com.google.gson.Gson()
        val persisted = OverlayService.Companion.PersistedAntiMetaRun(
            version = 1,
            combatMode = "gbl",
            cpTier = "GL",
            selectedLeagues = listOf("GREAT LEAGUE"),
            feat1 = "",
            feat2 = "",
            useRaidHundoMegaIv = false,
            resultsFilterCup = "ALL",
            statusText = "Saved test run",
            tierAtGeneration = "pro",
            generatedAtMs = 1700000000000L,
            results = listOf(res)
        )
        val json = gson.toJson(persisted)
        val restored = gson.fromJson(json, OverlayService.Companion.PersistedAntiMetaRun::class.java)
        assertEquals(persisted.combatMode, restored.combatMode)
        assertEquals(persisted.generatedAtMs, restored.generatedAtMs)
        assertEquals(1, restored.results.size)
        assertEquals(res.top5AbbTeams.first().id, restored.results.first().top5AbbTeams.first().id)
    }

    @Test
    fun testAntiMetaStorageOnlyPersistenceAndLowMemoryTrim() {
        val tempDir = java.nio.file.Files.createTempDirectory("antimeta_storage_test").toFile()
        try {
            val gson = com.google.gson.Gson()
            val res = OverlayService.generateAntiMetaTeamOptionsStatic(
                league = "GREAT LEAGUE",
                featuredPokemonNames = emptyList(),
                maxTeamsPerArchetype = 5,
                allowAltMovesets = true
            )
            val persisted = OverlayService.Companion.PersistedAntiMetaRun(
                version = 1,
                combatMode = "gbl",
                cpTier = "GL",
                selectedLeagues = listOf("GREAT LEAGUE"),
                feat1 = "",
                feat2 = "",
                useRaidHundoMegaIv = false,
                resultsFilterCup = "ALL",
                statusText = "Storage-backed test run",
                tierAtGeneration = "pro",
                generatedAtMs = 1700000123456L,
                results = listOf(res)
            )
            AntiMetaRunManager.saveLastRunToFilesDirBlocking(tempDir, gson, persisted)

            val payloadFile = java.io.File(tempDir, "antimeta_last_run_v1.json")
            val metaFile = java.io.File(tempDir, "antimeta_last_run_meta_v1.json")
            assertTrue("Payload file must exist on disk", payloadFile.exists())
            assertTrue("Metadata file must exist on disk", metaFile.exists())

            val cachedMeta = AntiMetaRunManager.lastRunMeta
            assertTrue("Metadata summary must be populated", cachedMeta != null)
            assertEquals(persisted.generatedAtMs, cachedMeta!!.generatedAtMs)
            assertEquals(1, cachedMeta.cupCount)
            assertTrue("totalTeamsCount must be > 0", cachedMeta.totalTeamsCount > 0)

            val reloaded = AntiMetaRunManager.loadLastRunFromFilesDir(tempDir, gson)
            assertTrue("Reloaded run from storage must not be null", reloaded != null)
            assertEquals(res.top5AbbTeams.first().id, reloaded!!.results.first().top5AbbTeams.first().id)
            if (reloaded.results.first().top50MetaList.isNotEmpty()) {
                assertTrue(
                    "Redundant top25MetaList must be compacted when top50MetaList is present",
                    reloaded.results.first().top25MetaList.isEmpty()
                )
            }

            AntiMetaRunManager.updatePersistedFilterCupInFilesDir(tempDir, gson, "GREAT LEAGUE")
            val filteredReload = AntiMetaRunManager.loadLastRunFromFilesDir(tempDir, gson)
            assertEquals("GREAT LEAGUE", filteredReload?.resultsFilterCup)

            assertTrue(metaFile.delete())
            AntiMetaRunManager.releaseMemoryCache()
            val backfilledMeta = AntiMetaRunManager.loadLastRunMetaFromFilesDir(tempDir, gson)
            assertTrue("Legacy backfill must recreate metadata", backfilledMeta != null)
            assertEquals(persisted.generatedAtMs, backfilledMeta!!.generatedAtMs)
            assertTrue("Legacy backfill must recreate meta file on disk", metaFile.exists())

            OverlayService.trimHeavySimCachesForLowMemoryStatic(isOverlayActive = true)
            OverlayService.trimHeavySimCachesForLowMemoryStatic(isOverlayActive = false)
            val rating = OverlayService.getOverlayRealtimeMatchupRatingStatic(
                myName = "Azumarill",
                oppName = "Clodsire",
                userShields = 1,
                oppShields = 1,
                league = "GREAT LEAGUE"
            )
            assertTrue("Expected valid matchup rating in 1..1000 after trim, got $rating", rating in 1..1000)
        } finally {
            AntiMetaRunManager.releaseMemoryCache()
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun testMorpekoAuraWheelDynamicTypeParityAndLiveStateMachine() {
        val svc = OverlayService().apply {
            isHeadlessReplayInstance = true
            isBattleActive = true
            isWaitingForOpponent = false
            hasBattleStarted = true
            activeUserPokemonName = "Morpeko"
            activeOpponentName = "Clodsire"
            activeOpponentSpecies = "clodsire"
            detectedOpponents.clear()
            detectedOpponents.addAll(listOf("Clodsire", "Azumarill", "Stunfisk (Galarian)"))
            currentPreset = OverlayService.TeamPreset(
                id = "mrp-test-preset",
                name = "Morpeko GL",
                league = "GREAT LEAGUE",
                pokemon = listOf(
                    OverlayService.TeamMember("Morpeko", 1499, "Thunder Shock", "Psychic Fangs", "Aura Wheel", "0/15/15"),
                    OverlayService.TeamMember("Azumarill", 1499, "Bubble", "Ice Beam", "Play Rough", "0/15/15"),
                    OverlayService.TeamMember("Stunfisk (Galarian)", 1498, "Mud Shot", "Rock Slide", "Earthquake", "0/12/15")
                )
            )
        }

        // 1. Static type resolution helpers
        assertTrue(OverlayService.isMorpekoSpeciesStatic("Morpeko"))
        assertTrue(OverlayService.isMorpekoSpeciesStatic("Morpeko (Full Belly)"))
        assertTrue(OverlayService.isAuraWheelMoveStatic("Aura Wheel"))
        assertEquals("electric", OverlayService.resolveEffectiveChargedMoveTypeStatic("Morpeko", "Aura Wheel", "electric", false))
        assertEquals("dark", OverlayService.resolveEffectiveChargedMoveTypeStatic("Morpeko", "Aura Wheel", "electric", true))

        // 2. Single-hit Electric vs Dark damage (Clodsire resists Electric 0.39x vs Dark 1.0x; Azumarill is weak to Electric 1.6x vs Dark 0.625x)
        val mrpMeta = OverlayService.computeEffectiveCombatStats(svc.getPokemonMeta("Morpeko", "GREAT LEAGUE", false), "GREAT LEAGUE", 1499, "0/15/15")
        val clodMeta = OverlayService.computeEffectiveCombatStats(svc.getPokemonMeta("Clodsire", "GREAT LEAGUE", false), "GREAT LEAGUE", 1499, "0/14/13")
        val azuMeta = OverlayService.computeEffectiveCombatStats(svc.getPokemonMeta("Azumarill", "GREAT LEAGUE", false), "GREAT LEAGUE", 1499, "0/15/15")

        val elecVsClod = svc.calculateChargedMoveDamagePercent(mrpMeta, clodMeta, "Aura Wheel", false, false, attackerMorpekoHangry = false)
        val darkVsClod = svc.calculateChargedMoveDamagePercent(mrpMeta, clodMeta, "Aura Wheel", false, false, attackerMorpekoHangry = true)
        assertTrue("Hangry Dark AW ($darkVsClod%) must exceed Full Belly Electric AW ($elecVsClod%) vs Clodsire", darkVsClod > elecVsClod + 15)

        val elecVsAzu = svc.calculateChargedMoveDamagePercent(mrpMeta, azuMeta, "Aura Wheel", false, false, attackerMorpekoHangry = false)
        val darkVsAzu = svc.calculateChargedMoveDamagePercent(mrpMeta, azuMeta, "Aura Wheel", false, false, attackerMorpekoHangry = true)
        assertTrue("Full Belly Electric AW ($elecVsAzu%) must exceed Hangry Dark AW ($darkVsAzu%) vs Azumarill", elecVsAzu > darkVsAzu + 15)

        // 3. 1v1 Stateful Cycle & Deep Sim Policy Parity (selectMoveZeroGc + rollout3v3FromStateZeroGc)
        val morpekoPacked = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Morpeko", 1499, "Thunder Shock", "Psychic Fangs", "Aura Wheel", "0/15/15"),
            "GREAT LEAGUE"
        )
        val clodsirePacked = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Clodsire", 1499, "Poison Sting", "Earthquake", "Stone Edge", "0/14/13"),
            "GREAT LEAGUE"
        )
        val azumarillPacked = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Azumarill", 1499, "Bubble", "Ice Beam", "Play Rough", "0/15/15"),
            "GREAT LEAGUE"
        )
        val stunfiskPacked = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Stunfisk (Galarian)", 1498, "Mud Shot", "Rock Slide", "Earthquake", "0/12/15"),
            "GREAT LEAGUE"
        )

        val setupPick = TempoTurnSimEngine.selectMoveZeroGc(
            atk = morpekoPacked,
            def = clodsirePacked,
            atkEn = 80,
            atkHpCur = morpekoPacked.maxHp,
            atkStg = 0,
            defStg = 0,
            defHpCur = clodsirePacked.maxHp,
            defShields = 0,
            priors = TempoTurnSimEngine.DEFAULT_COACH_OPPONENT_PRIORS,
            greedyFirstMove = false,
            atkHangry = 0
        )
        assertEquals("Full Belly Morpeko @80E vs 0S Clodsire should throw Psychic Fangs (0) first to flip AW to Dark", 0, setupPick.first)

        val directPick = TempoTurnSimEngine.selectMoveZeroGc(
            atk = morpekoPacked,
            def = azumarillPacked,
            atkEn = 50,
            atkHpCur = morpekoPacked.maxHp,
            atkStg = 0,
            defStg = 0,
            defHpCur = azumarillPacked.maxHp,
            defShields = 0,
            priors = TempoTurnSimEngine.DEFAULT_COACH_OPPONENT_PRIORS,
            greedyFirstMove = false,
            atkHangry = 0
        )
        assertEquals("Full Belly Morpeko @50E vs 0S Azumarill should throw Electric Aura Wheel +1 Atk (1) directly", 1, directPick.first)

        val mrpTeam = arrayOf(morpekoPacked, azumarillPacked, stunfiskPacked)
        val oppTeamClod = arrayOf(clodsirePacked, azumarillPacked, stunfiskPacked)
        val baseState = OverlayService.MidBattleCompactState(
            uIdx = 0,
            oIdx = 0,
            uHp = listOf(100, 0, 0),
            oHp = listOf(60, 0, 0),
            uE = listOf(50, 0, 0),
            oE = listOf(40, 0, 0),
            uSh = 0,
            oSh = 0,
            uSwSec = 60,
            oSwSec = 60,
            uMorpekoHangry = false,
            oMorpekoHangry = false
        )
        val roFull = TempoTurnSimEngine.rollout3v3FromStateZeroGc(mrpTeam, oppTeamClod, baseState, "empirical_skilled")
        val roHang = TempoTurnSimEngine.rollout3v3FromStateZeroGc(mrpTeam, oppTeamClod, baseState.copy(uMorpekoHangry = true), "empirical_skilled")
        assertTrue("Hangry start (${roHang.terminalWinProb}) vs 60% Clodsire must beat Full Belly (${roFull.terminalWinProb})", roHang.terminalWinProb > roFull.terminalWinProb)

        // 4. Live Android State Machine: Layer 1 toggle, epoch idempotency, +1 Atk, Layer 2 OCR anti-double-flip, Switch-Out reset
        org.junit.Assert.assertFalse(svc.playerSlotMorpekoHangry[0])
        svc.applyDeterministicMoveBuffsAndDisguise("user", "Psychic Fangs", 0, 0, "Morpeko", "Clodsire", false, false, 1000L)
        assertTrue("Psychic Fangs must flip Morpeko into Hangry Mode", svc.playerSlotMorpekoHangry[0])
        svc.applyDeterministicMoveBuffsAndDisguise("user", "Psychic Fangs", 0, 0, "Morpeko", "Clodsire", false, false, 1000L)
        assertTrue("Same chargeEpochMs must be idempotent (no double-flip)", svc.playerSlotMorpekoHangry[0])

        svc.applyDeterministicMoveBuffsAndDisguise("user", "Aura Wheel", 0, 0, "Morpeko", "Clodsire", false, false, 9000L)
        org.junit.Assert.assertFalse("Second charged move (Aura Wheel) must flip Morpeko back to Full Belly Mode", svc.playerSlotMorpekoHangry[0])
        assertEquals("Aura Wheel must grant +1 Attack stage", 1, svc.playerSlotAtkStage[0])

        // Layer 2 OCR banner sync during active cutscene followed by Layer 1 post-cutscene completion must stay Hangry (no double-flip)
        svc.pendingChargedAttackActor = "user"
        svc.pendingChargedAttackStartMs = 12_000L
        svc.applyMorpekoFormShiftBannerSync("morpekochangedtohangrymode", 12_500L)
        assertTrue("Layer 2 OCR must sync Morpeko to Hangry Mode", svc.playerSlotMorpekoHangry[0])
        svc.applyDeterministicMoveBuffsAndDisguise("user", "Psychic Fangs", 0, 0, "Morpeko", "Clodsire", false, false, 12_900L)
        assertTrue("Layer 1 completing the same cutscene must not double-flip back to Full Belly", svc.playerSlotMorpekoHangry[0])

        // Switching Morpeko out resets form to Full Belly (false) and clears stat stages
        svc.clearSlotStagesOnSwitchOut(isUser = true, slotIdx = 0, isFainted = false, speciesNameHint = "Morpeko")
        org.junit.Assert.assertFalse("Switching out must reset Morpeko back to Full Belly Mode", svc.playerSlotMorpekoHangry[0])
        assertEquals(0, svc.playerSlotAtkStage[0])
    }

    @Test
    fun testShadowParityAndWhatIfAnalyzer() {
        val root = loadGoldenVectorsJson()
        val spv = root.getAsJsonObject("shadowParityVectors")
        assertTrue("shadowParityVectors must exist", spv != null)

        // 1. Shadow name normalization
        for (el in spv.getAsJsonArray("shadowNameNormalizationCases")) {
            val obj = el.asJsonObject
            val input = obj.get("input").asString
            val expected = obj.get("expected").asString
            val rec = OverlayService.resolveRecommendedMovesForSpecies(input, "GREAT LEAGUE")
            assertTrue("Expected resolved species for $input", rec != null)
            assertEquals("Shadow normalization mismatch for $input", expected, rec!!.name)
            assertTrue("$input must be detected as Shadow", OverlayService.isShadowPokemonNameStatic(input))
        }

        // 2. Return legality swap when toggling Sableye -> Shadow Sableye
        val rl = spv.getAsJsonObject("returnLegalityCase")
        val toggledSableye = OverlayService.buildShadowToggledMemberStatic(
            OverlayService.TeamMember(
                name = rl.get("species").asString,
                cp = 1499,
                fastMove = rl.get("fastMove").asString,
                chargedMove1 = rl.get("chargedMove1").asString,
                chargedMove2 = rl.get("chargedMove2").asString,
                ivs = rl.get("ivs").asString
            ),
            targetShadow = true,
            league = rl.get("league").asString
        )
        assertEquals("Shadow Sableye", toggledSableye.member.name)
        assertTrue(
            "Shadow Sableye must replace illegal Return",
            !toggledSableye.member.chargedMove1.equals("Return", ignoreCase = true) &&
                !toggledSableye.member.chargedMove2.equals("Return", ignoreCase = true)
        )
        assertTrue(
            "Replacement charged moves must not duplicate",
            !toggledSableye.member.chargedMove1.equals(toggledSableye.member.chargedMove2, ignoreCase = true)
        )
        assertTrue("Return replacement must emit moveAdjustedNote", !toggledSableye.moveAdjustedNote.isNullOrBlank())

        // 3. Heuristic debiasing parity check
        val biasObj = spv.getAsJsonObject("shadowBiasParitySpecies")
        val biasLg = biasObj.get("league").asString
        var biasDiffSum = 0.0
        var biasCnt = 0
        for (spEl in biasObj.getAsJsonArray("species")) {
            val sp = spEl.asString
            val nRec = OverlayService.resolveRecommendedMovesForSpecies(sp, biasLg)!!
            val sRec = OverlayService.resolveRecommendedMovesForSpecies("Shadow $sp", biasLg)!!
            for (oppEl in biasObj.getAsJsonArray("opponents")) {
                val opp = oppEl.asString
                val rNorm = OverlayService.calculateMatchupRatingStatic(
                    nRec.name, opp, 1, 1, biasLg, nRec.defaultFastMove, nRec.chargedMove1, nRec.chargedMove2
                )
                val rShad = OverlayService.calculateMatchupRatingStatic(
                    sRec.name, opp, 1, 1, biasLg, sRec.defaultFastMove, sRec.chargedMove1, sRec.chargedMove2
                )
                assertTrue("Ratings must stay in 1..1000", rNorm in 1..1000 && rShad in 1..1000)
                biasDiffSum += (rShad - rNorm).toDouble()
                biasCnt++
            }
        }
        val meanDelta = biasDiffSum / kotlin.math.max(1, biasCnt).toDouble()
        assertTrue("Shadow heuristic mean delta ($meanDelta) must not suffer systemic penalty", meanDelta >= -15.0)

        // 4. Shadow What-If analyzer determinism & contract
        val wiObj = spv.getAsJsonObject("shadowWhatIfVector")
        val wiLg = wiObj.get("league").asString
        val wiMembers = wiObj.getAsJsonArray("team").map { el ->
            val r = OverlayService.resolveRecommendedMovesForSpecies(el.asString, wiLg)!!
            OverlayService.TeamMember(
                name = r.name,
                cp = r.defaultCp,
                fastMove = r.defaultFastMove,
                chargedMove1 = r.chargedMove1,
                chargedMove2 = r.chargedMove2,
                ivs = OverlayService.formatDefaultIvsForLeague(r, wiLg)
            )
        }
        val wi1 = OverlayService.runTeamShadowWhatIfAnalysisStatic(wiMembers, wiLg)
        val wi2 = OverlayService.runTeamShadowWhatIfAnalysisStatic(wiMembers, wiLg)
        assertTrue("combos size (${wi1.combos.size}) must be in 1..8", wi1.combos.size in 1..8)
        assertEquals("All-Normal starting team must have baselineMask 0", 0, wi1.baselineMask)
        assertTrue("recommendedEv (${wi1.recommendedEv}) must be >= baselineEv (${wi1.baselineEv})", wi1.recommendedEv >= wi1.baselineEv)
        assertTrue(
            "Valid shieldPressureLabel required",
            wi1.recommendedCombo.bulkProfile.shieldPressureLabel in setOf(
                "Balanced Shields",
                "Moderate Shield Demand",
                "High Shield Demand (Glass-Heavy)"
            )
        )
        assertEquals("Shadow What-If recommendation must be deterministic", wi1.recommendedMask, wi2.recommendedMask)
        assertEquals(wi1.recommendedEv, wi2.recommendedEv, 0.001)
    }
}
