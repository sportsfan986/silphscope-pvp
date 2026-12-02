import {
  DEFAULT_SEASONS_FALLBACK,
  type GblSeasonInfo,
  type WebAiTrainingLogRecord,
  type WebBattleLogEntry
} from '../components/AppThemeAndModels';
import { calculateAggregateWAE, resolveLogEntryQuality } from './battleQuality';
import { type AppCombatMode, type TeamPreset, matchesTwoTierLeagueFilter } from './gblData';

export type BattleLogTimeframeCode =
  | 'DAY'
  | 'YESTERDAY'
  | 'WEEK'
  | 'CURRENT_MONTH'
  | 'LAST_30_DAYS'
  | 'CURRENT_SEASON'
  | 'PREVIOUS_SEASON'
  | 'ALL';

export function formatExportPokemonName(rawName: string): string {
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
}

export function normalizeDailyLeadKey(rawLead?: string): string {
  const formatted = formatExportPokemonName((rawLead || '').trim()).trim().toLowerCase();
  if (!formatted || formatted === 'unknown' || formatted === 'waiting...' || formatted === 'none') {
    return '';
  }
  return formatted;
}

export function countUniqueLeads(entries: WebBattleLogEntry[]): number {
  const set = new Set<string>();
  entries.forEach((e) => {
    const k = normalizeDailyLeadKey(e.opponents?.[0]);
    if (k) set.add(k);
  });
  return set.size;
}

export function resolveUserTeamInfo(
  entry: WebBattleLogEntry,
  presets: TeamPreset[]
): { teamName: string; mons: string[]; monsBracket: string; groupKey: string } {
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
}

export function filterPreviousSeasonsWithLogs(
  seasons: GblSeasonInfo[],
  currentSeason: GblSeasonInfo,
  entries: WebBattleLogEntry[]
): { seasonsWithLogs: GblSeasonInfo[]; hasOlderUnmatchedLogs: boolean } {
  const candidates = [...seasons]
    .filter((s) => s.startMs < currentSeason.startMs)
    .sort((a, b) => b.startMs - a.startMs);
  const seasonsWithLogs = candidates.filter((s) => {
    const endCap = Math.min(s.endMs, currentSeason.startMs);
    return entries.some((e) => e.timestampMs >= s.startMs && e.timestampMs < endCap);
  });
  const hasOlderUnmatchedLogs = entries.some((e) => {
    if (e.timestampMs >= currentSeason.startMs) return false;
    return !seasonsWithLogs.some((s) => e.timestampMs >= s.startMs && e.timestampMs < Math.min(s.endMs, currentSeason.startMs));
  });
  return { seasonsWithLogs, hasOlderUnmatchedLogs };
}

export function filterBattleLogsByRange(opts: {
  entries: WebBattleLogEntry[];
  rangeCode: BattleLogTimeframeCode;
  presets: TeamPreset[];
  logFilterTeamId: string;
  logFilterLeague: string;
  logFilterCpTier: 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER';
  appCombatMode: AppCombatMode;
  webMembershipTier: string;
  currentSeason: GblSeasonInfo;
  prevSeason?: GblSeasonInfo;
  prevSeasonAll?: boolean;
  nowMs?: number;
}): WebBattleLogEntry[] {
  const {
    entries,
    rangeCode,
    presets,
    logFilterTeamId,
    logFilterLeague,
    logFilterCpTier,
    appCombatMode,
    webMembershipTier,
    currentSeason,
    prevSeason = DEFAULT_SEASONS_FALLBACK[1],
    prevSeasonAll = false,
    nowMs = Date.now()
  } = opts;
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const startOfMonthMs = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1).getTime();
  const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1000;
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
        : rangeCode === 'CURRENT_MONTH'
        ? e.timestampMs >= startOfMonthMs && e.timestampMs <= nowMs
        : rangeCode === 'LAST_30_DAYS'
        ? e.timestampMs >= thirtyDaysAgo && e.timestampMs <= nowMs
        : rangeCode === 'CURRENT_SEASON'
        ? e.timestampMs >= currentSeason.startMs && e.timestampMs < currentSeason.endMs
        : rangeCode === 'PREVIOUS_SEASON'
        ? prevSeasonAll
          ? e.timestampMs < currentSeason.startMs
          : e.timestampMs >= prevSeason.startMs && e.timestampMs < Math.min(prevSeason.endMs, currentSeason.startMs)
        : true;
    return leagueOk && teamOk && timeOk;
  });
}

