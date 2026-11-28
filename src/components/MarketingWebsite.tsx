import React, { useState, useEffect } from 'react';
import { VersionRoadmapInfographic } from './VersionRoadmapInfographic';
import {
  type WebAppThemePalette,
  renderThemeWatermarkSvg
} from './AppThemeAndModels';

function hexToRgbTriplet(hex: string, fallback: string = '5, 8, 16'): string {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

import type { CompanionTabId } from './CompanionShell';

export type MarketingSubpage = 'vault' | 'home' | 'guide' | 'compare';

export interface MarketingWebsiteProps {
  activeSubpage: MarketingSubpage;
  onSelectSubpage: (page: MarketingSubpage) => void;
  onLaunchWebApp: (initialTab?: CompanionTabId) => void;
  onOpenMembershipModal: () => void;
  webScreenName: string;
  onChangeWebScreenName: (name: string) => void;
  webMembershipTier: 'free' | 'comp' | 'supporter' | 'pro' | 'vip';
  activeTheme: WebAppThemePalette;
  showThemeWatermark: boolean;
  onApplySyncedTheme?: (themeId: string, showWatermark?: boolean) => void;
  onVaultLogout?: () => void;
  onVaultSessionRestored?: (screenName: string, sessionToken: string) => void;
}

export interface DvrReplayItem {
  shareId: string;
  battleId?: string;
  screenName?: string;
  league: string;
  result: 'WIN' | 'LOSS' | string;
  matchupSummary: string;
  showcaseTitle?: string;
  durationSec: number;
  videoBytes: number;
  totalBytes?: number;
  isPinned?: boolean;
  isPublic?: boolean;
  hideNames?: boolean;
  featuredShareId?: string;
  manuallyFlagged?: boolean;
  userTierBadge?: string;
  userIssueNote?: string;
  diagnosticReason?: string;
  highlightSec?: number;
  videoStreamUrl?: string;
  traceStreamUrl?: string;
  shareUrl?: string;
  createdAt?: string;
  uploadedAt?: string;
}

type DvrCpTier = 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER';

function stripDvrLeagueCpSuffix(raw?: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$/i, '')
    .trim();
  const u = s.toUpperCase();
  if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
  if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
  if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
  return s.replace(/\bBattle\s+Frontier\b/gi, 'BF');
}

function resolveDvrCpTier(rawLeague?: string): 'GREAT' | 'ULTRA' | 'MASTER' {
  const upper = String(rawLeague || '').trim().toUpperCase();
  if (!upper) return 'GREAT';
  if (upper.includes('(10000)') || upper.includes('MASTER') || upper === 'BATTLE FRONTIER (MASTER)' || upper === 'BF (MASTER)') {
    return 'MASTER';
  }
  if (upper.includes('(2500)') || upper.includes('ULTRA') || upper.includes('CAULDRON')) {
    return 'ULTRA';
  }
  return 'GREAT';
}

