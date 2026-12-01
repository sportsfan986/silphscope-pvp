export type WebMembershipTier = 'free' | 'comp' | 'supporter' | 'pro' | 'vip';

export function normalizeWebMembershipTier(rawTier: unknown): WebMembershipTier {
  const s = String(rawTier ?? 'free').trim().toLowerCase();
  if (s === 'base' || s === 'supporter' || s === 'alumni') return 'supporter';
  if (s === 'vip') return 'vip';
  if (s === 'pro') return 'pro';
  if (s === 'comp') return 'comp';
  return 'free';
}

export function resolveEffectiveMembershipTier(
  rawTier: unknown,
  active?: boolean,
  everPaid?: boolean
): WebMembershipTier {
  const norm = normalizeWebMembershipTier(rawTier);
  if (active === false) {
    if (norm === 'comp') return 'free';
    return everPaid ? 'supporter' : 'free';
  }
  return norm;
}

export function readSharedVaultCookie(name: string): string {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
    return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
  } catch {
    return '';
  }
}

export function writeSharedVaultAuthCookies(screenName: string, _sessionToken?: string): void {
  try {
    const clean = String(screenName || '').trim();
    const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
    const sec = window.location.protocol === 'https:' ? '; Secure' : '';
    if (clean) {
      document.cookie = `sspvp_vault_user=${encodeURIComponent(clean)}; path=/; max-age=2592000; SameSite=Lax${dom}${sec}`;
    }
    document.cookie = `sspvp_vault_auth=1; path=/; max-age=2592000; SameSite=Lax${dom}${sec}`;
  } catch {}
}

export function clearSharedVaultAuthCookies(extraNames: string[] = []): void {
  try {
    const dom = window.location.hostname.endsWith('silphscopepvp.com') ? '; domain=.silphscopepvp.com' : '';
    const sec = window.location.protocol === 'https:' ? '; Secure' : '';
    const names = Array.from(
      new Set(['sspvp_vault_user', 'sspvp_vault_auth', 'sspvp_vault_session', ...extraNames])
    );
    names.forEach((ck) => {
      document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${dom}${sec}`;
      document.cookie = `${ck}=; path=/; max-age=0; SameSite=Lax${sec}`;
    });
  } catch {}
}

export function applyServerMembershipStateWeb(params: {
  tier?: unknown;
  active?: boolean;
  everPaid?: boolean;
  screenName?: string;
  setWebMembershipTier?: (t: WebMembershipTier) => void;
  setWebScreenName?: (sn: string) => void;
}): WebMembershipTier {
  const effectiveTier = resolveEffectiveMembershipTier(
    params.tier,
    params.active,
    params.everPaid
  );
  params.setWebMembershipTier?.(effectiveTier);
  try {
    localStorage.setItem('gbl_web_membership_tier_v700', effectiveTier);
    if (params.screenName) {
      const cleanName = String(params.screenName).trim();
      if (cleanName) {
        params.setWebScreenName?.(cleanName);
        localStorage.setItem('gbl_web_screen_name_v700', cleanName);
        localStorage.setItem('sspvp_vault_user', cleanName);
      }
    }
  } catch {}
  return effectiveTier;
}

export function clearWebVaultSessionStorage(): void {
  try {
    localStorage.removeItem('sspvp_vault_session');
    localStorage.removeItem('sspvp_vault_key');
    localStorage.removeItem('gbl_web_unlock_key_v700');
    localStorage.removeItem('gbl_web_membership_tier_v700');
    localStorage.removeItem('gbl_d1_sync_cursor_ms_v1');
    localStorage.removeItem('gbl_d1_sync_cursor_user_v1');
    localStorage.removeItem('gbl_sync_github_token');
    localStorage.removeItem('gbl_sync_github_gist_id');
  } catch {}
  clearSharedVaultAuthCookies([
    'sspvp_theme',
    'sspvp_watermark',
    'sspvp_hud_dmg',
    'sspvp_shield_dmg',
    'sspvp_dyn_ko'
  ]);
}
