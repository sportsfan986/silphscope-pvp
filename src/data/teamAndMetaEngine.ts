import { type BuiltPokemonEntry, type FastMove, type TeamMember, type LeagueType, type OpponentObservedMovesInput, type TeamArchetype, type TempoSlotKind, type LeadPlaybookEntry, getPinnedShow6LimitedMetas, getEnabledShow6Leagues, getLimitedMetaSheetAliases, getLeagueCpCap, isMegaOrPrimalSpecies, hasMultipleMegas, isMegaAllowedInLeague, isBattleFrontierLeague, normalizeLeagueName, stripMegaOrPrimalToBaseName, canonicalizeMegaPrimalDisplayName, resolveZygardeFormForLeague, resolveEffectiveMemberForLeague, resolveLeagueTempoConfig, synthesizeFallbackMegaRankings, type TeamPreset, type MetaPoolBrSnapshot, getTypeMultiplier, POKEMON_DATABASE, findPokemonByName, calculateChargedDamage, computeEffectiveStatsForLeague, LIVE_RANKINGS_MAP, DYNAMIC_SHADOW_ELIGIBLE_KEYS, isSpeciesShadowEligibleWeb, isDominatedSameTypeChargedPair, isPoolDominatedOrIllegalAltChargedMove, simulateTurnByTurnChargedCycle, buildChargedMoveFromName, resolveFastMove, abbrMove5, extractBaseSpeciesKey, getRecommendedMovesForPokemon, getLeagueTop3Template, resolveMegaPlusMove, registerPokemonDbEngineHooks } from "./pokemonDb";
import { type MatchupTierThresholds, getStoredMatchupTierThresholds, ALL_18_TYPES, resolveCombatPokemonForEngine, buildCombatantCacheKey, getAvailableMovePoolForPokemon, evaluateDiscreteShieldBattleRating, type PositionWeightedMatchupRatings, evaluatePositionWeightedBr, registerCombatSimulatorMetaHooks } from "./combatSimulator";
import { getActiveCoachModel } from "./coachModelDefaults";
import { type MetaTargetWeight, synthesizeStage1Shortlists } from "./tempoSynthesisEngine";
import { type CoachOpponentPriors, selectCuratedSlotsAcrossArchetypes } from "./tempoTurnSimEngine";

export interface BlendedSeasonMetaDistribution {
  league: string;
  seasonMatchCount: number;
  wHist: number;
  wMeta: number;
  leadProbabilities: Map<string, number>;
  fieldProbabilities: Map<string, number>;
  crowdWeightPct?: number;
  crowdMatchCount?: number;
  crowdTargetElo?: number | null;
  gblLogWeightPct?: number;
  gblLogSampleCount?: number;
  gblLogEloRangeLabel?: string | null;
  gblLogAgeHours?: number | null;
  pvpokeWeightPct?: number;
  stdCupWeightPct?: number;
}

export interface GoBattleLogCorePairWeb {
  a: string;
  b: string;
  share: number;
}

export interface GoBattleLogLeadBackPairWeb {
  lead: string;
  back: string;
  share: number;
}

export interface GoBattleLogMetaSnapshotWeb {
  league: string;
  cupKey: string;
  eloBucket: string;
  minElo: number;
  maxElo: number;
  capturedAtMs: number;
  newestBattleMs?: number;
  sampleSizeEstimate: number;
  leadShares: Record<string, number>;
  backShares: Record<string, number>;
  fieldShares: Record<string, number>;
  corePairs?: GoBattleLogCorePairWeb[];
  leadBackPairs?: GoBattleLogLeadBackPairWeb[];
  sourceMethod?: string;
  deleted?: boolean;
}

export interface FourTierMetaWeightsWeb {
  wPersonal: number;
  wStdCup: number;
  wGblLog: number;
  wSilphCrowd: number;
  wPvPoke: number;
}

export interface CrowdSpeciesMoveEntry {
  fastTotalWeight?: number;
  chargedTotalWeight?: number;
  fast?: Record<string, number>;
  charged?: Record<string, number>;
}

export interface CrowdEloMetaSnapshotWeb {
  league: string;
  seasonId?: string;
  combatMode?: string;
  eloBucket?: number | null;
  totalRows: number;
  eloTaggedRows?: number;
  effectiveSampleSize: number;
  uniqueTrainers?: number;
  fetchedAtMs: number;
  leadShares: Record<string, number>;
  backShares: Record<string, number>;
  fieldShares: Record<string, number>;
  speciesMoves: Record<string, CrowdSpeciesMoveEntry>;
}

export interface BlendedSpeciesMovesetProfileWeb {
  species: string;
  primaryFastMove: string;
  primaryCharged1: string;
  primaryCharged2: string;
  fastMoveWeights: Record<string, number>;
  chargedMoveWeights: Record<string, number>;
  orderedFastMoves: string[];
  orderedChargedMoves: string[];
  altComboFastMove?: string | null;
  altComboCharged1?: string | null;
  altComboCharged2?: string | null;
  altComboShare: number;
}

export const CURRENT_USER_ELO_STORAGE_KEY = "gbl_current_user_elo";
export const USER_SETTINGS_UPDATED_AT_STORAGE_KEY = "gbl_user_settings_updated_at";
export const CROWD_ELO_META_CACHE_STORAGE_KEY = "gbl_crowd_elo_meta_cache_v1";
export const GOBATTLELOG_META_CACHE_STORAGE_KEY = "gbl_gobattlelog_elo_meta_cache_v1";
export const EXTERNAL_META_UPDATED_AT_STORAGE_KEY = "gbl_external_meta_updated_at_v1";
export const META_CAP_MIGRATED_V911_STORAGE_KEY = "gbl_meta_cap_migrated_v911";
export const DEFAULT_PERSONAL_META_CAP_PCT = 58;

export function getResolvedPersonalMetaCapPctWeb(): number {
  let cap = DEFAULT_PERSONAL_META_CAP_PCT;
  try {
    if (typeof localStorage !== "undefined") {
      if (localStorage.getItem(META_CAP_MIGRATED_V911_STORAGE_KEY) !== "1") {
        const raw = localStorage.getItem("gbl_meta_log_weight_cap_pct");
        const parsed = raw !== null && raw !== "" ? Number(raw) : NaN;
        const migrated =
          Number.isNaN(parsed) || parsed === 70
            ? DEFAULT_PERSONAL_META_CAP_PCT
            : Math.min(75, Math.max(50, Math.round(parsed)));
        localStorage.setItem("gbl_meta_log_weight_cap_pct", String(migrated));
        localStorage.setItem(META_CAP_MIGRATED_V911_STORAGE_KEY, "1");
        return migrated;
      }
      const saved = Number(localStorage.getItem("gbl_meta_log_weight_cap_pct"));
      if (!Number.isNaN(saved) && saved > 0) {
        cap = Math.min(75, Math.max(50, Math.round(saved)));
      }
    }
  } catch {}
  return cap;
}

export function getExternalMetaUpdatedAtWeb(): number {
  try {
    if (typeof localStorage === "undefined") return 0;
    return Math.max(0, Number(localStorage.getItem(EXTERNAL_META_UPDATED_AT_STORAGE_KEY) || "0") || 0);
  } catch {
    return 0;
  }
}

export function getStoredGoBattleLogSnapshotsWeb(): Record<string, GoBattleLogMetaSnapshotWeb> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(GOBATTLELOG_META_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, GoBattleLogMetaSnapshotWeb>)
      : {};
  } catch {
    return {};
  }
}

export function clearAntiMetaResultCacheWeb(): void {
  ANTI_META_RESULT_CACHE.clear();
}

export function saveGoBattleLogSnapshotsWeb(
  incomingMap: Record<string, GoBattleLogMetaSnapshotWeb>,
  opts?: { touchUpdatedAt?: boolean; explicitUpdatedAtMs?: number; replaceAll?: boolean }
): Record<string, GoBattleLogMetaSnapshotWeb> {
  const base: Record<string, GoBattleLogMetaSnapshotWeb> = opts?.replaceAll ? {} : getStoredGoBattleLogSnapshotsWeb();
  for (const [k, inc] of Object.entries(incomingMap || {})) {
    if (!k || !inc || typeof inc !== "object") continue;
    const cur = base[k];
    if (!cur || (Number(inc.capturedAtMs) || 0) >= (Number(cur.capturedAtMs) || 0)) {
      base[k] = inc;
    }
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(GOBATTLELOG_META_CACHE_STORAGE_KEY, JSON.stringify(base));
      if (opts?.touchUpdatedAt !== false) {
        const nextUpd = opts?.explicitUpdatedAtMs || Date.now();
        localStorage.setItem(EXTERNAL_META_UPDATED_AT_STORAGE_KEY, String(nextUpd));
      }
    }
  } catch {}
  ANTI_META_RESULT_CACHE.clear();
  return base;
}

export function clearGoBattleLogSnapshotsWeb(): Record<string, GoBattleLogMetaSnapshotWeb> {
  const existing = getStoredGoBattleLogSnapshotsWeb();
  const nowMs = Date.now();
  const tombstoned: Record<string, GoBattleLogMetaSnapshotWeb> = {};
  for (const [k, snap] of Object.entries(existing)) {
    tombstoned[k] = {
      league: snap.league,
      cupKey: snap.cupKey,
      eloBucket: snap.eloBucket,
      minElo: snap.minElo,
      maxElo: snap.maxElo,
      capturedAtMs: Math.max(nowMs, (Number(snap.capturedAtMs) || 0) + 1),
      sampleSizeEstimate: 0,
      leadShares: {},
      backShares: {},
      fieldShares: {},
      corePairs: [],
      leadBackPairs: [],
      deleted: true
    };
  }
  return saveGoBattleLogSnapshotsWeb(tombstoned, { replaceAll: true, explicitUpdatedAtMs: nowMs });
}

export function getCachedGblRankedEloSpanForLeagueWeb(league: string): [number, number] | null {
  const normLeague = normalizeLeagueName(league);
  const all = Object.values(getStoredGoBattleLogSnapshotsWeb()).filter(
    (s) => !s.deleted && s.sampleSizeEstimate > 0 && normalizeLeagueName(s.league) === normLeague && s.maxElo > 0
  );
  if (all.length === 0) return null;
  let minE = Infinity;
  let maxE = 0;
  for (const s of all) {
    if (s.minElo < minE) minE = s.minElo;
    if (s.maxElo > maxE) maxE = s.maxElo;
  }
  return Number.isFinite(minE) && maxE > 0 ? [minE, maxE] : null;
}

export function getGblSnapshotSignatureWeb(normLeague: string, userElo?: number | null): string {
  const all = Object.values(getStoredGoBattleLogSnapshotsWeb()).filter(
    (s) => !s.deleted && normalizeLeagueName(s.league) === normLeague
  );
  if (all.length === 0) return `0|${userElo ?? "unranked"}`;
  const maxCap = all.reduce((m, s) => Math.max(m, Number(s.capturedAtMs) || 0), 0);
  const totN = all.reduce((m, s) => m + (Number(s.sampleSizeEstimate) || 0), 0);
  return `${all.length}:${maxCap}:${totN}:${userElo ?? "unranked"}`;
}

const CROWD_META_MEMORY_CACHE = new Map<string, CrowdEloMetaSnapshotWeb>();
const CROWD_META_FETCH_TIMESTAMPS = new Map<string, number>();

export function sanitizeUserEloWeb(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    const r = Math.round(raw);
    return Number.isFinite(r) && r >= 300 && r <= 3800 ? r : null;
  }
  const str = String(raw).trim().replace(/,/g, "");
  if (!str) return null;
  const parsed = Number.parseInt(str, 10);
  return Number.isFinite(parsed) && parsed >= 300 && parsed <= 3800 ? parsed : null;
}

export function getCurrentUserEloWeb(): number | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return sanitizeUserEloWeb(localStorage.getItem(CURRENT_USER_ELO_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function setCurrentUserEloWeb(
  raw: unknown,
  opts?: { touchUpdatedAt?: boolean }
): number | null {
  const clean = sanitizeUserEloWeb(raw);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CURRENT_USER_ELO_STORAGE_KEY, clean !== null ? String(clean) : "");
      if (opts?.touchUpdatedAt !== false) {
        localStorage.setItem(USER_SETTINGS_UPDATED_AT_STORAGE_KEY, String(Date.now()));
      }
    }
  } catch {}
  return clean;
}

function getCrowdEloBucketWeb(userElo?: number | null): number | null {
  const clean = sanitizeUserEloWeb(userElo);
  if (clean === null) return null;
  return Math.max(300, Math.min(3800, Math.round(clean / 50) * 50));
}

export function getCachedCrowdEloMetaForLeague(
  league: string,
  userElo?: number | null
): CrowdEloMetaSnapshotWeb | null {
  const normLeague = normalizeLeagueName(league);
  const bucket = getCrowdEloBucketWeb(userElo ?? getCurrentUserEloWeb());
  const exactKey = `${normLeague}|${bucket ?? "all"}`;
  const memExact = CROWD_META_MEMORY_CACHE.get(exactKey);
  if (memExact) return memExact;

  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(CROWD_ELO_META_CACHE_STORAGE_KEY);
      if (raw) {
        const obj = JSON.parse(raw) as Record<string, CrowdEloMetaSnapshotWeb>;
        const found = obj?.[exactKey] || obj?.[`${normLeague}|all`];
        if (found && found.fieldShares) {
          CROWD_META_MEMORY_CACHE.set(exactKey, found);
          return found;
        }
      }
    }
  } catch {}

  for (const [k, v] of CROWD_META_MEMORY_CACHE.entries()) {
    if (k.startsWith(`${normLeague}|`) && v.fieldShares) return v;
  }
  return null;
}

export async function fetchCrowdEloMetaForLeague(
  league: string,
  userElo?: number | null,
  forceRefresh: boolean = false
): Promise<CrowdEloMetaSnapshotWeb | null> {
  const normLeague = normalizeLeagueName(league);
  const bucket = getCrowdEloBucketWeb(userElo ?? getCurrentUserEloWeb());
  const cacheKey = `${normLeague}|${bucket ?? "all"}`;
  const nowMs = Date.now();
  const lastMs = CROWD_META_FETCH_TIMESTAMPS.get(cacheKey) || 0;
  if (!forceRefresh && nowMs - lastMs < 5 * 60_000 && CROWD_META_MEMORY_CACHE.has(cacheKey)) {
    return CROWD_META_MEMORY_CACHE.get(cacheKey) || null;
  }
  CROWD_META_FETCH_TIMESTAMPS.set(cacheKey, nowMs);

  try {
    const eloQuery = bucket !== null ? `&elo=${bucket}` : "";
    const url = `https://api.silphscopepvp.com/v1/meta/crowd-elo?league=${encodeURIComponent(normLeague)}${eloQuery}&mode=gbl`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return getCachedCrowdEloMetaForLeague(normLeague, userElo);
    const data = await res.json();
    if (!data?.ok) return getCachedCrowdEloMetaForLeague(normLeague, userElo);

    const snap: CrowdEloMetaSnapshotWeb = {
      league: String(data.league || normLeague),
      seasonId: data.seasonId ? String(data.seasonId) : undefined,
      combatMode: data.combatMode ? String(data.combatMode) : "gbl",
      eloBucket: typeof data.eloBucket === "number" ? data.eloBucket : null,
      totalRows: Number(data.totalRows) || 0,
      eloTaggedRows: Number(data.eloTaggedRows) || 0,
      effectiveSampleSize: Number(data.effectiveSampleSize) || 0,
      uniqueTrainers: Number(data.uniqueTrainers) || 0,
      fetchedAtMs: nowMs,
      leadShares: (data.leadShares && typeof data.leadShares === "object" ? data.leadShares : {}) as Record<string, number>,
      backShares: (data.backShares && typeof data.backShares === "object" ? data.backShares : {}) as Record<string, number>,
      fieldShares: (data.fieldShares && typeof data.fieldShares === "object" ? data.fieldShares : {}) as Record<string, number>,
      speciesMoves: (data.speciesMoves && typeof data.speciesMoves === "object" ? data.speciesMoves : {}) as Record<string, CrowdSpeciesMoveEntry>
    };
    CROWD_META_MEMORY_CACHE.set(cacheKey, snap);
    CROWD_META_MEMORY_CACHE.set(`${normLeague}|all`, snap);
    try {
      if (typeof localStorage !== "undefined") {
        const existingRaw = localStorage.getItem(CROWD_ELO_META_CACHE_STORAGE_KEY);
        const root = existingRaw ? (JSON.parse(existingRaw) as Record<string, CrowdEloMetaSnapshotWeb>) : {};
        root[cacheKey] = snap;
        root[`${normLeague}|all`] = snap;
        localStorage.setItem(CROWD_ELO_META_CACHE_STORAGE_KEY, JSON.stringify(root));
      }
    } catch {}
    ANTI_META_RESULT_CACHE.clear();
    return snap;
  } catch {
    return getCachedCrowdEloMetaForLeague(normLeague, userElo);
  }
}

export function resolveBlendedSpeciesMoveset(
  oppName: string,
  league: string,
  seasonLogs?: Array<{
    timestampMs: number;
    league: string;
    userElo?: number | null;
    oppObservedMoves?: OpponentObservedMovesInput[];
  }>,
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null,
  userElo?: number | null
): BlendedSpeciesMovesetProfileWeb {
  const normLeague = normalizeLeagueName(league);
  const rec = getRecommendedMovesForPokemon(oppName, normLeague);
  const canonicalSpecies = rec?.name || oppName.trim();
  const stdFast = (rec?.fastMove || "").trim();
  const stdC1 = (rec?.chargedMove1 || "").trim();
  const stdC2 = (rec?.chargedMove2 || "").trim();
  const plusMove = (resolveMegaPlusMove(canonicalSpecies, normLeague) || "").trim();

  const dbEntry = POKEMON_DATABASE[canonicalSpecies] || findPokemonByName(canonicalSpecies);
  const legalPool = getAvailableMovePoolForPokemon(dbEntry || canonicalSpecies, normLeague);
  const legalFastCanon = new Map<string, string>();
  legalPool.fastMoves.forEach((fm) => {
    const clean = fm.name.trim();
    if (clean && clean.toLowerCase() !== "struggle") {
      legalFastCanon.set(clean.toLowerCase(), clean);
    }
  });
  const legalChargedCanon = new Map<string, string>();
  legalPool.chargedMoves.forEach((cm) => {
    const clean = cm.name.trim();
    if (
      clean &&
      !clean.endsWith("+") &&
      clean.toLowerCase() !== "struggle" &&
      clean.toLowerCase() !== "frustration"
    ) {
      legalChargedCanon.set(clean.toLowerCase(), clean);
    }
  });
  if (stdFast) legalFastCanon.set(stdFast.toLowerCase(), stdFast);
  if (stdC1 && !stdC1.endsWith("+")) legalChargedCanon.set(stdC1.toLowerCase(), stdC1);
  if (stdC2 && !stdC2.endsWith("+")) legalChargedCanon.set(stdC2.toLowerCase(), stdC2);

  // 1. PvPoke Baseline Dirichlet Prior (matches Android resolveBlendedSpeciesMovesetStatic)
  const fastWeights = new Map<string, number>();
  const chargedWeights = new Map<string, number>();
  for (const [, canonF] of legalFastCanon.entries()) {
    fastWeights.set(canonF, canonF.toLowerCase() === stdFast.toLowerCase() ? 3.0 : 0.20);
  }
  for (const [, canonC] of legalChargedCanon.entries()) {
    const isStd =
      (stdC1 && canonC.toLowerCase() === stdC1.toLowerCase()) ||
      (stdC2 && canonC.toLowerCase() === stdC2.toLowerCase());
    chargedWeights.set(canonC, isStd ? 3.5 : 0.25);
  }
  if (stdFast && !fastWeights.has(stdFast)) fastWeights.set(stdFast, 3.0);
  if (stdC1 && !chargedWeights.has(stdC1)) chargedWeights.set(stdC1, 3.5);
  if (stdC2 && stdC2.toLowerCase() !== stdC1.toLowerCase() && !chargedWeights.has(stdC2)) {
    chargedWeights.set(stdC2, 3.5);
  }

  // 2. Personal Logs across ALL ELO bands, weighted by recency & proximity to current ELO
  let lambda = 0.05;
  try {
    if (typeof localStorage !== "undefined") {
      const k = isBattleFrontierLeague(normLeague)
        ? "gbl_show6_recency_decay_lambda"
        : "gbl_meta_recency_decay_lambda";
      const raw = localStorage.getItem(k);
      if (raw !== null && raw.trim() !== "") {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 0.25) {
          lambda = parsed;
        }
      }
    }
  } catch {}

  const targetElo = sanitizeUserEloWeb(userElo !== undefined ? userElo : getCurrentUserEloWeb());
  const targetLower = canonicalSpecies.toLowerCase();
  const oppTrimLower = oppName.trim().toLowerCase();
  const targetBase = extractBaseSpeciesKey(canonicalSpecies).toLowerCase();
  const targetIsShadow = targetLower.includes("shadow");

  const matchingPersonal = (seasonLogs || [])
    .filter(
      (entry) =>
        normalizeLeagueName(entry.league || "") === normLeague &&
        Array.isArray(entry.oppObservedMoves) &&
        entry.oppObservedMoves.length > 0
    )
    .sort((a, b) => b.timestampMs - a.timestampMs);

  matchingPersonal.forEach((entry, idx) => {
    const recW = Math.exp(-lambda * idx);
    const entryElo = sanitizeUserEloWeb(entry.userElo ?? null);
    const eloW =
      targetElo === null
        ? 1.0
        : entryElo !== null
        ? Math.max(0.25, Math.exp(-Math.pow((entryElo - targetElo) / 225.0, 2)))
        : 0.60;
    const obsW = 1.6 * recW * eloW;

    for (const obs of entry.oppObservedMoves || []) {
      const obsName = (obs?.species || "").trim();
      if (!obsName) continue;
      const obsCanon = getRecommendedMovesForPokemon(obsName, normLeague)?.name || obsName;
      const obsLower = obsName.toLowerCase();
      const obsCanonLower = obsCanon.toLowerCase();
      const sameExact =
        obsLower === targetLower ||
        obsCanonLower === targetLower ||
        obsLower === oppTrimLower;
      const sameBase =
        extractBaseSpeciesKey(obsCanon).toLowerCase() === targetBase &&
        obsCanonLower.includes("shadow") === targetIsShadow;
      if (!sameExact && !sameBase) continue;

      const st = (obs.fastStatus || "").trim().toUpperCase();
      const fm = (obs.fastMove || "").trim();
      if (
        fm &&
        fm.toUpperCase() !== "UNKNOWN" &&
        (st === "CONFIRMED_STD" || st === "CONFIRMED_NONSTD" || st.startsWith("CONFIRMED"))
      ) {
        const canonF = legalFastCanon.get(fm.toLowerCase()) || fm;
        fastWeights.set(canonF, (fastWeights.get(canonF) || 0) + obsW);
      }
      if (Array.isArray(obs.chargedMoves)) {
        const seenCm = new Set<string>();
        for (const rawCm of obs.chargedMoves) {
          const cm = (rawCm || "").trim();
          const cmLower = cm.toLowerCase();
          if (!cm || cm.endsWith("+") || seenCm.has(cmLower)) continue;
          if (plusMove && cmLower === plusMove.toLowerCase()) continue;
          seenCm.add(cmLower);
          const canonC = legalChargedCanon.get(cmLower) || cm;
          chargedWeights.set(canonC, (chargedWeights.get(canonC) || 0) + obsW);
        }
      }
    }
  });

  // 3. SilphScope D1 Crowd ELO Telemetry (NEVER includes GO Battle Log)
  const crowdSnap =
    crowdSnapshot !== undefined ? crowdSnapshot : getCachedCrowdEloMetaForLeague(normLeague, targetElo);
  if (crowdSnap?.speciesMoves) {
    const crowdEntry =
      crowdSnap.speciesMoves[canonicalSpecies] ||
      Object.entries(crowdSnap.speciesMoves).find(([k]) => {
        const kl = k.trim().toLowerCase();
        if (kl === targetLower || kl === oppTrimLower) return true;
        return (
          extractBaseSpeciesKey(k).toLowerCase() === targetBase &&
          kl.includes("shadow") === targetIsShadow
        );
      })?.[1];
    if (crowdEntry) {
      const fastTotal = Number(crowdEntry.fastTotalWeight) || 0;
      if (fastTotal > 0 && crowdEntry.fast) {
        const cStrengthF = Math.min(7.5, fastTotal * 0.55);
        for (const [fm, rawW] of Object.entries(crowdEntry.fast)) {
          const w = Number(rawW) || 0;
          if (w <= 0) continue;
          const s = Math.min(1, Math.max(0, w / fastTotal));
          const canonF = legalFastCanon.get(fm.trim().toLowerCase()) || fm.trim();
          fastWeights.set(canonF, (fastWeights.get(canonF) || 0) + cStrengthF * s);
        }
      }
      const cTotal = Number(crowdEntry.chargedTotalWeight) || 0;
      if (cTotal > 0 && crowdEntry.charged) {
        const cStrengthC = Math.min(13.0, cTotal * 0.55);
        for (const [cm, rawW] of Object.entries(crowdEntry.charged)) {
          const cleanCm = cm.trim();
          const w = Number(rawW) || 0;
          if (!cleanCm || cleanCm.endsWith("+") || w <= 0) continue;
          if (plusMove && cleanCm.toLowerCase() === plusMove.toLowerCase()) continue;
          const s = Math.min(1, Math.max(0, w / cTotal));
          const canonC = legalChargedCanon.get(cleanCm.toLowerCase()) || cleanCm;
          chargedWeights.set(canonC, (chargedWeights.get(canonC) || 0) + cStrengthC * s * 0.5);
        }
      }
    }
  }

  const fastSum = Array.from(fastWeights.values()).reduce((acc, v) => acc + v, 0) || 1;
  const chargedSum = Array.from(chargedWeights.values()).reduce((acc, v) => acc + v, 0) || 1;
  const normFastSorted = Array.from(fastWeights.entries())
    .map(([m, w]) => [m, w / fastSum] as [string, number])
    .sort((a, b) => b[1] - a[1]);
  const normChargedSorted = Array.from(chargedWeights.entries())
    .map(([m, w]) => [m, w / chargedSum] as [string, number])
    .sort((a, b) => b[1] - a[1]);

  const primaryFast = normFastSorted[0]?.[0] || stdFast;
  const primaryC1 = normChargedSorted[0]?.[0] || stdC1;
  const primaryC2 =
    normChargedSorted[1]?.[0] ||
    (stdC2 && stdC2.toLowerCase() !== primaryC1.toLowerCase() ? stdC2 : primaryC1);

  const altFastCand =
    normFastSorted[1] && normFastSorted[1][1] >= 0.16 ? normFastSorted[1] : undefined;
  const altChargedCand =
    normChargedSorted[2] && normChargedSorted[2][1] >= 0.15 ? normChargedSorted[2] : undefined;

  const hasAlt = Boolean(altFastCand || altChargedCand);
  const altShare = hasAlt
    ? Math.min(0.40, Math.max(altFastCand?.[1] || 0, (altChargedCand?.[1] || 0) * 1.4))
    : 0;

  return {
    species: canonicalSpecies,
    primaryFastMove: primaryFast,
    primaryCharged1: primaryC1,
    primaryCharged2: primaryC2,
    fastMoveWeights: Object.fromEntries(normFastSorted),
    chargedMoveWeights: Object.fromEntries(normChargedSorted),
    orderedFastMoves: normFastSorted.map(([m]) => m),
    orderedChargedMoves: normChargedSorted.map(([m]) => m),
    altComboFastMove: hasAlt ? (altFastCand ? altFastCand[0] : primaryFast) : primaryFast,
    altComboCharged1: primaryC1,
    altComboCharged2: hasAlt ? (altChargedCand ? altChargedCand[0] : primaryC2) : primaryC2,
    altComboShare: altShare
  };
}

export interface BattleFrontierUsageEntry {
  rank: number;
  name: string;
  baseName: string;
  usagePct: number;
  shadowSharePct: number;
}

export interface BattleFrontierCoreEntry {
  rank: number;
  monA: string;
  monB: string;
  usagePct: number;
}

export const DEFAULT_BF_USAGE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1PD_1CVCMvD1WuubJCHHrS2HKSoECZgscZuiKF07XidM/edit?gid=466174368#gid=466174368";

export const DEFAULT_BF_CORES_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/14P0XFd8uTgdMMieYB_4n2-2cRY057qeh9J5yG85JHtg/edit?gid=94099054#gid=94099054";

export const BF_USAGE_URL_STORAGE_KEY = "silphscope_bf_usage_sheet_url_v1";
export const BF_CORES_URL_STORAGE_KEY = "silphscope_bf_cores_sheet_url_v1";
export const BF_USAGE_DATA_STORAGE_KEY = "silphscope_bf_usage_data_v2";
export const BF_CORES_DATA_STORAGE_KEY = "silphscope_bf_cores_data_v2";
export const SHOW6_USAGE_WEIGHT_STORAGE_KEY = "silphscope_show6_usage_weight_pct_v1";

export function getSavedBfUsageSheetUrl(): string {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(BF_USAGE_URL_STORAGE_KEY) || DEFAULT_BF_USAGE_SHEET_URL;
    }
  } catch {
    // ignore
  }
  return DEFAULT_BF_USAGE_SHEET_URL;
}

export function setSavedBfUsageSheetUrl(url: string): string {
  const clean = (url || "").trim() || DEFAULT_BF_USAGE_SHEET_URL;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(BF_USAGE_URL_STORAGE_KEY, clean);
    }
  } catch {
    // ignore
  }
  return clean;
}

export function getSavedBfCoresSheetUrl(): string {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(BF_CORES_URL_STORAGE_KEY) || DEFAULT_BF_CORES_SHEET_URL;
    }
  } catch {
    // ignore
  }
  return DEFAULT_BF_CORES_SHEET_URL;
}

export function setSavedBfCoresSheetUrl(url: string): string {
  const clean = (url || "").trim() || DEFAULT_BF_CORES_SHEET_URL;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(BF_CORES_URL_STORAGE_KEY, clean);
    }
  } catch {
    // ignore
  }
  return clean;
}

/**
 * Returns the Show 6 weighting slider balance (0..100%) for Imported Usage & Cores vs. straight PvPoke Rankings.
 * Default is 65% Imported Usage & Cores / 35% PvPoke Rankings.
 */
export function getShow6UsageAndCoreWeightPct(): number {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(SHOW6_USAGE_WEIGHT_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) return Math.max(0, Math.min(100, Math.round(parsed)));
      }
    }
  } catch {
    // ignore
  }
  return 65;
}

export function setShow6UsageAndCoreWeightPct(pct: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SHOW6_USAGE_WEIGHT_STORAGE_KEY, String(clamped));
    }
  } catch {
    // ignore
  }
  return clamped;
}

export function toGoogleSheetCsvUrl(rawUrl: string, fallbackGid: string = "0"): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  if (trimmed.includes("/export?format=csv")) return trimmed;
  const docMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!docMatch) return trimmed;
  const docId = docMatch[1];
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : fallbackGid;
  return `https://docs.google.com/spreadsheets/d/${docId}/export?format=csv&gid=${gid}`;
}

export const DEFAULT_BATTLE_FRONTIER_USAGE: Record<string, BattleFrontierUsageEntry[]> = {
  "GREAT LEAGUE": [
    { rank: 1, name: "Florges", baseName: "Florges", usagePct: 47.43, shadowSharePct: 0 },
    { rank: 2, name: "Shadow Sableye", baseName: "Sableye", usagePct: 37.3, shadowSharePct: 96.12 },
    { rank: 3, name: "Melmetal", baseName: "Melmetal", usagePct: 37.14, shadowSharePct: 0 },
    { rank: 4, name: "Shadow Quagsire", baseName: "Quagsire", usagePct: 36.5, shadowSharePct: 73.13 },
    { rank: 5, name: "Corsola (Galarian)", baseName: "Corsola (Galarian)", usagePct: 31.51, shadowSharePct: 0 },
    { rank: 6, name: "Corviknight", baseName: "Corviknight", usagePct: 30.55, shadowSharePct: 0 },
    { rank: 7, name: "Clodsire", baseName: "Clodsire", usagePct: 29.58, shadowSharePct: 0 },
    { rank: 8, name: "Dunsparce", baseName: "Dunsparce", usagePct: 28.46, shadowSharePct: 0 },
    { rank: 9, name: "Altaria", baseName: "Altaria", usagePct: 27.01, shadowSharePct: 1.19 },
    { rank: 10, name: "Stunfisk", baseName: "Stunfisk", usagePct: 25.08, shadowSharePct: 0 },
    { rank: 11, name: "Shadow Ninetales", baseName: "Ninetales", usagePct: 23.95, shadowSharePct: 84.56 },
    { rank: 12, name: "Cramorant", baseName: "Cramorant", usagePct: 22.67, shadowSharePct: 0 },
    { rank: 13, name: "Charjabug", baseName: "Charjabug", usagePct: 18.81, shadowSharePct: 0.85 },
    { rank: 14, name: "Araquanid", baseName: "Araquanid", usagePct: 17.36, shadowSharePct: 0.93 },
    { rank: 15, name: "Vigoroth", baseName: "Vigoroth", usagePct: 15.59, shadowSharePct: 4.12 },
    { rank: 16, name: "Tinkaton", baseName: "Tinkaton", usagePct: 14.31, shadowSharePct: 0 },
    { rank: 17, name: "Electrode (Hisuian)", baseName: "Electrode (Hisuian)", usagePct: 11.9, shadowSharePct: 0 },
    { rank: 18, name: "Thievul", baseName: "Thievul", usagePct: 11.74, shadowSharePct: 0 },
    { rank: 19, name: "Shadow Ninetales (Alolan)", baseName: "Ninetales (Alolan)", usagePct: 11.25, shadowSharePct: 88.57 },
    { rank: 20, name: "Shadow Hydreigon", baseName: "Hydreigon", usagePct: 9.65, shadowSharePct: 100 },
    { rank: 21, name: "Empoleon", baseName: "Empoleon", usagePct: 8.84, shadowSharePct: 10.91 },
    { rank: 22, name: "Jumpluff", baseName: "Jumpluff", usagePct: 8.68, shadowSharePct: 12.96 },
    { rank: 23, name: "Shadow Ursaluna", baseName: "Ursaluna", usagePct: 5.47, shadowSharePct: 94.12 },
    { rank: 24, name: "Fearow", baseName: "Fearow", usagePct: 5.31, shadowSharePct: 0 },
    { rank: 25, name: "Jellicent", baseName: "Jellicent", usagePct: 5.14, shadowSharePct: 0 },
    { rank: 26, name: "Shadow Forretress", baseName: "Forretress", usagePct: 3.86, shadowSharePct: 66.67 },
    { rank: 27, name: "Azumarill", baseName: "Azumarill", usagePct: 3.7, shadowSharePct: 0 },
    { rank: 28, name: "Shadow Kingdra", baseName: "Kingdra", usagePct: 3.7, shadowSharePct: 82.61 },
    { rank: 29, name: "Lanturn", baseName: "Lanturn", usagePct: 3.7, shadowSharePct: 0 },
    { rank: 30, name: "Cradily", baseName: "Cradily", usagePct: 3.54, shadowSharePct: 0 },
    { rank: 31, name: "Rillaboom", baseName: "Rillaboom", usagePct: 3.05, shadowSharePct: 0 },
    { rank: 32, name: "Shadow Annihilape", baseName: "Annihilape", usagePct: 2.73, shadowSharePct: 58.82 },
    { rank: 33, name: "Feraligatr", baseName: "Feraligatr", usagePct: 2.73, shadowSharePct: 35.29 },
    { rank: 34, name: "Marowak", baseName: "Marowak", usagePct: 2.73, shadowSharePct: 47.06 },
    { rank: 35, name: "Shadow Hippowdon", baseName: "Hippowdon", usagePct: 2.41, shadowSharePct: 80 },
    { rank: 36, name: "Politoed", baseName: "Politoed", usagePct: 2.09, shadowSharePct: 7.69 },
    { rank: 37, name: "Guzzlord", baseName: "Guzzlord", usagePct: 1.77, shadowSharePct: 0 },
    { rank: 38, name: "Morpeko", baseName: "Morpeko", usagePct: 1.61, shadowSharePct: 0 },
    { rank: 39, name: "Shadow Pangoro", baseName: "Pangoro", usagePct: 1.61, shadowSharePct: 50 },
    { rank: 40, name: "Shadow Greninja", baseName: "Greninja", usagePct: 1.45, shadowSharePct: 100 },
    { rank: 41, name: "Medicham", baseName: "Medicham", usagePct: 1.45, shadowSharePct: 0 },
    { rank: 42, name: "Diggersby", baseName: "Diggersby", usagePct: 1.29, shadowSharePct: 0 },
    { rank: 43, name: "Dondozo", baseName: "Dondozo", usagePct: 1.29, shadowSharePct: 0 },
    { rank: 44, name: "Furret", baseName: "Furret", usagePct: 1.29, shadowSharePct: 0 },
    { rank: 45, name: "Shadow Houndoom", baseName: "Houndoom", usagePct: 1.29, shadowSharePct: 100 },
    { rank: 46, name: "Malamar", baseName: "Malamar", usagePct: 1.29, shadowSharePct: 0 },
    { rank: 47, name: "Talonflame", baseName: "Talonflame", usagePct: 1.29, shadowSharePct: 25 },
    { rank: 48, name: "Dusclops", baseName: "Dusclops", usagePct: 1.13, shadowSharePct: 14.29 },
    { rank: 49, name: "Togetic", baseName: "Togetic", usagePct: 1.13, shadowSharePct: 0 },
    { rank: 50, name: "Shadow Drapion", baseName: "Drapion", usagePct: 0.96, shadowSharePct: 100 },
    { rank: 51, name: "Shadow Snorlax", baseName: "Snorlax", usagePct: 0.96, shadowSharePct: 66.67 },
    { rank: 52, name: "Umbreon", baseName: "Umbreon", usagePct: 0.96, shadowSharePct: 0 },
    { rank: 53, name: "Deoxys (Defense)", baseName: "Deoxys (Defense)", usagePct: 0.8, shadowSharePct: 0 },
    { rank: 54, name: "Sandslash (Alolan)", baseName: "Sandslash (Alolan)", usagePct: 0.8, shadowSharePct: 40 },
    { rank: 55, name: "Toxapex", baseName: "Toxapex", usagePct: 0.8, shadowSharePct: 0 },
    { rank: 56, name: "Blastoise", baseName: "Blastoise", usagePct: 0.64, shadowSharePct: 0 },
    { rank: 57, name: "Shadow Dusknoir", baseName: "Dusknoir", usagePct: 0.64, shadowSharePct: 75 },
    { rank: 58, name: "Shadow Golisopod", baseName: "Golisopod", usagePct: 0.64, shadowSharePct: 75 },
    { rank: 59, name: "Mantine", baseName: "Mantine", usagePct: 0.64, shadowSharePct: 0 },
    { rank: 60, name: "Shadow Marowak (Alolan)", baseName: "Marowak (Alolan)", usagePct: 0.64, shadowSharePct: 75 },
    { rank: 61, name: "Shadow Persian", baseName: "Persian", usagePct: 0.64, shadowSharePct: 75 },
    { rank: 62, name: "Piloswine", baseName: "Piloswine", usagePct: 0.64, shadowSharePct: 0 },
    { rank: 63, name: "Shadow Sealeo", baseName: "Sealeo", usagePct: 0.64, shadowSharePct: 50 },
    { rank: 64, name: "Shadow Blaziken", baseName: "Blaziken", usagePct: 0.48, shadowSharePct: 100 },
    { rank: 65, name: "Clefable", baseName: "Clefable", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 66, name: "Shadow Dragonite", baseName: "Dragonite", usagePct: 0.48, shadowSharePct: 66.67 },
    { rank: 67, name: "Gastrodon", baseName: "Gastrodon", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 68, name: "Goodra", baseName: "Goodra", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 69, name: "Gourgeist", baseName: "Gourgeist", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 70, name: "Lickilicky", baseName: "Lickilicky", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 71, name: "Lickitung", baseName: "Lickitung", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 72, name: "Spidops", baseName: "Spidops", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 73, name: "Swampert", baseName: "Swampert", usagePct: 0.48, shadowSharePct: 33.33 },
    { rank: 74, name: "Shadow Teddiursa", baseName: "Teddiursa", usagePct: 0.48, shadowSharePct: 100 },
    { rank: 75, name: "Shadow Weezing (Galarian)", baseName: "Weezing (Galarian)", usagePct: 0.48, shadowSharePct: 100 },
    { rank: 76, name: "Zweilous", baseName: "Zweilous", usagePct: 0.48, shadowSharePct: 33.33 },
    { rank: 77, name: "Aegislash (Shield)", baseName: "Aegislash (Shield)", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 78, name: "Carbink", baseName: "Carbink", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 79, name: "Dewgong", baseName: "Dewgong", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 80, name: "Froslass", baseName: "Froslass", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 81, name: "Shadow Golurk", baseName: "Golurk", usagePct: 0.32, shadowSharePct: 100 },
    { rank: 82, name: "Regidrago", baseName: "Regidrago", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 83, name: "Shadow Samurott", baseName: "Samurott", usagePct: 0.32, shadowSharePct: 100 },
    { rank: 84, name: "Seaking", baseName: "Seaking", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 85, name: "Stunfisk (Galarian)", baseName: "Stunfisk (Galarian)", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 86, name: "Tentacruel", baseName: "Tentacruel", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 87, name: "Toedscruel", baseName: "Toedscruel", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 88, name: "Shadow Toucannon", baseName: "Toucannon", usagePct: 0.32, shadowSharePct: 100 },
    { rank: 89, name: "Turtonator", baseName: "Turtonator", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 90, name: "Shadow Victreebel", baseName: "Victreebel", usagePct: 0.32, shadowSharePct: 100 },
    { rank: 91, name: "Articuno", baseName: "Articuno", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 92, name: "Articuno (Galarian)", baseName: "Articuno (Galarian)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 93, name: "Bastiodon", baseName: "Bastiodon", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 94, name: "Bulbasaur", baseName: "Bulbasaur", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 95, name: "Shadow Camerupt", baseName: "Camerupt", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 96, name: "Cetitan", baseName: "Cetitan", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 97, name: "Charmander", baseName: "Charmander", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 98, name: "Chesnaught", baseName: "Chesnaught", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 99, name: "Cresselia", baseName: "Cresselia", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 100, name: "Dragonair", baseName: "Dragonair", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 101, name: "Shadow Drilbur", baseName: "Drilbur", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 102, name: "Farfetch'd (Galarian)", baseName: "Farfetch'd (Galarian)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 103, name: "Hakamo-o", baseName: "Hakamo-o", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 104, name: "Shadow Hariyama", baseName: "Hariyama", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 105, name: "Kommo-o", baseName: "Kommo-o", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 106, name: "Lapras", baseName: "Lapras", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 107, name: "Lopunny", baseName: "Lopunny", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 108, name: "Mandibuzz", baseName: "Mandibuzz", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 109, name: "Shadow Mightyena", baseName: "Mightyena", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 110, name: "Oinkologne (Female)", baseName: "Oinkologne (Female)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 111, name: "Oranguru", baseName: "Oranguru", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 112, name: "Pachirisu", baseName: "Pachirisu", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 113, name: "Primarina", baseName: "Primarina", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 114, name: "Primeape", baseName: "Primeape", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 115, name: "Seismitoad", baseName: "Seismitoad", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 116, name: "Shadow Shelgon", baseName: "Shelgon", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 117, name: "Swalot", baseName: "Swalot", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 118, name: "Throh", baseName: "Throh", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 119, name: "Togekiss", baseName: "Togekiss", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 120, name: "Torkoal", baseName: "Torkoal", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 121, name: "Shadow Typhlosion", baseName: "Typhlosion", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 122, name: "Voltorb (Hisuian)", baseName: "Voltorb (Hisuian)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 123, name: "Shadow Walrein", baseName: "Walrein", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 124, name: "Wigglytuff", baseName: "Wigglytuff", usagePct: 0.16, shadowSharePct: 0 }
  ],
  "Battle Frontier (Cauldron)": [
    { rank: 1, name: "Greedent", baseName: "Greedent", usagePct: 52.58, shadowSharePct: 0 },
    { rank: 2, name: "Muk (Alolan)", baseName: "Muk (Alolan)", usagePct: 52.26, shadowSharePct: 34.26 },
    { rank: 3, name: "Ursaluna", baseName: "Ursaluna", usagePct: 50.32, shadowSharePct: 34.29 },
    { rank: 4, name: "Weezing (Galarian)", baseName: "Weezing (Galarian)", usagePct: 45, shadowSharePct: 10.75 },
    { rank: 5, name: "Jellicent", baseName: "Jellicent", usagePct: 40.32, shadowSharePct: 0 },
    { rank: 6, name: "Talonflame", baseName: "Talonflame", usagePct: 34.52, shadowSharePct: 0.47 },
    { rank: 7, name: "Clefable", baseName: "Clefable", usagePct: 31.77, shadowSharePct: 0 },
    { rank: 8, name: "Greninja", baseName: "Greninja", usagePct: 31.77, shadowSharePct: 12.69 },
    { rank: 9, name: "Giratina (Altered)", baseName: "Giratina (Altered)", usagePct: 24.52, shadowSharePct: 5.92 },
    { rank: 10, name: "Moltres (Galarian)", baseName: "Moltres (Galarian)", usagePct: 21.29, shadowSharePct: 0 },
    { rank: 11, name: "Samurott", baseName: "Samurott", usagePct: 21.29, shadowSharePct: 25.76 },
    { rank: 12, name: "Seaking", baseName: "Seaking", usagePct: 20.32, shadowSharePct: 0 },
    { rank: 13, name: "Shadow Drapion", baseName: "Drapion", usagePct: 19.19, shadowSharePct: 84.03 },
    { rank: 14, name: "Crobat", baseName: "Crobat", usagePct: 18.06, shadowSharePct: 49.11 },
    { rank: 15, name: "Dragalge", baseName: "Dragalge", usagePct: 17.74, shadowSharePct: 0 },
    { rank: 16, name: "Shadow Dusknoir", baseName: "Dusknoir", usagePct: 12.74, shadowSharePct: 87.34 },
    { rank: 17, name: "Togekiss", baseName: "Togekiss", usagePct: 9.68, shadowSharePct: 0 },
    { rank: 18, name: "Florges", baseName: "Florges", usagePct: 7.26, shadowSharePct: 0 },
    { rank: 19, name: "Rapidash", baseName: "Rapidash", usagePct: 6.94, shadowSharePct: 6.98 },
    { rank: 20, name: "Shadow Scizor", baseName: "Scizor", usagePct: 5.81, shadowSharePct: 97.22 },
    { rank: 21, name: "Aromatisse", baseName: "Aromatisse", usagePct: 5, shadowSharePct: 0 },
    { rank: 22, name: "Doublade", baseName: "Doublade", usagePct: 5, shadowSharePct: 0 },
    { rank: 23, name: "Genesect", baseName: "Genesect", usagePct: 5, shadowSharePct: 0 },
    { rank: 24, name: "Shadow Nidoking", baseName: "Nidoking", usagePct: 4.68, shadowSharePct: 72.41 },
    { rank: 25, name: "Audino (Mega)", baseName: "Audino (Mega)", usagePct: 4.52, shadowSharePct: 0 },
    { rank: 26, name: "Primarina", baseName: "Primarina", usagePct: 4.19, shadowSharePct: 0 },
    { rank: 27, name: "Sandslash", baseName: "Sandslash", usagePct: 4.19, shadowSharePct: 7.69 },
    { rank: 28, name: "Golisopod", baseName: "Golisopod", usagePct: 4.03, shadowSharePct: 4 },
    { rank: 29, name: "Ninetales", baseName: "Ninetales", usagePct: 4.03, shadowSharePct: 40 },
    { rank: 30, name: "Malamar (Mega)", baseName: "Malamar (Mega)", usagePct: 3.71, shadowSharePct: 0 },
    { rank: 31, name: "Shadow Ninetales (Alolan)", baseName: "Ninetales (Alolan)", usagePct: 2.9, shadowSharePct: 61.11 },
    { rank: 32, name: "Turtonator", baseName: "Turtonator", usagePct: 2.58, shadowSharePct: 0 },
    { rank: 33, name: "Clodsire", baseName: "Clodsire", usagePct: 2.26, shadowSharePct: 0 },
    { rank: 34, name: "Overqwil", baseName: "Overqwil", usagePct: 2.1, shadowSharePct: 0 },
    { rank: 35, name: "Malamar", baseName: "Malamar", usagePct: 1.94, shadowSharePct: 33.33 },
    { rank: 36, name: "Runerigus", baseName: "Runerigus", usagePct: 1.94, shadowSharePct: 0 },
    { rank: 37, name: "Galvantula", baseName: "Galvantula", usagePct: 1.77, shadowSharePct: 18.18 },
    { rank: 38, name: "Pangoro", baseName: "Pangoro", usagePct: 1.77, shadowSharePct: 27.27 },
    { rank: 39, name: "Annihilape", baseName: "Annihilape", usagePct: 1.45, shadowSharePct: 33.33 },
    { rank: 40, name: "Tapu Fini", baseName: "Tapu Fini", usagePct: 1.45, shadowSharePct: 0 },
    { rank: 41, name: "Toxtricity", baseName: "Toxtricity", usagePct: 1.45, shadowSharePct: 0 },
    { rank: 42, name: "Grafaiai", baseName: "Grafaiai", usagePct: 1.13, shadowSharePct: 0 },
    { rank: 43, name: "Drifblim", baseName: "Drifblim", usagePct: 0.97, shadowSharePct: 16.67 },
    { rank: 44, name: "Shadow Typhlosion", baseName: "Typhlosion", usagePct: 0.97, shadowSharePct: 50 },
    { rank: 45, name: "Shadow Golurk", baseName: "Golurk", usagePct: 0.65, shadowSharePct: 75 },
    { rank: 46, name: "Charizard", baseName: "Charizard", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 47, name: "Shadow Hydreigon", baseName: "Hydreigon", usagePct: 0.48, shadowSharePct: 100 },
    { rank: 48, name: "Mandibuzz", baseName: "Mandibuzz", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 49, name: "Muk", baseName: "Muk", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 50, name: "Samurott (Hisuian)", baseName: "Samurott (Hisuian)", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 51, name: "Skeledirge", baseName: "Skeledirge", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 52, name: "Toxicroak", baseName: "Toxicroak", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 53, name: "Umbreon", baseName: "Umbreon", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 54, name: "Beedrill (Mega)", baseName: "Beedrill (Mega)", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 55, name: "Bombirdier", baseName: "Bombirdier", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 56, name: "Shadow Victreebel", baseName: "Victreebel", usagePct: 0.32, shadowSharePct: 100 },
    { rank: 57, name: "Shadow Blaziken", baseName: "Blaziken", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 58, name: "Camerupt", baseName: "Camerupt", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 59, name: "Charizard (Mega X)", baseName: "Charizard (Mega X)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 60, name: "Cofagrigus", baseName: "Cofagrigus", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 61, name: "Diancie", baseName: "Diancie", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 62, name: "Gourgeist", baseName: "Gourgeist", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 63, name: "Krookodile", baseName: "Krookodile", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 64, name: "Morpeko", baseName: "Morpeko", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 65, name: "Shadow Qwilfish", baseName: "Qwilfish", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 66, name: "Scizor (Mega)", baseName: "Scizor (Mega)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 67, name: "Shadow Tyranitar", baseName: "Tyranitar", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 68, name: "Shadow Venusaur", baseName: "Venusaur", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 69, name: "Victreebel (Mega)", baseName: "Victreebel (Mega)", usagePct: 0.16, shadowSharePct: 0 }
  ],
  "Battle Frontier (Master)": [
    { rank: 1, name: "Zamazenta (Crowned)", baseName: "Zamazenta (Crowned)", usagePct: 29.28, shadowSharePct: 0 },
    { rank: 2, name: "Ursaluna", baseName: "Ursaluna", usagePct: 24.84, shadowSharePct: 15.89 },
    { rank: 3, name: "Dialga (Origin)", baseName: "Dialga (Origin)", usagePct: 24.01, shadowSharePct: 0 },
    { rank: 4, name: "Zacian (Crowned)", baseName: "Zacian (Crowned)", usagePct: 23.85, shadowSharePct: 0 },
    { rank: 5, name: "Reshiram", baseName: "Reshiram", usagePct: 23.68, shadowSharePct: 0.69 },
    { rank: 6, name: "Metagross", baseName: "Metagross", usagePct: 22.37, shadowSharePct: 1.47 },
    { rank: 7, name: "Groudon", baseName: "Groudon", usagePct: 20.56, shadowSharePct: 1.6 },
    { rank: 8, name: "Lugia", baseName: "Lugia", usagePct: 20.07, shadowSharePct: 2.46 },
    { rank: 9, name: "Lunala", baseName: "Lunala", usagePct: 19.74, shadowSharePct: 0 },
    { rank: 10, name: "Florges", baseName: "Florges", usagePct: 19.41, shadowSharePct: 0 },
    { rank: 11, name: "Necrozma (Dawn Wings)", baseName: "Necrozma (Dawn Wings)", usagePct: 19.08, shadowSharePct: 0 },
    { rank: 12, name: "Zygarde (Complete)", baseName: "Zygarde", usagePct: 18.59, shadowSharePct: 0 },
    { rank: 13, name: "Keldeo (Resolute)", baseName: "Keldeo (Resolute)", usagePct: 18.26, shadowSharePct: 0 },
    { rank: 14, name: "Eternatus", baseName: "Eternatus", usagePct: 16.78, shadowSharePct: 0 },
    { rank: 15, name: "Palkia", baseName: "Palkia", usagePct: 16.45, shadowSharePct: 15 },
    { rank: 16, name: "Xerneas", baseName: "Xerneas", usagePct: 15.62, shadowSharePct: 0 },
    { rank: 17, name: "Kyurem (White)", baseName: "Kyurem (White)", usagePct: 14.47, shadowSharePct: 0 },
    { rank: 18, name: "Palkia (Origin)", baseName: "Palkia (Origin)", usagePct: 13.98, shadowSharePct: 0 },
    { rank: 19, name: "Zekrom", baseName: "Zekrom", usagePct: 13.98, shadowSharePct: 2.35 },
    { rank: 20, name: "Blastoise (Mega)", baseName: "Blastoise (Mega)", usagePct: 12.83, shadowSharePct: 0 },
    { rank: 21, name: "Kyurem (Black)", baseName: "Kyurem (Black)", usagePct: 12.5, shadowSharePct: 0 },
    { rank: 22, name: "Kyogre", baseName: "Kyogre", usagePct: 12.17, shadowSharePct: 0 },
    { rank: 23, name: "Necrozma (Dusk Mane)", baseName: "Necrozma (Dusk Mane)", usagePct: 11.35, shadowSharePct: 0 },
    { rank: 24, name: "Melmetal", baseName: "Melmetal", usagePct: 11.18, shadowSharePct: 0 },
    { rank: 25, name: "Meloetta (Aria)", baseName: "Meloetta (Aria)", usagePct: 10.86, shadowSharePct: 0 },
    { rank: 26, name: "Yveltal", baseName: "Yveltal", usagePct: 9.87, shadowSharePct: 0 },
    { rank: 27, name: "Landorus (Therian)", baseName: "Landorus (Therian)", usagePct: 9.7, shadowSharePct: 0 },
    { rank: 28, name: "Aggron (Mega)", baseName: "Aggron (Mega)", usagePct: 9.54, shadowSharePct: 0 },
    { rank: 29, name: "Scizor (Mega)", baseName: "Scizor (Mega)", usagePct: 9.21, shadowSharePct: 0 },
    { rank: 30, name: "Marshadow", baseName: "Marshadow", usagePct: 8.88, shadowSharePct: 0 },
    { rank: 31, name: "Ho-Oh", baseName: "Ho-Oh", usagePct: 8.72, shadowSharePct: 3.77 },
    { rank: 32, name: "Gyarados", baseName: "Gyarados", usagePct: 7.89, shadowSharePct: 33.33 },
    { rank: 33, name: "Swampert (Mega)", baseName: "Swampert (Mega)", usagePct: 7.89, shadowSharePct: 0 },
    { rank: 34, name: "Latios (Mega)", baseName: "Latios (Mega)", usagePct: 7.73, shadowSharePct: 0 },
    { rank: 35, name: "Gardevoir (Mega)", baseName: "Gardevoir (Mega)", usagePct: 7.07, shadowSharePct: 0 },
    { rank: 36, name: "Charizard (Mega X)", baseName: "Charizard (Mega X)", usagePct: 6.74, shadowSharePct: 0 },
    { rank: 37, name: "Gengar (Mega)", baseName: "Gengar (Mega)", usagePct: 5.92, shadowSharePct: 0 },
    { rank: 38, name: "Rhyperior", baseName: "Rhyperior", usagePct: 5.26, shadowSharePct: 46.88 },
    { rank: 39, name: "Giratina (Altered)", baseName: "Giratina (Altered)", usagePct: 4.93, shadowSharePct: 6.67 },
    { rank: 40, name: "Gallade (Mega)", baseName: "Gallade (Mega)", usagePct: 4.77, shadowSharePct: 0 },
    { rank: 41, name: "Garchomp", baseName: "Garchomp", usagePct: 3.95, shadowSharePct: 41.67 },
    { rank: 42, name: "Latias (Mega)", baseName: "Latias (Mega)", usagePct: 3.95, shadowSharePct: 0 },
    { rank: 43, name: "Aerodactyl (Mega)", baseName: "Aerodactyl (Mega)", usagePct: 3.29, shadowSharePct: 0 },
    { rank: 44, name: "Mewtwo", baseName: "Mewtwo", usagePct: 2.8, shadowSharePct: 23.53 },
    { rank: 45, name: "Blaziken (Mega)", baseName: "Blaziken (Mega)", usagePct: 2.47, shadowSharePct: 0 },
    { rank: 46, name: "Houndoom (Mega)", baseName: "Houndoom (Mega)", usagePct: 2.14, shadowSharePct: 0 },
    { rank: 47, name: "Togekiss", baseName: "Togekiss", usagePct: 1.97, shadowSharePct: 0 },
    { rank: 48, name: "Urshifu (Single Strike)", baseName: "Urshifu (Single Strike)", usagePct: 1.48, shadowSharePct: 0 },
    { rank: 49, name: "Primarina", baseName: "Primarina", usagePct: 1.32, shadowSharePct: 0 },
    { rank: 50, name: "Tapu Lele", baseName: "Tapu Lele", usagePct: 1.32, shadowSharePct: 0 },
    { rank: 51, name: "Lucario (Mega)", baseName: "Lucario (Mega)", usagePct: 1.15, shadowSharePct: 0 },
    { rank: 52, name: "Staraptor (Mega)", baseName: "Staraptor (Mega)", usagePct: 1.15, shadowSharePct: 0 },
    { rank: 53, name: "Kingambit", baseName: "Kingambit", usagePct: 0.99, shadowSharePct: 0 },
    { rank: 54, name: "Mamoswine", baseName: "Mamoswine", usagePct: 0.99, shadowSharePct: 16.67 },
    { rank: 55, name: "Zacian (Hero)", baseName: "Zacian (Hero)", usagePct: 0.99, shadowSharePct: 0 },
    { rank: 56, name: "Gholdengo", baseName: "Gholdengo", usagePct: 0.66, shadowSharePct: 0 },
    { rank: 57, name: "Hydreigon", baseName: "Hydreigon", usagePct: 0.66, shadowSharePct: 25 },
    { rank: 58, name: "Solgaleo", baseName: "Solgaleo", usagePct: 0.66, shadowSharePct: 0 },
    { rank: 59, name: "Shadow Tyranitar", baseName: "Tyranitar", usagePct: 0.66, shadowSharePct: 50 },
    { rank: 60, name: "Alakazam (Mega)", baseName: "Alakazam (Mega)", usagePct: 0.49, shadowSharePct: 0 },
    { rank: 61, name: "Keldeo (Ordinary)", baseName: "Keldeo (Ordinary)", usagePct: 0.49, shadowSharePct: 0 },
    { rank: 62, name: "Snorlax", baseName: "Snorlax", usagePct: 0.49, shadowSharePct: 33.33 },
    { rank: 63, name: "Abomasnow (Mega)", baseName: "Abomasnow (Mega)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 64, name: "Ampharos (Mega)", baseName: "Ampharos (Mega)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 65, name: "Annihilape", baseName: "Annihilape", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 66, name: "Chandelure", baseName: "Chandelure", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 67, name: "Dragonite", baseName: "Dragonite", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 68, name: "Enamorus (Therian)", baseName: "Enamorus (Therian)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 69, name: "Giratina (Origin)", baseName: "Giratina (Origin)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 70, name: "Raichu (Mega Y)", baseName: "Raichu (Mega Y)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 71, name: "Slowbro (Mega)", baseName: "Slowbro (Mega)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 72, name: "Starmie (Mega)", baseName: "Starmie (Mega)", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 73, name: "Tapu Bulu", baseName: "Tapu Bulu", usagePct: 0.33, shadowSharePct: 0 },
    { rank: 74, name: "Baxcalibur", baseName: "Baxcalibur", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 75, name: "Shadow Darkrai", baseName: "Darkrai", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 76, name: "Shadow Dialga", baseName: "Dialga", usagePct: 0.16, shadowSharePct: 100 },
    { rank: 77, name: "Gardevoir", baseName: "Gardevoir", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 78, name: "Genesect", baseName: "Genesect", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 79, name: "Grimmsnarl", baseName: "Grimmsnarl", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 80, name: "Kangaskhan (Mega)", baseName: "Kangaskhan (Mega)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 81, name: "Kartana", baseName: "Kartana", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 82, name: "Kyurem", baseName: "Kyurem", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 83, name: "Moltres (Galarian)", baseName: "Moltres (Galarian)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 84, name: "Rillaboom", baseName: "Rillaboom", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 85, name: "Steelix (Mega)", baseName: "Steelix (Mega)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 86, name: "Zamazenta (Hero)", baseName: "Zamazenta (Hero)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 87, name: "Zarude", baseName: "Zarude", usagePct: 0.16, shadowSharePct: 0 }
  ],
  "Battle Frontier (Spectral)": [
    { rank: 1, name: "Golisopod", baseName: "Golisopod", usagePct: 80.6, shadowSharePct: 0 },
    { rank: 2, name: "Weezing (Galarian)", baseName: "Weezing (Galarian)", usagePct: 77.7, shadowSharePct: 0 },
    { rank: 3, name: "Cofagrigus", baseName: "Cofagrigus", usagePct: 49.11, shadowSharePct: 0 },
    { rank: 4, name: "Arctibax", baseName: "Arctibax", usagePct: 46.22, shadowSharePct: 0 },
    { rank: 5, name: "Charjabug", baseName: "Charjabug", usagePct: 44.61, shadowSharePct: 0 },
    { rank: 6, name: "Glalie", baseName: "Glalie", usagePct: 40.82, shadowSharePct: 0 },
    { rank: 7, name: "Hypno", baseName: "Hypno", usagePct: 35.99, shadowSharePct: 0 },
    { rank: 8, name: "Tentacruel", baseName: "Tentacruel", usagePct: 29.79, shadowSharePct: 0 },
    { rank: 9, name: "Skeledirge", baseName: "Skeledirge", usagePct: 19.81, shadowSharePct: 0 },
    { rank: 10, name: "Dewgong", baseName: "Dewgong", usagePct: 18.04, shadowSharePct: 0 },
    { rank: 11, name: "Grumpig", baseName: "Grumpig", usagePct: 16.26, shadowSharePct: 0 },
    { rank: 12, name: "Ninetales (Alolan)", baseName: "Ninetales (Alolan)", usagePct: 15.86, shadowSharePct: 0 },
    { rank: 13, name: "Starmie", baseName: "Starmie", usagePct: 14.17, shadowSharePct: 0 },
    { rank: 14, name: "Runerigus", baseName: "Runerigus", usagePct: 13.04, shadowSharePct: 0 },
    { rank: 15, name: "Piloswine", baseName: "Piloswine", usagePct: 11.59, shadowSharePct: 0 },
    { rank: 16, name: "Slowbro", baseName: "Slowbro", usagePct: 11.51, shadowSharePct: 0 },
    { rank: 17, name: "Qwilfish", baseName: "Qwilfish", usagePct: 9.02, shadowSharePct: 0 },
    { rank: 18, name: "Slowking (Galarian)", baseName: "Slowking (Galarian)", usagePct: 7.89, shadowSharePct: 0 },
    { rank: 19, name: "Arbok", baseName: "Arbok", usagePct: 7.81, shadowSharePct: 0 },
    { rank: 20, name: "Ledian", baseName: "Ledian", usagePct: 7, shadowSharePct: 0 },
    { rank: 21, name: "Amoonguss", baseName: "Amoonguss", usagePct: 5.31, shadowSharePct: 0 },
    { rank: 22, name: "Swalot", baseName: "Swalot", usagePct: 5.31, shadowSharePct: 0 },
    { rank: 23, name: "Dragalge", baseName: "Dragalge", usagePct: 5.23, shadowSharePct: 0 },
    { rank: 24, name: "Centiskorch", baseName: "Centiskorch", usagePct: 3.62, shadowSharePct: 0 },
    { rank: 25, name: "Baxcalibur", baseName: "Baxcalibur", usagePct: 3.14, shadowSharePct: 0 },
    { rank: 26, name: "Weezing", baseName: "Weezing", usagePct: 2.74, shadowSharePct: 0 },
    { rank: 27, name: "Avalugg", baseName: "Avalugg", usagePct: 2.01, shadowSharePct: 0 },
    { rank: 28, name: "Bruxish", baseName: "Bruxish", usagePct: 1.69, shadowSharePct: 0 },
    { rank: 29, name: "Raichu (Alolan)", baseName: "Raichu (Alolan)", usagePct: 1.29, shadowSharePct: 0 },
    { rank: 30, name: "Froslass", baseName: "Froslass", usagePct: 1.21, shadowSharePct: 0 },
    { rank: 31, name: "Wormadam (Sandy)", baseName: "Wormadam (Sandy)", usagePct: 1.21, shadowSharePct: 0 },
    { rank: 32, name: "Claydol", baseName: "Claydol", usagePct: 0.89, shadowSharePct: 0 },
    { rank: 33, name: "Medicham", baseName: "Medicham", usagePct: 0.81, shadowSharePct: 0 },
    { rank: 34, name: "Golbat", baseName: "Golbat", usagePct: 0.72, shadowSharePct: 0 },
    { rank: 35, name: "Nidoqueen", baseName: "Nidoqueen", usagePct: 0.64, shadowSharePct: 0 },
    { rank: 36, name: "Vanillish", baseName: "Vanillish", usagePct: 0.64, shadowSharePct: 0 },
    { rank: 37, name: "Ariados", baseName: "Ariados", usagePct: 0.56, shadowSharePct: 0 },
    { rank: 38, name: "Slowbro (Galarian)", baseName: "Slowbro (Galarian)", usagePct: 0.56, shadowSharePct: 0 },
    { rank: 39, name: "Abomasnow", baseName: "Abomasnow", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 40, name: "Drifblim", baseName: "Drifblim", usagePct: 0.48, shadowSharePct: 0 },
    { rank: 41, name: "Muk", baseName: "Muk", usagePct: 0.4, shadowSharePct: 0 },
    { rank: 42, name: "Cetitan", baseName: "Cetitan", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 43, name: "Gourgeist", baseName: "Gourgeist", usagePct: 0.32, shadowSharePct: 0 },
    { rank: 44, name: "Delphox", baseName: "Delphox", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 45, name: "Mamoswine", baseName: "Mamoswine", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 46, name: "Nidorina", baseName: "Nidorina", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 47, name: "Salazzle", baseName: "Salazzle", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 48, name: "Toxicroak", baseName: "Toxicroak", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 49, name: "Venomoth", baseName: "Venomoth", usagePct: 0.24, shadowSharePct: 0 },
    { rank: 50, name: "Castform (Snowy)", baseName: "Castform (Snowy)", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 51, name: "Grimer", baseName: "Grimer", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 52, name: "Heracross", baseName: "Heracross", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 53, name: "Lampent", baseName: "Lampent", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 54, name: "Smoochum", baseName: "Smoochum", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 55, name: "Swoobat", baseName: "Swoobat", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 56, name: "Trevenant", baseName: "Trevenant", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 57, name: "Venusaur", baseName: "Venusaur", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 58, name: "Victreebel", baseName: "Victreebel", usagePct: 0.16, shadowSharePct: 0 },
    { rank: 59, name: "Ceruledge", baseName: "Ceruledge", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 60, name: "Chimecho", baseName: "Chimecho", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 61, name: "Frigibax", baseName: "Frigibax", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 62, name: "Galvantula", baseName: "Galvantula", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 63, name: "Houndstone", baseName: "Houndstone", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 64, name: "Mismagius", baseName: "Mismagius", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 65, name: "Wobbuffet", baseName: "Wobbuffet", usagePct: 0.08, shadowSharePct: 0 },
    { rank: 66, name: "Xatu", baseName: "Xatu", usagePct: 0.08, shadowSharePct: 0 }
  ]
};

export const DEFAULT_BATTLE_FRONTIER_CORES: Record<string, BattleFrontierCoreEntry[]> = {
  "GREAT LEAGUE": [
    { rank: 1, monA: "Florges", monB: "Melmetal", usagePct: 21.32 },
    { rank: 2, monA: "Melmetal", monB: "Quagsire", usagePct: 19.9 },
    { rank: 3, monA: "Sableye", monB: "Florges", usagePct: 18.73 },
    { rank: 4, monA: "Florges", monB: "Quagsire", usagePct: 18.6 },
    { rank: 5, monA: "Melmetal", monB: "Altaria", usagePct: 16.93 },
    { rank: 6, monA: "Florges", monB: "Altaria", usagePct: 16.28 },
    { rank: 7, monA: "Florges", monB: "Corviknight", usagePct: 16.02 },
    { rank: 8, monA: "Melmetal", monB: "Corsola (Galarian)", usagePct: 14.99 },
    { rank: 9, monA: "Florges", monB: "Corsola (Galarian)", usagePct: 14.73 },
    { rank: 10, monA: "Quagsire", monB: "Corsola (Galarian)", usagePct: 14.08 },
    { rank: 11, monA: "Quagsire", monB: "Altaria", usagePct: 13.57 },
    { rank: 12, monA: "Clodsire", monB: "Florges", usagePct: 13.18 },
    { rank: 13, monA: "Florges", monB: "Dunsparce", usagePct: 13.18 },
    { rank: 14, monA: "Sableye", monB: "Corviknight", usagePct: 12.53 },
    { rank: 15, monA: "Sableye", monB: "Clodsire", usagePct: 12.4 },
    { rank: 16, monA: "Melmetal", monB: "Ninetales", usagePct: 12.02 },
    { rank: 17, monA: "Dunsparce", monB: "Quagsire", usagePct: 11.37 },
    { rank: 18, monA: "Corviknight", monB: "Quagsire", usagePct: 11.24 },
    { rank: 19, monA: "Corviknight", monB: "Dunsparce", usagePct: 10.59 },
    { rank: 20, monA: "Sableye", monB: "Melmetal", usagePct: 10.59 },
    { rank: 21, monA: "Florges", monB: "Ninetales", usagePct: 10.47 },
    { rank: 22, monA: "Sableye", monB: "Stunfisk", usagePct: 10.47 },
    { rank: 23, monA: "Dunsparce", monB: "Altaria", usagePct: 10.34 },
    { rank: 24, monA: "Sableye", monB: "Cramorant", usagePct: 10.34 },
    { rank: 25, monA: "Sableye", monB: "Dunsparce", usagePct: 10.34 }
  ],
  "Battle Frontier (Cauldron)": [
    { rank: 1, monA: "Muk (Alolan)", monB: "Greedent", usagePct: 27.2 },
    { rank: 2, monA: "Muk (Alolan)", monB: "Ursaluna", usagePct: 25.91 },
    { rank: 3, monA: "Weezing (Galarian)", monB: "Greedent", usagePct: 23.45 },
    { rank: 4, monA: "Jellicent", monB: "Muk (Alolan)", usagePct: 22.02 },
    { rank: 5, monA: "Greedent", monB: "Ursaluna", usagePct: 20.47 },
    { rank: 6, monA: "Weezing (Galarian)", monB: "Muk (Alolan)", usagePct: 20.47 },
    { rank: 7, monA: "Weezing (Galarian)", monB: "Ursaluna", usagePct: 20.08 },
    { rank: 8, monA: "Greedent", monB: "Talonflame", usagePct: 19.82 },
    { rank: 9, monA: "Weezing (Galarian)", monB: "Jellicent", usagePct: 19.43 },
    { rank: 10, monA: "Jellicent", monB: "Greedent", usagePct: 18.91 },
    { rank: 11, monA: "Muk (Alolan)", monB: "Talonflame", usagePct: 18.78 },
    { rank: 12, monA: "Greedent", monB: "Greninja", usagePct: 18.13 },
    { rank: 13, monA: "Jellicent", monB: "Ursaluna", usagePct: 18.01 },
    { rank: 14, monA: "Greedent", monB: "Clefable", usagePct: 17.36 },
    { rank: 15, monA: "Weezing (Galarian)", monB: "Greninja", usagePct: 15.8 },
    { rank: 16, monA: "Muk (Alolan)", monB: "Greninja", usagePct: 15.28 },
    { rank: 17, monA: "Muk (Alolan)", monB: "Clefable", usagePct: 15.16 },
    { rank: 18, monA: "Talonflame", monB: "Ursaluna", usagePct: 15.03 },
    { rank: 19, monA: "Weezing (Galarian)", monB: "Talonflame", usagePct: 14.9 },
    { rank: 20, monA: "Muk (Alolan)", monB: "Giratina (Altered)", usagePct: 14.77 },
    { rank: 21, monA: "Clefable", monB: "Ursaluna", usagePct: 14.64 },
    { rank: 22, monA: "Jellicent", monB: "Talonflame", usagePct: 12.69 },
    { rank: 23, monA: "Muk (Alolan)", monB: "Samurott", usagePct: 12.69 },
    { rank: 24, monA: "Clefable", monB: "Greninja", usagePct: 12.56 },
    { rank: 25, monA: "Ursaluna", monB: "Greninja", usagePct: 12.56 }
  ],
  "Battle Frontier (Master)": [
    { rank: 1, monA: "Keldeo (Resolute)", monB: "Dialga (Origin)", usagePct: 10.95 },
    { rank: 2, monA: "Florges", monB: "Dialga (Origin)", usagePct: 9.89 },
    { rank: 3, monA: "Dialga (Origin)", monB: "Landorus (Therian)", usagePct: 8.84 },
    { rank: 4, monA: "Lugia", monB: "Ursaluna", usagePct: 8.31 },
    { rank: 5, monA: "Palkia (Origin)", monB: "Xerneas", usagePct: 7.52 },
    { rank: 6, monA: "Necrozma (Dawn Wings)", monB: "Zamazenta (Crowned)", usagePct: 7.26 },
    { rank: 7, monA: "Dialga (Origin)", monB: "Zekrom", usagePct: 6.99 },
    { rank: 8, monA: "Keldeo (Resolute)", monB: "Landorus (Therian)", usagePct: 6.86 },
    { rank: 9, monA: "Metagross", monB: "Zamazenta (Crowned)", usagePct: 6.86 },
    { rank: 10, monA: "Keldeo (Resolute)", monB: "Zekrom", usagePct: 6.33 },
    { rank: 11, monA: "Landorus (Therian)", monB: "Melmetal", usagePct: 6.33 },
    { rank: 12, monA: "Landorus (Therian)", monB: "Florges", usagePct: 6.2 },
    { rank: 13, monA: "Zygarde (Complete)", monB: "Zamazenta (Crowned)", usagePct: 6.2 },
    { rank: 14, monA: "Lunala", monB: "Reshiram", usagePct: 6.07 },
    { rank: 15, monA: "Zamazenta (Crowned)", monB: "Palkia", usagePct: 6.07 },
    { rank: 16, monA: "Ursaluna", monB: "Kyurem (White)", usagePct: 5.94 },
    { rank: 17, monA: "Ursaluna", monB: "Reshiram", usagePct: 5.94 },
    { rank: 18, monA: "Dialga (Origin)", monB: "Blastoise (Mega)", usagePct: 5.8 },
    { rank: 19, monA: "Keldeo (Resolute)", monB: "Florges", usagePct: 5.8 },
    { rank: 20, monA: "Keldeo (Resolute)", monB: "Meloetta (Aria)", usagePct: 5.67 },
    { rank: 21, monA: "Dialga (Origin)", monB: "Melmetal", usagePct: 5.54 },
    { rank: 22, monA: "Lunala", monB: "Zacian (Crowned)", usagePct: 5.54 },
    { rank: 23, monA: "Reshiram", monB: "Zacian (Crowned)", usagePct: 5.54 },
    { rank: 24, monA: "Dialga (Origin)", monB: "Groudon", usagePct: 5.41 },
    { rank: 25, monA: "Melmetal", monB: "Florges", usagePct: 5.41 }
  ],
  "Battle Frontier (Spectral)": [
    { rank: 1, monA: "Weezing (Galarian)", monB: "Golisopod", usagePct: 63.45 },
    { rank: 2, monA: "Weezing (Galarian)", monB: "Cofagrigus", usagePct: 41.2 },
    { rank: 3, monA: "Cofagrigus", monB: "Golisopod", usagePct: 37.9 },
    { rank: 4, monA: "Weezing (Galarian)", monB: "Arctibax", usagePct: 35.96 },
    { rank: 5, monA: "Weezing (Galarian)", monB: "Charjabug", usagePct: 35.9 },
    { rank: 6, monA: "Golisopod", monB: "Glalie", usagePct: 35.45 },
    { rank: 7, monA: "Golisopod", monB: "Arctibax", usagePct: 35.38 },
    { rank: 8, monA: "Golisopod", monB: "Charjabug", usagePct: 32.47 },
    { rank: 9, monA: "Weezing (Galarian)", monB: "Glalie", usagePct: 30.6 },
    { rank: 10, monA: "Golisopod", monB: "Hypno", usagePct: 29.5 },
    { rank: 11, monA: "Weezing (Galarian)", monB: "Hypno", usagePct: 29.5 },
    { rank: 12, monA: "Golisopod", monB: "Tentacruel", usagePct: 25.23 },
    { rank: 13, monA: "Weezing (Galarian)", monB: "Tentacruel", usagePct: 22.64 },
    { rank: 14, monA: "Cofagrigus", monB: "Arctibax", usagePct: 21.73 },
    { rank: 15, monA: "Cofagrigus", monB: "Glalie", usagePct: 21.15 },
    { rank: 16, monA: "Cofagrigus", monB: "Charjabug", usagePct: 19.15 },
    { rank: 17, monA: "Cofagrigus", monB: "Hypno", usagePct: 16.56 },
    { rank: 18, monA: "Charjabug", monB: "Glalie", usagePct: 16.24 },
    { rank: 19, monA: "Arctibax", monB: "Charjabug", usagePct: 15.98 },
    { rank: 20, monA: "Arctibax", monB: "Glalie", usagePct: 15.72 },
    { rank: 21, monA: "Golisopod", monB: "Skeledirge", usagePct: 15.52 },
    { rank: 22, monA: "Arctibax", monB: "Hypno", usagePct: 15.33 },
    { rank: 23, monA: "Cofagrigus", monB: "Tentacruel", usagePct: 14.81 },
    { rank: 24, monA: "Hypno", monB: "Glalie", usagePct: 14.17 },
    { rank: 25, monA: "Golisopod", monB: "Grumpig", usagePct: 13.97 }
  ]
};
DEFAULT_BATTLE_FRONTIER_USAGE["BATTLE FRONTIER (SPECTRAL)"] = DEFAULT_BATTLE_FRONTIER_USAGE["Battle Frontier (Spectral)"];
DEFAULT_BATTLE_FRONTIER_USAGE["BATTLE FRONTIER (CAULDRON)"] = DEFAULT_BATTLE_FRONTIER_USAGE["Battle Frontier (Cauldron)"];
DEFAULT_BATTLE_FRONTIER_USAGE["BATTLE FRONTIER (MASTER)"] = DEFAULT_BATTLE_FRONTIER_USAGE["Battle Frontier (Master)"];
DEFAULT_BATTLE_FRONTIER_CORES["BATTLE FRONTIER (SPECTRAL)"] = DEFAULT_BATTLE_FRONTIER_CORES["Battle Frontier (Spectral)"];
DEFAULT_BATTLE_FRONTIER_CORES["BATTLE FRONTIER (CAULDRON)"] = DEFAULT_BATTLE_FRONTIER_CORES["Battle Frontier (Cauldron)"];
DEFAULT_BATTLE_FRONTIER_CORES["BATTLE FRONTIER (MASTER)"] = DEFAULT_BATTLE_FRONTIER_CORES["Battle Frontier (Master)"];

export const BATTLE_FRONTIER_USAGE_MAP: Record<string, BattleFrontierUsageEntry[]> = (() => {
  try {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(BF_USAGE_DATA_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          return { ...DEFAULT_BATTLE_FRONTIER_USAGE, ...parsed };
        }
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_BATTLE_FRONTIER_USAGE };
})();

export const BATTLE_FRONTIER_CORES_MAP: Record<string, BattleFrontierCoreEntry[]> = (() => {
  try {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(BF_CORES_DATA_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          return { ...DEFAULT_BATTLE_FRONTIER_CORES, ...parsed };
        }
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_BATTLE_FRONTIER_CORES };
})();

export function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function mapBfHeaderCellToLeague(cell: string): string | null {
  const lower = (cell || "").trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes("great league")) return "GREAT LEAGUE";
  if (lower.includes("spectral")) return "Battle Frontier (Spectral)";
  if (lower.includes("cauldron")) return "Battle Frontier (Cauldron)";
  if (lower.includes("master league") || lower === "battle frontier (master)") return "Battle Frontier (Master)";
  const aliases = getLimitedMetaSheetAliases();
  for (const [metaLabel, aliasKw] of Object.entries(aliases)) {
    const kw = (aliasKw || "").trim().toLowerCase();
    if (kw && lower.includes(kw)) {
      return metaLabel;
    }
  }
  for (const pinned of getPinnedShow6LimitedMetas()) {
    const cleanTitle = pinned.replace(/\s*\(\d+\)\s*$/, "").trim().toLowerCase();
    if (cleanTitle && lower.includes(cleanTitle)) {
      return pinned;
    }
  }
  return null;
}

export function getBattleFrontierCountsSummary(prefix: string = "Active BF Data"): string {
  const glM = (BATTLE_FRONTIER_USAGE_MAP["GREAT LEAGUE"] || []).length;
  const glC = (BATTLE_FRONTIER_CORES_MAP["GREAT LEAGUE"] || []).length;
  const spM = (BATTLE_FRONTIER_USAGE_MAP["Battle Frontier (Spectral)"] || []).length;
  const spC = (BATTLE_FRONTIER_CORES_MAP["Battle Frontier (Spectral)"] || []).length;
  const caM = (BATTLE_FRONTIER_USAGE_MAP["Battle Frontier (Cauldron)"] || []).length;
  const caC = (BATTLE_FRONTIER_CORES_MAP["Battle Frontier (Cauldron)"] || []).length;
  const mlM = (BATTLE_FRONTIER_USAGE_MAP["Battle Frontier (Master)"] || []).length;
  const mlC = (BATTLE_FRONTIER_CORES_MAP["Battle Frontier (Master)"] || []).length;
  const totalM = glM + spM + caM + mlM;
  const totalC = glC + spC + caC + mlC;
  return `${prefix} — GL: ${glM} Mons / ${glC} Cores • Spectral: ${spM} Mons / ${spC} Cores • Cauldron: ${caM} Mons / ${caC} Cores • Master: ${mlM} Mons / ${mlC} Cores (Total: ${totalM} Mons • ${totalC} Cores)`;
}

export function parseBattleFrontierUsageCsv(csvText: string): Record<string, BattleFrontierUsageEntry[]> {
  const out: Record<string, BattleFrontierUsageEntry[]> = {
    "GREAT LEAGUE": [],
    "Battle Frontier (Cauldron)": [],
    "Battle Frontier (Master)": [],
    "Battle Frontier (Spectral)": []
  };
  const rows = (csvText || "").split(/\r?\n/).map(splitCsvRow);
  let colDefs: Array<{ league: string; nameCol: number; usageCol: number; shadowCol: number }> = [];
  let dataStartRow = 5;

  for (let r = 0; r < Math.min(8, rows.length); r++) {
    const row = rows[r];
    const detected: Array<{ league: string; nameCol: number; usageCol: number; shadowCol: number }> = [];
    for (let c = 0; c < row.length; c++) {
      const lg = mapBfHeaderCellToLeague(row[c]);
      if (lg) {
        detected.push({ league: lg, nameCol: c, usageCol: c + 1, shadowCol: c + 3 });
      }
    }
    if (detected.length >= 2) {
      colDefs = detected;
      dataStartRow = r + 2;
      break;
    }
  }

  if (colDefs.length === 0) {
    colDefs = [
      { league: "GREAT LEAGUE", nameCol: 0, usageCol: 1, shadowCol: 3 },
      { league: "Battle Frontier (Cauldron)", nameCol: 8, usageCol: 9, shadowCol: 11 },
      { league: "Battle Frontier (Master)", nameCol: 16, usageCol: 17, shadowCol: 19 },
      { league: "Battle Frontier (Spectral)", nameCol: 32, usageCol: 33, shadowCol: 35 }
    ];
  }

  for (let r = dataStartRow; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.length === 0) continue;

    for (const def of colDefs) {
      const rawName = (cols[def.nameCol] || "").trim();
      const rawUsage = (cols[def.usageCol] || "").replace("%", "").trim();
      const rawShadow = (cols[def.shadowCol] || "").replace("%", "").trim();
      if (!rawName || rawName.toLowerCase() === "pokemon" || !rawUsage) continue;
      const usagePct = parseFloat(rawUsage);
      if (Number.isNaN(usagePct) || usagePct <= 0) continue;
      const shadowSharePct = parseFloat(rawShadow) || 0;
      const baseCanon = canonicalizeMetaPokemonName(rawName) || rawName;
      const cleanBase = baseCanon.replace(/^Shadow\s+/i, "").trim();
      const displayName =
        shadowSharePct >= 50 && !cleanBase.toLowerCase().startsWith("shadow ")
          ? `Shadow ${cleanBase}`
          : baseCanon;
      if (!out[def.league]) out[def.league] = [];
      out[def.league].push({
        rank: out[def.league].length + 1,
        name: displayName,
        baseName: cleanBase,
        usagePct: Number(usagePct.toFixed(2)),
        shadowSharePct: Number(shadowSharePct.toFixed(2))
      });
    }
  }
  return out;
}

export function parseBattleFrontierCoresCsv(csvText: string): Record<string, BattleFrontierCoreEntry[]> {
  const out: Record<string, BattleFrontierCoreEntry[]> = {
    "GREAT LEAGUE": [],
    "Battle Frontier (Cauldron)": [],
    "Battle Frontier (Master)": [],
    "Battle Frontier (Spectral)": []
  };
  const rows = (csvText || "").split(/\r?\n/).map(splitCsvRow);
  let colDefs: Array<{ league: string; monACol: number; monBCol: number; usageCol: number }> = [];
  let dataStartRow = 5;

  for (let r = 0; r < Math.min(8, rows.length); r++) {
    const row = rows[r];
    const detected: Array<{ league: string; monACol: number; monBCol: number; usageCol: number }> = [];
    for (let c = 0; c < row.length; c++) {
      const lg = mapBfHeaderCellToLeague(row[c]);
      if (lg) {
        detected.push({ league: lg, monACol: c, monBCol: c + 1, usageCol: c + 2 });
      }
    }
    if (detected.length >= 2) {
      colDefs = detected;
      dataStartRow = r + 2;
      break;
    }
  }

  if (colDefs.length === 0) {
    colDefs = [
      { league: "GREAT LEAGUE", monACol: 0, monBCol: 1, usageCol: 2 },
      { league: "Battle Frontier (Cauldron)", monACol: 4, monBCol: 5, usageCol: 6 },
      { league: "Battle Frontier (Master)", monACol: 8, monBCol: 9, usageCol: 10 },
      { league: "Battle Frontier (Spectral)", monACol: 16, monBCol: 17, usageCol: 18 }
    ];
  }

  for (let r = dataStartRow; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.length === 0) continue;

    for (const def of colDefs) {
      const rawA = (cols[def.monACol] || "").trim();
      const rawB = (cols[def.monBCol] || "").trim();
      const rawUsage = (cols[def.usageCol] || "").replace("%", "").trim();
      if (!rawA || !rawB || !rawUsage) continue;
      if (rawA.toLowerCase().includes("pokemon")) continue;
      const usagePct = parseFloat(rawUsage);
      if (Number.isNaN(usagePct) || usagePct <= 0) continue;
      const monA = canonicalizeMetaPokemonName(rawA) || rawA;
      const monB = canonicalizeMetaPokemonName(rawB) || rawB;
      if (!out[def.league]) out[def.league] = [];
      out[def.league].push({
        rank: out[def.league].length + 1,
        monA,
        monB,
        usagePct: Number(usagePct.toFixed(2))
      });
    }
  }
  return out;
}

export async function syncBattleFrontierUsageAndCores(
  customUsageUrl?: string,
  customCoresUrl?: string
): Promise<{
  usageCounts: Record<string, number>;
  coreCounts: Record<string, number>;
  totalUsageEntries: number;
  totalCoreEntries: number;
  summary: string;
}> {
  const uUrl = setSavedBfUsageSheetUrl(customUsageUrl || getSavedBfUsageSheetUrl());
  const cUrl = setSavedBfCoresSheetUrl(customCoresUrl || getSavedBfCoresSheetUrl());
  const usageCsvUrl = toGoogleSheetCsvUrl(uUrl, "466174368");
  const coresCsvUrl = toGoogleSheetCsvUrl(cUrl, "94099054");

  const [uText, cText] = await Promise.all([
    fetch(usageCsvUrl).then((r) => (r.ok ? r.text() : "")).catch(() => ""),
    fetch(coresCsvUrl).then((r) => (r.ok ? r.text() : "")).catch(() => "")
  ]);

  if (uText) {
    const parsedU = parseBattleFrontierUsageCsv(uText);
    for (const [lg, list] of Object.entries(parsedU)) {
      if (list.length > 0) {
        BATTLE_FRONTIER_USAGE_MAP[lg] = list;
      }
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(BF_USAGE_DATA_STORAGE_KEY, JSON.stringify(BATTLE_FRONTIER_USAGE_MAP));
      }
    } catch {
      // ignore
    }
  }

  if (cText) {
    const parsedC = parseBattleFrontierCoresCsv(cText);
    for (const [lg, list] of Object.entries(parsedC)) {
      if (list.length > 0) {
        BATTLE_FRONTIER_CORES_MAP[lg] = list;
      }
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(BF_CORES_DATA_STORAGE_KEY, JSON.stringify(BATTLE_FRONTIER_CORES_MAP));
      }
    } catch {
      // ignore
    }
  }

  const usageCounts: Record<string, number> = {};
  const coreCounts: Record<string, number> = {};
  let totalUsageEntries = 0;
  let totalCoreEntries = 0;
  for (const lg of getEnabledShow6Leagues()) {
    const uLen = BATTLE_FRONTIER_USAGE_MAP[lg]?.length || 0;
    const cLen = BATTLE_FRONTIER_CORES_MAP[lg]?.length || 0;
    usageCounts[lg] = uLen;
    coreCounts[lg] = cLen;
    totalUsageEntries += uLen;
    totalCoreEntries += cLen;
  }

  const summary = getBattleFrontierCountsSummary("✅ Synced BF Sheets");

  return {
    usageCounts,
    coreCounts,
    totalUsageEntries,
    totalCoreEntries,
    summary
  };
}

export function getShow6CoresForLeague(league: string): BattleFrontierCoreEntry[] {
  const normLeague = normalizeLeagueName(league);
  return BATTLE_FRONTIER_CORES_MAP[normLeague] || [];
}

/**
 * Checks if two Pokémon species names form a Most-Used Core in the given Show 6 league.
 * Matches both Shadow and non-Shadow variants of the core species.
 */
export function findShow6CommonCoreEntry(
  league: string,
  mon1: string,
  mon2: string
): BattleFrontierCoreEntry | null {
  const normLeague = normalizeLeagueName(league);
  const cores = getShow6CoresForLeague(normLeague);
  if (cores.length === 0) return null;
  const clean1 = (canonicalizeMetaPokemonName(mon1) || mon1).replace(/^Shadow\s+/i, "").trim().toLowerCase();
  const clean2 = (canonicalizeMetaPokemonName(mon2) || mon2).replace(/^Shadow\s+/i, "").trim().toLowerCase();
  if (!clean1 || !clean2 || clean1 === clean2) return null;

  for (const core of cores) {
    const cA = core.monA.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    const cB = core.monB.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    if ((clean1 === cA && clean2 === cB) || (clean1 === cB && clean2 === cA)) {
      return core;
    }
  }
  return null;
}

/**
 * Returns the fused Show 6 Meta Threat List combining Battle Frontier Usage % + Core Usage % with PvPoke Rankings
 * according to the user's weighting slider (`usageWeightPct`, default 65%).
 */
export function getShow6WeightedMetaList(
  league: string,
  usageWeightPct?: number,
  maxCount: number = 60
): Array<{
  rank: number;
  name: string;
  weight: number;
  usagePct: number;
  pvpokeRank: number;
}> {
  const normLeague = normalizeLeagueName(league);
  const effectiveUsagePct = Math.max(
    0,
    Math.min(100, Math.round(usageWeightPct ?? getShow6UsageAndCoreWeightPct()))
  );
  const wUsage = effectiveUsagePct / 100;
  const wPvPoke = 1 - wUsage;

  const usageEntries = BATTLE_FRONTIER_USAGE_MAP[normLeague] || [];
  const coreEntries = BATTLE_FRONTIER_CORES_MAP[normLeague] || [];

  // Map base species lower -> usage entry
  const usageByClean = new Map<string, BattleFrontierUsageEntry>();
  let totalUsageSum = 0;
  for (const u of usageEntries) {
    const clean = u.baseName.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    usageByClean.set(clean, u);
    totalUsageSum += u.usagePct;
  }

  // Add small bonus weight for species that appear in multiple Most-Used Cores
  const coreParticipationBonus = new Map<string, number>();
  for (const c of coreEntries) {
    const kA = c.monA.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    const kB = c.monB.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    coreParticipationBonus.set(kA, (coreParticipationBonus.get(kA) || 0) + c.usagePct * 0.25);
    coreParticipationBonus.set(kB, (coreParticipationBonus.get(kB) || 0) + c.usagePct * 0.25);
  }

  // PvPoke ranked species list
  const pvpokeNames = getLeagueTopMetaSpeciesNames(normLeague, 100, true);
  const pvpokeRankByClean = new Map<string, { rank: number; name: string; prior: number }>();
  let totalPvPokePrior = 0;
  pvpokeNames.forEach((pName, idx) => {
    const clean = pName.replace(/^Shadow\s+/i, "").trim().toLowerCase();
    if (!pvpokeRankByClean.has(clean)) {
      const prior = Math.exp(-0.045 * idx);
      pvpokeRankByClean.set(clean, { rank: idx + 1, name: pName, prior });
      totalPvPokePrior += prior;
    }
  });

  const allCleanKeys = new Set<string>([
    ...usageByClean.keys(),
    ...pvpokeRankByClean.keys()
  ]);

  const combinedList: Array<{
    name: string;
    rawWeight: number;
    usagePct: number;
    pvpokeRank: number;
  }> = [];

  for (const cleanKey of allCleanKeys) {
    const uEntry = usageByClean.get(cleanKey);
    const pEntry = pvpokeRankByClean.get(cleanKey);
    const coreBonusPct = coreParticipationBonus.get(cleanKey) || 0;
    const effectiveSpeciesUsage = (uEntry?.usagePct || 0) + coreBonusPct;
    const normUsageW = totalUsageSum > 0 ? effectiveSpeciesUsage / totalUsageSum : 0;
    const normPvPokeW = totalPvPokePrior > 0 ? (pEntry?.prior || 0.002) / totalPvPokePrior : 0;

    const fusedW =
      usageEntries.length > 0
        ? wUsage * normUsageW + wPvPoke * normPvPokeW
        : normPvPokeW;

    const displayName = uEntry?.name || pEntry?.name || cleanKey;
    combinedList.push({
      name: displayName,
      rawWeight: fusedW,
      usagePct: uEntry?.usagePct || 0,
      pvpokeRank: pEntry?.rank || 99
    });
  }

  combinedList.sort((a, b) => b.rawWeight - a.rawWeight);
  const sliced = combinedList.slice(0, maxCount);
  const sumW = sliced.reduce((acc, x) => acc + x.rawWeight, 0) || 1;

  return sliced.map((item, idx) => ({
    rank: idx + 1,
    name: item.name,
    weight: item.rawWeight / sumW,
    usagePct: item.usagePct,
    pvpokeRank: item.pvpokeRank
  }));
}

export function getLeagueTopMetaSpeciesNames(
  league: string,
  maxCount: number = 100,
  skipUsageFusion: boolean = false
): string[] {
  const normLeague = normalizeLeagueName(league);
  const cpCap = getLeagueCpCap(normLeague);
  const isSuboptimalZygardeName = (s: string): boolean => {
    if (cpCap <= 1500) return false;
    const stripped = String(s || "").replace(/^Shadow\s+/i, "").trim();
    return /^zygarde\s*\((?:50|10)%|^zygarde_(?:50|10)$/i.test(stripped);
  };

  const names: string[] = [];
  const seen = new Set<string>();
  const addUniqueName = (rawName: string) => {
    if (!rawName || names.length >= maxCount) return;
    if (isSuboptimalZygardeName(rawName)) return;
    const key = rawName.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    names.push(rawName.trim());
  };

  // For Battle Frontier cups, prioritize the fused Usage + PvPoke ranking order when not skipping usage fusion
  if (!skipUsageFusion && isBattleFrontierLeague(normLeague)) {
    const usageEntries = BATTLE_FRONTIER_USAGE_MAP[normLeague] || [];
    if (usageEntries.length > 0 && getShow6UsageAndCoreWeightPct() >= 25) {
      for (const u of usageEntries) {
        addUniqueName(u.name);
      }
    }
  }

  const liveMap = LIVE_RANKINGS_MAP[normLeague];
  if (liveMap && liveMap.size > 0) {
    const sortedEntries = Array.from(liveMap.values()).sort((a, b) => b.score - a.score);
    for (const entry of sortedEntries) {
      if (names.length >= maxCount) break;
      const sid = entry.speciesId.toLowerCase();
      const baseSid = sid.replace(/_shadow$/i, "");
      if (cpCap > 1500 && (baseSid === "zygarde" || baseSid === "zygarde_50" || baseSid === "zygarde_10")) {
        if (baseSid === "zygarde" && !liveMap.has("zygarde_complete")) {
          addUniqueName("Zygarde (Complete)");
        }
        continue;
      }
      const matchedMon = Object.values(POKEMON_DATABASE).find(
        (p) => p.speciesId.toLowerCase() === sid
      );
      let displayName = matchedMon?.name;
      if (!displayName) {
        const isShad = sid.endsWith("_shadow");
        const cleanSid = sid.replace(/_shadow$/i, "");
        const baseMatch = Object.values(POKEMON_DATABASE).find(
          (p) => p.speciesId.toLowerCase() === cleanSid
        );
        if (baseMatch) {
          displayName = isShad && !baseMatch.name.toLowerCase().startsWith("shadow ")
            ? `Shadow ${baseMatch.name}`
            : baseMatch.name;
        }
      }
      if (displayName) {
        addUniqueName(displayName);
      }
    }
  }

  // Fallback / supplement curated meta pool per league up to maxCount (100 for battle rankings)
  const curatedSeeds =
    normLeague === "Battle Frontier (Spectral)"
      ? [
          "Golisopod", "Weezing (Galarian)", "Cofagrigus", "Arctibax", "Charjabug",
          "Glalie", "Hypno", "Tentacruel", "Skeledirge", "Dewgong",
          "Grumpig", "Ninetales (Alolan)", "Starmie", "Runerigus", "Piloswine",
          "Slowbro", "Qwilfish", "Slowking (Galarian)", "Arbok", "Ledian",
          "Amoonguss", "Swalot", "Dragalge", "Centiskorch", "Baxcalibur",
          "Beedrill", "Qwilfish (Hisuian)", "Shadow Piloswine", "Shadow Tentacruel", "Overqwil",
          "Shadow Ninetales (Alolan)", "Nidoqueen", "Shadow Golbat", "Golbat", "Shadow Nidoqueen",
          "Froslass", "Drifblim", "Shadow Drifblim", "Sandslash (Alolan)", "Shadow Sandslash (Alolan)",
          "Muk (Alolan)", "Shadow Muk (Alolan)", "Drapion", "Shadow Drapion", "Toxapex",
          "Clodsire", "Ariados", "Forretress", "Wormadam (Trash)", "Escavalier"
        ]
      : normLeague === "Battle Frontier (Cauldron)"
      ? [
          "Greedent", "Muk (Alolan)", "Ursaluna", "Weezing (Galarian)", "Jellicent",
          "Talonflame", "Clefable", "Greninja", "Giratina (Altered)", "Moltres (Galarian)",
          "Samurott", "Seaking", "Shadow Drapion", "Crobat", "Dragalge",
          "Shadow Dusknoir", "Togekiss", "Florges", "Rapidash", "Shadow Scizor",
          "Aromatisse", "Doublade", "Genesect", "Shadow Nidoking", "Audino (Mega)",
          "Malamar (Mega)", "Shadow Muk (Alolan)", "Shadow Weezing (Galarian)", "Drapion", "Grafaiai",
          "Feraligatr", "Shadow Feraligatr", "Tentacruel", "Skeledirge", "Lickilicky",
          "Pidgeot", "Mandibuzz", "Umbreon", "Guzzlord", "Obstagoon",
          "Scrafty", "Malamar", "Drifblim", "Trevenant", "Nidoqueen",
          "Clodsire", "Toxicroak", "Venusaur", "Swampert", "Empoleon"
        ]
      : normLeague === "Battle Frontier (Master)"
      ? [
          "Zamazenta (Crowned)", "Ursaluna", "Dialga (Origin)", "Zacian (Crowned)", "Reshiram",
          "Metagross", "Groudon", "Lugia", "Lunala", "Florges",
          "Necrozma (Dawn Wings)", "Zygarde (Complete)", "Keldeo (Resolute)", "Eternatus", "Palkia",
          "Xerneas", "Kyurem (White)", "Palkia (Origin)", "Zekrom", "Blastoise (Mega)",
          "Kyurem (Black)", "Kyogre", "Necrozma (Dusk Mane)", "Melmetal", "Meloetta (Aria)",
          "Yveltal", "Landorus (Therian)", "Aggron (Mega)", "Scizor (Mega)", "Marshadow",
          "Ho-Oh", "Gyarados", "Swampert (Mega)", "Latios (Mega)", "Gardevoir (Mega)",
          "Charizard (Mega X)", "Gengar (Mega)", "Rhyperior", "Giratina (Altered)", "Gallade (Mega)",
          "Garchomp", "Latias (Mega)", "Goodra", "Solgaleo", "Dragonite"
        ]
      : normLeague === "GREAT LEAGUE"
      ? [
          "Clodsire", "Feraligatr", "Mandibuzz", "Azumarill", "Annihilape",
          "Gastrodon", "Shadow Feraligatr", "Jumpluff", "Dunsparce", "Drapion",
          "Talonflame", "Wigglytuff", "Lickilicky", "Toxapex", "Malamar",
          "Corsola (Galarian)", "Primeape", "Serperior", "Dewgong", "Morpeko",
          "Mimikyu", "Aegislash", "Cramorant", "Corviknight", "Sableye",
          "Medicham", "Bastiodon", "Carbink", "Skarmory", "Lanturn",
          "Whiscash", "Swampert", "Quagsire", "Gligar", "Altaria",
          "Guzzlord", "Goodra", "Dragonair", "Cresselia", "Registeel",
          "Umbreon", "Pelipper", "Mantine", "Jellicent", "Trevenant",
          "Skeledirge", "Charjabug", "Galvantula", "Togedemaru", "Magnezone",
          "Venusaur", "Shadow Venusaur", "Victreebel", "Shadow Victreebel", "Abomasnow",
          "Sandslash (Alolan)", "Ninetales (Alolan)", "Froslass", "Walrein", "Lapras",
          "Poliwrath", "Machamp", "Shadow Machamp", "Scrafty", "Obstagoon",
          "Vigoroth", "Dubwool", "Greedent", "Diggersby", "Pidgeot",
          "Noctowl", "Golbat", "Crobat", "Nidoqueen", "Toxicroak",
          "Ariados", "Forretress", "Wormadam (Trash)", "Escavalier", "Ferrothorn",
          "Stunfisk (Galarian)", "Stunfisk", "Steelix", "Marowak (Alolan)", "Drifblim",
          "Haunter", "Gengar", "Sneasler", "Granbull", "Clefable",
          "Sylveon", "Florges", "Aromatisse", "Slurpuff", "Tinkaton",
          "Zweilous", "Hakamo-o", "Kommo-o", "Arctibax", "Baxcalibur"
        ]
      : normLeague === "ULTRA LEAGUE"
      ? [
          "Zygarde (Complete)", "Feraligatr", "Giratina (Altered)", "Cresselia", "Talonflame",
          "Clefable", "Drapion", "Tentacruel", "Poliwrath", "Skeledirge",
          "Annihilape", "Lickilicky", "Virizion", "Cobalion", "Registeel",
          "Tapu Fini", "Swampert", "Mandibuzz", "Shadow Feraligatr", "Greedent",
          "Pidgeot", "Jellicent", "Trevenant", "Walrein", "Ninetales (Alolan)",
          "Sandslash (Alolan)", "Obstagoon", "Scrafty", "Umbreon", "Guzzlord",
          "Dragonite", "Shadow Dragonite", "Goodra", "Kommo-o", "Baxcalibur",
          "Ampharos", "Bellibolt", "Regirock", "Steelix", "Gliscor",
          "Gastrodon", "Quagsire", "Clodsire", "Toxicroak", "Muk (Alolan)",
          "Weezing (Galarian)", "Nidoqueen", "Venusaur", "Serperior", "Decidueye",
          "Abomasnow", "Lapras", "Empoleon", "Greninja", "Primarina",
          "Samurott", "Blastoise", "Gyarados", "Charizard", "Typhlosion",
          "Ho-Oh", "Moltres (Galarian)", "Zapdos (Galarian)", "Articuno",
          "Lugia", "Deoxys (Defense)", "Armored Mewtwo", "Necrozma (Dusk Mane)", "Necrozma (Dawn Wings)",
          "Solgaleo", "Lunala", "Corviknight", "Skarmory", "Forretress",
          "Escavalier", "Scizor", "Genesect", "Lucario", "Machamp",
          "Hariyama", "Conkeldurr", "Pangoro", "Malamar", "Drifblim",
          "Gengar", "Chandelure", "Aegislash", "Mimikyu", "Morpeko",
          "Cramorant", "Togekiss", "Sylveon", "Florges", "Grimmsnarl",
          "Snorlax", "Shadow Snorlax", "Dubwool", "Oranguru", "Bewear"
        ]
      : normLeague === "MEGA MASTER LEAGUE"
      ? [
          "Mega Rayquaza", "Primal Groudon", "Primal Kyogre", "Zacian (Crowned)",
          "Palkia (Origin)", "Dialga (Origin)", "Necrozma (Dusk Mane)", "Necrozma (Dawn Wings)",
          "Mewtwo", "Ho-Oh", "Zygarde (Complete)", "Xerneas", "Yveltal", "Landorus (Therian)",
          "Mega Gyarados", "Mega Garchomp", "Mega Metagross", "Mega Tyranitar",
          "Mega Gardevoir", "Mega Swampert", "Mega Charizard Y", "Mega Charizard X",
          "Mega Blaziken", "Mega Salamence", "Mega Latios", "Mega Latias",
          "Mega Scizor", "Mega Lucario", "Mega Aggron", "Blastoise (Mega)",
          "Kyurem (Black)", "Kyurem (White)", "Solgaleo", "Lunala",
          "Rhyperior", "Groudon", "Kyogre", "Dialga", "Palkia",
          "Giratina (Origin)", "Giratina (Altered)", "Zamazenta (Crowned)", "Lugia", "Rayquaza",
          "Reshiram", "Zekrom", "Marshadow", "Zarude", "Meloetta (Aria)",
          "Enamorus (Incarnate)", "Florges", "Primarina", "Togekiss", "Dragonite",
          "Garchomp", "Baxcalibur", "Mamoswine", "Excadrill", "Metagross"
        ]
      : [
          "Palkia (Origin)", "Zacian (Crowned)", "Dialga (Origin)", "Necrozma (Dusk Mane)",
          "Necrozma (Dawn Wings)", "Ho-Oh", "Landorus (Therian)", "Zygarde (Complete)",
          "Rhyperior", "Xerneas", "Yveltal", "Kyogre", "Groudon", "Mewtwo",
          "Solgaleo", "Meloetta (Aria)", "Florges", "Dragonite", "Zamazenta (Crowned)",
          "Kyurem (Black)", "Kyurem (White)", "Giratina (Origin)", "Giratina (Altered)", "Dialga",
          "Palkia", "Lugia", "Rayquaza", "Reshiram", "Zekrom", "Lunala",
          "Marshadow", "Zarude", "Keldeo (Resolute)", "Urshifu (Single Strike)", "Urshifu (Rapid Strike)",
          "Calyrex (Shadow Rider)", "Calyrex (Ice Rider)", "Enamorus (Incarnate)", "Tapu Bulu", "Tapu Lele",
          "Tapu Fini", "Tapu Koko", "Primarina", "Togekiss", "Sylveon",
          "Garchomp", "Baxcalibur", "Goodra", "Kommo-o", "Hydreigon",
          "Tyranitar", "Metagross", "Excadrill", "Melmetal", "Gholdengo",
          "Corviknight", "Heatran", "Nihilego", "Kartana", "Xurkitree",
          "Buzzwole", "Pheromosa", "Guzzlord", "Celesteela", "Mamoswine",
          "Avalugg (Hisuian)", "Avalugg", "Cetitan", "Ursaluna", "Snorlax",
          "Gyarados", "Swampert", "Feraligatr", "Annihilape", "Conkeldurr",
          "Machamp", "Lucario", "Terrakion", "Virizion", "Cobalion",
          "Genesect", "Volcarona", "Chandelure", "Gengar", "Aegislash",
          "Mimikyu", "Moltres (Galarian)", "Zapdos (Galarian)", "Articuno (Galarian)", "Landorus (Incarnate)"
        ];

  for (const s of curatedSeeds) {
    if (names.length >= maxCount) break;
    const dbMatch =
      POKEMON_DATABASE[s] ||
      Object.values(POKEMON_DATABASE).find((p) => p.name.toLowerCase() === s.toLowerCase());
    addUniqueName(dbMatch ? dbMatch.name : s);
  }

  if (names.length < maxCount && !isBattleFrontierLeague(normLeague)) {
    for (const mon of Object.values(POKEMON_DATABASE)) {
      if (names.length >= maxCount) break;
      if (!isMegaAllowedInLeague(normLeague) && isMegaOrPrimalSpecies(mon.name)) continue;
      addUniqueName(mon.name);
    }
  }

  return names.slice(0, maxCount);
}

const CANONICAL_SPECIES_ALIAS_MAP_WEB: Record<string, string> = {
  "ho_oh": "Ho-Oh",
  "kommo_o": "Kommo-o",
  "hakamo_o": "Hakamo-o",
  "jangmo_o": "Jangmo-o",
  "porygon_z": "Porygon-Z",
  "porygon2": "Porygon2",
  "mr_mime": "Mr. Mime",
  "mr_rime": "Mr. Rime",
  "mime_jr": "Mime Jr.",
  "tapu_fini": "Tapu Fini",
  "tapu_bulu": "Tapu Bulu",
  "tapu_koko": "Tapu Koko",
  "tapu_lele": "Tapu Lele",
  "zamazenta (crowned shield)": "Zamazenta (Crowned Shield)",
  "zamazenta_crowned_shield": "Zamazenta (Crowned Shield)",
  "zacian (crowned sword)": "Zacian (Crowned Sword)",
  "zacian_crowned_sword": "Zacian (Crowned Sword)",
  "zygarde (complete forme)": "Zygarde (Complete)",
  "zygarde (complete)": "Zygarde (Complete)",
  "zygarde_complete": "Zygarde (Complete)",
  "keldeo": "Keldeo (Resolute)",
  "keldeo_ordinary": "Keldeo (Ordinary)",
  "keldeo_resolute": "Keldeo (Resolute)",
  "palkia_origin": "Palkia (Origin)",
  "dialga_origin": "Dialga (Origin)",
  "giratina_origin": "Giratina (Origin)",
  "giratina_altered": "Giratina (Altered)",
  "kyurem_white": "Kyurem (White)",
  "kyurem_black": "Kyurem (Black)",
  "necrozma_dusk_mane": "Necrozma (Dusk Mane)",
  "necrozma_dawn_wings": "Necrozma (Dawn Wings)",
  "landorus_therian": "Landorus (Therian)",
  "landorus_incarnate": "Landorus (Incarnate)",
  "thundurus_therian": "Thundurus (Therian)",
  "thundurus_incarnate": "Thundurus (Incarnate)",
  "tornadus_therian": "Tornadus (Therian)",
  "tornadus_incarnate": "Tornadus (Incarnate)",
  "enamorus_incarnate": "Enamorus (Incarnate)",
  "enamorus_therian": "Enamorus (Therian)",
  "urshifu_rapid_strike": "Urshifu (Rapid Strike)",
  "urshifu_single_strike": "Urshifu (Single Strike)",
  "meloetta_aria": "Meloetta (Aria)",
  "deoxys_defense": "Deoxys (Defense)",
  "deoxys_attack": "Deoxys (Attack)",
  "deoxys_speed": "Deoxys (Speed)",
  "deoxys_normal": "Deoxys (Normal)",
  "morpeko_full_belly": "Morpeko",
  "morpeko (full belly)": "Morpeko",
  "oinkologne_female": "Oinkologne (Female)",
  "oinkologne_male": "Oinkologne",
  "gastrodon_east": "Gastrodon",
  "gastrodon_west": "Gastrodon",
  "lycanroc_midnight": "Lycanroc (Midnight)",
  "lycanroc_midday": "Lycanroc (Midday)",
  "lycanroc_dusk": "Lycanroc (Dusk)",
  "wormadam_trash": "Wormadam (Trash)",
  "wormadam_sandy": "Wormadam (Sandy)",
  "wormadam_plant": "Wormadam (Plant)",
  "castform_sunny": "Castform (Sunny)",
  "castform_rainy": "Castform (Rainy)",
  "castform_snowy": "Castform (Snowy)",
  "cherrim_sunshine": "Cherrim (Sunshine)",
  "cherrim_overcast": "Cherrim (Overcast)",
  "oricorio_pom_pom": "Oricorio (Pom-Pom)",
  "oricorio_baile": "Oricorio (Baile)",
  "oricorio_pau": "Oricorio (Pa'u)",
  "oricorio_sensu": "Oricorio (Sensu)",
  "toxtricity_amped": "Toxtricity",
  "toxtricity_low_key": "Toxtricity"
};

const REGIONAL_SUFFIX_MAP_WEB: Record<string, string> = {
  alolan: "Alolan",
  alola: "Alolan",
  galarian: "Galarian",
  galar: "Galarian",
  hisuian: "Hisuian",
  hisui: "Hisuian",
  paldean: "Paldean",
  paldea: "Paldean"
};

const CANONICAL_META_NAME_CACHE = new Map<string, string>();
let lastCanonicalMetaCacheEpoch = "";

export function canonicalizeMetaPokemonName(rawName: string, league?: string): string {
  const trimmed = (rawName || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown" || trimmed.toLowerCase() === "waiting..." || trimmed === "?") {
    return "";
  }
  const epoch = `${LIVE_RANKINGS_MAP["GREAT LEAGUE"]?.size || 0}|${LIVE_RANKINGS_MAP["ULTRA LEAGUE"]?.size || 0}|${LIVE_RANKINGS_MAP["MASTER LEAGUE"]?.size || 0}|${DYNAMIC_SHADOW_ELIGIBLE_KEYS.size}`;
  if (epoch !== lastCanonicalMetaCacheEpoch) {
    CANONICAL_META_NAME_CACHE.clear();
    lastCanonicalMetaCacheEpoch = epoch;
  } else if (CANONICAL_META_NAME_CACHE.size >= 4000) {
    CANONICAL_META_NAME_CACHE.clear();
  }
  const cacheKey = `${trimmed}|${league || ""}`;
  const cached = CANONICAL_META_NAME_CACHE.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const resolved = canonicalizeMetaPokemonNameUncached(trimmed, league);
  CANONICAL_META_NAME_CACHE.set(cacheKey, resolved);
  return resolved;
}

function canonicalizeMetaPokemonNameUncached(trimmed: string, league?: string): string {
  const isShadow = /^Shadow\s+/i.test(trimmed) || /\(Shadow\)/i.test(trimmed) || /_shadow$/i.test(trimmed);
  let rawClean = trimmed
    .replace(/^Shadow\s+/i, "")
    .replace(/\s*\(Shadow\)/i, "")
    .replace(/_shadow$/i, "")
    .trim();
  if (!rawClean) return "";

  const lower = rawClean.toLowerCase();
  const effLeagueEarly = normalizeLeagueName(league || "MASTER LEAGUE");
  if (/^zygarde(?:\s|\(|_|$)/i.test(lower)) {
    if (getLeagueCpCap(effLeagueEarly) > 1500) {
      return isShadow ? "Shadow Zygarde (Complete)" : "Zygarde (Complete)";
    }
    const zGl = resolveZygardeFormForLeague(rawClean, effLeagueEarly);
    const zName = zGl?.name?.trim() || "Zygarde (50% Forme)";
    return isShadow && !/^Shadow\s+/i.test(zName) ? `Shadow ${zName}` : zName;
  }

  if (CANONICAL_SPECIES_ALIAS_MAP_WEB[lower]) {
    rawClean = CANONICAL_SPECIES_ALIAS_MAP_WEB[lower];
  } else if (!POKEMON_DATABASE[rawClean]) {
    const bySid = getDbMonBySpeciesIdFast(lower) || getDbMonBySpeciesIdFast(`${lower}_shadow`);
    if (bySid) {
      rawClean = bySid.name.replace(/^Shadow\s+/i, "").trim();
    } else if (rawClean.includes("_")) {
      let megaSuffix = "";
      let stem = rawClean;
      const mx = stem.match(/_mega_([xy])$/i);
      const mBase = stem.match(/_mega$/i);
      const pBase = stem.match(/_primal$/i);
      if (mx && mx.index !== undefined) {
        megaSuffix = ` (Mega ${mx[1].toUpperCase()})`;
        stem = stem.slice(0, mx.index);
      } else if (mBase && mBase.index !== undefined) {
        megaSuffix = " (Mega)";
        stem = stem.slice(0, mBase.index);
      } else if (pBase && pBase.index !== undefined) {
        megaSuffix = " (Primal)";
        stem = stem.slice(0, pBase.index);
      }
      const parts = stem.toLowerCase().split("_").filter(Boolean);
      if (!megaSuffix && parts.length >= 2 && REGIONAL_SUFFIX_MAP_WEB[parts[parts.length - 1]]) {
        const reg = REGIONAL_SUFFIX_MAP_WEB[parts[parts.length - 1]];
        const baseTitle = parts.slice(0, -1).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
        rawClean = `${reg} ${baseTitle}`;
      } else {
        rawClean = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") + megaSuffix;
      }
    }
  }
  rawClean = rawClean.replace(/^(.+?)\s*\((Alolan|Galarian|Hisuian|Paldean)\)$/i, (_, base, reg) => {
    const rCap = reg.charAt(0).toUpperCase() + reg.slice(1).toLowerCase();
    return `${rCap} ${base.trim()}`;
  });
  rawClean = canonicalizeMegaPrimalDisplayName(rawClean);

  const effLeague = league || "MASTER LEAGUE";
  const clean = CANONICAL_SPECIES_ALIAS_MAP_WEB[rawClean.toLowerCase()] || rawClean;

  const megaAlt = canonicalizeMegaPrimalDisplayName(clean);
  const megaPrefix = /^(.+?)\s*\((Mega(?:\s+([XY]))?|Primal)\)$/i.test(clean)
    ? clean.replace(/^(.+?)\s*\((Mega(?:\s+([XY]))?|Primal)\)$/i, (_, base, form) => `${form} ${base}`)
    : "";
  const dbMatch =
    POKEMON_DATABASE[trimmed] ||
    POKEMON_DATABASE[clean] ||
    (megaAlt ? POKEMON_DATABASE[megaAlt] : undefined) ||
    (megaPrefix ? POKEMON_DATABASE[megaPrefix] : undefined) ||
    findPokemonByName(isShadow ? `Shadow ${clean}` : clean, effLeague) ||
    findPokemonByName(clean, effLeague) ||
    Object.values(POKEMON_DATABASE).find(
      (p) =>
        p.name.toLowerCase() === clean.toLowerCase() ||
        (megaAlt && p.name.toLowerCase() === megaAlt.toLowerCase()) ||
        (megaPrefix && p.name.toLowerCase() === megaPrefix.toLowerCase())
    );
  if (dbMatch) {
    let dbClean = dbMatch.name.trim();
    if (isMegaOrPrimalSpecies(dbClean)) {
      const sh = /^Shadow\s+/i.test(dbClean);
      const body = canonicalizeMegaPrimalDisplayName(dbClean.replace(/^Shadow\s+/i, "").trim());
      dbClean = sh ? `Shadow ${body}` : body;
    }
    if (isShadow && !dbClean.toLowerCase().startsWith("shadow ")) {
      return `Shadow ${dbClean}`;
    }
    return dbClean;
  }

  const rec = getRecommendedMovesForPokemon(isShadow ? `Shadow ${clean}` : clean, effLeague);
  if (rec?.name) {
    let recName = rec.name.trim();
    if (isMegaOrPrimalSpecies(recName)) {
      const sh = /^Shadow\s+/i.test(recName);
      const body = canonicalizeMegaPrimalDisplayName(recName.replace(/^Shadow\s+/i, "").trim());
      recName = sh ? `Shadow ${body}` : body;
    }
    return isShadow && !/^Shadow\s+/i.test(recName) ? `Shadow ${recName}` : recName;
  }

  const alnumClean = clean.replace(/[^a-z0-9]/gi, "");
  const hasBadDigit = /\d/.test(clean.replace(/porygon2/gi, ""));
  if (alnumClean.length < 3 || !/[a-z]/i.test(clean) || hasBadDigit) {
    return "";
  }
  return isShadow ? `Shadow ${clean}` : clean;
}

export function compute4TierMetaWeights(params: {
  nPersonal: number;
  personalCapMax: number;
  hasGblSnapshot: boolean;
  nGblSample: number;
  gblAgeHours: number;
  hasSilphCrowd: boolean;
  nSilphEffective: number;
  limitedStdRawW?: number;
  isShow6?: boolean;
}): FourTierMetaWeightsWeb {
  const cap = Math.min(0.75, Math.max(0.50, params.personalCapMax));
  const wPersonal =
    params.nPersonal > 0
      ? params.isShow6
        ? cap * Math.min(1.0, params.nPersonal / 50.0)
        : cap * (1.0 - Math.exp(-Math.pow(params.nPersonal / 12.5, 1.6)))
      : 0.0;

  if (params.isShow6) {
    const wPvPoke = Math.max(0.0, 1.0 - wPersonal);
    return { wPersonal, wStdCup: 0, wGblLog: 0, wSilphCrowd: 0, wPvPoke };
  }

  const budgetE = Math.max(0.0, 1.0 - wPersonal - 0.10);
  const fGbl =
    params.hasGblSnapshot && params.nGblSample > 0
      ? Math.exp(-Math.max(0.0, params.gblAgeHours - 24.0) / 120.0)
      : 0.0;
  const cGbl =
    params.hasGblSnapshot && params.nGblSample > 0
      ? (params.nGblSample / (params.nGblSample + 40.0)) * fGbl
      : 0.0;
  const uGbl = 0.78 * cGbl;

  const cSilph =
    params.hasSilphCrowd && params.nSilphEffective > 0
      ? params.nSilphEffective / (params.nSilphEffective + 200.0)
      : 0.0;
  const uSilph = (uGbl > 0 ? 0.55 : 0.80) * cSilph;

  const uMid = uGbl + uSilph;
  const scaleMid = uMid > 0.88 ? 0.88 / uMid : 1.0;
  let wGbl = budgetE * uGbl * scaleMid;
  let wSilph = budgetE * uSilph * scaleMid;
  let wPvPoke = Math.max(0.0, 1.0 - wPersonal - wGbl - wSilph);

  let wStdCup = 0.0;
  const limRaw = params.limitedStdRawW || 0;
  if (limRaw > 0) {
    const nonPersonal = Math.max(0.0, 1.0 - wPersonal);
    if (nonPersonal > 0) {
      wStdCup = Math.min(limRaw, nonPersonal * 0.65);
      const shrink = Math.min(1.0, Math.max(0.0, (nonPersonal - wStdCup) / nonPersonal));
      wGbl *= shrink;
      wSilph *= shrink;
      wPvPoke *= shrink;
    }
  }

  const tot = wPersonal + wStdCup + wGbl + wSilph + wPvPoke || 1.0;
  return {
    wPersonal: wPersonal / tot,
    wStdCup: wStdCup / tot,
    wGblLog: wGbl / tot,
    wSilphCrowd: wSilph / tot,
    wPvPoke: wPvPoke / tot
  };
}

export interface BlendedGblSnapshotWeb {
  normLeague: string;
  eloRangeLabel: string;
  effectiveSampleSize: number;
  newestCapturedAtMs: number;
  ageHours: number;
  leadShares: Map<string, number>;
  backShares: Map<string, number>;
  fieldShares: Map<string, number>;
  corePairs: GoBattleLogCorePairWeb[];
  leadBackPairs: GoBattleLogLeadBackPairWeb[];
}

export function resolveGaussianBlendedGblSnapshotWeb(
  normLeague: string,
  userElo?: number | null,
  nowMs: number = Date.now()
): BlendedGblSnapshotWeb | null {
  const all = Object.values(getStoredGoBattleLogSnapshotsWeb()).filter(
    (s) =>
      s &&
      !s.deleted &&
      (Number(s.sampleSizeEstimate) || 0) > 0 &&
      s.fieldShares &&
      Object.keys(s.fieldShares).length > 0 &&
      normalizeLeagueName(s.league) === normLeague
  );
  if (all.length === 0) return null;

  const cleanElo = sanitizeUserEloWeb(userElo ?? getCurrentUserEloWeb());
  let chosen: Array<{ snap: GoBattleLogMetaSnapshotWeb; w: number }> = [];
  if (cleanElo !== null) {
    const ranked = all.filter((s) => String(s.eloBucket).toLowerCase() !== "unranked" && Number(s.maxElo) > 0);
    const inWin = ranked.filter((s) => Number(s.maxElo) >= cleanElo - 150 && Number(s.minElo) <= cleanElo + 150);
    const widened =
      inWin.length > 0
        ? inWin
        : ranked.filter((s) => Number(s.maxElo) >= cleanElo - 300 && Number(s.minElo) <= cleanElo + 300);
    if (widened.length > 0) {
      chosen = widened.map((snap) => {
        const center = (Number(snap.minElo) + Number(snap.maxElo)) * 0.5;
        const gW =
          Math.exp(-0.5 * Math.pow((center - cleanElo) / 100.0, 2)) *
          Math.min(1.0, (Number(snap.sampleSizeEstimate) || 0) / 40.0);
        return { snap, w: Math.max(0.05, gW) };
      });
    }
  }
  if (chosen.length === 0) {
    chosen = all
      .filter((s) => String(s.eloBucket).toLowerCase() === "unranked" || Number(s.maxElo) === 0)
      .map((snap) => ({ snap, w: 1.0 }));
  }
  if (chosen.length === 0) return null;

  const leadAcc = new Map<string, number>();
  const backAcc = new Map<string, number>();
  const fieldAcc = new Map<string, number>();
  const coreAcc = new Map<string, { a: string; b: string; w: number }>();
  const lbAcc = new Map<string, { lead: string; back: string; w: number }>();
  let totalW = 0;
  let totalN = 0;
  let newestMs = 0;
  let minB = Infinity;
  let maxB = 0;
  let unrankedOnly = true;

  for (const { snap, w } of chosen) {
    if (w <= 0) continue;
    totalW += w;
    totalN += Number(snap.sampleSizeEstimate) || 0;
    if ((Number(snap.capturedAtMs) || 0) > newestMs) newestMs = Number(snap.capturedAtMs) || 0;
    if (String(snap.eloBucket).toLowerCase() !== "unranked" && Number(snap.maxElo) > 0) {
      unrankedOnly = false;
      if (Number(snap.minElo) < minB) minB = Number(snap.minElo);
      if (Number(snap.maxElo) > maxB) maxB = Number(snap.maxElo);
    }
    for (const [sp, sh] of Object.entries(snap.leadShares || {})) {
      const c = canonicalizeMetaPokemonName(sp, normLeague) || sp.trim();
      const v = Number(sh) || 0;
      if (c && v > 0) leadAcc.set(c, (leadAcc.get(c) || 0) + w * v);
    }
    for (const [sp, sh] of Object.entries(snap.backShares || {})) {
      const c = canonicalizeMetaPokemonName(sp, normLeague) || sp.trim();
      const v = Number(sh) || 0;
      if (c && v > 0) backAcc.set(c, (backAcc.get(c) || 0) + w * v);
    }
    for (const [sp, sh] of Object.entries(snap.fieldShares || {})) {
      const c = canonicalizeMetaPokemonName(sp, normLeague) || sp.trim();
      const v = Number(sh) || 0;
      if (c && v > 0) fieldAcc.set(c, (fieldAcc.get(c) || 0) + w * v);
    }
    for (const cp of snap.corePairs || []) {
      const a = canonicalizeMetaPokemonName(cp.a, normLeague) || cp.a.trim();
      const b = canonicalizeMetaPokemonName(cp.b, normLeague) || cp.b.trim();
      const sh = Number(cp.share) || 0;
      if (a && b && sh > 0) {
        const [p1, p2] = a.localeCompare(b) <= 0 ? [a, b] : [b, a];
        const k = `${p1}|${p2}`;
        const prev = coreAcc.get(k);
        coreAcc.set(k, { a: p1, b: p2, w: (prev?.w || 0) + w * sh });
      }
    }
    for (const lb of snap.leadBackPairs || []) {
      const l = canonicalizeMetaPokemonName(lb.lead, normLeague) || lb.lead.trim();
      const b = canonicalizeMetaPokemonName(lb.back, normLeague) || lb.back.trim();
      const sh = Number(lb.share) || 0;
      if (l && b && sh > 0) {
        const k = `${l}->${b}`;
        const prev = lbAcc.get(k);
        lbAcc.set(k, { lead: l, back: b, w: (prev?.w || 0) + w * sh });
      }
    }
  }
  if (fieldAcc.size === 0 || totalW <= 0) return null;

  const normMap = (m: Map<string, number>): Map<string, number> => {
    let s = 0;
    for (const v of m.values()) s += v;
    if (s <= 0) return new Map();
    const out = new Map<string, number>();
    for (const [k, v] of m.entries()) out.set(k, v / s);
    return out;
  };

  return {
    normLeague,
    eloRangeLabel: unrankedOnly || !Number.isFinite(minB) ? "Unranked" : `${minB}–${maxB}`,
    effectiveSampleSize: totalN,
    newestCapturedAtMs: newestMs,
    ageHours: newestMs > 0 ? Math.max(0, (nowMs - newestMs) / 3_600_000) : 0,
    leadShares: normMap(leadAcc),
    backShares: normMap(backAcc),
    fieldShares: normMap(fieldAcc),
    corePairs: Array.from(coreAcc.values())
      .sort((a, b) => b.w - a.w)
      .slice(0, 40)
      .map((x) => ({ a: x.a, b: x.b, share: x.w / totalW })),
    leadBackPairs: Array.from(lbAcc.values())
      .sort((a, b) => b.w - a.w)
      .slice(0, 40)
      .map((x) => ({ lead: x.lead, back: x.back, share: x.w / totalW }))
  };
}

/**
 * Computes the Blended Opponent Distribution P_lead(p) and P_field(p)
 * bound strictly to the current season's battle logs for the specified league,
 * using a Meta Depth of 100 Pokémon for evaluating Battle Rankings:
 * 1. Linear Confidence Ramp (0..50 matches): w_hist = 0.70 * min(1, N / 50), w_meta = 1 - w_hist
 * 2. PvPoke Top-100 Meta Prior P_meta(p) with rank exponential decay W_meta(r) = exp(-0.05 * (r - 1))
 * 3. Battle Log Recency Decay P_hist_lead(p) & P_hist_field(p) with newest-first match index k = 1..N
 *    weighted by the identical exponential decay W_hist(k) = exp(-0.05 * (k - 1)).
 */
export function computeBlendedSeasonMeta(
  league: string,
  seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>,
  currentSeason?: { startMs: number; endMs: number } | number,
  endMsArg?: number,
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null,
  disableCrowd: boolean = false
): BlendedSeasonMetaDistribution {
  const normLeague = normalizeLeagueName(league);
  const seasonBounds =
    typeof currentSeason === "number"
      ? { startMs: currentSeason, endMs: typeof endMsArg === "number" ? endMsArg : Number.MAX_SAFE_INTEGER }
      : currentSeason;

  // Meta depth of 100 for evaluating team and role battle rankings
  const metaSpecies = getLeagueTopMetaSpeciesNames(normLeague, 100);
  const eligibleLowerSet = new Set(metaSpecies.map((m) => (canonicalizeMetaPokemonName(m, normLeague) || m).toLowerCase()));
  const pMeta = new Map<string, number>();
  let totalMetaWeight = 0;
  metaSpecies.forEach((monName, idx) => {
    const canon = canonicalizeMetaPokemonName(monName, normLeague) || monName;
    const w = Math.exp(-0.05 * idx);
    pMeta.set(canon, (pMeta.get(canon) || 0) + w);
    totalMetaWeight += w;
  });
  if (totalMetaWeight > 0) {
    for (const [k, v] of pMeta.entries()) {
      pMeta.set(k, v / totalMetaWeight);
    }
  }

  let logCapPct = getResolvedPersonalMetaCapPctWeb();
  let decayLambda = 0.05;
  let limStdBlendPct = 50; // 50% default starting point of fade for GBL Blind 3 Limited Cups
  let limStdDecay = 0.10; // Fast (0.10) default fade decay
  try {
    if (typeof localStorage !== "undefined") {
      const savedLam = Number(localStorage.getItem("gbl_meta_recency_decay_lambda"));
      if (!Number.isNaN(savedLam) && savedLam > 0 && savedLam <= 0.25) decayLambda = savedLam;
      const savedStdPct = localStorage.getItem("gbl_limited_std_blend_pct_gbl_v601") ?? localStorage.getItem("gbl_limited_std_blend_pct_gbl");
      if (savedStdPct !== null) {
        const n = Number(savedStdPct);
        if (!Number.isNaN(n) && n >= 0 && n <= 100) limStdBlendPct = n;
      }
      const savedStdDec = Number(localStorage.getItem("gbl_limited_std_decay_gbl_v601") ?? localStorage.getItem("gbl_limited_std_decay_gbl"));
      if (!Number.isNaN(savedStdDec) && savedStdDec > 0 && savedStdDec <= 0.30) limStdDecay = savedStdDec;
    }
  } catch {}

  // Filter logs strictly to current season & matching league, sorted newest-first (k = 1 most recent)
  const matchingLogs = (seasonBattleLogs || [])
    .filter((entry) => {
      if (!entry || !Array.isArray(entry.opponents) || entry.opponents.length === 0) return false;
      const entryLeague = normalizeLeagueName(entry.league || "");
      if (entryLeague !== normLeague) return false;
      if (seasonBounds && seasonBounds.startMs > 0 && seasonBounds.endMs > seasonBounds.startMs) {
        if (entry.timestampMs < seasonBounds.startMs || entry.timestampMs > seasonBounds.endMs) {
          return false;
        }
      }
      const firstOpp = canonicalizeMetaPokemonName(entry.opponents[0], normLeague);
      return Boolean(firstOpp);
    })
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const isGblLimitedCup =
    !isBattleFrontierLeague(normLeague) &&
    normLeague !== "GREAT LEAGUE" &&
    normLeague !== "ULTRA LEAGUE" &&
    normLeague !== "MASTER LEAGUE";
  const cpCap = getLeagueCpCap(normLeague);
  const sameCpStdLeague = cpCap <= 1500 ? "GREAT LEAGUE" : cpCap <= 2500 ? "ULTRA LEAGUE" : "MASTER LEAGUE";

  const matchingStdLogs = isGblLimitedCup
    ? (seasonBattleLogs || [])
        .filter((entry) => {
          if (!entry || !Array.isArray(entry.opponents) || entry.opponents.length === 0) return false;
          const entryLeague = normalizeLeagueName(entry.league || "");
          if (entryLeague !== sameCpStdLeague) return false;
          if (seasonBounds && seasonBounds.startMs > 0 && seasonBounds.endMs > seasonBounds.startMs) {
            if (entry.timestampMs < seasonBounds.startMs || entry.timestampMs > seasonBounds.endMs) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => b.timestampMs - a.timestampMs)
    : [];

  const pHistLead = new Map<string, number>();
  const pHistField = new Map<string, number>();
  let totalHistLeadWeight = 0;
  let totalHistFieldWeight = 0;

  matchingLogs.forEach((entry, idx) => {
    const wMatch = Math.exp(-decayLambda * idx);
    const leadOpp = canonicalizeMetaPokemonName(entry.opponents[0] || "", normLeague);
    if (leadOpp) {
      pHistLead.set(leadOpp, (pHistLead.get(leadOpp) || 0) + wMatch);
      totalHistLeadWeight += wMatch;
    }
    entry.opponents.slice(0, 3).forEach((rawOpp) => {
      const oppName = canonicalizeMetaPokemonName(rawOpp || "", normLeague);
      if (oppName) {
        pHistField.set(oppName, (pHistField.get(oppName) || 0) + wMatch);
        totalHistFieldWeight += wMatch;
      }
    });
  });

  if (totalHistLeadWeight > 0) {
    for (const [k, v] of pHistLead.entries()) pHistLead.set(k, v / totalHistLeadWeight);
  }
  if (totalHistFieldWeight > 0) {
    for (const [k, v] of pHistField.entries()) pHistField.set(k, v / totalHistFieldWeight);
  }

  const pStdLead = new Map<string, number>();
  const pStdField = new Map<string, number>();
  let totalStdLeadWeight = 0;
  let totalStdFieldWeight = 0;

  matchingStdLogs.forEach((entry, idx) => {
    const wMatch = Math.exp(-decayLambda * idx);
    const eligibleOpps = entry.opponents
      .slice(0, 3)
      .map((raw) => canonicalizeMetaPokemonName(raw || "", normLeague))
      .filter((name) => Boolean(name) && (eligibleLowerSet.size === 0 || eligibleLowerSet.has(name.toLowerCase())));
    if (eligibleOpps[0]) {
      pStdLead.set(eligibleOpps[0], (pStdLead.get(eligibleOpps[0]) || 0) + wMatch);
      totalStdLeadWeight += wMatch;
    }
    eligibleOpps.forEach((oppName) => {
      pStdField.set(oppName, (pStdField.get(oppName) || 0) + wMatch);
      totalStdFieldWeight += wMatch;
    });
  });

  if (totalStdLeadWeight > 0) {
    for (const [k, v] of pStdLead.entries()) pStdLead.set(k, v / totalStdLeadWeight);
  }
  if (totalStdFieldWeight > 0) {
    for (const [k, v] of pStdField.entries()) pStdField.set(k, v / totalStdFieldWeight);
  }

  const effCrowd =
    disableCrowd
      ? null
      : crowdSnapshot !== undefined
      ? crowdSnapshot
      : getCachedCrowdEloMetaForLeague(normLeague, getCurrentUserEloWeb());

  const pCrowdLead = new Map<string, number>();
  const pCrowdField = new Map<string, number>();
  let totalCrowdLeadWeight = 0;
  let totalCrowdFieldWeight = 0;
  if (effCrowd) {
    for (const [rawSp, rawSh] of Object.entries(effCrowd.fieldShares || {})) {
      const sh = Number(rawSh) || 0;
      if (sh <= 0) continue;
      const canon = canonicalizeMetaPokemonName(rawSp, normLeague) || rawSp.trim();
      if (!canon) continue;
      pCrowdField.set(canon, (pCrowdField.get(canon) || 0) + sh);
      totalCrowdFieldWeight += sh;
    }
    for (const [rawSp, rawSh] of Object.entries(effCrowd.leadShares || {})) {
      const sh = Number(rawSh) || 0;
      if (sh <= 0) continue;
      const canon = canonicalizeMetaPokemonName(rawSp, normLeague) || rawSp.trim();
      if (!canon) continue;
      pCrowdLead.set(canon, (pCrowdLead.get(canon) || 0) + sh);
      totalCrowdLeadWeight += sh;
    }
    if (totalCrowdFieldWeight > 0) {
      for (const [k, v] of pCrowdField.entries()) pCrowdField.set(k, v / totalCrowdFieldWeight);
    }
    if (totalCrowdLeadWeight > 0) {
      for (const [k, v] of pCrowdLead.entries()) pCrowdLead.set(k, v / totalCrowdLeadWeight);
    }
  }
  const hasValidCrowd =
    Boolean(effCrowd) &&
    (Number(effCrowd?.effectiveSampleSize) || 0) > 0 &&
    pCrowdField.size > 0;

  const isShow6Mode = isBattleFrontierLeague(normLeague);
  const gblBlend =
    !isShow6Mode && !disableCrowd
      ? resolveGaussianBlendedGblSnapshotWeb(normLeague, getCurrentUserEloWeb())
      : null;
  const pGblLead = new Map<string, number>();
  const pGblField = new Map<string, number>();
  let totalGblLeadW = 0;
  let totalGblFieldW = 0;
  if (gblBlend) {
    for (const [sp, sh] of gblBlend.fieldShares.entries()) {
      const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
      if (c && sh > 0) {
        pGblField.set(c, (pGblField.get(c) || 0) + sh);
        totalGblFieldW += sh;
      }
    }
    for (const [sp, sh] of gblBlend.leadShares.entries()) {
      const c = canonicalizeMetaPokemonName(sp, normLeague) || sp;
      if (c && sh > 0) {
        pGblLead.set(c, (pGblLead.get(c) || 0) + sh);
        totalGblLeadW += sh;
      }
    }
    if (totalGblFieldW > 0) for (const [k, v] of pGblField.entries()) pGblField.set(k, v / totalGblFieldW);
    if (totalGblLeadW > 0) for (const [k, v] of pGblLead.entries()) pGblLead.set(k, v / totalGblLeadW);
  }
  const hasValidGbl = Boolean(gblBlend) && (gblBlend?.effectiveSampleSize || 0) > 0 && pGblField.size > 0;

  const N = matchingLogs.length;
  const rawWStd =
    isGblLimitedCup && totalStdFieldWeight > 0
      ? (limStdBlendPct / 100.0) * Math.exp(-limStdDecay * N)
      : 0;
  const tiers = compute4TierMetaWeights({
    nPersonal: N,
    personalCapMax: logCapPct / 100.0,
    hasGblSnapshot: hasValidGbl,
    nGblSample: gblBlend?.effectiveSampleSize || 0,
    gblAgeHours: gblBlend?.ageHours || 0,
    hasSilphCrowd: hasValidCrowd,
    nSilphEffective: Number(effCrowd?.effectiveSampleSize) || 0,
    limitedStdRawW: rawWStd,
    isShow6: isShow6Mode
  });
  const wHist = tiers.wPersonal;
  const wStd = tiers.wStdCup;
  const wGblLog = tiers.wGblLog;
  const wCrowd = tiers.wSilphCrowd;
  const wMeta = tiers.wPvPoke;

  const allLeadSpecies = new Set<string>([
    ...pMeta.keys(),
    ...pHistLead.keys(),
    ...pStdLead.keys(),
    ...(hasValidGbl ? pGblLead.keys() : []),
    ...(hasValidGbl ? pGblField.keys() : []),
    ...(hasValidCrowd ? pCrowdLead.keys() : []),
    ...(hasValidCrowd ? pCrowdField.keys() : [])
  ]);
  const allFieldSpecies = new Set<string>([
    ...pMeta.keys(),
    ...pHistField.keys(),
    ...pStdField.keys(),
    ...(hasValidGbl ? pGblField.keys() : []),
    ...(hasValidCrowd ? pCrowdField.keys() : [])
  ]);

  const leadProbabilities = new Map<string, number>();
  const fieldProbabilities = new Map<string, number>();

  let sumLead = 0;
  for (const sp of allLeadSpecies) {
    const mP = pMeta.get(sp) || 0;
    const hP = totalHistLeadWeight > 0 ? pHistLead.get(sp) || 0 : mP;
    const sP = totalStdLeadWeight > 0 ? pStdLead.get(sp) || 0 : mP;
    const gP = !hasValidGbl
      ? mP
      : totalGblLeadW > 0
      ? pGblLead.get(sp) || 0
      : pGblField.get(sp) || 0;
    const cP = !hasValidCrowd
      ? mP
      : totalCrowdLeadWeight > 0
      ? pCrowdLead.get(sp) || 0
      : pCrowdField.get(sp) || 0;
    const val = wHist * hP + wStd * sP + wGblLog * gP + wCrowd * cP + wMeta * mP;
    if (val > 0) {
      leadProbabilities.set(sp, val);
      sumLead += val;
    }
  }
  if (sumLead > 0) {
    for (const [k, v] of leadProbabilities.entries()) leadProbabilities.set(k, v / sumLead);
  }

  let sumField = 0;
  for (const sp of allFieldSpecies) {
    const mP = pMeta.get(sp) || 0;
    const hP = totalHistFieldWeight > 0 ? pHistField.get(sp) || 0 : mP;
    const sP = totalStdFieldWeight > 0 ? pStdField.get(sp) || 0 : mP;
    const gP = hasValidGbl ? pGblField.get(sp) || 0 : mP;
    const cP = hasValidCrowd ? pCrowdField.get(sp) || 0 : mP;
    const val = wHist * hP + wStd * sP + wGblLog * gP + wCrowd * cP + wMeta * mP;
    if (val > 0) {
      fieldProbabilities.set(sp, val);
      sumField += val;
    }
  }
  if (sumField > 0) {
    for (const [k, v] of fieldProbabilities.entries()) fieldProbabilities.set(k, v / sumField);
  }

  return {
    league: normLeague,
    seasonMatchCount: N,
    wHist,
    wMeta: wMeta + wCrowd + wGblLog,
    leadProbabilities,
    fieldProbabilities,
    crowdWeightPct: Math.round(wCrowd * 100),
    crowdMatchCount: hasValidCrowd ? Number(effCrowd?.totalRows) || 0 : 0,
    crowdTargetElo: hasValidCrowd ? (effCrowd?.eloBucket ?? null) : null,
    gblLogWeightPct: Math.round(wGblLog * 100),
    gblLogSampleCount: hasValidGbl ? gblBlend?.effectiveSampleSize || 0 : 0,
    gblLogEloRangeLabel: hasValidGbl ? (gblBlend?.eloRangeLabel ?? null) : null,
    gblLogAgeHours: hasValidGbl ? (gblBlend?.ageHours ?? null) : null,
    pvpokeWeightPct: Math.round(wMeta * 100),
    stdCupWeightPct: Math.round(wStd * 100)
  };
}

export interface SlotEvaluatedMetrics {
  leadBr: number;
  swapMeanBr: number;
  swapSigmaBr: number;
  swapBr: number;
  closerBr: number;
  baitScore: number;
  closerScore: number;
  weaknesses: string[];
  doubleWeaknesses: string[];
  resistances: string[];
}

export function evaluateSingleSlotAgainstBlendedMeta(
  member: TeamMember,
  league: string,
  blendedMeta: BlendedSeasonMetaDistribution
): SlotEvaluatedMetrics {
  const resolved = resolveCombatPokemonForEngine(member, league);
  const myTypes = resolved.stats.types;

  const weaknesses: string[] = [];
  const doubleWeaknesses: string[] = [];
  const resistances: string[] = [];

  for (const atkType of ALL_18_TYPES) {
    const mult = getTypeMultiplier(atkType, myTypes);
    if (mult >= 1.55) {
      weaknesses.push(atkType);
      if (mult >= 2.2) {
        doubleWeaknesses.push(atkType);
      }
    } else if (mult <= 0.65) {
      resistances.push(atkType);
    }
  }

  let leadMean = 0;
  for (const [oppName, prob] of blendedMeta.leadProbabilities.entries()) {
    const pw = evaluatePositionWeightedBr(member, oppName, league);
    leadMean += prob * pw.leadBr;
  }

  let swapMean = 0;
  const swapEntries: Array<{ prob: number; val: number }> = [];
  let closerMean = 0;

  for (const [oppName, prob] of blendedMeta.fieldProbabilities.entries()) {
    const pw = evaluatePositionWeightedBr(member, oppName, league);
    swapMean += prob * pw.swapBr;
    swapEntries.push({ prob, val: pw.swapBr });
    closerMean += prob * pw.closerBr;
  }

  let swapVariance = 0;
  for (const item of swapEntries) {
    const diff = item.val - swapMean;
    swapVariance += item.prob * diff * diff;
  }
  const swapSigma = Math.sqrt(Math.max(0, swapVariance));
  const swapBr = Math.round(swapMean - 0.5 * swapSigma);

  // Bait vs Closer score for ABB ordering
  const ept = (resolved.fastMove.energyGain || 6) / Math.max(1, resolved.fastMove.turns || 2);
  const minEnergy = Math.min(
    ...resolved.chargedMoves.map((cm) => cm.energyCost || 50),
    50
  );
  const maxPower = Math.max(
    ...resolved.chargedMoves.map((cm) => cm.power || 75),
    75
  );
  const baitScore = swapBr + ept * 18 + (60 - minEnergy) * 1.4;
  const closerScore = closerMean + maxPower * 0.45 + (resolved.isShadow ? 18 : 0);

  return {
    leadBr: Math.round(leadMean),
    swapMeanBr: Math.round(swapMean),
    swapSigmaBr: Math.round(swapSigma),
    swapBr,
    closerBr: Math.round(closerMean),
    baitScore,
    closerScore,
    weaknesses,
    doubleWeaknesses,
    resistances
  };
}

export interface TeamDetectionResult {
  orderedPokemon: TeamMember[];
  archetype: "ABB" | "ABC" | "DUO";
  sharedWeaknesses: string[];
  leadAggBr: number;
  machineAggBr: number;
  safeSwapBr: number;
  closerSwapBr: number;
  closerBr: number;
  seasonMatchCount: number;
  wHistPct: number;
  wMetaPct: number;
  slotMetrics: Array<{
    leadBr: number;
    swapBr: number;
    closerBr: number;
    roleCode: string;
    roleLabel: string;
  }>;
  topMetaTargetsTotal: number;
  topMetaWinsCount: number;
  keyMetaTargetsBeaten: string[];
  keyThreats: string[];
  coreBreakers: string[];
  altMovesetSlots: AntiMetaAltMovesetInfo[];
  synergySummary: string;
  reasonSummary: string;
}

/**
 * Evaluates a 3-Pokémon team (either in its current order or with Auto-Detect & Order):
 * - Supports ABB, ABC, and Duo-Core (DUO) competitive archetypes:
 *   - ABB: Two backline meta counters (B1 Bait Swap & B2 Sweeper) share >= 2 weaknesses (or >= 1 double weakness)
 *     that Slot 1 (Lead A Protector) resists.
 *   - DUO (Duo-Core): Slot 1 ([Core 1] Lead) and Slot 3 ([Core 2] Co-Core) act as symmetric Yin & Yang opposite
 *     attackers that reciprocally cover each other's weaknesses (Slot 1 counters what Slot 3 loses to, and Slot 3
 *     counters what Slot 1 loses to, allowing 1st and 3rd to be swapped to adapt to daily micro-meta shifts), while
 *     Slot 2 ([Pivot] Safe Swap) is a high-consistency Safe Switch that covers Lead's losses and avoids hard losses
 *     so Core 1 or Core 2 can return to farm down for an energy advantage.
 *   - ABC: Slot 1 counters most common leads, Slot 2 is the Safe Switch, and Slot 3 hard-counters what Lead loses to.
 */
export function evaluateOrAutoOrderTeam(
  members: TeamMember[],
  league: string,
  optionsOrLogs?:
    | {
        reorderSlots?: boolean;
        manualArchetypeOverride?: "ABB" | "ABC" | "DUO";
        seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>;
        currentSeason?: { startMs: number; endMs: number };
        cachedBlendedMeta?: BlendedSeasonMetaDistribution;
      }
    | Array<{ timestampMs: number; league: string; opponents: string[] }>,
  seasonStartMs?: number,
  seasonEndMs?: number,
  reorderSlotsArg?: boolean,
  manualArchetypeOverrideArg?: "ABB" | "ABC" | "DUO"
): TeamDetectionResult {
  const isArrayArg = Array.isArray(optionsOrLogs);
  const options = isArrayArg
    ? {
        seasonBattleLogs: optionsOrLogs,
        currentSeason:
          typeof seasonStartMs === "number" && typeof seasonEndMs === "number"
            ? { startMs: seasonStartMs, endMs: seasonEndMs }
            : undefined,
        reorderSlots: reorderSlotsArg ?? false,
        manualArchetypeOverride: manualArchetypeOverrideArg
      }
    : optionsOrLogs;

  const reorderSlots = options?.reorderSlots ?? false;
  const blendedMeta =
    options?.cachedBlendedMeta ||
    computeBlendedSeasonMeta(league, options?.seasonBattleLogs, options?.currentSeason);

  const safeMembers = (members || []).slice(0, 3);
  if (safeMembers.length < 3) {
    return {
      orderedPokemon: safeMembers,
      archetype: options?.manualArchetypeOverride || "ABC",
      sharedWeaknesses: [],
      leadAggBr: 500,
      machineAggBr: 600,
      safeSwapBr: 500,
      closerSwapBr: 500,
      closerBr: 500,
      seasonMatchCount: blendedMeta.seasonMatchCount,
      wHistPct: Math.round(blendedMeta.wHist * 100),
      wMetaPct: Math.round(blendedMeta.wMeta * 100),
      slotMetrics: [],
      topMetaTargetsTotal: 25,
      topMetaWinsCount: 0,
      keyMetaTargetsBeaten: [],
      keyThreats: [],
      coreBreakers: [],
      altMovesetSlots: [],
      synergySummary: "Enter 3 Pokémon to evaluate team archetype and aggregate ratings.",
      reasonSummary: "Enter 3 Pokémon to evaluate team archetype and aggregate ratings."
    };
  }

  const evals = safeMembers.map((m) => evaluateSingleSlotAgainstBlendedMeta(m, league, blendedMeta));

  // Audit all 3 pairs for ABB candidate: pair (i, j) with remaining k as Lead A
  const pairCandidates: Array<{
    leadIdx: number;
    bPairIndices: [number, number];
    sharedWeaknesses: string[];
    resistedCount: number;
    allResisted: boolean;
    score: number;
  }> = [];

  // Audit all 3 pairs for DUO-CORE (Yin & Yang symmetric pair i, j with k as Safe Swap Pivot in Slot 2)
  const duoCandidates: Array<{
    pivotIdx: number;
    corePairIndices: [number, number];
    recipPct: number;
    score: number;
  }> = [];

  const indexTriples: Array<[number, number, number]> = [
    [0, 1, 2], // k = 0, pair = (1, 2)
    [1, 0, 2], // k = 1, pair = (0, 2)
    [2, 0, 1]  // k = 2, pair = (0, 1)
  ];

  for (const [k, i, j] of indexTriples) {
    const wI = new Set(evals[i].weaknesses);
    const rI = new Set(evals[i].resistances);
    const rJ = new Set(evals[j].resistances);
    const shared = evals[j].weaknesses.filter((w) => wI.has(w));

    // 1. Check ABB qualification (k = Lead A, i & j = B1/B2 backline)
    if (shared.length > 0) {
      const hasSharedDouble = shared.some(
        (w) => evals[i].doubleWeaknesses.includes(w) || evals[j].doubleWeaknesses.includes(w)
      );
      const qualifiesWeaknessOverlap = shared.length >= 2 || (shared.length >= 1 && hasSharedDouble);
      if (qualifiesWeaknessOverlap) {
        const leadResists = new Set(evals[k].resistances);
        const leadWeaks = new Set(evals[k].weaknesses);
        const resistedByLead = shared.filter((w) => leadResists.has(w));
        const leadNotWeakToAny = shared.every((w) => !leadWeaks.has(w));
        const allResisted =
          resistedByLead.length === shared.length ||
          (resistedByLead.length >= 1 && leadNotWeakToAny && shared.length >= 2);

        if (allResisted) {
          const score = shared.length * 100 + resistedByLead.length * 50 + (k === 0 ? 15 : 0);
          pairCandidates.push({
            leadIdx: k,
            bPairIndices: [i, j],
            sharedWeaknesses: shared,
            resistedCount: resistedByLead.length,
            allResisted: true,
            score
          });
        }
      }
    }

    // 2. Check DUO-CORE qualification (i & j = symmetric Yin & Yang Core 1/Core 2, k = Safe Swap Pivot in Slot 2)
    const iCoversJCount = evals[j].weaknesses.filter((w) => rI.has(w)).length;
    const jCoversICount = evals[i].weaknesses.filter((w) => rJ.has(w)).length;
    const iCoversJRatio = evals[j].weaknesses.length > 0 ? iCoversJCount / evals[j].weaknesses.length : 0;
    const jCoversIRatio = evals[i].weaknesses.length > 0 ? jCoversICount / evals[i].weaknesses.length : 0;
    const avgRecipRatio = (iCoversJRatio + jCoversIRatio) / 2;
    const recipPct = Math.round(avgRecipRatio * 100);

    // Yin & Yang opposite attackers: low weakness overlap (<= 1), strong two-way reciprocal coverage, and solid Pivot Safe Swap
    if (
      shared.length <= 1 &&
      iCoversJRatio >= 0.45 &&
      jCoversIRatio >= 0.45 &&
      avgRecipRatio >= 0.58 &&
      evals[k].swapBr >= 485
    ) {
      const duoScore =
        recipPct * 2.2 +
        evals[k].swapBr * 0.45 +
        (evals[i].leadBr + evals[j].leadBr + evals[i].closerBr + evals[j].closerBr) * 0.15 +
        (k === 1 ? 18 : 0);
      duoCandidates.push({
        pivotIdx: k,
        corePairIndices: [i, j],
        recipPct,
        score: duoScore
      });
    }
  }

  pairCandidates.sort((a, b) => b.score - a.score);
  duoCandidates.sort((a, b) => b.score - a.score);
  const bestAbbCandidate = pairCandidates[0];
  const bestDuoCandidate = duoCandidates[0];

  const resolvedArchetype: "ABB" | "ABC" | "DUO" =
    options?.manualArchetypeOverride ||
    (bestAbbCandidate ? "ABB" : bestDuoCandidate ? "DUO" : "ABC");

  let finalOrderIndices: [number, number, number] = [0, 1, 2];
  let detectedSharedWeaknesses: string[] = bestAbbCandidate?.sharedWeaknesses || [];

  if (reorderSlots) {
    if (resolvedArchetype === "ABB") {
      const leadIdx = bestAbbCandidate ? bestAbbCandidate.leadIdx : 0;
      const [bA, bB] = bestAbbCandidate
        ? bestAbbCandidate.bPairIndices
        : ([1, 2] as [number, number]);

      // Order B1 (Bait Swap in Slot 2) vs B2 (Sweeper/Closer in Slot 3):
      // B1 should have higher Swap BR / faster bait pressure relative to its closer score
      const aBaitAdvantage = evals[bA].baitScore - evals[bA].closerScore * 0.35;
      const bBaitAdvantage = evals[bB].baitScore - evals[bB].closerScore * 0.35;
      if (aBaitAdvantage >= bBaitAdvantage) {
        finalOrderIndices = [leadIdx, bA, bB];
      } else {
        finalOrderIndices = [leadIdx, bB, bA];
      }
    } else if (resolvedArchetype === "DUO") {
      if (bestDuoCandidate) {
        const pivotIdx = bestDuoCandidate.pivotIdx;
        const [cA, cB] = bestDuoCandidate.corePairIndices;
        // Put the core partner with higher Lead BR in Slot 1 (or keep Slot 0 if nearly tied)
        const cALeadScore = evals[cA].leadBr + (cA === 0 ? 8 : 0);
        const cBLeadScore = evals[cB].leadBr + (cB === 0 ? 8 : 0);
        if (cALeadScore >= cBLeadScore) {
          finalOrderIndices = [cA, pivotIdx, cB];
        } else {
          finalOrderIndices = [cB, pivotIdx, cA];
        }
      } else {
        // Fallback DUO ordering: highest Swap BR in Slot 2 (Pivot), remaining two as Core 1 & Core 2
        let bestPivot = 1;
        if (evals[2].swapBr > evals[1].swapBr && evals[2].swapBr >= evals[0].swapBr) bestPivot = 2;
        else if (evals[0].swapBr > evals[1].swapBr + 18) bestPivot = 0;
        const cores = [0, 1, 2].filter((idx) => idx !== bestPivot) as [number, number];
        if (evals[cores[0]].leadBr >= evals[cores[1]].leadBr) {
          finalOrderIndices = [cores[0], bestPivot, cores[1]];
        } else {
          finalOrderIndices = [cores[1], bestPivot, cores[0]];
        }
      }
    } else {
      // ABC: Keep Slot 1 (index 0) fixed as Lead; put higher Swap BR in Slot 2
      if (evals[2].swapBr > evals[1].swapBr) {
        finalOrderIndices = [0, 2, 1];
      } else {
        finalOrderIndices = [0, 1, 2];
      }
    }
  } else if (resolvedArchetype === "ABB" && !bestAbbCandidate) {
    // Check shared weaknesses between current slots 1 and 2
    const w1 = new Set(evals[1].weaknesses);
    detectedSharedWeaknesses = evals[2].weaknesses.filter((w) => w1.has(w));
  }

  const orderedPokemon = finalOrderIndices.map((idx) => safeMembers[idx]);
  const orderedEvals = finalOrderIndices.map((idx) => evals[idx]);

  const leadAggBr = orderedEvals[0].leadBr;
  const safeSwapBr = orderedEvals[1].swapBr;
  const closerSwapBr = orderedEvals[2].swapBr;
  const closerBr = orderedEvals[2].closerBr;

  // Compute Core Coverage BR (Core BR) and cache per-opponent position-weighted ratings
  let machineAggSum = 0;
  const pwByOpp0 = new Map<string, number>();
  const pwByOpp1 = new Map<string, number>();
  const pwByOpp2 = new Map<string, number>();

  for (const [oppName, prob] of blendedMeta.fieldProbabilities.entries()) {
    const r0 = evaluatePositionWeightedBr(orderedPokemon[0], oppName, league).leadBr;
    const r1 = evaluatePositionWeightedBr(orderedPokemon[1], oppName, league).swapBr;
    const r2 = evaluatePositionWeightedBr(orderedPokemon[2], oppName, league).closerBr;
    pwByOpp0.set(oppName, r0);
    pwByOpp1.set(oppName, r1);
    pwByOpp2.set(oppName, r2);
    machineAggSum += prob * Math.max(r0, r1, r2);
  }
  const machineAggBr = Math.round(machineAggSum);

  // Top 50 Meta Threats Audit (Key Wins, Key Threats with BRs, Core Breakers with BRs)
  const sortedFieldOpps = Array.from(blendedMeta.fieldProbabilities.entries())
    .sort((a, b) => b[1] - a[1])
    .map((e) => e[0]);
  const top50MetaThreats =
    sortedFieldOpps.length >= 50
      ? sortedFieldOpps.slice(0, 50)
      : getLeagueTopMetaSpeciesNames(league, 50);
  const targetAuditTotal = top50MetaThreats.length || 50;

  const beatenTargets: string[] = [];
  const coreBreakers: string[] = [];
  const keyThreats: string[] = [];
  const rawBreakerNames = new Set<string>();
  const seenThreatLower = new Set<string>();

  for (const threat of top50MetaThreats) {
    const canonThreat = canonicalizeMetaPokemonName(threat, league) || threat;
    const threatKey = canonThreat.toLowerCase();
    if (!threatKey || seenThreatLower.has(threatKey)) continue;
    seenThreatLower.add(threatKey);
    const r0 = pwByOpp0.get(threat) ?? evaluatePositionWeightedBr(orderedPokemon[0], canonThreat, league).leadBr;
    const r1 = pwByOpp1.get(threat) ?? evaluatePositionWeightedBr(orderedPokemon[1], canonThreat, league).swapBr;
    const r2 = pwByOpp2.get(threat) ?? evaluatePositionWeightedBr(orderedPokemon[2], canonThreat, league).closerBr;
    const maxBr = Math.max(r0, r1, r2);
    const minBackBr = Math.min(r1, r2);

    // Threat's BR against each team member (Slot 1 / Slot 2 / Slot 3)
    const tBr0 = Math.round(1000 - r0);
    const tBr1 = Math.round(1000 - r1);
    const tBr2 = Math.round(1000 - r2);
    const threatWithBrs = `${canonThreat}(${tBr0}/${tBr1}/${tBr2})`;

    if (maxBr >= 525) {
      beatenTargets.push(canonThreat);
    }

    if (r0 < 495 && r1 < 495 && r2 < 495) {
      rawBreakerNames.add(canonThreat);
      coreBreakers.push(threatWithBrs);
    } else if ((r0 < 475 && minBackBr < 485) || maxBr < 512) {
      keyThreats.push(threatWithBrs);
    }
  }

  if (keyThreats.length === 0) {
    const sortedTough = [...top50MetaThreats]
      .filter((t) => !rawBreakerNames.has(t))
      .map((t) => {
        const r0 = pwByOpp0.get(t) ?? evaluatePositionWeightedBr(orderedPokemon[0], t, league).leadBr;
        const r1 = pwByOpp1.get(t) ?? evaluatePositionWeightedBr(orderedPokemon[1], t, league).swapBr;
        const r2 = pwByOpp2.get(t) ?? evaluatePositionWeightedBr(orderedPokemon[2], t, league).closerBr;
        const tBr0 = Math.round(1000 - r0);
        const tBr1 = Math.round(1000 - r1);
        const tBr2 = Math.round(1000 - r2);
        return {
          formatted: `${t}(${tBr0}/${tBr1}/${tBr2})`,
          score: Math.min(r0, (r1 + r2) / 2) + Math.max(r0, r1, r2) * 0.35
        };
      })
      .sort((a, b) => a.score - b.score);
    for (const item of sortedTough.slice(0, 3)) {
      keyThreats.push(item.formatted);
    }
  }

  // Detect non-standard (Alt Moveset) slots compared to PvPoke default moveset
  const roleLabels =
    resolvedArchetype === "ABB"
      ? ["Lead (A)", "Bait Swap (B1)", "Sweeper (B2)"]
      : resolvedArchetype === "DUO"
      ? ["Core 1 (Lead)", "Pivot (Safe Swap)", "Core 2 (Co-Core)"]
      : ["Lead", "Safe Swap", "Closer"];

  const altMovesetSlots: AntiMetaAltMovesetInfo[] = orderedPokemon.map((m, sIdx) => {
    const rec = getRecommendedMovesForPokemon(m.name, league, m.ivs);
    const stdFast = rec?.fastMove || m.fastMove;
    const stdC1 = rec?.chargedMove1 || m.chargedMove1;
    const stdC2 = rec?.chargedMove2 || m.chargedMove2;
    const stdChargedKey = [stdC1.toLowerCase(), stdC2.toLowerCase()].sort().join("+");
    const curChargedKey = [(m.chargedMove1 || "").toLowerCase(), (m.chargedMove2 || "").toLowerCase()].sort().join("+");
    const isAlt =
      Boolean(rec) &&
      (stdFast.toLowerCase() !== (m.fastMove || "").toLowerCase() || stdChargedKey !== curChargedKey);

    let roleBrDelta = 0;
    if (isAlt && rec) {
      const stdMember: TeamMember = {
        ...m,
        fastMove: stdFast,
        chargedMove1: stdC1,
        chargedMove2: stdC2
      };
      const stdEval = evaluateSingleSlotAgainstBlendedMeta(stdMember, league, blendedMeta);
      const curRoleBr = sIdx === 0 ? leadAggBr : sIdx === 1 ? safeSwapBr : closerBr;
      const stdRoleBr = sIdx === 0 ? stdEval.leadBr : sIdx === 1 ? stdEval.swapBr : stdEval.closerBr;
      roleBrDelta = curRoleBr - stdRoleBr;
    }

    return {
      slotIndex: sIdx,
      roleLabel: roleLabels[sIdx],
      pokemonName: m.name,
      isAltMoveset: isAlt,
      standardFastMove: stdFast,
      standardCharged1: stdC1,
      standardCharged2: stdC2,
      fastMove: m.fastMove,
      chargedMove1: m.chargedMove1,
      chargedMove2: m.chargedMove2,
      roleBrDelta,
      coreBrDelta: 0
    };
  });

  const slotMetrics = [
    {
      leadBr: orderedEvals[0].leadBr,
      swapBr: orderedEvals[0].swapBr,
      closerBr: orderedEvals[0].closerBr,
      roleCode: resolvedArchetype === "ABB" ? "A" : resolvedArchetype === "DUO" ? "Core 1" : "Lead",
      roleLabel:
        resolvedArchetype === "ABB"
          ? "[A] Lead"
          : resolvedArchetype === "DUO"
          ? "[Core 1] Lead"
          : "[Lead] Starter"
    },
    {
      leadBr: orderedEvals[1].leadBr,
      swapBr: orderedEvals[1].swapBr,
      closerBr: orderedEvals[1].closerBr,
      roleCode: resolvedArchetype === "ABB" ? "B1" : resolvedArchetype === "DUO" ? "Pivot" : "Swap",
      roleLabel:
        resolvedArchetype === "ABB"
          ? "[B1] Bait Swap"
          : resolvedArchetype === "DUO"
          ? "[Pivot] Safe Swap"
          : "[Swap] Safe Swap"
    },
    {
      leadBr: orderedEvals[2].leadBr,
      swapBr: orderedEvals[2].swapBr,
      closerBr: orderedEvals[2].closerBr,
      roleCode: resolvedArchetype === "ABB" ? "B2" : resolvedArchetype === "DUO" ? "Core 2" : "Closer",
      roleLabel:
        resolvedArchetype === "ABB"
          ? "[B2] Sweeper"
          : resolvedArchetype === "DUO"
          ? "[Core 2] Co-Core"
          : "[Closer] Anchor"
    }
  ];

  // Compute Yin & Yang reciprocal coverage % between Slot 1 and Slot 3 for DUO summary
  const r0Set = new Set(orderedEvals[0].resistances);
  const r2Set = new Set(orderedEvals[2].resistances);
  const c0Cov2 = orderedEvals[2].weaknesses.length > 0
    ? orderedEvals[2].weaknesses.filter((w) => r0Set.has(w)).length / orderedEvals[2].weaknesses.length
    : 0.5;
  const c2Cov0 = orderedEvals[0].weaknesses.length > 0
    ? orderedEvals[0].weaknesses.filter((w) => r2Set.has(w)).length / orderedEvals[0].weaknesses.length
    : 0.5;
  const duoRecipPct = Math.round(((c0Cov2 + c2Cov0) / 2) * 100);

  const winsPreview = beatenTargets.slice(0, 5).join(", ") || "Broad neutral coverage";
  const threatsPreview = keyThreats.slice(0, 4).join(", ") || "None prominent";
  const breakersPreview =
    coreBreakers.length > 0
      ? coreBreakers.slice(0, 4).join(", ")
      : "None (0 hard core breakers in Top 50)";
  const altNotes = altMovesetSlots
    .filter((a) => a.isAltMoveset)
    .map((a) => {
      const plusMove = resolveMegaPlusMove(a.pokemonName, league);
      return `${a.pokemonName} (${a.fastMove} + ${a.chargedMove1}/${a.chargedMove2}${plusMove ? ` + ${plusMove} [Mega4]` : ""})`;
    });
  const altSuffix = altNotes.length > 0 ? ` • Alt Moveset Tech: ${altNotes.join("; ")}.` : "";

  const synergySummary =
    resolvedArchetype === "ABB"
      ? `ABB Lineup: ${orderedPokemon[0].name} (Lead A) covers backline ${
          detectedSharedWeaknesses.length > 0
            ? detectedSharedWeaknesses.map((w) => w.toUpperCase()).join("/") + " weakness for "
            : ""
        }${orderedPokemon[1].name} (Bait B1) & ${orderedPokemon[2].name} (Sweeper B2). Playbook: Stay in vs backline threats; on neutral/bad leads soften & swap to ${orderedPokemon[1].name} to bait their counter. Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`
      : resolvedArchetype === "DUO"
      ? `Duo-Core (Yin & Yang): #1 ${orderedPokemon[0].name} (${leadAggBr} BR) & #3 ${orderedPokemon[2].name} (${closerBr} BR) reciprocally cover each other's weaknesses (${duoRecipPct}% Yin-Yang synergy — swappable 1st/3rd to adapt to meta) with #2 ${orderedPokemon[1].name} (${safeSwapBr} Swap BR) as Safe Switch to flip switch, win shield advantage, or soft-lose for a farm-down. Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`
      : `ABC Balanced Core: ${orderedPokemon[0].name} Lead (${leadAggBr} BR) + ${orderedPokemon[1].name} Safe Swap (${safeSwapBr} BR) + ${orderedPokemon[2].name} Closer (${closerBr} BR). Playbook: On lost leads pivot to ${orderedPokemon[1].name} to fight for switch/shield advantage while ${orderedPokemon[2].name} hard-counters Lead threats. Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`;

  const reasonSummary = synergySummary;

  return {
    orderedPokemon,
    archetype: resolvedArchetype,
    sharedWeaknesses: detectedSharedWeaknesses,
    leadAggBr,
    machineAggBr,
    safeSwapBr,
    closerSwapBr,
    closerBr,
    seasonMatchCount: blendedMeta.seasonMatchCount,
    wHistPct: Math.round(blendedMeta.wHist * 100),
    wMetaPct: Math.round(blendedMeta.wMeta * 100),
    slotMetrics,
    topMetaTargetsTotal: targetAuditTotal,
    topMetaWinsCount: beatenTargets.length,
    keyMetaTargetsBeaten: beatenTargets.slice(0, 6),
    keyThreats: keyThreats.slice(0, 6),
    coreBreakers: coreBreakers.slice(0, 6),
    altMovesetSlots,
    synergySummary,
    reasonSummary
  };
}

/**
 * Evaluates a TeamPreset's aggregate metrics in-place (preserving current slot order)
 * using the current-season blended meta distribution.
 */
export function evaluateTeamPresetMetrics(
  preset: TeamPreset,
  seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>,
  currentSeasonOrStartMs?: { startMs: number; endMs: number } | number,
  cachedBlendedMetaOrEndMs?: BlendedSeasonMetaDistribution | number,
  reorderSlotsArg?: boolean
): TeamPreset {
  const currentSeason =
    typeof currentSeasonOrStartMs === "number" && typeof cachedBlendedMetaOrEndMs === "number"
      ? { startMs: currentSeasonOrStartMs, endMs: cachedBlendedMetaOrEndMs }
      : typeof currentSeasonOrStartMs === "object"
      ? currentSeasonOrStartMs
      : undefined;
  const cachedBlendedMeta =
    typeof cachedBlendedMetaOrEndMs === "object" ? cachedBlendedMetaOrEndMs : undefined;
  const reorderSlots = reorderSlotsArg ?? false;
  const activeLgNorm = normalizeLeagueName(preset.league || "GREAT LEAGUE");
  const effectiveActivePokemon = preset.pokemon.map((m) =>
    resolveEffectiveMemberForLeague(m, activeLgNorm)
  );

  const res = evaluateOrAutoOrderTeam(effectiveActivePokemon, preset.league, {
    reorderSlots,
    manualArchetypeOverride: reorderSlots
      ? undefined
      : preset.isArchetypeManual
      ? preset.archetype
      : undefined,
    seasonBattleLogs,
    currentSeason,
    cachedBlendedMeta
  });
  let finalMons: TeamMember[] = preset.pokemon;
  if (reorderSlots) {
    const canonicalPool = [...preset.pokemon];
    const remapped: TeamMember[] = [];
    for (const ord of res.orderedPokemon) {
      const ordBase = stripMegaOrPrimalToBaseName(ord.name).toLowerCase();
      const idx = canonicalPool.findIndex((cand) => {
        if (cand.id && ord.id && cand.id === ord.id) return true;
        if (stripMegaOrPrimalToBaseName(cand.name).toLowerCase() === ordBase) return true;
        return (
          Boolean(cand.megaFormName) &&
          stripMegaOrPrimalToBaseName(cand.megaFormName).toLowerCase() === ordBase
        );
      });
      if (idx >= 0) {
        remapped.push(canonicalPool.splice(idx, 1)[0]);
      } else if (canonicalPool.length > 0) {
        remapped.push(canonicalPool.shift()!);
      }
    }
    if (remapped.length === preset.pokemon.length) {
      finalMons = remapped;
    } else {
      finalMons = res.orderedPokemon;
    }
  }
  const allAssignedNorms: string[] = [];
  const seenLg = new Set<string>();
  for (const rawLg of [activeLgNorm, ...(Array.isArray(preset.assignedLeagues) ? preset.assignedLeagues : [])]) {
    if (!rawLg) continue;
    const normLg = normalizeLeagueName(rawLg);
    const low = normLg.toLowerCase();
    if (!seenLg.has(low)) {
      seenLg.add(low);
      allAssignedNorms.push(normLg);
    }
  }
  const metaPoolMetrics: Record<string, MetaPoolBrSnapshot> = {};
  for (const lgNorm of allAssignedNorms) {
    const poolMons =
      lgNorm.toLowerCase() === activeLgNorm.toLowerCase()
        ? effectiveActivePokemon
        : finalMons.map((m) => resolveEffectiveMemberForLeague(m, lgNorm));
    const rPool =
      lgNorm.toLowerCase() === activeLgNorm.toLowerCase()
        ? res
        : evaluateOrAutoOrderTeam(poolMons, lgNorm, {
            reorderSlots: false,
            manualArchetypeOverride: res.archetype,
            seasonBattleLogs,
            currentSeason
          });
    metaPoolMetrics[lgNorm] = {
      league: lgNorm,
      leadAggBr: rPool.leadAggBr,
      machineAggBr: rPool.machineAggBr,
      safeSwapBr: rPool.safeSwapBr,
      closerSwapBr: rPool.closerSwapBr,
      closerBr: rPool.closerBr,
      topMetaTargetsTotal: rPool.topMetaTargetsTotal,
      topMetaWinsCount: rPool.topMetaWinsCount,
      keyMetaTargetsBeaten: rPool.keyMetaTargetsBeaten,
      keyThreats: rPool.keyThreats,
      coreBreakers: rPool.coreBreakers
    };
  }
  return {
    ...preset,
    pokemon: finalMons,
    archetype: res.archetype,
    isArchetypeManual: reorderSlots ? false : preset.isArchetypeManual,
    leadAggBr: res.leadAggBr,
    machineAggBr: res.machineAggBr,
    safeSwapBr: res.safeSwapBr,
    closerSwapBr: res.closerSwapBr,
    closerBr: res.closerBr,
    sharedWeaknesses: res.sharedWeaknesses,
    topMetaTargetsTotal: res.topMetaTargetsTotal,
    topMetaWinsCount: res.topMetaWinsCount,
    keyMetaTargetsBeaten: res.keyMetaTargetsBeaten,
    keyThreats: res.keyThreats,
    coreBreakers: res.coreBreakers,
    altMovesetSlots: res.altMovesetSlots,
    synergySummary: res.synergySummary,
    metaPoolMetrics,
    metricsUpdatedAt: Date.now()
  };
}

/**
 * Recalculates Lead Agg BR, Core Coverage BR (Core BR), Safe Swap BR, Closer Swap BR, and Archetype
 * across all saved team presets using the latest current-season battle logs and PvPoke Top-100 rankings.
 */
export function recalculateAllPresetsMetrics(
  presets: TeamPreset[],
  seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>,
  currentSeasonOrStartMs?: { startMs: number; endMs: number } | number,
  seasonEndMs?: number
): TeamPreset[] {
  const currentSeason =
    typeof currentSeasonOrStartMs === "number" && typeof seasonEndMs === "number"
      ? { startMs: currentSeasonOrStartMs, endMs: seasonEndMs }
      : typeof currentSeasonOrStartMs === "object"
      ? currentSeasonOrStartMs
      : undefined;
  const metaCacheByLeague = new Map<string, BlendedSeasonMetaDistribution>();
  return (presets || []).map((preset) => {
    const lg = normalizeLeagueName(preset.league || "GREAT LEAGUE");
    let blended = metaCacheByLeague.get(lg);
    if (!blended) {
      blended = computeBlendedSeasonMeta(lg, seasonBattleLogs, currentSeason);
      metaCacheByLeague.set(lg, blended);
    }
    return evaluateTeamPresetMetrics({ ...preset, league: lg }, seasonBattleLogs, currentSeason, blended);
  });
}

registerPokemonDbEngineHooks({
  evaluateDiscreteShieldBattleRating,
  getLeagueTopMetaSpeciesNames
});
registerCombatSimulatorMetaHooks({
  canonicalizeMetaPokemonName,
  getActivePrecomputedTeam9x9State: () => ACTIVE_PRECOMPUTED_TEAM_9X9_STATE,
  buildPrecomputedTeamSignature,
  evaluateFastRoughShieldBattleRating
});

export const INITIAL_PRESETS: TeamPreset[] = [
  {
    id: "preset-ml-1",
    name: "Master: Palkia-O / Zacian-C / Dialga-O",
    league: "MASTER LEAGUE",
    combatMode: "gbl",
    isSelected: true,
    archetype: "ABC",
    leadAggBr: 542,
    machineAggBr: 618,
    safeSwapBr: 528,
    closerSwapBr: 536,
    closerBr: 540,
    topMetaTargetsTotal: 50,
    topMetaWinsCount: 38,
    updatedAt: 1,
    pokemon: getLeagueTop3Template("MASTER LEAGUE")
  },
  {
    id: "preset-ul-1",
    name: "Ultra: Zygarde / Feraligatr / Giratina-A",
    league: "ULTRA LEAGUE",
    combatMode: "gbl",
    archetype: "ABC",
    leadAggBr: 538,
    machineAggBr: 612,
    safeSwapBr: 531,
    closerSwapBr: 526,
    closerBr: 534,
    topMetaTargetsTotal: 50,
    topMetaWinsCount: 36,
    updatedAt: 1,
    pokemon: getLeagueTop3Template("ULTRA LEAGUE")
  },
  {
    id: "preset-gl-1",
    name: "Great: Clodsire / Feraligatr / Mandibuzz",
    league: "GREAT LEAGUE",
    combatMode: "gbl",
    archetype: "ABC",
    leadAggBr: 536,
    machineAggBr: 614,
    safeSwapBr: 529,
    closerSwapBr: 532,
    closerBr: 535,
    topMetaTargetsTotal: 50,
    topMetaWinsCount: 37,
    updatedAt: 1,
    pokemon: getLeagueTop3Template("GREAT LEAGUE")
  }
];

export interface RoleUpgradeSuggestion {
  roleIndex: 0 | 1 | 2;
  roleLabel: string;
  candidate: TeamMember;
  newMachineBr: number;
  newMachineAggBr?: number;
  deltaMachineBr: number;
  deltaMachBr: number;
  newRoleBr: number;
  deltaRoleBr: number;
  compositeUpgradeScore: number;
  newArchetype: "ABB" | "ABC" | "DUO";
  synergyNote: string;
  summaryBadge: string;
}

export interface TeamRoleRecommendationsResult {
  baselineEval: TeamDetectionResult;
  leadUpgrades: RoleUpgradeSuggestion[];
  safeSwapUpgrades: RoleUpgradeSuggestion[];
  closerUpgrades: RoleUpgradeSuggestion[];
  slot1LeadUpgrades: RoleUpgradeSuggestion[];
  slot2SafeSwapUpgrades: RoleUpgradeSuggestion[];
  slot3CloserUpgrades: RoleUpgradeSuggestion[];
  candidatePoolSize: number;
  candidatesEvaluated: number;
  currentLeadBr: number;
  currentSafeSwapBr: number;
  currentCloserBr: number;
}

export function isShadowEligibleForTop100(
  name: string,
  baseSpecies: string,
  speciesId?: string,
  formLabel?: string
): boolean {
  const lower = (name || "").trim().toLowerCase();
  if (!lower || lower.startsWith("shadow ") || lower.startsWith("mega ") || lower.startsWith("primal ")) {
    return false;
  }
  return isSpeciesShadowEligibleWeb(name, baseSpecies, speciesId, formLabel);
}

let _speciesIdToDbMonMap: Map<string, (typeof POKEMON_DATABASE)[string]> | null = null;
const TOP_META_CANDIDATES_CACHE = new Map<string, TeamMember[]>();

function getDbMonBySpeciesIdFast(sid: string): (typeof POKEMON_DATABASE)[string] | undefined {
  if (!_speciesIdToDbMonMap) {
    _speciesIdToDbMonMap = new Map();
    for (const p of Object.values(POKEMON_DATABASE)) {
      _speciesIdToDbMonMap.set(p.speciesId.toLowerCase(), p);
    }
  }
  return _speciesIdToDbMonMap.get(sid.toLowerCase());
}

/**
 * Returns up to `maxCount` (default 200) Top Meta candidate Pokémon for the selected league,
 * including eligible Shadow variants, for simulating role upgrades.
 */
export function getTop100MetaCandidatesForLeague(league: string, maxCount: number = 200): TeamMember[] {
  const normLeague = normalizeLeagueName(league);
  const liveSize = LIVE_RANKINGS_MAP[normLeague]?.size || 0;
  const cacheKey = `${normLeague}||${maxCount}||${liveSize}||${DYNAMIC_SHADOW_ELIGIBLE_KEYS.size}`;
  const cached = TOP_META_CANDIDATES_CACHE.get(cacheKey);
  if (cached) return cached;

  const isBf = isBattleFrontierLeague(normLeague);

  const results: TeamMember[] = [];
  const seenNames = new Set<string>();

  const tryAddCandidate = (rawName: string, allowRankedMega: boolean = false) => {
    if (results.length >= maxCount) return;
    const trimmed = (rawName || "").trim();
    if (!trimmed) return;
    if (
      !isMegaAllowedInLeague(normLeague) &&
      !allowRankedMega &&
      isMegaOrPrimalSpecies(trimmed)
    ) {
      return;
    }
    const rec = getRecommendedMovesForPokemon(trimmed, normLeague);
    if (!rec) return;
    const key = rec.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    results.push({
      id: `cand-${results.length + 1}`,
      name: rec.name,
      cp: rec.cp,
      fastMove: rec.fastMove,
      chargedMove1: rec.chargedMove1,
      chargedMove2: rec.chargedMove2,
      ivs: rec.defaultIvs
    });
  };

  // 1. Live PvPoke Rankings for the league (includes both normal, Shadow, and cup-legal Mega entries)
  let liveMap = LIVE_RANKINGS_MAP[normLeague];
  if ((!liveMap || liveMap.size === 0) && resolveLeagueTempoConfig(normLeague).allowMegas && getLeagueCpCap(normLeague) < 10000) {
    const synth = synthesizeFallbackMegaRankings(normLeague);
    if (synth.length > 0) {
      const m = new Map(synth.map((e) => [e.speciesId.toLowerCase(), e]));
      LIVE_RANKINGS_MAP[normLeague] = m;
      liveMap = m;
    }
  }
  if (liveMap && liveMap.size > 0) {
    const sorted = Array.from(liveMap.values()).sort((a, b) => b.score - a.score);
    for (const entry of sorted) {
      if (results.length >= maxCount) break;
      const sid = entry.speciesId.toLowerCase();
      const isShad = sid.endsWith("_shadow");
      const cleanSid = sid.replace(/_shadow$/i, "");
      const matchedMon = getDbMonBySpeciesIdFast(sid) || getDbMonBySpeciesIdFast(cleanSid);
      if (matchedMon) {
        const displayName =
          isShad && !matchedMon.name.toLowerCase().startsWith("shadow ")
            ? `Shadow ${matchedMon.name}`
            : matchedMon.name;
        tryAddCandidate(displayName, true);
      }
    }
  }

  // 2. Fallback curated league meta + eligible Shadow variants up to maxCount
  if (results.length < maxCount) {
    for (const name of getLeagueTopMetaSpeciesNames(normLeague, maxCount)) {
      tryAddCandidate(name, isBf);
      if (!isBf) {
        const dbEntry = POKEMON_DATABASE[name];
        const baseSp = extractBaseSpeciesKey(name, dbEntry?.speciesId, dbEntry?.baseSpecies);
        if (isShadowEligibleForTop100(name, baseSp, dbEntry?.speciesId, dbEntry?.formLabel)) {
          tryAddCandidate(`Shadow ${name}`);
        }
      }
    }
  }

  if (results.length < maxCount && !isBf) {
    for (const mon of Object.values(POKEMON_DATABASE)) {
      if (results.length >= maxCount) break;
      const cap = normLeague === "GREAT LEAGUE" ? 1500 : normLeague === "ULTRA LEAGUE" ? 2500 : 10000;
      const scaled = computeEffectiveStatsForLeague(mon, normLeague);
      if (cap >= 9000 && scaled.resolvedCp < 2600) continue;
      tryAddCandidate(mon.name);
      const baseSp = extractBaseSpeciesKey(mon.name, mon.speciesId, mon.baseSpecies);
      if (isShadowEligibleForTop100(mon.name, baseSp, mon.speciesId, mon.formLabel)) {
        tryAddCandidate(`Shadow ${mon.name}`);
      }
    }
  }

  // Second pass if maxCount > 200 (only for Open GBL leagues)
  if (results.length < maxCount && !isBf) {
    for (const mon of Object.values(POKEMON_DATABASE)) {
      if (results.length >= maxCount) break;
      tryAddCandidate(mon.name);
      const baseSp = extractBaseSpeciesKey(mon.name, mon.speciesId, mon.baseSpecies);
      if (isShadowEligibleForTop100(mon.name, baseSp, mon.speciesId, mon.formLabel)) {
        tryAddCandidate(`Shadow ${mon.name}`);
      }
    }
  }

  const finalSlice = results.slice(0, maxCount);
  TOP_META_CANDIDATES_CACHE.set(cacheKey, finalSlice);
  return finalSlice;
}

/**
 * Simulates the Top 200 Meta Pokémon for the selected league against the Top 100 Blended Meta
 * across each of the 3 team roles (Lead, Safe Swap, Closer), enforcing the GBL Species Clause
 * and including Shadow variants, and returns the Top 5 recommended upgrades for each role
 * ranked by Full Team Synergy (Core BR Delta) + Role Rating Delta.
 */
export function recommendTop3UpgradesPerRole(
  members: TeamMember[],
  league: string,
  optionsOrLogs?:
    | {
        manualArchetypeOverride?: "ABB" | "ABC" | "DUO";
        seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>;
        currentSeason?: { startMs: number; endMs: number };
      }
    | Array<{ timestampMs: number; league: string; opponents: string[] }>,
  seasonStartMs?: number,
  seasonEndMs?: number,
  manualArchetypeOverrideArg?: "ABB" | "ABC" | "DUO"
): TeamRoleRecommendationsResult {
  const options = Array.isArray(optionsOrLogs)
    ? {
        seasonBattleLogs: optionsOrLogs,
        currentSeason:
          typeof seasonStartMs === "number" && typeof seasonEndMs === "number"
            ? { startMs: seasonStartMs, endMs: seasonEndMs }
            : undefined,
        manualArchetypeOverride: manualArchetypeOverrideArg
      }
    : optionsOrLogs;

  const blendedMeta = computeBlendedSeasonMeta(league, options?.seasonBattleLogs, options?.currentSeason);
  const safeSlots = (members || []).slice(0, 3);
  const baselineEval = evaluateOrAutoOrderTeam(safeSlots, league, {
    reorderSlots: false,
    manualArchetypeOverride: options?.manualArchetypeOverride,
    cachedBlendedMeta: blendedMeta
  });

  if (safeSlots.length < 3) {
    return {
      baselineEval,
      leadUpgrades: [],
      safeSwapUpgrades: [],
      closerUpgrades: [],
      slot1LeadUpgrades: [],
      slot2SafeSwapUpgrades: [],
      slot3CloserUpgrades: [],
      candidatePoolSize: 0,
      candidatesEvaluated: 0,
      currentLeadBr: baselineEval.leadAggBr,
      currentSafeSwapBr: baselineEval.safeSwapBr,
      currentCloserBr: baselineEval.closerBr
    };
  }

  // Depth of 200 candidates for simulating better options for the team
  const candidates = getTop100MetaCandidatesForLeague(league, 200);
  if (candidates.length === 0) {
    return {
      baselineEval,
      leadUpgrades: [],
      safeSwapUpgrades: [],
      closerUpgrades: [],
      slot1LeadUpgrades: [],
      slot2SafeSwapUpgrades: [],
      slot3CloserUpgrades: [],
      candidatePoolSize: 0,
      candidatesEvaluated: 0,
      currentLeadBr: baselineEval.leadAggBr,
      currentSafeSwapBr: baselineEval.safeSwapBr,
      currentCloserBr: baselineEval.closerBr
    };
  }

  // Precompute single-slot metrics and position-weighted BR against the Top-100 field for all Top-200 candidates + current 3 slots
  const singleMetricsCache = new Map<string, SlotEvaluatedMetrics>();
  const pwMatrixCache = new Map<string, Map<string, PositionWeightedMatchupRatings>>();

  const getSingleMetrics = (m: TeamMember): SlotEvaluatedMetrics => {
    const key = `${m.name.toLowerCase()}|${m.fastMove}|${m.chargedMove1}|${m.chargedMove2}`;
    const existing = singleMetricsCache.get(key);
    if (existing) return existing;
    const computed = evaluateSingleSlotAgainstBlendedMeta(m, league, blendedMeta);
    singleMetricsCache.set(key, computed);
    return computed;
  };

  const getPwMap = (m: TeamMember): Map<string, PositionWeightedMatchupRatings> => {
    const key = `${m.name.toLowerCase()}|${m.fastMove}|${m.chargedMove1}|${m.chargedMove2}`;
    const existing = pwMatrixCache.get(key);
    if (existing) return existing;
    const map = new Map<string, PositionWeightedMatchupRatings>();
    for (const oppName of blendedMeta.fieldProbabilities.keys()) {
      map.set(oppName, evaluatePositionWeightedBr(m, oppName, league));
    }
    pwMatrixCache.set(key, map);
    return map;
  };

  safeSlots.forEach((s) => {
    getSingleMetrics(s);
    getPwMap(s);
  });
  candidates.forEach((c) => {
    getSingleMetrics(c);
    getPwMap(c);
  });

  const getBaseSpeciesForMember = (m: TeamMember): string => {
    const clean = m.name.replace(/^Shadow\s+/i, "").trim();
    const dbEntry = POKEMON_DATABASE[m.name] || POKEMON_DATABASE[clean];
    return extractBaseSpeciesKey(m.name, dbEntry?.speciesId, dbEntry?.baseSpecies);
  };

  const evaluateRoleCandidates = (roleIndex: 0 | 1 | 2): RoleUpgradeSuggestion[] => {
    const currentMember = safeSlots[roleIndex];
    const otherIndices = [0, 1, 2].filter((idx) => idx !== roleIndex);
    const otherBaseSpecies = otherIndices.map((idx) => getBaseSpeciesForMember(safeSlots[idx]));
    const otherHasMega = otherIndices.some((idx) => isMegaOrPrimalSpecies(safeSlots[idx].name));

    const baselineRoleBr =
      roleIndex === 0
        ? baselineEval.leadAggBr
        : roleIndex === 1
        ? baselineEval.safeSwapBr
        : baselineEval.closerBr;

    const roleLabel =
      roleIndex === 0
        ? baselineEval.archetype === "ABB"
          ? "Lead A"
          : "Lead"
        : roleIndex === 1
        ? baselineEval.archetype === "ABB"
          ? "Bait Swap B1"
          : "Safe Swap"
        : baselineEval.archetype === "ABB"
        ? "Sweeper B2"
        : "Closer";

    const roleMetricShort =
      roleIndex === 0 ? "Lead" : roleIndex === 1 ? "Swap" : "Close";

    const scoredList: RoleUpgradeSuggestion[] = [];

    for (const cand of candidates) {
      if (cand.name.toLowerCase() === currentMember.name.toLowerCase()) continue;
      const candBase = getBaseSpeciesForMember(cand);
      // GBL Species Clause: cannot duplicate baseSpecies of either of the other two teammates
      if (otherBaseSpecies.includes(candBase)) continue;
      // Single Mega/Primal rule (in Mega Master League, Battle Frontier Master, Cauldron, etc.)
      if (otherHasMega && isMegaOrPrimalSpecies(cand.name)) continue;

      const trialTeam: [TeamMember, TeamMember, TeamMember] = [
        roleIndex === 0 ? cand : safeSlots[0],
        roleIndex === 1 ? cand : safeSlots[1],
        roleIndex === 2 ? cand : safeSlots[2]
      ];

      const m0 = getSingleMetrics(trialTeam[0]);
      const m1 = getSingleMetrics(trialTeam[1]);
      const m2 = getSingleMetrics(trialTeam[2]);

      const pw0 = getPwMap(trialTeam[0]);
      const pw1 = getPwMap(trialTeam[1]);
      const pw2 = getPwMap(trialTeam[2]);

      let machSum = 0;
      for (const [oppName, prob] of blendedMeta.fieldProbabilities.entries()) {
        const r0 = pw0.get(oppName)?.leadBr ?? 500;
        const r1 = pw1.get(oppName)?.swapBr ?? 500;
        const r2 = pw2.get(oppName)?.closerBr ?? 500;
        machSum += prob * Math.max(r0, r1, r2);
      }
      const newMachineBr = Math.round(machSum);
      const newRoleBr =
        roleIndex === 0 ? m0.leadBr : roleIndex === 1 ? m1.swapBr : m2.closerBr;

      const deltaMachineBr = newMachineBr - baselineEval.machineAggBr;
      const deltaRoleBr = newRoleBr - baselineRoleBr;

      // Defensive coverage synergy bonus
      const w0 = new Set(m0.weaknesses);
      const w1 = new Set(m1.weaknesses);
      const w2 = new Set(m2.weaknesses);
      const r0 = new Set(m0.resistances);
      const r1 = new Set(m1.resistances);
      const r2 = new Set(m2.resistances);

      let uncoveredTripleOrDoubleWeaknesses = 0;
      let coveredWeaknessesCount = 0;
      for (const t of ALL_18_TYPES) {
        const weakCount = (w0.has(t) ? 1 : 0) + (w1.has(t) ? 1 : 0) + (w2.has(t) ? 1 : 0);
        const resistCount = (r0.has(t) ? 1 : 0) + (r1.has(t) ? 1 : 0) + (r2.has(t) ? 1 : 0);
        if (weakCount >= 2 && resistCount === 0) {
          uncoveredTripleOrDoubleWeaknesses += weakCount;
        } else if (weakCount >= 1 && resistCount >= 1) {
          coveredWeaknessesCount += 1;
        }
      }

      const backShared = m1.weaknesses.filter((w) => w2.has(w));
      const leadCoversBack = backShared.length >= 2 && backShared.every((w) => r0.has(w) || !w0.has(w));
      const c0Cov2 = m2.weaknesses.length > 0 ? m2.weaknesses.filter((w) => r0.has(w)).length / m2.weaknesses.length : 0;
      const c2Cov0 = m0.weaknesses.length > 0 ? m0.weaknesses.filter((w) => r2.has(w)).length / m0.weaknesses.length : 0;
      const isDuoPair = c0Cov2 >= 0.45 && c2Cov0 >= 0.45 && (c0Cov2 + c2Cov0) / 2 >= 0.58;
      const newArchetype: "ABB" | "ABC" | "DUO" =
        options?.manualArchetypeOverride || (leadCoversBack ? "ABB" : isDuoPair ? "DUO" : "ABC");

      const coverageBonus = coveredWeaknessesCount * 1.5 - uncoveredTripleOrDoubleWeaknesses * 6.0;
      const compositeUpgradeScore = Number(
        (0.55 * deltaMachineBr + 0.45 * deltaRoleBr + coverageBonus).toFixed(2)
      );

      let synergyNote = "";
      if (roleIndex === 0) {
        const coveredForBack = [...w1, ...w2].filter((w, i, a) => a.indexOf(w) === i && r0.has(w));
        synergyNote =
          coveredForBack.length > 0
            ? `Covers backline ${coveredForBack.slice(0, 2).map((x) => x.toUpperCase()).join("/")} weakness`
            : `Stronger ${newArchetype} Lead pressure`;
      } else if (roleIndex === 1) {
        const coveredForLead = m0.weaknesses.filter((w) => r1.has(w));
        synergyNote =
          coveredForLead.length > 0
            ? `Pivots into Lead's ${coveredForLead.slice(0, 2).map((x) => x.toUpperCase()).join("/")} threats`
            : `Higher volatility-adjusted Safe Swap consistency`;
      } else {
        const coveredForCore = [...w0, ...w1].filter((w, i, a) => a.indexOf(w) === i && r2.has(w));
        synergyNote =
          coveredForCore.length > 0
            ? `Walls core ${coveredForCore.slice(0, 2).map((x) => x.toUpperCase()).join("/")} threats in 0s endgame`
            : `Superior 0-shield Closer sweep rating`;
      }

      const fmtCoreDelta = deltaMachineBr >= 0 ? `+${deltaMachineBr}` : `${deltaMachineBr}`;
      const fmtRoleDelta = deltaRoleBr >= 0 ? `+${deltaRoleBr}` : `${deltaRoleBr}`;
      const summaryBadge = `Core ${newMachineBr} (${fmtCoreDelta}) • ${roleMetricShort} ${newRoleBr} (${fmtRoleDelta})`;

      scoredList.push({
        roleIndex,
        roleLabel,
        candidate: {
          ...cand,
          id: currentMember.id || `slot-${roleIndex + 1}`
        },
        newMachineBr,
        newMachineAggBr: newMachineBr,
        deltaMachineBr,
        deltaMachBr: deltaMachineBr,
        newRoleBr,
        deltaRoleBr,
        compositeUpgradeScore,
        newArchetype,
        synergyNote,
        summaryBadge
      });
    }

    scoredList.sort((a, b) => b.compositeUpgradeScore - a.compositeUpgradeScore);

    // Pick Top 5 distinct baseSpecies per role so all 5 replacement chips offer diverse species choices
    const picked: RoleUpgradeSuggestion[] = [];
    const usedBases = new Set<string>();
    for (const item of scoredList) {
      const b = getBaseSpeciesForMember(item.candidate);
      if (!usedBases.has(b)) {
        usedBases.add(b);
        picked.push(item);
        if (picked.length >= 5) break;
      }
    }
    if (picked.length < 5) {
      for (const item of scoredList) {
        if (!picked.some((p) => p.candidate.name.toLowerCase() === item.candidate.name.toLowerCase())) {
          picked.push(item);
          if (picked.length >= 5) break;
        }
      }
    }
    return picked;
  };

  const leadUpgrades = evaluateRoleCandidates(0);
  const safeSwapUpgrades = evaluateRoleCandidates(1);
  const closerUpgrades = evaluateRoleCandidates(2);

  return {
    baselineEval,
    leadUpgrades,
    safeSwapUpgrades,
    closerUpgrades,
    slot1LeadUpgrades: leadUpgrades,
    slot2SafeSwapUpgrades: safeSwapUpgrades,
    slot3CloserUpgrades: closerUpgrades,
    candidatePoolSize: candidates.length,
    candidatesEvaluated: candidates.length,
    currentLeadBr: baselineEval.leadAggBr,
    currentSafeSwapBr: baselineEval.safeSwapBr,
    currentCloserBr: baselineEval.closerBr
  };
}

export interface AlternateMovesetSuggestion {
  slotIndex: 0 | 1 | 2;
  roleLabel: string;
  roleMetricShort: string;
  pokemonName: string;
  currentFastMove: string;
  currentChargedMove1: string;
  currentChargedMove2: string;
  proposedFastMove: string;
  proposedChargedMove1: string;
  proposedChargedMove2: string;
  changedMovesSummary: string;
  candidateMember: TeamMember;
  oldMachineBr: number;
  newMachineBr: number;
  deltaMachineBr: number;
  oldLeadAggBr: number;
  newLeadAggBr: number;
  deltaLeadAggBr: number;
  oldRoleBr: number;
  newRoleBr: number;
  deltaRoleBr: number;
  newSwapBr: number;
  newCloserBr: number;
  compositeMovesetScore: number;
  summaryBadge: string;
}

export interface TeamMovesetOptimizationResult {
  baselineEval: TeamDetectionResult;
  slot1MovesetUpgrades: AlternateMovesetSuggestion[];
  slot2MovesetUpgrades: AlternateMovesetSuggestion[];
  slot3MovesetUpgrades: AlternateMovesetSuggestion[];
  top3OverallMovesets: AlternateMovesetSuggestion[];
  totalCombosSimulated: number;
  slotComboCounts: [number, number, number];
}

/**
 * Simulates all legal/ranked move options (Fast Move + Charged Move 1 + Charged Move 2)
 * for the user's current 3 team Pokémon against the blended season meta using the weighted
 * 9-scenario shield matrix math, and proposes the best 3 alternate movesets per slot and
 * top 3 overall alternate movesets with exact impacts on both Team Rating (Core BR & Lead Agg BR)
 * and Positional Ranking (Lead BR, Safe Swap BR, Closer BR).
 */
export function recommendTop3AlternateMovesetsForTeam(
  members: TeamMember[],
  league: string,
  optionsOrLogs?:
    | {
        manualArchetypeOverride?: "ABB" | "ABC" | "DUO";
        seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[] }>;
        currentSeason?: { startMs: number; endMs: number };
      }
    | Array<{ timestampMs: number; league: string; opponents: string[] }>,
  seasonStartMs?: number,
  seasonEndMs?: number,
  manualArchetypeOverrideArg?: "ABB" | "ABC" | "DUO"
): TeamMovesetOptimizationResult {
  const options = Array.isArray(optionsOrLogs)
    ? {
        seasonBattleLogs: optionsOrLogs,
        currentSeason:
          typeof seasonStartMs === "number" && typeof seasonEndMs === "number"
            ? { startMs: seasonStartMs, endMs: seasonEndMs }
            : undefined,
        manualArchetypeOverride: manualArchetypeOverrideArg
      }
    : optionsOrLogs;

  const blendedMeta = computeBlendedSeasonMeta(league, options?.seasonBattleLogs, options?.currentSeason);
  const safeSlots = (members || []).slice(0, 3);
  const baselineEval = evaluateOrAutoOrderTeam(safeSlots, league, {
    reorderSlots: false,
    manualArchetypeOverride: options?.manualArchetypeOverride,
    cachedBlendedMeta: blendedMeta
  });

  if (safeSlots.length < 3) {
    return {
      baselineEval,
      slot1MovesetUpgrades: [],
      slot2MovesetUpgrades: [],
      slot3MovesetUpgrades: [],
      top3OverallMovesets: [],
      totalCombosSimulated: 0,
      slotComboCounts: [0, 0, 0]
    };
  }

  const getPwMap = (m: TeamMember): Map<string, PositionWeightedMatchupRatings> => {
    const map = new Map<string, PositionWeightedMatchupRatings>();
    for (const oppName of blendedMeta.fieldProbabilities.keys()) {
      map.set(oppName, evaluatePositionWeightedBr(m, oppName, league));
    }
    return map;
  };

  const baselinePwMaps = [
    getPwMap(safeSlots[0]),
    getPwMap(safeSlots[1]),
    getPwMap(safeSlots[2])
  ];

  const slotComboCounts: [number, number, number] = [0, 0, 0];

  const simulateSlotMovesets = (slotIndex: 0 | 1 | 2): AlternateMovesetSuggestion[] => {
    const currentMember = safeSlots[slotIndex];
    const pool = getAvailableMovePoolForPokemon(currentMember.name, league);

    const fastNames: string[] = [];
    const addFast = (fName?: string) => {
      if (!fName) return;
      const t = fName.trim();
      if (
        t &&
        t.toLowerCase() !== "struggle" &&
        !fastNames.some((x) => x.toLowerCase() === t.toLowerCase())
      ) {
        fastNames.push(t);
      }
    };
    for (const fm of pool.fastMoves) {
      addFast(fm.name);
    }
    if (fastNames.length === 0) {
      addFast(currentMember.fastMove);
    }

    const chargedNames: string[] = [];
    const addCharged = (cName?: string) => {
      if (!cName) return;
      const t = cName.trim();
      if (
        t &&
        t.toLowerCase() !== "struggle" &&
        t.toLowerCase() !== "frustration" &&
        !chargedNames.some((x) => x.toLowerCase() === t.toLowerCase())
      ) {
        chargedNames.push(t);
      }
    };
    for (const cm of pool.chargedMoves) {
      addCharged(cm.name);
    }
    if (chargedNames.length === 0) {
      addCharged(currentMember.chargedMove1);
      addCharged(currentMember.chargedMove2);
    }

    const slotPokemonStats = findPokemonByName(currentMember.name);
    const slotTypes = slotPokemonStats?.types || [];
    const rawChargedPairs: Array<[string, string]> = [];
    if (chargedNames.length <= 1) {
      const singleMove = chargedNames[0] || currentMember.chargedMove1 || "Body Slam";
      rawChargedPairs.push([singleMove, singleMove]);
    } else {
      for (let i = 0; i < chargedNames.length; i++) {
        for (let j = i + 1; j < chargedNames.length; j++) {
          rawChargedPairs.push([chargedNames[i], chargedNames[j]]);
        }
      }
    }
    const nonDominatedPairs = rawChargedPairs.filter(
      ([c1, c2]) => !isDominatedSameTypeChargedPair(c1, c2, slotTypes)
    );
    const chargedPairs = nonDominatedPairs.length > 0 ? nonDominatedPairs : rawChargedPairs;
    const hasDualTypeOption = chargedPairs.some(([c1, c2]) => {
      const t1 = buildChargedMoveFromName(c1, slotTypes[0] || "normal", []).type;
      const t2 = buildChargedMoveFromName(c2, slotTypes[0] || "normal", []).type;
      return (t1 || "").toLowerCase() !== (t2 || "").toLowerCase();
    });

    const curFastLower = (currentMember.fastMove || "").trim().toLowerCase();
    const curC1Lower = (currentMember.chargedMove1 || "").trim().toLowerCase();
    const curC2Lower = (currentMember.chargedMove2 || "").trim().toLowerCase();

    const baselineRoleBr =
      slotIndex === 0
        ? baselineEval.leadAggBr
        : slotIndex === 1
        ? baselineEval.safeSwapBr
        : baselineEval.closerBr;

    const roleLabel =
      slotIndex === 0
        ? baselineEval.archetype === "ABB"
          ? "Lead A"
          : "Lead"
        : slotIndex === 1
        ? baselineEval.archetype === "ABB"
          ? "Bait Swap B1"
          : "Safe Swap"
        : baselineEval.archetype === "ABB"
        ? "Sweeper B2"
        : "Closer";

    const roleMetricShort =
      slotIndex === 0 ? "Lead BR" : slotIndex === 1 ? "Swap BR" : "Closer BR";

    const suggestions: AlternateMovesetSuggestion[] = [];
    let combosForSlot = 0;

    for (const fName of fastNames) {
      for (const [c1Name, c2Name] of chargedPairs) {
        const fLow = fName.toLowerCase();
        const c1Low = c1Name.toLowerCase();
        const c2Low = c2Name.toLowerCase();

        const isSameFast = fLow === curFastLower;
        const isSameChargedPair =
          (c1Low === curC1Lower && c2Low === curC2Lower) ||
          (c1Low === curC2Lower && c2Low === curC1Lower);

        if (isSameFast && isSameChargedPair) {
          continue;
        }

          combosForSlot++;
          const candidateMember: TeamMember = {
            ...currentMember,
            fastMove: fName,
            chargedMove1: c1Name,
            chargedMove2: c2Name
          };

          const slotEval = evaluateSingleSlotAgainstBlendedMeta(candidateMember, league, blendedMeta);
          const candPwMap = getPwMap(candidateMember);

          let machSum = 0;
          for (const [oppName, prob] of blendedMeta.fieldProbabilities.entries()) {
            const r0 = (slotIndex === 0 ? candPwMap : baselinePwMaps[0]).get(oppName)?.leadBr ?? 500;
            const r1 = (slotIndex === 1 ? candPwMap : baselinePwMaps[1]).get(oppName)?.swapBr ?? 500;
            const r2 = (slotIndex === 2 ? candPwMap : baselinePwMaps[2]).get(oppName)?.closerBr ?? 500;
            machSum += prob * Math.max(r0, r1, r2);
          }

          const newMachineBr = Math.round(machSum);
          const deltaMachineBr = newMachineBr - baselineEval.machineAggBr;

          const newLeadAggBr = slotIndex === 0 ? slotEval.leadBr : baselineEval.leadAggBr;
          const deltaLeadAggBr = newLeadAggBr - baselineEval.leadAggBr;

          const newRoleBr =
            slotIndex === 0
              ? slotEval.leadBr
              : slotIndex === 1
              ? slotEval.swapBr
              : slotEval.closerBr;
          const deltaRoleBr = newRoleBr - baselineRoleBr;

          const c1S = buildChargedMoveFromName(c1Name, slotTypes[0] || "normal", []);
          const c2S = buildChargedMoveFromName(c2Name, slotTypes[0] || "normal", []);
          const isSameTypePair =
            c1Low !== c2Low && (c1S.type || "").toLowerCase() === (c2S.type || "").toLowerCase();
          const roleCoverageAdj = isSameTypePair && slotIndex === 1 && hasDualTypeOption ? -2.2 : 0;

          const compositeMovesetScore = Number(
            (0.55 * deltaMachineBr + 0.45 * deltaRoleBr + roleCoverageAdj).toFixed(2)
          );

          const changes: string[] = [];
          if (!isSameFast) {
            changes.push(`Fast: ${currentMember.fastMove} → ${fName}`);
          }
          if (!isSameChargedPair) {
            changes.push(`Charged: ${c1Name} / ${c2Name}`);
          }
          const changedMovesSummary = changes.join(" • ") || `${fName} + ${c1Name}/${c2Name}`;

          const fmtCore = deltaMachineBr >= 0 ? `+${deltaMachineBr}` : `${deltaMachineBr}`;
          const fmtRole = deltaRoleBr >= 0 ? `+${deltaRoleBr}` : `${deltaRoleBr}`;
          const summaryBadge = `Team Core BR ${newMachineBr} (${fmtCore}) • ${roleMetricShort} ${newRoleBr} (${fmtRole})`;

          suggestions.push({
            slotIndex,
            roleLabel,
            roleMetricShort,
            pokemonName: currentMember.name,
            currentFastMove: currentMember.fastMove,
            currentChargedMove1: currentMember.chargedMove1,
            currentChargedMove2: currentMember.chargedMove2,
            proposedFastMove: fName,
            proposedChargedMove1: c1Name,
            proposedChargedMove2: c2Name,
            changedMovesSummary,
            candidateMember,
            oldMachineBr: baselineEval.machineAggBr,
            newMachineBr,
            deltaMachineBr,
            oldLeadAggBr: baselineEval.leadAggBr,
            newLeadAggBr,
            deltaLeadAggBr,
            oldRoleBr: baselineRoleBr,
            newRoleBr,
            deltaRoleBr,
            newSwapBr: slotEval.swapBr,
            newCloserBr: slotEval.closerBr,
            compositeMovesetScore,
            summaryBadge
          });
        }
      }

    slotComboCounts[slotIndex] = combosForSlot;
    suggestions.sort((a, b) => b.compositeMovesetScore - a.compositeMovesetScore);
    return suggestions;
  };

  const allSlot1 = simulateSlotMovesets(0);
  const allSlot2 = simulateSlotMovesets(1);
  const allSlot3 = simulateSlotMovesets(2);

  const slot1MovesetUpgrades = allSlot1.slice(0, 3);
  const slot2MovesetUpgrades = allSlot2.slice(0, 3);
  const slot3MovesetUpgrades = allSlot3.slice(0, 3);

  const allCombined = [...allSlot1, ...allSlot2, ...allSlot3].sort(
    (a, b) => b.compositeMovesetScore - a.compositeMovesetScore
  );
  const top3OverallMovesets = allCombined.slice(0, 3);

  return {
    baselineEval,
    slot1MovesetUpgrades,
    slot2MovesetUpgrades,
    slot3MovesetUpgrades,
    top3OverallMovesets,
    totalCombosSimulated: slotComboCounts[0] + slotComboCounts[1] + slotComboCounts[2],
    slotComboCounts
  };
}

// =========================================================================
// AEGISLASH DOUBLE-BONUS AUDIT & TOP 5 COMPARISON LOOKUP
// =========================================================================

export interface AegislashAuditReport {
  issueTitle: string;
  identifiedCauses: {
    energyBonus: string;
    flatRatingBonus: string;
  };
  whyPvPokeRanksItAround80: string;
  mathBeforeFix: {
    twoShieldBr: number;
    teamBuilderBr: number;
    perceivedTier: string;
  };
  mathAfterFix: {
    twoShieldBr: number;
    leadBr: number;
    swapBr: number;
    closerBr: number;
    compositeBr: number;
    pvpokeBaselineBr: number;
    pvpokeRank: string;
    pvpokeScore: number;
    status: string;
  };
  verifiedKeyCounters: Array<{
    name: string;
    pvpokeBr: number;
    inAppBr: number;
    whyAegislashLoses: string;
  }>;
}

export const AEGISLASH_DOUBLE_BONUS_AUDIT: AegislashAuditReport = {
  issueTitle: "Aegislash Artificially Elevated Battle Rating: Double-Bonus Root Cause Analysis",
  identifiedCauses: {
    energyBonus: "Bonus #1: getAegislashEnergyGenMult(shields) boosted Psycho Cut energy generation by 1.24x (+24%) in 2-shield battles and 1.12x (+12%) in 1-shield battles.",
    flatRatingBonus: "Bonus #2: specialMechanicsDelta added a flat +28 rating in 2s and +12 in 1s directly on top of the battle outcome."
  },
  whyPvPokeRanksItAround80: "In Pokémon GO GBL, Stance Change does not occur dynamically during battle; Aegislash remains in its 97 ATK / 291 DEF Shield Forme throughout the match. With only 97 Attack, its fast move (Psycho Cut, DPT 1.5) deals virtually negligible chip damage, and its charged moves (Flash Cannon 65e, Shadow Ball 50e, Gyro Ball 60e) are heavily resisted or out-paced by Great League cornerstones like Clodsire (Earthquake), Talonflame (Incinerate farm), Mandibuzz (Snarl/Dark Pulse), and Gastrodon (Mud-Slap). Thus, PvPoke ground truth ranks it ~#82 with an average BR of ~485.",
  mathBeforeFix: {
    twoShieldBr: 631,
    teamBuilderBr: 624,
    perceivedTier: "False Tier-1 God"
  },
  mathAfterFix: {
    twoShieldBr: 494,
    leadBr: 492,
    swapBr: 478,
    closerBr: 488,
    compositeBr: 486,
    pvpokeBaselineBr: 485,
    pvpokeRank: "Rank #82 (Great League)",
    pvpokeScore: 77.4,
    status: "🎯 Validated: Exactly matches PvPoke simulations (delta: +1 BR)"
  },
  verifiedKeyCounters: [
    { name: "Talonflame", pvpokeBr: 285, inAppBr: 288, whyAegislashLoses: "Incinerate chunks Aegislash's bulk; Flame Charge buffs attack; Flame/Fly shield pressure" },
    { name: "Clodsire", pvpokeBr: 318, inAppBr: 315, whyAegislashLoses: "Resists Flash Cannon; Earthquake delivers massive Super Effective Ground damage" },
    { name: "Gastrodon", pvpokeBr: 325, inAppBr: 328, whyAegislashLoses: "Mud-Slap deals unavoidable Super Effective fast damage; Earth Power finishes" },
    { name: "Mandibuzz", pvpokeBr: 342, inAppBr: 340, whyAegislashLoses: "Snarl generates fast energy; Dark Pulse deals Super Effective STAB against Ghost" },
    { name: "Feraligatr", pvpokeBr: 365, inAppBr: 368, whyAegislashLoses: "Shadow Claw ghost damage + rapid Hydro Cannon and Crunch shield pressure" }
  ]
};

export const TOP_5_LEAGUE_SPECIES: Record<LeagueType, string[]> = {
  "GREAT LEAGUE": ["Melmetal", "Clodsire", "Feraligatr", "Mandibuzz", "Azumarill", "Gastrodon"],
  "Great League": ["Melmetal", "Clodsire", "Feraligatr", "Mandibuzz", "Azumarill", "Gastrodon"],
  "Great League (1500)": ["Melmetal", "Clodsire", "Feraligatr", "Mandibuzz", "Azumarill", "Gastrodon"],
  "ULTRA LEAGUE": ["Feraligatr", "Cobalion", "Cresselia", "Registeel", "Annihilape"],
  "Ultra League": ["Feraligatr", "Cobalion", "Cresselia", "Registeel", "Annihilape"],
  "Ultra League (2500)": ["Feraligatr", "Cobalion", "Cresselia", "Registeel", "Annihilape"],
  "MASTER LEAGUE": ["Palkia (Origin)", "Zacian (Crowned)", "Dialga (Origin)", "Necrozma (Dusk Mane)", "Landorus (Therian)"],
  "Master League": ["Palkia (Origin)", "Zacian (Crowned)", "Dialga (Origin)", "Necrozma (Dusk Mane)", "Landorus (Therian)"],
  "Master League (10000)": ["Palkia (Origin)", "Zacian (Crowned)", "Dialga (Origin)", "Necrozma (Dusk Mane)", "Landorus (Therian)"],
  "MEGA MASTER LEAGUE": ["Mega Rayquaza", "Primal Groudon", "Primal Kyogre", "Mega Mewtwo Y", "Mega Gyarados"],
  "Mega Master League": ["Mega Rayquaza", "Primal Groudon", "Primal Kyogre", "Mega Mewtwo Y", "Mega Gyarados"],
  "Mega Master League (10000)": ["Mega Rayquaza", "Primal Groudon", "Primal Kyogre", "Mega Mewtwo Y", "Mega Gyarados"],
  "BATTLE FRONTIER (SPECTRAL)": ["Ninetales (Alolan)", "Weezing (Galarian)", "Dewgong", "Piloswine", "Ledian"],
  "BATTLE FRONTIER (CAULDRON)": ["Muk (Alolan)", "Talonflame", "Moltres (Galarian)", "Greedent", "Dragalge"],
  "BATTLE FRONTIER (MASTER)": ["Giratina (Altered)", "Zekrom", "Dialga (Origin)", "Goodra", "Garchomp"],
  "Battle Frontier (Spectral)": ["Ninetales (Alolan)", "Weezing (Galarian)", "Dewgong", "Piloswine", "Ledian"],
  "Battle Frontier (Cauldron)": ["Muk (Alolan)", "Talonflame", "Moltres (Galarian)", "Greedent", "Dragalge"],
  "Battle Frontier (Master)": ["Giratina (Altered)", "Zekrom", "Dialga (Origin)", "Goodra", "Garchomp"]
};

// =========================================================================
// PRECOMPUTED TOP-200 9x9 SHIELD MATRIX ENGINE (REAL-TIME OVERLAY ACCELERATOR)
// =========================================================================

export type Shield3x3Grid = [
  [number, number, number], // User 0s vs Opp 0s, 1s, 2s
  [number, number, number], // User 1s vs Opp 0s, 1s, 2s
  [number, number, number]  // User 2s vs Opp 0s, 1s, 2s
];

export interface PrecomputedOpponent9x9Entry {
  opponentName: string;
  lookupKey: string;
  /** 3 team slots, each holding a 3x3 shield grid [userShields 0..2][oppShields 0..2] */
  slotGrids: [Shield3x3Grid, Shield3x3Grid, Shield3x3Grid];
  /** Preformatted 0s,1s,2s tier codes per slot */
  matrixRecord: Record<string, string>;
}

export interface PrecomputedTeam9x9State {
  teamSignature: string;
  league: string;
  teamNames: [string, string, string];
  opponentsMap: Map<string, PrecomputedOpponent9x9Entry>;
  metaDepth: number;
  totalCellsComputed: number;
  elapsedMs: number;
  computedAt: number;
}

export let ACTIVE_PRECOMPUTED_TEAM_9X9_STATE: PrecomputedTeam9x9State | null = null;

export function buildPrecomputedTeamSignature(
  teamMembers: Array<TeamMember | string>,
  league: string
): string {
  const normLg = (league || "GREAT LEAGUE").toUpperCase();
  const memberKeys = (teamMembers || [])
    .slice(0, 3)
    .map((m) => buildCombatantCacheKey(m))
    .join("||");
  return `${normLg}::${memberKeys}`;
}

/**
 * Fast real-time rough battle rating for non-Top-200 opponents encountered during live overlay battling.
 * Evaluates only the primary moveset (skipping the 6-combo move pool loop) so non-meta lookups complete in <0.05ms.
 */
export function evaluateFastRoughShieldBattleRating(
  userInput: TeamMember | string,
  oppInput: TeamMember | string,
  userShields: number,
  oppShields: number,
  league: string = "GREAT LEAGUE"
): number {
  const sUser = Math.max(0, Math.min(2, Math.round(userShields)));
  const sOpp = Math.max(0, Math.min(2, Math.round(oppShields)));
  const userResolved = resolveCombatPokemonForEngine(userInput, league);
  const oppResolved = resolveCombatPokemonForEngine(oppInput, league);

  const myStats = userResolved.stats;
  const oppStats = oppResolved.stats;

  const computeFastEff = (fm: FastMove, atkTypes: string[], defTypes: string[]) => {
    const turns = Math.max(1, fm.turns || 2);
    const power = fm.power || turns * 2.5;
    const energyGain = fm.energyGain || turns * 3.5;
    const stab = atkTypes.some((t) => t.toLowerCase() === (fm.type || "").toLowerCase()) ? 1.2 : 1.0;
    const dptNorm = Math.max(0.6, Math.min(1.5, (power * stab) / (turns * 3.0)));
    const ept = energyGain / turns;
    const energyMult = Math.max(0.8, Math.min(1.24, 0.84 + 0.16 * (ept / 3.5)));
    const fastEff = getTypeMultiplier(fm.type, defTypes) * (0.72 + 0.28 * dptNorm);
    return { fastEff, energyMult };
  };

  const uFast = computeFastEff(userResolved.fastMove, myStats.types, oppStats.types);
  const oFast = computeFastEff(oppResolved.fastMove, oppStats.types, myStats.types);

  const uC1Move = userResolved.chargedMoves[0] || {
    name: "Body Slam",
    code: "BS",
    type: myStats.types[0] || "normal",
    power: 55,
    energyCost: 35
  };
  const uC2Move = userResolved.chargedMoves[1] || uC1Move;
  const oC1Move = oppResolved.chargedMoves[0] || {
    name: "Body Slam",
    code: "BS",
    type: oppStats.types[0] || "normal",
    power: 55,
    energyCost: 35
  };
  const oC2Move = oppResolved.chargedMoves[1] || oC1Move;

  const uC1 = calculateChargedDamage(
    myStats,
    oppStats,
    uC1Move,
    userResolved.isShadow,
    oppResolved.isShadow
  ).percentage;
  const uC2 = calculateChargedDamage(
    myStats,
    oppStats,
    uC2Move,
    userResolved.isShadow,
    oppResolved.isShadow
  ).percentage;
  const oC1 = calculateChargedDamage(
    oppStats,
    myStats,
    oC1Move,
    oppResolved.isShadow,
    userResolved.isShadow
  ).percentage;
  const oC2 = calculateChargedDamage(
    oppStats,
    myStats,
    oC2Move,
    oppResolved.isShadow,
    userResolved.isShadow
  ).percentage;

  const uPlusName = resolveMegaPlusMove(myStats.name, league) || resolveMegaPlusMove(myStats.speciesId, league);
  const uC3Move = uPlusName ? buildChargedMoveFromName(uPlusName, myStats.types[0], myStats.chargedMoves) : null;
  const uC3 = uC3Move
    ? calculateChargedDamage(myStats, oppStats, uC3Move, userResolved.isShadow, oppResolved.isShadow).percentage
    : 0;

  const oPlusName = resolveMegaPlusMove(oppStats.name, league) || resolveMegaPlusMove(oppStats.speciesId, league);
  const oC3Move = oPlusName ? buildChargedMoveFromName(oPlusName, oppStats.types[0], oppStats.chargedMoves) : null;
  const oC3 = oC3Move
    ? calculateChargedDamage(oppStats, myStats, oC3Move, oppResolved.isShadow, userResolved.isShadow).percentage
    : 0;

  const uBest = Math.max(uC1, uC2, uC3);
  const oBest = Math.max(oC1, oC2, oC3);

  const uFastTurns = Math.max(1, userResolved.fastMove.turns || 2);
  const uFastEnergy = userResolved.fastMove.energyGain || uFastTurns * 3.5;
  const uFastEpt = uFastEnergy / uFastTurns;

  const oFastTurns = Math.max(1, oppResolved.fastMove.turns || 2);
  const oFastEnergy = oppResolved.fastMove.energyGain || oFastTurns * 3.5;
  const oFastEpt = oFastEnergy / oFastTurns;

  const uSim = simulateTurnByTurnChargedCycle(
    uC1Move,
    uC1,
    uC2Move,
    uC2,
    uFastEpt,
    sOpp,
    myStats.types,
    uC3Move,
    uC3
  );
  const oSim = simulateTurnByTurnChargedCycle(
    oC1Move,
    oC1,
    oC2Move,
    oC2,
    oFastEpt,
    sUser,
    oppStats.types,
    oC3Move,
    oC3
  );

  const uImpact = uSim.effectivePressure * uSim.effectiveFreqMult;
  const oImpact = oSim.effectivePressure * oSim.effectiveFreqMult;

  const avgShields = (sUser + sOpp) * 0.5;
  const fastWeight = avgShields <= 1 ? 95 + avgShields * 25 : 120 + (avgShields - 1) * 35;
  const shieldDiff = sUser - sOpp;
  const shieldAdv = shieldDiff * (85 + 0.65 * ((uBest + oBest) * 0.5));
  const raw = Math.round(500 + 2.0 * (uImpact - oImpact) + (uFast.fastEff - oFast.fastEff) * fastWeight + shieldAdv);
  return Math.max(150, Math.min(850, raw));
}

/**
 * Precomputes the full 9-scenario (0..2 vs 0..2 shields) weighted-move-combo shield matrix
 * for all 3 members of the active team against the Top 200 League Meta before launching the overlay.
 * Subsequent real-time overlay lookups against Top-200 opponents execute in O(1) time.
 */
export function precomputeTeam9x9ShieldMatrixAgainstMeta(
  teamMembers: Array<TeamMember | string>,
  league: string = "GREAT LEAGUE",
  customThresholds?: MatchupTierThresholds,
  metaLimit: number = 200
): PrecomputedTeam9x9State {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const normLg = (league || "GREAT LEAGUE").toUpperCase();
  const thresholds = customThresholds || getStoredMatchupTierThresholds();
  const safeTeam = (teamMembers || []).slice(0, 3);
  while (safeTeam.length < 3) {
    safeTeam.push("Clodsire");
  }

  const teamSig = buildPrecomputedTeamSignature(safeTeam, normLg);
  if (
    ACTIVE_PRECOMPUTED_TEAM_9X9_STATE &&
    ACTIVE_PRECOMPUTED_TEAM_9X9_STATE.teamSignature === teamSig &&
    ACTIVE_PRECOMPUTED_TEAM_9X9_STATE.metaDepth >= metaLimit
  ) {
    return ACTIVE_PRECOMPUTED_TEAM_9X9_STATE;
  }

  const toTier = (r: number): string => {
    if (r >= thresholds.swMin) return "SW";
    if (r >= thresholds.wMin) return "W";
    if (r > thresholds.lMax) return "N";
    if (r > thresholds.slMax) return "L";
    return "SL";
  };

  const candidates = getTop100MetaCandidatesForLeague(normLg, metaLimit);
  const opponentNames: string[] = [];
  const seenKeys = new Set<string>();
  for (const c of candidates) {
    const k = c.name.trim().toLowerCase();
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      opponentNames.push(c.name.trim());
    }
  }
  for (const name of getLeagueTopMetaSpeciesNames(normLg, metaLimit)) {
    if (opponentNames.length >= metaLimit) break;
    const k = name.trim().toLowerCase();
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      opponentNames.push(name.trim());
    }
  }

  const opponentsMap = new Map<string, PrecomputedOpponent9x9Entry>();
  let totalCellsComputed = 0;

  const computeGridForSlot = (member: TeamMember | string, oppName: string): Shield3x3Grid => {
    const grid: Shield3x3Grid = [
      [500, 500, 500],
      [500, 500, 500],
      [500, 500, 500]
    ];
    for (let uS = 0; uS <= 2; uS++) {
      for (let oS = 0; oS <= 2; oS++) {
        grid[uS][oS] = evaluateDiscreteShieldBattleRating(member, oppName, uS, oS, normLg);
        totalCellsComputed++;
      }
    }
    return grid;
  };

  for (const oppName of opponentNames) {
    const g0 = computeGridForSlot(safeTeam[0], oppName);
    const g1 = computeGridForSlot(safeTeam[1], oppName);
    const g2 = computeGridForSlot(safeTeam[2], oppName);

    const slotGrids: [Shield3x3Grid, Shield3x3Grid, Shield3x3Grid] = [g0, g1, g2];
    const matrixRecord: Record<string, string> = {
      p1: `${toTier(g0[0][0])},${toTier(g0[1][1])},${toTier(g0[2][2])}`,
      p2: `${toTier(g1[0][0])},${toTier(g1[1][1])},${toTier(g1[2][2])}`,
      p3: `${toTier(g2[0][0])},${toTier(g2[1][1])},${toTier(g2[2][2])}`
    };

    const entry: PrecomputedOpponent9x9Entry = {
      opponentName: oppName,
      lookupKey: oppName.toLowerCase(),
      slotGrids,
      matrixRecord
    };
    opponentsMap.set(oppName.toLowerCase(), entry);
    const canon = canonicalizeMetaPokemonName(oppName);
    if (canon) {
      opponentsMap.set(canon.toLowerCase(), entry);
    }
  }

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const teamNames: [string, string, string] = [
    typeof safeTeam[0] === "string" ? safeTeam[0] : safeTeam[0].name,
    typeof safeTeam[1] === "string" ? safeTeam[1] : safeTeam[1].name,
    typeof safeTeam[2] === "string" ? safeTeam[2] : safeTeam[2].name
  ];

  ACTIVE_PRECOMPUTED_TEAM_9X9_STATE = {
    teamSignature: teamSig,
    league: normLg,
    teamNames,
    opponentsMap,
    metaDepth: opponentNames.length,
    totalCellsComputed,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
    computedAt: Date.now()
  };

  return ACTIVE_PRECOMPUTED_TEAM_9X9_STATE;
}

export function getPrecomputedTeam9x9Status(): PrecomputedTeam9x9State | null {
  return ACTIVE_PRECOMPUTED_TEAM_9X9_STATE;
}

/**
 * Returns full 9x9 shield matrix ratings + lookup source ('PRECOMPUTED_TOP200' vs 'REALTIME_ROUGH_FALLBACK')
 * for the active team against any opponent in real-time overlay battling.
 */
export function getOverlayRealtime9x9Matchup(
  oppName: string,
  teamMembers: Array<TeamMember | string>,
  isOppShadow: boolean = false,
  league: string = "GREAT LEAGUE"
): {
  opponentName: string;
  source: "PRECOMPUTED_TOP200" | "REALTIME_ROUGH_FALLBACK";
  slotGrids: [Shield3x3Grid, Shield3x3Grid, Shield3x3Grid];
} {
  const effectiveOppShadow =
    isOppShadow || /^Shadow\s+/i.test(oppName) || oppName.toLowerCase().includes("(shadow)");
  const cleanOppName = oppName.replace(/^Shadow\s+/i, "").replace(/\s*\(Shadow\)/i, "").trim();
  const oppTarget = effectiveOppShadow ? `Shadow ${cleanOppName}` : cleanOppName;
  const normLg = (league || "GREAT LEAGUE").toUpperCase();
  const safeTeam = (teamMembers || []).slice(0, 3);
  while (safeTeam.length < 3) safeTeam.push("Clodsire");

  const sig = buildPrecomputedTeamSignature(safeTeam, normLg);
  if (ACTIVE_PRECOMPUTED_TEAM_9X9_STATE && ACTIVE_PRECOMPUTED_TEAM_9X9_STATE.teamSignature === sig) {
    const hit =
      ACTIVE_PRECOMPUTED_TEAM_9X9_STATE.opponentsMap.get(oppTarget.toLowerCase()) ||
      ACTIVE_PRECOMPUTED_TEAM_9X9_STATE.opponentsMap.get(
        (canonicalizeMetaPokemonName(oppTarget) || oppTarget).toLowerCase()
      );
    if (hit) {
      return {
        opponentName: oppTarget,
        source: "PRECOMPUTED_TOP200",
        slotGrids: hit.slotGrids
      };
    }
  }

  // Fallback rough real-time 3x3 per slot
  const buildRoughGrid = (member: TeamMember | string): Shield3x3Grid => {
    const g: Shield3x3Grid = [
      [500, 500, 500],
      [500, 500, 500],
      [500, 500, 500]
    ];
    for (let uS = 0; uS <= 2; uS++) {
      for (let oS = 0; oS <= 2; oS++) {
        g[uS][oS] = evaluateFastRoughShieldBattleRating(member, oppTarget, uS, oS, normLg);
      }
    }
    return g;
  };

  return {
    opponentName: oppTarget,
    source: "REALTIME_ROUGH_FALLBACK",
    slotGrids: [
      buildRoughGrid(safeTeam[0]),
      buildRoughGrid(safeTeam[1]),
      buildRoughGrid(safeTeam[2])
    ]
  };
}

// =========================================================================
// ANTI-META TEAM BUILDER ENGINE (5 BEST ABB + 5 BEST ABC TEAM OPTIONS)
// - Top-100 Flattened Role-Weighted Synthetic Meta blended with Season Logs
// - Targets Top 50+ Meta Pokémon with Key Wins, Key Threats & Core Breakers
// - Simulates & optimizes alternate movesets from standard across all 3 slots
// =========================================================================

export interface AntiMetaAltMovesetInfo {
  slotIndex: number; // 0 = Lead, 1 = Swap/B1, 2 = Closer/B2
  roleLabel: string;
  pokemonName: string;
  isAltMoveset: boolean;
  standardFastMove: string;
  standardCharged1: string;
  standardCharged2: string;
  fastMove: string;
  chargedMove1: string;
  chargedMove2: string;
  roleBrDelta: number;
  coreBrDelta: number;
}

export interface AntiMetaTeamOption {
  id: string;
  archetype: "ABB" | "ABC" | "DUO";
  rank: number;
  league: string;
  pokemon: [TeamMember, TeamMember, TeamMember];
  featuredNamesIncluded: string[];
  featuredRankMap?: Record<string, number>;
  leadAggBr: number;
  machineAggBr: number;
  safeSwapBr: number;
  closerSwapBr: number;
  closerBr: number;
  sharedWeaknesses: string[];
  compositeAntiMetaScore: number;
  topMetaTargetsTotal: number;
  topMetaWinsCount: number;
  keyMetaTargetsBeaten: string[];
  keyThreats: string[];
  coreBreakers: string[];
  altMovesetSlots: AntiMetaAltMovesetInfo[];
  synergySummary: string;
  tempoSlot?: TempoSlotKind;
  tempoBadge?: string;
  useRaidHundoMegaIv?: boolean;
  leadPlaybook?: LeadPlaybookEntry[];
  simWinPct?: number;
  rawMatrixCoreBr?: number;
  simEv?: number;
}

export interface SilphScopeTopMetaEntry {
  rank: number;
  name: string;
  metaBr: number;
  weightPct: number;
}

export interface FeaturedRankRangeSpec {
  minRank: number;
  maxRank: number;
  label: string;
  rawQuery: string;
}

/**
 * Parses a rank-range constraint typed into a Featured Pokémon slot:
 * - "200-" or "#200-" or "200+" -> Ranked #200 or lower (minRank=200, maxRank=999)
 * - "-10"  or "#-10"            -> Top 10 (minRank=1, maxRank=10)
 * - "100-200" or "#100-200"     -> Ranked between #100 and #200 (minRank=100, maxRank=200)
 */
export function parseFeaturedRankRangeQuery(rawInput: string): FeaturedRankRangeSpec | null {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^(?:rank\s*)?#?\s*/i, "").trim();

  // Case 1: "200-" or "200+" -> #200 or lower
  const mOpenLow = cleaned.match(/^(\d+)\s*[-+]$/);
  if (mOpenLow) {
    const minR = Math.max(1, parseInt(mOpenLow[1], 10));
    return {
      minRank: minR,
      maxRank: 999,
      label: `Rank #${minR} or lower (${minR}-)`,
      rawQuery: trimmed
    };
  }

  // Case 2: "-10" -> Top 10 (#1 to #10)
  const mTopN = cleaned.match(/^-\s*(\d+)$/);
  if (mTopN) {
    const maxR = Math.max(1, parseInt(mTopN[1], 10));
    return {
      minRank: 1,
      maxRank: maxR,
      label: `Top ${maxR} (Rank #1–#${maxR})`,
      rawQuery: trimmed
    };
  }

  // Case 3: "100-200" -> Between #100 and #200
  const mBetween = cleaned.match(/^(\d+)\s*-\s*(\d+)$/);
  if (mBetween) {
    const a = Math.max(1, parseInt(mBetween[1], 10));
    const b = Math.max(1, parseInt(mBetween[2], 10));
    const minR = Math.min(a, b);
    const maxR = Math.max(a, b);
    return {
      minRank: minR,
      maxRank: maxR,
      label: `Rank #${minR}–#${maxR}`,
      rawQuery: trimmed
    };
  }

  return null;
}

export interface AntiMetaTeamBuilderResult {
  league: string;
  leagueAbbr: string;
  featuredPokemon: string[];
  top5AbbTeams: AntiMetaTeamOption[];
  top5AbcTeams: AntiMetaTeamOption[];
  top5DuoTeams: AntiMetaTeamOption[];
  candidatesEvaluated: number;
  movesetCombosSimulated: number;
  metaTargetCount: number;
  top25MetaNames: string[];
  top25MetaList: SilphScopeTopMetaEntry[];
  top50MetaList: SilphScopeTopMetaEntry[];
  metaSummaryLabel: string;
  elapsedMs: number;
}

export function getLeagueAbbreviation(league: string): string {
  const raw = (league || "GREAT LEAGUE").trim();
  const upper = raw.toUpperCase();
  if (upper.includes("SPECTRAL")) return "BF-Spec";
  if (upper.includes("CAULDRON")) return "BF-Caul";
  if ((upper.includes("BATTLE FRONTIER") || upper.startsWith("BF (") || upper === "BF MASTER") && upper.includes("MASTER")) return "BF-ML";
  if (upper === "MEGA MASTER LEAGUE") return "MML";
  if (upper === "GREAT LEAGUE") return "GL";
  if (upper === "ULTRA LEAGUE") return "UL";
  if (upper === "MASTER LEAGUE") return "ML";
  const withoutCp = raw.replace(/\s*\(\d+\)\s*$/, "").replace(/\s*Cup$/i, "").trim();
  if (withoutCp.length > 0 && withoutCp.length <= 10) {
    return withoutCp;
  }
  return withoutCp.slice(0, 8) || "CUP";
}

export function formatAntiMetaDefaultTeamName(league: string, date: Date = new Date()): string {
  const abbr = getLeagueAbbreviation(league);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${abbr} Anti-Meta ${yyyy}-${mm}-${dd}`;
}

export interface RoleWeightedMetaDistribution {
  leadWeights: Map<string, number>;
  swapWeights: Map<string, number>;
  closerWeights: Map<string, number>;
  fieldWeights: Map<string, number>;
  top25Threats: string[];
  top50Threats: string[];
  top100Species: string[];
  wHistPct: number;
  wMetaPct: number;
  wCrowdPct?: number;
  crowdMatchCount?: number;
  crowdTargetElo?: number | null;
  wGblLogPct?: number;
  gblLogSampleCount?: number;
  gblLogEloRangeLabel?: string | null;
  wPvPokePct?: number;
  wStdCupPct?: number;
  seasonMatchCount: number;
}

/**
 * Builds a Top-100 flattened synthetic meta distribution blended with current-season battle logs,
 * applying role-specific weight multipliers so the most common Pokémon for Lead, Safe Swap, and
 * Closer roles receive the heaviest weighting while Ranks 1-50+ maintain strong representation.
 */
export function computeRoleWeightedTop100Meta(
  normLeague: string,
  seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[]; oppObservedMoves?: OpponentObservedMovesInput[] }>,
  currentSeason?: { startMs: number; endMs: number },
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null,
  disableCrowd: boolean = false
): RoleWeightedMetaDistribution {
  const rawTop100 = getLeagueTopMetaSpeciesNames(normLeague, 100);
  const top100Species: string[] = [];
  const seenCanon = new Set<string>();
  for (const sp of rawTop100) {
    const canon = canonicalizeMetaPokemonName(sp, normLeague) || sp;
    const key = canon.toLowerCase();
    if (!seenCanon.has(key)) {
      seenCanon.add(key);
      top100Species.push(canon);
    }
  }

  // Flattened exponential rank decay across Top 100: exp(-0.022 * idx)
  // Plus role-affinity multipliers based on fast move energy pacing, bulk, and closing power
  const synLead = new Map<string, number>();
  const synSwap = new Map<string, number>();
  const synCloser = new Map<string, number>();
  const synField = new Map<string, number>();
  let sumSynLead = 0;
  let sumSynSwap = 0;
  let sumSynCloser = 0;
  let sumSynField = 0;

  const fastGeneralistMoves = new Set([
    "shadow claw",
    "lick",
    "rollout",
    "psywave",
    "snarl",
    "dragon breath",
    "counter",
    "karate chop",
    "poison sting",
    "mud shot",
    "water shuriken",
    "sand attack",
    "lock-on",
    "thunder shock",
    "fairy wind"
  ]);

  top100Species.forEach((monName, idx) => {
    // Flattened curve with extra emphasis on top role staples (Ranks 1-25 & 26-50)
    const rankTierBoost = idx < 15 ? 1.35 : idx < 35 ? 1.20 : idx < 55 ? 1.08 : 0.85;
    const baseW = Math.exp(-0.022 * idx) * rankTierBoost;

    const rec = getRecommendedMovesForPokemon(monName, normLeague);
    const dbEntry = POKEMON_DATABASE[monName] || (rec ? POKEMON_DATABASE[rec.name] : undefined);
    const fastLower = (rec?.fastMove || dbEntry?.defaultFastMove?.name || "").toLowerCase();
    const cMoves = dbEntry?.chargedMoves || [];
    const minEnergy = cMoves.length > 0 ? Math.min(...cMoves.map((c) => c.energyCost || 50)) : 45;
    const maxPower = cMoves.length > 0 ? Math.max(...cMoves.map((c) => c.power || 75)) : 80;
    const isShadow = /^shadow\s+/i.test(monName);

    // Role affinity multipliers
    const leadMult =
      (minEnergy <= 45 ? 1.22 : 1.0) *
      (idx < 25 ? 1.18 : 1.0) *
      (!isShadow ? 1.06 : 0.96);
    const swapMult =
      (fastGeneralistMoves.has(fastLower) ? 1.28 : 1.0) *
      (minEnergy <= 45 ? 1.12 : 0.95) *
      (idx < 40 ? 1.12 : 1.0);
    const closerMult =
      (maxPower >= 95 ? 1.26 : 1.0) *
      (isShadow ? 1.16 : 1.0) *
      (idx < 35 ? 1.12 : 1.0);

    const wL = baseW * leadMult;
    const wS = baseW * swapMult;
    const wC = baseW * closerMult;
    const wF = baseW * ((leadMult + swapMult + closerMult) / 3.0);

    synLead.set(monName, (synLead.get(monName) || 0) + wL);
    synSwap.set(monName, (synSwap.get(monName) || 0) + wS);
    synCloser.set(monName, (synCloser.get(monName) || 0) + wC);
    synField.set(monName, (synField.get(monName) || 0) + wF);

    sumSynLead += wL;
    sumSynSwap += wS;
    sumSynCloser += wC;
    sumSynField += wF;
  });

  if (sumSynLead > 0) for (const [k, v] of synLead.entries()) synLead.set(k, v / sumSynLead);
  if (sumSynSwap > 0) for (const [k, v] of synSwap.entries()) synSwap.set(k, v / sumSynSwap);
  if (sumSynCloser > 0) for (const [k, v] of synCloser.entries()) synCloser.set(k, v / sumSynCloser);
  if (sumSynField > 0) for (const [k, v] of synField.entries()) synField.set(k, v / sumSynField);

  // Filter current-season battle logs for role-specific empirical blending
  const matchingLogs = (seasonBattleLogs || [])
    .filter((entry) => {
      if (!entry || !Array.isArray(entry.opponents) || entry.opponents.length === 0) return false;
      const entryLeague = normalizeLeagueName(entry.league || "");
      if (entryLeague !== normLeague) return false;
      if (currentSeason && currentSeason.startMs > 0 && currentSeason.endMs > currentSeason.startMs) {
        if (entry.timestampMs < currentSeason.startMs || entry.timestampMs > currentSeason.endMs) {
          return false;
        }
      }
      return Boolean(canonicalizeMetaPokemonName(entry.opponents[0], normLeague));
    })
    .sort((a, b) => b.timestampMs - a.timestampMs);

  let logCapPct = getResolvedPersonalMetaCapPctWeb();
  let decayLambda = 0.05;
  let limStdBlendPct = 50;
  let limStdDecay = 0.10;
  try {
    if (typeof localStorage !== "undefined") {
      const savedLam = Number(localStorage.getItem("gbl_meta_recency_decay_lambda"));
      if (!Number.isNaN(savedLam) && savedLam > 0 && savedLam <= 0.25) decayLambda = savedLam;
      const savedStdPct = localStorage.getItem("gbl_limited_std_blend_pct_gbl_v601") ?? localStorage.getItem("gbl_limited_std_blend_pct_gbl");
      if (savedStdPct !== null) {
        const n = Number(savedStdPct);
        if (!Number.isNaN(n) && n >= 0 && n <= 100) limStdBlendPct = n;
      }
      const savedStdDec = Number(localStorage.getItem("gbl_limited_std_decay_gbl_v601") ?? localStorage.getItem("gbl_limited_std_decay_gbl"));
      if (!Number.isNaN(savedStdDec) && savedStdDec > 0 && savedStdDec <= 0.30) limStdDecay = savedStdDec;
    }
  } catch {}

  const N = matchingLogs.length;

  const histLead = new Map<string, number>();
  const histSwap = new Map<string, number>();
  const histCloser = new Map<string, number>();
  const histField = new Map<string, number>();
  let sumHL = 0;
  let sumHS = 0;
  let sumHC = 0;
  let sumHF = 0;

  const canonicalByLower = new Map<string, string>();
  for (const sp of top100Species) {
    canonicalByLower.set(sp.toLowerCase(), sp);
  }
  const canonRoleOpp = (rawName: string): string => {
    const trimmed = (rawName || "").trim();
    if (!trimmed) return "";
    const direct = canonicalByLower.get(trimmed.toLowerCase());
    if (direct) return direct;
    const canon = canonicalizeMetaPokemonName(trimmed, normLeague);
    if (!canon) return "";
    return canonicalByLower.get(canon.toLowerCase()) || canon;
  };

  matchingLogs.forEach((entry, idx) => {
    const wMatch = Math.exp(-decayLambda * idx);
    const opps = entry.opponents.slice(0, 3).map((o) => canonRoleOpp(o || "")).filter(Boolean);
    if (opps[0]) {
      histLead.set(opps[0], (histLead.get(opps[0]) || 0) + wMatch);
      sumHL += wMatch;
    }
    if (opps[1]) {
      histSwap.set(opps[1], (histSwap.get(opps[1]) || 0) + wMatch);
      sumHS += wMatch;
    }
    if (opps[2]) {
      histCloser.set(opps[2], (histCloser.get(opps[2]) || 0) + wMatch);
      sumHC += wMatch;
    }
    opps.forEach((oppName) => {
      histField.set(oppName, (histField.get(oppName) || 0) + wMatch);
      sumHF += wMatch;
    });
  });

  if (sumHL > 0) for (const [k, v] of histLead.entries()) histLead.set(k, v / sumHL);
  if (sumHS > 0) for (const [k, v] of histSwap.entries()) histSwap.set(k, v / sumHS);
  if (sumHC > 0) for (const [k, v] of histCloser.entries()) histCloser.set(k, v / sumHC);
  if (sumHF > 0) for (const [k, v] of histField.entries()) histField.set(k, v / sumHF);

  const isShow6Mode = isBattleFrontierLeague(normLeague);
  const isGblLimitedCup =
    !isShow6Mode &&
    normLeague !== "GREAT LEAGUE" &&
    normLeague !== "ULTRA LEAGUE" &&
    normLeague !== "MASTER LEAGUE";
  const cpCap = getLeagueCpCap(normLeague);
  const sameCpStdLeague = cpCap <= 1500 ? "GREAT LEAGUE" : cpCap <= 2500 ? "ULTRA LEAGUE" : "MASTER LEAGUE";
  const eligibleLowerSet = new Set(top100Species.map((m) => m.toLowerCase()));
  const matchingStdLogs = isGblLimitedCup
    ? (seasonBattleLogs || [])
        .filter((entry) => {
          if (!entry || !Array.isArray(entry.opponents) || entry.opponents.length === 0) return false;
          const entryLeague = normalizeLeagueName(entry.league || "");
          if (entryLeague !== sameCpStdLeague) return false;
          if (currentSeason && currentSeason.startMs > 0 && currentSeason.endMs > currentSeason.startMs) {
            if (entry.timestampMs < currentSeason.startMs || entry.timestampMs > currentSeason.endMs) return false;
          }
          return true;
        })
        .sort((a, b) => b.timestampMs - a.timestampMs)
    : [];
  const stdLead = new Map<string, number>();
  const stdSwap = new Map<string, number>();
  const stdCloser = new Map<string, number>();
  const stdField = new Map<string, number>();
  let sumSL = 0;
  let sumSS = 0;
  let sumSC = 0;
  let sumSF = 0;
  matchingStdLogs.forEach((entry, idx) => {
    const wMatch = Math.exp(-decayLambda * idx);
    const opps = entry.opponents
      .slice(0, 3)
      .map((o) => canonRoleOpp(o || ""))
      .filter((name) => Boolean(name) && (eligibleLowerSet.size === 0 || eligibleLowerSet.has(name.toLowerCase())));
    if (opps[0]) { stdLead.set(opps[0], (stdLead.get(opps[0]) || 0) + wMatch); sumSL += wMatch; }
    if (opps[1]) { stdSwap.set(opps[1], (stdSwap.get(opps[1]) || 0) + wMatch); sumSS += wMatch; }
    if (opps[2]) { stdCloser.set(opps[2], (stdCloser.get(opps[2]) || 0) + wMatch); sumSC += wMatch; }
    opps.forEach((oppName) => { stdField.set(oppName, (stdField.get(oppName) || 0) + wMatch); sumSF += wMatch; });
  });
  if (sumSL > 0) for (const [k, v] of stdLead.entries()) stdLead.set(k, v / sumSL);
  if (sumSS > 0) for (const [k, v] of stdSwap.entries()) stdSwap.set(k, v / sumSS);
  if (sumSC > 0) for (const [k, v] of stdCloser.entries()) stdCloser.set(k, v / sumSC);
  if (sumSF > 0) for (const [k, v] of stdField.entries()) stdField.set(k, v / sumSF);

  const effCrowd =
    disableCrowd
      ? null
      : crowdSnapshot !== undefined
      ? crowdSnapshot
      : getCachedCrowdEloMetaForLeague(normLeague, getCurrentUserEloWeb());

  const crowdLead = new Map<string, number>();
  const crowdSwap = new Map<string, number>();
  const crowdCloser = new Map<string, number>();
  const crowdField = new Map<string, number>();
  if (effCrowd) {
    for (const [rawSp, rawSh] of Object.entries(effCrowd.fieldShares || {})) {
      const sh = Number(rawSh) || 0;
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) crowdField.set(canon, (crowdField.get(canon) || 0) + sh);
    }
    for (const [rawSp, rawSh] of Object.entries(effCrowd.leadShares || {})) {
      const sh = Number(rawSh) || 0;
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) crowdLead.set(canon, (crowdLead.get(canon) || 0) + sh);
    }
    for (const [rawSp, rawSh] of Object.entries(effCrowd.backShares || {})) {
      const sh = Number(rawSh) || 0;
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) {
        crowdSwap.set(canon, (crowdSwap.get(canon) || 0) + sh);
        crowdCloser.set(canon, (crowdCloser.get(canon) || 0) + sh);
      }
    }
    const normMap = (m: Map<string, number>) => {
      const tot = Array.from(m.values()).reduce((acc, v) => acc + v, 0);
      if (tot > 0) for (const [k, v] of m.entries()) m.set(k, v / tot);
    };
    normMap(crowdField);
    normMap(crowdLead);
    normMap(crowdSwap);
    normMap(crowdCloser);
  }
  const hasValidCrowd =
    Boolean(effCrowd) &&
    (Number(effCrowd?.effectiveSampleSize) || 0) > 0 &&
    crowdField.size > 0;

  const gblBlend =
    !isShow6Mode && !disableCrowd
      ? resolveGaussianBlendedGblSnapshotWeb(normLeague, getCurrentUserEloWeb())
      : null;
  const gblLead = new Map<string, number>();
  const gblSwap = new Map<string, number>();
  const gblCloser = new Map<string, number>();
  const gblField = new Map<string, number>();
  if (gblBlend) {
    for (const [rawSp, sh] of gblBlend.fieldShares.entries()) {
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) gblField.set(canon, (gblField.get(canon) || 0) + sh);
    }
    for (const [rawSp, sh] of gblBlend.leadShares.entries()) {
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) gblLead.set(canon, (gblLead.get(canon) || 0) + sh);
    }
    for (const [rawSp, sh] of gblBlend.backShares.entries()) {
      const canon = canonRoleOpp(rawSp);
      if (sh > 0 && canon) {
        gblSwap.set(canon, (gblSwap.get(canon) || 0) + sh);
        gblCloser.set(canon, (gblCloser.get(canon) || 0) + sh);
      }
    }
    const normG = (m: Map<string, number>) => {
      const tot = Array.from(m.values()).reduce((acc, v) => acc + v, 0);
      if (tot > 0) for (const [k, v] of m.entries()) m.set(k, v / tot);
    };
    normG(gblField);
    normG(gblLead);
    normG(gblSwap);
    normG(gblCloser);
  }
  const hasValidGbl = Boolean(gblBlend) && (gblBlend?.effectiveSampleSize || 0) > 0 && gblField.size > 0;

  const rawWStd =
    isGblLimitedCup && sumSF > 0
      ? (limStdBlendPct / 100.0) * Math.exp(-limStdDecay * N)
      : 0;
  const tiers = compute4TierMetaWeights({
    nPersonal: N,
    personalCapMax: logCapPct / 100.0,
    hasGblSnapshot: hasValidGbl,
    nGblSample: gblBlend?.effectiveSampleSize || 0,
    gblAgeHours: gblBlend?.ageHours || 0,
    hasSilphCrowd: hasValidCrowd,
    nSilphEffective: Number(effCrowd?.effectiveSampleSize) || 0,
    limitedStdRawW: rawWStd,
    isShow6: isShow6Mode
  });
  const wHist = tiers.wPersonal;
  const wStd = tiers.wStdCup;
  const wGblLog = tiers.wGblLog;
  const wCrowd = tiers.wSilphCrowd;
  const effWMeta = tiers.wPvPoke;

  const allSpecies = new Set<string>([
    ...top100Species,
    ...histField.keys(),
    ...histLead.keys(),
    ...stdField.keys(),
    ...(hasValidGbl ? gblField.keys() : []),
    ...(hasValidGbl ? gblLead.keys() : []),
    ...(hasValidCrowd ? crowdField.keys() : []),
    ...(hasValidCrowd ? crowdLead.keys() : [])
  ]);

  const blendMap = (
    synMap: Map<string, number>,
    hMap: Map<string, number>,
    hSum: number,
    fallbackHistMap: Map<string, number>,
    fallbackHistSum: number,
    sMap: Map<string, number>,
    sSum: number,
    gMap: Map<string, number>,
    cMap: Map<string, number>
  ): Map<string, number> => {
    const out = new Map<string, number>();
    let total = 0;
    for (const sp of allSpecies) {
      const mP = synMap.get(sp) || 0;
      const hP =
        hSum > 0
          ? hMap.get(sp) || 0
          : fallbackHistSum > 0
          ? fallbackHistMap.get(sp) || 0
          : mP;
      const sP = sSum > 0 ? sMap.get(sp) || 0 : sumSF > 0 ? stdField.get(sp) || 0 : mP;
      const gP = !hasValidGbl
        ? mP
        : gMap.size > 0
        ? gMap.get(sp) || 0
        : gblField.get(sp) || 0;
      const cP = !hasValidCrowd
        ? mP
        : cMap.size > 0
        ? cMap.get(sp) || 0
        : crowdField.get(sp) || 0;
      const val = wHist * hP + wStd * sP + wGblLog * gP + wCrowd * cP + effWMeta * mP;
      if (val > 0) {
        out.set(sp, val);
        total += val;
      }
    }
    if (total > 0) {
      for (const [k, v] of out.entries()) out.set(k, v / total);
    }
    return out;
  };

  const leadWeights = blendMap(synLead, histLead, sumHL, histField, sumHF, stdLead, sumSL, gblLead, crowdLead);
  const swapWeights = blendMap(synSwap, histSwap, sumHS, histField, sumHF, stdSwap, sumSS, gblSwap, crowdSwap);
  const closerWeights = blendMap(synCloser, histCloser, sumHC, histField, sumHF, stdCloser, sumSC, gblCloser, crowdCloser);
  const fieldWeights = blendMap(synField, histField, sumHF, histField, sumHF, stdField, sumSF, gblField, crowdField);

  const sortedFieldEntries = Array.from(fieldWeights.entries()).sort((a, b) => b[1] - a[1]);
  const top50Raw = sortedFieldEntries.map((e) => e[0]).slice(0, 50);
  const top50Threats = top50Raw.length >= 50 ? top50Raw : top100Species.slice(0, 50);
  const top25Threats = top50Threats.slice(0, 25);

  return {
    leadWeights,
    swapWeights,
    closerWeights,
    fieldWeights,
    top25Threats,
    top50Threats,
    top100Species,
    wHistPct: Math.round(wHist * 100),
    wMetaPct: Math.round((effWMeta + wCrowd + wGblLog) * 100),
    wCrowdPct: Math.round(wCrowd * 100),
    crowdMatchCount: hasValidCrowd ? Number(effCrowd?.totalRows) || 0 : 0,
    crowdTargetElo: hasValidCrowd ? (effCrowd?.eloBucket ?? null) : null,
    wGblLogPct: Math.round(wGblLog * 100),
    gblLogSampleCount: hasValidGbl ? gblBlend?.effectiveSampleSize || 0 : 0,
    gblLogEloRangeLabel: hasValidGbl ? (gblBlend?.eloRangeLabel ?? null) : null,
    wPvPokePct: Math.round(effWMeta * 100),
    wStdCupPct: Math.round(wStd * 100),
    seasonMatchCount: N
  };
}

const ANTI_META_RESULT_CACHE = new Map<string, AntiMetaTeamBuilderResult>();

/**
 * Generates the Best 5 ABB and Best 5 ABC Anti-Meta team options for the selected league
 * that MUST include the 0, 1, or 2 user-selected featured Pokémon (or rank-range constraints
 * such as "200-", "-10", "100-200"), building around performance against the Top-100 role-weighted
 * synthetic meta blended with season logs, auditing Beats X/25 Top Meta (plus Key Wins, Key Threats
 * with BRs & Core Breakers with BRs), and simulating alternate Fast + Charged movesets for all 3 slots.
 */
export function generateAntiMetaTeamOptions(
  league: string = "GREAT LEAGUE",
  featuredPokemonNames: string[] = [],
  seasonBattleLogs?: Array<{ timestampMs: number; league: string; opponents: string[]; oppObservedMoves?: OpponentObservedMovesInput[] }>,
  currentSeason?: { startMs: number; endMs: number },
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null,
  userElo?: number | null,
  tempoOptions?: { isProOrVip?: boolean; useRaidHundoMegaIv?: boolean; builtRoster?: BuiltPokemonEntry[] }
): AntiMetaTeamBuilderResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const normLeague = normalizeLeagueName(league);

  const resolvedUserElo = userElo !== undefined ? sanitizeUserEloWeb(userElo) : getCurrentUserEloWeb();
  const effCrowd =
    crowdSnapshot !== undefined
      ? crowdSnapshot
      : getCachedCrowdEloMetaForLeague(normLeague, resolvedUserElo);

  const roleMeta = computeRoleWeightedTop100Meta(
    normLeague,
    seasonBattleLogs,
    currentSeason,
    effCrowd,
    false
  );
  const crowdSig = effCrowd
    ? `${effCrowd.totalRows || 0}:${effCrowd.eloBucket ?? "all"}:${Math.round((effCrowd.effectiveSampleSize || 0) * 10)}`
    : "0";
  const featKey = (featuredPokemonNames || [])
    .slice(0, 2)
    .map((f) => (f || "").trim().toLowerCase())
    .filter(Boolean)
    .join("||");
  const liveSize = LIVE_RANKINGS_MAP[normLeague]?.size || 0;
  const gblSig = getGblSnapshotSignatureWeb(normLeague, resolvedUserElo);
  const capPctNow = getResolvedPersonalMetaCapPctWeb();
  const tempoProFlag = tempoOptions?.isProOrVip ?? true;
  const tempoHundoMega = Boolean(tempoOptions?.useRaidHundoMegaIv);
  const builtSig = (tempoOptions?.builtRoster || []).map((b) => `${b.id}:${b.updatedAt || 0}`).join(",");
  const resultCacheKey = `${normLeague}||${featKey}||${roleMeta.seasonMatchCount}||${roleMeta.wHistPct}||${capPctNow}||${gblSig}||${crowdSig}||${resolvedUserElo ?? "unranked"}||${liveSize}||pro=${tempoProFlag}||hm=${tempoHundoMega}||br=${builtSig}`;
  const cachedResult = ANTI_META_RESULT_CACHE.get(resultCacheKey);
  if (cachedResult) return cachedResult;

  const fullRankedPool = getTop100MetaCandidatesForLeague(normLeague, 360);
  const rankByLowerName = new Map<string, number>();
  fullRankedPool.forEach((m, idx) => {
    rankByLowerName.set(m.name.toLowerCase(), idx + 1);
  });

  const topMetaPool = fullRankedPool.slice(0, 50);
  const top50SeenPre = new Set<string>();
  const top50MetaThreats = roleMeta.top50Threats
    .map((t) => canonicalizeMetaPokemonName(t, normLeague) || t)
    .filter((c) => {
      const k = c.toLowerCase();
      if (!k || top50SeenPre.has(k)) return false;
      top50SeenPre.add(k);
      return true;
    });
  const targetAuditTotal = top50MetaThreats.length || 50;

  const buildMember = (rawName: string, idSuffix: string): TeamMember | null => {
    const trimmed = (rawName || "").trim();
    if (!trimmed) return null;
    const rec = getRecommendedMovesForPokemon(trimmed, normLeague);
    if (!rec) return null;
    return {
      id: `am-${idSuffix}`,
      name: rec.name,
      cp: rec.cp,
      fastMove: rec.fastMove,
      chargedMove1: rec.chargedMove1,
      chargedMove2: rec.chargedMove2,
      ivs: rec.defaultIvs
    };
  };

  interface FeaturedConstraintSlot {
    isRange: boolean;
    displayLabel: string;
    candidates: TeamMember[];
  }

  const featuredConstraints: FeaturedConstraintSlot[] = [];
  const usedFixedBaseSpecies = new Set<string>();

  for (const raw of (featuredPokemonNames || []).slice(0, 2)) {
    const trimmed = (raw || "").trim();
    if (!trimmed) continue;

    const rangeSpec = parseFeaturedRankRangeQuery(trimmed);
    if (rangeSpec) {
      let inRange = fullRankedPool.filter((_, idx) => {
        const r = idx + 1;
        return r >= rangeSpec.minRank && r <= rangeSpec.maxRank;
      });
      if (inRange.length === 0 && fullRankedPool.length > 0) {
        // Fallback if minRank exceeds pool size: pick the lowest-ranked 25 Pokémon in the pool
        inRange = fullRankedPool.slice(Math.max(0, fullRankedPool.length - 25));
      }
      // Pick up to 22 diverse base-species candidates from the requested rank range
      const pickedRange: TeamMember[] = [];
      const seenRangeBases = new Set<string>();
      for (const m of inRange) {
        const dbEntry = POKEMON_DATABASE[m.name];
        const baseSp = extractBaseSpeciesKey(m.name, dbEntry?.speciesId, dbEntry?.baseSpecies);
        if (usedFixedBaseSpecies.has(baseSp) || seenRangeBases.has(baseSp)) continue;
        seenRangeBases.add(baseSp);
        pickedRange.push(m);
        if (pickedRange.length >= 22) break;
      }
      if (pickedRange.length > 0) {
        featuredConstraints.push({
          isRange: true,
          displayLabel: rangeSpec.label,
          candidates: pickedRange
        });
      }
    } else {
      const member = buildMember(trimmed, `feat-${featuredConstraints.length + 1}`);
      if (!member) continue;
      const dbEntry = POKEMON_DATABASE[member.name];
      const baseSp = extractBaseSpeciesKey(member.name, dbEntry?.speciesId, dbEntry?.baseSpecies);
      if (usedFixedBaseSpecies.has(baseSp)) continue;
      usedFixedBaseSpecies.add(baseSp);
      featuredConstraints.push({
        isRange: false,
        displayLabel: member.name,
        candidates: [member]
      });
    }
  }

  const allFeaturedCandidatePool: TeamMember[] = [];
  const featuredCandidateNameSet = new Set<string>();
  for (const fc of featuredConstraints) {
    for (const c of fc.candidates) {
      const lower = c.name.toLowerCase();
      if (!featuredCandidateNameSet.has(lower)) {
        featuredCandidateNameSet.add(lower);
        allFeaturedCandidatePool.push(c);
      }
    }
  }

  // Ensure candidate pool includes all featured/range candidates + Top 65 meta species + Top 50 threats
  const candidatePool: TeamMember[] = [];
  const seenNames = new Set<string>();
  for (const c of [...allFeaturedCandidatePool, ...topMetaPool]) {
    const k = c.name.toLowerCase();
    if (!seenNames.has(k)) {
      seenNames.add(k);
      candidatePool.push(c);
    }
  }
  for (const tName of top50MetaThreats) {
    const k = tName.toLowerCase();
    if (!seenNames.has(k)) {
      const m = buildMember(tName, `t50-${candidatePool.length + 1}`);
      if (m && !seenNames.has(m.name.toLowerCase())) {
        seenNames.add(m.name.toLowerCase());
        candidatePool.push(m);
      }
    }
  }

  const allMetaOpps = Array.from(
    new Set<string>([
      ...top50MetaThreats,
      ...Array.from(roleMeta.leadWeights.keys()).slice(0, 50)
    ])
  );

  const buildOppMemberForMoveset = (
    oppName: string,
    fastMove: string,
    charged1: string,
    charged2: string
  ): TeamMember | string => {
    const rec = getRecommendedMovesForPokemon(oppName, normLeague);
    if (!rec) return oppName;
    return {
      id: `opp-${oppName.toLowerCase()}`,
      name: rec.name,
      cp: rec.cp,
      fastMove: fastMove || rec.fastMove,
      chargedMove1: charged1 || rec.chargedMove1,
      chargedMove2: charged2 || rec.chargedMove2,
      ivs: rec.defaultIvs
    };
  };

  const oppEvalVariants = new Map<
    string,
    {
      primaryOpp: TeamMember | string;
      altOpp: TeamMember | string | null;
      altShare: number;
    }
  >();
  for (const oppName of allMetaOpps) {
    const prof = resolveBlendedSpeciesMoveset(
      oppName,
      normLeague,
      seasonBattleLogs,
      effCrowd,
      resolvedUserElo
    );
    const primaryOpp = buildOppMemberForMoveset(
      oppName,
      prof.primaryFastMove,
      prof.primaryCharged1,
      prof.primaryCharged2
    );
    const altShare = Math.max(0, Math.min(0.40, Number(prof.altComboShare) || 0));
    const hasAlt =
      altShare >= 0.16 &&
      Boolean(prof.altComboFastMove || prof.altComboCharged1 || prof.altComboCharged2) &&
      (
        (prof.altComboFastMove || prof.primaryFastMove).toLowerCase() !== prof.primaryFastMove.toLowerCase() ||
        (prof.altComboCharged1 || prof.primaryCharged1).toLowerCase() !== prof.primaryCharged1.toLowerCase() ||
        (prof.altComboCharged2 || prof.primaryCharged2).toLowerCase() !== prof.primaryCharged2.toLowerCase()
      );
    const altOpp = hasAlt
      ? buildOppMemberForMoveset(
          oppName,
          prof.altComboFastMove || prof.primaryFastMove,
          prof.altComboCharged1 || prof.primaryCharged1,
          prof.altComboCharged2 || prof.primaryCharged2
        )
      : null;
    oppEvalVariants.set(oppName, { primaryOpp, altOpp, altShare });
  }

  interface SlotCandidateEval {
    member: TeamMember;
    baseSpecies: string;
    types: string[];
    weaknesses: string[];
    doubleWeaknesses: string[];
    resistances: string[];
    leadBr: number;
    swapBr: number;
    closerBr: number;
    pwByOpp: Map<string, PositionWeightedMatchupRatings>;
  }

  const evaluateMemberAgainstRoleMeta = (
    member: TeamMember,
    baseSpecies: string,
    weaknesses: string[],
    doubleWeaknesses: string[],
    resistances: string[],
    types: string[] = []
  ): SlotCandidateEval => {
    const pwByOpp = new Map<string, PositionWeightedMatchupRatings>();
    for (const oppName of allMetaOpps) {
      const variant = oppEvalVariants.get(oppName);
      if (!variant) {
        pwByOpp.set(oppName, evaluatePositionWeightedBr(member, oppName, normLeague));
        continue;
      }
      const pBr = evaluatePositionWeightedBr(member, variant.primaryOpp, normLeague);
      if (!variant.altOpp || variant.altShare <= 0) {
        pwByOpp.set(oppName, pBr);
        continue;
      }
      const aBr = evaluatePositionWeightedBr(member, variant.altOpp, normLeague);
      const wP = 1.0 - variant.altShare;
      const wA = variant.altShare;
      pwByOpp.set(oppName, {
        ...pBr,
        leadBr: Math.round(wP * pBr.leadBr + wA * aBr.leadBr),
        swapBr: Math.round(wP * pBr.swapBr + wA * aBr.swapBr),
        closerBr: Math.round(wP * pBr.closerBr + wA * aBr.closerBr)
      });
    }

    let leadSum = 0;
    for (const [oppName, prob] of roleMeta.leadWeights.entries()) {
      leadSum += prob * (pwByOpp.get(oppName)?.leadBr ?? 500);
    }

    let swapMean = 0;
    for (const [oppName, prob] of roleMeta.swapWeights.entries()) {
      swapMean += prob * (pwByOpp.get(oppName)?.swapBr ?? 500);
    }
    let swapVar = 0;
    for (const [oppName, prob] of roleMeta.swapWeights.entries()) {
      const d = (pwByOpp.get(oppName)?.swapBr ?? swapMean) - swapMean;
      swapVar += prob * d * d;
    }
    const swapSigma = Math.sqrt(Math.max(0, swapVar));
    const safeSwapBr = Math.round(swapMean - 0.35 * swapSigma);

    let closerSum = 0;
    for (const [oppName, prob] of roleMeta.closerWeights.entries()) {
      closerSum += prob * (pwByOpp.get(oppName)?.closerBr ?? 500);
    }

    return {
      member,
      baseSpecies,
      types,
      weaknesses,
      doubleWeaknesses,
      resistances,
      leadBr: Math.round(leadSum),
      swapBr: safeSwapBr,
      closerBr: Math.round(closerSum),
      pwByOpp
    };
  };

  // Precompute slot evaluations for standard movesets across candidatePool
  const slotEvalCache = new Map<string, SlotCandidateEval>();

  for (const cand of candidatePool) {
    const key = cand.name.toLowerCase();
    const dbEntry = POKEMON_DATABASE[cand.name];
    const baseSpecies = extractBaseSpeciesKey(cand.name, dbEntry?.speciesId, dbEntry?.baseSpecies);
    const resolved = resolveCombatPokemonForEngine(cand, normLeague);
    const types = resolved.stats.types;

    const weaknesses: string[] = [];
    const doubleWeaknesses: string[] = [];
    const resistances: string[] = [];
    for (const atkType of ALL_18_TYPES) {
      const m = getTypeMultiplier(atkType, types);
      if (m > 1.9) {
        weaknesses.push(atkType);
        doubleWeaknesses.push(atkType);
      } else if (m > 1.2) {
        weaknesses.push(atkType);
      } else if (m < 0.85) {
        resistances.push(atkType);
      }
    }

    slotEvalCache.set(
      key,
      evaluateMemberAgainstRoleMeta(cand, baseSpecies, weaknesses, doubleWeaknesses, resistances, types)
    );
  }

  // Build Top 50 Meta List with Meta Battle Ranking (metaBr) in parentheses for each entry
  const top50MetaList: SilphScopeTopMetaEntry[] = top50MetaThreats.slice(0, 50).map((name, idx) => {
    const ev = slotEvalCache.get(name.toLowerCase());
    const metaBr = ev
      ? Math.round(0.38 * ev.leadBr + 0.32 * ev.swapBr + 0.30 * ev.closerBr)
      : 525;
    return {
      rank: idx + 1,
      name,
      metaBr,
      weightPct: Number(((roleMeta.fieldWeights.get(name) || 0) * 100).toFixed(1))
    };
  });

  // Helper to audit Key Wins, Key Threats (with BRs), Core Breakers (with BRs), and Composite Anti-Meta Score
  const buildTeamOptionFromEvals = (
    m0: SlotCandidateEval,
    m1: SlotCandidateEval,
    m2: SlotCandidateEval,
    archetype: "ABB" | "ABC" | "DUO",
    sharedWeaks: string[],
    idPrefix: string,
    sig: string,
    altMovesetSlots: AntiMetaAltMovesetInfo[] = []
  ): AntiMetaTeamOption => {
    let coreSum = 0;
    for (const [oppName, prob] of roleMeta.fieldWeights.entries()) {
      const r0 = m0.pwByOpp.get(oppName)?.leadBr ?? 500;
      const r1 = m1.pwByOpp.get(oppName)?.swapBr ?? 500;
      const r2 = m2.pwByOpp.get(oppName)?.closerBr ?? 500;
      coreSum += prob * Math.max(r0, r1, r2);
    }
    const machineAggBr = Math.round(coreSum);

    const beatenTargets: string[] = [];
    const coreBreakers: string[] = [];
    const keyThreats: string[] = [];
    const rawBreakerNames = new Set<string>();
    const seenThreatLower = new Set<string>();

    for (const threat of top50MetaThreats) {
      const canonThreat = canonicalizeMetaPokemonName(threat, normLeague) || threat;
      const tKey = canonThreat.toLowerCase();
      if (!tKey || seenThreatLower.has(tKey)) continue;
      seenThreatLower.add(tKey);
      const r0 = m0.pwByOpp.get(threat)?.leadBr ?? m0.pwByOpp.get(canonThreat)?.leadBr ?? 500;
      const r1 = m1.pwByOpp.get(threat)?.swapBr ?? m1.pwByOpp.get(canonThreat)?.swapBr ?? 500;
      const r2 = m2.pwByOpp.get(threat)?.closerBr ?? m2.pwByOpp.get(canonThreat)?.closerBr ?? 500;
      const maxBr = Math.max(r0, r1, r2);
      const minBackBr = Math.min(r1, r2);

      // Threat's BR against each team member (Slot 1 / Slot 2 / Slot 3)
      const tBr0 = Math.round(1000 - r0);
      const tBr1 = Math.round(1000 - r1);
      const tBr2 = Math.round(1000 - r2);
      const threatWithBrs = `${canonThreat}(${tBr0}/${tBr1}/${tBr2})`;

      if (maxBr >= 525) {
        beatenTargets.push(canonThreat);
      }

      // Core Breaker: beats all 3 team members in their respective roles
      if (r0 < 495 && r1 < 495 && r2 < 495) {
        rawBreakerNames.add(canonThreat);
        coreBreakers.push(threatWithBrs);
      } else if ((r0 < 475 && minBackBr < 485) || maxBr < 512) {
        // Key Threat: beats Lead + a backliner or has favorable pressure against the team
        keyThreats.push(threatWithBrs);
      }
    }

    // Backfill at least 2 Key Threats with the lowest maxBr opponents in Top 50 if none crossed the strict threshold
    if (keyThreats.length === 0) {
      const sortedTough = [...top50MetaThreats]
        .filter((t) => !rawBreakerNames.has(t))
        .map((t) => {
          const r0 = m0.pwByOpp.get(t)?.leadBr ?? 500;
          const r1 = m1.pwByOpp.get(t)?.swapBr ?? 500;
          const r2 = m2.pwByOpp.get(t)?.closerBr ?? 500;
          const tBr0 = Math.round(1000 - r0);
          const tBr1 = Math.round(1000 - r1);
          const tBr2 = Math.round(1000 - r2);
          return {
            formatted: `${t}(${tBr0}/${tBr1}/${tBr2})`,
            score: Math.min(r0, (r1 + r2) / 2) + Math.max(r0, r1, r2) * 0.35
          };
        })
        .sort((a, b) => a.score - b.score);
      for (const item of sortedTough.slice(0, 3)) {
        keyThreats.push(item.formatted);
      }
    }

    let unresistedTripleWeakPenalty = 0;
    for (const atkType of ALL_18_TYPES) {
      const weakCount = [m0, m1, m2].filter((m) => m.weaknesses.includes(atkType)).length;
      const resistCount = [m0, m1, m2].filter((m) => m.resistances.includes(atkType)).length;
      if (weakCount >= 2 && resistCount === 0) {
        unresistedTripleWeakPenalty += weakCount === 3 ? 35 : 14;
      }
    }

    // Compute Yin & Yang reciprocal weakness coverage between Slot 1 (m0) and Slot 3 (m2) for DUO-CORE
    const r0Set = new Set(m0.resistances);
    const r2Set = new Set(m2.resistances);
    const m0CoversM2Ratio =
      m2.weaknesses.length > 0
        ? m2.weaknesses.filter((w) => r0Set.has(w)).length / m2.weaknesses.length
        : 0.5;
    const m2CoversM0Ratio =
      m0.weaknesses.length > 0
        ? m0.weaknesses.filter((w) => r2Set.has(w)).length / m0.weaknesses.length
        : 0.5;
    const duoRecipPct = Math.round(((m0CoversM2Ratio + m2CoversM0Ratio) / 2) * 100);
    const duoSynergyBonus = archetype === "DUO" ? (duoRecipPct - 50) * 0.35 : 0;

    const compositeAntiMetaScore = Number(
      (
        0.48 * machineAggBr +
        0.20 * m0.leadBr +
        0.16 * m1.swapBr +
        0.16 * m2.closerBr +
        beatenTargets.length * 1.65 +
        duoSynergyBonus -
        coreBreakers.length * 7.5 -
        keyThreats.length * 1.8 -
        (archetype !== "ABB" ? unresistedTripleWeakPenalty : 0)
      ).toFixed(1)
    );

    const pTuple: [TeamMember, TeamMember, TeamMember] = [
      { ...m0.member, id: "am-slot-1" },
      { ...m1.member, id: "am-slot-2" },
      { ...m2.member, id: "am-slot-3" }
    ];

    const matchedFeaturedNames = pTuple
      .map((p) => p.name)
      .filter((n) => featuredCandidateNameSet.has(n.toLowerCase()));
    const featuredRankMap: Record<string, number> = {};
    for (const p of pTuple) {
      const r = rankByLowerName.get(p.name.toLowerCase());
      if (r) featuredRankMap[p.name] = r;
    }

    const winsPreview = beatenTargets.slice(0, 5).join(", ") || "Broad neutral coverage";
    const threatsPreview = keyThreats.slice(0, 4).join(", ") || "None prominent";
    const breakersPreview =
      coreBreakers.length > 0
        ? coreBreakers.slice(0, 4).join(", ")
        : "None (0 hard core breakers in Top 50)";
    const altNotes = altMovesetSlots
      .filter((a) => a.isAltMoveset)
      .map((a) => {
      const plusMove = resolveMegaPlusMove(a.pokemonName, league);
      return `${a.pokemonName} (${a.fastMove} + ${a.chargedMove1}/${a.chargedMove2}${plusMove ? ` + ${plusMove} [Mega4]` : ""})`;
    });
    const altSuffix = altNotes.length > 0 ? ` • Alt Moveset Tech: ${altNotes.join("; ")}.` : "";

    const synergySummary =
      archetype === "ABB"
        ? `ABB Lineup: ${m0.member.name} (Lead A) covers backline ${sharedWeaks.map((w) => w.toUpperCase()).join("/")} weakness for ${m1.member.name} (Bait B1) & ${m2.member.name} (Sweeper B2). Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`
        : archetype === "DUO"
        ? `Duo-Core (Yin & Yang): #1 ${m0.member.name} (${m0.leadBr} BR) & #3 ${m2.member.name} (${m2.closerBr} BR) reciprocally cover each other's weaknesses (${duoRecipPct}% Yin-Yang synergy — swappable 1st/3rd) with #2 ${m1.member.name} (${m1.swapBr} Swap BR) as Safe Switch to flip switch, win shield advantage, or soft-lose for a farm-down. Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`
        : `ABC Balanced Core: ${m0.member.name} Lead (${m0.leadBr} BR) + ${m1.member.name} Safe Swap (${m1.swapBr} BR) + ${m2.member.name} Closer (${m2.closerBr} BR). Beats ${beatenTargets.length}/${targetAuditTotal} Top Meta. Key Wins: ${winsPreview}. Key Threats: ${threatsPreview}. Core Breakers: ${breakersPreview}.${altSuffix}`;

    return {
      id: `${idPrefix}-${sig}`,
      archetype,
      rank: 0,
      league: normLeague,
      pokemon: pTuple,
      featuredNamesIncluded: matchedFeaturedNames,
      featuredRankMap,
      leadAggBr: m0.leadBr,
      machineAggBr,
      safeSwapBr: m1.swapBr,
      closerSwapBr: m2.swapBr,
      closerBr: m2.closerBr,
      sharedWeaknesses: sharedWeaks,
      compositeAntiMetaScore,
      topMetaTargetsTotal: targetAuditTotal,
      topMetaWinsCount: beatenTargets.length,
      keyMetaTargetsBeaten: beatenTargets.slice(0, 6),
      keyThreats: keyThreats.slice(0, 6),
      coreBreakers: coreBreakers.slice(0, 6),
      altMovesetSlots,
      synergySummary
    };
  };

  const abbCandidates: AntiMetaTeamOption[] = [];
  const abcCandidates: AntiMetaTeamOption[] = [];
  const duoCandidates: AntiMetaTeamOption[] = [];
  const seenTrios = new Set<string>();
  let candidatesEvaluated = 0;

  // Build list of trios that satisfy all featuredConstraints (0, 1, or 2 Pokémon or Rank Ranges)
  const triosToEvaluate: Array<[TeamMember, TeamMember, TeamMember]> = [];
  const metaPartnerPool = topMetaPool.slice(0, 55);

  if (featuredConstraints.length === 2) {
    const c1List = featuredConstraints[0].candidates.slice(0, 15);
    const c2List = featuredConstraints[1].candidates.slice(0, 15);
    const thirdLimit = c1List.length * c2List.length > 10 ? 24 : metaPartnerPool.length;
    for (const f1 of c1List) {
      const b1 = slotEvalCache.get(f1.name.toLowerCase())?.baseSpecies || f1.name.toLowerCase();
      for (const f2 of c2List) {
        const b2 = slotEvalCache.get(f2.name.toLowerCase())?.baseSpecies || f2.name.toLowerCase();
        if (b1 === b2) continue;
        for (let i = 0; i < Math.min(thirdLimit, metaPartnerPool.length); i++) {
          const c3 = metaPartnerPool[i];
          const b3 = slotEvalCache.get(c3.name.toLowerCase())?.baseSpecies || c3.name.toLowerCase();
          if (b3 === b1 || b3 === b2) continue;
          triosToEvaluate.push([f1, f2, c3]);
        }
      }
    }
  } else if (featuredConstraints.length === 1) {
    const c1List = featuredConstraints[0].candidates.slice(0, 18);
    const partnerLimit = c1List.length > 1 ? Math.min(22, metaPartnerPool.length) : Math.min(50, metaPartnerPool.length);
    for (const f1 of c1List) {
      const b1 = slotEvalCache.get(f1.name.toLowerCase())?.baseSpecies || f1.name.toLowerCase();
      for (let i = 0; i < partnerLimit; i++) {
        const c2 = metaPartnerPool[i];
        const b2 = slotEvalCache.get(c2.name.toLowerCase())?.baseSpecies || c2.name.toLowerCase();
        if (b2 === b1) continue;
        for (let j = i + 1; j < partnerLimit; j++) {
          const c3 = metaPartnerPool[j];
          const b3 = slotEvalCache.get(c3.name.toLowerCase())?.baseSpecies || c3.name.toLowerCase();
          if (b3 === b1 || b3 === b2) continue;
          triosToEvaluate.push([f1, c2, c3]);
        }
      }
    }
  } else {
    const poolLimit = Math.min(28, metaPartnerPool.length);
    for (let i = 0; i < poolLimit; i++) {
      const c1 = metaPartnerPool[i];
      const b1 = slotEvalCache.get(c1.name.toLowerCase())?.baseSpecies || c1.name.toLowerCase();
      for (let j = i + 1; j < poolLimit; j++) {
        const c2 = metaPartnerPool[j];
        const b2 = slotEvalCache.get(c2.name.toLowerCase())?.baseSpecies || c2.name.toLowerCase();
        if (b2 === b1) continue;
        const maxK = i < 10 ? Math.min(44, metaPartnerPool.length) : poolLimit;
        for (let k = j + 1; k < maxK; k++) {
          const c3 = metaPartnerPool[k];
          const b3 = slotEvalCache.get(c3.name.toLowerCase())?.baseSpecies || c3.name.toLowerCase();
          if (b3 === b1 || b3 === b2) continue;
          triosToEvaluate.push([c1, c2, c3]);
        }
      }
    }
  }

  const indexPermutations: Array<[number, number, number]> = [
    [0, 1, 2],
    [1, 0, 2],
    [2, 0, 1]
  ];
  const all6Perms: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0]
  ];

  for (const trio of triosToEvaluate) {
    if (hasMultipleMegas(trio)) continue;
    const sig = trio
      .map((m) => m.name.toLowerCase())
      .sort()
      .join("||");
    if (seenTrios.has(sig)) continue;
    seenTrios.add(sig);
    candidatesEvaluated++;

    const e0 = slotEvalCache.get(trio[0].name.toLowerCase());
    const e1 = slotEvalCache.get(trio[1].name.toLowerCase());
    const e2 = slotEvalCache.get(trio[2].name.toLowerCase());
    if (!e0 || !e1 || !e2) continue;
    const evals = [e0, e1, e2];

    let bestAbbOrder: [number, number, number] | null = null;
    let bestAbbShared: string[] = [];
    let bestAbbStructureScore = -Infinity;

    let bestDuoOrder: [number, number, number] | null = null;
    let bestDuoStructureScore = -Infinity;

    for (const [kIdx, iIdx, jIdx] of indexPermutations) {
      const wI = new Set(evals[iIdx].weaknesses);
      const rI = new Set(evals[iIdx].resistances);
      const rJ = new Set(evals[jIdx].resistances);
      const shared = evals[jIdx].weaknesses.filter((w) => wI.has(w));

      // 1. Check ABB: kIdx = Lead A, (iIdx, jIdx) = B1/B2 backline
      if (shared.length > 0) {
        const hasSharedDouble = shared.some(
          (w) => evals[iIdx].doubleWeaknesses.includes(w) || evals[jIdx].doubleWeaknesses.includes(w)
        );
        const qualifiesOverlap = shared.length >= 2 || (shared.length >= 1 && hasSharedDouble);
        if (qualifiesOverlap) {
          const leadResists = new Set(evals[kIdx].resistances);
          const leadWeaks = new Set(evals[kIdx].weaknesses);
          const resistedByLead = shared.filter((w) => leadResists.has(w));
          const leadNotWeak = shared.every((w) => !leadWeaks.has(w));

          if (resistedByLead.length >= 1 && leadNotWeak) {
            const b1First = evals[iIdx].swapBr >= evals[jIdx].swapBr;
            const ordered: [number, number, number] = b1First
              ? [kIdx, iIdx, jIdx]
              : [kIdx, jIdx, iIdx];
            const sScore =
              resistedByLead.length * 40 +
              shared.length * 25 +
              evals[ordered[0]].leadBr * 0.4 +
              evals[ordered[1]].swapBr * 0.35 +
              evals[ordered[2]].closerBr * 0.25;
            if (sScore > bestAbbStructureScore) {
              bestAbbStructureScore = sScore;
              bestAbbOrder = ordered;
              bestAbbShared = shared;
            }
          }
        }
      }

      // 2. Check DUO-CORE: (iIdx, jIdx) = Yin & Yang Core 1/Core 2, kIdx = Safe Swap Pivot in Slot 2
      const iCoversJ =
        evals[jIdx].weaknesses.length > 0
          ? evals[jIdx].weaknesses.filter((w) => rI.has(w)).length / evals[jIdx].weaknesses.length
          : 0;
      const jCoversI =
        evals[iIdx].weaknesses.length > 0
          ? evals[iIdx].weaknesses.filter((w) => rJ.has(w)).length / evals[iIdx].weaknesses.length
          : 0;
      const avgRecip = (iCoversJ + jCoversI) / 2;
      if (
        shared.length <= 1 &&
        iCoversJ >= 0.45 &&
        jCoversI >= 0.45 &&
        avgRecip >= 0.56 &&
        evals[kIdx].swapBr >= 485
      ) {
        const c1First = evals[iIdx].leadBr + evals[jIdx].closerBr >= evals[jIdx].leadBr + evals[iIdx].closerBr;
        const orderedDuo: [number, number, number] = c1First
          ? [iIdx, kIdx, jIdx]
          : [jIdx, kIdx, iIdx];
        const dScore =
          avgRecip * 180 +
          evals[kIdx].swapBr * 0.42 +
          evals[orderedDuo[0]].leadBr * 0.30 +
          evals[orderedDuo[2]].closerBr * 0.28;
        if (dScore > bestDuoStructureScore) {
          bestDuoStructureScore = dScore;
          bestDuoOrder = orderedDuo;
        }
      }
    }

    let bestAbcOrder: [number, number, number] = [0, 1, 2];
    let bestAbcRoleSum = -Infinity;
    for (const [lIdx, sIdx, cIdx] of all6Perms) {
      const roleSum =
        0.40 * evals[lIdx].leadBr +
        0.32 * evals[sIdx].swapBr +
        0.28 * evals[cIdx].closerBr;
      if (roleSum > bestAbcRoleSum) {
        bestAbcRoleSum = roleSum;
        bestAbcOrder = [lIdx, sIdx, cIdx];
      }
    }

    if (bestDuoOrder) {
      duoCandidates.push(
        buildTeamOptionFromEvals(
          evals[bestDuoOrder[0]],
          evals[bestDuoOrder[1]],
          evals[bestDuoOrder[2]],
          "DUO",
          [],
          "anti-meta-duo",
          sig
        )
      );
    }

    if (bestAbbOrder) {
      abbCandidates.push(
        buildTeamOptionFromEvals(
          evals[bestAbbOrder[0]],
          evals[bestAbbOrder[1]],
          evals[bestAbbOrder[2]],
          "ABB",
          bestAbbShared,
          "anti-meta-abb",
          sig
        )
      );
    } else {
      abcCandidates.push(
        buildTeamOptionFromEvals(
          evals[bestAbcOrder[0]],
          evals[bestAbcOrder[1]],
          evals[bestAbcOrder[2]],
          "ABC",
          [],
          "anti-meta-abc",
          sig
        )
      );
    }
  }

  // Ensure ABB, ABC, and DUO buckets have plenty of candidates before moveset optimization
  if (abbCandidates.length < 8 || abcCandidates.length < 8 || duoCandidates.length < 8) {
    for (const trio of triosToEvaluate.slice(0, 90)) {
      if (hasMultipleMegas(trio)) continue;
      const e0 = slotEvalCache.get(trio[0].name.toLowerCase());
      const e1 = slotEvalCache.get(trio[1].name.toLowerCase());
      const e2 = slotEvalCache.get(trio[2].name.toLowerCase());
      if (!e0 || !e1 || !e2) continue;
      const evals = [e0, e1, e2];
      const sig = trio.map((m) => m.name.toLowerCase()).sort().join("||");

      if (abbCandidates.length < 8 && !abbCandidates.some((c) => c.id.endsWith(sig))) {
        for (const [leadIdx, bI, bJ] of indexPermutations) {
          const wI = new Set(evals[bI].weaknesses);
          const shared = evals[bJ].weaknesses.filter((w) => wI.has(w));
          if (shared.length >= 1) {
            const ordered: [number, number, number] =
              evals[bI].swapBr >= evals[bJ].swapBr ? [leadIdx, bI, bJ] : [leadIdx, bJ, bI];
            abbCandidates.push(
              buildTeamOptionFromEvals(
                evals[ordered[0]],
                evals[ordered[1]],
                evals[ordered[2]],
                "ABB",
                shared,
                "anti-meta-abb-fallback",
                sig
              )
            );
            break;
          }
        }
      }

      if (duoCandidates.length < 8 && !duoCandidates.some((c) => c.id.endsWith(sig))) {
        let bestPivot = 0;
        for (let idx = 1; idx < 3; idx++) {
          if (evals[idx].swapBr > evals[bestPivot].swapBr) bestPivot = idx;
        }
        const cores = [0, 1, 2].filter((idx) => idx !== bestPivot) as [number, number];
        const orderedDuo: [number, number, number] =
          evals[cores[0]].leadBr >= evals[cores[1]].leadBr
            ? [cores[0], bestPivot, cores[1]]
            : [cores[1], bestPivot, cores[0]];
        duoCandidates.push(
          buildTeamOptionFromEvals(
            evals[orderedDuo[0]],
            evals[orderedDuo[1]],
            evals[orderedDuo[2]],
            "DUO",
            [],
            "anti-meta-duo-fallback",
            sig
          )
        );
      }

      if (abcCandidates.length < 8 && !abcCandidates.some((c) => c.id.endsWith(sig))) {
        const m0 = e0;
        const m1 = e1.swapBr >= e2.swapBr ? e1 : e2;
        const m2 = e1.swapBr >= e2.swapBr ? e2 : e1;
        abcCandidates.push(
          buildTeamOptionFromEvals(m0, m1, m2, "ABC", [], "anti-meta-abc-fallback", sig)
        );
      }
    }
  }

  abbCandidates.sort((a, b) => b.compositeAntiMetaScore - a.compositeAntiMetaScore);
  abcCandidates.sort((a, b) => b.compositeAntiMetaScore - a.compositeAntiMetaScore);
  duoCandidates.sort((a, b) => b.compositeAntiMetaScore - a.compositeAntiMetaScore);

  const pickTopDiverseFinalists = (list: AntiMetaTeamOption[], maxCount: number): AntiMetaTeamOption[] => {
    const picked: AntiMetaTeamOption[] = [];
    const memberUsage = new Map<string, number>();
    const nonFeaturedLimit =
      featuredConstraints.length === 2 && !featuredConstraints[0].isRange && !featuredConstraints[1].isRange
        ? maxCount
        : 2;

    for (const item of list) {
      if (picked.length >= maxCount) break;
      const nonFeaturedNames = item.pokemon
        .map((p) => p.name.toLowerCase())
        .filter((n) => !featuredCandidateNameSet.has(n));
      const overused = nonFeaturedNames.some((n) => (memberUsage.get(n) || 0) >= nonFeaturedLimit);
      if (overused && list.length - picked.length > maxCount) continue;
      for (const n of nonFeaturedNames) {
        memberUsage.set(n, (memberUsage.get(n) || 0) + 1);
      }
      picked.push(item);
    }

    if (picked.length < maxCount) {
      for (const item of list) {
        if (picked.length >= maxCount) break;
        if (picked.some((p) => p.id === item.id)) continue;
        picked.push(item);
      }
    }
    return picked;
  };

  // =========================================================================
  // STAGE 2: 3-SLOT ALTERNATE MOVESET SIMULATION & OPTIMIZER
  // Simulates legal Fast + Charged move combinations for all 3 slots on the
  // top candidate lineups against the Top-100 role-weighted meta.
  // =========================================================================
  let movesetCombosSimulated = 0;
  const movesetVariantEvalCache = new Map<string, SlotCandidateEval>();

  const getOrComputeMovesetVariantEval = (
    baseEval: SlotCandidateEval,
    fMove: string,
    c1Move: string,
    c2Move: string
  ): SlotCandidateEval => {
    const cPairKey = [c1Move.toLowerCase(), c2Move.toLowerCase()].sort().join("+");
    const cacheKey = `${baseEval.member.name.toLowerCase()}|${fMove.toLowerCase()}|${cPairKey}`;
    const stdPairKey = [
      baseEval.member.chargedMove1.toLowerCase(),
      baseEval.member.chargedMove2.toLowerCase()
    ]
      .sort()
      .join("+");
    if (fMove.toLowerCase() === baseEval.member.fastMove.toLowerCase() && cPairKey === stdPairKey) {
      return baseEval;
    }
    const cached = movesetVariantEvalCache.get(cacheKey);
    if (cached) return cached;

    movesetCombosSimulated++;
    const variantMember: TeamMember = {
      ...baseEval.member,
      fastMove: fMove,
      chargedMove1: c1Move,
      chargedMove2: c2Move
    };
    const computed = evaluateMemberAgainstRoleMeta(
      variantMember,
      baseEval.baseSpecies,
      baseEval.weaknesses,
      baseEval.doubleWeaknesses,
      baseEval.resistances,
      baseEval.types
    );
    movesetVariantEvalCache.set(cacheKey, computed);
    return computed;
  };

  const optimizeTeamOptionMovesets = (option: AntiMetaTeamOption): AntiMetaTeamOption => {
    const e0 = slotEvalCache.get(option.pokemon[0].name.toLowerCase());
    const e1 = slotEvalCache.get(option.pokemon[1].name.toLowerCase());
    const e2 = slotEvalCache.get(option.pokemon[2].name.toLowerCase());
    if (
      !e0 ||
      !e1 ||
      !e2 ||
      e0.member.name.toLowerCase() !== option.pokemon[0].name.toLowerCase() ||
      e1.member.name.toLowerCase() !== option.pokemon[1].name.toLowerCase() ||
      e2.member.name.toLowerCase() !== option.pokemon[2].name.toLowerCase()
    ) {
      return option;
    }
    const baseEvals: [SlotCandidateEval, SlotCandidateEval, SlotCandidateEval] = [e0, e1, e2];

    const currentEvals: [SlotCandidateEval, SlotCandidateEval, SlotCandidateEval] = [
      baseEvals[0],
      baseEvals[1],
      baseEvals[2]
    ];

    const roleLabels =
      option.archetype === "ABB"
        ? ["Lead (A)", "Bait Swap (B1)", "Sweeper (B2)"]
        : option.archetype === "DUO"
        ? ["Core 1 (Lead)", "Pivot (Safe Swap)", "Core 2 (Co-Core)"]
        : ["Lead", "Safe Swap", "Closer"];
    const lgCpCap = getLeagueCpCap(normLeague);

    for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
      const stdEval = baseEvals[slotIdx];
      const pool = getAvailableMovePoolForPokemon(stdEval.member.name, normLeague);
      const fastPool = pool.fastMoves
        .map((f) => f.name.trim())
        .filter((f) => f && f.toLowerCase() !== "struggle")
        .slice(0, 2);
      if (fastPool.length === 0) fastPool.push(stdEval.member.fastMove);

      const rawChargedNames = pool.chargedMoves.map((c) => c.name.trim()).filter(Boolean);
      const stdChargedPair = [stdEval.member.chargedMove1, stdEval.member.chargedMove2];
      const chargedPool = rawChargedNames
        .filter((c) => !isPoolDominatedOrIllegalAltChargedMove(c, rawChargedNames, stdChargedPair, stdEval.types, lgCpCap))
        .slice(0, 4);
      if (chargedPool.length === 0) {
        chargedPool.push(stdEval.member.chargedMove1, stdEval.member.chargedMove2);
      }

      const rawChargedPairs: Array<[string, string]> = [];
      if (chargedPool.length <= 1) {
        const single = chargedPool[0] || stdEval.member.chargedMove1;
        rawChargedPairs.push([single, single]);
      } else {
        for (let i = 0; i < chargedPool.length; i++) {
          for (let j = i + 1; j < chargedPool.length; j++) {
            rawChargedPairs.push([chargedPool[i], chargedPool[j]]);
          }
        }
      }
      const nonDomPairs = rawChargedPairs.filter(
        ([c1, c2]) => !isDominatedSameTypeChargedPair(c1, c2, stdEval.types)
      );
      const chargedPairs = nonDomPairs.length > 0 ? nonDomPairs : rawChargedPairs;
      const hasDualTypeOption = chargedPairs.some(([c1, c2]) => {
        const t1 = buildChargedMoveFromName(c1, stdEval.types[0] || "normal", []).type;
        const t2 = buildChargedMoveFromName(c2, stdEval.types[0] || "normal", []).type;
        return (t1 || "").toLowerCase() !== (t2 || "").toLowerCase();
      });

      let bestSlotEval = currentEvals[slotIdx];
      const baselineTeam = buildTeamOptionFromEvals(
        currentEvals[0],
        currentEvals[1],
        currentEvals[2],
        option.archetype,
        option.sharedWeaknesses,
        option.id,
        "opt"
      );
      let bestScore = baselineTeam.compositeAntiMetaScore;

      const stdLow1 = stdEval.member.chargedMove1.toLowerCase();
      const stdLow2 = stdEval.member.chargedMove2.toLowerCase();
      for (const fMove of fastPool) {
        const fastChanged = fMove.toLowerCase() !== stdEval.member.fastMove.toLowerCase();
        for (const [c1, c2] of chargedPairs) {
          const c1InStd = c1.toLowerCase() === stdLow1 || c1.toLowerCase() === stdLow2;
          const c2InStd = c2.toLowerCase() === stdLow1 || c2.toLowerCase() === stdLow2;
          const chargedDiffCount = (c1InStd ? 0 : 1) + (c2InStd ? 0 : 1);
          if (fastChanged && chargedDiffCount > 0) continue;
          if (chargedDiffCount > 1) continue;

          const candEval = getOrComputeMovesetVariantEval(stdEval, fMove, c1, c2);
          if (candEval === stdEval) continue;

          const trialEvals: [SlotCandidateEval, SlotCandidateEval, SlotCandidateEval] = [
            slotIdx === 0 ? candEval : currentEvals[0],
            slotIdx === 1 ? candEval : currentEvals[1],
            slotIdx === 2 ? candEval : currentEvals[2]
          ];
          const trialTeam = buildTeamOptionFromEvals(
            trialEvals[0],
            trialEvals[1],
            trialEvals[2],
            option.archetype,
            option.sharedWeaknesses,
            option.id,
            "opt"
          );

          const c1S = buildChargedMoveFromName(c1, stdEval.types[0] || "normal", []);
          const c2S = buildChargedMoveFromName(c2, stdEval.types[0] || "normal", []);
          const isSameTypePair =
            c1.toLowerCase() !== c2.toLowerCase() &&
            (c1S.type || "").toLowerCase() === (c2S.type || "").toLowerCase();
          const roleAdj = isSameTypePair && slotIdx === 1 && hasDualTypeOption ? -1.2 : 0;
          const effectiveTrialScore = trialTeam.compositeAntiMetaScore + roleAdj;

          if (effectiveTrialScore > bestScore + 6.0) {
            bestScore = effectiveTrialScore;
            bestSlotEval = candEval;
          }
        }
      }

      currentEvals[slotIdx] = bestSlotEval;
    }

    const baseTeam = buildTeamOptionFromEvals(
      baseEvals[0],
      baseEvals[1],
      baseEvals[2],
      option.archetype,
      option.sharedWeaknesses,
      option.id,
      "base"
    );

    const altSlots: AntiMetaAltMovesetInfo[] = [0, 1, 2].map((sIdx) => {
      const stdM = baseEvals[sIdx].member;
      const optM = currentEvals[sIdx].member;
      const stdChargedKey = [stdM.chargedMove1.toLowerCase(), stdM.chargedMove2.toLowerCase()].sort().join("+");
      const optChargedKey = [optM.chargedMove1.toLowerCase(), optM.chargedMove2.toLowerCase()].sort().join("+");
      const isAlt =
        stdM.fastMove.toLowerCase() !== optM.fastMove.toLowerCase() || stdChargedKey !== optChargedKey;
      const stdRoleBr =
        sIdx === 0 ? baseEvals[0].leadBr : sIdx === 1 ? baseEvals[1].swapBr : baseEvals[2].closerBr;
      const optRoleBr =
        sIdx === 0 ? currentEvals[0].leadBr : sIdx === 1 ? currentEvals[1].swapBr : currentEvals[2].closerBr;

      return {
        slotIndex: sIdx,
        roleLabel: roleLabels[sIdx],
        pokemonName: optM.name,
        isAltMoveset: isAlt,
        standardFastMove: stdM.fastMove,
        standardCharged1: stdM.chargedMove1,
        standardCharged2: stdM.chargedMove2,
        fastMove: optM.fastMove,
        chargedMove1: optM.chargedMove1,
        chargedMove2: optM.chargedMove2,
        roleBrDelta: optRoleBr - stdRoleBr,
        coreBrDelta: 0
      };
    });

    const finalTeam = buildTeamOptionFromEvals(
      currentEvals[0],
      currentEvals[1],
      currentEvals[2],
      option.archetype,
      option.sharedWeaknesses,
      option.id,
      "final",
      altSlots
    );

    const totalCoreDelta = finalTeam.machineAggBr - baseTeam.machineAggBr;
    finalTeam.altMovesetSlots = altSlots.map((a) => ({
      ...a,
      coreBrDelta: a.isAltMoveset ? totalCoreDelta : 0
    }));
    finalTeam.id = option.id;
    return finalTeam;
  };

  const buildCuratedTempoTeams = (): {
    abb: AntiMetaTeamOption[];
    abc: AntiMetaTeamOption[];
    duo: AntiMetaTeamOption[];
  } | null => {
    try {
      const seenSeed = new Set<string>();
      const seededMetaNames: string[] = [];
      for (const nm of [...top50MetaThreats, ...fullRankedPool.slice(0, 85).map((m) => m.name)]) {
        const k = nm.toLowerCase();
        if (!seenSeed.has(k)) {
          seenSeed.add(k);
          seededMetaNames.push(nm);
          if (seededMetaNames.length >= 80) break;
        }
      }
      const metaTargets: MetaTargetWeight[] = seededMetaNames.map((name, idx) => ({
        name,
        weight: roleMeta.fieldWeights.get(name) ?? 1 / Math.max(1, seededMetaNames.length),
        roleLeadWeight: roleMeta.leadWeights.get(name) ?? roleMeta.fieldWeights.get(name) ?? 0.015,
        roleSwapWeight: roleMeta.swapWeights.get(name) ?? roleMeta.fieldWeights.get(name) ?? 0.015,
        roleCloserWeight: roleMeta.closerWeights.get(name) ?? roleMeta.fieldWeights.get(name) ?? 0.015,
        rank: idx + 1
      }));
      const coachModel = getActiveCoachModel();
      const spW = coachModel.oppShieldPolicy?.weights;
      const tempoCfg = resolveLeagueTempoConfig(normLeague);
      const coachLgKey =
        tempoCfg.cpCap >= 10000
          ? "MASTER LEAGUE"
          : tempoCfg.cpCap === 2500
          ? "ULTRA LEAGUE"
          : tempoCfg.cpCap <= 500
          ? "LITTLE LEAGUE"
          : "GREAT LEAGUE";
      const coachBackPriors =
        coachModel.backlineCoOccurrence?.[normLeague.toUpperCase()] ||
        coachModel.backlineCoOccurrence?.[coachLgKey] ||
        null;
      const oppPriors: CoachOpponentPriors = {
        pOppShieldNuke: Math.max(0.15, Math.min(0.95, (coachModel.oppShieldPolicy?.shieldRatePct ?? 38.7) / 55)),
        pOppShieldBait: Math.max(0.1, Math.min(0.9, coachModel.oppStrategyProfile?.baitRateWithShields ?? 0.35)),
        maxBaitRisk: 0.5,
        shieldBias: coachModel.oppShieldPolicy?.bias,
        wDmgFracHp: spW?.dmgFracOfHp,
        wRawDmgFrac: spW?.rawDmgFrac,
        wIsLethal: spW?.isLethal,
        wHas2Shields: spW?.has2Shields,
        wIsBait: spW?.isBaitMove,
        wOppEnergyReady: spW?.oppEnergyReady,
        baitRateWithShields: coachModel.oppStrategyProfile?.baitRateWithShields,
        nukeRateNoShields: coachModel.oppStrategyProfile?.nukeRateNoShields,
        counterSwapBrDropMedian: coachModel.oppStrategyProfile?.counterSwapBrDropMedian,
        oppCatchAttemptRate: coachModel.oppStrategyProfile?.oppCatchAttemptRate,
        oppOptimalTimingRate: coachModel.oppStrategyProfile?.oppOptimalTimingRate,
        minimaxRationalityAlpha: coachModel.oppStrategyProfile?.minimaxRationalityAlpha,
        activeUserElo: resolvedUserElo ?? 2200,
        abbLeadStayMinBr: coachModel.tacticalCoach?.abbLeadStayMinBr,
        abbBaitMinBr: coachModel.tacticalCoach?.abbBaitMinBr,
        abcLeadStayMinBr: coachModel.tacticalCoach?.abcLeadStayMinBr,
        abcSoftLoseMinBr: coachModel.tacticalCoach?.abcSoftLoseMinBr,
        counterSwapGainThreshold: coachModel.tacticalCoach?.counterSwapGainThreshold
      };
      const fixedNames = featuredConstraints
        .filter((fc) => !fc.isRange && fc.candidates.length === 1)
        .map((fc) => fc.candidates[0].name);
      const s1 = synthesizeStage1Shortlists({
        league: normLeague,
        isProOrVip: tempoProFlag,
        useRaidHundoMegaIv: tempoHundoMega,
        featuredPokemon: fixedNames,
        metaTargets,
        battleLogs: seasonBattleLogs || [],
        activeUserElo: resolvedUserElo ?? 2200,
        archetypes: ["ABC", "ABB", "DUO"],
        candidatePoolLimit: 96,
        shortlistPerSlot: 12,
        builtRoster: tempoOptions?.builtRoster,
        coachBacklinePriors: coachBackPriors
      });

      const nodeSlotEvalCache = new Map<string, SlotCandidateEval>();
      const getEvalForNode = (node: { name: string; baseKey?: string; types: string[]; member: TeamMember }): SlotCandidateEval => {
        const ivTag = node.member.ivs || "";
        const cacheK = `${node.name.toLowerCase()}|${node.member.cp}|${ivTag}`;
        let baseEv = nodeSlotEvalCache.get(cacheK);
        if (!baseEv) {
          const legacyEv = slotEvalCache.get(node.name.toLowerCase());
          if (
            legacyEv &&
            legacyEv.member.name.toLowerCase() === node.name.toLowerCase() &&
            legacyEv.member.cp === node.member.cp &&
            (legacyEv.member.ivs || "") === ivTag
          ) {
            baseEv = legacyEv;
            nodeSlotEvalCache.set(cacheK, baseEv);
          }
        }
        if (!baseEv) {
          const wList: string[] = [];
          const dwList: string[] = [];
          const rList: string[] = [];
          for (const atkType of ALL_18_TYPES) {
            const mult = getTypeMultiplier(atkType, node.types);
            if (mult > 1.9) {
              wList.push(atkType);
              dwList.push(atkType);
            } else if (mult > 1.2) {
              wList.push(atkType);
            } else if (mult < 0.85) {
              rList.push(atkType);
            }
          }
          const dbEntry = POKEMON_DATABASE[node.name];
          const bSpecies =
            node.baseKey ||
            extractBaseSpeciesKey(node.name, dbEntry?.speciesId, dbEntry?.baseSpecies);
          baseEv = evaluateMemberAgainstRoleMeta(
            node.member,
            bSpecies,
            wList,
            dwList,
            rList,
            node.types
          );
          nodeSlotEvalCache.set(cacheK, baseEv);
        }
        return getOrComputeMovesetVariantEval(baseEv, node.member.fastMove, node.member.chargedMove1, node.member.chargedMove2);
      };
      const crossSelected = selectCuratedSlotsAcrossArchetypes(s1.shortlistsByArchAndSlot, s1.coreDist, oppPriors, {
        featuredPokemon: fixedNames,
        isMasterLeague: tempoCfg.cpCap >= 10000,
        poolNodes: s1.pool,
        metaTargets,
        computeStaticCoreBr: (trio) => {
          const e0 = getEvalForNode(trio.slots[0]);
          const e1 = getEvalForNode(trio.slots[1]);
          const e2 = getEvalForNode(trio.slots[2]);
          return buildTeamOptionFromEvals(e0, e1, e2, trio.archetype, [], "s1-static", trio.id).machineAggBr;
        }
      });

      const slotOrder: TempoSlotKind[] = ["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"];
      const renderedTrioSigs = new Set<string>();
      const unorderedSigForTeam = (members: TeamMember[]): string =>
        members
          .map((m) => extractBaseSpeciesKey(stripMegaOrPrimalToBaseName(m.name)).toLowerCase())
          .sort()
          .join("|");
      const mapArch = (arch: "ABB" | "ABC" | "DUO", fallbackList: AntiMetaTeamOption[]): AntiMetaTeamOption[] => {
        const selected = crossSelected[arch];
        const mapped: AntiMetaTeamOption[] = [];
        const roleLabels =
          arch === "ABB"
            ? ["Lead A", "Bait B1", "Sweeper B2"]
            : arch === "DUO"
            ? ["Core 1", "Pivot", "Core 2"]
            : ["Lead A", "Safe Swap B", "Closer C"];
        const orderedEntries: Array<{ slotKind: TempoSlotKind; cur: NonNullable<typeof selected[TempoSlotKind]> }> = [];
        if (selected?.BEST_OVERALL) {
          orderedEntries.push({ slotKind: "BEST_OVERALL", cur: selected.BEST_OVERALL });
        }
        const styleEntries = (["BEATDOWN", "PACE", "BULK"] as const)
          .map((sk) => ({ slotKind: sk as TempoSlotKind, cur: selected?.[sk] }))
          .filter((x): x is { slotKind: TempoSlotKind; cur: NonNullable<typeof selected[TempoSlotKind]> } => Boolean(x.cur))
          .sort((a, b) => b.cur.sFinal - a.cur.sFinal || b.cur.simWinPct - a.cur.simWinPct);
        orderedEntries.push(...styleEntries);
        if (selected?.SPICE) {
          orderedEntries.push({ slotKind: "SPICE", cur: selected.SPICE });
        }

        for (let idx = 0; idx < orderedEntries.length; idx++) {
          const { slotKind, cur } = orderedEntries[idx];
          const e0 = getEvalForNode(cur.trio.slots[0]);
          const e1 = getEvalForNode(cur.trio.slots[1]);
          const e2 = getEvalForNode(cur.trio.slots[2]);
          const sharedW = arch === "ABB"
            ? e1.weaknesses.filter((w) => e2.weaknesses.includes(w))
            : [];
          const altMovesetSlots: AntiMetaAltMovesetInfo[] = ([0, 1, 2] as const).map((sIdx) => {
            const sl = cur.trio.slots[sIdx];
            const ev = sIdx === 0 ? e0 : sIdx === 1 ? e1 : e2;
            const roleBrVal = sIdx === 0 ? ev.leadBr : sIdx === 1 ? ev.swapBr : ev.closerBr;
            const stdBrApprox = Number.isFinite(sl.deltaEvVsStd) ? roleBrVal - Math.round(sl.deltaEvVsStd) : roleBrVal;
            const isAltFlag = Boolean(sl.isAltMoveset || sl.isLegacyUpgradeTarget);
            return {
              slotIndex: sIdx,
              roleLabel: roleLabels[sIdx],
              pokemonName: sl.name,
              isAltMoveset: isAltFlag,
              standardFastMove: sl.standardFastMove,
              standardCharged1: sl.standardCharged1,
              standardCharged2: sl.standardCharged2,
              fastMove: sl.member.fastMove,
              chargedMove1: sl.member.chargedMove1,
              chargedMove2: sl.member.chargedMove2,
              roleBrDelta: isAltFlag ? (roleBrVal - stdBrApprox || Math.round(sl.deltaEvVsStd)) : 0,
              coreBrDelta: isAltFlag ? Math.round(sl.deltaEvVsStd) : 0
            };
          });
          const built = buildTeamOptionFromEvals(
            e0,
            e1,
            e2,
            arch,
            sharedW,
            `tempo-${arch.toLowerCase()}-${slotKind.toLowerCase()}`,
            cur.trio.id,
            altMovesetSlots
          );
          const builtMembers: [TeamMember, TeamMember, TeamMember] = [
            cur.trio.slots[0].builtPokemonId
              ? { ...cur.trio.slots[0].member, builtPokemonId: cur.trio.slots[0].builtPokemonId }
              : { ...cur.trio.slots[0].member },
            cur.trio.slots[1].builtPokemonId
              ? { ...cur.trio.slots[1].member, builtPokemonId: cur.trio.slots[1].builtPokemonId }
              : { ...cur.trio.slots[1].member },
            cur.trio.slots[2].builtPokemonId
              ? { ...cur.trio.slots[2].member, builtPokemonId: cur.trio.slots[2].builtPokemonId }
              : { ...cur.trio.slots[2].member }
          ];
          const presetParity = evaluateOrAutoOrderTeam(builtMembers, normLeague, {
            reorderSlots: false,
            manualArchetypeOverride: arch,
            seasonBattleLogs,
            currentSeason
          });
          renderedTrioSigs.add(unorderedSigForTeam(builtMembers));
          mapped.push({
            ...built,
            rank: idx + 1,
            pokemon: builtMembers,
            leadAggBr: presetParity.leadAggBr,
            machineAggBr: presetParity.machineAggBr,
            safeSwapBr: presetParity.safeSwapBr,
            closerSwapBr: presetParity.closerSwapBr,
            closerBr: presetParity.closerBr,
            topMetaTargetsTotal: presetParity.topMetaTargetsTotal,
            topMetaWinsCount: presetParity.topMetaWinsCount,
            keyMetaTargetsBeaten: presetParity.keyMetaTargetsBeaten,
            keyThreats: presetParity.keyThreats,
            coreBreakers: presetParity.coreBreakers,
            rawMatrixCoreBr: presetParity.machineAggBr,
            simEv: cur.sFinal,
            simWinPct: cur.simWinPct,
            tempoSlot: slotKind,
            tempoBadge: cur.tempoBadge,
            useRaidHundoMegaIv: tempoHundoMega,
            leadPlaybook: cur.leadPlaybook,
            compositeAntiMetaScore: Number((cur.evDeep / 10).toFixed(1)),
            synergySummary: `${cur.tempoBadge ? `[${cur.tempoBadge}] ` : ""}${built.synergySummary}`
          });
        }
        if (mapped.length > 0) return mapped;
        const dedupedFb = fallbackList.filter((t) => {
          const sig = unorderedSigForTeam(t.pokemon);
          if (renderedTrioSigs.has(sig)) return false;
          renderedTrioSigs.add(sig);
          return true;
        });
        return (dedupedFb.length > 0 ? dedupedFb : fallbackList).slice(0, 5).map((t, i) => ({
          ...t,
          rank: i + 1,
          tempoSlot: slotOrder[i] || "BEST_OVERALL"
        }));
      };

      const rawAbb = pickTopDiverseFinalists(abbCandidates, 5);
      const rawAbc = pickTopDiverseFinalists(abcCandidates, 5);
      const rawDuo = pickTopDiverseFinalists(duoCandidates, 5);
      return {
        abb: mapArch("ABB", rawAbb),
        abc: mapArch("ABC", rawAbc),
        duo: mapArch("DUO", rawDuo)
      };
    } catch {
      return null;
    }
  };

  const curatedResult = featuredConstraints.some((fc) => fc.isRange) ? null : buildCuratedTempoTeams();

  const abbFinalists = curatedResult
    ? curatedResult.abb
    : pickTopDiverseFinalists(abbCandidates, 5).map((opt, idx) => ({
        ...(idx < 3 ? optimizeTeamOptionMovesets(opt) : opt),
        tempoSlot: (["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"] as TempoSlotKind[])[idx] || "BEST_OVERALL"
      }));
  const abcFinalists = curatedResult
    ? curatedResult.abc
    : pickTopDiverseFinalists(abcCandidates, 5).map((opt, idx) => ({
        ...(idx < 3 ? optimizeTeamOptionMovesets(opt) : opt),
        tempoSlot: (["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"] as TempoSlotKind[])[idx] || "BEST_OVERALL"
      }));
  const duoFinalists = curatedResult
    ? curatedResult.duo
    : pickTopDiverseFinalists(duoCandidates, 5).map((opt, idx) => ({
        ...(idx < 3 ? optimizeTeamOptionMovesets(opt) : opt),
        tempoSlot: (["BEST_OVERALL", "BEATDOWN", "PACE", "BULK", "SPICE"] as TempoSlotKind[])[idx] || "BEST_OVERALL"
      }));

  const top5AbbTeams = abbFinalists.slice(0, 5).map((item, idx) => ({ ...item, rank: idx + 1 }));
  const top5AbcTeams = abcFinalists.slice(0, 5).map((item, idx) => ({ ...item, rank: idx + 1 }));
  const top5DuoTeams = duoFinalists.slice(0, 5).map((item, idx) => ({ ...item, rank: idx + 1 }));
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

  const finalResult: AntiMetaTeamBuilderResult = {
    league: normLeague,
    leagueAbbr: getLeagueAbbreviation(normLeague),
    featuredPokemon: featuredConstraints.map((fc) => fc.displayLabel),
    top5AbbTeams,
    top5AbcTeams,
    top5DuoTeams,
    candidatesEvaluated,
    movesetCombosSimulated,
    metaTargetCount: targetAuditTotal,
    top25MetaNames: roleMeta.top25Threats,
    top25MetaList: top50MetaList,
    top50MetaList,
    metaSummaryLabel: (() => {
      const parts = [`${roleMeta.wHistPct}% Personal`];
      if ((roleMeta.wGblLogPct || 0) > 0) {
        parts.push(
          `${roleMeta.wGblLogPct}% GO Battle Log${roleMeta.gblLogEloRangeLabel ? ` ${roleMeta.gblLogEloRangeLabel}` : ""}`
        );
      }
      if ((roleMeta.crowdMatchCount || 0) > 0 && (roleMeta.wCrowdPct || 0) > 0) {
        parts.push(
          `${roleMeta.wCrowdPct}% SilphScope${roleMeta.crowdTargetElo ? ` ELO ${roleMeta.crowdTargetElo}` : ""} (${roleMeta.crowdMatchCount})`
        );
      }
      parts.push(`${roleMeta.wPvPokePct ?? roleMeta.wMetaPct}% PvPoke`);
      return `Top-100 4-Tier Meta (${parts.join(" / ")} • Auditing Top ${targetAuditTotal} w/ Blended Movesets)`;
    })(),
    elapsedMs: Math.max(1, Math.round(t1 - t0))
  };
  if (ANTI_META_RESULT_CACHE.size > 40) {
    ANTI_META_RESULT_CACHE.clear();
  }
  ANTI_META_RESULT_CACHE.set(resultCacheKey, finalResult);
  return finalResult;
}

export interface PersonalBestTempoSummary {
  slot: TempoSlotKind;
  winRatePct: number;
  games: number;
}

/**
 * Read-only badge helper identifying the playstyle slot with the user's highest empirical WR
 * in the target league (`>= 15` league logs, `>= 5` games in bucket, `>= 52%` WR). 0% weight on S_final.
 */
export function computePersonalBestTempoSlot(
  battleLogs: Array<{ league: string; result: string; presetId?: string; userPokemon?: string[] }>,
  presets: TeamPreset[],
  league: string
): PersonalBestTempoSummary | null {
  const normLg = normalizeLeagueName(league);
  const inLg = (battleLogs || []).filter((l) => normalizeLeagueName(l.league) === normLg);
  if (inLg.length < 15) return null;

  const presetById = new Map<string, TeamPreset>();
  for (const p of presets || []) {
    if (p?.id) presetById.set(p.id, p);
  }

  const winsMap = new Map<TempoSlotKind, number>();
  const gamesMap = new Map<TempoSlotKind, number>();

  for (const log of inLg) {
    const pSlot = log.presetId ? presetById.get(log.presetId)?.tempoSlot : undefined;
    let bucket: TempoSlotKind = "BULK";
    if (pSlot === "BEATDOWN" || pSlot === "PACE" || pSlot === "BULK") {
      bucket = pSlot;
    } else {
      let dptSum = 0;
      let eptSum = 0;
      let cnt = 0;
      for (const sp of (log.userPokemon || []).slice(0, 3)) {
        const stats = findPokemonByName(sp);
        if (!stats) continue;
        const fmObj = stats.defaultFastMove;
        if (!fmObj) continue;
        const turns = Math.max(1, fmObj.turns || 2);
        dptSum += (fmObj.power || 0) / turns;
        eptSum += (fmObj.energyGain || 0) / turns;
        cnt++;
      }
      if (cnt > 0) {
        const meanDpt = dptSum / cnt;
        const meanEpt = eptSum / cnt;
        bucket = meanDpt >= 3.6 ? "BEATDOWN" : meanEpt >= 3.6 ? "PACE" : "BULK";
      }
    }
    gamesMap.set(bucket, (gamesMap.get(bucket) || 0) + 1);
    if (String(log.result || "").toUpperCase() === "WIN") {
      winsMap.set(bucket, (winsMap.get(bucket) || 0) + 1);
    }
  }

  let bestSlot: TempoSlotKind | null = null;
  let bestWr = -1;
  let bestGames = 0;
  for (const slot of ["BEATDOWN", "PACE", "BULK"] as const) {
    const g = gamesMap.get(slot) || 0;
    if (g < 5) continue;
    const wr = (winsMap.get(slot) || 0) / g;
    if (wr >= 0.52 && wr > bestWr) {
      bestWr = wr;
      bestSlot = slot;
      bestGames = g;
    }
  }
  return bestSlot
    ? { slot: bestSlot, winRatePct: Math.round(bestWr * 100), games: bestGames }
    : null;
}

export interface CompetitiveArchetypePlaybook {
  code: "ABB" | "ABC" | "DUO";
  title: string;
  subtitle: string;
  slotRoles: [string, string, string];
  howToPlay: string;
  proTactics: string[];
}

export const COMPETITIVE_ARCHETYPE_PLAYBOOKS: Record<"ABB" | "ABC" | "DUO", CompetitiveArchetypePlaybook> = {
  DUO: {
    code: "DUO",
    title: "Duo-Core Teams (Symmetric Yin & Yang Core + Safe Switch)",
    subtitle: "Classic symmetric synergy (e.g., Swampert/Skarmory) where #1 & #3 cover each other's weaknesses perfectly and can be swapped to adapt to the meta.",
    slotRoles: ["[Core 1] Lead", "[Pivot] Safe Switch", "[Core 2] Co-Core"],
    howToPlay:
      "These teams recreate the symmetric synergy of classic duo-cores like Swampert/Skarmory. The 1st Pokémon is your Lead. The 1st and 3rd Pokémon are selected to cover each other's weaknesses perfectly — think of them as Yin & Yang opposite attackers (1st counters whatever 3rd loses to; 3rd counters whatever 1st loses to). Because of this symmetry, you can swap your 1st and 3rd Pokémon to adapt to daily micro-meta shifts while keeping the exact same team. The 2nd Pokémon is your Safe Switch: it does okay against whatever your Lead loses to and avoids hard losses across the meta. If you win lead, stay in and maintain alignment. When you lose lead, switch to your 2nd (Safe Switch) to fight for Switch Advantage or exit with a Shield Advantage, then return with your 1st or 3rd to farm down for an Energy Advantage.",
    proTactics: [
      "Win Lead: Stay in and preserve alignment so your Co-Core (#3) sweeps their backline.",
      "Lose Lead: Pivot immediately to #2 Safe Switch. Fight to flip Switch Advantage (1S) or force a +1 Shield Advantage (0S).",
      "Soft Loss & Farm-Down: If #2 cannot flip switch, let it faint without burning your 2nd shield so #1 or #3 can return and farm down for loaded energy.",
      "Meta Adaptation: If you see a streak of leads that beat #1, swap #1 and #3 in the editor while keeping #2 as your Pivot."
    ]
  },
  ABC: {
    code: "ABC",
    title: "ABC Teams (Balanced Directional Triangle)",
    subtitle: "Dedicated anti-meta Lead (#1), high-consistency Safe Switch (#2), and hard-counter Closer (#3).",
    slotRoles: ["[Lead] Starter", "[Swap] Safe Switch", "[Closer] Anchor"],
    howToPlay:
      "The 1st Pokémon is your Lead, chosen to counter the most common leads in the league. The 2nd is your Safe Switch, which holds its own against your Lead's losses and avoids hard losses against the field. The 3rd hard-counters whatever your Lead loses to. If you win lead, stay in. When you lose lead, switch to your 2nd (Safe Switch) and try to win Switch Advantage; if that isn't possible, exit the matchup with a Shield Advantage, then bring back your 1st or 3rd after your 2nd faints to farm down for an Energy Advantage.",
    proTactics: [
      "Win Lead: Maintain switch alignment and match shields up to 1S.",
      "Lose Lead: Pivot to #2 Safe Switch to absorb damage, pressure shields, and avoid giving up both switch and shields.",
      "Opp Counter-Swaps vs Your Lead: Answer with #3 Closer if it hard-walls their swap, or #2 Safe Switch to preserve your Closer's alignment."
    ]
  },
  ABB: {
    code: "ABB",
    title: "ABB Teams (Backline Protector Lead + Bait Swap & Sweeper)",
    subtitle: "Two shared-weakness meta counters in the back (#2 Bait & #3 Sweeper) protected by #1 Lead.",
    slotRoles: ["[A] Lead Protector", "[B1] Bait Swap", "[B2] Sweeper"],
    howToPlay:
      "ABB teams put two meta counters in the back (B1 & B2) and use their strongest protector as the Lead (A). Because your two meta counters are in the back, you will lose or pivot out of lead more often, requiring advanced finesse. Whenever your Lead faces a Pokémon that beats your backline, stay in to eliminate it at all costs! If your Lead faces any Pokémon it does not hard-counter, soften it up (or pivot immediately) and switch to your 2nd (B1 Bait Swap) to lure out your opponent's backline counter. Defeat their lured counter with your Lead (A), then clean up the endgame with your 3rd (B2 Sweeper) using spammy charged moves and shield/energy advantage.",
    proTactics: [
      "Lead Faces Backline Threat: Stay in at all costs (commit up to 2S) — your Lead A is the only answer to your backline's shared weakness.",
      "Neutral or Bad Lead: Chip/soften and pivot to #2 (B1 Bait Swap) to draw out their counter to your B-pair.",
      "After B1 Lures Their Counter: Take a controlled Soft Loss (0S) on B1, return with #1 Lead A to farm down, and sweep with #3 (B2)."
    ]
  }
};

export interface TacticalRecommendationResult {
  visible: boolean;
  phaseBadge: string;
  actionText: string;
  actionLabel: string;
  shieldPlan: string;
  goalText: string;
  oneLineBadge: string;
  oneLineBadgeText: string;
  tone: "emerald" | "amber" | "sky" | "rose";
  urgencyColor: "emerald" | "amber" | "sky" | "rose";
  recommendedSwapSlotIndex: number | null;
  recommendedSwapPokemon: string | null;
  candidateScores?: Record<string, number>;
}

/**
 * Scales a 100%-HP Battle Rating (BR) by the actual remaining HP% of both Pokémon:
 *   BR_live = clamp(150, 850, round(baseBr + 220 * ln(max(8, userHpPct) / max(8, oppHpPct))))
 */
export function scaleBrByHpRatio(baseBr: number, userHpPct: number = 100, oppHpPct: number = 100): number {
  const uHp = Math.max(8, Math.min(100, Number.isFinite(userHpPct) ? userHpPct : 100));
  const oHp = Math.max(8, Math.min(100, Number.isFinite(oppHpPct) ? oppHpPct : 100));
  if (Math.abs(uHp - oHp) <= 1) return Math.round(baseBr);
  const delta = 220 * Math.log(uHp / oHp);
  return Math.max(150, Math.min(850, Math.round(baseBr + delta)));
}

/**
 * Conservative unshielded Charged Move attribution from observed HP drop:
 * - Returns null whenever the attack was shielded or hpDeltaPct < 5%.
 * - Only returns a move name when |hpDeltaPct - move.damagePct| <= 8% AND
 *   every other candidate move on that Pokémon is separated by >= 12%.
 */
export function inferUnshieldedChargedMoveName(
  hpDeltaPct: number,
  shielded: boolean,
  candidateMoves: Array<{ name: string; damagePct: number }>
): string | null {
  if (shielded || !Number.isFinite(hpDeltaPct) || hpDeltaPct < 5 || !candidateMoves || candidateMoves.length === 0) {
    return null;
  }
  const uniqueMoves = new Map<string, number>();
  for (const m of candidateMoves) {
    if (m && m.name && Number.isFinite(m.damagePct) && m.damagePct > 0) {
      uniqueMoves.set(m.name.trim(), m.damagePct);
    }
  }
  const sorted = Array.from(uniqueMoves.entries())
    .map(([name, damagePct]) => ({ name, damagePct, diff: Math.abs(hpDeltaPct - damagePct) }))
    .sort((a, b) => a.diff - b.diff);
  if (sorted.length === 0) return null;
  const best = sorted[0];
  if (best.diff > 8) return null;
  if (sorted.length > 1) {
    const second = sorted[1];
    if (Math.abs(best.damagePct - second.damagePct) < 12 && second.diff < 12) {
      return null;
    }
  }
  return best.name;
}

/**
 * Real-time Lead, Swap, Post-Faint, Persistent-HP & Shield Callout Tactical Engine (v3.40):
 * - Persists HP% across all non-fainted Pokémon on both teams (userSlotHpPct[0..2] & oppSlotHpPct[0..2])
 *   and scales both active and bench matchups by remaining HP ratio.
 * - Issues immediate SHIELD (1S) vs NO SHIELD (TANK IT) callouts when "Attack incoming! Use a Protect Shield?" appears.
 * - Evaluates Post-Faint "Switch in a new Pokémon?" replacement options across:
 *   1. Active Opponent Matchup & Farm Potential (45%)
 *   2. Both Swap Clocks (playerSwapRemainingSec & oppSwapRemainingSec) (25%)
 *   3. Known Revealed Bench Opponent(s) with Persistent Bench HP% (20%)
 *   4. Expected Unseen Meta Threats (10%)
 */
export function computeTacticalLeadAndSwapRecommendation(params: {
  team: TeamMember[];
  archetype: "ABB" | "ABC" | "DUO";
  sharedWeaknesses?: string[];
  activeUserIdx: number;
  scannedOpponents: string[];
  activeOppName: string;
  userShields: number;
  oppShields: number;
  userFaintedSlots?: boolean[];
  oppFaintedSlots?: boolean[];
  userSlotHpPct?: number[];
  oppSlotHpPct?: number[];
  activeOppSlotIdx?: number;
  playerSwapRemainingSec?: number;
  oppSwapRemainingSec?: number;
  lastOppSwitchWasFaint?: boolean;
  isPostFaintPrompt?: boolean;
  isAttackIncomingPrompt?: boolean;
  maxOppMoveDmgPct?: number;
  minOppMoveDmgPct?: number;
  maxOppMoveName?: string;
  minOppMoveName?: string;
  thirdOppMoveDmgPct?: number;
  thirdOppMoveName?: string;
  fourthOppMoveDmgPct?: number;
  fourthOppMoveName?: string;
  league: string;
  knownOpponent6?: string[];
}): TacticalRecommendationResult {
  const {
    team,
    archetype,
    activeUserIdx,
    scannedOpponents,
    activeOppName,
    userShields,
    oppShields,
    userFaintedSlots = [false, false, false],
    oppFaintedSlots = [false, false, false],
    userSlotHpPct = [100, 100, 100],
    oppSlotHpPct = [100, 100, 100],
    activeOppSlotIdx,
    playerSwapRemainingSec = 0,
    oppSwapRemainingSec = 0,
    lastOppSwitchWasFaint = false,
    isPostFaintPrompt = false,
    isAttackIncomingPrompt = false,
    maxOppMoveDmgPct = 55,
    minOppMoveDmgPct = 30,
    maxOppMoveName = "Nuke",
    minOppMoveName = "Bait",
    thirdOppMoveDmgPct = 0,
    thirdOppMoveName = "",
    fourthOppMoveDmgPct = 0,
    fourthOppMoveName = "",
    league,
    knownOpponent6
  } = params;

  const makeRec = (
    visible: boolean,
    phaseBadge: string,
    actionText: string,
    shieldPlan: string,
    goalText: string,
    tone: "emerald" | "amber" | "sky" | "rose",
    recommendedSwapSlotIndex: number | null = null,
    recommendedSwapPokemon: string | null = null,
    candidateScores: Record<string, number> = {}
  ): TacticalRecommendationResult => {
    const labelWithPhase = phaseBadge ? `[${phaseBadge}] ${actionText}` : actionText;
    const oneLine = `${phaseBadge}: ${actionText} • ${shieldPlan} • Goal: ${goalText}`;
    return {
      visible,
      phaseBadge,
      actionText,
      actionLabel: labelWithPhase,
      shieldPlan,
      goalText,
      oneLineBadge: oneLine,
      oneLineBadgeText: oneLine,
      tone,
      urgencyColor: tone,
      recommendedSwapSlotIndex,
      recommendedSwapPokemon,
      candidateScores
    };
  };

  if (!team || team.length < 3 || !activeOppName || activeOppName === "Waiting...") {
    return makeRec(false, "", "", "", "", "sky", null, null, {});
  }

  const uS = Math.max(0, Math.min(2, userShields));
  const oS = Math.max(0, Math.min(2, oppShields));
  const curIdx = Math.max(0, Math.min(2, activeUserIdx));
  const curMember = team[curIdx] || team[0];

  const resolvedOppIdx =
    typeof activeOppSlotIdx === "number" && activeOppSlotIdx >= 0 && activeOppSlotIdx < 3
      ? activeOppSlotIdx
      : Math.max(
          0,
          scannedOpponents.findIndex((o) => o && o.toLowerCase() === activeOppName.toLowerCase())
        );

  const getUserSlotHp = (idx: number): number => {
    if (userFaintedSlots[idx]) return 0;
    const raw = userSlotHpPct[idx];
    return typeof raw === "number" && Number.isFinite(raw) ? Math.max(1, Math.min(100, Math.round(raw))) : 100;
  };

  const getOppSlotHp = (idx: number): number => {
    if (oppFaintedSlots[idx]) return 0;
    const raw = oppSlotHpPct[idx];
    return typeof raw === "number" && Number.isFinite(raw) ? Math.max(1, Math.min(100, Math.round(raw))) : 100;
  };

  const activeUserHp = getUserSlotHp(curIdx);
  const activeOppHp = getOppSlotHp(resolvedOppIdx);

  const userAliveCount = Math.max(1, Math.min(3, 3 - userFaintedSlots.filter(Boolean).length));
  const oppAliveCount = Math.max(1, Math.min(3, 3 - oppFaintedSlots.filter(Boolean).length));

  // Compute 9x9 shield matrix for all 3 team members against the active opponent
  const matchup9x9 = getOverlayRealtime9x9Matchup(activeOppName, team, false, league);

  // Live HP-scaled BR for user slotIdx vs active opponent
  const getBr = (slotIdx: number, myS: number, theirS: number): number => {
    const grid = matchup9x9.slotGrids[slotIdx];
    const sU = Math.max(0, Math.min(2, myS));
    const sO = Math.max(0, Math.min(2, theirS));
    const baseBr = grid?.[sU]?.[sO] ?? 500;
    return scaleBrByHpRatio(baseBr, getUserSlotHp(slotIdx), activeOppHp);
  };

  // Pairwise BR between any user slot/pokemon and any opponent slot/pokemon, scaled by their persistent HP%
  const getPairBr = (
    attackerName: string,
    defenderName: string,
    myS: number,
    theirS: number,
    attackerHpPct: number = 100,
    defenderHpPct: number = 100
  ): number => {
    const sU = Math.max(0, Math.min(2, myS));
    const sO = Math.max(0, Math.min(2, theirS));
    const baseBr = evaluateFastRoughShieldBattleRating(attackerName, defenderName, sU, sO, league);
    return scaleBrByHpRatio(baseBr, attackerHpPct, defenderHpPct);
  };

  const curBrNow = getBr(curIdx, uS, oS);
  const curBr00 = getBr(curIdx, 0, 0);
  const curBr11 = getBr(curIdx, Math.min(1, uS), Math.min(1, oS));
  const curBr22 = getBr(curIdx, uS, oS);
  const curBrDownShield = oS > 0 ? getBr(curIdx, Math.max(0, uS - 1), oS) : curBr00;

  // Check if active opponent threatens ABB backline (B1 & B2)
  const b1Br = getBr(1, Math.min(1, uS), Math.min(1, oS));
  const b2Br = getBr(2, Math.min(1, uS), Math.min(1, oS));
  const oppBeatsBackline = b1Br < 475 && b2Br < 475;

  const isLeadPhase =
    scannedOpponents.length <= 1 &&
    curIdx === 0 &&
    userAliveCount === 3 &&
    oppAliveCount === 3 &&
    activeUserHp >= 75 &&
    activeOppHp >= 75;
  const isOppSwapped =
    scannedOpponents.length > 1 && activeOppName.toLowerCase() !== (scannedOpponents[0] || "").toLowerCase();

  // Known alive bench opponents with their persistent slot index & stored HP%
  const revealedBenchOppEntries = scannedOpponents
    .map((oppName, idx) => ({ name: oppName, idx, hpPct: getOppSlotHp(idx) }))
    .filter((entry) => entry.name && entry.name.toLowerCase() !== activeOppName.toLowerCase() && !oppFaintedSlots[entry.idx]);
  const revealedBenchOpps = revealedBenchOppEntries.map((e) => e.name);

  // In Show 6 Mode (when knownOpponent6 has valid species), strictly limit unseen backline pool to unrevealed Pokémon in Opponent's 6
  const validKnown6 = (knownOpponent6 || [])
    .map((n) => (n || "").trim())
    .filter((n) => n && n.toLowerCase() !== "unknown" && n.toLowerCase() !== "waiting...");
  const isShow6Constrained = validKnown6.length > 0;
  const revealedLowerSet = new Set(
    [activeOppName, ...scannedOpponents]
      .map((s) => (s || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const unrevealedKnown6 = isShow6Constrained
    ? validKnown6.filter((p) => !revealedLowerSet.has(p.toLowerCase()))
    : [];

  // Unseen meta pool for backline risk estimation when < 3 opponents revealed
  const unseenMetaPool = isShow6Constrained
    ? unrevealedKnown6.length > 0
      ? unrevealedKnown6
      : validKnown6
    : getLeagueTopMetaSpeciesNames(league, 6);

  // Score alive candidate slots for Post-Faint replacement, Counter-Swap Minimax & Bench HP Guidance
  const candidateScores: Record<string, number> = {};
  const candidateDetails = [0, 1, 2]
    .filter((idx) => !userFaintedSlots[idx] && (isPostFaintPrompt || idx !== curIdx))
    .map((idx) => {
      const mName = team[idx]?.name || `Slot ${idx + 1}`;
      const candHp = getUserSlotHp(idx);
      const activeBr = getBr(idx, uS, oS);
      const zeroBr = getBr(idx, 0, 0);
      const oneBr = getBr(idx, Math.min(1, uS), Math.min(1, oS));

      let worstResponseBr = 500;
      if (revealedBenchOppEntries.length > 0) {
        worstResponseBr = Math.min(
          ...revealedBenchOppEntries.map((bOpp) => getPairBr(mName, bOpp.name, uS, oS, candHp, bOpp.hpPct))
        );
      } else if (oppAliveCount > 1 && unseenMetaPool.length > 0) {
        const sortedMetaBrs = unseenMetaPool
          .map((uOpp) => getPairBr(mName, uOpp, 1, 1, candHp, 100))
          .sort((a, b) => a - b);
        worstResponseBr = sortedMetaBrs[Math.min(1, sortedMetaBrs.length - 1)] ?? 465;
      }

      const activeFactor = activeBr * 0.65 + zeroBr * 0.35;
      const clockFactor =
        oppSwapRemainingSec >= 12 || oppAliveCount === 1
          ? activeBr * 1.18
          : activeBr * 0.55 + worstResponseBr * 0.45;
      const knownBenchFactor =
        revealedBenchOppEntries.length > 0
          ? revealedBenchOppEntries.reduce(
              (acc, bOpp) => acc + getPairBr(mName, bOpp.name, uS, oS, candHp, bOpp.hpPct),
              0
            ) / revealedBenchOppEntries.length
          : oneBr;
      const unseenMetaFactor =
        unseenMetaPool.length > 0
          ? unseenMetaPool.reduce((acc, uOpp) => acc + getPairBr(mName, uOpp, 1, 1, candHp, 100), 0) /
            unseenMetaPool.length
          : 500;

      // Penalize swapping in a critically low-HP (<25% HP) bench Pokémon unless active opponent is also in KO range (<22% HP)
      const lowHpSwapPenalty = candHp <= 24 && activeOppHp > 22 ? -95 : candHp <= 38 && activeOppHp > 35 ? -35 : 0;

      const compositeScore = Math.round(
        activeFactor * 0.45 + clockFactor * 0.25 + knownBenchFactor * 0.20 + unseenMetaFactor * 0.10 + lowHpSwapPenalty
      );
      candidateScores[mName] = compositeScore;

      return {
        idx,
        name: mName,
        hpPct: candHp,
        activeBr,
        zeroBr,
        oneBr,
        worstResponseBr,
        compositeScore
      };
    });

  // Best available alive bench options (factoring in persistent bench HP%)
  const benchIndices = [0, 1, 2].filter((idx) => idx !== curIdx && !userFaintedSlots[idx]);
  const bestBenchIdx =
    candidateDetails.length > 0
      ? [...candidateDetails].sort((a, b) => b.compositeScore - a.compositeScore)[0].idx
      : benchIndices[0] ?? curIdx;
  const bestBenchBr = getBr(bestBenchIdx, uS, oS);
  const bestBenchHp = getUserSlotHp(bestBenchIdx);
  const bestBenchName = team[bestBenchIdx]?.name || "Swap";

  const canPlayerSwap = playerSwapRemainingSec <= 0 && benchIndices.length > 0;
  const oppSwitchLockActive = !lastOppSwitchWasFaint && oppSwapRemainingSec >= 12;
  const oppCanCounterSwap = lastOppSwitchWasFaint || oppSwapRemainingSec <= 8;

  // =========================================================================
  // CASE -1: IMMEDIATE "ATTACK INCOMING! USE A PROTECT SHIELD?" CALLOUT
  // Primary shield decision is based on TOP 2 charged attacks only, with explicit
  // warning if Attack 3 or Attack 4 could KO at current confirmed HP.
  // =========================================================================
  const isM3Ko = Boolean(thirdOppMoveName) && thirdOppMoveDmgPct >= activeUserHp - 6;
  const isM4Ko = Boolean(fourthOppMoveName) && fourthOppMoveDmgPct >= activeUserHp - 6;
  const m3m4KoWarnBadge =
    isM3Ko && isM4Ko
      ? thirdOppMoveDmgPct >= fourthOppMoveDmgPct
        ? ` ⚠️M3/M4 ${thirdOppMoveName} KO`
        : ` ⚠️M3/M4 ${fourthOppMoveName} KO`
      : isM3Ko
      ? ` ⚠️M3 ${thirdOppMoveName} KO`
      : isM4Ko
      ? ` ⚠️M4 ${fourthOppMoveName} KO`
      : "";
  const m3m4KoWarnGoal =
    isM3Ko && isM4Ko
      ? ` • ⚠️M3/M4 ${thirdOppMoveName}(${thirdOppMoveDmgPct}%)/${fourthOppMoveName}(${fourthOppMoveDmgPct}%) can KO!`
      : isM3Ko
      ? ` • ⚠️M3 ${thirdOppMoveName}(${thirdOppMoveDmgPct}%) can KO!`
      : isM4Ko
      ? ` • ⚠️M4 ${fourthOppMoveName}(${fourthOppMoveDmgPct}%) can KO!`
      : "";

  if (isAttackIncomingPrompt && uS > 0) {
    const isLethalMax = maxOppMoveDmgPct >= activeUserHp - 6;
    const isLethalMin = minOppMoveDmgPct >= activeUserHp - 4;
    const isBigBaitSpread = maxOppMoveDmgPct - minOppMoveDmgPct >= 28 && !isLethalMin;
    const healthiestBenchHp =
      benchIndices.length > 0 ? Math.max(...benchIndices.map((idx) => getUserSlotHp(idx))) : 0;

    if (isLethalMax && (userAliveCount === 1 || curBrNow >= 485 || healthiestBenchHp <= 35 || oppBeatsBackline)) {
      const baitNote = isBigBaitSpread ? ` (Watch ${minOppMoveName} ${minOppMoveDmgPct}% Bait)` : "";
      return makeRec(
        true,
        "SHIELD CALL",
        `SHIELD (1S) — BLOCK ${maxOppMoveName.toUpperCase()}`,
        `Use 1S (${uS - 1}S Left)`,
        `${maxOppMoveName} (${maxOppMoveDmgPct}%) KOs ${curMember.name} (${activeUserHp}% HP)${baitNote}`,
        "rose",
        null,
        null,
        candidateScores
      );
    }

    if (!isLethalMax && activeUserHp - maxOppMoveDmgPct >= 16) {
      return makeRec(
        true,
        "SHIELD CALL",
        `NO SHIELD (TANK IT • ${activeUserHp}% HP)${m3m4KoWarnBadge}`,
        `Hold ${uS}S for Backline`,
        `Survives Top 2 (${maxOppMoveName} ${maxOppMoveDmgPct}% -> ~${Math.max(1, activeUserHp - maxOppMoveDmgPct)}% HP)${m3m4KoWarnGoal}`,
        isM3Ko || isM4Ko ? "amber" : "sky",
        null,
        null,
        candidateScores
      );
    }

    if (activeUserHp <= 24 && healthiestBenchHp >= 65 && bestBenchBr >= 515) {
      return makeRec(
        true,
        "SHIELD CALL",
        `NO SHIELD (LET ${curMember.name.toUpperCase()} FAINT)`,
        `Save ${uS}S for ${bestBenchName} (${bestBenchHp}% HP)`,
        `Preserve Shields -> Farm w/ ${bestBenchName}`,
        "amber",
        bestBenchIdx,
        bestBenchName,
        candidateScores
      );
    }

    return makeRec(
      true,
      "SHIELD CALL",
      isLethalMax ? `SHIELD (1S) TO SURVIVE` : `TANK OR 1S (CALL BAIT)${m3m4KoWarnBadge}`,
      isLethalMax ? `Commit 1S` : `Hold ${uS}S if Bait (${minOppMoveDmgPct}%)`,
      `${maxOppMoveName}: ${maxOppMoveDmgPct}% vs ${curMember.name} ${activeUserHp}% HP${m3m4KoWarnGoal}`,
      isLethalMax || isM3Ko || isM4Ko ? "amber" : "sky",
      null,
      null,
      candidateScores
    );
  }

  // =========================================================================
  // CASE 0: POST-FAINT "SWITCH IN A NEW POKÉMON?" MODAL RECOMMENDATION
  // =========================================================================
  if (isPostFaintPrompt && candidateDetails.length > 0) {
    const sortedPostFaint = [...candidateDetails].sort((a, b) => b.compositeScore - a.compositeScore);
    const bestPick = sortedPostFaint[0];
    const altPick = sortedPostFaint[1] || null;
    const holdSuffix = altPick ? ` (Hold ${altPick.name} ${altPick.hpPct}% HP)` : "";
    const actionText = `SEND IN ➔ ${bestPick.name} (${bestPick.hpPct}% HP)${holdSuffix}`;
    const shieldPlan = uS > 0 ? `Keep ${uS}S Ready` : "0S Farm/Close";
    let goalText = `Punish ${activeOppName} (${activeOppHp}% HP • ${bestPick.activeBr} BR)`;
    let tone: "emerald" | "amber" | "sky" | "rose" = "emerald";

    if (activeOppHp <= 25) {
      goalText = `Fast-Move Farm Down ${activeOppName} (${activeOppHp}% HP) & Bank Energy`;
      tone = "emerald";
    } else if (oppSwapRemainingSec >= 12) {
      goalText = `Punish ${oppSwapRemainingSec}s Opp Swap Lock (${bestPick.activeBr} BR)`;
      tone = "emerald";
    } else if (oppAliveCount === 1) {
      goalText = `Close Out Last Opponent (${activeOppHp}% HP • ${bestPick.activeBr} BR)`;
      tone = "emerald";
    } else if (revealedBenchOppEntries.length > 0 && altPick) {
      const bOpp = revealedBenchOppEntries[0];
      goalText = `Save ${altPick.name} (${altPick.hpPct}%) for ${bOpp.name} (${bOpp.hpPct}% HP)`;
      tone = "sky";
    } else {
      const unseenLabel = isShow6Constrained && unrevealedKnown6.length > 0
        ? `Opp's Unrevealed 6 (${unrevealedKnown6.slice(0, 2).join("/")})`
        : "Unseen Backline";
      goalText = `Best vs ${activeOppName} (${activeOppHp}% HP) + ${unseenLabel}`;
      tone = bestPick.activeBr >= 510 ? "emerald" : "sky";
    }

    return makeRec(true, "POST-FAINT PICK", actionText, shieldPlan, goalText, tone, bestPick.idx, bestPick.name, candidateScores);
  }

  // =========================================================================
  // CASE 0.5: FAST-MOVE FARM-DOWN RANGE (OPPONENT AT <= 22% HP)
  // =========================================================================
  if (activeOppHp <= 22 && activeUserHp >= 28 && curBrNow >= 450) {
    return makeRec(
      true,
      `FARM DOWN (${activeOppHp}% OPP)`,
      `FAST-MOVE FARM DOWN (${curMember.name})`,
      "Hold Charged Energy",
      `KO ${activeOppName} (${activeOppHp}% HP) w/ Fast Moves & Bank Energy`,
      "emerald",
      null,
      null,
      candidateScores
    );
  }

  // =========================================================================
  // CASE 1: ENDGAME AWARENESS (1v1, 2v1, 1v2) — FULL SHIELD & FAINTED PICTURE
  // =========================================================================
  if (userAliveCount === 1 && oppAliveCount === 1) {
    if (uS > 0 && oS === 0) {
      return makeRec(
        true,
        "1v1 CLOSER",
        `CLOSE 1v1 (BURN ${uS}S)`,
        "Shield First Charged",
        `Guarantee 1v1 Win (${curBrNow} BR)`,
        curBrNow >= 500 ? "emerald" : "amber",
        null,
        null,
        candidateScores
      );
    }
    if (uS > 0 && oS > 0) {
      const needBait = curBr00 < 480 && curBr11 >= 500;
      return makeRec(
        true,
        "1v1 CLOSER",
        needBait ? `CLOSE 1v1 (BAIT ➔ NUKE)` : `CLOSE 1v1 (COMMIT ${uS}S)`,
        `Commit ${uS}S on Nuke`,
        needBait ? `Strip Last Opp Shield to Close` : `Out-Pace 1v1 (${curBrNow} BR)`,
        curBrNow >= 500 ? "emerald" : "amber",
        null,
        null,
        candidateScores
      );
    }
    return makeRec(
      true,
      "1v1 CLOSER",
      `CLOSE 1v1 (0S RACE)`,
      "0S Remaining",
      curBr00 >= 500 ? `Throw on CMP / Win 0S (${curBr00} BR)` : `Catch or Sneak Fast Move to Steal`,
      curBr00 >= 500 ? "emerald" : "rose",
      null,
      null,
      candidateScores
    );
  }

  if (userAliveCount >= 2 && oppAliveCount === 1) {
    if (canPlayerSwap && bestBenchBr >= curBrNow + 75 && curBrNow < 475) {
      return makeRec(
        true,
        `${userAliveCount}v1 ENDGAME`,
        `SWAP ➔ ${bestBenchName} TO CLOSE`,
        uS > 0 ? `Commit ${uS}S` : `0S Close`,
        `Last Opponent Mon (No Opp Bench Left)`,
        "emerald",
        bestBenchIdx,
        bestBenchName,
        candidateScores
      );
    }
    return makeRec(
      true,
      `${userAliveCount}v1 ENDGAME`,
      curBrNow >= 515 ? `2v1 PRESS ➔ FINISH` : `2v1 CHIP FOR ${bestBenchName}`,
      uS > 0 ? (curBrNow >= 515 ? `Burn ${uS}S to Finish` : `Save ${uS}S for ${bestBenchName}`) : `0S Chip`,
      `Opp Last Mon (${userAliveCount}v1 Advantage)`,
      "emerald",
      null,
      null,
      candidateScores
    );
  }

  if (userAliveCount === 1 && oppAliveCount >= 2) {
    const backOppLabel =
      revealedBenchOpps[0] ||
      (isShow6Constrained && unrevealedKnown6.length > 0
        ? `Unseen ${unrevealedKnown6.slice(0, 2).join("/")}`
        : "Unseen Back");
    return makeRec(
      true,
      `1v${oppAliveCount} CLUTCH`,
      uS > 0 ? `1v2 WIN CON: FARM FOR ${backOppLabel}` : `1v2 WIN CON: OVERFARM & NUKE`,
      uS > 0 ? `Hold 1S for ${backOppLabel}` : `0S Left`,
      `Bank Energy on ${curMember.name} before ${backOppLabel} Enters`,
      curBrNow >= 500 ? "amber" : "rose",
      null,
      null,
      candidateScores
    );
  }

  // Helper to choose best farm-down partner after a soft loss
  const farmPartnerIdx =
    curIdx === 1
      ? getBr(0, Math.min(1, uS), 0) >= getBr(2, Math.min(1, uS), 0) && !userFaintedSlots[0]
        ? 0
        : !userFaintedSlots[2]
        ? 2
        : 0
      : !userFaintedSlots[0]
      ? 0
      : 2;
  const farmPartnerName = team[farmPartnerIdx]?.name || team[0].name;

  // =========================================================================
  // CASE 2: LEAD REVEAL PHASE (Slot 1 Lead vs Opponent Lead)
  // =========================================================================
  const tacticalCfg = getActiveCoachModel().tacticalCoach;
  const lethalMargin = tacticalCfg.shieldLethalMarginPct;
  if (isLeadPhase) {
    if (archetype === "ABB") {
      if (oppBeatsBackline && curBrNow >= 460) {
        return makeRec(
          true,
          "ABB LEAD",
          `STAY IN (${curMember.name})`,
          uS >= 2 ? "Commit 1S–2S" : `${uS}S`,
          `Eliminate Backline Threat for ${team[2].name}`,
          "emerald",
          null,
          null,
          candidateScores
        );
      }
      if (curBrNow >= tacticalCfg.abbLeadStayMinBr) {
        return makeRec(
          true,
          "ABB LEAD",
          `STAY IN (${curMember.name})`,
          "Match 1S",
          "Win Lead & Preserve Alignment",
          "emerald",
          null,
          null,
          candidateScores
        );
      }
      if (curBrNow >= tacticalCfg.abbBaitMinBr) {
        return makeRec(
          true,
          "ABB LEAD",
          canPlayerSwap ? `CHIP & SWAP → ${team[1].name}` : `STAY & CHIP (Swap ${playerSwapRemainingSec}s)`,
          "0S on Lead",
          `Soften Lead & Bait Backline Counter`,
          "amber",
          canPlayerSwap ? 1 : null,
          canPlayerSwap ? team[1].name : null,
          candidateScores
        );
      }
      return makeRec(
        true,
        "ABB LEAD",
        canPlayerSwap ? `SWAP → ${team[1].name} (B1)` : `LOCKED (${playerSwapRemainingSec}s) • 0S`,
        "0S (Save Lead)",
        `Bait Counter -> Farm w/ ${team[0].name}`,
        "rose",
        canPlayerSwap ? 1 : null,
        canPlayerSwap ? team[1].name : null,
        candidateScores
      );
    }

    // DUO-CORE or ABC Lead Reveal
    const tag = archetype === "DUO" ? "DUO LEAD" : "ABC LEAD";
    const isMaxMoveLethal = maxOppMoveDmgPct >= activeUserHp - lethalMargin;
    const isSafeToTank = maxOppMoveDmgPct <= activeUserHp - 18;
    if (curBrNow >= tacticalCfg.abcLeadStayMinBr) {
      const shieldAdvice =
        uS > 0 && isMaxMoveLethal
          ? `1S (KO @${activeUserHp}%)`
          : curBr00 >= 535 && isSafeToTank
          ? `0S–1S (Tank OK)${m3m4KoWarnBadge}`
          : `Match 1S${m3m4KoWarnBadge}`;
      return makeRec(
        true,
        tag,
        `STAY IN (${curMember.name})`,
        shieldAdvice,
        `Win Lead (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`,
        "emerald",
        null,
        null,
        candidateScores
      );
    }
    if (curBrNow >= tacticalCfg.abcSoftLoseMinBr) {
      if (curBrDownShield >= 455) {
        return makeRec(
          true,
          tag,
          `STAY IN (Soft Lose)`,
          uS > 0 && isMaxMoveLethal && activeOppHp <= 45
            ? `1S (KO @${activeUserHp}%)`
            : `0S (Force Opp 1S)${m3m4KoWarnBadge}`,
          `Win +1 Shield -> Farm w/ ${team[1].name} (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`,
          "sky",
          null,
          null,
          candidateScores
        );
      }
      const flip1S = getBr(1, Math.min(1, uS), Math.min(1, oS)) >= 520;
      return makeRec(
        true,
        tag,
        canPlayerSwap ? `CHIP & SWAP → ${team[1].name}` : `STAY & CHIP (Swap ${playerSwapRemainingSec}s)`,
        flip1S ? "1S on Swap" : "0S Absorb",
        flip1S ? "Flip Switch Adv" : `Win Shield Adv -> Farm w/ ${team[0].name}`,
        "amber",
        canPlayerSwap ? 1 : null,
        canPlayerSwap ? team[1].name : null,
        candidateScores
      );
    }

    // Hard Negative Lead (< 475): Pivot immediately to Slot 2 Safe Switch
    const swapIdx = !userFaintedSlots[1] ? 1 : bestBenchIdx;
    const swapMon = team[swapIdx]?.name || bestBenchName;
    const swapBr1S = getBr(swapIdx, Math.min(1, uS), Math.min(1, oS));
    const canFlipSwitch = swapBr1S >= 520;
    const farmMon = getBr(0, 1, 0) >= getBr(2, 1, 0) ? team[0].name : team[2].name;
    return makeRec(
      true,
      tag,
      canPlayerSwap ? `SWAP → ${swapMon}` : `LOCKED (${playerSwapRemainingSec}s) • 0S`,
      canFlipSwitch ? "1S to Flip" : "0S Soft Lose",
      canFlipSwitch ? "Flip Switch Adv" : `Burn Shields -> Farm w/ ${farmMon}`,
      "rose",
      canPlayerSwap ? swapIdx : null,
      canPlayerSwap ? swapMon : null,
      candidateScores
    );
  }

  // =========================================================================
  // CASE 3: COUNTER-SWAP MINIMAX (FAINT REPLACEMENT VS. MANUAL SWAP CLOCK)
  // =========================================================================
  if (curBrNow < tacticalCfg.abcSoftLoseMinBr && bestBenchBr >= curBrNow + tacticalCfg.counterSwapGainThreshold && benchIndices.length > 0) {
    if (!canPlayerSwap && playerSwapRemainingSec > 0) {
      return makeRec(
        true,
        `LOCKED ${playerSwapRemainingSec}s`,
        `STAY & CHIP (Swap ${playerSwapRemainingSec}s)`,
        "0S Absorb",
        `Wait Out ${playerSwapRemainingSec}s Clock or Faint -> Bring ${bestBenchName}`,
        "rose",
        null,
        null,
        candidateScores
      );
    }

    if (oppCanCounterSwap && oppAliveCount > 1) {
      const bestCand = candidateDetails.find((c) => c.idx === bestBenchIdx) || candidateDetails[0];
      const worstRespBr = bestCand ? bestCand.worstResponseBr : 440;
      const branchAScore = Math.round(bestBenchBr * 0.35 + worstRespBr * 0.65 - 45);
      const branchBScore = Math.round(curBr00 * 0.45 + bestBenchBr * 0.55);

      if (branchBScore >= branchAScore && curBrNow >= 360) {
        return makeRec(
          true,
          lastOppSwitchWasFaint ? "FAINT ENTRY" : "OPP SWAP READY",
          `STAY & CHIP (HOLD SWAP)`,
          "0S (Deny Counter-Swap)",
          `Opp Swap Ready (${oppSwapRemainingSec}s) -> Faint & Free-Send ${bestBenchName}`,
          "amber",
          null,
          null,
          candidateScores
        );
      }
    }

    const swapShield = getBr(bestBenchIdx, 0, oS) >= 525 ? "0S–1S" : "1S";
    const phaseLabel = oppSwitchLockActive
      ? `PUNISH ${oppSwapRemainingSec}s LOCK`
      : isOppSwapped
      ? "OPP SWAP"
      : "SWAP REC";
    const actionVerb = oppSwitchLockActive ? "PUNISH LOCK →" : "COUNTER-SWAP →";
    const goal = oppSwitchLockActive
      ? `Opp Locked ${oppSwapRemainingSec}s -> Farm w/ ${bestBenchName}`
      : bestBenchIdx === 0 && archetype === "ABB"
      ? `Eliminate Threat & Farm Energy`
      : bestBenchBr >= 560
      ? `Wall & Farm Down w/ ${bestBenchName}`
      : `Win Alignment w/ ${bestBenchName}`;
    return makeRec(
      true,
      phaseLabel,
      `${actionVerb} ${bestBenchName}`,
      swapShield,
      goal,
      oppSwitchLockActive ? "emerald" : "amber",
      bestBenchIdx,
      bestBenchName,
      candidateScores
    );
  }

  // User is currently in with Slot 2 (Safe Swap / Bait Swap)
  if (curIdx === 1) {
    if (archetype === "ABB") {
      const canFlip = curBr11 >= 530;
      return makeRec(
        true,
        "B1 BAIT SWAP",
        `STAY IN (${curMember.name})`,
        canFlip ? "1S Pressure" : "0S Soft Lose",
        canFlip
          ? `Flip Switch or Force Shields for ${team[2].name} (You ${activeUserHp}% vs Opp ${activeOppHp}%)`
          : `Soft Lose -> Farm Down w/ ${team[0].name} (You ${activeUserHp}% vs Opp ${activeOppHp}%)`,
        canFlip ? "emerald" : "sky",
        null,
        null,
        candidateScores
      );
    }

    if (curBrNow >= 520) {
      return makeRec(
        true,
        "SAFE SWAP",
        `STAY IN (${curMember.name})`,
        uS > 0 && maxOppMoveDmgPct >= activeUserHp - lethalMargin
          ? `1S (KO @${activeUserHp}%)`
          : curBr00 >= 515 && maxOppMoveDmgPct <= activeUserHp - 18
          ? `0S–1S (Tank OK)${m3m4KoWarnBadge}`
          : `1S${m3m4KoWarnBadge}`,
        oppSwitchLockActive
          ? `Exploit ${oppSwapRemainingSec}s Lock (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`
          : `Win Switch Adv (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`,
        "emerald",
        null,
        null,
        candidateScores
      );
    }
    return makeRec(
      true,
      "SAFE SWAP",
      `STAY IN (${curMember.name})`,
      "0S (Don't Burn 2S)",
      `Win Shield Adv / Soft Lose -> Farm w/ ${farmPartnerName} (You ${activeUserHp}% vs Opp ${activeOppHp}%)`,
      "sky",
      null,
      null,
      candidateScores
    );
  }

  // User is in with Slot 1 or Slot 3 in mid/late game
  const roleTag =
    curIdx === 2
      ? archetype === "ABB"
        ? "B2 SWEEPER"
        : archetype === "DUO"
        ? "CORE 2"
        : "CLOSER"
      : archetype === "DUO"
      ? "CORE 1"
      : "ACTIVE";
  const shieldPlan =
    uS > 0 && maxOppMoveDmgPct >= activeUserHp - lethalMargin && curBr11 >= 475
      ? `1S (KO @${activeUserHp}%)`
      : curBr00 >= 525 && maxOppMoveDmgPct <= activeUserHp - 15
      ? `0S (Tank)${m3m4KoWarnBadge}`
      : curBr11 >= 515 && uS >= 1
      ? `1S to Secure${m3m4KoWarnBadge}`
      : curBr22 >= 515 && uS >= 2
      ? `Commit 2S`
      : `0S Soft Lose${m3m4KoWarnBadge}`;
  const goalText =
    curBrNow >= 520
      ? curIdx === 2 || oppAliveCount <= 2
        ? `Close Out & Sweep Backline (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`
        : `Farm Energy & Hold Tempo (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`
      : `Chip Damage -> Set Up ${bestBenchName} (You ${activeUserHp}% vs Opp ${activeOppHp}%)${m3m4KoWarnGoal}`;

  return makeRec(
    true,
    roleTag,
    `STAY IN (${curMember.name})`,
    shieldPlan,
    goalText,
    curBrNow >= 520 ? "emerald" : "sky",
    null,
    null,
    candidateScores
  );
}

export interface PreBattleLeadAdviceRow {
  species: string;
  shareLabel: string;
  recordLabel: string;
  verdict: "WIN" | "NEU" | "BAD";
  isTroubleLead: boolean;
  fastCadenceLabel: string;
  moveCountLabel: string;
  actionLabel: string;
  shieldLabel: string;
}

export interface PreBattleLeadAdviceCard {
  activeLeadName: string;
  activeLeadFastTurns: number;
  leagueShort: string;
  nextSetCue: string;
  teamReminders?: string[];
  rows: PreBattleLeadAdviceRow[];
}

const KNOWN_SHORT_CHARGED_MOVES: Record<string, string> = {
  earthquake: "EQ",
  superpower: "SP",
  overheat: "OH",
  moonblast: "MB",
  flamethrower: "FT",
  thunderbolt: "TB",
  megahorn: "MH",
  aeroblast: "AB",
  psystrike: "Pst",
  psyshock: "Psh",
  outrage: "Out",
  avalanche: "Ava",
  blizzard: "Blz",
  hurricane: "Hur",
  crunch: "Crn",
  psychic: "Psy",
  surf: "Srf",
  swift: "Swf",
  scald: "Scl",
  sludge: "Slg",
  thunder: "Thd",
  return: "Ret",
  frustration: "Fru",
  bulldoze: "Bdz",
  dig: "Dig",
  fly: "Fly",
  hex: "Hex"
};

function abbrMoveInitialsWeb(moveName: string): string {
  const trimmed = String(moveName || "").trim();
  if (!trimmed) return "Chg";
  const lower = trimmed.toLowerCase();
  if (KNOWN_SHORT_CHARGED_MOVES[lower]) return KNOWN_SHORT_CHARGED_MOVES[lower];
  const words = trimmed.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w.charAt(0).toUpperCase())
      .join("");
  }
  return trimmed.slice(0, 3).charAt(0).toUpperCase() + trimmed.slice(1, 3);
}

function abbrPokeCompactWeb(name: string): string {
  if (!name) return "OPP";
  const sh = /^Shadow\s+/i.test(name) || /\(Shadow\)/i.test(name);
  const clean = name
    .replace(/^Shadow\s+/i, "")
    .replace(/\s*\(Shadow\)/i, "")
    .trim();
  const lower = clean.toLowerCase();
  let mapped = "";
  if (lower.includes("palkia") && lower.includes("origin")) mapped = "PAL-O";
  else if (lower.includes("dialga") && lower.includes("origin")) mapped = "DIA-O";
  else if (lower.includes("giratina") && lower.includes("origin")) mapped = "GIR-O";
  else if (lower.includes("giratina") && lower.includes("altered")) mapped = "GIR-A";
  else if (lower.includes("zacian") && lower.includes("crowned")) mapped = "ZAC-C";
  else if (lower.includes("zamazenta") && lower.includes("crowned")) mapped = "ZAM-C";
  else if (lower.includes("necrozma") && lower.includes("dusk")) mapped = "NDM";
  else if (lower.includes("necrozma") && lower.includes("dawn")) mapped = "NDW";
  else if (lower.includes("moltres") && lower.includes("galar")) mapped = "GMOLT";
  else if (lower.includes("corsola") && lower.includes("galar")) mapped = "GCORS";
  else if (lower.includes("weezing") && lower.includes("galar")) mapped = "GWEEZ";
  else if (lower.includes("stunfisk") && lower.includes("galar")) mapped = "GFISK";
  else if (lower.includes("ninetales") && lower.includes("alola")) mapped = "A9T";
  else if (lower.includes("marowak") && lower.includes("alola")) mapped = "AWAK";
  else if (lower.includes("feraligatr")) mapped = "FERAL";
  else if (lower.includes("clodsire")) mapped = "CLOD";
  else if (lower.includes("annihilape")) mapped = "APE";
  else if (lower.includes("azumarill")) mapped = "AZU";
  else if (lower.includes("mandibuzz")) mapped = "MANDI";
  else if (lower.includes("rhyperior")) mapped = "RHYP";
  else if (lower.includes("florges")) mapped = "FLRG";
  else if (lower.includes("primarina")) mapped = "PRIM";
  else if (lower.includes("ho-oh") || lower === "ho oh") mapped = "HO-OH";
  else {
    const base = clean
      .replace(/^(Kanto|Alolan|Galarian|Hisuian|Paldean|Mega|Primal)\s+/i, "")
      .split(/[\s(]+/)[0]
      .toUpperCase();
    mapped = (base || "MON").slice(0, 5);
  }
  return sh ? `S${mapped.replace(/-/g, "").slice(0, 4)}` : mapped.slice(0, 5);
}

export function computePreBattleLeadAdviceCard(params: {
  preset: TeamPreset;
  activeUserSlotIdx: number;
  seasonBattleLogs?: Array<{
    timestampMs: number;
    league: string;
    opponents: string[];
    userElo?: number | null;
    oppObservedMoves?: OpponentObservedMovesInput[];
  }>;
  matchedPresetLogs?: Array<{
    timestampMs: number;
    result: string;
    opponents: string[];
  }>;
  nextSetCue?: string | null;
  teamReminders?: string[] | null;
  crowdSnapshot?: CrowdEloMetaSnapshotWeb | null;
  userElo?: number | null;
}): PreBattleLeadAdviceCard | null {
  const { preset } = params;
  if (!preset || !Array.isArray(preset.pokemon) || preset.pokemon.length === 0) return null;

  const normLeague = normalizeLeagueName(preset.league);
  const leagueShort = getLeagueAbbreviation(normLeague);
  const safeLeadIdx = Math.max(0, Math.min(preset.pokemon.length - 1, Math.round(params.activeUserSlotIdx || 0)));
  const myLead = preset.pokemon[safeLeadIdx];
  if (!myLead) return null;

  const benchIndices = preset.pokemon.map((_, i) => i).filter((i) => i !== safeLeadIdx);
  const pivotIdx = benchIndices.includes(1) ? 1 : (benchIndices[0] ?? safeLeadIdx);
  const closerSlot = preset.pokemon[2] || myLead;
  const arch = (preset.archetype || "ABC").toUpperCase();

  const rawCue = (params.nextSetCue || "").trim();
  const nextSetCue = rawCue
    ? rawCue.replace(/^🎯\s*Next-Set Cue:\s*/i, "🎯 ")
    : `🎯 [${arch}] Keep ≥1S for ${closerSlot.name} · Pause 1 extra fast off alignment.`;

  const userElo = params.userElo !== undefined ? params.userElo : getCurrentUserEloWeb();
  const crowdSnap = params.crowdSnapshot ?? getCachedCrowdEloMetaForLeague(normLeague, userElo);
  const dist = computeBlendedSeasonMeta(
    normLeague,
    params.seasonBattleLogs,
    undefined,
    undefined,
    crowdSnap
  );

  interface FamLeadCand {
    bestSpecies: string;
    bestWeight: number;
    totalWeight: number;
  }
  const famLeadMap = new Map<string, FamLeadCand>();
  for (const [sp, wVal] of dist.leadProbabilities.entries()) {
    if (wVal <= 0.0005) continue;
    const baseKey = extractBaseSpeciesKey(sp).toLowerCase() || sp.trim().toLowerCase();
    const cur = famLeadMap.get(baseKey);
    if (!cur) {
      famLeadMap.set(baseKey, { bestSpecies: sp, bestWeight: wVal, totalWeight: wVal });
    } else {
      cur.totalWeight += wVal;
      if (wVal > cur.bestWeight) {
        cur.bestSpecies = sp;
        cur.bestWeight = wVal;
      }
    }
  }

  const topMetaFamilies = Array.from(famLeadMap.entries())
    .sort((a, b) => b[1].totalWeight - a[1].totalWeight)
    .slice(0, 5);

  const leadRecByBase = new Map<
    string,
    { displayName: string; allW: number; allL: number; recentW: number; recentL: number; winW: number; lossW: number }
  >();
  const sortedPresetLogs = [...(params.matchedPresetLogs || [])]
    .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
  sortedPresetLogs.forEach((entry, idx) => {
    const rawLead = (entry.opponents?.[0] || "").trim();
    const low = rawLead.toLowerCase();
    if (!rawLead || low === "waiting..." || low === "unknown" || low === "opponent") return;
    const baseKey = extractBaseSpeciesKey(rawLead).toLowerCase() || low;
    const rec = leadRecByBase.get(baseKey) || {
      displayName: rawLead,
      allW: 0,
      allL: 0,
      recentW: 0,
      recentL: 0,
      winW: 0,
      lossW: 0
    };
    const resU = String(entry.result || "").toUpperCase();
    if (resU === "WIN") {
      rec.allW++;
      if (idx < 25) {
        rec.recentW++;
        rec.winW += Math.pow(0.88, idx);
      }
    } else if (resU === "LOSS") {
      rec.allL++;
      if (idx < 25) {
        rec.recentL++;
        rec.lossW += Math.pow(0.88, idx);
      }
    }
    leadRecByBase.set(baseKey, rec);
  });

  const topMetaKeys = new Set(topMetaFamilies.map(([k]) => k));
  const troubleEntry = Array.from(leadRecByBase.entries())
    .filter(
      ([baseK, st]) =>
        !topMetaKeys.has(baseK) &&
        st.lossW > st.winW &&
        (st.recentL > st.recentW || (st.recentL === st.recentW && st.recentL >= 2 && st.lossW >= st.winW * 1.15))
    )
    .sort((a, b) => (b[1].lossW - b[1].winW * 0.85) - (a[1].lossW - a[1].winW * 0.85))[0];

  const candidates: Array<{
    baseKey: string;
    species: string;
    share: number;
    isTrouble: boolean;
  }> = topMetaFamilies.map(([bKey, fam]) => ({
    baseKey: bKey,
    species: fam.bestSpecies,
    share: fam.totalWeight,
    isTrouble: false
  }));
  if (troubleEntry) {
    const [tBaseKey, tRec] = troubleEntry;
    candidates.push({
      baseKey: tBaseKey,
      species: tRec.displayName,
      share: famLeadMap.get(tBaseKey)?.totalWeight || 0,
      isTrouble: true
    });
  }

  const myLeadResolved = resolveCombatPokemonForEngine(myLead, normLeague);
  const myLeadTypes = myLeadResolved.stats.types || [];
  const myLeadFastObj = resolveFastMove(myLeadResolved.stats, myLead.fastMove || myLeadResolved.fastMove.name);
  const myLeadFastTurns = Math.max(1, Number(myLeadFastObj.turns || myLeadResolved.fastMove?.turns || 2));

  const rows: PreBattleLeadAdviceRow[] = candidates.map((cand) => {
    const oppSp = cand.species;
    const curBr = evaluateFastRoughShieldBattleRating(myLead, oppSp, 1, 1, normLeague);
    const br0s = evaluateFastRoughShieldBattleRating(myLead, oppSp, 0, 0, normLeague);
    const verdict: "WIN" | "NEU" | "BAD" = curBr >= 525 ? "WIN" : curBr <= 470 ? "BAD" : "NEU";

    const oppResolved = resolveCombatPokemonForEngine(oppSp, normLeague);
    const oppStats = oppResolved.stats;
    const moveset = resolveBlendedSpeciesMoveset(oppSp, normLeague, params.seasonBattleLogs, crowdSnap, userElo);
    const fastObj = resolveFastMove(oppStats, moveset.primaryFastMove || oppResolved.fastMove.name);
    const oppFastTurns = Math.max(1, Number(fastObj.turns || oppResolved.fastMove?.turns || 2));
    const fastEnergy = Math.max(1, fastObj.energyGain || oppFastTurns * 3.5);
    const fullFast = String(fastObj.name || "Fast").trim() || "Fast";
    const shortFast = abbrMove5(fullFast);
    const cadenceMismatch = myLeadFastTurns !== oppFastTurns ? ` (${myLeadFastTurns}v${oppFastTurns}t)` : "";
    const oppFastEffVsLead = getTypeMultiplier(fastObj.type || "normal", myLeadTypes);

    const cNames = [moveset.primaryCharged1, moveset.primaryCharged2].filter(
      (mv, i, arr) => Boolean(mv && mv.trim()) && arr.findIndex((x) => x?.toLowerCase() === mv.toLowerCase()) === i
    );
    const cMoves = (
      cNames.length > 0
        ? cNames.map((nm) => buildChargedMoveFromName(nm, oppStats.types[0], oppStats.chargedMoves))
        : oppResolved.chargedMoves.slice(0, 2)
    ).sort((a, b) => (a.energyCost || 50) - (b.energyCost || 50));

    const fullChargedStr =
      cMoves
        .slice(0, 2)
        .map((cm) => `${Math.max(1, Math.ceil((cm.energyCost || 50) / fastEnergy))}f ${cm.name}`)
        .join(" / ") || "5f Charged";
    const compactChargedStr =
      cMoves
        .slice(0, 2)
        .map((cm) => `${Math.max(1, Math.ceil((cm.energyCost || 50) / fastEnergy))}f ${abbrMove5(cm.name)}`)
        .join(" / ") || "5f Chg";
    const initChargedStr =
      cMoves
        .slice(0, 2)
        .map((cm) => `${Math.max(1, Math.ceil((cm.energyCost || 50) / fastEnergy))}f ${abbrMoveInitialsWeb(cm.name)}`)
        .join(" / ") || "5f Chg";
    const fullFastLabel = `${oppFastTurns}t ${fullFast}${cadenceMismatch}`;
    const shortFastLabel = `${oppFastTurns}t ${shortFast}${cadenceMismatch}`;
    let fastCadenceLabel = shortFastLabel;
    let moveCountLabel = initChargedStr;
    if (`${fullFastLabel} · ${fullChargedStr}`.length <= 58) {
      fastCadenceLabel = fullFastLabel;
      moveCountLabel = fullChargedStr;
    } else if (`${shortFastLabel} · ${fullChargedStr}`.length <= 58) {
      fastCadenceLabel = shortFastLabel;
      moveCountLabel = fullChargedStr;
    } else if (`${shortFastLabel} · ${compactChargedStr}`.length <= 58) {
      fastCadenceLabel = shortFastLabel;
      moveCountLabel = compactChargedStr;
    }

    const cheapestMove = cMoves[0];
    const fCheapest = cheapestMove
      ? Math.max(1, Math.ceil((cheapestMove.energyCost || 50) / fastEnergy))
      : 5;

    let bestCatchIdx: number | null = null;
    let bestCatchScore = 0;
    if (cheapestMove && benchIndices.length > 0) {
      const leadThreatEff = getTypeMultiplier(cheapestMove.type || "normal", myLeadTypes);
      for (const bIdx of benchIndices) {
        const bMember = preset.pokemon[bIdx];
        const bResolved = resolveCombatPokemonForEngine(bMember, normLeague);
        const bCatchEff = getTypeMultiplier(cheapestMove.type || "normal", bResolved.stats.types || []);
        if (bCatchEff <= 0.65 && leadThreatEff >= 1.0) {
          const bBr = evaluateFastRoughShieldBattleRating(bMember, oppSp, 1, 1, normLeague);
          const score = (bCatchEff <= 0.45 ? 100 : 60) + (bBr - 450) * 0.25;
          if (bBr >= 460 && score > bestCatchScore) {
            bestCatchScore = score;
            bestCatchIdx = bIdx;
          }
        }
      }
    }

    const stage2PbEntry = preset.leadPlaybook?.find(
      (entry) =>
        extractBaseSpeciesKey(entry.oppLead).toLowerCase() === cand.baseKey ||
        entry.oppLead.toLowerCase() === oppSp.toLowerCase()
    );
    let actionLabel = "STAY";
    let shieldLabel = "0S";
    if (stage2PbEntry) {
      const pbAction = String(stage2PbEntry.action || "STAY").toUpperCase();
      const targetName = stage2PbEntry.pivotTarget || preset.pokemon[pivotIdx]?.name || "";
      if (pbAction === "PIVOT" && targetName) {
        actionLabel = `PIVOT→${abbrPokeCompactWeb(targetName)}`;
        shieldLabel = "0S";
      } else if (pbAction === "HIT_AND_RUN" && targetName) {
        actionLabel = `HIT&RUN→${abbrPokeCompactWeb(targetName)}`;
        shieldLabel = br0s >= 515 ? "0S" : "1S";
      } else {
        actionLabel = br0s >= 545 ? "STAY·FARM" : "STAY·PLAY";
        shieldLabel = br0s >= 515 ? "0S" : "1S";
      }
    } else if (verdict === "WIN") {
      actionLabel = br0s >= 545 ? "STAY·FARM" : "STAY";
      shieldLabel = br0s >= 515 ? "0S" : "1S";
    } else if (verdict === "NEU") {
      const pivotBr = evaluateFastRoughShieldBattleRating(preset.pokemon[pivotIdx], oppSp, 1, 1, normLeague);
      if (arch === "ABB" && benchIndices.length > 0 && pivotIdx !== safeLeadIdx && pivotBr >= 485) {
        actionLabel = `CHIP→${abbrPokeCompactWeb(preset.pokemon[pivotIdx].name)}`;
        shieldLabel = "0S";
      } else if (bestCatchIdx !== null && curBr < 495 && fCheapest >= 3 && fCheapest <= 8) {
        actionLabel = `CATCH@${fCheapest}F→${abbrPokeCompactWeb(preset.pokemon[bestCatchIdx].name)}`;
        shieldLabel = "0S";
      } else {
        actionLabel = "STAY·PLAY";
        shieldLabel = br0s >= 490 ? "0S" : "1S";
      }
    } else {
      if (bestCatchIdx !== null && oppFastEffVsLead <= 1.05 && fCheapest >= 3 && fCheapest <= 8) {
        actionLabel = `CATCH@${fCheapest}F→${abbrPokeCompactWeb(preset.pokemon[bestCatchIdx].name)}`;
        shieldLabel = "0S";
      } else if (benchIndices.length > 0) {
        let bestBenchIdx = benchIndices[0];
        let bestBenchBr = evaluateFastRoughShieldBattleRating(preset.pokemon[bestBenchIdx], oppSp, 1, 1, normLeague);
        for (const bIdx of benchIndices.slice(1)) {
          const bBr = evaluateFastRoughShieldBattleRating(preset.pokemon[bIdx], oppSp, 1, 1, normLeague);
          if (bBr > bestBenchBr) {
            bestBenchBr = bBr;
            bestBenchIdx = bIdx;
          }
        }
        const pivotBr = evaluateFastRoughShieldBattleRating(preset.pokemon[pivotIdx], oppSp, 1, 1, normLeague);
        const chosenSwapIdx =
          pivotIdx !== safeLeadIdx && (arch === "ABB" || pivotBr >= bestBenchBr - 35)
            ? pivotIdx
            : bestBenchIdx;
        actionLabel = `SWAP→${abbrPokeCompactWeb(preset.pokemon[chosenSwapIdx].name)}`;
        shieldLabel = "0S";
      } else {
        actionLabel = "STAY";
        shieldLabel = "0S";
      }
    }

    const sharePct = Math.round(cand.share * 100);
    const shareLabel = sharePct >= 1 ? `${sharePct}%` : "";
    const personalRec = leadRecByBase.get(cand.baseKey);
    const allTotal = (personalRec?.allW || 0) + (personalRec?.allL || 0);
    const allPct = allTotal > 0 ? Math.round(((personalRec!.allW || 0) / allTotal) * 100) : -1;
    const recordLabel =
      allTotal > 0 ? `${allPct}% · ${personalRec!.recentW}-${personalRec!.recentL}` : "";

    return {
      species: oppSp,
      shareLabel,
      recordLabel,
      verdict,
      isTroubleLead: cand.isTrouble,
      fastCadenceLabel,
      moveCountLabel,
      actionLabel,
      shieldLabel
    };
  });

  const teamReminders: string[] = Array.isArray(params.teamReminders)
    ? params.teamReminders.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 3)
    : [];

  return {
    activeLeadName: myLead.name,
    activeLeadFastTurns: myLeadFastTurns,
    leagueShort,
    nextSetCue,
    teamReminders,
    rows
  };
}

export function buildGoBattleLogSnapshotKeyWeb(normLeague: string, eloBucket: string): string {
  return `${normalizeLeagueName(normLeague)}|${String(eloBucket || "unranked").trim().toLowerCase()}`;
}

export function exportGoBattleLogSnapshotsToJson(
  snapshotsMap: Record<string, GoBattleLogMetaSnapshotWeb> = getStoredGoBattleLogSnapshotsWeb()
): string {
  const active = Object.values(snapshotsMap).filter((s) => s && !s.deleted && s.sampleSizeEstimate > 0);
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAtIso: new Date().toISOString(),
      snapshots: active
    },
    null,
    2
  );
}

export function exportGoBattleLogSnapshotsToCsv(
  snapshotsMap: Record<string, GoBattleLogMetaSnapshotWeb> = getStoredGoBattleLogSnapshotsWeb()
): string {
  const active = Object.values(snapshotsMap)
    .filter((s) => s && !s.deleted && s.sampleSizeEstimate > 0)
    .sort((a, b) => a.league.localeCompare(b.league) || a.minElo - b.minElo);
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [
    "league,elo_bucket,min_elo,max_elo,sample_size,captured_at_iso,species,field_pct,lead_pct,back_pct"
  ];
  for (const snap of active) {
    const iso = snap.capturedAtMs > 0 ? new Date(snap.capturedAtMs).toISOString() : "";
    const entries = Object.entries(snap.fieldShares || {}).sort((a, b) => b[1] - a[1]);
    for (const [sp, fSh] of entries) {
      const lSh = Number(snap.leadShares?.[sp] || 0);
      const bSh = Number(snap.backShares?.[sp] || 0);
      lines.push(
        [
          esc(snap.league),
          esc(snap.eloBucket),
          snap.minElo,
          snap.maxElo,
          snap.sampleSizeEstimate,
          esc(iso),
          esc(sp),
          (Number(fSh) * 100).toFixed(2),
          (lSh * 100).toFixed(2),
          (bSh * 100).toFixed(2)
        ].join(",")
      );
    }
  }
  const hasCores = active.some((s) => (s.corePairs || []).length > 0);
  if (hasCores) {
    lines.push("");
    lines.push("# CORES");
    lines.push("league,elo_bucket,min_elo,max_elo,sample_size,mon_a,mon_b,share_pct");
    for (const snap of active) {
      for (const c of snap.corePairs || []) {
        lines.push(
          [
            esc(snap.league),
            esc(snap.eloBucket),
            snap.minElo,
            snap.maxElo,
            snap.sampleSizeEstimate,
            esc(c.a),
            esc(c.b),
            (Number(c.share) * 100).toFixed(2)
          ].join(",")
        );
      }
    }
  }
  return lines.join("\n");
}

function splitCsvLineSimpleWeb(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseGoBattleLogImportContent(rawText: string): {
  snapshots: Record<string, GoBattleLogMetaSnapshotWeb>;
  importedCount: number;
  error?: string;
} {
  const txt = (rawText || "").trim();
  if (!txt) return { snapshots: {}, importedCount: 0, error: "Empty file or input." };

  const normalizeShareRecord = (rec: Record<string, unknown> | undefined): Record<string, number> => {
    const out: Record<string, number> = {};
    if (!rec || typeof rec !== "object") return out;
    for (const [k, v] of Object.entries(rec)) {
      const c = canonicalizeMetaPokemonName(k) || k.trim();
      const num = Number(v);
      if (c && Number.isFinite(num) && num > 0) {
        out[c] = (out[c] || 0) + (num > 1 ? num / 100 : num);
      }
    }
    return out;
  };

  if (txt.startsWith("{") || txt.startsWith("[")) {
    try {
      const parsed = JSON.parse(txt);
      const list: GoBattleLogMetaSnapshotWeb[] = [];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && "fieldShares" in item) list.push(item as GoBattleLogMetaSnapshotWeb);
        }
      } else if (parsed && typeof parsed === "object") {
        if (Array.isArray(parsed.snapshots)) {
          for (const item of parsed.snapshots) {
            if (item && typeof item === "object") list.push(item as GoBattleLogMetaSnapshotWeb);
          }
        } else if (parsed.snapshots && typeof parsed.snapshots === "object") {
          for (const item of Object.values(parsed.snapshots)) {
            if (item && typeof item === "object") list.push(item as GoBattleLogMetaSnapshotWeb);
          }
        } else if ("fieldShares" in parsed && "league" in parsed) {
          list.push(parsed as GoBattleLogMetaSnapshotWeb);
        }
      }
      if (list.length === 0) {
        return { snapshots: {}, importedCount: 0, error: "No valid GO Battle Log snapshot objects found in JSON." };
      }
      const out: Record<string, GoBattleLogMetaSnapshotWeb> = {};
      for (const s of list) {
        const normLg = normalizeLeagueName(s.league || "GREAT LEAGUE");
        const eloB = String(s.eloBucket || (s.maxElo > 0 ? `${s.minElo}-${s.maxElo}` : "unranked")).toLowerCase();
        const key = buildGoBattleLogSnapshotKeyWeb(normLg, eloB);
        out[key] = {
          league: normLg,
          cupKey: String(s.cupKey || normLg.toLowerCase()),
          eloBucket: eloB,
          minElo: Number(s.minElo) || 0,
          maxElo: Number(s.maxElo) || 0,
          capturedAtMs: Number(s.capturedAtMs) || Date.now(),
          newestBattleMs: Number(s.newestBattleMs) || 0,
          sampleSizeEstimate: Math.max(1, Math.round(Number(s.sampleSizeEstimate) || 0)),
          leadShares: normalizeShareRecord(s.leadShares),
          backShares: normalizeShareRecord(s.backShares),
          fieldShares: normalizeShareRecord(s.fieldShares),
          corePairs: Array.isArray(s.corePairs)
            ? s.corePairs
                .map((c) => ({
                  a: canonicalizeMetaPokemonName(c.a) || c.a,
                  b: canonicalizeMetaPokemonName(c.b) || c.b,
                  share: Number(c.share) || 0
                }))
                .filter((c) => c.a && c.b && c.share > 0)
            : [],
          leadBackPairs: Array.isArray(s.leadBackPairs)
            ? s.leadBackPairs
                .map((p) => ({
                  lead: canonicalizeMetaPokemonName(p.lead) || p.lead,
                  back: canonicalizeMetaPokemonName(p.back) || p.back,
                  share: Number(p.share) || 0
                }))
                .filter((p) => p.lead && p.back && p.share > 0)
            : [],
          sourceMethod: String(s.sourceMethod || "json_import"),
          deleted: false
        };
      }
      return { snapshots: out, importedCount: Object.keys(out).length };
    } catch (err) {
      return { snapshots: {}, importedCount: 0, error: `Invalid JSON: ${(err as Error)?.message || err}` };
    }
  }

  // Parse exported CSV format
  const lines = txt.split(/\r?\n/).map((l) => l.trim());
  const out: Record<string, GoBattleLogMetaSnapshotWeb> = {};
  let section: "species" | "cores" = "species";
  let headerIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln) continue;
    if (ln.startsWith("# CORES")) {
      section = "cores";
      headerIdx = -1;
      continue;
    }
    if (ln.startsWith("#")) continue;
    const cols = splitCsvLineSimpleWeb(ln);
    if (headerIdx === -1 && /league/i.test(cols[0] || "")) {
      headerIdx = i;
      continue;
    }
    if (cols.length < 7) continue;
    const normLg = normalizeLeagueName(cols[0] || "GREAT LEAGUE");
    const eloB = (cols[1] || "unranked").trim().toLowerCase();
    const minElo = Number.parseInt(cols[2] || "0", 10) || 0;
    const maxElo = Number.parseInt(cols[3] || "0", 10) || 0;
    const sampleSize = Math.max(1, Number.parseInt(cols[4] || "0", 10) || 0);
    const key = buildGoBattleLogSnapshotKeyWeb(normLg, eloB);
    if (!out[key]) {
      out[key] = {
        league: normLg,
        cupKey: normLg.toLowerCase(),
        eloBucket: eloB,
        minElo,
        maxElo,
        capturedAtMs: Date.now(),
        sampleSizeEstimate: sampleSize,
        leadShares: {},
        backShares: {},
        fieldShares: {},
        corePairs: [],
        leadBackPairs: [],
        sourceMethod: "csv_import",
        deleted: false
      };
    }
    if (section === "species" && cols.length >= 10) {
      const parsedMs = Date.parse(cols[5] || "");
      if (Number.isFinite(parsedMs) && parsedMs > 0) out[key].capturedAtMs = parsedMs;
      const sp = canonicalizeMetaPokemonName(cols[6] || "") || (cols[6] || "").trim();
      const fPct = Number(cols[7]) || 0;
      const lPct = Number(cols[8]) || 0;
      const bPct = Number(cols[9]) || 0;
      if (sp && fPct > 0) {
        out[key].fieldShares[sp] = fPct / 100;
        if (lPct > 0) out[key].leadShares[sp] = lPct / 100;
        if (bPct > 0) out[key].backShares[sp] = bPct / 100;
      }
    } else if (section === "cores" && cols.length >= 8) {
      const a = canonicalizeMetaPokemonName(cols[5] || "") || (cols[5] || "").trim();
      const b = canonicalizeMetaPokemonName(cols[6] || "") || (cols[6] || "").trim();
      const shPct = Number(cols[7]) || 0;
      if (a && b && shPct > 0) {
        out[key].corePairs = out[key].corePairs || [];
        out[key].corePairs!.push({ a, b, share: shPct / 100 });
      }
    }
  }
  const cnt = Object.keys(out).length;
  return cnt > 0
    ? { snapshots: out, importedCount: cnt }
    : { snapshots: {}, importedCount: 0, error: "Could not parse any valid rows from CSV." };
}

