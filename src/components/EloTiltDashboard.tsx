import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGblWrappedSummary
} from '../data/creatorCardsAnalytics';
import {
  buildGblWrappedFilename,
  renderGblWrappedToPngBlob
} from '../data/creatorCardsPngExport';
import {
  type EloChartExportKind,
  buildEloExportFilename,
  copyPngBlobToClipboard,
  downloadPngBlob,
  formatEloExportScopeLabel,
  renderEloChartCardToPngBlob,
  sharePngBlob
} from '../data/eloChartPngExport';
import {
  type EloTrajectorySeries,
  type LeadFilterKey,
  type LeagueEloImpactRow,
  type LeagueFormatClassification,
  type RollingLuckSkillVerdict,
  type TeamAttributionRow,
  type TrajectoryPoint,
  buildLuckVsSkillSeries,
  computeEloTiltAnalyticsReport
} from '../data/eloTiltAnalytics';
import {
  type GblRankRampAnchor,
  computeGblRankRampStatus,
  createDefaultSeasonAnchor
} from '../data/gblRankRamp';
import type { TeamPreset } from '../data/pokemonDb';
import type { WebAppThemePalette, WebBattleLogEntry } from './AppThemeAndModels';
import { PokemonSprite } from './PokemonSprite';

export interface EloTiltDashboardProps {
  filteredLogs: WebBattleLogEntry[];
  allModeLogs: WebBattleLogEntry[];
  presets: TeamPreset[];
  currentUserElo: number | null;
  activeTheme: WebAppThemePalette;
  webMembershipTier: 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
  appCombatMode: 'gbl' | 'show6';
  logFilterTimeframe:
    | 'DAY'
    | 'YESTERDAY'
    | 'WEEK'
    | 'CURRENT_MONTH'
    | 'LAST_30_DAYS'
    | 'CURRENT_SEASON'
    | 'PREVIOUS_SEASON'
    | 'ALL';
  logFilterLeague?: string;
  currentSeasonName: string;
  previousSeasonName?: string;
  currentSeason?: { id: string; name: string; startMs: number; endMs: number };
  rankRampAnchor?: GblRankRampAnchor | null;
  onUpdateRankRampAnchor?: (next: GblRankRampAnchor) => void;
  onJumpToBattle: (battleId: string) => void;
  onJumpToSet: (setId: string) => void;
  onOpenMembershipModal: (reasonMsg?: string) => void;
}

type SortCol = 'games' | 'winPct' | 'avgBmfPct' | 'avgWaePct' | 'avgEq' | 'netEloDelta';

function getFormatColor(fmt: LeagueFormatClassification, isLight: boolean): string {
  return isLight ? fmt.colorLight : fmt.colorDark;
}

