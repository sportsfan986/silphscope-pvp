import type { WebBattleLogEntry } from '../components/AppThemeAndModels';
import type { MoveTimingGrade } from './battleQuality';
import type { EloTiltAnalyticsReport, TeamAttributionRow } from './eloTiltAnalytics';
import type { GblRankRampStatus } from './gblRankRamp';
import type { TeamMember, TeamPreset } from './pokemonDb';

// =============================================================================
// SilphScope PvP — Creator & Sharing Suite Analytics & ?team= Deep-Link Codec
// 1:1 parity with CreatorCardsAnalyticsEngine.kt
// Note: Do NOT re-export from gblData.ts to avoid circular imports.
// =============================================================================

export interface DecodedCompactSlot {
  name: string;
  isShadow: boolean;
  fastMove: string;
  chargedMove1: string;
  chargedMove2: string;
  ivs: string;
  isBestBuddy: boolean;
  plusMoveLevel: number;
  cp: number;
}

export interface DecodedCompactTeam {
  league: string;
  slots: DecodedCompactSlot[];
  compactString: string;
}

export interface TeamCardSlotSummary {
  roleLabel: 'LEAD' | 'SAFE SWAP' | 'CLOSER';
  rawName: string;
  displayName: string;
  isShadow: boolean;
  cp: number;
  ivs: string;
  fastMove: string;
  chargedMove1: string;
  chargedMove2: string;
  isBestBuddy: boolean;
  plusMoveLevel: number;
}

export interface TeamCardSummary {
  teamName: string;
  leagueLabel: string;
  archetype: string;
  slots: TeamCardSlotSummary[];
  wins: number;
  losses: number;
  winPct: number;
  netEloDelta: number | null;
  avgBmfPct: number | null;
  totalWae: number | null;
  avgWaePct: number | null;
  avgEq: number | null;
  avgExecGrade: 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';
  timingOptPct: number | null;
  timingGrade: MoveTimingGrade;
  topMetaWinsCount: number;
  topMetaTargetsTotal: number;
  coreCoveragePct: number;
  simEvBr: number;
  compactImportString: string;
  teamShareUrl: string;
}

export interface GblWrappedTeamSpot {
  teamName: string;
  leagueLabel: string;
  mons: Array<{ rawName: string; displayName: string; isShadow: boolean }>;
  wins: number;
  losses: number;
  winPct: number;
  netEloDelta: number | null;
  totalWae: number | null;
}

export interface GblWrappedMvpSwap {
  speciesRaw: string;
  displayName: string;
  isShadow: boolean;
  swapsCount: number;
  winPct: number;
}

export interface GblWrappedNemesisLead {
  speciesRaw: string;
  displayName: string;
  isShadow: boolean;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
}

export interface GblWrappedSummary {
  scopeLabel: string;
  seasonTitle: string;
  totalBattles: number;
  wins: number;
  losses: number;
  winPct: number;
  peakElo: number | null;
  finalElo: number | null;
  netEloDelta: number | null;
  rankMilestoneLabel: string;
  sparklineValues: number[];
  sparklineMode: 'elo' | 'winrate';
  topClimberTeam: GblWrappedTeamSpot | null;
  mvpSafeSwap: GblWrappedMvpSwap | null;
  avgBmfPct: number | null;
  finalLuckNet: number | null;
  finalSkillWae: number | null;
  avgEq: number | null;
  avgExecGrade: 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';
  timingOptPct: number | null;
  timingGrade: MoveTimingGrade;
  nemesisLead: GblWrappedNemesisLead | null;
  unfavorableComebackPct: number | null;
  unfavorableExpectedBmfPct: number | null;
  sweetSpotLabel: string;
  sweetSpotDetail: string;
}

export interface ClutchHighlightWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  headline: string;
  anchorSec: number;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const HIDE_NAMES_IGN_NORMALIZED_RECTS: {
  activeLeft: NormalizedRect;
  activeRight: NormalizedRect;
  introLeft: NormalizedRect;
  introRight: NormalizedRect;
} = {
  activeLeft: { x: 0.02, y: 0.118, w: 0.36, h: 0.032 },
  activeRight: { x: 0.62, y: 0.118, w: 0.36, h: 0.032 },
  introLeft: { x: 0.04, y: 0.16, w: 0.42, h: 0.08 },
  introRight: { x: 0.54, y: 0.16, w: 0.42, h: 0.08 }
};

