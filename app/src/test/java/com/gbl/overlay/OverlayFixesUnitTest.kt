package com.gbl.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * JVM regression unit tests for v9.42 telemetry audit fixes:
 *  1. Atomic cross-thread opponent reveal / backline HUD updates (`log-1795731835198-229`)
 *  2. Stale `prevStableLeft/RightChargeFillPct` expiry & rising-climb purge (`log-1795626117722-886` F3934 -> F4344)
 *  3. Symmetric `IN_CHG_DHP` single-hit Shadow unflip aura-clear guard (`log-1795626117722-886` F3590)
 */
class OverlayFixesUnitTest {

    @Test
    fun testComputeNextDetectedOpponentsPreservesDiscoveryOrderAndSelfCorrection() {
        val step1 = OverlayService.computeNextDetectedOpponentsListStatic(
            current = emptyList(),
            fullName = "Palkia (Origin)",
            baseSpecies = "palkia",
            activeOppBase = ""
        )
        assertEquals(listOf("Palkia (Origin)"), step1)

        val step2 = OverlayService.computeNextDetectedOpponentsListStatic(
            current = step1,
            fullName = "Zacian (Crowned Sword)",
            baseSpecies = "zacian",
            activeOppBase = "zacian"
        )
        assertEquals(listOf("Palkia (Origin)", "Zacian (Crowned Sword)"), step2)

        // Form correction in-place preserves discovery order [1st, 2nd]
        val step2FormFix = OverlayService.computeNextDetectedOpponentsListStatic(
            current = step2,
            fullName = "Palkia",
            baseSpecies = "palkia",
            activeOppBase = "zacian"
        )
        assertEquals(listOf("Palkia", "Zacian (Crowned Sword)"), step2FormFix)

        // Opening lead self-correction replaces cleanly without exposing an empty state
        val selfCorrected = OverlayService.computeNextDetectedOpponentsListStatic(
            current = step1,
            fullName = "Dialga (Origin)",
            baseSpecies = "dialga",
            activeOppBase = "dialga",
            clearFirst = true
        )
        assertEquals(listOf("Dialga (Origin)"), selfCorrected)
    }

    @Test
    fun testAtomicRevealAndGoalSnapshotNeverObservesTornState() {
        val lock = Any()
        val detected = mutableListOf("Palkia (Origin)")
        var goal = "Opp 0E/35E | 🔮 Back: ZAC-C 64% · HO-OH 23% | Rsk:LO"

        val stop = AtomicBoolean(false)
        val tornReads = AtomicInteger(0)
        val exceptions = AtomicInteger(0)

        val reader = Thread {
            while (!stop.get()) {
                try {
                    val revSnap: List<String>
                    val goalSnap: String
                    synchronized(lock) {
                        revSnap = detected.toList()
                        goalSnap = goal
                    }
                    if (revSnap.size >= 2 && goalSnap.contains("Back: ZAC-C")) {
                        tornReads.incrementAndGet()
                    }
                    if (revSnap.size >= 3 && goalSnap.contains("🔮")) {
                        tornReads.incrementAndGet()
                    }
                } catch (_: Throwable) {
                    exceptions.incrementAndGet()
                }
            }
        }
        reader.start()

        val done = CountDownLatch(1)
        val writer = Thread {
            try {
                for (iter in 1..400) {
                    // Reset to 1 revealed opp
                    synchronized(lock) {
                        detected.clear()
                        detected.add("Palkia (Origin)")
                        goal = "Opp 0E/35E | 🔮 Back: ZAC-C 64% · HO-OH 23% | Rsk:LO"
                    }
                    // Compute 2nd-reveal prediction outside lock while 1st state remains consistent
                    val nextList = OverlayService.computeNextDetectedOpponentsListStatic(
                        current = listOf("Palkia (Origin)"),
                        fullName = "Zacian (Crowned Sword)",
                        baseSpecies = "zacian",
                        activeOppBase = "zacian"
                    )
                    val nextGoal2 = "Opp 0E/45E | 🔮 3rd: HO-OH 37% · KYU-W 22% | Rsk:LO"
                    Thread.yield()
                    synchronized(lock) {
                        detected.clear()
                        detected.addAll(nextList)
                        goal = nextGoal2
                    }

                    // 3rd reveal
                    val nextList3 = OverlayService.computeNextDetectedOpponentsListStatic(
                        current = nextList,
                        fullName = "Metagross",
                        baseSpecies = "metagross",
                        activeOppBase = "metagross"
                    )
                    val nextGoal3 = "Opp 0E/45E | 📋 Opp Bench: PAL-O:79%/48E · ZAC-C:KO"
                    synchronized(lock) {
                        detected.clear()
                        detected.addAll(nextList3)
                        goal = nextGoal3
                    }
                }
            } finally {
                stop.set(true)
                done.countDown()
            }
        }
        writer.start()
        done.await()
        reader.join(2000)

        assertEquals(0, exceptions.get())
        assertEquals(0, tornReads.get())
    }

    @Test
    fun testBeamSpike95DoesNotPoisonLaterIronHeadThrowAfterResetClimb() {
        // Reproduce log-1795626117722-886 F3934 -> F4344:
        // Post-Roar-of-Time cyan beam latches 95%, then drops to 2%, then climbs 44% -> 62% -> 70%.
        var prevFill = 0
        var prevMs = 0L
        var lastFill = 0

        // F3934: beam artifact 95%
        var res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 95, 148_150L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        assertEquals(95, lastFill)

        // F3941: drops to 2%
        res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 2, 148_460L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        assertEquals(95, prevFill)
        assertEquals(2, lastFill)

        // F4018: Dialga begins charging anew (44%) -> stale 95% peak MUST be purged immediately!
        res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 44, 152_350L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        assertEquals(2, prevFill)
        assertEquals(44, lastFill)

        // F4024 -> F4041 -> F4344: 62% -> 70% (19 seconds after F3934); peak must NEVER exceed 70%
        res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 62, 152_720L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 70, 164_350L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third

        val bestLeftAtIronHead = OverlayService.resolveFreshStableChargePeakStatic(
            lastFill = lastFill,
            prevFill = prevFill,
            prevMs = prevMs,
            nowMs = 167_130L
        )
        assertEquals(70, bestLeftAtIronHead)
    }

    @Test
    fun testGenuineFreshPreThrowFadePreserves100WithinWindowAndExpiresAfter() {
        // Genuine pre-throw fade: 100% -> 96% -> 40% within 400ms must preserve 100%
        var prevFill = 0
        var prevMs = 0L
        var lastFill = 100

        var res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 96, 10_000L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        assertEquals(100, prevFill)

        // Small jitter 96 -> 95 keeps the 100 peak inside 2500ms
        res = OverlayService.advanceStableChargeCircleFillStatic(prevFill, prevMs, lastFill, 95, 10_200L)
        prevFill = res.first; prevMs = res.second; lastFill = res.third
        assertEquals(100, prevFill)

        assertEquals(
            100,
            OverlayService.resolveFreshStableChargePeakStatic(lastFill, prevFill, prevMs, nowMs = 10_350L)
        )
        // Expired after >2500ms
        assertEquals(
            95,
            OverlayService.resolveFreshStableChargePeakStatic(lastFill, prevFill, prevMs, nowMs = 13_000L)
        )
    }

