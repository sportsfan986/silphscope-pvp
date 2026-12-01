export interface ClutchHighlightWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  headline: string;
  anchorSec: number;
}

export function computeClutchHighlightWindow(
  rawDurationSec: number,
  inflections?: Array<{
    tSec?: number | null;
    timeSec?: number | null;
    deltaFog?: number | null;
    headline?: string | null;
    kind?: string | null;
    verdict?: string | null;
  }> | null,
  fallbackLabel: string = 'Clutch Highlight'
): ClutchHighlightWindow {
  const dur = Number.isFinite(rawDurationSec) && rawDurationSec > 1.0 ? Math.max(6, Math.min(450, rawDurationSec)) : 90;
  const targetLen = Math.min(22, Math.max(10, Math.min(18, dur * 0.45)));
  const list = Array.isArray(inflections) ? inflections : [];
  let best: (typeof list)[number] | null = null;
  let bestT = NaN;
  let bestMag = -1;
  for (const inf of list) {
    const rawT = inf ? Number(inf.tSec ?? inf.timeSec) : NaN;
    if (!inf || !Number.isFinite(rawT)) continue;
    const mag = Math.abs(Number(inf.deltaFog) || 0);
    if (mag > bestMag || (mag === bestMag && (Number(inf.deltaFog) || 0) > (Number(best?.deltaFog) || 0))) {
      bestMag = mag;
      best = inf;
      bestT = rawT;
    }
  }

  let anchorSec = Math.min(dur * 0.6, Math.max(dur * 0.35, dur - 12));
  let headline = fallbackLabel;

  if (best && Number.isFinite(bestT)) {
    anchorSec = Math.max(2, Math.min(Math.max(2, dur - 2), bestT));
    const evPct = Math.round((Number(best.deltaFog) || 0) * 100);
    const evStr = evPct >= 0 ? `+${evPct}% EV` : `${evPct}% Swing`;
    const detail = String(best.headline || best.kind || 'Turning Point').trim();
    headline = `⚡ ${evStr} · ${detail}`.slice(0, 62);
  }

  let startSec = Math.max(0, Math.round((anchorSec - targetLen * 0.58) * 10) / 10);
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
