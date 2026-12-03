import React from 'react';
import {
  LeagueType,
  TeamArchetype,
  MatchupTierThresholds,
  getSingleSlotBrTierInfo,
  getRecommendedMovesForPokemon,
  PokemonAutocompleteOption,
  getAvailableMegaFormsForSpecies,
  computeMegaFormCpFromBaseSlot,
  isMegaOrPrimalSpecies,
  stripMegaOrPrimalToBaseName,
  formatShortMegaVariantChipLabel,
  resolveMegaPlusMove,
  BuiltPokemonEntry,
  findMatchingBuiltPokemon,
  RoleUpgradeSuggestion,
  TeamRoleRecommendationsResult,
  AlternateMovesetSuggestion,
  TeamMovesetOptimizationResult,
  enforceReturnInSlot1,
  formatMoveNameWithLegacyMark,
  isReturnMove,
  buildShadowToggledMember,
  getShadowEligibilityForMember,
  isShadowPokemonName
} from '../data/gblData';
import { PokemonSprite } from './PokemonSprite';
import { MegaMetaText } from './MegaBadge';
import { IvTripletInput } from './IvTripletInput';
import { MoveAutocompleteInput } from './MoveAutocompleteInput';

export interface DraftTeamSlot {
  name: string;
  cp: number;
  ivs: string;
  fastMove: string;
  chargedMove1: string;
  chargedMove2: string;
  plusMoveLevel: number;
  isBestBuddy: boolean;
  builtPokemonId?: string;
  megaFormName?: string;
}

const SLOT_ACCENT_CLASSES: Record<
  1 | 2 | 3,
  {
    titleText: string;
    autoFillBtn: string;
    focusBorder: string;
    dropdownBorder: string;
    highlightBg: string;
    cpText: string;
    placeholder: string;
  }
> = {
  1: {
    titleText: 'text-sky-400',
    autoFillBtn: 'text-sky-400 hover:text-sky-300',
    focusBorder: 'focus:border-sky-400',
    dropdownBorder: 'border-sky-500/50',
    highlightBg: 'bg-sky-500/25',
    cpText: 'text-sky-400',
    placeholder: 'Type Pokémon (e.g. Giratina, Ninetales)'
  },
  2: {
    titleText: 'text-purple-400',
    autoFillBtn: 'text-purple-400 hover:text-purple-300',
    focusBorder: 'focus:border-purple-400',
    dropdownBorder: 'border-purple-500/50',
    highlightBg: 'bg-purple-500/25',
    cpText: 'text-purple-400',
    placeholder: 'Type Pokémon (e.g. Feraligatr, Marowak)'
  },
  3: {
    titleText: 'text-amber-400',
    autoFillBtn: 'text-amber-400 hover:text-amber-300',
    focusBorder: 'focus:border-amber-400',
    dropdownBorder: 'border-amber-500/50',
    highlightBg: 'bg-amber-500/25',
    cpText: 'text-amber-400',
    placeholder: 'Type Pokémon (e.g. Zacian, Weezing)'
  }
};

export interface TeamEditorSlotCardProps {
  slotIdx: 1 | 2 | 3;
  slot: DraftTeamSlot;
  league: LeagueType;
  archetype: TeamArchetype;
  slotBr: number;
  tierThresholds: MatchupTierThresholds;
  activeAutocompleteSlot: 1 | 2 | 3 | null;
  suggestions: PokemonAutocompleteOption[];
  autocompleteHighlightIdx: number;
  builtPokemonRoster: BuiltPokemonEntry[];
  builtSaveFlashSlot: string | null;
  modalRoleRecommendations: TeamRoleRecommendationsResult | null;
  modalMovesetRecommendations: TeamMovesetOptimizationResult | null;
  onUpdateSlot: (patch: Partial<DraftTeamSlot>, clearOtherSlotsMega?: boolean) => void;
  onSetActiveAutocompleteSlot: React.Dispatch<React.SetStateAction<1 | 2 | 3 | null>>;
  onSetAutocompleteHighlightIdx: React.Dispatch<React.SetStateAction<number>>;
  onAutoFillBlur: (name: string, ivs: string) => void;
  onSelectAutocompletePokemon: (opt: PokemonAutocompleteOption) => void;
  onPickBuiltSpecimen: (entry: BuiltPokemonEntry) => void;
  onSaveToBuilt: () => void;
  onApplyRoleUpgradeChip: (sug: RoleUpgradeSuggestion) => void;
  onApplyMovesetUpgradeChip: (sug: AlternateMovesetSuggestion) => void;
}

