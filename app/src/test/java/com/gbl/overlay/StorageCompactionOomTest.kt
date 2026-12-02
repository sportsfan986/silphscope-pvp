package com.gbl.overlay

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * JVM regression unit tests for the v10.33 OOM crash fix:
 *  1. `compactTimelineEventsForStorageStatic` strips `hudThumbnailWebpBase64` while keeping core combat fields.
 *  2. `stripHudThumbnailsFromTimelineEventsStatic` strips `hudThumbnailWebpBase64` while keeping analytical fields.
 *  3. `stripHudThumbnailsFromRawJsonStatic` removes `"hudThumbnailWebpBase64"` in all key positions, preserves
 *     `"screenshotWebpBase64"`, preserves exact integer Long timestamps, and fast-paths when absent.
 *  4. `compactSyncBattleLogsForStorageStatic` retains compacted timelines for newest 300 logs and clears older ones.
 *  5. `serializeBoundedPendingAiTelemetryStatic` strips timeline thumbnails, enforces `maxRecords`/`maxChars`,
 *     and produces valid JSON parseable back into `List<AiTelemetryBattleRecordV510>`.
 */
class StorageCompactionOomTest {

    @Test
    fun testCompactTimelineEventsNullsThumbnailAndKeepsCombatFields() {
        val events = listOf(
            OverlayService.BattleTimelineEvent(
                type = "CHARGED_ATTACK",
                actor = "user",
                t = 12.5,
                activePokemon = "Azumarill",
                inferredMoveName = "Ice Beam",
                recommendedAction = "THROW",
                recommendedGoal = "WIN_SWITCH",
                decisionPhase = "LEAD",
                recommendedTargetPokemon = "Altaria",
                moveResolutionSource = "CIRCLE_FILL",
                hudThumbnailWebpBase64 = "UklGRgAAAABXRUJQVlA4"
            )
        )
        val compacted = OverlayService.compactTimelineEventsForStorageStatic(events)
        assertEquals(1, compacted.size)
        val ev = compacted.first()
        assertEquals("CHARGED_ATTACK", ev.type)
        assertEquals("Azumarill", ev.activePokemon)
        assertEquals("Ice Beam", ev.inferredMoveName)
        assertNull(ev.recommendedAction)
        assertNull(ev.recommendedGoal)
        assertNull(ev.decisionPhase)
        assertNull(ev.recommendedTargetPokemon)
        assertNull(ev.moveResolutionSource)
        assertNull(ev.hudThumbnailWebpBase64)
    }

    @Test
    fun testStripHudThumbnailsFromTimelineEventsPreservesAnalyticalFields() {
        val events = listOf(
            OverlayService.BattleTimelineEvent(
                type = "CHARGED_ATTACK",
                actor = "opp",
                t = 22.0,
                recommendedAction = "SHIELD",
                moveResolutionSource = "HP_DROP_INFERENCE",
                hudThumbnailWebpBase64 = "BASE64_DATA_HERE"
            )
        )
        val stripped = OverlayService.stripHudThumbnailsFromTimelineEventsStatic(events)
        assertEquals(1, stripped.size)
        val ev = stripped.first()
        assertNull(ev.hudThumbnailWebpBase64)
        assertEquals("SHIELD", ev.recommendedAction)
        assertEquals("HP_DROP_INFERENCE", ev.moveResolutionSource)
    }

    @Test
    fun testStripHudThumbnailsFromRawJsonAllPositionsPreservesScreenshotAndLongs() {
        val cleanInput = """[{"id":"log-1","timestampMs":1796187872000}]"""
        assertSame(cleanInput, OverlayService.stripHudThumbnailsFromRawJsonStatic(cleanInput))

        val bloatedInput = """[
            {"hudThumbnailWebpBase64":"FIRST","id":"log-1","timestampMs":1796187872123,"screenshotWebpBase64":"KEEP_ME_1"},
            {"id":"log-2","hudThumbnailWebpBase64":"MIDDLE","nested":{"hudThumbnailWebpBase64":"SOLE"},"flag":true,"empty":null},
            {"id":"log-3","anomalies":[{"type":"ENERGY_DEFICIT_THROW","screenshotWebpBase64":"KEEP_ME_2"}],"timelineEvents":[{"t":4.5,"hudThumbnailWebpBase64":"LAST"}]}
        ]"""
        val scrubbed = OverlayService.stripHudThumbnailsFromRawJsonStatic(bloatedInput)
        assertFalse(scrubbed.contains("hudThumbnailWebpBase64"))
        assertFalse(scrubbed.contains("FIRST"))
        assertFalse(scrubbed.contains("MIDDLE"))
        assertFalse(scrubbed.contains("SOLE"))
        assertFalse(scrubbed.contains("LAST"))
        assertTrue(scrubbed.contains("\"screenshotWebpBase64\":\"KEEP_ME_1\""))
        assertTrue(scrubbed.contains("\"screenshotWebpBase64\":\"KEEP_ME_2\""))
        assertTrue(scrubbed.contains("1796187872123"))

        // Verify valid JSON round-trip
        val parsed = Gson().fromJson<List<Map<String, Any>>>(
            scrubbed,
            object : TypeToken<List<Map<String, Any>>>() {}.type
        )
        assertEquals(3, parsed.size)
        assertEquals("log-1", parsed[0]["id"])
        assertEquals("KEEP_ME_1", parsed[0]["screenshotWebpBase64"])
    }

