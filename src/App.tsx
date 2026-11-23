import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Shield,
  Zap,
  Target,
  Layers,
  Settings,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  Play,
  RotateCcw,
  Smartphone,
  Eye,
  Scan,
  Sparkles,
  Info,
  ChevronDown,
  Swords,
  GripVertical,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  BarChart2,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Scale
} from 'lucide-react';
import {
  POKEMON_DATABASE,
  INITIAL_PRESETS,
  TeamPreset,
  TeamMember,
  TeamArchetype,
  LeagueType,
  GBL_LEAGUES,
  SHOW6_LEAGUES,
  isBattleFrontierLeague,
  normalizeLeagueName,
  formatLeagueDisplayLabel,
  calculateTurnAlignment,
  resolveFastMove,
  resolveChargedMove,
  calculateFastDamage,
  calculateChargedDamage,
  calculateShieldMatrix,
  calculateOpponentMoveTimingRows,
  calculateMyMoveTimingRows,
  getAvailableFormsForPokemon,
  resolveBestDefaultFormAndShadow,
  abbrMove5,
  OppCountMode,
  PokemonStats,
  PVPOKE_TOP_OPPONENTS,
  TopOpponentInfo,
  computeEffectiveStatsForLeague,
  getRecommendedMovesForPokemon,
  getLeagueTop3Template,
  syncPvPokeDataAndRankings,
  getPvPokeDatabaseTelemetry,
  getPokemonAutocompleteSuggestions,
  PokemonAutocompleteOption,
  MatchupTierThresholds,
  DEFAULT_MATCHUP_TIER_THRESHOLDS,
  MATCHUP_TIER_THRESHOLDS_STORAGE_KEY,
  getStoredMatchupTierThresholds,
  MachineBrThresholds,
  DEFAULT_MACHINE_BR_THRESHOLDS,
  MACHINE_BR_THRESHOLDS_STORAGE_KEY,
  getStoredMachineBrThresholds,
  getSingleSlotBrTierInfo,
  getMachineBrTierInfo,
  evaluateOrAutoOrderTeam,
  evaluateTeamPresetMetrics,
  recalculateAllPresetsMetrics,
  RoleUpgradeSuggestion,
  TeamRoleRecommendationsResult,
  recommendTop3UpgradesPerRole,
  AlternateMovesetSuggestion,
  TeamMovesetOptimizationResult,
  recommendTop3AlternateMovesetsForTeam,
  evaluateSingleSlotAgainstBlendedMeta,
  computeBlendedSeasonMeta,
  getLiveRankingsForLeague,
  FORM_CHANGE_SPECIAL_POKEMON,
  getPvPokeStyleKeyMatchupsForPokemon,
  AEGISLASH_DOUBLE_BONUS_AUDIT,
  TOP_5_LEAGUE_SPECIES,
  PvPokeMatchupCardData,
  KeyMatchupItem,
  FormChangeComparisonGroup,
  precomputeTeam9x9ShieldMatrixAgainstMeta,
  getOverlayRealtime9x9Matchup,
  PrecomputedTeam9x9State,
  generateAntiMetaTeamOptions,
  formatAntiMetaDefaultTeamName,
  parseFeaturedRankRangeQuery,
  AntiMetaTeamOption,
  AntiMetaTeamBuilderResult,
  COMPETITIVE_ARCHETYPE_PLAYBOOKS,
  computeTacticalLeadAndSwapRecommendation,
  TacticalRecommendationResult,
  scaleBrByHpRatio,
  inferUnshieldedChargedMoveName,
  AppCombatMode,
  Show6RosterOf6Preset,
  Show6Pick3MatchupResult,
  BlindShow6RosterResult,
  Show6LiveBacklinePredictionResult,
  parsePokemonListInput,
  evaluateShow6Pick3Matchup,
  generateBlindShow6Roster,
  predictShow6UnrevealedBackline,
  getDefaultShow6RosterNames,
  INITIAL_SHOW6_ROSTERS_OF_6,
  INITIAL_SHOW6_OPPONENT_ROSTERS_OF_6,
  INITIAL_SHOW6_PRESETS_OF_3,
  isShow6EligibleLeague,
  isMegaOrPrimalSpecies,
  hasMultipleMegas,
  resolveMegaPlusMove,
  stripMegaOrPrimalToBaseName,
  canonicalizeMegaFormDisplayName,
  formatShortMegaVariantChipLabel,
  formatCardMegaBadgeText,
  getAvailableMegaFormsForSpecies,
  computeMegaFormCpFromBaseSlot,
  resolveEffectiveMemberForLeague,
  isMegaAllowedInLeague,
  extractBaseSpeciesKey,
  findPokemonByName,
  resolveNonStandardObservedMoves,
  type CrowdEloMetaSnapshotWeb,
  CURRENT_USER_ELO_STORAGE_KEY,
  USER_SETTINGS_UPDATED_AT_STORAGE_KEY,
  sanitizeUserEloWeb,
  getCurrentUserEloWeb,
  setCurrentUserEloWeb,
  getCachedCrowdEloMetaForLeague,
  fetchCrowdEloMetaForLeague,
  getSavedBfUsageSheetUrl,
  setSavedBfUsageSheetUrl,
  getSavedBfCoresSheetUrl,
  setSavedBfCoresSheetUrl,
  getShow6UsageAndCoreWeightPct,
  setShow6UsageAndCoreWeightPct,
  syncBattleFrontierUsageAndCores,
  getBattleFrontierCountsSummary,
  BATTLE_FRONTIER_USAGE_MAP,
  BATTLE_FRONTIER_CORES_MAP,
  recommendShow6RosterSlotUpgrades,
  recommendShow6RosterSlotMovesets,
  Show6SlotUpgradeSuggestion,
  Show6MovesetSuggestion,
  MostLikelyFormatOpponent6Info,
  getMostLikelyMetaOpponent6ForFormat,
  getAllFormatsMostLikelyMetaOpponent6,
  rescaleTeamMembersForLeague,
  LimitedMetaFormat,
  getLimitedMetaCatalog,
  getPinnedGblLimitedMetas,
  setPinnedGblLimitedMetas,
  getPinnedShow6LimitedMetas,
  setPinnedShow6LimitedMetas,
  getEnabledGblLeagues,
  getEnabledShow6Leagues,
  getForcedGblLeagues,
  getForcedShow6Leagues,
  isBattleFrontierCupTitle,
  isCurrentBattleFrontierCup,
  resolveLeagueCpTier,
  matchesTwoTierLeagueFilter,
  getLimitedMetaSheetAliases,
  setLimitedMetaSheetAlias,
  getLeagueCpCap,
  isExpiredLimitedMeta,
  isOldCupForMode,
  syncLimitedMetaRankings,
  fetchPvPokeLimitedMetasFromGitHub,
  BuiltPokemonEntry,
  findMatchingBuiltPokemon,
  teamMemberToBuiltPokemon,
  getAvailableMovePoolForPokemon,
  type PreBattleLeadAdviceCard,
  computePreBattleLeadAdviceCard
} from './data/gblData';
import { PokemonSprite } from './components/PokemonSprite';
import { MegaMetaText } from './components/MegaBadge';
import {
  type BattleCoachAuditSummary,
  BattleQualityMetadata,
  COACH_AUDIT_SCHEMA_VER,
  type BattleTimelineEvent,
  type MidBattleCompactState,
  type SetCoachAuditReport,
  type TeamStrategyPlaybook,
  auditFiveBattleSet,
  calculateBattleQuality,
  calculateAggregateWAE,
  computeFreeSetSpotlightIdsWeb,
  computeTeamStrategyPlaybook,
  deleteManualReplayAnnotation,
  evaluateCounterfactualWhatIfBranches,
  formatCoachTurningPointChipLabel,
  formatInflectionShortAction,
  formatSetMomentChipLabel,
  getOptimalThrowTapSequence,
  groupBattlesIntoCoachSetsAcrossDays,
  groupDayBattlesIntoCoachSets,
  migrateExistingBattleLogs,
  reparseAllCompletedBattleLogs,
  resolveCoachAnnotations,
  resolveCoachingVisibility,
  resolveLogEntryCoachAudit,
  resolveLogEntryQuality,
  resolveWhatIfContextFromInflection,
  simulateWhatIfForwardCurve,
  upsertManualReplayAnnotation
} from './data/battleQuality';
import { CompanionShell, type CompanionTabId } from './components/CompanionShell';
import { CLIENT_INGEST_KEY_PUBLIC, executeUnifiedD1VaultSync } from './data/d1VaultSync';

import {
  renderGblModeLogo,
  renderBattleFrontierLogo,
  renderTierDots,
  type WebBattleLogEntry,
  type WebAiTrainingLogRecord,
  AI_LOG_RETENTION_MS,
  deriveFirstSwapAndSwitchAdvantageWeb,
  type GblSeasonInfo,
  DEFAULT_SEASONS_FALLBACK,
  type WebAppThemePalette,
  WEB_APP_THEMES,
  DEFAULT_APP_THEME_ID,
  normalizeAppThemeId,
  renderThemeOverlayIcon,
  renderThemeWatermarkSvg
} from './components/AppThemeAndModels';
import { MetaTab } from './components/MetaTab';
import { IvLabTab } from './components/IvLabTab';
import { IvTripletInput } from './components/IvTripletInput';
import { MoveAutocompleteInput } from './components/MoveAutocompleteInput';
import { HelpTab } from './components/HelpTab';
import { MathValidatorTab } from './components/MathValidatorTab';
import { TrashBinModals } from './components/TrashBinModals';
import { DocumentationModals } from './components/DocumentationModals';
import { TeamSyncConflictModal } from './components/TeamSyncConflictModal';
import {
  applyTeamSyncConflictResolutions,
  clearTeamOrderStateWeb,
  computeCanonicalTeamContentSig,
  computeTeamOrderDigest,
  computeVaultTeamsDigest,
  isUntouchedFactoryPreset,
  loadDeletedTeamMetaWeb,
  loadTeamBaselinesWeb,
  loadTeamOrderStateWeb,
  markLocalTeamOrderChangedWeb,
  reconcileAllTeamsThreeWay,
  recordLocalTeamDeletionMetaWeb,
  removeLocalTeamDeletionMetaWeb,
  saveDeletedTeamMetaWeb,
  saveTeamBaselinesWeb,
  saveTeamOrderStateWeb,
  clearTeamBaselinesWeb,
  type DeletedTeamMetaRecord,
  type TeamDeltaResolutionChoice,
  type TeamOrderWirePayload,
  type TeamSyncDeltaConflict
} from './data/teamSyncReconciler';
import { MarketingWebsite, type MarketingSubpage } from './components/MarketingWebsite';
export type { WebBattleLogEntry, WebAiTrainingLogRecord, GblSeasonInfo, WebAppThemePalette };
export { WEB_APP_THEMES, DEFAULT_APP_THEME_ID, normalizeAppThemeId };
export interface CompactHudConfig {
  showOppAttacks: boolean;
  showMyAttacks: boolean;
  showCoach: boolean;
  showMatrix: boolean;
  showPacing: boolean;
  toolbarMode: 'auto' | 'always' | 'hidden';
}

const DEFAULT_COMPACT_HUD_CONFIG: CompactHudConfig = {
  showOppAttacks: true,
  showMyAttacks: true,
  showCoach: false,
  showMatrix: false,
  showPacing: true,
  toolbarMode: 'auto'
};

function parseBoolParam(params: URLSearchParams, key: string): boolean | null {
  if (!params.has(key)) return null;
  const v = (params.get(key) || '').trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
  if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
  return null;
}

function hasHudConfigUrlParams(params: URLSearchParams): boolean {
  return (
    params.has('hud') ||
    params.has('cmp') ||
    params.has('opp') ||
    params.has('my') ||
    params.has('coach') ||
    params.has('matrix') ||
    params.has('mtx') ||
    params.has('pace') ||
    params.has('pacing') ||
    params.has('tb')
  );
}

export default function App() {
  // Site View Router ('marketing' for DVR Vault / Overview / Guide vs 'app' for PC & Mobile Companion)
  const [siteView, setSiteView] = useState<'marketing' | 'app'>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const view = (params.get('view') || '').toLowerCase();
      const isMarketingExplicit =
        view === 'vault' || view === 'home' || view === 'guide' || view === 'compare' || view === 'live' ||
        path.endsWith('/vault') || path.endsWith('/home') || path.endsWith('/guide') || path.endsWith('/compare') || path.endsWith('/live');
      const isCompanionView =
        view === 'app' || view === 'simulator' || view === 'teams' || view === 'presets' ||
        view === 'logs' || view === 'battle_log' || view === 'meta' || view === 'iv_lab' ||
        view === 'math' || view === 'math_validator' || view === 'help' || view === 'settings';
      if (path.endsWith('/app') || isCompanionView || (!isMarketingExplicit && hasHudConfigUrlParams(params))) {
        return 'app';
      }
    } catch {}
    return 'marketing';
  });
  const [marketingSubpage, setMarketingSubpage] = useState<MarketingSubpage>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const view = (new URLSearchParams(window.location.search).get('view') || '').toLowerCase();
      if (path.endsWith('/guide') || view === 'guide') return 'guide';
      if (path.endsWith('/compare') || view === 'compare') return 'compare';
      if (path.endsWith('/home') || view === 'home') return 'home';
      if (path.endsWith('/live') || view === 'live') return 'live';
      if (path.endsWith('/vault') || view === 'vault') return 'vault';
    } catch {}
    // Default view on launch is Cloud DVR Replay Vault
    return 'vault';
  });

  // Navigation tabs (Teams default • Battle Log • Meta • IV Lab • Math Validator • Help)
  const [activeTab, setActiveTab] = useState<CompanionTabId>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const view = (params.get('view') || '').toLowerCase();
      if (view === 'logs' || view === 'battle_log') return 'battle_log';
      if (view === 'meta') return 'meta';
      if (view === 'iv_lab') return 'iv_lab';
      if (view === 'math' || view === 'math_validator') return 'math_validator';
      if (view === 'help') return 'help';
    } catch {}
    return 'presets';
  });

  const [isAccountDrawerOpen, setIsAccountDrawerOpen] = useState<boolean>(() => {
    try {
      return (new URLSearchParams(window.location.search).get('view') || '').toLowerCase() === 'settings';
    } catch {
      return false;
    }
  });
  const [ivLabFocusRequest, setIvLabFocusRequest] = useState<{
    species: string;
    league?: LeagueType;
    nonce: number;
  } | null>(null);
  const [newPresetCustomCoachingAdvice, setNewPresetCustomCoachingAdvice] = useState<string>('');
  const [editingCoachNotePresetId, setEditingCoachNotePresetId] = useState<string | null>(null);
  const [editingCoachNoteDraft, setEditingCoachNoteDraft] = useState<string>('');

  // Browser History & Popstate listener for seamless in-tab back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const view = (params.get('view') || '').toLowerCase();
        if (
          view === 'app' || view === 'simulator' || view === 'teams' || view === 'presets' ||
          view === 'logs' || view === 'battle_log' || view === 'meta' || view === 'iv_lab' ||
          view === 'math' || view === 'math_validator' || view === 'help' || view === 'settings'
        ) {
          setSiteView('app');
          if (view === 'logs' || view === 'battle_log') setActiveTab('battle_log');
          else if (view === 'meta') setActiveTab('meta');
          else if (view === 'iv_lab') setActiveTab('iv_lab');
          else if (view === 'math' || view === 'math_validator') setActiveTab('math_validator');
          else if (view === 'help') setActiveTab('help');
          else setActiveTab('presets');
          if (view === 'settings') setIsAccountDrawerOpen(true);
        } else {
          setSiteView('marketing');
          if (view === 'home') setMarketingSubpage('home');
          else if (view === 'guide') setMarketingSubpage('guide');
          else if (view === 'compare') setMarketingSubpage('compare');
          else if (view === 'live') setMarketingSubpage('live');
          else setMarketingSubpage('vault');
        }
      } catch {}
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Roadmap #7: Built Pokemon Personal IV Roster (persisted in localStorage + synced via Cloudflare D1 Vault)
  const [builtPokemonRoster, setBuiltPokemonRoster] = useState<BuiltPokemonEntry[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_built_pokemon_roster_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [deletedBuiltPokemonIds, setDeletedBuiltPokemonIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_deleted_built_pokemon_ids_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [builtSaveFlashSlot, setBuiltSaveFlashSlot] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_built_pokemon_roster_v1', JSON.stringify(builtPokemonRoster));
    } catch {}
  }, [builtPokemonRoster]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_deleted_built_pokemon_ids_v1', JSON.stringify(deletedBuiltPokemonIds));
    } catch {}
  }, [deletedBuiltPokemonIds]);

  const upsertBuiltPokemonEntry = (entry: BuiltPokemonEntry, flashKey?: string) => {
    const cleanEntry: BuiltPokemonEntry = {
      ...entry,
      updatedAt: Math.max(Number(entry.updatedAt) || 0, Date.now())
    };
    setBuiltPokemonRoster((prev) => {
      const idx = prev.findIndex((p) => p.id === cleanEntry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = cleanEntry;
        return next;
      }
      return [cleanEntry, ...prev];
    });
    setDeletedBuiltPokemonIds((prev) => prev.filter((id) => id !== cleanEntry.id));
    if (flashKey) {
      setBuiltSaveFlashSlot(flashKey);
      setTimeout(() => {
        setBuiltSaveFlashSlot((prev) => (prev === flashKey ? null : prev));
      }, 1800);
    }
    scheduleDebouncedD1Sync();
  };

  const deleteBuiltPokemonEntry = (id: string) => {
    if (!id) return;
    setBuiltPokemonRoster((prev) => prev.filter((p) => p.id !== id));
    setDeletedBuiltPokemonIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    scheduleDebouncedD1Sync();
  };
  const [validatorLeague, setValidatorLeague] = useState<LeagueType>('GREAT LEAGUE');
  const [validatorSubTab, setValidatorSubTab] = useState<'matrix_cards' | 'form_changes' | 'aegislash_audit' | 'cross_validation'>('matrix_cards');
  const [selectedCardSpecies, setSelectedCardSpecies] = useState<string>('Melmetal');
  const [expandedFormId, setExpandedFormId] = useState<string>('morpeko-forms');

  // v7.00 Web Membership Tier, License Unlock & Cloud Vault Theater State
  const [webMembershipTier, setWebMembershipTier] = useState<'free' | 'comp' | 'supporter' | 'pro' | 'vip'>(() => {
    try {
      const saved = (localStorage.getItem('gbl_web_membership_tier_v700') || 'free').toLowerCase();
      if (saved === 'vip' || saved === 'pro' || saved === 'supporter' || saved === 'comp') return saved;
    } catch {}
    return 'free';
  });
  const [webScreenName, setWebScreenName] = useState<string>(() => {
    try {
      const savedWeb = (localStorage.getItem('gbl_web_screen_name_v700') || '').trim();
      if (savedWeb && savedWeb.toLowerCase() !== 'featured') return savedWeb;
      const savedVault = (localStorage.getItem('sspvp_vault_user') || '').trim();
      if (savedVault && savedVault.toLowerCase() !== 'featured') return savedVault;
      const m = document.cookie.match(/(?:^|;\s*)sspvp_vault_user=([^;]*)/);
      if (m && m[1]) {
        const cookieUser = decodeURIComponent(m[1]).trim();
        if (cookieUser && cookieUser.toLowerCase() !== 'featured') {
          localStorage.setItem('gbl_web_screen_name_v700', cookieUser);
          localStorage.setItem('sspvp_vault_user', cookieUser);
          return cookieUser;
        }
      }
      return '';
    } catch {
      return '';
    }
  });
  const [webUnlockKey, setWebUnlockKey] = useState<string>(() => {
    try {
      return localStorage.getItem('gbl_web_unlock_key_v700') || '';
    } catch {
      return '';
    }
  });
  const [webClaimEmail, setWebClaimEmail] = useState<string>(() => {
    try {
      return localStorage.getItem('gbl_web_claim_email_v700') || '';
    } catch {
      return '';
    }
  });
  const [showMembershipModal, setShowMembershipModal] = useState<boolean>(false);
  const [membershipStatusMsg, setMembershipStatusMsg] = useState<string>('');
  const [webAuthTab, setWebAuthTab] = useState<'token' | 'password' | 'github'>('token');
  const [webPassword, setWebPassword] = useState<string>('');
  const [webNewPassword, setWebNewPassword] = useState<string>('');
  const [webSessionToken, setWebSessionToken] = useState<string>(() => {
    try {
      return localStorage.getItem('sspvp_vault_session') || '';
    } catch {
      return '';
    }
  });
  const [webVaultVisibility, setWebVaultVisibility] = useState<
    'public_only' | 'starred_only' | 'starred_and_public' | 'all' | 'none'
  >('public_only');
  const [ghDeviceCodeInfo, setGhDeviceCodeInfo] = useState<{
    device_code: string;
    user_code: string;
    verification_uri: string;
  } | null>(null);
  const ghPollTimerRef = useRef<number | null>(null);
  const lastGhPollMsRef = useRef<number>(0);
  const pendingGhLinkTokenRef = useRef<string>('');
  const d1SyncCtxRef = useRef<any>(null);
  const d1SyncInFlightRef = useRef<boolean>(false);
  const d1SyncPendingRef = useRef<boolean>(false);
  const d1SyncDebounceRef = useRef<number | null>(null);

  const runUnifiedD1VaultSync = async (opts?: {
    forceFullPull?: boolean;
    silent?: boolean;
    trainerOverride?: string;
    sessionOverride?: string;
    unlockKeyOverride?: string;
    passwordOverride?: string;
  }) => {
    const ctx = d1SyncCtxRef.current;
    if (!ctx) return null;

    const cleanName = String(
      opts?.trainerOverride ??
        ctx.webScreenName ??
        localStorage.getItem('gbl_web_screen_name_v700') ??
        localStorage.getItem('sspvp_vault_user') ??
        ''
    )
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24);
    const sess = String(
      opts?.sessionOverride ?? ctx.webSessionToken ?? localStorage.getItem('sspvp_vault_session') ?? ''
    ).trim();
    const key = String(
      opts?.unlockKeyOverride ?? ctx.webUnlockKey ?? localStorage.getItem('gbl_web_unlock_key_v700') ?? ''
    )
      .trim()
      .toUpperCase();
    const pw = String(opts?.passwordOverride ?? ctx.vaultSyncPasswordInput ?? '').trim();

    if (opts?.silent && (cleanName.length < 3 || (!sess && !key && !pw))) {
      return null;
    }

    if (d1SyncInFlightRef.current) {
      d1SyncPendingRef.current = true;
      return null;
    }

    d1SyncInFlightRef.current = true;
    if (!opts?.silent) ctx.setIsSyncingCloud(true);

    try {
      let localSettingsUpdatedAtMs = 0;
      try {
        localSettingsUpdatedAtMs = Number(localStorage.getItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY)) || 0;
      } catch {}

      const result = await executeUnifiedD1VaultSync({
        screenName: cleanName,
        sessionToken: sess,
        unlockKey: key,
        vaultPassword: pw || undefined,
        deviceId: ctx.deviceId || `web-${cleanName}`,
        gblBattleLogs: ctx.gblBattleLogs || [],
        show6BattleLogs: ctx.show6BattleLogs || [],
        deletedLogIds: ctx.deletedLogIds || [],
        gblPresets: ctx.gblPresets || [],
        show6Presets3: ctx.show6Presets3 || [],
        deletedTeamIds: ctx.deletedTeamIds || [],
        builtPokemonRoster: ctx.builtPokemonRoster || [],
        deletedBuiltPokemonIds: ctx.deletedBuiltPokemonIds || [],
        appThemeId: ctx.appThemeId || DEFAULT_APP_THEME_ID,
        showThemeWatermark: Boolean(ctx.showThemeWatermark),
        currentUserElo: ctx.currentUserElo ?? null,
        localSettingsUpdatedAtMs,
        forceFullPull: Boolean(opts?.forceFullPull)
      });

      if (!result.ok) {
        if (result.requiresPassword) {
          ctx.setVaultSyncHasPassword(true);
        }
        if (!opts?.silent) {
          ctx.setLastCloudSyncStatus(result.statusMessage);
        }
        return result;
      }

      if (result.sessionToken && result.sessionToken !== ctx.webSessionToken) {
        ctx.setWebSessionToken(result.sessionToken);
      }
      if (result.screenName && result.screenName !== ctx.webScreenName) {
        ctx.setWebScreenName(result.screenName);
      }
      ctx.setVaultSyncHasPassword(result.hasPassword);
      if (pw && result.sessionToken) {
        ctx.setVaultSyncPasswordInput('');
      }

      ctx.setGblBattleLogs(result.gblBattleLogs);
      ctx.setShow6BattleLogs(result.show6BattleLogs);
      ctx.setDeletedLogIds(result.deletedLogIds);
      ctx.setGblPresets(result.gblPresets);
      ctx.setShow6Presets3(result.show6Presets3);
      ctx.setDeletedTeamIds(result.deletedTeamIds);
      ctx.setBuiltPokemonRoster(result.builtPokemonRoster);
      ctx.setDeletedBuiltPokemonIds(result.deletedBuiltPokemonIds);

      if (ctx.latestGblOrderIdsRef) {
        ctx.latestGblOrderIdsRef.current = result.gblPresets.map((p) => p.id);
      }
      if (ctx.latestShow6OrderIdsRef) {
        ctx.latestShow6OrderIdsRef.current = result.show6Presets3.map((p) => p.id);
      }

      if (
        result.gblPresets.length > 0 &&
        !result.gblPresets.some((p) => p.id === ctx.gblSelectedPresetId)
      ) {
        ctx.setGblSelectedPresetId(result.gblPresets[0].id);
      }
      if (
        result.show6Presets3.length > 0 &&
        !result.show6Presets3.some((p) => p.id === ctx.show6SelectedPreset3Id)
      ) {
        ctx.setShow6SelectedPreset3Id(result.show6Presets3[0].id);
      }

      if (result.pulledSettings) {
        ctx.applyPulledD1ThemeSettings(result.pulledSettings, result.pulledSettingsUpdatedAt, false);
        if (
          Object.prototype.hasOwnProperty.call(
            result.pulledSettings,
            `S:${CURRENT_USER_ELO_STORAGE_KEY}`
          ) &&
          (localSettingsUpdatedAtMs === 0 || result.pulledSettingsUpdatedAt > localSettingsUpdatedAtMs)
        ) {
          const syncedElo = setCurrentUserEloWeb(
            result.pulledSettings[`S:${CURRENT_USER_ELO_STORAGE_KEY}`],
            { touchUpdatedAt: false }
          );
          ctx.setCurrentUserElo(syncedElo);
          ctx.setEloHeaderDraft(syncedElo !== null ? String(syncedElo) : '');
        }
      }

      if (result.conflicts.length > 0) {
        ctx.setPendingTeamSyncConflicts(result.conflicts);
      }
      ctx.setLastCloudSyncStatus(result.statusMessage);
      return result;
    } catch (err: any) {
      if (!opts?.silent) {
        ctx.setLastCloudSyncStatus(`⚠️ Cloud sync failed: ${err?.message || 'network error'}`);
      }
      return null;
    } finally {
      d1SyncInFlightRef.current = false;
      if (!opts?.silent && d1SyncCtxRef.current) {
        d1SyncCtxRef.current.setIsSyncingCloud(false);
      }
      if (d1SyncPendingRef.current) {
        d1SyncPendingRef.current = false;
        window.setTimeout(() => {
          runUnifiedD1VaultSync({ silent: true });
        }, 250);
      }
    }
  };

  const scheduleDebouncedD1Sync = (delayMs: number = 1500) => {
    if (d1SyncDebounceRef.current) {
      window.clearTimeout(d1SyncDebounceRef.current);
    }
    d1SyncDebounceRef.current = window.setTimeout(() => {
      d1SyncDebounceRef.current = null;
      runUnifiedD1VaultSync({ silent: true });
    }, delayMs);
  };

  const handleSetOrSignInVaultPassword = async () => {
    const ctx = d1SyncCtxRef.current;
    if (!ctx) return;
    const cleanName = (ctx.webScreenName || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    const pw = (ctx.vaultSyncPasswordInput || '').trim();
    if (cleanName.length < 3) {
      ctx.setLastCloudSyncStatus('⚠️ Enter your Trainer ID (3–24 chars) first.');
      return;
    }
    if (pw.length < 8 || pw.length > 128) {
      ctx.setLastCloudSyncStatus('⚠️ Enter an 8–128 character password above to lock or unlock your vault.');
      return;
    }
    ctx.setIsSyncingCloud(true);
    try {
      if (vaultSyncHasPassword && !ctx.webSessionToken) {
        const loginResp = await fetch('https://api.silphscopepvp.com/v1/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
            'X-Trainer-Screen-Name': cleanName
          },
          body: JSON.stringify({
            screenName: cleanName,
            password: pw,
            deviceHash: ctx.deviceId || `web-${cleanName}`
          })
        });
        const loginData = await loginResp.json().catch(() => ({}));
        if (loginResp.ok && loginData?.ok && loginData.sessionToken) {
          ctx.setWebSessionToken(loginData.sessionToken);
          ctx.setVaultSyncPasswordInput('');
          ctx.setVaultSyncHasPassword(true);
          try {
            localStorage.setItem('sspvp_vault_session', loginData.sessionToken);
            localStorage.setItem('sspvp_vault_user', loginData.screenName || cleanName);
            localStorage.setItem('gbl_d1_vault_has_pw_v1', '1');
          } catch {}
          await runUnifiedD1VaultSync({
            forceFullPull: true,
            trainerOverride: loginData.screenName || cleanName,
            sessionOverride: loginData.sessionToken
          });
          return;
        }
      }
      const cleanKey = (ctx.webUnlockKey || '').trim().toUpperCase();
      const setResp = await fetch('https://api.silphscopepvp.com/v1/auth/set-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Device-Hash': ctx.deviceId || `web-${cleanName}`,
          'X-Vault-Session': ctx.webSessionToken || '',
          'X-SilphScope-Unlock-Key': cleanKey
        },
        body: JSON.stringify({
          screenName: cleanName,
          newPassword: pw,
          deviceHash: ctx.deviceId || `web-${cleanName}`,
          sessionToken: ctx.webSessionToken || '',
          unlockKey: cleanKey
        })
      });
      const setData = await setResp.json().catch(() => ({}));
      if (setResp.ok && setData?.ok) {
        if (setData.sessionToken) {
          ctx.setWebSessionToken(setData.sessionToken);
          try {
            localStorage.setItem('sspvp_vault_session', setData.sessionToken);
          } catch {}
        }
        try {
          localStorage.setItem('sspvp_vault_user', cleanName);
          localStorage.setItem('gbl_d1_vault_has_pw_v1', '1');
        } catch {}
        ctx.setVaultSyncHasPassword(true);
        ctx.setVaultSyncPasswordInput('');
        ctx.setLastCloudSyncStatus(`🔐 Vault Password saved! @${cleanName}'s Cloudflare D1 Vault is now locked & protected.`);
      } else {
        ctx.setLastCloudSyncStatus(`⚠️ ${setData?.error || 'Could not set password (if already set, sign in first).'}`);
      }
    } catch (err: any) {
      ctx.setLastCloudSyncStatus(`⚠️ Error: ${err?.message || 'network error'}`);
    } finally {
      ctx.setIsSyncingCloud(false);
    }
  };

  const handleLogoutCloudVault = () => {
    setWebSessionToken('');
    setWebUnlockKey('');
    setVaultSyncPasswordInput('');
    try {
      localStorage.removeItem('sspvp_vault_session');
      localStorage.removeItem('gbl_web_unlock_key_v700');
      localStorage.removeItem('gbl_d1_sync_cursor_ms_v1');
      localStorage.removeItem('gbl_d1_sync_cursor_user_v1');
    } catch {}
    clearSharedThemeCookies();
    setLastCloudSyncStatus('🚪 Signed out of Cloudflare D1 session on this browser.');
  };

  const handleVerifyWebMembership = async () => {
    const cleanName = webScreenName.trim();
    const cleanKey = webUnlockKey.trim().toUpperCase();
    const cleanEmail = webClaimEmail.trim().toLowerCase();
    const cleanPw = webPassword.trim();
    const cleanGhTok = (localStorage.getItem('gbl_sync_github_token') || '').trim();
    if (!cleanName && webAuthTab !== 'github') {
      setMembershipStatusMsg('⚠️ Enter your Trainer Screen Name first.');
      return;
    }
    if (webAuthTab === 'token' && !cleanKey && !cleanEmail) {
      setMembershipStatusMsg('⚠️ Enter your SSPVP Unlock Key or Checkout Email.');
      return;
    }
    if (webAuthTab === 'password' && !cleanPw) {
      setMembershipStatusMsg('⚠️ Enter your Vault Password.');
      return;
    }
    if (webAuthTab === 'github' && !cleanGhTok) {
      await handleStartWebGitHubLogin();
      return;
    }
    setMembershipStatusMsg('⏳ Authenticating with SilphScope Cloud Vault...');
    try {
      const resp = await fetch('https://api.silphscopepvp.com/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName || 'sportsfan986'
        },
        body: JSON.stringify({
          screenName: cleanName,
          unlockKey: webAuthTab === 'token' ? cleanKey : '',
          claimEmail: webAuthTab === 'token' ? cleanEmail : '',
          password: webAuthTab === 'password' ? cleanPw : '',
          githubToken: webAuthTab === 'github' ? cleanGhTok : '',
          pendingGhLinkToken: pendingGhLinkTokenRef.current || '',
          deviceHash: 'web-' + (cleanName || 'browser')
        })
      });
      const data = await resp.json();
      if (data && data.ok) {
        pendingGhLinkTokenRef.current = '';
        const rawT = String(data.tier || 'free').toLowerCase();
        const t = (rawT === 'base' ? 'supporter' : rawT) as 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
        setWebMembershipTier(t);
        if (data.screenName) setWebScreenName(data.screenName);
        localStorage.setItem('gbl_web_membership_tier_v700', t);
        localStorage.setItem('gbl_web_screen_name_v700', data.screenName || cleanName);
        localStorage.setItem('sspvp_vault_user', data.screenName || cleanName);
        if (data.sessionToken) {
          setWebSessionToken(data.sessionToken);
          localStorage.setItem('sspvp_vault_session', data.sessionToken);
        }
        try {
          const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
          const sec = window.location.protocol === 'https:' ? '; Secure' : '';
          if (data.screenName || cleanName) {
            document.cookie = `sspvp_vault_user=${encodeURIComponent(data.screenName || cleanName)}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
          }
          if (data.sessionToken) {
            document.cookie = `sspvp_vault_session=${encodeURIComponent(data.sessionToken)}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
          }
        } catch {}
        if (cleanKey) {
          setWebUnlockKey(cleanKey);
          localStorage.setItem('gbl_web_unlock_key_v700', cleanKey);
        }
        if (data.settings?.publicVisibility) {
          setWebVaultVisibility(data.settings.publicVisibility);
        }
        await runUnifiedD1VaultSync({
          silent: true,
          forceFullPull: true,
          trainerOverride: data.screenName || cleanName,
          sessionOverride: data.sessionToken || '',
          unlockKeyOverride: cleanKey
        });
        setMembershipStatusMsg(
          `✅ Signed in as @${data.screenName || cleanName} (${t.toUpperCase()} Tier)${data.githubUsername ? ` • GitHub: @${data.githubUsername}` : ''}!`
        );
      } else {
        setMembershipStatusMsg(`❌ ${data?.error || 'Authentication failed. Check your credentials.'}`);
      }
    } catch (e: any) {
      setMembershipStatusMsg(`⚠️ Network error: ${e?.message || 'offline'}`);
    }
  };

  const pollWebGitHubDeviceNow = async (deviceCode: string, isManualClick = false, delayMs = 5600) => {
    if (!deviceCode) return;
    const now = Date.now();
    const elapsed = now - lastGhPollMsRef.current;
    if (lastGhPollMsRef.current > 0 && elapsed < 5300) {
      const waitMs = Math.max(400, 5350 - elapsed);
      if (isManualClick) {
        setMembershipStatusMsg(`⏳ Verifying with GitHub in ${Math.ceil(waitMs / 1000)}s (auto-completing)...`);
      }
      if (ghPollTimerRef.current) window.clearTimeout(ghPollTimerRef.current);
      ghPollTimerRef.current = window.setTimeout(
        () => pollWebGitHubDeviceNow(deviceCode, isManualClick, delayMs),
        waitMs
      );
      return;
    }
    lastGhPollMsRef.current = now;
    if (isManualClick) {
      setMembershipStatusMsg('🔄 Checking GitHub authorization status...');
    }
    try {
      const pollResp = await fetch('https://api.silphscopepvp.com/v1/auth/github/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC },
        body: JSON.stringify({
          device_code: deviceCode,
          screenName: webScreenName.trim(),
          unlockKey: webUnlockKey.trim().toUpperCase()
        })
      });
      const pollData = await pollResp.json();
      if (pollData.status === 'pending') {
        const nextDelay =
          Number(pollData.cooldownMs) ||
          (pollData.slowDown || pollData.interval
            ? (Math.max(5, Number(pollData.interval) || 5) + 0.6) * 1000
            : delayMs);
        if (pollData.throttled) {
          if (isManualClick) {
            setMembershipStatusMsg(`⏳ Verifying with GitHub in ${Math.ceil(nextDelay / 1000)}s...`);
          }
        } else if (isManualClick) {
          setMembershipStatusMsg(
            `⏳ GitHub hasn't confirmed the code yet. Paste the code on github.com/login/device & tap Authorize (auto-checking every ${Math.round(nextDelay / 1000)}s).`
          );
        }
        if (ghPollTimerRef.current) window.clearTimeout(ghPollTimerRef.current);
        ghPollTimerRef.current = window.setTimeout(
          () => pollWebGitHubDeviceNow(deviceCode, Boolean(pollData.throttled && isManualClick), nextDelay),
          nextDelay
        );
        return;
      }
      if (ghPollTimerRef.current) window.clearTimeout(ghPollTimerRef.current);
      ghPollTimerRef.current = null;
      setGhDeviceCodeInfo(null);
      if (pollData.ok && pollData.sessionToken) {
        pendingGhLinkTokenRef.current = '';
        const rawT = String(pollData.tier || 'free').toLowerCase();
        const t = (rawT === 'base' ? 'supporter' : rawT) as 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
        setWebMembershipTier(t);
        setWebScreenName(pollData.screenName || webScreenName);
        setWebSessionToken(pollData.sessionToken);
        localStorage.setItem('gbl_web_membership_tier_v700', t);
        localStorage.setItem('gbl_web_screen_name_v700', pollData.screenName || webScreenName);
        localStorage.setItem('sspvp_vault_user', pollData.screenName || webScreenName);
        localStorage.setItem('sspvp_vault_session', pollData.sessionToken);
        try {
          const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
          const sec = window.location.protocol === 'https:' ? '; Secure' : '';
          if (pollData.screenName || webScreenName) {
            document.cookie = `sspvp_vault_user=${encodeURIComponent(pollData.screenName || webScreenName)}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
          }
          document.cookie = `sspvp_vault_session=${encodeURIComponent(pollData.sessionToken)}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
        } catch {}
        await runUnifiedD1VaultSync({
          silent: true,
          forceFullPull: true,
          trainerOverride: pollData.screenName || webScreenName,
          sessionOverride: pollData.sessionToken
        });
        setMembershipStatusMsg(
          `✅ Signed in via GitHub (@${pollData.githubUsername}) -> Trainer @${pollData.screenName} (${t.toUpperCase()})!`
        );
      } else {
        if (pollData.pendingGhLinkToken) {
          pendingGhLinkTokenRef.current = String(pollData.pendingGhLinkToken);
        }
        setMembershipStatusMsg(`❌ ${pollData.error || 'GitHub login did not match an account.'}`);
      }
    } catch {
      if (ghPollTimerRef.current) window.clearTimeout(ghPollTimerRef.current);
      ghPollTimerRef.current = window.setTimeout(
        () => pollWebGitHubDeviceNow(deviceCode, false, delayMs),
        delayMs
      );
    }
  };

  const handleStartWebGitHubLogin = async () => {
    setMembershipStatusMsg('⏳ Requesting GitHub OAuth Device Code...');
    if (ghPollTimerRef.current) window.clearTimeout(ghPollTimerRef.current);
    try {
      const resp = await fetch('https://api.silphscopepvp.com/v1/auth/github/device-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC }
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setMembershipStatusMsg(`❌ ${data?.error || 'Failed to start GitHub login.'}`);
        return;
      }
      const codeInfo = {
        device_code: data.device_code,
        user_code: data.user_code,
        verification_uri: data.verification_uri
      };
      setGhDeviceCodeInfo(codeInfo);
      try {
        navigator.clipboard.writeText(data.user_code);
      } catch {}
      window.open(data.verification_uri, '_blank', 'noopener');
      setMembershipStatusMsg(
        `🐙 Enter code ${data.user_code} on GitHub (copied to clipboard). Auto-unlocks when you return!`
      );

      const initialDelayMs = (Math.max(5, Number(data.interval) || 5) + 0.6) * 1000;
      lastGhPollMsRef.current = 0;
      ghPollTimerRef.current = window.setTimeout(
        () => pollWebGitHubDeviceNow(data.device_code, false, initialDelayMs),
        initialDelayMs
      );
    } catch (e: any) {
      setMembershipStatusMsg(`⚠️ Error starting GitHub login: ${e?.message || 'offline'}`);
    }
  };

  const handleSaveWebPassword = async () => {
    const cleanName = webScreenName.trim();
    const newPw = webNewPassword.trim();
    if (!cleanName || newPw.length < 8) {
      setMembershipStatusMsg('⚠️ Enter your Trainer ID and a new password of at least 8 characters.');
      return;
    }
    try {
      const resp = await fetch('https://api.silphscopepvp.com/v1/auth/set-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Vault-Session': webSessionToken,
          'X-SilphScope-Unlock-Key': webUnlockKey.trim().toUpperCase()
        },
        body: JSON.stringify({
          screenName: cleanName,
          newPassword: newPw,
          sessionToken: webSessionToken,
          unlockKey: webUnlockKey.trim().toUpperCase()
        })
      });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        if (data.sessionToken) {
          setWebSessionToken(data.sessionToken);
          localStorage.setItem('sspvp_vault_session', data.sessionToken);
        }
        setWebNewPassword('');
        setMembershipStatusMsg(`✅ Password saved for @${cleanName}! You can now sign in with Username + Password anywhere.`);
      } else {
        setMembershipStatusMsg(`❌ ${data?.error || 'Failed to save password.'}`);
      }
    } catch (e: any) {
      setMembershipStatusMsg(`⚠️ Error saving password: ${e?.message || 'offline'}`);
    }
  };

  const handleUpdateWebVaultVisibility = async (
    vis: 'public_only' | 'starred_only' | 'starred_and_public' | 'all' | 'none'
  ) => {
    setWebVaultVisibility(vis);
    const cleanName = webScreenName.trim();
    if (!cleanName) return;
    try {
      const resp = await fetch('https://api.silphscopepvp.com/v1/replays/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Vault-Session': webSessionToken,
          'X-SilphScope-Unlock-Key': webUnlockKey.trim().toUpperCase()
        },
        body: JSON.stringify({
          publicVisibility: vis,
          sessionToken: webSessionToken,
          unlockKey: webUnlockKey.trim().toUpperCase()
        })
      });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        const label =
          vis === 'public_only'
            ? '🔒 Private (Only Shows Videos Made Public)'
            : vis === 'starred_only'
            ? '⭐ Starred Only'
            : vis === 'starred_and_public'
            ? '⭐+🌐 Starred + Private (Starred or Made Public)'
            : vis === 'all'
            ? '🌐 All Videos Shared (Overrides Per-Video Private)'
            : '🚫 No Videos Shared Without Login';
        setMembershipStatusMsg(`✅ Updated @${cleanName}'s DVR Vault visibility to: ${label}`);
      }
    } catch {}
  };

  // v6.00 AI Advice HUD Position ("bottom" default for higher visibility vs "top")
  const [aiAdviceHudPosition, setAiAdviceHudPositionState] = useState<'bottom' | 'top'>(() => {
    try {
      const adv = (new URLSearchParams(window.location.search).get('adv') || '').trim().toLowerCase();
      if (adv === 'top') return 'top';
      if (adv === 'bottom' || adv === 'bot') return 'bottom';
      return localStorage.getItem('gbl_ai_advice_hud_position') === 'top' ? 'top' : 'bottom';
    } catch {
      return 'bottom';
    }
  });

  // Overlay HUD Mode ("compact" default vs "full") & Modular 6-Toggle Compact HUD Customizer
  const [overlayHudMode, setOverlayHudModeState] = useState<'full' | 'compact'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawHud = (params.get('hud') || '').trim().toLowerCase();
      if (rawHud === 'compact') return 'compact';
      if (rawHud === 'full' || rawHud === 'live') return 'full';
      if (
        params.has('cmp') || params.has('opp') || params.has('my') ||
        params.has('coach') || params.has('matrix') || params.has('mtx') ||
        params.has('pace') || params.has('pacing') || params.has('tb')
      ) {
        return 'compact';
      }
      return localStorage.getItem('gbl_overlay_hud_mode') === 'full' ? 'full' : 'compact';
    } catch {
      return 'compact';
    }
  });

  const [compactHudConfig, setCompactHudConfigState] = useState<CompactHudConfig>(() => {
    const cfg: CompactHudConfig = { ...DEFAULT_COMPACT_HUD_CONFIG };
    try {
      const savedRaw = localStorage.getItem('gbl_compact_hud_cfg_v2');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.showOppAttacks !== undefined) cfg.showOppAttacks = !!parsed.showOppAttacks;
          if (parsed.showMyAttacks !== undefined) cfg.showMyAttacks = !!parsed.showMyAttacks;
          if (parsed.showCoach !== undefined) cfg.showCoach = !!parsed.showCoach;
          if (parsed.showMatrix !== undefined) cfg.showMatrix = !!parsed.showMatrix;
          if (parsed.showPacing !== undefined) cfg.showPacing = !!parsed.showPacing;
          if (parsed.toolbarMode === 'always' || parsed.toolbarMode === 'hidden' || parsed.toolbarMode === 'auto') {
            cfg.toolbarMode = parsed.toolbarMode;
          }
        }
      }
      const params = new URLSearchParams(window.location.search);
      if (params.has('cmp')) {
        const cmpRaw = (params.get('cmp') || '').trim().toLowerCase();
        if (cmpRaw === 'none' || cmpRaw === '') {
          cfg.showOppAttacks = false;
          cfg.showMyAttacks = false;
          cfg.showCoach = false;
          cfg.showMatrix = false;
          cfg.showPacing = false;
        } else {
          const tokens = new Set(cmpRaw.split(',').map((s) => s.trim()).filter(Boolean));
          cfg.showOppAttacks = tokens.has('opp');
          cfg.showMyAttacks = tokens.has('my') || tokens.has('mine');
          cfg.showCoach = tokens.has('coach');
          cfg.showMatrix = tokens.has('matrix') || tokens.has('mtx');
          cfg.showPacing = tokens.has('pace') || tokens.has('pacing');
        }
      }
      const oppOvr = parseBoolParam(params, 'opp');
      if (oppOvr !== null) cfg.showOppAttacks = oppOvr;
      const myOvr = parseBoolParam(params, 'my');
      if (myOvr !== null) cfg.showMyAttacks = myOvr;
      const coachOvr = parseBoolParam(params, 'coach');
      if (coachOvr !== null) cfg.showCoach = coachOvr;
      const mtxOvr = parseBoolParam(params, 'matrix') ?? parseBoolParam(params, 'mtx');
      if (mtxOvr !== null) cfg.showMatrix = mtxOvr;
      const paceOvr = parseBoolParam(params, 'pace') ?? parseBoolParam(params, 'pacing');
      if (paceOvr !== null) cfg.showPacing = paceOvr;
      const tbParam = (params.get('tb') || '').trim().toLowerCase();
      if (tbParam === 'auto' || tbParam === 'always' || tbParam === 'hidden') {
        cfg.toolbarMode = tbParam;
      }
    } catch {}
    return cfg;
  });

  const [showShieldDecisionOverlay, setShowShieldDecisionOverlayState] = useState<boolean>(() => {
    try {
      const shOvr = parseBoolParam(new URLSearchParams(window.location.search), 'sh');
      if (shOvr !== null) return shOvr;
      const saved = localStorage.getItem('gbl_show_shield_decision_overlay');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [simHudShareCopied, setSimHudShareCopied] = useState<boolean>(false);

  const buildSimHudQueryString = (
    modeVal: 'full' | 'compact',
    cmpVal: CompactHudConfig,
    shieldVal: boolean,
    advVal: 'bottom' | 'top'
  ) => {
    const qs = new URLSearchParams();
    qs.set('view', 'app');
    if (modeVal === 'compact') {
      qs.set('hud', 'compact');
      const cmpList: string[] = [];
      if (cmpVal.showOppAttacks) cmpList.push('opp');
      if (cmpVal.showMyAttacks) cmpList.push('my');
      if (cmpVal.showCoach) cmpList.push('coach');
      if (cmpVal.showMatrix) cmpList.push('matrix');
      if (cmpVal.showPacing) cmpList.push('pace');
      qs.set('cmp', cmpList.length > 0 ? cmpList.join(',') : 'none');
      if (cmpVal.toolbarMode !== 'auto') qs.set('tb', cmpVal.toolbarMode);
      qs.set('sh', shieldVal ? '1' : '0');
    } else {
      qs.set('hud', 'full');
      if (!shieldVal) qs.set('sh', '0');
    }
    if (advVal === 'top') qs.set('adv', 'top');
    return qs.toString();
  };

  const syncSimHudAddressBar = (
    modeVal: 'full' | 'compact',
    cmpVal: CompactHudConfig,
    shieldVal: boolean,
    advVal: 'bottom' | 'top'
  ) => {
    if (siteView !== 'app') return;
    try {
      const qStr = buildSimHudQueryString(modeVal, cmpVal, shieldVal, advVal);
      window.history.replaceState(null, '', `${window.location.pathname}?${qStr}`);
    } catch {}
  };

  const handleSetAiAdviceHudPosition = (pos: 'bottom' | 'top') => {
    setAiAdviceHudPositionState(pos);
    try {
      localStorage.setItem('gbl_ai_advice_hud_position', pos);
    } catch {}
    syncSimHudAddressBar(overlayHudMode, compactHudConfig, showShieldDecisionOverlay, pos);
  };

  const handleSetOverlayHudMode = (mode: 'full' | 'compact') => {
    setOverlayHudModeState(mode);
    try {
      localStorage.setItem('gbl_overlay_hud_mode', mode);
    } catch {}
    syncSimHudAddressBar(mode, compactHudConfig, showShieldDecisionOverlay, aiAdviceHudPosition);
  };

  const updateCompactHudConfig = (updater: CompactHudConfig | ((prev: CompactHudConfig) => CompactHudConfig)) => {
    setCompactHudConfigState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('gbl_compact_hud_cfg_v2', JSON.stringify(next));
      } catch {}
      syncSimHudAddressBar(overlayHudMode, next, showShieldDecisionOverlay, aiAdviceHudPosition);
      return next;
    });
  };

  const applySimulatorCompactPreset = (preset: 'moves_default' | 'minimal' | 'coach_moves' | 'full_lite') => {
    const next: CompactHudConfig =
      preset === 'minimal'
        ? { showOppAttacks: false, showMyAttacks: false, showCoach: true, showMatrix: false, showPacing: true, toolbarMode: 'auto' }
        : preset === 'coach_moves'
        ? { showOppAttacks: true, showMyAttacks: false, showCoach: true, showMatrix: false, showPacing: true, toolbarMode: 'auto' }
        : preset === 'full_lite'
        ? { showOppAttacks: true, showMyAttacks: true, showCoach: true, showMatrix: true, showPacing: true, toolbarMode: 'auto' }
        : { ...DEFAULT_COMPACT_HUD_CONFIG };
    updateCompactHudConfig(next);
  };

  const handleSetCompactHudShowMatrix = (show: boolean) => {
    updateCompactHudConfig((prev) => ({ ...prev, showMatrix: show }));
  };

  const handleSetShowShieldDecisionOverlay = (show: boolean) => {
    setShowShieldDecisionOverlayState(show);
    try {
      localStorage.setItem('gbl_show_shield_decision_overlay', String(show));
    } catch {}
    syncSimHudAddressBar(overlayHudMode, compactHudConfig, show, aiAdviceHudPosition);
  };

  const buildSimulatorHudShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://silphscopepvp.com';
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    const qStr = buildSimHudQueryString(overlayHudMode, compactHudConfig, showShieldDecisionOverlay, aiAdviceHudPosition);
    return `${origin}${path}?${qStr}`;
  };

  const handleShareSimulatorHudConfig = () => {
    const url = buildSimulatorHudShareUrl();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          setSimHudShareCopied(true);
          window.setTimeout(() => setSimHudShareCopied(false), 1800);
        }).catch(() => {
          window.prompt('Copy HUD Share Link:', url);
        });
        return;
      }
    } catch {}
    window.prompt('Copy HUD Share Link:', url);
  };

  const compactHudShowMatrix = compactHudConfig.showMatrix;

  // v6.00 📊 Meta Tab State (Mode-Independent League Selectors, Scope Toggle & Collapsible Drawer Default Collapsed)
  const [metaTabGblLeague, setMetaTabGblLeague] = useState<LeagueType>(() => {
    try {
      return (localStorage.getItem('gbl_meta_tab_league_gbl') as LeagueType) || 'GREAT LEAGUE';
    } catch {
      return 'GREAT LEAGUE';
    }
  });
  const [metaTabShow6League, setMetaTabShow6League] = useState<LeagueType>(() => {
    try {
      return (localStorage.getItem('gbl_meta_tab_league_show6') as LeagueType) || 'Battle Frontier (Spectral)';
    } catch {
      return 'Battle Frontier (Spectral)';
    }
  });
  const [metaTabScope, setMetaTabScope] = useState<'season' | 'last25' | 'last50'>('season');
  const [isMetaSettingsOpen, setIsMetaSettingsOpen] = useState<boolean>(false);
  const [gblLogWeightCapPct, setGblLogWeightCapPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_meta_log_weight_cap_pct'));
      if (!Number.isNaN(saved) && saved >= 0 && saved <= 100) return saved;
    } catch {}
    return 70;
  });
  const [gblRecencyDecay, setGblRecencyDecay] = useState<0.02 | 0.04 | 0.07>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_meta_recency_decay_lambda'));
      if (saved === 0.02 || saved === 0.04 || saved === 0.07) return saved;
    } catch {}
    return 0.04;
  });
  const [show6RecencyDecay, setShow6RecencyDecay] = useState<0.02 | 0.04 | 0.07>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_show6_recency_decay_lambda'));
      if (saved === 0.02 || saved === 0.04 || saved === 0.07) return saved;
    } catch {}
    return 0.04;
  });
  // v6.01 GBL Blind 3 Limited Cup Same-CP Standard League Blending (Default: 50% fade start weight & Fast 0.10 decay)
  const [limitedStdBlendPctGbl, setLimitedStdBlendPctGbl] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('gbl_limited_std_blend_pct_gbl_v601');
      if (saved !== null) {
        const n = Number(saved);
        if (!Number.isNaN(n) && n >= 0 && n <= 100) return n;
      }
    } catch {}
    return 50;
  });
  const [limitedStdDecayGbl, setLimitedStdDecayGbl] = useState<0.03 | 0.06 | 0.10>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_limited_std_decay_gbl_v601'));
      if (saved === 0.03 || saved === 0.06 || saved === 0.10) return saved;
    } catch {}
    return 0.10;
  });
  const [limitedStdBlendPctShow6, setLimitedStdBlendPctShow6] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('gbl_limited_std_blend_pct_show6');
      if (saved !== null) {
        const n = Number(saved);
        if (!Number.isNaN(n) && n >= 0 && n <= 100) return n;
      }
    } catch {}
    return 25;
  });
  const [limitedStdDecayShow6, setLimitedStdDecayShow6] = useState<0.03 | 0.06 | 0.10>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_limited_std_decay_show6'));
      if (saved === 0.03 || saved === 0.06 || saved === 0.10) return saved;
    } catch {}
    return 0.06;
  });

  // Anti-Meta Team Builder State (Team Presets Page: 0, 1, or 2 Featured Pokémon + Multi-Cup -> 5 ABB, 5 ABC & 5 Duo-Core Teams)
  const [showAntiMetaBuilder, setShowAntiMetaBuilder] = useState<boolean>(true);
  const [antiMetaLeague, setAntiMetaLeague] = useState<LeagueType>('GREAT LEAGUE');
  const [antiMetaSelectedCpTier, setAntiMetaSelectedCpTier] = useState<'GL' | 'UL' | 'ML' | 'ALL'>('GL');
  const [antiMetaSelectedLeagues, setAntiMetaSelectedLeagues] = useState<LeagueType[]>(['GREAT LEAGUE']);
  const [antiMetaFeat1, setAntiMetaFeat1] = useState<string>('');
  const [antiMetaFeat2, setAntiMetaFeat2] = useState<string>('');
  const [antiMetaDropdownSlot, setAntiMetaDropdownSlot] = useState<1 | 2 | null>(null);
  const [antiMetaResult, setAntiMetaResult] = useState<AntiMetaTeamBuilderResult | null>(null);
  const [antiMetaResultsList, setAntiMetaResultsList] = useState<AntiMetaTeamBuilderResult[]>([]);
  const [antiMetaResultCupFilter, setAntiMetaResultCupFilter] = useState<string>('ALL');
  const [isGeneratingAntiMeta, setIsGeneratingAntiMeta] = useState<boolean>(false);

  const isAntiMetaLeagueUnlocked = (lg: string, tier: string): boolean => {
    const normLg = normalizeLeagueName(lg);
    const isGlOrMl = normLg === 'GREAT LEAGUE' || normLg === 'MASTER LEAGUE';
    const isCore3 = isGlOrMl || normLg === 'ULTRA LEAGUE';
    if (tier === 'free') return isGlOrMl;
    if (tier === 'supporter') return isCore3;
    return true;
  };

  const getVisibleAntiMetaCups = (
    cpTier: 'GL' | 'UL' | 'ML' | 'ALL',
    mode: AppCombatMode,
    gblLeagues: LeagueType[],
    show6Leagues: LeagueType[]
  ): LeagueType[] => {
    const targetCp = cpTier === 'GL' ? 'GREAT' : cpTier === 'UL' ? 'ULTRA' : cpTier === 'ML' ? 'MASTER' : 'ALL';
    const openForTier: LeagueType[] =
      cpTier === 'GL'
        ? ['GREAT LEAGUE']
        : cpTier === 'UL'
        ? ['ULTRA LEAGUE']
        : cpTier === 'ML'
        ? ['MASTER LEAGUE']
        : ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'];
    const modePool = mode === 'show6' ? show6Leagues : gblLeagues;
    const seen = new Set<string>();
    const combined: LeagueType[] = [];
    for (const lg of [...openForTier, ...modePool]) {
      const k = normalizeLeagueName(lg);
      if (!seen.has(k)) {
        seen.add(k);
        if (targetCp === 'ALL' || resolveLeagueCpTier(lg) === targetCp) {
          combined.push(lg);
        }
      }
    }
    const orderRank = (x: string) => {
      const u = normalizeLeagueName(x);
      if (u === 'GREAT LEAGUE') return 0;
      if (u === 'ULTRA LEAGUE') return 1;
      if (u === 'MASTER LEAGUE') return 2;
      if (u.includes('MEGA')) return 3;
      return 4;
    };
    return combined.sort((a, b) => {
      const ra = orderRank(a);
      const rb = orderRank(b);
      return ra !== rb ? ra - rb : a.localeCompare(b);
    });
  };

  // Floating Overlay Visibility & Competitive Log-Only Stealth Mode State
  const [isOverlayVisible, setIsOverlayVisible] = useState(true);
  const [isLogOnlyStealthMode, setIsLogOnlyStealthMode] = useState(false);

  // PvPoke Gamemaster + League Rankings Sync State
  const [isSyncingPvPoke, setIsSyncingPvPoke] = useState(false);
  const [pvPokeSyncStatus, setPvPokeSyncStatus] = useState<string>('Syncing GameMaster & 4 League Rankings...');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => {
    try {
      return localStorage.getItem('gbl_last_sync_timestamp') || 'Not synced yet';
    } catch {
      return 'Not synced yet';
    }
  });
  const [dbTelemetry, setDbTelemetry] = useState(() => getPvPokeDatabaseTelemetry());

  // Drag-and-drop state for rearranging Team Presets
  const [draggedPresetIndex, setDraggedPresetIndex] = useState<number | null>(null);
  const [dragOverPresetIndex, setDragOverPresetIndex] = useState<number | null>(null);

  // Autocomplete pop-down state for Team Builder UI slots (1, 2, 3)
  const [activeAutocompleteSlot, setActiveAutocompleteSlot] = useState<1 | 2 | 3 | null>(null);
  const [autocompleteHighlightIdx, setAutocompleteHighlightIdx] = useState<number>(0);

  // App Setting (Not in Overlay): Opponent Fast Move Count Basis ("my_fasts" default vs "opp_fasts")
  const [oppCountMode, setOppCountMode] = useState<OppCountMode>(() => {
    try {
      const saved = localStorage.getItem('gbl_opp_count_mode');
      return saved === 'opp_fasts' ? 'opp_fasts' : 'my_fasts';
    } catch {
      return 'my_fasts';
    }
  });

  const handleSetOppCountMode = (mode: OppCountMode) => {
    setOppCountMode(mode);
    try {
      localStorage.setItem('gbl_opp_count_mode', mode);
    } catch {}
  };

  // App Setting: Enable 4 Charged Moves in Overlay (Default: false -> 3 moves)
  const [enable4ChargedMoves, setEnable4ChargedMoves] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gbl_enable_4_charged_moves') === 'true';
    } catch {
      return false;
    }
  });

  const handleSetEnable4ChargedMoves = (enabled: boolean) => {
    setEnable4ChargedMoves(enabled);
    try {
      localStorage.setItem('gbl_enable_4_charged_moves', String(enabled));
    } catch {}
  };

  // App Setting: Disable Battle Toast Messages (Default: false -> Toasts Enabled)
  const [disableBattleToasts, setDisableBattleToasts] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gbl_disable_battle_toasts') === 'true';
    } catch {
      return false;
    }
  });

  const handleSetDisableBattleToasts = (disabled: boolean) => {
    setDisableBattleToasts(disabled);
    try {
      localStorage.setItem('gbl_disable_battle_toasts', String(disabled));
    } catch {}
  };

  // App Setting: Show Lead & Swap Tactical Recommendations GUI Row in Overlay (Default: true -> Enabled)
  const [showTacticalRec, setShowTacticalRec] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_show_tactical_rec');
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });

  const handleSetShowTacticalRec = (show: boolean) => {
    setShowTacticalRec(show);
    try {
      localStorage.setItem('gbl_show_tactical_rec', String(show));
    } catch {}
  };

  // v6.02 One-Time Optimal Scanner Defaults Migration (HP = ON, Energy = ON, 2 Samples, ±2% Tol, 200ms Lead, +1t Offset, Strict Alt Fast, 8% Chip Tol, 4.0s Swap Rollback)
  const [enableHpTracking, setEnableHpTracking] = useState<boolean>(() => {
    try {
      const migrated602 = localStorage.getItem('gbl_v602_scanner_defaults_migrated') === 'true';
      if (!migrated602) {
        localStorage.setItem('gbl_v602_scanner_defaults_migrated', 'true');
        localStorage.setItem('gbl_installed_version_code', '1602');
        localStorage.setItem('gbl_enable_hp_tracking', 'true');
        localStorage.setItem('gbl_enable_energy_tracking', 'true');
        localStorage.setItem('gbl_hp_debounce_samples', '2');
        localStorage.setItem('gbl_energy_debounce_samples', '2');
        localStorage.setItem('gbl_proactive_energy_lead_ms', '200');
        localStorage.setItem('gbl_fast_detect_turn_offset', '1');
        localStorage.setItem('gbl_alt_fast_detect_strictness', 'strict');
        localStorage.setItem('gbl_shield_chip_tolerance_pct', '8');
        localStorage.setItem('gbl_swap_throw_rollback_window_ms', '4000');
        return true;
      }
      const saved = localStorage.getItem('gbl_enable_hp_tracking');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleSetEnableHpTracking = (enabled: boolean) => {
    setEnableHpTracking(enabled);
    try {
      localStorage.setItem('gbl_enable_hp_tracking', String(enabled));
    } catch {}
  };

  const [enableEnergyTracking, setEnableEnergyTracking] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_enable_energy_tracking');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleSetEnableEnergyTracking = (enabled: boolean) => {
    setEnableEnergyTracking(enabled);
    try {
      localStorage.setItem('gbl_enable_energy_tracking', String(enabled));
    } catch {}
  };

  // v3.89 Settings: Independent HP Bar Meter Debounce (2..4 matching samples, ±2% HP tolerance)
  const [hpDebounceSamples, setHpDebounceSamples] = useState<2 | 3 | 4>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_hp_debounce_samples'));
      if (saved === 2 || saved === 3 || saved === 4) return saved;
    } catch {}
    return 2;
  });

  const updateHpDebounceSamples = (samples: 2 | 3 | 4) => {
    setHpDebounceSamples(samples);
    try {
      localStorage.setItem('gbl_hp_debounce_samples', String(samples));
    } catch {}
  };

  // v3.86 Settings: Low-Latency Energy Meter Debounce (2..4 matching samples, ±2% circle fill tolerance) & Live Energy Update Toasts
  const [energyDebounceSamples, setEnergyDebounceSamples] = useState<2 | 3 | 4>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_energy_debounce_samples'));
      if (saved === 2 || saved === 3 || saved === 4) return saved;
    } catch {}
    return 2;
  });

  const updateEnergyDebounceSamples = (samples: 2 | 3 | 4) => {
    setEnergyDebounceSamples(samples);
    try {
      localStorage.setItem('gbl_energy_debounce_samples', String(samples));
    } catch {}
  };

  // v6.02 Settings: Proactive Fast-Move Energy Lead Time (0ms Off, 200ms Default, 300ms, 400ms) with >500ms 1-Turn Lag Rollback
  const [proactiveEnergyLeadMs, setProactiveEnergyLeadMs] = useState<0 | 200 | 300 | 400>(() => {
    try {
      const saved = localStorage.getItem('gbl_proactive_energy_lead_ms');
      if (saved !== null) {
        const num = Number(saved);
        if (num === 0 || num === 200 || num === 300 || num === 400) return num;
      }
    } catch {}
    return 200;
  });

  const updateProactiveEnergyLeadMs = (leadMs: 0 | 200 | 300 | 400) => {
    setProactiveEnergyLeadMs(leadMs);
    try {
      localStorage.setItem('gbl_proactive_energy_lead_ms', String(leadMs));
    } catch {}
  };

  const [energyUpdateToasts, setEnergyUpdateToasts] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_energy_update_toasts');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });

  const toggleEnergyUpdateToasts = () => {
    setEnergyUpdateToasts((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('gbl_energy_update_toasts', String(next));
      } catch {}
      return next;
    });
  };

  const [fastDetectTurnOffset, setFastDetectTurnOffset] = useState<0 | 1 | 2 | 3>(() => {
    try {
      const saved = localStorage.getItem('gbl_fast_detect_turn_offset');
      if (saved !== null) {
        const num = Number(saved);
        if (num === 0 || num === 1 || num === 2 || num === 3) return num;
      }
    } catch {}
    return 1;
  });

  const handleSetFastDetectTurnOffset = (offset: 0 | 1 | 2 | 3) => {
    setFastDetectTurnOffset(offset);
    try {
      localStorage.setItem('gbl_fast_detect_turn_offset', String(offset));
    } catch {}
  };

  // v6.02 New Scanner Tuning Controls: Alt Fast Strictness, Pre-Zoom Shield Chip Tolerance, Swap-Throw Rollback Window
  const [altFastDetectStrictness, setAltFastDetectStrictness] = useState<'strict' | 'balanced' | 'aggressive'>(() => {
    try {
      const saved = localStorage.getItem('gbl_alt_fast_detect_strictness');
      if (saved === 'strict' || saved === 'balanced' || saved === 'aggressive') return saved;
    } catch {}
    return 'strict';
  });

  const handleSetAltFastDetectStrictness = (mode: 'strict' | 'balanced' | 'aggressive') => {
    setAltFastDetectStrictness(mode);
    try {
      localStorage.setItem('gbl_alt_fast_detect_strictness', mode);
    } catch {}
  };

  const [shieldChipTolerancePct, setShieldChipTolerancePct] = useState<3 | 6 | 8 | 10>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_shield_chip_tolerance_pct'));
      if (saved === 3 || saved === 6 || saved === 8 || saved === 10) return saved;
    } catch {}
    return 8;
  });

  const handleSetShieldChipTolerancePct = (tol: 3 | 6 | 8 | 10) => {
    setShieldChipTolerancePct(tol);
    try {
      localStorage.setItem('gbl_shield_chip_tolerance_pct', String(tol));
    } catch {}
  };

  const [swapThrowRollbackWindowMs, setSwapThrowRollbackWindowMs] = useState<0 | 3000 | 4000 | 5000>(() => {
    try {
      const saved = localStorage.getItem('gbl_swap_throw_rollback_window_ms');
      if (saved !== null) {
        const num = Number(saved);
        if (num === 0 || num === 3000 || num === 4000 || num === 5000) return num;
      }
    } catch {}
    return 4000;
  });

  // v6.06: Haptics & Tactical Vibration Alerts (Synchronized with Swap Clock & Charged Move Blink Indicators)
  const [hapticMasterEnabled, setHapticMasterEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_haptic_master_enabled');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [hapticOppSwapEnabled, setHapticOppSwapEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_haptic_opp_swap_enabled');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [hapticOppSwapWarnSec, setHapticOppSwapWarnSec] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_haptic_opp_swap_warn_sec'));
      if (saved >= 2 && saved <= 10) return saved;
    } catch {}
    return 5;
  });
  const [hapticOppChargeWarnEnabled, setHapticOppChargeWarnEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_haptic_opp_charge_warn_enabled');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [hapticChargeTimingFasts, setHapticChargeTimingFasts] = useState<1 | 2>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_haptic_charge_timing_fasts'));
      if (saved === 1 || saved === 2) return saved;
    } catch {}
    return 1;
  });

  const triggerWebSinglePulse = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(80);
      }
    } catch {}
  };

  const triggerWebDoublePulse = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([80, 80, 80]);
      }
    } catch {}
  };

  const handleSetSwapThrowRollbackWindowMs = (winMs: 0 | 3000 | 4000 | 5000) => {
    setSwapThrowRollbackWindowMs(winMs);
    try {
      localStorage.setItem('gbl_swap_throw_rollback_window_ms', String(winMs));
    } catch {}
  };

  // v3.80 Simulator Interactive State: Opponent Fast Move Confirmation Status & Confirmed Used Opponent Charged Moves
  const [simOppFastMoveStatus, setSimOppFastMoveStatus] = useState<'unconfirmed' | 'confirmed_standard' | 'confirmed_non_standard'>('unconfirmed');
  const [simConfirmedOppMoves, setSimConfirmedOppMoves] = useState<string[]>([]);

  const minimizeHoldTimerRef = useRef<number | null>(null);
  const minimizeHoldTriggeredRef = useRef<boolean>(false);

  const [showArchetypePlaybook, setShowArchetypePlaybook] = useState<boolean>(false);

  // App-Level Setting: Overlay Screen Width Scale (50% - 100%, Default 78%, step 2%)
  const [overlayScalePct, setOverlayScalePct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gbl_overlay_scale_pct'));
      if (!Number.isNaN(saved) && saved >= 50 && saved <= 100) {
        return Math.round(saved / 2) * 2;
      }
    } catch {}
    return 78;
  });

  const handleSetOverlayScalePct = (pct: number) => {
    const clamped = Math.max(50, Math.min(100, Math.round(pct / 2) * 2));
    setOverlayScalePct(clamped);
    try {
      localStorage.setItem('gbl_overlay_scale_pct', String(clamped));
    } catch {}
  };

  // App-Level Setting: Overlay Background Transparency (0% - 100%, Default 50%, step 2%)
  const [overlayTransparencyPct, setOverlayTransparencyPct] = useState<number>(() => {
    try {
      const migrated = localStorage.getItem('gbl_v702_overlay_transparency_50_migrated');
      const saved = localStorage.getItem('gbl_overlay_transparency_pct');
      if (!migrated) {
        localStorage.setItem('gbl_v702_overlay_transparency_50_migrated', '1');
        if (saved === null || saved === '72') {
          localStorage.setItem('gbl_overlay_transparency_pct', '50');
          return 50;
        }
      }
      if (saved !== null) {
        const num = Number(saved);
        if (!Number.isNaN(num) && num >= 0 && num <= 100) {
          return Math.round(num / 2) * 2;
        }
      }
    } catch {}
    return 50;
  });

  const handleSetOverlayTransparencyPct = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct / 2) * 2));
    setOverlayTransparencyPct(clamped);
    try {
      localStorage.setItem('gbl_overlay_transparency_pct', String(clamped));
    } catch {}
  };

  // App-Level Setting: Universal Overlay Transparency (Default OFF)
  const [universalOverlayTransparency, setUniversalOverlayTransparency] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gbl_universal_overlay_transparency') === 'true';
    } catch {}
    return false;
  });

  // Cross-subdomain theme cookies (.silphscopepvp.com) for signed-in continuity across App, Marketing & Cloud Vault
  const readSharedThemeCookie = (name: string): string => {
    try {
      const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
    } catch {
      return '';
    }
  };

  const writeSharedThemeCookies = (themeId: string, watermarkOn: boolean) => {
    try {
      const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
      const sec = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `sspvp_theme=${encodeURIComponent(normalizeAppThemeId(themeId))}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
      document.cookie = `sspvp_watermark=${watermarkOn ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
    } catch {}
  };

  const clearSharedThemeCookies = () => {
    try {
      const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
      const sec = window.location.protocol === 'https:' ? '; Secure' : '';
      ['sspvp_theme', 'sspvp_watermark'].forEach((ck) => {
        document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${dom}${sec}`;
        document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${sec}`;
      });
    } catch {}
  };

  // App-Level Setting: App & Overlay Theme + Background Emblem Watermark (Dual-Default: Duel Scope Midnight Black)
  const [appThemeId, setAppThemeId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbl_app_theme_id');
      if (saved) {
        const norm = normalizeAppThemeId(saved);
        if (norm !== saved) localStorage.setItem('gbl_app_theme_id', norm);
        return norm;
      }
      const hasSess = Boolean(localStorage.getItem('sspvp_vault_session') || readSharedThemeCookie('sspvp_vault_session'));
      if (hasSess) {
        const ckTheme = readSharedThemeCookie('sspvp_theme');
        if (ckTheme) {
          const normCk = normalizeAppThemeId(ckTheme);
          localStorage.setItem('gbl_app_theme_id', normCk);
          return normCk;
        }
      }
    } catch {}
    return DEFAULT_APP_THEME_ID;
  });

  const [showThemeWatermark, setShowThemeWatermark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gbl_show_theme_watermark');
      if (saved !== null) return saved === 'true';
      const hasSess = Boolean(localStorage.getItem('sspvp_vault_session') || readSharedThemeCookie('sspvp_vault_session'));
      if (hasSess) {
        const ckWm = readSharedThemeCookie('sspvp_watermark');
        if (ckWm === '0' || ckWm === 'false') return false;
      }
    } catch {}
    return true;
  });

  const latestThemeRef = useRef<string>(appThemeId);
  const latestWatermarkRef = useRef<boolean>(showThemeWatermark);
  const latestUniversalTransparencyRef = useRef<boolean>(universalOverlayTransparency);
  const latestGblOrderIdsRef = useRef<string[]>([]);
  const latestShow6OrderIdsRef = useRef<string[]>([]);
  latestThemeRef.current = appThemeId;
  latestWatermarkRef.current = showThemeWatermark;
  latestUniversalTransparencyRef.current = universalOverlayTransparency;

  const scheduleD1TeamOrderPush = (mode: 'gbl' | 'show6', orderedIds: string[], _updatedAtMs: number) => {
    try {
      if (mode === 'show6') latestShow6OrderIdsRef.current = orderedIds;
      else latestGblOrderIdsRef.current = orderedIds;
      scheduleDebouncedD1Sync(1500);
    } catch {}
  };

  const scheduleD1ThemeSettingsPush = (
    nextThemeId: string,
    nextWatermark: boolean,
    _updatedAtMs: number,
    _nextUniversalTransparency: boolean = latestUniversalTransparencyRef.current
  ) => {
    try {
      writeSharedThemeCookies(nextThemeId, nextWatermark);
      scheduleDebouncedD1Sync(1200);
    } catch {}
  };

  const applyPulledD1ThemeSettings = (
    pulledSettings: Record<string, string> | null | undefined,
    pulledSettingsUpdAt: number,
    forceApply: boolean = false
  ) => {
    if (!pulledSettings || typeof pulledSettings !== 'object') return false;
    let localSettingsUpdAt = 0;
    try {
      localSettingsUpdAt = Number(localStorage.getItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY)) || 0;
    } catch {}
    if (!forceApply && localSettingsUpdAt > 0 && pulledSettingsUpdAt <= localSettingsUpdAt) return false;
    let changed = false;
    let nextT = latestThemeRef.current;
    let nextWm = latestWatermarkRef.current;
    if (Object.prototype.hasOwnProperty.call(pulledSettings, 'S:gbl_app_theme_id')) {
      nextT = normalizeAppThemeId(pulledSettings['S:gbl_app_theme_id']);
      setAppThemeId(nextT);
      try {
        localStorage.setItem('gbl_app_theme_id', nextT);
      } catch {}
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(pulledSettings, 'B:gbl_show_theme_watermark')) {
      const rawWm = String(pulledSettings['B:gbl_show_theme_watermark'] || '').trim().toLowerCase();
      nextWm = rawWm !== 'false' && rawWm !== '0';
      setShowThemeWatermark(nextWm);
      try {
        localStorage.setItem('gbl_show_theme_watermark', String(nextWm));
      } catch {}
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(pulledSettings, 'B:universal_overlay_transparency')) {
      const rawUt = String(pulledSettings['B:universal_overlay_transparency'] || '').trim().toLowerCase();
      const nextUt = rawUt === 'true' || rawUt === '1';
      setUniversalOverlayTransparency(nextUt);
      try {
        localStorage.setItem('gbl_universal_overlay_transparency', String(nextUt));
      } catch {}
      changed = true;
    }
    if (changed) {
      writeSharedThemeCookies(nextT, nextWm);
      if (pulledSettingsUpdAt > 0) {
        try {
          localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(pulledSettingsUpdAt));
        } catch {}
      }
    }
    return changed;
  };

  const handleSetAppThemeId = (themeId: string) => {
    const norm = normalizeAppThemeId(themeId);
    const nowMs = Date.now();
    setAppThemeId(norm);
    try {
      localStorage.setItem('gbl_app_theme_id', norm);
      localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(nowMs));
    } catch {}
    scheduleD1ThemeSettingsPush(norm, latestWatermarkRef.current, nowMs);
  };

  const handleSetShowThemeWatermark = (show: boolean) => {
    const nowMs = Date.now();
    setShowThemeWatermark(show);
    try {
      localStorage.setItem('gbl_show_theme_watermark', String(show));
      localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(nowMs));
    } catch {}
    scheduleD1ThemeSettingsPush(latestThemeRef.current, show, nowMs);
  };

  const handleSetUniversalOverlayTransparency = (enabled: boolean) => {
    const nowMs = Date.now();
    setUniversalOverlayTransparency(enabled);
    try {
      localStorage.setItem('gbl_universal_overlay_transparency', String(enabled));
      localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(nowMs));
    } catch {}
    scheduleD1ThemeSettingsPush(latestThemeRef.current, latestWatermarkRef.current, nowMs, enabled);
  };

  const activeTheme = useMemo(
    () => WEB_APP_THEMES.find((t) => t.id === appThemeId) || WEB_APP_THEMES[0],
    [appThemeId]
  );

  // Silent startup pull of synced logs, teams, custom coaching notes, built roster & preferences from Cloudflare D1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      runUnifiedD1VaultSync({ silent: true });
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Provisioned Battle Log State (Page 3) + Tombstones + Seasons + 2-Device Sync
  const [deviceId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem('gbl_sync_device_id');
      if (existing) return existing;
      const created = 'web-' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem('gbl_sync_device_id', created);
      return created;
    } catch {
      return 'web-local';
    }
  });

  // v5.00 App Combat Mode: Standard GBL (Blind 3 PvP) vs Show 6 (Battle Frontier / Pick-3)
  const [appCombatMode, setAppCombatModeState] = useState<AppCombatMode>(() => {
    try {
      return localStorage.getItem('gbl_app_combat_mode') === 'show6' ? 'show6' : 'gbl';
    } catch {
      return 'gbl';
    }
  });

  const handleSetAppCombatMode = (mode: AppCombatMode) => {
    setAppCombatModeState(mode);
    try {
      localStorage.setItem('gbl_app_combat_mode', mode);
    } catch {}
    setAntiMetaSelectedCpTier('GL');
    setAntiMetaResult(null);
    setAntiMetaResultsList([]);
    setAntiMetaResultCupFilter('ALL');
    if (mode === 'show6') {
      const defShow6: LeagueType = 'Battle Frontier (Spectral)';
      setAntiMetaSelectedLeagues([defShow6]);
      setAntiMetaLeague(defShow6);
      if (selectedOpponentLeague !== 'AUTO' && !isShow6EligibleLeague(selectedOpponentLeague)) {
        setSelectedOpponentLeague('AUTO');
      }
    } else {
      setAntiMetaSelectedLeagues(['GREAT LEAGUE']);
      setAntiMetaLeague('GREAT LEAGUE');
      if (selectedOpponentLeague !== 'AUTO' && isBattleFrontierLeague(selectedOpponentLeague)) {
        setSelectedOpponentLeague('AUTO');
      }
    }
    setActiveTeamsCpTierFilter('ALL');
    setActiveTeamsLeagueFilter('ALL');
    setLogFilterCpTier('ALL');
    setLogFilterLeague('ALL LEAGUES');
    setStartBattleToast(
      mode === 'show6'
        ? '🏛️ Switched to Show 6 Mode (Spectral / Cauldron / Master • Independent Teams, Trash & Battle Logs)'
        : '🛡️ Switched to Standard GBL Mode (Blind 3 PvP • Independent Teams, Trash & Battle Logs)'
    );
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  // Feature #3: Current GBL ELO (300..3800 or null = Unranked < R20) synced via Cloudflare D1 userSettings
  const [currentUserElo, setCurrentUserElo] = useState<number | null>(() => getCurrentUserEloWeb());
  const [eloHeaderEditOpen, setEloHeaderEditOpen] = useState<boolean>(false);
  const [eloHeaderDraft, setEloHeaderDraft] = useState<string>(() => {
    const cur = getCurrentUserEloWeb();
    return cur !== null ? String(cur) : '';
  });
  const [antiMetaCrowdSnap, setAntiMetaCrowdSnap] = useState<CrowdEloMetaSnapshotWeb | null>(null);

  const handleUpdateCurrentUserElo = (nextRaw: number | string | null) => {
    const parsed = sanitizeUserEloWeb(nextRaw);
    setCurrentUserEloWeb(parsed);
    setCurrentUserElo(parsed);
    setEloHeaderDraft(parsed !== null ? String(parsed) : '');
    setAntiMetaResult(null);
    setAntiMetaResultsList([]);
    try {
      localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(Date.now()));
    } catch {}
    scheduleDebouncedD1Sync(1200);
    return parsed;
  };

  // Independent Battle Logs: Standard GBL ('gbl_battle_logs_v1') vs Show 6 ('gbl_show6_battle_logs_v1')
  const [gblBattleLogs, setGblBattleLogs] = useState<WebBattleLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_battle_logs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [show6BattleLogs, setShow6BattleLogs] = useState<WebBattleLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_show6_battle_logs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const battleLogs = appCombatMode === 'show6' ? show6BattleLogs : gblBattleLogs;
  const setBattleLogs: React.Dispatch<React.SetStateAction<WebBattleLogEntry[]>> =
    appCombatMode === 'show6' ? setShow6BattleLogs : setGblBattleLogs;
  const activeBattleLogStorageKey =
    appCombatMode === 'show6' ? 'gbl_show6_battle_logs_v1' : 'gbl_battle_logs_v1';

  const [aiTrainingLogs, setAiTrainingLogs] = useState<WebAiTrainingLogRecord[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_ai_training_logs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cutoff = Date.now() - AI_LOG_RETENTION_MS;
          return parsed.filter((item: WebAiTrainingLogRecord) => item && item.timestampMs >= cutoff);
        }
      }
    } catch {}
    return [];
  });

  const [deletedLogIds, setDeletedLogIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_deleted_log_ids_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [deletedTeamIds, setDeletedTeamIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_deleted_team_ids_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [pendingTeamSyncConflicts, setPendingTeamSyncConflicts] = useState<TeamSyncDeltaConflict[]>([]);
  const [isApplyingTeamSyncConflicts, setIsApplyingTeamSyncConflicts] = useState<boolean>(false);

  const [gblDeletedBattlesTrash, setGblDeletedBattlesTrash] = useState<WebBattleLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_deleted_battles_trash_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [show6DeletedBattlesTrash, setShow6DeletedBattlesTrash] = useState<WebBattleLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_show6_deleted_battles_trash_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const deletedBattlesTrash = appCombatMode === 'show6' ? show6DeletedBattlesTrash : gblDeletedBattlesTrash;
  const activeDeletedBattlesTrashStorageKey =
    appCombatMode === 'show6' ? 'gbl_show6_deleted_battles_trash_v1' : 'gbl_deleted_battles_trash_v1';

  const [gblDeletedTeamsTrash, setGblDeletedTeamsTrash] = useState<TeamPreset[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_deleted_teams_trash_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [show6DeletedTeamsTrash, setShow6DeletedTeamsTrash] = useState<TeamPreset[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_show6_deleted_teams_trash_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const deletedTeamsTrash = appCombatMode === 'show6' ? show6DeletedTeamsTrash : gblDeletedTeamsTrash;

  const [show6DeletedRostersTrash, setShow6DeletedRostersTrash] = useState<
    Array<{ target: 'MY' | 'OPP'; roster: Show6RosterOf6Preset }>
  >(() => {
    try {
      const raw = localStorage.getItem('gbl_show6_deleted_rosters_trash_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [showBattlesTrashModal, setShowBattlesTrashModal] = useState<boolean>(false);
  const [showTeamsTrashModal, setShowTeamsTrashModal] = useState<boolean>(false);
  const [undoBanner, setUndoBanner] = useState<{ message: string; onUndo: () => void } | null>(null);
  const [exportFormatMode, setExportFormatMode] = useState<'GO_BATTLE_LOG' | 'STANDARD'>('GO_BATTLE_LOG');
  const [tierThresholds, setTierThresholds] = useState<MatchupTierThresholds>(() => getStoredMatchupTierThresholds());
  const [machineBrThresholds, setMachineBrThresholds] = useState<MachineBrThresholds>(() => getStoredMachineBrThresholds());

  const updateTierThresholds = (next: MatchupTierThresholds) => {
    setTierThresholds(next);
    try {
      localStorage.setItem(MATCHUP_TIER_THRESHOLDS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const restoreDefaultTierThresholds = () => {
    updateTierThresholds({ ...DEFAULT_MATCHUP_TIER_THRESHOLDS });
  };

  const updateMachineBrThresholds = (next: MachineBrThresholds) => {
    setMachineBrThresholds(next);
    try {
      localStorage.setItem(MACHINE_BR_THRESHOLDS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const restoreDefaultMachineBrThresholds = () => {
    updateMachineBrThresholds({ ...DEFAULT_MACHINE_BR_THRESHOLDS });
  };

  const triggerUndoBanner = (message: string, onUndo: () => void) => {
    setUndoBanner({ message, onUndo });
  };

  useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => {
      setUndoBanner(null);
    }, 9000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const saveDeletedBattlesTrashToStorage = (list: WebBattleLogEntry[]) => {
    const unique = Array.from(new Map(list.map((item) => [item.id, item])).values()).slice(0, 200);
    if (appCombatMode === 'show6') {
      setShow6DeletedBattlesTrash(unique);
      try {
        localStorage.setItem('gbl_show6_deleted_battles_trash_v1', JSON.stringify(unique));
      } catch {}
    } else {
      setGblDeletedBattlesTrash(unique);
      try {
        localStorage.setItem('gbl_deleted_battles_trash_v1', JSON.stringify(unique));
      } catch {}
    }
  };

  const saveDeletedTeamsTrashToStorage = (list: TeamPreset[]) => {
    const unique = Array.from(new Map(list.map((item) => [item.id, item])).values()).slice(0, 50);
    if (appCombatMode === 'show6') {
      setShow6DeletedTeamsTrash(unique);
      try {
        localStorage.setItem('gbl_show6_deleted_teams_trash_v1', JSON.stringify(unique));
      } catch {}
    } else {
      setGblDeletedTeamsTrash(unique);
      try {
        localStorage.setItem('gbl_deleted_teams_trash_v1', JSON.stringify(unique));
      } catch {}
    }
  };

  const saveShow6DeletedRostersTrashToStorage = (
    list: Array<{ target: 'MY' | 'OPP'; roster: Show6RosterOf6Preset }>
  ) => {
    const unique = Array.from(new Map(list.map((item) => [item.roster.id, item])).values()).slice(0, 50);
    setShow6DeletedRostersTrash(unique);
    try {
      localStorage.setItem('gbl_show6_deleted_rosters_trash_v1', JSON.stringify(unique));
    } catch {}
  };

  const [seasonsList, setSeasonsList] = useState<GblSeasonInfo[]>(() => {
    try {
      const raw = localStorage.getItem('gbl_scraped_seasons_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_SEASONS_FALLBACK;
  });

  // Battle Log Filter & Modal States (v6.05 2-Tier CP Range -> Cup / Format Filter)
  const [logFilterCpTier, setLogFilterCpTier] = useState<'ALL' | 'GREAT' | 'ULTRA' | 'MASTER'>('ALL');
  const [logFilterLeague, setLogFilterLeague] = useState<string>('ALL LEAGUES');
  const [logFilterTeamId, setLogFilterTeamId] = useState<string>('ALL TEAMS');
  const [logFilterTimeframe, setLogFilterTimeframe] = useState<'DAY' | 'YESTERDAY' | 'WEEK' | 'CURRENT_SEASON' | 'PREVIOUS_SEASON' | 'ALL'>('ALL');
  const [exportPromptAction, setExportPromptAction] = useState<'COPY' | 'SHARE' | null>(null);
  const [editingLogEntry, setEditingLogEntry] = useState<WebBattleLogEntry | null>(null);
  const [replayLogEntry, setReplayLogEntry] = useState<WebBattleLogEntry | null>(null);
  const [replayUserIdx, setReplayUserIdx] = useState<number>(0);
  const [replayOppIdx, setReplayOppIdx] = useState<number>(0);
  const [replayOppShadow, setReplayOppShadow] = useState<boolean>(false);
  const [ephemeralSimPreset, setEphemeralSimPreset] = useState<TeamPreset | null>(null);
  const [hydratedSimBanner, setHydratedSimBanner] = useState<string | null>(null);
  const [activeWhatIfInflectionId, setActiveWhatIfInflectionId] = useState<string | null>(null);
  const [selectedWhatIfBranchId, setSelectedWhatIfBranchId] = useState<string | null>(null);
  const [expandedMoreAltInfIds, setExpandedMoreAltInfIds] = useState<Record<string, boolean>>({});
  const [replayUniversalTrans, setReplayUniversalTrans] = useState<boolean>(true);
  const [playbookExpandedByPreset, setPlaybookExpandedByPreset] = useState<Record<string, boolean>>({});
  const [expandedSetAuditIds, setExpandedSetAuditIds] = useState<Record<string, boolean>>({});
  const [whatIfCustomState, setWhatIfCustomState] = useState<MidBattleCompactState | null>(null);
  const [selfNoteOpen, setSelfNoteOpen] = useState(false);
  const [selfNoteSec, setSelfNoteSec] = useState('0');
  const [selfNoteCategory, setSelfNoteCategory] = useState<'GENERAL' | 'SHIELD' | 'SWAP' | 'TIMING'>('GENERAL');
  const [selfNoteText, setSelfNoteText] = useState('');
  const [setShareStatusMsg, setSetShareStatusMsg] = useState<Record<string, string>>({});

  useEffect(() => {
    setActiveWhatIfInflectionId(null);
    setSelectedWhatIfBranchId(null);
    setExpandedMoreAltInfIds({});
    setWhatIfCustomState(null);
  }, [replayLogEntry?.id]);
  const [showHelpMetricGuideModal, setShowHelpMetricGuideModal] = useState<boolean>(false);
  const [helpMetricGuideTopic, setHelpMetricGuideTopic] = useState<'wae' | 'bmf' | 'badges'>('wae');
  const [showOverlayQuickHelpModal, setShowOverlayQuickHelpModal] = useState<boolean>(false);

  // Multi-Device Cloudflare D1 Vault & Delta Sync States (v7.31)
  const [vaultSyncPasswordInput, setVaultSyncPasswordInput] = useState<string>('');
  const [vaultSyncHasPassword, setVaultSyncHasPassword] = useState<boolean>(() => localStorage.getItem('gbl_d1_vault_has_pw_v1') === '1');
  const [lastCloudSyncStatus, setLastCloudSyncStatus] = useState<string>(() => localStorage.getItem('gbl_last_cloud_sync_ts') || 'Ready for Cloudflare D1 delta sync');
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [showImportBundleModal, setShowImportBundleModal] = useState<boolean>(false);
  const [importBundleText, setImportBundleText] = useState<string>('');

  const saveBattleLogsToStorage = (logs: WebBattleLogEntry[]) => {
    // Keep Main Battle Logs permanently compact (timelineEvents live in 7-day AI Training Logs),
    // while retaining <1 KB coachAudit summary so #4/#3a/#5a work offline & permanently.
    const compact = logs
      .map((entry) => {
        const computedCoach =
          entry.coachAudit ||
          (entry.timelineEvents && entry.timelineEvents.length > 0
            ? resolveLogEntryCoachAudit(entry, presets, entry.timelineEvents)
            : null);
        const stripped =
          entry.timelineEvents && entry.timelineEvents.length > 0
            ? { ...entry, timelineEvents: [] }
            : entry;
        return computedCoach && !stripped.coachAudit
          ? { ...stripped, coachAudit: computedCoach }
          : stripped;
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
    setBattleLogs(compact);
    try {
      localStorage.setItem(activeBattleLogStorageKey, JSON.stringify(compact));
    } catch {}
    scheduleDebouncedD1Sync();
  };

  const saveAiTrainingLogsToStorage = (logs: WebAiTrainingLogRecord[]) => {
    const cutoff = Date.now() - AI_LOG_RETENTION_MS;
    const uniqueFresh = Array.from(
      new Map(
        logs
          .filter((item) => item && item.timestampMs >= cutoff)
          .sort((a, b) => b.timestampMs - a.timestampMs)
          .map((item) => [item.battleId, item])
      ).values()
    ).slice(0, 250);
    setAiTrainingLogs(uniqueFresh);
    try {
      localStorage.setItem('gbl_ai_training_logs_v1', JSON.stringify(uniqueFresh));
    } catch {}
  };

  // v3.50 One-Time Legacy Log Split & 7-Day Auto-Purge Script
  const runOneTimeAiLogSplitAndCleanup = (silent: boolean = false) => {
    const now = Date.now();
    const cutoff = now - AI_LOG_RETENTION_MS;
    let splitCount = 0;
    let purgedCount = 0;

    const existingAiMap = new Map<string, WebAiTrainingLogRecord>();
    aiTrainingLogs.forEach((item) => {
      if (item.timestampMs >= cutoff) {
        existingAiMap.set(item.battleId, item);
      } else {
        purgedCount++;
      }
    });

    const updatedMain = battleLogs.map((entry) => {
      const embedded = entry.timelineEvents || [];
      const existingAi = existingAiMap.get(entry.id);
      const eventsForDerive = embedded.length > 0 ? embedded : existingAi?.timelineEvents || [];

      if (embedded.length > 0) {
        if (entry.timestampMs >= cutoff) {
          splitCount++;
          existingAiMap.set(entry.id, {
            battleId: entry.id,
            timestampMs: entry.timestampMs,
            league: entry.league,
            userTeamName: entry.userTeamName,
            userPokemon: entry.userPokemon,
            opponents: entry.opponents,
            leadMatchup: entry.leadMatchup,
            result: entry.result,
            battleDurationSec: entry.battleDurationSec,
            adherenceRatePct: entry.adherenceRatePct,
            recommendationsIssuedCount: entry.recommendationsIssuedCount,
            recommendationsFollowedCount: entry.recommendationsFollowedCount,
            timelineEvents: embedded
          });
        } else {
          purgedCount++;
        }
      }

      const derived =
        entry.firstSwapActor && entry.switchAdvantage
          ? { firstSwapActor: entry.firstSwapActor, switchAdvantage: entry.switchAdvantage }
          : deriveFirstSwapAndSwitchAdvantageWeb(
              eventsForDerive,
              entry.leadMatchup,
              entry.result,
              entry.opponents?.length || 0
            );

      const lastEv = eventsForDerive[eventsForDerive.length - 1];
      const finalUserHp =
        entry.finalUserHpPct && entry.finalUserHpPct.length > 0
          ? entry.finalUserHpPct
          : lastEv?.userSlotHpPct && lastEv.userSlotHpPct.length > 0
          ? lastEv.userSlotHpPct
          : entry.result === 'WIN'
          ? [45, 0, 100]
          : [0, 0, 0];
      const finalOppHp =
        entry.finalOppHpPct && entry.finalOppHpPct.length > 0
          ? entry.finalOppHpPct
          : lastEv?.oppSlotHpPct && lastEv.oppSlotHpPct.length > 0
          ? lastEv.oppSlotHpPct
          : entry.result === 'WIN'
          ? [0, 0, 0]
          : [0, 35, 100];

      const computedCoach =
        entry.coachAudit ||
        (eventsForDerive.length > 0
          ? resolveLogEntryCoachAudit(entry, presets, eventsForDerive)
          : null);

      return {
        ...entry,
        timelineEvents: [],
        finalUserHpPct: finalUserHp,
        finalOppHpPct: finalOppHp,
        firstSwapActor: derived.firstSwapActor,
        switchAdvantage: derived.switchAdvantage,
        coachAudit: computedCoach ?? entry.coachAudit ?? null
      };
    });

    const freshAiList = Array.from(existingAiMap.values()).sort((a, b) => b.timestampMs - a.timestampMs);
    saveAiTrainingLogsToStorage(freshAiList);
    saveBattleLogsToStorage(updatedMain);
    try {
      localStorage.setItem('gbl_ai_logs_split_v350_done', 'true');
    } catch {}

    if (!silent) {
      setStartBattleToast(
        `✅ AI Log Split & >7d Purge: ${updatedMain.length} main logs compacted • ${splitCount} split • ${purgedCount} >7d purged`
      );
      setTimeout(() => setStartBattleToast(null), 2600);
    }
  };

  const addDeletedTombstone = (id: string) => {
    setDeletedLogIds((prev) => {
      const next = Array.from(new Set([...prev, id]));
      try {
        localStorage.setItem('gbl_deleted_log_ids_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const restoreBattleLogsFromTrash = (entriesToRestore: WebBattleLogEntry[]) => {
    if (entriesToRestore.length === 0) return;
    const now = Date.now();
    const restoreIds = new Set(entriesToRestore.map((e) => e.id));
    setDeletedLogIds((prev) => {
      const next = prev.filter((id) => !restoreIds.has(id));
      try {
        localStorage.setItem('gbl_deleted_log_ids_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
    saveDeletedBattlesTrashToStorage(deletedBattlesTrash.filter((e) => !restoreIds.has(e.id)));
    setBattleLogs((prev) => {
      const filteredPrev = prev.filter((e) => !restoreIds.has(e.id));
      const updated = [
        ...entriesToRestore.map((e) => ({ ...e, updatedAt: now })),
        ...filteredPrev
      ].sort((a, b) => b.timestampMs - a.timestampMs);
      try {
        localStorage.setItem(activeBattleLogStorageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const restoreTeamPresetsFromTrash = (teamsToRestore: TeamPreset[]) => {
    if (teamsToRestore.length === 0) return;
    const now = Date.now();
    const restoreIds = new Set(teamsToRestore.map((t) => t.id));
    teamsToRestore.forEach((t) => removeLocalTeamDeletionMetaWeb(t.id));
    setDeletedTeamIds((prev) => {
      const next = prev.filter((id) => !restoreIds.has(id));
      try {
        localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
    saveDeletedTeamsTrashToStorage(deletedTeamsTrash.filter((t) => !restoreIds.has(t.id)));
    const activeMode: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const nextOrderIds = [
      ...presets.filter((p) => !restoreIds.has(p.id)).map((p) => p.id),
      ...teamsToRestore.map((t) => t.id)
    ];
    setPresets((prev) => {
      const filteredPrev = prev.filter((p) => !restoreIds.has(p.id));
      return [...filteredPrev, ...teamsToRestore.map((t) => ({ ...t, updatedAt: now }))];
    });
    markLocalTeamOrderChangedWeb(activeMode, now);
    scheduleD1TeamOrderPush(activeMode, nextOrderIds, now);
  };

  const handleDeleteSingleBattleLog = (entry: WebBattleLogEntry) => {
    saveDeletedBattlesTrashToStorage([entry, ...deletedBattlesTrash.filter((b) => b.id !== entry.id)]);
    addDeletedTombstone(entry.id);
    saveBattleLogsToStorage(battleLogs.filter((b) => b.id !== entry.id));
    const oppFirst = entry.opponents[0] || 'Opponent';
    triggerUndoBanner(`🗑️ Battle (${entry.result} vs ${oppFirst}) moved to Trash`, () => {
      restoreBattleLogsFromTrash([entry]);
    });
  };

  const handleFlagBattleLogIssue = async (entry: WebBattleLogEntry) => {
    const cleanName = (webScreenName || '').trim() || 'Trainer';
    const note = window.prompt(
      `🚩 Flag / Update Issue Report for Battle (${entry.result} vs ${entry.opponents.join(' / ') || 'Opponent'}):\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):`,
      entry.issueNote || ''
    );
    if (note === null) return;
    const cleanNote = note.trim();
    if (!cleanNote) {
      if (
        entry.issueFlagged &&
        window.confirm('You left the description blank. Would you like to unflag & retract this issue report instead?')
      ) {
        await handleUnflagBattleLogIssue(entry);
        return;
      }
      window.alert('Please enter a brief description of the issue to flag this battle.');
      return;
    }
    const now = Date.now();
    const updatedLogs = battleLogs.map((b) =>
      b.id === entry.id
        ? { ...b, issueFlagged: true, issueNote: cleanNote, updatedAt: now }
        : b
    );
    saveBattleLogsToStorage(updatedLogs);
    if (replayLogEntry && replayLogEntry.id === entry.id) {
      setReplayLogEntry({ ...replayLogEntry, issueFlagged: true, issueNote: cleanNote, updatedAt: now });
    }
    const matchupSummary = `${(entry.userPokemon || []).join(' / ')} vs ${(entry.opponents || []).join(' / ')}`;
    try {
      await fetch('https://api.silphscopepvp.com/v1/dvr/flag', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Device-Hash': deviceId,
          ...(webSessionToken ? { 'X-Vault-Session': webSessionToken } : {}),
          ...(webUnlockKey.trim() ? { 'X-SilphScope-Unlock-Key': webUnlockKey.trim().toUpperCase() } : {})
        },
        body: JSON.stringify({
          battleId: entry.id,
          screenName: cleanName,
          userIssueNote: cleanNote,
          league: entry.league,
          result: entry.result,
          matchupSummary,
          deviceHash: deviceId,
          sessionToken: webSessionToken,
          unlockKey: webUnlockKey.trim().toUpperCase()
        })
      });
    } catch {}
    setStartBattleToast(`🚩 Issue Report Flagged: "${cleanNote}"`);
    setTimeout(() => setStartBattleToast(null), 2800);
  };

  const handleUnflagBattleLogIssue = async (entry: WebBattleLogEntry) => {
    if (!window.confirm(`Unflag and retract the issue report for this battle (${entry.result} vs ${entry.opponents.join(' / ') || 'Opponent'})?`)) {
      return;
    }
    const cleanName = (webScreenName || '').trim() || 'Trainer';
    const now = Date.now();
    const updatedLogs = battleLogs.map((b) =>
      b.id === entry.id
        ? { ...b, issueFlagged: false, issueNote: '', updatedAt: now }
        : b
    );
    saveBattleLogsToStorage(updatedLogs);
    if (replayLogEntry && replayLogEntry.id === entry.id) {
      setReplayLogEntry({ ...replayLogEntry, issueFlagged: false, issueNote: '', updatedAt: now });
    }
    try {
      await fetch('https://api.silphscopepvp.com/v1/dvr/unflag', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Device-Hash': deviceId,
          ...(webSessionToken ? { 'X-Vault-Session': webSessionToken } : {}),
          ...(webUnlockKey.trim() ? { 'X-SilphScope-Unlock-Key': webUnlockKey.trim().toUpperCase() } : {})
        },
        body: JSON.stringify({
          battleId: entry.id,
          screenName: cleanName,
          deviceHash: deviceId,
          sessionToken: webSessionToken,
          unlockKey: webUnlockKey.trim().toUpperCase()
        })
      });
    } catch {}
    setStartBattleToast('⚪ Issue report unflagged & retracted.');
    setTimeout(() => setStartBattleToast(null), 2600);
  };

  const handleClearBattleLogs = () => {
    if (battleLogs.length === 0) return;
    const clearedCopy = [...battleLogs];
    saveDeletedBattlesTrashToStorage([...clearedCopy, ...deletedBattlesTrash]);
    clearedCopy.forEach((b) => addDeletedTombstone(b.id));
    saveBattleLogsToStorage([]);
    triggerUndoBanner(`🗑️ ${clearedCopy.length} battle(s) moved to Trash`, () => {
      restoreBattleLogsFromTrash(clearedCopy);
    });
  };

  // Overlay Custom Position (Positioned below top header: y=118px, x=8px so it never obscures top opponent HP bar)
  const [overlayPos, setOverlayPos] = useState<{ x: number; y: number }>({ x: 8, y: 118 });

  // Mouse & Touch drag handling for moving overlay or minimized bubble in simulator
  const [isDragging, setIsDragging] = useState(false);
  const [didMoveDuringDrag, setDidMoveDuringDrag] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; initialOverlayX: number; initialOverlayY: number }>({
    x: 0,
    y: 0,
    initialOverlayX: 8,
    initialOverlayY: 118
  });

  const onDragStart = (e: React.MouseEvent | React.TouchEvent) => {
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setIsDragging(true);
    setDidMoveDuringDrag(false);
    setDragStart({
      x: clientX,
      y: clientY,
      initialOverlayX: overlayPos.x,
      initialOverlayY: overlayPos.y
    });
  };

  const onDragMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const deltaX = clientX - dragStart.x;
    const deltaY = clientY - dragStart.y;
    if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
      setDidMoveDuringDrag(true);
    }
    const maxX = 110;
    const maxY = 440;
    const newX = Math.max(0, Math.min(dragStart.initialOverlayX + deltaX, maxX));
    const newY = Math.max(22, Math.min(dragStart.initialOverlayY + deltaY, maxY));
    setOverlayPos({ x: newX, y: newY });
  };

  const onDragEnd = () => {
    setIsDragging(false);
  };

  // Standard GBL Team Presets State (persisted in 'gbl_user_teams_persistent' — strictly Blind 3 PvP teams)
  const [gblPresets, setGblPresets] = useState<TeamPreset[]>(() => {
    const sanitizeGblList = (arr: any[]): TeamPreset[] =>
      arr
        .filter((p) => p && p.combatMode !== 'show6' && !String(p.id || '').startsWith('show6-preset3-'))
        .map((p) => ({
          ...p,
          league: normalizeLeagueName(p.league),
          combatMode: 'gbl' as const
        }));
    try {
      const persistent = localStorage.getItem('gbl_user_teams_persistent');
      if (persistent) {
        const parsed = JSON.parse(persistent);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = sanitizeGblList(parsed);
          if (clean.length > 0) return clean;
        }
      }
      const legacyKeys = [
        'gbl_team_presets_v6',
        'gbl_team_presets_v5',
        'gbl_team_presets_v4',
        'gbl_team_presets_v3',
        'gbl_team_presets_v2',
        'gbl_team_presets'
      ];
      for (const key of legacyKeys) {
        const legacy = localStorage.getItem(key);
        if (legacy) {
          const parsed = JSON.parse(legacy);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const clean = sanitizeGblList(parsed);
            if (clean.length > 0) {
              localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(clean));
              return clean;
            }
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PRESETS.map((p) => ({
      ...p,
      league: normalizeLeagueName(p.league),
      combatMode: 'gbl' as const
    }));
  });

  const [gblSelectedPresetId, setGblSelectedPresetId] = useState<string>(() => {
    return localStorage.getItem('gbl_selected_preset_id') || 'preset-ml-1';
  });

  // Show 6 Mode Independent Storage: Teams of 3 for Overlay ('gbl_show6_presets_of_3_v1'), My Teams of 6 ('gbl_show6_rosters_of_6_v1'), & Opponent Teams of 6 ('gbl_show6_opp_rosters_of_6_v1')
  // Strictly isolated: Blind 3 PvP teams never appear here unless intentionally cloned over as a separate entry.
  const [show6Presets3, setShow6Presets3] = useState<TeamPreset[]>(() => {
    const gblDefaultIds = new Set(['preset-ml-1', 'preset-gl-1', 'preset-ul-1', 'preset-mega-1', 'show6-preset3-gl-1']);
    try {
      const saved = localStorage.getItem('gbl_show6_presets_of_3_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const filtered = parsed
            .filter((p: any) => p && p.combatMode !== 'gbl' && !gblDefaultIds.has(String(p.id || '')))
            .map((p: any) => ({
              ...p,
              league: normalizeLeagueName(p.league),
              combatMode: 'show6' as const
            }));
          if (filtered.length > 0) return filtered;
        }
      }
    } catch {}
    return INITIAL_SHOW6_PRESETS_OF_3.map((p) => ({ ...p, combatMode: 'show6' as const }));
  });
  latestGblOrderIdsRef.current = gblPresets.map((p) => p.id);
  latestShow6OrderIdsRef.current = show6Presets3.map((p) => p.id);

  const [show6SelectedPreset3Id, setShow6SelectedPreset3Id] = useState<string>(() => {
    const saved = localStorage.getItem('gbl_show6_selected_preset3_id') || 'show6-preset3-spectral-1';
    return saved === 'show6-preset3-gl-1' ? 'show6-preset3-spectral-1' : saved;
  });

  const [show6Rosters6, setShow6Rosters6] = useState<Show6RosterOf6Preset[]>(() => {
    try {
      const saved = localStorage.getItem('gbl_show6_rosters_of_6_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed
            .filter((r: any) => r && r.id !== 'show6-roster6-gl-1')
            .map((r: any) => {
              const norm = normalizeLeagueName(r?.league);
              if (isShow6EligibleLeague(norm)) return { ...r, league: norm };
              const u = String(r?.league || '').toUpperCase();
              const mappedLg: LeagueType = u.includes('ULTRA')
                ? 'BATTLE FRONTIER (CAULDRON)'
                : u.includes('MASTER')
                ? 'BATTLE FRONTIER (MASTER)'
                : 'BATTLE FRONTIER (SPECTRAL)';
              return { ...r, league: mappedLg };
            });
          if (cleaned.length > 0) return cleaned;
        }
      }
    } catch {}
    return INITIAL_SHOW6_ROSTERS_OF_6;
  });

  const [selectedShow6Roster6Id, setSelectedShow6Roster6Id] = useState<string>(() => {
    const saved = localStorage.getItem('gbl_selected_show6_roster6_id') || 'show6-roster6-spectral-1';
    return saved === 'show6-roster6-gl-1' ? 'show6-roster6-spectral-1' : saved;
  });

  const [show6OpponentRosters6, setShow6OpponentRosters6] = useState<Show6RosterOf6Preset[]>(() => {
    try {
      const saved = localStorage.getItem('gbl_show6_opp_rosters_of_6_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed
            .filter((r: any) => r && r.id !== 'show6-opp-roster6-gl-1')
            .map((r: any) => {
              const norm = normalizeLeagueName(r?.league);
              if (isShow6EligibleLeague(norm)) return { ...r, league: norm };
              const u = String(r?.league || '').toUpperCase();
              const mappedLg: LeagueType = u.includes('ULTRA')
                ? 'BATTLE FRONTIER (CAULDRON)'
                : u.includes('MASTER')
                ? 'BATTLE FRONTIER (MASTER)'
                : 'BATTLE FRONTIER (SPECTRAL)';
              return { ...r, league: mappedLg };
            });
          if (cleaned.length > 0) return cleaned;
        }
      }
    } catch {}
    return INITIAL_SHOW6_OPPONENT_ROSTERS_OF_6;
  });

  const [selectedShow6OppRoster6Id, setSelectedShow6OppRoster6Id] = useState<string>(() => {
    const saved = localStorage.getItem('gbl_selected_show6_opp_roster6_id') || 'show6-opp-roster6-spectral-1';
    return saved === 'show6-opp-roster6-gl-1' ? 'show6-opp-roster6-spectral-1' : saved;
  });
  const [show6NewOppRosterName, setShow6NewOppRosterName] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_opp_rosters_of_6_v1', JSON.stringify(show6OpponentRosters6));
    } catch {}
  }, [show6OpponentRosters6]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_selected_show6_opp_roster6_id', selectedShow6OppRoster6Id);
    } catch {}
  }, [selectedShow6OppRoster6Id]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(gblPresets));
    } catch {}
  }, [gblPresets]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_selected_preset_id', gblSelectedPresetId);
    } catch {}
  }, [gblSelectedPresetId]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_presets_of_3_v1', JSON.stringify(show6Presets3));
    } catch {}
  }, [show6Presets3]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_selected_preset3_id', show6SelectedPreset3Id);
    } catch {}
  }, [show6SelectedPreset3Id]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_rosters_of_6_v1', JSON.stringify(show6Rosters6));
    } catch {}
  }, [show6Rosters6]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_selected_show6_roster6_id', selectedShow6Roster6Id);
    } catch {}
  }, [selectedShow6Roster6Id]);

  // Mode-Aware Active Teams of 3 (Automatically switches between Standard GBL Teams and Show 6 Overlay Teams of 3)
  const presets = appCombatMode === 'show6' ? show6Presets3 : gblPresets;
  const setPresets: React.Dispatch<React.SetStateAction<TeamPreset[]>> =
    appCombatMode === 'show6' ? setShow6Presets3 : setGblPresets;
  const selectedPresetId = appCombatMode === 'show6' ? show6SelectedPreset3Id : gblSelectedPresetId;
  const rawSetSelectedPresetId: React.Dispatch<React.SetStateAction<string>> =
    appCombatMode === 'show6' ? setShow6SelectedPreset3Id : setGblSelectedPresetId;
  const setSelectedPresetId: React.Dispatch<React.SetStateAction<string>> = (action) => {
    setEphemeralSimPreset(null);
    setHydratedSimBanner(null);
    rawSetSelectedPresetId(action);
  };

  const activePreset = useMemo(() => {
    const raw =
      ephemeralSimPreset && appCombatMode === 'gbl'
        ? ephemeralSimPreset
        : presets.find((p) => p.id === selectedPresetId) || presets[0] || INITIAL_PRESETS[0];
    if (!raw || !Array.isArray(raw.pokemon)) return raw;
    return {
      ...raw,
      pokemon: raw.pokemon.map((m) => resolveEffectiveMemberForLeague(m, raw.league))
    };
  }, [presets, selectedPresetId, ephemeralSimPreset, appCombatMode]);

  const getEffectiveAssignedLeagues = (preset: TeamPreset): LeagueType[] => {
    const raw = [preset.league, ...(Array.isArray(preset.assignedLeagues) ? preset.assignedLeagues : [])];
    const out: LeagueType[] = [];
    const seen = new Set<string>();
    for (const lg of raw) {
      if (!lg) continue;
      const norm = normalizeLeagueName(lg);
      const low = norm.toLowerCase();
      if (!seen.has(low)) {
        seen.add(low);
        out.push(norm);
      }
    }
    return out.length > 0 ? out : [normalizeLeagueName(preset.league)];
  };

  const formatShortMetaBadge = (league: string): string => {
    const u = normalizeLeagueName(league).trim().toUpperCase();
    if (u === 'GREAT LEAGUE') return 'GL';
    if (u === 'ULTRA LEAGUE') return 'UL';
    if (u === 'MASTER LEAGUE') return 'ML';
    if (u === 'MEGA GREAT LEAGUE') return 'MGL';
    if (u === 'MEGA ULTRA LEAGUE') return 'MUL';
    if (u === 'MEGA MASTER LEAGUE') return 'MML';
    if (u === 'MASTER LEAGUE PREMIER') return 'MLP';
    if (u === 'LITTLE CUP') return 'LC';
    if (u.startsWith('BATTLE FRONTIER') || u.startsWith('BF (')) {
      const inner = u.includes('(') ? u.split('(')[1].split(')')[0].trim() : '';
      return inner ? `BF-${inner}` : 'BF';
    }
    return formatLeagueDisplayLabel(league)
      .replace(/\s+(?:League|Cup)$/i, '')
      .trim()
      .slice(0, 12);
  };

  const stripLeagueAffixFromTeamNameWeb = (rawName: string): string => {
    let s = String(rawName || '').trim();
    s = s
      .replace(
        /^(?:GL|UL|ML|MGL|MUL|MML|MLP|LC|Mega\s+(?:Great|Ultra|Master)(?:\s+League)?|(?:Great|Ultra|Master)(?:\s+League)(?:\s+Premier)?)\s*[-:|]?\s*/i,
        ''
      )
      .trim();
    s = s
      .replace(/\s*\((?:GL|UL|ML|MGL|MUL|MML|MLP|LC|Mega[^)]*|Great[^)]*|Ultra[^)]*|Master[^)]*)\)$/i, '')
      .trim();
    s = s.replace(/\s*[-|:]\s*(?:GL|UL|ML|MGL|MUL|MML|MLP|LC)$/i, '').trim();
    return s;
  };

  const [activeGblRotationMetas, setActiveGblRotationMetas] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('gbl_scrapedduck_rotation_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.metas) && Date.now() - Number(parsed.fetchedMs || 0) < 6 * 3600 * 1000) {
          return parsed.metas;
        }
      }
    } catch {}
    return [];
  });

  // ============================================================================
  // PVPOKE LIMITED METAS CATALOG, PINNED METAS PER MODE, & MY TEAMS 2-TIER FILTER TABS
  // ============================================================================
  const [activeTeamsCpTierFilter, setActiveTeamsCpTierFilter] = useState<'ALL' | 'GREAT' | 'ULTRA' | 'MASTER'>('ALL');
  const [activeTeamsLeagueFilter, setActiveTeamsLeagueFilter] = useState<'ALL' | LeagueType>('ALL');
  const [limitedMetaCatalog, setLimitedMetaCatalog] = useState<LimitedMetaFormat[]>(() => getLimitedMetaCatalog());
  const [pinnedGblMetas, setPinnedGblMetasState] = useState<string[]>(() => getPinnedGblLimitedMetas());
  const [pinnedShow6Metas, setPinnedShow6MetasState] = useState<string[]>(() => getPinnedShow6LimitedMetas());
  const [limitedMetaSheetAliases, setLimitedMetaSheetAliasesState] = useState<Record<string, string>>(() =>
    getLimitedMetaSheetAliases()
  );
  const [isSyncingPvPokeMetas, setIsSyncingPvPokeMetas] = useState<boolean>(false);
  const [pvPokeMetasSyncStatus, setPvPokeMetasSyncStatus] = useState<string>(
    'PvPoke GitHub Formats Ready • Grouped into Current, Upcoming & Recent (Obsolete Archived Cups Hidden)'
  );
  const [limitedMetaSearchQuery, setLimitedMetaSearchQuery] = useState<string>('');
  const [modalCloneTargetLeague, setModalCloneTargetLeague] = useState<LeagueType>('GREAT LEAGUE');
  const [show6ModalCloneTargetLeague, setShow6ModalCloneTargetLeague] = useState<LeagueType>('BATTLE FRONTIER (SPECTRAL)');

  // Multi-Select Battle Log Reassignment State
  const [isBattleLogMultiSelectMode, setIsBattleLogMultiSelectMode] = useState<boolean>(false);
  const [selectedBattleLogIds, setSelectedBattleLogIds] = useState<string[]>([]);
  const [reassignTargetLeague, setReassignTargetLeague] = useState<LeagueType>('GREAT LEAGUE');

  const forcedGblLeagues = useMemo(() => getForcedGblLeagues(), []);
  const forcedShow6Leagues = useMemo(() => getForcedShow6Leagues(), [limitedMetaCatalog]);
  const enabledGblLeagues = useMemo(() => getEnabledGblLeagues(), [pinnedGblMetas, limitedMetaCatalog]);
  const enabledShow6Leagues = useMemo(() => getEnabledShow6Leagues(), [pinnedShow6Metas, limitedMetaCatalog]);
  const allEnabledLeaguesCombined = useMemo(
    () => Array.from(new Set([...enabledGblLeagues, ...enabledShow6Leagues])),
    [enabledGblLeagues, enabledShow6Leagues]
  );

  // Sync rankings for forced Show 6 Battle Frontier cups + any pinned Limited Metas on startup, and remap legacy Mega Master / Battle Frontier logs
  useEffect(() => {
    const allToSync = Array.from(new Set([...forcedShow6Leagues, ...pinnedGblMetas, ...pinnedShow6Metas]));
    allToSync.forEach((metaId) => {
      syncLimitedMetaRankings(metaId).catch(() => {});
    });

    // Remap legacy "MEGA MASTER LEAGUE" and mixed-case Battle Frontier cups in stored battle logs
    setGblBattleLogs((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        const norm = normalizeLeagueName(b.league);
        if (norm !== b.league) {
          changed = true;
          return { ...b, league: norm };
        }
        return b;
      });
      if (changed) {
        try {
          localStorage.setItem('gbl_battle_logs_v1', JSON.stringify(next));
        } catch {}
      }
      return changed ? next : prev;
    });
    setShow6BattleLogs((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        const norm = normalizeLeagueName(b.league);
        if (norm !== b.league) {
          changed = true;
          return { ...b, league: norm };
        }
        return b;
      });
      if (changed) {
        try {
          localStorage.setItem('gbl_show6_battle_logs_v1', JSON.stringify(next));
        } catch {}
      }
      return changed ? next : prev;
    });
  }, []);

  // v7.61: Fetch & cache live ScrapedDuck GBL rotation schedule (6h TTL + 36h bridge guard)
  useEffect(() => {
    try {
      const cached = localStorage.getItem('gbl_scrapedduck_rotation_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.metas) && Date.now() - Number(parsed.fetchedMs || 0) < 6 * 3600 * 1000) {
          setActiveGblRotationMetas(parsed.metas);
          return;
        }
      }
    } catch {}
    let cancelled = false;
    fetch('https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((arr) => {
        if (cancelled || !Array.isArray(arr)) return;
        const parseUtcMs = (raw?: string): number => {
          const s = String(raw || '').trim();
          if (!s) return 0;
          const iso = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : `${s}Z`;
          const ms = Date.parse(iso);
          return Number.isFinite(ms) ? ms : 0;
        };
        const windows = arr
          .filter((ev: any) => ev && String(ev.eventType || '').toLowerCase() === 'go-battle-league')
          .map((ev: any) => ({
            name: String(ev.name || ''),
            startMs: parseUtcMs(ev.start),
            endMs: parseUtcMs(ev.end),
            extraText: String(ev?.extraData?.gbl?.activeRotation || ev?.heading || '')
          }))
          .filter((w: any) => w.startMs > 0 && w.endMs > 0)
          .sort((a: any, b: any) => a.startMs - b.startMs);
        const nowMs = Date.now();
        const resolved: string[] = [];
        const pushLeague = (lg: string) => {
          if (lg && !resolved.some((x) => x.toLowerCase() === lg.toLowerCase())) resolved.push(lg);
        };
        const mapSeg = (seg: string) => {
          const clean = seg.trim().replace(/\s+/g, ' ');
          if (!clean) return;
          const low = clean.toLowerCase();
          if (low.includes('great league')) {
            pushLeague(low.includes('mega') ? 'MEGA GREAT LEAGUE' : 'GREAT LEAGUE');
          } else if (low.includes('ultra league')) {
            pushLeague(low.includes('mega') ? 'MEGA ULTRA LEAGUE' : 'ULTRA LEAGUE');
          } else if (low.includes('master league')) {
            if (low.includes('mega')) pushLeague('MEGA MASTER LEAGUE');
            else if (low.includes('premier')) pushLeague('MASTER LEAGUE PREMIER');
            else pushLeague('MASTER LEAGUE');
          } else if (low.includes('little cup') || low.includes('little jungle') || low.includes('little catch')) {
            pushLeague('LITTLE CUP');
          }
          const stripped = clean.replace(/^\d{4}\s+go\s+/i, '').trim().toLowerCase();
          for (const meta of limitedMetaCatalog) {
            const dn = (meta.title || meta.label || meta.cup || '').toLowerCase();
            if (dn && (low.includes(dn) || dn.includes(low) || (stripped.length >= 5 && dn.includes(stripped)))) {
              pushLeague(meta.label);
            }
          }
        };
        windows.forEach((w: any, idx: number) => {
          const nextStart = idx + 1 < windows.length ? windows[idx + 1].startMs : 0;
          const isActive =
            w.startMs <= nowMs &&
            (nowMs <= w.endMs || (nextStart > 0 && nowMs < nextStart && nowMs <= w.endMs + 36 * 3600 * 1000));
          if (!isActive) return;
          const titleBody = w.name.includes('|') ? w.name.split('|').slice(1).join(' ').trim() : w.name;
          const segSrc = `${titleBody}, ${w.extraText}`;
          segSrc
            .replace(/,\s*and\s+/gi, ',')
            .replace(/\s+and\s+/gi, ',')
            .split(/[,&/]/)
            .forEach(mapSeg);
        });
        if (!cancelled && resolved.length > 0) {
          setActiveGblRotationMetas(resolved);
          try {
            localStorage.setItem(
              'gbl_scrapedduck_rotation_v1',
              JSON.stringify({ fetchedMs: Date.now(), metas: resolved })
            );
          } catch {}
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // v7.61+: One-time idempotent client migration merging duplicate multi-meta teams (preserving BattleLog leagues & syncing deleted IDs)
  useEffect(() => {
    try {
      if (localStorage.getItem('gbl_v761_multi_meta_migrated_v1') === '1') return;
    } catch {
      return;
    }
    const nowMs = Date.now();
    const collectedDupIds: string[] = [];

    const mergeBucket = (
      bucketPresets: TeamPreset[],
      bucketLogs: WebBattleLogEntry[],
      bucketSelectedId: string,
      mode: 'gbl' | 'show6'
    ) => {
      if (bucketPresets.length < 2) {
        return { changed: false, nextPresets: bucketPresets, nextLogs: bucketLogs, nextSelectedId: bucketSelectedId };
      }
      const logCounts = new Map<string, number>();
      bucketLogs.forEach((l) => {
        if (l.presetId) logCounts.set(l.presetId, (logCounts.get(l.presetId) || 0) + 1);
      });
      const groups = new Map<string, TeamPreset[]>();
      const ungrouped: TeamPreset[] = [];
      for (const p of bucketPresets) {
        if (!p.pokemon || p.pokemon.length < 3) {
          ungrouped.push(p);
          continue;
        }
        const cpCap = getLeagueCpCap(p.league);
        const slotSig = p.pokemon
          .slice(0, 3)
          .map((m) =>
            [
              (m.name || '').trim().toLowerCase().replace(/\s+/g, ' '),
              (m.fastMove || '').trim().toLowerCase(),
              (m.chargedMove1 || '').trim().toLowerCase(),
              (m.chargedMove2 || '').trim().toLowerCase()
            ].join('|')
          )
          .join('||');
        const key = `${mode}|${cpCap}|${slotSig}`;
        const list = groups.get(key) || [];
        list.push(p);
        groups.set(key, list);
      }

      const hasAnyDup = Array.from(groups.values()).some((g) => g.length >= 2);
      if (!hasAnyDup) {
        return { changed: false, nextPresets: bucketPresets, nextLogs: bucketLogs, nextSelectedId: bucketSelectedId };
      }

      const redirectMap = new Map<string, string>();
      const nextPresets: TeamPreset[] = [...ungrouped];
      for (const group of groups.values()) {
        if (group.length === 1) {
          nextPresets.push(group[0]);
          continue;
        }
        const scored = [...group].sort((a, b) => {
          const aSel = a.id === bucketSelectedId || a.isSelected ? 1 : 0;
          const bSel = b.id === bucketSelectedId || b.isSelected ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
          const aLogs = logCounts.get(a.id) || 0;
          const bLogs = logCounts.get(b.id) || 0;
          if (bLogs !== aLogs) return bLogs - aLogs;
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
        const survivor = scored[0];
        const combinedAssigned: LeagueType[] = [];
        const seen = new Set<string>();
        const pushMeta = (lg?: LeagueType) => {
          if (!lg) return;
          const n = normalizeLeagueName(lg);
          const low = n.toLowerCase();
          if (!seen.has(low)) {
            seen.add(low);
            combinedAssigned.push(n);
          }
        };
        pushMeta(survivor.league);
        scored.forEach((item) => getEffectiveAssignedLeagues(item).forEach(pushMeta));

        const stems = new Map<string, { label: string; count: number }>();
        scored.forEach((item) => {
          const st = stripLeagueAffixFromTeamNameWeb(item.name);
          if (st.length >= 2) {
            const lk = st.toLowerCase();
            const cur = stems.get(lk) || { label: st, count: 0 };
            cur.count += 1;
            stems.set(lk, cur);
          }
        });
        const bestStem = Array.from(stems.values()).sort((a, b) => b.count - a.count)[0];
        const cleanName = bestStem && bestStem.count >= 2 ? bestStem.label : survivor.name;

        nextPresets.push({
          ...survivor,
          name: cleanName,
          assignedLeagues: combinedAssigned,
          updatedAt: Math.max(1, ...group.map((g) => g.updatedAt || 0))
        });
        for (let i = 1; i < scored.length; i++) {
          const dupId = scored[i].id;
          if (dupId && dupId !== survivor.id) {
            redirectMap.set(dupId, survivor.id);
            collectedDupIds.push(dupId);
          }
        }
      }

      const nextLogs = bucketLogs.map((l) => {
        const targetId = l.presetId ? redirectMap.get(l.presetId) : undefined;
        if (!targetId) return l;
        return { ...l, presetId: targetId, updatedAt: nowMs };
      });
      const nextSelectedId = redirectMap.get(bucketSelectedId) || bucketSelectedId;
      return { changed: true, nextPresets, nextLogs, nextSelectedId };
    };

    const gblRes = mergeBucket(gblPresets, gblBattleLogs, gblSelectedPresetId, 'gbl');
    if (gblRes.changed) {
      setGblPresets(gblRes.nextPresets);
      setGblBattleLogs(gblRes.nextLogs);
      setGblSelectedPresetId(gblRes.nextSelectedId);
      try {
        localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(gblRes.nextPresets));
        localStorage.setItem('gbl_battle_logs_v1', JSON.stringify(gblRes.nextLogs));
        localStorage.setItem('gbl_selected_preset_id', gblRes.nextSelectedId);
      } catch {}
    }

    const s6Res = mergeBucket(show6Presets3, show6BattleLogs, show6SelectedPreset3Id, 'show6');
    if (s6Res.changed) {
      setShow6Presets3(s6Res.nextPresets);
      setShow6BattleLogs(s6Res.nextLogs);
      setShow6SelectedPreset3Id(s6Res.nextSelectedId);
      try {
        localStorage.setItem('gbl_show6_presets_of_3_v1', JSON.stringify(s6Res.nextPresets));
        localStorage.setItem('gbl_show6_battle_logs_v1', JSON.stringify(s6Res.nextLogs));
        localStorage.setItem('gbl_show6_selected_preset3_id', s6Res.nextSelectedId);
      } catch {}
    }

    if (collectedDupIds.length > 0) {
      setDeletedTeamIds((prev) => {
        const next = Array.from(new Set([...prev, ...collectedDupIds]));
        try {
          localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    try {
      localStorage.setItem('gbl_v761_multi_meta_migrated_v1', '1');
    } catch {}
  }, []);

  // v7.73+: One-time idempotent migration merging Standard + Mega teams with identical base trio & moveset
  useEffect(() => {
    try {
      if (localStorage.getItem('gbl_v773_mega_std_merged_v1') === '1') return;
    } catch {
      return;
    }
    const nowMs = Date.now();
    const collectedDupIds: string[] = [];

    const canonicalizeNonMegaSlot = (rawName: string, league: string) => {
      const baseName = stripMegaOrPrimalToBaseName(rawName);
      const baseKey = extractBaseSpeciesKey(baseName.toLowerCase());
      const nonMegaRec = getRecommendedMovesForPokemon(baseName, league);
      const resolvedNonMega =
        nonMegaRec && !isMegaOrPrimalSpecies(nonMegaRec.name) ? nonMegaRec : undefined;
      const entry = findPokemonByName(resolvedNonMega?.name || baseName);
      const cleanId =
        entry && !isMegaOrPrimalSpecies(entry.name)
          ? (entry.speciesId || baseKey).toLowerCase().replace(/_shadow$/i, '')
          : baseKey || baseName.toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanDisp =
        resolvedNonMega?.name ||
        (entry && !isMegaOrPrimalSpecies(entry.name) ? entry.name : baseName);
      return { idKey: cleanId, dispName: cleanDisp };
    };

    const mergeMegaStdBucket = (
      bucketPresets: TeamPreset[],
      bucketLogs: WebBattleLogEntry[],
      bucketSelectedId: string,
      mode: 'gbl' | 'show6'
    ) => {
      if (bucketPresets.length < 2) {
        return { changed: false, nextPresets: bucketPresets, nextLogs: bucketLogs, nextSelectedId: bucketSelectedId };
      }
      const logCounts = new Map<string, number>();
      bucketLogs.forEach((l) => {
        if (l.presetId) logCounts.set(l.presetId, (logCounts.get(l.presetId) || 0) + 1);
      });
      const groups = new Map<string, TeamPreset[]>();
      const ungrouped: TeamPreset[] = [];
      for (const p of bucketPresets) {
        if (!p.pokemon || p.pokemon.length < 3) {
          ungrouped.push(p);
          continue;
        }
        const cpCap = getLeagueCpCap(p.league);
        const slotSig = p.pokemon
          .slice(0, 3)
          .map((m) => {
            const { idKey } = canonicalizeNonMegaSlot(m.name || '', p.league);
            return [
              idKey,
              (m.fastMove || '').trim().toLowerCase(),
              (m.chargedMove1 || '').trim().toLowerCase(),
              (m.chargedMove2 || '').trim().toLowerCase()
            ].join('|');
          })
          .join('||');
        const key = `${mode}|${cpCap}|${slotSig}`;
        const list = groups.get(key) || [];
        list.push(p);
        groups.set(key, list);
      }

      if (!Array.from(groups.values()).some((g) => g.length >= 2)) {
        return { changed: false, nextPresets: bucketPresets, nextLogs: bucketLogs, nextSelectedId: bucketSelectedId };
      }

      const redirectMap = new Map<string, string>();
      const nextPresets: TeamPreset[] = [...ungrouped];
      let anyMutated = false;

      for (const group of groups.values()) {
        if (group.length === 1) {
          nextPresets.push(group[0]);
          continue;
        }
        const megaSlotFormByIdx = new Map<number, string>();
        let groupConflict = false;
        for (const p of group) {
          for (let i = 0; i < 3; i++) {
            const sl = p.pokemon[i];
            if (!sl) continue;
            const megaCand = sl.megaFormName?.trim()
              ? canonicalizeMegaFormDisplayName(sl.megaFormName)
              : isMegaOrPrimalSpecies(sl.name)
              ? canonicalizeMegaFormDisplayName(sl.name)
              : '';
            if (megaCand) {
              const prev = megaSlotFormByIdx.get(i);
              if (prev && prev.toLowerCase() !== megaCand.toLowerCase()) {
                groupConflict = true;
              } else {
                megaSlotFormByIdx.set(i, megaCand);
              }
            }
          }
        }
        if (groupConflict || megaSlotFormByIdx.size !== 1) {
          nextPresets.push(...group);
          continue;
        }

        anyMutated = true;
        const scored = [...group].sort((a, b) => {
          const aSel = a.id === bucketSelectedId || a.isSelected ? 1 : 0;
          const bSel = b.id === bucketSelectedId || b.isSelected ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
          const aLogs = logCounts.get(a.id) || 0;
          const bLogs = logCounts.get(b.id) || 0;
          if (bLogs !== aLogs) return bLogs - aLogs;
          const aStd = a.pokemon.every((m) => !isMegaOrPrimalSpecies(m.name)) ? 1 : 0;
          const bStd = b.pokemon.every((m) => !isMegaOrPrimalSpecies(m.name)) ? 1 : 0;
          if (bStd !== aStd) return bStd - aStd;
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
        const survivor = scored[0];
        const combinedAssigned: LeagueType[] = [];
        const seen = new Set<string>();
        const pushMeta = (lg?: LeagueType) => {
          if (!lg) return;
          const n = normalizeLeagueName(lg);
          const low = n.toLowerCase();
          if (!seen.has(low)) {
            seen.add(low);
            combinedAssigned.push(n);
          }
        };
        pushMeta(survivor.league);
        scored.forEach((item) => getEffectiveAssignedLeagues(item).forEach(pushMeta));

        const mergedSlots: TeamMember[] = [0, 1, 2].map((i) => {
          const cands = group.map((g) => g.pokemon[i]).filter(Boolean);
          const baseCand =
            cands.find((c) => !isMegaOrPrimalSpecies(c.name) && Boolean(c.ivs)) ||
            cands.find((c) => !isMegaOrPrimalSpecies(c.name)) ||
            cands[0];
          const chosenMega = megaSlotFormByIdx.get(i);
          const { dispName } = canonicalizeNonMegaSlot(baseCand.name, survivor.league);
          const bestIvs = cands.find((c) => Boolean(c.ivs))?.ivs;
          const bestBuiltId = cands.find((c) => Boolean(c.builtPokemonId))?.builtPokemonId;
          const bestPlus = cands.find((c) => c.plusMoveLevel !== undefined)?.plusMoveLevel ?? 4;
          const bestBb = cands.some((c) => Boolean(c.isBestBuddy)) ? true : baseCand.isBestBuddy;
          const baseCp =
            !isMegaOrPrimalSpecies(baseCand.name) && baseCand.cp >= 100
              ? baseCand.cp
              : getRecommendedMovesForPokemon(dispName, survivor.league, bestIvs, Boolean(bestBb))?.cp || baseCand.cp;
          return {
            ...baseCand,
            id: `p${i + 1}`,
            name: dispName,
            cp: baseCp,
            ivs: bestIvs,
            plusMoveLevel: bestPlus,
            isBestBuddy: bestBb,
            builtPokemonId: bestBuiltId,
            megaFormName: chosenMega || undefined
          };
        });

        const stems = new Map<string, { label: string; count: number }>();
        scored.forEach((item) => {
          const st = stripLeagueAffixFromTeamNameWeb(item.name);
          if (st.length >= 2) {
            const lk = st.toLowerCase();
            const cur = stems.get(lk) || { label: st, count: 0 };
            cur.count += 1;
            stems.set(lk, cur);
          }
        });
        const bestStem = Array.from(stems.values()).sort((a, b) => b.count - a.count)[0];
        const fallbackClean = stripLeagueAffixFromTeamNameWeb(survivor.name);
        const cleanName = bestStem && bestStem.count >= 2 ? bestStem.label : fallbackClean || survivor.name;

        nextPresets.push({
          ...survivor,
          name: cleanName,
          assignedLeagues: combinedAssigned,
          pokemon: mergedSlots,
          metaPoolMetrics: undefined,
          isSelected: group.some((g) => g.isSelected || g.id === bucketSelectedId),
          updatedAt: Math.max(1, ...group.map((g) => g.updatedAt || 0))
        });
        for (let i = 1; i < scored.length; i++) {
          const dupId = scored[i].id;
          if (dupId && dupId !== survivor.id) {
            redirectMap.set(dupId, survivor.id);
            collectedDupIds.push(dupId);
          }
        }
      }

      if (!anyMutated || redirectMap.size === 0) {
        return { changed: false, nextPresets: bucketPresets, nextLogs: bucketLogs, nextSelectedId: bucketSelectedId };
      }
      const nextLogs = bucketLogs.map((l) => {
        const targetId = l.presetId ? redirectMap.get(l.presetId) : undefined;
        if (!targetId) return l;
        return { ...l, presetId: targetId, updatedAt: nowMs };
      });
      const nextSelectedId = redirectMap.get(bucketSelectedId) || bucketSelectedId;
      return { changed: true, nextPresets, nextLogs, nextSelectedId };
    };

    const gblRes = mergeMegaStdBucket(gblPresets, gblBattleLogs, gblSelectedPresetId, 'gbl');
    if (gblRes.changed) {
      setGblPresets(gblRes.nextPresets);
      setGblBattleLogs(gblRes.nextLogs);
      setGblSelectedPresetId(gblRes.nextSelectedId);
      try {
        localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(gblRes.nextPresets));
        localStorage.setItem('gbl_battle_logs_v1', JSON.stringify(gblRes.nextLogs));
        localStorage.setItem('gbl_selected_preset_id', gblRes.nextSelectedId);
      } catch {}
    }

    const s6Res = mergeMegaStdBucket(show6Presets3, show6BattleLogs, show6SelectedPreset3Id, 'show6');
    if (s6Res.changed) {
      setShow6Presets3(s6Res.nextPresets);
      setShow6BattleLogs(s6Res.nextLogs);
      setShow6SelectedPreset3Id(s6Res.nextSelectedId);
      try {
        localStorage.setItem('gbl_show6_presets_of_3_v1', JSON.stringify(s6Res.nextPresets));
        localStorage.setItem('gbl_show6_battle_logs_v1', JSON.stringify(s6Res.nextLogs));
        localStorage.setItem('gbl_show6_selected_preset3_id', s6Res.nextSelectedId);
      } catch {}
    }

    if (collectedDupIds.length > 0) {
      setDeletedTeamIds((prev) => {
        const next = Array.from(new Set([...prev, ...collectedDupIds]));
        try {
          localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    try {
      localStorage.setItem('gbl_v773_mega_std_merged_v1', '1');
    } catch {}
  }, []);

  // v7.62: Ensure multi-meta presets always have cached metaPoolMetrics for every assigned meta pool
  useEffect(() => {
    const needsBackfill = (p: TeamPreset) => {
      const assigned = getEffectiveAssignedLeagues(p);
      if (assigned.length <= 1) return false;
      const poolKeys = Object.keys(p.metaPoolMetrics || {}).map((k) => k.toLowerCase());
      return assigned.some((lg) => !poolKeys.includes(lg.toLowerCase()));
    };
    if (gblPresets.some(needsBackfill)) {
      setGblPresets((prev) =>
        prev.map((p) => (needsBackfill(p) ? evaluateTeamPresetMetrics(p, gblBattleLogs) : p))
      );
    }
    if (show6Presets3.some(needsBackfill)) {
      setShow6Presets3((prev) =>
        prev.map((p) => (needsBackfill(p) ? evaluateTeamPresetMetrics(p, show6BattleLogs) : p))
      );
    }
  }, [gblPresets, show6Presets3]);

  const handleTogglePinnedGblMeta = async (metaId: string) => {
    const exists = pinnedGblMetas.includes(metaId);
    const next = exists ? pinnedGblMetas.filter((id) => id !== metaId) : [...pinnedGblMetas, metaId];
    setPinnedGblLimitedMetas(next);
    setPinnedGblMetasState(next);
    setLimitedMetaCatalog(getLimitedMetaCatalog());
    setDbTelemetry(getPvPokeDatabaseTelemetry());
    if (!exists) {
      setStartBattleToast(`🔄 Fetching PvPoke rankings for ${metaId}...`);
      const count = await syncLimitedMetaRankings(metaId);
      setLimitedMetaCatalog(getLimitedMetaCatalog());
      setDbTelemetry(getPvPokeDatabaseTelemetry());
      setStartBattleToast(
        count > 0
          ? `✅ Pinned "${metaId}" to Standard GBL (${count} ranked Pokémon synced from PvPoke GitHub)!`
          : `✅ Pinned "${metaId}" to Standard GBL!`
      );
      setTimeout(() => setStartBattleToast(null), 2600);
    } else {
      const hasPresetForCup = presets.some((p) => p.league.toLowerCase() === metaId.toLowerCase());
      if (activeTeamsLeagueFilter === metaId) {
        setActiveTeamsLeagueFilter(hasPresetForCup ? 'OLD_CUPS' : 'ALL');
      }
      if (logFilterLeague.toLowerCase() === metaId.toLowerCase()) {
        setLogFilterLeague('OLD_CUPS');
      }
      setStartBattleToast(
        hasPresetForCup
          ? `Removed "${metaId}" from GBL selector (existing teams moved to "Old Cups" filter).`
          : `Removed "${metaId}" from Standard GBL selector.`
      );
      setTimeout(() => setStartBattleToast(null), 2400);
    }
  };

  const handleTogglePinnedShow6Meta = async (metaId: string) => {
    const exists = pinnedShow6Metas.includes(metaId);
    const next = exists ? pinnedShow6Metas.filter((id) => id !== metaId) : [...pinnedShow6Metas, metaId];
    setPinnedShow6LimitedMetas(next);
    setPinnedShow6MetasState(next);
    setLimitedMetaCatalog(getLimitedMetaCatalog());
    setDbTelemetry(getPvPokeDatabaseTelemetry());
    if (!exists) {
      setStartBattleToast(`🔄 Fetching PvPoke rankings for ${metaId}...`);
      const count = await syncLimitedMetaRankings(metaId);
      setLimitedMetaCatalog(getLimitedMetaCatalog());
      setDbTelemetry(getPvPokeDatabaseTelemetry());
      setStartBattleToast(
        count > 0
          ? `🏛️ Pinned "${metaId}" to BF / Show 6 (${count} ranked Pokémon synced)!`
          : `🏛️ Pinned "${metaId}" to BF / Show 6!`
      );
      setTimeout(() => setStartBattleToast(null), 2600);
    } else {
      const hasPresetForCup = presets.some((p) => p.league.toLowerCase() === metaId.toLowerCase());
      if (activeTeamsLeagueFilter === metaId) {
        setActiveTeamsLeagueFilter(hasPresetForCup ? 'OLD_CUPS' : 'ALL');
      }
      if (logFilterLeague.toLowerCase() === metaId.toLowerCase()) {
        setLogFilterLeague('OLD_CUPS');
      }
      setStartBattleToast(
        hasPresetForCup
          ? `Removed "${metaId}" from Show 6 selector (existing teams moved to "Old Cups" filter).`
          : `Removed "${metaId}" from BF / Show 6 selector.`
      );
      setTimeout(() => setStartBattleToast(null), 2400);
    }
  };

  const handleUpdateLimitedMetaSheetAlias = (metaId: string, aliasKeyword: string) => {
    setLimitedMetaSheetAlias(metaId, aliasKeyword);
    setLimitedMetaSheetAliasesState(getLimitedMetaSheetAliases());
  };

  const handleSyncPvPokeLimitedMetasFromGitHub = async () => {
    setIsSyncingPvPokeMetas(true);
    setPvPokeMetasSyncStatus('Querying PvPoke GitHub formats.json, active cups/*.json & verifying rankings-{cp}.json...');
    try {
      const res = await fetchPvPokeLimitedMetasFromGitHub();
      setLimitedMetaCatalog(res.formats);
      setPvPokeMetasSyncStatus(res.statusMessage);
      setStartBattleToast(`🌐 ${res.statusMessage}`);
      setTimeout(() => setStartBattleToast(null), 2800);
    } catch {
      setPvPokeMetasSyncStatus('Using cached PvPoke Limited Meta catalog');
    } finally {
      setIsSyncingPvPokeMetas(false);
    }
  };

  // ============================================================================
  // SHOW 6 DUAL TEAM BUILDERS STATE (Mode 1: 6v6 Pick-3 & Mode 2: Blind Show-6)
  // ============================================================================
  const [show6ActiveBuilderTab, setShow6ActiveBuilderTab] = useState<'pick3' | 'blind6'>('pick3');
  const [show6Pick3League, setShow6Pick3League] = useState<LeagueType>('Battle Frontier (Spectral)');
  const [show6My6, setShow6My6] = useState<string[]>(() => {
    const def = getDefaultShow6RosterNames('Battle Frontier (Spectral)');
    return def.my6;
  });
  const [show6Opponent6, setShow6Opponent6] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('gbl_show6_opponent_6_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 6) {
          const isOldGlDefault =
            parsed[0] === 'Clodsire' ||
            parsed[0] === 'Azumarill' ||
            parsed.includes('Annihilape');
          if (!isOldGlDefault) return parsed;
        }
      }
    } catch {}
    return getDefaultShow6RosterNames('Battle Frontier (Spectral)').opp6;
  });
  const [show6NewRosterName, setShow6NewRosterName] = useState<string>('');
  const [show6SlotAutocomplete, setShow6SlotAutocomplete] = useState<{
    group: 'my6' | 'opp6' | 'lock6';
    idx: number;
  } | null>(null);
  const [show6Pick3Result, setShow6Pick3Result] = useState<Show6Pick3MatchupResult | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_opponent_6_v1', JSON.stringify(show6Opponent6));
    } catch {}
  }, [show6Opponent6]);

  // Mode 2: Blind Show 6 Meta Roster Builder State (Per-League Persisted Whitelist & Banlist + Clear Option)
  const [blindShow6League, setBlindShow6League] = useState<LeagueType>('Battle Frontier (Spectral)');
  const [blindShow6LockedSlots, setBlindShow6LockedSlots] = useState<string[]>(['', '', '', '', '']);
  const [blindShow6FilterMode, setBlindShow6FilterMode] = useState<'OPEN' | 'WHITELIST' | 'BANLIST'>('OPEN');
  // User's Clarifying Answer #3: Method to choose Option 2 (Comma/Newline Text Paste) or Option 3 (Autocomplete Chip Picker)
  const [blindShow6InputMethod, setBlindShow6InputMethod] = useState<'text' | 'chips'>('chips');

  const [show6WhitelistByLeague, setShow6WhitelistByLeague] = useState<Record<string, string[]>>(() => {
    const emptyMap: Record<string, string[]> = {
      'GREAT LEAGUE': [],
      'ULTRA LEAGUE': [],
      'MASTER LEAGUE': [],
      'MEGA MASTER LEAGUE': [],
      'Battle Frontier (Spectral)': [],
      'Battle Frontier (Cauldron)': [],
      'Battle Frontier (Master)': []
    };
    try {
      const raw = localStorage.getItem('gbl_show6_whitelist_by_league_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...emptyMap, ...parsed };
        }
      }
    } catch {}
    return emptyMap;
  });

  const [show6BanlistByLeague, setShow6BanlistByLeague] = useState<Record<string, string[]>>(() => {
    const emptyMap: Record<string, string[]> = {
      'GREAT LEAGUE': [],
      'ULTRA LEAGUE': [],
      'MASTER LEAGUE': [],
      'MEGA MASTER LEAGUE': [],
      'Battle Frontier (Spectral)': [],
      'Battle Frontier (Cauldron)': [],
      'Battle Frontier (Master)': []
    };
    try {
      const raw = localStorage.getItem('gbl_show6_banlist_by_league_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...emptyMap, ...parsed };
        }
      }
    } catch {}
    return emptyMap;
  });

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_whitelist_by_league_v1', JSON.stringify(show6WhitelistByLeague));
    } catch {}
  }, [show6WhitelistByLeague]);

  useEffect(() => {
    try {
      localStorage.setItem('gbl_show6_banlist_by_league_v1', JSON.stringify(show6BanlistByLeague));
    } catch {}
  }, [show6BanlistByLeague]);

  // Derived active league Whitelist / Banlist chips & text + per-league update and clear helpers
  const activeLeagueWhitelistChips = show6WhitelistByLeague[blindShow6League] || [];
  const activeLeagueBanlistChips = show6BanlistByLeague[blindShow6League] || [];
  const blindShow6FilterChips =
    blindShow6FilterMode === 'WHITELIST'
      ? activeLeagueWhitelistChips
      : blindShow6FilterMode === 'BANLIST'
      ? activeLeagueBanlistChips
      : [];

  const [blindShow6FilterTextDraft, setBlindShow6FilterTextDraft] = useState<string>(() =>
    (show6WhitelistByLeague['Battle Frontier (Spectral)'] || []).join(', ')
  );

  // Sync text draft whenever league or filter mode changes
  useEffect(() => {
    const list =
      blindShow6FilterMode === 'WHITELIST'
        ? show6WhitelistByLeague[blindShow6League] || []
        : blindShow6FilterMode === 'BANLIST'
        ? show6BanlistByLeague[blindShow6League] || []
        : [];
    setBlindShow6FilterTextDraft(list.join(', '));
  }, [blindShow6League, blindShow6FilterMode]);

  const updateActiveLeagueFilterList = (nextChips: string[], nextRawText?: string) => {
    const deduped = Array.from(new Set(nextChips.map((c) => c.trim()).filter(Boolean)));
    if (blindShow6FilterMode === 'WHITELIST') {
      setShow6WhitelistByLeague((prev) => ({
        ...prev,
        [blindShow6League]: deduped
      }));
    } else if (blindShow6FilterMode === 'BANLIST') {
      setShow6BanlistByLeague((prev) => ({
        ...prev,
        [blindShow6League]: deduped
      }));
    }
    setBlindShow6FilterTextDraft(nextRawText !== undefined ? nextRawText : deduped.join(', '));
  };

  const handleClearLeagueFilterList = (target: 'WHITELIST' | 'BANLIST' | 'BOTH') => {
    if (target === 'WHITELIST' || target === 'BOTH') {
      setShow6WhitelistByLeague((prev) => ({
        ...prev,
        [blindShow6League]: []
      }));
    }
    if (target === 'BANLIST' || target === 'BOTH') {
      setShow6BanlistByLeague((prev) => ({
        ...prev,
        [blindShow6League]: []
      }));
    }
    setBlindShow6FilterTextDraft('');
    setStartBattleToast(
      target === 'BOTH'
        ? `🧹 Cleared persisted Whitelist & Banlist for ${blindShow6League}!`
        : `🧹 Cleared persisted ${target === 'WHITELIST' ? 'Whitelist' : 'Banlist'} for ${blindShow6League}!`
    );
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  const [blindShow6FilterChipQuery, setBlindShow6FilterChipQuery] = useState<string>('');
  const [blindShow6HistoricalText, setBlindShow6HistoricalText] = useState<string>(
    'Ninetales (Alolan), Weezing (Galarian), Dewgong, Piloswine, Ledian, Arctibax'
  );
  const [blindShow6HistoricalChips, setBlindShow6HistoricalChips] = useState<string[]>([
    'Ninetales (Alolan)',
    'Weezing (Galarian)',
    'Dewgong',
    'Piloswine',
    'Ledian',
    'Arctibax'
  ]);
  const [blindShow6HistoricalChipQuery, setBlindShow6HistoricalChipQuery] = useState<string>('');
  const [blindShow6HistoricalWeightPct, setBlindShow6HistoricalWeightPct] = useState<number>(35);
  const [blindShow6Result, setBlindShow6Result] = useState<BlindShow6RosterResult | null>(null);

  useEffect(() => {
    if (siteView !== 'app' || appCombatMode !== 'show6') return;
    const timer = setTimeout(() => {
      if (!show6Pick3Result) {
        setShow6Pick3Result(
          evaluateShow6Pick3Matchup(
            'Battle Frontier (Spectral)',
            getDefaultShow6RosterNames('Battle Frontier (Spectral)').my6,
            getDefaultShow6RosterNames('Battle Frontier (Spectral)').opp6
          )
        );
      }
      if (!blindShow6Result) {
        setBlindShow6Result(
          generateBlindShow6Roster({
            league: 'Battle Frontier (Spectral)',
            lockedCoreNames: [],
            metaFilterMode: 'OPEN',
            whitelistNames: [],
            banlistNames: [],
            historicalExpectedNames: ['Ninetales (Alolan)', 'Weezing (Galarian)', 'Dewgong', 'Piloswine', 'Ledian', 'Arctibax'],
            historicalWeightPct: 35
          })
        );
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [siteView, appCombatMode]);

  const handleRunShow6Pick3Optimizer = (
    overrideLeague?: LeagueType,
    overrideMy6?: string[],
    overrideOpp6?: string[]
  ) => {
    const lg = overrideLeague || show6Pick3League;
    const m6 = overrideMy6 || show6My6;
    const o6 = overrideOpp6 || show6Opponent6;
    const res = evaluateShow6Pick3Matchup(lg, m6, o6);
    setShow6Pick3Result(res);
  };

  // Battle Frontier Meta Usage & Most-Used Cores Sync + Weighting State
  const [bfUsageSheetUrl, setBfUsageSheetUrl] = useState<string>(() => getSavedBfUsageSheetUrl());
  const [bfCoresSheetUrl, setBfCoresSheetUrl] = useState<string>(() => getSavedBfCoresSheetUrl());
  const [show6UsageWeightPct, setShow6UsageWeightPctState] = useState<number>(() => getShow6UsageAndCoreWeightPct());
  const [isSyncingBfSheets, setIsSyncingBfSheets] = useState<boolean>(false);
  const [bfSheetSyncStatus, setBfSheetSyncStatus] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('gbl_bf_sheets_last_sync_status_v2') ||
        getBattleFrontierCountsSummary('Pre-loaded Season 3 Cycle 1')
      );
    } catch {
      return getBattleFrontierCountsSummary('Pre-loaded Season 3 Cycle 1');
    }
  });
  const [showOneBattleDvrBtn, setShowOneBattleDvrBtn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gbl_show_one_battle_dvr_btn') === 'true';
    } catch {
      return false;
    }
  });
  const [isOneBattleDvrArmed, setIsOneBattleDvrArmed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gbl_arm_one_battle_dvr') === 'true';
    } catch {
      return false;
    }
  });

  const handleChangeShow6UsageWeightPct = (val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    setShow6UsageWeightPctState(clamped);
    setShow6UsageAndCoreWeightPct(clamped);
    handleRunShow6Pick3Optimizer(show6Pick3League, show6My6, show6Opponent6);
  };

  const handleSyncBattleFrontierSheets = async () => {
    setIsSyncingBfSheets(true);
    try {
      setSavedBfUsageSheetUrl(bfUsageSheetUrl);
      setSavedBfCoresSheetUrl(bfCoresSheetUrl);
      const res = await syncBattleFrontierUsageAndCores(bfUsageSheetUrl, bfCoresSheetUrl);
      setBfSheetSyncStatus(res.summary);
      try {
        localStorage.setItem('gbl_bf_sheets_last_sync_status_v2', res.summary);
      } catch {}
      handleRunShow6Pick3Optimizer(show6Pick3League, show6My6, show6Opponent6);
      setStartBattleToast(`🏛️ ${res.summary}`);
      setTimeout(() => setStartBattleToast(null), 2800);
    } catch (err) {
      setStartBattleToast('⚠️ Could not reach Google Sheets CSV export — using cached BF Usage & Cores');
      setTimeout(() => setStartBattleToast(null), 2800);
    } finally {
      setIsSyncingBfSheets(false);
    }
  };

  // Pick-6 Team Editor Modal State (Supports editing both My 6 and Opponent 6 stored rosters + Role Swap)
  const [editingShow6RosterModal, setEditingShow6RosterModal] = useState<{
    target: 'MY' | 'OPP';
    originalTarget: 'MY' | 'OPP';
    isNewFromBuilder?: boolean;
    roster: Show6RosterOf6Preset;
  } | null>(null);
  const [activeShow6EditorSlotIdx, setActiveShow6EditorSlotIdx] = useState<number>(0);
  const [show6EditorSlotUpgrades, setShow6EditorSlotUpgrades] = useState<Show6SlotUpgradeSuggestion[]>([]);
  const [show6EditorSlotMovesets, setShow6EditorSlotMovesets] = useState<Show6MovesetSuggestion[]>([]);
  const [show6EditorSlotAutocompleteIdx, setShow6EditorSlotAutocompleteIdx] = useState<number | null>(null);
  const [show6OppLineupViewMode, setShow6OppLineupViewMode] = useState<'archetypes' | 'top6'>('archetypes');
  const [showMostLikelyOpp6FormatsBar, setShowMostLikelyOpp6FormatsBar] = useState<boolean>(true);

  const mostLikelyOpponent6ByFormat = useMemo(
    () => (siteView === 'app' && appCombatMode === 'show6' ? getAllFormatsMostLikelyMetaOpponent6() : []),
    [siteView, appCombatMode, show6UsageWeightPct, bfSheetSyncStatus, pvPokeSyncStatus]
  );

  const refreshShow6EditorSuggestions = (roster: Show6RosterOf6Preset, slotIdx: number) => {
    const upgrades = recommendShow6RosterSlotUpgrades(roster.pokemon, slotIdx, roster.league);
    const movesets = recommendShow6RosterSlotMovesets(roster.pokemon, slotIdx, roster.league);
    setShow6EditorSlotUpgrades(upgrades);
    setShow6EditorSlotMovesets(movesets);
  };

  const openShow6RosterEditor = (roster: Show6RosterOf6Preset, target: 'MY' | 'OPP', isNewFromBuilder = false) => {
    const cloned: Show6RosterOf6Preset = {
      ...roster,
      pokemon: roster.pokemon.map((p, idx) => ({ ...p, id: p.id || `s6-${idx + 1}` }))
    };
    setEditingShow6RosterModal({ target, originalTarget: target, isNewFromBuilder, roster: cloned });
    setActiveShow6EditorSlotIdx(0);
    refreshShow6EditorSuggestions(cloned, 0);
  };

  const openActiveBuilderRosterEditor = (target: 'MY' | 'OPP') => {
    const lg = show6Pick3League;
    const sourceNames = target === 'MY' ? show6My6 : show6Opponent6;
    const members: TeamMember[] = sourceNames.map((name, idx) => {
      if (target === 'MY' && show6Pick3Result?.my6SimulatedBestMoves[idx]?.name === name) {
        return { ...show6Pick3Result.my6SimulatedBestMoves[idx], id: `s6-${idx + 1}` };
      }
      const rec = getRecommendedMovesForPokemon(name, lg);
      return {
        id: `s6-${idx + 1}`,
        name: rec?.name || name,
        cp: rec?.cp || (lg === 'Battle Frontier (Cauldron)' ? 2500 : lg === 'Battle Frontier (Master)' ? 4000 : 1500),
        fastMove: rec?.fastMove || 'Tackle',
        chargedMove1: rec?.chargedMove1 || 'Body Slam',
        chargedMove2: rec?.chargedMove2 || 'Surf'
      };
    });
    const tempRoster: Show6RosterOf6Preset = {
      id: target === 'MY' ? selectedShow6Roster6Id || `show6-roster-${Date.now()}` : selectedShow6OppRoster6Id || `show6-opp-roster-${Date.now()}`,
      name:
        target === 'MY'
          ? `My ${lg} Show 6 (${members.slice(0, 3).map((m) => m.name.split(' ')[0]).join('/')})`
          : `Opp ${lg} Show 6 (${members.slice(0, 3).map((m) => m.name.split(' ')[0]).join('/')})`,
      league: lg,
      pokemon: members,
      notes: target === 'MY' ? 'Edited My Show 6 Roster' : 'Edited Opponent Show 6 Roster',
      updatedAt: Date.now()
    };
    openShow6RosterEditor(tempRoster, target, true);
  };

  const handleSaveEditedShow6Roster = () => {
    if (!editingShow6RosterModal) return;
    const { target, originalTarget, isNewFromBuilder, roster } = editingShow6RosterModal;
    if (hasMultipleMegas(roster.pokemon)) {
      setStartBattleToast('⚠️ Max 1 Mega/Primal Pokémon allowed per Show 6 team!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }
    const updatedRoster: Show6RosterOf6Preset = {
      ...roster,
      name: roster.name.trim() || `${target === 'MY' ? 'My' : 'Opp'} Show 6 (${roster.league})`,
      updatedAt: Date.now()
    };
    // If side was switched inside the editor (e.g. MY -> OPP or OPP -> MY), remove from original list if >1
    if (!isNewFromBuilder && originalTarget && originalTarget !== target) {
      if (originalTarget === 'MY' && show6Rosters6.length > 1) {
        setShow6Rosters6((prev) => prev.filter((r) => r.id !== updatedRoster.id));
      } else if (originalTarget === 'OPP' && show6OpponentRosters6.length > 1) {
        setShow6OpponentRosters6((prev) => prev.filter((r) => r.id !== updatedRoster.id));
      }
    }
    if (target === 'MY') {
      setShow6Rosters6((prev) => {
        const idx = prev.findIndex((r) => r.id === updatedRoster.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updatedRoster;
          return next;
        }
        return [updatedRoster, ...prev];
      });
      setSelectedShow6Roster6Id(updatedRoster.id);
      const nextNames = updatedRoster.pokemon.map((m) => m.name);
      setShow6Pick3League(updatedRoster.league);
      setShow6My6(nextNames);
      handleRunShow6Pick3Optimizer(updatedRoster.league, nextNames, show6Opponent6);
    } else {
      setShow6OpponentRosters6((prev) => {
        const idx = prev.findIndex((r) => r.id === updatedRoster.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updatedRoster;
          return next;
        }
        return [updatedRoster, ...prev];
      });
      setSelectedShow6OppRoster6Id(updatedRoster.id);
      const nextNames = updatedRoster.pokemon.map((m) => m.name);
      setShow6Pick3League(updatedRoster.league);
      setShow6Opponent6(nextNames);
      handleRunShow6Pick3Optimizer(updatedRoster.league, show6My6, nextNames);
    }
    setEditingShow6RosterModal(null);
    setStartBattleToast(`✅ Saved ${target === 'MY' ? 'My' : 'Opponent'} Pick-6 Team: "${updatedRoster.name}"`);
    setTimeout(() => setStartBattleToast(null), 2400);
  };

  // Clone any Show 6 Roster of 6 (My or Opponent) inside the Pick-6 Editor Modal with optional target league or side
  const handleCloneShow6Roster6 = (
    roster: Show6RosterOf6Preset,
    sourceSide: 'MY' | 'OPP',
    targetLeagueOverride?: LeagueType,
    targetSideOverride?: 'MY' | 'OPP'
  ) => {
    const destLeague = targetLeagueOverride || roster.league;
    const destSide = targetSideOverride || sourceSide;
    const newId = `show6-clone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const rescaledMembers =
      destLeague !== roster.league
        ? rescaleTeamMembersForLeague(roster.pokemon, destLeague)
        : roster.pokemon;
    const clonedRoster: Show6RosterOf6Preset = {
      ...roster,
      id: newId,
      name:
        destSide !== sourceSide
          ? `[${destSide === 'MY' ? 'My' : 'Opp'} Copy] ${roster.name}`
          : destLeague !== roster.league
          ? `${roster.name} (${destLeague.split(' ')[0]})`
          : `${roster.name} (Copy)`,
      league: destLeague,
      pokemon: rescaledMembers.map((p, idx) => ({ ...p, id: `s6-c-${idx + 1}` })),
      updatedAt: Date.now()
    };
    if (destSide === 'MY') {
      setShow6Rosters6((prev) => [clonedRoster, ...prev]);
      setSelectedShow6Roster6Id(newId);
    } else {
      setShow6OpponentRosters6((prev) => [clonedRoster, ...prev]);
      setSelectedShow6OppRoster6Id(newId);
    }
    openShow6RosterEditor(clonedRoster, destSide, false);
    setStartBattleToast(
      `📋 Cloned as new ${destSide === 'MY' ? 'My' : 'Opponent'} Show 6 entry in ${destLeague} — now editing the copy!`
    );
    setTimeout(() => setStartBattleToast(null), 2600);
  };

  // Direct inline Swap My <-> Opponent on any Show 6 Roster of 6 card
  const handleSwapShow6RosterSide = (roster: Show6RosterOf6Preset, fromSide: 'MY' | 'OPP') => {
    const targetSide: 'MY' | 'OPP' = fromSide === 'MY' ? 'OPP' : 'MY';
    const newId = `show6-swap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const swappedName =
      fromSide === 'MY'
        ? roster.name.replace(/^My\s+/i, 'Opp ').includes('Opp')
          ? roster.name.replace(/^My\s+/i, 'Opp ')
          : `[Opp] ${roster.name}`
        : roster.name.replace(/^\[?Opp\]?\s*/i, 'My ');
    const swappedRoster: Show6RosterOf6Preset = {
      ...roster,
      id: newId,
      name: swappedName,
      pokemon: roster.pokemon.map((p, idx) => ({ ...p, id: `s6-sw-${idx + 1}` })),
      updatedAt: Date.now()
    };
    const names = swappedRoster.pokemon.map((p) => p.name);
    if (targetSide === 'OPP') {
      setShow6OpponentRosters6((prev) => [swappedRoster, ...prev]);
      setSelectedShow6OppRoster6Id(newId);
      setShow6Pick3League(swappedRoster.league);
      setShow6Opponent6(names);
      handleRunShow6Pick3Optimizer(swappedRoster.league, show6My6, names);
    } else {
      setShow6Rosters6((prev) => [swappedRoster, ...prev]);
      setSelectedShow6Roster6Id(newId);
      setShow6Pick3League(swappedRoster.league);
      setShow6My6(names);
      handleRunShow6Pick3Optimizer(swappedRoster.league, names, show6Opponent6);
    }
    setStartBattleToast(
      `⇄ Swapped "${roster.name}" to ${targetSide === 'MY' ? 'My Show 6 Teams' : 'Opponent Show 6 Teams'} & loaded into 6v6 Simulator!`
    );
    setTimeout(() => setStartBattleToast(null), 2600);
  };

  // Flip active My 6 and Opponent 6 inside the 6v6 Pick-3 Simulator
  const handleFlipActiveMy6AndOpp6 = () => {
    const prevMy = [...show6My6];
    const prevOpp = [...show6Opponent6];
    setShow6My6(prevOpp);
    setShow6Opponent6(prevMy);
    handleRunShow6Pick3Optimizer(show6Pick3League, prevOpp, prevMy);
    setStartBattleToast('⇄ Flipped Active My 6 ⇄ Opponent 6 in Pick-3 Simulator!');
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  // Copy a Show 6 Roster of 6's Top 3 Core to Standard GBL (Blind 3) Mode
  const handleCopyShow6RosterToGblBlind3 = (roster: Show6RosterOf6Preset) => {
    const sim = evaluateShow6Pick3Matchup(
      roster.league,
      roster.pokemon,
      getMostLikelyMetaOpponent6ForFormat(roster.league).pokemonNames
    );
    const bestTrio =
      sim.topAbcLineups[0]?.members ||
      sim.topAbbLineups[0]?.members ||
      sim.topDuoLineups[0]?.members ||
      roster.pokemon.slice(0, 3);
    const hasMega = bestTrio.some((m) => isMegaOrPrimalSpecies(m.name));
    const targetGblLeague: LeagueType =
      roster.league === 'Battle Frontier (Cauldron)'
        ? 'ULTRA LEAGUE'
        : roster.league === 'Battle Frontier (Master)'
        ? hasMega
          ? 'MEGA MASTER LEAGUE'
          : 'MASTER LEAGUE'
        : 'GREAT LEAGUE';
    const rescaled = rescaleTeamMembersForLeague(bestTrio, targetGblLeague);
    const newId = `gbl-from-s6-${Date.now()}`;
    const copyBlind3Now = Date.now();
    const basePreset: TeamPreset = {
      id: newId,
      name: `[From Show 6] ${rescaled.map((m) => m.name.split(' ')[0]).join(' / ')}`,
      league: targetGblLeague,
      pokemon: rescaled.map((m, idx) => ({ ...m, id: `p${idx + 1}` })),
      combatMode: 'gbl',
      updatedAt: copyBlind3Now
    };
    const evaluated = evaluateTeamPresetMetrics(
      basePreset,
      gblBattleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      true
    );
    const nextCopyGblIds = [evaluated.id, ...gblPresets.map((p) => p.id)];
    latestGblOrderIdsRef.current = nextCopyGblIds;
    setGblPresets((prev) => [evaluated, ...prev]);
    markLocalTeamOrderChangedWeb('gbl', copyBlind3Now);
    scheduleD1TeamOrderPush('gbl', nextCopyGblIds, copyBlind3Now);
    setGblSelectedPresetId(newId);
    setEditingShow6RosterModal(null);
    setAppCombatModeState('gbl');
    try {
      localStorage.setItem('gbl_app_combat_mode', 'gbl');
    } catch {}
    openEditPresetModal(evaluated);
    setStartBattleToast(`🛡️ Copied Top 3 Core to Standard GBL (${targetGblLeague}) & opened Team Editor!`);
    setTimeout(() => setStartBattleToast(null), 2800);
  };

  const handleSaveMy6AsRosterPreset = (customName?: string, membersOverride?: TeamMember[], leagueOverride?: LeagueType) => {
    const lg = leagueOverride || show6Pick3League;
    const members: TeamMember[] =
      membersOverride ||
      (show6Pick3Result?.my6SimulatedBestMoves.length === 6
        ? show6Pick3Result.my6SimulatedBestMoves
        : show6My6.map((name, idx) => {
            const rec = getRecommendedMovesForPokemon(name, lg);
            return {
              id: `s6-${idx + 1}`,
              name: rec?.name || name,
              cp: rec?.cp || 1500,
              fastMove: rec?.fastMove || 'Tackle',
              chargedMove1: rec?.chargedMove1 || 'Body Slam',
              chargedMove2: rec?.chargedMove2 || 'Surf'
            };
          }));
    if (hasMultipleMegas(members)) {
      setStartBattleToast('⚠️ Max 1 Mega/Primal Pokémon allowed per Show 6 team!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }
    const newId = `show6-roster-${Date.now()}`;
    const rosterTitle =
      (customName ?? show6NewRosterName).trim() ||
      `Show 6 ${lg.split(' ')[0]} (${members.slice(0, 3).map((m) => m.name.split(' ')[0]).join('/')})`;
    const created: Show6RosterOf6Preset = {
      id: newId,
      name: rosterTitle,
      league: lg,
      pokemon: members,
      notes: 'Saved Show 6 Tournament Roster (Simulated Best Movesets)',
      updatedAt: Date.now()
    };
    setShow6Rosters6((prev) => [created, ...prev]);
    setSelectedShow6Roster6Id(newId);
    setShow6NewRosterName('');
    setStartBattleToast(`🏛️ Saved My Show 6 Team: "${rosterTitle}"`);
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  const handleSaveOpp6AsRosterPreset = (customName?: string, membersOverride?: TeamMember[], leagueOverride?: LeagueType) => {
    const lg = leagueOverride || show6Pick3League;
    const members: TeamMember[] =
      membersOverride ||
      show6Opponent6.map((name, idx) => {
        const rec = getRecommendedMovesForPokemon(name, lg);
        return {
          id: `opp6-${idx + 1}`,
          name: rec?.name || name,
          cp: rec?.cp || 1500,
          fastMove: rec?.fastMove || 'Tackle',
          chargedMove1: rec?.chargedMove1 || 'Body Slam',
          chargedMove2: rec?.chargedMove2 || 'Surf'
        };
      });
    if (hasMultipleMegas(members)) {
      setStartBattleToast('⚠️ Max 1 Mega/Primal Pokémon allowed per Opponent Show 6 team!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }
    const newId = `show6-opp-roster-${Date.now()}`;
    const rosterTitle =
      (customName ?? show6NewOppRosterName).trim() ||
      `Opp ${lg.split(' ')[0]} (${members.slice(0, 3).map((m) => m.name.split(' ')[0]).join('/')})`;
    const created: Show6RosterOf6Preset = {
      id: newId,
      name: rosterTitle,
      league: lg,
      pokemon: members,
      notes: 'Saved Opponent Show 6 Roster (Constrains Live Overlay AI)',
      updatedAt: Date.now()
    };
    setShow6OpponentRosters6((prev) => [created, ...prev]);
    setSelectedShow6OppRoster6Id(newId);
    setShow6NewOppRosterName('');
    setStartBattleToast(`⚔️ Saved Opponent Show 6 Team: "${rosterTitle}"`);
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  const handleDeleteShow6Roster6 = (roster: Show6RosterOf6Preset, target: 'MY' | 'OPP') => {
    if (target === 'MY' && show6Rosters6.length <= 1) {
      setStartBattleToast('⚠️ Keep at least 1 stored Show 6 roster in the app.');
      setTimeout(() => setStartBattleToast(null), 2200);
      return;
    }
    if (target === 'OPP' && show6OpponentRosters6.length <= 1) {
      setStartBattleToast('⚠️ Keep at least 1 stored Opponent Show 6 roster in the app.');
      setTimeout(() => setStartBattleToast(null), 2200);
      return;
    }
    saveShow6DeletedRostersTrashToStorage([
      { target, roster },
      ...show6DeletedRostersTrash.filter((item) => item.roster.id !== roster.id)
    ]);
    if (target === 'MY') {
      const next = show6Rosters6.filter((r) => r.id !== roster.id);
      setShow6Rosters6(next);
      if (selectedShow6Roster6Id === roster.id && next[0]) {
        setSelectedShow6Roster6Id(next[0].id);
      }
    } else {
      const next = show6OpponentRosters6.filter((r) => r.id !== roster.id);
      setShow6OpponentRosters6(next);
      if (selectedShow6OppRoster6Id === roster.id && next[0]) {
        setSelectedShow6OppRoster6Id(next[0].id);
      }
    }
    triggerUndoBanner(`🗑️ ${target === 'MY' ? 'My' : 'Opponent'} Show 6 '${roster.name}' moved to Show 6 Trash`, () => {
      if (target === 'MY') {
        setShow6Rosters6((prev) => [roster, ...prev.filter((r) => r.id !== roster.id)]);
      } else {
        setShow6OpponentRosters6((prev) => [roster, ...prev.filter((r) => r.id !== roster.id)]);
      }
      saveShow6DeletedRostersTrashToStorage(
        show6DeletedRostersTrash.filter((item) => item.roster.id !== roster.id)
      );
    });
  };

  const handleEquipShow6LineupToOverlay = (
    members: TeamMember[],
    archetype: TeamArchetype,
    league: LeagueType,
    labelSuffix: string
  ) => {
    const newId = `show6-trio-${Date.now()}`;
    const monNames = members.map((m) => m.name.split(' ')[0]).join('/');
    const equipNow = Date.now();
    const basePreset: TeamPreset = {
      id: newId,
      name: `Show 6 ${archetype}: ${monNames} (${labelSuffix})`,
      league,
      pokemon: members.map((m, idx) => ({ ...m, id: `p${idx + 1}` })),
      archetype,
      isArchetypeManual: true,
      combatMode: 'show6',
      updatedAt: equipNow
    };
    const evaluated = evaluateTeamPresetMetrics(
      basePreset,
      show6BattleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false
    );
    const nextEquipS6Ids = [evaluated.id, ...show6Presets3.map((p) => p.id)];
    latestShow6OrderIdsRef.current = nextEquipS6Ids;
    setShow6Presets3((prev) => [evaluated, ...prev]);
    markLocalTeamOrderChangedWeb('show6', equipNow);
    scheduleD1TeamOrderPush('show6', nextEquipS6Ids, equipNow);
    setShow6SelectedPreset3Id(newId);
    if (appCombatMode !== 'show6') {
      setAppCombatModeState('show6');
      try {
        localStorage.setItem('gbl_app_combat_mode', 'show6');
      } catch {}
    }
    setStartBattleToast(`⚡ Equipped "${evaluated.name}" to Show 6 Overlay (Team of 3)!`);
    setTimeout(() => setStartBattleToast(null), 2400);
  };

  const handleRunBlindShow6Optimizer = () => {
    const whitelistForLeague =
      blindShow6FilterMode === 'WHITELIST' && blindShow6InputMethod === 'text'
        ? parsePokemonListInput(blindShow6FilterTextDraft, blindShow6League)
        : show6WhitelistByLeague[blindShow6League] || [];
    const banlistForLeague =
      blindShow6FilterMode === 'BANLIST' && blindShow6InputMethod === 'text'
        ? parsePokemonListInput(blindShow6FilterTextDraft, blindShow6League)
        : show6BanlistByLeague[blindShow6League] || [];
    const histList =
      blindShow6InputMethod === 'text'
        ? parsePokemonListInput(blindShow6HistoricalText, blindShow6League)
        : blindShow6HistoricalChips;
    const res = generateBlindShow6Roster({
      league: blindShow6League,
      lockedCoreNames: blindShow6LockedSlots.filter((s) => s.trim().length > 0),
      metaFilterMode: blindShow6FilterMode,
      whitelistNames: blindShow6FilterMode === 'WHITELIST' ? whitelistForLeague : [],
      banlistNames: blindShow6FilterMode === 'BANLIST' ? banlistForLeague : [],
      historicalExpectedNames: histList,
      historicalWeightPct: blindShow6HistoricalWeightPct
    });
    setBlindShow6Result(res);
  };

  const handleImportHistoricalFromShow6Logs = () => {
    const sourceLogs = show6BattleLogs.length > 0 ? show6BattleLogs : gblBattleLogs;
    const seen = Array.from(
      new Set(
        sourceLogs
          .filter((b) => !b.league || b.league === blindShow6League)
          .flatMap((b) => b.opponents || [])
          .filter(Boolean)
      )
    );
    if (seen.length === 0) {
      setStartBattleToast('ℹ️ No logged opponents found for this league yet — using default historical list.');
      setTimeout(() => setStartBattleToast(null), 2200);
      return;
    }
    setBlindShow6HistoricalChips(seen);
    setBlindShow6HistoricalText(seen.join(', '));
    setStartBattleToast(`📥 Imported ${seen.length} historical opponent species from Battle Logs!`);
    setTimeout(() => setStartBattleToast(null), 2200);
  };

  const activeSeasonBounds = useMemo(() => {
    const now = Date.now();
    return (
      seasonsList.find((s) => now >= s.startMs && now <= s.endMs) ||
      seasonsList[0] ||
      DEFAULT_SEASONS_FALLBACK[0]
    );
  }, [seasonsList]);

  const recalculateAllPresetsWithSeasonMeta = (
    presetsToRecalc: TeamPreset[] = presets,
    logsToUse: WebBattleLogEntry[] = battleLogs
  ) => {
    const updated = recalculateAllPresetsMetrics(
      presetsToRecalc,
      logsToUse,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs
    );
    setPresets(updated);
    return updated;
  };

  // Ensure all presets have current-season blended Lead/Machine/Swap BR & ABB/ABC metrics on load or when season battle logs update
  useEffect(() => {
    if (siteView === 'marketing') return;
    const timer = setTimeout(() => {
      setPresets((prev) =>
        recalculateAllPresetsMetrics(
          prev,
          battleLogs,
          activeSeasonBounds.startMs,
          activeSeasonBounds.endMs
        )
      );
    }, 60);
    return () => clearTimeout(timer);
  }, [siteView, appCombatMode, battleLogs.length, activeSeasonBounds.startMs, activeSeasonBounds.endMs]);

  const [reparseBattlesStatus, setReparseBattlesStatus] = useState<string>(
    'Re-evaluates all logged battles with latest 2.56x dual-type & Shadow 1.2x damage + Win Quality (WAE) metrics'
  );

  const handleReparseAllCompletedBattles = (silent: boolean = false) => {
    const aiTimelineMap = new Map<string, BattleTimelineEvent[]>();
    try {
      const addRecords = (recs: Array<{ battleId?: string; timelineEvents?: BattleTimelineEvent[] }>) => {
        recs.forEach((r) => {
          if (r?.battleId && Array.isArray(r.timelineEvents) && r.timelineEvents.length > 0) {
            aiTimelineMap.set(r.battleId, r.timelineEvents);
          }
        });
      };
      addRecords(aiTrainingLogs);
      const rawLocalAi = localStorage.getItem('gbl_ai_training_logs_v1');
      if (rawLocalAi) {
        const parsed = JSON.parse(rawLocalAi);
        if (Array.isArray(parsed)) addRecords(parsed);
      }
    } catch {}
    const reparsedActive = reparseAllCompletedBattleLogs(battleLogs, presets, activeBattleLogStorageKey, aiTimelineMap);
    setBattleLogs(reparsedActive);
    const reparsedTrash = reparseAllCompletedBattleLogs(
      deletedBattlesTrash,
      presets,
      activeDeletedBattlesTrashStorageKey,
      aiTimelineMap
    );
    saveDeletedBattlesTrashToStorage(reparsedTrash);
    const agg = calculateAggregateWAE(reparsedActive, presets);
    const timeStr = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    setReparseBattlesStatus(
      `✅ Reparsed ${reparsedActive.length} completed battle(s) at ${timeStr} • Ranked: ${agg.rankedCount} • Exec WAE: ${agg.formatted} • Luck: ${agg.luckFormatted}`
    );
    if (!silent) {
      try {
        localStorage.setItem('gbl_damage_reparse_version', '500');
      } catch {}
    }
  };

  // Phase 3: Retroactive migration & v2.93 BMF / Exec WAE / Badges & Contextual Flags migration
  useEffect(() => {
    let reparseVer = 0;
    try {
      reparseVer = Number(localStorage.getItem('gbl_damage_reparse_version') || '0');
    } catch {}
    if (reparseVer < 215) {
      handleReparseAllCompletedBattles(true);
      try {
        localStorage.setItem('gbl_damage_reparse_version', '293');
      } catch {}
      return;
    }
    try {
      if (battleLogs.length > 0 && localStorage.getItem('silphscope_coach_schema_v4_reparsed') !== '1') {
        localStorage.setItem('silphscope_coach_schema_v4_reparsed', '1');
        handleReparseAllCompletedBattles(true);
        return;
      }
    } catch {}
    const migActive = migrateExistingBattleLogs(battleLogs, presets, activeBattleLogStorageKey);
    if (migActive.didMigrate) {
      setBattleLogs(migActive.logs);
    }
    const migTrash = migrateExistingBattleLogs(deletedBattlesTrash, presets, activeDeletedBattlesTrashStorageKey);
    if (migTrash.didMigrate) {
      saveDeletedBattlesTrashToStorage(migTrash.logs);
    }
    try {
      if (localStorage.getItem('gbl_ai_logs_split_v350_done') !== 'true') {
        runOneTimeAiLogSplitAndCleanup(true);
      }
    } catch {}
  }, [presets, appCombatMode]);

  // Battle Simulation State (Fixed Opponent Discovery Order: [1st seen, 2nd seen, 3rd seen])
  const [activeOpponentKey, setActiveOpponentKey] = useState<string>('Zacian (Crowned)');
  const [isOpponentShadow, setIsOpponentShadow] = useState<boolean>(false);
  const [activeUserSlotIndex, setActiveUserSlotIndex] = useState<number>(0);
  const [userTurnsElapsed, setUserTurnsElapsed] = useState<number>(0);
  const [oppTurnsElapsed, setOppTurnsElapsed] = useState<number>(0);
  const [userEnergy, setUserEnergy] = useState<number>(36);
  const [oppEnergy, setOppEnergy] = useState<number>(40);
  const [userSlotEnergy, setUserSlotEnergy] = useState<number[]>([36, 0, 0]);
  const [oppSlotEnergy, setOppSlotEnergy] = useState<number[]>([40, 0, 0]);
  const [playerSlotEverOnField, setPlayerSlotEverOnField] = useState<boolean[]>([true, false, false]);
  const [scanHzMode, setScanHzMode] = useState<'2Hz' | '1Hz'>('2Hz');
  const [scanTurnOffsetMs, setScanTurnOffsetMs] = useState<number>(120);
  const [userShields, setUserShields] = useState<number>(2);
  const [oppShields, setOppShields] = useState<number>(2);

  // v2.33 & v3.34: Dual 50s Countdown State Machines, Midpoint Swap Clock, 1st-Frame Provisional / 2nd-Frame Validity Bit & Post-Faint Prompt
  const [playerSwapEndTimeMs, setPlayerSwapEndTimeMs] = useState<number>(0);
  const [oppSwapEndTimeMs, setOppSwapEndTimeMs] = useState<number>(0);
  const [playerPokeballCount, setPlayerPokeballCount] = useState<number>(3);
  const [oppPokeballCount, setOppPokeballCount] = useState<number>(3);
  const [playerFaintedSlots, setPlayerFaintedSlots] = useState<boolean[]>([false, false, false]);
  const [oppFaintedSlots, setOppFaintedSlots] = useState<boolean[]>([false, false, false]);
  const [userSlotHpPct, setUserSlotHpPct] = useState<number[]>([100, 100, 100]);
  const [oppSlotHpPct, setOppSlotHpPct] = useState<number[]>([100, 100, 100]);
  const [isAttackIncomingPrompt, setIsAttackIncomingPrompt] = useState<boolean>(false);
  const [isPlayerTurnOne, setIsPlayerTurnOne] = useState<boolean>(true);
  const [isOppTurnOne, setIsOppTurnOne] = useState<boolean>(true);
  const [isPostFaintPromptActive, setIsPostFaintPromptActive] = useState<boolean>(false);
  const [lastOppSwitchWasFaint, setLastOppSwitchWasFaint] = useState<boolean>(false);
  const [lastPlayerSwitchWasFaint, setLastPlayerSwitchWasFaint] = useState<boolean>(false);
  const [oppSwitchValidityLatched, setOppSwitchValidityLatched] = useState<boolean>(true);
  const [playerSwitchValidityLatched, setPlayerSwitchValidityLatched] = useState<boolean>(true);
  const [lastConfirmedOppFrameTimeMs, setLastConfirmedOppFrameTimeMs] = useState<number>(() => Date.now());
  const [lastConfirmedPlayerFrameTimeMs, setLastConfirmedPlayerFrameTimeMs] = useState<number>(() => Date.now());
  const [provisionalOppPrevState, setProvisionalOppPrevState] = useState<{
    prevOppName: string;
    prevSlotIdx: number;
    prevSwapEndTimeMs: number;
    prevLastOppSwitchWasFaint: boolean;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  // Phase 2: Clock Synchronization (t_0) & Live Timeline Event Logger
  const [battleClockAnchorMs, setBattleClockAnchorMs] = useState<number>(() => Date.now());
  const [battleTimelineEvents, setBattleTimelineEvents] = useState<BattleTimelineEvent[]>([]);
  const [lastClearedTimelineEvents, setLastClearedTimelineEvents] = useState<BattleTimelineEvent[]>([]);
  const [lastClearedBattleDurationSec, setLastClearedBattleDurationSec] = useState<number | undefined>(undefined);

  const getRelativeBattleSeconds = (anchorOverrideMs?: number) => {
    const t0 = anchorOverrideMs ?? battleClockAnchorMs;
    if (!t0 || t0 <= 0) return 0.0;
    return Number((Math.max(0, Date.now() - t0) / 1000.0).toFixed(2));
  };

  const getMidpointSwapStartTimeMs = (lastOldFrameMs: number, firstNewFrameMs: number) => {
    if (lastOldFrameMs <= 0 || firstNewFrameMs <= lastOldFrameMs || firstNewFrameMs - lastOldFrameMs > 6000) {
      return firstNewFrameMs;
    }
    return Math.round((lastOldFrameMs + firstNewFrameMs) / 2);
  };

  useEffect(() => {
    const now = Date.now();
    if (playerSwapEndTimeMs <= now && oppSwapEndTimeMs <= now) return;
    setNowMs(now);
    const timer = setInterval(() => {
      const tick = Date.now();
      setNowMs(tick);
      if (playerSwapEndTimeMs <= tick && oppSwapEndTimeMs <= tick) {
        clearInterval(timer);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [playerSwapEndTimeMs, oppSwapEndTimeMs]);

  const playerSwapRemainingSec = Math.max(0, Math.ceil((playerSwapEndTimeMs - nowMs) / 1000));
  const oppSwapRemainingSec = Math.max(0, Math.ceil((oppSwapEndTimeMs - nowMs) / 1000));

  // Scanned Opponents (Fixed Discovery Order: Slot 0 = 1st Seen, Slot 1 = 2nd Seen, Slot 2 = 3rd Seen)
  const [scannedOpponents, setScannedOpponents] = useState<string[]>(['Zacian (Crowned)', 'Yveltal', 'Entei']);
  const [lastClearedOpponents, setLastClearedOpponents] = useState<string[]>([]);
  const [lastClearedLeadMatchup, setLastClearedLeadMatchup] = useState<'FAVORABLE' | 'NEUTRAL' | 'NEGATIVE'>('NEUTRAL');
  const [activeOpponentSlotIndex, setActiveOpponentSlotIndex] = useState<number>(0);
  const [isWaitingOpponent, setIsWaitingOpponent] = useState<boolean>(false);
  const [isBattleActive, setIsBattleActive] = useState<boolean>(true);
  const [showOpponentPicker, setShowOpponentPicker] = useState<boolean>(false);
  const [showStartBattleMenu, setShowStartBattleMenu] = useState<boolean>(false);
  const [manualLeadMatchupOverride, setManualLeadMatchupOverride] = useState<'FAVORABLE' | 'NEUTRAL' | 'NEGATIVE' | null>(null);
  const [startBattleToast, setStartBattleToast] = useState<string | null>(null);
  const [selectedOpponentLeague, setSelectedOpponentLeague] = useState<'AUTO' | LeagueType>('AUTO');

  // Scrape GBL Season dates from ScrapedDuck API on startup
  useEffect(() => {
    fetch('https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.min.json')
      .then((r) => r.json())
      .then((arr) => {
        if (!Array.isArray(arr)) return;
        const scraped: GblSeasonInfo[] = [];
        for (const ev of arr) {
          if (ev?.eventType === 'season' || ev?.heading === 'Season') {
            const sMs = new Date(ev.start).getTime();
            const eMs = new Date(ev.end).getTime();
            if (!Number.isNaN(sMs) && !Number.isNaN(eMs)) {
              scraped.push({
                eventID: ev.eventID || 'season',
                name: ev.name || 'GBL Season',
                startMs: sMs,
                endMs: eMs,
                rawStart: ev.start,
                rawEnd: ev.end
              });
            }
          }
        }
        if (scraped.length > 0) {
          const mergedMap = new Map<string, GblSeasonInfo>();
          DEFAULT_SEASONS_FALLBACK.forEach((s) => mergedMap.set(s.eventID, s));
          scraped.forEach((s) => mergedMap.set(s.eventID, s));
          const merged = Array.from(mergedMap.values()).sort((a, b) => b.startMs - a.startMs);
          setSeasonsList(merged);
          try {
            localStorage.setItem('gbl_scraped_seasons_v1', JSON.stringify(merged));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  // Auto-sync PvPoke gamemaster.json + selected league rankings JSONs on startup
  useEffect(() => {
    let mounted = true;
    syncPvPokeDataAndRankings()
      .then((res) => {
        if (!mounted) return;
        const tel = getPvPokeDatabaseTelemetry();
        setDbTelemetry(tel);
        const totalRanked = tel.selectedLeagues.reduce((sum, item) => sum + item.count, 0);
        const nowStr = new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit'
        });
        if (totalRanked > 0) {
          setLastSyncedAt(nowStr);
          try {
            localStorage.setItem('gbl_last_sync_timestamp', nowStr);
          } catch {}
          const summaryStr = tel.selectedLeagues.map((l) => `${l.shortLabel}: ${l.count}`).join(' • ');
          setPvPokeSyncStatus(
            `Last Updated: ${nowStr} • GameMaster: ${res.syncedCount} Pokémon • ${summaryStr}`
          );
          setPresets((prev) =>
            recalculateAllPresetsMetrics(
              prev,
              battleLogs,
              activeSeasonBounds.startMs,
              activeSeasonBounds.endMs
            )
          );
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleManualPvPokeSync = async () => {
    setIsSyncingPvPoke(true);
    setPvPokeSyncStatus('Syncing gamemaster + selected league rankings...');
    try {
      const res = await syncPvPokeDataAndRankings();
      const tel = getPvPokeDatabaseTelemetry();
      setDbTelemetry(tel);
      const totalRanked = tel.selectedLeagues.reduce((sum, item) => sum + item.count, 0);
      const nowStr = new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
      if (totalRanked > 0) {
        setLastSyncedAt(nowStr);
        try {
          localStorage.setItem('gbl_last_sync_timestamp', nowStr);
        } catch {}
      }
      recalculateAllPresetsWithSeasonMeta(presets, battleLogs);
      const summaryStr = tel.selectedLeagues.map((l) => `${l.shortLabel}: ${l.count}`).join(' • ');
      setPvPokeSyncStatus(
        totalRanked > 0
          ? `Last Updated: ${nowStr} • GameMaster: ${res.syncedCount} Pokémon • ${summaryStr}`
          : `Loaded ${res.syncedCount} species (offline fallback)`
      );
    } catch {
      setPvPokeSyncStatus('Sync failed — using cached rankings');
    } finally {
      setIsSyncingPvPoke(false);
    }
  };

  const handleMovePresetById = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    const activeMode: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const currentList = activeMode === 'show6' ? show6Presets3 : gblPresets;
    const fromIndex = currentList.findIndex((p) => p.id === fromId);
    const toIndex = currentList.findIndex((p) => p.id === toId);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
    const nextList = [...currentList];
    const [moved] = nextList.splice(fromIndex, 1);
    nextList.splice(toIndex, 0, moved);
    const nextOrderIds = nextList.map((p) => p.id);
    const now = Date.now();
    if (activeMode === 'show6') {
      latestShow6OrderIdsRef.current = nextOrderIds;
      setShow6Presets3(nextList);
    } else {
      latestGblOrderIdsRef.current = nextOrderIds;
      setGblPresets(nextList);
    }
    markLocalTeamOrderChangedWeb(activeMode, now);
    scheduleD1TeamOrderPush(activeMode, nextOrderIds, now);
  };

  // Preset Create / Edit Dialog State
  const [isNewPresetOpen, setIsNewPresetOpen] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetLeague, setNewPresetLeague] = useState<LeagueType>('GREAT LEAGUE');
  const [newPresetExtraLeagues, setNewPresetExtraLeagues] = useState<LeagueType[]>([]);
  const [manualArchetypeOverride, setManualArchetypeOverride] = useState<TeamArchetype | undefined>(undefined);
  const [modalAutoDetectSummary, setModalAutoDetectSummary] = useState<string | null>(null);
  const [p1Name, setP1Name] = useState('Clodsire');
  const [p1Cp, setP1Cp] = useState(1494);
  const [p1Ivs, setP1Ivs] = useState('');
  const [p1Fast, setP1Fast] = useState('Poison Sting');
  const [p1C1, setP1C1] = useState('Earthquake');
  const [p1C2, setP1C2] = useState('Stone Edge');
  const [p1PlusLevel, setP1PlusLevel] = useState<number>(4);
  const [p1BestBuddy, setP1BestBuddy] = useState<boolean>(false);
  const [p1BuiltId, setP1BuiltId] = useState<string | undefined>(undefined);
  const [p1MegaForm, setP1MegaForm] = useState<string | undefined>(undefined);

  const [p2Name, setP2Name] = useState('Feraligatr');
  const [p2Cp, setP2Cp] = useState(1498);
  const [p2Ivs, setP2Ivs] = useState('');
  const [p2Fast, setP2Fast] = useState('Shadow Claw');
  const [p2C1, setP2C1] = useState('Hydro Cannon');
  const [p2C2, setP2C2] = useState('Ice Beam');
  const [p2PlusLevel, setP2PlusLevel] = useState<number>(4);
  const [p2BestBuddy, setP2BestBuddy] = useState<boolean>(false);
  const [p2BuiltId, setP2BuiltId] = useState<string | undefined>(undefined);
  const [p2MegaForm, setP2MegaForm] = useState<string | undefined>(undefined);

  const [p3Name, setP3Name] = useState('Mandibuzz');
  const [p3Cp, setP3Cp] = useState(1496);
  const [p3Ivs, setP3Ivs] = useState('');
  const [p3Fast, setP3Fast] = useState('Snarl');
  const [p3C1, setP3C1] = useState('Dark Pulse');
  const [p3C2, setP3C2] = useState('Aerial Ace');
  const [p3PlusLevel, setP3PlusLevel] = useState<number>(4);
  const [p3BestBuddy, setP3BestBuddy] = useState<boolean>(false);
  const [p3BuiltId, setP3BuiltId] = useState<string | undefined>(undefined);
  const [p3MegaForm, setP3MegaForm] = useState<string | undefined>(undefined);

  // Clipboard Copy State
  const [copiedFile, setCopiedFile] = useState(false);

  const getBaseSpeciesKey = (name: string) => {
    const dbEntry = POKEMON_DATABASE[name];
    if (dbEntry?.baseSpecies) return dbEntry.baseSpecies.toLowerCase();
    return name
      .replace(/^Shadow\s+/i, '')
      .replace(/^Kanto\s+/i, '')
      .replace(/^Alolan\s+/i, '')
      .split(' ')[0]
      .toLowerCase();
  };

  // Actions for Overlay: Start Battle (clears opponents & matrix immediately, activates 1 Hz OCR, switches button to Stop Battle)
  const handleStartBattle = () => {
    setLastClearedOpponents([]);
    setLastClearedTimelineEvents([]);
    setLastClearedBattleDurationSec(undefined);
    setScannedOpponents([]);
    setActiveOpponentSlotIndex(0);
    setIsWaitingOpponent(true);
    setIsBattleActive(true);
    setActiveOpponentKey('Waiting...');
    setIsOpponentShadow(false);
    setManualLeadMatchupOverride(null);
    setShowStartBattleMenu(false);
    setShowOpponentPicker(false);
    setUserTurnsElapsed(0);
    setOppTurnsElapsed(0);
    setUserEnergy(0);
    setOppEnergy(0);
    // Phase 2: Reset clock anchor (initialized when opponent lead is recognized) & timeline events
    setBattleClockAnchorMs(0);
    setBattleTimelineEvents([]);
    // v2.33: Reset swap timers, shields, and Pokéball faint state to initial (0s Ready, 3 balls, 2 shields)
    setPlayerSwapEndTimeMs(0);
    setOppSwapEndTimeMs(0);
    setPlayerPokeballCount(3);
    setOppPokeballCount(3);
    setUserShields(2);
    setOppShields(2);
    setPlayerFaintedSlots([false, false, false]);
    setOppFaintedSlots([false, false, false]);
    setUserSlotHpPct([100, 100, 100]);
    setOppSlotHpPct([100, 100, 100]);
    setIsAttackIncomingPrompt(false);
    setIsPlayerTurnOne(true);
    setIsOppTurnOne(true);
    setIsPostFaintPromptActive(false);
    setLastOppSwitchWasFaint(false);
    setLastPlayerSwitchWasFaint(false);
    setOppSwitchValidityLatched(true);
    setPlayerSwitchValidityLatched(true);
    setProvisionalOppPrevState(null);
    setLastConfirmedOppFrameTimeMs(Date.now());
    setLastConfirmedPlayerFrameTimeMs(Date.now());
  };

  // Stop Battle: pauses battle & opens the Win/Loss log option bar
  const handleStopBattle = () => {
    setShowOpponentPicker(false);
    if (!isWaitingOpponent && scannedOpponents.length > 0) {
      setLastClearedOpponents([...scannedOpponents]);
      setLastClearedLeadMatchup(currentLeadMatchup);
      setLastClearedTimelineEvents([...battleTimelineEvents]);
      setLastClearedBattleDurationSec(getRelativeBattleSeconds());
    }
    setIsBattleActive(false);
    setShowStartBattleMenu(true);
  };

  // Dismiss post-stop log bar without logging
  const handleSkipLoggingStoppedBattle = () => {
    setShowStartBattleMenu(false);
    setIsBattleActive(false);
    setLastClearedOpponents([]);
    setLastClearedTimelineEvents([]);
    setLastClearedBattleDurationSec(undefined);
    setScannedOpponents([]);
    setActiveOpponentSlotIndex(0);
    setIsWaitingOpponent(true);
    setActiveOpponentKey('Waiting...');
    setIsOpponentShadow(false);
    setManualLeadMatchupOverride(null);
    setUserTurnsElapsed(0);
    setOppTurnsElapsed(0);
    setUserEnergy(0);
    setOppEnergy(0);
    setBattleClockAnchorMs(0);
    setBattleTimelineEvents([]);
    setPlayerSwapEndTimeMs(0);
    setOppSwapEndTimeMs(0);
    setPlayerPokeballCount(3);
    setOppPokeballCount(3);
    setUserShields(2);
    setOppShields(2);
    setPlayerFaintedSlots([false, false, false]);
    setOppFaintedSlots([false, false, false]);
    setUserSlotHpPct([100, 100, 100]);
    setOppSlotHpPct([100, 100, 100]);
    setIsAttackIncomingPrompt(false);
    setIsPostFaintPromptActive(false);
    setLastOppSwitchWasFaint(false);
    setLastPlayerSwitchWasFaint(false);
    setOppSwitchValidityLatched(true);
    setPlayerSwitchValidityLatched(true);
    setProvisionalOppPrevState(null);
  };

  // Fixed Opponent Discovery Order: [1st seen, 2nd seen, 3rd seen] NEVER reorders when swapping active opponent!
  const handleSwapActiveOpponent = (rawInputName: string, markProvisionalFrame1: boolean = false) => {
    const currentLeagueForDefault: LeagueType =
      selectedOpponentLeague === 'AUTO' ? (activePreset?.league || 'MASTER LEAGUE') : selectedOpponentLeague;
    const resolvedDefault = resolveBestDefaultFormAndShadow(rawInputName, currentLeagueForDefault);
    const name = resolvedDefault.formName;
    setIsOpponentShadow(resolvedDefault.isShadow);

    const nowFrameMs = Date.now();
    const wasWaiting = isWaitingOpponent;
    const prevBase = getBaseSpeciesKey(activeOpponentKey);
    const targetBase = getBaseSpeciesKey(name);

    setActiveOpponentKey(name);
    setIsWaitingOpponent(false);
    setIsBattleActive(true);
    setShowOpponentPicker(false);
    setShowStartBattleMenu(false);
    setLastClearedOpponents([]);
    setOppTurnsElapsed(0);
    setOppEnergy(0);

    // State Machine:
    // Turn 1 lead spawn (wasWaiting) starts at 0s Ready and initializes Clock Anchor t_0 = 0.00s.
    // Subsequent True Tactical Swap (!wasWaiting && species changed && prior slot not fainted) starts at Midpoint(lastOldFrameMs, firstNewFrameMs) + 45s.
    if (wasWaiting) {
      setBattleClockAnchorMs(nowFrameMs);
      setBattleTimelineEvents([]);
      setOppSwapEndTimeMs(0);
      setOppPokeballCount(3);
      setOppFaintedSlots([false, false, false]);
      setUserSlotHpPct([100, 100, 100]);
      setOppSlotHpPct([100, 100, 100]);
      setIsAttackIncomingPrompt(false);
      setLastOppSwitchWasFaint(false);
      setOppSwitchValidityLatched(true);
      setProvisionalOppPrevState(null);
      setLastConfirmedOppFrameTimeMs(nowFrameMs);
    } else if (targetBase !== prevBase) {
      const prevOppMon = scannedOpponents[activeOpponentSlotIndex] || activeOpponentKey;
      const isFaintSwitch = !!oppFaintedSlots[activeOpponentSlotIndex];
      const relT = getRelativeBattleSeconds();
      const midpointStartMs = getMidpointSwapStartTimeMs(lastConfirmedOppFrameTimeMs, nowFrameMs);
      const userAliveCount = Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length);
      const oppAliveCount = Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length);

      setProvisionalOppPrevState({
        prevOppName: prevOppMon,
        prevSlotIdx: activeOpponentSlotIndex,
        prevSwapEndTimeMs: oppSwapEndTimeMs,
        prevLastOppSwitchWasFaint: lastOppSwitchWasFaint
      });
      setOppSwitchValidityLatched(!markProvisionalFrame1);

      if (!isFaintSwitch) {
        const nextEndMs = midpointStartMs + 45000;
        const nextOppRemSec = Math.max(0, Math.ceil((nextEndMs - nowFrameMs) / 1000));
        setOppSwapEndTimeMs(nextEndMs);
        setLastOppSwitchWasFaint(false);
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'SWAP',
            actor: 'opp',
            t: relT,
            pokemonIn: name,
            pokemonOut: prevOppMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: activeTacticalRec?.phaseBadge || 'OPP_SWAP',
            recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
            playerSwapRemainingSec,
            oppSwapRemainingSec: nextOppRemSec,
            userAliveCount,
            oppAliveCount,
            lastPlayerSwitchWasFaint,
            lastOppSwitchWasFaint: false,
            candidateScores: activeTacticalRec?.candidateScores || null,
            validityLatched: !markProvisionalFrame1
          }
        ]);
      } else {
        setLastOppSwitchWasFaint(true);
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'FAINT',
            actor: 'opp',
            t: relT,
            pokemonFainted: prevOppMon,
            pokemonIn: name,
            pokemonOut: prevOppMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: 'OPP_FAINT_ENTRY',
            recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount,
            oppAliveCount,
            lastPlayerSwitchWasFaint,
            lastOppSwitchWasFaint: true,
            candidateScores: activeTacticalRec?.candidateScores || null,
            validityLatched: !markProvisionalFrame1
          }
        ]);
      }
      setLastConfirmedOppFrameTimeMs(nowFrameMs);
    } else {
      setOppSwitchValidityLatched(true);
      setLastConfirmedOppFrameTimeMs(nowFrameMs);
    }
    setIsOppTurnOne(false);

    setScannedOpponents((prev) => {
      const existingIdx = prev.findIndex((n) => getBaseSpeciesKey(n) === targetBase);
      let resolvedSlot = 0;
      let nextList = prev;
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = name;
        resolvedSlot = existingIdx;
        nextList = updated;
      } else if (prev.length < 3) {
        const appended = [...prev, name];
        resolvedSlot = appended.length - 1;
        nextList = appended;
      } else {
        const replaced = [...prev];
        const targetSlot = Math.max(0, Math.min(activeOpponentSlotIndex, 2));
        replaced[targetSlot] = name;
        resolvedSlot = targetSlot;
        nextList = replaced;
      }
      setActiveOpponentSlotIndex(resolvedSlot);
      setOppFaintedSlots((prevFainted) => {
        if (!prevFainted[resolvedSlot]) return prevFainted;
        const nextFainted = [...prevFainted];
        nextFainted[resolvedSlot] = false;
        setOppPokeballCount(Math.max(1, 3 - nextFainted.filter(Boolean).length));
        return nextFainted;
      });
      return nextList;
    });
  };

  // Latch or Revert a 1st-Frame Provisional Opponent Swap (Frame 2 OCR validation)
  const handleLatchOrRevertProvisionalOppSwap = (confirmLatch: boolean) => {
    if (confirmLatch) {
      setOppSwitchValidityLatched(true);
      setProvisionalOppPrevState(null);
      setBattleTimelineEvents((prevEv) => {
        if (prevEv.length === 0) return prevEv;
        const updated = [...prevEv];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          validityLatched: true
        };
        return updated;
      });
      setStartBattleToast('✓ Frame 2 OCR Confirmed: Swap Validity Latched');
      setTimeout(() => setStartBattleToast(null), 1600);
    } else if (provisionalOppPrevState) {
      setActiveOpponentKey(provisionalOppPrevState.prevOppName);
      setActiveOpponentSlotIndex(provisionalOppPrevState.prevSlotIdx);
      setOppSwapEndTimeMs(provisionalOppPrevState.prevSwapEndTimeMs);
      setLastOppSwitchWasFaint(provisionalOppPrevState.prevLastOppSwitchWasFaint);
      setOppSwitchValidityLatched(true);
      setProvisionalOppPrevState(null);
      setBattleTimelineEvents((prevEv) => prevEv.slice(0, -1));
      setStartBattleToast('↩ Frame 2 OCR Reverted 1-Frame Glitch (Timer Restored)');
      setTimeout(() => setStartBattleToast(null), 1800);
    }
  };

  // Player Lead/Roster Switch with Resurrection Guard & Recommendation Adherence Tracking
  const handleSelectUserSlot = (slotIdx: number) => {
    const nowFrameMs = Date.now();
    if (playerFaintedSlots[slotIdx]) {
      setPlayerFaintedSlots((prev) => {
        const next = [...prev];
        next[slotIdx] = false;
        setPlayerPokeballCount(Math.max(1, 3 - next.filter(Boolean).length));
        return next;
      });
    }
    if (slotIdx === activeUserSlotIndex && !isPostFaintPromptActive) return;
    const isPrevFainted = isPostFaintPromptActive || !!playerFaintedSlots[activeUserSlotIndex];
    const prevUserMon = activePreset?.pokemon[activeUserSlotIndex]?.name || '';
    const nextUserMon = activePreset?.pokemon[slotIdx]?.name || '';
    const recSlot = activeTacticalRec?.recommendedSwapSlotIndex;
    const followedRec =
      recSlot !== null && recSlot !== undefined
        ? recSlot === slotIdx
        : activeTacticalRec?.actionLabel?.toUpperCase().includes('SWAP') ||
          activeTacticalRec?.actionLabel?.toUpperCase().includes('SEND IN')
        ? true
        : false;
    const userAliveCount = Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length);
    const oppAliveCount = Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length);

    if (!isWaitingOpponent) {
      const relT = getRelativeBattleSeconds();
      if (!isPrevFainted) {
        const midpointStartMs = getMidpointSwapStartTimeMs(lastConfirmedPlayerFrameTimeMs, nowFrameMs);
        const nextEndMs = midpointStartMs + 45000;
        const nextPlayerRemSec = Math.max(0, Math.ceil((nextEndMs - nowFrameMs) / 1000));
        setPlayerSwapEndTimeMs(nextEndMs);
        setLastPlayerSwitchWasFaint(false);
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'SWAP',
            actor: 'user',
            t: relT,
            pokemonIn: nextUserMon,
            pokemonOut: prevUserMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
            recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
            playerSwapRemainingSec: nextPlayerRemSec,
            oppSwapRemainingSec,
            userAliveCount,
            oppAliveCount,
            lastPlayerSwitchWasFaint: false,
            lastOppSwitchWasFaint,
            candidateScores: activeTacticalRec?.candidateScores || null,
            followedRecommendation: followedRec,
            validityLatched: true
          }
        ]);
      } else {
        setLastPlayerSwitchWasFaint(true);
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'FAINT',
            actor: 'user',
            t: relT,
            pokemonFainted: prevUserMon,
            pokemonIn: nextUserMon,
            pokemonOut: prevUserMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: isPostFaintPromptActive ? 'POST_FAINT_SWAP' : activeTacticalRec?.phaseBadge || 'POST_FAINT_SWAP',
            recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount,
            oppAliveCount,
            lastPlayerSwitchWasFaint: true,
            lastOppSwitchWasFaint,
            candidateScores: activeTacticalRec?.candidateScores || null,
            followedRecommendation: followedRec,
            validityLatched: true
          }
        ]);
      }
    }
    setLastConfirmedPlayerFrameTimeMs(nowFrameMs);
    setPlayerSwitchValidityLatched(true);
    setIsPostFaintPromptActive(false);
    setIsPlayerTurnOne(false);
    setPlayerSlotEverOnField((prev) => {
      if (prev[slotIdx]) return prev;
      const next = [...prev];
      next[slotIdx] = true;
      return next;
    });
    setActiveUserSlotIndex(slotIdx);
  };

  const handleSimulatePlayerSwap = () => {
    const nowFrameMs = Date.now();
    const liveNext = [1, 2].map((offset) => (activeUserSlotIndex + offset) % 3).find((idx) => !playerFaintedSlots[idx]);
    const nextSlot = liveNext !== undefined ? liveNext : (activeUserSlotIndex + 1) % 3;
    const prevUserMon = activePreset?.pokemon[activeUserSlotIndex]?.name || 'Lead';
    const nextUserMon = activePreset?.pokemon[nextSlot]?.name || 'Swap';
    const midpointStartMs = getMidpointSwapStartTimeMs(lastConfirmedPlayerFrameTimeMs, nowFrameMs);
    const nextEndMs = midpointStartMs + 45000;
    const followedRec = activeTacticalRec?.recommendedSwapSlotIndex === nextSlot;

    setPlayerFaintedSlots((prev) => {
      if (!prev[nextSlot] && !prev[activeUserSlotIndex]) return prev;
      const next = [...prev];
      next[nextSlot] = false;
      next[activeUserSlotIndex] = false;
      setPlayerPokeballCount(Math.max(1, 3 - next.filter(Boolean).length));
      return next;
    });
    if (!isWaitingOpponent) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'SWAP',
          actor: 'user',
          t: relT,
          pokemonIn: nextUserMon,
          pokemonOut: prevUserMon,
          userShieldsRemaining: userShields,
          oppShieldsRemaining: oppShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
          recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
          playerSwapRemainingSec: 45,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
          lastPlayerSwitchWasFaint: false,
          lastOppSwitchWasFaint,
          candidateScores: activeTacticalRec?.candidateScores || null,
          followedRecommendation: followedRec,
          validityLatched: true
        }
      ]);
    }
    setPlayerSwapEndTimeMs(nextEndMs);
    setLastConfirmedPlayerFrameTimeMs(nowFrameMs);
    setLastPlayerSwitchWasFaint(false);
    setIsPostFaintPromptActive(false);
    setIsPlayerTurnOne(false);
    setActiveUserSlotIndex(nextSlot);
    setStartBattleToast(`Player Tactical Swap -> ${nextUserMon} (Midpoint 45s timer)`);
    setTimeout(() => setStartBattleToast(null), 1800);
  };

  const handleSimulateOpponentSwap = (provisionalFrame1Only: boolean = false) => {
    const nowFrameMs = Date.now();
    const midpointStartMs = getMidpointSwapStartTimeMs(lastConfirmedOppFrameTimeMs, nowFrameMs);
    const nextEndMs = midpointStartMs + 45000;
    if (scannedOpponents.length > 1) {
      const len = scannedOpponents.length;
      const liveNext = [1, 2]
        .map((offset) => (activeOpponentSlotIndex + offset) % len)
        .find((idx) => !oppFaintedSlots[idx]);
      const nextSlot = liveNext !== undefined ? liveNext : (activeOpponentSlotIndex + 1) % len;
      const prevOppMon = scannedOpponents[activeOpponentSlotIndex] || activeOpponentKey;
      const nextOppMon = scannedOpponents[nextSlot];
      setProvisionalOppPrevState({
        prevOppName: prevOppMon,
        prevSlotIdx: activeOpponentSlotIndex,
        prevSwapEndTimeMs: oppSwapEndTimeMs,
        prevLastOppSwitchWasFaint: lastOppSwitchWasFaint
      });
      setOppSwitchValidityLatched(!provisionalFrame1Only);
      setOppFaintedSlots((prev) => {
        if (!prev[nextSlot] && !prev[activeOpponentSlotIndex]) return prev;
        const next = [...prev];
        next[nextSlot] = false;
        next[activeOpponentSlotIndex] = false;
        setOppPokeballCount(Math.max(1, 3 - next.filter(Boolean).length));
        return next;
      });
      if (!isWaitingOpponent) {
        const relT = getRelativeBattleSeconds();
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'SWAP',
            actor: 'opp',
            t: relT,
            pokemonIn: nextOppMon,
            pokemonOut: prevOppMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: activeTacticalRec?.phaseBadge || 'OPP_SWAP',
            recommendedTargetPokemon: activeTacticalRec?.recommendedSwapPokemon || null,
            playerSwapRemainingSec,
            oppSwapRemainingSec: 45,
            userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
            oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
            lastPlayerSwitchWasFaint,
            lastOppSwitchWasFaint: false,
            candidateScores: activeTacticalRec?.candidateScores || null,
            validityLatched: !provisionalFrame1Only
          }
        ]);
      }
      setActiveOpponentSlotIndex(nextSlot);
      setActiveOpponentKey(nextOppMon);
    }
    setOppSwapEndTimeMs(nextEndMs);
    setLastConfirmedOppFrameTimeMs(nowFrameMs);
    setLastOppSwitchWasFaint(false);
    setIsOppTurnOne(false);
    setStartBattleToast(
      provisionalFrame1Only
        ? `Frame 1 Provisional Swap Detected ([1F] Midpoint Clock Started)`
        : `Opponent Tactical Swap (45s Midpoint Timer Reset)`
    );
    setTimeout(() => setStartBattleToast(null), 1800);
  };

  // Trigger "Switch in a new Pokémon?" Post-Faint Prompt so user can see the multi-factor replacement recommendation
  const handleSimulatePlayerFaint = () => {
    const faintedMon = activePreset?.pokemon[activeUserSlotIndex]?.name || 'Lead';
    const nextFainted = [...playerFaintedSlots];
    nextFainted[activeUserSlotIndex] = true;
    const nextUserHp = [...userSlotHpPct];
    nextUserHp[activeUserSlotIndex] = 0;
    setUserSlotHpPct(nextUserHp);
    setIsAttackIncomingPrompt(false);
    const aliveRemaining = [0, 1, 2].filter((idx) => !nextFainted[idx]);
    setPlayerFaintedSlots(nextFainted);
    setPlayerPokeballCount(Math.max(1, aliveRemaining.length));
    setLastPlayerSwitchWasFaint(true);

    if (aliveRemaining.length >= 2) {
      // Open "Switch in a new Pokémon?" prompt mode so the recommendation banner ranks the 2 remaining bench options!
      setIsPostFaintPromptActive(true);
      if (!isWaitingOpponent) {
        const relT = getRelativeBattleSeconds();
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'POST_FAINT_PROMPT',
            actor: 'user',
            t: relT,
            pokemonFainted: faintedMon,
            pokemonOut: faintedMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            decisionPhase: 'POST_FAINT_SWAP',
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount: aliveRemaining.length,
            oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
            lastPlayerSwitchWasFaint: true,
            lastOppSwitchWasFaint,
            userSlotHpPct: nextUserHp,
            oppSlotHpPct
          }
        ]);
      }
      setStartBattleToast(`"Switch in a new Pokémon?" Active — See SEND IN Recommendation!`);
      setTimeout(() => setStartBattleToast(null), 2400);
    } else {
      const lastIdx = aliveRemaining[0] ?? 0;
      const nextMon = activePreset?.pokemon[lastIdx]?.name || null;
      setIsPostFaintPromptActive(false);
      setActiveUserSlotIndex(lastIdx);
      if (!isWaitingOpponent) {
        const relT = getRelativeBattleSeconds();
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'FAINT',
            actor: 'user',
            t: relT,
            pokemonFainted: faintedMon,
            pokemonIn: nextMon,
            pokemonOut: faintedMon,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields,
            decisionPhase: 'END_GAME',
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount: 1,
            oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
            lastPlayerSwitchWasFaint: true,
            lastOppSwitchWasFaint,
            userSlotHpPct: nextUserHp,
            oppSlotHpPct
          }
        ]);
      }
      setStartBattleToast(`Player Faint -> Last Pokémon ${nextMon} Sent In (Timer Preserved)`);
      setTimeout(() => setStartBattleToast(null), 2000);
    }
  };

  const handleSimulateOpponentFaint = () => {
    const faintedOpp = scannedOpponents[activeOpponentSlotIndex] || activeOpponentKey;
    const nextFainted = [...oppFaintedSlots];
    nextFainted[activeOpponentSlotIndex] = true;
    const nextOppHp = [...oppSlotHpPct];
    nextOppHp[activeOpponentSlotIndex] = 0;
    setOppSlotHpPct(nextOppHp);
    setOppFaintedSlots(nextFainted);
    setOppPokeballCount(Math.max(1, 3 - nextFainted.filter(Boolean).length));
    setLastOppSwitchWasFaint(true);
    const nextLiveIdx = scannedOpponents.findIndex((_, idx) => idx !== activeOpponentSlotIndex && !nextFainted[idx]);
    const nextOpp = nextLiveIdx >= 0 ? scannedOpponents[nextLiveIdx] : null;
    if (nextLiveIdx >= 0) {
      setActiveOpponentSlotIndex(nextLiveIdx);
      setActiveOpponentKey(scannedOpponents[nextLiveIdx]);
    }
    if (!isWaitingOpponent) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'FAINT',
          actor: 'opp',
          t: relT,
          pokemonFainted: faintedOpp,
          pokemonIn: nextOpp,
          pokemonOut: faintedOpp,
          userShieldsRemaining: userShields,
          oppShieldsRemaining: oppShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: 'OPP_FAINT_ENTRY',
          playerSwapRemainingSec,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - nextFainted.filter(Boolean).length),
          lastPlayerSwitchWasFaint,
          lastOppSwitchWasFaint: true,
          userSlotHpPct,
          oppSlotHpPct: nextOppHp
        }
      ]);
    }
    // Faint Replacement: Do NOT reset swap clock (preserve existing timer)
    setStartBattleToast(`Opponent Faint Replacement (-1 Pokéball, Opp Swap Clock Preserved)`);
    setTimeout(() => setStartBattleToast(null), 2000);
  };

  const handleUsePlayerShield = () => {
    const nextShields = Math.max(0, userShields - 1);
    const shieldNum = userShields >= 2 ? 1 : 2;
    const activeMon = activePreset?.pokemon[activeUserSlotIndex]?.name || 'Lead';
    const recPlan = (activeTacticalRec?.shieldPlan || '').toUpperCase();
    const followedShieldPlan =
      recPlan.includes('0S') || recPlan.includes('DO NOT') || recPlan.includes('NEVER')
        ? false
        : recPlan.includes('1S') || recPlan.includes('2S') || recPlan.includes('SHIELD') || recPlan.includes('COMMIT')
        ? true
        : null;
    if (!isWaitingOpponent && userShields > 0) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'SHIELD',
          actor: 'user',
          t: relT,
          shieldNumber: shieldNum,
          activePokemon: activeMon,
          pokemonShielded: activeMon,
          userShieldsRemaining: nextShields,
          oppShieldsRemaining: oppShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
          playerSwapRemainingSec,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
          lastPlayerSwitchWasFaint,
          lastOppSwitchWasFaint,
          followedRecommendation: followedShieldPlan
        }
      ]);
    }
    setUserShields(nextShields);
    setStartBattleToast(`🛡️ Player Shield Used (${nextShields} left)`);
    setTimeout(() => setStartBattleToast(null), 1800);
  };

  const handleUseOpponentShield = () => {
    const nextShields = Math.max(0, oppShields - 1);
    const shieldNum = oppShields >= 2 ? 1 : 2;
    const activeOppMon = scannedOpponents[activeOpponentSlotIndex] || activeOpponentKey;
    if (!isWaitingOpponent && oppShields > 0) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'SHIELD',
          actor: 'opp',
          t: relT,
          shieldNumber: shieldNum,
          activePokemon: activeOppMon,
          pokemonShielded: activeOppMon,
          userShieldsRemaining: userShields,
          oppShieldsRemaining: nextShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
          playerSwapRemainingSec,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
          lastPlayerSwitchWasFaint,
          lastOppSwitchWasFaint
        }
      ]);
    }
    setOppShields(nextShields);
    setStartBattleToast(`🛡️ Opponent Shield Used (${nextShields} left)`);
    setTimeout(() => setStartBattleToast(null), 1800);
  };

  const handleResetTimersAndBalls = () => {
    const nowFrameMs = Date.now();
    setBattleClockAnchorMs(nowFrameMs);
    setBattleTimelineEvents([]);
    setPlayerSwapEndTimeMs(0);
    setOppSwapEndTimeMs(0);
    setPlayerPokeballCount(3);
    setOppPokeballCount(3);
    setUserShields(2);
    setOppShields(2);
    setPlayerFaintedSlots([false, false, false]);
    setOppFaintedSlots([false, false, false]);
    setUserSlotHpPct([100, 100, 100]);
    setOppSlotHpPct([100, 100, 100]);
    setIsAttackIncomingPrompt(false);
    setIsPlayerTurnOne(true);
    setIsOppTurnOne(true);
    setIsPostFaintPromptActive(false);
    setLastOppSwitchWasFaint(false);
    setLastPlayerSwitchWasFaint(false);
    setOppSwitchValidityLatched(true);
    setPlayerSwitchValidityLatched(true);
    setProvisionalOppPrevState(null);
    setLastConfirmedOppFrameTimeMs(nowFrameMs);
    setLastConfirmedPlayerFrameTimeMs(nowFrameMs);
    setStartBattleToast(`Match Reset (100% HP, 3 Balls, 2 Shields, t_0 = 0.00s)`);
    setTimeout(() => setStartBattleToast(null), 1800);
  };

  // Update active player slot's persistent HP%
  const handleUpdateUserActiveHp = (newHpPct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(newHpPct)));
    setUserSlotHpPct((prev) => {
      const next = [...prev];
      next[activeUserSlotIndex] = clamped;
      return next;
    });
    if (clamped <= 0 && !playerFaintedSlots[activeUserSlotIndex]) {
      handleSimulatePlayerFaint();
    }
  };

  // Update active opponent slot's persistent HP%
  const handleUpdateOppActiveHp = (newHpPct: number) => {
    const targetIdx = Math.max(0, Math.min(activeOpponentSlotIndex, 2));
    const clamped = Math.max(0, Math.min(100, Math.round(newHpPct)));
    setOppSlotHpPct((prev) => {
      const next = [...prev];
      next[targetIdx] = clamped;
      return next;
    });
    if (clamped <= 0 && !oppFaintedSlots[targetIdx]) {
      handleSimulateOpponentFaint();
    }
  };

  const handleSelectOpponent = (name: string) => {
    handleSwapActiveOpponent(name);
  };

  const handleSwapNextBenchOpponent = () => {
    if (scannedOpponents.length <= 1) return;
    const nextSlot = (activeOpponentSlotIndex + 1) % scannedOpponents.length;
    const nextActive = scannedOpponents[nextSlot];
    setActiveOpponentSlotIndex(nextSlot);
    setActiveOpponentKey(nextActive);
    setIsWaitingOpponent(false);
    setOppTurnsElapsed(0);
    setOppEnergy(0);
  };

  const activeOpponentLeague = selectedOpponentLeague === 'AUTO' ? (activePreset?.league || 'MASTER LEAGUE') : selectedOpponentLeague;
  const currentTopOpponents: TopOpponentInfo[] = PVPOKE_TOP_OPPONENTS[activeOpponentLeague] || PVPOKE_TOP_OPPONENTS['MASTER LEAGUE'] || [];

  // Active Pokémon stats scaled for the active League CP and user IVs (auto-defaulting to PvPoke IVs if blank)
  const safeActiveOppSlot = Math.max(0, Math.min(activeOpponentSlotIndex, Math.max(0, scannedOpponents.length - 1)));
  const activeOpponentName = (!isWaitingOpponent && scannedOpponents.length > 0)
    ? (scannedOpponents[safeActiveOppSlot] || scannedOpponents[0])
    : activeOpponentKey;
  const rawActiveOpponent = POKEMON_DATABASE[activeOpponentName] || POKEMON_DATABASE[activeOpponentKey] || POKEMON_DATABASE['Zacian (Crowned)'];
  const activeOpponent = useMemo(() => {
    return computeEffectiveStatsForLeague(rawActiveOpponent, activeOpponentLeague, undefined, undefined, isOpponentShadow);
  }, [rawActiveOpponent, activeOpponentLeague, isOpponentShadow, pvPokeSyncStatus]);

  // Precompute 9x9 Shield Matrix for Active Team vs Top 200 League Meta before launching/running Overlay
  const precomputed9x9State: PrecomputedTeam9x9State = useMemo(() => {
    if (siteView !== 'app') {
      return {
        teamSignature: 'deferred',
        league: activePreset?.league || 'GREAT LEAGUE',
        teamNames: ['Clodsire', 'Feraligatr', 'Mandibuzz'],
        opponentsMap: new Map(),
        metaDepth: 0,
        totalCellsComputed: 0,
        elapsedMs: 0,
        computedAt: 0
      };
    }
    const metaDepth = 12;
    return precomputeTeam9x9ShieldMatrixAgainstMeta(
      activePreset?.pokemon || [],
      activePreset?.league || 'GREAT LEAGUE',
      tierThresholds,
      metaDepth
    );
  }, [siteView, activeTab, activePreset, tierThresholds, lastSyncedAt]);

  const activeRealtime9x9Lookup = useMemo(() => {
    return getOverlayRealtime9x9Matchup(
      activeOpponentName,
      activePreset?.pokemon || [],
      isOpponentShadow,
      activePreset?.league || 'GREAT LEAGUE'
    );
  }, [activeOpponentName, activePreset, isOpponentShadow, precomputed9x9State]);

  // Compute opponent charged move damage bounds against active player Pokémon for Shield vs No-Shield callout
  const activeOppChargedMoveBounds = useMemo(() => {
    const mySlot = activePreset?.pokemon[activeUserSlotIndex] || activePreset?.pokemon[0];
    const myName = mySlot?.name || 'Palkia (Origin)';
    const myShad = myName.toLowerCase().includes('shadow');
    const rawMyStats = POKEMON_DATABASE[myName] || POKEMON_DATABASE['Palkia (Origin)'];
    const myEffStats = computeEffectiveStatsForLeague(
      rawMyStats,
      activePreset?.league || activeOpponentLeague,
      mySlot?.cp,
      mySlot?.ivs,
      myShad,
      mySlot?.isBestBuddy
    );
    const candidateMoves: Array<{ name: string; damagePct: number }> = (activeOpponent?.chargedMoves || []).map((cm) => {
      const dmg = calculateChargedDamage(activeOpponent, myEffStats, cm, isOpponentShadow, myShad);
      return { name: cm.name, damagePct: dmg.percentage };
    });
    if (candidateMoves.length === 0) {
      return {
        maxDmgPct: 55,
        minDmgPct: 30,
        maxMoveName: 'Charged Move',
        minMoveName: 'Bait Move',
        thirdDmgPct: 0,
        thirdMoveName: '',
        fourthDmgPct: 0,
        fourthMoveName: '',
        candidateMoves: [] as Array<{ name: string; damagePct: number }>
      };
    }
    // Primary Shield Callouts are strictly based on the top 2 charged attacks (moves 1 & 2)
    // Moves 3 & 4 are checked separately to append a KO warning if they can KO
    const topTwo = candidateMoves.slice(0, 2);
    const sortedTopTwoDesc = [...topTwo].sort((a, b) => b.damagePct - a.damagePct);
    const move3 = candidateMoves[2];
    const move4 = candidateMoves[3];
    return {
      maxDmgPct: sortedTopTwoDesc[0].damagePct,
      minDmgPct: sortedTopTwoDesc[sortedTopTwoDesc.length - 1].damagePct,
      maxMoveName: sortedTopTwoDesc[0].name,
      minMoveName: sortedTopTwoDesc[sortedTopTwoDesc.length - 1].name,
      thirdDmgPct: move3?.damagePct ?? 0,
      thirdMoveName: move3?.name ?? '',
      fourthDmgPct: move4?.damagePct ?? 0,
      fourthMoveName: move4?.name ?? '',
      candidateMoves
    };
  }, [activeOpponent, activePreset, activeUserSlotIndex, activeOpponentLeague, isOpponentShadow]);

  // Lead, Swap, Post-Faint, Persistent-HP & Shield Callout Tactical Recommendation (v5.00 Show 6 Known-Opponent-6 Aware)
  const activeTacticalRec: TacticalRecommendationResult | null = useMemo(() => {
    if (isWaitingOpponent || scannedOpponents.length === 0 || !activePreset?.pokemon?.length) {
      return null;
    }
    const rec = computeTacticalLeadAndSwapRecommendation({
      team: activePreset.pokemon,
      archetype: activePreset.archetype || 'ABC',
      activeUserIdx: activeUserSlotIndex,
      scannedOpponents,
      activeOppName: activeOpponentName,
      userShields,
      oppShields,
      userFaintedSlots: playerFaintedSlots,
      oppFaintedSlots,
      userSlotHpPct,
      oppSlotHpPct,
      activeOppSlotIdx: safeActiveOppSlot,
      playerSwapRemainingSec,
      oppSwapRemainingSec,
      lastOppSwitchWasFaint,
      isPostFaintPrompt: isPostFaintPromptActive,
      isAttackIncomingPrompt,
      maxOppMoveDmgPct: activeOppChargedMoveBounds.maxDmgPct,
      minOppMoveDmgPct: activeOppChargedMoveBounds.minDmgPct,
      maxOppMoveName: activeOppChargedMoveBounds.maxMoveName,
      minOppMoveName: activeOppChargedMoveBounds.minMoveName,
      thirdOppMoveDmgPct: activeOppChargedMoveBounds.thirdDmgPct,
      thirdOppMoveName: activeOppChargedMoveBounds.thirdMoveName,
      fourthOppMoveDmgPct: activeOppChargedMoveBounds.fourthDmgPct,
      fourthOppMoveName: activeOppChargedMoveBounds.fourthMoveName,
      league: activePreset.league,
      knownOpponent6: appCombatMode === 'show6' ? show6Opponent6 : undefined
    });
    return rec && rec.visible ? rec : null;
  }, [
    isWaitingOpponent,
    scannedOpponents,
    activePreset,
    activeUserSlotIndex,
    safeActiveOppSlot,
    playerFaintedSlots,
    oppFaintedSlots,
    userSlotHpPct,
    oppSlotHpPct,
    isAttackIncomingPrompt,
    activeOppChargedMoveBounds,
    battleTimelineEvents,
    activeOpponentName,
    isOpponentShadow,
    userShields,
    oppShields,
    playerSwapRemainingSec,
    oppSwapRemainingSec,
    lastOppSwitchWasFaint,
    isPostFaintPromptActive,
    appCombatMode,
    show6Opponent6
  ]);

  const show6LiveBacklinePrediction: Show6LiveBacklinePredictionResult | null = useMemo(() => {
    if (appCombatMode !== 'show6') return null;
    return predictShow6UnrevealedBackline(
      activePreset?.league || 'GREAT LEAGUE',
      show6Opponent6,
      isWaitingOpponent ? [] : scannedOpponents,
      activePreset?.pokemon || []
    );
  }, [appCombatMode, activePreset, show6Opponent6, isWaitingOpponent, scannedOpponents]);

  const [preBattleCardCollapsed, setPreBattleCardCollapsed] = useState<boolean>(false);
  const preBattleLeadAdviceCard: PreBattleLeadAdviceCard | null = useMemo(() => {
    if (!activePreset || !(isWaitingOpponent || scannedOpponents.length === 0)) return null;
    const pLogs = battleLogs.filter(
      (b) =>
        b.presetId === activePreset.id ||
        (!b.presetId &&
          Array.isArray(b.userPokemon) &&
          b.userPokemon.length >= 3 &&
          activePreset.pokemon.length >= 3 &&
          b.userPokemon
            .slice(0, 3)
            .every((nm, idx) => nm.toLowerCase() === activePreset.pokemon[idx].name.toLowerCase()))
    );
    let nextCue: string | null = null;
    const teamReminders: string[] = [];
    if (pLogs.length >= 2) {
      const pb = computeTeamStrategyPlaybook({
        teamSlots: activePreset.pokemon.slice(0, 3).map((m) => m.name),
        archetype: activePreset.archetype || 'ABC',
        safeSwapBr: activePreset.safeSwapBr ?? 500,
        entries: [...pLogs]
          .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0))
          .map((b, bIdx) => ({
            ...b,
            coachAudit:
              b.coachAudit && b.coachAudit.schemaVer >= COACH_AUDIT_SCHEMA_VER
                ? b.coachAudit
                : bIdx < 25
                ? resolveLogEntryCoachAudit(b, presets, null)
                : b.coachAudit || null
          }))
      });
      nextCue = pb?.nextSetCue || null;
      const condenseWebCoachText = (raw: string, maxLen: number = 155): string => {
        const comp = raw
          .trim()
          .replace(/\bShadow\s+/gi, 'Sh.')
          .replace(/\(\s*Shadow\s*\)/gi, '(Sh)')
          .replace(/\(\s*Galarian\s*\)/gi, '(G)')
          .replace(/\(\s*Alolan\s*\)/gi, '(A)')
          .replace(/\(\s*Hisuian\s*\)/gi, '(H)')
          .replace(/\(\s*Paldean\s*\)/gi, '(P)')
          .replace(/\s+in\s+last\s+2\s+sets/gi, ' recent')
          .replace(/\s+dropped\s+holding\s+unused\s+shields/gi, ' fainted w/ shields')
          .replace(/reserve\s+shields\s+for\s+/gi, 'save shields for ')
          .replace(/\s+—\s+Solid\s+Fav\/Neu\s*\(/gi, ' · Solid Fav/Neu (')
          .replace(/\s+—\s+main\s+climb\s+lever\s+is\s+/gi, '; fix ')
          .replace(/most\s+leaked\s+throwing\s+/gi, 'leaked ')
          .replace(/Toughest\s+Opponents:\s*/gi, 'Threats: ');
        if (comp.length <= maxLen) return comp;
        const cut = comp.slice(0, maxLen - 1);
        const sp = cut.lastIndexOf(' ');
        return sp >= maxLen / 2 ? cut.slice(0, sp).replace(/[,;:\-·]+$/, '') : cut;
      };
      if (pb) {
        if (pb.shieldRuleLine?.trim()) {
          const c = pb.shieldRuleLine.trim().replace(/^(?:🛡️|🛡)?\s*(Shield\s*Rule:\s*)?/i, '');
          if (c) teamReminders.push(`🛡️ Shield: ${condenseWebCoachText(c, 155)}`);
        }
        if (pb.leadPlanLine?.trim()) {
          const c = pb.leadPlanLine.trim().replace(/^(?:🧭)?\s*(Lead\s*Plan:\s*)?/i, '');
          if (c) teamReminders.push(`🧭 Plan: ${condenseWebCoachText(c, 155)}`);
        }
        if (pb.timingAndThreatsLine?.trim()) {
          const c = pb.timingAndThreatsLine.trim().replace(/^(?:⏱️|⏱)?\s*(Timing\s*&\s*Threats:\s*)?/i, '');
          if (c) teamReminders.push(`⏱️ Watch: ${condenseWebCoachText(c, 155)}`);
        }
      }
    }
    return computePreBattleLeadAdviceCard({
      preset: activePreset,
      activeUserSlotIdx: activeUserSlotIndex,
      seasonBattleLogs: battleLogs,
      matchedPresetLogs: pLogs,
      nextSetCue: nextCue,
      teamReminders: teamReminders.slice(0, 3)
    });
  }, [activePreset, activeUserSlotIndex, battleLogs, presets, isWaitingOpponent, scannedOpponents.length]);

  // Resolve an Opponent Charged Attack (either Shielded 1S or Unshielded Tank with conservative move inference)
  const handleResolveOppChargedAttack = (useShield: boolean, simulatedMoveIdx: number = 0) => {
    const activeMon = activePreset?.pokemon[activeUserSlotIndex]?.name || 'Lead';
    const activeOppMon = scannedOpponents[safeActiveOppSlot] || activeOpponentName;
    const hpBefore = userSlotHpPct[activeUserSlotIndex] ?? 100;
    const shouldShield = useShield && userShields > 0;
    const recActionUpper = (activeTacticalRec?.actionLabel || '').toUpperCase();
    const recWantedShield = recActionUpper.includes('SHIELD (1S)');
    const recWantedTank = recActionUpper.includes('NO SHIELD') || recActionUpper.includes('TANK');
    const followedShieldCall =
      recWantedShield ? shouldShield : recWantedTank ? !shouldShield : null;

    if (shouldShield) {
      const nextShields = Math.max(0, userShields - 1);
      setUserShields(nextShields);
      setIsAttackIncomingPrompt(false);
      // v3.50: Deduct cheapest charged move energy cost when opponent charged move is shielded
      const cheapestOppCost = Math.min(
        ...activeOpponent.chargedMoves.map((m) => resolveChargedMove(m.name, activeOpponent.types[0]).energyCost || m.energyCost || 40),
        45
      );
      const nextOppE = Math.max(0, (oppSlotEnergy[safeActiveOppSlot] ?? oppEnergy) - cheapestOppCost);
      setOppEnergy(nextOppE);
      setOppSlotEnergy((prev) => {
        const next = [...prev];
        next[safeActiveOppSlot] = nextOppE;
        return next;
      });
      setScanTurnOffsetMs(Date.now() % 500);
      if (!isWaitingOpponent) {
        const relT = getRelativeBattleSeconds();
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'CHARGED_ATTACK',
            actor: 'opp',
            t: relT,
            activePokemon: activeOppMon,
            pokemonShielded: activeMon,
            shieldNumber: userShields >= 2 ? 1 : 2,
            userShieldsRemaining: nextShields,
            oppShieldsRemaining: oppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: 'SHIELD_CALL',
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
            oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
            lastPlayerSwitchWasFaint,
            lastOppSwitchWasFaint,
            followedRecommendation: followedShieldCall,
            shielded: true,
            hpBeforePct: hpBefore,
            hpAfterPct: hpBefore,
            hpDeltaPct: 0,
            inferredMoveName: null,
            userSlotHpPct,
            oppSlotHpPct
          }
        ]);
      }
      setStartBattleToast(`🛡️ Shielded ${activeOppMon} (-${cheapestOppCost}E cheapest • ${nextOppE}E left)`);
      setTimeout(() => setStartBattleToast(null), 2000);
      return;
    }

    // Unshielded: apply damage from chosen opponent charged move
    const chosenMove =
      activeOppChargedMoveBounds.candidateMoves[simulatedMoveIdx] ||
      activeOppChargedMoveBounds.candidateMoves[0] || {
        name: activeOppChargedMoveBounds.maxMoveName,
        damagePct: activeOppChargedMoveBounds.maxDmgPct
      };
    const hpAfter = Math.max(0, hpBefore - chosenMove.damagePct);
    const actualDelta = hpBefore - hpAfter;
    const inferredMove = inferUnshieldedChargedMoveName(
      actualDelta,
      false,
      activeOppChargedMoveBounds.candidateMoves
    );
    // v3.50: Deduct exact move energy if identified by damage delta, or cheapest move energy if unknown
    const matchedMoveObj = activeOpponent.chargedMoves.find(
      (m) => inferredMove && m.name.toLowerCase() === inferredMove.toLowerCase()
    );
    const resolvedInferredCost = inferredMove ? resolveChargedMove(inferredMove, activeOpponent.types[0]).energyCost : undefined;
    const cheapestOppCost = Math.min(
      ...activeOpponent.chargedMoves.map((m) => resolveChargedMove(m.name, activeOpponent.types[0]).energyCost || m.energyCost || 40),
      45
    );
    const deductedEnergy = resolvedInferredCost || matchedMoveObj?.energyCost || cheapestOppCost;
    const nextOppE = Math.max(0, (oppSlotEnergy[safeActiveOppSlot] ?? oppEnergy) - deductedEnergy);
    setOppEnergy(nextOppE);
    setOppSlotEnergy((prev) => {
      const next = [...prev];
      next[safeActiveOppSlot] = nextOppE;
      return next;
    });
    setScanTurnOffsetMs(Date.now() % 500);
    const nextUserHp = [...userSlotHpPct];
    nextUserHp[activeUserSlotIndex] = hpAfter;
    setUserSlotHpPct(nextUserHp);
    setIsAttackIncomingPrompt(false);

    if (!isWaitingOpponent) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'CHARGED_ATTACK',
          actor: 'opp',
          t: relT,
          activePokemon: activeOppMon,
          userShieldsRemaining: userShields,
          oppShieldsRemaining: oppShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: 'SHIELD_CALL',
          playerSwapRemainingSec,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
          lastPlayerSwitchWasFaint,
          lastOppSwitchWasFaint,
          followedRecommendation: followedShieldCall,
          shielded: false,
          hpBeforePct: hpBefore,
          hpAfterPct: hpAfter,
          hpDeltaPct: actualDelta,
          inferredMoveName: inferredMove,
          userSlotHpPct: nextUserHp,
          oppSlotHpPct
        }
      ]);
    }

    if (hpAfter <= 0) {
      handleSimulatePlayerFaint();
    } else {
      const moveSuffix = inferredMove ? ` • ${inferredMove}` : '';
      setStartBattleToast(`⚡ Opp Charged Attack (-${actualDelta}% HP -> ${hpAfter}% HP${moveSuffix})`);
      setTimeout(() => setStartBattleToast(null), 2200);
    }
  };

  // Simulate or log Player throwing a Charged Attack
  const handleThrowMyChargedAttack = (moveIdx: number = 0, forceOppShield: boolean = false) => {
    const activeMon = activePreset?.pokemon[activeUserSlotIndex]?.name || 'Lead';
    const activeOppMon = scannedOpponents[safeActiveOppSlot] || activeOpponentName;
    const hpBefore = oppSlotHpPct[safeActiveOppSlot] ?? 100;
    const myRows = myMoveTimingInfo || [];
    const chosenRow = myRows[moveIdx] || myRows[0];
    const dmgPct = chosenRow?.oppDamages?.[safeActiveOppSlot]?.dmgPct ?? chosenRow?.dmgPct ?? 45;
    const oppUsesShield = forceOppShield && oppShields > 0;

    if (oppUsesShield) {
      const nextOppShields = Math.max(0, oppShields - 1);
      setOppShields(nextOppShields);
      if (!isWaitingOpponent) {
        const relT = getRelativeBattleSeconds();
        setBattleTimelineEvents((prevEv) => [
          ...prevEv,
          {
            type: 'CHARGED_ATTACK',
            actor: 'user',
            t: relT,
            activePokemon: activeMon,
            pokemonShielded: activeOppMon,
            shieldNumber: oppShields >= 2 ? 1 : 2,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: nextOppShields,
            recommendedAction: activeTacticalRec?.actionLabel || null,
            recommendedGoal: activeTacticalRec?.goalText || null,
            decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
            playerSwapRemainingSec,
            oppSwapRemainingSec,
            userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
            oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
            lastPlayerSwitchWasFaint,
            lastOppSwitchWasFaint,
            shielded: true,
            hpBeforePct: hpBefore,
            hpAfterPct: hpBefore,
            hpDeltaPct: 0,
            inferredMoveName: null,
            userSlotHpPct,
            oppSlotHpPct
          }
        ]);
      }
      setStartBattleToast(`⚡ ${activeMon} Charged Attack (Blocked by Opp Shield • ${nextOppShields}S left)`);
      setTimeout(() => setStartBattleToast(null), 2000);
      return;
    }

    const hpAfter = Math.max(0, hpBefore - dmgPct);
    const actualDelta = hpBefore - hpAfter;
    const myCandidateMoves = myRows.map((r) => ({
      name: r.name,
      damagePct: r.oppDamages?.[safeActiveOppSlot]?.dmgPct ?? r.dmgPct
    }));
    const inferredMove = inferUnshieldedChargedMoveName(actualDelta, false, myCandidateMoves);
    const nextOppHp = [...oppSlotHpPct];
    nextOppHp[safeActiveOppSlot] = hpAfter;
    setOppSlotHpPct(nextOppHp);

    if (!isWaitingOpponent) {
      const relT = getRelativeBattleSeconds();
      setBattleTimelineEvents((prevEv) => [
        ...prevEv,
        {
          type: 'CHARGED_ATTACK',
          actor: 'user',
          t: relT,
          activePokemon: activeMon,
          userShieldsRemaining: userShields,
          oppShieldsRemaining: oppShields,
          recommendedAction: activeTacticalRec?.actionLabel || null,
          recommendedGoal: activeTacticalRec?.goalText || null,
          decisionPhase: activeTacticalRec?.phaseBadge || 'MID_GAME',
          playerSwapRemainingSec,
          oppSwapRemainingSec,
          userAliveCount: Math.max(1, 3 - playerFaintedSlots.filter(Boolean).length),
          oppAliveCount: Math.max(1, 3 - oppFaintedSlots.filter(Boolean).length),
          lastPlayerSwitchWasFaint,
          lastOppSwitchWasFaint,
          shielded: false,
          hpBeforePct: hpBefore,
          hpAfterPct: hpAfter,
          hpDeltaPct: actualDelta,
          inferredMoveName: inferredMove,
          userSlotHpPct,
          oppSlotHpPct: nextOppHp
        }
      ]);
    }

    if (hpAfter <= 0) {
      handleSimulateOpponentFaint();
    } else {
      const moveSuffix = inferredMove ? ` • ${inferredMove}` : '';
      setStartBattleToast(`⚡ ${activeMon} Charged Attack (-${actualDelta}% Opp HP -> ${hpAfter}% HP${moveSuffix})`);
      setTimeout(() => setStartBattleToast(null), 2200);
    }
  };

  // Auto-calculated Lead Matchup (Slot 0 1st-seen opponent vs Your Lead p1)
  const currentLeadMatchup: 'FAVORABLE' | 'NEUTRAL' | 'NEGATIVE' = useMemo(() => {
    if (manualLeadMatchupOverride) return manualLeadMatchupOverride;
    if (isWaitingOpponent || scannedOpponents.length === 0) return lastClearedLeadMatchup || 'NEUTRAL';
    const firstSeenOpp = scannedOpponents[0];
    const m = calculateShieldMatrix(
      firstSeenOpp,
      activePreset.pokemon,
      safeActiveOppSlot === 0 && isOpponentShadow,
      activePreset.league
    );
    const tokens = (m.p1 || 'W,N,L').split(',');
    const oneShield = (tokens[1] || tokens[0] || 'N').trim().toUpperCase();
    if (oneShield === 'SW' || oneShield === 'W') return 'FAVORABLE';
    if (oneShield === 'SL' || oneShield === 'L') return 'NEGATIVE';
    return 'NEUTRAL';
  }, [manualLeadMatchupOverride, isWaitingOpponent, scannedOpponents, activePreset, safeActiveOppSlot, isOpponentShadow, lastClearedLeadMatchup]);

  const handleCycleLeadMatchup = () => {
    const next =
      currentLeadMatchup === 'FAVORABLE'
        ? 'NEUTRAL'
        : currentLeadMatchup === 'NEUTRAL'
        ? 'NEGATIVE'
        : 'FAVORABLE';
    setManualLeadMatchupOverride(next);
  };

  const handleLogBattleFromOverlay = (result: 'WIN' | 'LOSS') => {
    const now = Date.now();
    const oppsToLog = (!isWaitingOpponent && scannedOpponents.length > 0)
      ? [...scannedOpponents]
      : [...lastClearedOpponents];
    const eventsToLog = (!isWaitingOpponent && battleTimelineEvents.length > 0)
      ? [...battleTimelineEvents]
      : [...lastClearedTimelineEvents];
    const durationSec = (!isWaitingOpponent && battleClockAnchorMs > 0)
      ? getRelativeBattleSeconds()
      : lastClearedBattleDurationSec;
    const userFaintsCount = Math.max(
      playerFaintedSlots.filter(Boolean).length,
      eventsToLog.filter((e) => e.type === 'FAINT' && e.actor === 'user').length
    );
    const oppFaintsCount = Math.max(
      oppFaintedSlots.filter(Boolean).length,
      eventsToLog.filter((e) => e.type === 'FAINT' && e.actor === 'opp').length
    );
    const userMons = activePreset.pokemon.map((p) => p.name);
    const qualityMeta = calculateBattleQuality(
      userMons,
      oppsToLog,
      activePreset.league,
      undefined,
      undefined,
      result,
      eventsToLog.length > 0 ? eventsToLog : undefined,
      oppsToLog.length > 0
        ? {
            totalDurationSec: durationSec,
            userFaints: userFaintsCount,
            oppFaints: oppFaintsCount,
            userShieldsRemaining: userShields,
            oppShieldsRemaining: oppShields
          }
        : undefined
    );
    const evalEvents = eventsToLog.filter(
      (e) => e.followedRecommendation === true || e.followedRecommendation === false
    );
    const recsIssued = evalEvents.length;
    const recsFollowed = evalEvents.filter((e) => e.followedRecommendation === true).length;
    const adherencePct = recsIssued > 0 ? Math.round((recsFollowed * 100) / recsIssued) : null;

    const { firstSwapActor, switchAdvantage } = deriveFirstSwapAndSwitchAdvantageWeb(
      eventsToLog,
      currentLeadMatchup,
      result,
      oppsToLog.length
    );
    const finalUserHpSnapshot = userSlotHpPct.map((hp, idx) =>
      playerFaintedSlots[idx] ? 0 : Math.max(0, Math.min(100, Math.round(hp)))
    );
    const finalOppHpSnapshot = oppSlotHpPct.map((hp, idx) =>
      oppFaintedSlots[idx] ? 0 : Math.max(0, Math.min(100, Math.round(hp)))
    );
    const battleId = `log-${now}-${Math.random().toString(36).slice(2, 7)}`;

    const newEntry: WebBattleLogEntry = {
      id: battleId,
      timestampMs: now,
      league: activePreset.league,
      presetId: activePreset.id,
      userTeamName: activePreset.name,
      userPokemon: userMons,
      opponents: oppsToLog,
      result,
      leadMatchup: currentLeadMatchup,
      userElo: currentUserElo,
      bmfScore: qualityMeta ? qualityMeta.pPre : null,
      execWae: qualityMeta ? qualityMeta.execWae : null,
      badges: qualityMeta ? [qualityMeta.badgeLabel] : [],
      flags: qualityMeta ? qualityMeta.contextualFlags : [],
      quality: qualityMeta,
      timelineEvents: [],
      battleDurationSec: durationSec,
      userFaints: userFaintsCount,
      oppFaints: oppFaintsCount,
      userShieldsRemaining: userShields,
      oppShieldsRemaining: oppShields,
      finalUserHpPct: finalUserHpSnapshot,
      finalOppHpPct: finalOppHpSnapshot,
      firstSwapActor,
      switchAdvantage,
      adherenceRatePct: adherencePct,
      recommendationsIssuedCount: recsIssued,
      recommendationsFollowedCount: recsFollowed,
      deviceId,
      updatedAt: now
    };
    saveBattleLogsToStorage([newEntry, ...battleLogs]);
    if (eventsToLog.length > 0) {
      saveAiTrainingLogsToStorage([
        {
          battleId,
          timestampMs: now,
          league: activePreset.league,
          userTeamName: activePreset.name,
          userPokemon: userMons,
          opponents: oppsToLog,
          leadMatchup: currentLeadMatchup,
          result,
          battleDurationSec: durationSec,
          adherenceRatePct: adherencePct,
          recommendationsIssuedCount: recsIssued,
          recommendationsFollowedCount: recsFollowed,
          timelineEvents: eventsToLog
        },
        ...aiTrainingLogs
      ]);
    }
    setLastClearedOpponents([]);
    setLastClearedTimelineEvents([]);
    setLastClearedBattleDurationSec(undefined);
    setLastClearedLeadMatchup('NEUTRAL');
    if (!disableBattleToasts) {
      setStartBattleToast(result === 'WIN' ? '🏆 Win Logged!' : '💀 Loss Logged!');
      setTimeout(() => setStartBattleToast(null), 1100);
    }
    handleSkipLoggingStoppedBattle();
  };

  const buildAiTrainingDatasetJsonl = (entries: WebBattleLogEntry[] = battleLogs) => {
    const aiMap = new Map<string, WebAiTrainingLogRecord>();
    aiTrainingLogs.forEach((rec) => aiMap.set(rec.battleId, rec));
    return entries
      .map((b) => {
        const aiRec = aiMap.get(b.id);
        const sourceEvents =
          aiRec && aiRec.timelineEvents.length > 0
            ? aiRec.timelineEvents
            : b.timelineEvents || [];
        const events = sourceEvents.map((ev) => ({
          t: ev.t,
          actor: ev.actor,
          type: ev.type,
          pokemonIn: ev.pokemonIn || null,
          pokemonOut: ev.pokemonOut || null,
          pokemonFainted: ev.pokemonFainted || null,
          shieldNumber: ev.shieldNumber ?? null,
          userShieldsRemaining: ev.userShieldsRemaining,
          oppShieldsRemaining: ev.oppShieldsRemaining,
          decisionPhase: ev.decisionPhase || null,
          recommendedAction: ev.recommendedAction || null,
          recommendedGoal: ev.recommendedGoal || null,
          recommendedTargetPokemon: ev.recommendedTargetPokemon || null,
          playerSwapRemainingSec: ev.playerSwapRemainingSec ?? null,
          oppSwapRemainingSec: ev.oppSwapRemainingSec ?? null,
          userAliveCount: ev.userAliveCount ?? null,
          oppAliveCount: ev.oppAliveCount ?? null,
          lastPlayerSwitchWasFaint: ev.lastPlayerSwitchWasFaint ?? null,
          lastOppSwitchWasFaint: ev.lastOppSwitchWasFaint ?? null,
          candidateScores: ev.candidateScores || null,
          followedRecommendation: ev.followedRecommendation ?? null,
          validityLatched: ev.validityLatched ?? true,
          shielded: ev.shielded ?? null,
          hpBeforePct: ev.hpBeforePct ?? null,
          hpAfterPct: ev.hpAfterPct ?? null,
          hpDeltaPct: ev.hpDeltaPct ?? null,
          inferredMoveName: ev.inferredMoveName ?? null,
          userSlotHpPct: ev.userSlotHpPct ?? null,
          oppSlotHpPct: ev.oppSlotHpPct ?? null
        }));
        return JSON.stringify({
          schemaVersion: '3.50-ai-decision-tree',
          battleId: b.id,
          timestampMs: b.timestampMs,
          league: b.league,
          userTeamName: b.userTeamName,
          userTeam: b.userPokemon,
          opponentsRevealed: b.opponents,
          leadMatchup: b.leadMatchup,
          outcome: b.result,
          bmfScore: b.bmfScore ?? null,
          execWae: b.execWae ?? null,
          battleDurationSec: b.battleDurationSec ?? aiRec?.battleDurationSec ?? null,
          userFaints: b.userFaints ?? null,
          oppFaints: b.oppFaints ?? null,
          userShieldsRemaining: b.userShieldsRemaining ?? null,
          oppShieldsRemaining: b.oppShieldsRemaining ?? null,
          finalUserHpPct: b.finalUserHpPct ?? null,
          finalOppHpPct: b.finalOppHpPct ?? null,
          firstSwapActor: b.firstSwapActor ?? null,
          switchAdvantage: b.switchAdvantage ?? null,
          recommendationsIssuedCount: b.recommendationsIssuedCount ?? aiRec?.recommendationsIssuedCount ?? 0,
          recommendationsFollowedCount: b.recommendationsFollowedCount ?? aiRec?.recommendationsFollowedCount ?? 0,
          adherenceRatePct: b.adherenceRatePct ?? aiRec?.adherenceRatePct ?? null,
          aiLogRetentionStatus: aiRec ? 'ACTIVE_7D' : 'PURGED_OVER_7D',
          decisionNodes: events
        });
      })
      .join('\n');
  };

  const activeUserSlot = activePreset?.pokemon[activeUserSlotIndex] || activePreset?.pokemon[0];
  const userLeadName = activeUserSlot?.name || 'Palkia (Origin)';
  const isUserShadow = userLeadName.toLowerCase().includes('shadow');
  const rawUserActivePokemon = POKEMON_DATABASE[userLeadName] || POKEMON_DATABASE['Palkia (Origin)'] || POKEMON_DATABASE['Dialga (Origin)'];
  const userActivePokemon = useMemo(() => {
    return computeEffectiveStatsForLeague(
      rawUserActivePokemon,
      activePreset?.league || activeOpponentLeague,
      activeUserSlot?.cp,
      activeUserSlot?.ivs,
      isUserShadow,
      activeUserSlot?.isBestBuddy
    );
  }, [rawUserActivePokemon, activePreset?.league, activeOpponentLeague, activeUserSlot?.cp, activeUserSlot?.ivs, activeUserSlot?.isBestBuddy, isUserShadow, pvPokeSyncStatus]);

  const availableForms = useMemo(() => {
    return getAvailableFormsForPokemon(activeOpponent.name);
  }, [activeOpponent.name]);

  const handleCycleForm = () => {
    if (availableForms.length <= 1) return;
    const idx = availableForms.indexOf(activeOpponent.name);
    const nextForm = availableForms[(idx + 1) % availableForms.length];
    handleSelectOpponent(nextForm);
  };

  // Calculations (respecting live PvPoke GameMaster FAST_MOVE_STATS and custom fast move turns if edited)
  const FAST_MOVE_TURN_LOOKUP: Record<string, number> = {
    'dragon breath': 1,
    'sand attack': 1,
    'quick attack': 2,
    'lock-on': 1,
    'lock on': 1,
    'scratch': 1,
    'bite': 1,
    'tackle': 1,
    'water gun': 1,
    'lick': 1,
    'fury cutter': 1,
    'bug bite': 1,
    'psywave': 1,
    'psycho cut': 2,
    'mud shot': 2,
    'shadow claw': 2,
    'counter': 2,
    'powder snow': 2,
    'wing attack': 2,
    'peck': 2,
    'poison sting': 2,
    'thunder shock': 2,
    'metal claw': 2,
    'fire fang': 2,
    'dragon tail': 3,
    'waterfall': 3,
    'fire spin': 3,
    'snarl': 3,
    'charm': 3,
    'double kick': 3,
    'gust': 4,
    'confusion': 4,
    'volt switch': 4,
    'incinerate': 5
  };

  const userFastMoveName = activeUserSlot?.fastMove || userActivePokemon?.defaultFastMove?.name || 'Fast Move';
  const resolvedUserFastMove = resolveFastMove(userActivePokemon, userFastMoveName);
  const resolvedOppFastMove = resolveFastMove(activeOpponent);
  const userFastTurns = resolvedUserFastMove?.turns || FAST_MOVE_TURN_LOOKUP[userFastMoveName.toLowerCase().trim()] || userActivePokemon?.defaultFastMove?.turns || 2;
  const oppFastTurns = resolvedOppFastMove?.turns || activeOpponent?.defaultFastMove?.turns || 2;
  const turnAlignInfo = calculateTurnAlignment(userFastTurns, oppFastTurns);

  const oppFastInfo = useMemo(() => {
    return calculateFastDamage(
      activeOpponent,
      userActivePokemon,
      undefined,
      isOpponentShadow,
      isUserShadow
    );
  }, [activeOpponent, userActivePokemon, isOpponentShadow, isUserShadow]);

  const userFastInfo = useMemo(() => {
    return calculateFastDamage(
      userActivePokemon,
      activeOpponent,
      userFastMoveName,
      isUserShadow,
      isOpponentShadow
    );
  }, [userActivePokemon, activeOpponent, userFastMoveName, isUserShadow, isOpponentShadow]);

  const activeWebTimingCoachHint: string | null = useMemo(() => {
    if (
      isWaitingOpponent ||
      scannedOpponents.length === 0 ||
      !userActivePokemon?.name ||
      !activeOpponent?.name ||
      userFastTurns === oppFastTurns ||
      userFastTurns <= 0 ||
      oppFastTurns <= 0
    ) {
      return null;
    }
    const curU = userActivePokemon.name.toLowerCase().trim();
    const curO = activeOpponent.name.toLowerCase().trim();
    const recent25 = [...battleLogs]
      .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0))
      .slice(0, 25);
    let monLeaked = 0;
    let turnLeaked = 0;
    for (const b of recent25) {
      const ths = b.coachAudit?.moveTiming?.throws || [];
      for (const th of ths) {
        if ((th.avoidableTurnsLeaked || 0) <= 0) continue;
        const uT = th.userFastTurns || 0;
        const oT = th.oppFastTurns || 0;
        if (uT <= 0 || oT <= 0 || uT === oT) continue;
        if (uT === userFastTurns && oT === oppFastTurns) {
          turnLeaked += th.avoidableTurnsLeaked;
        }
        const uS = (th.userSpecies || '').toLowerCase().trim();
        const oS = (th.oppSpecies || '').toLowerCase().trim();
        if (uS && oS && uS === curU && oS === curO) {
          monLeaked += th.avoidableTurnsLeaked;
        }
      }
    }
    const leaked = monLeaked >= 1 ? monLeaked : turnLeaked >= 2 ? turnLeaked : 0;
    if (leaked <= 0) return null;
    const optTaps = getOptimalThrowTapSequence(userFastTurns, oppFastTurns, 0, 2);
    if (optTaps.length === 0) return null;
    return `⏱️ Timing Coach (${userFastTurns}T vs ${oppFastTurns}T): Throw #${optTaps.join('/#')} (-${leaked}T leaked)`;
  }, [
    isWaitingOpponent,
    scannedOpponents.length,
    userActivePokemon,
    activeOpponent,
    userFastTurns,
    oppFastTurns,
    battleLogs
  ]);

  const myCustomChargedMoves = useMemo(() => {
    return [
      activeUserSlot?.chargedMove1 || userActivePokemon.chargedMoves[0]?.name || 'Move 1',
      activeUserSlot?.chargedMove2 || userActivePokemon.chargedMoves[1]?.name || 'Move 2'
    ];
  }, [activeUserSlot, userActivePokemon]);

  const oppMoveTimingInfo = useMemo(() => {
    return calculateOpponentMoveTimingRows(
      activeOpponent,
      userLeadName,
      activePreset.pokemon.map(p => p.name),
      isOpponentShadow,
      userFastTurns,
      userFastMoveName,
      myCustomChargedMoves,
      oppCountMode,
      activePreset?.league || activeOpponentLeague,
      activePreset.pokemon,
      enable4ChargedMoves
    );
  }, [activeOpponent, userLeadName, activePreset, isOpponentShadow, userFastTurns, userFastMoveName, myCustomChargedMoves, oppCountMode, activeOpponentLeague, enable4ChargedMoves]);

  const oppReadyTaps = useMemo(() => {
    return oppMoveTimingInfo.rows.map(r => r.myTapAtReady);
  }, [oppMoveTimingInfo]);

  const myMoveTimingInfo = useMemo(() => {
    return calculateMyMoveTimingRows(
      userLeadName,
      activeOpponent,
      myCustomChargedMoves,
      oppReadyTaps,
      isOpponentShadow,
      userFastTurns,
      userFastMoveName,
      scannedOpponents,
      oppMoveTimingInfo.maxHorizonTurns,
      activePreset?.league || activeOpponentLeague,
      activeUserSlot,
      enable4ChargedMoves
    );
  }, [userLeadName, activeOpponent, myCustomChargedMoves, oppReadyTaps, isOpponentShadow, userFastTurns, userFastMoveName, scannedOpponents, oppMoveTimingInfo.maxHorizonTurns, activePreset?.league, activeOpponentLeague, activeUserSlot, enable4ChargedMoves]);

  const abbrPoke3 = (name: string, isShad: boolean = false) => {
    const clean = name
      .replace(/^Shadow\s+/i, '')
      .replace(/^Kanto\s+/i, '')
      .replace(/^Alolan\s+/i, '')
      .split(' ')[0]
      .slice(0, 3);
    const prefix = isShad || /^Shadow\s+/i.test(name) ? 'S-' : '';
    return prefix + clean;
  };

  const abbrMoveName = (name: string) => {
    return abbrMove5(name);
  };

  // Damage Calculations (Opponent -> Player & Player -> Opponent with Shadow modifiers & custom moves)
  const oppDamageData = useMemo(() => {
    const oppFastGain = resolveFastMove(activeOpponent)?.energyGain || activeOpponent.defaultFastMove.energyGain || 8;
    return activeOpponent.chargedMoves.map(move => {
      const calc = calculateChargedDamage(activeOpponent, userActivePokemon, move, isOpponentShadow, isUserShadow);
      const tapsNeeded = Math.max(0, Math.ceil((move.energyCost - oppEnergy) / oppFastGain));
      return {
        move,
        ...calc,
        tapsNeeded,
        isReady: oppEnergy >= move.energyCost
      };
    });
  }, [activeOpponent, userActivePokemon, oppEnergy, isOpponentShadow, isUserShadow]);

  const myDamageData = useMemo(() => {
    const customMoveNames = [
      activeUserSlot?.chargedMove1 || userActivePokemon.chargedMoves[0]?.name || 'Move 1',
      activeUserSlot?.chargedMove2 || userActivePokemon.chargedMoves[1]?.name || 'Move 2'
    ];
    const CUSTOM_MOVE_STATS: Record<string, { type: string; power: number }> = {
      'Twister': { type: 'dragon', power: 50 },
      'Brave Bird': { type: 'flying', power: 130 },
      'Feather Dance': { type: 'flying', power: 35 },
      'Weather Ball': { type: 'fire', power: 55 },
      'Scorching Sands': { type: 'ground', power: 80 },
      'Sky Attack': { type: 'flying', power: 75 },
      'Drill Run': { type: 'ground', power: 80 },
      'Crunch': { type: 'dark', power: 70 },
      'Earthquake': { type: 'ground', power: 110 },
      'Iron Head': { type: 'steel', power: 70 },
      'Play Rough': { type: 'fairy', power: 90 },
      'Shadow Sneak': { type: 'ghost', power: 50 },
      'Roar of Time': { type: 'dragon', power: 150 },
      'Aeroblast': { type: 'flying', power: 170 },
      'Surf': { type: 'water', power: 65 },
      'Origin Pulse': { type: 'water', power: 130 }
    };
    return customMoveNames.map((mName, idx) => {
      const existingMove = userActivePokemon.chargedMoves.find(m => m.name.toLowerCase() === mName.toLowerCase()) ||
        userActivePokemon.chargedMoves[idx];
      const override = CUSTOM_MOVE_STATS[mName];
      const resolved = resolveChargedMove(mName, userActivePokemon.types[0] || 'normal');
      const moveObj = {
        name: mName,
        code: resolved.code || mName.slice(0, 2).toUpperCase(),
        type: override?.type || resolved.type || existingMove?.type || userActivePokemon.types[0] || 'normal',
        power: override?.power || resolved.power || existingMove?.power || 80,
        energyCost: resolved.energyCost || existingMove?.energyCost || 50
      };
      const calc = calculateChargedDamage(userActivePokemon, activeOpponent, moveObj, isUserShadow, isOpponentShadow);
      return {
        move: moveObj,
        ...calc
      };
    });
  }, [userActivePokemon, activeOpponent, isUserShadow, isOpponentShadow, activeUserSlot]);

  // Fast move click handler in simulator
  const handleFastAttack = () => {
    const newTurns = userTurnsElapsed + 1;
    setUserTurnsElapsed(newTurns);
    const uFastGain = resolveFastMove(userActivePokemon, activeUserSlot?.fastMove)?.energyGain || userActivePokemon.defaultFastMove.energyGain || 8;
    const oFastGain = resolveFastMove(activeOpponent)?.energyGain || activeOpponent.defaultFastMove.energyGain || 8;
    setUserEnergy(prev => Math.min(100, prev + uFastGain));

    // Opponent also attacks
    setOppTurnsElapsed(prev => prev + 1);
    setOppEnergy(prev => Math.min(100, prev + oFastGain));
  };

  const applyLeagueTop3TemplateToForm = (league: LeagueType) => {
    const top3 = getLeagueTop3Template(league);
    setP1Name(top3[0].name);
    setP1Cp(top3[0].cp);
    setP1Ivs('');
    setP1Fast(top3[0].fastMove);
    setP1C1(top3[0].chargedMove1);
    setP1C2(top3[0].chargedMove2);
    setP1PlusLevel(top3[0].plusMoveLevel ?? 4);
    setP1BestBuddy(false);
    setP1BuiltId(undefined);
    setP1MegaForm(top3[0].megaFormName || undefined);

    setP2Name(top3[1].name);
    setP2Cp(top3[1].cp);
    setP2Ivs('');
    setP2Fast(top3[1].fastMove);
    setP2C1(top3[1].chargedMove1);
    setP2C2(top3[1].chargedMove2);
    setP2PlusLevel(top3[1].plusMoveLevel ?? 4);
    setP2BestBuddy(false);
    setP2BuiltId(undefined);
    setP2MegaForm(top3[1].megaFormName || undefined);

    setP3Name(top3[2].name);
    setP3Cp(top3[2].cp);
    setP3Ivs('');
    setP3Fast(top3[2].fastMove);
    setP3C1(top3[2].chargedMove1);
    setP3C2(top3[2].chargedMove2);
    setP3PlusLevel(top3[2].plusMoveLevel ?? 4);
    setP3BestBuddy(false);
    setP3BuiltId(undefined);
    setP3MegaForm(top3[2].megaFormName || undefined);
  };

  const applyBuiltSpecimenToModalSlot = (slotIdx: 1 | 2 | 3, entry: BuiltPokemonEntry) => {
    const display = entry.isShadow ? `Shadow ${entry.speciesName}` : entry.speciesName;
    if (slotIdx === 1) {
      setP1Name(display);
      setP1Cp(entry.cp);
      setP1Ivs(entry.ivs);
      setP1Fast(entry.fastMove);
      setP1C1(entry.chargedMove1);
      setP1C2(entry.chargedMove2);
      setP1PlusLevel(entry.plusMoveLevel ?? 4);
      setP1BestBuddy(Boolean(entry.isBestBuddy));
      setP1BuiltId(entry.id);
      if (p1MegaForm && !getAvailableMegaFormsForSpecies(display).some((m) => m.toLowerCase() === p1MegaForm.toLowerCase())) {
        setP1MegaForm(undefined);
      }
    } else if (slotIdx === 2) {
      setP2Name(display);
      setP2Cp(entry.cp);
      setP2Ivs(entry.ivs);
      setP2Fast(entry.fastMove);
      setP2C1(entry.chargedMove1);
      setP2C2(entry.chargedMove2);
      setP2PlusLevel(entry.plusMoveLevel ?? 4);
      setP2BestBuddy(Boolean(entry.isBestBuddy));
      setP2BuiltId(entry.id);
      if (p2MegaForm && !getAvailableMegaFormsForSpecies(display).some((m) => m.toLowerCase() === p2MegaForm.toLowerCase())) {
        setP2MegaForm(undefined);
      }
    } else {
      setP3Name(display);
      setP3Cp(entry.cp);
      setP3Ivs(entry.ivs);
      setP3Fast(entry.fastMove);
      setP3C1(entry.chargedMove1);
      setP3C2(entry.chargedMove2);
      setP3PlusLevel(entry.plusMoveLevel ?? 4);
      setP3BestBuddy(Boolean(entry.isBestBuddy));
      setP3BuiltId(entry.id);
      if (p3MegaForm && !getAvailableMegaFormsForSpecies(display).some((m) => m.toLowerCase() === p3MegaForm.toLowerCase())) {
        setP3MegaForm(undefined);
      }
    }
  };

  const handleSaveModalSlotToBuilt = (slotIdx: 1 | 2 | 3) => {
    const members = buildModalMembersArray();
    const target = members[slotIdx - 1];
    if (!target || !target.name.trim()) return;
    const entry = teamMemberToBuiltPokemon(target, newPresetLeague);
    if (!entry) return;
    upsertBuiltPokemonEntry(entry, `modal-s${slotIdx}`);
    if (slotIdx === 1) {
      setP1Ivs(entry.ivs);
      setP1Cp(entry.cp);
      setP1BuiltId(entry.id);
    } else if (slotIdx === 2) {
      setP2Ivs(entry.ivs);
      setP2Cp(entry.cp);
      setP2BuiltId(entry.id);
    } else {
      setP3Ivs(entry.ivs);
      setP3Cp(entry.cp);
      setP3BuiltId(entry.id);
    }
  };

  const handleAutoFillSlotMoves = (
    slotIdx: 1 | 2 | 3,
    rawName: string,
    league: LeagueType,
    customIvs?: string
  ) => {
    const isBb = slotIdx === 1 ? p1BestBuddy : slotIdx === 2 ? p2BestBuddy : p3BestBuddy;
    const rec = getRecommendedMovesForPokemon(rawName, league, customIvs, isBb);
    if (!rec) return;
    if (slotIdx === 1) {
      if (!p1Fast.trim()) setP1Fast(rec.fastMove);
      if (!p1C1.trim()) setP1C1(rec.chargedMove1);
      if (!p1C2.trim()) setP1C2(rec.chargedMove2);
      if (!p1Cp || p1Cp <= 0) setP1Cp(rec.cp);
    } else if (slotIdx === 2) {
      if (!p2Fast.trim()) setP2Fast(rec.fastMove);
      if (!p2C1.trim()) setP2C1(rec.chargedMove1);
      if (!p2C2.trim()) setP2C2(rec.chargedMove2);
      if (!p2Cp || p2Cp <= 0) setP2Cp(rec.cp);
    } else {
      if (!p3Fast.trim()) setP3Fast(rec.fastMove);
      if (!p3C1.trim()) setP3C1(rec.chargedMove1);
      if (!p3C2.trim()) setP3C2(rec.chargedMove2);
      if (!p3Cp || p3Cp <= 0) setP3Cp(rec.cp);
    }
  };

  const handleSelectAutocompletePokemon = (slotIdx: 1 | 2 | 3, opt: PokemonAutocompleteOption) => {
    const builtMatches = findMatchingBuiltPokemon(builtPokemonRoster, opt.name, newPresetLeague);
    if (builtMatches.length === 1) {
      applyBuiltSpecimenToModalSlot(slotIdx, builtMatches[0]);
      setActiveAutocompleteSlot(null);
      setAutocompleteHighlightIdx(0);
      return;
    }

    const customIvs = slotIdx === 1 ? p1Ivs : slotIdx === 2 ? p2Ivs : p3Ivs;
    const isBb = slotIdx === 1 ? p1BestBuddy : slotIdx === 2 ? p2BestBuddy : p3BestBuddy;
    const rec = getRecommendedMovesForPokemon(opt.name, newPresetLeague, customIvs, isBb);
    const fast = rec?.fastMove || opt.fastMove;
    const c1 = rec?.chargedMove1 || opt.chargedMove1;
    const c2 = rec?.chargedMove2 || opt.chargedMove2;
    const cp = rec?.cp || opt.cp;

    if (slotIdx === 1) {
      setP1Name(opt.name);
      setP1Fast(fast);
      setP1C1(c1);
      setP1C2(c2);
      setP1Cp(cp);
      setP1BuiltId(undefined);
      if (p1MegaForm && !getAvailableMegaFormsForSpecies(opt.name).some((m) => m.toLowerCase() === p1MegaForm.toLowerCase())) {
        setP1MegaForm(undefined);
      }
    } else if (slotIdx === 2) {
      setP2Name(opt.name);
      setP2Fast(fast);
      setP2C1(c1);
      setP2C2(c2);
      setP2Cp(cp);
      setP2BuiltId(undefined);
      if (p2MegaForm && !getAvailableMegaFormsForSpecies(opt.name).some((m) => m.toLowerCase() === p2MegaForm.toLowerCase())) {
        setP2MegaForm(undefined);
      }
    } else {
      setP3Name(opt.name);
      setP3Fast(fast);
      setP3C1(c1);
      setP3C2(c2);
      setP3Cp(cp);
      setP3BuiltId(undefined);
      if (p3MegaForm && !getAvailableMegaFormsForSpecies(opt.name).some((m) => m.toLowerCase() === p3MegaForm.toLowerCase())) {
        setP3MegaForm(undefined);
      }
    }
    setActiveAutocompleteSlot(null);
    setAutocompleteHighlightIdx(0);
  };

  const slot1Suggestions = useMemo(
    () => (activeAutocompleteSlot === 1 ? getPokemonAutocompleteSuggestions(p1Name, newPresetLeague, 18) : []),
    [activeAutocompleteSlot, p1Name, newPresetLeague]
  );
  const slot2Suggestions = useMemo(
    () => (activeAutocompleteSlot === 2 ? getPokemonAutocompleteSuggestions(p2Name, newPresetLeague, 18) : []),
    [activeAutocompleteSlot, p2Name, newPresetLeague]
  );
  const slot3Suggestions = useMemo(
    () => (activeAutocompleteSlot === 3 ? getPokemonAutocompleteSuggestions(p3Name, newPresetLeague, 18) : []),
    [activeAutocompleteSlot, p3Name, newPresetLeague]
  );

  const [modalRoleRecommendations, setModalRoleRecommendations] = useState<TeamRoleRecommendationsResult | null>(null);
  const [isSuggestingUpgrades, setIsSuggestingUpgrades] = useState<boolean>(false);
  const [modalMovesetRecommendations, setModalMovesetRecommendations] = useState<TeamMovesetOptimizationResult | null>(null);
  const [isSimulatingMovesets, setIsSimulatingMovesets] = useState<boolean>(false);

  const openCreatePresetModal = () => {
    const defaultLeague: LeagueType =
      appCombatMode === 'show6'
        ? isBattleFrontierLeague(activePreset?.league)
          ? activePreset.league
          : 'Battle Frontier (Spectral)'
        : activePreset?.league && !isBattleFrontierLeague(activePreset.league)
        ? activePreset.league
        : 'GREAT LEAGUE';
    setEditingPresetId(null);
    setNewPresetName('');
    setNewPresetLeague(defaultLeague);
    setNewPresetExtraLeagues([]);
    setManualArchetypeOverride(undefined);
    setNewPresetCustomCoachingAdvice('');
    setModalAutoDetectSummary(null);
    setModalRoleRecommendations(null);
    setModalMovesetRecommendations(null);
    applyLeagueTop3TemplateToForm(defaultLeague);
    setIsNewPresetOpen(true);
  };

  const openEditPresetModal = (preset: TeamPreset) => {
    setEditingPresetId(preset.id);
    setNewPresetName(preset.name);
    setNewPresetLeague(preset.league);
    setNewPresetExtraLeagues(
      getEffectiveAssignedLeagues(preset).filter((lg) => lg.toLowerCase() !== preset.league.toLowerCase())
    );
    setManualArchetypeOverride(preset.isArchetypeManual ? preset.archetype : undefined);
    setNewPresetCustomCoachingAdvice(preset.customCoachingAdvice || '');
    setModalAutoDetectSummary(null);
    setModalRoleRecommendations(null);
    setModalMovesetRecommendations(null);
    const s1 = preset.pokemon[0];
    const s2 = preset.pokemon[1];
    const s3 = preset.pokemon[2];
    if (s1) {
      setP1Name(s1.name);
      setP1Cp(s1.cp);
      setP1Ivs(s1.ivs || '');
      setP1Fast(s1.fastMove);
      setP1C1(s1.chargedMove1);
      setP1C2(s1.chargedMove2);
      setP1PlusLevel(s1.plusMoveLevel ?? 4);
      setP1BestBuddy(Boolean(s1.isBestBuddy));
      setP1BuiltId(s1.builtPokemonId);
      setP1MegaForm(s1.megaFormName || undefined);
    }
    if (s2) {
      setP2Name(s2.name);
      setP2Cp(s2.cp);
      setP2Ivs(s2.ivs || '');
      setP2Fast(s2.fastMove);
      setP2C1(s2.chargedMove1);
      setP2C2(s2.chargedMove2);
      setP2PlusLevel(s2.plusMoveLevel ?? 4);
      setP2BestBuddy(Boolean(s2.isBestBuddy));
      setP2BuiltId(s2.builtPokemonId);
      setP2MegaForm(s2.megaFormName || undefined);
    }
    if (s3) {
      setP3Name(s3.name);
      setP3Cp(s3.cp);
      setP3Ivs(s3.ivs || '');
      setP3Fast(s3.fastMove);
      setP3C1(s3.chargedMove1);
      setP3C2(s3.chargedMove2);
      setP3PlusLevel(s3.plusMoveLevel ?? 4);
      setP3BestBuddy(Boolean(s3.isBestBuddy));
      setP3BuiltId(s3.builtPokemonId);
      setP3MegaForm(s3.megaFormName || undefined);
    }
    setModalCloneTargetLeague(preset.league);
    setIsNewPresetOpen(true);
  };

  const buildModalMembersArray = (): TeamMember[] => {
    const top3 = getLeagueTop3Template(newPresetLeague);
    const resolveSlot = (
      id: string,
      rawName: string,
      rawCp: number,
      rawFast: string,
      rawC1: string,
      rawC2: string,
      rawIvs: string,
      plusMoveLevel: number,
      isBestBuddy: boolean,
      builtPokemonId: string | undefined,
      megaFormName: string | undefined,
      fallback: TeamMember
    ): TeamMember => {
      const finalName = rawName.trim() || fallback.name;
      const cleanIvs = rawIvs.trim() || undefined;
      const rec = getRecommendedMovesForPokemon(finalName, newPresetLeague, cleanIvs, isBestBuddy);
      const validMega =
        megaFormName && megaFormName.trim()
          ? getAvailableMegaFormsForSpecies(finalName).find(
              (m) => m.toLowerCase() === megaFormName.trim().toLowerCase()
            )
          : undefined;
      return {
        id,
        name: finalName,
        cp: rawCp > 0 ? rawCp : rec?.cp || fallback.cp,
        fastMove: rawFast.trim() || rec?.fastMove || fallback.fastMove,
        chargedMove1: rawC1.trim() || rec?.chargedMove1 || fallback.chargedMove1,
        chargedMove2: rawC2.trim() || rec?.chargedMove2 || fallback.chargedMove2,
        ivs: cleanIvs,
        plusMoveLevel: Math.max(0, Math.min(4, plusMoveLevel ?? 4)),
        isBestBuddy: isBestBuddy || undefined,
        builtPokemonId,
        megaFormName: validMega || undefined
      };
    };
    return [
      resolveSlot('p1', p1Name, p1Cp, p1Fast, p1C1, p1C2, p1Ivs, p1PlusLevel, p1BestBuddy, p1BuiltId, p1MegaForm, top3[0]),
      resolveSlot('p2', p2Name, p2Cp, p2Fast, p2C1, p2C2, p2Ivs, p2PlusLevel, p2BestBuddy, p2BuiltId, p2MegaForm, top3[1]),
      resolveSlot('p3', p3Name, p3Cp, p3Fast, p3C1, p3C2, p3Ivs, p3PlusLevel, p3BestBuddy, p3BuiltId, p3MegaForm, top3[2])
    ];
  };

  const applyOrderedMembersToModalForm = (ordered: TeamMember[]) => {
    const [m1, m2, m3] = ordered;
    if (m1) {
      setP1Name(m1.name);
      setP1Cp(m1.cp);
      setP1Ivs(m1.ivs || '');
      setP1Fast(m1.fastMove);
      setP1C1(m1.chargedMove1);
      setP1C2(m1.chargedMove2);
      setP1PlusLevel(m1.plusMoveLevel ?? 4);
      setP1BestBuddy(Boolean(m1.isBestBuddy));
      setP1BuiltId(m1.builtPokemonId);
      setP1MegaForm(m1.megaFormName || undefined);
    }
    if (m2) {
      setP2Name(m2.name);
      setP2Cp(m2.cp);
      setP2Ivs(m2.ivs || '');
      setP2Fast(m2.fastMove);
      setP2C1(m2.chargedMove1);
      setP2C2(m2.chargedMove2);
      setP2PlusLevel(m2.plusMoveLevel ?? 4);
      setP2BestBuddy(Boolean(m2.isBestBuddy));
      setP2BuiltId(m2.builtPokemonId);
      setP2MegaForm(m2.megaFormName || undefined);
    }
    if (m3) {
      setP3Name(m3.name);
      setP3Cp(m3.cp);
      setP3Ivs(m3.ivs || '');
      setP3Fast(m3.fastMove);
      setP3C1(m3.chargedMove1);
      setP3C2(m3.chargedMove2);
      setP3PlusLevel(m3.plusMoveLevel ?? 4);
      setP3BestBuddy(Boolean(m3.isBestBuddy));
      setP3BuiltId(m3.builtPokemonId);
      setP3MegaForm(m3.megaFormName || undefined);
    }
  };

  const modalLiveEvaluation = useMemo(() => {
    const members = buildModalMembersArray().map((m) =>
      resolveEffectiveMemberForLeague(m, newPresetLeague)
    );
    if (siteView !== 'app' || !isNewPresetOpen) {
      return {
        orderedPokemon: members,
        archetype: (manualArchetypeOverride || 'ABC') as TeamArchetype,
        sharedWeaknesses: [],
        leadAggBr: 525,
        machineAggBr: 600,
        safeSwapBr: 520,
        closerSwapBr: 520,
        closerBr: 525,
        seasonMatchCount: 0,
        wHistPct: 0,
        wMetaPct: 100,
        slotMetrics: [],
        topMetaTargetsTotal: 50,
        topMetaWinsCount: 35,
        keyMetaTargetsBeaten: [],
        keyThreats: [],
        coreBreakers: [],
        altMovesetSlots: [],
        synergySummary: 'Open Team Editor to evaluate live role & meta metrics.',
        reasonSummary: 'Open Team Editor to evaluate live role & meta metrics.'
      };
    }
    return evaluateOrAutoOrderTeam(
      members,
      newPresetLeague,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false,
      manualArchetypeOverride
    );
  }, [
    siteView,
    isNewPresetOpen,
    p1Name, p1Cp, p1Ivs, p1Fast, p1C1, p1C2, p1PlusLevel, p1BestBuddy, p1MegaForm,
    p2Name, p2Cp, p2Ivs, p2Fast, p2C1, p2C2, p2PlusLevel, p2BestBuddy, p2MegaForm,
    p3Name, p3Cp, p3Ivs, p3Fast, p3C1, p3C2, p3PlusLevel, p3BestBuddy, p3MegaForm,
    newPresetLeague,
    manualArchetypeOverride,
    battleLogs,
    activeSeasonBounds.startMs,
    activeSeasonBounds.endMs
  ]);

  const handleAutoDetectAndOrderModal = () => {
    const members = buildModalMembersArray();
    const effectiveMembers = members.map((m) =>
      resolveEffectiveMemberForLeague(m, newPresetLeague)
    );
    const res = evaluateOrAutoOrderTeam(
      effectiveMembers,
      newPresetLeague,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      true,
      manualArchetypeOverride
    );
    const canonicalPool = [...members];
    const canonicalOrdered: TeamMember[] = [];
    for (const ord of res.orderedPokemon) {
      const ordBase = stripMegaOrPrimalToBaseName(ord.name).toLowerCase();
      const idx = canonicalPool.findIndex((cand) => {
        if (cand.id && ord.id && cand.id === ord.id) return true;
        if (stripMegaOrPrimalToBaseName(cand.name).toLowerCase() === ordBase) return true;
        return Boolean(cand.megaFormName) && stripMegaOrPrimalToBaseName(cand.megaFormName).toLowerCase() === ordBase;
      });
      if (idx >= 0) {
        canonicalOrdered.push(canonicalPool.splice(idx, 1)[0]);
      } else if (canonicalPool.length > 0) {
        canonicalOrdered.push(canonicalPool.shift()!);
      }
    }
    const finalCanonical = canonicalOrdered.length === members.length ? canonicalOrdered : members;
    applyOrderedMembersToModalForm(finalCanonical);
    if (editingPresetId) {
      setPresets((prev) =>
        prev.map((p) => {
          if (p.id !== editingPresetId) return p;
          return {
            ...p,
            league: newPresetLeague,
            pokemon: finalCanonical,
            archetype: res.archetype,
            isArchetypeManual: !!manualArchetypeOverride,
            leadAggBr: res.leadAggBr,
            machineAggBr: res.machineAggBr,
            safeSwapBr: res.safeSwapBr,
            closerSwapBr: res.closerSwapBr,
            sharedWeaknesses: res.sharedWeaknesses,
            topMetaTargetsTotal: res.topMetaTargetsTotal,
            topMetaWinsCount: res.topMetaWinsCount,
            keyMetaTargetsBeaten: res.keyMetaTargetsBeaten,
            keyThreats: res.keyThreats,
            coreBreakers: res.coreBreakers,
            altMovesetSlots: res.altMovesetSlots,
            synergySummary: res.synergySummary,
            updatedAt: Date.now()
          };
        })
      );
    }
    const s1 = res.orderedPokemon[0];
    const s2 = res.orderedPokemon[1];
    const s3 = res.orderedPokemon[2];
    if (res.archetype === 'ABB') {
      const sharedStr = res.sharedWeaknesses.length > 0 ? res.sharedWeaknesses.join(', ').toUpperCase() : 'shared meta';
      setModalAutoDetectSummary(
        `⚡ Auto-Detected ABB Lineup (Shared ${sharedStr} weakness covered by ${s1.name}) • Summary & Key Wins/Threats/Core Breakers Updated → #1 Lead (A): ${s1.name} (Lead BR ${res.leadAggBr}) • #2 Bait Swap (B1): ${s2.name} (Swap BR ${res.safeSwapBr}) • #3 Sweeper (B2): ${s3.name} (Closer BR ${res.closerSwapBr})`
      );
    } else if (res.archetype === 'DUO') {
      setModalAutoDetectSummary(
        `⚡ Auto-Detected Duo-Core (Yin & Yang Reciprocal Core: ${s1.name} + ${s3.name} cover each other's weaknesses; Slot 1 & 3 can swap to adapt to meta) → #1 Core 1 Lead: ${s1.name} (Lead BR ${res.leadAggBr}) • #2 Pivot Safe Swap: ${s2.name} (Swap BR ${res.safeSwapBr}) • #3 Core 2 Co-Core: ${s3.name} (Closer BR ${res.closerSwapBr})`
      );
    } else {
      setModalAutoDetectSummary(
        `⚡ Auto-Detected ABC Balanced Core • Summary & Key Wins/Threats/Core Breakers Updated → #1 Lead: ${s1.name} (Lead BR ${res.leadAggBr}) • #2 Safe Swap: ${s2.name} (Swap BR ${res.safeSwapBr}) • #3 Closer: ${s3.name} (Closer BR ${res.closerSwapBr})`
      );
    }
  };

  const handleSwapModalSlots = (slotA: 1 | 2 | 3, slotB: 1 | 2 | 3) => {
    const members = buildModalMembersArray();
    const idxA = slotA - 1;
    const idxB = slotB - 1;
    const next = [...members];
    const temp = next[idxA];
    next[idxA] = { ...next[idxB], id: `p${slotA}` };
    next[idxB] = { ...temp, id: `p${slotB}` };
    applyOrderedMembersToModalForm(next);
    setModalAutoDetectSummary(`⇄ Swapped Slot ${slotA} (${next[idxA].name}) and Slot ${slotB} (${next[idxB].name})`);
  };

  const handleSuggestRoleUpgradesModal = () => {
    setIsSuggestingUpgrades(true);
    setTimeout(() => {
      try {
        const members = buildModalMembersArray().map((m) =>
          resolveEffectiveMemberForLeague(m, newPresetLeague)
        );
        const res = recommendTop3UpgradesPerRole(
          members,
          newPresetLeague,
          battleLogs,
          activeSeasonBounds.startMs,
          activeSeasonBounds.endMs,
          manualArchetypeOverride
        );
        setModalRoleRecommendations(res);
        setModalAutoDetectSummary(
          `✨ Top-200 Role Upgrades Ready (${res.candidatesEvaluated} meta candidates simulated for ${newPresetLeague}) — Tap any of the Top 5 green chips below Slot 1, Slot 2, or Slot 3 to apply!`
        );
      } finally {
        setIsSuggestingUpgrades(false);
      }
    }, 10);
  };

  const handleApplyRoleUpgradeChip = (slotIdx: 1 | 2 | 3, sug: RoleUpgradeSuggestion) => {
    const members = buildModalMembersArray();
    const next = [...members];
    next[slotIdx - 1] = { ...sug.candidate, id: `p${slotIdx}` };
    applyOrderedMembersToModalForm(next);
    const updatedRecs = recommendTop3UpgradesPerRole(
      next.map((m) => resolveEffectiveMemberForLeague(m, newPresetLeague)),
      newPresetLeague,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      manualArchetypeOverride
    );
    setModalRoleRecommendations(updatedRecs);
    const machSign = sug.deltaMachBr >= 0 ? `+${sug.deltaMachBr}` : `${sug.deltaMachBr}`;
    const roleSign = sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : `${sug.deltaRoleBr}`;
    setModalAutoDetectSummary(
      `✅ Replaced Slot ${slotIdx} (${sug.roleLabel}) with ${sug.candidate.name} (${roleSign} Role BR • ${machSign} Team Core BR)`
    );
  };

  const handleOptimizeTeamMovesetsModal = () => {
    setIsSimulatingMovesets(true);
    setTimeout(() => {
      try {
        const members = buildModalMembersArray().map((m) =>
          resolveEffectiveMemberForLeague(m, newPresetLeague)
        );
        const res = recommendTop3AlternateMovesetsForTeam(
          members,
          newPresetLeague,
          battleLogs,
          activeSeasonBounds.startMs,
          activeSeasonBounds.endMs,
          manualArchetypeOverride
        );
        setModalMovesetRecommendations(res);
        const top1 = res.top3OverallMovesets[0];
        const topSummary = top1
          ? `Best move swap: ${top1.pokemonName} → ${top1.proposedFastMove} + ${top1.proposedChargedMove1}/${top1.proposedChargedMove2} (${top1.deltaMachineBr >= 0 ? `+${top1.deltaMachineBr}` : top1.deltaMachineBr} Team Core BR, ${top1.deltaRoleBr >= 0 ? `+${top1.deltaRoleBr}` : top1.deltaRoleBr} ${top1.roleLabel} BR)`
          : 'Current movesets are already optimal!';
        setModalAutoDetectSummary(
          `🎯 Simulated ${res.totalCombosSimulated} move combinations for your current team (75% default + 25% alt weighted 9x9 matrix) — ${topSummary}`
        );
      } finally {
        setIsSimulatingMovesets(false);
      }
    }, 10);
  };

  const handleApplyMovesetUpgradeChip = (sug: AlternateMovesetSuggestion) => {
    const members = buildModalMembersArray();
    const next = [...members];
    const idx = sug.slotIndex;
    if (next[idx]) {
      next[idx] = {
        ...next[idx],
        fastMove: sug.proposedFastMove,
        chargedMove1: sug.proposedChargedMove1,
        chargedMove2: sug.proposedChargedMove2
      };
    }
    applyOrderedMembersToModalForm(next);
    const updatedMoves = recommendTop3AlternateMovesetsForTeam(
      next.map((m) => resolveEffectiveMemberForLeague(m, newPresetLeague)),
      newPresetLeague,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      manualArchetypeOverride
    );
    setModalMovesetRecommendations(updatedMoves);
    const machSign = sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : `${sug.deltaMachineBr}`;
    const leadSign = sug.deltaLeadAggBr >= 0 ? `+${sug.deltaLeadAggBr}` : `${sug.deltaLeadAggBr}`;
    const roleSign = sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : `${sug.deltaRoleBr}`;
    setModalAutoDetectSummary(
      `✅ Applied Moveset to Slot ${sug.slotIndex + 1} (${sug.pokemonName}): ${sug.proposedFastMove} + ${sug.proposedChargedMove1}/${sug.proposedChargedMove2} (${roleSign} ${sug.roleLabel} Positional BR • ${machSign} Team Core BR • ${leadSign} Team Lead BR)`
    );
  };

  const handleAutoDetectSavedPreset = (presetId: string) => {
    setPresets((prev) =>
      prev.map((p) => {
        if (p.id !== presetId) return p;
        return evaluateTeamPresetMetrics(
          { ...p, updatedAt: Date.now() },
          battleLogs,
          activeSeasonBounds.startMs,
          activeSeasonBounds.endMs,
          true
        );
      })
    );
    scheduleDebouncedD1Sync();
  };

  const handleSwapSavedPresetSlots = (presetId: string, idxA: number, idxB: number) => {
    setPresets((prev) =>
      prev.map((p) => {
        if (p.id !== presetId || p.pokemon.length < 3) return p;
        const nextMons = [...p.pokemon];
        const tmp = nextMons[idxA];
        nextMons[idxA] = { ...nextMons[idxB], id: `p${idxA + 1}` };
        nextMons[idxB] = { ...tmp, id: `p${idxB + 1}` };
        return evaluateTeamPresetMetrics(
          { ...p, pokemon: nextMons, updatedAt: Date.now() },
          battleLogs,
          activeSeasonBounds.startMs,
          activeSeasonBounds.endMs,
          false
        );
      })
    );
    scheduleDebouncedD1Sync();
  };

  const handleSaveTeamCustomCoachingAdvice = (presetId: string, nextNoteRaw: string) => {
    const cleanNote = nextNoteRaw.trim().replace(/\s+/g, ' ').slice(0, 500);
    const now = Date.now();
    setGblPresets((prev) =>
      prev.map((p) =>
        p.id === presetId ? { ...p, customCoachingAdvice: cleanNote || undefined, updatedAt: now } : p
      )
    );
    setShow6Presets3((prev) =>
      prev.map((p) =>
        p.id === presetId ? { ...p, customCoachingAdvice: cleanNote || undefined, updatedAt: now } : p
      )
    );
    setStartBattleToast(
      cleanNote ? '📝 Saved custom coaching note — syncing to D1 & Android HUD...' : '🧹 Cleared custom coaching note — syncing...'
    );
    setTimeout(() => setStartBattleToast(null), 2200);
    scheduleDebouncedD1Sync(900);
  };

  // Handle Preset Creation or Editing (auto-fills any blank moves or CP from PvPoke recommendations)
  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = editingPresetId || `preset-${Date.now()}`;
    const members = buildModalMembersArray();

    if (hasMultipleMegas(members)) {
      setStartBattleToast('⚠️ Each team can only contain at most 1 Mega/Primal Pokémon!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }

    const primaryCap = getLeagueCpCap(newPresetLeague);
    const finalAssignedLeagues = Array.from(
      new Set([
        normalizeLeagueName(newPresetLeague),
        ...newPresetExtraLeagues
          .map((lg) => normalizeLeagueName(lg))
          .filter((lg) => lg.toLowerCase() !== newPresetLeague.toLowerCase() && getLeagueCpCap(lg) === primaryCap)
      ])
    );

    const cleanCustomAdvice = newPresetCustomCoachingAdvice.trim().replace(/\s+/g, ' ').slice(0, 500);
    const basePreset: TeamPreset = {
      id: targetId,
      name: newPresetName.trim() || `${newPresetLeague} Custom`,
      league: newPresetLeague,
      assignedLeagues: finalAssignedLeagues,
      pokemon: members,
      archetype: manualArchetypeOverride,
      isArchetypeManual: !!manualArchetypeOverride,
      customCoachingAdvice: cleanCustomAdvice || undefined,
      combatMode: appCombatMode,
      updatedAt: Date.now()
    };

    const savedPreset = evaluateTeamPresetMetrics(
      basePreset,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false
    );

    const createNow = savedPreset.updatedAt || Date.now();
    const activeModeCreate: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const isNewCreate = !presets.some((p) => p.id === targetId);
    const nextCreateOrderIds = isNewCreate ? [...presets.map((p) => p.id), savedPreset.id] : presets.map((p) => p.id);
    setPresets(prev => {
      const idx = prev.findIndex(p => p.id === targetId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = savedPreset;
        return next;
      }
      return [...prev, savedPreset];
    });
    if (isNewCreate) {
      if (activeModeCreate === 'show6') latestShow6OrderIdsRef.current = nextCreateOrderIds;
      else latestGblOrderIdsRef.current = nextCreateOrderIds;
      markLocalTeamOrderChangedWeb(activeModeCreate, createNow);
      scheduleD1TeamOrderPush(activeModeCreate, nextCreateOrderIds, createNow);
    } else {
      scheduleDebouncedD1Sync();
    }
    setSelectedPresetId(targetId);
    setIsNewPresetOpen(false);
    setEditingPresetId(null);
    setNewPresetCustomCoachingAdvice('');
    setModalAutoDetectSummary(null);
  };

  // Clone any 3-Pokémon Team Preset inside the Edit Team Modal (supports changing Target League/Meta)
  const handleClonePreset3 = (preset: TeamPreset, targetLeagueOverride?: LeagueType) => {
    const destLeague = targetLeagueOverride || preset.league;
    const rawMembers = isNewPresetOpen ? buildModalMembersArray() : preset.pokemon;
    if (hasMultipleMegas(rawMembers)) {
      setStartBattleToast('⚠️ Max 1 Mega/Primal Pokémon allowed per team of 3!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }
    const rescaled =
      destLeague !== preset.league ? rescaleTeamMembersForLeague(rawMembers, destLeague) : rawMembers;
    const newId = `preset-clone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const baseName = (isNewPresetOpen ? newPresetName.trim() : preset.name) || preset.name;
    const cloneNow = Date.now();
    const clonedBase: TeamPreset = {
      ...preset,
      id: newId,
      name: destLeague !== preset.league ? `${baseName} (${destLeague.split(' ')[0]})` : `${baseName} (Copy)`,
      league: destLeague,
      pokemon: rescaled.map((p, idx) => ({ ...p, id: `p${idx + 1}` })),
      combatMode: appCombatMode,
      updatedAt: cloneNow
    };
    const evaluated = evaluateTeamPresetMetrics(
      clonedBase,
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false
    );
    const activeModeClone: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const nextCloneOrderIds = [evaluated.id, ...presets.map((p) => p.id)];
    if (activeModeClone === 'show6') latestShow6OrderIdsRef.current = nextCloneOrderIds;
    else latestGblOrderIdsRef.current = nextCloneOrderIds;
    setPresets((prev) => [evaluated, ...prev]);
    markLocalTeamOrderChangedWeb(activeModeClone, cloneNow);
    scheduleD1TeamOrderPush(activeModeClone, nextCloneOrderIds, cloneNow);
    setSelectedPresetId(newId);
    openEditPresetModal(evaluated);
    setStartBattleToast(`📋 Cloned as new team in ${destLeague} — now editing "${evaluated.name}"!`);
    setTimeout(() => setStartBattleToast(null), 2600);
  };

  // Bidirectional Copy between Standard GBL (Blind 3) and Show 6 (Trio of 3 OR Auto-Filled Roster of 6) inside Edit Team Modal
  const handleCopyPreset3CrossMode = (
    preset: TeamPreset,
    targetMode: 'show6_trio' | 'show6_autofill6' | 'gbl_blind3',
    targetLeagueOverride?: LeagueType
  ) => {
    const rawMembers = isNewPresetOpen ? buildModalMembersArray() : preset.pokemon;
    const sourceName = (isNewPresetOpen ? newPresetName.trim() : preset.name) || preset.name;
    if (hasMultipleMegas(rawMembers)) {
      setStartBattleToast('⚠️ Max 1 Mega/Primal Pokémon allowed per team!');
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }

    if (targetMode === 'show6_trio') {
      const defaultShow6Lg: LeagueType =
        preset.league === 'ULTRA LEAGUE'
          ? 'Battle Frontier (Cauldron)'
          : preset.league === 'MASTER LEAGUE' || preset.league === 'MEGA MASTER LEAGUE'
          ? 'Battle Frontier (Master)'
          : isShow6EligibleLeague(preset.league)
          ? preset.league
          : 'GREAT LEAGUE';
      const targetShow6League: LeagueType =
        targetLeagueOverride && isShow6EligibleLeague(targetLeagueOverride)
          ? targetLeagueOverride
          : defaultShow6Lg;
      const rescaled = rescaleTeamMembersForLeague(rawMembers, targetShow6League);
      const newId = `show6-from-gbl3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const copyNow = Date.now();
      const basePreset: TeamPreset = {
        id: newId,
        name: `[From GBL] ${sourceName}`,
        league: targetShow6League,
        pokemon: rescaled.map((m, idx) => ({ ...m, id: `p${idx + 1}` })),
        archetype: preset.archetype,
        isArchetypeManual: preset.isArchetypeManual,
        combatMode: 'show6',
        updatedAt: copyNow
      };
      const evaluated = evaluateTeamPresetMetrics(
        basePreset,
        show6BattleLogs,
        activeSeasonBounds.startMs,
        activeSeasonBounds.endMs,
        false
      );
      const nextS6Ids = [evaluated.id, ...show6Presets3.map((p) => p.id)];
      latestShow6OrderIdsRef.current = nextS6Ids;
      setShow6Presets3((prev) => [evaluated, ...prev]);
      markLocalTeamOrderChangedWeb('show6', copyNow);
      scheduleD1TeamOrderPush('show6', nextS6Ids, copyNow);
      setShow6SelectedPreset3Id(newId);
      setAppCombatModeState('show6');
      try {
        localStorage.setItem('gbl_app_combat_mode', 'show6');
      } catch {}
      openEditPresetModal(evaluated);
      setStartBattleToast(`🏛️ Cloned "${sourceName}" as a separate Show 6 Trio (${targetShow6League})!`);
      setTimeout(() => setStartBattleToast(null), 2600);
      return;
    }

    if (targetMode === 'show6_autofill6') {
      const defaultShow6Lg: LeagueType =
        preset.league === 'ULTRA LEAGUE'
          ? 'Battle Frontier (Cauldron)'
          : preset.league === 'MASTER LEAGUE' || preset.league === 'MEGA MASTER LEAGUE'
          ? 'Battle Frontier (Master)'
          : isShow6EligibleLeague(preset.league)
          ? preset.league
          : 'Battle Frontier (Spectral)';
      const targetShow6League: LeagueType =
        targetLeagueOverride && isShow6EligibleLeague(targetLeagueOverride)
          ? targetLeagueOverride
          : defaultShow6Lg;
      const locked3Names = rawMembers.map((p) => p.name);
      const blindRes = generateBlindShow6Roster({
        league: targetShow6League,
        lockedCoreNames: locked3Names,
        metaFilterMode: 'OPEN',
        historicalExpectedNames: getMostLikelyMetaOpponent6ForFormat(targetShow6League).pokemonNames,
        historicalWeightPct: 35
      });
      const origByClean = new Map<string, TeamMember>();
      for (const m of rescaleTeamMembersForLeague(rawMembers, targetShow6League)) {
        origByClean.set(m.name.toLowerCase(), m);
      }
      const final6Members: TeamMember[] = blindRes.roster6.map((m, idx) => {
        const matchOrig = origByClean.get(m.name.toLowerCase());
        return matchOrig ? { ...matchOrig, id: `s6-af-${idx + 1}` } : { ...m, id: `s6-af-${idx + 1}` };
      });
      const newRosterId = `show6-autofill6-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const createdRoster: Show6RosterOf6Preset = {
        id: newRosterId,
        name: `[Auto-6 from GBL] ${locked3Names.map((n) => n.split(' ')[0]).join('/')} + 3`,
        league: targetShow6League,
        pokemon: final6Members,
        notes: `Built from Blind 3 preset "${sourceName}" + 3 synergistic meta/core partners`,
        updatedAt: Date.now()
      };
      setShow6Rosters6((prev) => [createdRoster, ...prev]);
      setSelectedShow6Roster6Id(newRosterId);
      const nextNames = final6Members.map((m) => m.name);
      setShow6Pick3League(targetShow6League);
      setShow6My6(nextNames);
      handleRunShow6Pick3Optimizer(targetShow6League, nextNames, show6Opponent6);
      setIsNewPresetOpen(false);
      setAppCombatModeState('show6');
      try {
        localStorage.setItem('gbl_app_combat_mode', 'show6');
      } catch {}
      openShow6RosterEditor(createdRoster, 'MY', false);
      setStartBattleToast(
        `🏛️ Locked ${locked3Names.join('/')} & Auto-Filled 3 Partners for Show 6 (${targetShow6League})!`
      );
      setTimeout(() => setStartBattleToast(null), 2800);
      return;
    }

    // targetMode === 'gbl_blind3': Copy Show 6 Trio of 3 -> Standard GBL Blind 3 as a separate entry
    const hasMega = rawMembers.some((m) => isMegaOrPrimalSpecies(m.name));
    const defaultGblLg: LeagueType =
      preset.league === 'Battle Frontier (Cauldron)' || getLeagueCpCap(preset.league) === 2500
        ? 'ULTRA LEAGUE'
        : preset.league === 'Battle Frontier (Master)' || getLeagueCpCap(preset.league) === 10000
        ? hasMega
          ? 'MEGA MASTER LEAGUE'
          : 'MASTER LEAGUE'
        : 'GREAT LEAGUE';
    const targetGblLeague: LeagueType = targetLeagueOverride || defaultGblLg;
    const rescaled = rescaleTeamMembersForLeague(rawMembers, targetGblLeague);
    const newId = `gbl-from-s6trio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copyGblNow = Date.now();
    const basePreset: TeamPreset = {
      id: newId,
      name: `[From Show 6] ${sourceName.replace(/^Show 6\s+/i, '')}`,
      league: targetGblLeague,
      pokemon: rescaled.map((m, idx) => ({ ...m, id: `p${idx + 1}` })),
      archetype: preset.archetype,
      isArchetypeManual: preset.isArchetypeManual,
      combatMode: 'gbl',
      updatedAt: copyGblNow
    };
    const evaluated = evaluateTeamPresetMetrics(
      basePreset,
      gblBattleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false
    );
    const nextGblIds = [evaluated.id, ...gblPresets.map((p) => p.id)];
    latestGblOrderIdsRef.current = nextGblIds;
    setGblPresets((prev) => [evaluated, ...prev]);
    markLocalTeamOrderChangedWeb('gbl', copyGblNow);
    scheduleD1TeamOrderPush('gbl', nextGblIds, copyGblNow);
    setGblSelectedPresetId(newId);
    setAppCombatModeState('gbl');
    try {
      localStorage.setItem('gbl_app_combat_mode', 'gbl');
    } catch {}
    openEditPresetModal(evaluated);
    setStartBattleToast(`🛡️ Cloned "${sourceName}" as a separate Standard GBL team (${targetGblLeague})!`);
    setTimeout(() => setStartBattleToast(null), 2600);
  };

  // Swap a Show 6 Trio (3-mon card) into Opponent's 6 in the 6v6 Pick-3 Simulator
  const handleSwapShow6TrioToOpp6 = (preset: TeamPreset) => {
    const targetLeague: LeagueType = isShow6EligibleLeague(preset.league)
      ? preset.league
      : 'Battle Frontier (Spectral)';
    const trioNames = preset.pokemon.map((p) => p.name);
    const formatMetaOpp = getMostLikelyMetaOpponent6ForFormat(targetLeague).pokemonNames;
    const combinedOpp6: string[] = [...trioNames];
    for (const cand of [...show6Opponent6, ...formatMetaOpp]) {
      if (combinedOpp6.length >= 6) break;
      if (!combinedOpp6.some((n) => n.toLowerCase() === cand.toLowerCase())) {
        combinedOpp6.push(cand);
      }
    }
    setShow6Pick3League(targetLeague);
    setShow6Opponent6(combinedOpp6.slice(0, 6));
    handleRunShow6Pick3Optimizer(targetLeague, show6My6, combinedOpp6.slice(0, 6));
    setStartBattleToast(`⇄ Loaded Trio (${trioNames.join('/')}) into Opponent's 6 in Pick-3 Simulator!`);
    setTimeout(() => setStartBattleToast(null), 2400);
  };

  // Anti-Meta Team Builder: Generate Best ABB + ABC + Duo Teams (Tier-Gated in v7.00, Multi-Cup in v7.43) & Select Option to Create + Open Edit Modal
  const handleGenerateAntiMetaTeams = (
    overrideLeagues?: LeagueType | LeagueType[],
    overrideFeat1?: string,
    overrideFeat2?: string
  ) => {
    const targetLeagues: LeagueType[] = Array.isArray(overrideLeagues)
      ? overrideLeagues.length > 0
        ? overrideLeagues
        : antiMetaSelectedLeagues
      : overrideLeagues
      ? [overrideLeagues]
      : antiMetaSelectedLeagues.length > 0
      ? antiMetaSelectedLeagues
      : [antiMetaLeague];
    const lockedLg = targetLeagues.find((lg) => !isAntiMetaLeagueUnlocked(lg, webMembershipTier));
    if (lockedLg) {
      const displayLg = formatLeagueDisplayLabel(lockedLg);
      setShowMembershipModal(true);
      setMembershipStatusMsg(
        webMembershipTier === 'free'
          ? `🔒 ${displayLg} requires Lifetime Supporter ($2) for Ultra League or Legend Pro ($3 Intro / $6 Season) for Limited/Mega Cups!`
          : `🏆 ${displayLg} is a Limited/Mega Cup and requires Legend Pro ($3 First-Season Intro / $6 Season Pass)!`
      );
      return;
    }
    const f1 = (overrideFeat1 !== undefined ? overrideFeat1 : antiMetaFeat1).trim();
    const f2 = (overrideFeat2 !== undefined ? overrideFeat2 : antiMetaFeat2).trim();
    const featuredList = [f1, f2].filter((s) => s.length > 0);
    setIsGeneratingAntiMeta(true);
    setTimeout(() => {
      try {
        const maxPerArch =
          webMembershipTier === 'pro' || webMembershipTier === 'vip'
            ? 5
            : webMembershipTier === 'supporter'
            ? 2
            : 1;
        const results: AntiMetaTeamBuilderResult[] = targetLeagues.map((targetLg) => {
          const effCrowd =
            antiMetaCrowdSnap && normalizeLeagueName(antiMetaCrowdSnap.league) === normalizeLeagueName(targetLg)
              ? antiMetaCrowdSnap
              : getCachedCrowdEloMetaForLeague(targetLg, currentUserElo);
          const res = generateAntiMetaTeamOptions(
            targetLg,
            featuredList,
            battleLogs,
            activeSeasonBounds,
            effCrowd,
            currentUserElo
          );
          return {
            ...res,
            top5AbbTeams: res.top5AbbTeams.slice(0, maxPerArch),
            top5AbcTeams: res.top5AbcTeams.slice(0, maxPerArch),
            top5DuoTeams: (res.top5DuoTeams || []).slice(0, maxPerArch)
          };
        });
        setAntiMetaResultsList(results);
        setAntiMetaResult(results[0] || null);
        setAntiMetaResultCupFilter('ALL');
      } finally {
        setIsGeneratingAntiMeta(false);
      }
    }, 20);
  };

  useEffect(() => {
    if (siteView !== 'app' || activeTab !== 'presets' || !showAntiMetaBuilder) return;
    let cancelled = false;
    const extraLeagues = antiMetaSelectedLeagues.filter(
      (lg) => normalizeLeagueName(lg) !== normalizeLeagueName(antiMetaLeague)
    );
    extraLeagues.forEach((lg) => {
      fetchCrowdEloMetaForLeague(lg, currentUserElo).catch(() => {});
    });
    fetchCrowdEloMetaForLeague(antiMetaLeague, currentUserElo)
      .then((freshSnap) => {
        if (cancelled || !freshSnap) return;
        setAntiMetaCrowdSnap((prev) => {
          const same =
            prev &&
            normalizeLeagueName(prev.league) === normalizeLeagueName(freshSnap.league) &&
            prev.totalRows === freshSnap.totalRows &&
            (prev.eloBucket ?? null) === (freshSnap.eloBucket ?? null);
          if (!same) {
            setAntiMetaResult(null);
            setAntiMetaResultsList([]);
          }
          return freshSnap;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [siteView, activeTab, showAntiMetaBuilder, antiMetaLeague, antiMetaSelectedLeagues, currentUserElo]);

  useEffect(() => {
    if (siteView !== 'app' || activeTab !== 'presets' || !showAntiMetaBuilder) return;
    const unlockedTargets = antiMetaSelectedLeagues.filter((lg) =>
      isAntiMetaLeagueUnlocked(lg, webMembershipTier)
    );
    if (unlockedTargets.length === 0) return;
    const alreadySynced =
      antiMetaResultsList.length === unlockedTargets.length &&
      unlockedTargets.every(
        (lg, i) => normalizeLeagueName(antiMetaResultsList[i]?.league) === normalizeLeagueName(lg)
      );
    if (alreadySynced) return;
    let cancelled = false;
    setIsGeneratingAntiMeta(true);
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const featuredList = [antiMetaFeat1.trim(), antiMetaFeat2.trim()].filter((s) => s.length > 0);
        const maxPerArch =
          webMembershipTier === 'pro' || webMembershipTier === 'vip'
            ? 5
            : webMembershipTier === 'supporter'
            ? 2
            : 1;
        const results: AntiMetaTeamBuilderResult[] = unlockedTargets.map((targetLg) => {
          const normTarget = normalizeLeagueName(targetLg);
          const effCrowd =
            antiMetaCrowdSnap && normalizeLeagueName(antiMetaCrowdSnap.league) === normTarget
              ? antiMetaCrowdSnap
              : getCachedCrowdEloMetaForLeague(targetLg, currentUserElo);
          const res = generateAntiMetaTeamOptions(
            targetLg,
            featuredList,
            battleLogs,
            activeSeasonBounds,
            effCrowd,
            currentUserElo
          );
          return {
            ...res,
            top5AbbTeams: res.top5AbbTeams.slice(0, maxPerArch),
            top5AbcTeams: res.top5AbcTeams.slice(0, maxPerArch),
            top5DuoTeams: (res.top5DuoTeams || []).slice(0, maxPerArch)
          };
        });
        if (cancelled) return;
        setAntiMetaResultsList(results);
        setAntiMetaResult(results[0] || null);
        setAntiMetaResultCupFilter('ALL');
      } finally {
        if (!cancelled) setIsGeneratingAntiMeta(false);
      }
    }, 25);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    siteView,
    activeTab,
    showAntiMetaBuilder,
    antiMetaLeague,
    antiMetaSelectedLeagues,
    webMembershipTier,
    antiMetaCrowdSnap,
    currentUserElo
  ]);

  const handleSelectAntiMetaTeamOption = (option: AntiMetaTeamOption) => {
    const newId = `preset-antimeta-${Date.now()}`;
    const defaultName = formatAntiMetaDefaultTeamName(option.league, new Date());
    const createdNow = Date.now();
    const createdPreset: TeamPreset = evaluateTeamPresetMetrics(
      {
        id: newId,
        name: defaultName,
        league: option.league as LeagueType,
        pokemon: option.pokemon.map((m, idx) => ({
          ...m,
          id: `p${idx + 1}`
        })),
        archetype: option.archetype,
        isArchetypeManual: true,
        sharedWeaknesses: option.sharedWeaknesses,
        combatMode: appCombatMode,
        updatedAt: createdNow
      },
      battleLogs,
      activeSeasonBounds.startMs,
      activeSeasonBounds.endMs,
      false
    );

    const activeModeAm: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const nextAmOrderIds = [createdPreset.id, ...presets.map((p) => p.id)];
    if (activeModeAm === 'show6') latestShow6OrderIdsRef.current = nextAmOrderIds;
    else latestGblOrderIdsRef.current = nextAmOrderIds;
    setPresets((prev) => [createdPreset, ...prev]);
    markLocalTeamOrderChangedWeb(activeModeAm, createdNow);
    scheduleD1TeamOrderPush(activeModeAm, nextAmOrderIds, createdNow);
    setSelectedPresetId(newId);
    setStartBattleToast(`✨ Created "${defaultName}" — Opening Team Editor`);
    setTimeout(() => setStartBattleToast(null), 2600);
    // Immediately open the Edit Team modal so user can modify like any other team (Requirement 2c)
    openEditPresetModal(createdPreset);
  };

  const handleDeletePreset = (id: string) => {
    if (presets.length <= 1) {
      return;
    }
    const target = presets.find((p) => p.id === id);
    const delNow = Date.now();
    if (target) {
      recordLocalTeamDeletionMetaWeb(target, delNow);
      saveDeletedTeamsTrashToStorage([target, ...deletedTeamsTrash.filter((t) => t.id !== id)]);
      setDeletedTeamIds((prev) => {
        const next = Array.from(new Set([...prev, id]));
        try {
          localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    const updated = presets.filter(p => p.id !== id);
    const activeModeDel: 'gbl' | 'show6' = appCombatMode === 'show6' ? 'show6' : 'gbl';
    const nextDelOrderIds = updated.map((p) => p.id);
    if (activeModeDel === 'show6') latestShow6OrderIdsRef.current = nextDelOrderIds;
    else latestGblOrderIdsRef.current = nextDelOrderIds;
    setPresets(updated);
    markLocalTeamOrderChangedWeb(activeModeDel, delNow);
    scheduleD1TeamOrderPush(activeModeDel, nextDelOrderIds, delNow);
    if (selectedPresetId === id) {
      setSelectedPresetId(updated[0].id);
    }
    if (target) {
      triggerUndoBanner(`🗑️ Team '${target.name}' moved to Trash`, () => {
        restoreTeamPresetsFromTrash([target]);
      });
    }
  };

  const handleApplyTeamSyncConflictsWeb = async (
    chosenMap: Record<string, TeamDeltaResolutionChoice>
  ) => {
    const conflictsSnapshot = pendingTeamSyncConflicts;
    if (conflictsSnapshot.length === 0) return;
    setIsApplyingTeamSyncConflicts(true);
    try {
      const baselineState = loadTeamBaselinesWeb();
      const delMetaState = loadDeletedTeamMetaWeb();
      const orderState = loadTeamOrderStateWeb();
      const res = applyTeamSyncConflictResolutions({
        localGblTeams: gblPresets,
        localShow6Teams: show6Presets3,
        localDeletedTeamIds: deletedTeamIds,
        localBaselines: baselineState.baselines,
        localDeletedMeta: delMetaState,
        localOrderState: orderState,
        gblLogs: gblBattleLogs,
        show6Logs: show6BattleLogs,
        conflicts: conflictsSnapshot,
        chosenMap
      });

      const resolvedGblIds = res.nextGblTeams.map((p) => p.id);
      const resolvedShow6Ids = res.nextShow6Teams.map((p) => p.id);
      latestGblOrderIdsRef.current = resolvedGblIds;
      latestShow6OrderIdsRef.current = resolvedShow6Ids;
      setGblPresets(res.nextGblTeams);
      setShow6Presets3(res.nextShow6Teams);
      setDeletedTeamIds(res.nextDeletedIds);
      saveTeamBaselinesWeb(res.nextBaselines);
      saveDeletedTeamMetaWeb(res.nextDeletedMeta);
      saveTeamOrderStateWeb(res.nextOrderState);
      if (res.nextGblTeams.length > 0 && !res.nextGblTeams.some((p) => p.id === gblSelectedPresetId)) {
        setGblSelectedPresetId(res.nextGblTeams[0].id);
      }
      if (res.nextShow6Teams.length > 0 && !res.nextShow6Teams.some((p) => p.id === show6SelectedPreset3Id)) {
        setShow6SelectedPreset3Id(res.nextShow6Teams[0].id);
      }
      try {
        localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(res.nextGblTeams));
        localStorage.setItem('gbl_show6_presets_of_3_v1', JSON.stringify(res.nextShow6Teams));
        localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(res.nextDeletedIds));
      } catch {}

      if (res.logsChanged) {
        setGblBattleLogs(res.nextGblLogs);
        setShow6BattleLogs(res.nextShow6Logs);
        try {
          localStorage.setItem('gbl_battle_logs_v1', JSON.stringify(res.nextGblLogs));
          localStorage.setItem('gbl_show6_battle_logs_v1', JSON.stringify(res.nextShow6Logs));
        } catch {}
      }

      if (res.trashedLocalTeams.length > 0) {
        const gblTrashed = res.trashedLocalTeams.filter((t) => t.combatMode !== 'show6');
        const s6Trashed = res.trashedLocalTeams.filter((t) => t.combatMode === 'show6');
        if (gblTrashed.length > 0) {
          const nextGblTrash = [
            ...gblTrashed,
            ...gblDeletedTeamsTrash.filter((t) => !gblTrashed.some((x) => x.id === t.id))
          ].slice(0, 100);
          setGblDeletedTeamsTrash(nextGblTrash);
          try {
            localStorage.setItem('gbl_deleted_teams_trash_v1', JSON.stringify(nextGblTrash));
          } catch {}
        }
        if (s6Trashed.length > 0) {
          const nextS6Trash = [
            ...s6Trashed,
            ...show6DeletedTeamsTrash.filter((t) => !s6Trashed.some((x) => x.id === t.id))
          ].slice(0, 100);
          setShow6DeletedTeamsTrash(nextS6Trash);
          try {
            localStorage.setItem('gbl_show6_deleted_teams_trash_v1', JSON.stringify(nextS6Trash));
          } catch {}
        }
      }

      const cleanName = webScreenName.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      const sess = (webSessionToken || readSharedThemeCookie('sspvp_vault_session') || '').trim();
      const key = webUnlockKey.trim().toUpperCase();
      if (cleanName.length >= 3 && (sess || key)) {
        const hdrs: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName,
          'X-Device-Hash': deviceId || `web-${cleanName}`
        };
        if (sess) hdrs['X-Vault-Session'] = sess;
        if (key) hdrs['X-SilphScope-Unlock-Key'] = key;

        const resolvedOrderDigest = computeTeamOrderDigest(resolvedGblIds, resolvedShow6Ids);
        const pushRes = await fetch('https://api.silphscopepvp.com/v1/sync/vault', {
          method: 'POST',
          headers: hdrs,
          body: JSON.stringify({
            screenName: cleanName,
            deviceHash: deviceId || `web-${cleanName}`,
            sessionToken: sess,
            unlockKey: key,
            sinceServerMs: Number(localStorage.getItem('gbl_d1_sync_cursor_ms_v1') || '0') || 0,
            teamsDigest: computeVaultTeamsDigest([...res.nextGblTeams, ...res.nextShow6Teams]),
            teamOrderDigest: resolvedOrderDigest,
            requestFullTeamSnapshot: true,
            teamPresets: res.teamsToPush,
            deletedTeamIds: res.deletedTeamIds,
            deletedTeamTimestamps: res.deletedTeamTimestamps,
            ...(res.teamOrderToPush ? { teamOrder: res.teamOrderToPush } : {})
          })
        });
        const pushJson = await pushRes.json().catch(() => null);
        if (pushRes.ok && pushJson?.ok && pushJson.serverSyncMs) {
          if (!pushJson.serverTeamOrderDigest || pushJson.serverTeamOrderDigest === resolvedOrderDigest) {
            saveTeamOrderStateWeb({
              ...res.nextOrderState,
              hasOrderBaseline: true,
              gblBaselineOrder: resolvedGblIds,
              show6BaselineOrder: resolvedShow6Ids,
              gblLastSyncedRemoteUpdatedAt: Math.max(
                res.nextOrderState.gblLastSyncedRemoteUpdatedAt,
                Number(pushJson?.teamOrder?.gblUpdatedAt) || 0
              ),
              show6LastSyncedRemoteUpdatedAt: Math.max(
                res.nextOrderState.show6LastSyncedRemoteUpdatedAt,
                Number(pushJson?.teamOrder?.show6UpdatedAt) || 0
              )
            });
          }
          try {
            localStorage.setItem('gbl_d1_sync_cursor_ms_v1', String(pushJson.serverSyncMs));
            localStorage.setItem('gbl_d1_sync_cursor_user_v1', cleanName);
          } catch {}
        }
      }

      setPendingTeamSyncConflicts([]);
      setLastCloudSyncStatus(`✅ Resolved ${conflictsSnapshot.length} team delta(s) & synced all devices`);
      setStartBattleToast(`✅ Resolved ${conflictsSnapshot.length} team delta(s) & synced all devices!`);
      setTimeout(() => setStartBattleToast(null), 3000);
    } catch (err: any) {
      setStartBattleToast(`⚠️ Resolved locally, Cloud push failed: ${err?.message || 'offline'}`);
      setTimeout(() => setStartBattleToast(null), 3500);
      setPendingTeamSyncConflicts([]);
    } finally {
      setIsApplyingTeamSyncConflicts(false);
    }
  };


  const isWebSignedIn = Boolean(webSessionToken || readSharedThemeCookie('sspvp_vault_session'));
  const marketingTheme = isWebSignedIn ? activeTheme : WEB_APP_THEMES[0];
  const effectiveSurfaceTheme = siteView === 'marketing' ? marketingTheme : activeTheme;

  d1SyncCtxRef.current = {
    webScreenName,
    webSessionToken,
    webUnlockKey,
    vaultSyncPasswordInput,
    deviceId,
    gblBattleLogs,
    show6BattleLogs,
    deletedLogIds,
    gblPresets,
    show6Presets3,
    deletedTeamIds,
    builtPokemonRoster,
    deletedBuiltPokemonIds,
    appThemeId,
    showThemeWatermark,
    currentUserElo,
    gblSelectedPresetId,
    show6SelectedPreset3Id,
    latestGblOrderIdsRef,
    latestShow6OrderIdsRef,
    setWebScreenName,
    setWebSessionToken,
    setWebUnlockKey,
    setVaultSyncHasPassword,
    setVaultSyncPasswordInput,
    setLastCloudSyncStatus,
    setIsSyncingCloud,
    setGblBattleLogs,
    setShow6BattleLogs,
    setDeletedLogIds,
    setGblPresets,
    setShow6Presets3,
    setDeletedTeamIds,
    setBuiltPokemonRoster,
    setDeletedBuiltPokemonIds,
    setGblSelectedPresetId,
    setShow6SelectedPreset3Id,
    setCurrentUserElo,
    setEloHeaderDraft,
    setPendingTeamSyncConflicts,
    applyPulledD1ThemeSettings,
    clearSharedThemeCookies
  };

  return (
    <div
      className={
        siteView === 'marketing'
          ? 'min-h-screen flex flex-col font-sans relative overflow-x-hidden transition-colors duration-200'
          : 'theme-surface min-h-screen flex flex-col font-sans selection:bg-sky-500 selection:text-white relative overflow-x-hidden transition-colors duration-200'
      }
      style={{
        backgroundColor: effectiveSurfaceTheme.bgHex,
        color: effectiveSurfaceTheme.textPrimaryHex
      }}
    >
      {/* Dynamic CSS Theme Surface, Dual-Accent & WCAG AA Light-Mode Overrides (isolated from .marketing-surface) */}
      {(siteView !== 'marketing' || showMembershipModal) && (
      <style>{`
        .theme-surface .bg-slate-900:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-900\\/80:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-900\\/90:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-900\\/70:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-900\\/60:not(.overlay-hud-preserve *) {
          background-color: color-mix(in srgb, ${effectiveSurfaceTheme.cardHex} ${showThemeWatermark ? '76%' : '96%'}, transparent) !important;
          backdrop-filter: ${showThemeWatermark ? 'blur(2px)' : 'none'};
        }
        .theme-surface .bg-slate-950:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-950\\/70:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-950\\/80:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-950\\/60:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-950\\/90:not(.overlay-hud-preserve *) {
          background-color: color-mix(in srgb, ${effectiveSurfaceTheme.cardAltHex} ${showThemeWatermark ? '72%' : '95%'}, transparent) !important;
        }
        .theme-surface .bg-slate-800:not(.overlay-hud-preserve *),
        .theme-surface .bg-slate-800\\/60:not(.overlay-hud-preserve *) {
          background-color: color-mix(in srgb, ${effectiveSurfaceTheme.cardAltHex} ${showThemeWatermark ? '78%' : '95%'}, ${effectiveSurfaceTheme.accentSecondaryHex} 14%) !important;
          border-color: color-mix(in srgb, ${effectiveSurfaceTheme.borderHex} 70%, ${effectiveSurfaceTheme.accentSecondaryHex} 30%) !important;
        }
        .theme-surface .border-slate-800:not(.overlay-hud-preserve *),
        .theme-surface .border-slate-700:not(.overlay-hud-preserve *),
        .theme-surface .border-slate-800\\/80:not(.overlay-hud-preserve *),
        .theme-surface .border-slate-700\\/60:not(.overlay-hud-preserve *) {
          border-color: ${effectiveSurfaceTheme.borderHex} !important;
        }
        .theme-surface .bg-sky-500:not(.overlay-hud-preserve *),
        .theme-surface .bg-sky-600:not(.overlay-hud-preserve *),
        .theme-surface .bg-blue-600:not(.overlay-hud-preserve *) {
          background-color: ${effectiveSurfaceTheme.accentHex} !important;
          color: ${effectiveSurfaceTheme.ctaTextHex} !important;
        }
        .theme-surface .bg-emerald-600:not(.overlay-hud-preserve *) {
          background-color: ${effectiveSurfaceTheme.accentSecondaryHex} !important;
          color: ${effectiveSurfaceTheme.ctaSecondaryTextHex} !important;
        }
        .theme-surface .bg-emerald-600\\/25:not(.overlay-hud-preserve *),
        .theme-surface .bg-purple-600\\/25:not(.overlay-hud-preserve *) {
          background-color: color-mix(in srgb, ${effectiveSurfaceTheme.accentSecondaryHex} 20%, transparent) !important;
          border-color: color-mix(in srgb, ${effectiveSurfaceTheme.accentSecondaryHex} 60%, transparent) !important;
          color: ${effectiveSurfaceTheme.accentSecondaryHex} !important;
        }
        .theme-surface .bg-sky-500\\/20:not(.overlay-hud-preserve *),
        .theme-surface .bg-sky-500\\/15:not(.overlay-hud-preserve *),
        .theme-surface .bg-sky-500\\/10:not(.overlay-hud-preserve *),
        .theme-surface .bg-sky-600\\/25:not(.overlay-hud-preserve *) {
          background-color: rgba(${effectiveSurfaceTheme.overlayHeaderRgb}, 0.20) !important;
        }
        .theme-surface .text-sky-400:not(.overlay-hud-preserve *),
        .theme-surface .text-sky-300:not(.overlay-hud-preserve *),
        .theme-surface .text-sky-200:not(.overlay-hud-preserve *) {
          color: ${effectiveSurfaceTheme.accentHex} !important;
        }
        .theme-surface .text-amber-300:not(.overlay-hud-preserve *),
        .theme-surface .text-amber-400:not(.overlay-hud-preserve *),
        .theme-surface .text-purple-200:not(.overlay-hud-preserve *),
        .theme-surface .text-purple-300:not(.overlay-hud-preserve *) {
          color: ${effectiveSurfaceTheme.accentSecondaryHex} !important;
        }
        .theme-surface .border-sky-400:not(.overlay-hud-preserve *),
        .theme-surface .border-sky-500:not(.overlay-hud-preserve *),
        .theme-surface .border-sky-400\\/40:not(.overlay-hud-preserve *),
        .theme-surface .border-sky-400\\/50:not(.overlay-hud-preserve *),
        .theme-surface .border-sky-500\\/40:not(.overlay-hud-preserve *),
        .theme-surface .border-sky-500\\/30:not(.overlay-hud-preserve *) {
          border-color: ${effectiveSurfaceTheme.accentHex} !important;
        }
        .theme-surface input[type="range"] {
          accent-color: ${effectiveSurfaceTheme.accentHex} !important;
        }
        ${
          effectiveSurfaceTheme.isLight
            ? `
        .theme-surface .text-white:not(.overlay-hud-preserve *):not(.bg-sky-500):not(.bg-sky-600):not(.bg-blue-600):not(.bg-emerald-600):not(.bg-indigo-600):not(.bg-purple-500):not(.bg-purple-600):not(.bg-rose-600):not(.bg-red-600):not(.bg-teal-600):not(.bg-cyan-600):not([class*="bg-[#16222a]"]):not([class*="bg-[#2b509c]"]):not([class*="bg-[#9e2275]"]):not([class*="bg-[#3c596b]"] *),
        .theme-surface .text-slate-100:not(.overlay-hud-preserve *):not([class*="bg-[#3c596b]"] *),
        .theme-surface .text-slate-200:not(.overlay-hud-preserve *):not([class*="bg-[#3c596b]"] *) {
          color: ${effectiveSurfaceTheme.textPrimaryHex} !important;
        }
        .theme-surface .text-slate-300:not(.overlay-hud-preserve *),
        .theme-surface .text-slate-400:not(.overlay-hud-preserve *),
        .theme-surface .text-slate-500:not(.overlay-hud-preserve *) {
          color: ${effectiveSurfaceTheme.textSecondaryHex} !important;
        }
        .theme-surface .text-emerald-200:not(.overlay-hud-preserve *),
        .theme-surface .text-emerald-300:not(.overlay-hud-preserve *),
        .theme-surface .text-emerald-400:not(.overlay-hud-preserve *),
        .theme-surface .text-green-200:not(.overlay-hud-preserve *),
        .theme-surface .text-green-300:not(.overlay-hud-preserve *),
        .theme-surface .text-green-400:not(.overlay-hud-preserve *) {
          color: #047857 !important;
        }
        .theme-surface .text-teal-200:not(.overlay-hud-preserve *),
        .theme-surface .text-teal-300:not(.overlay-hud-preserve *),
        .theme-surface .text-teal-400:not(.overlay-hud-preserve *),
        .theme-surface .text-cyan-200:not(.overlay-hud-preserve *),
        .theme-surface .text-cyan-300:not(.overlay-hud-preserve *),
        .theme-surface .text-cyan-400:not(.overlay-hud-preserve *) {
          color: #0F766E !important;
        }
        .theme-surface .text-rose-200:not(.overlay-hud-preserve *),
        .theme-surface .text-rose-300:not(.overlay-hud-preserve *),
        .theme-surface .text-rose-400:not(.overlay-hud-preserve *),
        .theme-surface .text-red-200:not(.overlay-hud-preserve *),
        .theme-surface .text-red-300:not(.overlay-hud-preserve *),
        .theme-surface .text-red-400:not(.overlay-hud-preserve *) {
          color: #BE123C !important;
        }
        .theme-surface .text-indigo-200:not(.overlay-hud-preserve *),
        .theme-surface .text-indigo-300:not(.overlay-hud-preserve *),
        .theme-surface .text-indigo-400:not(.overlay-hud-preserve *),
        .theme-surface .text-violet-200:not(.overlay-hud-preserve *),
        .theme-surface .text-violet-300:not(.overlay-hud-preserve *),
        .theme-surface .text-violet-400:not(.overlay-hud-preserve *),
        .theme-surface .text-purple-400:not(.overlay-hud-preserve *) {
          color: #5B21B6 !important;
        }
        .theme-surface .text-yellow-200:not(.overlay-hud-preserve *),
        .theme-surface .text-yellow-300:not(.overlay-hud-preserve *),
        .theme-surface .text-yellow-400:not(.overlay-hud-preserve *),
        .theme-surface .text-amber-200:not(.overlay-hud-preserve *),
        .theme-surface .text-orange-200:not(.overlay-hud-preserve *),
        .theme-surface .text-orange-300:not(.overlay-hud-preserve *),
        .theme-surface .text-orange-400:not(.overlay-hud-preserve *) {
          color: #B45309 !important;
        }
        .theme-surface .text-pink-200:not(.overlay-hud-preserve *),
        .theme-surface .text-pink-300:not(.overlay-hud-preserve *),
        .theme-surface .text-pink-400:not(.overlay-hud-preserve *),
        .theme-surface .text-fuchsia-200:not(.overlay-hud-preserve *),
        .theme-surface .text-fuchsia-300:not(.overlay-hud-preserve *),
        .theme-surface .text-fuchsia-400:not(.overlay-hud-preserve *) {
          color: #9D174D !important;
        }
        .theme-surface .border-white\\/10:not(.overlay-hud-preserve *),
        .theme-surface .border-white\\/15:not(.overlay-hud-preserve *),
        .theme-surface .border-white\\/20:not(.overlay-hud-preserve *),
        .theme-surface .border-white\\/25:not(.overlay-hud-preserve *) {
          border-color: ${effectiveSurfaceTheme.borderHex} !important;
        }
        .theme-surface .bg-indigo-950\\/40,
        .theme-surface .bg-indigo-950\\/50,
        .theme-surface .bg-indigo-950\\/70 {
          background-color: #EEF2FF !important;
        }
        .theme-surface .bg-purple-950\\/30 {
          background-color: #FAF5FF !important;
        }
        .theme-surface .bg-amber-950\\/15,
        .theme-surface .bg-amber-950 {
          background-color: #FEF3C7 !important;
        }
        .theme-surface .bg-emerald-950\\/25,
        .theme-surface .bg-emerald-950 {
          background-color: #D1FAE5 !important;
        }
        .theme-surface .bg-rose-950\\/25,
        .theme-surface .bg-rose-950 {
          background-color: #FFE4E6 !important;
        }
        .theme-surface .bg-black\\/30:not(.fixed),
        .theme-surface .bg-black\\/40:not(.fixed),
        .theme-surface .bg-black\\/50:not(.fixed),
        .theme-surface .bg-black\\/60:not(.fixed) {
          background-color: color-mix(in srgb, ${effectiveSurfaceTheme.cardAltHex} 88%, transparent) !important;
        }
        .theme-surface .bg-indigo-600,
        .theme-surface .bg-purple-500,
        .theme-surface .bg-purple-600,
        .theme-surface .bg-rose-600,
        .theme-surface .bg-red-600,
        .theme-surface .bg-teal-600,
        .theme-surface .bg-cyan-600 {
          color: #FFFFFF !important;
        }
        .theme-surface .bg-amber-500,
        .theme-surface .bg-amber-400 {
          color: #050810 !important;
        }
        .theme-surface select,
        .theme-surface input:not([type="range"]):not([type="checkbox"]):not([type="radio"]),
        .theme-surface textarea {
          background-color: ${effectiveSurfaceTheme.cardAltHex} !important;
          color: ${effectiveSurfaceTheme.textPrimaryHex} !important;
          border-color: ${effectiveSurfaceTheme.borderHex} !important;
        }
        .theme-surface option {
          background-color: ${effectiveSurfaceTheme.cardHex};
          color: ${effectiveSurfaceTheme.textPrimaryHex};
        }
        `
            : ''
        }
      `}</style>
      )}

      {/* Centered Non-Interactive Transparent-HUD Watermark (App View Only) */}
      {siteView !== 'marketing' && showThemeWatermark && (
        <div
          className="fixed inset-0 pointer-events-none flex items-center justify-center z-0 overflow-hidden"
          style={{ opacity: activeTheme.watermarkAlpha }}
          aria-hidden="true"
        >
          {renderThemeWatermarkSvg(activeTheme.id, 'w-[460px] h-[460px] max-w-[90vw] max-h-[90vh]')}
        </div>
      )}

      {siteView === 'marketing' ? (
        <MarketingWebsite
          activeSubpage={marketingSubpage}
          onSelectSubpage={(page) => {
            setMarketingSubpage(page);
            try {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              const targetUrl = page === 'vault' ? '/' : `/?view=${page}`;
              window.history.pushState({}, '', targetUrl);
            } catch {}
          }}
          onLaunchWebApp={(initialTab) => {
            if (initialTab) setActiveTab(initialTab);
            setSiteView('app');
            try {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              const slug =
                initialTab === 'battle_log'
                  ? 'logs'
                  : initialTab === 'presets'
                  ? 'teams'
                  : initialTab || 'teams';
              window.history.pushState({}, '', `/?view=${slug}`);
            } catch {}
          }}
          onOpenMembershipModal={() => setShowMembershipModal(true)}
          webScreenName={webScreenName}
          onChangeWebScreenName={setWebScreenName}
          webMembershipTier={webMembershipTier}
          activeTheme={marketingTheme}
          showThemeWatermark={isWebSignedIn ? showThemeWatermark : true}
          isSignedIn={isWebSignedIn}
          onApplySyncedTheme={(tid, wm) => {
            const norm = normalizeAppThemeId(tid);
            setAppThemeId(norm);
            try {
              localStorage.setItem('gbl_app_theme_id', norm);
            } catch {}
            if (typeof wm === 'boolean') {
              setShowThemeWatermark(wm);
              try {
                localStorage.setItem('gbl_show_theme_watermark', String(wm));
              } catch {}
            }
          }}
          onVaultLogout={() => {
            handleLogoutCloudVault();
          }}
          onVaultSessionRestored={(sn, tok) => {
            if (sn) setWebScreenName(sn);
            if (tok) setWebSessionToken(tok);
            runUnifiedD1VaultSync({ silent: true, trainerOverride: sn, sessionOverride: tok });
          }}
        />
      ) : (
        <>
      {/* DVR-Style Sticky Companion Header, Account Drawer & Workspace Strip */}
      <CompanionShell
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        appCombatMode={appCombatMode}
        onToggleCombatMode={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
        activeTheme={activeTheme}
        appThemeId={appThemeId}
        onChangeThemeId={handleSetAppThemeId}
        showThemeWatermark={showThemeWatermark}
        onToggleWatermark={() => handleSetShowThemeWatermark(!showThemeWatermark)}
        onGoHome={() => {
          setSiteView('marketing');
          setMarketingSubpage('home');
          try {
            window.history.pushState({}, '', '/?view=home');
          } catch {}
        }}
        onOpenDvrVault={() => {
          setSiteView('marketing');
          setMarketingSubpage('vault');
          try {
            window.history.pushState({}, '', '/');
          } catch {}
        }}
        webMembershipTier={webMembershipTier}
        webMembershipEmail={webClaimEmail}
        webSessionToken={webSessionToken}
        cloudSyncTrainerName={webScreenName}
        onChangeCloudSyncTrainerName={(name) => {
          setWebScreenName(name);
          try {
            localStorage.setItem('gbl_web_screen_name_v700', name);
          } catch {}
        }}
        vaultSyncPasswordInput={vaultSyncPasswordInput}
        onChangeVaultSyncPasswordInput={setVaultSyncPasswordInput}
        vaultSyncHasPassword={vaultSyncHasPassword}
        isSyncingCloud={isSyncingCloud}
        lastCloudSyncStatus={lastCloudSyncStatus}
        onTriggerManualD1Sync={() => runUnifiedD1VaultSync({ forceFullPull: true })}
        onSetOrSignInVaultPassword={handleSetOrSignInVaultPassword}
        onOpenMembershipModal={() => setShowMembershipModal(true)}
        onLogoutCloudVault={handleLogoutCloudVault}
        currentUserElo={currentUserElo}
        onChangeCurrentUserElo={handleUpdateCurrentUserElo}
        onCopyDeltaBundle={() => {
          const bundle = JSON.stringify(
            {
              schemaVersion: 2,
              exportedAt: Date.now(),
              deviceId,
              teamPresets: presets,
              battleLogs,
              deletedLogIds
            },
            null,
            2
          );
          navigator.clipboard.writeText(bundle);
          setLastCloudSyncStatus('Delta Sync Bundle copied to clipboard!');
        }}
        onOpenImportBundleModal={() => {
          setImportBundleText('');
          setShowImportBundleModal(true);
        }}
        presetsCount={gblPresets.length + show6Presets3.length}
        battleLogsCount={gblBattleLogs.length + show6BattleLogs.length}
        builtPokemonCount={builtPokemonRoster.length}
        isDrawerOpen={isAccountDrawerOpen}
        onToggleDrawer={setIsAccountDrawerOpen}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 md:p-6">
        {startBattleToast && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-sky-950/90 border border-sky-400/60 shadow-lg text-xs font-bold text-sky-200 flex items-center justify-between gap-2">
            <span>{startBattleToast}</span>
            <button
              type="button"
              onClick={() => setStartBattleToast(null)}
              className="text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
          </div>
        )}
        {/* Interactive Quick Undo Toast Banner */}
        {undoBanner && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-950/90 border border-amber-400/60 shadow-lg flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-amber-200">{undoBanner.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const fn = undoBanner.onUndo;
                  setUndoBanner(null);
                  fn();
                }}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition"
              >
                ♻️ UNDO
              </button>
              <button
                type="button"
                onClick={() => setUndoBanner(null)}
                className="px-2 py-1 text-slate-400 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: CUSTOM GBL TEAM PRESETS & SHOW 6 TEAMS / DUAL BUILDERS HUB
           ========================================================================= */}
        {activeTab === 'presets' && (
          <div className="space-y-6">
            {/* =====================================================================
                SHOW 6 MODE HUB: SAVED TEAMS OF 6 + DUAL SHOW 6 TEAM BUILDERS
               ===================================================================== */}
            {appCombatMode === 'show6' && (
              <div className="space-y-6">
                {/* Section A: Saved My Show 6 Rosters & Saved Opponent Show 6 Rosters (Teams of 6) */}
                <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 shadow-2xl space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      {renderBattleFrontierLogo(28)}
                      <div>
                        <h2 className="text-lg font-extrabold text-white flex items-center gap-2 flex-wrap">
                          <span>Saved My Show 6 Rosters (Teams of 6)</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold">
                            {show6Rosters6.length} My Rosters
                          </span>
                        </h2>
                        <p className="text-xs text-slate-400">
                          Load any saved Team of 6 into the 6v6 Pick-3 Optimizer, or click <strong>✎ Edit / Suggest</strong> to optimize individual slots with alternate Pokémon &amp; moveset recommendations!
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowTeamsTrashModal(true)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition"
                        title="Open Show 6 Trash Bin (Separate from Standard GBL Trash)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Show 6 Trash ({deletedTeamsTrash.length + show6DeletedRostersTrash.length})</span>
                      </button>
                      <input
                        type="text"
                        value={show6NewRosterName}
                        onChange={(e) => setShow6NewRosterName(e.target.value)}
                        placeholder="My Roster Name (e.g. GL Show 6 Core)"
                        className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveMy6AsRosterPreset()}
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-lg transition shrink-0"
                      >
                        💾 Save My 6
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {show6Rosters6.map((roster) => {
                      const isSel = roster.id === selectedShow6Roster6Id;
                      return (
                        <div
                          key={roster.id}
                          className={`p-4 rounded-xl border transition flex flex-col justify-between gap-3 ${
                            isSel
                              ? 'bg-amber-500/10 border-amber-400/70 shadow-lg'
                              : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-extrabold text-sm text-white block">{roster.name}</span>
                              <span className="text-[10px] font-mono text-amber-300">{roster.league}</span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedShow6Roster6Id(roster.id);
                                  const names = roster.pokemon.map((p) => p.name);
                                  setShow6Pick3League(roster.league);
                                  setShow6My6(names);
                                  handleRunShow6Pick3Optimizer(roster.league, names, show6Opponent6);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/60 text-sky-200 text-[11px] font-bold transition"
                              >
                                ⚡ Load 6
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwapShow6RosterSide(roster, 'MY')}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[11px] font-bold transition"
                                title="Swap / Copy this My Show 6 Team to Opponent Show 6 Teams & load into Simulator"
                              >
                                ⇄ Swap My/Opp
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShow6ModalCloneTargetLeague(roster.league);
                                  openShow6RosterEditor(roster, 'MY');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold transition"
                                title="Edit Pick-6 Team, Suggest Upgrades, or Clone / Cross-Mode Copy inside the Editor"
                              >
                                ✎ Edit / Clone
                              </button>
                              {show6Rosters6.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteShow6Roster6(roster, 'MY')}
                                  className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold"
                                  title="Delete My Roster of 6"
                                >
                                  🗑️
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {roster.pokemon.slice(0, 6).map((m, idx) => (
                              <div
                                key={`${roster.id}-${idx}`}
                                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                              >
                                <span className="font-bold text-white block truncate">
                                  #{idx + 1} {m.name}
                                </span>
                                <span className="text-[9.5px] text-slate-400 font-mono block truncate">
                                  {m.fastMove} • {m.chargedMove1}/{m.chargedMove2}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Saved Opponent Show 6 Rosters (Teams of 6) */}
                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                          <span>⚔️ Saved Opponent Show 6 Rosters (Teams of 6)</span>
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[10px] font-bold">
                            {show6OpponentRosters6.length} Opponent Rosters
                          </span>
                        </h3>
                        <p className="text-xs text-slate-400">
                          Store tournament opponents&apos; Pick-6 teams to quickly load into the 6v6 Pick-3 Simulator and constrain Live Overlay AI backline predictions!
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="text"
                          value={show6NewOppRosterName}
                          onChange={(e) => setShow6NewOppRosterName(e.target.value)}
                          placeholder="Opponent Name / Scouting Tag..."
                          className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveOpp6AsRosterPreset()}
                          className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-extrabold text-xs shadow-lg transition shrink-0"
                        >
                          💾 Save Opp 6
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {show6OpponentRosters6.map((oppRoster) => {
                        const isSelOpp = oppRoster.id === selectedShow6OppRoster6Id;
                        return (
                          <div
                            key={oppRoster.id}
                            className={`p-4 rounded-xl border transition flex flex-col justify-between gap-3 ${
                              isSelOpp
                                ? 'bg-rose-500/10 border-rose-400/70 shadow-lg'
                                : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="font-extrabold text-sm text-white block">{oppRoster.name}</span>
                                <span className="text-[10px] font-mono text-rose-300">{oppRoster.league}</span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedShow6OppRoster6Id(oppRoster.id);
                                    const names = oppRoster.pokemon.map((p) => p.name);
                                    setShow6Pick3League(oppRoster.league);
                                    setShow6Opponent6(names);
                                    handleRunShow6Pick3Optimizer(oppRoster.league, show6My6, names);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-200 text-[11px] font-bold transition"
                                >
                                  ⚡ Load Opp 6
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSwapShow6RosterSide(oppRoster, 'OPP')}
                                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 text-[11px] font-bold transition"
                                  title="Swap / Copy this Opponent Show 6 Team to My Show 6 Teams & load into Simulator"
                                >
                                  ⇄ Swap My/Opp
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShow6ModalCloneTargetLeague(oppRoster.league);
                                    openShow6RosterEditor(oppRoster, 'OPP');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold transition"
                                  title="Edit Opponent Pick-6 Team, Suggest Upgrades, or Clone / Cross-Mode Copy inside the Editor"
                                >
                                  ✎ Edit / Clone
                                </button>
                                {show6OpponentRosters6.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteShow6Roster6(oppRoster, 'OPP')}
                                    className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold"
                                    title="Delete Opponent Roster of 6"
                                  >
                                    🗑️
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {oppRoster.pokemon.slice(0, 6).map((m, idx) => (
                                <div
                                  key={`${oppRoster.id}-${idx}`}
                                  className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                                >
                                  <span className="font-bold text-white block truncate">
                                    #{idx + 1} {m.name}
                                  </span>
                                  <span className="text-[9.5px] text-slate-400 font-mono block truncate">
                                    {m.fastMove} • {m.chargedMove1}/{m.chargedMove2}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Section B: Dual Show 6 Team Builders Card */}
                <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 shadow-2xl space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {renderBattleFrontierLogo(22)}
                        <h3 className="text-lg font-extrabold text-white">
                          Show 6 Dual Team Builders (6v6 Pick-3 Optimizer &amp; Blind Show-6 Meta Roster Builder)
                        </h3>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Switch between <strong>Builder 1 (6v6 Matchup Pick-3 Optimizer)</strong> when you know your opponent&apos;s 6 Pokémon and <strong>Builder 2 (Blind Show 6 Meta Roster Builder)</strong> to construct your optimal 6-Pokémon tournament roster before knowing opponents.
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800 text-xs font-extrabold shrink-0">
                      <button
                        type="button"
                        onClick={() => setShow6ActiveBuilderTab('pick3')}
                        className={`px-3.5 py-2 rounded-lg transition ${
                          show6ActiveBuilderTab === 'pick3'
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        ⚔️ Builder 1: 6v6 Pick-3 Optimizer
                      </button>
                      <button
                        type="button"
                        onClick={() => setShow6ActiveBuilderTab('blind6')}
                        className={`px-3.5 py-2 rounded-lg transition ${
                          show6ActiveBuilderTab === 'blind6'
                            ? 'bg-sky-500 text-slate-950 shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        🌐 Builder 2: Blind Show 6 Meta Builder
                      </button>
                    </div>
                  </div>

                  {/* ===============================================================
                      BUILDER 1: 6v6 MATCHUP PICK-3 OPTIMIZER (Mode 1)
                     =============================================================== */}
                  {show6ActiveBuilderTab === 'pick3' && (
                    <div className="space-y-5">
                      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-slate-300 space-y-0.5">
                          <div className="font-bold text-amber-300">
                            🎯 Mode 1 Rules: Unknown Opponent Movesets + Simulated Best Movesets for Your 6 + Viability Weighting
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Opponent movesets are treated as unknown using the exact Team Builder weighting (75% PvPoke default + 25% alternate moveset combinations). Simulates the highest-BR movesets for your 6 Pokémon, weights all 120 opponent 3-Pokémon teams by viability, and recommends the <strong>Top 3 ABB</strong>, <strong>Top 3 ABC</strong>, and <strong>Top 3 Duo-Core</strong> teams for both You and Your Opponent!
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <select
                            value={show6Pick3League}
                            onChange={(e) => {
                              const nextLg = e.target.value as LeagueType;
                              setShow6Pick3League(nextLg);
                              const def = getDefaultShow6RosterNames(nextLg);
                              setShow6My6(def.my6);
                              setShow6Opponent6(def.opp6);
                              handleRunShow6Pick3Optimizer(nextLg, def.my6, def.opp6);
                            }}
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                          >
                            {enabledShow6Leagues.map((lg) => (
                              <option key={lg} value={lg}>
                                {formatLeagueDisplayLabel(lg)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleFlipActiveMy6AndOpp6}
                            className="px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/50 text-purple-200 font-extrabold text-xs transition"
                            title="Swap Active My 6 and Opponent 6 in the 6v6 Simulator"
                          >
                            ⇄ Flip My 6 / Opp 6
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRunShow6Pick3Optimizer()}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-lg transition"
                          >
                            ⚡ Simulate 14,400 Lineups
                          </button>
                        </div>
                      </div>

                      {/* Most Likely Meta Opponent 6 of Each Format Quick-Loader Panel */}
                      <div className="p-4 rounded-xl bg-slate-950/90 border border-rose-500/35 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-extrabold text-rose-300 flex items-center gap-1.5">
                              <span>🔥 Most Likely Meta Opponent Team (6) of Each Format</span>
                              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-mono">
                                Top Cores + Weighted Meta Usage
                              </span>
                            </span>
                            <p className="text-[11px] text-slate-400">
                              Synthesized from each format&apos;s #1/#2 BF Common Cores + highest-usage tournament Pokémon (≤1 Mega, Species Clause enforced). Click any format below to load its Most Likely Opponent 6 into the simulator!
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowMostLikelyOpp6FormatsBar((prev) => !prev)}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300"
                          >
                            {showMostLikelyOpp6FormatsBar ? 'Hide Format Cards ▲' : 'Show Format Cards ▼'}
                          </button>
                        </div>

                        {showMostLikelyOpp6FormatsBar && (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            {mostLikelyOpponent6ByFormat.map((fmt) => {
                              const isActiveFmt = fmt.league === show6Pick3League;
                              return (
                                <div
                                  key={fmt.league}
                                  className={`p-3 rounded-xl border transition flex flex-col justify-between gap-2 ${
                                    isActiveFmt
                                      ? 'bg-rose-500/10 border-rose-400/70 shadow-md'
                                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-extrabold text-white">{fmt.shortLabel}</span>
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-[9.5px] font-bold">
                                        Avg {fmt.avgUsagePct}% Usage
                                      </span>
                                    </div>
                                    {fmt.featuredCores.length > 0 && (
                                      <div className="text-[10px] font-mono text-rose-300 truncate">
                                        🔥 {fmt.featuredCores[0]}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap gap-1 pt-1">
                                      {fmt.pokemonNames.map((mon, mIdx) => (
                                        <span
                                          key={`${fmt.league}-${mIdx}-${mon}`}
                                          className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-200"
                                        >
                                          #{mIdx + 1} {mon}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShow6Pick3League(fmt.league);
                                        setShow6Opponent6(fmt.pokemonNames);
                                        handleRunShow6Pick3Optimizer(fmt.league, show6My6, fmt.pokemonNames);
                                        setStartBattleToast(
                                          `🔥 Loaded Most Likely ${fmt.shortLabel} Opponent 6 (${fmt.pokemonNames.slice(0, 3).join('/')}...)!`
                                        );
                                        setTimeout(() => setStartBattleToast(null), 2400);
                                      }}
                                      className="flex-1 py-1.5 px-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-extrabold text-[10.5px] transition shadow"
                                    >
                                      ⚡ Load as Opp 6
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSaveOpp6AsRosterPreset(
                                          `Meta Opp 6: ${fmt.shortLabel}`,
                                          fmt.members,
                                          fmt.league
                                        )
                                      }
                                      className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-200 font-bold text-[10.5px] transition"
                                      title="Save this Format's Most Likely Opponent 6 to Saved Opponent Rosters"
                                    >
                                      💾 Save
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 6v6 Roster Entry Grid: Your 6 vs Opponent's 6 */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Your 6 Pokémon */}
                        <div className="p-4 rounded-xl bg-slate-950/80 border border-sky-500/40 space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                              🛡️ Your 6 Pokémon (Best Movesets Auto-Simulated)
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openActiveBuilderRosterEditor('MY')}
                                className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                ✎ Edit &amp; Suggest Upgrades/Moves
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const def = getDefaultShow6RosterNames(show6Pick3League);
                                  setShow6My6(def.my6);
                                  handleRunShow6Pick3Optimizer(show6Pick3League, def.my6, show6Opponent6);
                                }}
                                className="text-[10px] font-bold text-sky-300 hover:underline"
                              >
                                Load League Template
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {show6My6.map((val, idx) => {
                              const isFocused =
                                show6SlotAutocomplete?.group === 'my6' && show6SlotAutocomplete.idx === idx;
                              const sugs = isFocused
                                ? getPokemonAutocompleteSuggestions(val, show6Pick3League, 8)
                                : [];
                              const simMember = show6Pick3Result?.my6SimulatedBestMoves[idx];
                              return (
                                <div key={`my6-${idx}`} className="relative space-y-1">
                                  <label className="block text-[10px] font-bold text-slate-400">
                                    My Slot #{idx + 1}
                                  </label>
                                  <input
                                    type="text"
                                    value={val}
                                    onFocus={() => setShow6SlotAutocomplete({ group: 'my6', idx })}
                                    onChange={(e) => {
                                      const next = [...show6My6];
                                      next[idx] = e.target.value;
                                      setShow6My6(next);
                                      setShow6SlotAutocomplete({ group: 'my6', idx });
                                    }}
                                    onBlur={() =>
                                      setTimeout(() => {
                                        setShow6SlotAutocomplete((prev) =>
                                          prev?.group === 'my6' && prev.idx === idx ? null : prev
                                        );
                                      }, 160)
                                    }
                                    className="w-full bg-slate-900 border border-slate-700 focus:border-sky-400 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                                    placeholder={`My Pokémon #${idx + 1}`}
                                  />
                                  {simMember && (
                                    <div className="text-[9.5px] font-mono text-emerald-300 truncate">
                                      ✨ {simMember.fastMove} + {simMember.chargedMove1}/{simMember.chargedMove2}
                                      {resolveMegaPlusMove(simMember.name, show6Pick3League) ? ` [+ ${resolveMegaPlusMove(simMember.name, show6Pick3League)}]` : ''}
                                    </div>
                                  )}
                                  {isFocused && sugs.length > 0 && (
                                    <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-44 overflow-y-auto rounded-xl bg-slate-900 border border-sky-400 shadow-2xl divide-y divide-slate-800">
                                      {sugs.map((opt) => (
                                        <button
                                          key={opt.name}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            const next = [...show6My6];
                                            next[idx] = opt.name;
                                            setShow6My6(next);
                                            setShow6SlotAutocomplete(null);
                                            handleRunShow6Pick3Optimizer(show6Pick3League, next, show6Opponent6);
                                          }}
                                          className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-white hover:bg-sky-500/25 flex items-center justify-between gap-2"
                                        >
                                          <span className="flex items-center gap-1.5 min-w-0">
                                            <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                            <span className="truncate">{opt.name}</span>
                                          </span>
                                          <span className="text-[9px] font-mono text-sky-300 shrink-0">CP {opt.cp}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Opponent's 6 Pokémon */}
                        <div className="p-4 rounded-xl bg-slate-950/80 border border-amber-500/40 space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                              ⚔️ Opponent&apos;s 6 Pokémon (Constrains Live Overlay AI)
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const metaOpp = getMostLikelyMetaOpponent6ForFormat(show6Pick3League);
                                  setShow6Opponent6(metaOpp.pokemonNames);
                                  handleRunShow6Pick3Optimizer(show6Pick3League, show6My6, metaOpp.pokemonNames);
                                  setStartBattleToast(`🔥 Loaded Most Likely ${metaOpp.shortLabel} Opponent 6!`);
                                  setTimeout(() => setStartBattleToast(null), 2200);
                                }}
                                className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30"
                                title="Load the Most Likely Meta Opponent 6 for the selected league format"
                              >
                                🔥 Most Likely Meta Opp 6
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveOpp6AsRosterPreset()}
                                className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30"
                              >
                                💾 Save Opp 6
                              </button>
                              <button
                                type="button"
                                onClick={() => openActiveBuilderRosterEditor('OPP')}
                                className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                ✎ Edit Opp 6
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {show6Opponent6.map((val, idx) => {
                              const isFocused =
                                show6SlotAutocomplete?.group === 'opp6' && show6SlotAutocomplete.idx === idx;
                              const sugs = isFocused
                                ? getPokemonAutocompleteSuggestions(val, show6Pick3League, 8)
                                : [];
                              return (
                                <div key={`opp6-${idx}`} className="relative space-y-1">
                                  <label className="block text-[10px] font-bold text-slate-400">
                                    Opp Slot #{idx + 1}
                                  </label>
                                  <input
                                    type="text"
                                    value={val}
                                    onFocus={() => setShow6SlotAutocomplete({ group: 'opp6', idx })}
                                    onChange={(e) => {
                                      const next = [...show6Opponent6];
                                      next[idx] = e.target.value;
                                      setShow6Opponent6(next);
                                      setShow6SlotAutocomplete({ group: 'opp6', idx });
                                    }}
                                    onBlur={() =>
                                      setTimeout(() => {
                                        setShow6SlotAutocomplete((prev) =>
                                          prev?.group === 'opp6' && prev.idx === idx ? null : prev
                                        );
                                      }, 160)
                                    }
                                    className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                                    placeholder={`Opp Pokémon #${idx + 1}`}
                                  />
                                  <div className="text-[9.5px] font-mono text-amber-300/90 truncate">
                                    🎲 Unknown Moves (75%/25% Wtd)
                                  </div>
                                  {isFocused && sugs.length > 0 && (
                                    <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-44 overflow-y-auto rounded-xl bg-slate-900 border border-amber-400 shadow-2xl divide-y divide-slate-800">
                                      {sugs.map((opt) => (
                                        <button
                                          key={opt.name}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            const next = [...show6Opponent6];
                                            next[idx] = opt.name;
                                            setShow6Opponent6(next);
                                            setShow6SlotAutocomplete(null);
                                            handleRunShow6Pick3Optimizer(show6Pick3League, show6My6, next);
                                          }}
                                          className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-white hover:bg-amber-500/25 flex items-center justify-between gap-2"
                                        >
                                          <span className="flex items-center gap-1.5 min-w-0">
                                            <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                            <span className="truncate">{opt.name}</span>
                                          </span>
                                          <span className="text-[9px] font-mono text-amber-300 shrink-0">CP {opt.cp}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Pick-3 Simulation Results: Opponent Most Likely Teams (by Archetype or Top 6) + Your 3 ABB, 3 ABC, 3 Duo-Core Options */}
                      {show6Pick3Result && (
                        <div className="space-y-5">
                          {/* Most Likely Opponent 3-Pokemon Lineups Panel (Supports Both Archetype Breakdown ABB/ABC/Duo AND Overall Top 6) */}
                          <div className="p-4 rounded-xl bg-slate-950/90 border border-amber-500/35 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                              <div>
                                <span className="text-xs font-extrabold text-amber-300 block">
                                  📊 Most Likely Opponent Pick-3 Teams from Opponent&apos;s 6 (Weighted by Viability, Meta Usage &amp; Common Cores)
                                </span>
                                <span className="text-[10.5px] font-mono text-slate-400">
                                  {show6Pick3Result.totalMatchupsSimulated.toLocaleString()} ordered 3v3 matchups simulated in {show6Pick3Result.elapsedMs}ms
                                </span>
                              </div>
                              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[10.5px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => setShow6OppLineupViewMode('archetypes')}
                                  className={`px-2.5 py-1 rounded-md transition ${
                                    show6OppLineupViewMode === 'archetypes'
                                      ? 'bg-amber-500 text-slate-950 font-extrabold'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  🎯 By Format Archetype (3 ABB / 3 ABC / 3 Duo)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShow6OppLineupViewMode('top6')}
                                  className={`px-2.5 py-1 rounded-md transition ${
                                    show6OppLineupViewMode === 'top6'
                                      ? 'bg-amber-500 text-slate-950 font-extrabold'
                                      : 'text-slate-400 hover:text-white'
                                  }`}
                                >
                                  🏆 Top 6 Overall Viable Trios
                                </button>
                              </div>
                            </div>

                            {show6OppLineupViewMode === 'archetypes' ? (
                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                                {(
                                  [
                                    {
                                      title: 'Opponent Top 3 ABB Trios',
                                      subtitle: 'Opp Lead A covers shared B1/B2 backline',
                                      badgeCls: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
                                      items: show6Pick3Result.oppTop3AbbTeams || []
                                    },
                                    {
                                      title: 'Opponent Top 3 ABC Trios',
                                      subtitle: 'Opp Balanced Lead / Swap / Closer',
                                      badgeCls: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
                                      items: show6Pick3Result.oppTop3AbcTeams || []
                                    },
                                    {
                                      title: 'Opponent Top 3 Duo-Core Trios',
                                      subtitle: 'Opp Reciprocal Core + Safe Swap Pivot',
                                      badgeCls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
                                      items: show6Pick3Result.oppTop3DuoTeams || []
                                    }
                                  ] as const
                                ).map((oppGroup) => (
                                  <div
                                    key={oppGroup.title}
                                    className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2"
                                  >
                                    <div className="border-b border-slate-800 pb-1.5">
                                      <h5 className="font-extrabold text-xs text-white">{oppGroup.title}</h5>
                                      <p className="text-[10px] text-slate-400">{oppGroup.subtitle}</p>
                                    </div>
                                    <div className="space-y-2">
                                      {oppGroup.items.map((oppLineup, idx) => (
                                        <div
                                          key={oppLineup.id}
                                          className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90 space-y-1.5 text-xs"
                                        >
                                          <div className="flex items-center justify-between gap-1.5">
                                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold border ${oppGroup.badgeCls}`}>
                                              Opp #{idx + 1} {oppLineup.archetype}
                                            </span>
                                            <div className="flex items-center gap-1 font-mono text-[10px]">
                                              <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                                                Score {oppLineup.viabilityScore}
                                              </span>
                                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-extrabold">
                                                {oppLineup.viabilityWeightPct.toFixed(1)}% Wt
                                              </span>
                                            </div>
                                          </div>
                                          <div className="font-bold text-white text-[11.5px]">
                                            1. {oppLineup.lead} <span className="text-slate-500">/</span> 2. {oppLineup.swap}{' '}
                                            <span className="text-slate-500">/</span> 3. {oppLineup.closer}
                                          </div>
                                          <div className="text-[10px] text-slate-400 leading-snug">
                                            {oppLineup.rationale}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const members: TeamMember[] = oppLineup.names.map((n, mIdx) => {
                                                const rec = getRecommendedMovesForPokemon(n, show6Pick3League);
                                                return {
                                                  id: `p${mIdx + 1}`,
                                                  name: rec?.name || n,
                                                  cp: rec?.cp || 1500,
                                                  fastMove: rec?.fastMove || 'Tackle',
                                                  chargedMove1: rec?.chargedMove1 || 'Body Slam',
                                                  chargedMove2: rec?.chargedMove2 || 'Surf',
                                                  ivs: rec?.defaultIvs
                                                };
                                              });
                                              handleEquipShow6LineupToOverlay(
                                                members,
                                                oppLineup.archetype,
                                                show6Pick3League,
                                                `Opp ${oppLineup.archetype} Score ${oppLineup.viabilityScore}`
                                              );
                                            }}
                                            className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-sky-500/25 border border-slate-700 hover:border-sky-400/50 text-sky-300 font-bold text-[10px] transition"
                                            title="Clone & Equip this Opponent Trio as Your Show 6 Overlay Trio"
                                          >
                                            📋 Clone Trio to My Show 6 Overlay (3)
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {show6Pick3Result.topOpponentViableLineups.slice(0, 6).map((oppLineup, idx) => (
                                  <div
                                    key={`opp-viable-${idx}`}
                                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <span className="font-bold text-white block truncate">
                                          #{idx + 1} {oppLineup.names.join(' / ')}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          Archetype: {oppLineup.archetype} • Score {oppLineup.viabilityScore}
                                        </span>
                                      </div>
                                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono font-extrabold text-[11px] shrink-0">
                                        {oppLineup.viabilityWeightPct.toFixed(1)}% Wt
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 truncate">{oppLineup.rationale}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 3 Options per Team Type for YOU: Top 3 ABB, Top 3 ABC, Top 3 Duo-Core */}
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            {(
                              [
                                {
                                  title: 'Your Top 3 ABB Lineups',
                                  subtitle: 'Lead A covers shared B1/B2 backline weakness',
                                  badgeColor: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
                                  items: show6Pick3Result.topAbbLineups
                                },
                                {
                                  title: 'Your Top 3 ABC Lineups',
                                  subtitle: 'Balanced triangular coverage core',
                                  badgeColor: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
                                  items: show6Pick3Result.topAbcLineups
                                },
                                {
                                  title: 'Your Top 3 Duo-Core Lineups',
                                  subtitle: 'Reciprocal Core + Pivot Safe Swap',
                                  badgeColor: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
                                  items: show6Pick3Result.topDuoLineups
                                }
                              ] as const
                            ).map((group) => (
                              <div
                                key={group.title}
                                className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3"
                              >
                                <div className="border-b border-slate-800 pb-2">
                                  <h4 className="font-extrabold text-sm text-white">{group.title}</h4>
                                  <p className="text-[10.5px] text-slate-400">{group.subtitle}</p>
                                </div>

                                <div className="space-y-3">
                                  {group.items.map((lineup, idx) => (
                                    <div
                                      key={lineup.id}
                                      className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 transition space-y-2"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${group.badgeColor}`}>
                                          Option #{idx + 1} • {lineup.archetype}
                                        </span>
                                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-extrabold">
                                            Exp BR {lineup.expectedWeightedBr}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                                            Min {lineup.worstCaseBr}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="space-y-1">
                                        {lineup.members.map((m, mIdx) => (
                                          <div
                                            key={`${lineup.id}-m-${mIdx}`}
                                            className="px-2 py-1 rounded bg-slate-950/80 border border-slate-800/80 flex items-center justify-between gap-2 text-[11px]"
                                          >
                                            <span className="font-extrabold text-white truncate">
                                              {mIdx === 0 ? '1. Lead:' : mIdx === 1 ? '2. Swap:' : '3. Closer:'} {m.name}
                                            </span>
                                            <span className="text-[9.5px] font-mono text-sky-300 truncate shrink-0">
                                              {m.fastMove} + {m.chargedMove1}/{m.chargedMove2}
                                              {resolveMegaPlusMove(m.name, show6Pick3League) ? ` [+ ${resolveMegaPlusMove(m.name, show6Pick3League)}]` : ''}
                                            </span>
                                          </div>
                                        ))}
                                      </div>

                                      <div className="text-[10px] text-slate-400 space-y-0.5">
                                        <div className="text-emerald-300 truncate">
                                          ✅ Beats: {lineup.strongestAgainst.slice(0, 2).join(' • ')}
                                        </div>
                                        <div className="text-rose-300 truncate">
                                          ⚠️ Watch: {lineup.dangerLineups.slice(0, 1).join(' • ')}
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleEquipShow6LineupToOverlay(
                                            lineup.members,
                                            lineup.archetype,
                                            show6Pick3League,
                                            `Exp BR ${lineup.expectedWeightedBr}`
                                          )
                                        }
                                        className="w-full py-1.5 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs transition shadow"
                                      >
                                        ⚡ Save &amp; Equip to Show 6 Overlay (Team of 3)
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ===============================================================
                      BUILDER 2: BLIND SHOW 6 META ROSTER BUILDER (Mode 2)
                     =============================================================== */}
                  {show6ActiveBuilderTab === 'blind6' && (
                    <div className="space-y-5">
                      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-slate-300 space-y-0.5">
                          <div className="font-bold text-sky-300">
                            🌐 Mode 2: Blind Show 6 Tournament Roster Optimizer (PvPoke Meta + Limited Cup Ban/Whitelist + Historical Opponents)
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Constructs an optimal 6-Pokémon roster with mutually covering ABB, ABC, and Duo-Core trios before knowing your opponent&apos;s 6. Lock 0–5 core Pokémon, import a Whitelist or Banlist, and weight Expected Historical Pokémon vs. the PvPoke Meta.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={blindShow6League}
                            onChange={(e) => {
                              const nextLg = e.target.value as LeagueType;
                              setBlindShow6League(nextLg);
                              const sampleHist = getDefaultShow6RosterNames(nextLg).opp6;
                              setBlindShow6HistoricalChips(sampleHist);
                              setBlindShow6HistoricalText(sampleHist.join(', '));
                            }}
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                          >
                            {enabledShow6Leagues.map((lg) => (
                              <option key={lg} value={lg}>
                                {formatLeagueDisplayLabel(lg)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleRunBlindShow6Optimizer}
                            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs shadow-lg transition"
                          >
                            ✨ Build Optimal Blind Show 6
                          </button>
                        </div>
                      </div>

                      {/* Lockable Core Slots (0 to 5 Pokémon) */}
                      <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-white">
                            🔒 Lockable Core Slots (Optional: Lock 0 to 5 Pokémon to Build Around)
                          </span>
                          <button
                            type="button"
                            onClick={() => setBlindShow6LockedSlots(['', '', '', '', ''])}
                            className="text-[10px] font-bold text-slate-400 hover:text-white"
                          >
                            Clear Locks
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {blindShow6LockedSlots.map((val, idx) => {
                            const isFocused =
                              show6SlotAutocomplete?.group === 'lock6' && show6SlotAutocomplete.idx === idx;
                            const sugs = isFocused
                              ? getPokemonAutocompleteSuggestions(val, blindShow6League, 8)
                              : [];
                            return (
                              <div key={`lock6-${idx}`} className="relative">
                                <input
                                  type="text"
                                  value={val}
                                  onFocus={() => setShow6SlotAutocomplete({ group: 'lock6', idx })}
                                  onChange={(e) => {
                                    const next = [...blindShow6LockedSlots];
                                    next[idx] = e.target.value;
                                    setBlindShow6LockedSlots(next);
                                    setShow6SlotAutocomplete({ group: 'lock6', idx });
                                  }}
                                  onBlur={() =>
                                    setTimeout(() => {
                                      setShow6SlotAutocomplete((prev) =>
                                        prev?.group === 'lock6' && prev.idx === idx ? null : prev
                                      );
                                    }, 160)
                                  }
                                  placeholder={`Lock Slot #${idx + 1} (Opt)`}
                                  className="w-full bg-slate-900 border border-slate-700 focus:border-sky-400 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                                {isFocused && sugs.length > 0 && (
                                  <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-44 overflow-y-auto rounded-xl bg-slate-900 border border-sky-400 shadow-2xl divide-y divide-slate-800">
                                    {sugs.map((opt) => (
                                      <button
                                        key={opt.name}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          const next = [...blindShow6LockedSlots];
                                          next[idx] = opt.name;
                                          setBlindShow6LockedSlots(next);
                                          setShow6SlotAutocomplete(null);
                                        }}
                                        className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-white hover:bg-sky-500/25 flex items-center justify-between gap-2"
                                      >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                          <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                          <span className="truncate">{opt.name}</span>
                                        </span>
                                        <span className="text-[9px] font-mono text-sky-300 shrink-0">CP {opt.cp}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Input Method Selector (Option 2 Text Paste vs Option 3 Interactive Chip Picker) + Cup Filter + Historical Weight */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Left: Cup Rules (Open / Whitelist / Banlist — Persisted Per League + Clear Option) */}
                        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-extrabold text-purple-300 block">
                                🛡️ Limited Meta Filter (Persisted Per League: {formatLeagueDisplayLabel(blindShow6League).split(' ')[0]})
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Saved for {formatLeagueDisplayLabel(blindShow6League)}: <strong>{activeLeagueWhitelistChips.length} Whitelisted</strong> • <strong>{activeLeagueBanlistChips.length} Banned</strong>
                              </span>
                            </div>
                            {/* User's Clarifying Answer #3: Method Selector between Text Paste and Chip Picker */}
                            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[10px] font-bold">
                              <button
                                type="button"
                                onClick={() => setBlindShow6InputMethod('text')}
                                className={`px-2 py-1 rounded ${
                                  blindShow6InputMethod === 'text'
                                    ? 'bg-purple-500 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                📝 Text Paste
                              </button>
                              <button
                                type="button"
                                onClick={() => setBlindShow6InputMethod('chips')}
                                className={`px-2 py-1 rounded ${
                                  blindShow6InputMethod === 'chips'
                                    ? 'bg-purple-500 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                🏷️ Chip Picker
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
                            {(['OPEN', 'WHITELIST', 'BANLIST'] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setBlindShow6FilterMode(m)}
                                className={`py-1.5 rounded-lg border transition ${
                                  blindShow6FilterMode === m
                                    ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                                    : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                              >
                                {m === 'OPEN'
                                  ? 'Open Meta'
                                  : m === 'WHITELIST'
                                  ? `Whitelist (${activeLeagueWhitelistChips.length})`
                                  : `Banlist (${activeLeagueBanlistChips.length})`}
                              </button>
                            ))}
                          </div>

                          {/* Per-League Clear Whitelist / Banlist Buttons */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80">
                            <span className="text-[10px] font-mono text-slate-400">
                              Auto-saved for {blindShow6League}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {blindShow6FilterMode !== 'OPEN' && (
                                <button
                                  type="button"
                                  onClick={() => handleClearLeagueFilterList(blindShow6FilterMode)}
                                  className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[10px] font-bold transition"
                                >
                                  🗑️ Clear {blindShow6FilterMode === 'WHITELIST' ? 'Whitelist' : 'Banlist'} ({blindShow6League.split(' ')[0]})
                                </button>
                              )}
                              {(activeLeagueWhitelistChips.length > 0 || activeLeagueBanlistChips.length > 0) && (
                                <button
                                  type="button"
                                  onClick={() => handleClearLeagueFilterList('BOTH')}
                                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-[10px] font-bold transition"
                                >
                                  🧹 Clear Both ({blindShow6League.split(' ')[0]})
                                </button>
                              )}
                            </div>
                          </div>

                          {blindShow6FilterMode !== 'OPEN' && (
                            <div className="space-y-2">
                              {blindShow6InputMethod === 'text' ? (
                                <textarea
                                  rows={3}
                                  value={blindShow6FilterTextDraft}
                                  onChange={(e) => {
                                    const rawVal = e.target.value;
                                    const parsed = parsePokemonListInput(rawVal, blindShow6League);
                                    updateActiveLeagueFilterList(parsed, rawVal);
                                  }}
                                  placeholder={`Paste comma or newline-separated Pokémon for ${blindShow6League} ${blindShow6FilterMode.toLowerCase()} (auto-persisted per league)...`}
                                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono"
                                />
                              ) : (
                                <div className="space-y-2">
                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      value={blindShow6FilterChipQuery}
                                      onChange={(e) => setBlindShow6FilterChipQuery(e.target.value)}
                                      placeholder={`Type Pokémon to add to ${blindShow6League} ${blindShow6FilterMode.toLowerCase()}...`}
                                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                  </div>
                                  {blindShow6FilterChipQuery.trim().length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {getPokemonAutocompleteSuggestions(
                                        blindShow6FilterChipQuery,
                                        blindShow6League,
                                        6
                                      ).map((opt) => (
                                        <button
                                          key={opt.name}
                                          type="button"
                                          onClick={() => {
                                            if (!blindShow6FilterChips.includes(opt.name)) {
                                              const next = [...blindShow6FilterChips, opt.name];
                                              updateActiveLeagueFilterList(next);
                                            }
                                            setBlindShow6FilterChipQuery('');
                                          }}
                                          className="px-2 py-1 rounded-md bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/50 text-purple-200 text-[11px] font-bold"
                                        >
                                          + {opt.name}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {blindShow6FilterChips.map((chip) => (
                                      <span
                                        key={chip}
                                        className="px-2 py-0.5 rounded-full bg-slate-900 border border-purple-400/50 text-purple-200 text-[11px] font-bold inline-flex items-center gap-1"
                                      >
                                        <span>{chip}</span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = blindShow6FilterChips.filter((c) => c !== chip);
                                            updateActiveLeagueFilterList(next);
                                          }}
                                          className="text-slate-400 hover:text-white"
                                        >
                                          ✕
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Right: Expected Historical Pokémon & Weight Slider */}
                        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-emerald-300">
                              📜 Expected Historical Pokémon &amp; Weight Slider
                            </span>
                            <button
                              type="button"
                              onClick={handleImportHistoricalFromShow6Logs}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[10.5px] font-bold"
                            >
                              📥 Pull from Battle Logs
                            </button>
                          </div>

                          {/* Historical vs Meta Weight Slider */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span className="text-sky-300">
                                PvPoke Meta Weight: <strong>{100 - blindShow6HistoricalWeightPct}%</strong>
                              </span>
                              <span className="text-emerald-300">
                                Historical Match Weight: <strong>{blindShow6HistoricalWeightPct}%</strong>
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={blindShow6HistoricalWeightPct}
                              onChange={(e) => setBlindShow6HistoricalWeightPct(Number(e.target.value))}
                              className="w-full accent-emerald-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                            />
                          </div>

                          {blindShow6InputMethod === 'text' ? (
                            <textarea
                              rows={3}
                              value={blindShow6HistoricalText}
                              onChange={(e) => {
                                setBlindShow6HistoricalText(e.target.value);
                                setBlindShow6HistoricalChips(
                                  parsePokemonListInput(e.target.value, blindShow6League)
                                );
                              }}
                              placeholder="Paste expected opponent Pokémon from historical matches (comma or newline separated)..."
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono"
                            />
                          ) : (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={blindShow6HistoricalChipQuery}
                                onChange={(e) => setBlindShow6HistoricalChipQuery(e.target.value)}
                                placeholder="Type Pokémon to add to Expected Historical Opponents..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                              {blindShow6HistoricalChipQuery.trim().length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {getPokemonAutocompleteSuggestions(
                                    blindShow6HistoricalChipQuery,
                                    blindShow6League,
                                    6
                                  ).map((opt) => (
                                    <button
                                      key={opt.name}
                                      type="button"
                                      onClick={() => {
                                        const next = [...blindShow6HistoricalChips, opt.name];
                                        setBlindShow6HistoricalChips(next);
                                        setBlindShow6HistoricalText(next.join(', '));
                                        setBlindShow6HistoricalChipQuery('');
                                      }}
                                      className="px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold"
                                    >
                                      + {opt.name}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                {blindShow6HistoricalChips.map((chip, cIdx) => (
                                  <span
                                    key={`${chip}-${cIdx}`}
                                    className="px-2 py-0.5 rounded-full bg-slate-900 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <span>{chip}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = blindShow6HistoricalChips.filter((_, i) => i !== cIdx);
                                        setBlindShow6HistoricalChips(next);
                                        setBlindShow6HistoricalText(next.join(', '));
                                      }}
                                      className="text-slate-400 hover:text-white"
                                    >
                                      ✕
                                    </button>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Blind Show 6 Generated Roster Result */}
                      {blindShow6Result && (
                        <div className="p-4 rounded-2xl bg-slate-950/90 border border-sky-500/40 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                            <div>
                              <h4 className="font-extrabold text-sm text-white">
                                🏆 Recommended Blind Show 6 Tournament Roster ({blindShow6Result.league})
                              </h4>
                              <p className="text-[11px] text-slate-400">
                                Overall Blended Score: <strong className="text-emerald-300">{blindShow6Result.overallBlendedScore} BR</strong> • {blindShow6Result.eligiblePoolCount} eligible meta species evaluated in {blindShow6Result.elapsedMs}ms
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const members = blindShow6Result.roster.map((r) => r.member);
                                handleSaveMy6AsRosterPreset(
                                  `Blind Show 6 ${blindShow6Result.league.split(' ')[0]}`,
                                  members,
                                  blindShow6Result.league
                                );
                                setShow6Pick3League(blindShow6Result.league);
                                setShow6My6(members.map((m) => m.name));
                              }}
                              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow transition shrink-0"
                            >
                              💾 Save to Show 6 Teams of 6 &amp; Load into 6v6 Optimizer
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {blindShow6Result.roster.map((slot, idx) => (
                              <div
                                key={`blind-slot-${idx}-${slot.member.name}`}
                                className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-extrabold text-xs text-white truncate">
                                    #{idx + 1} {slot.member.name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono text-[10px] font-bold">
                                    Blended {slot.blendedBr}
                                  </span>
                                </div>
                                <div className="text-[10px] font-semibold text-amber-300">
                                  {slot.roleBadge}
                                </div>
                                <div className="text-[10px] font-mono text-slate-300 truncate">
                                  {slot.member.fastMove} + {slot.member.chargedMove1}/{slot.member.chargedMove2}
                                  {resolveMegaPlusMove(slot.member.name, blindShow6Result.league) ? ` [+ ${resolveMegaPlusMove(slot.member.name, blindShow6Result.league)}]` : ''}
                                </div>
                                <div className="text-[9.5px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800">
                                  <span>Meta BR: {slot.metaBr}</span>
                                  <span>Hist BR: {slot.historicalBr}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2 flex-wrap">
                  <Layers className="w-5 h-5 text-sky-400 shrink-0" />
                  <span>
                    {appCombatMode === 'show6'
                      ? 'Show 6 Overlay Trios'
                      : 'Custom GBL Team Presets'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
                    title="Click to switch between Standard GBL (Blind 3) and Show 6 (Battle Frontier)"
                    className={`px-2.5 py-0.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                      appCombatMode === 'show6'
                        ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                        : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/60 text-sky-200'
                    }`}
                  >
                    <span>{appCombatMode === 'show6' ? '🏛️ Show 6 Mode' : '🛡️ GBL Blind 3 Mode'}</span>
                    <ArrowLeftRight className="w-3 h-3 opacity-80" />
                  </button>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Drag cards or use ↑/↓ to reorder teams synced across Android &amp; PC. Add custom coaching notes directly on any Team Card or in the Team Editor.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-emerald-400 font-semibold">
                  <span>✓ {pvPokeSyncStatus}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  onClick={() => {
                    const nextOpen = !showAntiMetaBuilder;
                    setShowAntiMetaBuilder(nextOpen);
                    if (nextOpen && !antiMetaResult) {
                      handleGenerateAntiMetaTeams();
                    }
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${
                    showAntiMetaBuilder
                      ? 'bg-purple-600/25 border-purple-400 text-purple-200 shadow-lg shadow-purple-500/10'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-purple-300'
                  }`}
                  title="Generate Best 5 ABB and Best 5 ABC Anti-Meta Teams featuring 0, 1, or 2 Pokémon"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Anti-Meta Builder</span>
                </button>
                <button
                  onClick={() => setShowTeamsTrashModal(true)}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  title="Restore accidentally deleted team presets"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    Trash (
                    {appCombatMode === 'show6'
                      ? deletedTeamsTrash.length + show6DeletedRostersTrash.length
                      : deletedTeamsTrash.length}
                    )
                  </span>
                </button>
                <button
                  onClick={handleManualPvPokeSync}
                  disabled={isSyncingPvPoke}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  title="Fetch latest PvPoke gamemaster.json + selected league rankings JSONs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPvPoke ? 'animate-spin' : ''}`} />
                  <span>{isSyncingPvPoke ? 'Syncing...' : 'Sync PvPoke'}</span>
                </button>
                <button
                  onClick={openCreatePresetModal}
                  className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-600/25 transition shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Preset</span>
                </button>
              </div>
            </div>

            {/* =====================================================================
                ANTI-META TEAM BUILDER PANEL (Requirements 2a, 2b, 2c)
               ===================================================================== */}
            {showAntiMetaBuilder && (() => {
              const feat1RankRange = parseFeaturedRankRangeQuery(antiMetaFeat1);
              const feat2RankRange = parseFeaturedRankRangeQuery(antiMetaFeat2);
              const feat1Suggestions = feat1RankRange
                ? []
                : getPokemonAutocompleteSuggestions(antiMetaFeat1, antiMetaLeague, 12);
              const feat2Suggestions = feat2RankRange
                ? []
                : getPokemonAutocompleteSuggestions(antiMetaFeat2, antiMetaLeague, 12);

              return (
                <div className="bg-slate-900 border border-purple-500/40 rounded-2xl p-6 shadow-2xl space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Sparkles className="w-5 h-5 text-purple-400" />
                        <h3 className="text-lg font-extrabold text-white">
                          Anti-Meta Team Builder (Best 5 ABB, 5 ABC &amp; 5 Duo-Core Generator)
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px] font-bold">
                          Live PvPoke Rankings Sourced
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Filter by CP Tier (<strong className="text-sky-300">GL / UL / ML / ALL</strong>), multi-select <strong className="text-amber-300">Open + Limited Cups</strong>, and optionally enter <strong className="text-slate-200">0, 1, or 2 Pokémon or Rank Ranges</strong> (e.g. <code className="text-purple-300 font-mono">200-</code>, <code className="text-purple-300 font-mono">-10</code>, <code className="text-purple-300 font-mono">100-200</code>). Generates the <strong className="text-amber-300">Best 5 ABB</strong>, <strong className="text-sky-300">Best 5 ABC</strong>, and <strong className="text-emerald-300">Best 5 Duo-Core</strong> Anti-Meta teams per cup.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowArchetypePlaybook((prev) => !prev)}
                        className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-xs flex items-center gap-1.5 transition"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>{showArchetypePlaybook ? 'Hide Archetype Playbooks' : '📚 Duo-Core / ABC / ABB Playbooks'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateAntiMetaTeams(antiMetaSelectedLeagues)}
                        className="py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 active:scale-95 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-purple-600/25 transition"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          Generate 5 ABB + 5 ABC + 5 Duo-Core
                          {antiMetaSelectedLeagues.length > 1 ? ` (${antiMetaSelectedLeagues.length} Cups)` : ''}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Competitive Archetype Playbooks (Duo-Core, ABC, ABB Strategy Guide) */}
                  {showArchetypePlaybook && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-950/90 border border-slate-800 rounded-xl p-4 text-xs">
                      {(['DUO', 'ABC', 'ABB'] as const).map((archKey) => {
                        const pb = COMPETITIVE_ARCHETYPE_PLAYBOOKS[archKey];
                        const badgeCls =
                          archKey === 'ABB'
                            ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                            : archKey === 'DUO'
                            ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10'
                            : 'text-sky-300 border-sky-500/40 bg-sky-500/10';
                        return (
                          <div key={archKey} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`px-2 py-0.5 rounded font-black text-[10.5px] border ${badgeCls}`}>
                                {pb.title}
                              </span>
                            </div>
                            <p className="text-[11px] font-semibold text-slate-200">{pb.subtitle}</p>
                            <p className="text-[10.5px] text-slate-400 leading-relaxed">{pb.howToPlay}</p>
                            <ul className="space-y-1 text-[10px] text-slate-300 list-disc pl-4">
                              {pb.proTactics.map((pillar, pIdx) => (
                                <li key={pIdx}>{pillar}</li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Step 2a: 2-Row Multi-Select Leagues & Cups + 0, 1, or 2 Featured Pokémon or Rank Range Inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* 2-Row Multi-Select League & Cup Filter */}
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          1. Target Leagues &amp; Cups (Multi-Select)
                        </label>
                        <span className="text-[10px] font-mono text-sky-300 font-bold">
                          {antiMetaSelectedLeagues.length} selected
                        </span>
                      </div>

                      {/* Row 1: GL | UL | ML | ALL */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['GL', 'UL', 'ML', 'ALL'] as const).map((cpTier) => {
                          const isActiveTier = antiMetaSelectedCpTier === cpTier;
                          return (
                            <button
                              key={`am-tier-${cpTier}`}
                              type="button"
                              onClick={() => {
                                setAntiMetaSelectedCpTier(cpTier);
                                const nextVisible = getVisibleAntiMetaCups(
                                  cpTier,
                                  appCombatMode,
                                  enabledGblLeagues,
                                  enabledShow6Leagues
                                );
                                const pruned = antiMetaSelectedLeagues.filter((sel) =>
                                  nextVisible.some((v) => normalizeLeagueName(v) === normalizeLeagueName(sel))
                                );
                                const firstUnlocked = nextVisible.find((v) =>
                                  isAntiMetaLeagueUnlocked(v, webMembershipTier)
                                );
                                const nextSelected: LeagueType[] =
                                  pruned.length > 0
                                    ? pruned
                                    : firstUnlocked
                                    ? [firstUnlocked]
                                    : nextVisible[0]
                                    ? [nextVisible[0]]
                                    : ['GREAT LEAGUE'];
                                setAntiMetaSelectedLeagues(nextSelected);
                                setAntiMetaLeague(nextSelected[0]);
                                if (nextSelected.every((lg) => isAntiMetaLeagueUnlocked(lg, webMembershipTier))) {
                                  handleGenerateAntiMetaTeams(nextSelected, antiMetaFeat1, antiMetaFeat2);
                                }
                              }}
                              className={`py-1.5 rounded-lg text-[11px] font-extrabold border transition ${
                                isActiveTier
                                  ? 'bg-sky-600 text-white border-sky-400 shadow'
                                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              {cpTier}
                            </button>
                          );
                        })}
                      </div>

                      {/* Row 2: Visible Open + Limited Cups (Multi-Select) */}
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                        {getVisibleAntiMetaCups(
                          antiMetaSelectedCpTier,
                          appCombatMode,
                          enabledGblLeagues,
                          enabledShow6Leagues
                        ).map((lgId) => {
                          const norm = normalizeLeagueName(lgId);
                          const shortLbl =
                            norm === 'GREAT LEAGUE'
                              ? 'Open GL'
                              : norm === 'ULTRA LEAGUE'
                              ? 'Open UL'
                              : norm === 'MASTER LEAGUE'
                              ? 'Open ML'
                              : norm === 'MEGA GREAT LEAGUE'
                              ? 'Mega GL'
                              : norm === 'MEGA ULTRA LEAGUE'
                              ? 'Mega UL'
                              : norm === 'MEGA MASTER LEAGUE'
                              ? 'Mega ML'
                              : formatLeagueDisplayLabel(lgId);
                          const isSelected = antiMetaSelectedLeagues.some(
                            (sel) => normalizeLeagueName(sel) === norm
                          );
                          const isLocked = !isAntiMetaLeagueUnlocked(lgId, webMembershipTier);
                          return (
                            <button
                              key={`am-cup-${lgId}`}
                              type="button"
                              onClick={() => {
                                if (isLocked) {
                                  const displayLg = formatLeagueDisplayLabel(lgId);
                                  setShowMembershipModal(true);
                                  setMembershipStatusMsg(
                                    webMembershipTier === 'free'
                                      ? `🔒 ${displayLg} requires Lifetime Supporter ($2) for Ultra League or Legend Pro ($3 Intro / $6 Season) for Limited/Mega Cups!`
                                      : `🏆 ${displayLg} is a Limited/Mega Cup and requires Legend Pro ($3 First-Season Intro / $6 Season Pass)!`
                                  );
                                  return;
                                }
                                let nextSelected: LeagueType[];
                                if (isSelected) {
                                  if (antiMetaSelectedLeagues.length <= 1) {
                                    setStartBattleToast('Keep at least 1 cup selected in Anti-Meta Builder.');
                                    setTimeout(() => setStartBattleToast(null), 1800);
                                    return;
                                  }
                                  nextSelected = antiMetaSelectedLeagues.filter(
                                    (sel) => normalizeLeagueName(sel) !== norm
                                  );
                                } else {
                                  nextSelected = [...antiMetaSelectedLeagues, lgId];
                                }
                                setAntiMetaSelectedLeagues(nextSelected);
                                setAntiMetaLeague(nextSelected[0]);
                                handleGenerateAntiMetaTeams(nextSelected, antiMetaFeat1, antiMetaFeat2);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition border ${
                                isSelected
                                  ? 'bg-purple-600/85 text-white border-purple-300 shadow'
                                  : isLocked
                                  ? 'bg-slate-900/60 text-slate-500 border-slate-800 hover:border-amber-500/40'
                                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                              }`}
                              title={formatLeagueDisplayLabel(lgId)}
                            >
                              <MegaMetaText
                                text={isLocked ? `🔒 ${shortLbl}` : isSelected ? `✓ ${shortLbl}` : shortLbl}
                                iconHeightPx={11}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Featured Pokémon / Rank Range #1 (Optional) */}
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2 relative">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          2. Featured Pokémon or Rank Range #1
                        </label>
                        {antiMetaFeat1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAntiMetaFeat1('');
                              handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, '', antiMetaFeat2);
                            }}
                            className="text-[10px] text-rose-400 hover:text-rose-300 font-bold"
                          >
                            Clear ×
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={antiMetaFeat1}
                        onFocus={() => setAntiMetaDropdownSlot(1)}
                        onBlur={() => setTimeout(() => setAntiMetaDropdownSlot((s) => (s === 1 ? null : s)), 180)}
                        onChange={(e) => {
                          setAntiMetaFeat1(e.target.value);
                          setAntiMetaDropdownSlot(1);
                        }}
                        placeholder="Pokémon or rank range (e.g. Feraligatr, 200-, -10, 100-200)..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[9.5px] text-slate-500">Quick Rank Range:</span>
                        {(['-10', '100-200', '200-'] as const).map((rr) => (
                          <button
                            key={`f1-rr-${rr}`}
                            type="button"
                            onClick={() => {
                              setAntiMetaFeat1(rr);
                              setAntiMetaDropdownSlot(null);
                              handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, rr, antiMetaFeat2);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold border transition ${
                              antiMetaFeat1.trim() === rr
                                ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {rr}
                          </button>
                        ))}
                      </div>
                      {antiMetaDropdownSlot === 1 && feat1Suggestions.length > 0 && (
                        <div className="absolute left-3.5 right-3.5 top-[76px] z-40 max-h-52 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 shadow-2xl divide-y divide-slate-800">
                          {feat1Suggestions.map((opt) => (
                            <button
                              key={opt.name}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setAntiMetaFeat1(opt.name);
                                setAntiMetaDropdownSlot(null);
                                handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, opt.name, antiMetaFeat2);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-slate-800 flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                <span className="font-bold text-white truncate">{opt.name}</span>
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {opt.types.join('/')} • CP {opt.cp}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] text-slate-400">
                        {feat1RankRange
                          ? `Must include: ${feat1RankRange.label}`
                          : antiMetaFeat1.trim()
                          ? `Must include: ${antiMetaFeat1.trim()}`
                          : '0 picked: full league Anti-Meta scan'}
                      </p>
                    </div>

                    {/* Featured Pokémon / Rank Range #2 (Optional) */}
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2 relative">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          3. Featured Pokémon or Rank Range #2
                        </label>
                        {antiMetaFeat2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAntiMetaFeat2('');
                              handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, antiMetaFeat1, '');
                            }}
                            className="text-[10px] text-rose-400 hover:text-rose-300 font-bold"
                          >
                            Clear ×
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={antiMetaFeat2}
                        onFocus={() => setAntiMetaDropdownSlot(2)}
                        onBlur={() => setTimeout(() => setAntiMetaDropdownSlot((s) => (s === 2 ? null : s)), 180)}
                        onChange={(e) => {
                          setAntiMetaFeat2(e.target.value);
                          setAntiMetaDropdownSlot(2);
                        }}
                        placeholder="2nd Pokémon or rank range (e.g. 200-, -10, 100-200)..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[9.5px] text-slate-500">Quick Rank Range:</span>
                        {(['-10', '100-200', '200-'] as const).map((rr) => (
                          <button
                            key={`f2-rr-${rr}`}
                            type="button"
                            onClick={() => {
                              setAntiMetaFeat2(rr);
                              setAntiMetaDropdownSlot(null);
                              handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, antiMetaFeat1, rr);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold border transition ${
                              antiMetaFeat2.trim() === rr
                                ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {rr}
                          </button>
                        ))}
                      </div>
                      {antiMetaDropdownSlot === 2 && feat2Suggestions.length > 0 && (
                        <div className="absolute left-3.5 right-3.5 top-[76px] z-40 max-h-52 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 shadow-2xl divide-y divide-slate-800">
                          {feat2Suggestions.map((opt) => (
                            <button
                              key={opt.name}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setAntiMetaFeat2(opt.name);
                                setAntiMetaDropdownSlot(null);
                                handleGenerateAntiMetaTeams(antiMetaSelectedLeagues, antiMetaFeat1, opt.name);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-slate-800 flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                <span className="font-bold text-white truncate">{opt.name}</span>
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {opt.types.join('/')} • CP {opt.cp}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] text-slate-400">
                        {feat2RankRange
                          ? `Must include: ${feat2RankRange.label}`
                          : antiMetaFeat2.trim()
                          ? `Must include: ${antiMetaFeat2.trim()}`
                          : 'Leave blank for 0 or 1 featured Pokémon'}
                      </p>
                    </div>
                  </div>

                  {/* Step 2b & 2c: Display Best ABB, ABC & Duo-Core Anti-Meta Team Options (Tier-Gated in v7.00, Multi-Cup in v7.43) */}
                  {(() => {
                    const maxPerArch =
                      webMembershipTier === 'pro' || webMembershipTier === 'vip'
                        ? 5
                        : webMembershipTier === 'supporter'
                        ? 2
                        : 1;
                    const isProOrVipTier = webMembershipTier === 'pro' || webMembershipTier === 'vip';
                    const effectiveResults: AntiMetaTeamBuilderResult[] =
                      antiMetaResultsList.length > 0
                        ? antiMetaResultsList
                        : antiMetaResult
                        ? [antiMetaResult]
                        : [];
                    if (effectiveResults.length === 0 || isGeneratingAntiMeta) {
                      const simCupsStr = antiMetaSelectedLeagues.map(formatLeagueDisplayLabel).join(', ');
                      return (
                        <div className="bg-slate-950/90 border border-purple-500/40 rounded-xl p-6 text-center space-y-2 animate-pulse">
                          <div className="text-sm font-extrabold text-purple-300">
                            ⚡ Simulating {simCupsStr} Top-100 Role-Weighted Meta &amp; Alternate Movesets...
                          </div>
                          <div className="text-xs text-slate-400">
                            Evaluating ABB, ABC, and Symmetric Duo-Core lineups against Top 50 Meta Threats &amp; Core Breakers
                          </div>
                        </div>
                      );
                    }
                    const displayedResults: AntiMetaTeamBuilderResult[] =
                      antiMetaResultCupFilter === 'ALL'
                        ? effectiveResults
                        : effectiveResults.filter(
                            (r) => normalizeLeagueName(r.league) === normalizeLeagueName(antiMetaResultCupFilter)
                          );
                    const finalResultsToShow =
                      displayedResults.length > 0 ? displayedResults : effectiveResults;

                    const renderOptionCard = (opt: AntiMetaTeamOption) => {
                      const machBadge = getMachineBrTierInfo(opt.machineAggBr, machineBrThresholds);
                      const leadBadge = getSingleSlotBrTierInfo(opt.leadAggBr, tierThresholds);
                      const swapBadge = getSingleSlotBrTierInfo(opt.safeSwapBr, tierThresholds);
                      const closerBadge = getSingleSlotBrTierInfo(opt.closerBr, tierThresholds);
                      const totalMetaDepth = opt.topMetaTargetsTotal || 50;
                      const anyAltMoves = (opt.altMovesetSlots || []).some((s) => s.isAltMoveset);
                      const optDefaultName = formatAntiMetaDefaultTeamName(opt.league, new Date());

                      return (
                        <div
                          key={opt.id}
                          className="bg-slate-950/90 border border-slate-800 hover:border-sky-500/60 rounded-xl p-4 space-y-3 transition shadow-md"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  opt.archetype === 'ABB'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : opt.archetype === 'DUO'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                }`}
                              >
                                #{opt.rank} {opt.archetype === 'DUO' ? 'DUO-CORE' : opt.archetype}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${machBadge.badgeClass}`}>
                                Core BR {opt.machineAggBr}
                              </span>
                              <span className="text-[10px] text-emerald-400 font-semibold">
                                Beats {opt.topMetaWinsCount}/{totalMetaDepth} Top Meta
                              </span>
                              {anyAltMoves && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-extrabold">
                                  ⚡ Alt Moveset Simmed
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSelectAntiMetaTeamOption(opt)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-[11px] flex items-center gap-1.5 shadow transition shrink-0"
                              title={`Create "${optDefaultName}" and open Edit Team modal`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Use &amp; Edit Team</span>
                            </button>
                          </div>

                          {/* 3 Team Slots */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {opt.pokemon.map((mon, sIdx) => {
                              const roleTag =
                                opt.archetype === 'ABB'
                                  ? sIdx === 0
                                    ? '[A] Lead'
                                    : sIdx === 1
                                    ? '[B1] Bait Swap'
                                    : '[B2] Sweeper'
                                  : opt.archetype === 'DUO'
                                  ? sIdx === 0
                                    ? '[Core 1] Lead'
                                    : sIdx === 1
                                    ? '[Pivot] Safe Swap'
                                    : '[Core 2] Co-Core'
                                  : sIdx === 0
                                  ? '[Lead]'
                                  : sIdx === 1
                                  ? '[Safe Swap]'
                                  : '[Closer]';
                              const roleBr =
                                sIdx === 0 ? opt.leadAggBr : sIdx === 1 ? opt.safeSwapBr : opt.closerBr;
                              const roleBadge =
                                sIdx === 0 ? leadBadge : sIdx === 1 ? swapBadge : closerBadge;
                              const isFeat = opt.featuredNamesIncluded.some(
                                (fn) => fn.toLowerCase() === mon.name.toLowerCase()
                              );
                              const featRankNum = opt.featuredRankMap?.[mon.name];
                              const altInfo = opt.altMovesetSlots?.[sIdx];
                              const isAltMove = Boolean(altInfo?.isAltMoveset);

                              return (
                                <div
                                  key={`${opt.id}-slot-${sIdx}`}
                                  className={`p-2.5 rounded-lg border ${
                                    isFeat
                                      ? 'bg-purple-950/30 border-purple-500/50'
                                      : isAltMove
                                      ? 'bg-amber-950/20 border-amber-500/40'
                                      : 'bg-slate-900/90 border-slate-800'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-bold text-slate-400">{roleTag}</span>
                                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${roleBadge.badgeClass}`}>
                                      {roleBr} BR
                                    </span>
                                  </div>
                                  <div className="font-bold text-xs text-white mt-1 truncate flex items-center gap-1 flex-wrap">
                                    <span>{mon.name}</span>
                                    {isFeat && (
                                      <span className="text-[9px] px-1 rounded bg-purple-500/30 text-purple-200 font-extrabold">
                                        ★ Pick{featRankNum ? ` (#${featRankNum})` : ''}
                                      </span>
                                    )}
                                    {isAltMove && (
                                      <span
                                        className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 font-extrabold"
                                        title={`Standard: ${altInfo?.standardFastMove} + ${altInfo?.standardCharged1}/${altInfo?.standardCharged2}`}
                                      >
                                        {isProOrVipTier
                                          ? `⚡ Alt Moveset${altInfo && altInfo.roleBrDelta > 0 ? ` (+${altInfo.roleBrDelta} BR)` : ''}`
                                          : `🔒 ⚡ Pro Alt Moveset${altInfo && altInfo.roleBrDelta > 0 ? ` (+${altInfo.roleBrDelta} BR)` : ''} Available`}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`text-[10px] truncate mt-0.5 ${
                                      isAltMove && isProOrVipTier ? 'text-amber-300 font-semibold' : 'text-slate-400'
                                    }`}
                                  >
                                    {isAltMove && !isProOrVipTier && altInfo
                                      ? `${altInfo.standardFastMove} • ${altInfo.standardCharged1}/${altInfo.standardCharged2}`
                                      : `${mon.fastMove} • ${mon.chargedMove1}/${mon.chargedMove2}`}
                                    {resolveMegaPlusMove(mon.name, opt.league) ? ` [+ ${resolveMegaPlusMove(mon.name, opt.league)}]` : ''}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Key Wins, Key Threats & Core Breakers Breakdown */}
                          <div className="space-y-1 text-[10px] pt-1.5 border-t border-slate-900">
                            <p className="text-slate-400 leading-relaxed">{opt.synergySummary}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
                              <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-emerald-400 block">
                                  ✅ Key Wins ({opt.topMetaWinsCount}/{totalMetaDepth})
                                </span>
                                <span className="text-slate-300">
                                  {opt.keyMetaTargetsBeaten.length > 0
                                    ? opt.keyMetaTargetsBeaten.slice(0, 4).join(', ')
                                    : 'Balanced field coverage'}
                                </span>
                              </div>
                              <div className="bg-amber-950/25 border border-amber-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-amber-300 block">
                                  ⚠️ Key Threats (Slot 1/2/3 BR)
                                </span>
                                <span className="text-slate-300 font-mono text-[9.5px]">
                                  {opt.keyThreats && opt.keyThreats.length > 0
                                    ? opt.keyThreats.slice(0, 4).join(', ')
                                    : 'No severe lead+backline threats'}
                                </span>
                              </div>
                              <div className="bg-rose-950/25 border border-rose-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-rose-300 block">
                                  🚨 Core Breakers (Slot 1/2/3 BR)
                                </span>
                                <span className="text-slate-300 font-mono text-[9.5px]">
                                  {opt.coreBreakers && opt.coreBreakers.length > 0
                                    ? opt.coreBreakers.slice(0, 4).join(', ')
                                    : 'None (0 in Top 50 Meta)'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div className="space-y-5">
                        {effectiveResults.length > 1 && (
                          <div className="flex items-center gap-1.5 flex-wrap bg-slate-950/75 px-3 py-2 rounded-xl border border-slate-800">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                              Cup Results Filter:
                            </span>
                            <button
                              type="button"
                              onClick={() => setAntiMetaResultCupFilter('ALL')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                                antiMetaResultCupFilter === 'ALL'
                                  ? 'bg-purple-600 text-white border-purple-400'
                                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              🌐 All ({effectiveResults.length} Cups)
                            </button>
                            {effectiveResults.map((resItem) => {
                              const activeFilter =
                                normalizeLeagueName(antiMetaResultCupFilter) ===
                                normalizeLeagueName(resItem.league);
                              return (
                                <button
                                  key={`am-res-pill-${resItem.league}`}
                                  type="button"
                                  onClick={() => setAntiMetaResultCupFilter(resItem.league)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                                    activeFilter
                                      ? 'bg-purple-600 text-white border-purple-400'
                                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                                  }`}
                                >
                                  {formatLeagueDisplayLabel(resItem.league)}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {finalResultsToShow.map((cupRawResult) => {
                          const cupResult = {
                            ...cupRawResult,
                            top5AbbTeams: cupRawResult.top5AbbTeams.slice(0, maxPerArch),
                            top5AbcTeams: cupRawResult.top5AbcTeams.slice(0, maxPerArch),
                            top5DuoTeams: (cupRawResult.top5DuoTeams || []).slice(0, maxPerArch)
                          };
                          const displayedMetaList = cupResult.top50MetaList || cupResult.top25MetaList || [];
                          const duoTeamsList = cupResult.top5DuoTeams || [];
                          const displayCupName = formatLeagueDisplayLabel(cupResult.league);
                          const cupDefaultName = formatAntiMetaDefaultTeamName(cupResult.league, new Date());

                          return (
                            <div key={`am-cup-section-${cupResult.league}`} className="space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 bg-slate-950/70 px-3.5 py-2 rounded-xl border border-slate-800">
                                <span>
                                  Showing <strong className="text-amber-300">Top {cupResult.top5AbbTeams.length} ABB</strong>,{' '}
                                  <strong className="text-sky-300">Top {cupResult.top5AbcTeams.length} ABC</strong> &amp;{' '}
                                  <strong className="text-emerald-300">Top {duoTeamsList.length} Duo-Core</strong> Anti-Meta Teams for{' '}
                                  <strong className="text-white">{displayCupName}</strong>
                                  {cupResult.featuredPokemon.length > 0
                                    ? ` featuring ${cupResult.featuredPokemon.join(' + ')}`
                                    : ' (0 featured picks — full Top-100 role-weighted meta optimization)'}
                                  {' • '}
                                  <span className="text-purple-300">
                                    {cupResult.candidatesEvaluated} trios + {cupResult.movesetCombosSimulated || 0} alt movesets simmed
                                  </span>
                                </span>
                                <span className="text-[11px] text-emerald-400 font-mono">
                                  Default Team Name on Select: &quot;{cupDefaultName}&quot;
                                </span>
                              </div>

                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                {/* Section 1: Best 5 ABB Teams */}
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between border-b border-amber-500/30 pb-2">
                                    <h4 className="text-sm font-extrabold text-amber-300 flex items-center gap-2">
                                      <span>🛡️ Best 5 ABB Anti-Meta Lineups ({displayCupName} · Bait &amp; Sweep)</span>
                                    </h4>
                                    <span className="text-[10px] text-slate-400">
                                      Lead A covers shared B1/B2 weakness
                                    </span>
                                  </div>
                                  {cupResult.top5AbbTeams.map((opt) => renderOptionCard(opt))}
                                </div>

                                {/* Section 2: Best 5 ABC Teams */}
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between border-b border-sky-500/30 pb-2">
                                    <h4 className="text-sm font-extrabold text-sky-300 flex items-center gap-2">
                                      <span>⚔️ Best 5 ABC Anti-Meta Lineups ({displayCupName} · Balanced Core)</span>
                                    </h4>
                                    <span className="text-[10px] text-slate-400">
                                      Diversified Lead / Safe Swap / Closer
                                    </span>
                                  </div>
                                  {cupResult.top5AbcTeams.map((opt) => renderOptionCard(opt))}
                                </div>
                              </div>

                              {/* Section 3: Best 5 Duo-Core Teams */}
                              {duoTeamsList.length > 0 && (
                                <div className="space-y-3 pt-2">
                                  <div className="flex flex-wrap items-center justify-between border-b border-emerald-500/30 pb-2 gap-2">
                                    <h4 className="text-sm font-extrabold text-emerald-300 flex items-center gap-2">
                                      <span>☯️ Best 5 Duo-Core Anti-Meta Lineups ({displayCupName} · Symmetric Yin &amp; Yang Core + Safe Swap)</span>
                                    </h4>
                                    <span className="text-[10px] text-slate-400">
                                      Slot 1 &amp; Slot 3 cover each other&apos;s weaknesses (interchangeable Lead/Co-Core) + Slot 2 Safe Switch
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                    {duoTeamsList.map((opt) => renderOptionCard(opt))}
                                  </div>
                                </div>
                              )}

                              {/* Bottom Card: Top 50 Meta Determined by SilphScope with Meta BR in Parentheses */}
                              <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-4 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h5 className="text-xs font-extrabold text-purple-300 uppercase tracking-wider">
                                    🎯 Top 50 {displayCupName} Meta Determined by SilphScope (Meta Battle Ranking in Parentheses • All 50 Used for Key Wins, Threats &amp; Core Breakers Audit)
                                  </h5>
                                  <span className="text-[10px] text-slate-400">
                                    {cupResult.metaSummaryLabel || 'Built against Top-100 Synthetic Role-Weighted Meta blended with Season Logs'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {displayedMetaList.map((entry) => (
                                    <span
                                      key={`top50-meta-${cupResult.league}-${entry.rank}-${entry.name}`}
                                      className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-200 font-medium"
                                    >
                                      <strong className="text-purple-400 font-mono">#{entry.rank}</strong> {entry.name}{' '}
                                      <span className="text-sky-300 font-mono">
                                        ({entry.metaBr ?? 500} BR • {entry.weightPct}%)
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {!isProOrVipTier && (
                          <div className="bg-indigo-950/60 border border-amber-400/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <h5 className="text-xs font-extrabold text-amber-300">
                                🏆 Unlock All 15 Anti-Meta Teams, Limited Cups &amp; ⚡ Alternate Moveset Role Synthesis
                              </h5>
                              <p className="text-[11px] text-slate-300">
                                {webMembershipTier === 'comp'
                                  ? 'Comp Pass unlocks all leagues & limited cups (1 team per archetype, standard movesets). '
                                  : 'Free tier shows 1 team per archetype (GL/ML) with standard movesets. '}
                                Upgrade to <strong>Lifetime Supporter ($2)</strong> for the 🛡️ Shield Decision HUD + 🧠 Compact AI Coach + Ultra League + 2 teams/archetype + 25 Local DVR + Unlimited Battle Log History, or <strong>Legend Pro ($3 First-Season Intro / $6 Season Pass)</strong> for all 15 teams, Limited/Mega Cups, and ⚡ Alt Movesets!
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowMembershipModal(true)}
                              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shrink-0 transition shadow-lg"
                            >
                              🔑 Unlock Tiers / Enter Key
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* 2-Tier League & Cup Filter Tabs for My Teams (Tier 1: CP Range -> Tier 2: Cup / Format + Old Cups) */}
            {(() => {
              const modeActiveCups = (appCombatMode === 'show6' ? enabledShow6Leagues : enabledGblLeagues).filter(
                (lg) => !isOldCupForMode(lg, appCombatMode)
              );
              const formatCupSubLabel = (lg: string) => {
                const u = lg.trim().toUpperCase();
                if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') return 'Open / Standard';
                const clean = formatLeagueDisplayLabel(lg);
                if (u.startsWith('MEGA ')) return clean;
                if (u.includes('MEGA')) return `Mega ${clean.replace(/\s*\(Mega\)/i, '').trim()}`;
                if (lg === 'Battle Frontier (Spectral)' || u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF Spectral';
                if (lg === 'Battle Frontier (Cauldron)' || u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF Cauldron';
                if (lg === 'Battle Frontier (Master)' || u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF Master';
                return clean;
              };
              const sortTierCups = (cups: string[]) =>
                [...cups].sort((a, b) => {
                  const rank = (x: string) => {
                    const u = x.trim().toUpperCase();
                    if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') return 0;
                    if (u.includes('MEGA')) return 1;
                    return 2;
                  };
                  const ra = rank(a);
                  const rb = rank(b);
                  return ra !== rb ? ra - rb : a.localeCompare(b);
                });

              const tier1Options: Array<{ key: 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER'; label: string; count: number }> = [
                { key: 'ALL', label: 'All Leagues', count: presets.length },
                {
                  key: 'GREAT',
                  label: 'Great',
                  count: presets.filter((p) =>
                    getEffectiveAssignedLeagues(p).some((lg) => resolveLeagueCpTier(lg) === 'GREAT')
                  ).length
                },
                {
                  key: 'ULTRA',
                  label: 'Ultra',
                  count: presets.filter((p) =>
                    getEffectiveAssignedLeagues(p).some((lg) => resolveLeagueCpTier(lg) === 'ULTRA')
                  ).length
                },
                {
                  key: 'MASTER',
                  label: 'Master',
                  count: presets.filter((p) =>
                    getEffectiveAssignedLeagues(p).some((lg) => resolveLeagueCpTier(lg) === 'MASTER')
                  ).length
                }
              ];

              const tierPresets =
                activeTeamsCpTierFilter === 'ALL'
                  ? presets
                  : presets.filter((p) =>
                      getEffectiveAssignedLeagues(p).some((lg) => resolveLeagueCpTier(lg) === activeTeamsCpTierFilter)
                    );
              const tierActiveCups =
                activeTeamsCpTierFilter === 'ALL'
                  ? []
                  : sortTierCups(modeActiveCups.filter((lg) => resolveLeagueCpTier(lg) === activeTeamsCpTierFilter));
              const tierOldCupsCount =
                activeTeamsCpTierFilter === 'ALL'
                  ? 0
                  : tierPresets.filter((p) =>
                      getEffectiveAssignedLeagues(p).some(
                        (lg) => resolveLeagueCpTier(lg) === activeTeamsCpTierFilter && isOldCupForMode(lg, appCombatMode)
                      )
                    ).length;
              const tierName =
                activeTeamsCpTierFilter === 'GREAT'
                  ? 'Great'
                  : activeTeamsCpTierFilter === 'ULTRA'
                  ? 'Ultra'
                  : 'Master';

              return (
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                        {appCombatMode === 'show6' ? '🏛️ Tier 1 — League:' : '🛡️ Tier 1 — League:'}
                      </span>
                      {tier1Options.map((t1) => {
                        const isSelected = activeTeamsCpTierFilter === t1.key;
                        return (
                          <button
                            key={t1.key}
                            type="button"
                            onClick={() => {
                              setActiveTeamsCpTierFilter(t1.key);
                              setActiveTeamsLeagueFilter(t1.key === 'ALL' ? 'ALL' : (`TIER:${t1.key}` as LeagueType));
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition flex items-center gap-1.5 ${
                              isSelected
                                ? 'bg-sky-500 text-slate-950 border-sky-400 shadow'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <span>{t1.label}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                                isSelected
                                  ? 'bg-slate-950/25 text-slate-950 font-black'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {t1.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMetaSettingsOpen(true);
                        setActiveTab('meta');
                      }}
                      className="text-[11px] font-bold text-purple-300 hover:text-purple-200 underline shrink-0 cursor-pointer"
                    >
                      ⚙️ + Pin PvPoke Limited Metas in Meta
                    </button>
                  </div>

                  {activeTeamsCpTierFilter !== 'ALL' && (
                    <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-800/80">
                      <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-400 mr-1">
                        🏆 Tier 2 — {tierName} Cup:
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTeamsLeagueFilter(`TIER:${activeTeamsCpTierFilter}` as LeagueType)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                          activeTeamsLeagueFilter === `TIER:${activeTeamsCpTierFilter}` || activeTeamsLeagueFilter === 'ALL'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span>All {tierName} Cups</span>
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-950/25">
                          {tierPresets.length}
                        </span>
                      </button>
                      {tierActiveCups.map((lg) => {
                        const count = tierPresets.filter((p) =>
                          getEffectiveAssignedLeagues(p).some((x) => x.toLowerCase() === lg.toLowerCase())
                        ).length;
                        const isSelected = activeTeamsLeagueFilter.toLowerCase() === lg.toLowerCase();
                        return (
                          <button
                            key={lg}
                            type="button"
                            onClick={() => setActiveTeamsLeagueFilter(lg)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                              isSelected
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <span><MegaMetaText text={formatCupSubLabel(lg)} iconHeightPx={11} /></span>
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                                isSelected
                                  ? 'bg-slate-950/25 text-slate-950 font-black'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}
                      {(tierOldCupsCount > 0 || activeTeamsLeagueFilter === `OLD_CUPS:${activeTeamsCpTierFilter}`) && (
                        <button
                          type="button"
                          onClick={() => setActiveTeamsLeagueFilter(`OLD_CUPS:${activeTeamsCpTierFilter}` as LeagueType)}
                          title={`Teams from unsynced/unchecked or expired >4w ${tierName} cups`}
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                            activeTeamsLeagueFilter === `OLD_CUPS:${activeTeamsCpTierFilter}`
                              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                              : 'bg-slate-950 border-amber-500/40 text-amber-300 hover:border-amber-400'
                          }`}
                        >
                          <span>🗄️ Old Cups</span>
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-500/20">
                            {tierOldCupsCount}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Presets Grid (5-Zone DVR-Style Responsive Card + Custom Coaching Advice) */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {(() => {
                const presetsAiTimelineById = new Map<string, BattleTimelineEvent[]>();
                aiTrainingLogs.forEach((rec) => {
                  if (rec?.battleId && Array.isArray(rec.timelineEvents) && rec.timelineEvents.length > 0) {
                    presetsAiTimelineById.set(rec.battleId, rec.timelineEvents);
                  }
                });
                return presets
                  .map((preset, presetIdx) => ({ preset, presetIdx }))
                  .filter(({ preset }) =>
                    getEffectiveAssignedLeagues(preset).some((lg) =>
                      matchesTwoTierLeagueFilter(
                        lg,
                        activeTeamsCpTierFilter,
                        activeTeamsLeagueFilter,
                        appCombatMode
                      )
                    )
                  )
                  .map(({ preset, presetIdx }, visIdx, visibleList) => {
                const isSelected = preset.id === selectedPresetId;
                const isDragged = draggedPresetIndex === visIdx;
                const isDragOver = dragOverPresetIndex === visIdx && draggedPresetIndex !== visIdx;
                const arch: TeamArchetype = preset.archetype || 'ABC';
                const assignedMetas = getEffectiveAssignedLeagues(preset);
                const pLogs = battleLogs.filter(
                  (b) =>
                    b.presetId === preset.id ||
                    (!b.presetId &&
                      Array.isArray(b.userPokemon) &&
                      b.userPokemon.length >= 3 &&
                      preset.pokemon.length >= 3 &&
                      b.userPokemon
                        .slice(0, 3)
                        .every((nm, idx) => nm.toLowerCase() === preset.pokemon[idx].name.toLowerCase()))
                );
                const teamPlaybook: TeamStrategyPlaybook | null =
                  pLogs.length >= 2
                    ? computeTeamStrategyPlaybook({
                        teamSlots: preset.pokemon.slice(0, 3).map((m) => m.name),
                        archetype: arch,
                        safeSwapBr: preset.safeSwapBr ?? 500,
                        entries: [...pLogs]
                          .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0))
                          .map((b, bIdx) => ({
                            ...b,
                            coachAudit:
                              b.coachAudit && b.coachAudit.schemaVer >= COACH_AUDIT_SCHEMA_VER
                                ? b.coachAudit
                                : bIdx < 25
                                ? resolveLogEntryCoachAudit(
                                    b,
                                    presets,
                                    presetsAiTimelineById.get(b.id) || null
                                  ) || b.coachAudit || null
                                : b.coachAudit || null
                          }))
                      })
                    : null;
                const wlSummary = (() => {
                  if (pLogs.length === 0) return null;
                  const wins = pLogs.filter((b) => String(b.result || '').toUpperCase() === 'WIN').length;
                  const losses = pLogs.filter((b) => String(b.result || '').toUpperCase() === 'LOSS').length;
                  const ties = Math.max(0, pLogs.length - wins - losses);
                  const pct = Math.round((wins * 100) / pLogs.length);
                  const rec = ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
                  const byBadge = new Map<string, [number, number]>();
                  pLogs.forEach((b) => {
                    const badge = formatShortMetaBadge(b.league);
                    const arr = byBadge.get(badge) || [0, 0];
                    const resU = String(b.result || '').toUpperCase();
                    if (resU === 'WIN') arr[0] += 1;
                    else if (resU === 'LOSS') arr[1] += 1;
                    byBadge.set(badge, arr);
                  });
                  const orderedKeys = Array.from(
                    new Set([...assignedMetas.map(formatShortMetaBadge), ...byBadge.keys()])
                  );
                  const perMeta = orderedKeys
                    .filter((k) => byBadge.has(k))
                    .map((k) => {
                      const arr = byBadge.get(k)!;
                      return `${k} ${arr[0]}-${arr[1]}`;
                    });
                  return { rec, pct, perMeta };
                })();
                const leadBr = preset.leadAggBr ?? 500;
                const machBr = preset.machineAggBr ?? 580;
                const safeSwapBr = preset.safeSwapBr ?? 500;
                const closerSwapBr = preset.closerSwapBr ?? 500;
                const leadTierInfo = getSingleSlotBrTierInfo(leadBr, tierThresholds);
                const machTierInfo = getMachineBrTierInfo(machBr, machineBrThresholds);
                const slot2SwapTierInfo = getSingleSlotBrTierInfo(safeSwapBr, tierThresholds);
                const slot3SwapTierInfo = getSingleSlotBrTierInfo(closerSwapBr, tierThresholds);
                const totalMetaDepth = preset.topMetaTargetsTotal || 50;
                const topWinsCount = preset.topMetaWinsCount ?? 0;

                return (
                  <div
                    key={preset.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedPresetIndex(visIdx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', preset.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverPresetIndex !== visIdx) {
                        setDragOverPresetIndex(visIdx);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverPresetIndex === visIdx) {
                        setDragOverPresetIndex(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromId =
                        draggedPresetIndex !== null
                          ? visibleList[draggedPresetIndex]?.preset.id || ''
                          : e.dataTransfer.getData('text/plain');
                      if (fromId && fromId !== preset.id) {
                        handleMovePresetById(fromId, preset.id);
                      }
                      setDraggedPresetIndex(null);
                      setDragOverPresetIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedPresetIndex(null);
                      setDragOverPresetIndex(null);
                    }}
                    className={`rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-3 ${
                      isDragged ? 'opacity-45 scale-[0.98]' : ''
                    } ${
                      isDragOver
                        ? 'ring-2 ring-amber-400 border-amber-400 bg-slate-900'
                        : isSelected
                        ? 'bg-gradient-to-b from-sky-950/60 to-slate-900 border-sky-400 shadow-xl shadow-sky-500/10'
                        : 'bg-slate-950/90 border-slate-800 hover:border-sky-500/60 shadow-md'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* ZONE 1: Clean Card Header (Grip + Title + Sprites + Meta/BR Pills) */}
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing p-0.5 rounded shrink-0"
                              title="Drag to rearrange team preset order"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <h3 className="font-extrabold text-sm sm:text-base text-white truncate" title={preset.name}>
                              {preset.name}
                            </h3>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/40 shrink-0">
                                <Check className="w-3 h-3" />
                                <span>Active</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="hidden sm:flex items-center gap-0.5" aria-label="Team Pokémon Sprites">
                              {preset.pokemon.slice(0, 3).map((member, sIdx) => (
                                <PokemonSprite
                                  key={member.id || `${preset.id}-spr-${sIdx}-${member.name}`}
                                  name={member.name}
                                  size={22}
                                />
                              ))}
                            </div>
                            <span
                              className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded border ${leadTierInfo.colorClass}`}
                            >
                              Lead {leadBr}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {assignedMetas.length > 1 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const curIdx = assignedMetas.findIndex(
                                  (lg) => lg.toLowerCase() === preset.league.toLowerCase()
                                );
                                const nextMeta = assignedMetas[(curIdx >= 0 ? curIdx + 1 : 1) % assignedMetas.length];
                                const snapEntry = Object.entries(preset.metaPoolMetrics || {}).find(
                                  ([k]) => k.toLowerCase() === nextMeta.toLowerCase()
                                )?.[1];
                                const nextPreset = snapEntry
                                  ? {
                                      ...preset,
                                      league: nextMeta,
                                      updatedAt: Date.now(),
                                      leadAggBr: snapEntry.leadAggBr,
                                      machineAggBr: snapEntry.machineAggBr,
                                      safeSwapBr: snapEntry.safeSwapBr,
                                      closerSwapBr: snapEntry.closerSwapBr,
                                      closerBr: snapEntry.closerBr,
                                      topMetaTargetsTotal: snapEntry.topMetaTargetsTotal,
                                      topMetaWinsCount: snapEntry.topMetaWinsCount,
                                      keyMetaTargetsBeaten: snapEntry.keyMetaTargetsBeaten,
                                      keyThreats: snapEntry.keyThreats,
                                      coreBreakers: snapEntry.coreBreakers
                                    }
                                  : evaluateTeamPresetMetrics(
                                      { ...preset, league: nextMeta, updatedAt: Date.now() },
                                      battleLogs,
                                      activeSeasonBounds.startMs,
                                      activeSeasonBounds.endMs,
                                      false
                                    );
                                setPresets((prev) => prev.map((p) => (p.id === preset.id ? nextPreset : p)));
                              }}
                              title="Click to cycle active meta for this multi-meta team"
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase transition hover:brightness-125 cursor-pointer ${
                                preset.league === 'MEGA MASTER LEAGUE'
                                  ? 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
                                  : preset.league === 'MASTER LEAGUE'
                                  ? 'bg-purple-500/10 text-purple-300 border-purple-500/20'
                                  : preset.league === 'ULTRA LEAGUE'
                                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                              }`}
                            >
                              <MegaMetaText
                                text={assignedMetas.map(formatShortMetaBadge).join(' ⇄ ')}
                                iconHeightPx={11}
                              />
                            </button>
                          ) : (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${
                                preset.league === 'MEGA MASTER LEAGUE'
                                  ? 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
                                  : preset.league === 'MASTER LEAGUE'
                                  ? 'bg-purple-500/10 text-purple-300 border-purple-500/20'
                                  : preset.league === 'ULTRA LEAGUE'
                                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                              }`}
                            >
                              <MegaMetaText text={formatLeagueDisplayLabel(preset.league)} iconHeightPx={11} />
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border ${
                              arch === 'ABB'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : arch === 'DUO'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            }`}
                          >
                            #{presetIdx + 1} {arch === 'DUO' ? 'DUO-CORE' : arch}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${machTierInfo.badgeClass}`}>
                            Core BR {machBr}
                          </span>
                          <span className="text-[10px] text-emerald-400 font-semibold">
                            Beats {topWinsCount}/{totalMetaDepth}
                          </span>
                          {wlSummary && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-sky-500/15 text-sky-300 border-sky-400/30 inline-flex items-center gap-1 flex-wrap">
                              <span>🏆 {wlSummary.rec} ({wlSummary.pct}%)</span>
                              {wlSummary.perMeta.length > 0 && (
                                <MegaMetaText text={`• ${wlSummary.perMeta.join(' • ')}`} iconHeightPx={10.5} />
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {assignedMetas.length > 1 && (
                        <div className="space-y-1.5">
                          {assignedMetas.map((metaLg) => {
                            const isActivePool = metaLg.toLowerCase() === preset.league.toLowerCase();
                            const shortMeta = formatShortMetaBadge(metaLg);
                            const snap =
                              Object.entries(preset.metaPoolMetrics || {}).find(
                                ([k]) => k.toLowerCase() === metaLg.toLowerCase()
                              )?.[1] ||
                              (isActivePool
                                ? {
                                    league: metaLg,
                                    leadAggBr: leadBr,
                                    machineAggBr: machBr,
                                    safeSwapBr,
                                    closerSwapBr,
                                    closerBr: preset.closerBr ?? 500,
                                    topMetaTargetsTotal: totalMetaDepth,
                                    topMetaWinsCount: topWinsCount
                                  }
                                : null);
                            const poolMachInfo = getMachineBrTierInfo(
                              snap?.machineAggBr ?? 600,
                              machineBrThresholds
                            );
                            return (
                              <button
                                key={metaLg}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isActivePool) return;
                                  const fullSnap = Object.entries(preset.metaPoolMetrics || {}).find(
                                    ([k]) => k.toLowerCase() === metaLg.toLowerCase()
                                  )?.[1];
                                  const nextPreset = fullSnap
                                    ? {
                                        ...preset,
                                        league: metaLg,
                                        updatedAt: Date.now(),
                                        leadAggBr: fullSnap.leadAggBr,
                                        machineAggBr: fullSnap.machineAggBr,
                                        safeSwapBr: fullSnap.safeSwapBr,
                                        closerSwapBr: fullSnap.closerSwapBr,
                                        closerBr: fullSnap.closerBr,
                                        topMetaTargetsTotal: fullSnap.topMetaTargetsTotal,
                                        topMetaWinsCount: fullSnap.topMetaWinsCount,
                                        keyMetaTargetsBeaten: fullSnap.keyMetaTargetsBeaten,
                                        keyThreats: fullSnap.keyThreats,
                                        coreBreakers: fullSnap.coreBreakers
                                      }
                                    : evaluateTeamPresetMetrics(
                                        { ...preset, league: metaLg, updatedAt: Date.now() },
                                        battleLogs,
                                        activeSeasonBounds.startMs,
                                        activeSeasonBounds.endMs,
                                        false
                                      );
                                  setPresets((prev) => prev.map((p) => (p.id === preset.id ? nextPreset : p)));
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[10px] transition ${
                                  isActivePool
                                    ? 'bg-sky-950/60 border-sky-400/70 text-slate-100'
                                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-600 text-slate-300'
                                }`}
                                title={isActivePool ? 'Active slot/Key Wins view' : `Tap to switch detail view to ${formatLeagueDisplayLabel(metaLg)}`}
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-extrabold text-sky-300 inline-flex items-center">
                                    {isActivePool ? '★' : '◦'} [<MegaMetaText text={shortMeta} iconHeightPx={10.5} />]
                                  </span>
                                  {snap ? (
                                    <span className="font-semibold">
                                      Core: <span className={`font-black ${poolMachInfo.badgeClass.split(' ').find((c) => c.startsWith('text-')) || 'text-emerald-300'}`}>{snap.machineAggBr}</span> • Beats{' '}
                                      <span className="text-emerald-400 font-bold">
                                        {snap.topMetaWinsCount ?? 0}/{snap.topMetaTargetsTotal || 50}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Computing BR...</span>
                                  )}
                                </div>
                                {snap && (
                                  <div className="text-[9.5px] font-mono text-slate-300 mt-0.5">
                                    Lead BR {snap.leadAggBr} • Swap #2 {snap.safeSwapBr} / #3 {snap.closerSwapBr} • Closer BR {snap.closerBr}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* ZONE 2: 3 Team Slots */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {preset.pokemon.map((member, index) => {
                          const roleTag =
                            arch === 'ABB'
                              ? index === 0
                                ? '[A] Lead'
                                : index === 1
                                ? '[B1] Bait Swap'
                                : '[B2] Sweeper'
                              : arch === 'DUO'
                              ? index === 0
                                ? '[Core 1] Lead'
                                : index === 1
                                ? '[Pivot] Safe Swap'
                                : '[Core 2] Co-Core'
                              : index === 0
                              ? '[Lead]'
                              : index === 1
                              ? '[Safe Swap]'
                              : '[Closer]';
                          const slotMetricBr = index === 0 ? leadBr : index === 1 ? safeSwapBr : closerSwapBr;
                          const slotTierInfo =
                            index === 0 ? leadTierInfo : index === 1 ? slot2SwapTierInfo : slot3SwapTierInfo;
                          const effMember = resolveEffectiveMemberForLeague(member, preset.league);
                          const isMegaActivePool = isMegaAllowedInLeague(preset.league);
                          const megaBadgeTxt = formatCardMegaBadgeText(member.megaFormName, isMegaActivePool);
                          const slotPlusMove = resolveMegaPlusMove(effMember.name, preset.league);

                          return (
                            <div
                              key={member.id || index}
                              className="p-2.5 rounded-xl border bg-slate-900/90 border-slate-800"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-bold text-slate-400">{roleTag}</span>
                                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${slotTierInfo.badgeClass}`}>
                                  {slotMetricBr} BR
                                </span>
                              </div>
                              <div className="font-bold text-xs text-white mt-1 flex items-center gap-1.5 min-w-0">
                                <PokemonSprite name={effMember.name} size={20} />
                                <span className="truncate">
                                  <MegaMetaText text={effMember.name} iconHeightPx={11} />
                                  {megaBadgeTxt && (
                                    <span
                                      className={`ml-1 text-[9px] font-mono font-bold ${
                                        isMegaActivePool ? 'text-fuchsia-300' : 'text-purple-300'
                                      }`}
                                    >
                                      [<MegaMetaText text={megaBadgeTxt} iconHeightPx={9} />]
                                    </span>
                                  )}
                                  {slotPlusMove && (
                                    <span
                                      className={`ml-1 text-[9px] font-mono font-bold ${
                                        (member.plusMoveLevel ?? 4) <= 0 ? 'text-slate-400' : 'text-amber-300'
                                      }`}
                                    >
                                      [+ {slotPlusMove}{' '}
                                      {(member.plusMoveLevel ?? 4) <= 0 ? 'Off' : `Lv${member.plusMoveLevel ?? 4}`}]
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-1 pt-1 border-t border-slate-800/60 text-[9.5px] font-mono">
                                {member.ivs ? (
                                  <span className="text-emerald-400 font-semibold">IV {member.ivs}</span>
                                ) : (
                                  <span className="text-slate-400">PvPoke IVs</span>
                                )}
                                <span className="text-sky-400 font-bold">CP {effMember.cp}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* ZONE 3: Key Wins, Key Threats & Core Breakers */}
                      <div className="text-[10px] pt-1.5 border-t border-slate-900">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-lg px-2 py-1">
                            <span className="font-bold text-emerald-400 block">
                              ✅ Key Wins ({topWinsCount}/{totalMetaDepth})
                            </span>
                            <span className="text-slate-300">
                              {preset.keyMetaTargetsBeaten && preset.keyMetaTargetsBeaten.length > 0
                                ? preset.keyMetaTargetsBeaten.slice(0, 4).join(', ')
                                : 'Balanced field coverage'}
                            </span>
                          </div>
                          <div className="bg-amber-950/25 border border-amber-500/30 rounded-lg px-2 py-1">
                            <span className="font-bold text-amber-300 block">
                              ⚠️ Key Threats (Slot 1/2/3 BR)
                            </span>
                            <span className="text-slate-300 font-mono text-[9.5px]">
                              {preset.keyThreats && preset.keyThreats.length > 0
                                ? preset.keyThreats.slice(0, 4).join(', ')
                                : 'No severe lead+backline threats'}
                            </span>
                          </div>
                          <div className="bg-rose-950/25 border border-rose-500/30 rounded-lg px-2 py-1">
                            <span className="font-bold text-rose-300 block">
                              🚨 Core Breakers (Slot 1/2/3 BR)
                            </span>
                            <span className="text-slate-300 font-mono text-[9.5px]">
                              {preset.coreBreakers && preset.coreBreakers.length > 0
                                ? preset.coreBreakers.slice(0, 4).join(', ')
                                : 'None (0 in Top 50 Meta)'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* ZONE 4: Auto Strategy Playbook + Custom Coaching Advice */}
                      {teamPlaybook && (() => {
                        const isPbExpanded =
                          playbookExpandedByPreset[preset.id] ??
                          (isSelected && teamPlaybook.windowBattlesCount >= 3);
                        return (
                          <div className="rounded-xl border border-sky-500/35 bg-slate-950/90 p-2.5 space-y-1.5 text-[10px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPlaybookExpandedByPreset((prev) => ({
                                  ...prev,
                                  [preset.id]: !isPbExpanded
                                }));
                              }}
                              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <span className="font-extrabold text-sky-300">
                                {teamPlaybook.headerSummaryLabel}
                              </span>
                              <span className="text-[9.5px] font-bold text-slate-300 shrink-0">
                                {isPbExpanded ? 'Hide ▴' : 'Show ▾'}
                              </span>
                            </button>
                            {!isPbExpanded ? (
                              <div className="font-bold text-amber-200 leading-snug">
                                {teamPlaybook.nextSetCue}
                              </div>
                            ) : (
                              <div className="space-y-1 pt-1 border-t border-slate-800/80 leading-snug">
                                <div className="font-bold text-amber-200">{teamPlaybook.nextSetCue}</div>
                                <div className="text-slate-200">
                                  <span className="font-extrabold text-emerald-300">🛡️ Shield Rule:</span>{' '}
                                  {teamPlaybook.shieldRuleLine}
                                </div>
                                <div className="text-slate-200">
                                  <span className="font-extrabold text-sky-300">🧭 Lead Plan:</span>{' '}
                                  {teamPlaybook.leadPlanLine}
                                </div>
                                <div className="text-slate-200">
                                  <span className="font-extrabold text-purple-300">📈 Set Trend:</span>{' '}
                                  {teamPlaybook.setTrendLine}
                                </div>
                                <div className="text-slate-200">
                                  <span className="font-extrabold text-rose-300">⏱️ Timing &amp; Threats:</span>{' '}
                                  {teamPlaybook.timingAndThreatsLine}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Inline Custom Coaching Advice (Bidirectionally Synced with Android Team Card & Pre-Battle HUD) */}
                      <div className="rounded-xl border border-amber-500/30 bg-slate-900/70 p-2.5 space-y-1.5 text-[10.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-amber-300">
                            📝 Custom Coaching Advice
                          </span>
                          {editingCoachNotePresetId !== preset.id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingCoachNotePresetId(preset.id);
                                setEditingCoachNoteDraft(preset.customCoachingAdvice || '');
                              }}
                              className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[10px] font-bold transition cursor-pointer"
                            >
                              {preset.customCoachingAdvice?.trim() ? '✏️ Edit Note' : '+ Add Note'}
                            </button>
                          )}
                        </div>
                        {editingCoachNotePresetId === preset.id ? (
                          <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
                            <textarea
                              rows={2}
                              maxLength={500}
                              value={editingCoachNoteDraft}
                              onChange={(e) => setEditingCoachNoteDraft(e.target.value)}
                              placeholder="Type custom lead strategy, bait rules, shield plan..."
                              className="w-full bg-slate-950 border border-amber-400/60 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none resize-y"
                            />
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[9.5px] font-mono text-slate-400">
                                {editingCoachNoteDraft.length}/500 • Syncs to D1 &amp; Android HUD
                              </span>
                              <div className="flex items-center gap-1.5">
                                {editingCoachNoteDraft.trim() && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSaveTeamCustomCoachingAdvice(preset.id, '');
                                      setEditingCoachNotePresetId(null);
                                      setEditingCoachNoteDraft('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-[10px] font-bold cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCoachNotePresetId(null);
                                    setEditingCoachNoteDraft('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSaveTeamCustomCoachingAdvice(preset.id, editingCoachNoteDraft);
                                    setEditingCoachNotePresetId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-extrabold cursor-pointer"
                                >
                                  Save Note
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : preset.customCoachingAdvice?.trim() ? (
                          <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                            {preset.customCoachingAdvice}
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-500 italic">
                            No custom coaching note yet — tap + Add Note to pin tactics to this Team Card &amp; Android Pre-Battle HUD.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* ZONE 5: Dedicated Footer Action Bar */}
                    <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1">
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/25">
                            <Check className="w-3 h-3" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedPresetId(preset.id)}
                            className="text-xs text-sky-300 hover:text-white font-bold px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-sky-600 border border-slate-700 transition cursor-pointer"
                          >
                            Select
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={visIdx === 0}
                          onClick={() => {
                            const targetPrev = visibleList[visIdx - 1]?.preset;
                            if (targetPrev) handleMovePresetById(preset.id, targetPrev.id);
                          }}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                          title="Move Team Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={visIdx === visibleList.length - 1}
                          onClick={() => {
                            const targetNext = visibleList[visIdx + 1]?.preset;
                            if (targetNext) handleMovePresetById(preset.id, targetNext.id);
                          }}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                          title="Move Team Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleAutoDetectSavedPreset(preset.id)}
                          className="text-[11px] text-amber-300 hover:text-slate-950 font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-400 border border-amber-500/40 transition cursor-pointer"
                          title="Auto-Detect Style (ABB/ABC/DUO), move Safe Swap to Slot 2, and refresh summary"
                        >
                          ⚡ Auto-Detect
                        </button>
                        {arch === 'DUO' && (
                          <button
                            type="button"
                            onClick={() => handleSwapSavedPresetSlots(preset.id, 0, 2)}
                            className="text-[11px] text-emerald-300 hover:text-slate-950 font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-400 border border-emerald-500/40 transition cursor-pointer"
                            title="Duo-Core Swap: Swap Slot 1 (Lead) and Slot 3 (Co-Core)"
                          >
                            ☯️ Swap 1⇄3
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditPresetModal(preset)}
                          className="text-xs text-white font-bold px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 transition cursor-pointer"
                          title="Edit Team, Moves, IVs, CP, Custom Advice, or Clone / Cross-Mode Copy"
                        >
                          ✎ Edit / Clone
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(preset.id)}
                          className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/10 border border-slate-800 transition cursor-pointer"
                          title="Delete Preset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              });
              })()}
            </div>

            {/* Modal Dialog for Creating or Editing Preset & Moves (Team Builder UI with Pop-Down Autocomplete) */}
            {isNewPresetOpen && (
              <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
                <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 my-8">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                    <h3 className="font-bold text-base text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-emerald-400" />
                      <span>{editingPresetId ? 'Edit Team, Moves & IVs' : 'Create Custom GBL Team Preset'}</span>
                    </h3>
                    <button
                      onClick={() => {
                        setIsNewPresetOpen(false);
                        setEditingPresetId(null);
                        setActiveAutocompleteSlot(null);
                      }}
                      className="text-slate-400 hover:text-white text-lg font-bold"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400 mb-3">
                    Type a Pokémon name (e.g. <strong className="text-sky-300">Giratina</strong>, <strong className="text-sky-300">Ninetales</strong>, <strong className="text-sky-300">Feraligatr</strong>, <strong className="text-sky-300">Zacian</strong>) to open the autocomplete menu with <strong className="text-purple-300">Shadow</strong> and <strong className="text-amber-300">Alternate Form</strong> options and auto-fill PvPoke recommended moves!
                  </p>

                  <form onSubmit={handleCreatePreset} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Preset Name
                        </label>
                        <input
                          type="text"
                          value={newPresetName}
                          onChange={(e) => setNewPresetName(e.target.value)}
                          placeholder="e.g. Great League Team"
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Assigned Leagues / Metas (Multi-Select)
                        </label>
                        {(() => {
                          const rawModeLeagues =
                            appCombatMode === 'show6' ? enabledShow6Leagues : enabledGblLeagues;
                          const allSelectable = Array.from(
                            new Set([
                              ...rawModeLeagues.map((lg) => normalizeLeagueName(lg)),
                              normalizeLeagueName(newPresetLeague),
                              ...newPresetExtraLeagues.map((lg) => normalizeLeagueName(lg))
                            ])
                          ).filter(Boolean);
                          const activeTier = resolveLeagueCpTier(newPresetLeague);
                          const tierTabs: Array<{ key: 'GREAT' | 'ULTRA' | 'MASTER'; label: string }> = [
                            { key: 'GREAT', label: 'Great (1500)' },
                            { key: 'ULTRA', label: 'Ultra (2500)' },
                            { key: 'MASTER', label: 'Master (10000)' }
                          ];
                          const tierMetas = allSelectable.filter((lg) => resolveLeagueCpTier(lg) === activeTier);
                          const assignedSet = Array.from(
                            new Set([
                              normalizeLeagueName(newPresetLeague),
                              ...newPresetExtraLeagues.map((lg) => normalizeLeagueName(lg))
                            ])
                          );
                          const handleSwitchTier = (targetTier: 'GREAT' | 'ULTRA' | 'MASTER') => {
                            if (targetTier === activeTier) return;
                            const firstInTier =
                              allSelectable.find((lg) => resolveLeagueCpTier(lg) === targetTier) ||
                              (targetTier === 'ULTRA'
                                ? 'ULTRA LEAGUE'
                                : targetTier === 'MASTER'
                                ? 'MASTER LEAGUE'
                                : 'GREAT LEAGUE');
                            setNewPresetLeague(firstInTier as LeagueType);
                            setNewPresetExtraLeagues([]);
                            if (!editingPresetId) {
                              applyLeagueTop3TemplateToForm(firstInTier as LeagueType);
                            } else {
                              const currentMembers = buildModalMembersArray();
                              const rescaled = rescaleTeamMembersForLeague(currentMembers, firstInTier as LeagueType);
                              applyOrderedMembersToModalForm(rescaled);
                              setModalAutoDetectSummary(
                                `🔄 Rescaled CPs & default IVs for ${formatLeagueDisplayLabel(firstInTier as LeagueType)}`
                              );
                            }
                          };
                          const handlePreviewMeta = (meta: LeagueType) => {
                            if (meta.toLowerCase() === newPresetLeague.toLowerCase()) return;
                            const prevNorm = normalizeLeagueName(newPresetLeague);
                            setNewPresetExtraLeagues((prev) => {
                              const kept = prev.filter((x) => x.toLowerCase() !== meta.toLowerCase());
                              if (!kept.some((x) => x.toLowerCase() === prevNorm.toLowerCase())) {
                                kept.push(prevNorm as LeagueType);
                              }
                              return kept;
                            });
                            setNewPresetLeague(meta);
                          };
                          const handleToggleMeta = (meta: LeagueType) => {
                            const isChecked = assignedSet.some((lg) => lg.toLowerCase() === meta.toLowerCase());
                            if (isChecked) {
                              if (assignedSet.length <= 1) {
                                setModalAutoDetectSummary('⚠️ At least 1 league/meta must stay assigned.');
                                return;
                              }
                              if (meta.toLowerCase() === newPresetLeague.toLowerCase()) {
                                const nextPreview = assignedSet.find(
                                  (lg) => lg.toLowerCase() !== meta.toLowerCase()
                                )!;
                                setNewPresetLeague(nextPreview as LeagueType);
                                setNewPresetExtraLeagues((prev) =>
                                  prev.filter(
                                    (lg) =>
                                      lg.toLowerCase() !== meta.toLowerCase() &&
                                      lg.toLowerCase() !== nextPreview.toLowerCase()
                                  )
                                );
                              } else {
                                setNewPresetExtraLeagues((prev) =>
                                  prev.filter((lg) => lg.toLowerCase() !== meta.toLowerCase())
                                );
                              }
                            } else {
                              setNewPresetExtraLeagues((prev) =>
                                prev.some((lg) => lg.toLowerCase() === meta.toLowerCase()) ? prev : [...prev, meta]
                              );
                            }
                          };
                          return (
                            <div className="space-y-2">
                              <div className="flex flex-wrap gap-1.5">
                                {tierTabs.map((t) => {
                                  const active = t.key === activeTier;
                                  return (
                                    <button
                                      key={t.key}
                                      type="button"
                                      onClick={() => handleSwitchTier(t.key)}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition ${
                                        active
                                          ? 'bg-sky-500 text-slate-950 border-sky-300 shadow'
                                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                                      }`}
                                    >
                                      {t.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Tap ☑/☐ to assign 1+ metas • Tap meta name to preview BR below
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {tierMetas.map((meta) => {
                                  const isChecked = assignedSet.some((lg) => lg.toLowerCase() === meta.toLowerCase());
                                  const isPreview = meta.toLowerCase() === newPresetLeague.toLowerCase();
                                  const isLiveRot = activeGblRotationMetas.some(
                                    (r) => r.toLowerCase() === meta.toLowerCase()
                                  );
                                  const labelText = formatLeagueDisplayLabel(meta);
                                  return (
                                    <div
                                      key={meta}
                                      className={`inline-flex items-center rounded-lg border text-[11px] overflow-hidden transition ${
                                        isChecked
                                          ? isPreview
                                            ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                                            : 'bg-slate-800/90 border-sky-500/60 text-white'
                                          : 'bg-slate-950 border-slate-800 text-slate-400'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleToggleMeta(meta as LeagueType)}
                                        className={`px-2 py-1 font-black border-r border-slate-700/70 transition hover:bg-slate-700/60 ${
                                          isChecked ? 'text-sky-300' : 'text-slate-500'
                                        }`}
                                        title={isChecked ? 'Unassign meta' : 'Assign meta'}
                                      >
                                        {isChecked ? '☑' : '☐'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handlePreviewMeta(meta as LeagueType)}
                                        className="px-2 py-1 font-bold hover:text-white transition"
                                        title="Click to preview team BR in this meta"
                                      >
                                        {isLiveRot ? '🟢 ' : ''}
                                        <MegaMetaText text={labelText} iconHeightPx={11} />
                                        {isPreview ? ' ★' : ''}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Relocated Clone & Cross-Mode Copy Panel Inside Edit Team Card */}
                    <div className="p-3.5 rounded-xl bg-slate-950/90 border border-emerald-500/35 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                            <span>📋 Clone or Copy Team to Any League, Limited Meta, or Mode</span>
                          </div>
                          <p className="text-[10.5px] text-slate-400">
                            Creates a brand-new independent team entry (with auto-rescaled CP &amp; legal moves) and switches the editor to the new copy.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Target Format:</span>
                          <select
                            value={modalCloneTargetLeague}
                            onChange={(e) => setModalCloneTargetLeague(e.target.value as LeagueType)}
                            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                          >
                            {allEnabledLeaguesCombined.map((lg) => (
                              <option key={lg} value={lg}>
                                {formatLeagueDisplayLabel(lg)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const currentObj: TeamPreset =
                              presets.find((p) => p.id === editingPresetId) || {
                                id: editingPresetId || `temp-${Date.now()}`,
                                name: newPresetName.trim() || `${newPresetLeague} Team`,
                                league: newPresetLeague,
                                pokemon: buildModalMembersArray(),
                                combatMode: appCombatMode
                              };
                            handleClonePreset3(currentObj, modalCloneTargetLeague);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition shadow"
                        >
                          📋 Clone in {appCombatMode === 'show6' ? 'Show 6 (Trio)' : 'Standard GBL'} ({modalCloneTargetLeague.split(' ')[0]})
                        </button>

                        {appCombatMode === 'gbl' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const currentObj: TeamPreset =
                                  presets.find((p) => p.id === editingPresetId) || {
                                    id: editingPresetId || `temp-${Date.now()}`,
                                    name: newPresetName.trim() || `${newPresetLeague} Team`,
                                    league: newPresetLeague,
                                    pokemon: buildModalMembersArray(),
                                    combatMode: 'gbl'
                                  };
                                handleCopyPreset3CrossMode(currentObj, 'show6_trio', modalCloneTargetLeague);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-bold text-xs transition"
                            >
                              🏛️ Copy to Show 6 Trio (Separate Entry)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const currentObj: TeamPreset =
                                  presets.find((p) => p.id === editingPresetId) || {
                                    id: editingPresetId || `temp-${Date.now()}`,
                                    name: newPresetName.trim() || `${newPresetLeague} Team`,
                                    league: newPresetLeague,
                                    pokemon: buildModalMembersArray(),
                                    combatMode: 'gbl'
                                  };
                                handleCopyPreset3CrossMode(currentObj, 'show6_autofill6', modalCloneTargetLeague);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-xs transition"
                            >
                              🏛️ Lock 3 &amp; Auto-Fill Show 6 Roster of 6
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const currentObj: TeamPreset =
                                  presets.find((p) => p.id === editingPresetId) || {
                                    id: editingPresetId || `temp-${Date.now()}`,
                                    name: newPresetName.trim() || `${newPresetLeague} Trio`,
                                    league: newPresetLeague,
                                    pokemon: buildModalMembersArray(),
                                    combatMode: 'show6'
                                  };
                                handleCopyPreset3CrossMode(currentObj, 'gbl_blind3', modalCloneTargetLeague);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-xs transition"
                            >
                              🛡️ Copy to Standard GBL Blind 3 (Separate Entry)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const currentObj: TeamPreset =
                                  presets.find((p) => p.id === editingPresetId) || {
                                    id: editingPresetId || `temp-${Date.now()}`,
                                    name: newPresetName.trim() || `${newPresetLeague} Trio`,
                                    league: newPresetLeague,
                                    pokemon: buildModalMembersArray(),
                                    combatMode: 'show6'
                                  };
                                handleSwapShow6TrioToOpp6(currentObj);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/50 text-purple-200 font-bold text-xs transition"
                            >
                              ⇄ Swap / Load Trio into Opponent&apos;s 6
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* ABB / ABC Team Style Auto-Detection, Aggregate BR & Key Wins / Threats / Core Breakers Summary Panel */}
                    {(() => {
                      const mLeadTier = getSingleSlotBrTierInfo(modalLiveEvaluation.leadAggBr, tierThresholds);
                      const mMachTier = getMachineBrTierInfo(modalLiveEvaluation.machineAggBr, machineBrThresholds);
                      const mSlot2SwapTier = getSingleSlotBrTierInfo(modalLiveEvaluation.safeSwapBr, tierThresholds);
                      const mSlot3SwapTier = getSingleSlotBrTierInfo(modalLiveEvaluation.closerSwapBr, tierThresholds);
                      const modalTotalMetaDepth = modalLiveEvaluation.topMetaTargetsTotal || 50;
                      const modalWinsCount = modalLiveEvaluation.topMetaWinsCount ?? 0;
                      const modalAnyAltMoves = (modalLiveEvaluation.altMovesetSlots || []).some((s) => s.isAltMoveset);
                      return (
                        <div className="p-3.5 rounded-xl bg-slate-950/90 border border-sky-500/40 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-black px-2 py-0.5 rounded border uppercase ${
                                  modalLiveEvaluation.archetype === 'ABB'
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                                    : modalLiveEvaluation.archetype === 'DUO'
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                                    : 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                                }`}
                              >
                                Style: [{modalLiveEvaluation.archetype === 'DUO' ? 'DUO-CORE' : modalLiveEvaluation.archetype}]
                              </span>
                              <span
                                className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded border ${mMachTier.colorClass}`}
                                title="Core Coverage BR: 3-mon core coverage ceiling across the Top-100 blended season meta"
                              >
                                Core BR: {modalLiveEvaluation.machineAggBr} ({mMachTier.label})
                              </span>
                              <span
                                className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded border ${mLeadTier.colorClass}`}
                              >
                                Lead BR: {modalLiveEvaluation.leadAggBr} ({mLeadTier.tier})
                              </span>
                              <span className="text-[10px] text-emerald-400 font-semibold">
                                Beats {modalWinsCount}/{modalTotalMetaDepth} Top Meta
                              </span>
                              {modalAnyAltMoves && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-extrabold">
                                  ⚡ Alt Moveset
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-[10px]">
                              <span className="text-slate-400">Style Mode:</span>
                              {(['AUTO', 'ABB', 'ABC', 'DUO'] as const).map((mode) => {
                                const isActiveMode =
                                  (mode === 'AUTO' && !manualArchetypeOverride) ||
                                  manualArchetypeOverride === mode;
                                return (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() =>
                                      setManualArchetypeOverride(mode === 'AUTO' ? undefined : mode)
                                    }
                                    className={`px-1.5 py-0.5 rounded font-bold border transition ${
                                      isActiveMode
                                        ? 'bg-sky-500/25 border-sky-400 text-white'
                                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {mode}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleAutoDetectAndOrderModal}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md transition"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>⚡ Auto-Detect Style &amp; Update Team Summary</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwapModalSlots(1, 2)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-mono font-bold text-[11px] flex items-center gap-1 transition"
                              title="Swap Slot 1 (Lead) and Slot 2 (Safe Swap)"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Slot 1 ⇄ 2</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwapModalSlots(2, 3)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-mono font-bold text-[11px] flex items-center gap-1 transition"
                              title="Swap Slot 2 (Safe Swap) and Slot 3 (Closer)"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Slot 2 ⇄ 3</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwapModalSlots(1, 3)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-200 font-mono font-bold text-[11px] flex items-center gap-1 transition"
                              title="Duo-Core Yin & Yang Swap: Swap Slot 1 (Core 1 Lead) and Slot 3 (Core 2 Co-Core)"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>☯️ Slot 1 ⇄ 3</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleSuggestRoleUpgradesModal}
                              disabled={isSuggestingUpgrades}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md transition"
                              title="Simulate Top 200 league meta candidates (including Shadows & species clause) against the Top 100 meta field to suggest 5 better upgrades for Lead, Safe Swap, and Closer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {isSuggestingUpgrades
                                  ? '⏳ Simulating Top-200 Meta...'
                                  : '✨ Suggest Top-200 Role Upgrades (5 Per Role)'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={handleOptimizeTeamMovesetsModal}
                              disabled={isSimulatingMovesets}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md transition"
                              title="Simulate all legal Fast + Charged move combinations for your current 3 Pokémon using the 75%/25% weighted 9x9 shield matrix and propose the Best 3 alternate movesets with Team Rating and Positional Ranking impact"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              <span>
                                {isSimulatingMovesets
                                  ? '⏳ Simulating Team Move Combos...'
                                  : '🎯 Simulate Moves & Propose Best 3 Alternate Movesets'}
                              </span>
                            </button>
                          </div>

                          {modalMovesetRecommendations && modalMovesetRecommendations.top3OverallMovesets.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-500/40 space-y-1.5">
                              <div className="flex items-center justify-between flex-wrap gap-1 text-[10.5px] font-bold text-indigo-200">
                                <span>
                                  🎯 Best 3 Alternate Movesets Across Current Team ({modalMovesetRecommendations.totalCombosSimulated} Move Combos Simulated • Tap to Apply):
                                </span>
                                <span className="text-slate-400 font-mono text-[10px]">
                                  Baseline Core BR: {modalMovesetRecommendations.baselineEval.machineAggBr} • Lead BR: {modalMovesetRecommendations.baselineEval.leadAggBr}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5">
                                {modalMovesetRecommendations.top3OverallMovesets.map((sug, idx) => (
                                  <button
                                    key={`overall-move-${sug.slotIndex}-${idx}-${sug.proposedFastMove}-${sug.proposedChargedMove1}-${sug.proposedChargedMove2}`}
                                    type="button"
                                    onClick={() => handleApplyMovesetUpgradeChip(sug)}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-900/50 hover:bg-indigo-800/70 border border-indigo-400/40 text-left transition flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                                  >
                                    <div className="min-w-0">
                                      <span className="text-[11px] font-extrabold text-indigo-200">
                                        #{idx + 1} Slot {sug.slotIndex + 1} ({sug.roleLabel}) {sug.pokemonName}:{' '}
                                      </span>
                                      <span className="text-[11px] font-mono font-bold text-white">
                                        {sug.proposedFastMove} + {sug.proposedChargedMove1} / {sug.proposedChargedMove2}
                                      </span>
                                    </div>
                                    <div className="text-[10px] font-mono font-bold text-indigo-200 shrink-0 flex items-center gap-2">
                                      <span className={sug.deltaMachineBr >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                                        Team Core: {sug.newMachineBr} ({sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : sug.deltaMachineBr})
                                      </span>
                                      <span>•</span>
                                      <span className={sug.deltaRoleBr >= 0 ? 'text-sky-300' : 'text-amber-300'}>
                                        {sug.roleLabel} Pos BR: {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr})
                                      </span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="text-[10.5px] text-slate-300 font-mono flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Slot 2 Swap BR:{' '}
                              <strong className={mSlot2SwapTier.colorClass.split(' ')[0]}>
                                {modalLiveEvaluation.safeSwapBr} ({mSlot2SwapTier.tier})
                              </strong>{' '}
                              • Slot 3 Closer BR:{' '}
                              <strong className={mSlot3SwapTier.colorClass.split(' ')[0]}>
                                {modalLiveEvaluation.closerSwapBr} ({mSlot3SwapTier.tier})
                              </strong>
                            </span>
                            {modalLiveEvaluation.sharedWeaknesses.length > 0 && (
                              <span className="text-amber-300">
                                Shared B-Pair Weaknesses: {modalLiveEvaluation.sharedWeaknesses.join(', ').toUpperCase()}
                              </span>
                            )}
                          </div>

                          {/* Key Wins, Key Threats & Core Breakers Summary (Matches Anti-Meta Generator) */}
                          <div className="space-y-1 text-[10px] pt-1.5 border-t border-slate-900">
                            {modalLiveEvaluation.synergySummary && (
                              <p className="text-slate-400 leading-relaxed">{modalLiveEvaluation.synergySummary}</p>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
                              <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-emerald-400 block">
                                  ✅ Key Wins ({modalWinsCount}/{modalTotalMetaDepth})
                                </span>
                                <span className="text-slate-300">
                                  {modalLiveEvaluation.keyMetaTargetsBeaten.length > 0
                                    ? modalLiveEvaluation.keyMetaTargetsBeaten.slice(0, 4).join(', ')
                                    : 'Balanced field coverage'}
                                </span>
                              </div>
                              <div className="bg-amber-950/25 border border-amber-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-amber-300 block">
                                  ⚠️ Key Threats (Slot 1/2/3 BR)
                                </span>
                                <span className="text-slate-300 font-mono text-[9.5px]">
                                  {modalLiveEvaluation.keyThreats && modalLiveEvaluation.keyThreats.length > 0
                                    ? modalLiveEvaluation.keyThreats.slice(0, 4).join(', ')
                                    : 'No severe lead+backline threats'}
                                </span>
                              </div>
                              <div className="bg-rose-950/25 border border-rose-500/30 rounded-lg px-2 py-1">
                                <span className="font-bold text-rose-300 block">
                                  🚨 Core Breakers (Slot 1/2/3 BR)
                                </span>
                                <span className="text-slate-300 font-mono text-[9.5px]">
                                  {modalLiveEvaluation.coreBreakers && modalLiveEvaluation.coreBreakers.length > 0
                                    ? modalLiveEvaluation.coreBreakers.slice(0, 4).join(', ')
                                    : 'None (0 in Top 50 Meta)'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {modalAutoDetectSummary && (
                            <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-[11px] text-emerald-200">
                              {modalAutoDetectSummary}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Slot 1 */}
                    <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-sky-400">
                            Slot 1 ({modalLiveEvaluation.archetype === 'ABB' ? 'Lead A' : modalLiveEvaluation.archetype === 'DUO' ? 'Core 1 Lead' : 'Lead'}, IVs &amp; Moveset)
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                              getSingleSlotBrTierInfo(modalLiveEvaluation.leadAggBr, tierThresholds).colorClass
                            }`}
                          >
                            Lead BR: {modalLiveEvaluation.leadAggBr}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const rec = getRecommendedMovesForPokemon(p1Name, newPresetLeague, p1Ivs);
                            if (rec) {
                              setP1Name(rec.name);
                              setP1Fast(rec.fastMove);
                              setP1C1(rec.chargedMove1);
                              setP1C2(rec.chargedMove2);
                              setP1Cp(rec.cp);
                            }
                          }}
                          className="text-[10px] text-sky-400 hover:text-sky-300 font-semibold"
                        >
                          Auto-Fill PvPoke Moves
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div className="col-span-2 relative">
                          <input
                            type="text"
                            value={p1Name}
                            onFocus={() => {
                              setActiveAutocompleteSlot(1);
                              setAutocompleteHighlightIdx(0);
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              setP1Name(val);
                              setActiveAutocompleteSlot(1);
                              setAutocompleteHighlightIdx(0);
                              const rec = getRecommendedMovesForPokemon(val, newPresetLeague, p1Ivs);
                              if (rec) {
                                if (!p1Fast.trim()) setP1Fast(rec.fastMove);
                                if (!p1C1.trim()) setP1C1(rec.chargedMove1);
                                if (!p1C2.trim()) setP1C2(rec.chargedMove2);
                                if (!p1Cp || p1Cp <= 0) setP1Cp(rec.cp);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (activeAutocompleteSlot !== 1 || slot1Suggestions.length === 0) return;
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev + 1) % slot1Suggestions.length);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev - 1 + slot1Suggestions.length) % slot1Suggestions.length);
                              } else if (e.key === 'Enter') {
                                const chosen = slot1Suggestions[autocompleteHighlightIdx] || slot1Suggestions[0];
                                if (chosen) {
                                  e.preventDefault();
                                  handleSelectAutocompletePokemon(1, chosen);
                                }
                              } else if (e.key === 'Escape') {
                                setActiveAutocompleteSlot(null);
                              }
                            }}
                            onBlur={() => {
                              setTimeout(() => {
                                setActiveAutocompleteSlot((prev) => (prev === 1 ? null : prev));
                              }, 180);
                              handleAutoFillSlotMoves(1, p1Name, newPresetLeague, p1Ivs);
                            }}
                            placeholder="Type Pokémon (e.g. Giratina, Ninetales)"
                            autoComplete="off"
                            className="w-full bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none rounded-lg px-2.5 py-1.5 text-xs text-white"
                            required
                          />
                          {activeAutocompleteSlot === 1 && slot1Suggestions.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto rounded-xl bg-slate-900 border border-sky-500/50 shadow-2xl divide-y divide-slate-800/80">
                              {slot1Suggestions.map((opt, idx) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectAutocompletePokemon(1, opt);
                                  }}
                                  className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                                    idx === autocompleteHighlightIdx
                                      ? 'bg-sky-500/25 text-white'
                                      : 'hover:bg-slate-800/90 text-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={26} />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-xs text-white truncate">{opt.name}</span>
                                        <span
                                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase ${
                                            opt.isShadow
                                              ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                                              : opt.isAlternateForm
                                              ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                              : 'bg-slate-800 text-slate-300 border-slate-700'
                                          }`}
                                        >
                                          {opt.formBadge}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {opt.fastMove} • {opt.chargedMove1} / {opt.chargedMove2}
                                        {resolveMegaPlusMove(opt.name, newPresetLeague) ? ` [+ ${resolveMegaPlusMove(opt.name, newPresetLeague)}]` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-mono font-bold text-sky-400 shrink-0">
                                    CP {opt.cp}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          type="number"
                          value={p1Cp || ''}
                          onChange={(e) => setP1Cp(parseInt(e.target.value) || 0)}
                          placeholder="CP (Auto)"
                          className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <IvTripletInput
                        compact
                        speciesName={p1Name}
                        league={newPresetLeague}
                        ivs={p1Ivs}
                        isBestBuddy={p1BestBuddy}
                        showBestBuddyToggle
                        showPresets
                        matchingBuilt={findMatchingBuiltPokemon(builtPokemonRoster, p1Name, newPresetLeague)}
                        onPickBuilt={(entry) => applyBuiltSpecimenToModalSlot(1, entry)}
                        savedHighlight={builtSaveFlashSlot === 'modal-s1'}
                        onSaveToBuilt={() => handleSaveModalSlotToBuilt(1)}
                        onChange={(next) => {
                          setP1Ivs(next.ivs);
                          setP1Cp(next.cp);
                          setP1BestBuddy(next.isBestBuddy);
                          setP1BuiltId(undefined);
                        }}
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <MoveAutocompleteInput
                          kind="fast"
                          speciesName={p1Name}
                          league={newPresetLeague}
                          value={p1Fast}
                          onChange={setP1Fast}
                          placeholder="Fast Move (Auto)"
                          ariaLabel="Slot 1 Fast Move"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          speciesName={p1Name}
                          league={newPresetLeague}
                          value={p1C1}
                          onChange={setP1C1}
                          placeholder="Charged 1 (Auto)"
                          ariaLabel="Slot 1 Charged Move 1"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          align="right"
                          speciesName={p1Name}
                          league={newPresetLeague}
                          value={p1C2}
                          onChange={setP1C2}
                          placeholder="Charged 2 (Auto)"
                          ariaLabel="Slot 1 Charged Move 2"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                      {(() => {
                        const availMegas = getAvailableMegaFormsForSpecies(p1Name);
                        if (availMegas.length === 0) return null;
                        const activeMega = availMegas.find(
                          (mf) => mf.toLowerCase() === (p1MegaForm || '').toLowerCase()
                        );
                        const estMegaCp = activeMega
                          ? computeMegaFormCpFromBaseSlot(
                              { name: p1Name, cp: p1Cp, ivs: p1Ivs, isBestBuddy: p1BestBuddy },
                              activeMega,
                              newPresetLeague
                            )
                          : null;
                        const handlePickMega = (mf?: string) => {
                          setP1MegaForm(mf);
                          if (mf) {
                            setP2MegaForm(undefined);
                            setP3MegaForm(undefined);
                          }
                          if (isMegaOrPrimalSpecies(p1Name)) {
                            const baseOnly = stripMegaOrPrimalToBaseName(p1Name);
                            setP1Name(baseOnly);
                            const baseRec = getRecommendedMovesForPokemon(baseOnly, newPresetLeague, p1Ivs, p1BestBuddy);
                            if (baseRec?.cp) setP1Cp(baseRec.cp);
                          }
                        };
                        return (
                          <div className="px-2.5 py-1.5 rounded-lg bg-fuchsia-950/40 border border-fuchsia-500/40 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                              <span className={activeMega ? 'text-fuchsia-200' : 'text-purple-200'}>
                                {activeMega
                                  ? `${activeMega}${estMegaCp ? ` (CP ${estMegaCp} in Mega Pools)` : ''}`
                                  : 'Mega / Primal in Mega Leagues: Off'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePickMega(undefined)}
                                className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                  !activeMega
                                    ? 'bg-slate-700 border-slate-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Off
                              </button>
                              {availMegas.map((mf) => {
                                const isSel = activeMega?.toLowerCase() === mf.toLowerCase();
                                const shortLbl = formatShortMegaVariantChipLabel(mf);
                                const chipText = shortLbl === 'Mega' ? 'Mega Evo' : shortLbl;
                                return (
                                  <button
                                    key={`p1-mega-${mf}`}
                                    type="button"
                                    onClick={() => handlePickMega(mf)}
                                    className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                      isSel
                                        ? 'bg-fuchsia-700 border-fuchsia-300 text-white shadow'
                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                    }`}
                                  >
                                    <MegaMetaText text={chipText} iconHeightPx={9.5} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                      {resolveMegaPlusMove(p1MegaForm || p1Name, newPresetLeague) && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-purple-950/60 border border-purple-500/50 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                            <span className={p1PlusLevel <= 0 ? 'text-slate-400' : 'text-purple-200'}>
                              🔥 +3rd Move: {resolveMegaPlusMove(p1MegaForm || p1Name, newPresetLeague)} •{' '}
                              {p1PlusLevel <= 0
                                ? 'Off (Not Unlocked)'
                                : `Lv${p1PlusLevel} (${(1.0 + (p1PlusLevel - 1) * 0.1).toFixed(1)}x Power)`}
                            </span>
                            <span className="text-[9.5px] text-amber-300/90">Opp Assumed = Lv4 (1.3x)</span>
                          </div>
                          <div className="grid grid-cols-5 gap-1">
                            {[
                              { lv: 0, label: 'Off' },
                              { lv: 1, label: 'Lv1 (1.0x)' },
                              { lv: 2, label: 'Lv2 (1.1x)' },
                              { lv: 3, label: 'Lv3 (1.2x)' },
                              { lv: 4, label: 'Lv4 (1.3x)' }
                            ].map((opt) => {
                              const active = p1PlusLevel === opt.lv;
                              return (
                                <button
                                  key={`p1-plus-${opt.lv}`}
                                  type="button"
                                  onClick={() => setP1PlusLevel(opt.lv)}
                                  className={`py-1 px-1 rounded text-[9.5px] font-mono font-bold border transition ${
                                    active
                                      ? opt.lv === 0
                                        ? 'bg-rose-600/80 border-rose-400 text-white'
                                        : 'bg-purple-600 border-purple-300 text-white shadow'
                                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {modalRoleRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                            <span>✨ Top 5 Recommended Lead Upgrades (Top-200 Meta • One-Tap Replace):</span>
                            <span className="text-slate-400 font-mono">Current Lead BR: {modalRoleRecommendations.currentLeadBr}</span>
                          </div>
                          {modalRoleRecommendations.slot1LeadUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-emerald-400 font-semibold">
                              ✅ Optimal Lead — No higher-scoring Top-200 upgrade found!
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {modalRoleRecommendations.slot1LeadUpgrades.map((sug, idx) => (
                                <button
                                  key={sug.candidate.name}
                                  type="button"
                                  onClick={() => handleApplyRoleUpgradeChip(1, sug)}
                                  className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={`${sug.summaryBadge} • Moves: ${sug.candidate.fastMove} + ${sug.candidate.chargedMove1}/${sug.candidate.chargedMove2}${resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-emerald-200 truncate">
                                      #{idx + 1} {sug.candidate.name}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      {sug.deltaMachBr >= 0 ? `+${sug.deltaMachBr}` : sug.deltaMachBr} Core BR
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-emerald-300/90 truncate">
                                    {sug.candidate.fastMove} + {sug.candidate.chargedMove1}/{sug.candidate.chargedMove2}
                                    {resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Lead BR {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Core {sug.newMachineAggBr} [{sug.newArchetype}]
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {modalMovesetRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-300">
                            <span>🎯 Best 3 Alternate Movesets for {p1Name || 'Slot 1'} (Team Rating &amp; Lead Positional BR):</span>
                            <span className="text-slate-400 font-mono">Current Lead BR: {modalMovesetRecommendations.baselineEval.leadAggBr}</span>
                          </div>
                          {modalMovesetRecommendations.slot1MovesetUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-indigo-300 font-semibold">
                              No alternate move combinations found for this Pokémon.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 gap-1.5">
                              {modalMovesetRecommendations.slot1MovesetUpgrades.map((sug, idx) => (
                                <button
                                  key={`s1-move-${idx}-${sug.proposedFastMove}-${sug.proposedChargedMove1}-${sug.proposedChargedMove2}`}
                                  type="button"
                                  onClick={() => handleApplyMovesetUpgradeChip(sug)}
                                  className="px-2 py-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={sug.summaryBadge}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-indigo-200 truncate">
                                      #{idx + 1} {sug.proposedFastMove} + {sug.proposedChargedMove1} / {sug.proposedChargedMove2}
                                      {resolveMegaPlusMove(sug.pokemonName, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.pokemonName, newPresetLeague)} [Mega4]` : ''}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      Team Core {sug.newMachineBr} ({sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : sug.deltaMachineBr})
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Positional Lead BR: {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Team Lead Agg: {sug.newLeadAggBr} ({sug.deltaLeadAggBr >= 0 ? `+${sug.deltaLeadAggBr}` : sug.deltaLeadAggBr})
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Slot 2 */}
                    <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-purple-400">
                            Slot 2 ({modalLiveEvaluation.archetype === 'ABB' ? 'Bait Swap B1' : modalLiveEvaluation.archetype === 'DUO' ? 'Pivot Safe Swap' : 'Safe Swap'}, IVs &amp; Moveset)
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                              getSingleSlotBrTierInfo(modalLiveEvaluation.safeSwapBr, tierThresholds).colorClass
                            }`}
                          >
                            Swap BR: {modalLiveEvaluation.safeSwapBr}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const rec = getRecommendedMovesForPokemon(p2Name, newPresetLeague, p2Ivs);
                            if (rec) {
                              setP2Name(rec.name);
                              setP2Fast(rec.fastMove);
                              setP2C1(rec.chargedMove1);
                              setP2C2(rec.chargedMove2);
                              setP2Cp(rec.cp);
                            }
                          }}
                          className="text-[10px] text-purple-400 hover:text-purple-300 font-semibold"
                        >
                          Auto-Fill PvPoke Moves
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div className="col-span-2 relative">
                          <input
                            type="text"
                            value={p2Name}
                            onFocus={() => {
                              setActiveAutocompleteSlot(2);
                              setAutocompleteHighlightIdx(0);
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              setP2Name(val);
                              setActiveAutocompleteSlot(2);
                              setAutocompleteHighlightIdx(0);
                              const rec = getRecommendedMovesForPokemon(val, newPresetLeague, p2Ivs);
                              if (rec) {
                                if (!p2Fast.trim()) setP2Fast(rec.fastMove);
                                if (!p2C1.trim()) setP2C1(rec.chargedMove1);
                                if (!p2C2.trim()) setP2C2(rec.chargedMove2);
                                if (!p2Cp || p2Cp <= 0) setP2Cp(rec.cp);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (activeAutocompleteSlot !== 2 || slot2Suggestions.length === 0) return;
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev + 1) % slot2Suggestions.length);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev - 1 + slot2Suggestions.length) % slot2Suggestions.length);
                              } else if (e.key === 'Enter') {
                                const chosen = slot2Suggestions[autocompleteHighlightIdx] || slot2Suggestions[0];
                                if (chosen) {
                                  e.preventDefault();
                                  handleSelectAutocompletePokemon(2, chosen);
                                }
                              } else if (e.key === 'Escape') {
                                setActiveAutocompleteSlot(null);
                              }
                            }}
                            onBlur={() => {
                              setTimeout(() => {
                                setActiveAutocompleteSlot((prev) => (prev === 2 ? null : prev));
                              }, 180);
                              handleAutoFillSlotMoves(2, p2Name, newPresetLeague, p2Ivs);
                            }}
                            placeholder="Type Pokémon (e.g. Feraligatr, Marowak)"
                            autoComplete="off"
                            className="w-full bg-slate-900 border border-slate-700 focus:border-purple-400 focus:outline-none rounded-lg px-2.5 py-1.5 text-xs text-white"
                            required
                          />
                          {activeAutocompleteSlot === 2 && slot2Suggestions.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto rounded-xl bg-slate-900 border border-purple-500/50 shadow-2xl divide-y divide-slate-800/80">
                              {slot2Suggestions.map((opt, idx) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectAutocompletePokemon(2, opt);
                                  }}
                                  className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                                    idx === autocompleteHighlightIdx
                                      ? 'bg-purple-500/25 text-white'
                                      : 'hover:bg-slate-800/90 text-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={26} />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-xs text-white truncate">{opt.name}</span>
                                        <span
                                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase ${
                                            opt.isShadow
                                              ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                                              : opt.isAlternateForm
                                              ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                              : 'bg-slate-800 text-slate-300 border-slate-700'
                                          }`}
                                        >
                                          {opt.formBadge}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {opt.fastMove} • {opt.chargedMove1} / {opt.chargedMove2}
                                        {resolveMegaPlusMove(opt.name, newPresetLeague) ? ` [+ ${resolveMegaPlusMove(opt.name, newPresetLeague)}]` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-mono font-bold text-purple-300 shrink-0">
                                    CP {opt.cp}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          type="number"
                          value={p2Cp || ''}
                          onChange={(e) => setP2Cp(parseInt(e.target.value) || 0)}
                          placeholder="CP (Auto)"
                          className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <IvTripletInput
                        compact
                        speciesName={p2Name}
                        league={newPresetLeague}
                        ivs={p2Ivs}
                        isBestBuddy={p2BestBuddy}
                        showBestBuddyToggle
                        showPresets
                        matchingBuilt={findMatchingBuiltPokemon(builtPokemonRoster, p2Name, newPresetLeague)}
                        onPickBuilt={(entry) => applyBuiltSpecimenToModalSlot(2, entry)}
                        savedHighlight={builtSaveFlashSlot === 'modal-s2'}
                        onSaveToBuilt={() => handleSaveModalSlotToBuilt(2)}
                        onChange={(next) => {
                          setP2Ivs(next.ivs);
                          setP2Cp(next.cp);
                          setP2BestBuddy(next.isBestBuddy);
                          setP2BuiltId(undefined);
                        }}
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <MoveAutocompleteInput
                          kind="fast"
                          speciesName={p2Name}
                          league={newPresetLeague}
                          value={p2Fast}
                          onChange={setP2Fast}
                          placeholder="Fast Move (Auto)"
                          ariaLabel="Slot 2 Fast Move"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          speciesName={p2Name}
                          league={newPresetLeague}
                          value={p2C1}
                          onChange={setP2C1}
                          placeholder="Charged 1 (Auto)"
                          ariaLabel="Slot 2 Charged Move 1"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          align="right"
                          speciesName={p2Name}
                          league={newPresetLeague}
                          value={p2C2}
                          onChange={setP2C2}
                          placeholder="Charged 2 (Auto)"
                          ariaLabel="Slot 2 Charged Move 2"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                      {(() => {
                        const availMegas = getAvailableMegaFormsForSpecies(p2Name);
                        if (availMegas.length === 0) return null;
                        const activeMega = availMegas.find(
                          (mf) => mf.toLowerCase() === (p2MegaForm || '').toLowerCase()
                        );
                        const estMegaCp = activeMega
                          ? computeMegaFormCpFromBaseSlot(
                              { name: p2Name, cp: p2Cp, ivs: p2Ivs, isBestBuddy: p2BestBuddy },
                              activeMega,
                              newPresetLeague
                            )
                          : null;
                        const handlePickMega = (mf?: string) => {
                          setP2MegaForm(mf);
                          if (mf) {
                            setP1MegaForm(undefined);
                            setP3MegaForm(undefined);
                          }
                          if (isMegaOrPrimalSpecies(p2Name)) {
                            const baseOnly = stripMegaOrPrimalToBaseName(p2Name);
                            setP2Name(baseOnly);
                            const baseRec = getRecommendedMovesForPokemon(baseOnly, newPresetLeague, p2Ivs, p2BestBuddy);
                            if (baseRec?.cp) setP2Cp(baseRec.cp);
                          }
                        };
                        return (
                          <div className="px-2.5 py-1.5 rounded-lg bg-fuchsia-950/40 border border-fuchsia-500/40 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                              <span className={activeMega ? 'text-fuchsia-200' : 'text-purple-200'}>
                                {activeMega
                                  ? `${activeMega}${estMegaCp ? ` (CP ${estMegaCp} in Mega Pools)` : ''}`
                                  : 'Mega / Primal in Mega Leagues: Off'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePickMega(undefined)}
                                className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                  !activeMega
                                    ? 'bg-slate-700 border-slate-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Off
                              </button>
                              {availMegas.map((mf) => {
                                const isSel = activeMega?.toLowerCase() === mf.toLowerCase();
                                const shortLbl = formatShortMegaVariantChipLabel(mf);
                                const chipText = shortLbl === 'Mega' ? 'Mega Evo' : shortLbl;
                                return (
                                  <button
                                    key={`p2-mega-${mf}`}
                                    type="button"
                                    onClick={() => handlePickMega(mf)}
                                    className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                      isSel
                                        ? 'bg-fuchsia-700 border-fuchsia-300 text-white shadow'
                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                    }`}
                                  >
                                    <MegaMetaText text={chipText} iconHeightPx={9.5} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                      {resolveMegaPlusMove(p2MegaForm || p2Name, newPresetLeague) && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-purple-950/60 border border-purple-500/50 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                            <span className={p2PlusLevel <= 0 ? 'text-slate-400' : 'text-purple-200'}>
                              🔥 +3rd Move: {resolveMegaPlusMove(p2MegaForm || p2Name, newPresetLeague)} •{' '}
                              {p2PlusLevel <= 0
                                ? 'Off (Not Unlocked)'
                                : `Lv${p2PlusLevel} (${(1.0 + (p2PlusLevel - 1) * 0.1).toFixed(1)}x Power)`}
                            </span>
                            <span className="text-[9.5px] text-amber-300/90">Opp Assumed = Lv4 (1.3x)</span>
                          </div>
                          <div className="grid grid-cols-5 gap-1">
                            {[
                              { lv: 0, label: 'Off' },
                              { lv: 1, label: 'Lv1 (1.0x)' },
                              { lv: 2, label: 'Lv2 (1.1x)' },
                              { lv: 3, label: 'Lv3 (1.2x)' },
                              { lv: 4, label: 'Lv4 (1.3x)' }
                            ].map((opt) => {
                              const active = p2PlusLevel === opt.lv;
                              return (
                                <button
                                  key={`p2-plus-${opt.lv}`}
                                  type="button"
                                  onClick={() => setP2PlusLevel(opt.lv)}
                                  className={`py-1 px-1 rounded text-[9.5px] font-mono font-bold border transition ${
                                    active
                                      ? opt.lv === 0
                                        ? 'bg-rose-600/80 border-rose-400 text-white'
                                        : 'bg-purple-600 border-purple-300 text-white shadow'
                                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {modalRoleRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                            <span>✨ Top 5 Recommended Safe Swap Upgrades (Top-200 Meta • One-Tap Replace):</span>
                            <span className="text-slate-400 font-mono">Current Swap BR: {modalRoleRecommendations.currentSafeSwapBr}</span>
                          </div>
                          {modalRoleRecommendations.slot2SafeSwapUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-emerald-400 font-semibold">
                              ✅ Optimal Safe Swap — No higher-scoring Top-200 upgrade found!
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {modalRoleRecommendations.slot2SafeSwapUpgrades.map((sug, idx) => (
                                <button
                                  key={sug.candidate.name}
                                  type="button"
                                  onClick={() => handleApplyRoleUpgradeChip(2, sug)}
                                  className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={`${sug.summaryBadge} • Moves: ${sug.candidate.fastMove} + ${sug.candidate.chargedMove1}/${sug.candidate.chargedMove2}${resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-emerald-200 truncate">
                                      #{idx + 1} {sug.candidate.name}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      {sug.deltaMachBr >= 0 ? `+${sug.deltaMachBr}` : sug.deltaMachBr} Core BR
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-emerald-300/90 truncate">
                                    {sug.candidate.fastMove} + {sug.candidate.chargedMove1}/{sug.candidate.chargedMove2}
                                    {resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Swap BR {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Core {sug.newMachineAggBr} [{sug.newArchetype}]
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {modalMovesetRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-300">
                            <span>🎯 Best 3 Alternate Movesets for {p2Name || 'Slot 2'} (Team Rating &amp; Swap Positional BR):</span>
                            <span className="text-slate-400 font-mono">Current Swap BR: {modalMovesetRecommendations.baselineEval.safeSwapBr}</span>
                          </div>
                          {modalMovesetRecommendations.slot2MovesetUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-indigo-300 font-semibold">
                              No alternate move combinations found for this Pokémon.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 gap-1.5">
                              {modalMovesetRecommendations.slot2MovesetUpgrades.map((sug, idx) => (
                                <button
                                  key={`s2-move-${idx}-${sug.proposedFastMove}-${sug.proposedChargedMove1}-${sug.proposedChargedMove2}`}
                                  type="button"
                                  onClick={() => handleApplyMovesetUpgradeChip(sug)}
                                  className="px-2 py-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={sug.summaryBadge}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-indigo-200 truncate">
                                      #{idx + 1} {sug.proposedFastMove} + {sug.proposedChargedMove1} / {sug.proposedChargedMove2}
                                      {resolveMegaPlusMove(sug.pokemonName, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.pokemonName, newPresetLeague)} [Mega4]` : ''}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      Team Core {sug.newMachineBr} ({sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : sug.deltaMachineBr})
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Positional Swap BR: {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Team Lead Agg: {sug.newLeadAggBr} ({sug.deltaLeadAggBr >= 0 ? `+${sug.deltaLeadAggBr}` : sug.deltaLeadAggBr})
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Slot 3 */}
                    <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-amber-400">
                            Slot 3 ({modalLiveEvaluation.archetype === 'ABB' ? 'Sweeper B2' : modalLiveEvaluation.archetype === 'DUO' ? 'Core 2 Co-Core' : 'Closer'}, IVs &amp; Moveset)
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                              getSingleSlotBrTierInfo(modalLiveEvaluation.closerSwapBr, tierThresholds).colorClass
                            }`}
                          >
                            Swap BR: {modalLiveEvaluation.closerSwapBr}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const rec = getRecommendedMovesForPokemon(p3Name, newPresetLeague, p3Ivs);
                            if (rec) {
                              setP3Name(rec.name);
                              setP3Fast(rec.fastMove);
                              setP3C1(rec.chargedMove1);
                              setP3C2(rec.chargedMove2);
                              setP3Cp(rec.cp);
                            }
                          }}
                          className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold"
                        >
                          Auto-Fill PvPoke Moves
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div className="col-span-2 relative">
                          <input
                            type="text"
                            value={p3Name}
                            onFocus={() => {
                              setActiveAutocompleteSlot(3);
                              setAutocompleteHighlightIdx(0);
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              setP3Name(val);
                              setActiveAutocompleteSlot(3);
                              setAutocompleteHighlightIdx(0);
                              const rec = getRecommendedMovesForPokemon(val, newPresetLeague, p3Ivs);
                              if (rec) {
                                if (!p3Fast.trim()) setP3Fast(rec.fastMove);
                                if (!p3C1.trim()) setP3C1(rec.chargedMove1);
                                if (!p3C2.trim()) setP3C2(rec.chargedMove2);
                                if (!p3Cp || p3Cp <= 0) setP3Cp(rec.cp);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (activeAutocompleteSlot !== 3 || slot3Suggestions.length === 0) return;
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev + 1) % slot3Suggestions.length);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setAutocompleteHighlightIdx((prev) => (prev - 1 + slot3Suggestions.length) % slot3Suggestions.length);
                              } else if (e.key === 'Enter') {
                                const chosen = slot3Suggestions[autocompleteHighlightIdx] || slot3Suggestions[0];
                                if (chosen) {
                                  e.preventDefault();
                                  handleSelectAutocompletePokemon(3, chosen);
                                }
                              } else if (e.key === 'Escape') {
                                setActiveAutocompleteSlot(null);
                              }
                            }}
                            onBlur={() => {
                              setTimeout(() => {
                                setActiveAutocompleteSlot((prev) => (prev === 3 ? null : prev));
                              }, 180);
                              handleAutoFillSlotMoves(3, p3Name, newPresetLeague, p3Ivs);
                            }}
                            placeholder="Type Pokémon (e.g. Zacian, Weezing)"
                            autoComplete="off"
                            className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none rounded-lg px-2.5 py-1.5 text-xs text-white"
                            required
                          />
                          {activeAutocompleteSlot === 3 && slot3Suggestions.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto rounded-xl bg-slate-900 border border-amber-500/50 shadow-2xl divide-y divide-slate-800/80">
                              {slot3Suggestions.map((opt, idx) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectAutocompletePokemon(3, opt);
                                  }}
                                  className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                                    idx === autocompleteHighlightIdx
                                      ? 'bg-amber-500/25 text-white'
                                      : 'hover:bg-slate-800/90 text-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={26} />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-xs text-white truncate">{opt.name}</span>
                                        <span
                                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase ${
                                            opt.isShadow
                                              ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                                              : opt.isAlternateForm
                                              ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                              : 'bg-slate-800 text-slate-300 border-slate-700'
                                          }`}
                                        >
                                          {opt.formBadge}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {opt.fastMove} • {opt.chargedMove1} / {opt.chargedMove2}
                                        {resolveMegaPlusMove(opt.name, newPresetLeague) ? ` [+ ${resolveMegaPlusMove(opt.name, newPresetLeague)}]` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-mono font-bold text-amber-300 shrink-0">
                                    CP {opt.cp}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          type="number"
                          value={p3Cp || ''}
                          onChange={(e) => setP3Cp(parseInt(e.target.value) || 0)}
                          placeholder="CP (Auto)"
                          className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <IvTripletInput
                        compact
                        speciesName={p3Name}
                        league={newPresetLeague}
                        ivs={p3Ivs}
                        isBestBuddy={p3BestBuddy}
                        showBestBuddyToggle
                        showPresets
                        matchingBuilt={findMatchingBuiltPokemon(builtPokemonRoster, p3Name, newPresetLeague)}
                        onPickBuilt={(entry) => applyBuiltSpecimenToModalSlot(3, entry)}
                        savedHighlight={builtSaveFlashSlot === 'modal-s3'}
                        onSaveToBuilt={() => handleSaveModalSlotToBuilt(3)}
                        onChange={(next) => {
                          setP3Ivs(next.ivs);
                          setP3Cp(next.cp);
                          setP3BestBuddy(next.isBestBuddy);
                          setP3BuiltId(undefined);
                        }}
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <MoveAutocompleteInput
                          kind="fast"
                          speciesName={p3Name}
                          league={newPresetLeague}
                          value={p3Fast}
                          onChange={setP3Fast}
                          placeholder="Fast Move (Auto)"
                          ariaLabel="Slot 3 Fast Move"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          speciesName={p3Name}
                          league={newPresetLeague}
                          value={p3C1}
                          onChange={setP3C1}
                          placeholder="Charged 1 (Auto)"
                          ariaLabel="Slot 3 Charged Move 1"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                        <MoveAutocompleteInput
                          kind="charged"
                          align="right"
                          speciesName={p3Name}
                          league={newPresetLeague}
                          value={p3C2}
                          onChange={setP3C2}
                          placeholder="Charged 2 (Auto)"
                          ariaLabel="Slot 3 Charged Move 2"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                      {(() => {
                        const availMegas = getAvailableMegaFormsForSpecies(p3Name);
                        if (availMegas.length === 0) return null;
                        const activeMega = availMegas.find(
                          (mf) => mf.toLowerCase() === (p3MegaForm || '').toLowerCase()
                        );
                        const estMegaCp = activeMega
                          ? computeMegaFormCpFromBaseSlot(
                              { name: p3Name, cp: p3Cp, ivs: p3Ivs, isBestBuddy: p3BestBuddy },
                              activeMega,
                              newPresetLeague
                            )
                          : null;
                        const handlePickMega = (mf?: string) => {
                          setP3MegaForm(mf);
                          if (mf) {
                            setP1MegaForm(undefined);
                            setP2MegaForm(undefined);
                          }
                          if (isMegaOrPrimalSpecies(p3Name)) {
                            const baseOnly = stripMegaOrPrimalToBaseName(p3Name);
                            setP3Name(baseOnly);
                            const baseRec = getRecommendedMovesForPokemon(baseOnly, newPresetLeague, p3Ivs, p3BestBuddy);
                            if (baseRec?.cp) setP3Cp(baseRec.cp);
                          }
                        };
                        return (
                          <div className="px-2.5 py-1.5 rounded-lg bg-fuchsia-950/40 border border-fuchsia-500/40 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                              <span className={activeMega ? 'text-fuchsia-200' : 'text-purple-200'}>
                                {activeMega
                                  ? `${activeMega}${estMegaCp ? ` (CP ${estMegaCp} in Mega Pools)` : ''}`
                                  : 'Mega / Primal in Mega Leagues: Off'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePickMega(undefined)}
                                className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                  !activeMega
                                    ? 'bg-slate-700 border-slate-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                Off
                              </button>
                              {availMegas.map((mf) => {
                                const isSel = activeMega?.toLowerCase() === mf.toLowerCase();
                                const shortLbl = formatShortMegaVariantChipLabel(mf);
                                const chipText = shortLbl === 'Mega' ? 'Mega Evo' : shortLbl;
                                return (
                                  <button
                                    key={`p3-mega-${mf}`}
                                    type="button"
                                    onClick={() => handlePickMega(mf)}
                                    className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                                      isSel
                                        ? 'bg-fuchsia-700 border-fuchsia-300 text-white shadow'
                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                    }`}
                                  >
                                    <MegaMetaText text={chipText} iconHeightPx={9.5} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                      {resolveMegaPlusMove(p3MegaForm || p3Name, newPresetLeague) && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-purple-950/60 border border-purple-500/50 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
                            <span className={p3PlusLevel <= 0 ? 'text-slate-400' : 'text-purple-200'}>
                              🔥 +3rd Move: {resolveMegaPlusMove(p3MegaForm || p3Name, newPresetLeague)} •{' '}
                              {p3PlusLevel <= 0
                                ? 'Off (Not Unlocked)'
                                : `Lv${p3PlusLevel} (${(1.0 + (p3PlusLevel - 1) * 0.1).toFixed(1)}x Power)`}
                            </span>
                            <span className="text-[9.5px] text-amber-300/90">Opp Assumed = Lv4 (1.3x)</span>
                          </div>
                          <div className="grid grid-cols-5 gap-1">
                            {[
                              { lv: 0, label: 'Off' },
                              { lv: 1, label: 'Lv1 (1.0x)' },
                              { lv: 2, label: 'Lv2 (1.1x)' },
                              { lv: 3, label: 'Lv3 (1.2x)' },
                              { lv: 4, label: 'Lv4 (1.3x)' }
                            ].map((opt) => {
                              const active = p3PlusLevel === opt.lv;
                              return (
                                <button
                                  key={`p3-plus-${opt.lv}`}
                                  type="button"
                                  onClick={() => setP3PlusLevel(opt.lv)}
                                  className={`py-1 px-1 rounded text-[9.5px] font-mono font-bold border transition ${
                                    active
                                      ? opt.lv === 0
                                        ? 'bg-rose-600/80 border-rose-400 text-white'
                                        : 'bg-purple-600 border-purple-300 text-white shadow'
                                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {modalRoleRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                            <span>✨ Top 5 Recommended Closer Upgrades (Top-200 Meta • One-Tap Replace):</span>
                            <span className="text-slate-400 font-mono">Current Closer BR: {modalRoleRecommendations.currentCloserBr}</span>
                          </div>
                          {modalRoleRecommendations.slot3CloserUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-emerald-400 font-semibold">
                              ✅ Optimal Closer — No higher-scoring Top-200 upgrade found!
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {modalRoleRecommendations.slot3CloserUpgrades.map((sug, idx) => (
                                <button
                                  key={sug.candidate.name}
                                  type="button"
                                  onClick={() => handleApplyRoleUpgradeChip(3, sug)}
                                  className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={`${sug.summaryBadge} • Moves: ${sug.candidate.fastMove} + ${sug.candidate.chargedMove1}/${sug.candidate.chargedMove2}${resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-emerald-200 truncate">
                                      #{idx + 1} {sug.candidate.name}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      {sug.deltaMachBr >= 0 ? `+${sug.deltaMachBr}` : sug.deltaMachBr} Core BR
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-emerald-300/90 truncate">
                                    {sug.candidate.fastMove} + {sug.candidate.chargedMove1}/{sug.candidate.chargedMove2}
                                    {resolveMegaPlusMove(sug.candidate.name, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.candidate.name, newPresetLeague)} [Mega4]` : ''}
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Swap BR {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Core {sug.newMachineAggBr} [{sug.newArchetype}]
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {modalMovesetRecommendations && (
                        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-300">
                            <span>🎯 Best 3 Alternate Movesets for {p3Name || 'Slot 3'} (Team Rating &amp; Closer Positional BR):</span>
                            <span className="text-slate-400 font-mono">Current Closer BR: {modalMovesetRecommendations.baselineEval.closerBr}</span>
                          </div>
                          {modalMovesetRecommendations.slot3MovesetUpgrades.length === 0 ? (
                            <div className="text-[10.5px] text-indigo-300 font-semibold">
                              No alternate move combinations found for this Pokémon.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 gap-1.5">
                              {modalMovesetRecommendations.slot3MovesetUpgrades.map((sug, idx) => (
                                <button
                                  key={`s3-move-${idx}-${sug.proposedFastMove}-${sug.proposedChargedMove1}-${sug.proposedChargedMove2}`}
                                  type="button"
                                  onClick={() => handleApplyMovesetUpgradeChip(sug)}
                                  className="px-2 py-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-500/50 text-left transition flex flex-col justify-between gap-0.5"
                                  title={sug.summaryBadge}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-extrabold text-indigo-200 truncate">
                                      #{idx + 1} {sug.proposedFastMove} + {sug.proposedChargedMove1} / {sug.proposedChargedMove2}
                                      {resolveMegaPlusMove(sug.pokemonName, newPresetLeague) ? ` + ${resolveMegaPlusMove(sug.pokemonName, newPresetLeague)} [Mega4]` : ''}
                                    </span>
                                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                                      Team Core {sug.newMachineBr} ({sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : sug.deltaMachineBr})
                                    </span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                                    Positional Closer BR: {sug.newRoleBr} ({sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Swap BR: {sug.newSwapBr}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-amber-300">
                          📝 Custom Coaching Advice (Synced to Android HUD &amp; Pre-Battle Card)
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">
                          {newPresetCustomCoachingAdvice.length}/500
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={newPresetCustomCoachingAdvice}
                        onChange={(e) => setNewPresetCustomCoachingAdvice(e.target.value)}
                        placeholder="Optional custom notes: lead alignment rules, safe-swap bait sequence, shield conditions..."
                        className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none resize-y"
                      />
                    </div>

                    <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewPresetOpen(false);
                          setEditingPresetId(null);
                          setActiveAutocompleteSlot(null);
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20"
                      >
                        {editingPresetId ? 'Save Team & Moves' : 'Create Preset'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            PAGE 3: GBL BATTLE LOG, SEASON EXPORT & INTERACTIVE POST-GAME REPLAY
           ========================================================================= */}
        {activeTab === 'battle_log' && (() => {
          const nowMs = Date.now();
          const currentSeason =
            seasonsList.find((s) => nowMs >= s.startMs && nowMs <= s.endMs) || seasonsList[0] || DEFAULT_SEASONS_FALLBACK[0];
          const currIdx = seasonsList.indexOf(currentSeason);
          const prevSeason =
            currIdx >= 0 && currIdx + 1 < seasonsList.length
              ? seasonsList[currIdx + 1]
              : DEFAULT_SEASONS_FALLBACK[1];

          const filterByRange = (
            entries: WebBattleLogEntry[],
            rangeCode: 'DAY' | 'YESTERDAY' | 'WEEK' | 'CURRENT_SEASON' | 'PREVIOUS_SEASON' | 'ALL'
          ) => {
            const startOfToday = new Date();
            startOfToday.setHours(0, 0, 0, 0);
            const startOfYesterday = new Date(startOfToday);
            startOfYesterday.setDate(startOfYesterday.getDate() - 1);
            const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
            const isPastGrace = nowMs > currentSeason.startMs + 14 * 24 * 60 * 60 * 1000;
            return entries.filter((e) => {
              if ((webMembershipTier === 'free' || webMembershipTier === 'comp') && e.timestampMs < currentSeason.startMs && isPastGrace) {
                return false;
              }
              const leagueOk = matchesTwoTierLeagueFilter(
                e.league,
                logFilterCpTier,
                logFilterLeague,
                appCombatMode
              );
              const teamOk =
                logFilterTeamId === 'ALL TEAMS' ||
                e.presetId === logFilterTeamId ||
                e.userTeamName === presets.find((p) => p.id === logFilterTeamId)?.name;
              const timeOk =
                rangeCode === 'DAY'
                  ? e.timestampMs >= startOfToday.getTime()
                  : rangeCode === 'YESTERDAY'
                  ? e.timestampMs >= startOfYesterday.getTime() && e.timestampMs < startOfToday.getTime()
                  : rangeCode === 'WEEK'
                  ? e.timestampMs >= sevenDaysAgo
                  : rangeCode === 'CURRENT_SEASON'
                  ? e.timestampMs >= currentSeason.startMs && e.timestampMs <= currentSeason.endMs
                  : rangeCode === 'PREVIOUS_SEASON'
                  ? e.timestampMs >= prevSeason.startMs && e.timestampMs <= prevSeason.endMs
                  : true;
              return leagueOk && teamOk && timeOk;
            });
          };

          const filteredLogs = filterByRange(battleLogs, logFilterTimeframe);
          const wins = filteredLogs.filter((e) => e.result === 'WIN').length;
          const losses = filteredLogs.filter((e) => e.result === 'LOSS').length;
          const total = wins + losses;
          const winRate = total > 0 ? Math.round((wins * 100) / total) : 0;
          const favCount = filteredLogs.filter((e) => e.leadMatchup === 'FAVORABLE').length;
          const neuCount = filteredLogs.filter((e) => e.leadMatchup === 'NEUTRAL').length;
          const negCount = filteredLogs.filter((e) => e.leadMatchup === 'NEGATIVE').length;
          const aggregateWae = calculateAggregateWAE(filteredLogs, presets);

          const aiTimelineByBattleId = new Map<string, BattleTimelineEvent[]>();
          aiTrainingLogs.forEach((rec) => {
            if (rec?.battleId && Array.isArray(rec.timelineEvents) && rec.timelineEvents.length > 0) {
              aiTimelineByBattleId.set(rec.battleId, rec.timelineEvents);
            }
          });
          const coachAuditByEntryId = new Map<string, BattleCoachAuditSummary>();
          const spotlightInputs = filteredLogs.map((entry) => {
            const audit =
              entry.coachAudit && entry.coachAudit.schemaVer >= COACH_AUDIT_SCHEMA_VER
                ? entry.coachAudit
                : resolveLogEntryCoachAudit(entry, presets, aiTimelineByBattleId.get(entry.id) || null) ||
                  entry.coachAudit ||
                  null;
            if (audit) {
              coachAuditByEntryId.set(entry.id, audit);
            }
            return {
              id: entry.id,
              timestampMs: entry.timestampMs,
              coachAudit: audit
            };
          });
          const freeSpotlightIds = computeFreeSetSpotlightIdsWeb(spotlightInputs);

          // Group filtered logs into 5-battle Coach Sets globally so sets spanning midnight appear on each day
          const globalCrossDaySets = groupBattlesIntoCoachSetsAcrossDays(filteredLogs, (e) =>
            new Date(e.timestampMs).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            })
          );
          let prevGlobalSetReportWeb: SetCoachAuditReport | null = null;
          const globalAuditedSets = globalCrossDaySets.flatMap((grp) => {
            const entriesWithAudit: WebBattleLogEntry[] = grp.entries.map((ge) => ({
              ...ge,
              coachAudit: coachAuditByEntryId.get(ge.id) || ge.coachAudit || null
            }));
            const report = auditFiveBattleSet({
              setId: grp.setId,
              setNumberInDay: grp.setNumberByDay[grp.dayKeys[0] || ''] || 1,
              entries: entriesWithAudit,
              previousSetReport: prevGlobalSetReportWeb
            });
            if (report) {
              prevGlobalSetReportWeb = report;
              return [{ grp, entriesWithAudit, report }];
            }
            return [];
          });

          // Group filtered logs by day for daily section headers with WAE
          const groupedByDay: Array<{ dayLabel: string; entries: WebBattleLogEntry[] }> = [];
          const dayMap = new Map<string, WebBattleLogEntry[]>();
          filteredLogs.forEach((entry) => {
            const dLabel = new Date(entry.timestampMs).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            });
            const existing = dayMap.get(dLabel);
            if (existing) {
              existing.push(entry);
            } else {
              const arr = [entry];
              dayMap.set(dLabel, arr);
              groupedByDay.push({ dayLabel: dLabel, entries: arr });
            }
          });

          const formatExportPokemonName = (rawName: string): string => {
            let working = (rawName || '').trim();
            if (!working) return '';
            if (/^(unknown|waiting\.\.\.)$/i.test(working)) return working;

            let isShadow = false;
            let megaPrimalSuffix = '';

            const parenShadowRegex = /\(\s*shadow\s*\)/gi;
            if (parenShadowRegex.test(working)) {
              isShadow = true;
              working = working.replace(parenShadowRegex, ' ').trim();
            }

            const leadingShadowRegex = /^shadow[\s_-]+(?!rider\b)/i;
            if (leadingShadowRegex.test(working)) {
              isShadow = true;
              working = working.replace(leadingShadowRegex, '').trim();
            }

            const trailingShadowRegex = /[\s_-]+shadow$/i;
            if (trailingShadowRegex.test(working)) {
              isShadow = true;
              working = working.replace(trailingShadowRegex, '').trim();
            }

            if (
              working.length > 1 &&
              working.endsWith('S') &&
              /[a-z]/.test(working.slice(0, -1)) &&
              !/_MEGA_S$/i.test(working)
            ) {
              isShadow = true;
              working = working.slice(0, -1).trim();
            }

            const parenForms: string[] = [];
            const parenRegex = /\(([^)]+)\)/g;
            let match: RegExpExecArray | null;
            while ((match = parenRegex.exec(working)) !== null) {
              const inside = match[1].trim();
              if (!inside || /^(base|shadow)$/i.test(inside)) continue;
              const megaParenMatch = inside.match(/^mega(?:[\s_-]+([xy]))?$/i);
              if (megaParenMatch) {
                megaPrimalSuffix = megaParenMatch[1] ? `_MEGA_${megaParenMatch[1].toUpperCase()}` : '_MEGA';
              } else if (/^primal$/i.test(inside)) {
                megaPrimalSuffix = '_PRIMAL';
              } else if (/^[xy]$/i.test(inside) && /^mega[\s_-]+/i.test(working)) {
                megaPrimalSuffix = `_MEGA_${inside.toUpperCase()}`;
              } else {
                parenForms.push(inside);
              }
            }
            let basePart = working.replace(parenRegex, ' ').replace(/\s+/g, ' ').trim();
            let formPart = parenForms.join('_');

            const trailingMegaPrimalMatch = basePart.match(/^(.+?)[\s_-]+(mega(?:[\s_-]+[xy])?|primal)$/i);
            if (trailingMegaPrimalMatch) {
              basePart = trailingMegaPrimalMatch[1].trim();
              const mpRaw = trailingMegaPrimalMatch[2].trim();
              if (/^primal$/i.test(mpRaw)) {
                megaPrimalSuffix = '_PRIMAL';
              } else {
                const xy = mpRaw.match(/([xy])$/i);
                megaPrimalSuffix = xy ? `_MEGA_${xy[1].toUpperCase()}` : '_MEGA';
              }
            }

            const prefixFormRegex =
              /^(dusk[\s_-]+mane|dawn[\s_-]+wings|single[\s_-]+strike|rapid[\s_-]+strike|crowned[\s_-]+sword|crowned[\s_-]+shield|ice[\s_-]+rider|shadow[\s_-]+rider|galarian[\s_-]+standard|galarian[\s_-]+zen|paldean[\s_-]+combat|paldean[\s_-]+blaze|paldean[\s_-]+aqua|blue[\s_-]+striped|red[\s_-]+striped|white[\s_-]+striped|east[\s_-]+sea|west[\s_-]+sea|full[\s_-]+belly|pom[\s_-]+pom|kanto|kantonian|alolan|alola|galarian|galar|hisuian|hisui|paldean|paldea|unovan|unova|johto|hoenn|sinnoh|kalos|altered|origin|origine|therian|incarnate|crowned|hero|black|white|single|rapid|mega|primal|defense|attack|speed|normal|aria|pirouette|complete|unbound|confined|resolute|ordinary|sky|land|bloodmoon|armored|apex|wash|heat|frost|mow|fan|sunny|rainy|snowy|plant|trash|burn|chill|douse|shock|midnight|midday|dusk|baile|pau|pa'u|sensu|zen|standard|combat|blaze|aqua|hangry)[\s_-]+(.+)$/i;
            const prefixMatch = basePart.match(prefixFormRegex);
            if (prefixMatch) {
              const extractedPrefix = prefixMatch[1].trim();
              let remainingBase = prefixMatch[2].trim();
              if (/^mega$/i.test(extractedPrefix)) {
                const megaXYMatch = remainingBase.match(/^(.+?)[\s_-]+([xy])$/i);
                if (megaXYMatch) {
                  remainingBase = megaXYMatch[1].trim();
                  megaPrimalSuffix = `_MEGA_${megaXYMatch[2].toUpperCase()}`;
                } else if (!megaPrimalSuffix) {
                  megaPrimalSuffix = '_MEGA';
                }
                basePart = remainingBase;
              } else if (/^primal$/i.test(extractedPrefix)) {
                megaPrimalSuffix = '_PRIMAL';
                basePart = remainingBase;
              } else {
                basePart = remainingBase;
                formPart = formPart ? `${extractedPrefix}_${formPart}` : extractedPrefix;
              }
            } else {
              const sandyMatch = basePart.match(/^(sandy)[\s_-]+(wormadam.*)$/i);
              if (sandyMatch) {
                const extractedPrefix = sandyMatch[1].trim();
                basePart = sandyMatch[2].trim();
                formPart = formPart ? `${extractedPrefix}_${formPart}` : extractedPrefix;
              }
            }

            if (megaPrimalSuffix) {
              isShadow = false;
            }

            let normBase = basePart
              .toLowerCase()
              .replace(/[\s-]+/g, '_')
              .replace(/_+/g, '_')
              .replace(/^_+|_+$/g, '');

            if (normBase === 'giratine') normBase = 'giratina';
            else if (normBase.startsWith('giratine_')) normBase = 'giratina_' + normBase.slice('giratine_'.length);
            if (normBase === 'ninetails') normBase = 'ninetales';
            else if (normBase.startsWith('ninetails_')) normBase = 'ninetales_' + normBase.slice('ninetails_'.length);

            const normForm = formPart
              .toLowerCase()
              .replace(/[\s-]+/g, '_')
              .replace(/_+/g, '_')
              .replace(/^_+|_+$/g, '');

            const combined =
              normForm && normForm !== 'base' && !normBase.endsWith(`_${normForm}`)
                ? `${normBase}_${normForm}`
                : normBase;

            if (megaPrimalSuffix) {
              return `${combined}${megaPrimalSuffix}`;
            }
            return isShadow ? `${combined}S` : combined;
          };

          const normalizeDailyLeadKey = (rawLead?: string): string => {
            const formatted = formatExportPokemonName((rawLead || '').trim()).trim().toLowerCase();
            if (!formatted || formatted === 'unknown' || formatted === 'waiting...' || formatted === 'none') {
              return '';
            }
            return formatted;
          };

          const countUniqueLeads = (entries: WebBattleLogEntry[]): number => {
            const set = new Set<string>();
            entries.forEach((e) => {
              const k = normalizeDailyLeadKey(e.opponents?.[0]);
              if (k) set.add(k);
            });
            return set.size;
          };

          const uniqueCount = countUniqueLeads(filteredLogs);

          const resolveUserTeamInfo = (entry: WebBattleLogEntry) => {
            const matchedPreset = presets.find(
              (p) =>
                (entry.presetId && p.id === entry.presetId) ||
                p.name.toLowerCase() === (entry.userTeamName || '').toLowerCase()
            );
            const tName = matchedPreset?.name || (entry.userTeamName || '').trim() || 'My Team';
            const directMons = (entry.userPokemon || []).map((m) => m.trim()).filter(Boolean);
            const presetMons = (matchedPreset?.pokemon || []).map((p) => p.name.trim()).filter(Boolean);
            const rawMons = directMons.length > 0 ? directMons : presetMons.length > 0 ? presetMons : [tName];
            const mons = rawMons.map((m) => formatExportPokemonName(m));
            const monsBracket = `[${mons.join(' ')}]`;
            const groupKey = `${tName.toLowerCase()}||${mons.join(' ').toLowerCase()}`;
            return { teamName: tName, mons, monsBracket, groupKey };
          };

          const buildCopyGblText = (
            rangeCode: 'DAY' | 'YESTERDAY' | 'WEEK' | 'CURRENT_SEASON' | 'PREVIOUS_SEASON' | 'ALL' = logFilterTimeframe
          ) => {
            const list = [...filterByRange(battleLogs, rangeCode)].sort((a, b) => b.timestampMs - a.timestampMs);
            if (list.length === 0) {
              const chosenPreset =
                logFilterTeamId !== 'ALL TEAMS'
                  ? presets.find((p) => p.id === logFilterTeamId)
                  : presets.find((p) => p.isSelected) || presets[0];
              const fallbackMons = (chosenPreset?.pokemon || [])
                .map((p) => formatExportPokemonName(p.name.trim()))
                .filter(Boolean);
              return fallbackMons.length > 0 ? `[${fallbackMons.join(' ')}]` : '[My Team]';
            }

            const teamGroups = new Map<string, WebBattleLogEntry[]>();
            list.forEach((b) => {
              const info = resolveUserTeamInfo(b);
              const existing = teamGroups.get(info.monsBracket);
              if (existing) {
                existing.push(b);
              } else {
                teamGroups.set(info.monsBracket, [b]);
              }
            });

            const sortedBlocks = Array.from(teamGroups.entries()).sort((a, b) => {
              const maxA = Math.max(...a[1].map((x) => x.timestampMs));
              const maxB = Math.max(...b[1].map((x) => x.timestampMs));
              return maxB - maxA;
            });

            return sortedBlocks
              .map(([monsBracket, entries]) => {
                const sortedEntries = [...entries].sort((a, b) => b.timestampMs - a.timestampMs);
                const rows = sortedEntries.map((entry) => {
                  const oppList = (entry.opponents || [])
                    .map((o) => formatExportPokemonName(o.trim()))
                    .filter(Boolean);
                  const oppStr = oppList.length > 0 ? oppList.join(' ') : 'Unknown';
                  const wl = entry.result === 'WIN' ? 'W' : 'L';
                  return `${oppStr} ${wl}`;
                });
                return [monsBracket, ...rows].join('\n');
              })
              .join('\n\n');
          };

          const buildPlainTextSummary = (
            rangeCode: 'DAY' | 'YESTERDAY' | 'WEEK' | 'CURRENT_SEASON' | 'PREVIOUS_SEASON' | 'ALL'
          ) => {
            const list = [...filterByRange(battleLogs, rangeCode)].sort((a, b) => b.timestampMs - a.timestampMs);
            const w = list.filter((e) => e.result === 'WIN').length;
            const l = list.filter((e) => e.result === 'LOSS').length;
            const tot = w + l;
            const pct = tot > 0 ? Math.round((w * 100) / tot) : 0;
            const fv = list.filter((e) => e.leadMatchup === 'FAVORABLE').length;
            const nu = list.filter((e) => e.leadMatchup === 'NEUTRAL').length;
            const ng = list.filter((e) => e.leadMatchup === 'NEGATIVE').length;
            const uq = countUniqueLeads(list);
            const waeInfo = calculateAggregateWAE(list, presets);
            const rangeTitle =
              rangeCode === 'DAY'
                ? 'Day (Today)'
                : rangeCode === 'YESTERDAY'
                ? 'Yesterday'
                : rangeCode === 'WEEK'
                ? 'This Week (Last 7 Days)'
                : rangeCode === 'CURRENT_SEASON'
                ? `Current Season (${currentSeason.name})`
                : rangeCode === 'PREVIOUS_SEASON'
                ? `Previous Season (${prevSeason.name})`
                : 'All Time';
            const teamName =
              logFilterTeamId === 'ALL TEAMS'
                ? 'All Teams'
                : presets.find((p) => p.id === logFilterTeamId)?.name || 'Selected Team';
            const leagueHeader = logFilterLeague === 'ALL LEAGUES' ? 'All Leagues' : logFilterLeague;
            const lines: string[] = [
              `SilphScope PvP Battle Log — ${leagueHeader}`,
              `Team: ${teamName}`,
              `Range: ${rangeTitle}`,
              `Overall Record:${w}W-${l}L(${pct}%) • Leads:${fv} Fav/${nu} Neu/${ng} Neg/${uq} Unique • WAE:${waeInfo.formatted} • Luck:${waeInfo.luckFormatted}`
            ];
            if (list.length === 0) {
              lines.push('', 'No battles logged in this timeframe.');
              return lines.join('\n');
            }
            const dayGroups: Array<{ dayStr: string; items: WebBattleLogEntry[] }> = [];
            const dMap = new Map<string, WebBattleLogEntry[]>();
            list.forEach((b) => {
              const dStr = new Date(b.timestampMs).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              });
              const existing = dMap.get(dStr);
              if (existing) {
                existing.push(b);
              } else {
                const arr = [b];
                dMap.set(dStr, arr);
                dayGroups.push({ dayStr: dStr, items: arr });
              }
            });

            dayGroups.forEach(({ dayStr, items }) => {
              // Count same-day opponent lead occurrences across all battles on this calendar day
              const dayLeadCounts = new Map<string, number>();
              items.forEach((b) => {
                const leadKey = normalizeDailyLeadKey(b.opponents?.[0]);
                if (leadKey) {
                  dayLeadCounts.set(leadKey, (dayLeadCounts.get(leadKey) || 0) + 1);
                }
              });

              const dayTeamsMap = new Map<string, WebBattleLogEntry[]>();
              items.forEach((b) => {
                const tInfo = resolveUserTeamInfo(b);
                const existing = dayTeamsMap.get(tInfo.groupKey);
                if (existing) {
                  existing.push(b);
                } else {
                  dayTeamsMap.set(tInfo.groupKey, [b]);
                }
              });

              const sortedDayTeams = Array.from(dayTeamsMap.values()).sort((a, b) => {
                if (b.length !== a.length) return b.length - a.length;
                const maxA = Math.max(...a.map((x) => x.timestampMs));
                const maxB = Math.max(...b.map((x) => x.timestampMs));
                return maxB - maxA;
              });

              sortedDayTeams.forEach((teamItems) => {
                const tInfo = resolveUserTeamInfo(teamItems[0]);
                const dw = teamItems.filter((e) => e.result === 'WIN').length;
                const dl = teamItems.filter((e) => e.result === 'LOSS').length;
                const dtot = dw + dl;
                const dpct = dtot > 0 ? Math.round((dw * 100) / dtot) : 0;
                const dfv = teamItems.filter((e) => e.leadMatchup === 'FAVORABLE').length;
                const dnu = teamItems.filter((e) => e.leadMatchup === 'NEUTRAL').length;
                const dng = teamItems.filter((e) => e.leadMatchup === 'NEGATIVE').length;
                const duq = countUniqueLeads(teamItems);
                const dwae = calculateAggregateWAE(teamItems, presets);
                lines.push(
                  '',
                  `=== ${dayStr} - ${tInfo.teamName} ${tInfo.monsBracket} Daily Record:${dw}W-${dl}L(${dpct}%) [Leads:${dfv} Fav/${dnu} Neu/${dng} Neg/${duq} Unique] • WAE:${dwae.formatted} • Luck:${dwae.luckFormatted} ===`
                );
                [...teamItems]
                  .sort((a, b) => b.timestampMs - a.timestampMs)
                  .forEach((b) => {
                    const wl = b.result === 'WIN' ? 'W' : 'L';
                    const leadTag =
                      b.leadMatchup === 'FAVORABLE' ? 'F' : b.leadMatchup === 'NEGATIVE' ? 'U' : 'N';
                    const q = resolveLogEntryQuality(b, presets);
                    const matchPPre = q ? (typeof q.pPre === 'number' ? q.pPre : q.pWin) : null;
                    const matchTag =
                      matchPPre === null ? 'N' : matchPPre > 0.6 ? 'F' : matchPPre < 0.4 ? 'U' : 'N';
                    const leadKey = normalizeDailyLeadKey(b.opponents?.[0]);
                    const isRepeatedLeadToday = !!leadKey && (dayLeadCounts.get(leadKey) || 0) >= 2;
                    const oppList = (b.opponents || [])
                      .map((o) => formatExportPokemonName(o.trim()))
                      .filter(Boolean)
                      .map((formatted, idx) => (idx === 0 && isRepeatedLeadToday ? `**${formatted}**` : formatted));
                    const oppStr = oppList.length > 0 ? oppList.join(' ') : 'Unknown';
                    lines.push(`${wl} (L->${leadTag}, M->${matchTag}) ${oppStr}`);
                  });
              });
            });
            return lines.join('\n');
          };

          return (
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Battle Log Header + Clickable GBL / Show 6 Mode Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                    <Target className="w-5 h-5 text-sky-400 shrink-0" />
                    <span>
                      {appCombatMode === 'show6'
                        ? '🏛️ Show 6 Battle Logs & Replay'
                        : '📜 GBL Battle Logs & Replay'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
                      title="Click to switch between Standard GBL (Blind 3) and Show 6 (Battle Frontier)"
                      className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-xl border inline-flex items-center gap-1 transition cursor-pointer ${
                        appCombatMode === 'show6'
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                          : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/60 text-sky-200'
                      }`}
                    >
                      <span>
                        {appCombatMode === 'show6'
                          ? `🏛️ Show 6 Vault (${show6BattleLogs.length})`
                          : `🛡️ GBL Vault (${gblBattleLogs.length})`}
                      </span>
                      <ArrowLeftRight className="w-3 h-3 opacity-80" />
                    </button>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {appCombatMode === 'show6'
                      ? 'Synced Show 6 battle history across PC & Android. Click any battle card (or 🔍 Replay) to inspect.'
                      : 'Synced Standard GBL battle history across PC & Android. Click any battle card (or 🔍 Replay) to inspect.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => runUnifiedD1VaultSync({ forceFullPull: true })}
                    disabled={isSyncingCloud}
                    className="px-3 py-1.5 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                    <span>{isSyncingCloud ? 'Syncing Logs...' : '🔄 Sync Vault Logs'}</span>
                  </button>
                </div>
              </div>

              {/* Filter & Export Controls Card (2-Tier CP Range -> Cup / Format Filter) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-sky-400 mb-1">
                      Tier 1 — League
                    </label>
                    <select
                      value={logFilterCpTier}
                      onChange={(e) => {
                        const nextTier = e.target.value as 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER';
                        setLogFilterCpTier(nextTier);
                        setLogFilterLeague(nextTier === 'ALL' ? 'ALL LEAGUES' : `TIER:${nextTier}`);
                        setLogFilterTeamId('ALL TEAMS');
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                    >
                      <option value="ALL">All Leagues ({battleLogs.length})</option>
                      <option value="GREAT">
                        Great ({battleLogs.filter((b) => resolveLeagueCpTier(b.league) === 'GREAT').length})
                      </option>
                      <option value="ULTRA">
                        Ultra ({battleLogs.filter((b) => resolveLeagueCpTier(b.league) === 'ULTRA').length})
                      </option>
                      <option value="MASTER">
                        Master ({battleLogs.filter((b) => resolveLeagueCpTier(b.league) === 'MASTER').length})
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-emerald-400 mb-1">
                      Tier 2 — Cup / Format
                    </label>
                    <select
                      value={logFilterLeague}
                      onChange={(e) => {
                        setLogFilterLeague(e.target.value);
                        setLogFilterTeamId('ALL TEAMS');
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                    >
                      {logFilterCpTier === 'ALL' ? (
                        <>
                          <option value="ALL LEAGUES">All Cups ({battleLogs.length})</option>
                          {(appCombatMode === 'show6' ? enabledShow6Leagues : enabledGblLeagues)
                            .filter((lg) => !isOldCupForMode(lg, appCombatMode))
                            .map((lg) => {
                              const c = battleLogs.filter((b) => b.league.toLowerCase() === lg.toLowerCase()).length;
                              return (
                                <option key={lg} value={lg}>
                                  {formatLeagueDisplayLabel(lg)} ({c})
                                </option>
                              );
                            })}
                          {(() => {
                            const oldCupLogsCount = battleLogs.filter((e) =>
                              isOldCupForMode(e.league, appCombatMode)
                            ).length;
                            if (oldCupLogsCount === 0 && logFilterLeague !== 'OLD_CUPS') return null;
                            return <option value="OLD_CUPS">🗄️ Old Cups ({oldCupLogsCount})</option>;
                          })()}
                        </>
                      ) : (
                        (() => {
                          const tierName =
                            logFilterCpTier === 'GREAT'
                              ? 'Great'
                              : logFilterCpTier === 'ULTRA'
                              ? 'Ultra'
                              : 'Master';
                          const tierLogs = battleLogs.filter((b) => resolveLeagueCpTier(b.league) === logFilterCpTier);
                          const tierActiveCups = (
                            appCombatMode === 'show6' ? enabledShow6Leagues : enabledGblLeagues
                          )
                            .filter(
                              (lg) =>
                                !isOldCupForMode(lg, appCombatMode) && resolveLeagueCpTier(lg) === logFilterCpTier
                            )
                            .sort((a, b) => {
                              const rank = (x: string) => {
                                const u = x.trim().toUpperCase();
                                if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') return 0;
                                if (u.includes('MEGA')) return 1;
                                return 2;
                              };
                              const ra = rank(a);
                              const rb = rank(b);
                              return ra !== rb ? ra - rb : a.localeCompare(b);
                            });
                          const tierOldLogsCount = tierLogs.filter((b) =>
                            isOldCupForMode(b.league, appCombatMode)
                          ).length;
                          const formatSubOption = (lg: string) => {
                            const u = lg.trim().toUpperCase();
                            if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') {
                              return `Open / Standard (${lg})`;
                            }
                            const clean = formatLeagueDisplayLabel(lg);
                            if (u.includes('MEGA')) return `Mega (${clean})`;
                            return clean;
                          };
                          return (
                            <>
                              <option value={`TIER:${logFilterCpTier}`}>
                                All {tierName} Cups ({tierLogs.length})
                              </option>
                              {tierActiveCups.map((lg) => {
                                const c = tierLogs.filter(
                                  (b) => b.league.toLowerCase() === lg.toLowerCase()
                                ).length;
                                return (
                                  <option key={lg} value={lg}>
                                    {formatSubOption(lg)} ({c})
                                  </option>
                                );
                              })}
                              {(tierOldLogsCount > 0 || logFilterLeague === `OLD_CUPS:${logFilterCpTier}`) && (
                                <option value={`OLD_CUPS:${logFilterCpTier}`}>
                                  🗄️ Old Cups ({tierOldLogsCount})
                                </option>
                              )}
                            </>
                          );
                        })()
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Team Preset Filter</label>
                    <select
                      value={logFilterTeamId}
                      onChange={(e) => setLogFilterTeamId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                    >
                      {(() => {
                        const matchingPresets = presets.filter((p) =>
                          getEffectiveAssignedLeagues(p).some((lg) =>
                            matchesTwoTierLeagueFilter(lg, logFilterCpTier, logFilterLeague, appCombatMode)
                          )
                        );
                        return (
                          <>
                            <option value="ALL TEAMS">All Teams ({matchingPresets.length})</option>
                            {matchingPresets.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({getEffectiveAssignedLeagues(p).map(formatShortMetaBadge).join('/')})
                              </option>
                            ))}
                          </>
                        );
                      })()}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Timeframe (ScrapedDuck Seasons)
                    </label>
                    <select
                      value={logFilterTimeframe}
                      onChange={(e) => setLogFilterTimeframe(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                    >
                      <option value="DAY">Day (Today)</option>
                      <option value="YESTERDAY">Yesterday</option>
                      <option value="WEEK">Week (Last 7 Days)</option>
                      <option value="CURRENT_SEASON">Current Season ({currentSeason.name})</option>
                      <option value="PREVIOUS_SEASON">Previous Season ({prevSeason.name})</option>
                      <option value="ALL">All Time</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const gblText = buildCopyGblText(logFilterTimeframe);
                        navigator.clipboard.writeText(gblText);
                        setCopiedFile(true);
                        setTimeout(() => setCopiedFile(false), 2000);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 text-sky-200 text-xs font-bold transition"
                    >
                      {copiedFile ? '✓ Copied GBL!' : '📋 Copy GBL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportFormatMode('STANDARD');
                        setExportPromptAction('SHARE');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-xs font-bold transition"
                    >
                      📤 Share Log Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountDrawerOpen(true);
                        try {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        } catch {}
                      }}
                      className="px-3 py-1.5 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/50 text-purple-200 text-xs font-bold transition cursor-pointer"
                    >
                      ☁️ Multi-Device Cloud Sync
                    </button>
                    {appCombatMode !== 'show6' && (
                      !eloHeaderEditOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEloHeaderDraft(currentUserElo !== null ? String(currentUserElo) : '');
                            setEloHeaderEditOpen(true);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                            currentUserElo !== null
                              ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/50 text-amber-200'
                              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                          }`}
                          title="Set Current GBL ELO (300–3800) or Unranked (< R20)"
                        >
                          {currentUserElo !== null ? `🎯 ELO: ${currentUserElo}` : '🎯 ELO: Unranked (< R20)'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 bg-slate-950 border border-amber-400/60 rounded-xl px-2.5 py-1">
                          <span className="text-[10px] font-bold text-amber-300">🎯 ELO</span>
                          <input
                            type="number"
                            min={300}
                            max={3800}
                            value={eloHeaderDraft}
                            onChange={(e) => setEloHeaderDraft(e.target.value)}
                            placeholder="300–3800"
                            className="w-20 bg-transparent text-xs font-mono text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateCurrentUserElo(eloHeaderDraft);
                              setEloHeaderEditOpen(false);
                            }}
                            className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateCurrentUserElo(null);
                              setEloHeaderEditOpen(false);
                            }}
                            className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold"
                          >
                            Clear
                          </button>
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const nextMode = !isBattleLogMultiSelectMode;
                        setIsBattleLogMultiSelectMode(nextMode);
                        if (!nextMode) setSelectedBattleLogIds([]);
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold transition flex items-center gap-1.5 ${
                        isBattleLogMultiSelectMode
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-300'
                      }`}
                    >
                      <span>{isBattleLogMultiSelectMode ? `☑️ Done (${selectedBattleLogIds.length})` : '☑️ Select'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpMetricGuideTopic('wae');
                        setShowHelpMetricGuideModal(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Info className="w-3.5 h-3.5 text-sky-400" />
                      <span>Help &amp; Metric Guide</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBattlesTrashModal(true)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-bold transition"
                    >
                      🗑️ Trash ({deletedBattlesTrash.length})
                    </button>
                    {battleLogs.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearBattleLogs}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white text-xs font-bold transition"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>

                {/* MULTI-SELECT BATTLE LOG REASSIGNMENT BAR */}
                {isBattleLogMultiSelectMode && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-black font-mono">
                        ☑️ {selectedBattleLogIds.length} Battle(s) Selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedBattleLogIds(filteredLogs.map((b) => b.id))}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-sky-300 transition"
                      >
                        Select All Filtered ({filteredLogs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBattleLogIds([])}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-300 transition"
                      >
                        Clear Selection
                      </button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="text-xs font-bold text-emerald-200">Reassign Selected To League/Cup:</label>
                      <select
                        value={reassignTargetLeague}
                        onChange={(e) => setReassignTargetLeague(e.target.value as LeagueType)}
                        className="bg-slate-950 border border-emerald-500/60 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white"
                      >
                        {Array.from(
                          new Set([
                            ...allEnabledLeaguesCombined,
                            ...limitedMetaCatalog.map((m) => m.label)
                          ])
                        ).map((lg) => (
                          <option key={lg} value={lg}>
                            {lg}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={selectedBattleLogIds.length === 0}
                        onClick={() => {
                          if (selectedBattleLogIds.length === 0) return;
                          const selectedSet = new Set(selectedBattleLogIds);
                          const targetLg = normalizeLeagueName(reassignTargetLeague);
                          const updated = battleLogs.map((entry) => {
                            if (!selectedSet.has(entry.id)) return entry;
                            const nextEntry: WebBattleLogEntry = {
                              ...entry,
                              league: targetLg,
                              updatedAt: Date.now()
                            };
                            const recomputedQuality = resolveLogEntryQuality(nextEntry, presets);
                            if (recomputedQuality) {
                              nextEntry.quality = recomputedQuality;
                              nextEntry.bmfScore = recomputedQuality.pPre;
                              nextEntry.execWae = recomputedQuality.execWae;
                            }
                            return nextEntry;
                          });
                          saveBattleLogsToStorage(updated);
                          setStartBattleToast(
                            `🏷️ Reassigned ${selectedBattleLogIds.length} battle(s) to ${targetLg}`
                          );
                          setSelectedBattleLogIds([]);
                          setIsBattleLogMultiSelectMode(false);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs transition shadow-lg"
                      >
                        🏷️ Apply League ({selectedBattleLogIds.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Summary Metrics Row (5-Stat Responsive Grid: Record, Lead Matchups, Win Rate, Exec WAE, Matchup Luck) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center shadow-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    RECORD (W - L)
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-white tabular-nums">
                    {wins}W - {losses}L ({total})
                  </strong>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center shadow-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    LEAD MATCHUPS
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-sky-400 tabular-nums">
                    {favCount}+/{neuCount}o/{negCount}-/{uniqueCount}u
                  </strong>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center shadow-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    WIN RATE
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-amber-400 tabular-nums">{winRate}%</strong>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center shadow-xl">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      EXEC WAE
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpMetricGuideTopic('wae');
                        setShowHelpMetricGuideModal(true);
                      }}
                      title="Open Help & Metric Guide: Execution WAE"
                      aria-label="Open Help & Metric Guide: Execution WAE"
                      className="w-4 h-4 rounded-full bg-slate-800 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-400/50 text-sky-400 inline-flex items-center justify-center text-[10px] font-bold transition"
                    >
                      i
                    </button>
                  </div>
                  <strong
                    style={{
                      color:
                        aggregateWae.waePct === null
                          ? '#94a3b8'
                          : aggregateWae.waePct >= 0
                          ? '#4ade80'
                          : '#f43f5e'
                    }}
                    className="text-base sm:text-lg font-extrabold tabular-nums"
                  >
                    {aggregateWae.formatted}
                  </strong>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center shadow-xl col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      MATCHUP LUCK
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpMetricGuideTopic('bmf');
                        setShowHelpMetricGuideModal(true);
                      }}
                      title="Open Help & Metric Guide: Matchup Luck (BMF)"
                      aria-label="Open Help & Metric Guide: Matchup Luck (BMF)"
                      className="w-4 h-4 rounded-full bg-slate-800 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-400/50 text-sky-400 inline-flex items-center justify-center text-[10px] font-bold transition"
                    >
                      i
                    </button>
                  </div>
                  <strong
                    style={{
                      color:
                        aggregateWae.luckPct === null
                          ? '#94a3b8'
                          : aggregateWae.luckPct > 50
                          ? '#38bdf8'
                          : aggregateWae.luckPct < 50
                          ? '#fb923c'
                          : '#94a3b8'
                    }}
                    className="text-base sm:text-lg font-extrabold tabular-nums"
                  >
                    {aggregateWae.luckFormatted}
                  </strong>
                </div>
              </div>

              {/* v6.06: Lead-Loss Recovery Rate & Safe-Swap Efficiency Summary Banner */}
              {(() => {
                const favLogs = filteredLogs.filter((l) => l.leadMatchup === 'FAVORABLE');
                const favWins = favLogs.filter((l) => l.result === 'WIN').length;
                const favLosses = favLogs.filter((l) => l.result === 'LOSS').length;
                const favTotal = favWins + favLosses;
                const favPct = favTotal > 0 ? Math.round((favWins / favTotal) * 100) : null;

                const negLogs = filteredLogs.filter(
                  (l) =>
                    l.leadMatchup === 'NEGATIVE' ||
                    (l.leadMatchup !== 'FAVORABLE' && (l as any).firstSwapActor === 'user')
                );
                const negWins = negLogs.filter((l) => l.result === 'WIN').length;
                const negLosses = negLogs.filter((l) => l.result === 'LOSS').length;
                const negTotal = negWins + negLosses;
                const negPct = negTotal > 0 ? Math.round((negWins / negTotal) * 100) : null;
                const recGrade =
                  negPct === null
                    ? '—'
                    : negPct >= 45
                    ? 'S'
                    : negPct >= 35
                    ? 'A'
                    : negPct >= 25
                    ? 'B'
                    : 'C';

                const swapStats = new Map<string, { wins: number; total: number }>();
                for (const entry of negLogs) {
                  if (entry.result !== 'WIN' && entry.result !== 'LOSS') continue;
                  const evs: any[] = (entry as any).timelineEvents || [];
                  const firstUserSwitch = evs.find(
                    (ev) =>
                      String(ev.type || '').toUpperCase() === 'SWITCH' &&
                      String(ev.actor || '').toLowerCase() === 'user'
                  );
                  const swapMon =
                    firstUserSwitch?.pokemonEntering ||
                    firstUserSwitch?.activePokemon ||
                    entry.userPokemon?.[1] ||
                    '';
                  if (swapMon) {
                    const prev = swapStats.get(swapMon) || { wins: 0, total: 0 };
                    swapStats.set(swapMon, {
                      wins: prev.wins + (entry.result === 'WIN' ? 1 : 0),
                      total: prev.total + 1
                    });
                  }
                }
                const sortedSwaps = Array.from(swapStats.entries()).sort((a, b) => {
                  if (b[1].wins !== a[1].wins) return b[1].wins - a[1].wins;
                  const rA = a[1].wins / Math.max(1, a[1].total);
                  const rB = b[1].wins / Math.max(1, b[1].total);
                  if (rB !== rA) return rB - rA;
                  return b[1].total - a[1].total;
                });
                const mvpEntry = sortedSwaps[0];
                const mvpPct = mvpEntry ? Math.round((mvpEntry[1].wins / Math.max(1, mvpEntry[1].total)) * 100) : null;

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/90 border border-slate-800 rounded-2xl px-4 py-3 shadow-lg">
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        LEAD WON CONVERSION
                      </span>
                      <strong
                        className={`text-sm sm:text-base font-extrabold tabular-nums ${
                          favPct === null
                            ? 'text-slate-400'
                            : favPct >= 70
                            ? 'text-emerald-400'
                            : favPct >= 55
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {favPct === null ? '—% (0W-0L)' : `${favPct}% · ${favWins}W-${favLosses}L`}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        LEAD LOST RECOVERY RATE
                      </span>
                      <strong
                        className={`text-sm sm:text-base font-extrabold tabular-nums ${
                          negPct === null
                            ? 'text-slate-400'
                            : negPct >= 45
                            ? 'text-emerald-400'
                            : negPct >= 35
                            ? 'text-sky-400'
                            : negPct >= 25
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {negPct === null
                          ? '—% (0W-0L)'
                          : `${negPct}% [${recGrade}] · ${negWins}W-${negLosses}L`}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        SAFE-SWAP MVP
                      </span>
                      <strong className="text-sm sm:text-base font-extrabold text-amber-300 tabular-nums">
                        {mvpEntry && mvpPct !== null
                          ? `${mvpEntry[0]} · ${mvpPct}% (${mvpEntry[1].wins}/${mvpEntry[1].total})`
                          : '—'}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              {/* Battle Log List Container */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    Logged Battles ({filteredLogs.length}) •{' '}
                    {isBattleLogMultiSelectMode
                      ? 'Tap battles to select & reassign to another league/cup'
                      : 'Tap any battle to open Interactive Overlay Replay'}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Season: {currentSeason.name} (Start {currentSeason.rawStart.slice(0, 10)})
                  </span>
                </div>

                {filteredLogs.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 space-y-2">
                    <div className="text-sm font-bold text-white">
                      📜 No Battles Logged in Selected Filter
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      In the floating overlay, tap <strong>⚔️ Start Battle</strong> when a match begins and <strong>🛑 Stop Battle</strong> when it ends to record a <strong>🏆 Win</strong> or <strong>💀 Loss</strong> with auto-detected <strong>Lead Matchup (Fav / Neu / Neg)</strong>, <strong>Quality of Win/Loss (WAE)</strong>, and fixed <strong>[1st seen, 2nd seen, 3rd seen]</strong> opponent order!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {groupedByDay.map((dayGroup) => {
                      const dWins = dayGroup.entries.filter((e) => e.result === 'WIN').length;
                      const dLosses = dayGroup.entries.filter((e) => e.result === 'LOSS').length;
                      const dTotal = dWins + dLosses;
                      const dPct = dTotal > 0 ? Math.round((dWins * 100) / dTotal) : 0;
                      const dFav = dayGroup.entries.filter((e) => e.leadMatchup === 'FAVORABLE').length;
                      const dNeu = dayGroup.entries.filter((e) => e.leadMatchup === 'NEUTRAL').length;
                      const dNeg = dayGroup.entries.filter((e) => e.leadMatchup === 'NEGATIVE').length;
                      const dUnique = countUniqueLeads(dayGroup.entries);
                      const dWae = calculateAggregateWAE(dayGroup.entries, presets);

                      // Track same-day repeated opponent leads and chronological occurrence (#1 of N, #2 of N)
                      const dayLeadCounts = new Map<string, number>();
                      const dayLeadOccurrenceByEntryId = new Map<string, number>();
                      const chronologicalDayEntries = [...dayGroup.entries].sort((a, b) => a.timestampMs - b.timestampMs);
                      chronologicalDayEntries.forEach((e) => {
                        const k = normalizeDailyLeadKey(e.opponents?.[0]);
                        if (k) {
                          const nextOcc = (dayLeadCounts.get(k) || 0) + 1;
                          dayLeadCounts.set(k, nextOcc);
                          dayLeadOccurrenceByEntryId.set(e.id, nextOcc);
                        }
                      });

                      return (
                        <div key={dayGroup.dayLabel} className="space-y-2">
                          <div className="px-2 py-1 text-[11.5px] font-bold text-sky-400 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80">
                            <span>
                              📅 {dayGroup.dayLabel} — Daily Record:{dWins}W-{dLosses}L({dPct}%) • Leads:{dFav} Fav/{dNeu} Neu/{dNeg} Neg/{dUnique} Unique • WAE:
                              <span
                                style={{
                                  color:
                                    dWae.waePct === null
                                      ? '#94a3b8'
                                      : dWae.waePct >= 0
                                      ? '#4ade80'
                                      : '#f43f5e'
                                }}
                              >
                                {dWae.formatted}
                              </span>
                              {' '}• Luck:
                              <span
                                style={{
                                  color:
                                    dWae.luckPct === null
                                      ? '#94a3b8'
                                      : dWae.luckPct > 50
                                      ? '#38bdf8'
                                      : dWae.luckPct < 50
                                      ? '#fb923c'
                                      : '#94a3b8'
                                }}
                              >
                                {dWae.luckFormatted}
                              </span>
                            </span>
                          </div>

                          {(() => {
                            const daySetVis = resolveCoachingVisibility(webMembershipTier, false);
                            if (!daySetVis.canViewSetAudit && !daySetVis.showSetAuditTeaser) return null;
                            const daySets = globalAuditedSets.filter(({ grp }) => grp.dayKeys.includes(dayGroup.dayLabel));
                            if (daySets.length === 0) return null;

                            if (daySetVis.canViewSetAudit) {
                              return (
                                <div className="space-y-2">
                                  {daySets.map(({ grp, entriesWithAudit, report: rep }) => {
                                    const shareMsg = setShareStatusMsg[rep.setId];
                                    const setNumForDay = grp.setNumberByDay[dayGroup.dayLabel] || rep.setNumberInDay;
                                    const isSetExpanded = !!expandedSetAuditIds[rep.setId];
                                    const spanBadgeText =
                                      grp.spansMultipleDays && grp.dayKeys.length >= 2
                                        ? `🌙 Spans ${grp.dayKeys[0].split(',')[0]}–${grp.dayKeys[grp.dayKeys.length - 1].split(',')[0]}`
                                        : '';
                                    return (
                                      <div
                                        key={`${dayGroup.dayLabel}_${rep.setId}`}
                                        className="rounded-xl border border-amber-400/35 bg-slate-950/90 p-3 space-y-2 text-xs shadow-lg"
                                      >
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="px-2 py-0.5 rounded-md font-extrabold text-[10.5px] bg-amber-500/20 text-amber-200 border border-amber-400/40">
                                              🎓 Set #{setNumForDay} Audit ({rep.recordLabel}) • Grade {rep.setGrade}
                                            </span>
                                            {spanBadgeText && (
                                              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">
                                                {spanBadgeText}
                                              </span>
                                            )}
                                            <span
                                              className={`px-2 py-0.5 rounded-md font-bold text-[10px] border ${
                                                rep.timingGrade === 'S' || rep.timingGrade === 'A'
                                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                                  : rep.timingGrade === 'B' || rep.timingGrade === 'C'
                                                  ? 'bg-amber-500/15 text-amber-200 border-amber-400/40'
                                                  : 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                                              }`}
                                            >
                                              ⏱️ Timing {rep.timingGrade} ({rep.timingAccuracyPct}% • -{rep.totalAvoidableTurnsLeaked}T)
                                            </span>
                                            {rep.estimatedWinsSwungByLeaks > 0 && (
                                              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-rose-500/15 text-rose-200 border border-rose-400/40">
                                                🔥 {rep.estimatedWinsSwungByLeaks} Flip-Eligible Loss
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setExpandedSetAuditIds((prev) => ({
                                                  ...prev,
                                                  [rep.setId]: !prev[rep.setId]
                                                }))
                                              }
                                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-[10.5px] transition"
                                            >
                                              {isSetExpanded ? 'Hide ▴' : 'Show ▾'}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                              if (!webScreenName.trim() && !webUnlockKey.trim() && !webSessionToken.trim()) {
                                                setShowMembershipModal(true);
                                                setMembershipStatusMsg('🎬 Sign in with your VIP Vault account to publish /watch/set/ Highlight Reels!');
                                                return;
                                              }
                                              setSetShareStatusMsg((prev) => ({
                                                ...prev,
                                                [rep.setId]: '⏳ Creating Reel...'
                                              }));
                                              try {
                                                const cleanName = webScreenName.trim() || 'Trainer';
                                                const res = await fetch('https://dvr.silphscopepvp.com/v1/replays/share-set', {
                                                  method: 'POST',
                                                  credentials: 'include',
                                                  headers: {
                                                    'Content-Type': 'application/json',
                                                    'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
                                                    'X-Trainer-Screen-Name': cleanName,
                                                    ...(webSessionToken ? { 'X-Vault-Session': webSessionToken } : {}),
                                                    ...(webUnlockKey.trim()
                                                      ? { 'X-SilphScope-Unlock-Key': webUnlockKey.trim().toUpperCase() }
                                                      : {})
                                                  },
                                                  body: JSON.stringify({
                                                    league: rep.league,
                                                    screenName: cleanName,
                                                    unlockKey: webUnlockKey.trim().toUpperCase(),
                                                    sessionToken: webSessionToken,
                                                    setAudit: rep,
                                                    battles: grp.entries.map((ge, bIdx) => {
                                                      const matchedP = presets.find(
                                                        (p) =>
                                                          (ge.presetId && p.id === ge.presetId) ||
                                                          (ge.userTeamName &&
                                                            p.name.toLowerCase() === ge.userTeamName.toLowerCase())
                                                      );
                                                      const myMons =
                                                        ge.userPokemon && ge.userPokemon.length > 0
                                                          ? ge.userPokemon
                                                          : matchedP?.pokemon.map((p) => p.name) || [];
                                                      const bAudit = entriesWithAudit[bIdx]?.coachAudit || null;
                                                      return {
                                                        battleId: ge.id,
                                                        league: ge.league,
                                                        result: ge.result,
                                                        timestampMs: ge.timestampMs,
                                                        userPokemon: myMons.slice(0, 3),
                                                        opponents: (ge.opponents || []).slice(0, 3),
                                                        coachAudit: bAudit
                                                      };
                                                    })
                                                  })
                                                });
                                                const data = await res.json().catch(() => null);
                                                if (res.ok && data?.ok && data.shareUrl) {
                                                  navigator.clipboard?.writeText(data.shareUrl).catch(() => {});
                                                  setSetShareStatusMsg((prev) => ({
                                                    ...prev,
                                                    [rep.setId]: '✅ Copied Set Reel!'
                                                  }));
                                                  setStartBattleToast(`🎬 Set Reel created & copied: ${data.shareUrl}`);
                                                  window.setTimeout(() => setStartBattleToast(null), 3500);
                                                } else {
                                                  setSetShareStatusMsg((prev) => ({
                                                    ...prev,
                                                    [rep.setId]: `❌ ${data?.error || `HTTP ${res.status}`}`
                                                  }));
                                                }
                                              } catch {
                                                setSetShareStatusMsg((prev) => ({
                                                  ...prev,
                                                  [rep.setId]: '⚠️ Network error'
                                                }));
                                              }
                                            }}
                                              className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-extrabold text-[10.5px] transition"
                                            >
                                              {shareMsg || '🎬 Share Set Reel'}
                                            </button>
                                          </div>
                                        </div>

                                        {isSetExpanded && (
                                          <div className="space-y-2 pt-1 border-t border-slate-800/70">
                                            {rep.setDeltaSummary && (
                                              <div className="text-[10px] font-bold text-sky-300">
                                                {rep.setDeltaSummary}
                                              </div>
                                            )}

                                            <div className="font-bold text-slate-100 text-[11.5px]">
                                              {rep.coachingHeadline}
                                            </div>
                                            <ul className="space-y-0.5 text-[10.5px] text-slate-300 list-disc list-inside">
                                              {rep.coachingBullets.map((b, bi) => (
                                                <li key={bi}>{b}</li>
                                              ))}
                                            </ul>
                                            {rep.nextSetCue && (
                                              <div className="px-2.5 py-1 rounded-md bg-blue-950/70 border border-amber-400/35 text-amber-200 font-bold text-[10.5px]">
                                                {rep.nextSetCue}
                                              </div>
                                            )}

                                            {rep.topMoments.length > 0 && (
                                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase">
                                                  Top Moments:
                                                </span>
                                                {rep.topMoments.map((m, mi) => {
                                                  const chipLabel = formatSetMomentChipLabel(m);
                                                  return (
                                                    <button
                                                      key={`${m.battleId}-${m.tSec}-${mi}`}
                                                      type="button"
                                                      onClick={() => {
                                                        const target =
                                                          filteredLogs.find((e) => e.id === m.battleId) ||
                                                          dayGroup.entries.find((e) => e.id === m.battleId);
                                                        if (target) {
                                                          setReplayLogEntry(target);
                                                          setReplayUserIdx(0);
                                                          setReplayOppIdx(0);
                                                          setReplayOppShadow(false);
                                                        }
                                                      }}
                                                      title={`${m.headline} • Alt: ${m.bestAltSummary}`}
                                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${
                                                        m.verdict === 'SOUND_EV_PUNISH'
                                                          ? 'bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25'
                                                          : m.deltaFog < 0
                                                          ? 'bg-rose-500/15 border-rose-400/40 text-rose-200 hover:bg-rose-500/25'
                                                          : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                                                      }`}
                                                    >
                                                      {chipLabel}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            }

                            return (
                              <div className="space-y-1.5">
                                {daySets.map(({ grp, report: rep }) => {
                                  const setNumForDay = grp.setNumberByDay[dayGroup.dayLabel] || rep.setNumberInDay;
                                  return (
                                    <button
                                      key={`${dayGroup.dayLabel}_${rep.setId}`}
                                      type="button"
                                      onClick={() => {
                                        setShowMembershipModal(true);
                                        setMembershipStatusMsg(
                                          '🎓 Unlock Automated 5-Battle Set Coach Audits, /watch/set Highlight Reels & External Coach ?reviewToken= Links in VIP / Coach!'
                                        );
                                      }}
                                      className="w-full text-left px-3 py-2 rounded-xl bg-slate-950/85 border border-amber-400/35 hover:border-amber-400/70 text-[11px] font-bold text-amber-200 flex items-center justify-between gap-2 flex-wrap transition"
                                    >
                                      <span>
                                        🔒 Set #{setNumForDay} ({rep.recordLabel}) Coach Audit Ready: Grade {rep.setGrade} •{' '}
                                        {rep.topMoments.length} Key Moments
                                      </span>
                                      <span className="text-[10px] text-sky-300">
                                        Unlock VIP / Coach Set Audits &amp; /watch/set Reels ↗
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {dayGroup.entries.map((entry) => {
                            const isWin = entry.result === 'WIN';
                            const leadLabel =
                              entry.leadMatchup === 'FAVORABLE'
                                ? 'Fav'
                                : entry.leadMatchup === 'NEGATIVE'
                                ? 'Neg'
                                : 'Neu';
                            const entryLeadKey = normalizeDailyLeadKey(entry.opponents?.[0]);
                            const dayLeadCount = entryLeadKey ? dayLeadCounts.get(entryLeadKey) || 0 : 0;
                            const isRepeatedLeadToday = dayLeadCount >= 2;
                            const leadOccIdx = dayLeadOccurrenceByEntryId.get(entry.id) || 1;
                            const quality = resolveLogEntryQuality(entry, presets);
                            const bmfPct = quality ? Math.round(quality.pPre * 100) : null;
                            const execWaeVal = quality
                              ? typeof quality.execWae === 'number'
                                ? quality.execWae
                                : quality.deltaQ
                              : null;
                            const deltaQSign = execWaeVal !== null && execWaeVal >= 0 ? '+' : '';
                            const deltaQText =
                              execWaeVal !== null ? `${deltaQSign}${(execWaeVal * 100).toFixed(1)}%` : null;

                            const getBadgeStyle = (label?: string): { bg: string; text: string; border: string } => {
                              switch (label) {
                                case 'Clutch Win':
                                  return {
                                    bg: 'rgba(34, 211, 238, 0.16)',
                                    text: '#22d3ee',
                                    border: 'rgba(34, 211, 238, 0.45)'
                                  };
                                case 'Skill Win':
                                  return {
                                    bg: 'rgba(74, 222, 128, 0.16)',
                                    text: '#4ade80',
                                    border: 'rgba(74, 222, 128, 0.45)'
                                  };
                                case 'Blunder Loss':
                                  return {
                                    bg: 'rgba(244, 63, 94, 0.16)',
                                    text: '#f43f5e',
                                    border: 'rgba(244, 63, 94, 0.45)'
                                  };
                                case 'Tough Loss':
                                  return {
                                    bg: 'rgba(251, 146, 60, 0.16)',
                                    text: '#fb923c',
                                    border: 'rgba(251, 146, 60, 0.45)'
                                  };
                                default:
                                  return {
                                    bg: 'rgba(148, 163, 184, 0.15)',
                                    text: '#94a3b8',
                                    border: 'rgba(148, 163, 184, 0.4)'
                                  };
                              }
                            };

                            const getContextualFlagClass = (flag: string): string => {
                              if (flag.includes('Double Shield Pocket')) {
                                return 'bg-rose-500/15 text-rose-300 border-rose-400/40';
                              }
                              if (flag.includes('Shield in Pocket')) {
                                return 'bg-amber-500/15 text-amber-300 border-amber-400/40';
                              }
                              if (flag.includes('Clean Sweep')) {
                                return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40';
                              }
                              if (flag.includes('Shield Advantage')) {
                                return 'bg-sky-500/15 text-sky-300 border-sky-400/40';
                              }
                              return 'bg-amber-500/15 text-amber-300 border-amber-400/40';
                            };

                            const badgeStyle = getBadgeStyle(quality?.badgeLabel);
                            const contextualFlags: string[] = quality?.contextualFlags || entry.flags || [];

                            const isSelectedForReassign = selectedBattleLogIds.includes(entry.id);

                            return (
                              <div
                                key={entry.id}
                                onClick={() => {
                                  if (isBattleLogMultiSelectMode) {
                                    setSelectedBattleLogIds((prev) =>
                                      prev.includes(entry.id)
                                        ? prev.filter((id) => id !== entry.id)
                                        : [...prev, entry.id]
                                    );
                                    return;
                                  }
                                  setReplayLogEntry(entry);
                                  setReplayUserIdx(0);
                                  setReplayOppIdx(0);
                                  setReplayOppShadow(false);
                                }}
                                className={`p-3.5 rounded-xl bg-slate-950 hover:bg-slate-900/90 border cursor-pointer transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                                  isBattleLogMultiSelectMode && isSelectedForReassign
                                    ? 'border-emerald-400 bg-emerald-950/20 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                                    : isRepeatedLeadToday
                                    ? 'border-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.12)]'
                                    : 'border-slate-800 hover:border-sky-500/50'
                                }`}
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {isBattleLogMultiSelectMode && (
                                      <input
                                        type="checkbox"
                                        checked={isSelectedForReassign}
                                        onChange={(e) => {
                                          e.stopPropagation();
                                          setSelectedBattleLogIds((prev) =>
                                            prev.includes(entry.id)
                                              ? prev.filter((id) => id !== entry.id)
                                              : [...prev, entry.id]
                                          );
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                                      />
                                    )}
                                    <span
                                      className={`px-2 py-0.5 rounded font-extrabold text-[10px] border ${
                                        isWin
                                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                      }`}
                                    >
                                      {isWin ? '🏆 WIN' : '💀 LOSS'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const nextLead: 'FAVORABLE' | 'NEUTRAL' | 'NEGATIVE' =
                                          entry.leadMatchup === 'FAVORABLE'
                                            ? 'NEUTRAL'
                                            : entry.leadMatchup === 'NEUTRAL'
                                            ? 'NEGATIVE'
                                            : 'FAVORABLE';
                                        const updated = battleLogs.map((b) =>
                                          b.id === entry.id ? { ...b, leadMatchup: nextLead, updatedAt: Date.now() } : b
                                        );
                                        saveBattleLogsToStorage(updated);
                                      }}
                                      className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                                        entry.leadMatchup === 'FAVORABLE'
                                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                          : entry.leadMatchup === 'NEGATIVE'
                                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                          : 'bg-slate-800 text-slate-300 border-slate-700'
                                      }`}
                                      title="Click to toggle Lead Matchup (Fav / Neu / Neg)"
                                    >
                                      Lead: {leadLabel} ↻
                                    </button>
                                    {isRepeatedLeadToday && (
                                      <span className="px-2 py-0.5 rounded-full font-extrabold text-[10px] bg-amber-500/20 text-amber-300 border border-amber-400/50">
                                        🔁 Repeat Lead (#{leadOccIdx} of {dayLeadCount} Today)
                                      </span>
                                    )}
                                    <span className="font-bold text-sky-400">
                                      {entry.league}
                                    </span>
                                    {typeof entry.userElo === 'number' && entry.userElo >= 300 && entry.userElo <= 3800 && (
                                      <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-amber-500/20 text-amber-200 border border-amber-400/40 font-mono">
                                        🎯 {entry.userElo}
                                      </span>
                                    )}
                                    {(() => {
                                      const spiceList = resolveNonStandardObservedMoves(entry.oppObservedMoves, entry.league);
                                      if (spiceList.length === 0) return null;
                                      return (
                                        <span
                                          className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-rose-500/20 text-rose-200 border border-rose-400/40"
                                          title="Confirmed non-standard PvP move(s) observed"
                                        >
                                          🌶️ Spice: {spiceList.join(' • ')}
                                        </span>
                                      );
                                    })()}
                                    <span className="text-[11px] font-mono text-slate-400">
                                      {new Date(entry.timestampMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                                    </span>
                                  </div>

                                  <div className="text-slate-200">
                                    <span className="text-slate-400">Team:</span>{' '}
                                    <strong className="text-white">{entry.userTeamName}</strong>{' '}
                                    <span className="text-slate-400">({(entry.userPokemon || []).join(' / ')})</span>
                                  </div>
                                  <div className="text-amber-200">
                                    <span className="text-slate-400">Opponents (1st → 2nd → 3rd):</span>{' '}
                                    <strong>
                                      {entry.opponents.length > 0
                                        ? entry.opponents.map((o, i) => (
                                            <React.Fragment key={i}>
                                              {i > 0 && '  •  '}
                                              <span
                                                className={
                                                  i === 0 && isRepeatedLeadToday
                                                    ? 'text-amber-300 underline decoration-amber-400/70 font-extrabold'
                                                    : ''
                                                }
                                              >
                                                #{i + 1} {o}
                                                {i === 0 && isRepeatedLeadToday ? ' 🔁' : ''}
                                              </span>
                                            </React.Fragment>
                                          ))
                                        : 'None Scanned'}
                                    </strong>
                                  </div>

                                  {/* Phase 3: Primary Performance Badge & Contextual Event Flags (Pills) Container */}
                                  <div className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                                    {quality ? (
                                      <>
                                        <span
                                          style={{
                                            backgroundColor: badgeStyle.bg,
                                            color: badgeStyle.text,
                                            borderColor: badgeStyle.border
                                          }}
                                          className="px-2.5 py-0.5 rounded-md font-extrabold text-[10.5px] border inline-flex items-center gap-1"
                                        >
                                          <span>{quality.badgeLabel}</span>
                                          <span>•</span>
                                          <span>BMF: {bmfPct}%</span>
                                          <span>•</span>
                                          <span>WAE: {deltaQText}</span>
                                        </span>
                                        {contextualFlags.map((flag) => (
                                          <span
                                            key={flag}
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getContextualFlagClass(flag)}`}
                                          >
                                            {flag}
                                          </span>
                                        ))}
                                      </>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900 text-slate-500 border border-slate-800">
                                        Unranked (Incomplete Match — 2nd Opponent Unseen)
                                      </span>
                                    )}
                                  </div>
                                  {(() => {
                                    const entryAudit = coachAuditByEntryId.get(entry.id);
                                    if (!entryAudit) return null;
                                    const mt = entryAudit.moveTiming;
                                    if (mt.eligibleCount === 0 && entryAudit.inflections.length === 0) return null;
                                    const vis = resolveCoachingVisibility(webMembershipTier, freeSpotlightIds.has(entry.id));
                                    const topInf = entryAudit.inflections.slice().sort((a, b) => {
                                      const sa = Math.max(Math.abs(a.deltaFog), Math.abs(a.deltaHind) * 0.85);
                                      const sb = Math.max(Math.abs(b.deltaFog), Math.abs(b.deltaHind) * 0.85);
                                      return sb - sa;
                                    })[0];
                                    return (
                                      <div className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                                        {mt.eligibleCount > 0 && (
                                          vis.showTimingGrade ? (
                                            <span
                                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                                mt.grade === 'S' || mt.grade === 'A'
                                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                                  : mt.grade === 'B' || mt.grade === 'C'
                                                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                                                  : 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                                              }`}
                                              title={`Optimal: ${mt.optimalCount}/${mt.eligibleCount} • Tactical: ${mt.tacticalOverrideCount} • Free Turns Denied: ${mt.freeTurnsDenied}`}
                                            >
                                              ⏱️ Timing: {mt.grade} ({mt.optimalOrTacticalPct}% • -{mt.avoidableTurnsLeaked}T)
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setShowMembershipModal(true);
                                                setMembershipStatusMsg('⏱️ Optimal Fast-Move Timing Grades (S–D) & Leak Breakdown unlock permanently with Lifetime Supporter ($2 one-time) or Alumni status!');
                                              }}
                                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/90 text-slate-300 border border-slate-700 hover:border-amber-400/50 transition"
                                            >
                                              🔒 Timing: {mt.avoidableTurnsLeaked > 0 ? `${mt.avoidableTurnsLeaked}T Leaked` : `${mt.eligibleCount} Throws`} ($2 Supporter)
                                            </button>
                                          )
                                        )}
                                        {entryAudit.inflections.length > 0 && (
                                          vis.maxInflections > 0 && topInf ? (() => {
                                            const topInfShort = formatInflectionShortAction(
                                              topInf.kind,
                                              topInf.verdict,
                                              topInf.actualSummary,
                                              topInf.deltaFog
                                            );
                                            const topPct = Math.round(
                                              (topInf.verdict === 'SOUND_EV_PUNISH' ? topInf.deltaHind : topInf.deltaFog) * 100
                                            );
                                            const topSign = `${topPct >= 0 ? '+' : ''}${topPct}`;
                                            return (
                                              <span
                                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                                  topInf.verdict === 'SOUND_EV_PUNISH'
                                                    ? 'bg-amber-500/15 text-amber-200 border-amber-400/40'
                                                    : topInf.deltaFog < 0
                                                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                                }`}
                                                title={`${topInf.actualSummary} • Alt: ${topInf.bestAltSummary}`}
                                              >
                                                {vis.isFreeSetSpotlight ? '🎁 Set Spotlight • ' : ''}
                                                {topInfShort} ({topSign}% @{Math.round(topInf.tSec)}s)
                                              </span>
                                            );
                                          })() : (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setShowMembershipModal(true);
                                                setMembershipStatusMsg('📈 Per-Battle Top Inflection unlocks in Lifetime Supporter ($2), and Full Win-Probability Curves + All Turning Points unlock in Legend Pro ($3 Intro / $6 Season)!');
                                              }}
                                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/90 text-slate-300 border border-slate-700 hover:border-sky-400/50 transition"
                                            >
                                              🔒 {entryAudit.inflections.length} Turning Point(s)
                                            </button>
                                          )
                                        )}
                                      </div>
                                    );
                                  })()}
                                  {/* v3.50 Permanent Main Log Summary Badges: Final HP/Shields + First Swap Actor & Switch Advantage */}
                                  <div className="pt-0.5 flex items-center gap-2 flex-wrap text-[10.5px] text-slate-300 font-mono">
                                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">
                                      🛡️ End Shields: You {entry.userShieldsRemaining ?? 0}S vs Opp {entry.oppShieldsRemaining ?? 0}S
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">
                                      ❤️ End HP: You [{(entry.finalUserHpPct || [isWin ? 45 : 0, 0, 100]).join('% / ')}%] vs Opp [{(entry.finalOppHpPct || [0, isWin ? 0 : 40, 100]).join('% / ')}%]
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-sky-300">
                                      🔄 1st Swap: {entry.firstSwapActor || 'NONE'} • Switch Adv: {entry.switchAdvantage || 'NEUTRAL'}
                                    </span>
                                    {(entry.issueFlagged || entry.issueNote) && (
                                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">
                                        🚩 Issue: {entry.issueNote || 'Flagged for diagnostic review'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div
                                  className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplayLogEntry(entry);
                                      setReplayUserIdx(0);
                                      setReplayOppIdx(0);
                                      setReplayOppShadow(false);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-bold text-[11px] transition"
                                  >
                                    {aiTrainingLogs.some((a) => a.battleId === entry.id)
                                      ? '🎬 Full 7d Replay'
                                      : '🔍 Summary Replay'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (webMembershipTier !== 'pro' && webMembershipTier !== 'vip' && webMembershipTier !== 'comp') {
                                        setShowMembershipModal(true);
                                        setMembershipStatusMsg('🎬 Cloud DVR Video & Trace Theater and "What-If" Mid-Battle Branching require Legend Pro ($3 Intro / $6 Season) or VIP!');
                                        return;
                                      }
                                      window.open(
                                        `https://dvr.silphscopepvp.com/vault?user=${encodeURIComponent(webScreenName || 'sportsfan986')}&key=${encodeURIComponent(webUnlockKey)}`,
                                        '_blank'
                                      );
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 font-bold text-[11px] transition"
                                    title="Open Cloud DVR Video & Frame-by-Frame Trace Theater (Pro / VIP)"
                                  >
                                    🎥 Cloud DVR
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleFlagBattleLogIssue(entry)}
                                    className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] border transition ${
                                      entry.issueFlagged
                                        ? 'bg-amber-500/25 hover:bg-amber-500/40 border-amber-400 text-amber-200'
                                        : 'bg-red-600/20 hover:bg-red-600/35 border-red-400/50 text-red-200'
                                    }`}
                                    title="Flag an issue on this battle or edit existing issue note"
                                  >
                                    {entry.issueFlagged ? '🚩 Flagged ✓' : '🚩 Flag Issue'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUnflagBattleLogIssue(entry)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-[11px] transition"
                                    title="Unflag & retract an inadvertently sent issue report for this battle"
                                  >
                                    ↩️ Unflag
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingLogEntry({ ...entry })}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-[11px] transition"
                                  >
                                    ✏️ Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSingleBattleLog(entry)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-200 font-bold text-[11px] transition"
                                    title="Move battle to Trash"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Timeframe Summary Export Prompt Modal */}
              {exportPromptAction && (
                <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <h3 className="font-bold text-sm text-white">
                        {exportPromptAction === 'COPY' ? '📋 Copy Battle Log Summary' : '📤 Share Battle Log Summary'}
                      </h3>
                      <button
                        onClick={() => setExportPromptAction(null)}
                        className="text-slate-400 hover:text-white font-bold"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[10.5px] text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto">
                      {buildPlainTextSummary(logFilterTimeframe)}
                    </div>

                    <p className="text-xs text-slate-300">
                      Select timeframe to {exportPromptAction === 'COPY' ? 'copy' : 'share'}:
                    </p>
                    <div className="space-y-2">
                      {(
                        [
                          { code: 'DAY', label: 'Day (Today)' },
                          { code: 'YESTERDAY', label: 'Yesterday' },
                          { code: 'WEEK', label: 'Week (Last 7 Days)' },
                          { code: 'CURRENT_SEASON', label: `Current Season (${currentSeason.name})` },
                          { code: 'PREVIOUS_SEASON', label: `Previous Season (${prevSeason.name})` },
                          { code: 'ALL', label: 'All Time' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={async () => {
                            const text = buildPlainTextSummary(opt.code);
                            navigator.clipboard.writeText(text);
                            if (exportPromptAction === 'SHARE' && navigator.share) {
                              try {
                                await navigator.share({ title: 'SilphScope PvP Battle Log', text });
                              } catch {}
                            }
                            setExportPromptAction(null);
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-slate-950 hover:bg-sky-500/20 border border-slate-800 hover:border-sky-400 text-left text-xs font-bold text-white flex items-center justify-between transition"
                        >
                          <span>{opt.label}</span>
                          <span className="text-[10px] font-mono text-sky-400">
                            {filterByRange(battleLogs, opt.code).length} battles →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Edit Logged Battle Modal */}
              {editingLogEntry && (
                <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <h3 className="font-bold text-sm text-white">✏️ Edit Logged Battle</h3>
                      <button
                        onClick={() => setEditingLogEntry(null)}
                        className="text-slate-400 hover:text-white font-bold"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setEditingLogEntry({ ...editingLogEntry, result: 'WIN' })}
                        className={`py-2 rounded-xl font-bold border ${
                          editingLogEntry.result === 'WIN'
                            ? 'bg-emerald-600/35 border-emerald-400 text-emerald-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        🏆 WIN
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLogEntry({ ...editingLogEntry, result: 'LOSS' })}
                        className={`py-2 rounded-xl font-bold border ${
                          editingLogEntry.result === 'LOSS'
                            ? 'bg-rose-600/35 border-rose-400 text-rose-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        💀 LOSS
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {(['FAVORABLE', 'NEUTRAL', 'NEGATIVE'] as const).map((lm) => (
                        <button
                          key={lm}
                          type="button"
                          onClick={() => setEditingLogEntry({ ...editingLogEntry, leadMatchup: lm })}
                          className={`py-1.5 rounded-xl font-bold border text-[11px] ${
                            editingLogEntry.leadMatchup === lm
                              ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          Lead: {lm.slice(0, 3)}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 text-xs">
                      {[0, 1, 2].map((slotIdx) => (
                        <div key={slotIdx}>
                          <label className="block text-[10px] text-slate-400 mb-0.5">
                            Opponent #{slotIdx + 1} ({slotIdx === 0 ? '1st Seen Lead' : slotIdx === 1 ? '2nd Seen Swap' : '3rd Seen Closer'})
                          </label>
                          <input
                            type="text"
                            value={editingLogEntry.opponents[slotIdx] || ''}
                            onChange={(e) => {
                              const nextOpps = [...editingLogEntry.opponents];
                              nextOpps[slotIdx] = e.target.value;
                              setEditingLogEntry({
                                ...editingLogEntry,
                                opponents: nextOpps.filter((x) => x.trim().length > 0)
                              });
                            }}
                            placeholder={`Opponent #${slotIdx + 1}`}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                          />
                        </div>
                      ))}
                      <div>
                        <label className="block text-[10px] text-amber-300 font-bold mb-0.5">
                          Battle ELO Rating (Optional: 300–3800, blank = Unranked &lt; R20)
                        </label>
                        <input
                          type="number"
                          min={300}
                          max={3800}
                          value={editingLogEntry.userElo ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (!raw) {
                              setEditingLogEntry({ ...editingLogEntry, userElo: null });
                            } else {
                              const num = Math.round(Number(raw));
                              setEditingLogEntry({
                                ...editingLogEntry,
                                userElo: Number.isFinite(num) ? num : null
                              });
                            }
                          }}
                          placeholder="e.g. 2307 (blank = Unranked)"
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setEditingLogEntry(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const normalizedEditEntry = {
                            ...editingLogEntry,
                            userElo: sanitizeUserEloWeb(editingLogEntry.userElo)
                          };
                          const recomputedQuality = resolveLogEntryQuality(
                            { ...normalizedEditEntry, quality: undefined },
                            presets
                          );
                          const updated = battleLogs.map((b) =>
                            b.id === normalizedEditEntry.id
                              ? {
                                  ...normalizedEditEntry,
                                  bmfScore: recomputedQuality ? recomputedQuality.pPre : null,
                                  execWae: recomputedQuality ? recomputedQuality.execWae : null,
                                  badges: recomputedQuality ? [recomputedQuality.badgeLabel] : [],
                                  flags: recomputedQuality ? recomputedQuality.contextualFlags : [],
                                  quality: recomputedQuality,
                                  updatedAt: Date.now()
                                }
                              : b
                          );
                          saveBattleLogsToStorage(updated);
                          setEditingLogEntry(null);
                        }}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Post-Game Overlay Replay Inspector Modal */}
              {replayLogEntry && (() => {
                const replayTeamNames =
                  replayLogEntry.userPokemon && replayLogEntry.userPokemon.length === 3
                    ? replayLogEntry.userPokemon
                    : activePreset.pokemon.map((p) => p.name);
                const replayOpps =
                  replayLogEntry.opponents && replayLogEntry.opponents.length > 0
                    ? replayLogEntry.opponents
                    : ['Zacian (Crowned)'];
                const safeUserSlot = Math.max(0, Math.min(replayUserIdx, replayTeamNames.length - 1));
                const safeOppSlot = Math.max(0, Math.min(replayOppIdx, replayOpps.length - 1));
                const activeReplayUserMon = replayTeamNames[safeUserSlot] || 'Palkia (Origin)';
                const activeReplayOppMon = replayOpps[safeOppSlot] || replayOpps[0];
                const rawOpp = POKEMON_DATABASE[activeReplayOppMon] || POKEMON_DATABASE['Zacian (Crowned)'];
                const effOpp = computeEffectiveStatsForLeague(
                  rawOpp,
                  (replayLogEntry.league as LeagueType) || 'GREAT LEAGUE',
                  undefined,
                  undefined,
                  replayOppShadow
                );
                const recUser = getRecommendedMovesForPokemon(
                  activeReplayUserMon,
                  (replayLogEntry.league as LeagueType) || 'GREAT LEAGUE'
                );
                const userFast = recUser?.fastMove || 'Dragon Breath';
                const rawUserStats = POKEMON_DATABASE[activeReplayUserMon] || Object.values(POKEMON_DATABASE).find((p) => p.name.toLowerCase() === activeReplayUserMon.toLowerCase()) || POKEMON_DATABASE['Palkia (Origin)'];
                const userTurns = resolveFastMove(rawUserStats, userFast)?.turns || FAST_MOVE_TURN_LOOKUP[userFast.toLowerCase()] || 2;
                const userCharged = [recUser?.chargedMove1 || 'Aqua Tail', recUser?.chargedMove2 || 'Spacial Rend'];
                const replayOppTiming = calculateOpponentMoveTimingRows(
                  effOpp,
                  activeReplayUserMon,
                  replayTeamNames,
                  replayOppShadow,
                  userTurns,
                  userFast,
                  userCharged,
                  oppCountMode,
                  (replayLogEntry.league as LeagueType) || 'GREAT LEAGUE',
                  undefined,
                  enable4ChargedMoves
                );
                const replayMyTiming = calculateMyMoveTimingRows(
                  activeReplayUserMon,
                  effOpp,
                  userCharged,
                  replayOppTiming.rows.map((r) => r.myTapAtReady),
                  replayOppShadow,
                  userTurns,
                  userFast,
                  replayOpps,
                  replayOppTiming.maxHorizonTurns,
                  (replayLogEntry.league as LeagueType) || 'GREAT LEAGUE',
                  undefined,
                  enable4ChargedMoves
                );

                return (
                  <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
                    <div
                      className={`relative overflow-hidden border rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3 ${
                        replayUniversalTrans ? 'backdrop-blur-md' : ''
                      }`}
                      style={{
                        backgroundColor: replayUniversalTrans ? 'rgba(5, 8, 16, 0.72)' : activeTheme.bgHex,
                        borderColor: activeTheme.accentHex
                      }}
                    >
                      {showThemeWatermark && (
                        <div
                          className="absolute inset-0 pointer-events-none flex items-center justify-center z-0"
                          style={{ opacity: activeTheme.watermarkAlpha }}
                        >
                          {renderThemeWatermarkSvg(activeTheme.id, 'w-[260px] h-[260px]')}
                        </div>
                      )}
                      <div className="relative z-10 flex items-center justify-between border-b border-slate-800 pb-2.5 gap-2 flex-wrap">
                        <div>
                          <h3 className="font-bold text-sm text-white flex items-center gap-2">
                            <span>🔍 Post-Game Interactive Overlay Replay</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                replayLogEntry.result === 'WIN'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {replayLogEntry.result}
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Tap any of your 3 Pokémon or any of the 3 opponents (#1, #2, #3) below to inspect shield scenarios, move counts &amp; swap options!
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setReplayUniversalTrans((v) => !v)}
                            className={`px-2 py-1 rounded-lg text-xs font-bold border transition ${
                              replayUniversalTrans
                                ? 'bg-teal-500/20 border-teal-400/60 text-teal-200'
                                : 'bg-slate-800 border-slate-600 text-slate-300'
                            }`}
                            title="Toggle Universal Overlay Card Transparency in Replay"
                          >
                            🪟 Clear: {replayUniversalTrans ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFlagBattleLogIssue(replayLogEntry)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                              replayLogEntry.issueFlagged
                                ? 'bg-amber-500/25 hover:bg-amber-500/40 border-amber-400 text-amber-200'
                                : 'bg-red-600/25 hover:bg-red-600/40 border-red-400/60 text-red-200'
                            }`}
                            title="Flag an issue on this battle or edit existing issue note"
                          >
                            {replayLogEntry.issueFlagged ? '🚩 Flagged ✓' : '🚩 Report Issue'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUnflagBattleLogIssue(replayLogEntry)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition"
                            title="Unflag & retract an inadvertently sent issue report"
                          >
                            ↩️ Unflag Issue
                          </button>
                          <button
                            onClick={() => setReplayLogEntry(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                          >
                            ✕ Close
                          </button>
                        </div>
                      </div>
                      {(replayLogEntry.issueFlagged || replayLogEntry.issueNote) && (
                        <div className="relative z-10 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs flex items-center justify-between gap-2 flex-wrap">
                          <span>
                            🚩 <strong>Reported Issue:</strong> {replayLogEntry.issueNote || 'Flagged for diagnostic review'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUnflagBattleLogIssue(replayLogEntry)}
                            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-600 text-slate-200 text-[11px] font-bold"
                          >
                            ↩️ Unflag
                          </button>
                        </div>
                      )}

                      {/* Phase 1 Coach Review Panel (#4 Move Timing + #3a Dual-Lens Win-Prob Sparkline + #5a Auto Annotations) */}
                      {(() => {
                        const modalAiEvs =
                          aiTrainingLogs.find((a) => a.battleId === replayLogEntry.id)?.timelineEvents || null;
                        const modalAudit = resolveLogEntryCoachAudit(replayLogEntry, presets, modalAiEvs);
                        if (!modalAudit) return null;
                        const modalSpotlightIds = computeFreeSetSpotlightIdsWeb(
                          battleLogs.map((b) => ({
                            id: b.id,
                            timestampMs: b.timestampMs,
                            coachAudit:
                              b.coachAudit ||
                              resolveLogEntryCoachAudit(
                                b,
                                presets,
                                aiTrainingLogs.find((a) => a.battleId === b.id)?.timelineEvents || null
                              )
                          }))
                        );
                        const modalVis = resolveCoachingVisibility(
                          webMembershipTier,
                          modalSpotlightIds.has(replayLogEntry.id)
                        );
                        const mt = modalAudit.moveTiming;
                        const curve = modalAudit.winProbCurve;
                        const maxCurveT = Math.max(10, curve[curve.length - 1]?.tSec || 90);
                        const svgW = 420;
                        const svgH = 68;
                        const toX = (t: number) => Math.max(4, Math.min(svgW - 4, 4 + (t / maxCurveT) * (svgW - 8)));
                        const toY = (w: number) => Math.max(4, Math.min(svgH - 4, 4 + (1 - w) * (svgH - 8)));
                        const midY = toY(0.5);
                        const safeGradKey = String(replayLogEntry.id || 'modal').replace(/[^a-zA-Z0-9_-]/g, '');
                        const strokeGradId = `wp-stroke-grad-${safeGradKey}`;
                        const areaGradId = `wp-area-grad-${safeGradKey}`;
                        const hasBlindCurve = curve.length >= 2 && curve.some((pt) => typeof pt.wBlind === 'number');
                        const blindPath = hasBlindCurve
                          ? curve.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wBlind ?? pt.wFog).toFixed(1)}`).join(' ')
                          : '';
                        const fogPath =
                          curve.length >= 2
                            ? curve.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wFog).toFixed(1)}`).join(' ')
                            : '';
                        const fogAreaPath =
                          curve.length >= 2
                            ? `M${toX(curve[0].tSec).toFixed(1)},${midY.toFixed(1)} ${curve
                                .map((pt) => `L${toX(pt.tSec).toFixed(1)},${toY(pt.wFog).toFixed(1)}`)
                                .join(' ')} L${toX(curve[curve.length - 1].tSec).toFixed(1)},${midY.toFixed(1)} Z`
                            : '';
                        const hindPath =
                          curve.length >= 2
                            ? curve.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wHind).toFixed(1)}`).join(' ')
                            : '';
                        const gapPath =
                          curve.length >= 2
                            ? `${curve
                                .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wFog).toFixed(1)}`)
                                .join(' ')} ${curve
                                .slice()
                                .reverse()
                                .map((pt) => `L${toX(pt.tSec).toFixed(1)},${toY(pt.wHind).toFixed(1)}`)
                                .join(' ')} Z`
                            : '';
                        const unlockedInfs =
                          modalVis.maxInflections > 0
                            ? modalAudit.inflections
                                .slice()
                                .sort((a, b) => {
                                  const sa = Math.max(Math.abs(a.deltaFog), Math.abs(a.deltaHind) * 0.85);
                                  const sb = Math.max(Math.abs(b.deltaFog), Math.abs(b.deltaHind) * 0.85);
                                  return sb - sa;
                                })
                                .slice(0, modalVis.maxInflections)
                                .sort((a, b) => a.tSec - b.tSec)
                            : [];

                        const matchedPresetForWhatIf = presets.find(
                          (p) =>
                            (replayLogEntry.presetId && p.id === replayLogEntry.presetId) ||
                            (replayLogEntry.userTeamName &&
                              p.name.toLowerCase() === replayLogEntry.userTeamName.toLowerCase())
                        );
                        const modalMyMonsForWhatIf =
                          replayLogEntry.userPokemon && replayLogEntry.userPokemon.length > 0
                            ? replayLogEntry.userPokemon
                            : matchedPresetForWhatIf?.pokemon.map((p) => p.name) || [];
                        const rawEvsForWhatIf =
                          replayLogEntry.timelineEvents && replayLogEntry.timelineEvents.length > 0
                            ? replayLogEntry.timelineEvents
                            : modalAiEvs || [];
                        const activeWhatIfInf =
                          modalVis.canUseInteractiveWhatIf && activeWhatIfInflectionId && whatIfCustomState
                            ? unlockedInfs.find((x) => x.id === activeWhatIfInflectionId) || null
                            : null;
                        const activeWhatIfCtx = activeWhatIfInf
                          ? resolveWhatIfContextFromInflection(activeWhatIfInf, modalMyMonsForWhatIf)
                          : null;
                        const activeWhatIfNearestEv = activeWhatIfInf
                          ? rawEvsForWhatIf.find((ev) => Math.abs((Number(ev.t) || 0) - activeWhatIfInf.tSec) <= 1.0)
                          : undefined;
                        const activeWhatIfRevOpp = Math.max(
                          1,
                          Math.min(
                            3,
                            (replayLogEntry.opponents || []).length >= 3 ? 2 : (replayLogEntry.opponents || []).length || 1
                          )
                        );
                        const activeWhatIfEval =
                          activeWhatIfInf && whatIfCustomState && activeWhatIfCtx
                            ? evaluateCounterfactualWhatIfBranches({
                                myTeam: modalMyMonsForWhatIf,
                                oppTeam: replayLogEntry.opponents || [],
                                league: replayLogEntry.league,
                                preState: whatIfCustomState,
                                tSec: activeWhatIfInf.tSec,
                                revealedOppCount: activeWhatIfRevOpp,
                                contextKind: activeWhatIfCtx.contextKind,
                                incomingOppMoveName:
                                  activeWhatIfCtx.incomingOppMoveName ||
                                  (activeWhatIfInf.kind === 'SHIELD' || activeWhatIfInf.kind === 'NO_SHIELD'
                                    ? activeWhatIfNearestEv?.inferredMoveName || null
                                    : null),
                                chosenSwapIdx: activeWhatIfCtx.chosenSwapIdx,
                                actualWAfterFog: activeWhatIfInf.wAfterFog,
                                myTeamSlots: matchedPresetForWhatIf?.pokemon,
                                oppObservedMoves: replayLogEntry.oppObservedMoves
                              })
                            : null;
                        const chosenWhatIfBranch = activeWhatIfEval
                          ? activeWhatIfEval.branches.find((b) => b.id === selectedWhatIfBranchId) ||
                            activeWhatIfEval.branches.find((b) => b.isRecommendedBest) ||
                            activeWhatIfEval.branches[0] ||
                            null
                          : null;
                        const whatIfProjection =
                          activeWhatIfInf && chosenWhatIfBranch
                            ? simulateWhatIfForwardCurve({
                                myTeam: modalMyMonsForWhatIf,
                                oppTeam: replayLogEntry.opponents || [],
                                league: replayLogEntry.league,
                                startSec: activeWhatIfInf.tSec,
                                endSec: maxCurveT,
                                anchorActualWFog: activeWhatIfInf.wBeforeFog,
                                anchorActualWHind: activeWhatIfInf.wBeforeHind,
                                branchState: chosenWhatIfBranch.resultingState,
                                revealedOppCount: activeWhatIfRevOpp,
                                myTeamSlots: matchedPresetForWhatIf?.pokemon,
                                oppObservedMoves: replayLogEntry.oppObservedMoves
                              })
                            : null;
                        const interpActualWFog = (tVal: number): number => {
                          if (curve.length === 0) return 0.5;
                          if (tVal <= curve[0].tSec) return curve[0].wFog;
                          if (tVal >= curve[curve.length - 1].tSec) return curve[curve.length - 1].wFog;
                          for (let ci = 1; ci < curve.length; ci++) {
                            if (curve[ci].tSec >= tVal) {
                              const p0 = curve[ci - 1];
                              const p1 = curve[ci];
                              const span = Math.max(0.01, p1.tSec - p0.tSec);
                              return p0.wFog + ((tVal - p0.tSec) / span) * (p1.wFog - p0.wFog);
                            }
                          }
                          return curve[curve.length - 1].wFog;
                        };
                        const whatIfPts = whatIfProjection?.points || [];
                        const whatIfPath =
                          whatIfPts.length >= 2
                            ? whatIfPts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wFog).toFixed(1)}`).join(' ')
                            : '';
                        const whatIfDeltaPath =
                          whatIfPts.length >= 2 && curve.length >= 2
                            ? `${whatIfPts
                                .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.tSec).toFixed(1)},${toY(pt.wFog).toFixed(1)}`)
                                .join(' ')} ${whatIfPts
                                .slice()
                                .reverse()
                                .map((pt) => `L${toX(pt.tSec).toFixed(1)},${toY(interpActualWFog(pt.tSec)).toFixed(1)}`)
                                .join(' ')} Z`
                            : '';
                        const whatIfIsPositive = chosenWhatIfBranch ? chosenWhatIfBranch.deltaVsActualFog >= 0 : true;

                        return (
                          <div
                            className={`relative z-10 rounded-xl border border-slate-800 p-3 space-y-2 text-xs ${
                              replayUniversalTrans ? 'bg-slate-950/60 backdrop-blur-sm' : 'bg-slate-950/90'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-extrabold text-sky-300 text-[11px] uppercase tracking-wide">
                                🧠 Coach Review &amp; Move-Timing Audit
                              </span>
                              {mt.eligibleCount > 0 && (
                                modalVis.showTimingGrade ? (
                                  <span
                                    className={`px-2 py-0.5 rounded font-extrabold text-[10.5px] border ${
                                      mt.grade === 'S' || mt.grade === 'A'
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                        : mt.grade === 'B' || mt.grade === 'C'
                                        ? 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                                        : 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                                    }`}
                                  >
                                    ⏱️ Grade {mt.grade} • {mt.optimalOrTacticalPct}% Opt ({mt.optimalCount}+{mt.tacticalOverrideCount}/{mt.eligibleCount}) • -{mt.avoidableTurnsLeaked}T / +{mt.freeTurnsDenied}T Denied
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowMembershipModal(true);
                                      setMembershipStatusMsg('⏱️ Unlock Move-Timing Grades & per-throw leak breakdown forever in Lifetime Supporter ($2 one-time)!');
                                    }}
                                    className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-400"
                                  >
                                    🔒 Timing: {mt.avoidableTurnsLeaked > 0 ? `${mt.avoidableTurnsLeaked}T Leaked` : `${mt.eligibleCount} Throws`} — Unlock ($2 Supporter)
                                  </button>
                                )
                              )}
                            </div>

                            {modalVis.showTimingGrade && mt.throws.length > 0 && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {mt.throws.map((th, idx) => (
                                  <span
                                    key={`${th.tSec}-${idx}`}
                                    title={th.note}
                                    className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] border ${
                                      th.verdict === 'OPTIMAL'
                                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                                        : th.verdict === 'TACTICAL_OVERRIDE'
                                        ? 'bg-sky-500/15 border-sky-500/35 text-sky-200'
                                        : th.verdict === 'UNVERIFIED_VISION'
                                        ? 'bg-slate-800 border-slate-700 text-slate-400'
                                        : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                                    }`}
                                  >
                                    {th.verdict === 'OPTIMAL'
                                      ? `@${Math.round(th.tSec)}s ${th.moveName.slice(0, 14)} (Optimal • ${th.tapsInPhase} Fast)`
                                      : th.verdict === 'TACTICAL_OVERRIDE'
                                      ? `@${Math.round(th.tSec)}s ${th.moveName.slice(0, 14)} (Tactical Timing)`
                                      : th.verdict === 'UNVERIFIED_VISION'
                                      ? `@${Math.round(th.tSec)}s ${th.moveName.slice(0, 14)} (Unverified)`
                                      : `⏱️ ${Math.round(th.tSec)}s Leaked ${th.avoidableTurnsLeaked} Turn${th.avoidableTurnsLeaked === 1 ? '' : 's'}: ${th.moveName}`}
                                  </span>
                                ))}
                              </div>
                            )}

                            {modalVis.showFullCurve && curve.length >= 2 && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap text-[9.5px] text-slate-300">
                                  <span className="flex items-center gap-1.5 flex-wrap font-semibold">
                                    <span className="text-slate-400 font-bold">📈 FoW Win %:</span>
                                    <span className="text-emerald-400">● &gt;55%</span>
                                    <span className="text-sky-400">● 45–55%</span>
                                    <span className="text-rose-400">● &lt;45%</span>
                                    {hasBlindCurve && <span className="text-slate-400 font-bold">┈┈ Blind</span>}
                                    <span className="text-purple-300 font-extrabold">┈┈ Hindsight</span>
                                  </span>
                                  <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
                                    <span className="text-emerald-400">● Good</span>
                                    <span className="text-rose-400">● Leak</span>
                                    <span className="text-amber-300">● RNG</span>
                                  </span>
                                </div>
                                {chosenWhatIfBranch && whatIfProjection && (
                                  <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-amber-500/15 border border-amber-400/45 text-[9.5px] text-amber-200 font-bold">
                                    <span className="truncate">
                                      ✨ What-If @{Math.round(activeWhatIfInf?.tSec || 0)}s: {chosenWhatIfBranch.label} ({chosenWhatIfBranch.deltaVsActualFog >= 0 ? '+' : ''}{Math.round(chosenWhatIfBranch.deltaVsActualFog * 100)}% EV → Proj {Math.round(whatIfProjection.projectedEndWinProb * 100)}% Win)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveWhatIfInflectionId(null);
                                        setSelectedWhatIfBranchId(null);
                                        setWhatIfCustomState(null);
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-slate-900/90 hover:bg-slate-800 border border-amber-400/50 text-amber-200 shrink-0"
                                    >
                                      ✕ Clear
                                    </button>
                                  </div>
                                )}
                                <svg
                                  viewBox={`0 0 ${svgW} ${svgH}`}
                                  className="w-full h-16 rounded-lg bg-slate-950/95 border border-slate-800"
                                >
                                  <defs>
                                    <linearGradient
                                      id={strokeGradId}
                                      gradientUnits="userSpaceOnUse"
                                      x1="0"
                                      y1={toY(1)}
                                      x2="0"
                                      y2={toY(0)}
                                    >
                                      <stop offset="0%" stopColor="#10b981" />
                                      <stop offset="43%" stopColor="#34d399" />
                                      <stop offset="47%" stopColor="#38bdf8" />
                                      <stop offset="53%" stopColor="#38bdf8" />
                                      <stop offset="57%" stopColor="#fb7185" />
                                      <stop offset="100%" stopColor="#f43f5e" />
                                    </linearGradient>
                                    <linearGradient
                                      id={areaGradId}
                                      gradientUnits="userSpaceOnUse"
                                      x1="0"
                                      y1={toY(1)}
                                      x2="0"
                                      y2={toY(0)}
                                    >
                                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.30" />
                                      <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.05" />
                                      <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.05" />
                                      <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.30" />
                                    </linearGradient>
                                  </defs>
                                  {fogAreaPath && <path d={fogAreaPath} fill={`url(#${areaGradId})`} stroke="none" />}
                                  {gapPath && <path d={gapPath} fill="rgba(192, 132, 252, 0.18)" stroke="none" />}
                                  {whatIfDeltaPath && (
                                    <path
                                      d={whatIfDeltaPath}
                                      fill={whatIfIsPositive ? 'rgba(251, 191, 36, 0.25)' : 'rgba(251, 113, 133, 0.22)'}
                                      stroke="none"
                                    />
                                  )}
                                  <line
                                    x1="4"
                                    y1={midY}
                                    x2={svgW - 4}
                                    y2={midY}
                                    stroke="#475569"
                                    strokeDasharray="3 3"
                                    strokeWidth="1"
                                  />
                                  {blindPath && (
                                    <path
                                      d={blindPath}
                                      fill="none"
                                      stroke="#94a3b8"
                                      strokeWidth="1.5"
                                      strokeDasharray="2 3"
                                      opacity="0.88"
                                    />
                                  )}
                                  {fogPath && (
                                    <path
                                      d={fogPath}
                                      fill="none"
                                      stroke={`url(#${strokeGradId})`}
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  )}
                                  {hindPath && (
                                    <>
                                      <path
                                        d={hindPath}
                                        fill="none"
                                        stroke="#020617"
                                        strokeWidth="2.8"
                                        strokeDasharray="5 5"
                                        opacity="0.55"
                                      />
                                      <path
                                        d={hindPath}
                                        fill="none"
                                        stroke="#d8b4fe"
                                        strokeWidth="1.9"
                                        strokeDasharray="5 5"
                                        opacity="0.98"
                                      />
                                    </>
                                  )}
                                  {whatIfPath && whatIfPts.length >= 2 && (
                                    <>
                                      <path
                                        d={whatIfPath}
                                        fill="none"
                                        stroke="#020617"
                                        strokeWidth="3.2"
                                        strokeDasharray="5 3"
                                        opacity="0.65"
                                      />
                                      <path
                                        d={whatIfPath}
                                        fill="none"
                                        stroke="#fbbf24"
                                        strokeWidth="2.2"
                                        strokeDasharray="5 3"
                                        opacity="0.98"
                                      />
                                      <circle
                                        cx={toX(whatIfPts[whatIfPts.length - 1].tSec)}
                                        cy={toY(whatIfPts[whatIfPts.length - 1].wFog)}
                                        r="3.8"
                                        fill="#fbbf24"
                                        stroke="#020617"
                                        strokeWidth="1.2"
                                      />
                                    </>
                                  )}
                                  {unlockedInfs.map((inf) => (
                                    <circle
                                      key={inf.id}
                                      cx={toX(inf.tSec)}
                                      cy={toY(inf.wAfterFog)}
                                      r="4"
                                      fill={
                                        inf.verdict === 'SOUND_EV_PUNISH'
                                          ? '#facc15'
                                          : inf.deltaFog < 0
                                          ? '#f43f5e'
                                          : '#34d399'
                                      }
                                      stroke="#020617"
                                      strokeWidth="1.2"
                                    >
                                      <title>{`${formatCoachTurningPointChipLabel(inf)} — ${inf.actualSummary}`}</title>
                                    </circle>
                                  ))}
                                </svg>
                              </div>
                            )}

                            {unlockedInfs.length > 0 ? (
                              <div className="space-y-1.5">
                                <div className="text-[10.5px] font-extrabold text-amber-300 uppercase tracking-wide">
                                  🎯 Key Turning Points &amp; Alternate What-If ({unlockedInfs.length})
                                </div>
                                <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-1.5 px-1 text-[9.5px] font-extrabold uppercase tracking-wider">
                                  <span className="text-slate-400">What Happened</span>
                                  <span className="text-amber-300">Alternate Option(s)</span>
                                </div>
                                {(() => {
                                  const applyTpBranch = (inf: (typeof unlockedInfs)[number], branchId: string | null) => {
                                    if (!inf.stateSnapshot) return;
                                    setActiveWhatIfInflectionId(inf.id);
                                    setSelectedWhatIfBranchId(branchId);
                                    setWhatIfCustomState({
                                      ...inf.stateSnapshot,
                                      uHp: [...inf.stateSnapshot.uHp],
                                      oHp: [...inf.stateSnapshot.oHp],
                                      uE: [...inf.stateSnapshot.uE],
                                      oE: [...inf.stateSnapshot.oE]
                                    });
                                  };
                                  const clearTpBranch = () => {
                                    setActiveWhatIfInflectionId(null);
                                    setSelectedWhatIfBranchId(null);
                                    setWhatIfCustomState(null);
                                  };
                                  return unlockedInfs.map((inf) => {
                                    const isSandboxOpen =
                                      modalVis.canUseInteractiveWhatIf && activeWhatIfInflectionId === inf.id;
                                    const whatIfEval = isSandboxOpen ? activeWhatIfEval : null;
                                    const infCtx = resolveWhatIfContextFromInflection(inf, modalMyMonsForWhatIf);
                                    const nearestOppEvMove =
                                      infCtx.incomingOppMoveName ||
                                      (inf.kind === 'SHIELD' || inf.kind === 'NO_SHIELD'
                                        ? rawEvsForWhatIf.find((ev) => Math.abs((Number(ev.t) || 0) - inf.tSec) <= 1.0)
                                            ?.inferredMoveName || null
                                        : null);
                                    const preEvalInf =
                                      modalVis.canUseInteractiveWhatIf && inf.stateSnapshot
                                        ? evaluateCounterfactualWhatIfBranches({
                                            myTeam: modalMyMonsForWhatIf,
                                            oppTeam: replayLogEntry.opponents || [],
                                            league: replayLogEntry.league,
                                            preState: inf.stateSnapshot,
                                            tSec: inf.tSec,
                                            revealedOppCount: activeWhatIfRevOpp,
                                            contextKind: infCtx.contextKind,
                                            incomingOppMoveName: nearestOppEvMove,
                                            chosenSwapIdx: infCtx.chosenSwapIdx,
                                            actualWAfterFog: inf.wAfterFog,
                                            myTeamSlots: matchedPresetForWhatIf?.pokemon,
                                            oppObservedMoves: replayLogEntry.oppObservedMoves
                                          })
                                        : null;
                                    const allowFarm2Row = inf.kind === 'CHARGED_THROW';
                                    const altBranches = preEvalInf
                                      ? [...preEvalInf.branches]
                                          .filter((b) => !b.isActualChoice && (allowFarm2Row || b.actionKind !== 'FARM_2_FAST'))
                                          .sort((a, b) => b.deltaVsActualFog - a.deltaVsActualFog)
                                      : [];
                                    const bestAltOpt = altBranches[0] || null;
                                    const extraAltOpts = altBranches.slice(1, 5);
                                    const isBestActiveNow =
                                      isSandboxOpen &&
                                      bestAltOpt != null &&
                                      (selectedWhatIfBranchId === bestAltOpt.id || (!selectedWhatIfBranchId && bestAltOpt.isRecommendedBest));
                                    const isExtraSelected =
                                      isSandboxOpen &&
                                      extraAltOpts.some(
                                        (b) => b.id === (chosenWhatIfBranch?.id || selectedWhatIfBranchId)
                                      );
                                    const isMoreOpen = Boolean(expandedMoreAltInfIds[inf.id]) || isExtraSelected;
                                    const bestAltDeltaPct = bestAltOpt ? Math.round(bestAltOpt.deltaVsActualFog * 100) : 0;

                                    return (
                                      <div key={inf.id} className="space-y-1">
                                        <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-1.5 items-stretch">
                                          <div
                                            className={`px-2 py-1.5 rounded-lg border text-[10px] space-y-0.5 flex flex-col justify-between ${
                                              inf.verdict === 'SOUND_EV_PUNISH'
                                                ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                                                : inf.deltaFog < 0
                                                ? 'bg-rose-500/10 border-rose-400/35 text-rose-100'
                                                : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100'
                                            }`}
                                          >
                                            <div className="font-bold flex items-start justify-between gap-1.5">
                                              <span className="whitespace-normal break-words leading-snug">
                                                {modalVis.isFreeSetSpotlight ? '🎁 ' : ''}
                                                {formatCoachTurningPointChipLabel(inf)}
                                              </span>
                                              <span className="font-mono shrink-0 text-[9.5px]">
                                                {inf.deltaFog >= 0 ? '+' : ''}
                                                {Math.round(inf.deltaFog * 100)}%
                                              </span>
                                            </div>
                                            <div className="text-[9.5px] opacity-85 whitespace-normal break-words leading-tight">
                                              {inf.actualSummary}
                                            </div>
                                          </div>
                                          <div className="flex flex-col gap-1 justify-center min-w-0">
                                            {inf.stateSnapshot ? (
                                              modalVis.canUseInteractiveWhatIf ? (
                                                <>
                                                  <div className="flex items-stretch gap-1 min-w-0">
                                                    {bestAltOpt ? (
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          if (isBestActiveNow) clearTpBranch();
                                                          else applyTpBranch(inf, bestAltOpt.id);
                                                        }}
                                                        className={`flex-1 min-w-0 px-2 py-1 rounded-lg border font-bold text-[10px] text-left whitespace-normal break-words leading-snug ${
                                                          isBestActiveNow
                                                            ? 'bg-amber-500/35 border-amber-300 text-amber-100'
                                                            : 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/50 text-amber-200'
                                                        }`}
                                                      >
                                                        🔀 {bestAltOpt.label} ({bestAltDeltaPct >= 0 ? '+' : ''}
                                                        {bestAltDeltaPct}%)
                                                      </button>
                                                    ) : (
                                                      <div className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 text-[9.5px]">
                                                        — No higher-agency alt
                                                      </div>
                                                    )}
                                                    <button
                                                      type="button"
                                                      title="Open custom HP/Shield What-If tuner"
                                                      onClick={() => {
                                                        if (isSandboxOpen) clearTpBranch();
                                                        else applyTpBranch(inf, bestAltOpt?.id || null);
                                                      }}
                                                      className={`px-1.5 py-1 rounded-lg border font-bold text-[10px] shrink-0 ${
                                                        isSandboxOpen
                                                          ? 'bg-sky-500/30 border-sky-300 text-sky-100'
                                                          : 'bg-sky-500/15 hover:bg-sky-500/30 border-sky-400/45 text-sky-200'
                                                      }`}
                                                    >
                                                      ⚙️
                                                    </button>
                                                  </div>
                                                  {extraAltOpts.length > 0 && (
                                                    <div className="flex items-center gap-1 flex-wrap">
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          setExpandedMoreAltInfIds((prev) => ({
                                                            ...prev,
                                                            [inf.id]: !isMoreOpen
                                                          }))
                                                        }
                                                        className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500 font-bold text-[9px]"
                                                      >
                                                        {isMoreOpen ? 'Hide options ▴' : `+More (${extraAltOpts.length}) ▾`}
                                                      </button>
                                                      {isSandboxOpen && (
                                                        <button
                                                          type="button"
                                                          onClick={clearTpBranch}
                                                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-rose-300 font-bold text-[9px]"
                                                        >
                                                          ✕ Clear
                                                        </button>
                                                      )}
                                                    </div>
                                                  )}
                                                  {isMoreOpen && extraAltOpts.length > 0 && (
                                                    <div className="flex flex-col gap-1 pt-0.5">
                                                      {extraAltOpts.map((extOpt) => {
                                                        const extDelta = Math.round(extOpt.deltaVsActualFog * 100);
                                                        const isExtActive =
                                                          isSandboxOpen &&
                                                          (chosenWhatIfBranch?.id || selectedWhatIfBranchId) === extOpt.id;
                                                        return (
                                                          <button
                                                            key={extOpt.id}
                                                            type="button"
                                                            onClick={() => {
                                                              if (isExtActive) clearTpBranch();
                                                              else applyTpBranch(inf, extOpt.id);
                                                            }}
                                                            className={`px-2 py-1 rounded border text-[9.5px] font-bold text-left whitespace-normal break-words leading-snug ${
                                                              isExtActive
                                                                ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                                                                : 'bg-slate-900/85 hover:bg-slate-800 border-slate-700 text-slate-200'
                                                            }`}
                                                          >
                                                            ↳ {extOpt.label} ({extDelta >= 0 ? '+' : ''}
                                                            {extDelta}%)
                                                          </button>
                                                        );
                                                      })}
                                                    </div>
                                                  )}
                                                </>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setShowMembershipModal(true);
                                                    setMembershipStatusMsg(
                                                      '🧪 Unlock Interactive In-Graph What-If Branching in Legend Pro ($3/$6)!'
                                                    );
                                                  }}
                                                  className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-400 font-bold text-[10px] text-left whitespace-normal break-words"
                                                >
                                                  🔒 Interactive What-If (Legend Pro)
                                                </button>
                                              )
                                            ) : (
                                              <div className="px-2 py-1 rounded-lg border border-slate-800/70 bg-slate-900/40 text-slate-500 text-[9.5px]">
                                                —
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        {isSandboxOpen && whatIfCustomState && whatIfEval && (
                                          <div className="mt-1.5 p-2 rounded-lg bg-slate-950/90 border border-sky-500/35 space-y-2 text-[10px]">
                                            <div className="flex items-center justify-between gap-1.5 flex-wrap pb-1.5 border-b border-slate-800">
                                              <div className="flex items-center gap-1 flex-wrap">
                                                <span className="text-slate-400 font-bold">You S:</span>
                                                {[0, 1, 2].map((sVal) => (
                                                  <button
                                                    key={`ys-${sVal}`}
                                                    type="button"
                                                    onClick={() =>
                                                      setWhatIfCustomState((prev) =>
                                                        prev ? { ...prev, uSh: sVal } : prev
                                                      )
                                                    }
                                                    className={`px-1.5 py-0.5 rounded font-mono font-bold border ${
                                                      whatIfCustomState.uSh === sVal
                                                        ? 'bg-sky-500/30 border-sky-400 text-white'
                                                        : 'bg-slate-900 border-slate-700 text-slate-400'
                                                    }`}
                                                  >
                                                    {sVal}
                                                  </button>
                                                ))}
                                                <span className="text-slate-400 font-bold ml-1">Opp S:</span>
                                                {[0, 1, 2].map((sVal) => (
                                                  <button
                                                    key={`os-${sVal}`}
                                                    type="button"
                                                    onClick={() =>
                                                      setWhatIfCustomState((prev) =>
                                                        prev ? { ...prev, oSh: sVal } : prev
                                                      )
                                                    }
                                                    className={`px-1.5 py-0.5 rounded font-mono font-bold border ${
                                                      whatIfCustomState.oSh === sVal
                                                        ? 'bg-amber-500/30 border-amber-400 text-white'
                                                        : 'bg-slate-900 border-slate-700 text-slate-400'
                                                    }`}
                                                  >
                                                    {sVal}
                                                  </button>
                                                ))}
                                              </div>
                                              <div className="flex items-center gap-1 flex-wrap">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setWhatIfCustomState((prev) => {
                                                      if (!prev) return prev;
                                                      const nextHp = [...prev.uHp];
                                                      nextHp[prev.uIdx] = Math.max(5, (nextHp[prev.uIdx] ?? 100) - 10);
                                                      return { ...prev, uHp: nextHp };
                                                    })
                                                  }
                                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 font-mono"
                                                >
                                                  HP-10
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setWhatIfCustomState((prev) => {
                                                      if (!prev) return prev;
                                                      const nextHp = [...prev.uHp];
                                                      nextHp[prev.uIdx] = Math.min(100, (nextHp[prev.uIdx] ?? 100) + 10);
                                                      return { ...prev, uHp: nextHp };
                                                    })
                                                  }
                                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 font-mono"
                                                >
                                                  HP+10
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setWhatIfCustomState((prev) => {
                                                      if (!prev) return prev;
                                                      const nextE = [...prev.uE];
                                                      nextE[prev.uIdx] = Math.min(100, (nextE[prev.uIdx] ?? 0) + 10);
                                                      return { ...prev, uE: nextE };
                                                    })
                                                  }
                                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-200 font-mono"
                                                >
                                                  E+10
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setWhatIfCustomState((prev) => {
                                                      if (!prev) return prev;
                                                      const nextE = [...prev.oE];
                                                      nextE[prev.oIdx] = Math.min(100, (nextE[prev.oIdx] ?? 0) + 10);
                                                      return { ...prev, oE: nextE };
                                                    })
                                                  }
                                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-200 font-mono"
                                                >
                                                  OppE+10
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setSelectedWhatIfBranchId(null);
                                                    if (inf.stateSnapshot) {
                                                      setWhatIfCustomState({
                                                        ...inf.stateSnapshot,
                                                        uHp: [...inf.stateSnapshot.uHp],
                                                        oHp: [...inf.stateSnapshot.oHp],
                                                        uE: [...inf.stateSnapshot.uE],
                                                        oE: [...inf.stateSnapshot.oE]
                                                      });
                                                    }
                                                  }}
                                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-bold"
                                                >
                                                  ↺ Reset
                                                </button>
                                              </div>
                                            </div>
                                            <div className="space-y-1">
                                              {whatIfEval.branches
                                                .filter((br) => allowFarm2Row || br.actionKind !== 'FARM_2_FAST')
                                                .map((br) => {
                                                const isProjected = chosenWhatIfBranch?.id === br.id;
                                                return (
                                                  <div
                                                    key={br.id}
                                                    onClick={() => setSelectedWhatIfBranchId(br.id)}
                                                    className={`px-2 py-1 rounded border flex items-center justify-between gap-2 cursor-pointer transition ${
                                                      isProjected
                                                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                                        : br.isRecommendedBest
                                                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                                                        : br.isActualChoice
                                                        ? 'bg-sky-500/15 border-sky-400/45 text-sky-100'
                                                        : 'bg-slate-900/75 border-slate-800 text-slate-200'
                                                    }`}
                                                  >
                                                    <div className="min-w-0 flex-1">
                                                      <div className="font-bold flex items-center gap-1.5 flex-wrap">
                                                        <span>{br.label}</span>
                                                        {br.isRecommendedBest && (
                                                          <span className="px-1 rounded bg-emerald-500/30 text-emerald-200 text-[9px]">
                                                            ★ Best EV
                                                          </span>
                                                        )}
                                                        {br.isActualChoice && (
                                                          <span className="px-1 rounded bg-sky-500/30 text-sky-200 text-[9px]">
                                                            ▶ Actual
                                                          </span>
                                                        )}
                                                      </div>
                                                      <div className="text-[9.5px] text-slate-300 whitespace-normal break-words">{br.detail}</div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0 font-mono">
                                                      <div className="text-right">
                                                        <div className="font-extrabold">
                                                          {Math.round(br.wFog * 100)}% EV
                                                        </div>
                                                        <div className="text-[9px] text-slate-400">
                                                          {Math.round(br.wHind * 100)}% Hind ({br.deltaVsActualFog >= 0 ? '+' : ''}
                                                          {Math.round(br.deltaVsActualFog * 100)}%)
                                                        </div>
                                                      </div>
                                                      <span
                                                        className={`px-1.5 py-0.5 rounded border font-bold text-[9.5px] ${
                                                          isProjected
                                                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                            : 'bg-slate-800 border-slate-600 text-amber-200'
                                                        }`}
                                                      >
                                                        {isProjected ? '📈 Shown' : '📈 Graph'}
                                                      </span>
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  });
                                })()}
                                {!modalVis.showFullCurve && modalAudit.inflections.length > unlockedInfs.length && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowMembershipModal(true);
                                      setMembershipStatusMsg('📈 Unlock full Win-Probability curves, all battle turning points & Interactive What-If in Legend Pro!');
                                    }}
                                    className="w-full text-center py-1 rounded bg-slate-900 border border-slate-700 text-[10px] font-bold text-sky-300 hover:border-sky-400"
                                  >
                                    🔒 +{modalAudit.inflections.length - unlockedInfs.length} more turning point(s) &amp; full Win-Prob curve in Legend Pro
                                  </button>
                                )}
                              </div>
                            ) : (
                              modalAudit.inflections.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMembershipModal(true);
                                    setMembershipStatusMsg('📈 Supporter unlocks Top-1 Inflection on every battle; Legend Pro unlocks full Win-Probability curves & all turning points!');
                                  }}
                                  className="w-full text-center py-1.5 rounded bg-slate-900 border border-slate-700 text-[10.5px] font-bold text-amber-300 hover:border-amber-400"
                                >
                                  🔒 {modalAudit.inflections.length} Turning Point(s) detected — Unlock in Supporter ($2) / Legend Pro ($3+)
                                </button>
                              )
                            )}

                            {(() => {
                              const modalManualNotes = resolveCoachAnnotations(modalAudit).filter(
                                (a) => a.authorRole !== 'auto_engine'
                              );
                              if (modalManualNotes.length === 0 && !modalVis.canAddSelfNotes) return null;
                              return (
                                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      📝 Self &amp; Coach Annotations ({modalManualNotes.length}/5)
                                    </span>
                                    {modalVis.canAddSelfNotes && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextOpen = !selfNoteOpen;
                                          setSelfNoteOpen(nextOpen);
                                          if (nextOpen && unlockedInfs[0]) {
                                            setSelfNoteSec(String(Math.round(unlockedInfs[0].tSec)));
                                          }
                                        }}
                                        className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 font-bold text-[10px]"
                                      >
                                        {selfNoteOpen ? '✖ Cancel Note' : '📝 + Self-Note'}
                                      </button>
                                    )}
                                  </div>

                                  {modalManualNotes.map((ann) => (
                                    <div
                                      key={ann.id}
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 flex items-start justify-between gap-2 text-[10.5px]"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="font-bold text-amber-200">
                                          {ann.headline}{' '}
                                          <span className="text-[9px] font-mono text-slate-400 uppercase">
                                            [{ann.category}]
                                          </span>
                                        </div>
                                        <div className="text-slate-200 break-words">{ann.detail}</div>
                                      </div>
                                      {modalVis.canAddSelfNotes && (
                                        <button
                                          type="button"
                                          title="Delete Note"
                                          onClick={() => {
                                            const nextAudit = deleteManualReplayAnnotation(modalAudit, ann.id);
                                            const updatedEntry: WebBattleLogEntry = {
                                              ...replayLogEntry,
                                              coachAudit: nextAudit,
                                              updatedAt: Date.now()
                                            };
                                            setReplayLogEntry(updatedEntry);
                                            saveBattleLogsToStorage(
                                              battleLogs.map((b) => (b.id === updatedEntry.id ? updatedEntry : b))
                                            );
                                          }}
                                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-500/30 border border-slate-700 text-slate-300 text-[10px] shrink-0"
                                        >
                                          🗑️
                                        </button>
                                      )}
                                    </div>
                                  ))}

                                  {modalVis.canAddSelfNotes && selfNoteOpen && (
                                    <div className="p-2.5 rounded-lg bg-slate-900 border border-amber-400/40 space-y-2 text-[10.5px]">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <label className="text-slate-300 font-bold">
                                          Time (s):
                                          <input
                                            type="number"
                                            min={0}
                                            max={600}
                                            step={0.5}
                                            value={selfNoteSec}
                                            onChange={(e) => setSelfNoteSec(e.target.value)}
                                            className="ml-1.5 w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono"
                                          />
                                        </label>
                                        <select
                                          value={selfNoteCategory}
                                          onChange={(e) =>
                                            setSelfNoteCategory(
                                              e.target.value as 'GENERAL' | 'SHIELD' | 'SWAP' | 'TIMING'
                                            )
                                          }
                                          className="bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-white font-bold"
                                        >
                                          <option value="GENERAL">GENERAL</option>
                                          <option value="SHIELD">SHIELD</option>
                                          <option value="SWAP">SWAP</option>
                                          <option value="TIMING">TIMING</option>
                                        </select>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="text"
                                          maxLength={200}
                                          value={selfNoteText}
                                          onChange={(e) => setSelfNoteText(e.target.value)}
                                          placeholder="Write your tactical takeaway or win-con note (max 200 chars)..."
                                          className="flex-1 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (!selfNoteText.trim()) return;
                                            const nextAudit = upsertManualReplayAnnotation(modalAudit, {
                                              tSec: Number(selfNoteSec) || 0,
                                              authorRole: 'trainer',
                                              authorHandle: webScreenName || null,
                                              category: selfNoteCategory,
                                              detail: selfNoteText
                                            });
                                            const updatedEntry: WebBattleLogEntry = {
                                              ...replayLogEntry,
                                              coachAudit: nextAudit,
                                              updatedAt: Date.now()
                                            };
                                            setReplayLogEntry(updatedEntry);
                                            saveBattleLogsToStorage(
                                              battleLogs.map((b) => (b.id === updatedEntry.id ? updatedEntry : b))
                                            );
                                            setSelfNoteText('');
                                            setSelfNoteOpen(false);
                                          }}
                                          className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold shrink-0"
                                        >
                                          Save
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {(() => {
                              const rawEvsForTimeline =
                                (replayLogEntry.timelineEvents && replayLogEntry.timelineEvents.length > 0
                                  ? replayLogEntry.timelineEvents
                                  : modalAiEvs) || [];
                              const sortedTimelineEvs = rawEvsForTimeline
                                .slice()
                                .filter((ev) => Number.isFinite(Number(ev.t)) && Number(ev.t) >= 0)
                                .sort((a, b) => Number(a.t) - Number(b.t));
                              const chips: Array<{
                                label: string;
                                tSec: number;
                                actorLower: string;
                                speciesHint?: string | null;
                                cls: string;
                              }> = [];
                              let lastSwapUserT = -10;
                              let lastSwapOppT = -10;
                              for (const ev of sortedTimelineEvs) {
                                const sec = Number(ev.t) || 0;
                                const typeUp = String(ev.type || '').toUpperCase();
                                if (typeUp.includes('BATTLE_END') || typeUp.includes('MATCH_END')) break;
                                const actUp = String(ev.actor || '').trim().toUpperCase();
                                const actLower =
                                  actUp === 'USER' || actUp === 'U' || actUp === 'PLAYER'
                                    ? 'user'
                                    : actUp === 'OPP' || actUp === 'OPPONENT' || actUp === 'O'
                                    ? 'opp'
                                    : '';
                                const actorLabel = actLower === 'user' ? 'You' : actLower === 'opp' ? 'Opp' : '';
                                if (typeUp.includes('CHARGE')) {
                                  const mv = ev.inferredMoveName || 'Charged Move';
                                  const shTag = ev.shielded ? ' (Shielded 🛡️)' : '';
                                  chips.push({
                                    label: `⚡ ${sec.toFixed(1)}s ${actorLabel ? `${actorLabel}: ` : ''}${mv}${shTag}`,
                                    tSec: sec,
                                    actorLower: actLower,
                                    speciesHint: ev.activePokemon,
                                    cls: 'bg-sky-500/15 border-sky-500/35 text-sky-200'
                                  });
                                } else if (typeUp.includes('SHIELD')) {
                                  const hasNearCharge = chips.some(
                                    (c) => c.label.startsWith('⚡') && Math.abs(c.tSec - sec) <= 2.5
                                  );
                                  if (!hasNearCharge) {
                                    chips.push({
                                      label: `🛡️ ${sec.toFixed(1)}s ${actorLabel || 'Trainer'} Shielded`,
                                      tSec: sec,
                                      actorLower: actLower,
                                      speciesHint: ev.pokemonShielded || ev.activePokemon,
                                      cls: 'bg-purple-500/15 border-purple-500/35 text-purple-200'
                                    });
                                  }
                                } else if (typeUp.includes('SWAP') || typeUp.includes('SWITCH')) {
                                  if (sec < 2.5) continue;
                                  if (actLower === 'user') {
                                    if (sec - lastSwapUserT < 2.0) continue;
                                    lastSwapUserT = sec;
                                  } else if (actLower === 'opp') {
                                    if (sec - lastSwapOppT < 2.0) continue;
                                    lastSwapOppT = sec;
                                  }
                                  const pokeIn = ev.pokemonIn || ev.activePokemon || 'Swap';
                                  chips.push({
                                    label: `🔄 ${sec.toFixed(1)}s ${actorLabel ? `${actorLabel} → ` : '→ '}${pokeIn}`,
                                    tSec: sec,
                                    actorLower: actLower,
                                    speciesHint: pokeIn,
                                    cls: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-200'
                                  });
                                } else if (typeUp.includes('FAINT') || typeUp.includes('KO')) {
                                  const pokeKo = ev.pokemonFainted || ev.activePokemon || 'Pokémon';
                                  const sideKo = actLower === 'user' ? 'Your ' : actLower === 'opp' ? 'Opp ' : '';
                                  chips.push({
                                    label: `💀 ${sec.toFixed(1)}s ${sideKo}${pokeKo} KO`,
                                    tSec: sec,
                                    actorLower: actLower,
                                    speciesHint: pokeKo,
                                    cls: 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                                  });
                                }
                              }
                              if (chips.length === 0) return null;
                              return (
                                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                                    <span className="uppercase tracking-wider">
                                      ⏭ Battle Timeline ({chips.length}) • 0s → End
                                    </span>
                                    <span>Tap event to focus Pokémon in Matrix</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {chips.slice(0, 40).map((ch, ci) => (
                                      <button
                                        key={`${ch.tSec}-${ci}`}
                                        type="button"
                                        onClick={() => {
                                          if (!ch.speciesHint) return;
                                          const cleanHint = ch.speciesHint
                                            .replace(/^Shadow\s+/i, '')
                                            .replace(/\s*\(Shadow\)/i, '')
                                            .trim()
                                            .toLowerCase();
                                          if (ch.actorLower === 'user') {
                                            const idx = replayTeamNames.findIndex((n) =>
                                              n.toLowerCase().includes(cleanHint)
                                            );
                                            if (idx >= 0) setReplayUserIdx(idx);
                                          } else if (ch.actorLower === 'opp') {
                                            const idx = replayOpps.findIndex((n) =>
                                              n.toLowerCase().includes(cleanHint)
                                            );
                                            if (idx >= 0) setReplayOppIdx(idx);
                                          }
                                        }}
                                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition hover:brightness-125 ${ch.cls}`}
                                      >
                                        {ch.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })()}

                      {/* Interactive Overlay HUD Replica */}
                      <div
                        className="overlay-hud-preserve relative z-10 rounded-xl border p-3 space-y-2.5 text-xs"
                        style={{
                          backgroundColor: `rgba(${activeTheme.overlayBgRgb}, ${showThemeWatermark ? 0.62 : 0.85})`,
                          borderColor: activeTheme.accentHex
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-amber-300">
                              VS #{safeOppSlot + 1} {replayOppShadow ? 'S-' : ''}{activeReplayOppMon}
                            </span>
                            <button
                              type="button"
                              onClick={() => setReplayOppShadow(!replayOppShadow)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                replayOppShadow
                                  ? 'bg-purple-600/50 border-purple-300 text-white'
                                  : 'bg-slate-900 border-slate-700 text-purple-300'
                              }`}
                            >
                              Shadow: {replayOppShadow ? 'ON' : 'OFF'}
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            {replayTeamNames.map((mName, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setReplayUserIdx(idx)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                                  safeUserSlot === idx
                                    ? 'bg-sky-500/35 border-sky-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                }`}
                              >
                                {mName.split(' ')[0].slice(0, 6)}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 3v3 Matchup Matrix (Fixed 1st/2nd/3rd seen order) */}
                        <div className="space-y-1 bg-slate-900/70 p-2 rounded-lg border border-slate-800">
                          {replayOpps.map((oppName, idx) => {
                            const isActv = idx === safeOppSlot;
                            const m = calculateShieldMatrix(oppName, replayTeamNames, isActv && replayOppShadow);
                            return (
                              <div
                                key={`${oppName}-${idx}`}
                                onClick={() => setReplayOppIdx(idx)}
                                className={`flex items-center justify-between px-2 py-1 rounded cursor-pointer transition ${
                                  isActv
                                    ? 'bg-sky-500/25 border border-sky-400/60'
                                    : 'hover:bg-slate-800/70 border border-transparent'
                                }`}
                              >
                                <span className="font-bold text-white">
                                  <span className="text-sky-400 mr-1">#{idx + 1}</span>
                                  {oppName}
                                </span>
                                <div className="flex items-center gap-2 font-mono text-[10px]">
                                  <span>{replayTeamNames[0]?.charAt(0) || '1'}: {renderTierDots(m.p1)}</span>
                                  <span>{replayTeamNames[1]?.charAt(0) || '2'}: {renderTierDots(m.p2)}</span>
                                  <span>{replayTeamNames[2]?.charAt(0) || '3'}: {renderTierDots(m.p3)}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Opponent Attacks vs Your 3 Team Members */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
                            <span>Opponent Charged Moves ({activeReplayOppMon})</span>
                            <span>Damage vs {replayTeamNames.map((n) => n.slice(0, 3)).join(' / ')}</span>
                          </div>
                          {replayOppTiming.rows.map((r) => (
                            <div
                              key={r.name}
                              className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded px-2 py-1 text-[11px]"
                            >
                              <div>
                                <strong className="text-amber-300">{r.name}</strong>{' '}
                                <span className="text-slate-400 font-mono">({r.energy}e / {r.displayReadyCount}f)</span>
                              </div>
                              <div className="flex items-center gap-2 font-mono">
                                {r.teamDamages.map((td, cIdx) => (
                                  <span
                                    key={cIdx}
                                    className={`px-1.5 py-0.5 rounded ${
                                      cIdx === safeUserSlot
                                        ? 'bg-sky-500/25 border border-sky-400/60 text-white font-bold'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {td.dmgPct}%
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Your Active Pokemon Attacks vs 3 Opponents */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
                            <span>Your Moves ({activeReplayUserMon})</span>
                            <span>Damage vs #1 / #2 / #3</span>
                          </div>
                          {replayMyTiming.map((r) => (
                            <div
                              key={r.name}
                              className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded px-2 py-1 text-[11px]"
                            >
                              <div>
                                <strong className="text-sky-300">{r.name}</strong>{' '}
                                <span className="text-slate-400 font-mono">({r.energy}e / {r.myTapsNeeded}f)</span>
                              </div>
                              <div className="flex items-center gap-2 font-mono">
                                {r.oppDamages.map((od, cIdx) => (
                                  <span
                                    key={cIdx}
                                    className={`px-1.5 py-0.5 rounded ${
                                      cIdx === safeOppSlot
                                        ? 'bg-sky-500/25 border border-sky-400/60 text-white font-bold'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {od.isEmpty ? '—' : `${od.dmgPct}%`}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* Import & Reconcile Delta Sync Bundle Modal */}
        {showImportBundleModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="font-bold text-sm text-white">📥 Import &amp; Reconcile Delta Sync Bundle</h3>
                <button
                  onClick={() => setShowImportBundleModal(false)}
                  className="text-slate-400 hover:text-white font-bold"
                >
                  ✕
                </button>
              </div>
              <textarea
                rows={7}
                value={importBundleText}
                onChange={(e) => setImportBundleText(e.target.value)}
                placeholder="Paste JSON bundle exported from your other device..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs font-mono text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportBundleModal(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const remote = JSON.parse(importBundleText);
                      const mergedTombstones = new Set<string>(deletedLogIds);
                      if (Array.isArray(remote.deletedLogIds)) {
                        remote.deletedLogIds.forEach((id: string) => mergedTombstones.add(id));
                      }
                      const logMap = new Map<string, WebBattleLogEntry>();
                      battleLogs.forEach((l) => {
                        if (!mergedTombstones.has(l.id)) logMap.set(l.id, l);
                      });
                      if (Array.isArray(remote.battleLogs)) {
                        remote.battleLogs.forEach((r: WebBattleLogEntry) => {
                          if (!r?.id || mergedTombstones.has(r.id)) return;
                          const existing = logMap.get(r.id);
                          if (!existing || (r.updatedAt || r.timestampMs) > (existing.updatedAt || existing.timestampMs)) {
                            logMap.set(r.id, r);
                          }
                        });
                      }
                      const mergedLogs = Array.from(logMap.values()).sort((a, b) => b.timestampMs - a.timestampMs);
                      saveBattleLogsToStorage(mergedLogs);

                      if (Array.isArray(remote.teamPresets)) {
                        const pMap = new Map<string, TeamPreset>();
                        presets.forEach((p) => pMap.set(p.id, p));
                        remote.teamPresets.forEach((rp: TeamPreset) => {
                          if (rp?.id) pMap.set(rp.id, rp);
                        });
                        setPresets(Array.from(pMap.values()));
                      }
                      const tombArr = Array.from(mergedTombstones);
                      setDeletedLogIds(tombArr);
                      localStorage.setItem('gbl_deleted_log_ids_v1', JSON.stringify(tombArr));
                      setLastCloudSyncStatus(`Reconciled bundle (${mergedLogs.length} battles)`);
                      setShowImportBundleModal(false);
                    } catch {
                      alert('Invalid Delta Sync JSON bundle.');
                    }
                  }}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Reconcile Deltas
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 4 (v6.00): 📊 META TAB (PERSONALIZED TOP META CORES, TOP POKÉMON & COLLAPSIBLE TUNING)
           ========================================================================= */}
        {activeTab === 'meta' && (
          <MetaTab
            appCombatMode={appCombatMode}
            onToggleCombatMode={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
            metaTabShow6League={metaTabShow6League}
            setMetaTabShow6League={setMetaTabShow6League}
            metaTabGblLeague={metaTabGblLeague}
            setMetaTabGblLeague={setMetaTabGblLeague}
            enabledShow6Leagues={enabledShow6Leagues}
            enabledGblLeagues={enabledGblLeagues}
            limitedStdBlendPctGbl={limitedStdBlendPctGbl}
            setLimitedStdBlendPctGbl={setLimitedStdBlendPctGbl}
            limitedStdDecayGbl={limitedStdDecayGbl}
            setLimitedStdDecayGbl={setLimitedStdDecayGbl}
            battleLogs={battleLogs}
            activeSeasonBounds={activeSeasonBounds}
            metaTabScope={metaTabScope}
            setMetaTabScope={setMetaTabScope}
            show6RecencyDecay={show6RecencyDecay}
            setShow6RecencyDecay={setShow6RecencyDecay}
            gblRecencyDecay={gblRecencyDecay}
            setGblRecencyDecay={setGblRecencyDecay}
            isMetaSettingsOpen={isMetaSettingsOpen}
            setIsMetaSettingsOpen={setIsMetaSettingsOpen}
            show6UsageWeightPct={show6UsageWeightPct}
            handleChangeShow6UsageWeightPct={handleChangeShow6UsageWeightPct}
            gblLogWeightCapPct={gblLogWeightCapPct}
            setGblLogWeightCapPct={setGblLogWeightCapPct}
            webMembershipTier={webMembershipTier}
            onOpenMembershipModal={() => setShowMembershipModal(true)}
            currentUserElo={currentUserElo}
            onChangeCurrentUserElo={handleUpdateCurrentUserElo}
            builtPokemonRoster={builtPokemonRoster}
            onInspectBuiltInIvLab={(speciesName, lg) => {
              setIvLabFocusRequest({ species: speciesName, league: lg, nonce: Date.now() });
              setActiveTab('iv_lab');
            }}
            limitedMetaCatalog={limitedMetaCatalog}
            pinnedGblMetas={pinnedGblMetas}
            pinnedShow6Metas={pinnedShow6Metas}
            forcedGblLeagues={forcedGblLeagues}
            forcedShow6Leagues={forcedShow6Leagues}
            limitedMetaSearchQuery={limitedMetaSearchQuery}
            setLimitedMetaSearchQuery={setLimitedMetaSearchQuery}
            limitedMetaSheetAliases={limitedMetaSheetAliases}
            isSyncingPvPokeMetas={isSyncingPvPokeMetas}
            pvPokeMetasSyncStatus={pvPokeMetasSyncStatus}
            onSyncPvPokeLimitedMetas={handleSyncPvPokeLimitedMetasFromGitHub}
            onTogglePinnedGblMeta={handleTogglePinnedGblMeta}
            onTogglePinnedShow6Meta={handleTogglePinnedShow6Meta}
            onUpdateLimitedMetaSheetAlias={handleUpdateLimitedMetaSheetAlias}
            bfUsageSheetUrl={bfUsageSheetUrl}
            setBfUsageSheetUrl={setBfUsageSheetUrl}
            bfCoresSheetUrl={bfCoresSheetUrl}
            setBfCoresSheetUrl={setBfCoresSheetUrl}
            bfSheetSyncStatus={bfSheetSyncStatus}
            isSyncingBfSheets={isSyncingBfSheets}
            onSyncBattleFrontierSheets={handleSyncBattleFrontierSheets}
            dbTelemetry={dbTelemetry}
            lastSyncedAt={lastSyncedAt}
            isSyncingPvPoke={isSyncingPvPoke}
            onManualPvPokeSync={handleManualPvPokeSync}
            onNotify={(msg) => {
              setStartBattleToast(msg);
              setTimeout(() => setStartBattleToast(null), 2200);
            }}
            onBuildAntiNemesisTeam={(lg) => {
              const cp = resolveLeagueCpTier(lg);
              const mappedTier: 'GL' | 'UL' | 'ML' = cp === 'ULTRA' ? 'UL' : cp === 'MASTER' ? 'ML' : 'GL';
              setAntiMetaSelectedCpTier(mappedTier);
              setAntiMetaSelectedLeagues([lg]);
              setAntiMetaLeague(lg);
              setActiveTab('presets');
              handleGenerateAntiMetaTeams([lg]);
            }}
          />
        )}

        {/* =========================================================================
            TAB 5 (v7.38): ⚖️ IV LAB TAB (MULTI-IV MATRIX + BUILT POKÉMON ROSTER)
           ========================================================================= */}
        {activeTab === 'iv_lab' && (
          <IvLabTab
            appCombatMode={appCombatMode}
            onToggleCombatMode={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
            focusSpeciesRequest={ivLabFocusRequest}
            enabledGblLeagues={enabledGblLeagues}
            enabledShow6Leagues={enabledShow6Leagues}
            battleLogs={battleLogs}
            activeSeasonBounds={activeSeasonBounds}
            webMembershipTier={webMembershipTier}
            onOpenMembershipModal={() => setShowMembershipModal(true)}
            builtPokemonRoster={builtPokemonRoster}
            onSaveBuiltPokemon={(entry) => upsertBuiltPokemonEntry(entry)}
            onDeleteBuiltPokemon={deleteBuiltPokemonEntry}
          />
        )}

        {/* =========================================================================
            HELP PAGE (OPENED WHEN THE ❓ HELP BUTTON IN STATUS BAR IS PRESSED)
           ========================================================================= */}
        {activeTab === 'help' && (
          <HelpTab
            setActiveTab={setActiveTab}
            setShowOverlayQuickHelpModal={setShowOverlayQuickHelpModal}
            setShowHelpMetricGuideModal={setShowHelpMetricGuideModal}
            setHelpMetricGuideTopic={setHelpMetricGuideTopic}
          />
        )}

        {/* =========================================================================
            TAB: RANKINGS & MATH VALIDATOR (5 POKÉMON PER LEAGUE)
           ========================================================================= */}
        {activeTab === 'math_validator' && (
          <MathValidatorTab
            appCombatMode={appCombatMode}
            onToggleCombatMode={() => handleSetAppCombatMode(appCombatMode === 'show6' ? 'gbl' : 'show6')}
            validatorLeague={validatorLeague}
            setValidatorLeague={setValidatorLeague}
            validatorSubTab={validatorSubTab}
            setValidatorSubTab={setValidatorSubTab}
            expandedFormId={expandedFormId}
            setExpandedFormId={setExpandedFormId}
            setSelectedCardSpecies={setSelectedCardSpecies}
          />
        )}

        {/* Pick-6 Team Editor Modal (Edit My 6 or Opponent 6 Roster + Suggest Alternate Pokémon & Alternate Moves) */}
        {editingShow6RosterModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="bg-slate-900 border border-amber-500/50 rounded-2xl max-w-4xl w-full p-5 shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                    <span>
                      {editingShow6RosterModal.target === 'MY'
                        ? '🛡️ Edit My Pick-6 Tournament Roster'
                        : '⚔️ Edit Opponent Pick-6 Tournament Roster'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-mono">
                      Max 1 Mega • Weighted Meta + Core Simulator
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Click any of the 6 slots below to inspect &amp; apply <strong>Top Alternate Pokémon Upgrades</strong> and <strong>Top Alternate Movesets</strong> against the fused BF Usage + Core + PvPoke meta!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingShow6RosterModal(null)}
                  className="text-slate-400 hover:text-white font-bold text-lg px-2"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Roster Name</label>
                  <input
                    type="text"
                    value={editingShow6RosterModal.roster.name}
                    onChange={(e) =>
                      setEditingShow6RosterModal((prev) =>
                        prev ? { ...prev, roster: { ...prev.roster, name: e.target.value } } : null
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Show 6 League Format (Auto-Rescales CP)
                  </label>
                  <select
                    value={editingShow6RosterModal.roster.league}
                    onChange={(e) => {
                      const nextLg = e.target.value as LeagueType;
                      const rescaledPokemon = rescaleTeamMembersForLeague(
                        editingShow6RosterModal.roster.pokemon,
                        nextLg
                      );
                      const updatedRoster: Show6RosterOf6Preset = {
                        ...editingShow6RosterModal.roster,
                        league: nextLg,
                        pokemon: rescaledPokemon
                      };
                      setEditingShow6RosterModal({
                        ...editingShow6RosterModal,
                        roster: updatedRoster
                      });
                      refreshShow6EditorSuggestions(updatedRoster, activeShow6EditorSlotIdx);
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                  >
                    {enabledShow6Leagues.map((lg) => (
                      <option key={lg} value={lg}>
                        {formatLeagueDisplayLabel(lg)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Team Role (Swap My ⇄ Opponent)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-700">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingShow6RosterModal((prev) =>
                          prev ? { ...prev, target: 'MY' } : null
                        )
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition ${
                        editingShow6RosterModal.target === 'MY'
                          ? 'bg-sky-500 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🛡️ My Show 6
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingShow6RosterModal((prev) =>
                          prev ? { ...prev, target: 'OPP' } : null
                        )
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition ${
                        editingShow6RosterModal.target === 'OPP'
                          ? 'bg-rose-500 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      ⚔️ Opponent 6
                    </button>
                  </div>
                </div>
              </div>

              {/* Relocated Clone & Cross-Mode Copy Panel Inside Pick-6 Edit Team Modal */}
              <div className="p-3.5 rounded-xl bg-slate-950/90 border border-sky-500/35 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-sky-300">
                      📋 Clone Pick-6 Team or Copy Top-3 Core to Standard GBL (Blind 3)
                    </div>
                    <p className="text-[10.5px] text-slate-400">
                      Clone this 6-Pokémon roster into any Show 6 League/Limited Meta (My 6 or Opponent 6) or copy its Top-3 Core to Standard GBL as a separate entry.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Target Format:</span>
                    <select
                      value={show6ModalCloneTargetLeague}
                      onChange={(e) => setShow6ModalCloneTargetLeague(e.target.value as LeagueType)}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                    >
                      {enabledShow6Leagues.map((lg) => (
                        <option key={lg} value={lg}>
                          {lg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleCloneShow6Roster6(
                        editingShow6RosterModal.roster,
                        editingShow6RosterModal.target,
                        show6ModalCloneTargetLeague,
                        'MY'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs transition shadow"
                  >
                    📋 Clone as My Show 6 ({show6ModalCloneTargetLeague.split(' ')[0]})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCloneShow6Roster6(
                        editingShow6RosterModal.roster,
                        editingShow6RosterModal.target,
                        show6ModalCloneTargetLeague,
                        'OPP'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs transition shadow"
                  >
                    ⚔️ Clone as Opponent Show 6 ({show6ModalCloneTargetLeague.split(' ')[0]})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShow6RosterToGblBlind3(editingShow6RosterModal.roster)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-xs transition"
                  >
                    🛡️ Copy Top-3 Core to Standard GBL (Blind 3)
                  </button>
                </div>
              </div>

              {/* 6 Pokémon Slots Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {editingShow6RosterModal.roster.pokemon.slice(0, 6).map((member, sIdx) => {
                  const isSelectedSlot = activeShow6EditorSlotIdx === sIdx;
                  const isAutoFocused = show6EditorSlotAutocompleteIdx === sIdx;
                  const autoSugs = isAutoFocused
                    ? getPokemonAutocompleteSuggestions(member.name, editingShow6RosterModal.roster.league, 8)
                    : [];
                  const matchingBuilt =
                    editingShow6RosterModal.target === 'MY'
                      ? findMatchingBuiltPokemon(
                          builtPokemonRoster,
                          member.name,
                          editingShow6RosterModal.roster.league
                        )
                      : [];

                  const updateSlotMember = (patch: Partial<TeamMember>, recalculate = false) => {
                    const nextPokemon = [...editingShow6RosterModal.roster.pokemon];
                    nextPokemon[sIdx] = { ...nextPokemon[sIdx], ...patch };
                    const nextRoster = { ...editingShow6RosterModal.roster, pokemon: nextPokemon };
                    setEditingShow6RosterModal({ ...editingShow6RosterModal, roster: nextRoster });
                    if (recalculate) {
                      refreshShow6EditorSuggestions(nextRoster, sIdx);
                    }
                  };

                  return (
                    <div
                      key={`edit-s6-${sIdx}`}
                      onClick={() => {
                        if (activeShow6EditorSlotIdx !== sIdx) {
                          setActiveShow6EditorSlotIdx(sIdx);
                          refreshShow6EditorSuggestions(editingShow6RosterModal.roster, sIdx);
                        }
                      }}
                      className={`p-3 rounded-xl border transition cursor-pointer space-y-2 relative ${
                        isSelectedSlot
                          ? 'bg-amber-500/10 border-amber-400 shadow-lg'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-amber-300">
                          Slot #{sIdx + 1} {isMegaOrPrimalSpecies(member.name) ? '🧬 MEGA' : ''}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {isSelectedSlot ? '✨ Active Optimizer Slot' : 'Click to Suggest'}
                        </span>
                      </div>

                      <div className="relative">
                        <input
                          type="text"
                          value={member.name}
                          onFocus={() => {
                            setActiveShow6EditorSlotIdx(sIdx);
                            setShow6EditorSlotAutocompleteIdx(sIdx);
                          }}
                          onChange={(e) => {
                            updateSlotMember({ name: e.target.value });
                            setShow6EditorSlotAutocompleteIdx(sIdx);
                          }}
                          onBlur={() =>
                            setTimeout(() => {
                              setShow6EditorSlotAutocompleteIdx((prev) => (prev === sIdx ? null : prev));
                            }, 160)
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                          placeholder={`Pokémon #${sIdx + 1}`}
                        />
                        {isAutoFocused && autoSugs.length > 0 && (
                          <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-44 overflow-y-auto rounded-xl bg-slate-900 border border-amber-400 shadow-2xl divide-y divide-slate-800">
                            {autoSugs.map((opt) => (
                              <button
                                key={opt.name}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  const builtMatches =
                                    editingShow6RosterModal.target === 'MY'
                                      ? findMatchingBuiltPokemon(
                                          builtPokemonRoster,
                                          opt.name,
                                          editingShow6RosterModal.roster.league
                                        )
                                      : [];
                                  if (builtMatches.length === 1) {
                                    const b0 = builtMatches[0];
                                    updateSlotMember(
                                      {
                                        name: b0.isShadow ? `Shadow ${b0.speciesName}` : b0.speciesName,
                                        cp: b0.cp,
                                        ivs: b0.ivs,
                                        isBestBuddy: b0.isBestBuddy,
                                        builtPokemonId: b0.id,
                                        fastMove: b0.fastMove || member.fastMove,
                                        chargedMove1: b0.chargedMove1 || member.chargedMove1,
                                        chargedMove2: b0.chargedMove2 || member.chargedMove2
                                      },
                                      true
                                    );
                                  } else {
                                    const rec = getRecommendedMovesForPokemon(
                                      opt.name,
                                      editingShow6RosterModal.roster.league
                                    );
                                    updateSlotMember(
                                      {
                                        name: opt.name,
                                        cp: rec?.cp || opt.cp,
                                        builtPokemonId: undefined,
                                        fastMove: rec?.fastMove || member.fastMove,
                                        chargedMove1: rec?.chargedMove1 || member.chargedMove1,
                                        chargedMove2: rec?.chargedMove2 || member.chargedMove2
                                      },
                                      true
                                    );
                                  }
                                  setShow6EditorSlotAutocompleteIdx(null);
                                }}
                                className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-white hover:bg-amber-500/25 flex items-center justify-between gap-2"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={20} />
                                  <span className="truncate">{opt.name}</span>
                                </span>
                                <span className="text-[9px] font-mono text-amber-300 shrink-0">CP {opt.cp}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div onClick={(e) => e.stopPropagation()}>
                        <IvTripletInput
                          compact
                          speciesName={member.name}
                          league={editingShow6RosterModal.roster.league}
                          ivs={member.ivs}
                          isBestBuddy={Boolean(member.isBestBuddy)}
                          showBestBuddyToggle
                          showPresets
                          matchingBuilt={matchingBuilt}
                          onPickBuilt={(entry) =>
                            updateSlotMember(
                              {
                                name: entry.isShadow ? `Shadow ${entry.speciesName}` : entry.speciesName,
                                ivs: entry.ivs,
                                cp: entry.cp,
                                isBestBuddy: entry.isBestBuddy,
                                builtPokemonId: entry.id,
                                fastMove: entry.fastMove || member.fastMove,
                                chargedMove1: entry.chargedMove1 || member.chargedMove1,
                                chargedMove2: entry.chargedMove2 || member.chargedMove2
                              },
                              true
                            )
                          }
                          savedHighlight={builtSaveFlashSlot === `s6-${sIdx}`}
                          onSaveToBuilt={
                            editingShow6RosterModal.target === 'MY'
                              ? () => {
                                  const entry = teamMemberToBuiltPokemon(
                                    member,
                                    editingShow6RosterModal.roster.league
                                  );
                                  if (entry) {
                                    upsertBuiltPokemonEntry(entry, `s6-${sIdx}`);
                                    updateSlotMember(
                                      {
                                        ivs: entry.ivs,
                                        cp: entry.cp,
                                        builtPokemonId: entry.id
                                      },
                                      true
                                    );
                                  }
                                }
                              : undefined
                          }
                          onChange={(next) =>
                            updateSlotMember(
                              {
                                ivs: next.ivs,
                                cp: next.cp,
                                isBestBuddy: next.isBestBuddy,
                                builtPokemonId: undefined
                              },
                              true
                            )
                          }
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                        <MoveAutocompleteInput
                          kind="fast"
                          speciesName={member.name}
                          league={editingShow6RosterModal.roster.league}
                          value={member.fastMove || ''}
                          onChange={(mv) => updateSlotMember({ fastMove: mv }, true)}
                          placeholder="Fast Move"
                          ariaLabel={`Slot ${sIdx + 1} Fast Move`}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono text-[11px]"
                        />
                        <div className="grid grid-cols-2 gap-1">
                          <MoveAutocompleteInput
                            kind="charged"
                            speciesName={member.name}
                            league={editingShow6RosterModal.roster.league}
                            value={member.chargedMove1 || ''}
                            onChange={(mv) => updateSlotMember({ chargedMove1: mv }, true)}
                            placeholder="Charged 1"
                            ariaLabel={`Slot ${sIdx + 1} Charged Move 1`}
                            className="w-full bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-slate-200 font-mono text-[10px]"
                          />
                          <MoveAutocompleteInput
                            kind="charged"
                            align="right"
                            speciesName={member.name}
                            league={editingShow6RosterModal.roster.league}
                            value={member.chargedMove2 || ''}
                            onChange={(mv) => updateSlotMember({ chargedMove2: mv }, true)}
                            placeholder="Charged 2"
                            ariaLabel={`Slot ${sIdx + 1} Charged Move 2`}
                            className="w-full bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-slate-200 font-mono text-[10px]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Per-Slot Recommendations Panel (Alternate Pokémon Upgrades & Alternate Movesets) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                {/* Suggest Alternate Pokémon for Active Slot */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-emerald-300">
                      🔄 Suggest Alternate Pokémon for Slot #{activeShow6EditorSlotIdx + 1} (
                      {editingShow6RosterModal.roster.pokemon[activeShow6EditorSlotIdx]?.name})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        refreshShow6EditorSuggestions(editingShow6RosterModal.roster, activeShow6EditorSlotIdx)
                      }
                      className="text-[10px] font-bold text-emerald-400 hover:underline"
                    >
                      Recalculate
                    </button>
                  </div>
                  {show6EditorSlotUpgrades.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      Click any slot card above to compute top BF meta &amp; core Pokémon replacements.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {show6EditorSlotUpgrades.map((sug) => (
                        <div
                          key={sug.replacement.name}
                          className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                              <span>{sug.replacement.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                                BR {sug.newBr} ({sug.deltaBr >= 0 ? `+${sug.deltaBr}` : sug.deltaBr})
                              </span>
                              {sug.usagePct > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]">
                                  Usage {sug.usagePct.toFixed(1)}%
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono truncate">
                              {sug.replacement.fastMove} + {sug.replacement.chargedMove1}/{sug.replacement.chargedMove2}
                              {resolveMegaPlusMove(sug.replacement.name, editingShow6RosterModal.roster.league) ? ` [+ ${resolveMegaPlusMove(sug.replacement.name, editingShow6RosterModal.roster.league)}]` : ''}
                            </div>
                            <div className="text-[10px] text-sky-300">{sug.synergyReason}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPokemon = [...editingShow6RosterModal.roster.pokemon];
                              nextPokemon[activeShow6EditorSlotIdx] = {
                                ...sug.replacement,
                                id: `s6-${activeShow6EditorSlotIdx + 1}`
                              };
                              const nextRoster = { ...editingShow6RosterModal.roster, pokemon: nextPokemon };
                              setEditingShow6RosterModal({ ...editingShow6RosterModal, roster: nextRoster });
                              refreshShow6EditorSuggestions(nextRoster, activeShow6EditorSlotIdx);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0"
                          >
                            Swap In
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Suggest Alternate Movesets for Active Slot */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-sky-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-sky-300">
                      ⚡ Suggest Alternate Moves for Slot #{activeShow6EditorSlotIdx + 1} (
                      {editingShow6RosterModal.roster.pokemon[activeShow6EditorSlotIdx]?.name})
                    </span>
                  </div>
                  {show6EditorSlotMovesets.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No alternate legal movesets found for this species.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {show6EditorSlotMovesets.map((ms, mIdx) => (
                        <div
                          key={`${ms.fastMove}-${ms.chargedMove1}-${ms.chargedMove2}-${mIdx}`}
                          className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white font-mono truncate">
                              {ms.fastMove} + {ms.chargedMove1} / {ms.chargedMove2}
                              {resolveMegaPlusMove(editingShow6RosterModal.roster.pokemon[activeShow6EditorSlotIdx]?.name, editingShow6RosterModal.roster.league) ? ` [+ ${resolveMegaPlusMove(editingShow6RosterModal.roster.pokemon[activeShow6EditorSlotIdx]?.name, editingShow6RosterModal.roster.league)}]` : ''}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-2">
                              <span className="text-sky-300 font-mono">
                                Projected BR {ms.projectedBr} ({ms.deltaBr >= 0 ? `+${ms.deltaBr}` : ms.deltaBr})
                              </span>
                              <span>• {ms.reason}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPokemon = [...editingShow6RosterModal.roster.pokemon];
                              nextPokemon[activeShow6EditorSlotIdx] = {
                                ...nextPokemon[activeShow6EditorSlotIdx],
                                fastMove: ms.fastMove,
                                chargedMove1: ms.chargedMove1,
                                chargedMove2: ms.chargedMove2
                              };
                              const nextRoster = { ...editingShow6RosterModal.roster, pokemon: nextPokemon };
                              setEditingShow6RosterModal({ ...editingShow6RosterModal, roster: nextRoster });
                              refreshShow6EditorSuggestions(nextRoster, activeShow6EditorSlotIdx);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] shrink-0"
                          >
                            Apply Moves
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                <span className="text-[11px] text-slate-400">
                  {hasMultipleMegas(editingShow6RosterModal.roster.pokemon) ? (
                    <strong className="text-rose-400">
                      ⚠️ Invalid: Team contains more than 1 Mega/Primal Pokémon!
                    </strong>
                  ) : (
                    '✅ Valid Show 6 Roster (≤ 1 Mega/Primal)'
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingShow6RosterModal(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditedShow6Roster}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-lg"
                  >
                    💾 Save &amp; Load Pick-6 Roster
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Team Sync Conflict Resolution Modal */}
        <TeamSyncConflictModal
          conflicts={pendingTeamSyncConflicts}
          isApplying={isApplyingTeamSyncConflicts}
          onApply={handleApplyTeamSyncConflictsWeb}
          onDecideLater={() => setPendingTeamSyncConflicts([])}
        />

        {/* Deleted Teams Trash Bin Modal (Separate for Show 6 Mode vs Standard GBL Mode) */}
        <TrashBinModals
          showTeamsTrashModal={showTeamsTrashModal}
          setShowTeamsTrashModal={setShowTeamsTrashModal}
          appCombatMode={appCombatMode}
          deletedTeamsTrash={deletedTeamsTrash}
          show6DeletedRostersTrash={show6DeletedRostersTrash}
          setShow6Rosters6={setShow6Rosters6}
          setShow6OpponentRosters6={setShow6OpponentRosters6}
          saveShow6DeletedRostersTrashToStorage={saveShow6DeletedRostersTrashToStorage}
          restoreTeamPresetsFromTrash={restoreTeamPresetsFromTrash}
          saveDeletedTeamsTrashToStorage={saveDeletedTeamsTrashToStorage}
          showBattlesTrashModal={showBattlesTrashModal}
          setShowBattlesTrashModal={setShowBattlesTrashModal}
          deletedBattlesTrash={deletedBattlesTrash}
          restoreBattleLogsFromTrash={restoreBattleLogsFromTrash}
          saveDeletedBattlesTrashToStorage={saveDeletedBattlesTrashToStorage}
        />

        {/* Help & Metric Guide Modal (v3.00 Documentation Modal) */}
        <DocumentationModals
          showHelpMetricGuideModal={showHelpMetricGuideModal}
          setShowHelpMetricGuideModal={setShowHelpMetricGuideModal}
          helpMetricGuideTopic={helpMetricGuideTopic}
          setHelpMetricGuideTopic={setHelpMetricGuideTopic}
          showOverlayQuickHelpModal={showOverlayQuickHelpModal}
          setShowOverlayQuickHelpModal={setShowOverlayQuickHelpModal}
          setActiveTab={setActiveTab}
        />
      </main>

      {/* Footer */}
      <footer
        className="border-t py-4 px-6 text-center text-xs relative z-10"
        style={{
          borderColor: activeTheme.borderHex,
          color: activeTheme.textSecondaryHex
        }}
      >
        SilphScope PvP v8.20 Overlay • <a href="https://silphscopepvp.com" className="underline">silphscopepvp.com</a> • <a href="https://dvr.silphscopepvp.com" className="underline">dvr.silphscopepvp.com</a> • <a href="https://dl.silphscopepvp.com" className="underline">dl.silphscopepvp.com</a>
      </footer>
        </>
      )}

      {/* v7.13 Membership Tiers, Unlock Key Verification & Stripe / Buy Me a Coffee Modal */}
      {showMembershipModal && (
          <div className="theme-surface fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-slate-900 border border-indigo-500/50 rounded-2xl max-w-3xl w-full p-5 shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                    <span>🔑 SilphScope PvP v7.00 Membership Tiers &amp; Cloud Vault Unlock</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/50 text-indigo-300 text-[10px] font-mono uppercase">
                      Active: {webMembershipTier}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    The real-time floating HUD, 9-shield matrix, energy cadence &amp; haptics are <strong>100% Free forever</strong>. Unlock Cloud DVR Replays, Lifetime Battle Log History &amp; Full Anti-Meta Role Synthesis below!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMembershipModal(false)}
                  className="text-slate-400 hover:text-white font-bold text-lg px-2"
                >
                  ✕
                </button>
              </div>

              {membershipStatusMsg && (
                <div className="p-3 rounded-xl bg-slate-950 border border-amber-400/50 text-xs font-bold text-amber-200">
                  {membershipStatusMsg}
                </div>
              )}

              {/* 4-Tier Comparison Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="font-extrabold text-slate-200">🆓 Free Community</div>
                  <div className="text-base font-black text-white">$0</div>
                  <ul className="text-[10.5px] text-slate-400 space-y-1">
                    <li>• Live 9-Shield Matrix &amp; Haptics</li>
                    <li>• Customizable Compact HUD (AI Coach OFF)</li>
                    <li>• Current Season Logs (+14d grace)</li>
                    <li>• 5 Local DVR Battles + 2 ⭐ Local Pins (15 FPS)</li>
                    <li>• GL &amp; ML Anti-Meta (1/arch)</li>
                    <li className="text-rose-400/90">• No Shield HUD Card or Compact AI Coach</li>
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-sky-500/40 space-y-1.5">
                  <div className="font-extrabold text-sky-300">🏅 Lifetime Supporter</div>
                  <div className="text-base font-black text-white">$2 One-Time / Alumni</div>
                  <ul className="text-[10.5px] text-slate-300 space-y-1">
                    <li>• <strong>🛡️ Shield HUD + 🧠 Compact AI Coach</strong></li>
                    <li>• <strong>Unlimited Lifetime Battle Logs</strong></li>
                    <li>• 25 Local DVR + 5 ⭐ Local Pins (15 FPS)</li>
                    <li>• Core 3 (GL/UL/ML • 2/arch)</li>
                    <li>• 365d Pinned Cloud Retention</li>
                  </ul>
                  <a
                    href="https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full text-center py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] mt-2"
                  >
                    💳 $2 Stripe Unlock
                  </a>
                </div>

                <div className="p-3 rounded-xl bg-indigo-950/40 border border-amber-400/60 space-y-1.5">
                  <div className="font-extrabold text-amber-300">🏆 Legend Pro Pass</div>
                  <div className="text-base font-black text-white">$3 Intro / $6 Season</div>
                  <ul className="text-[10.5px] text-slate-200 space-y-1">
                    <li>• <strong>🛡️ Shield HUD + 🧠 AI Coach + Alumni Forever</strong></li>
                    <li>• <strong>50 Cloud R2 Replays + 10 Pinned (15 FPS)</strong></li>
                    <li>• 50 Local DVR + 10 ⭐ Local Pins (10 Sets)</li>
                    <li>• <strong>All Limited Cups + Top 5/Arch</strong></li>
                    <li>• <strong>⚡ Alt Movesets + Nemesis Sim</strong></li>
                  </ul>
                  <div className="space-y-1 pt-1">
                    <a
                      href="https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10.5px]"
                    >
                      💳 $3 Day 15+ First Season
                    </a>
                    <a
                      href="https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10.5px]"
                    >
                      💳 $6 Full 90d Season Pass
                    </a>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-400/50 space-y-1.5">
                  <div className="font-extrabold text-purple-300">👑 VIP / Coach Pass</div>
                  <div className="text-base font-black text-white">$5 Intro / $10 Season</div>
                  <ul className="text-[10.5px] text-slate-200 space-y-1">
                    <li>• <strong>🎥 30 FPS Smooth DVR (900 kbps CBR)</strong></li>
                    <li>• <strong>150 Cloud Replays (365d) + 25 Pin</strong></li>
                    <li>• 25–200 Local DVR (Slider) + 25 ⭐ Local</li>
                    <li>• <strong>🛡️ Shield HUD + 🧠 AI Coach + Alumni</strong></li>
                  </ul>
                  <div className="space-y-1 pt-1">
                    <a
                      href="https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center py-1.5 rounded-lg bg-purple-500 hover:bg-purple-400 text-white font-black text-[10.5px]"
                    >
                      💳 $5 Day 15+ First Season
                    </a>
                    <a
                      href="https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-200 font-bold text-[10.5px]"
                    >
                      💳 $10 Full 90d Season Pass
                    </a>
                  </div>
                </div>
              </div>

              {/* Activate / Login via Username+Token, Username+Password, or GitHub OAuth */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-sky-300">
                    🔐 Sign In / Activate Membership &amp; DVR Vault:
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['token', 'password', 'github'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setWebAuthTab(tab)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                          webAuthTab === tab
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab === 'token'
                          ? '🔑 Username + Token'
                          : tab === 'password'
                          ? '🔒 Username + Password'
                          : '🐙 GitHub Login'}
                      </button>
                    ))}
                  </div>
                </div>

                {webAuthTab === 'token' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={webScreenName}
                      onChange={(e) => setWebScreenName(e.target.value)}
                      placeholder="Trainer Screen Name (e.g. sportsfan986)"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                    />
                    <input
                      type="text"
                      value={webUnlockKey}
                      onChange={(e) => setWebUnlockKey(e.target.value)}
                      placeholder="Unlock Key (SSPVP-PRO-...)"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono font-bold"
                    />
                    <input
                      type="email"
                      value={webClaimEmail}
                      onChange={(e) => setWebClaimEmail(e.target.value)}
                      placeholder="Or Checkout Email"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                {webAuthTab === 'password' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={webScreenName}
                      onChange={(e) => setWebScreenName(e.target.value)}
                      placeholder="Trainer Screen Name (e.g. sportsfan986)"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                    />
                    <input
                      type="password"
                      value={webPassword}
                      onChange={(e) => setWebPassword(e.target.value)}
                      placeholder="Vault Password"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                {webAuthTab === 'github' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={webScreenName}
                        onChange={(e) => setWebScreenName(e.target.value)}
                        placeholder="Trainer Screen Name (optional if matches GitHub)"
                        className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold flex-1 min-w-[200px]"
                      />
                      <button
                        type="button"
                        onClick={handleStartWebGitHubLogin}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-extrabold text-xs shadow transition"
                      >
                        🐙 1-Click Sign In with GitHub
                      </button>
                    </div>
                    {ghDeviceCodeInfo && (
                      <div className="p-2.5 rounded-xl bg-slate-900 border border-sky-500/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300">
                          1. Copy Code:{' '}
                          <strong className="text-sky-300 font-mono text-sm px-2 py-0.5 bg-slate-950 rounded">
                            {ghDeviceCodeInfo.user_code}
                          </strong>
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={ghDeviceCodeInfo.verification_uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            2. Open GitHub &amp; Authorize ↗
                          </a>
                          <button
                            type="button"
                            onClick={() => pollWebGitHubDeviceNow(ghDeviceCodeInfo.device_code, true)}
                            className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
                          >
                            ✅ 3. I&apos;ve Authorized — Finish Sign-In
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {webAuthTab !== 'github' && (
                      <button
                        type="button"
                        onClick={handleVerifyWebMembership}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg transition"
                      >
                        ✅ Sign In &amp; Activate Membership
                      </button>
                    )}
                    <a
                      href={`https://dvr.silphscopepvp.com/vault${webScreenName.trim() ? `?user=${encodeURIComponent(webScreenName.trim())}` : ''}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold text-xs transition"
                    >
                      🎬 Open Cloud DVR Vault Page
                    </a>
                  </div>
                  <a
                    href="https://buymeacoffee.com/silphscopepvp"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 font-bold text-xs transition"
                  >
                    ☕ Prefer Buy Me a Coffee (PokéCoins)?
                  </a>
                </div>

                {/* Owner DVR Vault Visibility & Set Password Controls */}
                {(webSessionToken || webMembershipTier !== 'free') && (
                  <div className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-300 block">
                        🌐 Public DVR Vault Visibility (/vault?user={webScreenName.trim() || 'you'}):
                      </label>
                      <select
                        value={webVaultVisibility}
                        onChange={(e) =>
                          handleUpdateWebVaultVisibility(
                            e.target.value as
                              | 'public_only'
                              | 'starred_only'
                              | 'starred_and_public'
                              | 'all'
                              | 'none'
                          )
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold"
                      >
                        <option value="public_only">🔒 Private (Only shows ones manually made public)</option>
                        <option value="starred_only">⭐ Starred only</option>
                        <option value="starred_and_public">⭐+🌐 Starred + Private (Starred or manually made public)</option>
                        <option value="all">🌐 All videos shared (Overrides per-video private)</option>
                        <option value="none">🚫 No videos shared without login</option>
                      </select>
                      <div className="text-[10.5px] text-slate-400">
                        Direct <code>/watch/...</code> share links always work for anyone you send them to. Only you can ⭐ Star/Unstar videos.
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-300 block">
                        🔒 Set / Update Password for Username+Password Login:
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          value={webNewPassword}
                          onChange={(e) => setWebNewPassword(e.target.value)}
                          placeholder="New Password (min 6 chars)"
                          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={handleSaveWebPassword}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shrink-0"
                        >
                          💾 Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
