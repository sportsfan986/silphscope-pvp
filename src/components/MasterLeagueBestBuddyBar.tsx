import React from "react";
import {
  TeamPreset,
  getBestBuddySlotIndex,
  resolveLeagueTempoConfig,
  withExclusiveBestBuddySlot
} from "../data/pokemonDb";
import { MasterLeagueBestBuddyReport } from "../data/tempoTurnSimEngine";

interface MasterLeagueBestBuddyBarProps {
  preset: TeamPreset;
  onUpdatePresetInPlace: (updated: TeamPreset) => void;
  report: MasterLeagueBestBuddyReport | null;
  analyzing?: boolean;
  onRunBestBuddyCheck: () => void;
}

/**
 * 100% Free On-Demand Master League Best Buddy (Lv 51) Analyzer & Exclusive Ribbon Toggle.
 * Preserves preset.id and bumps updatedAt on toggle so Cloudflare D1 delta sync never duplicates presets.
 */
export const MasterLeagueBestBuddyBar: React.FC<MasterLeagueBestBuddyBarProps> = ({
  preset,
  onUpdatePresetInPlace,
  report,
  analyzing = false,
  onRunBestBuddyCheck
}) => {
  const cfg = resolveLeagueTempoConfig(preset.league);
  if (!cfg.isMasterLeague && !preset.league.toUpperCase().includes("MASTER")) {
    return null;
  }
  const activeBbIdx = getBestBuddySlotIndex(preset.pokemon);

  return (
    <div className="mt-2 rounded-lg border border-amber-500/30 bg-slate-900/80 px-2.5 py-2 text-[11px] text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
          <span>🎀 Master League Best Buddy (Lv 51)</span>
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            FREE
          </span>
        </div>
        <button
          type="button"
          onClick={onRunBestBuddyCheck}
          disabled={analyzing}
          className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
        >
          {analyzing ? "Scanning 4 Passes…" : "🎀 Best Buddy Check"}
        </button>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {preset.pokemon.slice(0, 3).map((slot, idx) => {
          const isActive = activeBbIdx === idx;
          const slotReport = report?.slots.find((s) => s.slotIndex === idx);
          const isRec = report && report.recommendedSlotIndex === idx;
          return (
            <button
              key={`${preset.id}-bb-${idx}`}
              type="button"
              onClick={() => onUpdatePresetInPlace(withExclusiveBestBuddySlot(preset, idx))}
              className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] transition ${
                isActive
                  ? "border-amber-400 bg-amber-500/25 font-bold text-amber-100"
                  : isRec
                  ? "border-emerald-400/60 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/40"
                  : "border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500"
              }`}
              title="Toggle mutually exclusive Best Buddy (+1 Level / Lv 51) Ribbon in-place"
            >
              <span>{isActive ? "🎀 Lv 51" : "Lv 50"}</span>
              <span className="truncate max-w-[110px]">{slot.name}</span>
              <span className="font-mono text-[9px] text-slate-400">{slot.cp}CP</span>
              {slotReport && (
                <span
                  className={`font-mono text-[9px] ${
                    slotReport.deltaEv >= 1 ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  {slotReport.deltaEv >= 0 ? "+" : ""}
                  {slotReport.deltaEv}
                </span>
              )}
            </button>
          );
        })}

        {report && (
          <button
            type="button"
            onClick={() => {
              const updated =
                activeBbIdx === report.recommendedSlotIndex
                  ? preset
                  : withExclusiveBestBuddySlot(preset, report.recommendedSlotIndex);
              onUpdatePresetInPlace(updated);
            }}
            className="ml-auto rounded border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30"
          >
            Apply Best ({preset.pokemon[report.recommendedSlotIndex]?.name || "Slot"})
          </button>
        )}
      </div>

      {report && (
        <div className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-3">
          {report.slots.map((s) => (
            <div
              key={`${preset.id}-bbrep-${s.slotIndex}`}
              className={`rounded border px-2 py-1 text-[10px] ${
                s.slotIndex === report.recommendedSlotIndex
                  ? "border-emerald-500/50 bg-emerald-950/30"
                  : "border-slate-800 bg-slate-950/50"
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span className="truncate">{s.speciesName}</span>
                <span className="font-mono text-emerald-300">
                  {s.deltaEv >= 0 ? "+" : ""}
                  {s.deltaEv} EV
                </span>
              </div>
              <div className="text-[9px] text-slate-400">
                CP {s.baseCp} → {s.bbCp} · {s.flipTags.join(" · ")}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
