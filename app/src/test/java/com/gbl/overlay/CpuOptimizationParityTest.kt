package com.gbl.overlay

import com.google.gson.Gson
import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.max
import kotlin.math.min

class CpuOptimizationParityTest {

    private fun referenceClassifyHpPixel(pixel: Int, borderLuma: Int = 255): Int {
        val r = (pixel shr 16) and 0xFF
        val g = (pixel shr 8) and 0xFF
        val b = pixel and 0xFF
        if (g >= 175 && r <= 120 && b in 105..242 && (g - r) >= 70 && g >= b - 20) return 1
        if (r >= 205 && g in 160..255 && b <= 148 && r >= g - 15 && (r - g) <= 75 && (r - b) >= 82 && (g - b) >= 62) return 2
        if (r >= 185 && g in 40..138 && b in 40..142 && (r - g) >= 68 && (r - b) >= 58 && kotlin.math.abs(g - b) <= 40) return 3
        if (borderLuma in 125..184) {
            if (g in 52..210 && r <= 95 && b in 42..205 && (g - r) >= 18 && (b - r) >= 10 && kotlin.math.abs(g - b) <= 72) return 1
            if (r in 75..215 && g in 62..200 && b <= 88 && r >= g - 14 && (r - g) <= 55 && (r - b) >= 28 && (g - b) >= 22) return 2
            if (r in 78..210 && g in 20..125 && b in 20..130 && (r - g) >= 28 && (r - b) >= 24 && kotlin.math.abs(g - b) <= 38) return 3
        }
        if (r >= 130 && g in 60..172 && b <= 68 && (r - g) >= 55 && (g - b) >= 38) return 4
        val maxCh = max(r, max(g, b))
        val minCh = min(r, min(g, b))
        val luma = (r + g + b) / 3
        if (luma in 8..172 && maxCh <= 205 && (maxCh - minCh) <= 118) return 4
        return 0
    }

    @Test
    fun testBattleDeepTraceFrameJsonMatchesGsonParity() {
        val gson = Gson()
        val frames = listOf(
            OverlayService.Companion.BattleDeepTraceFrame(),
            OverlayService.Companion.BattleDeepTraceFrame(
                frameIdx = 42,
                timestampMs = 1796000000123L,
                videoElapsedMs = 1400L,
                battleElapsedMs = 950L,
                rawUserHpPct = 87,
                committedUserHpPct = 88,
                userHpRowY = 1420,
                rawOppHpPct = 61,
                committedOppHpPct = 62,
                oppHpRowY = 610,
                leftCircleFillPct = 95,
                rightCircleFillPct = 40,
                userEnergy = 54,
                oppEnergy = 36,
                energySource = "HYBRID_METER",
                userEnergyMeter = 54,
                userEnergyHp = 52,
                userConfMeter = 96,
                userConfHp = 78,
                oppEnergyMeter = 36,
                oppEnergyHp = 40,
                oppConfMeter = 88,
                oppConfHp = 80,
                oppHpPromoTag = "[+1F HP]",
                userShields = 2,
                oppShields = 1,
                userBalls = 3,
                oppBalls = 2,
                activeUserIdx = 1,
                activeOppIdx = 0,
                activeUserSpecies = "Dialga (Origin)",
                activeOppSpecies = "Zacian (Crowned \"Sword\"\\Hero\nLine\tTab)",
                isCutsceneActive = true,
                pendingChargeActor = "opp",
                isTopCountdownActive = true,
                isIntroCountdownActive = false,
                playerSwapRemainingSec = 14,
                oppSwapRemainingSec = 5,
                ocrOppTopText = "Ho-Oh\nCP 4367",
                ocrUserTopText = "Palkia (Origin)",
                ocrMidBannerText = "Attack\u0007rose!",
                ocrBottomMovesText = "Spacial Rend / Aqua Tail",
                recommendedPhase = "SAFE_THROW",
                recommendedAction = "THROW",
                recommendedGoal = "Win CMP",
                userAtkStage = -2,
                userDefStage = 1,
                userDisguiseBusted = true,
                oppAtkStage = 2,
                oppDefStage = -1,
                oppDisguiseBusted = false,
                userSlotHpPct = listOf(88, 100, 54),
                oppSlotHpPct = listOf(62, 100, 100),
                userSlotEnergy = listOf(54, 0, 18),
                oppSlotEnergy = listOf(36, 45, 0),
                userSlotAtkStage = listOf(-2, 0, 0),
                userSlotDefStage = listOf(1, 0, -1),
                oppSlotAtkStage = listOf(2, 0, 0),
                oppSlotDefStage = listOf(-1, 0, 0),
                oppSlotConfirmedChargedMoves = listOf(listOf("Close Combat", "Play Rough"), listOf("Brave Bird"), emptyList()),
                revealedOppSpecies = listOf("Zacian (Crowned Sword)", "Ho-Oh"),
                userSlotEverOnField = listOf(true, true, false),
                oppShadowEligible = false,
                oppShadowVerified = true,
                oppShadowLocked = false,
                oppShadowSource = "3D_AURA",
                oppFormVerified = true,
                oppFormLocked = true,
                oppFormSource = "TYPE_BADGE",
                oppFormLockTier = 2,
                oppVisualBadgeTypes = listOf("fairy", "steel"),
                oppVisual3dForm = "Crowned Sword",
                oppVisual3dConf = 0.875f,
                oppVisual3dFeatures = listOf(0.125f, 0.5f, 1.0f),
                oppAuraDensity = 0.3125f,
                oppAuraFlicker = 0.0f,
                oppObservedCp = 4367,
                oppBestGuessIvs = "15/15/15",
                oppFastMoveResolved = "Metal Claw",
                oppFastMoveStatus = "confirmed_standard",
                liveMyBpDeltaHp = 12,
                liveOppBpDeltaHp = -6,
                phasePlayerTurns = 6,
                phaseOppTurns = 4
            )
        )

        val sb = StringBuilder(2048)
        for (frame in frames) {
            sb.setLength(0)
            appendBattleDeepTraceFrameJson(sb, frame)
            val customJson = sb.toString()
            val gsonJson = gson.toJson(frame)
            assertEquals(JsonParser.parseString(gsonJson), JsonParser.parseString(customJson))
            assertEquals(frame, gson.fromJson(customJson, OverlayService.Companion.BattleDeepTraceFrame::class.java))
        }

        // Verify non-finite floats serialize as finite JSON rather than NaN/Infinity tokens
        sb.setLength(0)
        appendBattleDeepTraceFrameJson(
            sb,
            OverlayService.Companion.BattleDeepTraceFrame(oppAuraDensity = Float.NaN, oppVisual3dConf = Float.POSITIVE_INFINITY)
        )
        val parsedSanitized = JsonParser.parseString(sb.toString()).asJsonObject
        assertEquals(0.0, parsedSanitized.get("oppAuraDensity").asDouble, 1e-6)
        assertEquals(0.0, parsedSanitized.get("oppVisual3dConf").asDouble, 1e-6)
    }