export function buildCopyGblText(opts: {
  entries: WebBattleLogEntry[];
  presets: TeamPreset[];
  logFilterTeamId: string;
}): string {
  const { entries, presets, logFilterTeamId } = opts;
  const list = [...entries].sort((a, b) => b.timestampMs - a.timestampMs);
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
    const info = resolveUserTeamInfo(b, presets);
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
    .map(([monsBracket, groupEntries]) => {
      const sortedEntries = [...groupEntries].sort((a, b) => b.timestampMs - a.timestampMs);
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
}

export function buildPlainTextBattleSummary(opts: {
  entries: WebBattleLogEntry[];
  rangeCode: BattleLogTimeframeCode;
  presets: TeamPreset[];
  logFilterTeamId: string;
  logFilterLeague: string;
  currentSeason?: GblSeasonInfo;
  prevSeason?: GblSeasonInfo;
  prevSeasonAll?: boolean;
}): string {
  const {
    entries,
    rangeCode,
    presets,
    logFilterTeamId,
    logFilterLeague,
    currentSeason = DEFAULT_SEASONS_FALLBACK[0],
    prevSeason = DEFAULT_SEASONS_FALLBACK[1],
    prevSeasonAll = false
  } = opts;
  const list = [...entries].sort((a, b) => b.timestampMs - a.timestampMs);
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
      : rangeCode === 'CURRENT_MONTH'
      ? 'This Month'
      : rangeCode === 'LAST_30_DAYS'
      ? 'Last 30 Days'
      : rangeCode === 'CURRENT_SEASON'
      ? `Current Season (${currentSeason.name})`
      : rangeCode === 'PREVIOUS_SEASON'
      ? prevSeasonAll
        ? 'Previous Seasons (All Prior)'
        : `Previous Season (${prevSeason.name})`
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
    const dayLeadCounts = new Map<string, number>();
    items.forEach((b) => {
      const leadKey = normalizeDailyLeadKey(b.opponents?.[0]);
      if (leadKey) {
        dayLeadCounts.set(leadKey, (dayLeadCounts.get(leadKey) || 0) + 1);
      }
    });

    const dayTeamsMap = new Map<string, WebBattleLogEntry[]>();
    items.forEach((b) => {
      const tInfo = resolveUserTeamInfo(b, presets);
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
      const tInfo = resolveUserTeamInfo(teamItems[0], presets);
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
          const leadTag = b.leadMatchup === 'FAVORABLE' ? 'F' : b.leadMatchup === 'NEGATIVE' ? 'U' : 'N';
          const q = resolveLogEntryQuality(b, presets);
          const matchPPre = q ? (typeof q.pPre === 'number' ? q.pPre : q.pWin) : null;
          const matchTag = matchPPre === null ? 'N' : matchPPre > 0.6 ? 'F' : matchPPre < 0.4 ? 'U' : 'N';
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
}

export function buildAiTrainingDatasetJson(
  battles: WebBattleLogEntry[],
  aiRecords: WebAiTrainingLogRecord[],
  scopeLabel: string = 'all'
): string {
  const aiMap = new Map<string, WebAiTrainingLogRecord>();
  aiRecords.forEach((r) => {
    if (r?.battleId) aiMap.set(r.battleId, r);
  });
  const payload = {
    schemaVersion: 2,
    exportedAtIso: new Date().toISOString(),
    source: 'silphscope-pvp-web',
    scope: scopeLabel,
    battleCount: battles.length,
    aiRecordCount: aiRecords.length,
    battles: battles.map((b) => ({
      ...b,
      aiTrainingRecord: aiMap.get(b.id) || null
    }))
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadTextFile(content: string, filename: string, mime: string = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
