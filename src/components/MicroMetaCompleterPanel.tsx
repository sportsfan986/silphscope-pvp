import React, { useEffect, useMemo, useState } from 'react';
import { Lock, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  type BuiltPokemonEntry,
  type CoreCompleterResult,
  type LeagueType,
  type MicroMetaBattleLogInput,
  type MicroMetaSeasonBounds,
  type NemesisWindowDays,
  type RadarWindowHours,
  type TargetMetaLensMode,
  type TeamArchetype,
  type TeamMember,
  type TeamPreset,
  buildTargetMetaLens,
  completeCoreTop10,
  detectSeasonNemesisProfile,
  evaluatePreLockSlotImpacts,
  formatLeagueDisplayLabel,
  getPokemonAutocompleteSuggestions,
  getRecommendedMovesForPokemon,
  normalizeLeagueName,
  resolveEffectiveMemberForLeague
} from '../data/gblData';
import { MegaMetaText } from './MegaBadge';
import { PokemonSprite } from './PokemonSprite';

export interface MicroMetaCompleterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialLeague: LeagueType;
  availableLeagues: LeagueType[];
  sourcePreset: TeamPreset | null;
  allPresets: TeamPreset[];
  battleLogs: MicroMetaBattleLogInput[];
  seasonBounds: MicroMetaSeasonBounds;
  currentSeasonId: string;
  builtRoster: BuiltPokemonEntry[];
  currentUserElo: number | null;
  isProOrVip: boolean;
  initialMode?: TargetMetaLensMode;
  initialWindowHours?: RadarWindowHours;
  initialNemesisWindowDays?: NemesisWindowDays;
  initialNemesisNames?: string[];
  initialTransitionMode?: boolean | null;
  onOpenMembershipModal: () => void;
  onInspectInIvLab: (speciesName: string, league: LeagueType) => void;
  onApplySavedTeamUpdate: (params: {
    action: 'UPDATE_IN_PLACE' | 'SAVE_COPY' | 'FORK_NEW_SEASON';
    sourcePreset: TeamPreset | null;
    newLeague: LeagueType;
    orderedMembers: [TeamMember, TeamMember, TeamMember];
    archetype: TeamArchetype;
    archiveSourcePreset: boolean;
    customName?: string;
  }) => void;
}

