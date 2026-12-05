/**
 * Zero-Token Opponent Charge Move & Energy Auditor (`scripts/opp-energy-audit.mjs`)
 *
 * Cross-checks:
 *  1. Opponent `CHARGED_ATTACK` timeline events & `ENERGY_DEFICIT_THROW` / `ENERGY_OVERCOUNT_OR_UNDEDUCTED`
 *     anomalies broken down by fast-move turn duration (`1-Turn`, `2-Turn`, `3-Turn`, `4/5-Turn`).
 *  2. Masked pre-floor deficits (`floorAddedEnergy > 0` or `rawPreFloorEnergy < requiredMoveEnergy`) and
 *     per-battle repeated 1-move boundary deficits (`>= 2` throws in one battle).
 *  3. Deep-trace frame regressions (`_deep_trace.jsonl`):
 *     - `ONE_TURN_FALLBACK_CAP_STALL`: `phasePlayerTurns == 0 && phaseOppTurns == 4` stalling >= 900ms on 1t moves
 *     - `PRE_CUTSCENE_ROLLBACK_WIPE`: mid-phase `oppEnergy` drop >= 4E on the same species without a throw
 *     - `PRE_THROW_ZOOM_FLICKER_FREEZE`: 1-turn opponent gaining 0E across >= 1000ms zoom flicker before `opp` charge prompt
 *     - `OPP_CHARGE_UNDEDUCTED_RESIDUAL`: `opp` charge window ends with `oppEnergy >= 45` without a >= 35E deduction
 */

import fs from "node:fs";
import path from "node:path";

export const KNOWN_FAST_MOVE_STATS = {
  // 1-Turn (500ms)
  "dragon breath": { turns: 1, energy: 4 },
  "sand attack": { turns: 1, energy: 4 },
  psywave: { turns: 1, energy: 4 },
  "fury cutter": { turns: 1, energy: 4 },
  "lock-on": { turns: 1, energy: 5 },
  "lock on": { turns: 1, energy: 5 },
  "water gun": { turns: 1, energy: 3 },
  lick: { turns: 1, energy: 3 },
  "bug bite": { turns: 1, energy: 3 },
  tackle: { turns: 1, energy: 3 },
  bite: { turns: 1, energy: 4 },
  scratch: { turns: 1, energy: 4 },
  cut: { turns: 1, energy: 2 },
  // 2-Turn (1000ms)
  counter: { turns: 2, energy: 6 },
  "shadow claw": { turns: 2, energy: 8 },
  "mud shot": { turns: 2, energy: 9 },
  "psycho cut": { turns: 2, energy: 9 },
  "thunder shock": { turns: 2, energy: 9 },
  "powder snow": { turns: 2, energy: 8 },
  "fairy wind": { turns: 2, energy: 9 },
  "karate chop": { turns: 2, energy: 9 },
  "metal sound": { turns: 2, energy: 8 },
  "vine whip": { turns: 2, energy: 8 },
  "poison sting": { turns: 2, energy: 9 },
  "wing attack": { turns: 2, energy: 8 },
  "metal claw": { turns: 2, energy: 7 },
  "bullet punch": { turns: 2, energy: 7 },
  "poison jab": { turns: 2, energy: 7 },
  spark: { turns: 2, energy: 7 },
  "sucker punch": { turns: 2, energy: 7 },
  leafage: { turns: 2, energy: 8 },
  "ice fang": { turns: 2, energy: 6 },
  "fire fang": { turns: 2, energy: 6 },
  "thunder fang": { turns: 2, energy: 6 },
  "steel wing": { turns: 2, energy: 5 },
  "quick attack": { turns: 2, energy: 8 },
  ember: { turns: 2, energy: 9 },
  "razor leaf": { turns: 2, energy: 4 },
  acid: { turns: 2, energy: 8 },
  "rock throw": { turns: 2, energy: 5 },
  peck: { turns: 2, energy: 8 },
  // 3-Turn (1500ms)
  "force palm": { turns: 3, energy: 10 },
  "dragon tail": { turns: 3, energy: 12 },
  "mud-slap": { turns: 3, energy: 10 },
  "mud slap": { turns: 3, energy: 10 },
  snarl: { turns: 3, energy: 13 },
  "bullet seed": { turns: 3, energy: 13 },
  rollout: { turns: 3, energy: 13 },
  hex: { turns: 3, energy: 13 },
  geomancy: { turns: 3, energy: 13 },
  astonish: { turns: 3, energy: 10 },
  charm: { turns: 3, energy: 8 },
  waterfall: { turns: 3, energy: 10 },
  extrasensory: { turns: 3, energy: 10 },
  "fire spin": { turns: 3, energy: 10 },
  "air slash": { turns: 3, energy: 9 },
  "ice shard": { turns: 3, energy: 10 },
  "double kick": { turns: 3, energy: 12 },
  "smack down": { turns: 3, energy: 8 },
  "magical leaf": { turns: 3, energy: 10 },
  bubble: { turns: 3, energy: 11 },
  "water shuriken": { turns: 3, energy: 14 },
  // 4-Turn & 5-Turn (2000ms - 2500ms)
  "volt switch": { turns: 4, energy: 16 },
  confusion: { turns: 4, energy: 14 },
  gust: { turns: 4, energy: 14 },
  incinerate: { turns: 5, energy: 20 },
};

