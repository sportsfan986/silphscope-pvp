package com.gbl.overlay

import android.app.AlertDialog
import android.content.SharedPreferences
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.lifecycle.lifecycleScope
import com.gbl.overlay.OverlayService.TeamMember
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

/**
 * Android 1:1 UI parity for Micro-Meta Shift Radar, Season Transition Triage,
 * Nemesis Adapter, Pre-Lock Slot Impact Advisor, and 2-Stage Top-10 Core Completer.
 */
object MicroMetaCompleterUi {

    private val WINDOW_OPTIONS: List<MicroMetaCompleterEngine.RadarWindowHours> = listOf(
        MicroMetaCompleterEngine.RadarWindowHours.H24,
        MicroMetaCompleterEngine.RadarWindowHours.H72
    )

    private val NEMESIS_DAYS_OPTIONS: List<MicroMetaCompleterEngine.NemesisWindowDays> = listOf(
        MicroMetaCompleterEngine.NemesisWindowDays.D7,
        MicroMetaCompleterEngine.NemesisWindowDays.D14
    )

    fun showCompleterDialog(
        activity: MainActivity,
        theme: AppThemePalette,
        prefs: SharedPreferences,
        initialLeague: String,
        availableLeagues: List<String>,
        sourcePreset: TeamPreset?,
        allLogs: List<BattleLogEntry>,
        seasonBounds: MicroMetaCompleterEngine.MicroMetaSeasonBounds,
        currentSeasonName: String,
        builtRoster: List<BuiltPokemonEntry>,
        currentUserElo: Int?,
        isProOrVip: Boolean,
        initialMode: MicroMetaCompleterEngine.TargetMetaLensMode = MicroMetaCompleterEngine.TargetMetaLensMode.MICRO_SHIFT,
        initialWindowHours: MicroMetaCompleterEngine.RadarWindowHours = MicroMetaCompleterEngine.RadarWindowHours.H72,
        initialNemesisWindowDays: MicroMetaCompleterEngine.NemesisWindowDays = MicroMetaCompleterEngine.NemesisWindowDays.D14,
        initialNemesisNames: List<String> = emptyList(),
        initialTransitionMode: Boolean? = null,
        contrastingInk: (Int) -> Int,
        attachAutocomplete: (AutoCompleteTextView, () -> String, (String) -> Unit) -> Unit,
        onOpenMembership: () -> Unit,
        onInspectInIvLab: (speciesName: String, league: String) -> Unit,
        onApplyUpdate: (
            action: String,
            sourcePreset: TeamPreset?,
            newLeague: String,
            orderedMembers: List<TeamMember>,
            archetype: String,
            archiveSourcePreset: Boolean,
            customName: String?
        ) -> Unit
    ) {
        val density = activity.resources.displayMetrics.density
        val leaguePool = availableLeagues.ifEmpty { listOf("GREAT LEAGUE", "ULTRA LEAGUE", "MASTER LEAGUE") }
        var currentLeague = OverlayService.normalizeLeagueKeyStatic(initialLeague).ifBlank { leaguePool.first() }
        var currentMode = initialMode
        var windowHours = initialWindowHours
        var nemesisWindowDays = initialNemesisWindowDays
        var nemesisFocusPct = 65
        var transitionOverride: Boolean? = initialTransitionMode
        val manualNemeses = ArrayList<String>().apply {
            initialNemesisNames.take(3).forEach { add(it) }
        }
        var ownedOnly = false
        var customPairMode = sourcePreset == null || sourcePreset.pokemon.size < 2
        val customPairNames = mutableListOf(
            sourcePreset?.pokemon?.getOrNull(0)?.name.orEmpty(),
            sourcePreset?.pokemon?.getOrNull(1)?.name.orEmpty()
        )
        val lockedSlotIndices = linkedSetOf(0, 1)
        var userTouchedLocks = false

        val hasPriorSeasonLogs = if (sourcePreset != null) {
            allLogs.any { b ->
                val matches = b.presetId == sourcePreset.id || (
                    b.presetId.isBlank() &&
                        b.userPokemon.size >= 3 &&
                        sourcePreset.pokemon.size >= 3 &&
                        b.userPokemon.take(3).zip(sourcePreset.pokemon.take(3)).all { (a, m) ->
                            a.equals(m.name, ignoreCase = true)
                        }
                    )
                matches && b.timestampMs in 1L until seasonBounds.startMs
            }
        } else {
            false
        }
        var archiveSourceOnFork = hasPriorSeasonLogs || (sourcePreset != null && !sourcePreset.isArchived)

        val engineLogs: List<MicroMetaCompleterEngine.MicroMetaBattleLogInput> = allLogs.map { b ->
            MicroMetaCompleterEngine.MicroMetaBattleLogInput(
                id = b.id,
                timestampMs = b.timestampMs,
                league = b.league,
                result = b.result,
                leadMatchup = b.leadMatchup,
                opponents = b.opponents,
                userPokemon = b.userPokemon,
                bmfScore = b.bmfScore,
                userElo = b.userElo,
                presetId = b.presetId
            )
        }
        val gblSnaps = GoBattleLogImporter.getActiveSnapshotsMap()

        fun sourceMembersForLeague(lg: String): List<TeamMember> {
            return sourcePreset?.pokemon?.take(3)?.map { sl ->
                OverlayService.resolveEffectiveTeamMemberForLeagueStatic(
                    TeamMember(
                        name = sl.name,
                        cp = sl.cp,
                        fastMove = sl.fastMove,
                        chargedMove1 = sl.chargedMove1,
                        chargedMove2 = sl.chargedMove2,
                        ivs = sl.ivs,
                        plusMoveLevel = sl.plusMoveLevel,
                        isBestBuddy = sl.isBestBuddy,
                        builtPokemonId = sl.builtPokemonId,
                        megaFormName = sl.megaFormName
                    ),
                    lg
                )
            } ?: emptyList()
        }

        val rootScroll = ScrollView(activity).apply {
            setBackgroundColor(theme.bgColor)
        }
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (12 * density).toInt()
            setPadding(pad, pad, pad, pad)
        }
        rootScroll.addView(root)

