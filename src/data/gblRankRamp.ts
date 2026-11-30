// =============================================================================
// SilphScope PvP — GO Battle League Rank 1–20 Season Ramp Progression Engine
// 100% deterministic 1:1 TypeScript mirror of GblRankRampEngine.kt.
// Note: Do NOT re-export from gblData.ts to avoid circular imports.
// =============================================================================

export const GBL_RANK_RAMP_STORAGE_KEY = 'gbl_rank_ramp_state_v1';

export type GblRankReqKind = 'PLAY_BATTLES' | 'WIN_BATTLES';
export type GblRankAnchorSource = 'SEASON_START' | 'OCR' | 'MANUAL' | 'ELO_UNLOCK';

export interface GblRankRequirement {
  fromRank: number;
  toRank: number;
  kind: GblRankReqKind;
  target: number;
  milestoneBadge?: string;
}

export interface GblRankRampAnchor {
  seasonId: string;
  seasonStartMs: number;
  anchorRank: number; // 1..20
  anchorProgress: number; // current progress within anchorRank
  anchorSetBattles: number; // 0..4 battles already played in active set
  anchorTimeMs: number;
  anchorSource: GblRankAnchorSource;
  rank19WinsTarget: 20 | 25;
  updatedAt: number;
}

export interface GblRankRampLogSample {
  timestampMs: number;
  result: string;
  gblSetSlotIndex?: number | null;
  gblSetGroupKey?: string | null;
}

export interface GblSeasonWindowSimple {
  id: string;
  name?: string;
  startMs: number;
  endMs?: number;
}

export interface GblRankRampStatus {
  isRank20Unlocked: boolean;
  currentRank: number; // 1..20
  nextRank: number | null;
  requirement: GblRankRequirement | null;
  progress: number;
  target: number;
  remaining: number;
  setBattles: number; // 0..4
  targetMetAwaitingSetEnd: boolean;
  rank19WinsTarget: 20 | 25;
  seasonId: string;
  preBattleLine: string;
  idleChipText: string;
  milestoneTag: string;
  remainingMinWinsToR20: number;
  remainingMinSetsToR20: number;
  allSteps: GblRankRequirement[];
}

export function getGblRankRequirements(rank19WinsTarget: 20 | 25 = 20): GblRankRequirement[] {
  const r19Target: 20 | 25 = rank19WinsTarget === 25 ? 25 : 20;
  return [
    { fromRank: 1, toRank: 2, kind: 'PLAY_BATTLES', target: 5 },
    { fromRank: 2, toRank: 3, kind: 'PLAY_BATTLES', target: 5 },
    { fromRank: 3, toRank: 4, kind: 'PLAY_BATTLES', target: 5 },
    { fromRank: 4, toRank: 5, kind: 'PLAY_BATTLES', target: 5 },
    { fromRank: 5, toRank: 6, kind: 'PLAY_BATTLES', target: 5, milestoneBadge: 'Items Set' },
    { fromRank: 6, toRank: 7, kind: 'WIN_BATTLES', target: 1 },
    { fromRank: 7, toRank: 8, kind: 'WIN_BATTLES', target: 1 },
    { fromRank: 8, toRank: 9, kind: 'WIN_BATTLES', target: 1 },
    { fromRank: 9, toRank: 10, kind: 'WIN_BATTLES', target: 1 },
    { fromRank: 10, toRank: 11, kind: 'PLAY_BATTLES', target: 5, milestoneBadge: 'Stardust Set' },
    { fromRank: 11, toRank: 12, kind: 'WIN_BATTLES', target: 5 },
    { fromRank: 12, toRank: 13, kind: 'WIN_BATTLES', target: 6 },
    { fromRank: 13, toRank: 14, kind: 'WIN_BATTLES', target: 7 },
    { fromRank: 14, toRank: 15, kind: 'WIN_BATTLES', target: 8 },
    { fromRank: 15, toRank: 16, kind: 'PLAY_BATTLES', target: 5, milestoneBadge: 'Rare Candy Set' },
    { fromRank: 16, toRank: 17, kind: 'WIN_BATTLES', target: 10 },
    { fromRank: 17, toRank: 18, kind: 'WIN_BATTLES', target: 15 },
    { fromRank: 18, toRank: 19, kind: 'WIN_BATTLES', target: r19Target, milestoneBadge: 'Elite Charged TM' },
    { fromRank: 19, toRank: 20, kind: 'PLAY_BATTLES', target: 5, milestoneBadge: 'Encounters + ELO' }
  ];
}

