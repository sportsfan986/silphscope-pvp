export interface CoachWinProbWeights {
  bias: number;
  activeBr: number;
  activeHp: number;
  activeEnergyReady: number;
  shieldLead: number;
  shieldMid: number;
  shieldEnd: number;
  aliveDiff: number;
  totalHpDiff: number;
  backlineAlign: number;
  swapLock: number;
  buffStageNet: number;
  koRace: number;
  benchBankedEnergy: number;
  switchAdvantage: number;
}

export interface CoachLeagueCalibrationEntry {
  scale: number;
  bias: number;
  battles: number;
}

export interface CoachShieldPolicy {
  sampleCount: number;
  shieldRatePct: number;
  bias: number;
  weights: {
    dmgFracOfHp: number;
    rawDmgFrac: number;
    isLethal: number;
    has2Shields: number;
    isBaitMove: number;
    oppEnergyReady: number;
  };
}

export interface CoachOppStrategyProfile {
  baitRateWithShields: number;
  nukeRateNoShields: number;
  counterSwapBrDropMedian: number;
  minimaxRationalityAlpha: number;
  oppCatchAttemptRate?: number;
  oppOptimalTimingRate?: number;
}

export interface CoachTacticalThresholds {
  abbLeadStayMinBr: number;
  abbBaitMinBr: number;
  abcLeadStayMinBr: number;
  abcSoftLoseMinBr: number;
  duoLeadStayMinBr: number;
  duoSoftLoseMinBr: number;
  shieldLethalMarginPct: number;
  counterSwapGainThreshold: number;
}

export interface CoachPriorEntry {
  sp: string;
  w: number;
  n: number;
}

export interface CoachLeagueBacklinePriors {
  byLead: Record<string, CoachPriorEntry[]>;
  byPair: Record<string, CoachPriorEntry[]>;
  battles: number;
}

export interface CoachModelPack {
  modelSchemaVersion: number;
  modelId: string;
  trainedAt: string;
  battlesUsed: number;
  backlineBattlesUsed: number;
  samplesUsed: number;
  promotion?: {
    eligible: boolean;
    brierImprovement: number;
    eceImprovement: number;
    reason: string;
  };
  cvMetrics?: {
    legacy: { brierScore: number; logLoss: number; ece: number; accuracyPct: number };
    trained: { brierScore: number; logLoss: number; ece: number; accuracyPct: number };
  };
  winProbWeights: CoachWinProbWeights;
  leagueCalibration: Record<string, CoachLeagueCalibrationEntry>;
  oppShieldPolicy: CoachShieldPolicy;
  oppStrategyProfile: CoachOppStrategyProfile;
  tacticalCoach: CoachTacticalThresholds;
  backlineCoOccurrence: Record<string, CoachLeagueBacklinePriors>;
}

