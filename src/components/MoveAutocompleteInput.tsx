import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CHARGED_MOVE_FALLBACK_STATS,
  DYNAMIC_CHARGED_MOVE_MAP,
  FAST_MOVE_STATS,
  getAvailableMovePoolForPokemon,
  isLegacyOrReturnMove,
  stripLegacyMoveMark,
  type ChargedMove,
  type FastMove
} from '../data/gblData';

export interface MoveAutocompleteInputProps {
  value: string;
  onChange: (nextMove: string) => void;
  speciesName: string;
  league?: string;
  kind: 'fast' | 'charged';
  placeholder?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
  dropdownClassName?: string;
  showRecommendedStar?: boolean;
}

interface MoveOptionItem {
  name: string;
  moveType: string;
  isRecommended: boolean;
  isLegal: boolean;
  isLegacyOrReturn: boolean;
  summary: string;
}

function titleCaseMoveName(raw: string): string {
  return raw
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      if (word.startsWith('(') && word.length > 1) {
        return '(' + word.charAt(1).toUpperCase() + word.slice(2);
      }
      return word
        .split('-')
        .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
        .join('-');
    })
    .join(' ');
}

function formatFastSummary(fm: FastMove): string {
  const turns = Math.max(1, Number(fm.turns) || 2);
  const dpt = (Number(fm.power) || 0) / turns;
  const ept = (Number(fm.energyGain) || 0) / turns;
  return `${String(fm.type || 'normal').toUpperCase()} • ${turns}t • ${dpt.toFixed(1)} DPT • ${ept.toFixed(1)} EPT`;
}

function formatChargedSummary(cm: Pick<ChargedMove, 'type' | 'power' | 'energyCost'>): string {
  const cost = Math.max(1, Number(cm.energyCost) || 50);
  const pwr = Number(cm.power) || 0;
  const dpe = pwr / cost;
  return `${String(cm.type || 'normal').toUpperCase()} • ${cost}E • ${pwr}D (${dpe.toFixed(2)} DPE)`;
}

const TYPE_PILL_COLORS: Record<string, string> = {
  fire: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  water: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  grass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  electric: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  ice: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
  fighting: 'bg-red-500/20 text-red-300 border-red-500/40',
  poison: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  ground: 'bg-amber-600/25 text-amber-300 border-amber-500/40',
  flying: 'bg-indigo-400/20 text-indigo-200 border-indigo-400/40',
  psychic: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
  bug: 'bg-lime-500/20 text-lime-300 border-lime-500/40',
  rock: 'bg-stone-500/25 text-stone-300 border-stone-400/40',
  ghost: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  dragon: 'bg-blue-600/25 text-blue-300 border-blue-500/40',
  dark: 'bg-slate-600/40 text-slate-200 border-slate-500/50',
  steel: 'bg-zinc-500/25 text-zinc-200 border-zinc-400/40',
  fairy: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
  normal: 'bg-slate-700/40 text-slate-300 border-slate-600/50'
};

