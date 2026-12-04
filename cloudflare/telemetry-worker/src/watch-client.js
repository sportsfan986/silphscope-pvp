import {
  shortWorkerPoke,
  formatWorkerInflectionShortAction,
  buildWorkerColorWinProbSvgHtml,
} from './shared-render-utils.mjs';
import { computeClutchHighlightWindow } from '../../../src/data/clutchHighlight.ts';

const __BOOT__ = (typeof window !== 'undefined' && window.__SSPVP_WATCH_BOOT__) || {};
const BOOT = __BOOT__;
    const VAULT_RETURN_HREF = __BOOT__.VAULT_RETURN_HREF;
    function closeReplayTheater() {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'SSPVP_CLOSE_REPLAY' }, '*');
          return;
        }
      } catch (_) {}
      try {
        if (document.referrer && new URL(document.referrer).hostname.endsWith('silphscopepvp.com')) {
          window.history.back();
          return;
        }
      } catch (_) {}
      window.location.href = VAULT_RETURN_HREF || '/vault';
    }
    let totalTimelineEventCount = 0;
    function updateToolsToggleLabel() {
      const d = document.getElementById('tools-drawer');
      const b = document.getElementById('btn-tools-toggle');
      if (!b) return;
      const isOpen = Boolean(d && d.classList.contains('open'));
      const cntSuffix = totalTimelineEventCount > 0 ? (' (' + totalTimelineEventCount + ')') : '';
      b.textContent = '⚙️ Tools/Timeline' + cntSuffix + (isOpen ? ' ▴' : ' ▾');
    }
    function isWatchDesktopSidebar() {
      try {
        return Boolean(window.matchMedia && window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 11/10)').matches);
      } catch (_) {
        return false;
      }
    }
    let watchTurningPointsCollapsed = !isWatchDesktopSidebar();
    let watchTurningPointsUserToggled = false;
    let watchSparklineHidden = false;
    function syncTurningPointsCollapseUi() {
      const tpSection = document.getElementById('turning-points-section');
      const btn = document.getElementById('btn-tp-toggle');
      const chev = document.getElementById('turning-points-chevron');
      if (tpSection) tpSection.classList.toggle('tp-collapsed', Boolean(watchTurningPointsCollapsed));
      if (btn) btn.setAttribute('aria-expanded', watchTurningPointsCollapsed ? 'false' : 'true');
      if (chev) chev.textContent = watchTurningPointsCollapsed ? '▸ Show' : '▾ Hide';
    }
    function toggleTurningPointsSection() {
      watchTurningPointsUserToggled = true;
      watchTurningPointsCollapsed = !watchTurningPointsCollapsed;
      syncTurningPointsCollapseUi();
      if (typeof syncUrlStateToAddressBar === 'function') syncUrlStateToAddressBar();
      if (!watchTurningPointsCollapsed && !isWatchDesktopSidebar()) {
        const tpSection = document.getElementById('turning-points-section');
        if (tpSection && typeof tpSection.scrollIntoView === 'function') {
          setTimeout(() => { try { tpSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 40);
        }
      }
    }
    function toggleWatchSparkline() {
      watchSparklineHidden = !watchSparklineHidden;
      document.documentElement.classList.toggle('watch-spark-hidden', Boolean(watchSparklineHidden));
      if (typeof renderWatchCoachStrip === 'function') renderWatchCoachStrip();
      if (typeof syncUrlStateToAddressBar === 'function') syncUrlStateToAddressBar();
    }
    function toggleToolsDrawer() {
      const d = document.getElementById('tools-drawer');
      const b = document.getElementById('btn-tools-toggle');
      if (!d) return;
      const open = d.classList.toggle('open');
      if (b) b.classList.toggle('active', open);
      updateToolsToggleLabel();
      if (open && !isWatchDesktopSidebar() && typeof d.scrollIntoView === 'function') {
        setTimeout(() => { try { d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 40);
      }
    }
    syncTurningPointsCollapseUi();
    let lastWatchDesktopMode = isWatchDesktopSidebar();
    window.addEventListener('resize', () => {
      const nowDesktop = isWatchDesktopSidebar();
      if (nowDesktop !== lastWatchDesktopMode) {
        lastWatchDesktopMode = nowDesktop;
        if (!watchTurningPointsUserToggled) {
          watchTurningPointsCollapsed = !nowDesktop;
          syncTurningPointsCollapseUi();
        }
        if (typeof renderWatchCoachStrip === 'function') renderWatchCoachStrip();
      }
    });
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') closeReplayTheater();
    });
    const TRACE_URL = __BOOT__.TRACE_URL;
    const SHARE_ID = __BOOT__.SHARE_ID;
    const SHARE_BATTLE_ID = __BOOT__.SHARE_BATTLE_ID;
    const PVP_DB = __BOOT__.PVP_DB;
    const LIVE_COACH_MODEL = __BOOT__.LIVE_COACH_MODEL;
    const SHARE_LEAGUE = __BOOT__.SHARE_LEAGUE;
    function cleanWatchLg(s) {
      const stripped = String(s || '').trim().replace(/\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$/i, '').trim();
      const u = stripped.toUpperCase();
      if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
      if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
      if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
      return stripped.replace(/\bBattle\s+Frontier\b/gi, 'BF');
    }
    const SHARE_MATCHUP = __BOOT__.SHARE_MATCHUP;
    const SHARE_DURATION_SEC = Number(__BOOT__.SHARE_DURATION_SEC) || 0;
    const SHARE_USER_TIER = __BOOT__.SHARE_USER_TIER;
    const IS_SHIELD_HUD_UNLOCKED = SHARE_USER_TIER !== 'free' && SHARE_USER_TIER !== 'comp';
    let currentIssueNote = __BOOT__.CURRENT_ISSUE_NOTE;
    let isIssueFlagged = __BOOT__.IS_ISSUE_FLAGGED;
    const DEFAULT_HIDE_NAMES = __BOOT__.DEFAULT_HIDE_NAMES;
    const IS_EMBED = __BOOT__.IS_EMBED;
    let hideNames = DEFAULT_HIDE_NAMES;
    const rawTrainerName = __BOOT__.RAW_TRAINER_NAME;
    const IS_FEATURED_SHARE = String(SHARE_ID || '').startsWith('f_') || String(rawTrainerName || '').toLowerCase() === 'featured';
    const EFFECTIVE_SHARER_TIER = IS_FEATURED_SHARE ? 'vip' : String(SHARE_USER_TIER || 'free').toLowerCase();
    const HAS_SHARER_TIMING = EFFECTIVE_SHARER_TIER === 'supporter' || EFFECTIVE_SHARER_TIER === 'base' || EFFECTIVE_SHARER_TIER === 'pro' || EFFECTIVE_SHARER_TIER === 'vip' || EFFECTIVE_SHARER_TIER === 'comp';
    const HAS_SHARER_FULL_COACH = EFFECTIVE_SHARER_TIER === 'pro' || EFFECTIVE_SHARER_TIER === 'vip' || EFFECTIVE_SHARER_TIER === 'comp';
    const HAS_VALID_REVIEW_TOKEN = __BOOT__.HAS_VALID_REVIEW_TOKEN;
    const ACTIVE_REVIEW_TOKEN = __BOOT__.ACTIVE_REVIEW_TOKEN;
    let VIEWER_OWN_TIER = __BOOT__.VIEWER_OWN_TIER;
    let IS_VIEWER_PRO_OR_VIP = (VIEWER_OWN_TIER === 'pro' || VIEWER_OWN_TIER === 'vip');
    let CAN_VIEWER_USE_WHATIF = Boolean(
      IS_FEATURED_SHARE ||
      HAS_VALID_REVIEW_TOKEN ||
      VIEWER_OWN_TIER === 'pro' ||
      VIEWER_OWN_TIER === 'vip' ||
      VIEWER_OWN_TIER === 'comp'
    );
    let customWatchAnnotations = __BOOT__.CUSTOM_WATCH_ANNOTATIONS;
    const IS_REPLAY_OWNER = __BOOT__.IS_REPLAY_OWNER;
    let watchCoachAudit = null;
    let isWatchWhatIfOpen = false;
    let activeWatchWhatIfCurve = [];
    let activeWatchWhatIfPositive = true;
    let activeWatchWhatIfSummary = '';
    let activeWatchWhatIfIdx = 0;
    let activeWatchWhatIfTpId = null;
    let activeWatchWhatIfBranchKey = '';
    const expandedWatchTpMoreIds = new Set();
    let watchUniversalTransparency = true;
    let isWatchNoteDrawerOpen = false;
    let frames = [];
    let summaryHeader = null;
    let hudMode = 'live';
    let hudTop = true;
    let aiAdvicePos = 'bottom';
    let showShieldHud = IS_SHIELD_HUD_UNLOCKED;
    let sideBySide = false;
    let selectedSpeed = 1;
    let mp4TimeCompressionRatio = 1.0;
    const initParams = new URLSearchParams(window.location.search);
    const WATCH_THEME_PRESETS = __BOOT__.WATCH_THEME_PRESETS;
    const DEFAULT_WATCH_THEME_ID = 'duel_scope_midnight';
    function readWatchCookie(name) {
      try {
        const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
        return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
      } catch (_) { return ''; }
    }
    function normalizeWatchDmgMode(raw) {
      const s = String(raw || '').trim().toLowerCase();
      if (s === 'full' || s === 'pct' || s === 'exact_pct' || s === 'tier1' || s === '1') return 'exact_pct';
      if (s === 'counts' || s === 'off' || s === 'none' || s === 'counts_only' || s === 'tier3' || s === '0') return 'counts_only';
      return 'color_coded';
    }
    function normalizeWatchShieldDmgMode(raw) {
      const s = String(raw || '').trim().toLowerCase();
      if (s === 'full' || s === 'pct' || s === 'exact_pct' || s === 'tier1' || s === '1') return 'exact_pct';
      if (s === 'dots' || s === 'color_coded' || s === 'tier2') return 'color_coded';
      if (s === 'counts' || s === 'off' || s === 'none' || s === 'counts_only' || s === 'tier3' || s === '0') return 'counts_only';
      return 'match_hud';
    }
    function resolveInitialWatchDmgMode() {
      const qpDmg = (initParams.get('dmg') || '').trim();
      if (qpDmg) return normalizeWatchDmgMode(qpDmg);
      const hasSignedSession = Boolean(
        readWatchCookie('sspvp_vault_auth') === '1' ||
        readWatchCookie('sspvp_vault_session') ||
        readWatchCookie('sspvp_vault_user')
      );
      if (hasSignedSession) {
        const ckDmg = readWatchCookie('sspvp_hud_dmg') || localStorage.getItem('gbl_hud_damage_display_mode') || '';
        if (ckDmg) return normalizeWatchDmgMode(ckDmg);
      }
      return 'color_coded';
    }
    let watchDmgMode = resolveInitialWatchDmgMode();
    let watchShieldDmgMode = (() => {
      const qpSdmg = (initParams.get('sdmg') || '').trim();
      if (qpSdmg) return normalizeWatchShieldDmgMode(qpSdmg);
      const raw = (readWatchCookie('sspvp_shield_dmg') || localStorage.getItem('gbl_shield_card_damage_mode') || 'match_hud').trim().toLowerCase();
      return ['match_hud', 'exact_pct', 'color_coded', 'counts_only'].includes(raw) ? raw : 'match_hud';
    })();
    let watchDynamicKo = (readWatchCookie('sspvp_dyn_ko') !== '0' && localStorage.getItem('gbl_enable_dynamic_ko_highlight') !== 'false');
    function normalizeWatchLeakMode(raw) {
      const s = String(raw || '').trim().toLowerCase();
      if (!s) return null;
      if (s === 'off' || s === '0' || s === 'none' || s === 'disabled' || s === 'false') return 'off';
      if (s === 'below_lead') return 'below_lead';
      if (s === 'below' || s === 'below_all' || s === 'bottom' || s === 'pos3') return 'below_all';
      if (s === 'all' || s === 'between' || s === 'between_all') return 'between_all';
      if (s === 'lead' || s === 'between_lead') return 'between_lead';
      return null;
    }
    function resolveInitialWatchLeakMode() {
      const qpLg = normalizeWatchLeakMode(initParams.get('lg') || '');
      if (qpLg) return qpLg;
      const savedPl = (localStorage.getItem('gbl_leak_graph_placement') || '').trim().toLowerCase();
      const savedLead = localStorage.getItem('gbl_leak_graph_lead_only');
      if (savedPl === 'off') return 'off';
      if (savedPl === 'below') return savedLead === 'true' ? 'below_lead' : 'below_all';
      if (savedPl === 'between' && savedLead === 'false') return 'between_all';
      return 'between_lead';
    }
    let watchLeakGraphMode = resolveInitialWatchLeakMode();
    function normalizeWatchCountMode(raw) {
      const s = String(raw || '').trim().toLowerCase();
      if (s === 'opp_fasts' || s === 'opp' || s === 'their_fasts') return 'opp_fasts';
      if (s === 'turns' || s === 'turn' || s === 't') return 'turns';
      if (s === 'my_fasts' || s === 'my' || s === 'default') return 'my_fasts';
      return null;
    }
    function resolveInitialWatchCountMode() {
      const qpCnt = normalizeWatchCountMode(initParams.get('cnt') || '');
      if (qpCnt) return qpCnt;
      try {
        const saved = normalizeWatchCountMode(localStorage.getItem('ss_watch_count_mode') || '');
        if (saved) return saved;
      } catch (_) {}
      return 'my_fasts';
    }
    let watchCountMode = resolveInitialWatchCountMode();
    function getWatchLeakPlacement() {
      if (watchLeakGraphMode === 'off') return 'off';
      if (watchLeakGraphMode === 'below_all' || watchLeakGraphMode === 'below_lead') return 'below';
      return 'between';
    }
    function isWatchLeakLeadOnly() {
      return watchLeakGraphMode === 'between_lead' || watchLeakGraphMode === 'below_lead';
    }
    function normalizeWatchThemeId(raw) {
      const c = String(raw || '').trim();
      if (!c || c === 'amoled_cyan' || c === 'amoled_matrix' || c === 'slate') return DEFAULT_WATCH_THEME_ID;
      if (c === 'instinct_light') return 'instinct_dark';
      if (c === 'valor_light') return 'valor_dark';
      if (c === 'mystic_dark') return 'mystic_light';
      if (c === 'sylveon_light') return 'sylveon_pink';
      return WATCH_THEME_PRESETS[c] ? c : DEFAULT_WATCH_THEME_ID;
    }
    function resolveInitialWatchThemeState() {
      const qpTheme = (initParams.get('theme') || '').trim();
      const qpWm = initParams.get('wm');
      const hasSignedSession = Boolean(
        readWatchCookie('sspvp_vault_auth') === '1' ||
        readWatchCookie('sspvp_vault_session') ||
        readWatchCookie('sspvp_vault_user')
      );
      let tid = DEFAULT_WATCH_THEME_ID;
      if (qpTheme) {
        tid = normalizeWatchThemeId(qpTheme);
      } else if (hasSignedSession) {
        const ckT = readWatchCookie('sspvp_theme') || localStorage.getItem('gbl_app_theme_id') || '';
        if (ckT) tid = normalizeWatchThemeId(ckT);
      }
      let wmOn = true;
      if (qpWm !== null && qpWm !== '') {
        wmOn = qpWm !== '0' && qpWm.toLowerCase() !== 'false';
      } else if (hasSignedSession) {
        const ckW = readWatchCookie('sspvp_watermark') || localStorage.getItem('gbl_show_theme_watermark') || '';
        if (ckW === '0' || ckW.toLowerCase() === 'false') wmOn = false;
      }
      return { themeId: tid, showWatermark: wmOn };
    }
    const initialWatchThemeState = resolveInitialWatchThemeState();
    let activeWatchThemeId = initialWatchThemeState.themeId;
    let watchShowWatermark = initialWatchThemeState.showWatermark;
    function applyWatchTheme(tid) {
      const norm = normalizeWatchThemeId(tid);
      const t = WATCH_THEME_PRESETS[norm] || WATCH_THEME_PRESETS[DEFAULT_WATCH_THEME_ID];
      activeWatchThemeId = t.id;
      const root = document.documentElement;
      root.classList.toggle('watch-light', Boolean(t.isLight));
      root.style.setProperty('--bg', t.bg);
      root.style.setProperty('--bg-mid', t.bgMid || t.bg);
      root.style.setProperty('--card', t.card);
      root.style.setProperty('--card-alt', t.cardAlt);
      root.style.setProperty('--card-rgb', t.cardRgb);
      root.style.setProperty('--border', t.border);
      root.style.setProperty('--accent', t.accent);
      root.style.setProperty('--accent-hover', t.accentHover);
      root.style.setProperty('--accent-rgb', t.accentRgb);
      root.style.setProperty('--amber', t.amber);
      root.style.setProperty('--amber-hover', t.amberHover);
      root.style.setProperty('--amber-rgb', t.amberRgb);
      root.style.setProperty('--cyan', t.cyan);
      root.style.setProperty('--rose', t.rose);
      root.style.setProperty('--text', t.text);
      root.style.setProperty('--muted', t.muted);
      root.style.setProperty('--text-dim', t.textDim);
      root.style.setProperty('--cta-text', t.ctaText);
      const mc = document.getElementById('meta-theme-color');
      if (mc) mc.setAttribute('content', t.bg);
      try {
        const win = document.getElementById('hud-iframe')?.contentWindow;
        if (win && win.setOverlayTheme) win.setOverlayTheme(activeWatchThemeId);
        if (win && win.setOverlayWatermark) win.setOverlayWatermark(watchShowWatermark);
      } catch (_) {}
    }
    applyWatchTheme(activeWatchThemeId);
    const IS_CLEAN_STAGE = initParams.get('cleanStage') === '1';
    if (IS_CLEAN_STAGE) document.documentElement.classList.add('clean-stage');
    let currentHudTransparencyPct = 50;
    let hasLegacyCoachTrace = false;
    let useLegacyCoachReplay = false;
    let compactHudConfig = {
      showOppAttacks: true,
      showMyAttacks: true,
      showCoach: false,
      showStripPacing: false,
      showBackline: false,
      showMatrix: false,
      showPacing: true,
      toolbarMode: 'auto'
    };
    try {
      const savedCmp = JSON.parse(localStorage.getItem('sspvp_compact_hud_cfg_v2') || 'null');
      if (savedCmp && typeof savedCmp === 'object') {
        if (savedCmp.showOppAttacks !== undefined) compactHudConfig.showOppAttacks = !!savedCmp.showOppAttacks;
        if (savedCmp.showMyAttacks !== undefined) compactHudConfig.showMyAttacks = !!savedCmp.showMyAttacks;
        if (savedCmp.showStripPacing !== undefined) {
          compactHudConfig.showStripPacing = !!savedCmp.showStripPacing;
        } else if (savedCmp.showCoach !== undefined) {
          compactHudConfig.showStripPacing = !!savedCmp.showCoach;
        }
        if (savedCmp.showBackline !== undefined) {
          compactHudConfig.showBackline = !!savedCmp.showBackline;
        } else if (savedCmp.showCoach !== undefined) {
          compactHudConfig.showBackline = !!savedCmp.showCoach;
        }
        compactHudConfig.showCoach = !!(compactHudConfig.showStripPacing || compactHudConfig.showBackline);
        if (savedCmp.showMatrix !== undefined) compactHudConfig.showMatrix = !!savedCmp.showMatrix;
        if (savedCmp.showPacing !== undefined) compactHudConfig.showPacing = !!savedCmp.showPacing;
        if (savedCmp.toolbarMode === 'always' || savedCmp.toolbarMode === 'hidden' || savedCmp.toolbarMode === 'auto') {
          compactHudConfig.toolbarMode = savedCmp.toolbarMode;
        }
      }
    } catch (_) {}

    function parseBoolQueryParam(key) {
      if (!initParams.has(key)) return null;
      const v = String(initParams.get(key) || '').trim().toLowerCase();
      if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
      if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
      return null;
    }
    function resolveInitialWatchEnergyCursor() {
      if (!IS_VIEWER_PRO_OR_VIP) return false;
      const qpEc = parseBoolQueryParam('ec') ?? parseBoolQueryParam('lgs');
      if (qpEc !== null) return qpEc;
      try {
        return localStorage.getItem('gbl_energy_cursor_replay') === 'true';
      } catch (_) {
        return false;
      }
    }
    let watchEnergyCursor = resolveInitialWatchEnergyCursor();
    (function hydrateWatchConfigFromUrl() {
      const rawHud = (initParams.get('hud') || '').trim().toLowerCase();
      const hasCompactParam =
        initParams.has('cmp') || initParams.has('opp') || initParams.has('my') ||
        initParams.has('coach') || initParams.has('lp') || initParams.has('bl') ||
        initParams.has('matrix') || initParams.has('mtx') ||
        initParams.has('pace') || initParams.has('pacing') || initParams.has('tb');
      if (rawHud === 'compact') {
        hudMode = 'compact';
      } else if (rawHud === 'diag' || rawHud === 'diagnostic') {
        hudMode = 'diag';
      } else if (rawHud === 'off') {
        hudMode = 'off';
      } else if (rawHud === 'live' || rawHud === 'full') {
        hudMode = 'live';
      } else if (hasCompactParam) {
        hudMode = 'compact';
      }
      if (initParams.has('cmp')) {
        const cmpRaw = String(initParams.get('cmp') || '').trim().toLowerCase();
        if (cmpRaw === 'none' || cmpRaw === '') {
          compactHudConfig.showOppAttacks = false;
          compactHudConfig.showMyAttacks = false;
          compactHudConfig.showStripPacing = false;
          compactHudConfig.showBackline = false;
          compactHudConfig.showCoach = false;
          compactHudConfig.showMatrix = false;
          compactHudConfig.showPacing = false;
        } else {
          const tokens = new Set(cmpRaw.split(',').map(s => s.trim()).filter(Boolean));
          compactHudConfig.showOppAttacks = tokens.has('opp');
          compactHudConfig.showMyAttacks = tokens.has('my') || tokens.has('mine');
          const hasLegacyCoachTok = tokens.has('coach');
          compactHudConfig.showStripPacing = tokens.has('lp') || hasLegacyCoachTok;
          compactHudConfig.showBackline = tokens.has('bl') || hasLegacyCoachTok;
          compactHudConfig.showCoach = !!(compactHudConfig.showStripPacing || compactHudConfig.showBackline);
          compactHudConfig.showMatrix = tokens.has('matrix') || tokens.has('mtx');
          compactHudConfig.showPacing = tokens.has('pace') || tokens.has('pacing');
        }
      }
      const oppOvr = parseBoolQueryParam('opp');
      if (oppOvr !== null) compactHudConfig.showOppAttacks = oppOvr;
      const myOvr = parseBoolQueryParam('my');
      if (myOvr !== null) compactHudConfig.showMyAttacks = myOvr;
      const coachOvr = parseBoolQueryParam('coach');
      if (coachOvr !== null) {
        compactHudConfig.showStripPacing = coachOvr;
        compactHudConfig.showBackline = coachOvr;
      }
      const lpOvr = parseBoolQueryParam('lp');
      if (lpOvr !== null) compactHudConfig.showStripPacing = lpOvr;
      const blOvr = parseBoolQueryParam('bl');
      if (blOvr !== null) compactHudConfig.showBackline = blOvr;
      compactHudConfig.showCoach = !!(compactHudConfig.showStripPacing || compactHudConfig.showBackline);
      const legOvr = parseBoolQueryParam('leg');
      if (legOvr !== null) useLegacyCoachReplay = legOvr;
      const mtxOvr = parseBoolQueryParam('matrix') ?? parseBoolQueryParam('mtx');
      if (mtxOvr !== null) compactHudConfig.showMatrix = mtxOvr;
      const paceOvr = parseBoolQueryParam('pace') ?? parseBoolQueryParam('pacing');
      if (paceOvr !== null) compactHudConfig.showPacing = paceOvr;
      const tbParam = (initParams.get('tb') || '').trim().toLowerCase();
      if (tbParam === 'auto' || tbParam === 'always' || tbParam === 'hidden') {
        compactHudConfig.toolbarMode = tbParam;
      }
      const shOvr = parseBoolQueryParam('sh');
      if (shOvr !== null && IS_SHIELD_HUD_UNLOCKED) {
        showShieldHud = shOvr;
      }
      const posParam = (initParams.get('pos') || '').trim().toLowerCase();
      if (posParam === 'bottom' || posParam === 'bot') hudTop = false;
      else if (posParam === 'top') hudTop = true;
      const advParam = (initParams.get('adv') || '').trim().toLowerCase();
      if (advParam === 'top') aiAdvicePos = 'top';
      else if (advParam === 'bottom' || advParam === 'bot') aiAdvicePos = 'bottom';
      if (initParams.has('op')) {
        const opVal = Number(initParams.get('op'));
        if (Number.isFinite(opVal)) {
          currentHudTransparencyPct = Math.max(15, Math.min(100, Math.round(opVal)));
        }
      }
      const sbsOvr = parseBoolQueryParam('sbs');
      if (sbsOvr !== null) sideBySide = sbsOvr;
      const anonOvr = parseBoolQueryParam('anon');
      if (anonOvr !== null) hideNames = anonOvr;
      const utOvr = parseBoolQueryParam('ut');
      if (utOvr !== null) watchUniversalTransparency = utOvr;
      const dkoOvr = parseBoolQueryParam('dko') ?? parseBoolQueryParam('dynko');
      if (dkoOvr !== null) watchDynamicKo = dkoOvr;
      if (initParams.has('tp')) {
        const tpRaw = String(initParams.get('tp') || '').trim().toLowerCase();
        if (tpRaw === 'open' || tpRaw === '1' || tpRaw === 'expanded' || tpRaw === 'show' || tpRaw === 'true' || tpRaw === 'yes') {
          watchTurningPointsCollapsed = false;
          watchTurningPointsUserToggled = true;
        } else if (tpRaw === 'closed' || tpRaw === '0' || tpRaw === 'collapsed' || tpRaw === 'hide' || tpRaw === 'false' || tpRaw === 'no') {
          watchTurningPointsCollapsed = true;
          watchTurningPointsUserToggled = true;
        }
      }
      const sparkOvr = parseBoolQueryParam('spark');
      if (sparkOvr !== null) watchSparklineHidden = !sparkOvr;
    })();

    function updateEffectivePlaybackRate() {
      const rate = Math.max(0.1, Math.min(4.0, selectedSpeed / mp4TimeCompressionRatio));
      try {
        video.playbackRate = rate;
      } catch (_) {}
    }

    function recalcMp4TimeCompression() {
      const vDur = Number(video.duration) || 0;
      const traceDurSec = (frames.length > 1 && frames[frames.length - 1].relTimeMs)
        ? (frames[frames.length - 1].relTimeMs / 1000)
        : 0;
      if (vDur > 5 && traceDurSec > 10) {
        const ratio = traceDurSec / vDur;
        // Compensate for v6.45–v7.01 recordings where KEY_CAPTURE_RATE=10 + KEY_FRAME_RATE=30 compressed PTS by ~3x
        if (ratio >= 1.8 && ratio <= 3.6) {
          mp4TimeCompressionRatio = ratio;
        } else {
          mp4TimeCompressionRatio = 1.0;
        }
      } else {
        mp4TimeCompressionRatio = 1.0;
      }
      updateEffectivePlaybackRate();
    }

    // Interactive HUD manual overrides (matching Android ReplayJavascriptBridge)
    let manualUserSlotOverride = null;
    let manualOppSlotOverride = null;
    let manualOppShadowOverride = null;
    let manualUserShieldsOverride = null;
    let manualOppShieldsOverride = null;

    const video = document.getElementById('replay-video');
    const hudLayer = document.getElementById('hud-layer');
    const hudIframe = document.getElementById('hud-iframe');
    const stageWrap = document.getElementById('stage-wrap');

    function pushWatchPlaybackStateToHud(isSeeked) {
      try {
        const win = hudIframe && hudIframe.contentWindow;
        if (!win) return;
        const effRealMs = Math.max(0, Math.round((Number(video.currentTime) || 0) * mp4TimeCompressionRatio * 1000));
        const effRate = Math.max(0.1, Math.min(4.0, Number(selectedSpeed) || 1.0));
        if (typeof win.setProOrVipStatus === 'function') win.setProOrVipStatus(IS_VIEWER_PRO_OR_VIP);
        if (typeof win.setEnergyCursorReplay === 'function') win.setEnergyCursorReplay(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor);
        if (typeof win.setReplayPlaybackState === 'function') {
          win.setReplayPlaybackState(!video.paused && !video.ended, effRate, effRealMs);
        }
        if (isSeeked && typeof win.notifyReplaySeeked === 'function') {
          win.notifyReplaySeeked(effRealMs);
        }
      } catch (_) {}
    }

    function attachOverlayBridge() {
      try {
        const win = hudIframe.contentWindow;
        if (!win) return;
        if (win.setOverlayTheme) win.setOverlayTheme(activeWatchThemeId);
        if (win.setOverlayWatermark) win.setOverlayWatermark(watchShowWatermark);
        if (typeof win.setUniversalOverlayTransparency === 'function') win.setUniversalOverlayTransparency(watchUniversalTransparency);
        if (typeof win.setLeakGraphPlacement === 'function') win.setLeakGraphPlacement(getWatchLeakPlacement());
        if (typeof win.setLeakGraphLeadOnly === 'function') win.setLeakGraphLeadOnly(isWatchLeakLeadOnly());
        if (typeof win.setProOrVipStatus === 'function') win.setProOrVipStatus(IS_VIEWER_PRO_OR_VIP);
        if (typeof win.setEnergyCursorReplay === 'function') win.setEnergyCursorReplay(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor);
        pushWatchPlaybackStateToHud(false);
        win.AndroidOverlay = {
          updateContentHeight(h) {
            const px = Math.max(48, Math.ceil(Number(h) || 340));
            hudIframe.style.height = px + 'px';
          },
          setOverlayHudMode(mode) {
            setHudMode(String(mode || '').toLowerCase() === 'compact' ? 'compact' : 'live');
          },
          selectActiveUserPokemon(name) {
            const uSpecs = getResolvedUserSpecs();
            const idx = uSpecs.findIndex(s => s.name.toLowerCase() === String(name || '').toLowerCase());
            if (idx >= 0) {
              manualUserSlotOverride = idx;
              syncHudFrame();
            }
          },
          swapActiveOpponent(name) {
            const effectiveRealSec = (video.currentTime || 0) * mp4TimeCompressionRatio;
            const curFrame = findFrameAtSec(effectiveRealSec) || frames[0];
            const curFrameIdx = Math.max(0, frames.indexOf(curFrame));
            const oSpecs = getRevealedOppSpecsAtFrame(curFrameIdx);
            const idx = oSpecs.findIndex(s => s.name.toLowerCase() === String(name || '').toLowerCase());
            if (idx >= 0) {
              manualOppSlotOverride = idx;
              syncHudFrame();
            }
          },
          toggleOpponentShadow() {
            manualOppShadowOverride = manualOppShadowOverride === null ? true : !manualOppShadowOverride;
            syncHudFrame();
          },
          setPlayerShields(n) {
            manualUserShieldsOverride = Number(n);
            syncHudFrame();
          },
          setOpponentShields(n) {
            manualOppShieldsOverride = Number(n);
            syncHudFrame();
          },
          onOverlayReady() {
            syncHudFrame();
          }
        };
      } catch (err) {
        console.warn('Bridge attach warning:', err);
      }
    }

    hudIframe.addEventListener('load', () => {
      attachOverlayBridge();
      syncHudFrame();
    });

    video.addEventListener('play', () => {
      manualUserSlotOverride = null;
      manualOppSlotOverride = null;
      manualUserShieldsOverride = null;
      manualOppShieldsOverride = null;
      document.getElementById('btn-play').textContent = '⏸ Pause';
      pushWatchPlaybackStateToHud(false);
    });
    video.addEventListener('pause', () => {
      document.getElementById('btn-play').textContent = '▶️ Play';
      pushWatchPlaybackStateToHud(false);
    });
    video.addEventListener('ended', () => {
      document.getElementById('btn-play').textContent = '▶️ Play';
      pushWatchPlaybackStateToHud(false);
    });
    video.addEventListener('ratechange', () => {
      pushWatchPlaybackStateToHud(false);
    });

    function togglePlay() {
      if (video.paused) video.play(); else video.pause();
    }
    function stepFrame(delta) {
      video.pause();
      let avgFrameSec = 0.067;
      if (frames.length > 10) {
        const spanMs = (frames[frames.length - 1].relTimeMs || 0) - (frames[0].relTimeMs || 0);
        if (spanMs > 1000) {
          avgFrameSec = Math.max(0.030, Math.min(0.110, (spanMs / frames.length) / 1000));
        }
      }
      const stepSec = avgFrameSec / mp4TimeCompressionRatio;
      video.currentTime = Math.max(0, Math.min(video.duration || 999, video.currentTime + delta * stepSec));
      pushWatchPlaybackStateToHud(true);
      syncHudFrame();
    }
    function setSpeed(s) {
      selectedSpeed = s;
      updateEffectivePlaybackRate();
      ['025','05','1','2'].forEach(k => { const b = document.getElementById('spd-' + k); if (b) b.classList.remove('active'); });
      const id = s === 0.25 ? '025' : s === 0.5 ? '05' : String(s);
      const el = document.getElementById('spd-' + id);
      if (el) el.classList.add('active');
      pushWatchPlaybackStateToHud(false);
    }
    function buildReplayQueryParams(overrideT) {
      const qs = new URLSearchParams();
      if (overrideT !== undefined && overrideT !== null && Number(overrideT) >= 1) {
        qs.set('t', String(Math.round(Number(overrideT))));
      }
      if (hudMode !== 'live') {
        qs.set('hud', hudMode);
      }
      if (watchDmgMode === 'exact_pct') {
        qs.set('dmg', 'full');
      } else if (watchDmgMode === 'counts_only') {
        qs.set('dmg', 'off');
      } else if (initParams.has('dmg')) {
        qs.set('dmg', 'dots');
      }
      if (watchShieldDmgMode !== 'match_hud') {
        qs.set('sdmg', watchShieldDmgMode);
      } else if (initParams.has('sdmg')) {
        qs.set('sdmg', 'match');
      }
      if (!watchDynamicKo) {
        qs.set('dko', '0');
      } else if (initParams.has('dko') || initParams.has('dynko')) {
        qs.set('dko', '1');
      }
      qs.set('lg', watchLeakGraphMode || 'between_lead');
      if (watchCountMode && watchCountMode !== 'my_fasts') {
        qs.set('cnt', watchCountMode);
      } else if (initParams.has('cnt')) {
        qs.set('cnt', 'my_fasts');
      }
      if (IS_VIEWER_PRO_OR_VIP) {
        if (watchEnergyCursor) {
          qs.set('ec', '1');
        } else if (initParams.has('ec') || initParams.has('lgs')) {
          qs.set('ec', '0');
        }
      }
      if (watchTurningPointsUserToggled || initParams.has('tp')) {
        qs.set('tp', watchTurningPointsCollapsed ? 'closed' : 'open');
      }
      if (watchSparklineHidden) {
        qs.set('spark', '0');
      } else if (initParams.has('spark')) {
        qs.set('spark', '1');
      }
      if (hudMode === 'compact') {
        const cmpList = [];
        if (compactHudConfig.showOppAttacks) cmpList.push('opp');
        if (compactHudConfig.showMyAttacks) cmpList.push('my');
        if (compactHudConfig.showStripPacing) cmpList.push('lp');
        if (compactHudConfig.showBackline) cmpList.push('bl');
        if (compactHudConfig.showMatrix) cmpList.push('matrix');
        if (compactHudConfig.showPacing) cmpList.push('pace');
        qs.set('cmp', cmpList.length > 0 ? cmpList.join(',') : 'none');
        if (compactHudConfig.toolbarMode && compactHudConfig.toolbarMode !== 'auto') {
          qs.set('tb', compactHudConfig.toolbarMode);
        }
        if (IS_SHIELD_HUD_UNLOCKED) {
          qs.set('sh', showShieldHud ? '1' : '0');
        }
      } else if (!showShieldHud && IS_SHIELD_HUD_UNLOCKED) {
        qs.set('sh', '0');
      }
      if (useLegacyCoachReplay && hasLegacyCoachTrace) qs.set('leg', '1');
      if (!hudTop) qs.set('pos', 'bottom');
      if (aiAdvicePos === 'top') qs.set('adv', 'top');
      if (currentHudTransparencyPct !== 50) qs.set('op', String(currentHudTransparencyPct));
      if (sideBySide) qs.set('sbs', '1');
      if (hideNames !== DEFAULT_HIDE_NAMES) qs.set('anon', hideNames ? '1' : '0');
      if (!watchUniversalTransparency) qs.set('ut', '0');
      return qs;
    }
    function buildCurrentReplayShareUrl(includeTimestamp) {
      const baseUrl = window.location.origin + '/watch/' + encodeURIComponent(SHARE_ID || '');
      const curRealSec = Math.round((video.currentTime || 0) * mp4TimeCompressionRatio);
      const tVal = (includeTimestamp && (curRealSec >= 3 || (video.paused && curRealSec >= 1))) ? curRealSec : null;
      const qStr = buildReplayQueryParams(tVal).toString();
      return qStr ? (baseUrl + '?' + qStr) : baseUrl;
    }
    function syncUrlStateToAddressBar() {
      if (IS_CLEAN_STAGE || IS_EMBED) return;
      try {
        const existingT = new URLSearchParams(window.location.search).get('t');
        const qStr = buildReplayQueryParams(existingT).toString();
        const nextPath = window.location.pathname + (qStr ? ('?' + qStr) : '');
        window.history.replaceState(null, '', nextPath);
      } catch (_) {}
    }
    function refreshWatchDmgButtonsUi() {
      const label = watchDmgMode === 'exact_pct'
        ? '📊 Dmg: Full %'
        : (watchDmgMode === 'counts_only' ? '🔢 Dmg: Counts' : '🎨 Dmg: ● Dots');
      const isAct = watchDmgMode !== 'counts_only';
      ['btn-watch-dmg-mode', 'cmp-chip-dmg'].forEach(id => {
        const b = document.getElementById(id);
        if (b) {
          b.textContent = label;
          b.classList.toggle('active', isAct);
        }
      });
    }
    function cycleWatchDmgMode() {
      const order = ['color_coded', 'exact_pct', 'counts_only'];
      const nextIdx = (order.indexOf(watchDmgMode) + 1) % order.length;
      watchDmgMode = order[nextIdx];
      refreshWatchDmgButtonsUi();
      try {
        if (hudIframe.contentWindow && typeof hudIframe.contentWindow.setHudDamageDisplayMode === 'function') {
          hudIframe.contentWindow.setHudDamageDisplayMode(watchDmgMode);
        }
      } catch (_) {}
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function refreshWatchLeakButtonsUi() {
      const label = watchLeakGraphMode === 'between_all'
        ? '📈 Leak: All'
        : (watchLeakGraphMode === 'below_all'
          ? '📈 Leak: Below'
          : (watchLeakGraphMode === 'below_lead'
            ? '📈 Leak: Below (Ld)'
            : (watchLeakGraphMode === 'off' ? '📈 Leak: OFF' : '📈 Leak: Lead')));
      const isAct = watchLeakGraphMode !== 'off';
      ['btn-watch-leak-graph', 'cmp-chip-leak'].forEach(id => {
        const b = document.getElementById(id);
        if (b) {
          b.textContent = label;
          b.classList.toggle('active', isAct);
        }
      });
    }
    function cycleWatchLeakGraph() {
      const order = ['between_lead', 'between_all', 'below_all', 'off'];
      const nextIdx = (order.indexOf(watchLeakGraphMode) + 1) % order.length;
      watchLeakGraphMode = order[nextIdx];
      refreshWatchLeakButtonsUi();
      try {
        const win = hudIframe.contentWindow;
        if (win && typeof win.setLeakGraphPlacement === 'function') {
          win.setLeakGraphPlacement(getWatchLeakPlacement());
        }
        if (win && typeof win.setLeakGraphLeadOnly === 'function') {
          win.setLeakGraphLeadOnly(isWatchLeakLeadOnly());
        }
      } catch (_) {}
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function refreshWatchCountButtonsUi() {
      const label = watchCountMode === 'turns'
        ? '🔢 Count: Turns'
        : (watchCountMode === 'opp_fasts' ? '🔢 Count: Their F' : '🔢 Count: My F');
      const isAct = watchCountMode !== 'my_fasts';
      ['btn-watch-count-mode', 'cmp-chip-count'].forEach(id => {
        const b = document.getElementById(id);
        if (b) {
          b.textContent = label;
          b.classList.toggle('active', isAct);
        }
      });
    }
    function cycleWatchCountMode() {
      const order = ['my_fasts', 'opp_fasts', 'turns'];
      const nextIdx = (order.indexOf(watchCountMode) + 1) % order.length;
      watchCountMode = order[nextIdx];
      try { localStorage.setItem('ss_watch_count_mode', watchCountMode); } catch (_) {}
      refreshWatchCountButtonsUi();
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function refreshWatchCursorButtonsUi() {
      const activeNow = Boolean(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor);
      const label = activeNow ? '⏱️ Cursor: ON' : '⏱️ Cursor: OFF';
      ['btn-watch-cursor-main', 'btn-watch-cursor', 'cmp-chip-cursor'].forEach(id => {
        const b = document.getElementById(id);
        if (b) {
          b.textContent = label;
          b.classList.toggle('active', activeNow);
        }
      });
    }
    function mountProVipCursorButtonsIfNeeded() {
      if (!IS_VIEWER_PRO_OR_VIP) return;
      const mainSlot = document.getElementById('watch-cursor-main-slot');
      if (mainSlot && !document.getElementById('btn-watch-cursor-main')) {
        mainSlot.innerHTML = '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor-main" style="padding:4px 7px;font-size:10.5px" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>';
      }
      const toolsSlot = document.getElementById('tools-cursor-slot');
      if (toolsSlot && !document.getElementById('btn-watch-cursor')) {
        toolsSlot.innerHTML = '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>';
      }
      const cmpSlot = document.getElementById('cmp-cursor-slot');
      if (cmpSlot && !document.getElementById('cmp-chip-cursor')) {
        cmpSlot.innerHTML = '<button type="button" id="cmp-chip-cursor" onclick="toggleWatchEnergyCursor()" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>';
      }
      refreshWatchCursorButtonsUi();
    }
    async function maybeUpgradeWatchSessionFromStorage() {
      if (IS_VIEWER_PRO_OR_VIP) return;
      let savedUser = '';
      let hasCookieAuth = false;
      try {
        localStorage.removeItem('sspvp_vault_session');
        localStorage.removeItem('sspvp_vault_key');
        hasCookieAuth = Boolean(
          readWatchCookie('sspvp_vault_auth') === '1' || readWatchCookie('sspvp_vault_session')
        );
        savedUser = (localStorage.getItem('sspvp_vault_user') || localStorage.getItem('gbl_web_screen_name_v700') || readWatchCookie('sspvp_vault_user') || '').trim();
      } catch (_) {}
      if (!hasCookieAuth && !savedUser) return;
      try {
        const res = await fetch('/v1/auth/session-check', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
            ...(savedUser ? { 'X-Trainer-Screen-Name': savedUser } : {})
          },
          body: JSON.stringify({ screenName: savedUser })
        });
        if (!res.ok) return;
        const data = await res.json();
        const t = String((data && data.tier) || '').trim().toLowerCase();
        if (!data || !data.ok || !data.authenticated || (t !== 'pro' && t !== 'vip' && t !== 'comp')) return;
        VIEWER_OWN_TIER = t;
        IS_VIEWER_PRO_OR_VIP = (t === 'pro' || t === 'vip');
        CAN_VIEWER_USE_WHATIF = true;
        try {
          const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
          const sec = window.location.protocol === 'https:' ? '; Secure' : '';
          if (data.screenName) {
            document.cookie = 'sspvp_vault_user=' + encodeURIComponent(data.screenName) + '; path=/; max-age=2592000; SameSite=Lax' + dom + sec;
          }
          document.cookie = 'sspvp_vault_auth=1; path=/; max-age=2592000; SameSite=Lax' + dom + sec;
        } catch (_) {}
        watchEnergyCursor = resolveInitialWatchEnergyCursor();
        mountProVipCursorButtonsIfNeeded();
        if (typeof renderWatchCoachStrip === 'function' && watchCoachAudit) renderWatchCoachStrip();
        try {
          const win = hudIframe.contentWindow;
          if (win && typeof win.setProOrVipStatus === 'function') win.setProOrVipStatus(true);
          if (win && typeof win.setEnergyCursorReplay === 'function') win.setEnergyCursorReplay(watchEnergyCursor);
        } catch (_) {}
        syncHudFrame();
      } catch (_) {}
    }
    function toggleWatchEnergyCursor() {
      if (!IS_VIEWER_PRO_OR_VIP) {
        watchEnergyCursor = false;
        return;
      }
      watchEnergyCursor = !watchEnergyCursor;
      try {
        localStorage.setItem('gbl_energy_cursor_replay', watchEnergyCursor ? 'true' : 'false');
      } catch (_) {}
      refreshWatchCursorButtonsUi();
      try {
        const win = hudIframe.contentWindow;
        if (win && typeof win.setProOrVipStatus === 'function') win.setProOrVipStatus(true);
        if (win && typeof win.setEnergyCursorReplay === 'function') win.setEnergyCursorReplay(watchEnergyCursor);
      } catch (_) {}
      pushWatchPlaybackStateToHud(false);
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function refreshShieldButtonsUi() {
      const btn = document.getElementById('btn-shield-hud');
      if (btn) {
        btn.classList.toggle('active', !!showShieldHud);
        btn.textContent = !IS_SHIELD_HUD_UNLOCKED ? '🔒 Shield' : (showShieldHud ? '🛡️ Shield: ON' : '🛡️ Shield: OFF');
      }
      const cmpShield = document.getElementById('cmp-chip-shield');
      if (cmpShield) {
        cmpShield.classList.toggle('active', !!showShieldHud);
        cmpShield.textContent = !IS_SHIELD_HUD_UNLOCKED ? '🔒 Shield' : (showShieldHud ? '🛡️ Shield' : '🛡️ Shield: OFF');
      }
    }
    function isLegacyCoachFrame(f) {
      if (!f) return false;
      const p = String(f.recommendedPhase || '').trim().toUpperCase();
      if (p === 'LEAD' || p === 'MIDGAME' || p === 'ENDGAME' || p === 'POST_FAINT_SWAP' || p === 'OPP_SWAP' || p === 'FAINT_ENTRY' || p === 'SHIELD_CALL') {
        return true;
      }
      const a = String(f.recommendedAction || '').trim().toUpperCase();
      if (!a) return false;
      return a.startsWith('[ABC]') ||
        a.startsWith('[ABB]') ||
        a.startsWith('[ABA]') ||
        a.startsWith('[SHIELD]') ||
        a.includes('STAY IN') ||
        a.includes('SOFT LOSE') ||
        a.includes('SEND ->') ||
        a.includes('PUNISH LOCK') ||
        a.includes('SAFE PIVOT') ||
        a.includes('COUNTER ->') ||
        a.includes('CLOSE 1V1') ||
        a.includes('1V1 ') ||
        a.includes('2V1 ') ||
        a.includes('1V2 ') ||
        a.includes('ABB BAIT') ||
        a.includes('CHIP ->') ||
        a.includes('SWAP ->') ||
        a.includes('-> CATCH') ||
        a.includes('-> THROW') ||
        a.startsWith('FARM DOWN:') ||
        a.includes('THROW ON #') ||
        a.includes('AWAITING LEAD');
    }
    function refreshLegacyCoachReplayButtonsUi() {
      const drawerBtn = document.getElementById('btn-legacy-coach');
      const cmpBtn = document.getElementById('cmp-chip-legacy');
      const showLegacyBtn = Boolean(hasLegacyCoachTrace);
      const isLegOn = Boolean(showLegacyBtn && useLegacyCoachReplay);
      if (drawerBtn) {
        drawerBtn.style.display = showLegacyBtn ? '' : 'none';
        drawerBtn.classList.toggle('active', isLegOn);
        drawerBtn.textContent = isLegOn ? '🕰️ Legacy AI: ON' : '🕰️ Legacy AI: OFF';
      }
      if (cmpBtn) {
        cmpBtn.style.display = showLegacyBtn ? '' : 'none';
        cmpBtn.classList.toggle('active', isLegOn);
        cmpBtn.textContent = isLegOn ? '🕰️ Legacy: ON' : '🕰️ Legacy AI';
      }
    }
    function toggleLegacyCoachReplay() {
      if (!hasLegacyCoachTrace) return;
      useLegacyCoachReplay = !useLegacyCoachReplay;
      refreshLegacyCoachReplayButtonsUi();
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function refreshCompactCustomizerUi() {
      const bar = document.getElementById('compact-customizer-bar');
      if (bar) bar.style.display = hudMode === 'compact' ? 'flex' : 'none';
      const c = compactHudConfig;
      const tbMode = c.toolbarMode === 'always' || c.toolbarMode === 'hidden' ? c.toolbarMode : 'auto';
      const hasStrip = !!(c.showStripPacing || c.showBackline);
      const bothStrip = !!(c.showStripPacing && c.showBackline);
      const chipMap = [
        ['cmp-chip-opp', c.showOppAttacks],
        ['cmp-chip-my', c.showMyAttacks],
        ['cmp-chip-strip-pace', c.showStripPacing],
        ['cmp-chip-backline', c.showBackline],
        ['cmp-chip-matrix', c.showMatrix],
        ['cmp-chip-pacing', c.showPacing]
      ];
      chipMap.forEach(([id, on]) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', !!on);
      });
      const tbBtn = document.getElementById('cmp-chip-toolbar');
      if (tbBtn) {
        tbBtn.classList.toggle('active', tbMode !== 'hidden');
        tbBtn.textContent = tbMode === 'always' ? '🎥 Bar: On' : tbMode === 'hidden' ? '🎥 Bar: Off' : '🎥 Bar: Auto';
      }
      const isMovesDef = c.showOppAttacks && c.showMyAttacks && !hasStrip && !c.showMatrix && c.showPacing && tbMode === 'auto';
      const isMinimal = !c.showOppAttacks && !c.showMyAttacks && bothStrip && !c.showMatrix && c.showPacing && tbMode === 'auto';
      const isCoachMoves = c.showOppAttacks && !c.showMyAttacks && bothStrip && !c.showMatrix && c.showPacing && tbMode === 'auto';
      const isFullLite = c.showOppAttacks && c.showMyAttacks && bothStrip && c.showMatrix && c.showPacing && tbMode === 'auto';
      const pDef = document.getElementById('cmp-pre-moves-def');
      const pMin = document.getElementById('cmp-pre-minimal');
      const pMov = document.getElementById('cmp-pre-moves');
      const pFul = document.getElementById('cmp-pre-full');
      if (pDef) pDef.classList.toggle('active', isMovesDef);
      if (pMin) pMin.classList.toggle('active', isMinimal);
      if (pMov) pMov.classList.toggle('active', isCoachMoves);
      if (pFul) pFul.classList.toggle('active', isFullLite);
      const sumLbl = document.getElementById('cmp-summary-label');
      if (sumLbl) {
        const pName = isMovesDef ? 'Moves (Def)' : isMinimal ? 'Minimal' : isCoachMoves ? 'Strip+Opp' : isFullLite ? 'Full-Lite' : 'Custom';
        sumLbl.textContent = '🧩 Compact: ' + pName;
      }
      refreshWatchDmgButtonsUi();
      refreshShieldButtonsUi();
      refreshLegacyCoachReplayButtonsUi();
    }
    function persistAndPushCompactHudConfig() {
      compactHudConfig.showCoach = !!(compactHudConfig.showStripPacing || compactHudConfig.showBackline);
      try { localStorage.setItem('sspvp_compact_hud_cfg_v2', JSON.stringify(compactHudConfig)); } catch (_) {}
      refreshCompactCustomizerUi();
      syncUrlStateToAddressBar();
      try {
        if (hudIframe.contentWindow && typeof hudIframe.contentWindow.setCompactHudConfig === 'function') {
          hudIframe.contentWindow.setCompactHudConfig(compactHudConfig);
        }
      } catch (_) {}
      syncHudFrame();
    }
    function toggleReplayCompactChip(key) {
      compactHudConfig[key] = !compactHudConfig[key];
      persistAndPushCompactHudConfig();
    }
    function cycleReplayCompactToolbar() {
      const cur = compactHudConfig.toolbarMode === 'always' || compactHudConfig.toolbarMode === 'hidden' ? compactHudConfig.toolbarMode : 'auto';
      compactHudConfig.toolbarMode = cur === 'auto' ? 'always' : (cur === 'always' ? 'hidden' : 'auto');
      persistAndPushCompactHudConfig();
    }
    function applyReplayCompactPreset(preset) {
      if (preset === 'minimal') {
        compactHudConfig = { showOppAttacks: false, showMyAttacks: false, showCoach: true, showStripPacing: true, showBackline: true, showMatrix: false, showPacing: true, toolbarMode: 'auto' };
      } else if (preset === 'coach_moves') {
        compactHudConfig = { showOppAttacks: true, showMyAttacks: false, showCoach: true, showStripPacing: true, showBackline: true, showMatrix: false, showPacing: true, toolbarMode: 'auto' };
      } else if (preset === 'full_lite') {
        compactHudConfig = { showOppAttacks: true, showMyAttacks: true, showCoach: true, showStripPacing: true, showBackline: true, showMatrix: true, showPacing: true, toolbarMode: 'auto' };
      } else {
        compactHudConfig = { showOppAttacks: true, showMyAttacks: true, showCoach: false, showStripPacing: false, showBackline: false, showMatrix: false, showPacing: true, toolbarMode: 'auto' };
      }
      persistAndPushCompactHudConfig();
    }
    function setHudMode(m) {
      hudMode = m;
      ['live','compact','diag','off'].forEach(k => { const b = document.getElementById('mode-' + k); if (b) b.classList.toggle('active', k === m); });
      hudLayer.style.display = m === 'off' ? 'none' : 'block';
      refreshCompactCustomizerUi();
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function toggleShieldHud() {
      if (!IS_SHIELD_HUD_UNLOCKED) {
        alert('🏅 The Attack Incoming! Shield Decision Overlay is unlocked permanently with Lifetime Supporter ($2 one-time) or any Legend Pro / VIP pass!');
        return;
      }
      showShieldHud = !showShieldHud;
      refreshShieldButtonsUi();
      syncUrlStateToAddressBar();
      try {
        if (hudIframe.contentWindow && hudIframe.contentWindow.setReplayShieldOverlayEnabled) {
          hudIframe.contentWindow.setReplayShieldOverlayEnabled(showShieldHud);
        }
      } catch (_) {}
      syncHudFrame();
    }
    function toggleHudPos() {
      hudTop = !hudTop;
      hudLayer.classList.toggle('pos-top', hudTop);
      document.getElementById('btn-pos').textContent = hudTop ? '⬆️ Top' : '⬇️ Bot';
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function updateOpacity(val) {
      currentHudTransparencyPct = Math.max(15, Math.min(100, Number(val) || 50));
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function togglePrivacy() {
      if (DEFAULT_HIDE_NAMES && !IS_REPLAY_OWNER) return;
      hideNames = !hideNames;
      document.getElementById('hdr-trainer').textContent = hideNames ? 'Trainer' : rawTrainerName;
      document.getElementById('btn-privacy').textContent = hideNames ? '🕵️ Names Hidden' : '🕵️ Hide Names';
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function toggleWatchClearBg() {
      watchUniversalTransparency = !watchUniversalTransparency;
      const cb = document.getElementById('btn-clear-bg');
      if (cb) {
        cb.classList.toggle('active', watchUniversalTransparency);
        cb.textContent = watchUniversalTransparency ? '🪟 Clear: ON' : '🪟 Clear: OFF';
      }
      try {
        if (hudIframe.contentWindow && typeof hudIframe.contentWindow.setUniversalOverlayTransparency === 'function') {
          hudIframe.contentWindow.setUniversalOverlayTransparency(watchUniversalTransparency);
        }
      } catch (_) {}
      syncUrlStateToAddressBar();
      syncHudFrame();
    }
    function toggleLayout() {
      sideBySide = !sideBySide;
      stageWrap.classList.toggle('side-by-side', sideBySide);
      if (sideBySide) {
        stageWrap.appendChild(hudLayer);
      } else {
        document.getElementById('video-box').appendChild(hudLayer);
      }
      document.getElementById('btn-layout').textContent = sideBySide ? '📐 Side-by-Side: ON' : '📐 Side-by-Side: OFF';
      syncUrlStateToAddressBar();
      setTimeout(syncHudFrame, 60);
    }
    function applyInitialWatchUiState() {
      ['live','compact','diag','off'].forEach(k => { const b = document.getElementById('mode-' + k); if (b) b.classList.toggle('active', k === hudMode); });
      hudLayer.style.display = hudMode === 'off' ? 'none' : 'block';
      hudLayer.classList.toggle('pos-top', hudTop);
      const posBtn = document.getElementById('btn-pos');
      if (posBtn) posBtn.textContent = hudTop ? '⬆️ Top' : '⬇️ Bot';
      const opSlider = document.getElementById('hud-opacity');
      if (opSlider) opSlider.value = String(currentHudTransparencyPct);
      const trSpan = document.getElementById('hdr-trainer');
      if (trSpan) trSpan.textContent = hideNames ? 'Trainer' : rawTrainerName;
      const privBtn = document.getElementById('btn-privacy');
      if (privBtn) privBtn.textContent = hideNames ? '🕵️ Names Hidden' : '🕵️ Hide Names';
      const clrBtn = document.getElementById('btn-clear-bg');
      if (clrBtn) {
        clrBtn.classList.toggle('active', watchUniversalTransparency);
        clrBtn.textContent = watchUniversalTransparency ? '🪟 Clear: ON' : '🪟 Clear: OFF';
      }
      stageWrap.classList.toggle('side-by-side', sideBySide);
      if (sideBySide) {
        stageWrap.appendChild(hudLayer);
      } else {
        document.getElementById('video-box').appendChild(hudLayer);
      }
      const layoutBtn = document.getElementById('btn-layout');
      if (layoutBtn) layoutBtn.textContent = sideBySide ? '📐 Side-by-Side: ON' : '📐 Side-by-Side: OFF';
      refreshWatchDmgButtonsUi();
      refreshWatchLeakButtonsUi();
      refreshWatchCountButtonsUi();
      refreshWatchCursorButtonsUi();
      refreshCompactCustomizerUi();
      syncTurningPointsCollapseUi();
      document.documentElement.classList.toggle('watch-spark-hidden', Boolean(watchSparklineHidden));
    }
    applyInitialWatchUiState();

    function refreshWatchIssueBannerUi() {
      const hdrFlagBtn = document.getElementById('btn-flag-issue-hdr');
      const hdrUnflagBtn = document.getElementById('btn-unflag-issue-hdr');
      const banner = document.getElementById('diag-issue-banner');
      const textEl = document.getElementById('diag-issue-text');
      if (hdrFlagBtn) {
        hdrFlagBtn.textContent = isIssueFlagged ? '🚩 Flagged ✓ (Edit)' : '🚩 Flag Issue';
        hdrFlagBtn.style.borderColor = isIssueFlagged ? '#f59e0b' : '#b91c1c';
        hdrFlagBtn.style.color = isIssueFlagged ? '#fbbf24' : '#fca5a5';
        hdrFlagBtn.style.background = isIssueFlagged ? 'rgba(245,158,11,0.16)' : 'rgba(185,28,28,0.18)';
      }
      if (hdrUnflagBtn) {
        hdrUnflagBtn.style.display = isIssueFlagged ? 'inline-flex' : 'none';
      }
      if (banner) {
        if (isIssueFlagged) {
          banner.style.display = 'flex';
          banner.style.background = 'rgba(245,158,11,0.12)';
          banner.style.borderColor = 'rgba(245,158,11,0.45)';
          banner.style.color = '#fef3c7';
          if (textEl) {
            textEl.innerHTML = '🚩 <strong>Reported Diagnostic Issue:</strong> ' + escapeHtmlText(currentIssueNote || 'Flagged for diagnostic review');
          }
        } else {
          banner.style.display = 'none';
        }
      }
    }

    function escapeHtmlText(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    async function flagOrEditCurrentIssue() {
      const note = prompt(
        '🚩 Flag / Update Issue Report for this Battle:\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):',
        currentIssueNote || ''
      );
      if (note === null) return;
      const cleanNote = note.trim();
      if (!cleanNote) {
        if (isIssueFlagged && confirm('You left the description blank. Would you like to unflag & retract this issue report instead?')) {
          return unflagCurrentIssue();
        }
        alert('Please enter a brief description of the issue to flag this battle.');
        return;
      }
      const hdrFlagBtn = document.getElementById('btn-flag-issue-hdr');
      if (hdrFlagBtn) {
        hdrFlagBtn.disabled = true;
        hdrFlagBtn.textContent = '⏳ Flagging...';
      }
      try {
        let devId = '';
        try {
          devId = localStorage.getItem('silphscope_device_id') || 'web_replay_client';
        } catch (_) {}
        const res = await fetch('/v1/dvr/flag', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
            'X-Trainer-Screen-Name': rawTrainerName,
            'X-Device-Hash': devId
          },
          body: JSON.stringify({
            shareId: SHARE_ID,
            battleId: SHARE_BATTLE_ID,
            screenName: rawTrainerName,
            userIssueNote: cleanNote,
            league: SHARE_LEAGUE,
            matchupSummary: SHARE_MATCHUP,
            deviceHash: devId
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('HTTP ' + res.status));
        }
        currentIssueNote = cleanNote;
        isIssueFlagged = true;
        if (hdrFlagBtn) hdrFlagBtn.disabled = false;
        refreshWatchIssueBannerUi();
      } catch (e) {
        alert('Could not flag issue report: ' + e.message);
        if (hdrFlagBtn) hdrFlagBtn.disabled = false;
        refreshWatchIssueBannerUi();
      }
    }

    async function unflagCurrentIssue() {
      if (!confirm('Unflag and retract this issue report?')) return;
      const btn = document.getElementById('btn-unflag-issue');
      const hdrUnflagBtn = document.getElementById('btn-unflag-issue-hdr');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Unflagging...';
      }
      if (hdrUnflagBtn) {
        hdrUnflagBtn.disabled = true;
        hdrUnflagBtn.textContent = '⏳ Unflagging...';
      }
      try {
        let devId = '';
        try {
          devId = localStorage.getItem('silphscope_device_id') || 'web_replay_client';
        } catch (_) {}
        const res = await fetch('/v1/dvr/unflag', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c',
            'X-Trainer-Screen-Name': rawTrainerName,
            'X-Device-Hash': devId
          },
          body: JSON.stringify({
            shareId: SHARE_ID,
            battleId: SHARE_BATTLE_ID,
            screenName: rawTrainerName,
            deviceHash: devId
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('HTTP ' + res.status));
        }
        isIssueFlagged = false;
        currentIssueNote = '';
        if (btn) {
          btn.disabled = false;
          btn.textContent = '↩️ Unflag Issue';
        }
        if (hdrUnflagBtn) {
          hdrUnflagBtn.disabled = false;
          hdrUnflagBtn.textContent = '↩️ Unflag Issue';
        }
        refreshWatchIssueBannerUi();
      } catch (e) {
        alert('Could not unflag issue report: ' + e.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '↩️ Unflag Issue';
        }
        if (hdrUnflagBtn) {
          hdrUnflagBtn.disabled = false;
          hdrUnflagBtn.textContent = '↩️ Unflag Issue';
        }
      }
    }

    function abbrPoke3(name, isShadow) {
      if (!name || name === 'Waiting...') return 'OPP';
      const clean = String(name)
        .replace(/^Shadow\s+/i, '')
        .replace(/^Mega\s+/i, '')
        .replace(/^(Kanto|Alolan|Galarian|Hisuian|Paldean)\s+/i, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .trim()
        .substring(0, 3)
        .toUpperCase() || 'POK';
      const pref = (isShadow || /^Shadow\s+/i.test(name)) ? 'S' : '';
      return (pref + clean).substring(0, 4);
    }

    function abbrMove5(move) {
      if (!move || move === '—') return '—';
      const s = String(move).replace(/\*/g, '').trim();
      const words = s.split(/[\s-]+/).filter(Boolean);
      if (words.length >= 2 && s.length > 5) {
        return words.map(w => w[0].toUpperCase()).join('').substring(0, 4);
      }
      return s.substring(0, 5);
    }

    function lookupSpeciesMeta(rawName, leagueStr, isBestBuddy = false) {
      const s = String(rawName || '').trim();
      const isShad = /^Shadow\s+/i.test(s) || /\(Shadow\)/i.test(s);
      const clean = s.replace(/^Shadow\s+/i, '').replace(/\s*\(Shadow\)/i, '').trim();
      const lower = clean.toLowerCase();
      const base = lower.replace(/\s*\([^)]*\)/g, '').trim().replace(/\s+/g, '_');
      const shadSet = new Set(Array.isArray(PVP_DB.shadowEligibleKeys) ? PVP_DB.shadowEligibleKeys : []);
      const fallbackShadElig = shadSet.size > 0
        ? (shadSet.has(lower) || shadSet.has(base) || shadSet.has(base.replace(/-/g, '_')))
        : true;
      const dbEntry =
        PVP_DB.species[lower] ||
        PVP_DB.species[lower.replace(/\s+/g, '_')] ||
        PVP_DB.species[base] ||
        {
          name: clean || 'Pokemon',
          speciesId: base || 'pokemon',
          baseSpecies: base || 'pokemon',
          formLabel: 'Base',
          shadowEligible: fallbackShadElig,
          forms: ['Base'],
          types: ['normal'],
          defaultCp: 1500,
          fastMove: 'Tackle',
          fastTurns: 1,
          c1: 'Body Slam',
          c2: 'Surf',
          c3: 'Earthquake',
          atk: 175,
          def: 175,
          hp: 180
        };
      const uLg = String(leagueStr || SHARE_LEAGUE || 'GREAT LEAGUE').toUpperCase();
      const cpCap = (uLg.includes('MASTER') || uLg.includes('10000')) ? 4500 : (uLg.includes('ULTRA') || uLg.includes('2500') || uLg.includes('CAULDRON')) ? 2500 : 1500;
      const uAtk = (dbEntry.atk || 175) + (cpCap >= 4500 ? 15 : 7);
      const uDef = (dbEntry.def || 175) + (cpCap >= 4500 ? 15 : 14);
      const uHp = (dbEntry.hp || 180) + (cpCap >= 4500 ? 15 : 14);
      const maxCpm = isBestBuddy ? 0.8453 : 0.8403;
      const cpm = Math.min(maxCpm, Math.max(0.45, Math.sqrt(((cpCap >= 4500 ? 10000 : cpCap) * 10.0) / (uAtk * Math.sqrt(uDef * uHp)))));
      const effCp = Math.max(100, Math.floor(uAtk * Math.sqrt(uDef * uHp) * cpm * cpm / 10.0));
      return {
        ...dbEntry,
        name: clean || dbEntry.name,
        isShadow: isShad,
        effCp,
        effAtk: uAtk * cpm,
        effDef: uDef * cpm,
        effHp: Math.max(20, Math.floor(uHp * cpm))
      };
    }

    function lookupFastStats(moveName, fallbackTurns) {
      const k = String(moveName || '').replace(/\*/g, '').trim().toLowerCase();
      const spaceK = k.replace(/-/g, ' ');
      const found = PVP_DB.fastMoves[k] || PVP_DB.fastMoves[spaceK];
      const turns = (found && found.turns) || fallbackTurns || 2;
      return {
        name: String(moveName || 'Fast'),
        turns,
        energy: (found && found.energy) || Math.max(3, turns * 4),
        power: (found && found.power !== undefined) ? found.power : Math.max(3, turns * 3),
        type: (found && found.type) || 'normal'
      };
    }

    function lookupChargedStats(moveName, fallbackType, fallbackEnergy) {
      const k = String(moveName || '').replace(/\*/g, '').trim().toLowerCase();
      const spaceK = k.replace(/-/g, ' ');
      const found = PVP_DB.chargedMoves[k] || PVP_DB.chargedMoves[spaceK];
      return {
        name: String(moveName || 'Charged').replace(/\*/g, '').trim(),
        type: (found && found.type) || fallbackType || 'normal',
        power: (found && found.power) || 80,
        energy: (found && found.energy) || fallbackEnergy || 50
      };
    }

    function getTypeEff(moveType, defTypes) {
      const atk = String(moveType || 'normal').toLowerCase().trim();
      const chart = {
        normal: { rock: 0.625, steel: 0.625, ghost: 0.390625 },
        fire: { grass: 1.6, ice: 1.6, bug: 1.6, steel: 1.6, fire: 0.625, water: 0.625, rock: 0.625, dragon: 0.625 },
        water: { fire: 1.6, ground: 1.6, rock: 1.6, water: 0.625, grass: 0.625, dragon: 0.625 },
        electric: { water: 1.6, flying: 1.6, electric: 0.625, grass: 0.625, dragon: 0.625, ground: 0.390625 },
        grass: { water: 1.6, ground: 1.6, rock: 1.6, fire: 0.625, grass: 0.625, poison: 0.625, flying: 0.625, bug: 0.625, dragon: 0.625, steel: 0.625 },
        ice: { grass: 1.6, ground: 1.6, flying: 1.6, dragon: 1.6, fire: 0.625, water: 0.625, ice: 0.625, steel: 0.625 },
        fighting: { normal: 1.6, ice: 1.6, rock: 1.6, dark: 1.6, steel: 1.6, poison: 0.625, flying: 0.625, psychic: 0.625, bug: 0.625, fairy: 0.625, ghost: 0.390625 },
        poison: { grass: 1.6, fairy: 1.6, poison: 0.625, ground: 0.625, rock: 0.625, ghost: 0.625, steel: 0.390625 },
        ground: { fire: 1.6, electric: 1.6, poison: 1.6, rock: 1.6, steel: 1.6, grass: 0.625, bug: 0.625, flying: 0.390625 },
        flying: { grass: 1.6, fighting: 1.6, bug: 1.6, electric: 0.625, rock: 0.625, steel: 0.625 },
        psychic: { fighting: 1.6, poison: 1.6, psychic: 0.625, steel: 0.625, dark: 0.390625 },
        bug: { grass: 1.6, psychic: 1.6, dark: 1.6, fire: 0.625, fighting: 0.625, poison: 0.625, flying: 0.625, ghost: 0.625, steel: 0.625, fairy: 0.625 },
        rock: { fire: 1.6, ice: 1.6, flying: 1.6, bug: 1.6, fighting: 0.625, ground: 0.625, steel: 0.625 },
        ghost: { psychic: 1.6, ghost: 1.6, dark: 0.625, normal: 0.390625 },
        dragon: { dragon: 1.6, steel: 0.625, fairy: 0.390625 },
        dark: { psychic: 1.6, ghost: 1.6, fighting: 0.625, dark: 0.625, fairy: 0.625 },
        steel: { ice: 1.6, rock: 1.6, fairy: 1.6, fire: 0.625, water: 0.625, electric: 0.625, steel: 0.625 },
        fairy: { fighting: 1.6, dragon: 1.6, dark: 1.6, fire: 0.625, poison: 0.625, steel: 0.625 }
      };
      let mult = 1.0;
      const row = chart[atk] || {};
      for (const dt of (defTypes || ['normal'])) {
        const d = String(dt || 'normal').toLowerCase().trim();
        if (row[d] !== undefined) mult *= row[d];
      }
      return mult;
    }

    function stageMult(stg) {
      const s = Math.max(-4, Math.min(4, Number(stg) || 0));
      return s >= 0 ? (4 + s) / 4 : 4 / (4 - s);
    }

    function calcFastDmgPct(atkMeta, defMeta, fastMoveName, isAtkShadow, isDefShadow) {
      const fStats = lookupFastStats(fastMoveName, 2);
      const stab = atkMeta.types.includes(fStats.type) ? 1.2 : 1.0;
      const eff = getTypeEff(fStats.type, defMeta.types);
      const eAtk = atkMeta.effAtk * (isAtkShadow ? 1.2 : 1.0);
      const eDef = defMeta.effDef * (isDefShadow ? 0.8333333 : 1.0);
      const raw = Math.floor(0.5 * fStats.power * (eAtk / Math.max(10, eDef)) * stab * eff * 1.3) + 1;
      const pct = Math.round((raw / Math.max(20, defMeta.effHp)) * 100);
      return Math.max(1, Math.min(40, pct));
    }

    function isMorpekoSpecies(name) {
      const k = String(name || '').replace(/^Shadow\s+/i, '').replace(/\s*\(Shadow\)/i, '').split('(')[0].trim().toLowerCase();
      return k === 'morpeko' || k.startsWith('morpeko ');
    }

    function isAuraWheelMove(moveName) {
      return String(moveName || '').toLowerCase().replace(/[^a-z]/g, '').startsWith('aurawheel');
    }

    function resolveEffectiveChargedMoveType(attackerName, moveName, fallbackType, isMorpekoHangry) {
      if (isMorpekoSpecies(attackerName) && isAuraWheelMove(moveName)) {
        return isMorpekoHangry ? 'dark' : 'electric';
      }
      return String(fallbackType || 'normal').toLowerCase();
    }

    function calcChargedDmgPct(atkMeta, defMeta, moveName, isAtkShadow, isDefShadow, atkStg, defStg, plusMoveLevel = 4, attackerMorpekoHangry = false) {
      const mStats = lookupChargedStats(moveName, atkMeta.types[0]);
      const cleanMv = String(moveName || '').trim();
      const isPlus = cleanMv.endsWith('+') || cleanMv.toUpperCase().endsWith('_PLUS');
      const pLvl = Number.isFinite(Number(plusMoveLevel)) ? Number(plusMoveLevel) : 4;
      const pMult = pLvl <= 0 ? 0 : pLvl === 1 ? 1.0 : pLvl === 2 ? 1.1 : pLvl === 3 ? 1.2 : 1.3;
      const atkName = (atkMeta && (atkMeta.baseSpecies || atkMeta.name)) || '';
      const effectiveType = resolveEffectiveChargedMoveType(atkName, moveName, mStats.type, attackerMorpekoHangry);
      if (isPlus && pMult <= 0) return { pct: 0, eff: 1.0, mStats, effectiveType };
      const effPwr = isPlus && Math.abs(pMult - 1.3) > 1e-6 ? Math.round((mStats.power / 1.3) * pMult) : mStats.power;
      const isMorpekoAuw = isMorpekoSpecies(atkName) && isAuraWheelMove(moveName);
      const stab = (isMorpekoAuw || atkMeta.types.includes(effectiveType)) ? 1.2 : 1.0;
      const eff = getTypeEff(effectiveType, defMeta.types);
      const eAtk = atkMeta.effAtk * (isAtkShadow ? 1.2 : 1.0) * stageMult(atkStg || 0);
      const eDef = defMeta.effDef * (isDefShadow ? 0.8333333 : 1.0) * stageMult(defStg || 0);
      const raw = Math.floor(0.5 * effPwr * (eAtk / Math.max(10, eDef)) * stab * eff * 1.3) + 1;
      const pct = Math.round((raw / Math.max(20, defMeta.effHp)) * 100);
      return { pct: Math.max(5, Math.min(100, pct)), eff, mStats, effectiveType };
    }

    function calc3DotMatrixString(uSpec, oSpec) {
      const uFast = lookupFastStats(uSpec.fastMove, uSpec.fastTurns);
      const oFast = lookupFastStats(oSpec.fastMove, oSpec.fastTurns);
      const uFastEff = getTypeEff(uFast.type, oSpec.meta.types);
      const oFastEff = getTypeEff(oFast.type, uSpec.meta.types);
      const uC1 = calcChargedDmgPct(uSpec.meta, oSpec.meta, uSpec.c1, uSpec.isShadow, oSpec.isShadow, 0, 0, uSpec.plusMoveLevel).pct;
      const uC2 = calcChargedDmgPct(uSpec.meta, oSpec.meta, uSpec.c2, uSpec.isShadow, oSpec.isShadow, 0, 0, uSpec.plusMoveLevel).pct;
      const oC1 = calcChargedDmgPct(oSpec.meta, uSpec.meta, oSpec.c1, oSpec.isShadow, uSpec.isShadow, 0, 0).pct;
      const oC2 = calcChargedDmgPct(oSpec.meta, uSpec.meta, oSpec.c2, oSpec.isShadow, uSpec.isShadow, 0, 0).pct;
      const uBest = Math.max(uC1, uC2);
      const oBest = Math.max(oC1, oC2);
      const uEpt = uFast.energy / Math.max(1, uFast.turns);
      const oEpt = oFast.energy / Math.max(1, oFast.turns);

      const codes = [0, 1, 2].map(sh => {
        const cWeight = sh === 0 ? 1.8 : sh === 1 ? 1.3 : 0.85;
        const fWeight = sh === 0 ? 95 : sh === 1 ? 120 : 155;
        const delta = (uBest * (uEpt / 3.5) - oBest * (oEpt / 3.5)) * cWeight + (uFastEff - oFastEff) * fWeight;
        const r = Math.max(150, Math.min(850, Math.round(500 + delta)));
        if (r >= 620) return 'SW';
        if (r >= 530) return 'W';
        if (r > 470) return 'N';
        if (r > 380) return 'L';
        return 'SL';
      });
      return { str: codes.join(','), r1s: codes[1] };
    }

    function getResolvedUserSpecs() {
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const rawSpecs = (summaryHeader && Array.isArray(summaryHeader.userTeamSpecs) && summaryHeader.userTeamSpecs.length > 0)
        ? summaryHeader.userTeamSpecs
        : [];
      const out = [];
      for (let i = 0; i < 3; i++) {
        const s = rawSpecs[i] || {};
        const spName = s.species || (i === 0 && frames[0] && frames[0].userActiveSpecies) || ['Feraligatr', 'Clodsire', 'Mandibuzz'][i];
        const meta = lookupSpeciesMeta(spName, lg, Boolean(s.isBestBuddy));
        const fastMove = s.fastMove || meta.fastMove;
        const fStats = lookupFastStats(fastMove, s.fastTurns || meta.fastTurns);
        const c1 = s.chargedMove1 || meta.c1;
        const c2 = s.chargedMove2 || meta.c2;
        const plusLvl = Number.isFinite(Number(s.plusMoveLevel)) ? Number(s.plusMoveLevel) : 4;
        const c3 = plusLvl > 0 ? (s.chargedMove3 || s.plusMove || (String(meta.c3 || '').endsWith('+') ? meta.c3 : '') || '') : '';
        const c1Stats = lookupChargedStats(c1, meta.types[0], s.chargedMove1Energy);
        const c2Stats = lookupChargedStats(c2, meta.types[0], s.chargedMove2Energy);
        const c3Stats = c3 ? lookupChargedStats(c3, meta.types[0], 50) : null;
        out.push({
          slotIndex: i,
          name: spName,
          code: abbrPoke3(spName, meta.isShadow),
          isShadow: meta.isShadow,
          isBestBuddy: Boolean(s.isBestBuddy),
          plusMoveLevel: plusLvl,
          cp: s.cp || meta.effCp,
          fastMove,
          fastTurns: fStats.turns,
          fastEnergy: s.fastEnergy || fStats.energy,
          c1,
          c1Energy: c1Stats.energy,
          c2,
          c2Energy: c2Stats.energy,
          c3,
          c3Energy: c3Stats ? c3Stats.energy : 999,
          meta
        });
      }
      return out;
    }

    function cleanBaseSpeciesKey(name) {
      return String(name || '')
        .replace(/^Shadow\s+/i, '')
        .replace(/\s*\(Shadow\)/i, '')
        .split('(')[0]
        .trim()
        .toLowerCase();
    }

    function buildSingleOppSpec(s, slotIdx, lg) {
      const spName = String(s.species || 'Opponent')
        .replace(/^Shadow\s+/i, '')
        .replace(/\s*\(Shadow\)/i, '')
        .trim() || 'Opponent';
      const meta = lookupSpeciesMeta(spName, lg);
      const isShad = manualOppShadowOverride !== null && slotIdx === 0
        ? manualOppShadowOverride
        : (s.isShadow !== undefined ? Boolean(s.isShadow) : (Boolean(s.rawNameHasShadow) || meta.isShadow));
      const fastMove = s.inferredFastMove || meta.fastMove;
      const fStats = lookupFastStats(fastMove, s.fastTurns || meta.fastTurns);
      const confirmed = Array.isArray(s.confirmedChargedMoves) ? s.confirmedChargedMoves.map(m => String(m).replace(/\*/g, '').trim()).filter(Boolean) : [];
      const candidatePoolFromSummary = Array.isArray(s.candidateChargedMoves)
        ? s.candidateChargedMoves.map(m => String(m).replace(/\*/g, '').trim()).filter(Boolean)
        : [];
      const c1 = meta.c1 || confirmed[0] || 'Body Slam';
      const c2 = (meta.c2 && meta.c2.toLowerCase() !== c1.toLowerCase())
        ? meta.c2
        : (confirmed[1] && confirmed[1].toLowerCase() !== c1.toLowerCase() ? confirmed[1] : 'Surf');
      const c3 = meta.c3 || 'Outrage';
      return {
        slotIndex: slotIdx,
        name: spName,
        code: abbrPoke3(spName, isShad),
        isShadow: isShad,
        cp: meta.effCp,
        fastMove,
        fastTurns: fStats.turns,
        fastEnergy: s.fastEnergy || fStats.energy,
        fastStatus: s.fastMoveStatus || (s.fastMoveConfirmed ? 'confirmed_standard' : 'unconfirmed'),
        fastConfirmed: Boolean(s.fastMoveConfirmed),
        confirmedMoves: confirmed,
        candidateChargedMoves: candidatePoolFromSummary,
        c1,
        c2,
        c3,
        meta
      };
    }

    function getAllResolvedOppSpecs() {
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const rawSpecs = (summaryHeader && Array.isArray(summaryHeader.oppTeamSpecs) && summaryHeader.oppTeamSpecs.length > 0)
        ? summaryHeader.oppTeamSpecs
        : [];
      const seenNames = [];
      for (const rs of rawSpecs) {
        if (rs && rs.species) {
          seenNames.push({
            ...rs,
            rawNameHasShadow: /shadow/i.test(String(rs.species))
          });
        }
      }
      if (seenNames.length === 0) {
        const distinct = [];
        for (const f of frames) {
          const sp = String(f.oppActiveSpecies || '').trim();
          if (sp && sp.toLowerCase() !== 'waiting...' && !distinct.some(d => cleanBaseSpeciesKey(d) === cleanBaseSpeciesKey(sp))) {
            distinct.push(sp);
          }
        }
        distinct.slice(0, 3).forEach((nm, idx) => seenNames.push({
          slotIndex: idx,
          species: nm,
          rawNameHasShadow: /shadow/i.test(nm)
        }));
      }
      return seenNames.slice(0, 3).map((s, i) => buildSingleOppSpec(s, i, lg));
    }

    // v7.10: Progressive Opponent Reveal — only return opponents revealed on the field up to frameArrayIdx
    function getRevealedOppSpecsAtFrame(frameArrayIdx) {
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const allSpecs = getAllResolvedOppSpecs();
      const targetFrame = frames[frameArrayIdx];
      const revealedRawNames = [];
      const seenBases = new Set();

      const addRevealedName = (rawNm) => {
        const trimmed = String(rawNm || '').trim();
        if (!trimmed || trimmed.toLowerCase() === 'waiting...' || trimmed.toLowerCase() === 'opponent') return;
        const baseKey = cleanBaseSpeciesKey(trimmed);
        if (!baseKey || seenBases.has(baseKey)) return;
        seenBases.add(baseKey);
        revealedRawNames.push(trimmed);
      };

      if (targetFrame && Array.isArray(targetFrame.revealedOppSpecies) && targetFrame.revealedOppSpecies.length > 0) {
        for (const nm of targetFrame.revealedOppSpecies) {
          addRevealedName(nm);
          if (revealedRawNames.length >= 3) break;
        }
      } else {
        const maxIdx = Math.max(0, Math.min(frames.length - 1, frameArrayIdx));
        for (let k = 0; k <= maxIdx; k++) {
          const fk = frames[k];
          if (!fk) continue;
          if (Array.isArray(fk.revealedOppSpecies) && fk.revealedOppSpecies.length > 0) {
            for (const nm of fk.revealedOppSpecies) {
              addRevealedName(nm);
            }
          }
          addRevealedName(fk.oppActiveSpecies || fk.activeOppSpecies);
          if (revealedRawNames.length >= 3) break;
        }
      }

      return revealedRawNames.slice(0, 3).map((revName, idx) => {
        const revBase = cleanBaseSpeciesKey(revName);
        const matchedSpec = allSpecs.find(s =>
          cleanBaseSpeciesKey(s.name) === revBase ||
          s.name.toLowerCase().includes(revBase) ||
          revBase.includes(cleanBaseSpeciesKey(s.name))
        );
        if (matchedSpec) {
          const isShad = manualOppShadowOverride !== null && idx === 0
            ? manualOppShadowOverride
            : (matchedSpec.isShadow || /shadow/i.test(revName));
          return {
            ...matchedSpec,
            slotIndex: idx,
            isShadow: isShad,
            code: abbrPoke3(matchedSpec.name, isShad)
          };
        }
        return buildSingleOppSpec(
          { species: revName, rawNameHasShadow: /shadow/i.test(revName) },
          idx,
          lg
        );
      });
    }

    function getPlayerSlotEverOnFieldAtFrame(frameArrayIdx, currentUIdx) {
      const targetFrame = frames[frameArrayIdx];
      if (targetFrame && Array.isArray(targetFrame.userSlotEverOnField) && targetFrame.userSlotEverOnField.length >= 3) {
        return [0, 1, 2].map(i => Boolean(targetFrame.userSlotEverOnField[i]) || i === currentUIdx);
      }
      const ever = [false, false, false];
      ever[currentUIdx] = true;
      const maxIdx = Math.max(0, Math.min(frames.length - 1, frameArrayIdx));
      for (let k = 0; k <= maxIdx; k++) {
        const fk = frames[k];
        if (!fk) continue;
        const uAtK = Math.max(0, Math.min(2, Number(fk.userActiveIndex ?? fk.activeUserIdx ?? 0)));
        ever[uAtK] = true;
        for (let i = 0; i < 3; i++) {
          if (Array.isArray(fk.userSlotEverOnField) && fk.userSlotEverOnField[i]) ever[i] = true;
          if (Array.isArray(fk.userSlotEnergy) && Number(fk.userSlotEnergy[i] || 0) > 0) ever[i] = true;
          if (Array.isArray(fk.userSlotHpPct) && Number(fk.userSlotHpPct[i] ?? 100) >= 0 && Number(fk.userSlotHpPct[i] ?? 100) < 100) ever[i] = true;
        }
      }
      return ever;
    }

    function getMorpekoHangryAtFrame(f, uSpecs, oSpecs) {
      const pH = [false, false, false];
      const oH = [false, false, false];
      const hasExplicitUser = f && Array.isArray(f.userSlotMorpekoHangry) && f.userSlotMorpekoHangry.length >= 3;
      const hasExplicitOpp = f && Array.isArray(f.oppSlotMorpekoHangry) && f.oppSlotMorpekoHangry.length >= 3;
      if (hasExplicitUser) {
        for (let i = 0; i < 3; i++) pH[i] = Boolean(f.userSlotMorpekoHangry[i]);
      }
      if (hasExplicitOpp) {
        for (let i = 0; i < 3; i++) oH[i] = Boolean(f.oppSlotMorpekoHangry[i]);
      }
      if (hasExplicitUser && hasExplicitOpp) return { pH, oH };

      const rawEvs = (summaryHeader && Array.isArray(summaryHeader.timelineEvents)) ? summaryHeader.timelineEvents : [];
      if (!rawEvs.length) return { pH, oH };
      const curSec = (f && typeof f.relTimeMs === 'number')
        ? (f.relTimeMs / 1000)
        : ((Number(video && video.currentTime) || 0) * (mp4TimeCompressionRatio || 1));
      let uA = 0, oA = 0;
      const findSlot = (list, sp) => {
        const k = cleanBaseSpeciesKey(sp || '');
        if (!k) return -1;
        return list.findIndex(s => cleanBaseSpeciesKey(s && s.name) === k);
      };
      const evSorted = rawEvs
        .map(ev => ({ ev, t: Number(ev && ev.t) || 0 }))
        .filter(x => x.t <= curSec + 0.05)
        .sort((a, b) => a.t - b.t);
      for (const item of evSorted) {
        const ev = item.ev || {};
        const typ = String(ev.type || '').toUpperCase();
        const act = String(ev.actor || '').toLowerCase() === 'opp' ? 'opp' : 'user';
        if (typ === 'SWAP' || typ === 'FAINT') {
          if (act === 'user') {
            const prevIdx = findSlot(uSpecs, ev.pokemonOut || ev.pokemonFainted);
            if (!hasExplicitUser) pH[prevIdx >= 0 ? prevIdx : uA] = false;
            const nx = findSlot(uSpecs, ev.pokemonIn);
            if (nx >= 0) {
              uA = nx;
              if (!hasExplicitUser) pH[uA] = false;
            }
          } else {
            const prevIdx = findSlot(oSpecs, ev.pokemonOut || ev.pokemonFainted);
            if (!hasExplicitOpp) oH[prevIdx >= 0 ? prevIdx : oA] = false;
            const nx = findSlot(oSpecs, ev.pokemonIn);
            if (nx >= 0) {
              oA = nx;
              if (!hasExplicitOpp) oH[oA] = false;
            }
          }
        } else if (typ === 'CHARGED_ATTACK') {
          if (act === 'user') {
            const ui = findSlot(uSpecs, ev.activePokemon);
            if (ui >= 0) uA = ui;
            if (!hasExplicitUser && isMorpekoSpecies(ev.activePokemon || (uSpecs[uA] && uSpecs[uA].name))) {
              pH[uA] = !pH[uA];
            }
          } else {
            const oi = findSlot(oSpecs, ev.activePokemon);
            if (oi >= 0) oA = oi;
            if (!hasExplicitOpp && isMorpekoSpecies(ev.activePokemon || (oSpecs[oA] && oSpecs[oA].name))) {
              oH[oA] = !oH[oA];
            }
          }
        }
      }
      return { pH, oH };
    }

    function buildReplayOverlayPayload(f) {
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const uSpecs = getResolvedUserSpecs();
      const frameArrayIdx = Math.max(0, frames.indexOf(f));
      const oSpecs = getRevealedOppSpecsAtFrame(frameArrayIdx);

      const uIdx = manualUserSlotOverride !== null
        ? manualUserSlotOverride
        : Math.max(0, Math.min(2, Number(f.userActiveIndex ?? 0)));
      const pEverOnField = getPlayerSlotEverOnFieldAtFrame(frameArrayIdx, uIdx);
      let oIdx = manualOppSlotOverride !== null
        ? Math.max(0, Math.min(Math.max(0, oSpecs.length - 1), manualOppSlotOverride))
        : Math.max(0, Math.min(Math.max(0, oSpecs.length - 1), Number(f.oppActiveIndex ?? 0)));
      if (f.oppActiveSpecies && manualOppSlotOverride === null && oSpecs.length > 0) {
        const fOppBase = cleanBaseSpeciesKey(f.oppActiveSpecies);
        const matchIdx = oSpecs.findIndex(o =>
          cleanBaseSpeciesKey(o.name) === fOppBase ||
          o.name.toLowerCase().includes(fOppBase) ||
          fOppBase.includes(cleanBaseSpeciesKey(o.name))
        );
        if (matchIdx >= 0) oIdx = matchIdx;
      }

      const actUser = uSpecs[uIdx] || uSpecs[0];
      const pSlotHp = [0, 1, 2].map(i => {
        const raw = (f.userSlotHpPct && f.userSlotHpPct[i] !== undefined) ? f.userSlotHpPct[i] : (i === uIdx ? f.userHpPct : 100);
        return raw >= 0 ? raw : 100;
      });
      const oSlotHp = [0, 1, 2].map(i => {
        const raw = (f.oppSlotHpPct && f.oppSlotHpPct[i] !== undefined) ? f.oppSlotHpPct[i] : (i === oIdx ? f.oppHpPct : 100);
        return raw >= 0 ? raw : 100;
      });
      const pSlotE = [0, 1, 2].map(i => (f.userSlotEnergy && f.userSlotEnergy[i] !== undefined) ? f.userSlotEnergy[i] : (i === uIdx ? (f.userEnergy || 0) : 0));
      const oSlotE = [0, 1, 2].map(i => (f.oppSlotEnergy && f.oppSlotEnergy[i] !== undefined) ? f.oppSlotEnergy[i] : (i === oIdx ? (f.oppEnergy || 0) : 0));
      const pFainted = pSlotHp.map((hp, i) => hp <= 0 && i !== uIdx);
      const oFainted = oSlotHp.map((hp, i) => i < oSpecs.length && hp <= 0 && i !== oIdx);
      const uShields = manualUserShieldsOverride !== null ? manualUserShieldsOverride : (f.userShields ?? 2);
      const oShields = manualOppShieldsOverride !== null ? manualOppShieldsOverride : (f.oppShields ?? 2);
      const pAtkStg = f.userSlotAtkStage || [0, 0, 0];
      const pDefStg = f.userSlotDefStage || [0, 0, 0];
      const oAtkStg = f.oppSlotAtkStage || [0, 0, 0];
      const oDefStg = f.oppSlotDefStage || [0, 0, 0];
      const hangryAtFrame = getMorpekoHangryAtFrame(f, uSpecs, oSpecs);
      const pMorpekoHangry = hangryAtFrame.pH;
      const oMorpekoHangry = hangryAtFrame.oH;
      const activeUserMorpekoHangry = Boolean(pMorpekoHangry[uIdx]);
      const activeOppMorpekoHangry = Boolean(oMorpekoHangry[oIdx]);

      // If no opponent has been revealed yet at this frame, emit Waiting state matching live gameplay
      if (oSpecs.length === 0) {
        return {
          activeOpponent: 'Waiting...',
          activeOpponentFastMove: 'Scanning Header...',
          activeOpponentTurns: 0,
          oppFastTelemetry: '200ms HP + 750ms OCR',
          userFastTelemetry: '',
          isOpponentShadow: false,
          currentFormLabel: 'Base',
          availableForms: [],
          userActivePokemon: actUser.name,
          activeUserSlotIndex: uIdx,
          activeOpponentSlotIndex: 0,
          leadMatchup: (summaryHeader && summaryHeader.leadMatchup) || 'NEUTRAL',
          isBattleActive: true,
          isReplayMode: true,
          overlayTransparencyPct: 12,
          appThemeId: activeWatchThemeId,
          showOverlayWatermark: watchShowWatermark,
          aiAdviceHudPosition: aiAdvicePos,
          isOverlayMinimized: false,
          scanHzMode: 10,
          lastScanDurationMs: 12,
          lastBattleAvgScanMs: 12,
          lastHpScanDurationMs: 2,
          lastBattleAvgHpScanMs: 2,
          enableHpTracking: true,
          enableEnergyTracking: true,
          hudDamageDisplayMode: watchDmgMode,
          hideDamagePercents: watchDmgMode === 'counts_only',
          shieldCardDamageMode: watchShieldDmgMode,
          enableDynamicKoHighlight: watchDynamicKo,
          leakGraphPlacement: getWatchLeakPlacement(),
          leakGraphLeadOnly: isWatchLeakLeadOnly(),
          isProOrVip: IS_VIEWER_PRO_OR_VIP,
          energyCursorLive: false,
          energyCursorReplay: Boolean(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor),
          replayElapsedMs: Math.max(0, Math.round(((Number(video.currentTime) || 0) * mp4TimeCompressionRatio) * 1000)),
          isLeadMatchup: true,
          oppFastMoveStatus: 'unconfirmed',
          confirmedOppChargedMoves: [],
          myMove1Summary: '—',
          myMove2Summary: '—',
          throwAlignmentText: 'Waiting for Opponent spawn',
          throwHorizonText: '—',
          playerSwapRemainingSec: Math.max(0, Number(f.playerSwapRemainingSec ?? Math.ceil((f.userSwitchClockMs || 0) / 1000))),
          playerSwapEndTimeMs: 0,
          oppSwapRemainingSec: Math.max(0, Number(f.oppSwapRemainingSec ?? Math.ceil((f.oppSwitchClockMs || 0) / 1000))),
          oppSwapEndTimeMs: 0,
          playerPokeballs: f.userBalls ?? 3,
          oppPokeballs: f.oppBalls ?? 3,
          playerShields: uShields,
          oppShields: oShields,
          player_shields_remaining: uShields,
          opponent_shields_remaining: oShields,
          playerFaintedSlots: pFainted,
          oppFaintedSlots: oFainted,
          playerSlotHpPct: pSlotHp,
          oppSlotHpPct: oSlotHp,
          playerSlotEnergy: pSlotE,
          oppSlotEnergy: oSlotE,
          playerSlotEverOnField: pEverOnField,
          activeUserHpPct: pSlotHp[uIdx],
          activeOppHpPct: 100,
          activeUserEnergy: pSlotE[uIdx] || 0,
          activeOppEnergy: 0,
          activeUserMorpekoHangry,
          activeOppMorpekoHangry: false,
          playerSlotMorpekoHangry: pMorpekoHangry,
          oppSlotMorpekoHangry: oMorpekoHangry,
          teamArchetype: 'ABC',
          activeLeague: lg,
          showTacticalRec: true,
          showTacticalRecommendations: true,
          tacticalRec: {
            phase: 'WAITING',
            archetype: 'ABC',
            action: '⏱️ Safe farm: Awaiting opponent lead...',
            actionLabel: '⏱️ Safe farm: Awaiting opponent lead...',
            shieldPlan: '',
            goal: '🔮 Back: Scanning opponent lead...',
            goalText: '🔮 Back: Scanning opponent lead...',
            line1Text: '⏱️ Safe farm: Awaiting opponent lead...',
            line2Text: '🔮 Back: Scanning opponent lead...',
            backlineText: '🔮 Back: Scanning opponent lead...',
            timingAlertLevel: 'NORMAL',
            tone: 'neutral',
            urgencyColor: 'sky',
            recommendedSwapSlotIndex: -1
          },
          tacticalRecommendation: {
            phase: 'WAITING',
            archetype: 'ABC',
            action: '⏱️ Safe farm: Awaiting opponent lead...',
            actionLabel: '⏱️ Safe farm: Awaiting opponent lead...',
            shieldPlan: '',
            goal: '🔮 Back: Scanning opponent lead...',
            goalText: '🔮 Back: Scanning opponent lead...',
            line1Text: '⏱️ Safe farm: Awaiting opponent lead...',
            line2Text: '🔮 Back: Scanning opponent lead...',
            backlineText: '🔮 Back: Scanning opponent lead...',
            timingAlertLevel: 'NORMAL',
            tone: 'neutral',
            urgencyColor: 'sky',
            recommendedSwapSlotIndex: -1
          },
          team: uSpecs.map((u, idx) => {
            const isFnt = Boolean(pFainted[idx]);
            const hasEnt = Boolean(pEverOnField[idx] || idx === uIdx || (pSlotE[idx] || 0) > 0 || isFnt);
            const eLbl = isFnt ? '0E' : (hasEnt ? ((pSlotE[idx] || 0) + 'E') : '-E');
            return {
              initial: u.name.charAt(0).toUpperCase(),
              code: u.code,
              name: u.name,
              hpPct: pSlotHp[idx],
              energy: pSlotE[idx],
              hasEnteredField: hasEnt,
              bankedEnergyLabel: eLbl,
              morpekoHangry: Boolean(pMorpekoHangry[idx])
            };
          }),
          scannedOpponents: [],
          oppMoveTimingRows: [],
          myMoveTimingRows: []
        };
      }

      const actOpp = oSpecs[oIdx] || oSpecs[0];

      const winsCmp = actUser.meta.effAtk >= actOpp.meta.effAtk;
      const uHpNow = Math.max(1, Math.min(100, Number(pSlotHp[uIdx] ?? 100)));

      // v6.50: Resolve progressive confirmed charged moves per opponent slot at current frame f
      function getSlotConfirmedMovesAtFrame(slotSpec, sIdx) {
        if (Array.isArray(f.oppSlotConfirmedChargedMoves) && f.oppSlotConfirmedChargedMoves.length > 0) {
          const arr = f.oppSlotConfirmedChargedMoves[sIdx];
          return Array.isArray(arr) ? arr.map(m => String(m).replace(/\*/g, '').trim()).filter(Boolean) : [];
        }
        // Fallback for pre-v6.50 traces: scan frames[0..frameArrayIdx] for used-move announcements by this opponent species
        const summaryConfirmed = Array.isArray(slotSpec.confirmedMoves) ? slotSpec.confirmedMoves : [];
        if (summaryConfirmed.length === 0) return [];
        const baseSp = String(slotSpec.meta.baseSpecies || slotSpec.name || '').replace(/^Shadow\s+/i, '').split('(')[0].trim().toLowerCase();
        const foundSoFar = [];
        for (let k = 0; k <= frameArrayIdx; k++) {
          const fk = frames[k];
          if (!fk) continue;
          const bTxt = String((fk.moveBannerText || '') + ' ' + (fk.ocrMidBannerText || '')).toLowerCase();
          if (!bTxt.includes('used')) continue;
          const activeAtK = Number(fk.oppActiveIndex ?? 0) === sIdx || (baseSp && bTxt.includes(baseSp));
          if (!activeAtK) continue;
          for (const cm of summaryConfirmed) {
            const cLower = cm.toLowerCase();
            if (bTxt.includes(cLower) && !foundSoFar.some(x => x.toLowerCase() === cLower)) {
              foundSoFar.push(cm);
            }
          }
        }
        return foundSoFar;
      }

      // v6.50: Smart 3-Move Selection (2 PvPoke Recommended + Highest Risk of Next 3, locking to 2 once 2 moves confirmed)
      function selectOppThreeMovesForSlot(slotSpec, sIdx) {
        const confirmedAtFrame = getSlotConfirmedMovesAtFrame(slotSpec, sIdx);
        const rawCandidates = [
          slotSpec.meta.c1,
          slotSpec.meta.c2,
          ...(Array.isArray(slotSpec.candidateChargedMoves) ? slotSpec.candidateChargedMoves : []),
          ...(Array.isArray(slotSpec.meta.pool) ? slotSpec.meta.pool : []),
          slotSpec.meta.c3,
          slotSpec.c1,
          slotSpec.c2,
          slotSpec.c3,
          ...confirmedAtFrame,
          ...(Array.isArray(slotSpec.confirmedMoves) ? slotSpec.confirmedMoves : [])
        ];
        const orderedCandidates = [];
        for (const rawM of rawCandidates) {
          const trimmed = String(rawM || '').replace(/\*/g, '').trim();
          if (trimmed && !orderedCandidates.some(p => p.toLowerCase() === trimmed.toLowerCase())) {
            orderedCandidates.push(trimmed);
          }
        }

        if (confirmedAtFrame.length >= 2) {
          const locked = confirmedAtFrame.slice(0, 2);
          return {
            displayedMoves: locked,
            allPossibleMoves: locked,
            highRiskThirdMove: null,
            isTwoMovesLocked: true,
            confirmedAtFrame
          };
        }

        const rec2 = [slotSpec.meta.c1 || slotSpec.c1, slotSpec.meta.c2 || slotSpec.c2]
          .map(m => String(m || '').trim())
          .filter((v, i, a) => v && a.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);

        const confirmedOutsideTop2 = confirmedAtFrame.find(cm => !rec2.some(r => r.toLowerCase() === cm.toLowerCase()));
        let chosenThird = null;
        let isRiskBadgeThird = false;

        if (confirmedOutsideTop2) {
          chosenThird = confirmedOutsideTop2;
          isRiskBadgeThird = false;
        } else {
          const nextThree = orderedCandidates
            .filter(cand => !rec2.some(r => r.toLowerCase() === cand.toLowerCase()))
            .slice(0, 3);
          let bestScore = -1;
          for (const candMove of nextThree) {
            const { pct: dmgPct, mStats } = calcChargedDmgPct(
              slotSpec.meta, actUser.meta, candMove, slotSpec.isShadow, actUser.isShadow, oAtkStg[sIdx] || 0, pDefStg[uIdx] || 0, 4, Boolean(oMorpekoHangry[sIdx])
            );
            const cost = Math.max(35, Math.min(100, mStats.energy || 50));
            const canKoNow = dmgPct >= uHpNow;
            const dpeScore = (dmgPct * 50) / cost;
            const score = (canKoNow ? 10000 + (100 - cost) * 10 : 0) + dmgPct + dpeScore * 0.65;
            if (score > bestScore) {
              bestScore = score;
              chosenThird = candMove;
            }
          }
          isRiskBadgeThird = Boolean(chosenThird);
        }

        const displayed = [...rec2, ...(chosenThird ? [chosenThird] : [])]
          .filter((v, i, a) => v && a.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);

        return {
          displayedMoves: displayed,
          allPossibleMoves: orderedCandidates.length > 0 ? orderedCandidates : displayed,
          highRiskThirdMove: isRiskBadgeThird ? chosenThird : null,
          isTwoMovesLocked: false,
          confirmedAtFrame
        };
      }

      const slotMoveSelections = oSpecs.map((o, idx) => selectOppThreeMovesForSlot(o, idx));
      const activeOppSelection = slotMoveSelections[oIdx] || selectOppThreeMovesForSlot(actOpp, oIdx);

      // Hold pre-throw energy on the GUI until "<Pokemon> used <Move>!" banner OCR or post-impact resolution (never deduct provisionally early)
      const combinedBannerStr = String((f.ocrMidBannerText || f.moveBannerText || '') + ' ' + (f.ocrBottomMovesText || '')).toLowerCase();
      let chargeStartIdx = frameArrayIdx;
      while (chargeStartIdx > 0 && (
        String(frames[chargeStartIdx - 1].pendingChargeActor || '').toLowerCase() === 'opp' ||
        Boolean(frames[chargeStartIdx - 1].isTopCountdownActive)
      )) {
        chargeStartIdx--;
      }
      const isOppChargeWin = String(f.pendingChargeActor || '').toLowerCase() === 'opp' ||
        Boolean(f.isTopCountdownActive) ||
        /attack incoming|protect shield|shields remaining/i.test(combinedBannerStr) ||
        String(f.recommendedPhase || '').toUpperCase() === 'SHIELD_CALL';
      let usedBannerTxtInCharge = '';
      if (isOppChargeWin) {
        for (let k = chargeStartIdx; k <= frameArrayIdx; k++) {
          const bTxt = String((frames[k] && (frames[k].ocrMidBannerText || frames[k].moveBannerText)) || '');
          if (/\bused\b/i.test(bTxt)) {
            usedBannerTxtInCharge = bTxt;
            break;
          }
        }
      }
      const hasUsedBannerSoFar = Boolean(usedBannerTxtInCharge);
      const elapsedInChargeMs = frames[chargeStartIdx] ? Math.max(0, (f.relTimeMs || 0) - (frames[chargeStartIdx].relTimeMs || 0)) : 0;
      const isOppCountdownPhase = Boolean(isOppChargeWin && !hasUsedBannerSoFar && (Boolean(f.isTopCountdownActive) || elapsedInChargeMs < 4800));
      const isShieldDecisionVisible = Boolean(showShieldHud && isOppCountdownPhase);

      const rawCandNames = activeOppSelection.allPossibleMoves.length > 0
        ? activeOppSelection.allPossibleMoves
        : activeOppSelection.displayedMoves;
      const seenMoveLower = new Set();
      const candMoveNames = rawCandNames.filter(m => {
        const kl = String(m).toLowerCase();
        if (seenMoveLower.has(kl)) return false;
        seenMoveLower.add(kl);
        return true;
      });
      const oppCandCostMap = {};
      let minCandCost = 50;
      for (const mn of candMoveNames) {
        const st = lookupChargedStats(mn, actOpp.meta.types[0]);
        const c = Math.max(35, Math.min(100, st.energy || 50));
        oppCandCostMap[mn] = c;
        if (c < minCandCost) minCandCost = c;
      }
      if (candMoveNames.length === 0) minCandCost = 35;

      const startOppF = frames[chargeStartIdx] || f;
      const startWinOppE = (Array.isArray(startOppF.oppSlotEnergy) && startOppF.oppSlotEnergy[oIdx] !== undefined)
        ? Number(startOppF.oppSlotEnergy[oIdx])
        : Number(startOppF.oppEnergy ?? oSlotE[oIdx] ?? 0);
      let prevBeforeOppE = -1;
      if (chargeStartIdx > 0 && frames[chargeStartIdx - 1]) {
        const pf = frames[chargeStartIdx - 1];
        prevBeforeOppE = (Array.isArray(pf.oppSlotEnergy) && pf.oppSlotEnergy[oIdx] !== undefined)
          ? Number(pf.oppSlotEnergy[oIdx])
          : Number(pf.oppEnergy ?? -1);
      }
      const rawPreThrowOppE = isOppChargeWin
        ? ((startWinOppE >= minCandCost && (prevBeforeOppE <= 0 || startWinOppE >= prevBeforeOppE))
            ? Math.max(minCandCost, Math.min(100, startWinOppE))
            : Math.max(minCandCost, Math.min(100, Math.max(prevBeforeOppE, startWinOppE + minCandCost))))
        : Math.max(minCandCost, Math.min(100, Number(oSlotE[oIdx] ?? 0)));
      const hpOppEAtStart = Number(startOppF.oppEnergyHp ?? f.oppEnergyHp ?? rawPreThrowOppE);
      const hpOppConfAtStart = Number(startOppF.oppConfHp ?? f.oppConfHp ?? 75);
      const maxPromoOppE = Math.min(100, rawPreThrowOppE + Math.max(1, actOpp.fastEnergy || 0));
      const promotedByHpReplay = isOppChargeWin && hpOppConfAtStart >= 55 && hpOppEAtStart > rawPreThrowOppE && hpOppEAtStart <= maxPromoOppE;
      const reconstructedPreThrowOppE = promotedByHpReplay ? Math.min(maxPromoOppE, hpOppEAtStart) : rawPreThrowOppE;
      const oppHpPromoTagReplay = String(f.oppHpPromoTag || startOppF.oppHpPromoTag || (promotedByHpReplay ? '[+1F HP]' : '')).trim();

      if (isOppChargeWin) {
        if (usedBannerTxtInCharge) {
          // Validated by "<Opponent> used <Move>!" OCR: Deduct exact move cost immediately!
          const mMatch = usedBannerTxtInCharge.match(/\bused\s+([^!.]+)/i);
          const rawMoveStr = mMatch ? mMatch[1].trim() : '';
          let ocrMoveCost = minCandCost;
          if (rawMoveStr) {
            const matchedCand = candMoveNames.find(mn =>
              mn.toLowerCase() === rawMoveStr.toLowerCase() || rawMoveStr.toLowerCase().includes(mn.toLowerCase())
            );
            if (matchedCand && oppCandCostMap[matchedCand]) {
              ocrMoveCost = oppCandCostMap[matchedCand];
            } else {
              const st = lookupChargedStats(rawMoveStr, actOpp.meta.types[0]);
              ocrMoveCost = Math.max(35, Math.min(100, st.energy || minCandCost));
            }
          }
          const effPre = Math.max(reconstructedPreThrowOppE, ocrMoveCost);
          oSlotE[oIdx] = Math.max(0, Math.min(100, effPre - ocrMoveCost));
        } else {
          // Hold pre-throw energy on the GUI until "<Opponent> used <Move>!" OCR or impact resolution
          oSlotE[oIdx] = reconstructedPreThrowOppE;
        }
      }

      let userChargeStartIdx = frameArrayIdx;
      while (userChargeStartIdx > 0 &&
        String(frames[userChargeStartIdx - 1].pendingChargeActor || '').toLowerCase() === 'user'
      ) {
        userChargeStartIdx--;
      }
      const isUserChargeWin = String(f.pendingChargeActor || '').toLowerCase() === 'user';
      let userUsedBannerTxtInCharge = '';
      if (isUserChargeWin) {
        for (let k = userChargeStartIdx; k <= frameArrayIdx; k++) {
          const bTxt = String((frames[k] && (frames[k].ocrMidBannerText || frames[k].moveBannerText)) || '');
          if (/\bused\b/i.test(bTxt)) {
            userUsedBannerTxtInCharge = bTxt;
            break;
          }
        }
      }
      const elapsedInUserChargeMs = frames[userChargeStartIdx] ? Math.max(0, (f.relTimeMs || 0) - (frames[userChargeStartIdx].relTimeMs || 0)) : 0;
      const hasUserMinigameNow = /get ready|nice|great|excellent/i.test(combinedBannerStr);
      const isUserMinigamePhase = Boolean(isUserChargeWin && !userUsedBannerTxtInCharge && (hasUserMinigameNow || elapsedInUserChargeMs < 4000));
      if (isUserChargeWin) {
        const uC1Cost = Math.max(35, Math.min(100, lookupChargedStats(actUser.c1, actUser.meta.types[0]).energy || 45));
        const hasU2 = Boolean(actUser.c2 && actUser.c2.toLowerCase() !== String(actUser.c1 || '').toLowerCase());
        const uC2Cost = hasU2 ? Math.max(35, Math.min(100, lookupChargedStats(actUser.c2, actUser.meta.types[0]).energy || 50)) : uC1Cost;
        const cheapestUserCost = Math.min(uC1Cost, uC2Cost);
        const prevUserF = userChargeStartIdx > 0 ? frames[userChargeStartIdx - 1] : f;
        const prevLeftFill = Number(prevUserF?.leftCircleFillPct ?? -1);
        const prevRightFill = Number(prevUserF?.rightCircleFillPct ?? -1);
        const provisionalUserCost = (hasU2 && prevRightFill >= 95 && prevLeftFill >= 0 && prevLeftFill < 92)
          ? uC2Cost
          : ((prevLeftFill >= 95 && (!hasU2 || (prevRightFill >= 0 && prevRightFill < 92))) ? uC1Cost : cheapestUserCost);
        const startUserF = frames[userChargeStartIdx] || f;
        const startWinUserE = (Array.isArray(startUserF.userSlotEnergy) && startUserF.userSlotEnergy[uIdx] !== undefined)
          ? Number(startUserF.userSlotEnergy[uIdx])
          : Number(startUserF.userEnergy ?? pSlotE[uIdx] ?? 0);
        let prevBeforeUserE = -1;
        if (userChargeStartIdx > 0 && frames[userChargeStartIdx - 1]) {
          const pf = frames[userChargeStartIdx - 1];
          prevBeforeUserE = (Array.isArray(pf.userSlotEnergy) && pf.userSlotEnergy[uIdx] !== undefined)
            ? Number(pf.userSlotEnergy[uIdx])
            : Number(pf.userEnergy ?? -1);
        }
        const reconstructedPreThrowUserE = (startWinUserE >= cheapestUserCost && (prevBeforeUserE <= 0 || startWinUserE >= prevBeforeUserE))
          ? Math.max(cheapestUserCost, Math.min(100, startWinUserE))
          : Math.max(cheapestUserCost, Math.min(100, Math.max(prevBeforeUserE, startWinUserE + provisionalUserCost)));
        if (userUsedBannerTxtInCharge) {
          const mMatch = userUsedBannerTxtInCharge.match(/\bused\s+([^!.]+)/i);
          const rawMoveStr = mMatch ? mMatch[1].trim() : '';
          let ocrUserCost = provisionalUserCost;
          if (rawMoveStr) {
            if (hasU2 && (rawMoveStr.toLowerCase() === actUser.c2.toLowerCase() || rawMoveStr.toLowerCase().includes(actUser.c2.toLowerCase()))) {
              ocrUserCost = uC2Cost;
            } else if (actUser.c1 && (rawMoveStr.toLowerCase() === actUser.c1.toLowerCase() || rawMoveStr.toLowerCase().includes(actUser.c1.toLowerCase()))) {
              ocrUserCost = uC1Cost;
            } else {
              ocrUserCost = Math.max(35, Math.min(100, lookupChargedStats(rawMoveStr, actUser.meta.types[0]).energy || provisionalUserCost));
            }
          }
          const effPreU = Math.max(reconstructedPreThrowUserE, ocrUserCost);
          pSlotE[uIdx] = Math.max(0, Math.min(100, effPreU - ocrUserCost));
        } else {
          // Hold pre-throw energy on the GUI until "<Player> used <Move>!" OCR or impact resolution
          pSlotE[uIdx] = reconstructedPreThrowUserE;
        }
      }

      // Build scannedOpponents array for 3v3 Matrix
      const scannedOpponents = oSpecs.map((o, idx) => {
        const sel = slotMoveSelections[idx] || selectOppThreeMovesForSlot(o, idx);
        const disp = sel.displayedMoves;
        const m1Name = disp[0] || o.c1;
        const m2Name = disp[1] || o.c2;
        const m3Name = disp[2] || '';
        const thisOppHangry = Boolean(oMorpekoHangry[idx]);
        const d1 = m1Name ? calcChargedDmgPct(o.meta, actUser.meta, m1Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0, 4, thisOppHangry).pct : 0;
        const d2 = m2Name ? calcChargedDmgPct(o.meta, actUser.meta, m2Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0, 4, thisOppHangry).pct : 0;
        const d3 = m3Name ? calcChargedDmgPct(o.meta, actUser.meta, m3Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0, 4, thisOppHangry).pct : 0;
        const allSlotMoves = sel.allPossibleMoves.length > 0 ? sel.allPossibleMoves : disp;
        const cheapestE = allSlotMoves.reduce((minE, mn) => {
          const st = lookupChargedStats(mn, o.meta.types[0]);
          return Math.min(minE, Math.max(35, Math.min(100, st.energy || 50)));
        }, 50);
        const curHp = oSlotHp[idx];
        const curE = oSlotE[idx];
        const isReady = curHp > 0 && curE >= cheapestE;
        return {
          name: o.name,
          code: o.code,
          slotOrder: idx + 1,
          isActive: idx === oIdx,
          isShadow: o.isShadow,
          hpPct: curHp,
          energy: curE,
          cheapestMoveEnergy: cheapestE,
          isMoveReady: isReady,
          energyLabel: isReady ? (curE + 'E READY') : (curE + 'E'),
          turns: o.fastTurns,
          fastMove: o.fastMove,
          oppFastMoveStatus: o.fastStatus,
          confirmedChargedMoves: sel.confirmedAtFrame,
          candidateChargedMoves: sel.allPossibleMoves,
          c1: m1Name ? (abbrMove5(m1Name) + ' (' + d1 + '%)') : '',
          c2: m2Name ? (abbrMove5(m2Name) + ' (' + d2 + '%)') : '',
          c3: m3Name ? (abbrMove5(m3Name) + ' (' + d3 + '%)') : '',
          c4: '',
          atkStage: oAtkStg[idx] || 0,
          defStage: oDefStg[idx] || 0,
          disguiseBusted: Boolean(idx === oIdx && f.oppDisguiseBusted),
          morpekoHangry: thisOppHangry,
          matrix: {
            p1: calc3DotMatrixString(uSpecs[0], o).str,
            p2: calc3DotMatrixString(uSpecs[1], o).str,
            p3: calc3DotMatrixString(uSpecs[2], o).str
          }
        };
      });

      // Compute shared horizon turns
      const oppMoveNames = activeOppSelection.displayedMoves;
      const myMoveNames = [actUser.c1, actUser.c2, actUser.c3].filter((v, i, a) => v && a.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);

      let maxHorizonTurns = 14;
      const oppReadyTurnsSet = new Set();
      for (const mName of oppMoveNames) {
        const mStats = lookupChargedStats(mName, actOpp.meta.types[0]);
        const f1 = Math.max(1, Math.ceil(mStats.energy / actOpp.fastEnergy));
        const t1 = (f1 + 1) * actOpp.fastTurns;
        if (t1 > maxHorizonTurns) maxHorizonTurns = t1;
        let leftE = 0, cumF = 0;
        for (let c = 1; c <= 3; c++) {
          const needE = Math.max(1, mStats.energy - leftE);
          const fCnt = Math.max(1, Math.ceil(needE / actOpp.fastEnergy));
          leftE = leftE + fCnt * actOpp.fastEnergy - mStats.energy;
          cumF += fCnt;
          oppReadyTurnsSet.add(cumF * actOpp.fastTurns);
        }
      }
      for (const mName of myMoveNames) {
        const mStats = lookupChargedStats(mName, actUser.meta.types[0]);
        const f1 = Math.max(1, Math.ceil(mStats.energy / actUser.fastEnergy));
        const t1 = (f1 + 1) * actUser.fastTurns;
        if (t1 > maxHorizonTurns) maxHorizonTurns = t1;
      }

      const normCountMode = normalizeWatchCountMode(watchCountMode) || 'my_fasts';
      const isTurnsMode = normCountMode === 'turns';

      // Build oppMoveTimingRows
      const oppMoveTimingRows = oppMoveNames.map(mName => {
        const { pct: activeDmgPct, eff: activeEff, mStats, effectiveType } = calcChargedDmgPct(
          actOpp.meta, actUser.meta, mName, actOpp.isShadow, actUser.isShadow, oAtkStg[oIdx] || 0, pDefStg[uIdx] || 0, 4, activeOppMorpekoHangry
        );
        const isOppAuw = isMorpekoSpecies(actOpp.name) && isAuraWheelMove(mName);
        const mEnergy = mStats.energy;
        const oppFasts = Math.max(1, Math.ceil(mEnergy / actOpp.fastEnergy));
        const oppReadyTurn = oppFasts * actOpp.fastTurns;
        const myTapAtReady = Math.max(1, Math.ceil(oppReadyTurn / actUser.fastTurns));
        const displayReadyCount = normCountMode === 'opp_fasts'
          ? oppFasts
          : (isTurnsMode ? oppReadyTurn : myTapAtReady);
        const displayReadyUnit = isTurnsMode ? 't' : 'f';

        const cycles = [];
        let leftE = 0, cumOppFasts = 0, prevTurn = 0, prevTap = 0, visualCursorTurn = 0;
        for (let cIdx = 1; cIdx <= 3; cIdx++) {
          const needE = Math.max(1, mEnergy - leftE);
          const fInCycle = Math.max(1, Math.ceil(needE / actOpp.fastEnergy));
          leftE = leftE + fInCycle * actOpp.fastEnergy - mEnergy;
          cumOppFasts += fInCycle;
          const rTurn = cumOppFasts * actOpp.fastTurns;
          const vEndTurn = rTurn + actOpp.fastTurns;
          if (cIdx > 1 && vEndTurn > maxHorizonTurns) break;
          const vStartTurn = visualCursorTurn;
          const chargeTurns = Math.max(0, rTurn - vStartTurn);
          const throwTurns = actOpp.fastTurns;
          const visualSpan = Math.max(1, chargeTurns + throwTurns);
          const tSpan = Math.max(1, rTurn - prevTurn);
          const wPct = Math.max(1, Math.min(100, (visualSpan / maxHorizonTurns) * 100));

          let sTap, rTap, rangeLabel, readyLabel;
          if (isTurnsMode) {
            sTap = vStartTurn + 1;
            rTap = rTurn;
            rangeLabel = chargeTurns <= 0 ? '' : (sTap === rTurn ? (rTurn + 't') : (sTap + '–' + rTurn));
            readyLabel = rTurn + 't';
          } else {
            rTap = normCountMode === 'opp_fasts'
              ? cumOppFasts
              : Math.max(prevTap + 1, Math.ceil(rTurn / actUser.fastTurns));
            sTap = prevTap + 1;
            const rEnd = rTap - 1;
            rangeLabel = (chargeTurns <= 0 || rTap <= sTap) ? '' : (rEnd === sTap ? String(sTap) : (sTap + '–' + rEnd));
            readyLabel = '#' + rTap;
          }
          cycles.push({
            cycleIndex: cIdx,
            startTurn: prevTurn,
            readyTurn: rTurn,
            turnSpan: tSpan,
            visualStartTurn: vStartTurn,
            visualEndTurn: vEndTurn,
            chargeTurns,
            throwTurns,
            visualSpan,
            widthPct: wPct,
            startTap: sTap,
            readyTap: rTap,
            rangeLabel,
            readyLabel,
            hasZeroSneak: false,
            readyState: winsCmp ? 'cmp' : 'catch'
          });
          prevTurn = rTurn;
          prevTap = rTap;
          visualCursorTurn = vEndTurn;
        }

        const teamDamages = uSpecs.map((u, tIdx) => {
          const { pct: tDmg, eff: tEff } = calcChargedDmgPct(
            actOpp.meta, u.meta, mName, actOpp.isShadow, u.isShadow, oAtkStg[oIdx] || 0, pDefStg[tIdx] || 0, 4, activeOppMorpekoHangry
          );
          const tier = tDmg <= 35 ? 'resist' : (tDmg >= 65 || tEff >= 1.5 ? 'weak' : 'neutral');
          return {
            name: u.name,
            code: u.code,
            dmgPct: tDmg,
            eff: tEff,
            tier,
            isActive: tIdx === uIdx
          };
        });

        const isConfirmed = activeOppSelection.confirmedAtFrame.some(cm => cm.toLowerCase() === mName.toLowerCase());
        const isHighRiskThirdMove = !isConfirmed &&
          activeOppSelection.highRiskThirdMove &&
          activeOppSelection.highRiskThirdMove.toLowerCase() === mName.toLowerCase();
        const firstOppRange = cycles[0] && cycles[0].rangeLabel ? cycles[0].rangeLabel : '';
        return {
          name: mName,
          shortName: abbrMove5(mName),
          moveType: effectiveType,
          isAuraWheel: isOppAuw,
          auraWheelMode: isOppAuw ? (activeOppMorpekoHangry ? 'hangry' : 'full_belly') : null,
          energy: mEnergy,
          oppFasts,
          oppReadyTurn,
          myTapAtReady,
          displayReadyCount,
          displayReadyUnit,
          winsCmp,
          isConfirmedMove: isConfirmed,
          isHighRiskThirdMove: Boolean(isHighRiskThirdMove),
          activeName: actUser.name,
          activeDmgPct,
          activeEff,
          safeRangeLabel: firstOppRange || (isTurnsMode ? (oppReadyTurn <= 1 ? '1t' : ('1–' + oppReadyTurn)) : (displayReadyCount <= 1 ? '1' : ('1–' + (displayReadyCount - 1)))),
          maxHorizonTurns,
          cycles,
          teamDamages
        };
      });

      const oppFirstReadyTaps = new Set(oppMoveTimingRows.map(r => r.myTapAtReady));

      // Build myMoveTimingRows
      const myMoveTimingRows = myMoveNames.map(mName => {
        const { pct: dmgPct, eff, mStats, effectiveType } = calcChargedDmgPct(
          actUser.meta, actOpp.meta, mName, actUser.isShadow, actOpp.isShadow, pAtkStg[uIdx] || 0, oDefStg[oIdx] || 0, actUser.plusMoveLevel, activeUserMorpekoHangry
        );
        const isMyAuw = isMorpekoSpecies(actUser.name) && isAuraWheelMove(mName);
        const mEnergy = mStats.energy;
        const myTapsNeeded = Math.max(1, Math.ceil(mEnergy / actUser.fastEnergy));
        const myReadyTurn = myTapsNeeded * actUser.fastTurns;
        const myDisplayReadyCount = isTurnsMode ? myReadyTurn : myTapsNeeded;
        const myDisplayReadyUnit = isTurnsMode ? 't' : 'f';

        const cycles = [];
        let leftE = 0, cumMyFasts = 0, prevTurn = 0, prevTap = 0, visualCursorTurn = 0;
        for (let cIdx = 1; cIdx <= 3; cIdx++) {
          const needE = Math.max(1, mEnergy - leftE);
          const fInCycle = Math.max(1, Math.ceil(needE / actUser.fastEnergy));
          leftE = leftE + fInCycle * actUser.fastEnergy - mEnergy;
          cumMyFasts += fInCycle;
          const rTurn = cumMyFasts * actUser.fastTurns;
          const vEndTurn = rTurn + actUser.fastTurns;
          if (cIdx > 1 && vEndTurn > maxHorizonTurns) break;
          const vStartTurn = visualCursorTurn;
          const chargeTurns = Math.max(0, rTurn - vStartTurn);
          const throwTurns = actUser.fastTurns;
          const visualSpan = Math.max(1, chargeTurns + throwTurns);
          const tSpan = Math.max(1, rTurn - prevTurn);
          const wPct = Math.max(1, Math.min(100, (visualSpan / maxHorizonTurns) * 100));
          const rTap = cumMyFasts;
          const sTap = prevTap + 1;
          const rEnd = rTap - 1;
          const safeTaps = [];
          const safeTurns = [];
          const firstFastInCharge = Math.floor(vStartTurn / actUser.fastTurns) + 1;
          for (let k = firstFastInCharge; k < cumMyFasts; k++) {
            const t = k * actUser.fastTurns;
            if (t > vStartTurn && t < rTurn && t % actOpp.fastTurns !== 0) {
              safeTaps.push(k);
              safeTurns.push(t);
            }
          }
          const hasZeroSneak = isTurnsMode ? safeTurns.length > 0 : safeTaps.length > 0;
          const rangeLabel = isTurnsMode
            ? (chargeTurns <= 0 ? '' : (hasZeroSneak ? ('Safe ' + safeTurns.slice(0, 3).join(',') + 't') : (vStartTurn + 1 === rTurn ? (rTurn + 't') : ((vStartTurn + 1) + '–' + rTurn))))
            : ((chargeTurns <= 0 || rTap <= sTap) ? '' : (hasZeroSneak ? ('Safe ' + safeTaps.slice(0, 3).join(',')) : (rEnd === sTap ? String(sTap) : (sTap + '–' + rEnd))));
          const readyLabel = isTurnsMode ? (rTurn + 't') : ('#' + rTap);
          const isCmp = oppReadyTurnsSet.has(rTurn) || oppFirstReadyTaps.has(rTap);
          const readyState = isCmp ? (winsCmp ? 'cmp' : 'cmp-loss') : 'safe';
          cycles.push({
            cycleIndex: cIdx,
            startTurn: prevTurn,
            readyTurn: rTurn,
            turnSpan: tSpan,
            visualStartTurn: vStartTurn,
            visualEndTurn: vEndTurn,
            chargeTurns,
            throwTurns,
            visualSpan,
            widthPct: wPct,
            startTap: isTurnsMode ? (vStartTurn + 1) : sTap,
            readyTap: isTurnsMode ? rTurn : rTap,
            rangeLabel,
            readyLabel,
            hasZeroSneak,
            readyState
          });
          prevTurn = rTurn;
          prevTap = rTap;
          visualCursorTurn = vEndTurn;
        }

        const oppDamages = [0, 1, 2].map(sIdx => {
          const o = oSpecs[sIdx];
          if (!o) return { name: '—', code: '—', dmgPct: null, eff: 1.0, tier: 'empty', isActive: false };
          const { pct: oDmg, eff: oEff } = calcChargedDmgPct(
            actUser.meta, o.meta, mName, actUser.isShadow, o.isShadow, pAtkStg[uIdx] || 0, oDefStg[sIdx] || 0, actUser.plusMoveLevel, activeUserMorpekoHangry
          );
          const tier = (oDmg >= 65 || oEff >= 1.5) ? 'high' : (oDmg <= 35 || oEff <= 0.65 ? 'low' : 'neutral');
          return {
            name: o.name,
            code: o.code,
            dmgPct: oDmg,
            eff: oEff,
            tier,
            isActive: sIdx === oIdx
          };
        });

        const firstCycle = cycles[0] || {};
        return {
          name: mName,
          shortName: abbrMove5(mName),
          moveType: effectiveType,
          isAuraWheel: isMyAuw,
          auraWheelMode: isMyAuw ? (activeUserMorpekoHangry ? 'hangry' : 'full_belly') : null,
          energy: mEnergy,
          myTapsNeeded,
          myReadyTurn,
          displayReadyCount: myDisplayReadyCount,
          displayReadyUnit: myDisplayReadyUnit,
          dmgPct,
          eff,
          state: firstCycle.readyState || 'safe',
          safeThrowLabel: firstCycle.rangeLabel || (isTurnsMode ? (myReadyTurn <= 1 ? '1t' : ('1–' + myReadyTurn)) : (myTapsNeeded <= 1 ? '1' : ('1–' + (myTapsNeeded - 1)))),
          hasZeroSneak: Boolean(firstCycle.hasZeroSneak),
          maxHorizonTurns,
          cycles,
          oppDamages
        };
      });

      // Compute opponent & user fast-move telemetry + Shield Decision math
      const cheapestOppRow = oppMoveTimingRows.reduce((best, r) => (!best || r.energy < best.energy ? r : best), null);
      const nextOppCost = cheapestOppRow ? cheapestOppRow.energy : 45;
      const curOppE = oSlotE[oIdx] || 0;
      const oppFastsToMove = curOppE >= nextOppCost ? 0 : Math.ceil((nextOppCost - curOppE) / Math.max(1, actOpp.fastEnergy));
      const baseTimingAlertLevel = oppFastsToMove === 0 ? 'IMMEDIATE_0_FAST' : oppFastsToMove === 1 ? 'BLINK_1_FAST' : oppFastsToMove === 2 ? 'WARN_2_FASTS' : 'NORMAL';

      const oppFastTelemetry = abbrMove5(actOpp.fastMove) + ' ' + actOpp.fastTurns + 't(' + (actOpp.fastTurns * 0.5).toFixed(1) + 's)/+' + actOpp.fastEnergy + 'e';
      const userFastTelemetry = abbrMove5(actUser.fastMove) + ' ' + actUser.fastTurns + 't(' + (actUser.fastTurns * 0.5).toFixed(1) + 's)/+' + actUser.fastEnergy + 'e';

      // v6.42 / v6.50 / v7.14: Compute Pillar 4 & candidate moves for Shield Decision Overlay
      const uEnergyNow = Math.max(0, Math.min(100, Number(pSlotE[uIdx] ?? 0)));
      const bestUserRow = myMoveTimingRows[0] || { name: actUser.c1, shortName: abbrMove5(actUser.c1), energy: actUser.c1Energy || 45 };
      const myTargetMoveShort = bestUserRow.shortName || abbrMove5(bestUserRow.name);
      const myTargetMoveCost = bestUserRow.energy || 45;
      const myFastsNeededForNext = uEnergyNow >= myTargetMoveCost ? 0 : Math.max(1, Math.ceil((myTargetMoveCost - uEnergyNow) / Math.max(1, actUser.fastEnergy)));

      const oFastStats = lookupFastStats(actOpp.fastMove, actOpp.fastTurns);
      const oFastStab = actOpp.meta.types.includes(oFastStats.type) ? 1.2 : 1.0;
      const oFastEff = getTypeEff(oFastStats.type, actUser.meta.types);
      const oFastRaw = Math.floor(0.5 * oFastStats.power * ((actOpp.meta.effAtk * (actOpp.isShadow ? 1.2 : 1.0) * stageMult(oAtkStg[oIdx] || 0)) / Math.max(10, actUser.meta.effDef * (actUser.isShadow ? 0.8333333 : 1.0) * stageMult(pDefStg[uIdx] || 0))) * oFastStab * oFastEff * 1.3) + 1;
      const oppFastExactDmgPct = Math.max(0.5, (oFastRaw / Math.max(20, actUser.meta.effHp)) * 100);

      // v8.20+: Neutral Pacing & Backline Strip (or Legacy Replay AI Coach when explicitly toggled on legacy videos)
      const uFastStats = lookupFastStats(actUser.fastMove, actUser.fastTurns);
      const uFastStab = actUser.meta.types.includes(uFastStats.type) ? 1.2 : 1.0;
      const uFastEff = getTypeEff(uFastStats.type, actOpp.meta.types);
      const uFastRaw = Math.floor(0.5 * uFastStats.power * ((actUser.meta.effAtk * (actUser.isShadow ? 1.2 : 1.0) * stageMult(pAtkStg[uIdx] || 0)) / Math.max(10, actOpp.meta.effDef * (actOpp.isShadow ? 0.8333333 : 1.0) * stageMult(oDefStg[oIdx] || 0))) * uFastStab * uFastEff * 1.3) + 1;
      const userFastExactDmgPct = Math.max(0.5, (uFastRaw / Math.max(20, actOpp.meta.effHp)) * 100);
      const oHpNow = Math.max(0, Math.min(100, Number(oSlotHp[oIdx] ?? 100)));
      const myFastsToKoOpp = oHpNow <= 0 ? 0 : Math.max(1, Math.ceil(oHpNow / userFastExactDmgPct));
      const oppFastsToKoMe = uHpNow <= 0 ? 0 : Math.max(1, Math.ceil(uHpNow / oppFastExactDmgPct));
      const oppNextShort = cheapestOppRow ? cheapestOppRow.shortName : abbrMove5(actOpp.c1 || 'Move');
      const turnsUntilOppCharged = oppFastsToMove <= 0 ? 0 : Math.max(1, oppFastsToMove * Math.max(1, actOpp.fastTurns));
      const safeMyFastsBeforeOpp = oppFastsToMove <= 0
        ? 0
        : (winsCmp
          ? Math.floor(turnsUntilOppCharged / Math.max(1, actUser.fastTurns))
          : Math.floor(Math.max(0, turnsUntilOppCharged - 1) / Math.max(1, actUser.fastTurns)));
      const canFarmDownReplay = oHpNow >= 1 && oHpNow <= 38 &&
        myFastsToKoOpp <= safeMyFastsBeforeOpp &&
        myFastsToKoOpp < oppFastsToKoMe &&
        myFastsToKoOpp <= 6;

      let replayTimingHint = '';
      if (actUser.fastTurns !== actOpp.fastTurns && actUser.fastTurns > 0 && actOpp.fastTurns > 0) {
        const auditThrows = (watchCoachAudit && watchCoachAudit.moveTiming && Array.isArray(watchCoachAudit.moveTiming.throws))
          ? watchCoachAudit.moveTiming.throws
          : [];
        const hasAuditLeak = auditThrows.some(th =>
          th && th.avoidableTurnsLeaked > 0 &&
          (
            (cleanBaseSpeciesKey(th.userSpecies) === cleanBaseSpeciesKey(actUser.name) && cleanBaseSpeciesKey(th.oppSpecies) === cleanBaseSpeciesKey(actOpp.name)) ||
            (Number(th.userFastTurns) === actUser.fastTurns && Number(th.oppFastTurns) === actOpp.fastTurns)
          )
        );
        if (hasAuditLeak) {
          const optTaps = getWorkerOptimalThrowTaps(actUser.fastTurns, actOpp.fastTurns, 2);
          if (optTaps.length > 0) replayTimingHint = '⏱️ Opt tap #' + optTaps.join('/#');
        }
      }

      const rawGoalStr = String(f.recommendedGoal || '').trim();
      const goalParts = rawGoalStr.split(' | ').map(s => s.trim()).filter(Boolean);
      const backlinePartFromTrace = goalParts.find(p => p.startsWith('🔮') || p.startsWith('📋')) || '';
      const cleanBackline = backlinePartFromTrace || (oSpecs.length > 1
        ? ('📋 Opp Bench: ' + oSpecs.map((o, idx) => idx === oIdx ? null : (o.code + ':' + (oSlotHp[idx] <= 0 ? 'KO' : (oSlotHp[idx] + '%/' + (oSlotE[idx] || 0) + 'E')))).filter(Boolean).join(' · '))
        : '🔮 Back: Core pred active');

      const rawRecActionStr = String(f.recommendedAction || '').trim();
      const myMoveReadyTag = (myTargetMoveShort && myFastsNeededForNext <= safeMyFastsBeforeOpp)
        ? (myFastsNeededForNext <= 0 ? (' · ' + myTargetMoveShort + ' RDY') : (' · ' + myTargetMoveShort + ' in ' + myFastsNeededForNext + 'F'))
        : '';
      let neutralPhase = 'PACING';
      let neutralLine1 = '';
      let neutralUrgency = 'sky';
      let neutralAlertLevel = 'NORMAL';
      if (canFarmDownReplay) {
        neutralPhase = 'FARM_DOWN';
        neutralLine1 = '⚡ Fast KO: ' + myFastsToKoOpp + 'F (Opp ' + oppNextShort + ' in ' + oppFastsToMove + 'F)';
        neutralUrgency = 'emerald';
        neutralAlertLevel = 'NORMAL';
      } else if (safeMyFastsBeforeOpp <= 2 && oHpNow > 12) {
        neutralPhase = 'PACING_WINDOW';
        if (safeMyFastsBeforeOpp <= 0) {
          neutralLine1 = '🛑 0F: Opp ' + oppNextShort + ' RDY' + myMoveReadyTag;
          neutralAlertLevel = 'IMMEDIATE_0_FAST';
          neutralUrgency = 'rose';
        } else if (safeMyFastsBeforeOpp === 1) {
          neutralLine1 = '🚨 1F pre-' + oppNextShort + myMoveReadyTag;
          neutralAlertLevel = 'BLINK_1_FAST';
          neutralUrgency = 'rose';
        } else {
          neutralLine1 = '⚠️ 2F pre-' + oppNextShort + myMoveReadyTag;
          neutralAlertLevel = 'WARN_2_FASTS';
          neutralUrgency = 'amber';
        }
      } else {
        neutralPhase = 'PACING';
        neutralLine1 = 'Safe farm: ' + safeMyFastsBeforeOpp + 'F pre-' + oppNextShort;
        neutralUrgency = 'sky';
        neutralAlertLevel = 'NORMAL';
      }
      if (replayTimingHint && neutralPhase !== 'FARM_DOWN' && !neutralLine1.includes('⏱️')) {
        neutralLine1 = neutralLine1 + ' · ' + replayTimingHint;
      }

      const legacyModeActive = Boolean(useLegacyCoachReplay && hasLegacyCoachTrace && rawRecActionStr);
      const recAction = legacyModeActive ? rawRecActionStr : neutralLine1;
      const recSubGoal = legacyModeActive
        ? (goalParts[0] || ('Opp ' + oppNextShort + ' in ' + oppFastsToMove + 'F (' + curOppE + 'E/' + nextOppCost + 'E)'))
        : ('Opp ' + oppNextShort + ' in ' + oppFastsToMove + 'F (' + curOppE + 'E/' + nextOppCost + 'E)');
      const recBackline = legacyModeActive
        ? (goalParts.length > 1 ? goalParts.slice(1).join(' | ') : (rawGoalStr.startsWith('🔮') || rawGoalStr.startsWith('📋') || rawGoalStr.startsWith('🎯') ? rawGoalStr : ('🎯 ' + recSubGoal)))
        : cleanBackline;
      const shieldPlan = legacyModeActive
        ? (uShields > 0 && cheapestOppRow && cheapestOppRow.activeDmgPct >= pSlotHp[uIdx] ? '1S (KO Risk)' : (uShields + 'S'))
        : '';
      const timingAlertLevel = legacyModeActive ? baseTimingAlertLevel : neutralAlertLevel;
      const effPhase = legacyModeActive ? (f.recommendedPhase || 'MIDGAME') : neutralPhase;
      const effUrgency = legacyModeActive
        ? (timingAlertLevel === 'BLINK_1_FAST' || timingAlertLevel === 'IMMEDIATE_0_FAST' ? 'rose' : (timingAlertLevel === 'WARN_2_FASTS' ? 'amber' : 'sky'))
        : neutralUrgency;

      const twoMovesLocked = Boolean(activeOppSelection.isTwoMovesLocked);

      const rawShieldRows = candMoveNames.map(mName => {
        const res = calcChargedDmgPct(actOpp.meta, actUser.meta, mName, actOpp.isShadow, actUser.isShadow, oAtkStg[oIdx] || 0, pDefStg[uIdx] || 0, 4, activeOppMorpekoHangry);
        const isShAuw = isMorpekoSpecies(actOpp.name) && isAuraWheelMove(mName);
        const cost = Math.max(35, Math.min(100, res.mStats.energy || 50));
        const dmg = res.pct;
        const remHp = Math.max(0, uHpNow - dmg);
        const isKo = dmg >= uHpNow;
        const oppFastsSurv = (isKo || remHp <= 1) ? 0 : Math.max(0, Math.floor((remHp - 1) / oppFastExactDmgPct));
        const turnsSurv = oppFastsSurv * Math.max(1, actOpp.fastTurns);
        const myTurnsNeed = myFastsNeededForNext * Math.max(1, actUser.fastTurns);
        const canReach = !isKo && (myFastsNeededForNext === 0 || turnsSurv >= myTurnsNeed);
        const fastsShort = (canReach || isKo) ? 0 : Math.max(1, Math.ceil((myTurnsNeed - turnsSurv) / Math.max(1, actUser.fastTurns)));
        return {
          moveName: mName,
          shortName: abbrMove5(mName),
          moveType: res.effectiveType,
          isAuraWheel: isShAuw,
          auraWheelMode: isShAuw ? (activeOppMorpekoHangry ? 'hangry' : 'full_belly') : null,
          energyCost: cost,
          dmgPct: dmg,
          remHpPct: remHp,
          isKo,
          isFunded: false,
          canReachNextMoveIfTanked: canReach,
          fastsToNextMoveIfTanked: myFastsNeededForNext,
          fastsShortIfTanked: fastsShort,
          userTargetMoveShort: myTargetMoveShort
        };
      });

      const effectiveBankedE = reconstructedPreThrowOppE;

      const normShieldRows = rawShieldRows.map(r => ({ ...r, isFunded: effectiveBankedE >= r.energyCost }));
      const sortShieldRows = (a, b) => (Number(b.isKo) - Number(a.isKo)) || (b.dmgPct - a.dmgPct) || (a.energyCost - b.energyCost);
      const allFundedMoves = normShieldRows.filter(r => r.isFunded).sort(sortShieldRows);
      const allUnfundedMoves = normShieldRows.filter(r => !r.isFunded).sort(sortShieldRows);

      // v6.50 Overflow Guard: show up to 6 funded moves and up to 4 highest-threat unfunded moves
      const fundedMoves = allFundedMoves.slice(0, 6);
      const unfundedMoves = allUnfundedMoves.slice(0, 4);
      const hiddenFundedCount = Math.max(0, allFundedMoves.length - fundedMoves.length);
      const hiddenUnfundedCount = Math.max(0, allUnfundedMoves.length - unfundedMoves.length);

      const allFundedKo = allFundedMoves.length > 0 && allFundedMoves.every(r => r.isKo);
      const someFundedKo = allFundedMoves.some(r => r.isKo) && allFundedMoves.some(r => !r.isKo);
      const anyFundedFarmed = allFundedMoves.some(r => !r.isKo && !r.canReachNextMoveIfTanked);
      const unfundedKo = allFundedMoves.every(r => !r.isKo) && allUnfundedMoves.some(r => r.isKo);
      const worstFarmed = allFundedMoves.find(r => !r.isKo && !r.canReachNextMoveIfTanked);

      let sdBgHex = 'rgba(6, 78, 59, 0.95)';
      let sdStrokeHex = '#10B981';
      let sdVerdict = myFastsNeededForNext <= 0
        ? ('⚡ INCOMING: SURVIVES (' + myTargetMoveShort + ' RDY)')
        : ('⚡ INCOMING: SURVIVES (' + myTargetMoveShort + ' IN ' + myFastsNeededForNext + 'F)');
      if (allFundedKo) {
        sdBgHex = 'rgba(127, 29, 29, 0.95)';
        sdStrokeHex = '#EF4444';
        sdVerdict = '⚡ INCOMING: ALL FUNDED KO';
      } else if (someFundedKo) {
        sdBgHex = 'rgba(124, 45, 18, 0.95)';
        sdStrokeHex = '#F97316';
        sdVerdict = '⚡ INCOMING: KO + NON-KO FUNDED';
      } else if (anyFundedFarmed) {
        sdBgHex = 'rgba(124, 45, 18, 0.95)';
        sdStrokeHex = '#FB923C';
        sdVerdict = '⚡ INCOMING: SHORT ' + Math.max(1, worstFarmed ? worstFarmed.fastsShortIfTanked : 1) + 'F OF ' + myTargetMoveShort;
      } else if (unfundedKo) {
        sdBgHex = 'rgba(113, 63, 18, 0.95)';
        sdStrokeHex = '#EAB308';
        sdVerdict = '⚡ INCOMING: UNFUNDED KO (' + myTargetMoveShort + ' ' + (myFastsNeededForNext <= 0 ? 'RDY' : (myFastsNeededForNext + 'F')) + ')';
      }
      const lockedTag = twoMovesLocked ? ' • 2M' : '';
      const promoBadgeReplay = oppHpPromoTagReplay && oppHpPromoTagReplay.startsWith('[+') ? (' ' + oppHpPromoTagReplay) : '';
      const sdHeaderLine = sdVerdict + '  •  ' + actOpp.code + '(' + effectiveBankedE + 'e' + promoBadgeReplay + ') vs ' + actUser.code + '(' + uHpNow + '%)' + lockedTag;

      const safeThrowList = [];
      if (actUser.fastTurns > 0 && actOpp.fastTurns > 0 && actUser.fastTurns !== actOpp.fastTurns) {
        for (let k = 1; k <= 12 && safeThrowList.length < 3; k++) {
          if ((k * actUser.fastTurns) % actOpp.fastTurns !== 0) {
            const m100 = k % 100;
            const suf = (m100 >= 11 && m100 <= 13) ? 'th' : (k % 10 === 1 ? 'st' : k % 10 === 2 ? 'nd' : k % 10 === 3 ? 'rd' : 'th');
            safeThrowList.push(k + suf);
          }
        }
      }
      const dynamicThrowAlignmentText = safeThrowList.length > 0 ? safeThrowList.join(', ') : 'Mirror / Sync';

      return {
        phasePlayerTurns: Number(f.phasePlayerTurns) || 0,
        phaseOppTurns: Number(f.phaseOppTurns) || 0,
        activeOpponent: actOpp.name,
        shieldDecisionOverlay: {
          visible: isShieldDecisionVisible,
          bgColorHex: sdBgHex,
          strokeColorHex: sdStrokeHex,
          headerLineText: sdHeaderLine,
          verdictText: sdVerdict,
          effectiveBankedEnergy: effectiveBankedE,
          userHpPct: uHpNow,
          hiddenFundedCount,
          hiddenUnfundedCount,
          fundedMoves,
          unfundedMoves
        },
        activeOpponentFastMove: actOpp.fastMove,
        activeOpponentTurns: actOpp.fastTurns,
        oppFastEnergy: actOpp.fastEnergy,
        oppFastTelemetry,
        oppFastMoveStatus: actOpp.fastStatus,
        oppFastMoveConfirmed: actOpp.fastConfirmed,
        confirmedOppChargedMoves: activeOppSelection.confirmedAtFrame,
        userFastEnergy: actUser.fastEnergy,
        userFastTelemetry,
        energySource: String(f.energySource || ''),
        pendingChargeActor: String(f.pendingChargeActor || ''),
        oppHpPromoTag: oppHpPromoTagReplay,
        oppFastExactDmgPct: Number(oppFastExactDmgPct.toFixed(1)),
        oppFastDmgPct: Math.round(oppFastExactDmgPct),
        userFastExactDmgPct: Number(userFastExactDmgPct.toFixed(1)),
        userFastDmgPct: Math.round(userFastExactDmgPct),
        isCutsceneActive: Boolean(f.isCutsceneActive),
        hpDynamicKoReady: Boolean(!f.isCutsceneActive),
        hudDamageDisplayMode: watchDmgMode,
        hideDamagePercents: watchDmgMode === 'counts_only',
        shieldCardDamageMode: watchShieldDmgMode,
        enableDynamicKoHighlight: watchDynamicKo,
        leakGraphPlacement: getWatchLeakPlacement(),
        leakGraphLeadOnly: isWatchLeakLeadOnly(),
        isProOrVip: IS_VIEWER_PRO_OR_VIP,
        energyCursorLive: false,
        energyCursorReplay: Boolean(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor),
        replayElapsedMs: Math.max(0, Math.round(((Number(video.currentTime) || 0) * mp4TimeCompressionRatio) * 1000)),
        isLeadMatchup: (uIdx === 0 && oIdx === 0 && scannedOpponents.length <= 1 && !pFainted.some(Boolean) && !oFainted.some(Boolean) && !(Array.isArray(pEverOnField) && pEverOnField.slice(1).some(Boolean))),
        oppCountMode: normCountMode,
        enable4ChargedMoves: false,
        fastDetectTurnOffset: 0,
        overlayTransparencyPct: currentHudTransparencyPct,
        appThemeId: activeWatchThemeId,
        showOverlayWatermark: watchShowWatermark,
        aiAdviceHudPosition: aiAdvicePos,
        isOverlayMinimized: false,
        maxHorizonTurns,
        oppShadowEligible: (actOpp.meta.shadowEligible !== false) && (f.oppShadowEligible !== false),
        isOpponentShadow: (f.oppShadowEligible === false || actOpp.meta.shadowEligible === false) ? false : actOpp.isShadow,
        oppShadowVerified: Boolean(f.oppShadowVerified),
        oppShadowLocked: Boolean(f.oppShadowLocked),
        oppShadowSource: typeof f.oppShadowSource === 'string' ? f.oppShadowSource : '',
        oppFormVerified: f.oppFormVerified !== undefined ? Boolean(f.oppFormVerified) : Boolean(Array.isArray(actOpp.meta.forms) && actOpp.meta.forms.length > 1),
        oppFormLocked: Boolean(f.oppFormLocked),
        oppFormSource: typeof f.oppFormSource === 'string' && f.oppFormSource ? f.oppFormSource : 'AUTO',
        liveMyBpDeltaHp: Number(f.liveMyBpDeltaHp) || 0,
        liveOppBpDeltaHp: Number(f.liveOppBpDeltaHp) || 0,
        oppObservedCp: Number(f.oppObservedCp) || -1,
        oppBestGuessIvs: typeof f.oppBestGuessIvs === 'string' ? f.oppBestGuessIvs : '',
        currentFormLabel: actOpp.meta.formLabel || 'Base',
        availableForms: (Array.isArray(actOpp.meta.forms) && actOpp.meta.forms.length > 0) ? actOpp.meta.forms : [actOpp.meta.formLabel || 'Base'],
        userActivePokemon: actUser.name,
        activeUserSlotIndex: uIdx,
        activeOpponentSlotIndex: oIdx,
        leadMatchup: (summaryHeader && summaryHeader.leadMatchup) || 'NEUTRAL',
        isBattleActive: true,
        isReplayMode: true,
        userFastMoveName: actUser.fastMove,
        userFastMoveTurns: actUser.fastTurns,
        winsCmp,
        myMove1Summary: myMoveTimingRows[0] ? (myMoveTimingRows[0].shortName + ' (' + myMoveTimingRows[0].dmgPct + '%)') : '—',
        myMove2Summary: myMoveTimingRows[1] ? (myMoveTimingRows[1].shortName + ' (' + myMoveTimingRows[1].dmgPct + '%)') : '—',
        throwAlignmentText: dynamicThrowAlignmentText,
        throwHorizonText: dynamicThrowAlignmentText,
        playerSwapRemainingSec: Math.max(0, Number(f.playerSwapRemainingSec ?? Math.ceil((f.userSwitchClockMs || 0) / 1000))),
        playerSwapEndTimeMs: 0,
        oppSwapRemainingSec: Math.max(0, Number(f.oppSwapRemainingSec ?? Math.ceil((f.oppSwitchClockMs || 0) / 1000))),
        oppSwapEndTimeMs: 0,
        hapticOppSwapWarnSec: 5,
        hapticChargeTimingFasts: 1,
        showOneBattleDvrBtn: false,
        isOneBattleDvrArmed: false,
        isOneBattleDvrRecording: false,
        oneBattleDvrFrames: f.frameIdx || 0,
        playerSwitchValidityLatched: true,
        oppSwitchValidityLatched: true,
        isPostFaintSwitchPromptActive: false,
        isAttackIncomingPromptActive: Boolean(isOppCountdownPhase || f.isCutsceneActive),
        playerPokeballs: f.userBalls ?? 3,
        oppPokeballs: f.oppBalls ?? 3,
        playerShields: uShields,
        oppShields: oShields,
        player_shields_remaining: uShields,
        opponent_shields_remaining: oShields,
        playerFaintedSlots: pFainted,
        oppFaintedSlots: oFainted,
        playerSlotHpPct: pSlotHp,
        oppSlotHpPct: oSlotHp,
        playerSlotEnergy: pSlotE,
        oppSlotEnergy: oSlotE,
        playerSlotEverOnField: pEverOnField,
        activeUserHpPct: pSlotHp[uIdx],
        activeOppHpPct: oSlotHp[oIdx],
        activeUserAtkStage: pAtkStg[uIdx] || 0,
        activeUserDefStage: pDefStg[uIdx] || 0,
        activeUserDisguiseBusted: Boolean(f.userDisguiseBusted),
        activeOppAtkStage: oAtkStg[oIdx] || 0,
        activeOppDefStage: oDefStg[oIdx] || 0,
        activeOppDisguiseBusted: Boolean(f.oppDisguiseBusted),
        playerSlotAtkStage: pAtkStg,
        playerSlotDefStage: pDefStg,
        playerSlotDisguiseBusted: [false, false, false],
        oppSlotAtkStage: oAtkStg,
        oppSlotDefStage: oDefStg,
        oppSlotDisguiseBusted: [false, false, false],
        activeUserMorpekoHangry,
        activeOppMorpekoHangry,
        playerSlotMorpekoHangry: pMorpekoHangry,
        oppSlotMorpekoHangry: oMorpekoHangry,
        activeUserEnergy: pSlotE[uIdx] || 0,
        activeOppEnergy: oSlotE[oIdx] || 0,
        activeOppMoveReady: Boolean(scannedOpponents[oIdx] && scannedOpponents[oIdx].isMoveReady),
        activeOppEnergyLabel: (scannedOpponents[oIdx] && scannedOpponents[oIdx].energyLabel) || '0E',
        scanHzMode: 10,
        lastScanDurationMs: 12,
        lastBattleAvgScanMs: 12,
        lastHpScanDurationMs: 2,
        lastBattleAvgHpScanMs: 2,
        scanTurnOffsetMs: 0,
        battleTurnIndex: Math.floor((f.relTimeMs || 0) / 500),
        teamArchetype: 'ABC',
        showTacticalRec: true,
        showTacticalRecommendations: true,
        enableHpTracking: true,
        enableEnergyTracking: true,
        tacticalRec: {
          phase: effPhase,
          archetype: 'ABC',
          action: recAction,
          actionLabel: recAction,
          shieldPlan,
          goal: recBackline,
          goalText: recBackline,
          tacticalSubGoal: recSubGoal,
          line1Text: recAction,
          line2Text: recBackline,
          backlineText: recBackline,
          timingAlertLevel,
          swapPunishRiskPct: 25,
          tone: timingAlertLevel === 'BLINK_1_FAST' || timingAlertLevel === 'IMMEDIATE_0_FAST' ? 'shield' : 'stay',
          urgencyColor: effUrgency,
          recommendedSwapSlotIndex: -1,
          activeBr: 500,
          activeUserHpPct: pSlotHp[uIdx],
          confirmedUserHpPct: pSlotHp[uIdx],
          isHpExtraFrameConfirmed: true,
          altMoveKoWarning: '',
          activeOppHpPct: oSlotHp[oIdx]
        },
        tacticalRecommendation: {
          phase: effPhase,
          archetype: 'ABC',
          action: recAction,
          actionLabel: recAction,
          shieldPlan,
          goal: recBackline,
          goalText: recBackline,
          tacticalSubGoal: recSubGoal,
          line1Text: recAction,
          line2Text: recBackline,
          backlineText: recBackline,
          timingAlertLevel,
          swapPunishRiskPct: 25,
          tone: timingAlertLevel === 'BLINK_1_FAST' || timingAlertLevel === 'IMMEDIATE_0_FAST' ? 'shield' : 'stay',
          urgencyColor: effUrgency,
          recommendedSwapSlotIndex: -1,
          activeBr: 500,
          activeUserHpPct: pSlotHp[uIdx],
          confirmedUserHpPct: pSlotHp[uIdx],
          isHpExtraFrameConfirmed: true,
          altMoveKoWarning: '',
          activeOppHpPct: oSlotHp[oIdx]
        },
        team: uSpecs.map((u, idx) => {
          const isFnt = Boolean(pFainted[idx]);
          const hasEnt = Boolean(pEverOnField[idx] || idx === uIdx || (pSlotE[idx] || 0) > 0 || isFnt);
          const eLbl = isFnt ? '0E' : (hasEnt ? ((pSlotE[idx] || 0) + 'E') : '-E');
          return {
            initial: u.name.charAt(0).toUpperCase(),
            code: u.code,
            name: u.name,
            hpPct: pSlotHp[idx],
            energy: pSlotE[idx],
            hasEnteredField: hasEnt,
            bankedEnergyLabel: eLbl,
            morpekoHangry: Boolean(pMorpekoHangry[idx])
          };
        }),
        scannedOpponents,
        oppMoveTimingRows,
        myMoveTimingRows
      };
    }

    // (shortWorkerPoke, formatWorkerInflectionShortAction, buildWorkerColorWinProbSvgHtml imported from ./shared-render-utils.mjs)
    let watchSparkMaxT = 90;

    function findFrameAtSec(sec) {
      if (!frames.length) return null;
      const targetMs = sec * 1000;
      let lo = 0, hi = frames.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if ((frames[mid].relTimeMs || 0) <= targetMs) lo = mid;
        else hi = mid - 1;
      }
      return frames[lo];
    }

    function syncHudFrame() {
      const effectiveRealSec = (video.currentTime || 0) * mp4TimeCompressionRatio;
      const f = findFrameAtSec(effectiveRealSec);
      if (!f) return;
      try {
        attachOverlayBridge();
        const win = hudIframe.contentWindow;
        if (!win || typeof win.updateBattleData !== 'function') return;
        const payload = buildReplayOverlayPayload(f);
        if (typeof win.setReplayShieldOverlayEnabled === 'function') {
          win.setReplayShieldOverlayEnabled(showShieldHud);
        }
        if (typeof win.setUniversalOverlayTransparency === 'function') {
          win.setUniversalOverlayTransparency(watchUniversalTransparency);
        }
        if (typeof win.setCompactHudConfig === 'function') {
          win.setCompactHudConfig(compactHudConfig);
        }
        if (typeof win.setHudDamageDisplayMode === 'function') {
          win.setHudDamageDisplayMode(watchDmgMode);
        }
        if (typeof win.setShieldCardDamageMode === 'function') {
          win.setShieldCardDamageMode(watchShieldDmgMode);
        }
        if (typeof win.setEnableDynamicKoHighlight === 'function') {
          win.setEnableDynamicKoHighlight(watchDynamicKo);
        }
        if (typeof win.setLeakGraphPlacement === 'function') {
          win.setLeakGraphPlacement(getWatchLeakPlacement());
        }
        if (typeof win.setLeakGraphLeadOnly === 'function') {
          win.setLeakGraphLeadOnly(isWatchLeakLeadOnly());
        }
        if (typeof win.setProOrVipStatus === 'function') {
          win.setProOrVipStatus(IS_VIEWER_PRO_OR_VIP);
        }
        if (typeof win.setEnergyCursorReplay === 'function') {
          win.setEnergyCursorReplay(IS_VIEWER_PRO_OR_VIP && watchEnergyCursor);
        }
        win.updateBattleData(payload);
        if (typeof win.setReplayHudMode === 'function') {
          win.setReplayHudMode(hudMode === 'diag' ? 'diagnostic' : hudMode);
        }
        if (hudMode === 'diag' && typeof win.setReplayDiagnosticText === 'function') {
          const uEff = Number(payload.activeUserEnergy ?? f.userEnergy ?? 0);
          const oEff = Number(payload.activeOppEnergy ?? f.oppEnergy ?? 0);
          const uM = Number(f.userEnergyMeter ?? uEff);
          const uH = Number(f.userEnergyHp ?? uEff);
          const uCm = Number(f.userConfMeter ?? 90);
          const uCh = Number(f.userConfHp ?? 82);
          const oM = Number(f.oppEnergyMeter ?? oEff);
          const oH = Number(f.oppEnergyHp ?? oEff);
          const oCm = Number(f.oppConfMeter ?? 86);
          const oCh = Number(f.oppConfHp ?? 82);
          const diagStr =
            'F#' + String(f.frameIdx || 0).padStart(4, '0') + ' (' + ((f.relTimeMs || 0) / 1000).toFixed(2) + 's) | Cutscene=' + Boolean(f.isCutsceneActive) + (f.pendingChargeActor ? ('(' + f.pendingChargeActor + ')') : '') + ' | U_T=' + (f.phasePlayerTurns ?? 0) + ' O_T=' + (f.phaseOppTurns ?? 0) + '\n' +
            'DUAL E: U=' + uEff + 'E [M:' + uM + 'E ' + uCm + '% | H:' + uH + 'E ' + uCh + '%] • O=' + oEff + 'E [M:' + oM + 'E ' + oCm + '% | H:' + oH + 'E ' + oCh + '% ' + (f.oppHpPromoTag || '') + ']\n' +
            'RAW HP: U=' + (f.rawUserHpPct ?? -1) + '% (commit ' + (f.userHpPct ?? -1) + '%) | O=' + (f.rawOppHpPct ?? -1) + '% (commit ' + (f.oppHpPct ?? -1) + '%)\n' +
            'CIRCLE: L=' + (f.leftCircleFillPct ?? -1) + '% R=' + (f.rightCircleFillPct ?? -1) + '% | SRC=' + (f.energySource || 'FAST_CADENCE') + '\n' +
            'OCR: ' + JSON.stringify((f.ocrTopRightText || '').replace(/\n/g, ' ')) + ' | Banner: ' + JSON.stringify((f.ocrMidBannerText || '').replace(/\n/g, ' '));
          win.setReplayDiagnosticText(diagStr);
        }
      } catch (e) {
        console.error('syncHudFrame error:', e);
      }
      updateActiveEventChip(effectiveRealSec);
      updateLiveCoachBanner(effectiveRealSec);
      const ph = document.getElementById('winprob-playhead');
      if (ph) {
        const px = Math.max(3, Math.min(397, (effectiveRealSec / Math.max(10, watchSparkMaxT)) * 400)).toFixed(1);
        ph.setAttribute('x1', px);
        ph.setAttribute('x2', px);
      }
    }

    function scrubVideo(val) {
      const vDur = video.duration || ((frames[frames.length - 1] && frames[frames.length - 1].relTimeMs) ? (frames[frames.length - 1].relTimeMs / 1000) / mp4TimeCompressionRatio : 180);
      video.currentTime = (Number(val) / 1000) * vDur;
      pushWatchPlaybackStateToHud(true);
      syncHudFrame();
    }

    video.addEventListener('timeupdate', () => {
      const vDur = video.duration || ((frames[frames.length - 1] && frames[frames.length - 1].relTimeMs) ? (frames[frames.length - 1].relTimeMs / 1000) / mp4TimeCompressionRatio : 0);
      const cur = video.currentTime || 0;
      if (vDur > 0) {
        document.getElementById('video-scrubber').value = String(Math.round((cur / vDur) * 1000));
      }
      const dispCur = cur * mp4TimeCompressionRatio;
      const dispDur = vDur * mp4TimeCompressionRatio;
      document.getElementById('time-readout').textContent = dispCur.toFixed(1) + 's / ' + dispDur.toFixed(1) + 's';
      syncHudFrame();
    });
    const urlStartSec = parseFloat(new URLSearchParams(window.location.search).get('t') || '0') || 0;
    let initialSeekApplied = false;
    function applyInitialUrlSeekIfNeeded() {
      if (initialSeekApplied || urlStartSec <= 0) return;
      if (video.readyState >= 1) {
        initialSeekApplied = true;
        video.currentTime = Math.max(0, urlStartSec / mp4TimeCompressionRatio);
        syncHudFrame();
      }
    }

    function getEffectiveBattleEndSec() {
      const candidates = [];
      const vDur = Number(video && video.duration) || 0;
      if (vDur > 1 && Number.isFinite(vDur)) {
        candidates.push(vDur * mp4TimeCompressionRatio);
      }
      const sumDur = Number(
        summaryHeader && (summaryHeader.durationSec ?? summaryHeader.battleDurationSec ?? summaryHeader.elapsedSec)
      ) || 0;
      if (sumDur > 3 && sumDur < 600) {
        candidates.push(sumDur);
      }
      if (SHARE_DURATION_SEC > 3 && SHARE_DURATION_SEC < 600) {
        candidates.push(SHARE_DURATION_SEC);
      }
      if (summaryHeader && Array.isArray(summaryHeader.timelineEvents)) {
        let uKoCount = 0;
        let oKoCount = 0;
        for (const ev of summaryHeader.timelineEvents) {
          const sec = Number(ev && ev.t);
          if (!Number.isFinite(sec) || sec <= 0 || sec > 600) continue;
          const tStr = String((ev && ev.type) || '').toUpperCase();
          if (tStr.includes('BATTLE_END') || tStr.includes('MATCH_END')) {
            candidates.push(sec + 0.25);
            break;
          }
          if (tStr.includes('FAINT') || tStr.includes('KO')) {
            const act = String((ev && ev.actor) || '').toUpperCase();
            if (act === 'USER' || act === 'U' || act === 'PLAYER') uKoCount++;
            else if (act === 'OPP' || act === 'OPPONENT' || act === 'O') oKoCount++;
            if (uKoCount >= 3 || oKoCount >= 3) {
              candidates.push(sec + 0.35);
              break;
            }
          }
        }
      }
      for (const f of frames) {
        const sec = (Number(f.relTimeMs) || 0) / 1000;
        if (sec <= 3 || sec > 600) continue;
        const bTxt = String((f.moveBannerText || '') + ' ' + (f.ocrMidBannerText || '')).trim();
        if (/\b(you win|good effort)\b/i.test(bTxt)) {
          candidates.push(sec);
          break;
        }
      }
      if (candidates.length === 0 && frames.length > 1) {
        const lastSec = (Number(frames[frames.length - 1].relTimeMs) || 0) / 1000;
        if (lastSec > 0 && lastSec < 600) candidates.push(lastSec);
      }
      return candidates.length > 0 ? Math.min(...candidates) : 450;
    }

    video.addEventListener('loadedmetadata', () => {
      recalcMp4TimeCompression();
      const dispDur = (video.duration || 0) * mp4TimeCompressionRatio;
      document.getElementById('time-readout').textContent = '0.0s / ' + dispDur.toFixed(1) + 's';
      buildEventChips();
      applyInitialUrlSeekIfNeeded();
    });
    video.addEventListener('seeked', () => {
      pushWatchPlaybackStateToHud(true);
      syncHudFrame();
    });

    async function loadTrace() {
      try {
        const res = await fetch(TRACE_URL);
        if (!res.ok) {
          console.error('Trace HTTP ' + res.status);
          return;
        }
        const text = await res.text();
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const rawFrames = [];
        for (const line of lines) {
          try {
            const obj = JSON.parse(line);
            if (obj.recordType === 'BATTLE_DVR_SUMMARY_HEADER') {
              summaryHeader = obj.battleSummary || null;
            } else if (typeof obj.frameIdx === 'number') {
              const relMs = Number(obj.videoElapsedMs ?? obj.relTimeMs ?? 0);
              if (!Number.isFinite(relMs) || relMs < 0 || relMs > 600000) continue;
              obj.relTimeMs = relMs;
              obj.userActiveSpecies = obj.activeUserSpecies || obj.userActiveSpecies || '';
              obj.oppActiveSpecies = obj.activeOppSpecies || obj.oppActiveSpecies || '';
              obj.userHpPct = obj.committedUserHpPct ?? obj.userHpPct ?? -1;
              obj.oppHpPct = obj.committedOppHpPct ?? obj.oppHpPct ?? -1;
              obj.userActiveIndex = obj.activeUserIdx ?? obj.userActiveIndex ?? 0;
              obj.oppActiveIndex = obj.activeOppIdx ?? obj.oppActiveIndex ?? 0;
              obj.moveBannerText = obj.ocrMidBannerText || obj.moveBannerText || '';
              obj.circleFillPct = obj.leftCircleFillPct ?? obj.circleFillPct ?? -1;
              obj.ocrTopLeftText = obj.ocrUserTopText || obj.ocrTopLeftText || '';
              obj.ocrTopRightText = obj.ocrOppTopText || obj.ocrTopRightText || '';
              obj.userSwitchClockMs = (obj.playerSwapRemainingSec || 0) * 1000;
              obj.oppSwitchClockMs = (obj.oppSwapRemainingSec || 0) * 1000;
              rawFrames.push(obj);
            }
          } catch (_) {}
        }
        const sumCeilSec = Number(
          summaryHeader && (summaryHeader.durationSec ?? summaryHeader.battleDurationSec ?? summaryHeader.elapsedSec)
        ) || 0;
        const shareCeilSec = SHARE_DURATION_SEC > 3 && SHARE_DURATION_SEC < 600 ? SHARE_DURATION_SEC : 0;
        const knownEndSec = (sumCeilSec > 3 && sumCeilSec < 600)
          ? (shareCeilSec > 0 ? Math.min(sumCeilSec, shareCeilSec) : sumCeilSec)
          : shareCeilSec;
        const maxFrameMs = knownEndSec > 3 ? (knownEndSec + 1.5) * 1000 : 600000;
        let parsed = [];
        let prevAcceptedMs = -1;
        let combatStarted = false;
        for (const f of rawFrames) {
          if (f.relTimeMs > maxFrameMs) break;
          if (prevAcceptedMs > 10000 && f.relTimeMs < prevAcceptedMs - 5000) break;
          if (f.isBattleActive === true || f.relTimeMs > 3000) combatStarted = true;
          if (combatStarted && f.isBattleActive === false) break;
          const bTxt = String(f.moveBannerText || '');
          if (f.relTimeMs > 5000 && /\b(you win|good effort)\b/i.test(bTxt)) {
            parsed.push(f);
            break;
          }
          parsed.push(f);
          prevAcceptedMs = f.relTimeMs;
        }
        if (parsed.length === 0 && rawFrames.length > 0) {
          parsed = rawFrames;
        }
        if (parsed.length > 1) {
          const spanMs = (parsed[parsed.length - 1].relTimeMs || 0) - (parsed[0].relTimeMs || 0);
          if (spanMs < 3000) {
            parsed.forEach((f, idx) => { f.relTimeMs = idx * 100; });
          }
        }
        frames = parsed;
        hasLegacyCoachTrace = Array.isArray(frames) && frames.some(isLegacyCoachFrame);
        if (!hasLegacyCoachTrace) useLegacyCoachReplay = false;
        recalcMp4TimeCompression();
        computeWatchCoachAudit();
        renderWatchCoachStrip();
        refreshLegacyCoachReplayButtonsUi();
        applyInitialUrlSeekIfNeeded();
        buildEventChips();
        syncHudFrame();
        if (typeof initClipStudioFromAudit === 'function') initClipStudioFromAudit();
      } catch (e) {
        console.error('Trace load error:', e);
      }
    }

    function watchGcdInt(a, b) {
      let x = Math.abs(Math.trunc(a)) || 1;
      let y = Math.abs(Math.trunc(b)) || 1;
      while (y !== 0) { const t = y; y = x % y; x = t; }
      return Math.max(1, x);
    }

    function getWorkerOptimalThrowTaps(uTurns, oTurns, maxCount = 2) {
      const M = Math.max(1, Number(uTurns) || 2);
      const N = Math.max(1, Number(oTurns) || 2);
      if (M === N) return [];
      let minUnav = N - 1;
      for (let kc = 1; kc <= N; kc++) {
        const rc = (kc * M) % N;
        const fc = (N - 1 - rc) % N;
        if (fc < minUnav) minUnav = fc;
      }
      const out = [];
      for (let k = 1; k <= N * 3 && out.length < maxCount; k++) {
        const r = (k * M) % N;
        const fc = (N - 1 - r) % N;
        if (fc === minUnav) out.push(k);
      }
      return out;
    }

    const WATCH_BLIND_SPEC = { isBlindSlot: true, name: '__BLIND__', code: '???', isShadow: false, meta: { types: ['normal'] } };
    const WATCH_PRIOR_WEIGHTS = [0.3, 0.24, 0.19, 0.15, 0.12];
    const WATCH_CHECK_TYPES = ['water', 'fire', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

    function normWatchCoachLg(rawLg) {
      const u = String(rawLg || SHARE_LEAGUE || 'GREAT LEAGUE').toUpperCase();
      if (u.includes('MEGA')) return 'MEGA MASTER LEAGUE';
      if (u.includes('ULTRA') || u.includes('2500') || u.includes('CAULDRON')) return 'ULTRA LEAGUE';
      if (u.includes('MASTER') || u.includes('10000')) return 'MASTER LEAGUE';
      if (u.includes('LITTLE') || u.includes('500')) return 'LITTLE LEAGUE';
      return 'GREAT LEAGUE';
    }

    function applyWatchMoveBuffStages(mvName, shielded, selfAtk, selfDef, selfIdx, oppAtk, oppDef, oppIdx) {
      const k = String(mvName || '').replace(/\*/g, '').trim().toLowerCase();
      const row = PVP_DB && PVP_DB.moveBuffs ? (PVP_DB.moveBuffs[k] || PVP_DB.moveBuffs[k.replace(/-/g, ' ')]) : null;
      if (!Array.isArray(row) || Number(row[0] || 0) < 0.99) return;
      const sa = Number(row[1] || 0), sd = Number(row[2] || 0), oa = Number(row[3] || 0), od = Number(row[4] || 0);
      if (sa) selfAtk[selfIdx] = Math.max(-4, Math.min(4, (selfAtk[selfIdx] || 0) + sa));
      if (sd) selfDef[selfIdx] = Math.max(-4, Math.min(4, (selfDef[selfIdx] || 0) + sd));
      if (oa) oppAtk[oppIdx] = Math.max(-4, Math.min(4, (oppAtk[oppIdx] || 0) + oa));
      if (od) oppDef[oppIdx] = Math.max(-4, Math.min(4, (oppDef[oppIdx] || 0) + od));
    }

    function estWatchOppShieldProb(dmgPct, defHpPct, defSh, isBait, oppEReady) {
      if (defSh <= 0) return 0;
      const pol = (LIVE_COACH_MODEL && LIVE_COACH_MODEL.oppShieldPolicy) || {};
      const pw = pol.weights || {};
      const z = (Number(pol.bias) || -1.2273) +
        (Number(pw.dmgFracOfHp) || 0.55) * Math.max(0, Math.min(2, dmgPct / Math.max(10, defHpPct))) +
        (Number(pw.rawDmgFrac) || 0.36) * Math.max(0, Math.min(1, dmgPct / 100)) +
        (Number(pw.isLethal) || 0.76) * (dmgPct >= defHpPct - 3 ? 1 : 0) +
        (Number(pw.has2Shields) || 0.21) * (defSh >= 2 ? 1 : 0) +
        (Number(pw.isBaitMove) || -0.45) * (isBait ? 1 : 0) +
        (Number(pw.oppEnergyReady) || 0.26) * (oppEReady ? 1 : 0);
      return Math.max(0.05, Math.min(0.95, 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))))));
    }

    function selectWatchCorrelatedPriors(revealedSpecs, metaPriors, leagueStr) {
      const lgK = normWatchCoachLg(leagueStr);
      const co = LIVE_COACH_MODEL && LIVE_COACH_MODEL.backlineCoOccurrence && LIVE_COACH_MODEL.backlineCoOccurrence[lgK];
      const revKeys = (revealedSpecs || []).map(p => cleanBaseSpeciesKey(p.name)).filter(Boolean);
      const empBoost = new Map();
      const extraPool = [...(metaPriors || [])];
      if (co && revealedSpecs && revealedSpecs.length > 0) {
        const lRaw = String(revealedSpecs[0].name || '').trim().toLowerCase();
        const lList = (co.byLead && co.byLead[lRaw]) || [];
        for (const e of lList) {
          const k = cleanBaseSpeciesKey(e.sp);
          if (k && !revKeys.includes(k)) {
            empBoost.set(k, Math.max(empBoost.get(k) || 0, Number(e.w || 0) * 260));
            if (!extraPool.some(m => cleanBaseSpeciesKey(m.name) === k)) {
              const mMeta = lookupSpeciesMeta(e.sp, lgK);
              extraPool.push({ name: e.sp, isShadow: /^Shadow\s+/i.test(e.sp), fastMove: mMeta.fastMove, fastTurns: mMeta.fastTurns, fastEnergy: lookupFastStats(mMeta.fastMove, mMeta.fastTurns).energy, c1: mMeta.c1, c2: mMeta.c2, c3: mMeta.c3, meta: mMeta });
            }
          }
        }
        if (revealedSpecs.length >= 2) {
          const pRaw = lRaw + '|' + String(revealedSpecs[1].name || '').trim().toLowerCase();
          const pList = (co.byPair && co.byPair[pRaw]) || [];
          for (const e of pList) {
            const k = cleanBaseSpeciesKey(e.sp);
            if (k && !revKeys.includes(k)) {
              empBoost.set(k, Math.max(empBoost.get(k) || 0, Number(e.w || 0) * 340));
              if (!extraPool.some(m => cleanBaseSpeciesKey(m.name) === k)) {
                const mMeta = lookupSpeciesMeta(e.sp, lgK);
                extraPool.push({ name: e.sp, isShadow: /^Shadow\s+/i.test(e.sp), fastMove: mMeta.fastMove, fastTurns: mMeta.fastTurns, fastEnergy: lookupFastStats(mMeta.fastMove, mMeta.fastTurns).energy, c1: mMeta.c1, c2: mMeta.c2, c3: mMeta.c3, meta: mMeta });
              }
            }
          }
        }
      }
      const candidates = extraPool.filter(m => !revKeys.includes(cleanBaseSpeciesKey(m.name)));
      if (candidates.length <= 1 || !revealedSpecs.length) return candidates.slice(0, 5);
      const leadTypes = (revealedSpecs[0] && revealedSpecs[0].meta && revealedSpecs[0].meta.types) || ['normal'];
      const swapTypes = (revealedSpecs.length >= 2 && revealedSpecs[1] && revealedSpecs[1].meta && revealedSpecs[1].meta.types) || null;
      const leadWeak = WATCH_CHECK_TYPES.filter(t => getTypeEff(t, leadTypes) >= 1.59);
      const swapWeak = swapTypes ? WATCH_CHECK_TYPES.filter(t => getTypeEff(t, swapTypes) >= 1.59) : [];
      return candidates
        .map((c, idx) => {
          const cTypes = (c && c.meta && c.meta.types) || ['normal'];
          let score = (candidates.length - idx) * 8 + (empBoost.get(cleanBaseSpeciesKey(c.name)) || 0);
          if (String(cTypes[0] || '').toLowerCase() !== String(leadTypes[0] || '').toLowerCase()) score += 28;
          const covLead = leadWeak.filter(wt => getTypeEff(wt, cTypes) <= 0.63).length;
          score += Math.min(84, covLead * 42);
          if (swapTypes) {
            if (String(cTypes[0] || '').toLowerCase() !== String(swapTypes[0] || '').toLowerCase()) score += 14;
            const covSwap = swapWeak.filter(wt => getTypeEff(wt, cTypes) <= 0.63).length;
            score += Math.min(48, covSwap * 24);
          }
          return { c, idx, score };
        })
        .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
        .slice(0, 5)
        .map(x => x.c);
    }

    function calcWatchMatchupBr(uSpec, oSpec, uSh, oSh) {
      if (!uSpec || !oSpec || uSpec.isBlindSlot || oSpec.isBlindSlot) return 500;
      const uFast = lookupFastStats(uSpec.fastMove, uSpec.fastTurns);
      const oFast = lookupFastStats(oSpec.fastMove, oSpec.fastTurns);
      const uFastEff = getTypeEff(uFast.type, oSpec.meta.types);
      const oFastEff = getTypeEff(oFast.type, uSpec.meta.types);
      const uC1 = calcChargedDmgPct(uSpec.meta, oSpec.meta, uSpec.c1, uSpec.isShadow, oSpec.isShadow, 0, 0).pct;
      const uC2 = calcChargedDmgPct(uSpec.meta, oSpec.meta, uSpec.c2, uSpec.isShadow, oSpec.isShadow, 0, 0).pct;
      const oC1 = calcChargedDmgPct(oSpec.meta, uSpec.meta, oSpec.c1, oSpec.isShadow, uSpec.isShadow, 0, 0).pct;
      const oC2 = calcChargedDmgPct(oSpec.meta, uSpec.meta, oSpec.c2, oSpec.isShadow, uSpec.isShadow, 0, 0).pct;
      const uBest = Math.max(uC1, uC2);
      const oBest = Math.max(oC1, oC2);
      const uEpt = uFast.energy / Math.max(1, uFast.turns);
      const oEpt = oFast.energy / Math.max(1, oFast.turns);
      const avgSh = (uSh + oSh) * 0.5;
      const cWeight = avgSh <= 0.5 ? 1.8 : avgSh <= 1.5 ? 1.3 : 0.85;
      const fWeight = avgSh <= 0.5 ? 95 : avgSh <= 1.5 ? 120 : 155;
      const shBias = (uSh - oSh) * (85 + 0.65 * ((uBest + oBest) * 0.5));
      const delta = (uBest * (uEpt / 3.5) - oBest * (oEpt / 3.5)) * cWeight + (uFastEff - oFastEff) * fWeight + shBias;
      return Math.max(150, Math.min(850, Math.round(500 + delta)));
    }

    function estWatchTurnsToKo(defHp, fastDmg, fastTurns, fastE, curE, cheapE, bestChg, defSh) {
      const sFD = Math.max(0.7, fastDmg);
      const tF = Math.ceil(Math.max(1, defHp) / sFD) * Math.max(1, fastTurns);
      const fN = curE >= cheapE ? 0 : Math.ceil((cheapE - curE) / Math.max(1, fastE));
      const fPer = Math.ceil(cheapE / Math.max(1, fastE));
      let tC = fN * Math.max(1, fastTurns) + defSh * fPer * Math.max(1, fastTurns) + 1;
      if (bestChg < defHp * 0.65) tC += Math.ceil(Math.max(0, defHp - bestChg) / sFD) * Math.max(1, fastTurns);
      return Math.max(1, Math.min(120, Math.min(tF, tC)));
    }

    function evalWatchStateWinProb(uSpecs, oppPoolSpecs, st) {
      const uAlive = [0, 1, 2].filter(i => i < uSpecs.length && (st.uHp[i] || 0) > 0);
      const oAlive = [0, 1, 2].filter(i => i < oppPoolSpecs.length && (st.oHp[i] || 0) > 0);
      if (uAlive.length === 0) return 0.02;
      if (oAlive.length === 0) return 0.98;
      const uIdx = uAlive.includes(st.uIdx) ? st.uIdx : uAlive[0];
      const oIdx = oAlive.includes(st.oIdx) ? st.oIdx : oAlive[0];
      const uSp = uSpecs[uIdx], oSp = oppPoolSpecs[oIdx];
      const uSh = Math.max(0, Math.min(2, Number(st.uSh ?? 0)));
      const oSh = Math.max(0, Math.min(2, Number(st.oSh ?? 0)));
      const uAtkStg = (st.uAtkStg && st.uAtkStg[uIdx]) || 0, uDefStg = (st.uDefStg && st.uDefStg[uIdx]) || 0;
      const oAtkStg = (st.oAtkStg && st.oAtkStg[oIdx]) || 0, oDefStg = (st.oDefStg && st.oDefStg[oIdx]) || 0;
      const stRatio = (stageMult(uAtkStg) * stageMult(uDefStg)) / Math.max(0.1, stageMult(oAtkStg) * stageMult(oDefStg));
      const buffStageNet = Math.max(-1.8, Math.min(1.8, Math.log(Math.max(0.15, stRatio))));
      const baseBr = calcWatchMatchupBr(uSp, oSp, uSh, oSh);
      const actBr = Math.max(150, Math.min(850, baseBr + buffStageNet * 180));
      const uHpAct = Math.max(1, Math.min(100, st.uHp[uIdx] || 100));
      const oHpAct = Math.max(1, Math.min(100, st.oHp[oIdx] || 100));
      const uHpF = Math.max(0.04, Math.min(1, uHpAct / 100));
      const oHpF = Math.max(0.04, Math.min(1, oHpAct / 100));
      const isBlind = Boolean(uSp.isBlindSlot || oSp.isBlindSlot);
      const uCheapE = isBlind ? 45 : Math.min(lookupChargedStats(uSp.c1, uSp.meta.types[0]).energy || 45, lookupChargedStats(uSp.c2, uSp.meta.types[0]).energy || 55);
      const oCheapE = isBlind ? 45 : Math.min(lookupChargedStats(oSp.c1, oSp.meta.types[0]).energy || 45, lookupChargedStats(oSp.c2, oSp.meta.types[0]).energy || 55);
      const uEAct = st.uE[uIdx] || 0, oEAct = st.oE[oIdx] || 0;
      let uRdy = Math.min(2, uEAct / Math.max(35, uCheapE));
      let oRdy = Math.min(2, oEAct / Math.max(35, oCheapE));
      if (uHpAct < 15 && uEAct < uCheapE) uRdy *= 0.35;
      if (oHpAct < 15 && oEAct < oCheapE) oRdy *= 0.35;
      const cmpB = (!isBlind && uEAct >= uCheapE && oEAct >= oCheapE) ? ((uSp.meta.effAtk >= oSp.meta.effAtk) ? 0.25 : -0.25) : 0;
      const activeEnergyReady = Math.max(-2.2, Math.min(2.2, uRdy - oRdy + cmpB));

      const aliveTot = uAlive.length + oAlive.length, shD = uSh - oSh;
      const shieldLead = aliveTot >= 5 ? shD : 0, shieldMid = (aliveTot >= 3 && aliveTot <= 4) ? shD : 0, shieldEnd = aliveTot <= 2 ? shD : 0;
      const aliveDiff = uAlive.length - oAlive.length;
      const uTotHp = uAlive.reduce((a, i) => a + Math.max(0, st.uHp[i] || 0), 0);
      const oTotHp = oAlive.reduce((a, i) => a + Math.max(0, st.oHp[i] || 0), 0);
      const totalHpDiff = (uTotHp - oTotHp) / 100;

      const bUSh = Math.min(1, uSh), bOSh = Math.min(1, oSh);
      const pairScore = (ui, oi) => {
        const bR = calcWatchMatchupBr(uSpecs[ui], oppPoolSpecs[oi], bUSh, bOSh);
        const hpS = (((st.uHp[ui] || 100) / 100) * 0.5 + 0.5) - (((st.oHp[oi] || 100) / 100) * 0.5 + 0.5);
        return bR + hpS * 70 + ((st.uE[ui] || 0) - (st.oE[oi] || 0)) * 0.45;
      };
      const oBench = oAlive.filter(oi => oi !== oIdx);
      let backAvg = actBr;
      if (oBench.length > 0) {
        const sScores = [];
        for (const oi of oBench) {
          const ans = uAlive.map(ui => pairScore(ui, oi));
          const bestA = Math.max(...ans), worstA = Math.min(...ans), avgA = ans.reduce((a, b) => a + b, 0) / ans.length;
          sScores.push(st.uSwSec <= st.oSwSec + 4 ? (0.62 * bestA + 0.38 * avgA) : (0.35 * bestA + 0.65 * worstA));
        }
        backAvg = sScores.reduce((a, b) => a + b, 0) / sScores.length;
      } else {
        const uBench = uAlive.filter(ui => ui !== uIdx);
        if (uBench.length > 0) {
          const ans = uBench.map(ui => pairScore(ui, oIdx));
          backAvg = 0.65 * Math.max(...ans) + 0.35 * (ans.reduce((a, b) => a + b, 0) / ans.length);
        }
      }
      const backlineAlign = (backAvg - 500) / 100;
      let swapLock = 0;
      if (st.uSwSec > 5 && actBr < 460 && uAlive.length > 1) swapLock -= Math.min(1, (460 - actBr) / 160) * Math.min(1, st.uSwSec / 35);
      if (st.oSwSec > 5 && actBr > 540 && oAlive.length > 1) swapLock += Math.min(1, (actBr - 540) / 160) * Math.min(1, st.oSwSec / 35);

      let koRace = 0;
      if (!isBlind) {
        const uFD = Math.max(0.7, (calcFastDmgPct(uSp.meta, oSp.meta, uSp.fastMove, uSp.isShadow, oSp.isShadow) * stageMult(uAtkStg)) / stageMult(oDefStg));
        const oFD = Math.max(0.7, (calcFastDmgPct(oSp.meta, uSp.meta, oSp.fastMove, oSp.isShadow, uSp.isShadow) * stageMult(oAtkStg)) / stageMult(uDefStg));
        const uHang = Boolean(st.uMorpekoHangry && st.uMorpekoHangry[uIdx]);
        const oHang = Boolean(st.oMorpekoHangry && st.oMorpekoHangry[oIdx]);
        const uBest = Math.max(40, calcChargedDmgPct(uSp.meta, oSp.meta, uSp.c1, uSp.isShadow, oSp.isShadow, uAtkStg, oDefStg, 4, uHang).pct, uSp.c2 ? calcChargedDmgPct(uSp.meta, oSp.meta, uSp.c2, uSp.isShadow, oSp.isShadow, uAtkStg, oDefStg, 4, uHang).pct : 0);
        const oBest = Math.max(40, calcChargedDmgPct(oSp.meta, uSp.meta, oSp.c1, oSp.isShadow, uSp.isShadow, oAtkStg, uDefStg, 4, oHang).pct, oSp.c2 ? calcChargedDmgPct(oSp.meta, uSp.meta, oSp.c2, oSp.isShadow, uSp.isShadow, oAtkStg, uDefStg, 4, oHang).pct : 0);
        const uTK = estWatchTurnsToKo(oHpAct, uFD, uSp.fastTurns || 2, uSp.fastEnergy || 7, uEAct, uCheapE, uBest, oSh);
        const oTK = estWatchTurnsToKo(uHpAct, oFD, oSp.fastTurns || 2, oSp.fastEnergy || 7, oEAct, oCheapE, oBest, uSh);
        koRace = (oTK - uTK) / Math.max(1, oTK + uTK);
      }
      const uBenchE = uAlive.filter(ui => ui !== uIdx).reduce((a, ui) => a + (st.uE[ui] || 0), 0);
      const oBenchE = oAlive.filter(oi => oi !== oIdx).reduce((a, oi) => a + (st.oE[oi] || 0), 0);
      const benchBankedEnergy = Math.max(-2, Math.min(2, (uBenchE - oBenchE) / 100));
      const switchAdvantage = (st.oSwSec > 5 && actBr > 530 && uAlive.length >= 2) ? 1 : ((st.uSwSec > 5 && actBr < 470 && oAlive.length >= 2) ? -1 : 0);

      const m = LIVE_COACH_MODEL || {};
      const w = m.winProbWeights || {};
      const cal = (m.leagueCalibration && m.leagueCalibration[normWatchCoachLg()]) || { scale: 1, bias: 0 };
      const z = (w.bias || 0) +
        (w.activeBr ?? 0.1) * ((actBr - 500) / 100) +
        (w.activeHp ?? 0.5167) * (uHpF - oHpF) +
        (w.activeEnergyReady ?? 0.3957) * activeEnergyReady +
        (w.shieldLead ?? 0.1848) * shieldLead +
        (w.shieldMid ?? 0.3351) * shieldMid +
        (w.shieldEnd ?? 0.6284) * shieldEnd +
        (w.aliveDiff ?? 0.837) * aliveDiff +
        (w.totalHpDiff ?? 0.5476) * totalHpDiff +
        (w.backlineAlign ?? 0.15) * backlineAlign +
        (w.swapLock ?? 0.3388) * swapLock +
        (w.buffStageNet ?? 0.448) * buffStageNet +
        (w.koRace ?? 0.35) * koRace +
        (w.benchBankedEnergy ?? 0.2057) * benchBankedEnergy +
        (w.switchAdvantage ?? 0.1272) * switchAdvantage;
      const zCal = Math.max(-18, Math.min(18, z * (cal.scale || 1) + (cal.bias || 0)));
      return Number(Math.max(0.02, Math.min(0.98, 1 / (1 + Math.exp(-zCal)))).toFixed(4));
    }

    function buildWatchEnsembleScenarios(oSpecs, revOpp, metaPriors, leagueStr, maxScen) {
      const fullPool = oSpecs.length >= 3 ? oSpecs.slice(0, 3) : [...oSpecs, ...metaPriors.slice(0, Math.max(0, 3 - oSpecs.length))];
      if (revOpp >= 3 || oSpecs.length < 2 || !metaPriors.length) {
        return { actualPool: fullPool, scenarios: [{ oppPool: fullPool, weight: 1, isHind: true }] };
      }
      const pref = oSpecs.slice(0, Math.max(1, revOpp));
      const candP = selectWatchCorrelatedPriors(pref, metaPriors, leagueStr).slice(0, maxScen || 4);
      if (!candP.length) return { actualPool: fullPool, scenarios: [{ oppPool: fullPool, weight: 1, isHind: true }] };
      let wTot = 0;
      const scens = candP.map((p3, pi) => {
        const p2 = candP[(pi + 1) % candP.length] || p3;
        const wt = WATCH_PRIOR_WEIGHTS[pi] ?? 0.12;
        wTot += wt;
        return { oppPool: pref.length === 1 ? [pref[0], p2, p3] : [pref[0], pref[1], p3], weight: wt, isHind: false };
      });
      for (const s of scens) s.weight /= Math.max(0.01, wTot);
      return { actualPool: fullPool, scenarios: scens };
    }

    function rolloutWatchScenarioOneTurn(uSpecs, oppPool, startSt, maxTurns, policyMode, sampleEvery, captureMilestones, baseStartSec) {
      let uIdx = Math.max(0, Math.min(uSpecs.length - 1, Number(startSt.uIdx) || 0));
      let oIdx = Math.max(0, Math.min(oppPool.length - 1, Number(startSt.oIdx) || 0));
      const uHpF = [0, 1, 2].map(i => (i < uSpecs.length ? Math.max(0, Number(startSt.uHp && startSt.uHp[i] !== undefined ? startSt.uHp[i] : 100)) : 0));
      const oHpF = [0, 1, 2].map(i => (i < oppPool.length ? Math.max(0, Number(startSt.oHp && startSt.oHp[i] !== undefined ? startSt.oHp[i] : 100)) : 0));
      const uEF = [0, 1, 2].map(i => (uHpF[i] > 0 ? Math.max(0, Number(startSt.uE && startSt.uE[i] !== undefined ? startSt.uE[i] : 0)) : 0));
      const oEF = [0, 1, 2].map(i => (oHpF[i] > 0 ? Math.max(0, Number(startSt.oE && startSt.oE[i] !== undefined ? startSt.oE[i] : 0)) : 0));
      const uAtkStg = [0, 1, 2].map(i => (startSt.uAtkStg && startSt.uAtkStg[i]) || 0);
      const uDefStg = [0, 1, 2].map(i => (startSt.uDefStg && startSt.uDefStg[i]) || 0);
      const oAtkStg = [0, 1, 2].map(i => (startSt.oAtkStg && startSt.oAtkStg[i]) || 0);
      const oDefStg = [0, 1, 2].map(i => (startSt.oDefStg && startSt.oDefStg[i]) || 0);
      const uHangry = [0, 1, 2].map(i => Boolean(startSt.uMorpekoHangry && startSt.uMorpekoHangry[i]));
      const oHangry = [0, 1, 2].map(i => Boolean(startSt.oMorpekoHangry && startSt.oMorpekoHangry[i]));
      let uSh = Math.max(0, Math.min(2, Number(startSt.uSh ?? 2)));
      let oSh = Math.max(0, Math.min(2, Number(startSt.oSh ?? 2)));
      let uSwT = Math.round((Number(startSt.uSwSec) || 0) * 2);
      let oSwT = Math.round((Number(startSt.oSwSec) || 0) * 2);
      let uCd = Number(startSt.uCd) || 0, oCd = Number(startSt.oCd) || 0;
      const cntA = (arr, ln) => { let c = 0; for (let i = 0; i < ln; i++) if (arr[i] > 0) c++; return c; };
      const pickReplU = (exc) => { const al = [0, 1, 2].filter(i => i !== exc && i < uSpecs.length && uHpF[i] > 0); if (!al.length) return exc; let b = al[0], br = -1; for (const i of al) { const r = calcWatchMatchupBr(uSpecs[i], oppPool[oIdx], uSh, oSh); if (r > br) { br = r; b = i; } } return b; };
      const pickReplO = (exc) => { const al = [0, 1, 2].filter(i => i !== exc && i < oppPool.length && oHpF[i] > 0); if (!al.length) return exc; let b = al[0], lr = 9999; for (const i of al) { const r = calcWatchMatchupBr(uSpecs[uIdx], oppPool[i], uSh, oSh); if (r < lr) { lr = r; b = i; } } return b; };
      const snap = () => ({ uIdx, oIdx, uHp: uHpF.map(x => Math.round(x)), oHp: oHpF.map(x => Math.round(x)), uE: uEF.map(x => Math.round(x)), oE: oEF.map(x => Math.round(x)), uSh, oSh, uSwSec: Math.max(0, Math.round(uSwT / 2)), oSwSec: Math.max(0, Math.round(oSwT / 2)), uAtkStg: [...uAtkStg], uDefStg: [...uDefStg], oAtkStg: [...oAtkStg], oDefStg: [...oDefStg], uMorpekoHangry: [...uHangry], oMorpekoHangry: [...oHangry], uCd, oCd });
      if (uHpF[uIdx] <= 0) uIdx = pickReplU(uIdx);
      if (oHpF[oIdx] <= 0) oIdx = ([0, 1, 2].find(i => i < oppPool.length && oHpF[i] > 0) ?? oIdx);
      const samples = [];
      const milestones = [];
      let endgameLogged = false;
      let chargedThrowsTotal = 0;
      const startSecW = Number(baseStartSec) || 0;
      const pushMs = (m) => {
        if (!captureMilestones) return;
        if (m.kind === 'ENDGAME_1V1') { if (!endgameLogged && milestones.length < 12) { milestones.push(m); endgameLogged = true; } return; }
        if (milestones.length < 11) milestones.push(m);
      };
      const estSecAt = (t) => Number((startSecW + t * 0.5 + chargedThrowsTotal * 4.5).toFixed(1));
      const oppProf = (LIVE_COACH_MODEL && LIVE_COACH_MODEL.oppStrategyProfile) || {};
      const shThresh = policyMode === 'strict_minimax' ? 0.36 : policyMode === 'aggressive_shield' ? 0.34 : 0.62;
      const turnCap = Math.min(480, Math.max(20, Number(maxTurns) || 480));
      let endTurn = 1;
      for (let turn = 1; turn <= turnCap; turn++) {
        endTurn = turn;
        const uAlPre = cntA(uHpF, uSpecs.length), oAlPre = cntA(oHpF, oppPool.length);
        if (uAlPre === 0 || oAlPre === 0) {
          const wp = oAlPre === 0 ? 0.99 : 0.01;
          samples.push({ stepTurn: turn, prob: wp });
          return { endState: snap(), endProb: wp, samples, milestones, turnCount: turn, estFinishSec: estSecAt(turn), winnerSide: oAlPre === 0 ? 'user' : 'opp', finalUShields: uSh, finalOShields: oSh };
        }
        if (captureMilestones && uAlPre === 1 && oAlPre === 1 && !endgameLogged) {
          pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'ENDGAME_1V1', actor: 'user', subject: (uSpecs[uIdx] || uSpecs[0]).name, target: (oppPool[oIdx] || oppPool[0]).name, moveName: '', subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
        }
        if (uSwT > 0) uSwT--; if (oSwT > 0) oSwT--;
        const uS = uSpecs[uIdx] || uSpecs[0], oS = oppPool[oIdx] || oppPool[0];
        if (uCd <= 0) uCd = Math.max(1, uS.fastTurns || 2);
        if (oCd <= 0) oCd = Math.max(1, oS.fastTurns || 2);
        uCd--; oCd--;
        if (uCd === 0 && uHpF[uIdx] > 0 && oHpF[oIdx] > 0) {
          const fd = Math.max(0.6, (calcFastDmgPct(uS.meta, oS.meta, uS.fastMove, uS.isShadow, oS.isShadow) * stageMult(uAtkStg[uIdx])) / stageMult(oDefStg[oIdx]));
          oHpF[oIdx] = Math.max(0, oHpF[oIdx] - fd);
          uEF[uIdx] = Math.min(100, uEF[uIdx] + (uS.fastEnergy || 7));
          if (oHpF[oIdx] <= 0) pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'user', subject: uS.name, target: oS.name, moveName: 'Fast Move', subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
        }
        if (oCd === 0 && oHpF[oIdx] > 0 && uHpF[uIdx] > 0) {
          const fd = Math.max(0.6, (calcFastDmgPct(oS.meta, uS.meta, oS.fastMove, oS.isShadow, uS.isShadow) * stageMult(oAtkStg[oIdx])) / stageMult(uDefStg[uIdx]));
          uHpF[uIdx] = Math.max(0, uHpF[uIdx] - fd);
          oEF[oIdx] = Math.min(100, oEF[oIdx] + (oS.fastEnergy || 7));
          if (uHpF[uIdx] <= 0) pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'opp', subject: oS.name, target: uS.name, moveName: 'Fast Move', subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(oEF[oIdx]) });
        }
        let evStep = false;
        if (uHpF[uIdx] <= 0 && oHpF[oIdx] > 0) { uEF[uIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uHangry[uIdx] = false; uCd = 0; uIdx = pickReplU(uIdx); evStep = true; }
        else if (oHpF[oIdx] <= 0 && uHpF[uIdx] > 0) { oEF[oIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oHangry[oIdx] = false; oCd = 0; oIdx = pickReplO(oIdx); evStep = true; }
        else if (uHpF[uIdx] <= 0 && oHpF[oIdx] <= 0) { uEF[uIdx] = 0; oEF[oIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uHangry[uIdx] = false; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oHangry[oIdx] = false; uCd = 0; oCd = 0; uIdx = pickReplU(uIdx); oIdx = pickReplO(oIdx); evStep = true; }
        if (cntA(uHpF, uSpecs.length) === 0 || cntA(oHpF, oppPool.length) === 0) {
          const isW = cntA(oHpF, oppPool.length) === 0;
          const wp = isW ? 0.99 : 0.01;
          samples.push({ stepTurn: turn, prob: wp });
          return { endState: snap(), endProb: wp, samples, milestones, turnCount: turn, estFinishSec: estSecAt(turn), winnerSide: isW ? 'user' : 'opp', finalUShields: uSh, finalOShields: oSh };
        }
        const curB = calcWatchMatchupBr(uSpecs[uIdx], oppPool[oIdx], uSh, oSh);
        if (uSwT <= 0 && curB < 385 && cntA(uHpF, uSpecs.length) > 1 && uCd === 0) {
          const bu = pickReplU(uIdx);
          if (bu !== uIdx && calcWatchMatchupBr(uSpecs[bu], oppPool[oIdx], uSh, oSh) >= curB + 95) {
            uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uHangry[uIdx] = false; uIdx = bu; uSwT = 90; uCd = 0; evStep = true;
            pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SWAP_LOCK', actor: 'user', subject: uSpecs[uIdx].name, target: oppPool[oIdx].name, moveName: '', subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
          }
        } else if (oSwT <= 0 && curB > 615 && cntA(oHpF, oppPool.length) > 1 && oCd === 0) {
          const bo = pickReplO(oIdx);
          if (bo !== oIdx && calcWatchMatchupBr(uSpecs[uIdx], oppPool[bo], uSh, oSh) <= curB - (oppProf.counterSwapBrDropMedian || 96)) {
            oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oHangry[oIdx] = false; oIdx = bo; oSwT = 90; oCd = 0; evStep = true;
            pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SWAP_LOCK', actor: 'opp', subject: oppPool[oIdx].name, target: uSpecs[uIdx].name, moveName: '', subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: Math.round(uHpF[uIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(oEF[oIdx]) });
          }
        }
        const uAct = uSpecs[uIdx] || uSpecs[0], oAct = oppPool[oIdx] || oppPool[0];
        const uCh = Math.min(...[uAct.c1, uAct.c2].filter(Boolean).map(m => lookupChargedStats(m, uAct.meta.types[0]).energy || 45), 55);
        const oCh = Math.min(...[oAct.c1, oAct.c2].filter(Boolean).map(m => lookupChargedStats(m, oAct.meta.types[0]).energy || 45), 55);
        const fastKOs = Math.ceil(oHpF[oIdx] / Math.max(0.7, (calcFastDmgPct(uAct.meta, oAct.meta, uAct.fastMove, uAct.isShadow, oAct.isShadow) * stageMult(uAtkStg[uIdx])) / stageMult(oDefStg[oIdx]))) <= 2 && uHpF[uIdx] > 18 && oEF[oIdx] < oCh && uEF[uIdx] < 85;
        const uR = !fastKOs && uCd === 0 && uEF[uIdx] >= uCh && uHpF[uIdx] > 0 && oHpF[oIdx] > 0;
        const oR = oCd === 0 && oEF[oIdx] >= oCh && uHpF[uIdx] > 0 && oHpF[oIdx] > 0;
        const fireChg = (isUsr) => {
          const aS = isUsr ? uSpecs[uIdx] : oppPool[oIdx], dS = isUsr ? oppPool[oIdx] : uSpecs[uIdx];
          const aE = isUsr ? uEF[uIdx] : oEF[oIdx], aAtk = isUsr ? uAtkStg[uIdx] : oAtkStg[oIdx], dDef = isUsr ? oDefStg[oIdx] : uDefStg[uIdx];
          const aHang = isUsr ? uHangry[uIdx] : oHangry[oIdx];
          const defSh = isUsr ? oSh : uSh, defHp = isUsr ? oHpF[oIdx] : uHpF[uIdx];
          const aff = [aS.c1, aS.c2, aS.c3].filter(Boolean).map(mv => ({ mv, c: Math.max(35, Math.min(100, lookupChargedStats(mv, aS.meta.types[0]).energy || 45)), d: calcChargedDmgPct(aS.meta, dS.meta, mv, aS.isShadow, dS.isShadow, aAtk, dDef, 4, aHang).pct })).filter(x => x.c <= aE + 0.01).sort((a, b) => b.d - a.d);
          if (!aff.length) return;
          chargedThrowsTotal++;
          let picked = aff[0];
          if (aff.length >= 2 && defSh > 0) {
            const chp = [...aff].sort((a, b) => a.c - b.c)[0];
            if (chp.c < picked.c && (policyMode === 'aggressive_shield' ? (oppProf.baitRateWithShields || 0.75) >= 0.5 : (oppProf.baitRateWithShields || 0.75) >= 0.72)) picked = chp;
          } else if (defSh === 0 && picked.d >= defHp) { const lth = aff.filter(x => x.d >= defHp).sort((a, b) => a.c - b.c)[0]; if (lth) picked = lth; }
          const isBait = aff.length >= 2 && picked.c <= Math.min(...aff.map(x => x.c)) && picked.d < 48;
          if (isUsr) {
            uEF[uIdx] = Math.max(0, uEF[uIdx] - picked.c);
            const didSh = oSh > 0 && (policyMode === 'strict_minimax' ? (picked.d >= oHpF[oIdx] || picked.d >= 44) : (estWatchOppShieldProb(picked.d, oHpF[oIdx], oSh, isBait, oEF[oIdx] >= oCh) >= shThresh || picked.d >= oHpF[oIdx] * 0.85));
            applyWatchMoveBuffStages(picked.mv, didSh, uAtkStg, uDefStg, uIdx, oAtkStg, oDefStg, oIdx);
            if (isMorpekoSpecies(aS.name)) uHangry[uIdx] = !uHangry[uIdx];
            if (didSh) {
              oSh = Math.max(0, oSh - 1); oHpF[oIdx] = Math.max(1, oHpF[oIdx] - 1);
              pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_USE', actor: 'opp', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: Math.round(uHpF[uIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
            } else {
              const hadSh = oSh > 0;
              oHpF[oIdx] = Math.max(0, oHpF[oIdx] - picked.d);
              if (oHpF[oIdx] <= 0) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'user', subject: aS.name, target: dS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
                oEF[oIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oHangry[oIdx] = false; oCd = 0; oIdx = pickReplO(oIdx);
              } else if (hadSh && picked.d >= 25) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_SAVE', actor: 'opp', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: Math.round(uHpF[uIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
              }
            }
          } else {
            oEF[oIdx] = Math.max(0, oEF[oIdx] - picked.c);
            const didSh = uSh > 0 && (picked.d >= uHpF[uIdx] || picked.d >= 44 || estWatchOppShieldProb(picked.d, uHpF[uIdx], uSh, isBait, uEF[uIdx] >= uCh) >= shThresh);
            applyWatchMoveBuffStages(picked.mv, didSh, oAtkStg, oDefStg, oIdx, uAtkStg, uDefStg, uIdx);
            if (isMorpekoSpecies(aS.name)) oHangry[oIdx] = !oHangry[oIdx];
            if (didSh) {
              uSh = Math.max(0, uSh - 1); uHpF[uIdx] = Math.max(1, uHpF[uIdx] - 1);
              pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_USE', actor: 'user', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
            } else {
              const hadSh = uSh > 0;
              uHpF[uIdx] = Math.max(0, uHpF[uIdx] - picked.d);
              if (uHpF[uIdx] <= 0) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'opp', subject: aS.name, target: dS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(oEF[oIdx]) });
                uEF[uIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uHangry[uIdx] = false; uCd = 0; uIdx = pickReplU(uIdx);
              } else if (hadSh && picked.d >= 25) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_SAVE', actor: 'user', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
              }
            }
          }
          evStep = true;
        };
        if (uR && oR) {
          if (uAct.meta.effAtk >= oAct.meta.effAtk) { fireChg(true); if (uHpF[uIdx] > 0 && oHpF[oIdx] > 0 && oEF[oIdx] >= oCh) fireChg(false); }
          else { fireChg(false); if (uHpF[uIdx] > 0 && oHpF[oIdx] > 0 && uEF[uIdx] >= uCh) fireChg(true); }
        } else if (uR) fireChg(true); else if (oR) fireChg(false);
        if (cntA(uHpF, uSpecs.length) === 0 || cntA(oHpF, oppPool.length) === 0) {
          const isW = cntA(oHpF, oppPool.length) === 0;
          const wp = isW ? 0.99 : 0.01;
          samples.push({ stepTurn: turn, prob: wp });
          return { endState: snap(), endProb: wp, samples, milestones, turnCount: turn, estFinishSec: estSecAt(turn), winnerSide: isW ? 'user' : 'opp', finalUShields: uSh, finalOShields: oSh };
        }
        if (evStep || turn % (sampleEvery || 6) === 0 || turn === turnCap) samples.push({ stepTurn: turn, prob: evalWatchStateWinProb(uSpecs, oppPool, snap()) });
      }
      const fSt = snap();
      const endP = evalWatchStateWinProb(uSpecs, oppPool, fSt);
      return { endState: fSt, endProb: endP, samples, milestones, turnCount: endTurn, estFinishSec: estSecAt(endTurn), winnerSide: endP > 0.52 ? 'user' : endP < 0.48 ? 'opp' : 'tie', finalUShields: uSh, finalOShields: oSh };
    }

    function evaluateWatchBranchExpectiminimax(uSpecs, actualPool, scenarios, st, searchDepth, allowCounterSwapAtRoot, revOppOpt) {
      const depth = Math.max(1, Math.min(3, searchDepth || 3));
      const effRevOpp = Math.max(1, Math.min(3, Number(revOppOpt) || 3));
      const alpha = ((LIVE_COACH_MODEL && LIVE_COACH_MODEL.oppStrategyProfile && LIVE_COACH_MODEL.oppStrategyProfile.minimaxRationalityAlpha) || 0.65);
      const cloneSt = (s) => ({ ...s, uHp: [...s.uHp], oHp: [...s.oHp], uE: [...s.uE], oE: [...s.oE], uAtkStg: [...(s.uAtkStg || [0,0,0])], uDefStg: [...(s.uDefStg || [0,0,0])], oAtkStg: [...(s.oAtkStg || [0,0,0])], oDefStg: [...(s.oDefStg || [0,0,0])], uMorpekoHangry: [...(s.uMorpekoHangry || [false,false,false])], oMorpekoHangry: [...(s.oMorpekoHangry || [false,false,false])], uCd: s.uCd || 0, oCd: s.oCd || 0 });
      const evalLeaf = (stN, oppPool, tHor) => {
        const imm = evalWatchStateWinProb(uSpecs, oppPool, stN);
        if (depth <= 1) return { mean: imm, lo: imm, hi: imm };
        const rEmp = rolloutWatchScenarioOneTurn(uSpecs, oppPool, stN, 480, 'aggressive_shield', 480, false, 0);
        const rMin = rolloutWatchScenarioOneTurn(uSpecs, oppPool, stN, 480, 'strict_minimax', 480, false, 0);
        return { mean: 0.85 * rEmp.endProb + 0.15 * imm, lo: Math.min(imm, rEmp.endProb, rMin.endProb), hi: Math.max(imm, rEmp.endProb, rMin.endProb) };
      };
      const evalD2User = (stAfter, oppPool) => {
        const uAl = [0, 1, 2].filter(i => i < uSpecs.length && (stAfter.uHp[i] || 0) > 0);
        const oAl = [0, 1, 2].filter(i => i < oppPool.length && (stAfter.oHp[i] || 0) > 0);
        if (!uAl.length) return { val: 0.02, bestDesc: 'Loss' };
        if (!oAl.length) return { val: 0.98, bestDesc: 'Win' };
        const ui = uAl.includes(stAfter.uIdx) ? stAfter.uIdx : uAl[0], oi = oAl.includes(stAfter.oIdx) ? stAfter.oIdx : oAl[0];
        const uSp = uSpecs[ui], oSp = oppPool[oi], folHor = depth >= 3 ? 28 : 16;
        const cands = [{ st: cloneSt(stAfter), desc: 'Pace w/ ' + shortWorkerPoke(uSp.name) }];
        const c1 = uSp.c1;
        if (c1) {
          const mc = Math.max(35, Math.min(100, lookupChargedStats(c1, uSp.meta.types[0]).energy || 45));
          if ((stAfter.uE[ui] || 0) >= mc) {
            const tS = cloneSt(stAfter); tS.uE[ui] = Math.max(0, tS.uE[ui] - mc);
            const uHNow = Boolean(tS.uMorpekoHangry && tS.uMorpekoHangry[ui]);
            const d = calcChargedDmgPct(uSp.meta, oSp.meta, c1, uSp.isShadow, oSp.isShadow, tS.uAtkStg[ui], tS.oDefStg[oi], 4, uHNow).pct;
            if (isMorpekoSpecies(uSp.name)) tS.uMorpekoHangry[ui] = !tS.uMorpekoHangry[ui];
            if (tS.oSh > 0 && d >= 38) { tS.oSh = Math.max(0, tS.oSh - 1); tS.oHp[oi] = Math.max(1, tS.oHp[oi] - 1); }
            else { tS.oHp[oi] = Math.max(0, tS.oHp[oi] - d); if (tS.oHp[oi] <= 0) { tS.oE[oi] = 0; tS.oMorpekoHangry[oi] = false; const nx = oAl.find(x => x !== oi && tS.oHp[x] > 0); if (nx !== undefined) tS.oIdx = nx; } }
            cands.push({ st: tS, desc: 'Throw ' + c1 });
          }
        }
        if (stAfter.uSwSec <= 0 && uAl.length >= 2) {
          let bestB = ui, bestBr = -1;
          for (const bi of uAl) { if (bi === ui) continue; const br = calcWatchMatchupBr(uSpecs[bi], oppPool[oi], stAfter.uSh, stAfter.oSh); if (br > bestBr) { bestBr = br; bestB = bi; } }
          if (bestB !== ui) { const sw = cloneSt(stAfter); sw.uIdx = bestB; sw.uSwSec = 45; sw.uAtkStg[ui] = 0; sw.uDefStg[ui] = 0; sw.uMorpekoHangry[ui] = false; cands.push({ st: sw, desc: 'Pivot -> ' + shortWorkerPoke(uSpecs[bestB].name) }); }
        }
        let bV = -1, bD = cands[0].desc;
        for (const c of cands.slice(0, 3)) { const v = evalLeaf(c.st, oppPool, folHor).mean; if (v > bV) { bV = v; bD = c.desc; } }
        return { val: bV, bestDesc: bD };
      };
      const evalTree = (oppPool, isPriorScen) => {
        const baseN = cloneSt(st);
        const uAl = [0, 1, 2].filter(i => i < uSpecs.length && (baseN.uHp[i] || 0) > 0);
        const oAl = [0, 1, 2].filter(i => i < oppPool.length && (baseN.oHp[i] || 0) > 0);
        if (!uAl.length) return { expected: 0.02, lo: 0.02, hi: 0.02, oppDesc: 'Fainted', userDesc: '', unrevealedPriorThreat: null };
        if (!oAl.length) return { expected: 0.98, lo: 0.98, hi: 0.98, oppDesc: 'Opp KO', userDesc: '', unrevealedPriorThreat: null };
        const curBr = calcWatchMatchupBr(uSpecs[baseN.uIdx] || uSpecs[0], oppPool[baseN.oIdx] || oppPool[0], baseN.uSh, baseN.oSh);
        const stAdv = rolloutWatchScenarioOneTurn(uSpecs, oppPool, baseN, 10, 'aggressive_shield', 10);
        const d2S = depth >= 2 ? evalD2User(stAdv.endState, oppPool) : { val: stAdv.endProb, bestDesc: '' };
        const oBrs = [{
          val: d2S.val,
          wt: 1,
          desc: 'Opp stays',
          follow: d2S.bestDesc,
          unrevealedThreat: (isPriorScen && baseN.oIdx >= effRevOpp && oppPool[baseN.oIdx] && curBr <= 440) ? oppPool[baseN.oIdx].name : null
        }];
        if ((allowCounterSwapAtRoot || baseN.oSwSec <= 0) && baseN.oSwSec <= 0 && oAl.length >= 2) {
          let bOi = -1, wBr = curBr;
          for (const oi of oAl) { if (oi === baseN.oIdx) continue; const cb = calcWatchMatchupBr(uSpecs[baseN.uIdx] || uSpecs[0], oppPool[oi], baseN.uSh, baseN.oSh); if (cb <= curBr - 65 && cb < wBr) { wBr = cb; bOi = oi; } }
          if (bOi >= 0) {
            const cSw = cloneSt(baseN); cSw.oAtkStg[cSw.oIdx] = 0; cSw.oDefStg[cSw.oIdx] = 0; cSw.oMorpekoHangry[cSw.oIdx] = false; cSw.oIdx = bOi; cSw.oSwSec = 45;
            const swAdv = rolloutWatchScenarioOneTurn(uSpecs, oppPool, cSw, 8, 'aggressive_shield', 8);
            const d2Sw = depth >= 2 ? evalD2User(swAdv.endState, oppPool) : { val: swAdv.endProb, bestDesc: '' };
            const isUnrevCtr = isPriorScen && bOi >= effRevOpp;
            const cMon = oppPool[bOi].name;
            oBrs.push({
              val: d2Sw.val,
              wt: 2.2,
              desc: isUnrevCtr ? ('Risks potential ' + shortWorkerPoke(cMon) + ' backline') : ('Opp swaps -> ' + shortWorkerPoke(cMon)),
              follow: isUnrevCtr ? '' : d2Sw.bestDesc,
              unrevealedThreat: isUnrevCtr ? cMon : null
            });
          }
        }
        let minV = oBrs[0].val, wBrObj = oBrs[0], pS = 0, wT = 0;
        for (const ob of oBrs) { if (ob.val < minV) { minV = ob.val; wBrObj = ob; } pS += ob.wt * ob.val; wT += ob.wt; }
        const exp = Math.max(0.02, Math.min(0.98, alpha * minV + (1 - alpha) * (pS / Math.max(0.01, wT))));
        const spr = evalLeaf(baseN, oppPool, 48);
        return { expected: Number(exp.toFixed(4)), lo: Number(Math.min(exp, spr.lo).toFixed(4)), hi: Number(Math.max(exp, spr.hi).toFixed(4)), oppDesc: wBrObj.desc, userDesc: wBrObj.follow, unrevealedPriorThreat: wBrObj.unrevealedThreat || null };
      };
      const hindR = evalTree(actualPool, false);
      let wSum = 0, topW = -1, topR = hindR;
      const dVals = [];
      const priorThreatWeights = new Map();
      for (const sc of scenarios) {
        const res = sc.isHind ? hindR : evalTree(sc.oppPool, true);
        wSum += sc.weight * res.expected;
        dVals.push({ v: res.lo, wt: sc.weight * 0.5 }, { v: res.hi, wt: sc.weight * 0.5 });
        if (sc.weight > topW) { topW = sc.weight; topR = res; }
        if (!sc.isHind && res.unrevealedPriorThreat) {
          const tk = cleanBaseSpeciesKey(res.unrevealedPriorThreat);
          const prev = priorThreatWeights.get(tk);
          priorThreatWeights.set(tk, { rawName: (prev && prev.rawName) || res.unrevealedPriorThreat, wt: (prev ? prev.wt : 0) + sc.weight });
        }
      }
      let priorRiskSpecies = null, priorRiskWeightPct = null;
      if (effRevOpp < 3 && priorThreatWeights.size > 0) {
        let bestT = null;
        for (const ent of priorThreatWeights.values()) { if (!bestT || ent.wt > bestT.wt) bestT = ent; }
        if (bestT && bestT.wt >= 0.15) {
          priorRiskSpecies = bestT.rawName;
          priorRiskWeightPct = Math.round(bestT.wt * 100);
        }
      }
      dVals.sort((a, b) => a.v - b.v);
      let cum = 0, p15 = null, p85 = null;
      for (const dv of dVals) { cum += dv.wt; if (p15 === null && cum >= 0.15) p15 = dv.v; if (p85 === null && cum >= 0.85) p85 = dv.v; }
      const loQ = p15 !== null ? p15 : ((dVals[0] && dVals[0].v) || wSum);
      const hiQ = p85 !== null ? p85 : ((dVals[dVals.length - 1] && dVals[dVals.length - 1].v) || wSum);
      const wFog = Number(Math.max(0.02, Math.min(0.98, wSum)).toFixed(4));
      const wFogLow = Number(Math.min(wFog, loQ).toFixed(3)), wFogHigh = Number(Math.max(wFog, hiQ).toFixed(3));
      const pvParts = [topR.oppDesc, topR.userDesc].filter(Boolean).join(' -> ');
      const pvSummary = 'PV: ' + (pvParts || 'Hold tempo') + ' (' + Math.round(wFog * 100) + '% [' + Math.round(wFogLow * 100) + '-' + Math.round(wFogHigh * 100) + '%])';
      return { wFog, wFogLow, wFogHigh, wHind: hindR.expected, pvSummary, searchDepth: depth, priorRiskSpecies, priorRiskWeightPct };
    }

    function synthesizeWatchFallbackEventsFromFrames(framesList, battleEndSec) {
      if (!Array.isArray(framesList) || !framesList.length) return [];
      const out = [];
      let prevU = '', prevO = '', prevBanner = '';
      let prevUHp = null, prevOHp = null;
      let lastBannerSec = -10, lastUSwapSec = -10, lastOSwapSec = -10;
      for (let i = 0; i < framesList.length; i++) {
        const f = framesList[i] || {};
        const sec = (Number(f.relTimeMs) || 0) / 1000;
        if (!Number.isFinite(sec) || sec < 0 || sec > 450) continue;
        if (sec > battleEndSec) break;
        const curU = String(f.userActiveSpecies || f.activeUserSpecies || '').trim();
        const curO = String(f.oppActiveSpecies || f.activeOppSpecies || '').trim();
        const curUHp = typeof f.userHpPct === 'number' && f.userHpPct >= 0 ? f.userHpPct : (typeof f.committedUserHpPct === 'number' && f.committedUserHpPct >= 0 ? f.committedUserHpPct : null);
        const curOHp = typeof f.oppHpPct === 'number' && f.oppHpPct >= 0 ? f.oppHpPct : (typeof f.committedOppHpPct === 'number' && f.committedOppHpPct >= 0 ? f.committedOppHpPct : null);
        const curUSh = typeof f.userShields === 'number' ? Math.max(0, Math.min(2, f.userShields)) : null;
        const curOSh = typeof f.oppShields === 'number' ? Math.max(0, Math.min(2, f.oppShields)) : null;
        const curUE = typeof f.userEnergy === 'number' ? Math.max(0, Math.min(100, f.userEnergy)) : null;
        const curOE = typeof f.oppEnergy === 'number' ? Math.max(0, Math.min(100, f.oppEnergy)) : null;
        const banner = String(f.moveBannerText || f.ocrMidBannerText || '').replace(/\s+/g, ' ').trim();
        if (sec > 5 && /\b(you win|good effort)\b/i.test(banner)) break;
        const usedMatch = banner ? banner.match(/used\s+([^!|]+)/i) : null;
        if (usedMatch && usedMatch[1] && banner !== prevBanner && (sec - lastBannerSec) > 2.5) {
          prevBanner = banner;
          lastBannerSec = sec;
          const bLow = banner.toLowerCase();
          const isOppThrow = bLow.includes('opposing') || (curO && bLow.startsWith(curO.toLowerCase()) && (!curU || !bLow.startsWith(curU.toLowerCase())));
          const actor = isOppThrow ? 'OPP' : 'USER';
          const defShBefore = isOppThrow ? curUSh : curOSh;
          const defHpBefore = isOppThrow ? curUHp : curOHp;
          let defHpAfter = defHpBefore;
          let shielded = false;
          let afterUE = curUE, afterOE = curOE, afterUSh = curUSh, afterOSh = curOSh;
          let afterUSlotHp = Array.isArray(f.userSlotHpPct) ? f.userSlotHpPct : null;
          let afterOSlotHp = Array.isArray(f.oppSlotHpPct) ? f.oppSlotHpPct : null;
          for (let j = i + 1; j < framesList.length; j++) {
            const nf = framesList[j] || {};
            const nSec = (Number(nf.relTimeMs) || 0) / 1000;
            if (nSec - sec > 2.5) break;
            const nUSh = typeof nf.userShields === 'number' ? Math.max(0, Math.min(2, nf.userShields)) : afterUSh;
            const nOSh = typeof nf.oppShields === 'number' ? Math.max(0, Math.min(2, nf.oppShields)) : afterOSh;
            if (isOppThrow && curUSh !== null && nUSh !== null && nUSh < curUSh) shielded = true;
            if (!isOppThrow && curOSh !== null && nOSh !== null && nOSh < curOSh) shielded = true;
            if (nUSh !== null) afterUSh = nUSh;
            if (nOSh !== null) afterOSh = nOSh;
            const nDefHp = isOppThrow
              ? (typeof nf.userHpPct === 'number' && nf.userHpPct >= 0 ? nf.userHpPct : (typeof nf.committedUserHpPct === 'number' && nf.committedUserHpPct >= 0 ? nf.committedUserHpPct : null))
              : (typeof nf.oppHpPct === 'number' && nf.oppHpPct >= 0 ? nf.oppHpPct : (typeof nf.committedOppHpPct === 'number' && nf.committedOppHpPct >= 0 ? nf.committedOppHpPct : null));
            if (nDefHp !== null && (defHpAfter === null || nDefHp <= defHpAfter)) defHpAfter = nDefHp;
            if (typeof nf.userEnergy === 'number') afterUE = Math.max(0, Math.min(100, nf.userEnergy));
            if (typeof nf.oppEnergy === 'number') afterOE = Math.max(0, Math.min(100, nf.oppEnergy));
            if (Array.isArray(nf.userSlotHpPct)) afterUSlotHp = nf.userSlotHpPct;
            if (Array.isArray(nf.oppSlotHpPct)) afterOSlotHp = nf.oppSlotHpPct;
          }
          if (defShBefore !== null && !shielded && isOppThrow && afterUSh !== null && afterUSh < defShBefore) shielded = true;
          if (defShBefore !== null && !shielded && !isOppThrow && afterOSh !== null && afterOSh < defShBefore) shielded = true;
          out.push({
            t: Number(sec.toFixed(2)),
            type: 'CHARGED_ATTACK',
            actor,
            activePokemon: isOppThrow ? curO : curU,
            defenderPokemon: isOppThrow ? curU : curO,
            inferredMoveName: usedMatch[1].trim().slice(0, 32),
            shielded,
            hpBeforePct: defHpBefore,
            hpAfterPct: defHpAfter,
            userShieldsRemaining: afterUSh,
            oppShieldsRemaining: afterOSh,
            userEnergy: afterUE,
            oppEnergy: afterOE,
            userSlotHpPct: afterUSlotHp,
            oppSlotHpPct: afterOSlotHp
          });
        }
        if (sec >= 2.5 && curU && prevU && curU !== prevU && (sec - lastUSwapSec) > 2.0) {
          lastUSwapSec = sec;
          if (prevUHp !== null && prevUHp <= 3) {
            out.push({
              t: Number(sec.toFixed(2)),
              type: 'FAINT',
              actor: 'USER',
              pokemonFainted: prevU,
              pokemonIn: curU,
              userShieldsRemaining: curUSh,
              oppShieldsRemaining: curOSh,
              userEnergy: curUE,
              userSlotHpPct: f.userSlotHpPct,
              oppSlotHpPct: f.oppSlotHpPct
            });
          } else {
            out.push({
              t: Number(sec.toFixed(2)),
              type: 'SWAP',
              actor: 'USER',
              pokemonOut: prevU,
              pokemonIn: curU,
              userShieldsRemaining: curUSh,
              oppShieldsRemaining: curOSh,
              userEnergy: curUE,
              playerSwapRemainingSec: f.playerSwapRemainingSec,
              userSlotHpPct: f.userSlotHpPct,
              oppSlotHpPct: f.oppSlotHpPct
            });
          }
        }
        if (sec >= 2.5 && curO && prevO && curO !== prevO && (sec - lastOSwapSec) > 2.0) {
          lastOSwapSec = sec;
          if (prevOHp !== null && prevOHp <= 3) {
            out.push({
              t: Number(sec.toFixed(2)),
              type: 'FAINT',
              actor: 'OPP',
              pokemonFainted: prevO,
              pokemonIn: curO,
              userShieldsRemaining: curUSh,
              oppShieldsRemaining: curOSh,
              userEnergy: curUE,
              userSlotHpPct: f.userSlotHpPct,
              oppSlotHpPct: f.oppSlotHpPct
            });
          } else {
            out.push({
              t: Number(sec.toFixed(2)),
              type: 'SWAP',
              actor: 'OPP',
              pokemonOut: prevO,
              pokemonIn: curO,
              userShieldsRemaining: curUSh,
              oppShieldsRemaining: curOSh,
              oppEnergy: curOE,
              oppSwapRemainingSec: f.oppSwapRemainingSec,
              userSlotHpPct: f.userSlotHpPct,
              oppSlotHpPct: f.oppSlotHpPct
            });
          }
        }
        if (curU) prevU = curU;
        if (curO) prevO = curO;
        if (curUHp !== null) prevUHp = curUHp;
        if (curOHp !== null) prevOHp = curOHp;
      }
      return out;
    }

    function getWatchLeagueMetaPriors(lgStr) {
      const u = String(lgStr || '').toUpperCase();
      let names;
      if (u.includes('MASTER') || u.includes('10000')) {
        names = ['Palkia (Origin)', 'Dialga (Origin)', 'Rhyperior', 'Landorus (Therian)', 'Ho-Oh', 'Necrozma (Dusk Mane)', 'Necrozma (Dawn Wings)', 'Yveltal', 'Xerneas', 'Kyogre'];
      } else if (u.includes('ULTRA') || u.includes('2500') || u.includes('CAULDRON')) {
        names = ['Cresselia', 'Giratina (Altered)', 'Feraligatr', 'Talonflame', 'Clefable', 'Cobalion', 'Skeledirge', 'Tentacruel', 'Poliwrath', 'Virizion'];
      } else {
        names = ['Azumarill', 'Clodsire', 'Feraligatr', 'Mandibuzz', 'Annihilape', 'Gastrodon', 'Talonflame', 'Bastiodon', 'Wigglytuff', 'Dunsparce'];
      }
      const spDb = (PVP_DB && PVP_DB.species) || {};
      return names
        .filter(n => Boolean(spDb[n.toLowerCase()]))
        .map((n, i) => buildSingleOppSpec({ species: n }, i, lgStr))
        .slice(0, 8);
    }

    function computeWatchCoachAudit() {
      watchCoachAudit = null;
      const hasSummaryEvents = Boolean(summaryHeader && Array.isArray(summaryHeader.timelineEvents) && summaryHeader.timelineEvents.length > 0);
      const rawEvents = hasSummaryEvents
        ? summaryHeader.timelineEvents
        : synthesizeWatchFallbackEventsFromFrames(frames, getEffectiveBattleEndSec());
      if (!rawEvents.length && !frames.length) return;
      const uSpecs = getResolvedUserSpecs();
      const oSpecs = getAllResolvedOppSpecs();
      if (!uSpecs.length || !oSpecs.length) return;
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const endSec = getEffectiveBattleEndSec();
      const sorted = rawEvents
        .map(ev => ({ ev, t: Math.max(0, Number(ev && ev.t) || 0) }))
        .filter(x => x.t <= endSec + 0.5)
        .sort((a, b) => a.t - b.t);
      const maxT = Math.max(endSec, sorted.length ? sorted[sorted.length - 1].t : 0);
      const charges = sorted.filter(s => String((s.ev && s.ev.type) || '').toUpperCase() === 'CHARGED_ATTACK');
      const norm = [];
      for (const item of sorted) {
        const tU = String((item.ev && item.ev.type) || 'SWAP').toUpperCase();
        const aL = String((item.ev && item.ev.actor) || 'user').toLowerCase() === 'opp' ? 'opp' : 'user';
        if (tU === 'SHIELD') {
          const hasParent = charges.some(c => {
            const cA = String((c.ev && c.ev.actor) || 'user').toLowerCase() === 'opp' ? 'opp' : 'user';
            if (cA === aL) return false;
            const dt = item.t - c.t;
            return dt >= -1.0 && dt <= 10.5 && (Boolean(c.ev.shielded) || (typeof c.ev.hpDeltaPct === 'number' && c.ev.hpDeltaPct <= 2));
          });
          if (hasParent) continue;
        }
        const isSynthKo = tU === 'CHARGED_ATTACK' && item.ev.turnIndex == null && !item.ev.moveResolutionSource && item.ev.preThrowEnergy == null && ((item.ev.hpAfterPct === 0) || (maxT > 3 && item.t >= maxT - 0.5));
        norm.push({ ev: item.ev, t: item.t, tU, aL, isSynthKo });
      }

      const findSpec = (list, nm) => {
        if (!nm) return list[0];
        const k = cleanBaseSpeciesKey(nm);
        return list.find(s => cleanBaseSpeciesKey(s.name) === k) || list[0];
      };
      const findIdx = (list, nm) => {
        if (!nm) return -1;
        const k = cleanBaseSpeciesKey(nm);
        return list.findIndex(s => cleanBaseSpeciesKey(s.name) === k);
      };

      // #4 Fast-Move Timing Audit
      let uActSpec = uSpecs[0], oActSpec = oSpecs[0];
      let phaseStartUE = 0, phaseStartUHp = 100, phi0 = 0, lastPhaseT = 0, lastOppSwT = -99;
      const resolveEvUserHp = (evNow, spNm, fbHp) => {
        const ui = findIdx(uSpecs, spNm);
        const slotHp = (ui >= 0 && Array.isArray(evNow.userSlotHpPct) && typeof evNow.userSlotHpPct[ui] === 'number' && evNow.userSlotHpPct[ui] > 0) ? evNow.userSlotHpPct[ui] : null;
        if (slotHp !== null) return Math.max(1, Math.min(100, slotHp));
        if (Array.isArray(evNow.userSlotHpPct)) {
          for (let k = evNow.userSlotHpPct.length - 1; k >= 0; k--) {
            if (typeof evNow.userSlotHpPct[k] === 'number' && evNow.userSlotHpPct[k] > 0) return Math.max(1, Math.min(100, evNow.userSlotHpPct[k]));
          }
        }
        return fbHp;
      };
      let optCnt = 0, tactCnt = 0, leakCnt = 0, unvCnt = 0, totLeaked = 0, totDenied = 0;
      const throws = [];
      for (const it of norm) {
        const ev = it.ev;
        if (it.tU === 'SWAP' || it.tU === 'FAINT') {
          const dtT = Math.max(0, Math.round((it.t - lastPhaseT) * 2));
          phi0 = it.tU === 'FAINT' ? 0 : (phi0 + dtT) % Math.max(1, oActSpec.fastTurns || 2);
          if (it.tU === 'SWAP' && it.aL === 'opp') lastOppSwT = it.t;
          if (it.aL === 'user') {
            if (ev.pokemonIn) uActSpec = findSpec(uSpecs, ev.pokemonIn);
            phaseStartUE = Math.max(0, Math.min(100, Number(ev.userEnergy ?? 0) || 0));
            phaseStartUHp = resolveEvUserHp(ev, uActSpec.name, 100);
          } else {
            if (ev.pokemonIn) oActSpec = findSpec(oSpecs, ev.pokemonIn);
            if (it.tU === 'FAINT') {
              phaseStartUE = Math.max(0, Math.min(100, Number(ev.userEnergy ?? phaseStartUE) || 0));
              phaseStartUHp = resolveEvUserHp(ev, uActSpec.name, phaseStartUHp);
            } else phi0 = 0;
          }
          lastPhaseT = it.t;
          continue;
        }
        if (it.tU !== 'CHARGED_ATTACK' || it.isSynthKo) continue;
        const uSp = it.aL === 'user' && ev.activePokemon ? findSpec(uSpecs, ev.activePokemon) : uActSpec;
        const oSp = it.aL === 'opp' ? findSpec(oSpecs, ev.activePokemon || oActSpec.name) : findSpec(oSpecs, ev.defenderPokemon || oActSpec.name);
        const M = Math.max(1, uSp.fastTurns || 2), N = Math.max(1, oSp.fastTurns || 2);
        if (it.aL === 'user') {
          const mvNm = String(ev.inferredMoveName || 'Charged Attack').trim();
          const defE = Number(ev.energyDeficit ?? 0) || 0;
          if (defE >= uSp.fastEnergy || ev.moveResolutionSource === 'POST_THROW_SWAP_ROLLBACK') {
            unvCnt++;
          } else {
            const taps = (typeof ev.phasePlayerTurnsAtThrow === 'number' && ev.phasePlayerTurnsAtThrow > 0)
              ? Math.max(1, Math.round(ev.phasePlayerTurnsAtThrow / M))
              : Math.max(1, Math.round(Math.max(uSp.fastEnergy, (Number(ev.preThrowEnergy ?? ev.requiredMoveEnergy ?? 45) || 45) - phaseStartUE) / Math.max(1, uSp.fastEnergy)));
            const r = (((taps * M + phi0) % N) + N) % N;
            const freeT = (((N - 1 - r) % N) + N) % N;
            let minUnav = N - 1;
            for (let kc = 1; kc <= N; kc++) {
              const rc = (((kc * M + phi0) % N) + N) % N;
              const fc = (((N - 1 - rc) % N) + N) % N;
              if (fc < minUnav) minUnav = fc;
            }
            if (phi0 === 0) minUnav = Math.min(minUnav, watchGcdInt(M, N) - 1);
            const leaked = Math.max(0, freeT - minUnav);
            const denied = (N > 1 && minUnav < N - 1) ? Math.max(0, N - 1 - freeT) : 0;
            const actHp = resolveEvUserHp(ev, uSp.name, phaseStartUHp);
            const isAfkPhase = (taps >= 4 && actHp >= phaseStartUHp) || (!ev.shielded && Number(ev.oppShieldsRemaining || 0) >= 1 && ((ev.hpAfterPct != null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?? 0) >= 45));
            let ovr = null;
            if (leaked > 0) {
              const preE = Number(ev.preThrowEnergy ?? ev.requiredMoveEnergy ?? 45) || 45;
              const oCheap = Math.min(lookupChargedStats(oSp.c1, oSp.meta.types[0]).energy || 45, lookupChargedStats(oSp.c2, oSp.meta.types[0]).energy || 55);
              const oppE = Number(ev.oppEnergy ?? 0) || 0;
              const winsCmp = uSp.meta.effAtk >= oSp.meta.effAtk;
              const mvLow = mvNm.toLowerCase();
              const isSelfDebuff = mvLow.includes('close combat') || mvLow.includes('wild charge') || mvLow.includes('brave bird') || mvLow.includes('superpower') || mvLow.includes('draco meteor') || mvLow.includes('overheat');
              if (isAfkPhase) ovr = 'OPPONENT_IDLE_PHASE';
              else if (!ev.shielded && ev.oppShieldsRemaining === 0 && ((ev.hpAfterPct !== null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?? 0) >= (ev.hpBeforePct ?? 100))) ovr = 'LETHAL_KO';
              else if (preE + uSp.fastEnergy > 100) ovr = 'OVERCAP_PREVENTION';
              else if (r === 0 && oppE >= oCheap && winsCmp) ovr = 'CMP_TIE_WIN';
              else if (actHp <= 12 || (oppE >= oCheap && !winsCmp)) ovr = 'SURVIVAL_ANTI_KO';
              else if ((ev.oppSwapRemainingSec ?? 1) === 0 && it.t >= 12 && (lastOppSwT > 0 || it.t >= 45)) ovr = 'CATCH_OR_SWAP_WINDOW';
              else if (isSelfDebuff && actHp <= 28) ovr = 'SELF_DEBUFF_EXIT';
            }
            let verdict = 'OPTIMAL';
            if (leaked === 0) { optCnt++; totDenied += denied; }
            else if (ovr) { verdict = 'TACTICAL_OVERRIDE'; tactCnt++; }
            else { verdict = (r === 0 && leaked >= 2) ? 'ALIGNMENT_LEAK' : 'SUBOPTIMAL'; leakCnt++; totLeaked += leaked; }
            const effLeaked = ovr ? 0 : leaked;
            throws.push({ tSec: it.t, userSpecies: uSp.name, oppSpecies: oSp.name, userFastTurns: M, oppFastTurns: N, moveName: mvNm, tapsInPhase: taps, avoidableTurnsLeaked: effLeaked, freeTurnsDenied: denied, verdict, overrideReason: ovr });
          }
        }
        phi0 = 0; lastPhaseT = it.t;
        if (it.aL === 'user') {
          phaseStartUE = Math.max(0, Math.min(100, Number(ev.userEnergy ?? 0) || 0));
          phaseStartUHp = resolveEvUserHp(ev, uSp.name, phaseStartUHp);
        } else {
          if (typeof ev.userEnergy === 'number') phaseStartUE = Math.max(0, Math.min(100, ev.userEnergy));
          const hpAft = typeof ev.hpAfterPct === 'number' && ev.hpAfterPct > 0 ? Math.min(100, ev.hpAfterPct) : null;
          phaseStartUHp = hpAft !== null ? hpAft : resolveEvUserHp(ev, uSp.name, phaseStartUHp);
        }
      }
      const elig = optCnt + tactCnt + leakCnt;
      const pct = elig > 0 ? Math.round(((optCnt + tactCnt) * 100) / elig) : 0;
      const grade = elig === 0 ? 'N/A' : (totLeaked === 0 && pct >= 95 ? 'S' : pct >= 80 && totLeaked <= 2 ? 'A' : pct >= 65 && totLeaked <= 4 ? 'B' : pct >= 45 ? 'C' : 'D');

      // #3a Win-Prob Curve & Inflection Points
      const metaPriors = getWatchLeagueMetaPriors(lg);
      const st = { uIdx: 0, oIdx: 0, uHp: [100, 100, 100], oHp: [100, 100, 100], uE: [0, 0, 0], oE: [0, 0, 0], uSh: 2, oSh: 2, uSwSec: 0, oSwSec: 0, uAtkStg: [0, 0, 0], uDefStg: [0, 0, 0], oAtkStg: [0, 0, 0], oDefStg: [0, 0, 0], uMorpekoHangry: [false, false, false], oMorpekoHangry: [false, false, false], uCd: 0, oCd: 0 };
      const seenOppKeys = new Set();
      const markOppSeen = (raw) => {
        const k = cleanBaseSpeciesKey(raw || '');
        if (k && k !== 'unknown' && k !== 'opp') seenOppKeys.add(k);
      };
      if (oSpecs[0] && oSpecs[0].name) markOppSeen(oSpecs[0].name);
      let revOpp = Math.max(1, Math.min(3, seenOppKeys.size));
      const evalDual = (curSt) => {
        const fullPool = oSpecs.length >= 3 ? oSpecs.slice(0, 3) : [...oSpecs, ...metaPriors.slice(0, Math.max(0, 3 - oSpecs.length))];
        const wHind = evalWatchStateWinProb(uSpecs, fullPool, curSt);
        if (revOpp >= 3 || oSpecs.length < 2 || !metaPriors.length) return { wBlind: wHind, wFog: wHind, wHind };
        const pref = oSpecs.slice(0, Math.max(1, revOpp));
        const blindPool = pref.length === 1 ? [pref[0], WATCH_BLIND_SPEC, WATCH_BLIND_SPEC] : [pref[0], pref[1], WATCH_BLIND_SPEC];
        const wBlind = evalWatchStateWinProb(uSpecs, blindPool, curSt);
        const candP = selectWatchCorrelatedPriors(pref, metaPriors, lg);
        if (!candP.length) return { wBlind, wFog: wHind, wHind };
        let wSum = 0, wTot = 0;
        for (let pi = 0; pi < candP.length; pi++) {
          const p3 = candP[pi];
          const p2 = candP[(pi + 1) % candP.length] || p3;
          const wt = WATCH_PRIOR_WEIGHTS[pi] ?? 0.12;
          const assm = pref.length === 1 ? [pref[0], p2, p3] : [pref[0], pref[1], p3];
          wSum += wt * evalWatchStateWinProb(uSpecs, assm, curSt);
          wTot += wt;
        }
        return { wBlind, wFog: Number((wSum / Math.max(0.01, wTot)).toFixed(4)), wHind };
      };
      const initP = evalDual(st);
      const curve = [{ tSec: 0, wBlind: initP.wBlind, wFog: initP.wFog, wHind: initP.wHind }];
      const infs = [];
      let prevP = initP;
      let prevEvT = 0;
      const faintedU = [false, false, false];
      const faintedO = [false, false, false];
      let infPhaseStartUH = 100;
      let infPhaseStartUE = 0;
      const timingByT = new Map(throws.map(th => [Math.round(th.tSec * 10), th]));

      const cloneWatchSt = (s, ro) => ({ uIdx: s.uIdx, oIdx: s.oIdx, uHp: [...s.uHp], oHp: [...s.oHp], uE: [...s.uE], oE: [...s.oE], uSh: s.uSh, oSh: s.oSh, uSwSec: s.uSwSec, oSwSec: s.oSwSec, uAtkStg: [...(s.uAtkStg || [0,0,0])], uDefStg: [...(s.uDefStg || [0,0,0])], oAtkStg: [...(s.oAtkStg || [0,0,0])], oDefStg: [...(s.oDefStg || [0,0,0])], uMorpekoHangry: [...(s.uMorpekoHangry || [false,false,false])], oMorpekoHangry: [...(s.oMorpekoHangry || [false,false,false])], uCd: s.uCd || 0, oCd: s.oCd || 0, revOpp: ro });
      let bestSubUnsh = null;
      let infCounter = 0;

      const isWatchSlotAliveAfter = (curIdx, slotIdx, isUser) => {
        const roster = isUser ? uSpecs : oSpecs;
        const spName = roster[slotIdx] ? roster[slotIdx].name : '';
        const spKey = spName ? cleanBaseSpeciesKey(spName) : '';
        const side = isUser ? 'user' : 'opp';
        for (let j = curIdx + 1; j < norm.length; j++) {
          const fut = norm[j];
          if (fut.isSynthKo) continue;
          const fe = fut.ev || {};
          const sHpArr = isUser ? fe.userSlotHpPct : fe.oppSlotHpPct;
          if (Array.isArray(sHpArr) && typeof sHpArr[slotIdx] === 'number' && sHpArr[slotIdx] > 0) return true;
          if (!spKey) continue;
          if (fut.tU === 'SWAP' && fut.aL === side) {
            if (cleanBaseSpeciesKey(fe.pokemonIn || '') === spKey || cleanBaseSpeciesKey(fe.pokemonOut || '') === spKey) return true;
          } else if (fut.tU === 'FAINT' && fut.aL === side) {
            if (cleanBaseSpeciesKey(fe.pokemonFainted || '') === spKey || cleanBaseSpeciesKey(fe.pokemonOut || '') === spKey || cleanBaseSpeciesKey(fe.pokemonIn || '') === spKey) return true;
          } else if (fut.tU === 'CHARGED_ATTACK') {
            if (fut.aL === side && cleanBaseSpeciesKey(fe.activePokemon || '') === spKey) return true;
            if (fut.aL !== side && cleanBaseSpeciesKey(fe.defenderPokemon || '') === spKey) return true;
          }
        }
        return false;
      };

      for (let i = 0; i < norm.length; i++) {
        const it = norm[i], ev = it.ev;
        const dtSec = Math.max(0, Math.round(it.t - prevEvT));
        prevEvT = it.t;
        st.uSwSec = Math.max(0, st.uSwSec - dtSec);
        st.oSwSec = Math.max(0, st.oSwSec - dtSec);
        if (it.tU === 'CHARGED_ATTACK') {
          if (it.aL === 'user') {
            const uAct = findIdx(uSpecs, ev.activePokemon);
            if (uAct >= 0) st.uIdx = uAct;
            const oDef = findIdx(oSpecs, ev.defenderPokemon);
            if (oDef >= 0) st.oIdx = oDef;
            markOppSeen(ev.defenderPokemon);
          } else {
            const oAct = findIdx(oSpecs, ev.activePokemon);
            if (oAct >= 0) st.oIdx = oAct;
            markOppSeen(ev.activePokemon);
            const uDef = findIdx(uSpecs, ev.defenderPokemon);
            if (uDef >= 0) st.uIdx = uDef;
          }
        } else if (it.tU === 'SWAP') {
          if (it.aL === 'user') st.uSwSec = 0;
          else {
            st.oSwSec = 0;
            markOppSeen(ev.pokemonOut);
            markOppSeen(ev.pokemonIn);
          }
        } else if (it.tU === 'FAINT' && it.aL === 'opp') {
          markOppSeen(ev.pokemonFainted);
          markOppSeen(ev.pokemonOut);
          markOppSeen(ev.pokemonIn);
        } else if (it.tU === 'SHIELD' && it.aL === 'opp') {
          markOppSeen(ev.activePokemon || ev.pokemonShielded);
        }
        revOpp = Math.max(1, Math.min(3, seenOppKeys.size));
        if ((st.uHp[st.uIdx] || 0) <= 0) {
          const aliveU = [0, 1, 2].find(ui => ui < uSpecs.length && (st.uHp[ui] || 0) > 0);
          if (aliveU !== undefined) st.uIdx = aliveU;
        }
        if ((st.oHp[st.oIdx] || 0) <= 0) {
          const aliveO = [0, 1, 2].find(oi => oi < oSpecs.length && (st.oHp[oi] || 0) > 0);
          if (aliveO !== undefined) st.oIdx = aliveO;
        }
        const preSt = cloneWatchSt(st, revOpp);
        if (it.tU === 'CHARGED_ATTACK') {
          if (it.aL === 'user' && typeof ev.preThrowEnergy === 'number') preSt.uE[preSt.uIdx] = ev.preThrowEnergy;
          if (it.aL === 'user' && Array.isArray(ev.userSlotHpPct) && typeof ev.userSlotHpPct[preSt.uIdx] === 'number' && ev.userSlotHpPct[preSt.uIdx] > 0 && (preSt.uHp[preSt.uIdx] || 0) <= 0) {
            preSt.uHp[preSt.uIdx] = Math.max(1, Math.min(100, ev.userSlotHpPct[preSt.uIdx]));
          }
          if (it.aL === 'opp' && typeof ev.hpBeforePct === 'number') preSt.uHp[preSt.uIdx] = ev.hpBeforePct;
          if (it.aL === 'user' && typeof ev.hpBeforePct === 'number') preSt.oHp[preSt.oIdx] = ev.hpBeforePct;
          if (it.aL === 'user' && typeof ev.oppEnergy === 'number' && ev.oppEnergy > (preSt.oE[preSt.oIdx] || 0)) {
            preSt.oE[preSt.oIdx] = Math.max(0, Math.min(100, ev.oppEnergy));
          }
        }
        if (Array.isArray(ev.userSlotHpPct)) {
          for (let k = 0; k < 3; k++) {
            const v = ev.userSlotHpPct[k];
            if (typeof v !== 'number' || v < 0) continue;
            if (v > 0) {
              if (!faintedU[k] || isWatchSlotAliveAfter(i, k, true)) {
                faintedU[k] = false;
                st.uHp[k] = v;
              }
            } else if (!(isWatchSlotAliveAfter(i, k, true) || (!faintedU[k] && k !== st.uIdx && it.tU !== 'FAINT'))) {
              st.uHp[k] = 0;
            } else if ((st.uHp[k] || 0) <= 0) {
              st.uHp[k] = 1;
            }
          }
        }
        if (Array.isArray(ev.oppSlotHpPct)) {
          for (let k = 0; k < 3; k++) {
            const v = ev.oppSlotHpPct[k];
            if (typeof v !== 'number' || v < 0) continue;
            if (v > 0) {
              if (!faintedO[k] || isWatchSlotAliveAfter(i, k, false)) {
                faintedO[k] = false;
                st.oHp[k] = v;
              }
            } else if (!(isWatchSlotAliveAfter(i, k, false) || (!faintedO[k] && k !== st.oIdx && it.tU !== 'FAINT'))) {
              st.oHp[k] = 0;
            } else if ((st.oHp[k] || 0) <= 0) {
              st.oHp[k] = 1;
            }
          }
        }
        if (typeof ev.userShieldsRemaining === 'number') st.uSh = Math.max(0, Math.min(2, ev.userShieldsRemaining));
        if (typeof ev.oppShieldsRemaining === 'number') st.oSh = Math.max(0, Math.min(2, ev.oppShieldsRemaining));
        if (typeof ev.playerSwapRemainingSec === 'number') st.uSwSec = Math.max(0, ev.playerSwapRemainingSec);
        if (typeof ev.oppSwapRemainingSec === 'number') st.oSwSec = Math.max(0, ev.oppSwapRemainingSec);
        if (it.tU === 'FAINT') {
          if (it.aL === 'user') { const fi = findIdx(uSpecs, ev.pokemonFainted || ev.pokemonOut); const fSlot = fi >= 0 ? fi : st.uIdx; st.uHp[fSlot] = 0; st.uE[fSlot] = 0; st.uAtkStg[fSlot] = 0; st.uDefStg[fSlot] = 0; st.uMorpekoHangry[fSlot] = false; if (!isWatchSlotAliveAfter(i, fSlot, true)) faintedU[fSlot] = true; const ini = findIdx(uSpecs, ev.pokemonIn); st.uIdx = ini >= 0 ? ini : Math.max(0, st.uHp.findIndex(h => h > 0)); st.uMorpekoHangry[st.uIdx] = false; }
          else { const fi = findIdx(oSpecs, ev.pokemonFainted || ev.pokemonOut); const fSlot = fi >= 0 ? fi : st.oIdx; st.oHp[fSlot] = 0; st.oE[fSlot] = 0; st.oAtkStg[fSlot] = 0; st.oDefStg[fSlot] = 0; st.oMorpekoHangry[fSlot] = false; if (!isWatchSlotAliveAfter(i, fSlot, false)) faintedO[fSlot] = true; const ini = findIdx(oSpecs, ev.pokemonIn); if (ini >= 0) { st.oIdx = ini; markOppSeen(ev.pokemonIn); } else { const nx = st.oHp.findIndex(h => h > 0); if (nx >= 0) st.oIdx = nx; } st.oMorpekoHangry[st.oIdx] = false; revOpp = Math.max(1, Math.min(3, seenOppKeys.size)); st.revOpp = revOpp; }
        } else if (it.tU === 'SWAP') {
          const ini = findIdx(it.aL === 'user' ? uSpecs : oSpecs, ev.pokemonIn);
          if (it.aL === 'user') {
            st.uAtkStg[st.uIdx] = 0; st.uDefStg[st.uIdx] = 0; st.uMorpekoHangry[st.uIdx] = false;
            if (ini >= 0) { st.uIdx = ini; st.uMorpekoHangry[st.uIdx] = false; }
            if (typeof ev.playerSwapRemainingSec !== 'number' || ev.playerSwapRemainingSec <= 0) st.uSwSec = 45;
          } else {
            st.oAtkStg[st.oIdx] = 0; st.oDefStg[st.oIdx] = 0; st.oMorpekoHangry[st.oIdx] = false;
            if (ini >= 0) { st.oIdx = ini; st.oMorpekoHangry[st.oIdx] = false; markOppSeen(ev.pokemonIn); }
            revOpp = Math.max(1, Math.min(3, seenOppKeys.size));
            st.revOpp = revOpp;
            if (typeof ev.oppSwapRemainingSec !== 'number' || ev.oppSwapRemainingSec <= 0) st.oSwSec = 45;
          }
        } else if (it.tU === 'CHARGED_ATTACK') {
          if (!it.isSynthKo) {
            const cMv = ev.inferredMoveName || '';
            if (cMv) {
              if (it.aL === 'user') applyWatchMoveBuffStages(cMv, Boolean(ev.shielded), st.uAtkStg, st.uDefStg, st.uIdx, st.oAtkStg, st.oDefStg, st.oIdx);
              else applyWatchMoveBuffStages(cMv, Boolean(ev.shielded), st.oAtkStg, st.oDefStg, st.oIdx, st.uAtkStg, st.uDefStg, st.uIdx);
            }
            if (it.aL === 'user' && isMorpekoSpecies(ev.activePokemon || (uSpecs[st.uIdx] && uSpecs[st.uIdx].name))) {
              st.uMorpekoHangry[st.uIdx] = !st.uMorpekoHangry[st.uIdx];
            } else if (it.aL === 'opp' && isMorpekoSpecies(ev.activePokemon || (oSpecs[st.oIdx] && oSpecs[st.oIdx].name))) {
              st.oMorpekoHangry[st.oIdx] = !st.oMorpekoHangry[st.oIdx];
            }
          }
          if (typeof ev.userEnergy === 'number') st.uE[st.uIdx] = ev.userEnergy;
          if (typeof ev.oppEnergy === 'number') st.oE[st.oIdx] = ev.oppEnergy;
          if (typeof ev.hpAfterPct === 'number') {
            if (it.aL === 'user') {
              const evS = Array.isArray(ev.oppSlotHpPct) ? ev.oppSlotHpPct[st.oIdx] : null;
              if (ev.hpAfterPct > 0) st.oHp[st.oIdx] = ev.hpAfterPct;
              else if ((typeof evS === 'number' && evS > 0) || isWatchSlotAliveAfter(i, st.oIdx, false)) st.oHp[st.oIdx] = (typeof evS === 'number' && evS > 0) ? evS : Math.max(1, st.oHp[st.oIdx] || 1);
              else st.oHp[st.oIdx] = 0;
            } else {
              const evS = Array.isArray(ev.userSlotHpPct) ? ev.userSlotHpPct[st.uIdx] : null;
              if (ev.hpAfterPct > 0) st.uHp[st.uIdx] = ev.hpAfterPct;
              else if ((typeof evS === 'number' && evS > 0) || isWatchSlotAliveAfter(i, st.uIdx, true)) st.uHp[st.uIdx] = (typeof evS === 'number' && evS > 0) ? evS : Math.max(1, st.uHp[st.uIdx] || 1);
              else st.uHp[st.uIdx] = 0;
            }
          }
        }
        const postP = evalDual(st);
        if (it.tU === 'CHARGED_ATTACK' || it.tU === 'SWAP' || it.tU === 'FAINT') {
          curve.push({ tSec: Number(it.t.toFixed(1)), wBlind: postP.wBlind, wFog: postP.wFog, wHind: postP.wHind });
        }
        const infAddedStart = infs.length;
        if (!it.isSynthKo && it.tU === 'CHARGED_ATTACK' && it.aL === 'opp' && preSt.uSh > 0) {
          const mvNm = ev.inferredMoveName || 'Charged Move', didSh = Boolean(ev.shielded);
          const altSt = cloneWatchSt(st, revOpp);
          const hpB = typeof ev.hpBeforePct === 'number' ? ev.hpBeforePct : preSt.uHp[preSt.uIdx];
          if (didSh) {
            const preOHang = Boolean(preSt.oMorpekoHangry && preSt.oMorpekoHangry[preSt.oIdx]);
            const dPct = (typeof ev.expectedMoveDmgPct === 'number' && ev.expectedMoveDmgPct > 0) ? ev.expectedMoveDmgPct : calcChargedDmgPct(oSpecs[preSt.oIdx].meta, uSpecs[preSt.uIdx].meta, mvNm, oSpecs[preSt.oIdx].isShadow, uSpecs[preSt.uIdx].isShadow, (preSt.oAtkStg && preSt.oAtkStg[preSt.oIdx]) || 0, (preSt.uDefStg && preSt.uDefStg[preSt.uIdx]) || 0, 4, preOHang).pct;
            altSt.uSh = preSt.uSh;
            altSt.uHp[preSt.uIdx] = Math.max(0, hpB - dPct);
            if (altSt.uHp[preSt.uIdx] <= 0) { const nx = altSt.uHp.findIndex((h, k) => k !== preSt.uIdx && h > 0); if (nx >= 0) altSt.uIdx = nx; }
          } else {
            altSt.uSh = Math.max(0, preSt.uSh - 1);
            altSt.uHp[preSt.uIdx] = Math.max(1, hpB - 1);
          }
          const altP = evalDual(altSt);
          const dFog = Number((postP.wFog - altP.wFog).toFixed(4));
          const dHind = Number((postP.wHind - altP.wHind).toFixed(4));
          if (!didSh && (Math.abs(dFog) < 0.09 || dFog < -0.02)) {
            if (!bestSubUnsh || dFog < bestSubUnsh.deltaFog) {
              bestSubUnsh = { id: 'infsh_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'NO_SHIELD', verdict: 'INACCURACY', badge: '?!', deltaFog: Math.min(-0.08, dFog), deltaHind: Math.min(-0.08, dHind), wAfterFog: postP.wFog, actualSummary: 'Tanked ' + mvNm + ' holding shield', bestAltSummary: 'Shield (' + Math.round(altP.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: 'NO_SHIELD', incomingOppMoveName: mvNm }) };
            }
          }
          if (Math.max(Math.abs(dFog), Math.abs(dHind)) >= 0.09) {
            const verdict = dFog <= -0.18 ? 'BLUNDER' : dFog <= -0.10 ? 'INACCURACY' : (dFog >= -0.05 && dHind <= -0.18) ? 'SOUND_EV_PUNISH' : dFog >= 0.15 ? 'BRILLIANT' : 'GOOD_PIVOT';
            const badge = verdict === 'BLUNDER' ? '??' : verdict === 'INACCURACY' ? '?!' : verdict === 'SOUND_EV_PUNISH' ? '🎲' : verdict === 'BRILLIANT' ? '!!' : '!';
            infs.push({ id: 'inf_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: didSh ? 'SHIELD' : 'NO_SHIELD', verdict, badge, deltaFog: dFog, deltaHind: dHind, wAfterFog: postP.wFog, actualSummary: (didSh ? 'Shielded ' : 'Tanked ') + mvNm, bestAltSummary: didSh ? 'Save shield (' + Math.round(altP.wFog * 100) + '% EV)' : 'Shield (' + Math.round(altP.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: didSh ? 'SHIELD' : 'NO_SHIELD', incomingOppMoveName: mvNm }) });
          }
        } else if (!it.isSynthKo && it.tU === 'CHARGED_ATTACK' && it.aL === 'user') {
          const th = timingByT.get(Math.round(it.t * 10));
          const mvNmU = ev.inferredMoveName || 'Charged Attack';
          const oHpB = typeof ev.hpBeforePct === 'number' ? ev.hpBeforePct : (preSt.oHp[preSt.oIdx] || 100);
          let pushedOverfarm = false;
          const uSpFInf = uSpecs[preSt.uIdx] || uSpecs[0];
          const uFastEWInf = uSpFInf.fastEnergy || 7;
          const preUEInf = preSt.uE[preSt.uIdx] || 0;
          const actUHpInf = resolveEvUserHp(ev, uSpFInf.name, infPhaseStartUH);
          const isAfkOppInf = ((preUEInf - infPhaseStartUE) >= 4 * uFastEWInf && actUHpInf >= infPhaseStartUH) ||
            (!ev.shielded && Number(ev.oppShieldsRemaining || 0) >= 1 && ((ev.hpAfterPct !== null && ev.hpAfterPct <= 0) || (ev.expectedMoveDmgPct ?? 0) >= 45));
          if (oHpB <= 28 && preSt.oHp[preSt.oIdx] > 0 && preUEInf < 85 && (preUEInf + 2 * uFastEWInf) <= 100 && !isAfkOppInf) {
            const farmSt = cloneWatchSt(preSt, revOpp);
            farmSt.uE[farmSt.uIdx] = Math.min(100, (farmSt.uE[farmSt.uIdx] || 0) + 2 * uFastEWInf);
            farmSt.oHp[farmSt.oIdx] = 0;
            farmSt.oE[farmSt.oIdx] = 0;
            const nxO = farmSt.oHp.findIndex((h, oi) => oi !== farmSt.oIdx && h > 0);
            if (nxO >= 0) farmSt.oIdx = nxO;
            const farmP = evalDual(farmSt);
            if (farmP.wFog - postP.wFog >= 0.08) {
              const dfFarm = Number((postP.wFog - farmP.wFog).toFixed(4));
              const dhFarm = Number((postP.wHind - farmP.wFog).toFixed(4));
              infs.push({ id: 'inffm_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'CHARGED_THROW', verdict: dfFarm <= -0.15 ? 'BLUNDER' : 'INACCURACY', badge: dfFarm <= -0.15 ? '??' : '?!', wBeforeFog: prevP.wFog, deltaFog: dfFarm, deltaHind: dhFarm, wAfterFog: postP.wFog, actualSummary: 'Threw ' + mvNmU + ' (' + oHpB + '% HP Opp) — missed Farm-Down', bestAltSummary: 'Farm Down & bank energy (' + Math.round(farmP.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: 'CHARGED_THROW', hasTimingLeak: false, chosenUserMoveName: mvNmU }) });
              pushedOverfarm = true;
            }
          }
          if (!pushedOverfarm && !isAfkOppInf && th && (th.verdict === 'ALIGNMENT_LEAK' || th.verdict === 'SUBOPTIMAL') && th.avoidableTurnsLeaked >= 2) {
            const oSp = findSpec(oSpecs, th.oppSpecies);
            const lkE = Math.round((th.avoidableTurnsLeaked / Math.max(1, oSp.fastTurns)) * oSp.fastEnergy);
            const altSt = cloneWatchSt(st, revOpp);
            altSt.oE[altSt.oIdx] = Math.max(0, (altSt.oE[altSt.oIdx] || 0) - lkE);
            const altP = evalDual(altSt);
            const dFog = Math.min(-0.08, Number((postP.wFog - altP.wFog).toFixed(4)));
            const dHind = Math.min(-0.08, Number((postP.wHind - altP.wHind).toFixed(4)));
            infs.push({ id: 'inft_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'CHARGED_THROW', verdict: dFog <= -0.18 ? 'BLUNDER' : 'INACCURACY', badge: dFog <= -0.18 ? '??' : '?!', wBeforeFog: prevP.wFog, deltaFog: dFog, deltaHind: dHind, wAfterFog: postP.wFog, actualSummary: 'Threw ' + th.moveName + ' on align (-' + th.avoidableTurnsLeaked + 'T)', bestAltSummary: 'Optimal tap #' + (th.tapsInPhase + 1) + ' (' + Math.round(altP.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: 'CHARGED_THROW', hasTimingLeak: true, chosenUserMoveName: th.moveName || mvNmU }) });
            pushedOverfarm = true;
          }
          const oppFundedEW = preSt.oE[preSt.oIdx] || 0;
          const isKoKillW = (typeof ev.hpAfterPct === 'number' ? ev.hpAfterPct : (st.oHp[preSt.oIdx] || 0)) <= 0 || (st.oHp[preSt.oIdx] || 0) <= 0;
          if (!pushedOverfarm && isKoKillW && oppFundedEW >= 35 && (preSt.oHp[preSt.oIdx] || 0) > 0 && (preSt.uHp[preSt.uIdx] || 0) > 0) {
            const oSpC = oSpecs[preSt.oIdx] || oSpecs[0];
            const uSpC = uSpecs[preSt.uIdx] || uSpecs[0];
            const oCheapC = Math.min(lookupChargedStats(oSpC.c1, oSpC.meta.types[0]).energy || 45, lookupChargedStats(oSpC.c2, oSpC.meta.types[0]).energy || 55);
            if (oppFundedEW >= oCheapC) {
              let oBestMv = '', oBestCost = oCheapC, oBestDmg = -1;
              const preOHangC = Boolean(preSt.oMorpekoHangry && preSt.oMorpekoHangry[preSt.oIdx]);
              const preUHangC = Boolean(preSt.uMorpekoHangry && preSt.uMorpekoHangry[preSt.uIdx]);
              for (const cm of [oSpC.c1, oSpC.c2, oSpC.c3].filter(Boolean)) {
                const cSt = lookupChargedStats(cm, oSpC.meta.types[0]);
                const cCost = Math.max(35, Math.min(100, cSt.energy || 50));
                if (cCost <= oppFundedEW) {
                  const cd = calcChargedDmgPct(oSpC.meta, uSpC.meta, cm, oSpC.isShadow, uSpC.isShadow, (preSt.oAtkStg && preSt.oAtkStg[preSt.oIdx]) || 0, (preSt.uDefStg && preSt.uDefStg[preSt.uIdx]) || 0, 4, preOHangC).pct;
                  if (cd > oBestDmg) { oBestDmg = cd; oBestMv = cm; oBestCost = cCost; }
                }
              }
              if (oBestMv && oBestDmg > 0) {
                const lSt = cloneWatchSt(preSt, revOpp);
                lSt.oE[preSt.oIdx] = Math.max(0, (lSt.oE[preSt.oIdx] || 0) - oBestCost);
                if (isMorpekoSpecies(oSpC.name)) lSt.oMorpekoHangry[preSt.oIdx] = !lSt.oMorpekoHangry[preSt.oIdx];
                if (lSt.uSh > 0 && (oBestDmg >= (lSt.uHp[preSt.uIdx] || 100) || oBestDmg >= 42)) {
                  lSt.uSh = Math.max(0, lSt.uSh - 1);
                  lSt.uHp[preSt.uIdx] = Math.max(1, (lSt.uHp[preSt.uIdx] || 100) - 1);
                } else {
                  lSt.uHp[preSt.uIdx] = Math.max(0, (lSt.uHp[preSt.uIdx] || 100) - oBestDmg);
                }
                if ((lSt.uHp[preSt.uIdx] || 0) <= 0) {
                  lSt.uE[preSt.uIdx] = 0;
                  lSt.uAtkStg[preSt.uIdx] = 0; lSt.uDefStg[preSt.uIdx] = 0;
                  lSt.uMorpekoHangry[preSt.uIdx] = false;
                  const nxU = [0, 1, 2].find(ui => ui !== preSt.uIdx && ui < uSpecs.length && (lSt.uHp[ui] || 0) > 0);
                  if (nxU !== undefined) lSt.uIdx = nxU;
                } else {
                  const uMc = Math.max(35, Math.min(100, lookupChargedStats(mvNmU, uSpC.meta.types[0]).energy || 45));
                  lSt.uE[preSt.uIdx] = Math.max(0, (lSt.uE[preSt.uIdx] || 0) - uMc);
                  const uTd = (typeof ev.expectedMoveDmgPct === 'number' && ev.expectedMoveDmgPct > 0) ? ev.expectedMoveDmgPct : calcChargedDmgPct(uSpC.meta, oSpC.meta, mvNmU, uSpC.isShadow, oSpC.isShadow, (preSt.uAtkStg && preSt.uAtkStg[preSt.uIdx]) || 0, (preSt.oDefStg && preSt.oDefStg[preSt.oIdx]) || 0, uSpC.plusMoveLevel || 4, preUHangC).pct;
                  if (isMorpekoSpecies(uSpC.name)) lSt.uMorpekoHangry[preSt.uIdx] = !lSt.uMorpekoHangry[preSt.uIdx];
                  lSt.oHp[preSt.oIdx] = Math.max(0, (lSt.oHp[preSt.oIdx] || 100) - uTd);
                  if ((lSt.oHp[preSt.oIdx] || 0) <= 0) {
                    lSt.oE[preSt.oIdx] = 0;
                    lSt.oAtkStg[preSt.oIdx] = 0; lSt.oDefStg[preSt.oIdx] = 0;
                    lSt.oMorpekoHangry[preSt.oIdx] = false;
                    const nxO = [0, 1, 2].find(oi => oi !== preSt.oIdx && oi < oSpecs.length && (lSt.oHp[oi] || 0) > 0);
                    if (nxO !== undefined) lSt.oIdx = nxO;
                  }
                }
                const lProb = evalDual(lSt);
                const cmpSw = Number((postP.wFog - lProb.wFog).toFixed(4));
                if (cmpSw >= 0.12) {
                  infs.push({ id: 'infcmp_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'CHARGED_THROW', verdict: cmpSw >= 0.18 ? 'BRILLIANT' : 'GOOD_PIVOT', badge: cmpSw >= 0.18 ? '!!' : '!', wBeforeFog: prevP.wFog, deltaFog: cmpSw, deltaHind: Number((postP.wHind - lProb.wHind).toFixed(4)), wAfterFog: postP.wFog, actualSummary: 'Won CMP w/ ' + mvNmU + ' to KO ' + oppFundedEW + 'E ' + oSpC.name + ' (' + Math.round(postP.wFog * 100) + '% EV)', bestAltSummary: 'Lose CMP / eat ' + oBestMv + ' (' + Math.round(lProb.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: 'CHARGED_THROW', hasTimingLeak: false, chosenUserMoveName: mvNmU }) });
                }
              }
            }
          }
        } else if (it.tU === 'SWAP' && it.aL === 'user' && uSpecs.length >= 2) {
          const chosenIdx = st.uIdx;
          const candAlts = [preSt.uIdx, 0, 1, 2].filter((candI, pos, arr) => candI !== chosenIdx && candI < uSpecs.length && (preSt.uHp[candI] || 0) > 0 && arr.indexOf(candI) === pos);
          if (candAlts.length > 0) {
            let bestAlt = postP, bestAltLbl = '';
            for (const altIdx of candAlts) {
              const altSt = cloneWatchSt(st, revOpp);
              altSt.uAtkStg[st.uIdx] = 0; altSt.uDefStg[st.uIdx] = 0;
              altSt.uIdx = altIdx;
              altSt.uSwSec = altIdx === preSt.uIdx ? 0 : 45;
              const altP = evalDual(altSt);
              if (!bestAltLbl || altP.wFog > bestAlt.wFog) {
                bestAlt = altP;
                bestAltLbl = altIdx === preSt.uIdx ? ('Stay in with ' + uSpecs[preSt.uIdx].name) : ('Pivot to ' + uSpecs[altIdx].name);
              }
            }
            const dFog = Number((postP.wFog - bestAlt.wFog).toFixed(4));
            const dHind = Number((postP.wHind - bestAlt.wHind).toFixed(4));
            if (Math.max(Math.abs(dFog), Math.abs(dHind)) >= 0.10) {
              const verdict = dFog <= -0.18 ? 'BLUNDER' : dFog <= -0.10 ? 'INACCURACY' : (dFog >= -0.05 && dHind <= -0.18) ? 'SOUND_EV_PUNISH' : dFog >= 0.15 ? 'BRILLIANT' : 'GOOD_PIVOT';
              const badge = verdict === 'BLUNDER' ? '??' : verdict === 'INACCURACY' ? '?!' : verdict === 'SOUND_EV_PUNISH' ? '🎲' : verdict === 'BRILLIANT' ? '!!' : '!';
              infs.push({ id: 'infsw_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'SWAP', verdict, badge, wBeforeFog: prevP.wFog, deltaFog: dFog, deltaHind: dHind, wAfterFog: postP.wFog, actualSummary: 'Swapped to ' + uSpecs[chosenIdx].name + ' vs ' + (oSpecs[st.oIdx] || oSpecs[0]).name, bestAltSummary: bestAltLbl + ' (' + Math.round(bestAlt.wFog * 100) + '% EV)', preSt: Object.assign(cloneWatchSt(preSt, revOpp), { contextKind: 'SWAP', chosenSwapIdx: chosenIdx, isPostFaintSendIn: false }) });
            }
          }
        } else if (it.tU === 'FAINT' && it.aL === 'user' && ev.pokemonIn) {
          const fi = findIdx(uSpecs, ev.pokemonFainted || ev.pokemonOut);
          const fSlot = fi >= 0 ? fi : preSt.uIdx;
          const sendIdx = findIdx(uSpecs, ev.pokemonIn);
          const sendSlot = sendIdx >= 0 ? sendIdx : st.uIdx;
          const sendSnap = cloneWatchSt(preSt, revOpp);
          sendSnap.uHp[fSlot] = 0; sendSnap.uE[fSlot] = 0; sendSnap.uAtkStg[fSlot] = 0; sendSnap.uDefStg[fSlot] = 0;
          sendSnap.uIdx = fSlot;
          sendSnap.revOpp = revOpp;
          const candAlts = [0, 1, 2].filter(k => k !== sendSlot && k < uSpecs.length && (sendSnap.uHp[k] || 0) > 0);
          if (candAlts.length > 0 && sendSlot >= 0) {
            let bestAlt = postP, bestAltLbl = '';
            for (const altIdx of candAlts) {
              const altSt = cloneWatchSt(st, revOpp);
              altSt.uIdx = altIdx;
              altSt.uSwSec = sendSnap.uSwSec;
              const altP = evalDual(altSt);
              if (!bestAltLbl || altP.wFog > bestAlt.wFog) {
                bestAlt = altP;
                bestAltLbl = 'Send in ' + uSpecs[altIdx].name;
              }
            }
            const dFog = Number((postP.wFog - bestAlt.wFog).toFixed(4));
            const dHind = Number((postP.wHind - bestAlt.wHind).toFixed(4));
            if (Math.max(Math.abs(dFog), Math.abs(dHind)) >= 0.08) {
              const verdict = dFog <= -0.18 ? 'BLUNDER' : dFog <= -0.10 ? 'INACCURACY' : (dFog >= -0.05 && dHind <= -0.18) ? 'SOUND_EV_PUNISH' : dFog >= 0.15 ? 'BRILLIANT' : 'GOOD_PIVOT';
              const badge = verdict === 'BLUNDER' ? '??' : verdict === 'INACCURACY' ? '?!' : verdict === 'SOUND_EV_PUNISH' ? '🎲' : verdict === 'BRILLIANT' ? '!!' : '!';
              infs.push({ id: 'inf_fi_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: 'SWAP', verdict, badge, wBeforeFog: prevP.wFog, deltaFog: dFog, deltaHind: dHind, wAfterFog: postP.wFog, actualSummary: 'Sent in ' + uSpecs[sendSlot].name + ' vs ' + (oSpecs[st.oIdx] || oSpecs[0]).name + ' (post-faint)', bestAltSummary: bestAltLbl + ' (' + Math.round(bestAlt.wFog * 100) + '% EV)', preSt: Object.assign(sendSnap, { contextKind: 'SWAP', chosenSwapIdx: sendSlot, isPostFaintSendIn: true }) });
            }
          }
        }
        const curveJump = Math.abs(postP.wFog - prevP.wFog);
        if (infs.length === infAddedStart && !it.isSynthKo && curveJump >= 0.10) {
          const isOppSwTurn = it.tU === 'SWAP' && it.aL === 'opp';
          const decSt = isOppSwTurn ? cloneWatchSt(st, revOpp) : cloneWatchSt(preSt, revOpp);
          const allowFarm2W = it.tU === 'CHARGED_ATTACK' && it.aL === 'user';
          const isPostFaintSharp = it.tU === 'FAINT' && it.aL === 'user';
          const ctxK = (isPostFaintSharp || (it.tU === 'SWAP' && (!isOppSwTurn || decSt.uSwSec <= 0)))
            ? 'SWAP'
            : ((it.tU === 'CHARGED_ATTACK' && it.aL === 'opp') ? (ev.shielded ? 'SHIELD' : 'NO_SHIELD') : (allowFarm2W ? 'CHARGED_THROW' : 'CUSTOM'));
          const inMvW = (it.tU === 'CHARGED_ATTACK' && it.aL === 'opp') ? (ev.inferredMoveName || null) : null;
          const chUserMvW = allowFarm2W ? (ev.inferredMoveName || null) : null;
          const chSwIdxW = (it.tU === 'SWAP' || isPostFaintSharp) ? ((it.aL === 'user') ? st.uIdx : -1) : null;
          const candBr = evaluateWatchWhatIfBranches({ uSpecs, oSpecs, revOpp: decSt.revOpp || revOpp, st: decSt, effSec: it.t, contextKind: ctxK, incomingOppMoveName: inMvW, chosenSwapIdx: chSwIdxW, chosenUserMoveName: chUserMvW, hasTimingLeak: false, isPostFaintSendIn: isPostFaintSharp }, 2);
          const altBrList = candBr.filter(b => !b.isActual && (allowFarm2W || b.actionKind !== 'FARM_2_FAST'));
          const topBr = altBrList[0];
          const altGap = topBr ? (topBr.wFog - postP.wFog) : 0;
          const isDrop = postP.wFog < prevP.wFog && altGap >= 0.08;
          const oSpCheck = oSpecs[decSt.oIdx] || oSpecs[0];
          const oCheapCheck = oSpCheck ? Math.min(lookupChargedStats(oSpCheck.c1, oSpCheck.meta.types[0]).energy || 45, lookupChargedStats(oSpCheck.c2, oSpCheck.meta.types[0]).energy || 55) : 45;
          const oppRemThreatW = st.oHp.some((h, oi) => oi < oSpecs.length && h > 0) || (preSt.oE[preSt.oIdx] || 0) >= oCheapCheck;
          const canPosSwingW = it.tU === 'SWAP' || isPostFaintSharp || (it.tU === 'CHARGED_ATTACK' && oppRemThreatW);
          if (topBr && (isDrop || (canPosSwingW && Math.abs(altGap) >= 0.08))) {
            const dFogS = isDrop ? Number((-altGap).toFixed(4)) : Number((postP.wFog - prevP.wFog).toFixed(4));
            const vS = isDrop ? (altGap >= 0.16 ? 'BLUNDER' : 'INACCURACY') : (dFogS >= 0.15 ? 'BRILLIANT' : 'GOOD_PIVOT');
            const bS = vS === 'BLUNDER' ? '??' : vS === 'INACCURACY' ? '?!' : vS === 'BRILLIANT' ? '!!' : '!';
            const infKindW = (it.tU === 'SWAP' || isPostFaintSharp)
              ? 'SWAP'
              : ((it.tU === 'CHARGED_ATTACK' && it.aL === 'opp') ? (ev.shielded ? 'SHIELD' : 'NO_SHIELD') : 'CHARGED_THROW');
            const oppActNm = (oSpecs[decSt.oIdx] || oSpecs[0] || {}).name || 'Opp';
            const uActNm = (uSpecs[st.uIdx] || uSpecs[0] || {}).name || 'Lead';
            const mvShrp = chUserMvW || 'Charged Attack';
            const oHpBS = typeof ev.hpBeforePct === 'number' ? ev.hpBeforePct : (preSt.oHp[preSt.oIdx] || 100);
            const oHpAS = st.oHp[decSt.oIdx] || 0;
            const fmtThrowShrp = (isPos) => {
              if (ev.shielded || Number(ev.oppShieldsRemaining) < preSt.oSh) {
                return isPos ? (uActNm + ' drew ' + oppActNm + "'s shield w/ " + mvShrp + ' (' + Math.round(postP.wFog * 100) + '% EV)') : (uActNm + ' threw ' + mvShrp + ' into ' + oppActNm + "'s shield (" + Math.round(postP.wFog * 100) + '% EV)');
              }
              if (oHpAS <= 0) return uActNm + " KO'd " + oppActNm + ' w/ ' + mvShrp + ' (' + Math.round(postP.wFog * 100) + '% EV)';
              return uActNm + ' landed ' + mvShrp + ' vs ' + oppActNm + ' (' + oHpBS + '→' + oHpAS + '% HP, ' + Math.round(postP.wFog * 100) + '% EV)';
            };
            const shrpActSum = isDrop
              ? (isPostFaintSharp
                ? ('Sent in ' + uActNm + ' vs ' + oppActNm + ' (' + (st.uHp[st.uIdx] || 100) + '% HP, post-faint)')
                : (it.tU === 'SWAP' && it.aL === 'user'
                  ? ('Swapped to ' + uActNm + ' vs ' + oppActNm + ' (' + Math.round(prevP.wFog * 100) + '%→' + Math.round(postP.wFog * 100) + '%)')
                  : (isOppSwTurn
                    ? ('Stayed in w/ ' + ((uSpecs[decSt.uIdx] || uSpecs[0] || {}).name || 'Lead') + ' vs swapped-in ' + oppActNm + ' (' + Math.round(postP.wFog * 100) + '% EV)')
                    : (allowFarm2W ? fmtThrowShrp(false) : (uActNm + ' vs ' + oppActNm + ' (' + Math.round(prevP.wFog * 100) + '%→' + Math.round(postP.wFog * 100) + '%)')))))
              : (isPostFaintSharp
                ? ('Sent in ' + uActNm + ' vs ' + oppActNm + ' (' + (st.uHp[st.uIdx] || 100) + '% HP, post-faint)')
                : ((it.tU === 'CHARGED_ATTACK' && it.aL === 'opp')
                  ? ((ev.shielded ? ('Shielded ' + oppActNm + "'s ") : ('Tanked ' + oppActNm + "'s ")) + (ev.inferredMoveName || 'Charged Move') + ' (' + Math.round(postP.wFog * 100) + '% EV)')
                  : (allowFarm2W ? fmtThrowShrp(true) : (uActNm + ' vs ' + oppActNm + ' (' + Math.round(prevP.wFog * 100) + '%→' + Math.round(postP.wFog * 100) + '%)'))));
            infs.push({ id: 'infshrp_' + (infCounter++), tSec: Number(it.t.toFixed(1)), kind: infKindW, verdict: vS, badge: bS, wBeforeFog: prevP.wFog, deltaFog: dFogS, deltaHind: dFogS, wAfterFog: postP.wFog, actualSummary: shrpActSum, bestAltSummary: topBr.label + ' (' + Math.round(topBr.wFog * 100) + '% EV)', preSt: Object.assign(decSt, { contextKind: ctxK, incomingOppMoveName: inMvW, chosenSwapIdx: chSwIdxW, chosenUserMoveName: chUserMvW, hasTimingLeak: false, isPostFaintSendIn: isPostFaintSharp }) });
          }
        }
        prevP = postP;
        infPhaseStartUH = st.uHp[st.uIdx] || infPhaseStartUH;
        infPhaseStartUE = st.uE[st.uIdx] || 0;
      }
      if (st.uSh >= 1 && bestSubUnsh && !infs.some(x => x.kind === 'NO_SHIELD' && Math.abs(x.tSec - bestSubUnsh.tSec) < 1.0)) {
        infs.push(bestSubUnsh);
      }
      const isWinRes = String((summaryHeader && summaryHeader.result) || (BOOT.SHARE_RESULT || "WIN")).toUpperCase().includes('WIN');
      curve.push({ tSec: Number(maxT.toFixed(1)), wBlind: isWinRes ? 1 : 0, wFog: isWinRes ? 1 : 0, wHind: isWinRes ? 1 : 0 });
      const buildWatchInflectionWhyLines = (inf, preStW, actBrW, bestAltBrW, revAtTW, dFogW) => {
        const uNm = shortWorkerPoke((uSpecs[preStW.uIdx] && uSpecs[preStW.uIdx].name) || 'Active');
        const oNm = shortWorkerPoke((oSpecs[preStW.oIdx] && oSpecs[preStW.oIdx].name) || 'Opp');
        const actStW = actBrW ? actBrW.st : null;
        const evPctW = Math.round((actBrW ? actBrW.wFog : (inf.wAfterFog || 0.5)) * 100);
        const sTxt = String(inf.actualSummary || '');
        let coreW = '';
        if (inf.kind === 'SHIELD') {
          const kHp = actStW ? actStW.uHp[preStW.uIdx] : preStW.uHp[preStW.uIdx];
          const kE = actStW ? actStW.uE[preStW.uIdx] : (preStW.uE[preStW.uIdx] || 0);
          const sLeft = actStW ? actStW.uSh : Math.max(0, (preStW.uSh || 1) - 1);
          coreW = 'Saved ' + uNm + ' (' + kHp + '% HP, ' + kE + 'E, ' + sLeft + 'S left)';
        } else if (inf.kind === 'NO_SHIELD') {
          const hB = preStW.uHp[preStW.uIdx] || 100;
          const hA = actStW ? actStW.uHp[preStW.uIdx] : Math.max(0, hB - 30);
          coreW = hA <= 0 ? (uNm + ' fainted (kept ' + (preStW.uSh || 0) + 'S)') : (uNm + ' ' + hB + '→' + hA + '% HP (kept ' + (preStW.uSh || 0) + 'S)');
        } else if (inf.kind === 'SWAP') {
          if (sTxt.includes('Sent in ')) {
            const oHpB = preStW.oHp[preStW.oIdx] || 100;
            const iIdx = (actStW && actStW.uIdx !== undefined) ? actStW.uIdx : ((preStW.chosenSwapIdx !== undefined && preStW.chosenSwapIdx !== null) ? preStW.chosenSwapIdx : preStW.uIdx);
            const iHp = (actStW && actStW.uHp[iIdx]) || preStW.uHp[iIdx] || 100;
            coreW = 'Post-faint send-in vs ' + oHpB + '% HP ' + oNm + ' (' + iHp + '% HP)';
          } else if (sTxt.startsWith('Stayed in') || sTxt.startsWith('Held ')) {
            coreW = 'Stayed w/ ' + uNm + ' (' + (preStW.uHp[preStW.uIdx] || 100) + '% HP, ' + (preStW.uE[preStW.uIdx] || 0) + 'E) vs ' + oNm;
          } else if (sTxt.includes('fainted holding')) {
            coreW = uNm + " KO'd holding " + (preStW.uE[preStW.uIdx] || 0) + 'E vs ' + oNm;
          } else {
            coreW = 'Saved ' + uNm + ' (' + (preStW.uHp[preStW.uIdx] || 100) + '% HP, ' + (preStW.uE[preStW.uIdx] || 0) + 'E) vs ' + oNm;
          }
        } else if (sTxt.includes('leaked') || sTxt.includes('on align')) {
          coreW = 'Leaked fast-move turns on ' + oNm + ' alignment';
        } else if (sTxt.includes('missed Farm-Down')) {
          coreW = 'Threw vs ' + (preStW.oHp[preStW.oIdx] || 0) + '% HP ' + oNm + ' instead of farming';
        } else if (sTxt.includes('missed overfarm')) {
          coreW = 'Threw early (' + (preStW.uE[preStW.uIdx] || 0) + 'E) before overfarming vs ' + oNm;
        } else if (sTxt.includes('Won CMP')) {
          coreW = 'Won CMP tie to KO ' + (preStW.oE[preStW.oIdx] || 0) + 'E ' + oNm;
        } else if (sTxt.includes('shield')) {
          const eP = preStW.uE[preStW.uIdx] || 0, eA = (actStW && actStW.uE[preStW.uIdx]) || 0;
          coreW = 'Spent ' + Math.max(35, eP - eA) + 'E into ' + oNm + ' shield (' + eA + 'E left)';
        } else {
          const oHpB = preStW.oHp[preStW.oIdx] || 100;
          const oHpA = (actStW && actStW.oHp[preStW.oIdx] !== undefined) ? actStW.oHp[preStW.oIdx] : oHpB;
          coreW = (oHpA <= 0 || sTxt.includes("KO'd")) ? ("KO'd " + oNm + ' (' + oHpB + '→0% HP)') : ('Chunked ' + oNm + ' ' + oHpB + '→' + oHpA + '% HP');
        }
        const condenseW = (tx, lim) => { const s = String(tx || '').replace(/\s+/g, ' ').trim(); return s.length <= lim ? s : (s.slice(0, lim - 1).trimEnd() + '…'); };
        const lgW = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
        const metaPriorsW = getWatchLeagueMetaPriors(lgW);
        const topPriorOppW = (revAtTW < 3 && bestAltBrW.priorRiskSpecies)
          ? [oSpecs[0], (revAtTW >= 2 && oSpecs[1]) ? oSpecs[1] : buildSingleOppSpec({ species: bestAltBrW.priorRiskSpecies, rawNameHasShadow: /shadow/i.test(String(bestAltBrW.priorRiskSpecies || '')) }, 1, lgW), oSpecs[2] || buildSingleOppSpec({ species: bestAltBrW.priorRiskSpecies, rawNameHasShadow: /shadow/i.test(String(bestAltBrW.priorRiskSpecies || '')) }, 2, lgW)]
          : oSpecs;
        const actStFull = rolloutWatchScenarioOneTurn(uSpecs, topPriorOppW, actStW || preStW, 480, 'aggressive_shield', 480, true, inf.tSec);
        const altStFull = rolloutWatchScenarioOneTurn(uSpecs, topPriorOppW, bestAltBrW.st || preStW, 480, 'aggressive_shield', 480, true, inf.tSec);
        const hindAltFull = revAtTW < 3 ? rolloutWatchScenarioOneTurn(uSpecs, oSpecs, bestAltBrW.st || preStW, 480, 'aggressive_shield', 480, true, inf.tSec) : null;
        let hindPrefW = '';
        if (revAtTW < 3 && oSpecs[2]) {
          const b3 = shortWorkerPoke(oSpecs[2].name);
          if ((hindAltFull && (hindAltFull.endProb - altStFull.endProb) <= -0.10 && dFogW < 0) || (hindAltFull && hindAltFull.winnerSide === 'user' && actStFull.winnerSide === 'opp' && dFogW >= 0)) {
            hindPrefW = 'Hindsight vs. actual ' + b3 + ' backline: ';
          }
        }
        const altKoW = (altStFull.milestones || []).find(m => m.kind === 'KO_EVENT' && m.actor === 'user');
        const actSwW = (actStFull.milestones || []).find(m => m.kind === 'SWAP_LOCK' && m.actor === 'opp');
        const altEndW = (altStFull.milestones || []).find(m => m.kind === 'ENDGAME_1V1');
        let actClauseW = 'lost midgame tempo race', altClauseW = altKoW ? (shortWorkerPoke(altKoW.subject) + ' KOs ' + shortWorkerPoke(altKoW.target)) : ('wins endgame (' + Math.round(altStFull.endProb * 100) + '% sim)');
        if (inf.kind === 'SHIELD' || inf.kind === 'NO_SHIELD' || altStFull.finalUShields > actStFull.finalUShields) {
          actClauseW = inf.kind === 'NO_SHIELD' ? (uNm + ' dropped early holding unused shields') : ('left closing line facing 0S endgame');
          altClauseW = 'keeps ' + (altEndW ? (shortWorkerPoke(altEndW.subject) + ' ' + altStFull.finalUShields + 'S') : (altStFull.finalUShields + 'S endgame')) + ' win-con';
        } else if (inf.kind === 'SWAP' || actSwW) {
          actClauseW = actSwW ? ('locked into ' + shortWorkerPoke(actSwW.subject) + ' 45s alignment') : ('conceded alignment vs ' + oNm);
          altClauseW = 'preserves switch alignment (' + Math.round(altStFull.endProb * 100) + '% sim)';
        } else if (hindPrefW) {
          actClauseW = 'exposed win-con before backline revealed';
          altClauseW = 'preserves coverage into unrevealed backline';
        }
        const actPartsW = [coreW];
        if (dFogW < 0 && actClauseW) actPartsW.push(actClauseW);
        else if (dFogW >= 0) actPartsW.push('outpaced opp endgame');
        actPartsW.push(evPctW + '% EV');
        const altCleanW = String(bestAltBrW.label || '').replace(/^[\u{1F300}-\u{1FAFF}\s🔄🛡️⏭️🧲⚖️⚡⏱️]+/u, '').trim() || bestAltBrW.detail || 'Alt line';
        return {
          actualWhy: condenseW(hindPrefW + actPartsW.join(' · '), 185),
          altWhy: condenseW(hindPrefW + altCleanW + ': ' + altClauseW + ' (' + Math.round(bestAltBrW.wFog * 100) + '% vs ' + evPctW + '% EV)', 185)
        };
      };
      const topCandidates = infs.sort((a, b) => Math.max(Math.abs(b.deltaFog), Math.abs(b.deltaHind) * 0.85) - Math.max(Math.abs(a.deltaFog), Math.abs(a.deltaHind) * 0.85)).slice(0, 8);
      const verifiedWatchInfs = [];
      for (const inf of topCandidates) {
        if (!inf.preSt) { verifiedWatchInfs.push(inf); continue; }
        const vSnap = {
          uSpecs,
          oSpecs,
          revOpp: inf.revAtT || inf.preSt.revOpp || 2,
          st: inf.preSt,
          effSec: inf.tSec,
          contextKind: inf.preSt.contextKind || inf.kind,
          incomingOppMoveName: inf.preSt.incomingOppMoveName || null,
          chosenSwapIdx: inf.preSt.chosenSwapIdx !== undefined ? inf.preSt.chosenSwapIdx : null,
          chosenUserMoveName: inf.preSt.chosenUserMoveName || null,
          hasTimingLeak: Boolean(inf.preSt.hasTimingLeak),
          isPostFaintSendIn: Boolean(inf.preSt.isPostFaintSendIn)
        };
        const vBrs = evaluateWatchWhatIfBranches(vSnap, 2);
        const allowF2 = (inf.preSt.contextKind || inf.kind) === 'CHARGED_THROW';
        const actBr = vBrs.find(b => b.isActual);
        const altBrList = vBrs.filter(b => !b.isActual && (allowF2 || b.actionKind !== 'FARM_2_FAST'));
        const bestAltBr = inf.deltaFog < 0
          ? altBrList.slice().sort((a, b) => b.wFog - a.wFog)[0]
          : altBrList.slice().sort((a, b) => a.wFog - b.wFog)[0];
        if (!bestAltBr) {
          const wB = typeof inf.wBeforeFog === 'number' ? inf.wBeforeFog : (typeof inf.wAfterFog === 'number' ? inf.wAfterFog : 0.5);
          const wA = typeof inf.wAfterFog === 'number' ? inf.wAfterFog : wB;
          if (Math.min(wB, wA) >= 0.90) continue;
          verifiedWatchInfs.push(inf);
          continue;
        }
        if (actBr && bestAltBr) {
          const vDelta = Number((actBr.wFog - bestAltBr.wFog).toFixed(4));
          const vDeltaHind = Number((actBr.wHind - bestAltBr.wHind).toFixed(4));
          const wFloorBefore = Math.min(typeof inf.wBeforeFog === 'number' ? inf.wBeforeFog : actBr.wFog, actBr.wFog);
          const wFloorCached = Math.min(typeof inf.wBeforeFog === 'number' ? inf.wBeforeFog : (typeof inf.wAfterFog === 'number' ? inf.wAfterFog : 0.5), typeof inf.wAfterFog === 'number' ? inf.wAfterFog : 0.5);
          if ((wFloorBefore >= 0.90 || wFloorCached >= 0.90) && Math.abs(vDelta) < 0.05 && Math.abs(vDeltaHind) < 0.05) {
            continue;
          }
          if (inf.verdict !== 'SOUND_EV_PUNISH') {
            inf.deltaFog = vDelta;
            if (vDelta <= -0.16) { inf.verdict = 'BLUNDER'; inf.badge = '??'; }
            else if (vDelta <= -0.07) { inf.verdict = 'INACCURACY'; inf.badge = '?!'; }
            else if (vDelta >= -0.04 && vDeltaHind <= -0.16) { inf.verdict = 'SOUND_EV_PUNISH'; inf.badge = '🎲'; }
            else if (vDelta >= 0.14) { inf.verdict = 'BRILLIANT'; inf.badge = '!!'; }
            else if (vDelta >= 0.06) { inf.verdict = 'GOOD_PIVOT'; inf.badge = '!'; }
            else if (Math.abs(vDelta) < 0.06) {
              inf.verdict = vDelta >= 0 ? 'GOOD_PIVOT' : 'INACCURACY';
              inf.badge = vDelta >= 0 ? '!' : '?!';
            }
          }
          inf.revAtT = vSnap.revOpp;
          inf.pvSummary = actBr ? actBr.pvSummary : '';
          const whyRes = buildWatchInflectionWhyLines(inf, inf.preSt, actBr, bestAltBr, vSnap.revOpp, vDelta);
          inf.actualWhy = whyRes.actualWhy;
          inf.altWhy = whyRes.altWhy;
          if (typeof bestAltBr.wFogLow === 'number') inf.wAltLow = bestAltBr.wFogLow;
          if (typeof bestAltBr.wFogHigh === 'number') inf.wAltHigh = bestAltBr.wFogHigh;
        } else if (bestAltBr) {
          inf.revAtT = vSnap.revOpp;
          inf.pvSummary = '';
          const whyRes = buildWatchInflectionWhyLines(inf, inf.preSt, null, bestAltBr, vSnap.revOpp, inf.deltaFog);
          inf.actualWhy = whyRes.actualWhy;
          inf.altWhy = whyRes.altWhy;
        }
        verifiedWatchInfs.push(inf);
      }
      const topInfs = verifiedWatchInfs.sort((a, b) => Math.max(Math.abs(b.deltaFog), Math.abs(b.deltaHind) * 0.85) - Math.max(Math.abs(a.deltaFog), Math.abs(a.deltaHind) * 0.85)).slice(0, 6).sort((a, b) => a.tSec - b.tSec);
      const annotations = [];
      for (const inf of topInfs) {
        const dp = Math.round(inf.deltaFog * 100);
        const dh = Math.round(inf.deltaHind * 100);
        const shortAct = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary, inf.deltaFog);
        const pctStr = inf.verdict === 'SOUND_EV_PUNISH'
          ? ((dh >= 0 ? '+' : '') + dh + '% Hind • ' + (dp >= 0 ? '+' : '') + dp + '% EV')
          : ((dp >= 0 ? '+' : '') + dp + '% EV');
        const annCat = inf.kind === 'CHARGED_THROW' ? 'TIMING' : (inf.kind === 'SWAP' ? 'SWAP' : 'SHIELD');
        annotations.push({ tSec: inf.tSec, category: annCat, badge: inf.badge, headline: '@' + inf.tSec.toFixed(0) + 's ' + shortAct + ' (' + pctStr + ')', detail: 'Alt: ' + inf.bestAltSummary + (inf.pvSummary ? (' • ' + inf.pvSummary) : ''), deltaFog: inf.deltaFog });
      }
      for (const th of throws) {
        if ((th.verdict === 'ALIGNMENT_LEAK' || th.verdict === 'SUBOPTIMAL') && th.avoidableTurnsLeaked > 0 && !annotations.some(a => Math.abs(a.tSec - th.tSec) < 1.2 && a.category === 'TIMING')) {
          annotations.push({ tSec: th.tSec, category: 'TIMING', badge: '⚡', headline: '@' + th.tSec.toFixed(0) + 's ⏱️ Leaked ' + th.avoidableTurnsLeaked + ' Turn' + (th.avoidableTurnsLeaked === 1 ? '' : 's') + ': ' + th.moveName + ' vs ' + th.oppSpecies, detail: 'Wait 1 fast', deltaFog: 0 });
        }
      }
      annotations.sort((a, b) => a.tSec - b.tSec);
      watchCoachAudit = { moveTiming: { grade, pct, optimalCount: optCnt, tacticalCount: tactCnt, eligibleCount: elig, avoidableTurnsLeaked: totLeaked, freeTurnsDenied: totDenied, throws }, winProbCurve: curve, inflections: topInfs, annotations, maxT, uSpecs, oSpecs };
    }

    function watchInfSwing(inf) {
      return Math.max(Math.abs(Number(inf && inf.deltaFog) || 0), Math.abs(Number(inf && inf.deltaHind) || 0) * 0.85);
    }
    function getWatchMaxUnlockedInfs() {
      if (HAS_SHARER_FULL_COACH) return 6;
      if (HAS_SHARER_TIMING) return 1;
      return (summaryHeader && Number(summaryHeader.gblSetSlotIndex) === 1) ? 1 : 0;
    }

    function renderWatchCoachStrip() {
      const strip = document.getElementById('watch-coach-strip');
      const sparkBox = document.getElementById('winprob-sparkline-box');
      const banner = document.getElementById('live-coach-banner');
      const pill = document.getElementById('watch-timing-pill');
      const noteBtn = document.getElementById('btn-watch-note');
      const inviteBtn = document.getElementById('btn-watch-invite-coach');
      const whatIfBtn = document.getElementById('btn-watch-whatif');
      if (noteBtn) noteBtn.style.display = (HAS_VALID_REVIEW_TOKEN || IS_REPLAY_OWNER) ? 'inline-flex' : 'none';
      if (inviteBtn) inviteBtn.style.display = (IS_REPLAY_OWNER && EFFECTIVE_SHARER_TIER === 'vip') ? 'inline-flex' : 'none';
      if (!strip || !sparkBox || !banner || !pill) return;
      const hasAudit = Boolean(
        watchCoachAudit && (
          watchCoachAudit.moveTiming.eligibleCount > 0 ||
          watchCoachAudit.inflections.length > 0 ||
          (HAS_SHARER_FULL_COACH && Array.isArray(watchCoachAudit.winProbCurve) && watchCoachAudit.winProbCurve.length >= 2)
        )
      );
      const hasNoteTools = HAS_VALID_REVIEW_TOKEN || IS_REPLAY_OWNER || (Array.isArray(customWatchAnnotations) && customWatchAnnotations.length > 0);
      if (whatIfBtn) whatIfBtn.style.display = hasAudit ? 'inline-flex' : 'none';
      if (!hasAudit && !hasNoteTools) {
        strip.classList.remove('visible');
        return;
      }
      strip.classList.add('visible');
      banner.style.display = 'flex';
      const mt = (watchCoachAudit && watchCoachAudit.moveTiming) || { eligibleCount: 0, avoidableTurnsLeaked: 0, optimalCount: 0, grade: 'N/A', pct: 0 };
      if (mt.eligibleCount > 0) {
        pill.style.display = '';
        if (HAS_SHARER_TIMING) {
          pill.className = 'watch-timing-pill' + (mt.grade === 'D' ? ' bad' : (mt.grade === 'B' || mt.grade === 'C') ? ' warn' : '');
          pill.textContent = '⏱️ ' + mt.grade + ' (' + mt.pct + '% • -' + mt.avoidableTurnsLeaked + 'T)';
        } else {
          pill.className = 'watch-timing-pill locked';
          pill.textContent = '🔒 Timing (' + (mt.avoidableTurnsLeaked > 0 ? mt.avoidableTurnsLeaked + 'T Leaked' : mt.eligibleCount + ' Throws') + ')';
        }
      } else {
        pill.style.display = 'none';
      }
      const legendRow = document.getElementById('winprob-legend-row');
      const curve = (watchCoachAudit && watchCoachAudit.winProbCurve) || [];
      const infList = (watchCoachAudit && watchCoachAudit.inflections) || [];
      const maxT = Math.max(10, (watchCoachAudit && watchCoachAudit.maxT) || 90);
      watchSparkMaxT = maxT;
      const maxInfs = getWatchMaxUnlockedInfs();
      const shownInfs = infList.slice().sort((a, b) => watchInfSwing(b) - watchInfSwing(a)).slice(0, maxInfs);
      const isDeskSpark = isWatchDesktopSidebar();
      const sparkToggleBtnHtml = '<button type="button" class="winprob-toggle-btn" onclick="toggleWatchSparkline()" title="Show or hide FoW Win % graph">' + (watchSparklineHidden ? 'Show Graph ▾' : 'Hide ▴') + '</button>';
      if (HAS_SHARER_FULL_COACH && curve.length >= 2) {
        document.documentElement.classList.toggle('watch-spark-hidden', Boolean(watchSparklineHidden));
        const hasBlindWatch = curve.some(p => typeof p.wBlind === 'number');
        const whatIfTag = (Array.isArray(activeWatchWhatIfCurve) && activeWatchWhatIfCurve.length >= 2 && activeWatchWhatIfSummary)
          ? (' · <span style="color:#fbbf24;font-weight:800">┈┈ ✨ What-If: ' + escapeHtmlText(activeWatchWhatIfSummary) + '</span>')
          : '';
        if (watchSparklineHidden) {
          if (legendRow) {
            legendRow.style.display = 'flex';
            legendRow.innerHTML = '<span><strong>📈 FoW Win %</strong>' + whatIfTag + '</span><span class="winprob-legend-right">' + sparkToggleBtnHtml + '</span>';
          }
          sparkBox.style.display = 'none';
        } else {
          const sparkH = isDeskSpark ? 48 : 38;
          if (legendRow) {
            legendRow.style.display = 'flex';
            legendRow.innerHTML = '<span><strong>📈 FoW Win %:</strong> <span style="color:#34d399">● &gt;55%</span> · <span style="color:#38bdf8">● 45–55%</span> · <span style="color:#fb7185">● &lt;45%</span>' + (hasBlindWatch ? ' · <span style="color:#94a3b8;font-weight:700">┈┈ Blind</span>' : '') + ' · <span style="color:#d8b4fe;font-weight:800">┈┈ Hindsight</span>' + whatIfTag + '</span><span class="winprob-legend-right"><span style="color:#34d399">● Good</span> <span style="color:#f43f5e">● Leak</span> <span style="color:#facc15">● RNG</span> ' + sparkToggleBtnHtml + '</span>';
          }
          sparkBox.style.display = 'block';
          sparkBox.style.height = sparkH + 'px';
          sparkBox.innerHTML = buildWorkerColorWinProbSvgHtml(curve, shownInfs, maxT, 'watch', sparkH, true, escapeHtmlText, activeWatchWhatIfCurve, activeWatchWhatIfPositive);
          sparkBox.onclick = (ev) => {
            const rect = sparkBox.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
            const vDur = Number(video.duration) || (maxT / mp4TimeCompressionRatio);
            video.currentTime = frac * vDur;
            syncHudFrame();
          };
          const phSync = document.getElementById('winprob-playhead');
          if (phSync && video) {
            const curPlayS = (Number(video.currentTime) || 0) * mp4TimeCompressionRatio;
            const pxS = Math.max(3, Math.min(397, (curPlayS / Math.max(10, maxT)) * 400)).toFixed(1);
            phSync.setAttribute('x1', pxS);
            phSync.setAttribute('x2', pxS);
          }
        }
      } else if (shownInfs.length > 0) {
        document.documentElement.classList.toggle('watch-spark-hidden', Boolean(watchSparklineHidden));
        if (watchSparklineHidden) {
          if (legendRow) {
            legendRow.style.display = 'flex';
            legendRow.innerHTML = '<span><strong>🎯 Turning Point Spotlight</strong></span><span class="winprob-legend-right">' + sparkToggleBtnHtml + '</span>';
          }
          sparkBox.style.display = 'none';
        } else {
          if (legendRow) {
            legendRow.style.display = 'flex';
            legendRow.innerHTML = '<span><strong>🎯 Turning Point Spotlight:</strong> <span style="color:#34d399">● Good</span> · <span style="color:#f43f5e">● Leak</span> · <span style="color:#facc15">● RNG</span></span><span class="winprob-legend-right"><span style="color:#94a3b8">Tap bar to jump</span> ' + sparkToggleBtnHtml + '</span>';
          }
          sparkBox.style.display = 'block';
          const W = 400, H = 20;
          const tx = t => Math.max(6, Math.min(W - 6, (t / maxT) * W));
          const inf = shownInfs[0];
          const col = inf.verdict === 'SOUND_EV_PUNISH' ? '#facc15' : inf.deltaFog < 0 ? '#f43f5e' : '#34d399';
          sparkBox.style.height = '20px';
          sparkBox.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><line x1="0" y1="10" x2="' + W + '" y2="10" stroke="#334155" stroke-width="1.5"/><circle cx="' + tx(inf.tSec).toFixed(1) + '" cy="10" r="4" fill="' + col + '" stroke="#020617" stroke-width="1"/><line id="winprob-playhead" x1="3" y1="0" x2="3" y2="20" stroke="#f8fafc" stroke-width="1.5" opacity="0.9"/></svg>';
          sparkBox.onclick = () => {
            video.currentTime = Math.max(0, inf.tSec - 2.0) / mp4TimeCompressionRatio;
            syncHudFrame();
          };
        }
      } else {
        document.documentElement.classList.remove('watch-spark-hidden');
        if (legendRow) legendRow.style.display = 'none';
        sparkBox.style.display = 'none';
      }
      updateLiveCoachBanner(0);
      if (isWatchNoteDrawerOpen) renderWatchNoteDrawer();
    }

    function updateLiveCoachBanner(curSec) {
      const callout = document.getElementById('live-coach-callout');
      if (!callout) return;
      const maxUnlocked = watchCoachAudit ? getWatchMaxUnlockedInfs() : 0;
      const infList = (watchCoachAudit && watchCoachAudit.inflections) || [];
      const unlockedInfs = infList
        .slice()
        .sort((a, b) => watchInfSwing(b) - watchInfSwing(a))
        .slice(0, maxUnlocked);
      const autoAnns = watchCoachAudit
        ? (watchCoachAudit.annotations || []).filter(a => {
            if (HAS_SHARER_FULL_COACH) return true;
            if (HAS_SHARER_TIMING) {
              return a.category === 'TIMING' || unlockedInfs.some(inf => Math.abs(a.tSec - inf.tSec) < 0.5);
            }
            return unlockedInfs.some(inf => Math.abs(a.tSec - inf.tSec) < 0.5);
          })
        : [];
      const customAnns = Array.isArray(customWatchAnnotations) ? customWatchAnnotations : [];
      const merged = customAnns.concat(autoAnns);
      const active = merged.find(a => Math.abs(curSec - Number(a.tSec || 0)) <= 3.5);
      if (active) {
        callout.textContent = (active.headline || '') + (active.detail ? (' · ' + active.detail) : '');
      } else if (customAnns.length > 0 && autoAnns.length === 0) {
        callout.textContent = (customAnns[0].headline || 'Note') + (customAnns[0].detail ? (' · ' + customAnns[0].detail) : '');
      } else if (autoAnns.length > 0) {
        callout.textContent = (maxUnlocked === 1 && !HAS_SHARER_TIMING ? '🎁 Daily Deep Dive: ' : '🎯 Top Moment: ') + autoAnns[0].headline;
      } else if (maxUnlocked === 0 && infList.length > 0) {
        callout.textContent = '🔒 ' + infList.length + ' Turning Point(s) detected — Unlock in Supporter ($2) / Legend Pro';
      } else if (watchCoachAudit && HAS_SHARER_TIMING && watchCoachAudit.moveTiming.eligibleCount > 0) {
        callout.textContent = '⏱️ Optimal Timing: ' + watchCoachAudit.moveTiming.optimalCount + '/' + watchCoachAudit.moveTiming.eligibleCount + ' throws';
      } else if (HAS_VALID_REVIEW_TOKEN || IS_REPLAY_OWNER) {
        callout.textContent = '🎓 Review Mode Ready • Tap Note to annotate current timestamp';
      } else {
        callout.textContent = '📊 Deterministic Replay Coach Active';
      }
    }

    function buildCurrentWatchMidBattleState() {
      const vidEl = document.getElementById('replay-video');
      const effSec = (vidEl ? (Number(vidEl.currentTime) || 0) : 0) * mp4TimeCompressionRatio;
      const curF = (typeof findFrameAtSec === 'function' ? findFrameAtSec(effSec) : null) || frames[0] || {};
      const uSpecs = getResolvedUserSpecs();
      const oSpecs = getAllResolvedOppSpecs();
      const uIdx = Math.max(0, Math.min(2, Number(manualUserSlotOverride !== null ? manualUserSlotOverride : (curF.userActiveIndex ?? curF.activeUserIdx ?? 0)) || 0));
      let oIdx = Math.max(0, Math.min(Math.max(0, oSpecs.length - 1), Number(manualOppSlotOverride !== null ? manualOppSlotOverride : (curF.oppActiveIndex ?? curF.activeOppIdx ?? 0)) || 0));
      if (curF.oppActiveSpecies && manualOppSlotOverride === null && oSpecs.length > 0) {
        const fBase = cleanBaseSpeciesKey(curF.oppActiveSpecies);
        const mi = oSpecs.findIndex(o => cleanBaseSpeciesKey(o.name) === fBase);
        if (mi >= 0) oIdx = mi;
      }
      const clampHp = (v) => (typeof v === 'number' && v >= 0 ? Math.max(0, Math.min(100, Math.round(v))) : 100);
      const clampE = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0);
      const uHp = [0, 1, 2].map(i => clampHp((curF.userSlotHpPct && curF.userSlotHpPct[i] !== undefined) ? curF.userSlotHpPct[i] : (i === uIdx ? curF.userHpPct : 100)));
      const oHp = [0, 1, 2].map(i => clampHp((curF.oppSlotHpPct && curF.oppSlotHpPct[i] !== undefined) ? curF.oppSlotHpPct[i] : (i === oIdx ? curF.oppHpPct : 100)));
      const uE = [0, 1, 2].map(i => clampE((curF.userSlotEnergy && curF.userSlotEnergy[i] !== undefined) ? curF.userSlotEnergy[i] : (i === uIdx ? curF.userEnergy : 0)));
      const oE = [0, 1, 2].map(i => clampE((curF.oppSlotEnergy && curF.oppSlotEnergy[i] !== undefined) ? curF.oppSlotEnergy[i] : (i === oIdx ? curF.oppEnergy : 0)));
      const uSh = Math.max(0, Math.min(2, Number(manualUserShieldsOverride !== null ? manualUserShieldsOverride : (curF.userShields ?? 2))));
      const oSh = Math.max(0, Math.min(2, Number(manualOppShieldsOverride !== null ? manualOppShieldsOverride : (curF.oppShields ?? 2))));
      const uSwSec = Math.max(0, Math.min(45, Math.round(Number(curF.playerSwapRemainingSec ?? Math.ceil((curF.userSwitchClockMs || 0) / 1000)) || 0)));
      const oSwSec = Math.max(0, Math.min(45, Math.round(Number(curF.oppSwapRemainingSec ?? Math.ceil((curF.oppSwitchClockMs || 0) / 1000)) || 0)));
      const revOpp = Math.max(1, Math.min(3, (Array.isArray(curF.revealedOppSpecies) && curF.revealedOppSpecies.length) || oSpecs.length || 1));
      return { effSec, uSpecs, oSpecs, revOpp, st: { uIdx, oIdx, uHp, oHp, uE, oE, uSh, oSh, uSwSec, oSwSec } };
    }

    function evaluateWatchWhatIfBranches(snap, searchDepthOpt) {
      const { uSpecs, oSpecs, revOpp } = snap;
      if (!uSpecs.length || !oSpecs.length) return [];
      const effDepth = Math.max(1, Math.min(3, Number(searchDepthOpt) || 3));
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const metaPriors = getWatchLeagueMetaPriors(lg);
      const { actualPool: fullPool, scenarios } = buildWatchEnsembleScenarios(oSpecs, revOpp, metaPriors, lg, effDepth >= 3 ? 4 : 3);
      const cloneSt = (s) => ({
        uIdx: s.uIdx,
        oIdx: s.oIdx,
        uHp: [...s.uHp],
        oHp: [...s.oHp],
        uE: [...s.uE],
        oE: [...s.oE],
        uSh: s.uSh,
        oSh: s.oSh,
        uSwSec: s.uSwSec,
        oSwSec: s.oSwSec,
        uAtkStg: [...(s.uAtkStg || [0, 0, 0])],
        uDefStg: [...(s.uDefStg || [0, 0, 0])],
        oAtkStg: [...(s.oAtkStg || [0, 0, 0])],
        oDefStg: [...(s.oDefStg || [0, 0, 0])],
        uMorpekoHangry: [...(s.uMorpekoHangry || [false, false, false])],
        oMorpekoHangry: [...(s.oMorpekoHangry || [false, false, false])],
        uCd: s.uCd || 0,
        oCd: s.oCd || 0
      });
      const st = cloneSt(snap.st);
      const rawUIdxW = Math.min(st.uIdx, Math.max(0, uSpecs.length - 1));
      const wasPreFaintActiveW = (st.uHp[rawUIdxW] || 0) <= 0;
      const ctxKind = (snap && snap.contextKind) || 'CUSTOM';
      const isFaintSendInW = Boolean(snap && snap.isPostFaintSendIn) || (ctxKind === 'SWAP' && wasPreFaintActiveW);
      let uIdx = rawUIdxW;
      let oIdx = Math.min(st.oIdx, Math.max(0, fullPool.length - 1));
      if ((st.uHp[uIdx] || 0) <= 0) {
        const aliveU = [0, 1, 2].find(ui => ui < uSpecs.length && (st.uHp[ui] || 0) > 0);
        if (aliveU !== undefined) uIdx = aliveU;
        else st.uHp[uIdx] = 25;
      }
      if ((st.oHp[oIdx] || 0) <= 0) {
        const aliveO = [0, 1, 2].find(oi => oi < fullPool.length && (st.oHp[oi] || 0) > 0);
        if (aliveO !== undefined) oIdx = aliveO;
        else st.oHp[oIdx] = 25;
      }
      st.uIdx = uIdx;
      st.oIdx = oIdx;
      const uMon = uSpecs[uIdx], oMon = fullPool[oIdx];

      const evalDeep = (curSt, allowCounter) => evaluateWatchBranchExpectiminimax(uSpecs, fullPool, scenarios, curSt, effDepth, allowCounter, revOpp);

      const pickAlive = (hpArr, exc) => {
        const al = [0, 1, 2].filter(i => i !== exc && i < uSpecs.length && (hpArr[i] || 0) > 0);
        return al.length ? al[0] : exc;
      };
      const out = [];
      const isIncomingLock = ctxKind === 'SHIELD' || ctxKind === 'NO_SHIELD';
      const oCheap = Math.min(lookupChargedStats(oMon.c1, oMon.meta.types[0]).energy || 45, lookupChargedStats(oMon.c2, oMon.meta.types[0]).energy || 55);
      const hasIncomingW = !isFaintSendInW && (isIncomingLock || Boolean(snap && snap.incomingOppMoveName) || (ctxKind === 'CUSTOM' && (st.oE[oIdx] || 0) >= oCheap));
      if (hasIncomingW && st.uHp[uIdx] > 0 && st.oHp[oIdx] > 0) {
        const stOHang = Boolean(st.oMorpekoHangry && st.oMorpekoHangry[oIdx]);
        let oMv = (snap && snap.incomingOppMoveName) || '';
        if (!oMv) {
          const allOMvs = [oMon.c1, oMon.c2, oMon.c3].filter(Boolean);
          const maxAffE = Math.max(oCheap, st.oE[oIdx] || 0);
          const affOMvs = allOMvs.filter(cm => Math.max(35, Math.min(100, lookupChargedStats(cm, oMon.meta.types[0]).energy || 50)) <= maxAffE);
          const candPoolMvs = affOMvs.length ? affOMvs : allOMvs;
          let bOppD = -1;
          for (const cm of candPoolMvs) {
            const dm = calcChargedDmgPct(oMon.meta, uMon.meta, cm, oMon.isShadow, uMon.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[uIdx] || 0, 4, stOHang).pct;
            if (dm > bOppD) { bOppD = dm; oMv = cm; }
          }
          if (!oMv) oMv = oMon.c1 || 'Charged Attack';
        }
        const cSt = lookupChargedStats(oMv, oMon.meta.types[0]);
        const cCost = Math.max(35, Math.min(100, cSt.energy || 45));
        const dPct = calcChargedDmgPct(oMon.meta, uMon.meta, oMv, oMon.isShadow, uMon.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[uIdx] || 0, 4, stOHang).pct;
        let shieldWFogW = null;
        if (st.uSh > 0) {
          const sSt = cloneSt(st); sSt.uSh = Math.max(0, st.uSh - 1); sSt.uHp[uIdx] = Math.max(1, sSt.uHp[uIdx] - 1); sSt.oE[oIdx] = Math.max(0, sSt.oE[oIdx] - cCost);
          applyWatchMoveBuffStages(oMv, true, sSt.oAtkStg, sSt.oDefStg, oIdx, sSt.uAtkStg, sSt.uDefStg, uIdx);
          if (isMorpekoSpecies(oMon.name)) sSt.oMorpekoHangry[oIdx] = !sSt.oMorpekoHangry[oIdx];
          const p = evalDeep(sSt, false);
          shieldWFogW = p.wFog;
          out.push({ actionKind: 'SHIELD', isActual: ctxKind === 'SHIELD', label: '🛡️ Shield ' + oMv, detail: shortWorkerPoke(uMon.name) + ' (' + sSt.uHp[uIdx] + '% HP, ' + sSt.uSh + 'S left)', pvSummary: p.pvSummary, priorRiskSpecies: p.priorRiskSpecies || null, priorRiskWeightPct: p.priorRiskWeightPct || null, wFog: p.wFog, wFogLow: p.wFogLow, wFogHigh: p.wFogHigh, wHind: p.wHind, searchDepth: p.searchDepth, st: sSt });
        }
        const nSt = cloneSt(st); nSt.oE[oIdx] = Math.max(0, nSt.oE[oIdx] - cCost); nSt.uHp[uIdx] = Math.max(0, nSt.uHp[uIdx] - dPct);
        applyWatchMoveBuffStages(oMv, false, nSt.oAtkStg, nSt.oDefStg, oIdx, nSt.uAtkStg, nSt.uDefStg, uIdx);
        if (isMorpekoSpecies(oMon.name)) nSt.oMorpekoHangry[oIdx] = !nSt.oMorpekoHangry[oIdx];
        if (nSt.uHp[uIdx] <= 0) { nSt.uE[uIdx] = 0; nSt.uAtkStg[uIdx] = 0; nSt.uDefStg[uIdx] = 0; nSt.uMorpekoHangry[uIdx] = false; nSt.uIdx = pickAlive(nSt.uHp, uIdx); }
        const np = evalDeep(nSt, false);
        out.push({ actionKind: 'NO_SHIELD', isActual: ctxKind === 'NO_SHIELD', label: '💥 Tank ' + oMv + ' (' + st.uSh + 'S saved)', detail: nSt.uHp[uIdx] <= 0 ? (shortWorkerPoke(uMon.name) + ' faints') : (shortWorkerPoke(uMon.name) + ' drops to ' + nSt.uHp[uIdx] + '% HP'), pvSummary: np.pvSummary, priorRiskSpecies: np.priorRiskSpecies || null, priorRiskWeightPct: np.priorRiskWeightPct || null, wFog: np.wFog, wFogLow: np.wFogLow, wFogHigh: np.wFogHigh, wHind: np.wHind, searchDepth: np.searchDepth, st: nSt });
        const bestNonCatchWFogW = Math.max(shieldWFogW !== null ? shieldWFogW : 0, np.wFog);
        if (st.uSwSec <= 0 && uSpecs.length >= 2 && bestNonCatchWFogW < 0.88) {
          for (let ci = 0; ci < Math.min(3, uSpecs.length); ci++) {
            if (ci === uIdx || (st.uHp[ci] || 0) <= 0 || cleanBaseSpeciesKey(uSpecs[ci].name) === cleanBaseSpeciesKey(uMon.name)) continue;
            const cSpec = uSpecs[ci];
            const cDmg = calcChargedDmgPct(oMon.meta, cSpec.meta, oMv, oMon.isShadow, cSpec.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[ci] || 0, 4, stOHang).pct;
            const caSt = cloneSt(st); caSt.oE[oIdx] = Math.max(0, (caSt.oE[oIdx] || 0) - cCost);
            caSt.uAtkStg[uIdx] = 0; caSt.uDefStg[uIdx] = 0; caSt.uMorpekoHangry[uIdx] = false;
            caSt.uHp[ci] = Math.max(0, (caSt.uHp[ci] || 100) - cDmg);
            caSt.uSwSec = 45;
            applyWatchMoveBuffStages(oMv, false, caSt.oAtkStg, caSt.oDefStg, oIdx, caSt.uAtkStg, caSt.uDefStg, ci);
            if (isMorpekoSpecies(oMon.name)) caSt.oMorpekoHangry[oIdx] = !caSt.oMorpekoHangry[oIdx];
            if (caSt.uHp[ci] > 0) caSt.uIdx = ci; else { caSt.uE[ci] = 0; caSt.uAtkStg[ci] = 0; caSt.uDefStg[ci] = 0; caSt.uMorpekoHangry[ci] = false; caSt.uIdx = pickAlive(caSt.uHp, ci); }
            const cap = evalDeep(caSt, true);
            if ((cap.wFog - bestNonCatchWFogW) < 0.05) continue;
            out.push({ actionKind: 'CATCH_ON_SLOT', isActual: false, label: '🪤 Catch ' + oMv + ' on ' + cSpec.name, detail: caSt.uHp[ci] > 0 ? (shortWorkerPoke(cSpec.name) + ' (' + caSt.uHp[ci] + '% HP)') : ('Sac-catch on ' + shortWorkerPoke(cSpec.name)), pvSummary: cap.pvSummary, priorRiskSpecies: cap.priorRiskSpecies || null, priorRiskWeightPct: cap.priorRiskWeightPct || null, wFog: cap.wFog, wFogLow: cap.wFogLow, wFogHigh: cap.wFogHigh, wHind: cap.wHind, searchDepth: cap.searchDepth, st: caSt });
          }
        }
      }
      if (!isIncomingLock && !isFaintSendInW && st.uHp[uIdx] > 0 && st.oHp[oIdx] > 0) {
        const chUserMvNorm = String((snap && snap.chosenUserMoveName) || '').trim().toLowerCase();
        const validChUserMv = chUserMvNorm && chUserMvNorm !== 'charged attack' && chUserMvNorm !== 'charged move' ? chUserMvNorm : '';
        if (ctxKind === 'CHARGED_THROW' && validChUserMv) {
          const chUSt = lookupChargedStats(validChUserMv, uMon.meta.types[0]);
          const chUCost = Math.max(35, Math.min(100, chUSt.energy || 45));
          if ((st.uE[uIdx] || 0) < chUCost) st.uE[uIdx] = chUCost;
        }
        const uMvRaw = [uMon.c1, uMon.c2, uMon.c3].filter(Boolean);
        if (validChUserMv && !uMvRaw.some(x => x.trim().toLowerCase() === validChUserMv)) {
          uMvRaw.unshift(String(snap.chosenUserMoveName).trim());
        }
        const uMvList = uMvRaw.filter(mv => {
          const mc = Math.max(35, Math.min(100, lookupChargedStats(mv, uMon.meta.types[0]).energy || 45));
          return (st.uE[uIdx] || 0) >= mc;
        });
        const matchedWtIdx = validChUserMv
          ? Math.max(0, uMvList.findIndex(mv => mv.trim().toLowerCase() === validChUserMv))
          : 0;
        let wtIdx = 0;
        const stUHang = Boolean(st.uMorpekoHangry && st.uMorpekoHangry[uIdx]);
        for (const mv of uMvList) {
          const ms = lookupChargedStats(mv, uMon.meta.types[0]);
          const mc = Math.max(35, Math.min(100, ms.energy || 45));
          const d = calcChargedDmgPct(uMon.meta, oMon.meta, mv, uMon.isShadow, oMon.isShadow, st.uAtkStg[uIdx] || 0, st.oDefStg[oIdx] || 0, uMon.plusMoveLevel, stUHang).pct;
          const baseT = cloneSt(st); baseT.uE[uIdx] = Math.max(0, baseT.uE[uIdx] - mc);
          if (isMorpekoSpecies(uMon.name)) baseT.uMorpekoHangry[uIdx] = !baseT.uMorpekoHangry[uIdx];
          let chSt = baseT, chP, desc;
          if (baseT.oSh <= 0) {
            baseT.oHp[oIdx] = Math.max(0, baseT.oHp[oIdx] - d);
            applyWatchMoveBuffStages(mv, false, baseT.uAtkStg, baseT.uDefStg, uIdx, baseT.oAtkStg, baseT.oDefStg, oIdx);
            if (baseT.oHp[oIdx] <= 0) {
              baseT.oE[oIdx] = 0; baseT.oAtkStg[oIdx] = 0; baseT.oDefStg[oIdx] = 0; baseT.oMorpekoHangry[oIdx] = false;
              const nxO = [0, 1, 2].find(oi => oi !== oIdx && oi < fullPool.length && (baseT.oHp[oi] || 0) > 0);
              if (nxO !== undefined) baseT.oIdx = nxO;
            }
            chP = evalDeep(baseT, false);
            desc = 'Unshielded (-' + d + '%)';
          } else {
            const sS = cloneSt(baseT); sS.oSh = Math.max(0, sS.oSh - 1); sS.oHp[oIdx] = Math.max(1, sS.oHp[oIdx] - 1);
            applyWatchMoveBuffStages(mv, true, sS.uAtkStg, sS.uDefStg, uIdx, sS.oAtkStg, sS.oDefStg, oIdx);
            const tS = cloneSt(baseT); tS.oHp[oIdx] = Math.max(0, tS.oHp[oIdx] - d);
            applyWatchMoveBuffStages(mv, false, tS.uAtkStg, tS.uDefStg, uIdx, tS.oAtkStg, tS.oDefStg, oIdx);
            if (tS.oHp[oIdx] <= 0) {
              tS.oE[oIdx] = 0; tS.oAtkStg[oIdx] = 0; tS.oDefStg[oIdx] = 0; tS.oMorpekoHangry[oIdx] = false;
              const nxOT = [0, 1, 2].find(oi => oi !== oIdx && oi < fullPool.length && (tS.oHp[oi] || 0) > 0);
              if (nxOT !== undefined) tS.oIdx = nxOT;
            }
            const pS = evalDeep(sS, false), pT = evalDeep(tS, false);
            const pOppSh = estWatchOppShieldProb(d, st.oHp[oIdx] || 100, st.oSh, uMvList.length >= 2 && mc <= 40 && d < 48, (st.oE[oIdx] || 0) >= oCheap);
            const oppSh = (pS.wFog <= pT.wFog) || (pOppSh >= 0.72);
            chSt = oppSh ? sS : tS; chP = oppSh ? pS : pT;
            desc = oppSh ? ('Opp shields (~' + Math.round(pOppSh * 100) + '% prob, ' + chSt.oSh + 'S left)') : ('Lands unshielded (-' + d + '%)');
          }
          out.push({ actionKind: 'THROW', isActual: ctxKind === 'CHARGED_THROW' && wtIdx === matchedWtIdx, label: '⚡ Throw ' + mv, detail: desc, pvSummary: chP.pvSummary, priorRiskSpecies: chP.priorRiskSpecies || null, priorRiskWeightPct: chP.priorRiskWeightPct || null, wFog: chP.wFog, wFogLow: chP.wFogLow, wFogHigh: chP.wFogHigh, wHind: chP.wHind, searchDepth: chP.searchDepth, st: chSt });
          wtIdx++;
        }
        if ((st.uE[uIdx] || 0) + 2 * (uMon.fastEnergy || 7) <= 100) {
          const fSt = cloneSt(st);
          fSt.uE[uIdx] = Math.min(100, (fSt.uE[uIdx] || 0) + 2 * (uMon.fastEnergy || 7));
          const fp = evalDeep(fSt, false);
          out.push({ actionKind: 'FARM_2_FAST', isActual: false, label: '🔋 Farm +2 ' + uMon.fastMove, detail: shortWorkerPoke(uMon.name) + ' reaches ' + fSt.uE[uIdx] + 'E', pvSummary: fp.pvSummary, priorRiskSpecies: fp.priorRiskSpecies || null, priorRiskWeightPct: fp.priorRiskWeightPct || null, wFog: fp.wFog, wFogLow: fp.wFogLow, wFogHigh: fp.wFogHigh, wHind: fp.wHind, searchDepth: fp.searchDepth, st: fSt });
        }
        if ((st.oHp[oIdx] || 0) <= 32) {
          const fdSt = cloneSt(st);
          fdSt.oHp[oIdx] = 0;
          fdSt.oE[oIdx] = 0;
          fdSt.oAtkStg[oIdx] = 0; fdSt.oDefStg[oIdx] = 0; fdSt.oMorpekoHangry[oIdx] = false;
          const nxO = fdSt.oHp.findIndex((h, oi) => oi !== oIdx && oi < fullPool.length && h > 0);
          if (nxO >= 0) fdSt.oIdx = nxO;
          fdSt.uE[uIdx] = Math.min(100, (fdSt.uE[uIdx] || 0) + 2 * (uMon.fastEnergy || 7));
          const fdp = evalDeep(fdSt, false);
          out.push({ actionKind: 'FARM_DOWN', isActual: false, label: '🔋 Farm Down & Bank Energy', detail: 'Save energy -> ' + fdSt.uE[uIdx] + 'E into next Opp', pvSummary: fdp.pvSummary, priorRiskSpecies: fdp.priorRiskSpecies || null, priorRiskWeightPct: fdp.priorRiskWeightPct || null, wFog: fdp.wFog, wFogLow: fdp.wFogLow, wFogHigh: fdp.wFogHigh, wHind: fdp.wHind, searchDepth: fdp.searchDepth, st: fdSt });
        }
        if (ctxKind === 'CHARGED_THROW' && Boolean(snap && snap.hasTimingLeak) && (uMon.fastTurns || 2) !== (oMon.fastTurns || 2) && (oMon.fastTurns || 2) > 1) {
          const optMv = uMvList[matchedWtIdx] || uMon.c1 || 'Charged Attack';
          const optMStats = lookupChargedStats(optMv, uMon.meta.types[0]);
          const optCost = Math.max(35, Math.min(100, optMStats.energy || 45));
          if ((st.uE[uIdx] || 0) >= optCost) {
            const optSt = cloneSt(st);
            optSt.uE[uIdx] = Math.max(0, (optSt.uE[uIdx] || 0) - optCost);
            optSt.oE[oIdx] = Math.max(0, (optSt.oE[oIdx] || 0) - (oMon.fastEnergy || 7));
            const optD = calcChargedDmgPct(uMon.meta, oMon.meta, optMv, uMon.isShadow, oMon.isShadow, optSt.uAtkStg[uIdx] || 0, optSt.oDefStg[oIdx] || 0, uMon.plusMoveLevel, stUHang).pct;
            if (isMorpekoSpecies(uMon.name)) optSt.uMorpekoHangry[uIdx] = !optSt.uMorpekoHangry[uIdx];
            if (optSt.oSh <= 0) {
              optSt.oHp[oIdx] = Math.max(0, optSt.oHp[oIdx] - optD);
              applyWatchMoveBuffStages(optMv, false, optSt.uAtkStg, optSt.uDefStg, uIdx, optSt.oAtkStg, optSt.oDefStg, oIdx);
            } else {
              optSt.oSh = Math.max(0, optSt.oSh - 1); optSt.oHp[oIdx] = Math.max(1, optSt.oHp[oIdx] - 1);
              applyWatchMoveBuffStages(optMv, true, optSt.uAtkStg, optSt.uDefStg, uIdx, optSt.oAtkStg, optSt.oDefStg, oIdx);
            }
            const optP = evalDeep(optSt, false);
            out.push({ actionKind: 'OPTIMAL_TIMING', isActual: false, label: '⏱️ Optimal Tap (Deny Sneak)', detail: optMv + ' on clean alignment', pvSummary: optP.pvSummary, priorRiskSpecies: optP.priorRiskSpecies || null, priorRiskWeightPct: optP.priorRiskWeightPct || null, wFog: optP.wFog, wFogLow: optP.wFogLow, wFogHigh: optP.wFogHigh, wHind: optP.wHind, searchDepth: optP.searchDepth, st: optSt });
          }
        }
      }
      if (!isIncomingLock && !isFaintSendInW && ctxKind === 'SWAP') {
        const stayP = evalDeep(st, false);
        out.push({ actionKind: 'STAY_IN', isActual: snap && snap.chosenSwapIdx === -1, label: '⚖️ Stay in w/ ' + uMon.name, detail: 'Hold switch clock vs ' + shortWorkerPoke(oMon.name), pvSummary: stayP.pvSummary, priorRiskSpecies: stayP.priorRiskSpecies || null, priorRiskWeightPct: stayP.priorRiskWeightPct || null, wFog: stayP.wFog, wFogLow: stayP.wFogLow, wFogHigh: stayP.wFogHigh, wHind: stayP.wHind, searchDepth: stayP.searchDepth, st: cloneSt(st) });
      }
      if (!isIncomingLock && (isFaintSendInW || st.uSwSec <= 0) && uSpecs.length >= 2) {
        for (let bi = 0; bi < Math.min(3, uSpecs.length); bi++) {
          if (isFaintSendInW) {
            if ((st.uHp[bi] || 0) <= 0) continue;
          } else if (bi === uIdx || (st.uHp[bi] || 0) <= 0 || cleanBaseSpeciesKey(uSpecs[bi].name) === cleanBaseSpeciesKey(uMon.name)) {
            continue;
          }
          const swSt = cloneSt(st);
          if (!isFaintSendInW) { swSt.uAtkStg[uIdx] = 0; swSt.uDefStg[uIdx] = 0; }
          swSt.uIdx = bi;
          swSt.uSwSec = isFaintSendInW ? st.uSwSec : 45;
          const sp = evalDeep(swSt, true);
          out.push({
            actionKind: 'SWAP_SLOT',
            isActual: ctxKind === 'SWAP' && snap && snap.chosenSwapIdx === bi,
            label: (isFaintSendInW ? '🔄 Send in ' : '🔄 Pivot to ') + uSpecs[bi].name,
            detail: isFaintSendInW ? 'Post-faint send-in (switch unlocked)' : (st.oSwSec <= 0 ? '45s switch lock' : 'Opp locked (' + st.oSwSec + 's)'),
            pvSummary: sp.pvSummary,
            priorRiskSpecies: sp.priorRiskSpecies || null,
            priorRiskWeightPct: sp.priorRiskWeightPct || null,
            wFog: sp.wFog,
            wFogLow: sp.wFogLow,
            wFogHigh: sp.wFogHigh,
            wHind: sp.wHind,
            searchDepth: sp.searchDepth,
            st: swSt
          });
        }
      }
      if (out.length === 0) {
        const bHoldP = evalDeep(st, false);
        out.push({ actionKind: 'FARM_2_FAST', isActual: true, label: '⚖️ Hold Current Board', detail: shortWorkerPoke(uMon.name) + ' vs ' + shortWorkerPoke(oMon.name), pvSummary: bHoldP.pvSummary, priorRiskSpecies: bHoldP.priorRiskSpecies || null, priorRiskWeightPct: bHoldP.priorRiskWeightPct || null, wFog: bHoldP.wFog, wFogLow: bHoldP.wFogLow, wFogHigh: bHoldP.wFogHigh, wHind: bHoldP.wHind, searchDepth: bHoldP.searchDepth, st: cloneSt(st) });
      }
      const mkWatchWhyLine = (b) => {
        const parts = [];
        if (b.detail) parts.push(b.detail);
        if (b.priorRiskSpecies) {
          const pTag = b.priorRiskWeightPct ? (' (' + b.priorRiskWeightPct + '% prior)') : '';
          parts.push('Risks potential ' + shortWorkerPoke(b.priorRiskSpecies) + ' backline' + pTag);
        } else if (b.pvSummary && b.pvSummary.includes('Opp swaps -> ')) {
          const oppSwAfter = b.pvSummary.split('Opp swaps -> ')[1].split(' -> ')[0].replace(/\s*\(\d+%.*$/, '').trim();
          if (oppSwAfter) parts.push('Opp swaps → ' + oppSwAfter);
        }
        parts.push(Math.round(b.wFog * 100) + '% EV');
        return parts.join(' · ');
      };
      const sortedOut = out.sort((a, b) => b.wFog - a.wFog);
      const actBranchW = sortedOut.find(b => b.isActual) || null;
      const baseHold = actBranchW || evalDeep(st, false);
      return sortedOut.map(b => ({ ...b, whyLine: mkWatchWhyLine(b), deltaVsBase: Number((b.wFog - baseHold.wFog).toFixed(4)) }));
    }

    function simulateWatchWhatIfForwardCurve(snap, branchSt, maxT, anchorWFog) {
      const uSpecs = (snap && snap.uSpecs) || getResolvedUserSpecs();
      const oSpecs = (snap && snap.oSpecs) || getAllResolvedOppSpecs();
      if (!uSpecs.length || !oSpecs.length) return { points: [], endW: 0.5 };
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const metaPriors = getWatchLeagueMetaPriors(lg);
      const revOpp = Math.max(1, Math.min(3, Number(snap && snap.revOpp) || 1));
      const { actualPool, scenarios } = buildWatchEnsembleScenarios(oSpecs, revOpp, metaPriors, lg, 4);
      const st = branchSt || (snap && snap.st) || { uIdx: 0, oIdx: 0, uHp: [100,100,100], oHp: [100,100,100], uE: [0,0,0], oE: [0,0,0], uSh: 2, oSh: 2, uSwSec: 0, oSwSec: 0 };
      const initSt = {
        uIdx: Math.max(0, Math.min(uSpecs.length - 1, Number(st.uIdx) || 0)),
        oIdx: Math.max(0, Math.min(actualPool.length - 1, Number(st.oIdx) || 0)),
        uHp: [0, 1, 2].map(i => (i < uSpecs.length ? Math.max(0, Math.min(100, Number(st.uHp && st.uHp[i] !== undefined ? st.uHp[i] : 100))) : 0)),
        oHp: [0, 1, 2].map(i => (i < actualPool.length ? Math.max(0, Math.min(100, Number(st.oHp && st.oHp[i] !== undefined ? st.oHp[i] : 100))) : 0)),
        uE: [0, 1, 2].map(i => Math.max(0, Math.min(100, Number(st.uE && st.uE[i] !== undefined ? st.uE[i] : 0)))),
        oE: [0, 1, 2].map(i => Math.max(0, Math.min(100, Number(st.oE && st.oE[i] !== undefined ? st.oE[i] : 0)))),
        uSh: Math.max(0, Math.min(2, Number(st.uSh ?? 2))),
        oSh: Math.max(0, Math.min(2, Number(st.oSh ?? 2))),
        uSwSec: Math.max(0, Math.min(45, Number(st.uSwSec) || 0)),
        oSwSec: Math.max(0, Math.min(45, Number(st.oSwSec) || 0)),
        uAtkStg: [...(st.uAtkStg || [0, 0, 0])],
        uDefStg: [...(st.uDefStg || [0, 0, 0])],
        oAtkStg: [...(st.oAtkStg || [0, 0, 0])],
        oDefStg: [...(st.oDefStg || [0, 0, 0])],
        uMorpekoHangry: [...(st.uMorpekoHangry || [false, false, false])],
        oMorpekoHangry: [...(st.oMorpekoHangry || [false, false, false])],
        uCd: Number(st.uCd) || 0,
        oCd: Number(st.oCd) || 0
      };
      const evalCurDual = () => {
        const wH = evalWatchStateWinProb(uSpecs, actualPool, initSt);
        if (scenarios.length === 1 && scenarios[0].isHind) return { wFog: Number(wH.toFixed(3)), wHind: Number(wH.toFixed(3)) };
        let wSum = 0;
        for (const sc of scenarios) wSum += sc.weight * evalWatchStateWinProb(uSpecs, sc.oppPool, initSt);
        return { wFog: Number(wSum.toFixed(3)), wHind: Number(wH.toFixed(3)) };
      };
      const startS = Math.max(0, Number(snap && snap.effSec) || 0);
      const endS = Math.max(startS + 1, Number(maxT) || startS + 30);
      const imm = evalCurDual();
      const eloW = Number((LIVE_COACH_MODEL && LIVE_COACH_MODEL.oppStrategyProfile && LIVE_COACH_MODEL.oppStrategyProfile.activeUserElo) || 2200);
      const wSkilled = Math.max(0.55, Math.min(0.92, 0.58 + ((eloW - 1600) / 1400) * 0.34));
      const wSubopt = 1 - wSkilled;
      const empCohort = [];
      const minCohort = [];
      let maxSimTurns = 24;
      for (const sc of scenarios) {
        const rSk = rolloutWatchScenarioOneTurn(uSpecs, sc.oppPool, initSt, 480, 'aggressive_shield', 6, true, startS);
        const rSub = rolloutWatchScenarioOneTurn(uSpecs, sc.oppPool, initSt, 480, 'greedy_tank', 6, true, startS);
        const rMin = rolloutWatchScenarioOneTurn(uSpecs, sc.oppPool, initSt, 480, 'strict_minimax', 6, true, startS);
        maxSimTurns = Math.max(maxSimTurns, rSk.turnCount || 24, rSub.turnCount || 24, rMin.turnCount || 24);
        empCohort.push({ wt: sc.weight * wSkilled, isHind: Boolean(sc.isHind), samples: rSk.samples, endProb: rSk.endProb, finishSec: rSk.estFinishSec || endS });
        empCohort.push({ wt: sc.weight * wSubopt, isHind: Boolean(sc.isHind), samples: rSub.samples, endProb: rSub.endProb, finishSec: rSub.estFinishSec || endS });
        minCohort.push({ wt: sc.weight, samples: rMin.samples, endProb: rMin.endProb });
      }
      let hindCohort = [];
      if (scenarios.some(s => s.isHind)) {
        hindCohort = empCohort.filter(c => c.isHind);
      } else {
        const rHS = rolloutWatchScenarioOneTurn(uSpecs, actualPool, initSt, 480, 'aggressive_shield', 6, true, startS);
        const rHU = rolloutWatchScenarioOneTurn(uSpecs, actualPool, initSt, 480, 'greedy_tank', 6, true, startS);
        hindCohort.push({ wt: wSkilled, samples: rHS.samples, endProb: rHS.endProb });
        hindCohort.push({ wt: wSubopt, samples: rHU.samples, endProb: rHU.endProb });
      }
      const getProbAtTurn = (item, t) => {
        for (const s of item.samples) { if (s.stepTurn >= t) return s.prob; }
        return item.endProb;
      };
      const remBattleFrac = Math.max(0.06, Math.min(1.0, (endS - startS) / 150));
      const unrevBonus = revOpp >= 3 ? 0.0 : revOpp === 2 ? 0.04 : 0.08;
      const moeAt = (fr) => Math.sqrt(Math.max(0, Math.min(1, fr))) * (0.03 + 0.13 * remBattleFrac + unrevBonus);
      const round3 = (v) => Number(v.toFixed(3));
      const anchorF = typeof anchorWFog === 'number' ? round3(anchorWFog) : imm.wFog;
      const pts = [
        { tSec: Number(startS.toFixed(1)), wFog: anchorF, wHind: imm.wHind, wMinimax: anchorF, wInnerLow: anchorF, wInnerHigh: anchorF, wLow: anchorF, wHigh: anchorF },
        { tSec: Number(Math.min(endS, startS + 0.5).toFixed(1)), wFog: imm.wFog, wHind: imm.wHind, wMinimax: imm.wFog, wInnerLow: imm.wFog, wInnerHigh: imm.wFog, wLow: imm.wFog, wHigh: imm.wFog }
      ];
      const qBounds = (dist, mean) => {
        dist.sort((a, b) => a.v - b.v);
        let cum = 0, pLo = null, pHi = null;
        for (const d of dist) { cum += d.wt; if (pLo === null && cum >= 0.15) pLo = d.v; if (pHi === null && cum >= 0.85) pHi = d.v; }
        const lo = pLo !== null ? pLo : ((dist[0] && dist[0].v) || mean);
        const hi = pHi !== null ? pHi : ((dist[dist.length - 1] && dist[dist.length - 1].v) || mean);
        return [lo, hi];
      };
      const stepW = Math.max(4, Math.floor(maxSimTurns / 16));
      for (let turn = stepW; turn < maxSimTurns; turn += stepW) {
        const fr = Math.max(0.02, Math.min(0.96, turn / Math.max(1, maxSimTurns)));
        const tp = Number((startS + 0.5 + fr * Math.max(0.5, endS - startS - 0.5)).toFixed(1));
        if (tp <= pts[pts.length - 1].tSec + 0.1) continue;
        let fogMean = 0; const dist = [];
        for (const c of empCohort) { const v = getProbAtTurn(c, turn); fogMean += c.wt * v; dist.push({ v, wt: c.wt }); }
        let minMean = 0;
        for (const mc of minCohort) minMean += mc.wt * getProbAtTurn(mc, turn);
        const [pLo, pHi] = qBounds(dist, fogMean);
        let hMean = 0, hTot = 0;
        for (const hc of hindCohort) { hMean += hc.wt * getProbAtTurn(hc, turn); hTot += hc.wt; }
        const wH = hTot > 0 ? hMean / hTot : fogMean;
        const moe = moeAt(fr);
        const inLo = Math.min(fogMean, minMean, pLo);
        const inHi = Math.max(fogMean, minMean, pHi);
        pts.push({ tSec: tp, wFog: round3(Math.max(0.01, Math.min(0.99, fogMean))), wHind: round3(Math.max(0.01, Math.min(0.99, wH))), wMinimax: round3(Math.max(0.01, Math.min(0.99, minMean))), wInnerLow: round3(Math.max(0.01, inLo)), wInnerHigh: round3(Math.min(0.99, inHi)), wLow: round3(Math.max(0.01, inLo - moe)), wHigh: round3(Math.min(0.99, inHi + moe)) });
      }
      let endFogMean = 0, estFinishAcc = 0; const endDist = [];
      for (const c of empCohort) { endFogMean += c.wt * c.endProb; estFinishAcc += c.wt * c.finishSec; endDist.push({ v: c.endProb, wt: c.wt }); }
      let endMinMean = 0;
      for (const mc of minCohort) endMinMean += mc.wt * mc.endProb;
      const [eLo, eHi] = qBounds(endDist, endFogMean);
      let endH = 0, endHT = 0;
      for (const hc of hindCohort) { endH += hc.wt * hc.endProb; endHT += hc.wt; }
      const endW = round3(Math.max(0.01, Math.min(0.99, endFogMean)));
      const endMinW = round3(Math.max(0.01, Math.min(0.99, endMinMean)));
      const endMoe = moeAt(1.0);
      const endInLo = round3(Math.max(0.01, Math.min(endW, endMinW, eLo)));
      const endInHi = round3(Math.min(0.99, Math.max(endW, endMinW, eHi)));
      const finalPt = { tSec: Number(endS.toFixed(1)), wFog: endW, wHind: round3(Math.max(0.01, Math.min(0.99, endHT > 0 ? endH / endHT : endW))), wMinimax: endMinW, wInnerLow: endInLo, wInnerHigh: endInHi, wLow: round3(Math.max(0.01, endInLo - endMoe)), wHigh: round3(Math.min(0.99, endInHi + endMoe)) };
      if (pts[pts.length - 1].tSec < endS - 0.15) pts.push(finalPt);
      else pts[pts.length - 1] = finalPt;
      return { points: pts, endW, endMinW, moePct: Math.round(endMoe * 100), estFinishSec: Math.round(estFinishAcc || endS) };
    }

    function simulateAlternateWatchTimelineScript(snap, altSt, useHindsight) {
      const uSpecs = (snap && snap.uSpecs) || getResolvedUserSpecs();
      const oSpecs = (snap && snap.oSpecs) || getAllResolvedOppSpecs();
      if (!uSpecs.length || !oSpecs.length) return null;
      const lg = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
      const revOpp = Math.max(1, Math.min(3, Number(snap && snap.revOpp) || 3));
      const useHind = Boolean(useHindsight) || revOpp >= 3;
      let chosenOpp = oSpecs;
      if (!useHind && revOpp < 3) {
        const priors = getWatchLeagueMetaPriors(lg).filter(nm => !oSpecs.slice(0, revOpp).some(o => cleanBaseSpeciesKey(o.name) === cleanBaseSpeciesKey(nm)));
        const p1Sp = priors[0] || (oSpecs[1] && oSpecs[1].name) || oSpecs[0].name;
        const p2Sp = priors[1] || p1Sp;
        const p1 = buildSingleOppSpec({ species: p1Sp, rawNameHasShadow: /shadow/i.test(String(p1Sp || '')) }, 1, lg);
        const p2 = buildSingleOppSpec({ species: p2Sp, rawNameHasShadow: /shadow/i.test(String(p2Sp || '')) }, 2, lg);
        chosenOpp = revOpp === 1 ? [oSpecs[0], p1, p2] : [oSpecs[0], oSpecs[1] || p1, p1];
      }
      const startSec = Number(snap && snap.effSec) || 0;
      const altRes = rolloutWatchScenarioOneTurn(uSpecs, chosenOpp, altSt || (snap && snap.st), 480, 'aggressive_shield', 480, true, startSec);
      const minRes = rolloutWatchScenarioOneTurn(uSpecs, chosenOpp, altSt || (snap && snap.st), 480, 'strict_minimax', 480, false, startSec);
      const steps = (altRes.milestones || []).map((m, idx) => {
        const subj = shortWorkerPoke(m.subject), targ = shortWorkerPoke(m.target), mv = m.moveName || 'Charged';
        let txt = '';
        if (m.kind === 'SHIELD_USE') txt = subj + ' shields ' + mv + ' from ' + targ;
        else if (m.kind === 'SHIELD_SAVE') txt = subj + ' saves shield vs ' + mv + ' (' + m.subjectHpPct + '% HP)';
        else if (m.kind === 'KO_EVENT') txt = subj + ' KOs ' + targ + ' w/ ' + (m.moveName || 'Fast Move');
        else if (m.kind === 'SWAP_LOCK') txt = (m.actor === 'user' ? 'You pivot' : 'Opp swaps') + ' -> ' + subj + ' (45s lock)';
        else if (m.kind === 'ENERGY_THRESHOLD') txt = subj + ' reaches ' + m.energyStat + 'E vs ' + targ;
        else txt = '1v1 Endgame: ' + subj + ' (' + m.subjectHpPct + '% HP, ' + m.uShieldsLeft + 'S) vs ' + targ + ' (' + m.targetHpPct + '% HP, ' + m.oShieldsLeft + 'S)';
        return { stepNum: idx + 1, tSec: m.estSec, text: txt, shieldsReadout: m.uShieldsLeft + 'S-' + m.oShieldsLeft + 'S' };
      });
      const backNm = shortWorkerPoke((chosenOpp[2] && chosenOpp[2].name) || (chosenOpp[1] && chosenOpp[1].name) || 'Backline');
      return {
        headline: (altRes.winnerSide === 'user' ? 'Alternate Line Wins' : 'Alternate Line') + ' (' + Math.round(altRes.endProb * 100) + '% Emp · ' + Math.round(minRes.endProb * 100) + '% Min · ~' + Math.round(altRes.estFinishSec) + 's)',
        isEarlyFogPrior: revOpp < 3,
        usingActualHindsight: useHind && revOpp < 3,
        oppBacklineLabel: revOpp < 3 ? (useHind ? ('👁️ Actual Backline (Hindsight: ' + backNm + ')') : ('🌫️ FoW Prior: ' + backNm)) : ('Revealed Backline (' + backNm + ')'),
        steps
      };
    }

    let lastWatchWhatIfBranches = [];
    const watchExpandedTimelineIds = new Set();
    const watchTimelineHindsightIds = new Set();
    function applyWatchWhatIfBranchToGraph(bIdx, snap) {
      const br = lastWatchWhatIfBranches[bIdx];
      if (!br || !br.st) return;
      activeWatchWhatIfIdx = bIdx;
      const curve = (watchCoachAudit && watchCoachAudit.winProbCurve) || [];
      let anchorF = br.wFog;
      for (const pt of curve) { if (pt.tSec <= (snap.effSec || 0) + 0.2) anchorF = pt.wFog; }
      const simRes = simulateWatchWhatIfForwardCurve(snap, br.st, watchSparkMaxT, anchorF);
      activeWatchWhatIfCurve = simRes.points;
      activeWatchWhatIfPositive = (br.deltaVsBase ?? 0) >= 0;
      const dPct = Math.round((br.deltaVsBase || 0) * 100);
      const dStr = (dPct >= 0 ? '+' : '') + dPct + '%';
      activeWatchWhatIfSummary = br.label + ' (' + dStr + ' → Proj ' + Math.round(simRes.endW * 100) + '% Emp · ' + Math.round((simRes.endMinW ?? simRes.endW) * 100) + '% Minimax · ±' + (simRes.moePct ?? 8) + '% · ~' + (simRes.estFinishSec || Math.round(watchSparkMaxT)) + 's)' + (br.pvSummary ? (' • ' + br.pvSummary) : '');
      renderWatchCoachStrip();
    }
    function clearWatchWhatIfOverlay() {
      isWatchWhatIfOpen = false;
      activeWatchWhatIfTpId = null;
      activeWatchWhatIfBranchKey = '';
      activeWatchWhatIfCurve = [];
      activeWatchWhatIfSummary = '';
      renderWatchWhatIfDrawer();
      renderWatchCoachStrip();
    }
    function renderWatchWhatIfDrawer() {
      const box = document.getElementById('watch-whatif-drawer');
      if (!box) return;
      if (!isWatchWhatIfOpen) { box.style.display = 'none'; return; }
      box.style.display = 'flex';
      if (!CAN_VIEWER_USE_WHATIF) {
        box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><span style="color:#fde68a;font-weight:700">🔒 Interactive In-Graph What-If requires a signed-in Legend Pro / VIP account</span><button type="button" class="watch-sim-btn" id="btn-watch-clear-whatif">✕ Close</button></div>';
        const clrBtn = document.getElementById('btn-watch-clear-whatif');
        if (clrBtn) clrBtn.onclick = () => clearWatchWhatIfOverlay();
        return;
      }
      const snap = buildCurrentWatchMidBattleState();
      const branches = evaluateWatchWhatIfBranches(snap);
      lastWatchWhatIfBranches = branches.slice(0, 5);
      if (!lastWatchWhatIfBranches.length) {
        box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="color:#94a3b8">No active branch candidates at this timestamp.</span><button type="button" class="watch-sim-btn" id="btn-watch-clear-whatif">✕ Close</button></div>';
        const clrBtn = document.getElementById('btn-watch-clear-whatif');
        if (clrBtn) clrBtn.onclick = () => clearWatchWhatIfOverlay();
        return;
      }
      if (activeWatchWhatIfIdx >= lastWatchWhatIfBranches.length) activeWatchWhatIfIdx = 0;
      if (!activeWatchWhatIfCurve.length) {
        applyWatchWhatIfBranchToGraph(activeWatchWhatIfIdx, snap);
      }
      const hdrBar = '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-bottom:3px;border-bottom:1px solid rgba(51,65,85,0.6)"><span style="font-weight:800;color:#fde68a">✨ In-App What-If Trajectory @' + Math.round(snap.effSec || 0) + 's</span><button type="button" class="watch-sim-btn" id="btn-watch-clear-whatif" style="border-color:rgba(248,113,113,0.45);color:#fca5a5">✕ Clear Graph</button></div>';
      box.innerHTML = hdrBar + lastWatchWhatIfBranches.map((b, idx) => {
        const isSel = idx === activeWatchWhatIfIdx;
        const cls = isSel ? 'watch-whatif-row best' : 'watch-whatif-row';
        const borderSty = isSel ? ' style="border-color:#fbbf24;background:rgba(245,158,11,0.18)"' : '';
        const rngHtml = (typeof b.wFogLow === 'number' && typeof b.wFogHigh === 'number' && Math.round((b.wFogHigh - b.wFogLow) * 100) >= 2) ? (' <span style="font-size:9px;color:#cbd5e1">[' + Math.round(b.wFogLow * 100) + '-' + Math.round(b.wFogHigh * 100) + '%]</span>') : '';
        const pvHtml = b.pvSummary ? ('<div style="font-size:9px;color:#c4b5fd">' + escapeHtmlText(b.pvSummary) + '</div>') : '';
        return '<div class="' + cls + '"' + borderSty + ' data-whatif-idx="' + idx + '" style="cursor:pointer"><div style="min-width:0;flex:1"><div style="font-weight:800">' + (idx === 0 ? '★ ' : '') + escapeHtmlText(b.label) + '</div><div style="font-size:9px;color:#94a3b8">' + escapeHtmlText(b.detail) + '</div>' + pvHtml + '</div><div style="display:flex;align-items:center;gap:6px;flex-shrink:0;font-family:monospace"><span style="font-weight:800;color:#7dd3fc">' + Math.round(b.wFog * 100) + '% EV' + rngHtml + '</span><span style="font-size:9px;color:#94a3b8">' + Math.round(b.wHind * 100) + '% Hind</span><span class="watch-sim-btn" style="' + (isSel ? 'background:#f59e0b;color:#020617;border-color:#fde68a' : '') + '">' + (isSel ? '📈 Shown' : '📈 Graph') + '</span></div></div>';
      }).join('');
      const clrBtn = document.getElementById('btn-watch-clear-whatif');
      if (clrBtn) clrBtn.onclick = () => clearWatchWhatIfOverlay();
      box.querySelectorAll('[data-whatif-idx]').forEach((rowEl) => {
        rowEl.addEventListener('click', () => {
          const bIdx = Number(rowEl.getAttribute('data-whatif-idx'));
          applyWatchWhatIfBranchToGraph(bIdx, snap);
          renderWatchWhatIfDrawer();
        });
      });
    }

    function toggleWatchWhatIfDrawer() {
      isWatchWhatIfOpen = !isWatchWhatIfOpen;
      if (isWatchWhatIfOpen) {
        activeWatchWhatIfIdx = 0;
        activeWatchWhatIfCurve = [];
        renderWatchWhatIfDrawer();
      } else {
        clearWatchWhatIfOverlay();
      }
    }

    function renderWatchNoteDrawer() {
      const box = document.getElementById('watch-note-drawer');
      if (!box) return;
      if (!isWatchNoteDrawerOpen) { box.style.display = 'none'; return; }
      box.style.display = 'flex';
      const notes = Array.isArray(customWatchAnnotations) ? customWatchAnnotations : [];
      const vidEl = document.getElementById('replay-video');
      const curSec = Math.max(0, Math.round(((vidEl ? (Number(vidEl.currentTime) || 0) : 0) * mp4TimeCompressionRatio) * 10) / 10);
      let rowsHtml = '';
      if (notes.length > 0) {
        rowsHtml = notes.map((n, idx) => {
          const canDel = IS_REPLAY_OWNER || (HAS_VALID_REVIEW_TOKEN && n.authorRole === 'coach');
          return '<div class="watch-whatif-row"><div style="min-width:0;flex:1"><div style="font-weight:800;color:#fde68a">' + escapeHtmlText(n.headline || '') + ' [' + escapeHtmlText(n.category || 'GENERAL') + ']</div><div style="font-size:9.5px;color:#e2e8f0">' + escapeHtmlText(n.detail || '') + '</div></div><div style="display:flex;align-items:center;gap:4px;flex-shrink:0"><button type="button" class="watch-sim-btn" data-jump-note="' + Number(n.tSec || 0) + '">▶ ' + Number(n.tSec || 0).toFixed(0) + 's</button>' + (canDel ? '<button type="button" class="watch-sim-btn" style="border-color:rgba(244,63,94,0.5);color:#fda4af" data-del-ann-id="' + escapeHtmlText(n.id || String(idx)) + '">🗑️</button>' : '') + '</div></div>';
        }).join('');
      }
      const canCompose = HAS_VALID_REVIEW_TOKEN || IS_REPLAY_OWNER;
      let formHtml = '';
      if (canCompose) {
        formHtml = '<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">' +
          '<input id="watch-note-tsec" type="number" min="0" max="600" step="0.5" value="' + curSec + '" style="width:52px;background:#020617;border:1px solid #334155;border-radius:4px;color:#fff;font-size:10px;padding:2px 4px" title="Timestamp (sec)" />' +
          '<select id="watch-note-cat" style="background:#020617;border:1px solid #334155;border-radius:4px;color:#fff;font-size:10px;padding:2px 4px"><option value="GENERAL">GENERAL</option><option value="SHIELD">SHIELD</option><option value="SWAP">SWAP</option><option value="TIMING">TIMING</option></select>' +
          (HAS_VALID_REVIEW_TOKEN && !IS_REPLAY_OWNER ? '<input id="watch-note-handle" type="text" maxlength="24" placeholder="Coach name" style="width:82px;background:#020617;border:1px solid #334155;border-radius:4px;color:#fff;font-size:10px;padding:2px 4px" />' : '') +
          '<input id="watch-note-text" type="text" maxlength="220" placeholder="Add timestamp note..." style="flex:1;min-width:120px;background:#020617;border:1px solid #334155;border-radius:4px;color:#fff;font-size:10px;padding:2px 6px" />' +
          '<button type="button" id="btn-watch-note-submit" class="watch-sim-btn" style="background:rgba(16,185,129,0.28);border-color:rgba(52,211,153,0.6);color:#a7f3d0">Post</button>' +
          '</div>';
      }
      box.innerHTML = rowsHtml + formHtml;
      box.querySelectorAll('[data-jump-note]').forEach((el) => {
        el.addEventListener('click', () => {
          const ts = Number(el.getAttribute('data-jump-note')) || 0;
          video.currentTime = Math.max(0, ts - 1.5) / mp4TimeCompressionRatio;
          syncHudFrame();
        });
      });
      box.querySelectorAll('[data-del-ann-id]').forEach((el) => {
        el.addEventListener('click', () => {
          const aid = el.getAttribute('data-del-ann-id');
          if (aid) deleteWatchCoachAnnotation(aid);
        });
      });
      const subBtn = document.getElementById('btn-watch-note-submit');
      if (subBtn) subBtn.onclick = submitWatchCoachAnnotation;
    }

    function toggleWatchNoteDrawer() {
      isWatchNoteDrawerOpen = !isWatchNoteDrawerOpen;
      renderWatchNoteDrawer();
    }

    async function submitWatchCoachAnnotation() {
      const tInput = document.getElementById('watch-note-tsec');
      const catInput = document.getElementById('watch-note-cat');
      const hInput = document.getElementById('watch-note-handle');
      const txtInput = document.getElementById('watch-note-text');
      const detail = txtInput ? String(txtInput.value || '').trim() : '';
      if (!detail) return;
      const tSec = Math.max(0, Math.min(600, Number(tInput && tInput.value) || 0));
      const category = (catInput && catInput.value) || 'GENERAL';
      const authorHandle = hInput ? String(hInput.value || '').trim() : '';
      try {
        const res = await fetch('/v1/replays/annotations', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add',
            shareId: SHARE_ID,
            reviewToken: ACTIVE_REVIEW_TOKEN,
            tSec,
            category,
            authorHandle,
            detail
          })
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.ok && Array.isArray(data.annotations)) {
          customWatchAnnotations = data.annotations;
          if (txtInput) txtInput.value = '';
          renderWatchNoteDrawer();
          buildEventChips();
          syncHudFrame();
        } else {
          alert((data && data.error) || 'Failed to save annotation.');
        }
      } catch (e) {
        alert('Annotation error: ' + (e && e.message ? e.message : 'offline'));
      }
    }

    async function deleteWatchCoachAnnotation(annotationId) {
      try {
        const res = await fetch('/v1/replays/annotations', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete',
            shareId: SHARE_ID,
            reviewToken: ACTIVE_REVIEW_TOKEN,
            annotationId
          })
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.ok && Array.isArray(data.annotations)) {
          customWatchAnnotations = data.annotations;
          renderWatchNoteDrawer();
          buildEventChips();
          syncHudFrame();
        }
      } catch (_) {}
    }

    async function copyWatchCoachInviteLink() {
      const btn = document.getElementById('btn-watch-invite-coach');
      try {
        const res = await fetch('/v1/replays/review-token', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shareId: SHARE_ID })
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.ok && data.reviewUrl) {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(data.reviewUrl).catch(() => {});
          } else {
            prompt('Copy 14-Day Coach Review Link:', data.reviewUrl);
          }
          if (btn) {
            const orig = btn.textContent;
            btn.textContent = '✅ Copied!';
            setTimeout(() => { btn.textContent = orig; }, 2000);
          }
        } else {
          alert((data && data.error) || 'Could not mint Coach Review link.');
        }
      } catch (_) {}
    }

    function shareCurrentReplayMoment(triggerBtn) {
      const shareUrl = buildCurrentReplayShareUrl(true);
      const shareTitle = 'SilphScope DVR • ' + (SHARE_MATCHUP || SHARE_LEAGUE || 'Battle Replay');
      const btn = (triggerBtn && triggerBtn.nodeType === 1) ? triggerBtn : document.getElementById('btn-share-moment');
      const flashCopied = () => {
        if (!btn) return;
        const orig = btn.textContent;
        btn.textContent = hudMode === 'compact' ? '✅ Copied Compact' : '✅ Copied Link';
        setTimeout(() => { btn.textContent = orig; }, 1800);
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(() => {
            if (!navigator.share) flashCopied();
          }).catch(() => {});
        }
      } catch (_) {}
      if (navigator.share) {
        navigator.share({ title: shareTitle, text: shareTitle, url: shareUrl }).then(() => {
          flashCopied();
        }).catch(() => {});
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        flashCopied();
      } else {
        prompt('Copy Replay Link:', shareUrl);
      }
    }

    let renderedEventChipList = [];
    function updateActiveEventChip(curSec) {
      if (!renderedEventChipList.length) return;
      let activeIdx = -1;
      for (let i = 0; i < renderedEventChipList.length; i++) {
        if (curSec + 0.6 >= renderedEventChipList[i].eventSec) {
          activeIdx = i;
        } else {
          break;
        }
      }
      for (let i = 0; i < renderedEventChipList.length; i++) {
        const el = renderedEventChipList[i].el;
        const shouldActive = i === activeIdx && Math.abs(curSec - renderedEventChipList[i].eventSec) <= 4.5;
        if (shouldActive && !el.classList.contains('active-chip')) {
          el.classList.add('active-chip');
          const drawerEl = document.getElementById('tools-drawer');
          if (drawerEl && getComputedStyle(drawerEl).display !== 'none') {
            try { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
          }
        } else if (!shouldActive && el.classList.contains('active-chip')) {
          el.classList.remove('active-chip');
        }
      }
    }

    function shortActorTag(actor) {
      const a = String(actor || '').toUpperCase();
      if (a === 'USER' || a === 'U' || a === 'PLAYER') return 'U';
      if (a === 'OPP' || a === 'OPPONENT' || a === 'O') return 'O';
      return a ? a.slice(0, 3) : '';
    }

    function actorDisplayLabel(actorTag) {
      if (actorTag === 'U') return 'You';
      if (actorTag === 'O') return 'Opp';
      return actorTag || '';
    }

    function buildEventChips() {
      const container = document.getElementById('event-chips');
      const tpContainer = document.getElementById('turning-points-chips');
      const tpSection = document.getElementById('turning-points-section');
      const tpLabel = document.getElementById('turning-points-label');
      if (!container) return;
      container.innerHTML = '';
      if (tpContainer) tpContainer.innerHTML = '';
      renderedEventChipList = [];
      const collected = [];
      const battleEndSec = getEffectiveBattleEndSec();

      function isWithinBattle(sec) {
        return Number.isFinite(sec) && sec >= 0 && sec <= 450 && sec <= battleEndSec;
      }

      function hasNearbyEvent(kind, actorTag, sec, windowSec) {
        return collected.some(e =>
          e.kind === kind &&
          (!actorTag || !e.actor || e.actor === actorTag) &&
          Math.abs(e.sec - sec) <= windowSec
        );
      }

      // 1. Structured timelineEvents from BATTLE_DVR_SUMMARY_HEADER
      if (summaryHeader && Array.isArray(summaryHeader.timelineEvents)) {
        let uKoSeen = 0;
        let oKoSeen = 0;
        for (const ev of summaryHeader.timelineEvents) {
          const sec = Number(ev.t);
          if (!isWithinBattle(sec)) continue;
          const typeStr = String(ev.type || '').toUpperCase();
          if (typeStr.includes('BATTLE_END') || typeStr.includes('MATCH_END')) break;
          const actor = shortActorTag(ev.actor);
          const actLabel = actorDisplayLabel(actor);
          if (typeStr.includes('CHARGE')) {
            const mv = ev.inferredMoveName || ev.move || 'Charged Move';
            const shTag = ev.shielded ? ' (Shielded 🛡️)' : '';
            collected.push({
              sec,
              kind: 'charge',
              actor,
              label: '⚡ ' + sec.toFixed(1) + 's ' + (actLabel ? actLabel + ': ' : '') + mv + shTag
            });
          } else if (typeStr.includes('SHIELD')) {
            if (!hasNearbyEvent('charge', '', sec, 2.5)) {
              collected.push({
                sec,
                kind: 'shield',
                actor,
                label: '🛡️ ' + sec.toFixed(1) + 's ' + (actLabel || 'Trainer') + ' Shielded'
              });
            }
          } else if (typeStr.includes('SWAP') || typeStr.includes('SWITCH')) {
            if (sec < 2.5) continue;
            const pokeIn = ev.pokemonIn || ev.activePokemon || ev.species || 'Swap';
            collected.push({
              sec,
              kind: 'swap',
              actor,
              label: '🔄 ' + sec.toFixed(1) + 's ' + (actLabel ? actLabel + ' → ' : '→ ') + pokeIn
            });
          } else if (typeStr.includes('FAINT') || typeStr.includes('KO')) {
            const pokeKo = ev.pokemonFainted || ev.activePokemon || ev.species || 'Pokémon';
            const sideKo = actor === 'U' ? 'Your ' : actor === 'O' ? 'Opp ' : '';
            collected.push({
              sec,
              kind: 'faint',
              actor,
              label: '💀 ' + sec.toFixed(1) + 's ' + sideKo + pokeKo + ' KO'
            });
            if (actor === 'U') uKoSeen++;
            else if (actor === 'O') oKoSeen++;
            if (uKoSeen >= 3 || oKoSeen >= 3) break;
          } else {
            const detail = ev.inferredMoveName || ev.pokemonIn || ev.pokemonFainted || ev.activePokemon || typeStr;
            collected.push({
              sec,
              kind: 'other',
              actor,
              label: '📌 ' + sec.toFixed(1) + 's ' + (actLabel ? actLabel + ': ' : '') + detail
            });
          }
        }
      }

      // 2. Anomalies from BATTLE_DVR_SUMMARY_HEADER
      if (summaryHeader && Array.isArray(summaryHeader.anomalies)) {
        for (const an of summaryHeader.anomalies) {
          const sec = Number(an.t ?? (an.elapsedMs ? an.elapsedMs / 1000 : 0)) || 0;
          if (sec <= 0 || !isWithinBattle(sec)) continue;
          const desc = String(an.move || an.type || an.reason || 'Anomaly').slice(0, 24);
          if (!hasNearbyEvent('anomaly', '', sec, 2.0)) {
            collected.push({
              sec,
              kind: 'anomaly',
              actor: shortActorTag(an.actor || ''),
              label: '⚠️ ' + sec.toFixed(1) + 's ' + desc
            });
          }
        }
      }

      // 3. Frame-derived swaps, move banners & shield drops (fills gaps when timelineEvents was partial or absent)
      let prevU = '', prevO = '', prevBanner = '';
      let prevUShields = null, prevOShields = null;
      let lastBannerSec = -10, lastUSwapSec = -10, lastOSwapSec = -10;
      for (const f of frames) {
        const sec = (Number(f.relTimeMs) || 0) / 1000;
        if (!isWithinBattle(sec)) {
          if (sec > battleEndSec) break;
          continue;
        }
        const banner = String(f.moveBannerText || '').replace(/\s+/g, ' ').trim();
        if (sec > 5 && /\b(you win|good effort)\b/i.test(banner)) break;
        const usedMatch = banner ? banner.match(/used\s+([^!|]+)/i) : null;
        if (usedMatch && usedMatch[1] && banner !== prevBanner && (sec - lastBannerSec) > 2.5) {
          prevBanner = banner;
          lastBannerSec = sec;
          const shortBanner = usedMatch[1].trim().slice(0, 26);
          const bLow = banner.toLowerCase();
          const fU = String(f.userActiveSpecies || '').trim().toLowerCase();
          const bActor = bLow.includes('opposing') ? 'Opp' : (fU && bLow.startsWith(fU) ? 'You' : '');
          if (shortBanner && !hasNearbyEvent('charge', '', sec, 3.2)) {
            collected.push({
              sec,
              kind: 'charge',
              actor: '',
              label: '⚡ ' + sec.toFixed(1) + 's ' + (bActor ? bActor + ': ' : '') + shortBanner
            });
          }
        }
        const curU = String(f.userActiveSpecies || '').trim();
        if (sec >= 2.5 && curU && prevU && curU !== prevU && (sec - lastUSwapSec) > 2.0) {
          lastUSwapSec = sec;
          if (!hasNearbyEvent('swap', 'U', sec, 3.0) && !hasNearbyEvent('faint', 'U', sec, 3.0)) {
            collected.push({
              sec,
              kind: 'swap',
              actor: 'U',
              label: '🔄 ' + sec.toFixed(1) + 's You → ' + curU
            });
          }
        }
        const curO = String(f.oppActiveSpecies || '').trim();
        if (sec >= 2.5 && curO && prevO && curO !== prevO && (sec - lastOSwapSec) > 2.0) {
          lastOSwapSec = sec;
          if (!hasNearbyEvent('swap', 'O', sec, 3.0) && !hasNearbyEvent('faint', 'O', sec, 3.0)) {
            collected.push({
              sec,
              kind: 'swap',
              actor: 'O',
              label: '🔄 ' + sec.toFixed(1) + 's Opp → ' + curO
            });
          }
        }
        if (typeof f.userShields === 'number') {
          if (prevUShields !== null && f.userShields < prevUShields && f.userShields >= 0) {
            if (!hasNearbyEvent('shield', 'U', sec, 3.0) && !hasNearbyEvent('charge', '', sec, 2.5)) {
              collected.push({
                sec,
                kind: 'shield',
                actor: 'U',
                label: '🛡️ ' + sec.toFixed(1) + 's You Shielded'
              });
            }
          }
          prevUShields = f.userShields;
        }
        if (typeof f.oppShields === 'number') {
          if (prevOShields !== null && f.oppShields < prevOShields && f.oppShields >= 0) {
            if (!hasNearbyEvent('shield', 'O', sec, 3.0) && !hasNearbyEvent('charge', '', sec, 2.5)) {
              collected.push({
                sec,
                kind: 'shield',
                actor: 'O',
                label: '🛡️ ' + sec.toFixed(1) + 's Opp Shielded'
              });
            }
          }
          prevOShields = f.oppShields;
        }
        if (curU) prevU = curU;
        if (curO) prevO = curO;
      }

      collected.sort((a, b) => a.sec - b.sec);
      totalTimelineEventCount = collected.length;
      updateToolsToggleLabel();

      let tpCount = 0;
      if (tpContainer && tpSection) {
        if (watchCoachAudit) {
          const coachChips = [];
          const maxInfs = getWatchMaxUnlockedInfs();
          const topInfs = (watchCoachAudit.inflections || [])
            .slice()
            .sort((a, b) => watchInfSwing(b) - watchInfSwing(a))
            .slice(0, maxInfs)
            .sort((a, b) => a.tSec - b.tSec);
          for (const inf of topInfs) {
            const isSound = inf.verdict === 'SOUND_EV_PUNISH';
            const pct = Math.round((isSound ? inf.deltaHind : inf.deltaFog) * 100);
            const chipKind = isSound ? 'timing' : inf.deltaFog < 0 ? 'blunder' : 'brilliant';
            const shortAct = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary, inf.deltaFog);
            coachChips.push({
              sec: inf.tSec,
              kind: chipKind,
              inf,
              label: shortAct + ' @' + Math.round(inf.tSec) + 's (' + (pct >= 0 ? '+' : '') + pct + '%' + (isSound ? ' Hind' : '') + ')'
            });
          }
          if (HAS_SHARER_TIMING) {
            for (const th of (watchCoachAudit.moveTiming && watchCoachAudit.moveTiming.throws) || []) {
              if ((th.verdict === 'ALIGNMENT_LEAK' || th.verdict === 'SUBOPTIMAL') && th.avoidableTurnsLeaked > 0) {
                coachChips.push({
                  sec: th.tSec,
                  kind: 'timing',
                  label: '⏱️ ' + Math.round(th.tSec) + 's Leaked ' + th.avoidableTurnsLeaked + ' Turn' + (th.avoidableTurnsLeaked === 1 ? '' : 's') + ': ' + th.moveName
                });
              }
            }
          }
          coachChips.sort((a, b) => a.sec - b.sec);
          const formatWatchShadowName = (s) => String(s || '')
            .replace(/([A-Za-z0-9'.-]+(?:\s+\((?!Shadow\))[^)]+\))?)\s*\(\s*Shadow\s*\)/gi, 'S_$1')
            .replace(/\bShadow\s+(?!(?:Ball|Claw|Sneak|Punch|Force|Bone)\b)/gi, 'S_')
            .replace(/\bS_S_/gi, 'S_');
          const cappedCoach = coachChips.slice(0, 10);
          const tpRows = cappedCoach.filter(cc => cc.kind !== 'timing');
          const timingCoach = cappedCoach.filter(cc => cc.kind === 'timing');
          if (tpRows.length > 0) {
            const hdr = document.createElement('div');
            hdr.className = 'tp-two-col-hdr';
            hdr.innerHTML = '<span>What Happened (Tap to Jump)</span><span style="color:#fbbf24;">Alternate Option(s)</span>';
            tpContainer.appendChild(hdr);
          }
          for (const cc of tpRows) {
            const row = document.createElement('div');
            row.className = 'tp-two-col-row';
            const leftCol = document.createElement('div');
            leftCol.style.cssText = 'min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;';
            addChip(leftCol, formatWatchShadowName(cc.label), Math.max(0, cc.sec - 2.0), cc.sec, cc.kind, false);
            if (leftCol.firstElementChild) {
              leftCol.firstElementChild.style.whiteSpace = 'normal';
              leftCol.firstElementChild.style.wordBreak = 'break-word';
              leftCol.firstElementChild.style.lineHeight = '1.25';
              leftCol.firstElementChild.style.width = '100%';
            }
            const rightCol = document.createElement('div');
            rightCol.style.cssText = 'min-width:0;display:flex;flex-direction:column;gap:4px;align-items:stretch;';
            let tpActualWhyTxt = (cc.inf && cc.inf.actualWhy) ? String(cc.inf.actualWhy) : '';
            if (cc.inf && cc.inf.preSt && CAN_VIEWER_USE_WHATIF && watchCoachAudit.uSpecs) {
              const tpEvUserMv = (summaryHeader && Array.isArray(summaryHeader.timelineEvents))
                ? (summaryHeader.timelineEvents.find(ev => String(ev.type || '').toUpperCase().includes('CHARGE') && shortActorTag(ev.actor) === 'U' && Math.abs((Number(ev.t) || 0) - cc.inf.tSec) <= 1.0 && (ev.inferredMoveName || ev.move)) || null)
                : null;
              const tpUserThrowMv = cc.inf.preSt.chosenUserMoveName || (cc.inf.kind === 'CHARGED_THROW' && tpEvUserMv ? (tpEvUserMv.inferredMoveName || tpEvUserMv.move || null) : null);
              const tpSnap = {
                uSpecs: watchCoachAudit.uSpecs,
                oSpecs: watchCoachAudit.oSpecs,
                revOpp: cc.inf.revAtT || cc.inf.preSt.revOpp || 2,
                st: cc.inf.preSt,
                effSec: cc.inf.tSec,
                contextKind: cc.inf.preSt.contextKind || cc.inf.kind,
                incomingOppMoveName: cc.inf.preSt.incomingOppMoveName || null,
                chosenSwapIdx: cc.inf.preSt.chosenSwapIdx !== undefined ? cc.inf.preSt.chosenSwapIdx : null,
                chosenUserMoveName: tpUserThrowMv,
                hasTimingLeak: Boolean(cc.inf.preSt.hasTimingLeak || String(cc.inf.actualSummary || '').includes('leaked') || String(cc.inf.actualSummary || '').includes('on align')),
                isPostFaintSendIn: Boolean(cc.inf.preSt.isPostFaintSendIn)
              };
              const tpBranches = evaluateWatchWhatIfBranches(tpSnap, 2);
              const actualBr = tpBranches.find(b => b.isActual);
              if (!tpActualWhyTxt && actualBr && actualBr.whyLine) tpActualWhyTxt = actualBr.whyLine;
              const baseWFog = actualBr ? actualBr.wFog : ((typeof cc.inf.wAfterFog === 'number') ? cc.inf.wAfterFog : 0.5);
              const allowFarm2W = (cc.inf.preSt.contextKind || cc.inf.kind) === 'CHARGED_THROW';
              const rawAltList = tpBranches.filter(b => !b.isActual && b.st && (allowFarm2W || b.actionKind !== 'FARM_2_FAST'));
              const isCmpInfW = String(cc.inf.actualSummary || '').includes('Won CMP');
              const altList = cc.inf.deltaFog >= 0
                ? rawAltList.slice().sort((a, b) => {
                    const aD = a.wFog - baseWFog;
                    const bD = b.wFog - baseWFog;
                    const aCmp = isCmpInfW && aD <= -0.04 && (a.actionKind === 'NO_SHIELD' || a.actionKind === 'SHIELD') ? 1 : 0;
                    const bCmp = isCmpInfW && bD <= -0.04 && (b.actionKind === 'NO_SHIELD' || b.actionKind === 'SHIELD') ? 1 : 0;
                    if (aCmp !== bCmp) return bCmp - aCmp;
                    const aNeg = aD <= -0.04 ? 1 : 0;
                    const bNeg = bD <= -0.04 ? 1 : 0;
                    if (aNeg !== bNeg) return bNeg - aNeg;
                    return Math.abs(Math.abs(aD) - cc.inf.deltaFog) - Math.abs(Math.abs(bD) - cc.inf.deltaFog);
                  })
                : rawAltList.slice().sort((a, b) => b.wFog - a.wFog);
              const bestAlt = altList[0] || null;
              if (bestAlt) {
                const mkBranchBtn = (br, brIdx, isTop) => {
                  const bKey = String(cc.inf.id) + ':' + brIdx;
                  const isActBr = activeWatchWhatIfTpId === cc.inf.id && (activeWatchWhatIfBranchKey ? activeWatchWhatIfBranchKey === bKey : isTop);
                  const dPct = Math.round((br.wFog - baseWFog) * 100);
                  const dStr = (dPct >= 0 ? '+' : '') + dPct + '%';
                  const rngStr = (typeof br.wFogLow === 'number' && typeof br.wFogHigh === 'number' && Math.round((br.wFogHigh - br.wFogLow) * 100) >= 2) ? (' [' + Math.round(br.wFogLow * 100) + '-' + Math.round(br.wFogHigh * 100) + '%]') : '';
                  const btn = document.createElement('button');
                  btn.type = 'button';
                  btn.className = 'watch-sim-btn tp-alt-btn';
                  btn.style.cssText = isActBr
                    ? 'background:rgba(217,119,6,0.92);border-color:#fde68a;color:#fef3c7;font-size:10px;padding:3px 6px;'
                    : (isTop
                      ? 'background:rgba(120,53,15,0.55);border-color:rgba(251,191,36,0.5);color:#fde68a;font-size:10px;padding:3px 6px;'
                      : 'background:rgba(30,41,59,0.9);border-color:rgba(148,163,184,0.4);color:#e2e8f0;font-size:9.5px;padding:2.5px 6px;');
                  const brDisp = formatWatchShadowName(br.label);
                  btn.textContent = (isTop ? '🔀 ' : '↳ ') + brDisp + ' (' + dStr + rngStr + ')';
                  if (br.whyLine || br.pvSummary) btn.title = br.whyLine || br.pvSummary;
                  btn.onclick = () => {
                    if (activeWatchWhatIfTpId === cc.inf.id && activeWatchWhatIfBranchKey === bKey) {
                      activeWatchWhatIfTpId = null;
                      activeWatchWhatIfBranchKey = '';
                      activeWatchWhatIfCurve = [];
                      activeWatchWhatIfSummary = '';
                    } else {
                      const simR = simulateWatchWhatIfForwardCurve(tpSnap, br.st, watchSparkMaxT || 90, baseWFog);
                      activeWatchWhatIfTpId = cc.inf.id;
                      activeWatchWhatIfBranchKey = bKey;
                      activeWatchWhatIfCurve = simR.points;
                      activeWatchWhatIfPositive = dPct >= 0;
                      activeWatchWhatIfSummary = brDisp + ' (' + dStr + ' → Proj ' + Math.round(simR.endW * 100) + '% Emp · ' + Math.round((simR.endMinW ?? simR.endW) * 100) + '% Minimax · ±' + (simR.moePct ?? 8) + '% · ~' + (simR.estFinishSec || Math.round(watchSparkMaxT || 90)) + 's)' + ((br.whyLine || br.pvSummary) ? (' • ' + (br.whyLine || br.pvSummary)) : '');
                    }
                    renderWatchCoachStrip();
                    buildEventChips();
                  };
                  return btn;
                };
                rightCol.appendChild(mkBranchBtn(bestAlt, 0, true));
                const altWhyTxt = (bestAlt.whyLine || (cc.inf && cc.inf.altWhy) || '');
                if (altWhyTxt) {
                  const altWhyEl = document.createElement('div');
                  altWhyEl.style.cssText = 'font-size:9px;color:#fde68a;padding:0 4px;line-height:1.25;';
                  altWhyEl.textContent = '↳ ' + formatWatchShadowName(altWhyTxt);
                  rightCol.appendChild(altWhyEl);
                }
                const isScriptOpen = watchExpandedTimelineIds.has(cc.inf.id);
                const useHindW = watchTimelineHindsightIds.has(cc.inf.id);
                const scriptRow = document.createElement('div');
                scriptRow.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;align-items:center;';
                const playScriptBtn = document.createElement('button');
                playScriptBtn.type = 'button';
                playScriptBtn.className = 'watch-sim-btn';
                playScriptBtn.style.cssText = 'background:rgba(15,23,42,0.9);border-color:rgba(251,191,36,0.4);color:#fcd34d;font-size:9px;padding:1.5px 6px;';
                playScriptBtn.textContent = isScriptOpen ? '▾ Hide Alternate Timeline' : '▶ Play Out Alternate Timeline';
                playScriptBtn.onclick = () => {
                  if (watchExpandedTimelineIds.has(cc.inf.id)) watchExpandedTimelineIds.delete(cc.inf.id);
                  else watchExpandedTimelineIds.add(cc.inf.id);
                  buildEventChips();
                };
                scriptRow.appendChild(playScriptBtn);
                rightCol.appendChild(scriptRow);
                if (isScriptOpen) {
                  const scr = simulateAlternateWatchTimelineScript(tpSnap, bestAlt.st, useHindW);
                  if (scr) {
                    if (scr.isEarlyFogPrior) {
                      const togBtn = document.createElement('button');
                      togBtn.type = 'button';
                      togBtn.className = 'watch-sim-btn';
                      togBtn.style.cssText = 'background:rgba(56,189,248,0.15);border-color:rgba(56,189,248,0.45);color:#7dd3fc;font-size:8.5px;padding:1.5px 6px;';
                      togBtn.textContent = scr.oppBacklineLabel + ' (Tap to switch)';
                      togBtn.onclick = () => {
                        if (watchTimelineHindsightIds.has(cc.inf.id)) watchTimelineHindsightIds.delete(cc.inf.id);
                        else watchTimelineHindsightIds.add(cc.inf.id);
                        buildEventChips();
                      };
                      scriptRow.appendChild(togBtn);
                    }
                    const scrBox = document.createElement('div');
                    scrBox.style.cssText = 'background:rgba(2,6,23,0.92);border:1px solid rgba(251,191,36,0.35);border-radius:6px;padding:5px 7px;font-size:9px;color:#e2e8f0;display:flex;flex-direction:column;gap:2px;';
                    const scrHdr = document.createElement('div');
                    scrHdr.style.cssText = 'font-weight:800;color:#fde68a;';
                    scrHdr.textContent = scr.headline;
                    scrBox.appendChild(scrHdr);
                    scr.steps.forEach((st) => {
                      const stEl = document.createElement('div');
                      stEl.style.cssText = 'border-left:2px solid rgba(251,191,36,0.45);padding-left:5px;';
                      stEl.textContent = '@' + Math.round(st.tSec) + 's ' + formatWatchShadowName(st.text) + ' [' + st.shieldsReadout + ']';
                      scrBox.appendChild(stEl);
                    });
                    rightCol.appendChild(scrBox);
                  }
                }
                const extraAlts = altList.slice(1, 5);
                const extraSelected = extraAlts.some((_, exIdx) => activeWatchWhatIfTpId === cc.inf.id && activeWatchWhatIfBranchKey === (String(cc.inf.id) + ':' + (exIdx + 1)));
                const isExpanded = expandedWatchTpMoreIds.has(cc.inf.id) || extraSelected;
                if (extraAlts.length > 0) {
                  const moreBtn = document.createElement('button');
                  moreBtn.type = 'button';
                  moreBtn.className = 'watch-sim-btn';
                  moreBtn.style.cssText = 'align-self:flex-start;background:rgba(15,23,42,0.85);border-color:rgba(148,163,184,0.35);color:#cbd5e1;font-size:9px;padding:1.5px 6px;';
                  moreBtn.textContent = isExpanded ? 'Hide options ▴' : ('+More (' + extraAlts.length + ') ▾');
                  moreBtn.onclick = () => {
                    if (expandedWatchTpMoreIds.has(cc.inf.id)) expandedWatchTpMoreIds.delete(cc.inf.id);
                    else expandedWatchTpMoreIds.add(cc.inf.id);
                    buildEventChips();
                  };
                  rightCol.appendChild(moreBtn);
                  if (isExpanded) {
                    const moreWrap = document.createElement('div');
                    moreWrap.className = 'tp-more-wrap';
                    extraAlts.forEach((exBr, exIdx) => {
                      moreWrap.appendChild(mkBranchBtn(exBr, exIdx + 1, false));
                      if (exBr.whyLine) {
                        const exWhyEl = document.createElement('div');
                        exWhyEl.style.cssText = 'font-size:8.5px;color:#94a3b8;padding:0 6px 2px;line-height:1.2;';
                        exWhyEl.textContent = '↳ ' + formatWatchShadowName(exBr.whyLine);
                        moreWrap.appendChild(exWhyEl);
                      }
                    });
                    if (activeWatchWhatIfTpId === cc.inf.id) {
                      const clrBtn = document.createElement('button');
                      clrBtn.type = 'button';
                      clrBtn.className = 'watch-sim-btn';
                      clrBtn.style.cssText = 'align-self:flex-start;background:#334155;border-color:#64748b;color:#fca5a5;font-size:9px;padding:1.5px 6px;';
                      clrBtn.textContent = '✕ Clear';
                      clrBtn.onclick = () => { clearWatchWhatIfOverlay(); buildEventChips(); };
                      moreWrap.appendChild(clrBtn);
                    }
                    rightCol.appendChild(moreWrap);
                  }
                }
              } else {
                const noneSp = document.createElement('span');
                noneSp.style.cssText = 'font-size:9.5px;color:#64748b;padding:3px 4px;';
                noneSp.textContent = '— No alternate play';
                rightCol.appendChild(noneSp);
              }
            } else if (cc.inf && cc.inf.preSt && !CAN_VIEWER_USE_WHATIF) {
              const lockSp = document.createElement('span');
              lockSp.style.cssText = 'font-size:9.5px;color:#fbbf24;background:#1e293b;border:1px solid #334155;border-radius:5px;padding:3px 6px;';
              lockSp.textContent = '🔒 What-If (Legend Pro)';
              rightCol.appendChild(lockSp);
            } else {
              const naSp = document.createElement('span');
              naSp.style.cssText = 'font-size:9.5px;color:#64748b;padding:3px 4px;';
              naSp.textContent = '—';
              rightCol.appendChild(naSp);
            }
            if (tpActualWhyTxt) {
              const whyEl = document.createElement('div');
              whyEl.style.cssText = 'font-size:9px;color:#cbd5e1;padding:0 3px;line-height:1.25;';
              whyEl.textContent = '↳ ' + formatWatchShadowName(tpActualWhyTxt);
              leftCol.appendChild(whyEl);
            }
            row.appendChild(leftCol);
            row.appendChild(rightCol);
            tpContainer.appendChild(row);
            tpCount++;
          }
          const extraTpChipsRow = document.createElement('div');
          extraTpChipsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;';
          for (const cc of timingCoach) {
            addChip(extraTpChipsRow, cc.label, Math.max(0, cc.sec - 2.0), cc.sec, cc.kind, false);
            tpCount++;
          }
          if (extraTpChipsRow.childElementCount > 0) {
            tpContainer.appendChild(extraTpChipsRow);
          }
        }
        if (Array.isArray(customWatchAnnotations) && customWatchAnnotations.length > 0) {
          const notesRow = document.createElement('div');
          notesRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;';
          for (const ca of customWatchAnnotations.slice(0, 12)) {
            const ts = Number(ca.tSec) || 0;
            const author = String(ca.authorHandle || (ca.authorRole === 'coach' ? 'Coach' : 'Note')).slice(0, 18);
            const lbl = '📝 @' + Math.round(ts) + 's ' + author + (ca.detail ? (': ' + String(ca.detail).slice(0, 28)) : '');
            addChip(notesRow, lbl, Math.max(0, ts - 1.5), ts, 'timing', false);
            tpCount++;
          }
          tpContainer.appendChild(notesRow);
        }
        tpSection.style.display = tpCount > 0 ? 'flex' : 'none';
        if (tpLabel) {
          tpLabel.textContent = '🎯 Key Turning Points & What-If (' + tpCount + ')';
        }
        syncTurningPointsCollapseUi();
      }

      const hdrLabel = document.getElementById('chips-count-label');
      if (hdrLabel) {
        hdrLabel.textContent = collected.length > 0 ? ('⏭ Battle Timeline (' + collected.length + ')') : '⏭ Battle Timeline';
      }

      if (collected.length === 0) {
        const emptySpan = document.createElement('span');
        emptySpan.style.cssText = 'font-size:10.5px;color:#64748b;padding:2px 0;';
        emptySpan.textContent = 'No discrete charged-move or swap events recorded in this trace.';
        container.appendChild(emptySpan);
        return;
      }

      for (const item of collected) {
        const jumpSec = Math.max(0, item.sec - 1.5);
        addChip(container, item.label, jumpSec, item.sec, item.kind, true);
      }
    }

    function addChip(container, label, jumpSec, eventSec = 0, kind = 'other', trackTimeline = true) {
      const chip = document.createElement('span');
      chip.className = 'event-chip chip-' + kind;
      chip.textContent = label;
      chip.title = 'Jump to ' + jumpSec.toFixed(1) + 's';
      chip.onclick = () => {
        video.currentTime = jumpSec / mp4TimeCompressionRatio;
        syncHudFrame();
        if (!isWatchDesktopSidebar() && (window.scrollY || document.documentElement.scrollTop || 0) > 40) {
          try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) {}
        }
      };
      container.appendChild(chip);
      if (trackTimeline) {
        renderedEventChipList.push({ el: chip, eventSec: eventSec || jumpSec });
      }
    }

    let clipExportCancelFlag = false;
    let activeClipRecorder = null;
    let latestExportedClipBlob = null;
    let latestExportedClipName = 'silphscope_clip_' + (BOOT.SHARE_ID_RAW || SHARE_ID || '') + '.mp4';
    let clipStudioInitialized = false;

    function isClipExportEntitled() {
      if (IS_FEATURED_SHARE) return true;
      const allowed = new Set(['supporter', 'base', 'pro', 'vip', 'comp']);
      return allowed.has(String(VIEWER_OWN_TIER || '').toLowerCase()) || allowed.has(String(EFFECTIVE_SHARER_TIER || '').toLowerCase());
    }

    function computeDefaultClipAnchor() {
      const endBound = Math.max(8, Math.min(300, Math.round((getEffectiveBattleEndSec() || SHARE_DURATION_SEC || 90) * 10) / 10));
      const infs = (watchCoachAudit && Array.isArray(watchCoachAudit.inflections)) ? watchCoachAudit.inflections : [];
      const fallbackHeadline = cleanWatchLg(SHARE_LEAGUE || 'SilphScope PvP') + ' • Highlight Clip';
      const win = computeClutchHighlightWindow(endBound, infs, fallbackHeadline);
      let headline = win.headline;
      let bestInf = null;
      let bestMag = -1;
      for (const inf of infs) {
        const rawT = inf ? Number(inf.tSec ?? inf.timeSec) : NaN;
        if (!inf || !Number.isFinite(rawT)) continue;
        const mag = Math.abs(Number(inf.deltaFog) || 0);
        if (mag > bestMag || (mag === bestMag && Number(inf.deltaFog) > Number(bestInf && bestInf.deltaFog))) {
          bestMag = mag;
          bestInf = inf;
        }
      }
      if (bestInf) {
        const df = Math.round((Number(bestInf.deltaFog) || 0) * 100);
        const dfStr = df >= 0 ? ('+' + df + '% EV') : (df + '% Swing');
        const shortAct = formatWorkerInflectionShortAction(bestInf.kind, bestInf.verdict, bestInf.actualSummary || bestInf.headline, bestInf.deltaFog);
        headline = ('⚡ ' + dfStr + ' · ' + (shortAct || bestInf.headline || 'Key Turning Point')).slice(0, 62);
      }
      return { endBound, startSec: win.startSec, endSec: win.endSec, headline, inflections: infs };
    }

    function updateClipTrimLabels() {
      const sEl = document.getElementById('clip-start-range');
      const eEl = document.getElementById('clip-end-range');
      if (!sEl || !eEl) return;
      const s = Number(sEl.value) || 0;
      const e = Number(eEl.value) || 18;
      document.getElementById('clip-start-lbl').textContent = s.toFixed(1) + 's';
      document.getElementById('clip-end-lbl').textContent = e.toFixed(1) + 's';
      document.getElementById('clip-dur-lbl').textContent = Math.max(0, e - s).toFixed(1) + 's';
    }

    function onClipTrimChanged(which) {
      const sEl = document.getElementById('clip-start-range');
      const eEl = document.getElementById('clip-end-range');
      if (!sEl || !eEl) return;
      const maxDur = Number(eEl.max) || 120;
      let s = Number(sEl.value) || 0;
      let e = Number(eEl.value) || 18;
      if (which === 'start') {
        if (e - s < 5) e = Math.min(maxDur, s + 5);
        if (e - s > 30) e = s + 30;
        if (e - s < 5) s = Math.max(0, e - 5);
      } else {
        if (e - s < 5) s = Math.max(0, e - 5);
        if (e - s > 30) s = e - 30;
        if (e - s < 5) e = Math.min(maxDur, s + 5);
      }
      sEl.value = String(Math.round(s * 2) / 2);
      eEl.value = String(Math.round(e * 2) / 2);
      updateClipTrimLabels();
    }

    function jumpAndAnchorClipAt(tSec, labelText) {
      const eEl = document.getElementById('clip-end-range');
      const sEl = document.getElementById('clip-start-range');
      const hEl = document.getElementById('clip-headline-input');
      if (!sEl || !eEl) return;
      const maxDur = Number(eEl.max) || 120;
      let s = Math.max(0, Math.round((tSec - 6) * 2) / 2);
      let e = Math.min(maxDur, Math.round((s + 16) * 2) / 2);
      if (e - s < 10 && maxDur >= 10) s = Math.max(0, e - 12);
      sEl.value = String(s);
      eEl.value = String(e);
      if (hEl && labelText) hEl.value = String(labelText).slice(0, 62);
      updateClipTrimLabels();
      try {
        video.currentTime = s / mp4TimeCompressionRatio;
        syncHudFrame();
      } catch (_) {}
    }

    function initClipStudioFromAudit() {
      const anchor = computeDefaultClipAnchor();
      const sEl = document.getElementById('clip-start-range');
      const eEl = document.getElementById('clip-end-range');
      const hEl = document.getElementById('clip-headline-input');
      const blurEl = document.getElementById('clip-blur-names');
      const chipsEl = document.getElementById('clip-anchor-chips');
      if (sEl && eEl) {
        sEl.max = String(Math.max(10, anchor.endBound));
        eEl.max = String(Math.max(10, anchor.endBound));
        sEl.value = String(anchor.startSec);
        eEl.value = String(anchor.endSec);
      }
      if (hEl && !clipStudioInitialized) hEl.value = anchor.headline;
      if (blurEl && !clipStudioInitialized) blurEl.checked = Boolean(hideNames);
      if (chipsEl) {
        chipsEl.innerHTML = '';
        anchor.inflections.slice(0, 4).forEach((inf, idx) => {
          const t = Number(inf && (inf.tSec ?? inf.timeSec)) || 0;
          const df = Math.round((Number(inf && inf.deltaFog) || 0) * 100);
          const dfS = df >= 0 ? ('+' + df + '%') : (df + '%');
          const b = document.createElement('button');
          b.type = 'button';
          b.style.cssText = 'padding:2px 6px;font-size:9.5px;border-radius:5px';
          b.textContent = (idx === 0 ? '🔥 ' : '🎯 ') + t.toFixed(0) + 's (' + dfS + ')';
          const lbl = '⚡ ' + dfS + ' EV · ' + (formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary || inf.headline, inf.deltaFog) || 'Key Play');
          b.onclick = () => jumpAndAnchorClipAt(t, lbl);
          chipsEl.appendChild(b);
        });
      }
      updateClipTrimLabels();
      const entNotice = document.getElementById('clip-entitlement-notice');
      const ctrlBox = document.getElementById('clip-studio-controls');
      if (entNotice && ctrlBox) {
        if (!isClipExportEntitled()) {
          entNotice.style.display = 'block';
          entNotice.innerHTML = '🔒 <strong>9:16 Highlight Clip Exporter</strong> unlocks in <strong>Lifetime Supporter ($2)</strong>, <strong>Legend Pro</strong> &amp; <strong>VIP / Coach</strong> (30 FPS native). <a href="https://silphscopepvp.com/?view=home#pricing" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-weight:800;text-decoration:underline">Unlock Now ↗</a>';
          ctrlBox.style.opacity = '0.55';
        } else {
          entNotice.style.display = 'none';
          ctrlBox.style.opacity = '1';
        }
      }
      clipStudioInitialized = true;
      if (new URLSearchParams(window.location.search).get('clip') === '1') {
        toggleClipStudioDrawer(true);
      }
    }

    function toggleClipStudioDrawer(forceState) {
      const drawer = document.getElementById('clip-studio-drawer');
      if (!drawer) return;
      const show = typeof forceState === 'boolean' ? forceState : (drawer.style.display === 'none');
      drawer.style.display = show ? 'flex' : 'none';
      const btn = document.getElementById('btn-export');
      if (btn) btn.classList.toggle('active', show);
      if (show) {
        if (!clipStudioInitialized) initClipStudioFromAudit();
        const toolsD = document.getElementById('tools-drawer');
        if (toolsD && !toolsD.classList.contains('open')) toolsD.classList.add('open');
        if (!isWatchDesktopSidebar() && typeof drawer.scrollIntoView === 'function') {
          setTimeout(() => { try { drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 40);
        }
      }
    }

    function cancelClipExport() {
      clipExportCancelFlag = true;
      try { if (activeClipRecorder && activeClipRecorder.state === 'recording') activeClipRecorder.stop(); } catch (_) {}
      try { if (!video.paused) video.pause(); } catch (_) {}
    }

    function drawClipRoundedRect(c, x, y, w, h, r, fill, stroke, lw = 1.5) {
      const rr = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + rr, y);
      c.lineTo(x + w - rr, y);
      c.quadraticCurveTo(x + w, y, x + w, y + rr);
      c.lineTo(x + w, y + h - rr);
      c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      c.lineTo(x + rr, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - rr);
      c.lineTo(x, y + rr);
      c.quadraticCurveTo(x, y, x + rr, y);
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    }

    async function exportWithHud() {
      if (!isClipExportEntitled()) {
        toggleClipStudioDrawer(true);
        return;
      }
      const runBtn = document.getElementById('btn-clip-run');
      const cancelBtn = document.getElementById('btn-clip-cancel');
      const progWrap = document.getElementById('clip-progress-wrap');
      const progBar = document.getElementById('clip-progress-bar');
      const progTxt = document.getElementById('clip-progress-txt');
      const resActions = document.getElementById('clip-result-actions');
      const startSec = Number(document.getElementById('clip-start-range')?.value) || 0;
      const endSec = Math.max(startSec + 4, Number(document.getElementById('clip-end-range')?.value) || 18);
      const blurOn = Boolean(document.getElementById('clip-blur-names')?.checked);
      const customHeadline = (document.getElementById('clip-headline-input')?.value || '').trim() || (cleanWatchLg(SHARE_LEAGUE) + ' • Highlight Clip');

      clipExportCancelFlag = false;
      latestExportedClipBlob = null;
      if (runBtn) { runBtn.disabled = true; runBtn.textContent = '⏳ Rendering 9:16...'; }
      if (cancelBtn) cancelBtn.style.display = 'inline-flex';
      if (progWrap) progWrap.style.display = 'flex';
      if (resActions) resActions.style.display = 'none';
      if (progBar) progBar.style.width = '2%';
      if (progTxt) progTxt.textContent = 'Seeking clip start (' + startSec.toFixed(1) + 's)...';

      try {
        if (typeof MediaRecorder === 'undefined') throw new Error('MediaRecorder is unavailable in this browser.');
        const mimeCandidates = [
          'video/mp4;codecs=avc1.42E01E',
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm'
        ];
        const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
        const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
        latestExportedClipName = 'silphscope_clip_' + (BOOT.SHARE_ID_RAW || SHARE_ID || '') + '_' + Math.round(startSec) + 's.' + ext;

        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 1280;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D unavailable.');

        const stream = canvas.captureStream(30);
        const recOpts = chosenMime ? { mimeType: chosenMime, videoBitsPerSecond: 2600000 } : { videoBitsPerSecond: 2600000 };
        const recorder = new MediaRecorder(stream, recOpts);
        activeClipRecorder = recorder;
        const chunks = [];
        recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.onstop = () => {
          activeClipRecorder = null;
          if (!clipExportCancelFlag && chunks.length > 0) {
            const blob = new Blob(chunks, { type: chosenMime || ('video/' + ext) });
            latestExportedClipBlob = blob;
            const dlBtn = document.getElementById('btn-clip-download');
            const shBtn = document.getElementById('btn-clip-share');
            if (dlBtn) {
              dlBtn.onclick = () => {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = latestExportedClipName;
                a.click();
              };
            }
            if (shBtn) {
              shBtn.onclick = async () => {
                try {
                  const f = new File([blob], latestExportedClipName, { type: blob.type || ('video/' + ext) });
                  if (navigator.share && navigator.canShare && navigator.canShare({ files: [f] })) {
                    await navigator.share({ files: [f], title: customHeadline, text: 'SilphScope PvP 9:16 Highlight Clip' });
                    return;
                  }
                } catch (_) {}
                if (dlBtn) dlBtn.click();
              };
            }
            if (resActions) resActions.style.display = 'flex';
            if (progBar) progBar.style.width = '100%';
            if (progTxt) progTxt.textContent = '✅ 720×1280 Clip Ready (' + (blob.size / (1024 * 1024)).toFixed(1) + ' MB · .' + ext + ')';
          } else {
            if (progTxt) progTxt.textContent = 'Export cancelled.';
          }
          if (runBtn) { runBtn.disabled = false; runBtn.textContent = '🎬 Export 9:16 Clip'; }
          if (cancelBtn) cancelBtn.style.display = 'none';
        };

        const wasPlaying = !video.paused;
        const prevRate = video.playbackRate;
        video.pause();
        video.currentTime = Math.max(0, startSec / mp4TimeCompressionRatio);
        await new Promise((resolve) => {
          const onSeeked = () => { video.removeEventListener('seeked', onSeeked); resolve(); };
          video.addEventListener('seeked', onSeeked, { once: true });
          setTimeout(resolve, 650);
        });
        video.playbackRate = Math.max(0.25, Math.min(2.0, 1.0 / mp4TimeCompressionRatio));
        await video.play();
        recorder.start(250);

        const expTheme = WATCH_THEME_PRESETS[activeWatchThemeId] || WATCH_THEME_PRESETS[DEFAULT_WATCH_THEME_ID];
        const stageAccent = expTheme.isLight ? (expTheme.id === 'sylveon_pink' ? '#f472b6' : '#38bdf8') : expTheme.accent;
        const stageAmber = expTheme.isLight ? (expTheme.id === 'sylveon_pink' ? '#38bdf8' : '#a78bfa') : expTheme.amber;
        const cardFill = 'rgba(' + (expTheme.cardRgb || '11, 21, 38') + ', 0.94)';
        const eloVal = summaryHeader && Number(summaryHeader.userElo) > 0 ? ('ELO ' + Math.round(Number(summaryHeader.userElo))) : '';
        const lgText = cleanWatchLg(SHARE_LEAGUE || 'SilphScope PvP');

        const drawTick = () => {
          const effectiveSec = (Number(video.currentTime) || 0) * mp4TimeCompressionRatio;
          if (clipExportCancelFlag || video.paused || video.ended || effectiveSec >= endSec) {
            try { if (!video.paused) video.pause(); } catch (_) {}
            video.playbackRate = prevRate || 1.0;
            if (recorder.state === 'recording') recorder.stop();
            if (!wasPlaying) syncHudFrame();
            return;
          }

          const pct = Math.max(2, Math.min(99, Math.round(((effectiveSec - startSec) / Math.max(1, endSec - startSec)) * 100)));
          if (progBar) progBar.style.width = pct + '%';
          if (progTxt) progTxt.textContent = 'Encoding 720×1280 @ 30fps (' + pct + '%)...';

          // 1. Background
          ctx.fillStyle = expTheme.bg || '#050810';
          ctx.fillRect(0, 0, 720, 1280);

          // 2. Top Creator Header Bar (0..152px)
          drawClipRoundedRect(ctx, 18, 16, 684, 128, 18, cardFill, stageAccent, 2);
          ctx.fillStyle = stageAmber;
          ctx.font = '800 20px system-ui, -apple-system, sans-serif';
          ctx.fillText(lgText + (eloVal ? ('  •  ' + eloVal) : ''), 38, 52);
          ctx.fillStyle = '#34D399';
          ctx.font = '900 25px system-ui, -apple-system, sans-serif';
          ctx.fillText(customHeadline.slice(0, 48), 38, 92);
          ctx.fillStyle = expTheme.muted || '#94A3B8';
          ctx.font = '700 16px monospace';
          ctx.fillText('T+' + effectiveSec.toFixed(1) + 's  •  SilphScope PvP Creator Stage', 38, 124);

          // 3. Center Uncropped Gameplay Stage (y = 156..1076px, height 920px)
          const vw = Number(video.videoWidth) || 544;
          const vh = Number(video.videoHeight) || 1184;
          const stageH = 920;
          const drawH = stageH;
          const drawW = Math.min(684, Math.round((vw / Math.max(1, vh)) * drawH));
          const drawX = Math.round((720 - drawW) / 2);
          const drawY = 156;
          drawClipRoundedRect(ctx, drawX - 3, drawY - 3, drawW + 6, drawH + 6, 14, '#020617', stageAccent, 2);
          ctx.drawImage(video, drawX, drawY, drawW, drawH);

          // 4. Smart hideNames Trainer IGN Privacy Blur (strictly below white Pokemon nameplates & Pokeballs)
          const f = findFrameAtSec(effectiveSec);
          if (blurOn) {
            const isCut = Boolean(f && f.isCutsceneActive);
            const isIntro = Boolean(f && f.isIntroCountdownActive);
            const maskRect = (rx, ry, rw, rh) => {
              const bx = Math.round(drawX + rx * drawW);
              const by = Math.round(drawY + ry * drawH);
              const bw = Math.round(rw * drawW);
              const bh = Math.round(rh * drawH);
              drawClipRoundedRect(ctx, bx, by, bw, bh, 6, 'rgba(8, 14, 28, 0.92)', 'rgba(148, 163, 184, 0.45)', 1);
              ctx.fillStyle = '#94A3B8';
              ctx.font = '700 10px monospace';
              ctx.fillText('TRAINER', bx + 6, by + Math.round(bh * 0.68));
            };
            if (!isCut) {
              maskRect(0.02, 0.118, 0.36, 0.032);
              maskRect(0.62, 0.118, 0.36, 0.032);
            }
            if (isIntro) {
              maskRect(0.04, 0.16, 0.42, 0.08);
              maskRect(0.54, 0.16, 0.42, 0.08);
            }
          }

          // 5. Bottom Synced Duel Scope HUD Bar (1088..1264px)
          drawClipRoundedRect(ctx, 18, 1088, 684, 176, 18, cardFill, stageAccent, 2);
          if (f) {
            const payload = (typeof buildReplayOverlayPayload === 'function') ? buildReplayOverlayPayload(f) : null;
            const sd = payload && payload.shieldDecisionOverlay;
            const hasSd = Boolean(showShieldHud && sd && sd.visible);
            ctx.fillStyle = expTheme.text || '#F8FAFC';
            ctx.font = '800 21px system-ui, -apple-system, sans-serif';
            const uTxt = (f.userActiveSpecies || 'User') + ' ' + (f.userHpPct ?? '--') + '% (' + (f.userEnergy ?? 0) + 'E)';
            const oTxt = (f.oppActiveSpecies || 'Opp') + ' ' + (f.oppHpPct ?? '--') + '% (' + (f.oppEnergy ?? 0) + 'E)';
            ctx.fillText((uTxt + '  vs  ' + oTxt).slice(0, 56), 36, 1124);

            ctx.fillStyle = hasSd ? '#FBBF24' : stageAccent;
            ctx.font = '800 19px system-ui, -apple-system, sans-serif';
            const expLine1 = hasSd
              ? String(sd.headerLineText || '⚡ INCOMING MOVE')
              : ((useLegacyCoachReplay && hasLegacyCoachTrace && f.recommendedAction)
                ? f.recommendedAction
                : ((payload && payload.tacticalRec && payload.tacticalRec.line1Text) || (f.moveBannerText ? ('⚡ ' + f.moveBannerText) : 'Duel Scope HUD Synced')));
            ctx.fillText(String(expLine1).slice(0, 54), 36, 1164);

            ctx.fillStyle = stageAmber;
            ctx.font = '700 16px monospace';
            const shTxt = '🛡️ ' + (f.userShields ?? 2) + ' vs ' + (f.oppShields ?? 2) + '  •  F#' + String(f.frameIdx || 0).padStart(4, '0');
            ctx.fillText(shTxt, 36, 1202);
          }
          ctx.fillStyle = stageAccent;
          ctx.font = '800 15px system-ui, -apple-system, sans-serif';
          ctx.fillText('SilphScope PvP  •  silphscopepvp.com  •  dvr.silphscopepvp.com', 36, 1240);

          requestAnimationFrame(drawTick);
        };
        requestAnimationFrame(drawTick);
      } catch (e) {
        alert('9:16 Clip Export error: ' + (e && e.message ? e.message : e));
        if (runBtn) { runBtn.disabled = false; runBtn.textContent = '🎬 Export 9:16 Clip'; }
        if (cancelBtn) cancelBtn.style.display = 'none';
      }
    }

    loadTrace();
    maybeUpgradeWatchSessionFromStorage();
if (typeof window !== 'undefined') {
  Object.assign(window, {
    applyReplayCompactPreset, cancelClipExport, closeReplayTheater, copyWatchCoachInviteLink,
    cycleReplayCompactToolbar, cycleWatchCountMode, cycleWatchDmgMode, cycleWatchLeakGraph, exportWithHud,
    flagOrEditCurrentIssue, onClipTrimChanged, scrubVideo, setHudMode, setSpeed,
    shareCurrentReplayMoment, stepFrame, toggleClipStudioDrawer, toggleHudPos,
    toggleLayout, toggleLegacyCoachReplay, togglePlay, togglePrivacy,
    toggleReplayCompactChip, toggleShieldHud, toggleToolsDrawer, toggleTurningPointsSection,
    toggleWatchClearBg, toggleWatchEnergyCursor, toggleWatchNoteDrawer, toggleWatchSparkline,
    toggleWatchWhatIfDrawer, unflagCurrentIssue, updateOpacity,
  });
}
