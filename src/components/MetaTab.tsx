import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeftRight, BarChart2, RefreshCw } from 'lucide-react';
import {
  type AppCombatMode,
  type BuiltPokemonEntry,
  type LeagueType,
  type LimitedMetaFormat,
  type CrowdEloMetaSnapshotWeb,
  type NemesisWindowDays,
  type RadarWindowHours,
  type TargetMetaLensMode,
  type TeamPreset,
  BATTLE_FRONTIER_CORES_MAP,
  BATTLE_FRONTIER_USAGE_MAP,
  computeMicroMetaShiftRadar,
  detectSeasonNemesisProfile,
  findMatchingBuiltPokemon,
  normalizeLeagueName,
  formatLeagueDisplayLabel,
  getLeagueCpCap,
  getPvPokeDatabaseTelemetry,
  isCurrentBattleFrontierCup,
  isExpiredLimitedMeta,
  computeBlendedSeasonMeta,
  getCurrentUserEloWeb,
  setCurrentUserEloWeb,
  sanitizeUserEloWeb,
  fetchCrowdEloMetaForLeague,
  resolveGaussianBlendedGblSnapshotWeb,
  getStoredGoBattleLogSnapshotsWeb,
  saveGoBattleLogSnapshotsWeb,
  clearGoBattleLogSnapshotsWeb,
  exportGoBattleLogSnapshotsToJson,
  exportGoBattleLogSnapshotsToCsv,
  parseGoBattleLogImportContent,
  getCachedGblRankedEloSpanForLeagueWeb
} from '../data/gblData';
import type { WebBattleLogEntry, GblSeasonInfo } from './AppThemeAndModels';
import { MegaMetaText } from './MegaBadge';
import { PokemonSprite } from './PokemonSprite';

export interface MetaTabProps {
  appCombatMode: AppCombatMode;
  onToggleCombatMode?: () => void;
  metaTabShow6League: LeagueType;
  setMetaTabShow6League: React.Dispatch<React.SetStateAction<LeagueType>>;
  metaTabGblLeague: LeagueType;
  setMetaTabGblLeague: React.Dispatch<React.SetStateAction<LeagueType>>;
  enabledShow6Leagues: LeagueType[];
  enabledGblLeagues: LeagueType[];
  limitedStdBlendPctGbl: number;
  setLimitedStdBlendPctGbl: React.Dispatch<React.SetStateAction<number>>;
  limitedStdDecayGbl: 0.03 | 0.06 | 0.10;
  setLimitedStdDecayGbl: React.Dispatch<React.SetStateAction<0.03 | 0.06 | 0.10>>;
  battleLogs: WebBattleLogEntry[];
  activeSeasonBounds: GblSeasonInfo;
  metaTabScope: 'season' | 'last25' | 'last50';
  setMetaTabScope: React.Dispatch<React.SetStateAction<'season' | 'last25' | 'last50'>>;
  show6RecencyDecay: number;
  setShow6RecencyDecay: React.Dispatch<React.SetStateAction<number>>;
  gblRecencyDecay: number;
  setGblRecencyDecay: React.Dispatch<React.SetStateAction<number>>;
  isMetaSettingsOpen: boolean;
  setIsMetaSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  show6UsageWeightPct: number;
  handleChangeShow6UsageWeightPct: (val: number) => void;
  gblLogWeightCapPct: number;
  setGblLogWeightCapPct: React.Dispatch<React.SetStateAction<number>>;
  onUpdateGblLogWeightCapPct?: (val: number) => void;
  metaFusionRevision?: number;
  gblEloJumpNotice?: string | null;
  onDismissGblEloJumpNotice?: () => void;
  onMetaSnapshotsChanged?: () => void;
  webMembershipTier?: 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
  savedPresets?: TeamPreset[];
  onOpenMicroMetaCompleter?: (req: {
    league: LeagueType;
    mode: TargetMetaLensMode;
    sourcePreset?: TeamPreset | null;
    windowHours?: RadarWindowHours;
    nemesisWindowDays?: NemesisWindowDays;
    nemesisNames?: string[];
    transitionMode?: boolean | null;
  }) => void;
  onBuildAntiNemesisTeam?: (league: LeagueType, nemesisNames: string[]) => void;
  onOpenMembershipModal?: () => void;
  currentUserElo?: number | null;
  onChangeCurrentUserElo?: (nextElo: number | null) => void;
  // Built Pokémon Roster & IV Lab bridge
  builtPokemonRoster?: BuiltPokemonEntry[];
  onInspectBuiltInIvLab?: (speciesName: string, league: LeagueType) => void;
  // Rehomed Limited Metas, BF Sheets & PvPoke Live DB Controls
  limitedMetaCatalog?: LimitedMetaFormat[];
  pinnedGblMetas?: string[];
  pinnedShow6Metas?: string[];
  forcedGblLeagues?: LeagueType[];
  forcedShow6Leagues?: LeagueType[];
  limitedMetaSearchQuery?: string;
  setLimitedMetaSearchQuery?: (q: string) => void;
  limitedMetaSheetAliases?: Record<string, string>;
  isSyncingPvPokeMetas?: boolean;
  pvPokeMetasSyncStatus?: string;
  onSyncPvPokeLimitedMetas?: () => void;
  onTogglePinnedGblMeta?: (id: string) => void;
  onTogglePinnedShow6Meta?: (id: string) => void;
  onUpdateLimitedMetaSheetAlias?: (id: string, alias: string) => void;
  bfUsageSheetUrl?: string;
  setBfUsageSheetUrl?: (url: string) => void;
  bfCoresSheetUrl?: string;
  setBfCoresSheetUrl?: (url: string) => void;
  bfSheetSyncStatus?: string;
  isSyncingBfSheets?: boolean;
  onSyncBattleFrontierSheets?: () => void;
  dbTelemetry?: ReturnType<typeof getPvPokeDatabaseTelemetry>;
  lastSyncedAt?: string;
  isSyncingPvPoke?: boolean;
  onManualPvPokeSync?: () => void;
  onNotify?: (msg: string) => void;
}

