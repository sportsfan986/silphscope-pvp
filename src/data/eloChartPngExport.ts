import type { WebAppThemePalette } from '../components/AppThemeAndModels';
import type {
  EloTrajectorySeries,
  LeadStatePerformanceSummary,
  LeagueFormatClassification,
  LuckVsSkillSeries
} from './eloTiltAnalytics';

// =============================================================================
// SilphScope PvP — High-DPI PNG Export & Share Engine for ELO & Luck/WAE Charts
// 100% client-side offscreen <canvas> rendering (2x Retina, 11-theme WCAG AA+)
// Note: Do NOT re-export from gblData.ts to avoid circular imports.
// =============================================================================

export type EloChartExportKind = 'trajectory' | 'luck_vs_skill' | 'lead_state' | 'season_snapshot';

export interface EloChartPngExportOptions {
  kind: EloChartExportKind;
  activeTheme: WebAppThemePalette;
  scopeLabel: string;
  wins: number;
  losses: number;
  chartMode: 'elo' | 'winrate';
  trajectory: EloTrajectorySeries;
  luckSeries?: LuckVsSkillSeries | null;
  luckWindowLabel?: string;
  leadState?: LeadStatePerformanceSummary | null;
  trajSvgEl?: SVGSVGElement | null;
  luckSvgEl?: SVGSVGElement | null;
  leadSvgEl?: SVGSVGElement | null;
}

export function formatEloExportScopeLabel(
  timeframe: string,
  currentSeasonName: string,
  leagueFilter?: string
): string {
  const tf = (timeframe || 'ALL').trim().toUpperCase();
  const baseLabel =
    tf === 'DAY'
      ? 'Today'
      : tf === 'YESTERDAY'
      ? 'Yesterday'
      : tf === 'WEEK'
      ? 'Last 7 Days'
      : tf === 'CURRENT_MONTH'
      ? 'This Month'
      : tf === 'LAST_30_DAYS'
      ? 'Last 30 Days'
      : tf === 'CURRENT_SEASON'
      ? (currentSeasonName || 'Current Season').trim()
      : tf === 'PREVIOUS_SEASON'
      ? 'Previous Season'
      : 'All-Time';

  const rawLg = (leagueFilter || '').trim();
  const upperLg = rawLg.toUpperCase();
  if (!rawLg || upperLg === 'ALL' || upperLg === 'ALL LEAGUES' || upperLg === 'ALL_LEAGUES') {
    return baseLabel;
  }

  let cleanLg = rawLg.replace(/\s*\(\d{3,5}\)/g, '').trim();
  if (cleanLg.toUpperCase().startsWith('TIER:')) {
    const t = cleanLg.slice(5).trim().toUpperCase();
    cleanLg =
      t === 'GREAT'
        ? 'Great League'
        : t === 'ULTRA'
        ? 'Ultra League'
        : t === 'MASTER'
        ? 'Master League'
        : t === 'LITTLE'
        ? 'Little Cup'
        : cleanLg;
  } else if (cleanLg.toUpperCase() === 'OLD_CUPS') {
    cleanLg = 'Older Cups';
  }
  return cleanLg ? `${baseLabel} · ${cleanLg}` : baseLabel;
}

export function buildEloExportFilename(
  kind: EloChartExportKind,
  scopeLabel: string,
  nowMs: number = Date.now()
): string {
  const kindSlug =
    kind === 'trajectory'
      ? 'elo-trajectory'
      : kind === 'luck_vs_skill'
      ? 'luck-vs-skill'
      : kind === 'lead_state'
      ? 'lead-state'
      : 'season-snapshot';
  const scopeSlug =
    (scopeLabel || 'season')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28)
      .replace(/-+$/g, '') || 'season';

  const d = new Date(nowMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `silphscope-${kindSlug}-${scopeSlug}-${yyyy}-${mm}-${dd}.png`;
}

