import type { WebBattleLogEntry } from '../components/AppThemeAndModels';
import {
  type BattleQualityMetadata,
  type MoveTimingGrade,
  groupBattlesIntoCoachSetsAcrossDays,
  resolveLogEntryQuality
} from './battleQuality';
import {
  type TeamPreset,
  formatLeagueDisplayLabel,
  getLeagueCpCap,
  normalizeLeagueName
} from './pokemonDb';

// =============================================================================
// SilphScope PvP — Season ELO Trajectory, BMF Luck vs. WAE Skill & Tilt Engine
// 100% deterministic client-side computation (1:1 parity with EloTiltAnalyticsEngine.kt)
// =============================================================================

export type BaseLeagueTier = 'LITTLE' | 'GREAT' | 'ULTRA' | 'MASTER';
export type LeagueFormatVariant = 'OPEN' | 'MEGA' | 'LIMITED';
export type LeagueMarkerShape = 'circle' | 'diamond' | 'triangle';

export interface LeagueFormatClassification {
  formatKey: string;
  leagueLabel: string;
  shortLabel: string;
  baseTier: BaseLeagueTier;
  variant: LeagueFormatVariant;
  shape: LeagueMarkerShape;
  symbol: '●' | '◆' | '▲';
  colorDark: string;
  colorLight: string;
}

export interface EloTiltVisibilitySpec {
  tier: string;
  canViewCoreTrajectory: boolean;
  canViewLuckVsWae: boolean;
  canViewPastSeasons: boolean;
  canViewTeamMatrix: boolean;
  canViewFatigueAndTilt: boolean;
  canViewSetAuditTiltNudge: boolean;
}

export interface TrajectoryPoint {
  pointIndex: number;
  isStartBaseline: boolean;
  battleId: string | null;
  setId: string | null;
  setNumberInDay: number | null;
  battleIndexInSet: number | null;
  timestampMs: number;
  result: 'WIN' | 'LOSS' | null;
  verifiedElo: number | null;
  estimatedElo: number | null;
  estimateKind: 'NONE' | 'BRIDGE' | 'LIVE_TAIL' | 'PRE_R20_BACKPROJ';
  eloDeltaFromPrevAnchor: number | null;
  cumWins: number;
  cumLosses: number;
  cumTotal: number;
  cumWinPct: number | null;
  rolling10WinPct: number | null;
  setRecordLabel: string | null;
  teamKey: string;
  teamName: string;
  teamMons: string[];
  format: LeagueFormatClassification;
  isMixedLeagueSet: boolean;
  leagueMixSummary: string | null;
  avgBmfPct: number | null;
  cumWae: number | null;
  timingGrade: MoveTimingGrade;
}

export interface TrajectoryChangeMarker {
  pointIndex: number;
  kind: 'TEAM' | 'LEAGUE' | 'BOTH';
  label: string;
  teamName: string;
  teamMons: string[];
  leagueLabel: string;
  format: LeagueFormatClassification;
}

export interface LeagueRotationBand {
  format: LeagueFormatClassification;
  startPointIndex: number;
  endPointIndex: number;
  setsCount: number;
  battlesCount: number;
  wins: number;
  losses: number;
  netEloDelta: number | null;
}

export interface LeagueEloImpactRow {
  format: LeagueFormatClassification;
  setsCount: number;
  battlesCount: number;
  wins: number;
  losses: number;
  winPct: number;
  netEloDelta: number | null;
  avgBmfPct: number | null;
  avgWaePct: number | null;
}

export interface EloTrajectorySeries {
  points: TrajectoryPoint[];
  changeMarkers: TrajectoryChangeMarker[];
  rotationBands: LeagueRotationBand[];
  leagueImpacts: LeagueEloImpactRow[];
  distinctFormatCount: number;
  verifiedAnchorCount: number;
  hasVerifiedElo: boolean;
  defaultChartMode: 'elo' | 'winrate';
  hasPreR20UnrankedSegment: boolean;
  firstVerifiedElo: number | null;
  latestVerifiedElo: number | null;
  peakVerifiedElo: number | null;
  minVerifiedElo: number | null;
  netSeasonEloDelta: number | null;
}

export interface LuckSkillPoint {
  index: number;
  battleId: string;
  timestampMs: number;
  result: 'WIN' | 'LOSS';
  teamName: string;
  leagueLabel: string;
  bmfPct: number;
  execWae: number;
  cumActualNet: number;
  cumLuckNet: number;
  cumSkillWae: number;
  cumAlignmentResidual: number;
}

export type RollingVerdictKind =
  | 'UNLUCKY_STRONG_PLAY'
  | 'LUCKY_SLOPPY_PLAY'
  | 'SKILL_SURGE'
  | 'EXECUTION_DIP'
  | 'NEUTRAL_VARIANCE'
  | 'INSUFFICIENT_DATA';

export interface RollingLuckSkillVerdict {
  kind: RollingVerdictKind;
  headline: string;
  detail: string;
  windowBattles: number;
  rankedBattles: number;
  wins: number;
  losses: number;
  avgBmfPct: number | null;
  cumSkillWae: number | null;
  avgWaePct: number | null;
  timingOptPct: number | null;
  windowEloDelta: number | null;
}

export interface LuckVsSkillSeries {
  points: LuckSkillPoint[];
  totalRankedWeight: number;
  finalActualNet: number;
  finalLuckNet: number;
  finalSkillWae: number;
  avgBmfPct: number | null;
  avgWaePct: number | null;
  rolling25Verdict: RollingLuckSkillVerdict;
}

export type TeamAttributionTag = 'SKILL_CARRY' | 'LEAD_CARRIED' | 'TOUGH_ALIGNMENT' | 'BALANCED';

export interface TeamAttributionRow {
  teamKey: string;
  teamName: string;
  teamMons: string[];
  primaryFormat: LeagueFormatClassification;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  rankedGames: number;
  avgBmfPct: number | null;
  totalWae: number | null;
  avgWaePct: number | null;
  timingOptPct: number | null;
  timingGrade: MoveTimingGrade;
  netEloDelta: number | null;
  tag: TeamAttributionTag;
  tagLabel: string;
}

export interface SetFatigueBucket {
  bucketKey: '1' | '2' | '3' | '4' | '5' | '6+';
  label: string;
  setsCount: number;
  battlesCount: number;
  wins: number;
  losses: number;
  winPct: number | null;
  avgBmfPct: number | null;
  avgWaePct: number | null;
  timingOptPct: number | null;
  blunderRate: number | null;
  lowSample: boolean;
}

export type TimeOfDayKey = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'LATE_NIGHT';

export interface TimeOfDayBucket {
  key: TimeOfDayKey;
  label: string;
  rangeLabel: string;
  icon: string;
  battlesCount: number;
  wins: number;
  losses: number;
  winPct: number | null;
  avgWaePct: number | null;
  timingOptPct: number | null;
  lowSample: boolean;
}

export interface MomentumSlice {
  battlesCount: number;
  wins: number;
  losses: number;
  winPct: number | null;
  avgWaePct: number | null;
  blunderRate: number | null;
  lowSample: boolean;
}

export interface PostLossMomentumStats {
  postLossRapid: MomentumSlice;
  postLossPaced: MomentumSlice;
  holeRecovery02: MomentumSlice;
  recentLossStreakCount: number;
  recentStreakStatus: 'EXECUTION_TILT' | 'BAD_LUCK_SHIELD' | 'CALM';
  recentStreakAvgBmfPct: number | null;
  recentStreakAvgWaePct: number | null;
}

export interface TiltCallout {
  kind: 'EXECUTION_TILT' | 'BAD_LUCK_SHIELD' | 'SET_FATIGUE' | 'RAPID_REQUEUE' | 'CALM_STEADY';
  severity: 'info' | 'positive' | 'caution';
  badge: string;
  message: string;
}

export interface FatigueAndTiltDiagnostics {
  setBuckets: SetFatigueBucket[];
  timeBuckets: TimeOfDayBucket[];
  momentum: PostLossMomentumStats;
  callouts: TiltCallout[];
  setFatigueDetected: boolean;
  rapidRequeueTiltDetected: boolean;
}

export interface EloTiltAnalyticsReport {
  visibility: EloTiltVisibilitySpec;
  trajectory: EloTrajectorySeries;
  luckVsSkillFull: LuckVsSkillSeries;
  luckVsSkillLast25: LuckVsSkillSeries;
  teamMatrix: TeamAttributionRow[];
  fatigueAndTilt: FatigueAndTiltDiagnostics;
}

// =============================================================================
// 1. Entitlement & League Format Classification Helpers
// =============================================================================

export function resolveEloTiltVisibility(rawTier?: string | null): EloTiltVisibilitySpec {
  const t = String(rawTier || 'free').trim().toLowerCase();
  const isSupporterPlus =
    t === 'supporter' || t === 'base' || t === 'pro' || t === 'comp' || t === 'vip';
  const isProPlus = t === 'pro' || t === 'comp' || t === 'vip';
  return {
    tier: t || 'free',
    canViewCoreTrajectory: true,
    canViewLuckVsWae: true,
    canViewPastSeasons: isSupporterPlus,
    canViewTeamMatrix: isSupporterPlus,
    canViewFatigueAndTilt: isProPlus,
    canViewSetAuditTiltNudge: t === 'vip'
  };
}