export function MicroMetaCompleterPanel(props: MicroMetaCompleterPanelProps) {
  const {
    isOpen,
    onClose,
    initialLeague,
    availableLeagues,
    sourcePreset,
    allPresets,
    battleLogs,
    seasonBounds,
    currentSeasonId,
    builtRoster,
    currentUserElo,
    isProOrVip,
    initialMode = 'MICRO_SHIFT',
    initialWindowHours = 72,
    initialNemesisWindowDays = 14,
    initialNemesisNames = [],
    initialTransitionMode = null,
    onOpenMembershipModal,
    onInspectInIvLab,
    onApplySavedTeamUpdate
  } = props;

  const [league, setLeague] = useState<LeagueType>(initialLeague);
  const [mode, setMode] = useState<TargetMetaLensMode>(initialMode);
  const [windowHours, setWindowHours] = useState<RadarWindowHours>(initialWindowHours);
  const [nemesisWindowDays, setNemesisWindowDays] = useState<NemesisWindowDays>(initialNemesisWindowDays);
  const [nemesisFocusPct, setNemesisFocusPct] = useState<number>(65);
  const [transitionOverride, setTransitionOverride] = useState<boolean | null>(initialTransitionMode);
  const [manualNemeses, setManualNemeses] = useState<string[]>(initialNemesisNames.slice(0, 3));
  const [nemSearch, setNemSearch] = useState<string>('');
  const [ownedOnly, setOwnedOnly] = useState<boolean>(false);
  const [customPairMode, setCustomPairMode] = useState<boolean>(!sourcePreset);
  const [customPairNames, setCustomPairNames] = useState<[string, string]>(['', '']);
  const [customPairQuery, setCustomPairQuery] = useState<[string, string]>(['', '']);
  const [lockedSlotIndices, setLockedSlotIndices] = useState<number[]>([0, 1]);
  const [archiveOriginalOnFork, setArchiveOriginalOnFork] = useState<boolean>(true);
  const [simRunNonce, setSimRunNonce] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    setLeague(initialLeague);
    setMode(initialMode);
    setWindowHours(initialWindowHours);
    setNemesisWindowDays(initialNemesisWindowDays);
    setTransitionOverride(initialTransitionMode);
    setManualNemeses(initialNemesisNames.slice(0, 3));
    setCustomPairMode(!sourcePreset);
    setArchiveOriginalOnFork(true);
    setSimRunNonce((n) => n + 1);
  }, [
    isOpen,
    initialLeague,
    initialMode,
    initialWindowHours,
    initialNemesisWindowDays,
    initialTransitionMode,
    initialNemesisNames,
    sourcePreset
  ]);

  const normLeague = normalizeLeagueName(league);

  const hasPriorSeasonLogs = useMemo(() => {
    if (!sourcePreset) return false;
    return battleLogs.some(
      (b) =>
        (Number(b.timestampMs) || 0) < seasonBounds.startMs &&
        (b.presetId === sourcePreset.id ||
          (!b.presetId &&
            Array.isArray(b.userPokemon) &&
            b.userPokemon.length >= 3 &&
            sourcePreset.pokemon.length >= 3 &&
            sourcePreset.pokemon
              .slice(0, 3)
              .every((m, i) => (b.userPokemon?.[i] || '').toLowerCase() === m.name.toLowerCase())))
    );
  }, [sourcePreset, battleLogs, seasonBounds.startMs]);

  const existingForkPreset = useMemo(() => {
    if (!sourcePreset) return null;
    return allPresets.find((p) => p.forkedFromPresetId === sourcePreset.id && !p.isArchived) || null;
  }, [allPresets, sourcePreset]);

  const nemesisProfile = useMemo(
    () =>
      detectSeasonNemesisProfile({
        league: normLeague,
        seasonBounds,
        battleLogs,
        windowDays: nemesisWindowDays
      }),
    [normLeague, seasonBounds, battleLogs, nemesisWindowDays]
  );

  const targetLens = useMemo(
    () =>
      buildTargetMetaLens({
        mode,
        league: normLeague,
        seasonBounds,
        battleLogs,
        windowHours,
        nemesisWindowDays,
        nemesisFocusPct,
        manualNemesisNames: manualNemeses,
        transitionModeOverride: transitionOverride,
        userElo: currentUserElo
      }),
    [mode, normLeague, seasonBounds, battleLogs, windowHours, nemesisWindowDays, nemesisFocusPct, manualNemeses, transitionOverride, currentUserElo]
  );

  const preLockAdvice = useMemo(() => {
    if (!sourcePreset || customPairMode || sourcePreset.pokemon.length < 3) return null;
    return evaluatePreLockSlotImpacts({
      members: sourcePreset.pokemon.slice(0, 3),
      league: normLeague,
      targetLens
    });
  }, [sourcePreset, customPairMode, normLeague, targetLens]);

  useEffect(() => {
    if (preLockAdvice && preLockAdvice.recommendedKeepIndices.length > 0) {
      setLockedSlotIndices(preLockAdvice.recommendedKeepIndices.slice(0, 2));
    }
  }, [preLockAdvice]);

  const lockedMembers: TeamMember[] = useMemo(() => {
    if (!customPairMode && sourcePreset && sourcePreset.pokemon.length >= 3) {
      return lockedSlotIndices
        .filter((i) => i >= 0 && i < 3)
        .slice(0, 2)
        .map((i) => resolveEffectiveMemberForLeague(sourcePreset.pokemon[i], normLeague));
    }
    return customPairNames
      .map((nm, idx) => {
        const clean = nm.trim();
        if (!clean) return null;
        const rec = getRecommendedMovesForPokemon(clean, normLeague);
        if (!rec) return null;
        return {
          id: `cp-lock-${idx}`,
          name: rec.name,
          cp: rec.cp,
          fastMove: rec.fastMove,
          chargedMove1: rec.chargedMove1,
          chargedMove2: rec.chargedMove2,
          ivs: rec.defaultIvs
        } as TeamMember;
      })
      .filter((x): x is TeamMember => Boolean(x));
  }, [customPairMode, sourcePreset, lockedSlotIndices, customPairNames, normLeague]);

  const [completerResult, setCompleterResult] = useState<CoreCompleterResult | null>(null);
  const [isRunningSim, setIsRunningSim] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !isProOrVip || lockedMembers.length === 0) {
      setCompleterResult(null);
      return;
    }
    setIsRunningSim(true);
    const timer = setTimeout(() => {
      try {
        const res = completeCoreTop10({
          lockedMembers,
          league: normLeague,
          targetLens,
          ownedOnly,
          builtRoster,
          activeUserElo: currentUserElo,
          battleLogs,
          baselineTeam: !customPairMode && sourcePreset ? sourcePreset.pokemon.slice(0, 3) : null
        });
        setCompleterResult(res);
      } finally {
        setIsRunningSim(false);
      }
    }, 15);
    return () => clearTimeout(timer);
  }, [isOpen, isProOrVip, lockedMembers, normLeague, targetLens, ownedOnly, builtRoster, currentUserElo, battleLogs, customPairMode, sourcePreset, simRunNonce]);

  if (!isOpen) return null;

  const nemSuggestions =
    nemSearch.trim().length >= 1 ? getPokemonAutocompleteSuggestions(nemSearch, normLeague, 8) : [];
  const pair1Sugg =
    customPairQuery[0].trim().length >= 1 ? getPokemonAutocompleteSuggestions(customPairQuery[0], normLeague, 8) : [];
  const pair2Sugg =
    customPairQuery[1].trim().length >= 1 ? getPokemonAutocompleteSuggestions(customPairQuery[1], normLeague, 8) : [];

  const toggleSlotLock = (idx: number) => {
    setLockedSlotIndices((prev) => {
      if (prev.includes(idx)) {
        return prev.length > 1 ? prev.filter((x) => x !== idx) : prev;
      }
      if (prev.length >= 2) {
        return [prev[1], idx];
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-slate-900 border border-purple-500/40 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                🔥🧩 Micro-Meta Adapter, Nemesis &amp; Top-10 Core Completer
              </h3>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black">
                {isProOrVip ? '🏆 PRO ACTIVE' : '🔒 PRO EXCLUSIVE'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {sourcePreset
                ? `Adapting "${sourcePreset.name}" • Strict Current-Season Clamp • Pass 2 Full 8×3 + Level 2B Sim`
                : 'Build around any 1–2 Pokémon • Strict Current-Season Clamp • Pass 2 Full 8×3 + Level 2B Sim'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {!isProOrVip ? (
            <div className="rounded-2xl border border-amber-500/40 bg-indigo-950/50 p-5 text-center space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-extrabold">
                <Lock className="w-3.5 h-3.5" />
                <span>Legend Pro / VIP Exclusive</span>
              </div>
              <h4 className="text-base font-extrabold text-white">
                Unlock Micro-Meta Shift Radar, Nemesis Adapter, Core Completer &amp; 📦 Archived Teams
              </h4>
              <p className="text-xs text-slate-300 max-w-xl mx-auto leading-relaxed">
                Spot 24h/72h pocket surges and Week-1 season breakouts, evaluate all 3 team slots before locking, counter specific Nemesis leads/threats with a 50%–100% focus slider, and rank Top-10 replacement partners (with your exact 📦 Owned IVs, Best Buddy &amp; Move+ stats).
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMembershipModal();
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg transition cursor-pointer"
              >
                🔒 Upgrade to Legend Pro ($3 Day 15+ Intro / $6 Season)
              </button>
            </div>
          ) : (
            <>
              {/* League & 3-Mode Target Lens Selector */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Target Lens:
                    </span>
                    {(
                      [
                        { id: 'SEASON_4TIER' as const, label: '🌐 4-Tier Season Meta' },
                        { id: 'MICRO_SHIFT' as const, label: `🔥 ${windowHours}h Micro-Meta Shift` },
                        { id: 'NEMESIS' as const, label: '😈 Nemesis Threats' }
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMode(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                          mode === opt.id
                            ? 'bg-purple-600 text-white border-purple-400 shadow'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={league}
                    onChange={(e) => setLeague(e.target.value as LeagueType)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-sky-300 focus:outline-none"
                  >
                    {Array.from(new Set([initialLeague, ...availableLeagues])).map((lg) => (
                      <option key={lg} value={lg}>
                        {formatLeagueDisplayLabel(lg)}
                      </option>
                    ))}
                  </select>
                </div>

                {mode === 'MICRO_SHIFT' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                    <span className="text-slate-400 font-bold">Window:</span>
                    {([24, 72] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setWindowHours(h)}
                        className={`px-2 py-0.5 rounded font-bold border transition cursor-pointer ${
                          windowHours === h
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        {h}h vs 14d
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setTransitionOverride((prev) => !(prev ?? targetLens.transitionModeActive))}
                      className={`px-2.5 py-0.5 rounded font-bold border transition cursor-pointer ${
                        targetLens.transitionModeActive
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title="Compare live in-season window against Day-1 New-Season PvPoke Rebalance Prior"
                    >
                      🌱 Season Transition {targetLens.transitionModeActive ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}

                {mode === 'NEMESIS' && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400">Logs Window:</span>
                        {([7, 14] as const).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setNemesisWindowDays(d)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                              nemesisWindowDays === d
                                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            In-Season {d}d
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 min-w-[220px] flex-1 max-w-sm">
                        <span className="text-[11px] font-bold text-amber-300 shrink-0">
                          Focus: {nemesisFocusPct}% Nemesis / {100 - nemesisFocusPct}% Season
                        </span>
                        <input
                          type="range"
                          min={50}
                          max={100}
                          step={5}
                          value={nemesisFocusPct}
                          onChange={(e) => setNemesisFocusPct(Number(e.target.value))}
                          className="w-full accent-rose-500 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Auto-Detected + Manual 1–3 Nemesis Picker */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-bold text-slate-400">Target Nemeses (1–3):</span>
                      {manualNemeses.map((nm) => (
                        <button
                          key={nm}
                          type="button"
                          onClick={() => setManualNemeses((prev) => prev.filter((x) => x !== nm))}
                          className="px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-rose-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <PokemonSprite name={nm} size={14} />
                          <span>{nm}</span>
                          <span>×</span>
                        </button>
                      ))}
                      {nemesisProfile.topNemesisThreats
                        .filter((t) => !manualNemeses.some((m) => m.toLowerCase() === t.name.toLowerCase()))
                        .slice(0, 4)
                        .map((t) => (
                          <button
                            key={`auto-nem-${t.name}`}
                            type="button"
                            onClick={() => {
                              if (manualNemeses.length < 3) {
                                setManualNemeses((prev) => [...prev, t.name]);
                              }
                            }}
                            className="px-2 py-0.5 rounded-full bg-slate-900 hover:bg-rose-950/60 border border-slate-700 text-slate-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                            title={`Auto-detected: ${t.wins}W-${t.losses}L${t.meanBmf !== null ? ` • Avg BMF ${t.meanBmf}%` : ''}`}
                          >
                            <span>+ {t.name} ({t.wins}-{t.losses})</span>
                          </button>
                        ))}
                    </div>

                    {manualNemeses.length < 3 && (
                      <div className="relative max-w-xs">
                        <input
                          type="text"
                          value={nemSearch}
                          onChange={(e) => setNemSearch(e.target.value)}
                          placeholder="Add manual Nemesis Pokémon (up to 3)..."
                          className="w-full px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white focus:outline-none focus:border-rose-400"
                        />
                        {nemSuggestions.length > 0 && (
                          <div className="absolute left-0 right-0 top-8 z-30 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-h-44 overflow-y-auto divide-y divide-slate-800">
                            {nemSuggestions.map((sg) => (
                              <button
                                key={sg.name}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  if (!manualNemeses.some((x) => x.toLowerCase() === sg.name.toLowerCase())) {
                                    setManualNemeses((prev) => [...prev.slice(0, 2), sg.name]);
                                  }
                                  setNemSearch('');
                                }}
                                className="w-full px-2.5 py-1.5 text-left text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-2"
                              >
                                <PokemonSprite name={sg.name} size={18} />
                                <span className="font-bold">{sg.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pre-Lock Per-Slot Vulnerability Advisor OR Pick Any 2 Pokémon */}
              {sourcePreset && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCustomPairMode(false)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        !customPairMode
                          ? 'bg-sky-600 text-white border-sky-400'
                          : 'bg-slate-900 text-slate-400 border-slate-700'
                      }`}
                    >
                      🛡️ Pre-Lock Slot Impact ({sourcePreset.name})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomPairMode(true)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        customPairMode
                          ? 'bg-sky-600 text-white border-sky-400'
                          : 'bg-slate-900 text-slate-400 border-slate-700'
                      }`}
                    >
                      🧩 Pick Any 1–2 Pokémon
                    </button>
                  </div>
                  {preLockAdvice && !customPairMode && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                        preLockAdvice.triageStatus === 'READY'
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : preLockAdvice.triageStatus === 'REBALANCE_HIT'
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                          : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      }`}
                    >
                      {preLockAdvice.triageStatus === 'READY'
                        ? '✅ Season-Ready'
                        : preLockAdvice.triageStatus === 'REBALANCE_HIT'
                        ? '🚨 Rebalance-Hit'
                        : '🔧 Tweak 1 Slot / Move'}
                    </span>
                  )}
                </div>
              )}

              {preLockAdvice && !customPairMode && sourcePreset && (
                <div className="space-y-2.5">
                  {preLockAdvice.zeroDustQuickFix && (
                    <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-[11px] text-emerald-200">
                        <span className="font-extrabold">✨ {preLockAdvice.zeroDustQuickFix.title}: </span>
                        <span>{preLockAdvice.zeroDustQuickFix.detail}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const fix = preLockAdvice.zeroDustQuickFix!;
                          const ord = fix.proposedMembers.slice(0, 3) as [TeamMember, TeamMember, TeamMember];
                          onApplySavedTeamUpdate({
                            action: hasPriorSeasonLogs ? 'FORK_NEW_SEASON' : 'UPDATE_IN_PLACE',
                            sourcePreset,
                            newLeague: league,
                            orderedMembers: ord,
                            archetype: sourcePreset.archetype || 'ABC',
                            archiveSourcePreset: hasPriorSeasonLogs ? archiveOriginalOnFork : false,
                            customName: hasPriorSeasonLogs ? `${sourcePreset.name} (${currentSeasonId})` : sourcePreset.name
                          });
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                      >
                        ⚡ Apply 0-Dust Fix (+{preLockAdvice.zeroDustQuickFix.deltaCoreBr} BR)
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {preLockAdvice.slots.map((slot) => {
                      const isLocked = lockedSlotIndices.includes(slot.slotIndex);
                      const deltaStr = slot.deltaRoleBr >= 0 ? `+${slot.deltaRoleBr}` : `${slot.deltaRoleBr}`;
                      return (
                        <button
                          key={slot.slotIndex}
                          type="button"
                          onClick={() => toggleSlotLock(slot.slotIndex)}
                          className={`text-left rounded-xl p-3 border transition cursor-pointer space-y-1.5 ${
                            isLocked
                              ? 'bg-emerald-950/30 border-emerald-500/60 shadow'
                              : slot.isMostImpacted
                              ? 'bg-rose-950/30 border-rose-500/60'
                              : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-extrabold uppercase text-slate-400">
                              Slot {slot.slotIndex + 1} • {slot.roleLabel}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9.5px] font-black ${
                                isLocked
                                  ? 'bg-emerald-500/25 text-emerald-200'
                                  : slot.isMostImpacted
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {isLocked ? '✅ Keep (Locked)' : slot.isMostImpacted ? '⚠️ Most Impacted' : 'Swap Out'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <PokemonSprite name={slot.member.name} size={26} />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">{slot.member.name}</div>
                              <div className="text-[10px] font-mono text-slate-300">
                                {slot.targetRoleBr} BR ({deltaStr} vs base)
                              </div>
                            </div>
                          </div>
                          {slot.topDragThreats.length > 0 && (
                            <div className="text-[9.5px] text-rose-300 truncate">
                              Drag: {slot.topDragThreats.map((d) => `${d.opponent} (${d.roleBr})`).join(', ')}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {customPairMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                  {[0, 1].map((idx) => {
                    const q = customPairQuery[idx];
                    const chosen = customPairNames[idx];
                    const suggs = idx === 0 ? pair1Sugg : pair2Sugg;
                    return (
                      <div key={idx} className="space-y-1.5 relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-bold text-slate-400">
                            Locked Pokémon #{idx + 1} {idx === 1 ? '(Optional)' : '(Required)'}
                          </span>
                          {chosen && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomPairNames((prev) =>
                                  idx === 0 ? ['', prev[1]] : [prev[0], '']
                                );
                                setCustomPairQuery((prev) =>
                                  idx === 0 ? ['', prev[1]] : [prev[0], '']
                                );
                              }}
                              className="text-[10px] text-rose-400 hover:text-rose-300 font-bold"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={chosen || q}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomPairNames((prev) => (idx === 0 ? ['', prev[1]] : [prev[0], '']));
                            setCustomPairQuery((prev) => (idx === 0 ? [val, prev[1]] : [prev[0], val]));
                          }}
                          placeholder="Search species (e.g. Clodsire, Feraligatr)..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                        />
                        {!chosen && suggs.length > 0 && (
                          <div className="absolute left-0 right-0 top-14 z-30 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-h-44 overflow-y-auto divide-y divide-slate-800">
                            {suggs.map((sg) => (
                              <button
                                key={sg.name}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setCustomPairNames((prev) =>
                                    idx === 0 ? [sg.name, prev[1]] : [prev[0], sg.name]
                                  );
                                  setCustomPairQuery((prev) =>
                                    idx === 0 ? [sg.name, prev[1]] : [prev[0], sg.name]
                                  );
                                }}
                                className="w-full px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2"
                              >
                                <PokemonSprite name={sg.name} size={18} />
                                <span className="font-bold">{sg.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Top-10 Core Completer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-white">
                    🧩 Top 10 Partners for{' '}
                    <span className="text-sky-300">
                      {lockedMembers.map((m) => m.name).join(' + ') || 'Select 1–2 Pokémon'}
                    </span>
                  </span>
                  {completerResult && (
                    <span className="text-[10px] font-mono text-slate-400">
                      ({completerResult.elapsedMs}ms • 8×3 + Level 2B)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {hasPriorSeasonLogs && sourcePreset && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-200 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={archiveOriginalOnFork}
                        onChange={(e) => setArchiveOriginalOnFork(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>📦 Archive prior-season version on Fork</span>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => setOwnedOnly((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      ownedOnly
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    📦 Owned Only ({builtRoster.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimRunNonce((n) => n + 1)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Re-run simulation"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRunningSim ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {hasPriorSeasonLogs && existingForkPreset && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-[10.5px] text-amber-200">
                  ℹ️ Note: You already forked "{sourcePreset?.name}" into active preset "{existingForkPreset.name}". Forking again will create an additional copy.
                </div>
              )}

              {/* Results List */}
              {isRunningSim ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  ⏳ Simulating 8×3 Fog-of-War + Level 2B Adversarial Swap-Catch across Top Candidates…
                </div>
              ) : !completerResult || completerResult.options.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800">
                  {ownedOnly
                    ? 'No matching 📦 Built Pokémon found in your IV Lab roster for this league. Toggle "📦 Owned Only" off to view all Top-10 meta partners.'
                    : 'Select 1–2 locked Pokémon above to compute Top-10 Core Completer recommendations.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {completerResult.options.map((opt, idx) => {
                    const roleBadge = ['Lead', 'Safe Swap', 'Closer'][opt.addedSlotRoleIndex] || 'Closer';
                    const dCoreStr =
                      opt.deltaCoreBr !== null
                        ? `${opt.deltaCoreBr >= 0 ? '+' : ''}${opt.deltaCoreBr} Core`
                        : `Core ${opt.coreBr}`;
                    const dEvStr =
                      opt.deltaSimEv !== null
                        ? `${opt.deltaSimEv >= 0 ? '+' : ''}${opt.deltaSimEv} EV`
                        : `${opt.simEv} EV`;

                    return (
                      <div
                        key={opt.id}
                        className="rounded-xl bg-slate-950/90 border border-slate-800 hover:border-purple-500/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-black text-amber-400">#{idx + 1}</span>
                            <PokemonSprite name={opt.addedMember.name} size={24} />
                            <span className="text-xs sm:text-sm font-extrabold text-white">
                              {opt.addedMember.name}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[9.5px] font-bold">
                              {roleBadge} • {opt.archetype}
                            </span>
                            {opt.isOwned ? (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[9.5px] font-extrabold">
                                📦 Built {opt.addedMember.ivs || ''}
                                {opt.isBestBuddy ? ' 🎀 BB' : ''}
                              </span>
                            ) : (
                              <>
                                {opt.deltaVsBestOwnedEv !== null && opt.deltaVsBestOwnedEv > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-purple-500/20 border border-purple-400/40 text-purple-200 text-[9.5px] font-bold">
                                    +{opt.deltaVsBestOwnedEv} EV vs Best Owned
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onInspectInIvLab(opt.addedMember.name, league)}
                                  className="px-1.5 py-0.2 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 text-[9.5px] font-extrabold cursor-pointer"
                                >
                                  ⚖️ Check in IV Lab
                                </button>
                              </>
                            )}
                            {opt.isAltMoveset && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[9.5px] font-bold">
                                ⚡ Alt
                              </span>
                            )}
                            {opt.plusMoveName && (
                              <span className="px-1.5 py-0.2 rounded bg-pink-500/20 border border-pink-400/40 text-pink-200 text-[9.5px] font-bold">
                                +{opt.plusMoveName}
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-300 flex flex-wrap items-center gap-2">
                            <span>
                              {opt.addedMember.fastMove} • {opt.addedMember.chargedMove1} / {opt.addedMember.chargedMove2}
                            </span>
                            <span className="text-slate-500">|</span>
                            <span className="text-slate-400">
                              Order: {opt.orderedMembers.map((m) => m.name).join(' → ')}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                            <span className="text-emerald-300 font-bold">
                              Core BR {opt.coreBr} ({dCoreStr})
                            </span>
                            <span className="text-sky-300 font-bold">
                              Sim {opt.simWinPct}% ({dEvStr})
                            </span>
                            {opt.keyFlips.length > 0 && (
                              <span className="text-slate-400 truncate">{opt.keyFlips.join(' · ')}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          {sourcePreset && hasPriorSeasonLogs ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplySavedTeamUpdate({
                                    action: 'FORK_NEW_SEASON',
                                    sourcePreset,
                                    newLeague: league,
                                    orderedMembers: opt.orderedMembers,
                                    archetype: opt.archetype,
                                    archiveSourcePreset: archiveOriginalOnFork,
                                    customName: `${sourcePreset.name} (${currentSeasonId})`
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow cursor-pointer"
                              >
                                🌱 Fork for New Season
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplySavedTeamUpdate({
                                    action: 'UPDATE_IN_PLACE',
                                    sourcePreset,
                                    newLeague: league,
                                    orderedMembers: opt.orderedMembers,
                                    archetype: opt.archetype,
                                    archiveSourcePreset: false
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10.5px] font-bold cursor-pointer"
                              >
                                Overwrite
                              </button>
                            </>
                          ) : sourcePreset ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplySavedTeamUpdate({
                                    action: 'UPDATE_IN_PLACE',
                                    sourcePreset,
                                    newLeague: league,
                                    orderedMembers: opt.orderedMembers,
                                    archetype: opt.archetype,
                                    archiveSourcePreset: false
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow cursor-pointer"
                              >
                                🚀 Update Team
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplySavedTeamUpdate({
                                    action: 'SAVE_COPY',
                                    sourcePreset,
                                    newLeague: league,
                                    orderedMembers: opt.orderedMembers,
                                    archetype: opt.archetype,
                                    archiveSourcePreset: false,
                                    customName: `${sourcePreset.name} (Adapted)`
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10.5px] font-bold cursor-pointer"
                              >
                                + Copy
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onApplySavedTeamUpdate({
                                  action: 'SAVE_COPY',
                                  sourcePreset: null,
                                  newLeague: league,
                                  orderedMembers: opt.orderedMembers,
                                  archetype: opt.archetype,
                                  archiveSourcePreset: false,
                                  customName: `${opt.orderedMembers.map((m) => m.name).slice(0, 2).join('/')} (${formatLeagueDisplayLabel(league)})`
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow cursor-pointer"
                            >
                              ➕ Save New Team
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
