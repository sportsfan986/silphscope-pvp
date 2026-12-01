package com.gbl.overlay

import android.os.Build
import java.util.UUID

/**
 * Shared data models for GBL & Show 6 Team Presets, Battle Log Entries, Seasons, and Theme Palettes.
 */
data class PokemonSlot(
    val name: String = "",
    val cp: Int = 1500,
    val fastMove: String = "",
    val chargedMove1: String = "",
    val chargedMove2: String = "",
    val ivs: String? = null,
    val plusMoveLevel: Int? = 4,
    val isBestBuddy: Boolean? = null,
    val builtPokemonId: String? = null,
    val megaFormName: String? = null
)

data class BuiltPokemonEntry(
    val id: String = "",
    val speciesName: String = "",
    val isShadow: Boolean = false,
    val atkIv: Int = 0,
    val defIv: Int = 15,
    val staIv: Int = 15,
    val ivs: String = "0/15/15",
    val league: String = "GREAT LEAGUE",
    val cpCap: Int = 1500,
    val cp: Int = 1500,
    val level: Double = 25.0,
    val isBestBuddy: Boolean = false,
    val fastMove: String = "",
    val chargedMove1: String = "",
    val chargedMove2: String = "",
    val plusMoveLevel: Int? = 4,
    val label: String? = null,
    val statProductRank: Int? = null,
    val statProductPct: Double? = null,
    val updatedAt: Long = System.currentTimeMillis()
)

data class MetaPoolBrSnapshot(
    val league: String = "",
    val leadAggBr: Int = 500,
    val machineAggBr: Int = 600,
    val safeSwapBr: Int = 500,
    val closerSwapBr: Int = 500,
    val closerBr: Int = 500,
    val topMetaTargetsTotal: Int = 50,
    val topMetaWinsCount: Int = 0,
    val keyMetaTargetsBeaten: List<String> = emptyList(),
    val keyThreats: List<String> = emptyList(),
    val coreBreakers: List<String> = emptyList()
)

data class LeadPlaybookEntry(
    val oppLead: String = "",
    val action: String = "STAY",
    val pivotTarget: String? = null,
    val note: String? = null
)

data class TeamPreset(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val league: String = "GREAT LEAGUE", // Active meta ("MASTER LEAGUE", "ULTRA LEAGUE", "GREAT LEAGUE", etc.)
    val assignedLeagues: List<String>? = null, // v7.61: Multi-meta assignment (e.g., ["ULTRA LEAGUE", "MEGA ULTRA LEAGUE"])
    val pokemon: List<PokemonSlot> = emptyList(),
    val isSelected: Boolean = false,
    val updatedAt: Long = System.currentTimeMillis(),
    val archetype: String = "ABC",
    val isArchetypeManual: Boolean = false,
    val leadAggBr: Int = 500,
    val machineAggBr: Int = 600,
    val safeSwapBr: Int = 500,
    val closerSwapBr: Int = 500,
    val closerBr: Int = 500,
    val sharedWeaknesses: List<String> = emptyList(),
    val topMetaTargetsTotal: Int = 25,
    val topMetaWinsCount: Int = 0,
    val keyMetaTargetsBeaten: List<String> = emptyList(),
    val keyThreats: List<String> = emptyList(),
    val coreBreakers: List<String> = emptyList(),
    val altMovesetSlots: List<OverlayService.Companion.AntiMetaAltMovesetInfo> = emptyList(),
    val synergySummary: String = "",
    val combatMode: String = "gbl",
    val metaPoolMetrics: Map<String, MetaPoolBrSnapshot>? = null,
    val customCoachingAdvice: String? = null,
    val tempoSlot: String? = null,
    val tempoBadge: String? = null,
    val useRaidHundoMegaIv: Boolean? = null,
    val leadPlaybook: List<LeadPlaybookEntry>? = null,
    val isArchived: Boolean = false,
    val archivedSeasonId: String? = null,
    val forkedFromPresetId: String? = null
)

data class OpponentObservedMoves(
    val species: String = "",
    val fastMove: String? = null,
    val fastStatus: String? = null,
    val chargedMoves: List<String> = emptyList(),
    val shadowSource: String? = null,
    val observedCp: Int? = null,
    val bestGuessIvs: String? = null,
    val bpBulkTags: List<String> = emptyList()
)

