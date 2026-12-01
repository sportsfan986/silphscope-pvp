export function shortWorkerPoke(raw) {
  let s = String(raw || '').trim();
  if (!s) return 'Opp';
  const isSh = s.toLowerCase().startsWith('shadow ') || s.toLowerCase().includes('(shadow)');
  const stripTag = function(str, tag, rep) {
    let cur = str;
    while (true) {
      const idx = cur.toLowerCase().indexOf(tag.toLowerCase());
      if (idx < 0) break;
      const before = cur.slice(0, idx).replace(/\s+$/, '');
      const after = cur.slice(idx + tag.length);
      cur = (before + rep + after).trim();
    }
    return cur;
  };
  if (s.toLowerCase().startsWith('shadow ')) s = s.slice(7).trim();
  s = stripTag(s, '(Shadow)', '');
  s = stripTag(s, '(Crowned Sword)', '-C');
  s = stripTag(s, '(Crowned Shield)', '-C');
  s = stripTag(s, '(Crowned)', '-C');
  s = stripTag(s, '(Origin)', '-O');
  s = stripTag(s, '(Altered)', '-A');
  s = stripTag(s, '(Therian)', '-T');
  s = stripTag(s, '(Incarnate)', '-I');
  s = stripTag(s, '(Dusk Mane)', '-DM');
  s = stripTag(s, '(Dawn Wings)', '-DW');
  s = stripTag(s, '(White)', '-W');
  s = stripTag(s, '(Black)', '-B');
  return isSh && !s.toLowerCase().startsWith('s-') ? ('S-' + s) : s;
}

export function formatWorkerInflectionShortAction(kind, verdict, actualSummary, deltaFog) {
  const sum = String(actualSummary || '').trim();
  const extractAfter = function(needle) {
    const idx = sum.indexOf(needle);
    return idx >= 0 ? sum.slice(idx + needle.length) : '';
  };
  const stripTail = function(raw) {
    return String(raw || '')
      .split(' ->')[0]
      .split(' (')[0]
      .split(' on align')[0]
      .split(' —')[0]
      .trim();
  };
  const dF = Number(deltaFog) || 0;
  const negIcon = verdict === 'BLUNDER' ? '🔴' : verdict === 'INACCURACY' ? '🟠' : (dF < 0 ? '🟠' : '🟢');
  if (kind === 'SHIELD') {
    const rawMove = extractAfter("'s ") || extractAfter('Shielded ');
    const moveName = stripTail(rawMove) || 'Charged Move';
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Shielded ' + moveName;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return verdict === 'INACCURACY' ? ('🟠 Over-Shielded: ' + moveName) : ('🔴 Wasted Shield: ' + moveName);
    return '🟢 Smart Shield: ' + moveName;
  }
  if (kind === 'NO_SHIELD') {
    const rawMove = extractAfter("'s ") || extractAfter('Tanked ');
    const moveName = stripTail(rawMove) || 'Charged Move';
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Backline Punish: Tanked ' + moveName;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return sum.includes('holding shield') ? ('🛡️ Unused Shield vs ' + moveName) : ('🔴 Missed Shield: ' + moveName);
    return '🟢 Good Tank: ' + moveName;
  }
  if (kind === 'SWAP') {
    if (sum.includes('Sent in ')) {
      const spRaw = (extractAfter('Sent in ').split(' vs ')[0] || '').split(' (')[0].trim() || 'Team';
      const species = shortWorkerPoke(spRaw);
      if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Send-In → ' + species;
      if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Send-In → ' + species;
      if (verdict === 'BRILLIANT') return '🟢 Clutch Send-In → ' + species;
      return '🟢 Send in → ' + species;
    }
    if (sum.startsWith('Stayed in w/')) {
      const oppMon = shortWorkerPoke((sum.split('vs swapped-in ')[1] || 'Opp').split(' (')[0].trim() || 'Opp');
      return '🔴 Stayed vs Swap-In: ' + oppMon;
    }
    if (sum.includes('fainted holding')) {
      const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active');
      return '🔴 Fainted Hold E: ' + spMon;
    }
    const rawAfter = extractAfter('Swapped to ');
    if (!rawAfter) {
      const oppMon = shortWorkerPoke((sum.split(' vs ')[1] || '').split(' (')[0].trim() || 'Opp');
      return dF < 0 ? ('🔴 Held Switch vs ' + oppMon) : ('🟢 Good Switch Timing vs ' + oppMon);
    }
    const species = shortWorkerPoke((rawAfter.split(' vs ')[0] || '').split(' (')[0].trim() || 'Opp');
    if (verdict === 'SOUND_EV_PUNISH') return '🟡 Unlucky Swap → ' + species;
    if (dF < 0 || verdict === 'BLUNDER' || verdict === 'INACCURACY') return '🔴 Risky Swap → ' + species;
    if (verdict === 'BRILLIANT') return '🟢 Clutch Swap → ' + species;
    return '🟢 Good Swap → ' + species;
  }
  if (sum.includes('Won CMP')) {
    const rawMove = extractAfter('Won CMP w/ ');
    const moveName = (rawMove.split(' to KO')[0] || '').split(' (')[0].trim() || 'Charged Move';
    return '🟢 Clutch CMP KO: ' + moveName;
  }
  if (sum.includes('missed Farm-Down')) return '🔋 Missed Farm-Down';
  if (sum.includes('missed overfarm')) return '🔋 Early Throw (Overfarm)';
  if (sum.includes('leaked')) {
    const rawMove = extractAfter('Threw ');
    return '🟠 Leaked Turns: ' + (stripTail(rawMove) || 'Charged Move');
  }
  if (sum.includes('shield') && sum.includes('w/ ')) {
    const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move';
    return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Shielded: ' + mvRaw);
  }
  if (sum.includes('shield')) {
    const mvRaw = extractAfter(' threw ').split(' into ')[0].trim() || 'Charged Move';
    return dF >= 0 ? ('🟢 Drew Shield w/ ' + mvRaw) : (negIcon + ' Into Shield: ' + mvRaw);
  }
  if (sum.includes("KO'd")) {
    const mvRaw = extractAfter(' w/ ').split(' (')[0].trim() || 'Charged Move';
    const oppSp = shortWorkerPoke(extractAfter("KO'd ").split(' w/ ')[0].trim() || 'Opp');
    return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'KO ' + oppSp + ' w/ ' + mvRaw;
  }
  if (sum.includes(' landed ')) {
    const mvRaw = stripTail(extractAfter(' landed ').split(' vs ')[0]);
    const oppSp = stripTail(shortWorkerPoke(extractAfter(' vs ')));
    if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + mvRaw + ' → ' + (oppSp || 'Opp');
  }
  if (sum.includes('fainted holding')) {
    const spMon = shortWorkerPoke(sum.split(' fainted holding')[0] || 'Active');
    return '🔴 Fainted Hold E: ' + spMon;
  }
  const oppTail = stripTail(shortWorkerPoke(extractAfter(' vs ')));
  if (sum.startsWith('Threw ')) {
    const mvRaw = stripTail(extractAfter('Threw ').split(' into ')[0].split(' vs ')[0]);
    if (mvRaw) return (dF >= 0 ? '🟢 ' : (negIcon + ' ')) + 'Threw ' + mvRaw + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : '');
  }
  return dF >= 0
    ? ('🟢 Key Play' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''))
    : (negIcon + ' Costly Turn' + (oppTail && oppTail !== 'Opp' ? (' vs ' + oppTail) : ''));
}

