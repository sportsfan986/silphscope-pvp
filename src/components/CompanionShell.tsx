import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Film,
  HelpCircle,
  Home,
  KeyRound,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  User
} from 'lucide-react';
import {
  renderBattleFrontierLogo,
  renderGblModeLogo,
  WEB_APP_THEMES,
  type WebAppThemePalette
} from './AppThemeAndModels';
import type { AppCombatMode } from '../data/gblData';
import type { CoachModelStatusInfo } from '../data/coachModelDefaults';

export type CompanionTabId =
  | 'presets'
  | 'battle_log'
  | 'meta'
  | 'iv_lab'
  | 'math_validator'
  | 'help';

export interface CompanionShellProps {
  activeTab: CompanionTabId;
  setActiveTab: (tab: CompanionTabId) => void;
  appCombatMode: AppCombatMode;
  onToggleCombatMode: () => void;
  activeTheme: WebAppThemePalette;
  appThemeId: string;
  onChangeThemeId: (id: string) => void;
  showThemeWatermark: boolean;
  onToggleWatermark: () => void;
  onGoHome: () => void;
  onOpenDvrVault: () => void;
  // Account & Cloudflare D1 Vault Sync
  webMembershipTier: 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
  webMembershipEmail: string;
  webSessionToken: string;
  cloudSyncTrainerName: string;
  onChangeCloudSyncTrainerName: (name: string) => void;
  vaultSyncPasswordInput: string;
  onChangeVaultSyncPasswordInput: (pw: string) => void;
  vaultSyncHasPassword: boolean;
  isSyncingCloud: boolean;
  lastCloudSyncStatus: string;
  onTriggerManualD1Sync: () => void;
  onSetOrSignInVaultPassword: () => void;
  onOpenMembershipModal: () => void;
  onLogoutCloudVault: () => void;
  // AI Coach OTA Model Status & Search Depth
  coachModelStatus?: CoachModelStatusInfo;
  isSyncingCoachModel?: boolean;
  coachModelSyncNote?: string;
  onSyncCoachModelNow?: () => void;
  coachSearchDepthPref?: 0 | 2 | 3 | 4;
  onChangeCoachSearchDepthPref?: (depth: 0 | 2 | 3 | 4) => void;
  // User ELO & Delta Bundle
  currentUserElo: number | null;
  onChangeCurrentUserElo: (nextElo: string | number | null) => void;
  onCopyDeltaBundle: () => void;
  onOpenImportBundleModal: () => void;
  // Summary telemetry badges in drawer
  presetsCount: number;
  battleLogsCount: number;
  builtPokemonCount: number;
  // Optional auto-open drawer signal
  isDrawerOpen?: boolean;
  onToggleDrawer?: (nextOpen: boolean) => void;
}

const PRIMARY_TABS: Array<{
  id: CompanionTabId;
  icon: string;
  label: string;
  shortLabel: string;
}> = [
  { id: 'presets', icon: '⚔️', label: 'Teams', shortLabel: 'Teams' },
  { id: 'battle_log', icon: '📜', label: 'Battle Log', shortLabel: 'Logs' },
  { id: 'meta', icon: '📊', label: 'Meta', shortLabel: 'Meta' },
  { id: 'iv_lab', icon: '⚖️', label: 'IV Lab', shortLabel: 'IV Lab' },
  { id: 'math_validator', icon: '🧮', label: 'Math Validator', shortLabel: 'Math' }
];

function getTierBadgeMeta(tier: CompanionShellProps['webMembershipTier']): {
  label: string;
  className: string;
} {
  switch (tier) {
    case 'vip':
      return {
        label: 'VIP',
        className: 'bg-amber-500/20 text-amber-300 border-amber-400/50'
      };
    case 'pro':
      return {
        label: 'LEGEND PRO',
        className: 'bg-sky-500/20 text-sky-300 border-sky-400/50'
      };
    case 'supporter':
      return {
        label: 'SUPPORTER',
        className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
      };
    case 'comp':
      return {
        label: 'COMP DVR PASS',
        className: 'bg-purple-500/20 text-purple-300 border-purple-400/50'
      };
    default:
      return {
        label: 'FREE',
        className: 'bg-slate-800 text-slate-300 border-slate-700'
      };
  }
}

