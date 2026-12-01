import type { WebAppThemePalette } from '../components/AppThemeAndModels';
import type { GblWrappedSummary, TeamCardSummary } from './creatorCardsAnalytics';
import { resolvePokemonSpriteSpec } from './pokemonSprites';

// =============================================================================
// SilphScope PvP — High-DPI PNG Exporter for #8 Team Cards & GBL Wrapped
// 2x Retina offscreen <canvas> with CORS-safe real HOME/Dex sprites + Shadow Aura
// Note: Do NOT re-export from gblData.ts to avoid circular imports.
// =============================================================================

const CORS_SPRITE_IMG_CACHE: Map<string, HTMLImageElement | null> = new Map();

function loadSingleCorsImage(url: string, timeoutMs: number = 3000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let done = false;
    const finish = (res: HTMLImageElement | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(res);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

export async function loadCorsSafePokemonSprite(
  rawName: string,
  explicitShadow?: boolean
): Promise<{
  img: HTMLImageElement | null;
  isShadow: boolean;
  primaryColor: string;
  monogram: string;
}> {
  const spec = resolvePokemonSpriteSpec(rawName, explicitShadow);
  const cacheKey = `${spec.slug}|${spec.dex || 0}|${spec.isShadow}`;
  if (CORS_SPRITE_IMG_CACHE.has(cacheKey)) {
    return {
      img: CORS_SPRITE_IMG_CACHE.get(cacheKey) || null,
      isShadow: spec.isShadow,
      primaryColor: spec.primaryColor,
      monogram: spec.monogram
    };
  }

  const candidates: string[] = [];
  if (spec.dex && spec.dex > 0 && spec.slug === spec.baseSlug) {
    candidates.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${spec.dex}.png`);
  }
  if (spec.slug) {
    candidates.push(`https://api.silphscopepvp.com/v1/sprites/proxy?slug=${encodeURIComponent(spec.slug)}`);
  }
  if (spec.baseSlug && spec.baseSlug !== spec.slug) {
    candidates.push(`https://api.silphscopepvp.com/v1/sprites/proxy?slug=${encodeURIComponent(spec.baseSlug)}`);
  }
  if (spec.dex && spec.dex > 0) {
    candidates.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${spec.dex}.png`);
    candidates.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${spec.dex}.png`);
  }

  let loaded: HTMLImageElement | null = null;
  for (const url of candidates) {
    loaded = await loadSingleCorsImage(url, 3200);
    if (loaded) break;
  }
  CORS_SPRITE_IMG_CACHE.set(cacheKey, loaded);
  return {
    img: loaded,
    isShadow: spec.isShadow,
    primaryColor: spec.primaryColor,
    monogram: spec.monogram
  };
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

function drawShadowAuraAndFlames(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  const auraR = radius * 1.48;
  const g = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, auraR);
  g.addColorStop(0, 'rgba(192, 132, 252, 0.72)');
  g.addColorStop(0.5, 'rgba(147, 51, 234, 0.36)');
  g.addColorStop(1, 'rgba(126, 34, 206, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();

  const wisps = [
    { ox: -0.62, oy: 0.35, w: 0.34, h: 0.85, c: 'rgba(168, 85, 247, 0.55)' },
    { ox: 0.62, oy: 0.32, w: 0.32, h: 0.8, c: 'rgba(192, 132, 252, 0.50)' },
    { ox: -0.25, oy: 0.18, w: 0.42, h: 1.05, c: 'rgba(147, 51, 234, 0.44)' },
    { ox: 0.28, oy: 0.22, w: 0.38, h: 0.95, c: 'rgba(216, 180, 254, 0.42)' }
  ];
  for (const wp of wisps) {
    const bx = cx + wp.ox * radius;
    const by = cy + wp.oy * radius;
    const tipY = by - wp.h * radius;
    const hw = wp.w * radius;
    ctx.fillStyle = wp.c;
    ctx.beginPath();
    ctx.moveTo(bx - hw * 0.6, by);
    ctx.quadraticCurveTo(bx - hw, (by + tipY) * 0.52, bx, tipY);
    ctx.quadraticCurveTo(bx + hw, (by + tipY) * 0.58, bx + hw * 0.6, by);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCanvasPokemonSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  sprite: { img: HTMLImageElement | null; isShadow: boolean; primaryColor: string; monogram: string },
  theme: WebAppThemePalette,
  opts?: { isBestBuddy?: boolean; hideBadges?: boolean }
) {
  const radius = size * 0.5;
  if (sprite.isShadow) {
    drawShadowAuraAndFlames(ctx, cx, cy, radius);
  }

  if (sprite.img) {
    ctx.save();
    if (sprite.isShadow) {
      ctx.shadowColor = 'rgba(168, 85, 247, 0.95)';
      ctx.shadowBlur = Math.max(6, size * 0.24);
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = Math.max(4, size * 0.14);
      ctx.shadowOffsetY = 2;
    }
    ctx.drawImage(sprite.img, cx - size / 2, cy - size / 2, size, size);
    ctx.restore();
  } else {
    ctx.fillStyle = `${sprite.primaryColor}33`;
    ctx.strokeStyle = sprite.primaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.textPrimaryHex;
    ctx.font = `800 ${Math.round(radius * 0.62)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sprite.monogram, cx, cy + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  if (sprite.isShadow && !opts?.hideBadges) {
    const br = Math.max(6.5, size * 0.155);
    const bx = cx + size * 0.36;
    const by = cy + size * 0.34;
    ctx.fillStyle = '#2E1065';
    ctx.strokeStyle = '#D8B4FE';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E879F9';
    ctx.beginPath();
    ctx.moveTo(bx, by - br * 0.62);
    ctx.quadraticCurveTo(bx + br * 0.55, by + br * 0.1, bx, by + br * 0.58);
    ctx.quadraticCurveTo(bx - br * 0.55, by + br * 0.1, bx, by - br * 0.62);
    ctx.fill();
  }

  if (opts?.isBestBuddy && !opts?.hideBadges) {
    const bw = Math.max(32, size * 0.48);
    const rx = cx - size * 0.52;
    const ry = cy - size * 0.48;
    fillAndStrokeCard(ctx, rx, ry, bw, 16, 6, '#FACC15', '#B45309', 1.2);
    ctx.fillStyle = '#050810';
    ctx.font = '800 9.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Lv51', rx + bw / 2, ry + 8.5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
}

export function buildTeamCardFilename(teamName: string, nowMs: number = Date.now()): string {
  const slug =
    (teamName || 'team')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 26)
      .replace(/-+$/g, '') || 'team';
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `silphscope-team-${slug}-${y}-${m}-${day}.png`;
}

export function buildGblWrappedFilename(
  scopeLabel: string,
  format: '9:16' | '4:5',
  nowMs: number = Date.now()
): string {
  const slug =
    (scopeLabel || 'season')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24)
      .replace(/-+$/g, '') || 'season';
  const ratioSlug = format === '9:16' ? '9x16' : '4x5';
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `silphscope-wrapped-${ratioSlug}-${slug}-${y}-${m}-${day}.png`;
}

export async function renderTeamCardVariantAToPngBlob(
  summary: TeamCardSummary,
  activeTheme: WebAppThemePalette
): Promise<Blob> {
  const isLight = activeTheme.isLight;
  const posHex = isLight ? '#047857' : '#34D399';
  const negHex = isLight ? '#BE123C' : '#FB7185';
  const warnHex = isLight ? '#B45309' : '#FBBF24';
  const fontSans =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const sprites = await Promise.all(
    summary.slots.map((s) => loadCorsSafePokemonSprite(s.rawName, s.isShadow))
  );

  // Variant A: 16:10 (920x575 logical -> 1840x1150 2x Retina)
  const cardW = 920;
  const cardH = 575;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = cardH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.scale(scale, scale);

  const pad = 26;
  const innerW = cardW - pad * 2;
  ctx.fillStyle = activeTheme.bgHex;
  ctx.fillRect(0, 0, cardW, cardH);
  fillAndStrokeCard(
    ctx,
    8,
    8,
    cardW - 16,
    cardH - 16,
    20,
    activeTheme.cardHex,
    activeTheme.borderHex,
    1.8
  );

  // Header
  ctx.textBaseline = 'top';
  ctx.fillStyle = activeTheme.textPrimaryHex;
  ctx.font = `800 22px ${fontSans}`;
  ctx.fillText(`⚔️ ${summary.teamName}  ·  ${summary.leagueLabel} (${summary.archetype})`, pad, pad, 560);

  const eloStr =
    summary.netEloDelta !== null
      ? ` · ${summary.netEloDelta >= 0 ? '+' : ''}${summary.netEloDelta} ELO`
      : '';
  const recordTxt =
    summary.wins + summary.losses > 0
      ? `${summary.wins}W–${summary.losses}L (${summary.winPct}%)${eloStr}`
      : `Sim EV ${summary.simEvBr} BR · ${summary.topMetaWinsCount}/${summary.topMetaTargetsTotal} Core`;
  ctx.font = `800 13px ${fontMono}`;
  const pillW = Math.min(270, Math.ceil(ctx.measureText(recordTxt).width) + 26);
  const badgeCol =
    summary.netEloDelta !== null
      ? summary.netEloDelta >= 0
        ? posHex
        : negHex
      : activeTheme.accentHex;
  fillAndStrokeCard(ctx, cardW - pad - pillW, pad - 2, pillW, 30, 9, activeTheme.cardAltHex, badgeCol, 1.5);
  ctx.fillStyle = badgeCol;
  ctx.textBaseline = 'middle';
  ctx.fillText(recordTxt, cardW - pad - pillW + 13, pad + 13, pillW - 26);

  ctx.textBaseline = 'top';
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.font = `600 12.5px ${fontSans}`;
  ctx.fillText(
    `4-Tier Meta Core: ${summary.topMetaWinsCount}/${summary.topMetaTargetsTotal} Wins (${summary.coreCoveragePct}%)  •  Sim EV: ${summary.simEvBr} BR  •  Exec Grade: ${summary.avgExecGrade}`,
    pad,
    pad + 32
  );

  ctx.strokeStyle = activeTheme.borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 56);
  ctx.lineTo(cardW - pad, pad + 56);
  ctx.stroke();

  // 3-Column Tactical Showcase Cards
  const colGap = 16;
  const colW = (innerW - colGap * 2) / 3;
  const colY = pad + 68;
  const colH = 318;

  summary.slots.forEach((slot, idx) => {
    const x = pad + idx * (colW + colGap);
    const sp = sprites[idx];
    const borderCol = slot.isShadow ? '#9333EA' : activeTheme.borderHex;
    fillAndStrokeCard(ctx, x, colY, colW, colH, 14, activeTheme.cardAltHex, borderCol, slot.isShadow ? 1.8 : 1.2);

    // Role & CP row
    fillAndStrokeCard(ctx, x + 14, colY + 14, 90, 22, 6, activeTheme.cardHex, activeTheme.accentHex, 1);
    ctx.fillStyle = activeTheme.accentHex;
    ctx.font = `800 10.5px ${fontSans}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(slot.roleLabel, x + 22, colY + 25);

    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `700 11.5px ${fontMono}`;
    ctx.textAlign = 'right';
    ctx.fillText(`CP ${slot.cp || '—'}`, x + colW - 14, colY + 25);
    ctx.textAlign = 'left';

    // Real Official Sprite + Shadow Aura / Lv51 Best Buddy
    drawCanvasPokemonSprite(ctx, x + colW / 2, colY + 96, 98, sp, activeTheme, {
      isBestBuddy: slot.isBestBuddy
    });

    // Species Name + IVs
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillStyle = slot.isShadow ? (isLight ? '#7E22CE' : '#E9D5FF') : activeTheme.textPrimaryHex;
    ctx.font = `800 16px ${fontSans}`;
    ctx.fillText(slot.displayName, x + colW / 2, colY + 156, colW - 24);

    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `600 11px ${fontMono}`;
    ctx.fillText(
      `IVs ${slot.ivs}${slot.isShadow ? ' • Shadow' : ''}${slot.isBestBuddy ? ' • Lv51' : ''}`,
      x + colW / 2,
      colY + 178,
      colW - 24
    );
    ctx.textAlign = 'left';

    // Moveset Pills
    const moves: Array<{ label: string; icon: string; isPlus: boolean }> = [
      { label: slot.fastMove, icon: '⚡', isPlus: false },
      { label: slot.chargedMove1, icon: '💥', isPlus: slot.plusMoveLevel > 0 && slot.chargedMove1.endsWith('+') },
      {
        label: slot.chargedMove2 || '—',
        icon: '💥',
        isPlus: slot.plusMoveLevel > 0 && (slot.chargedMove2.endsWith('+') || slot.plusMoveLevel >= 4)
      }
    ];
    moves.forEach((mv, mi) => {
      const my = colY + 206 + mi * 33;
      const isPlusPill = mv.isPlus || (mi > 0 && slot.plusMoveLevel > 0 && mv.label.includes('+'));
      fillAndStrokeCard(
        ctx,
        x + 14,
        my,
        colW - 28,
        26,
        7,
        activeTheme.cardHex,
        isPlusPill ? activeTheme.accentSecondaryHex : activeTheme.borderHex,
        isPlusPill ? 1.4 : 1
      );
      ctx.fillStyle = isPlusPill ? activeTheme.accentSecondaryHex : activeTheme.textPrimaryHex;
      ctx.font = `700 11.5px ${fontSans}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`${mv.icon} ${mv.label}`, x + 24, my + 13.5, colW - 48);
    });
    ctx.textBaseline = 'top';
  });

  // 4-Tile Telemetry Strip
  const stripY = colY + colH + 16;
  const tileGap = 14;
  const tileW = (innerW - tileGap * 3) / 4;
  const tileH = 82;
  const tiles = [
    {
      k: 'BMF v2 MATCHUP LUCK',
      v: summary.avgBmfPct !== null ? `${summary.avgBmfPct}% Avg Fav` : 'No Logs Yet',
      sub: summary.wins + summary.losses > 0 ? `${summary.wins}W–${summary.losses}L (${summary.winPct}%)` : 'Sim Ready',
      col: warnHex
    },
    {
      k: 'TOTAL EXECUTION WAE',
      v: summary.totalWae !== null ? `${summary.totalWae >= 0 ? '+' : ''}${summary.totalWae.toFixed(2)} Wins` : '—',
      sub: summary.avgWaePct !== null ? `${summary.avgWaePct >= 0 ? '+' : ''}${summary.avgWaePct}% / Battle` : 'Log battles for WAE',
      col: (summary.totalWae ?? 0) >= 0 ? posHex : negHex
    },
    {
      k: 'DECISION EQ & TIMING',
      v: summary.avgEq !== null ? `EQ ${summary.avgEq}/100 · ${summary.avgExecGrade}` : `Grade ${summary.avgExecGrade}`,
      sub: summary.timingOptPct !== null ? `Timing ${summary.timingOptPct}% (${summary.timingGrade})` : 'Timing —',
      col: activeTheme.accentHex
    },
    {
      k: '4-TIER META CORE & SIM',
      v: `${summary.topMetaWinsCount}/${summary.topMetaTargetsTotal} Meta (${summary.coreCoveragePct}%)`,
      sub: `Sim EV ${summary.simEvBr} BR`,
      col: activeTheme.accentSecondaryHex
    }
  ];

  tiles.forEach((tile, idx) => {
    const tx = pad + idx * (tileW + tileGap);
    fillAndStrokeCard(ctx, tx, stripY, tileW, tileH, 11, activeTheme.cardAltHex, activeTheme.borderHex, 1.1);
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `800 9.5px ${fontSans}`;
    ctx.fillText(tile.k, tx + 12, stripY + 12, tileW - 24);
    ctx.fillStyle = tile.col;
    ctx.font = `800 15px ${fontMono}`;
    ctx.fillText(tile.v, tx + 12, stripY + 32, tileW - 24);
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `600 10.5px ${fontSans}`;
    ctx.fillText(tile.sub, tx + 12, stripY + 56, tileW - 24);
  });

  // Footer with ?team= deep-link
  ctx.strokeStyle = activeTheme.borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, cardH - pad - 24);
  ctx.lineTo(cardW - pad, cardH - pad - 24);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.font = `600 10.5px ${fontMono}`;
  ctx.fillText(`🔗 Import: ${summary.teamShareUrl}`, pad, cardH - pad - 8, cardW - pad * 2 - 180);

  ctx.fillStyle = activeTheme.accentHex;
  ctx.font = `800 11px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText('SilphScope PvP  •  silphscopepvp.com', cardW - pad, cardH - pad - 8);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((r) => resolve(r), 'image/png'));
  if (!blob) throw new Error('Failed to encode Team Card PNG.');
  return blob;
}

export async function renderGblWrappedToPngBlob(
  summary: GblWrappedSummary,
  format: '9:16' | '4:5',
  activeTheme: WebAppThemePalette
): Promise<Blob> {
  const isLight = activeTheme.isLight;
  const posHex = isLight ? '#047857' : '#34D399';
  const negHex = isLight ? '#BE123C' : '#FB7185';
  const warnHex = isLight ? '#B45309' : '#FBBF24';
  const fontSans =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Preload real HOME sprites for Top Climber Trio, MVP Safe-Swap, and Nemesis Lead
  const climberMons = summary.topClimberTeam?.mons || [];
  const [climberSprites, swapSprite, nemesisSprite] = await Promise.all([
    Promise.all(climberMons.map((m) => loadCorsSafePokemonSprite(m.rawName, m.isShadow))),
    summary.mvpSafeSwap
      ? loadCorsSafePokemonSprite(summary.mvpSafeSwap.speciesRaw, summary.mvpSafeSwap.isShadow)
      : Promise.resolve(null),
    summary.nemesisLead
      ? loadCorsSafePokemonSprite(summary.nemesisLead.speciesRaw, summary.nemesisLead.isShadow)
      : Promise.resolve(null)
  ]);

  // 2x Retina logical dimensions:
  // 9:16 Story -> 540x960 logical -> 1080x1920 PNG
  // 4:5 Social -> 540x675 logical -> 1080x1350 PNG
  const isStory = format === '9:16';
  const cardW = 540;
  const cardH = isStory ? 960 : 675;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = cardH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.scale(scale, scale);

  const pad = 20;
  const innerW = cardW - pad * 2;
  ctx.fillStyle = activeTheme.bgHex;
  ctx.fillRect(0, 0, cardW, cardH);
  fillAndStrokeCard(
    ctx,
    7,
    7,
    cardW - 14,
    cardH - 14,
    18,
    activeTheme.cardHex,
    activeTheme.accentHex,
    1.8
  );

  // Header
  ctx.textBaseline = 'top';
  ctx.fillStyle = activeTheme.accentSecondaryHex;
  ctx.font = `800 11px ${fontSans}`;
  ctx.fillText(`✨ SILPHSCOPE GBL WRAPPED  •  ${summary.seasonTitle.toUpperCase()}`, pad, pad);

  const heroLine =
    summary.peakElo !== null
      ? `Peak ${summary.peakElo.toLocaleString()} ELO`
      : `${summary.winPct}% Season WR`;
  ctx.fillStyle = activeTheme.textPrimaryHex;
  ctx.font = `900 ${isStory ? 28 : 24}px ${fontSans}`;
  ctx.fillText(heroLine, pad, pad + 20);

  ctx.font = `800 11px ${fontMono}`;
  const milestoneTxt = summary.rankMilestoneLabel;
  const mW = Math.max(78, Math.ceil(ctx.measureText(milestoneTxt).width) + 20);
  fillAndStrokeCard(ctx, cardW - pad - mW, pad + 18, mW, 26, 8, activeTheme.cardAltHex, posHex, 1.3);
  ctx.fillStyle = posHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(milestoneTxt, cardW - pad - mW / 2, pad + 31.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const eloFinalSuffix =
    summary.finalElo !== null ? `  •  Final ${summary.finalElo.toLocaleString()}` : '';
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.font = `600 12px ${fontSans}`;
  ctx.fillText(
    `${summary.scopeLabel}  •  ${summary.wins}W–${summary.losses}L (${summary.winPct}% across ${summary.totalBattles} battles)${eloFinalSuffix}`,
    pad,
    pad + (isStory ? 56 : 50),
    innerW
  );

  // Mini Sparkline Card
  let y = pad + (isStory ? 84 : 74);
  const sparkH = isStory ? 116 : 84;
  fillAndStrokeCard(ctx, pad, y, innerW, sparkH, 12, activeTheme.cardAltHex, activeTheme.borderHex, 1.1);
  const deltaStr =
    summary.netEloDelta !== null
      ? `${summary.netEloDelta >= 0 ? '+' : ''}${summary.netEloDelta} Net Season ELO`
      : `${summary.wins}W–${summary.losses}L Trajectory`;
  const waeHeadStr =
    summary.finalSkillWae !== null
      ? `  •  Skill ${summary.finalSkillWae >= 0 ? '+' : ''}${summary.finalSkillWae.toFixed(1)} WAE`
      : '';
  ctx.fillStyle = (summary.netEloDelta ?? 0) >= 0 ? posHex : negHex;
  ctx.font = `800 11px ${fontMono}`;
  ctx.fillText(`${deltaStr}${waeHeadStr}`, pad + 12, y + 10);

  if (summary.sparklineValues.length >= 2) {
    const minV = Math.min(...summary.sparklineValues);
    const maxV = Math.max(...summary.sparklineValues);
    const span = Math.max(1, maxV - minV);
    const px0 = pad + 14;
    const pxW = innerW - 28;
    const py0 = y + 30;
    const pyH = sparkH - 42;
    ctx.strokeStyle = activeTheme.accentHex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    summary.sparklineValues.forEach((v, idx) => {
      const sx = px0 + (idx / Math.max(1, summary.sparklineValues.length - 1)) * pxW;
      const sy = py0 + (1 - (v - minV) / span) * pyH;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  } else {
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `600 11px ${fontSans}`;
    ctx.fillText('Play more battles to unlock full trajectory curve', pad + 14, y + sparkH / 2);
  }
  y += sparkH + (isStory ? 14 : 10);

  // Top Climber Team Card with Real HOME Sprites + Shadow Aura
  const teamBoxH = isStory ? 168 : 114;
  fillAndStrokeCard(ctx, pad, y, innerW, teamBoxH, 12, activeTheme.cardAltHex, activeTheme.borderHex, 1.1);
  const climberSub = summary.topClimberTeam
    ? `${summary.topClimberTeam.teamName} (${summary.topClimberTeam.wins}W–${summary.topClimberTeam.losses}L · ${summary.topClimberTeam.winPct}%${
        summary.topClimberTeam.netEloDelta !== null
          ? ` · ${summary.topClimberTeam.netEloDelta >= 0 ? '+' : ''}${summary.topClimberTeam.netEloDelta} ELO`
          : ''
      })`
    : 'No Team Logged Yet';
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.font = `800 10.5px ${fontSans}`;
  ctx.fillText('🏆 TOP CLIMBER TEAM', pad + 12, y + 10);
  ctx.fillStyle = activeTheme.textPrimaryHex;
  ctx.font = `800 12px ${fontSans}`;
  ctx.fillText(climberSub, pad + 12, y + 26, innerW - 24);

  if (summary.topClimberTeam && summary.topClimberTeam.mons.length > 0) {
    const colW = (innerW - 24) / Math.max(1, summary.topClimberTeam.mons.length);
    const spriteSz = isStory ? 72 : 52;
    const spriteY = y + (isStory ? 88 : 66);
    summary.topClimberTeam.mons.forEach((m, idx) => {
      const sp = climberSprites[idx];
      if (!sp) return;
      const sx = pad + 12 + idx * colW + colW / 2;
      drawCanvasPokemonSprite(ctx, sx, spriteY, spriteSz, sp, activeTheme, { hideBadges: !isStory });
      ctx.fillStyle = m.isShadow ? (isLight ? '#7E22CE' : '#E9D5FF') : activeTheme.textPrimaryHex;
      ctx.font = `700 ${isStory ? 11.5 : 10}px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText(m.displayName, sx, y + teamBoxH - (isStory ? 22 : 16), colW - 8);
      ctx.textAlign = 'left';
    });
  }
  y += teamBoxH + (isStory ? 14 : 10);

  // 2x3 Bento Grid
  const gap = 10;
  const bw = (innerW - gap) / 2;
  const bh = isStory ? 156 : 96;
  const bentoItems: Array<{
    k: string;
    v: string;
    s: string;
    col: string;
    sprite?: Awaited<ReturnType<typeof loadCorsSafePokemonSprite>> | null;
  }> = [
    {
      k: '⚖️ LUCK VS. SKILL',
      v: summary.avgBmfPct !== null ? `BMF ${summary.avgBmfPct}%` : 'BMF —',
      s:
        summary.finalSkillWae !== null
          ? `Skill ${summary.finalSkillWae >= 0 ? '+' : ''}${summary.finalSkillWae.toFixed(1)}W vs Luck ${
              (summary.finalLuckNet ?? 0) >= 0 ? '+' : ''
            }${(summary.finalLuckNet ?? 0).toFixed(1)}W`
          : 'Insufficient ranked logs',
      col: (summary.finalSkillWae ?? 0) >= 0 ? posHex : negHex
    },
    {
      k: '🧠 EXECUTION IDENTITY',
      v: summary.avgEq !== null ? `EQ ${summary.avgEq}/100 · Grade ${summary.avgExecGrade}` : `Grade ${summary.avgExecGrade}`,
      s:
        summary.timingOptPct !== null
          ? `Timing ${summary.timingOptPct}% Opt (${summary.timingGrade})`
          : 'Timing Grade Pending',
      col: activeTheme.accentHex
    },
    {
      k: '🔄 MVP SAFE-SWAP',
      v: summary.mvpSafeSwap ? summary.mvpSafeSwap.displayName : 'No Swap Data',
      s: summary.mvpSafeSwap
        ? `${summary.mvpSafeSwap.winPct}% Flip WR (${summary.mvpSafeSwap.swapsCount} swaps)`
        : 'Track swaps to unlock',
      col: activeTheme.accentSecondaryHex,
      sprite: swapSprite
    },
    {
      k: '🔥 COMEBACK RATE',
      v:
        summary.unfavorableComebackPct !== null
          ? `${summary.unfavorableComebackPct}% Bad-Lead WR`
          : 'No Bad Leads',
      s:
        summary.unfavorableExpectedBmfPct !== null
          ? `vs ${summary.unfavorableExpectedBmfPct}% BMF Expected`
          : 'Unfavorable Leads',
      col:
        (summary.unfavorableComebackPct ?? 0) >= (summary.unfavorableExpectedBmfPct ?? 0)
          ? posHex
          : warnHex
    },
    {
      k: '😈 NEMESIS LEAD',
      v: summary.nemesisLead ? summary.nemesisLead.displayName : 'None Yet',
      s: summary.nemesisLead
        ? `${summary.nemesisLead.winPct}% WR (${summary.nemesisLead.wins}W–${summary.nemesisLead.losses}L)`
        : 'Play more battles',
      col: negHex,
      sprite: nemesisSprite
    },
    {
      k: '⏰ SWEET SPOT',
      v: summary.sweetSpotLabel,
      s: summary.sweetSpotDetail,
      col: activeTheme.accentHex
    }
  ];

  bentoItems.forEach((b, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = pad + col * (bw + gap);
    const by = y + row * (bh + gap);
    fillAndStrokeCard(ctx, bx, by, bw, bh, 11, activeTheme.cardAltHex, activeTheme.borderHex, 1.1);
    ctx.fillStyle = activeTheme.textSecondaryHex;
    ctx.font = `800 10px ${fontSans}`;
    ctx.fillText(b.k, bx + 12, by + 11, bw - 24);

    if (b.sprite) {
      const spSz = isStory ? 48 : 34;
      drawCanvasPokemonSprite(
        ctx,
        bx + 12 + spSz / 2,
        by + (isStory ? 72 : 52),
        spSz,
        b.sprite,
        activeTheme,
        { hideBadges: true }
      );
      const tx = bx + 18 + spSz;
      ctx.fillStyle = b.col;
      ctx.font = `800 ${isStory ? 13 : 11.5}px ${fontMono}`;
      ctx.fillText(b.v, tx, by + (isStory ? 48 : 36), bw - (tx - bx) - 10);
      ctx.fillStyle = activeTheme.textPrimaryHex;
      ctx.font = `600 ${isStory ? 11 : 10}px ${fontSans}`;
      ctx.fillText(b.s, tx, by + (isStory ? 72 : 56), bw - (tx - bx) - 10);
    } else {
      ctx.fillStyle = b.col;
      ctx.font = `800 ${isStory ? 15.5 : 13}px ${fontMono}`;
      ctx.fillText(b.v, bx + 12, by + (isStory ? 44 : 34), bw - 24);
      ctx.fillStyle = activeTheme.textPrimaryHex;
      ctx.font = `600 ${isStory ? 11.5 : 10.5}px ${fontSans}`;
      ctx.fillText(b.s, bx + 12, by + (isStory ? 74 : 58), bw - 24);
    }
  });

  // Footer
  ctx.strokeStyle = activeTheme.borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, cardH - pad - 22);
  ctx.lineTo(cardW - pad, cardH - pad - 22);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = activeTheme.textSecondaryHex;
  ctx.font = `600 10.5px ${fontSans}`;
  ctx.fillText(`${isStory ? '9:16 Story' : '4:5 Social'}  •  #GBLWrapped`, pad, cardH - pad - 6);

  ctx.fillStyle = activeTheme.accentHex;
  ctx.font = `800 11px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText('SilphScope PvP  •  silphscopepvp.com', cardW - pad, cardH - pad - 6);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((r) => resolve(r), 'image/png'));
  if (!blob) throw new Error('Failed to encode GBL Wrapped PNG.');
  return blob;
}
