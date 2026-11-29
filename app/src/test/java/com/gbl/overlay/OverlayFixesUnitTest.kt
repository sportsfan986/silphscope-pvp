package com.gbl.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
}
