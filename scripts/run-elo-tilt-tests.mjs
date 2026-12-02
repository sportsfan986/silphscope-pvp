/**
 * Parity & Behavioral Unit Test Suite (TypeScript) for Season ELO Trajectory,
 * BMF Luck vs. WAE Skill, 2-Axis League/Format Plot Encoding & Tilt Detector.
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build: rolldownBuild } = require("rolldown");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outEloBundle = path.join(repoRoot, ".tmp_elo_tilt_bundle.cjs");
const outQualityBundle = path.join(repoRoot, ".tmp_battle_quality_bundle.cjs");
const outPngExportBundle = path.join(repoRoot, ".tmp_elo_png_export_bundle.cjs");
const outRankRampBundle = path.join(repoRoot, ".tmp_gbl_rank_ramp_bundle.cjs");
const outBattleLogExportBundle = path.join(repoRoot, ".tmp_battle_log_export_bundle.cjs");
const outThemeModelsBundle = path.join(repoRoot, ".tmp_app_theme_models_bundle.cjs");

await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "eloTiltAnalytics.ts"),
  platform: "node",
  logLevel: "silent",
  output: { file: outEloBundle, format: "cjs" }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "battleQuality.ts"),
  platform: "node",
  logLevel: "silent",
  output: { file: outQualityBundle, format: "cjs" }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "eloChartPngExport.ts"),
  platform: "node",
  logLevel: "silent",
  output: { file: outPngExportBundle, format: "cjs" }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "gblRankRamp.ts"),
  platform: "node",
  logLevel: "silent",
  output: { file: outRankRampBundle, format: "cjs" }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "battleLogExport.ts"),
  platform: "node",
  logLevel: "silent",
  output: { file: outBattleLogExportBundle, format: "cjs" }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "components", "AppThemeAndModels.tsx"),
  platform: "node",
  logLevel: "silent",
  output: { file: outThemeModelsBundle, format: "cjs" }
});

function makeLog({
  id,
  ts,
  league = "GREAT LEAGUE",
  teamName = "Core GL",
  userPokemon = ["Azumarill", "Clodsire", "Sableye"],
  opponents = ["Lickitung", "Medicham", "Carbink"],
  result = "WIN",
  userElo = null,
  bmf = 0.5,
  execWae = 0.05,
  durationSec = 140,
  slot = null,
  groupKey = null,
  blunders = 0,
  eligThrows = 4,
  optThrows = 4
}) {
  return {
    id,
    timestampMs: ts,
    league,
    combatMode: "gbl",
    presetId: `p-${teamName}`,
    userTeamName: teamName,
    userPokemon,
    opponents,
    result,
    leadMatchup: "NEUTRAL",
    bmfScore: bmf,
    execWae,
    battleDurationSec: durationSec,
    userElo,
    gblSetSlotIndex: slot,
    gblSetGroupKey: groupKey,
    quality: {
      sLead: 500,
      sBack: 500,
      compositeM: 500,
      bmfScore: bmf,
      pPre: bmf,
      bmfPercentage: Number((bmf * 100).toFixed(1)),
      execWae,
      pWin: bmf,
      deltaQ: execWae,
      weight: 1.0,
      weightedResidual: execWae,
      badgeLabel: result === "WIN" ? "Skill Win" : "Tough Loss",
      badgeColor: "#4ade80",
      badges: [],
      contextualFlags: [],
      flags: [],
      isUnrevealedThird: false
    },
    coachAudit: {
      schemaVer: 8,
      moveTiming: {
        grade: optThrows === eligThrows ? "S" : "B",
        eligibleCount: eligThrows,
        optimalCount: optThrows,
        tacticalOverrideCount: 0,
        avoidableTurnsLeaked: eligThrows - optThrows,
        freeTurnsDenied: 0,
        throws: []
      },
      winProbCurve: [],
      inflections: Array.from({ length: blunders }, (_, idx) => ({
        id: `inf-${id}-${idx}`,
        tSec: 40 + idx * 10,
        kind: "SHIELD",
        verdict: "BLUNDER",
        badge: "?!",
        deltaFog: -0.22,
        deltaHind: -0.22,
        wActualFog: 0.3,
        wActualHind: 0.3,
        wAfterFog: 0.3,
        wBestAltFog: 0.52,
        actualSummary: "Shield blunder",
        bestAltSummary: "Let tank"
      }))
    }
  };
}

try {
  const elo = require(outEloBundle);
  const bq = require(outQualityBundle);

  // 1. 2-Axis League Tier + Format Variant Classification (no CP suffixes)
  const glOpen = elo.classifyLeagueFormat("GREAT LEAGUE (1500)");
  assert.equal(glOpen.baseTier, "GREAT");
  assert.equal(glOpen.variant, "OPEN");
  assert.equal(glOpen.symbol, "●");
  assert.equal(glOpen.leagueLabel, "GREAT LEAGUE");
  assert.ok(!glOpen.leagueLabel.includes("1500"));

  const mlMega = elo.classifyLeagueFormat("Mega Master League (10000)");
  assert.equal(mlMega.baseTier, "MASTER");
  assert.equal(mlMega.variant, "MEGA");
  assert.equal(mlMega.symbol, "◆");

  const fantasy = elo.classifyLeagueFormat("Fantasy Cup");
  assert.equal(fantasy.baseTier, "GREAT");
  assert.equal(fantasy.variant, "LIMITED");
  assert.equal(fantasy.symbol, "▲");

  // 2. Pre-R20 Unranked default Win% mode (0 ELO anchors -> zero fabricated ELO)
  const baseDay = new Date("2026-11-20T12:00:00").getTime();
  const unrankedLogs = Array.from({ length: 5 }, (_, i) =>
    makeLog({
      id: `u-${i}`,
      ts: baseDay + i * 240_000,
      result: i % 2 === 0 ? "WIN" : "LOSS",
      userElo: null,
      slot: i + 1,
      groupKey: "2026-11-20"
    })
  );
  const unrankedTraj = elo.buildEloTrajectorySeries(unrankedLogs, [], null);
  assert.equal(unrankedTraj.hasVerifiedElo, false);
  assert.equal(unrankedTraj.defaultChartMode, "winrate");
  assert.equal(unrankedTraj.verifiedAnchorCount, 0);
  assert.ok(unrankedTraj.points.every((p) => p.verifiedElo === null && p.estimatedElo === null));

  // 3. Forward-only userElo -> post-set anchors + Bridge Interpolation + Pre-R20 Back-Project
  const rankedLogs = [
    // Set 1 (unranked pre-R20, 5 games, 4W-1L)
    ...Array.from({ length: 5 }, (_, i) =>
      makeLog({
        id: `s1-${i}`,
        ts: baseDay + i * 240_000,
        league: "GREAT LEAGUE",
        result: i === 2 ? "LOSS" : "WIN",
        userElo: null,
        slot: i + 1,
        groupKey: "2026-11-20"
      })
    ),
    // Set 2 (R20 revealed 2000 at start, goes 4W-1L -> 2045 in Mega ML)
    ...Array.from({ length: 5 }, (_, i) =>
      makeLog({
        id: `s2-${i}`,
        ts: baseDay + 3_600_000 + i * 240_000,
        league: "MEGA MASTER LEAGUE",
        teamName: "ML Mega Core",
        userPokemon: ["Palkia (Origin)", "Gyarados (Mega)", "Zacian (Crowned)"],
        result: i === 1 ? "LOSS" : "WIN",
        userElo: 2000,
        slot: i + 1,
        groupKey: "2026-11-20"
      })
    ),
    // Set 3 (Fantasy Cup, start 2045, 2 games so far -> live tail)
    makeLog({
      id: "s3-0",
      ts: baseDay + 7_200_000,
      league: "Fantasy Cup",
      teamName: "Fantasy Steel",
      userPokemon: ["Empoleon", "Weezing (Galarian)", "Azumarill"],
      result: "WIN",
      userElo: 2045,
      slot: 1,
      groupKey: "2026-11-20"
    }),
    makeLog({
      id: "s3-1",
      ts: baseDay + 7_440_000,
      league: "Fantasy Cup",
      teamName: "Fantasy Steel",
      userPokemon: ["Empoleon", "Weezing (Galarian)", "Azumarill"],
      result: "LOSS",
      userElo: 2045,
      slot: 2,
      groupKey: "2026-11-20"
    })
  ];

  // OFF by default: no estimated ticks, no pre-R20 back-projection
  const trajDefault = elo.buildEloTrajectorySeries(rankedLogs, [], 2045, {
    isCurrentSeasonScope: true,
    showEstimatedTicks: false,
    showPreR20BackProjection: false
  });
  assert.equal(trajDefault.hasVerifiedElo, true);
  assert.equal(trajDefault.defaultChartMode, "elo");
  assert.equal(trajDefault.hasPreR20UnrankedSegment, true);
  assert.equal(trajDefault.firstVerifiedElo, 2000);
  assert.equal(trajDefault.latestVerifiedElo, 2045);
  assert.equal(trajDefault.netSeasonEloDelta, 45);
  assert.equal(trajDefault.distinctFormatCount, 3);
  assert.equal(trajDefault.rotationBands.length, 3);
  assert.ok(trajDefault.points.every((p) => p.estimateKind === "NONE"));

  // Check League Impact delta conservation (+45 ELO in Mega ML)
  const mlImpact = trajDefault.leagueImpacts.find((r) => r.format.formatKey === "MEGA MASTER LEAGUE");
  assert.ok(mlImpact && mlImpact.netEloDelta === 45, "Mega ML set delta should equal +45 ELO");

  // ON: Bridge hits verified anchor exact & Pre-R20 stays clamped
  const trajEst = elo.buildEloTrajectorySeries(rankedLogs, [], 2045, {
    isCurrentSeasonScope: true,
    showEstimatedTicks: true,
    showPreR20BackProjection: true
  });
  const anchorPts = trajEst.points.filter((p) => p.verifiedElo !== null);
  assert.ok(anchorPts.every((p) => p.estimatedElo === p.verifiedElo), "Bridge must hit verified anchors exact");
  assert.ok(trajEst.points.some((p) => p.estimateKind === "BRIDGE"));
  assert.ok(trajEst.points.some((p) => p.estimateKind === "LIVE_TAIL"));
  assert.ok(trajEst.points.some((p) => p.estimateKind === "PRE_R20_BACKPROJ"));

  // 4. BMF v2 Luck vs. WAE Skill + Bad-Luck Anti-False-Tilt Guard (Zero-Gap Parity)
  const badLuckLogs = Array.from({ length: 10 }, (_, i) => {
    const isW = i < 4;
    return makeLog({
      id: `bl-${i}`,
      ts: baseDay + i * 300_000,
      result: isW ? "WIN" : "LOSS",
      bmf: 0.32, // terrible matchmaking RNG -> 4W-6L vs 3.20 expected wins = +0.80 Total WAE
      execWae: isW ? 0.68 : -0.32,
      blunders: 0
    });
  });
  const luckSeries = elo.buildLuckVsSkillSeries(badLuckLogs, [], "full", null, true);
  assert.ok(luckSeries.finalLuckNet < 0, "Cumulative Luck BMF must be negative when BMF < 50%");
  assert.ok(luckSeries.finalSkillWae > 0.6, `Cumulative Skill WAE must be > 0.6, got ${luckSeries.finalSkillWae}`);
  assert.ok(Math.abs((luckSeries.finalLeadLuckNet + luckSeries.finalBacklineLuckNet + luckSeries.finalSkillWae) - luckSeries.finalActualNet) <= 0.02, "Zero-gap cumulative identity must hold");
  assert.equal(luckSeries.rolling25Verdict.kind, "UNLUCKY_STRONG_PLAY");
  assert.equal(luckSeries.avgEq, 100);

  const tiltReport = elo.computeEloTiltAnalyticsReport({
    entries: badLuckLogs,
    membershipTier: "vip"
  });
  assert.equal(tiltReport.fatigueAndTilt.momentum.recentStreakStatus, "BAD_LUCK_SHIELD");
  assert.equal(tiltReport.fatigueAndTilt.setFatigueDetected, false);

  // 5. Battle-end timestampMs - battleDurationSec requeue gap math
  const gap1 = elo.computeBattleRequeueRestSec(
    { timestampMs: 1_000_000 },
    { timestampMs: 1_160_000, battleDurationSec: 130 }
  );
  assert.equal(gap1, 30, "160s gap minus 130s battle duration = 30s rapid requeue rest");
  const gapInvalid = elo.computeBattleRequeueRestSec(
    { timestampMs: 1_000_000 },
    { timestampMs: 1_160_000, battleDurationSec: null }
  );
  assert.equal(gapInvalid, null);

  // 6. Set Audit Calm Nudge (`BAD_LUCK_STAY_COURSE` vs `SET_FATIGUE`)
  const badLuckSetAudit = bq.auditFiveBattleSet({
    setId: "set-luck",
    setNumberInDay: 2,
    entries: badLuckLogs.slice(5, 10)
  });
  assert.equal(badLuckSetAudit.tiltOrLuckNudge?.kind, "BAD_LUCK_STAY_COURSE");

  const rapidEntries = Array.from({ length: 5 }, (_, i) =>
    makeLog({
      id: `rap-${i}`,
      ts: baseDay + i * 165_000,
      result: i === 0 ? "WIN" : "LOSS",
      bmf: 0.54,
      execWae: -0.14,
      blunders: 1,
      eligThrows: 4,
      optThrows: 2
    })
  );
  const rapidSetAudit = bq.auditFiveBattleSet({
    setId: "set-rapid",
    setNumberInDay: 2,
    entries: rapidEntries
  });
  assert.equal(rapidSetAudit.tiltOrLuckNudge?.kind, "RAPID_REQUEUE_TILT");

  const fatigueEntries = Array.from({ length: 5 }, (_, i) =>
    makeLog({
      id: `fat-${i}`,
      ts: baseDay + i * 240_000,
      result: i === 0 ? "WIN" : "LOSS",
      bmf: 0.54,
      execWae: -0.14,
      blunders: 1,
      eligThrows: 4,
      optThrows: 2
    })
  );
  const fatigueSetAudit = bq.auditFiveBattleSet({
    setId: "set-fatigue",
    setNumberInDay: 5,
    entries: fatigueEntries
  });
  assert.equal(fatigueSetAudit.tiltOrLuckNudge?.kind, "SET_FATIGUE");

  // 7. 4-Tier Entitlements
  assert.equal(elo.resolveEloTiltVisibility("free").canViewTeamMatrix, false);
  assert.equal(elo.resolveEloTiltVisibility("supporter").canViewTeamMatrix, true);
  assert.equal(elo.resolveEloTiltVisibility("supporter").canViewFatigueAndTilt, false);
  assert.equal(elo.resolveEloTiltVisibility("pro").canViewFatigueAndTilt, true);
  assert.equal(elo.resolveEloTiltVisibility("pro").canViewSetAuditTiltNudge, false);
  assert.equal(elo.resolveEloTiltVisibility("vip").canViewSetAuditTiltNudge, true);

  // 8. PNG Export Scope Labels & Filenames
  const pngExp = require(outPngExportBundle);
  const cpStrippedScope = pngExp.formatEloExportScopeLabel(
    "CURRENT_SEASON",
    "Precious Paths",
    "GREAT LEAGUE (1500)"
  );
  assert.equal(cpStrippedScope, "Precious Paths · GREAT LEAGUE");
  assert.equal(cpStrippedScope.includes("1500"), false);

  const tierScope = pngExp.formatEloExportScopeLabel(
    "ALL",
    "Precious Paths",
    "TIER:ULTRA"
  );
  assert.equal(tierScope, "All-Time · Ultra League");

  const snapName = pngExp.buildEloExportFilename(
    "season_snapshot",
    tierScope,
    Date.UTC(2026, 10, 20, 12, 0, 0)
  );
  assert.match(snapName, /^silphscope-season-snapshot-all-time-ultra-league-\d{4}-\d{2}-\d{2}\.png$/);

  assert.equal(pngExp.formatEloExportScopeLabel("CURRENT_MONTH", "Precious Paths", "ALL"), "This Month");
  assert.equal(pngExp.formatEloExportScopeLabel("LAST_30_DAYS", "Precious Paths", "ALL"), "Last 30 Days");
  const leadName = pngExp.buildEloExportFilename("lead_state", "This Month", Date.UTC(2026, 10, 20, 12, 0, 0));
  assert.match(leadName, /^silphscope-lead-state-this-month-\d{4}-\d{2}-\d{2}\.png$/);

  // 9. 3-Zone Lead-State Aggregator & Lead Filter on Luck vs. Skill
  const mixedLeadLogs = [
    makeLog({ id: "ml-f1", ts: baseDay + 1000, result: "WIN", bmf: 0.65, execWae: 0.35 }),
    makeLog({ id: "ml-f2", ts: baseDay + 2000, result: "LOSS", bmf: 0.60, execWae: -0.60 }),
    makeLog({ id: "ml-n1", ts: baseDay + 3000, result: "WIN", bmf: 0.50, execWae: 0.50 }),
    makeLog({ id: "ml-u1", ts: baseDay + 4000, result: "WIN", bmf: 0.35, execWae: 0.65 })
  ];
  const lsReport = elo.buildLeadStatePerformance(mixedLeadLogs, []);
  assert.equal(lsReport.totalRankedGames, 4);
  assert.equal(lsReport.zones[0].battlesCount, 2); // FAVORABLE >= 55%
  assert.equal(lsReport.zones[1].battlesCount, 1); // NEUTRAL 45-55%
  assert.equal(lsReport.zones[2].battlesCount, 1); // UNFAVORABLE < 45%
  const favFiltered = elo.buildLuckVsSkillSeries(mixedLeadLogs, [], "full", null, true, "FAVORABLE");
  assert.equal(favFiltered.points.length, 2);

  // 10. GBL Rank 1-20 Progression Engine
  const ramp = require(outRankRampBundle);
  const seasonCurr = { id: "s-curr", name: "Test Season", startMs: baseDay };
  const seasonNext = { id: "s-next", name: "Next Season", startMs: baseDay + 90 * 86_400_000 };
  const reqStd = ramp.getGblRankRequirements(20);
  const req25 = ramp.getGblRankRequirements(25);
  assert.equal(reqStd.length, 19);
  assert.equal(reqStd[17].target, 20);
  assert.equal(req25[17].target, 25);

  // 10a. Play 5 battles R1->R2 regardless of 0W-5L, strict set promotion
  const lossesSet = Array.from({ length: 5 }, (_, i) => ({
    timestampMs: baseDay + 60_000 + i * 60_000,
    result: "LOSS",
    gblSetSlotIndex: i + 1,
    gblSetGroupKey: "d1"
  }));
  const r2 = ramp.computeGblRankRampStatus({
    anchor: null,
    seasonLogs: lossesSet,
    currentUserElo: null,
    currentSeason: seasonCurr
  });
  assert.equal(r2.currentRank, 2);
  assert.equal(r2.progress, 0);

  // 10b. No win overflow: at R11 (needs 5W) with 4W, going 4W-1L in a set promotes to R12 at 0/6W (not 3/6W!)
  const r11Anchor = {
    seasonId: "s-curr",
    seasonStartMs: baseDay,
    anchorRank: 11,
    anchorProgress: 4,
    anchorSetBattles: 0,
    anchorTimeMs: baseDay + 1000,
    anchorSource: "MANUAL",
    rank19WinsTarget: 20,
    updatedAt: baseDay + 1000
  };
  const overflowSet = [0, 1, 2, 3, 4].map((i) => ({
    timestampMs: baseDay + 10_000 + i * 10_000,
    result: i < 4 ? "WIN" : "LOSS",
    gblSetSlotIndex: i + 1,
    gblSetGroupKey: "d1"
  }));
  const r12AfterSet = ramp.computeGblRankRampStatus({
    anchor: r11Anchor,
    seasonLogs: overflowSet,
    currentUserElo: null,
    currentSeason: seasonCurr
  });
  assert.equal(r12AfterSet.currentRank, 12);
  assert.equal(r12AfterSet.progress, 0, "Excess wins must never overflow into R12");

  // 10c. Mid-set target met shows Finish Set until Battle 5 completes
  const r11MidSet = ramp.computeGblRankRampStatus({
    anchor: r11Anchor,
    seasonLogs: overflowSet.slice(0, 2),
    currentUserElo: null,
    currentSeason: seasonCurr
  });
  assert.equal(r11MidSet.currentRank, 11);
  assert.equal(r11MidSet.targetMetAwaitingSetEnd, true);
  assert.match(r11MidSet.preBattleLine, /Finish set \(2\/5\)/);

  // 10d. Season rollover resets to Rank 1 & ELO unlock hides ramp
  const rolledOver = ramp.computeGblRankRampStatus({
    anchor: r11Anchor,
    seasonLogs: overflowSet,
    currentUserElo: null,
    currentSeason: seasonNext
  });
  assert.equal(rolledOver.currentRank, 1);
  const unlocked = ramp.computeGblRankRampStatus({
    anchor: r11Anchor,
    seasonLogs: [],
    currentUserElo: 2150,
    currentSeason: seasonCurr
  });
  assert.equal(unlocked.isRank20Unlocked, true);

  // 11. Set Coach Grade Trend & Fatigue avgSetScore / avgSetGrade
  const gradeSetLogs = [0, 1, 2, 3, 4].map((i) =>
    makeLog({
      id: `sg-${i}`,
      ts: baseDay + 50_000 + i * 60_000,
      result: i < 4 ? "WIN" : "LOSS",
      userElo: i === 4 ? 2210 : null,
      slot: i + 1,
      groupKey: "day_sg",
      blunders: i === 4 ? 1 : 0,
      eligThrows: 4,
      optThrows: 4
    })
  );
  const sgReport = elo.computeEloTiltAnalyticsReport({
    entries: gradeSetLogs,
    presets: [],
    currentUserElo: 2210,
    membershipTier: "vip"
  });
  assert.equal(sgReport.setGradeSeries.length, 1);
  assert.equal(sgReport.setGradeSeries[0].recordLabel, "4W-1L");
  assert.equal(sgReport.setGradeSeries[0].eloAfter, 2210);
  assert.ok(sgReport.setGradeSeries[0].setScore >= 70 && sgReport.setGradeSeries[0].setScore <= 100);
  assert.equal(sgReport.fatigueAndTilt.setBuckets[0].avgSetScore, sgReport.setGradeSeries[0].setScore);
  assert.equal(sgReport.fatigueAndTilt.setBuckets[0].avgSetGrade, sgReport.setGradeSeries[0].setGrade);

  // 12. SVG PNG Export Strips Hover/Selection Crosshairs (data-export-strip="true")
  const dashSrc = fs.readFileSync(path.join(repoRoot, "src", "components", "EloTiltDashboard.tsx"), "utf8");
  const canvasUtilsSrc = fs.readFileSync(path.join(repoRoot, "src", "data", "canvasExportUtils.ts"), "utf8");
  assert.ok(dashSrc.includes('data-export-strip="true"'), "EloTiltDashboard selection crosshair must carry data-export-strip=true");
  assert.ok(canvasUtilsSrc.includes('[data-export-strip="true"]'), "canvasExportUtils serializeSvgToImage must strip [data-export-strip=true]");

  // 13. Named Previous Season(s) Normalization, Range Isolation & Scope Label
  const pngExport = require(outPngExportBundle);
  const battleExport = require(outBattleLogExportBundle);
  const themeModels = require(outThemeModelsBundle);
  assert.equal(
    pngExport.formatEloExportScopeLabel("PREVIOUS_SEASON", "Daydream Destinations", "ALL LEAGUES", "Twilight Trails"),
    "Twilight Trails"
  );
  const normalizedSeasons = themeModels.normalizeGblSeasonsList([
    {
      eventID: "season-23-prev",
      name: "Previous GBL Season",
      startMs: Date.UTC(2026, 5, 1, 20, 0, 0, 0),
      endMs: Date.UTC(2026, 8, 8, 20, 0, 0, 0)
    }
  ]);
  const foreverForward = normalizedSeasons.find((s) => s.eventID === "season-23-forever-forward" || s.name === "Forever Forward");
  assert.ok(foreverForward && foreverForward.name === "Forever Forward", "Legacy Previous GBL Season must upgrade to Forever Forward");
  const twilight = normalizedSeasons.find((s) => s.eventID === "season-24-twilight-trails");
  const daydream = normalizedSeasons.find((s) => s.eventID === "season-25-daydream-destinations");
  assert.ok(twilight && daydream);
  const seasonLogs = [
    makeLog({ id: "ff-1", ts: foreverForward.startMs + 86_400_000 }),
    makeLog({ id: "tt-1", ts: twilight.startMs + 86_400_000 }),
    makeLog({ id: "dd-1", ts: daydream.startMs + 3_600_000 })
  ];
  const ffOnly = battleExport.filterBattleLogsByRange({
    entries: seasonLogs,
    rangeCode: "PREVIOUS_SEASON",
    presets: [],
    logFilterTeamId: "ALL TEAMS",
    logFilterLeague: "ALL LEAGUES",
    logFilterCpTier: "ALL",
    appCombatMode: "gbl",
    webMembershipTier: "vip",
    currentSeason: daydream,
    prevSeason: foreverForward,
    prevSeasonAll: false,
    nowMs: daydream.startMs + 10_000_000
  });
  assert.deepEqual(ffOnly.map((l) => l.id), ["ff-1"]);
  const allPrev = battleExport.filterBattleLogsByRange({
    entries: seasonLogs,
    rangeCode: "PREVIOUS_SEASON",
    presets: [],
    logFilterTeamId: "ALL TEAMS",
    logFilterLeague: "ALL LEAGUES",
    logFilterCpTier: "ALL",
    appCombatMode: "gbl",
    webMembershipTier: "vip",
    currentSeason: daydream,
    prevSeason: twilight,
    prevSeasonAll: true,
    nowMs: daydream.startMs + 10_000_000
  });
  assert.deepEqual(allPrev.map((l) => l.id), ["ff-1", "tt-1"]);
  const loggedPrevOnly = battleExport.filterPreviousSeasonsWithLogs(normalizedSeasons, daydream, seasonLogs);
  assert.deepEqual(
    loggedPrevOnly.seasonsWithLogs.map((s) => s.name),
    ["Twilight Trails", "Forever Forward"]
  );
  assert.equal(loggedPrevOnly.hasOlderUnmatchedLogs, false);

  console.log("✅ ALL 13 ELO, TILT, PNG EXPORT, SEASON FILTER, SET GRADE TREND & RANK 1-20 RAMP TS TESTS PASSED!");
} finally {
  try {
    fs.unlinkSync(outEloBundle);
  } catch {}
  try {
    fs.unlinkSync(outQualityBundle);
  } catch {}
  try {
    fs.unlinkSync(outPngExportBundle);
  } catch {}
  try {
    fs.unlinkSync(outRankRampBundle);
  } catch {}
  try {
    fs.unlinkSync(outBattleLogExportBundle);
  } catch {}
  try {
    fs.unlinkSync(outThemeModelsBundle);
  } catch {}
}