export function getRequirementForRank(
  rank: number,
  rank19WinsTarget: 20 | 25 = 20
): GblRankRequirement | null {
  const clamped = Math.max(1, Math.min(20, Math.round(rank)));
  if (clamped >= 20) return null;
  const list = getGblRankRequirements(rank19WinsTarget);
  return list[clamped - 1] ?? null;
}

export function createDefaultSeasonAnchor(
  currentSeason: GblSeasonWindowSimple,
  rank19WinsTarget: 20 | 25 = 20
): GblRankRampAnchor {
  return {
    seasonId: currentSeason.id || 'season-curr',
    seasonStartMs: Number(currentSeason.startMs) || 0,
    anchorRank: 1,
    anchorProgress: 0,
    anchorSetBattles: 0,
    anchorTimeMs: Number(currentSeason.startMs) || 0,
    anchorSource: 'SEASON_START',
    rank19WinsTarget: rank19WinsTarget === 25 ? 25 : 20,
    updatedAt: 0
  };
}

export function parseGblRankRampAnchor(raw: string | null | undefined): GblRankRampAnchor | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const obj = JSON.parse(raw) as Partial<GblRankRampAnchor>;
    if (!obj || typeof obj !== 'object') return null;
    const rank19: 20 | 25 = obj.rank19WinsTarget === 25 ? 25 : 20;
    const rank = Math.max(1, Math.min(20, Math.round(Number(obj.anchorRank) || 1)));
    const req = getRequirementForRank(rank, rank19);
    const maxProg = req ? req.target : 0;
    const prog = Math.max(0, Math.min(maxProg, Math.round(Number(obj.anchorProgress) || 0)));
    const setB = Math.max(0, Math.min(4, Math.round(Number(obj.anchorSetBattles) || 0)));
    const srcRaw = String(obj.anchorSource || 'SEASON_START').toUpperCase();
    const anchorSource: GblRankAnchorSource =
      srcRaw === 'OCR' || srcRaw === 'MANUAL' || srcRaw === 'ELO_UNLOCK'
        ? (srcRaw as GblRankAnchorSource)
        : 'SEASON_START';
    return {
      seasonId: String(obj.seasonId || 'season-curr'),
      seasonStartMs: Math.max(0, Math.round(Number(obj.seasonStartMs) || 0)),
      anchorRank: rank,
      anchorProgress: prog,
      anchorSetBattles: setB,
      anchorTimeMs: Math.max(0, Math.round(Number(obj.anchorTimeMs) || 0)),
      anchorSource,
      rank19WinsTarget: rank19,
      updatedAt: Math.max(0, Math.round(Number(obj.updatedAt) || 0))
    };
  } catch {
    return null;
  }
}

