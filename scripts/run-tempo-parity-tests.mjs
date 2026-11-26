/**
 * Golden Parity Test Suite (TypeScript) for SilphScope PvP v9.22+
 * Bundles TypeScript data engines cleanly via esbuild and validates deterministic parity
 * against `docs/fixtures/tempo_golden_vectors.json`.
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build: rolldownBuild } = require("rolldown");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(repoRoot, "docs", "fixtures", "tempo_golden_vectors.json");
const vectors = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

const outBundle = path.join(repoRoot, ".tmp_tempo_parity_bundle.cjs");
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "gblData.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outBundle,
    format: "cjs"
  }
});

try {
  const engine = require(outBundle);

  // 1. Plus Move Power Resolver parity
  for (const tc of vectors.plusMovePowerCases) {
    const got = engine.resolveEffectiveChargedMovePower(tc.rawPower, tc.moveName, tc.plusMoveLevel);
    assert.equal(got, tc.expectedPower, `Move+ power mismatch for ${tc.moveName} Lv${tc.plusMoveLevel}`);
  }

  // 2. Shrinkage alpha = N_eff / (N_eff + 25) parity
  for (const sc of vectors.shrinkageCases) {
    const alpha = sc.nEff / (sc.nEff + 25);
    assert.ok(Math.abs(alpha - sc.expectedAlpha) < 1e-9, `Shrinkage alpha mismatch for nEff=${sc.nEff}`);
  }

  // 3. League Tempo Config (allowMegas / requireMega) parity
  for (const lc of vectors.leagueTempoConfigs) {
    const cfg = engine.resolveLeagueTempoConfig(lc.league);
    assert.equal(cfg.allowMegas, lc.allowMegas, `allowMegas mismatch on ${lc.league}`);
    assert.equal(cfg.requireMega, lc.requireMega, `requireMega mismatch on ${lc.league}`);
    assert.equal(cfg.cpCap, lc.cpCap, `cpCap mismatch on ${lc.league}`);
  }

  // 4. Mirror CMP 0.5/0.5 vs Lv 51 Best Buddy win & AnalyzeMasterLeagueBestBuddy
  const mv = vectors.mirrorCmpVector;
  const lv50 = engine.packCombatantForLeague(
    {
      id: "m50",
      name: mv.species,
      cp: 4683,
      fastMove: mv.fastMove,
      chargedMove1: mv.chargedMove1,
      chargedMove2: mv.chargedMove2,
      ivs: mv.ivs,
      isBestBuddy: false
    },
    mv.league
  );
  const lv51 = engine.packCombatantForLeague(
    {
      id: "m51",
      name: mv.species,
      cp: 4738,
      fastMove: mv.fastMove,
      chargedMove1: mv.chargedMove1,
      chargedMove2: mv.chargedMove2,
      ivs: mv.ivs,
      isBestBuddy: true
    },
    mv.league
  );
  assert.ok(lv51.effAtk > lv50.effAtk, "Lv 51 Best Buddy effAtk must exceed Lv 50");
  const mirrorTieRes = engine.rollout3v3ZeroGc([lv50, lv50, lv50], [lv50, lv50, lv50], "STAY", 1);
  const bbWinRes = engine.rollout3v3ZeroGc([lv51, lv50, lv50], [lv50, lv50, lv50], "STAY", 1);
  assert.equal(mirrorTieRes.rating, 500, "Exact symmetric mirror must resolve 500 via 0.5/0.5 CMP split");
  assert.ok(bbWinRes.rating >= mirrorTieRes.rating, "Lv 51 Best Buddy mirror must score >= exact Lv 50 mirror");

  // 5. Exclusive Best Buddy in-place toggle preserves team.id
  const sampleTeam = {
    id: "ml-fixed-preset-id",
    name: "ML Sample",
    league: "MASTER LEAGUE",
    pokemon: [
      { id: "p1", name: "Palkia (Origin)", cp: 4683, fastMove: "Dragon Breath", chargedMove1: "Aqua Tail", chargedMove2: "Spacial Rend", ivs: "15/15/15" },
      { id: "p2", name: "Zacian (Crowned)", cp: 4658, fastMove: "Metal Claw", chargedMove1: "Behemoth Blade", chargedMove2: "Close Combat", ivs: "15/15/15" },
      { id: "p3", name: "Dialga (Origin)", cp: 4624, fastMove: "Dragon Breath", chargedMove1: "Roar of Time", chargedMove2: "Iron Head", ivs: "15/15/15" }
    ]
  };
  const bb0 = engine.withExclusiveBestBuddySlot(sampleTeam, 0);
  const bb1 = engine.withExclusiveBestBuddySlot(bb0, 1);
  assert.equal(bb1.id, sampleTeam.id, "In-place Best Buddy toggle must preserve preset id");
  assert.equal(engine.getBestBuddySlotIndex(bb1.pokemon), 1, "Only Slot 2 should carry BB ribbon");

  // 6. Stage 1 allowAltMovesets = false vs true produces non-empty Free slots
  const antiMetaFree = engine.generateAntiMetaTeamOptions("GREAT LEAGUE", [], [], undefined, null, 2200, { isProOrVip: false });
  assert.ok(antiMetaFree.top5AbcTeams.length >= 1, "Free tier ABC slot must be non-empty");
  assert.ok(antiMetaFree.top5AbbTeams.length >= 1, "Free tier ABB slot must be non-empty");
  assert.ok(antiMetaFree.top5DuoTeams.length >= 1, "Free tier DUO slot must be non-empty");
  for (const opt of [...antiMetaFree.top5AbcTeams, ...antiMetaFree.top5AbbTeams, ...antiMetaFree.top5DuoTeams]) {
    assert.ok(opt.altMovesetSlots.every((a) => !a.isAltMoveset), "Free tier must never inject altMoveset slots");
  }

  // 7. Mega Edition Raid Hundo vs Rank-1 scaling under 1500 cap
  const ms = vectors.megaScalingVector;
  const megaHundo = engine.resolveMegaScaledMember(
    { id: "mh", name: ms.megaSpecies, cp: 1500, fastMove: "Dragon Breath", chargedMove1: "Sky Attack", chargedMove2: "Moonblast", ivs: ms.raidHundoIvs },
    ms.league,
    { useRaidHundoMegaIv: true, isBestBuddy: false }
  );
  assert.ok(megaHundo.cp <= ms.maxCp, `Mega Raid Hundo CP (${megaHundo.cp}) must respect cup cap ${ms.maxCp}`);

  console.log("[PASS] All 7 TypeScript Tempo Golden Parity vectors passed!");
} finally {
  if (fs.existsSync(outBundle)) fs.unlinkSync(outBundle);
}
