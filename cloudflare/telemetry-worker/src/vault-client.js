const __BOOT__ = (typeof window !== 'undefined' && window.__SSPVP_VAULT_BOOT__) || {};
    const CLIENT_KEY = 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c';
    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
    function escJsArg(s) {
      return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    }

    function readSharedCookie(name) {
      try {
        const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
        return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
      } catch (_) { return ''; }
    }
    function writeSharedCookies(user) {
      try {
        const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
        const sec = window.location.protocol === 'https:' ? '; Secure' : '';
        if (user && user.toLowerCase() !== 'featured') {
          document.cookie = 'sspvp_vault_user=' + encodeURIComponent(user) + '; path=/; max-age=2592000; SameSite=Lax' + dom + sec;
          document.cookie = 'sspvp_vault_auth=1; path=/; max-age=2592000; SameSite=Lax' + dom + sec;
        }
      } catch (_) {}
    }
    const DEFAULT_VAULT_THEME_ID = 'duel_scope_midnight';
    const VAULT_THEME_PRESETS = __BOOT__.VAULT_THEME_PRESETS;
    const VAULT_WATERMARK_SVGS = __BOOT__.VAULT_WATERMARK_SVGS;
    function normalizeVaultThemeId(raw) {
      const c = String(raw || '').trim();
      if (!c || c === 'amoled_cyan' || c === 'amoled_matrix' || c === 'slate') return DEFAULT_VAULT_THEME_ID;
      if (c === 'instinct_light') return 'instinct_dark';
      if (c === 'valor_light') return 'valor_dark';
      if (c === 'mystic_dark') return 'mystic_light';
      if (c === 'sylveon_light') return 'sylveon_pink';
      return VAULT_THEME_PRESETS[c] ? c : DEFAULT_VAULT_THEME_ID;
    }
    let activeVaultThemeId = DEFAULT_VAULT_THEME_ID;
    let activeVaultWatermark = true;
    function writeSharedThemeCookies(themeId, watermarkOn) {
      try {
        const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
        const sec = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = 'sspvp_theme=' + encodeURIComponent(normalizeVaultThemeId(themeId)) + '; path=/; max-age=31536000; SameSite=Lax' + dom + sec;
        document.cookie = 'sspvp_watermark=' + (watermarkOn ? '1' : '0') + '; path=/; max-age=31536000; SameSite=Lax' + dom + sec;
      } catch (_) {}
    }
    function applyVaultTheme(themeId, showWatermark, persistCookie) {
      const norm = normalizeVaultThemeId(themeId);
      const t = VAULT_THEME_PRESETS[norm] || VAULT_THEME_PRESETS[DEFAULT_VAULT_THEME_ID];
      const wmOn = showWatermark !== false;
      activeVaultThemeId = t.id;
      activeVaultWatermark = wmOn;
      const root = document.documentElement;
      root.classList.toggle('vault-light', Boolean(t.isLight));
      root.style.setProperty('--bg', t.bg);
      root.style.setProperty('--bg-mid', t.bgMid || t.bg);
      root.style.setProperty('--card', t.card);
      root.style.setProperty('--card-alt', t.cardAlt);
      root.style.setProperty('--card-rgb', t.cardRgb);
      root.style.setProperty('--border', t.border);
      root.style.setProperty('--accent', t.accent);
      root.style.setProperty('--accent-hover', t.accentHover);
      root.style.setProperty('--accent-rgb', t.accentRgb);
      root.style.setProperty('--cyan', t.cyan);
      root.style.setProperty('--amber', t.amber);
      root.style.setProperty('--amber-hover', t.amberHover);
      root.style.setProperty('--amber-rgb', t.amberRgb);
      root.style.setProperty('--rose', t.rose);
      root.style.setProperty('--text', t.text);
      root.style.setProperty('--muted', t.muted);
      root.style.setProperty('--text-dim', t.textDim);
      root.style.setProperty('--cta-text', t.ctaText);
      root.style.setProperty('--cta2-text', t.cta2Text);
      root.style.setProperty('--wm-opacity', String(t.wmAlpha || 0.20));
      const mc = document.getElementById('meta-theme-color');
      if (mc) mc.setAttribute('content', t.bg);
      const wmEl = document.getElementById('vault-watermark-bg');
      if (wmEl) {
        if (wmOn && VAULT_WATERMARK_SVGS[t.id]) {
          wmEl.innerHTML = VAULT_WATERMARK_SVGS[t.id];
          wmEl.classList.remove('hidden');
        } else {
          wmEl.classList.add('hidden');
        }
      }
      if (persistCookie) writeSharedThemeCookies(t.id, wmOn);
    }
    function clearSharedCookies() {
      try {
        const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
        const sec = window.location.protocol === 'https:' ? '; Secure' : '';
        ['sspvp_vault_user', 'sspvp_vault_auth', 'sspvp_vault_session', 'sspvp_theme', 'sspvp_watermark'].forEach((ck) => {
          document.cookie = ck + '=; path=/; max-age=0; SameSite=Lax' + dom + sec;
          document.cookie = ck + '=; path=/; max-age=0; SameSite=Lax' + sec;
        });
      } catch (_) {}
    }
    function userFromSession(tok) {
      try {
        if (!tok) return '';
        const pts = String(tok).trim().split('.');
        if ((pts.length === 4 || pts.length === 5) && pts[0] && (Number(pts[2]) || 0) > Date.now()) {
          if (pts[0].toLowerCase() !== 'featured' && pts[0].toLowerCase() !== 'anonymous') return pts[0];
        }
      } catch (_) {}
      return '';
    }

    const params = new URLSearchParams(window.location.search);
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const pathUser = (pathParts[0] === 'u' || pathParts[0] === 'vault') && pathParts[1] ? decodeURIComponent(pathParts[1]) : '';
    let sessionToken = '';
    const hasAuthCookie = Boolean(readSharedCookie('sspvp_vault_auth') === '1' || readSharedCookie('sspvp_vault_session'));
    const storedVaultUser = (localStorage.getItem('sspvp_vault_user') || '').trim();
    const storedWebUser = (localStorage.getItem('gbl_web_screen_name_v700') || '').trim();
    const cookieVaultUser = readSharedCookie('sspvp_vault_user');
    const loggedInUser = [storedVaultUser, storedWebUser, cookieVaultUser].find(
      (u) => u && u.toLowerCase() !== 'featured'
    ) || '';
    if (loggedInUser) {
      try {
        localStorage.setItem('sspvp_vault_user', loggedInUser);
        localStorage.setItem('gbl_web_screen_name_v700', loggedInUser);
      } catch (_) {}
      if (hasAuthCookie) writeSharedCookies(loggedInUser);
      const ckTheme = readSharedCookie('sspvp_theme');
      const ckWm = readSharedCookie('sspvp_watermark');
      if (ckTheme || ckWm) {
        applyVaultTheme(ckTheme || DEFAULT_VAULT_THEME_ID, ckWm !== '0' && ckWm !== 'false', false);
      }
    } else {
      applyVaultTheme(DEFAULT_VAULT_THEME_ID, true, false);
    }
    const savedUser = params.get('user') || pathUser || loggedInUser || '';
    const clipBattleIdParam = (params.get('clipBattleId') || '').trim();
    let clipAutoOpened = false;
    const savedKey = '';
    const savedEmail = params.get('email') || localStorage.getItem('sspvp_vault_email') || '';
    let currentVaultData = null;
    let currentFilter = 'all'; // 'all' | 'starred'
    let cpTierFilter = 'ALL'; // 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER'
    let cupFilter = 'ALL'; // 'ALL' | specific cup string
    function cleanLg(s) {
      const stripped = String(s || '').trim().replace(/\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$/i, '').trim();
      const u = stripped.toUpperCase();
      if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
      if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
      if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
      return stripped.replace(/\bBattle\s+Frontier\b/gi, 'BF');
    }
    function resolveCpTier(rawLeague) {
      const upper = String(rawLeague || '').trim().toUpperCase();
      if (!upper) return 'GREAT';
      if (upper.indexOf('(10000)') >= 0 || upper.indexOf('MASTER') >= 0 || upper === 'BATTLE FRONTIER (MASTER)' || upper === 'BF (MASTER)') return 'MASTER';
      if (upper.indexOf('(2500)') >= 0 || upper.indexOf('ULTRA') >= 0 || upper.indexOf('CAULDRON') >= 0) return 'ULTRA';
      return 'GREAT';
    }
    function formatCupLabel(lg, tier) {
      const clean = cleanLg(lg);
      const u = clean.toUpperCase();
      if (tier !== 'ALL' && (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE')) return 'Open / Standard';
      if (tier !== 'ALL' && u.indexOf('MEGA ') === 0) return clean;
      if (tier !== 'ALL' && u.indexOf('MEGA') >= 0) return 'Mega (' + clean + ')';
      return clean;
    }
    function setCpTierFilter(t) { cpTierFilter = t; cupFilter = 'ALL'; renderReplayGrid(); }
    function setCupFilter(c) { cupFilter = c; renderReplayGrid(); }

    // Clean up any legacy stored credentials/OAuth state from localStorage
    try {
      localStorage.removeItem('sspvp_github_token');
      localStorage.removeItem('sspvp_pending_gh_device');
      localStorage.removeItem('sspvp_vault_session');
      localStorage.removeItem('sspvp_vault_key');
      localStorage.removeItem('gbl_web_unlock_key_v700');
    } catch (_) {}

    document.getElementById('inp-user').value = savedUser;
    document.getElementById('inp-key').value = savedKey;
    document.getElementById('inp-email').value = savedEmail;

    function toggleLoginPanel() {
      const el = document.getElementById('owner-login-panel');
      el.style.display = el.style.display === 'none' ? 'flex' : 'none';
    }

    function setAuthTab(tab) {
      ['token', 'password'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('active', t === tab);
        document.getElementById('pane-' + t).style.display = t === tab ? 'flex' : 'none';
      });
    }

    function logoutVault() {
      sessionToken = '';
      localStorage.removeItem('sspvp_vault_session');
      localStorage.removeItem('sspvp_vault_user');
      localStorage.removeItem('sspvp_vault_key');
      localStorage.removeItem('gbl_web_unlock_key_v700');
      localStorage.removeItem('sspvp_pending_gh_device');
      clearSharedCookies();
      fetch('/v1/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
      applyVaultTheme(DEFAULT_VAULT_THEME_ID, true, false);
      document.getElementById('inp-user').value = 'Featured';
      document.getElementById('inp-key').value = '';
      document.getElementById('inp-password').value = '';
      document.getElementById('btn-logout').style.display = 'none';
      loadVault();
    }

    function copyVaultShareUrl() {
      const user = document.getElementById('inp-user').value.trim();
      if (!user) return alert('Enter a Trainer ID first.');
      const shareUrl = window.location.origin + '/vault?user=' + encodeURIComponent(user);
      navigator.clipboard.writeText(shareUrl);
      alert('Copied Vault Page URL: ' + shareUrl);
    }

    async function requestVaultClaimCode() {
      const email = document.getElementById('inp-email').value.trim();
      const user = document.getElementById('inp-user').value.trim();
      if (!email || email.indexOf('@') < 1) {
        return alert('Enter your Checkout Email first.');
      }
      try {
        const res = await fetch('/v1/license/claim/start', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user || 'trainer'
          },
          body: JSON.stringify({ email })
        });
        const data = await res.json();
        alert(data.message || data.error || 'Request processed.');
      } catch (e) {
        alert('Error sending claim code: ' + e.message);
      }
    }

    async function loginWithToken() {
      const user = document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      const code = document.getElementById('inp-claim-code').value.trim();
      if (!key && code) {
        if (!email || email.indexOf('@') < 1) return alert('Enter your Checkout Email.');
        try {
          const res = await fetch('/v1/license/claim/confirm', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-SilphScope-Client-Key': CLIENT_KEY,
              'X-Trainer-Screen-Name': user || 'trainer'
            },
            body: JSON.stringify({
              email,
              code,
              screenName: user.toLowerCase() !== 'featured' ? user : ''
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            alert(data.error || 'Claim verification failed.');
            return;
          }
          if (data.screenName) {
            document.getElementById('inp-user').value = data.screenName;
            localStorage.setItem('sspvp_vault_user', data.screenName);
            localStorage.setItem('gbl_web_screen_name_v700', data.screenName);
            writeSharedCookies(data.screenName);
          }
          localStorage.setItem('sspvp_vault_email', email);
          document.getElementById('inp-claim-code').value = '';
          document.getElementById('owner-login-panel').style.display = 'none';
          await loadVault();
          return;
        } catch (e) {
          alert('Claim error: ' + e.message);
          return;
        }
      }
      if (!user) return alert('Enter your Trainer ID first.');
      if (!key && !email) return alert('Enter your Unlock Key (or Checkout Email).');
      await performOwnerLogin({ screenName: user, unlockKey: key, claimEmail: email });
    }

    async function loginWithPassword() {
      const user = document.getElementById('inp-user').value.trim();
      const password = document.getElementById('inp-password').value.trim();
      if (!user) return alert('Enter your Trainer ID first.');
      if (!password) return alert('Enter your Password.');
      await performOwnerLogin({ screenName: user, password });
    }

    async function performOwnerLogin(payload) {
      try {
        const res = await fetch('/v1/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': payload.screenName || 'trainer'
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          alert(data.error || 'Authentication failed.');
          return;
        }
        if (data.screenName) {
          document.getElementById('inp-user').value = data.screenName;
          localStorage.setItem('sspvp_vault_user', data.screenName);
          localStorage.setItem('gbl_web_screen_name_v700', data.screenName);
          writeSharedCookies(data.screenName);
        }
        document.getElementById('inp-key').value = '';
        if (payload.claimEmail) localStorage.setItem('sspvp_vault_email', payload.claimEmail);
        document.getElementById('owner-login-panel').style.display = 'none';
        await loadVault();
      } catch (e) {
        alert('Login error: ' + e.message);
      }
    }

    function openPasswordSetup() {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      document.getElementById('pw-target-user').textContent = user;
      document.getElementById('inp-new-password').value = '';
      document.getElementById('password-setup-box').style.display = 'flex';
    }

    async function saveNewPassword() {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const newPassword = document.getElementById('inp-new-password').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      if (!newPassword || newPassword.length < 8) {
        return alert('Password must be at least 8 characters.');
      }
      try {
        const res = await fetch('/v1/auth/set-password', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {})
          },
          body: JSON.stringify({ screenName: user, newPassword, unlockKey: key })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to save password.');
        }
        document.getElementById('password-setup-box').style.display = 'none';
        alert('✅ Password saved for @' + user + '! You can now log in anytime with Username + Password.');
        loadVault();
      } catch (e) {
        alert('Error: ' + e.message);
      }
    }

    async function updateVaultVisibility(newVis) {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      try {
        const res = await fetch('/v1/replays/settings', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {})
          },
          body: JSON.stringify({ publicVisibility: newVis, unlockKey: key })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to update visibility.');
        }
        loadVault();
      } catch (e) {
        alert('Error: ' + e.message);
      }
    }

    function isVaultOwnerProOrVip(data) {
      if (!data || !data.isOwner) return false;
      const t = String(data.tier || (data.limits && data.limits.tier) || '').trim().toLowerCase();
      return t === 'pro' || t === 'vip';
    }
    function getVaultReplayCursorEnabled() {
      try { return localStorage.getItem('gbl_energy_cursor_replay') === 'true'; } catch (_) { return false; }
    }
    function refreshVaultReplayCursorBtn() {
      const btn = document.getElementById('btn-vault-replay-cursor');
      if (!btn) return;
      const on = getVaultReplayCursorEnabled();
      btn.textContent = on ? '⏱️ Replay Cursor: ON' : '⏱️ Replay Cursor: OFF';
      btn.style.borderColor = on ? 'var(--accent)' : 'var(--border)';
      btn.style.color = on ? 'var(--accent)' : 'var(--text)';
      btn.style.background = on ? 'rgba(var(--accent-rgb),0.16)' : 'var(--card-alt)';
    }
    function toggleVaultReplayCursor() {
      if (!isVaultOwnerProOrVip(currentVaultData)) return;
      const next = !getVaultReplayCursorEnabled();
      try { localStorage.setItem('gbl_energy_cursor_replay', next ? 'true' : 'false'); } catch (_) {}
      refreshVaultReplayCursorBtn();
    }

    function renderVaultHeaderAndGrid(data) {
      currentVaultData = data;
      const isOwner = Boolean(data.isOwner);
      if (isOwner && data.userThemeId) {
        applyVaultTheme(data.userThemeId, data.showThemeWatermark !== false, true);
      }
      document.getElementById('btn-logout').style.display = isOwner ? 'inline-flex' : 'none';
      document.getElementById('btn-toggle-login').textContent = isOwner ? '⚙️ Account / Login' : '🔐 Owner Login';

      const sb = document.getElementById('stats-bar');
      sb.style.display = 'flex';
      const lim = data.limits || {};
      const usg = data.usage || {};
      const vis = (data.settings && data.settings.publicVisibility) || data.visibility || 'public_only';

      if (isOwner) {
        const cursorBtn = isVaultOwnerProOrVip(data)
          ? '<button type="button" id="btn-vault-replay-cursor" onclick="toggleVaultReplayCursor()" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll in Vault Replays" style="padding:4px 9px;font-size:11.5px">⏱️ Replay Cursor: OFF</button>'
          : '';
        const pwBtn = '<button onclick="openPasswordSetup()" style="padding:4px 9px;font-size:11.5px">' + (data.hasPassword ? '🔒 Change Password' : '🔒 Set Password') + '</button>';

        sb.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
            '<div><strong>👤 @' + esc(data.screenName) + ' (Owner)</strong> • <span style="color:var(--accent);font-weight:800">' + esc(lim.label || (data.tier || 'FREE').toUpperCase()) + '</span></div>' +
            '<div style="color:var(--text)">☁️ Storage: <strong style="color:var(--accent)">' + esc(usg.usedMb || 0) + ' MB</strong> / ' + esc(lim.maxStorageMb || 0) + ' MB • Rolling: <strong style="color:var(--accent)">' + esc(usg.rollingCount || 0) + '/' + esc(lim.maxRollingBattles || 0) + '</strong> • ⭐ Starred: <strong style="color:var(--amber)">' + esc(usg.pinnedCount || 0) + '/' + esc(lim.maxPinnedBattles || 0) + '</strong> • 🌐 Public: <strong style="color:var(--cyan)">' + esc(usg.publicCount || 0) + '</strong></div>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding-top:10px;border-top:1px solid var(--border)">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span style="font-size:12px;color:var(--muted);font-weight:700">🌐 Public Vault Visibility:</span>' +
              '<select onchange="updateVaultVisibility(this.value)" style="min-width:265px;padding:6px 10px;font-size:12px">' +
                '<option value="public_only"' + (vis === 'public_only' ? ' selected' : '') + '>🔒 Private (Only shows ones manually made public)</option>' +
                '<option value="starred_only"' + (vis === 'starred_only' ? ' selected' : '') + '>⭐ Starred only</option>' +
                '<option value="starred_and_public"' + (vis === 'starred_and_public' || vis === 'starred_and_private' ? ' selected' : '') + '>⭐+🌐 Starred + Private (Starred or manually made public)</option>' +
                '<option value="all"' + (vis === 'all' ? ' selected' : '') + '>🌐 All videos shared (Overrides per-video private)</option>' +
                '<option value="none"' + (vis === 'none' || vis === 'private' ? ' selected' : '') + '>🚫 No videos shared without login</option>' +
              '</select>' +
              '<span style="font-size:11px;color:var(--text-dim)">(All videos default to 🔒 Private unless toggled 🌐 Public or overridden)</span>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' + cursorBtn + pwBtn + '</div>' +
          '</div>';
        refreshVaultReplayCursorBtn();
      } else {
        const visLabel =
          vis === 'all'
            ? '🌐 Public Vault (All Videos Shared)'
            : vis === 'starred_only'
            ? '⭐ Public Vault (Starred Only)'
            : vis === 'starred_and_public'
            ? '⭐+🌐 Public Vault (Starred + Public Videos)'
            : '🔒 Public Vault (Manually Shared Public Videos Only)';
        const hiddenNote = (vis !== 'all' && data.hiddenRollingCount > 0)
          ? ' • <span style="color:var(--text-dim)">' + esc(data.hiddenRollingCount) + ' private battle(s) hidden (Owner-only)</span>'
          : '';
        sb.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
            '<div><strong>👤 @' + esc(data.screenName) + '</strong> • <span style="color:var(--amber);font-weight:800">' + visLabel + '</span>' + hiddenNote + '</div>' +
            '<button onclick="toggleLoginPanel()" style="padding:6px 12px;font-size:12px;border-color:var(--accent);color:var(--accent)">🔐 Are you @' + esc(data.screenName) + '? Log In to Manage & Star</button>' +
          '</div>';
      }

      renderReplayGrid();
      if (clipBattleIdParam && !clipAutoOpened && Array.isArray(currentVaultData && currentVaultData.items)) {
        const hit = currentVaultData.items.find((it) => it && it.battleId === clipBattleIdParam && it.shareId);
        if (hit) {
          clipAutoOpened = true;
          openFullScreenReplay(hit.shareId, 0, true);
        }
      }
    }

    async function loadVault() {
      const user = document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      if (!user) {
        document.getElementById('replays-grid').innerHTML =
          '<div style="color:var(--muted);padding:28px 20px;grid-column:1/-1;text-align:center;background:rgba(var(--card-rgb),0.88);backdrop-filter:blur(10px);border:1px solid var(--border);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.35)">' +
            '<div style="font-size:16px;font-weight:800;color:var(--text);margin-bottom:8px">🔍 Enter a Trainer ID above to view their Public DVR Replay Vault</div>' +
            '<div style="font-size:13px;color:var(--muted)">Starred replays are viewable by anyone by default, or click <strong style="color:var(--accent)">🔐 Owner Login</strong> to sign in with your Unlock Key or Password.</div>' +
          '</div>';
        return;
      }
      if (email) localStorage.setItem('sspvp_vault_email', email);

      const grid = document.getElementById('replays-grid');
      const cacheKey = 'sspvp_dvr_vault_cache_v2_' + user.toLowerCase();
      let cachedVault = null;
      try {
        const rawCache = localStorage.getItem(cacheKey);
        if (rawCache) {
          cachedVault = JSON.parse(rawCache);
          if (cachedVault && Array.isArray(cachedVault.items)) {
            renderVaultHeaderAndGrid(cachedVault);
          }
        }
      } catch (_) {}

      if (!cachedVault || !Array.isArray(cachedVault.items)) {
        grid.innerHTML = '<div style="color:var(--muted);padding:20px;font-weight:700">Loading Cloud Replay Vault for @' + esc(user) + '...</div>';
      }

      try {
        const wantOwnerNow = Boolean(readSharedCookie('sspvp_vault_auth') === '1' || readSharedCookie('sspvp_vault_session') || key);
        const canUseDelta =
          cachedVault &&
          Array.isArray(cachedVault.items) &&
          Number(cachedVault.updatedAtMs) > 0 &&
          Boolean(cachedVault.isOwner) === wantOwnerNow;
        const qs = canUseDelta
          ? '?user=' + encodeURIComponent(user) + '&since=' + encodeURIComponent(String(cachedVault.updatedAtMs)) + '&delta=1'
          : '?user=' + encodeURIComponent(user);

        const res = await fetch('/v1/replays/list' + qs, {
          credentials: 'include',
          headers: {
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
            ...(email ? { 'X-Claim-Email': email } : {})
          }
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          document.getElementById('stats-bar').style.display = 'none';
          document.getElementById('filter-bar').style.display = 'none';
          document.getElementById('owner-login-panel').style.display = 'flex';
          grid.innerHTML = '<div style="color:var(--rose);padding:20px;grid-column:1/-1;background:rgba(var(--card-rgb),0.88);border:1px solid rgba(244,63,94,0.45);border-radius:12px">' + esc(data.error || 'Failed to load vault') + '</div>';
          return;
        }

        let mergedItems = data.items || [];
        if (data.unchanged && cachedVault && Array.isArray(cachedVault.items)) {
          mergedItems = cachedVault.items;
        } else if (data.delta && cachedVault && Array.isArray(cachedVault.items)) {
          const delShareSet = new Set(Array.isArray(data.deletedShareIds) ? data.deletedShareIds : []);
          const delBattleSet = new Set(Array.isArray(data.deletedBattleIds) ? data.deletedBattleIds : []);
          const activeShareSet = Array.isArray(data.activeShareIds) ? new Set(data.activeShareIds) : null;
          const byShare = new Map();
          for (const prev of cachedVault.items) {
            if (!prev || !prev.shareId) continue;
            if (delShareSet.has(prev.shareId) || (prev.battleId && delBattleSet.has(prev.battleId))) continue;
            if (activeShareSet && !activeShareSet.has(prev.shareId)) continue;
            byShare.set(prev.shareId, prev);
          }
          for (const up of (data.upsertedItems || [])) {
            if (up && up.shareId) byShare.set(up.shareId, up);
          }
          mergedItems = Array.from(byShare.values()).sort(
            (a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime()
          );
        }

        const fullData = Object.assign({}, data, { items: mergedItems, unchanged: false, delta: false });
        delete fullData.sessionToken;

        const isOwner = Boolean(fullData.isOwner);
        if (isOwner && fullData.screenName && fullData.screenName.toLowerCase() !== 'featured') {
          localStorage.setItem('sspvp_vault_user', fullData.screenName);
          localStorage.setItem('gbl_web_screen_name_v700', fullData.screenName);
          writeSharedCookies(fullData.screenName);
        }
        try {
          localStorage.setItem(cacheKey, JSON.stringify(fullData));
        } catch (_) {}

        renderVaultHeaderAndGrid(fullData);
      } catch (e) {
        if (!cachedVault) {
          grid.innerHTML = '<div style="color:#fda4af;padding:20px;background:rgba(14,27,46,0.85);border:1px solid rgba(244,63,94,0.45);border-radius:12px">Error: ' + esc(e.message) + '</div>';
        }
      }
    }

    function setFilter(f) {
      currentFilter = f;
      renderReplayGrid();
      if (clipBattleIdParam && !clipAutoOpened && Array.isArray(currentVaultData && currentVaultData.items)) {
        const hit = currentVaultData.items.find((it) => it && it.battleId === clipBattleIdParam && it.shareId);
        if (hit) {
          clipAutoOpened = true;
          openFullScreenReplay(hit.shareId, 0, true);
        }
      }
    }

    function renderReplayGrid() {
      const grid = document.getElementById('replays-grid');
      const filterBar = document.getElementById('filter-bar');
      if (!currentVaultData) return;

      const isOwner = Boolean(currentVaultData.isOwner);
      const vis = (currentVaultData.settings && currentVaultData.settings.publicVisibility) || currentVaultData.visibility || 'public_only';
      const allItems = currentVaultData.items || [];
      const starredItems = allItems.filter(i => i.isPinned);
      const publicItems = allItems.filter(i => i.isPublic);
      const privateItems = allItems.filter(i => !i.isPublic);

      if (isOwner) {
        filterBar.style.display = 'flex';
        filterBar.innerHTML =
          '<button class="tab-btn ' + (currentFilter === 'all' ? 'active' : '') + '" onclick="setFilter(\'all\')">🎬 All Replays (' + allItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'starred' ? 'active' : '') + '" onclick="setFilter(\'starred\')">⭐ Starred (' + starredItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'public' ? 'active' : '') + '" onclick="setFilter(\'public\')">🌐 Public (' + publicItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'private' ? 'active' : '') + '" onclick="setFilter(\'private\')">🔒 Private (' + privateItems.length + ')</button>';
      } else if (vis === 'all' || vis === 'starred_and_public') {
        filterBar.style.display = 'flex';
        filterBar.innerHTML =
          '<button class="tab-btn ' + (currentFilter === 'all' ? 'active' : '') + '" onclick="setFilter(\'all\')">🎬 All Shared (' + allItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'starred' ? 'active' : '') + '" onclick="setFilter(\'starred\')">⭐ Starred (' + starredItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'public' ? 'active' : '') + '" onclick="setFilter(\'public\')">🌐 Public (' + publicItems.length + ')</button>';
      } else {
        filterBar.style.display = 'none';
      }

      if (allItems.length) {
        const tierCounts = {
          ALL: allItems.length,
          GREAT: allItems.filter(i => resolveCpTier(i.league) === 'GREAT').length,
          ULTRA: allItems.filter(i => resolveCpTier(i.league) === 'ULTRA').length,
          MASTER: allItems.filter(i => resolveCpTier(i.league) === 'MASTER').length
        };
        const tierScoped = cpTierFilter === 'ALL' ? allItems : allItems.filter(i => resolveCpTier(i.league) === cpTierFilter);
        const cupRank = (lg) => {
          const u = String(lg || '').trim().toUpperCase();
          if (u === 'GREAT LEAGUE' || u === 'ULTRA LEAGUE' || u === 'MASTER LEAGUE') return 0;
          if (u.indexOf('MEGA') >= 0) return 1;
          return 2;
        };
        const cupNames = Array.from(new Set(tierScoped.map(i => cleanLg(i.league)).filter(Boolean)))
          .sort((a, b) => cupRank(a) - cupRank(b) || a.localeCompare(b));
        const tierAllLabel = cpTierFilter === 'ALL'
          ? 'All Cups (' + tierScoped.length + ')'
          : cpTierFilter === 'GREAT'
            ? 'All Great Cups (' + tierScoped.length + ')'
            : cpTierFilter === 'ULTRA'
              ? 'All Ultra Cups (' + tierScoped.length + ')'
              : 'All Master Cups (' + tierScoped.length + ')';
        const tierBtn = (k, lbl) => '<button class="tab-btn ' + (cpTierFilter === k ? 'active' : '') + '" onclick="setCpTierFilter(\'' + k + '\')">' + lbl + '</button>';
        const cleanCupFilter = cleanLg(cupFilter);
        const activeCup = cupNames.some(c => c.toUpperCase() === cleanCupFilter.toUpperCase()) ? cleanCupFilter : 'ALL';
        const cupOptions = '<option value="ALL"' + (activeCup === 'ALL' ? ' selected' : '') + '>' + esc(tierAllLabel) + '</option>' +
          cupNames.map(c => {
            const cnt = tierScoped.filter(i => cleanLg(i.league).toUpperCase() === c.toUpperCase()).length;
            return '<option value="' + esc(c) + '"' + (activeCup.toUpperCase() === c.toUpperCase() ? ' selected' : '') + '>' + esc(formatCupLabel(c, cpTierFilter) + ' (' + cnt + ')') + '</option>';
          }).join('');
        const tierHtml =
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between;width:100%;padding-top:6px;border-top:1px solid var(--border)">' +
            '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
              '<span style="font-size:11px;color:var(--text-dim);font-weight:700">🏆 League:</span>' +
              tierBtn('ALL', 'All Leagues (' + tierCounts.ALL + ')') +
              tierBtn('GREAT', 'Great (' + tierCounts.GREAT + ')') +
              tierBtn('ULTRA', 'Ultra (' + tierCounts.ULTRA + ')') +
              tierBtn('MASTER', 'Master (' + tierCounts.MASTER + ')') +
            '</div>' +
            '<div style="display:flex;gap:6px;align-items:center">' +
              '<span style="font-size:11px;color:var(--text-dim);font-weight:700">🏅 Cup:</span>' +
              '<select onchange="setCupFilter(this.value)" style="padding:6px 10px;font-size:12px">' + cupOptions + '</select>' +
            '</div>' +
          '</div>';
        if (filterBar.style.display === 'none') { filterBar.style.display = 'flex'; filterBar.innerHTML = ''; }
        filterBar.innerHTML += tierHtml;
      }

      let items = allItems;
      if (cpTierFilter !== 'ALL') {
        items = items.filter(i => resolveCpTier(i.league) === cpTierFilter);
      }
      if (cupFilter !== 'ALL') {
        items = items.filter(i => cleanLg(i.league).toUpperCase() === cleanLg(cupFilter).toUpperCase());
      }
      if (currentFilter === 'starred') {
        items = items.filter(i => i.isPinned);
      } else if (currentFilter === 'public') {
        items = items.filter(i => i.isPublic);
      } else if (currentFilter === 'private' && isOwner) {
        items = items.filter(i => !i.isPublic);
      }

      if (!items.length) {
        const emptyMsg = !isOwner
          ? 'No public replays published by @' + esc(currentVaultData.screenName) + ' under their current visibility filter. If this is your vault, click 🔐 Owner Login above to view all private battles and toggle 🌐 Public or ⭐ Star!'
          : 'No replays found in this filter view.';
        grid.innerHTML = '<div style="color:var(--muted);padding:24px;grid-column:1/-1;background:rgba(var(--card-rgb),0.88);border:1px solid var(--border);border-radius:12px;text-align:center">' + emptyMsg + '</div>';
        return;
      }

      grid.innerHTML = items.map(item => {
        const isWin = String(item.result || '').toUpperCase().includes('WIN');
        const mb = ((item.totalBytes || item.videoBytes || 0) / (1024 * 1024)).toFixed(1);
        const dateRaw = item.createdAt || item.uploadedAt;
        const dateStr = dateRaw ? new Date(dateRaw).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
        const isPub = Boolean(item.isPublic);
        const isOverriddenPublic = !isPub && vis === 'all';
        const safeBattleIdJs = escJsArg(item.battleId);
        const safeShareIdJs = escJsArg(item.shareId);
        const rawShareStr = String(item.shareUrl || ('/watch/' + encodeURIComponent(item.shareId || '')));
        const defaultShareStr = rawShareStr.indexOf('lg=') >= 0 ? rawShareStr : (rawShareStr + (rawShareStr.indexOf('?') >= 0 ? '&lg=between_lead' : '?lg=between_lead'));
        const safeShareUrl = esc(defaultShareStr);
        const safeShareUrlJs = escJsArg(defaultShareStr);
        const highlightSecNum = Number(item.highlightSec) || 0;
        const starControl = isOwner
          ? '<button onclick="togglePin(\'' + safeBattleIdJs + '\', ' + (!item.isPinned) + ')" style="padding:7px 10px;font-size:12px;border-color:' + (item.isPinned ? 'var(--amber)' : 'var(--border)') + ';color:' + (item.isPinned ? 'var(--amber)' : 'var(--text)') + ';background:' + (item.isPinned ? 'rgba(var(--amber-rgb),0.18)' : 'var(--card-alt)') + ';box-shadow:' + (item.isPinned ? '0 0 10px rgba(var(--amber-rgb),0.2)' : 'none') + '" title="Starred replays are kept for 365 days">' + (item.isPinned ? '⭐ Starred' : '☆ Star') + '</button>'
          : '<button disabled style="padding:7px 10px;font-size:12px;opacity:0.85;cursor:default;border-color:' + (item.isPinned ? 'var(--amber)' : 'var(--border)') + ';color:' + (item.isPinned ? 'var(--amber)' : 'var(--text-dim)') + ';background:' + (item.isPinned ? 'rgba(var(--amber-rgb),0.18)' : 'var(--card-alt)') + '">' + (item.isPinned ? '⭐ Starred' : '☆ Star') + '</button>';
        const pubControl = isOwner
          ? '<button onclick="toggleVideoPublic(\'' + safeBattleIdJs + '\', ' + (!isPub) + ')" style="padding:7px 10px;font-size:12px;border-color:' + (isPub ? 'var(--accent)' : 'var(--border)') + ';color:' + (isPub ? 'var(--accent)' : 'var(--muted)') + ';background:' + (isPub ? 'rgba(var(--accent-rgb),0.14)' : 'var(--card-alt)') + '" title="' + (isOverriddenPublic ? 'Per-video setting is Private (currently overridden because Vault Visibility is set to All Videos Shared)' : 'Toggle whether this video is Public or Private (Default: Private)') + '">' + (isPub ? '🌐 Public' : (isOverriddenPublic ? '🔒 Private (All)' : '🔒 Private')) + '</button>'
          : '<button disabled style="padding:7px 10px;font-size:12px;opacity:0.85;cursor:default;border-color:' + (isPub || isOverriddenPublic ? 'var(--accent)' : 'var(--border)') + ';color:' + (isPub || isOverriddenPublic ? 'var(--accent)' : 'var(--text-dim)') + ';background:' + (isPub || isOverriddenPublic ? 'rgba(var(--accent-rgb),0.14)' : 'var(--card-alt)') + '">' + (isPub ? '🌐 Public' : (isOverriddenPublic ? '🌐 Shared (All)' : '🔒 Private')) + '</button>';
        const isAdminOwner = Boolean(isOwner && currentVaultData.isFounder);
        const featControl = isAdminOwner
          ? '<button onclick="promoteToFeatured(\'' + safeShareIdJs + '\')" style="padding:7px 10px;font-size:12px;border-color:' + (item.featuredShareId ? 'var(--amber)' : 'var(--accent)') + ';color:' + (item.featuredShareId ? 'var(--amber)' : 'var(--accent)') + ';background:' + (item.featuredShareId ? 'rgba(var(--amber-rgb),0.18)' : 'rgba(var(--accent-rgb),0.14)') + '" title="Clone this battle into persistent @Featured Official Showcase storage">' + (item.featuredShareId ? '🌟 Featured (' + esc(item.featuredShareId) + ')' : '🌟 Promote to Featured') + '</button>'
          : '';
        const isVipOwner = Boolean(isOwner && (String((currentVaultData && currentVaultData.tier) || '').toLowerCase() === 'vip' || currentVaultData.isFounder));
        const coachLinkControl = isVipOwner
          ? '<button onclick="mintVaultCoachReviewLink(\'' + safeShareIdJs + '\')" style="padding:7px 10px;font-size:12px;background:rgba(168,85,247,0.14);border-color:rgba(168,85,247,0.55);color:#e9d5ff" title="Mint & copy 14-day External Coach Review Link (?reviewToken=)">🎓 14d Coach Link</button>'
          : '';
        const isItemFlagged = Boolean(item.manuallyFlagged || item.userIssueNote);
        const safeIssueNoteJs = escJsArg(item.userIssueNote || '');
        const safeLeagueJs = escJsArg(cleanLg(item.league || 'GBL'));
        const safeMatchupJs = escJsArg(item.matchupSummary || '');
        const issueBannerHtml = isItemFlagged
          ? '<div style="background:rgba(var(--amber-rgb),0.14);border:1px solid rgba(var(--amber-rgb),0.45);border-radius:8px;padding:6px 9px;font-size:11.5px;color:var(--text);display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
              '<span>🚩 <strong>Reported Issue:</strong> ' + esc(item.userIssueNote || 'Flagged for diagnostic review') + '</span>' +
              '<button onclick="unflagVaultReplay(\'' + safeBattleIdJs + '\', \'' + safeShareIdJs + '\')" style="padding:3px 7px;font-size:11px;background:var(--card-alt);border-color:var(--border);color:var(--text)" title="Retract this issue report">↩️ Unflag</button>' +
            '</div>'
          : '';
        const flagControls =
          '<button class="' + (isItemFlagged ? '' : 'vault-btn-flag') + '" onclick="flagVaultReplay(\'' + safeBattleIdJs + '\', \'' + safeShareIdJs + '\', \'' + safeIssueNoteJs + '\', \'' + safeLeagueJs + '\', \'' + safeMatchupJs + '\')" style="padding:7px 10px;font-size:12px;' + (isItemFlagged ? 'border-color:var(--amber);color:var(--amber);background:rgba(var(--amber-rgb),0.14)' : 'border-color:#b91c1c;color:#fca5a5;background:rgba(185,28,28,0.16)') + '" title="Flag an issue on this replay or edit existing issue note">' + (isItemFlagged ? '🚩 Flagged ✓' : '🚩 Flag Issue') + '</button>' +
          (isItemFlagged
            ? '<button onclick="unflagVaultReplay(\'' + safeBattleIdJs + '\', \'' + safeShareIdJs + '\')" style="padding:7px 10px;font-size:12px;border-color:var(--border);color:var(--text);background:var(--card-alt)" title="Unflag and retract this issue report">↩️ Unflag Issue</button>'
            : '');
        return '<div class="replay-card ' + (item.isPinned ? 'pinned' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
            '<span class="pill ' + (isWin ? 'pill-win' : 'pill-loss') + '">' + esc(item.result || 'BATTLE') + ' • ' + esc(cleanLg(item.league || 'GBL')) + '</span>' +
            '<span style="font-size:11px;color:var(--muted)">' + esc(mb) + ' MB • ' + esc(Number(item.durationSec) || 0) + 's</span>' +
          '</div>' +
          '<div style="font-weight:800;font-size:14px;color:var(--text)">' + esc(item.showcaseTitle || item.matchupSummary || item.battleId) + '</div>' +
          '<div style="font-size:11px;color:var(--text-dim)">' + esc(dateStr) + ' • ID: ' + esc(item.battleId) + (highlightSecNum ? ' • <span style="color:var(--amber)">⚡ Highlight @ ' + highlightSecNum + 's</span>' : '') + '</div>' +
          issueBannerHtml +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;align-items:center">' +
            '<button class="primary" style="padding:7px 11px;font-size:12px;flex:1;justify-content:center" onclick="openFullScreenReplay(\'' + safeShareIdJs + '\', 0)">▶️ Watch + HUD</button>' +
            (highlightSecNum ? '<button style="background:rgba(var(--amber-rgb),0.16);border-color:var(--amber);color:var(--amber);padding:7px 10px;font-size:12px" onclick="openFullScreenReplay(\'' + safeShareIdJs + '\', ' + highlightSecNum + ')" title="Jump directly to the key highlight moment">⚡ Key Moment (' + highlightSecNum + 's)</button>' : '') +
            starControl +
            pubControl +
            featControl +
            coachLinkControl +
            '<button onclick="shareReplayLink(\'' + safeShareUrlJs + '\', \'' + safeMatchupJs + '\')" style="padding:7px 10px;font-size:12px;background:var(--card-alt);border-color:var(--accent);color:var(--accent)" title="Share or copy direct replay link">📤 Share</button>' +
            '<button onclick="copyLink(\'' + safeShareUrlJs + '\')" style="padding:7px 10px;font-size:12px;background:var(--card-alt);border-color:var(--border);color:var(--text)" title="Anyone with this direct link can watch this replay">📋 Copy Link</button>' +
            flagControls +
            (isOwner ? '<button class="vault-btn-danger" onclick="deleteVaultReplay(\'' + safeBattleIdJs + '\', \'' + safeShareIdJs + '\')" style="padding:7px 10px;font-size:12px;background:rgba(190,18,60,0.16);border-color:#f43f5e;color:#fda4af" title="Permanently delete this replay from your Cloud DVR Vault">🗑️ Delete</button>' : '') +
          '</div>' +
        '</div>';
      }).join('');
    }

    async function mintVaultCoachReviewLink(shareId) {
      if (!shareId) return;
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      try {
        const res = await fetch('/v1/replays/review-token', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shareId, screenName: user, unlockKey: key })
        });
        const data = await res.json();
        if (!res.ok || !data.ok || !data.reviewUrl) {
          return alert(data.error || 'Failed to mint 14-day Coach Review Link (VIP / Coach required).');
        }
        try {
          await navigator.clipboard.writeText(data.reviewUrl);
          alert('🎓 Copied 14-day External Coach Review Link:\n' + data.reviewUrl);
        } catch (_) {
          prompt('🎓 Copy 14-day External Coach Review Link:', data.reviewUrl);
        }
      } catch (e) {
        alert('Error minting Coach Review Link: ' + e.message);
      }
    }

    async function promoteToFeatured(shareId) {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const highlightStr = prompt('Optional highlight timestamp in seconds (e.g. 118 for T+118s, or leave blank for 0):', '0');
      if (highlightStr === null) return;
      const badgeLabel = prompt('Showcase badge label:', '🌟 Official Showcase') || '🌟 Official Showcase';
      try {
        const res = await fetch('/v1/replays/feature', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {})
          },
          body: JSON.stringify({
            shareId,
            highlightSec: Number(highlightStr) || 0,
            badgeLabel,
            unlockKey: key
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to promote replay to @Featured.');
        }
        alert('🌟 Cloned to @Featured Official Showcase!\nURL: ' + data.shareUrl);
        loadVault();
      } catch (e) {
        alert('Error: ' + e.message);
      }
    }

    async function togglePin(battleId, nextPinned) {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      const res = await fetch('/v1/replays/pin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_KEY,
          'X-Trainer-Screen-Name': user,
          ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
          ...(email ? { 'X-Claim-Email': email } : {})
        },
        body: JSON.stringify({ battleId, isPinned: nextPinned, unlockKey: key, claimEmail: email })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return alert(data.error || 'Only the vault owner can star/unstar replays.');
      }
      loadVault();
    }

    async function toggleVideoPublic(battleId, nextPublic) {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      const res = await fetch('/v1/replays/pin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_KEY,
          'X-Trainer-Screen-Name': user,
          ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
          ...(email ? { 'X-Claim-Email': email } : {})
        },
        body: JSON.stringify({ battleId, isPublic: nextPublic, unlockKey: key, claimEmail: email })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return alert(data.error || 'Only the vault owner can change video public/private status.');
      }
      loadVault();
    }

    function copyLink(url) {
      const fullUrl = url.startsWith('http') ? url : (window.location.origin + url);
      navigator.clipboard.writeText(fullUrl);
      alert('Copied Direct Share URL (viewable by anyone with the link): ' + fullUrl);
    }

    function shareReplayLink(url, matchupTitle) {
      const fullUrl = url.startsWith('http') ? url : (window.location.origin + url);
      const title = 'SilphScope DVR • ' + (matchupTitle || 'Battle Replay');
      if (navigator.share) {
        navigator.share({ title, text: title, url: fullUrl }).catch(() => {});
        return;
      }
      copyLink(fullUrl);
    }

    async function deleteVaultReplay(battleId, shareId) {
      if (!confirm('🗑️ Permanently delete this replay from your Cloud DVR Vault? This cannot be undone.')) return;
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      try {
        const res = await fetch('/v1/replays/delete?battleId=' + encodeURIComponent(battleId || '') + '&shareId=' + encodeURIComponent(shareId || ''), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
            ...(email ? { 'X-Claim-Email': email } : {})
          },
          body: JSON.stringify({
            battleId,
            shareId,
            unlockKey: key,
            claimEmail: email
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to delete replay.');
        }
        loadVault();
      } catch (e) {
        alert('Error deleting replay: ' + e.message);
      }
    }

    async function flagVaultReplay(battleId, shareId, existingNote, league, matchupSummary) {
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      const note = prompt(
        '🚩 Flag / Update Issue Report for Battle ' + battleId + ':\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):',
        existingNote || ''
      );
      if (note === null) return;
      const cleanNote = note.trim();
      if (!cleanNote) {
        if (existingNote && confirm('You left the description blank. Would you like to unflag & retract this issue report instead?')) {
          return unflagVaultReplay(battleId, shareId);
        }
        return alert('Please enter a brief description of the issue to flag this replay.');
      }
      try {
        let devId = '';
        try { devId = localStorage.getItem('silphscope_device_id') || 'web_vault_client'; } catch (_) {}
        const res = await fetch('/v1/dvr/flag', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
            ...(email ? { 'X-Claim-Email': email } : {}),
            'X-Device-Hash': devId
          },
          body: JSON.stringify({
            battleId,
            shareId,
            screenName: user,
            userIssueNote: cleanNote,
            league: league || 'GBL',
            matchupSummary: matchupSummary || '',
            unlockKey: key,
            claimEmail: email,
            deviceHash: devId
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to flag replay issue.');
        }
        loadVault();
      } catch (e) {
        alert('Error flagging issue: ' + e.message);
      }
    }

    async function unflagVaultReplay(battleId, shareId) {
      if (!confirm('Unflag and retract this issue report for Battle ' + battleId + '?')) return;
      const user = (currentVaultData && currentVaultData.screenName) || document.getElementById('inp-user').value.trim();
      const key = document.getElementById('inp-key').value.trim();
      const email = document.getElementById('inp-email').value.trim();
      try {
        let devId = '';
        try { devId = localStorage.getItem('silphscope_device_id') || 'web_vault_client'; } catch (_) {}
        const res = await fetch('/v1/dvr/unflag', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-SilphScope-Client-Key': CLIENT_KEY,
            'X-Trainer-Screen-Name': user,
            ...(key ? { 'X-SilphScope-Unlock-Key': key } : {}),
            ...(email ? { 'X-Claim-Email': email } : {}),
            'X-Device-Hash': devId
          },
          body: JSON.stringify({
            battleId,
            shareId,
            screenName: user,
            unlockKey: key,
            claimEmail: email,
            deviceHash: devId
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return alert(data.error || 'Failed to unflag replay issue.');
        }
        loadVault();
      } catch (e) {
        alert('Error unflagging issue: ' + e.message);
      }
    }

    function openFullScreenReplay(shareId, startSec, openClipStudio) {
      if (!shareId) return;
      if (readSharedCookie('sspvp_vault_auth') === '1' || readSharedCookie('sspvp_vault_session')) {
        writeSharedCookies((currentVaultData && currentVaultData.screenName) || loggedInUser || savedUser);
      }
      let modal = document.getElementById('vault-fs-replay-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'vault-fs-replay-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#02060d;display:flex;flex-direction:column;overflow:hidden;';
        modal.innerHTML =
          '<button type="button" onclick="closeFullScreenReplay()" title="Close Replay" aria-label="Close Replay" style="position:fixed;top:max(10px,env(safe-area-inset-top,10px));right:12px;z-index:10001;width:36px;height:36px;border-radius:12px;background:rgba(var(--card-rgb),0.92);border:1.5px solid var(--accent);color:var(--text);font-size:15px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,0.85),0 0 14px rgba(var(--accent-rgb),0.35)">✕</button>' +
          '<iframe id="vault-fs-replay-iframe" style="width:100%;height:100%;flex:1;border:none;display:block;background:#000" allow="fullscreen"></iframe>';
        document.body.appendChild(modal);
      }
      const iframe = document.getElementById('vault-fs-replay-iframe');
      const ecQ = (isVaultOwnerProOrVip(currentVaultData) && getVaultReplayCursorEnabled()) ? '&ec=1' : '';
      const clipQ = openClipStudio ? '&clip=1' : '';
      iframe.src = '/watch/' + encodeURIComponent(shareId) + '?embed=1&theme=' + encodeURIComponent(activeVaultThemeId) + '&wm=' + (activeVaultWatermark ? '1' : '0') + (startSec > 0 ? '&t=' + Number(startSec) : '') + ecQ + clipQ;
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }
    function closeFullScreenReplay() {
      const modal = document.getElementById('vault-fs-replay-modal');
      const iframe = document.getElementById('vault-fs-replay-iframe');
      if (iframe) iframe.src = 'about:blank';
      if (modal) modal.style.display = 'none';
      document.body.style.overflow = '';
      refreshVaultReplayCursorBtn();
    }
    window.addEventListener('message', (ev) => {
      if (ev && ev.data && ev.data.type === 'SSPVP_CLOSE_REPLAY') closeFullScreenReplay();
    });
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') closeFullScreenReplay();
    });

    if (savedUser) {
      document.getElementById('inp-user').value = savedUser;
      loadVault();
    } else {
      document.getElementById('inp-user').value = 'Featured';
      loadVault();
    }
if (typeof window !== 'undefined') {
  Object.assign(window, {
    closeFullScreenReplay, copyLink, copyVaultShareUrl, deleteVaultReplay,
    flagVaultReplay, loadVault, loginWithPassword, loginWithToken, logoutVault,
    mintVaultCoachReviewLink, openFullScreenReplay, openPasswordSetup,
    promoteToFeatured, requestVaultClaimCode,
    saveNewPassword, setAuthTab, setCpTierFilter, setCupFilter, setFilter,
    shareReplayLink, toggleLoginPanel, togglePin, toggleVaultReplayCursor,
    toggleVideoPublic, unflagVaultReplay, updateVaultVisibility,
  });
}
