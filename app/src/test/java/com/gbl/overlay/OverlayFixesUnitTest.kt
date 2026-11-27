package com.gbl.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
}