export function cleanCreatorLeagueLabel(raw?: string | null): string {
  const stripped = String(raw || '')
    .trim()
    .replace(/\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$/i, '')
    .trim();
  const u = stripped.toUpperCase();
  if (!stripped) return 'Great League';
  if (u === 'GREAT LEAGUE') return 'Great League';
  if (u === 'ULTRA LEAGUE') return 'Ultra League';
  if (u === 'MASTER LEAGUE') return 'Master League';
  if (u === 'MEGA MASTER LEAGUE') return 'Mega Master League';
  if (u === 'MEGA ULTRA LEAGUE') return 'Mega Ultra League';
  if (u === 'MEGA GREAT LEAGUE') return 'Mega Great League';
  if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
  if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
  if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
  return stripped.replace(/\bBattle\s+Frontier\b/gi, 'BF');
}

export function isShadowSpeciesName(raw?: string | null): boolean {
  const s = String(raw || '').trim();
  return /^S_/i.test(s) || /^Shadow\s+/i.test(s) || /\(Shadow\)/i.test(s) || /_shadow$/i.test(s);
}

export function stripShadowPrefixAndTag(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/^S_/i, '')
    .replace(/^Shadow\s+/i, '')
    .replace(/\s*\(Shadow\)\s*/gi, '')
    .replace(/_shadow$/i, '')
    .trim();
}

export function formatShadowShortName(raw?: string | null, explicitShadow?: boolean): string {
  const isShad = explicitShadow === true || isShadowSpeciesName(raw);
  const clean = stripShadowPrefixAndTag(raw) || 'Unknown';
  return isShad ? `S_${clean}` : clean;
}

export function scoreToExecGrade(score?: number | null): 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A' {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'N/A';
  if (score >= 91) return 'S';
  if (score >= 82) return 'A';
  if (score >= 70) return 'B';
  if (score >= 56) return 'C';
  return 'D';
}

