import type { WebBattleLogEntry } from '../components/AppThemeAndModels';
import { compactTimelineEventsForStorage, resolveLogEntryCoachAudit } from './battleQuality';
import {
  type BuiltPokemonEntry,
  type TeamPreset,
  normalizeLeagueName
} from './pokemonDb';
import {
  CURRENT_USER_ELO_STORAGE_KEY,
  getExternalMetaUpdatedAtWeb,
  getResolvedPersonalMetaCapPctWeb,
  getStoredGoBattleLogSnapshotsWeb,
  type GoBattleLogMetaSnapshotWeb
} from './teamAndMetaEngine';
import {
  type DeletedTeamMetaRecord,
  type TeamOrderWirePayload,
  type TeamSyncDeltaConflict,
  clearTeamBaselinesWeb,
  clearTeamOrderStateWeb,
  computeCanonicalTeamContentSig,
  computeTeamOrderDigest,
  computeVaultTeamsDigest,
  isUntouchedFactoryPreset,
  loadDeletedTeamMetaWeb,
  loadTeamBaselinesWeb,
  loadTeamOrderStateWeb,
  reconcileAllTeamsThreeWay,
  saveDeletedTeamMetaWeb,
  saveTeamBaselinesWeb,
  saveTeamOrderStateWeb
} from './teamSyncReconciler';

export const CLIENT_INGEST_KEY_PUBLIC = 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c';

export function resolveBattleLogCombatMode(
  entry: Pick<WebBattleLogEntry, 'combatMode' | 'league' | 'presetId'>,
  show6PresetIds?: Set<string>
): 'gbl' | 'show6' {
  if (entry.combatMode === 'show6') return 'show6';
  const lgUpper = String(entry.league || '').trim().toUpperCase();
  if (
    lgUpper.includes('SHOW 6') ||
    lgUpper.includes('BATTLE FRONTIER') ||
    lgUpper.startsWith('BF (') ||
    lgUpper.startsWith('BF-')
  ) {
    return 'show6';
  }
  const pid = String(entry.presetId || '').trim();
  if (pid && (pid.startsWith('show6-') || show6PresetIds?.has(pid))) {
    return 'show6';
  }
  return 'gbl';
}

function compactBattleLogEntry(
  entry: WebBattleLogEntry,
  allTeams: TeamPreset[]
): WebBattleLogEntry {
  const normLeague = entry.league ? normalizeLeagueName(entry.league) : 'GREAT LEAGUE';
  const hasTimeline = Array.isArray(entry.timelineEvents) && entry.timelineEvents.length > 0;
  const computedCoach =
    entry.coachAudit ||
    (hasTimeline ? resolveLogEntryCoachAudit(entry, allTeams, entry.timelineEvents) : null);
  const compactedTimeline = hasTimeline ? compactTimelineEventsForStorage(entry.timelineEvents) : [];
  const base = hasTimeline ? { ...entry, timelineEvents: compactedTimeline } : { ...entry };
  if (normLeague !== base.league) base.league = normLeague;
  if (computedCoach && !base.coachAudit) {
    base.coachAudit = computedCoach;
  }
  return base;
}

export interface UnifiedD1VaultSyncParams {
  screenName: string;
  sessionToken: string;
  unlockKey: string;
  vaultPassword?: string;
  deviceId: string;
  gblBattleLogs: WebBattleLogEntry[];
  show6BattleLogs: WebBattleLogEntry[];
  deletedLogIds: string[];
  gblPresets: TeamPreset[];
  show6Presets3: TeamPreset[];
  deletedTeamIds: string[];
  builtPokemonRoster: BuiltPokemonEntry[];
  deletedBuiltPokemonIds: string[];
  appThemeId: string;
  showThemeWatermark: boolean;
  hudDamageDisplayMode?: string;
  shieldCardDamageMode?: string;
  enableDynamicKoHighlight?: boolean;
  leakGraphPlacement?: string;
  leakGraphLeadOnly?: boolean;
  freeDailySpotlightMapRaw?: string;
  energyCursorLive?: boolean;
  energyCursorReplay?: boolean;
  coachSearchDepthPref?: number;
  currentUserElo: number | null;
  personalMetaWeightCapPct?: number;
  gblRankRampStateRaw?: string;
  localSettingsUpdatedAtMs: number;
  forceFullPull?: boolean;
}

export interface UnifiedD1VaultSyncResult {
  ok: boolean;
  requiresPassword?: boolean;
  error?: string;
  screenName: string;
  sessionToken: string;
  hasPassword: boolean;
  tier?: string;
  gblBattleLogs: WebBattleLogEntry[];
  show6BattleLogs: WebBattleLogEntry[];
  deletedLogIds: string[];
  gblPresets: TeamPreset[];
  show6Presets3: TeamPreset[];
  deletedTeamIds: string[];
  builtPokemonRoster: BuiltPokemonEntry[];
  deletedBuiltPokemonIds: string[];
  conflicts: TeamSyncDeltaConflict[];
  pulledSettings: Record<string, string> | null;
  pulledSettingsUpdatedAt: number;
  pulledExternalMetaSnapshots?: Record<string, GoBattleLogMetaSnapshotWeb> | null;
  pulledExternalMetaUpdatedAt?: number;
  shouldPushSettings: boolean;
  lastPushedSettingsAtMs: number;
  pulledLogsCount: number;
  pushedLogsCount: number;
  pulledTeamsCount: number;
  pulledBuiltCount: number;
  statusMessage: string;
}

