export interface VersionRelease {
  version: string;
  codename: string;
  badge?: string;
  date: string;
  summary: string;
  highlights: string[];
  icon: string;
  accentColor: string; // Tailwind border/text color class or hex
}

export interface RoadmapItem {
  id: string;
  title: string;
  badge: string;
  status: 'Completed' | 'In Progress' | 'In Design' | 'Planned' | 'Researching';
  statusColor: string;
  category: string;
  description: string;
  icon: string;
  keyGoals: string[];
}

export const VERSION_EVOLUTION_HISTORY: VersionRelease[] = [
  {
    version: 'v10.55',
    codename: 'Special-Anim Tail Release, Post-Swap Turn Catch-Up, Audit Filters & Coach 334b Sync',
    badge: 'CURRENT',
    date: 'Dec 2026',
    summary: 'Clears residual Mimikyu/Morpeko special-animation banner lockouts on real combat or switches, prevents corroborated throw-entry double-crediting and unconfirmed proactive locks, adds a bounded +1 post-manual-swap opponent turn allowance, refines energy/nightly audit filters, and syncs Coach coach_v1_20261205_334b.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Special-Anim Tail Release, Same-Tick Phase Anchor & Corroborated Timestamp Sync (OverlayService.kt, OverlayFixesUnitTest.kt): Stamps specialAnimLockoutClearedAtMs on real HP resume or swaps to clear the 2600ms banner tail immediately, preserves same-tick lastPostChargeSpecialAnimEndMs anchors via resolveOppThrowPhaseAnchorMsStatic, advances corroborated credit timestamps after throw-entry crediting so Greninja/Water Shuriken spans are never double-counted, and excludes unconfirmed proactiveStepPending turns from 100E sub-turn locks and pre-zoom snapshots.',
      'Post-Manual-Swap +1 Opponent Turn Catch-Up (OverlayService.kt, OverlayFixesUnitTest.kt): Adds computeImmediatePostUserSwapOppAllowanceStatic at Attack incoming! so opponents throwing right after a manual player switch receive the +1 fast move completed across the switch transition.',
      'Energy Audit Filters & Nightly Telemetry Hygiene (scripts/opp-energy-audit.mjs, scripts/nightly-telemetry-audit.mjs): Expands fast-move relock and symmetric proactive timeout filters, syncs 13 KNOWN_FAST_MOVE_STATS move energies with COMPACT_PVP_DB, auto-refreshes stale latest_anomaly_report.json, suppresses retired dual-form calibration alerts, and records verified v10.52 retroactive resolution rules.',
      'Coach Model coach_v1_20261205_334b Sync (coachModelDefaults.ts, TeamAndMetaEngine.kt, shared-ts-helpers.mjs): Updates bundled Web, Android, and Cloudflare Worker What-If/Coach defaults to coach_v1_20261205_334b (334 battles / 5,982 states).'
    ]
  },
  {
    version: 'v10.54',
    codename: 'Turn-Based Move Counts & Proportional 1-Fast-Move Charge Throw Width',
    date: 'Dec 2026',
    summary: 'Adds a 3-way Move Count Basis selector (My Fasts / Their Fasts / Turns) across Android, Cloud Watch Replay, and Web Replay, and renders every charge-move throw block starting at its exact ready turn with a proportional 1-fast-move width and shortened Cycle 2+ charging segments.',
    icon: '⏱️',
    accentColor: '#38BDF8',
    highlights: [
      'Pure Turn-Based Move Count Basis (OverlayService.kt, MainActivity.kt, activity_main.xml, overlay.html, watch-client.js, combatSimulator.ts, App.tsx): Upgrades Move Count Basis to a 3-way segmented control (My Fasts / Their Fasts / Turns) with quick-cycle toggles in Android Replay, Cloud Watch Replay (?cnt=), and Web Replay; Turns mode switches both Opponent Attacks and My Attacks sub-lines and bars to pure turn counts while keeping Leak-Wave dots as tap numbers.',
      'Proportional 1-Fast-Move Throw Width & Shortened Cycle 2+ (OverlayService.kt, overlay.html, watch-client.js, combatSimulator.ts, run-tempo-parity-tests.mjs): Renders every throw block starting at readyTurn with 1 fast move width for that user (including .seg-ready-tight legibility for 1t moves), shortening Cycle 2+ charging by 1 fast move so ready edges, Leak-Wave, and the 2px Live Energy Cursor stay vertically aligned.'
    ]
  },
  {
    version: 'v10.53',
    codename: 'Pre-Battle Lead Card Readability & Non-Blocking Touch Pass-Through',
    date: 'Dec 2026',
    summary: 'Promotes opponent Pokémon names to top visual priority on the Pre-Battle Common Leads card and makes the entire card touch pass-through to Pokémon GO except for its Hide/Show toggle button.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Opponent Lead Name Visual Priority (overlay.html): Separates each Common Leads row into a clean 2-tier layout with only the compact verdict badge, prominent bold opponent species name (8.8px, white with dark text-shadow, flex: 1), and primary action badge on the top line, moving secondary pills (CMP, personal record / share %, 72h surge tag, and KO readout) to a quieter .pb-lead-meta sub-row and strengthening Universal Transparency row scrims (0.42 / 0.38).',
      'Non-Blocking Lead Card Touch Pass-Through Except Hide/Show (overlay.html): Stops topTouchZoneView right above #sky-prebattle-lead-card in notifyHeight() and routes only .pb-collapse-btn (▾ Hide / ▸ Show) through the interactive sub-zone so the entire Lead Card passes taps straight through to Pokémon GO while keeping top HUD controls interactive.'
    ]
  },
  {
    version: 'v10.52',
    codename: 'Post-Charge Special-Anim Lockout, Symmetric Rollbacks, Scoped Shield Gates & Coach 330b Sync',
    date: 'Dec 2026',
    summary: 'Locks out Mimikyu Disguise-Bust and Morpeko Hunger-Switch cutscenes without mutating lastChargedAttackLoggedMs, rolls back speculative proactive opponent energy symmetrically while rescaling form-corrected pre-throw banks, scopes BLOCKED! banners by defending actor, disables 100%-calibrated dual-form logging, and syncs Coach coach_v1_20261204_330b.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Mimikyu Disguise-Bust & Morpeko Hunger-Switch Post-Charge Lockout (OverlayService.kt, OverlayFixesUnitTest.kt): Advances all 6 phase-boundary anchors past postChargeSpecialAnimUntilMs / lastPostChargeSpecialAnimEndMs while keeping lastChargedAttackLoggedMs immutable, gates fallback circle crediting with hasDualOrSingleCirclesClean, blocks uncorroborated special-anim fast-move catch-ups, and blocks non-OCR 1E phantom user charges via shouldAllowNonOcrUserChargeEntryStatic.',
      'Symmetric Proactive Opp Rollback, Pre-Zoom Snapshot Guard & Form-Flip Rescaling (OverlayService.kt, scripts/opp-energy-audit.mjs): Adds shouldPreserveOppOnProactiveRollbackStatic, excludes unelapsed proactive steps from snapshotPreZoomOppEnergyIfNeeded, rescales pre-throw opp energy on dual-form locks via computeFormFlipRescaledOppStateStatic, deduplicates throw/swap catch-ups via creditOppMeterFastMovesStatic, and filters relock/proactive-timeout noise in opp-energy-audit.',
      'Actor-Scoped BLOCKED! Shield Gates, Pending Shield-Drop Hold & Rebound Shield Sync (OverlayService.kt): Adds isBlockedBannerRecentForDefenderActorStatic and hasStableTopHudForPlayerShield so opponent shields cannot trigger false player shield drops on HUD fade-out, holds user charge settlement during active 1..3-frame opp shield debounce, and widens Retroactive Shield Sync on <= 12% HP rebounds.',
      'Dual-Form Calibration Sunset & Coach coach_v1_20261204_330b Sync (OverlayService.kt, scripts/train-coach-engine.mjs, TeamAndMetaEngine.kt, coachModelDefaults.ts, scripts/nightly-telemetry-audit.mjs): Sets ENABLE_VISUAL_FORM_CALIBRATION_LOGGING = false, fixes Kotlin Double formatting across all 7 synced blocks in TeamAndMetaEngine.kt for coach_v1_20261204_330b (330 battles, CV Brier 0.2055, ECE 0.0294), and adds v10.35/v10.51 retroactive resolution rules.'
    ]
  },
  {
    version: 'v10.51',
    codename: 'Close-CP Opening Swap Guard, 2nd-Ring Energy Calibration, Lethal User KO & Coach 316b Sync',
    date: 'Dec 2026',
    summary: 'Preserves immediate close-CP Turn-0 opponent lead swaps, calibrates early 2nd-ring charge overcharge fills while protecting ★HP-verified opponent energy on proactive rollbacks, adds symmetric 0-shield lethal user KO detection, and syncs Coach model coach_v1_20261203_316b.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Immediate Close-CP Opening Lead Swap Guard (OverlayService.kt, OverlayFixesUnitTest.kt): Adds shouldTreatOpeningSpeciesChangeAsLeadSelfCorrectionStatic, tracks openingLeadMatchTier across battle resets, increments leadConfirmFrames while detectedOpponents.size == 1, lowers hasChangedCpFromOpeningLead to >= 2 CP difference, and blocks lead self-correction overwrites between distinct exact-match species (e.g., Morpeko CP 1482 -> Nidoqueen CP 1478).',
      'Early 2nd-Ring Overcharge Calibration, ★HP Rollback Preservation & Dig = 45E Sync (PixelScannerEngine.kt, OverlayService.kt, PokemonDatabase.kt, pokemonDb.ts, OverlayFixesUnitTest.kt): Adds adjustSecondFillOverPctStatic in resolveSub50AndMultiRoundEnergy for early white-ring 2nd-fill compression (overPct 7..28), adds computeProactiveRollbackOppEnergyStatic in rollbackPendingProactiveStep so proactive rollbacks never wipe independent ★HP-verified opponent energy, and syncs offline Dig to 45E.',
      'Lethal Disappearing User KO Attribution (OverlayService.kt, OverlayFixesUnitTest.kt): Adds shouldMarkLethalDisappearingUserKoStatic in resolvePostChargedOpponentAttack so unshielded 0-shield lethal opponent charged moves register 0% KO even when Pokéball dimming lags until after replacement spawn (while keeping unbusted Mimikyu Disguise protected).',
      'Coach Model coach_v1_20261203_316b Sync & Nightly Audit Hygiene (coachModelDefaults.ts, TeamAndMetaEngine.kt, shared-ts-helpers.mjs, nightly-telemetry-audit.mjs): Syncs bundled Web & Android Coach defaults to coach_v1_20261203_316b (316 battles / 5,647 states, CV Brier 0.2039, ECE 0.0311), updates usesFullGsonToJsonFinalTrace for appendBattleDeepTraceFrameJson(, and marks verified v10.34/v10.35/v10.41 audit items resolved.'
    ]
  },
  {
    version: 'v10.50',
    codename: 'Shadow Debiasing, Optimal Synergy & 100% Free Shadow What-If Analyzer',
    date: 'Dec 2026',
    summary: 'Eliminates Shadow suppression across heuristic evaluators, Stage 1/2 Team Builder synthesis, and Core Completer while launching a 100% Free Shadow vs. Non-Shadow What-If Substitution Analyzer across all leagues on Web and Android.',
    icon: '🌑',
    accentColor: '#A855F7',
    highlights: [
      'Shadow Heuristic Debiasing & Legality (combatSimulator.ts, pokemonDb.ts, PokemonDatabase.kt, TeamAndMetaEngine.kt): Removes hardcoded shadowBulkDelta penalties, widens Shadow fast-move scaling to [0.55, 1.85] with symmetric DPT-gated pressure, enriches offline GL/UL rankings and seeds, fixes move display casing, and auto-swaps illegal Return when switching Purified -> Shadow.',
      'Stage 1/2 Shadow Synergy & Core Completer (tempoSynthesisEngine.ts, TempoSynthesisEngine.kt, tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, microMetaCompleterEngine.ts, MicroMetaCompleterEngine.kt): Adds Top-25 dual-form seeding, Stage 2 Shadow Sibling pass, 75/25 lead action blend, selection-only bulkStabilityAdj (zero arbitrary Shadow-count cap), and Core Completer Stage 2 Shadow competition.',
      '100% Free Shadow What-If Analyzer (ShadowWhatIfBar.tsx, App.tsx, TeamEditorSlotCard.tsx, MainActivity.kt, item_editor_pokemon_slot.xml): Evaluates up to 2^3 = 8 mixes on Saved Teams & Anti-Meta cards with Δ Sim EV, Δ Core BR, Shield Synergy, Fast BP/Bulkpoints, Top-20 flips, Return legality & Owned Built Roster matching, plus 1-tap Team Editor Shadow toggles.',
      'Golden Parity & Unit Tests (tempo_golden_vectors.json, run-tempo-parity-tests.mjs, TempoGoldenParityTest.kt): Adds synchronized TS & Kotlin shadowParityVectors covering normalization, Return legality, heuristic debiasing, and What-If determinism.'
    ]
  },
  {
    version: 'v10.41',
    codename: 'Dynamic Morpeko Aura Wheel Type Tracking',
    date: 'Dec 2026',
    summary: 'Tracks Morpeko’s Hunger Switch dynamically across Android live HUD, Shield Decision Card, 1v1/IV Lab evaluators, 3v3/mid-battle turn simulators, and Cloudflare DVR replay — flipping Aura Wheel between Full Belly Electric (⚡) and Hangry Dark (🌙) on every charged attack and resetting to Full Belly Mode on switch-out or faint.',
    icon: '⚡',
    accentColor: '#A855F7',
    highlights: [
      'Live Android HUD, Shield Card & DVR Frame State (OverlayService.kt, BattleDvrEngine.kt, overlay.html): Adds Layer 1 idempotent charged-move flipping + Layer 2 OCR banner sync, pre-throw Hangry damage snapshots, switch-out/faint resets, DVR frame persistence, and automatic ⚡ / 🌙 badges.',
      '3v3 & Mid-Battle Turn Simulators (TempoTurnSimEngine.kt, tempoTurnSimEngine.ts, TeamAndMetaEngine.kt, battleQuality.ts): Tracks per-side Morpeko Hangry state with switch-out resets and evaluates 2-throw type-flip setups vs direct +1 Atk Aura Wheel in selectMoveZeroGc.',
      '1v1, Meta & IV Lab Evaluators (PokemonDatabase.kt, pokemonDb.ts, IvMatrixEngine.kt, combatSimulator.ts, teamAndMetaEngine.ts): Replaces the static 60/40 blend with stateful Electric <-> Dark throw alternation while preserving Aura Wheel STAB.',
      'Cloudflare DVR Replay & Parity Tests (watch-client.js, TempoGoldenParityTest.kt, run-tempo-parity-tests.mjs): Syncs /watch/:shareId replay and coach audit to frame/timeline Hangry state and adds full Kotlin/TS parity + Android state-machine tests.'
    ]
  },
  {
    version: 'v10.40',
    codename: '7-Pillar CPU & 120 Hz Outer-Display Efficiency Overhaul',
    date: 'Dec 2026',
    summary: 'Cuts CPU, memory-bandwidth, ML Kit OCR, and 120 Hz WebView compositor overhead across folded 1080p outer displays and older Android devices via 1080p short-edge capture capping, a 3-slot lock-safe bitmap pool, pre-match lobby/standby pacing gates, zero-allocation HP scanning, trimmed OCR composites, Main-thread metadata caching, GPU-composited WebView animations, and zero-reflection 30 FPS DVR trace serialization.',
    icon: '⚡',
    accentColor: '#10B981',
    highlights: [
      'Short-Edge 1080p Capture Cap & 3-Slot Bitmap Pool (OverlayService.kt, CpuOptimizationParityTest.kt): Keeps 1080×2424 outer displays 1:1 while downscaling QHD+ devices, adds 960p Battery Saver scaling, eliminates triple full-frame memcpy, and resizes VirtualDisplay in-place.',
      'Pre-Match Lobby Gate & Standby Pacing (OverlayService.kt): Skips idle corridor HP scans and throttles pure lobby OCR to 650/900ms behind hasLobbyCombatOrEntryCue while keeping 15Hz battle-entry wakeups instant, and skips empty Dispatchers.Main hops.',
      'Sparse 3D Sampling, Zero-Alloc HP Scanner & OCR Diet (PixelScannerEngine.kt, OverlayService.kt): Reads only sampled 3D rows, adds classifyHpFillBand1To3 + 2px X-step + primitive scratch arrays, pre-scales OCR binarization crops, and omits empty dstMidBannerBw strips.',
      'Payload Caching, 120 Hz WebView Compositing & Zero-Reflection DVR Trace (TeamAndMetaEngine.kt, OverlayService.kt, overlay.html, BattleDvrEngine.kt): Adds Crowd-ELO negative cache, Stealth/hidden-shield short-circuits, opacity/transform halos, demand-driven swap timers, and appendBattleDeepTraceFrameJson.'
    ]
  },
  {
    version: 'v10.36',
    codename: 'Charged Move Swap, C1/C2 Sim Symmetry, Keyboard-Safe Move Pop-Down & Legacy * Markers',
    date: 'Dec 2026',
    summary: 'Adds one-tap Charged Move 1 <-> 2 swap buttons across Web and Android editors with Pokémon GO Return Slot-1 enforcement, eliminates all Charged Slot 1 vs 2 simulator tie-break biases across TS and Kotlin engines, flips bottom-row move selector dropdowns above mobile soft keyboards, and marks Legacy/Elite moves and Return with * while defaulting them to Slot 1.',
    icon: '⇄',
    accentColor: '#38BDF8',
    highlights: [
      'One-Tap Charged Move Swap & Return Slot-1 Lock (TeamEditorSlotCard.tsx, IvLabTab.tsx, App.tsx, item_editor_pokemon_slot.xml, MainActivity.kt): Adds ⇄ buttons between C1 and C2 in Team Builder, Show 6, IV Lab, and Built Pokémon editors and enforces Return in Charged Slot 1.',
      'Charged Slot 1 vs. 2 Simulator Symmetry (pokemonDb.ts, combatSimulator.ts, tempoTurnSimEngine.ts, ivMatrixEngine.ts, PokemonDatabase.kt, TempoTurnSimEngine.kt, TeamAndMetaEngine.kt, IvMatrixEngine.kt): Eliminates insertion-order & depth bias in turn-by-turn cycle sim, shield matrix, 3v3 rollout, and IV matrix, verified by new symmetry parity tests.',
      'Keyboard-Safe Flip-Up Move Selector (MoveAutocompleteInput.tsx, MainActivity.kt): Dynamically measures visualViewport / IME visible display frame to clamp height and flip move pop-downs above bottom-row inputs.',
      'Legacy & Return * Markers + Slot-1 Defaulting (pokemonDb.ts, PokemonDatabase.kt, Web & Android UI): Displays * on Legacy/Elite moves and Return across dropdowns and cards while keeping stored move names clean, and defaults Return > Legacy to Slot 1.'
    ]
  },
  {
    version: 'v10.35',
    codename: 'Electric Badge Vision, Charged Defender/KO Attribution, Raw-Pre-Floor Fast-Move Revert & Coach Sync',
    date: 'Dec 2026',
    summary: 'Fixes bright-yellow Electric type badge glyph detection (Unovan Stunfisk), hardens charged-attack defender, catch-swap, and lethal-KO attribution, evaluates raw pre-floor energy in the higher-EPT fast-move revert guard (Annihilape Counter -> Low Kick), syncs bundled Coach defaults to coach_v1_20261202_295b, and adds v10.34 auto-item retroactive audit rules.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Electric-Type Badge Glyph & Color Prototype (PixelScannerEngine.kt, OverlayFixesUnitTest.kt): Adds adaptive white-glyph contrast for bright saturated Electric rings and updates the Electric badge prototype + tie-breaker.',
      'Charged Defender, Catch-Swap & Lethal-KO Attribution (OverlayService.kt, OverlayFixesUnitTest.kt): Prevents post-hit player swaps from overwriting pre-charge HP drops, catches same-frame opponent catch-swaps, and detects 0-shield lethal KOs during post-faint switch pauses.',
      'Raw Pre-Floor Fast-Move Revert (OverlayService.kt, OverlayFixesUnitTest.kt): Evaluates pendingChargedAttackRawPreFloorOppEnergy + physical phase ceiling so floor padding never hides impossible non-standard fast-move locks.',
      'Coach Model coach_v1_20261202_295b Sync & Retroactive Audit Rules (coachModelDefaults.ts, TeamAndMetaEngine.kt, nightly-telemetry-audit.mjs): Syncs bundled TS/Kotlin Coach defaults to coach_v1_20261202_295b while keeping visual form calibration logging active for live Castform/Stunfisk verification.'
    ]
  },
  {
    version: 'v10.34',
    codename: 'State-Machine Concurrency Hardening, Energy/Vision Audit Fixes & OOM Prevention',
    date: 'Dec 2026',
    summary: 'Eliminates the Vision vs. OCR concurrency data race on Attack incoming!, tightens the opponent energy overcount auditor, fixes ★HP meter catch-up stacking, missed-prompt banner deduction, snuck-move double-crediting, Castform Normal-type badge vision, false-faint resurrection, and Mimikyu Disguise release, and bundles Android OutOfMemoryError storage compaction and sprite-cache hardening.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Vision vs. OCR State-Machine Serialization & Tightened Overcount Auditor (OverlayService.kt, OverlayFixesUnitTest.kt): Serializes state-machine ticks onto Dispatchers.Main with battleResetEpoch + battleStateMachineLock (keeping pixel scanning, OCR, and 320x210 WebP encoding off Main), latches pendingChargedAttackActor immediately on entry, and tightens evaluateOppEnergyOvercountStatic() slack to +250ms + 1 fast move.',
      '★HP Catch-Up Deduplication, Missed-Prompt Deduction & Snuck-Move Guard (OverlayService.kt, OverlayFixesUnitTest.kt): Deduplicates ★HP meter catch-up via creditOppMeterFastMovesStatic(), deducts opponent charged moves from mid-banner OCR if Attack incoming! was missed, and blocks double-crediting pre-promoted snuck moves.',
      'Castform Normal-Type Badge Vision, Faint Resurrection Guard & Mimikyu Disguise Release (PixelScannerEngine.kt, OverlayService.kt, OverlayFixesUnitTest.kt): Adds hollow-ring Normal-type badge scoring for all 4 Castform forms, blocks false resurrection onto >=80% post-KO replacements while syncing energy meters, and releases pendingChargedAttackActor after Disguise busts.',
      'OutOfMemoryError Prevention & Storage Compaction (AndroidManifest.xml, SilphScopeApp.kt, PokemonSpriteLoader.kt, GitHubCloudSync.kt, MainActivity.kt, AntiMetaRunManager.kt, StorageCompactionOomTest.kt, src/App.tsx, src/data/battleLogExport.ts): Strips oversized thumbnails, bounds pending telemetry and battle-log JSON storage, caps sprite/Coil memory, and enables largeHeap.'
    ]
  },
  {
    version: 'v10.33',
    codename: 'Collapsed Anti-Meta Default & Previous Season(s) Picker',
    date: 'Dec 2026',
    summary: 'Defaults the Anti-Meta Team Builder to collapsed on Web and Android, defaults the Battles timeframe filter to Current Season, renames Previous Season to Previous Season(s) everywhere, and adds a secondary by-name season selector seeded with all 10 official GBL seasons.',
    icon: '🗓️',
    accentColor: '#38BDF8',
    highlights: [
      'Collapsed Anti-Meta Builder Default (App.tsx, MainActivity.kt, activity_main.xml): Opens the Teams page with the Anti-Meta Generator collapsed by default and adds a Hide ▲ collapse button inside the Web builder header.',
      'Current Season Default & Previous Season(s) By-Name Selector (App.tsx, AppThemeAndModels.tsx, battleLogExport.ts, eloChartPngExport.ts, EloTiltDashboard.tsx, MainActivity.kt, OverlayService.kt, EloChartPngExporter.kt, activity_main.xml): Defaults Battles to Current Season, renames Previous Season to Previous Season(s) in filter & export pickers, and shows a secondary selector covering Max Out through Twilight Trails plus All Previous Seasons.'
    ]
  },
  {
    version: 'v10.32',
    codename: 'Pre-Rank 20 Badge OCR, LAST SEASON Isolation & ELO Prompt Suppression',
    date: 'Dec 2026',
    summary: 'Enables pre-Rank 20 bare rank numeral OCR on the CURRENT SEASON shield badge with a 2x upscaled badge-crop fallback, isolates CURRENT SEASON scans from LAST SEASON ratings, and suppresses false ELO scan prompts until Rank 20 is unlocked.',
    icon: '🏅',
    accentColor: '#10B981',
    highlights: [
      'Pre-Rank 20 Shield Badge OCR & Focused 2x Fallback (GblRankRampEngine.kt, OverlayService.kt, OverlayFixesUnitTest.kt): Scans bare 1–20 rank numerals directly from the CURRENT SEASON left shield badge, adds an automatic 2x upscaled badge-crop ML Kit OCR fallback, accelerates 2-frame rank confirmation, and confirms pre-Rank 20 Guided Scans with haptic and banner feedback.',
      'LAST SEASON Isolation & Pre-Rank 20 ELO Prompt Suppression (GblRankRampEngine.kt, OverlayService.kt, MainActivity.kt, overlay.html): Caps CURRENT SEASON OCR strictly above Ends in / SEE SCHEDULE / LAST SEASON so prior-season ratings never leak into current ELO, and suppresses 5/5 Scan ELO prompts and .due highlights while curElo == null && !isRank20Unlocked.'
    ]
  },
  {
    version: 'v10.31',
    codename: 'Anti-Meta Pass-by-Pass Progress Status & Local Run Persistence',
    date: 'Dec 2026',
    summary: 'Adds live 6-pass (and 3-pass rank-range) progress reporting with determinate 0%–100% progress bar, cup/step counters, live elapsed timer, and cooperative Cancel across Android and Web, plus process-scoped background execution and local persistence so generated teams survive app switches until the next run.',
    icon: '🧪',
    accentColor: '#A855F7',
    highlights: [
      'Live Pass-by-Pass Anti-Meta Progress & Cancel (TeamAndMetaEngine.kt, TempoSynthesisEngine.kt, TempoTurnSimEngine.kt, teamAndMetaEngine.ts, App.tsx, MainActivity.kt): Surfaces Pass 1/6–6/6 titles, species/trio/3v3 simulation counters, determinate progress bar, live M:SS timer, and Cancel button across single and multi-cup runs.',
      'Background Survival & Local Run Persistence (AntiMetaRunManager.kt, MainActivity.kt, App.tsx): Moves Android generation to a process-scoped manager and persists completed runs in filesDir/antimeta_last_run_v1.json (Android) and localStorage (Web) so teams never vanish when switching apps and remain displayed until the user runs Generate again.'
    ]
  },
  {
    version: 'v10.30',
    codename: 'Cross-Platform Parity, Combat Engine Alignment & Architecture Deduplication',
    date: 'Dec 2026',
    summary: 'Delivers full Web, Android, and Cloudflare Worker parity across D1 Vault sync, combat & Show-6 simulation math, ~5,000+ lines of UI/engine/Worker code deduplication, cross-platform UI gap closures, stale documentation cleanup, and expanded 30-vector golden & SSR smoke tests.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'D1 Vault Sync, Coach Links & Worker Client Pipeline (worker.mjs, watch-client.js, vault-client.js, GitHubCloudSync.kt, App.tsx, MainActivity.kt): Unifies Show-6 Rosters & preferences in D1, removes legacy GitHub OAuth paths, adds VIP 14d Coach Link (?reviewToken=) buttons on Web & Vault cards, and bundles Worker client assets cleanly in Vite builds.',
      '1:1 Combat, Show-6 & IV Lab Parity (tempoTurnSimEngine.ts/kt, combatSimulator.ts, PokemonDatabase.kt, show6Engine.ts/kt): Aligns SequenceEval, Morpeko/Aegislash/Cramorant/Mimikyu mechanics, cmpAtk-only CMP, Move+ scaling, 122 move buff entries, Lv51 Best Buddy toggles, and Show-6 3-branch playouts.',
      'Deduplication & High-Value UI Gaps (TeamEditorSlotCard.tsx, item_editor_pokemon_slot.xml, canvasExportUtils.ts, battleLogExport.ts, GoBattleLogImporter.kt, MetaTab.tsx, IvLabTab.tsx): Deduplicates 3-slot editors and PNG/export utilities; adds Web manual + Log Battle, Export AI Dataset JSON, Meta Auto/Flat 0/Ultra/Reset controls, Built delete confirmations, Android Anti-Meta Raid Hundo Mega IV toggle, Cross-Mode target picker, Meta 📦 Built badges, and local JSON/CSV GOBattleLog import.'
    ]
  },
  {
    version: 'v10.20',
    codename: 'Micro-Meta Shift Radar, Season Transition Triage, Nemesis Adapter, Top-10 Core Completer & Archived Teams',
    date: 'Dec 2026',
    summary: 'Delivers full Android, Web & Cloudflare Worker parity for live 24h/72h Micro-Meta Shift Radar, Empirical Bayes shrinkage (with strict season-clamping across 1 PM PT boundaries and Days 1–14 Season Transition Triage), Continuous 50%–100% Nemesis Adapter, Pre-Lock 3-Slot Vulnerability Advisor with 0-Dust checks, Pass-2 Top-10 Core Completer (with Owned Only & IV Lab links), Pre-Battle 72h Lead Surge tags, Smart Season Forking, and Archived Teams with HUD unarchive.',
    icon: '🧩',
    accentColor: '#A855F7',
    highlights: [
      'Live 24h/72h Micro-Meta Shift Radar & Season Transition (microMetaCompleterEngine.ts, MicroMetaCompleterEngine.kt, worker.mjs, MetaTab.tsx, MainActivity.kt): Season-clamped Empirical Bayes fusion across Personal + 14d GO Battle Log UTC slices (<= 256 KB D1) + Crowd ELO w24h/w72h/w14d, Day 1–14 Transition Triage, Breakout Cores, Saved Team Re-Ranker, and Pre-Battle 🔥 +X% 72h Lead Surge tags.',
      'Pre-Lock Slot Impact, Nemesis Adapter & Top-10 Core Completer (MicroMetaCompleterPanel.tsx, MicroMetaCompleterUi.kt): Highlights the most vulnerable slot pre-lock, offers 0-Dust Reorder/TM fixes, blends 50%–100% Nemesis targets (default 65%), and runs 8×3 + Level 2B Pass-2 synthesis with 📦 Owned Only filtering and ⚖️ Check in IV Lab shortcuts.',
      'Archived Teams Sub-Tab, Split W-L & Smart Season Forking (App.tsx, MainActivity.kt, OverlayService.kt, overlay.html): Adds Active | Archived sub-tabs with Split Season/All-Time W-L, Season-Scoped Playbooks, 🌱 Fork for New Season w/ default-checked Archive prior version, and 1-tap post-battle/HUD unarchiving.'
    ]
  },
  {
    version: 'v10.11',
    codename: 'Unified Battles Scroll, Post-Set End-of-Season ELO Anchors & Official 1 PM PT GBL Season Bounds',
    date: 'Dec 2026',
    summary: 'Unifies the Android Battles tab into a single scrollable viewport with a 1-tap collapsible summary stats drawer, persists postSetElo on set-closing battles so season-ending peaks and ranks stay plotted across Previous Season and All-Time views, and aligns GBL season boundaries to official 1:00 PM Pacific changeover timestamps.',
    icon: '📈',
    accentColor: '#38BDF8',
    highlights: [
      'Unified Battles Scroll & 1-Tap Collapsible Stats (activity_main.xml, MainActivity.kt): Keeps only Title/ELO and Sub-tabs pinned while Actions, Filters, and all 3 Stat Banners scroll cleanly inside scroll_battle_log_page with an instant Hide/Show summary drawer.',
      'Persistent Post-Set End-of-Season ELO Anchors (AppModels.kt, OverlayService.kt, EloTiltAnalyticsEngine.kt, eloTiltAnalytics.ts, App.tsx): Stamps postSetElo on the latest set-ending battle and renders it across Previous Season, All-Time, Team Attribution, GBL Wrapped, and PNG exports.',
      'Official 1:00 PM Pacific GBL Season Bounds (OverlayService.kt, MainActivity.kt, AppThemeAndModels.tsx, App.tsx): Snaps ScrapedDuck season windows to go-battle-league UTC timestamps (21:00Z PST / 20:00Z PDT) and repairs stale cached 10:00 local-time bounds.'
    ]
  },
  {
    version: 'v10.10',
    codename: 'Creator & Sharing Suite: 1-Tap Team Cards (?team=), Dual-Format GBL Wrapped & 9:16 Highlight Clip Studio',
    date: 'Dec 2026',
    summary: 'Delivers full Android + Web + Worker parity for the Creator & Sharing Suite (#8 + #6): 1-tap 16:10 Team Card PNGs with real sprites, Shadow aura/flames, Lv51 Best Buddy markers, BMF/WAE/EQ stats, and cross-platform ?team= / silphscope://team 1-tap imports; dual-format 9:16 & 4:5 End-of-Season GBL Wrapped PNGs; and the 720×1280 @ 30fps 9:16 Highlight Clip Exporter with auto clutch inflection anchoring, synced HUD stage, and smart Trainer IGN privacy blur.',
    icon: '🎬',
    accentColor: '#38BDF8',
    highlights: [
      '#8 1-Tap Shareable Team Cards & ?team= Deep-Link Codec (App.tsx, MainActivity.kt, creatorCardsAnalytics.ts, CreatorCardsAnalyticsEngine.kt, worker.mjs): Renders 2× Retina 16:10 Variant A Team Cards with CORS-safe sprites via /v1/sprites/proxy, Shadow aura/S_ notation, Lv51 Best Buddy badges, and instant cross-platform ?view=teams&team= / silphscope://team sharing (100% Free).',
      '#8 Dual-Format End-of-Season GBL Wrapped (EloTiltDashboard.tsx, MainActivity.kt, creatorCardsPngExport.ts, CreatorCardsPngExporter.kt): Generates 9:16 Story/Shorts and 4:5 Feed/Discord PNG summaries with sparkline trajectory, Top Climber trio, MVP Safe-Swap, Nemesis Lead, Luck vs. Skill, and Sweet Spot stats (Free Current Season; Archive on Supporter+).',
      '#6 720×1280 @ 30fps 9:16 Highlight Clip Studio (worker.mjs, HighlightClipExporter.kt, App.tsx, MainActivity.kt): Adds browser Clip Studio on /watch/:shareId and background Android MediaExtractor/MediaCodec/MediaMuxer transcoding with uncropped gameplay framing, synced HUD strip, max-|deltaFog| clutch auto-anchoring, and frosted Trainer IGN privacy blur (Supporter+ / Pro / VIP).'
    ]
  },
  {
    version: 'v10.01',
    codename: 'Multi-Turn Pre-Zoom Energy Restore, Matchup-Anchor Relock, Opening Swap Guard & BYOK Flash Fallback',
    date: 'Nov 2026',
    summary: 'Eliminates false energy-overcount alerts on re-entering banked opponents via per-phase phaseStartOppEnergy auditing, extends pre-cutscene rollback snapshot/restore across all 1t–5t fast moves, preserves and rescales prior-matchup banked energy during mid-battle fast-move locks, guards opening "Go," swap banners against false intro resets and battle-clock rewinds, adds bounded 2t–5t post-charge/swap catch-up, updates Stage 0 Coach-before-Audit ordering and move stats, and adds multi-model BYOK Gemini Flash fallback.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Per-Phase Overcount Audit & 1t–5t Pre-Zoom Restore (OverlayService.kt, GitHubCloudSync.kt): Audits ENERGY_OVERCOUNT_OR_UNDEDUCTED per combat phase via phaseStartOppEnergy / phaseResetSeq and extends snapshotPreZoomOppEnergyIfNeeded & computePreZoomOppRestoreStatic across all 1t–5t fast moves.',
      'Matchup-Anchor Relock, Opening Swap Guard & Bounded 2t–5t Catch-Up (OverlayService.kt, OverlayFixesUnitTest.kt): Preserves oppInMatchupAnchorOppEnergy on fast-move locks, blocks undimmed "Go," swap intro resets & clock rewinds, and adds bounded 2t–5t catch-up +750ms post-charge grace.',
      'Stage 0 Coach-Before-Audit Pipeline & BYOK Flash Fallback (scripts/*.mjs, App.tsx, MainActivity.kt): Trains/publishes Coach before digest creation, updates Waterfall/Dragon Tail/Scratch/Bite/Extrasensory audit stats, and adds automatic Gemini Flash model fallback/discovery for BYOK Coach debriefs.'
    ]
  },
  {
    version: 'v10.00',
    codename: 'Coach Grading v11, Tiered D2/D3/D4 Parity, Compact Swap Pills & ELO Set Grade Trends',
    date: 'Nov 2026',
    summary: 'Unifies Android and Web Coach grading (schema v11) with 1:1 D2/D3/D4 Expectiminimax parity and bundled coach_v1_20261130_272b weights, introduces tier-gated Coach Analysis Depth settings (VIP D4 3-ply Championship / Pro D3 Deep / Standard D2), compacts Swap Reaction pills into ⚡ Sw / Ch / St (+post-lock turns & extra fasts), adds a Set Coach Grade Trend chart and Fatigue Coach averages to ELO & Tilt, and surfaces filtered 3-metric Execution/Timing/Swap averages across Battle Logs and Replays.',
    icon: '🧠',
    accentColor: '#38BDF8',
    highlights: [
      'Kotlin == TS D2/D3/D4 Lookahead Parity & Schema v11 Backfill (TeamAndMetaEngine.kt, battleQuality.ts, coachModelDefaults.ts, MainActivity.kt, d1VaultSync.ts, GitHubCloudSync.kt): Fixes sharpBranches searchDepth and TS team-slot/observed-move packing parity, syncs coach_v1_20261130_272b, retains compacted timelines on the newest 300 logs, and upgrades full history on schema/depth changes with updatedAt sync.',
      'Tier-Gated Coach Depth Settings & Compact ⚡ Sw / Ch / St Pills (OverlayService.kt, CompanionShell.tsx, App.tsx, MainActivity.kt, activity_main.xml, worker.mjs): Syncs coach_search_depth across devices (D2 Std / D3 Deep 🏆 / D4 Ultra 👑) and prints 🧠 D{simDepth} + ⚡ XSw(+YT) · XCh · XSt (+XF fasts) across Set Cards, Replay modals, Help Glossary, and /watch/set Reels.',
      'ELO & Tilt Set Coach Grade Trend + 3-Metric Battle Logs Averages (eloTiltAnalytics.ts, EloTiltAnalyticsEngine.kt, EloTiltDashboard.tsx, TempoGoldenParityTest.kt, EloTiltAnalyticsEngineTest.kt): Plots 0–100 S/A/B/C/D Set Coach Grades alongside ELO correlation and Fatigue buckets, adds 3-column Coach Averages to Battle Logs and Replay vs-Avg comparisons, and validates everything under Parity Vector #21 & ELO Test #11.'
    ]
  },
  {
    version: 'v9.91',
    codename: 'GBL Rank 1–20 Season Ramp Tracker & Pre-Battle Card Requirements',
    date: 'Nov 2026',
    summary: 'Tracks GO Battle League progression from Rank 1 to Rank 20 with strict set-completion and zero-win-overflow rules, printing a compact 1-line rank-up requirement strip inside the Pre-Battle Card, upgrading the idle <R20 pill to live rank progress, syncing Rank 1–20 via GBL Lobby OCR and Cloud Vault, and adding an interactive Rank 1–20 roadmap card in ELO & Tilt while unranked.',
    icon: '🏅',
    accentColor: '#38BDF8',
    highlights: [
      'Pure 1:1 Rank 1–20 Progression Engines (GblRankRampEngine.kt, gblRankRamp.ts): Canonical 19-step requirements with strict set-boundary promotion, no win carry-over, R18→19 20W/25W toggle, automatic new-season reset, and instant ELO-unlock transition.',
      'Pre-Battle Card 1-Line Strip, Live Idle Chip, Lobby OCR & Dual Keypad (overlay.html, OverlayService.kt): Prints live progress & needed wins/battles right below the Pre-Battle Card header (100% free), syncs Rank via ML Kit Lobby OCR, and adds a 🎯 ELO / 🏅 Rank 1–19 switcher to the zero-IME keypad.',
      'Cloud Vault Sync & ELO/Tilt Roadmap Card (GitHubCloudSync.kt, d1VaultSync.ts, EloTiltDashboard.tsx, MainActivity.kt): Bidirectionally syncs Rank anchor state across devices and surfaces a themed Rank 1–20 progress card with milestone badges and quick manual steppers while < R20.'
    ]
  },
  {
    version: 'v9.90',
    codename: 'Coach Grading v10, Post-Set Loss Breakdowns, Swap Reaction & BYOK AI Deep-Dive',
    date: 'Nov 2026',
    summary: 'Overhauls Post-Battle & Set Coach grading (schema v10) with KO liveness fixes, smooth logistic terminal win-probability curves, base-92 per-battle normalized scoring with capped clutch rewards, informational Swap Reaction tracking, 0–3T Caught-Throw & Resisted/Overkill flags, on-device winnability-ranked Loss Breakdowns, and an optional BYOK Gemini 2.5 Flash AI Deep-Dive across Android, Web, and /watch/set Reels.',
    icon: '🎓',
    accentColor: '#38BDF8',
    highlights: [
      'KO Liveness Fix & Smooth Leaf EV (TeamAndMetaEngine.kt, battleQuality.ts, TempoTurnSimEngine.kt, tempoTurnSimEngine.ts): Resolves false KO blunders on match-winning throws (hpAfterPct = 0 + FAINT), replaces binary terminal rollout cliffs with a continuous logistic margin curve, and adds base-92 per-battle normalized scoring (S >= 91, capped +10 clutch rewards).',
      'Caught Throws, Wasted Moves & Swap Reaction Telemetry (OverlayService.kt, TeamAndMetaEngine.kt, battleQuality.ts): Flags 0–3T charged throws into voluntary opponent swap-ins and resisted/overkill nukes under ENERGY_WASTE while tracking INSTANT_COUNTER reaction timing (+post-lock turns) vs intentional CHIP_OR_CHARGE_PIVOT without penalty.',
      'Ranked Loss Breakdowns & Personal Gemini Key AI Deep-Dive (MainActivity.kt, GitHubCloudSync.kt, App.tsx, worker.mjs): Surfaces winnability-sorted loss breakdowns with replay Jump buttons across Android, Web, and /watch/set Reels alongside an optional Keystore-encrypted / browser-local BYOK Gemini 2.5 Flash coaching debrief.'
    ]
  },
  {
    version: 'v9.81',
    codename: 'Day-Aligned GBL Set Grouping, Partial-Set Carryover & Slot-1 Wrap Fix',
    date: 'Nov 2026',
    summary: 'Aligns Battle Log Set Audits and ELO & Tilt set buckets to each local calendar day without splitting daytime breaks, restricts cross-midnight set linking to active 12:00–1:00 AM continuations, caps partial prior-day carryover sets to remaining battles, and wraps Battle #1 of Sets #2–#5 cleanly to slot 1.',
    icon: '📅',
    accentColor: '#38BDF8',
    highlights: [
      'Day-Aligned Set Grouping & Partial Carryover (TeamAndMetaEngine.kt, battleQuality.ts): Removes same-day >6h gap splits, limits cross-midnight linking to 00:00–00:59 continuations, caps carryover sets via 6 - firstSlot, and splits after slot 5 or slot <= prevSlot.',
      'Slot-1 Wrap-Around & Midnight Key Fix (OverlayService.kt): Wraps prevCount >= 5 to gblSetSlotIndex = 1 for Battle #1 of Sets #2–#5 and limits cross-day gblSetGroupKey inheritance to midnight–1:00 AM.',
      'Kotlin & TypeScript Parity Tests (EloTiltAnalyticsEngineTest.kt, run-tempo-parity-tests.mjs): Verifies daytime gap preservation, 2/5 -> 3/5 partial carryover, and midnight-to-1AM vs. 5:56 AM splits across 19/19 parity vectors.'
    ]
  },
  {
    version: 'v9.80',
    codename: 'Visual Dual-Form Identification (2D Type Badges + Shadow-Safe 3D Form Classifier)',
    date: 'Nov 2026',
    summary: 'Ships the full two-layer Visual Dual-Form Identification engine: a plate-anchored Frame-1/Frame-2 2D Type-Badge scanner for distinct-type forms (Necrozma, Zacian/Zamazenta, Urshifu, Galarian Birds, Hoopa, Megas, and Player Untracked Teams) paired with a Shadow-masked 12-float 3D Same-Type Classifier for Kyurem, Giratina/Dialga/Palkia, Genies, Zygarde, Deoxys, and Armored/Shadow Mewtwo under 5-tier FormResolver lock precedence and automated DVR weight calibration.',
    icon: '🔀',
    accentColor: '#38BDF8',
    highlights: [
      'Layer A Plate-Top 2D Type-Badge Scanner & Untracked Parity (PixelScannerEngine.kt, PokemonDatabase.kt): Scans white-nameplate-anchored [Primary, Secondary] badges on both Opponent and Player Untracked sides with luma compensation, legal-pair HSV/RGB channel tie-breakers, and 27 new static variant fallbacks.',
      'Layer B Shadow-Masked 3D Same-Type Classifier (PixelScannerEngine.kt, OverlayFixesUnitTest.kt): Evaluates 12-float geometric/achromatic features with Shadow aura masking, Trainer Avatar/zoom exclusion, and midpoint-centered linear weights across 11 same-type multi-form families including the Shadow Mewtwo single-survivor rule.',
      '5-Tier FormResolver Precedence & Calibration Pipeline (OverlayService.kt, BattleDvrEngine.kt, scripts/train-visual-form-weights.mjs, scripts/nightly-telemetry-audit.mjs): Enforces MANUAL > Hard Combat > 2D Type Badge > Combat ΔHP > 3D Form > Prior with quiet opening entry and automated Daily Audit calibration readiness checks.'
    ]
  },
  {
    version: 'v9.71',
    codename: '1-Turn Fast-Move Cadence Fix, Immediate "Go!" Catch-Swaps, Neutral Incoming Telemetry & DUO Coach Tuning',
    date: 'Nov 2026',
    summary: 'Eliminates -9E to -19E 1-turn fast-move (Dragon Breath) deficits across hidden-circle queues, manual swaps, and >8s phases with a 1-turn AFK pause guard, dispatches immediate "Go, <UserPokemon>!" catch-swaps with cutscene upward-HP locking and POSSIBLE_UNDERCHARGE classification, replaces live coaching/adherence scoring and shield directives with neutral ⚡ INCOMING telemetry, and tunes DUO Yin-Yang Core-2 routing alongside coach_v1_20261129_248b.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      '1-Turn Fast-Move Cadence & Idle Guard (OverlayService.kt, OverlayFixesUnitTest.kt): Reconciles corroborated 1-turn moves across Get Ready!, manual user swaps, and Attack incoming! within a 12s phase ceiling while guarding AFK/faint pauses.',
      'Immediate "Go!" Catch-Swap, HP Drift Lock & Undercharge Classification (OverlayService.kt, GitHubCloudSync.kt, opp-energy-audit.mjs): Switches active player slot immediately on mid-banner "Go, <Mon>!", blocks upward HP jumps during incoming throws, classifies BANNER_OCR undercharges, and logs raw pre-floor opponent charge telemetry.',
      'Neutral Incoming Headers, Adherence Removal & DUO Core-2 Routing (overlay.html, worker.mjs, TeamAndMetaEngine.kt, TempoTurnSimEngine.kt, coachModelDefaults.ts): Replaces SHIELD/TANK directives with ⚡ INCOMING headers, removes live coach adherence scoring, adds duoLeadStayMinBr=540 / duoSoftLoseMinBr=480, removes the 35 BR Slot-2 handicap on DUO lead cards, and syncs coach_v1_20261129_248b.'
    ]
  },
  {
    version: 'v9.70',
    codename: 'Visual Pre-Battle Common Leads Timeline Card (H2 HP Lanes, Smart Hybrid 2-Move & CMP Winner)',
    date: 'Nov 2026',
    summary: 'Replaces text-only pre-battle cadence with a deterministic 0S H2 Dual Stacked HP-Lane visual timeline across all 5 Common Leads: Smart Hybrid 2-move opponent markers (dashed-ring effective alt threats vs vertical pacing bars for resisted spam), un-shadowed CMP✓/✗ header pills + directional timeline arrows, W/L HP%·Energy finish pills, 1:1 3-Tier HUD damage grammar, and clean Free 1st-Charge Race gating.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      '0S 1v1 Lead Timeline Engine (TempoTurnSimEngine.kt, TeamAndMetaEngine.kt): Emits monotonic HP curves, discrete >=10%/hit heavy fast-move steps, Smart Hybrid alt-move classification, post-KO ghost timing, and un-shadowed cmpAtk CMP events off-main-thread.',
      'H2 Dual HP Lanes & 3-Tier HUD Grammar (overlay.html, public/overlay.html, overlay-asset.mjs): Renders shared 0–Tmax turn ruler, color-graded fast rails, 6-band charged shapes, resisted spam bars (┆), directional ▼CMP/▲CMP arrows, and HP%·E finish pills (PWA v966).',
      'Free Tier Sanitization & JUnit Suite (OverlayService.kt, OverlayFixesUnitTest.kt): Strips paid 0S/verdict/CMP fields in Kotlin for free_ref (compact neutral 1st-charge race) with full unit-test parity.'
    ]
  },
  {
    version: 'v9.65',
    codename: 'Full-Vault BMF v3 Sync Completion, Log Viewer Default & PvPoke Browser Caching',
    date: 'Nov 2026',
    summary: 'Ensures every battle record persists and syncs BMF v3 to D1 by bypassing RAM-only cache short-circuits during Android backfill, fixes Web Lead Lost Recovery & Safe-Swap MVP case-sensitivity parity, defaults the Web Companion to the Battle Log Viewer, and caches PvPoke gamemaster/rankings JSONs for 12h via the Browser Cache API with non-blocking ingestion.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Full-Vault BMF v3 Persistence (`MainActivity.kt`, `TeamAndMetaEngine.kt`): Adds `requirePersisted = true` during background backfill so RAM cache hits never suppress disk persistence or D1 upload.',
      'Web Log Viewer Default & Parity (`App.tsx`, `CompanionShell.tsx`, `MarketingWebsite.tsx`): Opens Companion directly into Battle Logs (`battle_log`) and fixes `firstSwapActor` uppercase + `SWAP`/`SWITCH` parity.',
      '12h PvPoke Browser Cache & Zero-Hang Startup (`pokemonDb.ts`, `App.tsx`): Caches all 8 PvPoke endpoints in `CacheStorage`, replaces the O(N²) lookup with O(N) Map indexing, and defers preset sim recalcs to the Teams tab.'
    ]
  },
  {
    version: 'v9.64',
    codename: 'Fix Android Double Stat Scaling & BMF v3 Full-Vault Re-Backfill',
    date: 'Nov 2026',
    summary: 'Eliminates the double computeEffectiveCombatStats pass in Android TempoTurnSimEngine.packCombatantForLeague and team/build helpers so non-reference IV spreads match Web 1:1, and bumps BMF quality schemaVer from 2 to 3 across Android and Web to trigger a clean full-vault re-backfill and D1 sync.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Double Stat-Scaling Fix (TempoTurnSimEngine.kt, TempoSynthesisEngine.kt, PokemonDatabase.kt, Show6Engine.kt, TeamAndMetaEngine.kt, MainActivity.kt): Uses single-pass resolveRecommendedMovesForSpecies scaling instead of re-applying IV/CP deltas on already-scaled PokemonMeta.',
      'BMF Quality Schema v3 Re-Backfill (TeamAndMetaEngine.kt, OverlayService.kt, MainActivity.kt, battleQuality.ts): Bumps QUALITY_SCHEMA_VER to 3 so Android automatically re-grades all battles and pushes corrected Luck/WAE scores to D1.',
      'Parity Regression Suite (OverlayFixesUnitTest.kt, TempoGoldenParityTest.kt, run-tempo-parity-tests.mjs): Locks in single-scaled stat & UL/ML battle quality parity.'
    ]
  },
  {
    version: 'v9.63',
    codename: 'Web & Android WAE/Luck 1:1 Parity, Full-Vault BMF v2 Backfill, Cloudflare Pages & R2 APK Hosting',
    date: 'Nov 2026',
    summary: 'Brings Web Companion and Android Battle Log Luck/WAE into 1:1 parity by backfilling the entire Android vault to 3v3-Sim BMF v2 and syncing upgraded records to D1, preserving >=15s 1-Pokémon concedes, aligning rolling 7-day (WEEK) and Previous Season bounds, and hosting silphscopepvp.com + APK releases natively on Cloudflare Pages & R2.',
    icon: '⚖️',
    accentColor: '#38BDF8',
    highlights: [
      'Full-Vault BMF v2 Backfill & D1 Sync Parity (MainActivity.kt, TeamAndMetaEngine.kt): Prioritizes active filters, backfills the entire vault, bumps updatedAt, auto-syncs to D1, and aligns calculateAggregateWAEStatic to execWae.',
      '1-Pokémon Concede Preservation & Filter Parity (MainActivity.kt, App.tsx): Stops startup migration from wiping >=15s 1-mon concedes (weight = 0.50), aligns WEEK to rolling 168h, and aligns PREVIOUS_SEASON bounds.',
      'Cloudflare Pages & R2 APK Releases (worker.mjs, wrangler.toml): Serves silphscopepvp.com via Cloudflare Pages and streams signed APK releases + /v1/version/latest from R2.'
    ]
  },
  {
    version: 'v9.62',
    codename: 'Untracked Team Post-Processing, Shadow Prior & Adherence Fixes, Coach Calibration & Worker Crypto Hardening',
    date: 'Nov 2026',
    summary: 'Prevents wrong-team "Go, <X>!" player-banner pollution and post-processes mismatched logs into "Untracked Team" with CP-inferred league and observed/best-guess movesets, removes the ML Mewtwo Shadow prior alongside 15-frame purple-confounder PRIOR auto-clear, excludes pacing/forced-faint calls from adherence scoring, hardens battle-end KO move attribution, syncs coach_v1_20261128_238b defaults, and ships Cloudflare Worker 600k-iteration PBKDF2 + dedicated HMAC key + strict Range/CORS security hardening.',
    icon: '🛠️',
    accentColor: '#34D399',
    highlights: [
      'Wrong-Team "Go!" Guard & "Untracked Team" Post-Processing (OverlayService.kt, ingest-telemetry.mjs, nightly-telemetry-audit.mjs, trigger-daily-telemetry-plan.mjs): Blocks player-nameplate swaps from polluting opponents, builds "Untracked Team" logs without creating presets (with offline/non-static DB fallback), and backfills "unknown" header metadata.',
      'Shadow Prior Removal, Adherence Hygiene, Battle-End KO & Coach Calibration (OverlayService.kt, train-coach-engine.mjs, coachModelDefaults.ts): Removes ML Mewtwo default Shadow, adds 15-frame purple PRIOR clear, excludes pacing/1-alive faints from adherenceRatePct, validates KO fallback moves, and syncs coach_v1_20261128_238b.',
      'Cloudflare Worker Crypto, Session & Range Hardening (worker.mjs, wrangler.toml, manage-keys.mjs, activate-resend-claim.mjs): Enforces dedicated HMAC/pepper secrets, upgrades password hashing to pbkdf2_600000_r6, drops legacy v1 tokens and admin unlock-key bypass, tightens CORS/416 Range handling, and adds sync-stripe-redirects.'
    ]
  },
  {
    version: 'v9.61',
    codename: 'Security Hardening (H1–H5 & M1–M5), Secure License Claiming, HttpOnly Web Auth & Build/CI Accelerations',
    date: 'Nov 2026',
    summary: 'Delivers end-to-end security hardening across Worker, Android, Web & Git history alongside major CI and Web compilation speedups: owner-verified DVR & device ingest controls, quarantine isolation for spoofed telemetry, KV password lockout, hideNames redaction, KV-backed Founder privilege flags, Stripe /claim + 6-digit email claim codes, HttpOnly cookie web sessions under strict script-src \'self\' CSP, git-filter-repo removal of legacy v6.20 keystore history, single-pass Release CI + Gradle caching, incremental tsc, and React.lazy + Rolldown chunk splitting.',
    icon: '🔒',
    accentColor: '#34D399',
    highlights: [
      'Cloudflare Worker Security & Telemetry Isolation (H1, H2, H4, M1–M3, M5): Hardened DVR ownership/flagging, bound device_ingest_v2 tokens, memory-limited quarantine/ batches for spoofed telemetry, KV pw_lockout brute-force protection, /watch hideNames redaction, and KV isFounder flags.',
      'Two-Phase Secure License Claiming & HttpOnly Web Auth (H3, M4, H5): Added Stripe /claim?session_id=... page + 6-digit email claim codes across Worker/Android/Web, moved Web sessions to HttpOnly cookies + /v1/auth/logout under strict script-src \'self\' CSP, and purged retired pre-v6.21 release.keystore history.',
      'CI, TypeScript & Vite 8 Build Accelerations (android.yml, deploy-pages.yml, tsconfig.json, vite.config.ts, App.tsx): Added setup-gradle@v4 + fetch-depth: 1 + single-pass testReleaseUnitTest assembleRelease, concurrent Pages lint+build, scoped incremental tsc, Tailwind @source, and React.lazy + Rolldown codeSplitting.'
    ]
  },
  {
    version: 'v9.60',
    codename: 'Full-Battle Causal What-If Coach, Dual-Policy Horizon Curves, Set Root-Cause Rollups & Battles Screen Instant Load',
    date: 'Nov 2026',
    summary: 'Replaces 19s static Expectiminimax cutoffs with zero-GC 480-turn full-battle mid-state rollouts (schemaVer = 9), deterministic counterfactual causal milestone diffs (<=185-char FoW-honest & labeled Hindsight clues), dual-policy Empirical + Minimax feathered horizon sparklines, lazy <1ms "▶ Play Out Alternate Timeline" scripts with FoW/Hindsight toggles, 5-Battle Set root-cause rollups across all 4 surfaces, and instant Android Battles screen loading with chunked background BMF v2 backfill & 60-card pagination.',
    icon: '🔮',
    accentColor: '#FBBF24',
    highlights: [
      'Zero-GC 480-Turn Mid-Battle Rollout & Causal Diff Engine (tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, battleQuality.ts, TeamAndMetaEngine.kt): Plays Expectiminimax & What-If branches to KO/480T and classifies SHIELD_CASCADE, SWITCH_LOCK, TEMPO_FLIP, ENERGY_WASTE, and BACKLINE_PUNISH while keeping Decision EQ 100% FoW-honest.',
      'Dual-Policy Feathered Sparklines, Lazy Alternate Timeline Scripts & Set Rollups (App.tsx, MainActivity.kt, overlay.html, worker.mjs): Adds Gold Empirical + Amber Minimax curves, two-tier uncertainty bands, "▶ Play Out Alternate Timeline" FoW/Hindsight scripts, and 5-Battle Set causal root-cause breakdowns (PWA v836).',
      'Android Battles Screen Instant Load & 60-Card Pagination (MainActivity.kt, TeamAndMetaEngine.kt, EloTiltAnalyticsEngine.kt): Replaces cold-start synchronous BMF v2 stalls and 500+ card inflation with O(1) cacheOnly lookups, chunked Dispatchers.Default backfill, precomputedBmf reuse, and 60-card Load More / Show All pagination.'
    ]
  },
  {
    version: 'v9.51',
    codename: 'Neutral Lead Win Rate, Color-Matched Luck vs. Skill Legend & Dense Chart Dot Decluttering',
    date: 'Nov 2026',
    summary: 'Adds Neutral Lead Win Rate to the Battle Log summary strip across Android (2×2 layout) and Web Companion (4-column grid), replaces monochrome Luck vs. Skill chart legend text with color-matched White/Yellow/Green pills on Android, and declutters crowded WAE markers when viewing >45-battle windows across both platforms.',
    icon: '📊',
    accentColor: '#38BDF8',
    highlights: [
      'Neutral Lead Win Rate Banner (activity_main.xml, MainActivity.kt, App.tsx): Surfaces NEUTRAL LEAD WR / NEUTRAL LEAD WIN RATE alongside Lead Won Conversion, Lead Lost Recovery, and Safe-Swap MVP.',
      'Color-Matched Legend Pills (MainActivity.kt): Styles Actual Net (White/Primary), Luck BMF v2 (Yellow/Amber), and Skill WAE (Emerald Green) chips to match plotted Canvas lines.',
      'Dense >45-Battle Dot Decluttering (EloTiltChartViews.kt, EloTiltDashboard.tsx): Hides intermediate WAE circles on >45-battle curves while retaining inspected/endpoint highlights and full tap/hover inspection.'
    ]
  },
  {
    version: 'v9.50',
    codename: 'Metrics v2 (BMF v2, Zero-Gap WAE, Decision EQ), 3-Zone Lead-State Plots & Month/30d Filters',
    date: 'Nov 2026',
    summary: 'Upgrades Matchup Favorability to 3v3 Sim / IV-aware BMF v2 with 1-mon concede weight=0.50 (<15s disconnect guard) and zero-gap Lead + Backline + Align Flip + Closeout attribution, introduces outcome-independent Decision Quality EQ (100 * exp(-1.35 * EV_lost)) and Timing Efficiency across cards and tilt guards, adds 3-Zone Lead-State Performance plots & 2× High-DPI PNG cards across all 11 themes, computes retroactive Metrics v2 upgrades dynamically on-the-fly, and adds This Month & Last 30 Days battle log timeframe filters across Web & Android.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      '3v3 Sim / IV-Aware BMF v2 & Zero-Gap WAE Decomposition (tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, battleQuality.ts, TeamAndMetaEngine.kt, OverlayService.kt): Memoized 1v1/2v2 Lead P + 3v3 rollout BMF v2 with Built IVs, ML Lv51 Best Buddy, Top-5 correlated priors, 1-mon concedes (weight=0.50), exact Actual Net = Lead Luck + Backline Luck + Align Flip + Closeout identity, and retroactive v2 backfill.',
      'Decision Quality EQ & Elevated Timing Efficiency (battleQuality.ts, TeamAndMetaEngine.kt, eloTiltAnalytics.ts, EloTiltAnalyticsEngine.kt): Evaluates Expectiminimax inflection EV loss via 100 * exp(-1.35 * sum(max(0, -deltaFog))), surfaces EQ across Luck vs. Skill, Lead-State, Team Matrix, Set Fatigue, and protects clean tough-luck streaks in BAD_LUCK_SHIELD & BAD_LUCK_STAY_COURSE.',
      '3-Zone Lead-State Plots, Standalone 2× PNGs & Month/30d Filters (EloTiltDashboard.tsx, eloChartPngExport.ts, EloTiltChartViews.kt, EloChartPngExporter.kt, App.tsx, MainActivity.kt): Adds Favorable (>=55%) / Neutral (45–55%) / Unfavorable (<45%) performance bars, Lead-Zone curve filters, standalone lead_state & embedded Snapshot PNGs, and CURRENT_MONTH / LAST_30_DAYS filters.'
    ]
  },
  {
    version: 'v9.42',
    codename: 'Charge-Circle Spike Expiry, Shadow Unflip Guard, Atomic Backline HUD Lock & Cloud Replay Hold',
    date: 'Nov 2026',
    summary: 'Hardens live battle telemetry and DVR synchronization across Android and Cloud Replay: expires and purges stale >=90% charge-circle spikes across post-KO climbs, requires >=6 clear aura frames before single-charge IN_CHG_DHP Shadow unflipping, synchronizes opponent reveal + backline goal updates atomically under dvrStateLock, holds /watch/:shareId replay energy until <Pokemon> used <Move>! banner validation, and adds 5 JUnit regression tests.',
    icon: '🛡️',
    accentColor: '#34D399',
    highlights: [
      'Charge-Circle Spike Expiry (OverlayService.kt): Expires stale left/right circle peaks after 2500ms (resolveFreshStableChargePeakStatic) and purges prior >=90% spikes on >=25% new climbs (advanceStableChargeCircleFillStatic) so earlier beams cannot misattribute later throws.',
      'Shadow Unflip Aura Corroboration & Atomic Backline HUD Lock (OverlayService.kt, BattleDvrEngine.kt): Requires >=6 clear aura frames with 0 positive aura and !fastShadowTrend before IN_CHG_DHP unflipping, and commits revealed opponents + backline recommendations under dvrStateLock.',
      'Cloud Replay Pre-Throw Energy Hold & Unit Verification (worker.mjs, OverlayFixesUnitTest.kt, nightly-telemetry-audit.mjs): Holds /watch/:shareId replay energy until "<Pokemon> used <Move>!" banner OCR or impact resolution and adds 5 JUnit tests + v9.22/v9.42 audit rules.'
    ]
  },
  {
    version: 'v9.41',
    codename: 'Shareable PNG ELO Trajectory, BMF Luck vs. WAE Skill & Season Snapshot Cards',
    date: 'Nov 2026',
    summary: 'Makes Season ELO / Win% Trajectory, BMF Luck vs. WAE Skill, and combined 2-in-1 Season Snapshot charts exportable and shareable as 2× Retina branded PNG cards across Web Companion (Share / Download / Clipboard Copy) and Android Native (FileProvider ACTION_SEND + MediaStore Gallery Save), free for all tiers and styled across all 11 WCAG AA+ themes.',
    icon: '📸',
    accentColor: '#34D399',
    highlights: [
      'Combined 2-in-1 Season Snapshot + Individual Chart PNGs: Export Trajectory, BMF Luck vs. WAE Skill, or stacked Season Snapshot cards complete with active theme styling, W-L records, net ELO Δ / Peak badges, League Impact format pills, and rolling diagnostic verdicts.',
      'Web Companion 2× Retina SVG-to-Canvas Exporter: One-tap Save PNG, Copy PNG Image (ClipboardItem), and Web Share API sharing with zero server round-trips or canvas CORS taint.',
      'Android Native Offscreen Canvas & Zero-Permission Share/Save: Scoped FileProvider (cacheDir/shared_charts/) for Android Share Sheet previews plus direct MediaStore Pictures/SilphScope PvP saving on Dispatchers.IO.'
    ]
  },
  {
    version: 'v9.40',
    codename: 'Season ELO Trajectory, BMF Luck vs. WAE Skill & Tilt Detector',
    date: 'Nov 2026',
    summary: 'Delivers the cross-platform ELO & Tilt analytics suite inside Battle Log across Web Companion (interactive SVG) and Android (native Canvas): 2-axis League Tier color + Format Variant (Open ● / Mega ◆ / Limited ▲) ELO trajectories with pre-R20 Win% fallback, Cumulative BMF Luck vs. WAE Skill decomposition, Team Attribution Matrix, Daily Set #1–#5+ Fatigue, Time-of-Day heatmap, and Calm Tilt Detector with VIP Set Audit nudges.',
    icon: '📈',
    accentColor: '#38BDF8',
    highlights: [
      'Annotated Season ELO Trajectory & 2-Axis League/Format Encoding: Post-set ELO anchor reconstruction, pre-R20 Cumulative Win% default, optional endpoint-constrained bridge ticks, background rotation bands, clickable League ELO Impact Strip, and 1-click Replay / Set Audit jumps.',
      'BMF Luck vs. WAE Skill Decomposition & Team Attribution Matrix: Separates matchmaking RNG from execution skill across Full Scope or Last 25 Battles with rolling diagnosis verdicts and sortable per-team attribution (Win%, Avg BMF%, Exec WAE, Timing Grade, Net ELO Δ).',
      'Set #1–#5+ Fatigue, Time-of-Day Heatmap & Calm Tilt Detector: Local-timezone Set-of-Day and Time-of-Day splits with n<8 low-sample guardrails, accurate battle-end requeue rest timing (<45s rapid vs. paced), bad-BMF-luck anti-false-tilt shield, and calm 1-line nudges in VIP 5-Battle Set Audits.'
    ]
  },
  {
    version: 'v9.35',
    codename: 'Zero-Save Core Drift, Dual Core + Sim EV, Fast-Move Parity & Stage-2 AI',
    date: 'Nov 2026',
    summary: 'Eliminates Core score drift when saving Anti-Meta teams into Presets by computing exact evaluateOrAutoOrderTeam preset parity alongside Stage-2 Sim EV and Sim Win %, runs league-aware Zygarde (Complete) resolution ahead of alias lookup across all live/fallback/meta threat pools, brings 1v1 fast-move DPT/statRatio scaling parity to Kotlin and TypeScript, adds 1.08x DPE move priority, shield-up -2 Def overfarming, best-counter send-in AI, calibrated sDeepCore, and a Top-15 DUO shared-counter veto.',
    icon: '⚖️',
    accentColor: '#F59E0B',
    highlights: [
      'Zero-Save Core Score Drift: Anti-Meta cards compute exact preset Core parity on save while displaying Stage-2 Sim EV alongside Core and Sim Win % on Android & Web.',
      'ML/UL Zygarde 50% Filter: League-aware Zygarde resolution runs before alias lookup across live blending, fallback pools, Stage-1 candidates, and Core Breakers.',
      '1v1 Fast-Move Parity & Stage-2 Opponent AI: Added fast-move DPT/statRatio scaling, 1.08x DPE dominance, shield-up -2 Def overfarming, best-counter send-in, and DUO shared-counter veto.'
    ]
  },
  {
    version: 'v9.34',
    codename: 'League-Aware Zygarde Complete, SE HIT_AND_RUN Guard, Mega Unification & Core Breaker Dedup',
    date: 'Nov 2026',
    summary: 'Resolves bare Zygarde cleanly to Zygarde (Complete) across Ultra & Master League while keeping Great League dynamically ranked, suppresses premature self-debuff HIT_AND_RUN bailouts when Lead A carries a non-debuff super-effective closer (e.g. Xerneas Moonblast vs. Palkia-O), unifies Mega/Primal keys and "Kyog" typos while keeping Normal vs. Shadow variants separate, and memoizes meta canonicalization across TypeScript and Kotlin.',
    icon: '🐉',
    accentColor: '#10B981',
    highlights: [
      'League-Aware Zygarde (Complete) Resolution (OverlayService.kt, PokemonDatabase.kt, TeamAndMetaEngine.kt, pokemonDb.ts, teamAndMetaEngine.ts): Splits Zygarde Complete/50%/10% entries cleanly and maps bare "Zygarde" to Complete in UL/ML (cpCap > 1500) and dynamic rankings in GL (<= 1500)',
      'SE Non-Debuff HIT_AND_RUN Suppression (TempoTurnSimEngine.kt, tempoTurnSimEngine.ts): Adds hasNonDebuffSuperEffectiveChargedMove (>= 1.55x) so Xerneas holds for Moonblast vs. Palkia (Origin) while Zacian-C neutral Close Combat retains HIT_AND_RUN',
      'Mega Display Unification, "Kyog" Cleanup & O(1) Threat Deduplication (TeamAndMetaEngine.kt, coachModelDefaults.ts, teamAndMetaEngine.ts, TempoGoldenParityTest.kt): Unifies "X (Mega)" across Top 50 Meta Audit & Core Breakers while keeping Normal vs. Shadow separate (15/15 TS + 11/11 Kotlin tests passing)'
    ]
  },
  {
    version: 'v9.33',
    codename: 'Unclamped Cross-League Scoring, Stage 2 Alt Gate, Pair Diversity & Cold-Boot Open-League Fix',
    date: 'Nov 2026',
    summary: 'Eliminates artificial Slot #2-#5 score clamping, enforces a strict +6.0 S_deep + >=simWinPct Stage 2 head-to-head alt-moveset veto with form-scoped alt retention, introduces post-loop two-pass shortlist diversity and <=2 arch / <=3 global pair caps across uncapped staples, tightens ABB/DUO typing boundaries, syncs canonical moveset/National Dex tables, and fixes offline open-league cold-boot resolution across TypeScript and Kotlin.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Unclamped S_final & Moveset Immutability (tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, teamAndMetaEngine.ts, TeamAndMetaEngine.kt): Promotes post-sim #1 Best Overall cleanly across #1-#4 without score clamping and preserves cur.trio.slots movesets end-to-end',
      'Stage 2 Alt Veto, Shortlist Dex/Pair Diversity & Strict ABB/DUO Boundaries (tempoSynthesisEngine.ts, TempoSynthesisEngine.kt, tempoTurnSimEngine.ts, TempoTurnSimEngine.kt): Requires +6.0 S_deep and >=simWinPct on alt sets, keys alt retention by exact form name, and enforces <=2 arch / <=3 global pair caps + hardCapSafe fallback',
      'Canonical Moveset/Dex Sync & Cold-Boot Open-League Fix (pokemonDb.ts, combatSimulator.ts, PokemonDatabase.kt, OverlayService.kt, TempoGoldenParityTest.kt): Syncs Blastoise/Cramorant/Ninetales/Mimikyu/Gyarados + National Dex maps and restricts isBattleFrontierLeagueStatic to battle_frontier entries (14/14 TS + 10/10 Kotlin tests passing)'
    ]
  },
  {
    version: 'v9.32',
    codename: 'Dynamic Legacy Registry, Built Roster Ladder, Strict 15/15 DUO Neutrality & ELO Opponent Sim',
    date: 'Nov 2026',
    summary: 'Eliminates league-ranking move overwrites via min-rank Gamemaster ingestion and dynamic eliteMoves/legacyMoves tracking, auto-integrates builtPokemonRoster ownership with a 3-tier legacy/spiceTech moveset ladder, enforces strict 15/15 unordered trio uniqueness + functional DUO safe-swap neutrality across ABC/ABB/DUO, and upgrades opponent rollout simulation with backline co-occurrence priors, ELO-modulated minimax rationality, and compact tactical playbook cues.',
    icon: '⚔️',
    accentColor: '#10B981',
    highlights: [
      'Dynamic Legacy Registry & Move Stats Parity (pokemonDb.ts, PokemonDatabase.kt, OverlayService.kt): Selects min-rank Gamemaster moves with parent CP-tier fallback, registers eliteMoves + legacyMoves dynamically, completes Fire Blast & ML signature fallback stats, and aligns TS/Kotlin self-debuff 1S/2S simulation penalties',
      'Built Roster Ownership, 3-Tier Moveset Ladder & Dynamic spiceTech (tempoSynthesisEngine.ts, TempoSynthesisEngine.kt, teamAndMetaEngine.ts, TeamAndMetaEngine.kt, App.tsx, MainActivity.kt): Auto-matches owned builds, protects legacy TMs, unlocks distinct 2-move non-legacy spiceTech pairs for #5 Spice Core-Breaker, fixes off-meta fallback weakness computation, and propagates builtPokemonId + altMovesetSlots',
      '15/15 Unordered Disjointness, Functional DUO Neutrality & Telemetry Opponent Sim (tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, run-tempo-parity-tests.mjs, TempoGoldenParityTest.kt): Enforces 0 duplicate trios and <=2 pair caps across ABC/ABB/DUO, 0-shared-weakness DUO neutrality, Coach backline priors, ELO-modulated 2-branch opponent rollouts, Winning-Lead STAY + Anti-Sacrifice PIVOT guards, and playbook tactical cues across 13 TS + JUnit Golden Parity vectors'
    ]
  },
  {
    version: 'v9.31',
    codename: 'Cross-Archetype Disjointness, 5th Spice Slot, Adversarial Level 2A/2B Sim & Calibrated EV Scoring',
    date: 'Nov 2026',
    summary: 'Enforces strict ABC/ABB/DUO backline structural disjointness and global unordered trio uniqueness across 3 Archetypes × 5 Curated Playstyle Slots (adding 🌶️ Spice Core-Breaker = 15 teams Pro/VIP), upgrades Stage 2 to telemetry-trained Level 2A/2B adversarial lookahead + 4-gate HIT_AND_RUN self-debuff rules, and calibrates headline S_final + 🎯 Sim Win % + read-only 🎯 Best Personal WR badges.',
    icon: '🌶️',
    accentColor: '#F59E0B',
    highlights: [
      'Cross-Archetype Trio Disjointness & Strict ABC/ABB/DUO Boundaries (tempoSynthesisEngine.ts, TempoSynthesisEngine.kt, tempoTurnSimEngine.ts, TempoTurnSimEngine.kt): Enforces zero shared backline SE weaknesses on ABC, covered shared backline weaknesses on ABB, >=60% reciprocal loss coverage on DUO, and global unordered trio/exposure caps across ABC -> ABB -> DUO',
      '3-Tier Species Taxonomy & 5th 🌶️ Spice Slot (teamAndMetaEngine.ts, TeamAndMetaEngine.kt, App.tsx, MainActivity.kt): Separates STAPLE / BREAKER / SPICE tiers, curates 5 Playstyle Slots / Arch (15 teams Pro/VIP) with offline 80-target seeding, and adds read-only 🎯 Best Personal WR badges',
      'Level 2A/2B Adversarial Turn Sim, 4-Gate HIT_AND_RUN & Golden Parity Vectors 8–11 (train-coach-engine.mjs, coachModelDefaults.ts, tempo_golden_vectors.json, TempoGoldenParityTest.kt): Fits empirical oppCatchAttemptRate (0.091) + oppOptimalTimingRate (0.92) across 218 battles, runs swap-catch stress tests, and verifies all 11 TS + 8 Kotlin Golden Parity tests'
    ]
  },
  {
    version: 'v9.30',
    codename: '2-Stage Tempo-Curated Anti-Meta Synthesis, Mega Move+ Engine & Free ML Best Buddy Analyzer',
    date: 'Nov 2026',
    summary: 'Introduces 3 Archetypes × 4 Curated Playstyle Slots (Best Overall + Beatdown + Pace + High-Bulk Anchor = 12 teams) backed by Stage 1 Empirical Joint Cores (N_eff/(N_eff+25)) & Core-Breaker S_CB pre-filtering plus Stage 2 Zero-GC 0.5s Turn Simulation, Blind-3 FoW Lead Playbooks, Dynamic GameMaster Mega Move+ scaling & Raid/Rank-1 Mega Cups, and a 100% Free 4-Pass Master League Best Buddy (Lv 51) Analyzer with Cross-Platform Golden Parity CI.',
    icon: '🧭',
    accentColor: '#A855F7',
    highlights: [
      'Stage 1 Empirical Core Synthesis & 4 Playstyle Slots (tempoSynthesisEngine.ts, TempoSynthesisEngine.kt, teamAndMetaEngine.ts, TeamAndMetaEngine.kt): Curates 4 playstyle slots across ABC, ABB & DUO (12 teams Pro/VIP, 2 Supporter, 1 Free/Comp) with Stage-1 allowAltMovesets gating, top-18% S_CB core breakers, and Winsorized [P05, P95] tempo scores',
      'Zero-GC 0.5s Turn Simulator & Blind-3 FoW Lead Playbook (tempoTurnSimEngine.ts, TempoTurnSimEngine.kt, App.tsx, MainActivity.kt): Models 480-turn timeout, 90-turn swap lock, 0.5/0.5 CMP ties, dynamic Slot 2 vs Slot 3 pivots, and pre-match/Film Room STAY/PIVOT/HIT_AND_RUN coaching while keeping Live HUD strictly in 4-Stage Training Wheels',
      'Mega Edition Move+ Scaling & 100% Free ML Best Buddy Analyzer (pokemonDb.ts, PokemonDatabase.kt, OverlayService.kt, MasterLeagueBestBuddyBar.tsx, worker.mjs): Dynamic _PLUS (1.0x–1.3x) scaling across synthesis, HUD & Replay What-If, half-level Raid/Rank-1 Mega cup scaling, and 4-pass Lv 51 Best Buddy check + live ML CP override & Golden Parity CI tests'
    ]
  },
  {
    version: 'v9.22',
    codename: 'Post-Cutscene Energy & Zoom HP Rule 5, Breaking Swipe Fix & 1-Tap Coach OTA Sync',
    date: 'Nov 2026',
    summary: 'Fixes post-cutscene user circle freeze and post-KO opponent energy double-counting, blocks opponent Breaking Swipe banners from triggering phantom user cutscenes, adds symmetric Rule 5 zoom HP protection and BANNER_OCR swap-rollback locking, updates nightly audit v9.20 fusion invariants, and adds 1-Tap AI Coach Model OTA Sync status controls across Android and Companion.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Post-Cutscene 300ms Circle Settle & Stale KO Sync Fix (OverlayService.kt): Decouples circle-scan sampling from the 1200ms cadence gate (-886) and clears awaitingPostUserChargeCircleSync on opp swaps/KOs or phase progression so phaseOppTurns is never wiped mid-fight',
      'Breaking Swipe Banner Guard, Zoom HP Rule 5 & Swap-Rollback Lock (OverlayService.kt, nightly-telemetry-audit.mjs): Excludes " used " move banners and bare "swipe" (-899), delays 0.760w opp-charge zoom + adds symmetric Rule 5 (-970/-899), locks BANNER_OCR opp moves in reconcilePostThrowSwapRollback (-579), and updates v9.20 4-tier audit invariants',
      '1-Tap AI Coach & What-If Model OTA Sync UI (MainActivity.kt, GitHubCloudSync.kt, TeamAndMetaEngine.kt, App.tsx, CompanionShell.tsx, coachModelDefaults.ts): Adds manual Sync Model Now triggers plus live OTA/Bundled model ID, training timestamp, battle count, and last sync status across Android & Web'
    ]
  },
  {
    version: 'v9.21',
    codename: 'Android & Web Charged/Fast Moveset Blending ELO-Proximity Parity',
    date: 'Nov 2026',
    summary: 'Reconciles Android and Web charged/fast moveset estimation 1:1 across PvPoke Dirichlet priors, personal battle logs spanning all ELO bands with recency and ELO-proximity Gaussian weighting, and SilphScope D1 Crowd speciesMoves priors while keeping GO Battle Log completely excluded from move inference.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Unified Moveset Blending Formula (TeamAndMetaEngine.kt, teamAndMetaEngine.ts, OverlayService.kt): Aligns Dirichlet priors (3.0/0.20 fast, 3.5/0.25 charged), adds ELO-proximity kernel max(0.25, exp(-((entryElo - targetElo) / 225)^2)) across all personal battle-log ELO bands, deduplicates per-battle charged moves, harmonizes Crowd D1 scaling (min(13.0, cTot * 0.55) * 0.5) + altShare cap (0.40), and updates live HUD moveset cache keys to 50-ELO resolution'
    ]
  },
  {
    version: 'v9.20',
    codename: 'GO Battle Log Authenticated ELO Meta Importer & 4-Tier Adaptive Meta Fusion',
    date: 'Nov 2026',
    summary: 'Delivers the 4-Tier Adaptive Meta Fusion engine (Personal Weibull S-Curve + freshness-decayed GO Battle Log ELO-band shares + SilphScope Crowd ELO + hard >=10% PvPoke Top-100 floor), authenticated domain-allowlisted GO Battle Log WebView sync with 12h/24h WorkManager background updates and 2-band Gaussian ELO blending, private D1 Vault external_meta_json sync isolated from public crowd telemetry, and full JSON/CSV import/export across Android and SilphScope Companion.',
    icon: '📊',
    accentColor: '#10B981',
    highlights: [
      '4-Tier Weibull Meta Fusion (TeamAndMetaEngine.kt, OverlayService.kt, teamAndMetaEngine.ts): Blends Personal Logs (50–75% slider, 58% default crossing >=50% at N=20), freshness-decayed GO Battle Log shares, SilphScope Crowd ELO, and a >=10% PvPoke floor across Coach, Common Leads, Meta Cores, Anti-Meta Builder & IV Lab',
      'Authenticated GO Battle Log Importer & WorkManager Sync (GoBattleLogImporter.kt, MainActivity.kt, activity_main.xml): Domain-allowlisted WebView sign-in, Unranked->Ranked 2-band 100-ELO scoping for open leagues + active pinned cups, 12h/24h GoBattleLogSyncWorker background refresh, post-set ELO-jump prompts, and SAF JSON/CSV export',
      'Private D1 Vault Sync & Companion Importer (schema.sql, worker.mjs, GitHubCloudSync.kt, d1VaultSync.ts, App.tsx, MetaTab.tsx, IvLabTab.tsx): Isolates imported snapshots in user_vault_state.external_meta_json (256 KB cap, never leaked to /v1/meta/crowd-elo), adds 4-tier breakdown pill & Web JSON/CSV import/export, and keeps clean 3-tier fallback for zero-account users'
    ]
  },
  {
    version: 'v9.11',
    codename: 'Style A+C Turning-Point Explanations, Zero-Lookahead Backline Priors & Depth-3 Post-Battle HUD',
    date: 'Nov 2026',
    summary: 'Delivers Style A+C plain-English Why sub-lines across both Turning Point columns in Android, Web, and /watch replays, enforces zero forward lookahead via chronological revealedOppCount tracking with symmetric unrevealed backline risk phrasing, fixes post-faint unlocked switch rollouts and CHARGED_THROW phantom tank branches, and upgrades the Post-Battle Overlay HUD to Depth-3 expectiminimax with an Active Spotlight Box, 3 compact selector rows, and 2 species/move takeaway bullets.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Style A+C Two-Column Turning-Point Explanations (battleQuality.ts, App.tsx, TeamAndMetaEngine.kt, MainActivity.kt, OverlayService.kt, worker.mjs): COACH_AUDIT_SCHEMA_VER = 8, concrete Pokémon + move/swap/send-in/shield/tank headlines, zero alternate pvSummary leaks under What Happened, and plain-English ↳ actualWhy / altWhy tactical sub-lines',
      'Chronological revealedOppCount & Symmetric Unrevealed Priors (battleQuality.ts, TeamAndMetaEngine.kt, worker.mjs): Tracks exact 1..3 revealed opponent species per timestamp, guards Opp stays threats with curBr <= 440, and frames unrevealed threats as Risks potential <Species> backline / Kept <Mon> safe vs potential <Species> backline',
      'Post-Faint Unlocked Send-In & CHARGED_THROW Incoming Fix (battleQuality.ts, TeamAndMetaEngine.kt, worker.mjs): Evaluates 2-alive post-faint send-ins without adding a 45s swap lock and restricts energy-inferred opponent moves to CUSTOM turns so CHARGED_THROW rows never invent Tank branches',
      'Depth-3 Hybrid Post-Battle Summary HUD (TeamAndMetaEngine.kt, overlay.html, public/overlay.html, overlay-asset.mjs): Runs full Depth-3 rollouts with per-inflection revOppAtInf and adds the 2-column Active Turning-Point Spotlight Box (HUD 2), 3 compact selector rows, and 2 species/move takeaway bullets (HUD 3)'
    ]
  },
  {
    version: 'v9.10',
    codename: 'Self-Learning Expectiminimax AI Coach, P15–P85 What-If Bands & Vision/Energy Accuracy',
    date: 'Nov 2026',
    summary: 'Introduces the data-trained Depth-2/3 Expectiminimax What-If engine with P15–P85 uncertainty bands and PV lines synced via /v1/coach/model/latest, suppresses won-game >=88% Catch recommendations and <5%-swing >=90% turning points, matches thrown Move-2 attacks accurately, preserves opponent sub-turn energy on player-faint rollbacks with EPT-scaled deficit filtering, closes post-cutscene purple VFX Shadow false flips, and extends unconfirmed Double Iron Bash opp zoom exclusion to 7200ms.',
    icon: '🧠',
    accentColor: '#A78BFA',
    highlights: [
      'Data-Trained Expectiminimax What-If & Self-Learning AI Coach (train-coach-engine.mjs, coachModelDefaults.ts, TeamAndMetaEngine.kt, battleQuality.ts, overlay.html, worker.mjs): Depth-2/3 rollouts with P15–P85 uncertainty bands, PV lines, empirical shield/bait/swap priors, and live /v1/coach/model/latest sync',
      'Coach Won-Game Catch Suppression, Move-2 Matching & Cloud Anchoring (OverlayService.kt, TeamAndMetaEngine.kt, MainActivity.kt, battleQuality.ts, App.tsx, worker.mjs): COACH_AUDIT_SCHEMA_VER = 7, suppresses >=88% / <+5% catches (-804), matches chosen Move-2 throws, prunes trivial >=90% rows, and anchors cloud deltas to actualBr.wFog',
      'Player-Faint Opp Sub-Turn Energy Preservation & EPT-Scaled Deficit Filter (OverlayService.kt, ingest-telemetry.mjs): Preserves opp sub-turn energy when player faints against surviving opponent (-144/-703) and scales 1-move boundary cutoff to fast-move EPT',
      'Post-Cutscene Hex Shadow Guard, 7200ms Opp Zoom Fallback & Nightly Audit Rules (PixelScannerEngine.kt, OverlayService.kt, nightly-telemetry-audit.mjs): Blocks purple VFX aura scans regardless of phasePlayerTurns (-349), extends unconfirmed opp zoom fallback to 7200ms (-673), and tracks v8.41/v9.10 audit resolutions'
    ]
  },
  {
    version: 'v9.00',
    codename: 'Retroactive Coaching, Opt-In Gradual Training Wheels & SilphScope Companion Homepage',
    date: 'Nov 2026',
    summary: 'Shifts SilphScope PvP to Retroactive Coaching & gradual skill progression with the Marketing & Coaching homepage live as the default `/` route, makes Free Tier 1 Full % opt-in up to 1 set/day (turning off back to Colored Dots until re-enabled tomorrow), adds top-anchored 50% translucent showcase media and Stage 3 Opponent-Only Compact HUD, defaults replay share links to lg=between_lead, eliminates background watermark image bleed-through, and fixes desktop Team Editor scrolling plus bare-v update alerts.',
    icon: '🎓',
    accentColor: '#2DD4BF',
    highlights: [
      'Marketing Homepage Default (/) & SilphScope Companion Rebrand (App.tsx, MarketingWebsite.tsx, worker.mjs, index.html): Launches the Retroactive Coaching landing page at root / alongside all-time recency-weighted meta wording and removes legacy Web Simulator & Live View placeholders',
      'Free Opt-In Tier 1 Full % & Entitlement Alignment (OverlayService.kt, MainActivity.kt, battleQuality.ts, worker.mjs): Caps Free Tier 1 Full % at 1 opt-in set/day before turning back off to ● Colored Dots until re-enabled the next day, and synchronizes Daily Deep Dive, Common Leads, Playbook, and Alumni rules',
      'Top-Anchored 50% Translucent Media, Zero Watermark Bleed & lg=between_lead Defaults (MarketingWebsite.tsx, worker.mjs, GitHubCloudSync.kt): Fixes z-index image isolation, Stage 3 Opp-Only Compact HUD progression media, top-overlay DVR trailers, and default ?lg=between_lead share parameters',
      'Desktop Team Editor Scroll & Update-Check Version Fixes (App.tsx, MainActivity.kt, worker.mjs): Sticky header/footer modal scrolling on desktop viewports and full tagName/versionName resolution for update prompts'
    ]
  },
  {
    version: 'v8.41',
    codename: 'Live Opponent & Player Energy Accuracy, AFK/100E Overfarm Guard, Coach Swap-Lock Fixes & Vision Polish',
    date: 'Nov 2026',
    summary: 'Restricts the no-click AFK pause filter to slower heavy fast moves with deferred energy restore and 1t/2t active-combat fallback, fixes pre-throw circle-drain energy drops and Tier S/A secondary circle stepping (Keldeo), adds AFK carry-over and 100E overfarm guards, fixes Coach switch-lock/self-swap/fainted-bench counterfactuals, and ships Shadow VFX cooldown, 1v1 KO bench strip, and zoom Rule 4 fixes.',
    icon: '🔋',
    accentColor: '#34D399',
    highlights: [
      'Opponent Live Energy Accuracy & 1t/2t Active-Combat Fallback (OverlayService.kt): Restricts oppIdlePaused to >=2t & >=2.5% dmg fast moves (>=3 moves, >=2.6s, zero pending HP drop), restores deferred energy if HP confirms within 3.5s, and extends post-cutscene/swap 1t/2t fallback',
      'Player Pre-Throw Drain Hold & Secondary Circle Fallback (OverlayService.kt, PixelScannerEngine.kt): Snapshots pre-update circle fills with corrected L/R mapping + 2400ms pre-throw drain hold, and allows clean Tier S/A (<=10) secondary circles (e.g. Secret Sword) to step energy when primary is un-debounced',
      'AFK Carry-Over, 100E Overfarm Guard & Coach Counterfactuals (TeamAndMetaEngine.kt, battleQuality.ts, worker.mjs, OverlayService.kt): Carries tentative AFK pause across faint replacements, blocks missed-overfarm blunders near 100E (>=85E) & during AFK phases, preserves 45s uSwSec on opponent swaps, labels lead swaps with self-swap exclusion, and latches fainted slots at 0% HP',
      'Shadow Aura VFX Cooldown, 1v1 Bench KO Strip & Zoom Rule 4 (PixelScannerEngine.kt, OverlayService.kt, nightly-telemetry-audit.mjs): Adds 2200ms purple charged VFX cooldown + AURA_CLEAR lock + post-switch sync guard, preserves 1v1 Opp Bench KO·KO strip, adds attacker-bar zoom Rule 4, and updates v8.08/v8.22 nightly audit rules'
    ]
  },
  {
    version: 'v8.40',
    codename: 'Cloud DVR Session Sync, Deep-Trace Phase Telemetry & Multi-Cycle Ready-Turn Polish',
    date: 'Nov 2026',
    summary: 'Hardens cross-subdomain Cloud DVR Vault & /watch session cookie verification and GitHub-linked license lookups, records per-phase turn counters and explicit fast-move energy integers across Live HUD and DVR deep traces, refines multi-cycle banked ready-turn projection, and syncs expanded preferences via Cloudflare D1.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Cloud DVR Vault & /watch Session Reliability (worker.mjs): Multi-cookie session verification, .silphscopepvp.com Set-Cookie refresh on Vault loads, GitHub-linked license fallbacks, /v1/auth/session-check, and mobile control-row wrapping',
      'DVR Deep-Trace Phase Telemetry & Playback Sync (BattleDvrEngine.kt, OverlayService.kt, MainActivity.kt): Captures phasePlayerTurns/phaseOppTurns in deep traces, adds explicit integer fast-move energy fields, and synchronizes replay playback/seek state',
      'Multi-Cycle Banked Projection & D1 Sync Polish (overlay.html, public/overlay.html, overlay-asset.mjs, public/sw.js, GitHubCloudSync.kt, d1VaultSync.ts, App.tsx): Multi-cycle banked ready-turn accuracy, D1 preference preservation, and v835 PWA cache refresh'
    ]
  },
  {
    version: 'v8.32',
    codename: 'Full-Width Leak-Turn & CMP Rail, Flat Mirror/1t Lead Rails, In-App DVR Leak Switcher & Marketing URL Params',
    date: 'Nov 2026',
    summary: 'Extends the 1:1 Leak-Turn & CMP Lock Mini-Wave Rail full-width with Cycle 2+ extrapolation, matches HUD row transparency, adds Smart Turn 0, renders flat neutral CMP & Move-Race rails on mirror and 1t leads, brings 4-way Leak Graph controls into Android In-App Battle DVR & D1 settings sync, and exposes full Marketing & Replay Theater URL parameters.',
    icon: '📊',
    accentColor: '#38BDF8',
    highlights: [
      'Full-Width Transparent Leak-Turn Rail, Cycle 2+ Extrapolation & Smart Turn 0 (overlay.html, public/overlay.html, overlay-asset.mjs): Removes right-edge text so Cycle 2+ ▼Opp/▲My markers plot across the full horizon, matches move-row transparency, and adds banked-ready Smart Turn 0',
      'Flat Neutral CMP & Move-Race Rails on All Leads (overlay.html, OverlayService.kt, MainActivity.kt): Renders flat mirror (uT=oT) and emerald 1t rails on all leads plus isLeadMatchup bench/replay fixes and Compact replay visibility',
      'In-App Local Battle DVR Leak Switcher & D1 Settings Sync (MainActivity.kt, App.tsx): Adds 4-way 📈 Leak: Lead|All|Below|OFF toggle in the Android Replay Dialog and persists pulled placement/lead-only preferences in D1 sync',
      'Marketing & Replay Theater URL Parameters (worker.mjs, MarketingWebsite.tsx): Adds ?dmg, ?sdmg, ?dko/?dynko, ?sh, ?lg (incl. below_lead), ?tp, and ?spark controls plus Marketing modal query forwarding'
    ]
  },
  {
    version: 'v8.31',
    codename: '1:1 Aligned Leak-Turn & CMP Lock Mini-Wave Rail & Mobile Web DVR Scroll Layout',
    date: 'Nov 2026',
    summary: 'Replaces the numbered TIMING strip with a compact 32px Concept C Leak-Turn & CMP Lock Mini-Wave Rail vertically aligned 1:1 with proportional move bars, adds 3-way Placement & Lead-Only Settings with Cloudflare D1 sync and /watch/:shareId toolbar toggles, and enables mobile vertical scrolling with collapsible Turning Points and compact FoW sparkline controls.',
    icon: '📈',
    accentColor: '#34D399',
    highlights: [
      '1:1 Aligned Leak-Turn & CMP Lock Mini-Wave Rail (overlay.html, public/overlay.html, overlay-asset.mjs): Compact 32px color-graded wave sharing the move-bar horizontal grid with numbered tap dots, ▼Opp/▲My markers, and explicit CMP Win/Loss lock rings; auto-hides on mirror or 1t opponents',
      'Placement, Lead-Only Scope & D1 Sync (OverlayService.kt, MainActivity.kt, activity_main.xml, GitHubCloudSync.kt, d1VaultSync.ts, worker.mjs): Settings + D1 sync for Between Opp & My / Below My Attacks / Off placement and Lead Matchup Only scope, plus /watch/:shareId ?lg= controls',
      'Mobile Web DVR Scroll & Collapsible Coaching Panels (worker.mjs): Enables vertical scrolling on portrait/mobile viewports with ~74dvh stage above the fold, collapsible Key Turning Points & What-If, 38px compact FoW sparkline with Hide/Show toggle, and smooth scroll-to-top on chip jump'
    ]
  },
  {
    version: 'v8.30',
    codename: '3-Tier HUD Damage Coaching Progression, Unified Shape Grammar & Leak-Free Optimal Throw Row',
    date: 'Nov 2026',
    summary: 'Introduces the 3-Tier HUD Damage Coaching Progression (Tier 1 Full %, Tier 2 ● Colored Dots coaching default, Tier 3 Counts Only) backed by a unified 6-band shape+color system, Hybrid fast-move drain+chunk dots, High-Confidence Dynamic KO halos, a compact TIMING leak-free optimal throw strip above My Attacks, independent Shield Card overrides, D1 settings sync, and 3-way replay switchers.',
    icon: '🎨',
    accentColor: '#38BDF8',
    highlights: [
      '3-Tier HUD Coaching Progression (overlay.html, OverlayService.kt, MainActivity.kt, activity_main.xml): Full % (clean digits inside shapes + BP/BLK), ● Colored Dots (new coaching default; existing installs grandfathered), and Counts Only, plus Playstyle Presets & ? Legend dialog',
      'Unified 6-Band Shape+Color System & Dynamic KO Halo (overlay.html, OverlayService.kt): Circles (<50%), Wide Diamonds (50–99%), Bullseye (100%+), ~58% inactive column dimming, and pulsing gold-white Dynamic KO rings (dmg >= live HP + 5%)',
      'Hybrid Fast-Move Scale & Shield Card Override (overlay.html, OverlayService.kt, MainActivity.kt): Turn-normalized drain rate color + gold >=10% chunk ring, plus adaptive Shield Card with Match HUD / Full % / ● Dots / Counts Only override',
      'Leak-Free Optimal Throw Timing Row (overlay.html): Compact green/amber/red numbered TIMING strip above My Attacks across live HUD, In-App Replay & Cloud DVR',
      'Cloudflare D1 Sync & 3-Way Replay Switchers (GitHubCloudSync.kt, d1VaultSync.ts, App.tsx, worker.mjs): Syncs damage preferences & adds 3-way ?dmg=full|dots|off controls in In-App Replay and /watch/:shareId'
    ]
  },
  {
    version: 'v8.23',
    codename: 'Non-Prescriptive Turn-Window Pacing, 1x/2x/3x/Long Haptics, @191s Audit Fixes & 2-Line Debrief',
    date: 'Nov 2026',
    summary: 'Converts live Line-1 pacing & Cloud DVR replays to pure non-prescriptive turn windows (0F/1F/2F/Safe Farm + Opp Move Ready), re-gears haptics into a 4-step Long / 1x / 2x / 3x escalation ladder, fixes Disguise HP zeroing, loaded-opponent Clutch CMP KOs, and synthetic end-KO audit artifacts (schemaVer = 5), and upgrades the post-battle HUD card with Top-3 Win+Improvement reservation and a color-coded 2-line adaptive debrief.',
    icon: '⏱️',
    accentColor: '#F59E0B',
    highlights: [
      'Pure Turn-Window Live Pacing (OverlayService.kt, worker.mjs): Replaces CATCH / THROW NOW / FARM DOWN directives with Safe farm / ⚠️ 2F / 🚨 1F / 🛑 0F: Opp <Move> RDY / ⚡ Fast KO and ⏱️ Opt tap #... cues while preserving the 3-column bench damage grid',
      '4-Step Escalating Haptic Ladder (OverlayService.kt, MainActivity.kt, activity_main.xml): Swap Unlock (320ms Long Pulse), 2F Away (1x Single), 1F Away (2x Double), and 0F Opp Charge Move Ready (3x Triple)',
      'Coach Audit v5 Fixes (TeamAndMetaEngine.kt, battleQuality.ts, worker.mjs, App.tsx): Future-Liveness HP guard (fixes Disguise/bench false 0%), loaded-opp preState.oE Clutch CMP KO detection, synthetic end-KO suppression, Held Switch labels, and leak-gated Optimal Tap What-Ifs',
      'Top-3 Turning Point Allocation & 2-Line Debrief (TeamAndMetaEngine.kt, overlay.html): Reserves 1 Key Win + 2 Improvements with contrasting What-If curves and adds an adaptive color-coded 2-line post-battle coaching summary'
    ]
  },
  {
    version: 'v8.22',
    codename: 'Neutral Live Pacing & Backline Strip, Independent Compact Line Toggles & Legacy Replay Toggle',
    date: 'Nov 2026',
    summary: 'Shifts live gameplay from real-time macro strategy calls to a clean, persistent neutral Pacing & Backline Strip (Safe Farm countdowns, Farm-Down alerts, 2F/1F/0F Throw & Catch timing, inline optimal-tap cues, and matchup-scoped leak Toasts), adds independent Compact Line 1 / Line 2 toggles, and renders legacy DVR replays in the new format by default with an optional Legacy AI toggle.',
    icon: '🎯',
    accentColor: '#34D399',
    highlights: [
      'Persistent Neutral Line 1 Pacing Strip (OverlayService.kt, overlay.html): Always shows Safe farm: XF pre-<OppMove>, Farm-Down countdowns, 2F/1F/0F Throw & Catch alerts, and inline ⏱️ THROW ON #... cues while #sky-shield-decision-card owns incoming shield calls',
      'Matchup-Scoped Leak Toast (OverlayService.kt): Fires the 1x mid-battle timing Toast only on specific species matchups with recent severe energy leaks (>=2T single or >=3T cumulative)',
      'Independent Compact Line 1 / Line 2 Toggles (MainActivity.kt, activity_main.xml, GitHubCloudSync.kt, overlay.html, worker.mjs): Renamed to Pacing & Backline Strip (Strip On/Off) with separate 🎯 Pace Line and 🔮 Backline Compact chips synced via D1 & ?cmp=lp,bl',
      'Non-Destructive Legacy Replay Toggle (BattleDvrEngine.kt, MainActivity.kt, worker.mjs): Leaves legacy DVR traces untouched, defaults /watch/:shareId & In-App Replay to neutral pacing, and shows a 🕰️ Legacy AI toggle only on older videos'
    ]
  },
  {
    version: 'v8.21',
    codename: 'Universal S_ Shadow Notation, Full-Move Common Leads, All-Time Lead Stats & Companion Cleanup',
    date: 'Nov 2026',
    summary: 'Standardizes Shadow Pokémon display prefixes to move-safe S_ notation (preserving Shadow Sneak/Ball/Claw etc.), places all-time % + last-5-sets W-L lead records on Line 1 and expands Line 2 to full fast & charged move names unless >58 chars on Pre-Battle Common Leads, and polishes PC & Web Companion landing links and TypeScript strict cleanup.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Universal Move-Safe S_ Shadow Notation (TeamAndMetaEngine.kt, battleQuality.ts, overlay.html, App.tsx, worker.mjs): Converts Sh./(Sh)/S-/SHADOW Pokemon prefixes to S_ across Android Playbooks, Overlay Cards, Live Opp Banners, Web Replay & DVR Watch without modifying Shadow moves',
      'Line 1 All-Time % + 5-Set W-L & Line 2 Adaptive Full Move Names (OverlayService.kt, TeamAndMetaEngine.kt, teamAndMetaEngine.ts, overlay.html): Shows full-history win % + last-25G W-L beside the lead name on Line 1 and gives Line 2 full width for un-abbreviated move names (abbreviating only >58 chars)',
      'PC & Web Companion Copy & Strict TypeScript Cleanup (MarketingWebsite.tsx, worker.mjs, App.tsx, IvLabTab.tsx, MathValidatorTab.tsx, MetaTab.tsx)'
    ]
  },
  {
    version: 'v8.20',
    codename: 'Web PC & Mobile Companion Overhaul, Unified D1 Sync, Built Roster Integration & Custom Coaching Advice',
    date: 'Nov 2026',
    summary: 'Transforms the web simulator into a DVR-styled PC & Mobile Companion to the Android overlay: removes redundant Overlay Simulator and Settings tabs, embeds clickable GBL <-> Show 6 toggles in page headers, fixes Cloudflare D1 Battle Log & Built Pokémon sync, adds 5-zone Team Cards with bidirectionally synced Custom Coaching Advice (Web + D1 + Android HUD), and surfaces Built Pokémon badges and filters directly inside the Meta Tab.',
    icon: '⚔️',
    accentColor: '#F59E0B',
    highlights: [
      'DVR-Template Companion Shell & Navigation (CompanionShell.tsx, MarketingWebsite.tsx, worker.mjs): Sticky glass header, collapsible Account/Sync/Theme/ELO drawer, 5 primary tabs (Teams default, Battle Log, Meta, IV Lab, Math Validator), clickable GBL <-> Show 6 pills across headers, and a DVR Vault Companion link',
      'Fixed Unified Cloudflare D1 Vault Sync (d1VaultSync.ts, App.tsx): Eliminates startup/login cursor poisoning with atomic 4-domain sync, self-healing full-pull recovery, mode-partitioned GBL & Show 6 battle logs, and debounced mutation auto-sync',
      '5-Zone Team Cards & Synced Custom Coaching Advice (App.tsx, teamSyncReconciler.ts, worker.mjs, MainActivity.kt, OverlayService.kt, TeamSyncReconciler.kt, overlay.html): Inline & modal custom coaching notes (500 chars) synced bidirectionally to Android Team Cards and Pre-Battle Common Leads HUD',
      'Meta Tab Built Pokémon Badges & Rehomed Tools (MetaTab.tsx, IvLabTab.tsx): Clickable 📦 Built badges and 📦 Built Only filter linking straight to IV Lab, plus Limited Metas, BF Google Sheets Importer, and PvPoke Live DB Status inside the Meta drawer'
    ]
  },
  {
    version: 'v8.12',
    codename: 'Pre-Battle Common Leads Two-Line Card, Fast-Move Turn Cadence & 3-Line Strategy Reminders',
    date: 'Nov 2026',
    summary: 'Redesigns Pre-Battle Common Leads into a clean two-line layout prioritizing readable Pokémon names on Line 1 and fast-move turn cadence + alignment mismatch + initialed charged-move counts with personal W-L record on Line 2 (dropping redundant meta %), while tightening Strategy Reminders and expanding them to 3 lines.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Two-Line Pre-Battle Common Leads Row: Line 1 shows verdict badge, full non-wrapping Pokémon name, and plan/shield pill; Line 2 displays fast-move cadence & turn mismatch (e.g., 3t DraTai (2v3t) · 4f UH / 4f CS) plus personal W-L record only',
      'Compact Charged-Move Initials & Card Header Cadence: Added abbrMoveInitialsStatic / abbrMoveInitialsWeb (EQ, SP, UH, CS, HC, DIB, etc.) and activeLeadFastTurns header turn tag',
      'Condensed 3-Line Team Strategy Reminders: Expanded 🛡️ Shield / 🧭 Plan / ⏱️ Watch line budget to 3 lines with tighter phrasing so trailing tactical cues never clip'
    ]
  },
  {
    version: 'v8.11',
    codename: 'Two-Column Replay What-If View, Wrapped FoW Overlay Polish, Compact Battle Log Select & Counterfactual Accuracy',
    date: 'Nov 2026',
    summary: 'Converts Key Turning Points across Android, Web, and Cloud DVR Watch into a wrapped two-column What Happened vs Alternate Option(s) view with +More expansion, fixes shield/swap/overfarm counterfactual matching & zero-agency faint inflections under schemaVer=4, wraps Pre-Battle reminders & Common Leads while streamlining the live Post-Battle Overlay to FoW + Gold What-If only, and compacts Battle Log Multi-Select into the top action row.',
    icon: '🔀',
    accentColor: '#38BDF8',
    highlights: [
      'Two-Column Key Turning Points Across All 3 Viewers: Left = What Happened (Tap to Seek) | Right = Top 🔀 Alt + expandable +More (N) ▾ options across Android Replay, Web Replay Modal, and Cloud DVR /watch/:shareId',
      'Counterfactual Branch Accuracy & Schema v4 Reparse: Proper incoming-move shield/tank locking, Stay-In vs Chosen-Swap matching, actualWAfterFog baselines, FARM_2_FAST restricted to user charged throws, and zero-agency FAINT/swing suppression',
      'Wrapped Overlay Polish & FoW-Only Post-Battle Card: 2-line wrapped Team Strategy reminders, condensed Shadow/Regional names, wrapped Common Leads, top-3 high-impact post-battle rows, and clean FoW + Gold What-If sparkline',
      'Compact Inline Battle Log Multi-Select: Moves ☑️ Select inline alongside + Log, Sync, Trash & Clear in Android and shortens Web toggle to ☑️ Select / ☑️ Done'
    ]
  },
  {
    version: 'v8.10',
    codename: 'Key Turning Point What-If Curves, Post-Battle HUD Coach & Cross-Midnight Set Audits',
    date: 'Nov 2026',
    summary: 'Moves interactive What-If curve branching directly into Key Turning Points across Android, Web, and Cloud DVR Watch, adds a transparent Post-Battle Summary HUD card with inline Gold What-If trajectories and teachable insights (auto-hiding on party scan), captures Overfarm/Optimal-Timing/Sharp-Inflection moments in a one-time schemaVer=3 reparse, adds live leaked-combo timing coaching and Pre-Battle Team Strategy reminders, and defaults Daily Set cards collapsed with cross-midnight spanning and cushioned Set Grades.',
    icon: '🔀',
    accentColor: '#FBBF24',
    highlights: [
      'Key Turning Points Interactive What-If + 1-Tap Alt Curves: Embedded 1-tap 🔀 Alt (±Δ% odds) buttons directly inside 🎯 Key Turning Points across Android Replay, Web Modal, and Cloud Watch Theater, adding Overfarm / Farm-Down, Optimal Fast-Move Tap, and Unused-Shield Spot counterfactuals',
      'Transparent Post-Battle HUD Summary Card: Glassmorphic post-battle card on Android overlay featuring Grade/Timing header, 52px 3-line + Gold What-If SVG sparkline, 0ms turning-point toggles, and teachable flips/shield/tap insights until CHOOSE YOUR PARTY scan',
      'One-Time Schema v3 Reparse & Sharp-Inflection Guarantee: Retroactively upgrades timeline-backed battles (preserving manual notes) and promotes every >=10% Win-Prob jump with >=6% legal alternate swing into a Key Turning Point',
      'Live Leaked-Combo Timing Coach & Pre-Battle Team Reminders: Live #sky-tactical-rec-row cycle throw hints + 1x matchup Toast alerts for recently leaked fast-move combinations, plus Shield/Plan/Watch playbook reminders on Pre-Battle Lead cards',
      'Collapsed Daily Set Cards & Cross-Midnight Spanning: Defaults Set Audit cards collapsed (Show ▾ / Hide ▴), displays sets spanning midnight across every participating day (🌙 Spans), and adds a 0.5x cushioned grade curve on dominant wins'
    ]
  },
  {
    version: 'v8.08',
    codename: 'Post-Cutscene Zoom HP Corridors, Type-Effectiveness Fast-Move Lock & OCR Hardening',
    date: 'Nov 2026',
    summary: 'Overhauls post-cutscene camera-zoom floating HP scanning with cross-side ownership arbitration and 1-sample expected-damage drain commits, ships sub-2.5s left-ROI type-effectiveness fast-move filtering, hardens opponent nameplate matching against clipped fuzzy hallucinations and false stat-callout mirroring, and adds conservative opponent AFK energy pausing.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Post-Cutscene Zoom HP Corridors & Ownership Arbitrator (PixelScannerEngine.kt, OverlayService.kt, GitHubCloudSync.kt): Prevents zoomed defender HP bars from healing the attacker, catches transient 1-frame unshielded charged-move drains, and separates 0-shield scan misses from SHIELD_DESYNC',
      'Type-Effectiveness Fast-Move Filter & Fast-Lock: Reads left-half Super Effective / Not Very Effective banners in fast combat to prune legal fast moves immediately across swaps',
      'Nameplate Hardening & Slot-3 Rollback: Exact-over-fuzzy species priority, 1-edit active suffix matching, Lv51 Max CP feasibility gating, and complete provisional rollback restoration',
      'Horizontal-First Stat-Stage Attribution, Single-Target Mirror Suppression & Shadow Alolan Muk Fast-Confirm',
      'Conservative Opponent AFK Fast-Energy Pause (zero rollback) & Nightly Semver v8+ Tag Discovery Fix'
    ]
  },
  {
    version: 'v8.07',
    codename: '25-Battle Exponential-Weighted Strategy Playbook, Habit Trajectory Coaching & 2-Set Trend Baseline',
    date: 'Nov 2026',
    summary: 'Focuses Team Strategy Playbooks and Pre-Battle Lead scouting strictly on the newest 25 battles weighted via smooth 0.88^i exponential decay (~75% weight on the 2 most recent sets), introduces Habit Trajectory Awareness that celebrates resolved leaks instead of repeating stale advice, and upgrades Set Trends to Last 2 Sets vs. Prior 3 Sets per-set baselines.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      '25-Battle Strategy Playbook Window & Smooth 0.88^i Exponential Decay (battleQuality.ts, TeamAndMetaEngine.kt): Purges stale lifetime counts and allocates ~75.2% of signal to your Last 2 Sets (10G) with clean Last-25 / Last-2-Sets headers',
      'Habit Trajectory Awareness: Suppresses resolved Sets 3–5 habits (✅ Cleaned Up) from active shield & timing prompts and highlights persistent 🔥 recent leaks across 🎯 Next-Set Cue, 🛡️ Shield Rule, and ⏱️ Timing & Threats',
      '2-Set vs. Prior-3-Set Coach Trend: Replaces noisy single-set swings with per-5-battle normalized Grade, Timing %, leaked turns/set, Over-Shields/set, and Missed/set comparisons',
      'Synced 25-Battle Pre-Battle Common Lead HUD Card & Coach Audit Hydration (teamAndMetaEngine.ts, TeamAndMetaEngine.kt, OverlayService.kt, MainActivity.kt, App.tsx)'
    ]
  },
  {
    version: 'v8.06',
    codename: 'Party-Scanned Lead Gate, In-Graph What-If Projection, 3-Line Blind/FoW/Hindsight Curve & DVR Clear HUD',
    date: 'Nov 2026',
    summary: 'Gates the Pre-Battle Common Lead Advice HUD card on scanning the "CHOOSE YOUR PARTY" screen, adds deterministic in-app Gold What-If trajectory curves directly onto Replay Win-Prob graphs, introduces a 3-line Pure Blind vs. Meta-Predicted FoW vs. Full Hindsight graph calibration, and defaults Universal Overlay Transparency ON across Android and Web DVR.',
    icon: '📈',
    accentColor: '#FBBF24',
    highlights: [
      'Party-Scanned Pre-Battle Lead Card Latch (OverlayService.kt, overlay.html): Shows Top-5 Blended Meta Leads + #1 Trouble Lead strictly after scanning CHOOSE YOUR PARTY and resets cleanly across countdown, lobby back-out, and battle end',
      'In-App Forward What-If Trajectory Simulation (battleQuality.ts, TeamAndMetaEngine.kt, MainActivity.kt, App.tsx, worker.mjs): Inline branch chips simulate remaining HP/shields/energy forward and plot a Gold dashed counterfactual curve + delta band directly on Replay Win-Prob graphs without launching external Simulator tabs',
      '3-Line Blind / Meta-Predicted FoW / Full Hindsight Curves (schemaVer = 2): Fixes t=0s FoW initialization, upgrades lead-correlated meta priors & minimax bench weighting, and adds a Gray dotted Pure Blind baseline',
      'Universal Overlay Transparency Default ON across Android APK DVR, Cloud DVR Theater (?ut=), and Web Replay Modal with 🪟 Clear: ON/OFF toggle'
    ]
  },
  {
    version: 'v8.05',
    codename: 'Pre-Battle Common Lead Advice HUD Card & Strategy Playbook Precision Fixes',
    date: 'Nov 2026',
    summary: 'Replaces empty pre-battle HUD attack boxes with a collapsible Top-5 Blended Meta Leads + #1 Trouble Lead scouting card that vanishes automatically on the 3-2-1 countdown, and eliminates contradictory same-Pokémon shield advice and winning-record "Toughest Opponent" labels in Team Strategy Playbooks.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Pre-Battle Common Lead Advice HUD Card across Android Floating HUD and Web Simulator (Top 5 Blended Meta Leads + #1 Personal Trouble Lead, move counts, STAY/CHIP/CATCH/SWAP + 0S/1S calls, and 🎯 Next-Set Cue)',
      'Instant auto-dismissal on multi-modal "3... 2... 1... BATTLE!" countdown detection with zero UI-thread blocking (Dispatchers.Default cache) across all 5 battles in a set',
      'Unified same-Pokémon shield-timing flip rules & role-aware 🎯 Next-Set Cues in Strategy Playbook and 5-Battle Set reports (no longer says to both cap and prioritize shields on the same Pokémon)',
      'Net-loss Toughest Opponents filter (lossW - winW * 0.85), data-driven Fav/Neu/Bad Lead Plan attribution, "so far" partial-set labels, and clearer throw-timing leak text'
    ]
  },
  {
    version: 'v8.04',
    codename: 'Directional Set Coach Breakdowns, Teams-Tab Strategy Playbooks & Web DVR Hindsight Fixes',
    date: 'Nov 2026',
    summary: 'Splits 5-Battle Set cards into actionable Over-Shield vs. Missed-Shield breakdowns with Set-Over-Set deltas and leak-first timestamp jumps, adds a recency-weighted Strategy Playbook to Teams Tab cards, and fixes Web DVR graph rendering & Purple Hindsight curve layering across all platforms.',
    icon: '🧭',
    accentColor: '#34D399',
    highlights: [
      'Directional 5-Battle Set cards ("Used Shield & Shouldn\'t" vs. "Held Shield & Needed It" with Pokémon, move, HP%/shields, battle #), 📈 vs Prior Set delta, 🎯 Next-Set Cue, and wrapping leak-first chips that jump directly to the mistake timestamp',
      'Collapsible 📋 Strategy Playbook on every Team Preset card (heavy recency weighting: Shield Allocation Rule, Lead-Alignment Gameplan, Set-Over-Set Trend, and Timing & Toughest Opponents)',
      'Synced purple dashed Hindsight (Full Team) z-order + violet FoW↔Hindsight divergence shading across Web DVR Theater, Web Simulator Replay Modal, and Android WinProbSparklineView',
      'Fixed live Web DVR script execution (__name bundle leak removal), surfaced 🎯 Key Turning Points above mobile tools drawer, and added league-accurate meta priors'
    ]
  },
  {
    version: 'v8.03',
    codename: 'Color-Coded Win-Probability Curves, Split Multi-Row Replay Timelines & Plain-English Event Naming',
    date: 'Nov 2026',
    summary: 'Upgrades Win-Probability graphs with threshold-gradient color zones (Ahead/Even/Behind + purple dashed Hindsight), splits Key Turning Points from a wrapping chronological Battle Timeline across APK, Web & DVR Theater with legacy Cloud DVR auto-sync, and replaces cryptic chess/actor notation with plain-English labels.',
    icon: '📈',
    accentColor: '#38BDF8',
    highlights: [
      'Threshold-gradient Win-Probability curve (>55% Green, 45–55% Cyan, <45% Red, purple dashed Hindsight, live playhead, and inline legend) across dvr.silphscopepvp.com, silphscopepvp.com, and Android APK Replay Dialog',
      'Split 🎯 Key Turning Points and multi-row chronological ⏭ Battle Timeline (0s -> End) visible in both Video and Matrix views, with <2.5s lead-OCR swap filtering and auto-sync for legacy Cloud DVRs',
      'Legacy _deep_trace.jsonl frame field fallbacks (relTimeMs, userActiveSpecies, oppActiveSpecies, moveBannerText, postCutsceneHpAudits) inside Android Replay trace parser',
      'Plain-English turning-point, move-timing leak, and event labels across Battle Cards, 5-Battle Set Reels, and Replay timelines'
    ]
  },
  {
    version: 'v8.02',
    codename: 'Zero-Blocking Dispatchers.IO Replay Trace & Battle Log Coach Backfill (ANR Fix)',
    date: 'Nov 2026',
    summary: 'Eliminates Android 17 cold-launch and Battles-tab ANR hangs by moving all DVR trace parsing, Coach Audit backfills, and Replay Dialog disk/network loading off the main thread onto Dispatchers.IO.',
    icon: '⚡',
    accentColor: '#34D399',
    highlights: [
      'Short-circuits renderBattleLogPage() when the Battles tab is not active and removes synchronous disk scans, per-card JSON parses, and uncached Coach simulations from the UI thread',
      'Streams BATTLE_DVR_SUMMARY_HEADER timeline events via JsonReader in a single-pass Dispatchers.IO backfill worker (up to 25 un-audited battles per pass)',
      'Opens the In-App Replay Dialog immediately from RAM metadata while resolving local/R2 DVR traces, timeline events, and Coach Audits in a cancellable replayAsyncLoadJob'
    ]
  },
  {
    version: 'v8.01',
    codename: 'In-App DVR Key Events Timeline + Coach Backfill & Headless Replay Toast Crash Fix',
    date: 'Nov 2026',
    summary: 'Restores interactive Key Events Timeline chips and Coach Audit backfill for post-upload local and Cloud R2 DVR replays inside the Android APK, and fixes an Android 17 NullPointerException when tapping Pokémon or opponent rows inside the headless In-App Replay HUD.',
    icon: '🎬',
    accentColor: '#38BDF8',
    highlights: [
      'Reads battleSummary.timelineEvents + anomalies from _deep_trace.jsonl headers plus traceFrames fallback transitions (used moves, swaps, shield drops) to rebuild timeline jump chips and Coach Audit cards inside the APK replay dialog',
      'Backfills Coach Audit pills onto pre-v8.00 local DVR Battle Log cards via fast line-0 trace header inspection with in-memory caching',
      'Fixed Android 17 UncaughtException NPE in OverlayService.showStatusBarToast when tapping Pokémon chips inside headless Replay HUD instances (isHeadlessReplayInstance + baseContext null guards)'
    ]
  },
  {
    version: 'v8.00',
    codename: 'Deterministic Replay Coach, Fast-Move Timing Grades, Interactive What-If Sandbox & 5-Battle Set Highlight Reels',
    date: 'Nov 2026',
    summary: 'Ships an offline 0-token deterministic Coaching & Replay Audit suite across Android, Web Simulator, and Cloudflare DVR Theater: S–D Fast-Move Timing Audits, Dual-Lens Fog-EV vs Hindsight Win-Probability Curves, Interactive Counterfactual What-If Branching with 1-Click Open Moment in Simulator, Automated 5-Battle Set Coach Audits, /watch/set Highlight Reels, Trainer Self-Notes, and 14-day ?reviewToken= External Coach Review links.',
    icon: '🎓',
    accentColor: '#38BDF8',
    highlights: [
      'Fast-Move Timing Grade (S–D) & Turn-Leak Audit: modular (userFastTurns, oppFastTurns) alignment grading with 6 tactical override exemptions, UNVERIFIED_VISION safety gates, and phase-turn capture on every battle log',
      'Dual-Lens Win-Prob Curve (W_fog vs W_hind) & Inflection Grader: Fog-of-War EV over top K=6 meta backline priors + Hindsight truth tagging ??, ?!, !!, and 🎲 SOUND_EV_PUNISH variance',
      'Interactive What-If Sandbox & 1-Click Open Moment in Simulator: rational shield/counter-swap branching (Shield, Tank, Catch, Charged 1/2, Overfarm +2 Fast, Swap Pivot) and live /?view=app&simState=... hydration across Android, Web, and /watch/:shareId',
      '5-Battle Set Coach Audits, Shareable /watch/set Highlight Reels, 📝 Self-Notes & 🎓 14-Day ?reviewToken= Coach Review Links across the 4 community tiers'
    ]
  },
  {
    version: 'v7.98',
    codename: 'Provisional Shield & CMP Settle Hardening, Swap-In HP Carry, Lobby Auto-Close & Preset Mismatch Auto-Switch',
    date: 'Nov 2026',
    summary: 'Hardens live pixel shield refund guards and 15s CMP settle scoping, adds 1-frame HP miss grace plus corroborated pre-banner swap-in HP carry, commits 1-frame end banners with GBL lobby auto-close, and auto-switches or flags mismatched saved team presets/leagues.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Blocked provisional user/opponent shield refunds when live pixel shield reads confirm shields already spent and tightened post-circle fast-move override thresholds (12% / 55%)',
      'Scoped extended 15s CMP retroactive HP settle windows strictly to unsettled charges (<= 3.5s CMP overlap) and latched settle when fast moves resume after >= 12% unshielded drops',
      'Added 1-frame HP miss grace, wired isOpponentThrowingHpRescanWindow into canSampleOppHpBars with camera-zoom guards, carried corroborated pre-banner swap-in HP into manual swaps, enabled 1-frame end banners + GBL lobby auto-close, and added wrong-team/league auto-switch + telemetry tagging'
    ]
  },
  {
    version: 'v7.97',
    codename: 'Universal Overlay Transparency Mode',
    date: 'Nov 2026',
    summary: 'Adds an opt-in Universal Overlay Transparency toggle across Android HUD, Cloud Vault Sync, and Web Simulator that flattens shaded inner regions so overall transparency is uniform outside highlighted pills and urgent alerts.',
    icon: '🪟',
    accentColor: '#38BDF8',
    highlights: [
      'Added Universal Overlay Transparency toggle (default OFF) right beneath the Overlay Background Transparency slider in Android Settings Card 1, Web Settings Card 1, and the live Web Simulator',
      'Flattens Opp/My Attacks rows, Action Toolbar, 3v3 Matchup Matrix, Compact Pacing Strip, Idle Team Banner, Active Damage Column fill, and non-alert AI Coach bar to match outer glass transparency while keeping borders, urgent blinking alerts, and highlighted pills vivid',
      'Synced universal_overlay_transparency across Android and Web via Cloudflare D1 Cloud Vault Sync with full DVR Replay WebView parity'
    ]
  },
  {
    version: 'v7.96',
    codename: 'GitHub Pages CI Two-Job Pipeline Fix & Web Simulator Release',
    date: 'Nov 2026',
    summary: 'Splits Deploy Web Simulator to GitHub Pages into dedicated build and deploy jobs with cancel-in-progress disabled to prevent artifact-metadata propagation races, and publishes the v7.95–v7.96 Web Simulator cleanly.',
    icon: '🚀',
    accentColor: '#38BDF8',
    highlights: [
      'Split deploy-pages.yml into dedicated build (upload-pages-artifact@v5) and deploy (needs: build, deploy-pages@v5) jobs with cancel-in-progress: false',
      'Eliminates the intermittent single-job GitHub Pages artifact-metadata race across releases',
      'Publishes Cross-Device Team Order Sync (GBL + Show 6) and Move Autocomplete Pop-Down Menus live on silphscopepvp.com'
    ]
  },
  {
    version: 'v7.95',
    codename: 'Cross-Device Team Order Sync & Move Autocomplete Pop-Down Menus',
    date: 'Nov 2026',
    summary: 'Synchronizes GBL and Show 6 team list order across Android, Web Simulator, and Cloudflare D1 with 3-way conflict resolution and filtered-league safety fixes, and adds inline Move Autocomplete + instant pop-down move menus across Team Builder, Show 6 Editor, and IV Lab.',
    icon: '🧭',
    accentColor: '#38BDF8',
    highlights: [
      'Decoupled versioned teamOrder + teamOrderDigest sync (GBL & Show 6) updating only sort_order in D1, with 3-way auto-merge, TEAM_ORDER_CONFLICT cards, debounced Web auto-push, and filtered-league reorder/clone/delete fixes',
      'Added inline Move Autocomplete + pop-down menus across Team Builder Modal, Show 6 Roster of 6 Editor, IV Lab Candidates, and Built Pokémon Editor on both Android and Web',
      'Shows all species-legal Fast/Charged moves immediately on tap/focus (PvPoke recommended first with ★, type badges, turns/DPT/EPT or energy/damage/DPE) with live typing filter and global move DB fallback'
    ]
  },
  {
    version: 'v7.94',
    codename: 'Cross-Device Team Sync Parity & Interactive Conflict Dialog',
    date: 'Nov 2026',
    summary: 'Fixes cross-device team rename and stale overwrite bugs across Android, Web Simulator, and Cloudflare D1, adds Show 6 Trio vault sync parity with canonical teamsDigest checks, and introduces 3-way auto-merge plus per-delta interactive conflict resolution dialogs.',
    icon: '🔄',
    accentColor: '#22D3EE',
    highlights: [
      'Preserved historical updatedAt timestamps in v7.61/v7.73 migrations and deferred cold-launch migrations until after cloud sync so older secondary devices never overwrite newer primary renames',
      'Fixed Cloudflare Worker teamUpsertSql (sort_order diffs no longer let stale full-list uploads clobber newer names; missing/0 updatedAt normalizes to 1) and added timestamp-guarded deletion tombstones',
      'Synced Show 6 Trios (show6_3) alongside Standard GBL Teams with canonical teamsDigest parity checks and 3-way auto-merge + per-delta interactive conflict dialogs on Android and Web'
    ]
  },
  {
    version: 'v7.93',
    codename: 'CMP Tie Finalization, HP Row-Y Re-Anchoring & Minigame Guards',
    date: 'Nov 2026',
    summary: 'Fixes Opp->User CMP opponent energy refunds and provisional shield drift, adds post-switch HP bar row-Y re-anchoring and pre-throw HP-confirmed fast move preservation, expands CMP HP/KO settle windows, and hardens player minigame banner matching and back-to-back splits.',
    icon: '🎯',
    accentColor: '#38BDF8',
    highlights: [
      'Finalizes genuine Opp->User CMP opponent throws before player minigame takeover instead of rolling back opponent energy, and clears provisional shield auto-decrement flags on shield restore',
      'Re-anchors floating HP baseline row-Y across stable combat frames (>= 900ms post-switch, >= 8-frame drift tolerance) and preserves HP-confirmed pre-throw opponent fast moves (e.g. Incinerate) across user throws',
      'Expands CMP-intervened HP settle windows (11.5s/15s), CMP shield chip tolerance (<= 5% on >= 18% expected dmg), KO sync windows (35s), OCR banner normalization, and back-to-back player charged move splits'
    ]
  },
  {
    version: 'v7.92',
    codename: 'Android 17 VerifyError Hotfix, Release Pin Switch & Node 24 Pages CI',
    date: 'Nov 2026',
    summary: 'Resolves the v7.90–v7.91 Android 17 ART VerifyError cold-launch crash by structurally splitting OverlayService.updateLiveHpAndChargedAttackState into modular helpers, adds a Worker release-pin switch for dl.silphscopepvp.com, and upgrades GitHub Pages CI to Node 24 actions.',
    icon: '🔧',
    accentColor: '#38BDF8',
    highlights: [
      'Split OverlayService.updateLiveHpAndChargedAttackState (5,259 lines / 430 DEX registers -> ~1,905 lines + 8 modular internal helpers + class-level FormFastCandidate/JointFastMoveEval), eliminating R8 register-allocator [0x5A5B] v6<-v352 Undefined VerifyError on Android 17 (SDK 37)',
      'Added PINNED_RELEASE_TAG support in Cloudflare Worker (dl.silphscopepvp.com/direct + /v1/version/latest) so public downloads can stay pinned to a verified stable release during device validation',
      'Upgraded deploy-pages.yml to checkout@v7, configure-pages@v6, setup-node@v7, upload-pages-artifact@v5, and deploy-pages@v5 for Node 24 runner compatibility'
    ]
  },
  {
    version: 'v7.91',
    codename: 'Move Counts Only HUD, Comp All-Metas & Cold-Launch Stability',
    date: 'Nov 2026',
    summary: 'Resolves the v7.90 cold-launch main-thread Keystore IPC storm with thread-safe caching and built-in crash diagnostics, adds a Move Counts Only HUD option hiding damage percentages, and unlocks all Open and Limited/Mega/Specialty Metas on temporary Comp DVR passes.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Cached AndroidKeyStore AES-GCM key/decrypts, short-circuited tier checks, and eliminated redundant initViews/applyCurrentAppTheme summary cascades (~400+ main-thread IPCs -> 0-2), paired with SilphScopeApp crash capture + 1-tap stack-trace recovery UI',
      'Added Live HUD toggle (Dmg % + Counts vs. Counts Only) synced via Cloudflare D1 to hide 3-column damage % grids, fast-move /X% suffixes, and BP/BLK pills while keeping the Shield Decision Overlay independent',
      'Expanded 30-day non-paid Comp DVR passes (comp) to unlock all Open + Limited/Mega/Specialty Metas across Anti-Meta Generator and IV Lab (Android & Web) while keeping paid/Alumni features gated'
    ]
  },
  {
    version: 'v7.90',
    codename: 'Expanded Local DVR, 30d Comp Pass, Haptics Fixes & 5-Accordion Settings',
    date: 'Nov 2026',
    summary: 'Expands local on-device DVR rolling buffers and ⭐ pin limits across all tiers, gates Compact HUD AI Coach to Lifetime Supporter+, adds an internal 30-day non-paid Comp DVR pass, fixes OEM haptic vibration reliability, and streamlines Android Settings into 5 collapsible accordions with 1-tap Playstyle Quick Presets.',
    icon: '🎛️',
    accentColor: '#38BDF8',
    highlights: [
      'Bumped on-device DVR buffers & ⭐ local pins across all tiers (Free 5/2, Supporter 25/5, Pro 50/10, VIP 25–200 slider/25) with refreshed comparison infographic and pricing copy',
      'Kept Compact HUD and non-Coach chips 100% Free while gating Compact AI Coach + Minimal / Coach + Opp presets to Lifetime Supporter+ / Alumni / Pro / VIP',
      'Added admin-only 30-day non-paid Comp DVR pass (comp) for temporary DVR capacity upgrades without unlocking paid/Alumni features',
      'Fixed OEM single-pulse & swap buzz haptics via explicit waveform amplitudes + USAGE_ALARM attributes, Master-mute guards on Team/ELO locks, Stealth-safe test pulses, live intensity previews, and 5-Accordion Settings + Playstyle Quick Presets'
    ]
  },
  {
    version: 'v7.82',
    codename: 'Disguise + Debuff Engine, Mirror Catch-Swaps & Lead Sync',
    date: 'Nov 2026',
    summary: 'Fixes simultaneous debuffs during Mimikyu Disguise busts and same-epoch 100%-chance stat-stage undos, adds 2-line wrapped OCR stat callout stitching, unlocks mirror-species catch-swaps during charged-move cutscenes with catch-and-KO defender tracking, and aligns Turn-0 opening-lead battle clocks.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Decoupled Disguise Bust, Layer 1 deterministic move receipts, and Layer 2 OCR receipts in OverlayService.kt so simultaneous debuffs (e.g. Poison Fang + Disguise bust = -2 Def) and same-epoch Overheat self-debuffs persist without self-undo, paired with 2-line wrapped OCR stitching ("DEFENSE HARSHLY" + "FELL!")',
      'Corroborated mirror-species "Go, <Species>!" catch-swaps via top-right opponent nameplate OCR, unlocked confirmedCutsceneNameplateSwap during cutscenes, and tracked catch-and-KO defender slots to eliminate false SHIELD_DESYNC flags',
      'Aligned opening-lead battleClockAnchorMs to earlyMoves * userMoveDurationMs after intro countdowns and added retroactive archival of verified pre-v7.56 non-manual anomalies in nightly-telemetry-audit.mjs'
    ]
  },
  {
    version: 'v7.81',
    codename: 'Website, Roadmap, Download Portal & PWA Manifest Theme Polish',
    date: 'Nov 2026',
    summary: 'Eliminates all remaining Shiny Origin Dialga teal/navy leaks across the marketing site, Version Roadmap infographic, dl.silphscopepvp.com download portal, and PWA manifests so every web surface honors Duel Scope Midnight Black by default and syncs dynamically with user themes.',
    icon: '🎨',
    accentColor: '#38BDF8',
    highlights: [
      'Vertically separated mobile Hero radial glows and expanded MarketingWebsite.tsx CSS overrides across all 64 teal/cyan classes, muted nav pills, Hero gradients, Vault/Live View panels, and VersionRoadmapInfographic cards',
      'Themed dl.silphscopepvp.com with Duel Scope Midnight Black tokens, transparent-HUD watermark, and signed-in cookie continuity while keeping anonymous visitors on the clean default',
      'Updated index.html, public/manifest.json, public/manifest.webmanifest, and Worker manifest endpoints to #050810'
    ]
  },
  {
    version: 'v7.80',
    codename: 'Duel Scope Midnight Black Default, 11-Theme WCAG AA+ Suite & Cross-Platform Cloud Sync',
    date: 'Nov 2026',
    summary: 'Promotes Duel Scope Midnight Black derived from the 2B Duel Scope emblem as the universal default across Android, Live HUD, Web Simulator, Marketing Website, and Cloud Vault/Watch; adds 5 new PvP OLED themes with translucent HUD reticle & 10-theme constellation watermarks; audits all 11 retained palettes to WCAG 2.1 AA+ contrast; and syncs theme & watermark preferences across every signed-in device via Cloudflare D1 and shared cookies.',
    icon: '⚔️',
    accentColor: '#38BDF8',
    highlights: [
      'Promoted Duel Scope Midnight Black (duel_scope_midnight) as the universal default across all 5 surfaces while keeping Shiny Origin Dialga Midnight selectable and scrubbing internal codenames from public banners/titles',
      'Designed translucent HUD viewfinder watermarks & 2B Duel Scope constellation crest featuring miniature emblems from all 10 sibling themes across Android VectorDrawables, overlay.html, Web Simulator, Marketing & Cloudflare Vault',
      'Pruned redundant low-contrast themes with auto-migration, added 5 new PvP OLED/Void themes, and added WCAG AA contrastingInkColor() / Light-mode card, pill, badge & dialog contrast fixes everywhere',
      'Wired bi-directional Cloudflare D1 userSettings + .silphscopepvp.com cookie theme & watermark sync across Android, HUD, Web Simulator, Marketing Website, Cloud Vault, and /watch/:shareId Replay Theater'
    ]
  },
  {
    version: 'v7.77',
    codename: 'Replay-First & Auto-Logger Website Rebrand + Natural Transparency Copy',
    date: 'Nov 2026',
    summary: 'Reorganizes silphscopepvp.com and dl.silphscopepvp.com around Battle DVR, zero-typing auto-logging (free GOBattleLog export), and ELO Anti-Meta first with optional 3-mode tactical data, replacing rigid "50% translucent" / "Ban-Proof Guarantee" jargon with clearer semi-transparent, adjustable transparency, and Read-Only Screen Capture copy.',
    icon: '🎬',
    accentColor: '#2DD4BF',
    highlights: [
      'Reordered the website and dl.silphscopepvp.com around 1. Hardware Battle DVR & Zero-Typing Auto-Logging, 2. ELO-Adaptive Meta & Anti-Meta Builder (+ Free GOBattleLog Export), and 3. Optional 3-Mode Tactical Data',
      'Promoted the @Featured Browser Replay Theater and Log-Only Stealth / Read-Only Screen Capture architecture directly below the Hero for desktop, iOS, and Android visitors',
      'Refreshed Landing, Field Manual (?view=guide), Comparison Table (?view=compare), Live View (?view=live), and PWA manifest wording to natural "semi-transparent" and "adjustable transparency" descriptions'
    ]
  },
  {
    version: 'v7.76',
    codename: 'Compact Mode Default (AI Coach OFF) & Clean Web DVR Viewport',
    date: 'Nov 2026',
    summary: 'Switches new-user defaults on Android and the Web Simulator to Compact Mode (Moves (Def) preset with AI Tactical Coach OFF and 3x3 Matrix OFF) while keeping Cloud DVR replays on Full HUD and removing the top toast telemetry pill from all Web DVR modes.',
    icon: '⚡',
    accentColor: '#34D399',
    highlights: [
      'Defaulted new Android and Web Simulator sessions to Compact HUD (Moves (Def): Mirrored Header [HP/E/Shields] + Opp Attacks + My Attacks + Pacing + Shield Call, with AI Tactical Coach OFF and 3x3 Matrix OFF)',
      'Preserved Cloud DVR (/watch/:shareId) defaulting to Full HUD for post-battle analysis while explicitly encoding hud=full on shared Full HUD Web Simulator links',
      'Removed the redundant #dual-energy-pill top toast bar from all Web DVR Replay Theater modes so web video playback matches the clean native Android viewport'
    ]
  },
  {
    version: 'v7.75',
    codename: 'Bottom-Attached Shield Call & AI Coach DVR Parity, Moves (Def) Compact HUD & Shareable URL Config',
    date: 'Nov 2026',
    summary: 'Fixes DVR Replay bottom Shield Call & AI Tactical Coach anchoring to match Android, upgrades the default Compact HUD preset to Moves (Def) across Android/Web/DVR with full 6-module granular controls, and encodes live HUD layouts into shareable URL query parameters.',
    icon: '🎛️',
    accentColor: '#2DD4BF',
    highlights: [
      'Fixed DVR Replay aiAdviceHudPosition defaulting to top instead of bottom so the 2-line AI Coach and Shield Decision Card stay attached to the bottom of the main overlay (matching Android), and added Shield Call card rendering to Web Simulator and DVR canvas exports',
      'Refined the default Compact HUD preset to Moves (Def) (Header [Shields/E] + Opp Attacks + My Attacks + Pacing + Shield Call) across Android Settings (2x2 preset grid), overlay.html, Web Simulator, and Cloud DVR',
      'Added full 6-module Granular Compact HUD controls (Opp, Mine, Coach, Matrix, Pacing, Toolbar Mode) + Shield toggle directly above DVR/Simulator controls, encoded into real-time ?hud=compact&cmp=...&sh=1 URL parameters with live address-bar sync and Marketing Website iframe parameter forwarding'
    ]
  },
  {
    version: 'v7.74',
    codename: 'Combat Telemetry Fixes, Cross-Platform Dynamic Shadow Eligibility & 2-Tier Local DVR Quota',
    date: 'Nov 2026',
    summary: 'Hardens combat OCR/energy edge cases from v7.70 telemetry, replaces Web hardcoded nonShadowBases with live PvPoke gamemaster + rankings Shadow eligibility synced across Android/Web/Worker, and upgrades local DVR telemetry caching with a 6 GB soft / 20 GB hard quota and un-truncated version audit matrices.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Fixed 0-shield Mimikyu Disguise bust accounting (shielded=true, 1% chip), post-cutscene user-swap noisy-circle cadence fallback, bench OCR cross-species overwrite guards, and 1.6s purple stat-stage/swap-in VFX shadow-aura gates',
      'Replaced Web hardcoded nonShadowBases with live PvPoke gamemaster "shadoweligible" + rankings DYNAMIC_SHADOW_ELIGIBLE_KEYS (unlocking Shadow Corviknight & 9 other stale-blocked Shadows), gave Android OTA keys precedence, and added scripts/sync-pvpoke-shadows.mjs',
      'Upgraded local telemetry retention to a 6 GB soft cap (<72h & unresolved issues protected) + 20 GB oldest-first hard ceiling, removed base64 bloat & top-40 truncation from anomaly digests, and fixed dvrTraceIntegrityAudit tracePath scanning'
    ]
  },
  {
    version: 'v7.73',
    codename: 'Multi-Meta Mega/Primal Slot Tracking, Live Mega Auto-Detection & Standard/Mega Auto-Merge',
    date: 'Nov 2026',
    summary: 'Unifies Standard and Mega/Primal teams with per-slot Mega designations (max 1 per team), automatic Mega form/CP resolution across multi-meta pools, live Mega/Primal OCR auto-detection with a 1-tap HUD toggle, and a one-time idempotent Standard/Mega team auto-merge.',
    icon: '🧬',
    accentColor: '#E879F9',
    highlights: [
      'Added per-slot Mega/Primal picker chips (`megaFormName`) in Android & Web Team Editors with dynamic CP scaling, sprite switching, and per-meta simulation in both Standard (GL/UL/ML) and Mega (MGL/MUL/MML) pools',
      'Wired live Mega/Primal auto-detection on CHOOSE YOUR PARTY and combat frames (up to 8000 CP, nameplate OCR, Super Mega + move buttons, Go banners, and Mega opponents) with a 1-tap Mega ON/OFF pill in overlay.html',
      'Added an idempotent v7.73+ Standard/Mega team auto-merge migration on Android and Web plus trailing space-separated form sprite parsing (e.g. Dialga Origin)'
    ]
  },
  {
    version: 'v7.72',
    codename: 'Direct In-App APK Downloads (/direct) & Full Android 2B Icon Suite',
    date: 'Nov 2026',
    summary: 'Routes Android in-app updates straight to the signed APK via dl.silphscopepvp.com/direct and upgrades the unified 2B Split-Arc Duel Scope icon across the 0.84x launcher foreground, Android 13+ monochrome themed layer, full-scale in-app header logo, and notification bar.',
    icon: '🚀',
    accentColor: '#38BDF8',
    highlights: [
      'Added dl.silphscopepvp.com/direct (/latest, /apk) 302 APK redirect with 60s cache TTL, updated /v1/version/latest downloadUrl, and wired normalizeDirectApkDownloadUrl() + GitHub .apk asset parsing in MainActivity.kt & OverlayService.kt',
      'Upgraded ic_launcher_foreground.xml to bold 0.84x scale with thicker 6.4dp split energy arcs and 6.0dp catch bullseye while adding ic_launcher_monochrome.xml to both adaptive mipmap XMLs for Android 13+ Pixel Themed Icons',
      'Replaced ic_gbl_logo.xml with a full-scale 1.0x 2B Duel Scope vector matching favicon.svg 1:1 and updated OverlayService notification setSmallIcon to R.drawable.ic_launcher_monochrome'
    ]
  },
  {
    version: 'v7.71',
    codename: 'Inline Mega Helix Icons Across League Badges, Filter Chips & Idle Overlay',
    date: 'Nov 2026',
    summary: 'Replaces Mega league abbreviations (MGL, MUL, MML, Mega GL/UL/ML) and Mega Limited Cup prefixes with an inline 4-stop rainbow Mega Helix vector glyph across Android, Web, and the idle HUD overlay while keeping exports and dropdowns plain ASCII.',
    icon: '🧬',
    accentColor: '#E879F9',
    highlights: [
      'Bundled a crisp 42×56 evenOdd Mega Helix vector glyph with a 4-stop Mega gradient (#FF5EC4 → #E879F9 → #38BDF8 → #4ADE80) in ic_mega_helix.xml, MegaBadge.tsx, and overlay.html',
      'Wired MegaBadgeUi.stylize() & formatCupChip() in MainActivity.kt across Team Builder pills, Record per-meta splits, multi-meta pool rows, Tier 2 tabs, Anti-Meta/IV Lab cup chips, Edit Team chips, and IV rankings strip',
      'Wired <MegaMetaText /> in App.tsx & IvLabTab.tsx plus formatOverlayMegaHtml() in the idle HUD .idle-league-pill while preserving plain ASCII in copy/share exports, Toasts, and native <option> elements'
    ]
  },
  {
    version: 'v7.70',
    codename: 'High-Res Pokémon Sprites, Unified 2B Duel Scope Icon & TOS-Safe Website Upgrade',
    date: 'Nov 2026',
    summary: 'Introduces high-res Showdown HOME sprites in the Web Simulator Battle Arena and selective zero-bloat mini sprites across Team Builder card headers, Pokémon autocomplete dropdowns, Meta, and IV Lab (powered by Coil 2.7.0 on Android), rolls out the unified 2B Split-Arc Duel Scope icon everywhere, and launches the 100% TOS-Safe website & download landing page.',
    icon: '🖼️',
    accentColor: '#38BDF8',
    highlights: [
      'Replaced Web Battle Arena emojis with 112px/128px HOME 3D sprites, subtle idle float, multi-CDN Showdown HOME/Dex + PokeAPI dex fallback, and Shadow purple aura + corner flame indicators (zero overlay sprites)',
      'Added compact 3-Pokémon mini sprite strips in the Team Builder card header whitespace (item_team_preset.xml + Web cards) with zero card height growth',
      'Added zero-bloat mini sprites to Android & Web Pokémon autocomplete dropdowns, Meta Top Threats/Cores rows, IV Lab Target Species, and Built Pokémon Roster cards via Coil 2.7.0 (40 MB cache) & <PokemonSprite>',
      'Unified 2B (Split-Arc Duel Scope) icon across Android adaptive launcher, favicon/PWA SVGs, overlay emblem, and Cloudflare Vault/Download pages alongside the 100% TOS-Safe website & dl.silphscopepvp.com landing page'
    ]
  },
  {
    version: 'v7.64',
    codename: 'Full-Height Right-Rail Team Card Controls & Zero Left Gutter',
    date: 'Nov 2026',
    summary: 'Moves the 6-dot drag icon into the unified right-hand vertical rail alongside Radio, Edit, Delete, and ▲/▼ with weighted spacing spanning the card height, eliminating the left gutter completely.',
    icon: '📐',
    accentColor: '#38BDF8',
    highlights: [
      'Removed left drag-handle gutter in item_team_preset.xml so team content spans edge-to-edge on the left',
      'Ordered the right 32dp vertical rail as Radio, Edit, gap, Delete, gap, ▲, ⋮⋮, ▼ with proportional Space weights filling the full card height'
    ]
  },
  {
    version: 'v7.63',
    codename: 'Compact Right-Rail Team Card Controls & Expanded Horizontal Card Width',
    date: 'Nov 2026',
    summary: 'Consolidates the Team Card active Radio button, Edit, Delete, and ▲/▼ reorder controls into one slim 32dp vertical rail on the right while keeping a compact 16dp drag handle on the left, expanding usable horizontal card width for long team names and multi-meta BR pools.',
    icon: '📐',
    accentColor: '#38BDF8',
    highlights: [
      'Stacked Select Radio, Edit, Delete, and ▲/▼ vertically inside one 32dp right-hand column in item_team_preset.xml',
      'Removed left-side Radio gutter and trimmed card horizontal padding to reclaim ~108dp of width for team names, multi-meta pool BR boxes, and slot rows'
    ]
  },
  {
    version: 'v7.62',
    codename: 'Multi-Select Assigned Metas Editor, Per-Meta Pool BR Cards & Battle Log Team Unification',
    date: 'Nov 2026',
    summary: 'Replaces single-select League dropdowns in Edit Team with a CP-Tier bar + inline checkable multi-meta grid (fixing assigned chip persistence on edit open), displays full Core/Beats/Lead/Swap/Closer BR rows for every assigned meta pool on main Team Cards with 1-tap switching, and unifies merged team names & multi-meta filters in Battle Logs.',
    icon: '📊',
    accentColor: '#38BDF8',
    highlights: [
      'CP-Tier bar (Great 1500 / Ultra 2500 / Master 10000) + wrapped multi-select checkable meta chips (☑/☐ assign + tap name to preview ★ BR) inside Android & Web Edit Team dialogs, fixing v7.61 extra-meta reset on open',
      'Full per-pool BR rows ([MUL], [UL]) cached via MetaPoolBrSnapshot on Team Cards with 1-tap pool switching and compact MUL ⇄ UL header badges so long team names stop truncating',
      'Battle Log Team Preset filters match across all assignedLeagues + presetId, and exports/groupings consolidate merged log entries under the survivor preset name',
      'Preserves existing updatedAt timestamps during Web D1 sync pushes so signature backfills never override D1 deletions'
    ]
  },
  {
    version: 'v7.61',
    codename: 'Multi-Meta Team Assignments, One-Time Team Merge, Live GBL Schedule & PoGO Party Name Sync',
    date: 'Nov 2026',
    summary: 'Unifies teams shared across multiple same-CP metas (e.g., UL + MUL) with 1-tap HUD/card meta cycling, pulls live ScrapedDuck GBL rotation schedules, merges duplicate teams once on first launch of v7.61+ across Android, Web & Cloudflare D1, prompts to sync PoGO party names, and adds Overall + Per-Meta W-L team badges.',
    icon: '🔁',
    accentColor: '#38BDF8',
    highlights: [
      'Added assignedLeagues multi-meta chips in Android & Web Edit Team modals plus 1-tap ⇄ meta switching on Team Cards and the Idle HUD .idle-league-pill',
      'Fetches live ScrapedDuck GBL rotation schedules (6h TTL + 36h window bridge) so "CHOOSE YOUR PARTY" OCR auto-resolves UL vs. MUL when Pokémon GO omits the cup badge',
      'Runs an idempotent one-time v7.61+ merge across Android prefs, Web localStorage, and all active D1 Vault accounts — consolidating duplicate teams, re-pointing battle log presetIds while preserving per-battle league, and tombstoning merged duplicates',
      'Adds non-intrusive onResume PoGO Battle Party rename prompt (Rename / Not Now / Don\'t Ask Again) and Overall + Per-Meta W-L breakdown badges on Team Cards'
    ]
  },
  {
    version: 'v7.60',
    codename: 'Auto-Detect Team & League from "Choose Your Party" + Idle HUD Auto Team Scan Toggle',
    date: 'Nov 2026',
    summary: 'Adds a persistent 🔍 Auto team-scan toggle right beside your 3 Pokémon on the idle HUD, parsing League/CP caps, PvP IV nicknames, 3-tier regional/Shadow sprites, and matching saved TeamPresets with swipe preview & automatic lock on Matchmaking or battle start.',
    icon: '🔍',
    accentColor: '#2DD4BF',
    highlights: [
      'Added persistent 🔍 Auto / 🔍 Off toggle pill inside .idle-team-line2 across Full & Compact HUDs (with instant 3s fast-scan burst on enable and non-destructive swipe preview strip)',
      'Piggybacks on shared idle OCR on "CHOOSE YOUR PARTY" with peek-card X-clamping (0.085..0.910), League/Max-CP parsing, and custom party title matching (!= "New Party")',
      'Strips PvP IV prefixes/suffixes and CamelCase move codes (e.g., X1113MelmEFD -> Melmetal, U1Mimikyu, ⓊMoltres, U1Tinkaton+, ⓊSwampert99) with 4+ char stems and Lv51 CP legality checks',
      '3-tier regional form & Shadow disambiguation via My Built Pokémon exact CP lookup, 14x14 sprite-box HSV palette sampling (e.g., Galarian vs. Kanto Moltres, Lucky-safe), and PvPoke rank priors',
      'Strict saved-preset-only matching with 2-frame swipe settle preview and automatic team + Slot-0 Lead lock on [✓ Use], Matchmaking, 3-2-1 countdown, or "Go!" battle start'
    ]
  },
  {
    version: 'v7.56',
    codename: 'Shadow Aura & Entry-OCR Hardening, Strict OCR-Only Mimikyu Disguise, Shield Sync & Survey Refresh',
    date: 'Nov 2026',
    summary: 'Eliminates Go-banner player Shadow leaks and Fairy Wind Aura blocks, unlocks 3D Shadow Aura sampling when 1 action circle dims, enforces strict OCR-only Mimikyu Disguise busts, fixes BLOCKED! & KO-faint shield desyncs, and refreshes the in-app post-battle 1-tap survey pool.',
    icon: '🛡️',
    accentColor: '#A855F7',
    highlights: [
      'Scoped Go-banner Shadow checks to the Go line itself (fixing opp nameplate leaks onto player switch-ins) and removed non-purple Fairy Wind / Dragon Breath / Charm from PURPLE_VFX_FAST_MOVES',
      'Unlocked 3D HSV Shadow Aura sampling (|| circle gate, locked oppSlotBaselineHpRowY fallback, <400ms blink retention, 600ms confirm) plus defenderPokemon-scoped timeline backfill and pre-exit debuff deduplication',
      'Enforced strict OCR-only Mimikyu Disguise busting—requiring explicit "disguise is busted!" text and removing all pixel, timeout, and !wasShielded Disguise fallbacks',
      'Deduplicated mid/post-charge BLOCKED! shield counters, refunded provisional shields on confirmed post-charge KO faints, and synced >8.5s match-winning KO throws',
      'Replaced stale v7.08–v7.25 post-battle feedback prompts with 4 context-triggered v7.56 checks (Mimikyu Bust, Opp Shadow, Shield Sync, Auto Form & BP/Bulk)'
    ]
  },
  {
    version: 'v7.55',
    codename: '2x Retina @Featured Battle Showcases, Replay HUD v7.54 Parity & Non-Truncating Breakpoint Pills',
    date: 'Nov 2026',
    summary: 'Promotes three clean 0-anomaly v7.53 Ultra League wins to @Featured with 2x Retina (1088x2368, 24 fps) homepage media, upgrades /watch/:shareId to full v7.54 HUD parity, removes double-dimmed HUD glass opacity, and prevents live Breakpoint micro-pills from truncating behind ellipsis.',
    icon: '🎬',
    accentColor: '#2DD4BF',
    highlights: [
      'Promoted f_ul_aura_nidoking (3D HSV Shadow Aura + D-3 math), f_ul_bp_skeledirge (live ⚡BP+1 + Shadow: N/A), and f_ul_catch_cobalion (Shadow: OFF ✓ + A-2/D-1 Disguise sync + 0F Catch) to @Featured with 2x Retina 1088x2368 MP4 & poster assets and fixed ?t= chapter deep-linking',
      'Extracted #sky-my-bp-pill and #sky-opp-bp-pill outside text-overflow: ellipsis spans in overlay.html so ⚡BP+1, ⚠️BP+1, and 🛡️BLK-1 badges always render unclipped next to READY pills',
      'Upgraded Cloudflare Replay Theater to v7.54 parity with crisp 1.0 text opacity over 50% translucent glass, 511-key Shadow eligibility + pokemonDb.ts species backfill (333 species) & multi-form lists, and true videoElapsedMs duration extraction',
      'Added oppShadowEligible, oppFormVerified, oppFormLocked, and oppFormSource trace emission to BattleDvrEngine.kt'
    ]
  },
  {
    version: 'v7.54',
    codename: 'Persistent Idle & Post-Set "📊 Battle Log" Controls, 120s Post-Battle Bar & Non-DVR Stop Guard',
    date: 'Nov 2026',
    summary: 'Restores 1-tap "Stop Overlay & Open Battle Log" access across idle between-battle toolbars, Compact hidden-toolbar headers, and GBL end-of-set / ELO Locked banners while extending the post-battle auto-logged window to 120s and protecting non-DVR Stop snapshots.',
    icon: '📊',
    accentColor: '#10B981',
    highlights: [
      'Idle Toolbar & Horizon Belt swap inactive Form: Base for a persistent 📊 Battle Log button whenever !isBattleActive (restoring Form: automatically on battle start and hidden in /watch replays)',
      'Added 📊 Battle Log / 📊 Log buttons inside the 5/5 Set Complete and ✅ ELO Locked banners (extended from 4s to 12s) plus a Compact HUD hidden-toolbar 📊 LOG header pill',
      'Extended the post-battle #auto-logged-banner timeout from 45s to 120s so set-reward encounters do not prematurely dismiss post-battle exit and editing controls',
      'Fixed stopCurrentBattle() so non-DVR battles >= 10s retain detected opponent snapshots for manual logging instead of tripping stoppedBattleDiscardDvr'
    ]
  },
  {
    version: 'v7.53',
    codename: 'Automatic Multi-Form Disambiguation & Raw HP-Pulse Turn-Cadence Engine',
    date: 'Nov 2026',
    summary: 'Automatically resolves multi-form Pokémon (e.g., Giratina, Landorus, Zacian, Urshifu, Alolan/Galarian variants) using observed nameplate CP caps, BANNER_OCR signature/EPT moves, and joint stats/cadence, powered by an assumption-free 380ms-debounced raw HP-pulse turn-cadence ring buffer.',
    icon: '🔄',
    accentColor: '#2DD4BF',
    highlights: [
      'Form-isolated move pools (isBaseOrKantoForm guard + Urshifu/Zamazenta/Morpeko keys) paired with Level-51 max-CP +15 margin and non-Mega legality filtering on sibling forms',
      'BANNER_OCR multi-form pooling & automatic form flipping on signature charged moves or EPT-infeasible throws (never noisy HP_DELTA guesses alone), with Shadow re-validation & retroactive timeline sync',
      'Separates manual #btn-cycle-form locks (🔒) from auto-verified forms (✓ with OBS_CP / CHARGED_MOVE / CHARGED_EPT / FAST_CADENCE / FAST_MOVE_DHP provenance) across HUD and Replay Vault',
      'Assumption-free 380ms-debounced raw HP-pulse turn-cadence engine enabling cadence-led Non-Standard Fast Move confirmation (wonByCadence), (2t+Shadow) vs (3t+Normal) tie-breaking, and asymmetric 1t vs 2t merged-tick guards'
    ]
  },
  {
    version: 'v7.52',
    codename: 'Hybrid OTA Shadow Eligibility Catalog, Corroborated Charged ΔHP & Settle-Window Latch',
    date: 'Nov 2026',
    summary: 'Eliminates false Shadow detections on unreleased Shadow species and post-charge fast-move bleed with a hybrid compiled + 24h in-app OTA PvPoke Shadow catalog, locked HUD N/A toggle, post-charge ΔHP settle latches, observed-CP charged damage math, and corroborated single-charge flip rules.',
    icon: '🟣',
    accentColor: '#A855F7',
    highlights: [
      'Hybrid compiled baseline (STATIC_RELEASED_SHADOW_KEYS) + live in-app OTA Shadow registration (DYNAMIC_SHADOW_ELIGIBLE_KEYS) with 24h background staleness refresh so newly released Rocket Shadows unlock automatically without an APK update',
      'Locks unreleased Shadow species (e.g., Tinkaton, Origin Dialga/Palkia/Giratina, Galarian Moltres) to Normal and dims #btn-toggle-shadow to Shadow: N/A across Full/Compact HUDs',
      'Latches post-charge ΔHP settle windows after 2 stable combat frames (and bounds CMP intervention to +6.5s) while passing oppSlotObservedCp IV narrowing into IN_CHG_DHP and OUT_CHG_DHP',
      'Requires >=1 positive 3D Aura frame or multi-hit Fast ΔHP trend before any single charged move can flip Normal -> Shadow, and opens clean entry aura sampling before Ghost/purple fast-move VFX hit'
    ]
  },
  {
    version: 'v7.51',
    codename: 'Shield Carryover & Mimikyu Disguise Hardening, Non-GBL Screen Exclusion, Shadow Aura Lock & Minigame Timeout Fix',
    date: 'Nov 2026',
    summary: 'Hardens live battle shield tracking against stale outgoing "BLOCKED!" banner carryover and 0–3% Protect Shield deadlocks, fixes Mimikyu Disguise double-debuffing (-2 DEF) and premature Disguise busts, blocks false battle starts/species locks on Pokédex & catch summary cards with clean aborted-Stop resets, guards against false non-aura Shadow DHP flips, and stops victory-fade duplicate KO events and mid-swipe minigame splits.',
    icon: '🛡️',
    accentColor: '#38BDF8',
    highlights: [
      'Timestamp-burst & incoming-prompt carryover suppression prevents fading outgoing "BLOCKED!" banners from deducting your Protect Shield on an immediate incoming opponent charge',
      'Fixed 26.6s user shield decrement deadlock by aligning 0–3% Protect Shield chip handling and fixing the post-finalization "BLOCKED!" provisional-shield guard',
      'Always refreshes Mimikyu Disguise callout deduplication timers, suppresses trailing Disguise "DEFENSE FELL!" double-debuffs (-2 DEF), and holds ambiguous 0–3% shield hits until shield pixel confirmation',
      'Excludes Pokédex/Storage/Catch cards (POKÉDEX, POWER UP, APPRAISE, TRANSFER, NEW ATTACK), clears stray detections on aborted <10s Stop taps, resets cleanly on 3-2-1, guards non-aura Shadow DHP flips, and fixes victory-fade duplicate moves & slow minigame timeouts'
    ]
  },
  {
    version: 'v7.50',
    codename: '3D HSV Shadow Aura Detection, Bidirectional ΔHP & Joint Fast-Move Verification, Observed-CP Best-Guess IVs & Live Breakpoints/Bulkpoints',
    date: 'Nov 2026',
    summary: 'Completes Roadmap Features #1 and #2 with zero-allocation 3D HSV + temporal-motion Shadow aura detection (with purple-species, foreground Shadow bleed, and Ghost VFX confounder rejection), stat-stage-aware Joint (FastMove × ShadowState) + turn-cadence verification, observed-CP Best-Guess Opponent IV charged damage deltas, and live integer HP Breakpoint/Bulkpoint pills across Full & Compact HUDs.',
    icon: '🟣',
    accentColor: '#A855F7',
    highlights: [
      'Zero-allocation 24×16 3D HSV + temporal RGB motion Shadow aura scanner on the Vision thread with purple-species, foreground Shadow bleed (12×8 probe), and Ghost/purple VFX confounder gates',
      'Separated manual user Shadow locks (🔒) from PvPoke priors and auto-verified provenance (✓), with unshielded incoming/outgoing charged & fast ΔHP verification and retroactive timeline sync',
      'Stat-stage-aware Joint (FastMove × ShadowState) + 1t–5t interval cadence evaluator preventing false non-standard fast move overrides under unresolved Shadow states or stat buffs/debuffs',
      'Observed-CP Best-Guess Opponent IV narrowing driving live charged ivDeltaPct (↑/↓), CMP, Shield Decision Overlay math, and Option A ±1 HP/hit Breakpoint/Bulkpoint micro-pills across HUD & DVR Replay'
    ]
  },
  {
    version: 'v7.45',
    codename: 'Passive Scroll-Down ELO Auto-OCR Fix, Live GBL Set Counter Sync & Split HUD Touch Keypad',
    date: 'Nov 2026',
    summary: 'Unblocks passive scroll-down ELO auto-OCR on white GBL lobby cards and adjacent battery overlays (-mA), syncs HUD set battle counts (0/5–5/5) directly from Pokémon GO\'s on-screen "X/5 battles played" text, and splits [🎯 ELO (X/5)][✏️] into 1-tap Scan plus a zero-IME in-overlay touch keypad with ± steppers.',
    icon: '🎯',
    accentColor: '#2DD4BF',
    highlights: [
      'Unblocked passive GBL lobby ELO OCR from white-card wake lockout (isWakeTransitionActive), added scroll-sensitive 6×12 luma invalidation, and switched to token-level element parsing with strict CURRENT SEASON header anchoring',
      'Live OCR sync of Pokémon GO\'s on-screen "X/5 battles played" label keeps the HUD set counter (0/5–5/5) accurate even for battles played earlier or across devices, triggering ELO prompts at 5/5 or set wrap',
      'Surfaces once-per-lobby verification feedback when scrolled auto-scan locks an unchanged rating (±0) instead of staying silent',
      'Split [🎯 ELO (X/5)][✏️] idle HUD pill with a native zero-IME 0–9 touch keypad modal featuring -30/-15/-5/+5/+15/+30 steppers and < R20'
    ]
  },
  {
    version: 'v7.44',
    codename: 'Guided Idle HUD ELO Scanner, 5-Battle Set Reprompt & Passive GBL Lobby/Modal OCR Fix',
    date: 'Nov 2026',
    summary: 'Fixes passive idle ELO auto-OCR across waiting/mint-teal GBL lobby frames and 2nd-frame signature locks, adds a clickable idle ELO set-progress chip (N/5) with automatic 5-battle reprompt banner ([📷 Scan ELO], [✓ Same], [⌨️ Type], [✕ Snooze]), Guided 250ms Scroll-to-Scan mode, and forward set-rating stamping with D1 sync.',
    icon: '🎯',
    accentColor: '#2DD4BF',
    highlights: [
      'Fixes 4 passive ELO OCR blockers: isBattleActive="Waiting..." lobby gate, mint/teal gradient pixel gate, 4.5s 2nd-frame self-lock, and adjacent-line/row-neighbor parsing',
      'Clickable 🎯 ELO (N/5) idle chip + automatic 5-battle Set Complete reprompt ([📷 Scan ELO], [✓ Same], [⌨️ Type], [✕ Snooze]) that collapses immediately on 3-2-1 start',
      'Guided 250ms live scroll-to-scan OCR mode (~0.5s lock on scrolled CURRENT SEASON or End-of-Set modal) with haptic confirmation, set delta display, and Cloudflare D1 sync',
      'Native in-overlay numeric ⌨️ Type dialog with < R20 Unranked prompt snooze and forward-only new-set ELO stamping (keeping 120s first-R20 reveal backfill)'
    ]
  },
  {
    version: 'v7.43',
    codename: 'BF Label Streamlining, 2-Row Multi-Cup Anti-Meta & IV Lab Cup Rankings + Overall W-L-T',
    date: 'Nov 2026',
    summary: 'Upgrades Anti-Meta Team Builder and IV Lab with 2-row GL/UL/ML/ALL -> Open + Limited multi-cup filters with strict Row 2 pruning, adds Shadow-aware Cup #Rank and Overall (7-Shield / Even 3) W-L-T records + Combined Multi-Cup summaries, abbreviates Battle Frontier labels to BF everywhere, and streamlines workspace release verification.',
    icon: '⚖️',
    accentColor: '#06B6D4',
    highlights: [
      '2-row multi-select GL / UL / ML / ALL + Open & Limited Cup filters with strict Row 2 visibility pruning in both Anti-Meta Team Builder and IV Lab across Android and Web',
      'Shadow-aware Cup #Rank (exact league lookup) and Overall (7-Shield / Even 3) W-L-T + ±ΔW vs R1 summary bars on every IV Lab candidate card plus Combined Multi-Cup Summary',
      'Clean "BF" abbreviation (BF (Spectral), BF (Cauldron), BF (Master)) across Android APK, HUD, Web Simulator, Marketing site, and Cloudflare DVR while preserving canonical sync keys',
      'Streamlined workspace docs, modular skills, archived pre-v7 changelog, and automated pre-commit release parity verification (npm run release:check)'
    ]
  },
  {
    version: 'v7.42',
    codename: 'Mimikyu Disguise vs. Shield Latch, Post-Charge Lethal KO Sync, Early 3-2-1 Wake-Up & Clean League Labels',
    date: 'Nov 2026',
    summary: 'Resolves Mimikyu Disguise vs. Protect Shield desyncs with a two-way ambiguous-block latch and refund safety net, adds post-charge lethal KO / replacement & Morpeko form-shift HP sync, wakes 3-2-1 countdowns at "3"/"2" on 3v3 Pokeballs or explicit-CP nameplates, updates nightly audit classifiers, and removes CP limit suffixes from league/cup labels across Android, Web, and DVR.',
    icon: '🛡️',
    accentColor: '#A855F7',
    highlights: [
      'Two-way ambiguous-"BLOCKED!" Mimikyu Disguise vs. Protect Shield latch with pixel shield disambiguation, StatStageChange defender preference, and +1 shield refund safety net',
      'Post-user-charge 2-frame lethal KO HP commit, fainted-defender replacement guard against false switch-catches, and Morpeko Hangry/Full Belly transition hold',
      'Early "3"/"2" countdown wake-up via 3v3 opening Pokeballs or explicit-CP nameplate visibility with 150ms idle burst OCR',
      'Clean league & cup labels without CP limit suffixes across Android, Web Simulator, and Cloudflare DVR Replay Theater'
    ]
  },
  {
    version: 'v7.41',
    codename: '3-Way ELO-Weighted Crowd Meta Fusion, Non-Standard Moveset Spice Detection & In-App APK Update Notifier',
    date: 'Nov 2026',
    summary: 'Introduces 3-way ELO-weighted crowd meta and moveset blending across Android, Web Simulator, and Cloudflare D1, idle-only GBL ELO Auto-OCR with Rank-20 reveal backfill, Spice Badge non-standard moveset highlights on Battle Log cards, and automated in-app APK update alerts.',
    icon: '🎯',
    accentColor: '#F59E0B',
    highlights: [
      'Idle-only GBL ELO Auto-OCR on End-of-Set modals & scrolled Current Season badges (plus 120s Rank-20 backfill & cross-device D1 sync), zero active-combat CPU overhead',
      '3-way meta & moveset fusion blending Recency-weighted personal season logs, ELO-weighted Cloudflare D1 crowd telemetry (/v1/meta/crowd-elo), and PvPoke baselines for Anti-Meta Team Generation & Live HUD / Shield Decision Overlays',
      'Observed opponent fast & charged moveset persistence on battle logs with clean 🌶️ Spice badges for confirmed non-standard moves',
      'Automated In-App APK Update Notifier (/v1/version/latest) in MainActivity with release changelog highlights, manual Settings check, and 1-tap dl.silphscopepvp.com download'
    ]
  },
  {
    version: 'v7.40',
    codename: '45s Switch Clock, 15Hz High-Perf Burst Vision, Instant Shield OCR, Cutscene Swap-Catch & Back-to-Back Charge HP Sync',
    date: 'Nov 2026',
    summary: 'Upgrades GBL live combat telemetry across Android and Web Simulator with the 45s switch cooldown, default High-Perf 15Hz vision + 150ms burst OCR (with optional Battery Saver toggle), early 3-2-1 lead locking & Turn-0 swap preservation, immediate mid-cutscene BLOCKED! shield decrements, cutscene swap-catch tracking, back-to-back charge HP commits, and synchronous backline prediction updates.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      '45s GBL switch cooldown across all Android HUD/midpoint clocks, Web Simulator timers, docs, and haptics + 2-frame cutscene swap-catch unlock',
      'Default High-Perf 15Hz (66ms) vision loop & 150ms OCR burst (cutscenes, 3-2-1 intro, swaps, >=12% HP jumps, Pokeball transitions) with cloud-synced Battery Saver toggle',
      'Early 3-2-1 lead lock on nameplate + explicit CP and tightened opening self-correction preserving genuine Turn-0 swaps',
      'Immediate mid-cutscene BLOCKED! shield decrement (deduplicated with finalization & Mimikyu Disguise safe), switch-fade shield guard, match-ending KO HP sync, and atomic backline prediction updates'
    ]
  },
  {
    version: 'v7.39',
    codename: '7-Scenario Asymmetric Shield Flips, Fast Move BP/Bulkpoint Lists & Matchup Tier Outliers',
    date: 'Nov 2026',
    summary: 'Refines the IV Lab Multi-IV Matrix breakdown across Android and Web Simulator by replacing generic non-flipping BR noise with 4 focused categories: Fast Move Breakpoints & Bulkpoints split by Pokémon, 7-scenario realistic asymmetric shield-tree Win/Loss flips, sensitivity-tunable Matchup Tier Outliers, and CMP tie flips.',
    icon: '🎯',
    accentColor: '#14B8A6',
    highlights: [
      '4-Category Segmented Breakdown (Fast BP/Bulk, Shield Flips, Tier Outliers, CMP) removing noisy generic non-flipping BR drift rows',
      'Fast Move Breakpoints & Bulkpoints explicitly organized by Pokémon with corrected damage-taken signs and color coding',
      '7-Scenario Asymmetric Shielding Tree (0v0, 1v1, 2v2, 1v0, 0v1, 2v1, 1v2) with 7 Realistic vs Even 3 scope toggle and per-shield before/after BR deltas',
      'Sub-Tier Matchup Outlier detection (Strong/Solid/Soft W & Close/Solid/Strong L) with configurable ≥35/≥40/≥50/≥75 BR sensitivity'
    ]
  },
  {
    version: 'v7.38',
    codename: 'IV Lab (Multi-IV Matrix & Breakpoint Engine), Universal 3-Box IV Inputs & My Built Pokémon Roster',
    date: 'Nov 2026',
    summary: 'Introduces the new IV Lab tab next to Meta across both Android and Web Simulator featuring side-by-side Multi-IV Matrix evaluation against Rank #1 Stat Product and custom candidate spreads, fast-move Breakpoints/Bulkpoints and CMP tie flips, universal 3-box [ATK][DEF][STA] inputs with real-time auto-CP recalculation, and Cloudflare D1-synced Built Pokémon roster linking.',
    icon: '⚖️',
    accentColor: '#14B8A6',
    highlights: [
      'Multi-IV Matrix Evaluator (GL, UL, ML & active cups) comparing Rank #1 Stat Product and custom candidates side-by-side across 0v0/1v1/2v2 shields',
      'Automated Fast Move Breakpoint (+1 dmg), Bulkpoint (-1 dmg taken), CMP Flip, and Extra Charged-Cycle Survival matchup surfacing',
      'Universal 3-box [ATK][DEF][STA] numeric inputs + optional 0–15 dropdowns + Best Buddy Lv51 toggle with instant league optimal CP/Level solving',
      'My Built Pokémon Roster supporting multi-copy specimens, 1-click Save Built, smart Team Builder & Show 6 auto-fill, and Cloudflare D1 Vault delta sync'
    ]
  },
  {
    version: 'v7.37',
    codename: 'Instant Pre-Battle Wake-Up, Zero-Lock 30 FPS Hardware DVR & Combat Energy/Shield Hardening',
    date: 'Nov 2026',
    summary: 'Eliminates v7.34–v7.35 CPU optimization regressions with unconditional 100ms intro detection and screen dim/flash wake-up, zero-contention hardware DVR Surface scaling, full-corridor HP scanning, MainLooper payload serialization, and four live combat energy/shield fixes (plus Cloud DVR Vault upload auth & retry queueing).',
    icon: '🚀',
    accentColor: '#38BDF8',
    highlights: [
      'Unconditional 100ms pre-battle intro countdown checks + 6x6 luma dim/white-flash wake-up & turn-0 "Go, <Species>!" lead registration safety net',
      'Zero-contention 30 FPS VIP hardware Surface DVR scaling outside captureLock + MainLooper-serialized HUD payload pushes + full-corridor zero-alloc HP scanning',
      '1-turn fast-move floor-quantization guard with pre/post-banner EPT feasibility revert, non-backward snuck-move energy tracking, and turn-scaled deficit promotion',
      'OCR-confirmed BLOCKED! shield lock preventing post-cutscene fast moves from refunding spent shields, plus Cloud DVR Vault upload auth & retry queueing'
    ]
  },
  {
    version: 'v7.36',
    codename: 'True 1.0x Real-Time 30 FPS DVR Playback & Trace Serialization Fix',
    date: 'Nov 2026',
    summary: 'Resolved a v7.35 JSON serialization substring slicing bug causing trailing videoElapsedMs:0 in deep frame traces and slow-motion replay playback, locked mp4TimeCompressionRatio to 1.0x for modern recordings, and added automated daily DVR trace integrity auditing.',
    icon: '⚡',
    accentColor: '#38BDF8',
    highlights: [
      'Eliminated string-slicing trace serialization in BattleDvrEngine in favor of clean gson.toJson(finalTrace)',
      'Guaranteed accurate non-duplicate videoElapsedMs timestamps in all recorded _deep_trace.jsonl lines',
      'Locked mp4TimeCompressionRatio = 1.0f in MainActivity for modern v7.02+ (versionCode >= 1702) recordings',
      'Restored flawless 1.0x real-time 30 FPS playback in In-App and Web Replay viewers without artificial slow-motion',
      'Added automated nightly DVR trace integrity scanner auditing JSON serialization and timing spans'
    ]
  },
  {
    version: 'v7.35',
    codename: 'Decoupled 30 FPS VIP & 15 FPS Standard Hardware DVR Ticker',
    date: 'Nov 2026',
    summary: 'Decoupled GBLBattleDvrThread from the 100ms vision loop with fractional postAtTime pacing and locked 30 FPS Smooth (900 kbps CBR) VIP DVR, eliminating VFR stutter and hardening tier persistence.',
    icon: '🎥',
    accentColor: '#A855F7',
    highlights: [
      'Decoupled GBLBattleDvrThread operating on dedicated drift-free fractional postAtTime pacing',
      'True constant-frame-rate 30.0 FPS VIP DVR (900 kbps CBR) and 15.0 FPS Standard DVR (720 kbps CBR)',
      'Single-pass MediaProjection captureLock with dedicated reusableVisionScreenBitmap & dvrScaledBitmap',
      'Locked VIP / Coach Pass DVR strictly to 30 FPS Smooth, removing legacy 15 FPS toggle and auto-resetting prefs',
      'Hardened Cloud Vault and Replay List tier persistence checks across sync sessions'
    ]
  },
  {
    version: 'v7.34',
    codename: 'Older-Phone CPU & Memory Engine + Species-Clause Backline Predictor',
    date: 'Nov 2026',
    summary: 'Zero-allocation active-battle vision & OCR packing, 2-stage floating HP row-lock corridor windowing, WebView GPU compositor relief, and Species-Clause consolidated semi-dynamic backline predictions — keeping exact 100ms/67ms/33ms scan cadences and native resolution.',
    icon: '🚀',
    accentColor: '#2DD4BF',
    highlights: [
      'Zero-allocation screen capture, OCR sub-crop packing & reusable 544×1184 hardware H.264 DVR frame buffers',
      '2-stage HP Row-Lock corridor windowing (±14px fast lock with instant same-tick full-corridor fallback)',
      'Removed floating WebView backdrop-filter blur over live 60 FPS video + coalesced IPC & Stealth WebView pause',
      'Species-Clause Pokédex family consolidation in Backline Predictor eliminating Shadow+Normal duplicate pairs',
      'Automated daily Semi-Dynamic & Species-Clause audit verifying live weakness coverage, PvPoke blend & mid-battle updates'
    ]
  },
  {
    version: 'v7.33',
    codename: 'True O(Δ) Cloud Vault & DVR Delta Sync + Instant Cold-Start Launch',
    date: 'Nov 2026',
    summary: 'End-to-end O(Δ) delta synchronization across Cloudflare D1 Vaults and Cloud R2 DVR Replay Vaults with zero-echo D1 short-circuiting, instant local cache hydration, and Main-thread cold-start optimizations.',
    icon: '⚡',
    accentColor: '#2DD4BF',
    highlights: [
      'True O(Δ) Cloudflare D1 Vault push & pull across Android and Web Simulator with zero-echo D1 short-circuiting',
      'Manual syncs run fast delta syncs by default with a dedicated Force Full Vault Resync troubleshooting option',
      'Cloud R2 DVR Replay Vault delta API (?since=...&delta=1) + instant local cache hydration on Android & Web',
      'Eliminated read-path Cloudflare KV writes on /v1/replays/list unless quota pruning evicted expired items',
      'Instant Android cold-start & resume via self-invalidating Battle Log/Telemetry caches and off-thread DVR stats'
    ]
  },
  {
    version: 'v7.32',
    codename: 'Modular Compact HUD Customizer, CMP-Tie HP Precision & Clean Replay Timelines',
    date: 'Nov 2026',
    summary: 'Modular Compact HUD Customizer with 3 quick presets and 6 independent multi-select element chips synced across Live Overlay, DVR Replay Theater, and Cloudflare D1 Vaults, CMP-tie 1-frame post-charge HP commit precision, and pruned post-battle DVR timelines.',
    icon: '🧩',
    accentColor: '#2DD4BF',
    highlights: [
      'Modular Compact HUD Customizer: 3 quick presets (Minimal, Coach + Opp, Full-Lite) + 6 independent element chips',
      'Independently show/hide Opp Attacks, My Attacks, 2-Line Coach, 3x3 Matrix, Move Pacing strip, and DVR/Action Bar',
      'Instant live WebView updates without restarting the overlay + synced across devices via Cloudflare D1 Vault Sync',
      'CMP-Tie 1-Frame Post-Charge HP Commit Fix ensuring accurate opponent HP during immediate CMP Attack incoming! prompts',
      'Pruned post-battle DVR timeline events and streamlined Vault Password web/PWA authentication'
    ]
  },
  {
    version: 'v7.31',
    codename: 'Cloudflare D1 Multi-Device Vault Sync & Global Meta Analytics',
    date: 'Nov 2026',
    summary: 'Zero-GitHub multi-device cloud delta synchronization on Cloudflare D1 for Battle Logs, Team Presets, and App Settings with passwordless initial migration, salted PBKDF2 Vault Password security, and structured SQL meta analytics.',
    icon: '☁️',
    accentColor: '#38BDF8',
    highlights: [
      'Cloudflare D1 Delta Sync (/v1/sync/vault) replacing GitHub Gist/Repo sync with zero GitHub token required',
      'Seamless passwordless initial vault migration + in-app prompt to lock vault with a PBKDF2-SHA256 password',
      'Hardware Keystore AES-256-GCM session token protection across Android and Web Simulator',
      'Incremental cursor-based row sync staying well inside Cloudflare Free Tier limits (0 KV sync writes)',
      'Structured D1 battle_logs columns powering future userbase-wide league & ELO meta analytics'
    ]
  },
  {
    version: 'v7.30',
    codename: 'Log-Only Tournament Stealth Mode & 2-State HUD Emblem Redesign',
    date: 'Nov 2026',
    summary: 'Tournament-compliant Log-Only Stealth Mode for official Play! Pokémon and Show 6 play with 100% invisible HUD and silenced haptics, seamless headless background DVR and auto-logging, simplified 2-state HUD emblem toggle, and 1-tap post-battle Battle Log navigation.',
    icon: '🔕',
    accentColor: '#10B981',
    highlights: [
      'Log-Only Stealth Mode for official Play! Pokémon & Show 6 tournament compliance',
      '100% invisible overlay (View.GONE) and zero haptic vibrations or alerts during live play',
      'Headless background vision, pixel HP/energy tracking, and hardware H.264 DVR + _deep_trace.jsonl',
      'Redesigned HUD Emblem: Single-tap strictly alternates Full HUD ↔ Compact HUD; 2.0s hold toggles Log-Only Stealth Mode',
      'Post-Battle Summary 1-Tap "📊 Battle Log" button to stop overlay and open battle history'
    ]
  },
  {
    version: 'v7.20 – v7.29',
    codename: 'Dual-Source Precision, Hands-Free DVR & Issue Flagging/Unflagging',
    date: 'Nov 2026',
    summary: 'Hands-free auto-start battle DVR on intro countdown across all tiers, 1-tap issue report flagging & unflagging across App/Vault/Web, symmetric dual-source energy auditing, and swap-and-throw pre-floor energy restoration.',
    icon: '⚡',
    accentColor: '#2DD4BF',
    highlights: [
      'Auto-Start Battle DVR (Hands-Free on "3... 2... 1... BATTLE!" countdown for all tiers)',
      '1-Tap Issue Flagging & Unflagging across Android App, Cloud DVR Vault, and Web Replay Theater',
      'Dual-Source Energy Tracking (E_meter vs. E_hp) with asymmetric shield-call promo',
      'Swap-and-Immediate-Throw rollback restoring true pre-cutscene energy',
      'Dynamic over-the-air daily battle survey question pool & AI settings sync',
    ]
  },
  {
    version: 'v7.00 – v7.14',
    codename: 'Cloud DVR Replay Vault & 4-Tier Community Architecture',
    date: 'Nov 2026',
    summary: 'Cloudflare R2 synchronized web replay theater, 30 FPS smooth hardware H.264 DVR encoding, and fair community pricing with permanent Alumni perks.',
    icon: '☁️',
    accentColor: '#38BDF8',
    highlights: [
      'Cloud R2 Replay Vault (/vault & /watch/:shareId) with synchronized 50% HUD player',
      'Hardware H.264 AVC zero-overhead encoder (15 FPS saver / 30 FPS smooth)',
      'Community-First pricing ($2 Supporter, $3–$6 Pro, $5–$10 VIP) with Alumni unlock',
      'Multi-League Mega/Master floating HP-bar tracking geometry',
    ]
  },
  {
    version: 'v6.00 – v6.51',
    codename: '4-Pillar AI Tactical Coach & Super Mega Plus Moves',
    date: 'Early Nov 2026',
    summary: 'Ultra-compact 2-line in-game tactical recommendations, synchronized cadence haptics, and complete BF / Show 6 mode support.',
    icon: '🧠',
    accentColor: '#A78BFA',
    highlights: [
      '4-Pillar AI Coach: Backline predictions, lead alignment risk & turn warnings',
      'Synchronized haptics engine (single pulse on switch clock, double pulse on imminent move)',
      'Lead-Loss Recovery Rate & Safe-Swap MVP post-battle analytics',
      'Super Mega Plus Move (Lv1..Lv4) asymmetric scaling & 9-shield matrix integration',
    ]
  },
  {
    version: 'v4.00 – v5.13',
    codename: 'Shield Decision Overlay & BF Show 6',
    date: 'Late Oct 2026',
    summary: 'Cutscene-gated "Attack incoming!" instant shield math, Show 6 tournament roster drafting, and 100E ceiling step latching.',
    icon: '🛡️',
    accentColor: '#F59E0B',
    highlights: [
      '🛡️ "Attack Incoming!" instant shield/tank calculator during swipe minigames',
      'Show 6 Mode with AI suggestions, pick-3 matrix, and saved opponent rosters',
      'Sub-50E multi-round energy tracking up to 100E ceiling latch',
      'Active battle OCR throttling with high-frequency 100ms pixel HP loop',
    ]
  },
  {
    version: 'v2.00 – v3.99',
    codename: 'Asymmetric 9-Shield Matrix, BMF & Real-Time Pixel Scanner',
    date: 'Mid Oct 2026',
    summary: 'Breakthrough 9-shield combat matrix (0v0 to 2v2), Blind Matchup Favorability (BMF), Dynamic Execution WAE, and low-latency floating HP scanner.',
    icon: '📊',
    accentColor: '#10B981',
    highlights: [
      'Full 9-Shield Matrix evaluating (s_user, s_opp) across all shield states',
      'Objective skill metrics: BMF (matchup luck) vs. WAE (turn execution skill)',
      'Zero-lag horizontal row-lock pixel HP scanner with monotonic clamp',
      'Multi-Device GitHub Gist cloud delta sync for teams and battle logs',
    ]
  },
  {
    version: 'v1.00 – v1.30',
    codename: 'Genesis: Floating PvP HUD & Live PvPoke Engine',
    date: 'Early Oct 2026',
    summary: 'The original lightweight Android floating overlay with real-time PvPoke battle ratings, 3x3 matchup table, and team manager.',
    icon: '🚀',
    accentColor: '#94A3B8',
    highlights: [
      'Android floating overlay (TYPE_APPLICATION_OVERLAY) over Pokémon GO',
      'Live PvPoke combat math and dynamic rankings sync',
      '3x3 matrix showing type matchups and damage percentages',
      'One-tap team builder with Great, Ultra, and Master League presets',
    ]
  }
];