function formatDvrCupLabel(leagueKey: string, cpTier: DvrCpTier): string {
  const clean = stripDvrLeagueCpSuffix(leagueKey);
  const u = clean.toUpperCase();
  if (cpTier !== 'ALL' && (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE')) {
    return 'Open / Standard';
  }
  if (cpTier !== 'ALL' && u.startsWith('MEGA ')) {
    return clean;
  }
  if (cpTier !== 'ALL' && u.includes('MEGA')) {
    return `Mega (${clean})`;
  }
  return clean;
}

function sortDvrCupsWithinTier(cups: string[]): string[] {
  const rank = (lg: string) => {
    const u = lg.trim().toUpperCase();
    if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') return 0;
    if (u.includes('MEGA')) return 1;
    return 2;
  };
  return Array.from(new Set(cups)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function formatDvrLocalDateTime(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

function ensureDefaultWatchUrl(rawUrl: string): string {
  const base = String(rawUrl || '').trim();
  if (!base) return base;
  try {
    const u = new URL(base, 'https://dvr.silphscopepvp.com');
    if (!u.searchParams.has('lg')) u.searchParams.set('lg', 'between_lead');
    if (!u.searchParams.has('ec')) u.searchParams.set('ec', '0');
    return u.toString();
  } catch {
    if (base.includes('lg=')) return base;
    return base + (base.includes('?') ? '&' : '?') + 'lg=between_lead&ec=0';
  }
}

const CANONICAL_FEATURED_REPLAYS: DvrReplayItem[] = [
  {
    shareId: 'f_v840_ml_progression',
    battleId: 'log-1795563758937-869',
    screenName: 'Featured',
    league: 'Master League',
    result: 'WIN',
    matchupSummary: 'Keldeo (Resolute), Xerneas, Metagross vs Kyogre, Kyurem (White), Zacian (Crowned Sword)',
    durationSec: 173,
    videoBytes: 15840000,
    isPinned: true,
    isPublic: true,
    userTierBadge: '🌟 Official Showcase • Pre-Battle Fade & 3-Tier Skill Progression',
    highlightSec: 3,
    videoStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v840_ml_progression/video.mp4',
    traceStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v840_ml_progression/trace.jsonl',
    shareUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_progression?lg=between_lead&ec=0'
  },
  {
    shareId: 'f_v840_ml_whatif',
    battleId: 'log-1795563941725-782',
    screenName: 'Featured',
    league: 'Master League',
    result: 'LOSS',
    matchupSummary: 'Keldeo (Resolute), Xerneas, Metagross vs Shadow Mewtwo, Ho-Oh, Garchomp',
    durationSec: 141,
    videoBytes: 13200000,
    isPinned: true,
    isPublic: true,
    userTierBadge: '🌟 Official Showcase • Daily Deep Dive & Gold What-If Curve',
    highlightSec: 35,
    videoStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v840_ml_whatif/video.mp4',
    traceStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v840_ml_whatif/trace.jsonl',
    shareUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_whatif?lg=between_lead&ec=0'
  },
  {
    shareId: 'f_v832_ul_overfarm',
    battleId: 'log-1795550522356-389',
    screenName: 'Featured',
    league: 'Ultra League',
    result: 'WIN',
    matchupSummary: 'Melmetal, Mimikyu, Moltres (Galarian) vs Tinkaton, Skeledirge, Shadow Giratina (Altered)',
    durationSec: 171,
    videoBytes: 16100000,
    isPinned: true,
    isPublic: true,
    userTierBadge: '🌟 Official Showcase • Timing Grade A (83%) & Disguise Overfarm',
    highlightSec: 29,
    videoStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v832_ul_overfarm/video.mp4',
    traceStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_v832_ul_overfarm/trace.jsonl',
    shareUrl: 'https://dvr.silphscopepvp.com/watch/f_v832_ul_overfarm?lg=between_lead&ec=0'
  },
  {
    shareId: 'f_gl_debuff',
    battleId: 'log-1794105418391-578',
    screenName: 'Featured',
    league: 'Great League',
    result: 'WIN',
    matchupSummary: 'Kanto Ninetales, Fearow, Shadow Pidgeot vs Milotic, Corviknight, Shadow Drifblim',
    durationSec: 204,
    videoBytes: 18613976,
    isPinned: true,
    isPublic: true,
    userTierBadge: '🌟 Official Showcase • Live [-4..+4] Debuff & Shield Math',
    highlightSec: 122,
    videoStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_gl_debuff/video.mp4',
    traceStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_gl_debuff/trace.jsonl',
    shareUrl: 'https://dvr.silphscopepvp.com/watch/f_gl_debuff?lg=between_lead&ec=0'
  },
  {
    shareId: 'f_ml_closer',
    battleId: 'log-1794105062689-388',
    screenName: 'Featured',
    league: 'Mega Master League',
    result: 'WIN',
    matchupSummary: 'Dialga (Origin), Lugia, Kyogre (Primal) vs Zekrom, Kyogre (Primal), Dialga (Origin)',
    durationSec: 191,
    videoBytes: 12655475,
    isPinned: true,
    isPublic: true,
    userTierBadge: '🌟 Official Showcase • Shiny Dialga & Closer Swap',
    highlightSec: 18,
    videoStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_ml_closer/video.mp4',
    traceStreamUrl: 'https://dvr.silphscopepvp.com/v1/replays/stream/f_ml_closer/trace.jsonl',
    shareUrl: 'https://dvr.silphscopepvp.com/watch/f_ml_closer?lg=between_lead&ec=0'
  }
];

interface HeroShowcaseSlide {
  id: string;
  label: string;
  shortLabel: string;
  league: string;
  videoPath: string;
  gifPath: string;
  posterPath: string;
  watchUrl: string;
  highlightUrl: string;
  caption: string;
  callouts: string[];
}

const HERO_SLIDES: HeroShowcaseSlide[] = [
  {
    id: 'ml_whatif',
    label: '🎯 Daily Deep Dive Loss Review & Gold What-If -> 100%',
    shortLabel: '🎯 What-If Review (ML)',
    league: 'MASTER LEAGUE',
    videoPath: 'screenshots/featured_v840_ml_whatif.mp4',
    gifPath: 'screenshots/featured_v840_ml_whatif.gif',
    posterPath: 'screenshots/featured_v840_ml_whatif_poster.png',
    watchUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_whatif?lg=between_lead&ec=0',
    highlightUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_whatif?t=35&lg=between_lead&ec=0',
    caption:
      'Your first meaningful battle each day auto-unlocks free post-match deep coaching: inspect 3-Line Win-Prob Curves, Timing Grade (B • 75%), and click the Gold What-If line at 0:35 to see how Moonblast flipped the game to 100% odds.',
    callouts: [
      '3-Line Win-Prob Curve: Fog-of-War EV vs Hindsight vs Blind Lead',
      'Gold What-If Counterfactuals: Re-simulate throwing Moonblast (50E) at 0:35 (+19% EV)',
      'Auto Daily Deep Dive: Free accounts unlock 1st meaningful battle (>=12% swing or >=2T leaked) daily'
    ]
  },
  {
    id: 'prebattle_fade',
    label: '🧭 Pre-Battle Common Leads Auto-Fade Before "3... 2... 1..."',
    shortLabel: '🧭 Common Leads Fade',
    league: 'MASTER LEAGUE',
    videoPath: 'screenshots/prebattle_common_leads_fade.mp4',
    gifPath: 'screenshots/prebattle_common_leads_fade.gif',
    posterPath: 'screenshots/prebattle_common_leads_fade_poster.png',
    watchUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_progression?lg=between_lead&ec=0',
    highlightUrl: 'https://dvr.silphscopepvp.com/watch/f_v840_ml_progression?t=3&lg=between_lead&ec=0',
    caption:
      'While waiting in the GBL lobby, review lead plans against your ELO’s common openers (with S_ Shadow tags and recency-weighted Strategy Playbook cues) — then watch it fade away cleanly right as the match starts.',
    callouts: [
      'Zero Combat Clutter: Fades smoothly out before 3... 2... 1... GO!',
      'Free Study Tier: 5/day Reference Leads; $2 Supporter unlocks WIN/BAD & 0S/1S opening plans',
      'Shadow Notation: Uses clean S_ prefix (S_Mewtwo) plus your synced Custom Coach Notes'
    ]
  },
  {
    id: 'ul_overfarm',
    label: '⏱️ Fast-Move Timing Grade A (83%) & Disguise Overfarm (UL)',
    shortLabel: '⏱️ Timing A (UL)',
    league: 'ULTRA LEAGUE',
    videoPath: 'screenshots/featured_v832_ul_win.mp4',
    gifPath: 'screenshots/featured_v832_ul_win.gif',
    posterPath: 'screenshots/featured_v832_ul_win_poster.png',
    watchUrl: 'https://dvr.silphscopepvp.com/watch/f_v832_ul_overfarm?lg=between_lead&ec=0',
    highlightUrl: 'https://dvr.silphscopepvp.com/watch/f_v832_ul_overfarm?t=29&lg=between_lead&ec=0',
    caption:
      'Study Melmetal, Mimikyu & Galarian Moltres vs Tinkaton, Skeledirge & S_Giratina: grades throw cadence (Grade A • 83% optimal, -1T leaked) alongside Two-Column Key Turning Points in Browser Replay Theater.',
    callouts: [
      'S–D Fast-Move Timing Grades: Pinpoints every avoidable turn leaked across the game',
      'Disguise & Pivot Review: Inspects @29s pivot timing against Skeledirge (+35% EV)',
      'Shareable 5-Battle Set Reels: Stitch mistakes & clutch turns with VIP /watch/set links'
    ]
  },
  {
    id: 'shiny_dialga',
    label: '✨ Shiny Origin Dialga • Roar of Time Trace (Mega ML)',
    shortLabel: '✨ Shiny Dialga (ML)',
    league: 'MEGA MASTER LEAGUE',
    videoPath: 'screenshots/featured_hero_shiny_dialga.mp4',
    gifPath: 'screenshots/featured_hero_shiny_dialga.gif',
    posterPath: 'screenshots/featured_hero_shiny_dialga_poster.png',
    watchUrl: 'https://dvr.silphscopepvp.com/watch/f_ml_closer?lg=between_lead&ec=0',
    highlightUrl: 'https://dvr.silphscopepvp.com/watch/f_ml_closer?t=18&lg=between_lead&ec=0',
    caption:
      'Post-match Browser Replay Theater over Mega Master League footage: scrub to 0:18 to verify Roar of Time (65E) KO thresholds on Zekrom, turn-clock windows, and backline likelihoods.',
    callouts: [
      'Frame-Synced Replay Trace: Keep Stealth/Off HUD live and scrub every detail post-match',
      'Turn-Clock Audit: Inspects 1-Fast throw windows & opponent Fusion Bolt pacing afterward',
      'Clean Stealth Recording: Record 100% unassisted battles and review every turn offline'
    ]
  }
];

export const MarketingWebsite: React.FC<MarketingWebsiteProps> = ({
  activeSubpage,
  onSelectSubpage,
  onLaunchWebApp,
  onOpenMembershipModal,
  webScreenName,
  onChangeWebScreenName,
  webMembershipTier,
  activeTheme,
  showThemeWatermark,
  onApplySyncedTheme,
  onVaultLogout,
  onVaultSessionRestored
}) => {
  const [selectedHeroIdx, setSelectedHeroIdx] = useState<number>(0);
  const [heroShowStaticPoster, setHeroShowStaticPoster] = useState<boolean>(false);
  const activeHero = HERO_SLIDES[selectedHeroIdx] || HERO_SLIDES[0];

  // PWA (Progressive Web App) Install Hook & Detection (Branded as SilphScope DVR)
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);
  const [isIos] = useState<boolean>(() => {
    try {
      return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    } catch {
      return false;
    }
  });
  const [isStandalone] = useState<boolean>(() => {
    try {
      return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      try {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstallPrompt(null);
        }
      } catch {
        setShowInstallModal(true);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  // Cross-subdomain cookie helpers (.silphscopepvp.com) so silphscopepvp.com & dvr.silphscopepvp.com share cached login
  const readSharedVaultCookie = (name: string): string => {
    try {
      const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return match && match[1] ? decodeURIComponent(match[1]).trim() : '';
    } catch {
      return '';
    }
  };

  const writeSharedVaultCookies = (user: string, session: string) => {
    try {
      const isSilphDomain = window.location.hostname.endsWith('silphscopepvp.com');
      const domainAttr = isSilphDomain ? '; domain=.silphscopepvp.com' : '';
      const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
      if (user && user.toLowerCase() !== 'featured') {
        document.cookie = `sspvp_vault_user=${encodeURIComponent(user)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}${secureAttr}`;
      }
      if (session) {
        document.cookie = `sspvp_vault_session=${encodeURIComponent(session)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}${secureAttr}`;
      }
    } catch {}
  };

  const clearSharedVaultCookies = () => {
    try {
      const isSilphDomain = window.location.hostname.endsWith('silphscopepvp.com');
      const domainAttr = isSilphDomain ? '; domain=.silphscopepvp.com' : '';
      const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
      ['sspvp_vault_user', 'sspvp_vault_session', 'sspvp_theme', 'sspvp_watermark'].forEach((ck) => {
        document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${domainAttr}${secureAttr}`;
        document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
      });
    } catch {}
  };

  const extractScreenNameFromSessionToken = (token: string): string => {
    try {
      if (!token) return '';
      const parts = token.trim().split('.');
      if ((parts.length === 4 || parts.length === 5) && parts[0]) {
        const expiresMs = Number(parts[2]) || 0;
        if (expiresMs > Date.now() && parts[0].toLowerCase() !== 'featured' && parts[0].toLowerCase() !== 'anonymous') {
          return parts[0];
        }
      }
    } catch {}
    return '';
  };

  // DVR Replay Vault State (Defaults to Logged-In User)
  const [vaultUser, setVaultUser] = useState<string>(() => {
    try {
      const urlUser = new URLSearchParams(window.location.search).get('user');
      if (urlUser && urlUser.trim()) return urlUser.trim();
      const storedVaultUser = (localStorage.getItem('sspvp_vault_user') || '').trim();
      if (storedVaultUser && storedVaultUser.toLowerCase() !== 'featured') {
        return storedVaultUser;
      }
      const storedWebUser = (localStorage.getItem('gbl_web_screen_name_v700') || '').trim();
      if (storedWebUser && storedWebUser.toLowerCase() !== 'featured') {
        return storedWebUser;
      }
      const cookieUser = readSharedVaultCookie('sspvp_vault_user');
      if (cookieUser && cookieUser.toLowerCase() !== 'featured') {
        localStorage.setItem('sspvp_vault_user', cookieUser);
        localStorage.setItem('gbl_web_screen_name_v700', cookieUser);
        return cookieUser;
      }
      const cachedSession = (localStorage.getItem('sspvp_vault_session') || readSharedVaultCookie('sspvp_vault_session')).trim();
      const tokenUser = extractScreenNameFromSessionToken(cachedSession);
      if (tokenUser) {
        localStorage.setItem('sspvp_vault_user', tokenUser);
        localStorage.setItem('gbl_web_screen_name_v700', tokenUser);
        if (cachedSession) localStorage.setItem('sspvp_vault_session', cachedSession);
        return tokenUser;
      }
      if (webScreenName && webScreenName.trim() && webScreenName.toLowerCase() !== 'featured') {
        return webScreenName.trim();
      }
      return 'Featured';
    } catch {
      return 'Featured';
    }
  });
  const [vaultInputUser, setVaultInputUser] = useState<string>(vaultUser);
  const [isVaultOwner, setIsVaultOwner] = useState<boolean>(() => {
    try {
      const sess = localStorage.getItem('sspvp_vault_session') || readSharedVaultCookie('sspvp_vault_session');
      if (sess && !localStorage.getItem('sspvp_vault_session')) {
        localStorage.setItem('sspvp_vault_session', sess);
      }
      return Boolean(sess);
    } catch {
      return false;
    }
  });
  const [vaultFilter, setVaultFilter] = useState<'all' | 'starred' | 'public' | 'private'>('all');
  const [vaultCpTier, setVaultCpTier] = useState<DvrCpTier>('ALL');
  const [vaultCupFilter, setVaultCupFilter] = useState<string>('ALL');
  const [vaultReplays, setVaultReplays] = useState<DvrReplayItem[]>(CANONICAL_FEATURED_REPLAYS);
  const [loadingVault, setLoadingVault] = useState<boolean>(false);
  const [vaultStats, setVaultStats] = useState<{ total: number; starred: number; public: number; private: number }>({
    total: 3,
    starred: 3,
    public: 3,
    private: 0
  });
  const [vaultVisibility, setVaultVisibility] = useState<string>('public_only');
  const [vaultUsageInfo, setVaultUsageInfo] = useState<{
    usedMb: number;
    maxStorageMb: number;
    rollingCount: number;
    maxRollingBattles: number;
    pinnedCount: number;
    maxPinnedBattles: number;
  } | null>(null);
  const [vaultActionBusyId, setVaultActionBusyId] = useState<string>('');
  const [selectedWatchReplay, setSelectedWatchReplay] = useState<DvrReplayItem | null>(null);
  const [selectedWatchSeekSec, setSelectedWatchSeekSec] = useState<number>(0);
  const [ownerLoginOpen, setOwnerLoginOpen] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<'token' | 'password'>('password');
  const [authKey, setAuthKey] = useState<string>(() => {
    try { return localStorage.getItem('gbl_web_unlock_key_v700') || ''; } catch { return ''; }
  });
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authEmail, setAuthEmail] = useState<string>(() => {
    try { return localStorage.getItem('gbl_web_claim_email_v700') || ''; } catch { return ''; }
  });
  const [authClaimCode, setAuthClaimCode] = useState<string>('');
  const [authInfoMsg, setAuthInfoMsg] = useState<string>('');
  const [claimCodeSending, setClaimCodeSending] = useState<boolean>(false);
  const [authErrorMsg, setAuthErrorMsg] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const fetchVaultReplays = async (userToFetch: string, forceFull = false) => {
    const user = (userToFetch || 'Featured').trim();
    const isFeat = user.toLowerCase() === 'featured' || user.toLowerCase() === '_featured';
    const sessionToken = localStorage.getItem('sspvp_vault_session') || readSharedVaultCookie('sspvp_vault_session') || '';
    const unlockKey = localStorage.getItem('gbl_web_unlock_key_v700') || '';
    const claimEmail = localStorage.getItem('gbl_web_claim_email_v700') || '';

    const cacheKey = `sspvp_dvr_vault_cache_v2_${user.toLowerCase()}`;
    let cachedPayload: any = null;
    if (!isFeat) {
      try {
        const rawCached = localStorage.getItem(cacheKey);
        if (rawCached) {
          cachedPayload = JSON.parse(rawCached);
        }
      } catch {}
    }

    if (cachedPayload && Array.isArray(cachedPayload.items)) {
      const cachedOwner = Boolean(cachedPayload.isOwner);
      setIsVaultOwner(cachedOwner);
      setVaultReplays(cachedPayload.items);
      const cStarred = cachedPayload.totalStarredCount ?? cachedPayload.items.filter((i: any) => i.isPinned).length;
      const cPublic = cachedPayload.totalPublicCount ?? cachedPayload.items.filter((i: any) => i.isPublic).length;
      const cPrivate = cachedPayload.items.filter((i: any) => !i.isPublic).length;
      setVaultStats({
        total: cachedPayload.items.length,
        starred: cStarred,
        public: cPublic,
        private: cPrivate
      });
      if (cachedPayload.settings?.publicVisibility || cachedPayload.visibility) {
        setVaultVisibility(String(cachedPayload.settings?.publicVisibility || cachedPayload.visibility || 'public_only'));
      }
      if (cachedOwner && cachedPayload.usage) {
        setVaultUsageInfo({
          usedMb: Number(cachedPayload.usage.usedMb ?? 0),
          maxStorageMb: Number(cachedPayload.limits?.maxStorageMb ?? 2048),
          rollingCount: Number(cachedPayload.usage.rollingCount ?? 0),
          maxRollingBattles: Number(cachedPayload.limits?.maxRollingBattles ?? 50),
          pinnedCount: Number(cachedPayload.usage.pinnedCount ?? 0),
          maxPinnedBattles: Number(cachedPayload.limits?.maxPinnedBattles ?? 10)
        });
      }
    } else {
      setLoadingVault(true);
    }

    try {
      const wantOwnerNow = Boolean(sessionToken || unlockKey);
      const canUseDelta =
        !forceFull &&
        !isFeat &&
        cachedPayload &&
        Array.isArray(cachedPayload.items) &&
        Number(cachedPayload.updatedAtMs) > 0 &&
        Boolean(cachedPayload.isOwner) === wantOwnerNow;
      const qs = canUseDelta
        ? `user=${encodeURIComponent(user)}&since=${encodeURIComponent(String(cachedPayload.updatedAtMs))}&delta=1`
        : `user=${encodeURIComponent(user)}`;

      const res = await fetch(`https://dvr.silphscopepvp.com/v1/replays/list?${qs}`, {
        headers: {
          'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
          'X-Trainer-Screen-Name': user,
          'X-Vault-Session': sessionToken,
          'X-SilphScope-Unlock-Key': unlockKey,
          'X-Claim-Email': claimEmail
        }
      });
      const data = await res.json();
      if (data && data.ok) {
        const ownerState = Boolean(data.isOwner);
        let mergedItems: DvrReplayItem[] = Array.isArray(data.items) ? data.items : [];
        if (data.unchanged && cachedPayload && Array.isArray(cachedPayload.items)) {
          mergedItems = cachedPayload.items;
        } else if (data.delta && cachedPayload && Array.isArray(cachedPayload.items)) {
          const delShareSet = new Set<string>(Array.isArray(data.deletedShareIds) ? data.deletedShareIds : []);
          const delBattleSet = new Set<string>(Array.isArray(data.deletedBattleIds) ? data.deletedBattleIds : []);
          const activeShareSet = Array.isArray(data.activeShareIds) ? new Set<string>(data.activeShareIds) : null;
          const byShare = new Map<string, DvrReplayItem>();
          for (const prev of cachedPayload.items) {
            if (!prev?.shareId) continue;
            if (delShareSet.has(prev.shareId) || (prev.battleId && delBattleSet.has(prev.battleId))) continue;
            if (activeShareSet && !activeShareSet.has(prev.shareId)) continue;
            byShare.set(prev.shareId, prev);
          }
          for (const up of Array.isArray(data.upsertedItems) ? data.upsertedItems : []) {
            if (up?.shareId) byShare.set(up.shareId, up);
          }
          mergedItems = Array.from(byShare.values()).sort(
            (a: any, b: any) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime()
          );
        }

        setIsVaultOwner(ownerState);
        setVaultReplays(mergedItems.length > 0 ? mergedItems : []);
        const totalStarred = data.totalStarredCount ?? mergedItems.filter((i: any) => i.isPinned).length;
        const totalPublic = data.totalPublicCount ?? mergedItems.filter((i: any) => i.isPublic).length;
        const totalPrivate = mergedItems.filter((i: any) => !i.isPublic).length;
        setVaultStats({
          total: mergedItems.length,
          starred: totalStarred,
          public: totalPublic,
          private: totalPrivate
        });
        if (data.settings?.publicVisibility || data.visibility) {
          setVaultVisibility(String(data.settings?.publicVisibility || data.visibility || 'public_only'));
        }
        if (ownerState && data.usage) {
          setVaultUsageInfo({
            usedMb: Number(data.usage.usedMb ?? 0),
            maxStorageMb: Number(data.limits?.maxStorageMb ?? 2048),
            rollingCount: Number(data.usage.rollingCount ?? 0),
            maxRollingBattles: Number(data.limits?.maxRollingBattles ?? 50),
            pinnedCount: Number(data.usage.pinnedCount ?? 0),
            maxPinnedBattles: Number(data.limits?.maxPinnedBattles ?? 10)
          });
        } else {
          setVaultUsageInfo(null);
        }
        const activeSess = data.sessionToken || sessionToken;
        if (data.sessionToken) {
          localStorage.setItem('sspvp_vault_session', data.sessionToken);
        }
        if (ownerState && data.screenName) {
          localStorage.setItem('sspvp_vault_user', data.screenName);
          localStorage.setItem('gbl_web_screen_name_v700', data.screenName);
          writeSharedVaultCookies(data.screenName, activeSess);
          if (activeSess) onVaultSessionRestored?.(data.screenName, activeSess);
          if (data.userThemeId) {
            const wmFlag = data.showThemeWatermark !== false;
            onApplySyncedTheme?.(String(data.userThemeId), wmFlag);
            try {
              const isSilphDomain = window.location.hostname.endsWith('silphscopepvp.com');
              const dom = isSilphDomain ? '; domain=.silphscopepvp.com' : '';
              const sec = window.location.protocol === 'https:' ? '; Secure' : '';
              document.cookie = `sspvp_theme=${encodeURIComponent(String(data.userThemeId))}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
              document.cookie = `sspvp_watermark=${wmFlag ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax${dom}${sec}`;
            } catch {}
          }
        }
        if (!isFeat) {
          try {
            localStorage.setItem(
              cacheKey,
              JSON.stringify({
                ...data,
                items: mergedItems,
                unchanged: false,
                delta: false
              })
            );
          } catch {}
        }
      } else {
        setVaultUsageInfo(null);
        if (user.toLowerCase() === 'featured') {
          setVaultReplays(CANONICAL_FEATURED_REPLAYS);
        } else if (!cachedPayload) {
          setVaultReplays([]);
        }
      }
    } catch {
      if (user.toLowerCase() === 'featured') {
        setVaultReplays(CANONICAL_FEATURED_REPLAYS);
      }
    } finally {
      setLoadingVault(false);
    }
  };

  const recalcVaultStatsFromItems = (items: DvrReplayItem[]) => {
    setVaultStats({
      total: items.length,
      starred: items.filter((i) => Boolean(i.isPinned)).length,
      public: items.filter((i) => Boolean(i.isPublic)).length,
      private: items.filter((i) => !i.isPublic).length
    });
  };

  const buildVaultAuthPayload = () => {
    const sessionToken = localStorage.getItem('sspvp_vault_session') || readSharedVaultCookie('sspvp_vault_session') || '';
    const unlockKey = localStorage.getItem('gbl_web_unlock_key_v700') || '';
    const claimEmail = localStorage.getItem('gbl_web_claim_email_v700') || '';
    const activeOwner = (vaultUser || localStorage.getItem('sspvp_vault_user') || '').trim();
    return {
      activeOwner,
      sessionToken,
      unlockKey,
      claimEmail,
      headers: {
        'Content-Type': 'application/json',
        'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
        'X-Trainer-Screen-Name': activeOwner,
        'X-Vault-Session': sessionToken,
        'X-SilphScope-Unlock-Key': unlockKey,
        'X-Claim-Email': claimEmail
      }
    };
  };

  const handleUpdateVaultVisibility = async (nextVis: string) => {
    const prevVis = vaultVisibility;
    setVaultVisibility(nextVis);
    const auth = buildVaultAuthPayload();
    try {
      const res = await fetch('https://dvr.silphscopepvp.com/v1/replays/settings', {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          publicVisibility: nextVis,
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey,
          claimEmail: auth.claimEmail
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setVaultVisibility(prevVis);
        alert(data?.error || 'Could not update vault visibility.');
        return;
      }
      setCopiedMsg('Vault privacy setting updated!');
      setTimeout(() => setCopiedMsg(''), 2400);
    } catch (e: any) {
      setVaultVisibility(prevVis);
      alert('Error updating visibility: ' + (e?.message || 'offline'));
    }
  };

  const handleToggleStarReplay = async (item: DvrReplayItem) => {
    const nextPinned = !Boolean(item.isPinned);
    const auth = buildVaultAuthPayload();
    setVaultActionBusyId(item.shareId);
    // Optimistic update
    const updated = vaultReplays.map((r) => (r.shareId === item.shareId ? { ...r, isPinned: nextPinned } : r));
    setVaultReplays(updated);
    recalcVaultStatsFromItems(updated);
    try {
      const res = await fetch('https://dvr.silphscopepvp.com/v1/replays/pin', {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          battleId: item.battleId || '',
          shareId: item.shareId,
          isPinned: nextPinned,
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey,
          claimEmail: auth.claimEmail
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        fetchVaultReplays(vaultUser);
        alert(data?.error || 'Failed to star/unstar replay.');
        return;
      }
      setCopiedMsg(nextPinned ? '⭐ Starred replay (kept 365 days)!' : 'Removed star from replay');
      setTimeout(() => setCopiedMsg(''), 2200);
    } catch (e: any) {
      fetchVaultReplays(vaultUser);
      alert('Error updating star: ' + (e?.message || 'offline'));
    } finally {
      setVaultActionBusyId('');
    }
  };

  const handleTogglePublicReplay = async (item: DvrReplayItem) => {
    const nextPublic = !Boolean(item.isPublic);
    const auth = buildVaultAuthPayload();
    setVaultActionBusyId(item.shareId);
    const updated = vaultReplays.map((r) => (r.shareId === item.shareId ? { ...r, isPublic: nextPublic } : r));
    setVaultReplays(updated);
    recalcVaultStatsFromItems(updated);
    try {
      const res = await fetch('https://dvr.silphscopepvp.com/v1/replays/pin', {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          battleId: item.battleId || '',
          shareId: item.shareId,
          isPublic: nextPublic,
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey,
          claimEmail: auth.claimEmail
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        fetchVaultReplays(vaultUser);
        alert(data?.error || 'Failed to change public/private status.');
        return;
      }
      setCopiedMsg(nextPublic ? '🌐 Replay marked Public!' : '🔒 Replay marked Private!');
      setTimeout(() => setCopiedMsg(''), 2200);
    } catch (e: any) {
      fetchVaultReplays(vaultUser);
      alert('Error updating privacy: ' + (e?.message || 'offline'));
    } finally {
      setVaultActionBusyId('');
    }
  };

  const handleShareReplay = async (item: DvrReplayItem) => {
    const url = ensureDefaultWatchUrl(item.shareUrl || `https://dvr.silphscopepvp.com/watch/${item.shareId}`);
    const title = `SilphScope DVR • ${item.matchupSummary || item.league}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: title, url });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    copyToClipboard(url, 'Replay link');
  };

  const handlePromoteToFeatured = async (item: DvrReplayItem) => {
    const highlightStr = window.prompt(
      'Optional highlight timestamp in seconds (e.g. 44 for T+44s, or leave 0):',
      String(item.highlightSec || 0)
    );
    if (highlightStr === null) return;
    const badgeLabel =
      window.prompt('Showcase badge label:', '🌟 Official Showcase') || '🌟 Official Showcase';
    const auth = buildVaultAuthPayload();
    setVaultActionBusyId(item.shareId);
    try {
      const res = await fetch('https://dvr.silphscopepvp.com/v1/replays/feature', {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          shareId: item.shareId,
          highlightSec: Number(highlightStr) || 0,
          badgeLabel,
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        alert(data?.error || 'Failed to promote replay to @Featured.');
        return;
      }
      setCopiedMsg('🌟 Promoted to @Featured Showcase!');
      setTimeout(() => setCopiedMsg(''), 3000);
      fetchVaultReplays(vaultUser);
    } catch (e: any) {
      alert('Error promoting replay: ' + (e?.message || 'offline'));
    } finally {
      setVaultActionBusyId('');
    }
  };

  const handleFlagReplay = async (item: DvrReplayItem, unflag = false) => {
    const auth = buildVaultAuthPayload();
    let devId = 'web_vault_client';
    try {
      devId = localStorage.getItem('silphscope_device_id') || 'web_vault_client';
    } catch {}

    if (unflag) {
      if (!window.confirm(`Unflag and retract the issue report on ${item.battleId || item.shareId}?`)) return;
      setVaultActionBusyId(item.shareId);
      try {
        const res = await fetch('https://dvr.silphscopepvp.com/v1/dvr/unflag', {
          method: 'POST',
          headers: { ...auth.headers, 'X-Device-Hash': devId },
          body: JSON.stringify({
            battleId: item.battleId || '',
            shareId: item.shareId,
            screenName: auth.activeOwner,
            sessionToken: auth.sessionToken,
            unlockKey: auth.unlockKey,
            claimEmail: auth.claimEmail,
            deviceHash: devId
          })
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          alert(data?.error || 'Failed to unflag replay.');
          return;
        }
        setCopiedMsg('↩️ Issue report retracted');
        setTimeout(() => setCopiedMsg(''), 2200);
        fetchVaultReplays(vaultUser);
      } catch (e: any) {
        alert('Error unflagging issue: ' + (e?.message || 'offline'));
      } finally {
        setVaultActionBusyId('');
      }
      return;
    }

    const note = window.prompt(
      `🚩 Flag / Update Issue Report for ${item.battleId || item.shareId}:\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):`,
      item.userIssueNote || ''
    );
    if (note === null) return;
    const cleanNote = note.trim();
    if (!cleanNote) {
      if (item.userIssueNote && window.confirm('Description left blank — unflag & retract this issue report instead?')) {
        handleFlagReplay(item, true);
      }
      return;
    }

    setVaultActionBusyId(item.shareId);
    try {
      const res = await fetch('https://dvr.silphscopepvp.com/v1/dvr/flag', {
        method: 'POST',
        headers: { ...auth.headers, 'X-Device-Hash': devId },
        body: JSON.stringify({
          battleId: item.battleId || '',
          shareId: item.shareId,
          screenName: auth.activeOwner,
          userIssueNote: cleanNote,
          league: item.league || 'GBL',
          matchupSummary: item.matchupSummary || '',
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey,
          claimEmail: auth.claimEmail,
          deviceHash: devId
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        alert(data?.error || 'Failed to flag replay issue.');
        return;
      }
      setCopiedMsg('🚩 Replay flagged for diagnostic review!');
      setTimeout(() => setCopiedMsg(''), 2400);
      fetchVaultReplays(vaultUser);
    } catch (e: any) {
      alert('Error flagging issue: ' + (e?.message || 'offline'));
    } finally {
      setVaultActionBusyId('');
    }
  };

  const handleDeleteReplay = async (item: DvrReplayItem) => {
    if (
      !window.confirm(
        `🗑️ Permanently delete "${item.matchupSummary || item.shareId}" from your Cloud DVR Vault? This cannot be undone.`
      )
    ) {
      return;
    }
    const auth = buildVaultAuthPayload();
    setVaultActionBusyId(item.shareId);
    try {
      const qs = `battleId=${encodeURIComponent(item.battleId || '')}&shareId=${encodeURIComponent(item.shareId)}`;
      const res = await fetch(`https://dvr.silphscopepvp.com/v1/replays/delete?${qs}`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          battleId: item.battleId || '',
          shareId: item.shareId,
          sessionToken: auth.sessionToken,
          unlockKey: auth.unlockKey,
          claimEmail: auth.claimEmail
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        alert(data?.error || 'Failed to delete replay.');
        return;
      }
      const remaining = vaultReplays.filter((r) => r.shareId !== item.shareId);
      setVaultReplays(remaining);
      recalcVaultStatsFromItems(remaining);
      setCopiedMsg('🗑️ Replay deleted from Cloud Vault');
      setTimeout(() => setCopiedMsg(''), 2400);
    } catch (e: any) {
      alert('Error deleting replay: ' + (e?.message || 'offline'));
    } finally {
      setVaultActionBusyId('');
    }
  };

  const handleSendClaimCode = async () => {
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthErrorMsg('Enter your Checkout Email first to receive a 6-digit claim code.');
      return;
    }
    setAuthErrorMsg('');
    setAuthInfoMsg('');
    setClaimCodeSending(true);
    const candidateUser =
      vaultInputUser && vaultInputUser.toLowerCase() !== 'featured'
        ? vaultInputUser.trim()
        : vaultUser.toLowerCase() !== 'featured'
        ? vaultUser.trim()
        : '';
    try {
      const res = await fetch('https://api.silphscopepvp.com/v1/license/claim/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
          'X-Trainer-Screen-Name': candidateUser || 'trainer'
        },
        body: JSON.stringify({ email: cleanEmail })
      });
      const data = await res.json();
      if (data && data.ok) {
        localStorage.setItem('gbl_web_claim_email_v700', cleanEmail);
        setAuthInfoMsg(data.message || 'If a purchase matches that email, a 6-digit claim code was sent.');
      } else {
        setAuthErrorMsg(data?.error || 'Could not send claim code.');
      }
    } catch (e: any) {
      setAuthErrorMsg('Claim code error: ' + (e?.message || 'offline'));
    } finally {
      setClaimCodeSending(false);
    }
  };

  const handleTokenLogin = async () => {
    if (!authKey.trim() && !authEmail.trim() && !authClaimCode.trim()) return;
    setAuthLoading(true);
    setAuthErrorMsg('');
    setAuthInfoMsg('');
    const candidateUser =
      vaultInputUser && vaultInputUser.toLowerCase() !== 'featured'
        ? vaultInputUser.trim()
        : vaultUser.toLowerCase() !== 'featured'
        ? vaultUser.trim()
        : '';
    const usingClaimCode = !authKey.trim() && Boolean(authClaimCode.trim());
    try {
      const endpoint = usingClaimCode
        ? 'https://api.silphscopepvp.com/v1/license/claim/confirm'
        : 'https://api.silphscopepvp.com/v1/auth/login';
      const payload = usingClaimCode
        ? {
            email: authEmail.trim().toLowerCase(),
            code: authClaimCode.trim(),
            screenName: candidateUser
          }
        : {
            unlockKey: authKey.trim().toUpperCase(),
            claimEmail: authEmail.trim().toLowerCase(),
            screenName: candidateUser
          };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
          'X-Trainer-Screen-Name': candidateUser || 'trainer'
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data && data.ok) {
        if (data.sessionToken) localStorage.setItem('sspvp_vault_session', data.sessionToken);
        const resolvedUnlockKey = (authKey.trim() || data?.license?.key || '').trim().toUpperCase();
        if (resolvedUnlockKey) {
          localStorage.setItem('gbl_web_unlock_key_v700', resolvedUnlockKey);
          setAuthKey(resolvedUnlockKey);
        }
        if (authEmail.trim()) localStorage.setItem('gbl_web_claim_email_v700', authEmail.trim().toLowerCase());
        const resolvedName = (data.screenName || candidateUser || '').trim();
        if (resolvedName && resolvedName.toLowerCase() !== 'featured') {
          localStorage.setItem('sspvp_vault_user', resolvedName);
          localStorage.setItem('gbl_web_screen_name_v700', resolvedName);
          writeSharedVaultCookies(resolvedName, data.sessionToken || '');
          setVaultUser(resolvedName);
          setVaultInputUser(resolvedName);
          onChangeWebScreenName(resolvedName);
          if (data.sessionToken) onVaultSessionRestored?.(resolvedName, data.sessionToken);
        }
        setAuthClaimCode('');
        setIsVaultOwner(true);
        setOwnerLoginOpen(false);
        fetchVaultReplays(resolvedName || vaultUser);
      } else {
        setAuthErrorMsg(data?.error || 'Invalid Unlock Key or Claim Code.');
      }
    } catch (e: any) {
      setAuthErrorMsg('Login error: ' + (e?.message || 'offline'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    if (!authPassword.trim()) return;
    setAuthLoading(true);
    setAuthErrorMsg('');
    const userToLogin = (
      authEmail.trim() ||
      (vaultInputUser.toLowerCase() !== 'featured' ? vaultInputUser.trim() : '') ||
      (vaultUser.toLowerCase() !== 'featured' ? vaultUser.trim() : '')
    ).trim();
    try {
      const res = await fetch('https://api.silphscopepvp.com/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
          'X-Trainer-Screen-Name': userToLogin || 'trainer'
        },
        body: JSON.stringify({
          screenName: userToLogin,
          password: authPassword.trim()
        })
      });
      const data = await res.json();
      if (data && data.ok) {
        if (data.sessionToken) localStorage.setItem('sspvp_vault_session', data.sessionToken);
        const resolvedName = (data.screenName || userToLogin || '').trim();
        if (resolvedName && resolvedName.toLowerCase() !== 'featured') {
          localStorage.setItem('sspvp_vault_user', resolvedName);
          localStorage.setItem('gbl_web_screen_name_v700', resolvedName);
          writeSharedVaultCookies(resolvedName, data.sessionToken || '');
          setVaultUser(resolvedName);
          setVaultInputUser(resolvedName);
          onChangeWebScreenName(resolvedName);
          if (data.sessionToken) onVaultSessionRestored?.(resolvedName, data.sessionToken);
        }
        setIsVaultOwner(true);
        setOwnerLoginOpen(false);
        fetchVaultReplays(resolvedName || vaultUser);
      } else {
        setAuthErrorMsg(data?.error || 'Invalid username or password.');
      }
    } catch (e: any) {
      setAuthErrorMsg('Login error: ' + (e?.message || 'offline'));
    } finally {
      setAuthLoading(false);
    }
  };

  // Close full-screen replay theater via Escape key or iframe postMessage
  useEffect(() => {
    if (!selectedWatchReplay) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedWatchReplay(null);
    };
    const onMsg = (e: MessageEvent) => {
      if (e?.data?.type === 'SSPVP_CLOSE_REPLAY') setSelectedWatchReplay(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('message', onMsg);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('message', onMsg);
    };
  }, [selectedWatchReplay]);

  // Auto-restore cached session on launch
  useEffect(() => {
    try {
      localStorage.removeItem('sspvp_pending_gh_device');
      const params = new URLSearchParams(window.location.search);
      const sess = (localStorage.getItem('sspvp_vault_session') || readSharedVaultCookie('sspvp_vault_session') || '').trim();
      if (sess && !params.get('user')) {
        const tokenUser = extractScreenNameFromSessionToken(sess);
        if (tokenUser && vaultUser.toLowerCase() === 'featured') {
          localStorage.setItem('sspvp_vault_user', tokenUser);
          localStorage.setItem('gbl_web_screen_name_v700', tokenUser);
          setVaultUser(tokenUser);
          setVaultInputUser(tokenUser);
          onChangeWebScreenName(tokenUser);
        } else if (!tokenUser) {
          fetch('https://api.silphscopepvp.com/v1/auth/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
              'X-Vault-Session': sess
            },
            body: JSON.stringify({
              sessionToken: sess
            })
          })
            .then((r) => r.json())
            .then((d) => {
              if (d && d.ok && d.screenName && d.screenName.toLowerCase() !== 'featured') {
                if (d.sessionToken) localStorage.setItem('sspvp_vault_session', d.sessionToken);
                localStorage.setItem('sspvp_vault_user', d.screenName);
                localStorage.setItem('gbl_web_screen_name_v700', d.screenName);
                writeSharedVaultCookies(d.screenName, d.sessionToken || sess);
                setIsVaultOwner(true);
                setVaultUser(d.screenName);
                setVaultInputUser(d.screenName);
                onChangeWebScreenName(d.screenName);
                onVaultSessionRestored?.(d.screenName, d.sessionToken || sess);
              }
            })
            .catch(() => {});
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (activeSubpage === 'vault') {
      fetchVaultReplays(vaultUser);
    }
  }, [activeSubpage, vaultUser]);

  useEffect(() => {
    if (webScreenName && webScreenName.trim() && webScreenName.toLowerCase() !== 'featured') {
      if (vaultUser === 'Featured') {
        setVaultUser(webScreenName.trim());
        setVaultInputUser(webScreenName.trim());
      }
    }
  }, [webScreenName]);

  const [copiedMsg, setCopiedMsg] = useState<string>('');
  const copyToClipboard = (text: string, label: string = 'Link') => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedMsg(`${label} copied to clipboard!`);
      setTimeout(() => setCopiedMsg(''), 2500);
    } catch {
      setCopiedMsg(`${label} copied!`);
      setTimeout(() => setCopiedMsg(''), 2500);
    }
  };

  const encodedRef = encodeURIComponent((webScreenName || '').trim() || 'trainer');
  const stripeSupporterUrl = `https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07?client_reference_id=${encodedRef}`;
  const stripeProSeasonUrl = `https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08?client_reference_id=${encodedRef}`;
  const stripeProIntroUrl = `https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09?client_reference_id=${encodedRef}`;
  const stripeVipSeasonUrl = `https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b?client_reference_id=${encodedRef}`;
  const stripeVipIntroUrl = `https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c?client_reference_id=${encodedRef}`;

  const mkBgRgb = hexToRgbTriplet(activeTheme.bgHex, '5, 8, 16');
  const mkCardRgb = hexToRgbTriplet(activeTheme.cardHex, '11, 21, 38');
  const mkCardAltRgb = hexToRgbTriplet(activeTheme.cardAltHex, '7, 13, 25');
  const mkAccentRgb = hexToRgbTriplet(activeTheme.accentHex, '56, 189, 248');
  const mkAccent2Rgb = hexToRgbTriplet(activeTheme.accentSecondaryHex, '250, 204, 21');

  return (
    <div
      className={`marketing-surface ${activeTheme.isLight ? 'mk-light' : 'mk-dark'} min-h-screen flex flex-col relative overflow-x-hidden transition-colors duration-200`}
      style={{
        ['--mk-bg' as any]: activeTheme.bgHex,
        ['--mk-card' as any]: activeTheme.cardHex,
        ['--mk-card-alt' as any]: activeTheme.cardAltHex,
        ['--mk-border' as any]: activeTheme.borderHex,
        ['--mk-accent' as any]: activeTheme.accentHex,
        ['--mk-accent2' as any]: activeTheme.accentSecondaryHex,
        ['--mk-text' as any]: activeTheme.textPrimaryHex,
        ['--mk-muted' as any]: activeTheme.textSecondaryHex,
        ['--mk-cta-text' as any]: activeTheme.ctaTextHex,
        ['--mk-cta2-text' as any]: activeTheme.ctaSecondaryTextHex,
        ['--mk-bg-rgb' as any]: mkBgRgb,
        ['--mk-card-rgb' as any]: mkCardRgb,
        ['--mk-card-alt-rgb' as any]: mkCardAltRgb,
        ['--mk-accent-rgb' as any]: mkAccentRgb,
        ['--mk-accent2-rgb' as any]: mkAccent2Rgb,
        backgroundColor: activeTheme.bgHex,
        color: activeTheme.textPrimaryHex,
        backgroundImage: `radial-gradient(circle at 12% 8%, rgba(${mkAccentRgb}, ${activeTheme.isLight ? '0.08' : '0.09'}) 0%, transparent 32%), radial-gradient(circle at 88% 36%, rgba(${mkAccent2Rgb}, ${activeTheme.isLight ? '0.06' : '0.06'}) 0%, transparent 28%), linear-gradient(180deg, ${activeTheme.bgHex} 0%, ${activeTheme.cardAltHex} 55%, ${activeTheme.bgHex} 100%)`
      }}
    >
      <style>{`
        .marketing-surface .bg-\\[\\#0E1B2E\\],
        .marketing-surface .bg-\\[\\#0E1B2E\\]\\/90,
        .marketing-surface .bg-\\[\\#0A1526\\],
        .marketing-surface .bg-\\[\\#0c1d33\\],
        .marketing-surface .bg-slate-900,
        .marketing-surface .bg-slate-900\\/90,
        .marketing-surface .bg-slate-900\\/80,
        .marketing-surface .bg-slate-900\\/40 {
          background-color: color-mix(in srgb, var(--mk-card) ${showThemeWatermark ? '78%' : '96%'}, transparent) !important;
          backdrop-filter: ${showThemeWatermark ? 'blur(2px)' : 'none'};
        }
        .marketing-surface .bg-\\[\\#081120\\],
        .marketing-surface .bg-\\[\\#081120\\]\\/90,
        .marketing-surface .bg-\\[\\#07101E\\],
        .marketing-surface .bg-\\[\\#071222\\],
        .marketing-surface .bg-\\[\\#091527\\],
        .marketing-surface .bg-slate-950:not(.mk-media-preserve *):not(.mk-media-preserve),
        .marketing-surface .bg-slate-950\\/90:not(.mk-media-preserve *),
        .marketing-surface .bg-slate-950\\/85:not(.fixed),
        .marketing-surface .bg-slate-950\\/60:not(.mk-media-preserve *) {
          background-color: color-mix(in srgb, var(--mk-card-alt) ${showThemeWatermark ? '76%' : '95%'}, transparent) !important;
        }
        .marketing-surface .bg-slate-800:not(.mk-media-preserve *),
        .marketing-surface .bg-slate-800\\/80:not(.mk-media-preserve *),
        .marketing-surface .bg-slate-800\\/70:not(.mk-media-preserve *),
        .marketing-surface .bg-slate-800\\/60:not(.mk-media-preserve *) {
          background-color: color-mix(in srgb, var(--mk-card-alt) 85%, var(--mk-accent2) 15%) !important;
          border-color: var(--mk-border) !important;
        }
        .marketing-surface .hover\\:bg-\\[\\#0E1B2E\\]:hover {
          background-color: var(--mk-card) !important;
        }
        .marketing-surface .border-\\[\\#19304E\\],
        .marketing-surface .border-slate-800,
        .marketing-surface .border-slate-800\\/80,
        .marketing-surface .border-slate-800\\/70,
        .marketing-surface .border-slate-800\\/60,
        .marketing-surface .border-slate-700,
        .marketing-surface .border-slate-700\\/80,
        .marketing-surface .border-slate-700\\/60 {
          border-color: var(--mk-border) !important;
        }
        .marketing-surface .bg-teal-400,
        .marketing-surface .bg-teal-500,
        .marketing-surface .bg-cyan-400,
        .marketing-surface .bg-cyan-500 {
          background-color: var(--mk-accent) !important;
          color: var(--mk-cta-text) !important;
          border-color: var(--mk-accent) !important;
        }
        .marketing-surface .hover\\:bg-teal-300:hover {
          background-color: var(--mk-accent) !important;
          filter: brightness(1.08);
        }
        .marketing-surface .text-teal-400:not(.mk-media-preserve *),
        .marketing-surface .text-teal-300:not(.mk-media-preserve *),
        .marketing-surface .text-teal-200:not(.mk-media-preserve *),
        .marketing-surface .text-cyan-300:not(.mk-media-preserve *),
        .marketing-surface .text-cyan-200:not(.mk-media-preserve *) {
          color: var(--mk-accent) !important;
        }
        .marketing-surface .text-teal-200\\/80:not(.mk-media-preserve *),
        .marketing-surface .text-cyan-200\\/80:not(.mk-media-preserve *) {
          color: var(--mk-muted) !important;
        }
        .marketing-surface .text-teal-100:not(.mk-media-preserve *) {
          color: var(--mk-text) !important;
        }
        .marketing-surface .hover\\:text-teal-300:hover:not(.mk-media-preserve *),
        .marketing-surface .hover\\:text-teal-200:hover:not(.mk-media-preserve *),
        .marketing-surface .hover\\:text-cyan-200:hover:not(.mk-media-preserve *) {
          color: var(--mk-accent) !important;
        }
        .marketing-surface .text-amber-300:not(.mk-media-preserve *),
        .marketing-surface .text-amber-200:not(.mk-media-preserve *) {
          color: var(--mk-accent2) !important;
        }
        .marketing-surface .border-teal-300,
        .marketing-surface .border-teal-400,
        .marketing-surface .border-teal-400\\/30,
        .marketing-surface .border-teal-400\\/40,
        .marketing-surface .border-teal-400\\/45,
        .marketing-surface .border-teal-400\\/50,
        .marketing-surface .border-teal-400\\/60,
        .marketing-surface .border-teal-500,
        .marketing-surface .border-teal-500\\/30,
        .marketing-surface .border-teal-500\\/40,
        .marketing-surface .border-cyan-400,
        .marketing-surface .border-cyan-400\\/40,
        .marketing-surface .border-cyan-400\\/50,
        .marketing-surface .border-cyan-500,
        .marketing-surface .border-cyan-500\\/35,
        .marketing-surface .border-cyan-500\\/40 {
          border-color: rgba(var(--mk-accent-rgb), 0.45) !important;
        }
        .marketing-surface .hover\\:border-teal-400:hover,
        .marketing-surface .hover\\:border-teal-400\\/50:hover,
        .marketing-surface .hover\\:border-teal-400\\/70:hover {
          border-color: rgba(var(--mk-accent-rgb), 0.78) !important;
        }
        .marketing-surface .ring-teal-400\\/50 {
          --tw-ring-color: rgba(var(--mk-accent-rgb), 0.5) !important;
        }
        .marketing-surface .bg-teal-950,
        .marketing-surface .bg-teal-950\\/40,
        .marketing-surface .bg-cyan-950,
        .marketing-surface .bg-cyan-950\\/40,
        .marketing-surface .bg-teal-400\\/10,
        .marketing-surface .bg-teal-400\\/15,
        .marketing-surface .bg-teal-400\\/20,
        .marketing-surface .bg-teal-500\\/15,
        .marketing-surface .bg-teal-500\\/20,
        .marketing-surface .bg-cyan-400\\/10,
        .marketing-surface .bg-cyan-400\\/15,
        .marketing-surface .bg-cyan-500\\/15,
        .marketing-surface .bg-cyan-500\\/20 {
          background-color: rgba(var(--mk-accent-rgb), 0.14) !important;
        }
        .marketing-surface .hover\\:bg-teal-400\\/10:hover,
        .marketing-surface .hover\\:bg-teal-400\\/25:hover,
        .marketing-surface .hover\\:bg-teal-400\\/30:hover,
        .marketing-surface .hover\\:bg-teal-500\\/25:hover,
        .marketing-surface .hover\\:bg-teal-500\\/30:hover,
        .marketing-surface .hover\\:bg-teal-900\\/50:hover,
        .marketing-surface .hover\\:bg-cyan-900\\/50:hover {
          background-color: rgba(var(--mk-accent-rgb), 0.24) !important;
        }
        .marketing-surface .bg-amber-400\\/15,
        .marketing-surface .bg-amber-400\\/20,
        .marketing-surface .bg-amber-500\\/20 {
          background-color: rgba(var(--mk-accent2-rgb), 0.15) !important;
        }
        .marketing-surface.mk-light .text-white:not(.mk-media-preserve *):not(.bg-teal-400):not(.bg-cyan-400):not(.bg-indigo-600):not(.bg-purple-600):not(.bg-rose-600),
        .marketing-surface.mk-light .text-slate-100:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-slate-200:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-teal-100:not(.mk-media-preserve *) {
          color: var(--mk-text) !important;
        }
        .marketing-surface.mk-light .text-slate-300:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-slate-400:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-slate-500:not(.mk-media-preserve *) {
          color: var(--mk-muted) !important;
        }
        .marketing-surface.mk-light .text-emerald-300:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-emerald-200:not(.mk-media-preserve *) {
          color: #047857 !important;
        }
        .marketing-surface.mk-light .text-rose-300:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-rose-400:not(.mk-media-preserve *),
        .marketing-surface.mk-light .text-rose-200:not(.mk-media-preserve *) {
          color: #BE123C !important;
        }
        .marketing-surface.mk-light .bg-rose-950\\/40,
        .marketing-surface.mk-light .bg-rose-950\\/60 {
          background-color: #FFE4E6 !important;
        }
        .marketing-surface.mk-light input,
        .marketing-surface.mk-light select {
          background-color: var(--mk-card-alt) !important;
          color: var(--mk-text) !important;
          border-color: var(--mk-border) !important;
        }
        .marketing-surface.mk-light .bg-amber-400 {
          color: #050810 !important;
        }
        .marketing-surface.mk-light .mk-media-preserve .text-white {
          color: #FFFFFF !important;
        }
        .marketing-surface.mk-light .mk-media-preserve .text-slate-300,
        .marketing-surface.mk-light .mk-media-preserve .text-slate-400 {
          color: #CBD5E1 !important;
        }
        .marketing-surface.mk-light .mk-media-preserve .text-teal-300 {
          color: #38BDF8 !important;
        }
        .marketing-surface.mk-light .mk-media-preserve .text-amber-300 {
          color: #FDE047 !important;
        }
        .marketing-surface .mk-media-preserve,
        .marketing-surface img,
        .marketing-surface video {
          position: relative;
          z-index: 2;
        }
        .marketing-surface .mk-media-preserve {
          background-color: #03060c !important;
          isolation: isolate;
        }
      `}</style>

      {/* Fixed Centered Transparent-HUD Watermark (default Duel Scope constellation for visitors; synced theme for signed-in users) */}
      {showThemeWatermark && (
        <div
          className="fixed inset-0 pointer-events-none flex items-center justify-center z-0 overflow-hidden"
          style={{ opacity: activeTheme.watermarkAlpha }}
          aria-hidden="true"
        >
          {renderThemeWatermarkSvg(activeTheme.id, 'w-[500px] h-[500px] max-w-[90vw] max-h-[90vh]')}
        </div>
      )}

      {/* Top Sticky Navigation Bar */}
      <header
        className="sticky top-0 z-50 backdrop-blur-xl border-b"
        style={{
          backgroundColor: `rgba(${mkBgRgb}, 0.88)`,
          borderColor: activeTheme.borderHex
        }}
      >
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectSubpage('home')}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <img
                src={`${import.meta.env.BASE_URL}favicon.svg`}
                alt="SilphScope PvP Icon"
                className="w-10 h-10 rounded-xl shadow-lg border border-sky-400/45 transition-transform group-hover:scale-105"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-base sm:text-lg tracking-tight" style={{ color: activeTheme.textPrimaryHex }}>
                    SilphScope <span style={{ color: activeTheme.accentHex }}>{activeSubpage === 'vault' ? 'DVR' : 'PvP'}</span>
                  </span>
                  <span
                    className="text-[10px] font-mono font-extrabold uppercase px-2 py-0.5 rounded-full border"
                    style={{
                      color: activeTheme.accentSecondaryHex,
                      borderColor: `rgba(${mkAccent2Rgb}, 0.45)`,
                      backgroundColor: `rgba(${mkAccent2Rgb}, 0.12)`
                    }}
                  >
                    v9.60 • Latest Release
                  </span>
                </div>
                <p className="text-[11px] hidden sm:block" style={{ color: activeTheme.textSecondaryHex }}>
                  {activeSubpage === 'vault'
                    ? 'Cloud Replay Vault • Frame-Synced Coaching & HUD Overlay'
                    : 'Retroactive PvP Coaching & Battle DVR • Skill Progression • SilphScope Companion'}
                </p>
              </div>
            </button>
          </div>

          {/* DVR Vault Subpage Streamlined Banner: Main Site, Companion, Download APK */}
          {activeSubpage === 'vault' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onSelectSubpage('home')}
                className="px-3.5 py-1.5 rounded-xl font-extrabold text-xs border border-teal-500/40 bg-teal-950/40 text-teal-300 hover:text-white hover:bg-teal-900/50 transition cursor-pointer flex items-center gap-1.5 shadow"
              >
                <span>🏠</span>
                <span>Main Site</span>
              </button>
              <button
                type="button"
                onClick={() => onLaunchWebApp('presets')}
                className="px-3.5 py-1.5 rounded-xl font-extrabold text-xs border border-amber-400/40 bg-amber-500/15 text-amber-300 hover:text-white hover:bg-amber-500/25 transition cursor-pointer flex items-center gap-1.5 shadow"
              >
                <span>⚔️</span>
                <span>Companion</span>
              </button>
              <a
                href="https://dl.silphscopepvp.com"
                className="px-3.5 py-1.5 rounded-xl font-black text-xs transition flex items-center gap-1.5 shadow-md hover:brightness-110"
                style={{
                  backgroundColor: 'var(--mk-accent)',
                  color: 'var(--mk-cta-text)',
                  boxShadow: '0 0 14px rgba(var(--mk-accent-rgb), 0.3)'
                }}
              >
                <span>📱</span>
                <span>Download APK</span>
              </a>
              {!isStandalone && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3 py-1.5 rounded-xl font-bold text-xs border border-slate-700 bg-[#081120] text-slate-300 hover:text-teal-300 transition cursor-pointer flex items-center gap-1"
                >
                  <span>📲</span>
                  <span className="hidden sm:inline">Install App</span>
                </button>
              )}
            </div>
          ) : (
            /* Other Subpages: clean top navigation */
            <>
              <nav
                className="flex items-center gap-1 p-1 rounded-xl border text-xs font-extrabold flex-wrap"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <button
                  type="button"
                  onClick={() => onSelectSubpage('vault')}
                  className="px-3 py-1.5 rounded-lg transition cursor-pointer text-teal-200/80 hover:text-white hover:bg-slate-800/60"
                >
                  🎬 DVR Vault
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubpage('home')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    activeSubpage === 'home'
                      ? 'bg-teal-400 text-slate-950 shadow-md font-black'
                      : 'text-teal-200/80 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  🏠 Overview &amp; Coaching
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubpage('guide')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    activeSubpage === 'guide'
                      ? 'bg-teal-400 text-slate-950 shadow-md font-black'
                      : 'text-teal-200/80 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  📖 Field Manual &amp; Progression
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubpage('compare')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    activeSubpage === 'compare'
                      ? 'bg-teal-400 text-slate-950 shadow-md font-black'
                      : 'text-teal-200/80 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  ⚔️ vs PvPoke &amp; GOBattleLog
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWebApp('presets')}
                  className="px-3 py-1.5 rounded-lg text-amber-300 hover:bg-amber-400/15 border border-amber-400/30 transition cursor-pointer font-black"
                >
                  ⚔️ Open SilphScope Companion
                </button>
              </nav>

              {/* Right Quick Action CTAs */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3 py-1.5 rounded-xl font-black text-xs border transition flex items-center gap-1.5 hover:brightness-110 cursor-pointer shadow"
                  style={{
                    backgroundColor: 'rgba(var(--mk-card-rgb), 0.95)',
                    borderColor: 'var(--mk-accent)',
                    color: 'var(--mk-accent)'
                  }}
                  title="Install SilphScope DVR as a standalone PWA on Android, iOS Safari, or Desktop"
                >
                  <span>📲</span>
                  <span>Install App</span>
                </button>
                <a
                  href="https://dl.silphscopepvp.com"
                  className="px-3.5 py-1.5 rounded-xl font-black text-xs transition flex items-center gap-1.5 shadow-lg hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--mk-accent)',
                    color: 'var(--mk-cta-text)',
                    boxShadow: '0 0 16px rgba(var(--mk-accent-rgb), 0.35)'
                  }}
                >
                  <span>📱 Download APK</span>
                </a>
                <button
                  type="button"
                  onClick={onOpenMembershipModal}
                  className="px-3 py-1.5 rounded-xl font-black text-xs border transition flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'rgba(var(--mk-accent2-rgb), 0.16)',
                    borderColor: 'var(--mk-accent2)',
                    color: 'var(--mk-accent2)'
                  }}
                >
                  <span>
                    {webMembershipTier === 'vip'
                      ? '👑 VIP Active'
                      : webMembershipTier === 'pro'
                      ? '🏆 Pro Active'
                      : webMembershipTier === 'supporter'
                      ? '🏅 Supporter'
                      : webMembershipTier === 'comp'
                      ? '🎁 Comp DVR'
                      : '👑 Upgrade ($2+)'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* =====================================================================
          SUBPAGE 1: MAIN MARKETING LANDING PAGE ('home')
         ===================================================================== */}
      {activeSubpage === 'home' && (
        <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 py-8 sm:py-12 space-y-16">
          {/* 1. HERO SECTION: Retroactive Coaching & Skill Progression First + Right Browser Replay Phone */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left 7 Columns */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-extrabold flex-wrap"
                style={{
                  backgroundColor: 'rgba(var(--mk-accent-rgb), 0.10)',
                  borderColor: 'rgba(var(--mk-accent-rgb), 0.45)',
                  color: 'var(--mk-accent)'
                }}
              >
                <span>🎯 RETROACTIVE PVP COACHING</span>
                <span className="text-slate-500">•</span>
                <span style={{ color: 'var(--mk-accent2)' }}>🪜 3-TIER SKILL PROGRESSION</span>
                <span className="text-slate-500">•</span>
                <span className="text-emerald-300">🔕 ZERO-HUD STEALTH DVR</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12] text-white">
                Turn Every Set into Actionable Coaching —{' '}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: 'linear-gradient(90deg, var(--mk-accent) 0%, var(--mk-text) 48%, var(--mk-accent2) 100%)'
                  }}
                >
                  Built to Teach, Not Crutch.
                </span>
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-slate-300 max-w-2xl">
                SilphScope PvP records matches quietly in <strong className="text-emerald-300">Log-Only Stealth Mode</strong> or an optional training-wheels HUD where Free accounts can enable <strong className="text-teal-300">Tier 1 Full %</strong> for up to 1 set/day (5 battles) before it turns off back to unlimited <strong className="text-amber-300">● Colored Dots</strong> and <strong className="text-white">Pure Counts Only</strong> until you re-enable it the next day. After every match, unlock your daily <strong className="text-emerald-300">Deep Dive Review</strong> with 3-Line Win-Prob Curves, Gold What-If timelines, S–D timing grades, and recency-weighted Strategy Playbooks — plus the browser <strong className="text-teal-300">SilphScope Companion</strong> for iOS, Desktop, and Android.
              </p>

              {/* Prominent 4-Banner Action Stack */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectSubpage('vault')}
                  className="p-3.5 rounded-2xl font-black text-sm flex items-center justify-between border shadow-xl transition hover:scale-[1.01] cursor-pointer text-left"
                  style={{
                    background: 'linear-gradient(135deg, var(--mk-accent) 0%, color-mix(in srgb, var(--mk-accent) 82%, var(--mk-bg) 18%) 100%)',
                    borderColor: 'var(--mk-accent)',
                    color: 'var(--mk-cta-text)',
                    boxShadow: '0 8px 25px rgba(var(--mk-accent-rgb), 0.28)'
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🎬</span>
                    <div className="text-left">
                      <div className="text-sm font-black leading-tight">Cloud DVR &amp; Coach Vault</div>
                      <div className="text-[11px] font-bold opacity-85">
                        Watch @Featured Reviews &amp; What-If Timelines
                      </div>
                    </div>
                  </div>
                  <span className="text-lg font-black">→</span>
                </button>

                <a
                  href="https://dl.silphscopepvp.com"
                  className="p-3.5 rounded-2xl font-black text-sm flex items-center justify-between border shadow-xl transition hover:scale-[1.01]"
                  style={{
                    backgroundColor: 'var(--mk-card)',
                    borderColor: 'var(--mk-accent)',
                    color: 'var(--mk-text)'
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">📱</span>
                    <div className="text-left">
                      <div className="text-sm font-black leading-tight" style={{ color: 'var(--mk-accent)' }}>
                        Download Android APK
                      </div>
                      <div className="text-[11px] font-medium text-slate-300">
                        Instant 1-Click Direct Release (v9.60)
                      </div>
                    </div>
                  </div>
                  <span className="text-teal-300">↓</span>
                </a>

                <button
                  type="button"
                  onClick={() => onLaunchWebApp('presets')}
                  className="p-3.5 rounded-2xl font-black text-sm flex items-center justify-between border shadow-xl transition hover:scale-[1.01] cursor-pointer text-left"
                  style={{
                    backgroundColor: 'var(--mk-card)',
                    borderColor: 'var(--mk-accent2)',
                    color: 'var(--mk-text)'
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🧬</span>
                    <div>
                      <div className="text-sm font-black leading-tight" style={{ color: 'var(--mk-accent2)' }}>
                        Open SilphScope Companion
                      </div>
                      <div className="text-[11px] font-medium text-slate-300">
                        iOS &amp; Desktop Ready • Teams, IV Lab &amp; Logs
                      </div>
                    </div>
                  </div>
                  <span className="text-amber-300">→</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSubpage('guide')}
                  className="p-3.5 rounded-2xl font-black text-sm flex items-center justify-between border shadow-xl transition hover:scale-[1.01] cursor-pointer text-left"
                  style={{
                    backgroundColor: 'var(--mk-card-alt)',
                    borderColor: 'var(--mk-border)',
                    color: 'var(--mk-text)'
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">📖</span>
                    <div>
                      <div className="text-sm font-black leading-tight text-cyan-300">
                        Field Manual &amp; 3-Tier HUD
                      </div>
                      <div className="text-[11px] font-medium text-slate-300">
                        Stealth Recording, Dots Progression &amp; Leads Fade
                      </div>
                    </div>
                  </div>
                  <span className="text-cyan-300">→</span>
                </button>
              </div>

              {/* Key Telemetry Pill Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                {[
                  { k: 'Daily Deep Dive', v: '1st Key Battle Free Every Day', c: activeTheme.isLight ? '#047857' : '#34D399' },
                  { k: '3-Tier HUD', v: 'Full % -> Dots -> Counts Only', c: 'var(--mk-accent)' },
                  { k: 'Log-Only', v: 'Zero-HUD Stealth Recording', c: 'var(--mk-accent2)' },
                  { k: 'Companion', v: 'Free 1-Click GOBattleLog Export', c: 'var(--mk-accent)' }
                ].map((stat) => (
                  <div
                    key={stat.k}
                    className="p-2.5 rounded-xl border"
                    style={{ backgroundColor: 'rgba(var(--mk-card-rgb), 0.65)', borderColor: 'var(--mk-border)' }}
                  >
                    <div className="text-sm font-black font-mono" style={{ color: stat.c }}>
                      {stat.k}
                    </div>
                    <div className="text-[11px] text-slate-300 font-semibold">{stat.v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 5 Columns: Straight-On Vertical (Portrait) Phone Frame */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div
                className="relative w-full max-w-[340px] rounded-[34px] p-2.5 border-4 shadow-2xl"
                style={{
                  backgroundColor: 'var(--mk-card-alt)',
                  borderColor: 'var(--mk-accent)',
                  boxShadow: '0 0 40px rgba(var(--mk-accent-rgb), 0.22), 0 0 80px rgba(var(--mk-accent2-rgb), 0.10)'
                }}
              >
                <div className="mk-media-preserve relative rounded-[24px] overflow-hidden border border-teal-400/30 bg-slate-950">
                  {heroShowStaticPoster ? (
                    <img
                      src={`${import.meta.env.BASE_URL}${activeHero.posterPath}`}
                      alt={activeHero.label}
                      className="w-full h-auto block"
                    />
                  ) : (
                    <video
                      key={activeHero.videoPath}
                      src={`${import.meta.env.BASE_URL}${activeHero.videoPath}`}
                      poster={`${import.meta.env.BASE_URL}${activeHero.posterPath}`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-auto block"
                    />
                  )}
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/90 backdrop-blur-md border border-teal-400/50 shadow-lg">
                    <a
                      href={activeHero.highlightUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-black text-teal-300 hover:text-teal-200 flex items-center gap-1.5"
                    >
                      <span>▶️ Inspect in Replay Theater</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setHeroShowStaticPoster(!heroShowStaticPoster)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono font-bold text-amber-300 border border-amber-400/40 cursor-pointer"
                      title="Toggle between looping video and high-res still frame"
                    >
                      {heroShowStaticPoster ? '🎬 Video' : '📸 Frame'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 4-Battle Switcher Pills Below Hero Phone */}
              <div className="w-full max-w-[380px] mt-3 space-y-2">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedHeroIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                        idx === selectedHeroIdx
                          ? 'bg-teal-400 text-slate-950 border-teal-300 shadow'
                          : 'bg-slate-900/90 text-slate-300 border-slate-700 hover:border-teal-400/50'
                      }`}
                    >
                      {s.shortLabel}
                    </button>
                  ))}
                </div>
                <div
                  className="p-3 rounded-xl border text-xs space-y-1"
                  style={{ backgroundColor: 'rgba(var(--mk-card-rgb), 0.75)', borderColor: 'var(--mk-border)' }}
                >
                  <div className="font-extrabold text-amber-300">{activeHero.label}</div>
                  <p className="text-[11.5px] text-slate-300 leading-snug">{activeHero.caption}</p>
                </div>
              </div>
            </div>
          </section>

          {/* 1B. RETROACTIVE COACHING & 3-TIER SKILL PROGRESSION SHOWCASE */}
          <section
            className="rounded-3xl p-6 sm:p-8 border space-y-8"
            style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-300">
                  <span>🎓 Teaching &amp; Retroactive Coaching Loop</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-amber-300">Learn Early -&gt; Drop the Training Wheels</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Gradual 3-Tier Damage Progression + Post-Match What-If Coaching
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Instead of flooding your screen all season, Free accounts can enable <strong>Tier 1 Full %</strong> + Move Timing (<code className="text-teal-300">Lead Leak Mini-Wave</code>) for up to <strong>1 set per day (5 battles)</strong> to learn new team thresholds fast — then <code className="text-teal-300">Full %</code> turns off back to unlimited <strong className="text-emerald-300">● Colored Dots</strong> and <strong className="text-amber-300">Pure Move Counts Only</strong> (with Move Timing off) until you re-enable it the next day (Lead Leak Mini-Wave stays toggleable on Free whenever practicing).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchWebApp('battle_log')}
                className="px-4 py-2.5 rounded-xl font-black text-xs bg-amber-400 text-slate-950 hover:bg-amber-300 transition shrink-0 cursor-pointer shadow"
              >
                🔍 Explore Coaching Logs →
              </button>
            </div>

            {/* Wide 3-Tier Progression Infographic Video */}
            <div className="mk-media-preserve rounded-2xl overflow-hidden border-2 border-teal-400/50 bg-[#050810] shadow-2xl">
              <video
                src={`${import.meta.env.BASE_URL}screenshots/progression_3tier_showcase.mp4`}
                poster={`${import.meta.env.BASE_URL}screenshots/progression_3tier_showcase_poster.png`}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-auto block"
              />
            </div>

            {/* Two-Column Coaching Deep Dive: Pre-Battle Fade + What-If & Playbooks */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left 5 Cols: Pre-Battle Common Leads Auto-Fade */}
              <div
                className="lg:col-span-5 rounded-2xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">🧭 Pre-Battle Common Leads (Auto-Fade)</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                      Gone Before 3..2..1..
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Shows top openers at your ELO (with clean <code className="text-purple-300">S_</code> Shadow tags, opening fast-move cadence, and your recency-weighted playbook cue) over the lobby wait screen — then fades smoothly to zero before combat starts. Free includes 5 Reference leads/day; <strong className="text-sky-300">$2 Supporter</strong> unlocks unlimited plans (<code className="text-emerald-300">WIN/BAD</code> &amp; <code className="text-amber-300">0S/1S</code>).
                  </p>
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 max-w-[270px] mx-auto shadow-lg">
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/prebattle_common_leads_fade.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/prebattle_common_leads_fade_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              </div>

              {/* Right 7 Cols: Post-Battle Coaching, What-If & Strategy Playbooks */}
              <div
                className="lg:col-span-7 rounded-2xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">🔬 Daily Deep Dive, What-If Curves &amp; Strategy Playbooks</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                      Auto-Unlocked 1st Meaningful Battle/Day
                    </span>
                  </div>
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-teal-400/40 bg-slate-950">
                    <img
                      src={`${import.meta.env.BASE_URL}screenshots/coaching_whatif_showcase.png`}
                      alt="SilphScope PvP Two-Column Key Turning Points and Gold What-If Counterfactual Simulator"
                      className="w-full h-auto block"
                    />
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
                    <li>
                      • <strong className="text-emerald-300">Daily Deep Dive (Free)</strong>: Your first meaningful battle each day (<code>&gt;= 12%</code> Win-Prob swing or <code>&gt;= 2T</code> leaked) unlocks the full <strong>3-Line Win-Prob Curve</strong> (Fog-of-War EV vs Hindsight vs Blind Lead) and interactive <strong>Gold What-If branches</strong> automatically — on both Android and Web.
                    </li>
                    <li>
                      • <strong className="text-teal-300">S–D Timing Grades &amp; Two-Column Key Turning Points</strong>: Audits throw alignment (<code className="text-amber-300">optimal %</code> + avoidable turns leaked), shield calls, and switch timing side-by-side with counterfactual odds (<code className="text-amber-300">Moonblast @35s -&gt; 100%</code>).
                    </li>
                    <li>
                      • <strong className="text-amber-300">Auto Strategy Playbook &amp; Synced Notes</strong>: Builds all-time team advice weighted toward your <strong>latest 25 battles and recent sets</strong>, paired with your personal <code className="text-cyan-300">📝 Custom Coaching Advice</code> and VIP <strong>5-Battle Set Audits</strong> (<code className="text-teal-300">/watch/set/:id</code> highlight reels + 14-day <code className="text-amber-300">?reviewToken=</code> coach links).
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Dedicated Positive Trust Card Directly Below Coaching & Progression */}
            <div
              className="rounded-2xl p-5 sm:p-6 border space-y-3"
              style={{
                background: 'linear-gradient(135deg, rgba(14, 116, 144, 0.14) 0%, rgba(11, 21, 38, 0.96) 55%, rgba(250, 204, 21, 0.08) 100%)',
                borderColor: 'rgba(56, 189, 248, 0.45)'
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm sm:text-base font-black text-teal-300">
                  📐 Exact Game Math + Smart Real-Time Estimates
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-teal-400/15 border border-teal-400/40 text-teal-200 text-[10.5px] font-bold">
                  Honest Design Standard
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300 leading-relaxed">
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="font-black text-white">Exact Reference Lookups &amp; Riskiest Alt Coverage</div>
                  <p>
                    Static move-count tables and turn alignments are exact Pokémon GO game-math lookups. When an opponent still has unrevealed charged moves, SilphScope shows their <strong>best-guess meta moveset plus their riskiest alternate charged move</strong> so surprise coverage never catches you off guard.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="font-black text-white">Real-World Live Estimates Paired with Deterministic Replays</div>
                  <p>
                    Live GBL sets always include latency, dropped frames, quick switches, unknown opponent IVs, and off-meta spice moves. Real-time counters and damage readouts carry a small natural margin of error as high-precision live estimates — built to keep you aware in the moment, then let you scrub and verify every turn cleanly in post-match replay coaching.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2A. FEATURED BATTLES SHOWCASE (@Featured • 5 Curated Coaching & Replay Traces) */}
          <section
            className="rounded-3xl p-6 sm:p-8 border space-y-6"
            style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mk-accent2)' }}>
                  <span>🎬 Curated @Featured Vault (5 Coaching Traces)</span>
                  <span>•</span>
                  <span className="text-teal-300">Post-Match Scrubbing on Desktop, iOS &amp; Android</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                  Real GBL Footage Paired with Deterministic Frame Traces
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                  Every battle below pairs hardware H.264 DVR video with a synchronized <code className="text-teal-300">_deep_trace.jsonl</code> stream in <code className="text-teal-300">@Featured</code>. Click any replay to scrub move counts, What-If timelines, and Stealth/Compact/Full overlays offline.
                </p>
              </div>
              <a
                href="https://dvr.silphscopepvp.com/?user=Featured"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl font-extrabold text-xs border shrink-0 transition hover:brightness-110"
                style={{
                  backgroundColor: 'rgba(var(--mk-accent2-rgb), 0.15)',
                  borderColor: 'var(--mk-accent2)',
                  color: 'var(--mk-accent2)'
                }}
              >
                🎬 Open Full @Featured Vault ↗
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Featured Card 1: ML Pre-Battle Leads Auto-Fade & 3-Tier Progression */}
              <div
                className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:border-teal-400/70"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(0);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS.find(r => r.shareId === 'f_v840_ml_progression') || CANONICAL_FEATURED_REPLAYS[0]);
                    }}
                    className="mk-media-preserve block relative group overflow-hidden bg-[#03060c] w-full text-left cursor-pointer"
                  >
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/prebattle_common_leads_fade.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/prebattle_common_leads_fade_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-[460px] object-contain bg-[#03060c] transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-400 text-slate-950 font-black text-xs shadow">
                        ▶️ Inspect Replay (0:00)
                      </span>
                      <span className="text-[11px] font-mono font-bold text-amber-300">
                        WIN • Master League
                      </span>
                    </div>
                  </button>
                  <div className="p-4 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-slate-950 border border-teal-400/50 text-[10px] font-extrabold text-teal-300">
                      @Featured • 🧭 Leads Fade + 3-Tier
                    </span>
                    <h3 className="font-black text-base text-white">
                      1. Pre-Battle Leads Auto-Fade &amp; 3-Tier Progression
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Keldeo (Resolute), Xerneas &amp; Metagross</strong> vs. <strong>Kyogre, Kyurem (White) &amp; Zacian (Crowned Sword)</strong>. Top 50%-transparent Common Leads guides opening plans before fading out at <code className="text-teal-300">3..2..1..</code> into <code className="text-amber-300">2t vs 3t</code> pacing with Lead Leak Mini-Wave.
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(0);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[0]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 font-bold text-[11px] border border-teal-400/30 cursor-pointer"
                  >
                    ▶️ Start (0:00)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(45);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[0]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-extrabold text-[11px] border border-amber-400/50 cursor-pointer"
                  >
                    🔄 Kyurem Pivot (0:45)
                  </button>
                </div>
              </div>

              {/* Featured Card 2: ML Daily Deep Dive Loss & Gold What-If */}
              <div
                className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:border-teal-400/70"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(35);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[1]);
                    }}
                    className="mk-media-preserve block relative group overflow-hidden bg-[#03060c] w-full text-left cursor-pointer"
                  >
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/featured_v840_ml_whatif.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/featured_v840_ml_whatif_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-[460px] object-contain bg-[#03060c] transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-xs shadow">
                        🔀 What-If @0:35
                      </span>
                      <span className="text-[11px] font-mono font-bold text-rose-300">
                        LOSS • Master League
                      </span>
                    </div>
                  </button>
                  <div className="p-4 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-slate-950 border border-amber-400/50 text-[10px] font-extrabold text-amber-300">
                      @Featured • 🎁 Daily Deep Dive
                    </span>
                    <h3 className="font-black text-base text-white">
                      2. Close Loss Deep Dive &amp; Gold What-If (<code className="text-amber-300">-33% -&gt; 100%</code>)
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Keldeo, Xerneas &amp; Metagross</strong> vs. <strong>S_Mewtwo, Ho-Oh &amp; Garchomp</strong>. Post-battle card highlights <code className="text-rose-300">@60s Fainted Holding Energy (-33% EV)</code> and models the alternate <code className="text-amber-300">@35s Throw Moonblast (50E)</code> branch flipping odds back to <code className="text-emerald-300">100%</code>.
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(35);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[1]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-extrabold text-[11px] border border-amber-400/50 cursor-pointer"
                  >
                    💡 What-If @0:35
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(60);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[1]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-extrabold text-[11px] border border-rose-400/50 cursor-pointer"
                  >
                    📉 Slipped @1:00
                  </button>
                </div>
              </div>

              {/* Featured Card 3: UL Mimikyu Overfarm & Timing A (83%) */}
              <div
                className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:border-teal-400/70"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(29);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[2]);
                    }}
                    className="mk-media-preserve block relative group overflow-hidden bg-[#03060c] w-full text-left cursor-pointer"
                  >
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/featured_v832_ul_win.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/featured_v832_ul_win_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-[460px] object-contain bg-[#03060c] transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-400 text-slate-950 font-black text-xs shadow">
                        ▶️ Inspect Replay (0:29)
                      </span>
                      <span className="text-[11px] font-mono font-bold text-amber-300">
                        WIN • Ultra League
                      </span>
                    </div>
                  </button>
                  <div className="p-4 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-slate-950 border border-teal-400/50 text-[10px] font-extrabold text-teal-300">
                      @Featured • ⏱️ Timing Grade A
                    </span>
                    <h3 className="font-black text-base text-white">
                      3. Timing Grade <code className="text-emerald-300">A (83%)</code> &amp; Disguise Overfarm Win
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Melmetal, Mimikyu &amp; Galarian Moltres</strong> vs. <strong>Tinkaton, Skeledirge &amp; S_Giratina</strong>. Grades throw timing (<code className="text-emerald-300">-1T leaked</code>) and shows how switching onto Moltres at <code className="text-amber-300">@29s</code> (<code className="text-teal-300">+35% EV</code>) recovered alignment cleanly.
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(29);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[2]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-extrabold text-[11px] border border-amber-400/50 cursor-pointer"
                  >
                    🔄 Pivot Timing (0:29)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(125);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[2]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 font-extrabold text-[11px] border border-teal-400/50 cursor-pointer"
                  >
                    🏁 Closer Finish (2:05)
                  </button>
                </div>
              </div>

              {/* Featured Card 4: Great League Multi-Stage Debuff Math */}
              <div
                className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:border-teal-400/70"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(122);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[3]);
                    }}
                    className="mk-media-preserve block relative group overflow-hidden bg-[#03060c] w-full text-left cursor-pointer"
                  >
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/featured_gl_debuff_math.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/featured_gl_debuff_math_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-[460px] object-contain bg-[#03060c] transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-400 text-slate-950 font-black text-xs shadow">
                        ▶️ Inspect Replay (2:02)
                      </span>
                      <span className="text-[11px] font-mono font-bold text-amber-300">
                        WIN • Great League
                      </span>
                    </div>
                  </button>
                  <div className="p-4 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-slate-950 border border-teal-400/50 text-[10px] font-extrabold text-teal-300">
                      @Featured • 🛡️ Stage Math
                    </span>
                    <h3 className="font-black text-base text-white">
                      4. Multi-Stage Debuff &amp; Shield Threshold Scaling
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Shadow Pidgeot, Kanto Ninetales &amp; Fearow</strong> vs. <strong>Shadow Drifblim, Milotic &amp; Corviknight</strong>. Proves live <code className="text-rose-300">[-4..+4]</code> attack/defense stage multipliers while <code className="text-teal-300">lg=between_lead</code> cleanly hides the lead chart post-swap.
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(122);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[3]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 font-bold text-[11px] border border-teal-400/30 cursor-pointer"
                  >
                    ▶️ Jump to Debuff (2:02)
                  </button>
                </div>
              </div>

              {/* Featured Card 5: Mega Master League Roar of Time & Closer Swap */}
              <div
                className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:border-teal-400/70"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(18);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[4]);
                    }}
                    className="mk-media-preserve block relative group overflow-hidden bg-[#03060c] w-full text-left cursor-pointer"
                  >
                    <video
                      src={`${import.meta.env.BASE_URL}screenshots/featured_hero_shiny_dialga.mp4`}
                      poster={`${import.meta.env.BASE_URL}screenshots/featured_hero_shiny_dialga_poster.png`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-[460px] object-contain bg-[#03060c] transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-400 text-slate-950 font-black text-xs shadow">
                        ▶️ Inspect Replay (0:18)
                      </span>
                      <span className="text-[11px] font-mono font-bold text-amber-300">
                        WIN • Mega Master League
                      </span>
                    </div>
                  </button>
                  <div className="p-4 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-slate-950 border border-teal-400/50 text-[10px] font-extrabold text-teal-300">
                      @Featured • ✨ Closer Study
                    </span>
                    <h3 className="font-black text-base text-white">
                      5. Shiny Dialga (Origin) &amp; Closer Alignment Audit
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Scrub to 0:18 in Browser Replay Theater to verify <code className="text-amber-300">Roar of Time (65E)</code> KO windows, Fusion Bolt pacing, and <code className="text-teal-300">1t=1t</code> mirror turn alignment at the top of the screen.
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWatchSeekSec(18);
                      setSelectedWatchReplay(CANONICAL_FEATURED_REPLAYS[4]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 font-bold text-[11px] border border-teal-400/30 cursor-pointer"
                  >
                    ✨ Roar of Time (0:18)
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2B. MINIMAL OPTIONAL LIVE REFERENCE & LOG-ONLY STEALTH ARCHITECTURE */}
          <section
            className="rounded-3xl p-6 sm:p-8 border space-y-6"
            style={{
              background: 'linear-gradient(135deg, rgba(6, 78, 59, 0.35) 0%, rgba(7, 16, 30, 0.96) 55%, rgba(var(--mk-card-rgb), 0.96) 100%)',
              borderColor: 'rgba(16, 185, 129, 0.45)',
              boxShadow: '0 10px 35px rgba(16, 185, 129, 0.10)'
            }}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-300">
                  <span>🔕 Play! Pokémon &amp; Show 6 Tournament Friendly</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-teal-300">Read-Only Screen Capture</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-amber-300">Zero Live Macro Coaching</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Zero-HUD Stealth Recording + Optional 2-Line Pacing &amp; Backline Reference
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Want pure, unassisted matches while still capturing Battle Logs and DVR coaching? Hold the corner emblem for <strong>2.0 seconds</strong> to enter <strong>Log-Only Stealth Mode</strong>: every floating view hides (<code className="text-emerald-300 font-mono">View.GONE</code>), haptics go silent, and background vision records clean video + <code className="text-teal-300 font-mono">_deep_trace.jsonl</code> so you can tap <code className="text-white font-mono bg-slate-900/80 px-1.5 py-0.5 rounded">📊 Battle Log</code> after the set to audit every turn. Prefer a light reference when practicing? Step through adjustable-transparency <strong>3-Tier Damage Modes</strong> or enable the optional <strong className="text-sky-300">$2+</strong> neutral <strong>2-Line Pacing &amp; Backline Strip</strong> (<code className="text-teal-300">🎯 Pace Line</code> / <code className="text-cyan-300">🔮 Backline</code>) and <strong>🛡️ Shield Call Card</strong> — strictly factual pacing context with zero live strategic telling.
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[11.5px] text-emerald-200/90 font-medium">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                    <span><strong>2.0s Press-and-Hold:</strong> Toggles Log-Only Stealth Mode (zero HUD, zero haptics)</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0"></span>
                    <span><strong>Single-Tap Emblem:</strong> Alternates <code className="text-white font-mono bg-slate-900/80 px-1 py-0.5 rounded">Full HUD ↔ Compact HUD</code></span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                    <span><strong>Post-Battle Summary Card:</strong> Inline What-If + 1-Tap <code className="text-white font-mono bg-slate-900/80 px-1 py-0.5 rounded">📊 Battle Log</code></span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2 shrink-0">
                <a
                  href="https://dl.silphscopepvp.com"
                  className="px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 shadow-md hover:brightness-110"
                  style={{ backgroundColor: 'var(--mk-accent)', color: 'var(--mk-cta-text)' }}
                >
                  <span>📱</span>
                  <span>Download APK (v9.60)</span>
                </a>
                <button
                  type="button"
                  onClick={() => onLaunchWebApp('presets')}
                  className="px-4 py-2.5 rounded-xl font-black text-xs border border-amber-400/50 text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 transition cursor-pointer"
                >
                  🌐 Open SilphScope Companion
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl border bg-[#07101E] border-emerald-500/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-white">🔕 Log-Only Stealth (Default-Safe)</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold shrink-0">
                    100% Free
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Zero overlay, zero vibrations. Silently auto-logs opponent 3v3 teams, movesets, and H.264 DVR replays for post-match coaching &amp; free GOBattleLog export.
                </p>
              </div>

              <div className="p-5 rounded-2xl border bg-[#081120] border-teal-400/45 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-white">🪜 3-Tier Reference HUD</span>
                  <span className="px-2 py-0.5 rounded-full bg-teal-400/15 border border-teal-400/45 text-teal-300 text-[10px] font-bold shrink-0">
                    Full % -&gt; Dots -&gt; Counts
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enable Tier 1 <code className="text-teal-300">Full %</code> + Move Timing (<code className="text-teal-300">Lead Leak Mini-Wave</code>) on Free for up to 1 set/day (5 battles), before <code className="text-teal-300">Full %</code> turns off back to unlimited <code className="text-emerald-300">● Colored Dots</code> or <code className="text-amber-300">Counts Only</code> (with timing off) until you re-enable it tomorrow.
                </p>
              </div>

              <div className="p-5 rounded-2xl border bg-[#081120] border-sky-400/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-white">🎯 Neutral Pacing &amp; Shield Card</span>
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-300 text-[10px] font-bold shrink-0">
                    $2+ Supporter (Opt-In)
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Adjustable-transparency <strong>2-Line Pacing &amp; Backline Strip</strong> (<code className="text-teal-300">🎯 Pace Line</code> countdowns &amp; throw timing + <code className="text-cyan-300">🔮 Backline</code> estimates) and incoming <strong>🛡️ Shield Call Card</strong> — no live macro coaching.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border bg-[#0E1B2E]/90 border-[#19304E] space-y-2">
                <div className="w-9 h-9 rounded-xl bg-teal-400/15 border border-teal-400/40 text-teal-300 text-lg flex items-center justify-center">
                  🛡️
                </div>
                <h3 className="font-black text-sm text-white">Zero Game Injection</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Never touches Pokémon GO&apos;s APK, memory, or network traffic. Runs strictly externally without inspecting game packets.
                </p>
              </div>

              <div className="p-4 rounded-2xl border bg-[#0E1B2E]/90 border-[#19304E] space-y-2">
                <div className="w-9 h-9 rounded-xl bg-teal-400/15 border border-teal-400/40 text-teal-300 text-lg flex items-center justify-center">
                  👁️
                </div>
                <h3 className="font-black text-sm text-white">Passive Screen Pixels Only</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Uses Android <code className="text-teal-300">MediaProjection</code> read-only pixels — the same OS capture API used by Poke Genie and Calcy IV.
                </p>
              </div>

              <div className="p-4 rounded-2xl border bg-[#0E1B2E]/90 border-[#19304E] space-y-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/40 text-emerald-300 text-lg flex items-center justify-center">
                  🚫
                </div>
                <h3 className="font-black text-sm text-white">Zero Automation or Macros</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  No taps, macros, or location spoofing. In Stealth Mode all overlay UI is <code className="text-emerald-300 font-mono">View.GONE</code> for pure unassisted play.
                </p>
              </div>

              <div className="p-4 rounded-2xl border bg-[#0E1B2E]/90 border-[#19304E] space-y-2">
                <div className="w-9 h-9 rounded-xl bg-cyan-400/15 border border-cyan-400/40 text-cyan-300 text-lg flex items-center justify-center">
                  🌐
                </div>
                <h3 className="font-black text-sm text-white">SilphScope Companion (Web + iOS)</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  On iPhone, iPad, or Desktop? Run the browser SilphScope Companion for crowd ELO meta, PvPoke rankings, IV Lab, Team Builder &amp; Replay Coaching with zero install.
                </p>
              </div>
            </div>
          </section>

          {/* 3. SILPHSCOPE COMPANION: TEAMS, RECENCY-WEIGHTED META, BUILT IV LAB & FREE EXPORTS */}
          <section className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold">
                  <span>🌐 SILPHSCOPE COMPANION</span>
                  <span>•</span>
                  <span>WEB + MOBILE + IOS</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                  Recency-Weighted Strategy Playbooks, Built IV Lab &amp;{' '}
                  <span style={{ color: 'var(--mk-accent)' }}>Your Exact ELO Meta.</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Static rankings treat every pocket as identical. SilphScope combines your personal <strong className="text-teal-300">all-time meta with recency weighting</strong> (up to 70% weighted toward your latest 25 battles and recent sets), community crowd ELO meta, and PvPoke baseline ratings. Android automates personal battle logging + DVR in the background; iPhone &amp; Desktop users get full access to crowd-sourced ELO meta, PvPoke rankings, Team Builder, <code className="text-emerald-300">📦 Built</code> Pokémon IV Lab, Battle Log review, and Browser Replay Coaching.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className="p-3.5 rounded-2xl border"
                    style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
                  >
                    <div className="font-black text-xs text-teal-300 mb-1">
                      📋 Auto Strategy Playbook + Built IV Lab
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-snug">
                      Save your real IVs &amp; CPs as <code className="text-emerald-300">📦 Built</code> Pokémon in IV Lab, filter ELO Meta cores against what you own, and study all-time team advice weighted toward your latest 25 battles.
                    </p>
                  </div>
                  <div
                    className="p-3.5 rounded-2xl border"
                    style={{ backgroundColor: 'rgba(var(--mk-accent2-rgb), 0.07)', borderColor: 'rgba(var(--mk-accent2-rgb), 0.4)' }}
                  >
                    <div className="font-black text-xs text-amber-300 mb-1">
                      🤝 Battle Logs + Free GOBattleLog Export
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-snug">
                      Separate matchmaking RNG (<code className="text-teal-300">BMF</code>) from execution skill (<code className="text-amber-300">WAE</code>), track timing trends, and export logs in <code className="text-teal-300">[mon1 mon2 mon3]</code> GOBattleLog format 100% free.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onLaunchWebApp('presets')}
                    className="px-4 py-2.5 rounded-xl bg-teal-400 text-slate-950 font-black text-xs cursor-pointer hover:brightness-110 shadow"
                  >
                    ⚔️ Open SilphScope Companion →
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchWebApp('iv_lab')}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-extrabold text-xs cursor-pointer hover:bg-slate-800"
                  >
                    📦 Open IV Lab &amp; Built Roster
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div
                  className="mk-media-preserve rounded-2xl overflow-hidden border-2 shadow-2xl"
                  style={{ borderColor: 'var(--mk-accent)', boxShadow: '0 0 35px rgba(var(--mk-accent-rgb), 0.18)' }}
                >
                  <img
                    src={`${import.meta.env.BASE_URL}screenshots/companion_playbook_preview.png`}
                    alt="SilphScope Companion Team Builder and Recency-Weighted Strategy Playbook"
                    className="w-full h-auto block"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-slate-700/80 shadow-lg">
                    <img
                      src={`${import.meta.env.BASE_URL}screenshots/companion_ivlab_meta.png`}
                      alt="SilphScope Companion ELO Meta with Built Pokemon Filter and Nemesis Analyzer"
                      className="w-full h-auto block"
                    />
                  </div>
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-slate-700/80 shadow-lg">
                    <img
                      src={`${import.meta.env.BASE_URL}screenshots/elo_adaptive_anti_meta_engine.jpg`}
                      alt="SilphScope PvP Live ELO-Adaptive Anti-Meta Generator"
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4. HEAD-TO-HEAD COMPARISONS: vs. PvPoke & vs. GOBattleLog (+ Free GOBattleLog Export!) */}
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-teal-300">
                  ⚔️ Why Trainers Pair SilphScope Companion with Static Tools
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                  Automated DVR + Real Coaching Math Without Monthly Bloat
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectSubpage('compare')}
                className="px-4 py-2 rounded-xl font-extrabold text-xs border border-teal-400/50 text-teal-300 hover:bg-teal-400/10 cursor-pointer shrink-0"
              >
                📊 View Full Deep-Dive Comparison Table →
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Card A: vs PvPoke */}
              <div
                className="rounded-3xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
              >
                <div className="space-y-3">
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-teal-400/40">
                    <img
                      src={`${import.meta.env.BASE_URL}screenshots/silphscope_vs_pvpoke_teambuilder.jpg`}
                      alt="SilphScope PvP Team Builder vs Static PvPoke"
                      className="w-full h-auto block"
                    />
                  </div>
                  <h3 className="text-lg font-black text-white">
                    SilphScope Companion vs. Static Rankings
                  </h3>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>
                      • <strong className="text-teal-300">Asymmetric 9-Shield Matrix (0S/1S/2S)</strong>: Evaluates all 9 shield permutations across ABB, ABC, and Duo-Core roles instead of symmetrical bait assumptions.
                    </li>
                    <li>
                      • <strong className="text-teal-300">Built Pokémon + Anti-Meta Synthesis</strong>: Tests your actual IVs saved in IV Lab against your ELO’s recency-weighted threats.
                    </li>
                    <li>
                      • <strong className="text-amber-300">⚡ Alternate Moveset Synthesis</strong>: Automatically tests surprise off-meta moves to flip your worst core-breakers.
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchWebApp('presets')}
                  className="w-full py-2.5 rounded-xl font-black text-xs bg-teal-400/15 hover:bg-teal-400/25 text-teal-300 border border-teal-400/40 transition cursor-pointer"
                >
                  Open Companion Team Builder →
                </button>
              </div>

              {/* Card B: vs GOBattleLog (+ Friendly Free Export Callout) */}
              <div
                className="rounded-3xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
              >
                <div className="space-y-3">
                  <div className="mk-media-preserve rounded-xl overflow-hidden border border-amber-400/40">
                    <img
                      src={`${import.meta.env.BASE_URL}screenshots/silphscope_vs_gobattlelog_analytics.jpg`}
                      alt="SilphScope PvP Battle Logs vs GOBattleLog"
                      className="w-full h-auto block"
                    />
                  </div>
                  <h3 className="text-lg font-black text-white">
                    Auto-Logged Coaching vs. Manual Web Loggers
                  </h3>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>
                      • <strong className="text-teal-300">100% Automatic Capture (Android)</strong>: Zero manual typing between sets — logs leads, swaps, confirmed moves, and HP% even in Stealth Mode.
                    </li>
                    <li>
                      • <strong className="text-teal-300">What-If Coaching + Skill Math (<code className="font-mono">BMF</code> / <code className="font-mono">WAE</code>)</strong>: Separates blind lead luck from timing discipline and counterfactual move decisions.
                    </li>
                    <li>
                      • <strong className="text-amber-300">🤝 Friendly 1-Click GOBattleLog Export (100% Free Forever)</strong>: Export auto-recorded SilphScope logs in native <code className="text-teal-300">[mon1 mon2 mon3]</code> GOBattleLog format for free anytime.
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchWebApp('battle_log')}
                  className="w-full py-2.5 rounded-xl font-black text-xs bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/40 transition cursor-pointer"
                >
                  Explore Battle Logs &amp; Free GOBattleLog Export →
                </button>
              </div>
            </div>
          </section>

          {/* 5. 4-TIER MEMBERSHIP MATRIX & PRIORITY SUPPORT QUEUE */}
          <section
            id="pricing"
            className="rounded-3xl p-6 sm:p-8 border space-y-6"
            style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  💎 Community-First Pricing • No Forced Subscriptions
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                  Learn Free Forever. Upgrade Only for Unlimited Full Coaching &amp; Cloud DVR.
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                  Subscribing to <strong>Legend Pro</strong> or <strong>VIP</strong> even once permanently grants you <strong className="text-amber-300">🏅 Lifetime Supporter (Alumni)</strong> status forever—keeping unlimited <strong>Full % Damage</strong>, the neutral <strong>🎯 Pace Line / 🔮 Backline Strip</strong>, incoming <strong>🛡️ Shield Call Card</strong>, unlimited Common Leads w/ <code>WIN/BAD</code> &amp; <code>0S/1S</code> plans, Full-Battle Leak Waves, Timing Grades (S–D), and <strong>25 Local DVR Videos (+ 5 ⭐ Local Pins)</strong> unlocked even if your seasonal pass expires.
                </p>
              </div>

              {/* Pre-Checkout Trainer ID Binding Input */}
              <div
                className="p-3 rounded-2xl border flex flex-col gap-1.5 min-w-[270px]"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent)' }}
              >
                <label className="text-[11px] font-extrabold text-teal-300">
                  🎮 Optional: Enter Trainer ID to Auto-Bind Checkout:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={webScreenName}
                    onChange={(e) => onChangeWebScreenName(e.target.value)}
                    placeholder="e.g. sportsfan986"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={onOpenMembershipModal}
                    className="px-2.5 py-1.5 rounded-lg bg-teal-400/20 border border-teal-400/50 text-teal-300 font-bold text-[11px] cursor-pointer"
                  >
                    🔑 Have Key?
                  </button>
                </div>
              </div>
            </div>

            {/* 4-Tier Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Tier 1: Free */}
              <div
                className="rounded-2xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-slate-200">🆓 Free Community</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                      Forever
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white">$0</div>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>🪜 <strong>Opt-In Tier 1 Full % (Up to 1 Set/Day)</strong> -&gt; turns off back to unlimited <strong>● Dots</strong> &amp; <strong>Counts Only</strong> until re-enabled tomorrow</li>
                    <li>🎁 <strong>1st Meaningful Battle/Day Deep Dive</strong> (<code>&gt;=12%</code> swing or <code>&gt;=2T</code> leaked unlocks 3-Line Curve + Gold What-If!)</li>
                    <li>🧭 <strong>5/Day Reference Common Leads</strong> + Free <strong>Log-Only Stealth Mode</strong> &amp; 9-Shield Matrix</li>
                    <li>📊 <strong>Current Season Auto-Logs + Free 1-Click GOBattleLog Export</strong></li>
                    <li>🎥 <strong>5 Local DVR Videos + 2 ⭐ Pins</strong> (15 FPS) &amp; <strong>GL + ML Builder + Companion</strong></li>
                  </ul>
                </div>
                <a
                  href="https://dl.silphscopepvp.com"
                  className="w-full py-2.5 rounded-xl font-black text-xs text-center bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition"
                >
                  📱 Download Free APK
                </a>
              </div>

              {/* Tier 2: Lifetime Supporter ($2) */}
              <div
                className="rounded-2xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent)' }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-sky-300">🏅 Lifetime Supporter</span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold border border-sky-400/40">
                      One-Time / Alumni
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white">
                    $2 <span className="text-xs font-normal text-slate-400">One-Time Forever</span>
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>💯 <strong>Unlimited Full % Damage + Full-Battle Leak Wave</strong> across switches</li>
                    <li>🎯 <strong>2-Line Pacing &amp; Backline Strip + 🛡️ Shield Call Card</strong> unlocked forever</li>
                    <li>🧭 <strong>Unlimited Common Leads</strong> w/ <code>WIN/BAD</code> &amp; <code>0S/1S</code> plans + Team Reminders</li>
                    <li>📜 <strong>Unlimited Lifetime Battle Log History</strong> + <strong>Core 3 Open Leagues (GL + UL + ML)</strong></li>
                    <li>🎥 <strong>25 Local DVR Videos + 5 ⭐ Local Pins</strong> &amp; <strong>S–D Timing + Top-1 Turning Point</strong></li>
                    <li>🛠️ <strong>P3 Supporter Diagnostic Priority Badge</strong></li>
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <a
                    href={stripeSupporterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-2.5 rounded-xl font-black text-xs text-center bg-sky-500 hover:bg-sky-400 text-slate-950 transition shadow-lg"
                  >
                    💳 Unlock Supporter ($2 One-Time)
                  </a>
                  <a
                    href="https://buymeacoffee.com/silphscopepvp/e/595787"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-1.5 rounded-lg font-bold text-[11px] text-center text-amber-300 hover:bg-amber-400/10 border border-amber-400/30 transition"
                  >
                    ☕ Or $2 on Buy Me a Coffee
                  </a>
                </div>
              </div>

              {/* Tier 3: Legend Pro ($3 Intro / $6 Season) */}
              <div
                className="rounded-2xl p-5 border-2 flex flex-col justify-between space-y-4 relative"
                style={{
                  backgroundColor: 'var(--mk-card-alt)',
                  borderColor: 'var(--mk-accent)',
                  boxShadow: '0 0 28px rgba(var(--mk-accent-rgb), 0.22)'
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-teal-300">🏆 Legend Pro</span>
                    <span className="px-2 py-0.5 rounded-full bg-teal-400 text-slate-950 text-[10px] font-black">
                      MOST POPULAR
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white">
                    $6<span className="text-xs font-normal text-slate-300">/90d Season ($2/mo)</span>
                  </div>
                  <div className="text-[11px] font-bold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg px-2 py-1">
                    🎉 Day 15+ First-Season Intro: $3 for Remainder of Season!
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>🔬 <strong>Unlimited 3-Line Win-Prob Curves + Gold What-If Counterfactuals</strong> &amp; Turning Points</li>
                    <li>📋 <strong>Auto Strategy Playbooks</strong> (all-time weighted toward your latest 25 battles) + <strong>📝 Custom Coach Notes</strong></li>
                    <li>🧭 <strong>Next-Set Playbook Cue &amp; Custom Note Synced</strong> onto Pre-Battle Common Leads</li>
                    <li>☁️ <strong>50 Rolling + 10 Starred Cloud DVR Replays (2 GB R2)</strong> + <strong>50 Local DVR (+10 ⭐)</strong></li>
                    <li>🏆 <strong>All Limited, Mega &amp; Show 6 Specialty Cups</strong> + <strong>5 Curated Playstyle Slots / Arch (15 teams: Best + Beatdown + Pace + Bulk + 🌶️ Spice) + Alt Movesets</strong></li>
                    <li>🏅 <strong>Includes Permanent Supporter Alumni Status</strong> &amp; P2 Priority Queue</li>
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <a
                    href={stripeProSeasonUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-2.5 rounded-xl font-black text-xs text-center bg-teal-400 hover:bg-teal-300 text-slate-950 transition shadow-lg"
                  >
                    💳 Legend Pro Season Pass ($6)
                  </a>
                  <div className="grid grid-cols-2 gap-1.5">
                    <a
                      href={stripeProIntroUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-1.5 rounded-lg font-extrabold text-[10.5px] text-center bg-amber-400/20 text-amber-300 border border-amber-400/40 hover:bg-amber-400/30"
                    >
                      ✨ $3 Intro Promo
                    </a>
                    <a
                      href="https://buymeacoffee.com/silphscopepvp/e/595788"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-1.5 rounded-lg font-bold text-[10.5px] text-center text-slate-300 border border-slate-700 hover:bg-slate-800"
                    >
                      ☕ BMC ($6)
                    </a>
                  </div>
                </div>
              </div>

              {/* Tier 4: VIP / Coach ($5 Intro / $10 Season) */}
              <div
                className="rounded-2xl p-5 border flex flex-col justify-between space-y-4"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent2)' }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-amber-300">👑 VIP / Coach</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-bold border border-amber-400/40">
                      30 FPS + Set Reels
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white">
                    $10<span className="text-xs font-normal text-slate-300">/90d Season ($3.33/mo)</span>
                  </div>
                  <div className="text-[11px] font-bold text-teal-300 bg-teal-400/10 border border-teal-400/30 rounded-lg px-2 py-1">
                    🎉 Day 15+ First-Season Intro: $5 for Remainder of Season!
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1.5">
                    <li>🎥 <strong>30 FPS Smooth Hardware DVR</strong> (Decoupled 900 kbps CBR)</li>
                    <li>☁️ <strong>150 Rolling (365d) + 25 Starred Cloud Replays (4 GB R2)</strong></li>
                    <li>📱 <strong>25–200 Local DVR Slider + 25 ⭐ Local Pins</strong></li>
                    <li>🎓 <strong>5-Battle Set Coach Audits &amp; /watch/set Highlight Reels</strong></li>
                    <li>🔗 <strong>14-Day ?reviewToken= External Coach Review Links</strong> + All Pro Playbooks &amp; What-If</li>
                    <li>🏅 <strong>Permanent Supporter Alumni Status + P1 Direct Telegram Queue</strong></li>
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <a
                    href={stripeVipSeasonUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-2.5 rounded-xl font-black text-xs text-center bg-amber-400 hover:bg-amber-300 text-slate-950 transition shadow-lg"
                  >
                    👑 VIP / Coach Season Pass ($10)
                  </a>
                  <div className="grid grid-cols-2 gap-1.5">
                    <a
                      href={stripeVipIntroUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-1.5 rounded-lg font-extrabold text-[10.5px] text-center bg-teal-400/20 text-teal-300 border border-teal-400/40 hover:bg-teal-400/30"
                    >
                      ✨ $5 Intro Promo
                    </a>
                    <a
                      href="https://buymeacoffee.com/silphscopepvp/e/595789"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-1.5 rounded-lg font-bold text-[10.5px] text-center text-slate-300 border border-slate-700 hover:bg-slate-800"
                    >
                      ☕ BMC ($10)
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6. VERSION EVOLUTION HISTORY & FUTURE ROADMAP INFOGRAPHIC */}
          <VersionRoadmapInfographic />
        </main>
      )}

      {/* =====================================================================
          SUBPAGE 2: HOW TO USE THE OVERLAY & 3-TIER PROGRESSION GUIDE ('guide')
         ===================================================================== */}
      {activeSubpage === 'guide' && (
        <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 py-8 sm:py-12 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-teal-300">
                📖 Visual Field Manual • Coaching First, Progression &amp; Stealth HUD
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-white mt-1">
                How SilphScope Progresses From Full % Training Wheels to Pure Counts
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                Built with adjustable transparency so Pokémon GO&apos;s health bars, nameplates, and charged-move buttons stay crisp — or toggle Log-Only Stealth Mode for zero HUD during live sets and review everything cleanly after matches.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchWebApp('presets')}
              className="px-4 py-2.5 rounded-xl font-black text-xs bg-teal-400 text-slate-950 cursor-pointer shrink-0 shadow-lg"
            >
              ⚔️ Open SilphScope Companion →
            </button>
          </div>

          {/* Annotated Breakdown with Showcase Frames */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 flex flex-col items-center gap-4">
              <div
                className="mk-media-preserve rounded-3xl p-2 border-2 shadow-2xl w-full max-w-[440px]"
                style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent)' }}
              >
                <img
                  src={`${import.meta.env.BASE_URL}screenshots/progression_3tier_showcase_poster.png`}
                  alt="3-Tier Damage Display Progression: Full %, Colored Dots, and Counts Only"
                  className="rounded-2xl w-full h-auto block"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 w-full max-w-[440px]">
                <div
                  className="mk-media-preserve rounded-2xl p-1.5 border-2 shadow-xl"
                  style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent2)' }}
                >
                  <img
                    src={`${import.meta.env.BASE_URL}screenshots/prebattle_common_leads_fade_poster.png`}
                    alt="Pre-Battle Common Leads Card Fading Cleanly Before Battle Start"
                    className="rounded-xl w-full h-auto block"
                  />
                </div>
                <div
                  className="mk-media-preserve rounded-2xl p-1.5 border-2 shadow-xl"
                  style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent)' }}
                >
                  <img
                    src={`${import.meta.env.BASE_URL}screenshots/featured_v840_ml_whatif_poster.png`}
                    alt="Post-Battle Summary Card with 3-Line Win-Prob Curve and What-If Analysis"
                    className="rounded-xl w-full h-auto block"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {[
                {
                  step: 'Pre-Battle • Common Leads Auto-Fade Card',
                  badge: '5/Day Reference (Free) • Unlimited WIN/BAD ($2+)',
                  desc: 'Displays common openers at your ELO over the lobby slate using clean S_ Shadow tags, opening fast-move counts, and your recency-weighted Strategy Playbook cue + Custom Advice. Automatically fades out cleanly right before "3... 2... 1..." battle start.'
                },
                {
                  step: 'Row 1 • Mirrored Live Header & Provenance Pills',
                  badge: '[HP%, E, 🛡️] | Shadow: 🟣 ON ✓ / OFF ✓ / N/A | Form ✓',
                  desc: 'Displays your active Pokémon on the left and opponent on the right, plus 3D HSV Shadow verification and automatic Form ✓ disambiguation. Single-tapping the top-left crest alternates Full HUD <-> Compact HUD; holding for 2.0s toggles Log-Only Stealth Mode; idle bars keep 📊 Battle Log handy.'
                },
                {
                  step: 'Row 2 • Active Matchup & Synchronized Swap Timers',
                  badge: 'Swap: 12s | Opp: 2s + Single 80ms Haptic Pulse',
                  desc: 'Tracks both 45-second switch clocks independently and optionally pulses once below 5s so sudden snipes never surprise you.'
                },
                {
                  step: 'Rows 3 & 4 • Gradual 3-Tier Damage Progression & Leak Mini-Wave',
                  badge: 'Full % (Opt-In Up to 1 Set/Day Free) -> ● Dots -> Counts Only',
                  desc: 'Stage 1 (Full %: can be enabled for up to 1 set/day on Free, unlimited $2+) pairs exact % damage across all 3 slots with Move Timing (Lead Leak Mini-Wave) to teach matchups fast before turning off back to ● Dots until re-enabled the next day; Stage 2 (● Colored Dots, unlimited Free) and Stage 3 (Counts Only) turn Move Timing off to drop the training wheels.'
                },
                {
                  step: 'Row 5 • Optional Neutral 2-Line Pacing & Backline Strip ($2+)',
                  badge: '🎯 Pace Line & 🔮 Backline • No Live Macro Advice',
                  desc: 'Opt-in ($2+ Supporter & Alumni) bottom/top strip shows factual safe-farm countdowns, optimal throw reminders in active leaks (🎯 Pace Line), estimated opponent backline cores (🔮 Backline), and incoming 🛡️ Shield Call Card damage estimates — without live strategic telling.'
                },
                {
                  step: 'Post-Battle • Daily Deep Dive Summary Card & Inline What-If',
                  badge: '1st Meaningful Battle/Day Free (WIN/LOSS >=12% or >=2T)',
                  desc: 'As soon as a battle ends, the compact Summary Card plots your 3-Line Win-Prob sparkline, Gold What-If alternative branches, S–D Timing Grade, and actionable bullets — plus 1-tap 📊 Battle Log & Cloud DVR upload.'
                },
                {
                  step: 'Tournament Compliance • Log-Only Stealth Mode',
                  badge: '100% Invisible HUD • 0 Haptics • Headless Auto-Log & DVR',
                  desc: 'Activate via Settings or 2.0s crest hold: all floating HUD views become View.GONE and haptics go silent during play while background capture records clean H.264 video + _deep_trace.jsonl for post-set coaching.'
                }
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-4 rounded-2xl border space-y-1.5"
                  style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-black text-sm sm:text-base text-teal-300">{item.step}</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-950 border border-amber-400/40 text-amber-300 font-mono text-[10.5px] font-bold">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
          SUBPAGE 3: DEEP-DIVE COMPARISONS & COMBAT MATH ('compare')
         ===================================================================== */}
      {activeSubpage === 'compare' && (
        <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 py-8 sm:py-12 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                ⚔️ Side-by-Side Feature &amp; Coaching Comparison
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-white mt-1">
                SilphScope PvP vs. PvPoke &amp; GOBattleLog
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                See how SilphScope combines retroactive DVR coaching, gradual skill-progression tooling, and recency-weighted ELO meta analysis — while staying 100% compatible with free GOBattleLog exports.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchWebApp('battle_log')}
              className="px-4 py-2.5 rounded-xl font-black text-xs bg-amber-400 text-slate-950 cursor-pointer shrink-0 shadow-lg"
            >
              📜 Open Battle Logs &amp; Free Export →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="mk-media-preserve rounded-2xl overflow-hidden border border-teal-400/40">
              <img
                src={`${import.meta.env.BASE_URL}screenshots/silphscope_vs_pvpoke_teambuilder.jpg`}
                alt="SilphScope vs PvPoke Team Builder"
                className="w-full h-auto block"
              />
            </div>
            <div className="mk-media-preserve rounded-2xl overflow-hidden border border-amber-400/40">
              <img
                src={`${import.meta.env.BASE_URL}screenshots/silphscope_vs_gobattlelog_analytics.jpg`}
                alt="SilphScope vs GOBattleLog Analytics"
                className="w-full h-auto block"
              />
            </div>
          </div>

          {/* Comprehensive Feature Matrix Table */}
          <div
            className="rounded-2xl border overflow-x-auto"
            style={{ backgroundColor: 'var(--mk-card)', borderColor: 'var(--mk-border)' }}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-300">
                  <th className="p-3.5 font-black">Capability / Feature</th>
                  <th className="p-3.5 font-black text-teal-300">🛡️ SilphScope PvP</th>
                  <th className="p-3.5 font-black text-slate-400">PvPoke.com</th>
                  <th className="p-3.5 font-black text-slate-400">GOBattleLog.com</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {[
                  [
                    'Post-Match Retroactive Coaching (3-Line Win-Prob Curve, What-If & S–D Timing)',
                    '✅ Auto Daily Deep Dive Free + Unlimited Pro / VIP',
                    'Manual 1v1 Setup Only',
                    '❌ None'
                  ],
                  [
                    'Auto Strategy Playbook & All-Time Recency-Weighted ELO Meta',
                    '✅ All-Time Weighted Toward Latest 25 Battles + Built IV Filter',
                    'Static Theoretical Rankings Only',
                    'Crowd Scrubbed Charts ($5–$20/mo)'
                  ],
                  [
                    'Synchronized H.264 Battle DVR + Web Replay Theater',
                    '✅ 15/30 FPS DVR + dvr.silphscopepvp.com',
                    '❌ None',
                    '❌ None'
                  ],
                  [
                    'Tournament-Compliant Log-Only Stealth Mode (0 HUD / 0 Haptics + Headless DVR)',
                    '✅ Built-In & Free Across All Tiers',
                    '—',
                    '—'
                  ],
                  [
                    'Gradual 3-Tier HUD Progression (Full % -> ● Dots -> Counts Only)',
                    '✅ Opt-In Full % (Up to 1 Set/Day) + Unlimited Dots & Counts Free',
                    '❌ Web-Only',
                    '❌ Web-Only'
                  ],
                  [
                    'Automatic OCR Battle Logging (No Manual Typing)',
                    '✅ Automatic 3v3 + Moves + HP% (Android)',
                    '❌ None',
                    '❌ Manual Entry Required'
                  ],
                  [
                    '1-Click GOBattleLog Format Export ([mon1 mon2 mon3])',
                    '✅ 100% Free in All Tiers',
                    '—',
                    'Native Format'
                  ],
                  [
                    'Objective Skill Math (BMF Matchmaking Luck vs. WAE Skill)',
                    '✅ Full BMF, WAE & Safe-Swap MVP Grades',
                    '❌ None',
                    '❌ Win/Loss Count Only'
                  ],
                  [
                    '5-Battle Set Highlight Reels (/watch/set) & 14-Day External Coach Review Links',
                    '✅ Built-In (VIP / Coach)',
                    '❌ None',
                    '❌ None'
                  ],
                  [
                    'Cost',
                    '✅ $0 Free (Daily Deep Dive) • $2 Lifetime Supporter • $2/mo eff. Pro',
                    '$0 (Ad-Supported Web)',
                    '$5/mo – $20/mo Subscription'
                  ]
                ].map(([feat, ss, pvp, gbl]) => (
                  <tr key={feat} className="hover:bg-slate-900/40">
                    <td className="p-3.5 font-bold text-white">{feat}</td>
                    <td className="p-3.5 font-extrabold text-teal-300">{ss}</td>
                    <td className="p-3.5 text-slate-400">{pvp}</td>
                    <td className="p-3.5 text-slate-400">{gbl}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </main>
      )}

      {/* SUBPAGE: CLOUD DVR REPLAY VAULT (DEFAULT VIEW ON LAUNCH) */}
      {activeSubpage === 'vault' && (
        <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 py-4 w-full space-y-4 animate-fadeIn">
          {/* Copied Feedback Toast */}
          {copiedMsg && (
            <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-teal-400 text-slate-950 font-black text-xs shadow-2xl flex items-center gap-2 border border-teal-300 animate-bounce">
              <span>✓</span>
              <span>{copiedMsg}</span>
            </div>
          )}

          {/* Search, Trainer Selector & Filter Bar (Compact & Sleek) */}
          <div
            className="p-3.5 sm:p-4 rounded-2xl border shadow-xl space-y-3"
            style={{
              backgroundColor: 'var(--mk-card)',
              borderColor: 'var(--mk-border)',
              boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)'
            }}
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              {/* Trainer Input Bar */}
              <div className="flex items-center gap-2 flex-1">
                <div className="relative flex-1">
                  <span className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400 text-xs font-mono">
                    👤
                  </span>
                  <input
                    type="text"
                    value={vaultInputUser}
                    onChange={(e) => setVaultInputUser(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setVaultUser(vaultInputUser);
                        fetchVaultReplays(vaultInputUser);
                      }
                    }}
                    placeholder="Enter Trainer Screen Name or @Featured"
                    className="w-full pl-9 pr-3 py-2 rounded-xl font-mono font-bold text-xs border text-white placeholder-slate-500 focus:outline-none focus:border-teal-400 transition"
                    style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVaultUser(vaultInputUser);
                    fetchVaultReplays(vaultInputUser);
                  }}
                  className="px-3.5 py-2 rounded-xl font-extrabold text-xs border transition hover:border-teal-400 text-white cursor-pointer flex items-center gap-1.5 flex-shrink-0"
                  style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-accent)' }}
                >
                  <span>🔍</span>
                  <span>View</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVaultInputUser('Featured');
                    setVaultUser('Featured');
                    fetchVaultReplays('Featured');
                  }}
                  className="px-3 py-2 rounded-xl font-extrabold text-xs border transition hover:border-amber-400 text-amber-300 cursor-pointer flex items-center gap-1 flex-shrink-0"
                  style={{
                    backgroundColor: 'rgba(var(--mk-accent2-rgb), 0.12)',
                    borderColor: 'rgba(var(--mk-accent2-rgb), 0.45)'
                  }}
                >
                  <span>⭐</span>
                  <span>@Featured</span>
                </button>
                {(webScreenName || localStorage.getItem('sspvp_vault_user') || localStorage.getItem('gbl_web_screen_name_v700')) && (
                  <button
                    type="button"
                    onClick={() => {
                      const myName = (webScreenName || localStorage.getItem('sspvp_vault_user') || localStorage.getItem('gbl_web_screen_name_v700') || '').trim();
                      if (myName && myName.toLowerCase() !== 'featured') {
                        setVaultInputUser(myName);
                        setVaultUser(myName);
                        fetchVaultReplays(myName);
                      }
                    }}
                    className="px-3 py-2 rounded-xl font-extrabold text-xs border border-teal-400/40 bg-teal-950/40 text-teal-300 hover:text-white transition cursor-pointer flex items-center gap-1 flex-shrink-0"
                    title="Switch to your personal DVR Replay Vault"
                  >
                    <span>👤</span>
                    <span>My Vault</span>
                  </button>
                )}
              </div>

              {/* Share & Owner Action Buttons */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      `https://dvr.silphscopepvp.com/vault?user=${encodeURIComponent(vaultUser)}`,
                      'Vault URL'
                    )
                  }
                  className="px-2.5 py-2 rounded-lg font-bold text-xs border transition hover:border-slate-500 text-slate-300 cursor-pointer flex items-center gap-1"
                  style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'var(--mk-border)' }}
                >
                  <span>📋</span>
                  <span>Share</span>
                </button>
                {isVaultOwner ? (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem('sspvp_vault_session');
                      localStorage.removeItem('sspvp_vault_user');
                      localStorage.removeItem('sspvp_pending_gh_device');
                      clearSharedVaultCookies();
                      setIsVaultOwner(false);
                      setVaultUser('Featured');
                      setVaultInputUser('Featured');
                      onVaultLogout?.();
                      fetchVaultReplays('Featured');
                    }}
                    className="px-2.5 py-2 rounded-lg font-bold text-xs border border-rose-500/40 bg-rose-950/40 text-rose-300 hover:text-white transition cursor-pointer flex items-center gap-1"
                    title="Sign out of owner session"
                  >
                    <span>🚪</span>
                    <span>Log Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOwnerLoginOpen(true)}
                    className="px-2.5 py-2 rounded-lg font-bold text-xs border transition hover:border-amber-400 text-amber-300 cursor-pointer flex items-center gap-1"
                    style={{ backgroundColor: 'var(--mk-card-alt)', borderColor: 'rgba(var(--mk-accent2-rgb), 0.35)' }}
                  >
                    <span>🔐</span>
                    <span>Owner Login</span>
                  </button>
                )}
              </div>
            </div>

            {/* Vault Summary & Filter Tabs */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-300 flex-wrap">
                <span className="font-bold text-teal-300">@{vaultUser}</span>
                {isVaultOwner && vaultUser.toLowerCase() !== 'featured' && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-teal-400/20 text-teal-300 border border-teal-400/40">
                    👑 Owner
                  </span>
                )}
                <span>•</span>
                <span className="text-amber-300">⭐ {vaultStats.starred} Starred</span>
                <span>•</span>
                <span className="text-cyan-300">🌐 {vaultStats.public} Public</span>
                {isVaultOwner && (
                  <>
                    <span>•</span>
                    <span className="text-slate-400">🔒 {vaultStats.private} Private</span>
                  </>
                )}
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(isVaultOwner ? (['all', 'starred', 'public', 'private'] as const) : (['all', 'starred', 'public'] as const)).map((filter) => {
                  const labels = {
                    all: `All (${vaultStats.total})`,
                    starred: `⭐ Starred (${vaultStats.starred})`,
                    public: `🌐 Public (${vaultStats.public})`,
                    private: `🔒 Private (${vaultStats.private})`
                  };
                  const active = vaultFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setVaultFilter(filter)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'bg-teal-400 text-slate-950 font-black shadow'
                          : 'bg-[#081120] text-slate-300 hover:text-white border border-[#19304E]'
                      }`}
                    >
                      {labels[filter]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tiered League (CP) & Cup Filters (Matches Android Battle Logs) */}
            {vaultReplays.length > 0 && (() => {
              const tierCounts = {
                ALL: vaultReplays.length,
                GREAT: vaultReplays.filter((r) => resolveDvrCpTier(r.league) === 'GREAT').length,
                ULTRA: vaultReplays.filter((r) => resolveDvrCpTier(r.league) === 'ULTRA').length,
                MASTER: vaultReplays.filter((r) => resolveDvrCpTier(r.league) === 'MASTER').length
              };
              const tierScopedReplays =
                vaultCpTier === 'ALL'
                  ? vaultReplays
                  : vaultReplays.filter((r) => resolveDvrCpTier(r.league) === vaultCpTier);
              const availableCups = sortDvrCupsWithinTier(
                tierScopedReplays.map((r) => stripDvrLeagueCpSuffix(r.league)).filter(Boolean)
              );
              const tierAllLabel =
                vaultCpTier === 'ALL'
                  ? `All Cups (${tierScopedReplays.length})`
                  : vaultCpTier === 'GREAT'
                    ? `All Great Cups (${tierScopedReplays.length})`
                    : vaultCpTier === 'ULTRA'
                      ? `All Ultra Cups (${tierScopedReplays.length})`
                      : `All Master Cups (${tierScopedReplays.length})`;
              const tierButtons: Array<{ key: DvrCpTier; label: string }> = [
                { key: 'ALL', label: `All Leagues (${tierCounts.ALL})` },
                { key: 'GREAT', label: `Great (${tierCounts.GREAT})` },
                { key: 'ULTRA', label: `Ultra (${tierCounts.ULTRA})` },
                { key: 'MASTER', label: `Master (${tierCounts.MASTER})` }
              ];
              const cleanVaultCupFilter = stripDvrLeagueCpSuffix(vaultCupFilter);
              return (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-400 mr-1">🏆 League:</span>
                    {tierButtons.map((tb) => {
                      const active = vaultCpTier === tb.key;
                      return (
                        <button
                          key={tb.key}
                          type="button"
                          onClick={() => {
                            setVaultCpTier(tb.key);
                            setVaultCupFilter('ALL');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'bg-cyan-400 text-slate-950 font-black shadow'
                              : 'bg-[#081120] text-slate-300 hover:text-white border border-[#19304E]'
                          }`}
                        >
                          {tb.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">🏅 Cup:</span>
                    <select
                      value={availableCups.some((c) => c.toUpperCase() === cleanVaultCupFilter.toUpperCase()) ? cleanVaultCupFilter : 'ALL'}
                      onChange={(e) => setVaultCupFilter(e.target.value)}
                      className="px-2.5 py-1 rounded-lg bg-[#081120] border border-[#19304E] text-cyan-200 font-bold text-xs focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      <option value="ALL">{tierAllLabel}</option>
                      {availableCups.map((cup) => {
                        const count = tierScopedReplays.filter(
                          (r) => stripDvrLeagueCpSuffix(r.league).toUpperCase() === cup.toUpperCase()
                        ).length;
                        return (
                          <option key={cup} value={cup}>
                            {formatDvrCupLabel(cup, vaultCpTier)} ({count})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              );
            })()}

            {/* Owner Vault Privacy & Storage Quota Bar */}
            {isVaultOwner && vaultUser.toLowerCase() !== 'featured' && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-300 whitespace-nowrap">🌐 Vault Privacy:</span>
                  <select
                    value={vaultVisibility}
                    onChange={(e) => handleUpdateVaultVisibility(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[#081120] border border-[#19304E] text-teal-200 font-bold text-[11px] focus:outline-none focus:border-teal-400 cursor-pointer"
                  >
                    <option value="public_only">🔒 Private (Only Public Videos Shared)</option>
                    <option value="starred_only">⭐ Only Starred Shared</option>
                    <option value="starred_and_public">⭐+🌐 Starred + Public Shared</option>
                    <option value="all">🌐 All Videos Shared Publicly</option>
                    <option value="none">🚫 No Videos Without Login</option>
                  </select>
                </div>
                {vaultUsageInfo && (
                  <div className="font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                    <span>
                      ☁️ {vaultUsageInfo.usedMb.toFixed(1)}/{vaultUsageInfo.maxStorageMb} MB
                    </span>
                    <span>•</span>
                    <span>
                      Rolling {vaultUsageInfo.rollingCount}/{vaultUsageInfo.maxRollingBattles}
                    </span>
                    <span>•</span>
                    <span className="text-amber-300">
                      ⭐ {vaultUsageInfo.pinnedCount}/{vaultUsageInfo.maxPinnedBattles}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Replays Grid */}
          {loadingVault ? (
            <div className="p-12 text-center rounded-2xl border border-slate-800 bg-[#0E1B2E] space-y-3">
              <div className="inline-block w-8 h-8 border-3 border-teal-400 border-t-transparent rounded-full animate-spin"></div>
              <div className="text-sm font-bold text-teal-300">Fetching DVR Replays for @{vaultUser}...</div>
            </div>
          ) : (
            <div className="space-y-4">
              {(() => {
                const filtered = vaultReplays.filter((item) => {
                  if (vaultCpTier !== 'ALL' && resolveDvrCpTier(item.league) !== vaultCpTier) {
                    return false;
                  }
                  if (
                    vaultCupFilter !== 'ALL' &&
                    stripDvrLeagueCpSuffix(item.league).toUpperCase() !== stripDvrLeagueCpSuffix(vaultCupFilter).toUpperCase()
                  ) {
                    return false;
                  }
                  if (vaultFilter === 'starred') return item.isPinned;
                  if (vaultFilter === 'public') return item.isPublic;
                  if (vaultFilter === 'private') return !item.isPublic;
                  return true;
                });

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center rounded-2xl border border-slate-800 bg-[#0E1B2E] space-y-3">
                      <div className="text-3xl">🎬</div>
                      <div className="text-base font-bold text-white">No replays found in this view</div>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        Record battles in the SilphScope Android App with 1-Battle DVR to stream and store your battle traces here.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setVaultInputUser('Featured');
                          setVaultUser('Featured');
                          fetchVaultReplays('Featured');
                        }}
                        className="px-4 py-2 rounded-xl bg-teal-400 text-slate-950 font-black text-xs hover:bg-teal-300 transition"
                      >
                        Browse @Featured Showcase Battles
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filtered.map((item) => {
                      const isWin = item.result?.toUpperCase().includes('WIN');
                      const mbSize = (((item.totalBytes || item.videoBytes || 0)) / (1024 * 1024)).toFixed(1);
                      const canManageItem = isVaultOwner && vaultUser.toLowerCase() !== 'featured';
                      const isAdminOwner = canManageItem && vaultUser.toLowerCase() === 'sportsfan986';
                      const isItemFlagged = Boolean(item.manuallyFlagged || item.userIssueNote);
                      const isBusy = vaultActionBusyId === item.shareId;
                      return (
                        <div
                          key={item.shareId}
                          className="rounded-2xl border p-4.5 flex flex-col justify-between gap-4 transition hover:border-teal-400/50 hover:shadow-xl"
                          style={{
                            backgroundColor: 'var(--mk-card)',
                            borderColor: item.isPinned ? 'var(--mk-accent)' : 'var(--mk-border)',
                            boxShadow: item.isPinned ? '0 0 16px rgba(var(--mk-accent-rgb), 0.12)' : 'none'
                          }}
                        >
                          {/* Card Header */}
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${
                                    isWin
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  }`}
                                >
                                  {item.result || 'BATTLE'}
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                                  {stripDvrLeagueCpSuffix(item.league)}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono font-bold text-slate-400">
                                {mbSize} MB • {item.durationSec}s
                              </span>
                            </div>

                            {/* Matchup Summary */}
                            <div className="text-sm font-extrabold text-white leading-snug">
                              {item.showcaseTitle || item.matchupSummary}
                            </div>

                            {/* Badges / Diagnostics */}
                            <div className="flex items-center gap-2 flex-wrap text-[11px]">
                              <span className="font-mono text-slate-400">
                                @{item.screenName || vaultUser}
                              </span>
                              {formatDvrLocalDateTime(item.createdAt || item.uploadedAt) && (
                                <span className="font-mono text-slate-400">
                                  • 🕒 {formatDvrLocalDateTime(item.createdAt || item.uploadedAt)}
                                </span>
                              )}
                              {item.isPinned && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40 font-bold">
                                  ⭐ Starred
                                </span>
                              )}
                              {item.isPublic ? (
                                <span className="px-2 py-0.5 rounded-full bg-teal-400/15 text-teal-300 border border-teal-400/30 font-bold">
                                  🌐 Public
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-400 border border-slate-700/70 font-bold">
                                  🔒 Private
                                </span>
                              )}
                              {item.featuredShareId && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/40 font-bold">
                                  🌟 Featured ({item.featuredShareId})
                                </span>
                              )}
                              {item.userTierBadge && (
                                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-500/40 font-semibold">
                                  {item.userTierBadge}
                                </span>
                              )}
                            </div>

                            {/* Diagnostic Issue Warning */}
                            {isItemFlagged && (
                              <div className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-200 text-xs flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <span>🚩</span>
                                  <span>
                                    <strong>Reported Issue:</strong>{' '}
                                    {item.userIssueNote || 'Flagged for diagnostic review'}
                                  </span>
                                </div>
                                {canManageItem && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleFlagReplay(item, true)}
                                    className="px-2 py-0.5 rounded-lg bg-[#081120] border border-slate-600 text-slate-200 hover:text-white font-bold text-[10.5px] cursor-pointer"
                                    title="Retract this issue report"
                                  >
                                    ↩️ Unflag
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Card Actions */}
                          <div className="flex flex-col gap-2 pt-3 border-t border-slate-800/80">
                            {/* Primary Watch & Share Row */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedWatchSeekSec(0);
                                    setSelectedWatchReplay(item);
                                  }}
                                  className="px-3.5 py-1.5 rounded-xl font-black text-xs border shadow transition hover:scale-105 cursor-pointer flex items-center gap-1.5"
                                  style={{
                                    backgroundColor: 'var(--mk-accent)',
                                    borderColor: 'var(--mk-accent)',
                                    color: 'var(--mk-cta-text)',
                                    boxShadow: '0 2px 10px rgba(var(--mk-accent-rgb), 0.3)'
                                  }}
                                >
                                  <span>▶️</span>
                                  <span>Watch + HUD</span>
                                </button>
                                {item.highlightSec ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedWatchSeekSec(Number(item.highlightSec) || 0);
                                      setSelectedWatchReplay(item);
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl font-bold text-xs bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/40 transition cursor-pointer"
                                  >
                                    🎯 Highlight ({item.highlightSec}s)
                                  </button>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleShareReplay(item)}
                                  className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] bg-[#081120] text-teal-300 hover:text-white border border-teal-400/40 transition cursor-pointer flex items-center gap-1"
                                  title="Share replay via native mobile Share sheet or copy link"
                                >
                                  <span>📤</span>
                                  <span>Share</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(
                                      ensureDefaultWatchUrl(item.shareUrl || `https://dvr.silphscopepvp.com/watch/${item.shareId}`),
                                      'Replay link'
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg font-bold text-[11px] bg-[#081120] text-slate-300 hover:text-white border border-[#19304E] transition cursor-pointer flex items-center gap-1"
                                  title="Copy direct replay link"
                                >
                                  <span>📋</span>
                                  <span>Copy</span>
                                </button>
                              </div>
                            </div>

                            {/* Owner & Admin Management Controls Row */}
                            {canManageItem && (
                              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-800/60 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {/* Star / Unstar */}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleStarReplay(item)}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition cursor-pointer flex items-center gap-1 ${
                                      item.isPinned
                                        ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                                        : 'bg-[#081120] text-slate-300 hover:text-amber-200 border-[#19304E]'
                                    }`}
                                    title="Starred replays are pinned and retained for 365 days"
                                  >
                                    <span>{item.isPinned ? '⭐' : '☆'}</span>
                                    <span>{item.isPinned ? 'Starred' : 'Star'}</span>
                                  </button>

                                  {/* Public / Private Toggle */}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleTogglePublicReplay(item)}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition cursor-pointer flex items-center gap-1 ${
                                      item.isPublic
                                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                                        : 'bg-[#081120] text-slate-300 hover:text-cyan-200 border-[#19304E]'
                                    }`}
                                    title="Toggle whether this replay is Public or Private"
                                  >
                                    <span>{item.isPublic ? '🌐' : '🔒'}</span>
                                    <span>{item.isPublic ? 'Public' : 'Private'}</span>
                                  </button>

                                  {/* Flag / Edit Issue */}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleFlagReplay(item, false)}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition cursor-pointer flex items-center gap-1 ${
                                      isItemFlagged
                                        ? 'bg-amber-400/15 text-amber-300 border-amber-400/45'
                                        : 'bg-[#081120] text-rose-300 hover:text-rose-200 border-rose-800/60'
                                    }`}
                                    title="Flag an issue on this replay for diagnostic analysis"
                                  >
                                    <span>🚩</span>
                                    <span>{isItemFlagged ? 'Flagged ✓' : 'Flag'}</span>
                                  </button>

                                  {/* Admin-Only Promote to @Featured */}
                                  {isAdminOwner && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handlePromoteToFeatured(item)}
                                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition cursor-pointer flex items-center gap-1 ${
                                        item.featuredShareId
                                          ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                                          : 'bg-teal-500/15 text-teal-300 hover:bg-teal-500/25 border-teal-400/50'
                                      }`}
                                      title="Admin Only (@sportsfan986): Clone this battle to @Featured Showcase"
                                    >
                                      <span>🌟</span>
                                      <span>
                                        {item.featuredShareId ? 'Featured ✓' : 'Promote to Featured'}
                                      </span>
                                    </button>
                                  )}
                                </div>

                                {/* Delete Replay */}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteReplay(item)}
                                  className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 hover:text-white border border-rose-500/45 transition cursor-pointer flex items-center gap-1"
                                  title="Permanently delete this replay from your Cloud DVR Vault"
                                >
                                  <span>🗑️</span>
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Quick Subpage Transition Hub */}
          <div className="pt-6 border-t border-slate-800 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onSelectSubpage('home')}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-teal-300 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
            >
              <span>🏠</span>
              <span>Overview &amp; Coaching</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSubpage('guide')}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
            >
              <span>📖</span>
              <span>Field Manual &amp; Progression</span>
            </button>
            <button
              type="button"
              onClick={() => onLaunchWebApp('presets')}
              className="px-4 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 font-black text-xs transition cursor-pointer flex items-center gap-1.5"
            >
              <span>⚔️</span>
              <span>Open SilphScope Companion</span>
            </button>
          </div>
        </main>
      )}

      {/* FULL-SCREEN REPLAY THEATER OVERLAY (ZERO BANNERS, FULL-SCREEN BATTLE + BORDERED 'X' RETURN BUTTON) */}
      {selectedWatchReplay && (
        <div className="fixed inset-0 z-50 bg-[#02060d] animate-fadeIn flex flex-col overflow-hidden">
          {/* Floating Top-Right Bordered 'X' Close Button -> Returns to Main DVR Screen */}
          <button
            type="button"
            onClick={() => setSelectedWatchReplay(null)}
            className="fixed top-3 right-3 z-[60] w-9 h-9 rounded-xl bg-[#081120]/90 hover:bg-[#0E1B2E] text-teal-200 hover:text-white flex items-center justify-center font-black text-sm cursor-pointer transition shadow-2xl backdrop-blur-md"
            style={{
              border: '1.5px solid var(--mk-accent)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.85), 0 0 14px rgba(var(--mk-accent-rgb), 0.35)'
            }}
            title="Close Replay & Return to Vault"
            aria-label="Close Replay"
          >
            ✕
          </button>

          {/* Full-Screen Replay Stage */}
          {(() => {
            const watchParams = new URLSearchParams();
            watchParams.set('lg', 'between_lead');
            watchParams.set('ec', '0');
            try {
              const rawShare = String(selectedWatchReplay.shareUrl || '');
              const qIdx = rawShare.indexOf('?');
              if (qIdx >= 0) {
                new URLSearchParams(rawShare.slice(qIdx + 1)).forEach((v, k) => {
                  if (v !== null && v !== '') {
                    watchParams.set(k, v);
                  }
                });
              }
            } catch {}
            watchParams.set('embed', '1');
            if (selectedWatchSeekSec > 0) {
              watchParams.set('t', String(selectedWatchSeekSec));
            }
            try {
              const curQs = new URLSearchParams(window.location.search);
              ['t', 'hud', 'dmg', 'sdmg', 'dko', 'dynko', 'lg', 'tp', 'spark', 'leg', 'ut', 'cmp', 'opp', 'my', 'lp', 'bl', 'coach', 'matrix', 'mtx', 'pace', 'pacing', 'tb', 'sh', 'pos', 'adv', 'op', 'sbs', 'anon'].forEach((k) => {
                const v = curQs.get(k);
                if (v !== null && v !== '') {
                  watchParams.set(k, v);
                }
              });
            } catch {}
            watchParams.set('theme', activeTheme.id);
            watchParams.set('wm', showThemeWatermark ? '1' : '0');
            return (
              <iframe
                src={`https://dvr.silphscopepvp.com/watch/${selectedWatchReplay.shareId}?${watchParams.toString()}`}
                title="SilphScope Replay Theater"
                className="w-full h-full flex-1 border-none block bg-black"
                allow="fullscreen; clipboard-write"
              ></iframe>
            );
          })()}
        </div>
      )}

      {/* PWA INSTALLATION / ADD TO HOME SCREEN MODAL (BRANDED: SILPHSCOPE DVR) */}
      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div
            className="w-full max-w-lg rounded-3xl border-2 p-6 space-y-5 shadow-2xl relative"
            style={{
              backgroundColor: 'var(--mk-card)',
              borderColor: 'var(--mk-accent)',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(var(--mk-accent-rgb), 0.25)'
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}favicon.svg`}
                  alt="SilphScope PvP Icon"
                  className="w-10 h-10 rounded-xl shadow-md border border-sky-400/45"
                />
                <div>
                  <h3 className="font-black text-base text-white">Install SilphScope DVR</h3>
                  <p className="text-xs text-slate-300">Full-Screen DVR Vault &amp; Secondary Screen HUD</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Platform Instructions */}
            <div className="space-y-3 text-xs leading-relaxed text-slate-200">
              {isIos ? (
                <div className="p-4 rounded-2xl bg-[#081120] border border-cyan-500/40 space-y-3">
                  <div className="font-black text-cyan-300 text-sm flex items-center gap-1.5">
                    <span>🍎</span>
                    <span>iPhone &amp; iPad Safari Instructions:</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-2 text-slate-300">
                    <li>
                      Tap the <strong>Share</strong> button <span className="font-mono text-cyan-300">⎋</span> at the bottom of Safari (or top bar on iPad).
                    </li>
                    <li>
                      Scroll down and tap <strong className="text-white">&ldquo;Add to Home Screen&rdquo;</strong> <span className="font-mono text-cyan-300">⊞</span>.
                    </li>
                    <li>
                      Confirm the name <strong className="text-teal-300">&ldquo;SilphScope DVR&rdquo;</strong> and tap <strong className="text-teal-300">&ldquo;Add&rdquo;</strong> in the top-right corner.
                    </li>
                  </ol>
                  <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                    <strong>SilphScope DVR</strong> will appear on your Home Screen with the SilphScope emblem icon, launching directly into the DVR Vault and Live HUD with zero browser bars.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#081120] border border-teal-500/40 space-y-3">
                  <div className="font-black text-teal-300 text-sm flex items-center gap-1.5">
                    <span>🤖</span>
                    <span>Android &amp; Desktop Chrome Instructions:</span>
                  </div>
                  {installPrompt ? (
                    <button
                      type="button"
                      onClick={handleInstallClick}
                      className="w-full py-3 rounded-xl bg-teal-400 text-slate-950 font-black text-sm hover:bg-teal-300 transition shadow-lg cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>📲</span>
                      <span>Click to Install SilphScope DVR Directly</span>
                    </button>
                  ) : (
                    <ol className="list-decimal list-inside space-y-2 text-slate-300">
                      <li>
                        Tap the browser menu <strong className="text-white">⋮</strong> in the top-right corner.
                      </li>
                      <li>
                        Tap <strong className="text-white">&ldquo;Install SilphScope DVR&rdquo;</strong> or <strong className="text-white">&ldquo;Add to Home screen&rdquo;</strong>.
                      </li>
                      <li>
                        Confirm to enjoy full-screen offline-cached battle replays and Live HUD!
                      </li>
                    </ol>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* OWNER LOGIN MODAL */}
      {ownerLoginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div
            className="w-full max-w-md rounded-3xl border-2 p-6 space-y-4 shadow-2xl relative"
            style={{
              backgroundColor: 'var(--mk-card)',
              borderColor: 'var(--mk-accent2)',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(var(--mk-accent2-rgb), 0.2)'
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">🔐</span>
                <h3 className="font-black text-base text-white">Cloud DVR Vault Login</h3>
              </div>
              <button
                type="button"
                onClick={() => setOwnerLoginOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Log in with your license key or vault password to star replays, manage private battles, and access elevated diagnostic traces.
            </p>

            <div className="flex rounded-xl bg-[#081120] p-1 border border-slate-800 text-xs font-bold">
              {(['token', 'password'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setAuthTab(tab)}
                  className={`flex-1 py-1.5 rounded-lg transition capitalize ${
                    authTab === tab
                      ? 'bg-amber-400 text-slate-950 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'token' ? 'License Key' : 'Password'}
                </button>
              ))}
            </div>

            {authTab === 'token' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={authKey}
                  onChange={(e) => setAuthKey(e.target.value)}
                  placeholder="Enter SSPVP Unlock Key (SSPVP-PRO-...)"
                  className="w-full px-3 py-2.5 rounded-xl font-mono text-xs bg-[#081120] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="Or Checkout Email"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-[#081120] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={claimCodeSending || authLoading}
                    onClick={handleSendClaimCode}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-500/40 text-sky-300 font-bold text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {claimCodeSending ? 'Sending...' : '📧 Send Code'}
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={authClaimCode}
                  onChange={(e) => setAuthClaimCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-Digit Email Claim Code (optional)"
                  className="w-full px-3 py-2 rounded-xl font-mono text-xs bg-[#081120] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
                {authInfoMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                    {authInfoMsg}
                  </div>
                )}
                {authErrorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                    ⚠️ {authErrorMsg}
                  </div>
                )}
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleTokenLogin}
                  className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs hover:bg-amber-300 transition cursor-pointer disabled:opacity-50"
                >
                  {authLoading
                    ? 'Verifying...'
                    : !authKey.trim() && authClaimCode.trim()
                    ? 'Verify Code & Unlock Vault'
                    : 'Unlock Vault'}
                </button>
              </div>
            )}

            {authTab === 'password' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Trainer Screen Name or Email"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-[#081120] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handlePasswordLogin();
                  }}
                  placeholder="Vault Password"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-[#081120] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                {authErrorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                    ⚠️ {authErrorMsg}
                  </div>
                )}
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handlePasswordLogin}
                  className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs hover:bg-amber-300 transition cursor-pointer disabled:opacity-50"
                >
                  {authLoading ? 'Signing In...' : 'Log In with Password'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer
        className="relative z-10 border-t py-8 px-4 mt-12 text-xs"
        style={{ backgroundColor: activeTheme.bgHex, borderColor: activeTheme.borderHex, color: activeTheme.textSecondaryHex }}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-black text-white">SilphScope PvP</span>
            <span>•</span>
            <a href="https://silphscopepvp.com" className="text-teal-300 hover:underline">
              silphscopepvp.com
            </a>
            <span>•</span>
            <a href="https://dvr.silphscopepvp.com" className="text-teal-300 hover:underline">
              dvr.silphscopepvp.com
            </a>
            <span>•</span>
            <a href="https://dl.silphscopepvp.com" className="text-amber-300 hover:underline">
              dl.silphscopepvp.com
            </a>
          </div>
          <div className="text-[11px] text-slate-500">
            Zero telemetry sold to third parties. Pokémon and Pokémon GO are trademarks of Nintendo, Creatures Inc., GAME FREAK inc., and Niantic, Inc.
          </div>
        </div>
      </footer>
    </div>
  );
};
