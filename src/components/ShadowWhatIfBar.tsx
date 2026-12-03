import React, { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import {
  type TeamMember,
  type TeamShadowWhatIfReport,
  getShadowEligibilityForMember,
  isShadowPokemonName,
  stripShadowPrefix
} from '../data/gblData';

interface ShadowWhatIfBarProps {
  members: TeamMember[];
  league: string;
  mode: 'saved' | 'builder';
  report: TeamShadowWhatIfReport | null;
  analyzing: boolean;
  onRunCheck: () => void;
  onQuickToggleSlot?: (slotIndex: number) => void;
  onApplyMembers?: (members: TeamMember[]) => void;
  onSaveAsCopy?: (members: TeamMember[], suffixLabel: string) => void;
  onUseBuilderMix?: (members: TeamMember[]) => void;
}

const ROLE_LABELS = ['Lead', 'Switch', 'Closer'] as const;

const compactSpecies = (name: string): string => {
  const clean = stripShadowPrefix(name || '');
  return clean.length > 9 ? `${clean.slice(0, 8)}…` : clean;
};

export const ShadowWhatIfBar: React.FC<ShadowWhatIfBarProps> = ({
  members,
  league,
  mode,
  report,
  analyzing,
  onRunCheck,
  onQuickToggleSlot,
  onApplyMembers,
  onSaveAsCopy,
  onUseBuilderMix
}) => {
  const [selectedMask, setSelectedMask] = useState<number | null>(null);

  useEffect(() => {
    if (report) {
      setSelectedMask(report.recommendedMask);
    } else {
      setSelectedMask(null);
    }
  }, [report]);

  const three = members.slice(0, 3);
  if (three.length === 0) return null;

  const eligibilities = three.map((m) => getShadowEligibilityForMember(m));
  if (!eligibilities.some((e) => e.eligible)) return null;

  const activeCombo =
    report && selectedMask !== null
      ? report.combos.find((c) => c.mask === selectedMask) || report.recommendedCombo
      : report?.recommendedCombo || null;

  const currentCombo = report?.currentCombo || null;
  const isSelectedDifferent =
    Boolean(report && activeCombo && activeCombo.mask !== report.baselineMask);
  const evGain = report?.recommendedDeltaEv ?? 0;

  return (
    <div
      className="mt-2 rounded-lg border border-purple-500/35 bg-purple-950/15 px-2.5 py-2 space-y-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-extrabold text-purple-300">
            🌑 Shadow What-If (FREE)
          </span>
          {report && currentCombo && (
            <span className="text-[10px] font-mono text-slate-300">
              Current EV {currentCombo.simEv.toFixed(1)} · Core {currentCombo.coreBr}
              {evGain > 0 ? (
                <span className="text-emerald-300 font-bold">
                  {' '}
                  · Best +{evGain.toFixed(1)} EV
                </span>
              ) : (
                <span className="text-sky-300"> · Current Mix Optimal</span>
              )}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={analyzing}
          onClick={onRunCheck}
          className="px-2 py-0.5 rounded-md bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/50 text-purple-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-60"
          title={`Evaluate up to 8 Shadow/Normal combinations in ${league} Stage 2 Fog-of-War 3v3 Turn Sim`}
        >
          {analyzing ? (
            <>
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Scanning Mixes...</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3 h-3" />
              <span>🔮 Shadow Check</span>
            </>
          )}
        </button>
      </div>

      {/* Per-Slot Compact Pills */}
      <div className="grid grid-cols-3 gap-1.5">
        {three.map((mon, idx) => {
          const isSh = isShadowPokemonName(mon.name);
          const elig = eligibilities[idx];
          const clickable = elig.eligible && Boolean(onQuickToggleSlot);
          return (
            <button
              key={`sh-slot-${idx}-${mon.name}`}
              type="button"
              disabled={!elig.eligible}
              onClick={() => {
                if (clickable && onQuickToggleSlot) {
                  onQuickToggleSlot(idx);
                } else if (elig.eligible) {
                  onRunCheck();
                }
              }}
              className={`px-1.5 py-1 rounded border text-[9.5px] font-bold truncate transition flex items-center justify-center gap-1 ${
                !elig.eligible
                  ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                  : isSh
                  ? 'bg-purple-500/25 border-purple-400/60 text-purple-100 hover:bg-purple-500/35 cursor-pointer'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-purple-400/50 hover:text-white cursor-pointer'
              }`}
              title={
                !elig.eligible
                  ? elig.reason || 'Shadow form unavailable'
                  : mode === 'saved'
                  ? `Click to toggle ${mon.name} Shadow ↔ Normal in-place`
                  : `Click to run Shadow Check for ${mon.name}`
              }
            >
              <span>{!elig.eligible ? '🚫' : isSh ? '🌑 Sh.' : '☀️'}</span>
              <span className="truncate">{compactSpecies(mon.name)}</span>
            </button>
          );
        })}
      </div>

      {/* Expandable Comparison Drawer */}
      {report && activeCombo && currentCombo && (
        <div className="pt-1.5 border-t border-purple-500/25 space-y-2 text-[10px]">
          {/* Active Combo vs Current Summary & Bulk Synergy */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-slate-800/90 rounded-lg px-2 py-1.5">
            <div className="space-y-0.5">
              <div className="font-bold text-slate-200 flex flex-wrap items-center gap-1.5">
                <span>
                  {activeCombo.mask === report.recommendedMask
                    ? '★ Optimal Mix:'
                    : activeCombo.mask === report.baselineMask
                    ? 'Current Mix:'
                    : 'Preview Mix:'}
                </span>
                <span className="text-purple-200">{activeCombo.label}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[9.5px]">
                <span
                  className={
                    activeCombo.deltaEv > 0
                      ? 'text-emerald-300 font-bold'
                      : activeCombo.deltaEv < 0
                      ? 'text-rose-300 font-bold'
                      : 'text-slate-300'
                  }
                >
                  Sim EV {activeCombo.simEv.toFixed(1)} (
                  {activeCombo.deltaEv >= 0 ? `+${activeCombo.deltaEv.toFixed(1)}` : activeCombo.deltaEv.toFixed(1)})
                </span>
                <span
                  className={
                    activeCombo.deltaCoreBr > 0
                      ? 'text-emerald-300'
                      : activeCombo.deltaCoreBr < 0
                      ? 'text-amber-300'
                      : 'text-slate-400'
                  }
                >
                  Core BR {activeCombo.coreBr} (
                  {activeCombo.deltaCoreBr >= 0 ? `+${activeCombo.deltaCoreBr}` : activeCombo.deltaCoreBr})
                </span>
                <span className="text-sky-300">
                  Win {activeCombo.simWinPct.toFixed(1)}% (
                  {activeCombo.deltaWinPct >= 0
                    ? `+${activeCombo.deltaWinPct.toFixed(1)}%`
                    : `${activeCombo.deltaWinPct.toFixed(1)}%`}
                  )
                </span>
              </div>
            </div>

            <span
              className={`px-2 py-0.5 rounded border text-[9.5px] font-bold ${
                activeCombo.bulkProfile.shieldPressureLabel.startsWith('High')
                  ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                  : activeCombo.bulkProfile.shieldPressureLabel.startsWith('Moderate')
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                  : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
              }`}
              title={activeCombo.bulkProfile.synergyHeadline}
            >
              🛡️ {activeCombo.bulkProfile.shieldPressureLabel}
            </span>
          </div>

          <div className="text-[9.5px] text-slate-300 px-0.5">
            {activeCombo.bulkProfile.synergyHeadline}
          </div>

          {/* Interactive 2^k Combo Pills */}
          <div className="flex flex-wrap gap-1">
            {report.combos.map((combo) => {
              const isSelected = combo.mask === activeCombo.mask;
              const isOpt = combo.mask === report.recommendedMask;
              const isBase = combo.mask === report.baselineMask;
              return (
                <button
                  key={`sh-combo-${combo.mask}`}
                  type="button"
                  onClick={() => setSelectedMask(combo.mask)}
                  className={`px-2 py-0.5 rounded border text-[9.5px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    isSelected
                      ? 'bg-purple-500/30 border-purple-300 text-white'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-purple-400/50'
                  }`}
                >
                  {isOpt && <Sparkles className="w-2.5 h-2.5 text-amber-300" />}
                  <span>{combo.label}</span>
                  <span className="font-mono text-[9px] text-slate-300">
                    ({combo.deltaEv >= 0 ? `+${combo.deltaEv.toFixed(1)}` : combo.deltaEv.toFixed(1)})
                  </span>
                  {isBase && (
                    <span className="text-[8.5px] text-sky-300 font-semibold">[Cur]</span>
                  )}
                  {combo.ownedBuiltSlots.length > 0 && (
                    <span className="text-[8.5px] text-emerald-300" title="Uses Owned Built Roster specimen">
                      📦
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Return Legality / Built Roster Notes */}
          {activeCombo.moveAdjustedNotes.length > 0 && (
            <div className="px-2 py-1 rounded bg-amber-950/30 border border-amber-500/40 text-amber-200 text-[9.5px]">
              🔄 {activeCombo.moveAdjustedNotes.join(' · ')}
            </div>
          )}

          {/* Per-Slot Diagnostics: Solo Delta + Breakpoints & Bulkpoints */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {report.slotDiagnostics.map((sd) => (
              <div
                key={`sd-${sd.slotIndex}`}
                className="p-1.5 rounded bg-slate-900/80 border border-slate-800 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-1 font-bold">
                  <span className="text-slate-200 truncate">
                    {ROLE_LABELS[sd.slotIndex] || `S${sd.slotIndex + 1}`}: {compactSpecies(sd.baseName)}
                  </span>
                  {sd.canToggle ? (
                    <span
                      className={`font-mono ${
                        sd.soloDeltaEv > 0
                          ? 'text-emerald-300'
                          : sd.soloDeltaEv < 0
                          ? 'text-rose-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {sd.currentlyShadow ? '→☀️' : '→🌑'}{' '}
                      {sd.soloDeltaEv >= 0 ? `+${sd.soloDeltaEv.toFixed(1)}` : sd.soloDeltaEv.toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-slate-500">Fixed</span>
                  )}
                </div>
                {sd.usedBuiltSpecimen && (
                  <div className="text-[9px] text-emerald-300">📦 Matched Built Specimen</div>
                )}
                {sd.fastBreakpoints.length > 0 && (
                  <div className="text-[9px] text-amber-300 truncate" title={sd.fastBreakpoints.join(', ')}>
                    ⚔️ {sd.fastBreakpoints.slice(0, 2).join(', ')}
                  </div>
                )}
                {sd.fastBulkpoints.length > 0 && (
                  <div className="text-[9px] text-sky-300 truncate" title={sd.fastBulkpoints.join(', ')}>
                    🛡️ {sd.fastBulkpoints.slice(0, 2).join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Top-20 1v1 Matchup Flips */}
          {(report.keyGains.length > 0 || report.keyDrops.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {report.keyGains.length > 0 && (
                <div className="px-2 py-1 rounded bg-emerald-950/25 border border-emerald-500/30 text-[9.5px] text-emerald-200">
                  <span className="font-bold">✅ Key Gains: </span>
                  {report.keyGains
                    .map((g) => `${g.opponent} (+${g.delta})`)
                    .join(', ')}
                </div>
              )}
              {report.keyDrops.length > 0 && (
                <div className="px-2 py-1 rounded bg-rose-950/25 border border-rose-500/30 text-[9.5px] text-rose-200">
                  <span className="font-bold">⚠️ Key Drops: </span>
                  {report.keyDrops
                    .map((d) => `${d.opponent} (${d.delta})`)
                    .join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
            {mode === 'saved' ? (
              <>
                {onApplyMembers && isSelectedDifferent && (
                  <button
                    type="button"
                    onClick={() => onApplyMembers(activeCombo.members)}
                    className="px-2.5 py-1 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer transition"
                  >
                    <Check className="w-3 h-3" />
                    <span>Apply to Team</span>
                  </button>
                )}
                {onSaveAsCopy && (
                  <button
                    type="button"
                    onClick={() => onSaveAsCopy(activeCombo.members, 'Shadow Mix')}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-[10px] flex items-center gap-1 cursor-pointer transition"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Save as Copy</span>
                  </button>
                )}
              </>
            ) : (
              onUseBuilderMix && (
                <button
                  type="button"
                  onClick={() => onUseBuilderMix(activeCombo.members)}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer transition"
                >
                  <Check className="w-3 h-3" />
                  <span>Use &amp; Edit This Mix</span>
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