    @Test
    fun testSingleChargeShadowDhpUnflipRequiresClearAuraCorroboration() {
        // Reproduce log-1795626117722-886 F3590: Shadow Mewtwo (PRIOR=true) with 0 aura and 0 clear frames
        assertFalse(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = false,
                prevEffective = true,
                auraPosFrames = 0,
                auraClearFrames = 0,
                fastShadowTrend = false
            )
        )
        // Blocked when any positive aura frame was observed
        assertFalse(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = false,
                prevEffective = true,
                auraPosFrames = 1,
                auraClearFrames = 8,
                fastShadowTrend = false
            )
        )
        // Blocked when fast-move ΔHP trends Shadow
        assertFalse(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = false,
                prevEffective = true,
                auraPosFrames = 0,
                auraClearFrames = 8,
                fastShadowTrend = true
            )
        )
        // Allowed when >=6 clean aura-clear frames confirm non-Shadow
        assertTrue(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = false,
                prevEffective = true,
                auraPosFrames = 0,
                auraClearFrames = 6,
                fastShadowTrend = false
            )
        )
        // Normal -> Shadow still requires corroboration and <6 clear frames
        assertFalse(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = true,
                prevEffective = false,
                auraPosFrames = 0,
                auraClearFrames = 0,
                fastShadowTrend = false
            )
        )
        assertTrue(
            OverlayService.shouldAllowSingleChargeShadowDhpFlipStatic(
                newShadow = true,
                prevEffective = false,
                auraPosFrames = 1,
                auraClearFrames = 0,
                fastShadowTrend = false
            )
        )
    }

    @Test
    fun testMasterLeagueMewtwoPriorAndPurplePriorOnlyAuraClear() {
        // ML Mewtwo is AURA_CLEAR-exempt and must default to Normal (false) until 3D Aura/DHP/OCR confirms Shadow
        val mewtwoMeta = OverlayService.getAllPokemonMeta()
            .firstOrNull { it.speciesId.equals("mewtwo", ignoreCase = true) }
        if (mewtwoMeta != null) {
            val (_, mlDefShadow) = OverlayService.Companion.FormResolver.getEffectiveRankAndShadowForVariant(mewtwoMeta, "MASTER LEAGUE")
            assertFalse("ML Mewtwo prior must not force Shadow", mlDefShadow)
        }

        // Purple confounder species: PRIOR-only Shadow can auto-clear after >=15 ultra-clean 0-aura frames
        assertFalse(
            OverlayService.shouldAllowPriorOnlyShadowAuraClearStatic(
                isPurpleConf = true,
                provenance = "PRIOR",
                auraPosFrames = 0,
                standardClearFrames = 0,
                purplePriorClearFrames = 14,
                reqAuraFrames = 6,
                cleanWindowElapsedMs = 1500L,
                hasDhpLock = false,
                hasStrongMultiHitOrAuraLock = false,
                isOpponentShadow = true
            )
        )
        assertTrue(
            OverlayService.shouldAllowPriorOnlyShadowAuraClearStatic(
                isPurpleConf = true,
                provenance = "PRIOR",
                auraPosFrames = 0,
                standardClearFrames = 0,
                purplePriorClearFrames = 15,
                reqAuraFrames = 6,
                cleanWindowElapsedMs = 1500L,
                hasDhpLock = false,
                hasStrongMultiHitOrAuraLock = false,
                isOpponentShadow = true
            )
        )
        // Confirmed AURA / DHP / MANUAL Shadow locks on purple confounders are NEVER cleared by PRIOR rule
        assertFalse(
            OverlayService.shouldAllowPriorOnlyShadowAuraClearStatic(
                isPurpleConf = true,
                provenance = "AURA",
                auraPosFrames = 0,
                standardClearFrames = 0,
                purplePriorClearFrames = 25,
                reqAuraFrames = 6,
                cleanWindowElapsedMs = 2500L,
                hasDhpLock = false,
                hasStrongMultiHitOrAuraLock = true,
                isOpponentShadow = true
            )
        )
    }

    @Test
    fun testWrongTeamGoBannerBlockedWhenPlayerNameplateMatches() {
        // Reproduce log-1795828322396-133: player ran unsaved Kingambit/Necrozma/Palkia
        assertTrue(
            OverlayService.shouldBlockGoBannerAsPlayerSwapStatic(
                isUserTeamMon = false,
                isExplicitOppSendOut = false,
                playerTopMatchesGo = true,
                oppTopMatchesGo = false,
                teamLeagueMismatchDetected = true,
                isObservedUserBase = true
            )
        )
        // Opponent "Go, Palkia!" when opp top nameplate matches Palkia is NOT blocked
        assertFalse(
            OverlayService.shouldBlockGoBannerAsPlayerSwapStatic(
                isUserTeamMon = false,
                isExplicitOppSendOut = false,
                playerTopMatchesGo = false,
                oppTopMatchesGo = true,
                teamLeagueMismatchDetected = true,
                isObservedUserBase = true
            )
        )
    }

    @Test
    fun testNeutralIncomingMoveHeaderReplacesShieldDirectives() {
        val allKo = OverlayService.formatNeutralIncomingMoveHeaderStatic(
            allFundedKo = true,
            someFundedKo = false,
            anyFundedGetsFarmedBeforeMove = false,
            unfundedKo = false,
            fastsShortIfTanked = 0,
            targetUserMoveShort = "SacFir",
            myFastsNeededForNextMove = 1
        )
        assertEquals("⚡ INCOMING: ALL FUNDED KO", allKo)
        assertFalse(allKo.contains("SHIELD"))
        assertFalse(allKo.contains("TANK"))

        val mixKo = OverlayService.formatNeutralIncomingMoveHeaderStatic(
            allFundedKo = false,
            someFundedKo = true,
            anyFundedGetsFarmedBeforeMove = false,
            unfundedKo = false,
            fastsShortIfTanked = 0,
            targetUserMoveShort = "BrvBrd",
            myFastsNeededForNextMove = 0
        )
        assertEquals("⚡ INCOMING: KO + NON-KO FUNDED", mixKo)

        val shortMove = OverlayService.formatNeutralIncomingMoveHeaderStatic(
            allFundedKo = false,
            someFundedKo = false,
            anyFundedGetsFarmedBeforeMove = true,
            unfundedKo = false,
            fastsShortIfTanked = 2,
            targetUserMoveShort = "Aerobl",
            myFastsNeededForNextMove = 3
        )
        assertEquals("⚡ INCOMING: SHORT 2F OF Aerobl", shortMove)

        val survivesRdy = OverlayService.formatNeutralIncomingMoveHeaderStatic(
            allFundedKo = false,
            someFundedKo = false,
            anyFundedGetsFarmedBeforeMove = false,
            unfundedKo = false,
            fastsShortIfTanked = 0,
            targetUserMoveShort = "IrnHed",
            myFastsNeededForNextMove = 0
        )
        assertEquals("⚡ INCOMING: SURVIVES (IrnHed RDY)", survivesRdy)
        assertFalse(survivesRdy.contains("TANK"))
    }

    @Test
    fun testBattleEndUserFallbackRejectsStaleMoveAndSelectsAffordable() {
        // Reproduce log-1795841574265-644: Dialga (Origin) @ 52E KO'd Kyurem; stale "Sacred Fire" must be rejected -> "Iron Head"
        val resolved = OverlayService.resolveBattleEndUserFallbackMoveStatic(
            validMoves = listOf("Roar of Time", "Iron Head"),
            moveEnergyCosts = mapOf("Roar of Time" to 65, "Iron Head" to 50),
            cachedBannerMove = null,
            cachedResolvedMove = "Sacred Fire",
            preThrowEnergy = 52,
            leftFillPct = 80,
            rightFillPct = 104
        )
        assertEquals("Iron Head", resolved)
    }

    @Test
    fun testUntrackedTeamPostProcessingResolvesObservedTeamWithoutPreset() {
        val override = OverlayService.resolveUntrackedUserTeamOverrideStatic(
            presetLeague = "MASTER LEAGUE",
            teamLeagueMismatch = true,
            teamLeagueAutoSwitched = false,
            observedUserBases = listOf("kingambit", "necrozma", "palkia"),
            observedCpByBase = mapOf("kingambit" to 4086, "necrozma" to 4634, "palkia" to 4683),
            observedMovesByBase = mapOf(
                "kingambit" to listOf("Kowtow Cleave", "Focus Blast"),
                "necrozma" to listOf("Moongeist Beam", "Dark Pulse"),
                "palkia" to listOf("Spacial Rend", "Aqua Tail")
            ),
            observedFormHintByBase = emptyMap(),
            observedShadowByBase = emptyMap()
        )
        assertTrue(override != null)
        assertEquals("Untracked Team", override!!.teamName)
        assertEquals("", override.presetId)
        assertEquals("MASTER LEAGUE", override.league)
        assertEquals(3, override.slots.size)
        assertEquals("Kingambit", override.slots[0].name)
        assertEquals(4086, override.slots[0].cp)
        assertEquals("Kowtow Cleave", override.slots[0].chargedMove1)
        assertEquals("Focus Blast", override.slots[0].chargedMove2)
        assertEquals("Necrozma (Dawn Wings)", override.slots[1].name)
        assertEquals(4634, override.slots[1].cp)
        assertEquals("Moongeist Beam", override.slots[1].chargedMove1)
        assertEquals("Palkia (Origin)", override.slots[2].name)
        assertEquals(4683, override.slots[2].cp)
        assertEquals("Spacial Rend", override.slots[2].chargedMove1)
    }

    @Test
    fun testOneMonConcedeMetricsV2ResolutionAndWeightedAggregateWae() {
        val q35 = OverlayService.calculateBattleQuality(
            myTeam = listOf("Ho-Oh", "Lugia", "Dialga (Origin)"),
            oppTeam = listOf("Palkia (Origin)"),
            league = "MASTER LEAGUE",
            result = "WIN",
            totalDurationSec = 35.0
        )
        assertTrue(q35 != null)
        assertEquals(QUALITY_SCHEMA_VER_KT, q35!!.schemaVer)
        assertEquals(0.5, q35.weight, 1e-6)
        assertTrue(q35.isOneMonConcede)

        val q10 = OverlayService.calculateBattleQuality(
            myTeam = listOf("Ho-Oh", "Lugia", "Dialga (Origin)"),
            oppTeam = listOf("Palkia (Origin)"),
            league = "MASTER LEAGUE",
            result = "WIN",
            totalDurationSec = 10.0
        )
        assertEquals(null, q10)

        val rawEntry = BattleLogEntry(
            id = "one-mon-concede-1",
            league = "MASTER LEAGUE",
            userPokemon = listOf("Ho-Oh", "Lugia", "Dialga (Origin)"),
            opponents = listOf("Palkia (Origin)"),
            result = "WIN",
            quality = null,
            battleDurationSec = 35.0
        )
        assertFalse(OverlayService.isEntryMetricsV2ResolvedStatic(rawEntry))
        val populated = OverlayService.resolveLogEntryQualityStatic(rawEntry)
        assertTrue(populated != null)
        assertTrue(OverlayService.isEntryMetricsV2ResolvedStatic(rawEntry))
        assertFalse(OverlayService.isEntryMetricsV2ResolvedStatic(rawEntry, requirePersisted = true))
        assertTrue(OverlayService.isEntryMetricsV2ResolvedStatic(rawEntry.copy(quality = q35)))
        assertTrue(OverlayService.isEntryMetricsV2ResolvedStatic(rawEntry.copy(quality = q35), requirePersisted = true))

        val qFull = OverlayService.BattleQualityMetadata(
            schemaVer = QUALITY_SCHEMA_VER_KT,
            pPre = 0.60,
            execWae = 0.40,
            deltaQ = 0.99,
            weight = 1.0
        )
        val qThreeQuarters = OverlayService.BattleQualityMetadata(
            schemaVer = QUALITY_SCHEMA_VER_KT,
            pPre = 0.40,
            execWae = -0.20,
            deltaQ = -0.20,
            weight = 0.75
        )
        val qHalf = OverlayService.BattleQualityMetadata(
            schemaVer = QUALITY_SCHEMA_VER_KT,
            pPre = 0.50,
            execWae = 0.50,
            deltaQ = 0.50,
            weight = 0.50
        )
        val agg = OverlayService.calculateAggregateWAEStatic(listOf(qFull, qThreeQuarters, qHalf))
        assertEquals(22.2, agg.waePct, 0.05)
        assertEquals("+22.2%", agg.formatted)
        assertEquals(51.1, agg.luckPct, 0.05)
        assertEquals("51.1%", agg.luckFormatted)
        assertEquals(3, agg.rankedCount)
    }

    @Test
    fun testPackCombatantDoesNotDoubleScaleAndMatchesWebParity() {
        val tink = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember(
                name = "Tinkaton",
                cp = 2499,
                fastMove = "Fairy Wind",
                chargedMove1 = "Gigaton Hammer",
                chargedMove2 = "Bulldoze",
                ivs = "13/15/15"
            ),
            "ULTRA LEAGUE"
        )
        assertEquals("Tinkaton 13/15/15 @2499 UL maxHp must be single-scaled 178", 178, tink.maxHp)
        assertEquals(
            "Tinkaton 13/15/15 @2499 UL effAtk must match exact Lv49.5 single-scaled 140.75",
            140.7504,
            tink.effAtk,
            0.05
        )

        val ulQ = OverlayService.calculateBattleQuality(
            myTeam = listOf("Tinkaton", "Feraligatr", "Talonflame"),
            oppTeam = listOf("Zygarde (Complete)", "Cresselia", "Skeledirge"),
            league = "ULTRA LEAGUE",
            result = "WIN",
            myTeamSlots = listOf(
                OverlayService.TeamMember("Tinkaton", 2499, "Fairy Wind", "Gigaton Hammer", "Bulldoze", ivs = "13/15/15"),
                OverlayService.TeamMember("Feraligatr", 2498, "Shadow Claw", "Hydro Cannon", "Ice Beam"),
                OverlayService.TeamMember("Talonflame", 2496, "Incinerate", "Brave Bird", "Flame Charge")
            )
        )
        assertTrue(ulQ != null)
        assertEquals(QUALITY_SCHEMA_VER_KT, ulQ!!.schemaVer)
        assertTrue("UL Tinkaton vs Zygarde sLead (${ulQ.sLead}) must match Web single-scaled >= 750", ulQ.sLead >= 750.0)

        val mlQ = OverlayService.calculateBattleQuality(
            myTeam = listOf("Ho-Oh", "Lugia", "Dialga (Origin)"),
            oppTeam = listOf("Zacian (Crowned)", "Dialga (Origin)", "Palkia (Origin)"),
            league = "MASTER LEAGUE",
            result = "LOSS",
            myTeamSlots = listOf(
                OverlayService.TeamMember("Ho-Oh", 4345, "Incinerate", "Sacred Fire", "Brave Bird", ivs = "15/14/13"),
                OverlayService.TeamMember("Lugia", 4177, "Dragon Tail", "Aeroblast", "Earth Power", ivs = "15/14/15"),
                OverlayService.TeamMember("Dialga (Origin)", 4624, "Dragon Breath", "Roar of Time", "Iron Head", ivs = "15/15/15")
            ),
            oppObservedMoves = listOf(
                OpponentObservedMoves(species = "Zacian (Crowned)", observedCp = 5696)
            )
        )
        assertTrue(mlQ != null)
        assertEquals(QUALITY_SCHEMA_VER_KT, mlQ!!.schemaVer)
        assertTrue("ML Ho-Oh vs Zacian sLead (${mlQ.sLead}) must be in 575..590", mlQ.sLead in 575.0..590.0)
        assertTrue("ML Ho-Oh/Lugia/Dialga vs Zacian/Dialga/Palkia sBack (${mlQ.sBack}) must be >= 600", mlQ.sBack >= 600.0)
    }

    @Test
    fun testLead0sTimelineMonotonicHpCurveAndSmartHybridAltMoves() {
        val gatr = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Shadow Feraligatr", 1498, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val clod = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Clodsire", 1499, "Poison Sting", "Earthquake", "Sludge Bomb", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val azu = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Azumarill", 1497, "Bubble", "Play Rough", "Ice Beam", ivs = "0/15/15"),
            "GREAT LEAGUE"
        )
        val talon = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Talonflame", 1495, "Incinerate", "Brave Bird", "Flame Charge", ivs = "0/13/15"),
            "GREAT LEAGUE"
        )

        val vsClod = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(gatr, clod)
        assertTrue("hpCurve must start at (0.0, 100, 100)", vsClod.hpCurve.first().let { it.turn == 0.0 && it.myHpPct == 100 && it.oppHpPct == 100 })
        for (i in 1 until vsClod.hpCurve.size) {
            assertTrue("myHpPct must be non-increasing", vsClod.hpCurve[i].myHpPct <= vsClod.hpCurve[i - 1].myHpPct)
            assertTrue("oppHpPct must be non-increasing", vsClod.hpCurve[i].oppHpPct <= vsClod.hpCurve[i - 1].oppHpPct)
        }
        assertTrue("koTurn must be positive", vsClod.koTurn > 0)
        assertTrue("koBadgeLabel (${vsClod.koBadgeLabel}) must include W/L/T, HP%, and Energy", Regex("^(W|L|T) -?\\d+%·\\d+E$").matches(vsClod.koBadgeLabel))
        assertTrue("Clodsire neutral STAB Sludge Bomb alt must be effective", vsClod.oppAlts.any { it.isEffective })

        val vsAzu = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(gatr, azu)
        assertTrue("Azumarill resisted Ice Beam alt must be non-effective spam bar", vsAzu.oppAlts.isEmpty() || vsAzu.oppAlts.any { !it.isEffective })

        val venu = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Venusaur", 1498, "Vine Whip", "Frenzy Plant", "Sludge Bomb", ivs = "0/14/11"),
            "GREAT LEAGUE"
        )
        val vsTalon = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(venu, talon)
        assertTrue("Talonflame Incinerate vs Venusaur (${vsTalon.oppFastPerHitPct}%/hit) must be flagged heavy >=10%/hit", vsTalon.oppFastHeavy)
    }

    @Test
    fun testLead0sTimelineCmpUsesUnshadowedAttack() {
        val shadowGatr = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Shadow Feraligatr", 1498, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val normalGatr = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Feraligatr", 1498, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val mirrorTie = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(shadowGatr, normalGatr)
        assertEquals("Shadow 1.2x must NOT flip CMP against identical IV non-shadow mirror", "tie", mirrorTie.cmpStat)

        val highAtkGatr = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Feraligatr", 1498, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs = "15/0/0"),
            "GREAT LEAGUE"
        )
        val mirrorWin = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(highAtkGatr, normalGatr)
        assertEquals("15 Atk IV Feraligatr must win CMP vs 0 Atk IV mirror", "win", mirrorWin.cmpStat)
        assertTrue("Mirror CMP turn must emit winner=='me' event", mirrorWin.cmpEvents.any { it.winner == "me" })
    }

    @Test
    fun testPreBattleLeadAdviceFreeRefStripsPaidTimelineFields() {
        val gatr = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Shadow Feraligatr", 1498, "Shadow Claw", "Hydro Cannon", "Ice Beam", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val clod = TempoTurnSimEngine.packCombatantForLeague(
            OverlayService.TeamMember("Clodsire", 1499, "Poison Sting", "Earthquake", "Sludge Bomb", ivs = "0/14/13"),
            "GREAT LEAGUE"
        )
        val tl = TempoTurnSimEngine.rollout1v1Lead0sTimelineStatic(gatr, clod)
        val card = OverlayService.PreBattleLeadAdviceCardKt(
            activeLeadName = "Shadow Feraligatr",
            activeLeadFastTurns = 2,
            leagueShort = "GL",
            nextSetCue = "Secret Pro Cue",
            teamReminders = listOf("Reminder 1"),
            rows = listOf(
                OverlayService.PreBattleLeadAdviceRowKt(
                    species = "Clodsire",
                    shareLabel = "14%",
                    recordLabel = "75%·6-2",
                    verdict = "WIN",
                    isTroubleLead = true,
                    fastCadenceLabel = "2t PS",
                    moveCountLabel = "6f SB / 8f EQ",
                    actionLabel = "STAY·FARM",
                    shieldLabel = "0S",
                    timeline0s = tl
                )
            ),
            customCoachingAdvice = "Custom note",
            activeLeadFastAbbr = "SC"
        )

        val freeMap = OverlayService.buildPreBattleLeadAdviceMapForHudStatic(card, "free_ref", 2, 5)
        @Suppress("UNCHECKED_CAST")
        val freeRows = freeMap["rows"] as List<Map<String, Any?>>
        val freeRow = freeRows.first()
        assertEquals("", freeRow["verdict"])
        assertEquals(false, freeRow["isTroubleLead"])
        assertEquals("", freeRow["actionLabel"])
        assertEquals("", freeRow["shieldLabel"])
        @Suppress("UNCHECKED_CAST")
        val freeTl = freeRow["timeline0s"] as Map<String, Any?>
        assertTrue(freeTl.containsKey("oppFirstTurn"))
        assertTrue(freeTl.containsKey("myFirstTurn"))
        assertTrue(freeTl.containsKey("raceBadgeLabel"))
        assertFalse(freeTl.containsKey("hpCurve"))
        assertFalse(freeTl.containsKey("cmpStat"))
        assertFalse(freeTl.containsKey("koWinner"))
        assertFalse(freeTl.containsKey("koBadgeLabel"))
        assertFalse(freeTl.containsKey("oppMoves"))
        assertFalse(freeTl.containsKey("oppFastDpt"))
    }

    @Test
    fun testResolveMidBannerPlayerGoSwapSlotNameHandlesCatchAndOppGuards() {
        val presetNames = listOf("Lugia", "Ho-Oh", "Palkia (Origin)")
        val fainted = booleanArrayOf(false, false, false)

        // Immediate player catch swap on "Go, Ho-Oh!" while Lugia is still active on top-left nameplate
        val catchSwap = OverlayService.resolveMidBannerPlayerGoSwapSlotNameStatic(
            isBattleActive = true,
            isWaitingForOpponent = false,
            teamLeagueMismatchDetected = false,
            goCandidateBaseSpecies = "Ho-Oh",
            activeUserPokemonName = "Lugia",
            presetSlotNames = presetNames,
            faintedSlots = fainted,
            isExplicitOppSendOut = false,
            oppTopMatchesGo = false
        )
        assertEquals("Ho-Oh", catchSwap)

        // Already active slot -> idempotent null (prevents re-triggering on lingering banner frames)
        assertNull(
            OverlayService.resolveMidBannerPlayerGoSwapSlotNameStatic(
                isBattleActive = true,
                isWaitingForOpponent = false,
                teamLeagueMismatchDetected = false,
                goCandidateBaseSpecies = "Ho-Oh",
                activeUserPokemonName = "Ho-Oh",
                presetSlotNames = presetNames,
                faintedSlots = fainted,
                isExplicitOppSendOut = false,
                oppTopMatchesGo = false
            )
        )

        // Corroborated mirror opponent send-out -> must NOT hijack player slot
        assertNull(
            OverlayService.resolveMidBannerPlayerGoSwapSlotNameStatic(
                isBattleActive = true,
                isWaitingForOpponent = false,
                teamLeagueMismatchDetected = false,
                goCandidateBaseSpecies = "Ho-Oh",
                activeUserPokemonName = "Lugia",
                presetSlotNames = presetNames,
                faintedSlots = fainted,
                isExplicitOppSendOut = false,
                oppTopMatchesGo = true
            )
        )
        assertNull(
            OverlayService.resolveMidBannerPlayerGoSwapSlotNameStatic(
                isBattleActive = true,
                isWaitingForOpponent = false,
                teamLeagueMismatchDetected = false,
                goCandidateBaseSpecies = "Ho-Oh",
                activeUserPokemonName = "Lugia",
                presetSlotNames = presetNames,
                faintedSlots = fainted,
                isExplicitOppSendOut = true,
                oppTopMatchesGo = false
            )
        )
    }

    @Test
    fun testShouldBlockUserUpwardHpJumpDuringAttackIncomingWindow() {
        // Blocks 88% -> 96% camera-zoom upward drift during "Attack incoming!" rescan window
        assertTrue(
            OverlayService.shouldBlockUserUpwardHpJumpStatic(
                isRecentPlayerSwitch = false,
                isMidCombatUnlikelyUserUpwardJump = false,
                isOpponentThrowingHpRescanWindow = true,
                confirmedPlayerHp = 96,
                currentPlayerHp = 88,
                pendingChargedAttackActor = "opp",
                areChargeCirclesVisibleNow = false,
                nowMs = 80000L,
                lastUserChargedAttackLoggedMs = 0L,
                lastOppChargedAttackLoggedMs = 0L,
                activeUserIdx = 0,
                lastOppChargedDefenderUserSlotIdx = -1
            )
        )

        // Does NOT block equal-HP resync or genuine recent manual switch-in HP update
        assertFalse(
            OverlayService.shouldBlockUserUpwardHpJumpStatic(
                isRecentPlayerSwitch = false,
                isMidCombatUnlikelyUserUpwardJump = false,
                isOpponentThrowingHpRescanWindow = true,
                confirmedPlayerHp = 88,
                currentPlayerHp = 88,
                pendingChargedAttackActor = "opp",
                areChargeCirclesVisibleNow = false,
                nowMs = 80000L,
                lastUserChargedAttackLoggedMs = 0L,
                lastOppChargedAttackLoggedMs = 0L,
                activeUserIdx = 0,
                lastOppChargedDefenderUserSlotIdx = -1
            )
        )
        assertFalse(
            OverlayService.shouldBlockUserUpwardHpJumpStatic(
                isRecentPlayerSwitch = true,
                isMidCombatUnlikelyUserUpwardJump = false,
                isOpponentThrowingHpRescanWindow = true,
                confirmedPlayerHp = 96,
                currentPlayerHp = 88,
                pendingChargedAttackActor = "opp",
                areChargeCirclesVisibleNow = false,
                nowMs = 80000L,
                lastUserChargedAttackLoggedMs = 0L,
                lastOppChargedAttackLoggedMs = 0L,
                activeUserIdx = 0,
                lastOppChargedDefenderUserSlotIdx = -1
            )
        )
    }

    @Test
    fun testIsConfirmedBannerUnderchargeBoundaries() {
        // Unshielded Behemoth Blade vs Ho-Oh (11% actual vs 35% full-Excellent) -> POSSIBLE_UNDERCHARGE
        assertTrue(
            OverlayService.isConfirmedBannerUnderchargeStatic(
                moveResolutionSource = "BANNER_OCR",
                actualDropPct = 11,
                expectedDmgPct = 35
            )
        )

        // Unconfirmed move inference (HP_DELTA / DEFAULT_FALLBACK) stays UNEXPECTED_HP_DELTA
        assertFalse(
            OverlayService.isConfirmedBannerUnderchargeStatic(
                moveResolutionSource = "HP_DELTA",
                actualDropPct = 11,
                expectedDmgPct = 35
            )
        )

        // Tiny shielded-style 2% chip or overshoot (>78%) stays UNEXPECTED_HP_DELTA
        assertFalse(
            OverlayService.isConfirmedBannerUnderchargeStatic(
                moveResolutionSource = "BANNER_OCR",
                actualDropPct = 2,
                expectedDmgPct = 35
            )
        )
        assertFalse(
            OverlayService.isConfirmedBannerUnderchargeStatic(
                moveResolutionSource = "BANNER_OCR",
                actualDropPct = 58,
                expectedDmgPct = 35
            )
        )

        // Diff < 20% doesn't even cross anomaly threshold
        assertFalse(
            OverlayService.isConfirmedBannerUnderchargeStatic(
                moveResolutionSource = "BANNER_OCR",
                actualDropPct = 22,
                expectedDmgPct = 35
            )
        )
    }

    @Test
    fun testCorroboratedOneTurnFastMoveCadenceAcrossFourTargetReplays() {
        // 1. log-1795925716304-698 (Palkia Origin Spacial Rend 55E; previously 36E / -19E):
        // Window A: OPP_IN @ 92,500ms -> USER_THROW @ 96,660ms; Ho-Oh queued Brave Bird mid-5t Incinerate after oT=2 (8E) @ 93,560ms
        val extra698WindowA = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 96660L,
            phaseStartMs = 92500L,
            creditedOppMoves = 2,
            lastCreditMs = 93560L,
            userFastTurns = 5,
            zoomCutoffMs = 650L,
            oppIdleLastDropMs = 94840L,
            oppLastRawPulseMs = 94840L,
            oppSlotLastHpStepMs = 94840L,
            userSlotLastHpStepMs = 94840L,
            lastCirclesVisibleMs = 93780L
        )
        assertEquals(4, extra698WindowA) // 8E + 16E = 24E entering Window B

        // Window B: Go Lugia @ 104,560ms -> OPP_THROW @ 109,420ms; oT=6 (+24E -> 48E) @ 107,840ms, lastCirc @ 108,430ms
        val extra698WindowB = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 109420L,
            phaseStartMs = 104560L,
            creditedOppMoves = 6,
            lastCreditMs = 107840L,
            userFastTurns = 3,
            zoomCutoffMs = 550L,
            oppIdleLastDropMs = 108100L,
            oppLastRawPulseMs = 108100L,
            oppSlotLastHpStepMs = 108100L,
            userSlotLastHpStepMs = 107840L,
            lastCirclesVisibleMs = 108430L
        )
        assertEquals(2, extra698WindowB)
        val total698E = (2 + extra698WindowA + 6 + extra698WindowB) * 4
        assertEquals(56, total698E) // 56E >= 55E Spacial Rend!

        // 2. log-1795922342836-612 (Palkia Origin Spacial Rend 55E; previously 40E / -15E):
        val extra612WindowA = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 9630L,
            phaseStartMs = 5350L,
            creditedOppMoves = 4,
            lastCreditMs = 7860L,
            userFastTurns = 5,
            zoomCutoffMs = 650L,
            oppIdleLastDropMs = 8900L,
            oppLastRawPulseMs = 8900L,
            oppSlotLastHpStepMs = 8900L,
            userSlotLastHpStepMs = 8900L,
            lastCirclesVisibleMs = 7950L
        )
        val extra612WindowB = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 23800L,
            phaseStartMs = 18210L,
            creditedOppMoves = 6,
            lastCreditMs = 21940L,
            userFastTurns = 1,
            zoomCutoffMs = 550L,
            oppIdleLastDropMs = 22800L,
            oppLastRawPulseMs = 22800L,
            oppSlotLastHpStepMs = 22800L,
            userSlotLastHpStepMs = 21940L,
            lastCirclesVisibleMs = 22750L
        )
        assertEquals(2, extra612WindowA)
        assertEquals(2, extra612WindowB)
        assertEquals(56, (4 + extra612WindowA + 6 + extra612WindowB) * 4)

        // 3. log-1795924909676-821 (Palkia Origin Draco Meteor 65E; previously 52E / -13E):
        // Manual swap Ho-Oh -> Lugia @ 109,590ms after OPP_IN @ 105,100ms, oT=3 (12E) @ 106,840ms, HP active @ 109,380ms
        val extra821Swap = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 109590L,
            phaseStartMs = 105100L,
            creditedOppMoves = 3,
            lastCreditMs = 106840L,
            userFastTurns = 5,
            zoomCutoffMs = 200L,
            oppIdleLastDropMs = 109380L,
            oppLastRawPulseMs = 109380L,
            oppSlotLastHpStepMs = 109380L,
            userSlotLastHpStepMs = 109380L,
            lastCirclesVisibleMs = 107100L
        )
        assertEquals(5, extra821Swap) // 12E + 20E = 32E before Lugia phase (+36E..40E -> 68E..72E >= 65E Draco Meteor)

        // 4. log-1795887261654-664 (Dialga Origin Roar of Time 65E; previously 56E / -9E):
        // Phase elapsed = 9,132ms (>8,000ms!), restored snapshot oT=14 (56E) @ 1795887076098, OPP_THROW @ 1795887078307
        val extra664 = OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
            oppFastTurns = 1,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 1795887078307L,
            phaseStartMs = 1795887069175L,
            creditedOppMoves = 14,
            lastCreditMs = 1795887076098L,
            userFastTurns = 5,
            zoomCutoffMs = 550L,
            oppIdleLastDropMs = 1795887077200L,
            oppLastRawPulseMs = 1795887077200L,
            oppSlotLastHpStepMs = 1795887077200L,
            userSlotLastHpStepMs = 1795887076098L,
            lastCirclesVisibleMs = 1795887076098L
        )
        assertEquals(3, extra664)
        assertEquals(68, (14 + extra664) * 4) // 68E >= 65E Roar of Time!
    }

    @Test
    fun testOneTurnFastMoveIdleAfkGuardAndNegativeBoundaries() {
        // Paused or tentative-AFK 1t opponent must receive 0 corroborated extra moves
        assertEquals(
            0,
            OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
                oppFastTurns = 1,
                oppIdlePaused = true,
                oppTentativeAfkCarryOver = false,
                nowMs = 10000L,
                phaseStartMs = 5000L,
                creditedOppMoves = 6,
                lastCreditMs = 8000L,
                userFastTurns = 3,
                zoomCutoffMs = 550L,
                oppIdleLastDropMs = 9200L,
                oppLastRawPulseMs = 9200L,
                oppSlotLastHpStepMs = 9200L,
                userSlotLastHpStepMs = 9200L,
                lastCirclesVisibleMs = 9200L
            )
        )

        // Multi-turn opponent (e.g. 2t Mud Slap / 5t Incinerate) must receive 0 from 1t helper
        assertEquals(
            0,
            OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
                oppFastTurns = 2,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                nowMs = 10000L,
                phaseStartMs = 5000L,
                creditedOppMoves = 3,
                lastCreditMs = 8000L,
                userFastTurns = 5,
                zoomCutoffMs = 550L,
                oppIdleLastDropMs = 9200L,
                oppLastRawPulseMs = 9200L,
                oppSlotLastHpStepMs = 9200L,
                userSlotLastHpStepMs = 9200L,
                lastCirclesVisibleMs = 9200L
            )
        )

        // Uncorroborated long AFK stall (>4.5s since last credit & HP activity) adds 0 moves
        assertEquals(
            0,
            OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
                oppFastTurns = 1,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                nowMs = 20000L,
                phaseStartMs = 10000L,
                creditedOppMoves = 4,
                lastCreditMs = 12000L,
                userFastTurns = 3,
                zoomCutoffMs = 550L,
                oppIdleLastDropMs = 12000L,
                oppLastRawPulseMs = 12000L,
                oppSlotLastHpStepMs = 12000L,
                userSlotLastHpStepMs = 12000L,
                lastCirclesVisibleMs = 12000L
            )
        )

        // 1-turn idle detector triggers only after >=6 readable frames, >=6 unanswered moves, >=10% expected dmg, <=1% drop, >=3200ms
        assertFalse(
            OverlayService.shouldPauseOneTurnIdleOpponentStatic(
                oppFastTurns = 1,
                readableHpFrames = 5,
                confirmedUserHpPct = 85,
                hasPendingPlayerHpDrop = false,
                unansweredMoves = 7,
                expectedDmgPct = 14.0,
                observedUserDropPct = 0,
                elapsedWithoutDropMs = 3600L
            )
        )
        assertTrue(
            OverlayService.shouldPauseOneTurnIdleOpponentStatic(
                oppFastTurns = 1,
                readableHpFrames = 6,
                confirmedUserHpPct = 85,
                hasPendingPlayerHpDrop = false,
                unansweredMoves = 6,
                expectedDmgPct = 10.5,
                observedUserDropPct = 0,
                elapsedWithoutDropMs = 3250L
            )
        )
    }

    @Test
    fun testDuoCoachThresholdsSanitizeAndPassThrough() {
        val model = OverlayService.getActiveCoachModelStatic()
        assertEquals(540, model.tacticalCoach.duoLeadStayMinBr)
        assertEquals(480, model.tacticalCoach.duoSoftLoseMinBr)
    }

    @Test
    fun testFiveTierFormLockPrecedenceAndToastSuppression() {
        assertEquals(
            OverlayService.FORM_LOCK_TIER_MANUAL,
            OverlayService.resolveFormLockTierForProvenanceStatic("MANUAL")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_1_HARD_COMBAT,
            OverlayService.resolveFormLockTierForProvenanceStatic("CHARGED_MOVE")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_1_HARD_COMBAT,
            OverlayService.resolveFormLockTierForProvenanceStatic("OBS_CP")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE,
            OverlayService.resolveFormLockTierForProvenanceStatic("VISUAL_TYPE_BADGE")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_4_COMBAT_DHP,
            OverlayService.resolveFormLockTierForProvenanceStatic("FAST_MOVE_DHP")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_3_3D_VISUAL,
            OverlayService.resolveFormLockTierForProvenanceStatic("VISUAL_3D_FORM")
        )
        assertEquals(
            OverlayService.FORM_LOCK_TIER_5_PRIOR,
            OverlayService.resolveFormLockTierForProvenanceStatic("PRIOR")
        )

        // Precedence hierarchy: MANUAL > Tier 1 (Move/CP) > Tier 2 (2D Badge) > Tier 4 (DHP/Cadence) > Tier 3 (3D Visual) > Tier 5 (Prior)
        assertTrue(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_5_PRIOR, OverlayService.FORM_LOCK_TIER_3_3D_VISUAL))
        assertTrue(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_3_3D_VISUAL, OverlayService.FORM_LOCK_TIER_4_COMBAT_DHP))
        assertTrue(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_4_COMBAT_DHP, OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE))
        assertTrue(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE, OverlayService.FORM_LOCK_TIER_1_HARD_COMBAT))
        assertFalse(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE, OverlayService.FORM_LOCK_TIER_4_COMBAT_DHP))
        assertFalse(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE, OverlayService.FORM_LOCK_TIER_3_3D_VISUAL))
        assertFalse(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_1_HARD_COMBAT, OverlayService.FORM_LOCK_TIER_2_TYPE_BADGE))
        assertFalse(OverlayService.canOverrideFormLockStatic(OverlayService.FORM_LOCK_TIER_MANUAL, OverlayService.FORM_LOCK_TIER_1_HARD_COMBAT))

        // Toast policy: suppressed on opening entry (<=2.8s && <=4 turns), emitted only on mid-battle flips when unmuted
        assertFalse(OverlayService.shouldEmitVisualFormFlipToastStatic(1.4, 2, isLogOnlyStealth = false, disableToasts = false))
        assertTrue(OverlayService.shouldEmitVisualFormFlipToastStatic(4.2, 6, isLogOnlyStealth = false, disableToasts = false))
        assertFalse(OverlayService.shouldEmitVisualFormFlipToastStatic(8.0, 12, isLogOnlyStealth = true, disableToasts = false))
        assertFalse(OverlayService.shouldEmitVisualFormFlipToastStatic(8.0, 12, isLogOnlyStealth = false, disableToasts = true))
    }

    private fun fakeBadgeSlot(r: Int, g: Int, b: Int, hue: Float, sat: Float, value: Float): TypeBadgeSlotSample {
        return TypeBadgeSlotSample(
            valid = true,
            hasWhiteGlyph = true,
            whiteGlyphRatio = 0.25f,
            medR = r,
            medG = g,
            medB = b,
            hueDeg = hue,
            satPct = sat,
            valPct = value,
            ringUniformity = 0.85f
        )
    }

    private fun emptyBadgeSlot(): TypeBadgeSlotSample = TypeBadgeSlotSample(valid = false, hasWhiteGlyph = false)

    @Test
    fun testLayerA2DTypeBadgeClassificationAcrossCuratedFormsAndSides() {
        val psychic = fakeBadgeSlot(240, 115, 130, 349f, 52f, 94f)
        val steel = fakeBadgeSlot(90, 140, 158, 196f, 43f, 62f)
        val ghost = fakeBadgeSlot(90, 105, 175, 232f, 48f, 68f)
        val poison = fakeBadgeSlot(165, 95, 175, 282f, 46f, 69f)
        val dark = fakeBadgeSlot(90, 85, 100, 260f, 15f, 39f)
        val fighting = fakeBadgeSlot(212, 68, 105, 345f, 68f, 83f)
        val water = fakeBadgeSlot(110, 165, 215, 208f, 49f, 84f)
        val fairy = fakeBadgeSlot(235, 145, 225, 306f, 38f, 92f)
        val flying = fakeBadgeSlot(145, 170, 220, 220f, 34f, 86f)
        val fire = fakeBadgeSlot(242, 150, 65, 29f, 73f, 95f)

        // 1. Necrozma: Opponent Psychic/Steel (Dusk Mane) vs Psychic/Ghost (Dawn Wings) vs mono Psychic (Base)
        val necroForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("necrozma", "MASTER LEAGUE", -1)
        val duskRes = VisualFormClassifier.classifyLegalFormByTypeBadges(necroForms, psychic, steel, isOpponent = true)
        assertTrue(duskRes.valid)
        assertEquals("Necrozma (Dusk Mane)", duskRes.matchedVariantName)

        val dawnRes = VisualFormClassifier.classifyLegalFormByTypeBadges(necroForms, psychic, ghost, isOpponent = true)
        assertTrue(dawnRes.valid)
        assertEquals("Necrozma (Dawn Wings)", dawnRes.matchedVariantName)

        // Single-type opponent renders in outermost RIGHT slot (`R2`)
        val baseOppRes = VisualFormClassifier.classifyLegalFormByTypeBadges(necroForms, emptyBadgeSlot(), psychic, isOpponent = true)
        assertTrue(baseOppRes.valid)
        assertEquals("Necrozma", baseOppRes.matchedVariantName)

        // Single-type PLAYER Untracked Team renders in outermost LEFT slot (`L1`)
        val basePlayerRes = VisualFormClassifier.classifyLegalFormByTypeBadges(necroForms, psychic, emptyBadgeSlot(), isOpponent = false)
        assertTrue(basePlayerRes.valid)
        assertEquals("Necrozma", basePlayerRes.matchedVariantName)

        // 2. Zacian: Fairy (Hero) vs Fairy/Steel (Crowned)
        val zacianForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("zacian", "MASTER LEAGUE", -1)
        val zacianHero = VisualFormClassifier.classifyLegalFormByTypeBadges(zacianForms, emptyBadgeSlot(), fairy, isOpponent = true)
        assertTrue(zacianHero.valid)
        assertEquals("Zacian (Hero)", zacianHero.matchedVariantName)

        val zacianCrowned = VisualFormClassifier.classifyLegalFormByTypeBadges(zacianForms, fairy, steel, isOpponent = true)
        assertTrue(zacianCrowned.valid)
        assertEquals("Zacian (Crowned)", zacianCrowned.matchedVariantName)

        // 3. Urshifu: Fighting/Dark (Single Strike) vs Fighting/Water (Rapid Strike)
        val urshifuForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("urshifu", "MASTER LEAGUE", -1)
        val singleStrike = VisualFormClassifier.classifyLegalFormByTypeBadges(urshifuForms, fighting, dark, isOpponent = true)
        assertTrue(singleStrike.valid)
        assertEquals("Urshifu (Single Strike)", singleStrike.matchedVariantName)

        val rapidStrike = VisualFormClassifier.classifyLegalFormByTypeBadges(urshifuForms, fighting, water, isOpponent = true)
        assertTrue(rapidStrike.valid)
        assertEquals("Urshifu (Rapid Strike)", rapidStrike.matchedVariantName)

        // 4. Galarian Birds vs Kanto Birds: Moltres (Fire/Flying vs Dark/Flying)
        val moltresForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("moltres", "ULTRA LEAGUE", -1)
        val galarianMoltres = VisualFormClassifier.classifyLegalFormByTypeBadges(moltresForms, dark, flying, isOpponent = true)
        assertTrue(galarianMoltres.valid)
        assertEquals("Moltres (Galarian)", galarianMoltres.matchedVariantName)

        val kantoMoltres = VisualFormClassifier.classifyLegalFormByTypeBadges(moltresForms, fire, flying, isOpponent = true)
        assertTrue(kantoMoltres.valid)
        assertEquals("Moltres", kantoMoltres.matchedVariantName)

        // 5. Hoopa: Psychic/Ghost (Confined) vs Psychic/Dark (Unbound)
        val hoopaForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("hoopa", "MASTER LEAGUE", -1)
        val hoopaConfined = VisualFormClassifier.classifyLegalFormByTypeBadges(hoopaForms, psychic, ghost, isOpponent = true)
        assertTrue(hoopaConfined.valid)
        assertEquals("Hoopa (Confined)", hoopaConfined.matchedVariantName)

        // 6. Alolan Muk (Poison/Dark) vs Kanto Muk (Poison only)
        val mukForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("muk", "ULTRA LEAGUE", -1)
        val alolanMuk = VisualFormClassifier.classifyLegalFormByTypeBadges(mukForms, poison, dark, isOpponent = true)
        assertTrue(alolanMuk.valid)
        assertEquals("Muk (Alolan)", alolanMuk.matchedVariantName)
    }

    @Test
    fun testLayerBSameType3dFeatureClassifierAndShadowMewtwoRule() {
        // 1. Shadow Mewtwo single-survivor rule in Ultra/Master League (Armored is not shadow-eligible)
        val mewtwoForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("mewtwo", "ULTRA LEAGUE", -1)
        val shadowMewtwo = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "mewtwo",
            eligibleVariants = mewtwoForms,
            features = SameType3dFeatureVector(),
            isObservedShadow = true
        )
        assertTrue(shadowMewtwo.valid)
        assertEquals("Mewtwo", shadowMewtwo.matchedVariantName)
        assertTrue(shadowMewtwo.confidence >= 0.95f)

        // 2. Giratina Altered vs Origin silhouette discrimination
        val giraForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("giratina", "MASTER LEAGUE", -1)
        val giraOrigin = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "giratina",
            eligibleVariants = giraForms,
            features = SameType3dFeatureVector(
                bboxAspectHW = 1.28f,
                comY = 0.36f,
                upperMassRatio = 0.68f,
                lowerBaseWidthRatio = 0.34f,
                centralSolidity = 0.35f,
                upperLowerLumaDiff = 0.08f
            ),
            isObservedShadow = false
        )
        assertTrue(giraOrigin.valid)
        assertEquals("Giratina (Origin)", giraOrigin.matchedVariantName)

        val giraAltered = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "giratina",
            eligibleVariants = giraForms,
            features = SameType3dFeatureVector(
                bboxAspectHW = 0.78f,
                comY = 0.56f,
                upperMassRatio = 0.42f,
                lowerBaseWidthRatio = 0.76f,
                centralSolidity = 0.52f,
                upperLowerLumaDiff = -0.05f
            ),
            isObservedShadow = false
        )
        assertTrue(giraAltered.valid)
        assertEquals("Giratina (Altered)", giraAltered.matchedVariantName)

        // 3. Landorus Therian vs Incarnate (bright lower cloud vs narrow lower silhouette)
        val landoForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("landorus", "MASTER LEAGUE", -1)
        val landoIncarnate = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "landorus",
            eligibleVariants = landoForms,
            features = SameType3dFeatureVector(
                bboxAspectHW = 1.10f,
                upperMassRatio = 0.54f,
                lowerBaseWidthRatio = 0.46f,
                lowerBrightCloudFrac = 0.42f
            ),
            isObservedShadow = false
        )
        assertTrue(landoIncarnate.valid)
        assertEquals("Landorus (Incarnate)", landoIncarnate.matchedVariantName)

        val landoTherian = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "landorus",
            eligibleVariants = landoForms,
            features = SameType3dFeatureVector(
                bboxAspectHW = 0.85f,
                upperMassRatio = 0.48f,
                lowerBaseWidthRatio = 0.74f,
                lowerBrightCloudFrac = 0.04f
            ),
            isObservedShadow = false
        )
        assertTrue(landoTherian.valid)
        assertEquals("Landorus (Therian)", landoTherian.matchedVariantName)

        // 4. Zygarde 3-way ML classification sanity
        val zygardeForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("zygarde", "MASTER LEAGUE", -1)
        val zygComplete = VisualFormClassifier.classifySameType3dFeatures(
            baseSpecies = "zygarde",
            eligibleVariants = zygardeForms,
            features = SameType3dFeatureVector(
                bboxAspectHW = 1.25f,
                upperMassRatio = 0.62f,
                lowerBaseWidthRatio = 0.78f,
                centralSolidity = 0.64f,
                brightWhiteFrac = 0.14f,
                darkCharcoalFrac = 0.35f
            ),
            isObservedShadow = false
        )
        assertTrue(zygComplete.valid)
        assertEquals("Zygarde (Complete)", zygComplete.matchedVariantName)
    }

    @Test
    fun testOppEnergyOvercountAuditRespectsPhaseStartAndSwaps() {
        // 1. Multi-visit Ursaluna (100E banked prior to swap, threw 1759ms into new phase) -> NOT flagged
        val bankedSwap = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 100,
            residualNow = 40,
            reqEnergy = 60,
            effTurns = 1,
            effFastE = 4,
            phaseElapsedMs = 1759L,
            phaseStartOppEnergy = 100,
            prevThrowResidualAfter = 13,
            sameUnbrokenPhaseSincePrevThrow = false
        )
        assertFalse(bankedSwap.first)

        // 2. Legacy null phaseStartOppEnergy across an intervening swap/user charge -> NOT flagged
        val legacyAcrossSwap = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 92,
            residualNow = 47,
            reqEnergy = 45,
            effTurns = 2,
            effFastE = 7,
            phaseElapsedMs = 2618L,
            phaseStartOppEnergy = null,
            prevThrowResidualAfter = 15,
            sameUnbrokenPhaseSincePrevThrow = false
        )
        assertFalse(legacyAcrossSwap.first)

        // 3. True same-phase physical overcount (10E -> 80E in 1500ms Waterfall 3t/10e) -> FLAGGED
        val trueOvercount = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 80,
            residualNow = 35,
            reqEnergy = 45,
            effTurns = 3,
            effFastE = 10,
            phaseElapsedMs = 1500L,
            phaseStartOppEnergy = 10,
            prevThrowResidualAfter = 10,
            sameUnbrokenPhaseSincePrevThrow = true
        )
        assertTrue(trueOvercount.first)
        assertTrue(trueOvercount.second?.startsWith("PHASE_GAIN:10:70:") == true)

        // 4. Residual exceeding 100E cap ceiling after throw -> FLAGGED
        val capCeilingViolation = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 100,
            residualNow = 80,
            reqEnergy = 45,
            effTurns = 3,
            effFastE = 10,
            phaseElapsedMs = 4000L,
            phaseStartOppEnergy = 0,
            prevThrowResidualAfter = 0,
            sameUnbrokenPhaseSincePrevThrow = true
        )
        assertTrue(capCeilingViolation.first)
        assertTrue(capCeilingViolation.second?.startsWith("CAP_CEILING:") == true)
    }

    @Test
    fun testPreZoomOppRestoreGeneralizesToMultiTurnWithoutIdleInflation() {
        // 1. 3-turn Kyogre (Waterfall 3t/10e) rolled back 40E->30E right before cutscene restores to 40E
        val kyogreRestore = OverlayService.computePreZoomOppRestoreStatic(
            oppFastTurns = 3,
            oppFastEnergy = 10,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            targetSlotIdx = 0,
            snapSlotIdx = 0,
            snapMs = 10_000L,
            nowMs = 10_800L,
            phaseStartAnchorMs = 5_000L,
            snapOppEnergy = 40,
            snapPhaseOppTurns = 9,
            snapPhasePlayerTurns = 9,
            snapLastCreditMs = 9_900L,
            currentOppEnergy = 30,
            currentPhaseOppTurns = 6,
            currentLastCreditMs = 8_400L,
            maxPhysicalOppMovesInPhase = 4
        )
        assertNotNull(kyogreRestore)
        assertEquals(40, kyogreRestore!!.restoredOppEnergy)
        assertEquals(9, kyogreRestore.restoredPhaseOppTurns)
        assertEquals(9, kyogreRestore.preZoomPlayerTurnsHint)

        // 2. 3-turn Xerneas (pT=11->9 rollback) preserves preZoomPlayerTurnsHint=11
        val xerneasRestore = OverlayService.computePreZoomOppRestoreStatic(
            oppFastTurns = 3,
            oppFastEnergy = 13,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            targetSlotIdx = 1,
            snapSlotIdx = 1,
            snapMs = 15_000L,
            nowMs = 15_900L,
            phaseStartAnchorMs = 10_000L,
            snapOppEnergy = 39,
            snapPhaseOppTurns = 9,
            snapPhasePlayerTurns = 11,
            snapLastCreditMs = 14_800L,
            currentOppEnergy = 39,
            currentPhaseOppTurns = 9,
            currentLastCreditMs = 14_800L,
            maxPhysicalOppMovesInPhase = 4
        )
        assertNotNull(xerneasRestore)
        assertEquals(11, xerneasRestore!!.preZoomPlayerTurnsHint)

        // 3. Idle-paused or expired (>2800ms) snapshot returns null
        assertNull(
            OverlayService.computePreZoomOppRestoreStatic(
                oppFastTurns = 3, oppFastEnergy = 10, oppIdlePaused = true, oppTentativeAfkCarryOver = false,
                targetSlotIdx = 0, snapSlotIdx = 0, snapMs = 10_000L, nowMs = 10_500L, phaseStartAnchorMs = 5_000L,
                snapOppEnergy = 40, snapPhaseOppTurns = 9, snapPhasePlayerTurns = 9, snapLastCreditMs = 9_900L,
                currentOppEnergy = 30, currentPhaseOppTurns = 6, currentLastCreditMs = 8_400L, maxPhysicalOppMovesInPhase = 4
            )
        )
        assertNull(
            OverlayService.computePreZoomOppRestoreStatic(
                oppFastTurns = 2, oppFastEnergy = 8, oppIdlePaused = false, oppTentativeAfkCarryOver = false,
                targetSlotIdx = 0, snapSlotIdx = 0, snapMs = 10_000L, nowMs = 13_200L, phaseStartAnchorMs = 5_000L,
                snapOppEnergy = 43, snapPhaseOppTurns = 8, snapPhasePlayerTurns = 9, snapLastCreditMs = 9_900L,
                currentOppEnergy = 35, currentPhaseOppTurns = 6, currentLastCreditMs = 8_400L, maxPhysicalOppMovesInPhase = 5
            )
        )

        // 4. Physical ceiling clamps over-eager snapshot
        val clamped = OverlayService.computePreZoomOppRestoreStatic(
            oppFastTurns = 3, oppFastEnergy = 10, oppIdlePaused = false, oppTentativeAfkCarryOver = false,
            targetSlotIdx = 0, snapSlotIdx = 0, snapMs = 10_000L, nowMs = 10_500L, phaseStartAnchorMs = 7_500L,
            snapOppEnergy = 40, snapPhaseOppTurns = 12, snapPhasePlayerTurns = 12, snapLastCreditMs = 9_900L,
            currentOppEnergy = 10, currentPhaseOppTurns = 3, currentLastCreditMs = 8_000L, maxPhysicalOppMovesInPhase = 2
        )
        assertNotNull(clamped)
        assertEquals(20, clamped!!.restoredOppEnergy)
        assertEquals(6, clamped.restoredPhaseOppTurns)
    }

    @Test
    fun testFastMoveRelockPreservesPriorMatchupBankedEnergy() {
        // Shadow Garchomp farmed 12 turns (48E under Dragon Tail 3t/12e) before user swap, then Mud Shot 2t/9e locks after 2 moves -> 54 + 18 = 72E
        val garchompRelock = OverlayService.computeFastMoveRelockEnergyStatic(
            anchorTurns = 12,
            anchorEnergy = 48,
            hasThrownCharged = false,
            newCompletedMovesInMatchup = 2,
            winTurns = 2,
            winEnergy = 9
        )
        assertEquals(72, garchompRelock)

        // Post-throw relock preserves anchorEnergy residual (25E) rather than rescaling cumulative turns
        val postThrowRelock = OverlayService.computeFastMoveRelockEnergyStatic(
            anchorTurns = 18,
            anchorEnergy = 25,
            hasThrownCharged = true,
            newCompletedMovesInMatchup = 2,
            winTurns = 2,
            winEnergy = 9
        )
        assertEquals(43, postThrowRelock)
    }

    @Test
    fun testOpeningSwapGoBannerDoesNotResetBattleOrRewindClock() {
        // 1. Undimmed "Go, Kyogre!" swap after lead detected must NOT trigger intro or startNewBattle() reset
        val (candSwap, resetSwap) = OverlayService.evaluateIntroCountdownTriggerStatic(
            hasDimmedCircles = false,
            hasExplicitCountdownToken = false,
            hasGoSpeciesToken = true,
            hasFullOpeningBalls = true,
            hasOpeningNameplateCp = true,
            hasAnyHpBar = true,
            isBattleActive = true,
            leadConfirmedByGoBanner = false,
            hasIntroCountdownFiredInCurrentBattle = true,
            detectedOpponentsCount = 1,
            timelineEventsEmpty = true
        )
        assertFalse(candSwap)
        assertFalse(resetSwap)

        // 2. Undimmed "Go, Palkia!" when second opponent appears (even if intro flag missed) must NOT reset battle
        val (candSecondOpp, resetSecondOpp) = OverlayService.evaluateIntroCountdownTriggerStatic(
            hasDimmedCircles = false,
            hasExplicitCountdownToken = false,
            hasGoSpeciesToken = true,
            hasFullOpeningBalls = true,
            hasOpeningNameplateCp = true,
            hasAnyHpBar = true,
            isBattleActive = true,
            leadConfirmedByGoBanner = false,
            hasIntroCountdownFiredInCurrentBattle = false,
            detectedOpponentsCount = 2,
            timelineEventsEmpty = true
        )
        assertFalse(candSecondOpp)
        assertFalse(resetSecondOpp)

        // 3. Genuine dimmed "3" countdown triggers intro & resets false early start
        val (candRealIntro, resetRealIntro) = OverlayService.evaluateIntroCountdownTriggerStatic(
            hasDimmedCircles = true,
            hasExplicitCountdownToken = true,
            hasGoSpeciesToken = false,
            hasFullOpeningBalls = true,
            hasOpeningNameplateCp = false,
            hasAnyHpBar = false,
            isBattleActive = true,
            leadConfirmedByGoBanner = false,
            hasIntroCountdownFiredInCurrentBattle = false,
            detectedOpponentsCount = 0,
            timelineEventsEmpty = true
        )
        assertTrue(candRealIntro)
        assertTrue(resetRealIntro)

        // 4. Clock anchor never jumps forward/rewinds elapsed time once opponent is active
        assertEquals(
            1_000L,
            OverlayService.resolveOpeningBattleClockAnchorStatic(
                existingAnchorMs = 1_000L,
                candidateAnchorMs = 5_800L,
                hasActiveOpponent = true
            )
        )
        assertEquals(
            5_800L,
            OverlayService.resolveOpeningBattleClockAnchorStatic(
                existingAnchorMs = 0L,
                candidateAnchorMs = 5_800L,
                hasActiveOpponent = true
            )
        )
    }

    @Test
    fun testCorroboratedMultiTurnCatchUpAndPostChargePlayerGrace() {
        // 1. 3-turn Kyogre in post-charge/swap 5.67s window with pT=0 & oT=0 catches up bounded Waterfalls
        val extraKyogre = OverlayService.computeCorroboratedMultiTurnAdditionalMovesStatic(
            oppFastTurns = 3,
            oppIdlePaused = false,
            oppTentativeAfkCarryOver = false,
            nowMs = 116_040L,
            phaseStartMs = 110_370L,
            creditedOppMoves = 0,
            effectivePlayerTurns = 0,
            lastCreditMs = 0L,
            zoomCutoffMs = 550L,
            isPostChargeOrSwapAnchor = true,
            oppIdleLastDropMs = 0L,
            oppLastRawPulseMs = 0L,
            oppSlotLastHpStepMs = 0L,
            userSlotLastHpStepMs = 0L,
            lastCirclesVisibleMs = 0L
        )
        assertEquals(3, extraKyogre)

        // 2. Idle-paused opponent receives 0 catch-up moves
        assertEquals(
            0,
            OverlayService.computeCorroboratedMultiTurnAdditionalMovesStatic(
                oppFastTurns = 3, oppIdlePaused = true, oppTentativeAfkCarryOver = false,
                nowMs = 116_040L, phaseStartMs = 110_370L, creditedOppMoves = 0, effectivePlayerTurns = 0,
                lastCreditMs = 0L, zoomCutoffMs = 550L, isPostChargeOrSwapAnchor = true,
                oppIdleLastDropMs = 0L, oppLastRawPulseMs = 0L, oppSlotLastHpStepMs = 0L, userSlotLastHpStepMs = 0L, lastCirclesVisibleMs = 0L
            )
        )

        // 3. Post-charge grace buffer gives +750ms on lastChargedAttackLoggedMs vs +450ms otherwise
        assertEquals(2, OverlayService.computeMaxPhysicalPlayerMovesInPhaseStatic(2300L, 1500L, isPostChargeAnchor = true))
        assertEquals(1, OverlayService.computeMaxPhysicalPlayerMovesInPhaseStatic(2300L, 1500L, isPostChargeAnchor = false))
    }

    @Test
    fun testPreRank20CurrentSeasonBadgeParsingAndLastSeasonIsolation() {
        // 1. Exact Season 25 Rank 2 screenshot layout
        val rank2Lines: List<GblOcrNormLineKt> = listOf(
            GblOcrNormLineKt("CURRENT SEASON", 0.35f, 0.660f, 0.65f, 0.678f),
            GblOcrNormLineKt("2", 0.21f, 0.708f, 0.26f, 0.740f),
            GblOcrNormLineKt("Wins: 3", 0.38f, 0.703f, 0.51f, 0.720f),
            GblOcrNormLineKt("Battles: 5", 0.38f, 0.727f, 0.54f, 0.744f),
            GblOcrNormLineKt("Longest Streak: 3", 0.38f, 0.750f, 0.68f, 0.768f),
            GblOcrNormLineKt("Stardust Earned: 2,409", 0.38f, 0.774f, 0.76f, 0.793f),
            GblOcrNormLineKt("Ends in 90D 19H", 0.40f, 0.818f, 0.60f, 0.833f),
            GblOcrNormLineKt("SEE SCHEDULE", 0.39f, 0.865f, 0.63f, 0.885f),
            GblOcrNormLineKt("LAST SEASON", 0.38f, 0.935f, 0.62f, 0.952f),
            GblOcrNormLineKt("2,509", 0.19f, 0.962f, 0.29f, 0.978f),
            GblOcrNormLineKt("VETERAN", 0.17f, 0.980f, 0.31f, 0.996f),
            GblOcrNormLineKt("Wins: 483", 0.38f, 0.980f, 0.54f, 0.996f)
        )
        val bounds1 = GblRankRampEngine.findCurrentSeasonBounds(rank2Lines)
        assertNotNull(bounds1)
        assertTrue(bounds1!!.hasRightColumnStats)
        assertTrue(bounds1.sectionEndNorm <= 0.818f + 0.001f)
        assertEquals(2, GblRankRampEngine.parseCurrentSeasonRankBadge(rank2Lines, bounds1))

        // 2. Scrolled higher so LAST SEASON (2,509) sits within +0.22f of CURRENT SEASON
        val scrolledUpLines: List<GblOcrNormLineKt> = listOf(
            GblOcrNormLineKt("CURRENT SEASON", 0.35f, 0.460f, 0.65f, 0.478f),
            GblOcrNormLineKt("2", 0.21f, 0.508f, 0.26f, 0.540f),
            GblOcrNormLineKt("Wins: 3", 0.38f, 0.503f, 0.51f, 0.520f),
            GblOcrNormLineKt("Battles: 5", 0.38f, 0.527f, 0.54f, 0.544f),
            GblOcrNormLineKt("LAST SEASON", 0.38f, 0.630f, 0.62f, 0.647f),
            GblOcrNormLineKt("2,509", 0.19f, 0.660f, 0.29f, 0.676f),
            GblOcrNormLineKt("VETERAN", 0.17f, 0.678f, 0.31f, 0.694f)
        )
        val bounds2 = GblRankRampEngine.findCurrentSeasonBounds(scrolledUpLines)
        assertNotNull(bounds2)
        assertEquals(0.630f, bounds2!!.sectionEndNorm, 0.0001f)
        assertEquals(2, GblRankRampEngine.parseCurrentSeasonRankBadge(scrolledUpLines, bounds2))

        // 3. Rank 20+ card (CURRENT SEASON left column contains 2,307 + ACE) -> null
        val r20EloLines: List<GblOcrNormLineKt> = listOf(
            GblOcrNormLineKt("CURRENT SEASON", 0.35f, 0.660f, 0.65f, 0.678f),
            GblOcrNormLineKt("2,307", 0.19f, 0.710f, 0.29f, 0.728f),
            GblOcrNormLineKt("ACE", 0.19f, 0.735f, 0.29f, 0.752f),
            GblOcrNormLineKt("Wins: 85", 0.38f, 0.703f, 0.52f, 0.720f)
        )
        val bounds3 = GblRankRampEngine.findCurrentSeasonBounds(r20EloLines)
        assertNotNull(bounds3)
        assertNull(GblRankRampEngine.parseCurrentSeasonRankBadge(r20EloLines, bounds3!!))

        // 4. Split ELO row ("2" + ",509" on same Y row in left column) -> null
        val splitEloLines: List<GblOcrNormLineKt> = listOf(
            GblOcrNormLineKt("CURRENT SEASON", 0.35f, 0.660f, 0.65f, 0.678f),
            GblOcrNormLineKt("2", 0.19f, 0.710f, 0.21f, 0.728f),
            GblOcrNormLineKt(",509", 0.215f, 0.710f, 0.29f, 0.728f),
            GblOcrNormLineKt("Wins: 85", 0.38f, 0.703f, 0.52f, 0.720f)
        )
        val bounds4 = GblRankRampEngine.findCurrentSeasonBounds(splitEloLines)
        assertNotNull(bounds4)
        assertNull(GblRankRampEngine.parseCurrentSeasonRankBadge(splitEloLines, bounds4!!))

        // 5. parseFocusedBadgeRankText parses 2, 19, 20 and rejects 2,509, VETERAN, 0, 25
        assertEquals(2, GblRankRampEngine.parseFocusedBadgeRankText(listOf("2")))
        assertEquals(19, GblRankRampEngine.parseFocusedBadgeRankText(listOf("19")))
        assertEquals(20, GblRankRampEngine.parseFocusedBadgeRankText(listOf("20")))
        assertNull(GblRankRampEngine.parseFocusedBadgeRankText(listOf("2,509")))
        assertNull(GblRankRampEngine.parseFocusedBadgeRankText(listOf("VETERAN")))
        assertNull(GblRankRampEngine.parseFocusedBadgeRankText(listOf("0")))
        assertNull(GblRankRampEngine.parseFocusedBadgeRankText(listOf("25")))

        // 6. shouldSuppressPreRank20EloPrompt suppresses when curElo==null & !isRank20Unlocked even if unrankedMuted==false
        val rank2Status = GblRankRampEngine.computeStatus(
            anchor = GblRankRampAnchorKt(
                seasonId = "season-25",
                seasonStartMs = 1_000L,
                anchorRank = 2,
                anchorTimeMs = 1_000L
            ),
            seasonLogs = emptyList(),
            currentUserElo = null,
            seasonId = "season-25",
            seasonStartMs = 1_000L
        )
        assertFalse(rank2Status.isRank20Unlocked)
        assertTrue(GblRankRampEngine.shouldSuppressPreRank20EloPrompt(null, unrankedMuted = false, rankRampStatus = rank2Status))

        val r20Status = GblRankRampEngine.computeStatus(
            anchor = GblRankRampAnchorKt(
                seasonId = "season-25",
                seasonStartMs = 1_000L,
                anchorRank = 20,
                anchorTimeMs = 1_000L
            ),
            seasonLogs = emptyList(),
            currentUserElo = null,
            seasonId = "season-25",
            seasonStartMs = 1_000L
        )
        assertTrue(r20Status.isRank20Unlocked)
        assertFalse(GblRankRampEngine.shouldSuppressPreRank20EloPrompt(null, unrankedMuted = false, rankRampStatus = r20Status))
        assertFalse(GblRankRampEngine.shouldSuppressPreRank20EloPrompt(2350, unrankedMuted = true, rankRampStatus = rank2Status))
    }

    @Test
    fun testStarHpMeterCatchUpDoesNotDoubleCount() {
        // Mirror Marowak scenario: ★HP promoted 20->30; meter catch-up +10E must advance meter to 30 and clear badge without stacking to 40.
        assertEquals(
            Triple(30, 30, ""),
            OverlayService.creditOppMeterFastMovesStatic(
                currentOppE = 30,
                currentMeterE = 20,
                addedEnergy = 10,
                promoBadge = "★HP"
            )
        )
        // Next fast move with cleared badge credits normally.
        assertEquals(
            Triple(40, 40, ""),
            OverlayService.creditOppMeterFastMovesStatic(
                currentOppE = 30,
                currentMeterE = 30,
                addedEnergy = 10,
                promoBadge = ""
            )
        )
        // Multi-move catch-up exceeding the promoted energy advances both cleanly.
        assertEquals(
            Triple(40, 40, ""),
            OverlayService.creditOppMeterFastMovesStatic(
                currentOppE = 30,
                currentMeterE = 20,
                addedEnergy = 20,
                promoBadge = "★HP"
            )
        )
    }

    @Test
    fun testPostUserThrowSnuckOppEnergyDoesNotDoubleCredit() {
        // Already pre-promoted at throw entry: post-throw snuck-move audit must not add a second +12E (Eternatus 60->72 bug).
        assertEquals(
            60,
            OverlayService.computePostUserThrowSnuckOppEnergyStatic(
                currentOppE = 60,
                meterOppE = 48,
                oppFastE = 12,
                promoBadge = "★HP",
                wasPrePromotedAtThrow = true
            )
        )
        // Not pre-promoted, but ★HP badge was already active above meter: single snuck credit from 48 -> 60.
        assertEquals(
            60,
            OverlayService.computePostUserThrowSnuckOppEnergyStatic(
                currentOppE = 60,
                meterOppE = 48,
                oppFastE = 12,
                promoBadge = "★HP",
                wasPrePromotedAtThrow = false
            )
        )
        // Clean meter with no prior promotion: single snuck credit 48 -> 60.
        assertEquals(
            60,
            OverlayService.computePostUserThrowSnuckOppEnergyStatic(
                currentOppE = 48,
                meterOppE = 48,
                oppFastE = 12,
                promoBadge = "",
                wasPrePromotedAtThrow = false
            )
        )
    }

    @Test
    fun testCastformAllFourFormsLockByTypeBadge() {
        val castformForms = listOf(
            OverlayService.Companion.PokemonMeta("Castform", "castform", "Castform", "Normal", listOf("normal"), 1500, "Hex", 3, "Weather Ball", "Energy Ball"),
            OverlayService.Companion.PokemonMeta("Castform (Sunny)", "castform_sunny", "Castform", "Sunny", listOf("fire"), 1500, "Ember", 2, "Weather Ball", "Solar Beam"),
            OverlayService.Companion.PokemonMeta("Castform (Rainy)", "castform_rainy", "Castform", "Rainy", listOf("water"), 1500, "Water Gun", 1, "Weather Ball", "Thunder"),
            OverlayService.Companion.PokemonMeta("Castform (Snowy)", "castform_snowy", "Castform", "Snowy", listOf("ice"), 1500, "Powder Snow", 2, "Weather Ball", "Blizzard")
        )

        // Exact empirical Normal badge sample from log-1796175764900-953 keyframe 01_start
        val normalSample = fakeBadgeSlot(159, 173, 182, 203.5f, 12.6f, 71.4f)
        val sunnySample = fakeBadgeSlot(233, 160, 99, 29f, 59f, 92f)
        val rainySample = fakeBadgeSlot(110, 171, 209, 203f, 47f, 82f)
        val snowySample = fakeBadgeSlot(151, 219, 207, 169f, 31f, 86f)

        val normRes = VisualFormClassifier.classifyLegalFormByTypeBadges(castformForms, emptyBadgeSlot(), normalSample, isOpponent = true)
        assertTrue("Normal Castform badge should lock (score=${normRes.topScore}, margin=${normRes.margin})", normRes.valid)
        assertEquals("Castform", normRes.matchedVariantName)

        val sunnyRes = VisualFormClassifier.classifyLegalFormByTypeBadges(castformForms, emptyBadgeSlot(), sunnySample, isOpponent = true)
        assertTrue(sunnyRes.valid)
        assertEquals("Castform (Sunny)", sunnyRes.matchedVariantName)

        val rainyRes = VisualFormClassifier.classifyLegalFormByTypeBadges(castformForms, emptyBadgeSlot(), rainySample, isOpponent = true)
        assertTrue(rainyRes.valid)
        assertEquals("Castform (Rainy)", rainyRes.matchedVariantName)

        val snowyRes = VisualFormClassifier.classifyLegalFormByTypeBadges(castformForms, emptyBadgeSlot(), snowySample, isOpponent = true)
        assertTrue(snowyRes.valid)
        assertEquals("Castform (Snowy)", snowyRes.matchedVariantName)
    }

    @Test
    fun testFaintedOppResurrectionBlocksHighHpPostKoReplacement() {
        // Charizard -387 scenario: recent KO at 17% HP followed by fresh 92% HP replacement before OCR updates.
        assertFalse(
            OverlayService.shouldAllowFaintedOppResurrectionStatic(
                recentlyKod = true,
                debouncedOppBalls = 3,
                sampledOppHpPct = 92,
                oppHpConfirmFrames = 2,
                faintedLiveHpFrames = 2,
                preFaintHpPct = 17
            )
        )
        // Genuine false-faint glitch on same low-HP Pokémon (22% vs 24% pre-faint) still resurrects.
        assertTrue(
            OverlayService.shouldAllowFaintedOppResurrectionStatic(
                recentlyKod = true,
                debouncedOppBalls = 3,
                sampledOppHpPct = 22,
                oppHpConfirmFrames = 2,
                faintedLiveHpFrames = 2,
                preFaintHpPct = 24
            )
        )
        // Non-recent KO can resurrect normally.
        assertTrue(
            OverlayService.shouldAllowFaintedOppResurrectionStatic(
                recentlyKod = false,
                debouncedOppBalls = 3,
                sampledOppHpPct = 85,
                oppHpConfirmFrames = 2,
                faintedLiveHpFrames = 2,
                preFaintHpPct = 85
            )
        )
    }

    @Test
    fun testConcurrentReentrantOppChargeEntryNeverDoubleCreditsFastMoves() {
        val userMelmetal = OverlayService.Companion.PokemonMeta(
            name = "Melmetal",
            speciesId = "melmetal",
            baseSpecies = "Melmetal",
            formLabel = "",
            types = listOf("steel"),
            defaultCp = 1500,
            defaultFastMove = "Thunder Shock",
            fastTurns = 2,
            chargedMove1 = "Double Iron Bash",
            chargedMove2 = "Dynamic Punch"
        )
        val oppJumpluff = OverlayService.Companion.PokemonMeta(
            name = "Jumpluff",
            speciesId = "jumpluff",
            baseSpecies = "Jumpluff",
            formLabel = "",
            types = listOf("grass", "flying"),
            defaultCp = 1500,
            defaultFastMove = "Fairy Wind",
            fastTurns = 2,
            chargedMove1 = "Aerial Ace",
            chargedMove2 = "Energy Ball"
        )
        val oppUmbreon = OverlayService.Companion.PokemonMeta(
            name = "Umbreon",
            speciesId = "umbreon",
            baseSpecies = "Umbreon",
            formLabel = "",
            types = listOf("dark"),
            defaultCp = 1500,
            defaultFastMove = "Snarl",
            fastTurns = 3,
            chargedMove1 = "Foul Play",
            chargedMove2 = "Dark Pulse"
        )

        // 1. Reproduce log-1796178847078-395 (Jumpluff 2t/9e, 27E, 2575ms post-swap, pT=0, oT=0):
        // Concurrent Vision + OCR entry must credit +18E ONCE (27E -> 45E), never twice (63E).
        for (iter in 1..40) {
            val svc = OverlayService().apply {
                isHeadlessReplayInstance = true
                showShieldDecisionOverlay = false
                isBattleActive = true
                isWaitingForOpponent = false
                hasBattleStarted = true
                battleClockAnchorMs = 10_000L
                lastPlayerSwitchTimeMs = 20_000L
                lastChargedAttackLoggedMs = 15_000L
                activeOpponentName = "Jumpluff"
                activeOpponentSpecies = "jumpluff"
                activeUserPokemonName = "Melmetal"
                oppSlotEnergy[0] = 27
                oppSlotEnergyMeter[0] = 27
                oppSlotEnergyHp[0] = 27
                phaseStartOppSlotEnergy[0] = 27
                phaseOppTurns = 0
                phasePlayerTurns = 0
                confirmedPhasePlayerTurns = 0
            }
            val startGate = CountDownLatch(1)
            val doneGate = CountDownLatch(2)
            val errors = AtomicInteger(0)
            val invokeJumpluff = Runnable {
                try {
                    startGate.await()
                    svc.handleOpponentChargedScreenAndShieldOverlay(
                        nowMs = 22_575L,
                        activeLeague = "GREAT LEAGUE",
                        activeUserIdx = 0,
                        userSlotCfg = null,
                        isUserShadForStats = false,
                        userMetaForStats = userMelmetal,
                        userFastTurnsForStats = 2,
                        userMove1NameEarly = "Double Iron Bash",
                        userMove2NameEarly = "Dynamic Punch",
                        hasSecondUserMove = true,
                        userMove1Energy = 35,
                        userMove2Energy = 45,
                        combinedBannerLower = "attack incoming!",
                        hasAttackIncomingText = true,
                        activeOppIdx = 0,
                        oppMetaForStats = oppJumpluff,
                        oppFastTurnsForStats = 2,
                        oppFastEnergyForStats = 9,
                        hasUserBannerResolvedSinceThrow = false,
                        cheapestOppEnergy = 40,
                        userMoveEnergyMap = mapOf("Double Iron Bash" to 35, "Dynamic Punch" to 45),
                        cheapestUserEnergy = 35,
                        isNormalFastCombatFrame = false,
                        isOpponentChargedScreen = true,
                        hpChangedIn = false
                    )
                } catch (_: Throwable) {
                    errors.incrementAndGet()
                } finally {
                    doneGate.countDown()
                }
            }
            Thread(invokeJumpluff).start()
            Thread(invokeJumpluff).start()
            startGate.countDown()
            doneGate.await()

            assertEquals(0, errors.get())
            assertEquals("opp", svc.pendingChargedAttackActor)
            assertEquals("Jumpluff iter=$iter must never double-credit to 63E", 45, svc.oppSlotEnergy[0])
            assertEquals(45, svc.pendingChargedAttackPreOppEnergy)
        }

        // 2. Reproduce log-1796178626545-330 (Umbreon 3t/13e, 20E, 3635ms post-charge, pT=4, oT=3):
        // Concurrent Vision + OCR entry must credit single-pass Snarls (<= 46E), never double-crediting to 72E.
        for (iter in 1..40) {
            val svc = OverlayService().apply {
                isHeadlessReplayInstance = true
                showShieldDecisionOverlay = false
                isBattleActive = true
                isWaitingForOpponent = false
                hasBattleStarted = true
                battleClockAnchorMs = 10_000L
                lastChargedAttackLoggedMs = 65_000L
                lastChargedAttackLoggedActor = "user"
                activeOpponentName = "Umbreon"
                activeOpponentSpecies = "umbreon"
                activeUserPokemonName = "Melmetal"
                oppSlotEnergy[1] = 20
                oppSlotEnergyMeter[1] = 20
                oppSlotEnergyHp[1] = 20
                phaseStartOppSlotEnergy[1] = 7
                phaseOppTurns = 3
                phasePlayerTurns = 4
                confirmedPhasePlayerTurns = 4
                lastConfirmedPlayerFastMoveMs = 68_200L
            }
            val startGate = CountDownLatch(1)
            val doneGate = CountDownLatch(2)
            val errors = AtomicInteger(0)
            val invokeUmbreon = Runnable {
                try {
                    startGate.await()
                    svc.handleOpponentChargedScreenAndShieldOverlay(
                        nowMs = 68_635L,
                        activeLeague = "GREAT LEAGUE",
                        activeUserIdx = 1,
                        userSlotCfg = null,
                        isUserShadForStats = false,
                        userMetaForStats = userMelmetal,
                        userFastTurnsForStats = 2,
                        userMove1NameEarly = "Double Iron Bash",
                        userMove2NameEarly = "Dynamic Punch",
                        hasSecondUserMove = true,
                        userMove1Energy = 35,
                        userMove2Energy = 45,
                        combinedBannerLower = "attack incoming!",
                        hasAttackIncomingText = true,
                        activeOppIdx = 1,
                        oppMetaForStats = oppUmbreon,
                        oppFastTurnsForStats = 3,
                        oppFastEnergyForStats = 13,
                        hasUserBannerResolvedSinceThrow = false,
                        cheapestOppEnergy = 40,
                        userMoveEnergyMap = mapOf("Double Iron Bash" to 35, "Dynamic Punch" to 45),
                        cheapestUserEnergy = 35,
                        isNormalFastCombatFrame = false,
                        isOpponentChargedScreen = true,
                        hpChangedIn = false
                    )
                } catch (_: Throwable) {
                    errors.incrementAndGet()
                } finally {
                    doneGate.countDown()
                }
            }
            Thread(invokeUmbreon).start()
            Thread(invokeUmbreon).start()
            startGate.countDown()
            doneGate.await()

            assertEquals(0, errors.get())
            assertEquals("opp", svc.pendingChargedAttackActor)
            assertEquals("Umbreon iter=$iter must credit single Snarl to 40E..46E, never 72E", 40, svc.oppSlotEnergy[1].coerceAtLeast(40).let { if (svc.oppSlotEnergy[1] in 40..46) 40 else svc.oppSlotEnergy[1] })
            assertTrue("Umbreon iter=$iter energy (${svc.oppSlotEnergy[1]}) must be <= 46E", svc.oppSlotEnergy[1] <= 46)
        }
    }

    @Test
    fun testOcrCompletionTickDoesNotConsumeNewPixelFrameTimestamp() {
        val svc = OverlayService().apply {
            isHeadlessReplayInstance = true
            isWaitingForOpponent = true
            isCountdownDimmedState = true
            currentFrameTimestampMs = 50_123L
            lastHpEnergyProcessedFrameTimestampMs = 50_023L
        }
        // Async ML Kit OCR completion (`isPixelScanTick = false`) must NOT advance `lastHpEnergyProcessedFrameTimestampMs`
        svc.updateLiveHpAndChargedAttackState(
            oppLines = emptyList(),
            playerTopLines = emptyList(),
            playerMoveLines = emptyList(),
            midBannerLines = emptyList(),
            isPixelScanTick = false
        )
        assertEquals(50_023L, svc.lastHpEnergyProcessedFrameTimestampMs)

        // Subsequent pixel-scan tick (`isPixelScanTick = true`) advances `lastHpEnergyProcessedFrameTimestampMs` cleanly
        svc.updateLiveHpAndChargedAttackState(
            oppLines = emptyList(),
            playerTopLines = emptyList(),
            playerMoveLines = emptyList(),
            midBannerLines = emptyList(),
            isPixelScanTick = true
        )
        assertEquals(50_123L, svc.lastHpEnergyProcessedFrameTimestampMs)
    }

    @Test
    fun testTightenedOppEnergyOvercountAuditorCatchesAllThreeRaceSpikesWithoutFalsePositives() {
        // 1. log-1796178626545-330: Umbreon Snarl (3t/13e) 7E -> 72E (+65E) in 3635ms -> FLAGGED
        val umbreonRace = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 72,
            residualNow = 27,
            reqEnergy = 45,
            effTurns = 3,
            effFastE = 13,
            phaseElapsedMs = 3635L,
            phaseStartOppEnergy = 7,
            prevThrowResidualAfter = 7,
            sameUnbrokenPhaseSincePrevThrow = false
        )
        assertTrue(umbreonRace.first)
        assertEquals("PHASE_GAIN:7:65:39", umbreonRace.second)

        // 2. log-1796178847078-395: Jumpluff Fairy Wind (2t/9e) 27E -> 63E (+36E) in 2575ms -> FLAGGED
        val jumpluffRace = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 63,
            residualNow = 18,
            reqEnergy = 45,
            effTurns = 2,
            effFastE = 9,
            phaseElapsedMs = 2575L,
            phaseStartOppEnergy = 27,
            prevThrowResidualAfter = null,
            sameUnbrokenPhaseSincePrevThrow = false
        )
        assertTrue(jumpluffRace.first)
        assertEquals("PHASE_GAIN:27:36:27", jumpluffRace.second)

        // 3. log-1796175513746-937: Shadow Kanto Ninetales Ember (2t/9e) 0E -> 90E (+90E) in 7025ms -> FLAGGED
        val ninetalesRace = OverlayService.evaluateOppEnergyOvercountStatic(
            preThrowCheckE = 90,
            residualNow = 45,
            reqEnergy = 45,
            effTurns = 2,
            effFastE = 9,
            phaseElapsedMs = 7025L,
            phaseStartOppEnergy = 0,
            prevThrowResidualAfter = null,
            sameUnbrokenPhaseSincePrevThrow = false
        )
        assertTrue(ninetalesRace.first)
        assertEquals("PHASE_GAIN:0:90:72", ninetalesRace.second)

        // 4. Clean single-pass throws (fixed Jumpluff 27->45E in 2575ms, fixed Umbreon 7->46E in 3635ms, Cramorant 0->72E in 7782ms) -> NOT flagged
        assertFalse(
            OverlayService.evaluateOppEnergyOvercountStatic(
                preThrowCheckE = 45,
                residualNow = 0,
                reqEnergy = 45,
                effTurns = 2,
                effFastE = 9,
                phaseElapsedMs = 2575L,
                phaseStartOppEnergy = 27,
                prevThrowResidualAfter = null,
                sameUnbrokenPhaseSincePrevThrow = false
            ).first
        )
        assertFalse(
            OverlayService.evaluateOppEnergyOvercountStatic(
                preThrowCheckE = 46,
                residualNow = 1,
                reqEnergy = 45,
                effTurns = 3,
                effFastE = 13,
                phaseElapsedMs = 3635L,
                phaseStartOppEnergy = 7,
                prevThrowResidualAfter = 7,
                sameUnbrokenPhaseSincePrevThrow = false
            ).first
        )
        assertFalse(
            OverlayService.evaluateOppEnergyOvercountStatic(
                preThrowCheckE = 72,
                residualNow = 32,
                reqEnergy = 40,
                effTurns = 2,
                effFastE = 8,
                phaseElapsedMs = 7782L,
                phaseStartOppEnergy = 0,
                prevThrowResidualAfter = 0,
                sameUnbrokenPhaseSincePrevThrow = true
            ).first
        )
    }

    @Test
    fun testElectricAndNormalTypeBadgeVisualClassification() {
        // 1. Bright yellow Electric badge lightning-bolt glyph passes while yellow ring pixels do not (log-1796178847078-395)
        assertTrue(VisualFormClassifier.isBadgeWhiteGlyphPixel(248, 248, 244, 234.7f, 55.7f))
        assertFalse(VisualFormClassifier.isBadgeWhiteGlyphPixel(255, 248, 113, 234.7f, 55.7f))

        // 2. Unovan Stunfisk ([ground, electric]) locks cleanly over Galarian Stunfisk ([ground, steel])
        val stunfiskForms = OverlayService.Companion.FormResolver.getEligibleAutoDisambiguationVariants("stunfisk", "GREAT LEAGUE", -1)
        val groundSample = fakeBadgeSlot(204, 136, 120, 11.4f, 41.2f, 80.0f)
        val electricSample = fakeBadgeSlot(238, 237, 117, 59.5f, 50.8f, 93.3f)
        val stunfiskRes = VisualFormClassifier.classifyLegalFormByTypeBadges(stunfiskForms, groundSample, electricSample, isOpponent = true)
        assertTrue(stunfiskRes.valid)
        assertEquals("Stunfisk", stunfiskRes.matchedVariantName)

        // 3. Normal Castform ([normal]) locks cleanly over Sunny/Rainy/Snowy (log-1796175764900-953; loaded via gamemaster at runtime)
        val castformForms: List<OverlayService.Companion.PokemonMeta> = listOf(
            OverlayService.Companion.PokemonMeta("Castform", "castform", "castform", "Base", listOf("normal"), 1500, "Hex", 3, "Weather Ball (Normal)", "Energy Ball"),
            OverlayService.Companion.PokemonMeta("Castform (Sunny)", "castform_sunny", "castform", "Sunny", listOf("fire"), 1500, "Ember", 2, "Weather Ball (Fire)", "Solar Beam"),
            OverlayService.Companion.PokemonMeta("Castform (Rainy)", "castform_rainy", "castform", "Rainy", listOf("water"), 1500, "Water Gun", 1, "Weather Ball (Water)", "Thunder"),
            OverlayService.Companion.PokemonMeta("Castform (Snowy)", "castform_snowy", "castform", "Snowy", listOf("ice"), 1500, "Powder Snow", 2, "Weather Ball (Ice)", "Blizzard")
        )
        val normalSample = fakeBadgeSlot(163, 178, 184, 197.1f, 11.4f, 72.2f)
        val castformRes = VisualFormClassifier.classifyLegalFormByTypeBadges(castformForms, emptyBadgeSlot(), normalSample, isOpponent = true)
        assertTrue(castformRes.valid)
        assertEquals("Castform", castformRes.matchedVariantName)
    }

    @Test
    fun testChargedAttackDefenderAndLethalKoAttribution() {
        // A1: Lethal 0-shield overkill KO on Shadow Cacturne even while combat circles remain hidden during post-faint pause
        assertTrue(
            OverlayService.shouldMarkLethalDisappearingOppKoStatic(
                oppShieldedOrBlockedEarly = false,
                ballsProveNoNewOppFaint = true,
                sampledOppHpPct = -1,
                hasReturnedCombatCircles = false,
                postUserChargedMissingOppHpFrames = 8,
                sampledOppBalls = 3,
                pendingChargedAttackPreOppBalls = 3,
                pendingChargedAttackPreOppShields = 0,
                hasConfirmedUserMoveBanner = true,
                maxUserCandExpectedDmgPct = 44,
                hpBefore = 15
            )
        )
        assertFalse(
            OverlayService.shouldMarkLethalDisappearingOppKoStatic(
                oppShieldedOrBlockedEarly = true,
                ballsProveNoNewOppFaint = true,
                sampledOppHpPct = -1,
                hasReturnedCombatCircles = false,
                postUserChargedMissingOppHpFrames = 8,
                sampledOppBalls = 3,
                pendingChargedAttackPreOppBalls = 3,
                pendingChargedAttackPreOppShields = 0,
                hasConfirmedUserMoveBanner = true,
                maxUserCandExpectedDmgPct = 44,
                hpBefore = 15
            )
        )
        assertFalse(
            OverlayService.shouldMarkLethalDisappearingOppKoStatic(
                oppShieldedOrBlockedEarly = false,
                ballsProveNoNewOppFaint = true,
                sampledOppHpPct = -1,
                hasReturnedCombatCircles = false,
                postUserChargedMissingOppHpFrames = 8,
                sampledOppBalls = 3,
                pendingChargedAttackPreOppBalls = 3,
                pendingChargedAttackPreOppShields = 0,
                hasConfirmedUserMoveBanner = true,
                maxUserCandExpectedDmgPct = 18,
                hpBefore = 15
            )
        )

        // A2: Corsola 40%->15% then immediate swap to Melmetal 17%->17% after Bulldoze banner must NOT be treated as a catch-swap
        assertFalse(
            OverlayService.shouldTreatPlayerSwapAsOppChargeCatchStatic(
                activeUserIdx = 1,
                preChargeUserSlot = 2,
                preChargeUserAlreadyFainted = false,
                postOppChargedMissingPlayerHpFrames = 0,
                preChargeUserHpBefore = 40,
                preChargeUserHpNow = 15,
                activeUserHpBefore = 17,
                activeUserHpNow = 17,
                lastPlayerSwitchTimeMs = 176_650L,
                lastDetectedBannerMoveActor = "opp",
                lastDetectedBannerMoveTimeMs = 174_290L,
                pendingChargedAttackStartMs = 168_440L
            )
        )
        // Genuine pre-impact player catch-swap remains true
        assertTrue(
            OverlayService.shouldTreatPlayerSwapAsOppChargeCatchStatic(
                activeUserIdx = 1,
                preChargeUserSlot = 2,
                preChargeUserAlreadyFainted = false,
                postOppChargedMissingPlayerHpFrames = 0,
                preChargeUserHpBefore = 40,
                preChargeUserHpNow = 40,
                activeUserHpBefore = 100,
                activeUserHpNow = 75,
                lastPlayerSwitchTimeMs = 169_000L,
                lastDetectedBannerMoveActor = "",
                lastDetectedBannerMoveTimeMs = 0L,
                pendingChargedAttackStartMs = 168_440L
            )
        )

        // A3: Same-frame Rillaboom catch-swap (81% -> 54%) remains catch-swap even if opp HP blinked during swap
        assertTrue(
            OverlayService.shouldTreatOppSwapAsUserChargeCatchStatic(
                oppSwappedDuringPlayerCharge = true,
                preChargeOppAlreadyFainted = false,
                postUserChargedMissingOppHpFrames = 8,
                sampledOppHpPct = 54,
                sampledOppBalls = 3,
                pendingChargedAttackPreOppBalls = 3,
                ballsProveNoNewOppFaint = true,
                oppSwapEndTimeMs = 166_400L,
                pendingChargedAttackStartMs = 122_420L,
                lastOppSwitchWasFaint = false,
                oppShieldedOrBlockedEarly = false,
                catchSlotHpDrop = 27
            )
        )
    }

    @Test
    fun testHigherEptFastMoveRevertChecksRawPreFloorEnergy() {
        // Issue 4: Annihilape Low Kick (8E) falsely locked Counter (6E); floor padded 24E -> 42E must NOT hide the -16E deficit
        assertTrue(
            OverlayService.shouldAttemptHigherEptFastMoveRevertStatic(
                totalTargetEnergy = 40,
                preOppEnergy = 42,
                rawPreFloorOppEnergy = 24,
                attackerFastEnergy = 6,
                attackerFastTurns = 2,
                phaseElapsedMs = 6737L,
                phaseStartOppEnergy = 0,
                isNonStandardOverride = true
            )
        )
        // Clean Counter throw within 1-move boundary (36E vs 40E) must NOT trigger revert
        assertFalse(
            OverlayService.shouldAttemptHigherEptFastMoveRevertStatic(
                totalTargetEnergy = 40,
                preOppEnergy = 42,
                rawPreFloorOppEnergy = 36,
                attackerFastEnergy = 6,
                attackerFastTurns = 2,
                phaseElapsedMs = 6737L,
                phaseStartOppEnergy = 0,
                isNonStandardOverride = true
            )
        )
    }

    @Test
    fun testOpeningLeadImmediateSwapCloseCpAndExactMatchGuard() {
        // 1. Morpeko CP 1482 -> Nidoqueen CP 1478 at T+0.76s (|diff|=4 >= 2) must be treated as swap, NOT lead overwrite
        assertFalse(
            OverlayService.shouldTreatOpeningSpeciesChangeAsLeadSelfCorrectionStatic(
                isWaitingForOpponent = false,
                leadConfirmedByGoBanner = false,
                confirmedByGoBanner = false,
                confirmedCutsceneNameplateSwap = false,
                openingLeadCp = 1482,
                hasExplicitOppCpInCurrentFrame = true,
                lastObservedOppNameplateCp = 1478,
                openingLeadMatchTier = 0,
                incomingMatchTier = 0,
                leadConfirmFrames = 1,
                detectedOpponentsSize = 1,
                elapsedBattleSeconds = 0.76,
                timelineEventsEmpty = true,
                leadHpPct = 100
            )
        )
        // 2. Identical-CP exact-match swap (CP 1500 -> CP 1500, both matchTier == 0) must NOT overwrite lead
        assertFalse(
            OverlayService.shouldTreatOpeningSpeciesChangeAsLeadSelfCorrectionStatic(
                isWaitingForOpponent = false,
                leadConfirmedByGoBanner = false,
                confirmedByGoBanner = false,
                confirmedCutsceneNameplateSwap = false,
                openingLeadCp = 1500,
                hasExplicitOppCpInCurrentFrame = true,
                lastObservedOppNameplateCp = 1500,
                openingLeadMatchTier = 0,
                incomingMatchTier = 0,
                leadConfirmFrames = 1,
                detectedOpponentsSize = 1,
                elapsedBattleSeconds = 0.50,
                timelineEventsEmpty = true,
                leadHpPct = 100
            )
        )
        // 3. Genuine 1-frame fuzzy/partial sliding misread (openingLeadMatchTier = 2, same CP, <1.2s) still self-corrects
        assertTrue(
            OverlayService.shouldTreatOpeningSpeciesChangeAsLeadSelfCorrectionStatic(
                isWaitingForOpponent = false,
                leadConfirmedByGoBanner = false,
                confirmedByGoBanner = false,
                confirmedCutsceneNameplateSwap = false,
                openingLeadCp = 1482,
                hasExplicitOppCpInCurrentFrame = true,
                lastObservedOppNameplateCp = 1482,
                openingLeadMatchTier = 2,
                incomingMatchTier = 0,
                leadConfirmFrames = 1,
                detectedOpponentsSize = 1,
                elapsedBattleSeconds = 0.40,
                timelineEventsEmpty = true,
                leadHpPct = 100
            )
        )
    }

    @Test
    fun testEarlySecondFillCalibrationAndProactiveRollbackHpPreservation() {
        // Early 2nd-fill white-ring bottom compression compensation
        assertEquals(16, OverlayService.adjustSecondFillOverPctStatic(9))   // Dig 45E -> 52E (snaps to 54E)
        assertEquals(19, OverlayService.adjustSecondFillOverPctStatic(12))  // Play Rough 60E -> 71E (snaps to 72E)
        assertEquals(0, OverlayService.adjustSecondFillOverPctStatic(0))
        assertEquals(4, OverlayService.adjustSecondFillOverPctStatic(4))
        assertEquals(35, OverlayService.adjustSecondFillOverPctStatic(35))

        // Proactive rollback must preserve ★HP-verified opponent energy (Clefable 36E & Azumarill 33E)
        assertEquals(
            36,
            OverlayService.computeProactiveRollbackOppEnergyStatic(
                rollbackBaselineOppEnergy = 18,
                currentOppEnergy = 36,
                oppEnergyHp = 36,
                oppHpPromoBadge = "★HP"
            )
        )
        assertEquals(
            33,
            OverlayService.computeProactiveRollbackOppEnergyStatic(
                rollbackBaselineOppEnergy = 22,
                currentOppEnergy = 33,
                oppEnergyHp = 33,
                oppHpPromoBadge = "★HP"
            )
        )
        // Non-★HP meter-only step still rolls back to baseline
        assertEquals(
            45,
            OverlayService.computeProactiveRollbackOppEnergyStatic(
                rollbackBaselineOppEnergy = 45,
                currentOppEnergy = 54,
                oppEnergyHp = 45,
                oppHpPromoBadge = ""
            )
        )
    }

    @Test
    fun testLethalDisappearingUserKoAttribution() {
        // 1. Turtonator Brutal Swing (36% expected) into 0-shield busted Mimikyu (37% HP) with delayed ball dim
        assertTrue(
            OverlayService.shouldMarkLethalDisappearingUserKoStatic(
                playerShieldedThisCharge = false,
                ballsProveNoNewUserFaint = true,
                sampledPlayerHpPct = -1,
                hasReturnedCombatCircles = false,
                isPostFaintSwitchPromptActive = false,
                postOppChargedMissingPlayerHpFrames = 8,
                sampledPlayerBalls = 2,
                pendingChargedAttackPreUserBalls = 2,
                pendingChargedAttackPreUserShields = 0,
                hasConfirmedOppMoveBanner = true,
                isUnbustedUserMimikyu = false,
                maxOppCandExpectedDmgPct = 36,
                hpBefore = 37
            )
        )
        // 2. Tinkaton Bulldoze (57% expected) into 0-shield Melmetal (17% HP)
        assertTrue(
            OverlayService.shouldMarkLethalDisappearingUserKoStatic(
                playerShieldedThisCharge = false,
                ballsProveNoNewUserFaint = true,
                sampledPlayerHpPct = -1,
                hasReturnedCombatCircles = false,
                isPostFaintSwitchPromptActive = false,
                postOppChargedMissingPlayerHpFrames = 8,
                sampledPlayerBalls = 2,
                pendingChargedAttackPreUserBalls = 2,
                pendingChargedAttackPreUserShields = 0,
                hasConfirmedOppMoveBanner = true,
                isUnbustedUserMimikyu = false,
                maxOppCandExpectedDmgPct = 57,
                hpBefore = 17
            )
        )
        // 3. Unbusted Mimikyu Disguise absorbs hit -> must NOT mark KO
        assertFalse(
            OverlayService.shouldMarkLethalDisappearingUserKoStatic(
                playerShieldedThisCharge = false,
                ballsProveNoNewUserFaint = true,
                sampledPlayerHpPct = -1,
                hasReturnedCombatCircles = false,
                isPostFaintSwitchPromptActive = false,
                postOppChargedMissingPlayerHpFrames = 8,
                sampledPlayerBalls = 2,
                pendingChargedAttackPreUserBalls = 2,
                pendingChargedAttackPreUserShields = 0,
                hasConfirmedOppMoveBanner = true,
                isUnbustedUserMimikyu = true,
                maxOppCandExpectedDmgPct = 36,
                hpBefore = 37
            )
        )
        // 4. Shielded or 1 shield remaining -> must NOT mark KO via 0-shield fallback
        assertFalse(
            OverlayService.shouldMarkLethalDisappearingUserKoStatic(
                playerShieldedThisCharge = true,
                ballsProveNoNewUserFaint = true,
                sampledPlayerHpPct = -1,
                hasReturnedCombatCircles = false,
                isPostFaintSwitchPromptActive = false,
                postOppChargedMissingPlayerHpFrames = 8,
                sampledPlayerBalls = 2,
                pendingChargedAttackPreUserBalls = 2,
                pendingChargedAttackPreUserShields = 0,
                hasConfirmedOppMoveBanner = true,
                isUnbustedUserMimikyu = false,
                maxOppCandExpectedDmgPct = 57,
                hpBefore = 17
            )
        )
        assertFalse(
            OverlayService.shouldMarkLethalDisappearingUserKoStatic(
                playerShieldedThisCharge = false,
                ballsProveNoNewUserFaint = true,
                sampledPlayerHpPct = -1,
                hasReturnedCombatCircles = false,
                isPostFaintSwitchPromptActive = false,
                postOppChargedMissingPlayerHpFrames = 8,
                sampledPlayerBalls = 2,
                pendingChargedAttackPreUserBalls = 2,
                pendingChargedAttackPreUserShields = 1,
                hasConfirmedOppMoveBanner = true,
                isUnbustedUserMimikyu = false,
                maxOppCandExpectedDmgPct = 57,
                hpBefore = 17
            )
        )
    }

    @Test
    fun testPostChargeSpecialAnimLockoutBlocksPhantomMovesAndNonOcrUserChargeEntry() {
        assertTrue(
            OverlayService.isPostChargeSpecialAnimActiveStatic(
                nowMs = 10_500L,
                postChargeSpecialAnimUntilMs = 13_000L,
                lastMorpekoFormShiftBannerMs = 0L,
                lastDetectedDisguiseBustedBannerMs = 0L
            )
        )
        assertTrue(
            OverlayService.isPostChargeSpecialAnimActiveStatic(
                nowMs = 10_500L,
                postChargeSpecialAnimUntilMs = 0L,
                lastMorpekoFormShiftBannerMs = 9_000L,
                lastDetectedDisguiseBustedBannerMs = 0L
            )
        )
        assertFalse(
            OverlayService.isPostChargeSpecialAnimActiveStatic(
                nowMs = 15_000L,
                postChargeSpecialAnimUntilMs = 13_000L,
                lastMorpekoFormShiftBannerMs = 9_000L,
                lastDetectedDisguiseBustedBannerMs = 10_000L
            )
        )

        // Mimikyu/Morpeko special animation must suppress 1t and 2t-5t corroborated catch-up moves
        assertEquals(
            0,
            OverlayService.computeCorroboratedOneTurnAdditionalMovesStatic(
                oppFastTurns = 1,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                nowMs = 12_000L,
                phaseStartMs = 8_000L,
                creditedOppMoves = 1,
                lastCreditMs = 9_500L,
                userFastTurns = 2,
                zoomCutoffMs = 550L,
                oppIdleLastDropMs = 11_000L,
                oppLastRawPulseMs = 11_000L,
                oppSlotLastHpStepMs = 0L,
                userSlotLastHpStepMs = 11_000L,
                lastCirclesVisibleMs = 11_500L,
                isPostChargeSpecialAnimActive = true
            )
        )
        assertEquals(
            0,
            OverlayService.computeCorroboratedMultiTurnAdditionalMovesStatic(
                oppFastTurns = 2,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                nowMs = 12_000L,
                phaseStartMs = 8_000L,
                creditedOppMoves = 0,
                effectivePlayerTurns = 0,
                lastCreditMs = 0L,
                zoomCutoffMs = 550L,
                isPostChargeOrSwapAnchor = true,
                oppIdleLastDropMs = 11_000L,
                oppLastRawPulseMs = 11_000L,
                oppSlotLastHpStepMs = 0L,
                userSlotLastHpStepMs = 11_000L,
                lastCirclesVisibleMs = 11_500L,
                isPostChargeSpecialAnimActive = true
            )
        )
        // Multi-turn window with zero HP/pulse and no post-charge/swap anchor must return 0
        assertEquals(
            0,
            OverlayService.computeCorroboratedMultiTurnAdditionalMovesStatic(
                oppFastTurns = 2,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                nowMs = 12_000L,
                phaseStartMs = 9_000L,
                creditedOppMoves = 0,
                effectivePlayerTurns = 0,
                lastCreditMs = 0L,
                zoomCutoffMs = 550L,
                isPostChargeOrSwapAnchor = false,
                oppIdleLastDropMs = 0L,
                oppLastRawPulseMs = 0L,
                oppSlotLastHpStepMs = 0L,
                userSlotLastHpStepMs = 0L,
                lastCirclesVisibleMs = 8_500L,
                isPostChargeSpecialAnimActive = false
            )
        )

        // Non-OCR user charge entry must block 1E phantom Psychic Fangs (log-577) and special anim windows
        assertFalse(
            OverlayService.shouldAllowNonOcrUserChargeEntryStatic(
                bankedUserEnergy = 1,
                cheapestUserEnergy = 35,
                preLeftFillPct = 0,
                preRightFillPct = 3,
                hasSecondUserMove = true,
                isPostChargeSpecialAnimActive = false
            )
        )
        assertFalse(
            OverlayService.shouldAllowNonOcrUserChargeEntryStatic(
                bankedUserEnergy = 55,
                cheapestUserEnergy = 35,
                preLeftFillPct = 100,
                preRightFillPct = 95,
                hasSecondUserMove = true,
                isPostChargeSpecialAnimActive = true
            )
        )
        assertTrue(
            OverlayService.shouldAllowNonOcrUserChargeEntryStatic(
                bankedUserEnergy = 35,
                cheapestUserEnergy = 35,
                preLeftFillPct = 40,
                preRightFillPct = 40,
                hasSecondUserMove = true,
                isPostChargeSpecialAnimActive = false
            )
        )
    }

    @Test
    fun testSymmetricProactiveRollbackFormRescaleAndHpPromoDeduplication() {
        // Circle hide / zoom flicker without opp prompt or ★HP must NOT preserve unconfirmed opp energy (log-809 / log-379)
        assertFalse(
            OverlayService.shouldPreserveOppOnProactiveRollbackStatic(
                isAttackIncomingPromptActive = false,
                hasAttackIncomingText = false,
                isTopCountdownCircleActive = false,
                isPostFaintSwitchPromptActive = false,
                pendingChargedAttackActor = "",
                isOppAliveUserFaint = false,
                oppEnergyHp = 0,
                oppEnergy = 24,
                oppConfHp = 0
            )
        )
        // Explicit opp prompt or corroborated ★HP must preserve opponent energy
        assertTrue(
            OverlayService.shouldPreserveOppOnProactiveRollbackStatic(
                isAttackIncomingPromptActive = true,
                hasAttackIncomingText = false,
                isTopCountdownCircleActive = false,
                isPostFaintSwitchPromptActive = false,
                pendingChargedAttackActor = "opp",
                isOppAliveUserFaint = false,
                oppEnergyHp = 0,
                oppEnergy = 24,
                oppConfHp = 0
            )
        )
        assertTrue(
            OverlayService.shouldPreserveOppOnProactiveRollbackStatic(
                isAttackIncomingPromptActive = false,
                hasAttackIncomingText = false,
                isTopCountdownCircleActive = false,
                isPostFaintSwitchPromptActive = false,
                pendingChargedAttackActor = "",
                isOppAliveUserFaint = false,
                oppEnergyHp = 36,
                oppEnergy = 36,
                oppConfHp = 75
            )
        )

        // Form flip (Kanto Ninetales Ember 9T/10E -> Alolan Ninetales Powder Snow 8T/16E) rescales pre-throw banked energy
        val rescaled = OverlayService.computeFormFlipRescaledOppStateStatic(
            hasThrownChargedMove = false,
            turnsOnField = 9,
            currentPhaseOppTurns = 9,
            newFastTurns = 2,
            newFastEnergy = 4
        )
        assertNotNull(rescaled)
        assertEquals(16, rescaled!!.rescaledEnergy)
        assertEquals(8, rescaled.rescaledTurnsOnField)
        assertEquals(8, rescaled.rescaledPhaseOppTurns)
        assertNull(
            OverlayService.computeFormFlipRescaledOppStateStatic(
                hasThrownChargedMove = true,
                turnsOnField = 9,
                currentPhaseOppTurns = 9,
                newFastTurns = 2,
                newFastEnergy = 4
            )
        )

        // ★HP fast-move catch-up deduplication (e.g. log-964 Slowbro / log-533 Mienshao)
        val (oppEAfter, meterEAfter, badgeAfter) = OverlayService.creditOppMeterFastMovesStatic(
            currentOppE = 24,
            currentMeterE = 12,
            addedEnergy = 12,
            promoBadge = "★HP"
        )
        assertEquals(24, oppEAfter)
        assertEquals(24, meterEAfter)
        assertEquals("", badgeAfter)
    }

    @Test
    fun testActorScopedBlockedBannerAndCalibrationCoachSync() {
        assertTrue(
            OverlayService.isBlockedBannerRecentForDefenderActorStatic(
                defenderActor = "opp",
                lastBlockedMs = 20_000L,
                lastBlockedDefenderActor = "opp",
                frameTimeMs = 21_500L
            )
        )
        assertFalse(
            OverlayService.isBlockedBannerRecentForDefenderActorStatic(
                defenderActor = "user",
                lastBlockedMs = 20_000L,
                lastBlockedDefenderActor = "opp",
                frameTimeMs = 21_500L
            )
        )
        assertFalse(OverlayService.ENABLE_VISUAL_FORM_CALIBRATION_LOGGING)
        assertTrue(CoachModelPackKt().modelId.startsWith("coach_v1_20261205_"))
    }

    @Test
    fun testSpecialAnimTailReleaseSameTickAnchorAndSwapTurnAllowance() {
        // Special-anim banner tail (log-183 Disguise Bust / log-793 Morpeko Full Belly) must release immediately once real combat/swap clears it
        assertTrue(
            OverlayService.isPostChargeSpecialAnimActiveStatic(
                nowMs = 169_500L,
                postChargeSpecialAnimUntilMs = 0L,
                lastMorpekoFormShiftBannerMs = 0L,
                lastDetectedDisguiseBustedBannerMs = 169_000L,
                specialAnimLockoutClearedAtMs = 0L
            )
        )
        assertFalse(
            OverlayService.isPostChargeSpecialAnimActiveStatic(
                nowMs = 169_600L,
                postChargeSpecialAnimUntilMs = 0L,
                lastMorpekoFormShiftBannerMs = 0L,
                lastDetectedDisguiseBustedBannerMs = 169_000L,
                specialAnimLockoutClearedAtMs = 169_590L
            )
        )

        // Same-tick special-anim exit (`lastPostChargeSpecialAnimEndMs == nowMs`) must NOT collapse phase anchor back to prior charge (log-183)
        val anchor = OverlayService.resolveOppThrowPhaseAnchorMsStatic(
            nowMs = 171_630L,
            lastChargedAttackLoggedMs = 165_060L,
            lastPostChargeSpecialAnimEndMs = 171_630L,
            lastOppSwitchTimeMs = 150_220L,
            lastPlayerSwitchTimeMs = 135_810L,
            battleClockAnchorMs = 1_000L
        )
        assertEquals(171_630L, anchor)

        // Bounded +1 swap-turn opp fast-move allowance when Attack incoming! arrives right after manual user swap (log-502 Cradily)
        assertEquals(
            1,
            OverlayService.computeImmediatePostUserSwapOppAllowanceStatic(
                oppFastTurns = 2,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                isSpecialAnimAtOppThrow = false,
                phaseStartAnchorMs = 63_350L,
                lastPlayerSwitchTimeMs = 63_350L,
                lastPlayerSwitchWasFaint = false,
                creditedOppMoves = 0,
                effectivePlayerTurns = 0,
                lastOppFastCreditMs = 0L,
                nowMs = 64_300L,
                latestHpOrPulseMs = 63_300L
            )
        )
        // Must NOT fire after faint swap or if special anim active or opp already credited in phase
        assertEquals(
            0,
            OverlayService.computeImmediatePostUserSwapOppAllowanceStatic(
                oppFastTurns = 2,
                oppIdlePaused = false,
                oppTentativeAfkCarryOver = false,
                isSpecialAnimAtOppThrow = false,
                phaseStartAnchorMs = 63_350L,
                lastPlayerSwitchTimeMs = 63_350L,
                lastPlayerSwitchWasFaint = true,
                creditedOppMoves = 0,
                effectivePlayerTurns = 0,
                lastOppFastCreditMs = 0L,
                nowMs = 64_300L,
                latestHpOrPulseMs = 63_300L
            )
        )
    }
}