const KNOWN_ONE_TURN_META_SPECIES = new Set([
  "palkia (origin)",
  "palkia",
  "dialga (origin)",
  "dialga",
  "kyurem (white)",
  "registeel",
  "regidrago",
  "corviknight",
  "altaria",
]);

function bucketForTurns(turns) {
  if (turns === 1) return "1-Turn";
  if (turns === 2) return "2-Turn";
  if (turns === 3) return "3-Turn";
  if (turns >= 4) return "4/5-Turn";
  return "Unknown";
}

export function resolveFastMoveStats(fastMoveName, fallbackTurns, fallbackEnergy, detailText = "") {
  const detail = String(detailText || "");
  const rateMatch = detail.match(/\b(\d+)t\/(\d+)e\b/i);
  const nameFromDetail = (detail.match(/fast\s*=\s*([^;,()]+)/i)?.[1] || "")
    .replace(/\s+\d+t\/\d+e.*$/i, "")
    .trim();
  const cleanName = String(fastMoveName || nameFromDetail || "")
    .toLowerCase()
    .replace(/\s+\d+t\/\d+e.*$/i, "")
    .trim();
  const known = KNOWN_FAST_MOVE_STATS[cleanName];
  const parsedTurns = Number(fallbackTurns || (rateMatch ? rateMatch[1] : 0) || known?.turns || 0);
  const parsedEnergy = Number(fallbackEnergy || (rateMatch ? rateMatch[2] : 0) || known?.energy || 0);
  return {
    fastMoveName: String(fastMoveName || nameFromDetail || "").trim(),
    turns: parsedTurns > 0 ? parsedTurns : 0,
    energy: parsedEnergy > 0 ? parsedEnergy : 0,
    bucket: bucketForTurns(parsedTurns),
  };
}

function createEmptyBucket() {
  return {
    throws: 0,
    deficitsAny: 0,
    deficitsGt1Move: 0,
    repeated1MoveDeficitThrows: 0,
    floorMaskedDeficits: 0,
    overcountFlags: 0,
    deficitSumE: 0,
    maxDeficitE: 0,
    bannerOcr: 0,
    hpDelta: 0,
    defaultFallback: 0,
    unshieldedTotal: 0,
    unshieldedDmgMismatch20Pct: 0,
  };
}

function finalizeBucket(b) {
  const pct = (n, d) => (d > 0 ? Number(((n * 100) / d).toFixed(1)) : 0);
  return {
    throws: b.throws,
    deficitsAny: b.deficitsAny,
    deficitsGt1Move: b.deficitsGt1Move,
    repeated1MoveDeficitThrows: b.repeated1MoveDeficitThrows,
    floorMaskedDeficits: b.floorMaskedDeficits,
    overcountFlags: b.overcountFlags,
    avgDeficitE: b.deficitsAny > 0 ? Number((b.deficitSumE / b.deficitsAny).toFixed(1)) : 0,
    maxDeficitE: b.maxDeficitE,
    bannerOcrPct: pct(b.bannerOcr, b.throws),
    hpDeltaPct: pct(b.hpDelta, b.throws),
    defaultFallbackPct: pct(b.defaultFallback, b.throws),
    unshieldedDmgMismatchPct: pct(b.unshieldedDmgMismatch20Pct, b.unshieldedTotal),
  };
}

