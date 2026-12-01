package com.gbl.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CreatorSuiteUnitTest {

    @Test
    fun cleanLeagueLabelsStripCpSuffixes() {
        assertEquals("Great League", CreatorCardsAnalyticsEngine.cleanCreatorLeagueLabel("Great League (1500)"))
        assertEquals("Master League", CreatorCardsAnalyticsEngine.cleanCreatorLeagueLabel("MASTER LEAGUE (10000)"))
        assertEquals("BF (Spectral)", CreatorCardsAnalyticsEngine.cleanCreatorLeagueLabel("Battle Frontier (Spectral) (1500)"))
    }

    @Test
    fun shadowNotationFormatsConsistently() {
        assertEquals("S_Feraligatr", CreatorCardsAnalyticsEngine.formatShadowShortName("Shadow Feraligatr"))
        assertEquals("S_Drapion", CreatorCardsAnalyticsEngine.formatShadowShortName("Drapion (Shadow)"))
        assertEquals("S_Clodsire", CreatorCardsAnalyticsEngine.formatShadowShortName("Clodsire", true))
        assertEquals("Azumarill", CreatorCardsAnalyticsEngine.formatShadowShortName("Azumarill", false))
        assertEquals("S_Feraligatr", CreatorCardsAnalyticsEngine.formatShadowShortName("S_Feraligatr"))
        assertTrue(PokemonSpeciesUtils.isShadowSpeciesName("S_Feraligatr"))
        assertEquals("Feraligatr", PokemonSpeciesUtils.stripShadowPrefixAndTag("S_Feraligatr"))
    }

    @Test
    fun compactTeamImportRoundTripPreservesMetadata() {
        val preset = TeamPreset(
            id = "preset-gl-test",
            name = "Fera Dual Dark",
            league = "GREAT LEAGUE",
            archetype = "ABB",
            topMetaWinsCount = 19,
            topMetaTargetsTotal = 25,
            machineAggBr = 615,
            pokemon = listOf(
                PokemonSlot(
                    name = "Shadow Feraligatr",
                    cp = 1499,
                    fastMove = "Shadow Claw",
                    chargedMove1 = "Hydro Cannon",
                    chargedMove2 = "Ice Beam",
                    ivs = "0/15/13",
                    plusMoveLevel = 4,
                    isBestBuddy = true
                ),
                PokemonSlot(
                    name = "Sableye",
                    cp = 1495,
                    fastMove = "Shadow Claw",
                    chargedMove1 = "Foul Play",
                    chargedMove2 = "Power Gem",
                    ivs = "0/15/15"
                ),
                PokemonSlot(
                    name = "Mandibuzz",
                    cp = 1500,
                    fastMove = "Snarl",
                    chargedMove1 = "Aerial Ace",
                    chargedMove2 = "Dark Pulse",
                    ivs = "2/15/15"
                )
            )
        )

        val compact = CreatorCardsAnalyticsEngine.encodeCompactTeamImportString(preset)
        assertTrue(compact.startsWith("gl|S_Feraligatr~"))
        assertTrue(compact.contains("~1~4~1499;"))

        val shareUrl = CreatorCardsAnalyticsEngine.buildTeamShareUrl(preset)
        assertTrue(shareUrl.startsWith("https://silphscopepvp.com/?view=teams&team="))

        val decoded = CreatorCardsAnalyticsEngine.decodeCompactTeamImportString(shareUrl)
        assertNotNull(decoded)
        assertEquals("GREAT LEAGUE", decoded!!.league)
        assertEquals(3, decoded.slots.size)
        assertEquals("Feraligatr", decoded.slots[0].name)
        assertTrue(decoded.slots[0].isShadow)
        assertEquals(1499, decoded.slots[0].cp)
        assertTrue(decoded.slots[0].isBestBuddy)
        assertEquals(4, decoded.slots[0].plusMoveLevel)
        assertEquals("Hydro Cannon", decoded.slots[0].chargedMove1)
        assertEquals("Ice Beam", decoded.slots[0].chargedMove2)
        assertEquals("Mandibuzz", decoded.slots[2].name)
        assertEquals(false, decoded.slots[2].isShadow)
    }

    @Test
    fun clutchHighlightAutoAnchorSelectsMaxDeltaFog() {
        val win = CreatorCardsAnalyticsEngine.computeClutchHighlightWindow(
            rawDurationSec = 110.0,
            inflections = listOf(
                InflectionInputKt(tSec = 22.0, deltaFog = 0.14, headline = "Good Bail Swap"),
                InflectionInputKt(tSec = 68.5, deltaFog = -0.44, headline = "Brilliant Catch on Hydro Cannon"),
                InflectionInputKt(tSec = 94.0, deltaFog = 0.18, headline = "Closer Sweep")
            )
        )
        assertEquals(68.5, win.focusSec, 0.01)
        assertTrue(win.startSec < 68.5 && win.endSec > 68.5)
        assertTrue((win.endSec - win.startSec) in 10.0..25.0)
        assertEquals("Brilliant Catch on Hydro Cannon", win.label)
    }

    @Test
    fun buildTeamCardAndWrappedSummariesComputeCleanMetrics() {
        val preset = TeamPreset(
            id = "p-gl",
            name = "Fera Dual Dark",
            league = "GREAT LEAGUE",
            archetype = "ABB",
            topMetaWinsCount = 19,
            topMetaTargetsTotal = 25,
            pokemon = listOf(
                PokemonSlot("Shadow Feraligatr", 1499, "Shadow Claw", "Hydro Cannon", "Ice Beam", "0/15/13", 4, true),
                PokemonSlot("Sableye", 1495, "Shadow Claw", "Foul Play", "Power Gem", "0/15/15"),
                PokemonSlot("Mandibuzz", 1500, "Snarl", "Aerial Ace", "Dark Pulse", "2/15/15")
            )
        )
        val logs = listOf(
            BattleLogEntry(
                id = "b1",
                timestampMs = 1700000000000L,
                league = "GREAT LEAGUE",
                presetId = "p-gl",
                userTeamName = "Fera Dual Dark",
                userPokemon = listOf("Shadow Feraligatr", "Sableye", "Mandibuzz"),
                opponents = listOf("Lickitung", "Medicham", "Carbink"),
                result = "WIN",
                firstSwapActor = "USER",
                userElo = 2510,
                coachAudit = OverlayService.BattleCoachAuditSummary(
                    schemaVer = 2,
                    moveTiming = OverlayService.MoveTimingAuditSummary(
                        grade = "S",
                        optimalOrTacticalPct = 92,
                        eligibleCount = 5
                    )
                )
            ),
            BattleLogEntry(
                id = "b2",
                timestampMs = 1700000300000L,
                league = "GREAT LEAGUE",
                presetId = "p-gl",
                userTeamName = "Fera Dual Dark",
                userPokemon = listOf("Shadow Feraligatr", "Sableye", "Mandibuzz"),
                opponents = listOf("Lickitung", "Talonflame", "Azumarill"),
                result = "LOSS",
                firstSwapActor = "OPP",
                userElo = 2495
            )
        )
        val card = CreatorCardsAnalyticsEngine.buildTeamCardSummary(preset, logs, null)
        assertEquals("Great League", card.leagueLabel)
        assertEquals(1, card.wins)
        assertEquals(1, card.losses)
        assertEquals("S", card.avgExecGrade)
        assertEquals(76, card.coreCoveragePct)

        val report = EloTiltAnalyticsEngine.computeReport(
            entries = logs,
            presets = listOf(preset),
            currentUserElo = 2510,
            membershipTier = "supporter",
            combatMode = "gbl",
            isCurrentSeasonScope = true
        )
        val wrapped = CreatorCardsAnalyticsEngine.buildGblWrappedSummary(
            filteredLogs = logs,
            allModeLogs = logs,
            presets = listOf(preset),
            eloReport = report,
            rankRampStatus = null,
            scopeLabel = "Current Season · Great League (1500)",
            seasonTitle = "Dual Destiny"
        )
        assertEquals("Current Season · Great League", wrapped.scopeLabel)
        assertEquals(2, wrapped.totalBattles)
        assertNotNull(wrapped.mvpSafeSwap)
        assertEquals("Sableye", wrapped.mvpSafeSwap!!.displayName)
    }
}
