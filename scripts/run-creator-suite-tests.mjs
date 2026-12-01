/**
 * Creator & Sharing Suite (#8 Team Cards + GBL Wrapped & #6 9:16 Clip) Unit & Parity Tests
 * Bundles `src/data/creatorCardsAnalytics.ts` via rolldown and validates deterministic codec & analytics outputs.
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build: rolldownBuild } = require("rolldown");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outBundle = path.join(repoRoot, ".tmp_creator_suite_bundle.cjs");

await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "creatorCardsAnalytics.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outBundle,
    format: "cjs"
  }
});

try {
  const creator = require(outBundle);

  // 1. Clean League labels must strip CP suffixes cleanly
  assert.equal(creator.cleanCreatorLeagueLabel("Great League (1500)"), "Great League");
  assert.equal(creator.cleanCreatorLeagueLabel("Master League (10000)"), "Master League");
  assert.equal(creator.cleanCreatorLeagueLabel("Battle Frontier (Spectral) (1500)"), "BF (Spectral)");

  // 2. Shadow short notation (S_Species)
  assert.equal(creator.formatShadowShortName("Shadow Feraligatr"), "S_Feraligatr");
  assert.equal(creator.formatShadowShortName("Drapion (Shadow)"), "S_Drapion");
  assert.equal(creator.formatShadowShortName("Clodsire", true), "S_Clodsire");
  assert.equal(creator.formatShadowShortName("Azumarill", false), "Azumarill");
  assert.equal(creator.formatShadowShortName("S_Feraligatr"), "S_Feraligatr");

  // 3. ?team= Deep-Link Codec Round-Trip (preserves Shadow, Best Buddy Lv51, Move+, IVs, CP)
  const samplePreset = {
    id: "test-gl-1",
    name: "Fera Dual Dark",
    league: "GREAT LEAGUE",
    archetype: "ABB",
    topMetaWinsCount: 19,
    topMetaTargetsTotal: 25,
    machineAggBr: 615,
    pokemon: [
      {
        id: "p1",
        name: "Shadow Feraligatr",
        cp: 1499,
        fastMove: "Shadow Claw",
        chargedMove1: "Hydro Cannon",
        chargedMove2: "Ice Beam",
        ivs: "0/15/13",
        isBestBuddy: true,
        plusMoveLevel: 4
      },
      {
        id: "p2",
        name: "Sableye",
        cp: 1495,
        fastMove: "Shadow Claw",
        chargedMove1: "Foul Play",
        chargedMove2: "Power Gem",
        ivs: "0/15/15"
      },
      {
        id: "p3",
        name: "Mandibuzz",
        cp: 1500,
        fastMove: "Snarl",
        chargedMove1: "Aerial Ace",
        chargedMove2: "Dark Pulse",
        ivs: "2/15/15"
      }
    ]
  };
  const compact = creator.encodeCompactTeamImportString(samplePreset);
  assert.ok(compact.startsWith("gl|S_Feraligatr~"), `Unexpected compact prefix: ${compact}`);
  assert.ok(compact.includes("~1~4~1499;"), `Must encode bb=1, plus=4, cp=1499: ${compact}`);

  const shareUrl = creator.buildTeamShareUrl(samplePreset);
  assert.ok(shareUrl.startsWith("https://silphscopepvp.com/?view=teams&team="), "Share URL must target silphscopepvp.com/?view=teams&team=");

  const decodedFromUrl = creator.decodeCompactTeamImportString(shareUrl);
  assert.ok(decodedFromUrl, "Must decode team cleanly from full ?team= URL");
  assert.equal(decodedFromUrl.league, "GREAT LEAGUE");
  assert.equal(decodedFromUrl.slots.length, 3);
  assert.equal(decodedFromUrl.slots[0].name, "Shadow Feraligatr");
  assert.equal(decodedFromUrl.slots[0].isShadow, true);
  assert.equal(decodedFromUrl.slots[0].cp, 1499);
  assert.equal(decodedFromUrl.slots[0].isBestBuddy, true);
  assert.equal(decodedFromUrl.slots[0].plusMoveLevel, 4);
  assert.equal(decodedFromUrl.slots[0].chargedMove1, "Hydro Cannon");
  assert.equal(decodedFromUrl.slots[0].chargedMove2, "Ice Beam");
  assert.equal(decodedFromUrl.slots[2].name, "Mandibuzz");
  assert.equal(decodedFromUrl.slots[2].isShadow, false);

  // 4. Clutch Highlight Auto-Anchor Window (max |deltaFog|)
  const clutch = creator.computeClutchHighlightWindow(110, [
    { timeSec: 22.0, deltaFog: 0.14, headline: "Good Bail Swap @ 22s" },
    { timeSec: 68.5, deltaFog: -0.44, headline: "Brilliant Catch on Hydro Cannon" },
    { timeSec: 94.0, deltaFog: 0.18, headline: "Closer Sweep" }
  ]);
  assert.ok(
    clutch.anchorSec === 68.5 && clutch.startSec < 68.5 && clutch.endSec > 68.5,
    "Clutch highlight window must center around max |deltaFog| inflection at 68.5s"
  );
  assert.ok(clutch.endSec - clutch.startSec >= 10 && clutch.endSec - clutch.startSec <= 25);
  assert.ok(clutch.headline.includes("Brilliant Catch on Hydro Cannon"), `Unexpected headline: ${clutch.headline}`);

  // 5. hideNames IGN privacy geometry stays restricted to Trainer handle band
  const activeIgnRects = [
    creator.HIDE_NAMES_IGN_NORMALIZED_RECTS.activeLeft,
    creator.HIDE_NAMES_IGN_NORMALIZED_RECTS.activeRight
  ];
  assert.equal(activeIgnRects.length, 2);
  for (const r of activeIgnRects) {
    assert.ok(r && r.y >= 0.115 && r.y + r.h <= 0.155, "IGN blur must stay within y in [0.118, 0.150] below shields/nameplates");
  }

  // 6. Team Card Summary & GBL Wrapped Summary metrics
  const mockLogs = [
    {
      id: "b1",
      timestampMs: 1700000000000,
      league: "GREAT LEAGUE",
      presetId: "test-gl-1",
      userTeamName: "Fera Dual Dark",
      userPokemon: ["Shadow Feraligatr", "Sableye", "Mandibuzz"],
      opponents: ["Lickitung", "Medicham", "Carbink"],
      result: "WIN",
      firstSwapActor: "USER",
      userElo: 2510,
      coachAudit: {
        schemaVer: 2,
        moveTiming: {
          grade: "S",
          optimalOrTacticalPct: 92,
          optimalCount: 5,
          tacticalOverrideCount: 0,
          leakThrowCount: 0,
          eligibleCount: 5,
          unverifiedCount: 0,
          avoidableTurnsLeaked: 0,
          freeTurnsDenied: 0,
          throws: []
        },
        winProbCurve: [],
        inflections: []
      }
    },
    {
      id: "b2",
      timestampMs: 1700000300000,
      league: "GREAT LEAGUE",
      presetId: "test-gl-1",
      userTeamName: "Fera Dual Dark",
      userPokemon: ["Shadow Feraligatr", "Sableye", "Mandibuzz"],
      opponents: ["Lickitung", "Talonflame", "Azumarill"],
      result: "LOSS",
      firstSwapActor: "OPP",
      userElo: 2495
    },
    {
      id: "b3",
      timestampMs: 1700000600000,
      league: "GREAT LEAGUE",
      presetId: "test-gl-1",
      userTeamName: "Fera Dual Dark",
      userPokemon: ["Shadow Feraligatr", "Sableye", "Mandibuzz"],
      opponents: ["Dedenne", "Azumarill", "Clodsire"],
      result: "WIN",
      firstSwapActor: "USER",
      userElo: 2530
    }
  ];

  const cardSummary = creator.buildTeamCardSummary(samplePreset, mockLogs, null);
  assert.equal(cardSummary.leagueLabel, "Great League");
  assert.equal(cardSummary.wins, 2);
  assert.equal(cardSummary.losses, 1);
  assert.equal(cardSummary.avgExecGrade, "S");
  assert.equal(cardSummary.slots[0].displayName, "S_Feraligatr");
  assert.equal(cardSummary.coreCoveragePct, 76);

  console.log("✅ All Creator & Sharing Suite JS/TS parity checks passed!");
} finally {
  if (fs.existsSync(outBundle)) fs.rmSync(outBundle, { force: true });
}
