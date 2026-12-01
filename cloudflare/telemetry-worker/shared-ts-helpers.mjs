// src/data/teamSyncReconciler.ts
function normLeagueForTeamSig(rawLeague) {
	return String(rawLeague ?? "").trim().replace(/\s*\(\d+\)\s*$/, "").trim().toUpperCase() || "GREAT LEAGUE";
}
function normTeamCombatMode(rawMode, rawId, rawLeague) {
	const m = String(rawMode ?? "").trim().toLowerCase();
	const id = String(rawId ?? "").trim();
	const lg = String(rawLeague ?? "").trim().toUpperCase();
	if (m === "show6" || id.startsWith("show6-preset3-") || lg.includes("SHOW 6")) return "show6";
	return "gbl";
}
function computeCanonicalTeamContentSig(team) {
	const mode = normTeamCombatMode(team.combatMode, team.id, team.league);
	const name = String(team.name ?? "").trim();
	const league = normLeagueForTeamSig(team.league);
	const assignedSet = /* @__PURE__ */ new Set([league]);
	if (Array.isArray(team.assignedLeagues)) for (const al of team.assignedLeagues) {
		const n = normLeagueForTeamSig(al);
		if (n) assignedSet.add(n);
	}
	const baseSig = `${mode}|${name}|${league}|${Array.from(assignedSet).sort((a, b) => a < b ? -1 : a > b ? 1 : 0).join(",")}|${String(team.archetype ?? "ABC").trim().toUpperCase() || "ABC"}|${(Array.isArray(team.pokemon) ? team.pokemon : []).slice(0, 3).map((s) => {
		return `${String(s?.name ?? "").trim()}~${Math.trunc(Number(s?.cp) || 0)}~${String(s?.fastMove ?? "").trim()}~${String(s?.chargedMove1 ?? "").trim()}~${String(s?.chargedMove2 ?? "").trim()}~${String(s?.ivs ?? "").trim()}~${s?.plusMoveLevel !== null && s?.plusMoveLevel !== void 0 && Number.isFinite(Number(s.plusMoveLevel)) ? Math.trunc(Number(s.plusMoveLevel)) : 4}~${s?.isBestBuddy ? 1 : 0}~${String(s?.megaFormName ?? "").trim()}`;
	}).join("||")}`;
	const customNote = String(team.customCoachingAdvice ?? "").trim().replace(/\s+/g, " ").slice(0, 500);
	const archSuffix = team.isArchived ? "|arch=1" : "";
	const withNote = customNote ? `${baseSig}|${customNote}` : baseSig;
	return archSuffix ? `${withNote}${archSuffix}` : withNote;
}
function computeVaultTeamsDigest(activeTeams) {
	const entries = [];
	for (const t of activeTeams || []) {
		const id = String(t?.id ?? "").trim();
		if (!id) continue;
		entries.push({
			id,
			entry: `${id}:${computeCanonicalTeamContentSig(t)}`
		});
	}
	entries.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
	const payload = entries.map((e) => e.entry).join("\n");
	let h1 = -2128831035;
	let h2 = -1640531527;
	for (let i = 0; i < payload.length; i++) {
		const ch = payload.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 16777619);
		h2 = Math.imul(h2 ^ ch + 1, -2048144789);
	}
	const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
	const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
	return `${entries.length}:${hex1}${hex2}`;
}
// src/data/clutchHighlight.ts
function computeClutchHighlightWindow(rawDurationSec, inflections, fallbackLabel = "Clutch Highlight") {
	const dur = Number.isFinite(rawDurationSec) && rawDurationSec > 1 ? Math.max(6, Math.min(450, rawDurationSec)) : 90;
	const targetLen = Math.min(22, Math.max(10, Math.min(18, dur * .45)));
	const list = Array.isArray(inflections) ? inflections : [];
	let best = null;
	let bestT = NaN;
	let bestMag = -1;
	for (const inf of list) {
		const rawT = inf ? Number(inf.tSec ?? inf.timeSec) : NaN;
		if (!inf || !Number.isFinite(rawT)) continue;
		const mag = Math.abs(Number(inf.deltaFog) || 0);
		if (mag > bestMag || mag === bestMag && (Number(inf.deltaFog) || 0) > (Number(best?.deltaFog) || 0)) {
			bestMag = mag;
			best = inf;
			bestT = rawT;
		}
	}
	let anchorSec = Math.min(dur * .6, Math.max(dur * .35, dur - 12));
	let headline = fallbackLabel;
	if (best && Number.isFinite(bestT)) {
		anchorSec = Math.max(2, Math.min(Math.max(2, dur - 2), bestT));
		const evPct = Math.round((Number(best.deltaFog) || 0) * 100);
		headline = `⚡ ${evPct >= 0 ? `+${evPct}% EV` : `${evPct}% Swing`} · ${String(best.headline || best.kind || "Turning Point").trim()}`.slice(0, 62);
	}
	let startSec = Math.max(0, Math.round((anchorSec - targetLen * .58) * 10) / 10);
	let endSec = Math.min(dur, Math.round((startSec + targetLen) * 10) / 10);
	if (endSec - startSec < 8 && dur >= 8) {
		startSec = Math.max(0, Math.round((dur - Math.min(15, dur)) * 10) / 10);
		endSec = Math.round(dur * 10) / 10;
	}
	if (endSec - startSec > 25) endSec = startSec + 25;
	if (endSec - startSec < 5) endSec = Math.min(dur, startSec + 5);
	const roundedStart = Math.round(startSec * 2) / 2;
	const roundedEnd = Math.round(endSec * 2) / 2;
	return {
		startSec: roundedStart,
		endSec: roundedEnd,
		durationSec: Math.max(0, Math.round((roundedEnd - roundedStart) * 2) / 2),
		headline,
		anchorSec: Math.round(anchorSec * 10) / 10
	};
}
// src/data/coachModelDefaults.ts
const BUNDLED_COACH_MODEL_DEFAULTS = {
	"modelSchemaVersion": 1,
	"modelId": "coach_v1_20261130_272b",
	"trainedAt": "2026-11-30T10:12:58.979Z",
	"battlesUsed": 272,
	"backlineBattlesUsed": 644,
	"samplesUsed": 4920,
	"winProbWeights": {
		"bias": 0,
		"activeBr": .1,
		"activeHp": .5214,
		"activeEnergyReady": .4355,
		"shieldLead": .2579,
		"shieldMid": .3882,
		"shieldEnd": .6429,
		"aliveDiff": .8847,
		"totalHpDiff": .6613,
		"backlineAlign": .15,
		"swapLock": .3391,
		"buffStageNet": .5094,
		"koRace": .3666,
		"benchBankedEnergy": .2038,
		"switchAdvantage": .1427
	},
	"leagueCalibration": {
		"GREAT LEAGUE": {
			"scale": .752,
			"bias": 0,
			"battles": 53
		},
		"ULTRA LEAGUE": {
			"scale": .95,
			"bias": 0,
			"battles": 134
		},
		"MASTER LEAGUE": {
			"scale": 1.048,
			"bias": 0,
			"battles": 82
		}
	},
	"oppShieldPolicy": {
		"sampleCount": 1186,
		"shieldRatePct": 40.1,
		"bias": -1.2181,
		"weights": {
			"dmgFracOfHp": .478,
			"rawDmgFrac": .368,
			"isLethal": .7794,
			"has2Shields": .3036,
			"isBaitMove": -.4808,
			"oppEnergyReady": .2567
		}
	},
	"oppStrategyProfile": {
		"baitRateWithShields": .7,
		"nukeRateNoShields": .35,
		"counterSwapBrDropMedian": 111,
		"minimaxRationalityAlpha": .65
	},
	"tacticalCoach": {
		"abbLeadStayMinBr": 560,
		"abbBaitMinBr": 465,
		"abcLeadStayMinBr": 550,
		"abcSoftLoseMinBr": 475,
		"shieldLethalMarginPct": 5,
		"counterSwapGainThreshold": 45
	},
	"backlineCoOccurrence": {
		"ULTRA LEAGUE": {
			"byLead": {
				"tinkaton": [
					{
						"sp": "Skeledirge",
						"w": .146,
						"n": 6
					},
					{
						"sp": "Feraligatr",
						"w": .101,
						"n": 4
					},
					{
						"sp": "Shadow Feraligatr",
						"w": .079,
						"n": 3
					},
					{
						"sp": "Moltres (Galarian)",
						"w": .079,
						"n": 3
					},
					{
						"sp": "Mewtwo (Armored)",
						"w": .056,
						"n": 2
					}
				],
				"ampharos": [
					{
						"sp": "Florges",
						"w": .155,
						"n": 5
					},
					{
						"sp": "Skeledirge",
						"w": .127,
						"n": 4
					},
					{
						"sp": "Shadow Typhlosion",
						"w": .099,
						"n": 3
					},
					{
						"sp": "Guzzlord",
						"w": .07,
						"n": 2
					},
					{
						"sp": "Kommo-o",
						"w": .07,
						"n": 2
					}
				],
				"melmetal": [
					{
						"sp": "Florges",
						"w": .134,
						"n": 4
					},
					{
						"sp": "Shadow Feraligatr",
						"w": .104,
						"n": 3
					},
					{
						"sp": "Shadow Snorlax",
						"w": .104,
						"n": 3
					},
					{
						"sp": "Feraligatr",
						"w": .075,
						"n": 2
					},
					{
						"sp": "Jellicent",
						"w": .075,
						"n": 2
					}
				],
				"florges": [
					{
						"sp": "Skeledirge",
						"w": .216,
						"n": 5
					},
					{
						"sp": "Empoleon",
						"w": .098,
						"n": 2
					},
					{
						"sp": "Kommo-o",
						"w": .098,
						"n": 2
					},
					{
						"sp": "Feraligatr",
						"w": .098,
						"n": 2
					}
				],
				"corviknight": [{
					"sp": "Skeledirge",
					"w": .102,
					"n": 2
				}, {
					"sp": "Tinkaton",
					"w": .102,
					"n": 2
				}],
				"virizion": [
					{
						"sp": "Feraligatr",
						"w": .2,
						"n": 4
					},
					{
						"sp": "Ampharos",
						"w": .156,
						"n": 3
					},
					{
						"sp": "Florges",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Skeledirge",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Shadow Greninja",
						"w": .111,
						"n": 2
					}
				],
				"kommo-o": [
					{
						"sp": "Empoleon",
						"w": .179,
						"n": 3
					},
					{
						"sp": "Typhlosion",
						"w": .128,
						"n": 2
					},
					{
						"sp": "Tinkaton",
						"w": .128,
						"n": 2
					},
					{
						"sp": "Blastoise",
						"w": .128,
						"n": 2
					}
				],
				"guzzlord": [{
					"sp": "Typhlosion",
					"w": .128,
					"n": 2
				}],
				"shadow feraligatr": [
					{
						"sp": "Skeledirge",
						"w": .179,
						"n": 3
					},
					{
						"sp": "Corviknight",
						"w": .128,
						"n": 2
					},
					{
						"sp": "Regidrago",
						"w": .128,
						"n": 2
					},
					{
						"sp": "Florges",
						"w": .128,
						"n": 2
					}
				],
				"giratina (altered)": [
					{
						"sp": "Feraligatr",
						"w": .189,
						"n": 3
					},
					{
						"sp": "Swampert",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Skeledirge",
						"w": .135,
						"n": 2
					}
				],
				"skeledirge": [{
					"sp": "Guzzlord",
					"w": .212,
					"n": 3
				}],
				"jellicent": [{
					"sp": "Moltres (Galarian)",
					"w": .152,
					"n": 2
				}],
				"seismitoad": [{
					"sp": "Skeledirge",
					"w": .152,
					"n": 2
				}],
				"empoleon": [{
					"sp": "Skeledirge",
					"w": .152,
					"n": 2
				}, {
					"sp": "Feraligatr",
					"w": .152,
					"n": 2
				}],
				"dusknoir": [{
					"sp": "Empoleon",
					"w": .172,
					"n": 2
				}],
				"feraligatr": [{
					"sp": "Tinkaton",
					"w": .2,
					"n": 2
				}],
				"greninja": [{
					"sp": "Giratina (Altered)",
					"w": .238,
					"n": 2
				}, {
					"sp": "Tinkaton",
					"w": .238,
					"n": 2
				}],
				"regidrago": [{
					"sp": "Skeledirge",
					"w": .429,
					"n": 4
				}],
				"shadow golurk": [{
					"sp": "Tinkaton",
					"w": .238,
					"n": 2
				}],
				"shadow ampharos": [{
					"sp": "Charizard",
					"w": .238,
					"n": 2
				}],
				"shadow giratina (altered)": [{
					"sp": "Empoleon",
					"w": .294,
					"n": 2
				}],
				"primarina": [{
					"sp": "Giratina (Altered)",
					"w": .412,
					"n": 3
				}, {
					"sp": "Florges",
					"w": .294,
					"n": 2
				}]
			},
			"byPair": {
				"florges|skeledirge": [
					{
						"sp": "Ampharos",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Kommo-o",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Shadow Lapras",
						"w": .241,
						"n": 1
					}
				],
				"virizion|feraligatr": [
					{
						"sp": "Skeledirge",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Typhlosion",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Ampharos",
						"w": .241,
						"n": 1
					}
				],
				"tinkaton|skeledirge": [
					{
						"sp": "Shadow Greninja",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Mewtwo (Armored)",
						"w": .241,
						"n": 1
					},
					{
						"sp": "Goodra",
						"w": .241,
						"n": 1
					}
				],
				"melmetal|florges": [
					{
						"sp": "Feraligatr",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Shadow Feraligatr",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Shadow Swampert",
						"w": .292,
						"n": 1
					}
				],
				"ampharos|skeledirge": [
					{
						"sp": "Feraligatr",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Primarina",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Shadow Walrein",
						"w": .292,
						"n": 1
					}
				],
				"ampharos|shadow typhlosion": [
					{
						"sp": "Shadow Feraligatr",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Guzzlord",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Florges",
						"w": .292,
						"n": 1
					}
				],
				"kommo-o|typhlosion": [{
					"sp": "Empoleon",
					"w": .632,
					"n": 2
				}],
				"florges|empoleon": [{
					"sp": "Greninja",
					"w": .368,
					"n": 1
				}, {
					"sp": "Feraligatr",
					"w": .368,
					"n": 1
				}],
				"greninja|giratina (altered)": [{
					"sp": "Tinkaton",
					"w": .368,
					"n": 1
				}, {
					"sp": "Mewtwo (Armored)",
					"w": .368,
					"n": 1
				}],
				"shadow giratina (altered)|empoleon": [{
					"sp": "Shadow Nidoqueen",
					"w": .368,
					"n": 1
				}, {
					"sp": "Florges",
					"w": .368,
					"n": 1
				}],
				"primarina|florges": [{
					"sp": "Giratina (Altered)",
					"w": .632,
					"n": 2
				}],
				"skeledirge|guzzlord": [{
					"sp": "Lapras",
					"w": .368,
					"n": 1
				}, {
					"sp": "Ampharos",
					"w": .368,
					"n": 1
				}],
				"shadow feraligatr|regidrago": [{
					"sp": "Skeledirge",
					"w": .632,
					"n": 2
				}],
				"virizion|ampharos": [{
					"sp": "Shadow Greninja",
					"w": .368,
					"n": 1
				}, {
					"sp": "Swampert",
					"w": .368,
					"n": 1
				}],
				"shadow golurk|tinkaton": [{
					"sp": "Moltres (Galarian)",
					"w": .368,
					"n": 1
				}, {
					"sp": "Dondozo",
					"w": .368,
					"n": 1
				}],
				"regidrago|skeledirge": [{
					"sp": "Primarina",
					"w": .368,
					"n": 1
				}, {
					"sp": "Lapras",
					"w": .368,
					"n": 1
				}],
				"kommo-o|blastoise": [{
					"sp": "Clefable",
					"w": .368,
					"n": 1
				}, {
					"sp": "Jirachi",
					"w": .368,
					"n": 1
				}],
				"corviknight|tinkaton": [{
					"sp": "Swampert",
					"w": .368,
					"n": 1
				}, {
					"sp": "Seismitoad",
					"w": .368,
					"n": 1
				}],
				"melmetal|shadow feraligatr": [{
					"sp": "Shadow Snorlax",
					"w": .368,
					"n": 1
				}, {
					"sp": "Florges",
					"w": .368,
					"n": 1
				}],
				"tinkaton|shadow feraligatr": [{
					"sp": "Skeledirge",
					"w": .368,
					"n": 1
				}, {
					"sp": "Moltres (Galarian)",
					"w": .368,
					"n": 1
				}],
				"tinkaton|feraligatr": [{
					"sp": "Shadow Dusknoir",
					"w": .368,
					"n": 1
				}, {
					"sp": "Virizion",
					"w": .368,
					"n": 1
				}],
				"shadow ampharos|charizard": [{
					"sp": "Cresselia",
					"w": .368,
					"n": 1
				}, {
					"sp": "Empoleon",
					"w": .368,
					"n": 1
				}],
				"giratina (altered)|feraligatr": [{
					"sp": "Skeledirge",
					"w": .632,
					"n": 2
				}]
			},
			"battles": 325
		},
		"GREAT LEAGUE": {
			"byLead": {
				"charjabug": [{
					"sp": "Jellicent",
					"w": .217,
					"n": 2
				}],
				"melmetal": [{
					"sp": "Azumarill",
					"w": .294,
					"n": 2
				}],
				"dunsparce": [
					{
						"sp": "Ferrothorn",
						"w": .273,
						"n": 1
					},
					{
						"sp": "Jumpluff",
						"w": .273,
						"n": 1
					},
					{
						"sp": "Shadow Blastoise",
						"w": .273,
						"n": 1
					}
				],
				"dusknoir": [{
					"sp": "Cradily",
					"w": .333,
					"n": 1
				}, {
					"sp": "Lanturn",
					"w": .333,
					"n": 1
				}],
				"abomasnow": [{
					"sp": "Azumarill",
					"w": .333,
					"n": 1
				}, {
					"sp": "Talonflame",
					"w": .333,
					"n": 1
				}],
				"annihilape": [{
					"sp": "Umbreon",
					"w": .333,
					"n": 1
				}, {
					"sp": "Tinkaton",
					"w": .333,
					"n": 1
				}],
				"ninetales (alolan)": [{
					"sp": "Dubwool",
					"w": .333,
					"n": 1
				}, {
					"sp": "Politoed",
					"w": .333,
					"n": 1
				}],
				"solrock": [{
					"sp": "Morpeko",
					"w": .333,
					"n": 1
				}, {
					"sp": "Clodsire",
					"w": .333,
					"n": 1
				}],
				"thievul": [{
					"sp": "Corviknight",
					"w": .333,
					"n": 1
				}, {
					"sp": "Kanto Ninetales",
					"w": .333,
					"n": 1
				}],
				"stunfisk": [{
					"sp": "Raichu",
					"w": .333,
					"n": 1
				}, {
					"sp": "Azumarill",
					"w": .333,
					"n": 1
				}],
				"slowbro": [{
					"sp": "Magcargo",
					"w": .333,
					"n": 1
				}, {
					"sp": "Cloyster",
					"w": .333,
					"n": 1
				}],
				"diggersby": [{
					"sp": "Muk (Alolan)",
					"w": .333,
					"n": 1
				}, {
					"sp": "Castform",
					"w": .333,
					"n": 1
				}],
				"decidueye (hisuian)": [{
					"sp": "Nidoqueen",
					"w": .333,
					"n": 1
				}, {
					"sp": "Shadow Obstagoon",
					"w": .333,
					"n": 1
				}],
				"shadow greninja": [{
					"sp": "Skeledirge",
					"w": .333,
					"n": 1
				}, {
					"sp": "Nidoqueen",
					"w": .333,
					"n": 1
				}],
				"azumarill": [{
					"sp": "Mimikyu",
					"w": .333,
					"n": 1
				}, {
					"sp": "Charjabug",
					"w": .333,
					"n": 1
				}],
				"whiscash": [{
					"sp": "Oranguru",
					"w": .333,
					"n": 1
				}, {
					"sp": "Talonflame",
					"w": .333,
					"n": 1
				}],
				"cradily": [{
					"sp": "Azumarill",
					"w": .333,
					"n": 1
				}, {
					"sp": "Registeel",
					"w": .333,
					"n": 1
				}],
				"talonflame": [{
					"sp": "Tinkaton",
					"w": .333,
					"n": 1
				}, {
					"sp": "Morpeko",
					"w": .333,
					"n": 1
				}],
				"malamar": [{
					"sp": "Jellicent",
					"w": .333,
					"n": 1
				}, {
					"sp": "Wigglytuff",
					"w": .333,
					"n": 1
				}],
				"venusaur": [{
					"sp": "Swampert",
					"w": .333,
					"n": 1
				}, {
					"sp": "Lapras",
					"w": .333,
					"n": 1
				}],
				"shiinotic": [{
					"sp": "Cramorant",
					"w": .333,
					"n": 1
				}, {
					"sp": "Skeledirge",
					"w": .333,
					"n": 1
				}],
				"milotic": [{
					"sp": "Corviknight",
					"w": .333,
					"n": 1
				}, {
					"sp": "Shadow Drifblim",
					"w": .333,
					"n": 1
				}],
				"marowak": [{
					"sp": "Ferrothorn",
					"w": .333,
					"n": 1
				}, {
					"sp": "Greninja",
					"w": .333,
					"n": 1
				}]
			},
			"byPair": { "melmetal|azumarill": [{
				"sp": "Altaria",
				"w": .368,
				"n": 1
			}, {
				"sp": "Shadow Sableye",
				"w": .368,
				"n": 1
			}] },
			"battles": 81
		},
		"MASTER LEAGUE": {
			"byLead": {
				"zacian (crowned sword)": [
					{
						"sp": "Palkia (Origin)",
						"w": .29,
						"n": 22
					},
					{
						"sp": "Kyogre",
						"w": .097,
						"n": 7
					},
					{
						"sp": "Kyurem (White)",
						"w": .097,
						"n": 7
					},
					{
						"sp": "Necrozma (Dawn Wings)",
						"w": .084,
						"n": 6
					},
					{
						"sp": "Kyurem (Black)",
						"w": .084,
						"n": 6
					}
				],
				"palkia (origin)": [
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .241,
						"n": 9
					},
					{
						"sp": "Ho-Oh",
						"w": .165,
						"n": 6
					},
					{
						"sp": "Metagross",
						"w": .114,
						"n": 4
					},
					{
						"sp": "Kyurem (White)",
						"w": .089,
						"n": 3
					},
					{
						"sp": "Ursaluna",
						"w": .063,
						"n": 2
					}
				],
				"kyurem (white)": [
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .298,
						"n": 8
					},
					{
						"sp": "Kyogre",
						"w": .228,
						"n": 6
					},
					{
						"sp": "Palkia (Origin)",
						"w": .158,
						"n": 4
					},
					{
						"sp": "Lugia",
						"w": .088,
						"n": 2
					}
				],
				"keldeo (resolute)": [
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .2,
						"n": 4
					},
					{
						"sp": "Xerneas",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Palkia (Origin)",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Reshiram",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Lugia",
						"w": .111,
						"n": 2
					}
				],
				"xerneas": [
					{
						"sp": "Reshiram",
						"w": .244,
						"n": 5
					},
					{
						"sp": "Zekrom",
						"w": .156,
						"n": 3
					},
					{
						"sp": "Palkia (Origin)",
						"w": .156,
						"n": 3
					},
					{
						"sp": "Kyogre",
						"w": .111,
						"n": 2
					},
					{
						"sp": "Keldeo (Resolute)",
						"w": .111,
						"n": 2
					}
				],
				"dialga (origin)": [
					{
						"sp": "Palkia (Origin)",
						"w": .256,
						"n": 5
					},
					{
						"sp": "Kyogre",
						"w": .163,
						"n": 3
					},
					{
						"sp": "Groudon",
						"w": .116,
						"n": 2
					},
					{
						"sp": "Lugia",
						"w": .116,
						"n": 2
					}
				],
				"shadow mewtwo": [
					{
						"sp": "Ho-Oh",
						"w": .171,
						"n": 3
					},
					{
						"sp": "Kyurem (Black)",
						"w": .122,
						"n": 2
					},
					{
						"sp": "Kyurem (White)",
						"w": .122,
						"n": 2
					}
				],
				"lunala": [
					{
						"sp": "Palkia (Origin)",
						"w": .22,
						"n": 4
					},
					{
						"sp": "Dialga (Origin)",
						"w": .22,
						"n": 4
					},
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .122,
						"n": 2
					},
					{
						"sp": "Kyogre",
						"w": .122,
						"n": 2
					},
					{
						"sp": "Xerneas",
						"w": .122,
						"n": 2
					}
				],
				"zekrom": [
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .189,
						"n": 3
					},
					{
						"sp": "Kyurem (White)",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Lunala",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Palkia (Origin)",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Metagross",
						"w": .135,
						"n": 2
					}
				],
				"metagross": [
					{
						"sp": "Palkia (Origin)",
						"w": .297,
						"n": 5
					},
					{
						"sp": "Kyurem (White)",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Keldeo (Resolute)",
						"w": .135,
						"n": 2
					},
					{
						"sp": "Kyogre",
						"w": .135,
						"n": 2
					}
				],
				"kyogre": [
					{
						"sp": "Zacian (Crowned Sword)",
						"w": .226,
						"n": 3
					},
					{
						"sp": "Kyurem (White)",
						"w": .161,
						"n": 2
					},
					{
						"sp": "Xerneas",
						"w": .161,
						"n": 2
					},
					{
						"sp": "Dialga (Origin)",
						"w": .161,
						"n": 2
					}
				],
				"shadow garchomp": [
					{
						"sp": "Rhyperior",
						"w": .2,
						"n": 2
					},
					{
						"sp": "Lunala",
						"w": .2,
						"n": 2
					},
					{
						"sp": "Palkia (Origin)",
						"w": .2,
						"n": 2
					}
				],
				"ursaluna": [
					{
						"sp": "Kyogre",
						"w": .28,
						"n": 3
					},
					{
						"sp": "Metagross",
						"w": .2,
						"n": 2
					},
					{
						"sp": "Palkia (Origin)",
						"w": .2,
						"n": 2
					}
				],
				"groudon": [{
					"sp": "Zacian (Crowned Sword)",
					"w": .238,
					"n": 2
				}, {
					"sp": "Kyogre",
					"w": .238,
					"n": 2
				}],
				"reshiram": [{
					"sp": "Palkia (Origin)",
					"w": .238,
					"n": 2
				}],
				"mewtwo": [{
					"sp": "Zacian (Crowned Sword)",
					"w": .238,
					"n": 2
				}, {
					"sp": "Kyurem (White)",
					"w": .238,
					"n": 2
				}],
				"kyurem (black)": [{
					"sp": "Ho-Oh",
					"w": .263,
					"n": 2
				}],
				"landorus (therian)": [{
					"sp": "Zacian (Crowned Sword)",
					"w": .294,
					"n": 2
				}],
				"zacian (crowned)": [{
					"sp": "Kyurem (White)",
					"w": .385,
					"n": 2
				}],
				"gyarados (mega)": [{
					"sp": "Landorus (Therian)",
					"w": .333,
					"n": 1
				}, {
					"sp": "Togekiss",
					"w": .333,
					"n": 1
				}],
				"tyranitar (mega)": [{
					"sp": "Zeraora",
					"w": .333,
					"n": 1
				}, {
					"sp": "Thundurus (Incarnate)",
					"w": .333,
					"n": 1
				}],
				"dragonite (mega)": [{
					"sp": "Metagross",
					"w": .333,
					"n": 1
				}, {
					"sp": "Groudon",
					"w": .333,
					"n": 1
				}],
				"garchomp (mega)": [{
					"sp": "Zacian (Crowned)",
					"w": .333,
					"n": 1
				}, {
					"sp": "Palkia (Origin)",
					"w": .333,
					"n": 1
				}]
			},
			"byPair": {
				"zacian (crowned sword)|palkia (origin)": [
					{
						"sp": "Kyurem (Black)",
						"w": .187,
						"n": 2
					},
					{
						"sp": "Ho-Oh",
						"w": .109,
						"n": 1
					},
					{
						"sp": "Metagross",
						"w": .109,
						"n": 1
					}
				],
				"palkia (origin)|zacian (crowned sword)": [
					{
						"sp": "Metagross",
						"w": .436,
						"n": 3
					},
					{
						"sp": "Ho-Oh",
						"w": .308,
						"n": 2
					},
					{
						"sp": "Kyurem (White)",
						"w": .179,
						"n": 1
					}
				],
				"zacian (crowned sword)|necrozma (dawn wings)": [
					{
						"sp": "Palkia (Origin)",
						"w": .353,
						"n": 2
					},
					{
						"sp": "Kyurem (White)",
						"w": .353,
						"n": 2
					},
					{
						"sp": "Zygarde",
						"w": .206,
						"n": 1
					}
				],
				"metagross|palkia (origin)": [
					{
						"sp": "Keldeo (Resolute)",
						"w": .353,
						"n": 2
					},
					{
						"sp": "Kyurem (White)",
						"w": .206,
						"n": 1
					},
					{
						"sp": "Reshiram",
						"w": .206,
						"n": 1
					}
				],
				"kyurem (white)|kyogre": [{
					"sp": "Zacian (Crowned Sword)",
					"w": .586,
					"n": 3
				}, {
					"sp": "Metagross",
					"w": .241,
					"n": 1
				}],
				"xerneas|reshiram": [{
					"sp": "Zekrom",
					"w": .586,
					"n": 3
				}, {
					"sp": "Palkia (Origin)",
					"w": .241,
					"n": 1
				}],
				"kyurem (white)|zacian (crowned sword)": [{
					"sp": "Kyogre",
					"w": .414,
					"n": 2
				}, {
					"sp": "Palkia (Origin)",
					"w": .414,
					"n": 2
				}],
				"shadow mewtwo|ho-oh": [
					{
						"sp": "Kyogre",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Garchomp",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Kyurem (White)",
						"w": .292,
						"n": 1
					}
				],
				"dialga (origin)|kyogre": [
					{
						"sp": "Shadow Rhyperior",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Lunala",
						"w": .292,
						"n": 1
					},
					{
						"sp": "Palkia (Origin)",
						"w": .292,
						"n": 1
					}
				],
				"zacian (crowned sword)|kyurem (black)": [{
					"sp": "Shadow Mewtwo",
					"w": .5,
					"n": 2
				}, {
					"sp": "Palkia (Origin)",
					"w": .292,
					"n": 1
				}],
				"zacian (crowned sword)|kyogre": [{
					"sp": "Palkia (Origin)",
					"w": .5,
					"n": 2
				}, {
					"sp": "Kyurem (Black)",
					"w": .292,
					"n": 1
				}],
				"zacian (crowned sword)|lunala": [{
					"sp": "Palkia (Origin)",
					"w": .5,
					"n": 2
				}, {
					"sp": "Keldeo (Resolute)",
					"w": .292,
					"n": 1
				}],
				"zacian (crowned)|kyurem (white)": [{
					"sp": "Mewtwo (Mega Y)",
					"w": .368,
					"n": 1
				}, {
					"sp": "Palkia (Origin)",
					"w": .368,
					"n": 1
				}],
				"lunala|zacian (crowned sword)": [{
					"sp": "Palkia (Origin)",
					"w": .632,
					"n": 2
				}],
				"dialga (origin)|palkia (origin)": [{
					"sp": "Yveltal",
					"w": .368,
					"n": 1
				}, {
					"sp": "Groudon",
					"w": .368,
					"n": 1
				}],
				"keldeo (resolute)|zacian (crowned sword)": [{
					"sp": "Xerneas",
					"w": .632,
					"n": 2
				}],
				"kyogre|xerneas": [{
					"sp": "Reshiram",
					"w": .368,
					"n": 1
				}, {
					"sp": "Zacian (Crowned Sword)",
					"w": .368,
					"n": 1
				}],
				"zacian (crowned sword)|ho-oh": [{
					"sp": "Kyogre",
					"w": .368,
					"n": 1
				}, {
					"sp": "Palkia (Origin)",
					"w": .368,
					"n": 1
				}],
				"palkia (origin)|ho-oh": [{
					"sp": "Zacian (Crowned Sword)",
					"w": .368,
					"n": 1
				}, {
					"sp": "Xerneas",
					"w": .368,
					"n": 1
				}],
				"landorus (therian)|zacian (crowned sword)": [{
					"sp": "Palkia (Origin)",
					"w": .368,
					"n": 1
				}, {
					"sp": "Eternatus",
					"w": .368,
					"n": 1
				}],
				"xerneas|kyogre": [{
					"sp": "Groudon",
					"w": .368,
					"n": 1
				}, {
					"sp": "Reshiram",
					"w": .368,
					"n": 1
				}],
				"ursaluna|metagross": [{
					"sp": "Kyurem (White)",
					"w": .368,
					"n": 1
				}, {
					"sp": "Kyogre",
					"w": .368,
					"n": 1
				}],
				"kyurem (white)|palkia (origin)": [{
					"sp": "Reshiram",
					"w": .368,
					"n": 1
				}, {
					"sp": "Lugia",
					"w": .368,
					"n": 1
				}],
				"mewtwo|zacian (crowned sword)": [{
					"sp": "Kyurem (White)",
					"w": .632,
					"n": 2
				}]
			},
			"battles": 212
		},
		"LITTLE LEAGUE": {
			"byLead": {
				"nidoqueen": [{
					"sp": "Azumarill",
					"w": .385,
					"n": 2
				}],
				"muk (alolan)": [{
					"sp": "Shadow Scizor",
					"w": .333,
					"n": 1
				}, {
					"sp": "Doublade",
					"w": .333,
					"n": 1
				}],
				"clodsire": [{
					"sp": "Dedenne",
					"w": .333,
					"n": 1
				}, {
					"sp": "Golbat",
					"w": .333,
					"n": 1
				}],
				"shadow sableye": [{
					"sp": "Nidoqueen",
					"w": .333,
					"n": 1
				}, {
					"sp": "Tinkaton",
					"w": .333,
					"n": 1
				}],
				"lokix": [{
					"sp": "Tinkaton",
					"w": .333,
					"n": 1
				}, {
					"sp": "Togekiss",
					"w": .333,
					"n": 1
				}],
				"gardevoir": [{
					"sp": "Shadow Toxicroak",
					"w": .333,
					"n": 1
				}, {
					"sp": "Shadow Cacturne",
					"w": .333,
					"n": 1
				}],
				"shadow forretress": [{
					"sp": "Shadow Drapion",
					"w": .333,
					"n": 1
				}, {
					"sp": "Clodsire",
					"w": .333,
					"n": 1
				}],
				"jellicent": [{
					"sp": "Shadow Trevenant",
					"w": .333,
					"n": 1
				}, {
					"sp": "Thievul",
					"w": .333,
					"n": 1
				}],
				"morpeko": [{
					"sp": "Shadow Forretress",
					"w": .333,
					"n": 1
				}, {
					"sp": "Mimikyu",
					"w": .333,
					"n": 1
				}],
				"shadow dusknoir": [{
					"sp": "Azumarill",
					"w": .333,
					"n": 1
				}, {
					"sp": "Mawile",
					"w": .333,
					"n": 1
				}],
				"haunter": [{
					"sp": "Wigglytuff",
					"w": .333,
					"n": 1
				}, {
					"sp": "Crustle",
					"w": .333,
					"n": 1
				}],
				"persian": [{
					"sp": "Shadow Forretress",
					"w": .333,
					"n": 1
				}, {
					"sp": "Tentacruel",
					"w": .333,
					"n": 1
				}],
				"cramorant": [{
					"sp": "Shadow Kanto Ninetales",
					"w": .333,
					"n": 1
				}, {
					"sp": "Marowak",
					"w": .333,
					"n": 1
				}]
			},
			"byPair": {},
			"battles": 17
		}
	}
};
const clampNum = (v, def, lo, hi) => {
	const n = typeof v === "number" ? v : Number(v);
	if (!Number.isFinite(n)) return def;
	return Math.max(lo, Math.min(hi, n));
};
function sanitizeAndClampCoachModel(raw) {
	const def = BUNDLED_COACH_MODEL_DEFAULTS;
	if (!raw || typeof raw !== "object") return def;
	const obj = raw;
	if (Number(obj.modelSchemaVersion) !== 1) return def;
	const rw = obj.winProbWeights && typeof obj.winProbWeights === "object" ? obj.winProbWeights : {};
	const dw = def.winProbWeights;
	const winProbWeights = {
		bias: clampNum(rw.bias, dw.bias, -1.2, 1.2),
		activeBr: clampNum(rw.activeBr, dw.activeBr, .08, 1.5),
		activeHp: clampNum(rw.activeHp, dw.activeHp, .2, 2.5),
		activeEnergyReady: clampNum(rw.activeEnergyReady, dw.activeEnergyReady, .05, 1.8),
		shieldLead: clampNum(rw.shieldLead, dw.shieldLead, .1, 2),
		shieldMid: clampNum(rw.shieldMid, dw.shieldMid, .15, 2.2),
		shieldEnd: clampNum(rw.shieldEnd, dw.shieldEnd, .2, 2.5),
		aliveDiff: clampNum(rw.aliveDiff, dw.aliveDiff, .3, 2.6),
		totalHpDiff: clampNum(rw.totalHpDiff, dw.totalHpDiff, .15, 2),
		backlineAlign: clampNum(rw.backlineAlign, dw.backlineAlign, .1, 1.8),
		swapLock: clampNum(rw.swapLock, dw.swapLock, .05, 1.8),
		buffStageNet: clampNum(rw.buffStageNet, dw.buffStageNet, .08, 1.8),
		koRace: clampNum(rw.koRace, dw.koRace, .04, 1.8),
		benchBankedEnergy: clampNum(rw.benchBankedEnergy, dw.benchBankedEnergy, .04, 1.5),
		switchAdvantage: clampNum(rw.switchAdvantage, dw.switchAdvantage, .04, 1.5)
	};
	const rawCal = obj.leagueCalibration && typeof obj.leagueCalibration === "object" ? obj.leagueCalibration : {};
	const leagueCalibration = { ...def.leagueCalibration };
	for (const [k, val] of Object.entries(rawCal)) {
		if (!val || typeof val !== "object") continue;
		const ce = val;
		leagueCalibration[k.toUpperCase()] = {
			scale: clampNum(ce.scale, 1, .65, 1.4),
			bias: clampNum(ce.bias, 0, -.45, .45),
			battles: Math.max(0, Math.round(clampNum(ce.battles, 0, 0, 1e6)))
		};
	}
	const rs = obj.oppShieldPolicy && typeof obj.oppShieldPolicy === "object" ? obj.oppShieldPolicy : {};
	const rsw = rs.weights && typeof rs.weights === "object" ? rs.weights : {};
	const dsw = def.oppShieldPolicy.weights;
	const oppShieldPolicy = {
		sampleCount: Math.max(0, Math.round(clampNum(rs.sampleCount, def.oppShieldPolicy.sampleCount, 0, 1e6))),
		shieldRatePct: clampNum(rs.shieldRatePct, def.oppShieldPolicy.shieldRatePct, 5, 95),
		bias: clampNum(rs.bias, def.oppShieldPolicy.bias, -3.5, 2.5),
		weights: {
			dmgFracOfHp: clampNum(rsw.dmgFracOfHp, dsw.dmgFracOfHp, 0, 3),
			rawDmgFrac: clampNum(rsw.rawDmgFrac, dsw.rawDmgFrac, -.5, 2.5),
			isLethal: clampNum(rsw.isLethal, dsw.isLethal, .2, 3.5),
			has2Shields: clampNum(rsw.has2Shields, dsw.has2Shields, -.5, 2),
			isBaitMove: clampNum(rsw.isBaitMove, dsw.isBaitMove, -2.5, .5),
			oppEnergyReady: clampNum(rsw.oppEnergyReady, dsw.oppEnergyReady, -.8, 1.8)
		}
	};
	const rop = obj.oppStrategyProfile && typeof obj.oppStrategyProfile === "object" ? obj.oppStrategyProfile : {};
	const dop = def.oppStrategyProfile;
	const oppStrategyProfile = {
		baitRateWithShields: clampNum(rop.baitRateWithShields, dop.baitRateWithShields, .2, .9),
		nukeRateNoShields: clampNum(rop.nukeRateNoShields, dop.nukeRateNoShields, .3, .95),
		counterSwapBrDropMedian: Math.round(clampNum(rop.counterSwapBrDropMedian, dop.counterSwapBrDropMedian, 55, 160)),
		minimaxRationalityAlpha: clampNum(rop.minimaxRationalityAlpha, dop.minimaxRationalityAlpha, .35, .95),
		oppCatchAttemptRate: clampNum(rop.oppCatchAttemptRate, dop.oppCatchAttemptRate ?? .22, .08, .55),
		oppOptimalTimingRate: clampNum(rop.oppOptimalTimingRate, dop.oppOptimalTimingRate ?? .62, .25, .92)
	};
	const rtc = obj.tacticalCoach && typeof obj.tacticalCoach === "object" ? obj.tacticalCoach : {};
	const dtc = def.tacticalCoach;
	const tacticalCoach = {
		abbLeadStayMinBr: Math.round(clampNum(rtc.abbLeadStayMinBr, dtc.abbLeadStayMinBr, 520, 610)),
		abbBaitMinBr: Math.round(clampNum(rtc.abbBaitMinBr, dtc.abbBaitMinBr, 430, 510)),
		abcLeadStayMinBr: Math.round(clampNum(rtc.abcLeadStayMinBr, dtc.abcLeadStayMinBr, 515, 595)),
		abcSoftLoseMinBr: Math.round(clampNum(rtc.abcSoftLoseMinBr, dtc.abcSoftLoseMinBr, 445, 515)),
		duoLeadStayMinBr: Math.round(clampNum(rtc.duoLeadStayMinBr, dtc.duoLeadStayMinBr ?? 540, 480, 620)),
		duoSoftLoseMinBr: Math.round(clampNum(rtc.duoSoftLoseMinBr, dtc.duoSoftLoseMinBr ?? 480, 400, 540)),
		shieldLethalMarginPct: Math.round(clampNum(rtc.shieldLethalMarginPct, dtc.shieldLethalMarginPct, 2, 12)),
		counterSwapGainThreshold: Math.round(clampNum(rtc.counterSwapGainThreshold, dtc.counterSwapGainThreshold, 30, 80))
	};
	const rawCo = obj.backlineCoOccurrence && typeof obj.backlineCoOccurrence === "object" ? obj.backlineCoOccurrence : {};
	const backlineCoOccurrence = {};
	for (const [lgKey, lgVal] of Object.entries(rawCo)) {
		if (!lgVal || typeof lgVal !== "object") continue;
		const lv = lgVal;
		const byLead = {};
		const byPair = {};
		const parseBucket = (src, out) => {
			if (!src || typeof src !== "object") return;
			for (const [k, arr] of Object.entries(src)) {
				if (!Array.isArray(arr)) continue;
				const cleanArr = arr.map((e) => {
					if (!e || typeof e !== "object") return null;
					const eo = e;
					const sp = String(eo.sp || "").trim();
					if (!sp) return null;
					return {
						sp,
						w: clampNum(eo.w, .1, .01, .99),
						n: Math.max(1, Math.round(clampNum(eo.n, 1, 1, 1e5)))
					};
				}).filter((x) => Boolean(x)).slice(0, 6);
				if (cleanArr.length > 0) out[k.toLowerCase()] = cleanArr;
			}
		};
		parseBucket(lv.byLead, byLead);
		parseBucket(lv.byPair, byPair);
		backlineCoOccurrence[lgKey.toUpperCase()] = {
			byLead,
			byPair,
			battles: Math.max(0, Math.round(clampNum(lv.battles, 0, 0, 1e6)))
		};
	}
	return {
		modelSchemaVersion: 1,
		modelId: String(obj.modelId || def.modelId).slice(0, 64),
		trainedAt: String(obj.trainedAt || def.trainedAt),
		battlesUsed: Math.max(0, Math.round(clampNum(obj.battlesUsed, def.battlesUsed, 0, 1e6))),
		backlineBattlesUsed: Math.max(0, Math.round(clampNum(obj.backlineBattlesUsed, def.backlineBattlesUsed, 0, 1e6))),
		samplesUsed: Math.max(0, Math.round(clampNum(obj.samplesUsed, def.samplesUsed, 0, 1e7))),
		winProbWeights,
		leagueCalibration,
		oppShieldPolicy,
		oppStrategyProfile,
		tacticalCoach,
		backlineCoOccurrence: Object.keys(backlineCoOccurrence).length > 0 ? backlineCoOccurrence : def.backlineCoOccurrence
	};
}
export { BUNDLED_COACH_MODEL_DEFAULTS, computeCanonicalTeamContentSig, computeClutchHighlightWindow, computeVaultTeamsDigest, sanitizeAndClampCoachModel };