export const MoveAutocompleteInput: React.FC<MoveAutocompleteInputProps> = ({
  value,
  onChange,
  speciesName,
  league = 'GREAT LEAGUE',
  kind,
  placeholder,
  ariaLabel,
  align = 'left',
  className = '',
  dropdownClassName = '',
  showRecommendedStar = true
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isTypingFilter, setIsTypingFilter] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [openUpward, setOpenUpward] = useState(false);
  const [dropdownMaxHeight, setDropdownMaxHeight] = useState(240);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const recomputePlacement = () => {
    const el = inputRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const vpTop = vv ? vv.offsetTop : 0;
    const vpHeight = vv ? vv.height : window.innerHeight;
    const spaceBelow = vpTop + vpHeight - rect.bottom - 8;
    const spaceAbove = rect.top - vpTop - 8;
    const shouldFlipUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availSpace = shouldFlipUp ? spaceAbove : spaceBelow;
    setOpenUpward(shouldFlipUp);
    setDropdownMaxHeight(Math.min(240, Math.max(110, Math.floor(availSpace))));
  };

  useEffect(() => {
    if (!isOpen) return;
    recomputePlacement();
    const raf = window.requestAnimationFrame(recomputePlacement);
    const onViewportChange = () => recomputePlacement();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onViewportChange);
    vv?.addEventListener('scroll', onViewportChange);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      vv?.removeEventListener('resize', onViewportChange);
      vv?.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen]);

  const legalOptions = useMemo<MoveOptionItem[]>(() => {
    const cleanSp = (speciesName || '').trim();
    if (!cleanSp) return [];
    const pool = getAvailableMovePoolForPokemon(cleanSp, league || 'GREAT LEAGUE');
    if (kind === 'fast') {
      return pool.fastMoves.map((fm, idx) => ({
        name: fm.name,
        moveType: fm.type || 'normal',
        isRecommended: idx === 0,
        isLegal: true,
        isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, fm.name),
        summary: formatFastSummary(fm)
      }));
    }
    return pool.chargedMoves.map((cm, idx) => ({
      name: cm.name,
      moveType: cm.type || 'normal',
      isRecommended: idx < 2,
      isLegal: true,
      isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, cm.name),
      summary: formatChargedSummary(cm)
    }));
  }, [speciesName, league, kind]);

  const isCurrentValueLegacy = useMemo(
    () => Boolean(value.trim() && isLegacyOrReturnMove(speciesName || '', value)),
    [speciesName, value]
  );

  const options = useMemo<MoveOptionItem[]>(() => {
    const query = isTypingFilter ? stripLegacyMoveMark(value).toLowerCase() : '';
    const cleanSp = (speciesName || '').trim();
    if (!query) {
      if (legalOptions.length > 0) return legalOptions;
      if (kind === 'fast') {
        const seen = new Set<string>();
        const list: MoveOptionItem[] = [];
        for (const fm of Object.values(FAST_MOVE_STATS)) {
          const lk = fm.name.toLowerCase();
          if (seen.has(lk)) continue;
          seen.add(lk);
          list.push({
            name: fm.name,
            moveType: fm.type || 'normal',
            isRecommended: false,
            isLegal: false,
            isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, fm.name),
            summary: formatFastSummary(fm)
          });
          if (list.length >= 25) break;
        }
        return list;
      }
      const list: MoveOptionItem[] = [];
      for (const [key, stats] of Object.entries(CHARGED_MOVE_FALLBACK_STATS)) {
        if (key.endsWith('+') || key === 'struggle' || key === 'frustration') continue;
        const disp = titleCaseMoveName(key);
        list.push({
          name: disp,
          moveType: stats.type || 'normal',
          isRecommended: false,
          isLegal: false,
          isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, disp),
          summary: formatChargedSummary(stats)
        });
        if (list.length >= 25) break;
      }
      return list;
    }

    const prefixLegal: MoveOptionItem[] = [];
    const subLegal: MoveOptionItem[] = [];
    for (const opt of legalOptions) {
      const nLow = opt.name.toLowerCase();
      const tLow = opt.moveType.toLowerCase();
      if (nLow.startsWith(query)) prefixLegal.push(opt);
      else if (nLow.includes(query) || tLow.includes(query)) subLegal.push(opt);
    }
    const matchedLegal = [...prefixLegal, ...subLegal];
    if (matchedLegal.length >= 5 || query.length < 2) {
      return matchedLegal;
    }

    const seenNames = new Set(matchedLegal.map((o) => o.name.toLowerCase()));
    const prefixOther: MoveOptionItem[] = [];
    const subOther: MoveOptionItem[] = [];

    if (kind === 'fast') {
      for (const fm of Object.values(FAST_MOVE_STATS)) {
        const lk = fm.name.toLowerCase();
        if (seenNames.has(lk)) continue;
        const tLow = (fm.type || '').toLowerCase();
        if (!lk.includes(query) && !tLow.includes(query)) continue;
        seenNames.add(lk);
        const item: MoveOptionItem = {
          name: fm.name,
          moveType: fm.type || 'normal',
          isRecommended: false,
          isLegal: false,
          isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, fm.name),
          summary: formatFastSummary(fm)
        };
        if (lk.startsWith(query)) prefixOther.push(item);
        else subOther.push(item);
      }
    } else {
      for (const cm of Object.values(DYNAMIC_CHARGED_MOVE_MAP)) {
        const lk = cm.name.toLowerCase();
        if (seenNames.has(lk) || lk.endsWith('+') || lk === 'struggle' || lk === 'frustration') continue;
        const tLow = (cm.type || '').toLowerCase();
        if (!lk.includes(query) && !tLow.includes(query)) continue;
        seenNames.add(lk);
        const item: MoveOptionItem = {
          name: cm.name,
          moveType: cm.type || 'normal',
          isRecommended: false,
          isLegal: false,
          isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, cm.name),
          summary: formatChargedSummary(cm)
        };
        if (lk.startsWith(query)) prefixOther.push(item);
        else subOther.push(item);
      }
      for (const [key, stats] of Object.entries(CHARGED_MOVE_FALLBACK_STATS)) {
        if (key.endsWith('+') || key === 'struggle' || key === 'frustration') continue;
        const dispName = titleCaseMoveName(key);
        const lk = dispName.toLowerCase();
        if (seenNames.has(lk)) continue;
        const tLow = (stats.type || '').toLowerCase();
        if (!lk.includes(query) && !tLow.includes(query)) continue;
        seenNames.add(lk);
        const item: MoveOptionItem = {
          name: dispName,
          moveType: stats.type || 'normal',
          isRecommended: false,
          isLegal: false,
          isLegacyOrReturn: isLegacyOrReturnMove(cleanSp, dispName),
          summary: formatChargedSummary(stats)
        };
        if (lk.startsWith(query)) prefixOther.push(item);
        else subOther.push(item);
      }
    }

    return [...matchedLegal, ...prefixOther, ...subOther].slice(0, 25);
  }, [legalOptions, isTypingFilter, value, kind, speciesName]);

  const selectOption = (opt: MoveOptionItem) => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    onChange(stripLegacyMoveMark(opt.name));
    setIsOpen(false);
    setIsTypingFilter(false);
  };

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        aria-label={ariaLabel}
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        onFocus={() => {
          if (closeTimerRef.current) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
          recomputePlacement();
          setIsOpen(true);
          setIsTypingFilter(false);
          setHighlightIdx(0);
        }}
        onClick={() => {
          recomputePlacement();
          setIsOpen(true);
          setIsTypingFilter(false);
        }}
        onChange={(e) => {
          onChange(e.target.value.replace(/\*/g, ''));
          recomputePlacement();
          setIsOpen(true);
          setIsTypingFilter(true);
          setHighlightIdx(0);
        }}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            recomputePlacement();
            setIsOpen(true);
            setIsTypingFilter(false);
            setHighlightIdx(0);
            return;
          }
          if (!isOpen || options.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightIdx((prev) => (prev + 1) % options.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightIdx((prev) => (prev - 1 + options.length) % options.length);
          } else if (e.key === 'Enter') {
            const chosen = options[highlightIdx] || options[0];
            if (chosen) {
              e.preventDefault();
              selectOption(chosen);
            }
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setIsOpen(false);
            setIsTypingFilter(false);
          }
        }}
        onBlur={() => {
          closeTimerRef.current = window.setTimeout(() => {
            setIsOpen(false);
            setIsTypingFilter(false);
          }, 160);
        }}
        className={`w-full ${isCurrentValueLegacy ? 'pr-8' : 'pr-6'} ${className || 'bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none'}`}
      />
      {isCurrentValueLegacy && (
        <span
          className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-amber-300"
          title="Legacy / Elite TM or Purified Return move"
        >
          *
        </span>
      )}
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Show ${kind === 'fast' ? 'Fast' : 'Charged'} Move menu`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (isOpen && !isTypingFilter) {
            setIsOpen(false);
          } else {
            recomputePlacement();
            setIsOpen(true);
            setIsTypingFilter(false);
            setHighlightIdx(0);
            inputRef.current?.focus();
          }
        }}
        className="absolute right-1 top-1/2 -translate-y-1/2 px-1 py-0.5 text-[10px] text-slate-400 hover:text-white transition"
      >
        ▾
      </button>

      {isOpen && options.length > 0 && (
        <div
          style={{ maxHeight: `${dropdownMaxHeight}px` }}
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${openUpward ? 'bottom-full mb-1' : 'top-full mt-1'} z-[70] min-w-[235px] w-max max-w-[300px] overflow-y-auto rounded-xl bg-slate-900 border border-sky-500/50 shadow-2xl divide-y divide-slate-800/80 ${dropdownClassName}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.name.toLowerCase() === stripLegacyMoveMark(value).toLowerCase();
            const isHighlighted = idx === highlightIdx;
            const typeClass =
              TYPE_PILL_COLORS[(opt.moveType || 'normal').toLowerCase()] ||
              TYPE_PILL_COLORS.normal;
            return (
              <button
                key={`${opt.isLegal ? 'L' : 'G'}-${opt.name}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectOption(opt);
                }}
                className={`w-full px-2.5 py-1.5 text-left transition flex flex-col gap-0.5 ${
                  isHighlighted
                    ? 'bg-sky-500/25 text-white'
                    : isSelected
                    ? 'bg-emerald-950/50 text-emerald-100'
                    : 'hover:bg-slate-800/90 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {showRecommendedStar && opt.isRecommended && (
                      <span className="text-amber-300 text-[10px] shrink-0" title="PvPoke Recommended">
                        ★
                      </span>
                    )}
                    <span className="font-bold text-[11px] truncate">
                      {opt.name}
                      {opt.isLegacyOrReturn && (
                        <span
                          className="text-amber-300 font-extrabold ml-0.5"
                          title="Legacy / Elite TM or Purified Return move"
                        >
                          *
                        </span>
                      )}
                    </span>
                    {!opt.isLegal && (
                      <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                        Other
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`text-[8.5px] font-bold uppercase px-1.5 py-0.2 rounded border ${typeClass}`}
                    >
                      {opt.moveType}
                    </span>
                    {isSelected && <span className="text-emerald-400 text-[10px] font-bold">✓</span>}
                  </div>
                </div>
                <div className="text-[9.5px] font-mono text-slate-400 truncate">{opt.summary}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