function renderSvgMarker(
  shape: LeagueFormatClassification['shape'],
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
  opacity: number = 1
) {
  if (shape === 'diamond') {
    const d = r * 1.25;
    return (
      <g opacity={opacity}>
        <circle cx={cx} cy={cy} r={d + 2.5} fill="none" stroke={fill} strokeOpacity={0.45} strokeWidth={1.3} />
        <polygon
          points={`${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  }
  if (shape === 'triangle') {
    const h = r * 1.3;
    const w = r * 1.2;
    return (
      <polygon
        points={`${cx},${cy - h} ${cx + w},${cy + h * 0.85} ${cx - w},${cy + h * 0.85}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
      />
    );
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={opacity}
    />
  );
}

export const EloTiltDashboard: React.FC<EloTiltDashboardProps> = ({
  filteredLogs,
  allModeLogs,
  presets,
  currentUserElo,
  activeTheme,
  webMembershipTier,
  appCombatMode,
  logFilterTimeframe,
  logFilterLeague,
  currentSeasonName,
  previousSeasonName,
  currentSeason,
  rankRampAnchor,
  onUpdateRankRampAnchor,
  onJumpToBattle,
  onJumpToSet,
  onOpenMembershipModal
}) => {
  const isLight = activeTheme.isLight;
  const latestFilteredTs = useMemo(
    () =>
      filteredLogs.reduce(
        (maxTs, b) => (typeof b.timestampMs === 'number' && b.timestampMs > maxTs ? b.timestampMs : maxTs),
        0
      ),
    [filteredLogs]
  );
  const isCurrentSeasonScope =
    logFilterTimeframe === 'DAY' ||
    logFilterTimeframe === 'YESTERDAY' ||
    logFilterTimeframe === 'WEEK' ||
    logFilterTimeframe === 'CURRENT_MONTH' ||
    logFilterTimeframe === 'LAST_30_DAYS' ||
    logFilterTimeframe === 'CURRENT_SEASON' ||
    (logFilterTimeframe === 'ALL' &&
      Boolean(currentSeason) &&
      latestFilteredTs >= (currentSeason?.startMs ?? 0) &&
      latestFilteredTs < (currentSeason?.endMs ?? 0));

  const [chartModeOverride, setChartModeOverride] = useState<'auto' | 'elo' | 'winrate'>('auto');
  const [showEstimatedTicks, setShowEstimatedTicks] = useState<boolean>(false);
  const [showPreR20BackProjection, setShowPreR20BackProjection] = useState<boolean>(false);
  const [highlightedFormatKey, setHighlightedFormatKey] = useState<string | null>(null);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

  const [luckWindow, setLuckWindow] = useState<'full' | 'last25'>('full');
  const [leadFilter, setLeadFilter] = useState<LeadFilterKey>('ALL');
  const [selectedLuckIdx, setSelectedLuckIdx] = useState<number | null>(null);

  const [showSmallSampleTeams, setShowSmallSampleTeams] = useState<boolean>(false);
  const [teamSortCol, setTeamSortCol] = useState<SortCol>('games');
  const [teamSortDesc, setTeamSortDesc] = useState<boolean>(true);
  const [selectedSetGradeIdx, setSelectedSetGradeIdx] = useState<number | null>(null);

  const trajSvgRef = useRef<SVGSVGElement | null>(null);
  const luckSvgRef = useRef<SVGSVGElement | null>(null);
  const leadSvgRef = useRef<SVGSVGElement | null>(null);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [wrappedModalOpen, setWrappedModalOpen] = useState<boolean>(false);
  const [wrappedFormat, setWrappedFormat] = useState<'9:16' | '4:5'>('9:16');
  const [wrappedPreviewUrl, setWrappedPreviewUrl] = useState<string | null>(null);
  const [wrappedBlob, setWrappedBlob] = useState<Blob | null>(null);
  const [wrappedBusy, setWrappedBusy] = useState<boolean>(false);

  const report = useMemo(
    () =>
      computeEloTiltAnalyticsReport({
        entries: filteredLogs,
        presets,
        currentUserElo,
        membershipTier: webMembershipTier,
        combatMode: appCombatMode,
        isCurrentSeasonScope,
        showEstimatedTicks,
        showPreR20BackProjection
      }),
    [
      filteredLogs,
      presets,
      currentUserElo,
      webMembershipTier,
      appCombatMode,
      isCurrentSeasonScope,
      showEstimatedTicks,
      showPreR20BackProjection
    ]
  );

  const {
    visibility,
    trajectory,
    luckVsSkillFull,
    luckVsSkillLast25,
    leadState,
    teamMatrix,
    fatigueAndTilt,
    setGradeSeries
  } = report;

  const filteredLuckSeries = useMemo(() => {
    if (leadFilter === 'ALL') {
      return luckWindow === 'last25' ? luckVsSkillLast25 : luckVsSkillFull;
    }
    return buildLuckVsSkillSeries(
      filteredLogs,
      presets,
      luckWindow,
      currentUserElo,
      isCurrentSeasonScope,
      leadFilter
    );
  }, [
    leadFilter,
    luckWindow,
    luckVsSkillLast25,
    luckVsSkillFull,
    filteredLogs,
    presets,
    currentUserElo,
    isCurrentSeasonScope
  ]);

  // Contrast-safe palette tokens derived from activeTheme (WCAG AA+ on dark & light themes)
  const surfaceBg = activeTheme.cardHex;
  const innerBg = activeTheme.cardAltHex;
  const borderCol = activeTheme.borderHex;
  const textPrimary = activeTheme.textPrimaryHex;
  const textSecondary = activeTheme.textSecondaryHex;
  const gridStroke = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(148, 163, 184, 0.16)';
  const subtlePillBg = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(15, 23, 42, 0.72)';
  const positiveHex = isLight ? '#047857' : '#34D399';
  const negativeHex = isLight ? '#BE123C' : '#FB7185';
  const warnHex = isLight ? '#B45309' : '#FBBF24';
  const infoHex = isLight ? '#0369A1' : '#38BDF8';

  const effectiveChartMode: 'elo' | 'winrate' =
    chartModeOverride === 'auto'
      ? trajectory.defaultChartMode
      : chartModeOverride === 'elo' && !trajectory.hasVerifiedElo
      ? 'winrate'
      : chartModeOverride;

  const isPastSeasonRequest =
    logFilterTimeframe === 'PREVIOUS_SEASON' || logFilterTimeframe === 'ALL';

  const resolvedSeasonWindow = useMemo(
    () =>
      currentSeason || {
        id: 'season-curr',
        name: currentSeasonName || 'Current Season',
        startMs: 0
      },
    [currentSeason, currentSeasonName]
  );

  const rankRampStatus = useMemo(
    () =>
      computeGblRankRampStatus({
        anchor: rankRampAnchor ?? null,
        seasonLogs: allModeLogs,
        currentUserElo,
        currentSeason: resolvedSeasonWindow
      }),
    [rankRampAnchor, allModeLogs, currentUserElo, resolvedSeasonWindow]
  );

  const commitManualRankAnchor = (
    nextRank: number,
    nextProg: number,
    nextSetBattles: number,
    nextR19Target: 20 | 25
  ) => {
    if (!onUpdateRankRampAnchor) return;
    const nowMs = Date.now();
    const clampedR = Math.max(1, Math.min(19, Math.round(nextRank)));
    const nextAnchor: GblRankRampAnchor = {
      ...createDefaultSeasonAnchor(resolvedSeasonWindow, nextR19Target),
      anchorRank: clampedR,
      anchorProgress: Math.max(0, Math.round(nextProg)),
      anchorSetBattles: Math.max(0, Math.min(4, Math.round(nextSetBattles))),
      anchorTimeMs: nowMs,
      anchorSource: 'MANUAL',
      rank19WinsTarget: nextR19Target,
      updatedAt: nowMs
    };
    onUpdateRankRampAnchor(nextAnchor);
  };

  const renderRankRampCard = () => {
    if (appCombatMode !== 'gbl' || rankRampStatus.isRank20Unlocked) return null;
    const pct =
      rankRampStatus.target > 0
        ? Math.min(100, Math.max(0, Math.round((rankRampStatus.progress / rankRampStatus.target) * 100)))
        : 0;
    return (
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: infoHex }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
                🏅 GBL Rank 1–20 Season Ramp
              </h3>
              <span
                className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold font-mono border"
                style={{ backgroundColor: subtlePillBg, borderColor: infoHex, color: infoHex }}
              >
                Rank {rankRampStatus.currentRank} → Rank {rankRampStatus.nextRank}
              </span>
              {rankRampStatus.milestoneTag && (
                <span
                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold border"
                  style={{ backgroundColor: subtlePillBg, borderColor: warnHex, color: warnHex }}
                >
                  🎁 {rankRampStatus.milestoneTag}
                </span>
              )}
            </div>
            <p className="text-xs font-bold mt-1" style={{ color: textPrimary }}>
              {rankRampStatus.preBattleLine}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: textSecondary }}>
              {resolvedSeasonWindow.name || currentSeasonName} · Active Set {rankRampStatus.setBattles}/5 · Min remaining to R20:{' '}
              <strong>{rankRampStatus.remainingMinWinsToR20}W</strong> across ≥{' '}
              <strong>{rankRampStatus.remainingMinSetsToR20} sets</strong> (strict set promotion, no win overflow)
            </p>
          </div>

          {onUpdateRankRampAnchor && (
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              <button
                type="button"
                disabled={rankRampStatus.currentRank <= 1}
                onClick={() =>
                  commitManualRankAnchor(
                    rankRampStatus.currentRank - 1,
                    0,
                    0,
                    rankRampStatus.rank19WinsTarget
                  )
                }
                className="px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
              >
                R -
              </button>
              <button
                type="button"
                disabled={rankRampStatus.currentRank >= 19}
                onClick={() =>
                  commitManualRankAnchor(
                    rankRampStatus.currentRank + 1,
                    0,
                    0,
                    rankRampStatus.rank19WinsTarget
                  )
                }
                className="px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
              >
                R +
              </button>
              <button
                type="button"
                disabled={rankRampStatus.progress <= 0}
                onClick={() =>
                  commitManualRankAnchor(
                    rankRampStatus.currentRank,
                    rankRampStatus.progress - 1,
                    rankRampStatus.setBattles,
                    rankRampStatus.rank19WinsTarget
                  )
                }
                className="px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
              >
                Prog -
              </button>
              <button
                type="button"
                disabled={rankRampStatus.progress >= rankRampStatus.target}
                onClick={() =>
                  commitManualRankAnchor(
                    rankRampStatus.currentRank,
                    rankRampStatus.progress + 1,
                    rankRampStatus.setBattles,
                    rankRampStatus.rank19WinsTarget
                  )
                }
                className="px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
              >
                Prog +
              </button>
              <button
                type="button"
                onClick={() =>
                  commitManualRankAnchor(
                    rankRampStatus.currentRank,
                    rankRampStatus.progress,
                    rankRampStatus.setBattles,
                    rankRampStatus.rank19WinsTarget === 25 ? 20 : 25
                  )
                }
                className="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer"
                style={{
                  backgroundColor: rankRampStatus.rank19WinsTarget === 25 ? warnHex : innerBg,
                  borderColor: rankRampStatus.rank19WinsTarget === 25 ? warnHex : borderCol,
                  color: rankRampStatus.rank19WinsTarget === 25 ? activeTheme.ctaSecondaryTextHex : textSecondary
                }}
                title="Toggle Rank 18→19 win requirement (20W Standard vs 25W Special Season)"
              >
                R19 Req: {rankRampStatus.rank19WinsTarget}W
              </button>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div
          className="h-2.5 rounded-full overflow-hidden border"
          style={{ backgroundColor: innerBg, borderColor: borderCol }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              backgroundColor: rankRampStatus.targetMetAwaitingSetEnd ? positiveHex : infoHex
            }}
          />
        </div>

        {/* Full 19-Step Rank 1–20 Requirements Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-1.5">
          {rankRampStatus.allSteps.map((st) => {
            const isDone = st.fromRank < rankRampStatus.currentRank;
            const isCur = st.fromRank === rankRampStatus.currentRank;
            const reqTxt =
              st.kind === 'PLAY_BATTLES'
                ? `${st.target} Battles`
                : `${st.target} Win${st.target === 1 ? '' : 's'}`;
            return (
              <div
                key={`step-${st.fromRank}`}
                className="px-2 py-1.5 rounded-xl border text-[10.5px] leading-tight"
                style={{
                  backgroundColor: isCur ? subtlePillBg : innerBg,
                  borderColor: isCur ? infoHex : isDone ? positiveHex : borderCol,
                  opacity: isDone ? 0.8 : 1
                }}
              >
                <div className="font-extrabold flex items-center justify-between gap-1" style={{ color: isCur ? infoHex : isDone ? positiveHex : textPrimary }}>
                  <span>
                    {isDone ? '✓ ' : isCur ? '▶ ' : ''}R{st.fromRank}→{st.toRank}
                  </span>
                  <span className="font-mono">{reqTxt}</span>
                </div>
                {st.milestoneBadge && (
                  <div className="text-[9.5px] font-semibold mt-0.5" style={{ color: warnHex }}>
                    🎁 {st.milestoneBadge}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const exportWins = useMemo(
    () => filteredLogs.filter((e) => e.result === 'WIN').length,
    [filteredLogs]
  );
  const exportLosses = Math.max(0, filteredLogs.length - exportWins);
  const exportScopeLabel = formatEloExportScopeLabel(
    logFilterTimeframe,
    currentSeasonName,
    logFilterLeague,
    previousSeasonName
  );

  const showTimedExportNotice = (ok: boolean, text: string) => {
    setExportNotice({ ok, text });
    window.setTimeout(() => {
      setExportNotice((cur) => (cur?.text === text ? null : cur));
    }, 3600);
  };

  const wrappedSummary = useMemo(
    () =>
      buildGblWrappedSummary(
        filteredLogs,
        allModeLogs,
        presets,
        report,
        rankRampStatus,
        exportScopeLabel,
        logFilterTimeframe === 'PREVIOUS_SEASON'
          ? previousSeasonName || 'Previous Seasons'
          : currentSeasonName || 'GBL Season'
      ),
    [
      filteredLogs,
      allModeLogs,
      presets,
      report,
      rankRampStatus,
      exportScopeLabel,
      logFilterTimeframe,
      previousSeasonName,
      currentSeasonName
    ]
  );

  useEffect(() => {
    if (!wrappedModalOpen) return;
    let cancelled = false;
    setWrappedBusy(true);
    renderGblWrappedToPngBlob(wrappedSummary, wrappedFormat, activeTheme)
      .then((blob) => {
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        setWrappedBlob(blob);
        setWrappedPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          showTimedExportNotice(
            false,
            `❌ Wrapped render failed: ${err instanceof Error ? err.message : 'Unknown error'}`
          );
        }
      })
      .finally(() => {
        if (!cancelled) setWrappedBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wrappedModalOpen, wrappedFormat, wrappedSummary, activeTheme]);

  useEffect(() => {
    return () => {
      if (wrappedPreviewUrl) URL.revokeObjectURL(wrappedPreviewUrl);
    };
  }, [wrappedPreviewUrl]);

  const handleOpenGblWrapped = () => {
    if (!visibility.canViewPastSeasons && isPastSeasonRequest) {
      onOpenMembershipModal(
        '🏆 Past-Season & All-Time GBL Wrapped cards require Lifetime Supporter ($2 one-time) or higher. Current Season Wrapped is 100% Free!'
      );
      return;
    }
    setWrappedModalOpen(true);
  };

  const handleWrappedAction = async (action: 'download' | 'copy' | 'share') => {
    setWrappedBusy(true);
    try {
      const blob =
        wrappedBlob || (await renderGblWrappedToPngBlob(wrappedSummary, wrappedFormat, activeTheme));
      const filename = buildGblWrappedFilename(exportScopeLabel, wrappedFormat);
      if (action === 'download') {
        downloadPngBlob(blob, filename);
        showTimedExportNotice(true, `📥 Saved ${filename}`);
      } else if (action === 'copy') {
        const res = await copyPngBlobToClipboard(blob);
        showTimedExportNotice(res.ok, res.message);
      } else {
        const res = await sharePngBlob(
          blob,
          filename,
          `SilphScope PvP — ${wrappedSummary.seasonTitle} GBL Wrapped (${wrappedFormat})`,
          `${wrappedSummary.scopeLabel} · ${wrappedSummary.wins}W-${wrappedSummary.losses}L`
        );
        showTimedExportNotice(res.ok, res.message);
      }
    } catch (err) {
      showTimedExportNotice(
        false,
        `❌ Wrapped export failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setWrappedBusy(false);
    }
  };

  if (filteredLogs.length === 0) {
    return (
      <div className="space-y-5">
        {renderRankRampCard()}
        <div
          className="rounded-2xl border p-6 text-center space-y-2 shadow-xl"
          style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary }}
        >
          <div className="text-base font-extrabold">📈 No Battles in Selected Filter</div>
          <p className="text-xs max-w-xl mx-auto" style={{ color: textSecondary }}>
            Switch the League, Team, or Season Timeframe filter above — or log battles with the floating
            overlay — to generate your ELO Trajectory, BMF Luck vs. WAE Skill curves, and Tilt diagnostics.
          </p>
        </div>
      </div>
    );
  }

  // Resolve active trajectory values & Y-bounds
  const trajPoints = trajectory.points;
  const resolvePointYVal = (pt: TrajectoryPoint): number | null => {
    if (effectiveChartMode === 'winrate') {
      return pt.cumWinPct;
    }
    if (pt.verifiedElo !== null) return pt.verifiedElo;
    if (pt.estimateKind === 'BRIDGE' || pt.estimateKind === 'LIVE_TAIL') {
      return showEstimatedTicks ? pt.estimatedElo : null;
    }
    if (pt.estimateKind === 'PRE_R20_BACKPROJ') {
      return showPreR20BackProjection ? pt.estimatedElo : null;
    }
    return null;
  };

  const plottedYValues = trajPoints
    .map(resolvePointYVal)
    .filter((v): v is number => v !== null);
  const rawMinY =
    effectiveChartMode === 'winrate'
      ? Math.max(0, Math.min(40, ...(plottedYValues.length ? plottedYValues : [0])) - 5)
      : Math.min(...(plottedYValues.length ? plottedYValues : [1500])) - 45;
  const rawMaxY =
    effectiveChartMode === 'winrate'
      ? Math.min(100, Math.max(60, ...(plottedYValues.length ? plottedYValues : [100])) + 5)
      : Math.max(...(plottedYValues.length ? plottedYValues : [2000])) + 45;
  const yMin = effectiveChartMode === 'winrate' ? Math.floor(rawMinY / 5) * 5 : Math.floor(rawMinY / 50) * 50;
  const yMax =
    effectiveChartMode === 'winrate'
      ? Math.ceil(rawMaxY / 5) * 5
      : Math.max(yMin + 100, Math.ceil(rawMaxY / 50) * 50);

  const svgW = 840;
  const svgH = 290;
  const padL = 54;
  const padR = 22;
  const padT = 28;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxXIdx = Math.max(1, trajPoints.length - 1);
  const toX = (idx: number) =>
    trajPoints.length <= 1 ? padL + plotW / 2 : padL + (idx / maxXIdx) * plotW;
  const toY = (val: number) => {
    const ratio = (val - yMin) / Math.max(1, yMax - yMin);
    return padT + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const defaultInspectIdx = (() => {
    for (let i = trajPoints.length - 1; i >= 0; i--) {
      if (resolvePointYVal(trajPoints[i]) !== null) return i;
    }
    return trajPoints.length - 1;
  })();
  const activeInspectIdx =
    selectedPointIdx !== null && selectedPointIdx >= 0 && selectedPointIdx < trajPoints.length
      ? selectedPointIdx
      : defaultInspectIdx;
  const inspectedPt = trajPoints[activeInspectIdx];

  const rankThresholds: Array<{ elo: number; label: string }> = [
    { elo: 2000, label: 'Ace 2000' },
    { elo: 2500, label: 'Vet 2500' },
    { elo: 2750, label: 'Exp 2750' },
    { elo: 3000, label: 'Leg 3000' }
  ];

  // Build plotted segments (consecutive points that both have a Y value)
  const plottedNodes = trajPoints
    .map((pt) => ({ pt, yVal: resolvePointYVal(pt) }))
    .filter((x): x is { pt: TrajectoryPoint; yVal: number } => x.yVal !== null);

  // Rolling 10-battle winrate polyline when in winrate mode
  const rollingNodes =
    effectiveChartMode === 'winrate'
      ? trajPoints.filter((pt) => !pt.isStartBaseline && pt.rolling10WinPct !== null)
      : [];

  // Luck vs Skill SVG coordinates
  const activeLuckSeries = filteredLuckSeries;
  const luckPts = activeLuckSeries.points;
  const luckVals = luckPts.flatMap((p) => [p.cumActualNet, p.cumLuckNet, p.cumSkillWae]);
  const luckMin = Math.min(-1, ...(luckVals.length ? luckVals : [-1])) - 0.5;
  const luckMax = Math.max(1, ...(luckVals.length ? luckVals : [1])) + 0.5;
  const luckSvgH = 236;
  const luckPadT = 20;
  const luckPadB = 30;
  const luckPlotH = luckSvgH - luckPadT - luckPadB;
  const toLuckX = (idx: number) =>
    luckPts.length <= 1 ? padL + plotW / 2 : padL + (idx / Math.max(1, luckPts.length - 1)) * plotW;
  const toLuckY = (v: number) =>
    luckPadT + luckPlotH - ((v - luckMin) / Math.max(0.5, luckMax - luckMin)) * luckPlotH;
  const activeLuckInspectIdx =
    selectedLuckIdx !== null && selectedLuckIdx >= 0 && selectedLuckIdx < luckPts.length
      ? selectedLuckIdx
      : luckPts.length - 1;
  const inspectedLuckPt = luckPts[activeLuckInspectIdx] || null;

  const verdictStyle = (v: RollingLuckSkillVerdict) => {
    if (v.kind === 'UNLUCKY_STRONG_PLAY' || v.kind === 'SKILL_SURGE') {
      return { border: positiveHex, bg: isLight ? 'rgba(5,150,105,0.08)' : 'rgba(16,185,129,0.12)', text: positiveHex };
    }
    if (v.kind === 'LUCKY_SLOPPY_PLAY' || v.kind === 'EXECUTION_DIP') {
      return { border: warnHex, bg: isLight ? 'rgba(180,83,9,0.08)' : 'rgba(245,158,11,0.12)', text: warnHex };
    }
    return { border: infoHex, bg: isLight ? 'rgba(3,105,161,0.08)' : 'rgba(56,189,248,0.10)', text: infoHex };
  };
  const vStyle = verdictStyle(activeLuckSeries.rolling25Verdict);

  const visibleTeams = useMemo(() => {
    const base = showSmallSampleTeams
      ? teamMatrix
      : teamMatrix.filter((t) => t.games >= 5);
    const list = base.length > 0 || showSmallSampleTeams ? base : teamMatrix;
    return [...list].sort((a, b) => {
      const getNum = (r: TeamAttributionRow): number => {
        if (teamSortCol === 'games') return r.games;
        if (teamSortCol === 'winPct') return r.winPct;
        if (teamSortCol === 'avgBmfPct') return r.avgBmfPct ?? -999;
        if (teamSortCol === 'avgWaePct') return r.avgWaePct ?? -999;
        if (teamSortCol === 'avgEq') return r.avgEq ?? -999;
        return r.netEloDelta ?? -9999;
      };
      const diff = getNum(a) - getNum(b);
      return teamSortDesc ? -diff : diff;
    });
  }, [teamMatrix, showSmallSampleTeams, teamSortCol, teamSortDesc]);

  const toggleSort = (col: SortCol) => {
    if (teamSortCol === col) setTeamSortDesc((d) => !d);
    else {
      setTeamSortCol(col);
      setTeamSortDesc(true);
    }
  };

  const handleExportPng = async (
    kind: EloChartExportKind,
    action: 'download' | 'copy' | 'share'
  ) => {
    const busyKey = `${kind}:${action}`;
    setExportBusy(busyKey);
    try {
      const blob = await renderEloChartCardToPngBlob({
        kind,
        activeTheme,
        scopeLabel: exportScopeLabel,
        wins: exportWins,
        losses: exportLosses,
        chartMode: effectiveChartMode,
        trajectory,
        luckSeries: activeLuckSeries.points.length > 0 ? activeLuckSeries : null,
        luckWindowLabel: `${luckWindow === 'last25' ? 'Last 25 Battles' : 'Full Filtered Scope'}${
          leadFilter !== 'ALL' ? ` (${leadFilter})` : ''
        }`,
        leadState,
        trajSvgEl: trajSvgRef.current,
        luckSvgEl: luckSvgRef.current,
        leadSvgEl: leadSvgRef.current
      });
      const filename = buildEloExportFilename(kind, exportScopeLabel);
      if (action === 'download') {
        downloadPngBlob(blob, filename);
        showTimedExportNotice(true, `📥 Saved ${filename}`);
      } else if (action === 'copy') {
        const res = await copyPngBlobToClipboard(blob);
        showTimedExportNotice(res.ok, res.message);
      } else {
        const title =
          kind === 'trajectory'
            ? 'SilphScope PvP — Season ELO Trajectory'
            : kind === 'luck_vs_skill'
            ? 'SilphScope PvP — BMF v2 Luck vs. WAE Skill'
            : kind === 'lead_state'
            ? 'SilphScope PvP — 3-Zone Lead-State Performance'
            : 'SilphScope PvP — Season ELO & Skill Snapshot';
        const res = await sharePngBlob(
          blob,
          filename,
          title,
          `${exportScopeLabel} · ${exportWins}W-${exportLosses}L`
        );
        showTimedExportNotice(res.ok, res.message);
      }
    } catch (err) {
      showTimedExportNotice(
        false,
        `❌ PNG export failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setExportBusy(null);
    }
  };

  const renderExportButtons = (kind: EloChartExportKind, compactLabel?: string) => (
    <div className="inline-flex items-center gap-1 flex-wrap">
      {compactLabel && (
        <span className="text-[10.5px] font-extrabold mr-1" style={{ color: textSecondary }}>
          {compactLabel}
        </span>
      )}
      <button
        type="button"
        disabled={exportBusy !== null}
        onClick={() => void handleExportPng(kind, 'share')}
        className="px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: innerBg, borderColor: borderCol, color: infoHex }}
        title="Share PNG image"
      >
        {exportBusy === `${kind}:share` ? '⏳' : '📤'} Share
      </button>
      <button
        type="button"
        disabled={exportBusy !== null}
        onClick={() => void handleExportPng(kind, 'download')}
        className="px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
        title="Download high-DPI PNG"
      >
        {exportBusy === `${kind}:download` ? '⏳' : '📥'} PNG
      </button>
      <button
        type="button"
        disabled={exportBusy !== null}
        onClick={() => void handleExportPng(kind, 'copy')}
        className="px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
        title="Copy PNG image to clipboard"
      >
        {exportBusy === `${kind}:copy` ? '⏳' : '📋'} Copy
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      {renderRankRampCard()}

      {/* Combined 2-in-1 Season Snapshot Export Bar (Free for All Tiers) */}
      <div
        className="rounded-2xl border px-4 py-2.5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="text-xs font-bold flex items-center gap-2 flex-wrap" style={{ color: textPrimary }}>
          <span>📸 Season Snapshot PNG</span>
          <span className="text-[11px] font-normal" style={{ color: textSecondary }}>
            {exportScopeLabel} · {exportWins}W–{exportLosses}L (2× Retina card)
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenGblWrapped}
            className="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition cursor-pointer"
            style={{
              backgroundColor: isLight ? 'rgba(217,119,6,0.12)' : 'rgba(245,158,11,0.16)',
              borderColor: warnHex,
              color: warnHex
            }}
            title={
              !visibility.canViewPastSeasons && isPastSeasonRequest
                ? 'Past-Season & All-Time GBL Wrapped requires Lifetime Supporter ($2)'
                : 'Generate 9:16 Story/Shorts or 4:5 Feed End-of-Season GBL Wrapped PNG (Free for Current Season)'
            }
          >
            {!visibility.canViewPastSeasons && isPastSeasonRequest ? '🔒 🏆 GBL Wrapped' : '🏆 GBL Wrapped'}
          </button>
          {renderExportButtons('season_snapshot')}
        </div>
      </div>

      {exportNotice && (
        <div
          className="rounded-xl border px-3.5 py-2 text-xs font-semibold"
          style={{
            backgroundColor: innerBg,
            borderColor: exportNotice.ok ? positiveHex : warnHex,
            color: exportNotice.ok ? positiveHex : warnHex
          }}
        >
          {exportNotice.text}
        </div>
      )}
      {/* Free-Tier Past-Season Window Notice */}
      {!visibility.canViewPastSeasons && isPastSeasonRequest && (
        <div
          className="rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ backgroundColor: innerBg, borderColor: warnHex }}
        >
          <div className="text-xs" style={{ color: textPrimary }}>
            <strong>🔒 Free Season Window:</strong> Free tier covers <strong>{currentSeasonName}</strong> (+14d
            grace). Unlock <strong>Past Seasons &amp; All-Time History</strong> + Team Attribution Matrix with
            Lifetime Supporter ($2 one-time).
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenMembershipModal(
                '🏅 Unlock Past Season ELO History & Team Attribution Matrix permanently in Lifetime Supporter ($2 one-time)!'
              )
            }
            className="px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer"
            style={{ backgroundColor: activeTheme.accentSecondaryHex, color: activeTheme.ctaSecondaryTextHex }}
          >
            🏅 Unlock Supporter ($2)
          </button>
        </div>
      )}

      {/* ===================================================================
          CARD 1: ANNOTATED SEASON ELO / WIN% TRAJECTORY (2-AXIS ENCODING)
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
                📈 {effectiveChartMode === 'elo' ? 'Season ELO Trajectory' : 'Filtered Win% Trajectory'}
              </h3>
              {!trajectory.hasVerifiedElo && (
                <span
                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold border"
                  style={{ backgroundColor: subtlePillBg, borderColor: borderCol, color: infoHex }}
                >
                  Unranked (&lt; R20) — Win% until ELO Reveal
                </span>
              )}
              {trajectory.netSeasonEloDelta !== null && effectiveChartMode === 'elo' && (
                <span
                  className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold font-mono border"
                  style={{
                    backgroundColor: subtlePillBg,
                    borderColor: trajectory.netSeasonEloDelta >= 0 ? positiveHex : negativeHex,
                    color: trajectory.netSeasonEloDelta >= 0 ? positiveHex : negativeHex
                  }}
                >
                  {trajectory.netSeasonEloDelta >= 0 ? `+${trajectory.netSeasonEloDelta}` : trajectory.netSeasonEloDelta} ELO
                  {trajectory.peakVerifiedElo ? ` · Peak ${trajectory.peakVerifiedElo}` : ''}
                </span>
              )}
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: textSecondary }}>
              Color = Base League Tier (GL Blue · UL Gold · ML Purple · Little Green) · Shape ={' '}
              <strong>● Open</strong> · <strong>◆ Mega</strong> · <strong>▲ Limited Cup</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {trajectory.hasVerifiedElo && (
              <div
                className="inline-flex rounded-xl p-0.5 border text-[11px] font-bold"
                style={{ backgroundColor: innerBg, borderColor: borderCol }}
              >
                <button
                  type="button"
                  onClick={() => setChartModeOverride('elo')}
                  className="px-2.5 py-1 rounded-lg transition cursor-pointer"
                  style={
                    effectiveChartMode === 'elo'
                      ? { backgroundColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }
                      : { color: textSecondary }
                  }
                >
                  🎯 ELO
                </button>
                <button
                  type="button"
                  onClick={() => setChartModeOverride('winrate')}
                  className="px-2.5 py-1 rounded-lg transition cursor-pointer"
                  style={
                    effectiveChartMode === 'winrate'
                      ? { backgroundColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }
                      : { color: textSecondary }
                  }
                >
                  📊 Win%
                </button>
              </div>
            )}

            {trajectory.hasVerifiedElo && effectiveChartMode === 'elo' && (
              <label
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer select-none"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
                title="Plot endpoint-constrained estimated intermediate battles (~±5–12 ELO, exact at verified set anchors)"
              >
                <input
                  type="checkbox"
                  checked={showEstimatedTicks}
                  onChange={(e) => setShowEstimatedTicks(e.target.checked)}
                  className="accent-sky-400"
                />
                <span>Est. Battle Ticks</span>
              </label>
            )}

            {trajectory.hasPreR20UnrankedSegment && effectiveChartMode === 'elo' && (
              <label
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer select-none"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
                title="Dashed backward estimate from your Rank 20 reveal (~±40–160 ELO)"
              >
                <input
                  type="checkbox"
                  checked={showPreR20BackProjection}
                  onChange={(e) => setShowPreR20BackProjection(e.target.checked)}
                  className="accent-amber-400"
                />
                <span>Back-Project Pre-R20</span>
              </label>
            )}

            {renderExportButtons('trajectory')}
          </div>
        </div>

        {/* SVG Trajectory Plot */}
        <div
          className="rounded-xl border p-2 overflow-hidden"
          style={{ backgroundColor: innerBg, borderColor: borderCol }}
        >
          <svg
            ref={trajSvgRef}
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Season ELO and Win Rate Trajectory"
          >
            {/* 1. Background League Rotation Bands (only when >1 distinct format) */}
            {trajectory.distinctFormatCount > 1 &&
              trajectory.rotationBands.map((band, bIdx) => {
                const x1 = toX(Math.max(0, band.startPointIndex - 0.35));
                const x2 = toX(Math.min(maxXIdx, band.endPointIndex + 0.35));
                const bw = Math.max(6, x2 - x1);
                const col = getFormatColor(band.format, isLight);
                const isDimmed =
                  highlightedFormatKey !== null && highlightedFormatKey !== band.format.formatKey;
                return (
                  <g key={`band-${bIdx}-${band.format.formatKey}`}>
                    <rect
                      x={x1}
                      y={padT}
                      width={bw}
                      height={plotH}
                      fill={col}
                      fillOpacity={isDimmed ? 0.025 : isLight ? 0.08 : 0.09}
                    />
                    {bw >= 44 && (
                      <text
                        x={x1 + bw / 2}
                        y={padT - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={col}
                        opacity={isDimmed ? 0.35 : 0.95}
                      >
                        {band.format.symbol} {band.format.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* 2. Horizontal Gridlines & Rank Threshold / 50% Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = Math.round(yMin + t * (yMax - yMin));
              const y = toY(val);
              return (
                <g key={`grid-${t}`}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke={gridStroke} strokeWidth={1} />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="monospace"
                    fill={textSecondary}
                  >
                    {effectiveChartMode === 'winrate' ? `${val}%` : val}
                  </text>
                </g>
              );
            })}

            {effectiveChartMode === 'elo' ? (
              rankThresholds
                .filter((rt) => rt.elo >= yMin && rt.elo <= yMax)
                .map((rt) => {
                  const y = toY(rt.elo);
                  return (
                    <g key={`rank-${rt.elo}`}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke={warnHex}
                        strokeOpacity={0.55}
                        strokeWidth={1.2}
                        strokeDasharray="5 4"
                      />
                      <text
                        x={svgW - padR - 4}
                        y={y - 4}
                        textAnchor="end"
                        fontSize="9.5"
                        fontWeight="700"
                        fill={warnHex}
                      >
                        {rt.label}
                      </text>
                    </g>
                  );
                })
            ) : (
              50 >= yMin &&
              50 <= yMax && (
                <line
                  x1={padL}
                  y1={toY(50)}
                  x2={svgW - padR}
                  y2={toY(50)}
                  stroke={warnHex}
                  strokeOpacity={0.55}
                  strokeWidth={1.2}
                  strokeDasharray="5 4"
                />
              )
            )}

            {/* 3. Team & League Change Vertical Markers */}
            {trajectory.changeMarkers.map((cm, idx) => {
              const x = toX(cm.pointIndex);
              const col = cm.kind === 'TEAM' ? textSecondary : getFormatColor(cm.format, isLight);
              return (
                <g key={`chg-${idx}-${cm.pointIndex}`}>
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={padT + plotH}
                    stroke={col}
                    strokeOpacity={0.45}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  {trajectory.changeMarkers.length <= 10 && (
                    <text
                      x={x + 3}
                      y={padT + plotH - 6}
                      fontSize="8.5"
                      fontWeight="700"
                      fill={col}
                      opacity={0.85}
                    >
                      {cm.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 4. Rolling 10-Battle Winrate Overlay (in Win% mode) */}
            {effectiveChartMode === 'winrate' && rollingNodes.length >= 2 && (
              <polyline
                fill="none"
                stroke={activeTheme.accentSecondaryHex}
                strokeWidth={1.8}
                strokeDasharray="5 3"
                strokeOpacity={0.85}
                points={rollingNodes
                  .map((pt) => `${toX(pt.pointIndex).toFixed(1)},${toY(pt.rolling10WinPct!).toFixed(1)}`)
                  .join(' ')}
              />
            )}

            {/* 5. Color-Coded Line Segments */}
            {plottedNodes.map((node, idx) => {
              if (idx === 0) return null;
              const prev = plottedNodes[idx - 1];
              const isEstSeg =
                effectiveChartMode === 'elo' &&
                (node.pt.estimateKind !== 'NONE' || prev.pt.estimateKind !== 'NONE');
              const segCol = getFormatColor(node.pt.format, isLight);
              const isDimmed =
                highlightedFormatKey !== null &&
                highlightedFormatKey !== node.pt.format.formatKey &&
                highlightedFormatKey !== prev.pt.format.formatKey;
              return (
                <line
                  key={`seg-${prev.pt.pointIndex}-${node.pt.pointIndex}`}
                  x1={toX(prev.pt.pointIndex)}
                  y1={toY(prev.yVal)}
                  x2={toX(node.pt.pointIndex)}
                  y2={toY(node.yVal)}
                  stroke={segCol}
                  strokeWidth={isEstSeg ? 1.8 : 2.6}
                  strokeDasharray={isEstSeg ? '5 4' : undefined}
                  strokeOpacity={isDimmed ? 0.2 : isEstSeg ? 0.72 : 0.95}
                  strokeLinecap="round"
                />
              );
            })}

            {/* 6. Active Selection Crosshair */}
            {inspectedPt && resolvePointYVal(inspectedPt) !== null && (
              <line
                data-export-strip="true"
                x1={toX(inspectedPt.pointIndex)}
                y1={padT}
                x2={toX(inspectedPt.pointIndex)}
                y2={padT + plotH}
                stroke={textPrimary}
                strokeOpacity={0.35}
                strokeWidth={1.2}
              />
            )}

            {/* 7. 2-Axis Markers + Wide Tap Hit Targets */}
            {plottedNodes.map(({ pt, yVal }) => {
              const cx = toX(pt.pointIndex);
              const cy = toY(yVal);
              const isEst = effectiveChartMode === 'elo' && pt.estimateKind !== 'NONE';
              const isSelected = pt.pointIndex === activeInspectIdx;
              const col = getFormatColor(pt.format, isLight);
              const isDimmed =
                highlightedFormatKey !== null && highlightedFormatKey !== pt.format.formatKey;
              const r = isSelected ? 6 : isEst ? 3 : 4.5;
              return (
                <g
                  key={`pt-${pt.pointIndex}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setSelectedPointIdx(pt.pointIndex)}
                  onClick={() => setSelectedPointIdx(pt.pointIndex)}
                >
                  {renderSvgMarker(
                    pt.format.shape,
                    cx,
                    cy,
                    r,
                    isEst ? innerBg : col,
                    isSelected ? textPrimary : isEst ? col : innerBg,
                    isSelected ? 2 : 1.4,
                    isDimmed ? 0.22 : 1
                  )}
                  <circle cx={cx} cy={cy} r={12} fill="transparent" />
                </g>
              );
            })}

            {/* X-axis endpoints */}
            {trajPoints.length > 0 && (
              <>
                <text x={padL} y={svgH - 8} fontSize="10" fill={textSecondary} textAnchor="start">
                  {new Date(trajPoints[0].timestampMs).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </text>
                <text x={svgW - padR} y={svgH - 8} fontSize="10" fill={textSecondary} textAnchor="end">
                  {new Date(trajPoints[trajPoints.length - 1].timestampMs).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric'
                  })}{' '}
                  ({filteredLogs.length} battles)
                </text>
              </>
            )}
          </svg>
        </div>

        {/* League ELO Impact Strip (Clickable Highlight Pills) */}
        {trajectory.leagueImpacts.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: textSecondary }}>
              League Impact:
            </span>
            {trajectory.leagueImpacts.map((row: LeagueEloImpactRow) => {
              const col = getFormatColor(row.format, isLight);
              const active = highlightedFormatKey === row.format.formatKey;
              const eloTxt =
                row.netEloDelta !== null
                  ? ` ${row.netEloDelta >= 0 ? `+${row.netEloDelta}` : row.netEloDelta} ELO`
                  : '';
              return (
                <button
                  key={row.format.formatKey}
                  type="button"
                  onClick={() =>
                    setHighlightedFormatKey((prev) =>
                      prev === row.format.formatKey ? null : row.format.formatKey
                    )
                  }
                  className="px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  style={{
                    backgroundColor: active ? `${col}22` : innerBg,
                    borderColor: active ? col : borderCol,
                    color: textPrimary
                  }}
                  title="Click to highlight this format on the trajectory chart"
                >
                  <span style={{ color: col }}>{row.format.symbol}</span>
                  <span>{row.format.shortLabel}</span>
                  {eloTxt && (
                    <span
                      className="font-mono"
                      style={{ color: (row.netEloDelta ?? 0) >= 0 ? positiveHex : negativeHex }}
                    >
                      {eloTxt}
                    </span>
                  )}
                  <span className="font-mono" style={{ color: textSecondary }}>
                    ({row.winPct}% · {row.wins}W-{row.losses}L)
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Interactive Point Inspector Tooltip Panel */}
        {inspectedPt && (
          <div
            className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ backgroundColor: innerBg, borderColor: borderCol }}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap text-xs font-extrabold" style={{ color: textPrimary }}>
                <span style={{ color: getFormatColor(inspectedPt.format, isLight) }}>
                  {inspectedPt.format.symbol} {inspectedPt.format.leagueLabel}
                </span>
                <span>•</span>
                <span>
                  {new Date(inspectedPt.timestampMs).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
                {inspectedPt.verifiedElo !== null ? (
                  <span className="font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: subtlePillBg, color: infoHex }}>
                    ELO {inspectedPt.verifiedElo}
                    {inspectedPt.eloDeltaFromPrevAnchor !== null
                      ? ` (${inspectedPt.eloDeltaFromPrevAnchor >= 0 ? '+' : ''}${inspectedPt.eloDeltaFromPrevAnchor})`
                      : ''}
                  </span>
                ) : inspectedPt.estimatedElo !== null && inspectedPt.estimateKind !== 'NONE' ? (
                  <span className="font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: subtlePillBg, color: warnHex }}>
                    ~{inspectedPt.estimatedElo} Est.
                  </span>
                ) : null}
                {inspectedPt.cumWinPct !== null && (
                  <span className="font-mono" style={{ color: textSecondary }}>
                    Cum {inspectedPt.cumWinPct}% ({inspectedPt.cumWins}W-{inspectedPt.cumLosses}L)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap text-[11px]" style={{ color: textSecondary }}>
                <div className="inline-flex items-center gap-1">
                  {inspectedPt.teamMons.slice(0, 3).map((mon, mIdx) => (
                    <PokemonSprite key={`${mon}-${mIdx}`} name={mon} size={18} />
                  ))}
                  <span className="font-bold" style={{ color: textPrimary }}>
                    {inspectedPt.teamName}
                  </span>
                </div>
                {inspectedPt.setRecordLabel && <span>· Set {inspectedPt.setRecordLabel}</span>}
                {inspectedPt.avgBmfPct !== null && <span>· BMF {inspectedPt.avgBmfPct}%</span>}
                {inspectedPt.cumWae !== null && (
                  <span>
                    · Cum WAE {inspectedPt.cumWae >= 0 ? '+' : ''}
                    {inspectedPt.cumWae.toFixed(2)}
                  </span>
                )}
                {inspectedPt.timingGrade !== 'N/A' && <span>· Timing {inspectedPt.timingGrade}</span>}
                {inspectedPt.isMixedLeagueSet && inspectedPt.leagueMixSummary && (
                  <span>· Mixed: {inspectedPt.leagueMixSummary}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {inspectedPt.battleId && (
                <button
                  type="button"
                  onClick={() => onJumpToBattle(inspectedPt.battleId!)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer"
                  style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: infoHex }}
                >
                  🔍 Replay
                </button>
              )}
              {inspectedPt.setId && (
                <button
                  type="button"
                  onClick={() => onJumpToSet(inspectedPt.setId!)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer"
                  style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: warnHex }}
                >
                  🎓 Set Audit
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================
          CARD 2: CUMULATIVE BMF LUCK VS. WAE SKILL DECOMPOSITION
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
              ⚖️ Matchmaking Luck (BMF v2) vs. Skill (WAE &amp; EQ)
            </h3>
            <p className="text-[11px]" style={{ color: textSecondary }}>
              Decomposes Actual Net Wins above 50% into <strong>Lead + Backline RNG</strong> vs.{' '}
              <strong>Align Flip + Closeout WAE</strong>, paired with outcome-independent <strong>Decision EQ</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
            <div
              className="inline-flex rounded-xl p-0.5 border text-[11px] font-bold"
              style={{ backgroundColor: innerBg, borderColor: borderCol }}
            >
              <button
                type="button"
                onClick={() => {
                  setLuckWindow('full');
                  setSelectedLuckIdx(null);
                }}
                className="px-2.5 py-1 rounded-lg transition cursor-pointer"
                style={
                  luckWindow === 'full'
                    ? { backgroundColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }
                    : { color: textSecondary }
                }
              >
                Full Filtered Scope
              </button>
              <button
                type="button"
                onClick={() => {
                  setLuckWindow('last25');
                  setSelectedLuckIdx(null);
                }}
                className="px-2.5 py-1 rounded-lg transition cursor-pointer"
                style={
                  luckWindow === 'last25'
                    ? { backgroundColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }
                    : { color: textSecondary }
                }
              >
                Last 25 Battles
              </button>
            </div>
            {luckPts.length > 0 && renderExportButtons('luck_vs_skill')}
          </div>
        </div>

        {/* 3-Zone Lead-State Filter Pill */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10.5px] font-bold uppercase tracking-wider mr-1" style={{ color: textSecondary }}>
            Lead Filter:
          </span>
          {(
            [
              { key: 'ALL', label: 'All Leads' },
              { key: 'FAVORABLE', label: '🟢 Fav ≥55%' },
              { key: 'NEUTRAL', label: '⚪ Neu 45–55%' },
              { key: 'UNFAVORABLE', label: '🔴 Unfav <45%' }
            ] as Array<{ key: LeadFilterKey; label: string }>
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setLeadFilter(opt.key);
                setSelectedLuckIdx(null);
              }}
              className="px-2.5 py-1 rounded-xl border text-[11px] font-bold transition cursor-pointer"
              style={
                leadFilter === opt.key
                  ? { backgroundColor: activeTheme.accentHex, borderColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }
                  : { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }
              }
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Rolling Last-25 Verdict Banner */}
        <div
          className="rounded-xl border p-3 space-y-0.5"
          style={{ backgroundColor: vStyle.bg, borderColor: vStyle.border }}
        >
          <div className="text-xs font-extrabold" style={{ color: vStyle.text }}>
            {activeLuckSeries.rolling25Verdict.headline}
          </div>
          <div className="text-[11px] leading-relaxed" style={{ color: textPrimary }}>
            {activeLuckSeries.rolling25Verdict.detail}
          </div>
        </div>

        {luckPts.length === 0 ? (
          <div className="text-xs p-4 rounded-xl border text-center" style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}>
            Need battles with at least 1 opponent Pokémon seen{leadFilter !== 'ALL' ? ` in ${leadFilter.toLowerCase()} leads` : ''} to compute BMF v2 &amp; WAE curves.
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4 flex-wrap text-[11px] font-bold">
              <span style={{ color: textPrimary }}>
                ━━ Actual Net: {activeLuckSeries.finalActualNet >= 0 ? '+' : ''}
                {activeLuckSeries.finalActualNet.toFixed(2)} W
              </span>
              <span style={{ color: warnHex }}>
                ┄┄ BMF v2 Luck: {activeLuckSeries.finalLuckNet >= 0 ? '+' : ''}
                {activeLuckSeries.finalLuckNet.toFixed(2)} W
                {activeLuckSeries.avgBmfPct !== null ? ` (${activeLuckSeries.avgBmfPct}% avg)` : ''}
              </span>
              <span style={{ color: positiveHex }}>
                ━━ Total WAE: {activeLuckSeries.finalSkillWae >= 0 ? '+' : ''}
                {activeLuckSeries.finalSkillWae.toFixed(2)} W
                {activeLuckSeries.avgWaePct !== null
                  ? ` (${activeLuckSeries.avgWaePct >= 0 ? '+' : ''}${activeLuckSeries.avgWaePct}%)`
                  : ''}
              </span>
            </div>

            {/* Zero-Gap Sub-Split + Outcome-Independent Decision EQ & Timing Pills */}
            <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-mono">
              <span className="px-2 py-0.5 rounded-lg border" style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}>
                Lead Luck:{' '}
                <strong style={{ color: activeLuckSeries.finalLeadLuckNet >= 0 ? positiveHex : negativeHex }}>
                  {activeLuckSeries.finalLeadLuckNet >= 0 ? '+' : ''}
                  {activeLuckSeries.finalLeadLuckNet.toFixed(2)}W
                </strong>{' '}
                + Backline:{' '}
                <strong style={{ color: activeLuckSeries.finalBacklineLuckNet >= 0 ? positiveHex : negativeHex }}>
                  {activeLuckSeries.finalBacklineLuckNet >= 0 ? '+' : ''}
                  {activeLuckSeries.finalBacklineLuckNet.toFixed(2)}W
                </strong>
              </span>
              <span className="px-2 py-0.5 rounded-lg border" style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}>
                Align Flip:{' '}
                <strong style={{ color: activeLuckSeries.finalAlignFlipWae >= 0 ? positiveHex : negativeHex }}>
                  {activeLuckSeries.finalAlignFlipWae >= 0 ? '+' : ''}
                  {activeLuckSeries.finalAlignFlipWae.toFixed(2)}W
                </strong>{' '}
                + Closeout:{' '}
                <strong style={{ color: activeLuckSeries.finalCloseoutWae >= 0 ? positiveHex : negativeHex }}>
                  {activeLuckSeries.finalCloseoutWae >= 0 ? '+' : ''}
                  {activeLuckSeries.finalCloseoutWae.toFixed(2)}W
                </strong>
              </span>
              <span className="px-2 py-0.5 rounded-lg border font-bold" style={{ backgroundColor: innerBg, borderColor: borderCol, color: infoHex }}>
                🧠 Decision EQ: {activeLuckSeries.avgEq !== null ? `${activeLuckSeries.avgEq}/100 (${activeLuckSeries.eqAuditedBattles}g)` : 'N/A'}
              </span>
              <span className="px-2 py-0.5 rounded-lg border font-bold" style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}>
                ⏱️ Timing:{' '}
                {activeLuckSeries.timingOptPct !== null
                  ? `${activeLuckSeries.timingOptPct}% (${activeLuckSeries.timingGrade})${
                      activeLuckSeries.leakedTurnsPerGame !== null ? ` · ${activeLuckSeries.leakedTurnsPerGame} t/g` : ''
                    }`
                  : 'N/A'}
              </span>
            </div>

            <div className="rounded-xl border p-2 overflow-hidden" style={{ backgroundColor: innerBg, borderColor: borderCol }}>
              <svg ref={luckSvgRef} viewBox={`0 0 ${svgW} ${luckSvgH}`} className="w-full h-auto select-none">
                {/* Zero baseline */}
                <line
                  x1={padL}
                  y1={toLuckY(0)}
                  x2={svgW - padR}
                  y2={toLuckY(0)}
                  stroke={textSecondary}
                  strokeOpacity={0.45}
                  strokeWidth={1.2}
                  strokeDasharray="4 4"
                />
                <text x={padL - 8} y={toLuckY(0) + 3.5} textAnchor="end" fontSize="10" fontFamily="monospace" fill={textSecondary}>
                  0.0
                </text>
                <text x={padL - 8} y={luckPadT + 8} textAnchor="end" fontSize="10" fontFamily="monospace" fill={textSecondary}>
                  +{luckMax.toFixed(1)}
                </text>
                <text x={padL - 8} y={luckSvgH - luckPadB} textAnchor="end" fontSize="10" fontFamily="monospace" fill={textSecondary}>
                  {luckMin.toFixed(1)}
                </text>

                {luckPts.length >= 2 && (
                  <>
                    <polyline
                      fill="none"
                      stroke={warnHex}
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      points={luckPts
                        .map((p, i) => `${toLuckX(i).toFixed(1)},${toLuckY(p.cumLuckNet).toFixed(1)}`)
                        .join(' ')}
                    />
                    <polyline
                      fill="none"
                      stroke={positiveHex}
                      strokeWidth={2.4}
                      points={luckPts
                        .map((p, i) => `${toLuckX(i).toFixed(1)},${toLuckY(p.cumSkillWae).toFixed(1)}`)
                        .join(' ')}
                    />
                    <polyline
                      fill="none"
                      stroke={textPrimary}
                      strokeWidth={2.2}
                      strokeOpacity={0.9}
                      points={luckPts
                        .map((p, i) => `${toLuckX(i).toFixed(1)},${toLuckY(p.cumActualNet).toFixed(1)}`)
                        .join(' ')}
                    />
                  </>
                )}

                {inspectedLuckPt && (
                  <line
                    x1={toLuckX(activeLuckInspectIdx)}
                    y1={luckPadT}
                    x2={toLuckX(activeLuckInspectIdx)}
                    y2={luckSvgH - luckPadB}
                    stroke={textPrimary}
                    strokeOpacity={0.3}
                    strokeWidth={1.2}
                  />
                )}

                {luckPts.map((p, i) => {
                  const showDot =
                    luckPts.length <= 45 || i === activeLuckInspectIdx || i === luckPts.length - 1;
                  return (
                    <g
                      key={`lp-${p.battleId}-${i}`}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setSelectedLuckIdx(i)}
                      onClick={() => setSelectedLuckIdx(i)}
                    >
                      {showDot && (
                        <circle
                          cx={toLuckX(i)}
                          cy={toLuckY(p.cumSkillWae)}
                          r={i === activeLuckInspectIdx ? 4.5 : luckPts.length > 45 ? 3.2 : 2.5}
                          fill={positiveHex}
                        />
                      )}
                      <rect
                        x={toLuckX(i) - 6}
                        y={luckPadT}
                        width={12}
                        height={luckPlotH}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {inspectedLuckPt && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px]"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}
              >
                <span>
                  <strong style={{ color: textPrimary }}>
                    #{inspectedLuckPt.index} ({inspectedLuckPt.result})
                  </strong>{' '}
                  · {inspectedLuckPt.teamName} ({inspectedLuckPt.leagueLabel}) · Lead {inspectedLuckPt.leadProbPct}% · BMF v2{' '}
                  {inspectedLuckPt.bmfPct}% · WAE{' '}
                  {inspectedLuckPt.execWae >= 0 ? '+' : ''}
                  {(inspectedLuckPt.execWae * 100).toFixed(1)}%
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToBattle(inspectedLuckPt.battleId)}
                  className="font-bold cursor-pointer"
                  style={{ color: infoHex }}
                >
                  🔍 Open Replay
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ===================================================================
          CARD 2B: 3-ZONE LEAD-STATE PERFORMANCE (ACTUAL WIN% VS EXPECTED BMF%)
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
              🎯 Lead-State Performance (3-Zone Split)
            </h3>
            <p className="text-[11px]" style={{ color: textSecondary }}>
              Compares <strong>Actual Win%</strong> vs. <strong>Expected BMF v2%</strong> across Favorable (≥55%), Neutral (45–55%), and Unfavorable (&lt;45%) leads.
            </p>
          </div>
          {leadState.totalRankedGames > 0 && renderExportButtons('lead_state')}
        </div>

        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold leading-relaxed"
          style={{
            backgroundColor: innerBg,
            borderColor: infoHex,
            color: textPrimary
          }}
        >
          {leadState.diagnosticSummary}
        </div>

        {leadState.totalRankedGames === 0 ? (
          <div className="text-xs p-4 rounded-xl border text-center" style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}>
            Log battles with 1+ opponent Pokémon revealed to populate the 3-Zone Lead-State Plot.
          </div>
        ) : (
          <>
            <div className="rounded-xl border p-2 overflow-hidden" style={{ backgroundColor: innerBg, borderColor: borderCol }}>
              <svg ref={leadSvgRef} viewBox="0 0 840 228" className="w-full h-auto select-none">
                {[0, 25, 50, 75, 100].map((pct) => {
                  const yPos = 186 - (pct / 100) * 144;
                  return (
                    <g key={`lz-g-${pct}`}>
                      <line x1={52} y1={yPos} x2={816} y2={yPos} stroke={gridStroke} strokeWidth={1} />
                      <text x={44} y={yPos + 3.5} textAnchor="end" fontSize="10" fontFamily="monospace" fill={textSecondary}>
                        {pct}%
                      </text>
                    </g>
                  );
                })}
                <line x1={52} y1={186 - 0.5 * 144} x2={816} y2={186 - 0.5 * 144} stroke={warnHex} strokeOpacity={0.45} strokeDasharray="4 4" strokeWidth={1.2} />
                {leadState.zones.map((z, idx) => {
                  const groupCenter = 175 + idx * 250;
                  const expVal = z.expectedBmfPct ?? 0;
                  const actVal = z.actualWinPct ?? 0;
                  const expH = (Math.max(0, Math.min(100, expVal)) / 100) * 144;
                  const actH = (Math.max(0, Math.min(100, actVal)) / 100) * 144;
                  const expY = 186 - expH;
                  const actY = 186 - actH;
                  const actColor =
                    z.actualWinPct === null || z.expectedBmfPct === null
                      ? textSecondary
                      : actVal >= expVal
                      ? positiveHex
                      : negativeHex;
                  const op = z.battlesCount === 0 ? 0.3 : z.lowSample ? 0.65 : 0.95;
                  return (
                    <g key={`lz-bar-${z.zone}`} opacity={op}>
                      <rect
                        x={groupCenter - 52}
                        y={expY}
                        width={44}
                        height={Math.max(2, expH)}
                        rx={5}
                        fill={infoHex}
                        fillOpacity={0.28}
                        stroke={infoHex}
                        strokeWidth={1.4}
                      />
                      <text x={groupCenter - 30} y={Math.max(14, expY - 6)} textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="monospace" fill={infoHex}>
                        {z.expectedBmfPct !== null ? `${z.expectedBmfPct}%` : '—'}
                      </text>

                      <rect
                        x={groupCenter + 8}
                        y={actY}
                        width={44}
                        height={Math.max(2, actH)}
                        rx={5}
                        fill={actColor}
                        fillOpacity={0.85}
                      />
                      <text x={groupCenter + 30} y={Math.max(14, actY - 6)} textAnchor="middle" fontSize="10.5" fontWeight="800" fontFamily="monospace" fill={actColor}>
                        {z.actualWinPct !== null ? `${z.actualWinPct}%` : '—'}
                      </text>

                      <text x={groupCenter} y={206} textAnchor="middle" fontSize="11" fontWeight="800" fill={textPrimary}>
                        {z.icon} {z.label.replace(' Lead', '')} ({z.sharePct}%, n={z.battlesCount})
                      </text>
                      <text x={groupCenter} y={221} textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="monospace" fill={z.avgWaePct !== null && z.avgWaePct < 0 ? negativeHex : positiveHex}>
                        WAE {z.avgWaePct !== null ? `${z.avgWaePct >= 0 ? '+' : ''}${z.avgWaePct}%` : '—'}
                        {z.avgAlignFlipPct !== null ? ` · Align ${z.avgAlignFlipPct >= 0 ? '+' : ''}${z.avgAlignFlipPct}%` : ''}
                      </text>
                    </g>
                  );
                })}
                <text x={690} y={18} fontSize="10" fontWeight="700" fill={infoHex}>
                  ▢ Expected BMF v2%
                </text>
                <text x={690} y={32} fontSize="10" fontWeight="700" fill={positiveHex}>
                  ■ Actual Win%
                </text>
              </svg>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {leadState.zones.map((z) => (
                <div
                  key={`lz-card-${z.zone}`}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    backgroundColor: innerBg,
                    borderColor: borderCol,
                    opacity: z.battlesCount === 0 ? 0.5 : z.lowSample ? 0.78 : 1
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold" style={{ color: textPrimary }}>
                      {z.icon} {z.label}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: subtlePillBg, color: textSecondary }}>
                      {z.sharePct}% · {z.wins}W-{z.losses}L
                    </span>
                  </div>
                  <div className="text-[11px] font-mono flex items-center justify-between" style={{ color: textSecondary }}>
                    <span>Actual vs BMF:</span>
                    <strong style={{ color: textPrimary }}>
                      {z.actualWinPct ?? '—'}% vs {z.expectedBmfPct ?? '—'}%
                    </strong>
                  </div>
                  <div className="text-[11px] font-mono flex items-center justify-between" style={{ color: textSecondary }}>
                    <span>WAE (Align/Close):</span>
                    <strong style={{ color: (z.avgWaePct ?? 0) >= 0 ? positiveHex : negativeHex }}>
                      {z.avgWaePct !== null ? `${z.avgWaePct >= 0 ? '+' : ''}${z.avgWaePct}%` : '—'}
                      {z.avgAlignFlipPct !== null
                        ? ` (${z.avgAlignFlipPct >= 0 ? '+' : ''}${z.avgAlignFlipPct}% / ${
                            z.avgCloseoutPct !== null ? `${z.avgCloseoutPct >= 0 ? '+' : ''}${z.avgCloseoutPct}%` : '—'
                          })`
                        : ''}
                    </strong>
                  </div>
                  <div className="text-[11px] font-mono flex items-center justify-between" style={{ color: textSecondary }}>
                    <span>EQ / Timing:</span>
                    <strong style={{ color: infoHex }}>
                      {z.avgEq !== null ? `EQ ${z.avgEq}` : 'EQ —'} ·{' '}
                      {z.timingOptPct !== null ? `${z.timingOptPct}% (${z.timingGrade})` : 'Tim —'}
                    </strong>
                  </div>
                  {z.lowSample && z.battlesCount > 0 && (
                    <div className="text-[10px] font-bold" style={{ color: warnHex }}>
                      Low sample (&lt;5)
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ===================================================================
          CARD 3: TEAM ATTRIBUTION MATRIX (SUPPORTER+ GATE)
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
              🧩 Team Attribution Matrix
            </h3>
            <p className="text-[11px]" style={{ color: textSecondary }}>
              Separate teams truly outplaying expectations (positive WAE) from teams riding lucky leads.
            </p>
          </div>
          {visibility.canViewTeamMatrix && teamMatrix.some((t) => t.games < 5) && (
            <label
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer select-none"
              style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
            >
              <input
                type="checkbox"
                checked={showSmallSampleTeams}
                onChange={(e) => setShowSmallSampleTeams(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Show &lt;5 game teams</span>
            </label>
          )}
        </div>

        {!visibility.canViewTeamMatrix ? (
          <div
            className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ backgroundColor: innerBg, borderColor: borderCol }}
          >
            <div className="space-y-1 text-xs">
              <div className="font-extrabold" style={{ color: textPrimary }}>
                🔒 {teamMatrix.length} Team{teamMatrix.length === 1 ? '' : 's'} Tracked in This Filter
              </div>
              <p style={{ color: textSecondary }}>
                Unlock per-team Avg BMF%, Execution WAE, Timing Grade, and Net ELO Δ in{' '}
                <strong>Lifetime Supporter ($2 one-time)</strong> or any Legend Pro / VIP pass.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenMembershipModal(
                  '🏅 Unlock the Team Attribution Matrix & Past Seasons permanently in Lifetime Supporter ($2 one-time)!'
                )
              }
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer"
              style={{ backgroundColor: activeTheme.accentSecondaryHex, color: activeTheme.ctaSecondaryTextHex }}
            >
              🏅 Unlock Team Matrix ($2)
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b text-[10px] uppercase tracking-wider" style={{ borderColor: borderCol, color: textSecondary }}>
                  <th className="py-2 pr-3">Team</th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('games')}>
                    Games {teamSortCol === 'games' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('winPct')}>
                    Win% {teamSortCol === 'winPct' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('avgBmfPct')}>
                    Avg BMF {teamSortCol === 'avgBmfPct' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('avgWaePct')}>
                    Exec WAE {teamSortCol === 'avgWaePct' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('avgEq')}>
                    Decision EQ {teamSortCol === 'avgEq' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 px-2">Timing</th>
                  <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('netEloDelta')}>
                    Net ELO {teamSortCol === 'netEloDelta' ? (teamSortDesc ? '▼' : '▲') : ''}
                  </th>
                  <th className="py-2 pl-2">Profile</th>
                </tr>
              </thead>
              <tbody>
                {visibleTeams.map((row) => (
                  <tr key={row.teamKey} className="border-b last:border-b-0" style={{ borderColor: borderCol }}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center -space-x-1 shrink-0">
                          {row.teamMons.slice(0, 3).map((mon, i) => (
                            <PokemonSprite key={`${mon}-${i}`} name={mon} size={20} />
                          ))}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold truncate max-w-[160px]" style={{ color: textPrimary }}>
                            {row.teamName}
                          </div>
                          <div className="text-[10px] font-semibold" style={{ color: getFormatColor(row.primaryFormat, isLight) }}>
                            {row.primaryFormat.symbol} {row.primaryFormat.shortLabel}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold" style={{ color: textPrimary }}>
                      {row.games}{' '}
                      <span className="text-[10px]" style={{ color: textSecondary }}>
                        ({row.wins}-{row.losses})
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold" style={{ color: textPrimary }}>
                      {row.winPct}%
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold" style={{ color: infoHex }}>
                      {row.avgBmfPct !== null ? `${row.avgBmfPct}%` : '—'}
                    </td>
                    <td
                      className="py-2.5 px-2 font-mono font-bold"
                      style={{
                        color:
                          row.avgWaePct === null
                            ? textSecondary
                            : row.avgWaePct >= 0
                            ? positiveHex
                            : negativeHex
                      }}
                    >
                      {row.avgWaePct !== null
                        ? `${row.avgWaePct >= 0 ? '+' : ''}${row.avgWaePct}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold" style={{ color: infoHex }}>
                      {row.avgEq !== null ? `${row.avgEq}` : '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold" style={{ color: textPrimary }}>
                      {row.timingGrade}
                      {row.timingOptPct !== null ? ` (${row.timingOptPct}%)` : ''}
                    </td>
                    <td
                      className="py-2.5 px-2 font-mono font-bold"
                      style={{
                        color:
                          row.netEloDelta === null
                            ? textSecondary
                            : row.netEloDelta >= 0
                            ? positiveHex
                            : negativeHex
                      }}
                    >
                      {row.netEloDelta !== null
                        ? `${row.netEloDelta >= 0 ? '+' : ''}${row.netEloDelta}`
                        : '—'}
                    </td>
                    <td className="py-2.5 pl-2">
                      <span
                        className="px-2 py-0.5 rounded-lg border text-[10.5px] font-bold whitespace-nowrap"
                        style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
                      >
                        {row.tagLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ===================================================================
          CARD 3B: SET COACH GRADE TREND (0–100, S/A/B/C/D)
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-3"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
              🎓 Set Coach Grade Trend (0–100, S/A/B/C/D)
            </h3>
            <p className="text-[11px]" style={{ color: textSecondary }}>
              5-battle Set execution scores over time (S ≥ 91 · A ≥ 81 · B ≥ 70 · C ≥ 58 · D &lt; 58).
            </p>
          </div>
          {setGradeSeries.length > 0 && (() => {
            const avgS = Math.round(setGradeSeries.reduce((s, p) => s + p.setScore, 0) / setGradeSeries.length);
            const avgG = avgS >= 91 ? 'S' : avgS >= 81 ? 'A' : avgS >= 70 ? 'B' : avgS >= 58 ? 'C' : 'D';
            const withElo = setGradeSeries.filter((p) => p.eloAfter !== null);
            let corrStr = '';
            if (withElo.length >= 3) {
              const mx = withElo.reduce((s, p) => s + p.setScore, 0) / withElo.length;
              const my = withElo.reduce((s, p) => s + (p.eloAfter || 0), 0) / withElo.length;
              let num = 0;
              let dx = 0;
              let dy = 0;
              for (const p of withElo) {
                const a = p.setScore - mx;
                const b = (p.eloAfter || 0) - my;
                num += a * b;
                dx += a * a;
                dy += b * b;
              }
              if (dx > 0 && dy > 0) {
                const r = num / Math.sqrt(dx * dy);
                corrStr = ` · ELO r=${r >= 0 ? '+' : ''}${r.toFixed(2)}`;
              }
            }
            return (
              <div
                className="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold font-mono"
                style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
              >
                Avg: {avgG} ({avgS}/100) · {setGradeSeries.length} sets{corrStr}
              </div>
            );
          })()}
        </div>

        {setGradeSeries.length === 0 ? (
          <div
            className="rounded-xl border p-4 text-xs text-center"
            style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}
          >
            Log at least one 2+ battle audited set with timeline telemetry to plot Set Coach Grades.
          </div>
        ) : (() => {
          const pts = setGradeSeries;
          const W = 720;
          const H = 200;
          const PL = 38;
          const PR = 18;
          const PT = 16;
          const PB = 28;
          const plotW = W - PL - PR;
          const plotH = H - PT - PB;
          const minY = 40;
          const maxY = 100;
          const xAt = (i: number) =>
            pts.length <= 1 ? PL + plotW / 2 : PL + (i / (pts.length - 1)) * plotW;
          const yAt = (score: number) =>
            PT + plotH - ((Math.max(minY, Math.min(maxY, score)) - minY) / (maxY - minY)) * plotH;
          const gradeCol = (g: string) =>
            g === 'S'
              ? positiveHex
              : g === 'A'
              ? infoHex
              : g === 'B'
              ? warnHex
              : g === 'C'
              ? (isLight ? '#EA580C' : '#FB923C')
              : negativeHex;
          const polyPts = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.setScore).toFixed(1)}`).join(' ');
          const activeIdx =
            selectedSetGradeIdx !== null && pts[selectedSetGradeIdx] ? selectedSetGradeIdx : pts.length - 1;
          const activePt = pts[activeIdx];
          return (
            <div className="space-y-2">
              <div
                className="rounded-xl border p-2 overflow-hidden"
                style={{ backgroundColor: innerBg, borderColor: borderCol }}
              >
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                  {[
                    { val: 91, lbl: 'S 91', col: positiveHex },
                    { val: 81, lbl: 'A 81', col: infoHex },
                    { val: 70, lbl: 'B 70', col: warnHex },
                    { val: 58, lbl: 'C 58', col: negativeHex }
                  ].map((g) => {
                    const y = yAt(g.val);
                    return (
                      <g key={g.lbl}>
                        <line
                          x1={PL}
                          x2={W - PR}
                          y1={y}
                          y2={y}
                          stroke={g.col}
                          strokeOpacity={0.35}
                          strokeDasharray="4 4"
                          strokeWidth={1}
                        />
                        <text
                          x={PL - 4}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9"
                          fontWeight="700"
                          fill={g.col}
                        >
                          {g.lbl}
                        </text>
                      </g>
                    );
                  })}
                  {pts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke={infoHex}
                      strokeOpacity={0.6}
                      strokeWidth={2.2}
                      points={polyPts}
                    />
                  )}
                  {pts.map((p, i) => {
                    const cx = xAt(i);
                    const cy = yAt(p.setScore);
                    const col = gradeCol(p.setGrade);
                    const isSel = i === activeIdx;
                    return (
                      <g
                        key={p.setId}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setSelectedSetGradeIdx(i)}
                        onClick={() => {
                          setSelectedSetGradeIdx(i);
                          onJumpToSet?.(p.setId);
                        }}
                      >
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSel ? 6.5 : 4.5}
                          fill={col}
                          stroke={surfaceBg}
                          strokeWidth={isSel ? 2 : 1.2}
                        />
                        {(pts.length <= 14 || i === 0 || i === pts.length - 1 || isSel) && (
                          <text
                            x={cx}
                            y={H - 8}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight={isSel ? '800' : '600'}
                            fill={isSel ? textPrimary : textSecondary}
                          >
                            #{p.setNumberInDay}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
              {activePt && (
                <div
                  className="rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{ backgroundColor: subtlePillBg, borderColor: borderCol }}
                >
                  <div className="font-bold" style={{ color: textPrimary }}>
                    {activePt.dayKey} · Set #{activePt.setNumberInDay} ({activePt.recordLabel}) ·{' '}
                    <span style={{ color: gradeCol(activePt.setGrade) }}>
                      Grade {activePt.setGrade} ({activePt.setScore}/100)
                    </span>{' '}
                    · Tim {activePt.timingGrade} · 🧠 D{activePt.simDepth}
                    {activePt.eloAfter !== null ? ` · ELO ${activePt.eloAfter}` : ''}
                  </div>
                  {onJumpToSet && (
                    <button
                      type="button"
                      onClick={() => onJumpToSet(activePt.setId)}
                      className="px-2 py-0.5 rounded border text-[10px] font-bold"
                      style={{ backgroundColor: innerBg, borderColor: borderCol, color: infoHex }}
                    >
                      Inspect Set ↗
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* ===================================================================
          CARD 4: DAILY SET FATIGUE, TIME-OF-DAY & TILT DETECTOR (PRO/VIP)
         =================================================================== */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xl space-y-4"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div>
          <h3 className="text-base font-extrabold" style={{ color: textPrimary }}>
            🔋 Daily Set Fatigue (#1–#5+), Time-of-Day &amp; Tilt Detector
          </h3>
          <p className="text-[11px]" style={{ color: textSecondary }}>
            Spots Set #4–#5 fatigue, rapid post-loss requeue leaks (&lt;45s), and late-night dips without
            false alarms during bad-BMF luck streaks.
          </p>
        </div>

        {!visibility.canViewFatigueAndTilt ? (
          <div
            className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ backgroundColor: innerBg, borderColor: borderCol }}
          >
            <div className="space-y-1 text-xs">
              <div className="font-extrabold" style={{ color: textPrimary }}>
                🔒 Deep Tilt, Set #1–#5 Fatigue &amp; Time-of-Day Heatmap
              </div>
              <p style={{ color: textSecondary }}>
                Unlock Set-of-Day fatigue splits, local time-of-day heatmaps, and rapid post-loss requeue
                diagnostics in <strong>Legend Pro ($3/mo or $6/Season)</strong> or{' '}
                <strong>VIP / Coach</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenMembershipModal(
                  '🏆 Unlock Daily Set #1–#5 Fatigue, Time-of-Day Heatmaps & Calm Tilt Detector in Legend Pro or VIP / Coach!'
                )
              }
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer"
              style={{ backgroundColor: activeTheme.accentHex, color: activeTheme.ctaTextHex }}
            >
              🏆 Unlock Tilt Detector (Pro)
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Calm Tilt / Bad-Luck Callouts */}
            <div className="space-y-2">
              {fatigueAndTilt.callouts.map((c, idx) => {
                const col =
                  c.severity === 'positive'
                    ? positiveHex
                    : c.severity === 'caution'
                    ? warnHex
                    : infoHex;
                return (
                  <div
                    key={`${c.kind}-${idx}`}
                    className="rounded-xl border px-3.5 py-2.5 space-y-0.5"
                    style={{ backgroundColor: innerBg, borderColor: col }}
                  >
                    <div className="text-xs font-extrabold" style={{ color: col }}>
                      {c.badge}
                    </div>
                    <div className="text-[11px] leading-relaxed" style={{ color: textPrimary }}>
                      {c.message}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Set #1–#5+ Fatigue Grid */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: textSecondary }}>
                Set-of-Day Breakdown (Local Timezone)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {fatigueAndTilt.setBuckets.map((sb) => (
                  <div
                    key={sb.bucketKey}
                    className="rounded-xl border p-2.5 space-y-1"
                    style={{
                      backgroundColor: innerBg,
                      borderColor: borderCol,
                      opacity: sb.battlesCount === 0 ? 0.45 : sb.lowSample ? 0.72 : 1
                    }}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold" style={{ color: textPrimary }}>
                      <span>{sb.label}</span>
                      <span className="text-[10px] font-mono" style={{ color: textSecondary }}>
                        n={sb.battlesCount}
                      </span>
                    </div>
                    <div className="text-sm font-black font-mono" style={{ color: textPrimary }}>
                      {sb.winPct !== null ? `${sb.winPct}% WR` : '—'}
                    </div>
                    <div className="text-[10.5px] font-mono space-y-0.5" style={{ color: textSecondary }}>
                      <div
                        style={{
                          color:
                            sb.avgWaePct === null
                              ? textSecondary
                              : sb.avgWaePct >= 0
                              ? positiveHex
                              : negativeHex
                        }}
                      >
                        WAE: {sb.avgWaePct !== null ? `${sb.avgWaePct >= 0 ? '+' : ''}${sb.avgWaePct}%` : '—'}
                      </div>
                      <div>BMF: {sb.avgBmfPct !== null ? `${sb.avgBmfPct}%` : '—'}</div>
                      <div>
                        Coach: {sb.avgSetGrade !== 'N/A' && sb.avgSetScore !== null ? `${sb.avgSetGrade} (${sb.avgSetScore})` : '—'}
                      </div>
                      <div>
                        Tim: {sb.timingOptPct !== null ? `${sb.timingOptPct}%` : '—'}
                        {sb.blunderRate !== null ? ` · Bl:${sb.blunderRate}` : ''}
                      </div>
                    </div>
                    {sb.lowSample && sb.battlesCount > 0 && (
                      <div className="text-[9.5px] font-bold" style={{ color: warnHex }}>
                        Low sample (&lt;8)
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Time-of-Day Local Heatmap + Post-Loss Momentum */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl border p-3 space-y-2" style={{ backgroundColor: innerBg, borderColor: borderCol }}>
                <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: textSecondary }}>
                  Time-of-Day Window (Local)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {fatigueAndTilt.timeBuckets.map((tb) => {
                    const waeCol =
                      tb.avgWaePct === null
                        ? textSecondary
                        : tb.avgWaePct >= 2
                        ? positiveHex
                        : tb.avgWaePct <= -4
                        ? negativeHex
                        : infoHex;
                    return (
                      <div
                        key={tb.key}
                        className="rounded-lg border p-2 space-y-0.5"
                        style={{
                          backgroundColor: surfaceBg,
                          borderColor: borderCol,
                          opacity: tb.battlesCount === 0 ? 0.45 : tb.lowSample ? 0.72 : 1
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px] font-extrabold" style={{ color: textPrimary }}>
                          <span>
                            {tb.icon} {tb.label}
                          </span>
                          <span className="font-mono text-[10px]" style={{ color: textSecondary }}>
                            n={tb.battlesCount}
                          </span>
                        </div>
                        <div className="text-[10px]" style={{ color: textSecondary }}>
                          {tb.rangeLabel}
                        </div>
                        <div className="text-[11px] font-mono font-bold" style={{ color: waeCol }}>
                          {tb.winPct !== null ? `${tb.winPct}% WR` : '—'} · WAE{' '}
                          {tb.avgWaePct !== null ? `${tb.avgWaePct >= 0 ? '+' : ''}${tb.avgWaePct}%` : '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border p-3 space-y-2" style={{ backgroundColor: innerBg, borderColor: borderCol }}>
                <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: textSecondary }}>
                  Post-Loss Requeue &amp; 0-2 Recovery
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-lg border" style={{ backgroundColor: surfaceBg, borderColor: borderCol }}>
                    <div>
                      <div className="font-bold" style={{ color: textPrimary }}>
                        ⏱️ Rapid Requeue (&lt;45s after Loss)
                      </div>
                      <div className="text-[10px]" style={{ color: textSecondary }}>
                        {fatigueAndTilt.momentum.postLossRapid.battlesCount} games
                        {fatigueAndTilt.momentum.postLossRapid.lowSample ? ' (low sample <5)' : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold">
                      <div style={{ color: textPrimary }}>
                        {fatigueAndTilt.momentum.postLossRapid.winPct !== null
                          ? `${fatigueAndTilt.momentum.postLossRapid.winPct}% WR`
                          : '—'}
                      </div>
                      <div
                        className="text-[10.5px]"
                        style={{
                          color:
                            (fatigueAndTilt.momentum.postLossRapid.avgWaePct ?? 0) >= 0
                              ? positiveHex
                              : negativeHex
                        }}
                      >
                        WAE{' '}
                        {fatigueAndTilt.momentum.postLossRapid.avgWaePct !== null
                          ? `${fatigueAndTilt.momentum.postLossRapid.avgWaePct >= 0 ? '+' : ''}${fatigueAndTilt.momentum.postLossRapid.avgWaePct}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-lg border" style={{ backgroundColor: surfaceBg, borderColor: borderCol }}>
                    <div>
                      <div className="font-bold" style={{ color: textPrimary }}>
                        🧘 Paced Requeue (≥45s after Loss)
                      </div>
                      <div className="text-[10px]" style={{ color: textSecondary }}>
                        {fatigueAndTilt.momentum.postLossPaced.battlesCount} games
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold">
                      <div style={{ color: textPrimary }}>
                        {fatigueAndTilt.momentum.postLossPaced.winPct !== null
                          ? `${fatigueAndTilt.momentum.postLossPaced.winPct}% WR`
                          : '—'}
                      </div>
                      <div
                        className="text-[10.5px]"
                        style={{
                          color:
                            (fatigueAndTilt.momentum.postLossPaced.avgWaePct ?? 0) >= 0
                              ? positiveHex
                              : negativeHex
                        }}
                      >
                        WAE{' '}
                        {fatigueAndTilt.momentum.postLossPaced.avgWaePct !== null
                          ? `${fatigueAndTilt.momentum.postLossPaced.avgWaePct >= 0 ? '+' : ''}${fatigueAndTilt.momentum.postLossPaced.avgWaePct}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-lg border" style={{ backgroundColor: surfaceBg, borderColor: borderCol }}>
                    <div>
                      <div className="font-bold" style={{ color: textPrimary }}>
                        🕳️ 0-2 / 0-3 Set Start Recovery
                      </div>
                      <div className="text-[10px]" style={{ color: textSecondary }}>
                        {fatigueAndTilt.momentum.holeRecovery02.battlesCount} late-set recovery games
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold">
                      <div style={{ color: textPrimary }}>
                        {fatigueAndTilt.momentum.holeRecovery02.winPct !== null
                          ? `${fatigueAndTilt.momentum.holeRecovery02.winPct}% WR`
                          : '—'}
                      </div>
                      <div
                        className="text-[10.5px]"
                        style={{
                          color:
                            (fatigueAndTilt.momentum.holeRecovery02.avgWaePct ?? 0) >= 0
                              ? positiveHex
                              : negativeHex
                        }}
                      >
                        WAE{' '}
                        {fatigueAndTilt.momentum.holeRecovery02.avgWaePct !== null
                          ? `${fatigueAndTilt.momentum.holeRecovery02.avgWaePct >= 0 ? '+' : ''}${fatigueAndTilt.momentum.holeRecovery02.avgWaePct}%`
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* End-of-Season GBL Wrapped Dual-Format (9:16 <-> 4:5) Creator Modal */}
      {wrappedModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setWrappedModalOpen(false)}
        >
          <div
            className="rounded-2xl border max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: borderCol }}>
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <span>🏆 End-of-Season GBL Wrapped</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                    style={{ backgroundColor: subtlePillBg, color: positiveHex }}
                  >
                    {wrappedSummary.scopeLabel}
                  </span>
                </h3>
                <p className="text-[11px]" style={{ color: textSecondary }}>
                  2× Retina Creator Card with real sprites, ELO trajectory, Top Climber, MVP Safe-Swap &amp; Nemesis Lead.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setWrappedFormat('9:16')}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer transition"
                  style={{
                    backgroundColor: wrappedFormat === '9:16' ? infoHex : innerBg,
                    borderColor: wrappedFormat === '9:16' ? infoHex : borderCol,
                    color: wrappedFormat === '9:16' ? '#04121F' : textPrimary
                  }}
                >
                  📱 9:16 Story / Shorts
                </button>
                <button
                  type="button"
                  onClick={() => setWrappedFormat('4:5')}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer transition"
                  style={{
                    backgroundColor: wrappedFormat === '4:5' ? infoHex : innerBg,
                    borderColor: wrappedFormat === '4:5' ? infoHex : borderCol,
                    color: wrappedFormat === '4:5' ? '#04121F' : textPrimary
                  }}
                >
                  🖼️ 4:5 Feed / Discord
                </button>
                <button
                  type="button"
                  onClick={() => setWrappedModalOpen(false)}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: innerBg, borderColor: borderCol, color: textSecondary }}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border p-3 min-h-[300px]" style={{ backgroundColor: innerBg, borderColor: borderCol }}>
              {wrappedBusy && !wrappedPreviewUrl ? (
                <div className="text-xs font-bold py-16" style={{ color: textSecondary }}>
                  🎨 Rendering 2× Retina {wrappedFormat} Wrapped card...
                </div>
              ) : wrappedPreviewUrl ? (
                <img
                  src={wrappedPreviewUrl}
                  alt={`SilphScope GBL Wrapped ${wrappedFormat}`}
                  className="max-h-[58vh] w-auto rounded-xl shadow-2xl border"
                  style={{ borderColor: borderCol, opacity: wrappedBusy ? 0.65 : 1 }}
                />
              ) : (
                <div className="text-xs font-bold py-12" style={{ color: warnHex }}>
                  Unable to render Wrapped preview.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px]" style={{ color: textSecondary }}>
                {wrappedSummary.wins}W–{wrappedSummary.losses}L ({wrappedSummary.winPct}%) · {wrappedSummary.rankMilestoneLabel}
                {wrappedSummary.topClimberTeam ? ` · Best: ${wrappedSummary.topClimberTeam.teamName}` : ''}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={wrappedBusy}
                  onClick={() => void handleWrappedAction('share')}
                  className="px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: innerBg, borderColor: infoHex, color: infoHex }}
                >
                  📤 Share
                </button>
                <button
                  type="button"
                  disabled={wrappedBusy}
                  onClick={() => void handleWrappedAction('copy')}
                  className="px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: innerBg, borderColor: borderCol, color: textPrimary }}
                >
                  📋 Copy PNG
                </button>
                <button
                  type="button"
                  disabled={wrappedBusy}
                  onClick={() => void handleWrappedAction('download')}
                  className="px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: positiveHex, color: '#03130E' }}
                >
                  📥 Download PNG ({wrappedFormat})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