export async function executeUnifiedD1VaultSync(
  params: UnifiedD1VaultSyncParams
): Promise<UnifiedD1VaultSyncResult> {
  const cleanName = params.screenName.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const emptyFail = (msg: string, extra?: Partial<UnifiedD1VaultSyncResult>): UnifiedD1VaultSyncResult => ({
    ok: false,
    error: msg,
    screenName: cleanName,
    sessionToken: params.sessionToken,
    hasPassword: false,
    gblBattleLogs: params.gblBattleLogs,
    show6BattleLogs: params.show6BattleLogs,
    deletedLogIds: params.deletedLogIds,
    gblPresets: params.gblPresets,
    show6Presets3: params.show6Presets3,
    deletedTeamIds: params.deletedTeamIds,
    builtPokemonRoster: params.builtPokemonRoster,
    deletedBuiltPokemonIds: params.deletedBuiltPokemonIds,
    conflicts: [],
    pulledSettings: null,
    pulledSettingsUpdatedAt: 0,
    shouldPushSettings: false,
    lastPushedSettingsAtMs: 0,
    pulledLogsCount: 0,
    pushedLogsCount: 0,
    pulledTeamsCount: 0,
    pulledBuiltCount: 0,
    statusMessage: msg,
    ...extra
  });

  if (cleanName.length < 3) {
    return emptyFail('⚠️ Enter your Trainer ID (3–24 chars) first.');
  }

  let activeSession = (params.sessionToken || '').trim();
  const cleanUnlockKey = (params.unlockKey || '').trim().toUpperCase();
  const pwCandidate = (params.vaultPassword || '').trim();
  const deviceHash = params.deviceId || `web-${cleanName}`;

  if (!activeSession && pwCandidate) {
    try {
      const loginResp = await fetch('https://api.silphscopepvp.com/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
          'X-Trainer-Screen-Name': cleanName
        },
        body: JSON.stringify({
          screenName: cleanName,
          password: pwCandidate,
          deviceHash
        })
      });
      const loginJson = await loginResp.json().catch(() => ({}));
      if (loginResp.ok && loginJson?.ok && loginJson.sessionToken) {
        activeSession = String(loginJson.sessionToken);
        try {
          localStorage.setItem('sspvp_vault_user', loginJson.screenName || cleanName);
          localStorage.setItem('gbl_web_screen_name_v700', loginJson.screenName || cleanName);
          localStorage.setItem('gbl_d1_vault_has_pw_v1', '1');
        } catch {}
      }
    } catch {}
  }

  // Merge both battle log buckets from React state + localStorage fallback
  const mergedTombstones = new Set<string>(params.deletedLogIds);
  try {
    const rawDelLogs = JSON.parse(localStorage.getItem('gbl_deleted_log_ids_v1') || '[]');
    if (Array.isArray(rawDelLogs)) {
      rawDelLogs.forEach((id) => {
        if (typeof id === 'string' && id) mergedTombstones.add(id);
      });
    }
  } catch {}

  const logMergeMap = new Map<string, WebBattleLogEntry>();
  const addLogToMap = (arr: WebBattleLogEntry[], forcedMode?: 'gbl' | 'show6') => {
    for (const entry of arr) {
      if (!entry?.id || mergedTombstones.has(entry.id)) continue;
      const tagged: WebBattleLogEntry = forcedMode ? { ...entry, combatMode: entry.combatMode || forcedMode } : entry;
      const prev = logMergeMap.get(entry.id);
      if (
        !prev ||
        Math.max(Number(tagged.updatedAt) || 0, Number(tagged.timestampMs) || 0) >=
          Math.max(Number(prev.updatedAt) || 0, Number(prev.timestampMs) || 0)
      ) {
        logMergeMap.set(entry.id, tagged);
      }
    }
  };
  try {
    const rawGbl = JSON.parse(localStorage.getItem('gbl_battle_logs_v1') || '[]');
    if (Array.isArray(rawGbl)) addLogToMap(rawGbl, 'gbl');
    const rawS6 = JSON.parse(localStorage.getItem('gbl_show6_battle_logs_v1') || '[]');
    if (Array.isArray(rawS6)) addLogToMap(rawS6, 'show6');
  } catch {}
  addLogToMap(params.gblBattleLogs, 'gbl');
  addLogToMap(params.show6BattleLogs, 'show6');

  let mergedAllLogs = Array.from(logMergeMap.values());
  let mergedGblPresets: TeamPreset[] = params.gblPresets.map((p) => ({ ...p, combatMode: 'gbl' as const }));
  let mergedShow6Presets: TeamPreset[] = params.show6Presets3.map((p) => ({ ...p, combatMode: 'show6' as const }));

  // One-time read-only legacy GitHub Gist import if present
  const legacyGhTok = (localStorage.getItem('gbl_sync_github_token') || '').trim();
  const legacyGistId = (localStorage.getItem('gbl_sync_github_gist_id') || '').trim();
  const alreadyMigrated = localStorage.getItem('gbl_d1_vault_migrated_v1') === '1';
  if (!alreadyMigrated && legacyGhTok && legacyGistId) {
    try {
      const getRes = await fetch(`https://api.github.com/gists/${legacyGistId}`, {
        headers: {
          Authorization: `Bearer ${legacyGhTok}`,
          Accept: 'application/vnd.github+json'
        }
      });
      if (getRes.ok) {
        const gistJson = await getRes.json();
        const content = gistJson?.files?.['gbl_delta_sync_v2.json']?.content;
        if (content) {
          const remote = JSON.parse(content);
          if (Array.isArray(remote.deletedLogIds)) {
            remote.deletedLogIds.forEach((id: string) => mergedTombstones.add(id));
          }
          if (Array.isArray(remote.battleLogs)) {
            addLogToMap(remote.battleLogs);
            mergedAllLogs = Array.from(logMergeMap.values()).filter((l) => !mergedTombstones.has(l.id));
          }
          if (Array.isArray(remote.teamPresets)) {
            const gMap = new Map<string, TeamPreset>();
            const s6Map = new Map<string, TeamPreset>();
            mergedGblPresets.forEach((p) => gMap.set(p.id, p));
            mergedShow6Presets.forEach((p) => s6Map.set(p.id, p));
            remote.teamPresets.forEach((rp: TeamPreset) => {
              if (!rp?.id) return;
              if (rp.combatMode === 'show6' || String(rp.id).startsWith('show6-preset3-')) {
                s6Map.set(rp.id, { ...rp, combatMode: 'show6' });
              } else {
                gMap.set(rp.id, { ...rp, combatMode: 'gbl' });
              }
            });
            mergedGblPresets = Array.from(gMap.values());
            mergedShow6Presets = Array.from(s6Map.values());
          }
        }
      }
    } catch {}
  }

  // Merge Built Pokemon Roster + tombstones
  const mergedBuiltDelSet = new Set<string>(params.deletedBuiltPokemonIds);
  try {
    const rawDelBuilt = JSON.parse(localStorage.getItem('gbl_deleted_built_pokemon_ids_v1') || '[]');
    if (Array.isArray(rawDelBuilt)) {
      rawDelBuilt.forEach((id) => {
        if (typeof id === 'string' && id) mergedBuiltDelSet.add(id);
      });
    }
  } catch {}
  const mergedBuiltMap = new Map<string, BuiltPokemonEntry>();
  try {
    const rawStoredBuilt = JSON.parse(localStorage.getItem('gbl_built_pokemon_roster_v1') || '[]');
    if (Array.isArray(rawStoredBuilt)) {
      rawStoredBuilt.forEach((b: BuiltPokemonEntry) => {
        if (b?.id && !mergedBuiltDelSet.has(b.id)) mergedBuiltMap.set(b.id, b);
      });
    }
  } catch {}
  params.builtPokemonRoster.forEach((b) => {
    if (!b?.id || mergedBuiltDelSet.has(b.id)) return;
    const prev = mergedBuiltMap.get(b.id);
    if (!prev || (Number(b.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) {
      mergedBuiltMap.set(b.id, b);
    }
  });
  const mergedBuiltList = Array.from(mergedBuiltMap.values());

  const savedUserForCursor = (localStorage.getItem('gbl_d1_sync_cursor_user_v1') || '').trim();
  const isSameCursorUser = savedUserForCursor.toLowerCase() === cleanName.toLowerCase();
  if (!isSameCursorUser) {
    clearTeamBaselinesWeb();
    clearTeamOrderStateWeb();
  }
  const rawCursorMs = isSameCursorUser
    ? Number(localStorage.getItem('gbl_d1_sync_cursor_ms_v1') || '0') || 0
    : 0;

  // Self-healing cursor reset: if local logs or built roster are empty while cursor > 0, reset pull cursor to 0
  const needsRecoveryPull =
    Boolean(params.forceFullPull) ||
    !alreadyMigrated ||
    (rawCursorMs > 0 && (mergedAllLogs.length === 0 || mergedBuiltList.length === 0));
  const sinceServerMs = needsRecoveryPull ? 0 : rawCursorMs;

  const lastPushedMs =
    isSameCursorUser && alreadyMigrated
      ? Number(localStorage.getItem('gbl_d1_last_pushed_ms_v1') || '0') || 0
      : 0;
  const tombSig = [
    Array.from(mergedTombstones).sort().join(','),
    Array.from(mergedBuiltDelSet).sort().join(','),
    Array.from(new Set(params.deletedTeamIds)).sort().join(',')
  ].join('|');
  const prevTombSig = isSameCursorUser
    ? localStorage.getItem('gbl_d1_last_pushed_tombstones_sig_v1') || ''
    : '';
  const tombstonesChanged =
    !alreadyMigrated ||
    (tombSig !== prevTombSig &&
      (mergedTombstones.size > 0 ||
        mergedBuiltDelSet.size > 0 ||
        params.deletedTeamIds.length > 0));

  const pushStartedAtMs = Date.now();
  const baselineState = isSameCursorUser
    ? loadTeamBaselinesWeb()
    : { hasBaseline: false, baselines: {} };
  const localDelMetaMap = loadDeletedTeamMetaWeb();
  const orderState = loadTeamOrderStateWeb();
  const allLocalTeams = [...mergedGblPresets, ...mergedShow6Presets];
  const clientTeamsDigest = computeVaultTeamsDigest(allLocalTeams);
  const localGblIds = mergedGblPresets.map((p) => p.id);
  const localShow6Ids = mergedShow6Presets.map((p) => p.id);
  const clientTeamOrderDigest = computeTeamOrderDigest(localGblIds, localShow6Ids);

  const gblOrderChanged =
    orderState.hasOrderBaseline &&
    orderState.gblLocalUpdatedAt > 0 &&
    localGblIds.join(',') !== orderState.gblBaselineOrder.join(',');
  const show6OrderChanged =
    orderState.hasOrderBaseline &&
    orderState.show6LocalUpdatedAt > 0 &&
    localShow6Ids.join(',') !== orderState.show6BaselineOrder.join(',');
  const mainTeamOrderToPush =
    gblOrderChanged || show6OrderChanged
      ? {
          gbl: gblOrderChanged ? localGblIds : [],
          gblUpdatedAt: gblOrderChanged ? orderState.gblLocalUpdatedAt : 0,
          show6: show6OrderChanged ? localShow6Ids : [],
          show6UpdatedAt: show6OrderChanged ? orderState.show6LocalUpdatedAt : 0
        }
      : undefined;

  const builtToPush = (
    !alreadyMigrated || lastPushedMs === 0
      ? mergedBuiltList
      : mergedBuiltList.filter((b) => (Number(b.updatedAt) || 0) > lastPushedMs)
  ).map((b) => ({
    ...b,
    updatedAt: Math.max(Number(b.updatedAt) || 0, pushStartedAtMs)
  }));
  const delBuiltToPush = tombstonesChanged ? Array.from(mergedBuiltDelSet) : [];

  const show6PresetIdSet = new Set(mergedShow6Presets.map((p) => p.id));
  const logsToPush = (!alreadyMigrated || lastPushedMs === 0
    ? mergedAllLogs
    : mergedAllLogs.filter(
        (l) => Math.max(Number(l.updatedAt) || 0, Number(l.timestampMs) || 0) > lastPushedMs
      )
  ).map((l) => ({
    ...l,
    combatMode: resolveBattleLogCombatMode(l, show6PresetIdSet)
  }));

  const teamsToPush = !baselineState.hasBaseline
    ? []
    : allLocalTeams
        .filter(
          (p) =>
            !isUntouchedFactoryPreset(p) &&
            computeCanonicalTeamContentSig(p) !== baselineState.baselines[p.id]?.sig
        )
        .map((p) => ({
          ...p,
          updatedAt: Number(p.updatedAt) || pushStartedAtMs
        }));

  const delLogsToPush = tombstonesChanged ? Array.from(mergedTombstones) : [];
  const delTeamsToPush = !baselineState.hasBaseline
    ? []
    : Array.from(new Set(params.deletedTeamIds)).filter(
        (tid) =>
          Object.prototype.hasOwnProperty.call(localDelMetaMap, tid) &&
          (tombstonesChanged || (localDelMetaMap[tid]?.updatedAt || 0) > lastPushedMs)
      );
  const delTeamTimestampsToPush: Record<string, number> = {};
  delTeamsToPush.forEach((tid) => {
    delTeamTimestampsToPush[tid] = localDelMetaMap[tid]?.updatedAt || pushStartedAtMs;
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-SilphScope-Client-Key': CLIENT_INGEST_KEY_PUBLIC,
    'X-Trainer-Screen-Name': cleanName,
    'X-Device-Hash': deviceHash
  };
  if (activeSession) headers['X-Vault-Session'] = activeSession;
  if (cleanUnlockKey) headers['X-SilphScope-Unlock-Key'] = cleanUnlockKey;

  let lastPushedSettingsMs = 0;
  let lastPushedExtMetaMs = 0;
  try {
    lastPushedSettingsMs = Number(localStorage.getItem('gbl_d1_last_pushed_settings_ms_v1')) || 0;
    lastPushedExtMetaMs = Number(localStorage.getItem('gbl_d1_last_pushed_ext_meta_ms_v1')) || 0;
  } catch {}
  const localExtMetaSnapshots = getStoredGoBattleLogSnapshotsWeb();
  const localExtMetaUpdatedAtMs = getExternalMetaUpdatedAtWeb();
  const shouldPushExtMeta =
    Object.keys(localExtMetaSnapshots).length > 0 && localExtMetaUpdatedAtMs > lastPushedExtMetaMs;
  const effCapPct =
    typeof params.personalMetaWeightCapPct === 'number'
      ? Math.min(75, Math.max(50, Math.round(params.personalMetaWeightCapPct)))
      : getResolvedPersonalMetaCapPctWeb();
  const shouldPushUserSettings = params.localSettingsUpdatedAtMs > lastPushedSettingsMs;
  const outgoingUserSettings = shouldPushUserSettings
    ? {
        'S:gbl_app_theme_id': params.appThemeId,
        'B:gbl_show_theme_watermark': params.showThemeWatermark ? 'true' : 'false',
        ...(params.hudDamageDisplayMode
          ? {
              'S:gbl_hud_damage_display_mode': params.hudDamageDisplayMode,
              'B:gbl_hide_damage_percents': params.hudDamageDisplayMode === 'counts_only' ? 'true' : 'false'
            }
          : {}),
        ...(params.shieldCardDamageMode
          ? { 'S:gbl_shield_card_damage_mode': params.shieldCardDamageMode }
          : {}),
        ...(typeof params.enableDynamicKoHighlight === 'boolean'
          ? { 'B:gbl_enable_dynamic_ko_highlight': params.enableDynamicKoHighlight ? 'true' : 'false' }
          : {}),
        ...(params.leakGraphPlacement
          ? { 'S:gbl_leak_graph_placement': params.leakGraphPlacement }
          : {}),
        ...(typeof params.leakGraphLeadOnly === 'boolean'
          ? { 'B:gbl_leak_graph_lead_only': params.leakGraphLeadOnly ? 'true' : 'false' }
          : {}),
        ...(params.freeDailySpotlightMapRaw && params.freeDailySpotlightMapRaw.trim().length >= 2
          ? { 'S:gbl_free_daily_spotlight_map_v1': params.freeDailySpotlightMapRaw.trim() }
          : {}),
        ...(typeof params.energyCursorLive === 'boolean'
          ? { 'B:gbl_energy_cursor_live': params.energyCursorLive ? 'true' : 'false' }
          : {}),
        ...(typeof params.energyCursorReplay === 'boolean'
          ? { 'B:gbl_energy_cursor_replay': params.energyCursorReplay ? 'true' : 'false' }
          : {}),
        ...(typeof params.coachSearchDepthPref === 'number'
          ? { 'I:coach_search_depth': String(Math.max(0, Math.min(4, Math.round(params.coachSearchDepthPref)))) }
          : {}),
        [`S:${CURRENT_USER_ELO_STORAGE_KEY}`]:
          params.currentUserElo !== null ? String(params.currentUserElo) : '',
        ...(params.gblRankRampStateRaw && params.gblRankRampStateRaw.trim().length > 2
          ? { 'S:gbl_rank_ramp_state_v1': params.gblRankRampStateRaw.trim() }
          : {}),
        'I:gbl_meta_log_weight_pct_v600': String(effCapPct),
        'S:gbl_meta_log_weight_cap_pct': String(effCapPct)
      }
    : undefined;

  const postSync = async (cursorToUse: number, includeWrites: boolean) => {
    const syncRes = await fetch('https://api.silphscopepvp.com/v1/sync/vault', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        screenName: cleanName,
        deviceHash,
        sessionToken: activeSession,
        unlockKey: cleanUnlockKey,
        sinceServerMs: cursorToUse,
        isInitialMigration: includeWrites && !alreadyMigrated,
        teamsDigest: clientTeamsDigest,
        teamOrderDigest: clientTeamOrderDigest,
        requestFullTeamSnapshot: !baselineState.hasBaseline || cursorToUse === 0,
        ...(includeWrites && mainTeamOrderToPush ? { teamOrder: mainTeamOrderToPush } : {}),
        ...(includeWrites && shouldPushUserSettings
          ? {
              userSettings: outgoingUserSettings,
              settingsUpdatedAt: params.localSettingsUpdatedAtMs
            }
          : {}),
        ...(includeWrites && shouldPushExtMeta
          ? {
              externalMetaSnapshots: localExtMetaSnapshots,
              externalMetaUpdatedAt: localExtMetaUpdatedAtMs
            }
          : {}),
        ...(includeWrites
          ? {
              battleLogs: logsToPush,
              teamPresets: teamsToPush,
              builtPokemon: builtToPush,
              deletedLogIds: delLogsToPush,
              deletedTeamIds: delTeamsToPush,
              ...(Object.keys(delTeamTimestampsToPush).length > 0
                ? { deletedTeamTimestamps: delTeamTimestampsToPush }
                : {}),
              deletedBuiltPokemonIds: delBuiltToPush
            }
          : {})
      })
    });
    const syncJson = await syncRes.json().catch(() => ({}));
    return { syncRes, syncJson };
  };

  let { syncRes, syncJson } = await postSync(sinceServerMs, true);
  if (syncRes.status === 401 || syncJson?.requiresPassword) {
    try {
      localStorage.setItem('gbl_d1_vault_has_pw_v1', '1');
    } catch {}
    return emptyFail(
      `🔒 @${cleanName}'s Cloud Vault is password-protected. Enter your Vault Password above and click Sync Now.`,
      { requiresPassword: true, hasPassword: true }
    );
  }
  if (!syncRes.ok || !syncJson?.ok) {
    return emptyFail(`⚠️ Sync failed: ${syncJson?.error || `HTTP ${syncRes.status}`}`);
  }

  // Self-heal if server reports remote logs or built Pokemon exist that aren't present locally and incremental pull skipped them
  const serverTotalLogs = Number(syncJson.totalActiveLogs) || 0;
  const serverTotalBuilt =
    syncJson.totalActiveBuiltPokemon !== null && syncJson.totalActiveBuiltPokemon !== undefined
      ? Number(syncJson.totalActiveBuiltPokemon) || 0
      : null;
  const firstPulledLogsCount = Array.isArray(syncJson.battleLogs) ? syncJson.battleLogs.length : 0;
  const firstPulledBuiltCount = Array.isArray(syncJson.builtPokemon) ? syncJson.builtPokemon.length : 0;
  if (
    sinceServerMs > 0 &&
    ((serverTotalLogs > mergedAllLogs.length && firstPulledLogsCount === 0) ||
      (serverTotalBuilt !== null && serverTotalBuilt > mergedBuiltList.length && firstPulledBuiltCount === 0))
  ) {
    const recovery = await postSync(0, false);
    if (recovery.syncRes.ok && recovery.syncJson?.ok) {
      syncRes = recovery.syncRes;
      syncJson = recovery.syncJson;
    }
  }

  const remoteUpsertedLogs: WebBattleLogEntry[] = Array.isArray(syncJson.battleLogs) ? syncJson.battleLogs : [];
  const remoteDeletedLogs: string[] = Array.isArray(syncJson.deletedLogIds) ? syncJson.deletedLogIds : [];
  const remoteUpsertedTeams: TeamPreset[] = Array.isArray(syncJson.teamPresets) ? syncJson.teamPresets : [];
  const remoteDeletedTeams: string[] = Array.isArray(syncJson.deletedTeamIds) ? syncJson.deletedTeamIds : [];
  const remoteDeletedTeamMetaMap: Record<string, DeletedTeamMetaRecord> = {};
  if (Array.isArray(syncJson.deletedTeamMeta)) {
    syncJson.deletedTeamMeta.forEach((m: DeletedTeamMetaRecord) => {
      if (m?.id) remoteDeletedTeamMetaMap[m.id] = m;
    });
  }
  const teamsSnapshotFull = Boolean(syncJson.teamsSnapshotFull);
  const remoteTeamOrder =
    syncJson?.teamOrder && typeof syncJson.teamOrder === 'object'
      ? (syncJson.teamOrder as TeamOrderWirePayload)
      : null;
  const serverTeamOrderDigest =
    typeof syncJson?.serverTeamOrderDigest === 'string' ? syncJson.serverTeamOrderDigest : '';
  const remoteUpsertedBuilt: BuiltPokemonEntry[] = Array.isArray(syncJson.builtPokemon)
    ? syncJson.builtPokemon
    : [];
  const remoteDeletedBuilt: string[] = Array.isArray(syncJson.deletedBuiltPokemonIds)
    ? syncJson.deletedBuiltPokemonIds
    : [];

  // 1. Reconcile Teams (3-way)
  let finalGblPresets: TeamPreset[] = mergedGblPresets;
  let finalShow6Presets: TeamPreset[] = mergedShow6Presets;
  let teamTombArr = Array.from(new Set(params.deletedTeamIds));
  let teamBaselinesNext = { ...baselineState.baselines };
  let delMetaNext = { ...localDelMetaMap };
  let orderStateNext = orderState;
  let autoPushLocalTeams: TeamPreset[] = [];
  let shouldPushGblOrder = false;
  let shouldPushShow6Order = false;
  let detectedConflicts: TeamSyncDeltaConflict[] = [];
  let pulledTeamsDeltaCount = 0;

  const shouldReconcileTeams =
    teamsSnapshotFull ||
    !baselineState.hasBaseline ||
    (!orderState.hasOrderBaseline && Boolean(remoteTeamOrder)) ||
    (Boolean(serverTeamOrderDigest) && serverTeamOrderDigest !== clientTeamOrderDigest) ||
    remoteUpsertedTeams.length > 0 ||
    remoteDeletedTeams.length > 0;

  if (shouldReconcileTeams) {
    const rec = reconcileAllTeamsThreeWay({
      localGblTeams: mergedGblPresets,
      localShow6Teams: mergedShow6Presets,
      localDeletedTeamIds: teamTombArr,
      localDeletedMeta: localDelMetaMap,
      baselines: baselineState.baselines,
      hasExistingBaseline: baselineState.hasBaseline,
      remoteUpsertedTeams,
      remoteDeletedTeamIds: remoteDeletedTeams,
      remoteDeletedMeta: remoteDeletedTeamMetaMap,
      isFullRemoteSnapshot: teamsSnapshotFull,
      localOrderState: orderState,
      remoteTeamOrder
    });
    finalGblPresets = rec.gblTeams;
    finalShow6Presets = rec.show6Teams;
    teamTombArr = rec.deletedTeamIds;
    teamBaselinesNext = rec.updatedBaselines;
    delMetaNext = rec.updatedDeletedMeta;
    orderStateNext = rec.updatedOrderState;
    pulledTeamsDeltaCount = rec.newOrUpdatedCount;
    autoPushLocalTeams = rec.autoPushLocalTeams;
    shouldPushGblOrder = rec.shouldPushTeamOrderGbl;
    shouldPushShow6Order = rec.shouldPushTeamOrderShow6;
    detectedConflicts = rec.conflicts;
  } else if (
    mainTeamOrderToPush &&
    (!serverTeamOrderDigest || serverTeamOrderDigest === clientTeamOrderDigest)
  ) {
    orderStateNext = {
      ...orderStateNext,
      hasOrderBaseline: true,
      gblBaselineOrder: gblOrderChanged ? localGblIds : orderStateNext.gblBaselineOrder,
      show6BaselineOrder: show6OrderChanged ? localShow6Ids : orderStateNext.show6BaselineOrder
    };
  }

  for (const pt of teamsToPush) {
    teamBaselinesNext[pt.id] = {
      id: pt.id,
      sig: computeCanonicalTeamContentSig(pt),
      name: pt.name,
      combatMode: pt.combatMode === 'show6' ? 'show6' : 'gbl',
      updatedAt: Number(pt.updatedAt) || 0
    };
    delete delMetaNext[pt.id];
  }
  for (const dtId of delTeamsToPush) {
    delete teamBaselinesNext[dtId];
  }

  let finalSyncCursorMs = Number(syncJson.serverSyncMs) || 0;
  const finalGblIds = finalGblPresets.map((p) => p.id);
  const finalShow6Ids = finalShow6Presets.map((p) => p.id);
  const finalOrderDigest = computeTeamOrderDigest(finalGblIds, finalShow6Ids);
  const followTeamOrder =
    shouldPushGblOrder || shouldPushShow6Order || autoPushLocalTeams.length > 0
      ? {
          gbl: finalGblIds,
          gblUpdatedAt: shouldPushGblOrder
            ? Math.max(orderStateNext.gblLocalUpdatedAt, Date.now())
            : orderStateNext.gblLocalUpdatedAt,
          show6: finalShow6Ids,
          show6UpdatedAt: shouldPushShow6Order
            ? Math.max(orderStateNext.show6LocalUpdatedAt, Date.now())
            : orderStateNext.show6LocalUpdatedAt
        }
      : undefined;

  if (autoPushLocalTeams.length > 0 || shouldPushGblOrder || shouldPushShow6Order) {
    try {
      const followRes = await fetch('https://api.silphscopepvp.com/v1/sync/vault', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          screenName: cleanName,
          deviceHash,
          sessionToken: activeSession,
          unlockKey: cleanUnlockKey,
          sinceServerMs: finalSyncCursorMs || sinceServerMs,
          teamsDigest: computeVaultTeamsDigest([...finalGblPresets, ...finalShow6Presets]),
          teamOrderDigest: finalOrderDigest,
          teamPresets: autoPushLocalTeams,
          ...(followTeamOrder ? { teamOrder: followTeamOrder } : {})
        })
      });
      const followJson = await followRes.json().catch(() => null);
      if (followRes.ok && followJson?.ok) {
        if (Number(followJson.serverSyncMs) > finalSyncCursorMs) {
          finalSyncCursorMs = Number(followJson.serverSyncMs);
        }
        if (!followJson.serverTeamOrderDigest || followJson.serverTeamOrderDigest === finalOrderDigest) {
          orderStateNext = {
            ...orderStateNext,
            hasOrderBaseline: true,
            gblBaselineOrder:
              shouldPushGblOrder || !orderStateNext.hasOrderBaseline ? finalGblIds : orderStateNext.gblBaselineOrder,
            show6BaselineOrder:
              shouldPushShow6Order || !orderStateNext.hasOrderBaseline ? finalShow6Ids : orderStateNext.show6BaselineOrder,
            gblLastSyncedRemoteUpdatedAt: Math.max(
              orderStateNext.gblLastSyncedRemoteUpdatedAt,
              Number(followJson?.teamOrder?.gblUpdatedAt) || 0
            ),
            show6LastSyncedRemoteUpdatedAt: Math.max(
              orderStateNext.show6LastSyncedRemoteUpdatedAt,
              Number(followJson?.teamOrder?.show6UpdatedAt) || 0
            )
          };
        }
        for (const pt of autoPushLocalTeams) {
          teamBaselinesNext[pt.id] = {
            id: pt.id,
            sig: computeCanonicalTeamContentSig(pt),
            name: pt.name,
            combatMode: pt.combatMode === 'show6' ? 'show6' : 'gbl',
            updatedAt: Number(pt.updatedAt) || 0
          };
        }
      }
    } catch {}
  }

  // 2. Reconcile Battle Logs & Partition Cleanly into GBL vs Show 6 Buckets
  remoteDeletedLogs.forEach((id: string) => {
    if (id) mergedTombstones.add(id);
  });
  let pulledLogsDeltaCount = 0;
  const finalShow6PresetIds = new Set(finalShow6Presets.map((p) => p.id));
  const allCombinedTeams = [...finalGblPresets, ...finalShow6Presets];
  const finalLogMap = new Map<string, WebBattleLogEntry>();
  mergedAllLogs.forEach((l) => {
    if (l?.id && !mergedTombstones.has(l.id)) finalLogMap.set(l.id, l);
  });
  remoteUpsertedLogs.forEach((r: WebBattleLogEntry) => {
    if (!r?.id || mergedTombstones.has(r.id)) return;
    const existing = finalLogMap.get(r.id);
    if (
      !existing ||
      Math.max(Number(r.updatedAt) || 0, Number(r.timestampMs) || 0) >
        Math.max(Number(existing.updatedAt) || 0, Number(existing.timestampMs) || 0)
    ) {
      finalLogMap.set(r.id, r);
      pulledLogsDeltaCount++;
    }
  });
  const combinedFinalLogs = Array.from(finalLogMap.values())
    .map((entry) => compactBattleLogEntry(entry, allCombinedTeams))
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const finalGblLogs: WebBattleLogEntry[] = [];
  const finalShow6Logs: WebBattleLogEntry[] = [];
  for (const entry of combinedFinalLogs) {
    if (resolveBattleLogCombatMode(entry, finalShow6PresetIds) === 'show6') {
      finalShow6Logs.push({ ...entry, combatMode: 'show6' });
    } else {
      finalGblLogs.push({ ...entry, combatMode: 'gbl' });
    }
  }

  // 3. Reconcile Built Pokemon Roster
  remoteDeletedBuilt.forEach((id: string) => {
    if (id) mergedBuiltDelSet.add(id);
  });
  let pulledBuiltDeltaCount = 0;
  const finalBuiltMap = new Map<string, BuiltPokemonEntry>();
  mergedBuiltList.forEach((b) => {
    if (b?.id && !mergedBuiltDelSet.has(b.id)) finalBuiltMap.set(b.id, b);
  });
  remoteUpsertedBuilt.forEach((rb: BuiltPokemonEntry) => {
    if (!rb?.id) return;
    if (mergedBuiltDelSet.has(rb.id) && !(Number(rb.updatedAt) > pushStartedAtMs)) return;
    mergedBuiltDelSet.delete(rb.id);
    const prev = finalBuiltMap.get(rb.id);
    if (!prev || (Number(rb.updatedAt) || 0) > (Number(prev.updatedAt) || 0)) {
      finalBuiltMap.set(rb.id, rb);
      pulledBuiltDeltaCount++;
    }
  });
  const finalBuiltRoster = Array.from(finalBuiltMap.values()).sort(
    (a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)
  );

  // 4. Persist all 4 domains atomically before advancing sync cursor
  const tombArr = Array.from(mergedTombstones);
  const builtTombArr = Array.from(mergedBuiltDelSet);
  const hasPwNow = Boolean(syncJson.hasPassword);

  saveTeamBaselinesWeb(teamBaselinesNext);
  saveDeletedTeamMetaWeb(delMetaNext);
  saveTeamOrderStateWeb(orderStateNext);

  try {
    localStorage.setItem('gbl_battle_logs_v1', JSON.stringify(finalGblLogs));
    localStorage.setItem('gbl_show6_battle_logs_v1', JSON.stringify(finalShow6Logs));
    localStorage.setItem('gbl_deleted_log_ids_v1', JSON.stringify(tombArr));
    localStorage.setItem('gbl_user_teams_persistent', JSON.stringify(finalGblPresets));
    localStorage.setItem('gbl_show6_presets_of_3_v1', JSON.stringify(finalShow6Presets));
    localStorage.setItem('gbl_deleted_team_ids_v1', JSON.stringify(teamTombArr));
    localStorage.setItem('gbl_built_pokemon_roster_v1', JSON.stringify(finalBuiltRoster));
    localStorage.setItem('gbl_deleted_built_pokemon_ids_v1', JSON.stringify(builtTombArr));
    localStorage.setItem('gbl_d1_vault_migrated_v1', '1');
    localStorage.setItem('gbl_d1_vault_has_pw_v1', hasPwNow ? '1' : '0');
    localStorage.setItem('gbl_d1_last_pushed_ms_v1', String(pushStartedAtMs));
    localStorage.setItem(
      'gbl_d1_last_pushed_tombstones_sig_v1',
      [
        tombArr.slice().sort().join(','),
        builtTombArr.slice().sort().join(','),
        teamTombArr.slice().sort().join(',')
      ].join('|')
    );
    localStorage.removeItem('gbl_sync_github_token');
    localStorage.removeItem('gbl_sync_github_gist_id');
    if (finalSyncCursorMs > 0) {
      localStorage.setItem('gbl_d1_sync_cursor_ms_v1', String(finalSyncCursorMs));
      localStorage.setItem('gbl_d1_sync_cursor_user_v1', cleanName);
    }
    if (shouldPushUserSettings) {
      localStorage.setItem(
        'gbl_d1_last_pushed_settings_ms_v1',
        String(Math.max(params.localSettingsUpdatedAtMs, pushStartedAtMs))
      );
    }
    if (shouldPushExtMeta) {
      localStorage.setItem(
        'gbl_d1_last_pushed_ext_meta_ms_v1',
        String(Math.max(localExtMetaUpdatedAtMs, pushStartedAtMs))
      );
    }
  } catch {}

  const pulledUserSettings =
    syncJson?.userSettings && typeof syncJson.userSettings === 'object'
      ? (syncJson.userSettings as Record<string, string>)
      : null;
  const pulledSettingsUpdAt = Number(syncJson?.settingsUpdatedAt) || 0;
  const pulledExtMeta =
    syncJson?.externalMetaSnapshots && typeof syncJson.externalMetaSnapshots === 'object'
      ? (syncJson.externalMetaSnapshots as Record<string, GoBattleLogMetaSnapshotWeb>)
      : null;
  const pulledExtMetaUpdAt = Number(syncJson?.externalMetaUpdatedAt) || 0;

  const totalTeamsCount = finalGblPresets.length + finalShow6Presets.length;
  const conflictSuffix =
    detectedConflicts.length > 0 ? ` • ⚠️ ${detectedConflicts.length} team delta(s) need review` : '';
  const ts = `${new Date().toLocaleTimeString()} • @${cleanName}: ${combinedFinalLogs.length} battles (+${pulledLogsDeltaCount} pulled, ${logsToPush.length} pushed), ${totalTeamsCount} teams (+${pulledTeamsDeltaCount} pulled), ${finalBuiltRoster.length} built (+${pulledBuiltDeltaCount} pulled)${hasPwNow ? ' (🔒 Secured)' : ' (⚠️ Set Vault Password)'}${conflictSuffix}`;

  const statusMessage = `Delta Synced ${ts}`;
  try {
    localStorage.setItem('gbl_last_cloud_sync_ts', statusMessage);
  } catch {}

  return {
    ok: true,
    screenName: syncJson.screenName || cleanName,
    sessionToken: syncJson.sessionToken || activeSession,
    hasPassword: hasPwNow,
    tier: syncJson.tier,
    gblBattleLogs: finalGblLogs,
    show6BattleLogs: finalShow6Logs,
    deletedLogIds: tombArr,
    gblPresets: finalGblPresets,
    show6Presets3: finalShow6Presets,
    deletedTeamIds: teamTombArr,
    builtPokemonRoster: finalBuiltRoster,
    deletedBuiltPokemonIds: builtTombArr,
    conflicts: detectedConflicts,
    pulledSettings: pulledUserSettings,
    pulledSettingsUpdatedAt: pulledSettingsUpdAt,
    pulledExternalMetaSnapshots: pulledExtMeta,
    pulledExternalMetaUpdatedAt: pulledExtMetaUpdAt,
    shouldPushSettings: shouldPushUserSettings,
    lastPushedSettingsAtMs: Math.max(params.localSettingsUpdatedAtMs, pushStartedAtMs),
    pulledLogsCount: pulledLogsDeltaCount,
    pushedLogsCount: logsToPush.length,
    pulledTeamsCount: pulledTeamsDeltaCount,
    pulledBuiltCount: pulledBuiltDeltaCount,
    statusMessage
  };
}