/* TRAINER_MODEL_START */
export const BUNDLED_COACH_MODEL_DEFAULTS: CoachModelPack = {
  "modelSchemaVersion": 1,
  "modelId": "coach_v1_20261129_248b",
  "trainedAt": "2026-11-29T13:18:57.177Z",
  "battlesUsed": 248,
  "backlineBattlesUsed": 620,
  "samplesUsed": 4488,
  "promotion": {
    "eligible": true,
    "brierImprovement": 0.0108,
    "eceImprovement": 0.0384,
    "reason": "CV Brier improved by +0.0108 (0.226 -> 0.2152)"
  },
  "cvMetrics": {
    "legacy": {
      "brierScore": 0.226,
      "logLoss": 0.6457,
      "ece": 0.0837,
      "accuracyPct": 63.5
    },
    "trained": {
      "brierScore": 0.2152,
      "logLoss": 0.6206,
      "ece": 0.0453,
      "accuracyPct": 65.6
    }
  },
  "winProbWeights": {
    "bias": 0,
    "activeBr": 0.1,
    "activeHp": 0.5209,
    "activeEnergyReady": 0.4344,
    "shieldLead": 0.2665,
    "shieldMid": 0.3692,
    "shieldEnd": 0.6363,
    "aliveDiff": 0.8908,
    "totalHpDiff": 0.622,
    "backlineAlign": 0.15,
    "swapLock": 0.3303,
    "buffStageNet": 0.4974,
    "koRace": 0.3673,
    "benchBankedEnergy": 0.1804,
    "switchAdvantage": 0.1302
  },
  "leagueCalibration": {
    "GREAT LEAGUE": {
      "scale": 0.762,
      "bias": 0,
      "battles": 53
    },
    "ULTRA LEAGUE": {
      "scale": 0.957,
      "bias": 0,
      "battles": 134
    },
    "MASTER LEAGUE": {
      "scale": 1.044,
      "bias": 0,
      "battles": 58
    }
  },
  "oppShieldPolicy": {
    "sampleCount": 1099,
    "shieldRatePct": 39.5,
    "bias": -1.2207,
    "weights": {
      "dmgFracOfHp": 0.475,
      "rawDmgFrac": 0.3531,
      "isLethal": 0.775,
      "has2Shields": 0.2827,
      "isBaitMove": -0.4527,
      "oppEnergyReady": 0.2784
    }
  },
  "oppStrategyProfile": {
    "baitRateWithShields": 0.718,
    "nukeRateNoShields": 0.35,
    "counterSwapBrDropMedian": 105,
    "minimaxRationalityAlpha": 0.65,
    "oppCatchAttemptRate": 0.089,
    "oppOptimalTimingRate": 0.92
  },
  "tacticalCoach": {
    "abbLeadStayMinBr": 560,
    "abbBaitMinBr": 465,
    "abcLeadStayMinBr": 550,
    "abcSoftLoseMinBr": 475,
    "duoLeadStayMinBr": 540,
    "duoSoftLoseMinBr": 480,
    "shieldLethalMarginPct": 5,
    "counterSwapGainThreshold": 45
  },
  "backlineCoOccurrence": {
    "ULTRA LEAGUE": {
      "byLead": {
        "tinkaton": [
          {
            "sp": "Skeledirge",
            "w": 0.146,
            "n": 6
          },
          {
            "sp": "Feraligatr",
            "w": 0.101,
            "n": 4
          },
          {
            "sp": "Shadow Feraligatr",
            "w": 0.079,
            "n": 3
          },
          {
            "sp": "Moltres (Galarian)",
            "w": 0.079,
            "n": 3
          },
          {
            "sp": "Mewtwo (Armored)",
            "w": 0.056,
            "n": 2
          }
        ],
        "ampharos": [
          {
            "sp": "Florges",
            "w": 0.155,
            "n": 5
          },
          {
            "sp": "Skeledirge",
            "w": 0.127,
            "n": 4
          },
          {
            "sp": "Shadow Typhlosion",
            "w": 0.099,
            "n": 3
          },
          {
            "sp": "Guzzlord",
            "w": 0.07,
            "n": 2
          },
          {
            "sp": "Kommo-o",
            "w": 0.07,
            "n": 2
          }
        ],
        "melmetal": [
          {
            "sp": "Florges",
            "w": 0.134,
            "n": 4
          },
          {
            "sp": "Shadow Feraligatr",
            "w": 0.104,
            "n": 3
          },
          {
            "sp": "Shadow Snorlax",
            "w": 0.104,
            "n": 3
          },
          {
            "sp": "Feraligatr",
            "w": 0.075,
            "n": 2
          },
          {
            "sp": "Jellicent",
            "w": 0.075,
            "n": 2
          }
        ],
        "florges": [
          {
            "sp": "Skeledirge",
            "w": 0.216,
            "n": 5
          },
          {
            "sp": "Empoleon",
            "w": 0.098,
            "n": 2
          },
          {
            "sp": "Kommo-o",
            "w": 0.098,
            "n": 2
          },
          {
            "sp": "Feraligatr",
            "w": 0.098,
            "n": 2
          }
        ],
        "corviknight": [
          {
            "sp": "Skeledirge",
            "w": 0.102,
            "n": 2
          },
          {
            "sp": "Tinkaton",
            "w": 0.102,
            "n": 2
          }
        ],
        "virizion": [
          {
            "sp": "Feraligatr",
            "w": 0.2,
            "n": 4
          },
          {
            "sp": "Ampharos",
            "w": 0.156,
            "n": 3
          },
          {
            "sp": "Florges",
            "w": 0.111,
            "n": 2
          },
          {
            "sp": "Skeledirge",
            "w": 0.111,
            "n": 2
          },
          {
            "sp": "Shadow Greninja",
            "w": 0.111,
            "n": 2
          }
        ],
        "kommo-o": [
          {
            "sp": "Empoleon",
            "w": 0.179,
            "n": 3
          },
          {
            "sp": "Typhlosion",
            "w": 0.128,
            "n": 2
          },
          {
            "sp": "Tinkaton",
            "w": 0.128,
            "n": 2
          },
          {
            "sp": "Blastoise",
            "w": 0.128,
            "n": 2
          }
        ],
        "guzzlord": [
          {
            "sp": "Typhlosion",
            "w": 0.128,
            "n": 2
          }
        ],
        "shadow feraligatr": [
          {
            "sp": "Skeledirge",
            "w": 0.179,
            "n": 3
          },
          {
            "sp": "Corviknight",
            "w": 0.128,
            "n": 2
          },
          {
            "sp": "Regidrago",
            "w": 0.128,
            "n": 2
          },
          {
            "sp": "Florges",
            "w": 0.128,
            "n": 2
          }
        ],
        "giratina (altered)": [
          {
            "sp": "Feraligatr",
            "w": 0.189,
            "n": 3
          },
          {
            "sp": "Swampert",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Skeledirge",
            "w": 0.135,
            "n": 2
          }
        ],
        "skeledirge": [
          {
            "sp": "Guzzlord",
            "w": 0.212,
            "n": 3
          }
        ],
        "jellicent": [
          {
            "sp": "Moltres (Galarian)",
            "w": 0.152,
            "n": 2
          }
        ],
        "seismitoad": [
          {
            "sp": "Skeledirge",
            "w": 0.152,
            "n": 2
          }
        ],
        "empoleon": [
          {
            "sp": "Skeledirge",
            "w": 0.152,
            "n": 2
          },
          {
            "sp": "Feraligatr",
            "w": 0.152,
            "n": 2
          }
        ],
        "dusknoir": [
          {
            "sp": "Empoleon",
            "w": 0.172,
            "n": 2
          }
        ],
        "feraligatr": [
          {
            "sp": "Tinkaton",
            "w": 0.2,
            "n": 2
          }
        ],
        "greninja": [
          {
            "sp": "Giratina (Altered)",
            "w": 0.238,
            "n": 2
          },
          {
            "sp": "Tinkaton",
            "w": 0.238,
            "n": 2
          }
        ],
        "regidrago": [
          {
            "sp": "Skeledirge",
            "w": 0.429,
            "n": 4
          }
        ],
        "shadow golurk": [
          {
            "sp": "Tinkaton",
            "w": 0.238,
            "n": 2
          }
        ],
        "shadow ampharos": [
          {
            "sp": "Charizard",
            "w": 0.238,
            "n": 2
          }
        ],
        "shadow giratina (altered)": [
          {
            "sp": "Empoleon",
            "w": 0.294,
            "n": 2
          }
        ],
        "primarina": [
          {
            "sp": "Giratina (Altered)",
            "w": 0.412,
            "n": 3
          },
          {
            "sp": "Florges",
            "w": 0.294,
            "n": 2
          }
        ]
      },
      "byPair": {
        "florges|skeledirge": [
          {
            "sp": "Ampharos",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Kommo-o",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Shadow Lapras",
            "w": 0.241,
            "n": 1
          }
        ],
        "virizion|feraligatr": [
          {
            "sp": "Skeledirge",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Typhlosion",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Ampharos",
            "w": 0.241,
            "n": 1
          }
        ],
        "tinkaton|skeledirge": [
          {
            "sp": "Shadow Greninja",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Mewtwo (Armored)",
            "w": 0.241,
            "n": 1
          },
          {
            "sp": "Goodra",
            "w": 0.241,
            "n": 1
          }
        ],
        "melmetal|florges": [
          {
            "sp": "Feraligatr",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Shadow Feraligatr",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Shadow Swampert",
            "w": 0.292,
            "n": 1
          }
        ],
        "ampharos|skeledirge": [
          {
            "sp": "Feraligatr",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Primarina",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Shadow Walrein",
            "w": 0.292,
            "n": 1
          }
        ],
        "ampharos|shadow typhlosion": [
          {
            "sp": "Shadow Feraligatr",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Guzzlord",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Florges",
            "w": 0.292,
            "n": 1
          }
        ],
        "kommo-o|typhlosion": [
          {
            "sp": "Empoleon",
            "w": 0.632,
            "n": 2
          }
        ],
        "florges|empoleon": [
          {
            "sp": "Greninja",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Feraligatr",
            "w": 0.368,
            "n": 1
          }
        ],
        "greninja|giratina (altered)": [
          {
            "sp": "Tinkaton",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Mewtwo (Armored)",
            "w": 0.368,
            "n": 1
          }
        ],
        "shadow giratina (altered)|empoleon": [
          {
            "sp": "Shadow Nidoqueen",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Florges",
            "w": 0.368,
            "n": 1
          }
        ],
        "primarina|florges": [
          {
            "sp": "Giratina (Altered)",
            "w": 0.632,
            "n": 2
          }
        ],
        "skeledirge|guzzlord": [
          {
            "sp": "Lapras",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Ampharos",
            "w": 0.368,
            "n": 1
          }
        ],
        "shadow feraligatr|regidrago": [
          {
            "sp": "Skeledirge",
            "w": 0.632,
            "n": 2
          }
        ],
        "virizion|ampharos": [
          {
            "sp": "Shadow Greninja",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Swampert",
            "w": 0.368,
            "n": 1
          }
        ],
        "shadow golurk|tinkaton": [
          {
            "sp": "Moltres (Galarian)",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Dondozo",
            "w": 0.368,
            "n": 1
          }
        ],
        "regidrago|skeledirge": [
          {
            "sp": "Primarina",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Lapras",
            "w": 0.368,
            "n": 1
          }
        ],
        "kommo-o|blastoise": [
          {
            "sp": "Clefable",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Jirachi",
            "w": 0.368,
            "n": 1
          }
        ],
        "corviknight|tinkaton": [
          {
            "sp": "Swampert",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Seismitoad",
            "w": 0.368,
            "n": 1
          }
        ],
        "melmetal|shadow feraligatr": [
          {
            "sp": "Shadow Snorlax",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Florges",
            "w": 0.368,
            "n": 1
          }
        ],
        "tinkaton|shadow feraligatr": [
          {
            "sp": "Skeledirge",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Moltres (Galarian)",
            "w": 0.368,
            "n": 1
          }
        ],
        "tinkaton|feraligatr": [
          {
            "sp": "Shadow Dusknoir",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Virizion",
            "w": 0.368,
            "n": 1
          }
        ],
        "shadow ampharos|charizard": [
          {
            "sp": "Cresselia",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Empoleon",
            "w": 0.368,
            "n": 1
          }
        ],
        "giratina (altered)|feraligatr": [
          {
            "sp": "Skeledirge",
            "w": 0.632,
            "n": 2
          }
        ]
      },
      "battles": 325
    },
    "GREAT LEAGUE": {
      "byLead": {
        "charjabug": [
          {
            "sp": "Jellicent",
            "w": 0.217,
            "n": 2
          }
        ],
        "melmetal": [
          {
            "sp": "Azumarill",
            "w": 0.294,
            "n": 2
          }
        ],
        "dunsparce": [
          {
            "sp": "Ferrothorn",
            "w": 0.273,
            "n": 1
          },
          {
            "sp": "Jumpluff",
            "w": 0.273,
            "n": 1
          },
          {
            "sp": "Shadow Blastoise",
            "w": 0.273,
            "n": 1
          }
        ],
        "dusknoir": [
          {
            "sp": "Cradily",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Lanturn",
            "w": 0.333,
            "n": 1
          }
        ],
        "abomasnow": [
          {
            "sp": "Azumarill",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Talonflame",
            "w": 0.333,
            "n": 1
          }
        ],
        "annihilape": [
          {
            "sp": "Umbreon",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Tinkaton",
            "w": 0.333,
            "n": 1
          }
        ],
        "ninetales (alolan)": [
          {
            "sp": "Dubwool",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Politoed",
            "w": 0.333,
            "n": 1
          }
        ],
        "solrock": [
          {
            "sp": "Morpeko",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Clodsire",
            "w": 0.333,
            "n": 1
          }
        ],
        "thievul": [
          {
            "sp": "Corviknight",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Kanto Ninetales",
            "w": 0.333,
            "n": 1
          }
        ],
        "stunfisk": [
          {
            "sp": "Raichu",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Azumarill",
            "w": 0.333,
            "n": 1
          }
        ],
        "slowbro": [
          {
            "sp": "Magcargo",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Cloyster",
            "w": 0.333,
            "n": 1
          }
        ],
        "diggersby": [
          {
            "sp": "Muk (Alolan)",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Castform",
            "w": 0.333,
            "n": 1
          }
        ],
        "decidueye (hisuian)": [
          {
            "sp": "Nidoqueen",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Shadow Obstagoon",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow greninja": [
          {
            "sp": "Skeledirge",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Nidoqueen",
            "w": 0.333,
            "n": 1
          }
        ],
        "azumarill": [
          {
            "sp": "Mimikyu",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Charjabug",
            "w": 0.333,
            "n": 1
          }
        ],
        "whiscash": [
          {
            "sp": "Oranguru",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Talonflame",
            "w": 0.333,
            "n": 1
          }
        ],
        "cradily": [
          {
            "sp": "Azumarill",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Registeel",
            "w": 0.333,
            "n": 1
          }
        ],
        "talonflame": [
          {
            "sp": "Tinkaton",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Morpeko",
            "w": 0.333,
            "n": 1
          }
        ],
        "malamar": [
          {
            "sp": "Jellicent",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Wigglytuff",
            "w": 0.333,
            "n": 1
          }
        ],
        "venusaur": [
          {
            "sp": "Swampert",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Lapras",
            "w": 0.333,
            "n": 1
          }
        ],
        "shiinotic": [
          {
            "sp": "Cramorant",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Skeledirge",
            "w": 0.333,
            "n": 1
          }
        ],
        "milotic": [
          {
            "sp": "Corviknight",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Shadow Drifblim",
            "w": 0.333,
            "n": 1
          }
        ],
        "marowak": [
          {
            "sp": "Ferrothorn",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Greninja",
            "w": 0.333,
            "n": 1
          }
        ]
      },
      "byPair": {
        "melmetal|azumarill": [
          {
            "sp": "Altaria",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Shadow Sableye",
            "w": 0.368,
            "n": 1
          }
        ]
      },
      "battles": 81
    },
    "MASTER LEAGUE": {
      "byLead": {
        "zacian (crowned sword)": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.293,
            "n": 21
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.102,
            "n": 7
          },
          {
            "sp": "Necrozma (Dawn Wings)",
            "w": 0.088,
            "n": 6
          },
          {
            "sp": "Kyogre",
            "w": 0.088,
            "n": 6
          },
          {
            "sp": "Kyurem (Black)",
            "w": 0.088,
            "n": 6
          }
        ],
        "palkia (origin)": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.268,
            "n": 9
          },
          {
            "sp": "Ho-Oh",
            "w": 0.183,
            "n": 6
          },
          {
            "sp": "Metagross",
            "w": 0.127,
            "n": 4
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.099,
            "n": 3
          },
          {
            "sp": "Ursaluna",
            "w": 0.07,
            "n": 2
          }
        ],
        "kyurem (white)": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.298,
            "n": 8
          },
          {
            "sp": "Kyogre",
            "w": 0.228,
            "n": 6
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.158,
            "n": 4
          },
          {
            "sp": "Lugia",
            "w": 0.088,
            "n": 2
          }
        ],
        "xerneas": [
          {
            "sp": "Reshiram",
            "w": 0.244,
            "n": 5
          },
          {
            "sp": "Zekrom",
            "w": 0.156,
            "n": 3
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.156,
            "n": 3
          },
          {
            "sp": "Kyogre",
            "w": 0.111,
            "n": 2
          },
          {
            "sp": "Keldeo (Resolute)",
            "w": 0.111,
            "n": 2
          }
        ],
        "dialga (origin)": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.256,
            "n": 5
          },
          {
            "sp": "Kyogre",
            "w": 0.163,
            "n": 3
          },
          {
            "sp": "Groudon",
            "w": 0.116,
            "n": 2
          },
          {
            "sp": "Lugia",
            "w": 0.116,
            "n": 2
          }
        ],
        "lunala": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.22,
            "n": 4
          },
          {
            "sp": "Dialga (Origin)",
            "w": 0.22,
            "n": 4
          },
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.122,
            "n": 2
          },
          {
            "sp": "Kyogre",
            "w": 0.122,
            "n": 2
          },
          {
            "sp": "Xerneas",
            "w": 0.122,
            "n": 2
          }
        ],
        "shadow mewtwo": [
          {
            "sp": "Kyurem (Black)",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Ho-Oh",
            "w": 0.135,
            "n": 2
          }
        ],
        "keldeo (resolute)": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.243,
            "n": 4
          },
          {
            "sp": "Xerneas",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Lugia",
            "w": 0.135,
            "n": 2
          }
        ],
        "metagross": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.297,
            "n": 5
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Keldeo (Resolute)",
            "w": 0.135,
            "n": 2
          },
          {
            "sp": "Kyogre",
            "w": 0.135,
            "n": 2
          }
        ],
        "zekrom": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.241,
            "n": 3
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.172,
            "n": 2
          }
        ],
        "kyogre": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.259,
            "n": 3
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.185,
            "n": 2
          },
          {
            "sp": "Xerneas",
            "w": 0.185,
            "n": 2
          }
        ],
        "groudon": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.238,
            "n": 2
          },
          {
            "sp": "Kyogre",
            "w": 0.238,
            "n": 2
          }
        ],
        "shadow garchomp": [
          {
            "sp": "Lunala",
            "w": 0.238,
            "n": 2
          }
        ],
        "ursaluna": [
          {
            "sp": "Metagross",
            "w": 0.238,
            "n": 2
          },
          {
            "sp": "Kyogre",
            "w": 0.238,
            "n": 2
          }
        ],
        "mewtwo": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.238,
            "n": 2
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.238,
            "n": 2
          }
        ],
        "reshiram": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.294,
            "n": 2
          }
        ],
        "kyurem (black)": [
          {
            "sp": "Ho-Oh",
            "w": 0.333,
            "n": 2
          }
        ],
        "zacian (crowned)": [
          {
            "sp": "Kyurem (White)",
            "w": 0.385,
            "n": 2
          }
        ],
        "gyarados (mega)": [
          {
            "sp": "Landorus (Therian)",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Togekiss",
            "w": 0.333,
            "n": 1
          }
        ],
        "tyranitar (mega)": [
          {
            "sp": "Zeraora",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Thundurus (Incarnate)",
            "w": 0.333,
            "n": 1
          }
        ],
        "dragonite (mega)": [
          {
            "sp": "Metagross",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Groudon",
            "w": 0.333,
            "n": 1
          }
        ],
        "garchomp (mega)": [
          {
            "sp": "Zacian (Crowned)",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow ho-oh": [
          {
            "sp": "Shadow Metagross",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Shadow Raikou",
            "w": 0.333,
            "n": 1
          }
        ],
        "yveltal": [
          {
            "sp": "Zygarde",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow giratina (altered)": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.333,
            "n": 1
          }
        ],
        "necrozma (dawn wings)": [
          {
            "sp": "Zamazenta (Crowned)",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Keldeo (Resolute)",
            "w": 0.333,
            "n": 1
          }
        ]
      },
      "byPair": {
        "zacian (crowned sword)|palkia (origin)": [
          {
            "sp": "Kyurem (Black)",
            "w": 0.203,
            "n": 2
          },
          {
            "sp": "Ho-Oh",
            "w": 0.119,
            "n": 1
          },
          {
            "sp": "Metagross",
            "w": 0.119,
            "n": 1
          }
        ],
        "palkia (origin)|zacian (crowned sword)": [
          {
            "sp": "Metagross",
            "w": 0.436,
            "n": 3
          },
          {
            "sp": "Ho-Oh",
            "w": 0.308,
            "n": 2
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.179,
            "n": 1
          }
        ],
        "zacian (crowned sword)|necrozma (dawn wings)": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.353,
            "n": 2
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.353,
            "n": 2
          },
          {
            "sp": "Zygarde",
            "w": 0.206,
            "n": 1
          }
        ],
        "metagross|palkia (origin)": [
          {
            "sp": "Keldeo (Resolute)",
            "w": 0.353,
            "n": 2
          },
          {
            "sp": "Kyurem (White)",
            "w": 0.206,
            "n": 1
          },
          {
            "sp": "Reshiram",
            "w": 0.206,
            "n": 1
          }
        ],
        "kyurem (white)|kyogre": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.586,
            "n": 3
          },
          {
            "sp": "Metagross",
            "w": 0.241,
            "n": 1
          }
        ],
        "xerneas|reshiram": [
          {
            "sp": "Zekrom",
            "w": 0.586,
            "n": 3
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.241,
            "n": 1
          }
        ],
        "kyurem (white)|zacian (crowned sword)": [
          {
            "sp": "Kyogre",
            "w": 0.414,
            "n": 2
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.414,
            "n": 2
          }
        ],
        "dialga (origin)|kyogre": [
          {
            "sp": "Shadow Rhyperior",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Lunala",
            "w": 0.292,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.292,
            "n": 1
          }
        ],
        "zacian (crowned sword)|kyurem (black)": [
          {
            "sp": "Shadow Mewtwo",
            "w": 0.5,
            "n": 2
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.292,
            "n": 1
          }
        ],
        "zacian (crowned sword)|kyogre": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.5,
            "n": 2
          },
          {
            "sp": "Kyurem (Black)",
            "w": 0.292,
            "n": 1
          }
        ],
        "zacian (crowned)|kyurem (white)": [
          {
            "sp": "Mewtwo (Mega Y)",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.368,
            "n": 1
          }
        ],
        "shadow mewtwo|ho-oh": [
          {
            "sp": "Kyogre",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Garchomp",
            "w": 0.368,
            "n": 1
          }
        ],
        "lunala|zacian (crowned sword)": [
          {
            "sp": "Palkia (Origin)",
            "w": 0.632,
            "n": 2
          }
        ],
        "dialga (origin)|palkia (origin)": [
          {
            "sp": "Yveltal",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Groudon",
            "w": 0.368,
            "n": 1
          }
        ],
        "keldeo (resolute)|zacian (crowned sword)": [
          {
            "sp": "Xerneas",
            "w": 0.632,
            "n": 2
          }
        ],
        "kyogre|xerneas": [
          {
            "sp": "Reshiram",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.368,
            "n": 1
          }
        ],
        "zacian (crowned sword)|ho-oh": [
          {
            "sp": "Kyogre",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Palkia (Origin)",
            "w": 0.368,
            "n": 1
          }
        ],
        "palkia (origin)|ho-oh": [
          {
            "sp": "Zacian (Crowned Sword)",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Xerneas",
            "w": 0.368,
            "n": 1
          }
        ],
        "xerneas|kyogre": [
          {
            "sp": "Groudon",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Reshiram",
            "w": 0.368,
            "n": 1
          }
        ],
        "ursaluna|metagross": [
          {
            "sp": "Kyurem (White)",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Kyogre",
            "w": 0.368,
            "n": 1
          }
        ],
        "kyurem (white)|palkia (origin)": [
          {
            "sp": "Reshiram",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Lugia",
            "w": 0.368,
            "n": 1
          }
        ],
        "mewtwo|zacian (crowned sword)": [
          {
            "sp": "Kyurem (White)",
            "w": 0.632,
            "n": 2
          }
        ],
        "zekrom|zacian (crowned sword)": [
          {
            "sp": "Lunala",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Kyog",
            "w": 0.368,
            "n": 1
          }
        ],
        "xerneas|palkia (origin)": [
          {
            "sp": "Kyurem (White)",
            "w": 0.368,
            "n": 1
          },
          {
            "sp": "Ho-Oh",
            "w": 0.368,
            "n": 1
          }
        ]
      },
      "battles": 188
    },
    "LITTLE LEAGUE": {
      "byLead": {
        "nidoqueen": [
          {
            "sp": "Azumarill",
            "w": 0.385,
            "n": 2
          }
        ],
        "muk (alolan)": [
          {
            "sp": "Shadow Scizor",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Doublade",
            "w": 0.333,
            "n": 1
          }
        ],
        "clodsire": [
          {
            "sp": "Dedenne",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Golbat",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow sableye": [
          {
            "sp": "Nidoqueen",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Tinkaton",
            "w": 0.333,
            "n": 1
          }
        ],
        "lokix": [
          {
            "sp": "Tinkaton",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Togekiss",
            "w": 0.333,
            "n": 1
          }
        ],
        "gardevoir": [
          {
            "sp": "Shadow Toxicroak",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Shadow Cacturne",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow forretress": [
          {
            "sp": "Shadow Drapion",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Clodsire",
            "w": 0.333,
            "n": 1
          }
        ],
        "jellicent": [
          {
            "sp": "Shadow Trevenant",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Thievul",
            "w": 0.333,
            "n": 1
          }
        ],
        "morpeko": [
          {
            "sp": "Shadow Forretress",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Mimikyu",
            "w": 0.333,
            "n": 1
          }
        ],
        "shadow dusknoir": [
          {
            "sp": "Azumarill",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Mawile",
            "w": 0.333,
            "n": 1
          }
        ],
        "haunter": [
          {
            "sp": "Wigglytuff",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Crustle",
            "w": 0.333,
            "n": 1
          }
        ],
        "persian": [
          {
            "sp": "Shadow Forretress",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Tentacruel",
            "w": 0.333,
            "n": 1
          }
        ],
        "cramorant": [
          {
            "sp": "Shadow Kanto Ninetales",
            "w": 0.333,
            "n": 1
          },
          {
            "sp": "Marowak",
            "w": 0.333,
            "n": 1
          }
        ]
      },
      "byPair": {},
      "battles": 17
    }
  }
};
/* TRAINER_MODEL_END */

const COACH_MODEL_STORAGE_KEY = 'silphscope_coach_model_v1';
const COACH_MODEL_SYNC_TS_KEY = 'silphscope_coach_model_sync_ms_v1';
const COACH_MODEL_TTL_MS = 6 * 60 * 60 * 1000;
const COACH_MODEL_ENDPOINTS = [
  'https://api.silphscopepvp.com/v1/coach-model',
  'https://silphscope-telemetry.silphscope-pvp.workers.dev/v1/coach-model'
];

const clampNum = (v: unknown, def: number, lo: number, hi: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(lo, Math.min(hi, n));
};

export function sanitizeAndClampCoachModel(raw: unknown): CoachModelPack {
  const def = BUNDLED_COACH_MODEL_DEFAULTS;
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  if (Number(obj.modelSchemaVersion) !== 1) return def;

  const rw = (obj.winProbWeights && typeof obj.winProbWeights === 'object'
    ? obj.winProbWeights
    : {}) as Record<string, unknown>;
  const dw = def.winProbWeights;
  const winProbWeights: CoachWinProbWeights = {
    bias: clampNum(rw.bias, dw.bias, -1.2, 1.2),
    activeBr: clampNum(rw.activeBr, dw.activeBr, 0.08, 1.5),
    activeHp: clampNum(rw.activeHp, dw.activeHp, 0.2, 2.5),
    activeEnergyReady: clampNum(rw.activeEnergyReady, dw.activeEnergyReady, 0.05, 1.8),
    shieldLead: clampNum(rw.shieldLead, dw.shieldLead, 0.1, 2.0),
    shieldMid: clampNum(rw.shieldMid, dw.shieldMid, 0.15, 2.2),
    shieldEnd: clampNum(rw.shieldEnd, dw.shieldEnd, 0.2, 2.5),
    aliveDiff: clampNum(rw.aliveDiff, dw.aliveDiff, 0.3, 2.6),
    totalHpDiff: clampNum(rw.totalHpDiff, dw.totalHpDiff, 0.15, 2.0),
    backlineAlign: clampNum(rw.backlineAlign, dw.backlineAlign, 0.1, 1.8),
    swapLock: clampNum(rw.swapLock, dw.swapLock, 0.05, 1.8),
    buffStageNet: clampNum(rw.buffStageNet, dw.buffStageNet, 0.08, 1.8),
    koRace: clampNum(rw.koRace, dw.koRace, 0.04, 1.8),
    benchBankedEnergy: clampNum(rw.benchBankedEnergy, dw.benchBankedEnergy, 0.04, 1.5),
    switchAdvantage: clampNum(rw.switchAdvantage, dw.switchAdvantage, 0.04, 1.5)
  };

  const rawCal = (obj.leagueCalibration && typeof obj.leagueCalibration === 'object'
    ? obj.leagueCalibration
    : {}) as Record<string, unknown>;
  const leagueCalibration: Record<string, CoachLeagueCalibrationEntry> = { ...def.leagueCalibration };
  for (const [k, val] of Object.entries(rawCal)) {
    if (!val || typeof val !== 'object') continue;
    const ce = val as Record<string, unknown>;
    leagueCalibration[k.toUpperCase()] = {
      scale: clampNum(ce.scale, 1.0, 0.65, 1.4),
      bias: clampNum(ce.bias, 0.0, -0.45, 0.45),
      battles: Math.max(0, Math.round(clampNum(ce.battles, 0, 0, 1_000_000)))
    };
  }

  const rs = (obj.oppShieldPolicy && typeof obj.oppShieldPolicy === 'object'
    ? obj.oppShieldPolicy
    : {}) as Record<string, unknown>;
  const rsw = (rs.weights && typeof rs.weights === 'object' ? rs.weights : {}) as Record<string, unknown>;
  const dsw = def.oppShieldPolicy.weights;
  const oppShieldPolicy: CoachShieldPolicy = {
    sampleCount: Math.max(0, Math.round(clampNum(rs.sampleCount, def.oppShieldPolicy.sampleCount, 0, 1_000_000))),
    shieldRatePct: clampNum(rs.shieldRatePct, def.oppShieldPolicy.shieldRatePct, 5, 95),
    bias: clampNum(rs.bias, def.oppShieldPolicy.bias, -3.5, 2.5),
    weights: {
      dmgFracOfHp: clampNum(rsw.dmgFracOfHp, dsw.dmgFracOfHp, 0.0, 3.0),
      rawDmgFrac: clampNum(rsw.rawDmgFrac, dsw.rawDmgFrac, -0.5, 2.5),
      isLethal: clampNum(rsw.isLethal, dsw.isLethal, 0.2, 3.5),
      has2Shields: clampNum(rsw.has2Shields, dsw.has2Shields, -0.5, 2.0),
      isBaitMove: clampNum(rsw.isBaitMove, dsw.isBaitMove, -2.5, 0.5),
      oppEnergyReady: clampNum(rsw.oppEnergyReady, dsw.oppEnergyReady, -0.8, 1.8)
    }
  };

  const rop = (obj.oppStrategyProfile && typeof obj.oppStrategyProfile === 'object'
    ? obj.oppStrategyProfile
    : {}) as Record<string, unknown>;
  const dop = def.oppStrategyProfile;
  const oppStrategyProfile: CoachOppStrategyProfile = {
    baitRateWithShields: clampNum(rop.baitRateWithShields, dop.baitRateWithShields, 0.2, 0.9),
    nukeRateNoShields: clampNum(rop.nukeRateNoShields, dop.nukeRateNoShields, 0.3, 0.95),
    counterSwapBrDropMedian: Math.round(clampNum(rop.counterSwapBrDropMedian, dop.counterSwapBrDropMedian, 55, 160)),
    minimaxRationalityAlpha: clampNum(rop.minimaxRationalityAlpha, dop.minimaxRationalityAlpha, 0.35, 0.95),
    oppCatchAttemptRate: clampNum(rop.oppCatchAttemptRate, dop.oppCatchAttemptRate ?? 0.22, 0.08, 0.55),
    oppOptimalTimingRate: clampNum(rop.oppOptimalTimingRate, dop.oppOptimalTimingRate ?? 0.62, 0.25, 0.92)
  };

  const rtc = (obj.tacticalCoach && typeof obj.tacticalCoach === 'object'
    ? obj.tacticalCoach
    : {}) as Record<string, unknown>;
  const dtc = def.tacticalCoach;
  const tacticalCoach: CoachTacticalThresholds = {
    abbLeadStayMinBr: Math.round(clampNum(rtc.abbLeadStayMinBr, dtc.abbLeadStayMinBr, 520, 610)),
    abbBaitMinBr: Math.round(clampNum(rtc.abbBaitMinBr, dtc.abbBaitMinBr, 430, 510)),
    abcLeadStayMinBr: Math.round(clampNum(rtc.abcLeadStayMinBr, dtc.abcLeadStayMinBr, 515, 595)),
    abcSoftLoseMinBr: Math.round(clampNum(rtc.abcSoftLoseMinBr, dtc.abcSoftLoseMinBr, 445, 515)),
    duoLeadStayMinBr: Math.round(clampNum(rtc.duoLeadStayMinBr, dtc.duoLeadStayMinBr ?? 540, 480, 620)),
    duoSoftLoseMinBr: Math.round(clampNum(rtc.duoSoftLoseMinBr, dtc.duoSoftLoseMinBr ?? 480, 400, 540)),
    shieldLethalMarginPct: Math.round(clampNum(rtc.shieldLethalMarginPct, dtc.shieldLethalMarginPct, 2, 12)),
    counterSwapGainThreshold: Math.round(clampNum(rtc.counterSwapGainThreshold, dtc.counterSwapGainThreshold, 30, 80))
  };

  const rawCo = (obj.backlineCoOccurrence && typeof obj.backlineCoOccurrence === 'object'
    ? obj.backlineCoOccurrence
    : {}) as Record<string, unknown>;
  const backlineCoOccurrence: Record<string, CoachLeagueBacklinePriors> = {};
  for (const [lgKey, lgVal] of Object.entries(rawCo)) {
    if (!lgVal || typeof lgVal !== 'object') continue;
    const lv = lgVal as Record<string, unknown>;
    const byLead: Record<string, CoachPriorEntry[]> = {};
    const byPair: Record<string, CoachPriorEntry[]> = {};
    const parseBucket = (src: unknown, out: Record<string, CoachPriorEntry[]>) => {
      if (!src || typeof src !== 'object') return;
      for (const [k, arr] of Object.entries(src as Record<string, unknown>)) {
        if (!Array.isArray(arr)) continue;
        const cleanArr: CoachPriorEntry[] = arr
          .map((e) => {
            if (!e || typeof e !== 'object') return null;
            const eo = e as Record<string, unknown>;
            const sp = String(eo.sp || '').trim();
            if (!sp) return null;
            return {
              sp,
              w: clampNum(eo.w, 0.1, 0.01, 0.99),
              n: Math.max(1, Math.round(clampNum(eo.n, 1, 1, 100_000)))
            };
          })
          .filter((x): x is CoachPriorEntry => Boolean(x))
          .slice(0, 6);
        if (cleanArr.length > 0) out[k.toLowerCase()] = cleanArr;
      }
    };
    parseBucket(lv.byLead, byLead);
    parseBucket(lv.byPair, byPair);
    backlineCoOccurrence[lgKey.toUpperCase()] = {
      byLead,
      byPair,
      battles: Math.max(0, Math.round(clampNum(lv.battles, 0, 0, 1_000_000)))
    };
  }

  return {
    modelSchemaVersion: 1,
    modelId: String(obj.modelId || def.modelId).slice(0, 64),
    trainedAt: String(obj.trainedAt || def.trainedAt),
    battlesUsed: Math.max(0, Math.round(clampNum(obj.battlesUsed, def.battlesUsed, 0, 1_000_000))),
    backlineBattlesUsed: Math.max(0, Math.round(clampNum(obj.backlineBattlesUsed, def.backlineBattlesUsed, 0, 1_000_000))),
    samplesUsed: Math.max(0, Math.round(clampNum(obj.samplesUsed, def.samplesUsed, 0, 10_000_000))),
    winProbWeights,
    leagueCalibration,
    oppShieldPolicy,
    oppStrategyProfile,
    tacticalCoach,
    backlineCoOccurrence: Object.keys(backlineCoOccurrence).length > 0 ? backlineCoOccurrence : def.backlineCoOccurrence
  };
}

let cachedActiveCoachModel: CoachModelPack | null = null;

export function getActiveCoachModel(): CoachModelPack {
  if (cachedActiveCoachModel) return cachedActiveCoachModel;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(COACH_MODEL_STORAGE_KEY);
      if (raw) {
        const parsed = sanitizeAndClampCoachModel(JSON.parse(raw));
        cachedActiveCoachModel = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors and fall back to bundled defaults
  }
  cachedActiveCoachModel = BUNDLED_COACH_MODEL_DEFAULTS;
  return cachedActiveCoachModel;
}

export function applyRemoteCoachModel(raw: unknown): CoachModelPack {
  const sanitized = sanitizeAndClampCoachModel(raw);
  cachedActiveCoachModel = sanitized;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(COACH_MODEL_STORAGE_KEY, JSON.stringify(sanitized));
      window.localStorage.setItem(COACH_MODEL_SYNC_TS_KEY, String(Date.now()));
    }
  } catch {
    // Ignore quota/private-mode storage write failures
  }
  return sanitized;
}

