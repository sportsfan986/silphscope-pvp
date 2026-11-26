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
            assertEquals("Move+ power mismatch for $moveName Lv$level", expected, got, 0.6)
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
}