export const ACTIVE_ROADMAP_ITEMS: RoadmapItem[] = [
  {
    id: 'dual-screen-telemetry',
    title: 'Real-Time Dual-Screen Telemetry Streaming',
    badge: 'COACH & STREAMER',
    status: 'Researching',
    statusColor: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    category: 'Networking & Web',
    icon: '📡',
    description: 'Stream live combat telemetry (HP, turns, energy, 9-shield matrix) to a companion laptop, second phone, or OBS browser source over ultra-low latency local LAN WebSocket.',
    keyGoals: [
      'Zero-clutter primary mobile screen while companion laptop displays full HUD',
      'Real-time practice partner & coach spectator view with live turn clocks',
      'Streamer OBS browser dock integration without covering phone display'
    ]
  },
  {
    id: 'dual-device-calibration-lab',
    title: 'Dual-Device Symmetrical Practice Lab (Ground-Truth Energy Calibration)',
    badge: 'LAB & CALIBRATION',
    status: 'In Design',
    statusColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    category: 'Lab & Diagnostics',
    icon: '🧪',
    description: 'Sync two test accounts in direct friend battles to cross-validate Phone A tracked opponent energy against Phone B actual player meter, refining millisecond turn pacing and snuck fast-move attribution.',
    keyGoals: [
      'Paired QR / 4-digit calibration room linking two testing devices simultaneously',
      'Frame-by-frame ground truth comparison: Tracked Opponent E vs. Actual User E',
      'Automated delta reporting for snuck moves, catch-up latency, and debounce tuning'
    ]
  }
];
