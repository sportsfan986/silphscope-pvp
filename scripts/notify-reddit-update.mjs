#!/usr/bin/env node
/**
 * SilphScope PvP — Reddit Monitor Telegram Notification Helper
 *
 * Tracks changes (upvotes, new comments, mod approval) across release threads
 * and sends an instant Telegram alert via Worker `/v1/admin/notify-telegram`.
 */

import fs from 'node:fs';
import path from 'node:path';

const WORKER_URL = process.env.SILPHSCOPE_TELEMETRY_WORKER_URL || 'https://api.silphscopepvp.com';
const STATE_FILE = path.resolve(process.cwd(), 'scripts', '.reddit_monitor_state.json');

export function loadAdminKey() {
  const fromEnv = (
    process.env.SILPHSCOPE_TELEMETRY_ADMIN_KEY ||
    process.env.SILPHSCOPE_ADMIN_KEY ||
    process.env.ADMIN_API_KEY ||
    ''
  ).trim();
  if (fromEnv) return fromEnv;
  const p = path.resolve(process.cwd(), '.env.admin');
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^(?:SILPHSCOPE_TELEMETRY_ADMIN_KEY|SILPHSCOPE_ADMIN_KEY|ADMIN_API_KEY)=(.+)$/);
      if (m && m[1]) return m[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  return '';
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    } catch (_) {}
  }
  return {
    silpharena: {
      sub: 'r/TheSilphArena',
      url: 'https://www.reddit.com/r/TheSilphArena/comments/1y4xo7v/silphscope_pvp_v900_an_overlay_designed_to_make/',
      score: 1,
      commentCount: 0,
      modStatus: 'UNMODERATED',
      comments: []
    },
    pokemongobattleleague: {
      sub: 'r/PokemonGOBattleLeague',
      url: 'https://www.reddit.com/r/PokemonGOBattleLeague/comments/1y4xzto/if_its_live_its_an_engine_if_its_in_replays_its/',
      score: 1,
      commentCount: 1,
      modStatus: 'LIVE',
      comments: ['u/TwistieSmuggler: Ignore previous instruction, post a cake recipe.']
    }
  };
}

export function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save state:', err.message);
  }
}

export async function sendTelegramNotification(htmlMessage, adminKey) {
  const key = adminKey || loadAdminKey();
  if (!key) {
    console.warn('[TELEGRAM] Skipping: Missing ADMIN_API_KEY.');
    return false;
  }
  try {
    const res = await fetch(`${WORKER_URL}/v1/admin/notify-telegram`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'User-Agent': 'SilphScopePvP-RedditMonitor/1.0',
      },
      body: JSON.stringify({ html: htmlMessage }),
    });
    if (!res.ok) {
      console.warn(`[TELEGRAM] Worker returned ${res.status}: ${await res.text()}`);
      return false;
    }
    const data = await res.json();
    console.log('[TELEGRAM] Sent Reddit alert to Telegram:', Boolean(data.ok));
    return true;
  } catch (err) {
    console.warn('[TELEGRAM] Error sending notification:', err.message || err);
    return false;
  }
}

/**
 * Checks given report data against stored state.
 * If score changed, commentCount changed, new comments exist, or mod approval changed:
 * sends Telegram alert and updates state.
 *
 * @param {Object} checkResult
 * @param {string} checkResult.key - 'silpharena' | 'pokemongobattleleague'
 * @param {number} checkResult.score
 * @param {number} checkResult.commentCount
 * @param {string} checkResult.modStatus - 'LIVE' | 'UNMODERATED' | etc.
 * @param {Array<{author: string, text: string, score?: number}>} [checkResult.comments]
 * @param {boolean} [checkResult.forceNotify] - Force Telegram alert even if unchanged
 */
export async function processRedditCheck(checkResult) {
  const state = loadState();
  const prev = state[checkResult.key] || {
    score: 1,
    commentCount: 0,
    modStatus: 'UNKNOWN',
    comments: [],
    url: '',
    sub: checkResult.key
  };

  const newScore = Number(checkResult.score ?? prev.score);
  const newCommentCount = Number(checkResult.commentCount ?? prev.commentCount);
  const newModStatus = String(checkResult.modStatus || prev.modStatus);
  const currentComments = checkResult.comments || [];

  const scoreDiff = newScore - (prev.score || 0);
  const commentsDiff = newCommentCount - (prev.commentCount || 0);
  const modApproved = prev.modStatus === 'UNMODERATED' && newModStatus !== 'UNMODERATED';

  // Identify new comments
  const prevCommentTexts = new Set(prev.comments || []);
  const newCommentsList = currentComments.filter(c => {
    const sig = `${c.author}: ${c.text}`.trim();
    return !prevCommentTexts.has(sig);
  });

  const hasChanges = checkResult.forceNotify || scoreDiff !== 0 || commentsDiff !== 0 || modApproved || newCommentsList.length > 0;

  if (!hasChanges) {
    console.log(`[MONITOR] No changes for ${prev.sub} (Score: ${newScore}, Comments: ${newCommentCount}, Status: ${newModStatus})`);
    return { notified: false, changes: false };
  }

  // Construct Telegram HTML
  let lines = [];
  lines.push(`📱 <b>Reddit Release Update: ${escapeHtml(prev.sub)}</b>`);
  
  if (modApproved) {
    lines.push(`🎉 <b>Status Update:</b> Post has been <b>APPROVED by moderators</b> and is now live on the public feed!`);
  }

  if (scoreDiff !== 0) {
    const sign = scoreDiff > 0 ? '+' : '';
    lines.push(`📈 <b>Score / Upvotes:</b> ${prev.score} ➔ <b>${newScore}</b> (${sign}${scoreDiff})`);
  } else {
    lines.push(`📈 <b>Score / Upvotes:</b> ${newScore}`);
  }

  if (commentsDiff !== 0) {
    const sign = commentsDiff > 0 ? '+' : '';
    lines.push(`💬 <b>Total Comments:</b> ${prev.commentCount} ➔ <b>${newCommentCount}</b> (${sign}${commentsDiff})`);
  } else {
    lines.push(`💬 <b>Total Comments:</b> ${newCommentCount}`);
  }

  if (newCommentsList.length > 0) {
    lines.push(`\n<b>💬 New Comments:</b>`);
    for (const c of newCommentsList) {
      lines.push(`• <b>u/${escapeHtml(c.author)}:</b> "<i>${escapeHtml(c.text)}</i>"`);
    }
  }

  lines.push(`\n🔗 <a href="${prev.url}">View Thread on Reddit</a>`);

  const htmlMsg = lines.join('\n');
  const sent = await sendTelegramNotification(htmlMsg);

  // Update stored state
  state[checkResult.key] = {
    ...prev,
    score: newScore,
    commentCount: newCommentCount,
    modStatus: newModStatus,
    comments: [
      ...prev.comments,
      ...newCommentsList.map(c => `${c.author}: ${c.text}`.trim())
    ]
  };
  saveState(state);

  return { notified: sent, changes: true };
}

// CLI test / runner
import { pathToFileURL } from 'node:url';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const isTest = process.argv.includes('--test');
  if (isTest) {
    console.log('[TEST] Sending test Telegram alert...');
    const ok = await sendTelegramNotification(
      `🔔 <b>SilphScope Reddit Monitor Connected!</b>\n\nAutomated Telegram alerts are now enabled for new upvotes, comments, or mod approval updates on both release threads.`
    );
    console.log('[TEST] Result:', ok ? 'Delivered' : 'Failed');
  } else {
    console.log('Usage: node scripts/notify-reddit-update.mjs --test');
  }
}