export const TeamEditorSlotCard: React.FC<TeamEditorSlotCardProps> = ({
  slotIdx,
  slot,
  league,
  archetype,
  slotBr,
  tierThresholds,
  activeAutocompleteSlot,
  suggestions,
  autocompleteHighlightIdx,
  builtPokemonRoster,
  builtSaveFlashSlot,
  modalRoleRecommendations,
  modalMovesetRecommendations,
  onUpdateSlot,
  onSetActiveAutocompleteSlot,
  onSetAutocompleteHighlightIdx,
  onAutoFillBlur,
  onSelectAutocompletePokemon,
  onPickBuiltSpecimen,
  onSaveToBuilt,
  onApplyRoleUpgradeChip,
  onApplyMovesetUpgradeChip
}) => {
  const accent = SLOT_ACCENT_CLASSES[slotIdx];

  const slotRoleLabel =
    slotIdx === 1
      ? archetype === 'ABB'
        ? 'Lead A'
        : archetype === 'DUO'
        ? 'Core 1 Lead'
        : 'Lead'
      : slotIdx === 2
      ? archetype === 'ABB'
        ? 'Bait Swap B1'
        : archetype === 'DUO'
        ? 'Pivot Safe Swap'
        : 'Safe Swap'
      : archetype === 'ABB'
      ? 'Sweeper B2'
      : archetype === 'DUO'
      ? 'Core 2 Co-Core'
      : 'Closer';

  const brBadgePrefix = slotIdx === 1 ? 'Lead BR' : 'Swap BR';

  const availMegas = getAvailableMegaFormsForSpecies(slot.name);
  const activeMega = availMegas.find(
    (mf) => mf.toLowerCase() === (slot.megaFormName || '').toLowerCase()
  );
  const estMegaCp = activeMega
    ? computeMegaFormCpFromBaseSlot(
        { name: slot.name, cp: slot.cp, ivs: slot.ivs, isBestBuddy: slot.isBestBuddy },
        activeMega,
        league
      )
    : null;

  const plusMoveName = resolveMegaPlusMove(slot.megaFormName || slot.name, league);

  const roleUpgradeMeta = modalRoleRecommendations
    ? slotIdx === 1
      ? {
          title: '✨ Top 5 Recommended Lead Upgrades (Top-200 Meta • One-Tap Replace):',
          currentLabel: `Current Lead BR: ${modalRoleRecommendations.currentLeadBr}`,
          emptyText: '✅ Optimal Lead — No higher-scoring Top-200 upgrade found!',
          roleLabelPrefix: 'Lead BR',
          items: modalRoleRecommendations.slot1LeadUpgrades
        }
      : slotIdx === 2
      ? {
          title: '✨ Top 5 Recommended Safe Swap Upgrades (Top-200 Meta • One-Tap Replace):',
          currentLabel: `Current Swap BR: ${modalRoleRecommendations.currentSafeSwapBr}`,
          emptyText: '✅ Optimal Safe Swap — No higher-scoring Top-200 upgrade found!',
          roleLabelPrefix: 'Swap BR',
          items: modalRoleRecommendations.slot2SafeSwapUpgrades
        }
      : {
          title: '✨ Top 5 Recommended Closer Upgrades (Top-200 Meta • One-Tap Replace):',
          currentLabel: `Current Closer BR: ${modalRoleRecommendations.currentCloserBr}`,
          emptyText: '✅ Optimal Closer — No higher-scoring Top-200 upgrade found!',
          roleLabelPrefix: 'Swap BR',
          items: modalRoleRecommendations.slot3CloserUpgrades
        }
    : null;

  const movesetUpgradeMeta = modalMovesetRecommendations
    ? slotIdx === 1
      ? {
          headerTitle: `🎯 Best 3 Alternate Movesets for ${slot.name || 'Slot 1'} (Team Rating & Lead Positional BR):`,
          currentLabel: `Current Lead BR: ${modalMovesetRecommendations.baselineEval.leadAggBr}`,
          positionalPrefix: 'Positional Lead BR',
          items: modalMovesetRecommendations.slot1MovesetUpgrades
        }
      : slotIdx === 2
      ? {
          headerTitle: `🎯 Best 3 Alternate Movesets for ${slot.name || 'Slot 2'} (Team Rating & Swap Positional BR):`,
          currentLabel: `Current Swap BR: ${modalMovesetRecommendations.baselineEval.safeSwapBr}`,
          positionalPrefix: 'Positional Swap BR',
          items: modalMovesetRecommendations.slot2MovesetUpgrades
        }
      : {
          headerTitle: `🎯 Best 3 Alternate Movesets for ${slot.name || 'Slot 3'} (Team Rating & Closer Positional BR):`,
          currentLabel: `Current Closer BR: ${modalMovesetRecommendations.baselineEval.closerBr}`,
          positionalPrefix: 'Positional Closer BR',
          items: modalMovesetRecommendations.slot3MovesetUpgrades
        }
    : null;

  const handlePickMega = (mf?: string) => {
    const patch: Partial<DraftTeamSlot> = { megaFormName: mf };
    if (isMegaOrPrimalSpecies(slot.name)) {
      const baseOnly = stripMegaOrPrimalToBaseName(slot.name);
      patch.name = baseOnly;
      const baseRec = getRecommendedMovesForPokemon(baseOnly, league, slot.ivs, slot.isBestBuddy);
      if (baseRec?.cp) patch.cp = baseRec.cp;
    }
    onUpdateSlot(patch, Boolean(mf));
  };

  return (
    <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-1">
        <div className="flex items-center gap-1.5">
          <span className={`text-xs font-bold ${accent.titleText}`}>
            Slot {slotIdx} ({slotRoleLabel}, IVs &amp; Moveset)
          </span>
          <span
            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
              getSingleSlotBrTierInfo(slotBr, tierThresholds).colorClass
            }`}
          >
            {brBadgePrefix}: {slotBr}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {getShadowEligibilityForMember({ ...slot, id: `draft-s${slotIdx}` }).eligible && (
            <button
              type="button"
              onClick={() => {
                const wantShadow = !isShadowPokemonName(slot.name);
                const res = buildShadowToggledMember(
                  { ...slot, id: `draft-s${slotIdx}` },
                  wantShadow,
                  league,
                  builtPokemonRoster
                );
                onUpdateSlot({
                  name: res.member.name,
                  cp: res.member.cp,
                  fastMove: res.member.fastMove,
                  chargedMove1: res.member.chargedMove1,
                  chargedMove2: res.member.chargedMove2,
                  ivs: res.member.ivs,
                  isBestBuddy: res.member.isBestBuddy,
                  builtPokemonId: res.matchedBuiltEntry?.id
                });
              }}
              className={`px-2 py-0.5 rounded border text-[10px] font-bold transition cursor-pointer ${
                isShadowPokemonName(slot.name)
                  ? 'bg-purple-600/35 border-purple-400/70 text-purple-100 hover:bg-purple-600/50'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-purple-400/60 hover:text-white'
              }`}
              title={`1-Tap Toggle ${isShadowPokemonName(slot.name) ? 'Shadow → Normal' : 'Normal → Shadow'} (auto-checks Return legality & Owned Built Roster)`}
            >
              {isShadowPokemonName(slot.name) ? '🌑 Shadow' : '☀️ Normal'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const rec = getRecommendedMovesForPokemon(slot.name, league, slot.ivs, slot.isBestBuddy);
              if (rec) {
                onUpdateSlot({
                  name: rec.name,
                  fastMove: rec.fastMove,
                  chargedMove1: rec.chargedMove1,
                  chargedMove2: rec.chargedMove2,
                  cp: rec.cp
                });
              }
            }}
            className={`text-[10px] ${accent.autoFillBtn} font-semibold`}
          >
            Auto-Fill PvPoke Moves
          </button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        <div className="col-span-2 relative">
          <input
            type="text"
            value={slot.name}
            onFocus={() => {
              onSetActiveAutocompleteSlot(slotIdx);
              onSetAutocompleteHighlightIdx(0);
            }}
            onChange={(e) => {
              const val = e.target.value;
              onSetActiveAutocompleteSlot(slotIdx);
              onSetAutocompleteHighlightIdx(0);
              const rec = getRecommendedMovesForPokemon(val, league, slot.ivs, slot.isBestBuddy);
              const patch: Partial<DraftTeamSlot> = { name: val };
              if (rec) {
                if (!slot.fastMove.trim()) patch.fastMove = rec.fastMove;
                if (!slot.chargedMove1.trim()) patch.chargedMove1 = rec.chargedMove1;
                if (!slot.chargedMove2.trim()) patch.chargedMove2 = rec.chargedMove2;
                if (!slot.cp || slot.cp <= 0) patch.cp = rec.cp;
              }
              onUpdateSlot(patch);
            }}
            onKeyDown={(e) => {
              if (activeAutocompleteSlot !== slotIdx || suggestions.length === 0) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                onSetAutocompleteHighlightIdx((prev) => (prev + 1) % suggestions.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                onSetAutocompleteHighlightIdx(
                  (prev) => (prev - 1 + suggestions.length) % suggestions.length
                );
              } else if (e.key === 'Enter') {
                const chosen = suggestions[autocompleteHighlightIdx] || suggestions[0];
                if (chosen) {
                  e.preventDefault();
                  onSelectAutocompletePokemon(chosen);
                }
              } else if (e.key === 'Escape') {
                onSetActiveAutocompleteSlot(null);
              }
            }}
            onBlur={() => {
              setTimeout(() => {
                onSetActiveAutocompleteSlot((prev) => (prev === slotIdx ? null : prev));
              }, 180);
              onAutoFillBlur(slot.name, slot.ivs);
            }}
            placeholder={accent.placeholder}
            autoComplete="off"
            className={`w-full bg-slate-900 border border-slate-700 ${accent.focusBorder} focus:outline-none rounded-lg px-2.5 py-1.5 text-xs text-white`}
            required
          />
          {activeAutocompleteSlot === slotIdx && suggestions.length > 0 && (
            <div
              className={`absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto rounded-xl bg-slate-900 border ${accent.dropdownBorder} shadow-2xl divide-y divide-slate-800/80`}
            >
              {suggestions.map((opt, idx) => (
                <button
                  key={opt.name}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectAutocompletePokemon(opt);
                  }}
                  className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                    idx === autocompleteHighlightIdx
                      ? `${accent.highlightBg} text-white`
                      : 'hover:bg-slate-800/90 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PokemonSprite name={opt.name} isShadow={opt.isShadow} size={26} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-white truncate">{opt.name}</span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase ${
                            opt.isShadow
                              ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                              : opt.isAlternateForm
                              ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {opt.formBadge}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {formatMoveNameWithLegacyMark(opt.name, opt.fastMove)} •{' '}
                        {formatMoveNameWithLegacyMark(opt.name, opt.chargedMove1)} /{' '}
                        {formatMoveNameWithLegacyMark(opt.name, opt.chargedMove2)}
                        {resolveMegaPlusMove(opt.name, league)
                          ? ` [+ ${resolveMegaPlusMove(opt.name, league)}]`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-mono font-bold ${accent.cpText} shrink-0`}>
                    CP {opt.cp}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <input
          type="number"
          value={slot.cp || ''}
          onChange={(e) => onUpdateSlot({ cp: parseInt(e.target.value) || 0 })}
          placeholder="CP (Auto)"
          className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
        />
      </div>
      <IvTripletInput
        compact
        speciesName={slot.name}
        league={league}
        ivs={slot.ivs}
        isBestBuddy={slot.isBestBuddy}
        showBestBuddyToggle
        showPresets
        matchingBuilt={findMatchingBuiltPokemon(builtPokemonRoster, slot.name, league)}
        onPickBuilt={onPickBuiltSpecimen}
        savedHighlight={builtSaveFlashSlot === `modal-s${slotIdx}`}
        onSaveToBuilt={onSaveToBuilt}
        onChange={(next) => {
          onUpdateSlot({
            ivs: next.ivs,
            cp: next.cp,
            isBestBuddy: next.isBestBuddy,
            builtPokemonId: undefined
          });
        }}
      />
      {(() => {
        const isReturnLocked = isReturnMove(slot.chargedMove1) || isReturnMove(slot.chargedMove2);
        return (
          <div className="grid grid-cols-[1fr_1fr_auto_1fr] gap-1.5 items-center">
            <MoveAutocompleteInput
              kind="fast"
              speciesName={slot.name}
              league={league}
              value={slot.fastMove}
              onChange={(val) => onUpdateSlot({ fastMove: val })}
              placeholder="Fast Move (Auto)"
              ariaLabel={`Slot ${slotIdx} Fast Move`}
              className={`w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white ${accent.focusBorder} focus:outline-none`}
            />
            <MoveAutocompleteInput
              kind="charged"
              speciesName={slot.name}
              league={league}
              value={slot.chargedMove1}
              onChange={(val) => {
                const [nextC1, nextC2] = enforceReturnInSlot1(val, slot.chargedMove2);
                onUpdateSlot({ chargedMove1: nextC1, chargedMove2: nextC2 });
              }}
              placeholder="Charged 1 (Auto)"
              ariaLabel={`Slot ${slotIdx} Charged Move 1`}
              className={`w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white ${accent.focusBorder} focus:outline-none`}
            />
            <button
              type="button"
              disabled={isReturnLocked}
              onClick={() => {
                if (isReturnLocked) return;
                onUpdateSlot({
                  chargedMove1: slot.chargedMove2,
                  chargedMove2: slot.chargedMove1
                });
              }}
              title={
                isReturnLocked
                  ? 'Return is always fixed in Charged Slot 1 in Pokémon GO'
                  : 'Swap Charged Move 1 ↔ Charged Move 2'
              }
              aria-label={`Slot ${slotIdx} Swap Charged Moves`}
              className={`px-1.5 py-1 rounded-lg border text-[11px] font-bold transition shrink-0 ${
                isReturnLocked
                  ? 'bg-slate-900/50 border-slate-800 text-slate-600 cursor-not-allowed'
                  : 'bg-slate-900 border-slate-700 text-sky-300 hover:text-white hover:border-sky-400'
              }`}
            >
              ⇄
            </button>
            <MoveAutocompleteInput
              kind="charged"
              align="right"
              speciesName={slot.name}
              league={league}
              value={slot.chargedMove2}
              onChange={(val) => {
                const [nextC1, nextC2] = enforceReturnInSlot1(slot.chargedMove1, val);
                onUpdateSlot({ chargedMove1: nextC1, chargedMove2: nextC2 });
              }}
              placeholder="Charged 2 (Auto)"
              ariaLabel={`Slot ${slotIdx} Charged Move 2`}
              className={`w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white ${accent.focusBorder} focus:outline-none`}
            />
          </div>
        );
      })()}
      {availMegas.length > 0 && (
        <div className="px-2.5 py-1.5 rounded-lg bg-fuchsia-950/40 border border-fuchsia-500/40 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
            <span className={activeMega ? 'text-fuchsia-200' : 'text-purple-200'}>
              {activeMega
                ? `${activeMega}${estMegaCp ? ` (CP ${estMegaCp} in Mega Pools)` : ''}`
                : 'Mega / Primal in Mega Leagues: Off'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handlePickMega(undefined)}
              className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                !activeMega
                  ? 'bg-slate-700 border-slate-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              Off
            </button>
            {availMegas.map((mf) => {
              const isSel = activeMega?.toLowerCase() === mf.toLowerCase();
              const shortLbl = formatShortMegaVariantChipLabel(mf);
              const chipText = shortLbl === 'Mega' ? 'Mega Evo' : shortLbl;
              return (
                <button
                  key={`p${slotIdx}-mega-${mf}`}
                  type="button"
                  onClick={() => handlePickMega(mf)}
                  className={`py-1 px-2 rounded text-[10px] font-mono font-bold border transition ${
                    isSel
                      ? 'bg-fuchsia-700 border-fuchsia-300 text-white shadow'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <MegaMetaText text={chipText} iconHeightPx={9.5} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      {plusMoveName && (
        <div className="px-2.5 py-1.5 rounded-lg bg-purple-950/60 border border-purple-500/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-mono font-bold">
            <span className={slot.plusMoveLevel <= 0 ? 'text-slate-400' : 'text-purple-200'}>
              🔥 +3rd Move: {plusMoveName} •{' '}
              {slot.plusMoveLevel <= 0
                ? 'Off (Not Unlocked)'
                : `Lv${slot.plusMoveLevel} (${(1.0 + (slot.plusMoveLevel - 1) * 0.1).toFixed(1)}x Power)`}
            </span>
            <span className="text-[9.5px] text-amber-300/90">Opp Assumed = Lv4 (1.3x)</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {[
              { lv: 0, label: 'Off' },
              { lv: 1, label: 'Lv1 (1.0x)' },
              { lv: 2, label: 'Lv2 (1.1x)' },
              { lv: 3, label: 'Lv3 (1.2x)' },
              { lv: 4, label: 'Lv4 (1.3x)' }
            ].map((opt) => {
              const active = slot.plusMoveLevel === opt.lv;
              return (
                <button
                  key={`p${slotIdx}-plus-${opt.lv}`}
                  type="button"
                  onClick={() => onUpdateSlot({ plusMoveLevel: opt.lv })}
                  className={`py-1 px-1 rounded text-[9.5px] font-mono font-bold border transition ${
                    active
                      ? opt.lv === 0
                        ? 'bg-rose-600/80 border-rose-400 text-white'
                        : 'bg-purple-600 border-purple-300 text-white shadow'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {roleUpgradeMeta && (
        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
            <span>{roleUpgradeMeta.title}</span>
            <span className="text-slate-400 font-mono">{roleUpgradeMeta.currentLabel}</span>
          </div>
          {roleUpgradeMeta.items.length === 0 ? (
            <div className="text-[10.5px] text-emerald-400 font-semibold">
              {roleUpgradeMeta.emptyText}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {roleUpgradeMeta.items.map((sug, idx) => (
                <button
                  key={sug.candidate.name}
                  type="button"
                  onClick={() => onApplyRoleUpgradeChip(sug)}
                  className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-left transition flex flex-col justify-between gap-0.5"
                  title={`${sug.summaryBadge} • Moves: ${formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.fastMove)} + ${formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.chargedMove1)}/${formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.chargedMove2)}${resolveMegaPlusMove(sug.candidate.name, league) ? ` + ${resolveMegaPlusMove(sug.candidate.name, league)} [Mega4]` : ''}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold text-emerald-200 truncate">
                      #{idx + 1} {sug.candidate.name}
                    </span>
                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                      {sug.deltaMachBr >= 0 ? `+${sug.deltaMachBr}` : sug.deltaMachBr} Core BR
                    </span>
                  </div>
                  <div className="text-[9.5px] font-mono text-emerald-300/90 truncate">
                    {formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.fastMove)} +{' '}
                    {formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.chargedMove1)}/
                    {formatMoveNameWithLegacyMark(sug.candidate.name, sug.candidate.chargedMove2)}
                    {resolveMegaPlusMove(sug.candidate.name, league)
                      ? ` + ${resolveMegaPlusMove(sug.candidate.name, league)} [Mega4]`
                      : ''}
                  </div>
                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                    {roleUpgradeMeta.roleLabelPrefix} {sug.newRoleBr} (
                    {sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) • Core{' '}
                    {sug.newMachineAggBr} [{sug.newArchetype}]
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {movesetUpgradeMeta && (
        <div className="pt-1.5 border-t border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-300">
            <span>{movesetUpgradeMeta.headerTitle}</span>
            <span className="text-slate-400 font-mono">{movesetUpgradeMeta.currentLabel}</span>
          </div>
          {movesetUpgradeMeta.items.length === 0 ? (
            <div className="text-[10.5px] text-indigo-300 font-semibold">
              No alternate move combinations found for this Pokémon.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1.5">
              {movesetUpgradeMeta.items.map((sug, idx) => (
                <button
                  key={`s${slotIdx}-move-${idx}-${sug.proposedFastMove}-${sug.proposedChargedMove1}-${sug.proposedChargedMove2}`}
                  type="button"
                  onClick={() => onApplyMovesetUpgradeChip(sug)}
                  className="px-2 py-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-500/50 text-left transition flex flex-col justify-between gap-0.5"
                  title={sug.summaryBadge}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold text-indigo-200 truncate">
                      #{idx + 1} {formatMoveNameWithLegacyMark(sug.pokemonName, sug.proposedFastMove)} +{' '}
                      {formatMoveNameWithLegacyMark(sug.pokemonName, sug.proposedChargedMove1)} /{' '}
                      {formatMoveNameWithLegacyMark(sug.pokemonName, sug.proposedChargedMove2)}
                      {resolveMegaPlusMove(sug.pokemonName, league)
                        ? ` + ${resolveMegaPlusMove(sug.pokemonName, league)} [Mega4]`
                        : ''}
                    </span>
                    <span className="text-[9.5px] font-mono font-bold text-emerald-300 shrink-0">
                      Team Core {sug.newMachineBr} (
                      {sug.deltaMachineBr >= 0 ? `+${sug.deltaMachineBr}` : sug.deltaMachineBr})
                    </span>
                  </div>
                  <div className="text-[9.5px] font-mono text-slate-300 truncate">
                    {movesetUpgradeMeta.positionalPrefix}: {sug.newRoleBr} (
                    {sug.deltaRoleBr >= 0 ? `+${sug.deltaRoleBr}` : sug.deltaRoleBr}) •{' '}
                    {slotIdx === 3
                      ? `Swap BR: ${sug.newSwapBr}`
                      : `Team Lead Agg: ${sug.newLeadAggBr} (${sug.deltaLeadAggBr >= 0 ? `+${sug.deltaLeadAggBr}` : sug.deltaLeadAggBr})`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