export interface CoachModelStatusInfo {
  model: CoachModelPack;
  source: 'ota' | 'bundled';
  lastSyncedAtMs: number;
}

export function getCoachModelStatusInfo(): CoachModelStatusInfo {
  const model = getActiveCoachModel();
  let source: 'ota' | 'bundled' = 'bundled';
  let lastSyncedAtMs = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (window.localStorage.getItem(COACH_MODEL_STORAGE_KEY)) {
        source = 'ota';
      }
      const rawTs = Number(window.localStorage.getItem(COACH_MODEL_SYNC_TS_KEY) || 0);
      if (Number.isFinite(rawTs) && rawTs > 0) {
        lastSyncedAtMs = rawTs;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return { model, source, lastSyncedAtMs };
}

export async function syncCoachModelWithStatusAsync(
  force = false
): Promise<{ syncedFromCloud: boolean; status: CoachModelStatusInfo }> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { syncedFromCloud: false, status: getCoachModelStatusInfo() };
  }
  try {
    if (!force && window.localStorage) {
      const lastMs = Number(window.localStorage.getItem(COACH_MODEL_SYNC_TS_KEY) || 0);
      if (Number.isFinite(lastMs) && Date.now() - lastMs < COACH_MODEL_TTL_MS) {
        return { syncedFromCloud: false, status: getCoachModelStatusInfo() };
      }
    }
  } catch {
    // Ignore localStorage failures
  }

  for (const url of COACH_MODEL_ENDPOINTS) {
    try {
      const resp = await fetch(url, {
        method: 'GET',
        cache: force ? 'no-store' : 'default'
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && typeof data === 'object') {
        const candidate = (data as Record<string, unknown>).coachModel || data;
        if ((candidate as Record<string, unknown>).modelSchemaVersion === 1) {
          applyRemoteCoachModel(candidate);
          return { syncedFromCloud: true, status: getCoachModelStatusInfo() };
        }
      }
    } catch {
      // Try fallback endpoint silently
    }
  }
  return { syncedFromCloud: false, status: getCoachModelStatusInfo() };
}

export async function syncCoachModelFromCloudAsync(force = false): Promise<CoachModelPack> {
  const res = await syncCoachModelWithStatusAsync(force);
  return res.status.model;
}
