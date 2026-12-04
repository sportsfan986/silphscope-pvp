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
const outBqBundle = path.join(repoRoot, ".tmp_tempo_bq_bundle.cjs");
const outEloBundle = path.join(repoRoot, ".tmp_tempo_elo_bundle.cjs");
const outModelsBundle = path.join(repoRoot, ".tmp_tempo_models_bundle.cjs");
const outSyncBundle = path.join(repoRoot, ".tmp_tempo_sync_bundle.cjs");
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "gblData.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outBundle,
    format: "cjs"
  }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "battleQuality.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outBqBundle,
    format: "cjs"
  }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "eloTiltAnalytics.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outEloBundle,
    format: "cjs"
  }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "components", "AppThemeAndModels.tsx"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outModelsBundle,
    format: "cjs"
  }
});
await rolldownBuild({
  input: path.join(repoRoot, "src", "data", "teamSyncReconciler.ts"),
  platform: "node",
  logLevel: "silent",
  output: {
    file: outSyncBundle,
    format: "cjs"
  }
});

try {
  const engine = require(outBundle);
  const bq = require(outBqBundle);
  const eloEng = require(outEloBundle);
  const models = require(outModelsBundle);
  const syncRec = require(outSyncBundle);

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

  // 8. v9.31 ABC vs ABB Structural Boundaries (zero shared SE weakness on ABC backline)
  const weakSetOf = (spName) => {
    const meta = engine.findPokemonByName(spName);
    const types = meta?.types || [];
    const ALL_18 = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
    return ALL_18.filter((atk) => engine.getTypeMultiplier(atk, types) > 1.1);
  };
  const mlPro = engine.generateAntiMetaTeamOptions("MASTER LEAGUE", [], [], undefined, null, 2200, { isProOrVip: true });
  const glPro = engine.generateAntiMetaTeamOptions("GREAT LEAGUE", [], [], undefined, null, 2200, { isProOrVip: true });
  for (const res of [mlPro, glPro]) {
    for (const abc of res.top5AbcTeams) {
      const wB = weakSetOf(abc.pokemon[1].name);
      const wC = weakSetOf(abc.pokemon[2].name);
      const sharedBc = wB.filter((t) => wC.includes(t));
      assert.equal(sharedBc.length, 0, `ABC ${abc.pokemon.map((p) => p.name).join("/")} must not share backline weakness (${sharedBc.join(",")})`);
    }
    for (const abb of res.top5AbbTeams) {
      assert.ok(abb.sharedWeaknesses.length >= 1, `ABB ${abb.pokemon.map((p) => p.name).join("/")} must have >=1 shared backline weakness`);
    }
  }

  // 9. v9.31-v9.32 5-Slot / Arch & Strict 15/15 Unordered Trio Disjointness + Pair Cap <= 2
  assert.equal(mlPro.top5AbcTeams.length, 5, "ML Pro must emit 5 ABC slots");
  assert.equal(mlPro.top5AbbTeams.length, 5, "ML Pro must emit 5 ABB slots");
  assert.equal(mlPro.top5DuoTeams.length, 5, "ML Pro must emit 5 DUO slots");
  const mlSlots = new Set(mlPro.top5AbcTeams.map((t) => t.tempoSlot));
  for (const reqSlot of ["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"]) {
    assert.ok(mlSlots.has(reqSlot), `ML Pro ABC missing slot ${reqSlot}`);
  }
  const mlAll15 = [...mlPro.top5AbcTeams, ...mlPro.top5AbbTeams, ...mlPro.top5DuoTeams];
  const unorderedMl = new Set(mlAll15.map((t) => t.pokemon.map((p) => p.name.toLowerCase()).sort().join("|")));
  assert.equal(unorderedMl.size, 15, `Expected 15/15 unique unordered ML trios across all archetypes, got ${unorderedMl.size}`);
  for (const archTeams of [mlPro.top5AbcTeams, mlPro.top5AbbTeams, mlPro.top5DuoTeams]) {
    const pairCounts = new Map();
    for (const card of archTeams) {
      const names = card.pokemon.map((p) => p.name.toLowerCase());
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
        const pk = names[i] <= names[j] ? `${names[i]}|${names[j]}` : `${names[j]}|${names[i]}`;
        const next = (pairCounts.get(pk) || 0) + 1;
        pairCounts.set(pk, next);
        assert.ok(next <= 2, `Pair ${pk} exceeded cap of 2 in ${card.archetype}: count=${next}`);
      }
    }
  }

  // 10. v9.31 4-Gate HIT_AND_RUN Self-Debuff Check
  const primLead = engine.packCombatantForLeague(
    { id: "prim", name: "Primarina", cp: 3618, fastMove: "Waterfall", chargedMove1: "Hydro Cannon", chargedMove2: "Moonblast", ivs: "15/15/15" },
    "MASTER LEAGUE"
  );
  const grLead = engine.packCombatantForLeague(
    { id: "gr", name: "Groudon", cp: 4652, fastMove: "Mud Shot", chargedMove1: "Precipice Blades", chargedMove2: "Fire Punch", ivs: "15/15/15" },
    "MASTER LEAGUE"
  );
  const zacLead = engine.packCombatantForLeague(
    { id: "zac", name: "Zacian (Crowned)", cp: 4658, fastMove: "Metal Claw", chargedMove1: "Behemoth Blade", chargedMove2: "Close Combat", ivs: "15/15/15" },
    "MASTER LEAGUE"
  );
  assert.equal(engine.rollout3v3ZeroGc([primLead, lv50, lv50], [lv50, lv50, lv50], "HIT_AND_RUN", 1).rating, 0, "Primarina lacks self-debuff nuke for HIT_AND_RUN");
  assert.equal(engine.rollout3v3ZeroGc([grLead, lv50, lv50], [lv50, lv50, lv50], "HIT_AND_RUN", 1).rating, 0, "Groudon lacks self-debuff nuke for HIT_AND_RUN");
  assert.ok(engine.rollout3v3ZeroGc([zacLead, lv50, lv50], [lv50, lv50, lv50], "HIT_AND_RUN", 1).rating > 0, "Zacian w/ Close Combat must be eligible for HIT_AND_RUN");

  // 11. v9.31-v9.33 Calibrated sFinal Monotonicity (Slot 1 >= Slots 2..4; #5 Spice unclamped) & Sim Win % & Tactical Cues
  for (const res of [mlPro, glPro]) {
    for (const archList of [res.top5AbcTeams, res.top5AbbTeams, res.top5DuoTeams]) {
      const topScore = archList[0].simEv ?? archList[0].machineAggBr;
      for (const item of archList) {
        const curScore = item.simEv ?? item.machineAggBr;
        if (item.tempoSlot !== "SPICE") {
          assert.ok(topScore >= curScore, `Best Overall Sim EV (${topScore}) must be >= ${item.tempoSlot} (${curScore})`);
        }
        assert.ok(item.simWinPct > 0 && item.simWinPct < 100, `Expected valid simWinPct on ${item.id}, got ${item.simWinPct}`);
        if (item.leadPlaybook) {
          for (const pb of item.leadPlaybook) {
            assert.ok(pb.note && pb.note.trim().length > 0, `Expected non-empty tactical note on ${item.id} vs ${pb.oppLead}`);
          }
        }
      }
    }
  }

  // 12. v9.32 Dynamic Spacial Rend Baseline + Non-Hardcoded Tech Expansion + Built Roster Legacy Ownership
  const mlPalkia = engine.generateAntiMetaTeamOptions("MASTER LEAGUE", ["Palkia (Origin)"], [], undefined, null, 2200, { isProOrVip: true });
  const bestPalkiaCard = mlPalkia.top5AbcTeams[0];
  const palkiaMember = bestPalkiaCard.pokemon.find((p) => p.name === "Palkia (Origin)");
  assert.ok(palkiaMember, "Featured Palkia (Origin) must appear in Best Overall ABC");
  const palkiaChargedSet = new Set([palkiaMember.chargedMove1.toLowerCase(), palkiaMember.chargedMove2.toLowerCase()]);
  assert.ok(palkiaChargedSet.has("spacial rend") && palkiaChargedSet.has("aqua tail"), `ML #1 Palkia (Origin) must dynamically keep Aqua Tail + Spacial Rend, got ${[...palkiaChargedSet].join(" + ")}`);

  const mlMetaList = mlPalkia.top25MetaNames.map((name, idx) => ({
    name,
    weight: 1 / mlPalkia.top25MetaNames.length,
    roleLeadWeight: 1 / mlPalkia.top25MetaNames.length,
    roleSwapWeight: 1 / mlPalkia.top25MetaNames.length,
    roleCloserWeight: 1 / mlPalkia.top25MetaNames.length,
    rank: idx + 1
  }));
  const stage1Alt = engine.buildStage1CandidatePool({
    league: "MASTER LEAGUE",
    isProOrVip: true,
    featuredPokemon: ["Palkia (Origin)", "Necrozma (Dusk Mane)"],
    metaTargets: mlMetaList
  });
  assert.ok(
    stage1Alt.nodes.some((n) => n.name === "Palkia (Origin)" && n.isAltMoveset && [n.member.chargedMove1.toLowerCase(), n.member.chargedMove2.toLowerCase()].includes("fire blast")),
    "Stage 1 must dynamically expand Fire Blast surprise coverage on Palkia (Origin)"
  );
  assert.ok(
    stage1Alt.nodes.some((n) => n.name === "Necrozma (Dusk Mane)" && n.isAltMoveset),
    "Stage 1 must dynamically expand non-hardcoded alt/tech coverage on Necrozma (Dusk Mane)"
  );

  const builtNonLegacyPalkia = {
    id: "owned-palkia-no-sr",
    speciesName: "Palkia (Origin)",
    isShadow: false,
    atkIv: 15,
    defIv: 14,
    staIv: 15,
    ivs: "15/14/15",
    league: "MASTER LEAGUE",
    cpCap: 10000,
    cp: 4660,
    level: 50,
    isBestBuddy: false,
    fastMove: "Dragon Breath",
    chargedMove1: "Aqua Tail",
    chargedMove2: "Fire Blast",
    updatedAt: Date.now()
  };
  const stage1Built = engine.buildStage1CandidatePool({
    league: "MASTER LEAGUE",
    isProOrVip: true,
    featuredPokemon: ["Palkia (Origin)"],
    metaTargets: mlMetaList,
    builtRoster: [builtNonLegacyPalkia]
  });
  const ownedStd = stage1Built.nodes.find((n) => n.name === "Palkia (Origin)" && !n.isAltMoveset && !n.isLegacyUpgradeTarget);
  const upgradeTarget = stage1Built.nodes.find((n) => n.name === "Palkia (Origin)" && n.isLegacyUpgradeTarget);
  assert.ok(ownedStd && ownedStd.builtPokemonId === builtNonLegacyPalkia.id, "Owned non-legacy Palkia must bind builtPokemonId dynamically");
  assert.ok(upgradeTarget && upgradeTarget.member.chargedMove1 && [upgradeTarget.member.chargedMove1.toLowerCase(), upgradeTarget.member.chargedMove2.toLowerCase()].includes("spacial rend"), "Ideal Spacial Rend legacy upgrade node must also be synthesized");

  // 13. v9.32 Functional DUO Boundaries & Opponent Stay-In Perspective Fix (Groudon vs Zacian/Ho-Oh)
  const dialgaNode = stage1Alt.nodes.find((n) => n.name === "Dialga (Origin)" && !n.isAltMoveset);
  const metagrossNode = stage1Alt.nodes.find((n) => n.name === "Metagross" && !n.isAltMoveset);
  const palkiaStdNode = stage1Alt.nodes.find((n) => n.name === "Palkia (Origin)" && !n.isAltMoveset);
  if (dialgaNode && metagrossNode && palkiaStdNode) {
    assert.equal(engine.isValidDuoStructure(dialgaNode, metagrossNode, palkiaStdNode, mlMetaList, false), false, "DUO must reject Dialga-O + Metagross ABA shared Ground weakness");
  }
  for (const duo of mlPro.top5DuoTeams) {
    const sh12 = weakSetOf(duo.pokemon[0].name).filter((w) => weakSetOf(duo.pokemon[1].name).includes(w));
    const sh13 = weakSetOf(duo.pokemon[0].name).filter((w) => weakSetOf(duo.pokemon[2].name).includes(w));
    assert.equal(sh12.length, 0, `DUO Lead & Safe Swap (${duo.pokemon[0].name} / ${duo.pokemon[1].name}) must share 0 SE weaknesses`);
    assert.equal(sh13.length, 0, `DUO Outers (${duo.pokemon[0].name} / ${duo.pokemon[2].name}) must share 0 SE weaknesses`);
  }

  const s1Groudon = engine.buildStage1CandidatePool({
    league: "MASTER LEAGUE",
    isProOrVip: false,
    featuredPokemon: ["Groudon", "Keldeo (Resolute)", "Necrozma (Dusk Mane)"],
    metaTargets: mlMetaList
  });
  const gNode = s1Groudon.nodes.find((n) => n.name === "Groudon");
  const kNode = s1Groudon.nodes.find((n) => n.name === "Keldeo (Resolute)");
  const nNode = s1Groudon.nodes.find((n) => n.name === "Necrozma (Dusk Mane)");
  if (gNode && kNode && nNode) {
    const deepRes = engine.evaluateTrioDeepFogOfWar(
      {
        id: "test-groudon-keldeo-dm",
        archetype: "ABC",
        tempoSlot: "BEST_OVERALL",
        league: "MASTER LEAGUE",
        slots: [gNode, kNode, nNode],
        stage1Score: 600,
        zBeat: 0.5,
        zPace: 0.5,
        zBulk: 0.5,
        leadEv: gNode.metaEv1v1,
        swapEv: kNode.metaEv1v1,
        closerEv: nNode.metaEv1v1
      },
      s1Groudon.coreDist
    );
    for (const row of deepRes.leadPlaybook) {
      if (/zacian|ho-oh/i.test(row.oppLead)) {
        assert.notEqual(row.action, "PIVOT", `Winning/even Groudon lead vs ${row.oppLead} must never pivot into counter Keldeo-R`);
      }
      assert.ok(row.note && row.note.trim().length > 0, `Playbook row vs ${row.oppLead} must include tactical note`);
    }
  }

  // 14. v9.33 Cross-League Polish: Unclamped Sort, Slot Immutability, Canonical Movesets, Pair Diversity & Triple-Weak ABB/DUO Gates
  const ulPro = engine.generateAntiMetaTeamOptions("ULTRA LEAGUE", [], [], undefined, null, 2200, { isProOrVip: true });
  assert.equal(engine.getCanonicalDex("Morpeko"), 877, "Morpeko must normalize to dex 877");
  assert.equal(engine.getCanonicalDex("Morpeko (Full Belly)"), 877, "Morpeko (Full Belly) must normalize to dex 877");

  const blastoiseRec = engine.getRecommendedMovesForPokemon("Blastoise", "GREAT LEAGUE");
  assert.ok(blastoiseRec && blastoiseRec.fastMove === "Rollout", `Blastoise must default to Rollout, got ${blastoiseRec?.fastMove}`);
  const cramorantRec = engine.getRecommendedMovesForPokemon("Cramorant", "GREAT LEAGUE");
  assert.ok(cramorantRec && cramorantRec.fastMove === "Wing Attack", `Cramorant must default to Wing Attack, got ${cramorantRec?.fastMove}`);
  const sNineRec = engine.getRecommendedMovesForPokemon("Shadow Ninetales", "GREAT LEAGUE");
  assert.ok(
    sNineRec && sNineRec.fastMove === "Fire Spin" && [sNineRec.chargedMove1, sNineRec.chargedMove2].includes("Weather Ball (Fire)"),
    `Shadow Ninetales must default to Fire Spin + Weather Ball (Fire), got ${sNineRec?.fastMove} + ${sNineRec?.chargedMove1}/${sNineRec?.chargedMove2}`
  );
  const mimikyuPool = engine.getAvailableMovePoolForPokemon("Mimikyu", "GREAT LEAGUE");
  assert.ok(
    !mimikyuPool.chargedMoves.some((m) => m.name.toLowerCase() === "thunder"),
    "Mimikyu move pool must not include illegal Thunder"
  );

  for (const [lgName, resObj] of [["MASTER LEAGUE", mlPro], ["ULTRA LEAGUE", ulPro], ["GREAT LEAGUE", glPro]]) {
    const isMl = lgName === "MASTER LEAGUE";
    const globalPairCounts = new Map();
    const minWin = isMl ? 50.0 : 48.0;
    const all15 = [...resObj.top5AbcTeams, ...resObj.top5AbbTeams, ...resObj.top5DuoTeams];
    const unorderedSigs = new Set(all15.map((c) => c.pokemon.map((p) => engine.getCanonicalDex(p.name)).sort((a, b) => a - b).join(",")));
    assert.equal(unorderedSigs.size, all15.length, `${lgName}: all emitted trios must be unique across archetypes`);

    for (const archList of [resObj.top5AbcTeams, resObj.top5AbbTeams, resObj.top5DuoTeams]) {
      const coreCards = archList.slice(0, Math.min(4, archList.length)).filter((c) => c.tempoSlot !== "SPICE");
      for (let i = 1; i < coreCards.length; i++) {
        const prevSc = coreCards[i - 1].simEv ?? coreCards[i - 1].machineAggBr;
        const curSc = coreCards[i].simEv ?? coreCards[i].machineAggBr;
        assert.ok(
          prevSc >= curSc,
          `${lgName} ${coreCards[i].archetype} #${i} (${prevSc}) must be >= #${i + 1} (${curSc})`
        );
      }
      if (archList.length >= 4) {
        const distinctScores = new Set(archList.map((c) => c.simEv ?? c.machineAggBr));
        assert.ok(distinctScores.size >= 2, `${lgName} ${archList[0].archetype} scores must not clamp all cards to one value (${[...distinctScores].join(",")})`);
      }

      const archCoreDexCounts = new Map();
      const archAllDexCounts = new Map();
      const archPairCounts = new Map();
      for (const card of archList) {
        const isCore = card.tempoSlot !== "SPICE";
        if (isCore) {
          assert.ok(card.simWinPct >= minWin, `${lgName} ${card.id} simWinPct (${card.simWinPct}%) must be >= ${minWin}%`);
        }
        const dexs = card.pokemon.map((p) => engine.getCanonicalDex(p.name));
        for (let idx = 0; idx < 3; idx++) {
          const d = dexs[idx];
          const nextAll = (archAllDexCounts.get(d) || 0) + 1;
          archAllDexCounts.set(d, nextAll);
          assert.ok(nextAll <= 4, `${lgName} ${card.archetype} dex ${d} appeared ${nextAll} times across #1-#5 (max 4)`);
          if (isCore) {
            const nextCore = (archCoreDexCounts.get(d) || 0) + 1;
            archCoreDexCounts.set(d, nextCore);
            assert.ok(nextCore <= 3, `${lgName} ${card.archetype} dex ${d} appeared ${nextCore} times across #1-#4 (max 3)`);
            if (isMl) {
              assert.notEqual(card.pokemon[idx].name, "Palkia", "Open ML #1-#4 must prefer Palkia (Origin) over base Palkia");
              assert.ok(
                card.pokemon[idx].name !== "Gyarados" && card.pokemon[idx].name !== "Swampert",
                `Open ML #1-#4 must exclude non-Mega sub-cap filler (${card.pokemon[idx].name})`
              );
            }
          }
          const altInfo = card.altMovesetSlots?.[idx];
          if (altInfo) {
            assert.equal(card.pokemon[idx].name, altInfo.pokemonName, `${lgName} ${card.id} slot ${idx} species/alt mismatch`);
            if (isMl) {
              assert.ok(
                card.pokemon[idx].chargedMove1.toLowerCase() !== "return" && card.pokemon[idx].chargedMove2.toLowerCase() !== "return",
                `${lgName} ${card.id} must never emit Return`
              );
            }
          }
        }
        for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
          const pk = dexs[i] <= dexs[j] ? `${dexs[i]}|${dexs[j]}` : `${dexs[j]}|${dexs[i]}`;
          const nextA = (archPairCounts.get(pk) || 0) + 1;
          archPairCounts.set(pk, nextA);
          assert.ok(nextA <= 2, `${lgName} ${card.archetype} pair ${pk} exceeded 2 (${nextA})`);
          const nextG = (globalPairCounts.get(pk) || 0) + 1;
          globalPairCounts.set(pk, nextG);
          assert.ok(nextG <= 3, `${lgName} global pair ${pk} exceeded 3 (${nextG})`);
        }
      }
    }
  }

  // Verify ABB triple-weakness block (Ampharos + Tinkaton + Melmetal) and DUO shared-type Pivot block (Politoed + Tinkaton + Florges)
  const glTargets = glPro.top25MetaNames.map((name, idx) => ({
    name,
    weight: 1 / glPro.top25MetaNames.length,
    roleLeadWeight: 1 / glPro.top25MetaNames.length,
    roleSwapWeight: 1 / glPro.top25MetaNames.length,
    roleCloserWeight: 1 / glPro.top25MetaNames.length,
    rank: idx + 1
  }));
  const glCheckPool = engine.buildStage1CandidatePool({
    league: "GREAT LEAGUE",
    isProOrVip: false,
    featuredPokemon: ["Ampharos", "Tinkaton", "Melmetal"],
    metaTargets: glTargets
  });
  const amphNode = glCheckPool.nodes.find((n) => n.name === "Ampharos");
  const tinkNode = glCheckPool.nodes.find((n) => n.name === "Tinkaton");
  const melmNode = glCheckPool.nodes.find((n) => n.name === "Melmetal");
  if (amphNode && tinkNode && melmNode) {
    assert.equal(engine.isValidAbbStructure(amphNode, tinkNode, melmNode, glTargets), false, "ABB must reject triple-Ground-weak Ampharos + Tinkaton + Melmetal");
  }
  const ulTargets = ulPro.top25MetaNames.map((name, idx) => ({
    name,
    weight: 1 / ulPro.top25MetaNames.length,
    roleLeadWeight: 1 / ulPro.top25MetaNames.length,
    roleSwapWeight: 1 / ulPro.top25MetaNames.length,
    roleCloserWeight: 1 / ulPro.top25MetaNames.length,
    rank: idx + 1
  }));
  const ulCheckPool = engine.buildStage1CandidatePool({
    league: "ULTRA LEAGUE",
    isProOrVip: false,
    featuredPokemon: ["Politoed", "Tinkaton", "Florges"],
    metaTargets: ulTargets
  });
  const poliNode = ulCheckPool.nodes.find((n) => n.name === "Politoed");
  const tinkUlNode = ulCheckPool.nodes.find((n) => n.name === "Tinkaton");
  const florgesNode = ulCheckPool.nodes.find((n) => n.name === "Florges");
  if (poliNode && tinkUlNode && florgesNode) {
    assert.equal(engine.isValidDuoStructure(poliNode, tinkUlNode, florgesNode, ulTargets, false), false, "DUO must reject shared-Fairy Politoed / Tinkaton / Florges");
  }

  // 15. v9.34 Polish: Zygarde Complete in UL/ML, Xerneas SE non-debuff HIT&RUN suppression, Mega display unification & Kyog/Shadow Kyogre separation
  const zygMl = engine.getRecommendedMovesForPokemon("Zygarde", "MASTER LEAGUE");
  const zygUl = engine.getRecommendedMovesForPokemon("Zygarde", "ULTRA LEAGUE");
  const zygGl = engine.getRecommendedMovesForPokemon("Zygarde", "GREAT LEAGUE");
  const zyg50 = engine.getRecommendedMovesForPokemon("Zygarde (50% Forme)", "MASTER LEAGUE");
  const zyg10 = engine.getRecommendedMovesForPokemon("Zygarde (10% Forme)", "GREAT LEAGUE");
  assert.ok(zygMl && zygMl.name === "Zygarde (Complete)" && zygMl.cp > 4000, `Bare Zygarde in ML must resolve to Zygarde (Complete) CP>4000, got ${zygMl?.name} CP=${zygMl?.cp}`);
  assert.ok(zygUl && zygUl.name === "Zygarde (Complete)" && zygUl.cp > 2300, `Bare Zygarde in UL must resolve to Zygarde (Complete), got ${zygUl?.name} CP=${zygUl?.cp}`);
  assert.ok(zygGl && zygGl.name === "Zygarde (50% Forme)", `Bare Zygarde in GL must pick highest GL-ranked form (50% Forme offline), got ${zygGl?.name}`);
  assert.ok(zyg50 && zyg50.name === "Zygarde (50% Forme)", `Explicit Zygarde (50% Forme) must stay 50%, got ${zyg50?.name}`);
  assert.ok(zyg10 && zyg10.name === "Zygarde (10% Forme)", `Explicit Zygarde (10% Forme) must stay 10%, got ${zyg10?.name}`);

  const s1Xerneas = engine.buildStage1CandidatePool({
    league: "MASTER LEAGUE",
    isProOrVip: false,
    featuredPokemon: ["Xerneas", "Lunala", "Ho-Oh"],
    metaTargets: [
      { name: "Palkia (Origin)", weight: 0.25, roleLeadWeight: 0.25, roleSwapWeight: 0.2, roleCloserWeight: 0.2, rank: 1 },
      ...mlMetaList.filter((t) => t.name !== "Palkia (Origin)")
    ]
  });
  const xNode = s1Xerneas.nodes.find((n) => n.name === "Xerneas");
  const lNode = s1Xerneas.nodes.find((n) => n.name === "Lunala");
  const hNode = s1Xerneas.nodes.find((n) => n.name === "Ho-Oh");
  if (xNode && lNode && hNode) {
    const deepXern = engine.evaluateTrioDeepFogOfWar(
      {
        id: "test-xerneas-palkia-hr",
        archetype: "ABB",
        tempoSlot: "BEATDOWN",
        league: "MASTER LEAGUE",
        slots: [xNode, lNode, hNode],
        stage1Score: 600,
        zBeat: 0.5,
        zPace: 0.5,
        zBulk: 0.5,
        leadEv: xNode.metaEv1v1,
        swapEv: lNode.metaEv1v1,
        closerEv: hNode.metaEv1v1
      },
      s1Xerneas.coreDist
    );
    const vsPalkia = deepXern.leadPlaybook.find((r) => r.oppLead === "Palkia (Origin)");
    assert.ok(vsPalkia && vsPalkia.action !== "HIT_AND_RUN", `Xerneas carrying SE Moonblast vs Palkia (Origin) must suppress HIT_AND_RUN, got ${vsPalkia?.action}`);
  }
  const palkiaPacked = engine.packCombatantForLeague(
    { id: "t-po", name: "Palkia (Origin)", cp: 4683, fastMove: "Dragon Breath", chargedMove1: "Aqua Tail", chargedMove2: "Spacial Rend", ivs: "15/15/15" },
    "MASTER LEAGUE"
  );
  const zacianPacked = engine.packCombatantForLeague(
    { id: "t-zc", name: "Zacian (Crowned)", cp: 4658, fastMove: "Metal Claw", chargedMove1: "Behemoth Blade", chargedMove2: "Close Combat", ivs: "15/15/15" },
    "MASTER LEAGUE"
  );
  assert.ok(engine.rollout3v3ZeroGc([zacianPacked, palkiaPacked, palkiaPacked], [palkiaPacked, palkiaPacked, palkiaPacked], "HIT_AND_RUN", 1).rating > 0, "Zacian (Crowned) neutral Close Combat vs Palkia-O still qualifies for HIT_AND_RUN");

  assert.equal(engine.canonicalizeMetaPokemonName("Mega Salamence", "MEGA MASTER LEAGUE"), "Salamence (Mega)");
  assert.equal(engine.canonicalizeMetaPokemonName("salamence_mega", "MEGA MASTER LEAGUE"), "Salamence (Mega)");
  assert.equal(engine.canonicalizeMetaPokemonName("Salamence Mega", "MEGA MASTER LEAGUE"), "Salamence (Mega)");
  assert.equal(engine.canonicalizeMetaPokemonName("Salamence (Mega)", "MEGA MASTER LEAGUE"), "Salamence (Mega)");
  assert.equal(engine.canonicalizeMetaPokemonName("Kyog", "MASTER LEAGUE"), "Kyogre");

  const roleWithLogs = engine.computeRoleWeightedTop100Meta(
    "MASTER LEAGUE",
    [{ timestampMs: Date.now(), league: "MASTER LEAGUE", opponents: ["Kyog", "Kyogre", "Shadow Kyogre"] }],
    undefined,
    null,
    true
  );
  assert.equal(roleWithLogs.fieldWeights.has("Kyog"), false, "Corrupted 'Kyog' must be merged into 'Kyogre'");
  assert.ok(roleWithLogs.fieldWeights.has("Kyogre"), "'Kyogre' must exist in fieldWeights");
  assert.ok(roleWithLogs.fieldWeights.has("Shadow Kyogre"), "'Shadow Kyogre' must remain separate from Normal 'Kyogre'");

  // Zygarde 50% vs Complete canonicalization & live rankings pool filtering
  assert.equal(engine.canonicalizeMetaPokemonName("Zygarde", "MASTER LEAGUE"), "Zygarde (Complete)");
  assert.equal(engine.canonicalizeMetaPokemonName("zygarde", "MASTER LEAGUE"), "Zygarde (Complete)");
  assert.equal(engine.canonicalizeMetaPokemonName("Zygarde (50% Forme)", "MASTER LEAGUE"), "Zygarde (Complete)");
  assert.equal(engine.canonicalizeMetaPokemonName("Zygarde (50% Forme)", "ULTRA LEAGUE"), "Zygarde (Complete)");
  assert.equal(engine.canonicalizeMetaPokemonName("Zygarde (50% Forme)", "GREAT LEAGUE"), "Zygarde (50% Forme)");
  assert.equal(engine.canonicalizeMetaPokemonName("Zygarde (10% Forme)", "GREAT LEAGUE"), "Zygarde (10% Forme)");

  const mlLiveMap = engine.LIVE_RANKINGS_MAP["MASTER LEAGUE"];
  const prevMlEntries = mlLiveMap ? Array.from(mlLiveMap.entries()) : [];
  try {
    mlLiveMap.set("zygarde", {
      speciesId: "zygarde",
      score: 87.2,
      rank: 38,
      moves: { fastMoves: [{ moveId: "DRAGON_TAIL", uses: 100 }], chargedMoves: [{ moveId: "CRUNCH", uses: 90 }, { moveId: "EARTHQUAKE", uses: 80 }] }
    });
    mlLiveMap.set("zygarde_10", {
      speciesId: "zygarde_10",
      score: 71.0,
      rank: 180,
      moves: { fastMoves: [{ moveId: "DRAGON_TAIL", uses: 100 }], chargedMoves: [{ moveId: "CRUNCH", uses: 90 }, { moveId: "EARTHQUAKE", uses: 80 }] }
    });
    const mlTop = engine.getLeagueTopMetaSpeciesNames("MASTER LEAGUE", 60);
    assert.ok(mlTop.includes("Zygarde (Complete)"), "ML top meta must contain Zygarde (Complete)");
    assert.equal(mlTop.includes("Zygarde (50% Forme)"), false, "ML top meta must exclude Zygarde (50% Forme)");
    assert.equal(mlTop.includes("Zygarde (10% Forme)"), false, "ML top meta must exclude Zygarde (10% Forme)");

    const mlRole = engine.computeRoleWeightedTop100Meta(
      "MASTER LEAGUE",
      [{ timestampMs: Date.now(), league: "MASTER LEAGUE", opponents: ["Zygarde", "Zygarde (50% Forme)", "Palkia (Origin)"] }],
      undefined,
      null,
      true
    );
    assert.ok(mlRole.top50Threats.includes("Zygarde (Complete)"), "ML top50Threats must contain Zygarde (Complete)");
    assert.equal(mlRole.top50Threats.includes("Zygarde (50% Forme)"), false, "ML top50Threats must exclude Zygarde (50% Forme)");
    assert.equal(mlRole.fieldWeights.has("Zygarde (50% Forme)"), false, "ML fieldWeights must exclude Zygarde (50% Forme)");
    assert.equal(engine.getRecommendedMovesForPokemon("Zygarde (50% Forme)", "MASTER LEAGUE")?.name, "Zygarde (50% Forme)");
  } finally {
    mlLiveMap.clear();
    for (const [k, v] of prevMlEntries) mlLiveMap.set(k, v);
  }

  // 16. Zero-Save Core Drift (Core + Sim EV) & Honest Kingambit / DUO Shared-Counter Veto
  for (const card of [mlPro.top5AbcTeams[0], mlPro.top5DuoTeams[0]]) {
    assert.ok(typeof card.simEv === "number" && card.simEv > 0, `Card ${card.id} must expose Stage-2 simEv`);
    const saved = engine.evaluateTeamPresetMetrics(
      {
        id: `save-${card.id}`,
        name: "save-check",
        league: "MASTER LEAGUE",
        pokemon: card.pokemon.map((p, idx) => ({ ...p, id: `p${idx + 1}` })),
        isArchetypeManual: true,
        archetype: card.archetype
      },
      []
    );
    assert.equal(saved.machineAggBr, card.machineAggBr, `${card.id}: Matrix Core BR must have 0 drift on save`);
    assert.equal(saved.leadAggBr, card.leadAggBr, `${card.id}: Lead BR must match on save`);
    assert.equal(saved.safeSwapBr, card.safeSwapBr, `${card.id}: Safe Swap BR must match on save`);
    assert.equal(saved.closerBr, card.closerBr, `${card.id}: Closer BR must match on save`);
  }

  const s1King = engine.buildStage1CandidatePool({
    league: "MASTER LEAGUE",
    isProOrVip: true,
    featuredPokemon: ["Kingambit", "Palkia (Origin)", "Necrozma (Dawn Wings)"],
    metaTargets: mlMetaList
  });
  const kingNode = s1King.nodes.find((n) => n.name === "Kingambit" && !n.isAltMoveset) || s1King.nodes.find((n) => n.name === "Kingambit");
  const palkiaKingNode = s1King.nodes.find((n) => n.name === "Palkia (Origin)" && !n.isAltMoveset);
  const ndwKingNode = s1King.nodes.find((n) => n.name === "Necrozma (Dawn Wings)" && !n.isAltMoveset);
  if (kingNode && palkiaKingNode && ndwKingNode) {
    assert.equal(
      engine.isValidDuoStructure(kingNode, palkiaKingNode, ndwKingNode, mlMetaList, false),
      false,
      "DUO must reject Kingambit / Palkia-O / Necrozma-DW shared Zacian+Fairy counter pair"
    );
    const zacDist = {
      ...s1King.coreDist,
      metaTargets: [
        { name: "Zacian (Crowned)", weight: 0.35, roleLeadWeight: 0.35, roleSwapWeight: 0.25, roleCloserWeight: 0.25, rank: 1 },
        ...s1King.coreDist.metaTargets.filter((t) => !/zacian/i.test(t.name))
      ]
    };
    const deepKing = engine.evaluateTrioDeepFogOfWar(
      {
        id: "test-kingambit-zacian",
        archetype: "DUO",
        tempoSlot: "BEATDOWN",
        league: "MASTER LEAGUE",
        slots: [kingNode, palkiaKingNode, ndwKingNode],
        stage1Score: 600,
        zBeat: 0.5,
        zPace: 0.5,
        zBulk: 0.5,
        leadEv: kingNode.metaEv1v1,
        swapEv: palkiaKingNode.metaEv1v1,
        closerEv: ndwKingNode.metaEv1v1
      },
      zacDist
    );
    const vsZac = deepKing.leadPlaybook.find((r) => /zacian/i.test(r.oppLead));
    assert.ok(vsZac && vsZac.action !== "STAY", `Kingambit lead vs Zacian (Crowned) must not lock STAY, got ${vsZac?.action}`);
  }

  // 17. Metrics v2 (BMF v2, Lead P, 1-Mon Concede weight=0.50 / <15s guard, Zero-Gap WAE, Decision EQ)
  const m2 = vectors.metricsV2GoldenCases;
  const bbLeadRes = engine.evaluateLead1v1And2v2SimZeroGc(lv51, lv50);
  const eqLeadRes = engine.evaluateLead1v1And2v2SimZeroGc(lv50, lv50);
  assert.equal(eqLeadRes.leadProb, 0.5, "Exact Lv 50 mirror Lead P must be 0.5000");
  assert.ok(bbLeadRes.leadProb >= 0.5, `Lv 51 Best Buddy Lead P (${bbLeadRes.leadProb}) must be >= 0.50`);

  const glQualFull = bq.calculateBattleQuality(
    m2.glCoreMatchup.myTeam,
    m2.glCoreMatchup.oppTeam,
    m2.glCoreMatchup.league,
    undefined,
    m2.glCoreMatchup.metaPool,
    "WIN",
    [
      { type: "SWAP", actor: "user", t: 6.0, pokemonIn: "Clodsire", userShieldsRemaining: 2, oppShieldsRemaining: 2 },
      { type: "FAINT", actor: "opp", t: 75.0, pokemonFainted: "Talonflame", pokemonIn: "Serperior", userShieldsRemaining: 1, oppShieldsRemaining: 1 }
    ],
    { totalDurationSec: 125 }
  );
  assert.ok(glQualFull && glQualFull.schemaVer === 3 && glQualFull.weight === 1.0, "3-seen quality must have schemaVer=3 and weight=1.0");
  const zeroGapSum = glQualFull.leadLuck + glQualFull.backlineLuck + glQualFull.execWae;
  assert.ok(Math.abs(zeroGapSum - 0.5) <= 1e-4, `Win Zero-gap identity violated: ${zeroGapSum}`);
  assert.ok(Math.abs((glQualFull.alignFlipWae + glQualFull.closeoutWae) - glQualFull.execWae) <= 1e-4, "AlignFlip + Closeout must equal Total WAE");

  const glUnrev = bq.calculateBattleQuality(
    m2.glCoreMatchup.myTeam,
    m2.glCoreMatchup.oppTeam.slice(0, 2),
    m2.glCoreMatchup.league,
    undefined,
    m2.glCoreMatchup.metaPool,
    "LOSS"
  );
  assert.ok(glUnrev && glUnrev.weight === 0.75 && glUnrev.isUnrevealedThird === true, "Unrevealed 3rd must have weight=0.75");

  const glOneMonValid = bq.calculateBattleQuality(
    m2.glCoreMatchup.myTeam,
    [m2.glCoreMatchup.oppTeam[0]],
    m2.glCoreMatchup.league,
    undefined,
    undefined,
    "WIN",
    undefined,
    { totalDurationSec: 22 }
  );
  assert.ok(glOneMonValid && glOneMonValid.weight === 0.5 && glOneMonValid.isOneMonConcede === true, "1-mon >=15s concede must have weight=0.50");
  assert.ok(glOneMonValid.contextualFlags.includes("⚡ 50% Conf"), "1-mon concede must include ⚡ 50% Conf flag");

  const glInstantDc = bq.calculateBattleQuality(
    m2.glCoreMatchup.myTeam,
    [m2.glCoreMatchup.oppTeam[0]],
    m2.glCoreMatchup.league,
    undefined,
    undefined,
    "LOSS",
    undefined,
    { totalDurationSec: 9 }
  );
  assert.equal(glInstantDc, null, "1-mon <15s disconnect must be unranked (null)");

  for (const ec of m2.eqCases) {
    const eqRes = bq.computeBattleDecisionQualityEq({
      schemaVer: 8,
      moveTiming: { grade: "A", eligibleCount: 4, optimalCount: 4, tacticalOverrideCount: 0, avoidableTurnsLeaked: 0, freeTurnsDenied: 0, throws: [] },
      winProbCurve: [],
      inflections: ec.deltas.map((d, idx) => ({
        id: `eq-${idx}`, tSec: 20 + idx * 10, kind: "SHIELD", verdict: d <= -0.16 ? "BLUNDER" : "GOOD",
        badge: "", deltaFog: d, deltaHind: d, wActualFog: 0.5, wActualHind: 0.5, wAfterFog: 0.5, wBestAltFog: 0.5 - d, actualSummary: "", bestAltSummary: ""
      }))
    });
    assert.ok(eqRes.eqAvailable && eqRes.eqScore >= ec.expectedMin && eqRes.eqScore <= ec.expectedMax, `EQ ${eqRes.eqScore} out of [${ec.expectedMin}, ${ec.expectedMax}]`);
  }
  assert.equal(bq.computeBattleDecisionQualityEq(null).eqAvailable, false, "Missing coachAudit must return eqAvailable=false");

  // 18. Full-Battle Causal What-If & Verbal Coach Parity (v9.60+, schemaVer=11)
  const cw = vectors.causalWhatIfCases;
  assert.equal(bq.COACH_AUDIT_SCHEMA_VER, 11, "COACH_AUDIT_SCHEMA_VER must equal 11");
  const packGl = (name) =>
    engine.packCombatantCachedForLeague(
      { id: `cw_${name}`, name, cp: 1500, fastMove: "", chargedMove1: "", chargedMove2: "", isBestBuddy: false },
      cw.league
    );
  const cwMyP = [packGl(cw.myTeam[0]), packGl(cw.myTeam[1]), packGl(cw.myTeam[2])];
  const cwOppP = [packGl(cw.oppTeam[0]), packGl(cw.oppTeam[1]), packGl(cw.oppTeam[2])];

  const actRoll = engine.rollout3v3FromStateZeroGc(cwMyP, cwOppP, cw.shieldCascadeStateActual, "empirical_skilled");
  const altRoll = engine.rollout3v3FromStateZeroGc(cwMyP, cwOppP, cw.shieldCascadeStateAlt, "empirical_skilled");
  assert.ok(
    altRoll.terminalWinProb > actRoll.terminalWinProb,
    `1S endgame (${altRoll.terminalWinProb}) must beat 0S (${actRoll.terminalWinProb})`
  );
  assert.ok(altRoll.turnCount >= 1 && altRoll.turnCount <= 480, `turnCount=${altRoll.turnCount} out of 1..480`);
  assert.ok(altRoll.milestones.length >= 1 && altRoll.milestones.length <= 12, "milestones length must be 1..12");
  assert.ok(
    altRoll.milestones.some((m) => m.kind === "ENDGAME_1V1" || m.kind === "KO_EVENT" || m.kind === "SHIELD_USE"),
    "Rollout must log ENDGAME_1V1, KO_EVENT, or SHIELD_USE milestone"
  );

  const fogScript = bq.simulateAlternateTimelineScript({
    myTeam: cw.myTeam,
    oppTeam: cw.oppTeam,
    league: cw.league,
    startSec: 12,
    revealedOppCount: 1,
    inflectionKind: "SHIELD",
    actualState: cw.earlyUnrevealedState,
    altState: cw.shieldCascadeStateAlt,
    useActualHindsight: false
  });
  const hindScript = bq.simulateAlternateTimelineScript({
    myTeam: cw.myTeam,
    oppTeam: cw.oppTeam,
    league: cw.league,
    startSec: 12,
    revealedOppCount: 1,
    inflectionKind: "SHIELD",
    actualState: cw.earlyUnrevealedState,
    altState: cw.shieldCascadeStateAlt,
    useActualHindsight: true
  });
  assert.equal(fogScript.isEarlyFogPrior, true, "revealedOppCount=1 must mark isEarlyFogPrior=true");
  assert.equal(fogScript.usingActualHindsight, false, "default script must stay FoW honest");
  assert.ok(fogScript.oppBacklineLabel.includes("FoW Prior"), `Expected FoW Prior label, got ${fogScript.oppBacklineLabel}`);
  assert.equal(hindScript.usingActualHindsight, true, "1-tap toggle must switch to Actual Backline hindsight");
  assert.ok(hindScript.oppBacklineLabel.includes("Actual Backline"), `Expected Actual Backline label, got ${hindScript.oppBacklineLabel}`);

  const earlyCurve = bq.simulateWhatIfForwardCurve({
    myTeam: cw.myTeam,
    oppTeam: cw.oppTeam,
    league: cw.league,
    startSec: 15,
    endSec: 135,
    branchState: cw.earlyUnrevealedState,
    revealedOppCount: 1
  });
  const lateCurve = bq.simulateWhatIfForwardCurve({
    myTeam: cw.myTeam,
    oppTeam: cw.oppTeam,
    league: cw.league,
    startSec: 105,
    endSec: 135,
    branchState: cw.shieldCascadeStateAlt,
    revealedOppCount: 3
  });
  assert.equal(earlyCurve.points[earlyCurve.points.length - 1].tSec, 135, "X-axis end must remain locked to actual battle endSec");
  assert.ok(earlyCurve.estFinishSec > 15, `estFinishSec=${earlyCurve.estFinishSec} must exceed startSec`);
  assert.ok(earlyCurve.moeEndPct > lateCurve.moeEndPct, `Early FoW MoE (${earlyCurve.moeEndPct}%) must exceed late full-info MoE (${lateCurve.moeEndPct}%)`);
  for (const pt of earlyCurve.points) {
    assert.equal(typeof pt.wMinimax, "number", "Every point must expose wMinimax");
    assert.ok(
      pt.wLow <= pt.wInnerLow + 1e-3 && pt.wInnerLow <= pt.wInnerHigh + 1e-3 && pt.wInnerHigh <= pt.wHigh + 1e-3,
      `Feathered band invariant broken at t=${pt.tSec}: ${pt.wLow} <= ${pt.wInnerLow} <= ${pt.wInnerHigh} <= ${pt.wHigh}`
    );
  }

  const mkSynthSetEntry = (idx, isLoss) => ({
    id: `cw_b_${idx}`,
    league: cw.league,
    result: isLoss ? "LOSS" : "WIN",
    userPokemon: cw.myTeam,
    opponents: cw.oppTeam,
    coachAudit: isLoss
      ? {
          schemaVer: 10,
          moveTiming: { grade: "B", eligibleCount: 4, optimalCount: 3, tacticalOverrideCount: 0, avoidableTurnsLeaked: 0, freeTurnsDenied: 0, throws: [] },
          winProbCurve: [],
          inflections: [
            {
              id: `inf_${idx}`,
              tSec: 42,
              kind: "SHIELD",
              verdict: "BLUNDER",
              badge: "??",
              wBeforeFog: 0.58,
              wAfterFog: 0.32,
              deltaFog: -0.26,
              wBeforeHind: 0.58,
              wAfterHind: 0.32,
              deltaHind: -0.26,
              actualSummary: "Over-shielded",
              bestAltSummary: "Save shield",
              causalTag: "SHIELD_CASCADE",
              altWhy: "Save 1S for Feraligatr endgame"
            }
          ]
        }
      : {
          schemaVer: 10,
          moveTiming: { grade: "A", eligibleCount: 3, optimalCount: 3, tacticalOverrideCount: 0, avoidableTurnsLeaked: 0, freeTurnsDenied: 0, throws: [] },
          winProbCurve: [],
          inflections: []
        }
  });
  const setRep = bq.auditFiveBattleSet({
    setId: "cw_set_1",
    setNumberInDay: 1,
    entries: [mkSynthSetEntry(1, true), mkSynthSetEntry(2, true), mkSynthSetEntry(3, false), mkSynthSetEntry(4, true), mkSynthSetEntry(5, false)]
  });
  assert.ok(setRep && Array.isArray(setRep.causalRootCauses) && setRep.causalRootCauses.length >= 1, "Set audit must produce causalRootCauses");
  assert.equal(setRep.causalRootCauses[0].tag, "SHIELD_CASCADE");
  assert.equal(setRep.causalRootCauses[0].lossCount, 3);

  // 19. Day-Aligned Set Grouping + Partial Carryover + Midnight-to-1AM Continuation Parity
  const localTs = (y, m, d, h, min) => new Date(y, m - 1, d, h, min, 0, 0).getTime();
  const fmtDay = (e) =>
    new Date(e.timestampMs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const sameDayLogs = [
    { id: "sd-1", timestampMs: localTs(2026, 11, 29, 7, 56), gblSetSlotIndex: 1, gblSetGroupKey: "2026-11-29" },
    { id: "sd-2", timestampMs: localTs(2026, 11, 29, 8, 6), gblSetSlotIndex: 2, gblSetGroupKey: "2026-11-29" },
    { id: "sd-3", timestampMs: localTs(2026, 11, 29, 15, 40), gblSetSlotIndex: 3, gblSetGroupKey: "2026-11-29" },
    { id: "sd-4", timestampMs: localTs(2026, 11, 29, 15, 44), gblSetSlotIndex: 4, gblSetGroupKey: "2026-11-29" },
    { id: "sd-5", timestampMs: localTs(2026, 11, 29, 15, 47), gblSetSlotIndex: 5, gblSetGroupKey: "2026-11-29" },
    { id: "sd-6", timestampMs: localTs(2026, 11, 29, 15, 59), gblSetSlotIndex: null, gblSetGroupKey: "2026-11-29" },
    { id: "sd-7", timestampMs: localTs(2026, 11, 29, 16, 1), gblSetSlotIndex: 2, gblSetGroupKey: "2026-11-29" },
    { id: "sd-8", timestampMs: localTs(2026, 11, 29, 16, 10), gblSetSlotIndex: 3, gblSetGroupKey: "2026-11-29" },
    { id: "sd-9", timestampMs: localTs(2026, 11, 29, 16, 14), gblSetSlotIndex: 4, gblSetGroupKey: "2026-11-29" },
    { id: "sd-10", timestampMs: localTs(2026, 11, 29, 16, 18), gblSetSlotIndex: 5, gblSetGroupKey: "2026-11-29" }
  ];
  const sameDaySets = bq.groupBattlesIntoCoachSetsAcrossDays(sameDayLogs, fmtDay);
  assert.deepEqual(sameDaySets.map((s) => s.entries.length), [5, 5], "Same-day >6h gap must stay 5+5");
  const sameDayStrict = bq.groupDayBattlesIntoCoachSets(sameDayLogs, "Nov 29, 2026");
  assert.deepEqual(sameDayStrict.map((s) => s.entries.length), [5, 5], "groupDayBattlesIntoCoachSets must stay 5+5");

  const carryoverLogs = [
    { id: "co-1", timestampMs: localTs(2026, 11, 23, 13, 12), gblSetSlotIndex: 1, gblSetGroupKey: "2026-11-23" },
    { id: "co-2", timestampMs: localTs(2026, 11, 23, 18, 38), gblSetSlotIndex: 2, gblSetGroupKey: "2026-11-23" },
    { id: "co-3", timestampMs: localTs(2026, 11, 24, 14, 2), gblSetSlotIndex: 3, gblSetGroupKey: "2026-11-24" },
    { id: "co-4", timestampMs: localTs(2026, 11, 24, 14, 6), gblSetSlotIndex: 4, gblSetGroupKey: "2026-11-24" },
    { id: "co-5", timestampMs: localTs(2026, 11, 24, 14, 10), gblSetSlotIndex: 5, gblSetGroupKey: "2026-11-24" },
    { id: "co-6", timestampMs: localTs(2026, 11, 24, 17, 28), gblSetSlotIndex: null, gblSetGroupKey: "2026-11-24" },
    { id: "co-7", timestampMs: localTs(2026, 11, 24, 17, 32), gblSetSlotIndex: 2, gblSetGroupKey: "2026-11-24" },
    { id: "co-8", timestampMs: localTs(2026, 11, 24, 17, 38), gblSetSlotIndex: 3, gblSetGroupKey: "2026-11-24" },
    { id: "co-9", timestampMs: localTs(2026, 11, 24, 17, 42), gblSetSlotIndex: 4, gblSetGroupKey: "2026-11-24" },
    { id: "co-10", timestampMs: localTs(2026, 11, 24, 17, 45), gblSetSlotIndex: 5, gblSetGroupKey: "2026-11-24" }
  ];
  const carryoverSets = bq.groupBattlesIntoCoachSetsAcrossDays(carryoverLogs, fmtDay);
  assert.deepEqual(carryoverSets.map((s) => s.entries.length), [2, 3, 5], "Partial prior-day set must leave remaining 3/5 as Day 2 Set #1");
  assert.equal(carryoverSets.some((s) => s.spansMultipleDays), false, "Afternoon continuation must split across midnight");
  assert.equal(carryoverSets[1].setNumberByDay["Nov 24, 2026"], 1);
  assert.equal(carryoverSets[2].setNumberByDay["Nov 24, 2026"], 2);

  const midnightLogs = [
    { id: "mn-1", timestampMs: localTs(2026, 11, 21, 23, 50), gblSetSlotIndex: 1, gblSetGroupKey: "2026-11-21" },
    { id: "mn-2", timestampMs: localTs(2026, 11, 21, 23, 55), gblSetSlotIndex: 2, gblSetGroupKey: "2026-11-21" },
    { id: "mn-3", timestampMs: localTs(2026, 11, 22, 0, 5), gblSetSlotIndex: 3, gblSetGroupKey: "2026-11-21" },
    { id: "mn-4", timestampMs: localTs(2026, 11, 22, 0, 12), gblSetSlotIndex: 4, gblSetGroupKey: "2026-11-21" },
    { id: "mn-5", timestampMs: localTs(2026, 11, 22, 5, 56), gblSetSlotIndex: 5, gblSetGroupKey: "2026-11-22" }
  ];
  const midnightSets = bq.groupBattlesIntoCoachSetsAcrossDays(midnightLogs, fmtDay);
  assert.deepEqual(midnightSets.map((s) => s.entries.length), [4, 1], "Midnight-to-1AM continues; 5:56 AM splits");
  assert.equal(midnightSets[0].spansMultipleDays, true);
  assert.equal(midnightSets[1].spansMultipleDays, false);

  // 20. Coach Audit v10 Parity: Smooth Leaf EV, KO Liveness, Caught/Resisted Throws, Swap Reaction, Base-92 Scoring
  const closeWinState = {
    uHp: [4, 0, 0],
    uE: [0, 0, 0],
    uSh: 0,
    uIdx: 0,
    oHp: [2, 0, 0],
    oE: [0, 0, 0],
    oSh: 0,
    oIdx: 0
  };
  const domWinState = {
    uHp: [85, 90, 0],
    uE: [45, 0, 0],
    uSh: 1,
    uIdx: 0,
    oHp: [2, 0, 0],
    oE: [0, 0, 0],
    oSh: 0,
    oIdx: 0
  };
  const closeRoll = engine.rollout3v3FromStateZeroGc(cwMyP, cwOppP, closeWinState, "empirical_skilled");
  const domRoll = engine.rollout3v3FromStateZeroGc(cwMyP, cwOppP, domWinState, "empirical_skilled");
  assert.ok(
    domRoll.terminalWinProb > closeRoll.terminalWinProb && domRoll.terminalWinProb >= 0.88,
    `Smooth terminalWinProb must reward dominant margin (${domRoll.terminalWinProb}) over razor-close win (${closeRoll.terminalWinProb})`
  );

  // 20b. Match-winning KO throw (hpAfterPct=0 + FAINT) must zero defender HP & avoid false KO blunder
  const mlKoEvents = [
    { t: 10, type: "CHARGED_ATTACK", actor: "user", pokemon: "Ho-Oh", inferredMoveName: "Sacred Fire", hpAfterPct: 52, userShields: 1, oppShields: 1 },
    { t: 28, type: "CHARGED_ATTACK", actor: "user", pokemon: "Ho-Oh", inferredMoveName: "Brave Bird", hpAfterPct: 0, userShields: 1, oppShields: 0 },
    { t: 30, type: "FAINT", actor: "opp", pokemonOut: "Palkia-Origin", pokemonFainted: "Palkia-Origin", userShields: 1, oppShields: 0 }
  ];
  const mlKoAudit = bq.buildBattleCoachAuditSummary({
    myTeam: ["Ho-Oh", "Dialga-Origin", "Zygarde-Complete"],
    oppTeam: ["Palkia-Origin", "Necrozma-Dusk Mane", "Rhyperior"],
    league: "MASTER LEAGUE",
    result: "WIN",
    timelineEvents: mlKoEvents,
    totalDurationSec: 32
  });
  assert.ok(mlKoAudit, "Match-winning KO audit must build");
  const koInfLeaks = (mlKoAudit.inflections || []).filter(
    (inf) => Math.abs(inf.tSec - 28) <= 2 && (inf.verdict === "BLUNDER" || inf.verdict === "INACCURACY")
  );
  assert.equal(koInfLeaks.length, 0, `KO throw @28s must not trigger false blunder (got ${JSON.stringify(koInfLeaks)})`);

  // 20c. 0-3T resisted throw into voluntary opp swap-in flags ENERGY_WASTE & caughtThrowCount
  const caughtEvents = [
    { t: 12.0, type: "SWAP", actor: "opp", pokemonOut: "Landorus-Therian", pokemonIn: "Kyogre", lastOppSwitchWasFaint: false, userShields: 2, oppShields: 2 },
    { t: 13.5, type: "CHARGED_ATTACK", actor: "user", pokemon: "Palkia-Origin", inferredMoveName: "Aqua Tail", hpAfterPct: 86, preThrowEnergy: 40, userShields: 2, oppShields: 2 },
    { t: 18.0, type: "SWAP", actor: "user", pokemonOut: "Palkia-Origin", pokemonIn: "Dialga-Origin", lastPlayerSwitchWasFaint: false, userShields: 2, oppShields: 2 }
  ];
  const caughtAudit = bq.buildBattleCoachAuditSummary({
    myTeam: ["Palkia-Origin", "Dialga-Origin", "Ho-Oh"],
    oppTeam: ["Landorus-Therian", "Kyogre", "Zacian"],
    league: "MASTER LEAGUE",
    result: "LOSS",
    timelineEvents: caughtEvents,
    totalDurationSec: 40
  });
  assert.ok(caughtAudit, "Caught-throw audit must build");
  const caughtInfs = (caughtAudit.inflections || []).filter(
    (inf) => inf.actualSummary.includes("swap-in") && (inf.verdict === "BLUNDER" || inf.verdict === "INACCURACY")
  );
  assert.ok(caughtInfs.length >= 1, "Resisted throw 1.5s after opp swap-in must flag swap-in catch inflection");

  // 20d. Swap Reaction classifier (INSTANT_COUNTER vs CHIP_OR_CHARGE_PIVOT)
  const swapReactSummary = bq.auditSwapReactions({
    myTeam: ["Palkia-Origin", "Dialga-Origin", "Ho-Oh"],
    oppTeam: ["Landorus-Therian", "Kyogre", "Dialga-Origin"],
    league: "MASTER LEAGUE",
    timelineEvents: [
      { t: 8.0, type: "SWAP", actor: "opp", pokemonOut: "Landorus-Therian", pokemonIn: "Kyogre", lastOppSwitchWasFaint: false },
      { t: 9.4, type: "SWAP", actor: "user", pokemonOut: "Palkia-Origin", pokemonIn: "Dialga-Origin", lastPlayerSwitchWasFaint: false },
      { t: 58.0, type: "SWAP", actor: "opp", pokemonOut: "Kyogre", pokemonIn: "Dialga-Origin", lastOppSwitchWasFaint: false, playerSwapRemainingSec: 0 },
      { t: 60.5, type: "CHARGED_ATTACK", actor: "user", pokemon: "Dialga-Origin", inferredMoveName: "Iron Head", hpAfterPct: 72 },
      { t: 62.5, type: "SWAP", actor: "user", pokemonOut: "Dialga-Origin", pokemonIn: "Ho-Oh", lastPlayerSwitchWasFaint: false }
    ],
    totalDurationSec: 75
  });
  assert.equal(swapReactSummary.trueOppSwaps, 2);
  assert.equal(swapReactSummary.instantCounterCount, 1);
  assert.equal(swapReactSummary.chipOrChargePivotCount, 1);
  assert.ok(typeof swapReactSummary.avgReactionSec === "number" && swapReactSummary.avgReactionSec >= 1.0 && swapReactSummary.avgReactionSec <= 2.5);

  // 20e. Caught-throw surfacing in set & clean 5W-0L set >= 91 Grade S
  const caughtSet = bq.auditFiveBattleSet({
    setId: "v10_caught_set",
    setNumberInDay: 1,
    entries: [
      { id: "c1", league: "MASTER LEAGUE", result: "LOSS", opponents: ["Landorus-Therian", "Kyogre", "Zacian"], userPokemon: ["Palkia-Origin", "Dialga-Origin", "Ho-Oh"], coachAudit: caughtAudit },
      mkSynthSetEntry(2, false)
    ]
  });
  assert.ok(caughtSet && caughtSet.caughtThrowCount >= 1, "auditFiveBattleSet must aggregate caughtThrowCount");
  assert.ok(caughtSet.lossBreakdowns.length === 1 && caughtSet.lossBreakdowns[0].battleId === "c1", "Loss breakdowns must include c1");

  const mkCleanWin = (idx) => ({
    id: `clean_w_${idx}`,
    league: "MASTER LEAGUE",
    result: "WIN",
    userPokemon: ["Palkia-Origin", "Dialga-Origin", "Ho-Oh"],
    opponents: ["Landorus-Therian", "Kyogre", "Zacian"],
    coachAudit: {
      schemaVer: 10,
      moveTiming: { grade: "S", eligibleCount: 5, optimalCount: 5, tacticalOverrideCount: 0, avoidableTurnsLeaked: 0, freeTurnsDenied: 2, throws: [] },
      winProbCurve: [{ tSec: 0, wFog: 0.55, wHind: 0.55 }, { tSec: 80, wFog: 0.96, wHind: 0.96 }],
      inflections: []
    }
  });
  const cleanFiveZero = bq.auditFiveBattleSet({
    setId: "v10_clean_5_0",
    setNumberInDay: 2,
    entries: [mkCleanWin(1), mkCleanWin(2), mkCleanWin(3), mkCleanWin(4), mkCleanWin(5)]
  });
  assert.ok(cleanFiveZero && cleanFiveZero.setScore >= 91 && cleanFiveZero.setGrade === "S", `Clean 5-0 set must grade S>=91, got ${cleanFiveZero?.setGrade} (${cleanFiveZero?.setScore})`);

  // 21. Coach Depth Tiers (D2/D3/D4), Swap Reaction Compact Pill & Aggregate Metrics (schemaVer=11)
  assert.equal(bq.resolveEffectiveCoachSearchDepth("vip", 0), 4, "VIP default search depth must be 4");
  assert.equal(bq.resolveEffectiveCoachSearchDepth("vip", 2), 2, "VIP requested D2 must be allowed");
  assert.equal(bq.resolveEffectiveCoachSearchDepth("pro", 0), 3, "Pro default search depth must be 3");
  assert.equal(bq.resolveEffectiveCoachSearchDepth("pro", 4), 3, "Pro must cap requested D4 at 3");
  assert.equal(bq.resolveEffectiveCoachSearchDepth("free", 4), 2, "Free must cap requested D4 at 2");

  assert.equal(bq.formatCompactSwapReactionPill(1, 4.0, 1, 2), "⚡ 1Sw(+4T) · 1Ch · 2St");
  assert.equal(bq.formatCompactSwapReactionPill(0, null, 6, 2), "⚡ 6Ch · 2St");
  assert.equal(bq.formatCompactSwapReactionPill(0, null, 0, 0), "");

  for (const depth of [2, 3, 4]) {
    const resD = bq.evaluateCounterfactualWhatIfBranches({
      myTeam: cw.myTeam,
      oppTeam: cw.oppTeam,
      league: cw.league,
      preState: cw.shieldCascadeStateAlt,
      revealedOppCount: 2,
      contextKind: "SHIELD",
      searchDepth: depth
    });
    assert.ok(resD.branches.length >= 2, `Depth ${depth} must produce >=2 branches`);
    assert.equal(resD.branches[0].searchDepth, depth, `Branch must report searchDepth=${depth}`);
  }
  const auditD4 = bq.buildBattleCoachAuditSummary({
    myTeam: ["Palkia-Origin", "Dialga-Origin", "Ho-Oh"],
    oppTeam: ["Landorus-Therian", "Kyogre", "Dialga-Origin"],
    league: "MASTER LEAGUE",
    result: "WIN",
    timelineEvents: [
      { t: 8.0, type: "SWAP", actor: "opp", pokemonOut: "Landorus-Therian", pokemonIn: "Kyogre", lastOppSwitchWasFaint: false },
      { t: 10.5, type: "SWAP", actor: "user", pokemonOut: "Palkia-Origin", pokemonIn: "Dialga-Origin", lastPlayerSwitchWasFaint: false }
    ],
    totalDurationSec: 65,
    searchDepth: 4
  });
  assert.equal(auditD4?.schemaVer, 11);
  assert.equal(auditD4?.searchDepthUsed, 4);
  assert.ok((auditD4?.swapReaction?.events?.[0]?.extraFastMoves ?? 0) >= 0);

  const aggSummary = bq.computeAggregateCoachMetrics([
    mkCleanWin(1),
    {
      id: "loss_sw",
      league: "MASTER LEAGUE",
      result: "LOSS",
      coachAudit: auditD4
    }
  ]);
  assert.equal(aggSummary.sampleCount, 2);
  assert.ok(aggSummary.avgExecScore !== null && aggSummary.avgExecScore >= 70);
  assert.ok(aggSummary.swapReactionLabel.startsWith("⚡ "), `Expected compact swap pill, got ${aggSummary.swapReactionLabel}`);

  // 22. Season Changeover (1 PM PT) + postSetElo Previous-Season Trajectory Anchor
  assert.equal(
    models.resolveGblSeasonChangeoverMs("2026-12-01T10:00:00.000"),
    Date.UTC(2026, 11, 1, 21, 0, 0),
    "Dec 1 changeover must resolve to 21:00:00Z (1 PM PST)"
  );
  assert.equal(
    models.resolveGblSeasonChangeoverMs("2026-09-08T10:00:00.000"),
    Date.UTC(2026, 8, 8, 20, 0, 0),
    "Sep 8 changeover must resolve to 20:00:00Z (1 PM PDT)"
  );
  const vetBaseTs = Date.UTC(2026, 10, 30, 18, 0, 0);
  const vetLogs = [0, 1, 2, 3, 4].map((i) => ({
    id: `vet-${i}`,
    timestampMs: vetBaseTs + i * 240_000,
    league: "MASTER LEAGUE",
    userTeamName: "ML Vet Core",
    userPokemon: ["Lugia", "Dialga (Origin)", "Keldeo"],
    opponents: ["Kyogre", "Ho-Oh", "Zacian (Crowned Sword)"],
    result: i === 0 ? "LOSS" : "WIN",
    leadMatchup: "NEUTRAL",
    userElo: 2435,
    postSetElo: i === 4 ? 2509 : null,
    gblSetSlotIndex: i + 1,
    gblSetGroupKey: "2026-11-30"
  }));
  const vetTraj = eloEng.buildEloTrajectorySeries(vetLogs, [], null, {
    isCurrentSeasonScope: false,
    showEstimatedTicks: false
  });
  assert.equal(vetTraj.firstVerifiedElo, 2435);
  assert.equal(vetTraj.latestVerifiedElo, 2509);
  assert.equal(vetTraj.peakVerifiedElo, 2509);
  assert.equal(vetTraj.netSeasonEloDelta, 74);

  // 23. Season-Boundary Clamp + Days 1-14 Transition + |arch=1 Team Sig
  const mmVec = vectors.microMetaParity;
  const sBounds = { startMs: mmVec.seasonStartMs, endMs: mmVec.seasonEndMs };
  const priorSeasonOnlyLogs = [0, 1, 2, 3].map((i) => ({
    id: `prior-${i}`,
    timestampMs: mmVec.seasonStartMs - (i + 2) * 3600_000,
    league: mmVec.league,
    result: "LOSS",
    leadMatchup: "NEGATIVE",
    opponents: ["Serperior", "Talonflame", "Diggersby"],
    userPokemon: mmVec.teamSpecies
  }));
  const radarEarly = engine.computeMicroMetaShiftRadar({
    league: mmVec.league,
    seasonBounds: sBounds,
    battleLogs: priorSeasonOnlyLogs,
    windowHours: 72,
    nowMs: mmVec.earlyDay2NowMs
  });
  assert.equal(radarEarly.isTransitionAutoDefault, true, "Day 2 must auto-activate Season Transition");
  assert.equal(radarEarly.transitionModeActive, true);
  assert.equal(radarEarly.isSeasonClampedEarly, true);
  assert.equal(radarEarly.nPersonalEff, 0, "Prior-season logs must never bleed into in-season Radar");
  assert.equal(radarEarly.signalConfidence, "PRIOR_ANCHORED");

  const radarMid = engine.computeMicroMetaShiftRadar({
    league: mmVec.league,
    seasonBounds: sBounds,
    battleLogs: priorSeasonOnlyLogs,
    windowHours: 72,
    nowMs: mmVec.midSeasonNowMs
  });
  assert.equal(radarMid.isTransitionAutoDefault, false, "Day 19 must default to standard 72h vs 14d");

  const sigActive = syncRec.computeCanonicalTeamContentSig({
    id: "t1",
    name: "GL Core",
    league: "GREAT LEAGUE",
    pokemon: mmVec.teamSpecies.map((nm, i) => ({
      id: `p${i + 1}`,
      name: nm,
      cp: 1500,
      fastMove: "Bubble",
      chargedMove1: "Play Rough",
      chargedMove2: "Hydro Pump"
    })),
    archetype: "ABC",
    isArchived: false
  });
  const sigArchived = syncRec.computeCanonicalTeamContentSig({
    id: "t1",
    name: "GL Core",
    league: "GREAT LEAGUE",
    pokemon: mmVec.teamSpecies.map((nm, i) => ({
      id: `p${i + 1}`,
      name: nm,
      cp: 1500,
      fastMove: "Bubble",
      chargedMove1: "Play Rough",
      chargedMove2: "Hydro Pump"
    })),
    archetype: "ABC",
    isArchived: true
  });
  assert.ok(!sigActive.includes("|arch=1"));
  assert.ok(sigArchived.endsWith("|arch=1"), `Archived sig must end with |arch=1, got ${sigArchived}`);

  // 24. Empirical Bayes Shrinkage & Nemesis Continuous Slider (50% vs 100%)
  for (const sc of mmVec.shrinkageCases) {
    const got = engine.computeShrinkageWeight(sc.n, sc.k);
    assert.ok(Math.abs(got - sc.expected) < 1e-6, `Shrinkage mismatch for n=${sc.n}, k=${sc.k}: ${got}`);
  }
  const lens50 = engine.buildTargetMetaLens({
    mode: "NEMESIS",
    league: mmVec.league,
    seasonBounds: sBounds,
    battleLogs: [],
    nemesisFocusPct: 50,
    manualNemesisNames: mmVec.nemesisTargets,
    nowMs: mmVec.midSeasonNowMs
  });
  const lens100 = engine.buildTargetMetaLens({
    mode: "NEMESIS",
    league: mmVec.league,
    seasonBounds: sBounds,
    battleLogs: [],
    nemesisFocusPct: 100,
    manualNemesisNames: mmVec.nemesisTargets,
    nowMs: mmVec.midSeasonNowMs
  });
  const serp50 = lens50.fieldShares.get("Serperior") || 0;
  const serp100 = lens100.fieldShares.get("Serperior") || 0;
  assert.ok(serp100 > serp50 && serp100 > 0.3, `100% Nemesis must increase target share over 50% (${serp50} vs ${serp100})`);

  // 25. Pre-Lock 3-Slot Impact Advisor + 0-Dust Check
  const mkSlot = (name) => {
    const r = engine.getRecommendedMovesForPokemon(name, mmVec.league);
    return {
      id: name,
      name: r?.name || name,
      cp: r?.cp || 1500,
      fastMove: r?.fastMove || "Quick Attack",
      chargedMove1: r?.chargedMove1 || "Body Slam",
      chargedMove2: r?.chargedMove2 || "Surf",
      ivs: r?.defaultIvs || "0/15/15"
    };
  };
  const baseTeamMembers = mmVec.teamSpecies.map(mkSlot);
  const preLockRes = engine.evaluatePreLockSlotImpacts({
    members: baseTeamMembers,
    league: mmVec.league,
    targetLens: lens100
  });
  assert.equal(preLockRes.slots.length, 3);
  assert.equal(preLockRes.recommendedKeepIndices.length, 2);
  assert.ok(!preLockRes.recommendedKeepIndices.includes(preLockRes.mostImpactedSlotIndex));

  // 26. Core Completer Top-10 (8x3 + Level 2B) & Owned Only Filter
  const locked2 = preLockRes.recommendedKeepIndices.map((idx) => baseTeamMembers[idx]);
  const fullComp = engine.completeCoreTop10({
    lockedMembers: locked2,
    league: mmVec.league,
    targetLens: lens100,
    ownedOnly: false,
    builtRoster: [],
    battleLogs: [],
    baselineTeam: baseTeamMembers
  });
  assert.ok(fullComp.options.length > 0 && fullComp.options.length <= 10, `Expected 1..10 completer options, got ${fullComp.options.length}`);

  const ownedRoster = mmVec.ownedSpecies.map((sp, i) => {
    const r = engine.getRecommendedMovesForPokemon(sp, mmVec.league);
    return {
      id: `built-${i + 1}`,
      speciesName: r?.name || sp,
      isShadow: false,
      atkIv: 0,
      defIv: 15,
      staIv: 15,
      ivs: "0/15/15",
      league: mmVec.league,
      cpCap: 1500,
      cp: r?.cp || 1498,
      level: 25.0,
      isBestBuddy: false,
      fastMove: r?.fastMove || "",
      chargedMove1: r?.chargedMove1 || "",
      chargedMove2: r?.chargedMove2 || "",
      updatedAt: mmVec.midSeasonNowMs
    };
  });
  const ownedComp = engine.completeCoreTop10({
    lockedMembers: locked2,
    league: mmVec.league,
    targetLens: lens100,
    ownedOnly: true,
    builtRoster: ownedRoster,
    battleLogs: [],
    baselineTeam: baseTeamMembers
  });
  assert.ok(ownedComp.options.length >= 1, "Owned Only must include matching built Pokémon");
  assert.ok(
    ownedComp.options.every((o) => o.isOwned && mmVec.ownedSpecies.includes(o.addedMember.name)),
    "Owned Only must strictly return Built roster matches"
  );

  // 27. Phase 4 Hybrid Forms (Morpeko, Aegislash, Cramorant, Mimikyu) + Shielded Debuffs + SequenceEval
  const p4 = vectors.phase4ParityCases;
  for (const pair of p4.sequenceAndHybridPairs) {
    const r0 = engine.evaluateDiscreteShieldBattleRating(pair.myName, pair.oppName, 0, 0, pair.league);
    const r1 = engine.evaluateDiscreteShieldBattleRating(pair.myName, pair.oppName, 1, 1, pair.league);
    const r2 = engine.evaluateDiscreteShieldBattleRating(pair.myName, pair.oppName, 2, 2, pair.league);
    assert.ok(r0 >= 100 && r0 <= 1000 && r1 >= 100 && r1 <= 1000 && r2 >= 100 && r2 <= 1000,
      `Hybrid/Sequence BR out of bounds for ${pair.label}: ${r0}/${r1}/${r2}`);
    const myC = engine.packCombatantForLeague(
      { id: pair.myName, name: pair.myName, cp: 1500, fastMove: "", chargedMove1: "", chargedMove2: "", ivs: "" },
      pair.league
    );
    const opC = engine.packCombatantForLeague(
      { id: pair.oppName, name: pair.oppName, cp: 1500, fastMove: "", chargedMove1: "", chargedMove2: "", ivs: "" },
      pair.league
    );
    const ro = engine.rollout3v3ZeroGc([myC, myC, myC], [opC, opC, opC], "ABC", 1);
    assert.ok(Number.isFinite(ro.rating) && ro.rating > 0 && ro.rating <= 1000, `Invalid Sequence rollout rating for ${pair.label}: ${ro.rating}`);
  }

  // 28. Un-shadowed cmpAtk Tie + Show-6 3-Branch Symmetry
  const sCmp = p4.shadowCmpPair;
  const shCombatant = engine.packCombatantForLeague(
    { id: "sh-c", name: sCmp.shadowName, cp: 1500, fastMove: "Shadow Claw", chargedMove1: "Hydro Cannon", chargedMove2: "Ice Beam", ivs: sCmp.ivs },
    sCmp.league
  );
  const nmCombatant = engine.packCombatantForLeague(
    { id: "nm-c", name: sCmp.normalName, cp: 1500, fastMove: "Shadow Claw", chargedMove1: "Hydro Cannon", chargedMove2: "Ice Beam", ivs: sCmp.ivs },
    sCmp.league
  );
  assert.ok(Math.abs(shCombatant.cmpAtk - nmCombatant.cmpAtk) <= 1e-4,
    `Shadow cmpAtk (${shCombatant.cmpAtk}) must equal un-shadowed cmpAtk (${nmCombatant.cmpAtk})`);
  assert.ok(shCombatant.effAtk > nmCombatant.effAtk * 1.15, "Shadow combat effAtk must still apply +20% boost");

  const s6Sym = p4.show6SymmetryCase;
  const show6Mirror = engine.evaluateShow6Pick3Matchup(s6Sym.league, s6Sym.rosterA, s6Sym.rosterA);
  assert.ok(show6Mirror.top3AbcTeams.length >= 1, "Show-6 mirror must return ABC recommendations");
  const mirrorAbc = show6Mirror.top3AbcTeams[0];
  assert.ok(Math.abs(mirrorAbc.viabilityWeightedBr - 500) <= 120, `Show-6 mirror BR sanity check got ${mirrorAbc.viabilityWeightedBr}`);

  // 29. Nemesis bmfScore Scaling Parity (0.36 vs 360.0)
  const nemCase = p4.nemesisBmfScaleCase;
  const buildNemLogs = (bmfVal) => [0, 1, 2].map((i) => ({
    id: `nem-${i}`,
    timestampMs: mmVec.midSeasonNowMs - i * 600_000,
    league: nemCase.league,
    result: "LOSS",
    leadMatchup: "NEGATIVE",
    opponents: [nemCase.targetSpecies, "Azumarill", "Clodsire"],
    userPokemon: mmVec.teamSpecies,
    bmfScore: bmfVal
  }));
  const nemUnit = engine.detectSeasonNemesisProfile({
    league: nemCase.league,
    seasonBounds: { startMs: mmVec.seasonStartMs, endMs: mmVec.seasonEndMs },
    battleLogs: buildNemLogs(nemCase.bmfUnit),
    nowMs: mmVec.midSeasonNowMs
  });
  const nemMilli = engine.detectSeasonNemesisProfile({
    league: nemCase.league,
    seasonBounds: { startMs: mmVec.seasonStartMs, endMs: mmVec.seasonEndMs },
    battleLogs: buildNemLogs(nemCase.bmfMilli),
    nowMs: mmVec.midSeasonNowMs
  });
  assert.ok(nemUnit.topNemesisThreats.length > 0 && nemMilli.topNemesisThreats.length > 0);
  assert.equal(nemUnit.topNemesisThreats[0].severityScore, nemMilli.topNemesisThreats[0].severityScore, "Nemesis severityScore must be invariant to 0..1 vs 0..1000 bmfScore");
  assert.equal(nemUnit.topNemesisThreats[0].meanBmf, nemMilli.topNemesisThreats[0].meanBmf);

  // 30. Vault Digest Whitespace & Case Normalization Parity
  const tdNorm = p4.teamDigestNormalization;
  const mkDigestPreset = (arch, advice, name) => ({
    id: tdNorm.id,
    name,
    league: tdNorm.league,
    archetype: arch,
    customCoachingAdvice: advice,
    pokemon: mmVec.teamSpecies.map((sp) => ({ id: sp, name: sp, cp: 1500, fastMove: "Bubble", chargedMove1: "Play Rough", chargedMove2: "Hydro Pump", ivs: "0/15/15" }))
  });
  const pRaw = mkDigestPreset(tdNorm.archetypeRaw, tdNorm.adviceRaw, tdNorm.name);
  const pNorm = mkDigestPreset(tdNorm.archetypeNorm, tdNorm.adviceNorm, tdNorm.name.trim());
  assert.equal(syncRec.computeCanonicalTeamContentSig(pRaw), syncRec.computeCanonicalTeamContentSig(pNorm), "Canonical team sig must normalize archetype case & coaching whitespace");
  assert.equal(syncRec.computeVaultTeamsDigest([pRaw]), syncRec.computeVaultTeamsDigest([pNorm]), "Vault teams digest must match after normalization");

  // 31. Async Anti-Meta Generator Pass Progress, Parity & AbortController
  engine.clearAntiMetaResultCacheWeb();
  const progressEvents = [];
  const asyncGl = await engine.generateAntiMetaTeamOptionsAsync(
    "GREAT LEAGUE",
    [],
    [],
    undefined,
    null,
    2200,
    { isProOrVip: true },
    (u) => progressEvents.push(u),
    undefined,
    { cupIndex: 0, totalCups: 1 }
  );
  assert.ok(progressEvents.length >= 6, `Expected >=6 progress events, got ${progressEvents.length}`);
  const seenPasses = new Set(progressEvents.map((p) => p.passIndex));
  for (let p = 1; p <= 6; p++) {
    assert.ok(seenPasses.has(p), `Missing pass ${p} in async progress events`);
  }
  assert.equal(progressEvents[progressEvents.length - 1].overallPct, 100, "Final async progress must reach 100%");
  assert.deepEqual(
    asyncGl.top5AbbTeams.map((t) => t.id),
    glPro.top5AbbTeams.map((t) => t.id),
    "Async Anti-Meta ABB output must match sync output"
  );
  assert.deepEqual(
    asyncGl.top5AbcTeams.map((t) => t.id),
    glPro.top5AbcTeams.map((t) => t.id),
    "Async Anti-Meta ABC output must match sync output"
  );
  const abortCtrl = new AbortController();
  let abortedCleanly = false;
  try {
    await engine.generateAntiMetaTeamOptionsAsync(
      "ULTRA LEAGUE",
      ["Azumarill"],
      [],
      undefined,
      null,
      2200,
      { isProOrVip: true },
      () => {
        abortCtrl.abort();
      },
      abortCtrl.signal,
      { cupIndex: 0, totalCups: 1 }
    );
  } catch (err) {
    if (err && err.name === "AbortError") abortedCleanly = true;
  }
  assert.ok(abortedCleanly, "AbortController must reject generateAntiMetaTeamOptionsAsync with AbortError");

  // 32. Charged Move Slot 1 <-> Slot 2 Symmetry + Legacy & Return Helpers
  const cIce = engine.buildChargedMoveFromName("Ice Punch", "ice", []);
  const cThunder = engine.buildChargedMoveFromName("Thunder Punch", "electric", []);
  const cCrunch = engine.buildChargedMoveFromName("Crunch", "dark", []);
  const cCloseCombat = engine.buildChargedMoveFromName("Close Combat", "fighting", []);
  for (const s of [0, 1, 2]) {
    const eqFwd = engine.simulateTurnByTurnChargedCycle(cIce, 28, cThunder, 34, 4.0, s, ["fighting", "psychic"]);
    const eqRev = engine.simulateTurnByTurnChargedCycle(cThunder, 34, cIce, 28, 4.0, s, ["fighting", "psychic"]);
    assert.deepEqual(eqFwd, eqRev, `simulateTurnByTurnChargedCycle must be C1<->C2 symmetric on equal-energy pair (${s}S)`);

    const asymFwd = engine.simulateTurnByTurnChargedCycle(cCrunch, 26, cCloseCombat, 44, 4.0, s, ["steel", "fighting"]);
    const asymRev = engine.simulateTurnByTurnChargedCycle(cCloseCombat, 44, cCrunch, 26, 4.0, s, ["steel", "fighting"]);
    assert.deepEqual(asymFwd, asymRev, `simulateTurnByTurnChargedCycle must be C1<->C2 symmetric on debuff pair (${s}S)`);
  }

  const mkSymSlot = (c1, c2) => ({
    id: "sym1",
    name: "Medicham",
    cp: 1499,
    ivs: "5/15/15",
    fastMove: "Counter",
    chargedMove1: c1,
    chargedMove2: c2
  });
  for (const oppName of ["Azumarill", "Mimikyu"]) {
    for (let uS = 0; uS <= 2; uS++) {
      for (let oS = 0; oS <= 2; oS++) {
        const brA = engine.evaluateDiscreteShieldBattleRating(mkSymSlot("Ice Punch", "Thunder Punch"), oppName, uS, oS, "GREAT LEAGUE");
        const brB = engine.evaluateDiscreteShieldBattleRating(mkSymSlot("Thunder Punch", "Ice Punch"), oppName, uS, oS, "GREAT LEAGUE");
        assert.equal(brA, brB, `evaluateDiscreteShieldBattleRating vs ${oppName} (${uS}v${oS}) must be C1<->C2 symmetric`);
      }
    }
  }

  const symTeamA = [
    engine.packCombatantForLeague({ id: "t1", name: "Poliwrath", cp: 1498, fastMove: "Counter", chargedMove1: "Icy Wind", chargedMove2: "Scald", ivs: "0/14/14" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "t2", name: "Medicham", cp: 1499, fastMove: "Counter", chargedMove1: "Ice Punch", chargedMove2: "Thunder Punch", ivs: "5/15/15" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "t3", name: "Feraligatr", cp: 1499, fastMove: "Shadow Claw", chargedMove1: "Hydro Cannon", chargedMove2: "Ice Beam", ivs: "0/11/13" }, "GREAT LEAGUE")
  ];
  const symTeamB = [
    engine.packCombatantForLeague({ id: "t1", name: "Poliwrath", cp: 1498, fastMove: "Counter", chargedMove1: "Scald", chargedMove2: "Icy Wind", ivs: "0/14/14" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "t2", name: "Medicham", cp: 1499, fastMove: "Counter", chargedMove1: "Thunder Punch", chargedMove2: "Ice Punch", ivs: "5/15/15" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "t3", name: "Feraligatr", cp: 1499, fastMove: "Shadow Claw", chargedMove1: "Ice Beam", chargedMove2: "Hydro Cannon", ivs: "0/11/13" }, "GREAT LEAGUE")
  ];
  const symOpp = [
    engine.packCombatantForLeague({ id: "o1", name: "Azumarill", cp: 1499, fastMove: "Bubble", chargedMove1: "Play Rough", chargedMove2: "Ice Beam", ivs: "0/15/15" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "o2", name: "Clodsire", cp: 1499, fastMove: "Poison Sting", chargedMove1: "Earthquake", chargedMove2: "Stone Edge", ivs: "0/14/13" }, "GREAT LEAGUE"),
    engine.packCombatantForLeague({ id: "o3", name: "Mandibuzz", cp: 1498, fastMove: "Snarl", chargedMove1: "Dark Pulse", chargedMove2: "Aerial Ace", ivs: "0/13/15" }, "GREAT LEAGUE")
  ];
  for (const act of ["STAY", "PIVOT", "HIT_AND_RUN"]) {
    const rA = engine.rollout3v3ZeroGc(symTeamA, symOpp, act, 1);
    const rB = engine.rollout3v3ZeroGc(symTeamB, symOpp, act, 1);
    assert.equal(rA.win, rB.win, `rollout3v3ZeroGc win must be C1<->C2 symmetric for ${act}`);
    assert.equal(rA.margin, rB.margin, `rollout3v3ZeroGc margin must be C1<->C2 symmetric for ${act}`);
  }

  assert.equal(engine.isLegacyOrReturnMove("Feraligatr", "Hydro Cannon"), true, "Hydro Cannon must be flagged legacy for Feraligatr");
  assert.equal(engine.isLegacyOrReturnMove("Feraligatr", "Ice Beam"), false, "Ice Beam is non-legacy for Feraligatr");
  assert.equal(engine.isLegacyOrReturnMove("Sableye", "Return"), true, "Return must be flagged legacy/purified");
  assert.equal(engine.formatMoveNameWithLegacyMark("Feraligatr", "Hydro Cannon*"), "Hydro Cannon*", "Must not double-asterisk");
  assert.equal(engine.formatMoveNameWithLegacyMark("Sableye", "Return"), "Return*", "Return must render with *");
  assert.deepEqual(engine.orderDefaultChargedMoves("Feraligatr", "Ice Beam", "Hydro Cannon"), ["Hydro Cannon", "Ice Beam"], "Legacy move defaults to slot 1");
  assert.deepEqual(engine.orderDefaultChargedMoves("Dusclops", "Shadow Punch", "Return"), ["Return", "Shadow Punch"], "Return takes priority over legacy in slot 1");
  assert.deepEqual(engine.enforceReturnInSlot1("Foul Play", "Return"), ["Return", "Foul Play"], "Return must stay fixed in slot 1");

  // 33. Morpeko Aura Wheel Dynamic Type Alternation (1v1, Cycle, Deep Sim & Switch-Out Reset)
  assert.equal(engine.isMorpekoSpecies("Morpeko"), true, "Morpeko must match isMorpekoSpecies");
  assert.equal(engine.isMorpekoSpecies("Morpeko (Full Belly)"), true, "Morpeko Full Belly must match isMorpekoSpecies");
  assert.equal(engine.isAuraWheelMove("Aura Wheel"), true, "Aura Wheel must match isAuraWheelMove");
  assert.equal(engine.resolveEffectiveChargedMoveType("Morpeko", "Aura Wheel", "electric", false), "electric", "Full Belly Aura Wheel must resolve to electric");
  assert.equal(engine.resolveEffectiveChargedMoveType("Morpeko", "Aura Wheel", "electric", true), "dark", "Hangry Aura Wheel must resolve to dark");

  const morpekoBase = engine.findPokemonByName("Morpeko", "GREAT LEAGUE");
  const clodsireBase = engine.findPokemonByName("Clodsire", "GREAT LEAGUE");
  const azumarillBase = engine.findPokemonByName("Azumarill", "GREAT LEAGUE");
  assert.ok(morpekoBase && clodsireBase && azumarillBase, "Morpeko, Clodsire, and Azumarill must exist in pokemonDb");

  const morpekoEff = engine.computeEffectiveStatsForLeague(morpekoBase, "GREAT LEAGUE", 1499, "0/15/15");
  const clodsireEff = engine.computeEffectiveStatsForLeague(clodsireBase, "GREAT LEAGUE", 1499, "0/14/13");
  const azumarillEff = engine.computeEffectiveStatsForLeague(azumarillBase, "GREAT LEAGUE", 1499, "0/15/15");
  const awMove = engine.buildChargedMoveFromName("Aura Wheel", "electric", morpekoEff.chargedMoves || []);
  const pfMove = engine.buildChargedMoveFromName("Psychic Fangs", "psychic", morpekoEff.chargedMoves || []);

  const awElecClod = engine.calculateChargedDamage(morpekoEff, clodsireEff, awMove, false, false, 4, false).percentage;
  const awDarkClod = engine.calculateChargedDamage(morpekoEff, clodsireEff, awMove, false, false, 4, true).percentage;
  assert.ok(awDarkClod > awElecClod + 15, `Hangry Dark AW (${awDarkClod}%) must deal strictly more than Electric AW (${awElecClod}%) vs Clodsire`);

  const awElecAzu = engine.calculateChargedDamage(morpekoEff, azumarillEff, awMove, false, false, 4, false).percentage;
  const awDarkAzu = engine.calculateChargedDamage(morpekoEff, azumarillEff, awMove, false, false, 4, true).percentage;
  assert.ok(awElecAzu > awDarkAzu + 15, `Full Belly Electric AW (${awElecAzu}%) must deal strictly more than Hangry Dark AW (${awDarkAzu}%) vs Azumarill`);

  for (const s of [0, 1, 2]) {
    const pfClodPct = engine.calculateChargedDamage(morpekoEff, clodsireEff, pfMove).percentage;
    const cycClodStateful = engine.simulateTurnByTurnChargedCycle(pfMove, pfClodPct, awMove, awElecClod, 4.0, s, morpekoEff.types, null, 0, true, awElecClod, awDarkClod);
    const cycClodStaticElec = engine.simulateTurnByTurnChargedCycle(pfMove, pfClodPct, awMove, awElecClod, 4.0, s, morpekoEff.types, null, 0, false, 0, 0);
    if (s < 2) {
      assert.ok(cycClodStateful.effectivePressure > cycClodStaticElec.effectivePressure, `Morpeko vs Clodsire (${s}S) stateful alternation (${cycClodStateful.effectivePressure}) must exceed static Electric AW (${cycClodStaticElec.effectivePressure})`);
    } else {
      assert.ok(cycClodStateful.effectivePressure >= cycClodStaticElec.effectivePressure, `Morpeko vs Clodsire (2S) stateful alternation (${cycClodStateful.effectivePressure}) must be >= static Electric AW (${cycClodStaticElec.effectivePressure})`);
    }
    const brClod = engine.evaluateDiscreteShieldBattleRating({ id: "mrp", name: "Morpeko", cp: 1499, ivs: "0/15/15", fastMove: "Thunder Shock", chargedMove1: "Psychic Fangs", chargedMove2: "Aura Wheel" }, "Clodsire", s, s, "GREAT LEAGUE");
    const brAzu = engine.evaluateDiscreteShieldBattleRating({ id: "mrp", name: "Morpeko", cp: 1499, ivs: "0/15/15", fastMove: "Thunder Shock", chargedMove1: "Psychic Fangs", chargedMove2: "Aura Wheel" }, "Azumarill", s, s, "GREAT LEAGUE");
    assert.ok(brClod >= 1 && brClod <= 1000 && brAzu >= 1 && brAzu <= 1000, `Morpeko 1v1 ratings (${brClod}, ${brAzu}) must stay in valid 1..1000 range`);
  }

  const morpekoPacked = engine.packCombatantForLeague({ id: "m1", name: "Morpeko", cp: 1499, fastMove: "Thunder Shock", chargedMove1: "Psychic Fangs", chargedMove2: "Aura Wheel", ivs: "0/15/15" }, "GREAT LEAGUE");
  const clodsirePacked = engine.packCombatantForLeague({ id: "c1", name: "Clodsire", cp: 1499, fastMove: "Poison Sting", chargedMove1: "Earthquake", chargedMove2: "Stone Edge", ivs: "0/14/13" }, "GREAT LEAGUE");
  const azumarillPacked = engine.packCombatantForLeague({ id: "a1", name: "Azumarill", cp: 1499, fastMove: "Bubble", chargedMove1: "Ice Beam", chargedMove2: "Play Rough", ivs: "0/15/15" }, "GREAT LEAGUE");
  const stunfiskPacked = engine.packCombatantForLeague({ id: "g1", name: "Stunfisk (Galarian)", cp: 1498, fastMove: "Mud Shot", chargedMove1: "Rock Slide", chargedMove2: "Earthquake", ivs: "0/12/15" }, "GREAT LEAGUE");

  const vsClodSetup = engine.selectMoveZeroGc(morpekoPacked, clodsirePacked, 80, morpekoPacked.maxHp, 0, 0, clodsirePacked.maxHp, 0, engine.DEFAULT_COACH_OPPONENT_PRIORS, false, 0);
  assert.equal(vsClodSetup.moveIdx, 0, `Full Belly Morpeko @80E vs 0S Clodsire must choose Psychic Fangs (0) to flip AW to Dark, got ${vsClodSetup.moveIdx}`);

  const vsAzuDirect = engine.selectMoveZeroGc(morpekoPacked, azumarillPacked, 50, morpekoPacked.maxHp, 0, 0, azumarillPacked.maxHp, 0, engine.DEFAULT_COACH_OPPONENT_PRIORS, false, 0);
  assert.equal(vsAzuDirect.moveIdx, 1, `Full Belly Morpeko @50E vs 0S Azumarill must throw Electric Aura Wheel +1 Atk (1), got ${vsAzuDirect.moveIdx}`);

  const mrpTeam = [morpekoPacked, azumarillPacked, stunfiskPacked];
  const oppTeamClod = [clodsirePacked, azumarillPacked, stunfiskPacked];
  const baseMidState = {
    uIdx: 0, oIdx: 0, uHp: [100, 0, 0], oHp: [60, 0, 0],
    uE: [50, 0, 0], oE: [40, 0, 0], uSh: 0, oSh: 0,
    uSwSec: 60, oSwSec: 60, uAtkStg: [0, 0, 0], uDefStg: [0, 0, 0], oAtkStg: [0, 0, 0], oDefStg: [0, 0, 0],
    uMorpekoHangry: false, oMorpekoHangry: false
  };
  const roFull = engine.rollout3v3FromStateZeroGc(mrpTeam, oppTeamClod, baseMidState, "empirical_skilled");
  const roHang = engine.rollout3v3FromStateZeroGc(mrpTeam, oppTeamClod, { ...baseMidState, uMorpekoHangry: true }, "empirical_skilled");
  assert.ok(roHang.terminalWinProb > roFull.terminalWinProb, `Hangry start (${roHang.terminalWinProb}) vs 60% Clodsire must beat Full Belly (${roFull.terminalWinProb})`);

  // Shadow Parity Vectors: name normalization, Return legality, heuristic debiasing, What-If analyzer
  const spv = vectors.shadowParityVectors;
  assert.ok(spv, "shadowParityVectors must exist in tempo_golden_vectors.json");
  for (const nc of spv.shadowNameNormalizationCases) {
    const rec = engine.getRecommendedMovesForPokemon(nc.input, "GREAT LEAGUE");
    assert.ok(rec && rec.name === nc.expected, `Shadow normalization ${nc.input} -> expected ${nc.expected}, got ${rec?.name}`);
    assert.ok(engine.isShadowPokemonName(nc.input), `${nc.input} must be detected as Shadow`);
  }
  const rl = spv.returnLegalityCase;
  const toggledSableye = engine.buildShadowToggledMember(
    { id: "ret-1", name: rl.species, cp: 1499, fastMove: rl.fastMove, chargedMove1: rl.chargedMove1, chargedMove2: rl.chargedMove2, ivs: rl.ivs },
    true,
    rl.league
  );
  assert.equal(toggledSableye.member.name, "Shadow Sableye", "Sableye must toggle to Shadow Sableye");
  assert.ok(
    toggledSableye.member.chargedMove1.toLowerCase() !== "return" && toggledSableye.member.chargedMove2.toLowerCase() !== "return",
    "Shadow Sableye must replace illegal Return"
  );
  assert.notEqual(
    toggledSableye.member.chargedMove1.toLowerCase(),
    toggledSableye.member.chargedMove2.toLowerCase(),
    "Shadow Sableye replacement charged moves must not duplicate"
  );
  assert.ok(Boolean(toggledSableye.moveAdjustedNote), "Shadow Return replacement must emit moveAdjustedNote");

  const biasLg = spv.shadowBiasParitySpecies.league;
  let biasDiffSum = 0;
  let biasCnt = 0;
  for (const sp of spv.shadowBiasParitySpecies.species) {
    const nRec = engine.getRecommendedMovesForPokemon(sp, biasLg);
    const sRec = engine.getRecommendedMovesForPokemon(`Shadow ${sp}`, biasLg);
    assert.ok(nRec && sRec, `Recommendations must exist for ${sp} and Shadow ${sp}`);
    for (const opp of spv.shadowBiasParitySpecies.opponents) {
      const rNorm = engine.evaluateDiscreteShieldBattleRating(
        { id: `bn-${sp}`, name: nRec.name, cp: nRec.cp, fastMove: nRec.fastMove, chargedMove1: nRec.chargedMove1, chargedMove2: nRec.chargedMove2, ivs: nRec.defaultIvs },
        opp, 1, 1, biasLg
      );
      const rShad = engine.evaluateDiscreteShieldBattleRating(
        { id: `bs-${sp}`, name: sRec.name, cp: sRec.cp, fastMove: sRec.fastMove, chargedMove1: sRec.chargedMove1, chargedMove2: sRec.chargedMove2, ivs: sRec.defaultIvs },
        opp, 1, 1, biasLg
      );
      assert.ok(rShad >= 1 && rShad <= 1000 && rNorm >= 1 && rNorm <= 1000, "Heuristic Shadow/Normal ratings must stay in 1..1000");
      biasDiffSum += rShad - rNorm;
      biasCnt++;
    }
  }
  const meanShadowHeurDelta = biasDiffSum / Math.max(1, biasCnt);
  assert.ok(
    meanShadowHeurDelta >= -15,
    `Shadow heuristic mean delta vs Normal (${meanShadowHeurDelta.toFixed(1)}) must not suffer systemic penalty`
  );

  const whatIfMembers = spv.shadowWhatIfVector.team.map((sp, i) => {
    const r = engine.getRecommendedMovesForPokemon(sp, spv.shadowWhatIfVector.league);
    return {
      id: `wi-${i}`,
      name: r.name,
      cp: r.cp,
      fastMove: r.fastMove,
      chargedMove1: r.chargedMove1,
      chargedMove2: r.chargedMove2,
      ivs: r.defaultIvs
    };
  });
  const wiReport1 = engine.runTeamShadowWhatIfAnalysis(whatIfMembers, spv.shadowWhatIfVector.league);
  const wiReport2 = engine.runTeamShadowWhatIfAnalysis(whatIfMembers, spv.shadowWhatIfVector.league);
  assert.ok(wiReport1.combos.length >= 1 && wiReport1.combos.length <= 8, `combos length (${wiReport1.combos.length}) must be in 1..8`);
  assert.equal(wiReport1.baselineMask, 0, "All-Normal starting team must have baselineMask 0");
  assert.ok(wiReport1.recommendedEv >= wiReport1.baselineEv, `recommendedEv (${wiReport1.recommendedEv}) must be >= baselineEv (${wiReport1.baselineEv})`);
  assert.ok(["Balanced Shields", "Moderate Shield Demand", "High Shield Demand (Glass-Heavy)"].includes(wiReport1.recommendedCombo.bulkProfile.shieldPressureLabel));
  assert.equal(wiReport1.recommendedMask, wiReport2.recommendedMask, "Shadow What-If recommendation must be deterministic");
  assert.equal(wiReport1.recommendedEv, wiReport2.recommendedEv, "Shadow What-If EV must be deterministic");

  // Move Timing Option B (1-fast throw width + shortened Cycle 2+) & Turn-Based Basis ("turns") tests
  const findMon = (nm, lg) => engine.findPokemonByName ? engine.findPokemonByName(nm, lg) : engine.POKEMON_DATABASE[nm];
  const clodsire = findMon("Clodsire", "GREAT LEAGUE");
  const talonflame = findMon("Talonflame", "GREAT LEAGUE");
  assert.ok(clodsire && talonflame, "Clodsire and Talonflame must exist in POKEMON_DATABASE");
  const stOpp = engine.calculateOpponentMoveTimingRows(
    talonflame, "Clodsire", ["Clodsire", "Skarmory", "Sableye"], false, 2, "Poison Sting",
    ["Body Slam", "Earthquake"], "turns", "GREAT LEAGUE"
  );
  const stMy = engine.calculateMyMoveTimingRows(
    "Clodsire", talonflame, ["Body Slam", "Earthquake"],
    stOpp.rows.map((r) => r.myTapAtReady), false, 2, "Poison Sting",
    ["Talonflame"], stOpp.maxHorizonTurns, "GREAT LEAGUE", undefined, false, "turns"
  );
  // Talonflame Incinerate 5t/+20e -> Fly (45e) 3f=15t (+5t=20t), Flame Charge (50e) 3f=15t (+5t=20t), Brave Bird (55e) 3f=15t (+5t=20t)
  // Clodsire Poison Sting 2t/+9e -> Body Slam (40e) 5f=10t (+2t=12t, 5e left -> C2 4f=8t -> ready=18t, +2t=20t)
  assert.equal(stOpp.maxHorizonTurns, 20, "Clodsire vs Talonflame maxHorizonTurns must be 20 (15t + 5t throw)");
  const stBs = stMy.find((r) => r.name.toLowerCase().includes("body slam"));
  assert.ok(stBs && stBs.cycles.length >= 2, "Body Slam must fit 2 cycles in 20t horizon");
  assert.equal(stBs.cycles[0].visualStartTurn, 0);
  assert.equal(stBs.cycles[0].chargeTurns, 10);
  assert.equal(stBs.cycles[0].throwTurns, 2);
  assert.equal(stBs.cycles[0].readyTurn, 10);
  assert.equal(stBs.cycles[0].visualEndTurn, 12);
  assert.equal(stBs.cycles[1].visualStartTurn, 12);
  assert.equal(stBs.cycles[1].chargeTurns, 6, "Body Slam Cycle 2 charging must be shortened by 1 fast move (2t) from 8t to 6t");
  assert.equal(stBs.cycles[1].throwTurns, 2);
  assert.equal(stBs.cycles[1].readyTurn, 18);
  assert.equal(stBs.cycles[1].visualEndTurn, 20);
  assert.equal(stBs.displayReadyCount, 10);
  assert.equal(stBs.displayReadyUnit, "t");
  assert.equal(stBs.cycles[0].readyLabel, "10t");
  assert.equal(stBs.cycles[1].readyLabel, "18t");
  const stFly = stOpp.rows.find((r) => r.name.toLowerCase().includes("fly"));
  assert.ok(stFly && stFly.cycles.length >= 1);
  assert.equal(stFly.cycles[0].chargeTurns, 15);
  assert.equal(stFly.cycles[0].throwTurns, 5);
  assert.equal(stFly.cycles[0].readyTurn, 15);
  assert.equal(stFly.cycles[0].visualEndTurn, 20);
  assert.equal(stFly.displayReadyCount, 15);
  assert.equal(stFly.displayReadyUnit, "t");
  assert.equal(stFly.cycles[0].readyLabel, "15t");

  // Feraligatr (Shadow Claw 2t/+8e, Hydro Cannon 40e) vs Azumarill (Bubble 3t/+11e, Hydro Pump 75e) -> 7f=21t + 3t = 24t
  const azu = findMon("Azumarill", "GREAT LEAGUE");
  assert.ok(azu, "Azumarill must exist in POKEMON_DATABASE");
  const faOpp = engine.calculateOpponentMoveTimingRows(
    azu, "Feraligatr", ["Feraligatr", "Clodsire", "Mandibuzz"], false, 2, "Shadow Claw",
    ["Hydro Cannon", "Ice Beam"], "my_fasts", "GREAT LEAGUE"
  );
  const faMy = engine.calculateMyMoveTimingRows(
    "Feraligatr", azu, ["Hydro Cannon", "Ice Beam"],
    faOpp.rows.map((r) => r.myTapAtReady), false, 2, "Shadow Claw",
    ["Azumarill"], faOpp.maxHorizonTurns, "GREAT LEAGUE", undefined, false, "my_fasts"
  );
  assert.equal(faOpp.maxHorizonTurns, 24, "Feraligatr vs Azumarill (Hydro Pump 21t + 3t throw) must be 24t");
  const faHc = faMy.find((r) => r.name.toLowerCase().includes("hydro cannon"));
  assert.ok(faHc && faHc.cycles.length >= 2);
  assert.equal(faHc.cycles[0].chargeTurns, 10);
  assert.equal(faHc.cycles[0].throwTurns, 2);
  assert.equal(faHc.cycles[1].visualStartTurn, 12);
  assert.equal(faHc.cycles[1].chargeTurns, 8, "Feraligatr HC C2 charging must shorten from 10t to 8t");
  assert.equal(faHc.cycles[1].readyTurn, 20);
  assert.equal(faHc.cycles[1].visualEndTurn, 22);

  // 1t fast move width check: Palkia (Origin) Dragon Breath (1t) vs Ho-Oh Incinerate (5t)
  const hooh = findMon("Ho-Oh", "MASTER LEAGUE");
  assert.ok(hooh, "Ho-Oh must exist in POKEMON_DATABASE");
  for (const mode of ["my_fasts", "opp_fasts", "turns"]) {
    const phOpp = engine.calculateOpponentMoveTimingRows(
      hooh, "Palkia (Origin)", ["Palkia (Origin)", "Dialga (Origin)", "Landorus (Therian)"], false, 1, "Dragon Breath",
      ["Aqua Tail", "Spacial Rend"], mode, "MASTER LEAGUE"
    );
    const phMy = engine.calculateMyMoveTimingRows(
      "Palkia (Origin)", hooh, ["Aqua Tail", "Spacial Rend"],
      phOpp.rows.map((r) => r.myTapAtReady), false, 1, "Dragon Breath",
      ["Ho-Oh"], phOpp.maxHorizonTurns, "MASTER LEAGUE", undefined, false, mode
    );
    for (const r of phOpp.rows) {
      for (const cy of r.cycles) {
        assert.equal(cy.throwTurns, 5, `Ho-Oh throwTurns must be 5 in mode=${mode}`);
        assert.equal(cy.visualStartTurn + cy.chargeTurns, cy.readyTurn, `Telescoping sum must equal readyTurn in mode=${mode}`);
      }
      assert.equal(r.displayReadyUnit, mode === "turns" ? "t" : "f");
    }
    for (const r of phMy) {
      for (const cy of r.cycles) {
        assert.equal(cy.throwTurns, 1, `Palkia-O throwTurns must be 1 in mode=${mode}`);
        assert.equal(cy.visualStartTurn + cy.chargeTurns, cy.readyTurn, `Player telescoping sum must equal readyTurn in mode=${mode}`);
        if (mode === "turns") assert.ok(cy.readyLabel.endsWith("t"), "Turns mode My readyLabel must end with t");
      }
      assert.equal(r.displayReadyUnit, mode === "turns" ? "t" : "f");
    }
  }

  console.log(`[PASS] All 33 TypeScript Tempo Golden Parity + Shadow Parity + Morpeko Aura Wheel + Move Timing 1-Fast-Throw & Turns Parity (Elec ${awElecClod}%->Dark ${awDarkClod}% vs Clod; Elec ${awElecAzu}%->Dark ${awDarkAzu}% vs Azu) vectors passed!`);
} finally {
  if (fs.existsSync(outBundle)) fs.unlinkSync(outBundle);
  if (fs.existsSync(outBqBundle)) fs.unlinkSync(outBqBundle);
  if (fs.existsSync(outEloBundle)) fs.unlinkSync(outEloBundle);
  if (fs.existsSync(outModelsBundle)) fs.unlinkSync(outModelsBundle);
  if (fs.existsSync(outSyncBundle)) fs.unlinkSync(outSyncBundle);
}