export function normalizeAnchorForSeason(
  anchor: GblRankRampAnchor | null | undefined,
  currentSeason: GblSeasonWindowSimple
): GblRankRampAnchor {
  const seasonStart = Math.max(0, Math.round(Number(currentSeason.startMs) || 0));
  const seasonId = (currentSeason.id || 'season-curr').trim() || 'season-curr';
  if (!anchor) {
    return createDefaultSeasonAnchor({ id: seasonId, startMs: seasonStart }, 20);
  }
  const sameId = anchor.seasonId === seasonId;
  const nearStart =
    anchor.seasonStartMs > 0 &&
    seasonStart > 0 &&
    Math.abs(anchor.seasonStartMs - seasonStart) <= 5 * 86400_000;
  if (!sameId && !nearStart) {
    // Auto-reset to Rank 1 when transitioning to a new GBL season
    return createDefaultSeasonAnchor({ id: seasonId, startMs: seasonStart }, 20);
  }
  const rank19: 20 | 25 = anchor.rank19WinsTarget === 25 ? 25 : 20;
  const rank = Math.max(1, Math.min(20, Math.round(anchor.anchorRank || 1)));
  const req = getRequirementForRank(rank, rank19);
  const prog = req ? Math.max(0, Math.min(req.target, Math.round(anchor.anchorProgress || 0))) : 0;
  return {
    seasonId,
    seasonStartMs: seasonStart,
    anchorRank: rank,
    anchorProgress: prog,
    anchorSetBattles: Math.max(0, Math.min(4, Math.round(anchor.anchorSetBattles || 0))),
    anchorTimeMs: Math.max(seasonStart, Math.round(anchor.anchorTimeMs || seasonStart)),
    anchorSource: anchor.anchorSource || 'SEASON_START',
    rank19WinsTarget: rank19,
    updatedAt: Math.max(0, Math.round(anchor.updatedAt || 0))
  };
}