function inspectSingleDeepTrace(tracePath, battleMeta = {}) {
  const findings = [];
  let lines;
  try {
    const raw = fs.readFileSync(tracePath, "utf8");
    lines = raw.split(/\r?\n/).filter(Boolean);
  } catch {
    return findings;
  }
  if (lines.length < 15) return findings;

  const frames = [];
  for (let i = 0; i < lines.length; i++) {
    try {
      const obj = JSON.parse(lines[i]);
      if (obj && obj.frameIdx !== undefined) {
        frames.push(obj);
      }
    } catch {}
  }
  if (frames.length < 15) return findings;

  const battleId =
    battleMeta.battleId ||
    path.basename(tracePath).replace(/_deep_trace\.jsonl$/i, "");
  const oppFastBySpecies = battleMeta.oppFastBySpecies || {};

  let fallbackStallStartMs = -1;
  let fallbackStallStartT = 0;
  let fallbackStallOpp = "";
  let fallbackStallE = -1;
  let fallbackCapStallLogged = false;

  let chargeWindowActive = false;
  let chargeWindowStartMs = 0;
  let chargeWindowStartOppE = 0;
  let chargeWindowMinOppE = 100;
  let chargeWindowMaxOppE = 0;
  let chargeWindowSpecies = "";

  let prev = frames[0];
  let prevEms = Number(prev.battleElapsedMs ?? prev.videoElapsedMs ?? 0);
  let lastRollbackMs = -99999;

  const isOneTurnSpeciesOrFrame = (f) => {
    const sp = String(f.activeOppSpecies || "").trim();
    const fast = String(f.oppFastMoveResolved || oppFastBySpecies[sp.toLowerCase()] || "").toLowerCase();
    const fastInfo = resolveFastMoveStats(fast, 0, 0);
    if (fastInfo.turns === 1) return { is1Turn: true, fastName: fastInfo.fastMoveName || fast };
    if (fastInfo.turns > 1) return { is1Turn: false, fastName: fastInfo.fastMoveName || fast };
    const cleanSp = sp.replace(/^Shadow\s+/i, "").toLowerCase();
    if (KNOWN_ONE_TURN_META_SPECIES.has(cleanSp)) {
      return { is1Turn: true, fastName: "1-turn meta default" };
    }
    return { is1Turn: false, fastName: fast };
  };

  for (let i = 1; i < frames.length; i++) {
    const c = frames[i];
    const cEms = Number(c.battleElapsedMs ?? c.videoElapsedMs ?? prevEms);
    const dtFrameMs = Math.max(0, cEms - prevEms);
    const tSec = Number((cEms / 1000).toFixed(2));
    const oppSp = String(c.activeOppSpecies || "");
    const prevOppSp = String(prev.activeOppSpecies || "");
    const sameOpp = Boolean(oppSp && oppSp === prevOppSp && !/^Waiting/i.test(oppSp));
    const oE = Number(c.oppEnergy ?? 0);
    const prevOE = Number(prev.oppEnergy ?? 0);
    const oT = Number(c.phaseOppTurns ?? 0);
    const pT = Number(c.phasePlayerTurns ?? 0);
    const cut = Boolean(c.isCutsceneActive);
    const pAct = String(c.pendingChargeActor || "");
    const prevPAct = String(prev.pendingChargeActor || "");
    const { is1Turn, fastName } = isOneTurnSpeciesOrFrame(c);

    // 1. 1-Turn Fallback-Cap Stall (`phasePlayerTurns === 0 && phaseOppTurns === 4`)
    if (
      sameOpp &&
      is1Turn &&
      pT === 0 &&
      oT === 4 &&
      !cut &&
      !pAct &&
      !c.isIntroCountdownActive &&
      !c.isTopCountdownActive
    ) {
      if (fallbackStallStartMs < 0 || fallbackStallE !== oE || fallbackStallOpp !== oppSp) {
        fallbackStallStartMs = cEms;
        fallbackStallStartT = tSec;
        fallbackStallOpp = oppSp;
        fallbackStallE = oE;
        fallbackCapStallLogged = false;
      } else if (!fallbackCapStallLogged && cEms - fallbackStallStartMs >= 900) {
        fallbackCapStallLogged = true;
        findings.push({
          type: "ONE_TURN_FALLBACK_CAP_STALL",
          severity: "HIGH",
          battleId,
          appVersion: battleMeta.appVersion || "unknown",
          league: battleMeta.league || "unknown",
          screenName: battleMeta.screenName || "unknown",
          species: oppSp,
          fastMove: fastName || "1-turn",
          tSec: fallbackStallStartT,
          durationMs: Math.round(cEms - fallbackStallStartMs),
          frozenOppEnergy: oE,
          detail: `OPP ${oppSp} stalled at oT=4 (${oE}E) with pT=0 for ${Math.round(cEms - fallbackStallStartMs)}ms (fallback cap freeze)`,
        });
      }
    } else if (!sameOpp || oE !== fallbackStallE || oT !== 4 || pT > 0 || pAct === "opp") {
      // Allow brief (<700ms) cutscene flicker without resetting active stall measurement unless state moved
      if (!cut || !sameOpp || dtFrameMs > 700 || pAct === "opp" || oE !== fallbackStallE || oT !== 4) {
        fallbackStallStartMs = -1;
        fallbackStallE = -1;
        fallbackCapStallLogged = false;
      }
    }

    // 2. Mid-phase Pre-Cutscene Rollback Wipe (oppEnergy drops >= 4E while no charged attack finalized)
    const prevFastStr = String(prev?.oppFastMoveResolved || "").trim();
    const curFastStr = String(c?.oppFastMoveResolved || "").trim();
    const prevFastStatus = String(prev?.oppFastMoveStatus || "").trim().toLowerCase();
    const curFastStatus = String(c?.oppFastMoveStatus || "").trim().toLowerCase();
    const isFastMoveRelockRescale = Boolean(
      (curFastStr && prevFastStr.toLowerCase() !== curFastStr.toLowerCase()) ||
        (prevFastStatus && curFastStatus && prevFastStatus !== curFastStatus && curFastStatus.includes("confirmed_non_standard"))
    );
    const curFastStats = resolveFastMoveStats(fastName, 0, 0);
    const prevPT = Number(prev?.phasePlayerTurns ?? 0);
    const curPT = Number(c?.phasePlayerTurns ?? 0);
    const prevOT = Number(prev?.phaseOppTurns ?? 0);
    const curOT = Number(c?.phaseOppTurns ?? 0);
    const prevUE = Number(prev?.userEnergy ?? 0);
    const curUE = Number(c?.userEnergy ?? 0);
    const isSymmetricProactiveTimeout = Boolean(
      dtFrameMs <= 1000 &&
        prevOE - oE <= Math.max(4, curFastStats.energy || 10) &&
        prevUE - curUE >= 1 &&
        prevPT > curPT &&
        prevOT > curOT &&
        Number(c?.committedOppHpPct ?? c?.rawOppHpPct ?? 0) > 0
    );
    const isSingleStepProactiveTimeout = Boolean(
      (dtFrameMs <= 600 &&
        prevOE - oE <= Math.max(4, curFastStats.energy || 10) &&
        Boolean(prev?.proactivePending) &&
        !Boolean(c?.proactivePending)) ||
        isSymmetricProactiveTimeout
    );
    if (
      sameOpp &&
      prevOE - oE >= 4 &&
      prevOE < 100 &&
      !prevPAct &&
      !pAct &&
      !isFastMoveRelockRescale &&
      !isSingleStepProactiveTimeout &&
      cEms - lastRollbackMs > 2000 &&
      !/used\s+/i.test(String(c.ocrMidBannerText || ""))
    ) {
      lastRollbackMs = cEms;
      findings.push({
        type: "PRE_CUTSCENE_ROLLBACK_WIPE",
        severity: prevOE - oE >= 8 ? "HIGH" : "WARN",
        battleId,
        appVersion: battleMeta.appVersion || "unknown",
        league: battleMeta.league || "unknown",
        screenName: battleMeta.screenName || "unknown",
        species: oppSp,
        fastMove: fastName || "",
        tSec,
        energyBefore: prevOE,
        energyAfter: oE,
        lostEnergy: prevOE - oE,
        detail: `OPP ${oppSp} mid-phase oppEnergy dropped ${prevOE}E -> ${oE}E (-${prevOE - oE}E) without a charged throw`,
      });
    }

    // 3. Opponent Charge Window Exit Without Energy Deduction
    if (!chargeWindowActive && pAct === "opp") {
      chargeWindowActive = true;
      chargeWindowStartMs = cEms;
      chargeWindowStartOppE = prevOE;
      chargeWindowMinOppE = oE;
      chargeWindowMaxOppE = Math.max(prevOE, oE);
      chargeWindowSpecies = oppSp;
    } else if (chargeWindowActive && pAct === "opp") {
      chargeWindowMinOppE = Math.min(chargeWindowMinOppE, oE);
      chargeWindowMaxOppE = Math.max(chargeWindowMaxOppE, oE);
    } else if (chargeWindowActive && pAct !== "opp") {
      const windowSpanMs = cEms - chargeWindowStartMs;
      const netDrop = chargeWindowMaxOppE - oE;
      if (
        sameOpp &&
        oppSp === chargeWindowSpecies &&
        windowSpanMs >= 1800 &&
        netDrop < 35 &&
        oE >= 45
      ) {
        findings.push({
          type: "OPP_CHARGE_UNDEDUCTED_RESIDUAL",
          severity: "HIGH",
          battleId,
          appVersion: battleMeta.appVersion || "unknown",
          league: battleMeta.league || "unknown",
          screenName: battleMeta.screenName || "unknown",
          species: oppSp,
          fastMove: fastName || "",
          tSec,
          energyBefore: chargeWindowMaxOppE,
          energyAfter: oE,
          detail: `OPP ${oppSp} exited charged throw (${Math.round(windowSpanMs)}ms) with residual ${oE}E (max ${chargeWindowMaxOppE}E, drop ${netDrop}E < 35E)`,
        });
      }
      chargeWindowActive = false;
    }

    prev = c;
    prevEms = cEms;
  }

  return findings;
}