export function buildWorkerColorWinProbSvgHtml(curve, shownInfs, maxT, gradSuffix, heightPx, includePlayhead, escFn, wPtsArg, wIsPosArg) {
  const W = 400;
  const H = Number(heightPx) || 48;
  const tx = function(t) { return Math.max(3, Math.min(W - 3, (Number(t || 0) / Math.max(10, Number(maxT) || 90)) * W)); };
  const ty = function(w) { return Math.max(3, Math.min(H - 3, 3 + (1 - Number(w || 0.5)) * (H - 6))); };
  const midY = ty(0.5).toFixed(1);
  const yTop = ty(1).toFixed(1);
  const yBot = ty(0).toFixed(1);
  const sgId = 'wpStroke_' + String(gradSuffix || 'main');
  const agId = 'wpArea_' + String(gradSuffix || 'main');
  const bPath = curve.some(function(p) { return typeof p.wBlind === 'number'; })
    ? curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wBlind === 'number' ? p.wBlind : p.wFog).toFixed(1); }).join(' ')
    : '';
  const fPath = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');
  const hPath = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wHind).toFixed(1); }).join(' ');
  const gapFwd = curve.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');
  const gapBwd = [];
  for (let gi = curve.length - 1; gi >= 0; gi--) { const gp = curve[gi]; gapBwd.push('L' + tx(gp.tSec).toFixed(1) + ',' + ty(gp.wHind).toFixed(1)); }
  const gapPath = curve.length >= 2 ? (gapFwd + ' ' + gapBwd.join(' ') + ' Z') : '';
  const wPts = Array.isArray(wPtsArg) ? wPtsArg : [];
  const wIsPos = wIsPosArg !== false;
  const interpFogAt = function(tVal) {
    if (!curve.length) return 0.5;
    if (tVal <= curve[0].tSec) return curve[0].wFog;
    if (tVal >= curve[curve.length - 1].tSec) return curve[curve.length - 1].wFog;
    for (let ci = 1; ci < curve.length; ci++) {
      if (curve[ci].tSec >= tVal) {
        const p0 = curve[ci - 1], p1 = curve[ci];
        const sp = Math.max(0.01, p1.tSec - p0.tSec);
        return p0.wFog + ((tVal - p0.tSec) / sp) * (p1.wFog - p0.wFog);
      }
    }
    return curve[curve.length - 1].wFog;
  };
  const wPath = wPts.length >= 2 ? wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ') : '';
  const hasWMin = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wMinimax === 'number'; });
  const wMinPath = hasWMin ? wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wMinimax === 'number' ? p.wMinimax : p.wFog).toFixed(1); }).join(' ') : '';
  let wBandPath = '';
  let wInnerBandPath = '';
  const hasWBand = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wLow === 'number' && typeof p.wHigh === 'number' && (p.wHigh - p.wLow) > 0.015; });
  const hasWInnerBand = wPts.length >= 2 && wPts.some(function(p) { return typeof p.wInnerLow === 'number' && typeof p.wInnerHigh === 'number' && (p.wInnerHigh - p.wInnerLow) > 0.01; });
  if (hasWBand) {
    const wbFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wHigh === 'number' ? p.wHigh : p.wFog).toFixed(1); }).join(' ');
    const wbBwd = [];
    for (let wbi = wPts.length - 1; wbi >= 0; wbi--) { const bp = wPts[wbi]; wbBwd.push('L' + tx(bp.tSec).toFixed(1) + ',' + ty(typeof bp.wLow === 'number' ? bp.wLow : bp.wFog).toFixed(1)); }
    wBandPath = wbFwd + ' ' + wbBwd.join(' ') + ' Z';
  }
  if (hasWInnerBand) {
    const wiFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(typeof p.wInnerHigh === 'number' ? p.wInnerHigh : p.wFog).toFixed(1); }).join(' ');
    const wiBwd = [];
    for (let wii = wPts.length - 1; wii >= 0; wii--) { const bp = wPts[wii]; wiBwd.push('L' + tx(bp.tSec).toFixed(1) + ',' + ty(typeof bp.wInnerLow === 'number' ? bp.wInnerLow : bp.wFog).toFixed(1)); }
    wInnerBandPath = wiFwd + ' ' + wiBwd.join(' ') + ' Z';
  }
  let wDeltaPath = '';
  if (wPts.length >= 2 && curve.length >= 2) {
    const wFwd = wPts.map(function(p, i) { return (i === 0 ? 'M' : 'L') + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ');
    const wBwd = [];
    for (let wi = wPts.length - 1; wi >= 0; wi--) { wBwd.push('L' + tx(wPts[wi].tSec).toFixed(1) + ',' + ty(interpFogAt(wPts[wi].tSec)).toFixed(1)); }
    wDeltaPath = wFwd + ' ' + wBwd.join(' ') + ' Z';
  }
  const wEndDot = wPts.length >= 2 ? ('<circle cx="' + tx(wPts[wPts.length - 1].tSec).toFixed(1) + '" cy="' + ty(wPts[wPts.length - 1].wFog).toFixed(1) + '" r="3.6" fill="#fbbf24" stroke="#020617" stroke-width="1.1"/>') : '';
  let convDot = '';
  for (let ci = 1; ci < curve.length - 1; ci++) {
    const diffNow = Math.abs(Number(curve[ci].wHind) - Number(curve[ci].wFog));
    if (diffNow < 0.0005) {
      let hadPrevDiv = false;
      for (let cj = 0; cj < ci; cj++) { if (Math.abs(Number(curve[cj].wHind) - Number(curve[cj].wFog)) >= 0.005) { hadPrevDiv = true; break; } }
      if (hadPrevDiv) {
        const revTip = '👁️ @' + Math.round(Number(curve[ci].tSec) || 0) + 's All 3 Opponent Pokémon Revealed (FoW = Hindsight)';
        convDot = '<circle cx="' + tx(curve[ci].tSec).toFixed(1) + '" cy="' + ty(curve[ci].wHind).toFixed(1) + '" r="2.8" fill="#d8b4fe" stroke="#020617" stroke-width="1"><title>' + (escFn ? escFn(revTip) : revTip) + '</title></circle>';
        break;
      }
    }
  }
  const areaPath = 'M' + tx(curve[0].tSec).toFixed(1) + ',' + midY + ' ' +
    curve.map(function(p) { return 'L' + tx(p.tSec).toFixed(1) + ',' + ty(p.wFog).toFixed(1); }).join(' ') +
    ' L' + tx(curve[curve.length - 1].tSec).toFixed(1) + ',' + midY + ' Z';
  const dots = (Array.isArray(shownInfs) ? shownInfs : []).map(function(inf) {
    const col = inf.verdict === 'SOUND_EV_PUNISH' ? '#facc15' : Number(inf.deltaFog) < 0 ? '#f43f5e' : '#34d399';
    const act = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary || inf.headline, inf.deltaFog);
    const tip = act + ' @' + Math.round(Number(inf.tSec) || 0) + 's — ' + (inf.actualSummary || '') + (inf.pvSummary ? (' | ' + inf.pvSummary) : '');
    return '<circle cx="' + tx(inf.tSec).toFixed(1) + '" cy="' + ty(inf.wAfterFog).toFixed(1) + '" r="3.5" fill="' + col + '" stroke="#020617" stroke-width="1.1"><title>' + (escFn ? escFn(tip) : tip) + '</title></circle>';
  }).join('');
  const defs = '<defs>' +
    '<linearGradient id="' + sgId + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + yTop + '" x2="0" y2="' + yBot + '">' +
      '<stop offset="0%" stop-color="#10b981"/>' +
      '<stop offset="43%" stop-color="#34d399"/>' +
      '<stop offset="47%" stop-color="#38bdf8"/>' +
      '<stop offset="53%" stop-color="#38bdf8"/>' +
      '<stop offset="57%" stop-color="#fb7185"/>' +
      '<stop offset="100%" stop-color="#f43f5e"/>' +
    '</linearGradient>' +
    '<linearGradient id="' + agId + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + yTop + '" x2="0" y2="' + yBot + '">' +
      '<stop offset="0%" stop-color="#10b981" stop-opacity="0.30"/>' +
      '<stop offset="48%" stop-color="#38bdf8" stop-opacity="0.05"/>' +
      '<stop offset="52%" stop-color="#38bdf8" stop-opacity="0.05"/>' +
      '<stop offset="100%" stop-color="#f43f5e" stop-opacity="0.30"/>' +
    '</linearGradient>' +
  '</defs>';
  const playhead = includePlayhead
    ? ('<line id="winprob-playhead" x1="3" y1="0" x2="3" y2="' + H + '" stroke="#f8fafc" stroke-width="1.5" opacity="0.9" vector-effect="non-scaling-stroke"/>')
    : '';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
    defs +
    '<path d="' + areaPath + '" fill="url(#' + agId + ')" stroke="none"' + (wPath ? ' opacity="0.35"' : '') + '/>' +
    (gapPath ? ('<path d="' + gapPath + '" fill="rgba(192, 132, 252, ' + (wPath ? '0.08' : '0.18') + ')" stroke="none"/>') : '') +
    (wBandPath ? ('<path d="' + wBandPath + '" fill="rgba(251, 191, 36, 0.08)" stroke="none"/>') : '') +
    (wInnerBandPath ? ('<path d="' + wInnerBandPath + '" fill="rgba(251, 191, 36, 0.22)" stroke="none"/>') : '') +
    (wDeltaPath ? ('<path d="' + wDeltaPath + '" fill="' + (wIsPos ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 113, 133, 0.20)') + '" stroke="none"/>') : '') +
    '<line x1="0" y1="' + midY + '" x2="' + W + '" y2="' + midY + '" stroke="#475569" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
    (bPath ? ('<path d="' + bPath + '" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="2 3" opacity="' + (wPath ? '0.22' : '0.88') + '" vector-effect="non-scaling-stroke"/>') : '') +
    '<path d="' + fPath + '" fill="none" stroke="url(#' + sgId + ')" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="' + (wPath ? '0.35' : '1') + '" vector-effect="non-scaling-stroke"/>' +
    '<path d="' + hPath + '" fill="none" stroke="#020617" stroke-width="2.8" stroke-dasharray="5 5" opacity="' + (wPath ? '0.20' : '0.55') + '" vector-effect="non-scaling-stroke"/>' +
    '<path d="' + hPath + '" fill="none" stroke="#d8b4fe" stroke-width="1.9" stroke-dasharray="5 5" opacity="' + (wPath ? '0.25' : '0.98') + '" vector-effect="non-scaling-stroke"/>' +
    (wMinPath ? ('<path d="' + wMinPath + '" fill="none" stroke="#f59e0b" stroke-width="1.4" stroke-dasharray="2 2" opacity="0.90" vector-effect="non-scaling-stroke"/>') : '') +
    (wPath ? ('<path d="' + wPath + '" fill="none" stroke="#020617" stroke-width="3.2" stroke-dasharray="5 3" opacity="0.65" vector-effect="non-scaling-stroke"/>' + '<path d="' + wPath + '" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-dasharray="5 3" opacity="0.98" vector-effect="non-scaling-stroke"/>' + wEndDot) : '') +
    convDot + dots + playhead + '</svg>';
}

export const CLIENT_WINPROB_HELPERS_JS = [
  shortWorkerPoke.toString(),
  formatWorkerInflectionShortAction.toString(),
  buildWorkerColorWinProbSvgHtml.toString(),
].map((src) => src.replace(/^export\s+/, '')).join('\n');