export function sanitizeTrajectoryElo(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n < 300 || n > 3800) return null;
  return n;
}

export function classifyLeagueFormat(rawLeague?: string | null): LeagueFormatClassification {
  const norm = normalizeLeagueName(rawLeague || 'GREAT LEAGUE');
  const display = formatLeagueDisplayLabel(norm);
  const upper = norm.toUpperCase();
  const cpCap = getLeagueCpCap(norm);

  let baseTier: BaseLeagueTier = 'GREAT';
  if (cpCap <= 500 || upper.includes('LITTLE')) {
    baseTier = 'LITTLE';
  } else if (
    cpCap <= 1500 ||
    (upper.includes('GREAT') && !upper.includes('ULTRA') && !upper.includes('MASTER'))
  ) {
    baseTier = 'GREAT';
  } else if (cpCap <= 2500 || upper.includes('ULTRA')) {
    baseTier = 'ULTRA';
  } else {
    baseTier = 'MASTER';
  }

  let variant: LeagueFormatVariant = 'LIMITED';
  if (upper.includes('MEGA')) {
    variant = 'MEGA';
  } else if (
    upper === 'GREAT LEAGUE' ||
    upper === 'ULTRA LEAGUE' ||
    upper === 'MASTER LEAGUE' ||
    upper === 'LITTLE CUP'
  ) {
    variant = 'OPEN';
  } else {
    variant = 'LIMITED';
  }

  const shape: LeagueMarkerShape =
    variant === 'OPEN' ? 'circle' : variant === 'MEGA' ? 'diamond' : 'triangle';
  const symbol: '●' | '◆' | '▲' =
    variant === 'OPEN' ? '●' : variant === 'MEGA' ? '◆' : '▲';

  const paletteMap: Record<BaseLeagueTier, { dark: string; light: string }> = {
    GREAT: { dark: '#38BDF8', light: '#0284C7' },
    ULTRA: { dark: '#FACC15', light: '#B45309' },
    MASTER: { dark: '#C084FC', light: '#7C3AED' },
    LITTLE: { dark: '#34D399', light: '#059669' }
  };

  let shortLabel = display;
  if (upper === 'GREAT LEAGUE') shortLabel = 'GL';
  else if (upper === 'ULTRA LEAGUE') shortLabel = 'UL';
  else if (upper === 'MASTER LEAGUE') shortLabel = 'ML';
  else if (upper === 'MEGA GREAT LEAGUE') shortLabel = 'Mega GL';
  else if (upper === 'MEGA ULTRA LEAGUE') shortLabel = 'Mega UL';
  else if (upper === 'MEGA MASTER LEAGUE') shortLabel = 'Mega ML';
  else if (upper === 'MASTER PREMIER') shortLabel = 'ML Premier';
  else if (upper === 'ULTRA PREMIER') shortLabel = 'UL Premier';
  else if (display.length > 14) {
    shortLabel = display
      .replace(/\s+Edition$/i, '')
      .replace(/\s+League$/i, '')
      .slice(0, 14)
      .trim();
  }

  return {
    formatKey: upper,
    leagueLabel: display,
    shortLabel,
    baseTier,
    variant,
    shape,
    symbol,
    colorDark: paletteMap[baseTier].dark,
    colorLight: paletteMap[baseTier].light
  };
}