function sanitizeCodecField(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/[|;~?#&]/g, ' ')
    .replace(/\s+/g, ' ');
}

function toCompactLeagueCode(rawLeague?: string | null): string {
  const upper = cleanCreatorLeagueLabel(rawLeague).toUpperCase();
  if (upper === 'GREAT LEAGUE') return 'gl';
  if (upper === 'ULTRA LEAGUE') return 'ul';
  if (upper === 'MASTER LEAGUE') return 'ml';
  if (upper === 'MEGA GREAT LEAGUE') return 'mgl';
  if (upper === 'MEGA ULTRA LEAGUE') return 'mul';
  if (upper === 'MEGA MASTER LEAGUE') return 'mml';
  if (upper === 'LITTLE CUP') return 'lc';
  return sanitizeCodecField(rawLeague || 'GREAT LEAGUE');
}

function fromCompactLeagueCode(code?: string | null): string {
  const clean = String(code || '').trim();
  const low = clean.toLowerCase();
  if (low === 'gl') return 'GREAT LEAGUE';
  if (low === 'ul') return 'ULTRA LEAGUE';
  if (low === 'ml') return 'MASTER LEAGUE';
  if (low === 'mgl') return 'MEGA GREAT LEAGUE';
  if (low === 'mul') return 'MEGA ULTRA LEAGUE';
  if (low === 'mml') return 'MEGA MASTER LEAGUE';
  if (low === 'lc') return 'LITTLE CUP';
  return clean.toUpperCase() || 'GREAT LEAGUE';
}

export function encodeCompactTeamImportString(preset: Pick<TeamPreset, 'league' | 'pokemon'>): string {
  const lgCode = toCompactLeagueCode(preset.league);
  const slots = (preset.pokemon || []).slice(0, 3).map((m: TeamMember) => {
    const sh = isShadowSpeciesName(m.name);
    const base = sanitizeCodecField(stripShadowPrefixAndTag(m.name));
    const speciesTok = sh ? `S_${base}` : base;
    const fMove = sanitizeCodecField(m.fastMove);
    const c1 = sanitizeCodecField(m.chargedMove1);
    const c2 = sanitizeCodecField(m.chargedMove2);
    const ivs = sanitizeCodecField(m.ivs || '');
    const bb = m.isBestBuddy ? '1' : '0';
    const plus = Math.max(0, Math.min(4, Number(m.plusMoveLevel) || 0));
    const cp = Math.max(0, Math.round(Number(m.cp) || 0));
    return [speciesTok, fMove, c1, c2, ivs, bb, String(plus), String(cp)].join('~');
  });
  return `${lgCode}|${slots.join(';')}`;
}

export function buildTeamShareUrl(preset: Pick<TeamPreset, 'league' | 'pokemon'>): string {
  const compact = encodeCompactTeamImportString(preset);
  return `https://silphscopepvp.com/?view=teams&team=${encodeURIComponent(compact)}`;
}

export function decodeCompactTeamImportString(rawInput?: string | null): DecodedCompactTeam | null {
  let working = String(rawInput || '').trim();
  if (!working) return null;

  // Accept full URL (?team=...) or silphscope://team?team=...
  if (working.includes('team=')) {
    try {
      const normalized = working.startsWith('http')
        ? working
        : working.replace(/^silphscope:\/\/team\??/i, 'https://silphscopepvp.com/?');
      const u = new URL(normalized);
      const tParam = u.searchParams.get('team');
      if (tParam) working = tParam;
    } catch {
      const m = working.match(/[?&]team=([^&#]+)/i);
      if (m && m[1]) {
        try {
          working = decodeURIComponent(m[1]);
        } catch {
          working = m[1];
        }
      }
    }
  } else {
    try {
      if (working.includes('%7C') || working.includes('%3B') || working.includes('%7E')) {
        working = decodeURIComponent(working);
      }
    } catch {
      // ignore malformed percent encoding
    }
  }

  const pipeIdx = working.indexOf('|');
  const rawLg = pipeIdx >= 0 ? working.slice(0, pipeIdx) : 'gl';
  const body = pipeIdx >= 0 ? working.slice(pipeIdx + 1) : working;
  const rawSlots = body
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (rawSlots.length === 0) return null;

  const slots: DecodedCompactSlot[] = rawSlots.map((slotStr) => {
    const parts = slotStr.split('~');
    const rawSp = (parts[0] || '').trim();
    const isSh = isShadowSpeciesName(rawSp);
    const cleanSp = stripShadowPrefixAndTag(rawSp);
    const displaySp = isSh ? `Shadow ${cleanSp}` : cleanSp;
    const plusParsed = parts[6] !== undefined ? Number(parts[6]) : 4;
    const cpParsed = parts[7] !== undefined ? Number(parts[7]) : 0;
    return {
      name: displaySp,
      isShadow: isSh,
      fastMove: (parts[1] || '').trim(),
      chargedMove1: (parts[2] || '').trim(),
      chargedMove2: (parts[3] || '').trim(),
      ivs: (parts[4] || '').trim(),
      isBestBuddy: parts[5] === '1' || parts[5] === 'true',
      plusMoveLevel: Number.isFinite(plusParsed) ? Math.max(0, Math.min(4, Math.round(plusParsed))) : 4,
      cp: Number.isFinite(cpParsed) && cpParsed > 0 ? Math.round(cpParsed) : 0
    };
  });

  if (slots.some((s) => !stripShadowPrefixAndTag(s.name))) return null;
  const league = fromCompactLeagueCode(rawLg);
  return {
    league,
    slots,
    compactString: `${toCompactLeagueCode(league)}|${rawSlots.join(';')}`
  };
}

export function computeClutchHighlightWindow(
  rawDurationSec: number,
  inflections?: Array<{
    timeSec?: number | null;
    deltaFog?: number | null;
    headline?: string | null;
    kind?: string | null;
    verdict?: string | null;
  }> | null,
  fallbackLabel: string = 'Clutch Highlight'
): ClutchHighlightWindow {
  const dur = Math.max(5, Math.min(450, Number.isFinite(rawDurationSec) && rawDurationSec > 0 ? rawDurationSec : 90));
  const list = Array.isArray(inflections) ? inflections : [];
  let best: (typeof list)[number] | null = null;
  let bestMag = -1;
  for (const inf of list) {
    if (!inf || typeof inf.timeSec !== 'number' || !Number.isFinite(inf.timeSec)) continue;
    const mag = Math.abs(Number(inf.deltaFog) || 0);
    if (mag > bestMag || (mag === bestMag && (Number(inf.deltaFog) || 0) > (Number(best?.deltaFog) || 0))) {
      bestMag = mag;
      best = inf;
    }
  }

  let startSec = Math.max(0, dur - 18);
  let endSec = dur;
  let anchorSec = Math.max(0, dur - 8);
  let headline = fallbackLabel;

  if (best && typeof best.timeSec === 'number') {
    anchorSec = Math.max(0, Math.min(dur, best.timeSec));
    startSec = Math.max(0, anchorSec - 6);
    endSec = Math.min(dur, startSec + 16);
    if (endSec - startSec < 10 && dur >= 10) {
      startSec = Math.max(0, endSec - 12);
    }
    const evPct = Math.round((Number(best.deltaFog) || 0) * 100);
    const evStr = evPct >= 0 ? `+${evPct}% EV` : `${evPct}% Swing`;
    const detail = String(best.headline || best.kind || 'Turning Point').trim();
    headline = `⚡ ${evStr} · ${detail}`.slice(0, 62);
  }

  if (endSec - startSec > 25) endSec = startSec + 25;
  if (endSec - startSec < 5) endSec = Math.min(dur, startSec + 5);
  const roundedStart = Math.round(startSec * 2) / 2;
  const roundedEnd = Math.round(endSec * 2) / 2;
  return {
    startSec: roundedStart,
    endSec: roundedEnd,
    durationSec: Math.max(0, Math.round((roundedEnd - roundedStart) * 2) / 2),
    headline,
    anchorSec: Math.round(anchorSec * 10) / 10
  };
}

function buildTeamSignature(mons: string[]): string {
  return (mons || [])
    .slice(0, 3)
    .map((m) => stripShadowPrefixAndTag(m).toLowerCase())
    .sort()
    .join('|');
}

export function buildTeamCardSummary(
  preset: TeamPreset,
  filteredLogs: WebBattleLogEntry[],
  eloReport?: EloTiltAnalyticsReport | null
): TeamCardSummary {
  const roleNames: Array<'LEAD' | 'SAFE SWAP' | 'CLOSER'> = ['LEAD', 'SAFE SWAP', 'CLOSER'];
  const slots: TeamCardSlotSummary[] = (preset.pokemon || []).slice(0, 3).map((m, idx) => {
    const isSh = isShadowSpeciesName(m.name);
    const plusLvl = Math.max(0, Math.min(4, Number(m.plusMoveLevel) || 0));
    return {
      roleLabel: roleNames[idx] || 'CLOSER',
      rawName: m.name,
      displayName: formatShadowShortName(m.name, isSh),
      isShadow: isSh,
      cp: Math.round(Number(m.cp) || 0),
      ivs: (m.ivs || '').trim() || 'Std IVs',
      fastMove: (m.fastMove || 'Fast Move').trim(),
      chargedMove1: (m.chargedMove1 || 'Charged 1').trim(),
      chargedMove2: (m.chargedMove2 || '').trim(),
      isBestBuddy: Boolean(m.isBestBuddy),
      plusMoveLevel: plusLvl
    };
  });

  const targetSig = buildTeamSignature((preset.pokemon || []).map((p) => p.name));
  const matrixRow: TeamAttributionRow | undefined = eloReport?.teamMatrix?.find(
    (r) =>
      (preset.name && r.teamName.toLowerCase() === preset.name.toLowerCase()) ||
      buildTeamSignature(r.teamMons) === targetSig
  );

  const matchingLogs = (filteredLogs || []).filter(
    (e) =>
      e.presetId === preset.id ||
      (targetSig && buildTeamSignature(e.userPokemon || []) === targetSig)
  );

  const wins = matrixRow ? matrixRow.wins : matchingLogs.filter((e) => e.result === 'WIN').length;
  const losses = matrixRow ? matrixRow.losses : matchingLogs.filter((e) => e.result === 'LOSS').length;
  const games = wins + losses;
  const winPct = games > 0 ? Math.round((wins / games) * 100) : 0;

  let auditScoreSum = 0;
  let auditScoreCnt = 0;
  for (const log of matchingLogs) {
    const score =
      log.coachAudit?.moveTiming && log.coachAudit.moveTiming.eligibleCount > 0
        ? log.coachAudit.moveTiming.optimalOrTacticalPct
        : null;
    if (typeof score === 'number' && Number.isFinite(score)) {
      auditScoreSum += score;
      auditScoreCnt++;
    }
  }
  const avgExecScore =
    auditScoreCnt > 0
      ? auditScoreSum / auditScoreCnt
      : matrixRow?.avgEq ?? null;

  const topMetaTotal = Math.max(1, Number(preset.topMetaTargetsTotal) || 25);
  const topMetaWins = Math.max(0, Math.min(topMetaTotal, Number(preset.topMetaWinsCount) || 0));
  const coreCoveragePct = Math.round((topMetaWins / topMetaTotal) * 100);
  const simEvBr = Math.round(Number(preset.machineAggBr) || Number(preset.leadAggBr) || 500);

  return {
    teamName: (preset.name || 'Custom GBL Team').trim(),
    leagueLabel: cleanCreatorLeagueLabel(preset.league),
    archetype: (preset.archetype || 'ABC').toUpperCase(),
    slots,
    wins,
    losses,
    winPct,
    netEloDelta: matrixRow?.netEloDelta ?? null,
    avgBmfPct: matrixRow?.avgBmfPct ?? null,
    totalWae: matrixRow?.totalWae ?? null,
    avgWaePct: matrixRow?.avgWaePct ?? null,
    avgEq: matrixRow?.avgEq ?? null,
    avgExecGrade: scoreToExecGrade(avgExecScore),
    timingOptPct: matrixRow?.timingOptPct ?? null,
    timingGrade: matrixRow?.timingGrade ?? 'N/A',
    topMetaWinsCount: topMetaWins,
    topMetaTargetsTotal: topMetaTotal,
    coreCoveragePct,
    simEvBr,
    compactImportString: encodeCompactTeamImportString(preset),
    teamShareUrl: buildTeamShareUrl(preset)
  };
}

function eloToRankBadge(peakElo: number | null, rankRampStatus?: GblRankRampStatus | null): string {
  if (peakElo !== null && peakElo >= 3000) return 'LEGEND';
  if (peakElo !== null && peakElo >= 2750) return 'EXPERT';
  if (peakElo !== null && peakElo >= 2500) return 'VETERAN';
  if (peakElo !== null && peakElo >= 2000) return 'ACE';
  if (peakElo !== null && peakElo > 0) return 'RANK 20';
  if (rankRampStatus && !rankRampStatus.isRank20Unlocked) {
    return `RANK ${rankRampStatus.currentRank}`;
  }
  return 'GBL SEASON';
}

export function buildGblWrappedSummary(
  filteredLogs: WebBattleLogEntry[],
  _allModeLogs: WebBattleLogEntry[],
  presets: TeamPreset[],
  eloReport: EloTiltAnalyticsReport,
  rankRampStatus: GblRankRampStatus | null,
  scopeLabel: string,
  seasonTitle: string
): GblWrappedSummary {
  const logs = filteredLogs || [];
  const wins = logs.filter((e) => e.result === 'WIN').length;
  const losses = logs.length - wins;
  const winPct = logs.length > 0 ? Math.round((wins / logs.length) * 100) : 0;

  const traj = eloReport.trajectory;
  const peakElo = traj.peakVerifiedElo ?? null;
  const finalElo = traj.latestVerifiedElo ?? null;
  const netEloDelta = traj.netSeasonEloDelta ?? null;
  const sparklineMode: 'elo' | 'winrate' = traj.hasVerifiedElo ? 'elo' : 'winrate';
  const rawVals = traj.points
    .map((p) => (sparklineMode === 'elo' ? p.verifiedElo ?? p.estimatedElo : p.cumWinPct))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  let sparklineValues: number[] = rawVals;
  if (rawVals.length > 28) {
    const sampled: number[] = [];
    for (let i = 0; i < 28; i++) {
      const idx = Math.min(rawVals.length - 1, Math.round((i / 27) * (rawVals.length - 1)));
      sampled.push(rawVals[idx]);
    }
    sparklineValues = sampled;
  }

  // Top Climber Team
  const sortedTeams = [...(eloReport.teamMatrix || [])].sort((a, b) => {
    const aElo = a.netEloDelta ?? -9999;
    const bElo = b.netEloDelta ?? -9999;
    if (a.games >= 3 && b.games < 3) return -1;
    if (b.games >= 3 && a.games < 3) return 1;
    if (aElo !== bElo) return bElo - aElo;
    const aWae = a.totalWae ?? -999;
    const bWae = b.totalWae ?? -999;
    if (aWae !== bWae) return bWae - aWae;
    return b.wins - a.wins;
  });
  const topTeamRow = sortedTeams[0] || null;
  const matchedPreset = topTeamRow
    ? presets.find(
        (p) =>
          p.name.toLowerCase() === topTeamRow.teamName.toLowerCase() ||
          buildTeamSignature(p.pokemon.map((x) => x.name)) === buildTeamSignature(topTeamRow.teamMons)
      )
    : undefined;
  const topClimberTeam: GblWrappedTeamSpot | null = topTeamRow
    ? {
        teamName: topTeamRow.teamName,
        leagueLabel: cleanCreatorLeagueLabel(topTeamRow.primaryFormat.leagueLabel),
        mons: (matchedPreset?.pokemon?.slice(0, 3).map((m) => m.name) || topTeamRow.teamMons.slice(0, 3)).map((raw) => {
          const isSh = isShadowSpeciesName(raw);
          return { rawName: raw, displayName: formatShadowShortName(raw, isSh), isShadow: isSh };
        }),
        wins: topTeamRow.wins,
        losses: topTeamRow.losses,
        winPct: topTeamRow.winPct,
        netEloDelta: topTeamRow.netEloDelta,
        totalWae: topTeamRow.totalWae
      }
    : null;

  // MVP Safe-Swap (first user swap-in across logs)
  const swapAgg = new Map<string, { raw: string; count: number; wins: number }>();
  for (const log of logs) {
    const userMons = log.userPokemon || [];
    const leadBase = stripShadowPrefixAndTag(userMons[0] || '').toLowerCase();
    let swapSpecies = '';
    const swapEv = (log.timelineEvents || []).find(
      (ev) => (ev.type === 'SWAP' || (ev.type as string) === 'SWITCH') && ev.actor === 'user' && ev.pokemonIn
    );
    if (swapEv?.pokemonIn) {
      swapSpecies = swapEv.pokemonIn;
    } else if ((log.firstSwapActor || '').toUpperCase() === 'USER' && userMons[1]) {
      swapSpecies = userMons[1];
    }
    if (!swapSpecies) continue;
    const cleanBase = stripShadowPrefixAndTag(swapSpecies).toLowerCase();
    if (!cleanBase || cleanBase === leadBase) continue;
    const key = `${isShadowSpeciesName(swapSpecies) ? 's_' : ''}${cleanBase}`;
    const prev = swapAgg.get(key) || { raw: swapSpecies, count: 0, wins: 0 };
    prev.count++;
    if (log.result === 'WIN') prev.wins++;
    swapAgg.set(key, prev);
  }
  const topSwapEntry = [...swapAgg.values()].sort((a, b) => {
    const aScore = (a.wins / Math.max(1, a.count)) * 100 + Math.min(10, a.count);
    const bScore = (b.wins / Math.max(1, b.count)) * 100 + Math.min(10, b.count);
    return bScore - aScore;
  })[0];
  const mvpSafeSwap: GblWrappedMvpSwap | null = topSwapEntry
    ? {
        speciesRaw: topSwapEntry.raw,
        displayName: formatShadowShortName(topSwapEntry.raw),
        isShadow: isShadowSpeciesName(topSwapEntry.raw),
        swapsCount: topSwapEntry.count,
        winPct: Math.round((topSwapEntry.wins / Math.max(1, topSwapEntry.count)) * 100)
      }
    : null;

  // Nemesis Opponent Lead (most-lost / lowest WR frequent lead)
  const leadOppAgg = new Map<string, { raw: string; games: number; wins: number; losses: number }>();
  for (const log of logs) {
    const oppLead = (log.opponents || [])[0];
    if (!oppLead || oppLead.toLowerCase() === 'unknown') continue;
    const isSh = isShadowSpeciesName(oppLead);
    const key = `${isSh ? 's_' : ''}${stripShadowPrefixAndTag(oppLead).toLowerCase()}`;
    const prev = leadOppAgg.get(key) || { raw: oppLead, games: 0, wins: 0, losses: 0 };
    prev.games++;
    if (log.result === 'WIN') prev.wins++;
    else prev.losses++;
    leadOppAgg.set(key, prev);
  }
  const nemesisCandidates = [...leadOppAgg.values()].filter((x) => x.games >= 2 && x.losses > 0);
  nemesisCandidates.sort((a, b) => {
    const wrA = a.wins / a.games;
    const wrB = b.wins / b.games;
    if (b.losses !== a.losses) return b.losses - a.losses;
    return wrA - wrB;
  });
  const topNem = nemesisCandidates[0] || [...leadOppAgg.values()].sort((a, b) => b.losses - a.losses)[0];
  const nemesisLead: GblWrappedNemesisLead | null = topNem
    ? {
        speciesRaw: topNem.raw,
        displayName: formatShadowShortName(topNem.raw),
        isShadow: isShadowSpeciesName(topNem.raw),
        games: topNem.games,
        wins: topNem.wins,
        losses: topNem.losses,
        winPct: Math.round((topNem.wins / Math.max(1, topNem.games)) * 100)
      }
    : null;

  const luck = eloReport.luckVsSkillFull;
  let execSum = 0;
  let execCnt = 0;
  for (const log of logs) {
    const score =
      log.coachAudit?.moveTiming && log.coachAudit.moveTiming.eligibleCount > 0
        ? log.coachAudit.moveTiming.optimalOrTacticalPct
        : null;
    if (typeof score === 'number' && Number.isFinite(score)) {
      execSum += score;
      execCnt++;
    }
  }
  const avgExecScore = execCnt > 0 ? execSum / execCnt : luck.avgEq ?? null;

  const unfavZone = eloReport.leadState?.zones?.find((z) => z.zone === 'UNFAVORABLE');
  const bestTime = [...(eloReport.fatigueAndTilt?.timeBuckets || [])]
    .filter((b) => b.battlesCount >= 3 && b.winPct !== null)
    .sort((a, b) => (b.winPct ?? 0) - (a.winPct ?? 0))[0];
  const bestSet = [...(eloReport.fatigueAndTilt?.setBuckets || [])]
    .filter((b) => b.battlesCount >= 3 && b.winPct !== null)
    .sort((a, b) => (b.winPct ?? 0) - (a.winPct ?? 0))[0];

  const sweetSpotParts: string[] = [];
  if (bestTime) sweetSpotParts.push(bestTime.label);
  if (bestSet) sweetSpotParts.push(`Set ${bestSet.label}`);
  const sweetSpotLabel = sweetSpotParts.length > 0 ? sweetSpotParts.join(' · ') : 'All Sets';
  const peakWr = bestTime?.winPct ?? bestSet?.winPct ?? winPct;

  return {
    scopeLabel: cleanCreatorLeagueLabel(scopeLabel) || scopeLabel,
    seasonTitle: cleanCreatorLeagueLabel(seasonTitle) || 'GBL Season',
    totalBattles: logs.length,
    wins,
    losses,
    winPct,
    peakElo,
    finalElo,
    netEloDelta,
    rankMilestoneLabel: eloToRankBadge(peakElo, rankRampStatus),
    sparklineValues,
    sparklineMode,
    topClimberTeam,
    mvpSafeSwap,
    avgBmfPct: luck.avgBmfPct,
    finalLuckNet: luck.points.length > 0 ? luck.finalLuckNet : null,
    finalSkillWae: luck.points.length > 0 ? luck.finalSkillWae : null,
    avgEq: luck.avgEq,
    avgExecGrade: scoreToExecGrade(avgExecScore),
    timingOptPct: luck.timingOptPct,
    timingGrade: luck.timingGrade,
    nemesisLead,
    unfavorableComebackPct: unfavZone?.actualWinPct ?? null,
    unfavorableExpectedBmfPct: unfavZone?.expectedBmfPct ?? null,
    sweetSpotLabel,
    sweetSpotDetail: `${peakWr}% Peak WR`
  };
}