data class BattleLogEntry(
    val id: String = UUID.randomUUID().toString(),
    val timestampMs: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val league: String = "GREAT LEAGUE",
    val presetId: String = "",
    val userTeamName: String = "",
    val userPokemon: List<String> = emptyList(),
    val opponents: List<String> = emptyList(),
    val leadMatchup: String = "NEUTRAL",
    val result: String = "WIN",
    val deviceLabel: String = Build.MODEL ?: "Android",
    val bmfScore: Double? = null,
    val execWae: Double? = null,
    val badges: List<String> = emptyList(),
    val flags: List<String> = emptyList(),
    val quality: OverlayService.BattleQualityMetadata? = null,
    val qualityEvaluated: Boolean = false,
    val timelineEvents: List<OverlayService.BattleTimelineEvent> = emptyList(),
    val battleDurationSec: Double? = null,
    val userFaints: Int? = null,
    val oppFaints: Int? = null,
    val userShieldsRemaining: Int? = null,
    val oppShieldsRemaining: Int? = null,
    val finalUserHpPct: List<Int>? = null,
    val finalOppHpPct: List<Int>? = null,
    val firstSwapActor: String? = null,
    val switchAdvantage: String? = null,
    val adherenceRatePct: Int? = null,
    val recommendationsIssuedCount: Int? = null,
    val recommendationsFollowedCount: Int? = null,
    val userElo: Int? = null,
    val postSetElo: Int? = null,
    val oppObservedMoves: List<OpponentObservedMoves>? = null,
    val gblSetSlotIndex: Int? = null,
    val gblSetGroupKey: String? = null,
    val coachAudit: OverlayService.BattleCoachAuditSummary? = null,
    val combatMode: String = "gbl",
    val issueFlagged: Boolean? = null,
    val issueNote: String? = null
)

data class GblSeasonInfo(
    val id: String = "",
    val name: String = "",
    val startMs: Long = 0L,
    val endMs: Long = 0L
)

data class AppThemePalette(
    val id: String,
    val label: String,
    val description: String,
    val isLight: Boolean,
    val bgColor: Int,
    val navBarColor: Int,
    val surfaceColor: Int,
    val innerCardColor: Int,
    val elevatedColor: Int,
    val primaryTextColor: Int,
    val secondaryTextColor: Int,
    val accentColor: Int,
    val secondaryAccentColor: Int,
    val buttonAccentColor: Int,
    val secondaryButtonColor: Int,
    val overlayBorderColor: Int,
    val emblemDrawableRes: Int? = null
)

data class GoBattleLogCorePair(
    val a: String = "",
    val b: String = "",
    val share: Double = 0.0
)

data class GoBattleLogLeadBackPair(
    val lead: String = "",
    val back: String = "",
    val share: Double = 0.0
)

data class GoBattleLogDailySlice(
    val dayKey: String = "",
    val sliceStartMs: Long = 0L,
    val sliceEndMs: Long = 0L,
    val seasonStartMs: Long = 0L,
    val sampleSize: Int = 0,
    val leadShares: Map<String, Double> = emptyMap(),
    val backShares: Map<String, Double> = emptyMap(),
    val fieldShares: Map<String, Double> = emptyMap(),
    val corePairs: List<GoBattleLogCorePair> = emptyList()
)

data class GoBattleLogMetaSnapshot(
    val league: String = "",
    val cupKey: String = "",
    val eloBucket: String = "",
    val minElo: Int = 0,
    val maxElo: Int = 0,
    val capturedAtMs: Long = 0L,
    val newestBattleMs: Long = 0L,
    val seasonStartMs: Long = 0L,
    val sampleSizeEstimate: Int = 0,
    val leadShares: Map<String, Double> = emptyMap(),
    val backShares: Map<String, Double> = emptyMap(),
    val fieldShares: Map<String, Double> = emptyMap(),
    val corePairs: List<GoBattleLogCorePair> = emptyList(),
    val leadBackPairs: List<GoBattleLogLeadBackPair> = emptyList(),
    val dailyHistory: List<GoBattleLogDailySlice> = emptyList(),
    val sourceMethod: String = "league_history_json_auth",
    val deleted: Boolean = false
)

data class GoBattleLogMetaCacheFile(
    val schemaVersion: Int = 1,
    val updatedAtMs: Long = 0L,
    val snapshots: Map<String, GoBattleLogMetaSnapshot> = emptyMap()
)