export function computeGblRankRampStatus(params: {
  anchor: GblRankRampAnchor | null | undefined;
  seasonLogs: GblRankRampLogSample[];
  currentUserElo: number | null;
  currentSeason: GblSeasonWindowSimple;
}): GblRankRampStatus {
  const normAnchor = normalizeAnchorForSeason(params.anchor, params.currentSeason);
  const rank19WinsTarget = normAnchor.rank19WinsTarget;
  const allSteps = getGblRankRequirements(rank19WinsTarget);
  const hasVerifiedElo =
    params.currentUserElo !== null &&
    params.currentUserElo >= 300 &&
    params.currentUserElo <= 3800;

  if (hasVerifiedElo || normAnchor.anchorRank >= 20) {
    return {
      isRank20Unlocked: true,
      currentRank: 20,
      nextRank: null,
      requirement: null,
      progress: 0,
      target: 0,
      remaining: 0,
      setBattles: 0,
      targetMetAwaitingSetEnd: false,
      rank19WinsTarget,
      seasonId: normAnchor.seasonId,
      preBattleLine: '',
      idleChipText: '🎯 R20+',
      milestoneTag: 'ELO Unlocked',
      remainingMinWinsToR20: 0,
      remainingMinSetsToR20: 0,
      allSteps
    };
  }

  let rank = normAnchor.anchorRank;
  let progress = normAnchor.anchorProgress;
  let setBattles = normAnchor.anchorSetBattles;

  const replayMinTs = Math.max(normAnchor.seasonStartMs, normAnchor.anchorTimeMs);
  const replayMaxTs =
    typeof params.currentSeason.endMs === 'number' && params.currentSeason.endMs > 0
      ? params.currentSeason.endMs
      : Number.MAX_SAFE_INTEGER;

  const orderedLogs = [...params.seasonLogs]
    .filter((b) => b.timestampMs > replayMinTs && b.timestampMs <= replayMaxTs)
    .sort((a, b) => a.timestampMs - b.timestampMs);

  let prevSlot: number | null = null;
  let prevGroupKey: string | null = null;

  const completeSetAndMaybePromote = () => {
    if (rank < 20) {
      const req = allSteps[rank - 1];
      if (req && progress >= req.target) {
        rank += 1;
        progress = 0; // Strict GBL rule: excess wins in a promotion set never overflow
      }
    }
    setBattles = 0;
  };

  for (const b of orderedLogs) {
    if (rank >= 20) break;
    const slot =
      typeof b.gblSetSlotIndex === 'number' && b.gblSetSlotIndex >= 1 && b.gblSetSlotIndex <= 5
        ? b.gblSetSlotIndex
        : null;
    const grp =
      typeof b.gblSetGroupKey === 'string' && b.gblSetGroupKey.trim().length > 0
        ? b.gblSetGroupKey.trim()
        : null;

    if (
      setBattles > 0 &&
      ((slot !== null && prevSlot !== null && slot <= prevSlot) ||
        (grp !== null && prevGroupKey !== null && grp !== prevGroupKey))
    ) {
      completeSetAndMaybePromote();
      if (rank >= 20) break;
    }

    const req = allSteps[rank - 1];
    if (!req) break;

    setBattles += 1;
    const isWin = String(b.result || '').trim().toUpperCase() === 'WIN';
    if (req.kind === 'PLAY_BATTLES') {
      progress = Math.min(req.target, progress + 1);
    } else if (isWin) {
      progress += 1;
    }

    prevSlot = slot;
    prevGroupKey = grp;

    if (setBattles >= 5 || slot === 5) {
      completeSetAndMaybePromote();
    }
  }

  if (rank >= 20) {
    return {
      isRank20Unlocked: true,
      currentRank: 20,
      nextRank: null,
      requirement: null,
      progress: 0,
      target: 0,
      remaining: 0,
      setBattles: 0,
      targetMetAwaitingSetEnd: false,
      rank19WinsTarget,
      seasonId: normAnchor.seasonId,
      preBattleLine: '',
      idleChipText: '🎯 R20+',
      milestoneTag: 'ELO Unlocked',
      remainingMinWinsToR20: 0,
      remainingMinSetsToR20: 0,
      allSteps
    };
  }

  const activeReq = allSteps[rank - 1]!;
  const clampedProg = Math.max(0, Math.min(activeReq.target, progress));
  const remaining = Math.max(0, activeReq.target - clampedProg);
  const targetMetAwaitingSetEnd = remaining === 0 && setBattles > 0 && setBattles < 5;

  // Minimum wins & sets remaining to reach Rank 20
  let remWins = activeReq.kind === 'WIN_BATTLES' ? remaining : 0;
  let remSets = activeReq.kind === 'PLAY_BATTLES' ? 1 : Math.max(1, Math.ceil(remaining / 5));
  for (let r = rank + 1; r <= 19; r++) {
    const step = allSteps[r - 1];
    if (!step) continue;
    if (step.kind === 'WIN_BATTLES') {
      remWins += step.target;
      remSets += Math.ceil(step.target / 5);
    } else {
      remSets += 1;
    }
  }

  let preBattleLine: string;
  if (activeReq.kind === 'PLAY_BATTLES') {
    if (rank === 19) {
      preBattleLine = `🏅 R19 → R20 · Play ${clampedProg}/${activeReq.target} · Need ${remaining} (ELO next!)`;
    } else if (activeReq.milestoneBadge) {
      preBattleLine = `🏅 R${rank} → R${rank + 1} · Play ${clampedProg}/${activeReq.target} · Need ${remaining} (${activeReq.milestoneBadge})`;
    } else {
      preBattleLine = `🏅 R${rank} → R${rank + 1} · Play ${clampedProg}/${activeReq.target} · Need ${remaining} more`;
    }
  } else if (targetMetAwaitingSetEnd) {
    preBattleLine = `🏅 R${rank} → R${rank + 1} · ${activeReq.target}/${activeReq.target}W ✓ · Finish set (${setBattles}/5)`;
  } else {
    preBattleLine = `🏅 R${rank} → R${rank + 1} · ${clampedProg}/${activeReq.target} Wins · Need ${remaining}W`;
  }

  const idleChipText = targetMetAwaitingSetEnd
    ? `🏅 R${rank} · ✓ Set`
    : activeReq.kind === 'PLAY_BATTLES'
    ? `🏅 R${rank} · ${clampedProg}/${activeReq.target}`
    : `🏅 R${rank} · ${clampedProg}/${activeReq.target}W`;

  return {
    isRank20Unlocked: false,
    currentRank: rank,
    nextRank: rank + 1,
    requirement: activeReq,
    progress: clampedProg,
    target: activeReq.target,
    remaining,
    setBattles,
    targetMetAwaitingSetEnd,
    rank19WinsTarget,
    seasonId: normAnchor.seasonId,
    preBattleLine,
    idleChipText,
    milestoneTag: activeReq.milestoneBadge || '',
    remainingMinWinsToR20: remWins,
    remainingMinSetsToR20: remSets,
    allSteps
  };
}