    @Test
    fun testResolveCaptureDimensionsShortEdgeCap() {
        // Pixel 11 Fold outer display (1080x2424) remains 1:1 at 1080p cap
        val foldHighPerf = OverlayService.resolveCaptureDimensionsStatic(1080, 2424, 420, 1080)
        assertEquals(Triple(1080, 2424, 420), foldHighPerf)

        // Fold outer on Battery Saver (960p short edge) yields even MediaCodec dimensions
        val foldSaver = OverlayService.resolveCaptureDimensionsStatic(1080, 2424, 420, 960)
        assertEquals(960, foldSaver.first)
        assertEquals(2154, foldSaver.second)
        assertTrue(foldSaver.first % 2 == 0 && foldSaver.second % 2 == 0)

        // Older QHD+ phone (1440x3120) downscales to 1080x2340 matching 1080p calibration
        val qhdPhone = OverlayService.resolveCaptureDimensionsStatic(1440, 3120, 560, 1080)
        assertEquals(Triple(1080, 2340, 420), qhdPhone)

        // 720p older budget device stays native 720x1600
        val budgetPhone = OverlayService.resolveCaptureDimensionsStatic(720, 1600, 320, 1080)
        assertEquals(Triple(720, 1600, 320), budgetPhone)

        // Cap disabled (0) preserves native dimensions
        assertEquals(
            Triple(1440, 3120, 560),
            OverlayService.resolveCaptureDimensionsStatic(1440, 3120, 560, 0)
        )
    }

    @Test
    fun testClassifyHpFillBand1To3MatchesReferenceAcrossBands() {
        val samplePixels = intArrayOf(
            // Bright Green, Yellow (incl. Tinkaton bow), Coral Red
            (0xFF shl 24) or (60 shl 16) or (225 shl 8) or 150,
            (0xFF shl 24) or (245 shl 16) or (215 shl 8) or 45,
            (0xFF shl 24) or (235 shl 16) or (215 shl 8) or 140,
            (0xFF shl 24) or (235 shl 16) or (75 shl 8) or 80,
            // Dimmed bands under #0B111E
            (0xFF shl 24) or (40 shl 16) or (140 shl 8) or 110,
            (0xFF shl 24) or (165 shl 16) or (145 shl 8) or 45,
            (0xFF shl 24) or (160 shl 16) or (50 shl 8) or 55,
            // Non-fill (Band 4 orange sliver, dark track, white sky -> expect 0)
            (0xFF shl 24) or (210 shl 16) or (115 shl 8) or 25,
            (0xFF shl 24) or (45 shl 16) or (45 shl 8) or 50,
            (0xFF shl 24) or (245 shl 16) or (245 shl 8) or 245,
            (0xFF shl 24) or (110 shl 16) or (180 shl 8) or 250
        )
        val borderLumas = intArrayOf(140, 255)
        for (bl in borderLumas) {
            for (px in samplePixels) {
                val ref = referenceClassifyHpPixel(px, bl)
                val expectedBand13 = if (ref in 1..3) ref else 0
                assertEquals("Pixel=0x${px.toUInt().toString(16)} bl=$bl", expectedBand13, classifyHpFillBand1To3(px, bl))
            }
        }
    }
}