        val dialog = AlertDialog.Builder(activity)
            .setView(rootScroll)
            .setNegativeButton("Close", null)
            .create()

        // Title Row
        val headerRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (8 * density).toInt()
            }
        }
        val titleTv = TextView(activity).apply {
            text = "🧩 Micro-Meta Shift, Transition & Core Completer" +
                if (sourcePreset != null) "\nTeam: ${sourcePreset.name}" else ""
            setTextColor(theme.primaryTextColor)
            textSize = 13.5f
            setTypeface(null, Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        headerRow.addView(titleTv)
        root.addView(headerRow)

        if (!isProOrVip) {
            val proGateCard = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                background = GradientDrawable().apply {
                    cornerRadius = 8f * density
                    setColor(0x336D28D9)
                    setStroke((1 * density).toInt().coerceAtLeast(1), 0xFF8B5CF6.toInt())
                }
                val p = (10 * density).toInt()
                setPadding(p, p, p, p)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = (8 * density).toInt()
                }
            }
            proGateCard.addView(TextView(activity).apply {
                text = "🔒 Legend Pro / VIP Feature — Unlock Full Pre-Lock Slot Advisor, 24h/72h Radar & Top-10 Core Completer"
                setTextColor(0xFFEDE9FE.toInt())
                textSize = 11f
                setTypeface(null, Typeface.BOLD)
            })
            proGateCard.addView(Button(activity).apply {
                text = "🏆 Upgrade to Legend Pro ($3 Intro / $6 Season)"
                textSize = 10.5f
                isAllCaps = false
                backgroundTintList = ColorStateList.valueOf(0xFF7C3AED.toInt())
                setTextColor(0xFFFFFFFF.toInt())
                setOnClickListener {
                    dialog.dismiss()
                    onOpenMembership()
                }
            })
            root.addView(proGateCard)
            dialog.show()
            return
        }

        // League Spinner + Mode Lens Chips
        val leagueDisplayList = leaguePool.map { OverlayService.formatLeagueDisplayLabelStatic(it) }
        val spinnerLeague = Spinner(activity).apply {
            adapter = ArrayAdapter(activity, android.R.layout.simple_spinner_dropdown_item, leagueDisplayList)
            val initIdx = leaguePool.indexOfFirst { it.equals(currentLeague, ignoreCase = true) }.coerceAtLeast(0)
            setSelection(initIdx, false)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        root.addView(spinnerLeague)

        val modeRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        root.addView(modeRow)

        val controlsRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        root.addView(controlsRow)

        val nemesisSection = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                cornerRadius = 8f * density
                setColor(0xFF1E1B4B.toInt())
                setStroke((1 * density).toInt().coerceAtLeast(1), 0x55F43F5E)
            }
            val p = (8 * density).toInt()
            setPadding(p, p, p, p)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (8 * density).toInt()
            }
        }
        root.addView(nemesisSection)

        val statusTv = TextView(activity).apply {
            text = "⏳ Computing target meta & slot impact..."
            setTextColor(theme.secondaryTextColor)
            textSize = 10.5f
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = (6 * density).toInt()
            }
        }
        root.addView(statusTv)

        val dynamicBody = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
        }
        root.addView(dynamicBody)

        var simJob: Job? = null

        fun makeChipBtn(label: String, selected: Boolean, accentHex: Int = theme.buttonAccentColor, onClick: () -> Unit): Button {
            return Button(activity).apply {
                text = label
                textSize = 9.5f
                isAllCaps = false
                minHeight = 0
                minimumHeight = 0
                minWidth = 0
                minimumWidth = 0
                setPadding((8 * density).toInt(), (4 * density).toInt(), (8 * density).toInt(), (4 * density).toInt())
                backgroundTintList = ColorStateList.valueOf(if (selected) accentHex else theme.elevatedColor)
                setTextColor(if (selected) contrastingInk(accentHex) else theme.secondaryTextColor)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = (5 * density).toInt()
                }
                setOnClickListener { onClick() }
            }
        }

        fun runRefresh() {
            simJob?.cancel()
            statusTv.text = "⏳ Running Empirical Bayes Radar & 8×3 + Level 2B Top-10 Completer..."

            // Rebuild mode & control bars immediately
            modeRow.removeAllViews()
            val modes: List<Pair<MicroMetaCompleterEngine.TargetMetaLensMode, String>> = listOf(
                MicroMetaCompleterEngine.TargetMetaLensMode.SEASON_4TIER to "🌐 4-Tier Season",
                MicroMetaCompleterEngine.TargetMetaLensMode.MICRO_SHIFT to "🔥 ${windowHours.hours}h Shift",
                MicroMetaCompleterEngine.TargetMetaLensMode.NEMESIS to "😈 Nemesis"
            )
            for ((m, lbl) in modes) {
                modeRow.addView(makeChipBtn(lbl, currentMode == m, 0xFF7C3AED.toInt()) {
                    if (currentMode != m) {
                        currentMode = m
                        runRefresh()
                    }
                })
            }

            controlsRow.removeAllViews()
            for (wh in WINDOW_OPTIONS) {
                controlsRow.addView(makeChipBtn("${wh.hours}h", windowHours == wh, 0xFFEA580C.toInt()) {
                    if (windowHours != wh) {
                        windowHours = wh
                        runRefresh()
                    }
                })
            }
            val transActive = transitionOverride ?: ((System.currentTimeMillis() - seasonBounds.startMs) < 14L * 86_400_000L)
            controlsRow.addView(makeChipBtn(if (transActive) "🌱 Transition ON" else "🌱 Transition", transActive, 0xFF059669.toInt()) {
                transitionOverride = !transActive
                runRefresh()
            })

            simJob = activity.lifecycleScope.launch(Dispatchers.Default) {
                val nowMs = System.currentTimeMillis()
                val crowdSnap = OverlayService.loadCrowdEloMetaForLeagueStatic(prefs, currentLeague, currentUserElo)
                val radar = MicroMetaCompleterEngine.computeMicroMetaShiftRadar(
                    league = currentLeague,
                    seasonBounds = seasonBounds,
                    battleLogs = engineLogs,
                    windowHours = windowHours,
                    transitionModeOverride = transitionOverride,
                    crowdSnapshot = crowdSnap,
                    gblSnapshotsMap = gblSnaps,
                    userElo = currentUserElo,
                    nowMs = nowMs
                )
                val nemProf = MicroMetaCompleterEngine.detectSeasonNemesisProfile(
                    league = currentLeague,
                    seasonBounds = seasonBounds,
                    battleLogs = engineLogs,
                    windowDays = nemesisWindowDays,
                    nowMs = nowMs
                )
                val targetLens = MicroMetaCompleterEngine.buildTargetMetaLens(
                    league = currentLeague,
                    mode = currentMode,
                    seasonBounds = seasonBounds,
                    battleLogs = engineLogs,
                    windowHours = windowHours,
                    nemesisWindowDays = nemesisWindowDays,
                    nemesisFocusPct = nemesisFocusPct,
                    manualNemesisNames = manualNemeses,
                    transitionModeOverride = transitionOverride,
                    crowdSnapshot = crowdSnap,
                    gblSnapshotsMap = gblSnaps,
                    userElo = currentUserElo,
                    nowMs = nowMs
                )

                val srcMembers = sourceMembersForLeague(currentLeague)
                val preLock = if (!customPairMode && srcMembers.size >= 3) {
                    MicroMetaCompleterEngine.evaluatePreLockSlotImpacts(srcMembers, currentLeague, targetLens)
                } else null

                if (!userTouchedLocks && preLock != null && preLock.recommendedKeepIndices.size >= 2) {
                    lockedSlotIndices.clear()
                    lockedSlotIndices.addAll(preLock.recommendedKeepIndices.take(2))
                }

                val lockedMembers = if (!customPairMode && srcMembers.size >= 3) {
                    lockedSlotIndices.sorted().take(2).mapNotNull { srcMembers.getOrNull(it) }
                } else {
                    customPairNames.mapNotNull { raw ->
                        val clean = raw.trim()
                        if (clean.isEmpty()) return@mapNotNull null
                        val rec = OverlayService.resolveRecommendedMovesForSpecies(clean, currentLeague)
                        OverlayService.resolveEffectiveTeamMemberForLeagueStatic(
                            TeamMember(
                                name = rec?.name ?: clean,
                                cp = rec?.defaultCp ?: 1500,
                                fastMove = rec?.defaultFastMove.orEmpty(),
                                chargedMove1 = rec?.chargedMove1.orEmpty(),
                                chargedMove2 = rec?.chargedMove2.orEmpty(),
                                ivs = OverlayService.formatDefaultIvsForLeague(rec, currentLeague)
                            ),
                            currentLeague
                        )
                    }.take(2)
                }

                val completerResult = if (isProOrVip && lockedMembers.isNotEmpty()) {
                    MicroMetaCompleterEngine.completeCoreTop10(
                        lockedMembers = lockedMembers,
                        league = currentLeague,
                        targetLens = targetLens,
                        ownedOnly = ownedOnly,
                        builtRoster = builtRoster,
                        battleLogs = engineLogs,
                        activeUserElo = currentUserElo,
                        baselineTeam = if (srcMembers.size >= 3) srcMembers else null,
                        prefs = prefs
                    )
                } else null

                withContext(Dispatchers.Main) {
                    if (!dialog.isShowing) return@withContext
                    val confLabel = when (radar.signalConfidence) {
                        MicroMetaCompleterEngine.RadarSignalConfidence.HIGH_SIGNAL -> "High Signal (N_eff=${radar.nEffTotal.roundToInt()})"
                        MicroMetaCompleterEngine.RadarSignalConfidence.EARLY_ROTATION -> "Early Rotation (N_eff=${radar.nEffTotal.roundToInt()})"
                        MicroMetaCompleterEngine.RadarSignalConfidence.PRIOR_ANCHORED -> "Prior-Anchored (N_eff=${radar.nEffTotal.roundToInt()})"
                    }
                    statusTv.text = "${targetLens.label} • $confLabel • Season-Clamped (${radar.seasonAgeDays.roundToInt()}d)"

                    // Render Nemesis section when active
                    nemesisSection.removeAllViews()
                    if (currentMode == MicroMetaCompleterEngine.TargetMetaLensMode.NEMESIS) {
                        nemesisSection.visibility = View.VISIBLE
                        val topRow = LinearLayout(activity).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                        }
                        topRow.addView(TextView(activity).apply {
                            text = "😈 Nemesis Target Focus: $nemesisFocusPct% Nemesis / ${100 - nemesisFocusPct}% Season Meta"
                            setTextColor(0xFFFDA4AF.toInt())
                            textSize = 10.5f
                            setTypeface(null, Typeface.BOLD)
                            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                        })
                        for (wd in NEMESIS_DAYS_OPTIONS) {
                            topRow.addView(makeChipBtn("${wd.days}d", nemesisWindowDays == wd, 0xFFE11D48.toInt()) {
                                if (nemesisWindowDays != wd) {
                                    nemesisWindowDays = wd
                                    runRefresh()
                                }
                            })
                        }
                        nemesisSection.addView(topRow)

                        val seek = SeekBar(activity).apply {
                            max = 50
                            progress = (nemesisFocusPct - 50).coerceIn(0, 50)
                            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                                override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                                    if (fromUser) nemesisFocusPct = 50 + p
                                }
                                override fun onStartTrackingTouch(sb: SeekBar?) {}
                                override fun onStopTrackingTouch(sb: SeekBar?) {
                                    runRefresh()
                                }
                            })
                        }
                        nemesisSection.addView(seek)

                        val autoRow = LinearLayout(activity).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                        }
                        for (nt in nemProf.topNemesisThreats.take(3)) {
                            val active = manualNemeses.any { it.equals(nt.name, ignoreCase = true) }
                            autoRow.addView(makeChipBtn("+ ${nt.name} (${nt.wins}-${nt.losses})", active, 0xFFE11D48.toInt()) {
                                if (active) {
                                    manualNemeses.removeAll { it.equals(nt.name, ignoreCase = true) }
                                } else if (manualNemeses.size < 3) {
                                    manualNemeses.add(nt.name)
                                }
                                runRefresh()
                            })
                        }
                        nemesisSection.addView(autoRow)

                        val pickerRow = LinearLayout(activity).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                            setPadding(0, (4 * density).toInt(), 0, 0)
                        }
                        val autoNemInput = AutoCompleteTextView(activity).apply {
                            hint = "Add manual Nemesis (max 3)..."
                            setTextColor(theme.primaryTextColor)
                            setHintTextColor(theme.secondaryTextColor)
                            textSize = 11f
                            threshold = 1
                            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                        }
                        attachAutocomplete(autoNemInput, { currentLeague }) { picked ->
                            if (manualNemeses.none { it.equals(picked, ignoreCase = true) } && manualNemeses.size < 3) {
                                manualNemeses.add(picked)
                                runRefresh()
                            }
                        }
                        pickerRow.addView(autoNemInput)
                        if (manualNemeses.isNotEmpty()) {
                            pickerRow.addView(makeChipBtn("Clear (${manualNemeses.size})", false) {
                                manualNemeses.clear()
                                runRefresh()
                            })
                        }
                        nemesisSection.addView(pickerRow)
                    } else {
                        nemesisSection.visibility = View.GONE
                    }

                    dynamicBody.removeAllViews()

                    // Custom 1-2 Mode Toggle when editing a saved preset or always
                    if (sourcePreset != null && srcMembers.size >= 3) {
                        val switchPair = Switch(activity).apply {
                            text = if (customPairMode) "Mode: Pick Any 1–2 Pokémon" else "Mode: Saved Team Pre-Lock Advisor"
                            isChecked = customPairMode
                            setTextColor(theme.primaryTextColor)
                            textSize = 10.5f
                            setOnCheckedChangeListener { _, checked ->
                                customPairMode = checked
                                runRefresh()
                            }
                        }
                        dynamicBody.addView(switchPair)
                    }

                    if (!customPairMode && preLock != null) {
                        // Pre-Lock Triage & 0-Dust Banner
                        val triageTxt = when (preLock.triageStatus) {
                            MicroMetaCompleterEngine.CarryoverTriageStatus.READY -> "✅ Carryover Triage: READY for ${currentMode.name}"
                            MicroMetaCompleterEngine.CarryoverTriageStatus.TWEAK_SLOT_OR_MOVE -> "⚠️ Carryover Triage: TWEAK SLOT OR MOVE"
                            MicroMetaCompleterEngine.CarryoverTriageStatus.REBALANCE_HIT -> "🚨 Carryover Triage: REBALANCE HIT"
                        }
                        dynamicBody.addView(TextView(activity).apply {
                            text = "$triageTxt (Tap 2 slots below to Keep & Complete 3rd):"
                            setTextColor(0xFF7DD3FC.toInt())
                            textSize = 10.5f
                            setTypeface(null, Typeface.BOLD)
                            setPadding(0, (4 * density).toInt(), 0, (4 * density).toInt())
                        })

                        preLock.zeroDustQuickFix?.let { qf ->
                            val qfCard = LinearLayout(activity).apply {
                                orientation = LinearLayout.HORIZONTAL
                                gravity = Gravity.CENTER_VERTICAL
                                background = GradientDrawable().apply {
                                    cornerRadius = 8f * density
                                    setColor(0x33059669)
                                    setStroke((1 * density).toInt().coerceAtLeast(1), 0xFF10B981.toInt())
                                }
                                val p = (8 * density).toInt()
                                setPadding(p, p, p, p)
                                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                                    bottomMargin = (6 * density).toInt()
                                }
                            }
                            qfCard.addView(TextView(activity).apply {
                                text = "⚡ 0-Dust Quick Fix: ${qf.title}\n${qf.detail}"
                                setTextColor(0xFFD1FAE5.toInt())
                                textSize = 10f
                                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                            })
                            qfCard.addView(makeChipBtn("Apply 0-Dust", true, 0xFF059669.toInt()) {
                                dialog.dismiss()
                                val useFork = sourcePreset != null && hasPriorSeasonLogs
                                onApplyUpdate(
                                    if (useFork) "FORK_NEW_SEASON" else "UPDATE_IN_PLACE",
                                    sourcePreset,
                                    currentLeague,
                                    qf.proposedMembers,
                                    sourcePreset?.archetype ?: "ABC",
                                    if (useFork) archiveSourceOnFork else false,
                                    if (useFork && sourcePreset != null) "${sourcePreset.name} ($currentSeasonName)" else null
                                )
                            })
                            dynamicBody.addView(qfCard)
                        }

                        for (sl in preLock.slots) {
                            val isLocked = sl.slotIndex in lockedSlotIndices
                            val card = LinearLayout(activity).apply {
                                orientation = LinearLayout.HORIZONTAL
                                gravity = Gravity.CENTER_VERTICAL
                                background = GradientDrawable().apply {
                                    cornerRadius = 8f * density
                                    setColor(
                                        when {
                                            sl.isMostImpacted -> 0x33E11D48
                                            isLocked -> 0x33059669
                                            else -> theme.innerCardColor
                                        }
                                    )
                                    setStroke(
                                        (1.2f * density).toInt().coerceAtLeast(1),
                                        when {
                                            sl.isMostImpacted -> 0xFFF43F5E.toInt()
                                            isLocked -> 0xFF10B981.toInt()
                                            else -> theme.elevatedColor
                                        }
                                    )
                                }
                                val p = (8 * density).toInt()
                                setPadding(p, p, p, p)
                                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                                    bottomMargin = (4 * density).toInt()
                                }
                                setOnClickListener {
                                    userTouchedLocks = true
                                    if (sl.slotIndex in lockedSlotIndices && lockedSlotIndices.size > 1) {
                                        lockedSlotIndices.remove(sl.slotIndex)
                                    } else if (sl.slotIndex !in lockedSlotIndices) {
                                        if (lockedSlotIndices.size >= 2) {
                                            lockedSlotIndices.remove(lockedSlotIndices.first())
                                        }
                                        lockedSlotIndices.add(sl.slotIndex)
                                    }
                                    runRefresh()
                                }
                            }
                            card.addView(PokemonSpriteLoader.createSpriteView(activity, sl.member.name, 26))
                            val deltaStr = if (sl.deltaRoleBr >= 0) "+${sl.deltaRoleBr}" else "${sl.deltaRoleBr}"
                            val dragStr = if (sl.topDragThreats.isNotEmpty()) {
                                "\nDrags: ${sl.topDragThreats.joinToString(", ") { "${it.opponent} (${it.roleBr})" }}"
                            } else ""
                            card.addView(TextView(activity).apply {
                                val tag = when {
                                    sl.isMostImpacted -> "🚨 MOST IMPACTED"
                                    isLocked -> "🔒 KEEP"
                                    else -> "REPLACE"
                                }
                                text = "[${sl.roleLabel}] ${sl.member.name} • $tag\nTarget BR ${sl.targetRoleBr} (${deltaStr} vs base)$dragStr"
                                setTextColor(theme.primaryTextColor)
                                textSize = 10f
                                setPadding((6 * density).toInt(), 0, 0, 0)
                                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                            })
                            dynamicBody.addView(card)
                        }
                    } else {
                        // Custom 1-2 Picker
                        for (slotIdx in 0..1) {
                            val rowPick = LinearLayout(activity).apply {
                                orientation = LinearLayout.HORIZONTAL
                                gravity = Gravity.CENTER_VERTICAL
                                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                                    bottomMargin = (4 * density).toInt()
                                }
                            }
                            val ac = AutoCompleteTextView(activity).apply {
                                hint = if (slotIdx == 0) "Pick Core #1 Pokémon (Required)..." else "Pick Core #2 Pokémon (Optional)..."
                                setText(customPairNames[slotIdx])
                                setTextColor(theme.primaryTextColor)
                                setHintTextColor(theme.secondaryTextColor)
                                textSize = 11f
                                threshold = 1
                                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                            }
                            attachAutocomplete(ac, { currentLeague }) { picked ->
                                customPairNames[slotIdx] = picked
                                runRefresh()
                            }
                            rowPick.addView(ac)
                            if (customPairNames[slotIdx].isNotBlank()) {
                                rowPick.addView(makeChipBtn("✕", false) {
                                    customPairNames[slotIdx] = ""
                                    runRefresh()
                                })
                            }
                            dynamicBody.addView(rowPick)
                        }
                    }

                    // Owned Only Toggle
                    val ownedSwitch = Switch(activity).apply {
                        text = "📦 Owned Only (${builtRoster.size} Built in IV Lab)"
                        isChecked = ownedOnly
                        setTextColor(theme.primaryTextColor)
                        textSize = 10.5f
                        setOnCheckedChangeListener { _, checked ->
                            ownedOnly = checked
                            runRefresh()
                        }
                    }
                    dynamicBody.addView(ownedSwitch)

                    // Top-10 Options
                    if (completerResult != null) {
                        val baselineSummary = if (completerResult.baselineCoreBr != null && completerResult.baselineSimEv != null) {
                            "Baseline Core BR ${completerResult.baselineCoreBr} · Sim EV ${completerResult.baselineSimEv} · "
                        } else ""
                        dynamicBody.addView(TextView(activity).apply {
                            text = "🏆 Top ${completerResult.options.size} Core Completer Partners ($baselineSummary${completerResult.elapsedMs}ms)"
                            setTextColor(0xFF34D399.toInt())
                            textSize = 11f
                            setTypeface(null, Typeface.BOLD)
                            setPadding(0, (4 * density).toInt(), 0, (4 * density).toInt())
                        })

                        var cbArchive: CheckBox? = null
                        if (sourcePreset != null && hasPriorSeasonLogs) {
                            cbArchive = CheckBox(activity).apply {
                                text = "📦 Archive prior-season version on Fork (${sourcePreset.name})"
                                isChecked = archiveSourceOnFork
                                setTextColor(0xFFFDE68A.toInt())
                                textSize = 10f
                                setOnCheckedChangeListener { _, chk -> archiveSourceOnFork = chk }
                            }
                            dynamicBody.addView(cbArchive)
                        }

                        if (completerResult.options.isEmpty()) {
                            dynamicBody.addView(TextView(activity).apply {
                                text = if (ownedOnly) {
                                    "No Built Pokémon in your IV Lab roster fit this remaining slot for ${OverlayService.formatLeagueDisplayLabelStatic(currentLeague)}."
                                } else {
                                    "Lock at least 1 Pokémon above to synthesize the Top 10 best 3rd partners."
                                }
                                setTextColor(theme.secondaryTextColor)
                                textSize = 10.5f
                            })
                        }

                        completerResult.options.forEachIndexed { idx, opt ->
                            val optCard = LinearLayout(activity).apply {
                                orientation = LinearLayout.VERTICAL
                                background = GradientDrawable().apply {
                                    cornerRadius = 8f * density
                                    setColor(theme.innerCardColor)
                                    setStroke((1 * density).toInt().coerceAtLeast(1), if (idx == 0) 0xFF10B981.toInt() else theme.elevatedColor)
                                }
                                val p = (8 * density).toInt()
                                setPadding(p, p, p, p)
                                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                                    bottomMargin = (6 * density).toInt()
                                }
                            }
                            val topLine = LinearLayout(activity).apply {
                                orientation = LinearLayout.HORIZONTAL
                                gravity = Gravity.CENTER_VERTICAL
                            }
                            topLine.addView(PokemonSpriteLoader.createSpriteView(activity, opt.addedMember.name, 26))
                            val dCoreStr = opt.deltaCoreBr?.let { if (it >= 0) " (+$it)" else " ($it)" }.orEmpty()
                            val dEvStr = opt.deltaSimEv?.let { if (it >= 0) " (+$it)" else " ($it)" }.orEmpty()
                            val badgeFlags = buildList {
                                add(opt.archetype)
                                if (opt.isOwned) add("📦 Built")
                                if (opt.isBestBuddy) add("🎀 BB")
                                if (opt.plusMoveName != null) add("⚡ Move+")
                            }.joinToString(" · ")
                            topLine.addView(TextView(activity).apply {
                                text = "#${idx + 1} ${opt.addedMember.name} [$badgeFlags]\n" +
                                    "Moves: ${opt.addedMember.fastMove} / ${opt.addedMember.chargedMove1} + ${opt.addedMember.chargedMove2}\n" +
                                    "Order: ${opt.orderedMembers.joinToString(" / ") { it.name }}\n" +
                                    "Core BR ${opt.coreBr}$dCoreStr · Sim EV ${opt.simEv}$dEvStr (${opt.simWinPct.roundToInt()}%)"
                                setTextColor(theme.primaryTextColor)
                                textSize = 10f
                                setPadding((6 * density).toInt(), 0, 0, 0)
                                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                            })
                            optCard.addView(topLine)

                            val btnBar = LinearLayout(activity).apply {
                                orientation = LinearLayout.HORIZONTAL
                                setPadding(0, (5 * density).toInt(), 0, 0)
                            }
                            if (sourcePreset != null) {
                                if (hasPriorSeasonLogs) {
                                    btnBar.addView(makeChipBtn("🌱 Fork ($currentSeasonName)", true, 0xFF059669.toInt()) {
                                        dialog.dismiss()
                                        onApplyUpdate(
                                            "FORK_NEW_SEASON",
                                            sourcePreset,
                                            currentLeague,
                                            opt.orderedMembers,
                                            opt.archetype,
                                            cbArchive?.isChecked ?: archiveSourceOnFork,
                                            "${sourcePreset.name} ($currentSeasonName)"
                                        )
                                    })
                                    btnBar.addView(makeChipBtn("🚀 Update", false, 0xFF0284C7.toInt()) {
                                        dialog.dismiss()
                                        onApplyUpdate("UPDATE_IN_PLACE", sourcePreset, currentLeague, opt.orderedMembers, opt.archetype, false, null)
                                    })
                                } else {
                                    btnBar.addView(makeChipBtn("🚀 Update Team", true, 0xFF059669.toInt()) {
                                        dialog.dismiss()
                                        onApplyUpdate("UPDATE_IN_PLACE", sourcePreset, currentLeague, opt.orderedMembers, opt.archetype, false, null)
                                    })
                                    btnBar.addView(makeChipBtn("➕ Save Copy", false, 0xFF0284C7.toInt()) {
                                        dialog.dismiss()
                                        onApplyUpdate("SAVE_COPY", sourcePreset, currentLeague, opt.orderedMembers, opt.archetype, false, null)
                                    })
                                }
                            } else {
                                btnBar.addView(makeChipBtn("➕ Save Team", true, 0xFF059669.toInt()) {
                                    dialog.dismiss()
                                    onApplyUpdate("SAVE_COPY", null, currentLeague, opt.orderedMembers, opt.archetype, false, null)
                                })
                            }
                            if (!opt.isOwned) {
                                btnBar.addView(makeChipBtn("⚖️ Check in IV Lab", false, 0xFF475569.toInt()) {
                                    dialog.dismiss()
                                    onInspectInIvLab(opt.addedMember.name, currentLeague)
                                })
                            }
                            optCard.addView(btnBar)
                            dynamicBody.addView(optCard)
                        }
                    } else if (!isProOrVip && lockedMembers.isNotEmpty()) {
                        Toast.makeText(activity, "Pre-Lock & Top-10 Core Completer unlocks in Legend Pro.", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }

        spinnerLeague.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                val chosen = leaguePool.getOrElse(position) { currentLeague }
                if (!chosen.equals(currentLeague, ignoreCase = true)) {
                    currentLeague = chosen
                    runRefresh()
                }
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        dialog.show()
        runRefresh()
    }
}