function getLocalDayKey(tsMs: number): string {
  const d = new Date(tsMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeTimingGradeFromCounts(
  eligible: number,
  optimal: number,
  leaked: number
): MoveTimingGrade {
  if (eligible <= 0) return 'N/A';
  const pct = Math.round((optimal * 100) / eligible);
  if (leaked === 0 && pct >= 95) return 'S';
  if (pct >= 82 && leaked <= 3) return 'A';
  if (pct >= 68 && leaked <= 6) return 'B';
  if (pct >= 50) return 'C';
  return 'D';
}

function buildCanonicalTeamMeta(
  entry: WebBattleLogEntry,
  presets: TeamPreset[]
): { teamKey: string; teamName: string; teamMons: string[] } {
  const matched = presets.find(
    (p) =>
      (entry.presetId && p.id === entry.presetId) ||
      (entry.userTeamName && p.name.toLowerCase() === entry.userTeamName.toLowerCase())
  );
  const rawMons =
    entry.userPokemon && entry.userPokemon.length > 0
      ? entry.userPokemon
          .slice(0, 3)
          .map((m) => String(m || '').trim())
          .filter(Boolean)
      : (matched?.pokemon || [])
          .slice(0, 3)
          .map((m) => String(m.name || '').trim())
          .filter(Boolean);
  const teamName =
    matched?.name ||
    (entry.userTeamName || '').trim() ||
    rawMons.join(' / ') ||
    'Unnamed Team';
  const monsSig = rawMons.map((m) => m.toLowerCase()).join(',');
  const teamKey = monsSig ? monsSig : `name:${teamName.toLowerCase()}`;
  return { teamKey, teamName, teamMons: rawMons };
}

function resolveQualityQuick(
  entry: WebBattleLogEntry,
  presets: TeamPreset[]
): BattleQualityMetadata | null {
  if (entry.quality && typeof entry.quality.weight === 'number') {
    return entry.quality;
  }
  return resolveLogEntryQuality(entry, presets);
}

// =============================================================================
// 2. Pillar A — Post-Set ELO Anchor & Dual-Mode Trajectory Reconstruction
// =============================================================================

export interface BuildTrajectoryOptions {
  showEstimatedTicks?: boolean;
  showPreR20BackProjection?: boolean;
  isCurrentSeasonScope?: boolean;
  combatMode?: 'gbl' | 'show6';
}

export function buildEloTrajectorySeries(
  entries: WebBattleLogEntry[],
  presets: TeamPreset[] = [],
  currentUserElo: number | null = null,
  options: BuildTrajectoryOptions = {}
): EloTrajectorySeries {
  const combatMode = options.combatMode || 'gbl';
  const isCurrentSeasonScope = options.isCurrentSeasonScope !== false;
  const showEstimatedTicks = Boolean(options.showEstimatedTicks);
  const showPreR20BackProjection = Boolean(options.showPreR20BackProjection);
  const cleanLiveElo = combatMode === 'show6' ? null : sanitizeTrajectoryElo(currentUserElo);

  const ordered = [...(entries || [])]
    .filter((e) => e && typeof e.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);

  if (ordered.length === 0) {
    return {
      points: [],
      changeMarkers: [],
      rotationBands: [],
      leagueImpacts: [],
      distinctFormatCount: 0,
      verifiedAnchorCount: 0,
      hasVerifiedElo: false,
      defaultChartMode: 'winrate',
      hasPreR20UnrankedSegment: false,
      firstVerifiedElo: null,
      latestVerifiedElo: null,
      peakVerifiedElo: null,
      minVerifiedElo: null,
      netSeasonEloDelta: null
    };
  }

  const sets = groupBattlesIntoCoachSetsAcrossDays(ordered, (e) => getLocalDayKey(e.timestampMs));
  const entryIndexById = new Map<string, number>();
  ordered.forEach((e, idx) => entryIndexById.set(e.id, idx));

  interface SetMetaInternal {
    setId: string;
    setNumberInDay: number;
    startIdx: number;
    endIdx: number;
    entries: WebBattleLogEntry[];
    wins: number;
    losses: number;
    recordLabel: string;
    primaryFormat: LeagueFormatClassification;
    isMixedLeague: boolean;
    leagueMixSummary: string | null;
    startElo: number | null;
    endElo: number | null;
    eloDelta: number | null;
    avgBmfPct: number | null;
    timingGrade: MoveTimingGrade;
    majorityTeamKey: string;
  }

  const setMetas: SetMetaInternal[] = sets.map((s) => {
    const firstIdx = entryIndexById.get(s.entries[0].id) ?? 0;
    const lastIdx = entryIndexById.get(s.entries[s.entries.length - 1].id) ?? firstIdx;
    const wins = s.entries.filter((e) => String(e.result).toUpperCase() === 'WIN').length;
    const losses = s.entries.filter((e) => String(e.result).toUpperCase() === 'LOSS').length;

    const formatCounts = new Map<
      string,
      { count: number; lastOrder: number; fmt: LeagueFormatClassification }
    >();
    const teamCounts = new Map<string, number>();
    let bmfSum = 0;
    let bmfW = 0;
    let elig = 0;
    let opt = 0;
    let leak = 0;

    s.entries.forEach((e, localIdx) => {
      const fmt = classifyLeagueFormat(e.league);
      const prev = formatCounts.get(fmt.formatKey);
      if (prev) {
        prev.count += 1;
        prev.lastOrder = localIdx;
      } else {
        formatCounts.set(fmt.formatKey, { count: 1, lastOrder: localIdx, fmt });
      }

      const tm = buildCanonicalTeamMeta(e, presets);
      teamCounts.set(tm.teamKey, (teamCounts.get(tm.teamKey) || 0) + 1);

      const q = resolveQualityQuick(e, presets);
      if (q && q.weight > 0) {
        bmfSum += q.weight * q.pPre;
        bmfW += q.weight;
      }
      const mt = e.coachAudit?.moveTiming;
      if (mt && mt.eligibleCount > 0) {
        elig += mt.eligibleCount;
        opt += mt.optimalCount + mt.tacticalOverrideCount;
        leak += mt.avoidableTurnsLeaked;
      }
    });

    const sortedFormats = Array.from(formatCounts.values()).sort((a, b) =>
      b.count !== a.count ? b.count - a.count : b.lastOrder - a.lastOrder
    );
    const primaryFormat = sortedFormats[0]?.fmt || classifyLeagueFormat('GREAT LEAGUE');
    const isMixedLeague = sortedFormats.length > 1;
    const leagueMixSummary = isMixedLeague
      ? sortedFormats.map((f) => `${f.fmt.shortLabel} (${f.count}/${s.entries.length})`).join(', ')
      : null;

    const majorityTeamKey =
      Array.from(teamCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';

    const battleElos = s.entries.map((e) =>
      combatMode === 'show6' ? null : sanitizeTrajectoryElo(e.userElo)
    );
    const firstNonNullElo = battleElos.find((x) => x !== null) ?? null;
    const lastNonNullElo = [...battleElos].reverse().find((x) => x !== null) ?? null;
    const isR20BackfillSet = battleElos[0] === null && lastNonNullElo !== null;

    return {
      setId: s.setId,
      setNumberInDay: s.setNumberByDay[s.dayKeys[0] || ''] || 1,
      startIdx: firstIdx,
      endIdx: lastIdx,
      entries: s.entries,
      wins,
      losses,
      recordLabel: `${wins}W-${losses}L`,
      primaryFormat,
      isMixedLeague,
      leagueMixSummary,
      startElo: isR20BackfillSet ? null : firstNonNullElo,
      endElo: isR20BackfillSet ? lastNonNullElo : null,
      eloDelta: null,
      avgBmfPct: bmfW > 0 ? Number(((bmfSum / bmfW) * 100).toFixed(1)) : null,
      timingGrade: computeTimingGradeFromCounts(elig, opt, leak),
      majorityTeamKey
    };
  });

  // Resolve each set's ending ELO anchor from the subsequent set's starting ELO or live currentUserElo
  const firstRankedSetIdx = setMetas.findIndex((m) => m.startElo !== null);
  for (let k = 0; k < setMetas.length; k++) {
    const cur = setMetas[k];
    if (cur.endElo !== null) continue;
    const next = setMetas[k + 1];
    if (next) {
      const nextFirstElo =
        next.startElo ??
        next.entries
          .map((e) => (combatMode === 'show6' ? null : sanitizeTrajectoryElo(e.userElo)))
          .find((v) => v !== null) ??
        null;
      if (combatMode !== 'show6' && nextFirstElo !== null) {
        if (
          cur.startElo !== null ||
          (cur.entries.length >= 5 && firstRankedSetIdx > 0 && k === firstRankedSetIdx - 1)
        ) {
          cur.endElo = nextFirstElo;
        }
      }
    } else if (isCurrentSeasonScope && cleanLiveElo !== null) {
      if (
        cur.startElo === null ||
        cleanLiveElo !== cur.startElo ||
        cur.entries.length >= 5
      ) {
        cur.endElo = cleanLiveElo;
      }
    }
  }

  for (const sm of setMetas) {
    if (sm.startElo !== null && sm.endElo !== null) {
      sm.eloDelta = sm.endElo - sm.startElo;
    }
  }

  const firstSet = setMetas[0];
  const needsStartBaseline =
    combatMode !== 'show6' &&
    firstSet.startElo !== null &&
    (setMetas.some((m) => m.endElo !== null) || setMetas.length > 1);

  const points: TrajectoryPoint[] = [];
  if (needsStartBaseline && firstSet.startElo !== null) {
    const firstTeam = buildCanonicalTeamMeta(ordered[0], presets);
    points.push({
      pointIndex: 0,
      isStartBaseline: true,
      battleId: ordered[0].id,
      setId: firstSet.setId,
      setNumberInDay: firstSet.setNumberInDay,
      battleIndexInSet: 0,
      timestampMs: ordered[0].timestampMs,
      result: null,
      verifiedElo: firstSet.startElo,
      estimatedElo: firstSet.startElo,
      estimateKind: 'NONE',
      eloDeltaFromPrevAnchor: null,
      cumWins: 0,
      cumLosses: 0,
      cumTotal: 0,
      cumWinPct: null,
      rolling10WinPct: null,
      setRecordLabel: 'Start Anchor',
      teamKey: firstTeam.teamKey,
      teamName: firstTeam.teamName,
      teamMons: firstTeam.teamMons,
      format: firstSet.primaryFormat,
      isMixedLeagueSet: firstSet.isMixedLeague,
      leagueMixSummary: firstSet.leagueMixSummary,
      avgBmfPct: null,
      cumWae: 0,
      timingGrade: 'N/A'
    });
  }

  const setMetaByBattleIdx = new Map<number, { meta: SetMetaInternal; localSlot: number }>();
  setMetas.forEach((sm) => {
    sm.entries.forEach((e, localIdx) => {
      const bIdx = entryIndexById.get(e.id);
      if (bIdx !== undefined) {
        setMetaByBattleIdx.set(bIdx, { meta: sm, localSlot: localIdx + 1 });
      }
    });
  });

  let cumWins = 0;
  let cumLosses = 0;
  let cumWae = 0;
  const recentResults: number[] = [];
  let prevStampedBattleElo: number | null = firstSet.startElo;

  for (let i = 0; i < ordered.length; i++) {
    const e = ordered[i];
    const isWin = String(e.result).toUpperCase() === 'WIN';
    if (isWin) cumWins += 1;
    else cumLosses += 1;
    const cumTotal = cumWins + cumLosses;
    recentResults.push(isWin ? 1 : 0);
    if (recentResults.length > 10) recentResults.shift();
    const rolling10WinPct = Number(
      ((recentResults.reduce((a, b) => a + b, 0) * 100) / recentResults.length).toFixed(1)
    );

    const q = resolveQualityQuick(e, presets);
    if (q && q.weight > 0) {
      cumWae += q.weight * q.execWae;
    }

    const setLink = setMetaByBattleIdx.get(i);
    const sm = setLink?.meta || firstSet;
    const localSlot = setLink?.localSlot || 1;
    const isEndOfSet = i === sm.endIdx;
    const battleStampedElo = combatMode === 'show6' ? null : sanitizeTrajectoryElo(e.userElo);

    let verifiedElo: number | null = null;
    if (combatMode !== 'show6') {
      if (isEndOfSet && sm.endElo !== null) {
        verifiedElo = sm.endElo;
      } else if (
        battleStampedElo !== null &&
        prevStampedBattleElo !== null &&
        battleStampedElo !== prevStampedBattleElo &&
        i > sm.startIdx
      ) {
        verifiedElo = battleStampedElo;
      } else if (
        !needsStartBaseline &&
        i === 0 &&
        battleStampedElo !== null &&
        sm.endElo === null
      ) {
        verifiedElo = battleStampedElo;
      }
    }
    if (battleStampedElo !== null) {
      prevStampedBattleElo = battleStampedElo;
    }

    const teamInfo = buildCanonicalTeamMeta(e, presets);
    const ptIdx = points.length;
    points.push({
      pointIndex: ptIdx,
      isStartBaseline: false,
      battleId: e.id,
      setId: sm.setId,
      setNumberInDay: sm.setNumberInDay,
      battleIndexInSet: localSlot,
      timestampMs: e.timestampMs,
      result: isWin ? 'WIN' : 'LOSS',
      verifiedElo,
      estimatedElo: verifiedElo,
      estimateKind: 'NONE',
      eloDeltaFromPrevAnchor: null,
      cumWins,
      cumLosses,
      cumTotal,
      cumWinPct: Number(((cumWins * 100) / cumTotal).toFixed(1)),
      rolling10WinPct,
      setRecordLabel: sm.recordLabel,
      teamKey: teamInfo.teamKey,
      teamName: teamInfo.teamName,
      teamMons: teamInfo.teamMons,
      format: sm.primaryFormat,
      isMixedLeagueSet: sm.isMixedLeague,
      leagueMixSummary: sm.leagueMixSummary,
      avgBmfPct: q && q.weight > 0 ? Number((q.pPre * 100).toFixed(1)) : sm.avgBmfPct,
      cumWae: Number(cumWae.toFixed(2)),
      timingGrade: e.coachAudit?.moveTiming?.grade || sm.timingGrade
    });
  }

  const anchorIndices: number[] = [];
  points.forEach((pt, idx) => {
    if (pt.verifiedElo !== null) anchorIndices.push(idx);
  });

  for (let a = 1; a < anchorIndices.length; a++) {
    const prevPt = points[anchorIndices[a - 1]];
    const curPt = points[anchorIndices[a]];
    if (prevPt.verifiedElo !== null && curPt.verifiedElo !== null) {
      curPt.eloDeltaFromPrevAnchor = curPt.verifiedElo - prevPt.verifiedElo;
    }
  }

  const firstAnchorIdx = anchorIndices.length > 0 ? anchorIndices[0] : -1;
  const lastAnchorIdx = anchorIndices.length > 0 ? anchorIndices[anchorIndices.length - 1] : -1;
  const hasVerifiedElo = anchorIndices.length >= 1 && combatMode !== 'show6';
  const hasPreR20UnrankedSegment =
    hasVerifiedElo && firstAnchorIdx > 0 && !points[0].isStartBaseline;

  // Endpoint-Constrained Bridge Interpolation between verified anchors
  if (showEstimatedTicks && hasVerifiedElo) {
    for (let a = 0; a < anchorIndices.length - 1; a++) {
      const startI = anchorIndices[a];
      const endI = anchorIndices[a + 1];
      const eStart = points[startI].verifiedElo!;
      const eEnd = points[endI].verifiedElo!;
      const span = endI - startI;
      if (span <= 1) continue;

      let w = 0;
      let l = 0;
      for (let j = startI + 1; j <= endI; j++) {
        if (points[j].result === 'WIN') w += 1;
        else if (points[j].result === 'LOSS') l += 1;
      }
      const net = w - l;
      const dE = eEnd - eStart;
      const k = net !== 0 ? Math.max(10.0, Math.min(22.0, dE / net)) : 14.5;
      const residual = (dE - k * net) / span;

      let running = eStart;
      for (let j = startI + 1; j < endI; j++) {
        const step = points[j].result === 'WIN' ? k : -k;
        running = running + step + residual;
        points[j].estimatedElo = Math.max(300, Math.min(3800, Math.round(running)));
        points[j].estimateKind = 'BRIDGE';
      }
      points[endI].estimatedElo = eEnd;
    }

    if (lastAnchorIdx >= 0 && lastAnchorIdx < points.length - 1) {
      let running = points[lastAnchorIdx].verifiedElo!;
      for (let j = lastAnchorIdx + 1; j < points.length; j++) {
        const step = points[j].result === 'WIN' ? 14.5 : -14.5;
        running = Math.max(300, Math.min(3800, running + step));
        points[j].estimatedElo = Math.round(running);
        points[j].estimateKind = 'LIVE_TAIL';
      }
    }
  }

  // Optional Pre-R20 Backward Projection
  if (showPreR20BackProjection && hasPreR20UnrankedSegment && firstAnchorIdx > 0) {
    let running = points[firstAnchorIdx].verifiedElo!;
    for (let j = firstAnchorIdx - 1; j >= 0; j--) {
      const progressFromStart = j / Math.max(1, firstAnchorIdx);
      const kStep = 14.5 + 5.0 * (1.0 - progressFromStart);
      const resAtNext = points[j + 1].result;
      const delta = resAtNext === 'WIN' ? kStep : -kStep;
      running = Math.max(1100, Math.min(3200, running - delta));
      points[j].estimatedElo = Math.round(running);
      points[j].estimateKind = 'PRE_R20_BACKPROJ';
    }
  }

  const changeMarkers: TrajectoryChangeMarker[] = [];
  const battlePointsStart = needsStartBaseline ? 1 : 0;
  let prevTeamKey = '';
  let prevFormatKey = '';
  for (let idx = battlePointsStart; idx < points.length; idx++) {
    const pt = points[idx];
    if (idx === battlePointsStart) {
      prevTeamKey = pt.teamKey;
      prevFormatKey = pt.format.formatKey;
      continue;
    }
    const teamChanged = pt.teamKey !== prevTeamKey;
    const leagueChanged = pt.format.formatKey !== prevFormatKey;
    if (teamChanged || leagueChanged) {
      const kind: TrajectoryChangeMarker['kind'] =
        teamChanged && leagueChanged ? 'BOTH' : leagueChanged ? 'LEAGUE' : 'TEAM';
      const label =
        kind === 'LEAGUE'
          ? `${pt.format.symbol} ${pt.format.shortLabel}`
          : kind === 'TEAM'
          ? `🔄 ${pt.teamName.slice(0, 14)}`
          : `${pt.format.symbol} ${pt.format.shortLabel} · ${pt.teamName.slice(0, 10)}`;
      changeMarkers.push({
        pointIndex: pt.pointIndex,
        kind,
        label,
        teamName: pt.teamName,
        teamMons: pt.teamMons,
        leagueLabel: pt.format.leagueLabel,
        format: pt.format
      });
      prevTeamKey = pt.teamKey;
      prevFormatKey = pt.format.formatKey;
    }
  }

  const rotationBands: LeagueRotationBand[] = [];
  const offset = needsStartBaseline ? 1 : 0;
  for (const sm of setMetas) {
    const pStart = sm.startIdx + offset;
    const pEnd = sm.endIdx + offset;
    const lastBand = rotationBands[rotationBands.length - 1];
    if (lastBand && lastBand.format.formatKey === sm.primaryFormat.formatKey) {
      lastBand.endPointIndex = pEnd;
      lastBand.setsCount += 1;
      lastBand.battlesCount += sm.entries.length;
      lastBand.wins += sm.wins;
      lastBand.losses += sm.losses;
      if (sm.eloDelta !== null) {
        lastBand.netEloDelta = (lastBand.netEloDelta ?? 0) + sm.eloDelta;
      }
    } else {
      rotationBands.push({
        format: sm.primaryFormat,
        startPointIndex: pStart,
        endPointIndex: pEnd,
        setsCount: 1,
        battlesCount: sm.entries.length,
        wins: sm.wins,
        losses: sm.losses,
        netEloDelta: sm.eloDelta
      });
    }
  }

  const impactMap = new Map<
    string,
    {
      format: LeagueFormatClassification;
      setsCount: number;
      battlesCount: number;
      wins: number;
      losses: number;
      eloDeltaSum: number;
      hasEloDelta: boolean;
      bmfSum: number;
      waeSum: number;
      wSum: number;
    }
  >();

  for (const sm of setMetas) {
    const key = sm.primaryFormat.formatKey;
    const acc = impactMap.get(key) || {
      format: sm.primaryFormat,
      setsCount: 0,
      battlesCount: 0,
      wins: 0,
      losses: 0,
      eloDeltaSum: 0,
      hasEloDelta: false,
      bmfSum: 0,
      waeSum: 0,
      wSum: 0
    };
    acc.setsCount += 1;
    acc.battlesCount += sm.entries.length;
    acc.wins += sm.wins;
    acc.losses += sm.losses;
    if (sm.eloDelta !== null) {
      acc.eloDeltaSum += sm.eloDelta;
      acc.hasEloDelta = true;
    }
    for (const e of sm.entries) {
      const q = resolveQualityQuick(e, presets);
      if (q && q.weight > 0) {
        acc.bmfSum += q.weight * q.pPre;
        acc.waeSum += q.weight * q.execWae;
        acc.wSum += q.weight;
      }
    }
    impactMap.set(key, acc);
  }

  const leagueImpacts: LeagueEloImpactRow[] = Array.from(impactMap.values())
    .sort((a, b) => b.battlesCount - a.battlesCount)
    .map((x) => ({
      format: x.format,
      setsCount: x.setsCount,
      battlesCount: x.battlesCount,
      wins: x.wins,
      losses: x.losses,
      winPct: x.battlesCount > 0 ? Math.round((x.wins * 100) / x.battlesCount) : 0,
      netEloDelta: x.hasEloDelta ? x.eloDeltaSum : null,
      avgBmfPct: x.wSum > 0 ? Number(((x.bmfSum / x.wSum) * 100).toFixed(1)) : null,
      avgWaePct: x.wSum > 0 ? Number(((x.waeSum / x.wSum) * 100).toFixed(1)) : null
    }));

  const verifiedValues = anchorIndices.map((idx) => points[idx].verifiedElo!);
  const firstVerifiedElo = verifiedValues.length > 0 ? verifiedValues[0] : null;
  const latestVerifiedElo =
    verifiedValues.length > 0 ? verifiedValues[verifiedValues.length - 1] : null;
  const peakVerifiedElo = verifiedValues.length > 0 ? Math.max(...verifiedValues) : null;
  const minVerifiedElo = verifiedValues.length > 0 ? Math.min(...verifiedValues) : null;
  const netSeasonEloDelta =
    firstVerifiedElo !== null && latestVerifiedElo !== null && verifiedValues.length >= 2
      ? latestVerifiedElo - firstVerifiedElo
      : null;

  return {
    points,
    changeMarkers,
    rotationBands,
    leagueImpacts,
    distinctFormatCount: leagueImpacts.length,
    verifiedAnchorCount: anchorIndices.length,
    hasVerifiedElo,
    defaultChartMode: hasVerifiedElo ? 'elo' : 'winrate',
    hasPreR20UnrankedSegment,
    firstVerifiedElo,
    latestVerifiedElo,
    peakVerifiedElo,
    minVerifiedElo,
    netSeasonEloDelta
  };
}

// =============================================================================
// 3. Pillar B — Cumulative BMF Luck vs. WAE Skill Decomposition
// =============================================================================

export function computeRollingLuckSkillVerdict(
  entries: WebBattleLogEntry[],
  presets: TeamPreset[] = [],
  windowLimit: number = 25,
  currentUserElo: number | null = null,
  isCurrentSeasonScope: boolean = true
): RollingLuckSkillVerdict {
  const ordered = [...(entries || [])]
    .filter((e) => e && typeof e.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const slice = ordered.length > windowLimit ? ordered.slice(-windowLimit) : ordered;

  let wins = 0;
  let losses = 0;
  let rankedBattles = 0;
  let bmfSum = 0;
  let waeSum = 0;
  let wSum = 0;
  let elig = 0;
  let opt = 0;

  for (const e of slice) {
    if (String(e.result).toUpperCase() === 'WIN') wins += 1;
    else losses += 1;
    const q = resolveQualityQuick(e, presets);
    if (q && q.weight > 0) {
      rankedBattles += 1;
      bmfSum += q.weight * q.pPre;
      waeSum += q.weight * q.execWae;
      wSum += q.weight;
    }
    const mt = e.coachAudit?.moveTiming;
    if (mt && mt.eligibleCount > 0) {
      elig += mt.eligibleCount;
      opt += mt.optimalCount + mt.tacticalOverrideCount;
    }
  }

  const elosInSlice = slice
    .map((e) => sanitizeTrajectoryElo(e.userElo))
    .filter((v): v is number => v !== null);
  const startSliceElo = elosInSlice.length > 0 ? elosInSlice[0] : null;
  const cleanLive = sanitizeTrajectoryElo(currentUserElo);
  const endSliceElo =
    isCurrentSeasonScope && cleanLive !== null
      ? cleanLive
      : elosInSlice.length >= 2
      ? elosInSlice[elosInSlice.length - 1]
      : null;
  const windowEloDelta =
    startSliceElo !== null &&
    endSliceElo !== null &&
    (elosInSlice.length >= 2 || endSliceElo !== startSliceElo)
      ? endSliceElo - startSliceElo
      : null;

  const avgBmfPct = wSum > 0 ? Number(((bmfSum / wSum) * 100).toFixed(1)) : null;
  const cumSkillWae = wSum > 0 ? Number(waeSum.toFixed(2)) : null;
  const avgWaePct = wSum > 0 ? Number(((waeSum / wSum) * 100).toFixed(1)) : null;
  const timingOptPct = elig > 0 ? Math.round((opt * 100) / elig) : null;

  if (rankedBattles < 5 || avgBmfPct === null || cumSkillWae === null) {
    return {
      kind: 'INSUFFICIENT_DATA',
      headline: `Log ${Math.max(0, 5 - rankedBattles)} more complete battles for Luck vs. Skill diagnosis`,
      detail:
        'Need at least 5 battles with 2+ opponent species revealed to separate matchmaking RNG (BMF) from execution skill (WAE).',
      windowBattles: slice.length,
      rankedBattles,
      wins,
      losses,
      avgBmfPct,
      cumSkillWae,
      avgWaePct,
      timingOptPct,
      windowEloDelta
    };
  }

  const eloPrefix =
    windowEloDelta !== null
      ? `${windowEloDelta >= 0 ? `+${windowEloDelta}` : windowEloDelta} ELO across `
      : '';
  const waeSign = cumSkillWae >= 0 ? '+' : '';
  const timingTail = timingOptPct !== null ? ` · ${timingOptPct}% optimal timing` : '';

  if (avgBmfPct < 46 && cumSkillWae >= 0.6) {
    return {
      kind: 'UNLUCKY_STRONG_PLAY',
      headline: '🛡️ Rough Matchmaking Luck, Strong Execution — Stay the Course',
      detail: `${eloPrefix}your last ${slice.length} battles (${wins}W-${losses}L): Avg BMF was only ${avgBmfPct}%, yet you generated ${waeSign}${cumSkillWae.toFixed(
        1
      )} Execution WAE${timingTail}. Don't panic-swap your team!`,
      windowBattles: slice.length,
      rankedBattles,
      wins,
      losses,
      avgBmfPct,
      cumSkillWae,
      avgWaePct,
      timingOptPct,
      windowEloDelta
    };
  }

  if (avgBmfPct > 54 && cumSkillWae <= -0.6) {
    return {
      kind: 'LUCKY_SLOPPY_PLAY',
      headline: '⚠️ Favorable Matchups Masking Execution Leaks',
      detail: `${eloPrefix}your last ${slice.length} battles (${wins}W-${losses}L): Avg BMF was ${avgBmfPct}%, but Execution WAE was ${waeSign}${cumSkillWae.toFixed(
        1
      )}${timingTail}. Review recent shield & swap turning points before climbing higher.`,
      windowBattles: slice.length,
      rankedBattles,
      wins,
      losses,
      avgBmfPct,
      cumSkillWae,
      avgWaePct,
      timingOptPct,
      windowEloDelta
    };
  }

  if (cumSkillWae >= 1.0 && avgBmfPct >= 46) {
    return {
      kind: 'SKILL_SURGE',
      headline: '🚀 Climbing on Sharp Execution',
      detail: `${eloPrefix}your last ${slice.length} battles (${wins}W-${losses}L): ${waeSign}${cumSkillWae.toFixed(
        1
      )} Execution WAE on ${avgBmfPct}% Avg BMF${timingTail}. Your shield calls and pacing are driving real gains.`,
      windowBattles: slice.length,
      rankedBattles,
      wins,
      losses,
      avgBmfPct,
      cumSkillWae,
      avgWaePct,
      timingOptPct,
      windowEloDelta
    };
  }

  if (cumSkillWae <= -1.0 && avgBmfPct >= 46) {
    return {
      kind: 'EXECUTION_DIP',
      headline: '🎯 Execution Drag (Not Bad Alignment)',
      detail: `${eloPrefix}your last ${slice.length} battles (${wins}W-${losses}L): Matchups averaged ${avgBmfPct}% BMF, but Execution WAE slipped to ${waeSign}${cumSkillWae.toFixed(
        1
      )}${timingTail}. Check recent Set Audits for shield or timing habits.`,
      windowBattles: slice.length,
      rankedBattles,
      wins,
      losses,
      avgBmfPct,
      cumSkillWae,
      avgWaePct,
      timingOptPct,
      windowEloDelta
    };
  }

  return {
    kind: 'NEUTRAL_VARIANCE',
    headline: '⚖️ Balanced Matchups & Steady Execution',
    detail: `${eloPrefix}your last ${slice.length} battles (${wins}W-${losses}L): Avg BMF ${avgBmfPct}% with ${waeSign}${cumSkillWae.toFixed(
      1
    )} Execution WAE${timingTail}. Results closely match matchup expectations.`,
    windowBattles: slice.length,
    rankedBattles,
    wins,
    losses,
    avgBmfPct,
    cumSkillWae,
    avgWaePct,
    timingOptPct,
    windowEloDelta
  };
}

export function buildLuckVsSkillSeries(
  entries: WebBattleLogEntry[],
  presets: TeamPreset[] = [],
  windowMode: 'full' | 'last25' = 'full',
  currentUserElo: number | null = null,
  isCurrentSeasonScope: boolean = true
): LuckVsSkillSeries {
  const ordered = [...(entries || [])]
    .filter((e) => e && typeof e.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const scoped = windowMode === 'last25' && ordered.length > 25 ? ordered.slice(-25) : ordered;

  const points: LuckSkillPoint[] = [];
  let cumActualNet = 0;
  let cumLuckNet = 0;
  let cumSkillWae = 0;
  let cumAlignmentResidual = 0;
  let totalWeight = 0;
  let bmfSum = 0;

  for (const e of scoped) {
    const q = resolveQualityQuick(e, presets);
    if (!q || q.weight <= 0) continue;
    const isWin = String(e.result).toUpperCase() === 'WIN';
    const r = isWin ? 1.0 : 0.0;

    cumActualNet += q.weight * (r - 0.5);
    cumLuckNet += q.weight * (q.pPre - 0.5);
    cumSkillWae += q.weight * q.execWae;
    cumAlignmentResidual += q.weight * (r - q.pPre);
    totalWeight += q.weight;
    bmfSum += q.weight * q.pPre;

    const teamMeta = buildCanonicalTeamMeta(e, presets);
    points.push({
      index: points.length + 1,
      battleId: e.id,
      timestampMs: e.timestampMs,
      result: isWin ? 'WIN' : 'LOSS',
      teamName: teamMeta.teamName,
      leagueLabel: formatLeagueDisplayLabel(e.league),
      bmfPct: Number((q.pPre * 100).toFixed(1)),
      execWae: Number(q.execWae.toFixed(3)),
      cumActualNet: Number(cumActualNet.toFixed(2)),
      cumLuckNet: Number(cumLuckNet.toFixed(2)),
      cumSkillWae: Number(cumSkillWae.toFixed(2)),
      cumAlignmentResidual: Number(cumAlignmentResidual.toFixed(2))
    });
  }

  return {
    points,
    totalRankedWeight: Number(totalWeight.toFixed(2)),
    finalActualNet: Number(cumActualNet.toFixed(2)),
    finalLuckNet: Number(cumLuckNet.toFixed(2)),
    finalSkillWae: Number(cumSkillWae.toFixed(2)),
    avgBmfPct: totalWeight > 0 ? Number(((bmfSum / totalWeight) * 100).toFixed(1)) : null,
    avgWaePct: totalWeight > 0 ? Number(((cumSkillWae / totalWeight) * 100).toFixed(1)) : null,
    rolling25Verdict: computeRollingLuckSkillVerdict(
      ordered,
      presets,
      25,
      currentUserElo,
      isCurrentSeasonScope
    )
  };
}

// =============================================================================
// 4. Team Attribution Matrix (Supporter+)
// =============================================================================

export function buildTeamAttributionMatrix(
  entries: WebBattleLogEntry[],
  presets: TeamPreset[] = [],
  currentUserElo: number | null = null,
  isCurrentSeasonScope: boolean = true,
  combatMode: 'gbl' | 'show6' = 'gbl'
): TeamAttributionRow[] {
  const ordered = [...(entries || [])]
    .filter((e) => e && typeof e.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);
  if (ordered.length === 0) return [];

  const setEloDeltaByTeam = new Map<string, { sum: number; hasAny: boolean }>();
  if (combatMode !== 'show6') {
    const sets = groupBattlesIntoCoachSetsAcrossDays(ordered, (e) => getLocalDayKey(e.timestampMs));
    const cleanLive = sanitizeTrajectoryElo(currentUserElo);
    const setStarts = sets.map((s) => {
      const elos = s.entries.map((e) => sanitizeTrajectoryElo(e.userElo));
      const isR20 = elos[0] === null && elos.some((v) => v !== null);
      return {
        start: isR20 ? null : elos.find((v) => v !== null) ?? null,
        backfillEnd: isR20 ? [...elos].reverse().find((v) => v !== null) ?? null : null
      };
    });
    sets.forEach((s, idx) => {
      const st = setStarts[idx];
      let endElo = st.backfillEnd;
      if (endElo === null) {
        if (idx + 1 < sets.length) {
          endElo = setStarts[idx + 1].start;
        } else if (
          isCurrentSeasonScope &&
          cleanLive !== null &&
          (st.start !== cleanLive || s.entries.length >= 5)
        ) {
          endElo = cleanLive;
        }
      }
      if (st.start !== null && endElo !== null) {
        const delta = endElo - st.start;
        const counts = new Map<string, number>();
        s.entries.forEach((e) => {
          const tk = buildCanonicalTeamMeta(e, presets).teamKey;
          counts.set(tk, (counts.get(tk) || 0) + 1);
        });
        const topTeamKey = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
        if (topTeamKey) {
          const prev = setEloDeltaByTeam.get(topTeamKey) || { sum: 0, hasAny: false };
          prev.sum += delta;
          prev.hasAny = true;
          setEloDeltaByTeam.set(topTeamKey, prev);
        }
      }
    });
  }

  const accMap = new Map<
    string,
    {
      teamKey: string;
      teamName: string;
      teamMons: string[];
      leagueCounts: Map<string, { count: number; fmt: LeagueFormatClassification }>;
      games: number;
      wins: number;
      losses: number;
      rankedGames: number;
      bmfSum: number;
      waeSum: number;
      wSum: number;
      elig: number;
      opt: number;
      leak: number;
    }
  >();

  for (const e of ordered) {
    const tm = buildCanonicalTeamMeta(e, presets);
    const acc = accMap.get(tm.teamKey) || {
      teamKey: tm.teamKey,
      teamName: tm.teamName,
      teamMons: tm.teamMons,
      leagueCounts: new Map(),
      games: 0,
      wins: 0,
      losses: 0,
      rankedGames: 0,
      bmfSum: 0,
      waeSum: 0,
      wSum: 0,
      elig: 0,
      opt: 0,
      leak: 0
    };
    if (tm.teamName && tm.teamName !== 'Unnamed Team') {
      acc.teamName = tm.teamName;
    }
    if (tm.teamMons.length > acc.teamMons.length) {
      acc.teamMons = tm.teamMons;
    }
    const fmt = classifyLeagueFormat(e.league);
    const lc = acc.leagueCounts.get(fmt.formatKey);
    if (lc) lc.count += 1;
    else acc.leagueCounts.set(fmt.formatKey, { count: 1, fmt });

    acc.games += 1;
    if (String(e.result).toUpperCase() === 'WIN') acc.wins += 1;
    else acc.losses += 1;

    const q = resolveQualityQuick(e, presets);
    if (q && q.weight > 0) {
      acc.rankedGames += 1;
      acc.bmfSum += q.weight * q.pPre;
      acc.waeSum += q.weight * q.execWae;
      acc.wSum += q.weight;
    }
    const mt = e.coachAudit?.moveTiming;
    if (mt && mt.eligibleCount > 0) {
      acc.elig += mt.eligibleCount;
      acc.opt += mt.optimalCount + mt.tacticalOverrideCount;
      acc.leak += mt.avoidableTurnsLeaked;
    }
    accMap.set(tm.teamKey, acc);
  }

  return Array.from(accMap.values())
    .map((acc): TeamAttributionRow => {
      const primaryFormat =
        Array.from(acc.leagueCounts.values()).sort((a, b) => b.count - a.count)[0]?.fmt ||
        classifyLeagueFormat('GREAT LEAGUE');
      const avgBmfPct = acc.wSum > 0 ? Number(((acc.bmfSum / acc.wSum) * 100).toFixed(1)) : null;
      const totalWae = acc.wSum > 0 ? Number(acc.waeSum.toFixed(2)) : null;
      const avgWaePct = acc.wSum > 0 ? Number(((acc.waeSum / acc.wSum) * 100).toFixed(1)) : null;
      const timingOptPct = acc.elig > 0 ? Math.round((acc.opt * 100) / acc.elig) : null;
      const timingGrade = computeTimingGradeFromCounts(acc.elig, acc.opt, acc.leak);
      const eloInfo = setEloDeltaByTeam.get(acc.teamKey);
      const netEloDelta = eloInfo?.hasAny ? eloInfo.sum : null;

      let tag: TeamAttributionTag = 'BALANCED';
      let tagLabel = '⚖️ Balanced';
      if (avgWaePct !== null && avgWaePct >= 5.0) {
        tag = 'SKILL_CARRY';
        tagLabel = '🎯 Skill Carry';
      } else if (
        avgBmfPct !== null &&
        avgWaePct !== null &&
        avgBmfPct >= 56.0 &&
        avgWaePct <= -3.0
      ) {
        tag = 'LEAD_CARRIED';
        tagLabel = '🍀 Lead-Carried';
      } else if (avgBmfPct !== null && avgBmfPct <= 44.0) {
        tag = 'TOUGH_ALIGNMENT';
        tagLabel = '🧱 Tough Alignment';
      }

      return {
        teamKey: acc.teamKey,
        teamName: acc.teamName,
        teamMons: acc.teamMons,
        primaryFormat,
        games: acc.games,
        wins: acc.wins,
        losses: acc.losses,
        winPct: acc.games > 0 ? Math.round((acc.wins * 100) / acc.games) : 0,
        rankedGames: acc.rankedGames,
        avgBmfPct,
        totalWae,
        avgWaePct,
        timingOptPct,
        timingGrade,
        netEloDelta,
        tag,
        tagLabel
      };
    })
    .sort((a, b) => b.games - a.games || (b.avgWaePct ?? -999) - (a.avgWaePct ?? -999));
}

// =============================================================================
// 5. Pillar C — Daily Set Fatigue, Time-of-Day Heatmap & Calm Tilt Detector
// =============================================================================

export function computeBattleRequeueRestSec(
  prevEntry: Pick<WebBattleLogEntry, 'timestampMs'>,
  nextEntry: Pick<WebBattleLogEntry, 'timestampMs' | 'battleDurationSec'>
): number | null {
  const deltaMs = nextEntry.timestampMs - prevEntry.timestampMs;
  if (deltaMs <= 0 || deltaMs > 30 * 60 * 1000) return null;
  if (getLocalDayKey(prevEntry.timestampMs) !== getLocalDayKey(nextEntry.timestampMs)) return null;
  const dur = Number(nextEntry.battleDurationSec);
  if (!Number.isFinite(dur) || dur < 20 || dur > 360) return null;
  return deltaMs / 1000 - dur;
}

export function buildFatigueAndTiltDiagnostics(
  entries: WebBattleLogEntry[],
  presets: TeamPreset[] = []
): FatigueAndTiltDiagnostics {
  const ordered = [...(entries || [])]
    .filter((e) => e && typeof e.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);

  const sets = groupBattlesIntoCoachSetsAcrossDays(ordered, (e) => getLocalDayKey(e.timestampMs));

  const bucketKeys: Array<'1' | '2' | '3' | '4' | '5' | '6+'> = ['1', '2', '3', '4', '5', '6+'];
  const setAcc = new Map<
    '1' | '2' | '3' | '4' | '5' | '6+',
    {
      setsCount: number;
      battlesCount: number;
      wins: number;
      losses: number;
      bmfSum: number;
      waeSum: number;
      wSum: number;
      elig: number;
      opt: number;
      blunders: number;
      auditedBattles: number;
    }
  >();
  bucketKeys.forEach((k) =>
    setAcc.set(k, {
      setsCount: 0,
      battlesCount: 0,
      wins: 0,
      losses: 0,
      bmfSum: 0,
      waeSum: 0,
      wSum: 0,
      elig: 0,
      opt: 0,
      blunders: 0,
      auditedBattles: 0
    })
  );

  let holeGames = 0;
  let holeWins = 0;
  let holeLosses = 0;
  let holeWaeSum = 0;
  let holeWSum = 0;
  let holeBlunders = 0;
  let holeAudited = 0;

  for (const s of sets) {
    const dayNum = s.setNumberByDay[s.dayKeys[0] || ''] || 1;
    const bk: '1' | '2' | '3' | '4' | '5' | '6+' =
      dayNum <= 1
        ? '1'
        : dayNum === 2
        ? '2'
        : dayNum === 3
        ? '3'
        : dayNum === 4
        ? '4'
        : dayNum === 5
        ? '5'
        : '6+';
    const acc = setAcc.get(bk)!;
    acc.setsCount += 1;

    let setLossesSoFar = 0;
    let setWinsSoFar = 0;

    s.entries.forEach((e, idxInSet) => {
      const isWin = String(e.result).toUpperCase() === 'WIN';
      const inHole = idxInSet >= 2 && setWinsSoFar === 0 && setLossesSoFar >= 2;

      acc.battlesCount += 1;
      if (isWin) acc.wins += 1;
      else acc.losses += 1;

      const q = resolveQualityQuick(e, presets);
      if (q && q.weight > 0) {
        acc.bmfSum += q.weight * q.pPre;
        acc.waeSum += q.weight * q.execWae;
        acc.wSum += q.weight;
      }
      const audit = e.coachAudit;
      let battleBlunders = 0;
      if (audit) {
        acc.auditedBattles += 1;
        if (audit.moveTiming && audit.moveTiming.eligibleCount > 0) {
          acc.elig += audit.moveTiming.eligibleCount;
          acc.opt += audit.moveTiming.optimalCount + audit.moveTiming.tacticalOverrideCount;
        }
        for (const inf of audit.inflections || []) {
          if (inf.verdict === 'BLUNDER') battleBlunders += 1;
        }
        acc.blunders += battleBlunders;
      }

      if (inHole) {
        holeGames += 1;
        if (isWin) holeWins += 1;
        else holeLosses += 1;
        if (q && q.weight > 0) {
          holeWaeSum += q.weight * q.execWae;
          holeWSum += q.weight;
        }
        if (audit) {
          holeAudited += 1;
          holeBlunders += battleBlunders;
        }
      }

      if (isWin) setWinsSoFar += 1;
      else setLossesSoFar += 1;
    });
  }

  const setBuckets: SetFatigueBucket[] = bucketKeys
    .filter((k) => k !== '6+' || (setAcc.get('6+')?.battlesCount || 0) > 0)
    .map((k) => {
      const a = setAcc.get(k)!;
      return {
        bucketKey: k,
        label: k === '6+' ? 'Set #6+' : `Set #${k}`,
        setsCount: a.setsCount,
        battlesCount: a.battlesCount,
        wins: a.wins,
        losses: a.losses,
        winPct: a.battlesCount > 0 ? Math.round((a.wins * 100) / a.battlesCount) : null,
        avgBmfPct: a.wSum > 0 ? Number(((a.bmfSum / a.wSum) * 100).toFixed(1)) : null,
        avgWaePct: a.wSum > 0 ? Number(((a.waeSum / a.wSum) * 100).toFixed(1)) : null,
        timingOptPct: a.elig > 0 ? Math.round((a.opt * 100) / a.elig) : null,
        blunderRate: a.auditedBattles > 0 ? Number((a.blunders / a.auditedBattles).toFixed(2)) : null,
        lowSample: a.battlesCount < 8
      };
    });

  const todDefs: Array<{ key: TimeOfDayKey; label: string; rangeLabel: string; icon: string }> = [
    { key: 'MORNING', label: 'Morning', rangeLabel: '5am–11am', icon: '🌅' },
    { key: 'AFTERNOON', label: 'Afternoon', rangeLabel: '11am–5pm', icon: '☀️' },
    { key: 'EVENING', label: 'Evening', rangeLabel: '5pm–11pm', icon: '🌆' },
    { key: 'LATE_NIGHT', label: 'Late Night', rangeLabel: '11pm–5am', icon: '🌙' }
  ];
  const todAcc = new Map<
    TimeOfDayKey,
    {
      battlesCount: number;
      wins: number;
      losses: number;
      waeSum: number;
      wSum: number;
      elig: number;
      opt: number;
    }
  >();
  todDefs.forEach((d) =>
    todAcc.set(d.key, {
      battlesCount: 0,
      wins: 0,
      losses: 0,
      waeSum: 0,
      wSum: 0,
      elig: 0,
      opt: 0
    })
  );

  let rapidCount = 0;
  let rapidWins = 0;
  let rapidLosses = 0;
  let rapidWaeSum = 0;
  let rapidWSum = 0;
  let rapidBlunders = 0;
  let rapidAudited = 0;

  let pacedCount = 0;
  let pacedWins = 0;
  let pacedLosses = 0;
  let pacedWaeSum = 0;
  let pacedWSum = 0;
  let pacedBlunders = 0;
  let pacedAudited = 0;

  ordered.forEach((e, idx) => {
    const hr = new Date(e.timestampMs).getHours();
    const tKey: TimeOfDayKey =
      hr >= 5 && hr < 11
        ? 'MORNING'
        : hr >= 11 && hr < 17
        ? 'AFTERNOON'
        : hr >= 17 && hr < 23
        ? 'EVENING'
        : 'LATE_NIGHT';
    const ta = todAcc.get(tKey)!;
    const isWin = String(e.result).toUpperCase() === 'WIN';
    ta.battlesCount += 1;
    if (isWin) ta.wins += 1;
    else ta.losses += 1;

    const q = resolveQualityQuick(e, presets);
    if (q && q.weight > 0) {
      ta.waeSum += q.weight * q.execWae;
      ta.wSum += q.weight;
    }
    const audit = e.coachAudit;
    let bBlunders = 0;
    if (audit) {
      if (audit.moveTiming && audit.moveTiming.eligibleCount > 0) {
        ta.elig += audit.moveTiming.eligibleCount;
        ta.opt += audit.moveTiming.optimalCount + audit.moveTiming.tacticalOverrideCount;
      }
      for (const inf of audit.inflections || []) {
        if (inf.verdict === 'BLUNDER') bBlunders += 1;
      }
    }

    if (idx > 0 && String(ordered[idx - 1].result).toUpperCase() === 'LOSS') {
      const restSec = computeBattleRequeueRestSec(ordered[idx - 1], e);
      if (restSec !== null) {
        if (restSec < 45 && restSec >= -15) {
          rapidCount += 1;
          if (isWin) rapidWins += 1;
          else rapidLosses += 1;
          if (q && q.weight > 0) {
            rapidWaeSum += q.weight * q.execWae;
            rapidWSum += q.weight;
          }
          if (audit) {
            rapidAudited += 1;
            rapidBlunders += bBlunders;
          }
        } else if (restSec >= 45) {
          pacedCount += 1;
          if (isWin) pacedWins += 1;
          else pacedLosses += 1;
          if (q && q.weight > 0) {
            pacedWaeSum += q.weight * q.execWae;
            pacedWSum += q.weight;
          }
          if (audit) {
            pacedAudited += 1;
            pacedBlunders += bBlunders;
          }
        }
      }
    }
  });

  const timeBuckets: TimeOfDayBucket[] = todDefs.map((d) => {
    const a = todAcc.get(d.key)!;
    return {
      key: d.key,
      label: d.label,
      rangeLabel: d.rangeLabel,
      icon: d.icon,
      battlesCount: a.battlesCount,
      wins: a.wins,
      losses: a.losses,
      winPct: a.battlesCount > 0 ? Math.round((a.wins * 100) / a.battlesCount) : null,
      avgWaePct: a.wSum > 0 ? Number(((a.waeSum / a.wSum) * 100).toFixed(1)) : null,
      timingOptPct: a.elig > 0 ? Math.round((a.opt * 100) / a.elig) : null,
      lowSample: a.battlesCount < 8
    };
  });

  const makeSlice = (
    count: number,
    wins: number,
    losses: number,
    waeSum: number,
    wSum: number,
    blunders: number,
    audited: number,
    minN: number
  ): MomentumSlice => ({
    battlesCount: count,
    wins,
    losses,
    winPct: count > 0 ? Math.round((wins * 100) / count) : null,
    avgWaePct: wSum > 0 ? Number(((waeSum / wSum) * 100).toFixed(1)) : null,
    blunderRate: audited > 0 ? Number((blunders / audited).toFixed(2)) : null,
    lowSample: count < minN
  });

  const postLossRapid = makeSlice(
    rapidCount,
    rapidWins,
    rapidLosses,
    rapidWaeSum,
    rapidWSum,
    rapidBlunders,
    rapidAudited,
    5
  );
  const postLossPaced = makeSlice(
    pacedCount,
    pacedWins,
    pacedLosses,
    pacedWaeSum,
    pacedWSum,
    pacedBlunders,
    pacedAudited,
    5
  );
  const holeRecovery02 = makeSlice(
    holeGames,
    holeWins,
    holeLosses,
    holeWaeSum,
    holeWSum,
    holeBlunders,
    holeAudited,
    5
  );

  let recentLossStreakCount = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (String(ordered[i].result).toUpperCase() === 'LOSS') recentLossStreakCount += 1;
    else break;
  }

  let recentStreakStatus: PostLossMomentumStats['recentStreakStatus'] = 'CALM';
  let recentStreakAvgBmfPct: number | null = null;
  let recentStreakAvgWaePct: number | null = null;

  if (recentLossStreakCount >= 3) {
    const streakEntries = ordered.slice(-recentLossStreakCount);
    let sBmf = 0;
    let sWae = 0;
    let sW = 0;
    let sBlunders = 0;
    for (const se of streakEntries) {
      const q = resolveQualityQuick(se, presets);
      if (q && q.weight > 0) {
        sBmf += q.weight * q.pPre;
        sWae += q.weight * q.execWae;
        sW += q.weight;
      }
      for (const inf of se.coachAudit?.inflections || []) {
        if (inf.verdict === 'BLUNDER') sBlunders += 1;
      }
    }
    const avgBmf = sW > 0 ? sBmf / sW : null;
    const avgWae = sW > 0 ? sWae / sW : null;
    recentStreakAvgBmfPct = avgBmf !== null ? Number((avgBmf * 100).toFixed(1)) : null;
    recentStreakAvgWaePct = avgWae !== null ? Number((avgWae * 100).toFixed(1)) : null;

    if ((avgWae !== null && avgWae <= -0.1) || sBlunders >= 2) {
      recentStreakStatus = 'EXECUTION_TILT';
    } else if (avgBmf !== null && avgBmf <= 0.44 && (avgWae === null || avgWae >= -0.04)) {
      recentStreakStatus = 'BAD_LUCK_SHIELD';
    }
  }

  const s1 = setAcc.get('1')!;
  const s2 = setAcc.get('2')!;
  const s4 = setAcc.get('4')!;
  const s5 = setAcc.get('5')!;
  const earlyN = s1.battlesCount + s2.battlesCount;
  const lateN = s4.battlesCount + s5.battlesCount;
  const earlyWSum = s1.wSum + s2.wSum;
  const lateWSum = s4.wSum + s5.wSum;
  const earlyWaePct = earlyWSum > 0 ? ((s1.waeSum + s2.waeSum) / earlyWSum) * 100 : null;
  const lateWaePct = lateWSum > 0 ? ((s4.waeSum + s5.waeSum) / lateWSum) * 100 : null;
  const earlyElig = s1.elig + s2.elig;
  const lateElig = s4.elig + s5.elig;
  const earlyTimPct = earlyElig >= 6 ? Math.round(((s1.opt + s2.opt) * 100) / earlyElig) : null;
  const lateTimPct = lateElig >= 6 ? Math.round(((s4.opt + s5.opt) * 100) / lateElig) : null;

  const waeDropFatigue =
    earlyWaePct !== null && lateWaePct !== null && lateWaePct - earlyWaePct <= -6.0;
  const timingDropFatigue =
    earlyTimPct !== null && lateTimPct !== null && lateTimPct - earlyTimPct <= -8;
  const setFatigueDetected = earlyN >= 8 && lateN >= 8 && (waeDropFatigue || timingDropFatigue);

  const rapidRequeueTiltDetected =
    postLossRapid.battlesCount >= 5 &&
    postLossRapid.avgWaePct !== null &&
    postLossRapid.avgWaePct <= -6.0 &&
    (postLossPaced.avgWaePct === null || postLossRapid.avgWaePct < postLossPaced.avgWaePct - 3.0);

  const callouts: TiltCallout[] = [];
  if (recentStreakStatus === 'EXECUTION_TILT') {
    callouts.push({
      kind: 'EXECUTION_TILT',
      severity: 'caution',
      badge: `🧘 Reset Recommended (${recentLossStreakCount}L Streak)`,
      message: `Execution dipped across your last ${recentLossStreakCount} losses${
        recentStreakAvgWaePct !== null ? ` (WAE ${recentStreakAvgWaePct.toFixed(1)}%)` : ''
      }. Take a 10–15m reset before queueing your next set.`
    });
  } else if (recentStreakStatus === 'BAD_LUCK_SHIELD') {
    callouts.push({
      kind: 'BAD_LUCK_SHIELD',
      severity: 'positive',
      badge: `🛡️ Not Tilt — Bad BMF Luck (${recentLossStreakCount}L)`,
      message: `Your last ${recentLossStreakCount} losses averaged just ${recentStreakAvgBmfPct}% BMF while execution held steady (${
        recentStreakAvgWaePct !== null
          ? `${recentStreakAvgWaePct >= 0 ? '+' : ''}${recentStreakAvgWaePct.toFixed(1)}% WAE`
          : 'clean'
      }). Stick with your gameplan.`
    });
  }

  if (rapidRequeueTiltDetected) {
    callouts.push({
      kind: 'RAPID_REQUEUE',
      severity: 'caution',
      badge: '⏱️ Rapid Post-Loss Requeue Dip',
      message: `Immediate requeues (<45s after a loss) average ${postLossRapid.avgWaePct?.toFixed(
        1
      )}% WAE across ${postLossRapid.battlesCount} games${
        postLossPaced.avgWaePct !== null
          ? ` vs. ${postLossPaced.avgWaePct >= 0 ? '+' : ''}${postLossPaced.avgWaePct.toFixed(
              1
            )}% when pausing ≥45s`
          : ''
      }. Pause briefly after tough losses.`
    });
  }

  if (setFatigueDetected) {
    const earlyWinPct = Math.round(((s1.wins + s2.wins) * 100) / Math.max(1, earlyN));
    const lateWinPct = Math.round(((s4.wins + s5.wins) * 100) / Math.max(1, lateN));
    callouts.push({
      kind: 'SET_FATIGUE',
      severity: 'caution',
      badge: '🔋 Sets #4–#5 Fatigue Detected',
      message: `Late daily sets drop to ${lateWinPct}% WR / ${
        lateWaePct !== null ? `${lateWaePct.toFixed(1)}% WAE` : 'lower timing'
      } vs. ${earlyWinPct}% WR / ${
        earlyWaePct !== null
          ? `${earlyWaePct >= 0 ? '+' : ''}${earlyWaePct.toFixed(1)}% WAE`
          : 'sharp timing'
      } in Sets #1–#2. Splitting sets across 2 sessions can protect ELO.`
    });
  }

  if (callouts.length === 0) {
    callouts.push({
      kind: 'CALM_STEADY',
      severity: 'info',
      badge: '✅ Composure Steady',
      message:
        ordered.length < 15
          ? 'No tilt or fatigue flags detected yet — keep logging full sets to unlock deeper Set #1–#5 & requeue baselines.'
          : 'No execution tilt, late-set fatigue, or rapid-requeue leaks detected across your current filter.'
    });
  }

  return {
    setBuckets,
    timeBuckets,
    momentum: {
      postLossRapid,
      postLossPaced,
      holeRecovery02,
      recentLossStreakCount,
      recentStreakStatus,
      recentStreakAvgBmfPct,
      recentStreakAvgWaePct
    },
    callouts: callouts.slice(0, 3),
    setFatigueDetected,
    rapidRequeueTiltDetected
  };
}

// =============================================================================
// 6. Master Orchestrator
// =============================================================================

export interface ComputeEloTiltParams {
  entries: WebBattleLogEntry[];
  presets?: TeamPreset[];
  currentUserElo?: number | null;
  membershipTier?: string | null;
  combatMode?: 'gbl' | 'show6';
  isCurrentSeasonScope?: boolean;
  showEstimatedTicks?: boolean;
  showPreR20BackProjection?: boolean;
}

export function computeEloTiltAnalyticsReport(params: ComputeEloTiltParams): EloTiltAnalyticsReport {
  const presets = params.presets || [];
  const combatMode = params.combatMode || 'gbl';
  const isCurrentSeasonScope = params.isCurrentSeasonScope !== false;
  const currentUserElo = params.currentUserElo ?? null;

  const visibility = resolveEloTiltVisibility(params.membershipTier);
  const trajectory = buildEloTrajectorySeries(params.entries, presets, currentUserElo, {
    showEstimatedTicks: params.showEstimatedTicks,
    showPreR20BackProjection: params.showPreR20BackProjection,
    isCurrentSeasonScope,
    combatMode
  });
  const luckVsSkillFull = buildLuckVsSkillSeries(
    params.entries,
    presets,
    'full',
    currentUserElo,
    isCurrentSeasonScope
  );
  const luckVsSkillLast25 = buildLuckVsSkillSeries(
    params.entries,
    presets,
    'last25',
    currentUserElo,
    isCurrentSeasonScope
  );
  const teamMatrix = buildTeamAttributionMatrix(
    params.entries,
    presets,
    currentUserElo,
    isCurrentSeasonScope,
    combatMode
  );
  const fatigueAndTilt = buildFatigueAndTiltDiagnostics(params.entries, presets);

  return {
    visibility,
    trajectory,
    luckVsSkillFull,
    luckVsSkillLast25,
    teamMatrix,
    fatigueAndTilt
  };
}