function getFormatColor(fmt: LeagueFormatClassification, isLight: boolean): string {
  return isLight ? fmt.colorLight : fmt.colorDark;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function fillAndStrokeCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth: number = 1
) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number = 3
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped === rest ? clipped : `${clipped}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

async function serializeSvgToImage(
  svgEl: SVGSVGElement,
  targetW: number,
  targetH: number
): Promise<HTMLImageElement> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(targetW));
  clone.setAttribute('height', String(targetH));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${targetW} ${targetH}`);
  }
  clone.style.fontFamily =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize SVG chart image.'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderEloChartCardToPngBlob(
  opts: EloChartPngExportOptions
): Promise<Blob> {
  const {
    kind,
    activeTheme,
    scopeLabel,
    wins,
    losses,
    chartMode,
    trajectory,
    luckSeries,
    luckWindowLabel,
    leadState,
    trajSvgEl,
    luckSvgEl,
    leadSvgEl
  } = opts;

  const isLight = activeTheme.isLight;
  const posHex = isLight ? '#047857' : '#34D399';
  const negHex = isLight ? '#BE123C' : '#FB7185';
  const warnHex = isLight ? '#B45309' : '#FBBF24';
  const infoHex = isLight ? '#0369A1' : '#38BDF8';
  const fontSans =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const includeTraj = (kind === 'trajectory' || kind === 'season_snapshot') && Boolean(trajSvgEl);
  const includeLuck =
    (kind === 'luck_vs_skill' || kind === 'season_snapshot') &&
    Boolean(luckSvgEl) &&
    Boolean(luckSeries && luckSeries.points.length > 0);
  const includeLead =
    kind === 'lead_state' &&
    Boolean(leadSvgEl) &&
    Boolean(leadState && leadState.totalRankedGames > 0);
  const includeLeadStrip =
    (kind === 'season_snapshot' || kind === 'luck_vs_skill') &&
    Boolean(leadState && leadState.totalRankedGames > 0);

  if (!includeTraj && !includeLuck && !includeLead) {
    throw new Error('No visible chart SVG is ready to export yet.');
  }

  const [trajImg, luckImg, leadImg] = await Promise.all([
    includeTraj && trajSvgEl ? serializeSvgToImage(trajSvgEl, 840, 290) : Promise.resolve(null),
    includeLuck && luckSvgEl ? serializeSvgToImage(luckSvgEl, 840, 236) : Promise.resolve(null),
    includeLead && leadSvgEl ? serializeSvgToImage(leadSvgEl, 840, 228) : Promise.resolve(null)
  ]);

  const cardW = 920;
  const outerPad = 24;
  const contentW = cardW - outerPad * 2;
  const chartBoxW = contentW;
  const trajSvgDrawW = chartBoxW - 16;
  const trajSvgDrawH = Math.round((trajSvgDrawW * 290) / 840);
  const trajBoxH = trajSvgDrawH + 16;

  const luckSvgDrawW = chartBoxW - 16;
  const luckSvgDrawH = Math.round((luckSvgDrawW * 236) / 840);
  const luckBoxH = luckSvgDrawH + 16;

  const leadSvgDrawW = chartBoxW - 16;
  const leadSvgDrawH = Math.round((leadSvgDrawW * 228) / 840);
  const leadBoxH = leadSvgDrawH + 16;

  // Measure helper canvas for pill wrapping & verdict lines before allocating final 2x canvas
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  // Pre-compute wrapped League Impact pills layout
  interface ImpactPillLayout {
    text: string;
    eloSuffix: string;
    eloColor: string;
    symbolColor: string;
    symbol: string;
    recordSuffix: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const pillLayouts: ImpactPillLayout[] = [];
  let impactSectionH = 0;
  if (includeTraj && trajectory.leagueImpacts.length > 0) {
    mCtx.font = `700 11px ${fontSans}`;
    const labelW = mCtx.measureText('LEAGUE IMPACT: ').width;
    let curX = labelW + 6;
    let curY = 0;
    const pillH = 24;
    const gapX = 8;
    const gapY = 6;
    for (const row of trajectory.leagueImpacts) {
      const sym = row.format.symbol;
      const namePart = row.format.shortLabel;
      const eloSuffix =
        row.netEloDelta !== null
          ? ` ${row.netEloDelta >= 0 ? `+${row.netEloDelta}` : row.netEloDelta} ELO`
          : '';
      const recordSuffix = ` (${row.winPct}% · ${row.wins}W-${row.losses}L)`;
      const fullW = Math.ceil(
        18 +
          mCtx.measureText(`${sym} ${namePart}`).width +
          (eloSuffix ? mCtx.measureText(eloSuffix).width : 0) +
          mCtx.measureText(recordSuffix).width
      );
      if (curX + fullW > contentW && curX > 0) {
        curX = 0;
        curY += pillH + gapY;
      }
      pillLayouts.push({
        text: namePart,
        eloSuffix,
        eloColor: (row.netEloDelta ?? 0) >= 0 ? posHex : negHex,
        symbolColor: getFormatColor(row.format, isLight),
        symbol: sym,
        recordSuffix,
        x: curX,
        y: curY,
        w: fullW,
        h: pillH
      });
      curX += fullW + gapX;
    }
    impactSectionH = curY + pillH + 10;
  }

  let verdictDetailLines: string[] = [];
  let verdictBoxH = 0;
  if (includeLuck && luckSeries) {
    mCtx.font = `500 11.5px ${fontSans}`;
    verdictDetailLines = wrapCanvasText(mCtx, luckSeries.rolling25Verdict.detail, contentW - 28, 3);
    verdictBoxH = 30 + verdictDetailLines.length * 16 + 10;
  }

  let leadDiagLines: string[] = [];
  let leadDiagBoxH = 0;
  if (includeLead && leadState) {
    mCtx.font = `500 11.5px ${fontSans}`;
    leadDiagLines = wrapCanvasText(mCtx, leadState.diagnosticSummary, contentW - 28, 2);
    leadDiagBoxH = 28 + leadDiagLines.length * 16 + 8;
  }

  const leadStripH = includeLeadStrip ? 74 : 0;
  const luckSubSplitH = includeLuck && luckSeries ? 24 : 0;

  // Compute exact dynamic height
  let cardH = outerPad;
  const headerH = 66;
  cardH += headerH + 12;

  if (includeTraj) {
    cardH += trajBoxH + 10;
    cardH += impactSectionH;
  }
  if (includeTraj && includeLuck) {
    cardH += 14;
  }
  if (includeLuck && luckSeries) {
    if (kind === 'season_snapshot') {
      cardH += 26;
    }
    cardH += verdictBoxH + 10;
    cardH += 24; // legend row
    cardH += luckSubSplitH;
    cardH += luckBoxH + 8;
  }
  if (includeLead && leadState) {
    cardH += leadDiagBoxH + 10;
    cardH += leadBoxH + 10;
    cardH += 82; // 3-zone summary grid
  }
  if (includeLeadStrip) {
    cardH += leadStripH + 8;
  }
  const footerH = 32;
  cardH += footerH + outerPad;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = cardH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create PNG canvas rendering context.');
  }
  ctx.scale(scale, scale);

  // Outer card background + subtle border
  ctx.fillStyle = activeTheme.bgHex;
  ctx.fillRect(0, 0, cardW, cardH);
  fillAndStrokeCard(
    ctx,
    8,
    8,
    cardW - 16,
    cardH - 16,
    18,
    activeTheme.cardHex,
    activeTheme.borderHex,
    1.5
  );

  let y = outerPad + 4;
  const totalGames = wins + losses;
  const winPct = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  // Header Title
  const titleText =
    kind === 'season_snapshot'
      ? 'Season ELO & Skill Snapshot'
      : kind === 'luck_vs_skill'
      ? 'Matchmaking Luck (BMF v2) vs. Skill (WAE & EQ)'
      : kind === 'lead_state'
      ? '3-Zone Lead-State Performance'
      : chartMode === 'elo'
      ? 'Season ELO Trajectory'
      : 'Filtered Win% Trajectory';

  ctx.textBaseline = 'top';
  ctx.fillStyle = activeTheme.textPrimaryHex;
  ctx.font = `800 20px ${fontSans}`;
  ctx.fillText(titleText, outerPad, y);

  // Right-aligned stat badge pill
  const statParts: string[] = [];
  if (includeTraj && trajectory.netSeasonEloDelta !== null && chartMode === 'elo') {
    const dStr =
      trajectory.netSeasonEloDelta >= 0
        ? `+${trajectory.netSeasonEloDelta}`
        : String(trajectory.netSeasonEloDelta);
    statParts.push(
      `${dStr} ELO${trajectory.peakVerifiedElo ? ` · Peak ${trajectory.peakVerifiedElo}` : ''}`
    );
  }
  if (includeLuck && luckSeries) {
    const wStr = `${luckSeries.finalSkillWae >= 0 ? '+' : ''}${luckSeries.finalSkillWae.toFixed(2)}W`;
    const bStr = luckSeries.avgBmfPct !== null ? ` · BMF ${luckSeries.avgBmfPct}%` : '';
    const eqStr = luckSeries.avgEq !== null ? ` · EQ ${luckSeries.avgEq}` : '';
    const timStr = luckSeries.timingOptPct !== null ? ` · Tim ${luckSeries.timingOptPct}%` : '';
    statParts.push(`Skill ${wStr}${bStr}${eqStr}${timStr}`);
  } else if (includeLead && leadState) {
    const wStr =
      leadState.overallAvgWaePct !== null
        ? `${leadState.overallAvgWaePct >= 0 ? '+' : ''}${leadState.overallAvgWaePct}% WAE`
        : '';
    const eqStr = leadState.overallAvgEq !== null ? `EQ ${leadState.overallAvgEq}` : '';
    const timStr =
      leadState.overallTimingOptPct !== null ? `Tim ${leadState.overallTimingOptPct}%` : '';
    const parts = [wStr, eqStr, timStr].filter(Boolean);
    if (parts.length > 0) statParts.push(parts.join(' · '));
  }
  if (statParts.length > 0) {
    const badgeTxt = statParts.join('  |  ');
    ctx.font = `700 11.5px ${fontMono}`;
    const badgeW = Math.min(460, Math.ceil(ctx.measureText(badgeTxt).width) + 22);
    const badgeH = 26;
    const bx = cardW - outerPad - badgeW;
    const badgeColor =
      includeTraj && trajectory.netSeasonEloDelta !== null && chartMode === 'elo'
        ? trajectory.netSeasonEloDelta >= 0
          ? posHex
          : negHex
        : luckSeries && luckSeries.finalSkillWae >= 0
        ? posHex
        : includeLead && (leadState?.overallAvgWaePct ?? 0) >= 0
        ? posHex
        : warnHex;
    fillAndStrokeCard(ctx, bx, y, badgeW, badgeH, 8, activeTheme.cardAltHex, badgeColor, 1.2);
    ctx.fillStyle = badgeColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, bx + 11, y + badgeH / 2 + 0.5, badgeW - 22);
    ctx.textBaseline = 'top';
  }

  // Scope & W-L subtitle
  ctx.font = `600 12.5px ${fontSans}`;
  ctx.fillStyle = activeTheme.textSecondaryHex;
  const subText = `${scopeLabel}  •  ${wins}W–${losses}L (${winPct}% across ${totalGames} battles)`;
  ctx.fillText(subText, outerPad, y + 28);

  // Accent divider
  ctx.strokeStyle = activeTheme.borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(outerPad, y + 54);
  ctx.lineTo(cardW - outerPad, y + 54);
  ctx.stroke();

  y += headerH + 12;

  // Trajectory Section
  if (includeTraj && trajImg) {
    fillAndStrokeCard(
      ctx,
      outerPad,
      y,
      chartBoxW,
      trajBoxH,
      12,
      activeTheme.cardAltHex,
      activeTheme.borderHex,
      1
    );
    ctx.drawImage(trajImg, outerPad + 8, y + 8, trajSvgDrawW, trajSvgDrawH);
    y += trajBoxH + 10;

    if (pillLayouts.length > 0) {
      ctx.font = `700 10.5px ${fontSans}`;
      ctx.fillStyle = activeTheme.textSecondaryHex;
      ctx.textBaseline = 'middle';
      ctx.fillText('LEAGUE IMPACT:', outerPad, y + 12);

      ctx.font = `700 11px ${fontSans}`;
      for (const pill of pillLayouts) {
        const px = outerPad + pill.x;
        const py = y + pill.y;
        fillAndStrokeCard(
          ctx,
          px,
          py,
          pill.w,
          pill.h,
          8,
          activeTheme.cardAltHex,
          activeTheme.borderHex,
          1
        );
        let tx = px + 9;
        const cy = py + pill.h / 2 + 0.5;
        ctx.fillStyle = pill.symbolColor;
        ctx.fillText(pill.symbol, tx, cy);
        tx += ctx.measureText(`${pill.symbol} `).width;

        ctx.fillStyle = activeTheme.textPrimaryHex;
        ctx.fillText(pill.text, tx, cy);
        tx += ctx.measureText(pill.text).width;

        if (pill.eloSuffix) {
          ctx.fillStyle = pill.eloColor;
          ctx.fillText(pill.eloSuffix, tx, cy);
          tx += ctx.measureText(pill.eloSuffix).width;
        }
        ctx.fillStyle = activeTheme.textSecondaryHex;
        ctx.fillText(pill.recordSuffix, tx, cy);
      }
      ctx.textBaseline = 'top';
      y += impactSectionH;
    }
  }

  if (includeTraj && includeLuck) {
    y += 14;
  }

  // Luck vs. Skill Section
  if (includeLuck && luckSeries && luckImg) {
    if (kind === 'season_snapshot') {
      ctx.font = `800 14px ${fontSans}`;
      ctx.fillStyle = activeTheme.textPrimaryHex;
      ctx.fillText(
        `Matchmaking Luck (BMF v2) vs. Skill (WAE & EQ)${
          luckWindowLabel ? ` · ${luckWindowLabel}` : ''
        }`,
        outerPad,
        y
      );
      y += 26;
    }

    const vKind = luckSeries.rolling25Verdict.kind;
    const vCol =
      vKind === 'UNLUCKY_STRONG_PLAY' || vKind === 'SKILL_SURGE'
        ? posHex
        : vKind === 'LUCKY_SLOPPY_PLAY' || vKind === 'EXECUTION_DIP'
        ? warnHex
        : infoHex;
    fillAndStrokeCard(
      ctx,
      outerPad,
      y,
      contentW,
      verdictBoxH,
      10,
      activeTheme.cardAltHex,
      vCol,
      1.2
    );
    ctx.font = `800 12.5px ${fontSans}`;
    ctx.fillStyle = vCol;
    ctx.fillText(luckSeries.rolling25Verdict.headline, outerPad + 14, y + 10);

    ctx.font = `500 11.5px ${fontSans}`;
    ctx.fillStyle = activeTheme.textPrimaryHex;
    verdictDetailLines.forEach((line, idx) => {
      ctx.fillText(line, outerPad + 14, y + 30 + idx * 16);
    });
    y += verdictBoxH + 10;

    // Legend row
    ctx.font = `700 11.5px ${fontSans}`;
    const legActual = `━━ Actual Net: ${luckSeries.finalActualNet >= 0 ? '+' : ''}${luckSeries.finalActualNet.toFixed(2)} W`;
    const legLuck = `┄┄ BMF v2 Luck: ${luckSeries.finalLuckNet >= 0 ? '+' : ''}${luckSeries.finalLuckNet.toFixed(2)} W${
      luckSeries.avgBmfPct !== null ? ` (${luckSeries.avgBmfPct}% avg)` : ''
    }`;
    const legSkill = `━━ Total WAE: ${luckSeries.finalSkillWae >= 0 ? '+' : ''}${luckSeries.finalSkillWae.toFixed(2)} W${
      luckSeries.avgWaePct !== null
        ? ` (${luckSeries.avgWaePct >= 0 ? '+' : ''}${luckSeries.avgWaePct}%)`
        : ''
    }`;

    let lx = outerPad;
    ctx.fillStyle = activeTheme.textPrimaryHex;
    ctx.fillText(legActual, lx, y);
    lx += ctx.measureText(legActual).width + 20;

    ctx.fillStyle = warnHex;
    ctx.fillText(legLuck, lx, y);
    lx += ctx.measureText(legLuck).width + 20;

    ctx.fillStyle = posHex;
    ctx.fillText(legSkill, lx, y);
    y += 24;

    // Zero-gap Sub-split + Decision EQ + Timing row
    ctx.font = `600 11px ${fontMono}`;
    const fmtS = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}W`;
    const subParts: string[] = [
      `Lead ${fmtS(luckSeries.finalLeadLuckNet)} + Back ${fmtS(luckSeries.finalBacklineLuckNet)}`,
      `Align ${fmtS(luckSeries.finalAlignFlipWae)} + Close ${fmtS(luckSeries.finalCloseoutWae)}`
    ];
    if (luckSeries.avgEq !== null) subParts.push(`🧠 EQ ${luckSeries.avgEq}/100`);
    if (luckSeries.timingOptPct !== null) subParts.push(`⏱️ Tim ${luckSeries.timingOptPct}% (${luckSeries.timingGrade})`);
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.fillText(subParts.join('  •  '), outerPad, y);
    y += 24;

    fillAndStrokeCard(
      ctx,
      outerPad,
      y,
      chartBoxW,
      luckBoxH,
      12,
      activeTheme.cardAltHex,
      activeTheme.borderHex,
      1
    );
    ctx.drawImage(luckImg, outerPad + 8, y + 8, luckSvgDrawW, luckSvgDrawH);
    y += luckBoxH + 8;
  }

  // Standalone 3-Zone Lead-State Section
  if (includeLead && leadState && leadImg) {
    fillAndStrokeCard(
      ctx,
      outerPad,
      y,
      contentW,
      leadDiagBoxH,
      10,
      activeTheme.cardAltHex,
      infoHex,
      1.2
    );
    ctx.font = `800 12px ${fontSans}`;
    ctx.fillStyle = infoHex;
    ctx.fillText('🎯 Lead-State Diagnosis', outerPad + 14, y + 9);
    ctx.font = `500 11.5px ${fontSans}`;
    ctx.fillStyle = activeTheme.textPrimaryHex;
    leadDiagLines.forEach((line, idx) => {
      ctx.fillText(line, outerPad + 14, y + 27 + idx * 16);
    });
    y += leadDiagBoxH + 10;

    fillAndStrokeCard(
      ctx,
      outerPad,
      y,
      chartBoxW,
      leadBoxH,
      12,
      activeTheme.cardAltHex,
      activeTheme.borderHex,
      1
    );
    ctx.drawImage(leadImg, outerPad + 8, y + 8, leadSvgDrawW, leadSvgDrawH);
    y += leadBoxH + 10;

    const colGap = 12;
    const zBoxW = (contentW - colGap * 2) / 3;
    const zBoxH = 74;
    leadState.zones.forEach((z, idx) => {
      const zx = outerPad + idx * (zBoxW + colGap);
      const zCol = (z.avgWaePct ?? 0) >= 0 ? posHex : negHex;
      fillAndStrokeCard(
        ctx,
        zx,
        y,
        zBoxW,
        zBoxH,
        10,
        activeTheme.cardAltHex,
        activeTheme.borderHex,
        1
      );
      ctx.font = `800 11.5px ${fontSans}`;
      ctx.fillStyle = activeTheme.textPrimaryHex;
      ctx.fillText(`${z.icon} ${z.label} (${z.sharePct}%)`, zx + 10, y + 8);
      ctx.font = `700 11px ${fontMono}`;
      ctx.fillStyle = infoHex;
      ctx.fillText(
        `WR ${z.actualWinPct ?? '—'}% vs BMF ${z.expectedBmfPct ?? '—'}% (n=${z.battlesCount})`,
        zx + 10,
        y + 28
      );
      ctx.fillStyle = z.avgWaePct !== null ? zCol : activeTheme.textSecondaryHex;
      const waeS = z.avgWaePct !== null ? `${z.avgWaePct >= 0 ? '+' : ''}${z.avgWaePct}%` : '—';
      const eqS = z.avgEq !== null ? `EQ ${z.avgEq}` : 'EQ —';
      const timS = z.timingOptPct !== null ? `Tim ${z.timingOptPct}%` : 'Tim —';
      ctx.fillText(`WAE ${waeS} · ${eqS} · ${timS}`, zx + 10, y + 48);
    });
    y += zBoxH + 8;
  }

  // Embedded 3-Zone Lead-State Strip inside Season Snapshot / Luck vs. Skill PNGs
  if (includeLeadStrip && leadState) {
    const colGap = 10;
    const zBoxW = (contentW - colGap * 2) / 3;
    ctx.font = `800 10.5px ${fontSans}`;
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.fillText('3-ZONE LEAD-STATE SPLIT (ACTUAL WR VS BMF v2 · WAE · EQ)', outerPad, y + 2);
    const stripY = y + 18;
    const zBoxH = 50;
    leadState.zones.forEach((z, idx) => {
      const zx = outerPad + idx * (zBoxW + colGap);
      fillAndStrokeCard(
        ctx,
        zx,
        stripY,
        zBoxW,
        zBoxH,
        8,
        activeTheme.cardAltHex,
        activeTheme.borderHex,
        1
      );
      ctx.font = `700 10.5px ${fontSans}`;
      ctx.fillStyle = activeTheme.textPrimaryHex;
      ctx.fillText(`${z.icon} ${z.label.replace(' Lead', '')} (${z.sharePct}%, n=${z.battlesCount})`, zx + 9, stripY + 7);
      ctx.font = `700 10.5px ${fontMono}`;
      const waeS = z.avgWaePct !== null ? `${z.avgWaePct >= 0 ? '+' : ''}${z.avgWaePct}%` : '—';
      const eqS = z.avgEq !== null ? ` · EQ ${z.avgEq}` : '';
      ctx.fillStyle = z.avgWaePct !== null && z.avgWaePct < 0 ? negHex : posHex;
      ctx.fillText(`WR ${z.actualWinPct ?? '—'}% vs ${z.expectedBmfPct ?? '—'}% · WAE ${waeS}${eqS}`, zx + 9, stripY + 26);
    });
    y += leadStripH + 8;
  }

  // Footer
  ctx.strokeStyle = activeTheme.borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(outerPad, cardH - outerPad - 22);
  ctx.lineTo(cardW - outerPad, cardH - outerPad - 22);
  ctx.stroke();

  const dateLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  ctx.font = `600 11px ${fontSans}`;
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.textBaseline = 'middle';
  ctx.fillText('● Open   ◆ Mega   ▲ Limited Cup', outerPad, cardH - outerPad - 6);

  const rightBrand = `SilphScope PvP  •  silphscopepvp.com  •  ${dateLabel}`;
  const rw = ctx.measureText(rightBrand).width;
  ctx.fillStyle = activeTheme.accentHex;
  ctx.fillText(rightBrand, cardW - outerPad - rw, cardH - outerPad - 6);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((res) => resolve(res), 'image/png');
  });
  if (!blob) {
    throw new Error('Failed to encode PNG image blob.');
  }
  return blob;
}

export function downloadPngBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyPngBlobToClipboard(
  blob: Blob
): Promise<{ ok: boolean; message: string }> {
  const ClipboardItemCtor = (
    window as unknown as { ClipboardItem?: typeof ClipboardItem }
  ).ClipboardItem;
  if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || !ClipboardItemCtor) {
    return {
      ok: false,
      message: 'Clipboard PNG copy is not supported in this browser — use Save PNG instead.'
    };
  }
  try {
    await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
    return { ok: true, message: '📋 PNG chart copied to clipboard!' };
  } catch {
    return {
      ok: false,
      message: 'Clipboard image permission denied — use Save PNG or Share instead.'
    };
  }
}

export async function sharePngBlob(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<{ ok: boolean; shared: boolean; message: string }> {
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title, text });
      return { ok: true, shared: true, message: '📤 Shared PNG chart!' };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: true, shared: false, message: 'Share cancelled.' };
    }
  }
  downloadPngBlob(blob, filename);
  return {
    ok: true,
    shared: false,
    message: `📥 Native file sharing unavailable here — downloaded ${filename}`
  };
}
