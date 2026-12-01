// =============================================================================
// SilphScope PvP — Shared HiDPI Canvas Card Drawing & PNG Share/Export Utilities
// Used by eloChartPngExport.ts and creatorCardsPngExport.ts.
// =============================================================================

export function createHiDpiCanvas(
  logicalWidth: number,
  logicalHeight: number,
  dpr: number = 2
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = logicalWidth * dpr;
  canvas.height = logicalHeight * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for PNG export.');
  }
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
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

export function fillAndStrokeCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth: number = 1
): void {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function wrapCanvasText(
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

export async function serializeSvgToImage(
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
  // Strip transient interactive hover/selection crosshairs from PNG exports
  clone.querySelectorAll('[data-export-strip="true"]').forEach((node) => node.remove());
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

export async function encodeCanvasToPngBlob(
  canvas: HTMLCanvasElement,
  errorMsg: string = 'Failed to encode PNG image blob.'
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((res) => resolve(res), 'image/png');
  });
  if (!blob) {
    throw new Error(errorMsg);
  }
  return blob;
}

export function drawBrandFooterBar(
  ctx: CanvasRenderingContext2D,
  cardW: number,
  cardH: number,
  pad: number,
  borderHex: string,
  secondaryHex: string,
  accentHex: string,
  leftText: string,
  rightText: string,
  fontSans: string = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
): void {
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, cardH - pad - 22);
  ctx.lineTo(cardW - pad, cardH - pad - 22);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = secondaryHex;
  ctx.font = `600 10.5px ${fontSans}`;
  ctx.fillText(leftText, pad, cardH - pad - 6);

  ctx.fillStyle = accentHex;
  ctx.font = `800 11px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightText, cardW - pad, cardH - pad - 6);
  ctx.textAlign = 'left';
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