export function auditOppChargeMovesAndEnergy({
  records = [],
  dvrBundles = {},
  rootDir = process.cwd(),
  recentDays = 7,
}) {
  const cutoffMs = Date.now() - recentDays * 24 * 60 * 60 * 1000;
  const buckets = {
    "1-Turn": createEmptyBucket(),
    "2-Turn": createEmptyBucket(),
    "3-Turn": createEmptyBucket(),
    "4/5-Turn": createEmptyBucket(),
    Unknown: createEmptyBucket(),
  };
  const recent7dBuckets = {
    "1-Turn": createEmptyBucket(),
    "2-Turn": createEmptyBucket(),
    "3-Turn": createEmptyBucket(),
    "4/5-Turn": createEmptyBucket(),
    Unknown: createEmptyBucket(),
  };

  const hotspots = new Map();
  const battleById = new Map();
  const oppFastByBattleAndSpecies = new Map();
  const repeated1MoveDeficitBattles = [];
  const allEnergyEvents = [];

  for (const r of records) {
    if (!r) continue;
    const bid = r.battleId || r.id || "";
    const appVer = r.appVersion || r.scannerSettings?.appVersion || r.schemaVersion || "unknown";
    const trainer = r.screenName || r.uploaderHandle || r.githubUser || "unknown";
    const league = r.league || "unknown";
    const tsMs = Number(r.timestampMs || r.ts || 0);
    const isRecent7d = !tsMs || tsMs >= cutoffMs;

    const specMap = {};
    for (const o of r.oppTeamSpecs || []) {
      if (o?.species) {
        const spKey = String(o.species).toLowerCase();
        specMap[spKey] = {
          fastMove: o.inferredFastMove || "",
          turns: o.fastTurns || 0,
          energy: o.fastEnergy || 0,
        };
      }
    }
    if (bid) {
      battleById.set(bid, { battleId: bid, appVersion: appVer, league, screenName: trainer, tsMs });
      oppFastByBattleAndSpecies.set(bid, specMap);
    }

    const events = Array.isArray(r.timelineEvents) ? r.timelineEvents : [];
    const oppCharged = events.filter((e) => e && e.type === "CHARGED_ATTACK" && String(e.actor || "").toLowerCase() === "opp");
    const anomalies = Array.isArray(r.anomalies) ? r.anomalies : [];
    const oppOvercountCount = anomalies.filter(
      (a) => a && a.type === "ENERGY_OVERCOUNT_OR_UNDEDUCTED" && String(a.actor || "opp").toLowerCase() === "opp"
    ).length;

    let oneMoveDeficitCountInBattle = 0;
    const oneMoveDeficitDetails = [];

    const recordThrow = (info, isEvent) => {
      const targetBuckets = isRecent7d ? [buckets, recent7dBuckets] : [buckets];
      const spLower = String(info.species || "").replace(/^Shadow\s+/i, "").toLowerCase();
      const spSpec = specMap[String(info.species || "").toLowerCase()] || specMap[spLower];
      const fastInfo = resolveFastMoveStats(
        info.fastMove || spSpec?.fastMove,
        info.fastTurns || spSpec?.turns,
        info.fastEnergy || spSpec?.energy,
        info.detail || ""
      );
      const bucketKey = buckets[fastInfo.bucket] ? fastInfo.bucket : "Unknown";
      const oneMoveE = fastInfo.energy > 0 ? fastInfo.energy : 0;
      const deficit = Math.max(0, Number(info.deficit || 0));
      const isGt1Move = oneMoveE > 0 ? deficit > oneMoveE : deficit >= 8;
      const is1MoveBoundary = deficit > 0 && oneMoveE > 0 && deficit <= oneMoveE;
      if (is1MoveBoundary && isEvent) {
        oneMoveDeficitCountInBattle++;
        oneMoveDeficitDetails.push({ tSec: info.tSec, species: info.species, moveName: info.moveName, deficitE: deficit, bucketKey });
      }

      for (const bMap of targetBuckets) {
        const b = bMap[bucketKey];
        if (isEvent) {
          b.throws++;
          if (info.source === "BANNER_OCR") b.bannerOcr++;
          else if (info.source === "HP_DELTA") b.hpDelta++;
          else if (info.source === "DEFAULT_FALLBACK") b.defaultFallback++;
          if (info.shielded === false && info.hpDeltaPct != null && info.expectedDmgPct != null && Number(info.hpAfterPct ?? 1) > 0) {
            b.unshieldedTotal++;
            if (Math.abs(Number(info.hpDeltaPct) - Number(info.expectedDmgPct)) >= 20) {
              b.unshieldedDmgMismatch20Pct++;
            }
          }
        }
        if (deficit > 0) {
          b.deficitsAny++;
          if (isGt1Move) b.deficitsGt1Move++;
          if (Number(info.floorAddedEnergy || 0) > 0) b.floorMaskedDeficits++;
          b.deficitSumE += deficit;
          if (deficit > b.maxDeficitE) b.maxDeficitE = deficit;
        }
      }

      if (deficit > 0) {
        allEnergyEvents.push({
          battleId: bid,
          appVersion: appVer,
          league,
          screenName: trainer,
          tsMs,
          tSec: info.tSec,
          species: info.species,
          moveName: info.moveName,
          fastMove: fastInfo.fastMoveName || "?",
          fastTurns: fastInfo.turns || null,
          fastEnergy: fastInfo.energy || null,
          bucket: bucketKey,
          rawPreFloorEnergy: info.rawPreFloorEnergy ?? info.preEnergy ?? null,
          requiredMoveEnergy: info.reqEnergy ?? null,
          floorAddedEnergy: info.floorAddedEnergy ?? 0,
          deficitE: deficit,
          source: info.source || "?",
          exceeds1Move: isGt1Move,
        });

        const hKey = `${info.species || "?"} | ${info.moveName || "?"} | ${fastInfo.fastMoveName || bucketKey}`;
        const prevH = hotspots.get(hKey) || {
          species: info.species || "?",
          moveName: info.moveName || "?",
          fastMove: fastInfo.fastMoveName || "?",
          turnBucket: bucketKey,
          count: 0,
          gt1MoveCount: 0,
          maxDeficitE: 0,
          sumDeficitE: 0,
          latestBattleId: bid,
          latestAppVersion: appVer,
        };
        prevH.count++;
        if (isGt1Move) prevH.gt1MoveCount++;
        prevH.sumDeficitE += deficit;
        if (deficit > prevH.maxDeficitE) prevH.maxDeficitE = deficit;
        if (tsMs >= (prevH._ts || 0)) {
          prevH._ts = tsMs;
          prevH.latestBattleId = bid;
          prevH.latestAppVersion = appVer;
        }
        hotspots.set(hKey, prevH);
      }
    };

    if (oppCharged.length > 0) {
      for (const ev of oppCharged) {
        const sp = ev.activePokemon || "";
        const reqE = Number(ev.requiredMoveEnergy || 0);
        const rawPre = ev.rawPreFloorEnergy ?? ev.preThrowEnergy ?? null;
        const evDeficit = Number(
          ev.energyDeficit || (reqE > 0 && rawPre != null && rawPre < reqE ? reqE - rawPre : 0)
        );
        recordThrow(
          {
            tSec: ev.t ?? 0,
            species: sp,
            moveName: ev.inferredMoveName || "",
            fastMove: ev.oppFastMove || "",
            fastTurns: ev.oppFastTurns || 0,
            fastEnergy: ev.oppFastEnergy || 0,
            preEnergy: ev.preThrowEnergy ?? null,
            rawPreFloorEnergy: rawPre,
            reqEnergy: reqE || null,
            floorAddedEnergy: ev.floorAddedEnergy ?? 0,
            deficit: evDeficit,
            source: ev.moveResolutionSource || "UNKNOWN",
            shielded: ev.shielded,
            hpDeltaPct: ev.hpDeltaPct,
            expectedDmgPct: ev.expectedMoveDmgPct,
            hpAfterPct: ev.hpAfterPct,
          },
          true
        );
      }
    } else {
      // Fallback for older anomaly-only records lacking timelineEvents
      for (const a of anomalies) {
        if ((a?.type === "ENERGY_DEFICIT_THROW" || a?.type === "ENERGY_DEFICIT_AT_THROW") && String(a?.actor || "").toLowerCase() === "opp") {
          recordThrow(
            {
              tSec: a.tSec ?? 0,
              species: a.species || "",
              moveName: a.moveName || "",
              fastMove: a.fastMove || "",
              fastTurns: a.fastTurns || 0,
              fastEnergy: a.fastEnergy || 0,
              preEnergy: a.detectedEnergyBefore ?? null,
              rawPreFloorEnergy: a.rawPreFloorEnergy ?? a.detectedEnergyBefore ?? null,
              reqEnergy: a.requiredMoveEnergy ?? null,
              floorAddedEnergy: a.floorAddedEnergy ?? 0,
              deficit: a.energyDeficit ?? 0,
              source: a.moveResolutionSource || "UNKNOWN",
              detail: a.detail || "",
            },
            false
          );
        }
      }
    }

    // Track overcount anomaly counters & repeated 1-move boundary deficits within the same battle
    if (oppOvercountCount > 0) {
      buckets.Unknown.overcountFlags += oppOvercountCount;
      if (isRecent7d) recent7dBuckets.Unknown.overcountFlags += oppOvercountCount;
    }
    if (oneMoveDeficitCountInBattle >= 2) {
      repeated1MoveDeficitBattles.push({
        battleId: bid,
        appVersion: appVer,
        league,
        screenName: trainer,
        tsMs,
        count: oneMoveDeficitCountInBattle,
        throws: oneMoveDeficitDetails,
      });
      for (const d of oneMoveDeficitDetails) {
        const b = buckets[d.bucketKey];
        if (b) b.repeated1MoveDeficitThrows++;
        if (isRecent7d && recent7dBuckets[d.bucketKey]) {
          recent7dBuckets[d.bucketKey].repeated1MoveDeficitThrows++;
        }
      }
    }
  }

  // Gather candidate _deep_trace.jsonl paths (from dvrBundles + recordings directory)
  const traceCandidates = new Map();
  for (const [bId, bundle] of Object.entries(dvrBundles || {})) {
    const rawP = bundle?.tracePath || bundle?.localTracePath || "";
    const resolved = rawP ? (path.isAbsolute(rawP) ? rawP : path.resolve(rootDir, rawP)) : "";
    if (resolved && fs.existsSync(resolved)) {
      const mtimeMs = Number(Date.parse(bundle.uploadedAt || "") || fs.statSync(resolved).mtimeMs || 0);
      traceCandidates.set(resolved, {
        tracePath: resolved,
        battleId: bId,
        mtimeMs,
        appVersion: bundle.appVersion || battleById.get(bId)?.appVersion || "unknown",
        league: bundle.league || battleById.get(bId)?.league || "unknown",
        screenName: bundle.screenName || battleById.get(bId)?.screenName || "unknown",
      });
    }
  }

  const recordingsDir = path.join(rootDir, ".aistudio", "telemetry_cache", "recordings");
  if (fs.existsSync(recordingsDir)) {
    const walkTraces = (dirPath) => {
      let entries = [];
      try {
        entries = fs.readdirSync(dirPath, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of entries) {
        const full = path.join(dirPath, ent.name);
        if (ent.isDirectory()) {
          walkTraces(full);
        } else if (ent.isFile() && ent.name.endsWith("_deep_trace.jsonl") && !traceCandidates.has(full)) {
          try {
            const st = fs.statSync(full);
            const bid = ent.name.replace(/_deep_trace\.jsonl$/i, "");
            const recMeta = battleById.get(bid);
            traceCandidates.set(full, {
              tracePath: full,
              battleId: bid,
              mtimeMs: recMeta?.tsMs || st.mtimeMs,
              appVersion: recMeta?.appVersion || "unknown",
              league: recMeta?.league || "unknown",
              screenName: recMeta?.screenName || path.basename(path.dirname(full)),
            });
          } catch {}
        }
      }
    };
    walkTraces(recordingsDir);
  }

  const recentTraces = Array.from(traceCandidates.values())
    .filter((c) => c.mtimeMs >= cutoffMs)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, 60);

  const deepTraceFindings = [];
  const deepTraceCountsByType = {
    ONE_TURN_FALLBACK_CAP_STALL: 0,
    PRE_CUTSCENE_ROLLBACK_WIPE: 0,
    OPP_CHARGE_UNDEDUCTED_RESIDUAL: 0,
  };

  for (const cand of recentTraces) {
    let meta = {
      battleId: cand.battleId,
      appVersion: cand.appVersion,
      league: cand.league,
      screenName: cand.screenName,
      oppFastBySpecies: {},
    };
    const fastMapRaw = oppFastByBattleAndSpecies.get(cand.battleId);
    if (fastMapRaw) {
      for (const [k, v] of Object.entries(fastMapRaw)) {
        if (v?.fastMove) meta.oppFastBySpecies[k] = v.fastMove;
      }
    }
    const found = inspectSingleDeepTrace(cand.tracePath, meta);
    for (const f of found) {
      deepTraceCountsByType[f.type] = (deepTraceCountsByType[f.type] || 0) + 1;
      deepTraceFindings.push(f);
    }
  }

  const finalizedBuckets = Object.fromEntries(
    Object.entries(buckets).map(([k, v]) => [k, finalizeBucket(v)])
  );
  const finalizedRecentBuckets = Object.fromEntries(
    Object.entries(recent7dBuckets).map(([k, v]) => [k, finalizeBucket(v)])
  );
  const topDeficitHotspots = Array.from(hotspots.values())
    .sort((a, b) => b.gt1MoveCount - a.gt1MoveCount || b.maxDeficitE - a.maxDeficitE || b.count - a.count)
    .slice(0, 12)
    .map(({ _ts, ...rest }) => ({
      ...rest,
      avgDeficitE: rest.count > 0 ? Number((rest.sumDeficitE / rest.count).toFixed(1)) : 0,
    }));

  allEnergyEvents.sort((a, b) => (b.tsMs || 0) - (a.tsMs || 0));

  return {
    recentDays,
    overallByTurnBucket: finalizedBuckets,
    recent7dByTurnBucket: finalizedRecentBuckets,
    repeated1MoveDeficitBattlesCount: repeated1MoveDeficitBattles.length,
    repeated1MoveDeficitBattles: repeated1MoveDeficitBattles.slice(0, 15),
    topDeficitHotspots,
    recentDeficitThrows: allEnergyEvents.slice(0, 25),
    deepTraceAudit: {
      tracesScanned: recentTraces.length,
      countsByType: deepTraceCountsByType,
      findingsCount: deepTraceFindings.length,
      findings: deepTraceFindings.slice(0, 25),
    },
  };
}