export function MetaTab(props: MetaTabProps) {
  const {
    appCombatMode,
    onToggleCombatMode,
    metaTabShow6League,
    setMetaTabShow6League,
    metaTabGblLeague,
    setMetaTabGblLeague,
    enabledShow6Leagues,
    enabledGblLeagues,
    limitedStdBlendPctGbl,
    setLimitedStdBlendPctGbl,
    limitedStdDecayGbl,
    setLimitedStdDecayGbl,
    battleLogs,
    activeSeasonBounds,
    metaTabScope,
    setMetaTabScope,
    show6RecencyDecay,
    setShow6RecencyDecay,
    gblRecencyDecay,
    setGblRecencyDecay,
    isMetaSettingsOpen,
    setIsMetaSettingsOpen,
    show6UsageWeightPct,
    handleChangeShow6UsageWeightPct,
    gblLogWeightCapPct,
    setGblLogWeightCapPct,
    onUpdateGblLogWeightCapPct,
    metaFusionRevision = 0,
    gblEloJumpNotice = null,
    onDismissGblEloJumpNotice,
    onMetaSnapshotsChanged,
    webMembershipTier = 'free',
    savedPresets = [],
    onOpenMicroMetaCompleter,
    onBuildAntiNemesisTeam,
    onOpenMembershipModal,
    currentUserElo,
    onChangeCurrentUserElo,
    builtPokemonRoster = [],
    onInspectBuiltInIvLab,
    limitedMetaCatalog = [],
    pinnedGblMetas = [],
    pinnedShow6Metas = [],
    forcedGblLeagues = ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'],
    forcedShow6Leagues = [],
    limitedMetaSearchQuery = '',
    setLimitedMetaSearchQuery,
    limitedMetaSheetAliases = {},
    isSyncingPvPokeMetas = false,
    pvPokeMetasSyncStatus = '',
    onSyncPvPokeLimitedMetas,
    onTogglePinnedGblMeta,
    onTogglePinnedShow6Meta,
    onUpdateLimitedMetaSheetAlias,
    bfUsageSheetUrl = '',
    setBfUsageSheetUrl,
    bfCoresSheetUrl = '',
    setBfCoresSheetUrl,
    bfSheetSyncStatus = '',
    isSyncingBfSheets = false,
    onSyncBattleFrontierSheets,
    dbTelemetry,
    lastSyncedAt = '',
    isSyncingPvPoke = false,
    onManualPvPokeSync,
    onNotify
  } = props;
  const isProOrVip = webMembershipTier === 'pro' || webMembershipTier === 'vip';
  const [localUserElo, setLocalUserElo] = useState<number | null>(() => getCurrentUserEloWeb());
  const effectiveUserElo = currentUserElo !== undefined ? sanitizeUserEloWeb(currentUserElo) : localUserElo;
  const [eloEditorOpen, setEloEditorOpen] = useState(false);
  const [eloDraft, setEloDraft] = useState<string>(() => (effectiveUserElo !== null ? String(effectiveUserElo) : ''));
  const [crowdSnapshot, setCrowdSnapshot] = useState<CrowdEloMetaSnapshotWeb | null>(null);
  const [showBuiltOnly, setShowBuiltOnly] = useState(false);
  const [radarWindowHours, setRadarWindowHours] = useState<RadarWindowHours>(72);
  const [radarTransitionOverride, setRadarTransitionOverride] = useState<boolean | null>(null);
  const [radarIncludeArchived, setRadarIncludeArchived] = useState<boolean>(false);
  const [nemWindowDays, setNemWindowDays] = useState<NemesisWindowDays>(14);
  const gblImportFileInputRef = useRef<HTMLInputElement | null>(null);
  void metaFusionRevision;

  useEffect(() => {
    setEloDraft(effectiveUserElo !== null ? String(effectiveUserElo) : '');
  }, [effectiveUserElo]);

  const activeMetaLg = appCombatMode === 'show6' ? metaTabShow6League : metaTabGblLeague;

  useEffect(() => {
    let cancelled = false;
    if (appCombatMode === 'show6' || metaTabScope !== 'season') {
      setCrowdSnapshot(null);
      return;
    }
    fetchCrowdEloMetaForLeague(activeMetaLg, effectiveUserElo)
      .then((snap) => {
        if (!cancelled) setCrowdSnapshot(snap);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appCombatMode, activeMetaLg, effectiveUserElo, metaTabScope]);

          const setActiveMetaLg = (lg: LeagueType) => {
            if (appCombatMode === 'show6') {
              setMetaTabShow6League(lg);
              try {
                localStorage.setItem('gbl_meta_tab_league_show6', lg);
              } catch {}
            } else {
              setMetaTabGblLeague(lg);
              try {
                localStorage.setItem('gbl_meta_tab_league_gbl', lg);
              } catch {}
            }
          };
          const availableMetaLeagues = appCombatMode === 'show6' ? enabledShow6Leagues : enabledGblLeagues;
          const cpCap = getLeagueCpCap(activeMetaLg);
          const sameCpStdLeague = cpCap <= 1500 ? 'GREAT LEAGUE' : cpCap <= 2500 ? 'ULTRA LEAGUE' : 'MASTER LEAGUE';
          const activeStdBlendPct = limitedStdBlendPctGbl;
          const activeStdDecay = limitedStdDecayGbl;

          const seasonLogsForLg = battleLogs.filter(
            (b) =>
              b.timestampMs >= activeSeasonBounds.startMs &&
              b.timestampMs <= activeSeasonBounds.endMs &&
              (!b.league || normalizeLeagueName(b.league) === normalizeLeagueName(activeMetaLg))
          );
          const scopedLogs =
            metaTabScope === 'last25'
              ? seasonLogsForLg.slice(0, 25)
              : metaTabScope === 'last50'
              ? seasonLogsForLg.slice(0, 50)
              : seasonLogsForLg;

          const blendedDist = computeBlendedSeasonMeta(
            activeMetaLg,
            metaTabScope === 'season' ? battleLogs : scopedLogs,
            activeSeasonBounds,
            undefined,
            metaTabScope === 'season' && appCombatMode !== 'show6' ? crowdSnapshot : null,
            metaTabScope !== 'season' || appCombatMode === 'show6'
          );
          const blendedMetaList = Array.from(blendedDist.fieldProbabilities.entries())
            .map(([name, weight]) => ({ name, weight }))
            .sort((a, b) => b.weight - a.weight)
            .slice(0, 25);

          // Derive Top Personalized Meta Cores (2-Pokemon Synergistic Pairs) from logs + GBL Log + blended meta
          const pairMap = new Map<string, { monA: string; monB: string; count: number; wins: number; score: number }>();
          scopedLogs.forEach((b, idx) => {
            const opps = Array.from(new Set((b.opponents || []).filter(Boolean)));
            const decayW = Math.exp(-(appCombatMode === 'show6' ? show6RecencyDecay : gblRecencyDecay) * idx);
            for (let i = 0; i < opps.length; i++) {
              for (let j = i + 1; j < opps.length; j++) {
                const [mA, mB] = [opps[i], opps[j]].sort();
                const key = `${mA}|||${mB}`;
                const prev = pairMap.get(key) || { monA: mA, monB: mB, count: 0, wins: 0, score: 0 };
                prev.count += 1;
                if (b.result === 'LOSS') prev.wins += 1;
                prev.score += decayW * 12;
                pairMap.set(key, prev);
              }
            }
          });
          if (metaTabScope === 'season' && appCombatMode !== 'show6') {
            const gblCoreSnap = resolveGaussianBlendedGblSnapshotWeb(
              normalizeLeagueName(activeMetaLg),
              effectiveUserElo
            );
            const gblCoreBoost = Math.max(0.25, ((blendedDist.gblLogWeightPct || 0) / 100) * 6);
            if (gblCoreSnap && gblCoreSnap.corePairs.length > 0) {
              for (const cp of gblCoreSnap.corePairs) {
                if (!cp.a || !cp.b || cp.share <= 0) continue;
                const [mA, mB] = [cp.a, cp.b].sort();
                const key = `${mA}|||${mB}`;
                const prev = pairMap.get(key) || { monA: mA, monB: mB, count: 0, wins: 0, score: 0 };
                prev.score += cp.share * 420 * gblCoreBoost;
                pairMap.set(key, prev);
              }
            }
          }
          // Seed from top blended meta pairs so Current Season always displays rich cores even with few logs
          if (metaTabScope === 'season' && blendedMetaList.length >= 6) {
            for (let i = 0; i < Math.min(8, blendedMetaList.length); i++) {
              for (let j = i + 1; j < Math.min(9, blendedMetaList.length); j++) {
                const [mA, mB] = [blendedMetaList[i].name, blendedMetaList[j].name].sort();
                const key = `${mA}|||${mB}`;
                const prev = pairMap.get(key) || { monA: mA, monB: mB, count: 0, wins: 0, score: 0 };
                prev.score += (blendedMetaList[i].weight + blendedMetaList[j].weight) * 180;
                pairMap.set(key, prev);
              }
            }
          }
          const topCores = Array.from(pairMap.values())
            .sort((a, b) => b.score - a.score)
            .slice(0, 12);

          return (
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Header & Mode-Independent League + Scope Bar */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                      <BarChart2 className="w-5 h-5 text-sky-400 shrink-0" />
                      <span>📊 Personalized Meta &amp; Top Cores</span>
                      <button
                        type="button"
                        onClick={onToggleCombatMode}
                        disabled={!onToggleCombatMode}
                        title="Click to switch between Standard GBL (Blind 3) and Show 6 (Battle Frontier)"
                        className={`px-2.5 py-0.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                          appCombatMode === 'show6'
                            ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                            : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/60 text-sky-200'
                        }`}
                      >
                        <span>{appCombatMode === 'show6' ? '🏛️ Show 6 Mode' : '🛡️ GBL Blind 3 Mode'}</span>
                        {onToggleCombatMode && <ArrowLeftRight className="w-3 h-3 opacity-80" />}
                      </button>
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      <strong>Current Season</strong> drives both the Team Builder and Live AI Backline Predictor. Switch to <strong>Last 25</strong> or <strong>Last 50</strong> for personal micro-meta inspection.
                    </p>
                  </div>

                  {/* Collapsible Meta Settings Toggle Button (Default Collapsed on Open) */}
                  <button
                    type="button"
                    onClick={() => setIsMetaSettingsOpen((prev) => !prev)}
                    className="px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-sky-500/40 text-sky-300 text-xs font-extrabold transition shrink-0 flex items-center gap-1.5"
                  >
                    <span>{isMetaSettingsOpen ? '▼' : '▶'}</span>
                    <span>⚙️ Meta Tuning, Limited Cups &amp; Sheet Importer</span>
                  </button>
                </div>

                {/* Filter Controls: Mode-Independent League Dropdown + Scope Pills */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-300">
                      {appCombatMode === 'show6' ? '🏛️ Show 6 Format:' : '🛡️ GBL Format:'}
                    </span>
                    <select
                      value={activeMetaLg}
                      onChange={(e) => setActiveMetaLg(e.target.value as LeagueType)}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
                    >
                      {availableMetaLeagues.map((lg) => (
                        <option key={lg} value={lg}>
                          {formatLeagueDisplayLabel(lg)}
                        </option>
                      ))}
                    </select>
                    {appCombatMode !== 'show6' && (
                      <>
                        {!eloEditorOpen ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEloDraft(effectiveUserElo !== null ? String(effectiveUserElo) : '');
                              setEloEditorOpen(true);
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                              effectiveUserElo !== null
                                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-400/50'
                            }`}
                            title="Click to set your current GBL rating (300–3800) or clear for Unranked < R20"
                          >
                            {effectiveUserElo !== null ? `🎯 ELO: ${effectiveUserElo}` : '🎯 ELO: Unranked (< R20)'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-slate-950 border border-amber-400/60 rounded-lg px-2 py-0.5">
                            <input
                              type="number"
                              min={300}
                              max={3800}
                              value={eloDraft}
                              onChange={(e) => setEloDraft(e.target.value)}
                              placeholder="300–3800"
                              className="w-20 bg-transparent text-xs font-mono text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const parsed = sanitizeUserEloWeb(eloDraft);
                                if (onChangeCurrentUserElo) onChangeCurrentUserElo(parsed);
                                else {
                                  setCurrentUserEloWeb(parsed);
                                  setLocalUserElo(parsed);
                                }
                                setEloEditorOpen(false);
                              }}
                              className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (onChangeCurrentUserElo) onChangeCurrentUserElo(null);
                                else {
                                  setCurrentUserEloWeb(null);
                                  setLocalUserElo(null);
                                }
                                setEloDraft('');
                                setEloEditorOpen(false);
                              }}
                              className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold"
                            >
                              Clear
                            </button>
                          </span>
                        )}
                        {metaTabScope === 'season' && (
                          <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[10.5px] font-mono">
                            🌐 Personal {Math.round(blendedDist.wHist * 100)}%
                            {(blendedDist.gblLogWeightPct || 0) > 0
                              ? ` • GBL Log (${blendedDist.gblLogEloRangeLabel || 'Band'}): ${blendedDist.gblLogWeightPct}%`
                              : ''}
                            {' '}• Crowd{' '}
                            {blendedDist.crowdMatchCount
                              ? `(${blendedDist.crowdTargetElo ? `ELO ${blendedDist.crowdTargetElo}` : 'All ELOs'}): ${blendedDist.crowdWeightPct || 0}% (${blendedDist.crowdMatchCount})`
                              : '0%'} • PvPoke {blendedDist.pvpokeWeightPct ?? Math.max(0, Math.round(blendedDist.wMeta * 100) - (blendedDist.crowdWeightPct || 0) - (blendedDist.gblLogWeightPct || 0))}%
                          </span>
                        )}
                      </>
                    )}
                    {appCombatMode !== 'show6' && (
                      <span className="px-2 py-0.5 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200 text-[10.5px] font-mono">
                        🔗 Limited Cup Same-CP Start Fade: {activeStdBlendPct}% {sameCpStdLeague} • Decay λ={activeStdDecay} ({activeStdDecay === 0.10 ? 'Fast' : activeStdDecay === 0.06 ? 'Std' : 'Slow'})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setMetaTabScope('season')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        metaTabScope === 'season'
                          ? 'bg-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🌐 Current Season (AI &amp; Builder)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetaTabScope('last25')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        metaTabScope === 'last25'
                          ? 'bg-amber-500 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🔬 Last 25
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetaTabScope('last50')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        metaTabScope === 'last50'
                          ? 'bg-amber-500 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🔬 Last 50
                    </button>
                  </div>
                </div>
                {appCombatMode !== 'show6' && gblEloJumpNotice && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px]">
                    <span>⚠️ {gblEloJumpNotice}</span>
                    {onDismissGblEloJumpNotice && (
                      <button
                        type="button"
                        onClick={onDismissGblEloJumpNotice}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Collapsible Meta Tuning Drawer (Default Collapsed so Meta Cores & Pokemon are immediately visible) */}
              {isMetaSettingsOpen && (
                <div className="bg-slate-900 border border-sky-500/40 rounded-2xl p-5 shadow-2xl space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-sky-300">
                        ⚙️ Mode-Independent Meta Weighting &amp; GBL Blind 3 Limited Cup Standard-League Blend
                      </h3>
                      <p className="text-xs text-slate-400">
                        Tune how heavily Battle Logs, PvPoke Rankings, GBL Blind 3 Same-CP Standard League Logs, and Show 6 Spreadsheets weight into your Current Season meta.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (appCombatMode === 'show6') {
                          handleChangeShow6UsageWeightPct(70);
                          setShow6RecencyDecay(0.04);
                          try {
                            localStorage.setItem('gbl_show6_recency_decay_lambda', '0.04');
                          } catch {}
                        } else {
                          if (onUpdateGblLogWeightCapPct) {
                            onUpdateGblLogWeightCapPct(58);
                          } else {
                            setGblLogWeightCapPct(58);
                            try {
                              localStorage.setItem('gbl_meta_log_weight_cap_pct', '58');
                            } catch {}
                          }
                          setGblRecencyDecay(0.04);
                          setLimitedStdBlendPctGbl(50);
                          setLimitedStdDecayGbl(0.10);
                          try {
                            localStorage.setItem('gbl_meta_recency_decay_lambda', '0.04');
                            localStorage.setItem('gbl_limited_std_blend_pct_gbl_v601', '50');
                            localStorage.setItem('gbl_limited_std_decay_gbl_v601', '0.10');
                          } catch {}
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold shrink-0 transition"
                      title="Reset Meta weighting and decay presets to defaults"
                    >
                      ↺ Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Mode-Specific Log Cap & Recency Decay */}
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white">
                          {appCombatMode === 'show6'
                            ? `🏛️ Show 6 Sheet Weight: ${show6UsageWeightPct}%`
                            : `🛡️ Personal Cap (Weibull S-Curve): ${gblLogWeightCapPct}%`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-sky-400">
                            {appCombatMode === 'show6' ? 'Sheet vs PvPoke' : '50–75% Cap • ≥10% PvPoke Floor'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (appCombatMode === 'show6') {
                                handleChangeShow6UsageWeightPct(70);
                              } else if (onUpdateGblLogWeightCapPct) {
                                onUpdateGblLogWeightCapPct(58);
                              } else {
                                setGblLogWeightCapPct(58);
                                try {
                                  localStorage.setItem('gbl_meta_log_weight_cap_pct', '58');
                                } catch {}
                              }
                            }}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition ${
                              (appCombatMode === 'show6' ? show6UsageWeightPct === 70 : gblLogWeightCapPct === 58)
                                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                            }`}
                            title={
                              appCombatMode === 'show6'
                                ? 'Reset Show 6 Sheet weight to Auto default (70%)'
                                : 'Reset Personal Log Cap to Auto default (58%)'
                            }
                          >
                            Auto ({appCombatMode === 'show6' ? '70%' : '58%'})
                          </button>
                        </div>
                      </div>
                      {appCombatMode === 'show6' ? (
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={show6UsageWeightPct}
                          onChange={(e) => handleChangeShow6UsageWeightPct(Number(e.target.value))}
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      ) : (
                        <input
                          type="range"
                          min={50}
                          max={75}
                          step={1}
                          value={Math.min(75, Math.max(50, gblLogWeightCapPct))}
                          onChange={(e) => {
                            const v = Math.min(75, Math.max(50, Number(e.target.value)));
                            if (onUpdateGblLogWeightCapPct) {
                              onUpdateGblLogWeightCapPct(v);
                            } else {
                              setGblLogWeightCapPct(v);
                              try {
                                localStorage.setItem('gbl_meta_log_weight_cap_pct', String(v));
                              } catch {}
                            }
                          }}
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-xs font-bold text-slate-300">Recent vs. Old Battle Decay:</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {[0, 0.02, 0.04, 0.07, 0.12].map((lam) => {
                            const curLam = appCombatMode === 'show6' ? show6RecencyDecay : gblRecencyDecay;
                            const isSelected = Math.abs(curLam - lam) < 0.005;
                            const label =
                              lam === 0
                                ? 'Flat 0'
                                : lam === 0.02
                                  ? 'Slow (0.02)'
                                  : lam === 0.04
                                    ? 'Std (0.04)'
                                    : lam === 0.07
                                      ? 'Fast (0.07)'
                                      : 'Ultra (0.12)';
                            return (
                              <button
                                key={lam}
                                type="button"
                                onClick={() => {
                                  if (appCombatMode === 'show6') {
                                    setShow6RecencyDecay(lam);
                                    try {
                                      localStorage.setItem('gbl_show6_recency_decay_lambda', String(lam));
                                    } catch {}
                                  } else {
                                    setGblRecencyDecay(lam);
                                    try {
                                      localStorage.setItem('gbl_meta_recency_decay_lambda', String(lam));
                                    } catch {}
                                  }
                                }}
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition ${
                                  isSelected
                                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                    : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* GBL Blind 3 Only: Limited Cup Same-CP Standard League Blending (Default 50% Start Fade & Fast 0.10 Decay) */}
                    {appCombatMode !== 'show6' ? (
                      <div className="p-4 rounded-xl bg-slate-950 border border-purple-500/40 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-purple-300">
                            🏆 GBL Blind 3: Limited Cup Same-CP Std Blend ({activeStdBlendPct}% Start Fade)
                          </span>
                          <span className="text-[10px] font-mono text-purple-200">
                            GBL3 Def: 50% Start / Fast
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Gives you a head start in GBL Limited Cups (e.g., Halloween Cup or Mega Great vs. regular <strong>{sameCpStdLeague}</strong>) by blending eligible species from your Standard League logs starting at <strong>{activeStdBlendPct}%</strong> (at 0 cup battles) and fading out as cup logs accumulate.
                        </p>
                        <input
                          type="range"
                          min={0}
                          max={75}
                          step={5}
                          value={activeStdBlendPct}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setLimitedStdBlendPctGbl(v);
                            try {
                              localStorage.setItem('gbl_limited_std_blend_pct_gbl_v601', String(v));
                            } catch {}
                          }}
                          className="w-full accent-purple-400 cursor-pointer"
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-bold text-slate-300">Standard League Blend Fade-Out Speed:</span>
                          <div className="flex items-center gap-1">
                            {([0.03, 0.06, 0.10] as const).map((kVal) => (
                              <button
                                key={kVal}
                                type="button"
                                onClick={() => {
                                  setLimitedStdDecayGbl(kVal);
                                  try {
                                    localStorage.setItem('gbl_limited_std_decay_gbl_v601', String(kVal));
                                  } catch {}
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                                  activeStdDecay === kVal
                                    ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                                    : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                              >
                                {kVal === 0.03 ? 'Slow (0.03)' : kVal === 0.06 ? 'Std (0.06)' : 'Fast (0.10 Def)'}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/30 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-amber-300">
                            🏛️ Show 6 BF Usage &amp; Cores Blend
                          </span>
                          <span className="text-[10px] font-mono text-amber-200">
                            {show6UsageWeightPct}% Sheet / {100 - show6UsageWeightPct}% PvPoke
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Show 6 mode blends your Show 6 battle logs with imported BF Google Spreadsheet Usage &amp; Most-Used Cores. (Limited Cup Same-CP Standard League Blend is a GBL Blind 3 setting.)
                        </p>
                      </div>
                    )}
                  </div>

                  {/* SUBSECTION A: PvPoke GitHub Limited Metas Selector */}
                  <div className="p-4 rounded-xl bg-slate-950/90 border border-purple-500/40 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-white">
                            🌐 PvPoke GitHub Limited Metas Selector
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 font-mono">
                            GBL Pinned: {pinnedGblMetas.length} • Show 6 Pinned: {pinnedShow6Metas.length}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Pin formats independently for <strong className="text-sky-300">Standard GBL (Blind 3)</strong> and <strong className="text-amber-300">BF (Show 6)</strong>.
                        </p>
                        {pvPokeMetasSyncStatus && (
                          <div className="text-[11px] font-mono text-emerald-400">{pvPokeMetasSyncStatus}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <input
                          type="text"
                          value={limitedMetaSearchQuery}
                          onChange={(e) => setLimitedMetaSearchQuery?.(e.target.value)}
                          placeholder="Search cup (e.g. Fantasy, Retro)..."
                          className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white w-48 sm:w-56"
                        />
                        {onSyncPvPokeLimitedMetas && (
                          <button
                            type="button"
                            onClick={onSyncPvPokeLimitedMetas}
                            disabled={isSyncingPvPokeMetas}
                            className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-extrabold text-xs transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPvPokeMetas ? 'animate-spin' : ''}`} />
                            <span>{isSyncingPvPokeMetas ? 'Syncing Metas...' : '🔄 Sync Metas'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Forced Default Leagues */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-lg bg-slate-900/90 border border-sky-500/30 space-y-1.5">
                        <div className="text-[11px] font-extrabold text-sky-300">
                          🌍 Blind 3 PvP (GBL) — Forced Defaults:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {forcedGblLeagues.map((lg) => (
                            <span
                              key={lg}
                              className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-black font-mono inline-flex items-center gap-1"
                            >
                              <span>🔒</span>
                              <span>{formatLeagueDisplayLabel(lg)}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-900/90 border border-amber-500/30 space-y-1.5">
                        <div className="text-[11px] font-extrabold text-amber-300">
                          🏛️ Show 6 Pick 3 (BF) — Forced Defaults:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {forcedShow6Leagues.map((lg) => (
                            <span
                              key={lg}
                              className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black font-mono inline-flex items-center gap-1"
                            >
                              <span>🔒</span>
                              <span>{formatLeagueDisplayLabel(lg)}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {(['CURRENT', 'UPCOMING', 'RECENT'] as const).map((statusGroup) => {
                      const q = limitedMetaSearchQuery.trim().toLowerCase();
                      const groupFormats = limitedMetaCatalog.filter(
                        (f) =>
                          f.lifecycle === statusGroup &&
                          (!q ||
                            f.id.toLowerCase().includes(q) ||
                            f.title.toLowerCase().includes(q) ||
                            f.cupKey.toLowerCase().includes(q))
                      );
                      if (groupFormats.length === 0) return null;

                      const groupHeader =
                        statusGroup === 'CURRENT'
                          ? {
                              badge: '🟢 CURRENT ROTATION',
                              cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10'
                            }
                          : statusGroup === 'UPCOMING'
                          ? {
                              badge: '🔜 UPCOMING / SCHEDULED',
                              cls: 'text-sky-300 border-sky-500/40 bg-sky-500/10'
                            }
                          : {
                              badge: '🕒 RECENT (≤ 4 WEEKS)',
                              cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                            };

                      return (
                        <div key={statusGroup} className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${groupHeader.cls}`}>
                              {groupHeader.badge} ({groupFormats.length})
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                            {groupFormats.map((fmt) => {
                              const isForcedShow6BF =
                                isCurrentBattleFrontierCup(fmt.title || fmt.label, fmt.cup) && fmt.status === 'CURRENT';
                              const isStandardOpenCup = fmt.cup === 'all';
                              const isPinnedGbl = isStandardOpenCup || pinnedGblMetas.includes(fmt.id);
                              const isPinnedShow6 = isForcedShow6BF || pinnedShow6Metas.includes(fmt.id);
                              const sheetAlias = limitedMetaSheetAliases[fmt.id] || '';
                              const isExpired4w = isExpiredLimitedMeta(fmt);
                              const daysAgo = fmt.lastSeenAt
                                ? Math.max(0, Math.floor((Date.now() - fmt.lastSeenAt) / (24 * 60 * 60 * 1000)))
                                : 0;
                              return (
                                <div
                                  key={fmt.id}
                                  className={`p-2.5 rounded-xl border transition space-y-2 ${
                                    isExpired4w
                                      ? 'bg-rose-950/25 border-rose-500/60'
                                      : isPinnedGbl || isPinnedShow6
                                      ? 'bg-slate-900 border-purple-400/60'
                                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-extrabold text-xs text-white truncate" title={formatLeagueDisplayLabel(fmt.id)}>
                                      <MegaMetaText text={formatLeagueDisplayLabel(fmt.id)} iconHeightPx={11} />
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-400">
                                      cup: <span className="text-purple-300">{fmt.cupKey}</span> • tier:{' '}
                                      <span className="text-sky-300">
                                        {fmt.cp <= 500 ? 'Little' : fmt.cp <= 1500 ? 'GL' : fmt.cp <= 2500 ? 'UL' : 'ML'}
                                      </span>
                                      {fmt.allowMegas ? ' • 🧬 Max 1 Mega' : ''}
                                      {fmt.lifecycle === 'RECENT' && !isExpired4w ? ` • 🕒 ${daysAgo}d ago` : ''}
                                    </div>
                                    {isExpired4w && (
                                      <div className="text-[10px] font-bold text-rose-300 mt-0.5">
                                        ⚠️ Expired (&gt;4w, {daysAgo}d ago) — uncheck to remove
                                      </div>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isStandardOpenCup) {
                                          onNotify?.(`🔒 ${fmt.title.toUpperCase()} is a forced default in Blind 3 PvP.`);
                                          return;
                                        }
                                        onTogglePinnedGblMeta?.(fmt.id);
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                                        isStandardOpenCup
                                          ? 'bg-sky-900/50 text-sky-200 border-sky-400/60 cursor-default'
                                          : isPinnedGbl
                                          ? 'bg-sky-500 text-slate-950 border-sky-300'
                                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-sky-500/50'
                                      }`}
                                    >
                                      {isStandardOpenCup ? '🔒 GBL Forced' : isPinnedGbl ? '✓ GBL Pinned' : '+ Pin GBL'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isForcedShow6BF) {
                                          onNotify?.(`🔒 ${formatLeagueDisplayLabel(fmt.id)} is a forced BF default in Show 6.`);
                                          return;
                                        }
                                        onTogglePinnedShow6Meta?.(fmt.id);
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                                        isForcedShow6BF
                                          ? 'bg-amber-900/50 text-amber-200 border-amber-400/60 cursor-default'
                                          : isPinnedShow6
                                          ? 'bg-amber-500 text-slate-950 border-amber-300'
                                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-amber-500/50'
                                      }`}
                                    >
                                      {isForcedShow6BF
                                        ? '🔒 Show 6 Forced'
                                        : isPinnedShow6
                                        ? '✓ Show 6 Pinned'
                                        : '+ Pin Show 6'}
                                    </button>
                                  </div>

                                  {isPinnedShow6 && (
                                    <div className="pt-1 border-t border-slate-800/80 space-y-1">
                                      <label className="block text-[9.5px] font-bold text-amber-300">
                                        Optional BF Sheet Keyword:
                                      </label>
                                      <input
                                        type="text"
                                        value={sheetAlias}
                                        onChange={(e) => onUpdateLimitedMetaSheetAlias?.(fmt.id, e.target.value)}
                                        placeholder="e.g. Retro, Fantasy, Great..."
                                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-white font-mono"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* SUBSECTION B: GO Battle Log Importer, BF Show 6 Sheets & PvPoke Live DB Status */}
                  {appCombatMode !== 'show6' && (() => {
                    const storedGblMap = getStoredGoBattleLogSnapshotsWeb();
                    const activeGblList = Object.values(storedGblMap).filter(
                      (s) => s && !s.deleted && (Number(s.sampleSizeEstimate) || 0) > 0
                    );
                    const leagueSpan = getCachedGblRankedEloSpanForLeagueWeb(activeMetaLg);
                    const totalSamples = activeGblList.reduce((sum, s) => sum + (Number(s.sampleSizeEstimate) || 0), 0);
                    const triggerDownload = (content: string, filename: string, mime: string) => {
                      const blob = new Blob([content], { type: mime });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = filename;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    };
                    return (
                      <div className="p-4 rounded-xl bg-slate-950/90 border border-emerald-500/35 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <span className="text-xs font-extrabold text-emerald-300 block">
                              📊 GO Battle Log ELO Meta Importer (4-Tier Fusion)
                            </span>
                            <span className="text-[10.5px] text-slate-400 block">
                              Synced privately via your D1 Vault — never shared publicly or aggregated into Crowd ELO.
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-[10px] font-bold font-mono shrink-0">
                            {activeGblList.length} Snapshots ({Math.round(totalSamples)} weighted)
                            {leagueSpan ? ` • ${leagueSpan[0]}–${leagueSpan[1]}` : ''}
                          </span>
                        </div>
                        <input
                          ref={gblImportFileInputRef}
                          type="file"
                          accept=".json,.csv,application/json,text/csv"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const text = typeof reader.result === 'string' ? reader.result : '';
                              const parsed = parseGoBattleLogImportContent(text);
                              if (parsed.error || parsed.importedCount <= 0) {
                                onNotify?.(`⚠️ Import failed: ${parsed.error || 'No valid snapshots found'}`);
                                return;
                              }
                              saveGoBattleLogSnapshotsWeb(parsed.snapshots, { touchUpdatedAt: true });
                              onMetaSnapshotsChanged?.();
                              onNotify?.(`📥 Imported ${parsed.importedCount} GO Battle Log snapshot(s)!`);
                            };
                            reader.readAsText(file);
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => gblImportFileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer"
                          >
                            📥 Import JSON / CSV
                          </button>
                          <button
                            type="button"
                            disabled={activeGblList.length === 0}
                            onClick={() => {
                              const json = exportGoBattleLogSnapshotsToJson();
                              triggerDownload(json, 'gobattlelog_meta_snapshots.json', 'application/json');
                              onNotify?.('📤 Exported GO Battle Log JSON snapshots.');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-bold transition cursor-pointer"
                          >
                            📤 Export JSON
                          </button>
                          <button
                            type="button"
                            disabled={activeGblList.length === 0}
                            onClick={() => {
                              const csv = exportGoBattleLogSnapshotsToCsv();
                              triggerDownload(csv, 'gobattlelog_meta_snapshots.csv', 'text/csv');
                              onNotify?.('📤 Exported GO Battle Log CSV snapshots.');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-bold transition cursor-pointer"
                          >
                            📤 Export CSV
                          </button>
                          <button
                            type="button"
                            disabled={activeGblList.length === 0}
                            onClick={() => {
                              clearGoBattleLogSnapshotsWeb();
                              onMetaSnapshotsChanged?.();
                              onNotify?.('🗑️ Cleared GO Battle Log snapshots (3-tier fallback active).');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-900/60 hover:bg-rose-800/80 disabled:opacity-40 text-rose-200 text-xs font-bold transition cursor-pointer"
                          >
                            🗑️ Clear Snapshots
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* BF Show 6 Google Sheets Importer */}
                    {(() => {
                      const glMons = (BATTLE_FRONTIER_USAGE_MAP['Battle Frontier (Great)'] || []).length;
                      const glCores = (BATTLE_FRONTIER_CORES_MAP['Battle Frontier (Great)'] || []).length;
                      const specMons = (BATTLE_FRONTIER_USAGE_MAP['Battle Frontier (Spectral)'] || []).length;
                      const specCores = (BATTLE_FRONTIER_CORES_MAP['Battle Frontier (Spectral)'] || []).length;
                      const caulMons = (BATTLE_FRONTIER_USAGE_MAP['Battle Frontier (Cauldron)'] || []).length;
                      const caulCores = (BATTLE_FRONTIER_CORES_MAP['Battle Frontier (Cauldron)'] || []).length;
                      const mlMons = (BATTLE_FRONTIER_USAGE_MAP['Battle Frontier (Master)'] || []).length;
                      const mlCores = (BATTLE_FRONTIER_CORES_MAP['Battle Frontier (Master)'] || []).length;
                      const totalMons = glMons + specMons + caulMons + mlMons;
                      const totalCores = glCores + specCores + caulCores + mlCores;
                      return (
                        <div className="p-4 rounded-xl bg-slate-950/90 border border-amber-500/35 space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div>
                              <span className="text-xs font-extrabold text-amber-300 block">
                                🏛️ BF Show 6 Meta Usage &amp; Cores Google Sheets
                              </span>
                              {bfSheetSyncStatus && (
                                <span className="text-[10.5px] text-emerald-400 font-mono block">
                                  {bfSheetSyncStatus}
                                </span>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[10px] font-bold font-mono shrink-0">
                              {totalMons} Mons • {totalCores} Cores
                            </span>
                          </div>
                          <div className="space-y-2 text-xs">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-1">
                                1. BF Meta Usage Sheet Link:
                              </label>
                              <input
                                type="text"
                                value={bfUsageSheetUrl}
                                onChange={(e) => setBfUsageSheetUrl?.(e.target.value)}
                                placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=..."
                                className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl px-2.5 py-1.5 text-[11px] text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-1">
                                2. BF Most-Used Cores Sheet Link:
                              </label>
                              <input
                                type="text"
                                value={bfCoresSheetUrl}
                                onChange={(e) => setBfCoresSheetUrl?.(e.target.value)}
                                placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=..."
                                className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl px-2.5 py-1.5 text-[11px] text-white font-mono"
                              />
                            </div>
                            {onSyncBattleFrontierSheets && (
                              <button
                                type="button"
                                onClick={onSyncBattleFrontierSheets}
                                disabled={isSyncingBfSheets}
                                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 transition cursor-pointer"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingBfSheets ? 'animate-spin' : ''}`} />
                                <span>
                                  {isSyncingBfSheets ? 'Importing BF Sheets...' : '📥 Save Links & Import BF Sheets'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* PvPoke Live Database Status */}
                    {dbTelemetry && (
                      <div className="p-4 rounded-xl bg-slate-950/90 border border-sky-500/35 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <span className="text-xs font-extrabold text-sky-300 block">
                              🌐 PvPoke Live Database &amp; Rankings ({dbTelemetry.selectedLeagues.length} Leagues)
                            </span>
                            {lastSyncedAt && (
                              <span className="text-[10.5px] font-mono text-emerald-400 block">
                                Last Synced: {lastSyncedAt}
                              </span>
                            )}
                          </div>
                          {onManualPvPokeSync && (
                            <button
                              type="button"
                              onClick={onManualPvPokeSync}
                              disabled={isSyncingPvPoke}
                              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPvPoke ? 'animate-spin' : ''}`} />
                              <span>{isSyncingPvPoke ? 'Syncing...' : 'Sync PvPoke'}</span>
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-center text-[10px] font-mono">
                          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                            <span className="text-slate-400 block text-[9px]">GameMaster</span>
                            <strong className="text-white text-xs">{dbTelemetry.gmCount}</strong>
                          </div>
                          {dbTelemetry.selectedLeagues.map((lg) => (
                            <div key={lg.key} className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                              <span className="text-sky-400 block text-[9px] truncate" title={lg.key}>
                                <MegaMetaText text={lg.shortLabel} iconHeightPx={10} />
                              </span>
                              <strong className="text-white text-xs">{lg.count}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* v10.20: Live 24h / 72h Micro-Meta Shift Radar, Signal Confidence, Season Transition & Pocket Team Re-Ranker */}
              {appCombatMode !== 'show6' &&
                (() => {
                  const radar = computeMicroMetaShiftRadar({
                    league: activeMetaLg,
                    seasonBounds: activeSeasonBounds,
                    battleLogs,
                    savedPresets,
                    windowHours: radarWindowHours,
                    transitionModeOverride: radarTransitionOverride,
                    includeArchived: radarIncludeArchived,
                    crowdSnapshot,
                    userElo: effectiveUserElo
                  });
                  const confBadge =
                    radar.signalConfidence === 'HIGH_SIGNAL'
                      ? { label: `🟢 High Signal (N=${radar.nEffTotal})`, cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' }
                      : radar.signalConfidence === 'EARLY_ROTATION'
                      ? { label: `🟡 Early Rotation (N=${radar.nEffTotal})`, cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200' }
                      : { label: `⚪ Prior-Anchored (N=${radar.nEffTotal})`, cls: 'bg-slate-800 border-slate-600 text-slate-300' };

                  return (
                    <div className="bg-slate-900/95 border border-purple-500/40 rounded-2xl p-4 shadow-xl space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-b border-slate-800 pb-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-purple-300">
                              🔥 Live {radar.windowHours}h Micro-Meta Shift Radar ({formatLeagueDisplayLabel(activeMetaLg)})
                            </span>
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-black ${confBadge.cls}`}>
                              {confBadge.label}
                            </span>
                            {radar.isSeasonClampedEarly && (
                              <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-bold">
                                🆕 Season-Clamped (Day {Math.max(1, Math.ceil(radar.seasonAgeDays))})
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black">
                              {isProOrVip ? '🏆 PRO ACTIVE' : '🔒 PRO FEATURE'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Strictly clamped inside {activeSeasonBounds.name} (Personal K={radar.windowHours === 24 ? 10 : 15} • GBL Log K={radar.windowHours === 24 ? 25 : 40} • Crowd K={radar.windowHours === 24 ? 40 : 60})
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          {([24, 72] as const).map((h) => (
                            <button
                              key={`rad-win-${h}`}
                              type="button"
                              onClick={() => setRadarWindowHours(h)}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                                radarWindowHours === h
                                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                  : 'bg-slate-950 border-slate-700 text-slate-400'
                              }`}
                            >
                              {h}h
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setRadarTransitionOverride((prev) => !(prev ?? radar.isTransitionAutoDefault))}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                              radar.transitionModeActive
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                                : 'bg-slate-950 border-slate-700 text-slate-400'
                            }`}
                            title="Auto Days 1–14: compares live window vs Day-1 New-Season PvPoke Rebalance Prior"
                          >
                            🌱 Season Transition {radar.transitionModeActive ? 'ON' : 'OFF'}
                          </button>
                          {isProOrVip && (
                            <button
                              type="button"
                              onClick={() => setRadarIncludeArchived((prev) => !prev)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                                radarIncludeArchived
                                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                  : 'bg-slate-950 border-slate-700 text-slate-400'
                              }`}
                              title="Scan 📦 Archived teams for new-season buffs & revival"
                            >
                              📦 Include Archived
                            </button>
                          )}
                        </div>
                      </div>

                      {!isProOrVip ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/75 border border-slate-800 rounded-xl p-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">
                              ▲ {radar.risingSpecies.length} Rising
                            </span>
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold">
                              ▼ {radar.fallingSpecies.length} Falling
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold">
                              🌶️ {radar.breakoutCores.length} Breakout Cores
                            </span>
                            <span className="text-slate-400 text-[11px]">
                              Upgrade to view live surge deltas, re-ranked saved teams &amp; Top-10 Core Completer.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenMembershipModal?.()}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shrink-0 cursor-pointer"
                          >
                            🔒 Unlock Radar &amp; Core Completer (Pro)
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                            <div className="bg-slate-950/80 border border-emerald-500/30 rounded-xl p-2.5 space-y-1.5">
                              <div className="text-[11px] font-extrabold text-emerald-300">▲ Rising ({radar.windowHours}h)</div>
                              {radar.risingSpecies.length === 0 ? (
                                <p className="text-[10.5px] text-slate-500">No strong risers yet in current window.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {radar.risingSpecies.slice(0, 6).map((sp) => (
                                    <span
                                      key={`rise-${sp.name}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold"
                                    >
                                      <PokemonSprite name={sp.name} size={14} />
                                      <span>{sp.name}</span>
                                      <span className="font-mono">+{sp.deltaPct}%</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="bg-slate-950/80 border border-rose-500/30 rounded-xl p-2.5 space-y-1.5">
                              <div className="text-[11px] font-extrabold text-rose-300">▼ Falling ({radar.windowHours}h)</div>
                              {radar.fallingSpecies.length === 0 ? (
                                <p className="text-[10.5px] text-slate-500">No sharp drops yet in current window.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {radar.fallingSpecies.slice(0, 6).map((sp) => (
                                    <span
                                      key={`fall-${sp.name}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[10px] font-bold"
                                    >
                                      <PokemonSprite name={sp.name} size={14} />
                                      <span>{sp.name}</span>
                                      <span className="font-mono">{sp.deltaPct}%</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-2.5 space-y-1.5">
                              <div className="text-[11px] font-extrabold text-amber-300">🌶️ Breakout Cores</div>
                              {radar.breakoutCores.length === 0 ? (
                                <p className="text-[10.5px] text-slate-500">Log battles or sync GBL Log to spot emerging duos.</p>
                              ) : (
                                <div className="space-y-1">
                                  {radar.breakoutCores.slice(0, 4).map((c) => (
                                    <div key={`bc-${c.oppA}-${c.oppB}`} className="flex items-center justify-between text-[10px] text-slate-200">
                                      <span className="truncate font-semibold">{c.oppA} + {c.oppB}</span>
                                      <span className="font-mono text-amber-300 font-bold shrink-0">+{c.deltaPct}%</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Saved Team Pocket Re-Ranker */}
                          {radar.rankedPresets.length > 0 && (
                            <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-3 space-y-2">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-[11px] font-extrabold text-sky-300">
                                  🛡️ Saved Teams Ranked for {radar.transitionModeActive ? 'Season Transition' : `Live ${radar.windowHours}h Shift`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenMicroMetaCompleter?.({
                                      league: activeMetaLg,
                                      mode: 'MICRO_SHIFT',
                                      sourcePreset: null,
                                      windowHours: radarWindowHours,
                                      transitionMode: radar.transitionModeActive
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  🧩 Complete Any 1–2 Pokémon
                                </button>
                              </div>
                              <div className="space-y-1.5">
                                {radar.rankedPresets.slice(0, 4).map((rp, idx) => {
                                  const dStr = rp.deltaCoreBr >= 0 ? `+${rp.deltaCoreBr}` : `${rp.deltaCoreBr}`;
                                  const triagePill =
                                    rp.triageStatus === 'READY'
                                      ? { label: '✅ Ready', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
                                      : rp.triageStatus === 'REBALANCE_HIT'
                                      ? { label: '🚨 Hit', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/40' }
                                      : { label: '🔧 Tweak', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' };
                                  return (
                                    <div
                                      key={`rp-${rp.preset.id}`}
                                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                                    >
                                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                        <span className="font-mono font-bold text-amber-400">#{idx + 1}</span>
                                        <span className="font-extrabold text-white truncate">{rp.preset.name}</span>
                                        {rp.preset.isArchived && (
                                          <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 text-[9.5px] font-bold">
                                            📦 Archived
                                          </span>
                                        )}
                                        <span className={`px-1.5 py-0.2 rounded border text-[9.5px] font-bold ${triagePill.cls}`}>
                                          {triagePill.label}
                                        </span>
                                        <span className="font-mono text-sky-300 font-bold">
                                          Core {rp.targetCoreBr} ({dStr})
                                        </span>
                                        <span className="text-[10px] text-rose-300">
                                          ⚠️ Weakest: {rp.weakestSlotName}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenMicroMetaCompleter?.({
                                            league: activeMetaLg,
                                            mode: 'MICRO_SHIFT',
                                            sourcePreset: rp.preset,
                                            windowHours: radarWindowHours,
                                            transitionMode: radar.transitionModeActive
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-extrabold shrink-0 cursor-pointer"
                                      >
                                        🧩 Adapt Team
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* v7.00 / v10.20: Personal Nemesis & Blind-Spot Meta Analyzer Card (In-Season 7d / 14d) */}
              {(() => {
                const nemProf = detectSeasonNemesisProfile({
                  league: activeMetaLg,
                  seasonBounds: activeSeasonBounds,
                  battleLogs,
                  windowDays: nemWindowDays
                });
                const topNemeses = nemProf.topNemesisThreats.slice(0, 3);

                return (
                  <div className="bg-indigo-950/50 border border-amber-500/40 rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-amber-300">
                          🎯 Personal Nemesis &amp; Blind-Spot Meta Analyzer ({formatLeagueDisplayLabel(activeMetaLg)})
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black">
                          {isProOrVip ? '🏆 PRO ACTIVE' : '🔒 PRO FEATURE'}
                        </span>
                        <div className="inline-flex items-center gap-1 ml-1">
                          {([7, 14] as const).map((d) => (
                            <button
                              key={`nem-d-${d}`}
                              type="button"
                              onClick={() => setNemWindowDays(d)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                                nemWindowDays === d
                                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {d}d
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-slate-200">
                        {topNemeses.length === 0
                          ? `Log at least 2 current-season battles against repeated opponents in ${formatLeagueDisplayLabel(activeMetaLg)} (last ${nemWindowDays}d) to isolate Nemesis threats, or open the Nemesis Adapter to pick 1–3 manually.`
                          : topNemeses
                              .map((n, i) => {
                                const tot = n.wins + n.losses;
                                const lossPct = Math.round((n.losses * 100) / Math.max(1, tot));
                                const bmfTag = n.meanBmf !== null ? ` • BMF ${n.meanBmf}%` : '';
                                return `#${i + 1} ${n.name} (${n.wins}W-${n.losses}L • ${lossPct}% Loss${bmfTag})`;
                              })
                              .join('  •  ')}
                      </p>
                      {nemProf.losingCores.length > 0 && (
                        <p className="text-[10.5px] text-rose-300">
                          Losing Trios/Cores: {nemProf.losingCores.slice(0, 2).map((c) => `${c.species.join('/')} (${c.wins}-${c.losses})`).join(' • ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isProOrVip) {
                          if (onOpenMembershipModal) onOpenMembershipModal();
                          return;
                        }
                        if (onOpenMicroMetaCompleter) {
                          onOpenMicroMetaCompleter({
                            league: activeMetaLg,
                            mode: 'NEMESIS',
                            nemesisWindowDays: nemWindowDays,
                            nemesisNames: topNemeses.map((n) => n.name)
                          });
                        } else if (onBuildAntiNemesisTeam) {
                          onBuildAntiNemesisTeam(
                            activeMetaLg,
                            topNemeses.map((n) => n.name)
                          );
                        }
                      }}
                      className={`px-4 py-2 rounded-xl font-extrabold text-xs shrink-0 transition shadow-lg cursor-pointer ${
                        isProOrVip
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      {isProOrVip
                        ? '😈 Open in Nemesis Adapter'
                        : '🔒 Unlock 😈 Nemesis Adapter (Pro)'}
                    </button>
                  </div>
                );
              })()}

              {/* Side-by-Side: Top Personalized Meta Cores & Top Personalized Meta Pokémon */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left 5 Cols: Top Personalized Meta Cores */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div>
                      <h3 className="text-sm font-extrabold text-amber-300">
                        🔥 Top Personalized Meta Cores ({activeMetaLg})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {metaTabScope === 'season'
                          ? 'Drives Live AI Backline Prediction & Team Builder Core Breakers'
                          : `Empirical Opponent Pairs in ${metaTabScope === 'last25' ? 'Last 25' : 'Last 50'} Battles`}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200">
                      {topCores.length} Cores
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {topCores.map((core, idx) => {
                      const matchesA = findMatchingBuiltPokemon(builtPokemonRoster, core.monA, activeMetaLg);
                      const matchesB = findMatchingBuiltPokemon(builtPokemonRoster, core.monB, activeMetaLg);
                      const coreBuiltCount = (matchesA.length > 0 ? 1 : 0) + (matchesB.length > 0 ? 1 : 0);
                      return (
                        <div
                          key={`${core.monA}-${core.monB}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-amber-400">#{idx + 1}</span>
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <PokemonSprite name={core.monA} size={20} />
                              <PokemonSprite name={core.monB} size={20} />
                            </span>
                            <span className="font-extrabold text-white truncate">
                              {core.monA} + {core.monB}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {coreBuiltCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onInspectBuiltInIvLab?.(matchesA.length > 0 ? core.monA : core.monB, activeMetaLg)
                                }
                                title={`Click to inspect built ${matchesA.length > 0 ? core.monA : core.monB} in IV Lab`}
                                className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold border transition cursor-pointer ${
                                  coreBuiltCount === 2
                                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 hover:bg-emerald-500/30'
                                    : 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200 hover:bg-indigo-500/30'
                                }`}
                              >
                                📦 {coreBuiltCount}/2 Built
                              </button>
                            )}
                            <span className="text-[10.5px] font-mono text-sky-300">
                              {core.count > 0 ? `Seen ${core.count}×` : 'Blended Core'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right 7 Cols: Top Personalized Meta Pokémon */}
                {(() => {
                  const builtMatchesMap = new Map<string, BuiltPokemonEntry[]>();
                  let totalBuiltInMeta = 0;
                  blendedMetaList.forEach((entry) => {
                    const matches = findMatchingBuiltPokemon(builtPokemonRoster, entry.name, activeMetaLg);
                    builtMatchesMap.set(entry.name, matches);
                    if (matches.length > 0) totalBuiltInMeta++;
                  });
                  const indexedMetaRows = blendedMetaList
                    .map((entry, idx) => ({ entry, idx, builtMatches: builtMatchesMap.get(entry.name) || [] }))
                    .filter((row) => !showBuiltOnly || row.builtMatches.length > 0);
                  return (
                    <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div>
                          <h3 className="text-sm font-extrabold text-sky-300">
                            👑 Top Personalized Meta Pokémon ({activeMetaLg})
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Ranked by{' '}
                            {metaTabScope === 'season'
                              ? 'Current Season Blended Meta Share (Logs + Same-CP Std + PvPoke)'
                              : 'Empirical Appearance Frequency'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowBuiltOnly((prev) => !prev)}
                            title="Filter meta rankings to species you have built & synced in IV Lab"
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                              showBuiltOnly
                                ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow'
                                : 'bg-slate-950 hover:bg-slate-800 border-indigo-400/50 text-indigo-200'
                            }`}
                          >
                            📦 {showBuiltOnly ? 'Built Only ON' : 'Built Only'} ({totalBuiltInMeta})
                          </button>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200">
                            {scopedLogs.length} Logged Battles
                          </span>
                        </div>
                      </div>
                      {indexedMetaRows.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 text-center">
                          No built Pokémon matched in {activeMetaLg} yet. Save your built copies in <strong>⚖️ IV Lab</strong> or disable <strong>📦 Built Only</strong>.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[520px] overflow-y-auto pr-1">
                          {indexedMetaRows.map(({ entry, idx, builtMatches }) => {
                            const bestBuilt = builtMatches[0] || null;
                            return (
                              <div
                                key={entry.name}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                                  bestBuilt
                                    ? 'bg-slate-950 border-emerald-500/35'
                                    : 'bg-slate-950 border-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono font-bold text-sky-400">#{idx + 1}</span>
                                  <PokemonSprite name={entry.name} size={22} />
                                  <div className="min-w-0">
                                    <span className="font-extrabold text-white truncate block">{entry.name}</span>
                                    {bestBuilt && (
                                      <button
                                        type="button"
                                        onClick={() => onInspectBuiltInIvLab?.(entry.name, activeMetaLg)}
                                        title={`Inspect ${entry.name} (${bestBuilt.ivs} • ${bestBuilt.cp} CP) in IV Lab`}
                                        className="mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[9.5px] font-mono font-bold text-emerald-300 transition cursor-pointer truncate max-w-full block text-left"
                                      >
                                        📦 {bestBuilt.ivs} • {bestBuilt.cp} CP
                                        {builtMatches.length > 1 ? ` (+${builtMatches.length - 1})` : ''}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <span className="text-[10.5px] font-mono text-emerald-300 shrink-0">
                                  {(entry.weight * 100).toFixed(1)}% Share
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          );
}
