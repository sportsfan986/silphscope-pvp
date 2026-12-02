package com.gbl.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class EloTiltAnalyticsEngineTest {

    private fun makeLog(
        id: String,
        ts: Long,
        league: String = "GREAT LEAGUE",
        teamName: String = "Core GL",
        userPokemon: List<String> = listOf("Azumarill", "Clodsire", "Sableye"),
        opponents: List<String> = listOf("Lickitung", "Medicham", "Carbink"),
        result: String = "WIN",
        userElo: Int? = null,
        bmf: Double = 0.5,
        execWae: Double = 0.05,
        durationSec: Double = 140.0,
        slot: Int? = null,
        groupKey: String? = null,
        blunders: Int = 0,
        eligThrows: Int = 4,
        optThrows: Int = 4
    ): BattleLogEntry {
        val infs = (0 until blunders).map { idx ->
            OverlayService.BattleInflectionPoint(
                id = "inf-$id-$idx",
                tSec = 40.0 + idx * 10.0,
                kind = "SHIELD",
                verdict = "BLUNDER",
                badge = "?!",
                wBeforeFog = 0.52,
                wAfterFog = 0.30,
                deltaFog = -0.22,
                wBeforeHind = 0.52,
                wAfterHind = 0.30,
                deltaHind = -0.22,
                actualSummary = "Shield blunder",
                bestAltSummary = "Let tank"
            )
        }
        return BattleLogEntry(
            id = id,
            timestampMs = ts,
            league = league,
            presetId = "p-$teamName",
            userTeamName = teamName,
            userPokemon = userPokemon,
            opponents = opponents,
            result = result,
            bmfScore = bmf,
            execWae = execWae,
            battleDurationSec = durationSec,
            userElo = userElo,
            gblSetSlotIndex = slot,
            gblSetGroupKey = groupKey,
            quality = OverlayService.BattleQualityMetadata(
                schemaVer = 2,
                bmfScore = bmf,
                pPre = bmf,
                leadProb = bmf,
                leadZone = classifyLeadZoneKt(bmf),
                leadLuck = bmf - 0.5,
                backlineLuck = 0.0,
                alignFlipWae = 0.0,
                closeoutWae = execWae,
                bmfPercentage = bmf * 100.0,
                pExec = bmf,
                execWae = execWae,
                pWin = bmf,
                deltaQ = execWae,
                weight = 1.0,
                weightedResidual = execWae
            ),
            coachAudit = OverlayService.BattleCoachAuditSummary(
                schemaVer = 8,
                moveTiming = OverlayService.MoveTimingAuditSummary(
                    grade = if (optThrows == eligThrows) "S" else "B",
                    eligibleCount = eligThrows,
                    optimalCount = optThrows,
                    tacticalOverrideCount = 0,
                    avoidableTurnsLeaked = eligThrows - optThrows,
                    freeTurnsDenied = 0
                ),
                inflections = infs
            )
        )
    }

    private fun baseDayMs(): Long {
        val cal = Calendar.getInstance()
        cal.set(2026, Calendar.NOVEMBER, 20, 12, 0, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    @Test
    fun `2-axis league classification strips CP and assigns shape and tier`() {
        val gl = EloTiltAnalyticsEngine.classifyLeagueFormat("GREAT LEAGUE (1500)")
        assertEquals("GREAT", gl.baseTier)
        assertEquals("OPEN", gl.variant)
        assertEquals("●", gl.symbol)
        assertFalse(gl.leagueLabel.contains("1500"))

        val mlMega = EloTiltAnalyticsEngine.classifyLeagueFormat("Mega Master League (10000)")
        assertEquals("MASTER", mlMega.baseTier)
        assertEquals("MEGA", mlMega.variant)
        assertEquals("◆", mlMega.symbol)

        val fantasy = EloTiltAnalyticsEngine.classifyLeagueFormat("Fantasy Cup")
        assertEquals("GREAT", fantasy.baseTier)
        assertEquals("LIMITED", fantasy.variant)
        assertEquals("▲", fantasy.symbol)
    }

    @Test
    fun `unranked pre-R20 defaults to winrate without fake ELO`() {
        val base = baseDayMs()
        val logs = (0 until 5).map { i ->
            makeLog(
                id = "u-$i",
                ts = base + i * 240_000L,
                result = if (i % 2 == 0) "WIN" else "LOSS",
                userElo = null,
                slot = i + 1,
                groupKey = "2026-11-20"
            )
        }
        val traj = EloTiltAnalyticsEngine.computeReport(entries = logs).trajectory
        assertFalse(traj.hasVerifiedElo)
        assertEquals("winrate", traj.defaultChartMode)
        assertEquals(0, traj.verifiedAnchorCount)
        assertTrue(traj.points.all { it.verifiedElo == null && it.estimatedElo == null })
    }

    @Test
    fun `post-set anchors, bridge interpolation, and league impact delta match TypeScript`() {
        val base = baseDayMs()
        val logs = mutableListOf<BattleLogEntry>()
        for (i in 0 until 5) {
            logs.add(
                makeLog(
                    id = "s1-$i",
                    ts = base + i * 240_000L,
                    league = "GREAT LEAGUE",
                    result = if (i == 2) "LOSS" else "WIN",
                    userElo = null,
                    slot = i + 1,
                    groupKey = "2026-11-20"
                )
            )
        }
        for (i in 0 until 5) {
            logs.add(
                makeLog(
                    id = "s2-$i",
                    ts = base + 3_600_000L + i * 240_000L,
                    league = "MEGA MASTER LEAGUE",
                    teamName = "ML Mega Core",
                    userPokemon = listOf("Palkia (Origin)", "Gyarados (Mega)", "Zacian (Crowned)"),
                    result = if (i == 1) "LOSS" else "WIN",
                    userElo = 2000,
                    slot = i + 1,
                    groupKey = "2026-11-20"
                )
            )
        }
        logs.add(
            makeLog(
                id = "s3-0",
                ts = base + 7_200_000L,
                league = "Fantasy Cup",
                teamName = "Fantasy Steel",
                userPokemon = listOf("Empoleon", "Weezing (Galarian)", "Azumarill"),
                result = "WIN",
                userElo = 2045,
                slot = 1,
                groupKey = "2026-11-20"
            )
        )
        logs.add(
            makeLog(
                id = "s3-1",
                ts = base + 7_440_000L,
                league = "Fantasy Cup",
                teamName = "Fantasy Steel",
                userPokemon = listOf("Empoleon", "Weezing (Galarian)", "Azumarill"),
                result = "LOSS",
                userElo = 2045,
                slot = 2,
                groupKey = "2026-11-20"
            )
        )

        val repDefault = EloTiltAnalyticsEngine.computeReport(
            entries = logs,
            currentUserElo = 2045,
            isCurrentSeasonScope = true,
            showEstimatedTicks = false,
            showPreR20BackProjection = false
        ).trajectory
        assertTrue(repDefault.hasVerifiedElo)
        assertEquals("elo", repDefault.defaultChartMode)
        assertTrue(repDefault.hasPreR20UnrankedSegment)
        assertEquals(2000, repDefault.firstVerifiedElo)
        assertEquals(2045, repDefault.latestVerifiedElo)
        assertEquals(45, repDefault.netSeasonEloDelta)
        assertEquals(3, repDefault.distinctFormatCount)
        assertEquals(3, repDefault.rotationBands.size)
        assertTrue(repDefault.points.all { it.estimateKind == "NONE" })
        val mlImp = repDefault.leagueImpacts.find { it.format.formatKey == "MEGA MASTER LEAGUE" }
        assertEquals(45, mlImp?.netEloDelta)

        val repEst = EloTiltAnalyticsEngine.computeReport(
            entries = logs,
            currentUserElo = 2045,
            isCurrentSeasonScope = true,
            showEstimatedTicks = true,
            showPreR20BackProjection = true
        ).trajectory
        assertTrue(repEst.points.filter { it.verifiedElo != null }.all { it.estimatedElo == it.verifiedElo })
        assertTrue(repEst.points.any { it.estimateKind == "BRIDGE" })
        assertTrue(repEst.points.any { it.estimateKind == "LIVE_TAIL" })
        assertTrue(repEst.points.any { it.estimateKind == "PRE_R20_BACKPROJ" })
    }

    @Test
    fun `bad BMF luck with strong WAE triggers shield not false tilt, and Set Audit computes nudge`() {
        val base = baseDayMs()
        val badLuckLogs = (0 until 10).map { i ->
            val isW = i < 4
            makeLog(
                id = "bl-$i",
                ts = base + i * 300_000L,
                result = if (isW) "WIN" else "LOSS",
                bmf = 0.32,
                execWae = if (isW) 0.68 else -0.32,
                blunders = 0
            )
        }
        val report = EloTiltAnalyticsEngine.computeReport(
            entries = badLuckLogs,
            membershipTier = "vip"
        )
        assertTrue(report.luckVsSkillFull.finalLuckNet < 0.0)
        assertTrue(report.luckVsSkillFull.finalSkillWae > 0.6)
        assertEquals(
            report.luckVsSkillFull.finalActualNet,
            report.luckVsSkillFull.finalLeadLuckNet + report.luckVsSkillFull.finalBacklineLuckNet + report.luckVsSkillFull.finalSkillWae,
            0.02
        )
        assertEquals("UNLUCKY_STRONG_PLAY", report.luckVsSkillFull.rolling25Verdict.kind)
        assertEquals(100, report.luckVsSkillFull.avgEq)
        assertEquals("BAD_LUCK_SHIELD", report.fatigueAndTilt.momentum.recentStreakStatus)
        assertFalse(report.fatigueAndTilt.setFatigueDetected)

        val setLuck = OverlayService.auditFiveBattleSetStatic(
            setId = "set-luck",
            setNumberInDay = 2,
            entries = badLuckLogs.takeLast(5),
            useCachedAuditOnly = true
        )
        assertNotNull(setLuck)
        assertEquals("BAD_LUCK_STAY_COURSE", setLuck?.tiltOrLuckNudge?.kind)

        val rest = EloTiltAnalyticsEngine.computeBattleRequeueRestSec(1_000_000L, 1_160_000L, 130.0)
        assertEquals(30.0, rest!!, 0.01)
        assertNull(EloTiltAnalyticsEngine.computeBattleRequeueRestSec(1_000_000L, 1_160_000L, null))
    }

    @Test
    fun `4-tier entitlement matrix matches spec`() {
        assertFalse(EloTiltAnalyticsEngine.resolveEloTiltVisibility("free").canViewTeamMatrix)
        assertTrue(EloTiltAnalyticsEngine.resolveEloTiltVisibility("supporter").canViewTeamMatrix)
        assertFalse(EloTiltAnalyticsEngine.resolveEloTiltVisibility("supporter").canViewFatigueAndTilt)
        assertTrue(EloTiltAnalyticsEngine.resolveEloTiltVisibility("pro").canViewFatigueAndTilt)
        assertFalse(EloTiltAnalyticsEngine.resolveEloTiltVisibility("pro").canViewSetAuditTiltNudge)
        assertTrue(EloTiltAnalyticsEngine.resolveEloTiltVisibility("vip").canViewSetAuditTiltNudge)
    }

    @Test
    fun `PNG export scope labels strip CP suffixes and build deterministic filenames`() {
        val scope = EloChartPngExporter.formatScopeLabel(
            timeframeFilter = "CURRENT_SEASON",
            currentSeasonName = "Precious Paths",
            leagueFilter = "GREAT LEAGUE (1500)"
        )
        assertEquals("Precious Paths · Great League".replace("Great League", "GREAT LEAGUE"), scope)
        assertFalse(scope.contains("1500"))

        val tierScope = EloChartPngExporter.formatScopeLabel(
            timeframeFilter = "ALL_TIME",
            currentSeasonName = "Precious Paths",
            leagueFilter = "TIER:ULTRA"
        )
        assertEquals("All-Time · Ultra League", tierScope)

        val fixedTs = 1763640000000L
        val fn = EloChartPngExporter.buildExportFileName(EloChartPngExporter.KIND_SEASON_SNAPSHOT, tierScope, fixedTs)
        assertTrue(fn.startsWith("silphscope-season-snapshot-all-time-ultra-league-"))
        assertTrue(fn.endsWith(".png"))

        assertEquals("This Month", EloChartPngExporter.formatScopeLabel("CURRENT_MONTH", "Precious Paths", "ALL"))
        assertEquals("Last 30 Days", EloChartPngExporter.formatScopeLabel("LAST_30_DAYS", "Precious Paths", "ALL"))
        val leadFn = EloChartPngExporter.buildExportFileName(EloChartPngExporter.KIND_LEAD_STATE, "This Month", fixedTs)
        assertTrue(leadFn.startsWith("silphscope-lead-state-this-month-"))
        assertTrue(leadFn.endsWith(".png"))
    }

    @Test
    fun `3-zone Lead-State breakdown and lead filter work deterministically`() {
        val base = baseDayMs()
        val mixed = listOf(
            makeLog(id = "f1", ts = base + 1000L, result = "WIN", bmf = 0.65, execWae = 0.35),
            makeLog(id = "f2", ts = base + 2000L, result = "LOSS", bmf = 0.60, execWae = -0.60),
            makeLog(id = "n1", ts = base + 3000L, result = "WIN", bmf = 0.50, execWae = 0.50),
            makeLog(id = "u1", ts = base + 4000L, result = "WIN", bmf = 0.35, execWae = 0.65)
        )
        val rep = EloTiltAnalyticsEngine.computeReport(entries = mixed)
        assertEquals(4, rep.leadState.totalRankedGames)
        assertEquals(2, rep.leadState.zones[0].battlesCount)
        assertEquals(1, rep.leadState.zones[1].battlesCount)
        assertEquals(1, rep.leadState.zones[2].battlesCount)

        val favOnly = EloTiltAnalyticsEngine.buildLuckVsSkillSeries(
            entries = mixed,
            presets = emptyList(),
            windowMode = "full",
            currentUserElo = null,
            isCurrentSeasonScope = true,
            qualityResolver = { e -> e.quality },
            leadFilter = "FAVORABLE"
        )
        assertEquals(2, favOnly.points.size)
    }

    @Test
    fun `day-aligned set grouping handles daytime gaps, partial carryover, and midnight-to-1am continuation`() {
        val dayFmt = java.text.SimpleDateFormat("MMM d, yyyy", java.util.Locale.US)
        fun calMs(year: Int, month: Int, day: Int, hour: Int, min: Int): Long {
            return Calendar.getInstance().apply {
                set(year, month, day, hour, min, 0)
                set(Calendar.MILLISECOND, 0)
            }.timeInMillis
        }

        // 1) Same-day >6h daytime gap + legacy null slot on Set #2 Game 1
        val sameDayLogs = listOf(
            makeLog("sd-1", calMs(2026, Calendar.NOVEMBER, 29, 7, 56), slot = 1, groupKey = "2026-11-29"),
            makeLog("sd-2", calMs(2026, Calendar.NOVEMBER, 29, 8, 6), slot = 2, groupKey = "2026-11-29"),
            makeLog("sd-3", calMs(2026, Calendar.NOVEMBER, 29, 15, 40), slot = 3, groupKey = "2026-11-29"),
            makeLog("sd-4", calMs(2026, Calendar.NOVEMBER, 29, 15, 44), slot = 4, groupKey = "2026-11-29"),
            makeLog("sd-5", calMs(2026, Calendar.NOVEMBER, 29, 15, 47), slot = 5, groupKey = "2026-11-29"),
            makeLog("sd-6", calMs(2026, Calendar.NOVEMBER, 29, 15, 59), slot = null, groupKey = "2026-11-29"),
            makeLog("sd-7", calMs(2026, Calendar.NOVEMBER, 29, 16, 1), slot = 2, groupKey = "2026-11-29"),
            makeLog("sd-8", calMs(2026, Calendar.NOVEMBER, 29, 16, 10), slot = 3, groupKey = "2026-11-29"),
            makeLog("sd-9", calMs(2026, Calendar.NOVEMBER, 29, 16, 14), slot = 4, groupKey = "2026-11-29"),
            makeLog("sd-10", calMs(2026, Calendar.NOVEMBER, 29, 16, 18), slot = 5, groupKey = "2026-11-29")
        )
        val sameDaySets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(sameDayLogs) {
            dayFmt.format(java.util.Date(it.timestampMs))
        }
        assertEquals(listOf(5, 5), sameDaySets.map { it.entries.size })
        val sameDayStrict = OverlayService.groupDayBattlesIntoCoachSetsStatic(sameDayLogs, "Nov 29, 2026")
        assertEquals(listOf(5, 5), sameDayStrict.map { it.third.size })

        // 2) Previous day 2/5 + next day remaining 3/5 (slots 3,4,5) + next day Set #2 (slots null,2,3,4,5)
        val carryoverLogs = listOf(
            makeLog("co-1", calMs(2026, Calendar.NOVEMBER, 23, 13, 12), slot = 1, groupKey = "2026-11-23"),
            makeLog("co-2", calMs(2026, Calendar.NOVEMBER, 23, 18, 38), slot = 2, groupKey = "2026-11-23"),
            makeLog("co-3", calMs(2026, Calendar.NOVEMBER, 24, 14, 2), slot = 3, groupKey = "2026-11-24"),
            makeLog("co-4", calMs(2026, Calendar.NOVEMBER, 24, 14, 6), slot = 4, groupKey = "2026-11-24"),
            makeLog("co-5", calMs(2026, Calendar.NOVEMBER, 24, 14, 10), slot = 5, groupKey = "2026-11-24"),
            makeLog("co-6", calMs(2026, Calendar.NOVEMBER, 24, 17, 28), slot = null, groupKey = "2026-11-24"),
            makeLog("co-7", calMs(2026, Calendar.NOVEMBER, 24, 17, 32), slot = 2, groupKey = "2026-11-24"),
            makeLog("co-8", calMs(2026, Calendar.NOVEMBER, 24, 17, 38), slot = 3, groupKey = "2026-11-24"),
            makeLog("co-9", calMs(2026, Calendar.NOVEMBER, 24, 17, 42), slot = 4, groupKey = "2026-11-24"),
            makeLog("co-10", calMs(2026, Calendar.NOVEMBER, 24, 17, 45), slot = 5, groupKey = "2026-11-24")
        )
        val carryoverSets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(carryoverLogs) {
            dayFmt.format(java.util.Date(it.timestampMs))
        }
        assertEquals(listOf(2, 3, 5), carryoverSets.map { it.entries.size })
        assertFalse(carryoverSets.any { it.spansMultipleDays })
        assertEquals(1, carryoverSets[1].setNumberByDay["Nov 24, 2026"])
        assertEquals(2, carryoverSets[2].setNumberByDay["Nov 24, 2026"])

        // 3) Midnight-to-1:00 AM continuation stays linked, while 5:56 AM splits into Day 2
        val midnightLogs = listOf(
            makeLog("mn-1", calMs(2026, Calendar.NOVEMBER, 21, 23, 50), slot = 1, groupKey = "2026-11-21"),
            makeLog("mn-2", calMs(2026, Calendar.NOVEMBER, 21, 23, 55), slot = 2, groupKey = "2026-11-21"),
            makeLog("mn-3", calMs(2026, Calendar.NOVEMBER, 22, 0, 5), slot = 3, groupKey = "2026-11-21"),
            makeLog("mn-4", calMs(2026, Calendar.NOVEMBER, 22, 0, 12), slot = 4, groupKey = "2026-11-21"),
            makeLog("mn-5", calMs(2026, Calendar.NOVEMBER, 22, 5, 56), slot = 5, groupKey = "2026-11-22")
        )
        val midnightSets = OverlayService.groupBattlesIntoCoachSetsAcrossDaysStatic(midnightLogs) {
            dayFmt.format(java.util.Date(it.timestampMs))
        }
        assertEquals(listOf(4, 1), midnightSets.map { it.entries.size })
        assertTrue(midnightSets[0].spansMultipleDays)
        assertFalse(midnightSets[1].spansMultipleDays)
    }

    @Test
    fun `GBL Rank 1-20 engine enforces strict set boundaries, no win overflow, season reset, and Lobby OCR context`() {
        val base = baseDayMs()
        assertEquals(19, GblRankRampEngine.getRequirements(20).size)
        assertEquals(20, GblRankRampEngine.getRequirementForRank(18, 20)?.target)
        assertEquals(25, GblRankRampEngine.getRequirementForRank(18, 25)?.target)

        // R11 needing 1 more win: going 4-1 in a set must promote to R12 with 0/6 wins (no overflow)
        val r11Anchor = GblRankRampAnchorKt(
            seasonId = "s-curr",
            seasonStartMs = base,
            anchorRank = 11,
            anchorProgress = 4,
            anchorSetBattles = 0,
            anchorTimeMs = base + 1000L,
            anchorSource = "MANUAL",
            rank19WinsTarget = 20,
            updatedAt = base + 1000L
        )
        val overflowSet = (0 until 5).map { i ->
            RankLogSampleKt(
                timestampMs = base + 10_000L + i * 10_000L,
                result = if (i < 4) "WIN" else "LOSS",
                gblSetSlotIndex = i + 1,
                gblSetGroupKey = "d1"
            )
        }
        val midSet = GblRankRampEngine.computeStatus(
            anchor = r11Anchor,
            seasonLogs = overflowSet.take(2),
            currentUserElo = null,
            seasonId = "s-curr",
            seasonStartMs = base
        )
        assertEquals(11, midSet.currentRank)
        assertTrue(midSet.targetMetAwaitingSetEnd)
        assertTrue(midSet.preBattleLine.contains("Finish set (2/5)"))

        val promoted = GblRankRampEngine.computeStatus(
            anchor = r11Anchor,
            seasonLogs = overflowSet,
            currentUserElo = null,
            seasonId = "s-curr",
            seasonStartMs = base
        )
        assertEquals(12, promoted.currentRank)
        assertEquals(0, promoted.progress)

        // New season auto-resets to Rank 1; verified ELO unlocks R20
        val rolledOver = GblRankRampEngine.computeStatus(
            anchor = r11Anchor,
            seasonLogs = overflowSet,
            currentUserElo = null,
            seasonId = "s-next",
            seasonStartMs = base + 90L * 86_400_000L
        )
        assertEquals(1, rolledOver.currentRank)
        val unlocked = GblRankRampEngine.computeStatus(
            anchor = r11Anchor,
            seasonLogs = emptyList(),
            currentUserElo = 2150,
            seasonId = "s-curr",
            seasonStartMs = base
        )
        assertTrue(unlocked.isRank20Unlocked)

        // Lobby OCR Rank parser
        assertEquals(14, GblRankRampEngine.parseGblRankFromLobbyTextLines(listOf("RANK 14", "3/5 battles played", "CURRENT SEASON")))
        assertNull(GblRankRampEngine.parseGblRankFromLobbyTextLines(listOf("Azumarill CP 1500", "RANK 1")))
    }

    @Test
    fun `Set Coach Grade trend series and Fatigue avgSetScore match across sets`() {
        val base = baseDayMs()
        val logs = (0 until 5).map { i ->
            makeLog(
                id = "sg-$i",
                ts = base + 50_000L + i * 60_000L,
                result = if (i < 4) "WIN" else "LOSS",
                userElo = if (i == 4) 2210 else null,
                slot = i + 1,
                groupKey = "day_sg",
                blunders = if (i == 4) 1 else 0,
                eligThrows = 4,
                optThrows = 4
            )
        }
        val report = EloTiltAnalyticsEngine.computeReport(
            entries = logs,
            presets = emptyList(),
            currentUserElo = 2210,
            membershipTier = "vip"
        )
        assertEquals(1, report.setGradeSeries.size)
        assertEquals("4W-1L", report.setGradeSeries[0].recordLabel)
        assertEquals(2210, report.setGradeSeries[0].eloAfter)
        assertTrue(report.setGradeSeries[0].setScore in 70..100)
        assertEquals(report.setGradeSeries[0].setScore, report.fatigueAndTilt.setBuckets[0].avgSetScore)
        assertEquals(report.setGradeSeries[0].setGrade, report.fatigueAndTilt.setBuckets[0].avgSetGrade)
    }

    @Test
    fun `postSetElo preserves final season Veteran anchor in Previous Season and All Time`() {
        val base = baseDayMs()
        val logs = (0 until 5).map { i ->
            makeLog(
                id = "vet-$i",
                ts = base + i * 240_000L,
                league = "MASTER LEAGUE",
                teamName = "ML Vet Core",
                userPokemon = listOf("Lugia", "Dialga (Origin)", "Keldeo"),
                result = if (i == 0) "LOSS" else "WIN",
                userElo = 2435,
                slot = i + 1,
                groupKey = "2026-11-30"
            ).copy(postSetElo = if (i == 4) 2509 else null)
        }
        val prevRep = EloTiltAnalyticsEngine.computeReport(
            entries = logs,
            currentUserElo = null,
            isCurrentSeasonScope = false,
            showEstimatedTicks = false
        ).trajectory
        assertTrue(prevRep.hasVerifiedElo)
        assertEquals(2435, prevRep.firstVerifiedElo)
        assertEquals(2509, prevRep.latestVerifiedElo)
        assertEquals(2509, prevRep.peakVerifiedElo)
        assertEquals(74, prevRep.netSeasonEloDelta)
    }

    @Test
    fun `GBL season changeover resolves to 1 PM Pacific and repairs stale 10 AM local bounds`() {
        val dec1Utc = OverlayService.resolveGblSeasonChangeoverMsStatic("2026-12-01T10:00:00.000")
        assertEquals(1796158800000L, dec1Utc)
        val sep8Utc = OverlayService.resolveGblSeasonChangeoverMsStatic("2026-09-08T10:00:00.000")
        assertEquals(1788897600000L, sep8Utc)

        val stale = listOf(
            GblSeasonInfo("season-24-twilight-trails", "Twilight Trails", 1788861600000L, 1796119200000L),
            GblSeasonInfo("season-25-daydream-destinations", "Daydream Destinations", 1796119200000L, 1803916800000L)
        )
        val normalized = OverlayService.normalizeGblSeasonWindowsStatic(stale)
        assertEquals(1788897600000L, normalized[0].startMs)
        assertEquals(1796158800000L, normalized[0].endMs)
        assertEquals(1796158800000L, normalized[1].startMs)
        assertEquals(1804021200000L, normalized[1].endMs)

        assertEquals(
            "Forever Forward",
            EloChartPngExporter.formatScopeLabel("PREVIOUS_SEASON", "Daydream Destinations", "ALL", "Forever Forward")
        )
    }
}