    @Test
    fun testCompactSyncBattleLogsRetainsNewest300TimelinesAndClearsOlder() {
        val logs = (1..305).map { idx ->
            OverlayService.Companion.SyncBattleLogRecord(
                id = "log-$idx",
                timestampMs = idx.toLong() * 1000L,
                timelineEvents = listOf(
                    OverlayService.BattleTimelineEvent(
                        type = "CHARGED_ATTACK",
                        t = 5.0,
                        hudThumbnailWebpBase64 = "THUMB_$idx"
                    )
                )
            )
        }
        val compacted = OverlayService.compactSyncBattleLogsForStorageStatic(logs, maxLogsWithTimeline = 300)
        assertEquals(305, compacted.size)
        // Sorted descending: index 0 is timestamp 305_000 (log-305)
        assertEquals("log-305", compacted[0].id)
        assertEquals(1, compacted[0].timelineEvents.size)
        assertNull(compacted[0].timelineEvents.first().hudThumbnailWebpBase64)

        // Index 299 (300th newest) still has compacted timeline
        assertEquals(1, compacted[299].timelineEvents.size)
        assertNull(compacted[299].timelineEvents.first().hudThumbnailWebpBase64)

        // Index 300..304 (older than 300) have timelineEvents cleared
        assertTrue(compacted[300].timelineEvents.isEmpty())
        assertTrue(compacted[304].timelineEvents.isEmpty())
    }

    @Test
    fun testSerializeBoundedPendingAiTelemetryEnforcesLimitsAndRoundTrips() {
        val gson = Gson()
        val fakeThumb = "A".repeat(4000)
        val records = (1..20).map { idx ->
            OverlayService.Companion.AiTelemetryBattleRecordV510(
                battleId = "battle-$idx",
                timestampMs = idx.toLong() * 1000L,
                deviceModel = "Pixel",
                timelineEvents = listOf(
                    OverlayService.BattleTimelineEvent(
                        type = "CHARGED_ATTACK",
                        t = 10.0,
                        moveResolutionSource = "CIRCLE_FILL",
                        hudThumbnailWebpBase64 = fakeThumb
                    )
                ),
                anomalies = listOf(
                    OverlayService.Companion.BattleAnomalyRecord(
                        type = "ENERGY_DEFICIT_THROW",
                        severity = "HIGH",
                        screenshotWebpBase64 = "ANOM_THUMB_$idx"
                    )
                )
            )
        }

        // First verify maxRecords + thumbnail stripping
        val (keptByCount, jsonByCount) = OverlayService.serializeBoundedPendingAiTelemetryStatic(
            gson = gson,
            logs = records,
            maxRecords = 5,
            maxChars = 500_000
        )
        assertEquals(5, keptByCount.size)
        assertEquals(listOf("battle-16", "battle-17", "battle-18", "battle-19", "battle-20"), keptByCount.map { it.battleId })
        assertFalse(jsonByCount.contains("hudThumbnailWebpBase64"))
        assertTrue(jsonByCount.contains("ANOM_THUMB_20"))

        val roundTripped: List<OverlayService.Companion.AiTelemetryBattleRecordV510> = gson.fromJson(
            jsonByCount,
            object : TypeToken<List<OverlayService.Companion.AiTelemetryBattleRecordV510>>() {}.type
        )
        assertEquals(5, roundTripped.size)
        assertEquals("CIRCLE_FILL", roundTripped.last().timelineEvents.first().moveResolutionSource)
        assertNull(roundTripped.last().timelineEvents.first().hudThumbnailWebpBase64)

        // Now verify maxChars budget trims older records while keeping newest
        val singleSize = gson.toJson(keptByCount.last()).length
        val (keptByChars, jsonByChars) = OverlayService.serializeBoundedPendingAiTelemetryStatic(
            gson = gson,
            logs = records,
            maxRecords = 20,
            maxChars = singleSize * 2 + 20
        )
        assertEquals(2, keptByChars.size)
        assertEquals(listOf("battle-19", "battle-20"), keptByChars.map { it.battleId })
        assertTrue(jsonByChars.length <= singleSize * 2 + 20)
    }
}
