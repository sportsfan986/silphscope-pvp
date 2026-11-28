/**
 * SilphScope PvP — Multi-User Cloudflare Telemetry & 1-Battle DVR Worker
 *
 * Supports dual storage backends transparently:
 * - Cloudflare R2 (`env.TELEMETRY_BUCKET`) if bound
 * - Cloudflare Workers KV (`env.TELEMETRY_KV`, supports up to 25 MB per object) out of the box
 *
 * Responsibilities:
 * 1. Ingests Always-On Lower-Resolution Battle Telemetry (`POST /v1/telemetry`) -> Storage + optional Telegram alert
 * 2. Ingests User Settings Change Audits (`POST /v1/settings-changes`) -> Storage
 * 3. Ingests 1-Battle DVR Video + Deep Trace Bundles (`POST /v1/dvr`) -> Storage + async Telegram Channel video post (only for manually flagged battles)
 * 4. Serves Admin Ingestion Endpoints (`GET/DELETE /v1/admin/*`) for `scripts/ingest-telemetry.mjs`
 */

import { OVERLAY_HTML, COMPACT_PVP_DB } from './overlay-asset.mjs';

function cleanDvrLeagueName(raw) {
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

const DEFAULT_COACH_MODEL = {
  modelSchemaVersion: 1,
  modelId: 'coach_v1_20261125_202b',
  trainedAt: '2026-11-25T06:22:22.917Z',
  battlesUsed: 202,
  backlineBattlesUsed: 574,
  samplesUsed: 3693,
  winProbWeights: {
    bias: 0,
    activeBr: 0.1,
    activeHp: 0.5167,
    activeEnergyReady: 0.3957,
    shieldLead: 0.1848,
    shieldMid: 0.3351,
    shieldEnd: 0.6284,
    aliveDiff: 0.837,
    totalHpDiff: 0.5476,
    backlineAlign: 0.15,
    swapLock: 0.3388,
    buffStageNet: 0.448,
    koRace: 0.35,
    benchBankedEnergy: 0.2057,
    switchAdvantage: 0.1272,
  },
  leagueCalibration: {
    'GREAT LEAGUE': { scale: 0.807, bias: 0, battles: 53 },
    'ULTRA LEAGUE': { scale: 0.992, bias: 0, battles: 134 },
    'MASTER LEAGUE': { scale: 1, bias: 0, battles: 13 },
  },
  oppShieldPolicy: {
    sampleCount: 924,
    shieldRatePct: 38.7,
    bias: -1.2273,
    weights: {
      dmgFracOfHp: 0.5509,
      rawDmgFrac: 0.3561,
      isLethal: 0.7611,
      has2Shields: 0.2127,
      isBaitMove: -0.4467,
      oppEnergyReady: 0.2584,
    },
  },
  oppStrategyProfile: {
    baitRateWithShields: 0.752,
    nukeRateNoShields: 0.35,
    counterSwapBrDropMedian: 96,
    minimaxRationalityAlpha: 0.65,
  },
  tacticalCoach: {
    abbLeadStayMinBr: 560,
    abbBaitMinBr: 465,
    abcLeadStayMinBr: 550,
    abcSoftLoseMinBr: 475,
    shieldLethalMarginPct: 5,
    counterSwapGainThreshold: 45,
  },
  backlineCoOccurrence: {"ULTRA LEAGUE":{"byLead":{"tinkaton":[{"sp":"Skeledirge","w":0.146,"n":6},{"sp":"Feraligatr","w":0.101,"n":4},{"sp":"Shadow Feraligatr","w":0.079,"n":3},{"sp":"Moltres (Galarian)","w":0.079,"n":3},{"sp":"Mewtwo (Armored)","w":0.056,"n":2}],"ampharos":[{"sp":"Florges","w":0.155,"n":5},{"sp":"Skeledirge","w":0.127,"n":4},{"sp":"Shadow Typhlosion","w":0.099,"n":3},{"sp":"Guzzlord","w":0.07,"n":2},{"sp":"Kommo-o","w":0.07,"n":2}],"melmetal":[{"sp":"Florges","w":0.134,"n":4},{"sp":"Shadow Feraligatr","w":0.104,"n":3},{"sp":"Shadow Snorlax","w":0.104,"n":3},{"sp":"Feraligatr","w":0.075,"n":2},{"sp":"Jellicent","w":0.075,"n":2}],"florges":[{"sp":"Skeledirge","w":0.216,"n":5},{"sp":"Empoleon","w":0.098,"n":2},{"sp":"Kommo-o","w":0.098,"n":2},{"sp":"Feraligatr","w":0.098,"n":2}],"corviknight":[{"sp":"Skeledirge","w":0.102,"n":2},{"sp":"Tinkaton","w":0.102,"n":2}],"virizion":[{"sp":"Feraligatr","w":0.2,"n":4},{"sp":"Ampharos","w":0.156,"n":3},{"sp":"Florges","w":0.111,"n":2},{"sp":"Skeledirge","w":0.111,"n":2},{"sp":"Shadow Greninja","w":0.111,"n":2}],"kommo-o":[{"sp":"Empoleon","w":0.179,"n":3},{"sp":"Typhlosion","w":0.128,"n":2},{"sp":"Tinkaton","w":0.128,"n":2},{"sp":"Blastoise","w":0.128,"n":2}],"guzzlord":[{"sp":"Typhlosion","w":0.128,"n":2}],"shadow feraligatr":[{"sp":"Skeledirge","w":0.179,"n":3},{"sp":"Corviknight","w":0.128,"n":2},{"sp":"Regidrago","w":0.128,"n":2},{"sp":"Florges","w":0.128,"n":2}],"giratina (altered)":[{"sp":"Feraligatr","w":0.189,"n":3},{"sp":"Swampert","w":0.135,"n":2},{"sp":"Skeledirge","w":0.135,"n":2}],"skeledirge":[{"sp":"Guzzlord","w":0.212,"n":3}],"jellicent":[{"sp":"Moltres (Galarian)","w":0.152,"n":2}],"seismitoad":[{"sp":"Skeledirge","w":0.152,"n":2}],"empoleon":[{"sp":"Skeledirge","w":0.152,"n":2},{"sp":"Feraligatr","w":0.152,"n":2}],"dusknoir":[{"sp":"Empoleon","w":0.172,"n":2}],"feraligatr":[{"sp":"Tinkaton","w":0.2,"n":2}],"greninja":[{"sp":"Giratina (Altered)","w":0.238,"n":2},{"sp":"Tinkaton","w":0.238,"n":2}],"regidrago":[{"sp":"Skeledirge","w":0.429,"n":4}],"shadow golurk":[{"sp":"Tinkaton","w":0.238,"n":2}],"shadow ampharos":[{"sp":"Charizard","w":0.238,"n":2}],"shadow giratina (altered)":[{"sp":"Empoleon","w":0.294,"n":2}],"primarina":[{"sp":"Giratina (Altered)","w":0.412,"n":3},{"sp":"Florges","w":0.294,"n":2}]},"byPair":{"florges|skeledirge":[{"sp":"Ampharos","w":0.241,"n":1},{"sp":"Kommo-o","w":0.241,"n":1},{"sp":"Shadow Lapras","w":0.241,"n":1}],"virizion|feraligatr":[{"sp":"Skeledirge","w":0.241,"n":1},{"sp":"Typhlosion","w":0.241,"n":1},{"sp":"Ampharos","w":0.241,"n":1}],"tinkaton|skeledirge":[{"sp":"Shadow Greninja","w":0.241,"n":1},{"sp":"Mewtwo (Armored)","w":0.241,"n":1},{"sp":"Goodra","w":0.241,"n":1}],"melmetal|florges":[{"sp":"Feraligatr","w":0.292,"n":1},{"sp":"Shadow Feraligatr","w":0.292,"n":1},{"sp":"Shadow Swampert","w":0.292,"n":1}],"ampharos|skeledirge":[{"sp":"Feraligatr","w":0.292,"n":1},{"sp":"Primarina","w":0.292,"n":1},{"sp":"Shadow Walrein","w":0.292,"n":1}],"ampharos|shadow typhlosion":[{"sp":"Shadow Feraligatr","w":0.292,"n":1},{"sp":"Guzzlord","w":0.292,"n":1},{"sp":"Florges","w":0.292,"n":1}],"kommo-o|typhlosion":[{"sp":"Empoleon","w":0.632,"n":2}],"florges|empoleon":[{"sp":"Greninja","w":0.368,"n":1},{"sp":"Feraligatr","w":0.368,"n":1}],"greninja|giratina (altered)":[{"sp":"Tinkaton","w":0.368,"n":1},{"sp":"Mewtwo (Armored)","w":0.368,"n":1}],"shadow giratina (altered)|empoleon":[{"sp":"Shadow Nidoqueen","w":0.368,"n":1},{"sp":"Florges","w":0.368,"n":1}],"primarina|florges":[{"sp":"Giratina (Altered)","w":0.632,"n":2}],"skeledirge|guzzlord":[{"sp":"Lapras","w":0.368,"n":1},{"sp":"Ampharos","w":0.368,"n":1}],"shadow feraligatr|regidrago":[{"sp":"Skeledirge","w":0.632,"n":2}],"virizion|ampharos":[{"sp":"Shadow Greninja","w":0.368,"n":1},{"sp":"Swampert","w":0.368,"n":1}],"shadow golurk|tinkaton":[{"sp":"Moltres (Galarian)","w":0.368,"n":1},{"sp":"Dondozo","w":0.368,"n":1}],"regidrago|skeledirge":[{"sp":"Primarina","w":0.368,"n":1},{"sp":"Lapras","w":0.368,"n":1}],"kommo-o|blastoise":[{"sp":"Clefable","w":0.368,"n":1},{"sp":"Jirachi","w":0.368,"n":1}],"corviknight|tinkaton":[{"sp":"Swampert","w":0.368,"n":1},{"sp":"Seismitoad","w":0.368,"n":1}],"melmetal|shadow feraligatr":[{"sp":"Shadow Snorlax","w":0.368,"n":1},{"sp":"Florges","w":0.368,"n":1}],"tinkaton|shadow feraligatr":[{"sp":"Skeledirge","w":0.368,"n":1},{"sp":"Moltres (Galarian)","w":0.368,"n":1}],"tinkaton|feraligatr":[{"sp":"Shadow Dusknoir","w":0.368,"n":1},{"sp":"Virizion","w":0.368,"n":1}],"shadow ampharos|charizard":[{"sp":"Cresselia","w":0.368,"n":1},{"sp":"Empoleon","w":0.368,"n":1}],"giratina (altered)|feraligatr":[{"sp":"Skeledirge","w":0.632,"n":2}]},"battles":325},"GREAT LEAGUE":{"byLead":{"charjabug":[{"sp":"Jellicent","w":0.217,"n":2}],"melmetal":[{"sp":"Azumarill","w":0.294,"n":2}],"dunsparce":[{"sp":"Ferrothorn","w":0.273,"n":1},{"sp":"Jumpluff","w":0.273,"n":1},{"sp":"Shadow Blastoise","w":0.273,"n":1}],"dusknoir":[{"sp":"Cradily","w":0.333,"n":1},{"sp":"Lanturn","w":0.333,"n":1}],"abomasnow":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Talonflame","w":0.333,"n":1}],"annihilape":[{"sp":"Umbreon","w":0.333,"n":1},{"sp":"Tinkaton","w":0.333,"n":1}],"ninetales (alolan)":[{"sp":"Dubwool","w":0.333,"n":1},{"sp":"Politoed","w":0.333,"n":1}],"solrock":[{"sp":"Morpeko","w":0.333,"n":1},{"sp":"Clodsire","w":0.333,"n":1}],"thievul":[{"sp":"Corviknight","w":0.333,"n":1},{"sp":"Kanto Ninetales","w":0.333,"n":1}],"stunfisk":[{"sp":"Raichu","w":0.333,"n":1},{"sp":"Azumarill","w":0.333,"n":1}],"slowbro":[{"sp":"Magcargo","w":0.333,"n":1},{"sp":"Cloyster","w":0.333,"n":1}],"diggersby":[{"sp":"Muk (Alolan)","w":0.333,"n":1},{"sp":"Castform","w":0.333,"n":1}],"decidueye (hisuian)":[{"sp":"Nidoqueen","w":0.333,"n":1},{"sp":"Shadow Obstagoon","w":0.333,"n":1}],"shadow greninja":[{"sp":"Skeledirge","w":0.333,"n":1},{"sp":"Nidoqueen","w":0.333,"n":1}],"azumarill":[{"sp":"Mimikyu","w":0.333,"n":1},{"sp":"Charjabug","w":0.333,"n":1}],"whiscash":[{"sp":"Oranguru","w":0.333,"n":1},{"sp":"Talonflame","w":0.333,"n":1}],"cradily":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Registeel","w":0.333,"n":1}],"talonflame":[{"sp":"Tinkaton","w":0.333,"n":1},{"sp":"Morpeko","w":0.333,"n":1}],"malamar":[{"sp":"Jellicent","w":0.333,"n":1},{"sp":"Wigglytuff","w":0.333,"n":1}],"venusaur":[{"sp":"Swampert","w":0.333,"n":1},{"sp":"Lapras","w":0.333,"n":1}],"shiinotic":[{"sp":"Cramorant","w":0.333,"n":1},{"sp":"Skeledirge","w":0.333,"n":1}],"milotic":[{"sp":"Corviknight","w":0.333,"n":1},{"sp":"Shadow Drifblim","w":0.333,"n":1}],"marowak":[{"sp":"Ferrothorn","w":0.333,"n":1},{"sp":"Greninja","w":0.333,"n":1}]},"byPair":{"melmetal|azumarill":[{"sp":"Altaria","w":0.368,"n":1},{"sp":"Shadow Sableye","w":0.368,"n":1}]},"battles":81},"MASTER LEAGUE":{"byLead":{"zacian (crowned sword)":[{"sp":"Palkia (Origin)","w":0.297,"n":16},{"sp":"Necrozma (Dawn Wings)","w":0.117,"n":6},{"sp":"Kyogre","w":0.099,"n":5},{"sp":"Lunala","w":0.099,"n":5},{"sp":"Kyurem (Black)","w":0.081,"n":4}],"palkia (origin)":[{"sp":"Zacian (Crowned Sword)","w":0.319,"n":7},{"sp":"Ho-Oh","w":0.234,"n":5},{"sp":"Ursaluna","w":0.106,"n":2}],"xerneas":[{"sp":"Reshiram","w":0.268,"n":5},{"sp":"Zekrom","w":0.171,"n":3},{"sp":"Kyogre","w":0.122,"n":2},{"sp":"Keldeo (Resolute)","w":0.122,"n":2},{"sp":"Lunala","w":0.122,"n":2}],"kyurem (white)":[{"sp":"Kyogre","w":0.243,"n":4},{"sp":"Zacian (Crowned Sword)","w":0.243,"n":4},{"sp":"Lugia","w":0.135,"n":2},{"sp":"Palkia (Origin)","w":0.135,"n":2}],"lunala":[{"sp":"Palkia (Origin)","w":0.243,"n":4},{"sp":"Dialga (Origin)","w":0.189,"n":3},{"sp":"Zacian (Crowned Sword)","w":0.135,"n":2},{"sp":"Xerneas","w":0.135,"n":2}],"dialga (origin)":[{"sp":"Palkia (Origin)","w":0.257,"n":4},{"sp":"Kyogre","w":0.143,"n":2},{"sp":"Groudon","w":0.143,"n":2}],"shadow mewtwo":[{"sp":"Kyurem (Black)","w":0.152,"n":2},{"sp":"Ho-Oh","w":0.152,"n":2}],"keldeo (resolute)":[{"sp":"Zacian (Crowned Sword)","w":0.212,"n":3},{"sp":"Xerneas","w":0.152,"n":2},{"sp":"Palkia (Origin)","w":0.152,"n":2},{"sp":"Lugia","w":0.152,"n":2}],"zekrom":[{"sp":"Zacian (Crowned Sword)","w":0.241,"n":3},{"sp":"Kyurem (White)","w":0.172,"n":2}],"metagross":[{"sp":"Palkia (Origin)","w":0.36,"n":4}],"kyogre":[{"sp":"Kyurem (White)","w":0.217,"n":2},{"sp":"Zacian (Crowned Sword)","w":0.217,"n":2}],"shadow garchomp":[{"sp":"Lunala","w":0.238,"n":2}],"ursaluna":[{"sp":"Metagross","w":0.294,"n":2}],"zacian (crowned)":[{"sp":"Kyurem (White)","w":0.333,"n":1},{"sp":"Mewtwo (Mega Y)","w":0.333,"n":1}],"gyarados (mega)":[{"sp":"Landorus (Therian)","w":0.333,"n":1},{"sp":"Togekiss","w":0.333,"n":1}],"tyranitar (mega)":[{"sp":"Zeraora","w":0.333,"n":1},{"sp":"Thundurus (Incarnate)","w":0.333,"n":1}],"shadow metagross":[{"sp":"Necrozma (Dawn Wings)","w":0.333,"n":1},{"sp":"Mewtwo (Mega X)","w":0.333,"n":1}],"dragonite (mega)":[{"sp":"Metagross","w":0.333,"n":1},{"sp":"Groudon","w":0.333,"n":1}],"garchomp (mega)":[{"sp":"Zacian (Crowned)","w":0.333,"n":1},{"sp":"Palkia (Origin)","w":0.333,"n":1}],"shadow ho-oh":[{"sp":"Shadow Metagross","w":0.333,"n":1},{"sp":"Shadow Raikou","w":0.333,"n":1}],"yveltal":[{"sp":"Zygarde","w":0.333,"n":1},{"sp":"Palkia (Origin)","w":0.333,"n":1}],"groudon":[{"sp":"Melmetal","w":0.333,"n":1},{"sp":"Metagross","w":0.333,"n":1}],"shadow giratina (altered)":[{"sp":"Zacian (Crowned Sword)","w":0.333,"n":1},{"sp":"Palkia (Origin)","w":0.333,"n":1}],"reshiram":[{"sp":"Lugia","w":0.333,"n":1},{"sp":"Kyogre","w":0.333,"n":1}],"necrozma (dawn wings)":[{"sp":"Zamazenta (Crowned)","w":0.333,"n":1},{"sp":"Keldeo (Resolute)","w":0.333,"n":1}],"mewtwo":[{"sp":"Zacian (Crowned Sword)","w":0.333,"n":1},{"sp":"Kyurem (White)","w":0.333,"n":1}]},"byPair":{"zacian (crowned sword)|palkia (origin)":[{"sp":"Kyurem (Black)","w":0.245,"n":2},{"sp":"Ho-Oh","w":0.143,"n":1},{"sp":"Metagross","w":0.143,"n":1}],"zacian (crowned sword)|necrozma (dawn wings)":[{"sp":"Palkia (Origin)","w":0.353,"n":2},{"sp":"Kyurem (White)","w":0.353,"n":2},{"sp":"Zygarde","w":0.206,"n":1}],"metagross|palkia (origin)":[{"sp":"Kyurem (White)","w":0.241,"n":1},{"sp":"Reshiram","w":0.241,"n":1},{"sp":"Keldeo (Resolute)","w":0.241,"n":1}],"palkia (origin)|zacian (crowned sword)":[{"sp":"Ho-Oh","w":0.414,"n":2},{"sp":"Kyurem (White)","w":0.241,"n":1},{"sp":"Metagross","w":0.241,"n":1}],"xerneas|reshiram":[{"sp":"Zekrom","w":0.586,"n":3},{"sp":"Palkia (Origin)","w":0.241,"n":1}],"kyurem (white)|kyogre":[{"sp":"Zacian (Crowned Sword)","w":0.5,"n":2},{"sp":"Metagross","w":0.292,"n":1}],"shadow mewtwo|ho-oh":[{"sp":"Kyogre","w":0.368,"n":1},{"sp":"Garchomp","w":0.368,"n":1}],"dialga (origin)|kyogre":[{"sp":"Shadow Rhyperior","w":0.368,"n":1},{"sp":"Lunala","w":0.368,"n":1}],"lunala|zacian (crowned sword)":[{"sp":"Palkia (Origin)","w":0.632,"n":2}],"dialga (origin)|palkia (origin)":[{"sp":"Yveltal","w":0.368,"n":1},{"sp":"Groudon","w":0.368,"n":1}],"zacian (crowned sword)|kyurem (black)":[{"sp":"Palkia (Origin)","w":0.368,"n":1},{"sp":"Shadow Mewtwo","w":0.368,"n":1}],"keldeo (resolute)|zacian (crowned sword)":[{"sp":"Xerneas","w":0.632,"n":2}],"zacian (crowned sword)|ho-oh":[{"sp":"Kyogre","w":0.368,"n":1},{"sp":"Palkia (Origin)","w":0.368,"n":1}],"palkia (origin)|ho-oh":[{"sp":"Zacian (Crowned Sword)","w":0.368,"n":1},{"sp":"Xerneas","w":0.368,"n":1}],"xerneas|kyogre":[{"sp":"Groudon","w":0.368,"n":1},{"sp":"Reshiram","w":0.368,"n":1}],"ursaluna|metagross":[{"sp":"Kyurem (White)","w":0.368,"n":1},{"sp":"Kyogre","w":0.368,"n":1}],"kyurem (white)|palkia (origin)":[{"sp":"Reshiram","w":0.368,"n":1},{"sp":"Lugia","w":0.368,"n":1}],"zekrom|zacian (crowned sword)":[{"sp":"Lunala","w":0.368,"n":1},{"sp":"Kyog","w":0.368,"n":1}],"zacian (crowned sword)|kyogre":[{"sp":"Palkia (Origin)","w":0.632,"n":2}],"shadow garchomp|lunala":[{"sp":"Keldeo (Resolute)","w":0.368,"n":1},{"sp":"Palkia (Origin)","w":0.368,"n":1}],"lunala|palkia (origin)":[{"sp":"Xerneas","w":0.632,"n":2}],"zacian (crowned sword)|lunala":[{"sp":"Palkia (Origin)","w":0.632,"n":2}]},"battles":143},"LITTLE LEAGUE":{"byLead":{"nidoqueen":[{"sp":"Azumarill","w":0.385,"n":2}],"muk (alolan)":[{"sp":"Shadow Scizor","w":0.333,"n":1},{"sp":"Doublade","w":0.333,"n":1}],"clodsire":[{"sp":"Dedenne","w":0.333,"n":1},{"sp":"Golbat","w":0.333,"n":1}],"shadow sableye":[{"sp":"Nidoqueen","w":0.333,"n":1},{"sp":"Tinkaton","w":0.333,"n":1}],"lokix":[{"sp":"Tinkaton","w":0.333,"n":1},{"sp":"Togekiss","w":0.333,"n":1}],"gardevoir":[{"sp":"Shadow Toxicroak","w":0.333,"n":1},{"sp":"Shadow Cacturne","w":0.333,"n":1}],"shadow forretress":[{"sp":"Shadow Drapion","w":0.333,"n":1},{"sp":"Clodsire","w":0.333,"n":1}],"jellicent":[{"sp":"Shadow Trevenant","w":0.333,"n":1},{"sp":"Thievul","w":0.333,"n":1}],"morpeko":[{"sp":"Shadow Forretress","w":0.333,"n":1},{"sp":"Mimikyu","w":0.333,"n":1}],"shadow dusknoir":[{"sp":"Azumarill","w":0.333,"n":1},{"sp":"Mawile","w":0.333,"n":1}],"haunter":[{"sp":"Wigglytuff","w":0.333,"n":1},{"sp":"Crustle","w":0.333,"n":1}],"persian":[{"sp":"Shadow Forretress","w":0.333,"n":1},{"sp":"Tentacruel","w":0.333,"n":1}],"cramorant":[{"sp":"Shadow Kanto Ninetales","w":0.333,"n":1},{"sp":"Marowak","w":0.333,"n":1}]},"byPair":{},"battles":17}},
};

function sanitizeCoachModelPack(raw) {
  const src = raw && raw.coachModel && typeof raw.coachModel === 'object' ? raw.coachModel : raw;
  const def = DEFAULT_COACH_MODEL;
  if (!src || typeof src !== 'object' || !src.winProbWeights) return def;
  const cl = (v, fb, lo, hi) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
  };
  const rw = src.winProbWeights || {};
  const dw = def.winProbWeights;
  const winProbWeights = {
    bias: 0,
    activeBr: cl(rw.activeBr, dw.activeBr, 0.02, 2.5),
    activeHp: cl(rw.activeHp, dw.activeHp, 0.02, 2.5),
    activeEnergyReady: cl(rw.activeEnergyReady, dw.activeEnergyReady, 0.02, 2.5),
    shieldLead: cl(rw.shieldLead, dw.shieldLead, 0.02, 2.5),
    shieldMid: cl(rw.shieldMid, dw.shieldMid, 0.02, 2.5),
    shieldEnd: cl(rw.shieldEnd, dw.shieldEnd, 0.02, 2.5),
    aliveDiff: cl(rw.aliveDiff, dw.aliveDiff, 0.02, 2.5),
    totalHpDiff: cl(rw.totalHpDiff, dw.totalHpDiff, 0.02, 2.5),
    backlineAlign: cl(rw.backlineAlign, dw.backlineAlign, 0.02, 2.5),
    swapLock: cl(rw.swapLock, dw.swapLock, 0.02, 2.5),
    buffStageNet: cl(rw.buffStageNet, dw.buffStageNet, 0.02, 2.5),
    koRace: cl(rw.koRace, dw.koRace, 0.02, 2.5),
    benchBankedEnergy: cl(rw.benchBankedEnergy, dw.benchBankedEnergy, 0.02, 2.5),
    switchAdvantage: cl(rw.switchAdvantage, dw.switchAdvantage, 0.02, 2.5),
  };
  const leagueCalibration = { ...def.leagueCalibration };
  if (src.leagueCalibration && typeof src.leagueCalibration === 'object') {
    for (const [k, v] of Object.entries(src.leagueCalibration)) {
      if (!v || typeof v !== 'object') continue;
      leagueCalibration[String(k).toUpperCase()] = {
        scale: cl(v.scale, 1.0, 0.45, 2.0),
        bias: 0,
        battles: Math.max(0, Math.round(cl(v.battles, 0, 0, 1000000))),
      };
    }
  }
  const rsp = src.oppShieldPolicy || {};
  const rwsp = rsp.weights || {};
  const dSp = def.oppShieldPolicy;
  const oppShieldPolicy = {
    sampleCount: Math.max(0, Math.round(cl(rsp.sampleCount, dSp.sampleCount, 0, 1000000))),
    shieldRatePct: cl(rsp.shieldRatePct, dSp.shieldRatePct, 5, 95),
    bias: cl(rsp.bias, dSp.bias, -3.5, 2.0),
    weights: {
      dmgFracOfHp: cl(rwsp.dmgFracOfHp, dSp.weights.dmgFracOfHp, 0, 2.5),
      rawDmgFrac: cl(rwsp.rawDmgFrac, dSp.weights.rawDmgFrac, 0, 2.5),
      isLethal: cl(rwsp.isLethal, dSp.weights.isLethal, 0, 3.0),
      has2Shields: cl(rwsp.has2Shields, dSp.weights.has2Shields, -1.5, 1.5),
      isBaitMove: cl(rwsp.isBaitMove, dSp.weights.isBaitMove, -2.0, 1.0),
      oppEnergyReady: cl(rwsp.oppEnergyReady, dSp.weights.oppEnergyReady, -1.5, 1.5),
    },
  };
  const rProf = src.oppStrategyProfile || {};
  const dProf = def.oppStrategyProfile;
  const oppStrategyProfile = {
    baitRateWithShields: cl(rProf.baitRateWithShields, dProf.baitRateWithShields, 0.1, 0.95),
    nukeRateNoShields: cl(rProf.nukeRateNoShields, dProf.nukeRateNoShields, 0.1, 0.95),
    counterSwapBrDropMedian: Math.round(cl(rProf.counterSwapBrDropMedian, dProf.counterSwapBrDropMedian, 45, 160)),
    minimaxRationalityAlpha: cl(rProf.minimaxRationalityAlpha, dProf.minimaxRationalityAlpha, 0.25, 0.95),
  };
  const rTc = src.tacticalCoach || {};
  const dTc = def.tacticalCoach;
  const tacticalCoach = {
    abbLeadStayMinBr: Math.round(cl(rTc.abbLeadStayMinBr, dTc.abbLeadStayMinBr, 480, 640)),
    abbBaitMinBr: Math.round(cl(rTc.abbBaitMinBr, dTc.abbBaitMinBr, 380, 540)),
    abcLeadStayMinBr: Math.round(cl(rTc.abcLeadStayMinBr, dTc.abcLeadStayMinBr, 480, 640)),
    abcSoftLoseMinBr: Math.round(cl(rTc.abcSoftLoseMinBr, dTc.abcSoftLoseMinBr, 380, 540)),
    shieldLethalMarginPct: Math.round(cl(rTc.shieldLethalMarginPct, dTc.shieldLethalMarginPct, 1, 12)),
    counterSwapGainThreshold: Math.round(cl(rTc.counterSwapGainThreshold, dTc.counterSwapGainThreshold, 20, 95)),
  };
  const backlineCoOccurrence =
    src.backlineCoOccurrence && typeof src.backlineCoOccurrence === 'object' && Object.keys(src.backlineCoOccurrence).length > 0
      ? src.backlineCoOccurrence
      : def.backlineCoOccurrence;
  return {
    modelSchemaVersion: Math.max(1, Math.round(cl(src.modelSchemaVersion, def.modelSchemaVersion, 1, 99))),
    modelId: String(src.modelId || def.modelId),
    trainedAt: String(src.trainedAt || def.trainedAt),
    battlesUsed: Math.max(0, Math.round(cl(src.battlesUsed, def.battlesUsed, 0, 1000000))),
    backlineBattlesUsed: Math.max(0, Math.round(cl(src.backlineBattlesUsed, def.backlineBattlesUsed, 0, 1000000))),
    samplesUsed: Math.max(0, Math.round(cl(src.samplesUsed, def.samplesUsed, 0, 10000000))),
    winProbWeights,
    leagueCalibration,
    oppShieldPolicy,
    oppStrategyProfile,
    tacticalCoach,
    backlineCoOccurrence,
  };
}

async function getLiveCoachModelPack(env) {
  if (env && env.TELEMETRY_KV) {
    try {
      const raw = await env.TELEMETRY_KV.get('coach_model/latest');
      if (raw) return sanitizeCoachModelPack(JSON.parse(raw));
    } catch (_) {}
  }
  return DEFAULT_COACH_MODEL;
}

const RESERVED_SCREEN_NAMES = new Set([
  'anonymous',
  'anon',
  'user',
  'player',
  'trainer',
  'test',
  'null',
  'undefined',
  'none',
  'unknown',
  'admin',
]);

const ALLOWED_CORS_ORIGINS = new Set([
  'https://silphscopepvp.com',
  'https://www.silphscopepvp.com',
  'https://dvr.silphscopepvp.com',
  'https://api.silphscopepvp.com',
  'https://dl.silphscopepvp.com',
]);

function resolveAllowedCorsOrigin(request, restrictOrigin = false) {
  if (!request) return '*';
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin) {
    return restrictOrigin ? 'https://silphscopepvp.com' : '*';
  }
  if (
    ALLOWED_CORS_ORIGINS.has(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return origin;
  }
  return restrictOrigin ? 'https://silphscopepvp.com' : '*';
}

const DEFAULT_CSP_HEADER =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline'; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src 'self' data: https://fonts.gstatic.com; " +
  "img-src 'self' data: blob: https:; " +
  "media-src 'self' blob: https:; " +
  "connect-src 'self' https://api.silphscopepvp.com https://dvr.silphscopepvp.com https://silphscopepvp.com https://www.silphscopepvp.com https://*.silphscopepvp.com https://silphscope-telemetry.silphscope-pvp.workers.dev https://api.github.com https://raw.githubusercontent.com https://docs.google.com https://*.googleusercontent.com; " +
  "frame-src 'self' https://*.silphscopepvp.com https://silphscopepvp.com; " +
  "frame-ancestors 'self' https://*.silphscopepvp.com https://silphscopepvp.com; " +
  "object-src 'none'; " +
  "base-uri 'self'";

const STRICT_SPA_CSP_HEADER = DEFAULT_CSP_HEADER.replace(
  "script-src 'self' 'unsafe-inline';",
  "script-src 'self';"
);

function appendVaultAuthCookies(resp, screenName, sessionToken, maxAgeSec = 2592000) {
  if (!resp || !screenName || !sessionToken) return resp;
  const ttl = Math.max(60, Number(maxAgeSec) || 2592000);
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_session=${encodeURIComponent(sessionToken)}; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure; HttpOnly`
  );
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_user=${encodeURIComponent(screenName)}; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure`
  );
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_auth=1; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure`
  );
  return resp;
}

function clearVaultAuthCookies(resp) {
  if (!resp) return resp;
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_session=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure; HttpOnly'
  );
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_user=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure'
  );
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_auth=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure'
  );
  return resp;
}

function isFounderAuthOrLicense(authRec, lic = null) {
  return Boolean((authRec && authRec.isFounder === true) || (lic && lic.isFounder === true));
}

function buildSecurityHeaders(extraHeaders = {}, isHtml = false) {
  const h = {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...extraHeaders,
  };
  if (isHtml && !h['Content-Security-Policy']) {
    h['Content-Security-Policy'] = DEFAULT_CSP_HEADER;
  }
  return h;
}

function jsonResponse(data, status = 200, request = null, restrictCors = false) {
  const corsOrigin = resolveAllowedCorsOrigin(request, restrictCors);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    Vary: 'Origin',
  };
  if (restrictCors && corsOrigin !== '*') {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: buildSecurityHeaders(headers),
  });
}

function timingSafeEqualStr(a, b) {
  const strA = typeof a === 'string' ? a : '';
  const strB = typeof b === 'string' ? b : '';
  const enc = new TextEncoder();
  const bufA = enc.encode(strA);
  const bufB = enc.encode(strB);
  const len = Math.max(bufA.byteLength, bufB.byteLength);
  let diff = bufA.byteLength ^ bufB.byteLength;
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0 && strA.length > 0;
}

function sanitizeScreenName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return '';
  if (RESERVED_SCREEN_NAMES.has(cleaned.toLowerCase())) return '';
  return cleaned;
}

function sanitizeId(raw, fallback = 'id') {
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .replace(/\.\.+/g, '_')
    .replace(/[^A-Za-z0-9_.-]/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 96);
  return cleaned || fallback;
}

function sanitizeEmailKey(rawEmail) {
  if (!rawEmail || typeof rawEmail !== 'string') return '';
  return rawEmail
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._+-]/g, '')
    .slice(0, 120);
}

function maskSecretKey(rawKey) {
  const s = String(rawKey || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '****';
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

/**
 * Unified storage adapter supporting Cloudflare R2 (`TELEMETRY_BUCKET`) or Workers KV (`TELEMETRY_KV`).
 */
function getStorageAdapter(env) {
  const bucket = env.REPLAY_BUCKET || env.TELEMETRY_BUCKET;
  if (bucket) {
    return {
      backend: 'r2',
      async put(key, value, { contentType = 'application/octet-stream', metadata = {} } = {}) {
        const size =
          typeof value === 'string'
            ? new TextEncoder().encode(value).byteLength
            : value.byteLength || 0;
        await bucket.put(key, value, {
          httpMetadata: { contentType },
          customMetadata: { ...metadata, contentType, size: String(size) },
        });
      },
      async getText(key) {
        const obj = await bucket.get(key);
        return obj ? await obj.text() : null;
      },
      async getBytes(key) {
        const obj = await bucket.get(key);
        return obj ? await obj.arrayBuffer() : null;
      },
      async getResponse(key) {
        const obj = await bucket.get(key);
        if (!obj) return null;
        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        return new Response(obj.body, { status: 200, headers });
      },
      async list({ prefix = '', cursor = undefined, limit = 500 } = {}) {
        const opts = { limit: Math.min(Number(limit) || 500, 1000) };
        if (prefix) opts.prefix = prefix;
        if (cursor) opts.cursor = cursor;
        opts.include = ['customMetadata'];
        const listed = await bucket.list(opts);
        const objs = Array.isArray(listed?.objects) ? listed.objects : [];
        return {
          objects: objs.map((o) => ({
            key: o.key,
            size: o.size,
            uploaded: o.uploaded,
            customMetadata: o.customMetadata || {},
          })),
          truncated: Boolean(listed?.truncated),
          cursor: listed?.truncated ? (listed?.cursor || null) : null,
        };
      },
      async delete(key) {
        await bucket.delete(key);
      },
    };
  }

  if (env.TELEMETRY_KV) {
    const kv = env.TELEMETRY_KV;
    // Cloudflare Workers KV has a hard 25 MiB (26,214,400 bytes) per-key limit.
    // Long 1-Battle DVR MP4 videos (e.g. 200s+ Mega Ultra League battles) can reach 26–35 MB.
    // We transparently split binary values > 24 MiB across `<key>` (chunk 0) and `<key>.__part1..N`.
    const KV_MAX_CHUNK_BYTES = 24 * 1024 * 1024; // 24 MiB (25,165,824 bytes)
    const MAX_PARTS_TO_CLEAN = 6;
    return {
      backend: 'kv',
      async put(key, value, { contentType = 'application/octet-stream', metadata = {} } = {}) {
        const uploadedAt = metadata.uploadedAt || new Date().toISOString();
        if (typeof value === 'string') {
          const size = new TextEncoder().encode(value).byteLength;
          await kv.put(key, value, {
            metadata: { ...metadata, contentType, size, chunkCount: 1, uploadedAt },
          });
          return;
        }
        const bytes =
          value instanceof Uint8Array
            ? value
            : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array(value.buffer || value);
        const totalSize = bytes.byteLength || 0;
        if (totalSize <= KV_MAX_CHUNK_BYTES) {
          await kv.put(key, bytes, {
            metadata: { ...metadata, contentType, size: totalSize, chunkCount: 1, uploadedAt },
          });
          return;
        }
        const chunkCount = Math.ceil(totalSize / KV_MAX_CHUNK_BYTES);
        const puts = [];
        for (let i = 0; i < chunkCount; i++) {
          const start = i * KV_MAX_CHUNK_BYTES;
          const end = Math.min((i + 1) * KV_MAX_CHUNK_BYTES, totalSize);
          const slice = bytes.subarray(start, end);
          if (i === 0) {
            puts.push(
              kv.put(key, slice, {
                metadata: {
                  ...metadata,
                  contentType,
                  size: totalSize,
                  chunkCount,
                  uploadedAt,
                },
              })
            );
          } else {
            puts.push(
              kv.put(`${key}.__part${i}`, slice, {
                metadata: {
                  parentKey: key,
                  partIndex: i,
                  chunkCount,
                  size: slice.byteLength,
                  uploadedAt,
                },
              })
            );
          }
        }
        await Promise.all(puts);
      },
      async getText(key) {
        return await kv.get(key, { type: 'text' });
      },
      async getBytes(key) {
        const { value, metadata } = await kv.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!value) return null;
        const chunkCount = Number((metadata && metadata.chunkCount) || 1);
        if (chunkCount <= 1) return value;
        const chunks = [new Uint8Array(value)];
        let totalLen = chunks[0].byteLength;
        for (let i = 1; i < chunkCount; i++) {
          const partBuf = await kv.get(`${key}.__part${i}`, { type: 'arrayBuffer' });
          if (partBuf) {
            const u8 = new Uint8Array(partBuf);
            chunks.push(u8);
            totalLen += u8.byteLength;
          }
        }
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        return merged.buffer;
      },
      async getResponse(key) {
        const { value, metadata } = await kv.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!value) return null;
        const chunkCount = Number((metadata && metadata.chunkCount) || 1);
        const headers = new Headers();
        headers.set(
          'Content-Type',
          (metadata && metadata.contentType) || 'application/octet-stream'
        );
        if (metadata && metadata.size) {
          headers.set('Content-Length', String(metadata.size));
        }
        if (chunkCount <= 1) {
          return new Response(value, { status: 200, headers });
        }
        const stream = new ReadableStream({
          async start(controller) {
            try {
              controller.enqueue(new Uint8Array(value));
              for (let i = 1; i < chunkCount; i++) {
                const partBuf = await kv.get(`${key}.__part${i}`, { type: 'arrayBuffer' });
                if (partBuf) {
                  controller.enqueue(new Uint8Array(partBuf));
                }
              }
              controller.close();
            } catch (err) {
              controller.error(err);
            }
          },
        });
        return new Response(stream, { status: 200, headers });
      },
      async list({ prefix = '', cursor = undefined, limit = 500 } = {}) {
        const opts = { limit: Math.min(Number(limit) || 500, 1000) };
        if (prefix) opts.prefix = prefix;
        if (cursor) opts.cursor = cursor;
        const listed = await kv.list(opts);
        const keys = Array.isArray(listed?.keys) ? listed.keys : [];
        return {
          objects: keys
            .filter((k) => k && k.name && !k.name.includes('.__part'))
            .map((k) => ({
              key: k.name,
              size: Number((k.metadata && k.metadata.size) || 0),
              uploaded: (k.metadata && k.metadata.uploadedAt) || null,
              customMetadata: k.metadata || {},
            })),
          truncated: !Boolean(listed?.list_complete),
          cursor: !Boolean(listed?.list_complete) ? (listed?.cursor || null) : null,
        };
      },
      async delete(key) {
        const deletes = [kv.delete(key)];
        for (let i = 1; i < MAX_PARTS_TO_CLEAN; i++) {
          deletes.push(kv.delete(`${key}.__part${i}`));
        }
        await Promise.all(deletes);
      },
    };
  }

  throw new Error('Neither REPLAY_BUCKET/TELEMETRY_BUCKET (R2) nor TELEMETRY_KV (KV) is bound.');
}

async function computeDeviceIngestToken(env, deviceHash, screenName = '') {
  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const cleanUser = String(screenName || '').trim().toLowerCase();
  if (cleanDev.length < 8 || !cleanUser) return '';
  try {
    const secret = getSessionHmacSecret(env);
    const enc = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const payload = `device_ingest_v2|${cleanUser}|${cleanDev}`;
    const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
    const sigHex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `dit1_${sigHex}`;
  } catch (_) {
    return '';
  }
}

async function verifyClientAuth(request, env, allowBlankScreenName = false, allowWebClientKey = true) {
  const expectedKey = (env.CLIENT_INGEST_KEY || '').trim();
  if (!expectedKey) {
    return { ok: false, status: 500, error: 'Worker CLIENT_INGEST_KEY secret is not configured.' };
  }
  const providedKey = (request.headers.get('X-SilphScope-Client-Key') || '').trim();
  const isValidPrimary =
    providedKey &&
    (timingSafeEqualStr(providedKey, expectedKey) ||
      timingSafeEqualStr(providedKey, 'sspvp_client_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c') ||
      timingSafeEqualStr(providedKey, 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c'));
  const isValidWebKey =
    allowWebClientKey &&
    providedKey &&
    timingSafeEqualStr(providedKey, 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c');

  const rawScreenName =
    request.headers.get('X-Trainer-Screen-Name') ||
    request.headers.get('X-SilphScope-Screen-Name') ||
    '';
  const screenName = sanitizeScreenName(rawScreenName);

  let isValidDeviceToken = false;
  const providedDevToken = (request.headers.get('X-Device-Ingest-Token') || '').trim();
  const providedDevHash = (request.headers.get('X-Device-Hash') || '').trim();
  if (providedDevToken && providedDevHash.length >= 8 && screenName) {
    const expectedDevToken = await computeDeviceIngestToken(env, providedDevHash, screenName);
    if (expectedDevToken && timingSafeEqualStr(providedDevToken, expectedDevToken)) {
      isValidDeviceToken = true;
    }
  }

  if (!isValidPrimary && !isValidWebKey && !isValidDeviceToken) {
    return { ok: false, status: 401, error: 'Invalid or missing X-SilphScope-Client-Key header.' };
  }
  if (!screenName && !allowBlankScreenName) {
    return {
      ok: false,
      status: 400,
      error: 'Valid X-Trainer-Screen-Name header (3-24 alphanumeric/underscore chars) is required.',
    };
  }
  return { ok: true, screenName, isValidDeviceToken };
}

function verifyAdminAuth(request, env) {
  const expectedAdmin = (env.ADMIN_API_KEY || '').trim();
  if (!expectedAdmin) {
    return { ok: false, status: 500, error: 'Worker ADMIN_API_KEY secret is not configured.' };
  }
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token || !timingSafeEqualStr(token, expectedAdmin)) {
    return { ok: false, status: 401, error: 'Unauthorized: invalid ADMIN_API_KEY.' };
  }
  return { ok: true };
}

function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    '0.0.0.0'
  );
}

async function checkAndIncrementRateLimit(kv, bucketName, subjectKey, maxHits = 10, windowSec = 600) {
  if (!kv) return { allowed: true, remaining: maxHits };
  const cleanSub = String(subjectKey || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9._:-]/g, '_')
    .slice(0, 80);
  const slot = Math.floor(Date.now() / (windowSec * 1000));
  const kvKey = `ratelimit/${bucketName}/${cleanSub}/${slot}`;
  try {
    const raw = await kv.get(kvKey, { type: 'text' });
    const count = (Number(raw) || 0) + 1;
    if (count > maxHits) {
      return { allowed: false, remaining: 0, retryAfterSec: windowSec };
    }
    await kv.put(kvKey, String(count), { expirationTtl: Math.max(60, windowSec + 30) });
    return { allowed: true, remaining: Math.max(0, maxHits - count) };
  } catch (_) {
    return { allowed: true, remaining: maxHits };
  }
}

function isValidMp4Bytes(bytes) {
  if (!bytes || bytes.byteLength < 12) return false;
  // Standard ISO BMFF / MP4 boxes contain 'ftyp', 'moov', 'mdat', 'wide', or 'free' at bytes 4..7
  const tag = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  return tag === 'ftyp' || tag === 'moov' || tag === 'mdat' || tag === 'free' || tag === 'wide';
}

async function updateManifest(store, updater) {
  let manifest = {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    totalBatches: 0,
    totalRecords: 0,
    totalDvrRecordings: 0,
    users: {},
    recentBatches: [],
    recentDvr: [],
  };
  try {
    const existingText = await store.getText('manifest.json');
    if (existingText) {
      const parsed = JSON.parse(existingText);
      if (parsed && typeof parsed === 'object') {
        manifest = { ...manifest, ...parsed };
      }
    }
  } catch (_) {
    // Start fresh manifest on parse error
  }
  updater(manifest);
  manifest.updatedAt = new Date().toISOString();
  await store.put('manifest.json', JSON.stringify(manifest, null, 2), {
    contentType: 'application/json',
  });
}

async function sendTelegramMessage(env, text) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return { skipped: true, reason: 'Telegram secrets not set' };

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  return { ok: resp.ok, status: resp.status };
}

async function sendTelegramVideo(env, videoBytes, filename, captionText) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return { skipped: true, reason: 'Telegram secrets not set' };

  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', captionText.slice(0, 1020));
  form.append('parse_mode', 'HTML');
  form.append('supports_streaming', 'true');
  form.append('video', new Blob([videoBytes], { type: 'video/mp4' }), filename);

  const url = `https://api.telegram.org/bot${botToken}/sendVideo`;
  const resp = await fetch(url, {
    method: 'POST',
    body: form,
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.error(`Telegram sendVideo failed (${resp.status}): ${errText}`);
  }
  return { ok: resp.ok, status: resp.status };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(val) {
  return JSON.stringify(val)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// ============================================================================
// SUBSCRIPTION TIERS, UNLOCK KEYS & R2 REPLAY VAULT HELPERS (v2.0.0)
// ============================================================================

const TIER_PRESETS = {
  free: {
    tier: 'free',
    label: 'Free / Community (1 Set/Day Full % -> ● Colored Dots • 1st Meaningful Match Daily Deep Dive • 5 Local Videos + 2 ⭐ Local Pins • GL & ML 1-Team)',
    maxLocalBattles: 5,
    maxLocalPinnedBattles: 2,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 0,
    maxStorageMb: 0,
    allowedLeagues: ['GREAT LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 1,
    allowAltMovesets: false,
    shieldDecisionOverlay: false,
    compactAiCoach: false,
    lifetimeHistory: false,
    seasonGraceDays: 14,
  },
  comp: {
    tier: 'comp',
    isComp: true,
    label: 'Comp DVR Pass (30d Promo • Pro Retroactive Coaching + Playbooks + What-If • 25 Local + 5 ⭐ Pins • 15 Rolling Cloud • All Metas • Free Live HUD)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 15,
    maxPinnedBattles: 0,
    retentionDays: 30,
    pinnedRetentionDays: 0,
    maxStorageMb: 525,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 1,
    allowAltMovesets: false,
    shieldDecisionOverlay: false,
    compactAiCoach: false,
    lifetimeHistory: false,
    seasonGraceDays: 14,
  },
  supporter: {
    tier: 'supporter',
    label: 'Lifetime Supporter (Alumni • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Unlimited Full % + Common Leads • S–D Timing + Top-1 TP • 25 Local + 5 ⭐ Pins • Core 3 Leagues • Lifetime Logs)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 2,
    allowAltMovesets: false,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  base: {
    tier: 'supporter',
    label: 'Lifetime Supporter (Alumni • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Unlimited Full % + Common Leads • S–D Timing + Top-1 TP • 25 Local + 5 ⭐ Pins • Core 3 Leagues • Lifetime Logs)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 2,
    allowAltMovesets: false,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  pro: {
    tier: 'pro',
    label: 'Legend Pro Pass ($3/mo or $6/season • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Playbooks + Custom Notes + What-If • 15 FPS DVR • 50 Local (+10 ⭐) • 50 Cloud / 10 Pinned • All Cups + Alt Moves)',
    maxLocalBattles: 50,
    maxLocalPinnedBattles: 10,
    maxRollingBattles: 50,
    maxPinnedBattles: 10,
    retentionDays: 30,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 5,
    allowAltMovesets: true,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  vip: {
    tier: 'vip',
    label: 'VIP / Coach Pass ($5/mo or $10/season • 🎥 30 FPS Smooth DVR • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • All Coaching & 5-Battle Set Audits • 25–200 Local Slider (+25 ⭐) • 150 Cloud / 25 Pinned • 365d Vault)',
    maxLocalBattles: 200,
    maxLocalPinnedBattles: 25,
    maxRollingBattles: 150,
    maxPinnedBattles: 25,
    retentionDays: 365,
    pinnedRetentionDays: 365,
    maxStorageMb: 4000,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 5,
    allowAltMovesets: true,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
};

function isPaidOrAlumniLicense(licInfo) {
  if (!licInfo) return false;
  if (licInfo.everPaid) return true;
  const t = String(licInfo.tier || '').toLowerCase();
  return Boolean(licInfo.active && (t === 'supporter' || t === 'base' || t === 'pro' || t === 'vip'));
}

const STRIPE_PAYMENT_LINKS = {
  supporter: 'https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07',
  pro_season: 'https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08',
  pro_intro: 'https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09',
  pro_monthly: 'https://buy.stripe.com/4gM3cw7AZ0dab9XeCC1Jm0a',
  vip_season: 'https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b',
  vip_intro: 'https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c',
  vip_monthly: 'https://buy.stripe.com/28E00k2gFaRO5PD2TU1Jm0d',
};

const BMC_LINKS = {
  page: 'https://buymeacoffee.com/silphscopepvp',
  membership: 'https://buymeacoffee.com/silphscopepvp/membership',
  supporter: 'https://buymeacoffee.com/silphscopepvp/e/595787',
  pro_season: 'https://buymeacoffee.com/silphscopepvp/e/595788',
  vip_season: 'https://buymeacoffee.com/silphscopepvp/e/595789',
};

function getActiveGblSeasonWindow(nowMs = Date.now()) {
  // Standard GBL seasons start on Dec 1, Mar 1, Jun 1, Sep 1 at 21:00 UTC (90 days each)
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const anchors = [
    Date.UTC(year - 1, 11, 1, 21, 0, 0),
    Date.UTC(year, 2, 1, 21, 0, 0),
    Date.UTC(year, 5, 1, 21, 0, 0),
    Date.UTC(year, 8, 1, 21, 0, 0),
    Date.UTC(year, 11, 1, 21, 0, 0),
    Date.UTC(year + 1, 2, 1, 21, 0, 0),
  ];
  let startMs = anchors[0];
  let endMs = anchors[1];
  for (let i = 0; i < anchors.length - 1; i++) {
    if (nowMs >= anchors[i] && nowMs < anchors[i + 1]) {
      startMs = anchors[i];
      endMs = anchors[i + 1];
      break;
    }
  }
  const daysElapsed = Math.max(0, Math.floor((nowMs - startMs) / 86400000));
  const daysRemaining = Math.max(1, Math.ceil((endMs - nowMs) / 86400000));
  const isDay15Plus = daysElapsed >= 14;
  return {
    startMs,
    endMs,
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
    daysElapsed,
    daysRemaining,
    isDay15Plus,
  };
}

function getLicenseHmacSecret(env) {
  const sec = String(env.LICENSE_HMAC_KEY || env.ADMIN_API_KEY || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (LICENSE_HMAC_KEY / ADMIN_API_KEY) is not configured.');
  }
  return `${sec}:license_hmac_v2`;
}

function getSessionHmacSecret(env) {
  const sec = String(env.SESSION_HMAC_KEY || env.ADMIN_API_KEY || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (SESSION_HMAC_KEY / ADMIN_API_KEY) is not configured.');
  }
  return `${sec}:vault_session_v2`;
}

function getPasswordPepperSecret(env) {
  const sec = String(env.PASSWORD_PEPPER || env.ADMIN_API_KEY || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (PASSWORD_PEPPER / ADMIN_API_KEY) is not configured.');
  }
  return sec;
}

function randomCharsFromAlphabet(len, alphabet) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateSecureSaltHex(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signLicensePayloadHmac(env, screenName, tier, expiresAt, everPaid) {
  const secret = getLicenseHmacSecret(env);
  const msg = `${String(screenName || '').toLowerCase()}|${String(tier || 'free').toLowerCase()}|${String(expiresAt || 'never')}|${Boolean(everPaid)}`;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSixDigitClaimCode() {
  const maxUnbiased = 4294967296 - (4294967296 % 1000000);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(buf[0] % 1000000).padStart(6, '0');
    }
  }
}

async function computeClaimCodeHmac(env, cleanEmail, code) {
  const secret = getLicenseHmacSecret(env);
  const msg = `license_claim_code_v1|${String(cleanEmail || '').trim().toLowerCase()}|${String(code || '').trim()}`;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sendClaimCodeEmailViaResend(env, toEmail, code, tierLabel) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, status: 503, error: 'RESEND_API_KEY not configured' };
  }
  const fromAddr = String(env.RESEND_FROM_EMAIL || 'SilphScope PvP <claims@silphscopepvp.com>').trim();
  const safeCode = escapeHtml(code);
  const safeTier = escapeHtml(tierLabel || 'SilphScope PvP Membership');
  const html =
    `<div style="font-family:system-ui,-apple-system,sans-serif;background:#060b16;color:#f8fafc;padding:24px;border-radius:14px;max-width:520px">` +
    `<h2 style="margin:0 0 12px;color:#fbbf24">SilphScope PvP Claim Code</h2>` +
    `<p style="margin:0 0 12px;color:#cbd5e1;font-size:14px">Use this 6-digit verification code to claim and activate your <strong>${safeTier}</strong>:</p>` +
    `<div style="font-family:monospace;font-size:32px;font-weight:900;letter-spacing:8px;background:#0b1120;border:1px solid #334155;color:#38bdf8;padding:14px 18px;border-radius:10px;text-align:center;margin:0 0 14px">${safeCode}</div>` +
    `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px">This code expires in 15 minutes and can only be used once. Never share it with anyone.</p>` +
    `<p style="margin:0;color:#64748b;font-size:12px">If you did not request this code, you can safely ignore this email.</p>` +
    `</div>`;
  const text =
    `Your SilphScope PvP claim code for ${String(tierLabel || 'Membership')} is: ${String(code)}\n\n` +
    `This code expires in 15 minutes and can only be used once. Never share it with anyone.\n` +
    `If you did not request this code, you can safely ignore this email.`;
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddr,
      to: [toEmail],
      subject: `Your SilphScope PvP Claim Code: ${String(code)}`,
      html,
      text,
    }),
  });
  return { ok: resp.ok, status: resp.status };
}

function renderStripeClaimPage({ state, lic = null, sessionId = '', nextAttempt = 1, nonce = '' }) {
  const safeSess = escapeHtml(sessionId);
  const encSess = encodeURIComponent(sessionId || '');
  const refreshUrl = `/claim?session_id=${encSess}&attempt=${Number(nextAttempt) || 1}`;
  const scriptNonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : '';
  const isPending = state === 'pending';
  const metaRefresh = isPending
    ? `<meta http-equiv="refresh" content="3;url=${escapeHtml(refreshUrl)}">`
    : '';
  let bodyHtml = '';
  if (state === 'ready' && lic) {
    const safeKey = escapeHtml(lic.key || '');
    const safeTier = escapeHtml(lic.label || String(lic.tier || 'Membership').toUpperCase());
    const safeExpiry = escapeHtml(lic.expiresAt ? String(lic.expiresAt).slice(0, 10) : 'LIFETIME');
    const trainerHtml = lic.boundScreenName
      ? `<code>@${escapeHtml(lic.boundScreenName)}</code>`
      : lic.screenNameConflict
        ? '<span style="color:#fbbf24">Duplicate ID at checkout — pick a unique Trainer ID in Settings and paste this key</span>'
        : '<span style="color:#94a3b8">Bind on first activation in Android App or Web Vault</span>';
    bodyHtml = `
      <div class="badge ok">✅ SilphScope PvP Membership Unlocked</div>
      <h1>Your Unlock Key is Ready</h1>
      <p class="sub">Copy and save this key before closing this page. You can use it in both the Android app and the Web Replay Vault.</p>
      <div class="meta-grid">
        <div><span class="lbl">Plan</span><div class="val">${safeTier}</div></div>
        <div><span class="lbl">Trainer ID</span><div class="val">${trainerHtml}</div></div>
        <div><span class="lbl">Expires</span><div class="val">${safeExpiry}</div></div>
      </div>
      <div class="key-box">
        <code id="claim-key-value">${safeKey}</code>
        <button id="btn-copy-key" type="button">📋 Copy Unlock Key</button>
      </div>
      <div class="warn">⚠️ <strong>Save this key somewhere safe</strong> before leaving this page. Email claim codes are also supported in the Android app and Web Vault.</div>
      <div class="steps-grid">
        <div class="step-card">
          <h3>📱 Activate in Android App</h3>
          <ol>
            <li>Install or open <strong>SilphScope PvP</strong> (<a href="https://dl.silphscopepvp.com">dl.silphscopepvp.com</a>).</li>
            <li>Go to <strong>Settings → Membership / Cloud DVR Vault</strong>.</li>
            <li>Paste your Unlock Key above and tap <strong>🔑 Verify / Claim</strong>.</li>
          </ol>
        </div>
        <div class="step-card">
          <h3>☁️ Activate in Web Vault &amp; Companion</h3>
          <ol>
            <li>Open <a href="https://dvr.silphscopepvp.com/vault">dvr.silphscopepvp.com/vault</a> or <a href="https://silphscopepvp.com">silphscopepvp.com</a>.</li>
            <li>Click <strong>🔐 Owner Login</strong> and select the <strong>License Key</strong> tab.</li>
            <li>Paste your Unlock Key to unlock your Cloud Replay Vault.</li>
          </ol>
        </div>
      </div>
      <script${scriptNonceAttr}>
        (function () {
          var btn = document.getElementById('btn-copy-key');
          var keyEl = document.getElementById('claim-key-value');
          if (!btn || !keyEl) return;
          btn.addEventListener('click', function () {
            var txt = (keyEl.textContent || '').trim();
            if (!txt) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).then(function () {
                btn.textContent = '✅ Copied!';
                setTimeout(function () { btn.textContent = '📋 Copy Unlock Key'; }, 2200);
              }).catch(function () {
                btn.textContent = 'Select & Copy Key';
              });
            }
          });
        })();
      </script>
    `;
  } else if (state === 'pending') {
    bodyHtml = `
      <div class="badge wait">⏳ Finalizing Your Purchase</div>
      <h1>Finalizing your SilphScope PvP membership…</h1>
      <p class="sub">Waiting for Stripe confirmation (attempt ${Number(nextAttempt) || 1} of 20). This page refreshes automatically every 3 seconds.</p>
      <div class="actions">
        <a class="btn primary" href="${escapeHtml(refreshUrl)}">🔄 Check Now</a>
      </div>
      <script${scriptNonceAttr}>
        setTimeout(function () {
          window.location.replace(${safeJsonForScript(refreshUrl)});
        }, 3000);
      </script>
    `;
  } else if (state === 'timeout') {
    const retryUrl = `/claim?session_id=${encSess}&attempt=1`;
    bodyHtml = `
      <div class="badge warn">⏳ Still Processing</div>
      <h1>Stripe confirmation is taking a moment</h1>
      <p class="sub">Your checkout succeeded, but the webhook has not finished writing your key yet (session <code>${safeSess}</code>). Click Check Again below, or use <strong>Send Claim Code</strong> in the Android app or Web Vault with your checkout email.</p>
      <div class="actions">
        <a class="btn primary" href="${escapeHtml(retryUrl)}">🔄 Check Again</a>
        <a class="btn" href="https://dvr.silphscopepvp.com/vault">☁️ Open Web Vault</a>
      </div>
    `;
  } else if (state === 'rate_limited') {
    bodyHtml = `
      <div class="badge err">⏱️ Too Many Requests</div>
      <h1>Please wait a moment and reload</h1>
      <p class="sub">Rate limit reached for this claim page. Wait about a minute and refresh this URL to view your Unlock Key.</p>
    `;
  } else if (state === 'not_found') {
    bodyHtml = `
      <div class="badge err">❌ License Not Active</div>
      <h1>No active license found for this session</h1>
      <p class="sub">This license may have been revoked, rotated, or expired. Open the <a href="https://dvr.silphscopepvp.com/vault">Web Replay Vault</a> or contact support if you need help.</p>
    `;
  } else {
    bodyHtml = `
      <div class="badge err">⚠️ Invalid Claim Link</div>
      <h1>Missing or Invalid Checkout Session</h1>
      <p class="sub">Open this page directly from your Stripe post-checkout redirect, or open the SilphScope Android app / <a href="https://dvr.silphscopepvp.com/vault">Web Vault</a> and claim using your Unlock Key or emailed 6-digit Claim Code.</p>
      <div class="actions">
        <a class="btn primary" href="https://dvr.silphscopepvp.com/vault">☁️ Go to Replay Vault</a>
        <a class="btn" href="https://silphscopepvp.com">🏠 SilphScope Home</a>
      </div>
    `;
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  ${metaRefresh}
  <title>SilphScope PvP — Claim Membership</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #060b16; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 720px; background: #0b1120; border: 1px solid #1e293b; border-radius: 18px; padding: 28px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6); }
    .badge { display: inline-block; font-size: 12px; font-weight: 800; padding: 6px 12px; border-radius: 999px; margin-bottom: 14px; }
    .badge.ok { background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.45); color: #34d399; }
    .badge.wait { background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.45); color: #38bdf8; }
    .badge.warn { background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.45); color: #fbbf24; }
    .badge.err { background: rgba(244, 63, 94, 0.14); border: 1px solid rgba(244, 63, 94, 0.45); color: #fb7185; }
    h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; }
    .sub { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.55; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .meta-grid > div { background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 10px 12px; }
    .lbl { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; margin-bottom: 4px; font-weight: 700; }
    .val { font-size: 13px; font-weight: 700; color: #e2e8f0; word-break: break-word; }
    .key-box { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: #070d1a; border: 1px solid #fbbf24; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px; }
    .key-box code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 17px; font-weight: 800; color: #fbbf24; word-break: break-all; }
    button, .btn { appearance: none; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-weight: 800; font-size: 13px; padding: 10px 16px; border-radius: 10px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    button:hover, .btn:hover { border-color: #38bdf8; }
    #btn-copy-key, .btn.primary { background: #fbbf24; color: #060b16; border-color: #fbbf24; }
    .warn { background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.35); color: #fde68a; border-radius: 12px; padding: 10px 14px; font-size: 13px; margin-bottom: 16px; }
    .steps-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .step-card { background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 14px 16px; }
    .step-card h3 { margin: 0 0 8px; font-size: 14px; color: #38bdf8; }
    .step-card ol { margin: 0; padding-left: 18px; color: #cbd5e1; font-size: 13px; line-height: 1.6; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    a { color: #38bdf8; }
  </style>
</head>
<body>
  <main class="card">${bodyHtml}</main>
</body>
</html>`;
}

async function hasUserUsedIntroPromo(kv, { screenName = '', email = '', deviceHash = '', githubUserId = '' }) {
  if (!kv) return false;
  const checks = [];
  const cleanEmail = sanitizeEmailKey(email);
  const cleanDev = sanitizeId(deviceHash, '');
  const cleanGh = sanitizeId(githubUserId, '');
  if (screenName) checks.push(kv.get(`promo_used/user/${screenName.toLowerCase()}`, { type: 'text' }));
  if (cleanEmail) checks.push(kv.get(`promo_used/email/${cleanEmail}`, { type: 'text' }));
  if (cleanDev) checks.push(kv.get(`promo_used/dev/${cleanDev.toLowerCase()}`, { type: 'text' }));
  if (cleanGh) checks.push(kv.get(`promo_used/gh/${cleanGh}`, { type: 'text' }));
  const results = await Promise.all(checks);
  return results.some(Boolean);
}

async function markUserIntroPromoUsed(kv, { screenName = '', email = '', deviceHash = '', githubUserId = '', key = '' }) {
  if (!kv) return;
  const cleanEmail = sanitizeEmailKey(email);
  const cleanDev = sanitizeId(deviceHash, '');
  const cleanGh = sanitizeId(githubUserId, '');
  const stamp = JSON.stringify({ usedAt: new Date().toISOString(), key, screenName, email: cleanEmail });
  const puts = [];
  if (screenName) puts.push(kv.put(`promo_used/user/${screenName.toLowerCase()}`, stamp));
  if (cleanEmail) puts.push(kv.put(`promo_used/email/${cleanEmail}`, stamp));
  if (cleanDev) puts.push(kv.put(`promo_used/dev/${cleanDev.toLowerCase()}`, stamp));
  if (cleanGh) puts.push(kv.put(`promo_used/gh/${cleanGh}`, stamp));
  await Promise.all(puts);
}

async function checkScreenNameRegistration(kv, screenName, deviceHash = '', verifiedGitHubUserId = '') {
  if (!kv || !screenName) return { available: false, ownedByCaller: false, record: null };
  const cleanName = sanitizeScreenName(screenName);
  if (!cleanName) return { available: false, ownedByCaller: false, record: null };
  const rawReg = await kv.get(`registered_user/${cleanName.toLowerCase()}`, { type: 'text' });
  const existingLicKey = await kv.get(`user_license/${cleanName}`, { type: 'text' }) ||
    await kv.get(`user_license/${cleanName.toLowerCase()}`, { type: 'text' });
  const lic = existingLicKey ? await loadLicenseByKey(kv, existingLicKey) : null;

  if (!rawReg && !lic) {
    if (cleanName.toLowerCase() === 'sportsfan986') {
      return { available: false, ownedByCaller: false, record: { screenName: 'sportsfan986', reserved: true } };
    }
    return { available: true, ownedByCaller: false, record: null };
  }
  let reg = null;
  try {
    if (rawReg) reg = JSON.parse(rawReg);
  } catch (_) {}

  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const cleanGhId = String(verifiedGitHubUserId || '').trim();

  // Require a non-trivial deviceHash (not a predictable 'web-...' placeholder) when matching device ownership
  const isValidDevToken = cleanDev.length >= 8 && !cleanDev.startsWith('web-');

  const matchesRegDev =
    isValidDevToken && reg && reg.deviceHash && String(reg.deviceHash).toLowerCase() === cleanDev;
  const matchesRegGh =
    cleanGhId && reg && reg.githubUserId && String(reg.githubUserId) === cleanGhId;
  const matchesLicDev =
    isValidDevToken && lic && lic.boundDeviceHash && String(lic.boundDeviceHash).toLowerCase() === cleanDev;
  const matchesLicGh =
    cleanGhId && lic && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId;

  const ownedByCaller = Boolean(matchesRegDev || matchesRegGh || matchesLicDev || matchesLicGh);
  return {
    available: ownedByCaller,
    ownedByCaller,
    record: reg || (lic ? { screenName: lic.boundScreenName, boundKey: lic.key } : null),
  };
}

function generateUnlockKey(tier = 'base', prefix = 'SSPVP') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `${prefix}-${String(tier).toUpperCase().slice(0, 4)}-${randomCharsFromAlphabet(4, chars)}-${randomCharsFromAlphabet(4, chars)}-${randomCharsFromAlphabet(4, chars)}`;
}

function generateShareId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return `r_${randomCharsFromAlphabet(16, chars)}`;
}

async function getGlobalR2Stats(kv) {
  if (!kv) return { totalBytes: 0, totalReplays: 0, updatedAt: new Date().toISOString() };
  try {
    const raw = await kv.get('replays_global_stats.json', { type: 'text' });
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          totalBytes: Math.max(0, Number(parsed.totalBytes) || 0),
          totalReplays: Math.max(0, Number(parsed.totalReplays) || 0),
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch (_) {}
  return { totalBytes: 0, totalReplays: 0, updatedAt: new Date().toISOString() };
}

async function adjustGlobalR2Stats(kv, deltaBytes, deltaReplays) {
  if (!kv) return;
  const stats = await getGlobalR2Stats(kv);
  stats.totalBytes = Math.max(0, stats.totalBytes + (Number(deltaBytes) || 0));
  stats.totalReplays = Math.max(0, stats.totalReplays + (Number(deltaReplays) || 0));
  stats.updatedAt = new Date().toISOString();
  await kv.put('replays_global_stats.json', JSON.stringify(stats, null, 2));
  return stats;
}

async function loadLicenseByKey(kv, rawKey) {
  if (!kv || !rawKey) return null;
  const cleanKey = String(rawKey).trim().toUpperCase();
  if (!cleanKey) return null;
  try {
    const raw = await kv.get(`licenses/${cleanKey}`, { type: 'text' });
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

async function updateLicensesManifest(kv, newOrUpdatedLic) {
  if (!kv || !newOrUpdatedLic || !newOrUpdatedLic.key) return;
  try {
    const raw = await kv.get('licenses_manifest.json', { type: 'text' });
    let list = [];
    if (raw) {
      try { list = JSON.parse(raw); } catch (_) {}
    }
    if (!Array.isArray(list)) list = [];
    const idx = list.findIndex((k) => k && k.key === newOrUpdatedLic.key);
    if (idx >= 0) {
      list[idx] = newOrUpdatedLic;
    } else {
      list.push(newOrUpdatedLic);
    }
    await kv.put('licenses_manifest.json', JSON.stringify(list, null, 2));
  } catch (_) {}
}

async function saveLicenseRecord(kv, lic) {
  if (!kv || !lic || !lic.key) return;
  const cleanKey = String(lic.key).trim().toUpperCase();
  lic.key = cleanKey;
  await kv.put(`licenses/${cleanKey}`, JSON.stringify(lic, null, 2));
  if (lic.boundScreenName && !lic.screenNameConflict) {
    await kv.put(`user_license/${lic.boundScreenName}`, cleanKey);
    await kv.put(`user_license/${lic.boundScreenName.toLowerCase()}`, cleanKey);
  }
  if (lic.boundGitHubUsername) {
    await kv.put(`gh_license/${String(lic.boundGitHubUsername).toLowerCase()}`, cleanKey);
  }
  if (lic.boundGitHubUserId) {
    await kv.put(`gh_id_license/${String(lic.boundGitHubUserId).trim()}`, cleanKey);
  }
  if (lic.supporterEmail) {
    const cleanEmail = sanitizeEmailKey(lic.supporterEmail);
    if (cleanEmail) {
      await kv.put(`email_license/${cleanEmail}`, cleanKey);
    }
  }
  await updateLicensesManifest(kv, lic);
}

const GITHUB_OAUTH_CLIENT_ID = '178c6fc778ccc68e1d6a';
const PBKDF2_ITERATIONS = 100000;

async function hashUserPassword(env, password, salt) {
  const secret = getPasswordPepperSecret(env);
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${secret}:${String(password || '')}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`sspvp_pw_v2:${salt}`),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  const hex = Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pbkdf2_${PBKDF2_ITERATIONS}$${hex}`;
}

async function hashLegacyHmacPassword(env, password, salt) {
  const secret = String(env.ADMIN_API_KEY || '').trim();
  if (!secret) return '';
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${secret}:${salt}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(String(password || '')));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyUserPassword(env, password, salt, storedHash) {
  if (!storedHash || !salt) return { valid: false, needsUpgrade: false };
  if (storedHash.startsWith('pbkdf2_')) {
    const computed = await hashUserPassword(env, password, salt);
    return { valid: timingSafeEqualStr(computed, storedHash), needsUpgrade: false };
  }
  const legacyHash = await hashLegacyHmacPassword(env, password, salt);
  if (legacyHash && timingSafeEqualStr(legacyHash, storedHash)) {
    return { valid: true, needsUpgrade: true };
  }
  return { valid: false, needsUpgrade: false };
}

async function recordFailedPasswordAttempt(kv, lowerUser) {
  if (!kv || !lowerUser) return { lockedOut: false, count: 0 };
  const slot = Math.floor(Date.now() / 900000);
  const failKey = `pw_fail/${lowerUser}/${slot}`;
  try {
    const raw = await kv.get(failKey, { type: 'text' });
    const count = (Number(raw) || 0) + 1;
    await kv.put(failKey, String(count), { expirationTtl: 930 });
    if (count >= 8) {
      await kv.put(`pw_lockout/${lowerUser}`, new Date().toISOString(), { expirationTtl: 900 });
      return { lockedOut: true, count };
    }
    return { lockedOut: false, count };
  } catch (_) {
    return { lockedOut: false, count: 0 };
  }
}

const USER_AUTH_MEM_CACHE = new Map();
const SYNC_MEM_RATE_LIMIT = new Map();

function checkMemoryRateLimit(bucketName, subjectKey, maxHits = 90, windowSec = 600) {
  const now = Date.now();
  const slot = Math.floor(now / (windowSec * 1000));
  const k = `${bucketName}:${String(subjectKey || 'anon').toLowerCase().slice(0, 80)}:${slot}`;
  if (SYNC_MEM_RATE_LIMIT.size > 4000) {
    SYNC_MEM_RATE_LIMIT.clear();
  }
  const count = (SYNC_MEM_RATE_LIMIT.get(k) || 0) + 1;
  SYNC_MEM_RATE_LIMIT.set(k, count);
  return { allowed: count <= maxHits, remaining: Math.max(0, maxHits - count) };
}

async function loadUserAuthRecord(kv, screenName) {
  if (!kv || !screenName) return null;
  const clean = sanitizeScreenName(screenName).toLowerCase();
  if (!clean) return null;
  const now = Date.now();
  const cached = USER_AUTH_MEM_CACHE.get(clean);
  if (cached && cached.expiresAt > now) {
    return cached.value ? { ...cached.value } : null;
  }
  try {
    const raw = await kv.get(`user_auth/${clean}`, { type: 'text' });
    const parsed = raw ? JSON.parse(raw) : null;
    if (USER_AUTH_MEM_CACHE.size > 2000) USER_AUTH_MEM_CACHE.clear();
    USER_AUTH_MEM_CACHE.set(clean, { value: parsed, expiresAt: now + 60000 });
    return parsed ? { ...parsed } : null;
  } catch (_) {}
  return null;
}

async function saveUserAuthRecord(kv, screenName, authObj) {
  if (!kv || !screenName || !authObj) return;
  const clean = sanitizeScreenName(screenName);
  authObj.screenName = clean;
  authObj.updatedAt = new Date().toISOString();
  await kv.put(`user_auth/${clean.toLowerCase()}`, JSON.stringify(authObj, null, 2));
  USER_AUTH_MEM_CACHE.set(clean.toLowerCase(), {
    value: { ...authObj },
    expiresAt: Date.now() + 60000,
  });
  if (authObj.githubUsername) {
    await kv.put(`gh_user_map/${String(authObj.githubUsername).toLowerCase()}`, clean);
  }
  if (authObj.githubUserId) {
    await kv.put(`gh_id_map/${String(authObj.githubUserId).trim()}`, clean);
  }
}

async function createVaultSessionToken(env, screenName, tier = 'free', ttlDays = 365, sessionEpoch = 1) {
  const cleanName = sanitizeScreenName(screenName);
  const cleanTier = String(tier || 'free').toLowerCase();
  const epoch = Math.max(1, Number(sessionEpoch) || 1);
  const expiresMs = Date.now() + ttlDays * 86400000;
  const payload = `${cleanName}.${cleanTier}.${expiresMs}.${epoch}`;
  const secret = getSessionHmacSecret(env);
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const sigHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${payload}.${sigHex}`;
}

async function verifyVaultSessionToken(env, token, kv = null) {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.trim().split('.');
  if (parts.length !== 4 && parts.length !== 5) return { valid: false };
  const isV2 = parts.length === 5;
  const screenName = parts[0];
  const tier = parts[1];
  const expiresStr = parts[2];
  const epochStr = isV2 ? parts[3] : '1';
  const sigHex = isV2 ? parts[4] : parts[3];

  const expiresMs = Number(expiresStr) || 0;
  if (expiresMs < Date.now()) return { valid: false, expired: true };
  const payload = isV2
    ? `${screenName}.${tier}.${expiresStr}.${epochStr}`
    : `${screenName}.${tier}.${expiresStr}`;
  let secret;
  try {
    secret = isV2
      ? getSessionHmacSecret(env)
      : `${String(env.ADMIN_API_KEY || '').trim()}:vault_session_v1`;
  } catch (_) {
    return { valid: false };
  }
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (!timingSafeEqualStr(expectedHex, sigHex.toLowerCase())) return { valid: false };

  if (kv) {
    const authRec = await loadUserAuthRecord(kv, screenName);
    const requiredEpoch = Number(authRec && authRec.sessionEpoch) || 1;
    if ((Number(epochStr) || 1) < requiredEpoch) {
      return { valid: false, expired: true };
    }
  }
  return { valid: true, screenName, tier, expiresMs, sessionEpoch: Number(epochStr) || 1 };
}

function extractCookieSessionToken(request) {
  try {
    const cookieHdr = request.headers.get('Cookie') || '';
    const pair = cookieHdr
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith('sspvp_vault_session='));
    return pair ? decodeURIComponent(pair.slice('sspvp_vault_session='.length)).trim() : '';
  } catch (_) {
    return '';
  }
}

function extractAllCookieSessionTokens(request) {
  try {
    const cookieHdr = request.headers.get('Cookie') || '';
    const out = [];
    const seen = new Set();
    for (const rawPart of cookieHdr.split(';')) {
      const p = rawPart.trim();
      if (!p.startsWith('sspvp_vault_session=')) continue;
      const tok = decodeURIComponent(p.slice('sspvp_vault_session='.length)).trim();
      if (tok && !seen.has(tok)) {
        seen.add(tok);
        out.push(tok);
      }
    }
    return out;
  } catch (_) {
    return [];
  }
}

function sanitizeReplayAnnotationText(raw, maxLen = 200) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

async function signReplayReviewToken(env, shareId, expiresMs) {
  const cleanShareId = sanitizeId(shareId, '');
  const expMs = Math.max(Date.now() + 60000, Math.round(Number(expiresMs) || 0));
  if (!cleanShareId) throw new Error('Invalid shareId for review token');
  const payload = `rev1.${cleanShareId}.${expMs}`;
  const secret = getSessionHmacSecret(env);
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const sigHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${expMs}.${sigHex}`;
}

async function verifyReplayReviewToken(env, shareId, rawToken) {
  const cleanShareId = sanitizeId(shareId, '');
  if (!cleanShareId || !rawToken || typeof rawToken !== 'string') return { valid: false };
  const parts = rawToken.trim().split('.');
  if (parts.length !== 2) return { valid: false };
  const expMs = Number(parts[0]) || 0;
  const sigHex = parts[1].trim().toLowerCase();
  if (expMs < Date.now() || !/^[0-9a-f]{64}$/.test(sigHex)) {
    return { valid: false, expired: expMs > 0 && expMs < Date.now() };
  }
  const payload = `rev1.${cleanShareId}.${expMs}`;
  let secret;
  try {
    secret = getSessionHmacSecret(env);
  } catch (_) {
    return { valid: false };
  }
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (!timingSafeEqualStr(expectedHex, sigHex)) return { valid: false };
  return { valid: true, expiresMs: expMs };
}

async function loadReplayCustomAnnotations(kv, shareId) {
  if (!kv || !shareId) return [];
  const cleanId = sanitizeId(shareId, '');
  if (!cleanId) return [];
  try {
    const raw = await kv.get(`replay_annotations/${cleanId}`, { type: 'text' });
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

async function saveReplayCustomAnnotations(kv, shareId, list) {
  if (!kv || !shareId) return [];
  const cleanId = sanitizeId(shareId, '');
  if (!cleanId) return [];
  const cleanList = (Array.isArray(list) ? list : [])
    .slice(-20)
    .sort((a, b) => (Number(a?.tSec) || 0) - (Number(b?.tSec) || 0));
  await kv.put(`replay_annotations/${cleanId}`, JSON.stringify(cleanList));
  return cleanList;
}

async function verifyGitHubTokenIdentity(githubToken) {
  if (!githubToken || typeof githubToken !== 'string') return { ok: false, error: 'Missing GitHub token.' };
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${githubToken.trim()}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SilphScope-PvP-Worker/7.0',
      },
    });
    if (!res.ok) {
      return { ok: false, error: `GitHub token verification failed (HTTP ${res.status}).` };
    }
    const data = await res.json();
    if (!data || !data.login || !data.id) {
      return { ok: false, error: 'Invalid GitHub user profile response.' };
    }
    return {
      ok: true,
      githubUsername: String(data.login).trim(),
      githubUserId: String(data.id).trim(),
      avatarUrl: String(data.avatar_url || ''),
    };
  } catch (e) {
    return { ok: false, error: `GitHub API error: ${e.message}` };
  }
}

async function loadLicenseByGitHubFallback(kv, githubUsername, githubUserId) {
  if (!kv) return null;
  const cleanLogin = String(githubUsername || '').trim();
  const cleanId = String(githubUserId || '').trim();
  try {
    const rawManifest = await kv.get('licenses_manifest.json', { type: 'text' });
    if (rawManifest) {
      const list = JSON.parse(rawManifest);
      if (Array.isArray(list)) {
        const matchedLic = list.find(
          (k) =>
            k &&
            !k.revoked &&
            ((cleanId && k.boundGitHubUserId && String(k.boundGitHubUserId) === cleanId) ||
              (cleanLogin &&
                k.boundGitHubUsername &&
                String(k.boundGitHubUsername).toLowerCase() === cleanLogin.toLowerCase()))
        );
        if (matchedLic) {
          await saveLicenseRecord(kv, matchedLic);
          return matchedLic;
        }
      }
    }
  } catch (_) {}
  return null;
}

async function resolveScreenNameFromGitHub(kv, githubUsername, githubUserId, preferredScreenName = '') {
  const cleanLogin = String(githubUsername || '').trim();
  const cleanId = String(githubUserId || '').trim();
  const cleanPref = preferredScreenName ? sanitizeScreenName(preferredScreenName) : '';
  if (!kv) return cleanPref || sanitizeScreenName(cleanLogin);

  if (cleanId) {
    const licKeyById = await kv.get(`gh_id_license/${cleanId}`, { type: 'text' });
    if (licKeyById) {
      const lic = await loadLicenseByKey(kv, licKeyById);
      if (lic && lic.boundScreenName) return lic.boundScreenName;
    }
    const mappedById = await kv.get(`gh_id_map/${cleanId}`, { type: 'text' });
    if (mappedById) return mappedById;
  }
  if (cleanLogin) {
    const licKeyByLogin = await kv.get(`gh_license/${cleanLogin.toLowerCase()}`, { type: 'text' });
    if (licKeyByLogin) {
      const lic = await loadLicenseByKey(kv, licKeyByLogin);
      if (lic && lic.boundScreenName) return lic.boundScreenName;
    }
    const mappedByLogin = await kv.get(`gh_user_map/${cleanLogin.toLowerCase()}`, { type: 'text' });
    if (mappedByLogin) return mappedByLogin;
  }

  // Fallback scan of licenses_manifest.json if secondary KV index keys were missing or out of sync, and self-heal them!
  try {
    const rawManifest = await kv.get('licenses_manifest.json', { type: 'text' });
    if (rawManifest) {
      const list = JSON.parse(rawManifest);
      if (Array.isArray(list)) {
        const matchedLic = list.find(
          (k) =>
            k &&
            !k.revoked &&
            k.boundScreenName &&
            ((cleanId && k.boundGitHubUserId && String(k.boundGitHubUserId) === cleanId) ||
              (cleanLogin &&
                k.boundGitHubUsername &&
                String(k.boundGitHubUsername).toLowerCase() === cleanLogin.toLowerCase()))
        );
        if (matchedLic) {
          await saveLicenseRecord(kv, matchedLic);
          return matchedLic.boundScreenName;
        }
      }
    }
  } catch (_) {}

  return cleanPref || sanitizeScreenName(cleanLogin);
}

async function resolveUserLicense(
  env,
  kv,
  screenName,
  providedKey = '',
  githubUsername = '',
  githubUserId = '',
  deviceHash = '',
  claimEmail = '',
  options = {}
) {
  const isServerVerifiedGh = Boolean(options && options.isServerVerifiedGh);
  const revealFullKey = Boolean(options && options.revealFullKey);
  if (!kv) {
    const sig = await signLicensePayloadHmac(env, screenName, 'free', null, false);
    return { ...TIER_PRESETS.free, active: false, key: '', everPaid: false, signature: sig };
  }
  let lic = null;
  let emailClaimRejectedError = '';
  const cleanProvided = String(providedKey || '').trim().toUpperCase();
  const cleanGhUser = isServerVerifiedGh ? String(githubUsername || '').trim().toLowerCase() : '';
  const cleanGhId = isServerVerifiedGh ? String(githubUserId || '').trim() : '';
  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const isValidDevToken = cleanDev.length >= 8 && !cleanDev.startsWith('web-');
  const cleanEmail = sanitizeEmailKey(claimEmail);

  // 1. Explicit Unlock Key provided
  if (cleanProvided) {
    lic = await loadLicenseByKey(kv, cleanProvided);
    if (!lic) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: 'Invalid Unlock Key. Check the key and try again.',
      };
    }
  } else {
    // 2. Anti-Spoofing: NEVER look up by screenName alone or unverified GitHub headers when providedKey is blank!
    // Only allow lookup by server-verified GitHub identity OR pre-registered same-device/GitHub Checkout Email claim.
    if (isServerVerifiedGh && cleanGhId) {
      const ghIdKey = await kv.get(`gh_id_license/${cleanGhId}`, { type: 'text' });
      if (ghIdKey) {
        lic = await loadLicenseByKey(kv, ghIdKey);
      }
    }
    if (!lic && isServerVerifiedGh && cleanGhUser) {
      const ghMappedKey = await kv.get(`gh_license/${cleanGhUser}`, { type: 'text' });
      if (ghMappedKey) {
        lic = await loadLicenseByKey(kv, ghMappedKey);
      }
    }
    if (!lic && isServerVerifiedGh && (cleanGhId || cleanGhUser)) {
      lic = await loadLicenseByGitHubFallback(kv, cleanGhUser, cleanGhId);
    }
    if (!lic && cleanEmail) {
      const emailMappedKey = await kv.get(`email_license/${cleanEmail}`, { type: 'text' });
      if (emailMappedKey) {
        const candidate = await loadLicenseByKey(kv, emailMappedKey);
        if (candidate && !candidate.revoked && !candidate.activatedAt) {
          const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
          const isPreRegisteredSameIdOwner = Boolean(
            screenName &&
              candidate.boundScreenName &&
              !candidate.screenNameConflict &&
              candidate.boundScreenName.toLowerCase() === String(screenName).toLowerCase() &&
              chk.ownedByCaller
          );
          const hasEmailProvider = Boolean(String(env.RESEND_API_KEY || '').trim());
          const isInterimBmcFallback = Boolean(
            !hasEmailProvider &&
              candidate.source === 'bmc_webhook' &&
              (!candidate.boundScreenName ||
                candidate.boundScreenName.toLowerCase() === String(screenName || '').toLowerCase() ||
                (candidate.screenNameConflict && chk.available))
          );
          if (isPreRegisteredSameIdOwner || isInterimBmcFallback) {
            candidate.boundScreenName = screenName;
            candidate.screenNameConflict = false;
            lic = candidate;
          } else {
            emailClaimRejectedError = hasEmailProvider
              ? 'Enter the Unlock Key from your checkout confirmation page, or tap Send Claim Code to verify by email.'
              : 'Enter the Unlock Key from your Stripe checkout confirmation page (or request an emailed claim code).';
          }
        }
      }
    }
    // 3. Also allow lookup if screenName is bound AND caller proves ownership via boundDeviceHash or server-verified boundGitHubUserId
    if (!lic && screenName && (isValidDevToken || cleanGhId)) {
      const mappedKey =
        (await kv.get(`user_license/${screenName}`, { type: 'text' })) ||
        (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' }));
      if (mappedKey) {
        const candidate = await loadLicenseByKey(kv, mappedKey);
        if (
          candidate &&
          ((isValidDevToken &&
            candidate.boundDeviceHash &&
            String(candidate.boundDeviceHash).toLowerCase() === cleanDev) ||
            (cleanGhId &&
              candidate.boundGitHubUserId &&
              String(candidate.boundGitHubUserId) === cleanGhId))
        ) {
          lic = candidate;
        }
      }
    }
  }

  if (!lic) {
    const sig = await signLicensePayloadHmac(env, screenName, 'free', null, false);
    return {
      ...TIER_PRESETS.free,
      active: false,
      key: '',
      everPaid: false,
      signature: sig,
      ...(emailClaimRejectedError ? { error: emailClaimRejectedError } : {}),
    };
  }

  if (lic.revoked) {
    // Seamless key rotation: if this key was rotated (`lic.rotatedTo`) AND the caller is the verified bound owner
    // (same GitHub account or same bound deviceHash), transparently migrate them to the new rotated key!
    const isVerifiedBoundOwner =
      (isServerVerifiedGh &&
        ((cleanGhId && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId) ||
          (cleanGhUser &&
            lic.boundGitHubUsername &&
            String(lic.boundGitHubUsername).toLowerCase() === cleanGhUser))) ||
      (isValidDevToken &&
        lic.boundDeviceHash &&
        String(lic.boundDeviceHash).toLowerCase() === cleanDev) ||
      Boolean(
        screenName &&
          lic.boundScreenName &&
          String(lic.boundScreenName).toLowerCase() === String(screenName).toLowerCase()
      );
    if (lic.rotatedTo && isVerifiedBoundOwner) {
      const rotatedLic = await loadLicenseByKey(kv, lic.rotatedTo);
      if (rotatedLic && !rotatedLic.revoked) {
        lic = rotatedLic;
      }
    }
    if (lic.revoked) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: 'This Unlock Key has been revoked.',
      };
    }
  }

  const isSameGhOwner =
    isServerVerifiedGh &&
    ((cleanGhId && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId) ||
      (cleanGhUser && lic.boundGitHubUsername && String(lic.boundGitHubUsername).toLowerCase() === cleanGhUser));
  const isSameEmailOwner =
    Boolean(cleanProvided) &&
    cleanEmail &&
    lic.supporterEmail &&
    sanitizeEmailKey(lic.supporterEmail) === cleanEmail;
  const isSameDeviceOwner =
    isValidDevToken && lic.boundDeviceHash && String(lic.boundDeviceHash).toLowerCase() === cleanDev;

  if (
    lic.boundGitHubUsername &&
    cleanGhUser &&
    String(lic.boundGitHubUsername).toLowerCase() !== cleanGhUser &&
    (!cleanGhId || !lic.boundGitHubUserId || String(lic.boundGitHubUserId) !== cleanGhId) &&
    !isSameEmailOwner
  ) {
    return {
      ...TIER_PRESETS.free,
      active: false,
      key: '',
      everPaid: false,
      error: `This Unlock Key is bound to another GitHub account (@${lic.boundGitHubUsername}).`,
    };
  }

  if (
    !isSameGhOwner &&
    !isSameEmailOwner &&
    !isSameDeviceOwner &&
    lic.boundScreenName &&
    screenName &&
    lic.boundScreenName.toLowerCase() !== screenName.toLowerCase()
  ) {
    // Allow if the key had a screenNameConflict and the user is supplying the key to claim a new available screenName
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (cleanProvided && lic.screenNameConflict && chk.available) {
      lic.boundScreenName = screenName;
      lic.screenNameConflict = false;
    } else {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: `This Unlock Key is already bound to another Trainer ID (@${lic.boundScreenName}). Enter your Unlock Key + Checkout Email if resolving a duplicate name.`,
      };
    }
  }

  // If the key's boundScreenName had a conflict at checkout, require the user to pick an available screenName before binding
  if (lic.screenNameConflict && screenName) {
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (!chk.available) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: cleanProvided ? lic.key : '',
        screenNameConflict: true,
        error: `Trainer ID '@${screenName}' is already registered by another device. Please change your Trainer ID in Settings to a unique name and tap Verify again.`,
      };
    }
    lic.boundScreenName = screenName;
    lic.screenNameConflict = false;
  }

  let updatedBinding = false;
  const wasNeverActivated = !lic.activatedAt;
  const callerProvedKeyOrGh = Boolean(cleanProvided || isSameGhOwner || wasNeverActivated);
  const isCompLic = String(lic.tier || '').toLowerCase() === 'comp' || Boolean(lic.isComp);

  if (screenName && !lic.boundScreenName && callerProvedKeyOrGh) {
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (!chk.available) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: cleanProvided ? lic.key : '',
        screenNameConflict: true,
        error: `Trainer ID '@${screenName}' is already taken by another player. Choose a unique Trainer ID first.`,
      };
    }
    lic.boundScreenName = screenName;
    lic.activatedAt = lic.activatedAt || new Date().toISOString();
    updatedBinding = true;
  }
  if (!lic.activatedAt && callerProvedKeyOrGh) {
    lic.activatedAt = new Date().toISOString();
    updatedBinding = true;
  }
  if (isCompLic && !lic.expiresAt && Number(lic.durationDays) > 0 && callerProvedKeyOrGh) {
    lic.expiresAt = new Date(Date.now() + Number(lic.durationDays) * 86400000).toISOString();
    updatedBinding = true;
  }
  if (isServerVerifiedGh && cleanGhUser && !lic.boundGitHubUsername && callerProvedKeyOrGh) {
    lic.boundGitHubUsername = cleanGhUser;
    updatedBinding = true;
  }
  if (isServerVerifiedGh && cleanGhId && !lic.boundGitHubUserId && callerProvedKeyOrGh) {
    lic.boundGitHubUserId = cleanGhId;
    updatedBinding = true;
  }
  if (isValidDevToken && !lic.boundDeviceHash && callerProvedKeyOrGh) {
    lic.boundDeviceHash = cleanDev;
    updatedBinding = true;
  }
  if (isCompLic) {
    if (lic.everPaid) {
      lic.everPaid = false;
      updatedBinding = true;
    }
  } else if (!lic.everPaid) {
    lic.everPaid = true;
    updatedBinding = true;
  }

  if (updatedBinding) {
    lic.lastActivatedAt = new Date().toISOString();
    await saveLicenseRecord(kv, lic);
    if (screenName && lic.boundScreenName && lic.boundScreenName.toLowerCase() === screenName.toLowerCase()) {
      await kv.put(
        `registered_user/${screenName.toLowerCase()}`,
        JSON.stringify({
          screenName,
          deviceHash: (isValidDevToken ? cleanDev : '') || lic.boundDeviceHash || '',
          githubUserId: cleanGhId || lic.boundGitHubUserId || '',
          boundKey: lic.key,
          registeredAt: new Date().toISOString(),
        })
      );
    }

    // Send Telegram notification upon membership activation or new device/GitHub binding
    try {
      const actTier = isCompLic ? 'comp' : lic.tier === 'base' ? 'supporter' : lic.tier || 'supporter';
      const actPreset = TIER_PRESETS[actTier] || TIER_PRESETS.supporter;
      const actUser = lic.boundScreenName || screenName || 'Unknown';
      const actHeader = wasNeverActivated
        ? isCompLic
          ? '🎁 <b>Comp DVR Key Activated!</b>'
          : '✅ <b>Membership Activated!</b>'
        : isCompLic
          ? '🔗 <b>Comp DVR Key Linked to Device / Account!</b>'
          : '🔗 <b>Membership Linked to New Device / Account!</b>';
      const actTierLine = isCompLic
        ? `🎁 <b>Comp Tier (Non-Paid):</b> <code>${escapeHtml(lic.label || actPreset.label)} (COMP)</code>`
        : `🏅 <b>Paid Tier:</b> <code>${escapeHtml(actPreset.label)} (${actTier.toUpperCase()})</code>`;
      await sendTelegramMessage(
        env,
        `${actHeader}\n` +
          `👤 <b>Trainer ID:</b> <code>@${escapeHtml(actUser)}</code>\n` +
          `${actTierLine}\n` +
          `🔑 <b>Unlock Key:</b> <code>${escapeHtml(maskSecretKey(lic.key))}</code>\n` +
          (lic.boundGitHubUsername
            ? `🐙 <b>GitHub:</b> <code>@${escapeHtml(lic.boundGitHubUsername)}</code>\n`
            : '') +
          `⏳ <b>Expires:</b> <code>${escapeHtml(lic.expiresAt ? lic.expiresAt.slice(0, 10) : isCompLic ? `${Number(lic.durationDays) || 30}d from activation` : 'LIFETIME')}</code>\n` +
          `☁️ <b>Vault:</b> https://dvr.silphscopepvp.com/vault?user=${encodeURIComponent(actUser)}`
      );
    } catch (_) {}
  }

  const exposedKey =
    cleanProvided || revealFullKey || isSameGhOwner || isSameDeviceOwner ? lic.key : '';

  // Check expiration:
  // - Comp DVR keys drop cleanly back to Free (NEVER graduate to Alumni/Supporter, everPaid=false).
  // - Pro/VIP subscriptions graduate to Lifetime Supporter (Alumni) instead of Free.
  const isExpired = Boolean(lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now());
  if (isExpired && isCompLic) {
    const sig = await signLicensePayloadHmac(env, lic.boundScreenName || screenName, 'free', null, false);
    return {
      ...TIER_PRESETS.free,
      tier: 'free',
      label: TIER_PRESETS.free.label,
      key: '',
      active: false,
      everPaid: false,
      isComp: false,
      expired: true,
      expiredFromTier: 'comp',
      expiresAt: lic.expiresAt,
      boundScreenName: lic.boundScreenName || screenName || '',
      signature: sig,
    };
  }
  if (isExpired && lic.tier !== 'supporter' && lic.tier !== 'base') {
    const alumniPreset = TIER_PRESETS.supporter;
    const sig = await signLicensePayloadHmac(env, lic.boundScreenName || screenName, 'supporter', null, true);
    return {
      ...alumniPreset,
      tier: 'supporter',
      label: alumniPreset.label,
      key: exposedKey,
      active: true,
      everPaid: true,
      alumniFromTier: lic.tier,
      expired: true,
      expiresAt: lic.expiresAt,
      boundScreenName: lic.boundScreenName || screenName || '',
      signature: sig,
    };
  }

  const normalizedTier = isCompLic ? 'comp' : lic.tier === 'base' ? 'supporter' : lic.tier || 'supporter';
  const preset = TIER_PRESETS[normalizedTier] || TIER_PRESETS.supporter;
  const effectiveEverPaid = isCompLic ? false : true;
  const sig = await signLicensePayloadHmac(
    env,
    lic.boundScreenName || screenName,
    preset.tier,
    lic.expiresAt || null,
    effectiveEverPaid
  );

  return {
    ...preset,
    tier: preset.tier,
    label: lic.label || preset.label,
    key: exposedKey,
    active: true,
    everPaid: effectiveEverPaid,
    isComp: isCompLic,
    boundScreenName: lic.boundScreenName || screenName || '',
    maxLocalBattles: Number(lic.maxLocalBattles ?? preset.maxLocalBattles),
    maxLocalPinnedBattles: Number(lic.maxLocalPinnedBattles ?? preset.maxLocalPinnedBattles ?? 2),
    maxRollingBattles: Number(lic.maxRollingBattles ?? preset.maxRollingBattles),
    maxPinnedBattles: isCompLic ? 0 : Number(lic.maxPinnedBattles ?? preset.maxPinnedBattles),
    retentionDays: Number(lic.retentionDays ?? preset.retentionDays),
    pinnedRetentionDays: isCompLic ? 0 : Number(lic.pinnedRetentionDays ?? preset.pinnedRetentionDays ?? 365),
    maxStorageMb: Number(lic.maxStorageMb ?? preset.maxStorageMb),
    expiresAt: lic.expiresAt || null,
    signature: sig,
  };
}

function normalizeVaultSettings(rawSettings) {
  const s = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const rawVis = String(s.publicVisibility || 'public_only').toLowerCase().trim();
  let vis = rawVis;
  if (rawVis === 'private' || rawVis === 'no_videos') {
    vis = 'none';
  } else if (rawVis === 'starred_and_private' || rawVis === 'starred_plus_private') {
    vis = 'starred_and_public';
  }
  const allowed = ['public_only', 'starred_only', 'starred_and_public', 'all', 'none'];
  return {
    publicVisibility: allowed.includes(vis) ? vis : 'public_only',
    hideNamesPublic: Boolean(s.hideNamesPublic),
  };
}

async function loadUserReplayIndex(kv, screenName) {
  const defaultObj = {
    screenName,
    settings: normalizeVaultSettings(null),
    items: [],
  };
  if (!kv || !screenName) return defaultObj;
  try {
    let raw = await kv.get(`replay_index/${screenName}`, { type: 'text' });
    if (!raw && screenName !== screenName.toLowerCase()) {
      raw = await kv.get(`replay_index/${screenName.toLowerCase()}`, { type: 'text' });
    }
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        parsed.settings = normalizeVaultSettings(parsed.settings);
        return parsed;
      }
    }
  } catch (_) {}
  return defaultObj;
}

async function saveUserReplayIndex(kv, screenName, indexObj) {
  if (!kv || !screenName) return;
  indexObj.settings = normalizeVaultSettings(indexObj.settings);
  indexObj.updatedAt = new Date().toISOString();
  await kv.put(`replay_index/${screenName}`, JSON.stringify(indexObj, null, 2));
  if (screenName !== screenName.toLowerCase()) {
    await kv.put(`replay_index/${screenName.toLowerCase()}`, JSON.stringify(indexObj, null, 2));
  }
}

async function authenticateVaultOwner(request, env, kv, targetScreenName, body = {}) {
  const sessionToken = String(
    body.sessionToken || request.headers.get('X-Vault-Session') || extractCookieSessionToken(request) || ''
  ).trim();
  const unlockKey = String(
    body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || ''
  ).trim();
  const password = String(
    body.password || request.headers.get('X-Vault-Password') || ''
  ).trim();
  const githubToken = String(
    body.githubToken || request.headers.get('X-GitHub-Token') || ''
  ).trim();
  const pendingGhLinkToken = String(
    body.pendingGhLinkToken || request.headers.get('X-GitHub-Link-Token') || ''
  ).trim();
  const claimEmail = String(
    body.claimEmail || body.email || request.headers.get('X-Claim-Email') || ''
  ).trim();
  const devHash = String(
    body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
  ).trim();

  let screenName = targetScreenName ? sanitizeScreenName(targetScreenName) : '';

  // 1. Check Session Token (`X-Vault-Session` or `sspvp_vault_session` cookie)
  const sessionCandidates = sessionToken ? [sessionToken] : extractAllCookieSessionTokens(request);
  for (const candTok of sessionCandidates) {
    const ver = await verifyVaultSessionToken(env, candTok, kv);
    if (
      ver.valid &&
      (!screenName || screenName === 'anonymous' || ver.screenName.toLowerCase() === screenName.toLowerCase())
    ) {
      const resolvedUser = ver.screenName;
      const authRec = await loadUserAuthRecord(kv, resolvedUser);
      let mappedKey =
        (kv && (await kv.get(`user_license/${resolvedUser}`, { type: 'text' }))) ||
        (kv && (await kv.get(`user_license/${resolvedUser.toLowerCase()}`, { type: 'text' }))) ||
        '';
      if (!mappedKey && kv && authRec) {
        mappedKey =
          authRec.boundKey ||
          (authRec.githubUserId ? (await kv.get(`gh_id_license/${authRec.githubUserId}`, { type: 'text' })) : '') ||
          (authRec.githubUsername ? (await kv.get(`gh_license/${String(authRec.githubUsername).toLowerCase()}`, { type: 'text' })) : '') ||
          '';
      }
      let licInfo = await resolveUserLicense(
        env,
        kv,
        resolvedUser,
        mappedKey,
        authRec ? authRec.githubUsername : '',
        authRec ? authRec.githubUserId : '',
        devHash,
        '',
        { isServerVerifiedGh: Boolean(authRec && (authRec.githubUsername || authRec.githubUserId)), revealFullKey: false }
      );
      if (String(licInfo.tier || 'free').toLowerCase() === 'free') {
        const isFounder = isFounderAuthOrLicense(authRec, licInfo);
        const tokTier = String(ver.tier || '').toLowerCase();
        if (isFounder) {
          licInfo = { ...TIER_PRESETS.vip, active: true, everPaid: true, isFounder: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
        } else if (!mappedKey && (tokTier === 'vip' || tokTier === 'pro' || tokTier === 'supporter' || tokTier === 'comp')) {
          licInfo = { ...(TIER_PRESETS[tokTier] || TIER_PRESETS.free), active: tokTier !== 'free', everPaid: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
        }
      }
      return {
        isOwner: true,
        authMethod: 'session',
        screenName: resolvedUser,
        licenseInfo: licInfo,
        authRecord: authRec,
        sessionToken: candTok,
        verifiedSession: ver,
      };
    }
  }

  // 2. Check GitHub OAuth Token (`X-GitHub-Token`, `body.githubToken`, or server-side `pendingGhLinkToken`)
  let verifiedGh = null;
  if (pendingGhLinkToken && kv) {
    try {
      const rawPending = await kv.get(`gh_pending_link/${sanitizeId(pendingGhLinkToken)}`, { type: 'text' });
      if (rawPending) {
        const parsedPending = JSON.parse(rawPending);
        if (parsedPending && parsedPending.githubUserId && parsedPending.githubUsername) {
          verifiedGh = {
            ok: true,
            githubUsername: String(parsedPending.githubUsername).trim(),
            githubUserId: String(parsedPending.githubUserId).trim(),
          };
        }
      }
    } catch (_) {}
  } else if (githubToken) {
    const ghRes = await verifyGitHubTokenIdentity(githubToken);
    if (!ghRes.ok) {
      return {
        isOwner: false,
        error: 'GitHub authentication failed.',
        screenName,
      };
    }
    verifiedGh = ghRes;
  }

  if (verifiedGh) {
    const ghResolvedName = await resolveScreenNameFromGitHub(
      kv,
      verifiedGh.githubUsername,
      verifiedGh.githubUserId,
      screenName
    );
    if (ghResolvedName) {
      screenName = ghResolvedName;
    }

    // Pure GitHub Login check (before unlockKey/password so already-linked GitHub identity unlocks immediately)
    if (screenName && !unlockKey) {
      const authRec = await loadUserAuthRecord(kv, screenName);
      const mappedKey =
        (kv && (await kv.get(`gh_id_license/${verifiedGh.githubUserId}`, { type: 'text' }))) ||
        (kv && (await kv.get(`gh_license/${verifiedGh.githubUsername.toLowerCase()}`, { type: 'text' }))) ||
        (kv && (await kv.get(`user_license/${screenName}`, { type: 'text' }))) ||
        (kv && (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' }))) ||
        '';
      let lic = mappedKey ? await loadLicenseByKey(kv, mappedKey) : null;
      if (!lic) {
        lic = await loadLicenseByGitHubFallback(kv, verifiedGh.githubUsername, verifiedGh.githubUserId);
      }
      const chk = await checkScreenNameRegistration(kv, screenName, '', verifiedGh.githubUserId);

      // Strictly require explicit prior GitHub ID/username binding (or an unclaimed brand-new free account);
      // NEVER grant ownership of an existing account merely because the GitHub username matches screenName!
      const ghMatchesAuthRec =
        authRec &&
        ((authRec.githubUserId && String(authRec.githubUserId) === verifiedGh.githubUserId) ||
          (!authRec.githubUserId &&
            authRec.githubUsername &&
            String(authRec.githubUsername).toLowerCase() === verifiedGh.githubUsername.toLowerCase()));
      const ghMatchesLic =
        lic &&
        ((lic.boundGitHubUserId && String(lic.boundGitHubUserId) === verifiedGh.githubUserId) ||
          (!lic.boundGitHubUserId &&
            lic.boundGitHubUsername &&
            String(lic.boundGitHubUsername).toLowerCase() === verifiedGh.githubUsername.toLowerCase()));
      const isUnclaimedNewAccount =
        chk.available &&
        !lic &&
        !authRec &&
        verifiedGh.githubUsername.toLowerCase() === screenName.toLowerCase();

      if (ghMatchesAuthRec || ghMatchesLic || isUnclaimedNewAccount) {
        const resolvedUser = (lic && lic.boundScreenName) || (authRec && authRec.screenName) || screenName;
        const updatedAuth = authRec || { screenName: resolvedUser, sessionEpoch: 1 };
        updatedAuth.githubUsername = verifiedGh.githubUsername;
        updatedAuth.githubUserId = verifiedGh.githubUserId;
        if (lic && lic.key && ghMatchesLic) {
          updatedAuth.boundKey = lic.key;
          lic.boundGitHubUsername = verifiedGh.githubUsername;
          lic.boundGitHubUserId = verifiedGh.githubUserId;
          await saveLicenseRecord(kv, lic);
        }
        await saveUserAuthRecord(kv, resolvedUser, updatedAuth);

        const licInfo = await resolveUserLicense(
          env,
          kv,
          resolvedUser,
          lic && ghMatchesLic ? lic.key : '',
          verifiedGh.githubUsername,
          verifiedGh.githubUserId,
          devHash,
          '',
          { isServerVerifiedGh: true, revealFullKey: false }
        );
        const mintedSession = await createVaultSessionToken(
          env,
          resolvedUser,
          licInfo.tier || 'free',
          365,
          updatedAuth.sessionEpoch || 1
        );
        return {
          isOwner: true,
          authMethod: 'github',
          screenName: resolvedUser,
          licenseInfo: licInfo,
          authRecord: updatedAuth,
          sessionToken: mintedSession,
        };
      }
    }
  }

  // 3. Check Explicit Unlock Key / Token (`X-SilphScope-Unlock-Key`)
  if (unlockKey) {
    const adminExpected = String(env.ADMIN_API_KEY || '').trim();
    if (adminExpected && timingSafeEqualStr(unlockKey, adminExpected) && screenName) {
      const mappedKey =
        (kv && (await kv.get(`user_license/${screenName}`, { type: 'text' }))) ||
        (kv && (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' }))) ||
        '';
      const licInfo = mappedKey
        ? await resolveUserLicense(env, kv, screenName, mappedKey, '', '', '', '', { revealFullKey: true })
        : { ...TIER_PRESETS.vip, active: true, everPaid: true, boundScreenName: screenName };
      const authRec = await loadUserAuthRecord(kv, screenName);
      const mintedSession = await createVaultSessionToken(
        env,
        screenName,
        licInfo.tier || 'vip',
        365,
        (authRec && authRec.sessionEpoch) || 1
      );
      return {
        isOwner: true,
        authMethod: 'admin_key',
        screenName,
        licenseInfo: licInfo,
        authRecord: authRec,
        sessionToken: mintedSession,
      };
    }

    const licInfo = await resolveUserLicense(
      env,
      kv,
      screenName,
      unlockKey,
      verifiedGh ? verifiedGh.githubUsername : '',
      verifiedGh ? verifiedGh.githubUserId : '',
      devHash,
      claimEmail,
      { isServerVerifiedGh: Boolean(verifiedGh), revealFullKey: true }
    );
    if (licInfo.active) {
      const resolvedUser = licInfo.boundScreenName || screenName;
      let authRec = (await loadUserAuthRecord(kv, resolvedUser)) || {
        screenName: resolvedUser,
        sessionEpoch: 1,
      };
      if (verifiedGh) {
        authRec.githubUsername = verifiedGh.githubUsername;
        authRec.githubUserId = verifiedGh.githubUserId;
        await saveUserAuthRecord(kv, resolvedUser, authRec);
      }
      const mintedSession = await createVaultSessionToken(
        env,
        resolvedUser,
        licInfo.tier,
        365,
        authRec.sessionEpoch || 1
      );
      return {
        isOwner: true,
        authMethod: 'unlock_key',
        screenName: resolvedUser,
        licenseInfo: licInfo,
        authRecord: authRec,
        sessionToken: mintedSession,
      };
    }
    return {
      isOwner: false,
      error: licInfo.error || 'Invalid Unlock Key.',
      screenName,
    };
  }

  // 4. Check Username + Password (`X-Vault-Password` or `body.password`)
  if (password && screenName) {
    const lowerTarget = screenName.toLowerCase();
    if (kv) {
      const locked = await kv.get(`pw_lockout/${lowerTarget}`, { type: 'text' });
      if (locked) {
        return {
          isOwner: false,
          status: 429,
          error: 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.',
          screenName,
        };
      }
      const rlPwIp = await checkAndIncrementRateLimit(
        kv,
        'pw_verify_ip',
        getClientIp(request),
        15,
        600
      );
      if (!rlPwIp.allowed) {
        return {
          isOwner: false,
          status: 429,
          error: 'Too many password attempts from this network. Please wait 10 minutes.',
          screenName,
        };
      }
    }
    const authRec = await loadUserAuthRecord(kv, screenName);
    if (!authRec || !authRec.passwordHash || !authRec.passwordSalt) {
      const failRes = kv ? await recordFailedPasswordAttempt(kv, lowerTarget) : { lockedOut: false };
      return {
        isOwner: false,
        status: failRes.lockedOut ? 429 : 403,
        error: failRes.lockedOut
          ? 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.'
          : 'Invalid Trainer ID or password.',
        screenName,
      };
    }
    const pwVerify = await verifyUserPassword(
      env,
      password,
      authRec.passwordSalt,
      authRec.passwordHash
    );
    if (!pwVerify.valid) {
      const failRes = kv ? await recordFailedPasswordAttempt(kv, lowerTarget) : { lockedOut: false };
      return {
        isOwner: false,
        status: failRes.lockedOut ? 429 : 403,
        error: failRes.lockedOut
          ? 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.'
          : 'Invalid Trainer ID or password.',
        screenName,
      };
    }
    const resolvedUser = authRec.screenName || screenName;
    let shouldSaveAuth = false;
    if (pwVerify.needsUpgrade) {
      const newSalt = generateSecureSaltHex(16);
      authRec.passwordSalt = newSalt;
      authRec.passwordHash = await hashUserPassword(env, password, newSalt);
      shouldSaveAuth = true;
    }
    if (verifiedGh) {
      authRec.githubUsername = verifiedGh.githubUsername;
      authRec.githubUserId = verifiedGh.githubUserId;
      shouldSaveAuth = true;
    }
    if (shouldSaveAuth) {
      await saveUserAuthRecord(kv, resolvedUser, authRec);
    }
    let mappedKey =
      authRec.boundKey ||
      (kv && (await kv.get(`user_license/${resolvedUser}`, { type: 'text' }))) ||
      (kv && (await kv.get(`user_license/${resolvedUser.toLowerCase()}`, { type: 'text' }))) ||
      '';
    if (!mappedKey && kv) {
      mappedKey =
        (authRec.githubUserId ? (await kv.get(`gh_id_license/${authRec.githubUserId}`, { type: 'text' })) : '') ||
        (authRec.githubUsername ? (await kv.get(`gh_license/${String(authRec.githubUsername).toLowerCase()}`, { type: 'text' })) : '') ||
        '';
    }
    let licInfo = await resolveUserLicense(
      env,
      kv,
      resolvedUser,
      mappedKey,
      authRec.githubUsername || '',
      authRec.githubUserId || '',
      devHash,
      '',
      { isServerVerifiedGh: Boolean(authRec.githubUserId || authRec.githubUsername), revealFullKey: false }
    );
    if (
      String(licInfo.tier || 'free').toLowerCase() === 'free' &&
      isFounderAuthOrLicense(authRec, licInfo)
    ) {
      licInfo = { ...TIER_PRESETS.vip, active: true, everPaid: true, isFounder: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
    }
    const mintedSession = await createVaultSessionToken(
      env,
      resolvedUser,
      licInfo.tier || 'free',
      365,
      authRec.sessionEpoch || 1
    );
    return {
      isOwner: true,
      authMethod: 'password',
      screenName: resolvedUser,
      licenseInfo: licInfo,
      authRecord: authRec,
      sessionToken: mintedSession,
    };
  }

  // 4b. Check Bound Device Hash (`X-Device-Hash`, `body.deviceHash`, or `body.deviceId`) for app uploads
  if (
    devHash &&
    devHash.length >= 8 &&
    !devHash.toLowerCase().startsWith('web-') &&
    screenName &&
    kv
  ) {
    const cleanDev = devHash.toLowerCase();
    const mappedKey =
      (await kv.get(`user_license/${screenName}`, { type: 'text' })) ||
      (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' })) ||
      '';
    const licCandidate = mappedKey ? await loadLicenseByKey(kv, mappedKey) : null;
    let regDeviceMatch = false;
    try {
      const rawReg = await kv.get(`registered_user/${screenName.toLowerCase()}`, { type: 'text' });
      if (rawReg) {
        const parsedReg = JSON.parse(rawReg);
        if (parsedReg && parsedReg.deviceHash && String(parsedReg.deviceHash).toLowerCase() === cleanDev) {
          regDeviceMatch = true;
        }
      }
    } catch (_) {}
    if (
      regDeviceMatch ||
      (licCandidate &&
        licCandidate.boundDeviceHash &&
        String(licCandidate.boundDeviceHash).toLowerCase() === cleanDev)
    ) {
      const licInfo = await resolveUserLicense(
        env,
        kv,
        screenName,
        mappedKey,
        '',
        '',
        devHash,
        '',
        { revealFullKey: false, isOwnerCaller: true }
      );
      return {
        isOwner: true,
        authMethod: 'bound_device',
        screenName,
        licenseInfo: licInfo,
      };
    }
  }

  // 5. If verifiedGh was present but did not match an existing linked account
  if (verifiedGh && screenName) {
    return {
      isOwner: false,
      error: `GitHub account '@${verifiedGh.githubUsername}' is not linked to Trainer ID '@${screenName}' yet. Log in once with your Unlock Key or Password while signed into GitHub to link them.`,
      screenName,
    };
  }

  return { isOwner: false, screenName };
}

// =============================================================================
// Cloudflare D1 Multi-Device Vault Sync & Userbase-Wide Meta Engine (v7.31)
// =============================================================================

function computeGblSeasonId(timestampMs = Date.now()) {
  const ts = Number(timestampMs) || Date.now();
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  // Anchor boundaries (Dec 1, Mar 1, Jun 1, Sep 1 at 21:00 UTC)
  const decPrev = Date.UTC(y - 1, 11, 1, 21, 0, 0);
  const marCur = Date.UTC(y, 2, 1, 21, 0, 0);
  const junCur = Date.UTC(y, 5, 1, 21, 0, 0);
  const sepCur = Date.UTC(y, 8, 1, 21, 0, 0);
  const decCur = Date.UTC(y, 11, 1, 21, 0, 0);

  if (ts >= decCur) return `${y + 1}_S1`;
  if (ts >= sepCur) return `${y}_S4`;
  if (ts >= junCur) return `${y}_S3`;
  if (ts >= marCur) return `${y}_S2`;
  if (ts >= decPrev) return `${y}_S1`;
  return `${y}_S0`;
}

const FORBIDDEN_VAULT_SETTING_SUBSTRINGS = [
  'unlock_key',
  'github_token',
  'device_ingest_token',
  'vault_session',
];

function sanitizeVaultSettingsForD1(rawSettings) {
  if (!rawSettings || typeof rawSettings !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(rawSettings)) {
    if (typeof k !== 'string' || k.length > 120) continue;
    const lowerK = k.toLowerCase();
    if (FORBIDDEN_VAULT_SETTING_SUBSTRINGS.some((sub) => lowerK.includes(sub))) continue;
    const strVal = v === null || v === undefined ? '' : String(v);
    if (
      strVal.startsWith('ENC_GCM_V1:') ||
      strVal.startsWith('KS_GCM_V1:') ||
      strVal.startsWith('enc1:') ||
      strVal.length > 16384
    ) {
      continue;
    }
    clean[k] = strVal;
  }
  return clean;
}

function cleanPokemonSpeciesName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().slice(0, 64);
}

async function authenticateD1SyncCaller(request, env, kv, targetScreenName, body = {}) {
  const screenName = sanitizeScreenName(
    targetScreenName ||
      body.screenName ||
      request.headers.get('X-Trainer-Screen-Name') ||
      ''
  );
  if (!screenName) {
    return {
      ok: false,
      status: 400,
      error: 'Valid Trainer ID (3-24 characters) is required for Cloud Vault Sync.',
    };
  }

  const devHash = String(
    body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
  ).trim();
  const isValidNonWebDevice = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
  const isInitialMigration = Boolean(body && body.isInitialMigration);

  const authRec = await loadUserAuthRecord(kv, screenName);
  const hasPassword = Boolean(authRec && authRec.passwordHash);

  const ownerAuth = await authenticateVaultOwner(request, env, kv, screenName, body);
  if (!ownerAuth.isOwner && ownerAuth.status === 429) {
    return {
      ok: false,
      status: 429,
      screenName,
      hasPassword,
      requiresPassword: hasPassword,
      error: ownerAuth.error,
    };
  }
  if (ownerAuth.isOwner) {
    // Once a Vault Password is set, require session / password / unlock_key / admin_key for normal sync,
    // EXCEPT allow one-time initial device migration from the already-registered primary hardware device (`perform migrations without the password`).
    if (
      hasPassword &&
      ownerAuth.authMethod === 'bound_device' &&
      !isInitialMigration
    ) {
      return {
        ok: false,
        status: 403,
        screenName,
        hasPassword: true,
        requiresPassword: true,
        error: `Cloud Vault '@${screenName}' is secured with a password. Sign in once with your Vault Password on this device to continue syncing.`,
      };
    }

    const resolvedName = ownerAuth.screenName || screenName;
    const licInfo =
      ownerAuth.licenseInfo ||
      (await resolveUserLicense(env, kv, resolvedName, '', '', '', devHash, '', {
        revealFullKey: false,
      }));
    return {
      ok: true,
      screenName: resolvedName,
      authMethod: ownerAuth.authMethod,
      sessionToken: ownerAuth.sessionToken || '',
      hasPassword,
      promptSetPassword: !hasPassword && !/^id_[a-z0-9]{4,}$/i.test(resolvedName),
      licenseInfo: licInfo,
      isPaidOrAlumni: isPaidOrAlumniLicense(licInfo),
    };
  }

  // Passwordless Migration & Primary Device Auto-Binding when `hasPassword === false`:
  if (!hasPassword && isValidNonWebDevice && kv) {
    const clientAuth = await verifyClientAuth(request, env, true, false);
    if (clientAuth.ok) {
      const chk = await checkScreenNameRegistration(kv, screenName, devHash, '');
      if (chk.available && (!chk.record || chk.ownedByCaller)) {
        if (!chk.record) {
          const nowIso = new Date().toISOString();
          await kv.put(
            `registered_user/${screenName.toLowerCase()}`,
            JSON.stringify({
              screenName,
              deviceHash: devHash,
              registeredAt: nowIso,
              updatedAt: nowIso,
            })
          );
        }
        const licInfo = await resolveUserLicense(env, kv, screenName, '', '', '', devHash, '', {
          revealFullKey: false,
        });
        return {
          ok: true,
          screenName,
          authMethod: 'primary_device_passwordless',
          sessionToken: '',
          hasPassword: false,
          promptSetPassword: !/^id_[a-z0-9]{4,}$/i.test(screenName),
          licenseInfo: licInfo,
          isPaidOrAlumni: isPaidOrAlumniLicense(licInfo),
        };
      }
      return {
        ok: false,
        status: 403,
        screenName,
        hasPassword: false,
        requiresPassword: false,
        error: `Trainer ID '@${screenName}' belongs to another registered device. Set a Vault Password on your primary device first, then sign in with your password here.`,
      };
    }
  }

  return {
    ok: false,
    status: 403,
    screenName,
    hasPassword,
    requiresPassword: hasPassword,
    error: hasPassword
      ? ownerAuth.error || `Enter the Vault Password for '@${screenName}' to sync across devices.`
      : ownerAuth.error || `Set a Vault Password on your primary '@${screenName}' phone first to sync on additional devices or Web.`,
  };
}

let builtPokemonTableEnsured = false;

async function ensureBuiltPokemonTable(db) {
  if (!db || builtPokemonTableEnsured) return;
  try {
    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS built_pokemon (
          screen_name TEXT NOT NULL COLLATE NOCASE,
          pokemon_id TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          server_updated_ms INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          payload_json TEXT NOT NULL,
          PRIMARY KEY (screen_name, pokemon_id)
        )`
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_built_pokemon_user_sync
          ON built_pokemon (screen_name, server_updated_ms)`
      ),
    ]);
    builtPokemonTableEnsured = true;
  } catch (err) {
    console.warn('ensureBuiltPokemonTable warning:', err?.message || err);
  }
}

let battleLogsEloColsEnsured = false;

async function ensureBattleLogsEloAndMovesColumns(db) {
  if (!db || battleLogsEloColsEnsured) return;
  try {
    await db.prepare('ALTER TABLE battle_logs ADD COLUMN user_elo INTEGER').run();
  } catch (_) {}
  try {
    await db.prepare('ALTER TABLE battle_logs ADD COLUMN opp_moves_json TEXT').run();
  } catch (_) {}
  try {
    await db
      .prepare(
        'CREATE INDEX IF NOT EXISTS idx_battle_logs_crowd_elo ON battle_logs (league, season_id, deleted, combat_mode, user_elo)'
      )
      .run();
    battleLogsEloColsEnsured = true;
  } catch (err) {
    console.warn('ensureBattleLogsEloAndMovesColumns index warning:', err?.message || err);
  }
}

let userVaultExtMetaColsEnsured = false;

async function ensureUserVaultExternalMetaColumns(db) {
  if (!db || userVaultExtMetaColsEnsured) return;
  try {
    await db.prepare("ALTER TABLE user_vault_state ADD COLUMN external_meta_json TEXT NOT NULL DEFAULT '{}'").run();
  } catch (_) {}
  try {
    await db.prepare('ALTER TABLE user_vault_state ADD COLUMN external_meta_updated_at INTEGER NOT NULL DEFAULT 0').run();
  } catch (_) {}
  userVaultExtMetaColsEnsured = true;
}

function sanitizeShareMapForD1(rawMap, maxEntries = 100) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  const entries = Object.entries(rawMap)
    .map(([k, v]) => [String(k || '').trim().slice(0, 64), Number(v)])
    .filter(([k, v]) => k.length > 0 && Number.isFinite(v) && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxEntries);
  for (const [k, v] of entries) {
    out[k] = Number(Math.min(1, Math.max(0, v)).toFixed(4));
  }
  return out;
}

function sanitizeExternalMetaSnapshotsForD1(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw).slice(0, 60);
  const cleaned = [];
  for (const [rawKey, rawSnap] of entries) {
    const key = String(rawKey || '').trim().slice(0, 120);
    if (!key || !rawSnap || typeof rawSnap !== 'object' || Array.isArray(rawSnap)) continue;
    const capturedAtMs = Math.max(0, Math.trunc(Number(rawSnap.capturedAtMs) || 0));
    const league = String(rawSnap.league || '').trim().slice(0, 80);
    const cupKey = String(rawSnap.cupKey || '').trim().slice(0, 64);
    const eloBucket = String(rawSnap.eloBucket || '').trim().slice(0, 32);
    const minElo = Math.min(4000, Math.max(0, Math.trunc(Number(rawSnap.minElo) || 0)));
    const maxElo = Math.min(4000, Math.max(0, Math.trunc(Number(rawSnap.maxElo) || 0)));
    if (!league && !cupKey) continue;
    if (rawSnap.deleted) {
      cleaned.push([
        key,
        {
          league,
          cupKey,
          eloBucket,
          minElo,
          maxElo,
          capturedAtMs,
          deleted: true,
        },
      ]);
      continue;
    }
    const corePairs = Array.isArray(rawSnap.corePairs)
      ? rawSnap.corePairs
          .slice(0, 40)
          .map((c) => ({
            a: String(c?.a || '').trim().slice(0, 64),
            b: String(c?.b || '').trim().slice(0, 64),
            share: Number(Math.min(1, Math.max(0, Number(c?.share) || 0)).toFixed(4)),
          }))
          .filter((c) => c.a && c.b && c.share > 0)
      : [];
    const leadBackPairs = Array.isArray(rawSnap.leadBackPairs)
      ? rawSnap.leadBackPairs
          .slice(0, 40)
          .map((p) => ({
            lead: String(p?.lead || '').trim().slice(0, 64),
            back: String(p?.back || '').trim().slice(0, 64),
            share: Number(Math.min(1, Math.max(0, Number(p?.share) || 0)).toFixed(4)),
          }))
          .filter((p) => p.lead && p.back && p.share > 0)
      : [];
    cleaned.push([
      key,
      {
        league,
        cupKey,
        eloBucket,
        minElo,
        maxElo,
        capturedAtMs,
        newestBattleMs: Math.max(0, Math.trunc(Number(rawSnap.newestBattleMs) || 0)),
        sampleSizeEstimate: Math.min(100000, Math.max(0, Math.trunc(Number(rawSnap.sampleSizeEstimate) || 0))),
        leadShares: sanitizeShareMapForD1(rawSnap.leadShares, 100),
        backShares: sanitizeShareMapForD1(rawSnap.backShares, 100),
        fieldShares: sanitizeShareMapForD1(rawSnap.fieldShares, 100),
        corePairs,
        leadBackPairs,
        sourceMethod: String(rawSnap.sourceMethod || 'gobattlelog').trim().slice(0, 64),
        deleted: false,
      },
    ]);
  }
  cleaned.sort((a, b) => (b[1].capturedAtMs || 0) - (a[1].capturedAtMs || 0));
  const MAX_BYTES = 256 * 1024;
  let runningBytes = 2;
  for (const [k, snap] of cleaned) {
    const entryBytes = JSON.stringify(k).length + JSON.stringify(snap).length + 4;
    if (runningBytes + entryBytes > MAX_BYTES) continue;
    out[k] = snap;
    runningBytes += entryBytes;
  }
  return out;
}

function mergeExternalMetaSnapshotsForD1(existingMap, incomingMap) {
  const merged = { ...(existingMap || {}) };
  let hadServerOnlyOrNewer = false;
  const incomingKeys = new Set(Object.keys(incomingMap || {}));
  for (const k of Object.keys(merged)) {
    if (!incomingKeys.has(k)) {
      hadServerOnlyOrNewer = true;
      break;
    }
  }
  for (const [k, inc] of Object.entries(incomingMap || {})) {
    const cur = merged[k];
    if (!cur || (Number(inc.capturedAtMs) || 0) >= (Number(cur.capturedAtMs) || 0)) {
      merged[k] = inc;
    } else {
      hadServerOnlyOrNewer = true;
    }
  }
  return {
    merged: sanitizeExternalMetaSnapshotsForD1(merged),
    hadServerOnlyOrNewer,
  };
}

function sanitizeUserEloValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const cleaned = typeof raw === 'string' ? raw.replace(/,/g, '').trim() : raw;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const intVal = Math.round(num);
  if (intVal < 300 || intVal > 3800) return null;
  return intVal;
}

function sanitizeOppObservedMovesJson(rawMoves) {
  if (!Array.isArray(rawMoves) || rawMoves.length === 0) return null;
  const cleaned = [];
  for (const item of rawMoves.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const species = cleanPokemonSpeciesName(item.species);
    if (!species) continue;
    const rawStatus = String(item.fastStatus || '').trim().toUpperCase();
    const fastStatus =
      rawStatus === 'CONFIRMED_NONSTD' || rawStatus === 'CONFIRMED_STD'
        ? rawStatus
        : 'UNCONFIRMED';
    const fastMoveRaw =
      typeof item.fastMove === 'string' ? item.fastMove.trim().slice(0, 48) : '';
    const fastMove =
      fastMoveRaw && (fastStatus === 'CONFIRMED_NONSTD' || fastStatus === 'CONFIRMED_STD')
        ? fastMoveRaw
        : null;
    const chargedList = Array.isArray(item.chargedMoves)
      ? Array.from(
          new Set(
            item.chargedMoves
              .map((m) => String(m || '').trim().slice(0, 48))
              .filter(Boolean)
          )
        ).slice(0, 4)
      : [];
    const shadowSource =
      typeof item.shadowSource === 'string'
        ? item.shadowSource.trim().slice(0, 24)
        : '';
    const cpNum = item.observedCp === null || item.observedCp === undefined ? NaN : Math.round(Number(item.observedCp));
    const observedCp = Number.isFinite(cpNum) && cpNum >= 100 && cpNum <= 6000 ? cpNum : null;
    const bestGuessIvs =
      typeof item.bestGuessIvs === 'string'
        ? item.bestGuessIvs.trim().slice(0, 16)
        : '';
    const bpBulkTags = Array.isArray(item.bpBulkTags)
      ? Array.from(
          new Set(
            item.bpBulkTags
              .map((t) => String(t || '').trim().slice(0, 20))
              .filter(Boolean)
          )
        ).slice(0, 4)
      : [];
    if (!fastMove && chargedList.length === 0 && !shadowSource && observedCp === null && !bestGuessIvs && bpBulkTags.length === 0) continue;
    cleaned.push({
      species,
      ...(fastMove ? { fastMove, fastStatus } : {}),
      ...(chargedList.length > 0 ? { chargedMoves: chargedList } : {}),
      ...(shadowSource ? { shadowSource } : {}),
      ...(observedCp !== null ? { observedCp } : {}),
      ...(bestGuessIvs ? { bestGuessIvs } : {}),
      ...(bpBulkTags.length > 0 ? { bpBulkTags } : {}),
    });
  }
  if (cleaned.length === 0) return null;
  const encoded = JSON.stringify(cleaned);
  return encoded.length <= 4096 ? encoded : null;
}

function parseSemanticVersionCode(tagOrVer) {
  const m = String(tagOrVer || '').match(/v?(\d+)\.(\d+)/i);
  if (!m) return 0;
  const major = Number(m[1]) || 0;
  const minor = Number(m[2]) || 0;
  return 1000 + major * 100 + minor;
}

function extractReleaseHighlightsFromBody(bodyText, maxItems = 5) {
  const lines = String(bodyText || '').split(/\r?\n/);
  const highlights = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (!bulletMatch) continue;
    let text = bulletMatch[1]
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length < 6) continue;
    if (text.length > 140) {
      text = text.slice(0, 137).trimEnd() + '...';
    }
    highlights.push(text);
    if (highlights.length >= maxItems) break;
  }
  if (highlights.length === 0) {
    for (const rawLine of lines) {
      const cleaned = rawLine
        .replace(/^#+\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 10 && !cleaned.toLowerCase().startsWith('full changelog')) {
        highlights.push(cleaned.length > 140 ? cleaned.slice(0, 137).trimEnd() + '...' : cleaned);
        if (highlights.length >= maxItems) break;
      }
    }
  }
  return highlights;
}

async function buildCrowdEloMetaSummaryFromD1(
  db,
  { league = 'GREAT LEAGUE', seasonId = '', combatMode = 'gbl', targetElo = null } = {}
) {
  await ensureBattleLogsEloAndMovesColumns(db);
  const normLeague = String(league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64) || 'GREAT LEAGUE';
  const normSeason = String(seasonId || computeGblSeasonId(Date.now())).trim().slice(0, 32);
  const normMode = String(combatMode || 'gbl').trim().toLowerCase() === 'show6' ? 'show6' : 'gbl';
  const cleanTargetElo = sanitizeUserEloValue(targetElo);
  const eloBucket = cleanTargetElo !== null ? Math.round(cleanTargetElo / 50) * 50 : null;

  // Aggregates across ALL active trainers INCLUDING the requesting user's own uploaded logs
  const res = await db
    .prepare(
      `SELECT screen_name, opp_lead, opp_back1, opp_back2, user_elo, opp_moves_json, timestamp_ms
       FROM battle_logs
       WHERE deleted = 0 AND league = ?1 AND season_id = ?2 AND combat_mode = ?3
       ORDER BY timestamp_ms DESC
       LIMIT 2500`
    )
    .bind(normLeague, normSeason, normMode)
    .all();

  const rows = Array.isArray(res?.results) ? res.results : [];
  let eloTaggedRows = 0;
  let eloEffSum = 0;
  if (eloBucket !== null) {
    for (const row of rows) {
      const rElo = sanitizeUserEloValue(row.user_elo);
      if (rElo !== null) {
        eloTaggedRows++;
        const kW = Math.max(0.05, Math.exp(-Math.pow((rElo - eloBucket) / 225.0, 2)));
        eloEffSum += kW;
      }
    }
  } else {
    for (const row of rows) {
      if (sanitizeUserEloValue(row.user_elo) !== null) eloTaggedRows++;
    }
  }

  const alphaFallback =
    eloBucket === null ? 1.0 : Math.max(0.0, Math.min(1.0, 1.0 - eloEffSum / 15.0));

  const leadWeights = new Map();
  const backWeights = new Map();
  const fieldWeights = new Map();
  const speciesMovesMap = new Map();
  const trainers = new Set();

  let leadSum = 0;
  let backSum = 0;
  let fieldSum = 0;
  let effectiveSampleSize = 0;

  for (const row of rows) {
    const rElo = sanitizeUserEloValue(row.user_elo);
    let wRow = 1.0;
    if (eloBucket !== null) {
      if (rElo !== null) {
        const kW = Math.max(0.05, Math.exp(-Math.pow((rElo - eloBucket) / 225.0, 2)));
        wRow = (1.0 - alphaFallback) * kW + alphaFallback * 1.0;
      } else {
        wRow = (1.0 - alphaFallback) * 0.20 + alphaFallback * 1.0;
      }
    }
    effectiveSampleSize += wRow;
    if (row.screen_name) trainers.add(String(row.screen_name).toLowerCase());

    const leadSp = cleanPokemonSpeciesName(row.opp_lead);
    const back1Sp = cleanPokemonSpeciesName(row.opp_back1);
    const back2Sp = cleanPokemonSpeciesName(row.opp_back2);

    if (leadSp) {
      leadWeights.set(leadSp, (leadWeights.get(leadSp) || 0) + wRow);
      leadSum += wRow;
      fieldWeights.set(leadSp, (fieldWeights.get(leadSp) || 0) + wRow);
      fieldSum += wRow;
    }
    for (const bSp of [back1Sp, back2Sp]) {
      if (!bSp) continue;
      backWeights.set(bSp, (backWeights.get(bSp) || 0) + wRow);
      backSum += wRow;
      fieldWeights.set(bSp, (fieldWeights.get(bSp) || 0) + wRow);
      fieldSum += wRow;
    }

    if (row.opp_moves_json && typeof row.opp_moves_json === 'string') {
      try {
        const parsedMoves = JSON.parse(row.opp_moves_json);
        if (Array.isArray(parsedMoves)) {
          for (const obs of parsedMoves.slice(0, 3)) {
            if (!obs || typeof obs !== 'object') continue;
            const sp = cleanPokemonSpeciesName(obs.species);
            if (!sp) continue;
            let entry = speciesMovesMap.get(sp);
            if (!entry) {
              entry = {
                fastTotalWeight: 0,
                chargedTotalWeight: 0,
                fast: new Map(),
                charged: new Map(),
              };
              speciesMovesMap.set(sp, entry);
            }
            const fStatus = String(obs.fastStatus || '').toUpperCase();
            const fMove = typeof obs.fastMove === 'string' ? obs.fastMove.trim() : '';
            if (fMove && (fStatus === 'CONFIRMED_NONSTD' || fStatus === 'CONFIRMED_STD')) {
              entry.fast.set(fMove, (entry.fast.get(fMove) || 0) + wRow);
              entry.fastTotalWeight += wRow;
            }
            if (Array.isArray(obs.chargedMoves) && obs.chargedMoves.length > 0) {
              const uniqueCharged = Array.from(
                new Set(obs.chargedMoves.map((m) => String(m || '').trim()).filter(Boolean))
              );
              if (uniqueCharged.length > 0) {
                entry.chargedTotalWeight += wRow;
                for (const cm of uniqueCharged) {
                  entry.charged.set(cm, (entry.charged.get(cm) || 0) + wRow);
                }
              }
            }
          }
        }
      } catch (_) {}
    }
  }

  const normalizeShareMap = (m, total, maxEntries = 120) => {
    const out = {};
    if (total <= 0) return out;
    const sorted = Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxEntries);
    for (const [k, v] of sorted) {
      out[k] = Number((v / total).toFixed(5));
    }
    return out;
  };

  const speciesMovesOut = {};
  for (const [sp, rec] of speciesMovesMap.entries()) {
    if (rec.fastTotalWeight <= 0 && rec.chargedTotalWeight <= 0) continue;
    const fastObj = {};
    for (const [fm, w] of rec.fast.entries()) {
      fastObj[fm] = Number(w.toFixed(3));
    }
    const chargedObj = {};
    for (const [cm, w] of rec.charged.entries()) {
      chargedObj[cm] = Number(w.toFixed(3));
    }
    speciesMovesOut[sp] = {
      fastTotalWeight: Number(rec.fastTotalWeight.toFixed(3)),
      chargedTotalWeight: Number(rec.chargedTotalWeight.toFixed(3)),
      fast: fastObj,
      charged: chargedObj,
    };
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    league: normLeague,
    seasonId: normSeason,
    combatMode: normMode,
    eloBucket,
    totalRows: rows.length,
    eloTaggedRows,
    effectiveSampleSize: Number(effectiveSampleSize.toFixed(2)),
    uniqueTrainers: trainers.size,
    leadShares: normalizeShareMap(leadWeights, leadSum, 120),
    backShares: normalizeShareMap(backWeights, backSum, 120),
    fieldShares: normalizeShareMap(fieldWeights, fieldSum, 120),
    speciesMoves: speciesMovesOut,
  };
}

async function upsertVaultBatchIntoD1(
  db,
  screenName,
  {
    settingsMap = null,
    settingsUpdatedAt = 0,
    externalMetaSnapshots = null,
    externalMetaUpdatedAt = 0,
    battleLogs = [],
    teamPresets = [],
    deletedLogIds = [],
    deletedTeamIds = [],
    deletedTeamTimestamps = {},
    isFullTeamOrder = false,
    teamOrder = null,
    builtPokemon = [],
    deletedBuiltPokemonIds = [],
    source = 'app_sync',
    migratedFromGithub = false,
  } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  const cleanUser = sanitizeScreenName(screenName);
  if (!cleanUser) throw new Error('Invalid screenName');

  await ensureBuiltPokemonTable(db);
  await ensureBattleLogsEloAndMovesColumns(db);
  await ensureUserVaultExternalMetaColumns(db);

  const nowMs = Date.now();
  const incomingLogs = Array.isArray(battleLogs) ? battleLogs : [];
  const incomingTeams = Array.isArray(teamPresets) ? teamPresets : [];
  const incomingDelLogs = Array.isArray(deletedLogIds) ? deletedLogIds : [];
  const incomingDelTeams = Array.isArray(deletedTeamIds) ? deletedTeamIds : [];
  const incomingBuilt = Array.isArray(builtPokemon) ? builtPokemon : [];
  const incomingDelBuilt = Array.isArray(deletedBuiltPokemonIds) ? deletedBuiltPokemonIds : [];
  const rawCleanIncomingSettings =
    settingsMap && typeof settingsMap === 'object' ? sanitizeVaultSettingsForD1(settingsMap) : null;
  if (rawCleanIncomingSettings) {
    delete rawCleanIncomingSettings._v761_multi_meta_merged;
    delete rawCleanIncomingSettings._teams_digest_v1;
    delete rawCleanIncomingSettings._team_order_gbl_v1;
    delete rawCleanIncomingSettings._team_order_gbl_updated_at_v1;
    delete rawCleanIncomingSettings._team_order_show6_v1;
    delete rawCleanIncomingSettings._team_order_show6_updated_at_v1;
    delete rawCleanIncomingSettings._team_order_digest_v1;
  }
  const cleanIncomingSettings = rawCleanIncomingSettings;
  const hasSettingsIncoming =
    cleanIncomingSettings !== null && Object.keys(cleanIncomingSettings).length > 0;

  const incomingOrderGbl = sanitizeOrderIdListD1(teamOrder?.gbl);
  const incomingOrderShow6 = sanitizeOrderIdListD1(teamOrder?.show6);
  const incomingOrderGblUpd = Math.trunc(Number(teamOrder?.gblUpdatedAt) || 0);
  const incomingOrderShow6Upd = Math.trunc(Number(teamOrder?.show6UpdatedAt) || 0);
  const forceOrderGbl = Boolean(teamOrder?.forceGbl);
  const forceOrderShow6 = Boolean(teamOrder?.forceShow6);
  const hasIncomingOrderGbl =
    teamOrder &&
    typeof teamOrder === 'object' &&
    incomingOrderGbl.length > 0 &&
    (incomingOrderGblUpd > 0 || forceOrderGbl);
  const hasIncomingOrderShow6 =
    teamOrder &&
    typeof teamOrder === 'object' &&
    incomingOrderShow6.length > 0 &&
    (incomingOrderShow6Upd > 0 || forceOrderShow6);
  const hasIncomingTeamOrder = Boolean(hasIncomingOrderGbl || hasIncomingOrderShow6);

  const cleanIncomingExternalMeta =
    externalMetaSnapshots && typeof externalMetaSnapshots === 'object' && !Array.isArray(externalMetaSnapshots)
      ? sanitizeExternalMetaSnapshotsForD1(externalMetaSnapshots)
      : null;
  const hasExternalMetaIncoming =
    cleanIncomingExternalMeta !== null && Object.keys(cleanIncomingExternalMeta).length > 0;

  const hasAnyWrites =
    hasSettingsIncoming ||
    hasExternalMetaIncoming ||
    hasIncomingTeamOrder ||
    incomingLogs.length > 0 ||
    incomingTeams.length > 0 ||
    incomingDelLogs.length > 0 ||
    incomingDelTeams.length > 0 ||
    incomingBuilt.length > 0 ||
    incomingDelBuilt.length > 0 ||
    migratedFromGithub;

  if (!hasAnyWrites) {
    return {
      wroteAnything: false,
      prevServerUpdatedMs: 0,
      serverUpdatedMs: 0,
      serverTeamOrder: null,
      serverTeamOrderDigest: '',
      logsUpserted: 0,
      teamsUpserted: 0,
      builtPokemonUpserted: 0,
      pushedLogIds: [],
      pushedTeamIds: [],
      pushedBuiltPokemonIds: [],
      pushedSettings: false,
      pushedExternalMeta: false,
      externalMetaMergedFromServer: false,
    };
  }

  const existingState = await db
    .prepare(
      'SELECT settings_json, settings_updated_at, external_meta_json, external_meta_updated_at, migrated_from_github, migrated_at_ms, server_updated_ms FROM user_vault_state WHERE screen_name = ?1'
    )
    .bind(cleanUser)
    .first();

  const prevServerUpdatedMs = Number(existingState?.server_updated_ms) || 0;
  let mergedExternalMetaObj = {};
  let mergedExternalMetaUpdAt = Number(existingState?.external_meta_updated_at) || 0;
  let externalMetaMergedFromServer = false;
  if (existingState?.external_meta_json) {
    try {
      mergedExternalMetaObj = sanitizeExternalMetaSnapshotsForD1(JSON.parse(existingState.external_meta_json));
    } catch (_) {}
  }
  if (hasExternalMetaIncoming) {
    const extRes = mergeExternalMetaSnapshotsForD1(mergedExternalMetaObj, cleanIncomingExternalMeta);
    mergedExternalMetaObj = extRes.merged;
    externalMetaMergedFromServer = extRes.hadServerOnlyOrNewer;
    mergedExternalMetaUpdAt = Math.max(
      Number(externalMetaUpdatedAt) || 0,
      mergedExternalMetaUpdAt,
      nowMs
    );
  }
  let mergedSettingsObj = {};
  let mergedSettingsUpdAt = Number(existingState?.settings_updated_at) || 0;
  if (existingState?.settings_json) {
    try {
      mergedSettingsObj = sanitizeVaultSettingsForD1(JSON.parse(existingState.settings_json));
    } catch (_) {}
  }

  if (hasSettingsIncoming) {
    const prevV761Merged = mergedSettingsObj._v761_multi_meta_merged;
    const prevTeamsDigest = mergedSettingsObj._teams_digest_v1;
    const prevOrderGbl = mergedSettingsObj._team_order_gbl_v1;
    const prevOrderGblUpd = mergedSettingsObj._team_order_gbl_updated_at_v1;
    const prevOrderShow6 = mergedSettingsObj._team_order_show6_v1;
    const prevOrderShow6Upd = mergedSettingsObj._team_order_show6_updated_at_v1;
    const prevOrderDigest = mergedSettingsObj._team_order_digest_v1;
    const incUpd = Number(settingsUpdatedAt) || 0;
    if (incUpd >= mergedSettingsUpdAt || Object.keys(mergedSettingsObj).length === 0) {
      mergedSettingsObj = { ...mergedSettingsObj, ...cleanIncomingSettings };
      mergedSettingsUpdAt = Math.max(incUpd, mergedSettingsUpdAt, 1);
    } else {
      mergedSettingsObj = { ...cleanIncomingSettings, ...mergedSettingsObj };
    }
    if (prevV761Merged === '1') mergedSettingsObj._v761_multi_meta_merged = '1';
    if (prevTeamsDigest) mergedSettingsObj._teams_digest_v1 = prevTeamsDigest;
    if (prevOrderGbl) mergedSettingsObj._team_order_gbl_v1 = prevOrderGbl;
    if (prevOrderGblUpd) mergedSettingsObj._team_order_gbl_updated_at_v1 = prevOrderGblUpd;
    if (prevOrderShow6) mergedSettingsObj._team_order_show6_v1 = prevOrderShow6;
    if (prevOrderShow6Upd) mergedSettingsObj._team_order_show6_updated_at_v1 = prevOrderShow6Upd;
    if (prevOrderDigest) mergedSettingsObj._team_order_digest_v1 = prevOrderDigest;
  }

  let acceptedIncomingOrder = false;
  if (hasIncomingOrderGbl) {
    const curGblOrderUpd = Math.trunc(Number(mergedSettingsObj._team_order_gbl_updated_at_v1) || 0);
    if (forceOrderGbl || incomingOrderGblUpd > curGblOrderUpd || (incomingOrderGblUpd > 0 && curGblOrderUpd === 0)) {
      mergedSettingsObj._team_order_gbl_v1 = JSON.stringify(incomingOrderGbl);
      const nextUpd = forceOrderGbl ? Math.max(nowMs, incomingOrderGblUpd, curGblOrderUpd + 1) : Math.max(incomingOrderGblUpd, 1);
      mergedSettingsObj._team_order_gbl_updated_at_v1 = String(nextUpd);
      acceptedIncomingOrder = true;
    }
  }
  if (hasIncomingOrderShow6) {
    const curShow6OrderUpd = Math.trunc(Number(mergedSettingsObj._team_order_show6_updated_at_v1) || 0);
    if (forceOrderShow6 || incomingOrderShow6Upd > curShow6OrderUpd || (incomingOrderShow6Upd > 0 && curShow6OrderUpd === 0)) {
      mergedSettingsObj._team_order_show6_v1 = JSON.stringify(incomingOrderShow6);
      const nextUpd = forceOrderShow6 ? Math.max(nowMs, incomingOrderShow6Upd, curShow6OrderUpd + 1) : Math.max(incomingOrderShow6Upd, 1);
      mergedSettingsObj._team_order_show6_updated_at_v1 = String(nextUpd);
      acceptedIncomingOrder = true;
    }
  }

  const migFlag = migratedFromGithub || Number(existingState?.migrated_from_github) === 1 ? 1 : 0;
  const migAt =
    Number(existingState?.migrated_at_ms) > 0
      ? Number(existingState.migrated_at_ms)
      : migratedFromGithub
      ? nowMs
      : 0;

  const statements = [];

  // 1. Upsert battle logs
  const delLogSet = new Set(
    incomingDelLogs.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenLogIds = new Set();
  let logsUpserted = 0;

  const logUpsertSql = `
    INSERT INTO battle_logs (
      screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
      user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
      first_swap_actor, switch_advantage, bmf_score, exec_wae,
      timestamp_ms, updated_at, server_updated_ms, deleted, source, payload_json,
      user_elo, opp_moves_json
    ) VALUES (
      ?1, ?2, ?3, ?4, ?5, ?6, ?7,
      ?8, ?9, ?10, ?11, ?12, ?13,
      ?14, ?15, ?16, ?17,
      ?18, ?19, ?20, ?21, ?22, ?23,
      ?24, ?25
    )
    ON CONFLICT(screen_name, log_id) DO UPDATE SET
      season_id = excluded.season_id,
      league = excluded.league,
      combat_mode = excluded.combat_mode,
      result = excluded.result,
      lead_matchup = excluded.lead_matchup,
      user_lead = excluded.user_lead,
      user_back1 = excluded.user_back1,
      user_back2 = excluded.user_back2,
      opp_lead = excluded.opp_lead,
      opp_back1 = excluded.opp_back1,
      opp_back2 = excluded.opp_back2,
      first_swap_actor = excluded.first_swap_actor,
      switch_advantage = excluded.switch_advantage,
      bmf_score = excluded.bmf_score,
      exec_wae = excluded.exec_wae,
      timestamp_ms = excluded.timestamp_ms,
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      source = excluded.source,
      user_elo = COALESCE(excluded.user_elo, battle_logs.user_elo),
      opp_moves_json = CASE WHEN excluded.opp_moves_json IS NOT NULL AND excluded.opp_moves_json != '' THEN excluded.opp_moves_json ELSE battle_logs.opp_moves_json END,
      payload_json = CASE WHEN excluded.deleted = 1 AND battle_logs.payload_json != '' THEN battle_logs.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > battle_logs.updated_at
       OR excluded.deleted != battle_logs.deleted
       OR (excluded.updated_at = battle_logs.updated_at AND excluded.deleted = 0 AND excluded.payload_json != battle_logs.payload_json)
       OR (excluded.user_elo IS NOT NULL AND battle_logs.user_elo IS NULL)
       OR (excluded.opp_moves_json IS NOT NULL AND excluded.opp_moves_json != '' AND (battle_logs.opp_moves_json IS NULL OR battle_logs.opp_moves_json = ''))
  `;

  for (const rawLog of incomingLogs) {
    if (!rawLog || typeof rawLog !== 'object') continue;
    const logId = String(rawLog.id || '').trim();
    if (!logId || logId.length > 128 || seenLogIds.has(logId)) continue;
    seenLogIds.add(logId);

    const isDel = delLogSet.has(logId) || Boolean(rawLog.deleted) ? 1 : 0;
    const tsMs = Math.max(1, Number(rawLog.timestampMs) || nowMs);
    const updMs = Math.max(tsMs, Number(rawLog.updatedAt) || tsMs);
    const seasonId = computeGblSeasonId(tsMs);
    const league = String(rawLog.league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64);
    const combatMode =
      rawLog.combatMode === 'show6' || league.includes('SHOW 6') ? 'show6' : 'gbl';
    const result = String(rawLog.result || 'WIN').trim().toUpperCase().slice(0, 16);
    const leadMatchup = String(rawLog.leadMatchup || 'NEUTRAL').trim().toUpperCase().slice(0, 24);
    const uPokes = Array.isArray(rawLog.userPokemon) ? rawLog.userPokemon : [];
    const oPokes = Array.isArray(rawLog.opponents) ? rawLog.opponents : [];
    const firstSwap = String(rawLog.firstSwapActor || '').trim().toUpperCase().slice(0, 16);
    const switchAdv = String(rawLog.switchAdvantage || '').trim().toUpperCase().slice(0, 16);
    const bmf = rawLog.bmfScore !== null && rawLog.bmfScore !== undefined && Number.isFinite(Number(rawLog.bmfScore))
      ? Number(rawLog.bmfScore)
      : null;
    const wae = rawLog.execWae !== null && rawLog.execWae !== undefined && Number.isFinite(Number(rawLog.execWae))
      ? Number(rawLog.execWae)
      : null;
    const userElo = sanitizeUserEloValue(rawLog.userElo);
    const oppMovesJson = sanitizeOppObservedMovesJson(rawLog.oppObservedMoves);
    const payloadStr = JSON.stringify(rawLog);
    if (payloadStr.length > 131072) continue;

    statements.push(
      db.prepare(logUpsertSql).bind(
        cleanUser,
        logId,
        seasonId,
        league,
        combatMode,
        result,
        leadMatchup,
        cleanPokemonSpeciesName(uPokes[0]),
        cleanPokemonSpeciesName(uPokes[1]),
        cleanPokemonSpeciesName(uPokes[2]),
        cleanPokemonSpeciesName(oPokes[0]),
        cleanPokemonSpeciesName(oPokes[1]),
        cleanPokemonSpeciesName(oPokes[2]),
        firstSwap,
        switchAdv,
        bmf,
        wae,
        tsMs,
        updMs,
        nowMs,
        isDel,
        String(source || 'app_sync').slice(0, 32),
        payloadStr,
        userElo,
        oppMovesJson
      )
    );
    logsUpserted++;
  }

  for (const delId of delLogSet) {
    if (seenLogIds.has(delId)) continue;
    seenLogIds.add(delId);
    statements.push(
      db
        .prepare(
          `INSERT INTO battle_logs (
            screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
            timestamp_ms, updated_at, server_updated_ms, deleted, source, payload_json
          ) VALUES (?1, ?2, ?3, 'GREAT LEAGUE', 'gbl', 'LOSS', 'NEUTRAL', ?4, ?4, ?4, 1, ?5, ?6)
          ON CONFLICT(screen_name, log_id) DO UPDATE SET
            deleted = 1,
            updated_at = MAX(battle_logs.updated_at, excluded.updated_at),
            server_updated_ms = excluded.server_updated_ms
          WHERE battle_logs.deleted = 0`
        )
        .bind(
          cleanUser,
          delId,
          computeGblSeasonId(nowMs),
          nowMs,
          String(source || 'app_sync').slice(0, 32),
          JSON.stringify({ id: delId, deleted: true })
        )
    );
  }

  // 2. Upsert team presets
  const delTeamSet = new Set(
    incomingDelTeams.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenTeamIds = new Set();
  let teamsUpserted = 0;

  const teamUpsertSql = `
    INSERT INTO team_presets (
      screen_name, team_id, name, league, combat_mode, archetype,
      sort_order, updated_at, server_updated_ms, deleted, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, CASE WHEN ?7 >= 0 THEN ?7 ELSE 0 END, ?8, ?9, ?10, ?11)
    ON CONFLICT(screen_name, team_id) DO UPDATE SET
      name = excluded.name,
      league = excluded.league,
      combat_mode = excluded.combat_mode,
      archetype = excluded.archetype,
      sort_order = CASE WHEN ?7 >= 0 THEN ?7 ELSE team_presets.sort_order END,
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      payload_json = CASE WHEN excluded.deleted = 1 AND team_presets.payload_json != '' THEN team_presets.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > team_presets.updated_at
       OR (excluded.updated_at = team_presets.updated_at AND excluded.deleted = 0 AND team_presets.deleted = 0 AND excluded.payload_json != team_presets.payload_json)
       OR (excluded.deleted != team_presets.deleted AND excluded.updated_at >= team_presets.updated_at)
  `;

  for (let idx = 0; idx < incomingTeams.length; idx++) {
    const rawTeam = incomingTeams[idx];
    if (!rawTeam || typeof rawTeam !== 'object') continue;
    const teamId = String(rawTeam.id || '').trim();
    if (!teamId || teamId.length > 128 || seenTeamIds.has(teamId)) continue;
    seenTeamIds.add(teamId);

    const isDel = delTeamSet.has(teamId) || Boolean(rawTeam.deleted) ? 1 : 0;
    const rawUpd = Number(rawTeam.updatedAt);
    const updMs = Number.isFinite(rawUpd) && rawUpd > 0 ? Math.trunc(rawUpd) : 1;
    const name = String(rawTeam.name || '').trim().slice(0, 80);
    const league = String(rawTeam.league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64);
    const combatMode = normCombatModeD1(rawTeam.combatMode, teamId, league);
    const archetype = String(rawTeam.archetype || 'ABC').trim().slice(0, 24);
    const sortOrderParam =
      Number.isInteger(rawTeam.sortOrder) && rawTeam.sortOrder >= 0
        ? rawTeam.sortOrder
        : isFullTeamOrder
        ? idx
        : -1;
    const payloadStr = JSON.stringify({ ...rawTeam, combatMode });
    if (payloadStr.length > 65536) continue;

    statements.push(
      db.prepare(teamUpsertSql).bind(
        cleanUser,
        teamId,
        name,
        league,
        combatMode,
        archetype,
        sortOrderParam,
        updMs,
        nowMs,
        isDel,
        payloadStr
      )
    );
    teamsUpserted++;
  }

  for (const delTid of delTeamSet) {
    if (seenTeamIds.has(delTid)) continue;
    seenTeamIds.add(delTid);
    const rawDelTs = Number(deletedTeamTimestamps?.[delTid]);
    const delTs = Number.isFinite(rawDelTs) && rawDelTs > 0 ? Math.trunc(rawDelTs) : nowMs;
    const inferredMode = delTid.startsWith('show6-preset3-') ? 'show6' : 'gbl';
    statements.push(
      db
        .prepare(
          `INSERT INTO team_presets (
            screen_name, team_id, name, league, combat_mode, archetype,
            sort_order, updated_at, server_updated_ms, deleted, payload_json
          ) VALUES (?1, ?2, '', 'GREAT LEAGUE', ?3, 'ABC', 999, ?4, ?5, 1, ?6)
          ON CONFLICT(screen_name, team_id) DO UPDATE SET
            deleted = 1,
            updated_at = excluded.updated_at,
            server_updated_ms = excluded.server_updated_ms
          WHERE team_presets.deleted = 0 AND excluded.updated_at >= team_presets.updated_at`
        )
        .bind(cleanUser, delTid, inferredMode, delTs, nowMs, JSON.stringify({ id: delTid, deleted: true }))
    );
  }

  // 3. Upsert built pokemon specimens
  const delBuiltSet = new Set(
    incomingDelBuilt.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenBuiltIds = new Set();
  let builtPokemonUpserted = 0;

  const builtUpsertSql = `
    INSERT INTO built_pokemon (
      screen_name, pokemon_id, updated_at, server_updated_ms, deleted, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(screen_name, pokemon_id) DO UPDATE SET
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      payload_json = CASE WHEN excluded.deleted = 1 AND built_pokemon.payload_json != '' THEN built_pokemon.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > built_pokemon.updated_at
       OR excluded.deleted != built_pokemon.deleted
       OR (excluded.updated_at = built_pokemon.updated_at AND excluded.deleted = 0 AND excluded.payload_json != built_pokemon.payload_json)
  `;

  for (let i = 0; i < incomingBuilt.length && i < 2000; i++) {
    const rawBuilt = incomingBuilt[i];
    if (!rawBuilt || typeof rawBuilt !== 'object') continue;
    const pokeId = String(rawBuilt.id || '').trim();
    const speciesName = cleanPokemonSpeciesName(rawBuilt.speciesName || rawBuilt.species || '');
    if (!pokeId || pokeId.length > 128 || !speciesName || seenBuiltIds.has(pokeId)) continue;
    seenBuiltIds.add(pokeId);

    const isDel = delBuiltSet.has(pokeId) || Boolean(rawBuilt.deleted) ? 1 : 0;
    const updMs = Math.max(1, Number(rawBuilt.updatedAt) || nowMs);
    const payloadStr = JSON.stringify(rawBuilt);
    if (payloadStr.length > 4096) continue;

    statements.push(
      db.prepare(builtUpsertSql).bind(
        cleanUser,
        pokeId,
        updMs,
        nowMs,
        isDel,
        payloadStr
      )
    );
    builtPokemonUpserted++;
  }

  for (const delBid of delBuiltSet) {
    if (seenBuiltIds.has(delBid)) continue;
    seenBuiltIds.add(delBid);
    statements.push(
      db
        .prepare(
          `INSERT INTO built_pokemon (
            screen_name, pokemon_id, updated_at, server_updated_ms, deleted, payload_json
          ) VALUES (?1, ?2, ?3, ?3, 1, ?4)
          ON CONFLICT(screen_name, pokemon_id) DO UPDATE SET
            deleted = 1,
            updated_at = MAX(built_pokemon.updated_at, excluded.updated_at),
            server_updated_ms = excluded.server_updated_ms
          WHERE built_pokemon.deleted = 0`
        )
        .bind(cleanUser, delBid, nowMs, JSON.stringify({ id: delBid, deleted: true }))
    );
  }

  // Execute statements in safe D1 chunks of 60
  const CHUNK_SIZE = 60;
  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    await db.batch(statements.slice(i, i + CHUNK_SIZE));
  }

  if (incomingTeams.length > 0 || delTeamSet.size > 0 || !mergedSettingsObj._teams_digest_v1) {
    const digestRes = await computeVaultTeamsDigestFromD1(db, cleanUser);
    mergedSettingsObj._teams_digest_v1 = digestRes.digest;
  }

  let canonicalOrderAfter = null;
  if (
    acceptedIncomingOrder ||
    hasIncomingTeamOrder ||
    incomingTeams.length > 0 ||
    delTeamSet.size > 0 ||
    !mergedSettingsObj._team_order_digest_v1
  ) {
    canonicalOrderAfter = await loadCanonicalTeamOrderFromD1(db, cleanUser, mergedSettingsObj);
    mergedSettingsObj._team_order_gbl_v1 = JSON.stringify(canonicalOrderAfter.gbl);
    mergedSettingsObj._team_order_show6_v1 = JSON.stringify(canonicalOrderAfter.show6);
    mergedSettingsObj._team_order_digest_v1 = canonicalOrderAfter.digest;

    if (acceptedIncomingOrder) {
      const sortStatements = [];
      for (let i = 0; i < canonicalOrderAfter.gbl.length; i++) {
        sortStatements.push(
          db
            .prepare('UPDATE team_presets SET sort_order = ?1 WHERE screen_name = ?2 AND team_id = ?3')
            .bind(i, cleanUser, canonicalOrderAfter.gbl[i])
        );
      }
      for (let i = 0; i < canonicalOrderAfter.show6.length; i++) {
        sortStatements.push(
          db
            .prepare('UPDATE team_presets SET sort_order = ?1 WHERE screen_name = ?2 AND team_id = ?3')
            .bind(i, cleanUser, canonicalOrderAfter.show6[i])
        );
      }
      for (let i = 0; i < sortStatements.length; i += CHUNK_SIZE) {
        await db.batch(sortStatements.slice(i, i + CHUNK_SIZE));
      }
    }
  }

  // Update user_vault_state summary + server_updated_ms
  const countsRow = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM battle_logs WHERE screen_name = ?1 AND deleted = 0) AS activeLogs,
        (SELECT COUNT(*) FROM team_presets WHERE screen_name = ?1 AND deleted = 0) AS activeTeams,
        (SELECT COUNT(*) FROM built_pokemon WHERE screen_name = ?1 AND deleted = 0) AS activeBuilt`
    )
    .bind(cleanUser)
    .first();

  const totalActiveLogs = Number(countsRow?.activeLogs) || 0;
  const totalActiveTeams = Number(countsRow?.activeTeams) || 0;
  const totalActiveBuiltPokemon = Number(countsRow?.activeBuilt) || 0;

  await db
    .prepare(
      `INSERT INTO user_vault_state (
        screen_name, display_screen_name, settings_json, settings_updated_at,
        external_meta_json, external_meta_updated_at,
        migrated_from_github, migrated_at_ms, server_updated_ms, total_active_logs, total_active_teams
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
      ON CONFLICT(screen_name) DO UPDATE SET
        display_screen_name = excluded.display_screen_name,
        settings_json = excluded.settings_json,
        settings_updated_at = excluded.settings_updated_at,
        external_meta_json = excluded.external_meta_json,
        external_meta_updated_at = excluded.external_meta_updated_at,
        migrated_from_github = MAX(user_vault_state.migrated_from_github, excluded.migrated_from_github),
        migrated_at_ms = CASE WHEN user_vault_state.migrated_at_ms > 0 THEN user_vault_state.migrated_at_ms ELSE excluded.migrated_at_ms END,
        server_updated_ms = excluded.server_updated_ms,
        total_active_logs = excluded.total_active_logs,
        total_active_teams = excluded.total_active_teams`
    )
    .bind(
      cleanUser,
      cleanUser,
      JSON.stringify(mergedSettingsObj),
      mergedSettingsUpdAt,
      JSON.stringify(mergedExternalMetaObj),
      mergedExternalMetaUpdAt,
      migFlag,
      migAt,
      nowMs,
      totalActiveLogs,
      totalActiveTeams
    )
    .run();

  const serverTeamOrderOut = canonicalOrderAfter
    ? {
        gbl: canonicalOrderAfter.gbl,
        gblUpdatedAt: canonicalOrderAfter.gblUpdatedAt,
        show6: canonicalOrderAfter.show6,
        show6UpdatedAt: canonicalOrderAfter.show6UpdatedAt,
      }
    : {
        gbl: parseStoredOrderIdsD1(mergedSettingsObj._team_order_gbl_v1),
        gblUpdatedAt: Math.trunc(Number(mergedSettingsObj._team_order_gbl_updated_at_v1) || 0),
        show6: parseStoredOrderIdsD1(mergedSettingsObj._team_order_show6_v1),
        show6UpdatedAt: Math.trunc(Number(mergedSettingsObj._team_order_show6_updated_at_v1) || 0),
      };

  return {
    wroteAnything: true,
    prevServerUpdatedMs,
    serverUpdatedMs: nowMs,
    serverTeamsDigest: String(mergedSettingsObj._teams_digest_v1 || ''),
    serverTeamOrder: serverTeamOrderOut,
    serverTeamOrderDigest: String(
      mergedSettingsObj._team_order_digest_v1 ||
        computeTeamOrderDigestD1(serverTeamOrderOut.gbl, serverTeamOrderOut.show6)
    ),
    logsUpserted,
    teamsUpserted,
    builtPokemonUpserted,
    totalActiveLogs,
    totalActiveTeams,
    totalActiveBuiltPokemon,
    pushedLogIds: Array.from(seenLogIds),
    pushedTeamIds: Array.from(seenTeamIds),
    pushedBuiltPokemonIds: Array.from(seenBuiltIds),
    pushedSettings: hasSettingsIncoming,
    pushedExternalMeta: hasExternalMetaIncoming,
    externalMetaMergedFromServer,
  };
}

function normLeagueForD1TeamSig(rawLeague) {
  const s = String(rawLeague ?? '')
    .trim()
    .replace(/\s*\(\d+\)\s*$/, '')
    .trim()
    .toUpperCase();
  return s || 'GREAT LEAGUE';
}

function normCombatModeD1(rawMode, rawId = '', rawLeague = '') {
  const m = String(rawMode ?? '').trim().toLowerCase();
  const id = String(rawId ?? '').trim();
  const lg = String(rawLeague ?? '').trim().toUpperCase();
  if (m === 'show6' || id.startsWith('show6-preset3-') || lg.includes('SHOW 6')) {
    return 'show6';
  }
  return 'gbl';
}

function computeCanonicalTeamContentSigD1(rawTeam, fallbackLeague = 'GREAT LEAGUE', fallbackMode = 'gbl') {
  const mode = normCombatModeD1(rawTeam?.combatMode || fallbackMode, rawTeam?.id || '', rawTeam?.league || fallbackLeague);
  const name = String(rawTeam?.name ?? '').trim();
  const league = normLeagueForD1TeamSig(rawTeam?.league || fallbackLeague);
  const assignedSet = new Set([league]);
  if (Array.isArray(rawTeam?.assignedLeagues)) {
    for (const al of rawTeam.assignedLeagues) {
      const n = normLeagueForD1TeamSig(al);
      if (n) assignedSet.add(n);
    }
  }
  const assigned = Array.from(assignedSet)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .join(',');
  const archetype = String(rawTeam?.archetype ?? 'ABC').trim().toUpperCase() || 'ABC';
  const rawPoke = Array.isArray(rawTeam?.pokemon) ? rawTeam.pokemon : [];
  const slots = rawPoke
    .slice(0, 3)
    .map((s) => {
      const sName = String(s?.name ?? '').trim();
      const cpVal = Math.trunc(Number(s?.cp) || 0);
      const fast = String(s?.fastMove ?? '').trim();
      const c1 = String(s?.chargedMove1 ?? '').trim();
      const c2 = String(s?.chargedMove2 ?? '').trim();
      const ivs = String(s?.ivs ?? '').trim();
      const hasPlus = s?.plusMoveLevel !== null && s?.plusMoveLevel !== undefined && Number.isFinite(Number(s.plusMoveLevel));
      const plusLvl = hasPlus ? Math.trunc(Number(s.plusMoveLevel)) : 4;
      const bb = s?.isBestBuddy ? 1 : 0;
      const mega = String(s?.megaFormName ?? '').trim();
      return `${sName}~${cpVal}~${fast}~${c1}~${c2}~${ivs}~${plusLvl}~${bb}~${mega}`;
    })
    .join('||');
  const customNote = String(rawTeam?.customCoachingAdvice ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 500);
  return customNote
    ? `${mode}|${name}|${league}|${assigned}|${archetype}|${slots}|${customNote}`
    : `${mode}|${name}|${league}|${assigned}|${archetype}|${slots}`;
}

function computeVaultTeamsDigestFromListD1(activeTeams) {
  const entries = [];
  for (const t of activeTeams || []) {
    const id = String(t?.id ?? t?.team_id ?? '').trim();
    if (!id) continue;
    const sig = computeCanonicalTeamContentSigD1(t, t?.league, t?.combatMode ?? t?.combat_mode);
    entries.push({ id, entry: `${id}:${sig}` });
  }
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const payload = entries.map((e) => e.entry).join('\n');
  let h1 = 0x811c9dc5 | 0;
  let h2 = 0x9e3779b9 | 0;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + 1), 0x85ebca6b | 0);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${entries.length}:${hex1}${hex2}`;
}

async function computeVaultTeamsDigestFromD1(db, cleanUser) {
  const rowsRes = await db
    .prepare(
      `SELECT team_id, league, combat_mode, payload_json
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const rows = rowsRes?.results || [];
  const teams = [];
  for (const r of rows) {
    let payload = null;
    if (r.payload_json) {
      try {
        payload = JSON.parse(r.payload_json);
      } catch (_) {}
    }
    if (payload && typeof payload === 'object') {
      teams.push({
        ...payload,
        id: String(payload.id || r.team_id || '').trim(),
        league: payload.league || r.league || 'GREAT LEAGUE',
        combatMode: payload.combatMode || r.combat_mode || 'gbl',
      });
    }
  }
  return {
    digest: computeVaultTeamsDigestFromListD1(teams),
    activeCount: teams.length,
  };
}

function sanitizeOrderIdListD1(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const id = String(item || '').trim();
    if (!id || id.length > 128 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 400) break;
  }
  return out;
}

function parseStoredOrderIdsD1(rawJsonStr) {
  if (!rawJsonStr || typeof rawJsonStr !== 'string') return [];
  try {
    const parsed = JSON.parse(rawJsonStr);
    return sanitizeOrderIdListD1(parsed);
  } catch (_) {
    return [];
  }
}

function computeTeamOrderDigestD1(gblIds, show6Ids) {
  const cleanGbl = sanitizeOrderIdListD1(gblIds);
  const cleanShow6 = sanitizeOrderIdListD1(show6Ids);
  const payload = `${cleanGbl.join(',')}|${cleanShow6.join(',')}`;
  let h1 = 0x811c9dc5 | 0;
  let h2 = 0x9e3779b9 | 0;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + 1), 0x85ebca6b | 0);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${cleanGbl.length}:${cleanShow6.length}:${hex1}${hex2}`;
}

async function loadCanonicalTeamOrderFromD1(db, cleanUser, stateSettingsObj = {}) {
  const rowsRes = await db
    .prepare(
      `SELECT team_id, combat_mode, league
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       ORDER BY sort_order ASC, updated_at DESC
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const rows = rowsRes?.results || [];
  const sqlGblIds = [];
  const sqlShow6Ids = [];
  for (const r of rows) {
    const id = String(r?.team_id || '').trim();
    if (!id) continue;
    if (normCombatModeD1(r.combat_mode, id, r.league) === 'show6') {
      sqlShow6Ids.push(id);
    } else {
      sqlGblIds.push(id);
    }
  }

  const mergeStoredWithActive = (storedRawJson, sqlActiveIds) => {
    const activeSet = new Set(sqlActiveIds);
    const stored = parseStoredOrderIdsD1(storedRawJson);
    const out = [];
    const seen = new Set();
    for (const id of stored) {
      if (activeSet.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    for (const id of sqlActiveIds) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  };

  const gbl = mergeStoredWithActive(stateSettingsObj._team_order_gbl_v1, sqlGblIds);
  const show6 = mergeStoredWithActive(stateSettingsObj._team_order_show6_v1, sqlShow6Ids);
  const gblUpdatedAt = Math.trunc(Number(stateSettingsObj._team_order_gbl_updated_at_v1) || 0);
  const show6UpdatedAt = Math.trunc(Number(stateSettingsObj._team_order_show6_updated_at_v1) || 0);
  return {
    gbl,
    gblUpdatedAt,
    show6,
    show6UpdatedAt,
    digest: computeTeamOrderDigestD1(gbl, show6),
  };
}

function getD1LeagueCpCap(rawLeague) {
  const u = String(rawLeague || '').trim().toUpperCase();
  if (!u) return 1500;
  if (u.includes('LITTLE') || u.includes('500')) return 500;
  if (u.includes('MASTER') || u.includes('10000')) return 10000;
  if (u.includes('ULTRA') || u.includes('CAULDRON') || u.includes('2500')) return 2500;
  return 1500;
}

function stripLeagueAffixForD1TeamMerge(rawName) {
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
}

function buildV761D1TeamMergeKey(row, payload) {
  const mons = Array.isArray(payload?.pokemon) ? payload.pokemon : [];
  if (mons.length < 3) return null;
  const leagueStr = String(payload?.league || row?.league || 'GREAT LEAGUE').trim();
  const mode =
    String(payload?.combatMode || row?.combat_mode || '').toLowerCase() === 'show6' ||
    leagueStr.toUpperCase().includes('SHOW 6')
      ? 'show6'
      : 'gbl';
  const cpCap = getD1LeagueCpCap(leagueStr);
  const slotSigs = mons.slice(0, 3).map((m) => {
    const n = String(m?.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const f = String(m?.fastMove || '').trim().toLowerCase();
    const c1 = String(m?.chargedMove1 || '').trim().toLowerCase();
    const c2 = String(m?.chargedMove2 || '').trim().toLowerCase();
    return `${n}|${f}|${c1}|${c2}`;
  });
  return `${mode}|${cpCap}|${slotSigs.join('||')}`;
}

async function maybeRunV761MultiMetaMergeInD1(db, screenName) {
  if (!db) return { didMerge: false, mergeServerMs: 0 };
  const cleanUser = sanitizeScreenName(screenName);
  if (!cleanUser) return { didMerge: false, mergeServerMs: 0 };

  const existingState = await db
    .prepare(
      `SELECT display_screen_name, settings_json, settings_updated_at, migrated_from_github,
              migrated_at_ms, server_updated_ms, total_active_logs
       FROM user_vault_state WHERE screen_name = ?1`
    )
    .bind(cleanUser)
    .first();

  let settingsObj = {};
  if (existingState?.settings_json) {
    try {
      settingsObj = sanitizeVaultSettingsForD1(JSON.parse(existingState.settings_json));
    } catch (_) {
      settingsObj = {};
    }
  }
  if (settingsObj._v761_multi_meta_merged === '1') {
    return { didMerge: false, mergeServerMs: 0 };
  }

  const teamsRes = await db
    .prepare(
      `SELECT team_id, name, league, combat_mode, updated_at, server_updated_ms, payload_json
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       ORDER BY sort_order ASC, updated_at DESC
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const activeTeams = teamsRes?.results || [];
  if (activeTeams.length === 0) {
    return { didMerge: false, mergeServerMs: 0 };
  }

  const groups = new Map();
  for (const row of activeTeams) {
    let payload = null;
    try {
      payload = row.payload_json ? JSON.parse(row.payload_json) : null;
    } catch (_) {
      payload = null;
    }
    if (!payload || typeof payload !== 'object') continue;
    const key = buildV761D1TeamMergeKey(row, payload);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ row, payload });
  }

  const dupGroups = Array.from(groups.values()).filter((g) => g.length >= 2);
  if (dupGroups.length === 0) {
    if (existingState) {
      settingsObj._v761_multi_meta_merged = '1';
      await db
        .prepare('UPDATE user_vault_state SET settings_json = ?1 WHERE screen_name = ?2')
        .bind(JSON.stringify(settingsObj), cleanUser)
        .run();
    }
    return { didMerge: false, mergeServerMs: 0 };
  }

  const logsRes = await db
    .prepare(
      `SELECT log_id, updated_at, payload_json
       FROM battle_logs
       WHERE screen_name = ?1 AND deleted = 0
       LIMIT 5000`
    )
    .bind(cleanUser)
    .all();
  const activeLogs = logsRes?.results || [];
  const logCountsByPreset = new Map();
  const parsedLogs = [];
  for (const lRow of activeLogs) {
    let lPayload = null;
    try {
      lPayload = lRow.payload_json ? JSON.parse(lRow.payload_json) : null;
    } catch (_) {
      lPayload = null;
    }
    const pid = String(lPayload?.presetId || '').trim();
    if (pid) {
      logCountsByPreset.set(pid, (logCountsByPreset.get(pid) || 0) + 1);
    }
    parsedLogs.push({ lRow, lPayload, pid });
  }

  const prevSrvMs = Number(existingState?.server_updated_ms) || 0;
  const mergeMs = Math.max(Date.now() + 2, prevSrvMs + 2);
  const statements = [];
  const redirectMap = new Map();

  for (const group of dupGroups) {
    const scored = [...group].sort((a, b) => {
      const aSel = a.payload.isSelected ? 1 : 0;
      const bSel = b.payload.isSelected ? 1 : 0;
      if (bSel !== aSel) return bSel - aSel;
      const aLogs = logCountsByPreset.get(a.row.team_id) || 0;
      const bLogs = logCountsByPreset.get(b.row.team_id) || 0;
      if (bLogs !== aLogs) return bLogs - aLogs;
      return (Number(b.row.updated_at) || 0) - (Number(a.row.updated_at) || 0);
    });
    const survivor = scored[0];
    const survivorId = survivor.row.team_id;
    const survivorLeague = String(survivor.payload.league || survivor.row.league || 'GREAT LEAGUE').trim();

    const combinedAssigned = [];
    const seenAssigned = new Set();
    const addMeta = (lg) => {
      const s = String(lg || '').trim();
      if (!s) return;
      const low = s.toLowerCase();
      if (seenAssigned.has(low)) return;
      seenAssigned.add(low);
      combinedAssigned.push(s);
    };
    addMeta(survivorLeague);
    if (Array.isArray(survivor.payload.assignedLeagues)) {
      survivor.payload.assignedLeagues.forEach(addMeta);
    }
    for (const item of scored) {
      addMeta(item.payload.league || item.row.league);
      if (Array.isArray(item.payload.assignedLeagues)) {
        item.payload.assignedLeagues.forEach(addMeta);
      }
    }

    const strippedStems = new Map();
    for (const item of scored) {
      const st = stripLeagueAffixForD1TeamMerge(item.payload.name || item.row.name);
      if (st.length >= 2) {
        const lk = st.toLowerCase();
        if (!strippedStems.has(lk)) strippedStems.set(lk, { label: st, count: 0 });
        strippedStems.get(lk).count++;
      }
    }
    let cleanName = String(survivor.payload.name || survivor.row.name || 'Team').trim();
    const bestStem = Array.from(strippedStems.values()).sort((a, b) => b.count - a.count)[0];
    if (bestStem && bestStem.count >= 2) {
      cleanName = bestStem.label.slice(0, 120);
    }

    const updatedSurvivorPayload = {
      ...survivor.payload,
      name: cleanName,
      league: survivorLeague,
      assignedLeagues: combinedAssigned,
      updatedAt: mergeMs,
    };
    statements.push(
      db
        .prepare(
          `UPDATE team_presets
           SET name = ?1, updated_at = ?2, server_updated_ms = ?2, payload_json = ?3
           WHERE screen_name = ?4 AND team_id = ?5`
        )
        .bind(cleanName.slice(0, 120), mergeMs, JSON.stringify(updatedSurvivorPayload), cleanUser, survivorId)
    );

    for (let i = 1; i < scored.length; i++) {
      const dupId = scored[i].row.team_id;
      if (!dupId || dupId === survivorId) continue;
      redirectMap.set(dupId, survivorId);
      statements.push(
        db
          .prepare(
            `UPDATE team_presets
             SET deleted = 1, updated_at = ?1, server_updated_ms = ?1
             WHERE screen_name = ?2 AND team_id = ?3`
          )
          .bind(mergeMs, cleanUser, dupId)
      );
    }
  }

  for (const { lRow, lPayload, pid } of parsedLogs) {
    if (!pid || !redirectMap.has(pid) || !lPayload) continue;
    const newPresetId = redirectMap.get(pid);
    const updatedLogPayload = {
      ...lPayload,
      presetId: newPresetId,
      updatedAt: mergeMs,
    };
    statements.push(
      db
        .prepare(
          `UPDATE battle_logs
           SET updated_at = ?1, server_updated_ms = ?1, payload_json = ?2
           WHERE screen_name = ?3 AND log_id = ?4`
        )
        .bind(mergeMs, JSON.stringify(updatedLogPayload), cleanUser, lRow.log_id)
    );
  }

  const CHUNK_SIZE = 60;
  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    await db.batch(statements.slice(i, i + CHUNK_SIZE));
  }

  settingsObj._v761_multi_meta_merged = '1';
  const digestAfterMerge = await computeVaultTeamsDigestFromD1(db, cleanUser);
  settingsObj._teams_digest_v1 = digestAfterMerge.digest;
  const orderAfterMerge = await loadCanonicalTeamOrderFromD1(db, cleanUser, settingsObj);
  settingsObj._team_order_gbl_v1 = JSON.stringify(orderAfterMerge.gbl);
  settingsObj._team_order_show6_v1 = JSON.stringify(orderAfterMerge.show6);
  settingsObj._team_order_digest_v1 = orderAfterMerge.digest;
  const remainingTeams = Math.max(0, activeTeams.length - redirectMap.size);
  await db
    .prepare(
      `UPDATE user_vault_state
       SET settings_json = ?1,
           server_updated_ms = ?2,
           total_active_teams = ?3
       WHERE screen_name = ?4`
    )
    .bind(JSON.stringify(settingsObj), mergeMs, remainingTeams, cleanUser)
    .run();

  return { didMerge: true, mergeServerMs: mergeMs };
}

async function pullVaultDeltasFromD1(
  db,
  screenName,
  {
    sinceServerMs = 0,
    isPaidOrAlumni = false,
    prevServerUpdatedMs = 0,
    writeServerUpdatedMs = 0,
    pushedLogIds = [],
    pushedTeamIds = [],
    pushedBuiltPokemonIds = [],
    pushedSettings = false,
    pushedExternalMeta = false,
    externalMetaMergedFromServer = false,
    clientTeamsDigest = '',
    clientTeamOrderDigest = '',
    requestFullTeamSnapshot = false,
  } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  await ensureBuiltPokemonTable(db);
  await ensureUserVaultExternalMetaColumns(db);
  const cleanUser = sanitizeScreenName(screenName);
  const sinceMs = Math.max(0, Number(sinceServerMs) || 0);

  // 1-Row Short-Circuit Check on user_vault_state (1 row read out of 5M/day when caught up!)
  const stateRow = await db
    .prepare(
      `SELECT display_screen_name, settings_json, settings_updated_at,
              external_meta_json, external_meta_updated_at,
              migrated_from_github, server_updated_ms, total_active_logs, total_active_teams
       FROM user_vault_state WHERE screen_name = ?1`
    )
    .bind(cleanUser)
    .first();

  if (!stateRow) {
    return {
      shortCircuited: true,
      serverSyncMs: 0,
      serverTeamsDigest: '',
      serverTeamOrderDigest: '',
      teamOrder: { gbl: [], gblUpdatedAt: 0, show6: [], show6UpdatedAt: 0 },
      teamsSnapshotFull: Boolean(requestFullTeamSnapshot || sinceMs === 0),
      settings: {},
      settingsUpdatedAt: 0,
      externalMetaSnapshots: {},
      externalMetaUpdatedAt: 0,
      migratedFromGithub: false,
      totalActiveLogs: 0,
      totalActiveTeams: 0,
      totalActiveBuiltPokemon: 0,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
    };
  }

  let stateSettingsObj = {};
  if (stateRow.settings_json) {
    try {
      stateSettingsObj = sanitizeVaultSettingsForD1(JSON.parse(stateRow.settings_json));
    } catch (_) {
      stateSettingsObj = {};
    }
  }
  let storedTeamsDigest = String(stateSettingsObj._teams_digest_v1 || '').trim();
  const activeTeamsCountHint = Number(stateRow.total_active_teams) || 0;
  let stateBackfilled = false;
  let backfilledCountHint = activeTeamsCountHint;
  if (!storedTeamsDigest) {
    const backfill = await computeVaultTeamsDigestFromD1(db, cleanUser);
    storedTeamsDigest = backfill.digest;
    backfilledCountHint = backfill.activeCount;
    stateSettingsObj._teams_digest_v1 = storedTeamsDigest;
    stateBackfilled = true;
  }

  let storedTeamOrderDigest = String(stateSettingsObj._team_order_digest_v1 || '').trim();
  let serverTeamOrderPayload = {
    gbl: parseStoredOrderIdsD1(stateSettingsObj._team_order_gbl_v1),
    gblUpdatedAt: Math.trunc(Number(stateSettingsObj._team_order_gbl_updated_at_v1) || 0),
    show6: parseStoredOrderIdsD1(stateSettingsObj._team_order_show6_v1),
    show6UpdatedAt: Math.trunc(Number(stateSettingsObj._team_order_show6_updated_at_v1) || 0),
  };
  if (!storedTeamOrderDigest) {
    const orderBackfill = await loadCanonicalTeamOrderFromD1(db, cleanUser, stateSettingsObj);
    storedTeamOrderDigest = orderBackfill.digest;
    stateSettingsObj._team_order_gbl_v1 = JSON.stringify(orderBackfill.gbl);
    stateSettingsObj._team_order_show6_v1 = JSON.stringify(orderBackfill.show6);
    stateSettingsObj._team_order_digest_v1 = storedTeamOrderDigest;
    serverTeamOrderPayload = {
      gbl: orderBackfill.gbl,
      gblUpdatedAt: orderBackfill.gblUpdatedAt,
      show6: orderBackfill.show6,
      show6UpdatedAt: orderBackfill.show6UpdatedAt,
    };
    stateBackfilled = true;
  }

  if (stateBackfilled) {
    try {
      await db
        .prepare('UPDATE user_vault_state SET settings_json = ?1, total_active_teams = ?2 WHERE screen_name = ?3')
        .bind(JSON.stringify(stateSettingsObj), backfilledCountHint, cleanUser)
        .run();
    } catch (_) {}
  }

  const cleanClientDigest = String(clientTeamsDigest || '').trim();
  const teamsNeedFullSnapshot =
    Boolean(requestFullTeamSnapshot) ||
    sinceMs === 0 ||
    (cleanClientDigest.length > 0 && cleanClientDigest !== storedTeamsDigest);

  const cleanClientOrderDigest = String(clientTeamOrderDigest || '').trim();
  const orderDigestMismatch =
    cleanClientOrderDigest.length > 0 && cleanClientOrderDigest !== storedTeamOrderDigest;

  const serverUpdatedMs = Number(stateRow.server_updated_ms) || 0;
  const cursorCaughtUp =
    sinceMs > 0 &&
    (serverUpdatedMs <= sinceMs ||
      (writeServerUpdatedMs > 0 && prevServerUpdatedMs <= sinceMs));

  // Short-circuit only when both cursor is caught up AND both team digests match!
  if (!teamsNeedFullSnapshot && !orderDigestMismatch && cursorCaughtUp) {
    return {
      shortCircuited: true,
      serverSyncMs: serverUpdatedMs,
      serverTeamsDigest: storedTeamsDigest,
      serverTeamOrderDigest: storedTeamOrderDigest,
      teamOrder: serverTeamOrderPayload,
      teamsSnapshotFull: false,
      settings: null,
      settingsUpdatedAt: Number(stateRow.settings_updated_at) || 0,
      externalMetaSnapshots: null,
      externalMetaUpdatedAt: Number(stateRow.external_meta_updated_at) || 0,
      migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
      totalActiveLogs: Number(stateRow.total_active_logs) || 0,
      totalActiveTeams: backfilledCountHint,
      totalActiveBuiltPokemon: null,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
    };
  }

  // Ultra-fast order-only response path (avoids scanning battle_logs when only order differs)
  if (!teamsNeedFullSnapshot && orderDigestMismatch && cursorCaughtUp) {
    return {
      shortCircuited: false,
      serverSyncMs: serverUpdatedMs,
      serverTeamsDigest: storedTeamsDigest,
      serverTeamOrderDigest: storedTeamOrderDigest,
      teamOrder: serverTeamOrderPayload,
      teamsSnapshotFull: false,
      settings: null,
      settingsUpdatedAt: Number(stateRow.settings_updated_at) || 0,
      externalMetaSnapshots: null,
      externalMetaUpdatedAt: Number(stateRow.external_meta_updated_at) || 0,
      migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
      totalActiveLogs: Number(stateRow.total_active_logs) || 0,
      totalActiveTeams: backfilledCountHint,
      totalActiveBuiltPokemon: null,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
    };
  }

  let parsedSettings = null;
  const stateSettingsUpdAt = Number(stateRow.settings_updated_at) || 0;
  if (stateRow.settings_json && (!pushedSettings || sinceMs === 0 || stateSettingsUpdAt > sinceMs)) {
    parsedSettings = { ...stateSettingsObj };
  }

  let parsedExternalMeta = null;
  const stateExtMetaUpdAt = Number(stateRow.external_meta_updated_at) || 0;
  if (
    stateRow.external_meta_json &&
    (sinceMs === 0 || (!pushedExternalMeta && stateExtMetaUpdAt > sinceMs) || externalMetaMergedFromServer)
  ) {
    try {
      parsedExternalMeta = sanitizeExternalMetaSnapshotsForD1(JSON.parse(stateRow.external_meta_json));
    } catch (_) {
      parsedExternalMeta = null;
    }
  }

  // Free Tier vs Paid/Alumni retention window (Free = Current Season + 14d grace; Paid/Alumni = Unlimited Lifetime)
  const minTimestampMs = isPaidOrAlumni
    ? 0
    : Math.max(0, getActiveGblSeasonWindow().startMs - 14 * 86400000);

  const logsQuery = isPaidOrAlumni
    ? db
        .prepare(
          `SELECT log_id, deleted, server_updated_ms, payload_json
           FROM battle_logs
           WHERE screen_name = ?1 AND server_updated_ms > ?2
           ORDER BY timestamp_ms DESC
           LIMIT 5000`
        )
        .bind(cleanUser, sinceMs)
    : db
        .prepare(
          `SELECT log_id, deleted, server_updated_ms, payload_json
           FROM battle_logs
           WHERE screen_name = ?1 AND server_updated_ms > ?2
             AND (deleted = 1 OR timestamp_ms >= ?3)
           ORDER BY timestamp_ms DESC
           LIMIT 2000`
        )
        .bind(cleanUser, sinceMs, minTimestampMs);

  const teamsQuery = teamsNeedFullSnapshot
    ? db
        .prepare(
          `SELECT team_id, name, league, combat_mode, updated_at, deleted, server_updated_ms, payload_json
           FROM team_presets
           WHERE screen_name = ?1
           ORDER BY deleted ASC, sort_order ASC, updated_at DESC
           LIMIT 500`
        )
        .bind(cleanUser)
    : db
        .prepare(
          `SELECT team_id, name, league, combat_mode, updated_at, deleted, server_updated_ms, payload_json
           FROM team_presets
           WHERE screen_name = ?1 AND server_updated_ms > ?2
           ORDER BY sort_order ASC, updated_at DESC
           LIMIT 500`
        )
        .bind(cleanUser, sinceMs);

  const builtQuery = db
    .prepare(
      `SELECT pokemon_id, deleted, server_updated_ms, payload_json
       FROM built_pokemon
       WHERE screen_name = ?1 AND server_updated_ms > ?2
       ORDER BY updated_at DESC
       LIMIT 1000`
    )
    .bind(cleanUser, sinceMs);

  const builtCountQuery = db
    .prepare(
      `SELECT COUNT(*) AS activeBuilt
       FROM built_pokemon
       WHERE screen_name = ?1 AND deleted = 0`
    )
    .bind(cleanUser);

  const [logsRes, teamsRes, builtRes, builtCountRes] = await db.batch([
    logsQuery,
    teamsQuery,
    builtQuery,
    builtCountQuery,
  ]);

  const pushedLogSet = new Set(Array.isArray(pushedLogIds) ? pushedLogIds : []);
  const pushedTeamSet = new Set(Array.isArray(pushedTeamIds) ? pushedTeamIds : []);
  const pushedBuiltSet = new Set(Array.isArray(pushedBuiltPokemonIds) ? pushedBuiltPokemonIds : []);

  const upsertedLogs = [];
  const deletedLogIds = [];
  for (const r of logsRes?.results || []) {
    if (
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedLogSet.has(r.log_id)
    ) {
      continue;
    }
    if (Number(r.deleted) === 1) {
      deletedLogIds.push(r.log_id);
    } else if (r.payload_json) {
      try {
        upsertedLogs.push(JSON.parse(r.payload_json));
      } catch (_) {}
    }
  }

  const upsertedTeams = [];
  const deletedTeamIds = [];
  const deletedTeamMeta = [];
  for (const r of teamsRes?.results || []) {
    if (
      !teamsNeedFullSnapshot &&
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedTeamSet.has(r.team_id)
    ) {
      continue;
    }
    let parsedTeam = null;
    if (r.payload_json) {
      try {
        parsedTeam = JSON.parse(r.payload_json);
      } catch (_) {}
    }
    if (Number(r.deleted) === 1) {
      deletedTeamIds.push(r.team_id);
      deletedTeamMeta.push({
        id: r.team_id,
        name: String(parsedTeam?.name || r.name || '').trim(),
        league: String(parsedTeam?.league || r.league || 'GREAT LEAGUE').trim(),
        combatMode: normCombatModeD1(parsedTeam?.combatMode || r.combat_mode, r.team_id, parsedTeam?.league || r.league),
        updatedAt: Number(r.updated_at) || Number(r.server_updated_ms) || 0,
      });
    } else if (parsedTeam && typeof parsedTeam === 'object') {
      const normalizedMode = normCombatModeD1(parsedTeam.combatMode || r.combat_mode, r.team_id, parsedTeam.league || r.league);
      upsertedTeams.push({ ...parsedTeam, combatMode: normalizedMode });
    }
  }

  const upsertedBuiltPokemon = [];
  const deletedBuiltPokemonIds = [];
  for (const r of builtRes?.results || []) {
    if (
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedBuiltSet.has(r.pokemon_id)
    ) {
      continue;
    }
    if (Number(r.deleted) === 1) {
      deletedBuiltPokemonIds.push(r.pokemon_id);
    } else if (r.payload_json) {
      try {
        upsertedBuiltPokemon.push(JSON.parse(r.payload_json));
      } catch (_) {}
    }
  }

  return {
    shortCircuited: false,
    serverSyncMs: serverUpdatedMs,
    serverTeamsDigest: storedTeamsDigest,
    serverTeamOrderDigest: storedTeamOrderDigest,
    teamOrder: serverTeamOrderPayload,
    teamsSnapshotFull: teamsNeedFullSnapshot,
    settings: parsedSettings,
    settingsUpdatedAt: stateSettingsUpdAt,
    externalMetaSnapshots: parsedExternalMeta,
    externalMetaUpdatedAt: stateExtMetaUpdAt,
    migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
    totalActiveLogs: Number(stateRow.total_active_logs) || 0,
    totalActiveTeams: Number(stateRow.total_active_teams) || 0,
    totalActiveBuiltPokemon: Number(builtCountRes?.results?.[0]?.activeBuilt) || 0,
    upsertedLogs,
    deletedLogIds,
    upsertedTeams,
    deletedTeamIds,
    deletedTeamMeta,
    upsertedBuiltPokemon,
    deletedBuiltPokemonIds,
  };
}

async function queryGlobalMetaSummaryFromD1(
  db,
  { league = '', seasonId = '', combatMode = '', sinceDays = 0, topLimit = 40 } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  const conditions = ['deleted = 0'];
  const binds = [];

  if (league) {
    binds.push(String(league).trim().toUpperCase());
    conditions.push(`league = ?${binds.length}`);
  }
  if (seasonId) {
    binds.push(String(seasonId).trim());
    conditions.push(`season_id = ?${binds.length}`);
  }
  if (combatMode) {
    binds.push(String(combatMode).trim().toLowerCase());
    conditions.push(`combat_mode = ?${binds.length}`);
  }
  if (Number(sinceDays) > 0) {
    const cutoff = Date.now() - Number(sinceDays) * 86400000;
    binds.push(cutoff);
    conditions.push(`timestamp_ms >= ?${binds.length}`);
  }

  const whereClause = conditions.join(' AND ');
  const lim = Math.min(Math.max(5, Number(topLimit) || 40), 150);

  const qTotals = db
    .prepare(
      `SELECT
        COUNT(*) AS totalBattles,
        COUNT(DISTINCT screen_name) AS uniqueTrainers,
        MIN(timestamp_ms) AS earliestBattleMs,
        MAX(timestamp_ms) AS latestBattleMs,
        ROUND(AVG(CASE WHEN result = 'WIN' THEN 100.0 ELSE 0.0 END), 2) AS avgUserWinRatePct,
        ROUND(AVG(bmf_score), 3) AS avgBmfScore,
        ROUND(AVG(exec_wae), 3) AS avgExecWae
       FROM battle_logs
       WHERE ${whereClause}`
    )
    .bind(...binds);

  const qByLeague = db
    .prepare(
      `SELECT league, season_id AS seasonId, COUNT(*) AS battles, COUNT(DISTINCT screen_name) AS trainers
       FROM battle_logs
       WHERE ${whereClause}
       GROUP BY league, season_id
       ORDER BY battles DESC`
    )
    .bind(...binds);

  const qOppLeads = db
    .prepare(
      `SELECT
        opp_lead AS species,
        COUNT(*) AS count,
        SUM(CASE WHEN result = 'LOSS' THEN 1 ELSE 0 END) AS oppWins,
        SUM(CASE WHEN result = 'WIN' THEN 1 ELSE 0 END) AS userWins
       FROM battle_logs
       WHERE ${whereClause} AND opp_lead != ''
       GROUP BY opp_lead
       ORDER BY count DESC
       LIMIT ${lim}`
    )
    .bind(...binds);

  const qOppOverall = db
    .prepare(
      `WITH slots AS (
        SELECT opp_lead AS species, result FROM battle_logs WHERE ${whereClause} AND opp_lead != ''
        UNION ALL
        SELECT opp_back1 AS species, result FROM battle_logs WHERE ${whereClause} AND opp_back1 != ''
        UNION ALL
        SELECT opp_back2 AS species, result FROM battle_logs WHERE ${whereClause} AND opp_back2 != ''
      )
      SELECT
        species,
        COUNT(*) AS appearances,
        SUM(CASE WHEN result = 'LOSS' THEN 1 ELSE 0 END) AS oppWins
      FROM slots
      GROUP BY species
      ORDER BY appearances DESC
      LIMIT ${lim}`
    )
    .bind(...binds, ...binds, ...binds);

  const qOppCores = db
    .prepare(
      `WITH cores AS (
        SELECT opp_lead AS leadSpecies, opp_back1 AS backSpecies FROM battle_logs WHERE ${whereClause} AND opp_lead != '' AND opp_back1 != ''
        UNION ALL
        SELECT opp_lead AS leadSpecies, opp_back2 AS backSpecies FROM battle_logs WHERE ${whereClause} AND opp_lead != '' AND opp_back2 != ''
      )
      SELECT leadSpecies, backSpecies, COUNT(*) AS count
      FROM cores
      GROUP BY leadSpecies, backSpecies
      ORDER BY count DESC
      LIMIT ${lim}`
    )
    .bind(...binds, ...binds);

  const qTrainers = db
    .prepare(
      `SELECT screen_name AS screenName, total_active_logs AS activeLogs, total_active_teams AS activeTeams,
              migrated_from_github AS migratedFromGithub, server_updated_ms AS lastSyncedMs
       FROM user_vault_state
       ORDER BY total_active_logs DESC`
    );

  const [resTotals, resLeagues, resLeads, resOverall, resCores, resTrainers] = await db.batch([
    qTotals,
    qByLeague,
    qOppLeads,
    qOppOverall,
    qOppCores,
    qTrainers,
  ]);

  const totals = (resTotals?.results && resTotals.results[0]) || {
    totalBattles: 0,
    uniqueTrainers: 0,
  };
  const totalBattlesNum = Math.max(1, Number(totals.totalBattles) || 0);

  return {
    generatedAt: new Date().toISOString(),
    filters: { league: league || 'ALL', seasonId: seasonId || 'ALL', combatMode: combatMode || 'ALL', sinceDays: Number(sinceDays) || 0 },
    totals,
    trainers: resTrainers?.results || [],
    byLeagueAndSeason: resLeagues?.results || [],
    opponentLeads: (resLeads?.results || []).map((r) => ({
      species: r.species,
      count: Number(r.count) || 0,
      usagePct: Number((((Number(r.count) || 0) * 100) / totalBattlesNum).toFixed(2)),
      oppWinRatePct: Number(
        (((Number(r.oppWins) || 0) * 100) / Math.max(1, Number(r.count) || 1)).toFixed(1)
      ),
    })),
    opponentOverallUsage: (resOverall?.results || []).map((r) => ({
      species: r.species,
      appearances: Number(r.appearances) || 0,
      teamPresencePct: Number((((Number(r.appearances) || 0) * 100) / totalBattlesNum).toFixed(2)),
      oppWinRatePct: Number(
        (((Number(r.oppWins) || 0) * 100) / Math.max(1, Number(r.appearances) || 1)).toFixed(1)
      ),
    })),
    empiricalLeadBacklineCores: resCores?.results || [],
  };
}

async function deleteReplayObjects(env, kv, item) {
  if (!item) return 0;
  let freedBytes = (Number(item.videoBytes) || 0) + (Number(item.traceBytes) || 0);
  if (env.REPLAY_BUCKET) {
    try {
      if (item.videoKey) await env.REPLAY_BUCKET.delete(item.videoKey);
    } catch (_) {}
    try {
      if (item.traceKey) await env.REPLAY_BUCKET.delete(item.traceKey);
    } catch (_) {}
  }
  if (kv && item.shareId) {
    try {
      await kv.delete(`share_map/${item.shareId}`);
      await kv.delete(`share_lookup/${item.shareId}`);
    } catch (_) {}
  }
  if (kv && freedBytes > 0) {
    await adjustGlobalR2Stats(kv, -freedBytes, -1);
  }
  return freedBytes;
}

async function enforceUserReplayQuota(env, kv, screenName, license, indexObj, incomingBytes = 0) {
  const nowMs = Date.now();
  const maxRetentionMs = Math.max(0, Number(license.retentionDays ?? 0)) * 24 * 60 * 60 * 1000;
  const maxPinnedRetentionMs = Math.max(0, Number(license.pinnedRetentionDays ?? 365)) * 24 * 60 * 60 * 1000;
  const maxStorageBytes = Math.max(0, Number(license.maxStorageMb ?? 0)) * 1024 * 1024;
  const maxRolling = Math.max(0, Number(license.maxRollingBattles ?? 0));

  let mutated = false;
  const deletedList = Array.isArray(indexObj.deletedReplays) ? [...indexObj.deletedReplays] : [];
  const recordEviction = (item) => {
    mutated = true;
    if (item && (item.shareId || item.battleId)) {
      deletedList.push({
        shareId: item.shareId || '',
        battleId: item.battleId || '',
        deletedAtMs: nowMs,
      });
    }
  };

  const kept = [];
  // 1. Prune expired items (pinned items use maxPinnedRetentionMs = 365d for Alumni/Pro/VIP; unpinned use maxRetentionMs)
  for (const item of indexObj.items) {
    const uploadedMs = item.uploadedAt ? new Date(item.uploadedAt).getTime() : nowMs;
    const isExpired = item.isPinned
      ? maxPinnedRetentionMs <= 0 || nowMs - uploadedMs > maxPinnedRetentionMs
      : maxRetentionMs <= 0 || nowMs - uploadedMs > maxRetentionMs;
    if (isExpired) {
      await deleteReplayObjects(env, kv, item);
      recordEviction(item);
    } else {
      kept.push(item);
    }
  }

  // Sort newest first
  kept.sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime());

  // 2. Enforce rolling count limit (unpinned items beyond maxRolling)
  let rollingSeen = 0;
  const afterCount = [];
  for (const item of kept) {
    if (item.isPinned) {
      afterCount.push(item);
    } else {
      rollingSeen++;
      if (rollingSeen > maxRolling) {
        await deleteReplayObjects(env, kv, item);
        recordEviction(item);
      } else {
        afterCount.push(item);
      }
    }
  }

  // 3. Enforce maxStorageBytes (evict oldest unpinned first if over storage cap)
  let currentBytes = afterCount.reduce(
    (sum, it) => sum + (Number(it.videoBytes) || 0) + (Number(it.traceBytes) || 0),
    0
  );
  while (currentBytes + incomingBytes > maxStorageBytes) {
    // Find oldest unpinned
    let oldestUnpinnedIdx = -1;
    for (let i = afterCount.length - 1; i >= 0; i--) {
      if (!afterCount[i].isPinned) {
        oldestUnpinnedIdx = i;
        break;
      }
    }
    if (oldestUnpinnedIdx === -1) break; // Only pinned items remain
    const [evicted] = afterCount.splice(oldestUnpinnedIdx, 1);
    const freed = await deleteReplayObjects(env, kv, evicted);
    recordEviction(evicted);
    currentBytes = Math.max(0, currentBytes - freed);
  }

  indexObj.items = afterCount;
  if (mutated) {
    indexObj.deletedReplays = deletedList.slice(-150);
  }
  return {
    mutated,
    usedBytes: currentBytes,
    usedMb: Number((currentBytes / (1024 * 1024)).toFixed(2)),
    rollingCount: afterCount.filter((i) => !i.isPinned).length,
    pinnedCount: afterCount.filter((i) => i.isPinned).length,
  };
}

/**
 * Clones a replay into persistent `@Featured` showcase storage (`replays/_featured/`)
 * exempt from personal user pruning/quotas, scrubbing personal trainer names to `@Featured`
 * (or optional `communityCredit`) and stripping internal diagnostic notes.
 */
async function cloneReplayToFeatured(env, kv, store, options = {}) {
  const sourceShareId = sanitizeId(options.shareId || '');
  if (!sourceShareId) {
    return { ok: false, error: 'Missing source shareId' };
  }
  const rawLookup = await kv.get(`share_lookup/${sourceShareId}`);
  if (!rawLookup) {
    return { ok: false, error: `Source replay not found: ${sourceShareId}` };
  }
  const source = JSON.parse(rawLookup);
  const featuredId = sanitizeId(
    options.featuredId || `f_${sourceShareId.replace(/^[rf]_/, '')}`
  );
  const communityCredit = options.communityCredit
    ? sanitizeScreenName(options.communityCredit)
    : '';
  const displayScreenName = communityCredit || 'Featured';
  const badgeLabel = String(options.badgeLabel || '🌟 Official Showcase').trim();
  const highlightSec = Number(options.highlightSec) || 0;
  const showcaseTitle = String(options.title || source.matchupSummary || '').trim();

  // 1. Copy Video to `replays/_featured/<featuredId>_video.mp4`
  const featVideoKey = `replays/_featured/${featuredId}_video.mp4`;
  const featTraceKey = `replays/_featured/${featuredId}_trace.jsonl`;
  let videoBytes = Number(source.videoBytes) || 0;
  let traceBytes = Number(source.traceBytes) || 0;
  let resolvedDurationSec = Number(options.durationSec) || Number(source.durationSec) || 0;

  if (env.REPLAY_BUCKET) {
    let vidBuf = null;
    if (source.videoKey) {
      const vidObj = await env.REPLAY_BUCKET.get(source.videoKey);
      if (vidObj) vidBuf = await vidObj.arrayBuffer();
    }
    if (!vidBuf && source.fallbackKvVideoKey) {
      vidBuf = await store.getBytes(source.fallbackKvVideoKey);
    }
    if (vidBuf) {
      videoBytes = vidBuf.byteLength;
      await env.REPLAY_BUCKET.put(featVideoKey, vidBuf, {
        httpMetadata: { contentType: 'video/mp4' },
        customMetadata: {
          featuredId,
          sourceShareId,
          screenName: displayScreenName,
        },
      });
    }

    let traceText = null;
    if (source.traceKey) {
      const trObj = await env.REPLAY_BUCKET.get(source.traceKey);
      if (trObj) traceText = await trObj.text();
    }
    if (traceText === null && source.fallbackKvTraceKey) {
      traceText = await store.getText(source.fallbackKvTraceKey);
    }
    if (traceText !== null) {
      if (source.screenName) {
        traceText = traceText.replace(new RegExp(source.screenName, 'gi'), displayScreenName);
      }
      // Strip any internal diagnostic issue note from Line 0
      const nlIdx = traceText.indexOf('\n');
      if (nlIdx > 0) {
        try {
          const line0 = JSON.parse(traceText.slice(0, nlIdx));
          delete line0.userIssueNote;
          delete line0.uploadReason;
          line0.screenName = displayScreenName;
          traceText = JSON.stringify(line0) + traceText.slice(nlIdx);
        } catch (_) {}
      }
      const tailSlice = traceText.length > 65536 ? traceText.slice(-65536) : traceText;
      let maxVideoElapsedMs = 0;
      let vm;
      const vmRe = /"videoElapsedMs":(\d+)/g;
      while ((vm = vmRe.exec(tailSlice)) !== null) {
        const valMs = Number(vm[1]) || 0;
        if (valMs > maxVideoElapsedMs && valMs <= 600000) {
          maxVideoElapsedMs = valMs;
        }
      }
      if (maxVideoElapsedMs >= 3000) {
        resolvedDurationSec = Math.round(maxVideoElapsedMs / 1000);
      }
      traceBytes = new TextEncoder().encode(traceText).byteLength;
      await env.REPLAY_BUCKET.put(featTraceKey, traceText, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          featuredId,
          sourceShareId,
          screenName: displayScreenName,
        },
      });
    }
  }

  const featuredItem = {
    ...source,
    shareId: featuredId,
    sourceShareId,
    screenName: displayScreenName,
    userTier: 'vip',
    userTierBadge: badgeLabel,
    userIssueNote: '',
    diagnosticReason: '',
    isFeatured: true,
    isPinned: true,
    isPublic: true,
    hideNames: false,
    highlightSec,
    durationSec: resolvedDurationSec,
    showcaseTitle,
    videoKey: featVideoKey,
    traceKey: featTraceKey,
    videoBytes,
    traceBytes,
    totalBytes: videoBytes + traceBytes,
    featuredAt: new Date().toISOString(),
  };

  await kv.put(`share_lookup/${featuredId}`, JSON.stringify(featuredItem));

  const featIndex = await loadUserReplayIndex(kv, '_featured');
  featIndex.screenName = 'Featured';
  featIndex.settings = { publicVisibility: 'all', hideNamesPublic: false };
  const existingIdx = (featIndex.items || []).findIndex(
    (i) => i.shareId === featuredId || i.sourceShareId === sourceShareId
  );
  if (existingIdx >= 0) {
    featIndex.items[existingIdx] = featuredItem;
  } else {
    featIndex.items.unshift(featuredItem);
  }
  await saveUserReplayIndex(kv, '_featured', featIndex);

  // Also record `featuredShareId` on the source owner's replay item
  if (source.screenName && source.screenName !== 'Featured') {
    const ownerIndex = await loadUserReplayIndex(kv, source.screenName);
    const ownerItem = (ownerIndex.items || []).find((i) => i.shareId === sourceShareId);
    if (ownerItem) {
      ownerItem.featuredShareId = featuredId;
      await saveUserReplayIndex(kv, source.screenName, ownerIndex);
    }
    source.featuredShareId = featuredId;
    await kv.put(`share_lookup/${sourceShareId}`, JSON.stringify(source));
  }

  return {
    ok: true,
    featuredId,
    sourceShareId,
    shareUrl: `https://dvr.silphscopepvp.com/watch/${featuredId}?lg=between_lead`,
    item: featuredItem,
  };
}

/**
 * Builds a full 3v3 team matchup string (`User1, User2, User3 vs Opp1, Opp2, Opp3 • N anomalies`)
 * by inspecting the BATTLE_DVR_SUMMARY_HEADER line (and frame trace fallback) in `deepTraceText`
 * so the full user team is always printed, not just the lead Pokémon.
 */
function resolveFullTeamMatchupSummary(metadata, deepTraceText) {
  let rawSummary = String((metadata && metadata.matchupSummary) || '').trim();
  if (!deepTraceText || typeof deepTraceText !== 'string') {
    return rawSummary;
  }
  try {
    const firstNewline = deepTraceText.indexOf('\n');
    const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
    if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
      const headerObj = JSON.parse(firstLine);
      const summary = headerObj && headerObj.battleSummary;
      if (summary && typeof summary === 'object') {
        const userList = Array.isArray(summary.userTeamSpecs)
          ? summary.userTeamSpecs.map((s) => (s && s.species ? String(s.species).trim() : '')).filter(Boolean)
          : [];
        const oppList = Array.isArray(summary.oppTeamSpecs)
          ? summary.oppTeamSpecs.map((s) => (s && s.species ? String(s.species).trim() : '')).filter(Boolean)
          : [];
        const anomalyCount = Number(summary.anomalyCount) || 0;
        if (userList.length > 0 || oppList.length > 0) {
          const userPart = userList.length > 0 ? userList.join(', ') : 'Player';
          const oppPart = oppList.length > 0 ? oppList.join(', ') : 'Opponent';
          const anomSuffix =
            anomalyCount > 0
              ? ` • ${anomalyCount} ${anomalyCount === 1 ? 'anomaly' : 'anomalies'}`
              : '';
          return `${userPart} vs ${oppPart}${anomSuffix}`;
        }
      }
    }
  } catch (_) {
    // Fallback to rawSummary on parse error
  }
  return rawSummary;
}

/**
 * Determines whether a battle DVR upload was explicitly/manually flagged by the user
 * (e.g. 1-Battle REC button, in-battle/post-battle 🚩 Bug Report button, or Replay Menu manual issue report)
 * rather than an automated Always-On DVR recording or unflagged automatic anomaly upload.
 */
function isManuallyFlaggedBattle(metadata, deepTraceText) {
  if (metadata && typeof metadata === 'object') {
    if (
      metadata.manuallyFlagged === true ||
      metadata.manuallyFlagged === 'true' ||
      metadata.isManualFlag === true ||
      metadata.isManualFlag === 'true' ||
      metadata.wasExplicitlyFlagged === true ||
      metadata.wasExplicitlyFlagged === 'true'
    ) {
      return true;
    }

    const userIssueNote = String(metadata.userIssueNote || '').trim();
    if (userIssueNote.length > 0) {
      return true;
    }

    const uploadReason = String(metadata.uploadReason || '').trim().toLowerCase();
    if (
      uploadReason.includes('manual') ||
      uploadReason.includes('bug report') ||
      uploadReason.includes('user flag') ||
      uploadReason.includes('flagged')
    ) {
      return true;
    }
  }

  if (deepTraceText && typeof deepTraceText === 'string') {
    try {
      const firstNewline = deepTraceText.indexOf('\n');
      const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
      if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
        const headerObj = JSON.parse(firstLine);
        if (
          headerObj.manuallyFlagged === true ||
          headerObj.isManualFlag === true ||
          headerObj.wasExplicitlyFlagged === true
        ) {
          return true;
        }
        const hNote = String(headerObj.userIssueNote || '').trim();
        if (hNote.length > 0) return true;
        const hReason = String(headerObj.uploadReason || '').trim().toLowerCase();
        if (
          hReason.includes('manual') ||
          hReason.includes('bug report') ||
          hReason.includes('user flag') ||
          hReason.includes('flagged')
        ) {
          return true;
        }
      }
    } catch (_) {}
  }

  return false;
}

/**
 * Extracts a genuine user-provided issue description from metadata or Line 0 of deep_trace.jsonl,
 * filtering out generic auto-generated placeholder strings when the user did not enter a description.
 */
function extractUserIssueDescription(metadata, deepTraceText) {
  const genericPlaceholders = new Set([
    'post-battle hud flagged bug report',
    'user-submitted dvr issue report from replay menu',
    'user manually flagged this battle for diagnostic review.',
    'post-battle user bug report flag',
    'always-on auto dvr',
  ]);
  let candidate = '';
  if (metadata && typeof metadata === 'object' && metadata.userIssueNote) {
    candidate = String(metadata.userIssueNote).trim();
  }
  if ((!candidate || genericPlaceholders.has(candidate.toLowerCase())) && deepTraceText && typeof deepTraceText === 'string') {
    try {
      const firstNewline = deepTraceText.indexOf('\n');
      const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
      if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
        const headerObj = JSON.parse(firstLine);
        if (headerObj && headerObj.userIssueNote) {
          candidate = String(headerObj.userIssueNote).trim();
        }
      }
    } catch (_) {}
  }
  if (!candidate || genericPlaceholders.has(candidate.toLowerCase())) {
    return '';
  }
  return candidate;
}

async function resolveUserPaidTierSummary(kv, screenName) {
  const clean = String(screenName || '').trim();
  if (!clean) {
    return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
  }
  if (!kv) {
    return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
  }
  try {
    const authRec = await loadUserAuthRecord(kv, clean);
    if (isFounderAuthOrLicense(authRec)) {
      return { tier: 'vip', badge: '👑 VIP / Coach Pass (Founder)', key: '', expiresAt: null, maxRollingBattles: 150, hasLicenseRecord: false, isFounder: true };
    }
    let mappedKey =
      (await kv.get(`user_license/${clean}`, { type: 'text' })) ||
      (await kv.get(`user_license/${clean.toLowerCase()}`, { type: 'text' })) ||
      '';
    if (!mappedKey && authRec) {
      mappedKey =
        authRec.boundKey ||
        (authRec.githubUserId ? (await kv.get(`gh_id_license/${authRec.githubUserId}`, { type: 'text' })) : '') ||
        (authRec.githubUsername ? (await kv.get(`gh_license/${String(authRec.githubUsername).toLowerCase()}`, { type: 'text' })) : '') ||
        '';
    }
    if (mappedKey) {
      const lic = await loadLicenseByKey(kv, mappedKey);
      if (lic && lic.revoked) {
        return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: lic.expiresAt || null, maxRollingBattles: 0, hasLicenseRecord: true };
      }
      if (lic && !lic.revoked) {
        const isExpired = Boolean(lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now());
        const rawTier = String(lic.tier || 'supporter').toLowerCase();
        if (rawTier === 'comp' || lic.isComp) {
          if (isExpired) {
            return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: lic.expiresAt || null, maxRollingBattles: 0, hasLicenseRecord: true };
          }
          return {
            tier: 'comp',
            badge: '🎁 Comp DVR Pass (All Metas)',
            key: lic.key || mappedKey,
            expiresAt: lic.expiresAt || null,
            maxRollingBattles: Number(lic.maxRollingBattles ?? TIER_PRESETS.comp.maxRollingBattles),
            hasLicenseRecord: true,
          };
        }
        const effTier = isExpired && rawTier !== 'supporter' && rawTier !== 'base'
          ? 'supporter'
          : rawTier === 'base'
          ? 'supporter'
          : rawTier;
        const badgeMap = {
          vip: '👑 VIP / Coach Pass',
          pro: '🏆 Legend Pro Pass',
          supporter: isExpired ? '🏅 Lifetime Supporter (Alumni)' : '🏅 Lifetime Supporter',
          free: '🆓 Free Tier',
        };
        const effPreset = TIER_PRESETS[effTier] || TIER_PRESETS.free;
        return {
          tier: effTier,
          badge: badgeMap[effTier] || `🏅 ${effTier.toUpperCase()}`,
          key: lic.key || mappedKey,
          expiresAt: lic.expiresAt || null,
          maxRollingBattles: Number(lic.maxRollingBattles ?? effPreset.maxRollingBattles ?? 0),
          hasLicenseRecord: true,
        };
      }
    }
  } catch (_) {}
  return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
}

async function resolveVerifiedSessionTier(kv, vVer) {
  if (!vVer || !vVer.valid) return 'free';
  const vSum = await resolveUserPaidTierSummary(kv, vVer.screenName);
  const sumTier = String((vSum && vSum.tier) || '').toLowerCase();
  if (sumTier && sumTier !== 'free') return sumTier;
  if (vSum && vSum.hasLicenseRecord) return 'free';
  const tokTier = String(vVer.tier || 'free').toLowerCase();
  return tokTier === 'base' ? 'supporter' : (tokTier || 'free');
}


const DEFAULT_WORKER_THEME_ID = 'duel_scope_midnight';

const WORKER_THEME_PRESETS = {
  duel_scope_midnight: {
    id: 'duel_scope_midnight',
    name: 'Duel Scope Midnight Black',
    isLight: false,
    bg: '#050810',
    bgMid: '#070D19',
    card: '#0B1526',
    cardAlt: '#070D19',
    cardRgb: '11, 21, 38',
    border: '#1E293B',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentRgb: '56, 189, 248',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#7DD3FC',
    rose: '#F43F5E',
    text: '#F8FAFC',
    muted: '#94A3B8',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'duel_scope',
  },
  dialga_shiny_midnight: {
    id: 'dialga_shiny_midnight',
    name: 'Shiny Origin Dialga Midnight',
    isLight: false,
    bg: '#050B16',
    bgMid: '#081120',
    card: '#0E1B2E',
    cardAlt: '#081120',
    cardRgb: '14, 27, 46',
    border: '#19304E',
    accent: '#2DD4BF',
    accentHover: '#5EEAD4',
    accentRgb: '45, 212, 191',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#67E8F9',
    rose: '#F43F5E',
    text: '#ECFEFF',
    muted: '#99F6E4',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'dialga',
  },
  umbreon_shiny_oled: {
    id: 'umbreon_shiny_oled',
    name: 'Shiny Umbreon OLED',
    isLight: false,
    bg: '#000000',
    bgMid: '#05080F',
    card: '#0A0F1A',
    cardAlt: '#05080F',
    cardRgb: '10, 15, 26',
    border: '#1B2A41',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentRgb: '56, 189, 248',
    amber: '#FB7185',
    amberHover: '#FDA4AF',
    amberRgb: '251, 113, 133',
    cyan: '#93C5FD',
    rose: '#FB7185',
    text: '#F1F5F9',
    muted: '#93C5FD',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'umbreon',
  },
  giratina_distortion: {
    id: 'giratina_distortion',
    name: 'Giratina Distortion Void',
    isLight: false,
    bg: '#09050B',
    bgMid: '#0F0814',
    card: '#160D1C',
    cardAlt: '#0F0814',
    cardRgb: '22, 13, 28',
    border: '#3B1D4A',
    accent: '#FB7185',
    accentHover: '#FDA4AF',
    accentRgb: '251, 113, 133',
    amber: '#FBBF24',
    amberHover: '#FDE047',
    amberRgb: '251, 191, 36',
    cyan: '#D8B4FE',
    rose: '#FB7185',
    text: '#FAF5FF',
    muted: '#D8B4FE',
    textDim: '#C4B5FD',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'giratina',
  },
  shadow_mewtwo_violet: {
    id: 'shadow_mewtwo_violet',
    name: 'Shadow Mewtwo Violet',
    isLight: false,
    bg: '#080510',
    bgMid: '#0C0718',
    card: '#130C24',
    cardAlt: '#0C0718',
    cardRgb: '19, 12, 36',
    border: '#311B5C',
    accent: '#C084FC',
    accentHover: '#D8B4FE',
    accentRgb: '192, 132, 252',
    amber: '#38BDF8',
    amberHover: '#7DD3FC',
    amberRgb: '56, 189, 248',
    cyan: '#38BDF8',
    rose: '#FB7185',
    text: '#F5F3FF',
    muted: '#C4B5FD',
    textDim: '#A78BFA',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'mewtwo',
  },
  rayquaza_emerald_oled: {
    id: 'rayquaza_emerald_oled',
    name: 'Shiny Rayquaza Obsidian',
    isLight: false,
    bg: '#030A07',
    bgMid: '#06110C',
    card: '#0A1A13',
    cardAlt: '#06110C',
    cardRgb: '10, 26, 19',
    border: '#183D2C',
    accent: '#34D399',
    accentHover: '#6EE7B7',
    accentRgb: '52, 211, 153',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#6EE7B7',
    rose: '#FB7185',
    text: '#ECFDF5',
    muted: '#A7F3D0',
    textDim: '#6EE7B7',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'rayquaza',
  },
  mimikyu_twilight: {
    id: 'mimikyu_twilight',
    name: 'Mimikyu Twilight',
    isLight: false,
    bg: '#0B0908',
    bgMid: '#110E0C',
    card: '#181411',
    cardAlt: '#110E0C',
    cardRgb: '24, 20, 17',
    border: '#3B3126',
    accent: '#FDE047',
    accentHover: '#FEF08A',
    accentRgb: '253, 224, 71',
    amber: '#A78BFA',
    amberHover: '#C4B5FD',
    amberRgb: '167, 139, 250',
    cyan: '#C4B5FD',
    rose: '#FB7185',
    text: '#FEFCE8',
    muted: '#D6CFC4',
    textDim: '#A8A29E',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'mimikyu',
  },
  instinct_dark: {
    id: 'instinct_dark',
    name: 'Team Instinct Storm',
    isLight: false,
    bg: '#0F0D06',
    bgMid: '#120F06',
    card: '#1A1609',
    cardAlt: '#120F06',
    cardRgb: '26, 22, 9',
    border: '#3D3210',
    accent: '#FACC15',
    accentHover: '#FDE047',
    accentRgb: '250, 204, 21',
    amber: '#38BDF8',
    amberHover: '#7DD3FC',
    amberRgb: '56, 189, 248',
    cyan: '#38BDF8',
    rose: '#FB7185',
    text: '#FEFCE8',
    muted: '#FDE047',
    textDim: '#D6C374',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'instinct',
  },
  valor_dark: {
    id: 'valor_dark',
    name: 'Team Valor Inferno',
    isLight: false,
    bg: '#160709',
    bgMid: '#1B080C',
    card: '#240C10',
    cardAlt: '#1B080C',
    cardRgb: '36, 12, 16',
    border: '#4C111B',
    accent: '#FB7185',
    accentHover: '#FDA4AF',
    accentRgb: '251, 113, 133',
    amber: '#FBBF24',
    amberHover: '#FDE047',
    amberRgb: '251, 191, 36',
    cyan: '#FBBF24',
    rose: '#FB7185',
    text: '#FEF2F2',
    muted: '#FCA5A5',
    textDim: '#E2A0A0',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'valor',
  },
  mystic_light: {
    id: 'mystic_light',
    name: 'Team Mystic Glacier',
    isLight: true,
    bg: '#F0F7FF',
    bgMid: '#E0F2FE',
    card: '#FFFFFF',
    cardAlt: '#E0F2FE',
    cardRgb: '255, 255, 255',
    border: '#7DD3FC',
    accent: '#0369A1',
    accentHover: '#0284C7',
    accentRgb: '3, 105, 161',
    amber: '#6D28D9',
    amberHover: '#7C3AED',
    amberRgb: '109, 40, 217',
    cyan: '#0369A1',
    rose: '#BE123C',
    text: '#0F172A',
    muted: '#334155',
    textDim: '#475569',
    ctaText: '#FFFFFF',
    cta2Text: '#FFFFFF',
    wmAlpha: 0.16,
    emblem: 'mystic',
  },
  sylveon_pink: {
    id: 'sylveon_pink',
    name: 'Sylveon Fairy Ribbon',
    isLight: true,
    bg: '#FFF0F6',
    bgMid: '#FCE7F3',
    card: '#FFFFFF',
    cardAlt: '#FCE7F3',
    cardRgb: '255, 255, 255',
    border: '#F472B6',
    accent: '#BE185D',
    accentHover: '#9D174D',
    accentRgb: '190, 24, 93',
    amber: '#0369A1',
    amberHover: '#0284C7',
    amberRgb: '3, 105, 161',
    cyan: '#0369A1',
    rose: '#BE123C',
    text: '#3B0724',
    muted: '#701A45',
    textDim: '#701A45',
    ctaText: '#FFFFFF',
    cta2Text: '#FFFFFF',
    wmAlpha: 0.16,
    emblem: 'sylveon',
  },
};

function normalizeWorkerThemeId(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean === 'amoled_cyan' || clean === 'amoled_matrix' || clean === 'slate') {
    return DEFAULT_WORKER_THEME_ID;
  }
  if (clean === 'instinct_light') return 'instinct_dark';
  if (clean === 'valor_light') return 'valor_dark';
  if (clean === 'mystic_dark') return 'mystic_light';
  if (clean === 'sylveon_light') return 'sylveon_pink';
  return WORKER_THEME_PRESETS[clean] ? clean : DEFAULT_WORKER_THEME_ID;
}

function renderWorkerWatermarkSvg(themeId, className = 'theme-watermark-svg') {
  const t = WORKER_THEME_PRESETS[normalizeWorkerThemeId(themeId)] || WORKER_THEME_PRESETS[DEFAULT_WORKER_THEME_ID];
  const reticle =
    '<circle cx="120" cy="120" r="108" fill="' + t.accent + '" fill-opacity="0.06" stroke="' + t.accent + '" stroke-opacity="0.34" stroke-width="1.4" stroke-dasharray="5 5"/>' +
    '<circle cx="120" cy="120" r="78" fill="none" stroke="' + t.amber + '" stroke-opacity="0.22" stroke-width="1.1" stroke-dasharray="3 6"/>' +
    '<path fill="none" stroke="' + t.accent + '" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M14,38 L14,14 L38,14 M202,14 L226,14 L226,38 M14,202 L14,226 L38,226 M202,226 L226,226 L226,202"/>' +
    '<path stroke="' + t.amber + '" stroke-opacity="0.35" stroke-width="1.6" stroke-linecap="round" d="M120,4 L120,16 M120,224 L120,236 M4,120 L16,120 M224,120 L236,120"/>';

  if (t.emblem === 'duel_scope') {
    return '<svg viewBox="0 0 240 240" class="' + className + '">' +
      '<defs>' +
      '<linearGradient id="wkWmL" x1="25" y1="83" x2="38" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient>' +
      '<linearGradient id="wkWmR" x1="70" y1="21" x2="78" y2="81" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FACC15"/><stop offset="55%" stop-color="#F97316"/><stop offset="100%" stop-color="#EF4444"/></linearGradient>' +
      '</defs>' +
      reticle +
      '<circle cx="120" cy="120" r="93" fill="none" stroke="#38BDF8" stroke-opacity="0.24" stroke-width="1.2" stroke-dasharray="4 4"/>' +
      '<g transform="translate(120,27)"><circle r="11.5" fill="#050B16" fill-opacity="0.85" stroke="#2DD4BF" stroke-width="1.2"/><polygon points="0,-7 6,0 0,7 -6,0" fill="#2DD4BF" stroke="#FACC15" stroke-width="1.2"/></g>' +
      '<g transform="translate(174.7,44.8)"><circle r="11.5" fill="#000000" fill-opacity="0.85" stroke="#38BDF8" stroke-width="1.2"/><circle r="5.5" fill="none" stroke="#38BDF8" stroke-width="2.1"/><circle r="1.8" fill="#FB7185"/></g>' +
      '<g transform="translate(208.4,91.3)"><circle r="11.5" fill="#09050B" fill-opacity="0.85" stroke="#FB7185" stroke-width="1.2"/><path d="M-6,-4 L0,-1 L6,-4 L4,5 L0,2 L-4,5 Z" fill="#FB7185"/><polygon points="0,-6 2.5,-2 0,2 -2.5,-2" fill="#FBBF24"/></g>' +
      '<g transform="translate(208.4,148.7)"><circle r="11.5" fill="#080510" fill-opacity="0.85" stroke="#C084FC" stroke-width="1.2"/><path d="M-5,4 C-6,-4 0,-7 0,-7 C0,-7 6,-4 5,4" fill="none" stroke="#C084FC" stroke-width="2.2"/><circle cx="0" cy="0" r="2.6" fill="#38BDF8"/></g>' +
      '<g transform="translate(174.7,195.2)"><circle r="11.5" fill="#030A07" fill-opacity="0.85" stroke="#34D399" stroke-width="1.2"/><polygon points="0,-6.5 6.5,5.5 -6.5,5.5" fill="none" stroke="#34D399" stroke-width="2" stroke-linejoin="round"/><circle cx="0" cy="1.5" r="2" fill="#FACC15"/></g>' +
      '<g transform="translate(120,213)"><circle r="11.5" fill="#0B0908" fill-opacity="0.85" stroke="#FDE047" stroke-width="1.2"/><path d="M-4,-1 L-6,-7 L-1,-3 L1,-3 L6,-7 L4,-1 L5,6 L-5,6 Z" fill="#FDE047"/><circle cx="-2" cy="1.5" r="1" fill="#0B0908"/><circle cx="2" cy="1.5" r="1" fill="#0B0908"/></g>' +
      '<g transform="translate(65.3,195.2)"><circle r="11.5" fill="#0F0D06" fill-opacity="0.85" stroke="#FACC15" stroke-width="1.2"/><polygon points="1,-7 -4,1 0,1 -1,7 4,-1 0,-1" fill="#FACC15"/></g>' +
      '<g transform="translate(31.6,148.7)"><circle r="11.5" fill="#160709" fill-opacity="0.85" stroke="#FB7185" stroke-width="1.2"/><path d="M0,-7 C4,-3 5,2 0,7 C-5,2 -4,-3 0,-7 Z" fill="#FB7185"/><circle cx="0" cy="2" r="2" fill="#FBBF24"/></g>' +
      '<g transform="translate(31.6,91.3)"><circle r="11.5" fill="#060D1A" fill-opacity="0.85" stroke="#38BDF8" stroke-width="1.2"/><polygon points="0,-6.5 5.5,-3 5.5,3 0,6.5 -5.5,3 -5.5,-3" fill="none" stroke="#38BDF8" stroke-width="2"/><circle cx="0" cy="0" r="2.2" fill="#6D28D9"/></g>' +
      '<g transform="translate(65.3,44.8)"><circle r="11.5" fill="#1B0B16" fill-opacity="0.85" stroke="#F472B6" stroke-width="1.2"/><path d="M0,0 L-6,-4 L-6,4 Z M0,0 L6,-4 L6,4 Z" fill="#EC4899"/><circle cx="0" cy="0" r="2.2" fill="#38BDF8"/></g>' +
      '<g transform="translate(55,55) scale(1.2037)">' +
      '<circle cx="54" cy="54" r="36" fill="#0B1526" stroke="#1E293B" stroke-width="2"/>' +
      '<path d="M33,83.3 A36,36 0 0,1 38,21.8" fill="none" stroke="url(#wkWmL)" stroke-width="6.2" stroke-linecap="round"/>' +
      '<path d="M70,21.8 A36,36 0 0,1 77.5,81" fill="none" stroke="url(#wkWmR)" stroke-width="6.2" stroke-linecap="round"/>' +
      '<path d="M47,14 L61,25 M61,14 L47,25" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="54" cy="19.5" r="1.6" fill="#FEF08A"/><circle cx="40.5" cy="19.5" r="2.6" fill="#38BDF8"/><circle cx="67.5" cy="19.5" r="2.6" fill="#EF4444"/>' +
      '<rect x="37.6" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="49.4" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="61.2" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/>' +
      '<rect x="37.6" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="49.4" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/><rect x="61.2" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/>' +
      '<rect x="37.6" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#38BDF8"/><rect x="49.4" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569"/><rect x="61.2" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569"/>' +
      '<path d="M54,85 L58.5,87.5 L58.5,91.5 L54,94.5 L49.5,91.5 L49.5,87.5 Z" fill="#0E2038" stroke="#38BDF8" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="76.5" cy="80.5" r="6.6" fill="#DC2626" stroke="#FCA5A5" stroke-width="1.8"/><circle cx="76.5" cy="80.5" r="2.2" fill="#FFFFFF"/>' +
      '</g></svg>';
  }

  let inner = '';
  if (t.emblem === 'dialga') {
    inner = '<path fill="none" stroke="#2DD4BF" stroke-width="8" d="M120,10 L196,42 L228,120 L196,198 L120,230 L44,198 L12,120 L44,42 Z"/>' +
      '<path fill="none" stroke="#FACC15" stroke-width="10" d="M120,44 L178,76 L178,164 L120,196 L62,164 L62,76 Z"/>' +
      '<path fill="#FACC15" d="M62,76 L22,52 L48,92 Z M178,76 L218,52 L192,92 Z M56,120 L14,120 L56,132 Z M184,120 L226,120 L184,132 Z M62,164 L26,188 L54,148 Z M178,164 L214,188 L186,148 Z"/>' +
      '<path fill="#14B8A6" stroke="#67E8F9" stroke-width="5" d="M120,14 L138,48 L156,32 L144,76 L186,98 L152,134 L168,188 L142,174 L120,224 L98,174 L72,188 L88,134 L54,98 L96,76 L84,32 L102,48 Z"/>' +
      '<path fill="#081224" stroke="#FACC15" stroke-width="8" d="M120,84 L152,120 L120,156 L88,120 Z"/>' +
      '<path fill="#67E8F9" d="M120,96 L140,120 L120,144 L100,120 Z"/>';
  } else if (t.emblem === 'umbreon') {
    inner = '<circle cx="120" cy="120" r="88" fill="#05080F" stroke="#38BDF8" stroke-width="14"/>' +
      '<circle cx="120" cy="120" r="56" fill="none" stroke="#38BDF8" stroke-width="9" stroke-dasharray="34 15"/>' +
      '<path fill="#FB7185" d="M74,116 Q96,102 114,118 Q94,132 74,116 Z M166,116 Q144,102 126,118 Q146,132 166,116 Z"/>' +
      '<circle cx="120" cy="60" r="15" fill="none" stroke="#38BDF8" stroke-width="8"/>';
  } else if (t.emblem === 'giratina') {
    inner = '<path fill="#160D1C" stroke="#FB7185" stroke-width="10" d="M120,18 L188,62 L176,164 L120,222 L64,164 L52,62 Z"/>' +
      '<path fill="#FB7185" d="M24,48 L88,92 L72,136 L14,106 Z M216,48 L152,92 L168,136 L226,106 Z"/>' +
      '<path fill="none" stroke="#FBBF24" stroke-width="10" d="M76,78 Q120,44 164,78 M82,126 Q120,104 158,126 M92,172 Q120,154 148,172"/>' +
      '<polygon points="120,66 138,94 120,122 102,94" fill="#FBBF24"/>';
  } else if (t.emblem === 'mewtwo') {
    inner = '<path fill="none" stroke="#C084FC" stroke-width="13" d="M46,158 C34,104 68,46 120,34 C172,46 206,104 194,158 C184,196 146,216 120,216 C94,216 56,196 46,158 Z"/>' +
      '<path fill="#A855F7" d="M120,44 L152,86 L136,154 L120,192 L104,154 L88,86 Z"/>' +
      '<circle cx="120" cy="112" r="24" fill="#38BDF8" stroke="#F5F3FF" stroke-width="6"/>';
  } else if (t.emblem === 'rayquaza') {
    inner = '<polygon points="120,16 218,186 22,186" fill="#0A1A13" stroke="#34D399" stroke-width="12" stroke-linejoin="round"/>' +
      '<polygon points="120,56 178,160 62,160" fill="none" stroke="#FACC15" stroke-width="9" stroke-linejoin="round"/>' +
      '<circle cx="120" cy="128" r="20" fill="#34D399"/>';
  } else if (t.emblem === 'mimikyu') {
    inner = '<path fill="#181411" stroke="#FDE047" stroke-width="10" d="M84,82 L46,26 L98,58 L142,58 L194,26 L156,82 L174,178 L120,206 L66,178 Z"/>' +
      '<path fill="none" stroke="#A78BFA" stroke-width="11" stroke-linecap="round" d="M86,112 L104,130 M104,112 L86,130 M136,112 L154,130 M154,112 L136,130"/>' +
      '<path fill="none" stroke="#FDE047" stroke-width="9" stroke-linecap="round" d="M90,156 L105,146 L120,158 L135,146 L150,156"/>';
  } else if (t.emblem === 'instinct') {
    inner = '<path fill="#FACC15" d="M120,8 L224,120 L120,232 L16,120 Z M120,28 L36,120 L120,212 L204,120 Z"/>' +
      '<path fill="#F59E0B" d="M120,40 L134,76 L172,50 L154,92 L210,70 L170,114 L222,110 L168,140 L200,164 L148,154 L164,194 L128,166 L120,216 L112,166 L76,194 L92,154 L40,164 L72,140 L18,110 L70,114 L30,70 L86,92 L68,50 L106,76 Z"/>';
  } else if (t.emblem === 'mystic') {
    inner = '<path fill="#0369A1" d="M120,10 L208,58 L208,162 L120,230 L32,162 L32,58 Z M120,28 L48,68 L48,154 L120,212 L192,154 L192,68 Z"/>' +
      '<path fill="#38BDF8" d="M120,52 L136,80 L196,60 L166,112 L206,122 L154,144 L170,178 L132,160 L120,224 L108,160 L70,178 L86,144 L34,122 L74,112 L44,60 L104,80 Z"/>';
  } else if (t.emblem === 'valor') {
    inner = '<path fill="#FB7185" d="M120,12 C168,46 212,92 212,144 C212,190 172,226 120,232 C68,226 28,190 28,144 C28,92 72,46 120,12 Z M120,34 C82,62 48,100 48,144 C48,180 78,208 120,214 C162,208 192,180 192,144 C192,100 158,62 120,34 Z"/>' +
      '<path fill="#FBBF24" d="M120,40 L134,68 L158,50 L148,86 L200,64 L172,108 L208,102 L168,136 L194,158 L148,154 L162,190 L128,170 L120,216 L112,170 L78,190 L92,154 L46,158 L72,136 L32,102 L68,108 L40,64 L92,86 L82,50 L106,68 Z"/>';
  } else if (t.emblem === 'sylveon') {
    inner = '<path fill="#0369A1" d="M96,126 C74,156 44,178 22,202 L44,210 C68,188 92,164 110,138 Z M144,126 C166,156 196,178 218,202 L196,210 C172,188 148,164 130,138 Z"/>' +
      '<path fill="#F472B6" d="M112,106 C80,66 34,60 22,90 C10,120 44,154 112,126 Z M128,106 C160,66 206,60 218,90 C230,120 196,154 128,126 Z"/>' +
      '<circle cx="120" cy="118" r="26" fill="#BE185D" stroke="#FFF0F6" stroke-width="8"/>' +
      '<path fill="#0369A1" d="M120,22 L128,44 L150,52 L128,60 L120,82 L112,60 L90,52 L112,44 Z"/>';
  }

  return '<svg viewBox="0 0 240 240" class="' + className + '">' + reticle + '<g transform="translate(30,30) scale(0.75)">' + inner + '</g></svg>';
}

function buildWorkerWatermarkSvgMap() {
  const out = {};
  for (const k of Object.keys(WORKER_THEME_PRESETS)) {
    out[k] = renderWorkerWatermarkSvg(k, 'theme-watermark-svg');
  }
  return out;
}

function shortWorkerPoke(raw) {
  let s = String(raw || '').trim();
  if (!s) return 'Opp';
  const isSh = s.toLowerCase().startsWith('shadow ') || s.toLowerCase().includes('(shadow)');
  const stripTag = (str, tag, rep) => {
    let cur = str;
    while (true) {
      const idx = cur.toLowerCase().indexOf(tag.toLowerCase());
      if (idx < 0) break;
      const before = cur.slice(0, idx).replace(/\s+$/, '');
      const after = cur.slice(idx + tag.length);
      cur = (before + rep + after).trim();
    }
    return cur;
  };
  if (s.toLowerCase().startsWith('shadow ')) s = s.slice(7).trim();
  s = stripTag(s, '(Shadow)', '');
  s = stripTag(s, '(Crowned Sword)', '-C');
  s = stripTag(s, '(Crowned Shield)', '-C');
  s = stripTag(s, '(Crowned)', '-C');
  s = stripTag(s, '(Origin)', '-O');
  s = stripTag(s, '(Altered)', '-A');
  s = stripTag(s, '(Therian)', '-T');
  s = stripTag(s, '(Incarnate)', '-I');
  s = stripTag(s, '(Dusk Mane)', '-DM');
  s = stripTag(s, '(Dawn Wings)', '-DW');
  s = stripTag(s, '(White)', '-W');
  s = stripTag(s, '(Black)', '-B');
  return isSh && !s.toLowerCase().startsWith('s-') ? ('S-' + s) : s;
}

function formatWorkerInflectionShortAction(kind, verdict, actualSummary, deltaFog) {
  const sum = String(actualSummary || '').trim();
  const extractAfter = function(needle) {
    const idx = sum.indexOf(needle);
    return idx >= 0 ? sum.slice(idx + needle.length) : '';
  };
  const stripTail = function(raw) {
    return String(raw || '')
      .split(' ->')[0]
      .split(' (')[0]
      .split(' on align')[0]
      .split(' —')[0]
      .trim();
  };
  const dF = Number(deltaFog) || 0;
  const negIcon = verdict === 'BLUNDER' ? '🔴' : verdict === 'INACCURACY' ? '🟠' : (dF < 0 ? '🟠' : '🟢');
  if (kind === 'SHIELD') {
    const rawMove = extractAfter("'s ") || extractAfter('Shielded ');
    const moveName = stripTail(rawMove) || 'Charged Move';
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Shielded ' + moveName;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return verdict === 'INACCURACY' ? ('🟠 Over-Shielded: ' + moveName) : ('🔴 Wasted Shield: ' + moveName);
    return '🟢 Smart Shield: ' + moveName;
  }
  if (kind === 'NO_SHIELD') {
    const rawMove = extractAfter("'s ") || extractAfter('Tanked ');
    const moveName = stripTail(rawMove) || 'Charged Move';
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Tanked ' + moveName;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return sum.includes('holding shield') ? ('🛡️ Unused Shield vs ' + moveName) : ('🔴 Missed Shield: ' + moveName);
    return '🟢 Good Tank: ' + moveName;
  }
  if (kind === 'SWAP') {
    if (sum.includes('Sent in ')) {
      const spRaw = (extractAfter('Sent in ').split(' vs ')[0] || '').split(' (')[0].trim() || 'Team';
      const species = shortWorkerPoke(spRaw);
      if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Send-In → ' + species;
      if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Send-In → ' + species;
      if (verdict === 'BRILLIANT') return '🟢 Clutch Send-In → ' + species;
      return '🟢 Send in → ' + species;
    }
    if (sum.startsWith('Stayed in w/')) {
      const oppMon = shortWorkerPoke((sum.split('vs swapped-in ')[1] || 'Opp').split(' (')[0].trim() || 'Opp');
      return '🔴 Stayed vs Swap-In: ' + oppMon;
    }
    if (sum.includes('fainted holding')) {
      const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active');
      return '🔴 Fainted Hold E: ' + spMon;
    }
    const rawAfter = extractAfter('Swapped to ');
    if (!rawAfter) {
      const oppMon = shortWorkerPoke((sum.split(' vs ')[1] || '').split(' (')[0].trim() || 'Opp');
      return dF < 0 ? ('🔴 Held Switch vs ' + oppMon) : ('🟢 Good Switch Timing vs ' + oppMon);
    }
    const species = shortWorkerPoke((rawAfter.split(' vs ')[0] || '').split(' (')[0].trim() || 'Opp');
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Swap → ' + species;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Swap → ' + species;
    if (verdict === 'BRILLIANT') return '🟢 Clutch Swap → ' + species;
    return '🟢 Good Swap → ' + species;
  }
  if (sum.includes('Won CMP')) {
    const rawMove = extractAfter('Won CMP w/ ');
    const moveName = (rawMove.split(' to KO')[0] || '').split(' (')[0].trim() || 'Charged Move';
    return '🟢 Clutch CMP KO: ' + moveName;
  }
  if (sum.includes('missed Farm-Down')) return '🔋 Missed Farm-Down';
  if (sum.includes('missed overfarm')) return '🔋 Early Throw (Overfarm)';
  if (sum.includes('leaked')) {
    const rawMove = extractAfter('Threw ');
    return '🟠 Leaked Turns: ' + (stripTail(rawMove) || 'Charged Move');
  }
  if (sum.includes('shield') && sum.includes('w/ ')) {
    const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move';
    return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Shielded: ' + mvRaw);
  }
  if (sum.includes('shield')) {
    const mvRaw = extractAfter(' threw ').split(' into ')[0].trim() || 'Charged Move';
    return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Into Shield: ' + mvRaw);
  }
  if (sum.includes("KO'd")) {
    const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move';
    const oppSp = shortWorkerPoke(extractAfter("KO'd ").split(' w/ ')[0].trim() || 'Opp');
    return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'KO ' + oppSp + ' w/ ' + mvRaw;
  }
  if (sum.includes(' landed ')) {
    const mvRaw = stripTail(extractAfter(' landed ').split(' vs ')[0]);
    const oppSp = stripTail(shortWorkerPoke(extractAfter(' vs ')));
    if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + mvRaw + ' → ' + (oppSp || 'Opp');
  }
  if (sum.includes('fainted holding')) {
    const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active');
    return '🔴 Fainted Hold E: ' + spMon;
  }
  const oppTail = stripTail(shortWorkerPoke(extractAfter(' vs ')));
  if (sum.startsWith('Threw ')) {
    const mvRaw = stripTail(extractAfter('Threw ').split(' into ')[0].split(' vs ')[0]);
    if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'Threw ' + mvRaw + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : '');
  }
  return dF >= 0
    ? ('🟢 Key Play' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''))
    : (negIcon + ' Costly Turn' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''));
}

const CLIENT_WINPROB_HELPERS_JS = [
  'function shortWorkerPoke(raw) {',
  "  let s = String(raw || '').trim();",
  "  if (!s) return 'Opp';",
  "  const isSh = s.toLowerCase().startsWith('shadow ') || s.toLowerCase().includes('(shadow)');",
  '  const stripTag = function(str, tag, rep) {',
  '    let cur = str;',
  '    while (true) {',
  '      const idx = cur.toLowerCase().indexOf(tag.toLowerCase());',
  '      if (idx < 0) break;',
  '      cur = (cur.slice(0, idx).trimEnd() + rep + cur.slice(idx + tag.length)).trim();',
  '    }',
  '    return cur;',
  '  };',
  "  if (s.toLowerCase().startsWith('shadow ')) s = s.slice(7).trim();",
  "  s = stripTag(s, '(Shadow)', '');",
  "  s = stripTag(s, '(Crowned Sword)', '-C');",
  "  s = stripTag(s, '(Crowned Shield)', '-C');",
  "  s = stripTag(s, '(Crowned)', '-C');",
  "  s = stripTag(s, '(Origin)', '-O');",
  "  s = stripTag(s, '(Altered)', '-A');",
  "  s = stripTag(s, '(Therian)', '-T');",
  "  s = stripTag(s, '(Incarnate)', '-I');",
  "  s = stripTag(s, '(Dusk Mane)', '-DM');",
  "  s = stripTag(s, '(Dawn Wings)', '-DW');",
  "  s = stripTag(s, '(White)', '-W');",
  "  s = stripTag(s, '(Black)', '-B');",
  "  return isSh && !s.toLowerCase().startsWith('s-') ? ('S-' + s) : s;",
  '}',
  'function formatWorkerInflectionShortAction(kind, verdict, actualSummary, deltaFog) {',
  "  const sum = String(actualSummary || '').trim();",
  "  const extractAfter = function(needle) { const idx = sum.indexOf(needle); return idx >= 0 ? sum.slice(idx + needle.length) : ''; };",
  "  const stripTail = function(raw) { return String(raw || '').split(' ->')[0].split(' (')[0].split(' on align')[0].split(' —')[0].trim(); };",
  '  const dF = Number(deltaFog) || 0;',
  "  const negIcon = verdict === 'BLUNDER' ? '🔴' : verdict === 'INACCURACY' ? '🟠' : (dF < 0 ? '🟠' : '🟢');",
  "  if (kind === 'SHIELD') {",
  "    const rawMove = extractAfter(\"'s \") || extractAfter('Shielded ');",
  "    const moveName = stripTail(rawMove) || 'Charged Move';",
  "    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Shielded ' + moveName;",
  "    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return verdict === 'INACCURACY' ? ('🟠 Over-Shielded: ' + moveName) : ('🔴 Wasted Shield: ' + moveName);",
  "    return '🟢 Smart Shield: ' + moveName;",
  '  }',
  "  if (kind === 'NO_SHIELD') {",
  "    const rawMove = extractAfter(\"'s \") || extractAfter('Tanked ');",
  "    const moveName = stripTail(rawMove) || 'Charged Move';",
  "    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Tanked ' + moveName;",
  "    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return sum.includes('holding shield') ? ('🛡️ Unused Shield vs ' + moveName) : ('🔴 Missed Shield: ' + moveName);",
  "    return '🟢 Good Tank: ' + moveName;",
  '  }',
  "  if (kind === 'SWAP') {",
  "    if (sum.includes('Sent in ')) {",
  "      const spRaw = (extractAfter('Sent in ').split(' vs ')[0] || '').split(' (')[0].trim() || 'Team';",
  '      const species = shortWorkerPoke(spRaw);',
  "      if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Send-In → ' + species;",
  "      if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Send-In → ' + species;",
  "      if (verdict === 'BRILLIANT') return '🟢 Clutch Send-In → ' + species;",
  "      return '🟢 Send in → ' + species;",
  '    }',
  "    if (sum.startsWith('Stayed in w/')) {",
  "      const oppMon = shortWorkerPoke((sum.split('vs swapped-in ')[1] || 'Opp').split(' (')[0].trim() || 'Opp');",
  "      return '🔴 Stayed vs Swap-In: ' + oppMon;",
  '    }',
  "    if (sum.includes('fainted holding')) {",
  "      const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active');",
  "      return '🔴 Fainted Hold E: ' + spMon;",
  '    }',
  "    const rawAfter = extractAfter('Swapped to ');",
  '    if (!rawAfter) {',
  "      const oppMon = shortWorkerPoke((sum.split(' vs ')[1] || '').split(' (')[0].trim() || 'Opp');",
  "      return dF < 0 ? ('🔴 Held Switch vs ' + oppMon) : ('🟢 Good Switch Timing vs ' + oppMon);",
  '    }',
  "    const species = shortWorkerPoke((rawAfter.split(' vs ')[0] || '').split(' (')[0].trim() || 'Opp');",
  "    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Swap → ' + species;",
  "    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Swap → ' + species;",
  "    if (verdict === 'BRILLIANT') return '🟢 Clutch Swap → ' + species;",
  "    return '🟢 Good Swap → ' + species;",
  '  }',
  "  if (sum.includes('Won CMP')) {",
  "    const rawMove = extractAfter('Won CMP w/ ');",
  "    const moveName = (rawMove.split(' to KO')[0] || '').split(' (')[0].trim() || 'Charged Move';",
  "    return '🟢 Clutch CMP KO: ' + moveName;",
  '  }',
  "  if (sum.includes('missed Farm-Down')) return '🔋 Missed Farm-Down';",
  "  if (sum.includes('missed overfarm')) return '🔋 Early Throw (Overfarm)';",
  "  if (sum.includes('leaked')) { const rawMove = extractAfter('Threw '); return '🟠 Leaked Turns: ' + (stripTail(rawMove) || 'Charged Move'); }",
  "  if (sum.includes('shield') && sum.includes('w/ ')) { const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move'; return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Shielded: ' + mvRaw); }",
  "  if (sum.includes('shield')) { const mvRaw = extractAfter(' threw ').split(' into ')[0].trim() || 'Charged Move'; return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Into Shield: ' + mvRaw); }",
  "  if (sum.includes(\"KO'd\")) { const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move'; const oppSp = shortWorkerPoke(extractAfter(\"KO'd \").split(' w/ ')[0].trim() || 'Opp'); return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'KO ' + oppSp + ' w/ ' + mvRaw; }",
  "  if (sum.includes(' landed ')) { const mvRaw = stripTail(extractAfter(' landed ').split(' vs ')[0]); const oppSp = stripTail(shortWorkerPoke(extractAfter(' vs '))); if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + mvRaw + ' → ' + (oppSp || 'Opp'); }",
  "  if (sum.includes('fainted holding')) { const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active'); return '🔴 Fainted Hold E: ' + spMon; }",
  "  const oppTail = stripTail(shortWorkerPoke(extractAfter(' vs ')));",
  "  if (sum.startsWith('Threw ')) { const mvRaw = stripTail(extractAfter('Threw ').split(' into ')[0].split(' vs ')[0]); if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'Threw ' + mvRaw + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''); }",
  "  return dF >= 0 ? ('🟢 Key Play' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : '')) : (negIcon + ' Costly Turn' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''));",
  '}',
  'function buildWorkerColorWinProbSvgHtml(curve, shownInfs, maxT, gradSuffix, heightPx, includePlayhead, escFn) {',
  '  const W = 400;',
  '  const H = Number(heightPx) || 48;',
  '  const tx = function(t) { return Math.max(3, Math.min(W - 3, (Number(t || 0) / Math.max(10, Number(maxT) || 90)) * W)); };',
  '  const ty = function(w) { return Math.max(3, Math.min(H - 3, 3 + (1 - Number(w || 0.5)) * (H - 6))); };',
  '  const midY = ty(0.5).toFixed(1);',
  '  const yTop = ty(1).toFixed(1);',
  '  const yBot = ty(0).toFixed(1);',
  "  const sgId = 'wpStroke_' + String(gradSuffix || 'main');",
  "  const agId = 'wpArea_' + String(gradSuffix || 'main');",
  "  const bPath = curve.some(function(p) { return typeof p.wBlind === 'number'; })",
  "    ? curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wBlind === 'number' ? p.wBlind : p.wFog).toFixed(1); }).join(' ')",
  "    : '';",
  "  const fPath = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');",
  "  const hPath = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wHind).toFixed(1); }).join(' ');",
  "  const gapFwd = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');",
  '  const gapBwd = [];',
  "  for (let gi = curve.length - 1; gi >= 0; gi--) { const gp = curve[gi]; gapBwd.push('L' + tx(gp.tSec).toFixed(1) + ',' + ty(gp.wHind).toFixed(1)); }",
  "  const gapPath = curve.length >= 2 ? (gapFwd + ' ' + gapBwd.join(' ') + ' Z') : '';",
  '  const wPts = arguments.length >= 8 && Array.isArray(arguments[7]) ? arguments[7] : [];',
  '  const wIsPos = arguments.length >= 9 ? arguments[8] !== false : true;',
  '  const interpFogAt = function(tVal) {',
  '    if (!curve.length) return 0.5;',
  '    if (tVal <= curve[0].tSec) return curve[0].wFog;',
  '    if (tVal >= curve[curve.length - 1].tSec) return curve[curve.length - 1].wFog;',
  '    for (let ci = 1; ci < curve.length; ci++) {',
  '      if (curve[ci].tSec >= tVal) {',
  '        const p0 = curve[ci - 1], p1 = curve[ci];',
  '        const sp = Math.max(0.01, p1.tSec - p0.tSec);',
  '        return p0.wFog + ((tVal - p0.tSec) / sp) * (p1.wFog - p0.wFog);',
  '      }',
  '    }',
  '    return curve[curve.length - 1].wFog;',
  '  };',
  "  const wPath = wPts.length >= 2 ? wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ') : '';",
  "  const hasWMin = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wMinimax === 'number'; });",
  "  const wMinPath = hasWMin ? wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wMinimax === 'number' ? p.wMinimax : p.wFog).toFixed(1); }).join(' ') : '';",
  '  let wBandPath = \'\';',
  '  let wInnerBandPath = \'\';',
  '  const hasWBand = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wLow === \'number\' && typeof p.wHigh === \'number\' && (p.wHigh - p.wLow) > 0.015; });',
  '  const hasWInnerBand = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wInnerLow === \'number\' && typeof p.wInnerHigh === \'number\' && (p.wInnerHigh - p.wInnerLow) > 0.01; });',
  '  if (hasWBand) {',
  "    const wbFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wHigh === 'number' ? p.wHigh : p.wFog).toFixed(1); }).join(' ');",
  '    const wbBwd = [];',
  "    for (let wbi = wPts.length - 1; wbi >= 0; wbi--) { const bp = wPts[wbi]; wbBwd.push('L' + tx(bp.tSec).toFixed(1) + ',' + ty(typeof bp.wLow === 'number' ? bp.wLow : bp.wFog).toFixed(1)); }",
  "    wBandPath = wbFwd + ' ' + wbBwd.join(' ') + ' Z';",
  '  }',
  '  if (hasWInnerBand) {',
  "    const wiFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wInnerHigh === 'number' ? p.wInnerHigh : p.wFog).toFixed(1); }).join(' ');",
  '    const wiBwd = [];',
  "    for (let wii = wPts.length - 1; wii >= 0; wii--) { const bp = wPts[wii]; wiBwd.push('L' + tx(bp.tSec).toFixed(1) + ',' + ty(typeof bp.wInnerLow === 'number' ? bp.wInnerLow : bp.wFog).toFixed(1)); }",
  "    wInnerBandPath = wiFwd + ' ' + wiBwd.join(' ') + ' Z';",
  '  }',
  '  let wDeltaPath = \'\';',
  '  if (wPts.length >= 2 && curve.length >= 2) {',
  "    const wFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');",
  '    const wBwd = [];',
  "    for (let wi = wPts.length - 1; wi >= 0; wi--) { wBwd.push('L' + tx(wPts[wi].tSec).toFixed(1) + ',' + ty(interpFogAt(wPts[wi].tSec)).toFixed(1)); }",
  "    wDeltaPath = wFwd + ' ' + wBwd.join(' ') + ' Z';",
  '  }',
  "  const wEndDot = wPts.length >= 2 ? ('<circle cx=\"' + tx(wPts[wPts.length - 1].tSec).toFixed(1) + '\" cy=\"' + ty(wPts[wPts.length - 1].wFog).toFixed(1) + '\" r=\"3.6\" fill=\"#fbbf24\" stroke=\"#020617\" stroke-width=\"1.1\"/>') : '';",
  "  let convDot = '';",
  '  for (let ci = 1; ci < curve.length - 1; ci++) {',
  '    const diffNow = Math.abs(Number(curve[ci].wHind) - Number(curve[ci].wFog));',
  '    if (diffNow < 0.0005) {',
  '      let hadPrevDiv = false;',
  '      for (let cj = 0; cj < ci; cj++) { if (Math.abs(Number(curve[cj].wHind) - Number(curve[cj].wFog)) >= 0.005) { hadPrevDiv = true; break; } }',
  '      if (hadPrevDiv) {',
  "        const revTip = '👁️ @' + Math.round(Number(curve[ci].tSec) || 0) + 's All 3 Opponent Pokémon Revealed (FoW = Hindsight)';",
  "        convDot = '<circle cx=\"' + tx(curve[ci].tSec).toFixed(1) + '\" cy=\"' + ty(curve[ci].wHind).toFixed(1) + '\" r=\"2.8\" fill=\"#d8b4fe\" stroke=\"#020617\" stroke-width=\"1\"><title>' + (escFn ? escFn(revTip) : revTip) + '</title></circle>';",
  '        break;',
  '      }',
  '    }',
  '  }',
  "  const areaPath = 'M' + tx(curve[0].tSec).toFixed(1) + ',' + midY + ' ' +",
  "    curve.map(function(p) { return 'L' + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ') +",
  "    ' L' + tx(curve[curve.length - 1].tSec).toFixed(1) + ',' + midY + ' Z';",
  '  const dots = (Array.isArray(shownInfs) ? shownInfs : []).map(function(inf) {',
  "    const col = inf.verdict === 'SOUND_EV_PUNISH' ? '#facc15' : Number(inf.deltaFog) < 0 ? '#f43f5e' : '#34d399';",
  '    const act = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary || inf.headline, inf.deltaFog);',
  "    const tip = act + ' @' + Math.round(Number(inf.tSec) || 0) + 's — ' + (inf.actualSummary || '') + (inf.pvSummary ? (' | ' + inf.pvSummary) : '');",
  "    return '<circle cx=\"' + tx(inf.tSec).toFixed(1) + '\" cy=\"' + ty(inf.wAfterFog).toFixed(1) + '\" r=\"3.5\" fill=\"' + col + '\" stroke=\"#020617\" stroke-width=\"1.1\"><title>' + (escFn ? escFn(tip) : tip) + '</title></circle>';",
  "  }).join('');",
  "  const defs = '<defs>' +",
  "    '<linearGradient id=\"' + sgId + '\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"' + yTop + '\" x2=\"0\" y2=\"' + yBot + '\">' +",
  "      '<stop offset=\"0%\" stop-color=\"#10b981\"/>' +",
  "      '<stop offset=\"43%\" stop-color=\"#34d399\"/>' +",
  "      '<stop offset=\"47%\" stop-color=\"#38bdf8\"/>' +",
  "      '<stop offset=\"53%\" stop-color=\"#38bdf8\"/>' +",
  "      '<stop offset=\"57%\" stop-color=\"#fb7185\"/>' +",
  "      '<stop offset=\"100%\" stop-color=\"#f43f5e\"/>' +",
  "    '</linearGradient>' +",
  "    '<linearGradient id=\"' + agId + '\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"' + yTop + '\" x2=\"0\" y2=\"' + yBot + '\">' +",
  "      '<stop offset=\"0%\" stop-color=\"#10b981\" stop-opacity=\"0.30\"/>' +",
  "      '<stop offset=\"48%\" stop-color=\"#38bdf8\" stop-opacity=\"0.05\"/>' +",
  "      '<stop offset=\"52%\" stop-color=\"#38bdf8\" stop-opacity=\"0.05\"/>' +",
  "      '<stop offset=\"100%\" stop-color=\"#f43f5e\" stop-opacity=\"0.30\"/>' +",
  "    '</linearGradient>' +",
  "  '</defs>';",
  '  const playhead = includePlayhead',
  "    ? ('<line id=\"winprob-playhead\" x1=\"3\" y1=\"0\" x2=\"3\" y2=\"' + H + '\" stroke=\"#f8fafc\" stroke-width=\"1.5\" opacity=\"0.9\" vector-effect=\"non-scaling-stroke\"/>')",
  "    : '';",
  "  return '<svg viewBox=\"0 0 ' + W + ' ' + H + '\" preserveAspectRatio=\"none\">' +",
  '    defs +',
  "    '<path d=\"' + areaPath + '\" fill=\"url(#' + agId + ')\" stroke=\"none\"' + (wPath ? ' opacity=\"0.35\"' : '') + '/>' +",
  "    (gapPath ? ('<path d=\"' + gapPath + '\" fill=\"rgba(192, 132, 252, ' + (wPath ? '0.08' : '0.18') + ')\" stroke=\"none\"/>') : '') +",
  "    (wBandPath ? ('<path d=\"' + wBandPath + '\" fill=\"rgba(251, 191, 36, 0.08)\" stroke=\"none\"/>') : '') +",
  "    (wInnerBandPath ? ('<path d=\"' + wInnerBandPath + '\" fill=\"rgba(251, 191, 36, 0.22)\" stroke=\"none\"/>') : '') +",
  "    (wDeltaPath ? ('<path d=\"' + wDeltaPath + '\" fill=\"' + (wIsPos ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 113, 133, 0.20)') + '\" stroke=\"none\"/>') : '') +",
  "    '<line x1=\"0\" y1=\"' + midY + '\" x2=\"' + W + '\" y2=\"' + midY + '\" stroke=\"#475569\" stroke-dasharray=\"3 3\" stroke-width=\"1\" vector-effect=\"non-scaling-stroke\"/>' +",
  "    (bPath ? ('<path d=\"' + bPath + '\" fill=\"none\" stroke=\"#94a3b8\" stroke-width=\"1.5\" stroke-dasharray=\"2 3\" opacity=\"' + (wPath ? '0.22' : '0.88') + '\" vector-effect=\"non-scaling-stroke\"/>') : '') +",
  "    '<path d=\"' + fPath + '\" fill=\"none\" stroke=\"url(#' + sgId + ')\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"' + (wPath ? '0.35' : '1') + '\" vector-effect=\"non-scaling-stroke\"/>' +",
  "    '<path d=\"' + hPath + '\" fill=\"none\" stroke=\"#020617\" stroke-width=\"2.8\" stroke-dasharray=\"5 5\" opacity=\"' + (wPath ? '0.20' : '0.55') + '\" vector-effect=\"non-scaling-stroke\"/>' +",
  "    '<path d=\"' + hPath + '\" fill=\"none\" stroke=\"#d8b4fe\" stroke-width=\"1.9\" stroke-dasharray=\"5 5\" opacity=\"' + (wPath ? '0.25' : '0.98') + '\" vector-effect=\"non-scaling-stroke\"/>' +",
  "    (wMinPath ? ('<path d=\"' + wMinPath + '\" fill=\"none\" stroke=\"#f59e0b\" stroke-width=\"1.4\" stroke-dasharray=\"2 2\" opacity=\"0.90\" vector-effect=\"non-scaling-stroke\"/>') : '') +",
  "    (wPath ? ('<path d=\"' + wPath + '\" fill=\"none\" stroke=\"#020617\" stroke-width=\"3.2\" stroke-dasharray=\"5 3\" opacity=\"0.65\" vector-effect=\"non-scaling-stroke\"/>' + '<path d=\"' + wPath + '\" fill=\"none\" stroke=\"#fbbf24\" stroke-width=\"2.2\" stroke-dasharray=\"5 3\" opacity=\"0.98\" vector-effect=\"non-scaling-stroke\"/>' + wEndDot) : '') +",
  "    convDot + dots + playhead + '</svg>';",
  '}',
].join('\n');

function renderWatchSetReelPage(origin, setInfo) {
  const setShareId = escapeHtml(setInfo.setShareId || '');
  const trainerDisplay = escapeHtml(setInfo.screenName || 'Trainer');
  const leagueDisplay = escapeHtml(cleanDvrLeagueName(setInfo.league || 'Great League'));
  const rep = setInfo.setAudit || {};
  const battles = Array.isArray(setInfo.battles) ? setInfo.battles : [];
  const recordLabel = escapeHtml(String(rep.recordLabel || (battles.length + ' Battles')));
  const setGrade = escapeHtml(String(rep.setGrade || 'A'));
  const timingGrade = escapeHtml(String(rep.timingGrade || 'N/A'));
  const headline = escapeHtml(String(rep.coachingHeadline || 'Automated 5-Battle Set Coach Audit'));
  const bullets = Array.isArray(rep.coachingBullets) ? rep.coachingBullets.slice(0, 4) : [];
  const topMoments = Array.isArray(rep.topMoments) ? rep.topMoments.slice(0, 5) : [];
  const causalCauses = Array.isArray(rep.causalRootCauses) ? rep.causalRootCauses.slice(0, 4) : [];
  const shareUrl = `${origin}/watch/set/${encodeURIComponent(setInfo.setShareId || '')}`;
  const pageTitle = `SilphScope Set Coach Reel • ${trainerDisplay} • ${leagueDisplay} (${recordLabel})`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${pageTitle}</title>
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${headline}" />
  <meta name="theme-color" content="#050810" />
  <style>
    :root {
      --bg: #050810;
      --card: #0b1526;
      --card-alt: #0f172a;
      --border: #1e293b;
      --accent: #38bdf8;
      --amber: #facc15;
      --emerald: #34d399;
      --rose: #fb7185;
      --text: #f8fafc;
      --muted: #94a3b8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: radial-gradient(circle at 15% 10%, rgba(56,189,248,0.12) 0%, transparent 45%), #050810;
      color: var(--text);
      padding: 14px;
    }
    .wm-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.16;
      z-index: 0;
    }
    .theme-watermark-svg { width: 500px; height: 500px; max-width: 90vw; max-height: 90vh; }
    .reel-shell {
      position: relative;
      z-index: 1;
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .scorecard {
      background: rgba(11, 21, 38, 0.92);
      border: 1px solid rgba(250, 204, 21, 0.35);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }
    .sc-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .pill {
      padding: 3px 9px;
      border-radius: 7px;
      font-size: 11.5px;
      font-weight: 800;
      border: 1px solid rgba(56, 189, 248, 0.35);
      background: rgba(15, 23, 42, 0.85);
    }
    .pill-amber { border-color: rgba(250, 204, 21, 0.45); background: rgba(250, 204, 21, 0.14); color: #fde68a; }
    .pill-emerald { border-color: rgba(52, 211, 153, 0.45); background: rgba(16, 185, 129, 0.15); color: #a7f3d0; }
    .pill-rose { border-color: rgba(251, 113, 133, 0.45); background: rgba(244, 63, 94, 0.15); color: #fecdd3; }
    .btn {
      cursor: pointer;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(56, 189, 248, 0.5);
      background: rgba(14, 116, 144, 0.28);
      color: #bae6fd;
      font-size: 11.5px;
      font-weight: 800;
    }
    .btn:hover { background: rgba(56, 189, 248, 0.32); color: #fff; }
    .bullets { margin: 0; padding-left: 18px; color: #cbd5e1; font-size: 12px; line-height: 1.5; }
    .tabs-bar, .moments-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .tab-btn {
      cursor: pointer;
      padding: 6px 11px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 800;
    }
    .tab-btn.active { border-color: var(--accent); background: rgba(56, 189, 248, 0.22); color: #fff; }
    .moment-chip {
      cursor: pointer;
      padding: 4px 9px;
      border-radius: 7px;
      border: 1px solid rgba(250, 204, 21, 0.4);
      background: rgba(15, 23, 42, 0.9);
      color: #fde68a;
      font-size: 11px;
      font-weight: 700;
    }
    .moment-chip:hover { border-color: var(--amber); background: rgba(250, 204, 21, 0.16); }
    .set-wp-card {
      background: rgba(2, 6, 23, 0.85);
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .set-wp-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 10px;
      color: #cbd5e1;
    }
    .set-wp-svg-wrap svg { width: 100%; height: 56px; display: block; }
    .stage-card {
      background: rgba(11, 21, 38, 0.92);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
      min-height: 540px;
      display: flex;
      flex-direction: column;
    }
    #set-reel-iframe {
      width: 100%;
      height: 76vh;
      min-height: 540px;
      border: none;
      background: #020617;
    }
    .non-dvr-panel {
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .inf-row {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: rgba(15, 23, 42, 0.85);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="wm-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="reel-shell">
    <div class="scorecard">
      <div class="sc-top">
        <div class="badges">
          <span class="pill pill-amber">🎓 Set Reel • @${trainerDisplay}</span>
          <span class="pill">${leagueDisplay} (${recordLabel})</span>
          <span class="pill pill-emerald">Set Grade ${setGrade} • Timing ${timingGrade} (${Math.round(Number(rep.timingAccuracyPct) || 0)}% Opt / -${Math.round(Number(rep.totalAvoidableTurnsLeaked) || 0)}T)</span>
          ${Number(rep.estimatedWinsSwungByLeaks) > 0 ? `<span class="pill pill-rose">🔥 ${Number(rep.estimatedWinsSwungByLeaks)} Flip-Eligible Loss</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn" id="btn-copy-set-link">🔗 Copy Set Link</button>
          <a class="btn" style="text-decoration:none" href="/vault?user=${encodeURIComponent(setInfo.screenName || '')}">☁️ Vault</a>
        </div>
      </div>
      ${rep.setDeltaSummary ? `<div style="font-size:11.5px;font-weight:700;color:#7dd3fc">${escapeHtml(String(rep.setDeltaSummary))}</div>` : ''}
      <div style="font-size:14px;font-weight:800;color:#fff">${headline}</div>
      <ul class="bullets">
        ${bullets.map((b) => `<li>${escapeHtml(String(b || ''))}</li>`).join('')}
      </ul>
      ${rep.nextSetCue ? `<div style="padding:5px 9px;border-radius:7px;background:rgba(23,37,84,0.75);border:1px solid rgba(250,204,21,0.35);color:#fde68a;font-size:11.5px;font-weight:700">${escapeHtml(String(rep.nextSetCue))}</div>` : ''}
      ${causalCauses.length > 0 ? `<div style="padding:7px 10px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.28);display:flex;flex-direction:column;gap:4px"><div style="font-size:10px;font-weight:900;color:#7dd3fc;text-transform:uppercase">🔍 Causal Root-Cause Breakdown</div>${causalCauses.map((rc) => `<div style="border-left:2px solid rgba(251,191,36,0.55);padding-left:7px;font-size:11px;color:#e2e8f0"><div style="display:flex;justify-content:space-between;gap:8px;font-weight:800"><span>${escapeHtml(String(rc.label || ''))}</span><span style="font-family:monospace;color:#fcd34d">${Number(rc.count || 0)}× (${Number(rc.lossCount || 0)}L · -${Number(rc.avgDeltaPct || 0)}% avg)</span></div><div style="font-size:10.5px;color:#94a3b8">↳ ${escapeHtml(String(rc.topLesson || ''))}</div></div>`).join('')}</div>` : ''}
      ${topMoments.length > 0 ? `
      <div class="moments-bar">
        <span style="font-size:10.5px;font-weight:800;color:#94a3b8;text-transform:uppercase">Top Moments:</span>
        ${topMoments.map((m, idx) => {
          const bNum = Number(m.battleIndexInSet) || (idx + 1);
          const isL = String(m.result || '').toUpperCase() === 'LOSS' ? ' Loss' : '';
          const tSecRound = Math.round(Number(m.tSec) || 0);
          const mPct = Math.round((m.verdict === 'SOUND_EV_PUNISH' ? Number(m.deltaHind || 0) : Number(m.deltaFog || 0)) * 100);
          const uMon = String(m.userPokemonName || '').trim();
          const mvName = String(m.moveName || '').trim();
          let chipText = '';
          if (Number(m.deltaFog) < 0 && m.kind === 'SHIELD' && uMon) {
            const hpTag = m.userHpBeforePct != null ? ` (${Math.round(Number(m.userHpBeforePct))}% HP)` : '';
            chipText = `🟠 #${bNum}${isL}: ${uMon}${hpTag} over-shielded ${mvName || 'Charged Move'} @${tSecRound}s (${mPct}%)`;
          } else if (Number(m.deltaFog) < 0 && m.kind === 'NO_SHIELD' && uMon) {
            const shTag = m.userShieldsBefore != null ? ` (${Math.round(Number(m.userShieldsBefore))}S)` : '';
            chipText = `🔴 #${bNum}${isL}: ${uMon}${shTag} didn't shield ${mvName || 'Charged Move'} @${tSecRound}s (${mPct}%)`;
          } else {
            const mAction = formatWorkerInflectionShortAction(m.kind, m.verdict, m.headline, m.deltaFog);
            chipText = `#${bNum} vs ${String(m.opponentLead || 'Opp')} @${tSecRound}s • ${mAction} (${mPct >= 0 ? '+' : ''}${mPct}%)`;
          }
          const chipStyle = m.verdict === 'SOUND_EV_PUNISH'
            ? ''
            : Number(m.deltaFog) < 0
              ? 'border-color:rgba(244,63,94,0.55);background:rgba(136,19,55,0.45);color:#fecdd3;'
              : 'border-color:rgba(52,211,153,0.55);background:rgba(6,78,59,0.45);color:#a7f3d0;';
          return `<button type="button" class="moment-chip" style="${chipStyle}" data-moment-idx="${idx}">${escapeHtml(chipText)}</button>`;
        }).join('')}
      </div>` : ''}
    </div>

    <div class="tabs-bar" id="set-battle-tabs"></div>
    <div class="stage-card" id="set-stage-card"></div>
  </div>

  <script>
    const SET_SHARE_ID = ${safeJsonForScript(setShareId)};
    const SET_SHARE_URL = ${safeJsonForScript(shareUrl)};
    const SET_LEAGUE = ${safeJsonForScript(cleanDvrLeagueName(setInfo.league || 'GREAT LEAGUE'))};
    const SET_BATTLES = ${safeJsonForScript(battles)};
    const SET_TOP_MOMENTS = ${safeJsonForScript(topMoments)};
    let activeBattleIdx = 0;

    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch) {
        return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;';
      });
    }
    ${CLIENT_WINPROB_HELPERS_JS}

    function encodeSimParam(payload) {
      const jsonStr = JSON.stringify(payload);
      const bytes = new TextEncoder().encode(jsonStr);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).split('+').join('-').split('/').join('_').replace(/=+$/, '');
    }

    function selectBattle(idx, seekSec) {
      if (!SET_BATTLES.length) return;
      activeBattleIdx = Math.max(0, Math.min(SET_BATTLES.length - 1, idx));
      renderTabs();
      renderStage(seekSec);
    }

    function renderTabs() {
      const row = document.getElementById('set-battle-tabs');
      if (!row) return;
      row.innerHTML = '';
      SET_BATTLES.forEach(function(b, idx) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tab-btn' + (idx === activeBattleIdx ? ' active' : '');
        const opp1 = (Array.isArray(b.opponents) && b.opponents[0]) || 'Opp';
        const dvrTag = b.shareId ? ' 🎥' : '';
        btn.textContent = '#' + (idx + 1) + ' ' + (b.result === 'WIN' ? '🏆 W' : '💀 L') + ' vs ' + opp1 + dvrTag;
        btn.onclick = function() { selectBattle(idx, 0); };
        row.appendChild(btn);
      });
    }

    function renderStage(seekSec) {
      const stage = document.getElementById('set-stage-card');
      if (!stage) return;
      const b = SET_BATTLES[activeBattleIdx];
      if (!b) {
        stage.innerHTML = '<div class="non-dvr-panel">No battles found in this set reel.</div>';
        return;
      }
      if (b.shareId) {
        const tQ = seekSec && Number(seekSec) > 0 ? ('&t=' + Math.max(0, Number(seekSec)).toFixed(1)) : '';
        const iframeSrc = '/watch/' + encodeURIComponent(b.shareId) + '?embed=1' + tQ;
        stage.innerHTML = '<iframe id="set-reel-iframe" title="Battle Replay"></iframe>';
        const fr = document.getElementById('set-reel-iframe');
        if (fr) fr.src = iframeSrc;
        return;
      }
      const audit = b.coachAudit || {};
      const infs = Array.isArray(audit.inflections) ? audit.inflections : [];
      const curve = Array.isArray(audit.winProbCurve) ? audit.winProbCurve : [];
      const mt = audit.moveTiming || {};
      const myTxt = Array.isArray(b.userPokemon) && b.userPokemon.length ? b.userPokemon.join(' / ') : 'User Team';
      const oppTxt = Array.isArray(b.opponents) && b.opponents.length ? b.opponents.join(' / ') : 'Opponents';
      let html = '<div class="non-dvr-panel">';
      html += '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
      html += '<div><div style="font-size:15px;font-weight:900">' + esc(b.result || 'BATTLE') + ' • ' + esc(myTxt) + ' vs ' + esc(oppTxt) + '</div>';
      html += '<div style="font-size:11.5px;color:#94a3b8;margin-top:2px">Non-DVR Telemetry Battle Log • Move Timing: ' + esc(mt.grade || 'N/A') + ' (' + (Number(mt.optimalOrTacticalPct) || 0) + '% Optimal)</div></div>';
      html += '</div>';
      if (curve.length >= 2) {
        const setMaxT = Math.max(10, Number((curve[curve.length - 1] && curve[curve.length - 1].tSec) || 90));
        html += '<div class="set-wp-card">';
        const hasBlindSet = curve.some(function(pt) { return typeof pt.wBlind === 'number'; });
        html += '<div class="set-wp-legend">' +
          '<span><strong>📈 FoW Win %:</strong> <span style="color:#34d399">● &gt;55%</span> · <span style="color:#38bdf8">● 45–55%</span> · <span style="color:#fb7185">● &lt;45%</span>' + (hasBlindSet ? ' · <span style="color:#94a3b8;font-weight:700">┈┈ Blind</span>' : '') + ' · <span style="color:#d8b4fe;font-weight:800">┈┈ Hindsight</span></span>' +
          '<span><span style="color:#34d399">● Good</span> <span style="color:#f43f5e">● Leak</span> <span style="color:#facc15">● RNG</span></span>' +
          '</div>';
        html += '<div class="set-wp-svg-wrap">' + buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc) + '</div>';
        html += '</div>';
      }
      if (infs.length === 0) {
        html += '<div class="inf-row"><span>No major win-probability blunders or swings detected in this battle.</span></div>';
      } else {
        infs.forEach(function(inf, ii) {
          const dp = Math.round((Number(inf.deltaFog) || 0) * 100);
          const shortAct = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary, inf.deltaFog);
          html += '<div class="inf-row"><div><strong>' + esc(shortAct) + ' @' + Math.round(Number(inf.tSec) || 0) + 's • ' + esc(inf.actualSummary || '') + '</strong><div style="font-size:11px;color:#94a3b8;margin-top:2px">Alt: ' + esc(inf.bestAltSummary || '') + (inf.pvSummary ? (' <span style="color:#c4b5fd">• ' + esc(inf.pvSummary) + '</span>') : '') + '</div></div>';
          html += '<div style="display:flex;align-items:center;gap:8px"><span style="font-family:monospace;font-weight:800">' + (dp >= 0 ? '+' : '') + dp + '% EV</span>';
          if (inf.stateSnapshot) {
            html += '<button type="button" class="btn" data-sim-inf="' + ii + '">🔀 What-If on Graph</button>';
          }
          html += '</div></div>';
        });
      }
      html += '</div>';
      stage.innerHTML = html;
      let activeSetWhatIfIdx = -1;
      stage.querySelectorAll('[data-sim-inf]').forEach(function(btnEl) {
        btnEl.addEventListener('click', function() {
          const ii = Number(btnEl.getAttribute('data-sim-inf'));
          const inf = infs[ii];
          const svgWrap = stage.querySelector('.set-wp-svg-wrap');
          if (!inf || !svgWrap || curve.length < 2) return;
          const setMaxT = Math.max(10, Number((curve[curve.length - 1] && curve[curve.length - 1].tSec) || 90));
          if (activeSetWhatIfIdx === ii) {
            activeSetWhatIfIdx = -1;
            btnEl.textContent = '🔀 What-If on Graph';
            svgWrap.innerHTML = buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc);
            return;
          }
          activeSetWhatIfIdx = ii;
          stage.querySelectorAll('[data-sim-inf]').forEach(function(ob) {
            ob.textContent = Number(ob.getAttribute('data-sim-inf')) === ii ? '✕ Clear Graph' : '🔀 What-If on Graph';
          });
          const t0 = Number(inf.tSec || 0);
          const dF = Number(inf.deltaFog || 0);
          const altMid = Math.max(0.02, Math.min(0.98, Number(inf.wAfterFog ?? 0.5) - dF));
          const actEnd = Number((curve[curve.length - 1] && curve[curve.length - 1].wFog) ?? 0.5);
          const altEnd = Math.max(0.02, Math.min(0.98, actEnd - dF * 1.15));
          const remF = Math.max(0.10, Math.min(1.0, (setMaxT - t0) / 150));
          const moeEnd = 0.04 + 0.12 * remF;
          const midPt = Math.min(setMaxT, t0 + 0.6);
          const wPts = [
            { tSec: t0, wFog: Number(inf.wBeforeFog ?? inf.wAfterFog ?? 0.5), wMinimax: Number(inf.wBeforeFog ?? 0.5), wInnerLow: Number(inf.wBeforeFog ?? 0.5), wInnerHigh: Number(inf.wBeforeFog ?? 0.5), wLow: Number(inf.wBeforeFog ?? 0.5), wHigh: Number(inf.wBeforeFog ?? 0.5) },
            { tSec: midPt, wFog: altMid, wMinimax: Math.max(0.02, altMid - 0.03), wInnerLow: Math.max(0.02, altMid - 0.04), wInnerHigh: Math.min(0.98, altMid + 0.03), wLow: Math.max(0.01, altMid - 0.06), wHigh: Math.min(0.99, altMid + 0.05) },
            { tSec: setMaxT, wFog: altEnd, wMinimax: Math.max(0.02, altEnd - 0.05), wInnerLow: Math.max(0.02, altEnd - 0.06), wInnerHigh: Math.min(0.98, altEnd + 0.04), wLow: Math.max(0.01, altEnd - moeEnd), wHigh: Math.min(0.99, altEnd + moeEnd) }
          ];
          svgWrap.innerHTML = buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc, wPts, dF <= 0);
        });
      });
    }

    document.querySelectorAll('[data-moment-idx]').forEach(function(btnEl) {
      btnEl.addEventListener('click', function() {
        const mi = Number(btnEl.getAttribute('data-moment-idx'));
        const m = SET_TOP_MOMENTS[mi];
        if (!m) return;
        let bIdx = SET_BATTLES.findIndex(function(b) { return b.battleId && b.battleId === m.battleId; });
        if (bIdx < 0) bIdx = Math.max(0, (Number(m.battleIndexInSet) || 1) - 1);
        selectBattle(bIdx, Math.max(0, (Number(m.tSec) || 0) - 3.0));
      });
    });

    const copyBtn = document.getElementById('btn-copy-set-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(SET_SHARE_URL).then(function() {
            copyBtn.textContent = '✅ Copied Set Link';
            setTimeout(function() { copyBtn.textContent = '🔗 Copy Set Link'; }, 2000);
          }).catch(function() {});
        }
      });
    }

    selectBattle(0, 0);
  </script>
</body>
</html>`;
}

function renderWatchSharePage(origin, shareInfo, isEmbed = false, liveCoachModel = null) {
  const coachModelPack = liveCoachModel && liveCoachModel.winProbWeights ? liveCoachModel : DEFAULT_COACH_MODEL;
  const shareId = escapeHtml(shareInfo.shareId || '');
  const hideNamesDefault = Boolean(shareInfo.hideNames);
  const shouldRedactServerTrainerName = Boolean(hideNamesDefault && !shareInfo.isReplayOwner);
  const effectiveWatchScreenName = shouldRedactServerTrainerName
    ? 'Trainer'
    : (shareInfo.screenName || 'Trainer');
  const trainerDisplay = hideNamesDefault ? 'Trainer' : escapeHtml(effectiveWatchScreenName);
  const league = escapeHtml(cleanDvrLeagueName(shareInfo.league || 'GBL'));
  const result = escapeHtml(shareInfo.result || 'BATTLE');
  const matchup = escapeHtml(shareInfo.matchupSummary || 'Pokémon GO PvP Replay');
  const viewerTierClean = String(shareInfo.viewerTier || 'free').toLowerCase();
  const isViewerProOrVip = viewerTierClean === 'pro' || viewerTierClean === 'vip';
  const videoUrl = `${origin}/v1/replays/stream/${encodeURIComponent(shareInfo.shareId)}/video.mp4`;
  const traceUrl = `${origin}/v1/replays/stream/${encodeURIComponent(shareInfo.shareId)}/trace.jsonl`;
  const pageTitle = `SilphScope PvP Replay • ${matchup}`;
  const pageDesc = `${trainerDisplay} • ${league} (${result}) — Watch with interactive Live HUD, 3x3 Matrix, Move Pacing & Frame-Step Controls.`;
  const vaultReturnHref = shouldRedactServerTrainerName
    ? '/vault'
    : `/vault${shareInfo.screenName && String(shareInfo.screenName).toLowerCase() !== 'featured' ? '?user=' + encodeURIComponent(shareInfo.screenName) : ''}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
  <title>${pageTitle}</title>
  <meta property="og:type" content="video.other" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${pageDesc}" />
  <meta property="og:video" content="${videoUrl}" />
  <meta property="og:video:secure_url" content="${videoUrl}" />
  <meta property="og:video:type" content="video/mp4" />
  <meta property="og:video:width" content="544" />
  <meta property="og:video:height" content="1184" />
  <meta name="twitter:card" content="player" />
  <meta name="twitter:title" content="${pageTitle}" />
  <meta name="twitter:description" content="${pageDesc}" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="SilphScope DVR" />
  <meta name="application-name" content="SilphScope DVR" />
  <link rel="apple-touch-icon" href="/pwa-icon-192.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --rose: #f43f5e;
      --text: #f8fafc;
      --muted: #94a3b8;
      --text-dim: #94a3b8;
      --cta-text: #050810;
    }
    html.watch-light body {
      background-color: var(--bg);
      color: var(--text);
    }
    html.watch-light .close-theater-x {
      background: rgba(255, 255, 255, 0.94);
      border-color: var(--accent);
      color: var(--accent);
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.16);
    }
    html.watch-light .close-theater-x:hover {
      background: var(--accent);
      color: var(--cta-text);
    }
    html.watch-light .tools-drawer,
    html.watch-light .top-bar,
    html.watch-light .controls-bar,
    html.watch-light .compact-customizer-bar,
    html.watch-light .panel-box {
      background: rgba(255, 255, 255, 0.94) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light button,
    html.watch-light .btn-link,
    html.watch-light .drawer-toggle-btn {
      background: var(--card-alt) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light button.active {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    html.watch-light .tp-collapse-btn {
      color: var(--accent) !important;
    }
    html.watch-light .winprob-toggle-btn {
      color: var(--accent) !important;
    }
    html.watch-light .event-chip {
      background: var(--card-alt) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light .event-chip.chip-charge { border-color: var(--accent); color: var(--accent); }
    html.watch-light .event-chip.chip-swap { border-color: #0369a1; color: #0369a1; }
    html.watch-light .event-chip.chip-shield { border-color: #6d28d9; color: #6d28d9; }
    html.watch-light .event-chip.chip-faint { border-color: #be123c; color: #be123c; }
    html.watch-light .event-chip.chip-anomaly { border-color: #b45309; color: #b45309; }
    html.watch-light .event-chip:hover,
    html.watch-light .event-chip.active-chip {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      max-height: 100dvh;
      overflow: hidden;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      background-color: #02060d;
      color: var(--text);
      display: flex;
      flex-direction: column;
      position: relative;
      user-select: none;
    }
    .close-theater-x {
      position: fixed;
      top: max(10px, env(safe-area-inset-top, 10px));
      right: 12px;
      z-index: 90;
      width: 36px;
      height: 36px;
      border-radius: 12px;
      background: rgba(var(--card-rgb), 0.9);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1.5px solid var(--accent);
      color: var(--text);
      font-size: 15px;
      font-weight: 900;
      display: ${isEmbed ? 'none' : 'inline-flex'};
      align-items: center;
      justify-content: center;
      cursor: pointer;
      text-decoration: none;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.85), 0 0 14px rgba(var(--accent-rgb), 0.35);
      transition: all 0.15s ease;
    }
    .close-theater-x:hover {
      background: var(--card);
      color: var(--accent-hover);
      border-color: var(--accent-hover);
      transform: scale(1.04);
    }
    button, .btn-link {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;
      white-space: nowrap;
      flex-shrink: 0;
    }
    button:hover, .btn-link:hover {
      background: #14253e;
      border-color: var(--accent);
      color: var(--accent-hover);
    }
    button.active {
      background: rgba(45, 212, 191, 0.18);
      border-color: var(--accent);
      color: var(--accent);
    }
    main {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 4px 6px max(4px, env(safe-area-inset-bottom, 4px));
      gap: 4px;
      overflow: hidden;
    }
    .theater-workspace {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      overflow: hidden;
    }
    .stage-wrap {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      gap: 10px;
      overflow: hidden;
    }
    .video-box {
      position: relative;
      height: 100%;
      max-height: 100%;
      width: auto;
      max-width: 100%;
      aspect-ratio: 544 / 1184;
      background: #000;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid rgba(45, 212, 191, 0.22);
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .hud-layer {
      position: absolute;
      left: 2px;
      right: 2px;
      bottom: 10px;
      background: transparent;
      border: none;
      padding: 0;
      pointer-events: auto;
      opacity: 1;
      transition: top 0.2s, bottom 0.2s, opacity 0.15s;
      z-index: 10;
    }
    html.clean-stage .close-theater-x,
    html.clean-stage .controls-bar,
    html.clean-stage #diag-issue-banner {
      display: none !important;
    }
    html.clean-stage main,
    html.clean-stage .theater-workspace,
    html.clean-stage .stage-wrap {
      padding: 0 !important;
      margin: 0 !important;
      gap: 0 !important;
    }
    html.clean-stage .video-box {
      width: 100vw !important;
      height: 100vh !important;
      max-width: none !important;
      max-height: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }
    .hud-layer.pos-top {
      top: 18px;
      bottom: auto;
    }
    .hud-layer iframe {
      width: 100%;
      height: 340px;
      border: none;
      background: transparent;
      display: block;
      overflow: hidden;
    }
    .stage-wrap.side-by-side .hud-layer {
      position: static;
      width: min(46vw, 380px);
      background: transparent;
      border: none;
      padding: 0;
      align-self: center;
    }
    .controls-bar {
      flex-shrink: 0;
      width: 100%;
      max-width: 680px;
      background: rgba(10, 19, 34, 0.96);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      z-index: 30;
      overflow: hidden;
    }
    .control-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      width: 100%;
      flex-wrap: wrap;
      overflow: hidden;
    }
    .playback-btns {
      display: flex;
      gap: 3px;
      align-items: center;
      flex-shrink: 1;
      min-width: 0;
    }
    .playback-btns button {
      padding: 4px 6px;
      font-size: 10.5px;
    }
    .drawer-toggle-btn {
      padding: 4px 7px;
      font-size: 10.5px;
      font-weight: 800;
      border-color: rgba(var(--accent-rgb), 0.5);
      color: var(--muted);
      background: var(--card-alt);
    }
    @media (max-width: 390px) {
      .playback-btns { gap: 2px; }
      .playback-btns button { padding: 3.5px 5px; font-size: 10px; }
      .drawer-toggle-btn { padding: 3.5px 6px; font-size: 10px; }
    }
    .compact-customizer-bar {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 5px 6px;
      background: var(--card-alt);
      border: 1px solid rgba(var(--accent-rgb), 0.36);
      border-radius: 7px;
      max-height: 78px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--accent) var(--card-alt);
    }
    .compact-customizer-bar button {
      font-size: 9.5px;
      padding: 2.5px 6px;
    }
    @media (min-width: 900px) and (min-aspect-ratio: 11/10) {
      .compact-customizer-bar {
        max-height: none;
        overflow: visible;
      }
    }
    /* Mobile/Portrait Drawer: expands smoothly to 18dvh (within 10-20% vertical screen height),
       automatically shrinking .stage-wrap video above it with vertical-only scrolling inside! */
    .tools-drawer {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding-top: 5px;
      border-top: 1px solid var(--border);
      max-height: 18dvh;
      min-height: 11dvh;
      overflow-y: auto;
      overflow-x: hidden;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      scrollbar-color: var(--accent) var(--card-alt);
    }
    .tools-drawer.open {
      display: flex;
    }
    .tools-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      width: 100%;
    }
    .tools-group button {
      padding: 3.5px 7px;
      font-size: 10.5px;
    }
    .timeline-section {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
      padding-top: 4px;
      border-top: 1px dashed var(--border);
    }
    .chips-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: var(--accent);
    }
    .chips-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      width: 100%;
      overflow-x: hidden;
      padding-bottom: 2px;
    }
    #turning-points-section {
      flex: 0 0 auto;
    }
    .tp-collapse-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 7px;
      border-radius: 7px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      color: var(--accent);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      cursor: pointer;
      text-align: left;
      white-space: normal;
    }
    .tp-collapse-btn:hover {
      background: rgba(var(--accent-rgb), 0.14);
      border-color: var(--accent);
    }
    .tp-collapse-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .tp-collapse-sub {
      font-size: 9px;
      color: var(--text-dim);
      text-transform: none;
      font-weight: 600;
    }
    .tp-collapse-chev {
      font-size: 9.5px;
      font-weight: 800;
      color: var(--cyan);
      text-transform: none;
      background: rgba(var(--accent-rgb), 0.14);
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      border-radius: 999px;
      padding: 1px 6px;
      white-space: nowrap;
    }
    @media (max-width: 400px) {
      .tp-collapse-sub { display: none; }
    }
    #turning-points-section.tp-collapsed #turning-points-chips {
      display: none !important;
    }
    #turning-points-chips {
      max-height: 220px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      flex-wrap: nowrap;
      align-items: stretch;
      gap: 5px;
    }
    .tp-two-col-hdr {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      gap: 6px;
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #94a3b8;
      padding: 0 2px;
    }
    .tp-two-col-row {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      gap: 6px;
      align-items: start;
      width: 100%;
    }
    .tp-alt-btn {
      white-space: normal;
      word-break: break-word;
      line-height: 1.25;
      text-align: left;
    }
    .tp-more-wrap {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .event-chip {
      font-size: 10px;
      font-weight: 700;
      padding: 2.5px 7px;
      border-radius: 999px;
      background: var(--card-alt);
      border: 1px solid var(--border);
      color: var(--text);
      cursor: pointer;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      transition: border-color 0.15s, background 0.15s, color 0.15s;
    }
    .event-chip.chip-charge { border-color: rgba(var(--accent-rgb), 0.42); color: var(--accent-hover); }
    .event-chip.chip-swap { border-color: rgba(56, 189, 248, 0.42); color: #bae6fd; }
    .event-chip.chip-shield { border-color: rgba(168, 85, 247, 0.45); color: #e9d5ff; }
    .event-chip.chip-faint { border-color: rgba(244, 63, 94, 0.45); color: #fecdd3; }
    .event-chip.chip-anomaly { border-color: rgba(var(--amber-rgb), 0.5); color: var(--amber); }
    .event-chip.chip-blunder { border-color: rgba(244, 63, 94, 0.72); background: rgba(136, 19, 55, 0.55); color: #fecdd3; }
    .event-chip.chip-brilliant { border-color: rgba(52, 211, 153, 0.72); background: rgba(6, 95, 70, 0.55); color: #a7f3d0; }
    .event-chip.chip-timing { border-color: rgba(250, 204, 21, 0.65); background: rgba(120, 53, 15, 0.52); color: #fde68a; }
    .watch-coach-strip {
      display: none;
      flex-direction: column;
      gap: 3px;
      width: 100%;
    }
    .watch-coach-strip.visible { display: flex; }
    .watch-coach-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(56, 189, 248, 0.32);
      color: var(--text);
      min-height: 20px;
      overflow: hidden;
    }
    .watch-coach-callout {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--cyan);
    }
    .watch-timing-pill {
      flex-shrink: 0;
      font-size: 9.5px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      border: 1px solid rgba(52, 211, 153, 0.45);
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
    }
    .watch-timing-pill.warn { border-color: rgba(250, 204, 21, 0.5); background: rgba(245, 158, 11, 0.16); color: #fde68a; }
    .watch-timing-pill.bad { border-color: rgba(244, 63, 94, 0.55); background: rgba(244, 63, 94, 0.18); color: #fda4af; }
    .watch-timing-pill.locked { border-color: rgba(148, 163, 184, 0.4); background: rgba(51, 65, 85, 0.45); color: #cbd5e1; }
    .winprob-legend-row {
      display: none;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 9px;
      color: #cbd5e1;
      padding: 0 2px;
    }
    .winprob-legend-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .winprob-toggle-btn {
      padding: 1px 6px;
      font-size: 9px;
      font-weight: 800;
      border-radius: 999px;
      border: 1px solid rgba(var(--accent-rgb), 0.4);
      background: rgba(15, 23, 42, 0.85);
      color: var(--cyan);
      cursor: pointer;
      line-height: 1.3;
    }
    .winprob-toggle-btn:hover {
      background: rgba(var(--accent-rgb), 0.2);
      border-color: var(--accent);
      color: var(--text);
    }
    .winprob-sparkline-box {
      position: relative;
      width: 100%;
      height: 48px;
      background: rgba(2, 6, 23, 0.9);
      border: 1px solid rgba(30, 41, 59, 0.9);
      border-radius: 6px;
      cursor: pointer;
      overflow: hidden;
    }
    .winprob-sparkline-box svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .watch-sim-btn {
      flex-shrink: 0;
      font-size: 9.5px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid rgba(56, 189, 248, 0.45);
      background: rgba(14, 116, 144, 0.25);
      color: #bae6fd;
      cursor: pointer;
    }
    .watch-sim-btn:hover { background: rgba(56, 189, 248, 0.35); color: #fff; }
    .watch-whatif-drawer {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(2, 6, 23, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.35);
      font-size: 10px;
      color: var(--text);
    }
    .watch-whatif-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 3px 5px;
      border-radius: 5px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(51, 65, 85, 0.65);
    }
    .watch-whatif-row.best { border-color: rgba(52, 211, 153, 0.6); background: rgba(6, 78, 59, 0.32); }
    .event-chip:hover, .event-chip.active-chip {
      border-color: var(--accent);
      color: var(--text);
      background: rgba(var(--accent-rgb), 0.28);
      box-shadow: 0 0 8px rgba(var(--accent-rgb), 0.28);
    }
    /* Mobile / Portrait Viewports: Allow smooth vertical page scrolling and keep the
       portrait video + HUD large above the fold (~74dvh, or ~79dvh if FoW graph hidden)
       so controls and expanded Turning Points / Tools never crush the video width. */
    @media (max-width: 899px), (max-aspect-ratio: 11/10) {
      html:not(.clean-stage),
      html:not(.clean-stage) body {
        height: auto;
        min-height: 100dvh;
        max-height: none;
        overflow-y: auto;
        overflow-x: hidden;
        -webkit-overflow-scrolling: touch;
      }
      html:not(.clean-stage) main {
        flex: 0 0 auto;
        justify-content: flex-start;
        overflow: visible;
        padding: 6px 6px max(18px, env(safe-area-inset-bottom, 18px));
        gap: 6px;
      }
      html:not(.clean-stage) .theater-workspace {
        flex: 0 0 auto;
        justify-content: flex-start;
        overflow: visible;
        gap: 6px;
      }
      html:not(.clean-stage) .stage-wrap {
        flex: 0 0 auto;
        height: min(74dvh, calc((100vw - 12px) * 1184 / 544));
        min-height: 300px;
        overflow: visible;
      }
      html:not(.clean-stage).watch-spark-hidden .stage-wrap {
        height: min(79dvh, calc((100vw - 12px) * 1184 / 544));
      }
      html:not(.clean-stage) .controls-bar {
        overflow: visible;
      }
      html:not(.clean-stage) .tools-drawer {
        max-height: none;
        min-height: 0;
        overflow: visible;
      }
      html:not(.clean-stage) #turning-points-chips {
        max-height: none;
        overflow-y: visible;
      }
    }
    /* Desktop / Wide Landscape Aspect Ratios: Video stays ~98dvh tall on the left,
       and Playback + Tools + Multi-line Timeline dock into a spacious right sidebar! */
    @media (min-width: 900px) and (min-aspect-ratio: 11/10) {
      main {
        padding: 10px 56px 10px 16px;
      }
      .theater-workspace {
        flex-direction: row;
        align-items: stretch;
        justify-content: center;
        gap: 16px;
        max-width: 1360px;
      }
      .stage-wrap {
        flex: 0 1 auto;
        width: auto;
        height: 100%;
      }
      .controls-bar {
        width: 370px;
        max-width: 40vw;
        height: 100%;
        max-height: 100%;
        padding: 12px;
        gap: 10px;
        display: flex;
        flex-direction: column;
      }
      .drawer-toggle-btn {
        display: none !important;
      }
      .tools-drawer {
        display: flex !important;
        flex: 1;
        min-height: 0;
        max-height: none;
        overflow-y: auto;
        padding-top: 10px;
        gap: 10px;
      }
      .timeline-section {
        flex: 1;
        padding-top: 8px;
      }
      #turning-points-section {
        flex: 0 0 auto;
        padding-top: 6px;
      }
      #turning-points-chips {
        max-height: none;
        overflow-y: visible;
      }
      .event-chip {
        font-size: 11px;
        padding: 3.5px 9px;
      }
    }
  </style>
</head>
<body>
  <!-- Bordered 'X' Close Button (Standalone /watch/:shareId returns to DVR Vault) -->
  <button
    type="button"
    class="close-theater-x"
    onclick="closeReplayTheater()"
    title="Close Replay & Return to Vault"
    aria-label="Close Replay"
  >✕</button>

  <!-- Hidden legacy spans so JS helpers never null-ref -->
  <span id="hdr-trainer" style="display:none">@${trainerDisplay}</span>

  <main>
    <div id="diag-issue-banner" style="flex-shrink:0;width:100%;max-width:960px;background:rgba(var(--amber-rgb),0.12);border:1px solid rgba(var(--amber-rgb),0.45);border-radius:8px;padding:4px 10px;font-size:11px;color:var(--text);display:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'flex' : 'none'};flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px">
      <div id="diag-issue-text">🚩 <strong>Issue:</strong> ${escapeHtml(shareInfo.userIssueNote || 'Flagged for diagnostic review')}</div>
      <div style="display:flex;align-items:center;gap:5px">
        <button id="btn-edit-issue" onclick="flagOrEditCurrentIssue()" style="padding:2px 7px;font-size:10.5px;border-color:var(--amber);color:var(--amber)">✏️ Edit</button>
        <button id="btn-unflag-issue" onclick="unflagCurrentIssue()" style="padding:2px 7px;font-size:10.5px">↩️ Unflag</button>
      </div>
    </div>

    <div class="theater-workspace">
      <div class="stage-wrap" id="stage-wrap">
        <div class="video-box" id="video-box">
          <video id="replay-video" src="${videoUrl}" playsinline preload="metadata" crossorigin="anonymous" onclick="togglePlay()"></video>
          <div class="hud-layer pos-top" id="hud-layer">
            <iframe id="hud-iframe" src="/overlay.html?replay=1&v=836" scrolling="no" title="SilphScope PvP HUD"></iframe>
          </div>
        </div>
      </div>

      <div class="controls-bar">
        <div id="watch-coach-strip" class="watch-coach-strip">
          <div id="winprob-legend-row" class="winprob-legend-row" style="display:none"></div>
          <div id="winprob-sparkline-box" class="winprob-sparkline-box" style="display:none" title="Click anywhere on Win-Probability Curve to seek replay"></div>
          <div id="live-coach-banner" class="watch-coach-banner" style="display:none">
            <span id="live-coach-callout" class="watch-coach-callout"></span>
            <span id="watch-timing-pill" class="watch-timing-pill"></span>
            <button type="button" id="btn-watch-whatif" class="watch-sim-btn" onclick="toggleWatchWhatIfDrawer()" title="Project Counterfactual What-If Trajectory Directly Onto Graph">🔀 What-If</button>
            <button type="button" id="btn-watch-note" class="watch-sim-btn" style="display:none;border-color:rgba(250,204,21,0.5);color:#fde68a" onclick="toggleWatchNoteDrawer()" title="Add Trainer or Coach Note at Current Replay Time">🎓 Note</button>
            <button type="button" id="btn-watch-invite-coach" class="watch-sim-btn" style="display:none;border-color:rgba(168,85,247,0.5);color:#e9d5ff" onclick="copyWatchCoachInviteLink()" title="Copy 14-Day External Coach Review Link (?reviewToken=)">🔗 Coach Link</button>
          </div>
          <div id="watch-whatif-drawer" class="watch-whatif-drawer" style="display:none"></div>
          <div id="watch-note-drawer" class="watch-whatif-drawer" style="display:none"></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;width:100%">
          <input type="range" id="video-scrubber" min="0" max="1000" value="0" style="flex:1;height:16px;accent-color:var(--accent);cursor:pointer;margin:0" oninput="scrubVideo(this.value)" />
          <span id="time-readout" style="font-size:10.5px;font-family:monospace;font-weight:700;color:var(--muted);min-width:74px;text-align:right">0.0s / 0.0s</span>
        </div>
        <div class="control-row">
          <div class="playback-btns">
            <button onclick="stepFrame(-1)" title="Previous Frame">⏮</button>
            <button onclick="togglePlay()" id="btn-play">▶️ Play</button>
            <button onclick="stepFrame(1)" title="Next Frame">⏭</button>
            <button onclick="setSpeed(0.5)" id="spd-05">0.5x</button>
            <button onclick="setSpeed(1)" id="spd-1" class="active">1x</button>
            <button onclick="setSpeed(2)" id="spd-2">2x</button>
          </div>
          <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">
            <span id="watch-cursor-main-slot" style="display:inline-flex;align-items:center">${isViewerProOrVip ? '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor-main" style="padding:4px 7px;font-size:10.5px" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
            <button onclick="toggleToolsDrawer()" id="btn-tools-toggle" class="drawer-toggle-btn" title="Expand Tools & Key Events Timeline">⚙️ Tools/Timeline ▾</button>
          </div>
        </div>
        <div id="compact-customizer-bar" class="compact-customizer-bar">
          <span id="cmp-summary-label" style="font-size:9.5px;font-weight:800;color:var(--accent);margin-right:2px">🧩 Compact: Moves (Def)</span>
          <button type="button" id="cmp-pre-moves-def" onclick="applyReplayCompactPreset('moves_default')" title="Header (Shields/E) + Opp Moves + My Moves + Swap/CMP + Shield Call">Moves (Def)</button>
          <button type="button" id="cmp-pre-minimal" onclick="applyReplayCompactPreset('minimal')" title="Header + 2-Line Pacing &amp; Backline Strip + Swap/CMP + Shield Call">Minimal</button>
          <button type="button" id="cmp-pre-moves" onclick="applyReplayCompactPreset('coach_moves')" title="Header + Opp Moves + 2-Line Pacing &amp; Backline Strip + Swap/CMP + Shield Call">Strip+Opp</button>
          <button type="button" id="cmp-pre-full" onclick="applyReplayCompactPreset('full_lite')" title="All Compact HUD Modules Enabled">Full-Lite</button>
          <span style="color:#475569;font-size:10px">|</span>
          <button type="button" id="cmp-chip-opp" onclick="toggleReplayCompactChip('showOppAttacks')" title="Toggle Opponent Charged Moves & Timing Bars">⚔️ Opp</button>
          <button type="button" id="cmp-chip-my" onclick="toggleReplayCompactChip('showMyAttacks')" title="Toggle Your Charged Moves & Timing Bars">⚡ Mine</button>
          <button type="button" id="cmp-chip-strip-pace" onclick="toggleReplayCompactChip('showStripPacing')" title="Toggle Line 1 Neutral Safe-Farm / Throw / Catch Pacing">🎯 Pace Line</button>
          <button type="button" id="cmp-chip-backline" onclick="toggleReplayCompactChip('showBackline')" title="Toggle Line 2 Opponent Backline Prediction">🔮 Backline</button>
          <button type="button" id="cmp-chip-matrix" onclick="toggleReplayCompactChip('showMatrix')" title="Toggle 3x3 Asymmetric Matchup Matrix">📊 Matrix</button>
          <button type="button" id="cmp-chip-pacing" onclick="toggleReplayCompactChip('showPacing')" title="Toggle Swap Clocks & CMP Pacing Badges">⏱️ Swap/CMP</button>
          <button type="button" id="cmp-chip-toolbar" onclick="cycleReplayCompactToolbar()" title="Cycle Action Toolbar Mode (Auto / Always / Hidden)">🎥 Bar: Auto</button>
          <button type="button" id="cmp-chip-dmg" onclick="cycleWatchDmgMode()" class="active" title="Cycle 3-Tier HUD Damage Display (● Colored Dots / Full % / Counts Only)">🎨 Dmg: ● Dots</button>
          <button type="button" id="cmp-chip-leak" onclick="cycleWatchLeakGraph()" class="active" title="Cycle Leak-Turn Mini-Wave Graph (Lead Only / All Matchups / Below / Off)">📈 Leak: Lead</button>
          <span id="cmp-cursor-slot" style="display:contents">${isViewerProOrVip ? '<button type="button" id="cmp-chip-cursor" onclick="toggleWatchEnergyCursor()" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
          <button type="button" id="cmp-chip-shield" onclick="toggleShieldHud()" class="${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? 'active' : ''}" title="Toggle Attack Incoming! Shield Decision Card">${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? '🛡️ Shield' : '🔒 Shield'}</button>
          <button type="button" id="cmp-chip-legacy" onclick="toggleLegacyCoachReplay()" style="display:none" title="Toggle original recorded AI Tactical Coach calls from this legacy replay">🕰️ Legacy AI</button>
          <button type="button" id="cmp-btn-share" onclick="shareCurrentReplayMoment(this)" style="border-color:rgba(56,189,248,0.55);color:#bae6fd" title="Copy Shareable Link with This Real-Time Compact HUD Config">🔗 Share HUD</button>
        </div>
        <div class="timeline-section" id="turning-points-section" style="display:none">
          <button type="button" id="btn-tp-toggle" class="tp-collapse-btn" onclick="toggleTurningPointsSection()" aria-expanded="false" title="Show or hide Key Turning Points &amp; What-If timeline">
            <span id="turning-points-label">🎯 Key Turning Points</span>
            <span class="tp-collapse-right">
              <span class="tp-collapse-sub">Coach moments &amp; notes</span>
              <span id="turning-points-chevron" class="tp-collapse-chev">▸ Show</span>
            </span>
          </button>
          <div class="chips-row" id="turning-points-chips"></div>
        </div>
        <div class="tools-drawer" id="tools-drawer">
          <div class="tools-group">
            <button onclick="setHudMode('live')" id="mode-live" class="active">👁️ HUD</button>
            <button onclick="setHudMode('compact')" id="mode-compact">COMPACT</button>
            <button onclick="setHudMode('diag')" id="mode-diag">DIAG</button>
            <button onclick="setHudMode('off')" id="mode-off">HUD OFF</button>
            <button type="button" onclick="cycleWatchDmgMode()" id="btn-watch-dmg-mode" class="active" title="Cycle 3-Tier HUD Damage Display (● Colored Dots / Full % / Counts Only)">🎨 Dmg: ● Dots</button>
            <button type="button" onclick="cycleWatchLeakGraph()" id="btn-watch-leak-graph" class="active" title="Cycle Leak-Turn Mini-Wave Graph (Lead Only / All Matchups / Below / Off)">📈 Leak: Lead</button>
            <span id="tools-cursor-slot" style="display:contents">${isViewerProOrVip ? '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
            <button onclick="toggleHudPos()" id="btn-pos" title="Move HUD Top/Bottom">⬆️ Top</button>
            <button onclick="setSpeed(0.25)" id="spd-025">0.25x</button>
            <button onclick="toggleShieldHud()" id="btn-shield-hud" class="${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? 'active' : ''}">${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? '🛡️ Shield: ON' : '🔒 Shield'}</button>
            <button type="button" id="btn-legacy-coach" onclick="toggleLegacyCoachReplay()" style="display:none" title="Show original recorded AI Tactical Coach calls from this legacy video">🕰️ Legacy AI: OFF</button>
            <button id="btn-layout" onclick="toggleLayout()">📐 Side-by-Side: OFF</button>
            <div style="display:inline-flex;align-items:center;gap:4px;background:var(--card-alt);border:1px solid var(--border);border-radius:7px;padding:2px 6px">
              <span style="font-size:9.5px;color:var(--muted);font-weight:700">HUD</span>
              <input type="range" id="hud-opacity" min="25" max="100" value="50" style="width:52px;height:12px;accent-color:var(--accent);margin:0" title="HUD Opacity (50% Default)" oninput="updateOpacity(this.value)" />
            </div>
            <button id="btn-clear-bg" class="active" onclick="toggleWatchClearBg()" title="Toggle Universal Transparent HUD Card Backgrounds">🪟 Clear: ON</button>
            <button id="btn-privacy" onclick="togglePrivacy()">🕵️ ${hideNamesDefault ? 'Hidden' : 'Names'}</button>
            <button onclick="shareCurrentReplayMoment(this)" id="btn-share-moment" title="Share Replay Link with Active HUD Config">📤 Share</button>
            <button id="btn-flag-issue-hdr" onclick="flagOrEditCurrentIssue()" style="border-color:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? '#f59e0b' : '#b91c1c'};color:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? '#fbbf24' : '#fca5a5'}">🚩 ${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'Flagged ✓' : 'Flag'}</button>
            <button id="btn-unflag-issue-hdr" onclick="unflagCurrentIssue()" style="display:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'inline-flex' : 'none'}">↩️ Unflag</button>
            <button id="btn-export" onclick="exportWithHud()">💾 Export</button>
          </div>
          <div class="timeline-section" id="timeline-section">
            <div class="chips-header">
              <span id="chips-count-label">⏭ Battle Timeline</span>
              <span style="font-size:9px;color:var(--text-dim);text-transform:none;font-weight:600">0s → End • Tap to jump</span>
            </div>
            <div class="chips-row" id="event-chips"></div>
          </div>
        </div>
      </div>
    </div>
  </main>

  <script>
    const VAULT_RETURN_HREF = ${safeJsonForScript(vaultReturnHref)};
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
    const TRACE_URL = ${safeJsonForScript(traceUrl)};
    const SHARE_ID = ${safeJsonForScript(shareInfo.shareId || '')};
    const SHARE_BATTLE_ID = ${safeJsonForScript(shareInfo.battleId || '')};
    const PVP_DB = ${safeJsonForScript(COMPACT_PVP_DB)};
    const LIVE_COACH_MODEL = ${safeJsonForScript(coachModelPack)};
    const SHARE_LEAGUE = ${safeJsonForScript(cleanDvrLeagueName(shareInfo.league || 'GREAT LEAGUE'))};
    function cleanWatchLg(s) {
      const stripped = String(s || '').trim().replace(/\\s*\\((?:≤|<=)?\\s*(?:500|1500|2500|10000)(?:\\s*CP)?\\)\\s*$/i, '').trim();
      const u = stripped.toUpperCase();
      if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
      if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
      if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
      return stripped.replace(/\\bBattle\\s+Frontier\\b/gi, 'BF');
    }
    const SHARE_MATCHUP = ${safeJsonForScript(shareInfo.matchup || '')};
    const SHARE_DURATION_SEC = Number(${safeJsonForScript(Number(shareInfo.durationSec) || 0)}) || 0;
    const SHARE_USER_TIER = ${safeJsonForScript(shareInfo.userTier || 'pro')};
    const IS_SHIELD_HUD_UNLOCKED = SHARE_USER_TIER !== 'free' && SHARE_USER_TIER !== 'comp';
    let currentIssueNote = ${safeJsonForScript(shareInfo.userIssueNote || '')};
    let isIssueFlagged = ${safeJsonForScript(Boolean(shareInfo.userIssueNote || shareInfo.manuallyFlagged))};
    const DEFAULT_HIDE_NAMES = ${safeJsonForScript(hideNamesDefault)};
    const IS_EMBED = ${safeJsonForScript(Boolean(isEmbed))};
    let hideNames = DEFAULT_HIDE_NAMES;
    const rawTrainerName = ${safeJsonForScript(effectiveWatchScreenName)};
    const IS_FEATURED_SHARE = String(SHARE_ID || '').startsWith('f_') || String(rawTrainerName || '').toLowerCase() === 'featured';
    const EFFECTIVE_SHARER_TIER = IS_FEATURED_SHARE ? 'vip' : String(SHARE_USER_TIER || 'free').toLowerCase();
    const HAS_SHARER_TIMING = EFFECTIVE_SHARER_TIER === 'supporter' || EFFECTIVE_SHARER_TIER === 'base' || EFFECTIVE_SHARER_TIER === 'pro' || EFFECTIVE_SHARER_TIER === 'vip' || EFFECTIVE_SHARER_TIER === 'comp';
    const HAS_SHARER_FULL_COACH = EFFECTIVE_SHARER_TIER === 'pro' || EFFECTIVE_SHARER_TIER === 'vip' || EFFECTIVE_SHARER_TIER === 'comp';
    const HAS_VALID_REVIEW_TOKEN = ${safeJsonForScript(Boolean(shareInfo.hasValidReviewToken))};
    const ACTIVE_REVIEW_TOKEN = ${safeJsonForScript(String(shareInfo.activeReviewToken || ''))};
    let VIEWER_OWN_TIER = ${safeJsonForScript(String(shareInfo.viewerTier || 'free').toLowerCase())};
    let IS_VIEWER_PRO_OR_VIP = (VIEWER_OWN_TIER === 'pro' || VIEWER_OWN_TIER === 'vip');
    let CAN_VIEWER_USE_WHATIF = Boolean(
      IS_FEATURED_SHARE ||
      HAS_VALID_REVIEW_TOKEN ||
      VIEWER_OWN_TIER === 'pro' ||
      VIEWER_OWN_TIER === 'vip' ||
      VIEWER_OWN_TIER === 'comp'
    );
    let customWatchAnnotations = ${safeJsonForScript(Array.isArray(shareInfo.customAnnotations) ? shareInfo.customAnnotations : [])};
    const IS_REPLAY_OWNER = ${safeJsonForScript(Boolean(shareInfo.isReplayOwner))};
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
    const WATCH_THEME_PRESETS = ${safeJsonForScript(WORKER_THEME_PRESETS)};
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
        '🚩 Flag / Update Issue Report for this Battle:\\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):',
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
        .replace(/^Shadow\\s+/i, '')
        .replace(/^Mega\\s+/i, '')
        .replace(/^(Kanto|Alolan|Galarian|Hisuian|Paldean)\\s+/i, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .trim()
        .substring(0, 3)
        .toUpperCase() || 'POK';
      const pref = (isShadow || /^Shadow\\s+/i.test(name)) ? 'S' : '';
      return (pref + clean).substring(0, 4);
    }

    function abbrMove5(move) {
      if (!move || move === '—') return '—';
      const s = String(move).replace(/\\*/g, '').trim();
      const words = s.split(/[\\s-]+/).filter(Boolean);
      if (words.length >= 2 && s.length > 5) {
        return words.map(w => w[0].toUpperCase()).join('').substring(0, 4);
      }
      return s.substring(0, 5);
    }

    function lookupSpeciesMeta(rawName, leagueStr, isBestBuddy = false) {
      const s = String(rawName || '').trim();
      const isShad = /^Shadow\\s+/i.test(s) || /\\(Shadow\\)/i.test(s);
      const clean = s.replace(/^Shadow\\s+/i, '').replace(/\\s*\\(Shadow\\)/i, '').trim();
      const lower = clean.toLowerCase();
      const base = lower.replace(/\\s*\\([^)]*\\)/g, '').trim().replace(/\\s+/g, '_');
      const shadSet = new Set(Array.isArray(PVP_DB.shadowEligibleKeys) ? PVP_DB.shadowEligibleKeys : []);
      const fallbackShadElig = shadSet.size > 0
        ? (shadSet.has(lower) || shadSet.has(base) || shadSet.has(base.replace(/-/g, '_')))
        : true;
      const dbEntry =
        PVP_DB.species[lower] ||
        PVP_DB.species[lower.replace(/\\s+/g, '_')] ||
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
      const k = String(moveName || '').replace(/\\*/g, '').trim().toLowerCase();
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
      const k = String(moveName || '').replace(/\\*/g, '').trim().toLowerCase();
      const spaceK = k.replace(/-/g, ' ');
      const found = PVP_DB.chargedMoves[k] || PVP_DB.chargedMoves[spaceK];
      return {
        name: String(moveName || 'Charged').replace(/\\*/g, '').trim(),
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

    function calcChargedDmgPct(atkMeta, defMeta, moveName, isAtkShadow, isDefShadow, atkStg, defStg, plusMoveLevel = 4) {
      const mStats = lookupChargedStats(moveName, atkMeta.types[0]);
      const cleanMv = String(moveName || '').trim();
      const isPlus = cleanMv.endsWith('+') || cleanMv.toUpperCase().endsWith('_PLUS');
      const pLvl = Number.isFinite(Number(plusMoveLevel)) ? Number(plusMoveLevel) : 4;
      const pMult = pLvl <= 0 ? 0 : pLvl === 1 ? 1.0 : pLvl === 2 ? 1.1 : pLvl === 3 ? 1.2 : 1.3;
      if (isPlus && pMult <= 0) return { pct: 0, eff: 1.0, mStats };
      const effPwr = isPlus && Math.abs(pMult - 1.3) > 1e-6 ? Math.round((mStats.power / 1.3) * pMult) : mStats.power;
      const stab = atkMeta.types.includes(mStats.type) ? 1.2 : 1.0;
      const eff = getTypeEff(mStats.type, defMeta.types);
      const eAtk = atkMeta.effAtk * (isAtkShadow ? 1.2 : 1.0) * stageMult(atkStg || 0);
      const eDef = defMeta.effDef * (isDefShadow ? 0.8333333 : 1.0) * stageMult(defStg || 0);
      const raw = Math.floor(0.5 * effPwr * (eAtk / Math.max(10, eDef)) * stab * eff * 1.3) + 1;
      const pct = Math.round((raw / Math.max(20, defMeta.effHp)) * 100);
      return { pct: Math.max(5, Math.min(100, pct)), eff, mStats };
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
        .replace(/^Shadow\\s+/i, '')
        .replace(/\\s*\\(Shadow\\)/i, '')
        .split('(')[0]
        .trim()
        .toLowerCase();
    }

    function buildSingleOppSpec(s, slotIdx, lg) {
      const spName = String(s.species || 'Opponent')
        .replace(/^Shadow\\s+/i, '')
        .replace(/\\s*\\(Shadow\\)/i, '')
        .trim() || 'Opponent';
      const meta = lookupSpeciesMeta(spName, lg);
      const isShad = manualOppShadowOverride !== null && slotIdx === 0
        ? manualOppShadowOverride
        : (s.isShadow !== undefined ? Boolean(s.isShadow) : (Boolean(s.rawNameHasShadow) || meta.isShadow));
      const fastMove = s.inferredFastMove || meta.fastMove;
      const fStats = lookupFastStats(fastMove, s.fastTurns || meta.fastTurns);
      const confirmed = Array.isArray(s.confirmedChargedMoves) ? s.confirmedChargedMoves.map(m => String(m).replace(/\\*/g, '').trim()).filter(Boolean) : [];
      const candidatePoolFromSummary = Array.isArray(s.candidateChargedMoves)
        ? s.candidateChargedMoves.map(m => String(m).replace(/\\*/g, '').trim()).filter(Boolean)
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
        fastStatus: s.fastMoveStatus || (s.fastMoveConfirmed ? 'confirmed' : 'default'),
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
      const oFainted = oSlotHp.map((hp, i) => hp <= 0 && i !== oIdx);
      const uShields = manualUserShieldsOverride !== null ? manualUserShieldsOverride : (f.userShields ?? 2);
      const oShields = manualOppShieldsOverride !== null ? manualOppShieldsOverride : (f.oppShields ?? 2);
      const pAtkStg = f.userSlotAtkStage || [0, 0, 0];
      const pDefStg = f.userSlotDefStage || [0, 0, 0];
      const oAtkStg = f.oppSlotAtkStage || [0, 0, 0];
      const oDefStg = f.oppSlotDefStage || [0, 0, 0];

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
              bankedEnergyLabel: eLbl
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
          return Array.isArray(arr) ? arr.map(m => String(m).replace(/\\*/g, '').trim()).filter(Boolean) : [];
        }
        // Fallback for pre-v6.50 traces: scan frames[0..frameArrayIdx] for used-move announcements by this opponent species
        const summaryConfirmed = Array.isArray(slotSpec.confirmedMoves) ? slotSpec.confirmedMoves : [];
        if (summaryConfirmed.length === 0) return [];
        const baseSp = String(slotSpec.meta.baseSpecies || slotSpec.name || '').replace(/^Shadow\\s+/i, '').split('(')[0].trim().toLowerCase();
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
          const trimmed = String(rawM || '').replace(/\\*/g, '').trim();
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
              slotSpec.meta, actUser.meta, candMove, slotSpec.isShadow, actUser.isShadow, oAtkStg[sIdx] || 0, pDefStg[uIdx] || 0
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
          if (/\\bused\\b/i.test(bTxt)) {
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
      const promotedByHpReplay = isOppChargeWin && hpOppConfAtStart >= 55 && hpOppEAtStart > rawPreThrowOppE;
      const reconstructedPreThrowOppE = promotedByHpReplay ? Math.min(100, hpOppEAtStart) : rawPreThrowOppE;
      const oppHpPromoTagReplay = String(f.oppHpPromoTag || startOppF.oppHpPromoTag || (promotedByHpReplay ? '[+1F HP]' : '')).trim();

      if (isOppChargeWin) {
        if (usedBannerTxtInCharge) {
          // Validated by "<Opponent> used <Move>!" OCR: Deduct exact move cost immediately!
          const mMatch = usedBannerTxtInCharge.match(/\\bused\\s+([^!.]+)/i);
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
          if (/\\bused\\b/i.test(bTxt)) {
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
          const mMatch = userUsedBannerTxtInCharge.match(/\\bused\\s+([^!.]+)/i);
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
        const d1 = m1Name ? calcChargedDmgPct(o.meta, actUser.meta, m1Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0).pct : 0;
        const d2 = m2Name ? calcChargedDmgPct(o.meta, actUser.meta, m2Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0).pct : 0;
        const d3 = m3Name ? calcChargedDmgPct(o.meta, actUser.meta, m3Name, o.isShadow, actUser.isShadow, oAtkStg[idx] || 0, pDefStg[uIdx] || 0).pct : 0;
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
          matrix: {
            p1: calc3DotMatrixString(uSpecs[0], o).str,
            p2: calc3DotMatrixString(uSpecs[1], o).str,
            p3: calc3DotMatrixString(uSpecs[2], o).str
          }
        };
      });

      // Compute shared horizon turns
      const oppMoveNames = activeOppSelection.displayedMoves;
      const myMoveNames = [actUser.c1, actUser.c2].filter((v, i, a) => v && a.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);

      let maxHorizonTurns = 12;
      const oppReadyTurnsSet = new Set();
      for (const mName of oppMoveNames) {
        const mStats = lookupChargedStats(mName, actOpp.meta.types[0]);
        const t1 = Math.max(1, Math.ceil(mStats.energy / actOpp.fastEnergy)) * actOpp.fastTurns;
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
        const t1 = Math.max(1, Math.ceil(mStats.energy / actUser.fastEnergy)) * actUser.fastTurns;
        if (t1 > maxHorizonTurns) maxHorizonTurns = t1;
      }

      // Build oppMoveTimingRows
      const oppMoveTimingRows = oppMoveNames.map(mName => {
        const { pct: activeDmgPct, eff: activeEff, mStats } = calcChargedDmgPct(
          actOpp.meta, actUser.meta, mName, actOpp.isShadow, actUser.isShadow, oAtkStg[oIdx] || 0, pDefStg[uIdx] || 0
        );
        const mEnergy = mStats.energy;
        const oppFasts = Math.max(1, Math.ceil(mEnergy / actOpp.fastEnergy));
        const oppReadyTurn = oppFasts * actOpp.fastTurns;
        const myTapAtReady = Math.max(1, Math.ceil(oppReadyTurn / actUser.fastTurns));
        const displayReadyCount = myTapAtReady;

        const cycles = [];
        let leftE = 0, cumOppFasts = 0, prevTurn = 0, prevTap = 0;
        for (let cIdx = 1; cIdx <= 3; cIdx++) {
          const needE = Math.max(1, mEnergy - leftE);
          const fInCycle = Math.max(1, Math.ceil(needE / actOpp.fastEnergy));
          leftE = leftE + fInCycle * actOpp.fastEnergy - mEnergy;
          cumOppFasts += fInCycle;
          const rTurn = cumOppFasts * actOpp.fastTurns;
          if (cIdx > 1 && rTurn > maxHorizonTurns) break;
          const tSpan = Math.max(1, rTurn - prevTurn);
          const wPct = Math.max(8, Math.min(100, (tSpan / maxHorizonTurns) * 100));
          const rTap = Math.max(prevTap + 1, Math.ceil(rTurn / actUser.fastTurns));
          const sTap = prevTap + 1;
          const rEnd = rTap - 1;
          const rangeLabel = rTap <= sTap ? '' : (rEnd === sTap ? String(sTap) : (sTap + '–' + rEnd));
          cycles.push({
            cycleIndex: cIdx,
            startTurn: prevTurn,
            readyTurn: rTurn,
            turnSpan: tSpan,
            widthPct: wPct,
            startTap: sTap,
            readyTap: rTap,
            rangeLabel,
            readyLabel: '#' + rTap,
            hasZeroSneak: false,
            readyState: winsCmp ? 'cmp' : 'catch'
          });
          prevTurn = rTurn;
          prevTap = rTap;
        }

        const teamDamages = uSpecs.map((u, tIdx) => {
          const { pct: tDmg, eff: tEff } = calcChargedDmgPct(
            actOpp.meta, u.meta, mName, actOpp.isShadow, u.isShadow, oAtkStg[oIdx] || 0, pDefStg[tIdx] || 0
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
        return {
          name: mName,
          shortName: abbrMove5(mName),
          energy: mEnergy,
          oppFasts,
          oppReadyTurn,
          myTapAtReady,
          displayReadyCount,
          winsCmp,
          isConfirmedMove: isConfirmed,
          isHighRiskThirdMove: Boolean(isHighRiskThirdMove),
          activeName: actUser.name,
          activeDmgPct,
          activeEff,
          safeRangeLabel: displayReadyCount <= 1 ? '1' : ('1–' + (displayReadyCount - 1)),
          maxHorizonTurns,
          cycles,
          teamDamages
        };
      });

      const oppFirstReadyTaps = new Set(oppMoveTimingRows.map(r => r.myTapAtReady));

      // Build myMoveTimingRows
      const myMoveTimingRows = myMoveNames.map(mName => {
        const { pct: dmgPct, eff, mStats } = calcChargedDmgPct(
          actUser.meta, actOpp.meta, mName, actUser.isShadow, actOpp.isShadow, pAtkStg[uIdx] || 0, oDefStg[oIdx] || 0
        );
        const mEnergy = mStats.energy;
        const myTapsNeeded = Math.max(1, Math.ceil(mEnergy / actUser.fastEnergy));
        const myReadyTurn = myTapsNeeded * actUser.fastTurns;

        const cycles = [];
        let leftE = 0, cumMyFasts = 0, prevTurn = 0, prevTap = 0;
        for (let cIdx = 1; cIdx <= 3; cIdx++) {
          const needE = Math.max(1, mEnergy - leftE);
          const fInCycle = Math.max(1, Math.ceil(needE / actUser.fastEnergy));
          leftE = leftE + fInCycle * actUser.fastEnergy - mEnergy;
          cumMyFasts += fInCycle;
          const rTurn = cumMyFasts * actUser.fastTurns;
          if (cIdx > 1 && rTurn > maxHorizonTurns) break;
          const tSpan = Math.max(1, rTurn - prevTurn);
          const wPct = Math.max(8, Math.min(100, (tSpan / maxHorizonTurns) * 100));
          const rTap = cumMyFasts;
          const sTap = prevTap + 1;
          const rEnd = rTap - 1;
          const safeTaps = [];
          for (let k = sTap; k <= rEnd; k++) {
            if ((k * actUser.fastTurns) % actOpp.fastTurns !== 0) safeTaps.push(k);
          }
          const hasZeroSneak = safeTaps.length > 0;
          const rangeLabel = rTap <= sTap ? '' : (hasZeroSneak ? ('Safe ' + safeTaps.slice(0, 3).join(',')) : (rEnd === sTap ? String(sTap) : (sTap + '–' + rEnd)));
          const isCmp = oppReadyTurnsSet.has(rTurn) || oppFirstReadyTaps.has(rTap);
          const readyState = isCmp ? (winsCmp ? 'cmp' : 'cmp-loss') : 'safe';
          cycles.push({
            cycleIndex: cIdx,
            startTurn: prevTurn,
            readyTurn: rTurn,
            turnSpan: tSpan,
            widthPct: wPct,
            startTap: sTap,
            readyTap: rTap,
            rangeLabel,
            readyLabel: '#' + rTap,
            hasZeroSneak,
            readyState
          });
          prevTurn = rTurn;
          prevTap = rTap;
        }

        const oppDamages = [0, 1, 2].map(sIdx => {
          const o = oSpecs[sIdx];
          if (!o) return { name: '—', code: '—', dmgPct: null, eff: 1.0, tier: 'empty', isActive: false };
          const { pct: oDmg, eff: oEff } = calcChargedDmgPct(
            actUser.meta, o.meta, mName, actUser.isShadow, o.isShadow, pAtkStg[uIdx] || 0, oDefStg[sIdx] || 0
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
          energy: mEnergy,
          myTapsNeeded,
          myReadyTurn,
          dmgPct,
          eff,
          state: firstCycle.readyState || 'safe',
          safeThrowLabel: firstCycle.rangeLabel || (myTapsNeeded <= 1 ? '1' : ('1–' + (myTapsNeeded - 1))),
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
        const res = calcChargedDmgPct(actOpp.meta, actUser.meta, mName, actOpp.isShadow, actUser.isShadow, oAtkStg[oIdx] || 0, pDefStg[uIdx] || 0);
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
      let sdVerdict = myFastsNeededForNext === 0
        ? ('🛡️ TANK (0S): ' + myTargetMoveShort + ' READY!')
        : ('🛡️ TANK (0S) -> REACH ' + myTargetMoveShort + ' IN ' + myFastsNeededForNext + 'F!');
      if (allFundedKo) {
        sdBgHex = 'rgba(127, 29, 29, 0.95)';
        sdStrokeHex = '#EF4444';
        sdVerdict = '🛡️ SHIELD (1S): ALL FUNDED KO!';
      } else if (someFundedKo) {
        sdBgHex = 'rgba(124, 45, 18, 0.95)';
        sdStrokeHex = '#F97316';
        sdVerdict = '🛡️ SHIELD / BAIT MIX: NUKE KOs!';
      } else if (anyFundedFarmed) {
        sdBgHex = 'rgba(124, 45, 18, 0.95)';
        sdStrokeHex = '#FB923C';
        sdVerdict = '🛡️ SHIELD (1S): TANK DIES ' + (worstFarmed ? worstFarmed.fastsShortIfTanked : 1) + 'F SHORT OF ' + myTargetMoveShort + '!';
      } else if (unfundedKo) {
        sdBgHex = 'rgba(113, 63, 18, 0.95)';
        sdStrokeHex = '#EAB308';
        sdVerdict = '🛡️ TANK (0S) -> ' + myTargetMoveShort + ' IN ' + myFastsNeededForNext + 'F (Unfunded KO)';
      }
      const lockedTag = twoMovesLocked ? ' • 2M' : '';
      const promoBadgeReplay = oppHpPromoTagReplay && oppHpPromoTagReplay.startsWith('[+') ? (' ' + oppHpPromoTagReplay) : '';
      const sdHeaderLine = sdVerdict + '  •  ' + actOpp.code + '(' + effectiveBankedE + 'e' + promoBadgeReplay + ') vs ' + actUser.code + '(' + uHpNow + '%)' + lockedTag;

      return {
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
        oppCountMode: 'my_fasts',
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
        throwAlignmentText: '1st, 3rd, 5th',
        throwHorizonText: '1st, 3rd, 5th',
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
            bankedEnergyLabel: eLbl
          };
        }),
        scannedOpponents,
        oppMoveTimingRows,
        myMoveTimingRows
      };
    }

    ${CLIENT_WINPROB_HELPERS_JS}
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
            'F#' + String(f.frameIdx || 0).padStart(4, '0') + ' (' + ((f.relTimeMs || 0) / 1000).toFixed(2) + 's) | Cutscene=' + Boolean(f.isCutsceneActive) + (f.pendingChargeActor ? ('(' + f.pendingChargeActor + ')') : '') + ' | U_T=' + (f.phasePlayerTurns ?? 0) + ' O_T=' + (f.phaseOppTurns ?? 0) + '\\n' +
            'DUAL E: U=' + uEff + 'E [M:' + uM + 'E ' + uCm + '% | H:' + uH + 'E ' + uCh + '%] • O=' + oEff + 'E [M:' + oM + 'E ' + oCm + '% | H:' + oH + 'E ' + oCh + '% ' + (f.oppHpPromoTag || '') + ']\\n' +
            'RAW HP: U=' + (f.rawUserHpPct ?? -1) + '% (commit ' + (f.userHpPct ?? -1) + '%) | O=' + (f.rawOppHpPct ?? -1) + '% (commit ' + (f.oppHpPct ?? -1) + '%)\\n' +
            'CIRCLE: L=' + (f.leftCircleFillPct ?? -1) + '% R=' + (f.rightCircleFillPct ?? -1) + '% | SRC=' + (f.energySource || 'FAST_CADENCE') + '\\n' +
            'OCR: ' + JSON.stringify((f.ocrTopRightText || '').replace(/\\n/g, ' ')) + ' | Banner: ' + JSON.stringify((f.ocrMidBannerText || '').replace(/\\n/g, ' '));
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
        if (/\\b(you win|good effort)\\b/i.test(bTxt)) {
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
        const lines = text.split(/\\r?\\n/).map(l => l.trim()).filter(Boolean);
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
          if (f.relTimeMs > 5000 && /\\b(you win|good effort)\\b/i.test(bTxt)) {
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
      const k = String(mvName || '').replace(/\\*/g, '').trim().toLowerCase();
      const row = PVP_DB && PVP_DB.moveBuffs ? (PVP_DB.moveBuffs[k] || PVP_DB.moveBuffs[k.replace(/-/g, ' ')]) : null;
      if (!Array.isArray(row) || Number(row[0] || 0) < 0.99) return;
      const sa = Number(row[1] || 0), sd = Number(row[2] || 0), oa = Number(row[3] || 0), od = Number(row[4] || 0);
      if (sa) selfAtk[selfIdx] = Math.max(-4, Math.min(4, (selfAtk[selfIdx] || 0) + sa));
      if (sd) selfDef[selfIdx] = Math.max(-4, Math.min(4, (selfDef[selfIdx] || 0) + sd));
      if (!shielded) {
        if (oa) oppAtk[oppIdx] = Math.max(-4, Math.min(4, (oppAtk[oppIdx] || 0) + oa));
        if (od) oppDef[oppIdx] = Math.max(-4, Math.min(4, (oppDef[oppIdx] || 0) + od));
      }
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
              extraPool.push({ name: e.sp, isShadow: /^Shadow\\s+/i.test(e.sp), fastMove: mMeta.fastMove, fastTurns: mMeta.fastTurns, fastEnergy: lookupFastStats(mMeta.fastMove, mMeta.fastTurns).energy, c1: mMeta.c1, c2: mMeta.c2, c3: mMeta.c3, meta: mMeta });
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
                extraPool.push({ name: e.sp, isShadow: /^Shadow\\s+/i.test(e.sp), fastMove: mMeta.fastMove, fastTurns: mMeta.fastTurns, fastEnergy: lookupFastStats(mMeta.fastMove, mMeta.fastTurns).energy, c1: mMeta.c1, c2: mMeta.c2, c3: mMeta.c3, meta: mMeta });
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
      const cmpB = (!isBlind && uEAct >= uCheapE && oEAct >= oCheapE) ? (((uSp.meta.effAtk * stageMult(uAtkStg)) >= (oSp.meta.effAtk * stageMult(oAtkStg))) ? 0.25 : -0.25) : 0;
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
        const uBest = Math.max(40, calcChargedDmgPct(uSp.meta, oSp.meta, uSp.c1, uSp.isShadow, oSp.isShadow, uAtkStg, oDefStg).pct, uSp.c2 ? calcChargedDmgPct(uSp.meta, oSp.meta, uSp.c2, uSp.isShadow, oSp.isShadow, uAtkStg, oDefStg).pct : 0);
        const oBest = Math.max(40, calcChargedDmgPct(oSp.meta, uSp.meta, oSp.c1, oSp.isShadow, uSp.isShadow, oAtkStg, uDefStg).pct, oSp.c2 ? calcChargedDmgPct(oSp.meta, uSp.meta, oSp.c2, oSp.isShadow, uSp.isShadow, oAtkStg, uDefStg).pct : 0);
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
      let uSh = Math.max(0, Math.min(2, Number(startSt.uSh ?? 2)));
      let oSh = Math.max(0, Math.min(2, Number(startSt.oSh ?? 2)));
      let uSwT = Math.round((Number(startSt.uSwSec) || 0) * 2);
      let oSwT = Math.round((Number(startSt.oSwSec) || 0) * 2);
      let uCd = Number(startSt.uCd) || 0, oCd = Number(startSt.oCd) || 0;
      const cntA = (arr, ln) => { let c = 0; for (let i = 0; i < ln; i++) if (arr[i] > 0) c++; return c; };
      const pickReplU = (exc) => { const al = [0, 1, 2].filter(i => i !== exc && i < uSpecs.length && uHpF[i] > 0); if (!al.length) return exc; let b = al[0], br = -1; for (const i of al) { const r = calcWatchMatchupBr(uSpecs[i], oppPool[oIdx], uSh, oSh); if (r > br) { br = r; b = i; } } return b; };
      const pickReplO = (exc) => { const al = [0, 1, 2].filter(i => i !== exc && i < oppPool.length && oHpF[i] > 0); if (!al.length) return exc; let b = al[0], lr = 9999; for (const i of al) { const r = calcWatchMatchupBr(uSpecs[uIdx], oppPool[i], uSh, oSh); if (r < lr) { lr = r; b = i; } } return b; };
      const snap = () => ({ uIdx, oIdx, uHp: uHpF.map(x => Math.round(x)), oHp: oHpF.map(x => Math.round(x)), uE: uEF.map(x => Math.round(x)), oE: oEF.map(x => Math.round(x)), uSh, oSh, uSwSec: Math.max(0, Math.round(uSwT / 2)), oSwSec: Math.max(0, Math.round(oSwT / 2)), uAtkStg: [...uAtkStg], uDefStg: [...uDefStg], oAtkStg: [...oAtkStg], oDefStg: [...oDefStg], uCd, oCd });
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
        if (uHpF[uIdx] <= 0 && oHpF[oIdx] > 0) { uEF[uIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uCd = 0; uIdx = pickReplU(uIdx); evStep = true; }
        else if (oHpF[oIdx] <= 0 && uHpF[uIdx] > 0) { oEF[oIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oCd = 0; oIdx = pickReplO(oIdx); evStep = true; }
        else if (uHpF[uIdx] <= 0 && oHpF[oIdx] <= 0) { uEF[uIdx] = 0; oEF[oIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; uCd = 0; oCd = 0; uIdx = pickReplU(uIdx); oIdx = pickReplO(oIdx); evStep = true; }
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
            uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uIdx = bu; uSwT = 90; uCd = 0; evStep = true;
            pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SWAP_LOCK', actor: 'user', subject: uSpecs[uIdx].name, target: oppPool[oIdx].name, moveName: '', subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
          }
        } else if (oSwT <= 0 && curB > 615 && cntA(oHpF, oppPool.length) > 1 && oCd === 0) {
          const bo = pickReplO(oIdx);
          if (bo !== oIdx && calcWatchMatchupBr(uSpecs[uIdx], oppPool[bo], uSh, oSh) <= curB - (oppProf.counterSwapBrDropMedian || 96)) {
            oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oIdx = bo; oSwT = 90; oCd = 0; evStep = true;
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
          const defSh = isUsr ? oSh : uSh, defHp = isUsr ? oHpF[oIdx] : uHpF[uIdx];
          const aff = [aS.c1, aS.c2, aS.c3].filter(Boolean).map(mv => ({ mv, c: Math.max(35, Math.min(100, lookupChargedStats(mv, aS.meta.types[0]).energy || 45)), d: calcChargedDmgPct(aS.meta, dS.meta, mv, aS.isShadow, dS.isShadow, aAtk, dDef).pct })).filter(x => x.c <= aE + 0.01).sort((a, b) => b.d - a.d);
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
            if (didSh) {
              oSh = Math.max(0, oSh - 1); oHpF[oIdx] = Math.max(1, oHpF[oIdx] - 1);
              pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_USE', actor: 'opp', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: Math.round(uHpF[uIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
            } else {
              const hadSh = oSh > 0;
              oHpF[oIdx] = Math.max(0, oHpF[oIdx] - picked.d);
              if (oHpF[oIdx] <= 0) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'user', subject: aS.name, target: dS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(uEF[uIdx]) });
                oEF[oIdx] = 0; oAtkStg[oIdx] = 0; oDefStg[oIdx] = 0; oCd = 0; oIdx = pickReplO(oIdx);
              } else if (hadSh && picked.d >= 25) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_SAVE', actor: 'opp', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: Math.round(uHpF[uIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
              }
            }
          } else {
            oEF[oIdx] = Math.max(0, oEF[oIdx] - picked.c);
            const didSh = uSh > 0 && (picked.d >= uHpF[uIdx] || picked.d >= 44 || estWatchOppShieldProb(picked.d, uHpF[uIdx], uSh, isBait, uEF[uIdx] >= uCh) >= shThresh);
            applyWatchMoveBuffStages(picked.mv, didSh, oAtkStg, oDefStg, oIdx, uAtkStg, uDefStg, uIdx);
            if (didSh) {
              uSh = Math.max(0, uSh - 1); uHpF[uIdx] = Math.max(1, uHpF[uIdx] - 1);
              pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_USE', actor: 'user', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
            } else {
              const hadSh = uSh > 0;
              uHpF[uIdx] = Math.max(0, uHpF[uIdx] - picked.d);
              if (uHpF[uIdx] <= 0) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'KO_EVENT', actor: 'opp', subject: aS.name, target: dS.name, moveName: picked.mv, subjectHpPct: Math.round(oHpF[oIdx]), targetHpPct: 0, uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: Math.round(oEF[oIdx]) });
                uEF[uIdx] = 0; uAtkStg[uIdx] = 0; uDefStg[uIdx] = 0; uCd = 0; uIdx = pickReplU(uIdx);
              } else if (hadSh && picked.d >= 25) {
                pushMs({ turnOffset: turn, estSec: estSecAt(turn), kind: 'SHIELD_SAVE', actor: 'user', subject: dS.name, target: aS.name, moveName: picked.mv, subjectHpPct: Math.round(uHpF[uIdx]), targetHpPct: Math.round(oHpF[oIdx]), uShieldsLeft: uSh, oShieldsLeft: oSh, energyStat: picked.c });
              }
            }
          }
          evStep = true;
        };
        if (uR && oR) {
          if (uAct.meta.effAtk * stageMult(uAtkStg[uIdx]) >= oAct.meta.effAtk * stageMult(oAtkStg[oIdx])) { fireChg(true); if (uHpF[uIdx] > 0 && oHpF[oIdx] > 0 && oEF[oIdx] >= oCh) fireChg(false); }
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
      const cloneSt = (s) => ({ ...s, uHp: [...s.uHp], oHp: [...s.oHp], uE: [...s.uE], oE: [...s.oE], uAtkStg: [...(s.uAtkStg || [0,0,0])], uDefStg: [...(s.uDefStg || [0,0,0])], oAtkStg: [...(s.oAtkStg || [0,0,0])], oDefStg: [...(s.oDefStg || [0,0,0])], uCd: s.uCd || 0, oCd: s.oCd || 0 });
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
            const d = calcChargedDmgPct(uSp.meta, oSp.meta, c1, uSp.isShadow, oSp.isShadow, tS.uAtkStg[ui], tS.oDefStg[oi]).pct;
            if (tS.oSh > 0 && d >= 38) { tS.oSh = Math.max(0, tS.oSh - 1); tS.oHp[oi] = Math.max(1, tS.oHp[oi] - 1); }
            else { tS.oHp[oi] = Math.max(0, tS.oHp[oi] - d); if (tS.oHp[oi] <= 0) { tS.oE[oi] = 0; const nx = oAl.find(x => x !== oi && tS.oHp[x] > 0); if (nx !== undefined) tS.oIdx = nx; } }
            cands.push({ st: tS, desc: 'Throw ' + c1 });
          }
        }
        if (stAfter.uSwSec <= 0 && uAl.length >= 2) {
          let bestB = ui, bestBr = -1;
          for (const bi of uAl) { if (bi === ui) continue; const br = calcWatchMatchupBr(uSpecs[bi], oppPool[oi], stAfter.uSh, stAfter.oSh); if (br > bestBr) { bestBr = br; bestB = bi; } }
          if (bestB !== ui) { const sw = cloneSt(stAfter); sw.uIdx = bestB; sw.uSwSec = 45; sw.uAtkStg[ui] = 0; sw.uDefStg[ui] = 0; cands.push({ st: sw, desc: 'Pivot -> ' + shortWorkerPoke(uSpecs[bestB].name) }); }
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
            const cSw = cloneSt(baseN); cSw.oAtkStg[cSw.oIdx] = 0; cSw.oDefStg[cSw.oIdx] = 0; cSw.oIdx = bOi; cSw.oSwSec = 45;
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
        const banner = String(f.moveBannerText || f.ocrMidBannerText || '').replace(/\\s+/g, ' ').trim();
        if (sec > 5 && /\\b(you win|good effort)\\b/i.test(banner)) break;
        const usedMatch = banner ? banner.match(/used\\s+([^!|]+)/i) : null;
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
      const st = { uIdx: 0, oIdx: 0, uHp: [100, 100, 100], oHp: [100, 100, 100], uE: [0, 0, 0], oE: [0, 0, 0], uSh: 2, oSh: 2, uSwSec: 0, oSwSec: 0, uAtkStg: [0, 0, 0], uDefStg: [0, 0, 0], oAtkStg: [0, 0, 0], oDefStg: [0, 0, 0], uCd: 0, oCd: 0 };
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

      const cloneWatchSt = (s, ro) => ({ uIdx: s.uIdx, oIdx: s.oIdx, uHp: [...s.uHp], oHp: [...s.oHp], uE: [...s.uE], oE: [...s.oE], uSh: s.uSh, oSh: s.oSh, uSwSec: s.uSwSec, oSwSec: s.oSwSec, uAtkStg: [...(s.uAtkStg || [0,0,0])], uDefStg: [...(s.uDefStg || [0,0,0])], oAtkStg: [...(s.oAtkStg || [0,0,0])], oDefStg: [...(s.oDefStg || [0,0,0])], uCd: s.uCd || 0, oCd: s.oCd || 0, revOpp: ro });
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
          if (it.aL === 'user') { const fi = findIdx(uSpecs, ev.pokemonFainted || ev.pokemonOut); const fSlot = fi >= 0 ? fi : st.uIdx; st.uHp[fSlot] = 0; st.uE[fSlot] = 0; st.uAtkStg[fSlot] = 0; st.uDefStg[fSlot] = 0; if (!isWatchSlotAliveAfter(i, fSlot, true)) faintedU[fSlot] = true; const ini = findIdx(uSpecs, ev.pokemonIn); st.uIdx = ini >= 0 ? ini : Math.max(0, st.uHp.findIndex(h => h > 0)); }
          else { const fi = findIdx(oSpecs, ev.pokemonFainted || ev.pokemonOut); const fSlot = fi >= 0 ? fi : st.oIdx; st.oHp[fSlot] = 0; st.oE[fSlot] = 0; st.oAtkStg[fSlot] = 0; st.oDefStg[fSlot] = 0; if (!isWatchSlotAliveAfter(i, fSlot, false)) faintedO[fSlot] = true; const ini = findIdx(oSpecs, ev.pokemonIn); if (ini >= 0) { st.oIdx = ini; markOppSeen(ev.pokemonIn); } else { const nx = st.oHp.findIndex(h => h > 0); if (nx >= 0) st.oIdx = nx; } revOpp = Math.max(1, Math.min(3, seenOppKeys.size)); st.revOpp = revOpp; }
        } else if (it.tU === 'SWAP') {
          const ini = findIdx(it.aL === 'user' ? uSpecs : oSpecs, ev.pokemonIn);
          if (it.aL === 'user') {
            st.uAtkStg[st.uIdx] = 0; st.uDefStg[st.uIdx] = 0;
            if (ini >= 0) st.uIdx = ini;
            if (typeof ev.playerSwapRemainingSec !== 'number' || ev.playerSwapRemainingSec <= 0) st.uSwSec = 45;
          } else {
            st.oAtkStg[st.oIdx] = 0; st.oDefStg[st.oIdx] = 0;
            if (ini >= 0) { st.oIdx = ini; markOppSeen(ev.pokemonIn); }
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
            const dPct = (typeof ev.expectedMoveDmgPct === 'number' && ev.expectedMoveDmgPct > 0) ? ev.expectedMoveDmgPct : calcChargedDmgPct(oSpecs[preSt.oIdx].meta, uSpecs[preSt.uIdx].meta, mvNm, oSpecs[preSt.oIdx].isShadow, uSpecs[preSt.uIdx].isShadow, (preSt.oAtkStg && preSt.oAtkStg[preSt.oIdx]) || 0, (preSt.uDefStg && preSt.uDefStg[preSt.uIdx]) || 0).pct;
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
              for (const cm of [oSpC.c1, oSpC.c2, oSpC.c3].filter(Boolean)) {
                const cSt = lookupChargedStats(cm, oSpC.meta.types[0]);
                const cCost = Math.max(35, Math.min(100, cSt.energy || 50));
                if (cCost <= oppFundedEW) {
                  const cd = calcChargedDmgPct(oSpC.meta, uSpC.meta, cm, oSpC.isShadow, uSpC.isShadow, (preSt.oAtkStg && preSt.oAtkStg[preSt.oIdx]) || 0, (preSt.uDefStg && preSt.uDefStg[preSt.uIdx]) || 0).pct;
                  if (cd > oBestDmg) { oBestDmg = cd; oBestMv = cm; oBestCost = cCost; }
                }
              }
              if (oBestMv && oBestDmg > 0) {
                const lSt = cloneWatchSt(preSt, revOpp);
                lSt.oE[preSt.oIdx] = Math.max(0, (lSt.oE[preSt.oIdx] || 0) - oBestCost);
                if (lSt.uSh > 0 && (oBestDmg >= (lSt.uHp[preSt.uIdx] || 100) || oBestDmg >= 42)) {
                  lSt.uSh = Math.max(0, lSt.uSh - 1);
                  lSt.uHp[preSt.uIdx] = Math.max(1, (lSt.uHp[preSt.uIdx] || 100) - 1);
                } else {
                  lSt.uHp[preSt.uIdx] = Math.max(0, (lSt.uHp[preSt.uIdx] || 100) - oBestDmg);
                }
                if ((lSt.uHp[preSt.uIdx] || 0) <= 0) {
                  lSt.uE[preSt.uIdx] = 0;
                  lSt.uAtkStg[preSt.uIdx] = 0; lSt.uDefStg[preSt.uIdx] = 0;
                  const nxU = [0, 1, 2].find(ui => ui !== preSt.uIdx && ui < uSpecs.length && (lSt.uHp[ui] || 0) > 0);
                  if (nxU !== undefined) lSt.uIdx = nxU;
                } else {
                  const uMc = Math.max(35, Math.min(100, lookupChargedStats(mvNmU, uSpC.meta.types[0]).energy || 45));
                  lSt.uE[preSt.uIdx] = Math.max(0, (lSt.uE[preSt.uIdx] || 0) - uMc);
                  const uTd = (typeof ev.expectedMoveDmgPct === 'number' && ev.expectedMoveDmgPct > 0) ? ev.expectedMoveDmgPct : calcChargedDmgPct(uSpC.meta, oSpC.meta, mvNmU, uSpC.isShadow, oSpC.isShadow, (preSt.uAtkStg && preSt.uAtkStg[preSt.uIdx]) || 0, (preSt.oDefStg && preSt.oDefStg[preSt.oIdx]) || 0).pct;
                  lSt.oHp[preSt.oIdx] = Math.max(0, (lSt.oHp[preSt.oIdx] || 100) - uTd);
                  if ((lSt.oHp[preSt.oIdx] || 0) <= 0) {
                    lSt.oE[preSt.oIdx] = 0;
                    lSt.oAtkStg[preSt.oIdx] = 0; lSt.oDefStg[preSt.oIdx] = 0;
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
      const isWinRes = String((summaryHeader && summaryHeader.result) || '${result}').toUpperCase().includes('WIN');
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
        const condenseW = (tx, lim) => { const s = String(tx || '').replace(/\\s+/g, ' ').trim(); return s.length <= lim ? s : (s.slice(0, lim - 1).trimEnd() + '…'); };
        const lgW = cleanWatchLg((summaryHeader && summaryHeader.league) || SHARE_LEAGUE);
        const metaPriorsW = getWatchLeagueMetaPriors(lgW);
        const topPriorOppW = (revAtTW < 3 && bestAltBrW.priorRiskSpecies)
          ? [oSpecs[0], (revAtTW >= 2 && oSpecs[1]) ? oSpecs[1] : buildWatchSpec(bestAltBrW.priorRiskSpecies, lgW), oSpecs[2] || buildWatchSpec(bestAltBrW.priorRiskSpecies, lgW)]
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
        const altCleanW = String(bestAltBrW.label || '').replace(/^[\\u{1F300}-\\u{1FAFF}\\s🔄🛡️⏭️🧲⚖️⚡⏱️]+/u, '').trim() || bestAltBrW.detail || 'Alt line';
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
        let oMv = (snap && snap.incomingOppMoveName) || '';
        if (!oMv) {
          const allOMvs = [oMon.c1, oMon.c2, oMon.c3].filter(Boolean);
          const maxAffE = Math.max(oCheap, st.oE[oIdx] || 0);
          const affOMvs = allOMvs.filter(cm => Math.max(35, Math.min(100, lookupChargedStats(cm, oMon.meta.types[0]).energy || 50)) <= maxAffE);
          const candPoolMvs = affOMvs.length ? affOMvs : allOMvs;
          let bOppD = -1;
          for (const cm of candPoolMvs) {
            const dm = calcChargedDmgPct(oMon.meta, uMon.meta, cm, oMon.isShadow, uMon.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[uIdx] || 0).pct;
            if (dm > bOppD) { bOppD = dm; oMv = cm; }
          }
          if (!oMv) oMv = oMon.c1 || 'Charged Attack';
        }
        const cSt = lookupChargedStats(oMv, oMon.meta.types[0]);
        const cCost = Math.max(35, Math.min(100, cSt.energy || 45));
        const dPct = calcChargedDmgPct(oMon.meta, uMon.meta, oMv, oMon.isShadow, uMon.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[uIdx] || 0).pct;
        let shieldWFogW = null;
        if (st.uSh > 0) {
          const sSt = cloneSt(st); sSt.uSh = Math.max(0, st.uSh - 1); sSt.uHp[uIdx] = Math.max(1, sSt.uHp[uIdx] - 1); sSt.oE[oIdx] = Math.max(0, sSt.oE[oIdx] - cCost);
          applyWatchMoveBuffStages(oMv, true, sSt.oAtkStg, sSt.oDefStg, oIdx, sSt.uAtkStg, sSt.uDefStg, uIdx);
          const p = evalDeep(sSt, false);
          shieldWFogW = p.wFog;
          out.push({ actionKind: 'SHIELD', isActual: ctxKind === 'SHIELD', label: '🛡️ Shield ' + oMv, detail: shortWorkerPoke(uMon.name) + ' (' + sSt.uHp[uIdx] + '% HP, ' + sSt.uSh + 'S left)', pvSummary: p.pvSummary, priorRiskSpecies: p.priorRiskSpecies || null, priorRiskWeightPct: p.priorRiskWeightPct || null, wFog: p.wFog, wFogLow: p.wFogLow, wFogHigh: p.wFogHigh, wHind: p.wHind, searchDepth: p.searchDepth, st: sSt });
        }
        const nSt = cloneSt(st); nSt.oE[oIdx] = Math.max(0, nSt.oE[oIdx] - cCost); nSt.uHp[uIdx] = Math.max(0, nSt.uHp[uIdx] - dPct);
        applyWatchMoveBuffStages(oMv, false, nSt.oAtkStg, nSt.oDefStg, oIdx, nSt.uAtkStg, nSt.uDefStg, uIdx);
        if (nSt.uHp[uIdx] <= 0) { nSt.uE[uIdx] = 0; nSt.uAtkStg[uIdx] = 0; nSt.uDefStg[uIdx] = 0; nSt.uIdx = pickAlive(nSt.uHp, uIdx); }
        const np = evalDeep(nSt, false);
        out.push({ actionKind: 'NO_SHIELD', isActual: ctxKind === 'NO_SHIELD', label: '💥 Tank ' + oMv + ' (' + st.uSh + 'S saved)', detail: nSt.uHp[uIdx] <= 0 ? (shortWorkerPoke(uMon.name) + ' faints') : (shortWorkerPoke(uMon.name) + ' drops to ' + nSt.uHp[uIdx] + '% HP'), pvSummary: np.pvSummary, priorRiskSpecies: np.priorRiskSpecies || null, priorRiskWeightPct: np.priorRiskWeightPct || null, wFog: np.wFog, wFogLow: np.wFogLow, wFogHigh: np.wFogHigh, wHind: np.wHind, searchDepth: np.searchDepth, st: nSt });
        const bestNonCatchWFogW = Math.max(shieldWFogW !== null ? shieldWFogW : 0, np.wFog);
        if (st.uSwSec <= 0 && uSpecs.length >= 2 && bestNonCatchWFogW < 0.88) {
          for (let ci = 0; ci < Math.min(3, uSpecs.length); ci++) {
            if (ci === uIdx || (st.uHp[ci] || 0) <= 0 || cleanBaseSpeciesKey(uSpecs[ci].name) === cleanBaseSpeciesKey(uMon.name)) continue;
            const cSpec = uSpecs[ci];
            const cDmg = calcChargedDmgPct(oMon.meta, cSpec.meta, oMv, oMon.isShadow, cSpec.isShadow, st.oAtkStg[oIdx] || 0, st.uDefStg[ci] || 0).pct;
            const caSt = cloneSt(st); caSt.oE[oIdx] = Math.max(0, (caSt.oE[oIdx] || 0) - cCost);
            caSt.uAtkStg[uIdx] = 0; caSt.uDefStg[uIdx] = 0;
            caSt.uHp[ci] = Math.max(0, (caSt.uHp[ci] || 100) - cDmg);
            caSt.uSwSec = 45;
            applyWatchMoveBuffStages(oMv, false, caSt.oAtkStg, caSt.oDefStg, oIdx, caSt.uAtkStg, caSt.uDefStg, ci);
            if (caSt.uHp[ci] > 0) caSt.uIdx = ci; else { caSt.uE[ci] = 0; caSt.uAtkStg[ci] = 0; caSt.uDefStg[ci] = 0; caSt.uIdx = pickAlive(caSt.uHp, ci); }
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
        for (const mv of uMvList) {
          const ms = lookupChargedStats(mv, uMon.meta.types[0]);
          const mc = Math.max(35, Math.min(100, ms.energy || 45));
          const d = calcChargedDmgPct(uMon.meta, oMon.meta, mv, uMon.isShadow, oMon.isShadow, st.uAtkStg[uIdx] || 0, st.oDefStg[oIdx] || 0, uMon.plusMoveLevel).pct;
          const baseT = cloneSt(st); baseT.uE[uIdx] = Math.max(0, baseT.uE[uIdx] - mc);
          let chSt = baseT, chP, desc;
          if (baseT.oSh <= 0) {
            baseT.oHp[oIdx] = Math.max(0, baseT.oHp[oIdx] - d);
            applyWatchMoveBuffStages(mv, false, baseT.uAtkStg, baseT.uDefStg, uIdx, baseT.oAtkStg, baseT.oDefStg, oIdx);
            if (baseT.oHp[oIdx] <= 0) {
              baseT.oE[oIdx] = 0; baseT.oAtkStg[oIdx] = 0; baseT.oDefStg[oIdx] = 0;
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
              tS.oE[oIdx] = 0; tS.oAtkStg[oIdx] = 0; tS.oDefStg[oIdx] = 0;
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
          fdSt.oAtkStg[oIdx] = 0; fdSt.oDefStg[oIdx] = 0;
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
            const optD = calcChargedDmgPct(uMon.meta, oMon.meta, optMv, uMon.isShadow, oMon.isShadow, optSt.uAtkStg[uIdx] || 0, optSt.oDefStg[oIdx] || 0, uMon.plusMoveLevel).pct;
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
          const oppSwAfter = b.pvSummary.split('Opp swaps -> ')[1].split(' -> ')[0].replace(/\\s*\\(\\d+%.*$/, '').trim();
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
        const priors = getWatchLeagueMetaPriors(lg).filter(nm => !oSpecs.slice(0, revOpp).some(o => cleanWatchKey(o.name) === cleanWatchKey(nm)));
        const p1 = buildWatchSpec(priors[0] || (oSpecs[1] && oSpecs[1].name) || oSpecs[0].name, lg);
        const p2 = buildWatchSpec(priors[1] || p1.name, lg);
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
        const banner = String(f.moveBannerText || '').replace(/\\s+/g, ' ').trim();
        if (sec > 5 && /\\b(you win|good effort)\\b/i.test(banner)) break;
        const usedMatch = banner ? banner.match(/used\\s+([^!|]+)/i) : null;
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
            .replace(/([A-Za-z0-9'.-]+(?:\\s+\\((?!Shadow\\))[^)]+\\))?)\\s*\\(\\s*Shadow\\s*\\)/gi, 'S_$1')
            .replace(/\\bShadow\\s+(?!(?:Ball|Claw|Sneak|Punch|Force|Bone)\\b)/gi, 'S_')
            .replace(/\\bS_S_/gi, 'S_');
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

    async function exportWithHud() {
      const btn = document.getElementById('btn-export');
      btn.textContent = '⏳ Recording Export...';
      btn.disabled = true;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 544;
        canvas.height = 1184;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(15);
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
        const chunks = [];
        recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'silphscope_replay_${shareId}.webm';
          a.click();
          btn.textContent = '💾 Export Video + HUD';
          btn.disabled = false;
        };
        video.currentTime = 0;
        await video.play();
        recorder.start();
        const drawTick = () => {
          if (video.paused || video.ended) {
            if (recorder.state === 'recording') recorder.stop();
            return;
          }
          ctx.drawImage(video, 0, 0, 544, 1184);
          if (hudMode !== 'off') {
            const effectiveSec = (video.currentTime || 0) * mp4TimeCompressionRatio;
            const f = findFrameAtSec(effectiveSec);
            if (f) {
              const payload = (typeof buildReplayOverlayPayload === 'function') ? buildReplayOverlayPayload(f) : null;
              const sd = payload && payload.shieldDecisionOverlay;
              const hasSd = Boolean(showShieldHud && sd && sd.visible);
              const y = hudTop ? 36 : (hasSd ? 950 : 1020);
              const expTheme = WATCH_THEME_PRESETS[activeWatchThemeId] || WATCH_THEME_PRESETS[DEFAULT_WATCH_THEME_ID];
              const expHudAccent = expTheme.isLight ? (expTheme.id === 'sylveon_pink' ? '#f472b6' : '#38bdf8') : expTheme.accent;
              const expHudAccent2 = expTheme.isLight ? (expTheme.id === 'sylveon_pink' ? '#38bdf8' : '#a78bfa') : expTheme.amber;
              ctx.fillStyle = expTheme.id === 'sylveon_pink' ? 'rgba(27, 11, 22, 0.92)' : (expTheme.id === 'mystic_light' ? 'rgba(8, 18, 38, 0.92)' : 'rgba(' + expTheme.cardRgb + ', 0.92)');
              ctx.fillRect(12, y, 520, 110);
              ctx.strokeStyle = expHudAccent;
              ctx.lineWidth = 2;
              ctx.strokeRect(12, y, 520, 110);
              ctx.fillStyle = '#f8fafc';
              ctx.font = 'bold 16px sans-serif';
              ctx.fillText((f.userActiveSpecies || 'User') + ' ' + (f.userHpPct ?? '--') + '% (' + (f.userEnergy ?? 0) + 'E)  vs  ' + (f.oppActiveSpecies || 'Opp') + ' ' + (f.oppHpPct ?? '--') + '% (' + (f.oppEnergy ?? 0) + 'E)', 24, y + 32);
              ctx.fillStyle = expHudAccent;
              ctx.font = 'bold 14px sans-serif';
              const expLine1 = (useLegacyCoachReplay && hasLegacyCoachTrace && f.recommendedAction)
                ? f.recommendedAction
                : ((payload && payload.tacticalRec && payload.tacticalRec.line1Text) || (f.moveBannerText ? ('⚡ ' + f.moveBannerText) : 'SilphScope PvP'));
              ctx.fillText(String(expLine1).slice(0, 62), 24, y + 66);
              ctx.fillStyle = expHudAccent2;
              ctx.font = '12px monospace';
              ctx.fillText('F#' + String(f.frameIdx || 0).padStart(4, '0') + ' ' + ((f.relTimeMs || 0) / 1000).toFixed(1) + 's • ✨ SilphScope Replay', 24, y + 94);
              if (hasSd) {
                const sdRows = Array.isArray(sd.fundedMoves) ? sd.fundedMoves.slice(0, 2) : [];
                const sdH = 38 + sdRows.length * 18;
                const sdY = y + 116;
                ctx.fillStyle = sd.bgColorHex || 'rgba(6, 78, 59, 0.95)';
                ctx.fillRect(12, sdY, 520, sdH);
                ctx.strokeStyle = sd.strokeColorHex || '#10B981';
                ctx.lineWidth = 2;
                ctx.strokeRect(12, sdY, 520, sdH);
                ctx.fillStyle = '#FEF08A';
                ctx.font = 'bold 12px sans-serif';
                ctx.fillText(String(sd.headerLineText || '🛡️ SHIELD DECISION').slice(0, 74), 22, sdY + 20);
                sdRows.forEach((mr, mrIdx) => {
                  ctx.fillStyle = mr.isKo ? '#FECDD3' : '#6EE7B7';
                  ctx.font = 'bold 11px sans-serif';
                  const rowTxt = '⚡ ' + (mr.shortName || mr.moveName || 'Move') + ' (' + mr.energyCost + 'e) → ' + (mr.isKo ? 'KO! (0%)' : (mr.remHpPct + '% HP left'));
                  ctx.fillText(rowTxt.slice(0, 72), 22, sdY + 40 + mrIdx * 18);
                });
              }
            }
          }
          requestAnimationFrame(drawTick);
        };
        drawTick();
      } catch (e) {
        alert('Export requires a desktop/modern browser supporting Canvas MediaRecorder: ' + e.message);
        btn.textContent = '💾 Export Video + HUD';
        btn.disabled = false;
      }
    }

    loadTrace();
    maybeUpgradeWatchSessionFromStorage();
  </script>
</body>
</html>`;
}

function renderVaultDashboardPage(origin, clientIngestKey) {
  const vaultWatermarkMap = buildWorkerWatermarkSvgMap();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SilphScope DVR • Cloud Replay Vault</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="SilphScope DVR" />
  <meta name="application-name" content="SilphScope DVR" />
  <link rel="apple-touch-icon" href="/pwa-icon-192.svg" />
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((r) => r.update().catch(() => {})).catch(() => {});
      });
    }
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --rose: #f43f5e;
      --text: #f8fafc;
      --muted: #94a3b8;
      --text-dim: #94a3b8;
      --cta-text: #050810;
      --cta2-text: #050810;
      --wm-opacity: 0.20;
    }
    * { box-sizing: border-box; }
    ::selection {
      background: rgba(var(--accent-rgb), 0.3);
      color: var(--text);
    }
    body {
      margin: 0;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 18% 12%, rgba(var(--accent-rgb), 0.11) 0%, transparent 42%),
        radial-gradient(circle at 82% 18%, rgba(var(--amber-rgb), 0.08) 0%, transparent 38%),
        linear-gradient(180deg, var(--bg) 0%, var(--bg-mid) 55%, var(--bg) 100%);
      background-attachment: fixed;
      color: var(--text);
      min-height: 100vh;
      position: relative;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      overflow: hidden;
      opacity: var(--wm-opacity);
      transition: opacity 0.25s ease;
    }
    .fixed-watermark-bg.hidden {
      display: none !important;
    }
    .theme-watermark-svg, .dialga-watermark-svg {
      width: 580px;
      height: 580px;
      max-width: 90vw;
      max-height: 90vh;
    }
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: var(--bg); }
    ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--accent); }
    header {
      padding: 12px 20px;
      background: rgba(var(--card-rgb), 0.9);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 50;
    }
    .header-inner {
      max-width: 1280px;
      margin: 0 auto;
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .dialga-crest-badge {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--card);
      border: 1.5px solid var(--accent);
      box-shadow: 0 0 18px rgba(var(--accent-rgb), 0.28);
      flex-shrink: 0;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    html.vault-light .replay-card,
    html.vault-light .stats-bar,
    html.vault-light .auth-panel,
    html.vault-light .top-controls {
      background: rgba(255, 255, 255, 0.94) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08) !important;
    }
    html.vault-light input,
    html.vault-light select,
    html.vault-light button {
      background: var(--card-alt);
      color: var(--text);
      border-color: var(--border);
    }
    html.vault-light .pill-win {
      background: rgba(var(--accent-rgb), 0.14);
      color: var(--accent);
      border-color: rgba(var(--accent-rgb), 0.45);
    }
    html.vault-light .pill-loss {
      background: #ffe4e6;
      color: #be123c;
      border-color: #fda4af;
    }
    html.vault-light .pill-star {
      background: rgba(var(--amber-rgb), 0.14);
      color: var(--amber);
      border-color: rgba(var(--amber-rgb), 0.45);
    }
    html.vault-light .btn-cta-download {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    button.primary, .btn-cta-download {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    html.vault-light .vault-btn-danger {
      background: #ffe4e6 !important;
      color: #be123c !important;
      border-color: #fda4af !important;
    }
    html.vault-light .vault-btn-flag {
      background: #fff1f2 !important;
      color: #be123c !important;
      border-color: #fda4af !important;
    }
    .dialga-crest-badge:hover {
      transform: scale(1.05);
      box-shadow: 0 0 24px rgba(45, 212, 191, 0.45);
    }
    .nav-pills-bar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--card-alt);
      font-size: 12px;
      font-weight: 800;
      flex-wrap: wrap;
    }
    .nav-pill {
      padding: 6px 12px;
      border-radius: 8px;
      color: rgba(153, 246, 228, 0.85);
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .nav-pill:hover {
      color: #fff;
      background: rgba(30, 41, 59, 0.6);
    }
    .nav-pill.active-pill {
      background: var(--accent);
      color: var(--cta-text);
      font-weight: 900;
    }
    .nav-pill-gold {
      color: var(--amber);
      border: 1px solid rgba(var(--amber-rgb), 0.3);
    }
    .nav-pill-gold:hover {
      background: rgba(var(--amber-rgb), 0.15);
      color: #fff;
    }
    .btn-cta {
      padding: 7px 14px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 800;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .active-dvr {
      background: rgba(14, 27, 46, 0.95);
      border: 1.5px solid var(--accent);
      color: var(--accent);
      box-shadow: 0 0 14px rgba(45, 212, 191, 0.25);
    }
    .btn-cta-download {
      background: var(--accent);
      color: var(--cta-text);
      border: 1.5px solid var(--accent);
      box-shadow: 0 0 16px rgba(45, 212, 191, 0.35);
      font-weight: 900;
    }
    .btn-cta-download:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      box-shadow: 0 0 20px rgba(45, 212, 191, 0.5);
    }
    .btn-cta-upgrade {
      background: rgba(var(--amber-rgb), 0.16);
      border: 1.5px solid var(--amber);
      color: var(--amber-hover);
      font-weight: 900;
    }
    .btn-cta-upgrade:hover {
      background: rgba(var(--amber-rgb), 0.26);
      color: #fff;
      box-shadow: 0 0 14px rgba(var(--amber-rgb), 0.3);
    }
    .container {
      max-width: 1280px;
      margin: 0 auto;
      padding: 24px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      position: relative;
      z-index: 1;
    }
    .login-card {
      background: rgba(14, 27, 46, 0.85);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    input, select {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      flex: 1;
      min-width: 180px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    input:focus, select:focus {
      border-color: var(--accent);
      outline: none;
      box-shadow: 0 0 0 2px rgba(45, 212, 191, 0.25);
    }
    button, .btn-link {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 12.5px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
    }
    button:hover, .btn-link:hover {
      background: #14253e;
      border-color: var(--accent);
      color: var(--accent-hover);
      box-shadow: 0 0 10px rgba(45, 212, 191, 0.2);
    }
    button.primary, .btn-link.primary {
      background: var(--accent);
      color: var(--cta-text);
      border-color: var(--accent);
      font-weight: 800;
      box-shadow: 0 2px 10px rgba(45, 212, 191, 0.25);
    }
    button.primary:hover, .btn-link.primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      box-shadow: 0 0 16px rgba(45, 212, 191, 0.45);
      color: var(--cta-text);
    }
    button.tab-btn {
      background: var(--card-alt);
      color: var(--text-dim);
      border: 1px solid var(--border);
      padding: 8px 14px;
      font-size: 12px;
      border-radius: 8px;
    }
    button.tab-btn.active {
      background: rgba(45, 212, 191, 0.18);
      color: var(--accent);
      border-color: var(--accent);
      box-shadow: 0 0 10px rgba(45, 212, 191, 0.22);
    }
    .stats-bar {
      background: rgba(14, 27, 46, 0.9);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      font-size: 13px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 16px;
    }
    .replay-card {
      background: rgba(var(--card-rgb), 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
      transition: all 0.2s ease;
    }
    .replay-card:hover {
      border-color: var(--accent);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.55), 0 0 16px rgba(var(--accent-rgb), 0.2);
      transform: translateY(-2px);
    }
    .replay-card.pinned {
      border-color: rgba(var(--amber-rgb), 0.7);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.5), 0 0 18px rgba(var(--amber-rgb), 0.22);
    }
    .pill {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
    }
    .pill-win {
      background: rgba(var(--accent-rgb), 0.18);
      color: var(--accent);
      border: 1px solid rgba(var(--accent-rgb), 0.4);
    }
    .pill-loss {
      background: rgba(244, 63, 94, 0.18);
      color: #fda4af;
      border: 1px solid rgba(244, 63, 94, 0.4);
    }
    .pill-star {
      background: rgba(var(--amber-rgb), 0.16);
      color: var(--amber);
      border: 1px solid rgba(var(--amber-rgb), 0.45);
      box-shadow: 0 0 10px rgba(var(--amber-rgb), 0.2);
    }
  </style>
</head>
<body>
  <!-- Fixed Centered Transparent HUD Theme Watermark -->
  <div id="vault-watermark-bg" class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <header>
    <div class="header-inner">
      <div class="brand">
        <a href="https://silphscopepvp.com" style="display:inline-flex;align-items:center;gap:12px;text-decoration:none;color:inherit" title="SilphScopePvP.com">
          <div class="dialga-crest-badge">
            <img src="/favicon.svg" alt="SilphScope PvP" style="width:36px;height:36px;border-radius:10px;display:block" />
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-weight:900;letter-spacing:-0.4px;font-size:17px;color:var(--text)">SilphScope <span style="color:var(--accent)">DVR</span></span>
              <span style="font-size:10px;font-family:'JetBrains Mono',monospace;font-weight:800;text-transform:uppercase;color:var(--amber);border:1px solid rgba(var(--amber-rgb),0.45);background:rgba(var(--amber-rgb),0.12);padding:2px 8px;border-radius:999px">v7.30</span>
            </div>
            <p style="margin:2px 0 0;font-size:11px;color:var(--muted);font-weight:500">Cloud Replay Vault</p>
          </div>
        </a>
      </div>

      <!-- DVR Top Banner: Main Site, Companion, Download APK -->
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <a href="https://silphscopepvp.com/?view=home" class="btn-cta" style="background:var(--card-alt);border:1px solid var(--border);color:var(--text)">🏠 Main Site</a>
        <a href="https://silphscopepvp.com/?view=teams" class="btn-cta" style="background:var(--card-alt);border:1px solid var(--border);color:var(--amber)">⚔️ Companion</a>
        <a href="https://dl.silphscopepvp.com" class="btn-cta btn-cta-download">📱 Download APK</a>
      </div>
    </div>
  </header>

  <div class="container" style="padding:14px 20px;gap:12px">
    <!-- Top Bar: Public Trainer Lookup + Owner Login Toggle -->
    <div class="login-card" style="justify-content:space-between;padding:12px 16px;gap:10px">
      <div style="display:flex;gap:8px;flex:1;flex-wrap:wrap;align-items:center">
        <span style="font-size:13px;font-weight:800;color:var(--text)">👤 Trainer:</span>
        <input id="inp-user" type="text" placeholder="Enter Trainer ID (or Featured)" style="max-width:240px;padding:8px 12px;font-size:12px" onkeydown="if(event.key==='Enter')loadVault()" />
        <button class="primary" onclick="loadVault()" style="padding:8px 14px;font-size:12px">👁️ View</button>
        <button onclick="document.getElementById('inp-user').value='Featured';loadVault()" style="background:rgba(var(--amber-rgb),0.14);border-color:rgba(var(--amber-rgb),0.45);color:var(--amber);padding:8px 12px;font-size:12px">🌟 @Featured</button>
        <button onclick="copyVaultShareUrl()" title="Copy link to this trainer's DVR page" style="padding:8px 12px;font-size:12px">🔗 Share</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center" id="auth-header-controls">
        <button id="btn-toggle-login" onclick="toggleLoginPanel()" style="border-color:var(--accent);color:var(--accent)">🔐 Owner Login</button>
        <button id="btn-logout" onclick="logoutVault()" style="display:none;border-color:#f43f5e;color:#fb7185">🚪 Log Out</button>
      </div>
    </div>

    <!-- Collapsible Owner Login Card (2 Methods: Username/Token, Username/Password) -->
    <div class="login-card" id="owner-login-panel" style="display:none;flex-direction:column;align-items:stretch;gap:12px;border-color:var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn active" id="tab-token" onclick="setAuthTab('token')">🔑 Username + Token</button>
          <button class="tab-btn" id="tab-password" onclick="setAuthTab('password')">🔒 Username + Password</button>
        </div>
        <span style="font-size:11.5px;color:var(--muted)">Log in as the vault owner to view unstarred rolling battles, ⭐ Star/Pin battles, or change visibility.</span>
      </div>

      <!-- Tab 1: Username + Token / Unlock Key -->
      <div id="pane-token" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="inp-key" type="password" placeholder="Unlock Key / Token (SSPVP-PRO-XXXX-XXXX)" />
        <input id="inp-email" type="email" placeholder="Or Checkout Email" style="max-width:210px" />
        <button type="button" onclick="requestVaultClaimCode()" style="border-color:var(--accent);color:var(--accent)">📧 Send Code</button>
        <input id="inp-claim-code" type="text" inputmode="numeric" maxlength="6" placeholder="6-Digit Code" style="max-width:125px" />
        <button class="primary" onclick="loginWithToken()">🔓 Sign In with Token</button>
      </div>

      <!-- Tab 2: Username + Password -->
      <div id="pane-password" style="display:none;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="inp-password" type="password" placeholder="Vault Password for this Trainer ID" onkeydown="if(event.key==='Enter')loginWithPassword()" />
        <button class="primary" onclick="loginWithPassword()">🔓 Sign In with Password</button>
        <span style="font-size:11px;color:var(--text-dim);width:100%">Tip: First log in with your Unlock Key (or use the Android App Settings) to set your password.</span>
      </div>
    </div>

    <!-- Set / Change Password Modal Box (Owner Only) -->
    <div class="login-card" id="password-setup-box" style="display:none;border-color:var(--amber);background:var(--card);box-shadow:0 0 18px rgba(var(--amber-rgb),0.2)">
      <strong style="font-size:13px;color:var(--amber)">🔒 Set / Update Password for @<span id="pw-target-user"></span>:</strong>
      <input id="inp-new-password" type="password" placeholder="New Password (min 8 characters)" style="max-width:240px" />
      <button class="primary" onclick="saveNewPassword()">💾 Save Password</button>
      <button onclick="document.getElementById('password-setup-box').style.display='none'">Cancel</button>
    </div>

    <div class="stats-bar" id="stats-bar" style="display:none"></div>
    <div id="filter-bar" style="display:none;gap:8px;align-items:center;flex-wrap:wrap"></div>
    <div class="grid" id="replays-grid"></div>
  </div>

  <script>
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
      return esc(String(s == null ? '' : s).replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'"));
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
    const VAULT_THEME_PRESETS = ${safeJsonForScript(WORKER_THEME_PRESETS)};
    const VAULT_WATERMARK_SVGS = ${safeJsonForScript(vaultWatermarkMap)};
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
    const savedKey = '';
    const savedEmail = params.get('email') || localStorage.getItem('sspvp_vault_email') || '';
    let currentVaultData = null;
    let currentFilter = 'all'; // 'all' | 'starred'
    let cpTierFilter = 'ALL'; // 'ALL' | 'GREAT' | 'ULTRA' | 'MASTER'
    let cupFilter = 'ALL'; // 'ALL' | specific cup string
    function cleanLg(s) {
      const stripped = String(s || '').trim().replace(/\\s*\\((?:≤|<=)?\\s*(?:500|1500|2500|10000)(?:\\s*CP)?\\)\\s*$/i, '').trim();
      const u = stripped.toUpperCase();
      if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
      if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
      if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
      return stripped.replace(/\\bBattle\\s+Frontier\\b/gi, 'BF');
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
          '<button class="tab-btn ' + (currentFilter === 'all' ? 'active' : '') + '" onclick="setFilter(\\'all\\')">🎬 All Replays (' + allItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'starred' ? 'active' : '') + '" onclick="setFilter(\\'starred\\')">⭐ Starred (' + starredItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'public' ? 'active' : '') + '" onclick="setFilter(\\'public\\')">🌐 Public (' + publicItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'private' ? 'active' : '') + '" onclick="setFilter(\\'private\\')">🔒 Private (' + privateItems.length + ')</button>';
      } else if (vis === 'all' || vis === 'starred_and_public') {
        filterBar.style.display = 'flex';
        filterBar.innerHTML =
          '<button class="tab-btn ' + (currentFilter === 'all' ? 'active' : '') + '" onclick="setFilter(\\'all\\')">🎬 All Shared (' + allItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'starred' ? 'active' : '') + '" onclick="setFilter(\\'starred\\')">⭐ Starred (' + starredItems.length + ')</button>' +
          '<button class="tab-btn ' + (currentFilter === 'public' ? 'active' : '') + '" onclick="setFilter(\\'public\\')">🌐 Public (' + publicItems.length + ')</button>';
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
        const tierBtn = (k, lbl) => '<button class="tab-btn ' + (cpTierFilter === k ? 'active' : '') + '" onclick="setCpTierFilter(\\'' + k + '\\')">' + lbl + '</button>';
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
          ? '<button onclick="togglePin(\\'' + safeBattleIdJs + '\\', ' + (!item.isPinned) + ')" style="padding:7px 10px;font-size:12px;border-color:' + (item.isPinned ? 'var(--amber)' : 'var(--border)') + ';color:' + (item.isPinned ? 'var(--amber)' : 'var(--text)') + ';background:' + (item.isPinned ? 'rgba(var(--amber-rgb),0.18)' : 'var(--card-alt)') + ';box-shadow:' + (item.isPinned ? '0 0 10px rgba(var(--amber-rgb),0.2)' : 'none') + '" title="Starred replays are kept for 365 days">' + (item.isPinned ? '⭐ Starred' : '☆ Star') + '</button>'
          : '<button disabled style="padding:7px 10px;font-size:12px;opacity:0.85;cursor:default;border-color:' + (item.isPinned ? 'var(--amber)' : 'var(--border)') + ';color:' + (item.isPinned ? 'var(--amber)' : 'var(--text-dim)') + ';background:' + (item.isPinned ? 'rgba(var(--amber-rgb),0.18)' : 'var(--card-alt)') + '">' + (item.isPinned ? '⭐ Starred' : '☆ Star') + '</button>';
        const pubControl = isOwner
          ? '<button onclick="toggleVideoPublic(\\'' + safeBattleIdJs + '\\', ' + (!isPub) + ')" style="padding:7px 10px;font-size:12px;border-color:' + (isPub ? 'var(--accent)' : 'var(--border)') + ';color:' + (isPub ? 'var(--accent)' : 'var(--muted)') + ';background:' + (isPub ? 'rgba(var(--accent-rgb),0.14)' : 'var(--card-alt)') + '" title="' + (isOverriddenPublic ? 'Per-video setting is Private (currently overridden because Vault Visibility is set to All Videos Shared)' : 'Toggle whether this video is Public or Private (Default: Private)') + '">' + (isPub ? '🌐 Public' : (isOverriddenPublic ? '🔒 Private (All)' : '🔒 Private')) + '</button>'
          : '<button disabled style="padding:7px 10px;font-size:12px;opacity:0.85;cursor:default;border-color:' + (isPub || isOverriddenPublic ? 'var(--accent)' : 'var(--border)') + ';color:' + (isPub || isOverriddenPublic ? 'var(--accent)' : 'var(--text-dim)') + ';background:' + (isPub || isOverriddenPublic ? 'rgba(var(--accent-rgb),0.14)' : 'var(--card-alt)') + '">' + (isPub ? '🌐 Public' : (isOverriddenPublic ? '🌐 Shared (All)' : '🔒 Private')) + '</button>';
        const isAdminOwner = Boolean(isOwner && currentVaultData.isFounder);
        const featControl = isAdminOwner
          ? '<button onclick="promoteToFeatured(\\'' + safeShareIdJs + '\\')" style="padding:7px 10px;font-size:12px;border-color:' + (item.featuredShareId ? 'var(--amber)' : 'var(--accent)') + ';color:' + (item.featuredShareId ? 'var(--amber)' : 'var(--accent)') + ';background:' + (item.featuredShareId ? 'rgba(var(--amber-rgb),0.18)' : 'rgba(var(--accent-rgb),0.14)') + '" title="Clone this battle into persistent @Featured Official Showcase storage">' + (item.featuredShareId ? '🌟 Featured (' + esc(item.featuredShareId) + ')' : '🌟 Promote to Featured') + '</button>'
          : '';
        const isItemFlagged = Boolean(item.manuallyFlagged || item.userIssueNote);
        const safeIssueNoteJs = escJsArg(item.userIssueNote || '');
        const safeLeagueJs = escJsArg(cleanLg(item.league || 'GBL'));
        const safeMatchupJs = escJsArg(item.matchupSummary || '');
        const issueBannerHtml = isItemFlagged
          ? '<div style="background:rgba(var(--amber-rgb),0.14);border:1px solid rgba(var(--amber-rgb),0.45);border-radius:8px;padding:6px 9px;font-size:11.5px;color:var(--text);display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
              '<span>🚩 <strong>Reported Issue:</strong> ' + esc(item.userIssueNote || 'Flagged for diagnostic review') + '</span>' +
              '<button onclick="unflagVaultReplay(\\'' + safeBattleIdJs + '\\', \\'' + safeShareIdJs + '\\')" style="padding:3px 7px;font-size:11px;background:var(--card-alt);border-color:var(--border);color:var(--text)" title="Retract this issue report">↩️ Unflag</button>' +
            '</div>'
          : '';
        const flagControls =
          '<button class="' + (isItemFlagged ? '' : 'vault-btn-flag') + '" onclick="flagVaultReplay(\\'' + safeBattleIdJs + '\\', \\'' + safeShareIdJs + '\\', \\'' + safeIssueNoteJs + '\\', \\'' + safeLeagueJs + '\\', \\'' + safeMatchupJs + '\\')" style="padding:7px 10px;font-size:12px;' + (isItemFlagged ? 'border-color:var(--amber);color:var(--amber);background:rgba(var(--amber-rgb),0.14)' : 'border-color:#b91c1c;color:#fca5a5;background:rgba(185,28,28,0.16)') + '" title="Flag an issue on this replay or edit existing issue note">' + (isItemFlagged ? '🚩 Flagged ✓' : '🚩 Flag Issue') + '</button>' +
          (isItemFlagged
            ? '<button onclick="unflagVaultReplay(\\'' + safeBattleIdJs + '\\', \\'' + safeShareIdJs + '\\')" style="padding:7px 10px;font-size:12px;border-color:var(--border);color:var(--text);background:var(--card-alt)" title="Unflag and retract this issue report">↩️ Unflag Issue</button>'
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
            '<button class="primary" style="padding:7px 11px;font-size:12px;flex:1;justify-content:center" onclick="openFullScreenReplay(\\'' + safeShareIdJs + '\\', 0)">▶️ Watch + HUD</button>' +
            (highlightSecNum ? '<button style="background:rgba(var(--amber-rgb),0.16);border-color:var(--amber);color:var(--amber);padding:7px 10px;font-size:12px" onclick="openFullScreenReplay(\\'' + safeShareIdJs + '\\', ' + highlightSecNum + ')" title="Jump directly to the key highlight moment">⚡ Key Moment (' + highlightSecNum + 's)</button>' : '') +
            starControl +
            pubControl +
            featControl +
            '<button onclick="shareReplayLink(\\'' + safeShareUrlJs + '\\', \\'' + safeMatchupJs + '\\')" style="padding:7px 10px;font-size:12px;background:var(--card-alt);border-color:var(--accent);color:var(--accent)" title="Share or copy direct replay link">📤 Share</button>' +
            '<button onclick="copyLink(\\'' + safeShareUrlJs + '\\')" style="padding:7px 10px;font-size:12px;background:var(--card-alt);border-color:var(--border);color:var(--text)" title="Anyone with this direct link can watch this replay">📋 Copy Link</button>' +
            flagControls +
            (isOwner ? '<button class="vault-btn-danger" onclick="deleteVaultReplay(\\'' + safeBattleIdJs + '\\', \\'' + safeShareIdJs + '\\')" style="padding:7px 10px;font-size:12px;background:rgba(190,18,60,0.16);border-color:#f43f5e;color:#fda4af" title="Permanently delete this replay from your Cloud DVR Vault">🗑️ Delete</button>' : '') +
          '</div>' +
        '</div>';
      }).join('');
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
        alert('🌟 Cloned to @Featured Official Showcase!\\nURL: ' + data.shareUrl);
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
        '🚩 Flag / Update Issue Report for Battle ' + battleId + ':\\nDescribe what went wrong (e.g. HP jump, wrong move count, OCR misread):',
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

    function openFullScreenReplay(shareId, startSec) {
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
      iframe.src = '/watch/' + encodeURIComponent(shareId) + '?embed=1&theme=' + encodeURIComponent(activeVaultThemeId) + '&wm=' + (activeVaultWatermark ? '1' : '0') + (startSec > 0 ? '&t=' + Number(startSec) : '') + ecQ;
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

    if (params.get('auth') === 'github' || params.get('login') === 'github') {
      toggleLoginPanel();
      setAuthTab('github');
      startGitHubDeviceLogin();
    } else {
      resumePendingGhPoll();
    }
  </script>
</body>
</html>`;
}

async function computeHmacSha256Hex(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(secret || '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(String(payload || '')));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function renderDownloadLandingPage(origin, releaseInfo, apkDownloadUrl) {
  const ver = escapeHtml(releaseInfo.versionName || 'v9.60');
  const size = escapeHtml(releaseInfo.assetSizeMb || '');
  const directHref = escapeHtml(apkDownloadUrl || '?direct=1');
  const dlWatermarkMap = buildWorkerWatermarkSvgMap();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Download SilphScope PvP • Battle DVR, Auto-Logger &amp; Anti-Meta (${ver})</title>
  <meta name="description" content="Download SilphScope PvP for Android. Automated Battle DVR, zero-typing 3v3 battle logger with Log-Only Stealth Mode, ELO Anti-Meta builder, and an optional semi-transparent overlay with adjustable transparency." />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --text: #f8fafc;
      --text-dim: #94a3b8;
      --cta-text: #050810;
      --wm-opacity: 0.20;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 12% 8%, rgba(var(--accent-rgb), 0.09) 0%, transparent 34%),
        radial-gradient(circle at 88% 42%, rgba(var(--amber-rgb), 0.06) 0%, transparent 30%),
        linear-gradient(180deg, var(--bg) 0%, var(--bg-mid) 55%, var(--bg) 100%);
      background-attachment: fixed;
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 32px 16px;
      position: relative;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      overflow: hidden;
      opacity: var(--wm-opacity);
    }
    .fixed-watermark-bg.hidden {
      display: none !important;
    }
    .theme-watermark-svg {
      width: 520px;
      height: 520px;
      max-width: 90vw;
      max-height: 90vh;
    }
    .container {
      width: 100%;
      max-width: 760px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      position: relative;
      z-index: 1;
    }
    .header {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 9999px;
      background: rgba(var(--accent-rgb), 0.12);
      border: 1px solid rgba(var(--accent-rgb), 0.38);
      color: var(--accent);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font-size: 32px;
      font-weight: 900;
      line-height: 1.2;
      background: linear-gradient(135deg, var(--text) 35%, var(--accent) 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      margin: 0;
      color: var(--text-dim);
      font-size: 15px;
      line-height: 1.5;
      max-width: 580px;
    }
    .hero-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 28px 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
    }
    .btn-stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    @media (min-width: 600px) {
      .btn-stack {
        flex-direction: row;
      }
    }
    .btn-download {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 16px 20px;
      border-radius: 16px;
      background: linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 82%, var(--bg) 18%) 100%);
      color: var(--cta-text);
      text-decoration: none;
      font-weight: 900;
      font-size: 15px;
      box-shadow: 0 8px 24px rgba(var(--accent-rgb), 0.32);
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    .btn-download:hover {
      transform: translateY(-2px);
      filter: brightness(1.08);
    }
    .btn-subtext {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.85;
    }
    .btn-web {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 16px 20px;
      border-radius: 16px;
      background: rgba(var(--amber-rgb), 0.10);
      border: 1px solid rgba(var(--amber-rgb), 0.40);
      color: var(--amber);
      text-decoration: none;
      font-weight: 900;
      font-size: 15px;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .btn-web:hover {
      transform: translateY(-2px);
      background: rgba(var(--amber-rgb), 0.18);
    }
    .trust-section {
      background: var(--card-alt);
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      border-radius: 20px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .trust-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 900;
      color: var(--accent);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .trust-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }
    @media (min-width: 600px) {
      .trust-grid {
        grid-template-columns: 1fr 1fr;
      }
    }
    .trust-item {
      background: rgba(var(--card-rgb), 0.72);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      gap: 10px;
    }
    .trust-icon {
      font-size: 20px;
      line-height: 1;
    }
    .trust-title {
      font-size: 12px;
      font-weight: 800;
      color: var(--text);
      margin-bottom: 2px;
    }
    .trust-desc {
      font-size: 11px;
      color: var(--text-dim);
      line-height: 1.4;
      margin: 0;
    }
    .guide-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .guide-title {
      font-size: 13px;
      font-weight: 800;
      color: var(--amber);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .steps-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .step-item {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }
    .step-num {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      background: rgba(var(--accent-rgb), 0.15);
      border: 1px solid rgba(var(--accent-rgb), 0.40);
      color: var(--accent);
      font-size: 11px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .step-content {
      font-size: 12px;
      color: var(--text-dim);
      line-height: 1.5;
    }
    .step-content strong {
      color: var(--text);
    }
    .footer {
      text-align: center;
      font-size: 11px;
      color: var(--text-dim);
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px 0;
    }
    .footer a {
      color: var(--accent);
      text-decoration: none;
    }
    .footer a:hover {
      text-decoration: underline;
    }
    html.dl-light .hero-card,
    html.dl-light .guide-card,
    html.dl-light .trust-section,
    html.dl-light .trust-item {
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
    }
  </style>
</head>
<body>
  <div id="dl-watermark-bg" class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="container">
    <div class="header">
      <img src="/favicon.svg" alt="SilphScope PvP Icon" style="width:56px;height:56px;border-radius:14px;border:1px solid rgba(56,189,248,0.4);box-shadow:0 8px 24px rgba(0,0,0,0.45);" />
      <div class="badge">⚔️ Official Release • ${ver}</div>
      <h1>Download SilphScope PvP</h1>
      <p class="subtitle">
        Retroactive PvP Coaching, progressive damage training, Automated Battle DVR, all-time recency-weighted ELO Anti-Meta builder, and an optional Log-Only Stealth or minimal live reference overlay for Pokémon GO PvP.
      </p>
    </div>

    <div class="hero-card">
      <div class="btn-stack">
        <a href="${directHref}" class="btn-download">
          <span>📱 Download Android APK (${ver})</span>
          <span class="btn-subtext">${size ? size + ' • ' : ''}Direct Signed Build (minSdk 31)</span>
        </a>
        <a href="https://silphscopepvp.com/?view=teams" class="btn-web">
          <span>⚔️ Open SilphScope Companion</span>
          <span class="btn-subtext">iOS &amp; Desktop Ready • Team Builder, Logs, Meta &amp; IV Lab</span>
        </a>
      </div>
      <div style="text-align: center; font-size: 12px; color: var(--text-dim);">
        Prefer watching replays? Check out the <a href="https://dvr.silphscopepvp.com" style="color: var(--cyan); text-decoration: none; font-weight: bold;">Cloud DVR Replay Vault &rarr;</a>
      </div>
    </div>

    <!-- READ-ONLY SCREEN CAPTURE & STEALTH ARCHITECTURE -->
    <div class="trust-section">
      <div class="trust-header">
        <span>🛡️ Read-Only Screen Capture &amp; Log-Only Stealth Architecture</span>
      </div>
      <div class="trust-grid">
        <div class="trust-item">
          <div class="trust-icon">🛡️</div>
          <div>
            <div class="trust-title">Zero Game Injection</div>
            <p class="trust-desc">Never touches Pokémon GO&apos;s code, memory, or game files. Operates independently with zero server or packet interaction.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">👁️</div>
          <div>
            <div class="trust-title">Screen Pixels Only</div>
            <p class="trust-desc">Uses standard Android <code>MediaProjection</code>&mdash;the exact same passive visual technology used safely by Poke Genie &amp; Calcy IV since 2016.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🚫</div>
          <div>
            <div class="trust-title">No Automation or GPS</div>
            <p class="trust-desc">Zero macros, zero auto-tapping, and zero location spoofing. Includes Log-Only Stealth Mode (zero on-screen HUD) for clean match recording.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🔒</div>
          <div>
            <div class="trust-title">Open &amp; Verified Security</div>
            <p class="trust-desc">Android Keystore AES-256-GCM encryption, APK Signature Scheme v3 lineage, and verifiable release hashes.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- EXACT REFERENCE MATH + SMART REAL-TIME ESTIMATES -->
    <div class="trust-section">
      <div class="trust-header">
        <span>📐 Exact Game Math + Smart Real-Time Estimates</span>
      </div>
      <div class="trust-grid">
        <div class="trust-item">
          <div class="trust-icon">⚡</div>
          <div>
            <div class="trust-title">Exact Static Math &amp; Alt-Move Warnings</div>
            <p class="trust-desc">Move-count charts and turn alignments use exact Pokémon GO game math lookups, surfacing both your opponent&apos;s best-guess meta moveset and their riskiest alternate charged move.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🎯</div>
          <div>
            <div class="trust-title">Smart Live Estimates + Deterministic Replay Review</div>
            <p class="trust-desc">Because GBL has lag, dropped frames, fast swaps, and hidden IVs, live HP and energy counters are high-precision estimates paired with frame-by-frame post-match DVR coaching.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 3-STEP INSTALL GUIDE -->
    <div class="guide-card">
      <div class="guide-title">📲 How to Install in 3 Easy Steps</div>
      <div class="steps-list">
        <div class="step-item">
          <div class="step-num">1</div>
          <div class="step-content">
            Tap <strong>"Download Android APK"</strong> above to save the signed release file to your device.
          </div>
        </div>
        <div class="step-item">
          <div class="step-num">2</div>
          <div class="step-content">
            If Chrome displays <em>"File might be harmful"</em>, tap <strong>Download anyway</strong>. (Android displays this standard precaution for all apps downloaded outside Google Play).
          </div>
        </div>
        <div class="step-item">
          <div class="step-num">3</div>
          <div class="step-content">
            Tap <strong>Open</strong> in your downloads, then tap <strong>Install</strong>. If prompted, toggle <em>"Allow from this source"</em>.
          </div>
        </div>
      </div>
    </div>

    <div class="footer">
      <div>
        <a href="https://silphscopepvp.com">silphscopepvp.com</a> &bull; 
        <a href="https://dvr.silphscopepvp.com">dvr.silphscopepvp.com</a> &bull; 
        <a href="https://github.com/sportsfan986/silphscope-pvp" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
      <div>
        Pokémon and Pokémon GO are trademarks of Nintendo, Creatures Inc., GAME FREAK inc., and Niantic, Inc. SilphScope PvP is an independent tactical assistant.
      </div>
    </div>
  </div>
  <script>
    (function () {
      const DL_THEMES = ${safeJsonForScript(WORKER_THEME_PRESETS)};
      const DL_WMS = ${safeJsonForScript(dlWatermarkMap)};
      const DEFAULT_ID = 'duel_scope_midnight';
      function readCk(name) {
        try {
          const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
          return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
        } catch (_) { return ''; }
      }
      function normId(raw) {
        const c = String(raw || '').trim();
        if (!c || c === 'amoled_cyan' || c === 'amoled_matrix' || c === 'slate') return DEFAULT_ID;
        if (c === 'instinct_light') return 'instinct_dark';
        if (c === 'valor_light') return 'valor_dark';
        if (c === 'mystic_dark') return 'mystic_light';
        if (c === 'sylveon_light') return 'sylveon_pink';
        return DL_THEMES[c] ? c : DEFAULT_ID;
      }
      const hasSignedCookie = Boolean(
        readCk('sspvp_vault_auth') === '1' ||
        readCk('sspvp_vault_session') ||
        readCk('sspvp_vault_user')
      );
      const tid = hasSignedCookie ? normId(readCk('sspvp_theme')) : DEFAULT_ID;
      const wmRaw = hasSignedCookie ? readCk('sspvp_watermark') : '';
      const wmOn = !(hasSignedCookie && (wmRaw === '0' || wmRaw.toLowerCase() === 'false'));
      const t = DL_THEMES[tid] || DL_THEMES[DEFAULT_ID];
      const root = document.documentElement;
      root.classList.toggle('dl-light', Boolean(t.isLight));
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
      root.style.setProperty('--text', t.text);
      root.style.setProperty('--text-dim', t.textDim);
      root.style.setProperty('--cta-text', t.ctaText);
      root.style.setProperty('--wm-opacity', String(t.wmAlpha || 0.20));
      const mc = document.getElementById('meta-theme-color');
      if (mc) mc.setAttribute('content', t.bg);
      const wmEl = document.getElementById('dl-watermark-bg');
      if (wmEl) {
        if (wmOn && DL_WMS[t.id]) {
          wmEl.innerHTML = DL_WMS[t.id];
          wmEl.classList.remove('hidden');
        } else {
          wmEl.classList.add('hidden');
        }
      }
    })();
  </script>
</body>
</html>`;
}

async function verifyStripeWebhookSignature(request, rawBody, env) {
  const secret = (env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      ok: false,
      error: 'STRIPE_WEBHOOK_SECRET is not configured on Worker.',
    };
  }
  const sigHeader = (request.headers.get('Stripe-Signature') || '').trim();
  if (!sigHeader) {
    return { ok: false, error: 'Missing Stripe-Signature header.' };
  }
  const parts = sigHeader.split(',').map((p) => p.trim());
  let timestamp = '';
  const v1Sigs = [];
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) v1Sigs.push(v.toLowerCase());
  }
  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || v1Sigs.length === 0) {
    return { ok: false, error: 'Malformed Stripe-Signature header.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) {
    return { ok: false, error: 'Stripe webhook timestamp outside 300s tolerance window.' };
  }
  const expectedSig = await computeHmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  const matched = v1Sigs.some((candidate) => timingSafeEqualStr(candidate, expectedSig));
  if (!matched) {
    return { ok: false, error: 'Invalid Stripe webhook HMAC signature.' };
  }
  return { ok: true };
}

async function verifyBmcWebhookSignature(request, rawBody, env) {
  const secret = (env.BMC_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      ok: false,
      error: 'BMC_WEBHOOK_SECRET is not configured on Worker.',
    };
  }
  const sigHeader = (
    request.headers.get('x-signature-sha256') ||
    request.headers.get('x-bmc-signature') ||
    ''
  )
    .trim()
    .toLowerCase();
  if (!sigHeader) {
    return { ok: false, error: 'Missing Buy Me a Coffee x-signature-sha256 header.' };
  }
  const expectedSig = await computeHmacSha256Hex(secret, rawBody);
  if (!timingSafeEqualStr(sigHeader, expectedSig)) {
    return { ok: false, error: 'Invalid Buy Me a Coffee webhook HMAC signature.' };
  }
  return { ok: true };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Enforce HTTPS redirect on all official silphscopepvp.com domains
    if (
      url.protocol === 'http:' &&
      (url.hostname === 'silphscopepvp.com' || url.hostname.endsWith('.silphscopepvp.com'))
    ) {
      return new Response(null, {
        status: 301,
        headers: buildSecurityHeaders({
          Location: `https://${url.host}${url.pathname}${url.search}`,
        }),
      });
    }

    if (request.method === 'OPTIONS') {
      const isPublicStreamOrAsset =
        path.startsWith('/v1/replays/stream/') ||
        path === '/v1/replays/featured' ||
        path === '/v1/meta/crowd-elo' ||
        path === '/v1/coach-model' ||
        path === '/v1/version/latest' ||
        path === '/overlay.html';
      const corsOrigin = resolveAllowedCorsOrigin(request, !isPublicStreamOrAsset);
      const optHeaders = {
        'Access-Control-Allow-Origin': corsOrigin,
        Vary: 'Origin',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers':
          'Content-Type, Authorization, X-SilphScope-Client-Key, X-Trainer-Screen-Name, X-SilphScope-Unlock-Key, X-Vault-Session, X-Vault-Password, X-GitHub-Token, X-Device-Hash, X-Device-Ingest-Token, X-Claim-Email, X-GitHub-Username, X-GitHub-User-Id, Range',
        'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
      };
      if (!isPublicStreamOrAsset && corsOrigin !== '*') {
        optHeaders['Access-Control-Allow-Credentials'] = 'true';
      }
      return new Response(null, {
        status: 204,
        headers: buildSecurityHeaders(optHeaders),
      });
    }

    const store = getStorageAdapter(env);

    // 0a. Instant 1-Click APK Download Subdomain (`dl.silphscopepvp.com` or `/download` / `/apk`)
    const isGetOrHead = request.method === 'GET' || request.method === 'HEAD';

    // 0a-pwa. Instant PWA Manifest, Service Worker & App Icons (SilphScope DVR)
    if (isGetOrHead && (path === '/manifest.json' || path === '/manifest.webmanifest')) {
      const manifestObj = {
        name: 'SilphScope DVR',
        short_name: 'SilphScope DVR',
        description: 'Automated Battle DVR Replay Vault, Auto-Logger & ELO Anti-Meta Builder for Pokémon GO PvP.',
        start_url: '/?view=vault',
        scope: '/',
        display: 'standalone',
        background_color: '#050810',
        theme_color: '#050810',
        orientation: 'any',
        categories: ['games', 'utilities', 'entertainment'],
        icons: [
          { src: '/pwa-icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: '/pwa-icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
          { src: '/pwa-icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: '108x108', type: 'image/svg+xml', purpose: 'any' }
        ],
        shortcuts: [
          { name: 'Cloud DVR Vault', short_name: 'DVR Vault', description: 'Watch battle recordings with an optional semi-transparent replay overlay', url: '/?view=vault', icons: [{ src: '/pwa-icon-192.svg', sizes: '192x192' }] },
          { name: 'SilphScope Companion', short_name: 'Companion', description: 'Team Builder, Battle Logs, ELO Meta & IV Lab', url: '/?view=teams', icons: [{ src: '/pwa-icon-192.svg', sizes: '192x192' }] }
        ]
      };
      return new Response(JSON.stringify(manifestObj, null, 2), {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=3600',
        }),
      });
    }

    if (isGetOrHead && path === '/sw.js') {
      const swCode = `// SilphScope DVR PWA Service Worker (v8.36)
const CACHE_NAME = 'silphscope-dvr-pwa-v836';
const STATIC_ASSETS = ['/', '/index.html', '/manifest.json', '/manifest.webmanifest', '/favicon.svg', '/pwa-icon-192.svg', '/pwa-icon-512.svg', '/overlay.html'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(STATIC_ASSETS).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => k !== CACHE_NAME && caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.pathname.startsWith('/v1/') || u.pathname.startsWith('/api') || u.hostname.includes('stripe.com') || u.hostname.includes('buymeacoffee.com') || e.request.headers.has('range') || e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res && res.status === 200) { const cl = res.clone(); caches.open(CACHE_NAME).then((c) => c.put('/index.html', cl)).catch(() => {}); } return res; }).catch(() => caches.match('/index.html') || caches.match('/'))); return; }
  e.respondWith(fetch(e.request).then((res) => { if (res && res.status === 200 && res.type === 'basic') { const cl = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl)).catch(() => {}); } return res; }).catch(() => caches.match(e.request)));
});`;
      return new Response(swCode, {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Service-Worker-Allowed': '/',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        }),
      });
    }

    if (
      isGetOrHead &&
      (path === '/pwa-icon-192.svg' || path === '/pwa-icon-512.svg' || path === '/favicon.svg')
    ) {
      const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="192" height="192">
  <defs>
    <linearGradient id="c2bWkrL" x1="25" y1="83" x2="38" y2="21" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#2563EB" />
    </linearGradient>
    <linearGradient id="c2bWkrR" x1="70" y1="21" x2="78" y2="81" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FACC15" />
      <stop offset="55%" stop-color="#F97316" />
      <stop offset="100%" stop-color="#EF4444" />
    </linearGradient>
  </defs>
  <rect width="108" height="108" rx="24" fill="#08101D" />
  <rect width="106" height="106" x="1" y="1" rx="23" fill="none" stroke="#1E3A5F" stroke-width="1.2" />
  <circle cx="54" cy="54" r="36" fill="#0B1526" stroke="#1E293B" stroke-width="2" />
  <path d="M33,83.3 A36,36 0 0,1 38,21.8" fill="none" stroke="url(#c2bWkrL)" stroke-width="4.8" stroke-linecap="round" />
  <path d="M70,21.8 A36,36 0 0,1 77.5,81" fill="none" stroke="url(#c2bWkrR)" stroke-width="4.8" stroke-linecap="round" />
  <path d="M47,14 L61,25 M61,14 L47,25" stroke="#FACC15" stroke-width="3" stroke-linecap="round" />
  <circle cx="54" cy="19.5" r="1.6" fill="#FEF08A" />
  <circle cx="40.5" cy="19.5" r="2.6" fill="#38BDF8" />
  <circle cx="67.5" cy="19.5" r="2.6" fill="#EF4444" />
  <rect x="37.6" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="49.4" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="61.2" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="37.6" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="49.4" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="61.2" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="37.6" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#38BDF8" />
  <rect x="49.4" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569" />
  <rect x="61.2" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569" />
  <path d="M54,85 L58.5,87.5 L58.5,91.5 L54,94.5 L49.5,91.5 L49.5,87.5 Z" fill="#0E2038" stroke="#38BDF8" stroke-width="1.6" stroke-linejoin="round" />
  <circle cx="76.5" cy="80.5" r="5.4" fill="#DC2626" stroke="#FCA5A5" stroke-width="1.8" />
  <circle cx="76.5" cy="80.5" r="2.2" fill="#FFFFFF" />
</svg>`;
      return new Response(svgIcon, {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'image/svg+xml',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=86400',
        }),
      });
    }
    if (isGetOrHead && path === '/v1/version/latest') {
      try {
        const pinnedTag = String(env.PINNED_RELEASE_TAG || '').trim();
        const ghReleaseApiUrl = pinnedTag
          ? `https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/tags/${encodeURIComponent(pinnedTag)}`
          : 'https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/latest';
        const ghHeaders = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'SilphScope-PvP-Version-Check/9.60',
        };
        if (env.GITHUB_PUBLIC_READ_TOKEN) {
          ghHeaders.Authorization = `Bearer ${env.GITHUB_PUBLIC_READ_TOKEN}`;
        }
        let ghRes = await fetch(
          ghReleaseApiUrl,
          {
            headers: ghHeaders,
            cf: { cacheTtl: 60, cacheEverything: true },
          }
        );
        if (ghRes.status === 401 && ghHeaders.Authorization) {
          delete ghHeaders.Authorization;
          ghRes = await fetch(
            ghReleaseApiUrl,
            {
              headers: ghHeaders,
              cf: { cacheTtl: 60, cacheEverything: true },
            }
          );
        }
        if (!ghRes.ok) {
          return jsonResponse(
            { ok: false, error: `GitHub release lookup failed (${ghRes.status})` },
            502,
            request,
            false
          );
        }
        const release = await ghRes.json();
        const rawTag = String(release.tag_name || release.name || '').trim();
        const verMatch = rawTag.match(/v?(\d+\.\d+)/i);
        const latestVersion = verMatch ? `v${verMatch[1]}` : rawTag;
        const versionName = latestVersion.replace(/^v/i, '');
        const versionCode = parseSemanticVersionCode(latestVersion);
        const releaseTitle = String(release.name || latestVersion).trim();
        const publishedAt = release.published_at || null;
        const releaseNotesUrl = String(
          release.html_url || 'https://github.com/sportsfan986/silphscope-pvp/releases/latest'
        ).trim();
        const highlights = extractReleaseHighlightsFromBody(release.body || '', 5);
        return new Response(
          request.method === 'HEAD'
            ? null
            : JSON.stringify(
                {
                  ok: true,
                  latestVersion,
                  tagName: latestVersion,
                  tag_name: latestVersion,
                  versionName,
                  versionCode,
                  releaseTitle,
                  publishedAt,
                  releaseNotesUrl,
                  highlights,
                  downloadUrl: 'https://dl.silphscopepvp.com/direct',
                },
                null,
                2
              ),
          {
            status: 200,
            headers: buildSecurityHeaders({
              'Content-Type': 'application/json; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=60',
            }),
          }
        );
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err?.message || 'GitHub release lookup unavailable' },
          502,
          request,
          false
        );
      }
    }

    if (isGetOrHead && path === '/v1/meta/crowd-elo') {
      if (!env.SYNC_DB) {
        return jsonResponse(
          { ok: false, error: 'SYNC_DB (Cloudflare D1) is not configured on this Worker.' },
          500,
          request,
          false
        );
      }
      const reqLeague = String(url.searchParams.get('league') || 'GREAT LEAGUE')
        .trim()
        .toUpperCase()
        .slice(0, 64) || 'GREAT LEAGUE';
      const reqSeason = String(url.searchParams.get('seasonId') || computeGblSeasonId(Date.now()))
        .trim()
        .slice(0, 32);
      const reqMode =
        String(url.searchParams.get('combatMode') || 'gbl').trim().toLowerCase() === 'show6'
          ? 'show6'
          : 'gbl';
      const reqElo = sanitizeUserEloValue(url.searchParams.get('elo'));
      const eloBucketKey = reqElo !== null ? String(Math.round(reqElo / 50) * 50) : 'ALL';

      const cacheUrl = new URL(request.url);
      cacheUrl.search = `?league=${encodeURIComponent(reqLeague)}&seasonId=${encodeURIComponent(
        reqSeason
      )}&combatMode=${encodeURIComponent(reqMode)}&eloBucket=${encodeURIComponent(eloBucketKey)}`;
      const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
      const edgeCache = caches?.default;
      if (edgeCache) {
        try {
          const cachedResp = await edgeCache.match(cacheKey);
          if (cachedResp) {
            return new Response(request.method === 'HEAD' ? null : cachedResp.body, {
              status: 200,
              headers: buildSecurityHeaders({
                'Content-Type': 'application/json; charset=utf-8',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'public, max-age=600',
                'X-SilphScope-Cache': 'HIT',
              }),
            });
          }
        } catch (_) {}
      }

      try {
        const summary = await buildCrowdEloMetaSummaryFromD1(env.SYNC_DB, {
          league: reqLeague,
          seasonId: reqSeason,
          combatMode: reqMode,
          targetElo: reqElo,
        });
        const bodyJson = JSON.stringify(summary);
        const respHeaders = buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=600',
          'X-SilphScope-Cache': 'MISS',
        });
        const resp = new Response(request.method === 'HEAD' ? null : bodyJson, {
          status: 200,
          headers: respHeaders,
        });
        if (edgeCache && request.method === 'GET' && ctx?.waitUntil) {
          ctx.waitUntil(
            edgeCache.put(
              cacheKey,
              new Response(bodyJson, {
                status: 200,
                headers: {
                  'Content-Type': 'application/json; charset=utf-8',
                  'Cache-Control': 'public, max-age=600',
                },
              })
            )
          );
        }
        return resp;
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err?.message || 'Crowd ELO meta query failed' },
          500,
          request,
          false
        );
      }
    }

    if (
      isGetOrHead &&
      (url.hostname === 'dl.silphscopepvp.com' || path === '/download' || path === '/apk' || path.endsWith('.apk'))
    ) {
      const pinnedTag = String(env.PINNED_RELEASE_TAG || '').trim();
      const ghReleaseApiUrl = pinnedTag
        ? `https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/tags/${encodeURIComponent(pinnedTag)}`
        : 'https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/latest';
      let apkUrl = pinnedTag
        ? `https://github.com/sportsfan986/silphscope-pvp/releases/download/${encodeURIComponent(pinnedTag)}/silphscope-pvp-${encodeURIComponent(pinnedTag)}.apk`
        : 'https://github.com/sportsfan986/silphscope-pvp/releases/latest';
      const releaseInfo = {
        versionName: 'v9.60',
        releaseTitle: 'SilphScope PvP v9.60',
        publishedAt: '',
        assetSizeMb: '',
      };
      if (pinnedTag) {
        releaseInfo.versionName = pinnedTag;
        releaseInfo.releaseTitle = `SilphScope PvP ${pinnedTag}`;
      }
      try {
        const ghRes = await fetch(
          ghReleaseApiUrl,
          {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'SilphScope-PvP-Download-Redirect/7.13',
            },
            cf: { cacheTtl: 60, cacheEverything: true },
          }
        );
        if (ghRes.ok) {
          const release = await ghRes.json();
          if (release.tag_name) releaseInfo.versionName = release.tag_name;
          if (release.name) releaseInfo.releaseTitle = release.name;
          if (release.published_at) releaseInfo.publishedAt = release.published_at.split('T')[0];
          const apkAsset = (release.assets || []).find(
            (a) => a && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
          );
          if (apkAsset && apkAsset.browser_download_url) {
            apkUrl = apkAsset.browser_download_url;
            if (apkAsset.size) {
              releaseInfo.assetSizeMb = (apkAsset.size / (1024 * 1024)).toFixed(1) + ' MB';
            }
          } else if (release.html_url) {
            apkUrl = release.html_url;
          }
        }
      } catch (_) {}

      const isDirectDownload =
        url.searchParams.get('direct') === '1' ||
        url.searchParams.get('direct') === 'true' ||
        path === '/direct' ||
        path === '/latest' ||
        path === '/apk' ||
        path.endsWith('.apk');

      if (isDirectDownload) {
        return new Response(null, {
          status: 302,
          headers: buildSecurityHeaders({
            Location: apkUrl,
            'Cache-Control': 'public, max-age=60',
          }),
        });
      }

      // Render high-converting 100% TOS-Safe Android Download Landing Page
      const directDownloadHref =
        url.hostname === 'dl.silphscopepvp.com' ? '/direct' : '/download?direct=1';

      return new Response(
        request.method === 'HEAD'
          ? null
          : renderDownloadLandingPage(url.origin, releaseInfo, directDownloadHref),
        {
          status: 200,
          headers: buildSecurityHeaders(
            {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'public, max-age=60',
            },
            true
          ),
        }
      );
    }

    // 0-claim. Stripe Checkout Session Claim Page (`GET /claim?session_id=cs_...`)
    if (isGetOrHead && path === '/claim') {
      const claimNonce = generateSecureSaltHex(16);
      const claimCsp = STRICT_SPA_CSP_HEADER.replace(
        "script-src 'self';",
        `script-src 'self' 'nonce-${claimNonce}';`
      );
      const claimHeaders = buildSecurityHeaders(
        {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          Pragma: 'no-cache',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': claimCsp,
        },
        true
      );
      const sessionId = String(url.searchParams.get('session_id') || '').trim();
      if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(sessionId)) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'invalid', nonce: claimNonce }),
          { status: 400, headers: claimHeaders }
        );
      }
      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'claim_page',
        getClientIp(request),
        40,
        600
      );
      if (!rl.allowed) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'rate_limited', nonce: claimNonce }),
          { status: 429, headers: claimHeaders }
        );
      }
      const rawSess = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(`stripe_session_license/${sessionId}`, { type: 'text' })
        : null;
      let mappedKey = '';
      if (rawSess) {
        try {
          const parsed = JSON.parse(rawSess);
          mappedKey = String((parsed && parsed.key) || '').trim();
        } catch (_) {
          mappedKey = String(rawSess).trim();
        }
      }
      if (!mappedKey) {
        const attempt = Math.max(0, Math.min(25, Number(url.searchParams.get('attempt')) || 0));
        return new Response(
          request.method === 'HEAD'
            ? null
            : renderStripeClaimPage({
                state: attempt < 20 ? 'pending' : 'timeout',
                sessionId,
                nextAttempt: attempt + 1,
                nonce: claimNonce,
              }),
          { status: 200, headers: claimHeaders }
        );
      }
      const lic = await loadLicenseByKey(env.TELEMETRY_KV, mappedKey);
      if (!lic || lic.revoked) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'not_found', nonce: claimNonce }),
          { status: 404, headers: claimHeaders }
        );
      }
      if (request.method === 'GET' && !lic.claimPageViewedAt && env.TELEMETRY_KV) {
        lic.claimPageViewedAt = new Date().toISOString();
        ctx.waitUntil(saveLicenseRecord(env.TELEMETRY_KV, lic));
      }
      return new Response(
        request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'ready', lic, sessionId, nonce: claimNonce }),
        { status: 200, headers: claimHeaders }
      );
    }

    // 0. Public Cloud DVR Replay Vault Web Portal (`GET /` on dvr.*, or `GET /vault`, `GET /vault/:user`, `GET /u/:user`)
    const isMainMarketingHost =
      url.hostname === 'silphscopepvp.com' || url.hostname === 'www.silphscopepvp.com';
    if (
      isGetOrHead &&
      ((!isMainMarketingHost && path === '/') ||
        path === '/vault' ||
        path === '/replays' ||
        path.startsWith('/vault/') ||
        path.startsWith('/u/'))
    ) {
      return new Response(request.method === 'HEAD' ? null : renderVaultDashboardPage(url.origin), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 0a-2. Marketing Website & SilphScope Companion Edge Proxy on `silphscopepvp.com` / `www.silphscopepvp.com`
    if (
      isGetOrHead &&
      isMainMarketingHost &&
      !path.startsWith('/v1/') &&
      !path.startsWith('/watch/') &&
      path !== '/overlay.html' &&
      path !== '/health'
    ) {
      const cleanRelPath = path.replace(/^\/silphscope-pvp(\/|$)/, '/');
      const isHtmlRoute =
        cleanRelPath === '/' ||
        cleanRelPath === '/index.html' ||
        cleanRelPath === '/home' ||
        cleanRelPath === '/vault' ||
        cleanRelPath === '/guide' ||
        cleanRelPath === '/compare' ||
        cleanRelPath === '/app' ||
        cleanRelPath.endsWith('.html');
      const targetGhUrl =
        cleanRelPath === '/' ||
        cleanRelPath === '/home' ||
        cleanRelPath === '/vault' ||
        cleanRelPath === '/guide' ||
        cleanRelPath === '/compare' ||
        cleanRelPath === '/app'
          ? 'https://sportsfan986.github.io/silphscope-pvp/index.html'
          : `https://sportsfan986.github.io/silphscope-pvp${cleanRelPath}`;
      const ghResp = await fetch(targetGhUrl, {
        headers: {
          'User-Agent': 'SilphScope-Edge-Proxy/7.13',
          Accept: request.headers.get('Accept') || '*/*',
        },
        cf: { cacheTtl: cleanRelPath.startsWith('/assets/') ? 86400 : 60, cacheEverything: true },
      });
      const respHeaders = new Headers(ghResp.headers);
      respHeaders.set('Access-Control-Allow-Origin', resolveAllowedCorsOrigin(request, true));
      respHeaders.set('Vary', 'Origin');
      const secHeaders = buildSecurityHeaders(
        isHtmlRoute
          ? {
              'Cache-Control': 'no-cache, must-revalidate',
              'Content-Security-Policy': STRICT_SPA_CSP_HEADER,
            }
          : {},
        isHtmlRoute
      );
      for (const [hk, hv] of Object.entries(secHeaders)) {
        respHeaders.set(hk, hv);
      }
      return new Response(request.method === 'HEAD' ? null : ghResp.body, {
        status: ghResp.status,
        headers: respHeaders,
      });
    }

    // 0b. Exact In-App HUD WebView Asset (`GET /overlay.html`)
    if (isGetOrHead && path === '/overlay.html') {
      return new Response(request.method === 'HEAD' ? null : OVERLAY_HTML, {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 1. Public Health Check (detailed metrics require ADMIN_API_KEY)
    if (request.method === 'GET' && path === '/v1/health') {
      const isAdmin = verifyAdminAuth(request, env).ok;
      if (!isAdmin) {
        return jsonResponse({
          ok: true,
          service: 'silphscope-telemetry-worker',
          version: env.WORKER_VERSION || '7.1.6',
          timestamp: new Date().toISOString(),
        });
      }
      const r2Stats = await getGlobalR2Stats(env.TELEMETRY_KV);
      const maxGb = Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0;
      return jsonResponse({
        ok: true,
        service: 'silphscope-telemetry-worker',
        version: env.WORKER_VERSION || '7.1.6',
        storageBackend: store.backend,
        r2ReplayBucketBound: Boolean(env.REPLAY_BUCKET),
        r2GlobalUsedMb: Number((r2Stats.totalBytes / (1024 * 1024)).toFixed(2)),
        r2GlobalMaxGb: maxGb,
        r2TotalReplays: r2Stats.totalReplays,
        clientKeyConfigured: Boolean((env.CLIENT_INGEST_KEY || '').trim()),
        adminKeyConfigured: Boolean((env.ADMIN_API_KEY || '').trim()),
        telegramConfigured: Boolean(
          (env.TELEGRAM_BOT_TOKEN || '').trim() && (env.TELEGRAM_CHAT_ID || '').trim()
        ),
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Always-On Lower-Resolution Battle Telemetry Ingest (`POST /v1/telemetry`)
    if (request.method === 'POST' && path === '/v1/telemetry') {
      const auth = await verifyClientAuth(request, env);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
      const { screenName } = auth;

      const memRl = checkMemoryRateLimit(
        'telemetry_mem',
        `${getClientIp(request)}_${screenName}`,
        60,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse({ ok: false, error: 'Rate limit exceeded for telemetry ingest.' }, 429);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
      }

      const jsonlPayload = typeof body.jsonl === 'string' ? body.jsonl.trim() : '';
      if (!jsonlPayload) {
        return jsonResponse({ ok: false, error: 'Missing or empty `jsonl` field.' }, 400);
      }
      if (jsonlPayload.length > 16 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: 'Telemetry batch exceeds 16 MiB limit.' }, 413);
      }

      const now = new Date();
      const dateFolder = now.toISOString().slice(0, 10);
      const batchId = sanitizeId(
        body.batchId || `${now.toISOString().replace(/[:.]/g, '-')}_${screenName}`
      );
      const recordCount = Number(body.recordCount) || jsonlPayload.split('\n').filter(Boolean).length;
      const appVersion = String(body.appVersion || 'unknown').slice(0, 32);
      const versionCode = Number(body.versionCode) || 0;
      const deviceId = sanitizeId(body.deviceId || 'unknown');

      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const regChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { available: true, ownedByCaller: false, record: null };
      const isTrustedTelemetrySender = Boolean(
        auth.isValidDeviceToken || regChk.ownedByCaller || !regChk.record
      );

      let dailyTuningConfig = null;
      if (env.TELEMETRY_KV) {
        try {
          const rawCfg = await env.TELEMETRY_KV.get('daily_tuning_config/latest');
          if (rawCfg) {
            dailyTuningConfig = JSON.parse(rawCfg);
          }
        } catch (_) {}
      }

      if (!isTrustedTelemetrySender) {
        const qRl = checkMemoryRateLimit('telemetry_quarantine', getClientIp(request), 6, 600);
        if (!qRl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for telemetry ingest.' }, 429);
        }
        const quarantineKey = `quarantine/batches/${dateFolder}/${batchId}.jsonl`;
        await store.put(quarantineKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata: {
            screenName,
            deviceId,
            appVersion,
            versionCode: String(versionCode),
            recordCount: String(recordCount),
            uploadedAt: now.toISOString(),
            quarantined: 'true',
          },
        });
        return jsonResponse({
          ok: true,
          screenName,
          batchId,
          key: quarantineKey,
          recordCount,
          quarantined: true,
          dailyTuningConfig,
        });
      }

      const batchKey = `batches/${dateFolder}/${batchId}.jsonl`;
      const userBatchKey = `users/${screenName}/batches/${batchId}.jsonl`;

      const metadata = {
        screenName,
        deviceId,
        appVersion,
        versionCode: String(versionCode),
        recordCount: String(recordCount),
        uploadedAt: now.toISOString(),
      };

      await Promise.all([
        store.put(batchKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata,
        }),
        store.put(userBatchKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata,
        }),
      ]);

      ctx.waitUntil(
        (async () => {
          await updateManifest(store, (m) => {
            m.totalBatches = (m.totalBatches || 0) + 1;
            m.totalRecords = (m.totalRecords || 0) + recordCount;
            if (!m.users) m.users = {};
            const u = m.users[screenName] || {
              screenName,
              batches: 0,
              records: 0,
              dvrCount: 0,
              lastAppVersion: appVersion,
              lastSeenAt: now.toISOString(),
            };
            u.batches += 1;
            u.records += recordCount;
            u.lastAppVersion = appVersion;
            u.lastSeenAt = now.toISOString();
            m.users[screenName] = u;

            if (!Array.isArray(m.recentBatches)) m.recentBatches = [];
            m.recentBatches.unshift({
              batchId,
              key: batchKey,
              screenName,
              appVersion,
              versionCode,
              recordCount,
              uploadedAt: now.toISOString(),
            });
            if (m.recentBatches.length > 250) m.recentBatches.length = 250;
          });
        })()
      );

      return jsonResponse({
        ok: true,
        screenName,
        batchId,
        key: batchKey,
        recordCount,
        dailyTuningConfig,
      });
    }

    // 2b. Public / Client Daily Tuning & Post-Battle Survey Question Pool (`GET /v1/tuning-config`)
    if (request.method === 'GET' && path === '/v1/tuning-config') {
      let cfg = null;
      if (env.TELEMETRY_KV) {
        try {
          const raw = await env.TELEMETRY_KV.get('daily_tuning_config/latest');
          if (raw) cfg = JSON.parse(raw);
        } catch (_) {}
      }
      if (!cfg) {
        cfg = {
          updatedAt: new Date().toISOString(),
          targetVersion: '7.56',
          tunedSettings: {
            proactiveEnergyLeadMs: 100,
            predictiveGuiHapticLeadMs: 300,
            hpDebounceSamples: 2,
            hpDebounceTolerancePct: 1,
            energyDebounceSamples: 2,
          },
          questions: [
            {
              id: 'mimikyu_disguise_v756',
              priority: 104,
              trigger: 'mimikyu_in_battle',
              prompt: '👻 Mimikyu Disguise & -1 DEF:',
              shortLabel: 'Mimikyu Bust',
              options: [
                { val: 'EARLY_OR_SHIELD_BUG', label: '⏪ Early/Bug' },
                { val: 'EXACT', label: '✅ Exact' },
                { val: 'MISSED_BUST', label: '⚠️ Missed' },
              ],
            },
            {
              id: 'shadow_detect_v756',
              priority: 100,
              trigger: 'shadow_eligible_opp',
              prompt: '🟣 Opp Shadow Detection:',
              shortLabel: 'Shadow Detect',
              options: [
                { val: 'MISSED_SHADOW', label: '⚠️ Missed' },
                { val: 'ACCURATE', label: '✅ Accurate' },
                { val: 'FALSE_SHADOW', label: '❌ False Shad' },
              ],
            },
            {
              id: 'shield_count_sync_v756',
              priority: 100,
              trigger: 'charged_move_thrown',
              prompt: '🛡️ Shield Count Sync:',
              shortLabel: 'Shield Sync',
              options: [
                { val: 'TOO_LOW', label: '⬇️ Too Low' },
                { val: 'EXACT', label: '✅ Exact' },
                { val: 'TOO_HIGH_OR_LATE', label: '⬆️ High/Late' },
              ],
            },
            {
              id: 'form_bp_v756',
              priority: 100,
              trigger: 'multi_form_or_bp',
              prompt: '🧬 Auto Form & BP/Bulk Pills:',
              shortLabel: 'Form & BP',
              options: [
                { val: 'WRONG_FORM_OR_BP', label: '⚠️ Wrong' },
                { val: 'ACCURATE', label: '✅ Accurate' },
                { val: 'UNSURE', label: '🤷 Unsure' },
              ],
            },
          ],
        };
      }
      const coachModel = await getLiveCoachModelPack(env);
      return jsonResponse({ ok: true, ...cfg, coachModel }, 200, request, true);
    }

    // 2c. Public OTA Coach Model Pack (`GET /v1/coach-model`)
    if (request.method === 'GET' && path === '/v1/coach-model') {
      const coachModel = await getLiveCoachModelPack(env);
      const corsOrigin = resolveAllowedCorsOrigin(request, false);
      return new Response(JSON.stringify({ ok: true, coachModel }), {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': corsOrigin,
          Vary: 'Origin',
          'Cache-Control': 'public, max-age=300',
        }),
      });
    }

    // 3. Settings Change History Ingest (`POST /v1/settings-changes`)
    if (request.method === 'POST' && path === '/v1/settings-changes') {
      const auth = await verifyClientAuth(request, env);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
      const { screenName } = auth;

      const memRl = checkMemoryRateLimit(
        'settings_changes_mem',
        `${getClientIp(request)}_${screenName}`,
        30,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse({ ok: false, error: 'Rate limit exceeded.' }, 429);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
      }

      const jsonlPayload = typeof body.jsonl === 'string' ? body.jsonl.trim() : '';
      if (!jsonlPayload) {
        return jsonResponse({ ok: false, error: 'Missing or empty `jsonl` field.' }, 400);
      }
      if (jsonlPayload.length > 4 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: 'Settings payload exceeds 4 MiB limit.' }, 413);
      }

      const now = new Date();
      const stamp = now.toISOString().replace(/[:.]/g, '-');
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const regChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { available: true, ownedByCaller: false, record: null };
      const isQuarantined = Boolean(regChk.record && !regChk.ownedByCaller && !auth.isValidDeviceToken);
      if (isQuarantined) {
        const qRl = checkMemoryRateLimit('settings_quarantine', getClientIp(request), 5, 600);
        if (!qRl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded.' }, 429);
        }
        const quarantineKey = `quarantine/settings_changes/${screenName}/${stamp}.jsonl`;
        await store.put(quarantineKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata: {
            screenName,
            appVersion: String(body.appVersion || 'unknown').slice(0, 32),
            uploadedAt: now.toISOString(),
            quarantined: 'true',
          },
        });
        return jsonResponse({ ok: true, screenName, key: quarantineKey, quarantined: true });
      }

      const key = `users/${screenName}/settings_changes/${stamp}.jsonl`;
      await store.put(key, jsonlPayload + '\n', {
        contentType: 'application/x-ndjson',
        metadata: {
          screenName,
          appVersion: String(body.appVersion || 'unknown').slice(0, 32),
          uploadedAt: now.toISOString(),
        },
      });

      return jsonResponse({ ok: true, screenName, key });
    }

    // 4. 1-Battle DVR Bundle Ingest (`POST /v1/dvr`)
    if (request.method === 'POST' && path === '/v1/dvr') {
      try {
        const auth = await verifyClientAuth(request, env);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
        const { screenName } = auth;

        const rl = await checkAndIncrementRateLimit(
          env.TELEMETRY_KV,
          'dvr_ingest',
          `${getClientIp(request)}_${screenName}`,
          20,
          600
        );
        if (!rl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for DVR upload.' }, 429);
        }

        const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
        const MAX_TRACE_BYTES = 24 * 1024 * 1024;

        const contentType = request.headers.get('Content-Type') || '';
        let videoBytes = null;
        let deepTraceText = '';
        let metadata = {};

        if (contentType.includes('multipart/form-data')) {
          const form = await request.formData();
          const videoFile = form.get('video');
          const tracePart = form.get('deep_trace');
          const metaPart = form.get('metadata');

          if (videoFile && typeof videoFile.arrayBuffer === 'function') {
            if (typeof videoFile.size === 'number' && videoFile.size > MAX_VIDEO_BYTES) {
              return jsonResponse({ ok: false, error: 'DVR video exceeds 64 MiB limit.' }, 413);
            }
            videoBytes = new Uint8Array(await videoFile.arrayBuffer());
          }
          if (tracePart) {
            deepTraceText =
              typeof tracePart === 'string' ? tracePart : await tracePart.text();
          }
          if (metaPart) {
            const metaStr = typeof metaPart === 'string' ? metaPart : await metaPart.text();
            try {
              metadata = JSON.parse(metaStr);
            } catch (_) {
              metadata = {};
            }
          }
        } else {
          let body;
          try {
            body = await request.json();
          } catch (_) {
            return jsonResponse({ ok: false, error: 'Invalid DVR request payload.' }, 400);
          }
          metadata = body.metadata || {};
          deepTraceText = String(body.deepTraceJsonl || '');
          if (typeof body.videoBase64 === 'string' && body.videoBase64.length > 0) {
            if (body.videoBase64.length > Math.ceil(MAX_VIDEO_BYTES * 1.38)) {
              return jsonResponse({ ok: false, error: 'DVR video payload exceeds 64 MiB limit.' }, 413);
            }
            const binaryStr = atob(body.videoBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
              bytes[i] = binaryStr.charCodeAt(i);
            }
            videoBytes = bytes;
          }
        }

        if (videoBytes && videoBytes.byteLength > MAX_VIDEO_BYTES) {
          return jsonResponse({ ok: false, error: 'DVR video exceeds 64 MiB limit.' }, 413);
        }
        if (deepTraceText && deepTraceText.length > MAX_TRACE_BYTES) {
          return jsonResponse({ ok: false, error: 'DVR trace exceeds 24 MiB limit.' }, 413);
        }

        const hasVideo = Boolean(videoBytes && videoBytes.byteLength > 0);
        const hasTrace = Boolean(deepTraceText && deepTraceText.trim().length > 0);
        if (!hasVideo && !hasTrace) {
          return jsonResponse({ ok: false, error: 'Missing DVR video and trace payload.' }, 400);
        }
        if (hasVideo && !isValidMp4Bytes(videoBytes)) {
          return jsonResponse({ ok: false, error: 'Invalid MP4 container header.' }, 400);
        }

        const now = new Date();
        const rawBattleId = sanitizeId(
          metadata.battleId || `dvr_${now.getTime()}`,
          `dvr_${now.getTime()}`
        );
        const appVersion = String(metadata.appVersion || 'unknown').slice(0, 32);
        const versionCode = Number(metadata.versionCode) || 0;
        const league = cleanDvrLeagueName(metadata.league || 'Unknown League').slice(0, 64);
        const result = String(metadata.result || 'UNKNOWN').slice(0, 32);
        const matchupSummary = String(resolveFullTeamMatchupSummary(metadata, deepTraceText) || '').slice(0, 180);
        const frameCount = Math.max(0, Math.min(20000, Number(metadata.frameCount) || 0));

        // Verify whether the uploader owns this screenName before allowing overwrite of any existing replay
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          metadata
        );
        const callerDevHash = String(
          metadata.deviceHash || metadata.deviceId || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const devChk = env.TELEMETRY_KV
          ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
          : { ownedByCaller: false };
        const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
        const isVerifiedUploader = Boolean(ownerAuth.isOwner || isDeviceProvenOwner);
        const indexObj = env.TELEMETRY_KV
          ? await loadUserReplayIndex(env.TELEMETRY_KV, screenName)
          : { items: [] };
        const existingItem = (indexObj.items || []).find((i) => i.battleId === rawBattleId);
        const canUpdateExisting = Boolean(existingItem && isVerifiedUploader);
        const battleId =
          existingItem && !canUpdateExisting
            ? `${rawBattleId}_${randomCharsFromAlphabet(4, 'abcdefghjkmnpqrstuvwxyz23456789')}`
            : rawBattleId;

        const videoKey = `recordings/${screenName}/${battleId}_video.mp4`;
        const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
        const videoByteLen = hasVideo ? videoBytes.byteLength : 0;
        const isManual = isManuallyFlaggedBattle(metadata, deepTraceText);
        const userIssueNoteClean = extractUserIssueDescription(metadata, deepTraceText);
        const uploadReasonClean = String(metadata.uploadReason || '').trim().slice(0, 120);
        const tierSummary = await resolveUserPaidTierSummary(env.TELEMETRY_KV, screenName);
        const resolvedUserTier = tierSummary.tier;

        const storeMeta = {
          screenName,
          battleId,
          appVersion,
          versionCode: String(versionCode),
          league,
          result,
          frameCount: String(frameCount),
          uploadedAt: now.toISOString(),
          manuallyFlagged: String(isManual && userIssueNoteClean.length > 0),
          userIssueNote: userIssueNoteClean,
          uploadReason: uploadReasonClean,
          userTier: resolvedUserTier,
        };

        if (hasTrace) {
          await store.put(traceKey, deepTraceText.trim() + '\n', {
            contentType: 'application/x-ndjson',
            metadata: storeMeta,
          });
        }

        if (hasVideo) {
          await store.put(videoKey, videoBytes, {
            contentType: 'video/mp4',
            metadata: storeMeta,
          });
        }

        // Only send diagnostic videos to the Telegram chat when explicitly flagged by the user WITH an issue description
        const isFlaggedWithIssueDescription = isManual && userIssueNoteClean.length > 0;
        let diagShareId = '';
        let diagWatchOverlayUrl = '';

        // Automatically mirror DVR uploads into the Cloud R2 Replay Vault (`replays/<screenName>/...` + `replay_index/<screenName>`)
        // for active Legend Pro / VIP / Comp Cloud-DVR users (especially when queued DVR bundles are retried via `/v1/dvr`).
        const hasVaultMirrorAccess =
          (resolvedUserTier === 'pro' ||
            resolvedUserTier === 'vip' ||
            (resolvedUserTier === 'comp' && Number(tierSummary.maxRollingBattles || 0) > 0)) &&
          isVerifiedUploader;
        if (hasVideo && env.TELEMETRY_KV && (isFlaggedWithIssueDescription || (hasVaultMirrorAccess && env.REPLAY_BUCKET))) {
          try {
            diagShareId =
              canUpdateExisting && existingItem && existingItem.shareId
                ? existingItem.shareId
                : generateShareId();
            diagWatchOverlayUrl = `${url.origin}/watch/${diagShareId}`;

            let r2VideoKey = videoKey;
            let r2TraceKey = hasTrace ? traceKey : null;
            if (env.REPLAY_BUCKET) {
              const r2Prefix =
                isVerifiedUploader || hasVaultMirrorAccess
                  ? `replays/${screenName}`
                  : `recordings/${screenName}`;
              r2VideoKey = `${r2Prefix}/${battleId}_video.mp4`;
              await env.REPLAY_BUCKET.put(r2VideoKey, videoBytes, {
                httpMetadata: { contentType: 'video/mp4' },
                customMetadata: { screenName, battleId, shareId: diagShareId },
              });
              if (hasTrace) {
                r2TraceKey = `${r2Prefix}/${battleId}_deep_trace.jsonl`;
                await env.REPLAY_BUCKET.put(r2TraceKey, deepTraceText.trim() + '\n', {
                  httpMetadata: { contentType: 'application/x-ndjson' },
                  customMetadata: { screenName, battleId, shareId: diagShareId },
                });
              }
            }

            const traceByteLen = hasTrace ? new TextEncoder().encode(deepTraceText).byteLength : 0;
            const diagShareRecord = {
              battleId,
              shareId: diagShareId,
              screenName,
              videoKey: r2VideoKey,
              fallbackKvVideoKey: videoKey,
              traceKey: r2TraceKey,
              fallbackKvTraceKey: hasTrace ? traceKey : null,
              videoBytes: videoByteLen,
              traceBytes: traceByteLen,
              totalBytes: videoByteLen + traceByteLen,
              league,
              result,
              matchupSummary,
              frameCount,
              durationSec: Math.max(1, Math.round(frameCount / 10)),
              appVersion,
              userIssueNote: userIssueNoteClean,
              userTier: resolvedUserTier,
              userTierBadge: tierSummary.badge,
              isPinned: canUpdateExisting ? Boolean(existingItem && existingItem.isPinned) : false,
              isPublic: canUpdateExisting ? Boolean(existingItem && existingItem.isPublic) : false,
              hideNames: canUpdateExisting ? Boolean(existingItem && existingItem.hideNames) : false,
              createdAt:
                canUpdateExisting && existingItem && existingItem.createdAt
                  ? existingItem.createdAt
                  : now.toISOString(),
              uploadedAt: now.toISOString(),
              updatedAt: now.toISOString(),
            };
            await env.TELEMETRY_KV.put(`share_lookup/${diagShareId}`, JSON.stringify(diagShareRecord));

            if (hasVaultMirrorAccess && env.REPLAY_BUCKET && !existingItem) {
              indexObj.items = [
                diagShareRecord,
                ...(indexObj.items || []).filter((i) => i.battleId !== battleId),
              ];
              const licInfoForQuota = ownerAuth.licenseInfo || {
                ...TIER_PRESETS[resolvedUserTier],
                tier: resolvedUserTier,
                active: true,
              };
              await enforceUserReplayQuota(
                env,
                env.TELEMETRY_KV,
                screenName,
                licInfoForQuota,
                indexObj
              );
              await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
            }
          } catch (e) {
            console.error('Diag/Vault share link creation error:', e);
          }
        }

        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                m.totalDvrRecordings = (m.totalDvrRecordings || 0) + 1;
                if (!m.users) m.users = {};
                const u = m.users[screenName] || {
                  screenName,
                  batches: 0,
                  records: 0,
                  dvrCount: 0,
                  lastAppVersion: appVersion,
                  lastSeenAt: now.toISOString(),
                };
                u.dvrCount = (u.dvrCount || 0) + 1;
                u.lastAppVersion = appVersion;
                u.lastSeenAt = now.toISOString();
                u.tier = resolvedUserTier;
                m.users[screenName] = u;

                if (!Array.isArray(m.recentDvr)) m.recentDvr = [];
                const existingIdx = m.recentDvr.findIndex(
                  (d) => d && d.battleId === battleId && d.screenName === screenName
                );
                const dvrEntry = {
                  battleId,
                  screenName,
                  userTier: resolvedUserTier,
                  shareId: diagShareId || (existingIdx >= 0 ? m.recentDvr[existingIdx].shareId || '' : ''),
                  watchUrl: diagWatchOverlayUrl || (existingIdx >= 0 ? m.recentDvr[existingIdx].watchUrl || '' : ''),
                  videoKey: hasVideo ? videoKey : (existingIdx >= 0 ? m.recentDvr[existingIdx].videoKey : null),
                  traceKey: hasTrace ? traceKey : (existingIdx >= 0 ? m.recentDvr[existingIdx].traceKey : null),
                  videoBytes: videoByteLen || (existingIdx >= 0 ? m.recentDvr[existingIdx].videoBytes : 0),
                  frameCount: frameCount || (existingIdx >= 0 ? m.recentDvr[existingIdx].frameCount : 0),
                  appVersion,
                  versionCode,
                  league,
                  result,
                  matchupSummary,
                  uploadedAt: now.toISOString(),
                  manuallyFlagged: isFlaggedWithIssueDescription || (existingIdx >= 0 && Boolean(m.recentDvr[existingIdx].manuallyFlagged)),
                  userIssueNote: userIssueNoteClean || (existingIdx >= 0 ? m.recentDvr[existingIdx].userIssueNote || '' : ''),
                  uploadReason: uploadReasonClean || (existingIdx >= 0 ? m.recentDvr[existingIdx].uploadReason || '' : ''),
                };
                if (existingIdx >= 0) {
                  m.recentDvr.splice(existingIdx, 1);
                }
                m.recentDvr.unshift(dvrEntry);
                if (m.recentDvr.length > 250) m.recentDvr.length = 250;
              });
            } catch (e) {
              console.error('Manifest update error:', e);
            }

            // Strictly only send to Telegram diagnostic chat when user-flagged WITH an issue description
            const shouldSendTelegramVideo =
              isFlaggedWithIssueDescription && hasVideo && videoByteLen <= 48 * 1024 * 1024;

            if (shouldSendTelegramVideo) {
              try {
                const caption =
                  `🚩 <b>SilphScope Flagged Diagnostic DVR</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  `💳 <b>Paid Tier:</b> <b>${escapeHtml(tierSummary.badge)}</b>\n` +
                  `📝 <b>Issue Description:</b> <b>${escapeHtml(userIssueNoteClean)}</b>\n` +
                  (diagWatchOverlayUrl
                    ? `▶️ <b>Watch Video + HUD Overlay:</b>\n${escapeHtml(diagWatchOverlayUrl)}\n`
                    : '') +
                  `🏆 <b>League:</b> ${escapeHtml(league)} (${escapeHtml(result)})\n` +
                  (matchupSummary ? `⚔️ <b>Matchup:</b> ${escapeHtml(matchupSummary)}\n` : '') +
                  `🎞️ <b>Frames:</b> ${frameCount} | <b>Size:</b> ${(videoByteLen / (1024 * 1024)).toFixed(2)} MB\n` +
                  `📱 <b>App:</b> <code>v${escapeHtml(appVersion)} (${versionCode})</code>\n` +
                  `🆔 <code>${escapeHtml(battleId)}</code>`;

                await sendTelegramVideo(env, videoBytes, `${screenName}_${battleId}.mp4`, caption);
              } catch (e) {
                console.error('Telegram video send error:', e);
              }
            } else if (hasVideo) {
              console.log(
                `Skipping Telegram video for battle ${battleId}: requires user flag + issue description (isManual=${isManual}, noteLen=${userIssueNoteClean.length}).`
              );
            }
          })()
        );

        return jsonResponse({
          ok: true,
          screenName,
          battleId,
          videoKey: hasVideo ? videoKey : null,
          traceKey: hasTrace ? traceKey : null,
          videoBytes: videoByteLen,
          manuallyFlagged: isManual,
        });
      } catch (err) {
        console.error('POST /v1/dvr error:', err);
        return jsonResponse(
          {
            ok: false,
            error: 'Internal server error processing DVR bundle.',
          },
          500
        );
      }
    }

    // 4a-bis. Flag or Update an Issue Report on an Existing DVR / Battle (`POST /v1/dvr/flag`)
    if (request.method === 'POST' && path === '/v1/dvr/flag') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const rawTargetId = sanitizeId(body.battleId || '', '');
      const rawShareId = sanitizeId(body.shareId || '', '');
      if (!rawTargetId && !rawShareId) {
        return jsonResponse({ ok: false, error: 'Missing battleId or shareId' }, 400, request, true);
      }

      const cleanIssueNote = String(body.userIssueNote || body.issueNote || '')
        .trim()
        .slice(0, 600);
      if (!cleanIssueNote) {
        return jsonResponse({ ok: false, error: 'Please provide a brief issue description (userIssueNote).' }, 400, request, true);
      }

      let lookupItem = null;
      if (rawShareId && env.TELEMETRY_KV) {
        try {
          const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${rawShareId}`, { type: 'text' });
          if (rawLookup) lookupItem = JSON.parse(rawLookup);
        } catch (_) {}
      }

      const rawBodyScreen = String(body.screenName || '').trim();
      const preferredFlagScreen =
        rawBodyScreen && rawBodyScreen.toLowerCase() !== 'trainer'
          ? rawBodyScreen
          : (lookupItem && lookupItem.screenName) || auth.screenName || rawBodyScreen || '';
      let screenName = sanitizeScreenName(preferredFlagScreen);
      if (!screenName) {
        return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const devChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { ownedByCaller: false };
      const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
      if (!ownerAuth.isOwner && !isDeviceProvenOwner && !verifyAdminAuth(request, env).ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'Sign in to your Replay Vault (or flag from your SilphScope app/web session) to report an issue on this battle.',
          },
          403,
          request,
          true
        );
      }

      if (ownerAuth.screenName) {
        screenName = ownerAuth.screenName;
      }

      const battleId = rawTargetId || (lookupItem && lookupItem.battleId) || `web_${Date.now()}`;
      const league = cleanDvrLeagueName(body.league || (lookupItem && lookupItem.league) || 'GBL').slice(0, 48);
      const result = String(body.result || (lookupItem && lookupItem.result) || '').slice(0, 16);
      const matchupSummary = String(body.matchupSummary || (lookupItem && lookupItem.matchupSummary) || '').slice(0, 140);
      const nowIso = new Date().toISOString();

      try {
        const applyFlagToTraceText = (txt) => {
          if (!txt || typeof txt !== 'string') return txt;
          const nlIdx = txt.indexOf('\n');
          const firstLine = (nlIdx >= 0 ? txt.slice(0, nlIdx) : txt).trim();
          if (!firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) return txt;
          try {
            const headerObj = JSON.parse(firstLine);
            headerObj.manuallyFlagged = true;
            headerObj.wasExplicitlyFlagged = true;
            headerObj.userIssueNote = cleanIssueNote;
            headerObj.uploadReason = 'Manual Web/App Issue Report';
            if (!headerObj.battleSummary || typeof headerObj.battleSummary !== 'object') {
              headerObj.battleSummary = {};
            }
            const bs = headerObj.battleSummary;
            if (!Array.isArray(bs.anomalies)) bs.anomalies = [];
            bs.anomalies = bs.anomalies.filter(
              (a) => a && a.type !== 'USER_MANUAL_ISSUE_REPORT' && a.code !== 'USER_MANUAL_ISSUE_REPORT'
            );
            bs.anomalies.unshift({
              type: 'USER_MANUAL_ISSUE_REPORT',
              code: 'USER_MANUAL_ISSUE_REPORT',
              severity: 'HIGH',
              detail: `User reported issue: ${cleanIssueNote}`,
              userIssueNote: cleanIssueNote,
            });
            bs.anomalyCount = bs.anomalies.length;
            bs.hasHighSeverityAnomaly = true;
            const rest = nlIdx >= 0 ? txt.slice(nlIdx) : '\n';
            return JSON.stringify(headerObj) + rest;
          } catch (_) {
            return txt;
          }
        };

        let updatedTrace = false;
        if (battleId) {
          const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
          const existingTrace = await store.getText(traceKey);
          if (existingTrace !== null) {
            const flaggedTrace = applyFlagToTraceText(existingTrace);
            await store.put(traceKey, flaggedTrace, {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'true',
                userIssueNote: cleanIssueNote,
                uploadReason: 'Manual Web/App Issue Report',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          } else {
            // Create a synthetic summary header trace if none existed yet (e.g. web-only battle log flag)
            const synthHeader = {
              recordType: 'BATTLE_DVR_SUMMARY_HEADER',
              battleId,
              screenName,
              league,
              result,
              matchupSummary,
              manuallyFlagged: true,
              wasExplicitlyFlagged: true,
              userIssueNote: cleanIssueNote,
              uploadReason: 'Manual Web/App Issue Report',
              uploadedAt: nowIso,
              battleSummary: {
                anomalyCount: 1,
                hasHighSeverityAnomaly: true,
                anomalies: [
                  {
                    type: 'USER_MANUAL_ISSUE_REPORT',
                    code: 'USER_MANUAL_ISSUE_REPORT',
                    severity: 'HIGH',
                    detail: `User reported issue: ${cleanIssueNote}`,
                    userIssueNote: cleanIssueNote,
                  },
                ],
              },
            };
            await store.put(traceKey, JSON.stringify(synthHeader) + '\n', {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'true',
                userIssueNote: cleanIssueNote,
                uploadReason: 'Manual Web/App Issue Report',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          }

          if (env.REPLAY_BUCKET) {
            for (const r2Key of [
              `replays/${screenName}/${battleId}_deep_trace.jsonl`,
              `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
            ]) {
              try {
                const r2Obj = await env.REPLAY_BUCKET.get(r2Key);
                if (r2Obj) {
                  const r2Txt = await r2Obj.text();
                  const flaggedR2 = applyFlagToTraceText(r2Txt);
                  await env.REPLAY_BUCKET.put(r2Key, flaggedR2, {
                    httpMetadata: { contentType: 'application/x-ndjson' },
                    customMetadata: {
                      ...(r2Obj.customMetadata || {}),
                      screenName,
                      battleId,
                      manuallyFlagged: 'true',
                      userIssueNote: cleanIssueNote,
                    },
                  });
                }
              } catch (_) {}
            }
          }
        }

        let resolvedShareId = rawShareId || (lookupItem && lookupItem.shareId) || '';
        if (env.TELEMETRY_KV) {
          const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
          let indexChanged = false;
          for (const it of indexObj.items || []) {
            if ((battleId && it.battleId === battleId) || (rawShareId && it.shareId === rawShareId)) {
              it.userIssueNote = cleanIssueNote;
              it.manuallyFlagged = true;
              it.updatedAt = nowIso;
              if (!resolvedShareId && it.shareId) resolvedShareId = it.shareId;
              indexChanged = true;
            }
          }
          if (indexChanged) {
            await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
          }
          if (resolvedShareId) {
            try {
              const rawShare = await env.TELEMETRY_KV.get(`share_lookup/${resolvedShareId}`, { type: 'text' });
              if (rawShare) {
                const shareObj = JSON.parse(rawShare);
                shareObj.userIssueNote = cleanIssueNote;
                shareObj.manuallyFlagged = true;
                shareObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`share_lookup/${resolvedShareId}`, JSON.stringify(shareObj));
              }
            } catch (_) {}
          }
        }

        const watchUrl = resolvedShareId ? `https://dvr.silphscopepvp.com/watch/${resolvedShareId}` : '';
        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                if (!Array.isArray(m.recentDvr)) m.recentDvr = [];
                let found = false;
                for (const d of m.recentDvr) {
                  if (
                    d &&
                    ((battleId && d.battleId === battleId && d.screenName === screenName) ||
                      (resolvedShareId && d.shareId === resolvedShareId))
                  ) {
                    d.manuallyFlagged = true;
                    d.userIssueNote = cleanIssueNote;
                    d.uploadReason = 'Manual Web/App Issue Report';
                    found = true;
                  }
                }
                if (!found) {
                  m.recentDvr.unshift({
                    battleId,
                    screenName,
                    shareId: resolvedShareId,
                    watchUrl,
                    traceKey: `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
                    league,
                    result,
                    matchupSummary,
                    uploadedAt: nowIso,
                    manuallyFlagged: true,
                    userIssueNote: cleanIssueNote,
                    uploadReason: 'Manual Web/App Issue Report',
                  });
                  if (m.recentDvr.length > 250) m.recentDvr.length = 250;
                }
              });
            } catch (e) {
              console.error('Manifest flag update error:', e);
            }
            try {
              await sendTelegramMessage(
                env,
                `🚩 <b>SilphScope Issue Report Flagged (Web/Vault)</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  `📝 <b>Issue Description:</b> <b>${escapeHtml(cleanIssueNote)}</b>\n` +
                  (watchUrl ? `▶️ <b>Watch Video + HUD Overlay:</b>\n${escapeHtml(watchUrl)}\n` : '') +
                  (league ? `🏆 <b>League:</b> ${escapeHtml(league)} ${result ? `(${escapeHtml(result)})` : ''}\n` : '') +
                  (matchupSummary ? `⚔️ <b>Matchup:</b> ${escapeHtml(matchupSummary)}\n` : '') +
                  `🆔 <b>Battle:</b> <code>${escapeHtml(battleId)}</code>`
              );
            } catch (_) {}
          })()
        );

        return jsonResponse(
          {
            ok: true,
            flagged: true,
            screenName,
            battleId,
            shareId: resolvedShareId,
            userIssueNote: cleanIssueNote,
            updatedTrace,
          },
          200,
          request,
          true
        );
      } catch (err) {
        console.error('POST /v1/dvr/flag error:', err);
        return jsonResponse(
          { ok: false, error: 'Failed to flag DVR issue report.' },
          500,
          request,
          true
        );
      }
    }

    // 4b. Unflag / Retract an Inadvertently Sent DVR Issue Report (`POST /v1/dvr/unflag`)
    if (request.method === 'POST' && path === '/v1/dvr/unflag') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const rawTargetId = sanitizeId(body.battleId || '', '');
      const rawShareId = sanitizeId(body.shareId || '', '');
      if (!rawTargetId && !rawShareId) {
        return jsonResponse({ ok: false, error: 'Missing battleId or shareId' }, 400, request, true);
      }

      let lookupItem = null;
      if (rawShareId && env.TELEMETRY_KV) {
        try {
          const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${rawShareId}`, { type: 'text' });
          if (rawLookup) lookupItem = JSON.parse(rawLookup);
        } catch (_) {}
      }

      const rawBodyScreen = String(body.screenName || '').trim();
      const preferredFlagScreen =
        rawBodyScreen && rawBodyScreen.toLowerCase() !== 'trainer'
          ? rawBodyScreen
          : (lookupItem && lookupItem.screenName) || auth.screenName || rawBodyScreen || '';
      let screenName = sanitizeScreenName(preferredFlagScreen);
      if (!screenName) {
        return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const devChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { ownedByCaller: false };
      const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
      if (!ownerAuth.isOwner && !isDeviceProvenOwner && !verifyAdminAuth(request, env).ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'Sign in to your Replay Vault (or unflag from your SilphScope Android app) to retract this issue report.',
          },
          403,
          request,
          true
        );
      }

      if (ownerAuth.screenName) {
        screenName = ownerAuth.screenName;
      }

      const battleId = rawTargetId || (lookupItem && lookupItem.battleId) || '';
      const nowIso = new Date().toISOString();

      try {
        // Helper to strip manual flag & USER_MANUAL_ISSUE_REPORT anomaly from Line 0 of deep_trace.jsonl
        const stripFlagFromTraceText = (txt) => {
          if (!txt || typeof txt !== 'string') return txt;
          const nlIdx = txt.indexOf('\n');
          const firstLine = (nlIdx >= 0 ? txt.slice(0, nlIdx) : txt).trim();
          if (!firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) return txt;
          try {
            const headerObj = JSON.parse(firstLine);
            headerObj.manuallyFlagged = false;
            headerObj.wasExplicitlyFlagged = false;
            headerObj.userIssueNote = '';
            headerObj.uploadReason = 'Unflagged by User';
            if (headerObj.battleSummary && typeof headerObj.battleSummary === 'object') {
              const bs = headerObj.battleSummary;
              if (Array.isArray(bs.anomalies)) {
                bs.anomalies = bs.anomalies.filter(
                  (a) => a && a.type !== 'USER_MANUAL_ISSUE_REPORT' && a.code !== 'USER_MANUAL_ISSUE_REPORT'
                );
                bs.anomalyCount = bs.anomalies.length;
                bs.hasHighSeverityAnomaly = bs.anomalies.some((a) => a && a.severity === 'HIGH');
              }
            }
            const rest = nlIdx >= 0 ? txt.slice(nlIdx) : '\n';
            return JSON.stringify(headerObj) + rest;
          } catch (_) {
            return txt;
          }
        };

        let updatedTrace = false;
        if (battleId) {
          const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
          const existingTrace = await store.getText(traceKey);
          if (existingTrace !== null) {
            const cleanedTrace = stripFlagFromTraceText(existingTrace);
            await store.put(traceKey, cleanedTrace, {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'false',
                userIssueNote: '',
                uploadReason: 'Unflagged by User',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          }

          if (env.REPLAY_BUCKET) {
            for (const r2Key of [
              `replays/${screenName}/${battleId}_deep_trace.jsonl`,
              `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
            ]) {
              try {
                const r2Obj = await env.REPLAY_BUCKET.get(r2Key);
                if (r2Obj) {
                  const r2Txt = await r2Obj.text();
                  const cleanedR2 = stripFlagFromTraceText(r2Txt);
                  await env.REPLAY_BUCKET.put(r2Key, cleanedR2, {
                    httpMetadata: { contentType: 'application/x-ndjson' },
                    customMetadata: {
                      ...(r2Obj.customMetadata || {}),
                      screenName,
                      battleId,
                      manuallyFlagged: 'false',
                      userIssueNote: '',
                    },
                  });
                }
              } catch (_) {}
            }
          }
        }

        let resolvedShareId = rawShareId || (lookupItem && lookupItem.shareId) || '';
        if (env.TELEMETRY_KV) {
          const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
          let indexChanged = false;
          for (const it of indexObj.items || []) {
            if ((battleId && it.battleId === battleId) || (rawShareId && it.shareId === rawShareId)) {
              it.userIssueNote = '';
              it.manuallyFlagged = false;
              it.updatedAt = nowIso;
              if (!resolvedShareId && it.shareId) resolvedShareId = it.shareId;
              indexChanged = true;
            }
          }
          if (indexChanged) {
            await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
          }
          if (resolvedShareId) {
            try {
              const rawShare = await env.TELEMETRY_KV.get(`share_lookup/${resolvedShareId}`, { type: 'text' });
              if (rawShare) {
                const shareObj = JSON.parse(rawShare);
                shareObj.userIssueNote = '';
                shareObj.manuallyFlagged = false;
                shareObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`share_lookup/${resolvedShareId}`, JSON.stringify(shareObj));
              }
            } catch (_) {}
          }
        }

        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                if (!Array.isArray(m.recentDvr)) return;
                for (const d of m.recentDvr) {
                  if (
                    d &&
                    ((battleId && d.battleId === battleId && d.screenName === screenName) ||
                      (resolvedShareId && d.shareId === resolvedShareId))
                  ) {
                    d.manuallyFlagged = false;
                    d.userIssueNote = '';
                    d.uploadReason = 'Unflagged by User';
                  }
                }
              });
            } catch (e) {
              console.error('Manifest unflag update error:', e);
            }
            try {
              await sendTelegramMessage(
                env,
                `⚪ <b>Issue Report Unflagged (Retracted by Trainer)</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  (battleId ? `🆔 <b>Battle:</b> <code>${escapeHtml(battleId)}</code>\n` : '') +
                  `📝 <i>User unflagged this report as sent inadvertently.</i>`
              );
            } catch (_) {}
          })()
        );

        return jsonResponse(
          {
            ok: true,
            unflagged: true,
            screenName,
            battleId,
            shareId: resolvedShareId,
            updatedTrace,
          },
          200,
          request,
          true
        );
      } catch (err) {
        console.error('POST /v1/dvr/unflag error:', err);
        return jsonResponse(
          { ok: false, error: 'Failed to unflag DVR issue report.' },
          500,
          request,
          true
        );
      }
    }

    // 5. License / Unlock Key Verification & Multi-Device Sync (`POST /v1/license/verify`)
    if (request.method === 'POST' && path === '/v1/license/verify') {
      const auth = await verifyClientAuth(request, env, false, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
      const { screenName } = auth;

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'license_verify',
        `${getClientIp(request)}_${screenName}`,
        30,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many verification attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const inputKey = String(
        body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || ''
      ).trim();
      const ghToken = String(
        body.githubToken || request.headers.get('X-GitHub-Token') || ''
      ).trim();
      let verifiedGhUser = '';
      let verifiedGhId = '';
      let isServerVerifiedGh = false;
      if (ghToken) {
        const ghCheck = await verifyGitHubTokenIdentity(ghToken);
        if (ghCheck.ok) {
          verifiedGhUser = ghCheck.githubUsername;
          verifiedGhId = ghCheck.githubUserId;
          isServerVerifiedGh = true;
        }
      }
      const devHash = String(
        body.deviceHash || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const claimEmail = String(
        body.claimEmail || body.email || request.headers.get('X-Claim-Email') || ''
      ).trim();

      const licenseInfo = await resolveUserLicense(
        env,
        env.TELEMETRY_KV,
        screenName,
        inputKey,
        verifiedGhUser,
        verifiedGhId,
        devHash,
        claimEmail,
        {
          isServerVerifiedGh,
          isOwnerCaller: Boolean(inputKey || isServerVerifiedGh),
        }
      );
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
      const usage = await enforceUserReplayQuota(
        env,
        env.TELEMETRY_KV,
        screenName,
        licenseInfo,
        indexObj
      );
      await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
      const globalStats = await getGlobalR2Stats(env.TELEMETRY_KV);
      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName,
        email: claimEmail,
        deviceHash: devHash,
        githubUserId: verifiedGhId,
      });

      const tokChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, devHash, verifiedGhId)
        : { ownedByCaller: false };
      const canIssueDevToken = Boolean(
        devHash &&
          (tokChk.ownedByCaller ||
            (licenseInfo &&
              licenseInfo.boundDeviceHash &&
              String(licenseInfo.boundDeviceHash).toLowerCase() === devHash.toLowerCase()))
      );
      const deviceIngestToken = canIssueDevToken
        ? await computeDeviceIngestToken(env, devHash, screenName)
        : '';
      return jsonResponse(
        {
          ok: true,
          screenName,
          tier: licenseInfo.tier,
          active: licenseInfo.active,
          everPaid: Boolean(licenseInfo.everPaid),
          signature: licenseInfo.signature || '',
          deviceIngestToken,
          screenNameConflict: Boolean(licenseInfo.screenNameConflict),
          error: licenseInfo.error || null,
          license: licenseInfo,
          limits: licenseInfo,
          usage,
          seasonPromo: {
            ...seasonWindow,
            introPromoEligible: seasonWindow.isDay15Plus && !introUsed,
            introPromoAlreadyUsed: introUsed,
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
          globalR2: {
            usedMb: Number((globalStats.totalBytes / (1024 * 1024)).toFixed(2)),
            maxGb: Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0,
            totalReplays: globalStats.totalReplays,
          },
        },
        200,
        request,
        true
      );
    }

    // 5a-2. Request Emailed 6-Digit License Claim Code (`POST /v1/license/claim/start`)
    if (request.method === 'POST' && path === '/v1/license/claim/start') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const cleanEmail = sanitizeEmailKey(body.email || body.claimEmail || '');
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        return jsonResponse(
          { ok: false, error: 'Please enter the valid checkout email address used for your purchase.' },
          400,
          request,
          true
        );
      }

      if (!String(env.RESEND_API_KEY || '').trim()) {
        return jsonResponse(
          {
            ok: false,
            error:
              'Automated email claim codes are not enabled yet. Copy your Unlock Key from your Stripe checkout confirmation page (Buy Me a Coffee buyers can tap Verify / Claim directly).',
          },
          503,
          request,
          true
        );
      }

      const clientIp = getClientIp(request);
      const rlIp = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_start_ip', clientIp, 8, 900);
      const rlEmail = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_start_email', cleanEmail, 3, 900);
      if (!rlIp.allowed || !rlEmail.allowed) {
        return jsonResponse(
          {
            ok: false,
            error: 'Too many claim code requests. Please wait a few minutes and check your inbox or spam folder.',
          },
          429,
          request,
          true
        );
      }

      const emailMappedKey = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(`email_license/${cleanEmail}`, { type: 'text' })
        : null;
      const lic = emailMappedKey ? await loadLicenseByKey(env.TELEMETRY_KV, emailMappedKey) : null;
      if (lic && !lic.revoked) {
        const code = generateSixDigitClaimCode();
        const hmac = await computeClaimCodeHmac(env, cleanEmail, code);
        const claimKvKey = `claim_code/${cleanEmail}`;
        await env.TELEMETRY_KV.put(
          claimKvKey,
          JSON.stringify({
            hmac,
            key: lic.key,
            attempts: 0,
            maxAttempts: 5,
            createdAt: new Date().toISOString(),
          }),
          { expirationTtl: 900 }
        );
        const sendRes = await sendClaimCodeEmailViaResend(
          env,
          cleanEmail,
          code,
          lic.label || String(lic.tier || 'Membership').toUpperCase()
        );
        if (!sendRes.ok) {
          await env.TELEMETRY_KV.delete(claimKvKey);
          return jsonResponse(
            { ok: false, error: 'Failed to send verification email. Please try again shortly.' },
            502,
            request,
            true
          );
        }
      }

      return jsonResponse(
        {
          ok: true,
          message:
            'If a SilphScope PvP purchase matches that email, a 6-digit claim code has been sent (valid for 15 minutes).',
        },
        200,
        request,
        true
      );
    }

    // 5a-3. Verify Emailed 6-Digit License Claim Code & Activate (`POST /v1/license/claim/confirm`)
    if (request.method === 'POST' && path === '/v1/license/claim/confirm') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const cleanEmail = sanitizeEmailKey(body.email || body.claimEmail || '');
      const cleanCode = String(body.code || body.claimCode || '').trim().replace(/\s+/g, '');
      if (!cleanEmail || !/^\d{6}$/.test(cleanCode)) {
        return jsonResponse(
          { ok: false, error: 'Enter your checkout email and the 6-digit claim code.' },
          400,
          request,
          true
        );
      }

      const clientIp = getClientIp(request);
      const rlIp = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_confirm_ip', clientIp, 15, 900);
      const rlEmail = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_confirm_email', cleanEmail, 8, 900);
      if (!rlIp.allowed || !rlEmail.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many verification attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      const claimKvKey = `claim_code/${cleanEmail}`;
      const rawClaim = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(claimKvKey, { type: 'text' })
        : null;
      let claimObj = null;
      if (rawClaim) {
        try {
          claimObj = JSON.parse(rawClaim);
        } catch (_) {}
      }
      if (!claimObj || !claimObj.hmac || !claimObj.key) {
        return jsonResponse(
          { ok: false, error: 'Invalid or expired claim code. Request a new 6-digit code and try again.' },
          400,
          request,
          true
        );
      }

      const attempts = (Number(claimObj.attempts) || 0) + 1;
      const maxAttempts = Number(claimObj.maxAttempts) || 5;
      const expectedHmac = await computeClaimCodeHmac(env, cleanEmail, cleanCode);
      if (!timingSafeEqualStr(expectedHmac, String(claimObj.hmac || ''))) {
        if (attempts >= maxAttempts) {
          await env.TELEMETRY_KV.delete(claimKvKey);
          return jsonResponse(
            { ok: false, error: 'Too many incorrect code attempts. Request a new 6-digit claim code.' },
            403,
            request,
            true
          );
        }
        claimObj.attempts = attempts;
        await env.TELEMETRY_KV.put(claimKvKey, JSON.stringify(claimObj), { expirationTtl: 900 });
        return jsonResponse(
          { ok: false, error: 'Incorrect 6-digit claim code. Check your email and try again.' },
          403,
          request,
          true
        );
      }

      const preLic = await loadLicenseByKey(env.TELEMETRY_KV, claimObj.key);
      if (!preLic || preLic.revoked) {
        await env.TELEMETRY_KV.delete(claimKvKey);
        return jsonResponse(
          { ok: false, error: 'License record is no longer active.' },
          404,
          request,
          true
        );
      }

      const ghToken = String(
        body.githubToken || request.headers.get('X-GitHub-Token') || ''
      ).trim();
      let verifiedGhUser = '';
      let verifiedGhId = '';
      let isServerVerifiedGh = false;
      if (ghToken) {
        const ghCheck = await verifyGitHubTokenIdentity(ghToken);
        if (ghCheck.ok) {
          verifiedGhUser = ghCheck.githubUsername;
          verifiedGhId = ghCheck.githubUserId;
          isServerVerifiedGh = true;
        }
      }

      const devHash = String(
        body.deviceHash || request.headers.get('X-Device-Hash') || ''
      ).trim();

      let rawReqName = String(body.screenName || auth.screenName || '').trim();
      if (/^(trainer|featured|anonymous)$/i.test(rawReqName)) {
        rawReqName = '';
      }
      let screenName = sanitizeScreenName(rawReqName);
      if (!screenName && preLic.boundScreenName && !preLic.screenNameConflict) {
        screenName = sanitizeScreenName(preLic.boundScreenName);
      }
      if (!screenName) {
        return jsonResponse(
          {
            ok: false,
            error: 'Enter a unique Trainer ID (3-24 characters) first so we can bind your membership.',
          },
          400,
          request,
          true
        );
      }

      if (!preLic.boundScreenName || preLic.screenNameConflict) {
        const preChk = await checkScreenNameRegistration(
          env.TELEMETRY_KV,
          screenName,
          devHash,
          verifiedGhId
        );
        if (!preChk.available) {
          return jsonResponse(
            {
              ok: false,
              screenNameConflict: true,
              error: `Trainer ID '@${screenName}' is already registered by another player. Choose a unique Trainer ID and submit again.`,
            },
            409,
            request,
            true
          );
        }
      }

      await env.TELEMETRY_KV.delete(claimKvKey);

      const licenseInfo = await resolveUserLicense(
        env,
        env.TELEMETRY_KV,
        screenName,
        claimObj.key,
        verifiedGhUser,
        verifiedGhId,
        devHash,
        cleanEmail,
        { isServerVerifiedGh, isOwnerCaller: true, revealFullKey: true }
      );
      if (!licenseInfo.active) {
        return jsonResponse(
          { ok: false, error: licenseInfo.error || 'Could not activate membership.' },
          403,
          request,
          true
        );
      }

      const resolvedUser = licenseInfo.boundScreenName || screenName;
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedUser);
      const usage = await enforceUserReplayQuota(
        env,
        env.TELEMETRY_KV,
        resolvedUser,
        licenseInfo,
        indexObj
      );
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedUser, indexObj);

      const authRec = (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedUser)) || {
        screenName: resolvedUser,
        sessionEpoch: 1,
      };
      const sessionToken = await createVaultSessionToken(
        env,
        resolvedUser,
        licenseInfo.tier || 'free',
        365,
        authRec.sessionEpoch || 1
      );
      const deviceIngestToken =
        devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-')
          ? await computeDeviceIngestToken(env, devHash, resolvedUser)
          : '';

      const claimResp = jsonResponse(
        {
          ok: true,
          isOwner: true,
          authMethod: 'email_claim_code',
          screenName: resolvedUser,
          sessionToken,
          deviceIngestToken,
          tier: licenseInfo.tier || 'free',
          active: Boolean(licenseInfo.active),
          everPaid: Boolean(licenseInfo.everPaid),
          signature: licenseInfo.signature || '',
          license: licenseInfo,
          limits: licenseInfo,
          usage,
          hasPassword: Boolean(authRec && authRec.passwordHash),
        },
        200,
        request,
        true
      );
      if (resolvedUser && sessionToken) {
        appendVaultAuthCookies(claimResp, resolvedUser, sessionToken);
      }
      return claimResp;
    }

    // 5b. Pre-Checkout Unique Screen Name Registration & Dupe Check (`POST /v1/users/register-name`)
    if (request.method === 'POST' && path === '/v1/users/register-name') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'register_name',
        getClientIp(request),
        20,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many registration checks. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const desiredName = sanitizeScreenName(body.screenName || auth.screenName || '');
      const devHash = String(body.deviceHash || request.headers.get('X-Device-Hash') || '').trim();
      const ghToken = String(body.githubToken || request.headers.get('X-GitHub-Token') || '').trim();
      let verifiedGhId = '';
      if (ghToken) {
        const ghCheck = await verifyGitHubTokenIdentity(ghToken);
        if (ghCheck.ok) verifiedGhId = ghCheck.githubUserId;
      }
      const email = String(body.email || '').trim().toLowerCase();

      if (!desiredName || desiredName === 'anonymous' || desiredName.length < 3) {
        return jsonResponse(
          {
            ok: false,
            available: false,
            error: 'Please enter a unique Trainer ID (at least 3 characters, not "anonymous").',
          },
          400,
          request,
          true
        );
      }

      const chk = await checkScreenNameRegistration(
        env.TELEMETRY_KV,
        desiredName,
        devHash,
        verifiedGhId
      );
      if (!chk.available) {
        return jsonResponse(
          {
            ok: true,
            available: false,
            ownedByCaller: false,
            screenName: desiredName,
            error: `Trainer ID '@${desiredName}' is already registered by another player. Please choose a unique Trainer ID before purchasing.`,
          },
          200,
          request,
          true
        );
      }

      const isValidDevToken = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
      if (env.TELEMETRY_KV && (isValidDevToken || verifiedGhId) && (!chk.record || chk.ownedByCaller)) {
        const prevRec = chk.record && typeof chk.record === 'object' ? chk.record : {};
        await env.TELEMETRY_KV.put(
          `registered_user/${desiredName.toLowerCase()}`,
          JSON.stringify({
            ...prevRec,
            screenName: desiredName,
            deviceHash: isValidDevToken ? devHash : prevRec.deviceHash || '',
            githubUserId: verifiedGhId || prevRec.githubUserId || '',
            email: email || prevRec.email || '',
            registeredAt: prevRec.registeredAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })
        );
      }

      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName: desiredName,
        email,
        deviceHash: devHash,
        githubUserId: verifiedGhId,
      });

      const canIssueDevToken = Boolean(isValidDevToken && (!chk.record || chk.ownedByCaller));
      const deviceIngestToken = canIssueDevToken
        ? await computeDeviceIngestToken(env, devHash, desiredName)
        : '';
      return jsonResponse(
        {
          ok: true,
          available: true,
          ownedByCaller: Boolean(chk.ownedByCaller || !chk.record),
          screenName: desiredName,
          deviceIngestToken,
          seasonPromo: {
            ...seasonWindow,
            introPromoEligible: seasonWindow.isDay15Plus && !introUsed,
            introPromoAlreadyUsed: introUsed,
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
        },
        200,
        request,
        true
      );
    }

    // 5c. Dynamic Season Pass / Intro Promo Checkout Quote (`POST /v1/users/checkout-quote`)
    if ((request.method === 'POST' || request.method === 'GET') && path === '/v1/users/checkout-quote') {
      let body = {};
      if (request.method === 'POST') {
        try {
          body = await request.json();
        } catch (_) {}
      }
      const screenName = sanitizeScreenName(
        body.screenName || url.searchParams.get('screenName') || request.headers.get('X-Trainer-Screen-Name') || ''
      );
      const email = String(body.email || url.searchParams.get('email') || '').trim().toLowerCase();
      const devHash = String(body.deviceHash || url.searchParams.get('deviceHash') || '').trim();
      const ghId = String(body.githubUserId || url.searchParams.get('githubUserId') || '').trim();

      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName,
        email,
        deviceHash: devHash,
        githubUserId: ghId,
      });
      const introEligible = seasonWindow.isDay15Plus && !introUsed;

      return jsonResponse(
        {
          ok: true,
          screenName,
          seasonWindow,
          introPromoEligible: introEligible,
          introPromoAlreadyUsed: introUsed,
          recommendedLinks: {
            supporter: {
              priceUsd: 2,
              label: 'Lifetime Supporter ($2 One-Time • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip + Unlimited Full % + Common Leads + S–D Timing + 25 Local Videos (+5 ⭐) + Core 3 Leagues + Lifetime Logs)',
              stripeUrl: `${STRIPE_PAYMENT_LINKS.supporter}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: BMC_LINKS.supporter,
            },
            pro: {
              priceUsd: introEligible ? 3 : 6,
              isIntroPromo: introEligible,
              label: introEligible
                ? `Legend Pro First-Season Intro Promo ($3 for Remainder of GBL Season • ${seasonWindow.daysRemaining}d left • 15 FPS DVR + 50 Cloud Replays + Shield HUD)`
                : 'Legend Pro 90-Day GBL Season Pass ($6 / Season • 15 FPS DVR + 50 Cloud Replays + Shield HUD)',
              stripeUrl: `${introEligible ? STRIPE_PAYMENT_LINKS.pro_intro : STRIPE_PAYMENT_LINKS.pro_season}?client_reference_id=${encodeURIComponent(screenName)}`,
              stripeMonthlyUrl: `${STRIPE_PAYMENT_LINKS.pro_monthly}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: introEligible ? BMC_LINKS.membership : BMC_LINKS.pro_season,
            },
            vip: {
              priceUsd: introEligible ? 5 : 10,
              isIntroPromo: introEligible,
              label: introEligible
                ? `VIP / Coach First-Season Intro Promo ($5 for Remainder of GBL Season • ${seasonWindow.daysRemaining}d left • 30 FPS Smooth DVR + 150 Cloud Replays)`
                : 'VIP / Coach 90-Day GBL Season Pass ($10 / Season • 30 FPS Smooth DVR + 150 Cloud Replays)',
              stripeUrl: `${introEligible ? STRIPE_PAYMENT_LINKS.vip_intro : STRIPE_PAYMENT_LINKS.vip_season}?client_reference_id=${encodeURIComponent(screenName)}`,
              stripeMonthlyUrl: `${STRIPE_PAYMENT_LINKS.vip_monthly}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: introEligible ? BMC_LINKS.membership : BMC_LINKS.vip_season,
            },
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
        },
        200,
        request,
        true
      );
    }

    // 6. Buy Me a Coffee & Stripe Automated Key Webhooks (`POST /v1/webhooks/bmc` & `POST /v1/webhooks/stripe`)
    if (request.method === 'POST' && (path === '/v1/webhooks/bmc' || path === '/v1/webhooks/stripe')) {
      const isStripe = path === '/v1/webhooks/stripe';
      const rawBody = await request.text();

      const adminOverride = verifyAdminAuth(request, env).ok;
      if (!adminOverride) {
        const sigCheck = isStripe
          ? await verifyStripeWebhookSignature(request, rawBody, env)
          : await verifyBmcWebhookSignature(request, rawBody, env);
        if (!sigCheck.ok) {
          return jsonResponse({ ok: false, error: sigCheck.error }, 401);
        }
      }

      let body = {};
      try {
        body = JSON.parse(rawBody);
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
      }

      // Deduplicate webhook deliveries by provider event ID
      const rawEventId = String(
        body.id || body.event_id || (body.data && body.data.id) || ''
      ).trim();
      const eventId = rawEventId ? sanitizeId(rawEventId, '') : '';
      const dedupKey = eventId
        ? `webhook_event/${isStripe ? 'stripe' : 'bmc'}/${eventId}`
        : '';
      if (dedupKey && env.TELEMETRY_KV) {
        const alreadyProcessed = await env.TELEMETRY_KV.get(dedupKey, { type: 'text' });
        if (alreadyProcessed) {
          return jsonResponse({ ok: true, deduplicated: true, eventId });
        }
      }

      let amount = 0;
      let levelName = '';
      let supporterName = 'Trainer';
      let supporterEmail = '';
      let supportNote = '';
      let rawScreenNameCandidate = '';
      let isWebhookRenewalEvent = false;
      let stripeSessionId = '';

      if (isStripe) {
        const eventType = String(body.type || '');
        if (
          eventType &&
          !eventType.includes('checkout.session.completed') &&
          !eventType.includes('invoice.paid')
        ) {
          return jsonResponse({ ok: true, ignored: true, eventType });
        }
        const obj = (body.data && body.data.object) || body || {};
        if (
          eventType.includes('checkout.session.completed') &&
          typeof obj.id === 'string' &&
          /^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(obj.id.trim())
        ) {
          stripeSessionId = obj.id.trim();
        }
        if (
          eventType.includes('invoice.paid') ||
          String(obj.billing_reason || '').toLowerCase().includes('subscription_cycle') ||
          String(obj.billing_reason || '').toLowerCase().includes('subscription_update')
        ) {
          isWebhookRenewalEvent = true;
        }
        amount = Number(obj.amount_total ?? obj.amount_paid ?? 0) / 100;
        supporterEmail = String(
          (obj.customer_details && obj.customer_details.email) || obj.customer_email || ''
        )
          .trim()
          .toLowerCase();
        supporterName = String(
          (obj.customer_details && obj.customer_details.name) || supporterEmail || 'Stripe Supporter'
        ).trim();
        const customFields = Array.isArray(obj.custom_fields) ? obj.custom_fields : [];
        for (const cf of customFields) {
          const val = cf && cf.text && cf.text.value ? String(cf.text.value).trim() : '';
          if (val) {
            rawScreenNameCandidate = val;
            break;
          }
        }
        if (!rawScreenNameCandidate && obj.client_reference_id) {
          rawScreenNameCandidate = String(obj.client_reference_id).trim();
        }
        levelName = String((obj.metadata && obj.metadata.tier) || '').toLowerCase();
        supportNote = `Stripe ${eventType || 'checkout'} ($${amount.toFixed(2)})`;
      } else {
        const eventType = String(body.type || body.event || '').toLowerCase();
        if (
          eventType.includes('renew') ||
          eventType.includes('recurring') ||
          eventType.includes('subscription_payment')
        ) {
          isWebhookRenewalEvent = true;
        }
        const data = body.data || body || {};
        amount = Number(data.amount || data.support_coffee_price || 0);
        levelName = String(data.membership_level_name || data.title || data.extra_title || '').toLowerCase();
        supporterName = String(data.supporter_name || data.payer_name || 'Supporter').trim();
        supporterEmail = String(data.supporter_email || data.payer_email || '').trim().toLowerCase();
        supportNote = String(data.support_note || data.message || '').trim();
        const idMatch = supportNote.match(/(?:trainer|id|user|name|@)\s*[:=-]?\s*([A-Za-z0-9_.-]{3,36})/i);
        if (idMatch && idMatch[1]) {
          rawScreenNameCandidate = idMatch[1];
        } else if (/^[A-Za-z0-9_.-]{3,28}$/.test(supportNote)) {
          rawScreenNameCandidate = supportNote;
        } else if (supporterName && /^[A-Za-z0-9_.-]{3,28}$/.test(supporterName)) {
          rawScreenNameCandidate = supporterName;
        }
      }

      const boundScreenName = rawScreenNameCandidate ? sanitizeScreenName(rawScreenNameCandidate) : '';
      const seasonWindow = getActiveGblSeasonWindow();
      const alreadyUsedPromo = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName: boundScreenName,
        email: supporterEmail,
      });

      let tier = 'supporter';
      let isSeasonPass = false;
      let isIntroPromo = false;

      if (levelName.includes('vip') || levelName.includes('coach')) {
        tier = 'vip';
        if (amount >= 8.5 || levelName.includes('season')) {
          isSeasonPass = true;
        } else if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (
        levelName.includes('pro') ||
        levelName.includes('legend') ||
        levelName.includes('season')
      ) {
        tier = 'pro';
        if (amount >= 5.5 || levelName.includes('season')) {
          isSeasonPass = true;
        } else if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (amount >= 8.5) {
        tier = 'vip';
        isSeasonPass = true;
      } else if (amount >= 5.5) {
        tier = 'pro';
        isSeasonPass = true;
      } else if (amount >= 4.5) {
        tier = 'vip';
        if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (amount >= 2.8) {
        tier = 'pro';
        if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else {
        tier = 'supporter';
      }

      const preset = TIER_PRESETS[tier] || TIER_PRESETS.supporter;
      const newKey = generateUnlockKey(tier);
      const now = new Date();
      let expiresAt = null;
      if (tier === 'supporter') {
        expiresAt = null; // Lifetime Supporter never expires!
      } else if (isSeasonPass) {
        const seasonEndBufferMs = seasonWindow.endMs + 7 * 86400000;
        const min35DaysMs = now.getTime() + 35 * 86400000;
        const full95DaysMs = now.getTime() + 95 * 86400000;
        expiresAt = new Date(
          isIntroPromo ? Math.max(seasonEndBufferMs, min35DaysMs) : Math.max(seasonEndBufferMs, full95DaysMs)
        ).toISOString();
      } else {
        expiresAt = new Date(now.getTime() + 35 * 24 * 3600 * 1000).toISOString();
      }

      // Check if buyer already has an existing license by boundScreenName or O(1) email_license index
      let screenNameConflict = false;
      let existingMatchedLicense = null;
      if (boundScreenName && env.TELEMETRY_KV) {
        const chk = await checkScreenNameRegistration(env.TELEMETRY_KV, boundScreenName, '', '');
        const existingBoundKey =
          (chk.record && chk.record.boundKey) ||
          (await env.TELEMETRY_KV.get(`user_license/${boundScreenName.toLowerCase()}`, { type: 'text' }));
        const existingLic = existingBoundKey
          ? await loadLicenseByKey(env.TELEMETRY_KV, existingBoundKey)
          : null;
        if (!chk.available || existingLic) {
          const existingRec = chk.record;
          const sameEmail =
            supporterEmail &&
            ((existingRec && existingRec.email && existingRec.email.toLowerCase() === supporterEmail) ||
              (existingLic &&
                existingLic.supporterEmail &&
                existingLic.supporterEmail.toLowerCase() === supporterEmail));
          if (sameEmail && existingLic) {
            existingMatchedLicense = existingLic;
          } else {
            // Different user already owns this screenName — mark conflict so we never overwrite their user_license
            screenNameConflict = true;
          }
        }
      }

      if (!existingMatchedLicense && supporterEmail && env.TELEMETRY_KV) {
        const cleanEmailKey = sanitizeEmailKey(supporterEmail);
        if (cleanEmailKey) {
          const emailLicKey = await env.TELEMETRY_KV.get(`email_license/${cleanEmailKey}`, { type: 'text' });
          if (emailLicKey) {
            existingMatchedLicense = await loadLicenseByKey(env.TELEMETRY_KV, emailLicKey);
          }
        }
      }

      const isExistingComp = Boolean(
        existingMatchedLicense &&
        (String(existingMatchedLicense.tier || '').toLowerCase() === 'comp' || existingMatchedLicense.isComp)
      );
      const isRenewal = Boolean(isWebhookRenewalEvent || (existingMatchedLicense && !isExistingComp));
      const effectiveScreenName = screenNameConflict
        ? ''
        : boundScreenName || (existingMatchedLicense && existingMatchedLicense.boundScreenName) || '';

      if (existingMatchedLicense && isExistingComp) {
        existingMatchedLicense.revoked = true;
        existingMatchedLicense.revokedAt = now.toISOString();
        existingMatchedLicense.rotatedTo = newKey;
        await env.TELEMETRY_KV.put(
          `licenses/${String(existingMatchedLicense.key).trim().toUpperCase()}`,
          JSON.stringify(existingMatchedLicense, null, 2)
        );
      } else if (existingMatchedLicense) {
        const tierRank = { free: 0, comp: 0, supporter: 1, pro: 2, vip: 3 };
        if ((tierRank[tier] || 0) >= (tierRank[existingMatchedLicense.tier] || 0)) {
          existingMatchedLicense.tier = tier;
          existingMatchedLicense.label = preset.label;
        }
        if (expiresAt) {
          const prevExpMs = existingMatchedLicense.expiresAt ? Date.parse(existingMatchedLicense.expiresAt) : 0;
          const durationAddedMs = isSeasonPass ? 95 * 86400000 : 35 * 86400000;
          const extendedMs =
            prevExpMs > now.getTime()
              ? prevExpMs + durationAddedMs
              : Date.parse(expiresAt);
          existingMatchedLicense.expiresAt = new Date(extendedMs).toISOString();
          expiresAt = existingMatchedLicense.expiresAt;
        }
        existingMatchedLicense.revoked = false;
        existingMatchedLicense.everPaid = true;
        existingMatchedLicense.lastRenewedAt = now.toISOString();
        await saveLicenseRecord(env.TELEMETRY_KV, existingMatchedLicense);
      }

      const licenseRecord = {
        key: newKey,
        tier,
        label: preset.label,
        boundScreenName: effectiveScreenName,
        requestedScreenName: boundScreenName || null,
        screenNameConflict,
        everPaid: true,
        isIntroPromo,
        isRenewal,
        renewedFromKey: existingMatchedLicense && !isExistingComp ? existingMatchedLicense.key : null,
        upgradedFromCompKey: existingMatchedLicense && isExistingComp ? existingMatchedLicense.key : null,
        supporterName,
        supporterEmail,
        supportNote,
        createdAt: now.toISOString(),
        expiresAt,
        revoked: false,
        source: isStripe ? 'stripe_webhook' : 'bmc_webhook',
      };

      await saveLicenseRecord(env.TELEMETRY_KV, licenseRecord);
      if (stripeSessionId && env.TELEMETRY_KV) {
        await env.TELEMETRY_KV.put(
          `stripe_session_license/${stripeSessionId}`,
          JSON.stringify({
            key: newKey,
            createdAt: now.toISOString(),
          }),
          { expirationTtl: 86400 * 30 }
        );
      }
      if (dedupKey && env.TELEMETRY_KV) {
        await env.TELEMETRY_KV.put(dedupKey, now.toISOString(), { expirationTtl: 86400 * 30 });
      }
      if (isIntroPromo) {
        await markUserIntroPromoUsed(env.TELEMETRY_KV, {
          screenName: effectiveScreenName,
          email: supporterEmail,
          key: newKey,
        });
      }

      const headlineHtml = isRenewal
        ? `${isStripe ? '🔄 <b>Stripe Subscription Renewal!' : '🔄 <b>Buy Me a Coffee Renewal!'}</b>`
        : `${isStripe ? '💳 <b>New Stripe Subscription Purchase!' : '☕ <b>New Buy Me a Coffee Purchase!'}</b>`;

      ctx.waitUntil(
        sendTelegramMessage(
          env,
          `${headlineHtml}\n` +
            `👤 <b>Trainer:</b> ${escapeHtml(supporterName)} (${escapeHtml(supporterEmail || 'no-email')})\n` +
            `💵 <b>Amount:</b> $${amount.toFixed(2)}${isIntroPromo ? ' (Day 15+ First-Season Promo!)' : ''}${isRenewal ? ' (RENEWAL)' : ' (NEW PURCHASE)'}\n` +
            `🏅 <b>Paid Tier:</b> <code>${escapeHtml(preset.label)} (${tier.toUpperCase()})</code>\n` +
            `🔑 <b>Unlock Key:</b> <code>${escapeHtml(newKey)}</code>` +
            (existingMatchedLicense ? ` (Also extended <code>${escapeHtml(existingMatchedLicense.key)}</code>)` : '') +
            `\n` +
            `⏳ <b>Expires:</b> <code>${escapeHtml(expiresAt ? expiresAt.slice(0, 10) : 'LIFETIME')}</code>\n` +
            (effectiveScreenName
              ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(effectiveScreenName)}</code>\n` +
                `🌐 <b>Vault URL:</b> https://dvr.silphscopepvp.com/u/${encodeURIComponent(effectiveScreenName)}\n`
              : screenNameConflict
              ? `⚠️ <b>Duplicate ID Requested:</b> <code>@${escapeHtml(boundScreenName)}</code> (Buyer can claim via email in-app)\n`
              : '') +
            (supportNote ? `💬 <b>Note:</b> ${escapeHtml(supportNote)}` : '')
        )
      );

      return jsonResponse({
        ok: true,
        source: licenseRecord.source,
        isRenewal,
        tier,
        unlockKeyMasked: maskSecretKey(newKey),
        boundScreenName: effectiveScreenName || null,
        screenNameConflict,
        isIntroPromo,
        expiresAt,
      });
    }

    // 7. Cloud R2 Replay Vault Upload (`POST /v1/replays/upload`)
    if (request.method === 'POST' && path === '/v1/replays/upload') {
      try {
        const auth = await verifyClientAuth(request, env);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
        const { screenName } = auth;

        const rl = await checkAndIncrementRateLimit(
          env.TELEMETRY_KV,
          'replay_upload',
          `${getClientIp(request)}_${screenName}`,
          20,
          600
        );
        if (!rl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for Replay Vault upload.' }, 429);
        }

        if (!env.REPLAY_BUCKET) {
          return jsonResponse({ ok: false, error: 'R2 Replay Bucket not bound on Worker.' }, 503);
        }

        const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
        const MAX_TRACE_BYTES = 24 * 1024 * 1024;

        const contentType = request.headers.get('Content-Type') || '';
        let videoBytes = null;
        let deepTraceText = '';
        let metadata = {};

        if (contentType.includes('multipart/form-data')) {
          const form = await request.formData();
          const videoFile = form.get('video');
          const tracePart = form.get('deep_trace');
          const metaPart = form.get('metadata');

          if (videoFile && typeof videoFile.arrayBuffer === 'function') {
            if (typeof videoFile.size === 'number' && videoFile.size > MAX_VIDEO_BYTES) {
              return jsonResponse({ ok: false, error: 'Replay video exceeds 64 MiB limit.' }, 413);
            }
            videoBytes = new Uint8Array(await videoFile.arrayBuffer());
          }
          if (tracePart) {
            deepTraceText = typeof tracePart === 'string' ? tracePart : await tracePart.text();
          }
          if (metaPart) {
            const metaStr = typeof metaPart === 'string' ? metaPart : await metaPart.text();
            try {
              metadata = JSON.parse(metaStr);
            } catch (_) {
              metadata = {};
            }
          }
        } else {
          let body;
          try {
            body = await request.json();
          } catch (_) {
            return jsonResponse({ ok: false, error: 'Invalid Replay request payload.' }, 400);
          }
          metadata = body.metadata || {};
          deepTraceText = String(body.deepTraceJsonl || '');
          if (typeof body.videoBase64 === 'string' && body.videoBase64.length > 0) {
            if (body.videoBase64.length > Math.ceil(MAX_VIDEO_BYTES * 1.38)) {
              return jsonResponse({ ok: false, error: 'Replay video payload exceeds 64 MiB limit.' }, 413);
            }
            const binaryStr = atob(body.videoBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
              bytes[i] = binaryStr.charCodeAt(i);
            }
            videoBytes = bytes;
          }
        }

        if (videoBytes && videoBytes.byteLength > MAX_VIDEO_BYTES) {
          return jsonResponse({ ok: false, error: 'Replay video exceeds 64 MiB limit.' }, 413);
        }
        if (deepTraceText && deepTraceText.length > MAX_TRACE_BYTES) {
          return jsonResponse({ ok: false, error: 'Replay trace exceeds 24 MiB limit.' }, 413);
        }

        const inputKey = String(
          metadata.unlockKey || request.headers.get('X-SilphScope-Unlock-Key') || ''
        ).trim();
        const devHash = String(
          metadata.deviceHash || metadata.deviceId || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const ghToken = String(
          metadata.githubToken || request.headers.get('X-GitHub-Token') || ''
        ).trim();
        let verifiedGhUser = '';
        let verifiedGhId = '';
        let isServerVerifiedGh = false;
        if (ghToken) {
          const ghCheck = await verifyGitHubTokenIdentity(ghToken);
          if (ghCheck.ok) {
            verifiedGhUser = ghCheck.githubUsername;
            verifiedGhId = ghCheck.githubUserId;
            isServerVerifiedGh = true;
          }
        }
        const licenseInfo = await resolveUserLicense(
          env,
          env.TELEMETRY_KV,
          screenName,
          inputKey,
          verifiedGhUser,
          verifiedGhId,
          devHash,
          '',
          {
            isServerVerifiedGh,
            isOwnerCaller: Boolean(inputKey || isServerVerifiedGh),
          }
        );
        const hasCloudUploadAccess =
          licenseInfo.active &&
          !licenseInfo.screenNameConflict &&
          (licenseInfo.tier === 'pro' ||
            licenseInfo.tier === 'vip' ||
            (licenseInfo.tier === 'comp' && Number(licenseInfo.maxRollingBattles || 0) > 0));
        if (!hasCloudUploadAccess) {
          return jsonResponse(
            {
              ok: false,
              error:
                licenseInfo.tier === 'supporter'
                  ? 'Lifetime Supporter retains past pinned cloud replays for 365 days, plus 25 local on-device videos (+5 pinned). Upgrade to Legend Pro ($3/mo or $6/season) for new Cloud R2 Replay Vault uploads.'
                  : 'Active Legend Pro, VIP, or Cloud Comp Unlock Key required for Cloud R2 Replay Vault uploads.',
              tier: licenseInfo.tier,
            },
            403
          );
        }

        // Verify caller actually proved ownership of this license (via unlockKey, verified GitHub, session, or bound deviceHash)
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          metadata
        );
        const matchesBoundDev =
          devHash.length >= 8 &&
          !devHash.toLowerCase().startsWith('web-') &&
          licenseInfo.boundDeviceHash &&
          String(licenseInfo.boundDeviceHash).toLowerCase() === devHash.toLowerCase();
        if (!ownerAuth.isOwner && !matchesBoundDev && !inputKey && !isServerVerifiedGh) {
          return jsonResponse(
            {
              ok: false,
              error: 'Owner authentication (Unlock Key, Session, or bound device) required to upload replays.',
            },
            403
          );
        }

        const hasVideo = Boolean(videoBytes && videoBytes.byteLength > 0);
        const hasTrace = Boolean(deepTraceText && deepTraceText.trim().length > 0);
        if (!hasVideo) {
          return jsonResponse({ ok: false, error: 'Missing MP4 video payload for Replay Vault.' }, 400);
        }
        if (!isValidMp4Bytes(videoBytes)) {
          return jsonResponse({ ok: false, error: 'Invalid MP4 container header.' }, 400);
        }

        const traceBytesLen = hasTrace ? new TextEncoder().encode(deepTraceText).byteLength : 0;
        const incomingBytes = videoBytes.byteLength + traceBytesLen;

        // Enforce 9.0 GB Global R2 Hard Cap so Cloudflare costs remain $0.00
        const maxGlobalGb = Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0;
        const maxGlobalBytes = maxGlobalGb * 1024 * 1024 * 1024;
        const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);

        let globalStats = await getGlobalR2Stats(env.TELEMETRY_KV);
        if (globalStats.totalBytes + incomingBytes > maxGlobalBytes) {
          return jsonResponse(
            {
              ok: false,
              error: `Global Cloud Replay Vault safety cap (${maxGlobalGb} GB) reached. Zero-overage guard active.`,
            },
            507
          );
        }

        const now = new Date();
        const battleId = sanitizeId(
          metadata.battleId || `dvr_${now.getTime()}`,
          `dvr_${now.getTime()}`
        );
        const existingItem = (indexObj.items || []).find((i) => i.battleId === battleId);
        const shareId = existingItem && existingItem.shareId ? existingItem.shareId : generateShareId();

        const videoKey = `replays/${screenName}/${battleId}_video.mp4`;
        const traceKey = `replays/${screenName}/${battleId}_deep_trace.jsonl`;
        const league = cleanDvrLeagueName(metadata.league || 'GBL').slice(0, 64);
        const result = String(metadata.result || 'BATTLE').slice(0, 32);
        const matchupSummary = String(resolveFullTeamMatchupSummary(metadata, deepTraceText) || '').slice(0, 180);
        const frameCount = Math.max(0, Math.min(20000, Number(metadata.frameCount) || 0));
        const durationSec = Math.max(1, Math.min(600, Number(metadata.durationSec) || Math.round(frameCount / 10)));
        const appVersion = String(metadata.appVersion || '7.13').slice(0, 32);
        const allowCloudPinning = Number(licenseInfo.maxPinnedBattles || 0) > 0;
        const isPinned =
          allowCloudPinning &&
          Boolean(metadata.isPinned !== undefined ? metadata.isPinned : existingItem && existingItem.isPinned);
        const isPublic = Boolean(
          metadata.isPublic !== undefined ? metadata.isPublic : existingItem && existingItem.isPublic
        );
        const hideNames = Boolean(
          metadata.hideNames !== undefined ? metadata.hideNames : existingItem && existingItem.hideNames
        );

        await env.REPLAY_BUCKET.put(videoKey, videoBytes, {
          httpMetadata: { contentType: 'video/mp4' },
          customMetadata: { screenName, battleId, shareId },
        });
        if (hasTrace) {
          await env.REPLAY_BUCKET.put(traceKey, deepTraceText.trim() + '\n', {
            httpMetadata: { contentType: 'application/x-ndjson' },
            customMetadata: { screenName, battleId, shareId },
          });
        }

        const prevBytes = existingItem ? Number(existingItem.totalBytes) || 0 : 0;
        const prevCountDelta = existingItem ? 0 : 1;

        const replayEntry = {
          battleId,
          shareId,
          screenName,
          videoKey,
          traceKey: hasTrace ? traceKey : null,
          videoBytes: videoBytes.byteLength,
          traceBytes: traceBytesLen,
          totalBytes: incomingBytes,
          league,
          result,
          matchupSummary,
          frameCount,
          durationSec,
          appVersion,
          isPinned,
          isPublic,
          hideNames,
          createdAt: existingItem && existingItem.createdAt ? existingItem.createdAt : now.toISOString(),
          uploadedAt: existingItem && existingItem.uploadedAt ? existingItem.uploadedAt : now.toISOString(),
          updatedAt: now.toISOString(),
        };

        indexObj.items = [
          replayEntry,
          ...(indexObj.items || []).filter((i) => i.battleId !== battleId),
        ];

        await adjustGlobalR2Stats(
          env.TELEMETRY_KV,
          incomingBytes - prevBytes,
          prevCountDelta
        );

        await env.TELEMETRY_KV.put(`share_lookup/${shareId}`, JSON.stringify(replayEntry));

        const usage = await enforceUserReplayQuota(
          env,
          env.TELEMETRY_KV,
          screenName,
          licenseInfo,
          indexObj
        );
        await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);

        return jsonResponse({
          ok: true,
          screenName,
          battleId,
          shareId,
          shareUrl: `${url.origin}/watch/${shareId}?lg=between_lead`,
          tier: licenseInfo.tier,
          isPinned,
          isPublic,
          usage,
        });
      } catch (err) {
        console.error('POST /v1/replays/upload error:', err);
        return jsonResponse(
          { ok: false, error: 'Internal server error uploading replay.' },
          500
        );
      }
    }

    // 7b. Unified Vault & Simulator Login (`POST /v1/auth/login`)
    if (request.method === 'POST' && path === '/v1/auth/login') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        }
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const rawTarget = String(
        body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''
      ).trim();
      const targetScreenName = rawTarget ? sanitizeScreenName(rawTarget) : '';

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'auth_login',
        `${getClientIp(request)}_${targetScreenName || 'anon'}`,
        12,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            error: 'Too many login attempts. Please wait a few minutes and try again.',
          },
          429,
          request,
          true
        );
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        targetScreenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            error:
              ownerAuth.error ||
              'Authentication failed. Check your Username + Token, Password, or GitHub account.',
          },
          ownerAuth.status || 403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || targetScreenName;
      const licInfo = ownerAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
      const authRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedName));
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);

      const loginResp = jsonResponse(
        {
          ok: true,
          isOwner: true,
          authMethod: ownerAuth.authMethod,
          screenName: resolvedName,
          sessionToken: ownerAuth.sessionToken,
          tier: licInfo.tier || 'free',
          active: Boolean(licInfo.active),
          everPaid: Boolean(licInfo.everPaid),
          signature: licInfo.signature || '',
          license: licInfo,
          limits: licInfo,
          hasPassword: Boolean(authRec && authRec.passwordHash),
          githubUsername:
            (authRec && authRec.githubUsername) || licInfo.boundGitHubUsername || '',
          settings: indexObj.settings,
        },
        200,
        request,
        true
      );
      if (resolvedName && ownerAuth.sessionToken) {
        appendVaultAuthCookies(loginResp, resolvedName, ownerAuth.sessionToken);
      }
      return loginResp;
    }

    // 7b-1b. Vault Logout (Clears HttpOnly Session Cookie) (`POST /v1/auth/logout`)
    if (request.method === 'POST' && path === '/v1/auth/logout') {
      const logoutResp = jsonResponse({ ok: true }, 200, request, true);
      return clearVaultAuthCookies(logoutResp);
    }

    // 7b-2. Lightweight Session & Key Tier Verification (`POST /v1/auth/session-check`)
    if (request.method === 'POST' && path === '/v1/auth/session-check') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        }
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const rawTarget = String(
        body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''
      ).trim();
      const targetScreenName = rawTarget ? sanitizeScreenName(rawTarget) : '';

      let resolvedName = '';
      let activeTok = '';
      let effTier = 'free';

      const reqSess = String(body.sessionToken || request.headers.get('X-Vault-Session') || '').trim();
      const reqUnlock = String(body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || '').trim();
      const reqDev = String(body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || '').trim();

      if (reqSess || reqUnlock) {
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          targetScreenName,
          { sessionToken: reqSess, unlockKey: reqUnlock, deviceHash: reqDev }
        );
        if (ownerAuth.isOwner) {
          resolvedName = ownerAuth.screenName || targetScreenName;
          activeTok = ownerAuth.sessionToken || reqSess;
          effTier = String((ownerAuth.licenseInfo && ownerAuth.licenseInfo.tier) || 'free').toLowerCase();
          if (effTier === 'free' && ownerAuth.authMethod === 'session' && ownerAuth.verifiedSession) {
            effTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, ownerAuth.verifiedSession);
          }
        }
      }

      if (!resolvedName) {
        const cookieTokens = extractAllCookieSessionTokens(request);
        for (const candTok of cookieTokens) {
          const vVer = await verifyVaultSessionToken(env, candTok, env.TELEMETRY_KV);
          if (vVer && vVer.valid && vVer.screenName) {
            resolvedName = vVer.screenName;
            activeTok = candTok;
            effTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, vVer);
            break;
          }
        }
      }

      if (!resolvedName) {
        return jsonResponse(
          { ok: true, authenticated: false, tier: 'free' },
          200,
          request,
          true
        );
      }

      const checkResp = jsonResponse(
        {
          ok: true,
          authenticated: true,
          screenName: resolvedName,
          tier: effTier || 'free',
          sessionToken: activeTok,
        },
        200,
        request,
        true
      );
      if (resolvedName && activeTok) {
        appendVaultAuthCookies(checkResp, resolvedName, activeTok);
      }
      return checkResp;
    }

    // 7c. Set or Update User Password (`POST /v1/auth/set-password`)
    if (request.method === 'POST' && path === '/v1/auth/set-password') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let authScreenName = '';
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        authScreenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const targetName = sanitizeScreenName(body.screenName || authScreenName || '');
      const newPassword = String(body.newPassword || '').trim();
      if (!targetName || targetName === 'anonymous') {
        return jsonResponse({ ok: false, error: 'Enter a valid Trainer ID first.' }, 400, request, true);
      }
      if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse(
          { ok: false, error: 'Password must be between 8 and 128 characters.' },
          400,
          request,
          true
        );
      }

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'set_password',
        `${getClientIp(request)}_${targetName}`,
        10,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many password update attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      const existingAuth = await loadUserAuthRecord(env.TELEMETRY_KV, targetName);
      const devHash = String(body.deviceHash || request.headers.get('X-Device-Hash') || '').trim();

      let authorizedToSet = false;
      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        targetName,
        {
          ...body,
          password: body.currentPassword || body.password || '',
        }
      );

      if (ownerAuth.isOwner) {
        authorizedToSet = true;
      } else if (!existingAuth || !existingAuth.passwordHash) {
        // Allow first-time password creation without prior password if caller proves ownership via registered or brand-new unclaimed non-web deviceHash
        const isValidNonWebDev = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
        const chk = await checkScreenNameRegistration(env.TELEMETRY_KV, targetName, devHash, '');
        if (chk.ownedByCaller) {
          authorizedToSet = true;
        } else if (chk.available && !chk.record && isValidNonWebDev && providedKey) {
          const nowIso = new Date().toISOString();
          if (env.TELEMETRY_KV) {
            await env.TELEMETRY_KV.put(
              `registered_user/${targetName.toLowerCase()}`,
              JSON.stringify({
                screenName: targetName,
                deviceHash: devHash,
                registeredAt: nowIso,
                updatedAt: nowIso,
              })
            );
          }
          authorizedToSet = true;
        }
      }

      if (!authorizedToSet) {
        return jsonResponse(
          {
            ok: false,
            error:
              'Authenticate from your registered primary phone, Unlock Key, or current password before setting or changing your Vault Password.',
          },
          403,
          request,
          true
        );
      }

      const salt = generateSecureSaltHex(16);
      const passwordHash = await hashUserPassword(env, newPassword, salt);
      const updatedAuth = existingAuth || { screenName: targetName };
      updatedAuth.passwordSalt = salt;
      updatedAuth.passwordHash = passwordHash;
      updatedAuth.sessionEpoch = (Number(updatedAuth.sessionEpoch) || 1) + 1;
      if (ownerAuth.licenseInfo && ownerAuth.licenseInfo.key) {
        updatedAuth.boundKey = ownerAuth.licenseInfo.key;
      }
      await saveUserAuthRecord(env.TELEMETRY_KV, targetName, updatedAuth);

      const tier = (ownerAuth.licenseInfo && ownerAuth.licenseInfo.tier) || 'free';
      const sessionToken = await createVaultSessionToken(
        env,
        targetName,
        tier,
        365,
        updatedAuth.sessionEpoch
      );
      const setPwResp = jsonResponse(
        {
          ok: true,
          screenName: targetName,
          hasPassword: true,
          sessionToken,
        },
        200,
        request,
        true
      );
      appendVaultAuthCookies(setPwResp, targetName, sessionToken);
      return setPwResp;
    }

    // 7c-sync. Cloudflare D1 Multi-Device Vault Delta Sync (`GET / POST / PUT /v1/sync/vault`)
    if (
      (request.method === 'GET' || request.method === 'POST' || request.method === 'PUT') &&
      path === '/v1/sync/vault'
    ) {
      if (!env.SYNC_DB) {
        return jsonResponse(
          { ok: false, error: 'SYNC_DB (Cloudflare D1) is not configured on this Worker.' },
          500,
          request,
          true
        );
      }

      let body = {};
      if (request.method === 'POST' || request.method === 'PUT') {
        try {
          const rawText = await request.text();
          if (rawText.length > 8 * 1024 * 1024) {
            return jsonResponse(
              { ok: false, error: 'Sync payload exceeds 8 MB safety limit.' },
              413,
              request,
              true
            );
          }
          body = rawText ? JSON.parse(rawText) : {};
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON sync payload.' }, 400, request, true);
        }
      }

      // Also check sspvp_vault_session cookie if X-Vault-Session header was omitted (Companion convenience)
      if (!body.sessionToken && !request.headers.get('X-Vault-Session')) {
        const cookieHdr = request.headers.get('Cookie') || '';
        const m = cookieHdr.match(/(?:^|;\s*)sspvp_vault_session=([^;]+)/);
        if (m && m[1]) {
          try {
            body.sessionToken = decodeURIComponent(m[1].trim());
          } catch (_) {}
        }
      }

      const targetName = sanitizeScreenName(
        body.screenName ||
          url.searchParams.get('user') ||
          url.searchParams.get('screenName') ||
          request.headers.get('X-Trainer-Screen-Name') ||
          ''
      );

      // Zero-KV-write in-memory rate limit (protects 1,000/day KV write quota!)
      const memRl = checkMemoryRateLimit(
        'd1_vault_sync',
        `${getClientIp(request)}_${targetName || 'anon'}`,
        120,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Sync rate limit reached. Please wait a minute before syncing again.' },
          429,
          request,
          true
        );
      }

      const syncAuth = await authenticateD1SyncCaller(
        request,
        env,
        env.TELEMETRY_KV,
        targetName,
        body
      );
      if (!syncAuth.ok) {
        return jsonResponse(
          {
            ok: false,
            screenName: syncAuth.screenName || targetName,
            hasPassword: Boolean(syncAuth.hasPassword),
            requiresPassword: Boolean(syncAuth.requiresPassword),
            error: syncAuth.error,
          },
          syncAuth.status || 403,
          request,
          true
        );
      }

      const resolvedName = syncAuth.screenName;
      const sinceServerMs = Math.max(
        0,
        Number(
          body.sinceServerMs ??
            url.searchParams.get('sinceServerMs') ??
            url.searchParams.get('since') ??
            0
        ) || 0
      );

      try {
        let writeStats = {
          wroteAnything: false,
          prevServerUpdatedMs: 0,
          logsUpserted: 0,
          teamsUpserted: 0,
          builtPokemonUpserted: 0,
          serverUpdatedMs: 0,
          pushedLogIds: [],
          pushedTeamIds: [],
          pushedBuiltPokemonIds: [],
          pushedSettings: false,
          pushedExternalMeta: false,
          externalMetaMergedFromServer: false,
        };
        if (request.method === 'POST' || request.method === 'PUT') {
          writeStats = await upsertVaultBatchIntoD1(env.SYNC_DB, resolvedName, {
            settingsMap: body.userSettings || body.settings || null,
            settingsUpdatedAt: Number(body.settingsUpdatedAt) || 0,
            externalMetaSnapshots: body.externalMetaSnapshots || null,
            externalMetaUpdatedAt: Number(body.externalMetaUpdatedAt) || 0,
            battleLogs: body.battleLogs || [],
            teamPresets: body.teamPresets || [],
            builtPokemon: body.builtPokemon || [],
            deletedLogIds: body.deletedLogIds || [],
            deletedTeamIds: body.deletedTeamIds || [],
            deletedTeamTimestamps: body.deletedTeamTimestamps || {},
            isFullTeamOrder: Boolean(body.isFullTeamOrder),
            teamOrder: body.teamOrder || null,
            deletedBuiltPokemonIds: body.deletedBuiltPokemonIds || [],
            source: body.isInitialMigration ? 'device_migration' : String(body.source || 'app_sync'),
            migratedFromGithub: Boolean(body.migratedFromGithub || body.isInitialMigration),
          });
        }

        const mergeRes = await maybeRunV761MultiMetaMergeInD1(env.SYNC_DB, resolvedName);

        const effectiveSinceMs =
          mergeRes.didMerge && sinceServerMs > 0
            ? Math.min(sinceServerMs, Math.max(0, mergeRes.mergeServerMs - 1))
            : sinceServerMs;
        const effectivePrevServerMs = mergeRes.didMerge
          ? mergeRes.mergeServerMs
          : writeStats.prevServerUpdatedMs || 0;

        const pulled = await pullVaultDeltasFromD1(env.SYNC_DB, resolvedName, {
          sinceServerMs: effectiveSinceMs,
          isPaidOrAlumni: syncAuth.isPaidOrAlumni,
          prevServerUpdatedMs: effectivePrevServerMs,
          writeServerUpdatedMs: writeStats.wroteAnything ? writeStats.serverUpdatedMs || 0 : 0,
          pushedLogIds: writeStats.pushedLogIds || [],
          pushedTeamIds: writeStats.pushedTeamIds || [],
          pushedBuiltPokemonIds: writeStats.pushedBuiltPokemonIds || [],
          pushedSettings: Boolean(writeStats.pushedSettings),
          pushedExternalMeta: Boolean(writeStats.pushedExternalMeta),
          externalMetaMergedFromServer: Boolean(writeStats.externalMetaMergedFromServer),
          clientTeamsDigest: String(body.teamsDigest || url.searchParams.get('teamsDigest') || ''),
          clientTeamOrderDigest: String(
            body.teamOrderDigest || url.searchParams.get('teamOrderDigest') || ''
          ),
          requestFullTeamSnapshot: Boolean(body.requestFullTeamSnapshot),
        });

        const devHashHdr = String(
          body.deviceHash || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const deviceIngestToken =
          devHashHdr.length >= 8 && !devHashHdr.toLowerCase().startsWith('web-')
            ? await computeDeviceIngestToken(env, devHashHdr, resolvedName)
            : '';

        const licInfo = syncAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
        const syncResp = jsonResponse(
          {
            ok: true,
            screenName: resolvedName,
            authMethod: syncAuth.authMethod,
            hasPassword: Boolean(syncAuth.hasPassword),
            promptSetPassword: Boolean(syncAuth.promptSetPassword),
            sessionToken: syncAuth.sessionToken || '',
            deviceIngestToken,
            tier: licInfo.tier || 'free',
            active: Boolean(licInfo.active),
            everPaid: Boolean(licInfo.everPaid),
            signature: licInfo.signature || '',
            license: licInfo,
            serverSyncMs: Math.max(
              pulled.serverSyncMs || 0,
              writeStats.serverUpdatedMs || 0,
              mergeRes.mergeServerMs || 0
            ),
            serverTeamsDigest: pulled.serverTeamsDigest || writeStats.serverTeamsDigest || '',
            serverTeamOrderDigest:
              pulled.serverTeamOrderDigest || writeStats.serverTeamOrderDigest || '',
            teamOrder: pulled.teamOrder || writeStats.serverTeamOrder || null,
            teamsSnapshotFull: Boolean(pulled.teamsSnapshotFull),
            shortCircuited: Boolean(pulled.shortCircuited && !writeStats.wroteAnything),
            totalActiveLogs: pulled.totalActiveLogs,
            totalActiveTeams: pulled.totalActiveTeams,
            totalActiveBuiltPokemon:
              pulled.totalActiveBuiltPokemon ?? writeStats.totalActiveBuiltPokemon ?? null,
            pushedLogsCount: writeStats.logsUpserted || 0,
            pushedTeamsCount: writeStats.teamsUpserted || 0,
            pushedBuiltPokemonCount: writeStats.builtPokemonUpserted || 0,
            userSettings: pulled.settings,
            settingsUpdatedAt: pulled.settingsUpdatedAt,
            externalMetaSnapshots: pulled.externalMetaSnapshots ?? null,
            externalMetaUpdatedAt: pulled.externalMetaUpdatedAt || 0,
            battleLogs: pulled.upsertedLogs,
            deletedLogIds: pulled.deletedLogIds,
            teamPresets: pulled.upsertedTeams,
            deletedTeamIds: pulled.deletedTeamIds,
            deletedTeamMeta: pulled.deletedTeamMeta || [],
            builtPokemon: pulled.upsertedBuiltPokemon,
            deletedBuiltPokemonIds: pulled.deletedBuiltPokemonIds,
          },
          200,
          request,
          true
        );
        if (resolvedName && syncAuth.sessionToken) {
          appendVaultAuthCookies(syncResp, resolvedName, syncAuth.sessionToken);
        }
        return syncResp;
      } catch (err) {
        console.error('D1 /v1/sync/vault error:', err);
        return jsonResponse(
          { ok: false, error: `Cloud Vault sync error: ${err.message || String(err)}` },
          500,
          request,
          true
        );
      }
    }

    // 7d-0. GitHub OAuth Start Route (`GET /v1/auth/github/start`)
    if ((request.method === 'GET' || request.method === 'HEAD') && path === '/v1/auth/github/start') {
      const originHost = url.hostname;
      const targetUrl = (originHost === 'dvr.silphscopepvp.com')
        ? 'https://dvr.silphscopepvp.com/vault?auth=github'
        : 'https://silphscopepvp.com/?view=vault&auth=github';

      const accept = request.headers.get('Accept') || '';
      if (accept.includes('application/json')) {
        return jsonResponse(
          {
            ok: true,
            authUrl: targetUrl,
            deviceAuthUrl: 'https://github.com/login/device',
            clientId: GITHUB_OAUTH_CLIENT_ID,
          },
          200,
          request,
          true
        );
      }

      return new Response(null, {
        status: 302,
        headers: buildSecurityHeaders(
          {
            Location: targetUrl,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
          true
        ),
      });
    }

    // 7d. GitHub OAuth Device Flow Proxy (`POST /v1/auth/github/device-code` & `POST /v1/auth/github/poll`)
    if (request.method === 'POST' && path === '/v1/auth/github/device-code') {
      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'gh_device_code',
        getClientIp(request),
        15,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many GitHub login requests. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }
      try {
        const ghRes = await fetch('https://github.com/login/device/code', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'SilphScope-PvP-Worker/7.13',
          },
          body: `client_id=${encodeURIComponent(GITHUB_OAUTH_CLIENT_ID)}&scope=read%3Auser`,
        });
        const ghData = await ghRes.json();
        if (!ghRes.ok || !ghData.device_code) {
          return jsonResponse(
            { ok: false, error: ghData.error_description || 'Failed to start GitHub Device Flow.' },
            400,
            request,
            true
          );
        }
        return jsonResponse(
          {
            ok: true,
            device_code: ghData.device_code,
            user_code: ghData.user_code,
            verification_uri: ghData.verification_uri || 'https://github.com/login/device',
            expires_in: ghData.expires_in || 900,
            interval: ghData.interval || 5,
          },
          200,
          request,
          true
        );
      } catch (e) {
        return jsonResponse(
          { ok: false, error: 'GitHub OAuth service unavailable.' },
          500,
          request,
          true
        );
      }
    }

    if (request.method === 'POST' && path === '/v1/auth/github/poll') {
      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'gh_poll',
        getClientIp(request),
        60,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, status: 'error', error: 'Rate limit exceeded for GitHub device polling.' },
          429,
          request,
          true
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}
      const deviceCode = String(body.device_code || '').trim();
      if (!deviceCode) {
        return jsonResponse({ ok: false, error: 'Missing device_code' }, 400, request, true);
      }
      const dcHashHex = (await computeHmacSha256Hex('sspvp_gh_device_poll_v1', deviceCode)).slice(0, 32);
      const dcDoneKey = `gh_device_done/${dcHashHex}`;
      const dcStateKey = `gh_device_state/${dcHashHex}`;

      // 1. If a concurrent/prior request already exchanged this device_code within the last 180s, return cached session immediately!
      if (env.TELEMETRY_KV) {
        try {
          const cachedDoneRaw = await env.TELEMETRY_KV.get(dcDoneKey, { type: 'text' });
          if (cachedDoneRaw) {
            const cachedPayload = JSON.parse(cachedDoneRaw);
            const cachedResp = jsonResponse(cachedPayload, 200, request, true);
            if (cachedPayload.screenName && cachedPayload.sessionToken) {
              appendVaultAuthCookies(cachedResp, cachedPayload.screenName, cachedPayload.sessionToken);
            }
            return cachedResp;
          }
        } catch (_) {}
      }

      // 2. Enforce GitHub's strict per-device_code minimum interval BEFORE hitting GitHub so rapid taps / focus events NEVER trigger GitHub's +5s slow_down penalty!
      let pollState = { lastPollMs: 0, intervalSec: 5 };
      if (env.TELEMETRY_KV) {
        try {
          const rawState = await env.TELEMETRY_KV.get(dcStateKey, { type: 'text' });
          if (rawState) {
            const parsedState = JSON.parse(rawState);
            if (parsedState && typeof parsedState === 'object') {
              pollState = {
                lastPollMs: Number(parsedState.lastPollMs) || 0,
                intervalSec: Math.max(5, Number(parsedState.intervalSec) || 5),
              };
            }
          }
        } catch (_) {}
      }
      const nowPollMs = Date.now();
      const minGapMs = pollState.intervalSec * 1000 + 350;
      const elapsedSinceLastMs = nowPollMs - pollState.lastPollMs;
      if (pollState.lastPollMs > 0 && elapsedSinceLastMs >= 0 && elapsedSinceLastMs < minGapMs) {
        const cooldownMs = Math.max(400, minGapMs - elapsedSinceLastMs);
        return jsonResponse(
          {
            ok: true,
            status: 'pending',
            throttled: true,
            cooldownMs,
            interval: pollState.intervalSec,
          },
          200,
          request,
          true
        );
      }

      if (env.TELEMETRY_KV) {
        try {
          await env.TELEMETRY_KV.put(
            dcStateKey,
            JSON.stringify({ lastPollMs: nowPollMs, intervalSec: pollState.intervalSec }),
            { expirationTtl: 900 }
          );
        } catch (_) {}
      }

      try {
        const ghRes = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'SilphScope-PvP-Worker/7.16',
          },
          body:
            `client_id=${encodeURIComponent(GITHUB_OAUTH_CLIENT_ID)}` +
            `&device_code=${encodeURIComponent(deviceCode)}` +
            `&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code`,
        });
        const ghData = await ghRes.json();
        if (ghData.error === 'authorization_pending') {
          const nextInt = Math.max(pollState.intervalSec, Number(ghData.interval) || 5);
          return jsonResponse(
            { ok: true, status: 'pending', interval: nextInt, cooldownMs: nextInt * 1000 + 350 },
            200,
            request,
            true
          );
        }
        if (ghData.error === 'slow_down') {
          const nextInt = Math.max(pollState.intervalSec + 5, Number(ghData.interval) || 10);
          if (env.TELEMETRY_KV) {
            try {
              await env.TELEMETRY_KV.put(
                dcStateKey,
                JSON.stringify({ lastPollMs: Date.now(), intervalSec: nextInt }),
                { expirationTtl: 900 }
              );
            } catch (_) {}
          }
          return jsonResponse(
            {
              ok: true,
              status: 'pending',
              slowDown: true,
              interval: nextInt,
              cooldownMs: nextInt * 1000 + 450,
            },
            200,
            request,
            true
          );
        }
        if (!ghData.access_token) {
          if (env.TELEMETRY_KV && ghData.error === 'bad_verification_code') {
            try {
              const raceCachedRaw = await env.TELEMETRY_KV.get(dcDoneKey, { type: 'text' });
              if (raceCachedRaw) {
                const racePayload = JSON.parse(raceCachedRaw);
                return jsonResponse(racePayload, 200, request, true);
              }
            } catch (_) {}
          }
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              error: ghData.error_description || ghData.error || 'GitHub authorization failed.',
            },
            400,
            request,
            true
          );
        }
        const githubToken = String(ghData.access_token).trim();
        const ghUser = await verifyGitHubTokenIdentity(githubToken);
        if (!ghUser.ok) {
          return jsonResponse(
            { ok: false, status: 'error', error: ghUser.error },
            400,
            request,
            true
          );
        }

        const preferredName = body.screenName ? sanitizeScreenName(body.screenName) : '';
        const resolvedName = await resolveScreenNameFromGitHub(
          env.TELEMETRY_KV,
          ghUser.githubUsername,
          ghUser.githubUserId,
          preferredName
        );
        let ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          resolvedName,
          {
            screenName: resolvedName,
            githubToken,
          }
        );
        if (!ownerAuth.isOwner && body.unlockKey) {
          ownerAuth = await authenticateVaultOwner(
            request,
            env,
            env.TELEMETRY_KV,
            resolvedName,
            {
              ...body,
              screenName: resolvedName,
              githubToken,
            }
          );
        }

        if (!ownerAuth.isOwner) {
          // Mint a short-lived server-side pending link token so the GitHub OAuth access_token is never exposed to browser JS
          let pendingGhLinkToken = '';
          if (env.TELEMETRY_KV) {
            pendingGhLinkToken = `ghl_${generateSecureSaltHex(16)}`;
            await env.TELEMETRY_KV.put(
              `gh_pending_link/${pendingGhLinkToken}`,
              JSON.stringify({
                githubUsername: ghUser.githubUsername,
                githubUserId: ghUser.githubUserId,
                createdAt: new Date().toISOString(),
              }),
              { expirationTtl: 600 }
            );
          }
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              githubUsername: ghUser.githubUsername,
              githubUserId: ghUser.githubUserId,
              pendingGhLinkToken,
              error:
                ownerAuth.error ||
                `GitHub account @${ghUser.githubUsername} is not linked to @${resolvedName} yet. Enter your Unlock Key once and click Verify Token to link them.`,
            },
            403,
            request,
            true
          );
        }

        const licInfo = ownerAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
        const authorizedPayload = {
          ok: true,
          status: 'authorized',
          isOwner: true,
          screenName: ownerAuth.screenName,
          githubUsername: ghUser.githubUsername,
          githubUserId: ghUser.githubUserId,
          sessionToken: ownerAuth.sessionToken,
          tier: licInfo.tier || 'free',
          active: Boolean(licInfo.active),
          everPaid: Boolean(licInfo.everPaid),
          signature: licInfo.signature || '',
          license: licInfo,
          limits: licInfo,
        };
        if (env.TELEMETRY_KV) {
          try {
            await env.TELEMETRY_KV.put(dcDoneKey, JSON.stringify(authorizedPayload), {
              expirationTtl: 180,
            });
          } catch (_) {}
        }
        const ghPollResp = jsonResponse(authorizedPayload, 200, request, true);
        if (ownerAuth.screenName && ownerAuth.sessionToken) {
          appendVaultAuthCookies(ghPollResp, ownerAuth.screenName, ownerAuth.sessionToken);
        }
        return ghPollResp;
      } catch (e) {
        return jsonResponse(
          { ok: false, status: 'error', error: 'GitHub OAuth verification failed.' },
          500,
          request,
          true
        );
      }
    }

    // 7e. Update DVR Vault Visibility Settings (`POST /v1/replays/settings`)
    if (request.method === 'POST' && path === '/v1/replays/settings') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          { ok: false, error: 'Only the authenticated vault owner can change visibility settings.' },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
      indexObj.settings = normalizeVaultSettings({
        ...indexObj.settings,
        ...(body.publicVisibility !== undefined ? { publicVisibility: body.publicVisibility } : {}),
        ...(body.hideNamesPublic !== undefined ? { hideNamesPublic: body.hideNamesPublic } : {}),
      });
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        {
          ok: true,
          screenName: resolvedName,
          settings: indexObj.settings,
        },
        200,
        request,
        true
      );
    }

    // 8. List User's Cloud R2 Replays (`GET /v1/replays/list`) — Supports Owner Mode, Public Visitor Mode & `@Featured`
    if (request.method === 'GET' && (path === '/v1/replays/list' || path === '/v1/replays/featured')) {
      const auth = await verifyClientAuth(request, env, true, true);
      const rawUserParam =
        path === '/v1/replays/featured'
          ? 'Featured'
          : url.searchParams.get('user') || '';
      const isFeaturedQuery =
        rawUserParam.toLowerCase() === 'featured' || rawUserParam.toLowerCase() === '_featured';

      if (isFeaturedQuery) {
        const featIndex = await loadUserReplayIndex(env.TELEMETRY_KV, '_featured');
        const featItems = featIndex.items || [];
        return jsonResponse({
          ok: true,
          isOwner: false,
          canStar: false,
          screenName: 'Featured',
          visibility: 'all',
          settings: { publicVisibility: 'all', hideNamesPublic: false },
          hiddenRollingCount: 0,
          totalStarredCount: featItems.length,
          totalPublicCount: featItems.length,
          items: featItems.map((item) => ({
            ...item,
            league: cleanDvrLeagueName(item.league || 'GBL'),
            isPinned: true,
            isPublic: true,
            shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
            videoStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/video.mp4`,
            traceStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/trace.jsonl`,
          })),
        });
      }

      const requestedUser = rawUserParam
        ? sanitizeScreenName(rawUserParam)
        : auth.ok && auth.screenName
        ? auth.screenName
        : sanitizeScreenName(
            request.headers.get('X-Trainer-Screen-Name') ||
              request.headers.get('X-SilphScope-Screen-Name') ||
              ''
          );

      if (!requestedUser || requestedUser === 'anonymous') {
        return jsonResponse({ ok: false, error: 'Please specify a Trainer ID.' }, 400, request, true);
      }

      const rawSinceParam = (url.searchParams.get('since') || '').trim();
      const sinceMs = rawSinceParam
        ? /^\d+$/.test(rawSinceParam)
          ? Math.max(0, Number(rawSinceParam) || 0)
          : Math.max(0, Date.parse(rawSinceParam) || 0)
        : 0;
      const wantDelta =
        url.searchParams.get('delta') === '1' || url.searchParams.get('delta') === 'true';

      const formatReplayItemForClient = (item) => ({
        ...item,
        league: cleanDvrLeagueName(item.league || 'GBL'),
        isPinned: Boolean(item.isPinned),
        isPublic: Boolean(item.isPublic),
        shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
        videoStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/video.mp4`,
        traceStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/trace.jsonl`,
      });

      const computeIndexUpdatedMs = (idxObj) => {
        let maxMs = idxObj && idxObj.updatedAt ? Date.parse(idxObj.updatedAt) || 0 : 0;
        for (const it of idxObj?.items || []) {
          const t = Date.parse(it.updatedAt || it.uploadedAt || '') || 0;
          if (t > maxMs) maxMs = t;
        }
        for (const d of idxObj?.deletedReplays || []) {
          const t = Number(d.deletedAtMs) || 0;
          if (t > maxMs) maxMs = t;
        }
        return maxMs;
      };

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        requestedUser
      );

      if (ownerAuth.isOwner) {
        const resolvedName = ownerAuth.screenName || requestedUser;
        const licenseInfo = ownerAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
        const authRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedName));
        const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
        const shouldEnforceCloudQuota =
          licenseInfo.active ||
          licenseInfo.expiredFromTier === 'comp' ||
          (!licenseInfo.everPaid && (indexObj.items || []).length > 0);
        const baseUsage = shouldEnforceCloudQuota
          ? await enforceUserReplayQuota(
              env,
              env.TELEMETRY_KV,
              resolvedName,
              licenseInfo,
              indexObj
            )
          : {
              mutated: false,
              usedBytes: (indexObj.items || []).reduce((s, i) => s + (Number(i.totalBytes) || 0), 0),
              usedMb: Number(
                (
                  (indexObj.items || []).reduce((s, i) => s + (Number(i.totalBytes) || 0), 0) /
                  (1024 * 1024)
                ).toFixed(2)
              ),
              rollingCount: (indexObj.items || []).filter((i) => !i.isPinned).length,
              pinnedCount: (indexObj.items || []).filter((i) => i.isPinned).length,
            };
        const usage = {
          ...baseUsage,
          publicCount: (indexObj.items || []).filter((i) => Boolean(i.isPublic)).length,
        };
        if (baseUsage.mutated) {
          await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);
        }

        const indexUpdatedMs = computeIndexUpdatedMs(indexObj);
        let userThemeId = DEFAULT_WORKER_THEME_ID;
        let showThemeWatermark = true;
        if (env.SYNC_DB && resolvedName) {
          try {
            const cleanD1User = sanitizeScreenName(resolvedName);
            if (cleanD1User) {
              const stRow = await env.SYNC_DB.prepare(
                'SELECT settings_json FROM user_vault_state WHERE screen_name = ?1'
              )
                .bind(cleanD1User)
                .first();
              if (stRow && stRow.settings_json) {
                const parsedSt = sanitizeVaultSettingsForD1(JSON.parse(stRow.settings_json));
                const rawT = parsedSt['S:gbl_app_theme_id'] || parsedSt['gbl_app_theme_id'] || '';
                if (rawT) userThemeId = normalizeWorkerThemeId(rawT);
                const rawWm = parsedSt['B:gbl_show_theme_watermark'] ?? parsedSt['gbl_show_theme_watermark'];
                if (rawWm !== undefined && rawWm !== '') {
                  const lowWm = String(rawWm).trim().toLowerCase();
                  showThemeWatermark = lowWm !== 'false' && lowWm !== '0';
                }
              }
            }
          } catch (_) {}
        }

        const devHashHdr = (request.headers.get('X-Device-Hash') || '').trim();
        const deviceIngestToken =
          devHashHdr.length >= 8 && !devHashHdr.toLowerCase().startsWith('web-')
            ? await computeDeviceIngestToken(env, devHashHdr, resolvedName)
            : '';
        const allItems = indexObj.items || [];

        const baseOwnerResp = {
          userThemeId,
          showThemeWatermark,
          ok: true,
          isOwner: true,
          isFounder: isFounderAuthOrLicense(authRec, licenseInfo),
          canStar: true,
          screenName: resolvedName,
          sessionToken: ownerAuth.sessionToken,
          deviceIngestToken,
          tier: licenseInfo.tier || 'free',
          active: Boolean(licenseInfo.active),
          hasPassword: Boolean(authRec && authRec.passwordHash),
          githubUsername:
            (authRec && authRec.githubUsername) || licenseInfo.boundGitHubUsername || '',
          settings: indexObj.settings,
          visibility: indexObj.settings.publicVisibility,
          limits: licenseInfo,
          usage,
          updatedAt: indexObj.updatedAt || (indexUpdatedMs > 0 ? new Date(indexUpdatedMs).toISOString() : ''),
          updatedAtMs: indexUpdatedMs,
          totalCount: allItems.length,
          totalStarredCount: allItems.filter((i) => Boolean(i.isPinned)).length,
          totalPublicCount: usage.publicCount,
        };

        const withOwnerSessionCookies = (resp) => {
          if (resolvedName && ownerAuth.sessionToken) {
            appendVaultAuthCookies(resp, resolvedName, ownerAuth.sessionToken);
          }
          return resp;
        };

        if (sinceMs > 0 && (indexUpdatedMs === 0 || indexUpdatedMs <= sinceMs) && !baseUsage.mutated) {
          return withOwnerSessionCookies(
            jsonResponse(
              {
                ...baseOwnerResp,
                unchanged: true,
                items: [],
              },
              200,
              request,
              true
            )
          );
        }

        if (wantDelta && sinceMs > 0) {
          const upsertedItems = allItems
            .filter((it) => (Date.parse(it.updatedAt || it.uploadedAt || '') || 0) > sinceMs)
            .map(formatReplayItemForClient);
          const recentDeleted = (indexObj.deletedReplays || []).filter(
            (d) => (Number(d.deletedAtMs) || 0) > sinceMs
          );
          return withOwnerSessionCookies(
            jsonResponse(
              {
                ...baseOwnerResp,
                delta: true,
                upsertedItems,
                deletedShareIds: recentDeleted.map((d) => d.shareId).filter(Boolean),
                deletedBattleIds: recentDeleted.map((d) => d.battleId).filter(Boolean),
                activeShareIds: allItems.map((i) => i.shareId).filter(Boolean),
                items: [],
              },
              200,
              request,
              true
            )
          );
        }

        return withOwnerSessionCookies(
          jsonResponse(
            {
              ...baseOwnerResp,
              items: allItems.map(formatReplayItemForClient),
            },
            200,
            request,
            true
          )
        );
      }

      // Public Visitor Mode (`isOwner === false`)
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, requestedUser);
      const vis = (indexObj.settings && indexObj.settings.publicVisibility) || 'public_only';
      if (vis === 'none' || vis === 'private') {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            visibility: 'none',
            error: `Trainer @${requestedUser}'s DVR Replay Vault requires Owner Login (No videos shared without login). Click '🔐 Owner Login' if this is your vault.`,
          },
          403,
          request,
          true
        );
      }

      const indexUpdatedMs = computeIndexUpdatedMs(indexObj);
      const allItems = indexObj.items || [];
      const starredItems = allItems.filter((i) => Boolean(i.isPinned));
      const publicItems = allItems.filter((i) => Boolean(i.isPublic));
      let visibleItems = publicItems;
      if (vis === 'all') {
        visibleItems = allItems;
      } else if (vis === 'starred_only') {
        visibleItems = starredItems;
      } else if (vis === 'starred_and_public' || vis === 'starred_and_private') {
        visibleItems = allItems.filter((i) => Boolean(i.isPinned) || Boolean(i.isPublic));
      } else {
        visibleItems = publicItems;
      }
      const hiddenRollingCount = Math.max(0, allItems.length - visibleItems.length);

      const basePublicResp = {
        ok: true,
        isOwner: false,
        canStar: false,
        screenName: indexObj.screenName || requestedUser,
        visibility: vis,
        settings: indexObj.settings,
        hiddenRollingCount,
        totalCount: visibleItems.length,
        totalStarredCount: starredItems.length,
        totalPublicCount: publicItems.length,
        updatedAt: indexObj.updatedAt || (indexUpdatedMs > 0 ? new Date(indexUpdatedMs).toISOString() : ''),
        updatedAtMs: indexUpdatedMs,
      };

      if (sinceMs > 0 && (indexUpdatedMs === 0 || indexUpdatedMs <= sinceMs)) {
        return jsonResponse(
          {
            ...basePublicResp,
            unchanged: true,
            items: [],
          },
          200,
          request,
          true
        );
      }

      if (wantDelta && sinceMs > 0) {
        const upsertedItems = visibleItems
          .filter((it) => (Date.parse(it.updatedAt || it.uploadedAt || '') || 0) > sinceMs)
          .map(formatReplayItemForClient);
        return jsonResponse(
          {
            ...basePublicResp,
            delta: true,
            upsertedItems,
            activeShareIds: visibleItems.map((i) => i.shareId).filter(Boolean),
            items: [],
          },
          200,
          request,
          true
        );
      }

      return jsonResponse(
        {
          ...basePublicResp,
          items: visibleItems.map(formatReplayItemForClient),
        },
        200,
        request,
        true
      );
    }

    // 9. Star / Pin or Toggle Privacy on a Cloud Replay (`POST /v1/replays/pin`) — Strictly Owner-Only
    if (request.method === 'POST' && path === '/v1/replays/pin') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          {
            ok: false,
            error: 'Only the authenticated vault owner can star/unstar or modify replay visibility.',
          },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const licenseInfo = ownerAuth.licenseInfo || TIER_PRESETS.supporter;
      const targetBattleId = String(body.battleId || '').trim();
      const targetShareId = String(body.shareId || '').trim();
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);

      const item = (indexObj.items || []).find(
        (i) =>
          (targetBattleId && i.battleId === targetBattleId) ||
          (targetShareId && i.shareId === targetShareId)
      );
      if (!item) {
        return jsonResponse({ ok: false, error: 'Replay not found in Cloud Vault.' }, 404, request, true);
      }

      if (typeof body.isPinned === 'boolean') {
        const maxPins = Math.max(0, Number(licenseInfo.maxPinnedBattles ?? 0));
        if (body.isPinned && maxPins <= 0) {
          return jsonResponse(
            {
              ok: false,
              error: 'Cloud starring/pinning requires Legend Pro or VIP. Temporary Comp DVR keys support rolling cloud replays only.',
            },
            403,
            request,
            true
          );
        }
        if (body.isPinned && !item.isPinned) {
          const currentPinned = (indexObj.items || []).filter((i) => i.isPinned).length;
          if (currentPinned >= maxPins) {
            return jsonResponse(
              {
                ok: false,
                error: `Star/Pin limit reached (${maxPins} starred battles max for ${licenseInfo.label || 'your tier'}).`,
              },
              400,
              request,
              true
            );
          }
        }
        item.isPinned = body.isPinned;
      }

      if (typeof body.isPublic === 'boolean') {
        item.isPublic = body.isPublic;
      }

      if (typeof body.hideNames === 'boolean') {
        item.hideNames = body.hideNames;
      }

      item.updatedAt = new Date().toISOString();
      await env.TELEMETRY_KV.put(`share_lookup/${item.shareId}`, JSON.stringify(item));
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        {
          ok: true,
          battleId: item.battleId,
          shareId: item.shareId,
          isPinned: Boolean(item.isPinned),
          isPublic: Boolean(item.isPublic),
          hideNames: Boolean(item.hideNames),
          shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
        },
        200,
        request,
        true
      );
    }

    // 9b. Promote a Cloud Replay to Persistent `@Featured` Showcase (`POST /v1/replays/feature`) — Strictly Admin Owner
    if (request.method === 'POST' && path === '/v1/replays/feature') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (!isAdminBearer && providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      if (!isAdminBearer) {
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          body
        );
        const ownerAuthRec = ownerAuth.isOwner
          ? ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, ownerAuth.screenName || screenName))
          : null;
        if (
          !ownerAuth.isOwner ||
          !isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo)
        ) {
          return jsonResponse(
            { ok: false, error: 'Only the official showcase admin can promote featured replays.' },
            403,
            request,
            true
          );
        }
      }

      if (String(body.action || '').trim().toLowerCase() === 'delete' || String(body.action || '').trim().toLowerCase() === 'unfeature') {
        const featuredIdToDel = sanitizeId(String(body.featuredId || body.shareId || ''), '');
        if (!featuredIdToDel) {
          return jsonResponse({ ok: false, error: 'Missing featuredId to unfeature.' }, 400, request, true);
        }
        const featIndex = await loadUserReplayIndex(env.TELEMETRY_KV, '_featured');
        const beforeLen = (featIndex.items || []).length;
        const removedItems = (featIndex.items || []).filter((i) => i.shareId === featuredIdToDel || i.featuredShareId === featuredIdToDel);
        featIndex.items = (featIndex.items || []).filter((i) => i.shareId !== featuredIdToDel && i.featuredShareId !== featuredIdToDel);
        await saveUserReplayIndex(env.TELEMETRY_KV, '_featured', featIndex);
        await env.TELEMETRY_KV.delete(`share_lookup/${featuredIdToDel}`);
        if (env.REPLAY_BUCKET) {
          try { await env.REPLAY_BUCKET.delete(`replays/_featured/${featuredIdToDel}_video.mp4`); } catch (_) {}
          try { await env.REPLAY_BUCKET.delete(`replays/_featured/${featuredIdToDel}_trace.jsonl`); } catch (_) {}
          for (const rem of removedItems) {
            if (rem.videoKey && rem.videoKey.startsWith('replays/_featured/')) {
              try { await env.REPLAY_BUCKET.delete(rem.videoKey); } catch (_) {}
            }
            if (rem.traceKey && rem.traceKey.startsWith('replays/_featured/')) {
              try { await env.REPLAY_BUCKET.delete(rem.traceKey); } catch (_) {}
            }
          }
        }
        return jsonResponse({ ok: true, deletedFeaturedId: featuredIdToDel, removedCount: beforeLen - featIndex.items.length }, 200, request, true);
      }

      const result = await cloneReplayToFeatured(env, env.TELEMETRY_KV, store, body);
      if (!result.ok) {
        return jsonResponse(result, 400, request, true);
      }
      return jsonResponse(result, 200, request, true);
    }

    // 9c. Mint 14-Day External Coach Review Token (`POST /v1/replays/review-token`) — VIP Owner Only
    if (request.method === 'POST' && path === '/v1/replays/review-token') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const shareId = sanitizeId(String(body.shareId || url.searchParams.get('shareId') || ''), '');
      if (!shareId) return jsonResponse({ ok: false, error: 'Missing shareId.' }, 400, request, true);

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      const shareInfo = JSON.parse(rawLookup);

      let resolvedOwner = String(shareInfo.screenName || '').trim();
      if (!isAdminBearer) {
        const providedKey = (
          request.headers.get('X-SilphScope-Client-Key') ||
          request.headers.get('X-Device-Ingest-Token') ||
          ''
        ).trim();
        let reqUser = sanitizeScreenName(
          body.screenName ||
          request.headers.get('X-Trainer-Screen-Name') ||
          ''
        );
        if (providedKey) {
          const auth = await verifyClientAuth(request, env, false, true);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
          reqUser = auth.screenName || reqUser;
        }
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          reqUser,
          { ...body, sessionToken: body.sessionToken || extractCookieSessionToken(request) }
        );
        if (!ownerAuth.isOwner) {
          return jsonResponse({ ok: false, error: 'Owner authentication required.' }, 403, request, true);
        }
        resolvedOwner = ownerAuth.screenName || reqUser;
        const ownerAuthRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedOwner));
        const isOwnerMatch =
          isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo) ||
          (shareInfo.screenName && resolvedOwner.toLowerCase() === String(shareInfo.screenName).toLowerCase());
        if (!isOwnerMatch) {
          return jsonResponse({ ok: false, error: 'Only the replay owner can mint a Coach Review Link.' }, 403, request, true);
        }
        const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, resolvedOwner);
        if (String(tierSum?.tier || '').toLowerCase() !== 'vip') {
          return jsonResponse({ ok: false, error: 'External Coach Review Links require VIP / Coach tier.' }, 403, request, true);
        }
      }

      const expMs = Date.now() + 14 * 86400 * 1000;
      const reviewToken = await signReplayReviewToken(env, shareId, expMs);
      const dvrShareOrigin = url.hostname === 'api.silphscopepvp.com' ? 'https://dvr.silphscopepvp.com' : url.origin;
      return jsonResponse(
        {
          ok: true,
          shareId,
          reviewToken,
          expiresAtMs: expMs,
          reviewUrl: `${dvrShareOrigin}/watch/${encodeURIComponent(shareId)}?reviewToken=${encodeURIComponent(reviewToken)}`,
        },
        200,
        request,
        true
      );
    }

    // 9d. Add / Delete Trainer or Coach Replay Annotations (`POST /v1/replays/annotations`)
    if (request.method === 'POST' && path === '/v1/replays/annotations') {
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, request, true);
      }
      const shareId = sanitizeId(String(body.shareId || ''), '');
      if (!shareId) return jsonResponse({ ok: false, error: 'Missing shareId.' }, 400, request, true);

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      const shareInfo = JSON.parse(rawLookup);

      const revVer = await verifyReplayReviewToken(env, shareId, String(body.reviewToken || ''));
      let isOwner = false;
      let ownerScreen = '';
      try {
        const cookieSess = extractCookieSessionToken(request);
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          sanitizeScreenName(body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''),
          { ...body, sessionToken: body.sessionToken || cookieSess }
        );
        if (ownerAuth.isOwner) {
          ownerScreen = ownerAuth.screenName || '';
          const ownerAuthRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, ownerScreen));
          isOwner =
            isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo) ||
            (shareInfo.screenName && ownerScreen.toLowerCase() === String(shareInfo.screenName).toLowerCase());
        }
      } catch (_) {}

      if (!isOwner && !revVer.valid) {
        return jsonResponse({ ok: false, error: 'Valid owner session or ?reviewToken= required.' }, 403, request, true);
      }

      const action = String(body.action || 'add').toLowerCase();
      let list = await loadReplayCustomAnnotations(env.TELEMETRY_KV, shareId);

      if (action === 'delete') {
        const targetId = sanitizeReplayAnnotationText(body.annotationId || '', 64);
        if (!targetId) return jsonResponse({ ok: false, error: 'Missing annotationId.' }, 400, request, true);
        list = list.filter((a) => {
          if (a.id !== targetId) return true;
          if (isOwner) return false;
          return a.authorRole !== 'coach';
        });
        list = await saveReplayCustomAnnotations(env.TELEMETRY_KV, shareId, list);
        return jsonResponse({ ok: true, annotations: list }, 200, request, true);
      }

      const detail = sanitizeReplayAnnotationText(body.detail || '', 220);
      if (!detail) return jsonResponse({ ok: false, error: 'Annotation text cannot be empty.' }, 400, request, true);
      const tSec = Math.max(0, Math.min(600, Number((Number(body.tSec) || 0).toFixed(1))));
      const rawCat = String(body.category || 'GENERAL').toUpperCase();
      const category = ['SHIELD', 'SWAP', 'TIMING', 'GENERAL'].includes(rawCat) ? rawCat : 'GENERAL';
      const authorRole = isOwner ? 'trainer' : 'coach';
      const cleanHandle = sanitizeReplayAnnotationText(body.authorHandle || (isOwner ? ownerScreen : ''), 24);
      const badge = authorRole === 'coach' ? '🎓' : '📝';
      const headline = `@${Math.round(tSec)}s ${badge} ${authorRole === 'coach' ? (cleanHandle || 'Coach') : 'Self-Note'}`;
      const annId = `web_${authorRole}_${Math.round(tSec * 10)}_${Date.now().toString(36)}`;

      const nextNote = {
        id: annId,
        tSec,
        authorRole,
        ...(cleanHandle ? { authorHandle: cleanHandle } : {}),
        category,
        badge,
        headline,
        detail,
        createdAtMs: Date.now(),
      };
      list = await saveReplayCustomAnnotations(env.TELEMETRY_KV, shareId, [...list, nextNote]);
      return jsonResponse({ ok: true, annotations: list }, 200, request, true);
    }

    // 9e. Publish 5-Battle Set Coach Audit Highlight Reel (`POST /v1/replays/share-set`) — VIP Only
    if (request.method === 'POST' && path === '/v1/replays/share-set') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, request, true);
      }

      let reqUser = sanitizeScreenName(
        body.screenName ||
        request.headers.get('X-Trainer-Screen-Name') ||
        ''
      );
      if (!isAdminBearer) {
        const providedKey = (
          request.headers.get('X-SilphScope-Client-Key') ||
          request.headers.get('X-Device-Ingest-Token') ||
          ''
        ).trim();
        if (providedKey) {
          const auth = await verifyClientAuth(request, env, false, true);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
          reqUser = auth.screenName || reqUser;
        }
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        reqUser,
        { ...body, sessionToken: body.sessionToken || extractCookieSessionToken(request) }
      );
      if (!isAdminBearer && !ownerAuth.isOwner) {
        return jsonResponse({ ok: false, error: 'Owner authentication required.' }, 403, request, true);
      }
      const resolvedOwner = ownerAuth.screenName || reqUser || 'Trainer';
      const ownerAuthRec = !isAdminBearer
        ? ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedOwner))
        : null;
      if (!isAdminBearer && !isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo)) {
        const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, resolvedOwner);
        if (String(tierSum?.tier || '').toLowerCase() !== 'vip') {
          return jsonResponse({ ok: false, error: '5-Battle Set Highlight Reels require VIP / Coach tier.' }, 403, request, true);
        }
      }

      if (!Array.isArray(body.battles) || body.battles.length < 1 || body.battles.length > 5) {
        return jsonResponse({ ok: false, error: 'Set reel requires 1 to 5 battles.' }, 400, request, true);
      }

      let userReplays = [];
      try {
        const idxObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedOwner);
        userReplays = Array.isArray(idxObj?.items) ? idxObj.items : [];
      } catch (_) {}

      const cleanBattles = body.battles.slice(0, 5).map((b) => {
        const bId = sanitizeId(String(b?.battleId || ''), '');
        const matchedReplay = bId ? userReplays.find((r) => r && r.battleId === bId && r.shareId) : null;
        return {
          battleId: bId,
          shareId: sanitizeId(String(b?.shareId || matchedReplay?.shareId || ''), ''),
          league: sanitizeReplayAnnotationText(b?.league || body.league || 'GREAT LEAGUE', 48),
          result: String(b?.result || 'WIN').toUpperCase() === 'LOSS' ? 'LOSS' : 'WIN',
          timestampMs: Number(b?.timestampMs) || Date.now(),
          userPokemon: Array.isArray(b?.userPokemon) ? b.userPokemon.slice(0, 3).map((x) => sanitizeReplayAnnotationText(x, 48)) : [],
          opponents: Array.isArray(b?.opponents) ? b.opponents.slice(0, 3).map((x) => sanitizeReplayAnnotationText(x, 48)) : [],
          coachAudit: b?.coachAudit && typeof b.coachAudit === 'object' ? b.coachAudit : null,
        };
      });

      const rnd = new Uint8Array(5);
      crypto.getRandomValues(rnd);
      const setShareId = 'st_' + Array.from(rnd).map((v) => v.toString(16).padStart(2, '0')).join('');
      const setRecord = {
        setShareId,
        screenName: resolvedOwner,
        league: cleanDvrLeagueName(body.league || cleanBattles[0]?.league || 'GREAT LEAGUE'),
        createdAtMs: Date.now(),
        setAudit: body.setAudit && typeof body.setAudit === 'object' ? body.setAudit : {},
        battles: cleanBattles,
      };
      await env.TELEMETRY_KV.put(`set_share_lookup/${setShareId}`, JSON.stringify(setRecord), {
        expirationTtl: 90 * 86400,
      });

      const dvrShareOrigin = url.hostname === 'api.silphscopepvp.com' ? 'https://dvr.silphscopepvp.com' : url.origin;
      return jsonResponse(
        {
          ok: true,
          setShareId,
          shareUrl: `${dvrShareOrigin}/watch/set/${encodeURIComponent(setShareId)}`,
        },
        200,
        request,
        true
      );
    }

    // 10. Delete a Cloud Replay (`DELETE` or `POST /v1/replays/delete`) — Strictly Owner-Only
    if ((request.method === 'DELETE' || request.method === 'POST') && path === '/v1/replays/delete') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        const ct = request.headers.get('content-type') || '';
        if (ct.includes('application/json') || request.method === 'POST') {
          body = await request.json();
        }
      } catch (_) {}

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          { ok: false, error: 'Owner authentication required to delete replays.' },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const targetBattleId = String(url.searchParams.get('battleId') || body.battleId || '').trim();
      const targetShareId = String(url.searchParams.get('shareId') || body.shareId || '').trim();
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
      const idx = (indexObj.items || []).findIndex(
        (i) =>
          (targetBattleId && i.battleId === targetBattleId) ||
          (targetShareId && i.shareId === targetShareId)
      );
      if (idx === -1) {
        return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      }
      const [removed] = indexObj.items.splice(idx, 1);
      const delArr = Array.isArray(indexObj.deletedReplays) ? [...indexObj.deletedReplays] : [];
      delArr.push({
        shareId: removed.shareId || '',
        battleId: removed.battleId || '',
        deletedAtMs: Date.now(),
      });
      indexObj.deletedReplays = delArr.slice(-150);
      await deleteReplayObjects(env, env.TELEMETRY_KV, removed);
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        { ok: true, deletedBattleId: removed.battleId, deletedShareId: removed.shareId },
        200,
        request,
        true
      );
    }

    // 11. Public Capability-URL Video & Trace Streaming (`GET /v1/replays/stream/:shareId/:asset`)
    if (request.method === 'GET' && path.startsWith('/v1/replays/stream/')) {
      const parts = path.split('/').filter(Boolean); // ['v1','replays','stream', shareId, asset]
      const shareId = sanitizeId(parts[3] || '');
      const asset = parts[4] || '';
      if (!shareId) {
        return jsonResponse({ ok: false, error: 'Invalid stream URL.' }, 404);
      }

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) {
        return jsonResponse({ ok: false, error: 'Replay expired or not found.' }, 404);
      }
      const shareInfo = JSON.parse(rawLookup);

      if (asset === 'video.mp4') {
        const rangeHeader = request.headers.get('Range');
        if (env.REPLAY_BUCKET && shareInfo.videoKey) {
          if (rangeHeader && rangeHeader.startsWith('bytes=')) {
            const headObj = await env.REPLAY_BUCKET.head(shareInfo.videoKey);
            if (headObj) {
              const totalSize = headObj.size;
              const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
              const start = Math.max(0, parseInt(startStr, 10) || 0);
              const end = endStr ? Math.min(totalSize - 1, parseInt(endStr, 10)) : totalSize - 1;
              const length = Math.max(0, end - start + 1);

              const rangedObj = await env.REPLAY_BUCKET.get(shareInfo.videoKey, {
                range: { offset: start, length },
              });
              if (!rangedObj) return new Response('Range not satisfiable', { status: 416 });

              return new Response(rangedObj.body, {
                status: 206,
                headers: buildSecurityHeaders({
                  'Content-Type': 'video/mp4',
                  'Content-Range': `bytes ${start}-${end}/${totalSize}`,
                  'Accept-Ranges': 'bytes',
                  'Content-Length': String(length),
                  'Cache-Control': 'public, max-age=86400',
                  'Access-Control-Allow-Origin': '*',
                }),
              });
            }
          } else {
            const fullObj = await env.REPLAY_BUCKET.get(shareInfo.videoKey);
            if (fullObj) {
              return new Response(fullObj.body, {
                status: 200,
                headers: buildSecurityHeaders({
                  'Content-Type': 'video/mp4',
                  'Accept-Ranges': 'bytes',
                  'Content-Length': String(fullObj.size),
                  'Cache-Control': 'public, max-age=86400',
                  'Access-Control-Allow-Origin': '*',
                }),
              });
            }
          }
        }

        // Fallback to TELEMETRY_KV store for diagnostic DVR videos if R2 object is missing
        if (shareInfo.fallbackKvVideoKey) {
          const kvBytes = await store.getBytes(shareInfo.fallbackKvVideoKey);
          if (kvBytes) {
            const u8 = new Uint8Array(kvBytes);
            return new Response(u8, {
              status: 200,
              headers: buildSecurityHeaders({
                'Content-Type': 'video/mp4',
                'Accept-Ranges': 'bytes',
                'Content-Length': String(u8.byteLength),
                'Cache-Control': 'public, max-age=86400',
                'Access-Control-Allow-Origin': '*',
              }),
            });
          }
        }
        return new Response('Video not found', { status: 404, headers: buildSecurityHeaders() });
      }

      if (asset === 'trace.jsonl') {
        if (!shareInfo.traceKey && !shareInfo.fallbackKvTraceKey) {
          return new Response('', { status: 200, headers: buildSecurityHeaders() });
        }
        let text = null;
        if (env.REPLAY_BUCKET && shareInfo.traceKey) {
          const traceObj = await env.REPLAY_BUCKET.get(shareInfo.traceKey);
          if (traceObj) {
            text = await traceObj.text();
          }
        }
        if (text === null && shareInfo.fallbackKvTraceKey) {
          text = await store.getText(shareInfo.fallbackKvTraceKey);
        }
        if (text === null) return new Response('', { status: 404, headers: buildSecurityHeaders() });
        if (
          (shareInfo.hideNames || url.searchParams.get('hideNames') === '1') &&
          shareInfo.screenName
        ) {
          const escapedName = String(shareInfo.screenName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (escapedName) {
            text = text.replace(new RegExp(escapedName, 'gi'), 'Trainer');
          }
        }
        return new Response(text, {
          status: 200,
          headers: buildSecurityHeaders({
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
            'Access-Control-Allow-Origin': '*',
          }),
        });
      }
    }

    // 11b. Public Set Highlight Reel Player (`GET /watch/set/:setShareId`)
    if (request.method === 'GET' && path.startsWith('/watch/set/')) {
      const setShareId = sanitizeId(path.slice('/watch/set/'.length).split('/')[0] || '', '');
      if (!setShareId) return new Response('Invalid Set Reel Link', { status: 404, headers: buildSecurityHeaders() });
      const rawSet = await env.TELEMETRY_KV.get(`set_share_lookup/${setShareId}`, { type: 'text' });
      if (!rawSet) {
        return new Response(
          `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SilphScope PvP • Set Reel Not Found</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050810;color:#f8fafc;font-family:sans-serif"><div style="text-align:center;padding:28px;border:1px solid #1e293b;border-radius:14px;background:#0b1526;max-width:460px"><h2>SilphScope Set Reel Not Found</h2><p style="color:#94a3b8;font-size:13px">This 5-battle set reel link (${escapeHtml(setShareId)}) expired or does not exist.</p><a href="/vault" style="color:#38bdf8;font-weight:700">Open Replay Vault</a></div></body></html>`,
          { status: 404, headers: buildSecurityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }, true) }
        );
      }
      const setInfo = JSON.parse(rawSet);
      return new Response(renderWatchSetReelPage(url.origin, setInfo), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 12. Public Web Share Player (`GET /watch/:shareId`)
    if (request.method === 'GET' && path.startsWith('/watch/')) {
      const shareId = sanitizeId(path.slice('/watch/'.length).split('/')[0] || '');
      if (!shareId) return new Response('Invalid Share Link', { status: 404, headers: buildSecurityHeaders() });
      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) {
        return new Response(
          `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SilphScope PvP • Replay Expired or Not Found</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: #050810;
      background-image:
        radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.11) 0%, transparent 42%),
        radial-gradient(circle at 82% 18%, rgba(250, 204, 21, 0.08) 0%, transparent 38%),
        linear-gradient(180deg, #050810 0%, #070d19 55%, #050810 100%);
      color: #f8fafc;
      box-sizing: border-box;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      opacity: 0.20;
    }
    .theme-watermark-svg { width: 520px; height: 520px; max-width: 90vw; max-height: 90vh; }
    .card {
      position: relative;
      z-index: 1;
      background: #0b1526;
      border: 1px solid #1e293b;
      border-radius: 16px;
      padding: 36px 28px;
      max-width: 520px;
      width: 100%;
      text-align: center;
      box-shadow: 0 16px 40px rgba(0,0,0,0.6), 0 0 24px rgba(56, 189, 248, 0.12);
    }
    .badge-icon {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #070d19;
      border: 1.5px solid #38bdf8;
      box-shadow: 0 0 18px rgba(56, 189, 248, 0.3);
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 10px;
      font-size: 20px;
      font-weight: 900;
      color: #f8fafc;
    }
    h2 span { color: #38bdf8; }
    p {
      margin: 0 0 22px;
      font-size: 13.5px;
      color: #94a3b8;
      line-height: 1.5;
    }
    code {
      font-family: monospace;
      color: #facc15;
      background: #070d19;
      padding: 2px 7px;
      border-radius: 6px;
      border: 1px solid #1e293b;
    }
    .actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    a.btn {
      text-decoration: none;
      padding: 9px 16px;
      border-radius: 8px;
      font-weight: 800;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    a.btn-primary {
      background: #38bdf8;
      color: #050810;
      border: 1px solid #38bdf8;
      box-shadow: 0 2px 10px rgba(56, 189, 248, 0.25);
    }
    a.btn-primary:hover {
      background: #7dd3fc;
      box-shadow: 0 0 16px rgba(56, 189, 248, 0.45);
    }
    a.btn-secondary {
      background: #070d19;
      color: #f8fafc;
      border: 1px solid #1e293b;
    }
    a.btn-secondary:hover {
      background: #14253e;
      border-color: #38bdf8;
      color: #7dd3fc;
    }
  </style>
</head>
<body>
  <div class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="card">
    <div class="badge-icon">
      <img src="/favicon.svg" alt="SilphScope PvP" style="width:36px;height:36px;border-radius:10px;display:block" />
    </div>
    <h2>SilphScope <span>PvP Replay</span></h2>
    <p>This replay link (<code>${escapeHtml(shareId)}</code>) has expired or was removed by the trainer.</p>
    <div class="actions">
      <a class="btn btn-primary" href="/vault">☁️ Open DVR Replay Vault</a>
      <a class="btn btn-secondary" href="https://silphscopepvp.com">🌐 SilphScopePvP.com</a>
    </div>
  </div>
</body>
</html>`,
          {
            status: 404,
            headers: buildSecurityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }, true),
          }
        );
      }
      const shareInfo = JSON.parse(rawLookup);
      if (!shareInfo.userTier && shareInfo.screenName) {
        try {
          const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, shareInfo.screenName);
          shareInfo.userTier = tierSum.tier;
          if (!shareInfo.userTierBadge) shareInfo.userTierBadge = tierSum.badge;
        } catch (_) {}
      }
      shareInfo.viewerTier = 'free';
      shareInfo.isReplayOwner = false;
      shareInfo.hasValidReviewToken = false;
      shareInfo.activeReviewToken = '';
      shareInfo.customAnnotations = await loadReplayCustomAnnotations(env.TELEMETRY_KV, shareId);
      try {
        const rawRevTok = (url.searchParams.get('reviewToken') || '').trim();
        if (rawRevTok) {
          const revCheck = await verifyReplayReviewToken(env, shareId, rawRevTok);
          if (revCheck && revCheck.valid) {
            shareInfo.hasValidReviewToken = true;
            shareInfo.activeReviewToken = rawRevTok;
          }
        }
      } catch (_) {}
      try {
        const cookieTokens = extractAllCookieSessionTokens(request);
        for (const sessTok of cookieTokens) {
          const vVer = await verifyVaultSessionToken(env, sessTok, env.TELEMETRY_KV);
          if (vVer && vVer.valid && vVer.screenName) {
            shareInfo.viewerTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, vVer);
            const viewerAuthRec = await loadUserAuthRecord(env.TELEMETRY_KV, vVer.screenName);
            if (
              isFounderAuthOrLicense(viewerAuthRec) ||
              (shareInfo.screenName && vVer.screenName.toLowerCase() === String(shareInfo.screenName).toLowerCase())
            ) {
              shareInfo.isReplayOwner = true;
            }
            break;
          }
        }
      } catch (_) {}
      const isEmbedView = url.searchParams.get('embed') === '1';
      const liveCoachModel = await getLiveCoachModelPack(env);
      return new Response(renderWatchSharePage(url.origin, shareInfo, isEmbedView, liveCoachModel), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 13. Admin Endpoints for PC Ingestion Script & Key Manager (`scripts/ingest-telemetry.mjs` & `scripts/manage-keys.mjs`)
    if (path.startsWith('/v1/admin/')) {
      const adminAuth = verifyAdminAuth(request, env);
      if (!adminAuth.ok) return jsonResponse({ ok: false, error: adminAuth.error }, adminAuth.status);

      if (request.method === 'GET' && path === '/v1/admin/keys') {
        let keys = null;
        try {
          const cachedRaw = await env.TELEMETRY_KV.get('licenses_manifest.json', { type: 'text' });
          if (cachedRaw) {
            keys = JSON.parse(cachedRaw);
          }
        } catch (_) {}

        if (!Array.isArray(keys)) {
          const listed = await env.TELEMETRY_KV.list({ prefix: 'licenses/' });
          keys = [];
          for (const k of listed.keys || []) {
            const raw = await env.TELEMETRY_KV.get(k.name);
            if (raw) {
              try {
                keys.push(JSON.parse(raw));
              } catch (_) {}
            }
          }
          try {
            await env.TELEMETRY_KV.put('licenses_manifest.json', JSON.stringify(keys, null, 2));
          } catch (_) {}
        }
        const globalR2 = await getGlobalR2Stats(env.TELEMETRY_KV);
        return jsonResponse({
          ok: true,
          count: keys.length,
          globalR2: {
            ...globalR2,
            usedMb: Number((globalR2.totalBytes / (1024 * 1024)).toFixed(2)),
            maxGb: Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0,
          },
          keys,
        });
      }

      if (request.method === 'POST' && path === '/v1/admin/keys') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const action = String(body.action || 'create').toLowerCase();

        if (action === 'set-founder') {
          const targetUser = sanitizeScreenName(body.screenName || '');
          if (!targetUser) {
            return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400);
          }
          const isFounder = body.isFounder !== false;
          const authRec = (await loadUserAuthRecord(env.TELEMETRY_KV, targetUser)) || {
            screenName: targetUser,
            sessionEpoch: 1,
          };
          authRec.isFounder = isFounder;
          await saveUserAuthRecord(env.TELEMETRY_KV, targetUser, authRec);
          const mappedKey =
            (await env.TELEMETRY_KV.get(`user_license/${targetUser}`, { type: 'text' })) ||
            (await env.TELEMETRY_KV.get(`user_license/${targetUser.toLowerCase()}`, { type: 'text' })) ||
            '';
          if (mappedKey) {
            const lic = await loadLicenseByKey(env.TELEMETRY_KV, mappedKey);
            if (lic) {
              lic.isFounder = isFounder;
              await saveLicenseRecord(env.TELEMETRY_KV, lic);
            }
          }
          return jsonResponse({ ok: true, screenName: targetUser, isFounder });
        }

        if (action === 'create') {
          const rawTier = String(body.tier || '').toLowerCase();
          const tier = ['comp', 'supporter', 'base', 'pro', 'vip'].includes(rawTier)
            ? rawTier === 'base'
              ? 'supporter'
              : rawTier
            : 'pro';
          const preset = TIER_PRESETS[tier];
          const key = body.customKey ? String(body.customKey).trim().toUpperCase() : generateUnlockKey(tier);
          const boundScreenName = body.screenName ? sanitizeScreenName(body.screenName) : '';
          const now = new Date();

          let record;
          let limitsResp;
          if (tier === 'comp') {
            const durationDays = Math.max(1, Math.min(365, Number(body.days) || 30));
            const maxLocalBattles = Math.max(5, Math.min(100, Number(body.maxLocalBattles ?? body.localBattles ?? 25)));
            const maxLocalPinnedBattles = Math.max(
              2,
              Math.min(10, Number(body.maxLocalPinnedBattles ?? body.localPins ?? Math.round(maxLocalBattles * 0.2)))
            );
            const maxRollingBattles = Math.max(0, Math.min(50, Number(body.maxRollingBattles ?? body.cloudBattles ?? 15)));
            const maxStorageMb =
              maxRollingBattles > 0
                ? Math.max(300, Math.min(2000, Number(body.maxStorageMb ?? maxRollingBattles * 35)))
                : 0;
            const startNow = Boolean(body.startNow);
            const expiresAt = startNow
              ? new Date(now.getTime() + durationDays * 24 * 3600 * 1000).toISOString()
              : null;
            const compLabel = `Comp DVR Pass (${maxLocalBattles} Local + ${maxLocalPinnedBattles} ⭐ Local${
              maxRollingBattles > 0 ? ` • ${maxRollingBattles} Rolling Cloud` : ''
            } • ${durationDays}d • All Metas)`;
            record = {
              key,
              tier: 'comp',
              isComp: true,
              label: compLabel,
              boundScreenName,
              everPaid: false,
              durationDays,
              maxLocalBattles,
              maxLocalPinnedBattles,
              maxRollingBattles,
              maxPinnedBattles: 0,
              retentionDays: maxRollingBattles > 0 ? durationDays : 0,
              pinnedRetentionDays: 0,
              maxStorageMb,
              note: String(body.note || ''),
              createdAt: now.toISOString(),
              expiresAt,
              revoked: false,
              source: 'admin_cli',
            };
            limitsResp = {
              ...preset,
              label: compLabel,
              maxLocalBattles,
              maxLocalPinnedBattles,
              maxRollingBattles,
              maxPinnedBattles: 0,
              retentionDays: record.retentionDays,
              pinnedRetentionDays: 0,
              maxStorageMb,
            };
          } else {
            const days = Number(body.days) || (tier === 'supporter' ? 36500 : tier === 'vip' ? 95 : 95);
            const expiresAt =
              tier === 'supporter' && !body.days
                ? null
                : new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();
            record = {
              key,
              tier,
              label: preset.label,
              boundScreenName,
              everPaid: true,
              note: String(body.note || ''),
              createdAt: now.toISOString(),
              expiresAt,
              revoked: false,
              source: 'admin_cli',
            };
            limitsResp = preset;
          }

          await saveLicenseRecord(env.TELEMETRY_KV, record);
          ctx.waitUntil(
            sendTelegramMessage(
              env,
              (tier === 'comp'
                ? `🎁 <b>Admin Comp DVR Key Created!</b>\n` +
                  `🎁 <b>Comp Tier (Non-Paid):</b> <code>${escapeHtml(record.label)} (COMP)</code>\n`
                : `🛠️ <b>Admin Membership Key Created!</b>\n` +
                  `🏅 <b>Paid Tier:</b> <code>${escapeHtml(preset.label)} (${tier.toUpperCase()})</code>\n`) +
                `🔑 <b>Unlock Key:</b> <code>${escapeHtml(key)}</code>\n` +
                (boundScreenName ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(boundScreenName)}</code>\n` : '') +
                `⏳ <b>Expires:</b> <code>${escapeHtml(
                  record.expiresAt
                    ? record.expiresAt.slice(0, 10)
                    : tier === 'comp'
                      ? `${record.durationDays || 30}d from activation`
                      : 'LIFETIME'
                )}</code>` +
                (record.note ? `\n💬 <b>Note:</b> ${escapeHtml(record.note)}` : '')
            )
          );
          return jsonResponse({ ok: true, action: 'create', license: record, limits: limitsResp });
        }

        if (action === 'revoke' || action === 'extend') {
          const targetKey = String(body.key || '').trim().toUpperCase();
          const existing = await loadLicenseByKey(env.TELEMETRY_KV, targetKey);
          if (!existing) {
            return jsonResponse({ ok: false, error: `Key not found: ${targetKey}` }, 404);
          }
          if (action === 'revoke') {
            existing.revoked = true;
            existing.revokedAt = new Date().toISOString();
          } else if (action === 'extend') {
            const extraDays = Number(body.days) || 30;
            if ((existing.tier === 'comp' || existing.isComp) && !existing.expiresAt && Number(existing.durationDays) > 0) {
              existing.durationDays = Number(existing.durationDays) + extraDays;
            } else {
              const baseTime = existing.expiresAt ? Math.max(Date.now(), Date.parse(existing.expiresAt)) : Date.now();
              existing.expiresAt = new Date(baseTime + extraDays * 24 * 3600 * 1000).toISOString();
            }
            if (existing.tier === 'comp' || existing.isComp) {
              if (body.maxLocalBattles !== undefined || body.localBattles !== undefined) {
                existing.maxLocalBattles = Math.max(5, Math.min(100, Number(body.maxLocalBattles ?? body.localBattles)));
              }
              if (body.maxLocalPinnedBattles !== undefined || body.localPins !== undefined) {
                existing.maxLocalPinnedBattles = Math.max(2, Math.min(10, Number(body.maxLocalPinnedBattles ?? body.localPins)));
              }
              if (body.maxRollingBattles !== undefined || body.cloudBattles !== undefined) {
                existing.maxRollingBattles = Math.max(0, Math.min(50, Number(body.maxRollingBattles ?? body.cloudBattles)));
                existing.maxStorageMb = existing.maxRollingBattles > 0 ? Math.max(300, existing.maxRollingBattles * 35) : 0;
              }
              existing.everPaid = false;
            }
            existing.revoked = false;
          }
          if (body.tier && TIER_PRESETS[body.tier]) {
            existing.tier = body.tier;
            existing.label = TIER_PRESETS[body.tier].label;
            existing.everPaid = body.tier !== 'comp';
            existing.isComp = body.tier === 'comp';
          }
          if (body.screenName) {
            existing.boundScreenName = sanitizeScreenName(body.screenName);
          }
          await saveLicenseRecord(env.TELEMETRY_KV, existing);
          if (action === 'extend') {
            ctx.waitUntil(
              sendTelegramMessage(
                env,
                `🔄 <b>Membership Renewed / Extended (Admin)!</b>\n` +
                  `🏅 <b>Tier:</b> <code>${escapeHtml(existing.label || existing.tier)}</code>\n` +
                  `🔑 <b>Unlock Key:</b> <code>${escapeHtml(existing.key)}</code>\n` +
                  (existing.boundScreenName
                    ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(existing.boundScreenName)}</code>\n`
                    : '') +
                  `⏳ <b>New Expiration:</b> <code>${escapeHtml(
                    existing.expiresAt
                      ? existing.expiresAt.slice(0, 10)
                      : existing.durationDays
                        ? `${existing.durationDays}d from activation`
                        : 'LIFETIME'
                  )}</code>`
              )
            );
          }
          return jsonResponse({ ok: true, action, license: existing });
        }

        if (action === 'rotate') {
          const targetKey = String(body.key || '').trim().toUpperCase();
          const existing = await loadLicenseByKey(env.TELEMETRY_KV, targetKey);
          if (!existing) {
            return jsonResponse({ ok: false, error: `Key not found: ${targetKey}` }, 404);
          }
          const tier = existing.tier || 'vip';
          const newKey = body.newKey
            ? String(body.newKey).trim().toUpperCase()
            : generateUnlockKey(tier);
          const nowIso = new Date().toISOString();

          const rotatedRecord = {
            ...existing,
            key: newKey,
            rotatedFrom: targetKey,
            rotatedAt: nowIso,
            revoked: false,
          };
          delete rotatedRecord.revokedAt;
          delete rotatedRecord.rotatedTo;

          existing.revoked = true;
          existing.revokedAt = nowIso;
          existing.rotatedTo = newKey;
          await env.TELEMETRY_KV.put(`licenses/${targetKey}`, JSON.stringify(existing, null, 2));
          await saveLicenseRecord(env.TELEMETRY_KV, rotatedRecord);

          if (rotatedRecord.boundScreenName) {
            const bName = rotatedRecord.boundScreenName;
            const regRaw = await env.TELEMETRY_KV.get(`registered_user/${bName.toLowerCase()}`, { type: 'text' });
            if (regRaw) {
              try {
                const regObj = JSON.parse(regRaw);
                regObj.boundKey = newKey;
                regObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`registered_user/${bName.toLowerCase()}`, JSON.stringify(regObj));
              } catch (_) {}
            }
            const authRec = await loadUserAuthRecord(env.TELEMETRY_KV, bName);
            if (authRec) {
              authRec.boundKey = newKey;
              authRec.sessionEpoch = (Number(authRec.sessionEpoch) || 1) + 1;
              await saveUserAuthRecord(env.TELEMETRY_KV, bName, authRec);
            }
          }

          return jsonResponse({
            ok: true,
            action: 'rotate',
            oldKey: targetKey,
            newKey,
            license: rotatedRecord,
          });
        }

        return jsonResponse({ ok: false, error: `Unknown action: ${action}` }, 400);
      }

      if (request.method === 'GET' && path === '/v1/admin/manifest') {
        const text = await store.getText('manifest.json');
        if (!text) {
          return jsonResponse({
            schemaVersion: 2,
            totalBatches: 0,
            totalRecords: 0,
            totalDvrRecordings: 0,
            users: {},
            recentBatches: [],
            recentDvr: [],
          });
        }
        return new Response(text, {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      if (request.method === 'GET' && path === '/v1/admin/list') {
        try {
          const prefix = url.searchParams.get('prefix') || '';
          const cursor = url.searchParams.get('cursor') || undefined;
          const limit = Math.min(Number(url.searchParams.get('limit')) || 500, 1000);
          const listed = await store.list({ prefix, cursor, limit });
          return jsonResponse({
            ok: true,
            ...listed,
          });
        } catch (err) {
          return jsonResponse({
            ok: false,
            error: err.message || String(err),
            stack: err.stack || null,
          }, 500);
        }
      }

      if (request.method === 'GET' && path === '/v1/admin/object') {
        const key = url.searchParams.get('key') || '';
        if (!key) return jsonResponse({ ok: false, error: 'Missing `key` query parameter.' }, 400);
        const resp = await store.getResponse(key);
        if (!resp) return jsonResponse({ ok: false, error: `Object not found: ${key}` }, 404);
        return resp;
      }

      if (request.method === 'DELETE' && path === '/v1/admin/object') {
        const key = url.searchParams.get('key') || '';
        if (!key) return jsonResponse({ ok: false, error: 'Missing `key` query parameter.' }, 400);
        await store.delete(key);
        return jsonResponse({ ok: true, deleted: key });
      }

      if (request.method === 'POST' && path === '/v1/admin/feature-replay') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const result = await cloneReplayToFeatured(env, env.TELEMETRY_KV, store, body);
        if (!result.ok) {
          return jsonResponse(result, 400);
        }
        return jsonResponse(result);
      }

      if (request.method === 'POST' && path === '/v1/admin/notify-telegram') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const htmlText = String(body.html || body.text || '').trim();
        if (!htmlText) {
          return jsonResponse({ ok: false, error: 'Missing `html` or `text` field.' }, 400);
        }
        const tgRes = await sendTelegramMessage(env, htmlText);
        return jsonResponse({ ok: Boolean(tgRes.ok), telegram: tgRes });
      }

      if (request.method === 'POST' && path === '/v1/admin/tuning-config') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const payload = {
          updatedAt: new Date().toISOString(),
          targetVersion: String(body.targetVersion || '7.23'),
          tunedSettings: body.tunedSettings && typeof body.tunedSettings === 'object' ? body.tunedSettings : {},
          questions: Array.isArray(body.questions) ? body.questions.slice(0, 12) : [],
        };
        if (env.TELEMETRY_KV) {
          await env.TELEMETRY_KV.put('daily_tuning_config/latest', JSON.stringify(payload));
        }
        return jsonResponse({ ok: true, saved: payload });
      }

      if (request.method === 'POST' && path === '/v1/admin/coach-model') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const rawCandidate = body && body.coachModel && typeof body.coachModel === 'object' ? body.coachModel : body;
        if (!rawCandidate || typeof rawCandidate !== 'object' || !rawCandidate.winProbWeights) {
          return jsonResponse({ ok: false, error: 'Missing winProbWeights in coach model payload.' }, 400);
        }
        const sanitized = sanitizeCoachModelPack(rawCandidate);
        if (env.TELEMETRY_KV) {
          await env.TELEMETRY_KV.put('coach_model/latest', JSON.stringify(sanitized));
        }
        return jsonResponse({
          ok: true,
          savedModelId: sanitized.modelId,
          battlesUsed: sanitized.battlesUsed,
          backlineBattlesUsed: sanitized.backlineBattlesUsed,
          samplesUsed: sanitized.samplesUsed,
        });
      }

      // Admin D1 Passwordless User Vault Migration (`POST /v1/admin/sync/import`)
      if (request.method === 'POST' && path === '/v1/admin/sync/import') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const targetUser = sanitizeScreenName(body.screenName || '');
        if (!targetUser) {
          return jsonResponse({ ok: false, error: 'Missing valid screenName' }, 400);
        }
        const res = await upsertVaultBatchIntoD1(env.SYNC_DB, targetUser, {
          settingsMap: body.userSettings || body.settings || null,
          settingsUpdatedAt: Number(body.settingsUpdatedAt) || 0,
          battleLogs: body.battleLogs || [],
          teamPresets: body.teamPresets || [],
          deletedLogIds: body.deletedLogIds || [],
          deletedTeamIds: body.deletedTeamIds || [],
          source: String(body.source || 'admin_migration'),
          migratedFromGithub: Boolean(body.migratedFromGithub ?? true),
        });
        return jsonResponse({ ok: true, screenName: targetUser, ...res });
      }

      // Admin Userbase-Wide Meta Analytics Summary (`GET /v1/admin/meta-summary`)
      if (request.method === 'GET' && path === '/v1/admin/meta-summary') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        const summary = await queryGlobalMetaSummaryFromD1(env.SYNC_DB, {
          league: url.searchParams.get('league') || '',
          seasonId: url.searchParams.get('seasonId') || '',
          combatMode: url.searchParams.get('combatMode') || '',
          sinceDays: Number(url.searchParams.get('sinceDays') || 0),
          topLimit: Number(url.searchParams.get('limit') || 40),
        });
        return jsonResponse({ ok: true, ...summary });
      }

      // Admin Userbase-Wide Raw / Incremental Battle Logs Export (`GET /v1/admin/battle-logs`)
      if (request.method === 'GET' && path === '/v1/admin/battle-logs') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        const filterUser = url.searchParams.get('user')
          ? sanitizeScreenName(url.searchParams.get('user'))
          : '';
        const filterLeague = (url.searchParams.get('league') || '').trim().toUpperCase();
        const filterSeason = (url.searchParams.get('seasonId') || '').trim();
        const sinceMs = Math.max(0, Number(url.searchParams.get('sinceMs') || 0) || 0);
        const limit = Math.min(Math.max(1, Number(url.searchParams.get('limit') || 500) || 500), 2000);
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0) || 0);
        const includePayload = url.searchParams.get('includePayload') !== '0';
        const anonymize = url.searchParams.get('anonymize') === '1';

        const conds = ['deleted = 0'];
        const binds = [];
        if (filterUser) {
          binds.push(filterUser);
          conds.push(`screen_name = ?${binds.length}`);
        }
        if (filterLeague) {
          binds.push(filterLeague);
          conds.push(`league = ?${binds.length}`);
        }
        if (filterSeason) {
          binds.push(filterSeason);
          conds.push(`season_id = ?${binds.length}`);
        }
        if (sinceMs > 0) {
          binds.push(sinceMs);
          conds.push(`server_updated_ms > ?${binds.length}`);
        }

        const cols = includePayload
          ? `screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
             user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
             first_swap_actor, switch_advantage, bmf_score, exec_wae,
             timestamp_ms, updated_at, server_updated_ms, source, payload_json`
          : `screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
             user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
             first_swap_actor, switch_advantage, bmf_score, exec_wae,
             timestamp_ms, updated_at, server_updated_ms, source`;

        const sql = `SELECT ${cols} FROM battle_logs
                     WHERE ${conds.join(' AND ')}
                     ORDER BY server_updated_ms ASC, timestamp_ms ASC
                     LIMIT ${limit} OFFSET ${offset}`;

        const rowsRes = await env.SYNC_DB.prepare(sql).bind(...binds).all();
        const rows = rowsRes?.results || [];
        let maxServerUpdatedMs = sinceMs;
        const logs = rows.map((r) => {
          if (Number(r.server_updated_ms) > maxServerUpdatedMs) {
            maxServerUpdatedMs = Number(r.server_updated_ms);
          }
          let parsedPayload = undefined;
          if (includePayload && r.payload_json) {
            try {
              parsedPayload = JSON.parse(r.payload_json);
            } catch (_) {}
          }
          return {
            screenName: anonymize ? undefined : r.screen_name,
            logId: r.log_id,
            seasonId: r.season_id,
            league: r.league,
            combatMode: r.combat_mode,
            result: r.result,
            leadMatchup: r.lead_matchup,
            userTeam: [r.user_lead, r.user_back1, r.user_back2].filter(Boolean),
            opponents: [r.opp_lead, r.opp_back1, r.opp_back2].filter(Boolean),
            firstSwapActor: r.first_swap_actor,
            switchAdvantage: r.switch_advantage,
            bmfScore: r.bmf_score,
            execWae: r.exec_wae,
            timestampMs: r.timestamp_ms,
            updatedAt: r.updated_at,
            serverUpdatedMs: r.server_updated_ms,
            source: r.source,
            ...(includePayload ? { payload: parsedPayload } : {}),
          };
        });

        return jsonResponse({
          ok: true,
          count: logs.length,
          limit,
          offset,
          nextSinceMs: maxServerUpdatedMs,
          hasMore: logs.length === limit,
          logs,
        });
      }
    }

    return jsonResponse({ ok: false, error: `Route not found: ${request.method} ${path}` }, 404);
  },
};