export function CompanionShell({
  activeTab,
  setActiveTab,
  appCombatMode,
  onToggleCombatMode,
  activeTheme,
  appThemeId,
  onChangeThemeId,
  showThemeWatermark,
  onToggleWatermark,
  onGoHome,
  onOpenDvrVault,
  webMembershipTier,
  webMembershipEmail,
  webSessionToken,
  cloudSyncTrainerName,
  onChangeCloudSyncTrainerName,
  vaultSyncPasswordInput,
  onChangeVaultSyncPasswordInput,
  vaultSyncHasPassword,
  isSyncingCloud,
  lastCloudSyncStatus,
  onTriggerManualD1Sync,
  onSetOrSignInVaultPassword,
  onOpenMembershipModal,
  onLogoutCloudVault,
  coachModelStatus,
  isSyncingCoachModel = false,
  coachModelSyncNote = '',
  onSyncCoachModelNow,
  coachSearchDepthPref = 0,
  onChangeCoachSearchDepthPref,
  currentUserElo,
  onChangeCurrentUserElo,
  onCopyDeltaBundle,
  onOpenImportBundleModal,
  presetsCount,
  battleLogsCount,
  builtPokemonCount,
  isDrawerOpen,
  onToggleDrawer
}: CompanionShellProps) {
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const drawerOpen = isDrawerOpen !== undefined ? isDrawerOpen : internalDrawerOpen;
  const setDrawerOpen = (next: boolean) => {
    if (onToggleDrawer) onToggleDrawer(next);
    else setInternalDrawerOpen(next);
  };

  const [eloDraft, setEloDraft] = useState<string>(
    currentUserElo !== null ? String(currentUserElo) : ''
  );

  useEffect(() => {
    setEloDraft(currentUserElo !== null ? String(currentUserElo) : '');
  }, [currentUserElo]);

  const cleanTrainer = cloudSyncTrainerName.trim();
  const isSignedIn = Boolean(webSessionToken || webMembershipEmail || cleanTrainer);
  const tierBadge = getTierBadgeMeta(webMembershipTier);

  return (
    <div
      className="sticky top-0 z-50 backdrop-blur-md border-b transition-colors"
      style={{
        backgroundColor: `${activeTheme.cardHex}EE`,
        borderColor: activeTheme.borderHex
      }}
    >
      {/* =====================================================================
          ROW 1: DVR-TEMPLATE BRAND & GLOBAL NAVIGATION STRIP
         ===================================================================== */}
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('battle_log')}
            className="p-2 rounded-xl border bg-slate-950/70 shadow-sm shrink-0 hover:brightness-110 transition cursor-pointer"
            style={{ borderColor: activeTheme.accentHex }}
            title="SilphScope PvP Companion Home (Battle Logs)"
          >
            {appCombatMode === 'show6'
              ? renderBattleFrontierLogo('w-6 h-6')
              : renderGblModeLogo('w-6 h-6')}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                className="font-extrabold text-sm sm:text-base tracking-tight truncate"
                style={{ color: activeTheme.textPrimaryHex }}
              >
                SilphScope Companion
              </h1>
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0"
                style={{
                  color: activeTheme.accentHex,
                  borderColor: `${activeTheme.accentHex}80`,
                  backgroundColor: `${activeTheme.accentHex}1A`
                }}
              >
                v10.32
              </span>
            </div>
            <p
              className="text-[11px] hidden sm:block truncate"
              style={{ color: activeTheme.textSecondaryHex }}
            >
              PC &amp; Mobile Strategy Augment • D1 Synced with Android HUD
            </p>
          </div>
        </div>

        {/* Right Header Links (Mirroring DVR Vault Navigation) */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <button
            type="button"
            onClick={onGoHome}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            title="SilphScope Main Website"
          >
            <Home className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden md:inline">Main Site</span>
          </button>

          <button
            type="button"
            onClick={onOpenDvrVault}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-sky-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            title="Open DVR Cloud Replay Vault"
          >
            <Film className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">DVR Vault</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'help' ? 'battle_log' : 'help')}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'help'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/80 text-slate-200'
            }`}
            title="Companion & Overlay Help Guide"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Help</span>
          </button>

          {/* Account & Sync Drawer Trigger Pill */}
          <button
            type="button"
            onClick={() => setDrawerOpen(!drawerOpen)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              drawerOpen
                ? 'bg-sky-500/20 border-sky-400 text-white'
                : 'bg-slate-900/95 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Open Account, Cloud Sync & Preferences Drawer"
          >
            {isSyncingCloud ? (
              <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            ) : (
              <User className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            <span className="max-w-[110px] truncate">
              {cleanTrainer ? `@${cleanTrainer}` : isSignedIn ? 'Account' : 'Sign In / Sync'}
            </span>
            <span
              className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-black border font-mono ${tierBadge.className}`}
            >
              {tierBadge.label}
            </span>
            {drawerOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: COLLAPSIBLE DVR-STYLE ACCOUNT, SYNC & PREFERENCES DRAWER
         ===================================================================== */}
      {drawerOpen && (
        <div
          className="border-t bg-slate-950/95 backdrop-blur-md px-3 sm:px-5 py-4"
          style={{ borderColor: activeTheme.borderHex }}
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Column 1: Cloudflare D1 Vault & Auth */}
            <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-sky-300">
                    ☁️ Cloudflare D1 Vault Sync &amp; Account
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border font-mono ${tierBadge.className}`}>
                    {tierBadge.label}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {presetsCount} Teams • {battleLogsCount} Logs • {builtPokemonCount} Built
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">
                    Trainer ID / Screen Name
                  </label>
                  <input
                    type="text"
                    value={cloudSyncTrainerName}
                    onChange={(e) => onChangeCloudSyncTrainerName(e.target.value)}
                    placeholder="e.g. trainername"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">
                    Vault Password {vaultSyncHasPassword ? '(Set on Account)' : '(Optional Lock)'}
                  </label>
                  <input
                    type="password"
                    value={vaultSyncPasswordInput}
                    onChange={(e) => onChangeVaultSyncPasswordInput(e.target.value)}
                    placeholder={vaultSyncHasPassword ? 'Enter vault password...' : 'Set or verify vault password...'}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onTriggerManualD1Sync}
                  disabled={isSyncingCloud}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                  <span>{isSyncingCloud ? 'Syncing Vault...' : '🔄 Sync Now'}</span>
                </button>

                <button
                  type="button"
                  onClick={onSetOrSignInVaultPassword}
                  disabled={isSyncingCloud}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-200 text-xs font-bold transition cursor-pointer"
                >
                  {vaultSyncHasPassword && !webSessionToken
                    ? '🔑 Sign In with Password'
                    : '🔐 Set Vault Password'}
                </button>

                <button
                  type="button"
                  onClick={onOpenMembershipModal}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Sign In / Tiers</span>
                </button>

                {isSignedIn && (
                  <button
                    type="button"
                    onClick={onLogoutCloudVault}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer ml-auto"
                    title="Sign out of Web Companion session on this browser"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                )}
              </div>

              {lastCloudSyncStatus && (
                <div className="px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] font-mono text-emerald-300 break-words">
                  {lastCloudSyncStatus}
                </div>
              )}
            </div>

            {/* Column 2: Theme, ELO & Delta Bundle Preferences */}
            <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Companion Display, ELO &amp; Backups</span>
                </span>
                <button
                  type="button"
                  onClick={onToggleWatermark}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                    showThemeWatermark
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-slate-950 border-slate-700 text-slate-400'
                  }`}
                >
                  {showThemeWatermark ? 'Watermark ON' : 'Watermark OFF'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">
                    App Theme Palette
                  </label>
                  <select
                    value={appThemeId}
                    onChange={(e) => onChangeThemeId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    {WEB_APP_THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">
                    GBL Rating (ELO 300–3800)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={300}
                      max={3800}
                      value={eloDraft}
                      onChange={(e) => setEloDraft(e.target.value)}
                      placeholder="Unranked"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeCurrentUserElo(eloDraft)}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold shrink-0 cursor-pointer"
                    >
                      Save
                    </button>
                    {currentUserElo !== null && (
                      <button
                        type="button"
                        onClick={() => onChangeCurrentUserElo(null)}
                        className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold shrink-0 cursor-pointer"
                        title="Reset to Unranked (< R20)"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {coachModelStatus && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-extrabold text-slate-200">
                        🧠 AI Coach &amp; What-If Model
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-black uppercase border ${
                          coachModelStatus.source === 'ota'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {coachModelStatus.source === 'ota' ? 'OTA Live' : 'Bundled'}
                      </span>
                    </div>
                    {onSyncCoachModelNow && (
                      <button
                        type="button"
                        onClick={onSyncCoachModelNow}
                        disabled={isSyncingCoachModel}
                        className="px-2.5 py-1 rounded-lg bg-sky-600/80 hover:bg-sky-500 disabled:opacity-50 text-white text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isSyncingCoachModel ? 'animate-spin' : ''}`} />
                        <span>{isSyncingCoachModel ? 'Syncing...' : 'Sync Model Now'}</span>
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-300 leading-relaxed break-all">
                    ID: {coachModelStatus.model.modelId} • Trained:{' '}
                    {coachModelStatus.model.trainedAt
                      ? `${coachModelStatus.model.trainedAt.slice(0, 16).replace('T', ' ')} UTC`
                      : 'Unknown'}{' '}
                    ({coachModelStatus.model.battlesUsed} battles / {coachModelStatus.model.samplesUsed} states) • Synced:{' '}
                    {coachModelStatus.lastSyncedAtMs > 0
                      ? new Date(coachModelStatus.lastSyncedAtMs).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'Not synced yet'}
                  </div>
                  {coachModelSyncNote && (
                    <div className="text-[10px] text-sky-300 font-semibold">
                      {coachModelSyncNote}
                    </div>
                  )}
                  {onChangeCoachSearchDepthPref && (() => {
                    const tNorm = String(webMembershipTier || 'free').toLowerCase();
                    const maxAllowed = tNorm === 'vip' ? 4 : tNorm === 'pro' || tNorm === 'comp' ? 3 : 2;
                    const requested = Number(coachSearchDepthPref || 0);
                    const effDepth = requested === 2 || requested === 3 || requested === 4
                      ? Math.max(2, Math.min(maxAllowed, requested))
                      : maxAllowed;
                    const depthOpts: Array<{ depth: 2 | 3 | 4; label: string; reqTier: number }> = [
                      { depth: 2, label: 'D2 Std', reqTier: 2 },
                      { depth: 3, label: 'D3 Deep 🏆', reqTier: 3 },
                      { depth: 4, label: 'D4 Ultra 👑', reqTier: 4 }
                    ];
                    return (
                      <div className="pt-1.5 mt-1 border-t border-slate-800/70 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-300">
                            Analysis Depth: D{effDepth}
                          </span>
                          <div className="flex items-center gap-1">
                            {depthOpts.map((opt) => {
                              const locked = opt.reqTier > maxAllowed;
                              const active = effDepth === opt.depth;
                              return (
                                <button
                                  key={opt.depth}
                                  type="button"
                                  onClick={() => {
                                    if (locked) {
                                      onOpenMembershipModal();
                                    } else {
                                      onChangeCoachSearchDepthPref(opt.depth);
                                    }
                                  }}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                                    active
                                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                      : locked
                                      ? 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-50'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                  }`}
                                  title={
                                    locked
                                      ? opt.depth === 4
                                        ? 'Requires VIP / Coach tier'
                                        : 'Requires Legend Pro or VIP tier'
                                      : `Use Depth ${opt.depth} Coach Lookahead`
                                  }
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onCopyDeltaBundle}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-sky-300 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Delta Bundle</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImportBundleModal}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Delta Bundle</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ROW 3: WORKSPACE CONTROL STRIP (5 PRIMARY TABS + CLICKABLE MODE BUTTON)
         ===================================================================== */}
      <div
        className="border-t bg-slate-950/60"
        style={{ borderColor: `${activeTheme.borderHex}99` }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
          {/* Scrollable 5-Tab Bar */}
          <nav
            aria-label="Workspace Sections"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 py-0.5"
          >
            {PRIMARY_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition cursor-pointer ${
                    isActive
                      ? 'bg-sky-500/20 text-white border-sky-400/70 shadow-sm'
                      : 'bg-slate-900/70 hover:bg-slate-800/90 text-slate-300 hover:text-white border-slate-800/90'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Clickable Global Combat Mode Switch (Standard GBL <-> Show 6 BF) */}
          <button
            type="button"
            onClick={onToggleCombatMode}
            title="Click to switch between Standard GBL (Blind 3) and Show 6 (Battle Frontier)"
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer shadow-sm ${
              appCombatMode === 'show6'
                ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/70 text-amber-200'
                : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-400/60 text-sky-200'
            }`}
          >
            {appCombatMode === 'show6'
              ? renderBattleFrontierLogo('w-4 h-4 shrink-0')
              : renderGblModeLogo('w-4 h-4 shrink-0')}
            <span className="hidden sm:inline">
              {appCombatMode === 'show6' ? 'Show 6 (BF)' : 'GBL (Blind 3)'}
            </span>
            <span className="sm:hidden">
              {appCombatMode === 'show6' ? 'Show 6' : 'GBL'}
            </span>
            <ArrowLeftRight className="w-3 h-3 opacity-80 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
