/**
 * SilphScope PvP — Multi-User Cloudflare Telemetry & 1-Battle DVR Worker
 *
 * Supports dual storage backends transparently:
 * - Cloudflare R2 (`env.TELEMETRY_BUCKET`) if bound
 * - Cloudflare Workers KV (`env.TELEMETRY_KV`, supports up to 25 MB per object) out of the box
 *
 * Responsibilities:
 * 1. Ingests Always-On Lower-Resolution Battle Telemetry (`POST /v1/telemetry`) -> Storage + optional Telegram alert
 * 2. Ingests User Settings Change Audits (`POST /v1/settings-changes`) -> Storage
 * 3. Ingests 1-Battle DVR Video + Deep Trace Bundles (`POST /v1/dvr`) -> Storage + async Telegram Channel video post (only for manually flagged battles)
 * 4. Serves Admin Ingestion Endpoints (`GET/DELETE /v1/admin/*`) for `scripts/ingest-telemetry.mjs`
 */

import { OVERLAY_HTML, COMPACT_PVP_DB } from './overlay-asset.mjs';
import { WATCH_CLIENT_JS, VAULT_CLIENT_JS } from './client-assets.mjs';
import {
  shortWorkerPoke,
  formatWorkerInflectionShortAction,
  buildWorkerColorWinProbSvgHtml,
  CLIENT_WINPROB_HELPERS_JS,
} from './src/shared-render-utils.mjs';
import {
  computeCanonicalTeamContentSig,
  computeVaultTeamsDigest,
  sanitizeAndClampCoachModel,
  BUNDLED_COACH_MODEL_DEFAULTS,
} from './shared-ts-helpers.mjs';

function cleanDvrLeagueName(raw) {
  const s = String(raw || '')
    .trim()
    .replace(/\s*\((?:≤|<=)?\s*(?:500|1500|2500|10000)(?:\s*CP)?\)\s*$/i, '')
    .trim();
  const u = s.toUpperCase();
  if (u === 'BATTLE FRONTIER (SPECTRAL)' || u === 'BF (SPECTRAL)') return 'BF (Spectral)';
  if (u === 'BATTLE FRONTIER (CAULDRON)' || u === 'BF (CAULDRON)') return 'BF (Cauldron)';
  if (u === 'BATTLE FRONTIER (MASTER)' || u === 'BF (MASTER)') return 'BF (Master)';
  return s.replace(/\bBattle\s+Frontier\b/gi, 'BF');
}

const DEFAULT_COACH_MODEL = BUNDLED_COACH_MODEL_DEFAULTS;
const sanitizeCoachModelPack = sanitizeAndClampCoachModel;

async function getLiveCoachModelPack(env) {
  if (env && env.TELEMETRY_KV) {
    try {
      const raw = await env.TELEMETRY_KV.get('coach_model/latest');
      if (raw) return sanitizeCoachModelPack(JSON.parse(raw));
    } catch (_) {}
  }
  return DEFAULT_COACH_MODEL;
}

const RESERVED_SCREEN_NAMES = new Set([
  'anonymous',
  'anon',
  'user',
  'player',
  'trainer',
  'test',
  'null',
  'undefined',
  'none',
  'unknown',
  'admin',
]);

const ALLOWED_CORS_ORIGINS = new Set([
  'https://silphscopepvp.com',
  'https://www.silphscopepvp.com',
  'https://dvr.silphscopepvp.com',
  'https://api.silphscopepvp.com',
  'https://dl.silphscopepvp.com',
]);

function resolveAllowedCorsOrigin(request, restrictOrigin = false) {
  if (!request) return '*';
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin) {
    return restrictOrigin ? 'https://silphscopepvp.com' : '*';
  }
  if (ALLOWED_CORS_ORIGINS.has(origin)) {
    return origin;
  }
  if (!restrictOrigin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return restrictOrigin ? 'https://silphscopepvp.com' : '*';
}

const DEFAULT_CSP_HEADER =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline'; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src 'self' data: https://fonts.gstatic.com; " +
  "img-src 'self' data: blob: https:; " +
  "media-src 'self' blob: https:; " +
  "connect-src 'self' https://api.silphscopepvp.com https://dvr.silphscopepvp.com https://silphscopepvp.com https://www.silphscopepvp.com https://*.silphscopepvp.com https://silphscope-telemetry.silphscope-pvp.workers.dev https://api.github.com https://raw.githubusercontent.com https://docs.google.com https://*.googleusercontent.com https://generativelanguage.googleapis.com; " +
  "frame-src 'self' https://*.silphscopepvp.com https://silphscopepvp.com; " +
  "frame-ancestors 'self' https://*.silphscopepvp.com https://silphscopepvp.com; " +
  "object-src 'none'; " +
  "base-uri 'self'";

const STRICT_SPA_CSP_HEADER = DEFAULT_CSP_HEADER.replace(
  "script-src 'self' 'unsafe-inline';",
  "script-src 'self';"
);

function appendVaultAuthCookies(resp, screenName, sessionToken, maxAgeSec = 2592000) {
  if (!resp || !screenName || !sessionToken) return resp;
  const ttl = Math.max(60, Number(maxAgeSec) || 2592000);
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_session=${encodeURIComponent(sessionToken)}; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure; HttpOnly`
  );
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_user=${encodeURIComponent(screenName)}; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure`
  );
  resp.headers.append(
    'Set-Cookie',
    `sspvp_vault_auth=1; Domain=.silphscopepvp.com; Path=/; Max-Age=${ttl}; SameSite=Lax; Secure`
  );
  return resp;
}

function clearVaultAuthCookies(resp) {
  if (!resp) return resp;
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_session=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure; HttpOnly'
  );
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_user=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure'
  );
  resp.headers.append(
    'Set-Cookie',
    'sspvp_vault_auth=; Domain=.silphscopepvp.com; Path=/; Max-Age=0; SameSite=Lax; Secure'
  );
  return resp;
}

function isFounderAuthOrLicense(authRec, lic = null) {
  return Boolean((authRec && authRec.isFounder === true) || (lic && lic.isFounder === true));
}

function buildSecurityHeaders(extraHeaders = {}, isHtml = false) {
  const h = {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...extraHeaders,
  };
  if (isHtml && !h['Content-Security-Policy']) {
    h['Content-Security-Policy'] = DEFAULT_CSP_HEADER;
  }
  return h;
}

function jsonResponse(data, status = 200, request = null, restrictCors = false) {
  const corsOrigin = resolveAllowedCorsOrigin(request, restrictCors);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    Vary: 'Origin',
  };
  if (restrictCors && corsOrigin !== '*') {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: buildSecurityHeaders(headers),
  });
}

function timingSafeEqualStr(a, b) {
  const strA = typeof a === 'string' ? a : '';
  const strB = typeof b === 'string' ? b : '';
  const enc = new TextEncoder();
  const bufA = enc.encode(strA);
  const bufB = enc.encode(strB);
  const len = Math.max(bufA.byteLength, bufB.byteLength);
  let diff = bufA.byteLength ^ bufB.byteLength;
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0 && strA.length > 0;
}

function sanitizeScreenName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return '';
  if (RESERVED_SCREEN_NAMES.has(cleaned.toLowerCase())) return '';
  return cleaned;
}

function sanitizeId(raw, fallback = 'id') {
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .replace(/\.\.+/g, '_')
    .replace(/[^A-Za-z0-9_.-]/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 96);
  return cleaned || fallback;
}

function sanitizeEmailKey(rawEmail) {
  if (!rawEmail || typeof rawEmail !== 'string') return '';
  return rawEmail
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._+-]/g, '')
    .slice(0, 120);
}

function maskSecretKey(rawKey) {
  const s = String(rawKey || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '****';
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

/**
 * Unified storage adapter supporting Cloudflare R2 (`TELEMETRY_BUCKET`) or Workers KV (`TELEMETRY_KV`).
 */
function getStorageAdapter(env) {
  const bucket = env.REPLAY_BUCKET || env.TELEMETRY_BUCKET;
  if (bucket) {
    return {
      backend: 'r2',
      async put(key, value, { contentType = 'application/octet-stream', metadata = {} } = {}) {
        const size =
          typeof value === 'string'
            ? new TextEncoder().encode(value).byteLength
            : value.byteLength || 0;
        await bucket.put(key, value, {
          httpMetadata: { contentType },
          customMetadata: { ...metadata, contentType, size: String(size) },
        });
      },
      async getText(key) {
        const obj = await bucket.get(key);
        return obj ? await obj.text() : null;
      },
      async getBytes(key) {
        const obj = await bucket.get(key);
        return obj ? await obj.arrayBuffer() : null;
      },
      async getResponse(key) {
        const obj = await bucket.get(key);
        if (!obj) return null;
        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        return new Response(obj.body, { status: 200, headers });
      },
      async list({ prefix = '', cursor = undefined, limit = 500 } = {}) {
        const opts = { limit: Math.min(Number(limit) || 500, 1000) };
        if (prefix) opts.prefix = prefix;
        if (cursor) opts.cursor = cursor;
        opts.include = ['customMetadata'];
        const listed = await bucket.list(opts);
        const objs = Array.isArray(listed?.objects) ? listed.objects : [];
        return {
          objects: objs.map((o) => ({
            key: o.key,
            size: o.size,
            uploaded: o.uploaded,
            customMetadata: o.customMetadata || {},
          })),
          truncated: Boolean(listed?.truncated),
          cursor: listed?.truncated ? (listed?.cursor || null) : null,
        };
      },
      async delete(key) {
        await bucket.delete(key);
      },
    };
  }

  if (env.TELEMETRY_KV) {
    const kv = env.TELEMETRY_KV;
    // Cloudflare Workers KV has a hard 25 MiB (26,214,400 bytes) per-key limit.
    // Long 1-Battle DVR MP4 videos (e.g. 200s+ Mega Ultra League battles) can reach 26–35 MB.
    // We transparently split binary values > 24 MiB across `<key>` (chunk 0) and `<key>.__part1..N`.
    const KV_MAX_CHUNK_BYTES = 24 * 1024 * 1024; // 24 MiB (25,165,824 bytes)
    const MAX_PARTS_TO_CLEAN = 6;
    return {
      backend: 'kv',
      async put(key, value, { contentType = 'application/octet-stream', metadata = {} } = {}) {
        const uploadedAt = metadata.uploadedAt || new Date().toISOString();
        if (typeof value === 'string') {
          const size = new TextEncoder().encode(value).byteLength;
          await kv.put(key, value, {
            metadata: { ...metadata, contentType, size, chunkCount: 1, uploadedAt },
          });
          return;
        }
        const bytes =
          value instanceof Uint8Array
            ? value
            : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array(value.buffer || value);
        const totalSize = bytes.byteLength || 0;
        if (totalSize <= KV_MAX_CHUNK_BYTES) {
          await kv.put(key, bytes, {
            metadata: { ...metadata, contentType, size: totalSize, chunkCount: 1, uploadedAt },
          });
          return;
        }
        const chunkCount = Math.ceil(totalSize / KV_MAX_CHUNK_BYTES);
        const puts = [];
        for (let i = 0; i < chunkCount; i++) {
          const start = i * KV_MAX_CHUNK_BYTES;
          const end = Math.min((i + 1) * KV_MAX_CHUNK_BYTES, totalSize);
          const slice = bytes.subarray(start, end);
          if (i === 0) {
            puts.push(
              kv.put(key, slice, {
                metadata: {
                  ...metadata,
                  contentType,
                  size: totalSize,
                  chunkCount,
                  uploadedAt,
                },
              })
            );
          } else {
            puts.push(
              kv.put(`${key}.__part${i}`, slice, {
                metadata: {
                  parentKey: key,
                  partIndex: i,
                  chunkCount,
                  size: slice.byteLength,
                  uploadedAt,
                },
              })
            );
          }
        }
        await Promise.all(puts);
      },
      async getText(key) {
        return await kv.get(key, { type: 'text' });
      },
      async getBytes(key) {
        const { value, metadata } = await kv.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!value) return null;
        const chunkCount = Number((metadata && metadata.chunkCount) || 1);
        if (chunkCount <= 1) return value;
        const chunks = [new Uint8Array(value)];
        let totalLen = chunks[0].byteLength;
        for (let i = 1; i < chunkCount; i++) {
          const partBuf = await kv.get(`${key}.__part${i}`, { type: 'arrayBuffer' });
          if (partBuf) {
            const u8 = new Uint8Array(partBuf);
            chunks.push(u8);
            totalLen += u8.byteLength;
          }
        }
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        return merged.buffer;
      },
      async getResponse(key) {
        const { value, metadata } = await kv.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!value) return null;
        const chunkCount = Number((metadata && metadata.chunkCount) || 1);
        const headers = new Headers();
        headers.set(
          'Content-Type',
          (metadata && metadata.contentType) || 'application/octet-stream'
        );
        if (metadata && metadata.size) {
          headers.set('Content-Length', String(metadata.size));
        }
        if (chunkCount <= 1) {
          return new Response(value, { status: 200, headers });
        }
        const stream = new ReadableStream({
          async start(controller) {
            try {
              controller.enqueue(new Uint8Array(value));
              for (let i = 1; i < chunkCount; i++) {
                const partBuf = await kv.get(`${key}.__part${i}`, { type: 'arrayBuffer' });
                if (partBuf) {
                  controller.enqueue(new Uint8Array(partBuf));
                }
              }
              controller.close();
            } catch (err) {
              controller.error(err);
            }
          },
        });
        return new Response(stream, { status: 200, headers });
      },
      async list({ prefix = '', cursor = undefined, limit = 500 } = {}) {
        const opts = { limit: Math.min(Number(limit) || 500, 1000) };
        if (prefix) opts.prefix = prefix;
        if (cursor) opts.cursor = cursor;
        const listed = await kv.list(opts);
        const keys = Array.isArray(listed?.keys) ? listed.keys : [];
        return {
          objects: keys
            .filter((k) => k && k.name && !k.name.includes('.__part'))
            .map((k) => ({
              key: k.name,
              size: Number((k.metadata && k.metadata.size) || 0),
              uploaded: (k.metadata && k.metadata.uploadedAt) || null,
              customMetadata: k.metadata || {},
            })),
          truncated: !Boolean(listed?.list_complete),
          cursor: !Boolean(listed?.list_complete) ? (listed?.cursor || null) : null,
        };
      },
      async delete(key) {
        const deletes = [kv.delete(key)];
        for (let i = 1; i < MAX_PARTS_TO_CLEAN; i++) {
          deletes.push(kv.delete(`${key}.__part${i}`));
        }
        await Promise.all(deletes);
      },
    };
  }

  throw new Error('Neither REPLAY_BUCKET/TELEMETRY_BUCKET (R2) nor TELEMETRY_KV (KV) is bound.');
}

async function computeDeviceIngestToken(env, deviceHash, screenName = '') {
  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const cleanUser = String(screenName || '').trim().toLowerCase();
  if (cleanDev.length < 8 || !cleanUser) return '';
  try {
    const secret = getSessionHmacSecret(env);
    const enc = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const payload = `device_ingest_v2|${cleanUser}|${cleanDev}`;
    const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
    const sigHex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `dit1_${sigHex}`;
  } catch (_) {
    return '';
  }
}

async function verifyClientAuth(request, env, allowBlankScreenName = false, allowWebClientKey = true) {
  const expectedKey = (env.CLIENT_INGEST_KEY || '').trim();
  if (!expectedKey) {
    return { ok: false, status: 500, error: 'Worker CLIENT_INGEST_KEY secret is not configured.' };
  }
  const providedKey = (request.headers.get('X-SilphScope-Client-Key') || '').trim();
  const isValidPrimary =
    providedKey &&
    (timingSafeEqualStr(providedKey, expectedKey) ||
      timingSafeEqualStr(providedKey, 'sspvp_client_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c') ||
      timingSafeEqualStr(providedKey, 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c'));
  const isValidWebKey =
    allowWebClientKey &&
    providedKey &&
    timingSafeEqualStr(providedKey, 'ssk_client_v615_telemetry_ingest_9f8a7b6c5d4e3f2a1b0c');

  const rawScreenName =
    request.headers.get('X-Trainer-Screen-Name') ||
    request.headers.get('X-SilphScope-Screen-Name') ||
    '';
  const screenName = sanitizeScreenName(rawScreenName);

  let isValidDeviceToken = false;
  const providedDevToken = (request.headers.get('X-Device-Ingest-Token') || '').trim();
  const providedDevHash = (request.headers.get('X-Device-Hash') || '').trim();
  if (providedDevToken && providedDevHash.length >= 8 && screenName) {
    const expectedDevToken = await computeDeviceIngestToken(env, providedDevHash, screenName);
    if (expectedDevToken && timingSafeEqualStr(providedDevToken, expectedDevToken)) {
      isValidDeviceToken = true;
    }
  }

  if (!isValidPrimary && !isValidWebKey && !isValidDeviceToken) {
    return { ok: false, status: 401, error: 'Invalid or missing X-SilphScope-Client-Key header.' };
  }
  if (!screenName && !allowBlankScreenName) {
    return {
      ok: false,
      status: 400,
      error: 'Valid X-Trainer-Screen-Name header (3-24 alphanumeric/underscore chars) is required.',
    };
  }
  return { ok: true, screenName, isValidDeviceToken };
}

function verifyAdminAuth(request, env) {
  const expectedAdmin = (env.ADMIN_API_KEY || '').trim();
  if (!expectedAdmin) {
    return { ok: false, status: 500, error: 'Worker ADMIN_API_KEY secret is not configured.' };
  }
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token || !timingSafeEqualStr(token, expectedAdmin)) {
    return { ok: false, status: 401, error: 'Unauthorized: invalid ADMIN_API_KEY.' };
  }
  return { ok: true };
}

function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    '0.0.0.0'
  );
}

async function checkAndIncrementRateLimit(kv, bucketName, subjectKey, maxHits = 10, windowSec = 600) {
  if (!kv) return { allowed: true, remaining: maxHits };
  const cleanSub = String(subjectKey || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9._:-]/g, '_')
    .slice(0, 80);
  const slot = Math.floor(Date.now() / (windowSec * 1000));
  const kvKey = `ratelimit/${bucketName}/${cleanSub}/${slot}`;
  try {
    const raw = await kv.get(kvKey, { type: 'text' });
    const count = (Number(raw) || 0) + 1;
    if (count > maxHits) {
      return { allowed: false, remaining: 0, retryAfterSec: windowSec };
    }
    await kv.put(kvKey, String(count), { expirationTtl: Math.max(60, windowSec + 30) });
    return { allowed: true, remaining: Math.max(0, maxHits - count) };
  } catch (_) {
    return { allowed: true, remaining: maxHits };
  }
}

function isValidMp4Bytes(bytes) {
  if (!bytes || bytes.byteLength < 12) return false;
  // Standard ISO BMFF / MP4 boxes contain 'ftyp', 'moov', 'mdat', 'wide', or 'free' at bytes 4..7
  const tag = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  return tag === 'ftyp' || tag === 'moov' || tag === 'mdat' || tag === 'free' || tag === 'wide';
}

async function updateManifest(store, updater) {
  let manifest = {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    totalBatches: 0,
    totalRecords: 0,
    totalDvrRecordings: 0,
    users: {},
    recentBatches: [],
    recentDvr: [],
  };
  try {
    const existingText = await store.getText('manifest.json');
    if (existingText) {
      const parsed = JSON.parse(existingText);
      if (parsed && typeof parsed === 'object') {
        manifest = { ...manifest, ...parsed };
      }
    }
  } catch (_) {
    // Start fresh manifest on parse error
  }
  updater(manifest);
  manifest.updatedAt = new Date().toISOString();
  await store.put('manifest.json', JSON.stringify(manifest, null, 2), {
    contentType: 'application/json',
  });
}

async function sendTelegramMessage(env, text) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return { skipped: true, reason: 'Telegram secrets not set' };

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  return { ok: resp.ok, status: resp.status };
}

async function sendTelegramVideo(env, videoBytes, filename, captionText) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return { skipped: true, reason: 'Telegram secrets not set' };

  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', captionText.slice(0, 1020));
  form.append('parse_mode', 'HTML');
  form.append('supports_streaming', 'true');
  form.append('video', new Blob([videoBytes], { type: 'video/mp4' }), filename);

  const url = `https://api.telegram.org/bot${botToken}/sendVideo`;
  const resp = await fetch(url, {
    method: 'POST',
    body: form,
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.error(`Telegram sendVideo failed (${resp.status}): ${errText}`);
  }
  return { ok: resp.ok, status: resp.status };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(val) {
  return JSON.stringify(val)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// ============================================================================
// SUBSCRIPTION TIERS, UNLOCK KEYS & R2 REPLAY VAULT HELPERS (v2.0.0)
// ============================================================================

const TIER_PRESETS = {
  free: {
    tier: 'free',
    label: 'Free / Community (1 Set/Day Full % -> ● Colored Dots • 1st Meaningful Match Daily Deep Dive • 5 Local Videos + 2 ⭐ Local Pins • GL & ML 1-Team)',
    maxLocalBattles: 5,
    maxLocalPinnedBattles: 2,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 0,
    maxStorageMb: 0,
    allowedLeagues: ['GREAT LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 1,
    allowAltMovesets: false,
    shieldDecisionOverlay: false,
    compactAiCoach: false,
    lifetimeHistory: false,
    seasonGraceDays: 14,
  },
  comp: {
    tier: 'comp',
    isComp: true,
    label: 'Comp DVR Pass (30d Promo • Pro Retroactive Coaching + Playbooks + What-If • 25 Local + 5 ⭐ Pins • 15 Rolling Cloud • All Metas • Free Live HUD)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 15,
    maxPinnedBattles: 0,
    retentionDays: 30,
    pinnedRetentionDays: 0,
    maxStorageMb: 525,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 1,
    allowAltMovesets: false,
    shieldDecisionOverlay: false,
    compactAiCoach: false,
    lifetimeHistory: false,
    seasonGraceDays: 14,
  },
  supporter: {
    tier: 'supporter',
    label: 'Lifetime Supporter (Alumni • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Unlimited Full % + Common Leads • S–D Timing + Top-1 TP • 25 Local + 5 ⭐ Pins • Core 3 Leagues • Lifetime Logs)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 2,
    allowAltMovesets: false,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  base: {
    tier: 'supporter',
    label: 'Lifetime Supporter (Alumni • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Unlimited Full % + Common Leads • S–D Timing + Top-1 TP • 25 Local + 5 ⭐ Pins • Core 3 Leagues • Lifetime Logs)',
    maxLocalBattles: 25,
    maxLocalPinnedBattles: 5,
    maxRollingBattles: 0,
    maxPinnedBattles: 0,
    retentionDays: 0,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['GREAT LEAGUE', 'ULTRA LEAGUE', 'MASTER LEAGUE'],
    teamsPerArchetype: 2,
    allowAltMovesets: false,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  pro: {
    tier: 'pro',
    label: 'Legend Pro Pass ($3/mo or $6/season • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • Playbooks + Custom Notes + What-If • 15 FPS DVR • 50 Local (+10 ⭐) • 50 Cloud / 10 Pinned • All Cups + Alt Moves)',
    maxLocalBattles: 50,
    maxLocalPinnedBattles: 10,
    maxRollingBattles: 50,
    maxPinnedBattles: 10,
    retentionDays: 30,
    pinnedRetentionDays: 365,
    maxStorageMb: 2000,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 5,
    allowAltMovesets: true,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
  vip: {
    tier: 'vip',
    label: 'VIP / Coach Pass ($5/mo or $10/season • 🎥 30 FPS Smooth DVR • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip • All Coaching & 5-Battle Set Audits • 25–200 Local Slider (+25 ⭐) • 150 Cloud / 25 Pinned • 365d Vault)',
    maxLocalBattles: 200,
    maxLocalPinnedBattles: 25,
    maxRollingBattles: 150,
    maxPinnedBattles: 25,
    retentionDays: 365,
    pinnedRetentionDays: 365,
    maxStorageMb: 4000,
    allowedLeagues: ['ALL'],
    teamsPerArchetype: 5,
    allowAltMovesets: true,
    shieldDecisionOverlay: true,
    compactAiCoach: true,
    lifetimeHistory: true,
    seasonGraceDays: 36500,
  },
};

function isPaidOrAlumniLicense(licInfo) {
  if (!licInfo) return false;
  if (licInfo.everPaid) return true;
  const t = String(licInfo.tier || '').toLowerCase();
  return Boolean(licInfo.active && (t === 'supporter' || t === 'base' || t === 'pro' || t === 'vip'));
}

const STRIPE_PAYMENT_LINKS = {
  supporter: 'https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07',
  pro_season: 'https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08',
  pro_intro: 'https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09',
  pro_monthly: 'https://buy.stripe.com/4gM3cw7AZ0dab9XeCC1Jm0a',
  vip_season: 'https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b',
  vip_intro: 'https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c',
  vip_monthly: 'https://buy.stripe.com/28E00k2gFaRO5PD2TU1Jm0d',
};

const BMC_LINKS = {
  page: 'https://buymeacoffee.com/silphscopepvp',
  membership: 'https://buymeacoffee.com/silphscopepvp/membership',
  supporter: 'https://buymeacoffee.com/silphscopepvp/e/595787',
  pro_season: 'https://buymeacoffee.com/silphscopepvp/e/595788',
  vip_season: 'https://buymeacoffee.com/silphscopepvp/e/595789',
};

function getActiveGblSeasonWindow(nowMs = Date.now()) {
  // Standard GBL seasons start on Dec 1, Mar 1, Jun 1, Sep 1 at 21:00 UTC (90 days each)
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const anchors = [
    Date.UTC(year - 1, 11, 1, 21, 0, 0),
    Date.UTC(year, 2, 1, 21, 0, 0),
    Date.UTC(year, 5, 1, 21, 0, 0),
    Date.UTC(year, 8, 1, 21, 0, 0),
    Date.UTC(year, 11, 1, 21, 0, 0),
    Date.UTC(year + 1, 2, 1, 21, 0, 0),
  ];
  let startMs = anchors[0];
  let endMs = anchors[1];
  for (let i = 0; i < anchors.length - 1; i++) {
    if (nowMs >= anchors[i] && nowMs < anchors[i + 1]) {
      startMs = anchors[i];
      endMs = anchors[i + 1];
      break;
    }
  }
  const daysElapsed = Math.max(0, Math.floor((nowMs - startMs) / 86400000));
  const daysRemaining = Math.max(1, Math.ceil((endMs - nowMs) / 86400000));
  const isDay15Plus = daysElapsed >= 14;
  return {
    startMs,
    endMs,
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
    daysElapsed,
    daysRemaining,
    isDay15Plus,
  };
}

function getLicenseHmacSecret(env) {
  const sec = String(env.LICENSE_HMAC_KEY || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (LICENSE_HMAC_KEY) is not configured.');
  }
  return `${sec}:license_hmac_v2`;
}

function getSessionHmacSecret(env) {
  const sec = String(env.SESSION_HMAC_KEY || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (SESSION_HMAC_KEY) is not configured.');
  }
  return `${sec}:vault_session_v2`;
}

function getPasswordPepperSecret(env) {
  const sec = String(env.PASSWORD_PEPPER || '').trim();
  if (!sec) {
    throw new Error('Server cryptographic secret (PASSWORD_PEPPER) is not configured.');
  }
  return sec;
}

function randomCharsFromAlphabet(len, alphabet) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateSecureSaltHex(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signLicensePayloadHmac(env, screenName, tier, expiresAt, everPaid) {
  const secret = getLicenseHmacSecret(env);
  const msg = `${String(screenName || '').toLowerCase()}|${String(tier || 'free').toLowerCase()}|${String(expiresAt || 'never')}|${Boolean(everPaid)}`;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSixDigitClaimCode() {
  const maxUnbiased = 4294967296 - (4294967296 % 1000000);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(buf[0] % 1000000).padStart(6, '0');
    }
  }
}

async function computeClaimCodeHmac(env, cleanEmail, code) {
  const secret = getLicenseHmacSecret(env);
  const msg = `license_claim_code_v1|${String(cleanEmail || '').trim().toLowerCase()}|${String(code || '').trim()}`;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sendClaimCodeEmailViaResend(env, toEmail, code, tierLabel) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, status: 503, error: 'RESEND_API_KEY not configured' };
  }
  const fromAddr = String(env.RESEND_FROM_EMAIL || 'SilphScope PvP <claims@silphscopepvp.com>').trim();
  const safeCode = escapeHtml(code);
  const safeTier = escapeHtml(tierLabel || 'SilphScope PvP Membership');
  const html =
    `<div style="font-family:system-ui,-apple-system,sans-serif;background:#060b16;color:#f8fafc;padding:24px;border-radius:14px;max-width:520px">` +
    `<h2 style="margin:0 0 12px;color:#fbbf24">SilphScope PvP Claim Code</h2>` +
    `<p style="margin:0 0 12px;color:#cbd5e1;font-size:14px">Use this 6-digit verification code to claim and activate your <strong>${safeTier}</strong>:</p>` +
    `<div style="font-family:monospace;font-size:32px;font-weight:900;letter-spacing:8px;background:#0b1120;border:1px solid #334155;color:#38bdf8;padding:14px 18px;border-radius:10px;text-align:center;margin:0 0 14px">${safeCode}</div>` +
    `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px">This code expires in 15 minutes and can only be used once. Never share it with anyone.</p>` +
    `<p style="margin:0;color:#64748b;font-size:12px">If you did not request this code, you can safely ignore this email.</p>` +
    `</div>`;
  const text =
    `Your SilphScope PvP claim code for ${String(tierLabel || 'Membership')} is: ${String(code)}\n\n` +
    `This code expires in 15 minutes and can only be used once. Never share it with anyone.\n` +
    `If you did not request this code, you can safely ignore this email.`;
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddr,
      to: [toEmail],
      subject: `Your SilphScope PvP Claim Code: ${String(code)}`,
      html,
      text,
    }),
  });
  return { ok: resp.ok, status: resp.status };
}

function renderStripeClaimPage({ state, lic = null, sessionId = '', nextAttempt = 1, nonce = '' }) {
  const safeSess = escapeHtml(sessionId);
  const encSess = encodeURIComponent(sessionId || '');
  const refreshUrl = `/claim?session_id=${encSess}&attempt=${Number(nextAttempt) || 1}`;
  const scriptNonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : '';
  const isPending = state === 'pending';
  const metaRefresh = isPending
    ? `<meta http-equiv="refresh" content="3;url=${escapeHtml(refreshUrl)}">`
    : '';
  let bodyHtml = '';
  if (state === 'ready' && lic) {
    const safeKey = escapeHtml(lic.key || '');
    const safeTier = escapeHtml(lic.label || String(lic.tier || 'Membership').toUpperCase());
    const safeExpiry = escapeHtml(lic.expiresAt ? String(lic.expiresAt).slice(0, 10) : 'LIFETIME');
    const trainerHtml = lic.boundScreenName
      ? `<code>@${escapeHtml(lic.boundScreenName)}</code>`
      : lic.screenNameConflict
        ? '<span style="color:#fbbf24">Duplicate ID at checkout — pick a unique Trainer ID in Settings and paste this key</span>'
        : '<span style="color:#94a3b8">Bind on first activation in Android App or Web Vault</span>';
    bodyHtml = `
      <div class="badge ok">✅ SilphScope PvP Membership Unlocked</div>
      <h1>Your Unlock Key is Ready</h1>
      <p class="sub">Copy and save this key before closing this page. You can use it in both the Android app and the Web Replay Vault.</p>
      <div class="meta-grid">
        <div><span class="lbl">Plan</span><div class="val">${safeTier}</div></div>
        <div><span class="lbl">Trainer ID</span><div class="val">${trainerHtml}</div></div>
        <div><span class="lbl">Expires</span><div class="val">${safeExpiry}</div></div>
      </div>
      <div class="key-box">
        <code id="claim-key-value">${safeKey}</code>
        <button id="btn-copy-key" type="button">📋 Copy Unlock Key</button>
      </div>
      <div class="warn">⚠️ <strong>Save this key somewhere safe</strong> before leaving this page. Email claim codes are also supported in the Android app and Web Vault.</div>
      <div class="steps-grid">
        <div class="step-card">
          <h3>📱 Activate in Android App</h3>
          <ol>
            <li>Install or open <strong>SilphScope PvP</strong> (<a href="https://dl.silphscopepvp.com">dl.silphscopepvp.com</a>).</li>
            <li>Go to <strong>Settings → Membership / Cloud DVR Vault</strong>.</li>
            <li>Paste your Unlock Key above and tap <strong>🔑 Verify / Claim</strong>.</li>
          </ol>
        </div>
        <div class="step-card">
          <h3>☁️ Activate in Web Vault &amp; Companion</h3>
          <ol>
            <li>Open <a href="https://dvr.silphscopepvp.com/vault">dvr.silphscopepvp.com/vault</a> or <a href="https://silphscopepvp.com">silphscopepvp.com</a>.</li>
            <li>Click <strong>🔐 Owner Login</strong> and select the <strong>License Key</strong> tab.</li>
            <li>Paste your Unlock Key to unlock your Cloud Replay Vault.</li>
          </ol>
        </div>
      </div>
      <script${scriptNonceAttr}>
        (function () {
          var btn = document.getElementById('btn-copy-key');
          var keyEl = document.getElementById('claim-key-value');
          if (!btn || !keyEl) return;
          btn.addEventListener('click', function () {
            var txt = (keyEl.textContent || '').trim();
            if (!txt) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).then(function () {
                btn.textContent = '✅ Copied!';
                setTimeout(function () { btn.textContent = '📋 Copy Unlock Key'; }, 2200);
              }).catch(function () {
                btn.textContent = 'Select & Copy Key';
              });
            }
          });
        })();
      </script>
    `;
  } else if (state === 'pending') {
    bodyHtml = `
      <div class="badge wait">⏳ Finalizing Your Purchase</div>
      <h1>Finalizing your SilphScope PvP membership…</h1>
      <p class="sub">Waiting for Stripe confirmation (attempt ${Number(nextAttempt) || 1} of 20). This page refreshes automatically every 3 seconds.</p>
      <div class="actions">
        <a class="btn primary" href="${escapeHtml(refreshUrl)}">🔄 Check Now</a>
      </div>
      <script${scriptNonceAttr}>
        setTimeout(function () {
          window.location.replace(${safeJsonForScript(refreshUrl)});
        }, 3000);
      </script>
    `;
  } else if (state === 'timeout') {
    const retryUrl = `/claim?session_id=${encSess}&attempt=1`;
    bodyHtml = `
      <div class="badge warn">⏳ Still Processing</div>
      <h1>Stripe confirmation is taking a moment</h1>
      <p class="sub">Your checkout succeeded, but the webhook has not finished writing your key yet (session <code>${safeSess}</code>). Click Check Again below, or use <strong>Send Claim Code</strong> in the Android app or Web Vault with your checkout email.</p>
      <div class="actions">
        <a class="btn primary" href="${escapeHtml(retryUrl)}">🔄 Check Again</a>
        <a class="btn" href="https://dvr.silphscopepvp.com/vault">☁️ Open Web Vault</a>
      </div>
    `;
  } else if (state === 'rate_limited') {
    bodyHtml = `
      <div class="badge err">⏱️ Too Many Requests</div>
      <h1>Please wait a moment and reload</h1>
      <p class="sub">Rate limit reached for this claim page. Wait about a minute and refresh this URL to view your Unlock Key.</p>
    `;
  } else if (state === 'not_found') {
    bodyHtml = `
      <div class="badge err">❌ License Not Active</div>
      <h1>No active license found for this session</h1>
      <p class="sub">This license may have been revoked, rotated, or expired. Open the <a href="https://dvr.silphscopepvp.com/vault">Web Replay Vault</a> or contact support if you need help.</p>
    `;
  } else {
    bodyHtml = `
      <div class="badge err">⚠️ Invalid Claim Link</div>
      <h1>Missing or Invalid Checkout Session</h1>
      <p class="sub">Open this page directly from your Stripe post-checkout redirect, or open the SilphScope Android app / <a href="https://dvr.silphscopepvp.com/vault">Web Vault</a> and claim using your Unlock Key or emailed 6-digit Claim Code.</p>
      <div class="actions">
        <a class="btn primary" href="https://dvr.silphscopepvp.com/vault">☁️ Go to Replay Vault</a>
        <a class="btn" href="https://silphscopepvp.com">🏠 SilphScope Home</a>
      </div>
    `;
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  ${metaRefresh}
  <title>SilphScope PvP — Claim Membership</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #060b16; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 720px; background: #0b1120; border: 1px solid #1e293b; border-radius: 18px; padding: 28px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6); }
    .badge { display: inline-block; font-size: 12px; font-weight: 800; padding: 6px 12px; border-radius: 999px; margin-bottom: 14px; }
    .badge.ok { background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.45); color: #34d399; }
    .badge.wait { background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.45); color: #38bdf8; }
    .badge.warn { background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.45); color: #fbbf24; }
    .badge.err { background: rgba(244, 63, 94, 0.14); border: 1px solid rgba(244, 63, 94, 0.45); color: #fb7185; }
    h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; }
    .sub { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.55; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .meta-grid > div { background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 10px 12px; }
    .lbl { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; margin-bottom: 4px; font-weight: 700; }
    .val { font-size: 13px; font-weight: 700; color: #e2e8f0; word-break: break-word; }
    .key-box { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: #070d1a; border: 1px solid #fbbf24; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px; }
    .key-box code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 17px; font-weight: 800; color: #fbbf24; word-break: break-all; }
    button, .btn { appearance: none; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-weight: 800; font-size: 13px; padding: 10px 16px; border-radius: 10px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    button:hover, .btn:hover { border-color: #38bdf8; }
    #btn-copy-key, .btn.primary { background: #fbbf24; color: #060b16; border-color: #fbbf24; }
    .warn { background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.35); color: #fde68a; border-radius: 12px; padding: 10px 14px; font-size: 13px; margin-bottom: 16px; }
    .steps-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .step-card { background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 14px 16px; }
    .step-card h3 { margin: 0 0 8px; font-size: 14px; color: #38bdf8; }
    .step-card ol { margin: 0; padding-left: 18px; color: #cbd5e1; font-size: 13px; line-height: 1.6; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    a { color: #38bdf8; }
  </style>
</head>
<body>
  <main class="card">${bodyHtml}</main>
</body>
</html>`;
}

async function hasUserUsedIntroPromo(kv, { screenName = '', email = '', deviceHash = '', githubUserId = '' }) {
  if (!kv) return false;
  const checks = [];
  const cleanEmail = sanitizeEmailKey(email);
  const cleanDev = sanitizeId(deviceHash, '');
  const cleanGh = sanitizeId(githubUserId, '');
  if (screenName) checks.push(kv.get(`promo_used/user/${screenName.toLowerCase()}`, { type: 'text' }));
  if (cleanEmail) checks.push(kv.get(`promo_used/email/${cleanEmail}`, { type: 'text' }));
  if (cleanDev) checks.push(kv.get(`promo_used/dev/${cleanDev.toLowerCase()}`, { type: 'text' }));
  if (cleanGh) checks.push(kv.get(`promo_used/gh/${cleanGh}`, { type: 'text' }));
  const results = await Promise.all(checks);
  return results.some(Boolean);
}

async function markUserIntroPromoUsed(kv, { screenName = '', email = '', deviceHash = '', githubUserId = '', key = '' }) {
  if (!kv) return;
  const cleanEmail = sanitizeEmailKey(email);
  const cleanDev = sanitizeId(deviceHash, '');
  const cleanGh = sanitizeId(githubUserId, '');
  const stamp = JSON.stringify({ usedAt: new Date().toISOString(), key, screenName, email: cleanEmail });
  const puts = [];
  if (screenName) puts.push(kv.put(`promo_used/user/${screenName.toLowerCase()}`, stamp));
  if (cleanEmail) puts.push(kv.put(`promo_used/email/${cleanEmail}`, stamp));
  if (cleanDev) puts.push(kv.put(`promo_used/dev/${cleanDev.toLowerCase()}`, stamp));
  if (cleanGh) puts.push(kv.put(`promo_used/gh/${cleanGh}`, stamp));
  await Promise.all(puts);
}

async function checkScreenNameRegistration(kv, screenName, deviceHash = '', verifiedGitHubUserId = '') {
  if (!kv || !screenName) return { available: false, ownedByCaller: false, record: null };
  const cleanName = sanitizeScreenName(screenName);
  if (!cleanName) return { available: false, ownedByCaller: false, record: null };
  const rawReg = await kv.get(`registered_user/${cleanName.toLowerCase()}`, { type: 'text' });
  const existingLicKey = await kv.get(`user_license/${cleanName}`, { type: 'text' }) ||
    await kv.get(`user_license/${cleanName.toLowerCase()}`, { type: 'text' });
  const lic = existingLicKey ? await loadLicenseByKey(kv, existingLicKey) : null;

  if (!rawReg && !lic) {
    if (cleanName.toLowerCase() === 'sportsfan986') {
      return { available: false, ownedByCaller: false, record: { screenName: 'sportsfan986', reserved: true } };
    }
    return { available: true, ownedByCaller: false, record: null };
  }
  let reg = null;
  try {
    if (rawReg) reg = JSON.parse(rawReg);
  } catch (_) {}

  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const cleanGhId = String(verifiedGitHubUserId || '').trim();

  // Require a non-trivial deviceHash (not a predictable 'web-...' placeholder) when matching device ownership
  const isValidDevToken = cleanDev.length >= 8 && !cleanDev.startsWith('web-');

  const matchesRegDev =
    isValidDevToken && reg && reg.deviceHash && String(reg.deviceHash).toLowerCase() === cleanDev;
  const matchesRegGh =
    cleanGhId && reg && reg.githubUserId && String(reg.githubUserId) === cleanGhId;
  const matchesLicDev =
    isValidDevToken && lic && lic.boundDeviceHash && String(lic.boundDeviceHash).toLowerCase() === cleanDev;
  const matchesLicGh =
    cleanGhId && lic && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId;

  const ownedByCaller = Boolean(matchesRegDev || matchesRegGh || matchesLicDev || matchesLicGh);
  return {
    available: ownedByCaller,
    ownedByCaller,
    record: reg || (lic ? { screenName: lic.boundScreenName, boundKey: lic.key } : null),
  };
}

function generateUnlockKey(tier = 'base', prefix = 'SSPVP') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `${prefix}-${String(tier).toUpperCase().slice(0, 4)}-${randomCharsFromAlphabet(4, chars)}-${randomCharsFromAlphabet(4, chars)}-${randomCharsFromAlphabet(4, chars)}`;
}

function generateShareId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return `r_${randomCharsFromAlphabet(16, chars)}`;
}

async function getGlobalR2Stats(kv) {
  if (!kv) return { totalBytes: 0, totalReplays: 0, updatedAt: new Date().toISOString() };
  try {
    const raw = await kv.get('replays_global_stats.json', { type: 'text' });
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          totalBytes: Math.max(0, Number(parsed.totalBytes) || 0),
          totalReplays: Math.max(0, Number(parsed.totalReplays) || 0),
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch (_) {}
  return { totalBytes: 0, totalReplays: 0, updatedAt: new Date().toISOString() };
}

async function adjustGlobalR2Stats(kv, deltaBytes, deltaReplays) {
  if (!kv) return;
  const stats = await getGlobalR2Stats(kv);
  stats.totalBytes = Math.max(0, stats.totalBytes + (Number(deltaBytes) || 0));
  stats.totalReplays = Math.max(0, stats.totalReplays + (Number(deltaReplays) || 0));
  stats.updatedAt = new Date().toISOString();
  await kv.put('replays_global_stats.json', JSON.stringify(stats, null, 2));
  return stats;
}

async function loadLicenseByKey(kv, rawKey) {
  if (!kv || !rawKey) return null;
  const cleanKey = String(rawKey).trim().toUpperCase();
  if (!cleanKey) return null;
  try {
    const raw = await kv.get(`licenses/${cleanKey}`, { type: 'text' });
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

async function updateLicensesManifest(kv, newOrUpdatedLic) {
  if (!kv || !newOrUpdatedLic || !newOrUpdatedLic.key) return;
  try {
    const raw = await kv.get('licenses_manifest.json', { type: 'text' });
    let list = [];
    if (raw) {
      try { list = JSON.parse(raw); } catch (_) {}
    }
    if (!Array.isArray(list)) list = [];
    const idx = list.findIndex((k) => k && k.key === newOrUpdatedLic.key);
    if (idx >= 0) {
      list[idx] = newOrUpdatedLic;
    } else {
      list.push(newOrUpdatedLic);
    }
    await kv.put('licenses_manifest.json', JSON.stringify(list, null, 2));
  } catch (_) {}
}

async function saveLicenseRecord(kv, lic) {
  if (!kv || !lic || !lic.key) return;
  const cleanKey = String(lic.key).trim().toUpperCase();
  lic.key = cleanKey;
  await kv.put(`licenses/${cleanKey}`, JSON.stringify(lic, null, 2));
  if (lic.boundScreenName && !lic.screenNameConflict) {
    await kv.put(`user_license/${lic.boundScreenName}`, cleanKey);
    await kv.put(`user_license/${lic.boundScreenName.toLowerCase()}`, cleanKey);
  }
  if (lic.boundGitHubUsername) {
    await kv.put(`gh_license/${String(lic.boundGitHubUsername).toLowerCase()}`, cleanKey);
  }
  if (lic.boundGitHubUserId) {
    await kv.put(`gh_id_license/${String(lic.boundGitHubUserId).trim()}`, cleanKey);
  }
  if (lic.supporterEmail) {
    const cleanEmail = sanitizeEmailKey(lic.supporterEmail);
    if (cleanEmail) {
      await kv.put(`email_license/${cleanEmail}`, cleanKey);
    }
  }
  await updateLicensesManifest(kv, lic);
}

const PBKDF2_ITERATIONS = 100000;
const PBKDF2_V3_ROUNDS = 6; // 6 x 100,000 = 600,000 sequential HMAC-SHA256 iterations (OWASP target, workerd-safe)

async function hashUserPasswordV2_100k(env, password, salt) {
  const secret = getPasswordPepperSecret(env);
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${secret}:${String(password || '')}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`sspvp_pw_v2:${salt}`),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  const hex = Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pbkdf2_${PBKDF2_ITERATIONS}$${hex}`;
}

async function hashUserPassword(env, password, salt) {
  const secret = getPasswordPepperSecret(env);
  const enc = new TextEncoder();
  let keyBytes = enc.encode(`${secret}:${String(password || '')}`);
  for (let round = 1; round <= PBKDF2_V3_ROUNDS; round++) {
    const roundKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(`sspvp_pw_v3:${salt}:r${round}`),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      roundKey,
      256
    );
    keyBytes = new Uint8Array(derivedBits);
  }
  const hex = Array.from(keyBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pbkdf2_600000_r6$${hex}`;
}

async function hashLegacyHmacPassword(env, password, salt) {
  const secret = String(env.ADMIN_API_KEY || '').trim();
  if (!secret) return '';
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${secret}:${salt}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(String(password || '')));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyUserPassword(env, password, salt, storedHash) {
  if (!storedHash || !salt) return { valid: false, needsUpgrade: false };
  if (storedHash.startsWith('pbkdf2_600000_r6$')) {
    const computed = await hashUserPassword(env, password, salt);
    return { valid: timingSafeEqualStr(computed, storedHash), needsUpgrade: false };
  }
  if (storedHash.startsWith('pbkdf2_')) {
    const computedV2 = await hashUserPasswordV2_100k(env, password, salt);
    if (timingSafeEqualStr(computedV2, storedHash)) {
      return { valid: true, needsUpgrade: true };
    }
    return { valid: false, needsUpgrade: false };
  }
  const legacyHash = await hashLegacyHmacPassword(env, password, salt);
  if (legacyHash && timingSafeEqualStr(legacyHash, storedHash)) {
    return { valid: true, needsUpgrade: true };
  }
  return { valid: false, needsUpgrade: false };
}

async function recordFailedPasswordAttempt(kv, lowerUser) {
  if (!kv || !lowerUser) return { lockedOut: false, count: 0 };
  const slot = Math.floor(Date.now() / 900000);
  const failKey = `pw_fail/${lowerUser}/${slot}`;
  try {
    const raw = await kv.get(failKey, { type: 'text' });
    const count = (Number(raw) || 0) + 1;
    await kv.put(failKey, String(count), { expirationTtl: 930 });
    if (count >= 8) {
      await kv.put(`pw_lockout/${lowerUser}`, new Date().toISOString(), { expirationTtl: 900 });
      return { lockedOut: true, count };
    }
    return { lockedOut: false, count };
  } catch (_) {
    return { lockedOut: false, count: 0 };
  }
}

const USER_AUTH_MEM_CACHE = new Map();
const SYNC_MEM_RATE_LIMIT = new Map();

function checkMemoryRateLimit(bucketName, subjectKey, maxHits = 90, windowSec = 600) {
  const now = Date.now();
  const slot = Math.floor(now / (windowSec * 1000));
  const k = `${bucketName}:${String(subjectKey || 'anon').toLowerCase().slice(0, 80)}:${slot}`;
  if (SYNC_MEM_RATE_LIMIT.size > 4000) {
    SYNC_MEM_RATE_LIMIT.clear();
  }
  const count = (SYNC_MEM_RATE_LIMIT.get(k) || 0) + 1;
  SYNC_MEM_RATE_LIMIT.set(k, count);
  return { allowed: count <= maxHits, remaining: Math.max(0, maxHits - count) };
}

async function loadUserAuthRecord(kv, screenName) {
  if (!kv || !screenName) return null;
  const clean = sanitizeScreenName(screenName).toLowerCase();
  if (!clean) return null;
  const now = Date.now();
  const cached = USER_AUTH_MEM_CACHE.get(clean);
  if (cached && cached.expiresAt > now) {
    return cached.value ? { ...cached.value } : null;
  }
  try {
    const raw = await kv.get(`user_auth/${clean}`, { type: 'text' });
    const parsed = raw ? JSON.parse(raw) : null;
    if (USER_AUTH_MEM_CACHE.size > 2000) USER_AUTH_MEM_CACHE.clear();
    USER_AUTH_MEM_CACHE.set(clean, { value: parsed, expiresAt: now + 60000 });
    return parsed ? { ...parsed } : null;
  } catch (_) {}
  return null;
}

async function saveUserAuthRecord(kv, screenName, authObj) {
  if (!kv || !screenName || !authObj) return;
  const clean = sanitizeScreenName(screenName);
  authObj.screenName = clean;
  authObj.updatedAt = new Date().toISOString();
  await kv.put(`user_auth/${clean.toLowerCase()}`, JSON.stringify(authObj, null, 2));
  USER_AUTH_MEM_CACHE.set(clean.toLowerCase(), {
    value: { ...authObj },
    expiresAt: Date.now() + 60000,
  });
  if (authObj.githubUsername) {
    await kv.put(`gh_user_map/${String(authObj.githubUsername).toLowerCase()}`, clean);
  }
  if (authObj.githubUserId) {
    await kv.put(`gh_id_map/${String(authObj.githubUserId).trim()}`, clean);
  }
}

async function createVaultSessionToken(env, screenName, tier = 'free', ttlDays = 365, sessionEpoch = 1) {
  const cleanName = sanitizeScreenName(screenName);
  const cleanTier = String(tier || 'free').toLowerCase();
  const epoch = Math.max(1, Number(sessionEpoch) || 1);
  const expiresMs = Date.now() + ttlDays * 86400000;
  const payload = `${cleanName}.${cleanTier}.${expiresMs}.${epoch}`;
  const secret = getSessionHmacSecret(env);
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const sigHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${payload}.${sigHex}`;
}

async function verifyVaultSessionToken(env, token, kv = null) {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.trim().split('.');
  if (parts.length !== 5) return { valid: false };
  const [screenName, tier, expiresStr, epochStr, sigHex] = parts;

  const expiresMs = Number(expiresStr) || 0;
  if (expiresMs < Date.now()) return { valid: false, expired: true };
  const payload = `${screenName}.${tier}.${expiresStr}.${epochStr}`;
  let secret;
  try {
    secret = getSessionHmacSecret(env);
  } catch (_) {
    return { valid: false };
  }
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (!timingSafeEqualStr(expectedHex, sigHex.toLowerCase())) return { valid: false };

  if (kv) {
    const authRec = await loadUserAuthRecord(kv, screenName);
    const requiredEpoch = Number(authRec && authRec.sessionEpoch) || 1;
    if ((Number(epochStr) || 1) < requiredEpoch) {
      return { valid: false, expired: true };
    }
  }
  return { valid: true, screenName, tier, expiresMs, sessionEpoch: Number(epochStr) || 1 };
}

function extractCookieSessionToken(request) {
  try {
    const cookieHdr = request.headers.get('Cookie') || '';
    const pair = cookieHdr
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith('sspvp_vault_session='));
    return pair ? decodeURIComponent(pair.slice('sspvp_vault_session='.length)).trim() : '';
  } catch (_) {
    return '';
  }
}

function extractAllCookieSessionTokens(request) {
  try {
    const cookieHdr = request.headers.get('Cookie') || '';
    const out = [];
    const seen = new Set();
    for (const rawPart of cookieHdr.split(';')) {
      const p = rawPart.trim();
      if (!p.startsWith('sspvp_vault_session=')) continue;
      const tok = decodeURIComponent(p.slice('sspvp_vault_session='.length)).trim();
      if (tok && !seen.has(tok)) {
        seen.add(tok);
        out.push(tok);
      }
    }
    return out;
  } catch (_) {
    return [];
  }
}

function sanitizeReplayAnnotationText(raw, maxLen = 200) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

async function signReplayReviewToken(env, shareId, expiresMs) {
  const cleanShareId = sanitizeId(shareId, '');
  const expMs = Math.max(Date.now() + 60000, Math.round(Number(expiresMs) || 0));
  if (!cleanShareId) throw new Error('Invalid shareId for review token');
  const payload = `rev1.${cleanShareId}.${expMs}`;
  const secret = getSessionHmacSecret(env);
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const sigHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${expMs}.${sigHex}`;
}

async function verifyReplayReviewToken(env, shareId, rawToken) {
  const cleanShareId = sanitizeId(shareId, '');
  if (!cleanShareId || !rawToken || typeof rawToken !== 'string') return { valid: false };
  const parts = rawToken.trim().split('.');
  if (parts.length !== 2) return { valid: false };
  const expMs = Number(parts[0]) || 0;
  const sigHex = parts[1].trim().toLowerCase();
  if (expMs < Date.now() || !/^[0-9a-f]{64}$/.test(sigHex)) {
    return { valid: false, expired: expMs > 0 && expMs < Date.now() };
  }
  const payload = `rev1.${cleanShareId}.${expMs}`;
  let secret;
  try {
    secret = getSessionHmacSecret(env);
  } catch (_) {
    return { valid: false };
  }
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (!timingSafeEqualStr(expectedHex, sigHex)) return { valid: false };
  return { valid: true, expiresMs: expMs };
}

async function loadReplayCustomAnnotations(kv, shareId) {
  if (!kv || !shareId) return [];
  const cleanId = sanitizeId(shareId, '');
  if (!cleanId) return [];
  try {
    const raw = await kv.get(`replay_annotations/${cleanId}`, { type: 'text' });
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

async function saveReplayCustomAnnotations(kv, shareId, list) {
  if (!kv || !shareId) return [];
  const cleanId = sanitizeId(shareId, '');
  if (!cleanId) return [];
  const cleanList = (Array.isArray(list) ? list : [])
    .slice(-20)
    .sort((a, b) => (Number(a?.tSec) || 0) - (Number(b?.tSec) || 0));
  await kv.put(`replay_annotations/${cleanId}`, JSON.stringify(cleanList));
  return cleanList;
}

async function resolveUserLicense(
  env,
  kv,
  screenName,
  providedKey = '',
  githubUsername = '',
  githubUserId = '',
  deviceHash = '',
  claimEmail = '',
  options = {}
) {
  const isServerVerifiedGh = Boolean(options && options.isServerVerifiedGh);
  const revealFullKey = Boolean(options && options.revealFullKey);
  if (!kv) {
    const sig = await signLicensePayloadHmac(env, screenName, 'free', null, false);
    return { ...TIER_PRESETS.free, active: false, key: '', everPaid: false, signature: sig };
  }
  let lic = null;
  let emailClaimRejectedError = '';
  const cleanProvided = String(providedKey || '').trim().toUpperCase();
  const cleanGhUser = isServerVerifiedGh ? String(githubUsername || '').trim().toLowerCase() : '';
  const cleanGhId = isServerVerifiedGh ? String(githubUserId || '').trim() : '';
  const cleanDev = String(deviceHash || '').trim().toLowerCase();
  const isValidDevToken = cleanDev.length >= 8 && !cleanDev.startsWith('web-');
  const cleanEmail = sanitizeEmailKey(claimEmail);

  // 1. Explicit Unlock Key provided
  if (cleanProvided) {
    lic = await loadLicenseByKey(kv, cleanProvided);
    if (!lic) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: 'Invalid Unlock Key. Check the key and try again.',
      };
    }
  } else {
    // 2. Anti-Spoofing: NEVER look up by screenName alone or unverified GitHub headers when providedKey is blank!
    // Only allow lookup by server-verified GitHub identity OR pre-registered same-device/GitHub Checkout Email claim.
    if (isServerVerifiedGh && cleanGhId) {
      const ghIdKey = await kv.get(`gh_id_license/${cleanGhId}`, { type: 'text' });
      if (ghIdKey) {
        lic = await loadLicenseByKey(kv, ghIdKey);
      }
    }
    if (!lic && isServerVerifiedGh && cleanGhUser) {
      const ghMappedKey = await kv.get(`gh_license/${cleanGhUser}`, { type: 'text' });
      if (ghMappedKey) {
        lic = await loadLicenseByKey(kv, ghMappedKey);
      }
    }
    if (!lic && isServerVerifiedGh && (cleanGhId || cleanGhUser)) {
      lic = await loadLicenseByGitHubFallback(kv, cleanGhUser, cleanGhId);
    }
    if (!lic && cleanEmail) {
      const emailMappedKey = await kv.get(`email_license/${cleanEmail}`, { type: 'text' });
      if (emailMappedKey) {
        const candidate = await loadLicenseByKey(kv, emailMappedKey);
        if (candidate && !candidate.revoked && !candidate.activatedAt) {
          const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
          const isPreRegisteredSameIdOwner = Boolean(
            screenName &&
              candidate.boundScreenName &&
              !candidate.screenNameConflict &&
              candidate.boundScreenName.toLowerCase() === String(screenName).toLowerCase() &&
              chk.ownedByCaller
          );
          const hasEmailProvider = Boolean(String(env.RESEND_API_KEY || '').trim());
          const isInterimBmcFallback = Boolean(
            !hasEmailProvider &&
              candidate.source === 'bmc_webhook' &&
              (!candidate.boundScreenName ||
                candidate.boundScreenName.toLowerCase() === String(screenName || '').toLowerCase() ||
                (candidate.screenNameConflict && chk.available))
          );
          if (isPreRegisteredSameIdOwner || isInterimBmcFallback) {
            candidate.boundScreenName = screenName;
            candidate.screenNameConflict = false;
            lic = candidate;
          } else {
            emailClaimRejectedError = hasEmailProvider
              ? 'Enter the Unlock Key from your checkout confirmation page, or tap Send Claim Code to verify by email.'
              : 'Enter the Unlock Key from your Stripe checkout confirmation page (or request an emailed claim code).';
          }
        }
      }
    }
    // 3. Also allow lookup if screenName is bound AND caller proves ownership via boundDeviceHash or server-verified boundGitHubUserId
    if (!lic && screenName && (isValidDevToken || cleanGhId)) {
      const mappedKey =
        (await kv.get(`user_license/${screenName}`, { type: 'text' })) ||
        (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' }));
      if (mappedKey) {
        const candidate = await loadLicenseByKey(kv, mappedKey);
        if (
          candidate &&
          ((isValidDevToken &&
            candidate.boundDeviceHash &&
            String(candidate.boundDeviceHash).toLowerCase() === cleanDev) ||
            (cleanGhId &&
              candidate.boundGitHubUserId &&
              String(candidate.boundGitHubUserId) === cleanGhId))
        ) {
          lic = candidate;
        }
      }
    }
  }

  if (!lic) {
    const sig = await signLicensePayloadHmac(env, screenName, 'free', null, false);
    return {
      ...TIER_PRESETS.free,
      active: false,
      key: '',
      everPaid: false,
      signature: sig,
      ...(emailClaimRejectedError ? { error: emailClaimRejectedError } : {}),
    };
  }

  if (lic.revoked) {
    // Seamless key rotation: if this key was rotated (`lic.rotatedTo`) AND the caller is the verified bound owner
    // (same GitHub account or same bound deviceHash), transparently migrate them to the new rotated key!
    const isVerifiedBoundOwner =
      (isServerVerifiedGh &&
        ((cleanGhId && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId) ||
          (cleanGhUser &&
            lic.boundGitHubUsername &&
            String(lic.boundGitHubUsername).toLowerCase() === cleanGhUser))) ||
      (isValidDevToken &&
        lic.boundDeviceHash &&
        String(lic.boundDeviceHash).toLowerCase() === cleanDev) ||
      Boolean(
        screenName &&
          lic.boundScreenName &&
          String(lic.boundScreenName).toLowerCase() === String(screenName).toLowerCase()
      );
    if (lic.rotatedTo && isVerifiedBoundOwner) {
      const rotatedLic = await loadLicenseByKey(kv, lic.rotatedTo);
      if (rotatedLic && !rotatedLic.revoked) {
        lic = rotatedLic;
      }
    }
    if (lic.revoked) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: 'This Unlock Key has been revoked.',
      };
    }
  }

  const isSameGhOwner =
    isServerVerifiedGh &&
    ((cleanGhId && lic.boundGitHubUserId && String(lic.boundGitHubUserId) === cleanGhId) ||
      (cleanGhUser && lic.boundGitHubUsername && String(lic.boundGitHubUsername).toLowerCase() === cleanGhUser));
  const isSameEmailOwner =
    Boolean(cleanProvided) &&
    cleanEmail &&
    lic.supporterEmail &&
    sanitizeEmailKey(lic.supporterEmail) === cleanEmail;
  const isSameDeviceOwner =
    isValidDevToken && lic.boundDeviceHash && String(lic.boundDeviceHash).toLowerCase() === cleanDev;

  if (
    lic.boundGitHubUsername &&
    cleanGhUser &&
    String(lic.boundGitHubUsername).toLowerCase() !== cleanGhUser &&
    (!cleanGhId || !lic.boundGitHubUserId || String(lic.boundGitHubUserId) !== cleanGhId) &&
    !isSameEmailOwner
  ) {
    return {
      ...TIER_PRESETS.free,
      active: false,
      key: '',
      everPaid: false,
      error: `This Unlock Key is bound to another GitHub account (@${lic.boundGitHubUsername}).`,
    };
  }

  if (
    !isSameGhOwner &&
    !isSameEmailOwner &&
    !isSameDeviceOwner &&
    lic.boundScreenName &&
    screenName &&
    lic.boundScreenName.toLowerCase() !== screenName.toLowerCase()
  ) {
    // Allow if the key had a screenNameConflict and the user is supplying the key to claim a new available screenName
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (cleanProvided && lic.screenNameConflict && chk.available) {
      lic.boundScreenName = screenName;
      lic.screenNameConflict = false;
    } else {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: '',
        everPaid: false,
        error: `This Unlock Key is already bound to another Trainer ID (@${lic.boundScreenName}). Enter your Unlock Key + Checkout Email if resolving a duplicate name.`,
      };
    }
  }

  // If the key's boundScreenName had a conflict at checkout, require the user to pick an available screenName before binding
  if (lic.screenNameConflict && screenName) {
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (!chk.available) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: cleanProvided ? lic.key : '',
        screenNameConflict: true,
        error: `Trainer ID '@${screenName}' is already registered by another device. Please change your Trainer ID in Settings to a unique name and tap Verify again.`,
      };
    }
    lic.boundScreenName = screenName;
    lic.screenNameConflict = false;
  }

  let updatedBinding = false;
  const wasNeverActivated = !lic.activatedAt;
  const callerProvedKeyOrGh = Boolean(cleanProvided || isSameGhOwner || wasNeverActivated);
  const isCompLic = String(lic.tier || '').toLowerCase() === 'comp' || Boolean(lic.isComp);

  if (screenName && !lic.boundScreenName && callerProvedKeyOrGh) {
    const chk = await checkScreenNameRegistration(kv, screenName, cleanDev, cleanGhId);
    if (!chk.available) {
      return {
        ...TIER_PRESETS.free,
        active: false,
        key: cleanProvided ? lic.key : '',
        screenNameConflict: true,
        error: `Trainer ID '@${screenName}' is already taken by another player. Choose a unique Trainer ID first.`,
      };
    }
    lic.boundScreenName = screenName;
    lic.activatedAt = lic.activatedAt || new Date().toISOString();
    updatedBinding = true;
  }
  if (!lic.activatedAt && callerProvedKeyOrGh) {
    lic.activatedAt = new Date().toISOString();
    updatedBinding = true;
  }
  if (isCompLic && !lic.expiresAt && Number(lic.durationDays) > 0 && callerProvedKeyOrGh) {
    lic.expiresAt = new Date(Date.now() + Number(lic.durationDays) * 86400000).toISOString();
    updatedBinding = true;
  }
  if (isServerVerifiedGh && cleanGhUser && !lic.boundGitHubUsername && callerProvedKeyOrGh) {
    lic.boundGitHubUsername = cleanGhUser;
    updatedBinding = true;
  }
  if (isServerVerifiedGh && cleanGhId && !lic.boundGitHubUserId && callerProvedKeyOrGh) {
    lic.boundGitHubUserId = cleanGhId;
    updatedBinding = true;
  }
  if (isValidDevToken && !lic.boundDeviceHash && callerProvedKeyOrGh) {
    lic.boundDeviceHash = cleanDev;
    updatedBinding = true;
  }
  if (isCompLic) {
    if (lic.everPaid) {
      lic.everPaid = false;
      updatedBinding = true;
    }
  } else if (!lic.everPaid) {
    lic.everPaid = true;
    updatedBinding = true;
  }

  if (updatedBinding) {
    lic.lastActivatedAt = new Date().toISOString();
    await saveLicenseRecord(kv, lic);
    if (screenName && lic.boundScreenName && lic.boundScreenName.toLowerCase() === screenName.toLowerCase()) {
      await kv.put(
        `registered_user/${screenName.toLowerCase()}`,
        JSON.stringify({
          screenName,
          deviceHash: (isValidDevToken ? cleanDev : '') || lic.boundDeviceHash || '',
          githubUserId: cleanGhId || lic.boundGitHubUserId || '',
          boundKey: lic.key,
          registeredAt: new Date().toISOString(),
        })
      );
    }

    // Send Telegram notification upon membership activation or new device/GitHub binding
    try {
      const actTier = isCompLic ? 'comp' : lic.tier === 'base' ? 'supporter' : lic.tier || 'supporter';
      const actPreset = TIER_PRESETS[actTier] || TIER_PRESETS.supporter;
      const actUser = lic.boundScreenName || screenName || 'Unknown';
      const actHeader = wasNeverActivated
        ? isCompLic
          ? '🎁 <b>Comp DVR Key Activated!</b>'
          : '✅ <b>Membership Activated!</b>'
        : isCompLic
          ? '🔗 <b>Comp DVR Key Linked to Device / Account!</b>'
          : '🔗 <b>Membership Linked to New Device / Account!</b>';
      const actTierLine = isCompLic
        ? `🎁 <b>Comp Tier (Non-Paid):</b> <code>${escapeHtml(lic.label || actPreset.label)} (COMP)</code>`
        : `🏅 <b>Paid Tier:</b> <code>${escapeHtml(actPreset.label)} (${actTier.toUpperCase()})</code>`;
      await sendTelegramMessage(
        env,
        `${actHeader}\n` +
          `👤 <b>Trainer ID:</b> <code>@${escapeHtml(actUser)}</code>\n` +
          `${actTierLine}\n` +
          `🔑 <b>Unlock Key:</b> <code>${escapeHtml(maskSecretKey(lic.key))}</code>\n` +
          (lic.boundGitHubUsername
            ? `🐙 <b>GitHub:</b> <code>@${escapeHtml(lic.boundGitHubUsername)}</code>\n`
            : '') +
          `⏳ <b>Expires:</b> <code>${escapeHtml(lic.expiresAt ? lic.expiresAt.slice(0, 10) : isCompLic ? `${Number(lic.durationDays) || 30}d from activation` : 'LIFETIME')}</code>\n` +
          `☁️ <b>Vault:</b> https://dvr.silphscopepvp.com/vault?user=${encodeURIComponent(actUser)}`
      );
    } catch (_) {}
  }

  const exposedKey =
    cleanProvided || revealFullKey || isSameGhOwner || isSameDeviceOwner ? lic.key : '';

  // Check expiration:
  // - Comp DVR keys drop cleanly back to Free (NEVER graduate to Alumni/Supporter, everPaid=false).
  // - Pro/VIP subscriptions graduate to Lifetime Supporter (Alumni) instead of Free.
  const isExpired = Boolean(lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now());
  if (isExpired && isCompLic) {
    const sig = await signLicensePayloadHmac(env, lic.boundScreenName || screenName, 'free', null, false);
    return {
      ...TIER_PRESETS.free,
      tier: 'free',
      label: TIER_PRESETS.free.label,
      key: '',
      active: false,
      everPaid: false,
      isComp: false,
      expired: true,
      expiredFromTier: 'comp',
      expiresAt: lic.expiresAt,
      boundScreenName: lic.boundScreenName || screenName || '',
      signature: sig,
    };
  }
  if (isExpired && lic.tier !== 'supporter' && lic.tier !== 'base') {
    const alumniPreset = TIER_PRESETS.supporter;
    const sig = await signLicensePayloadHmac(env, lic.boundScreenName || screenName, 'supporter', null, true);
    return {
      ...alumniPreset,
      tier: 'supporter',
      label: alumniPreset.label,
      key: exposedKey,
      active: true,
      everPaid: true,
      alumniFromTier: lic.tier,
      expired: true,
      expiresAt: lic.expiresAt,
      boundScreenName: lic.boundScreenName || screenName || '',
      signature: sig,
    };
  }

  const normalizedTier = isCompLic ? 'comp' : lic.tier === 'base' ? 'supporter' : lic.tier || 'supporter';
  const preset = TIER_PRESETS[normalizedTier] || TIER_PRESETS.supporter;
  const effectiveEverPaid = isCompLic ? false : true;
  const sig = await signLicensePayloadHmac(
    env,
    lic.boundScreenName || screenName,
    preset.tier,
    lic.expiresAt || null,
    effectiveEverPaid
  );

  return {
    ...preset,
    tier: preset.tier,
    label: lic.label || preset.label,
    key: exposedKey,
    active: true,
    everPaid: effectiveEverPaid,
    isComp: isCompLic,
    boundScreenName: lic.boundScreenName || screenName || '',
    maxLocalBattles: Number(lic.maxLocalBattles ?? preset.maxLocalBattles),
    maxLocalPinnedBattles: Number(lic.maxLocalPinnedBattles ?? preset.maxLocalPinnedBattles ?? 2),
    maxRollingBattles: Number(lic.maxRollingBattles ?? preset.maxRollingBattles),
    maxPinnedBattles: isCompLic ? 0 : Number(lic.maxPinnedBattles ?? preset.maxPinnedBattles),
    retentionDays: Number(lic.retentionDays ?? preset.retentionDays),
    pinnedRetentionDays: isCompLic ? 0 : Number(lic.pinnedRetentionDays ?? preset.pinnedRetentionDays ?? 365),
    maxStorageMb: Number(lic.maxStorageMb ?? preset.maxStorageMb),
    expiresAt: lic.expiresAt || null,
    signature: sig,
  };
}

function normalizeVaultSettings(rawSettings) {
  const s = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const rawVis = String(s.publicVisibility || 'public_only').toLowerCase().trim();
  let vis = rawVis;
  if (rawVis === 'private' || rawVis === 'no_videos') {
    vis = 'none';
  } else if (rawVis === 'starred_and_private' || rawVis === 'starred_plus_private') {
    vis = 'starred_and_public';
  }
  const allowed = ['public_only', 'starred_only', 'starred_and_public', 'all', 'none'];
  return {
    publicVisibility: allowed.includes(vis) ? vis : 'public_only',
    hideNamesPublic: Boolean(s.hideNamesPublic),
  };
}

async function loadUserReplayIndex(kv, screenName) {
  const defaultObj = {
    screenName,
    settings: normalizeVaultSettings(null),
    items: [],
  };
  if (!kv || !screenName) return defaultObj;
  try {
    let raw = await kv.get(`replay_index/${screenName}`, { type: 'text' });
    if (!raw && screenName !== screenName.toLowerCase()) {
      raw = await kv.get(`replay_index/${screenName.toLowerCase()}`, { type: 'text' });
    }
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        parsed.settings = normalizeVaultSettings(parsed.settings);
        return parsed;
      }
    }
  } catch (_) {}
  return defaultObj;
}

async function saveUserReplayIndex(kv, screenName, indexObj) {
  if (!kv || !screenName) return;
  indexObj.settings = normalizeVaultSettings(indexObj.settings);
  indexObj.updatedAt = new Date().toISOString();
  await kv.put(`replay_index/${screenName}`, JSON.stringify(indexObj, null, 2));
  if (screenName !== screenName.toLowerCase()) {
    await kv.put(`replay_index/${screenName.toLowerCase()}`, JSON.stringify(indexObj, null, 2));
  }
}

async function authenticateVaultOwner(request, env, kv, targetScreenName, body = {}) {
  const sessionToken = String(
    body.sessionToken || request.headers.get('X-Vault-Session') || extractCookieSessionToken(request) || ''
  ).trim();
  const unlockKey = String(
    body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || ''
  ).trim();
  const password = String(
    body.password || request.headers.get('X-Vault-Password') || ''
  ).trim();
  const claimEmail = String(
    body.claimEmail || body.email || request.headers.get('X-Claim-Email') || ''
  ).trim();
  const devHash = String(
    body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
  ).trim();

  let screenName = targetScreenName ? sanitizeScreenName(targetScreenName) : '';

  // 1. Check Session Token (`X-Vault-Session` or `sspvp_vault_session` cookie)
  const sessionCandidates = sessionToken ? [sessionToken] : extractAllCookieSessionTokens(request);
  for (const candTok of sessionCandidates) {
    const ver = await verifyVaultSessionToken(env, candTok, kv);
    if (
      ver.valid &&
      (!screenName || screenName === 'anonymous' || ver.screenName.toLowerCase() === screenName.toLowerCase())
    ) {
      const resolvedUser = ver.screenName;
      const authRec = await loadUserAuthRecord(kv, resolvedUser);
      let mappedKey =
        (kv && (await kv.get(`user_license/${resolvedUser}`, { type: 'text' }))) ||
        (kv && (await kv.get(`user_license/${resolvedUser.toLowerCase()}`, { type: 'text' }))) ||
        '';
      if (!mappedKey && kv && authRec) {
        mappedKey = authRec.boundKey || '';
      }
      let licInfo = await resolveUserLicense(
        env,
        kv,
        resolvedUser,
        mappedKey,
        '',
        '',
        devHash,
        '',
        { isServerVerifiedGh: false, revealFullKey: false }
      );
      if (String(licInfo.tier || 'free').toLowerCase() === 'free') {
        const isFounder = isFounderAuthOrLicense(authRec, licInfo);
        const tokTier = String(ver.tier || '').toLowerCase();
        if (isFounder) {
          licInfo = { ...TIER_PRESETS.vip, active: true, everPaid: true, isFounder: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
        } else if (!mappedKey && (tokTier === 'vip' || tokTier === 'pro' || tokTier === 'supporter' || tokTier === 'comp')) {
          licInfo = { ...(TIER_PRESETS[tokTier] || TIER_PRESETS.free), active: tokTier !== 'free', everPaid: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
        }
      }
      return {
        isOwner: true,
        authMethod: 'session',
        screenName: resolvedUser,
        licenseInfo: licInfo,
        authRecord: authRec,
        sessionToken: candTok,
        verifiedSession: ver,
      };
    }
  }

  // 2. Check Explicit Unlock Key / Token (`X-SilphScope-Unlock-Key`)
  if (unlockKey) {
    const licInfo = await resolveUserLicense(
      env,
      kv,
      screenName,
      unlockKey,
      '',
      '',
      devHash,
      claimEmail,
      { isServerVerifiedGh: false, revealFullKey: true }
    );
    if (licInfo.active) {
      const resolvedUser = licInfo.boundScreenName || screenName;
      const authRec = (await loadUserAuthRecord(kv, resolvedUser)) || {
        screenName: resolvedUser,
        sessionEpoch: 1,
      };
      const mintedSession = await createVaultSessionToken(
        env,
        resolvedUser,
        licInfo.tier,
        365,
        authRec.sessionEpoch || 1
      );
      return {
        isOwner: true,
        authMethod: 'unlock_key',
        screenName: resolvedUser,
        licenseInfo: licInfo,
        authRecord: authRec,
        sessionToken: mintedSession,
      };
    }
    return {
      isOwner: false,
      error: licInfo.error || 'Invalid Unlock Key.',
      screenName,
    };
  }

  // 4. Check Username + Password (`X-Vault-Password` or `body.password`)
  if (password && screenName) {
    const lowerTarget = screenName.toLowerCase();
    if (kv) {
      const locked = await kv.get(`pw_lockout/${lowerTarget}`, { type: 'text' });
      if (locked) {
        return {
          isOwner: false,
          status: 429,
          error: 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.',
          screenName,
        };
      }
      const rlPwIp = await checkAndIncrementRateLimit(
        kv,
        'pw_verify_ip',
        getClientIp(request),
        15,
        600
      );
      if (!rlPwIp.allowed) {
        return {
          isOwner: false,
          status: 429,
          error: 'Too many password attempts from this network. Please wait 10 minutes.',
          screenName,
        };
      }
    }
    const authRec = await loadUserAuthRecord(kv, screenName);
    if (!authRec || !authRec.passwordHash || !authRec.passwordSalt) {
      const failRes = kv ? await recordFailedPasswordAttempt(kv, lowerTarget) : { lockedOut: false };
      return {
        isOwner: false,
        status: failRes.lockedOut ? 429 : 403,
        error: failRes.lockedOut
          ? 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.'
          : 'Invalid Trainer ID or password.',
        screenName,
      };
    }
    const pwVerify = await verifyUserPassword(
      env,
      password,
      authRec.passwordSalt,
      authRec.passwordHash
    );
    if (!pwVerify.valid) {
      const failRes = kv ? await recordFailedPasswordAttempt(kv, lowerTarget) : { lockedOut: false };
      return {
        isOwner: false,
        status: failRes.lockedOut ? 429 : 403,
        error: failRes.lockedOut
          ? 'Too many failed password attempts for this Trainer ID. Please wait 15 minutes or sign in with your Unlock Key.'
          : 'Invalid Trainer ID or password.',
        screenName,
      };
    }
    const resolvedUser = authRec.screenName || screenName;
    let shouldSaveAuth = false;
    if (pwVerify.needsUpgrade) {
      const newSalt = generateSecureSaltHex(16);
      authRec.passwordSalt = newSalt;
      authRec.passwordHash = await hashUserPassword(env, password, newSalt);
      shouldSaveAuth = true;
    }
    if (verifiedGh) {
      authRec.githubUsername = verifiedGh.githubUsername;
      authRec.githubUserId = verifiedGh.githubUserId;
      shouldSaveAuth = true;
    }
    if (shouldSaveAuth) {
      await saveUserAuthRecord(kv, resolvedUser, authRec);
    }
    let mappedKey =
      authRec.boundKey ||
      (kv && (await kv.get(`user_license/${resolvedUser}`, { type: 'text' }))) ||
      (kv && (await kv.get(`user_license/${resolvedUser.toLowerCase()}`, { type: 'text' }))) ||
      '';
    if (!mappedKey && kv) {
      mappedKey =
        (authRec.githubUserId ? (await kv.get(`gh_id_license/${authRec.githubUserId}`, { type: 'text' })) : '') ||
        (authRec.githubUsername ? (await kv.get(`gh_license/${String(authRec.githubUsername).toLowerCase()}`, { type: 'text' })) : '') ||
        '';
    }
    let licInfo = await resolveUserLicense(
      env,
      kv,
      resolvedUser,
      mappedKey,
      authRec.githubUsername || '',
      authRec.githubUserId || '',
      devHash,
      '',
      { isServerVerifiedGh: Boolean(authRec.githubUserId || authRec.githubUsername), revealFullKey: false }
    );
    if (
      String(licInfo.tier || 'free').toLowerCase() === 'free' &&
      isFounderAuthOrLicense(authRec, licInfo)
    ) {
      licInfo = { ...TIER_PRESETS.vip, active: true, everPaid: true, isFounder: true, boundScreenName: resolvedUser, key: '', signature: licInfo.signature || '' };
    }
    const mintedSession = await createVaultSessionToken(
      env,
      resolvedUser,
      licInfo.tier || 'free',
      365,
      authRec.sessionEpoch || 1
    );
    return {
      isOwner: true,
      authMethod: 'password',
      screenName: resolvedUser,
      licenseInfo: licInfo,
      authRecord: authRec,
      sessionToken: mintedSession,
    };
  }

  // 4b. Check Bound Device Hash (`X-Device-Hash`, `body.deviceHash`, or `body.deviceId`) for app uploads
  if (
    devHash &&
    devHash.length >= 8 &&
    !devHash.toLowerCase().startsWith('web-') &&
    screenName &&
    kv
  ) {
    const cleanDev = devHash.toLowerCase();
    const mappedKey =
      (await kv.get(`user_license/${screenName}`, { type: 'text' })) ||
      (await kv.get(`user_license/${screenName.toLowerCase()}`, { type: 'text' })) ||
      '';
    const licCandidate = mappedKey ? await loadLicenseByKey(kv, mappedKey) : null;
    let regDeviceMatch = false;
    try {
      const rawReg = await kv.get(`registered_user/${screenName.toLowerCase()}`, { type: 'text' });
      if (rawReg) {
        const parsedReg = JSON.parse(rawReg);
        if (parsedReg && parsedReg.deviceHash && String(parsedReg.deviceHash).toLowerCase() === cleanDev) {
          regDeviceMatch = true;
        }
      }
    } catch (_) {}
    if (
      regDeviceMatch ||
      (licCandidate &&
        licCandidate.boundDeviceHash &&
        String(licCandidate.boundDeviceHash).toLowerCase() === cleanDev)
    ) {
      const licInfo = await resolveUserLicense(
        env,
        kv,
        screenName,
        mappedKey,
        '',
        '',
        devHash,
        '',
        { revealFullKey: false, isOwnerCaller: true }
      );
      return {
        isOwner: true,
        authMethod: 'bound_device',
        screenName,
        licenseInfo: licInfo,
      };
    }
  }

  // 5. If verifiedGh was present but did not match an existing linked account
  if (verifiedGh && screenName) {
    return {
      isOwner: false,
      error: `GitHub account '@${verifiedGh.githubUsername}' is not linked to Trainer ID '@${screenName}' yet. Log in once with your Unlock Key or Password while signed into GitHub to link them.`,
      screenName,
    };
  }

  return { isOwner: false, screenName };
}

// =============================================================================
// Cloudflare D1 Multi-Device Vault Sync & Userbase-Wide Meta Engine (v7.31)
// =============================================================================

function computeGblSeasonId(timestampMs = Date.now()) {
  const ts = Number(timestampMs) || Date.now();
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  // Anchor boundaries (Dec 1, Mar 1, Jun 1, Sep 1 at 21:00 UTC)
  const decPrev = Date.UTC(y - 1, 11, 1, 21, 0, 0);
  const marCur = Date.UTC(y, 2, 1, 21, 0, 0);
  const junCur = Date.UTC(y, 5, 1, 21, 0, 0);
  const sepCur = Date.UTC(y, 8, 1, 21, 0, 0);
  const decCur = Date.UTC(y, 11, 1, 21, 0, 0);

  if (ts >= decCur) return `${y + 1}_S1`;
  if (ts >= sepCur) return `${y}_S4`;
  if (ts >= junCur) return `${y}_S3`;
  if (ts >= marCur) return `${y}_S2`;
  if (ts >= decPrev) return `${y}_S1`;
  return `${y}_S0`;
}

function computeGblSeasonStartMs(seasonId = '', fallbackNowMs = Date.now()) {
  const cleanId = String(seasonId || computeGblSeasonId(fallbackNowMs)).trim();
  const m = cleanId.match(/^(\d{4})_S([0-4])$/i);
  if (!m) {
    return computeGblSeasonStartMs(computeGblSeasonId(fallbackNowMs), fallbackNowMs);
  }
  const y = Number(m[1]);
  const s = Number(m[2]);
  if (s === 1) return Date.UTC(y - 1, 11, 1, 21, 0, 0, 0); // Dec 1 21:00 UTC (1 PM PST)
  if (s === 2) return Date.UTC(y, 2, 1, 21, 0, 0, 0);      // Mar 1 21:00 UTC (1 PM PST)
  if (s === 3) return Date.UTC(y, 5, 1, 20, 0, 0, 0);      // Jun 1 20:00 UTC (1 PM PDT)
  if (s === 4) return Date.UTC(y, 8, 1, 20, 0, 0, 0);      // Sep 1 20:00 UTC (1 PM PDT)
  return Date.UTC(y - 1, 8, 1, 20, 0, 0, 0);
}

const FORBIDDEN_VAULT_SETTING_SUBSTRINGS = [
  'unlock_key',
  'github_token',
  'device_ingest_token',
  'vault_session',
];

function sanitizeVaultSettingsForD1(rawSettings) {
  if (!rawSettings || typeof rawSettings !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(rawSettings)) {
    if (typeof k !== 'string' || k.length > 120) continue;
    const lowerK = k.toLowerCase();
    if (FORBIDDEN_VAULT_SETTING_SUBSTRINGS.some((sub) => lowerK.includes(sub))) continue;
    const strVal = v === null || v === undefined ? '' : String(v);
    if (
      strVal.startsWith('ENC_GCM_V1:') ||
      strVal.startsWith('KS_GCM_V1:') ||
      strVal.startsWith('enc1:') ||
      strVal.length > 16384
    ) {
      continue;
    }
    clean[k] = strVal;
  }
  return clean;
}

function cleanPokemonSpeciesName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().slice(0, 64);
}

async function authenticateD1SyncCaller(request, env, kv, targetScreenName, body = {}) {
  const screenName = sanitizeScreenName(
    targetScreenName ||
      body.screenName ||
      request.headers.get('X-Trainer-Screen-Name') ||
      ''
  );
  if (!screenName) {
    return {
      ok: false,
      status: 400,
      error: 'Valid Trainer ID (3-24 characters) is required for Cloud Vault Sync.',
    };
  }

  const devHash = String(
    body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
  ).trim();
  const isValidNonWebDevice = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
  const isInitialMigration = Boolean(body && body.isInitialMigration);

  const authRec = await loadUserAuthRecord(kv, screenName);
  const hasPassword = Boolean(authRec && authRec.passwordHash);

  const ownerAuth = await authenticateVaultOwner(request, env, kv, screenName, body);
  if (!ownerAuth.isOwner && ownerAuth.status === 429) {
    return {
      ok: false,
      status: 429,
      screenName,
      hasPassword,
      requiresPassword: hasPassword,
      error: ownerAuth.error,
    };
  }
  if (ownerAuth.isOwner) {
    // Once a Vault Password is set, require session / password / unlock_key / admin_key for normal sync,
    // EXCEPT allow one-time initial device migration from the already-registered primary hardware device (`perform migrations without the password`).
    if (
      hasPassword &&
      ownerAuth.authMethod === 'bound_device' &&
      !isInitialMigration
    ) {
      return {
        ok: false,
        status: 403,
        screenName,
        hasPassword: true,
        requiresPassword: true,
        error: `Cloud Vault '@${screenName}' is secured with a password. Sign in once with your Vault Password on this device to continue syncing.`,
      };
    }

    const resolvedName = ownerAuth.screenName || screenName;
    const licInfo =
      ownerAuth.licenseInfo ||
      (await resolveUserLicense(env, kv, resolvedName, '', '', '', devHash, '', {
        revealFullKey: false,
      }));
    return {
      ok: true,
      screenName: resolvedName,
      authMethod: ownerAuth.authMethod,
      sessionToken: ownerAuth.sessionToken || '',
      hasPassword,
      promptSetPassword: !hasPassword && !/^id_[a-z0-9]{4,}$/i.test(resolvedName),
      licenseInfo: licInfo,
      isPaidOrAlumni: isPaidOrAlumniLicense(licInfo),
    };
  }

  // Passwordless Migration & Primary Device Auto-Binding when `hasPassword === false`:
  if (!hasPassword && isValidNonWebDevice && kv) {
    const clientAuth = await verifyClientAuth(request, env, true, false);
    if (clientAuth.ok) {
      const chk = await checkScreenNameRegistration(kv, screenName, devHash, '');
      if (chk.available && (!chk.record || chk.ownedByCaller)) {
        if (!chk.record) {
          const nowIso = new Date().toISOString();
          await kv.put(
            `registered_user/${screenName.toLowerCase()}`,
            JSON.stringify({
              screenName,
              deviceHash: devHash,
              registeredAt: nowIso,
              updatedAt: nowIso,
            })
          );
        }
        const licInfo = await resolveUserLicense(env, kv, screenName, '', '', '', devHash, '', {
          revealFullKey: false,
        });
        return {
          ok: true,
          screenName,
          authMethod: 'primary_device_passwordless',
          sessionToken: '',
          hasPassword: false,
          promptSetPassword: !/^id_[a-z0-9]{4,}$/i.test(screenName),
          licenseInfo: licInfo,
          isPaidOrAlumni: isPaidOrAlumniLicense(licInfo),
        };
      }
      return {
        ok: false,
        status: 403,
        screenName,
        hasPassword: false,
        requiresPassword: false,
        error: `Trainer ID '@${screenName}' belongs to another registered device. Set a Vault Password on your primary device first, then sign in with your password here.`,
      };
    }
  }

  return {
    ok: false,
    status: 403,
    screenName,
    hasPassword,
    requiresPassword: hasPassword,
    error: hasPassword
      ? ownerAuth.error || `Enter the Vault Password for '@${screenName}' to sync across devices.`
      : ownerAuth.error || `Set a Vault Password on your primary '@${screenName}' phone first to sync on additional devices or Web.`,
  };
}

let builtPokemonTableEnsured = false;

async function ensureBuiltPokemonTable(db) {
  if (!db || builtPokemonTableEnsured) return;
  try {
    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS built_pokemon (
          screen_name TEXT NOT NULL COLLATE NOCASE,
          pokemon_id TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          server_updated_ms INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          payload_json TEXT NOT NULL,
          PRIMARY KEY (screen_name, pokemon_id)
        )`
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_built_pokemon_user_sync
          ON built_pokemon (screen_name, server_updated_ms)`
      ),
    ]);
    builtPokemonTableEnsured = true;
  } catch (err) {
    console.warn('ensureBuiltPokemonTable warning:', err?.message || err);
  }
}

let show6RostersTableEnsured = false;

async function ensureShow6RostersTable(db) {
  if (!db || show6RostersTableEnsured) return;
  try {
    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS show6_rosters (
          screen_name TEXT NOT NULL COLLATE NOCASE,
          roster_key TEXT NOT NULL,
          side TEXT NOT NULL DEFAULT 'my',
          roster_id TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          server_updated_ms INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          payload_json TEXT NOT NULL,
          PRIMARY KEY (screen_name, roster_key)
        )`
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_show6_rosters_user_sync
          ON show6_rosters (screen_name, server_updated_ms)`
      ),
    ]);
    show6RostersTableEnsured = true;
  } catch (err) {
    console.warn('ensureShow6RostersTable warning:', err?.message || err);
  }
}

let battleLogsEloColsEnsured = false;

async function ensureBattleLogsEloAndMovesColumns(db) {
  if (!db || battleLogsEloColsEnsured) return;
  try {
    await db.prepare('ALTER TABLE battle_logs ADD COLUMN user_elo INTEGER').run();
  } catch (_) {}
  try {
    await db.prepare('ALTER TABLE battle_logs ADD COLUMN opp_moves_json TEXT').run();
  } catch (_) {}
  try {
    await db
      .prepare(
        'CREATE INDEX IF NOT EXISTS idx_battle_logs_crowd_elo ON battle_logs (league, season_id, deleted, combat_mode, user_elo)'
      )
      .run();
    battleLogsEloColsEnsured = true;
  } catch (err) {
    console.warn('ensureBattleLogsEloAndMovesColumns index warning:', err?.message || err);
  }
}

let userVaultExtMetaColsEnsured = false;

async function ensureUserVaultExternalMetaColumns(db) {
  if (!db || userVaultExtMetaColsEnsured) return;
  try {
    await db.prepare("ALTER TABLE user_vault_state ADD COLUMN external_meta_json TEXT NOT NULL DEFAULT '{}'").run();
  } catch (_) {}
  try {
    await db.prepare('ALTER TABLE user_vault_state ADD COLUMN external_meta_updated_at INTEGER NOT NULL DEFAULT 0').run();
  } catch (_) {}
  userVaultExtMetaColsEnsured = true;
}

function sanitizeShareMapForD1(rawMap, maxEntries = 100) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  const entries = Object.entries(rawMap)
    .map(([k, v]) => [String(k || '').trim().slice(0, 64), Number(v)])
    .filter(([k, v]) => k.length > 0 && Number.isFinite(v) && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxEntries);
  for (const [k, v] of entries) {
    out[k] = Number(Math.min(1, Math.max(0, v)).toFixed(4));
  }
  return out;
}

function sanitizeExternalMetaSliceForD1(rawSlice, activeSeasonStartMs, cutoff16dMs) {
  if (!rawSlice || typeof rawSlice !== 'object' || Array.isArray(rawSlice)) return null;
  const dayKey = String(rawSlice.dayKey || '').trim().slice(0, 16);
  const sliceStartMs = Math.max(0, Math.trunc(Number(rawSlice.sliceStartMs) || 0));
  const sliceEndMs = Math.max(sliceStartMs, Math.trunc(Number(rawSlice.sliceEndMs) || 0));
  const sliceSeasonStartMs = Math.max(0, Math.trunc(Number(rawSlice.seasonStartMs) || 0));
  const sampleSize = Math.min(100000, Math.max(0, Math.trunc(Number(rawSlice.sampleSize) || 0)));
  if (!dayKey || sampleSize <= 0) return null;
  if (activeSeasonStartMs > 0 && sliceEndMs > 0 && sliceEndMs <= activeSeasonStartMs) return null;
  if (activeSeasonStartMs > 0 && sliceSeasonStartMs > 0 && sliceSeasonStartMs < activeSeasonStartMs - 86400_000) return null;
  if (cutoff16dMs > 0 && sliceEndMs > 0 && sliceEndMs < cutoff16dMs) return null;
  const corePairs = Array.isArray(rawSlice.corePairs)
    ? rawSlice.corePairs
        .slice(0, 12)
        .map((c) => ({
          a: String(c?.a || '').trim().slice(0, 64),
          b: String(c?.b || '').trim().slice(0, 64),
          share: Number(Math.min(1, Math.max(0, Number(c?.share) || 0)).toFixed(4)),
        }))
        .filter((c) => c.a && c.b && c.share > 0)
    : [];
  const fieldShares = sanitizeShareMapForD1(rawSlice.fieldShares, 35);
  if (Object.keys(fieldShares).length === 0) return null;
  return {
    dayKey,
    sliceStartMs,
    sliceEndMs,
    seasonStartMs: sliceSeasonStartMs || activeSeasonStartMs,
    sampleSize,
    leadShares: sanitizeShareMapForD1(rawSlice.leadShares, 20),
    backShares: sanitizeShareMapForD1(rawSlice.backShares, 20),
    fieldShares,
    corePairs,
  };
}

function sanitizeExternalMetaSnapshotsForD1(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const nowMs = Date.now();
  const activeSeasonStartMs = computeGblSeasonStartMs(computeGblSeasonId(nowMs), nowMs);
  const cutoff16dMs = nowMs - 16 * 86400_000;
  const entries = Object.entries(raw).slice(0, 60);
  const cleaned = [];
  for (const [rawKey, rawSnap] of entries) {
    const key = String(rawKey || '').trim().slice(0, 120);
    if (!key || !rawSnap || typeof rawSnap !== 'object' || Array.isArray(rawSnap)) continue;
    const capturedAtMs = Math.max(0, Math.trunc(Number(rawSnap.capturedAtMs) || 0));
    const league = String(rawSnap.league || '').trim().slice(0, 80);
    const cupKey = String(rawSnap.cupKey || '').trim().slice(0, 64);
    const eloBucket = String(rawSnap.eloBucket || '').trim().slice(0, 32);
    const minElo = Math.min(4000, Math.max(0, Math.trunc(Number(rawSnap.minElo) || 0)));
    const maxElo = Math.min(4000, Math.max(0, Math.trunc(Number(rawSnap.maxElo) || 0)));
    if (!league && !cupKey) continue;
    if (rawSnap.deleted) {
      cleaned.push([
        key,
        {
          league,
          cupKey,
          eloBucket,
          minElo,
          maxElo,
          capturedAtMs,
          deleted: true,
        },
      ]);
      continue;
    }
    const corePairs = Array.isArray(rawSnap.corePairs)
      ? rawSnap.corePairs
          .slice(0, 40)
          .map((c) => ({
            a: String(c?.a || '').trim().slice(0, 64),
            b: String(c?.b || '').trim().slice(0, 64),
            share: Number(Math.min(1, Math.max(0, Number(c?.share) || 0)).toFixed(4)),
          }))
          .filter((c) => c.a && c.b && c.share > 0)
      : [];
    const leadBackPairs = Array.isArray(rawSnap.leadBackPairs)
      ? rawSnap.leadBackPairs
          .slice(0, 40)
          .map((p) => ({
            lead: String(p?.lead || '').trim().slice(0, 64),
            back: String(p?.back || '').trim().slice(0, 64),
            share: Number(Math.min(1, Math.max(0, Number(p?.share) || 0)).toFixed(4)),
          }))
          .filter((p) => p.lead && p.back && p.share > 0)
      : [];
    const snapSeasonStartMs = Math.max(0, Math.trunc(Number(rawSnap.seasonStartMs) || 0));
    const rawDaily = Array.isArray(rawSnap.dailyHistory) ? rawSnap.dailyHistory : [];
    const dailyHistory = rawDaily
      .map((sl) => sanitizeExternalMetaSliceForD1(sl, activeSeasonStartMs, cutoff16dMs))
      .filter(Boolean)
      .sort((a, b) => (b.sliceEndMs || 0) - (a.sliceEndMs || 0) || b.dayKey.localeCompare(a.dayKey))
      .slice(0, 14);
    cleaned.push([
      key,
      {
        league,
        cupKey,
        eloBucket,
        minElo,
        maxElo,
        capturedAtMs,
        newestBattleMs: Math.max(0, Math.trunc(Number(rawSnap.newestBattleMs) || 0)),
        seasonStartMs: snapSeasonStartMs || activeSeasonStartMs,
        sampleSizeEstimate: Math.min(100000, Math.max(0, Math.trunc(Number(rawSnap.sampleSizeEstimate) || 0))),
        leadShares: sanitizeShareMapForD1(rawSnap.leadShares, 100),
        backShares: sanitizeShareMapForD1(rawSnap.backShares, 100),
        fieldShares: sanitizeShareMapForD1(rawSnap.fieldShares, 100),
        corePairs,
        leadBackPairs,
        dailyHistory,
        sourceMethod: String(rawSnap.sourceMethod || 'gobattlelog').trim().slice(0, 64),
        deleted: false,
      },
    ]);
  }
  cleaned.sort((a, b) => (b[1].capturedAtMs || 0) - (a[1].capturedAtMs || 0));
  const SOFT_SLICE_TRIM_BYTES = 240 * 1024;
  const MAX_BYTES = 256 * 1024;
  const measureCleanedBytes = () => {
    let total = 2;
    for (const [k, snap] of cleaned) {
      total += JSON.stringify(k).length + JSON.stringify(snap).length + 4;
    }
    return total;
  };
  // Pass 1: Iteratively prune the oldest dailyHistory slice across buckets before ever dropping an active base snapshot
  let guard = 0;
  while (measureCleanedBytes() > SOFT_SLICE_TRIM_BYTES && guard < 800) {
    guard++;
    let victimIdx = -1;
    let oldestEndMs = Infinity;
    for (let i = 0; i < cleaned.length; i++) {
      const dh = cleaned[i][1].dailyHistory;
      if (Array.isArray(dh) && dh.length > 0) {
        const tail = dh[dh.length - 1];
        const endMs = Number(tail?.sliceEndMs || tail?.sliceStartMs || 0);
        if (endMs <= oldestEndMs) {
          oldestEndMs = endMs;
          victimIdx = i;
        }
      }
    }
    if (victimIdx < 0) break;
    cleaned[victimIdx][1].dailyHistory.pop();
  }
  // Pass 2: Strict MAX_BYTES enforcement
  let runningBytes = 2;
  for (const [k, snap] of cleaned) {
    const entryBytes = JSON.stringify(k).length + JSON.stringify(snap).length + 4;
    if (runningBytes + entryBytes > MAX_BYTES) continue;
    out[k] = snap;
    runningBytes += entryBytes;
  }
  return out;
}

function mergeExternalMetaSnapshotsForD1(existingMap, incomingMap) {
  const merged = { ...(existingMap || {}) };
  let hadServerOnlyOrNewer = false;
  const incomingKeys = new Set(Object.keys(incomingMap || {}));
  for (const k of Object.keys(merged)) {
    if (!incomingKeys.has(k)) {
      hadServerOnlyOrNewer = true;
      break;
    }
  }
  for (const [k, inc] of Object.entries(incomingMap || {})) {
    const cur = merged[k];
    if (!cur || (Number(inc.capturedAtMs) || 0) >= (Number(cur.capturedAtMs) || 0)) {
      merged[k] = inc;
    } else {
      hadServerOnlyOrNewer = true;
    }
  }
  return {
    merged: sanitizeExternalMetaSnapshotsForD1(merged),
    hadServerOnlyOrNewer,
  };
}

function sanitizeUserEloValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const cleaned = typeof raw === 'string' ? raw.replace(/,/g, '').trim() : raw;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const intVal = Math.round(num);
  if (intVal < 300 || intVal > 3800) return null;
  return intVal;
}

function sanitizeOppObservedMovesJson(rawMoves) {
  if (!Array.isArray(rawMoves) || rawMoves.length === 0) return null;
  const cleaned = [];
  for (const item of rawMoves.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const species = cleanPokemonSpeciesName(item.species);
    if (!species) continue;
    const rawStatus = String(item.fastStatus || '').trim().toUpperCase();
    const fastStatus =
      rawStatus === 'CONFIRMED_NONSTD' || rawStatus === 'CONFIRMED_STD'
        ? rawStatus
        : 'UNCONFIRMED';
    const fastMoveRaw =
      typeof item.fastMove === 'string' ? item.fastMove.trim().slice(0, 48) : '';
    const fastMove =
      fastMoveRaw && (fastStatus === 'CONFIRMED_NONSTD' || fastStatus === 'CONFIRMED_STD')
        ? fastMoveRaw
        : null;
    const chargedList = Array.isArray(item.chargedMoves)
      ? Array.from(
          new Set(
            item.chargedMoves
              .map((m) => String(m || '').trim().slice(0, 48))
              .filter(Boolean)
          )
        ).slice(0, 4)
      : [];
    const shadowSource =
      typeof item.shadowSource === 'string'
        ? item.shadowSource.trim().slice(0, 24)
        : '';
    const cpNum = item.observedCp === null || item.observedCp === undefined ? NaN : Math.round(Number(item.observedCp));
    const observedCp = Number.isFinite(cpNum) && cpNum >= 100 && cpNum <= 6000 ? cpNum : null;
    const bestGuessIvs =
      typeof item.bestGuessIvs === 'string'
        ? item.bestGuessIvs.trim().slice(0, 16)
        : '';
    const bpBulkTags = Array.isArray(item.bpBulkTags)
      ? Array.from(
          new Set(
            item.bpBulkTags
              .map((t) => String(t || '').trim().slice(0, 20))
              .filter(Boolean)
          )
        ).slice(0, 4)
      : [];
    if (!fastMove && chargedList.length === 0 && !shadowSource && observedCp === null && !bestGuessIvs && bpBulkTags.length === 0) continue;
    cleaned.push({
      species,
      ...(fastMove ? { fastMove, fastStatus } : {}),
      ...(chargedList.length > 0 ? { chargedMoves: chargedList } : {}),
      ...(shadowSource ? { shadowSource } : {}),
      ...(observedCp !== null ? { observedCp } : {}),
      ...(bestGuessIvs ? { bestGuessIvs } : {}),
      ...(bpBulkTags.length > 0 ? { bpBulkTags } : {}),
    });
  }
  if (cleaned.length === 0) return null;
  const encoded = JSON.stringify(cleaned);
  return encoded.length <= 4096 ? encoded : null;
}

function parseSemanticVersionCode(tagOrVer) {
  const m = String(tagOrVer || '').match(/v?(\d+)\.(\d+)/i);
  if (!m) return 0;
  const major = Number(m[1]) || 0;
  const minor = Number(m[2]) || 0;
  return 1000 + major * 100 + minor;
}

function extractReleaseHighlightsFromBody(bodyText, maxItems = 5) {
  const lines = String(bodyText || '').split(/\r?\n/);
  const highlights = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (!bulletMatch) continue;
    let text = bulletMatch[1]
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length < 6) continue;
    if (text.length > 140) {
      text = text.slice(0, 137).trimEnd() + '...';
    }
    highlights.push(text);
    if (highlights.length >= maxItems) break;
  }
  if (highlights.length === 0) {
    for (const rawLine of lines) {
      const cleaned = rawLine
        .replace(/^#+\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 10 && !cleaned.toLowerCase().startsWith('full changelog')) {
        highlights.push(cleaned.length > 140 ? cleaned.slice(0, 137).trimEnd() + '...' : cleaned);
        if (highlights.length >= maxItems) break;
      }
    }
  }
  return highlights;
}

async function buildCrowdEloMetaSummaryFromD1(
  db,
  { league = 'GREAT LEAGUE', seasonId = '', combatMode = 'gbl', targetElo = null } = {}
) {
  await ensureBattleLogsEloAndMovesColumns(db);
  const normLeague = String(league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64) || 'GREAT LEAGUE';
  const normSeason = String(seasonId || computeGblSeasonId(Date.now())).trim().slice(0, 32);
  const normMode = String(combatMode || 'gbl').trim().toLowerCase() === 'show6' ? 'show6' : 'gbl';
  const cleanTargetElo = sanitizeUserEloValue(targetElo);
  const eloBucket = cleanTargetElo !== null ? Math.round(cleanTargetElo / 50) * 50 : null;

  // Aggregates across ALL active trainers INCLUDING the requesting user's own uploaded logs
  const res = await db
    .prepare(
      `SELECT screen_name, opp_lead, opp_back1, opp_back2, user_elo, opp_moves_json, timestamp_ms
       FROM battle_logs
       WHERE deleted = 0 AND league = ?1 AND season_id = ?2 AND combat_mode = ?3
       ORDER BY timestamp_ms DESC
       LIMIT 2500`
    )
    .bind(normLeague, normSeason, normMode)
    .all();

  const rows = Array.isArray(res?.results) ? res.results : [];
  let eloTaggedRows = 0;
  let eloEffSum = 0;
  if (eloBucket !== null) {
    for (const row of rows) {
      const rElo = sanitizeUserEloValue(row.user_elo);
      if (rElo !== null) {
        eloTaggedRows++;
        const kW = Math.max(0.05, Math.exp(-Math.pow((rElo - eloBucket) / 225.0, 2)));
        eloEffSum += kW;
      }
    }
  } else {
    for (const row of rows) {
      if (sanitizeUserEloValue(row.user_elo) !== null) eloTaggedRows++;
    }
  }

  const alphaFallback =
    eloBucket === null ? 1.0 : Math.max(0.0, Math.min(1.0, 1.0 - eloEffSum / 15.0));

  const leadWeights = new Map();
  const backWeights = new Map();
  const fieldWeights = new Map();
  const speciesMovesMap = new Map();
  const trainers = new Set();

  let leadSum = 0;
  let backSum = 0;
  let fieldSum = 0;
  let effectiveSampleSize = 0;

  const nowMs = Date.now();
  const seasonStartMs = computeGblSeasonStartMs(normSeason, nowMs);
  const createWindowAcc = (hours) => ({
    cutoffMs: Math.max(seasonStartMs, nowMs - hours * 3600_000),
    totalRows: 0,
    effectiveSampleSize: 0,
    leadWeights: new Map(),
    backWeights: new Map(),
    fieldWeights: new Map(),
    coreWeights: new Map(),
    leadSum: 0,
    backSum: 0,
    fieldSum: 0,
    coreSum: 0,
  });
  const win24h = createWindowAcc(24);
  const win72h = createWindowAcc(72);
  const win14d = createWindowAcc(14 * 24);
  const windowAccs = [win24h, win72h, win14d];

  for (const row of rows) {
    const rElo = sanitizeUserEloValue(row.user_elo);
    let wRow = 1.0;
    if (eloBucket !== null) {
      if (rElo !== null) {
        const kW = Math.max(0.05, Math.exp(-Math.pow((rElo - eloBucket) / 225.0, 2)));
        wRow = (1.0 - alphaFallback) * kW + alphaFallback * 1.0;
      } else {
        wRow = (1.0 - alphaFallback) * 0.20 + alphaFallback * 1.0;
      }
    }
    effectiveSampleSize += wRow;
    if (row.screen_name) trainers.add(String(row.screen_name).toLowerCase());

    const rowTsMs = Number(row.timestamp_ms) || 0;
    const leadSp = cleanPokemonSpeciesName(row.opp_lead);
    const back1Sp = cleanPokemonSpeciesName(row.opp_back1);
    const back2Sp = cleanPokemonSpeciesName(row.opp_back2);

    if (leadSp) {
      leadWeights.set(leadSp, (leadWeights.get(leadSp) || 0) + wRow);
      leadSum += wRow;
      fieldWeights.set(leadSp, (fieldWeights.get(leadSp) || 0) + wRow);
      fieldSum += wRow;
    }
    for (const bSp of [back1Sp, back2Sp]) {
      if (!bSp) continue;
      backWeights.set(bSp, (backWeights.get(bSp) || 0) + wRow);
      backSum += wRow;
      fieldWeights.set(bSp, (fieldWeights.get(bSp) || 0) + wRow);
      fieldSum += wRow;
    }

    if (rowTsMs >= seasonStartMs) {
      const presentSp = [];
      for (const sp of [leadSp, back1Sp, back2Sp]) {
        if (sp && !presentSp.includes(sp)) presentSp.push(sp);
      }
      for (const acc of windowAccs) {
        if (rowTsMs < acc.cutoffMs) continue;
        acc.totalRows += 1;
        acc.effectiveSampleSize += wRow;
        if (leadSp) {
          acc.leadWeights.set(leadSp, (acc.leadWeights.get(leadSp) || 0) + wRow);
          acc.leadSum += wRow;
          acc.fieldWeights.set(leadSp, (acc.fieldWeights.get(leadSp) || 0) + wRow);
          acc.fieldSum += wRow;
        }
        for (const bSp of [back1Sp, back2Sp]) {
          if (!bSp) continue;
          acc.backWeights.set(bSp, (acc.backWeights.get(bSp) || 0) + wRow);
          acc.backSum += wRow;
          acc.fieldWeights.set(bSp, (acc.fieldWeights.get(bSp) || 0) + wRow);
          acc.fieldSum += wRow;
        }
        for (let i = 0; i < presentSp.length; i++) {
          for (let j = i + 1; j < presentSp.length; j++) {
            const pA = presentSp[i];
            const pB = presentSp[j];
            const pk = pA.localeCompare(pB) <= 0 ? `${pA}||${pB}` : `${pB}||${pA}`;
            acc.coreWeights.set(pk, (acc.coreWeights.get(pk) || 0) + wRow);
            acc.coreSum += wRow;
          }
        }
      }
    }

    if (row.opp_moves_json && typeof row.opp_moves_json === 'string') {
      try {
        const parsedMoves = JSON.parse(row.opp_moves_json);
        if (Array.isArray(parsedMoves)) {
          for (const obs of parsedMoves.slice(0, 3)) {
            if (!obs || typeof obs !== 'object') continue;
            const sp = cleanPokemonSpeciesName(obs.species);
            if (!sp) continue;
            let entry = speciesMovesMap.get(sp);
            if (!entry) {
              entry = {
                fastTotalWeight: 0,
                chargedTotalWeight: 0,
                fast: new Map(),
                charged: new Map(),
              };
              speciesMovesMap.set(sp, entry);
            }
            const fStatus = String(obs.fastStatus || '').toUpperCase();
            const fMove = typeof obs.fastMove === 'string' ? obs.fastMove.trim() : '';
            if (fMove && (fStatus === 'CONFIRMED_NONSTD' || fStatus === 'CONFIRMED_STD')) {
              entry.fast.set(fMove, (entry.fast.get(fMove) || 0) + wRow);
              entry.fastTotalWeight += wRow;
            }
            if (Array.isArray(obs.chargedMoves) && obs.chargedMoves.length > 0) {
              const uniqueCharged = Array.from(
                new Set(obs.chargedMoves.map((m) => String(m || '').trim()).filter(Boolean))
              );
              if (uniqueCharged.length > 0) {
                entry.chargedTotalWeight += wRow;
                for (const cm of uniqueCharged) {
                  entry.charged.set(cm, (entry.charged.get(cm) || 0) + wRow);
                }
              }
            }
          }
        }
      } catch (_) {}
    }
  }

  const normalizeShareMap = (m, total, maxEntries = 120) => {
    const out = {};
    if (total <= 0) return out;
    const sorted = Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxEntries);
    for (const [k, v] of sorted) {
      out[k] = Number((v / total).toFixed(5));
    }
    return out;
  };

  const speciesMovesOut = {};
  for (const [sp, rec] of speciesMovesMap.entries()) {
    if (rec.fastTotalWeight <= 0 && rec.chargedTotalWeight <= 0) continue;
    const fastObj = {};
    for (const [fm, w] of rec.fast.entries()) {
      fastObj[fm] = Number(w.toFixed(3));
    }
    const chargedObj = {};
    for (const [cm, w] of rec.charged.entries()) {
      chargedObj[cm] = Number(w.toFixed(3));
    }
    speciesMovesOut[sp] = {
      fastTotalWeight: Number(rec.fastTotalWeight.toFixed(3)),
      chargedTotalWeight: Number(rec.chargedTotalWeight.toFixed(3)),
      fast: fastObj,
      charged: chargedObj,
    };
  }

  const serializeWindowAcc = (acc) => ({
    cutoffMs: acc.cutoffMs,
    totalRows: acc.totalRows,
    effectiveSampleSize: Number(acc.effectiveSampleSize.toFixed(2)),
    leadShares: normalizeShareMap(acc.leadWeights, acc.leadSum, 60),
    backShares: normalizeShareMap(acc.backWeights, acc.backSum, 60),
    fieldShares: normalizeShareMap(acc.fieldWeights, acc.fieldSum, 60),
    corePairs: acc.coreSum > 0
      ? Array.from(acc.coreWeights.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 25)
          .map(([k, v]) => {
            const [a, b] = k.split('||');
            return { a, b, share: Number((v / acc.coreSum).toFixed(5)) };
          })
      : [],
  });

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    league: normLeague,
    seasonId: normSeason,
    seasonStartMs,
    combatMode: normMode,
    eloBucket,
    totalRows: rows.length,
    eloTaggedRows,
    effectiveSampleSize: Number(effectiveSampleSize.toFixed(2)),
    uniqueTrainers: trainers.size,
    leadShares: normalizeShareMap(leadWeights, leadSum, 120),
    backShares: normalizeShareMap(backWeights, backSum, 120),
    fieldShares: normalizeShareMap(fieldWeights, fieldSum, 120),
    windows: {
      w24h: serializeWindowAcc(win24h),
      w72h: serializeWindowAcc(win72h),
      w14d: serializeWindowAcc(win14d),
    },
    speciesMoves: speciesMovesOut,
  };
}

async function upsertVaultBatchIntoD1(
  db,
  screenName,
  {
    settingsMap = null,
    settingsUpdatedAt = 0,
    externalMetaSnapshots = null,
    externalMetaUpdatedAt = 0,
    battleLogs = [],
    teamPresets = [],
    deletedLogIds = [],
    deletedTeamIds = [],
    deletedTeamTimestamps = {},
    isFullTeamOrder = false,
    teamOrder = null,
    builtPokemon = [],
    deletedBuiltPokemonIds = [],
    show6Rosters = [],
    deletedShow6RosterKeys = [],
    source = 'app_sync',
    migratedFromGithub = false,
  } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  const cleanUser = sanitizeScreenName(screenName);
  if (!cleanUser) throw new Error('Invalid screenName');

  await ensureBuiltPokemonTable(db);
  await ensureShow6RostersTable(db);
  await ensureBattleLogsEloAndMovesColumns(db);
  await ensureUserVaultExternalMetaColumns(db);

  const nowMs = Date.now();
  const incomingLogs = Array.isArray(battleLogs) ? battleLogs : [];
  const incomingTeams = Array.isArray(teamPresets) ? teamPresets : [];
  const incomingDelLogs = Array.isArray(deletedLogIds) ? deletedLogIds : [];
  const incomingDelTeams = Array.isArray(deletedTeamIds) ? deletedTeamIds : [];
  const incomingBuilt = Array.isArray(builtPokemon) ? builtPokemon : [];
  const incomingDelBuilt = Array.isArray(deletedBuiltPokemonIds) ? deletedBuiltPokemonIds : [];
  const incomingShow6Rosters = Array.isArray(show6Rosters) ? show6Rosters : [];
  const incomingDelShow6Rosters = Array.isArray(deletedShow6RosterKeys) ? deletedShow6RosterKeys : [];
  const rawCleanIncomingSettings =
    settingsMap && typeof settingsMap === 'object' ? sanitizeVaultSettingsForD1(settingsMap) : null;
  if (rawCleanIncomingSettings) {
    delete rawCleanIncomingSettings._v761_multi_meta_merged;
    delete rawCleanIncomingSettings._teams_digest_v1;
    delete rawCleanIncomingSettings._team_order_gbl_v1;
    delete rawCleanIncomingSettings._team_order_gbl_updated_at_v1;
    delete rawCleanIncomingSettings._team_order_show6_v1;
    delete rawCleanIncomingSettings._team_order_show6_updated_at_v1;
    delete rawCleanIncomingSettings._team_order_digest_v1;
  }
  const cleanIncomingSettings = rawCleanIncomingSettings;
  const hasSettingsIncoming =
    cleanIncomingSettings !== null && Object.keys(cleanIncomingSettings).length > 0;

  const incomingOrderGbl = sanitizeOrderIdListD1(teamOrder?.gbl);
  const incomingOrderShow6 = sanitizeOrderIdListD1(teamOrder?.show6);
  const incomingOrderGblUpd = Math.trunc(Number(teamOrder?.gblUpdatedAt) || 0);
  const incomingOrderShow6Upd = Math.trunc(Number(teamOrder?.show6UpdatedAt) || 0);
  const forceOrderGbl = Boolean(teamOrder?.forceGbl);
  const forceOrderShow6 = Boolean(teamOrder?.forceShow6);
  const hasIncomingOrderGbl =
    teamOrder &&
    typeof teamOrder === 'object' &&
    incomingOrderGbl.length > 0 &&
    (incomingOrderGblUpd > 0 || forceOrderGbl);
  const hasIncomingOrderShow6 =
    teamOrder &&
    typeof teamOrder === 'object' &&
    incomingOrderShow6.length > 0 &&
    (incomingOrderShow6Upd > 0 || forceOrderShow6);
  const hasIncomingTeamOrder = Boolean(hasIncomingOrderGbl || hasIncomingOrderShow6);

  const cleanIncomingExternalMeta =
    externalMetaSnapshots && typeof externalMetaSnapshots === 'object' && !Array.isArray(externalMetaSnapshots)
      ? sanitizeExternalMetaSnapshotsForD1(externalMetaSnapshots)
      : null;
  const hasExternalMetaIncoming =
    cleanIncomingExternalMeta !== null && Object.keys(cleanIncomingExternalMeta).length > 0;

  const hasAnyWrites =
    hasSettingsIncoming ||
    hasExternalMetaIncoming ||
    hasIncomingTeamOrder ||
    incomingLogs.length > 0 ||
    incomingTeams.length > 0 ||
    incomingDelLogs.length > 0 ||
    incomingDelTeams.length > 0 ||
    incomingBuilt.length > 0 ||
    incomingDelBuilt.length > 0 ||
    incomingShow6Rosters.length > 0 ||
    incomingDelShow6Rosters.length > 0 ||
    migratedFromGithub;

  if (!hasAnyWrites) {
    return {
      wroteAnything: false,
      prevServerUpdatedMs: 0,
      serverUpdatedMs: 0,
      serverTeamOrder: null,
      serverTeamOrderDigest: '',
      logsUpserted: 0,
      teamsUpserted: 0,
      builtPokemonUpserted: 0,
      show6RostersUpserted: 0,
      pushedLogIds: [],
      pushedTeamIds: [],
      pushedBuiltPokemonIds: [],
      pushedShow6RosterKeys: [],
      pushedSettings: false,
      pushedExternalMeta: false,
      externalMetaMergedFromServer: false,
    };
  }

  const existingState = await db
    .prepare(
      'SELECT settings_json, settings_updated_at, external_meta_json, external_meta_updated_at, migrated_from_github, migrated_at_ms, server_updated_ms FROM user_vault_state WHERE screen_name = ?1'
    )
    .bind(cleanUser)
    .first();

  const prevServerUpdatedMs = Number(existingState?.server_updated_ms) || 0;
  let mergedExternalMetaObj = {};
  let mergedExternalMetaUpdAt = Number(existingState?.external_meta_updated_at) || 0;
  let externalMetaMergedFromServer = false;
  if (existingState?.external_meta_json) {
    try {
      mergedExternalMetaObj = sanitizeExternalMetaSnapshotsForD1(JSON.parse(existingState.external_meta_json));
    } catch (_) {}
  }
  if (hasExternalMetaIncoming) {
    const extRes = mergeExternalMetaSnapshotsForD1(mergedExternalMetaObj, cleanIncomingExternalMeta);
    mergedExternalMetaObj = extRes.merged;
    externalMetaMergedFromServer = extRes.hadServerOnlyOrNewer;
    mergedExternalMetaUpdAt = Math.max(
      Number(externalMetaUpdatedAt) || 0,
      mergedExternalMetaUpdAt,
      nowMs
    );
  }
  let mergedSettingsObj = {};
  let mergedSettingsUpdAt = Number(existingState?.settings_updated_at) || 0;
  if (existingState?.settings_json) {
    try {
      mergedSettingsObj = sanitizeVaultSettingsForD1(JSON.parse(existingState.settings_json));
    } catch (_) {}
  }

  if (hasSettingsIncoming) {
    const prevV761Merged = mergedSettingsObj._v761_multi_meta_merged;
    const prevTeamsDigest = mergedSettingsObj._teams_digest_v1;
    const prevOrderGbl = mergedSettingsObj._team_order_gbl_v1;
    const prevOrderGblUpd = mergedSettingsObj._team_order_gbl_updated_at_v1;
    const prevOrderShow6 = mergedSettingsObj._team_order_show6_v1;
    const prevOrderShow6Upd = mergedSettingsObj._team_order_show6_updated_at_v1;
    const prevOrderDigest = mergedSettingsObj._team_order_digest_v1;
    const incUpd = Number(settingsUpdatedAt) || 0;
    if (incUpd >= mergedSettingsUpdAt || Object.keys(mergedSettingsObj).length === 0) {
      mergedSettingsObj = { ...mergedSettingsObj, ...cleanIncomingSettings };
      mergedSettingsUpdAt = Math.max(incUpd, mergedSettingsUpdAt, 1);
    } else {
      mergedSettingsObj = { ...cleanIncomingSettings, ...mergedSettingsObj };
    }
    if (prevV761Merged === '1') mergedSettingsObj._v761_multi_meta_merged = '1';
    if (prevTeamsDigest) mergedSettingsObj._teams_digest_v1 = prevTeamsDigest;
    if (prevOrderGbl) mergedSettingsObj._team_order_gbl_v1 = prevOrderGbl;
    if (prevOrderGblUpd) mergedSettingsObj._team_order_gbl_updated_at_v1 = prevOrderGblUpd;
    if (prevOrderShow6) mergedSettingsObj._team_order_show6_v1 = prevOrderShow6;
    if (prevOrderShow6Upd) mergedSettingsObj._team_order_show6_updated_at_v1 = prevOrderShow6Upd;
    if (prevOrderDigest) mergedSettingsObj._team_order_digest_v1 = prevOrderDigest;
  }

  let acceptedIncomingOrder = false;
  if (hasIncomingOrderGbl) {
    const curGblOrderUpd = Math.trunc(Number(mergedSettingsObj._team_order_gbl_updated_at_v1) || 0);
    if (forceOrderGbl || incomingOrderGblUpd > curGblOrderUpd || (incomingOrderGblUpd > 0 && curGblOrderUpd === 0)) {
      mergedSettingsObj._team_order_gbl_v1 = JSON.stringify(incomingOrderGbl);
      const nextUpd = forceOrderGbl ? Math.max(nowMs, incomingOrderGblUpd, curGblOrderUpd + 1) : Math.max(incomingOrderGblUpd, 1);
      mergedSettingsObj._team_order_gbl_updated_at_v1 = String(nextUpd);
      acceptedIncomingOrder = true;
    }
  }
  if (hasIncomingOrderShow6) {
    const curShow6OrderUpd = Math.trunc(Number(mergedSettingsObj._team_order_show6_updated_at_v1) || 0);
    if (forceOrderShow6 || incomingOrderShow6Upd > curShow6OrderUpd || (incomingOrderShow6Upd > 0 && curShow6OrderUpd === 0)) {
      mergedSettingsObj._team_order_show6_v1 = JSON.stringify(incomingOrderShow6);
      const nextUpd = forceOrderShow6 ? Math.max(nowMs, incomingOrderShow6Upd, curShow6OrderUpd + 1) : Math.max(incomingOrderShow6Upd, 1);
      mergedSettingsObj._team_order_show6_updated_at_v1 = String(nextUpd);
      acceptedIncomingOrder = true;
    }
  }

  const migFlag = migratedFromGithub || Number(existingState?.migrated_from_github) === 1 ? 1 : 0;
  const migAt =
    Number(existingState?.migrated_at_ms) > 0
      ? Number(existingState.migrated_at_ms)
      : migratedFromGithub
      ? nowMs
      : 0;

  const statements = [];

  // 1. Upsert battle logs
  const delLogSet = new Set(
    incomingDelLogs.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenLogIds = new Set();
  let logsUpserted = 0;

  const logUpsertSql = `
    INSERT INTO battle_logs (
      screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
      user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
      first_swap_actor, switch_advantage, bmf_score, exec_wae,
      timestamp_ms, updated_at, server_updated_ms, deleted, source, payload_json,
      user_elo, opp_moves_json
    ) VALUES (
      ?1, ?2, ?3, ?4, ?5, ?6, ?7,
      ?8, ?9, ?10, ?11, ?12, ?13,
      ?14, ?15, ?16, ?17,
      ?18, ?19, ?20, ?21, ?22, ?23,
      ?24, ?25
    )
    ON CONFLICT(screen_name, log_id) DO UPDATE SET
      season_id = excluded.season_id,
      league = excluded.league,
      combat_mode = excluded.combat_mode,
      result = excluded.result,
      lead_matchup = excluded.lead_matchup,
      user_lead = excluded.user_lead,
      user_back1 = excluded.user_back1,
      user_back2 = excluded.user_back2,
      opp_lead = excluded.opp_lead,
      opp_back1 = excluded.opp_back1,
      opp_back2 = excluded.opp_back2,
      first_swap_actor = excluded.first_swap_actor,
      switch_advantage = excluded.switch_advantage,
      bmf_score = excluded.bmf_score,
      exec_wae = excluded.exec_wae,
      timestamp_ms = excluded.timestamp_ms,
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      source = excluded.source,
      user_elo = COALESCE(excluded.user_elo, battle_logs.user_elo),
      opp_moves_json = CASE WHEN excluded.opp_moves_json IS NOT NULL AND excluded.opp_moves_json != '' THEN excluded.opp_moves_json ELSE battle_logs.opp_moves_json END,
      payload_json = CASE WHEN excluded.deleted = 1 AND battle_logs.payload_json != '' THEN battle_logs.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > battle_logs.updated_at
       OR excluded.deleted != battle_logs.deleted
       OR (excluded.updated_at = battle_logs.updated_at AND excluded.deleted = 0 AND excluded.payload_json != battle_logs.payload_json)
       OR (excluded.user_elo IS NOT NULL AND battle_logs.user_elo IS NULL)
       OR (excluded.opp_moves_json IS NOT NULL AND excluded.opp_moves_json != '' AND (battle_logs.opp_moves_json IS NULL OR battle_logs.opp_moves_json = ''))
  `;

  for (const rawLog of incomingLogs) {
    if (!rawLog || typeof rawLog !== 'object') continue;
    const logId = String(rawLog.id || '').trim();
    if (!logId || logId.length > 128 || seenLogIds.has(logId)) continue;
    seenLogIds.add(logId);

    const isDel = delLogSet.has(logId) || Boolean(rawLog.deleted) ? 1 : 0;
    const tsMs = Math.max(1, Number(rawLog.timestampMs) || nowMs);
    const updMs = Math.max(tsMs, Number(rawLog.updatedAt) || tsMs);
    const seasonId = computeGblSeasonId(tsMs);
    const league = String(rawLog.league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64);
    const combatMode =
      rawLog.combatMode === 'show6' || league.includes('SHOW 6') ? 'show6' : 'gbl';
    const result = String(rawLog.result || 'WIN').trim().toUpperCase().slice(0, 16);
    const leadMatchup = String(rawLog.leadMatchup || 'NEUTRAL').trim().toUpperCase().slice(0, 24);
    const uPokes = Array.isArray(rawLog.userPokemon) ? rawLog.userPokemon : [];
    const oPokes = Array.isArray(rawLog.opponents) ? rawLog.opponents : [];
    const firstSwap = String(rawLog.firstSwapActor || '').trim().toUpperCase().slice(0, 16);
    const switchAdv = String(rawLog.switchAdvantage || '').trim().toUpperCase().slice(0, 16);
    const bmf = rawLog.bmfScore !== null && rawLog.bmfScore !== undefined && Number.isFinite(Number(rawLog.bmfScore))
      ? Number(rawLog.bmfScore)
      : null;
    const wae = rawLog.execWae !== null && rawLog.execWae !== undefined && Number.isFinite(Number(rawLog.execWae))
      ? Number(rawLog.execWae)
      : null;
    const userElo = sanitizeUserEloValue(rawLog.userElo);
    const oppMovesJson = sanitizeOppObservedMovesJson(rawLog.oppObservedMoves);
    const payloadStr = JSON.stringify(rawLog);
    if (payloadStr.length > 131072) continue;

    statements.push(
      db.prepare(logUpsertSql).bind(
        cleanUser,
        logId,
        seasonId,
        league,
        combatMode,
        result,
        leadMatchup,
        cleanPokemonSpeciesName(uPokes[0]),
        cleanPokemonSpeciesName(uPokes[1]),
        cleanPokemonSpeciesName(uPokes[2]),
        cleanPokemonSpeciesName(oPokes[0]),
        cleanPokemonSpeciesName(oPokes[1]),
        cleanPokemonSpeciesName(oPokes[2]),
        firstSwap,
        switchAdv,
        bmf,
        wae,
        tsMs,
        updMs,
        nowMs,
        isDel,
        String(source || 'app_sync').slice(0, 32),
        payloadStr,
        userElo,
        oppMovesJson
      )
    );
    logsUpserted++;
  }

  for (const delId of delLogSet) {
    if (seenLogIds.has(delId)) continue;
    seenLogIds.add(delId);
    statements.push(
      db
        .prepare(
          `INSERT INTO battle_logs (
            screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
            timestamp_ms, updated_at, server_updated_ms, deleted, source, payload_json
          ) VALUES (?1, ?2, ?3, 'GREAT LEAGUE', 'gbl', 'LOSS', 'NEUTRAL', ?4, ?4, ?4, 1, ?5, ?6)
          ON CONFLICT(screen_name, log_id) DO UPDATE SET
            deleted = 1,
            updated_at = MAX(battle_logs.updated_at, excluded.updated_at),
            server_updated_ms = excluded.server_updated_ms
          WHERE battle_logs.deleted = 0`
        )
        .bind(
          cleanUser,
          delId,
          computeGblSeasonId(nowMs),
          nowMs,
          String(source || 'app_sync').slice(0, 32),
          JSON.stringify({ id: delId, deleted: true })
        )
    );
  }

  // 2. Upsert team presets
  const delTeamSet = new Set(
    incomingDelTeams.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenTeamIds = new Set();
  let teamsUpserted = 0;

  const teamUpsertSql = `
    INSERT INTO team_presets (
      screen_name, team_id, name, league, combat_mode, archetype,
      sort_order, updated_at, server_updated_ms, deleted, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, CASE WHEN ?7 >= 0 THEN ?7 ELSE 0 END, ?8, ?9, ?10, ?11)
    ON CONFLICT(screen_name, team_id) DO UPDATE SET
      name = excluded.name,
      league = excluded.league,
      combat_mode = excluded.combat_mode,
      archetype = excluded.archetype,
      sort_order = CASE WHEN ?7 >= 0 THEN ?7 ELSE team_presets.sort_order END,
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      payload_json = CASE WHEN excluded.deleted = 1 AND team_presets.payload_json != '' THEN team_presets.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > team_presets.updated_at
       OR (excluded.updated_at = team_presets.updated_at AND excluded.deleted = 0 AND team_presets.deleted = 0 AND excluded.payload_json != team_presets.payload_json)
       OR (excluded.deleted != team_presets.deleted AND excluded.updated_at >= team_presets.updated_at)
  `;

  for (let idx = 0; idx < incomingTeams.length; idx++) {
    const rawTeam = incomingTeams[idx];
    if (!rawTeam || typeof rawTeam !== 'object') continue;
    const teamId = String(rawTeam.id || '').trim();
    if (!teamId || teamId.length > 128 || seenTeamIds.has(teamId)) continue;
    seenTeamIds.add(teamId);

    const isDel = delTeamSet.has(teamId) || Boolean(rawTeam.deleted) ? 1 : 0;
    const rawUpd = Number(rawTeam.updatedAt);
    const updMs = Number.isFinite(rawUpd) && rawUpd > 0 ? Math.trunc(rawUpd) : 1;
    const name = String(rawTeam.name || '').trim().slice(0, 80);
    const league = String(rawTeam.league || 'GREAT LEAGUE').trim().toUpperCase().slice(0, 64);
    const combatMode = normCombatModeD1(rawTeam.combatMode, teamId, league);
    const archetype = String(rawTeam.archetype || 'ABC').trim().slice(0, 24);
    const sortOrderParam =
      Number.isInteger(rawTeam.sortOrder) && rawTeam.sortOrder >= 0
        ? rawTeam.sortOrder
        : isFullTeamOrder
        ? idx
        : -1;
    const payloadStr = JSON.stringify({ ...rawTeam, combatMode });
    if (payloadStr.length > 65536) continue;

    statements.push(
      db.prepare(teamUpsertSql).bind(
        cleanUser,
        teamId,
        name,
        league,
        combatMode,
        archetype,
        sortOrderParam,
        updMs,
        nowMs,
        isDel,
        payloadStr
      )
    );
    teamsUpserted++;
  }

  for (const delTid of delTeamSet) {
    if (seenTeamIds.has(delTid)) continue;
    seenTeamIds.add(delTid);
    const rawDelTs = Number(deletedTeamTimestamps?.[delTid]);
    const delTs = Number.isFinite(rawDelTs) && rawDelTs > 0 ? Math.trunc(rawDelTs) : nowMs;
    const inferredMode = delTid.startsWith('show6-preset3-') ? 'show6' : 'gbl';
    statements.push(
      db
        .prepare(
          `INSERT INTO team_presets (
            screen_name, team_id, name, league, combat_mode, archetype,
            sort_order, updated_at, server_updated_ms, deleted, payload_json
          ) VALUES (?1, ?2, '', 'GREAT LEAGUE', ?3, 'ABC', 999, ?4, ?5, 1, ?6)
          ON CONFLICT(screen_name, team_id) DO UPDATE SET
            deleted = 1,
            updated_at = excluded.updated_at,
            server_updated_ms = excluded.server_updated_ms
          WHERE team_presets.deleted = 0 AND excluded.updated_at >= team_presets.updated_at`
        )
        .bind(cleanUser, delTid, inferredMode, delTs, nowMs, JSON.stringify({ id: delTid, deleted: true }))
    );
  }

  // 3. Upsert built pokemon specimens
  const delBuiltSet = new Set(
    incomingDelBuilt.map((id) => String(id || '').trim()).filter((id) => id.length > 0 && id.length <= 128)
  );
  const seenBuiltIds = new Set();
  let builtPokemonUpserted = 0;

  const builtUpsertSql = `
    INSERT INTO built_pokemon (
      screen_name, pokemon_id, updated_at, server_updated_ms, deleted, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(screen_name, pokemon_id) DO UPDATE SET
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      payload_json = CASE WHEN excluded.deleted = 1 AND built_pokemon.payload_json != '' THEN built_pokemon.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > built_pokemon.updated_at
       OR excluded.deleted != built_pokemon.deleted
       OR (excluded.updated_at = built_pokemon.updated_at AND excluded.deleted = 0 AND excluded.payload_json != built_pokemon.payload_json)
  `;

  for (let i = 0; i < incomingBuilt.length && i < 2000; i++) {
    const rawBuilt = incomingBuilt[i];
    if (!rawBuilt || typeof rawBuilt !== 'object') continue;
    const pokeId = String(rawBuilt.id || '').trim();
    const speciesName = cleanPokemonSpeciesName(rawBuilt.speciesName || rawBuilt.species || '');
    if (!pokeId || pokeId.length > 128 || !speciesName || seenBuiltIds.has(pokeId)) continue;
    seenBuiltIds.add(pokeId);

    const isDel = delBuiltSet.has(pokeId) || Boolean(rawBuilt.deleted) ? 1 : 0;
    const updMs = Math.max(1, Number(rawBuilt.updatedAt) || nowMs);
    const payloadStr = JSON.stringify(rawBuilt);
    if (payloadStr.length > 4096) continue;

    statements.push(
      db.prepare(builtUpsertSql).bind(
        cleanUser,
        pokeId,
        updMs,
        nowMs,
        isDel,
        payloadStr
      )
    );
    builtPokemonUpserted++;
  }

  for (const delBid of delBuiltSet) {
    if (seenBuiltIds.has(delBid)) continue;
    seenBuiltIds.add(delBid);
    statements.push(
      db
        .prepare(
          `INSERT INTO built_pokemon (
            screen_name, pokemon_id, updated_at, server_updated_ms, deleted, payload_json
          ) VALUES (?1, ?2, ?3, ?3, 1, ?4)
          ON CONFLICT(screen_name, pokemon_id) DO UPDATE SET
            deleted = 1,
            updated_at = MAX(built_pokemon.updated_at, excluded.updated_at),
            server_updated_ms = excluded.server_updated_ms
          WHERE built_pokemon.deleted = 0`
        )
        .bind(cleanUser, delBid, nowMs, JSON.stringify({ id: delBid, deleted: true }))
    );
  }

  // 4. Upsert Show-6 Pick-6 Rosters (My 6 & Opp 6)
  const delShow6RosterSet = new Set(
    incomingDelShow6Rosters
      .map((k) => String(k || '').trim())
      .filter((k) => k.length > 0 && k.length <= 160)
  );
  const seenShow6RosterKeys = new Set();
  let show6RostersUpserted = 0;

  const show6RosterUpsertSql = `
    INSERT INTO show6_rosters (
      screen_name, roster_key, side, roster_id, updated_at, server_updated_ms, deleted, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
    ON CONFLICT(screen_name, roster_key) DO UPDATE SET
      side = excluded.side,
      roster_id = excluded.roster_id,
      updated_at = excluded.updated_at,
      server_updated_ms = excluded.server_updated_ms,
      deleted = excluded.deleted,
      payload_json = CASE WHEN excluded.deleted = 1 AND show6_rosters.payload_json != '' THEN show6_rosters.payload_json ELSE excluded.payload_json END
    WHERE excluded.updated_at > show6_rosters.updated_at
       OR excluded.deleted != show6_rosters.deleted
       OR (excluded.updated_at = show6_rosters.updated_at AND excluded.deleted = 0 AND excluded.payload_json != show6_rosters.payload_json)
  `;

  for (let i = 0; i < incomingShow6Rosters.length && i < 500; i++) {
    const rawR = incomingShow6Rosters[i];
    if (!rawR || typeof rawR !== 'object') continue;
    const rawId = String(rawR.id || '').trim();
    const side = String(rawR.side || '').trim().toLowerCase() === 'opp' ? 'opp' : 'my';
    const rawKey = String(rawR.rosterKey || '').trim();
    const rosterKey = rawKey || (rawId ? `${side === 'opp' ? 'OPP_' : 'MY_'}${rawId}` : '');
    const rosterId = rawId || rosterKey.replace(/^(MY_|OPP_)/, '');
    if (!rosterKey || rosterKey.length > 160 || !rosterId || seenShow6RosterKeys.has(rosterKey)) continue;
    seenShow6RosterKeys.add(rosterKey);

    const isDel = delShow6RosterSet.has(rosterKey) || Boolean(rawR.deleted) ? 1 : 0;
    const updMs = Math.max(1, Number(rawR.updatedAt) || nowMs);
    const payloadStr = JSON.stringify({ ...rawR, id: rosterId, side, rosterKey });
    if (payloadStr.length > 16384) continue;

    statements.push(
      db.prepare(show6RosterUpsertSql).bind(
        cleanUser,
        rosterKey,
        side,
        rosterId,
        updMs,
        nowMs,
        isDel,
        payloadStr
      )
    );
    show6RostersUpserted++;
  }

  for (const delRk of delShow6RosterSet) {
    if (seenShow6RosterKeys.has(delRk)) continue;
    seenShow6RosterKeys.add(delRk);
    const inferredSide = delRk.startsWith('OPP_') ? 'opp' : 'my';
    const inferredId = delRk.replace(/^(MY_|OPP_)/, '');
    statements.push(
      db
        .prepare(
          `INSERT INTO show6_rosters (
            screen_name, roster_key, side, roster_id, updated_at, server_updated_ms, deleted, payload_json
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?5, 1, ?6)
          ON CONFLICT(screen_name, roster_key) DO UPDATE SET
            deleted = 1,
            updated_at = MAX(show6_rosters.updated_at, excluded.updated_at),
            server_updated_ms = excluded.server_updated_ms
          WHERE show6_rosters.deleted = 0`
        )
        .bind(cleanUser, delRk, inferredSide, inferredId, nowMs, JSON.stringify({ rosterKey: delRk, id: inferredId, side: inferredSide, deleted: true }))
    );
  }

  // Execute statements in safe D1 chunks of 60
  const CHUNK_SIZE = 60;
  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    await db.batch(statements.slice(i, i + CHUNK_SIZE));
  }

  if (incomingTeams.length > 0 || delTeamSet.size > 0 || !mergedSettingsObj._teams_digest_v1) {
    const digestRes = await computeVaultTeamsDigestFromD1(db, cleanUser);
    mergedSettingsObj._teams_digest_v1 = digestRes.digest;
  }

  let canonicalOrderAfter = null;
  if (
    acceptedIncomingOrder ||
    hasIncomingTeamOrder ||
    incomingTeams.length > 0 ||
    delTeamSet.size > 0 ||
    !mergedSettingsObj._team_order_digest_v1
  ) {
    canonicalOrderAfter = await loadCanonicalTeamOrderFromD1(db, cleanUser, mergedSettingsObj);
    mergedSettingsObj._team_order_gbl_v1 = JSON.stringify(canonicalOrderAfter.gbl);
    mergedSettingsObj._team_order_show6_v1 = JSON.stringify(canonicalOrderAfter.show6);
    mergedSettingsObj._team_order_digest_v1 = canonicalOrderAfter.digest;

    if (acceptedIncomingOrder) {
      const sortStatements = [];
      for (let i = 0; i < canonicalOrderAfter.gbl.length; i++) {
        sortStatements.push(
          db
            .prepare('UPDATE team_presets SET sort_order = ?1 WHERE screen_name = ?2 AND team_id = ?3')
            .bind(i, cleanUser, canonicalOrderAfter.gbl[i])
        );
      }
      for (let i = 0; i < canonicalOrderAfter.show6.length; i++) {
        sortStatements.push(
          db
            .prepare('UPDATE team_presets SET sort_order = ?1 WHERE screen_name = ?2 AND team_id = ?3')
            .bind(i, cleanUser, canonicalOrderAfter.show6[i])
        );
      }
      for (let i = 0; i < sortStatements.length; i += CHUNK_SIZE) {
        await db.batch(sortStatements.slice(i, i + CHUNK_SIZE));
      }
    }
  }

  // Update user_vault_state summary + server_updated_ms
  const countsRow = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM battle_logs WHERE screen_name = ?1 AND deleted = 0) AS activeLogs,
        (SELECT COUNT(*) FROM team_presets WHERE screen_name = ?1 AND deleted = 0) AS activeTeams,
        (SELECT COUNT(*) FROM built_pokemon WHERE screen_name = ?1 AND deleted = 0) AS activeBuilt,
        (SELECT COUNT(*) FROM show6_rosters WHERE screen_name = ?1 AND deleted = 0) AS activeShow6Rosters`
    )
    .bind(cleanUser)
    .first();

  const totalActiveLogs = Number(countsRow?.activeLogs) || 0;
  const totalActiveTeams = Number(countsRow?.activeTeams) || 0;
  const totalActiveBuiltPokemon = Number(countsRow?.activeBuilt) || 0;
  const totalActiveShow6Rosters = Number(countsRow?.activeShow6Rosters) || 0;

  await db
    .prepare(
      `INSERT INTO user_vault_state (
        screen_name, display_screen_name, settings_json, settings_updated_at,
        external_meta_json, external_meta_updated_at,
        migrated_from_github, migrated_at_ms, server_updated_ms, total_active_logs, total_active_teams
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
      ON CONFLICT(screen_name) DO UPDATE SET
        display_screen_name = excluded.display_screen_name,
        settings_json = excluded.settings_json,
        settings_updated_at = excluded.settings_updated_at,
        external_meta_json = excluded.external_meta_json,
        external_meta_updated_at = excluded.external_meta_updated_at,
        migrated_from_github = MAX(user_vault_state.migrated_from_github, excluded.migrated_from_github),
        migrated_at_ms = CASE WHEN user_vault_state.migrated_at_ms > 0 THEN user_vault_state.migrated_at_ms ELSE excluded.migrated_at_ms END,
        server_updated_ms = excluded.server_updated_ms,
        total_active_logs = excluded.total_active_logs,
        total_active_teams = excluded.total_active_teams`
    )
    .bind(
      cleanUser,
      cleanUser,
      JSON.stringify(mergedSettingsObj),
      mergedSettingsUpdAt,
      JSON.stringify(mergedExternalMetaObj),
      mergedExternalMetaUpdAt,
      migFlag,
      migAt,
      nowMs,
      totalActiveLogs,
      totalActiveTeams
    )
    .run();

  const serverTeamOrderOut = canonicalOrderAfter
    ? {
        gbl: canonicalOrderAfter.gbl,
        gblUpdatedAt: canonicalOrderAfter.gblUpdatedAt,
        show6: canonicalOrderAfter.show6,
        show6UpdatedAt: canonicalOrderAfter.show6UpdatedAt,
      }
    : {
        gbl: parseStoredOrderIdsD1(mergedSettingsObj._team_order_gbl_v1),
        gblUpdatedAt: Math.trunc(Number(mergedSettingsObj._team_order_gbl_updated_at_v1) || 0),
        show6: parseStoredOrderIdsD1(mergedSettingsObj._team_order_show6_v1),
        show6UpdatedAt: Math.trunc(Number(mergedSettingsObj._team_order_show6_updated_at_v1) || 0),
      };

  return {
    wroteAnything: true,
    prevServerUpdatedMs,
    serverUpdatedMs: nowMs,
    serverTeamsDigest: String(mergedSettingsObj._teams_digest_v1 || ''),
    serverTeamOrder: serverTeamOrderOut,
    serverTeamOrderDigest: String(
      mergedSettingsObj._team_order_digest_v1 ||
        computeTeamOrderDigestD1(serverTeamOrderOut.gbl, serverTeamOrderOut.show6)
    ),
    logsUpserted,
    teamsUpserted,
    builtPokemonUpserted,
    show6RostersUpserted,
    totalActiveLogs,
    totalActiveTeams,
    totalActiveBuiltPokemon,
    totalActiveShow6Rosters,
    pushedLogIds: Array.from(seenLogIds),
    pushedTeamIds: Array.from(seenTeamIds),
    pushedBuiltPokemonIds: Array.from(seenBuiltIds),
    pushedShow6RosterKeys: Array.from(seenShow6RosterKeys),
    pushedSettings: hasSettingsIncoming,
    pushedExternalMeta: hasExternalMetaIncoming,
    externalMetaMergedFromServer,
  };
}

function normLeagueForD1TeamSig(rawLeague) {
  const s = String(rawLeague ?? '')
    .trim()
    .replace(/\s*\(\d+\)\s*$/, '')
    .trim()
    .toUpperCase();
  return s || 'GREAT LEAGUE';
}

function normCombatModeD1(rawMode, rawId = '', rawLeague = '') {
  const m = String(rawMode ?? '').trim().toLowerCase();
  const id = String(rawId ?? '').trim();
  const lg = String(rawLeague ?? '').trim().toUpperCase();
  if (m === 'show6' || id.startsWith('show6-preset3-') || lg.includes('SHOW 6')) {
    return 'show6';
  }
  return 'gbl';
}

function computeCanonicalTeamContentSigD1(rawTeam, fallbackLeague = 'GREAT LEAGUE', fallbackMode = 'gbl') {
  return computeCanonicalTeamContentSig({
    ...(rawTeam && typeof rawTeam === 'object' ? rawTeam : {}),
    league: rawTeam?.league || fallbackLeague,
    combatMode: rawTeam?.combatMode ?? rawTeam?.combat_mode ?? fallbackMode,
  });
}

function computeVaultTeamsDigestFromListD1(activeTeams) {
  const norm = (activeTeams || []).map((t) => ({
    ...(t && typeof t === 'object' ? t : {}),
    id: String(t?.id ?? t?.team_id ?? '').trim(),
    combatMode: t?.combatMode ?? t?.combat_mode ?? 'gbl',
  }));
  return computeVaultTeamsDigest(norm);
}

async function computeVaultTeamsDigestFromD1(db, cleanUser) {
  const rowsRes = await db
    .prepare(
      `SELECT team_id, league, combat_mode, payload_json
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const rows = rowsRes?.results || [];
  const teams = [];
  for (const r of rows) {
    let payload = null;
    if (r.payload_json) {
      try {
        payload = JSON.parse(r.payload_json);
      } catch (_) {}
    }
    if (payload && typeof payload === 'object') {
      teams.push({
        ...payload,
        id: String(payload.id || r.team_id || '').trim(),
        league: payload.league || r.league || 'GREAT LEAGUE',
        combatMode: payload.combatMode || r.combat_mode || 'gbl',
      });
    }
  }
  return {
    digest: computeVaultTeamsDigestFromListD1(teams),
    activeCount: teams.length,
  };
}

function sanitizeOrderIdListD1(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const id = String(item || '').trim();
    if (!id || id.length > 128 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 400) break;
  }
  return out;
}

function parseStoredOrderIdsD1(rawJsonStr) {
  if (!rawJsonStr || typeof rawJsonStr !== 'string') return [];
  try {
    const parsed = JSON.parse(rawJsonStr);
    return sanitizeOrderIdListD1(parsed);
  } catch (_) {
    return [];
  }
}

function computeTeamOrderDigestD1(gblIds, show6Ids) {
  const cleanGbl = sanitizeOrderIdListD1(gblIds);
  const cleanShow6 = sanitizeOrderIdListD1(show6Ids);
  const payload = `${cleanGbl.join(',')}|${cleanShow6.join(',')}`;
  let h1 = 0x811c9dc5 | 0;
  let h2 = 0x9e3779b9 | 0;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + 1), 0x85ebca6b | 0);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${cleanGbl.length}:${cleanShow6.length}:${hex1}${hex2}`;
}

async function loadCanonicalTeamOrderFromD1(db, cleanUser, stateSettingsObj = {}) {
  const rowsRes = await db
    .prepare(
      `SELECT team_id, combat_mode, league
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       ORDER BY sort_order ASC, updated_at DESC
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const rows = rowsRes?.results || [];
  const sqlGblIds = [];
  const sqlShow6Ids = [];
  for (const r of rows) {
    const id = String(r?.team_id || '').trim();
    if (!id) continue;
    if (normCombatModeD1(r.combat_mode, id, r.league) === 'show6') {
      sqlShow6Ids.push(id);
    } else {
      sqlGblIds.push(id);
    }
  }

  const mergeStoredWithActive = (storedRawJson, sqlActiveIds) => {
    const activeSet = new Set(sqlActiveIds);
    const stored = parseStoredOrderIdsD1(storedRawJson);
    const out = [];
    const seen = new Set();
    for (const id of stored) {
      if (activeSet.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    for (const id of sqlActiveIds) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  };

  const gbl = mergeStoredWithActive(stateSettingsObj._team_order_gbl_v1, sqlGblIds);
  const show6 = mergeStoredWithActive(stateSettingsObj._team_order_show6_v1, sqlShow6Ids);
  const gblUpdatedAt = Math.trunc(Number(stateSettingsObj._team_order_gbl_updated_at_v1) || 0);
  const show6UpdatedAt = Math.trunc(Number(stateSettingsObj._team_order_show6_updated_at_v1) || 0);
  return {
    gbl,
    gblUpdatedAt,
    show6,
    show6UpdatedAt,
    digest: computeTeamOrderDigestD1(gbl, show6),
  };
}

function getD1LeagueCpCap(rawLeague) {
  const u = String(rawLeague || '').trim().toUpperCase();
  if (!u) return 1500;
  if (u.includes('LITTLE') || u.includes('500')) return 500;
  if (u.includes('MASTER') || u.includes('10000')) return 10000;
  if (u.includes('ULTRA') || u.includes('CAULDRON') || u.includes('2500')) return 2500;
  return 1500;
}

function stripLeagueAffixForD1TeamMerge(rawName) {
  let s = String(rawName || '').trim();
  s = s
    .replace(
      /^(?:GL|UL|ML|MGL|MUL|MML|MLP|LC|Mega\s+(?:Great|Ultra|Master)(?:\s+League)?|(?:Great|Ultra|Master)(?:\s+League)(?:\s+Premier)?)\s*[-:|]?\s*/i,
      ''
    )
    .trim();
  s = s
    .replace(/\s*\((?:GL|UL|ML|MGL|MUL|MML|MLP|LC|Mega[^)]*|Great[^)]*|Ultra[^)]*|Master[^)]*)\)$/i, '')
    .trim();
  s = s.replace(/\s*[-|:]\s*(?:GL|UL|ML|MGL|MUL|MML|MLP|LC)$/i, '').trim();
  return s;
}

function buildV761D1TeamMergeKey(row, payload) {
  const mons = Array.isArray(payload?.pokemon) ? payload.pokemon : [];
  if (mons.length < 3) return null;
  const leagueStr = String(payload?.league || row?.league || 'GREAT LEAGUE').trim();
  const mode =
    String(payload?.combatMode || row?.combat_mode || '').toLowerCase() === 'show6' ||
    leagueStr.toUpperCase().includes('SHOW 6')
      ? 'show6'
      : 'gbl';
  const cpCap = getD1LeagueCpCap(leagueStr);
  const slotSigs = mons.slice(0, 3).map((m) => {
    const n = String(m?.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const f = String(m?.fastMove || '').trim().toLowerCase();
    const c1 = String(m?.chargedMove1 || '').trim().toLowerCase();
    const c2 = String(m?.chargedMove2 || '').trim().toLowerCase();
    return `${n}|${f}|${c1}|${c2}`;
  });
  return `${mode}|${cpCap}|${slotSigs.join('||')}`;
}

async function maybeRunV761MultiMetaMergeInD1(db, screenName) {
  if (!db) return { didMerge: false, mergeServerMs: 0 };
  const cleanUser = sanitizeScreenName(screenName);
  if (!cleanUser) return { didMerge: false, mergeServerMs: 0 };

  const existingState = await db
    .prepare(
      `SELECT display_screen_name, settings_json, settings_updated_at, migrated_from_github,
              migrated_at_ms, server_updated_ms, total_active_logs
       FROM user_vault_state WHERE screen_name = ?1`
    )
    .bind(cleanUser)
    .first();

  let settingsObj = {};
  if (existingState?.settings_json) {
    try {
      settingsObj = sanitizeVaultSettingsForD1(JSON.parse(existingState.settings_json));
    } catch (_) {
      settingsObj = {};
    }
  }
  if (settingsObj._v761_multi_meta_merged === '1') {
    return { didMerge: false, mergeServerMs: 0 };
  }

  const teamsRes = await db
    .prepare(
      `SELECT team_id, name, league, combat_mode, updated_at, server_updated_ms, payload_json
       FROM team_presets
       WHERE screen_name = ?1 AND deleted = 0
       ORDER BY sort_order ASC, updated_at DESC
       LIMIT 500`
    )
    .bind(cleanUser)
    .all();
  const activeTeams = teamsRes?.results || [];
  if (activeTeams.length === 0) {
    return { didMerge: false, mergeServerMs: 0 };
  }

  const groups = new Map();
  for (const row of activeTeams) {
    let payload = null;
    try {
      payload = row.payload_json ? JSON.parse(row.payload_json) : null;
    } catch (_) {
      payload = null;
    }
    if (!payload || typeof payload !== 'object') continue;
    const key = buildV761D1TeamMergeKey(row, payload);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ row, payload });
  }

  const dupGroups = Array.from(groups.values()).filter((g) => g.length >= 2);
  if (dupGroups.length === 0) {
    if (existingState) {
      settingsObj._v761_multi_meta_merged = '1';
      await db
        .prepare('UPDATE user_vault_state SET settings_json = ?1 WHERE screen_name = ?2')
        .bind(JSON.stringify(settingsObj), cleanUser)
        .run();
    }
    return { didMerge: false, mergeServerMs: 0 };
  }

  const logsRes = await db
    .prepare(
      `SELECT log_id, updated_at, payload_json
       FROM battle_logs
       WHERE screen_name = ?1 AND deleted = 0
       LIMIT 5000`
    )
    .bind(cleanUser)
    .all();
  const activeLogs = logsRes?.results || [];
  const logCountsByPreset = new Map();
  const parsedLogs = [];
  for (const lRow of activeLogs) {
    let lPayload = null;
    try {
      lPayload = lRow.payload_json ? JSON.parse(lRow.payload_json) : null;
    } catch (_) {
      lPayload = null;
    }
    const pid = String(lPayload?.presetId || '').trim();
    if (pid) {
      logCountsByPreset.set(pid, (logCountsByPreset.get(pid) || 0) + 1);
    }
    parsedLogs.push({ lRow, lPayload, pid });
  }

  const prevSrvMs = Number(existingState?.server_updated_ms) || 0;
  const mergeMs = Math.max(Date.now() + 2, prevSrvMs + 2);
  const statements = [];
  const redirectMap = new Map();

  for (const group of dupGroups) {
    const scored = [...group].sort((a, b) => {
      const aSel = a.payload.isSelected ? 1 : 0;
      const bSel = b.payload.isSelected ? 1 : 0;
      if (bSel !== aSel) return bSel - aSel;
      const aLogs = logCountsByPreset.get(a.row.team_id) || 0;
      const bLogs = logCountsByPreset.get(b.row.team_id) || 0;
      if (bLogs !== aLogs) return bLogs - aLogs;
      return (Number(b.row.updated_at) || 0) - (Number(a.row.updated_at) || 0);
    });
    const survivor = scored[0];
    const survivorId = survivor.row.team_id;
    const survivorLeague = String(survivor.payload.league || survivor.row.league || 'GREAT LEAGUE').trim();

    const combinedAssigned = [];
    const seenAssigned = new Set();
    const addMeta = (lg) => {
      const s = String(lg || '').trim();
      if (!s) return;
      const low = s.toLowerCase();
      if (seenAssigned.has(low)) return;
      seenAssigned.add(low);
      combinedAssigned.push(s);
    };
    addMeta(survivorLeague);
    if (Array.isArray(survivor.payload.assignedLeagues)) {
      survivor.payload.assignedLeagues.forEach(addMeta);
    }
    for (const item of scored) {
      addMeta(item.payload.league || item.row.league);
      if (Array.isArray(item.payload.assignedLeagues)) {
        item.payload.assignedLeagues.forEach(addMeta);
      }
    }

    const strippedStems = new Map();
    for (const item of scored) {
      const st = stripLeagueAffixForD1TeamMerge(item.payload.name || item.row.name);
      if (st.length >= 2) {
        const lk = st.toLowerCase();
        if (!strippedStems.has(lk)) strippedStems.set(lk, { label: st, count: 0 });
        strippedStems.get(lk).count++;
      }
    }
    let cleanName = String(survivor.payload.name || survivor.row.name || 'Team').trim();
    const bestStem = Array.from(strippedStems.values()).sort((a, b) => b.count - a.count)[0];
    if (bestStem && bestStem.count >= 2) {
      cleanName = bestStem.label.slice(0, 120);
    }

    const updatedSurvivorPayload = {
      ...survivor.payload,
      name: cleanName,
      league: survivorLeague,
      assignedLeagues: combinedAssigned,
      updatedAt: mergeMs,
    };
    statements.push(
      db
        .prepare(
          `UPDATE team_presets
           SET name = ?1, updated_at = ?2, server_updated_ms = ?2, payload_json = ?3
           WHERE screen_name = ?4 AND team_id = ?5`
        )
        .bind(cleanName.slice(0, 120), mergeMs, JSON.stringify(updatedSurvivorPayload), cleanUser, survivorId)
    );

    for (let i = 1; i < scored.length; i++) {
      const dupId = scored[i].row.team_id;
      if (!dupId || dupId === survivorId) continue;
      redirectMap.set(dupId, survivorId);
      statements.push(
        db
          .prepare(
            `UPDATE team_presets
             SET deleted = 1, updated_at = ?1, server_updated_ms = ?1
             WHERE screen_name = ?2 AND team_id = ?3`
          )
          .bind(mergeMs, cleanUser, dupId)
      );
    }
  }

  for (const { lRow, lPayload, pid } of parsedLogs) {
    if (!pid || !redirectMap.has(pid) || !lPayload) continue;
    const newPresetId = redirectMap.get(pid);
    const updatedLogPayload = {
      ...lPayload,
      presetId: newPresetId,
      updatedAt: mergeMs,
    };
    statements.push(
      db
        .prepare(
          `UPDATE battle_logs
           SET updated_at = ?1, server_updated_ms = ?1, payload_json = ?2
           WHERE screen_name = ?3 AND log_id = ?4`
        )
        .bind(mergeMs, JSON.stringify(updatedLogPayload), cleanUser, lRow.log_id)
    );
  }

  const CHUNK_SIZE = 60;
  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    await db.batch(statements.slice(i, i + CHUNK_SIZE));
  }

  settingsObj._v761_multi_meta_merged = '1';
  const digestAfterMerge = await computeVaultTeamsDigestFromD1(db, cleanUser);
  settingsObj._teams_digest_v1 = digestAfterMerge.digest;
  const orderAfterMerge = await loadCanonicalTeamOrderFromD1(db, cleanUser, settingsObj);
  settingsObj._team_order_gbl_v1 = JSON.stringify(orderAfterMerge.gbl);
  settingsObj._team_order_show6_v1 = JSON.stringify(orderAfterMerge.show6);
  settingsObj._team_order_digest_v1 = orderAfterMerge.digest;
  const remainingTeams = Math.max(0, activeTeams.length - redirectMap.size);
  await db
    .prepare(
      `UPDATE user_vault_state
       SET settings_json = ?1,
           server_updated_ms = ?2,
           total_active_teams = ?3
       WHERE screen_name = ?4`
    )
    .bind(JSON.stringify(settingsObj), mergeMs, remainingTeams, cleanUser)
    .run();

  return { didMerge: true, mergeServerMs: mergeMs };
}

async function pullVaultDeltasFromD1(
  db,
  screenName,
  {
    sinceServerMs = 0,
    isPaidOrAlumni = false,
    prevServerUpdatedMs = 0,
    writeServerUpdatedMs = 0,
    pushedLogIds = [],
    pushedTeamIds = [],
    pushedBuiltPokemonIds = [],
    pushedShow6RosterKeys = [],
    pushedSettings = false,
    pushedExternalMeta = false,
    externalMetaMergedFromServer = false,
    clientTeamsDigest = '',
    clientTeamOrderDigest = '',
    requestFullTeamSnapshot = false,
  } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  await ensureBuiltPokemonTable(db);
  await ensureShow6RostersTable(db);
  await ensureUserVaultExternalMetaColumns(db);
  const cleanUser = sanitizeScreenName(screenName);
  const sinceMs = Math.max(0, Number(sinceServerMs) || 0);

  // 1-Row Short-Circuit Check on user_vault_state (1 row read out of 5M/day when caught up!)
  const stateRow = await db
    .prepare(
      `SELECT display_screen_name, settings_json, settings_updated_at,
              external_meta_json, external_meta_updated_at,
              migrated_from_github, server_updated_ms, total_active_logs, total_active_teams
       FROM user_vault_state WHERE screen_name = ?1`
    )
    .bind(cleanUser)
    .first();

  if (!stateRow) {
    return {
      shortCircuited: true,
      serverSyncMs: 0,
      serverTeamsDigest: '',
      serverTeamOrderDigest: '',
      teamOrder: { gbl: [], gblUpdatedAt: 0, show6: [], show6UpdatedAt: 0 },
      teamsSnapshotFull: Boolean(requestFullTeamSnapshot || sinceMs === 0),
      settings: {},
      settingsUpdatedAt: 0,
      externalMetaSnapshots: {},
      externalMetaUpdatedAt: 0,
      migratedFromGithub: false,
      totalActiveLogs: 0,
      totalActiveTeams: 0,
      totalActiveBuiltPokemon: 0,
      totalActiveShow6Rosters: 0,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
      upsertedShow6Rosters: [],
      deletedShow6RosterKeys: [],
    };
  }

  let stateSettingsObj = {};
  if (stateRow.settings_json) {
    try {
      stateSettingsObj = sanitizeVaultSettingsForD1(JSON.parse(stateRow.settings_json));
    } catch (_) {
      stateSettingsObj = {};
    }
  }
  let storedTeamsDigest = String(stateSettingsObj._teams_digest_v1 || '').trim();
  const activeTeamsCountHint = Number(stateRow.total_active_teams) || 0;
  let stateBackfilled = false;
  let backfilledCountHint = activeTeamsCountHint;
  if (!storedTeamsDigest) {
    const backfill = await computeVaultTeamsDigestFromD1(db, cleanUser);
    storedTeamsDigest = backfill.digest;
    backfilledCountHint = backfill.activeCount;
    stateSettingsObj._teams_digest_v1 = storedTeamsDigest;
    stateBackfilled = true;
  }

  let storedTeamOrderDigest = String(stateSettingsObj._team_order_digest_v1 || '').trim();
  let serverTeamOrderPayload = {
    gbl: parseStoredOrderIdsD1(stateSettingsObj._team_order_gbl_v1),
    gblUpdatedAt: Math.trunc(Number(stateSettingsObj._team_order_gbl_updated_at_v1) || 0),
    show6: parseStoredOrderIdsD1(stateSettingsObj._team_order_show6_v1),
    show6UpdatedAt: Math.trunc(Number(stateSettingsObj._team_order_show6_updated_at_v1) || 0),
  };
  if (!storedTeamOrderDigest) {
    const orderBackfill = await loadCanonicalTeamOrderFromD1(db, cleanUser, stateSettingsObj);
    storedTeamOrderDigest = orderBackfill.digest;
    stateSettingsObj._team_order_gbl_v1 = JSON.stringify(orderBackfill.gbl);
    stateSettingsObj._team_order_show6_v1 = JSON.stringify(orderBackfill.show6);
    stateSettingsObj._team_order_digest_v1 = storedTeamOrderDigest;
    serverTeamOrderPayload = {
      gbl: orderBackfill.gbl,
      gblUpdatedAt: orderBackfill.gblUpdatedAt,
      show6: orderBackfill.show6,
      show6UpdatedAt: orderBackfill.show6UpdatedAt,
    };
    stateBackfilled = true;
  }

  if (stateBackfilled) {
    try {
      await db
        .prepare('UPDATE user_vault_state SET settings_json = ?1, total_active_teams = ?2 WHERE screen_name = ?3')
        .bind(JSON.stringify(stateSettingsObj), backfilledCountHint, cleanUser)
        .run();
    } catch (_) {}
  }

  const cleanClientDigest = String(clientTeamsDigest || '').trim();
  const teamsNeedFullSnapshot =
    Boolean(requestFullTeamSnapshot) ||
    sinceMs === 0 ||
    (cleanClientDigest.length > 0 && cleanClientDigest !== storedTeamsDigest);

  const cleanClientOrderDigest = String(clientTeamOrderDigest || '').trim();
  const orderDigestMismatch =
    cleanClientOrderDigest.length > 0 && cleanClientOrderDigest !== storedTeamOrderDigest;

  const serverUpdatedMs = Number(stateRow.server_updated_ms) || 0;
  const cursorCaughtUp =
    sinceMs > 0 &&
    (serverUpdatedMs <= sinceMs ||
      (writeServerUpdatedMs > 0 && prevServerUpdatedMs <= sinceMs));

  // Short-circuit only when both cursor is caught up AND both team digests match!
  if (!teamsNeedFullSnapshot && !orderDigestMismatch && cursorCaughtUp) {
    return {
      shortCircuited: true,
      serverSyncMs: serverUpdatedMs,
      serverTeamsDigest: storedTeamsDigest,
      serverTeamOrderDigest: storedTeamOrderDigest,
      teamOrder: serverTeamOrderPayload,
      teamsSnapshotFull: false,
      settings: null,
      settingsUpdatedAt: Number(stateRow.settings_updated_at) || 0,
      externalMetaSnapshots: null,
      externalMetaUpdatedAt: Number(stateRow.external_meta_updated_at) || 0,
      migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
      totalActiveLogs: Number(stateRow.total_active_logs) || 0,
      totalActiveTeams: backfilledCountHint,
      totalActiveBuiltPokemon: null,
      totalActiveShow6Rosters: null,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
      upsertedShow6Rosters: [],
      deletedShow6RosterKeys: [],
    };
  }

  // Ultra-fast order-only response path (avoids scanning battle_logs when only order differs)
  if (!teamsNeedFullSnapshot && orderDigestMismatch && cursorCaughtUp) {
    return {
      shortCircuited: false,
      serverSyncMs: serverUpdatedMs,
      serverTeamsDigest: storedTeamsDigest,
      serverTeamOrderDigest: storedTeamOrderDigest,
      teamOrder: serverTeamOrderPayload,
      teamsSnapshotFull: false,
      settings: null,
      settingsUpdatedAt: Number(stateRow.settings_updated_at) || 0,
      externalMetaSnapshots: null,
      externalMetaUpdatedAt: Number(stateRow.external_meta_updated_at) || 0,
      migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
      totalActiveLogs: Number(stateRow.total_active_logs) || 0,
      totalActiveTeams: backfilledCountHint,
      totalActiveBuiltPokemon: null,
      totalActiveShow6Rosters: null,
      upsertedLogs: [],
      deletedLogIds: [],
      upsertedTeams: [],
      deletedTeamIds: [],
      deletedTeamMeta: [],
      upsertedBuiltPokemon: [],
      deletedBuiltPokemonIds: [],
      upsertedShow6Rosters: [],
      deletedShow6RosterKeys: [],
    };
  }

  let parsedSettings = null;
  const stateSettingsUpdAt = Number(stateRow.settings_updated_at) || 0;
  if (stateRow.settings_json && (!pushedSettings || sinceMs === 0 || stateSettingsUpdAt > sinceMs)) {
    parsedSettings = { ...stateSettingsObj };
  }

  let parsedExternalMeta = null;
  const stateExtMetaUpdAt = Number(stateRow.external_meta_updated_at) || 0;
  if (
    stateRow.external_meta_json &&
    (sinceMs === 0 || (!pushedExternalMeta && stateExtMetaUpdAt > sinceMs) || externalMetaMergedFromServer)
  ) {
    try {
      parsedExternalMeta = sanitizeExternalMetaSnapshotsForD1(JSON.parse(stateRow.external_meta_json));
    } catch (_) {
      parsedExternalMeta = null;
    }
  }

  // Free Tier vs Paid/Alumni retention window (Free = Current Season + 14d grace; Paid/Alumni = Unlimited Lifetime)
  const minTimestampMs = isPaidOrAlumni
    ? 0
    : Math.max(0, getActiveGblSeasonWindow().startMs - 14 * 86400000);

  const logsQuery = isPaidOrAlumni
    ? db
        .prepare(
          `SELECT log_id, deleted, server_updated_ms, payload_json
           FROM battle_logs
           WHERE screen_name = ?1 AND server_updated_ms > ?2
           ORDER BY timestamp_ms DESC
           LIMIT 5000`
        )
        .bind(cleanUser, sinceMs)
    : db
        .prepare(
          `SELECT log_id, deleted, server_updated_ms, payload_json
           FROM battle_logs
           WHERE screen_name = ?1 AND server_updated_ms > ?2
             AND (deleted = 1 OR timestamp_ms >= ?3)
           ORDER BY timestamp_ms DESC
           LIMIT 2000`
        )
        .bind(cleanUser, sinceMs, minTimestampMs);

  const teamsQuery = teamsNeedFullSnapshot
    ? db
        .prepare(
          `SELECT team_id, name, league, combat_mode, updated_at, deleted, server_updated_ms, payload_json
           FROM team_presets
           WHERE screen_name = ?1
           ORDER BY deleted ASC, sort_order ASC, updated_at DESC
           LIMIT 500`
        )
        .bind(cleanUser)
    : db
        .prepare(
          `SELECT team_id, name, league, combat_mode, updated_at, deleted, server_updated_ms, payload_json
           FROM team_presets
           WHERE screen_name = ?1 AND server_updated_ms > ?2
           ORDER BY sort_order ASC, updated_at DESC
           LIMIT 500`
        )
        .bind(cleanUser, sinceMs);

  const builtQuery = db
    .prepare(
      `SELECT pokemon_id, deleted, server_updated_ms, payload_json
       FROM built_pokemon
       WHERE screen_name = ?1 AND server_updated_ms > ?2
       ORDER BY updated_at DESC
       LIMIT 1000`
    )
    .bind(cleanUser, sinceMs);

  const builtCountQuery = db
    .prepare(
      `SELECT COUNT(*) AS activeBuilt
       FROM built_pokemon
       WHERE screen_name = ?1 AND deleted = 0`
    )
    .bind(cleanUser);

  const show6RostersQuery = db
    .prepare(
      `SELECT roster_key, side, roster_id, deleted, server_updated_ms, payload_json
       FROM show6_rosters
       WHERE screen_name = ?1 AND server_updated_ms > ?2
       ORDER BY updated_at DESC
       LIMIT 500`
    )
    .bind(cleanUser, sinceMs);

  const show6RostersCountQuery = db
    .prepare(
      `SELECT COUNT(*) AS activeShow6Rosters
       FROM show6_rosters
       WHERE screen_name = ?1 AND deleted = 0`
    )
    .bind(cleanUser);

  const [logsRes, teamsRes, builtRes, builtCountRes, show6RostersRes, show6RostersCountRes] = await db.batch([
    logsQuery,
    teamsQuery,
    builtQuery,
    builtCountQuery,
    show6RostersQuery,
    show6RostersCountQuery,
  ]);

  const pushedLogSet = new Set(Array.isArray(pushedLogIds) ? pushedLogIds : []);
  const pushedTeamSet = new Set(Array.isArray(pushedTeamIds) ? pushedTeamIds : []);
  const pushedBuiltSet = new Set(Array.isArray(pushedBuiltPokemonIds) ? pushedBuiltPokemonIds : []);
  const pushedShow6RosterSet = new Set(Array.isArray(pushedShow6RosterKeys) ? pushedShow6RosterKeys : []);

  const upsertedLogs = [];
  const deletedLogIds = [];
  for (const r of logsRes?.results || []) {
    if (
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedLogSet.has(r.log_id)
    ) {
      continue;
    }
    if (Number(r.deleted) === 1) {
      deletedLogIds.push(r.log_id);
    } else if (r.payload_json) {
      try {
        upsertedLogs.push(JSON.parse(r.payload_json));
      } catch (_) {}
    }
  }

  const upsertedTeams = [];
  const deletedTeamIds = [];
  const deletedTeamMeta = [];
  for (const r of teamsRes?.results || []) {
    if (
      !teamsNeedFullSnapshot &&
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedTeamSet.has(r.team_id)
    ) {
      continue;
    }
    let parsedTeam = null;
    if (r.payload_json) {
      try {
        parsedTeam = JSON.parse(r.payload_json);
      } catch (_) {}
    }
    if (Number(r.deleted) === 1) {
      deletedTeamIds.push(r.team_id);
      deletedTeamMeta.push({
        id: r.team_id,
        name: String(parsedTeam?.name || r.name || '').trim(),
        league: String(parsedTeam?.league || r.league || 'GREAT LEAGUE').trim(),
        combatMode: normCombatModeD1(parsedTeam?.combatMode || r.combat_mode, r.team_id, parsedTeam?.league || r.league),
        updatedAt: Number(r.updated_at) || Number(r.server_updated_ms) || 0,
      });
    } else if (parsedTeam && typeof parsedTeam === 'object') {
      const normalizedMode = normCombatModeD1(parsedTeam.combatMode || r.combat_mode, r.team_id, parsedTeam.league || r.league);
      upsertedTeams.push({ ...parsedTeam, combatMode: normalizedMode });
    }
  }

  const upsertedBuiltPokemon = [];
  const deletedBuiltPokemonIds = [];
  for (const r of builtRes?.results || []) {
    if (
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedBuiltSet.has(r.pokemon_id)
    ) {
      continue;
    }
    if (Number(r.deleted) === 1) {
      deletedBuiltPokemonIds.push(r.pokemon_id);
    } else if (r.payload_json) {
      try {
        upsertedBuiltPokemon.push(JSON.parse(r.payload_json));
      } catch (_) {}
    }
  }

  const upsertedShow6Rosters = [];
  const deletedShow6RosterKeys = [];
  for (const r of show6RostersRes?.results || []) {
    if (
      sinceMs > 0 &&
      writeServerUpdatedMs > 0 &&
      Number(r.server_updated_ms) === writeServerUpdatedMs &&
      pushedShow6RosterSet.has(r.roster_key)
    ) {
      continue;
    }
    if (Number(r.deleted) === 1) {
      deletedShow6RosterKeys.push(r.roster_key);
    } else if (r.payload_json) {
      try {
        upsertedShow6Rosters.push(JSON.parse(r.payload_json));
      } catch (_) {}
    }
  }

  return {
    shortCircuited: false,
    serverSyncMs: serverUpdatedMs,
    serverTeamsDigest: storedTeamsDigest,
    serverTeamOrderDigest: storedTeamOrderDigest,
    teamOrder: serverTeamOrderPayload,
    teamsSnapshotFull: teamsNeedFullSnapshot,
    settings: parsedSettings,
    settingsUpdatedAt: stateSettingsUpdAt,
    externalMetaSnapshots: parsedExternalMeta,
    externalMetaUpdatedAt: stateExtMetaUpdAt,
    migratedFromGithub: Number(stateRow.migrated_from_github) === 1,
    totalActiveLogs: Number(stateRow.total_active_logs) || 0,
    totalActiveTeams: Number(stateRow.total_active_teams) || 0,
    totalActiveBuiltPokemon: Number(builtCountRes?.results?.[0]?.activeBuilt) || 0,
    totalActiveShow6Rosters: Number(show6RostersCountRes?.results?.[0]?.activeShow6Rosters) || 0,
    upsertedLogs,
    deletedLogIds,
    upsertedTeams,
    deletedTeamIds,
    deletedTeamMeta,
    upsertedBuiltPokemon,
    deletedBuiltPokemonIds,
    upsertedShow6Rosters,
    deletedShow6RosterKeys,
  };
}

async function queryGlobalMetaSummaryFromD1(
  db,
  { league = '', seasonId = '', combatMode = '', sinceDays = 0, topLimit = 40 } = {}
) {
  if (!db) throw new Error('SYNC_DB (Cloudflare D1) is not bound.');
  const conditions = ['deleted = 0'];
  const binds = [];

  if (league) {
    binds.push(String(league).trim().toUpperCase());
    conditions.push(`league = ?${binds.length}`);
  }
  if (seasonId) {
    binds.push(String(seasonId).trim());
    conditions.push(`season_id = ?${binds.length}`);
  }
  if (combatMode) {
    binds.push(String(combatMode).trim().toLowerCase());
    conditions.push(`combat_mode = ?${binds.length}`);
  }
  if (Number(sinceDays) > 0) {
    const cutoff = Date.now() - Number(sinceDays) * 86400000;
    binds.push(cutoff);
    conditions.push(`timestamp_ms >= ?${binds.length}`);
  }

  const whereClause = conditions.join(' AND ');
  const lim = Math.min(Math.max(5, Number(topLimit) || 40), 150);

  const qTotals = db
    .prepare(
      `SELECT
        COUNT(*) AS totalBattles,
        COUNT(DISTINCT screen_name) AS uniqueTrainers,
        MIN(timestamp_ms) AS earliestBattleMs,
        MAX(timestamp_ms) AS latestBattleMs,
        ROUND(AVG(CASE WHEN result = 'WIN' THEN 100.0 ELSE 0.0 END), 2) AS avgUserWinRatePct,
        ROUND(AVG(bmf_score), 3) AS avgBmfScore,
        ROUND(AVG(exec_wae), 3) AS avgExecWae
       FROM battle_logs
       WHERE ${whereClause}`
    )
    .bind(...binds);

  const qByLeague = db
    .prepare(
      `SELECT league, season_id AS seasonId, COUNT(*) AS battles, COUNT(DISTINCT screen_name) AS trainers
       FROM battle_logs
       WHERE ${whereClause}
       GROUP BY league, season_id
       ORDER BY battles DESC`
    )
    .bind(...binds);

  const qOppLeads = db
    .prepare(
      `SELECT
        opp_lead AS species,
        COUNT(*) AS count,
        SUM(CASE WHEN result = 'LOSS' THEN 1 ELSE 0 END) AS oppWins,
        SUM(CASE WHEN result = 'WIN' THEN 1 ELSE 0 END) AS userWins
       FROM battle_logs
       WHERE ${whereClause} AND opp_lead != ''
       GROUP BY opp_lead
       ORDER BY count DESC
       LIMIT ${lim}`
    )
    .bind(...binds);

  const qOppOverall = db
    .prepare(
      `WITH slots AS (
        SELECT opp_lead AS species, result FROM battle_logs WHERE ${whereClause} AND opp_lead != ''
        UNION ALL
        SELECT opp_back1 AS species, result FROM battle_logs WHERE ${whereClause} AND opp_back1 != ''
        UNION ALL
        SELECT opp_back2 AS species, result FROM battle_logs WHERE ${whereClause} AND opp_back2 != ''
      )
      SELECT
        species,
        COUNT(*) AS appearances,
        SUM(CASE WHEN result = 'LOSS' THEN 1 ELSE 0 END) AS oppWins
      FROM slots
      GROUP BY species
      ORDER BY appearances DESC
      LIMIT ${lim}`
    )
    .bind(...binds, ...binds, ...binds);

  const qOppCores = db
    .prepare(
      `WITH cores AS (
        SELECT opp_lead AS leadSpecies, opp_back1 AS backSpecies FROM battle_logs WHERE ${whereClause} AND opp_lead != '' AND opp_back1 != ''
        UNION ALL
        SELECT opp_lead AS leadSpecies, opp_back2 AS backSpecies FROM battle_logs WHERE ${whereClause} AND opp_lead != '' AND opp_back2 != ''
      )
      SELECT leadSpecies, backSpecies, COUNT(*) AS count
      FROM cores
      GROUP BY leadSpecies, backSpecies
      ORDER BY count DESC
      LIMIT ${lim}`
    )
    .bind(...binds, ...binds);

  const qTrainers = db
    .prepare(
      `SELECT screen_name AS screenName, total_active_logs AS activeLogs, total_active_teams AS activeTeams,
              migrated_from_github AS migratedFromGithub, server_updated_ms AS lastSyncedMs
       FROM user_vault_state
       ORDER BY total_active_logs DESC`
    );

  const [resTotals, resLeagues, resLeads, resOverall, resCores, resTrainers] = await db.batch([
    qTotals,
    qByLeague,
    qOppLeads,
    qOppOverall,
    qOppCores,
    qTrainers,
  ]);

  const totals = (resTotals?.results && resTotals.results[0]) || {
    totalBattles: 0,
    uniqueTrainers: 0,
  };
  const totalBattlesNum = Math.max(1, Number(totals.totalBattles) || 0);

  return {
    generatedAt: new Date().toISOString(),
    filters: { league: league || 'ALL', seasonId: seasonId || 'ALL', combatMode: combatMode || 'ALL', sinceDays: Number(sinceDays) || 0 },
    totals,
    trainers: resTrainers?.results || [],
    byLeagueAndSeason: resLeagues?.results || [],
    opponentLeads: (resLeads?.results || []).map((r) => ({
      species: r.species,
      count: Number(r.count) || 0,
      usagePct: Number((((Number(r.count) || 0) * 100) / totalBattlesNum).toFixed(2)),
      oppWinRatePct: Number(
        (((Number(r.oppWins) || 0) * 100) / Math.max(1, Number(r.count) || 1)).toFixed(1)
      ),
    })),
    opponentOverallUsage: (resOverall?.results || []).map((r) => ({
      species: r.species,
      appearances: Number(r.appearances) || 0,
      teamPresencePct: Number((((Number(r.appearances) || 0) * 100) / totalBattlesNum).toFixed(2)),
      oppWinRatePct: Number(
        (((Number(r.oppWins) || 0) * 100) / Math.max(1, Number(r.appearances) || 1)).toFixed(1)
      ),
    })),
    empiricalLeadBacklineCores: resCores?.results || [],
  };
}

async function deleteReplayObjects(env, kv, item) {
  if (!item) return 0;
  let freedBytes = (Number(item.videoBytes) || 0) + (Number(item.traceBytes) || 0);
  if (env.REPLAY_BUCKET) {
    try {
      if (item.videoKey) await env.REPLAY_BUCKET.delete(item.videoKey);
    } catch (_) {}
    try {
      if (item.traceKey) await env.REPLAY_BUCKET.delete(item.traceKey);
    } catch (_) {}
  }
  if (kv && item.shareId) {
    try {
      await kv.delete(`share_map/${item.shareId}`);
      await kv.delete(`share_lookup/${item.shareId}`);
    } catch (_) {}
  }
  if (kv && freedBytes > 0) {
    await adjustGlobalR2Stats(kv, -freedBytes, -1);
  }
  return freedBytes;
}

async function enforceUserReplayQuota(env, kv, screenName, license, indexObj, incomingBytes = 0) {
  const nowMs = Date.now();
  const maxRetentionMs = Math.max(0, Number(license.retentionDays ?? 0)) * 24 * 60 * 60 * 1000;
  const maxPinnedRetentionMs = Math.max(0, Number(license.pinnedRetentionDays ?? 365)) * 24 * 60 * 60 * 1000;
  const maxStorageBytes = Math.max(0, Number(license.maxStorageMb ?? 0)) * 1024 * 1024;
  const maxRolling = Math.max(0, Number(license.maxRollingBattles ?? 0));

  let mutated = false;
  const deletedList = Array.isArray(indexObj.deletedReplays) ? [...indexObj.deletedReplays] : [];
  const recordEviction = (item) => {
    mutated = true;
    if (item && (item.shareId || item.battleId)) {
      deletedList.push({
        shareId: item.shareId || '',
        battleId: item.battleId || '',
        deletedAtMs: nowMs,
      });
    }
  };

  const kept = [];
  // 1. Prune expired items (pinned items use maxPinnedRetentionMs = 365d for Alumni/Pro/VIP; unpinned use maxRetentionMs)
  for (const item of indexObj.items) {
    const uploadedMs = item.uploadedAt ? new Date(item.uploadedAt).getTime() : nowMs;
    const isExpired = item.isPinned
      ? maxPinnedRetentionMs <= 0 || nowMs - uploadedMs > maxPinnedRetentionMs
      : maxRetentionMs <= 0 || nowMs - uploadedMs > maxRetentionMs;
    if (isExpired) {
      await deleteReplayObjects(env, kv, item);
      recordEviction(item);
    } else {
      kept.push(item);
    }
  }

  // Sort newest first
  kept.sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime());

  // 2. Enforce rolling count limit (unpinned items beyond maxRolling)
  let rollingSeen = 0;
  const afterCount = [];
  for (const item of kept) {
    if (item.isPinned) {
      afterCount.push(item);
    } else {
      rollingSeen++;
      if (rollingSeen > maxRolling) {
        await deleteReplayObjects(env, kv, item);
        recordEviction(item);
      } else {
        afterCount.push(item);
      }
    }
  }

  // 3. Enforce maxStorageBytes (evict oldest unpinned first if over storage cap)
  let currentBytes = afterCount.reduce(
    (sum, it) => sum + (Number(it.videoBytes) || 0) + (Number(it.traceBytes) || 0),
    0
  );
  while (currentBytes + incomingBytes > maxStorageBytes) {
    // Find oldest unpinned
    let oldestUnpinnedIdx = -1;
    for (let i = afterCount.length - 1; i >= 0; i--) {
      if (!afterCount[i].isPinned) {
        oldestUnpinnedIdx = i;
        break;
      }
    }
    if (oldestUnpinnedIdx === -1) break; // Only pinned items remain
    const [evicted] = afterCount.splice(oldestUnpinnedIdx, 1);
    const freed = await deleteReplayObjects(env, kv, evicted);
    recordEviction(evicted);
    currentBytes = Math.max(0, currentBytes - freed);
  }

  indexObj.items = afterCount;
  if (mutated) {
    indexObj.deletedReplays = deletedList.slice(-150);
  }
  return {
    mutated,
    usedBytes: currentBytes,
    usedMb: Number((currentBytes / (1024 * 1024)).toFixed(2)),
    rollingCount: afterCount.filter((i) => !i.isPinned).length,
    pinnedCount: afterCount.filter((i) => i.isPinned).length,
  };
}

/**
 * Clones a replay into persistent `@Featured` showcase storage (`replays/_featured/`)
 * exempt from personal user pruning/quotas, scrubbing personal trainer names to `@Featured`
 * (or optional `communityCredit`) and stripping internal diagnostic notes.
 */
async function cloneReplayToFeatured(env, kv, store, options = {}) {
  const sourceShareId = sanitizeId(options.shareId || '');
  if (!sourceShareId) {
    return { ok: false, error: 'Missing source shareId' };
  }
  const rawLookup = await kv.get(`share_lookup/${sourceShareId}`);
  if (!rawLookup) {
    return { ok: false, error: `Source replay not found: ${sourceShareId}` };
  }
  const source = JSON.parse(rawLookup);
  const featuredId = sanitizeId(
    options.featuredId || `f_${sourceShareId.replace(/^[rf]_/, '')}`
  );
  const communityCredit = options.communityCredit
    ? sanitizeScreenName(options.communityCredit)
    : '';
  const displayScreenName = communityCredit || 'Featured';
  const badgeLabel = String(options.badgeLabel || '🌟 Official Showcase').trim();
  const highlightSec = Number(options.highlightSec) || 0;
  const showcaseTitle = String(options.title || source.matchupSummary || '').trim();

  // 1. Copy Video to `replays/_featured/<featuredId>_video.mp4`
  const featVideoKey = `replays/_featured/${featuredId}_video.mp4`;
  const featTraceKey = `replays/_featured/${featuredId}_trace.jsonl`;
  let videoBytes = Number(source.videoBytes) || 0;
  let traceBytes = Number(source.traceBytes) || 0;
  let resolvedDurationSec = Number(options.durationSec) || Number(source.durationSec) || 0;

  if (env.REPLAY_BUCKET) {
    let vidBuf = null;
    if (source.videoKey) {
      const vidObj = await env.REPLAY_BUCKET.get(source.videoKey);
      if (vidObj) vidBuf = await vidObj.arrayBuffer();
    }
    if (!vidBuf && source.fallbackKvVideoKey) {
      vidBuf = await store.getBytes(source.fallbackKvVideoKey);
    }
    if (vidBuf) {
      videoBytes = vidBuf.byteLength;
      await env.REPLAY_BUCKET.put(featVideoKey, vidBuf, {
        httpMetadata: { contentType: 'video/mp4' },
        customMetadata: {
          featuredId,
          sourceShareId,
          screenName: displayScreenName,
        },
      });
    }

    let traceText = null;
    if (source.traceKey) {
      const trObj = await env.REPLAY_BUCKET.get(source.traceKey);
      if (trObj) traceText = await trObj.text();
    }
    if (traceText === null && source.fallbackKvTraceKey) {
      traceText = await store.getText(source.fallbackKvTraceKey);
    }
    if (traceText !== null) {
      if (source.screenName) {
        traceText = traceText.replace(new RegExp(source.screenName, 'gi'), displayScreenName);
      }
      // Strip any internal diagnostic issue note from Line 0
      const nlIdx = traceText.indexOf('\n');
      if (nlIdx > 0) {
        try {
          const line0 = JSON.parse(traceText.slice(0, nlIdx));
          delete line0.userIssueNote;
          delete line0.uploadReason;
          line0.screenName = displayScreenName;
          traceText = JSON.stringify(line0) + traceText.slice(nlIdx);
        } catch (_) {}
      }
      const tailSlice = traceText.length > 65536 ? traceText.slice(-65536) : traceText;
      let maxVideoElapsedMs = 0;
      let vm;
      const vmRe = /"videoElapsedMs":(\d+)/g;
      while ((vm = vmRe.exec(tailSlice)) !== null) {
        const valMs = Number(vm[1]) || 0;
        if (valMs > maxVideoElapsedMs && valMs <= 600000) {
          maxVideoElapsedMs = valMs;
        }
      }
      if (maxVideoElapsedMs >= 3000) {
        resolvedDurationSec = Math.round(maxVideoElapsedMs / 1000);
      }
      traceBytes = new TextEncoder().encode(traceText).byteLength;
      await env.REPLAY_BUCKET.put(featTraceKey, traceText, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          featuredId,
          sourceShareId,
          screenName: displayScreenName,
        },
      });
    }
  }

  const featuredItem = {
    ...source,
    shareId: featuredId,
    sourceShareId,
    screenName: displayScreenName,
    userTier: 'vip',
    userTierBadge: badgeLabel,
    userIssueNote: '',
    diagnosticReason: '',
    isFeatured: true,
    isPinned: true,
    isPublic: true,
    hideNames: false,
    highlightSec,
    durationSec: resolvedDurationSec,
    showcaseTitle,
    videoKey: featVideoKey,
    traceKey: featTraceKey,
    videoBytes,
    traceBytes,
    totalBytes: videoBytes + traceBytes,
    featuredAt: new Date().toISOString(),
  };

  await kv.put(`share_lookup/${featuredId}`, JSON.stringify(featuredItem));

  const featIndex = await loadUserReplayIndex(kv, '_featured');
  featIndex.screenName = 'Featured';
  featIndex.settings = { publicVisibility: 'all', hideNamesPublic: false };
  const existingIdx = (featIndex.items || []).findIndex(
    (i) => i.shareId === featuredId || i.sourceShareId === sourceShareId
  );
  if (existingIdx >= 0) {
    featIndex.items[existingIdx] = featuredItem;
  } else {
    featIndex.items.unshift(featuredItem);
  }
  await saveUserReplayIndex(kv, '_featured', featIndex);

  // Also record `featuredShareId` on the source owner's replay item
  if (source.screenName && source.screenName !== 'Featured') {
    const ownerIndex = await loadUserReplayIndex(kv, source.screenName);
    const ownerItem = (ownerIndex.items || []).find((i) => i.shareId === sourceShareId);
    if (ownerItem) {
      ownerItem.featuredShareId = featuredId;
      await saveUserReplayIndex(kv, source.screenName, ownerIndex);
    }
    source.featuredShareId = featuredId;
    await kv.put(`share_lookup/${sourceShareId}`, JSON.stringify(source));
  }

  return {
    ok: true,
    featuredId,
    sourceShareId,
    shareUrl: `https://dvr.silphscopepvp.com/watch/${featuredId}?lg=between_lead`,
    item: featuredItem,
  };
}

/**
 * Builds a full 3v3 team matchup string (`User1, User2, User3 vs Opp1, Opp2, Opp3 • N anomalies`)
 * by inspecting the BATTLE_DVR_SUMMARY_HEADER line (and frame trace fallback) in `deepTraceText`
 * so the full user team is always printed, not just the lead Pokémon.
 */
function resolveFullTeamMatchupSummary(metadata, deepTraceText) {
  let rawSummary = String((metadata && metadata.matchupSummary) || '').trim();
  if (!deepTraceText || typeof deepTraceText !== 'string') {
    return rawSummary;
  }
  try {
    const firstNewline = deepTraceText.indexOf('\n');
    const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
    if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
      const headerObj = JSON.parse(firstLine);
      const summary = headerObj && headerObj.battleSummary;
      if (summary && typeof summary === 'object') {
        const userList = Array.isArray(summary.userTeamSpecs)
          ? summary.userTeamSpecs.map((s) => (s && s.species ? String(s.species).trim() : '')).filter(Boolean)
          : [];
        const oppList = Array.isArray(summary.oppTeamSpecs)
          ? summary.oppTeamSpecs.map((s) => (s && s.species ? String(s.species).trim() : '')).filter(Boolean)
          : [];
        const anomalyCount = Number(summary.anomalyCount) || 0;
        if (userList.length > 0 || oppList.length > 0) {
          const userPart = userList.length > 0 ? userList.join(', ') : 'Player';
          const oppPart = oppList.length > 0 ? oppList.join(', ') : 'Opponent';
          const anomSuffix =
            anomalyCount > 0
              ? ` • ${anomalyCount} ${anomalyCount === 1 ? 'anomaly' : 'anomalies'}`
              : '';
          return `${userPart} vs ${oppPart}${anomSuffix}`;
        }
      }
    }
  } catch (_) {
    // Fallback to rawSummary on parse error
  }
  return rawSummary;
}

/**
 * Determines whether a battle DVR upload was explicitly/manually flagged by the user
 * (e.g. 1-Battle REC button, in-battle/post-battle 🚩 Bug Report button, or Replay Menu manual issue report)
 * rather than an automated Always-On DVR recording or unflagged automatic anomaly upload.
 */
function isManuallyFlaggedBattle(metadata, deepTraceText) {
  if (metadata && typeof metadata === 'object') {
    if (
      metadata.manuallyFlagged === true ||
      metadata.manuallyFlagged === 'true' ||
      metadata.isManualFlag === true ||
      metadata.isManualFlag === 'true' ||
      metadata.wasExplicitlyFlagged === true ||
      metadata.wasExplicitlyFlagged === 'true'
    ) {
      return true;
    }

    const userIssueNote = String(metadata.userIssueNote || '').trim();
    if (userIssueNote.length > 0) {
      return true;
    }

    const uploadReason = String(metadata.uploadReason || '').trim().toLowerCase();
    if (
      uploadReason.includes('manual') ||
      uploadReason.includes('bug report') ||
      uploadReason.includes('user flag') ||
      uploadReason.includes('flagged')
    ) {
      return true;
    }
  }

  if (deepTraceText && typeof deepTraceText === 'string') {
    try {
      const firstNewline = deepTraceText.indexOf('\n');
      const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
      if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
        const headerObj = JSON.parse(firstLine);
        if (
          headerObj.manuallyFlagged === true ||
          headerObj.isManualFlag === true ||
          headerObj.wasExplicitlyFlagged === true
        ) {
          return true;
        }
        const hNote = String(headerObj.userIssueNote || '').trim();
        if (hNote.length > 0) return true;
        const hReason = String(headerObj.uploadReason || '').trim().toLowerCase();
        if (
          hReason.includes('manual') ||
          hReason.includes('bug report') ||
          hReason.includes('user flag') ||
          hReason.includes('flagged')
        ) {
          return true;
        }
      }
    } catch (_) {}
  }

  return false;
}

/**
 * Extracts a genuine user-provided issue description from metadata or Line 0 of deep_trace.jsonl,
 * filtering out generic auto-generated placeholder strings when the user did not enter a description.
 */
function extractUserIssueDescription(metadata, deepTraceText) {
  const genericPlaceholders = new Set([
    'post-battle hud flagged bug report',
    'user-submitted dvr issue report from replay menu',
    'user manually flagged this battle for diagnostic review.',
    'post-battle user bug report flag',
    'always-on auto dvr',
  ]);
  let candidate = '';
  if (metadata && typeof metadata === 'object' && metadata.userIssueNote) {
    candidate = String(metadata.userIssueNote).trim();
  }
  if ((!candidate || genericPlaceholders.has(candidate.toLowerCase())) && deepTraceText && typeof deepTraceText === 'string') {
    try {
      const firstNewline = deepTraceText.indexOf('\n');
      const firstLine = (firstNewline >= 0 ? deepTraceText.slice(0, firstNewline) : deepTraceText).trim();
      if (firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) {
        const headerObj = JSON.parse(firstLine);
        if (headerObj && headerObj.userIssueNote) {
          candidate = String(headerObj.userIssueNote).trim();
        }
      }
    } catch (_) {}
  }
  if (!candidate || genericPlaceholders.has(candidate.toLowerCase())) {
    return '';
  }
  return candidate;
}

async function resolveUserPaidTierSummary(kv, screenName) {
  const clean = String(screenName || '').trim();
  if (!clean) {
    return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
  }
  if (!kv) {
    return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
  }
  try {
    const authRec = await loadUserAuthRecord(kv, clean);
    if (isFounderAuthOrLicense(authRec)) {
      return { tier: 'vip', badge: '👑 VIP / Coach Pass (Founder)', key: '', expiresAt: null, maxRollingBattles: 150, hasLicenseRecord: false, isFounder: true };
    }
    let mappedKey =
      (await kv.get(`user_license/${clean}`, { type: 'text' })) ||
      (await kv.get(`user_license/${clean.toLowerCase()}`, { type: 'text' })) ||
      '';
    if (!mappedKey && authRec) {
      mappedKey =
        authRec.boundKey ||
        (authRec.githubUserId ? (await kv.get(`gh_id_license/${authRec.githubUserId}`, { type: 'text' })) : '') ||
        (authRec.githubUsername ? (await kv.get(`gh_license/${String(authRec.githubUsername).toLowerCase()}`, { type: 'text' })) : '') ||
        '';
    }
    if (mappedKey) {
      const lic = await loadLicenseByKey(kv, mappedKey);
      if (lic && lic.revoked) {
        return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: lic.expiresAt || null, maxRollingBattles: 0, hasLicenseRecord: true };
      }
      if (lic && !lic.revoked) {
        const isExpired = Boolean(lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now());
        const rawTier = String(lic.tier || 'supporter').toLowerCase();
        if (rawTier === 'comp' || lic.isComp) {
          if (isExpired) {
            return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: lic.expiresAt || null, maxRollingBattles: 0, hasLicenseRecord: true };
          }
          return {
            tier: 'comp',
            badge: '🎁 Comp DVR Pass (All Metas)',
            key: lic.key || mappedKey,
            expiresAt: lic.expiresAt || null,
            maxRollingBattles: Number(lic.maxRollingBattles ?? TIER_PRESETS.comp.maxRollingBattles),
            hasLicenseRecord: true,
          };
        }
        const effTier = isExpired && rawTier !== 'supporter' && rawTier !== 'base'
          ? 'supporter'
          : rawTier === 'base'
          ? 'supporter'
          : rawTier;
        const badgeMap = {
          vip: '👑 VIP / Coach Pass',
          pro: '🏆 Legend Pro Pass',
          supporter: isExpired ? '🏅 Lifetime Supporter (Alumni)' : '🏅 Lifetime Supporter',
          free: '🆓 Free Tier',
        };
        const effPreset = TIER_PRESETS[effTier] || TIER_PRESETS.free;
        return {
          tier: effTier,
          badge: badgeMap[effTier] || `🏅 ${effTier.toUpperCase()}`,
          key: lic.key || mappedKey,
          expiresAt: lic.expiresAt || null,
          maxRollingBattles: Number(lic.maxRollingBattles ?? effPreset.maxRollingBattles ?? 0),
          hasLicenseRecord: true,
        };
      }
    }
  } catch (_) {}
  return { tier: 'free', badge: '🆓 Free Tier', key: '', expiresAt: null, maxRollingBattles: 0, hasLicenseRecord: false };
}

async function resolveVerifiedSessionTier(kv, vVer) {
  if (!vVer || !vVer.valid) return 'free';
  const vSum = await resolveUserPaidTierSummary(kv, vVer.screenName);
  const sumTier = String((vSum && vSum.tier) || '').toLowerCase();
  if (sumTier && sumTier !== 'free') return sumTier;
  if (vSum && vSum.hasLicenseRecord) return 'free';
  const tokTier = String(vVer.tier || 'free').toLowerCase();
  return tokTier === 'base' ? 'supporter' : (tokTier || 'free');
}


const DEFAULT_WORKER_THEME_ID = 'duel_scope_midnight';

const WORKER_THEME_PRESETS = {
  duel_scope_midnight: {
    id: 'duel_scope_midnight',
    name: 'Duel Scope Midnight Black',
    isLight: false,
    bg: '#050810',
    bgMid: '#070D19',
    card: '#0B1526',
    cardAlt: '#070D19',
    cardRgb: '11, 21, 38',
    border: '#1E293B',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentRgb: '56, 189, 248',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#7DD3FC',
    rose: '#F43F5E',
    text: '#F8FAFC',
    muted: '#94A3B8',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'duel_scope',
  },
  dialga_shiny_midnight: {
    id: 'dialga_shiny_midnight',
    name: 'Shiny Origin Dialga Midnight',
    isLight: false,
    bg: '#050B16',
    bgMid: '#081120',
    card: '#0E1B2E',
    cardAlt: '#081120',
    cardRgb: '14, 27, 46',
    border: '#19304E',
    accent: '#2DD4BF',
    accentHover: '#5EEAD4',
    accentRgb: '45, 212, 191',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#67E8F9',
    rose: '#F43F5E',
    text: '#ECFEFF',
    muted: '#99F6E4',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'dialga',
  },
  umbreon_shiny_oled: {
    id: 'umbreon_shiny_oled',
    name: 'Shiny Umbreon OLED',
    isLight: false,
    bg: '#000000',
    bgMid: '#05080F',
    card: '#0A0F1A',
    cardAlt: '#05080F',
    cardRgb: '10, 15, 26',
    border: '#1B2A41',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentRgb: '56, 189, 248',
    amber: '#FB7185',
    amberHover: '#FDA4AF',
    amberRgb: '251, 113, 133',
    cyan: '#93C5FD',
    rose: '#FB7185',
    text: '#F1F5F9',
    muted: '#93C5FD',
    textDim: '#94A3B8',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'umbreon',
  },
  giratina_distortion: {
    id: 'giratina_distortion',
    name: 'Giratina Distortion Void',
    isLight: false,
    bg: '#09050B',
    bgMid: '#0F0814',
    card: '#160D1C',
    cardAlt: '#0F0814',
    cardRgb: '22, 13, 28',
    border: '#3B1D4A',
    accent: '#FB7185',
    accentHover: '#FDA4AF',
    accentRgb: '251, 113, 133',
    amber: '#FBBF24',
    amberHover: '#FDE047',
    amberRgb: '251, 191, 36',
    cyan: '#D8B4FE',
    rose: '#FB7185',
    text: '#FAF5FF',
    muted: '#D8B4FE',
    textDim: '#C4B5FD',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'giratina',
  },
  shadow_mewtwo_violet: {
    id: 'shadow_mewtwo_violet',
    name: 'Shadow Mewtwo Violet',
    isLight: false,
    bg: '#080510',
    bgMid: '#0C0718',
    card: '#130C24',
    cardAlt: '#0C0718',
    cardRgb: '19, 12, 36',
    border: '#311B5C',
    accent: '#C084FC',
    accentHover: '#D8B4FE',
    accentRgb: '192, 132, 252',
    amber: '#38BDF8',
    amberHover: '#7DD3FC',
    amberRgb: '56, 189, 248',
    cyan: '#38BDF8',
    rose: '#FB7185',
    text: '#F5F3FF',
    muted: '#C4B5FD',
    textDim: '#A78BFA',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'mewtwo',
  },
  rayquaza_emerald_oled: {
    id: 'rayquaza_emerald_oled',
    name: 'Shiny Rayquaza Obsidian',
    isLight: false,
    bg: '#030A07',
    bgMid: '#06110C',
    card: '#0A1A13',
    cardAlt: '#06110C',
    cardRgb: '10, 26, 19',
    border: '#183D2C',
    accent: '#34D399',
    accentHover: '#6EE7B7',
    accentRgb: '52, 211, 153',
    amber: '#FACC15',
    amberHover: '#FDE047',
    amberRgb: '250, 204, 21',
    cyan: '#6EE7B7',
    rose: '#FB7185',
    text: '#ECFDF5',
    muted: '#A7F3D0',
    textDim: '#6EE7B7',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'rayquaza',
  },
  mimikyu_twilight: {
    id: 'mimikyu_twilight',
    name: 'Mimikyu Twilight',
    isLight: false,
    bg: '#0B0908',
    bgMid: '#110E0C',
    card: '#181411',
    cardAlt: '#110E0C',
    cardRgb: '24, 20, 17',
    border: '#3B3126',
    accent: '#FDE047',
    accentHover: '#FEF08A',
    accentRgb: '253, 224, 71',
    amber: '#A78BFA',
    amberHover: '#C4B5FD',
    amberRgb: '167, 139, 250',
    cyan: '#C4B5FD',
    rose: '#FB7185',
    text: '#FEFCE8',
    muted: '#D6CFC4',
    textDim: '#A8A29E',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'mimikyu',
  },
  instinct_dark: {
    id: 'instinct_dark',
    name: 'Team Instinct Storm',
    isLight: false,
    bg: '#0F0D06',
    bgMid: '#120F06',
    card: '#1A1609',
    cardAlt: '#120F06',
    cardRgb: '26, 22, 9',
    border: '#3D3210',
    accent: '#FACC15',
    accentHover: '#FDE047',
    accentRgb: '250, 204, 21',
    amber: '#38BDF8',
    amberHover: '#7DD3FC',
    amberRgb: '56, 189, 248',
    cyan: '#38BDF8',
    rose: '#FB7185',
    text: '#FEFCE8',
    muted: '#FDE047',
    textDim: '#D6C374',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'instinct',
  },
  valor_dark: {
    id: 'valor_dark',
    name: 'Team Valor Inferno',
    isLight: false,
    bg: '#160709',
    bgMid: '#1B080C',
    card: '#240C10',
    cardAlt: '#1B080C',
    cardRgb: '36, 12, 16',
    border: '#4C111B',
    accent: '#FB7185',
    accentHover: '#FDA4AF',
    accentRgb: '251, 113, 133',
    amber: '#FBBF24',
    amberHover: '#FDE047',
    amberRgb: '251, 191, 36',
    cyan: '#FBBF24',
    rose: '#FB7185',
    text: '#FEF2F2',
    muted: '#FCA5A5',
    textDim: '#E2A0A0',
    ctaText: '#050810',
    cta2Text: '#050810',
    wmAlpha: 0.20,
    emblem: 'valor',
  },
  mystic_light: {
    id: 'mystic_light',
    name: 'Team Mystic Glacier',
    isLight: true,
    bg: '#F0F7FF',
    bgMid: '#E0F2FE',
    card: '#FFFFFF',
    cardAlt: '#E0F2FE',
    cardRgb: '255, 255, 255',
    border: '#7DD3FC',
    accent: '#0369A1',
    accentHover: '#0284C7',
    accentRgb: '3, 105, 161',
    amber: '#6D28D9',
    amberHover: '#7C3AED',
    amberRgb: '109, 40, 217',
    cyan: '#0369A1',
    rose: '#BE123C',
    text: '#0F172A',
    muted: '#334155',
    textDim: '#475569',
    ctaText: '#FFFFFF',
    cta2Text: '#FFFFFF',
    wmAlpha: 0.16,
    emblem: 'mystic',
  },
  sylveon_pink: {
    id: 'sylveon_pink',
    name: 'Sylveon Fairy Ribbon',
    isLight: true,
    bg: '#FFF0F6',
    bgMid: '#FCE7F3',
    card: '#FFFFFF',
    cardAlt: '#FCE7F3',
    cardRgb: '255, 255, 255',
    border: '#F472B6',
    accent: '#BE185D',
    accentHover: '#9D174D',
    accentRgb: '190, 24, 93',
    amber: '#0369A1',
    amberHover: '#0284C7',
    amberRgb: '3, 105, 161',
    cyan: '#0369A1',
    rose: '#BE123C',
    text: '#3B0724',
    muted: '#701A45',
    textDim: '#701A45',
    ctaText: '#FFFFFF',
    cta2Text: '#FFFFFF',
    wmAlpha: 0.16,
    emblem: 'sylveon',
  },
};

function normalizeWorkerThemeId(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean === 'amoled_cyan' || clean === 'amoled_matrix' || clean === 'slate') {
    return DEFAULT_WORKER_THEME_ID;
  }
  if (clean === 'instinct_light') return 'instinct_dark';
  if (clean === 'valor_light') return 'valor_dark';
  if (clean === 'mystic_dark') return 'mystic_light';
  if (clean === 'sylveon_light') return 'sylveon_pink';
  return WORKER_THEME_PRESETS[clean] ? clean : DEFAULT_WORKER_THEME_ID;
}

function renderWorkerWatermarkSvg(themeId, className = 'theme-watermark-svg') {
  const t = WORKER_THEME_PRESETS[normalizeWorkerThemeId(themeId)] || WORKER_THEME_PRESETS[DEFAULT_WORKER_THEME_ID];
  const reticle =
    '<circle cx="120" cy="120" r="108" fill="' + t.accent + '" fill-opacity="0.06" stroke="' + t.accent + '" stroke-opacity="0.34" stroke-width="1.4" stroke-dasharray="5 5"/>' +
    '<circle cx="120" cy="120" r="78" fill="none" stroke="' + t.amber + '" stroke-opacity="0.22" stroke-width="1.1" stroke-dasharray="3 6"/>' +
    '<path fill="none" stroke="' + t.accent + '" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M14,38 L14,14 L38,14 M202,14 L226,14 L226,38 M14,202 L14,226 L38,226 M202,226 L226,226 L226,202"/>' +
    '<path stroke="' + t.amber + '" stroke-opacity="0.35" stroke-width="1.6" stroke-linecap="round" d="M120,4 L120,16 M120,224 L120,236 M4,120 L16,120 M224,120 L236,120"/>';

  if (t.emblem === 'duel_scope') {
    return '<svg viewBox="0 0 240 240" class="' + className + '">' +
      '<defs>' +
      '<linearGradient id="wkWmL" x1="25" y1="83" x2="38" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient>' +
      '<linearGradient id="wkWmR" x1="70" y1="21" x2="78" y2="81" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FACC15"/><stop offset="55%" stop-color="#F97316"/><stop offset="100%" stop-color="#EF4444"/></linearGradient>' +
      '</defs>' +
      reticle +
      '<circle cx="120" cy="120" r="93" fill="none" stroke="#38BDF8" stroke-opacity="0.24" stroke-width="1.2" stroke-dasharray="4 4"/>' +
      '<g transform="translate(120,27)"><circle r="11.5" fill="#050B16" fill-opacity="0.85" stroke="#2DD4BF" stroke-width="1.2"/><polygon points="0,-7 6,0 0,7 -6,0" fill="#2DD4BF" stroke="#FACC15" stroke-width="1.2"/></g>' +
      '<g transform="translate(174.7,44.8)"><circle r="11.5" fill="#000000" fill-opacity="0.85" stroke="#38BDF8" stroke-width="1.2"/><circle r="5.5" fill="none" stroke="#38BDF8" stroke-width="2.1"/><circle r="1.8" fill="#FB7185"/></g>' +
      '<g transform="translate(208.4,91.3)"><circle r="11.5" fill="#09050B" fill-opacity="0.85" stroke="#FB7185" stroke-width="1.2"/><path d="M-6,-4 L0,-1 L6,-4 L4,5 L0,2 L-4,5 Z" fill="#FB7185"/><polygon points="0,-6 2.5,-2 0,2 -2.5,-2" fill="#FBBF24"/></g>' +
      '<g transform="translate(208.4,148.7)"><circle r="11.5" fill="#080510" fill-opacity="0.85" stroke="#C084FC" stroke-width="1.2"/><path d="M-5,4 C-6,-4 0,-7 0,-7 C0,-7 6,-4 5,4" fill="none" stroke="#C084FC" stroke-width="2.2"/><circle cx="0" cy="0" r="2.6" fill="#38BDF8"/></g>' +
      '<g transform="translate(174.7,195.2)"><circle r="11.5" fill="#030A07" fill-opacity="0.85" stroke="#34D399" stroke-width="1.2"/><polygon points="0,-6.5 6.5,5.5 -6.5,5.5" fill="none" stroke="#34D399" stroke-width="2" stroke-linejoin="round"/><circle cx="0" cy="1.5" r="2" fill="#FACC15"/></g>' +
      '<g transform="translate(120,213)"><circle r="11.5" fill="#0B0908" fill-opacity="0.85" stroke="#FDE047" stroke-width="1.2"/><path d="M-4,-1 L-6,-7 L-1,-3 L1,-3 L6,-7 L4,-1 L5,6 L-5,6 Z" fill="#FDE047"/><circle cx="-2" cy="1.5" r="1" fill="#0B0908"/><circle cx="2" cy="1.5" r="1" fill="#0B0908"/></g>' +
      '<g transform="translate(65.3,195.2)"><circle r="11.5" fill="#0F0D06" fill-opacity="0.85" stroke="#FACC15" stroke-width="1.2"/><polygon points="1,-7 -4,1 0,1 -1,7 4,-1 0,-1" fill="#FACC15"/></g>' +
      '<g transform="translate(31.6,148.7)"><circle r="11.5" fill="#160709" fill-opacity="0.85" stroke="#FB7185" stroke-width="1.2"/><path d="M0,-7 C4,-3 5,2 0,7 C-5,2 -4,-3 0,-7 Z" fill="#FB7185"/><circle cx="0" cy="2" r="2" fill="#FBBF24"/></g>' +
      '<g transform="translate(31.6,91.3)"><circle r="11.5" fill="#060D1A" fill-opacity="0.85" stroke="#38BDF8" stroke-width="1.2"/><polygon points="0,-6.5 5.5,-3 5.5,3 0,6.5 -5.5,3 -5.5,-3" fill="none" stroke="#38BDF8" stroke-width="2"/><circle cx="0" cy="0" r="2.2" fill="#6D28D9"/></g>' +
      '<g transform="translate(65.3,44.8)"><circle r="11.5" fill="#1B0B16" fill-opacity="0.85" stroke="#F472B6" stroke-width="1.2"/><path d="M0,0 L-6,-4 L-6,4 Z M0,0 L6,-4 L6,4 Z" fill="#EC4899"/><circle cx="0" cy="0" r="2.2" fill="#38BDF8"/></g>' +
      '<g transform="translate(55,55) scale(1.2037)">' +
      '<circle cx="54" cy="54" r="36" fill="#0B1526" stroke="#1E293B" stroke-width="2"/>' +
      '<path d="M33,83.3 A36,36 0 0,1 38,21.8" fill="none" stroke="url(#wkWmL)" stroke-width="6.2" stroke-linecap="round"/>' +
      '<path d="M70,21.8 A36,36 0 0,1 77.5,81" fill="none" stroke="url(#wkWmR)" stroke-width="6.2" stroke-linecap="round"/>' +
      '<path d="M47,14 L61,25 M61,14 L47,25" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="54" cy="19.5" r="1.6" fill="#FEF08A"/><circle cx="40.5" cy="19.5" r="2.6" fill="#38BDF8"/><circle cx="67.5" cy="19.5" r="2.6" fill="#EF4444"/>' +
      '<rect x="37.6" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="49.4" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="61.2" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/>' +
      '<rect x="37.6" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#22C55E"/><rect x="49.4" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/><rect x="61.2" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444"/>' +
      '<rect x="37.6" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#38BDF8"/><rect x="49.4" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569"/><rect x="61.2" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569"/>' +
      '<path d="M54,85 L58.5,87.5 L58.5,91.5 L54,94.5 L49.5,91.5 L49.5,87.5 Z" fill="#0E2038" stroke="#38BDF8" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="76.5" cy="80.5" r="6.6" fill="#DC2626" stroke="#FCA5A5" stroke-width="1.8"/><circle cx="76.5" cy="80.5" r="2.2" fill="#FFFFFF"/>' +
      '</g></svg>';
  }

  let inner = '';
  if (t.emblem === 'dialga') {
    inner = '<path fill="none" stroke="#2DD4BF" stroke-width="8" d="M120,10 L196,42 L228,120 L196,198 L120,230 L44,198 L12,120 L44,42 Z"/>' +
      '<path fill="none" stroke="#FACC15" stroke-width="10" d="M120,44 L178,76 L178,164 L120,196 L62,164 L62,76 Z"/>' +
      '<path fill="#FACC15" d="M62,76 L22,52 L48,92 Z M178,76 L218,52 L192,92 Z M56,120 L14,120 L56,132 Z M184,120 L226,120 L184,132 Z M62,164 L26,188 L54,148 Z M178,164 L214,188 L186,148 Z"/>' +
      '<path fill="#14B8A6" stroke="#67E8F9" stroke-width="5" d="M120,14 L138,48 L156,32 L144,76 L186,98 L152,134 L168,188 L142,174 L120,224 L98,174 L72,188 L88,134 L54,98 L96,76 L84,32 L102,48 Z"/>' +
      '<path fill="#081224" stroke="#FACC15" stroke-width="8" d="M120,84 L152,120 L120,156 L88,120 Z"/>' +
      '<path fill="#67E8F9" d="M120,96 L140,120 L120,144 L100,120 Z"/>';
  } else if (t.emblem === 'umbreon') {
    inner = '<circle cx="120" cy="120" r="88" fill="#05080F" stroke="#38BDF8" stroke-width="14"/>' +
      '<circle cx="120" cy="120" r="56" fill="none" stroke="#38BDF8" stroke-width="9" stroke-dasharray="34 15"/>' +
      '<path fill="#FB7185" d="M74,116 Q96,102 114,118 Q94,132 74,116 Z M166,116 Q144,102 126,118 Q146,132 166,116 Z"/>' +
      '<circle cx="120" cy="60" r="15" fill="none" stroke="#38BDF8" stroke-width="8"/>';
  } else if (t.emblem === 'giratina') {
    inner = '<path fill="#160D1C" stroke="#FB7185" stroke-width="10" d="M120,18 L188,62 L176,164 L120,222 L64,164 L52,62 Z"/>' +
      '<path fill="#FB7185" d="M24,48 L88,92 L72,136 L14,106 Z M216,48 L152,92 L168,136 L226,106 Z"/>' +
      '<path fill="none" stroke="#FBBF24" stroke-width="10" d="M76,78 Q120,44 164,78 M82,126 Q120,104 158,126 M92,172 Q120,154 148,172"/>' +
      '<polygon points="120,66 138,94 120,122 102,94" fill="#FBBF24"/>';
  } else if (t.emblem === 'mewtwo') {
    inner = '<path fill="none" stroke="#C084FC" stroke-width="13" d="M46,158 C34,104 68,46 120,34 C172,46 206,104 194,158 C184,196 146,216 120,216 C94,216 56,196 46,158 Z"/>' +
      '<path fill="#A855F7" d="M120,44 L152,86 L136,154 L120,192 L104,154 L88,86 Z"/>' +
      '<circle cx="120" cy="112" r="24" fill="#38BDF8" stroke="#F5F3FF" stroke-width="6"/>';
  } else if (t.emblem === 'rayquaza') {
    inner = '<polygon points="120,16 218,186 22,186" fill="#0A1A13" stroke="#34D399" stroke-width="12" stroke-linejoin="round"/>' +
      '<polygon points="120,56 178,160 62,160" fill="none" stroke="#FACC15" stroke-width="9" stroke-linejoin="round"/>' +
      '<circle cx="120" cy="128" r="20" fill="#34D399"/>';
  } else if (t.emblem === 'mimikyu') {
    inner = '<path fill="#181411" stroke="#FDE047" stroke-width="10" d="M84,82 L46,26 L98,58 L142,58 L194,26 L156,82 L174,178 L120,206 L66,178 Z"/>' +
      '<path fill="none" stroke="#A78BFA" stroke-width="11" stroke-linecap="round" d="M86,112 L104,130 M104,112 L86,130 M136,112 L154,130 M154,112 L136,130"/>' +
      '<path fill="none" stroke="#FDE047" stroke-width="9" stroke-linecap="round" d="M90,156 L105,146 L120,158 L135,146 L150,156"/>';
  } else if (t.emblem === 'instinct') {
    inner = '<path fill="#FACC15" d="M120,8 L224,120 L120,232 L16,120 Z M120,28 L36,120 L120,212 L204,120 Z"/>' +
      '<path fill="#F59E0B" d="M120,40 L134,76 L172,50 L154,92 L210,70 L170,114 L222,110 L168,140 L200,164 L148,154 L164,194 L128,166 L120,216 L112,166 L76,194 L92,154 L40,164 L72,140 L18,110 L70,114 L30,70 L86,92 L68,50 L106,76 Z"/>';
  } else if (t.emblem === 'mystic') {
    inner = '<path fill="#0369A1" d="M120,10 L208,58 L208,162 L120,230 L32,162 L32,58 Z M120,28 L48,68 L48,154 L120,212 L192,154 L192,68 Z"/>' +
      '<path fill="#38BDF8" d="M120,52 L136,80 L196,60 L166,112 L206,122 L154,144 L170,178 L132,160 L120,224 L108,160 L70,178 L86,144 L34,122 L74,112 L44,60 L104,80 Z"/>';
  } else if (t.emblem === 'valor') {
    inner = '<path fill="#FB7185" d="M120,12 C168,46 212,92 212,144 C212,190 172,226 120,232 C68,226 28,190 28,144 C28,92 72,46 120,12 Z M120,34 C82,62 48,100 48,144 C48,180 78,208 120,214 C162,208 192,180 192,144 C192,100 158,62 120,34 Z"/>' +
      '<path fill="#FBBF24" d="M120,40 L134,68 L158,50 L148,86 L200,64 L172,108 L208,102 L168,136 L194,158 L148,154 L162,190 L128,170 L120,216 L112,170 L78,190 L92,154 L46,158 L72,136 L32,102 L68,108 L40,64 L92,86 L82,50 L106,68 Z"/>';
  } else if (t.emblem === 'sylveon') {
    inner = '<path fill="#0369A1" d="M96,126 C74,156 44,178 22,202 L44,210 C68,188 92,164 110,138 Z M144,126 C166,156 196,178 218,202 L196,210 C172,188 148,164 130,138 Z"/>' +
      '<path fill="#F472B6" d="M112,106 C80,66 34,60 22,90 C10,120 44,154 112,126 Z M128,106 C160,66 206,60 218,90 C230,120 196,154 128,126 Z"/>' +
      '<circle cx="120" cy="118" r="26" fill="#BE185D" stroke="#FFF0F6" stroke-width="8"/>' +
      '<path fill="#0369A1" d="M120,22 L128,44 L150,52 L128,60 L120,82 L112,60 L90,52 L112,44 Z"/>';
  }

  return '<svg viewBox="0 0 240 240" class="' + className + '">' + reticle + '<g transform="translate(30,30) scale(0.75)">' + inner + '</g></svg>';
}

function buildWorkerWatermarkSvgMap() {
  const out = {};
  for (const k of Object.keys(WORKER_THEME_PRESETS)) {
    out[k] = renderWorkerWatermarkSvg(k, 'theme-watermark-svg');
  }
  return out;
}

function renderWatchSetReelPage(origin, setInfo) {
  const setShareId = escapeHtml(setInfo.setShareId || '');
  const trainerDisplay = escapeHtml(setInfo.screenName || 'Trainer');
  const leagueDisplay = escapeHtml(cleanDvrLeagueName(setInfo.league || 'Great League'));
  const rep = setInfo.setAudit || {};
  const battles = Array.isArray(setInfo.battles) ? setInfo.battles : [];
  const recordLabel = escapeHtml(String(rep.recordLabel || (battles.length + ' Battles')));
  const setGrade = escapeHtml(String(rep.setGrade || 'A'));
  const setScore = typeof rep.setScore === 'number' ? Math.round(rep.setScore) : null;
  const timingGrade = escapeHtml(String(rep.timingGrade || 'N/A'));
  const headline = escapeHtml(String(rep.coachingHeadline || 'Automated 5-Battle Set Coach Audit'));
  const bullets = Array.isArray(rep.coachingBullets) ? rep.coachingBullets.slice(0, 4) : [];
  const topMoments = Array.isArray(rep.topMoments) ? rep.topMoments.slice(0, 5) : [];
  const causalCauses = Array.isArray(rep.causalRootCauses) ? rep.causalRootCauses.slice(0, 4) : [];
  const lossBreakdowns = Array.isArray(rep.lossBreakdowns) ? rep.lossBreakdowns.slice(0, 5) : [];
  const simDepth = Math.max(2, Math.min(4, Math.round(Number(rep.simDepth) || 2)));
  const trueOppSwapsCount = Number(rep.trueOppSwapsCount || 0);
  const counterSwapCount = Number(rep.counterSwapCount || 0);
  const chipPivotCount = Number(rep.chipPivotCount || 0);
  const stayedInCount = Number(rep.stayedInCount || 0);
  const avgSwapReact = typeof rep.avgSwapReactionSec === 'number' ? rep.avgSwapReactionSec : null;
  const avgSwapLock = typeof rep.avgSwapPostLockTurns === 'number' ? rep.avgSwapPostLockTurns : null;
  const swapPillParts = [];
  if (counterSwapCount > 0) {
    const lockRounded = avgSwapLock !== null ? (Math.abs(avgSwapLock - Math.round(avgSwapLock)) < 0.05 ? String(Math.round(avgSwapLock)) : avgSwapLock.toFixed(1)) : '0';
    swapPillParts.push(`${counterSwapCount}Sw(+${lockRounded}T)`);
  }
  if (chipPivotCount > 0) swapPillParts.push(`${chipPivotCount}Ch`);
  if (stayedInCount > 0) swapPillParts.push(`${stayedInCount}St`);
  const compactSwapPill = swapPillParts.length > 0 ? `⚡ ${swapPillParts.join(' · ')}` : '';
  const shareUrl = `${origin}/watch/set/${encodeURIComponent(setInfo.setShareId || '')}`;
  const pageTitle = `SilphScope Set Coach Reel • ${trainerDisplay} • ${leagueDisplay} (${recordLabel})`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${pageTitle}</title>
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${headline}" />
  <meta name="theme-color" content="#050810" />
  <style>
    :root {
      --bg: #050810;
      --card: #0b1526;
      --card-alt: #0f172a;
      --border: #1e293b;
      --accent: #38bdf8;
      --amber: #facc15;
      --emerald: #34d399;
      --rose: #fb7185;
      --text: #f8fafc;
      --muted: #94a3b8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: radial-gradient(circle at 15% 10%, rgba(56,189,248,0.12) 0%, transparent 45%), #050810;
      color: var(--text);
      padding: 14px;
    }
    .wm-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.16;
      z-index: 0;
    }
    .theme-watermark-svg { width: 500px; height: 500px; max-width: 90vw; max-height: 90vh; }
    .reel-shell {
      position: relative;
      z-index: 1;
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .scorecard {
      background: rgba(11, 21, 38, 0.92);
      border: 1px solid rgba(250, 204, 21, 0.35);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }
    .sc-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .pill {
      padding: 3px 9px;
      border-radius: 7px;
      font-size: 11.5px;
      font-weight: 800;
      border: 1px solid rgba(56, 189, 248, 0.35);
      background: rgba(15, 23, 42, 0.85);
    }
    .pill-amber { border-color: rgba(250, 204, 21, 0.45); background: rgba(250, 204, 21, 0.14); color: #fde68a; }
    .pill-emerald { border-color: rgba(52, 211, 153, 0.45); background: rgba(16, 185, 129, 0.15); color: #a7f3d0; }
    .pill-rose { border-color: rgba(251, 113, 133, 0.45); background: rgba(244, 63, 94, 0.15); color: #fecdd3; }
    .btn {
      cursor: pointer;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(56, 189, 248, 0.5);
      background: rgba(14, 116, 144, 0.28);
      color: #bae6fd;
      font-size: 11.5px;
      font-weight: 800;
    }
    .btn:hover { background: rgba(56, 189, 248, 0.32); color: #fff; }
    .bullets { margin: 0; padding-left: 18px; color: #cbd5e1; font-size: 12px; line-height: 1.5; }
    .tabs-bar, .moments-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .tab-btn {
      cursor: pointer;
      padding: 6px 11px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 800;
    }
    .tab-btn.active { border-color: var(--accent); background: rgba(56, 189, 248, 0.22); color: #fff; }
    .moment-chip {
      cursor: pointer;
      padding: 4px 9px;
      border-radius: 7px;
      border: 1px solid rgba(250, 204, 21, 0.4);
      background: rgba(15, 23, 42, 0.9);
      color: #fde68a;
      font-size: 11px;
      font-weight: 700;
    }
    .moment-chip:hover { border-color: var(--amber); background: rgba(250, 204, 21, 0.16); }
    .set-wp-card {
      background: rgba(2, 6, 23, 0.85);
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .set-wp-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 10px;
      color: #cbd5e1;
    }
    .set-wp-svg-wrap svg { width: 100%; height: 56px; display: block; }
    .stage-card {
      background: rgba(11, 21, 38, 0.92);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
      min-height: 540px;
      display: flex;
      flex-direction: column;
    }
    #set-reel-iframe {
      width: 100%;
      height: 76vh;
      min-height: 540px;
      border: none;
      background: #020617;
    }
    .non-dvr-panel {
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .inf-row {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: rgba(15, 23, 42, 0.85);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="wm-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="reel-shell">
    <div class="scorecard">
      <div class="sc-top">
        <div class="badges">
          <span class="pill pill-amber">🎓 Set Reel • @${trainerDisplay}</span>
          <span class="pill">${leagueDisplay} (${recordLabel})</span>
          <span class="pill pill-emerald">Set Grade ${setGrade}${setScore !== null ? ` (${setScore})` : ''} • Timing ${timingGrade} (${Math.round(Number(rep.timingAccuracyPct) || 0)}% Opt / -${Math.round(Number(rep.totalAvoidableTurnsLeaked) || 0)}T)</span>
          <span class="pill">🧠 D${simDepth} Sim</span>
          ${compactSwapPill ? `<span class="pill" title="Sw = instant counter (+post-lock turns) · Ch = chip/charge pivot · St = stayed in">${compactSwapPill}</span>` : ''}
          ${Number(rep.estimatedWinsSwungByLeaks) > 0 ? `<span class="pill pill-rose">🔥 ${Number(rep.estimatedWinsSwungByLeaks)} Flip-Eligible Loss</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn" id="btn-copy-set-link">🔗 Copy Set Link</button>
          <a class="btn" style="text-decoration:none" href="/vault?user=${encodeURIComponent(setInfo.screenName || '')}">☁️ Vault</a>
        </div>
      </div>
      ${rep.setDeltaSummary ? `<div style="font-size:11.5px;font-weight:700;color:#7dd3fc">${escapeHtml(String(rep.setDeltaSummary))}</div>` : ''}
      <div style="font-size:14px;font-weight:800;color:#fff">${headline}</div>
      <ul class="bullets">
        ${bullets.map((b) => `<li>${escapeHtml(String(b || ''))}</li>`).join('')}
      </ul>
      ${rep.nextSetCue ? `<div style="padding:5px 9px;border-radius:7px;background:rgba(23,37,84,0.75);border:1px solid rgba(250,204,21,0.35);color:#fde68a;font-size:11.5px;font-weight:700">${escapeHtml(String(rep.nextSetCue))}</div>` : ''}
      ${causalCauses.length > 0 ? `<div style="padding:7px 10px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.28);display:flex;flex-direction:column;gap:4px"><div style="font-size:10px;font-weight:900;color:#7dd3fc;text-transform:uppercase">🔍 Causal Root-Cause Breakdown</div>${causalCauses.map((rc) => `<div style="border-left:2px solid rgba(251,191,36,0.55);padding-left:7px;font-size:11px;color:#e2e8f0"><div style="display:flex;justify-content:space-between;gap:8px;font-weight:800"><span>${escapeHtml(String(rc.label || ''))}</span><span style="font-family:monospace;color:#fcd34d">${Number(rc.count || 0)}× (${Number(rc.lossCount || 0)}L · -${Number(rc.avgDeltaPct || 0)}% avg)</span></div><div style="font-size:10.5px;color:#94a3b8">↳ ${escapeHtml(String(rc.topLesson || ''))}</div></div>`).join('')}</div>` : ''}
      ${topMoments.length > 0 ? `
      <div class="moments-bar">
        <span style="font-size:10.5px;font-weight:800;color:#94a3b8;text-transform:uppercase">Top Moments:</span>
        ${topMoments.map((m, idx) => {
          const bNum = Number(m.battleIndexInSet) || (idx + 1);
          const isL = String(m.result || '').toUpperCase() === 'LOSS' ? ' Loss' : '';
          const tSecRound = Math.round(Number(m.tSec) || 0);
          const mPct = Math.round((m.verdict === 'SOUND_EV_PUNISH' ? Number(m.deltaHind || 0) : Number(m.deltaFog || 0)) * 100);
          const uMon = String(m.userPokemonName || '').trim();
          const mvName = String(m.moveName || '').trim();
          let chipText = '';
          if (Number(m.deltaFog) < 0 && m.kind === 'SHIELD' && uMon) {
            const hpTag = m.userHpBeforePct != null ? ` (${Math.round(Number(m.userHpBeforePct))}% HP)` : '';
            chipText = `🟠 #${bNum}${isL}: ${uMon}${hpTag} over-shielded ${mvName || 'Charged Move'} @${tSecRound}s (${mPct}%)`;
          } else if (Number(m.deltaFog) < 0 && m.kind === 'NO_SHIELD' && uMon) {
            const shTag = m.userShieldsBefore != null ? ` (${Math.round(Number(m.userShieldsBefore))}S)` : '';
            chipText = `🔴 #${bNum}${isL}: ${uMon}${shTag} didn't shield ${mvName || 'Charged Move'} @${tSecRound}s (${mPct}%)`;
          } else {
            const mAction = formatWorkerInflectionShortAction(m.kind, m.verdict, m.headline, m.deltaFog);
            chipText = `#${bNum} vs ${String(m.opponentLead || 'Opp')} @${tSecRound}s • ${mAction} (${mPct >= 0 ? '+' : ''}${mPct}%)`;
          }
          const chipStyle = m.verdict === 'SOUND_EV_PUNISH'
            ? ''
            : Number(m.deltaFog) < 0
              ? 'border-color:rgba(244,63,94,0.55);background:rgba(136,19,55,0.45);color:#fecdd3;'
              : 'border-color:rgba(52,211,153,0.55);background:rgba(6,78,59,0.45);color:#a7f3d0;';
          return `<button type="button" class="moment-chip" style="${chipStyle}" data-moment-idx="${idx}">${escapeHtml(chipText)}</button>`;
        }).join('')}
      </div>` : ''}
      ${lossBreakdowns.length > 0 ? `
      <div style="padding:8px 10px;border-radius:9px;background:rgba(15,23,42,0.85);border:1px solid rgba(251,113,133,0.3);display:flex;flex-direction:column;gap:6px">
        <div style="font-size:10px;font-weight:900;color:#fda4af;text-transform:uppercase">📉 Loss Breakdown (Ranked by Winnability)</div>
        ${lossBreakdowns.map((lb) => {
          const bIdx = Math.max(0, (Number(lb.battleIndexInSet) || 1) - 1);
          const seekT = lb.jumpTSec != null ? Math.max(0, Number(lb.jumpTSec) - 3) : 0;
          const jumpLabel = lb.jumpTSec != null ? ('▶ Jump @' + Math.round(Number(lb.jumpTSec)) + 's') : '▶ Open';
          return `<div style="padding:7px 9px;border-radius:7px;background:rgba(2,6,23,0.8);border:1px solid #1e293b;display:flex;flex-direction:column;gap:3px;font-size:11px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span style="font-weight:800;color:#f8fafc">#${Number(lb.battleIndexInSet || 1)} vs ${escapeHtml(String(lb.opponentTeamLabel || 'Opponent'))} · <span style="color:#fde68a">${escapeHtml(String(lb.matchupBadge || ''))}</span> · Score ${Math.round(Number(lb.battleScore || 0))}</span>
              <button type="button" class="moment-chip" data-loss-bidx="${bIdx}" data-loss-seek="${seekT}">${escapeHtml(jumpLabel)}</button>
            </div>
            <div style="color:#e2e8f0;font-weight:600">${escapeHtml(String(lb.primaryMistakeLine || ''))}</div>
            <div style="color:#6ee7b7;font-size:10.5px">↳ ${escapeHtml(String(lb.coachPickLine || ''))}</div>
            ${lb.secondaryNote ? `<div style="color:#94a3b8;font-size:10px">${escapeHtml(String(lb.secondaryNote))}</div>` : ''}
          </div>`;
        }).join('')}
      </div>` : ''}
    </div>

    <div class="tabs-bar" id="set-battle-tabs"></div>
    <div class="stage-card" id="set-stage-card"></div>
  </div>

  <script>
    const SET_SHARE_ID = ${safeJsonForScript(setShareId)};
    const SET_SHARE_URL = ${safeJsonForScript(shareUrl)};
    const SET_LEAGUE = ${safeJsonForScript(cleanDvrLeagueName(setInfo.league || 'GREAT LEAGUE'))};
    const SET_BATTLES = ${safeJsonForScript(battles)};
    const SET_TOP_MOMENTS = ${safeJsonForScript(topMoments)};
    let activeBattleIdx = 0;

    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch) {
        return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;';
      });
    }
    ${CLIENT_WINPROB_HELPERS_JS}

    function encodeSimParam(payload) {
      const jsonStr = JSON.stringify(payload);
      const bytes = new TextEncoder().encode(jsonStr);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).split('+').join('-').split('/').join('_').replace(/=+$/, '');
    }

    function selectBattle(idx, seekSec) {
      if (!SET_BATTLES.length) return;
      activeBattleIdx = Math.max(0, Math.min(SET_BATTLES.length - 1, idx));
      renderTabs();
      renderStage(seekSec);
    }

    function renderTabs() {
      const row = document.getElementById('set-battle-tabs');
      if (!row) return;
      row.innerHTML = '';
      SET_BATTLES.forEach(function(b, idx) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tab-btn' + (idx === activeBattleIdx ? ' active' : '');
        const opp1 = (Array.isArray(b.opponents) && b.opponents[0]) || 'Opp';
        const dvrTag = b.shareId ? ' 🎥' : '';
        btn.textContent = '#' + (idx + 1) + ' ' + (b.result === 'WIN' ? '🏆 W' : '💀 L') + ' vs ' + opp1 + dvrTag;
        btn.onclick = function() { selectBattle(idx, 0); };
        row.appendChild(btn);
      });
    }

    function renderStage(seekSec) {
      const stage = document.getElementById('set-stage-card');
      if (!stage) return;
      const b = SET_BATTLES[activeBattleIdx];
      if (!b) {
        stage.innerHTML = '<div class="non-dvr-panel">No battles found in this set reel.</div>';
        return;
      }
      if (b.shareId) {
        const tQ = seekSec && Number(seekSec) > 0 ? ('&t=' + Math.max(0, Number(seekSec)).toFixed(1)) : '';
        const iframeSrc = '/watch/' + encodeURIComponent(b.shareId) + '?embed=1' + tQ;
        stage.innerHTML = '<iframe id="set-reel-iframe" title="Battle Replay"></iframe>';
        const fr = document.getElementById('set-reel-iframe');
        if (fr) fr.src = iframeSrc;
        return;
      }
      const audit = b.coachAudit || {};
      const infs = Array.isArray(audit.inflections) ? audit.inflections : [];
      const curve = Array.isArray(audit.winProbCurve) ? audit.winProbCurve : [];
      const mt = audit.moveTiming || {};
      const myTxt = Array.isArray(b.userPokemon) && b.userPokemon.length ? b.userPokemon.join(' / ') : 'User Team';
      const oppTxt = Array.isArray(b.opponents) && b.opponents.length ? b.opponents.join(' / ') : 'Opponents';
      let html = '<div class="non-dvr-panel">';
      html += '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
      html += '<div><div style="font-size:15px;font-weight:900">' + esc(b.result || 'BATTLE') + ' • ' + esc(myTxt) + ' vs ' + esc(oppTxt) + '</div>';
      html += '<div style="font-size:11.5px;color:#94a3b8;margin-top:2px">Non-DVR Telemetry Battle Log • Move Timing: ' + esc(mt.grade || 'N/A') + ' (' + (Number(mt.optimalOrTacticalPct) || 0) + '% Optimal)</div></div>';
      html += '</div>';
      if (curve.length >= 2) {
        const setMaxT = Math.max(10, Number((curve[curve.length - 1] && curve[curve.length - 1].tSec) || 90));
        html += '<div class="set-wp-card">';
        const hasBlindSet = curve.some(function(pt) { return typeof pt.wBlind === 'number'; });
        html += '<div class="set-wp-legend">' +
          '<span><strong>📈 FoW Win %:</strong> <span style="color:#34d399">● &gt;55%</span> · <span style="color:#38bdf8">● 45–55%</span> · <span style="color:#fb7185">● &lt;45%</span>' + (hasBlindSet ? ' · <span style="color:#94a3b8;font-weight:700">┈┈ Blind</span>' : '') + ' · <span style="color:#d8b4fe;font-weight:800">┈┈ Hindsight</span></span>' +
          '<span><span style="color:#34d399">● Good</span> <span style="color:#f43f5e">● Leak</span> <span style="color:#facc15">● RNG</span></span>' +
          '</div>';
        html += '<div class="set-wp-svg-wrap">' + buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc) + '</div>';
        html += '</div>';
      }
      if (infs.length === 0) {
        html += '<div class="inf-row"><span>No major win-probability blunders or swings detected in this battle.</span></div>';
      } else {
        infs.forEach(function(inf, ii) {
          const dp = Math.round((Number(inf.deltaFog) || 0) * 100);
          const shortAct = formatWorkerInflectionShortAction(inf.kind, inf.verdict, inf.actualSummary, inf.deltaFog);
          html += '<div class="inf-row"><div><strong>' + esc(shortAct) + ' @' + Math.round(Number(inf.tSec) || 0) + 's • ' + esc(inf.actualSummary || '') + '</strong><div style="font-size:11px;color:#94a3b8;margin-top:2px">Alt: ' + esc(inf.bestAltSummary || '') + (inf.pvSummary ? (' <span style="color:#c4b5fd">• ' + esc(inf.pvSummary) + '</span>') : '') + '</div></div>';
          html += '<div style="display:flex;align-items:center;gap:8px"><span style="font-family:monospace;font-weight:800">' + (dp >= 0 ? '+' : '') + dp + '% EV</span>';
          if (inf.stateSnapshot) {
            html += '<button type="button" class="btn" data-sim-inf="' + ii + '">🔀 What-If on Graph</button>';
          }
          html += '</div></div>';
        });
      }
      html += '</div>';
      stage.innerHTML = html;
      let activeSetWhatIfIdx = -1;
      stage.querySelectorAll('[data-sim-inf]').forEach(function(btnEl) {
        btnEl.addEventListener('click', function() {
          const ii = Number(btnEl.getAttribute('data-sim-inf'));
          const inf = infs[ii];
          const svgWrap = stage.querySelector('.set-wp-svg-wrap');
          if (!inf || !svgWrap || curve.length < 2) return;
          const setMaxT = Math.max(10, Number((curve[curve.length - 1] && curve[curve.length - 1].tSec) || 90));
          if (activeSetWhatIfIdx === ii) {
            activeSetWhatIfIdx = -1;
            btnEl.textContent = '🔀 What-If on Graph';
            svgWrap.innerHTML = buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc);
            return;
          }
          activeSetWhatIfIdx = ii;
          stage.querySelectorAll('[data-sim-inf]').forEach(function(ob) {
            ob.textContent = Number(ob.getAttribute('data-sim-inf')) === ii ? '✕ Clear Graph' : '🔀 What-If on Graph';
          });
          const t0 = Number(inf.tSec || 0);
          const dF = Number(inf.deltaFog || 0);
          const altMid = Math.max(0.02, Math.min(0.98, Number(inf.wAfterFog ?? 0.5) - dF));
          const actEnd = Number((curve[curve.length - 1] && curve[curve.length - 1].wFog) ?? 0.5);
          const altEnd = Math.max(0.02, Math.min(0.98, actEnd - dF * 1.15));
          const remF = Math.max(0.10, Math.min(1.0, (setMaxT - t0) / 150));
          const moeEnd = 0.04 + 0.12 * remF;
          const midPt = Math.min(setMaxT, t0 + 0.6);
          const wPts = [
            { tSec: t0, wFog: Number(inf.wBeforeFog ?? inf.wAfterFog ?? 0.5), wMinimax: Number(inf.wBeforeFog ?? 0.5), wInnerLow: Number(inf.wBeforeFog ?? 0.5), wInnerHigh: Number(inf.wBeforeFog ?? 0.5), wLow: Number(inf.wBeforeFog ?? 0.5), wHigh: Number(inf.wBeforeFog ?? 0.5) },
            { tSec: midPt, wFog: altMid, wMinimax: Math.max(0.02, altMid - 0.03), wInnerLow: Math.max(0.02, altMid - 0.04), wInnerHigh: Math.min(0.98, altMid + 0.03), wLow: Math.max(0.01, altMid - 0.06), wHigh: Math.min(0.99, altMid + 0.05) },
            { tSec: setMaxT, wFog: altEnd, wMinimax: Math.max(0.02, altEnd - 0.05), wInnerLow: Math.max(0.02, altEnd - 0.06), wInnerHigh: Math.min(0.98, altEnd + 0.04), wLow: Math.max(0.01, altEnd - moeEnd), wHigh: Math.min(0.99, altEnd + moeEnd) }
          ];
          svgWrap.innerHTML = buildWorkerColorWinProbSvgHtml(curve, infs, setMaxT, 'set_' + activeBattleIdx, 56, false, esc, wPts, dF <= 0);
        });
      });
    }

    document.querySelectorAll('[data-moment-idx]').forEach(function(btnEl) {
      btnEl.addEventListener('click', function() {
        const mi = Number(btnEl.getAttribute('data-moment-idx'));
        const m = SET_TOP_MOMENTS[mi];
        if (!m) return;
        let bIdx = SET_BATTLES.findIndex(function(b) { return b.battleId && b.battleId === m.battleId; });
        if (bIdx < 0) bIdx = Math.max(0, (Number(m.battleIndexInSet) || 1) - 1);
        selectBattle(bIdx, Math.max(0, (Number(m.tSec) || 0) - 3.0));
      });
    });

    document.querySelectorAll('[data-loss-bidx]').forEach(function(btnEl) {
      btnEl.addEventListener('click', function() {
        const bIdx = Math.max(0, Number(btnEl.getAttribute('data-loss-bidx')) || 0);
        const seekT = Math.max(0, Number(btnEl.getAttribute('data-loss-seek')) || 0);
        selectBattle(bIdx, seekT);
      });
    });

    const copyBtn = document.getElementById('btn-copy-set-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(SET_SHARE_URL).then(function() {
            copyBtn.textContent = '✅ Copied Set Link';
            setTimeout(function() { copyBtn.textContent = '🔗 Copy Set Link'; }, 2000);
          }).catch(function() {});
        }
      });
    }

    selectBattle(0, 0);
  </script>
</body>
</html>`;
}

function renderWatchSharePage(origin, shareInfo, isEmbed = false, liveCoachModel = null) {
  const coachModelPack = liveCoachModel && liveCoachModel.winProbWeights ? liveCoachModel : DEFAULT_COACH_MODEL;
  const shareId = escapeHtml(shareInfo.shareId || '');
  const hideNamesDefault = Boolean(shareInfo.hideNames);
  const shouldRedactServerTrainerName = Boolean(hideNamesDefault && !shareInfo.isReplayOwner);
  const effectiveWatchScreenName = shouldRedactServerTrainerName
    ? 'Trainer'
    : (shareInfo.screenName || 'Trainer');
  const trainerDisplay = hideNamesDefault ? 'Trainer' : escapeHtml(effectiveWatchScreenName);
  const league = escapeHtml(cleanDvrLeagueName(shareInfo.league || 'GBL'));
  const result = escapeHtml(shareInfo.result || 'BATTLE');
  const matchup = escapeHtml(shareInfo.matchupSummary || 'Pokémon GO PvP Replay');
  const viewerTierClean = String(shareInfo.viewerTier || 'free').toLowerCase();
  const isViewerProOrVip = viewerTierClean === 'pro' || viewerTierClean === 'vip';
  const videoUrl = `${origin}/v1/replays/stream/${encodeURIComponent(shareInfo.shareId)}/video.mp4`;
  const traceUrl = `${origin}/v1/replays/stream/${encodeURIComponent(shareInfo.shareId)}/trace.jsonl`;
  const pageTitle = `SilphScope PvP Replay • ${matchup}`;
  const pageDesc = `${trainerDisplay} • ${league} (${result}) — Watch with interactive Live HUD, 3x3 Matrix, Move Pacing & Frame-Step Controls.`;
  const vaultReturnHref = shouldRedactServerTrainerName
    ? '/vault'
    : `/vault${shareInfo.screenName && String(shareInfo.screenName).toLowerCase() !== 'featured' ? '?user=' + encodeURIComponent(shareInfo.screenName) : ''}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
  <title>${pageTitle}</title>
  <meta property="og:type" content="video.other" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${pageDesc}" />
  <meta property="og:video" content="${videoUrl}" />
  <meta property="og:video:secure_url" content="${videoUrl}" />
  <meta property="og:video:type" content="video/mp4" />
  <meta property="og:video:width" content="544" />
  <meta property="og:video:height" content="1184" />
  <meta name="twitter:card" content="player" />
  <meta name="twitter:title" content="${pageTitle}" />
  <meta name="twitter:description" content="${pageDesc}" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="SilphScope DVR" />
  <meta name="application-name" content="SilphScope DVR" />
  <link rel="apple-touch-icon" href="/pwa-icon-192.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --rose: #f43f5e;
      --text: #f8fafc;
      --muted: #94a3b8;
      --text-dim: #94a3b8;
      --cta-text: #050810;
    }
    html.watch-light body {
      background-color: var(--bg);
      color: var(--text);
    }
    html.watch-light .close-theater-x {
      background: rgba(255, 255, 255, 0.94);
      border-color: var(--accent);
      color: var(--accent);
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.16);
    }
    html.watch-light .close-theater-x:hover {
      background: var(--accent);
      color: var(--cta-text);
    }
    html.watch-light .tools-drawer,
    html.watch-light .top-bar,
    html.watch-light .controls-bar,
    html.watch-light .compact-customizer-bar,
    html.watch-light .panel-box {
      background: rgba(255, 255, 255, 0.94) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light button,
    html.watch-light .btn-link,
    html.watch-light .drawer-toggle-btn {
      background: var(--card-alt) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light button.active {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    html.watch-light .tp-collapse-btn {
      color: var(--accent) !important;
    }
    html.watch-light .winprob-toggle-btn {
      color: var(--accent) !important;
    }
    html.watch-light .event-chip {
      background: var(--card-alt) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
    }
    html.watch-light .event-chip.chip-charge { border-color: var(--accent); color: var(--accent); }
    html.watch-light .event-chip.chip-swap { border-color: #0369a1; color: #0369a1; }
    html.watch-light .event-chip.chip-shield { border-color: #6d28d9; color: #6d28d9; }
    html.watch-light .event-chip.chip-faint { border-color: #be123c; color: #be123c; }
    html.watch-light .event-chip.chip-anomaly { border-color: #b45309; color: #b45309; }
    html.watch-light .event-chip:hover,
    html.watch-light .event-chip.active-chip {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      max-height: 100dvh;
      overflow: hidden;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      background-color: #02060d;
      color: var(--text);
      display: flex;
      flex-direction: column;
      position: relative;
      user-select: none;
    }
    .close-theater-x {
      position: fixed;
      top: max(10px, env(safe-area-inset-top, 10px));
      right: 12px;
      z-index: 90;
      width: 36px;
      height: 36px;
      border-radius: 12px;
      background: rgba(var(--card-rgb), 0.9);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1.5px solid var(--accent);
      color: var(--text);
      font-size: 15px;
      font-weight: 900;
      display: ${isEmbed ? 'none' : 'inline-flex'};
      align-items: center;
      justify-content: center;
      cursor: pointer;
      text-decoration: none;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.85), 0 0 14px rgba(var(--accent-rgb), 0.35);
      transition: all 0.15s ease;
    }
    .close-theater-x:hover {
      background: var(--card);
      color: var(--accent-hover);
      border-color: var(--accent-hover);
      transform: scale(1.04);
    }
    button, .btn-link {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;
      white-space: nowrap;
      flex-shrink: 0;
    }
    button:hover, .btn-link:hover {
      background: #14253e;
      border-color: var(--accent);
      color: var(--accent-hover);
    }
    button.active {
      background: rgba(45, 212, 191, 0.18);
      border-color: var(--accent);
      color: var(--accent);
    }
    main {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 4px 6px max(4px, env(safe-area-inset-bottom, 4px));
      gap: 4px;
      overflow: hidden;
    }
    .theater-workspace {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      overflow: hidden;
    }
    .stage-wrap {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      gap: 10px;
      overflow: hidden;
    }
    .video-box {
      position: relative;
      height: 100%;
      max-height: 100%;
      width: auto;
      max-width: 100%;
      aspect-ratio: 544 / 1184;
      background: #000;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid rgba(45, 212, 191, 0.22);
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .hud-layer {
      position: absolute;
      left: 2px;
      right: 2px;
      bottom: 10px;
      background: transparent;
      border: none;
      padding: 0;
      pointer-events: auto;
      opacity: 1;
      transition: top 0.2s, bottom 0.2s, opacity 0.15s;
      z-index: 10;
    }
    html.clean-stage .close-theater-x,
    html.clean-stage .controls-bar,
    html.clean-stage #diag-issue-banner {
      display: none !important;
    }
    html.clean-stage main,
    html.clean-stage .theater-workspace,
    html.clean-stage .stage-wrap {
      padding: 0 !important;
      margin: 0 !important;
      gap: 0 !important;
    }
    html.clean-stage .video-box {
      width: 100vw !important;
      height: 100vh !important;
      max-width: none !important;
      max-height: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }
    .hud-layer.pos-top {
      top: 18px;
      bottom: auto;
    }
    .hud-layer iframe {
      width: 100%;
      height: 340px;
      border: none;
      background: transparent;
      display: block;
      overflow: hidden;
    }
    .stage-wrap.side-by-side .hud-layer {
      position: static;
      width: min(46vw, 380px);
      background: transparent;
      border: none;
      padding: 0;
      align-self: center;
    }
    .controls-bar {
      flex-shrink: 0;
      width: 100%;
      max-width: 680px;
      background: rgba(10, 19, 34, 0.96);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      z-index: 30;
      overflow: hidden;
    }
    .control-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      width: 100%;
      flex-wrap: wrap;
      overflow: hidden;
    }
    .playback-btns {
      display: flex;
      gap: 3px;
      align-items: center;
      flex-shrink: 1;
      min-width: 0;
    }
    .playback-btns button {
      padding: 4px 6px;
      font-size: 10.5px;
    }
    .drawer-toggle-btn {
      padding: 4px 7px;
      font-size: 10.5px;
      font-weight: 800;
      border-color: rgba(var(--accent-rgb), 0.5);
      color: var(--muted);
      background: var(--card-alt);
    }
    @media (max-width: 390px) {
      .playback-btns { gap: 2px; }
      .playback-btns button { padding: 3.5px 5px; font-size: 10px; }
      .drawer-toggle-btn { padding: 3.5px 6px; font-size: 10px; }
    }
    .compact-customizer-bar {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 5px 6px;
      background: var(--card-alt);
      border: 1px solid rgba(var(--accent-rgb), 0.36);
      border-radius: 7px;
      max-height: 78px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--accent) var(--card-alt);
    }
    .compact-customizer-bar button {
      font-size: 9.5px;
      padding: 2.5px 6px;
    }
    @media (min-width: 900px) and (min-aspect-ratio: 11/10) {
      .compact-customizer-bar {
        max-height: none;
        overflow: visible;
      }
    }
    /* Mobile/Portrait Drawer: expands smoothly to 18dvh (within 10-20% vertical screen height),
       automatically shrinking .stage-wrap video above it with vertical-only scrolling inside! */
    .tools-drawer {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding-top: 5px;
      border-top: 1px solid var(--border);
      max-height: 18dvh;
      min-height: 11dvh;
      overflow-y: auto;
      overflow-x: hidden;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      scrollbar-color: var(--accent) var(--card-alt);
    }
    .tools-drawer.open {
      display: flex;
    }
    .tools-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      width: 100%;
    }
    .tools-group button {
      padding: 3.5px 7px;
      font-size: 10.5px;
    }
    .timeline-section {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
      padding-top: 4px;
      border-top: 1px dashed var(--border);
    }
    .chips-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: var(--accent);
    }
    .chips-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      width: 100%;
      overflow-x: hidden;
      padding-bottom: 2px;
    }
    #turning-points-section {
      flex: 0 0 auto;
    }
    .tp-collapse-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 7px;
      border-radius: 7px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      color: var(--accent);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      cursor: pointer;
      text-align: left;
      white-space: normal;
    }
    .tp-collapse-btn:hover {
      background: rgba(var(--accent-rgb), 0.14);
      border-color: var(--accent);
    }
    .tp-collapse-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .tp-collapse-sub {
      font-size: 9px;
      color: var(--text-dim);
      text-transform: none;
      font-weight: 600;
    }
    .tp-collapse-chev {
      font-size: 9.5px;
      font-weight: 800;
      color: var(--cyan);
      text-transform: none;
      background: rgba(var(--accent-rgb), 0.14);
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      border-radius: 999px;
      padding: 1px 6px;
      white-space: nowrap;
    }
    @media (max-width: 400px) {
      .tp-collapse-sub { display: none; }
    }
    #turning-points-section.tp-collapsed #turning-points-chips {
      display: none !important;
    }
    #turning-points-chips {
      max-height: 220px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      flex-wrap: nowrap;
      align-items: stretch;
      gap: 5px;
    }
    .tp-two-col-hdr {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      gap: 6px;
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #94a3b8;
      padding: 0 2px;
    }
    .tp-two-col-row {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      gap: 6px;
      align-items: start;
      width: 100%;
    }
    .tp-alt-btn {
      white-space: normal;
      word-break: break-word;
      line-height: 1.25;
      text-align: left;
    }
    .tp-more-wrap {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .event-chip {
      font-size: 10px;
      font-weight: 700;
      padding: 2.5px 7px;
      border-radius: 999px;
      background: var(--card-alt);
      border: 1px solid var(--border);
      color: var(--text);
      cursor: pointer;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      transition: border-color 0.15s, background 0.15s, color 0.15s;
    }
    .event-chip.chip-charge { border-color: rgba(var(--accent-rgb), 0.42); color: var(--accent-hover); }
    .event-chip.chip-swap { border-color: rgba(56, 189, 248, 0.42); color: #bae6fd; }
    .event-chip.chip-shield { border-color: rgba(168, 85, 247, 0.45); color: #e9d5ff; }
    .event-chip.chip-faint { border-color: rgba(244, 63, 94, 0.45); color: #fecdd3; }
    .event-chip.chip-anomaly { border-color: rgba(var(--amber-rgb), 0.5); color: var(--amber); }
    .event-chip.chip-blunder { border-color: rgba(244, 63, 94, 0.72); background: rgba(136, 19, 55, 0.55); color: #fecdd3; }
    .event-chip.chip-brilliant { border-color: rgba(52, 211, 153, 0.72); background: rgba(6, 95, 70, 0.55); color: #a7f3d0; }
    .event-chip.chip-timing { border-color: rgba(250, 204, 21, 0.65); background: rgba(120, 53, 15, 0.52); color: #fde68a; }
    .watch-coach-strip {
      display: none;
      flex-direction: column;
      gap: 3px;
      width: 100%;
    }
    .watch-coach-strip.visible { display: flex; }
    .watch-coach-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(56, 189, 248, 0.32);
      color: var(--text);
      min-height: 20px;
      overflow: hidden;
    }
    .watch-coach-callout {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--cyan);
    }
    .watch-timing-pill {
      flex-shrink: 0;
      font-size: 9.5px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      border: 1px solid rgba(52, 211, 153, 0.45);
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
    }
    .watch-timing-pill.warn { border-color: rgba(250, 204, 21, 0.5); background: rgba(245, 158, 11, 0.16); color: #fde68a; }
    .watch-timing-pill.bad { border-color: rgba(244, 63, 94, 0.55); background: rgba(244, 63, 94, 0.18); color: #fda4af; }
    .watch-timing-pill.locked { border-color: rgba(148, 163, 184, 0.4); background: rgba(51, 65, 85, 0.45); color: #cbd5e1; }
    .winprob-legend-row {
      display: none;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 9px;
      color: #cbd5e1;
      padding: 0 2px;
    }
    .winprob-legend-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .winprob-toggle-btn {
      padding: 1px 6px;
      font-size: 9px;
      font-weight: 800;
      border-radius: 999px;
      border: 1px solid rgba(var(--accent-rgb), 0.4);
      background: rgba(15, 23, 42, 0.85);
      color: var(--cyan);
      cursor: pointer;
      line-height: 1.3;
    }
    .winprob-toggle-btn:hover {
      background: rgba(var(--accent-rgb), 0.2);
      border-color: var(--accent);
      color: var(--text);
    }
    .winprob-sparkline-box {
      position: relative;
      width: 100%;
      height: 48px;
      background: rgba(2, 6, 23, 0.9);
      border: 1px solid rgba(30, 41, 59, 0.9);
      border-radius: 6px;
      cursor: pointer;
      overflow: hidden;
    }
    .winprob-sparkline-box svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .watch-sim-btn {
      flex-shrink: 0;
      font-size: 9.5px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid rgba(56, 189, 248, 0.45);
      background: rgba(14, 116, 144, 0.25);
      color: #bae6fd;
      cursor: pointer;
    }
    .watch-sim-btn:hover { background: rgba(56, 189, 248, 0.35); color: #fff; }
    .watch-whatif-drawer {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(2, 6, 23, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.35);
      font-size: 10px;
      color: var(--text);
    }
    .watch-whatif-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 3px 5px;
      border-radius: 5px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(51, 65, 85, 0.65);
    }
    .watch-whatif-row.best { border-color: rgba(52, 211, 153, 0.6); background: rgba(6, 78, 59, 0.32); }
    .event-chip:hover, .event-chip.active-chip {
      border-color: var(--accent);
      color: var(--text);
      background: rgba(var(--accent-rgb), 0.28);
      box-shadow: 0 0 8px rgba(var(--accent-rgb), 0.28);
    }
    /* Mobile / Portrait Viewports: Allow smooth vertical page scrolling and keep the
       portrait video + HUD large above the fold (~74dvh, or ~79dvh if FoW graph hidden)
       so controls and expanded Turning Points / Tools never crush the video width. */
    @media (max-width: 899px), (max-aspect-ratio: 11/10) {
      html:not(.clean-stage),
      html:not(.clean-stage) body {
        height: auto;
        min-height: 100dvh;
        max-height: none;
        overflow-y: auto;
        overflow-x: hidden;
        -webkit-overflow-scrolling: touch;
      }
      html:not(.clean-stage) main {
        flex: 0 0 auto;
        justify-content: flex-start;
        overflow: visible;
        padding: 6px 6px max(18px, env(safe-area-inset-bottom, 18px));
        gap: 6px;
      }
      html:not(.clean-stage) .theater-workspace {
        flex: 0 0 auto;
        justify-content: flex-start;
        overflow: visible;
        gap: 6px;
      }
      html:not(.clean-stage) .stage-wrap {
        flex: 0 0 auto;
        height: min(74dvh, calc((100vw - 12px) * 1184 / 544));
        min-height: 300px;
        overflow: visible;
      }
      html:not(.clean-stage).watch-spark-hidden .stage-wrap {
        height: min(79dvh, calc((100vw - 12px) * 1184 / 544));
      }
      html:not(.clean-stage) .controls-bar {
        overflow: visible;
      }
      html:not(.clean-stage) .tools-drawer {
        max-height: none;
        min-height: 0;
        overflow: visible;
      }
      html:not(.clean-stage) #turning-points-chips {
        max-height: none;
        overflow-y: visible;
      }
    }
    /* Desktop / Wide Landscape Aspect Ratios: Video stays ~98dvh tall on the left,
       and Playback + Tools + Multi-line Timeline dock into a spacious right sidebar! */
    @media (min-width: 900px) and (min-aspect-ratio: 11/10) {
      main {
        padding: 10px 56px 10px 16px;
      }
      .theater-workspace {
        flex-direction: row;
        align-items: stretch;
        justify-content: center;
        gap: 16px;
        max-width: 1360px;
      }
      .stage-wrap {
        flex: 0 1 auto;
        width: auto;
        height: 100%;
      }
      .controls-bar {
        width: 370px;
        max-width: 40vw;
        height: 100%;
        max-height: 100%;
        padding: 12px;
        gap: 10px;
        display: flex;
        flex-direction: column;
      }
      .drawer-toggle-btn {
        display: none !important;
      }
      .tools-drawer {
        display: flex !important;
        flex: 1;
        min-height: 0;
        max-height: none;
        overflow-y: auto;
        padding-top: 10px;
        gap: 10px;
      }
      .timeline-section {
        flex: 1;
        padding-top: 8px;
      }
      #turning-points-section {
        flex: 0 0 auto;
        padding-top: 6px;
      }
      #turning-points-chips {
        max-height: none;
        overflow-y: visible;
      }
      .event-chip {
        font-size: 11px;
        padding: 3.5px 9px;
      }
    }
  </style>
</head>
<body>
  <!-- Bordered 'X' Close Button (Standalone /watch/:shareId returns to DVR Vault) -->
  <button
    type="button"
    class="close-theater-x"
    onclick="closeReplayTheater()"
    title="Close Replay & Return to Vault"
    aria-label="Close Replay"
  >✕</button>

  <!-- Hidden legacy spans so JS helpers never null-ref -->
  <span id="hdr-trainer" style="display:none">@${trainerDisplay}</span>

  <main>
    <div id="diag-issue-banner" style="flex-shrink:0;width:100%;max-width:960px;background:rgba(var(--amber-rgb),0.12);border:1px solid rgba(var(--amber-rgb),0.45);border-radius:8px;padding:4px 10px;font-size:11px;color:var(--text);display:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'flex' : 'none'};flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px">
      <div id="diag-issue-text">🚩 <strong>Issue:</strong> ${escapeHtml(shareInfo.userIssueNote || 'Flagged for diagnostic review')}</div>
      <div style="display:flex;align-items:center;gap:5px">
        <button id="btn-edit-issue" onclick="flagOrEditCurrentIssue()" style="padding:2px 7px;font-size:10.5px;border-color:var(--amber);color:var(--amber)">✏️ Edit</button>
        <button id="btn-unflag-issue" onclick="unflagCurrentIssue()" style="padding:2px 7px;font-size:10.5px">↩️ Unflag</button>
      </div>
    </div>

    <div class="theater-workspace">
      <div class="stage-wrap" id="stage-wrap">
        <div class="video-box" id="video-box">
          <video id="replay-video" src="${videoUrl}" playsinline preload="metadata" crossorigin="anonymous" onclick="togglePlay()"></video>
          <div class="hud-layer pos-top" id="hud-layer">
            <iframe id="hud-iframe" src="/overlay.html?replay=1&v=836" scrolling="no" title="SilphScope PvP HUD"></iframe>
          </div>
        </div>
      </div>

      <div class="controls-bar">
        <div id="watch-coach-strip" class="watch-coach-strip">
          <div id="winprob-legend-row" class="winprob-legend-row" style="display:none"></div>
          <div id="winprob-sparkline-box" class="winprob-sparkline-box" style="display:none" title="Click anywhere on Win-Probability Curve to seek replay"></div>
          <div id="live-coach-banner" class="watch-coach-banner" style="display:none">
            <span id="live-coach-callout" class="watch-coach-callout"></span>
            <span id="watch-timing-pill" class="watch-timing-pill"></span>
            <button type="button" id="btn-watch-whatif" class="watch-sim-btn" onclick="toggleWatchWhatIfDrawer()" title="Project Counterfactual What-If Trajectory Directly Onto Graph">🔀 What-If</button>
            <button type="button" id="btn-watch-note" class="watch-sim-btn" style="display:none;border-color:rgba(250,204,21,0.5);color:#fde68a" onclick="toggleWatchNoteDrawer()" title="Add Trainer or Coach Note at Current Replay Time">🎓 Note</button>
            <button type="button" id="btn-watch-invite-coach" class="watch-sim-btn" style="display:none;border-color:rgba(168,85,247,0.5);color:#e9d5ff" onclick="copyWatchCoachInviteLink()" title="Copy 14-Day External Coach Review Link (?reviewToken=)">🔗 Coach Link</button>
          </div>
          <div id="watch-whatif-drawer" class="watch-whatif-drawer" style="display:none"></div>
          <div id="watch-note-drawer" class="watch-whatif-drawer" style="display:none"></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;width:100%">
          <input type="range" id="video-scrubber" min="0" max="1000" value="0" style="flex:1;height:16px;accent-color:var(--accent);cursor:pointer;margin:0" oninput="scrubVideo(this.value)" />
          <span id="time-readout" style="font-size:10.5px;font-family:monospace;font-weight:700;color:var(--muted);min-width:74px;text-align:right">0.0s / 0.0s</span>
        </div>
        <div class="control-row">
          <div class="playback-btns">
            <button onclick="stepFrame(-1)" title="Previous Frame">⏮</button>
            <button onclick="togglePlay()" id="btn-play">▶️ Play</button>
            <button onclick="stepFrame(1)" title="Next Frame">⏭</button>
            <button onclick="setSpeed(0.5)" id="spd-05">0.5x</button>
            <button onclick="setSpeed(1)" id="spd-1" class="active">1x</button>
            <button onclick="setSpeed(2)" id="spd-2">2x</button>
          </div>
          <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">
            <span id="watch-cursor-main-slot" style="display:inline-flex;align-items:center">${isViewerProOrVip ? '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor-main" style="padding:4px 7px;font-size:10.5px" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
            <button onclick="toggleToolsDrawer()" id="btn-tools-toggle" class="drawer-toggle-btn" title="Expand Tools & Key Events Timeline">⚙️ Tools/Timeline ▾</button>
          </div>
        </div>
        <div id="compact-customizer-bar" class="compact-customizer-bar">
          <span id="cmp-summary-label" style="font-size:9.5px;font-weight:800;color:var(--accent);margin-right:2px">🧩 Compact: Moves (Def)</span>
          <button type="button" id="cmp-pre-moves-def" onclick="applyReplayCompactPreset('moves_default')" title="Header (Shields/E) + Opp Moves + My Moves + Swap/CMP + Shield Call">Moves (Def)</button>
          <button type="button" id="cmp-pre-minimal" onclick="applyReplayCompactPreset('minimal')" title="Header + 2-Line Pacing &amp; Backline Strip + Swap/CMP + Shield Call">Minimal</button>
          <button type="button" id="cmp-pre-moves" onclick="applyReplayCompactPreset('coach_moves')" title="Header + Opp Moves + 2-Line Pacing &amp; Backline Strip + Swap/CMP + Shield Call">Strip+Opp</button>
          <button type="button" id="cmp-pre-full" onclick="applyReplayCompactPreset('full_lite')" title="All Compact HUD Modules Enabled">Full-Lite</button>
          <span style="color:#475569;font-size:10px">|</span>
          <button type="button" id="cmp-chip-opp" onclick="toggleReplayCompactChip('showOppAttacks')" title="Toggle Opponent Charged Moves & Timing Bars">⚔️ Opp</button>
          <button type="button" id="cmp-chip-my" onclick="toggleReplayCompactChip('showMyAttacks')" title="Toggle Your Charged Moves & Timing Bars">⚡ Mine</button>
          <button type="button" id="cmp-chip-strip-pace" onclick="toggleReplayCompactChip('showStripPacing')" title="Toggle Line 1 Neutral Safe-Farm / Throw / Catch Pacing">🎯 Pace Line</button>
          <button type="button" id="cmp-chip-backline" onclick="toggleReplayCompactChip('showBackline')" title="Toggle Line 2 Opponent Backline Prediction">🔮 Backline</button>
          <button type="button" id="cmp-chip-matrix" onclick="toggleReplayCompactChip('showMatrix')" title="Toggle 3x3 Asymmetric Matchup Matrix">📊 Matrix</button>
          <button type="button" id="cmp-chip-pacing" onclick="toggleReplayCompactChip('showPacing')" title="Toggle Swap Clocks & CMP Pacing Badges">⏱️ Swap/CMP</button>
          <button type="button" id="cmp-chip-toolbar" onclick="cycleReplayCompactToolbar()" title="Cycle Action Toolbar Mode (Auto / Always / Hidden)">🎥 Bar: Auto</button>
          <button type="button" id="cmp-chip-dmg" onclick="cycleWatchDmgMode()" class="active" title="Cycle 3-Tier HUD Damage Display (● Colored Dots / Full % / Counts Only)">🎨 Dmg: ● Dots</button>
          <button type="button" id="cmp-chip-leak" onclick="cycleWatchLeakGraph()" class="active" title="Cycle Leak-Turn Mini-Wave Graph (Lead Only / All Matchups / Below / Off)">📈 Leak: Lead</button>
          <button type="button" id="cmp-chip-count" onclick="cycleWatchCountMode()" title="Cycle Move Count Basis (My Fasts / Their Fasts / Turns)">🔢 Count: My F</button>
          <span id="cmp-cursor-slot" style="display:contents">${isViewerProOrVip ? '<button type="button" id="cmp-chip-cursor" onclick="toggleWatchEnergyCursor()" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
          <button type="button" id="cmp-chip-shield" onclick="toggleShieldHud()" class="${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? 'active' : ''}" title="Toggle Attack Incoming! Shield Decision Card">${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? '🛡️ Shield' : '🔒 Shield'}</button>
          <button type="button" id="cmp-chip-legacy" onclick="toggleLegacyCoachReplay()" style="display:none" title="Toggle original recorded AI Tactical Coach calls from this legacy replay">🕰️ Legacy AI</button>
          <button type="button" id="cmp-btn-share" onclick="shareCurrentReplayMoment(this)" style="border-color:rgba(56,189,248,0.55);color:#bae6fd" title="Copy Shareable Link with This Real-Time Compact HUD Config">🔗 Share HUD</button>
        </div>
        <div class="timeline-section" id="turning-points-section" style="display:none">
          <button type="button" id="btn-tp-toggle" class="tp-collapse-btn" onclick="toggleTurningPointsSection()" aria-expanded="false" title="Show or hide Key Turning Points &amp; What-If timeline">
            <span id="turning-points-label">🎯 Key Turning Points</span>
            <span class="tp-collapse-right">
              <span class="tp-collapse-sub">Coach moments &amp; notes</span>
              <span id="turning-points-chevron" class="tp-collapse-chev">▸ Show</span>
            </span>
          </button>
          <div class="chips-row" id="turning-points-chips"></div>
        </div>
        <div class="tools-drawer" id="tools-drawer">
          <div class="tools-group">
            <button onclick="setHudMode('live')" id="mode-live" class="active">👁️ HUD</button>
            <button onclick="setHudMode('compact')" id="mode-compact">COMPACT</button>
            <button onclick="setHudMode('diag')" id="mode-diag">DIAG</button>
            <button onclick="setHudMode('off')" id="mode-off">HUD OFF</button>
            <button type="button" onclick="cycleWatchDmgMode()" id="btn-watch-dmg-mode" class="active" title="Cycle 3-Tier HUD Damage Display (● Colored Dots / Full % / Counts Only)">🎨 Dmg: ● Dots</button>
            <button type="button" onclick="cycleWatchLeakGraph()" id="btn-watch-leak-graph" class="active" title="Cycle Leak-Turn Mini-Wave Graph (Lead Only / All Matchups / Below / Off)">📈 Leak: Lead</button>
            <button type="button" onclick="cycleWatchCountMode()" id="btn-watch-count-mode" title="Cycle Move Count Basis (My Fasts / Their Fasts / Turns)">🔢 Count: My F</button>
            <span id="tools-cursor-slot" style="display:contents">${isViewerProOrVip ? '<button type="button" onclick="toggleWatchEnergyCursor()" id="btn-watch-cursor" title="Toggle 2px Energy-Bar Playhead Cursor &amp; Live Leak-Wave Scroll">⏱️ Cursor: OFF</button>' : ''}</span>
            <button onclick="toggleHudPos()" id="btn-pos" title="Move HUD Top/Bottom">⬆️ Top</button>
            <button onclick="setSpeed(0.25)" id="spd-025">0.25x</button>
            <button onclick="toggleShieldHud()" id="btn-shield-hud" class="${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? 'active' : ''}">${(shareInfo.userTier || 'pro') !== 'free' && (shareInfo.userTier || 'pro') !== 'comp' ? '🛡️ Shield: ON' : '🔒 Shield'}</button>
            <button type="button" id="btn-legacy-coach" onclick="toggleLegacyCoachReplay()" style="display:none" title="Show original recorded AI Tactical Coach calls from this legacy video">🕰️ Legacy AI: OFF</button>
            <button id="btn-layout" onclick="toggleLayout()">📐 Side-by-Side: OFF</button>
            <div style="display:inline-flex;align-items:center;gap:4px;background:var(--card-alt);border:1px solid var(--border);border-radius:7px;padding:2px 6px">
              <span style="font-size:9.5px;color:var(--muted);font-weight:700">HUD</span>
              <input type="range" id="hud-opacity" min="25" max="100" value="50" style="width:52px;height:12px;accent-color:var(--accent);margin:0" title="HUD Opacity (50% Default)" oninput="updateOpacity(this.value)" />
            </div>
            <button id="btn-clear-bg" class="active" onclick="toggleWatchClearBg()" title="Toggle Universal Transparent HUD Card Backgrounds">🪟 Clear: ON</button>
            <button id="btn-privacy" onclick="togglePrivacy()">🕵️ ${hideNamesDefault ? 'Hidden' : 'Names'}</button>
            <button onclick="shareCurrentReplayMoment(this)" id="btn-share-moment" title="Share Replay Link with Active HUD Config">📤 Share</button>
            <button id="btn-flag-issue-hdr" onclick="flagOrEditCurrentIssue()" style="border-color:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? '#f59e0b' : '#b91c1c'};color:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? '#fbbf24' : '#fca5a5'}">🚩 ${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'Flagged ✓' : 'Flag'}</button>
            <button id="btn-unflag-issue-hdr" onclick="unflagCurrentIssue()" style="display:${shareInfo.userIssueNote || shareInfo.manuallyFlagged ? 'inline-flex' : 'none'}">↩️ Unflag</button>
            <button id="btn-export" onclick="toggleClipStudioDrawer()" title="Open 9:16 Creator Highlight Clip Exporter (720×1280 @ 30fps)">🎬 9:16 Clip</button>
          </div>
          <div class="watch-whatif-drawer" id="clip-studio-drawer" style="display:none;border-color:rgba(var(--accent-rgb),0.55);margin-top:4px;gap:6px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
              <strong style="font-size:11px;color:var(--accent)">🎬 9:16 Highlight Clip Studio (720×1280 · 30fps)</strong>
              <button type="button" onclick="toggleClipStudioDrawer(false)" style="padding:1px 6px;font-size:10px">✕</button>
            </div>
            <div id="clip-entitlement-notice" style="display:none;padding:6px 8px;border-radius:6px;background:rgba(var(--amber-rgb),0.12);border:1px solid rgba(var(--amber-rgb),0.45);color:var(--text);font-size:10.5px"></div>
            <div id="clip-studio-controls" style="display:flex;flex-direction:column;gap:6px">
              <div id="clip-anchor-chips" style="display:flex;gap:4px;flex-wrap:wrap"></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                <label style="display:flex;flex-direction:column;gap:2px;font-size:10px;color:var(--muted)">
                  <span>Start: <strong id="clip-start-lbl" style="color:var(--text)">0.0s</strong></span>
                  <input type="range" id="clip-start-range" min="0" max="120" step="0.5" value="0" oninput="onClipTrimChanged('start')" style="width:100%;accent-color:var(--accent)" />
                </label>
                <label style="display:flex;flex-direction:column;gap:2px;font-size:10px;color:var(--muted)">
                  <span>End: <strong id="clip-end-lbl" style="color:var(--text)">18.0s</strong> (<span id="clip-dur-lbl">18.0s</span>)</span>
                  <input type="range" id="clip-end-range" min="5" max="120" step="0.5" value="18" oninput="onClipTrimChanged('end')" style="width:100%;accent-color:var(--accent)" />
                </label>
              </div>
              <input type="text" id="clip-headline-input" maxlength="64" placeholder="Clutch headline (auto-filled from turning point)" style="width:100%;padding:4px 7px;border-radius:6px;border:1px solid var(--border);background:var(--card-alt);color:var(--text);font-size:10.5px" />
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <label style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--text);cursor:pointer">
                  <input type="checkbox" id="clip-blur-names" ${hideNamesDefault ? 'checked' : ''} />
                  <span>🕵️ Blur Trainer Names</span>
                </label>
                <div style="display:inline-flex;align-items:center;gap:5px">
                  <button type="button" id="btn-clip-cancel" onclick="cancelClipExport()" style="display:none;padding:4px 8px;font-size:10.5px;border-color:#f43f5e;color:#fda4af">⏹ Cancel</button>
                  <button type="button" id="btn-clip-run" onclick="exportWithHud()" style="padding:4px 10px;font-size:10.5px;font-weight:800;background:rgba(var(--accent-rgb),0.2);border-color:var(--accent);color:var(--text)">🎬 Export 9:16 Clip</button>
                </div>
              </div>
              <div id="clip-progress-wrap" style="display:none;flex-direction:column;gap:4px">
                <div style="height:6px;width:100%;border-radius:999px;background:var(--card-alt);overflow:hidden;border:1px solid var(--border)">
                  <div id="clip-progress-bar" style="height:100%;width:0%;background:var(--accent);transition:width 0.15s"></div>
                </div>
                <div id="clip-progress-txt" style="font-size:10px;color:var(--muted)">Preparing 720×1280 Creator Stage...</div>
              </div>
              <div id="clip-result-actions" style="display:none;align-items:center;gap:6px;flex-wrap:wrap">
                <button type="button" id="btn-clip-download" style="padding:4px 9px;font-size:10.5px;border-color:#10b981;color:#6ee7b7">📥 Download Clip</button>
                <button type="button" id="btn-clip-share" style="padding:4px 9px;font-size:10.5px;border-color:var(--accent);color:var(--cyan)">📤 Share Clip</button>
              </div>
            </div>
          </div>
          <div class="timeline-section" id="timeline-section">
            <div class="chips-header">
              <span id="chips-count-label">⏭ Battle Timeline</span>
              <span style="font-size:9px;color:var(--text-dim);text-transform:none;font-weight:600">0s → End • Tap to jump</span>
            </div>
            <div class="chips-row" id="event-chips"></div>
          </div>
        </div>
      </div>
    </div>
  </main>

  <script>
    window.__SSPVP_WATCH_BOOT__ = ${safeJsonForScript({
      VAULT_RETURN_HREF: vaultReturnHref,
      TRACE_URL: traceUrl,
      SHARE_ID: shareInfo.shareId || '',
      SHARE_BATTLE_ID: shareInfo.battleId || '',
      PVP_DB: COMPACT_PVP_DB,
      LIVE_COACH_MODEL: coachModelPack,
      SHARE_LEAGUE: cleanDvrLeagueName(shareInfo.league || 'GREAT LEAGUE'),
      SHARE_MATCHUP: shareInfo.matchup || '',
      SHARE_DURATION_SEC: Number(shareInfo.durationSec) || 0,
      SHARE_USER_TIER: shareInfo.userTier || 'pro',
      CURRENT_ISSUE_NOTE: shareInfo.userIssueNote || '',
      IS_ISSUE_FLAGGED: Boolean(shareInfo.userIssueNote || shareInfo.manuallyFlagged),
      DEFAULT_HIDE_NAMES: hideNamesDefault,
      IS_EMBED: Boolean(isEmbed),
      RAW_TRAINER_NAME: effectiveWatchScreenName,
      HAS_VALID_REVIEW_TOKEN: Boolean(shareInfo.hasValidReviewToken),
      ACTIVE_REVIEW_TOKEN: String(shareInfo.activeReviewToken || ''),
      VIEWER_OWN_TIER: String(shareInfo.viewerTier || 'free').toLowerCase(),
      CUSTOM_WATCH_ANNOTATIONS: Array.isArray(shareInfo.customAnnotations) ? shareInfo.customAnnotations : [],
      IS_REPLAY_OWNER: Boolean(shareInfo.isReplayOwner),
      WATCH_THEME_PRESETS: WORKER_THEME_PRESETS,
      SHARE_RESULT: result,
      SHARE_ID_RAW: shareId,
    })};
  </script>
  <script>${WATCH_CLIENT_JS}</script>
</body>
</html>`;
}

function renderVaultDashboardPage(origin, clientIngestKey) {
  const vaultWatermarkMap = buildWorkerWatermarkSvgMap();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SilphScope DVR • Cloud Replay Vault</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="SilphScope DVR" />
  <meta name="application-name" content="SilphScope DVR" />
  <link rel="apple-touch-icon" href="/pwa-icon-192.svg" />
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((r) => r.update().catch(() => {})).catch(() => {});
      });
    }
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --rose: #f43f5e;
      --text: #f8fafc;
      --muted: #94a3b8;
      --text-dim: #94a3b8;
      --cta-text: #050810;
      --cta2-text: #050810;
      --wm-opacity: 0.20;
    }
    * { box-sizing: border-box; }
    ::selection {
      background: rgba(var(--accent-rgb), 0.3);
      color: var(--text);
    }
    body {
      margin: 0;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 18% 12%, rgba(var(--accent-rgb), 0.11) 0%, transparent 42%),
        radial-gradient(circle at 82% 18%, rgba(var(--amber-rgb), 0.08) 0%, transparent 38%),
        linear-gradient(180deg, var(--bg) 0%, var(--bg-mid) 55%, var(--bg) 100%);
      background-attachment: fixed;
      color: var(--text);
      min-height: 100vh;
      position: relative;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      overflow: hidden;
      opacity: var(--wm-opacity);
      transition: opacity 0.25s ease;
    }
    .fixed-watermark-bg.hidden {
      display: none !important;
    }
    .theme-watermark-svg, .dialga-watermark-svg {
      width: 580px;
      height: 580px;
      max-width: 90vw;
      max-height: 90vh;
    }
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: var(--bg); }
    ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--accent); }
    header {
      padding: 12px 20px;
      background: rgba(var(--card-rgb), 0.9);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 50;
    }
    .header-inner {
      max-width: 1280px;
      margin: 0 auto;
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .dialga-crest-badge {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--card);
      border: 1.5px solid var(--accent);
      box-shadow: 0 0 18px rgba(var(--accent-rgb), 0.28);
      flex-shrink: 0;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    html.vault-light .replay-card,
    html.vault-light .stats-bar,
    html.vault-light .auth-panel,
    html.vault-light .top-controls {
      background: rgba(255, 255, 255, 0.94) !important;
      color: var(--text) !important;
      border-color: var(--border) !important;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08) !important;
    }
    html.vault-light input,
    html.vault-light select,
    html.vault-light button {
      background: var(--card-alt);
      color: var(--text);
      border-color: var(--border);
    }
    html.vault-light .pill-win {
      background: rgba(var(--accent-rgb), 0.14);
      color: var(--accent);
      border-color: rgba(var(--accent-rgb), 0.45);
    }
    html.vault-light .pill-loss {
      background: #ffe4e6;
      color: #be123c;
      border-color: #fda4af;
    }
    html.vault-light .pill-star {
      background: rgba(var(--amber-rgb), 0.14);
      color: var(--amber);
      border-color: rgba(var(--amber-rgb), 0.45);
    }
    html.vault-light .btn-cta-download {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    button.primary, .btn-cta-download {
      background: var(--accent) !important;
      color: var(--cta-text) !important;
      border-color: var(--accent) !important;
    }
    html.vault-light .vault-btn-danger {
      background: #ffe4e6 !important;
      color: #be123c !important;
      border-color: #fda4af !important;
    }
    html.vault-light .vault-btn-flag {
      background: #fff1f2 !important;
      color: #be123c !important;
      border-color: #fda4af !important;
    }
    .dialga-crest-badge:hover {
      transform: scale(1.05);
      box-shadow: 0 0 24px rgba(45, 212, 191, 0.45);
    }
    .nav-pills-bar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--card-alt);
      font-size: 12px;
      font-weight: 800;
      flex-wrap: wrap;
    }
    .nav-pill {
      padding: 6px 12px;
      border-radius: 8px;
      color: rgba(153, 246, 228, 0.85);
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .nav-pill:hover {
      color: #fff;
      background: rgba(30, 41, 59, 0.6);
    }
    .nav-pill.active-pill {
      background: var(--accent);
      color: var(--cta-text);
      font-weight: 900;
    }
    .nav-pill-gold {
      color: var(--amber);
      border: 1px solid rgba(var(--amber-rgb), 0.3);
    }
    .nav-pill-gold:hover {
      background: rgba(var(--amber-rgb), 0.15);
      color: #fff;
    }
    .btn-cta {
      padding: 7px 14px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 800;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .active-dvr {
      background: rgba(14, 27, 46, 0.95);
      border: 1.5px solid var(--accent);
      color: var(--accent);
      box-shadow: 0 0 14px rgba(45, 212, 191, 0.25);
    }
    .btn-cta-download {
      background: var(--accent);
      color: var(--cta-text);
      border: 1.5px solid var(--accent);
      box-shadow: 0 0 16px rgba(45, 212, 191, 0.35);
      font-weight: 900;
    }
    .btn-cta-download:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      box-shadow: 0 0 20px rgba(45, 212, 191, 0.5);
    }
    .btn-cta-upgrade {
      background: rgba(var(--amber-rgb), 0.16);
      border: 1.5px solid var(--amber);
      color: var(--amber-hover);
      font-weight: 900;
    }
    .btn-cta-upgrade:hover {
      background: rgba(var(--amber-rgb), 0.26);
      color: #fff;
      box-shadow: 0 0 14px rgba(var(--amber-rgb), 0.3);
    }
    .container {
      max-width: 1280px;
      margin: 0 auto;
      padding: 24px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      position: relative;
      z-index: 1;
    }
    .login-card {
      background: rgba(14, 27, 46, 0.85);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    input, select {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      flex: 1;
      min-width: 180px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    input:focus, select:focus {
      border-color: var(--accent);
      outline: none;
      box-shadow: 0 0 0 2px rgba(45, 212, 191, 0.25);
    }
    button, .btn-link {
      background: var(--card-alt);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 12.5px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
    }
    button:hover, .btn-link:hover {
      background: #14253e;
      border-color: var(--accent);
      color: var(--accent-hover);
      box-shadow: 0 0 10px rgba(45, 212, 191, 0.2);
    }
    button.primary, .btn-link.primary {
      background: var(--accent);
      color: var(--cta-text);
      border-color: var(--accent);
      font-weight: 800;
      box-shadow: 0 2px 10px rgba(45, 212, 191, 0.25);
    }
    button.primary:hover, .btn-link.primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      box-shadow: 0 0 16px rgba(45, 212, 191, 0.45);
      color: var(--cta-text);
    }
    button.tab-btn {
      background: var(--card-alt);
      color: var(--text-dim);
      border: 1px solid var(--border);
      padding: 8px 14px;
      font-size: 12px;
      border-radius: 8px;
    }
    button.tab-btn.active {
      background: rgba(45, 212, 191, 0.18);
      color: var(--accent);
      border-color: var(--accent);
      box-shadow: 0 0 10px rgba(45, 212, 191, 0.22);
    }
    .stats-bar {
      background: rgba(14, 27, 46, 0.9);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      font-size: 13px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 16px;
    }
    .replay-card {
      background: rgba(var(--card-rgb), 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
      transition: all 0.2s ease;
    }
    .replay-card:hover {
      border-color: var(--accent);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.55), 0 0 16px rgba(var(--accent-rgb), 0.2);
      transform: translateY(-2px);
    }
    .replay-card.pinned {
      border-color: rgba(var(--amber-rgb), 0.7);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.5), 0 0 18px rgba(var(--amber-rgb), 0.22);
    }
    .pill {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
    }
    .pill-win {
      background: rgba(var(--accent-rgb), 0.18);
      color: var(--accent);
      border: 1px solid rgba(var(--accent-rgb), 0.4);
    }
    .pill-loss {
      background: rgba(244, 63, 94, 0.18);
      color: #fda4af;
      border: 1px solid rgba(244, 63, 94, 0.4);
    }
    .pill-star {
      background: rgba(var(--amber-rgb), 0.16);
      color: var(--amber);
      border: 1px solid rgba(var(--amber-rgb), 0.45);
      box-shadow: 0 0 10px rgba(var(--amber-rgb), 0.2);
    }
  </style>
</head>
<body>
  <!-- Fixed Centered Transparent HUD Theme Watermark -->
  <div id="vault-watermark-bg" class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <header>
    <div class="header-inner">
      <div class="brand">
        <a href="https://silphscopepvp.com" style="display:inline-flex;align-items:center;gap:12px;text-decoration:none;color:inherit" title="SilphScopePvP.com">
          <div class="dialga-crest-badge">
            <img src="/favicon.svg" alt="SilphScope PvP" style="width:36px;height:36px;border-radius:10px;display:block" />
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-weight:900;letter-spacing:-0.4px;font-size:17px;color:var(--text)">SilphScope <span style="color:var(--accent)">DVR</span></span>
              <span style="font-size:10px;font-family:'JetBrains Mono',monospace;font-weight:800;text-transform:uppercase;color:var(--amber);border:1px solid rgba(var(--amber-rgb),0.45);background:rgba(var(--amber-rgb),0.12);padding:2px 8px;border-radius:999px">v10.55</span>
            </div>
            <p style="margin:2px 0 0;font-size:11px;color:var(--muted);font-weight:500">Cloud Replay Vault</p>
          </div>
        </a>
      </div>

      <!-- DVR Top Banner: Main Site, Companion, Download APK -->
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <a href="https://silphscopepvp.com/?view=home" class="btn-cta" style="background:var(--card-alt);border:1px solid var(--border);color:var(--text)">🏠 Main Site</a>
        <a href="https://silphscopepvp.com/?view=teams" class="btn-cta" style="background:var(--card-alt);border:1px solid var(--border);color:var(--amber)">⚔️ Companion</a>
        <a href="https://dl.silphscopepvp.com" class="btn-cta btn-cta-download">📱 Download APK</a>
      </div>
    </div>
  </header>

  <div class="container" style="padding:14px 20px;gap:12px">
    <!-- Top Bar: Public Trainer Lookup + Owner Login Toggle -->
    <div class="login-card" style="justify-content:space-between;padding:12px 16px;gap:10px">
      <div style="display:flex;gap:8px;flex:1;flex-wrap:wrap;align-items:center">
        <span style="font-size:13px;font-weight:800;color:var(--text)">👤 Trainer:</span>
        <input id="inp-user" type="text" placeholder="Enter Trainer ID (or Featured)" style="max-width:240px;padding:8px 12px;font-size:12px" onkeydown="if(event.key==='Enter')loadVault()" />
        <button class="primary" onclick="loadVault()" style="padding:8px 14px;font-size:12px">👁️ View</button>
        <button onclick="document.getElementById('inp-user').value='Featured';loadVault()" style="background:rgba(var(--amber-rgb),0.14);border-color:rgba(var(--amber-rgb),0.45);color:var(--amber);padding:8px 12px;font-size:12px">🌟 @Featured</button>
        <button onclick="copyVaultShareUrl()" title="Copy link to this trainer's DVR page" style="padding:8px 12px;font-size:12px">🔗 Share</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center" id="auth-header-controls">
        <button id="btn-toggle-login" onclick="toggleLoginPanel()" style="border-color:var(--accent);color:var(--accent)">🔐 Owner Login</button>
        <button id="btn-logout" onclick="logoutVault()" style="display:none;border-color:#f43f5e;color:#fb7185">🚪 Log Out</button>
      </div>
    </div>

    <!-- Collapsible Owner Login Card (2 Methods: Username/Token, Username/Password) -->
    <div class="login-card" id="owner-login-panel" style="display:none;flex-direction:column;align-items:stretch;gap:12px;border-color:var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn active" id="tab-token" onclick="setAuthTab('token')">🔑 Username + Token</button>
          <button class="tab-btn" id="tab-password" onclick="setAuthTab('password')">🔒 Username + Password</button>
        </div>
        <span style="font-size:11.5px;color:var(--muted)">Log in as the vault owner to view unstarred rolling battles, ⭐ Star/Pin battles, or change visibility.</span>
      </div>

      <!-- Tab 1: Username + Token / Unlock Key -->
      <div id="pane-token" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="inp-key" type="password" placeholder="Unlock Key / Token (SSPVP-PRO-XXXX-XXXX)" />
        <input id="inp-email" type="email" placeholder="Or Checkout Email" style="max-width:210px" />
        <button type="button" onclick="requestVaultClaimCode()" style="border-color:var(--accent);color:var(--accent)">📧 Send Code</button>
        <input id="inp-claim-code" type="text" inputmode="numeric" maxlength="6" placeholder="6-Digit Code" style="max-width:125px" />
        <button class="primary" onclick="loginWithToken()">🔓 Sign In with Token</button>
      </div>

      <!-- Tab 2: Username + Password -->
      <div id="pane-password" style="display:none;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="inp-password" type="password" placeholder="Vault Password for this Trainer ID" onkeydown="if(event.key==='Enter')loginWithPassword()" />
        <button class="primary" onclick="loginWithPassword()">🔓 Sign In with Password</button>
        <span style="font-size:11px;color:var(--text-dim);width:100%">Tip: First log in with your Unlock Key (or use the Android App Settings) to set your password.</span>
      </div>
    </div>

    <!-- Set / Change Password Modal Box (Owner Only) -->
    <div class="login-card" id="password-setup-box" style="display:none;border-color:var(--amber);background:var(--card);box-shadow:0 0 18px rgba(var(--amber-rgb),0.2)">
      <strong style="font-size:13px;color:var(--amber)">🔒 Set / Update Password for @<span id="pw-target-user"></span>:</strong>
      <input id="inp-new-password" type="password" placeholder="New Password (min 8 characters)" style="max-width:240px" />
      <button class="primary" onclick="saveNewPassword()">💾 Save Password</button>
      <button onclick="document.getElementById('password-setup-box').style.display='none'">Cancel</button>
    </div>

    <div class="stats-bar" id="stats-bar" style="display:none"></div>
    <div id="filter-bar" style="display:none;gap:8px;align-items:center;flex-wrap:wrap"></div>
    <div class="grid" id="replays-grid"></div>
  </div>

  <script>
    window.__SSPVP_VAULT_BOOT__ = ${safeJsonForScript({
      VAULT_THEME_PRESETS: WORKER_THEME_PRESETS,
      VAULT_WATERMARK_SVGS: vaultWatermarkMap,
    })};
  </script>
  <script>${VAULT_CLIENT_JS}</script>
</body>
</html>`;
}

async function computeHmacSha256Hex(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(secret || '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(String(payload || '')));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function renderDownloadLandingPage(origin, releaseInfo, apkDownloadUrl) {
  const ver = escapeHtml(releaseInfo.versionName || 'v10.55');
  const size = escapeHtml(releaseInfo.assetSizeMb || '');
  const directHref = escapeHtml(apkDownloadUrl || '?direct=1');
  const dlWatermarkMap = buildWorkerWatermarkSvgMap();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Download SilphScope PvP • Battle DVR, Auto-Logger &amp; Anti-Meta (${ver})</title>
  <meta name="description" content="Download SilphScope PvP for Android. Automated Battle DVR, zero-typing 3v3 battle logger with Log-Only Stealth Mode, ELO Anti-Meta builder, and an optional semi-transparent overlay with adjustable transparency." />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta id="meta-theme-color" name="theme-color" content="#050810" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050810;
      --bg-mid: #070d19;
      --card: #0b1526;
      --card-alt: #070d19;
      --card-rgb: 11, 21, 38;
      --border: #1e293b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-rgb: 56, 189, 248;
      --cyan: #7dd3fc;
      --amber: #facc15;
      --amber-hover: #fde047;
      --amber-rgb: 250, 204, 21;
      --text: #f8fafc;
      --text-dim: #94a3b8;
      --cta-text: #050810;
      --wm-opacity: 0.20;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 12% 8%, rgba(var(--accent-rgb), 0.09) 0%, transparent 34%),
        radial-gradient(circle at 88% 42%, rgba(var(--amber-rgb), 0.06) 0%, transparent 30%),
        linear-gradient(180deg, var(--bg) 0%, var(--bg-mid) 55%, var(--bg) 100%);
      background-attachment: fixed;
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 32px 16px;
      position: relative;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      overflow: hidden;
      opacity: var(--wm-opacity);
    }
    .fixed-watermark-bg.hidden {
      display: none !important;
    }
    .theme-watermark-svg {
      width: 520px;
      height: 520px;
      max-width: 90vw;
      max-height: 90vh;
    }
    .container {
      width: 100%;
      max-width: 760px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      position: relative;
      z-index: 1;
    }
    .header {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 9999px;
      background: rgba(var(--accent-rgb), 0.12);
      border: 1px solid rgba(var(--accent-rgb), 0.38);
      color: var(--accent);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font-size: 32px;
      font-weight: 900;
      line-height: 1.2;
      background: linear-gradient(135deg, var(--text) 35%, var(--accent) 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      margin: 0;
      color: var(--text-dim);
      font-size: 15px;
      line-height: 1.5;
      max-width: 580px;
    }
    .hero-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 28px 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
    }
    .btn-stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    @media (min-width: 600px) {
      .btn-stack {
        flex-direction: row;
      }
    }
    .btn-download {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 16px 20px;
      border-radius: 16px;
      background: linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 82%, var(--bg) 18%) 100%);
      color: var(--cta-text);
      text-decoration: none;
      font-weight: 900;
      font-size: 15px;
      box-shadow: 0 8px 24px rgba(var(--accent-rgb), 0.32);
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    .btn-download:hover {
      transform: translateY(-2px);
      filter: brightness(1.08);
    }
    .btn-subtext {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.85;
    }
    .btn-web {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 16px 20px;
      border-radius: 16px;
      background: rgba(var(--amber-rgb), 0.10);
      border: 1px solid rgba(var(--amber-rgb), 0.40);
      color: var(--amber);
      text-decoration: none;
      font-weight: 900;
      font-size: 15px;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .btn-web:hover {
      transform: translateY(-2px);
      background: rgba(var(--amber-rgb), 0.18);
    }
    .trust-section {
      background: var(--card-alt);
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      border-radius: 20px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .trust-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 900;
      color: var(--accent);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .trust-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }
    @media (min-width: 600px) {
      .trust-grid {
        grid-template-columns: 1fr 1fr;
      }
    }
    .trust-item {
      background: rgba(var(--card-rgb), 0.72);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      gap: 10px;
    }
    .trust-icon {
      font-size: 20px;
      line-height: 1;
    }
    .trust-title {
      font-size: 12px;
      font-weight: 800;
      color: var(--text);
      margin-bottom: 2px;
    }
    .trust-desc {
      font-size: 11px;
      color: var(--text-dim);
      line-height: 1.4;
      margin: 0;
    }
    .guide-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .guide-title {
      font-size: 13px;
      font-weight: 800;
      color: var(--amber);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .steps-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .step-item {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }
    .step-num {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      background: rgba(var(--accent-rgb), 0.15);
      border: 1px solid rgba(var(--accent-rgb), 0.40);
      color: var(--accent);
      font-size: 11px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .step-content {
      font-size: 12px;
      color: var(--text-dim);
      line-height: 1.5;
    }
    .step-content strong {
      color: var(--text);
    }
    .footer {
      text-align: center;
      font-size: 11px;
      color: var(--text-dim);
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px 0;
    }
    .footer a {
      color: var(--accent);
      text-decoration: none;
    }
    .footer a:hover {
      text-decoration: underline;
    }
    html.dl-light .hero-card,
    html.dl-light .guide-card,
    html.dl-light .trust-section,
    html.dl-light .trust-item {
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
    }
  </style>
</head>
<body>
  <div id="dl-watermark-bg" class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="container">
    <div class="header">
      <img src="/favicon.svg" alt="SilphScope PvP Icon" style="width:56px;height:56px;border-radius:14px;border:1px solid rgba(56,189,248,0.4);box-shadow:0 8px 24px rgba(0,0,0,0.45);" />
      <div class="badge">⚔️ Official Release • ${ver}</div>
      <h1>Download SilphScope PvP</h1>
      <p class="subtitle">
        Retroactive PvP Coaching, progressive damage training, Automated Battle DVR, all-time recency-weighted ELO Anti-Meta builder, and an optional Log-Only Stealth or minimal live reference overlay for Pokémon GO PvP.
      </p>
    </div>

    <div class="hero-card">
      <div class="btn-stack">
        <a href="${directHref}" class="btn-download">
          <span>📱 Download Android APK (${ver})</span>
          <span class="btn-subtext">${size ? size + ' • ' : ''}Direct Signed Build (minSdk 31)</span>
        </a>
        <a href="https://silphscopepvp.com/?view=teams" class="btn-web">
          <span>⚔️ Open SilphScope Companion</span>
          <span class="btn-subtext">iOS &amp; Desktop Ready • Team Builder, Logs, Meta &amp; IV Lab</span>
        </a>
      </div>
      <div style="text-align: center; font-size: 12px; color: var(--text-dim);">
        Prefer watching replays? Check out the <a href="https://dvr.silphscopepvp.com" style="color: var(--cyan); text-decoration: none; font-weight: bold;">Cloud DVR Replay Vault &rarr;</a>
      </div>
    </div>

    <!-- READ-ONLY SCREEN CAPTURE & STEALTH ARCHITECTURE -->
    <div class="trust-section">
      <div class="trust-header">
        <span>🛡️ Read-Only Screen Capture &amp; Log-Only Stealth Architecture</span>
      </div>
      <div class="trust-grid">
        <div class="trust-item">
          <div class="trust-icon">🛡️</div>
          <div>
            <div class="trust-title">Zero Game Injection</div>
            <p class="trust-desc">Never touches Pokémon GO&apos;s code, memory, or game files. Operates independently with zero server or packet interaction.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">👁️</div>
          <div>
            <div class="trust-title">Screen Pixels Only</div>
            <p class="trust-desc">Uses standard Android <code>MediaProjection</code>&mdash;the exact same passive visual technology used safely by Poke Genie &amp; Calcy IV since 2016.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🚫</div>
          <div>
            <div class="trust-title">No Automation or GPS</div>
            <p class="trust-desc">Zero macros, zero auto-tapping, and zero location spoofing. Includes Log-Only Stealth Mode (zero on-screen HUD) for clean match recording.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🔒</div>
          <div>
            <div class="trust-title">Open &amp; Verified Security</div>
            <p class="trust-desc">Android Keystore AES-256-GCM encryption, APK Signature Scheme v3 lineage, and verifiable release hashes.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- EXACT REFERENCE MATH + SMART REAL-TIME ESTIMATES -->
    <div class="trust-section">
      <div class="trust-header">
        <span>📐 Exact Game Math + Smart Real-Time Estimates</span>
      </div>
      <div class="trust-grid">
        <div class="trust-item">
          <div class="trust-icon">⚡</div>
          <div>
            <div class="trust-title">Exact Static Math &amp; Alt-Move Warnings</div>
            <p class="trust-desc">Move-count charts and turn alignments use exact Pokémon GO game math lookups, surfacing both your opponent&apos;s best-guess meta moveset and their riskiest alternate charged move.</p>
          </div>
        </div>
        <div class="trust-item">
          <div class="trust-icon">🎯</div>
          <div>
            <div class="trust-title">Smart Live Estimates + Deterministic Replay Review</div>
            <p class="trust-desc">Because GBL has lag, dropped frames, fast swaps, and hidden IVs, live HP and energy counters are high-precision estimates paired with frame-by-frame post-match DVR coaching.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 3-STEP INSTALL GUIDE -->
    <div class="guide-card">
      <div class="guide-title">📲 How to Install in 3 Easy Steps</div>
      <div class="steps-list">
        <div class="step-item">
          <div class="step-num">1</div>
          <div class="step-content">
            Tap <strong>"Download Android APK"</strong> above to save the signed release file to your device.
          </div>
        </div>
        <div class="step-item">
          <div class="step-num">2</div>
          <div class="step-content">
            If Chrome displays <em>"File might be harmful"</em>, tap <strong>Download anyway</strong>. (Android displays this standard precaution for all apps downloaded outside Google Play).
          </div>
        </div>
        <div class="step-item">
          <div class="step-num">3</div>
          <div class="step-content">
            Tap <strong>Open</strong> in your downloads, then tap <strong>Install</strong>. If prompted, toggle <em>"Allow from this source"</em>.
          </div>
        </div>
      </div>
    </div>

    <div class="footer">
      <div>
        <a href="https://silphscopepvp.com">silphscopepvp.com</a> &bull; 
        <a href="https://dvr.silphscopepvp.com">dvr.silphscopepvp.com</a> &bull; 
        <a href="https://github.com/sportsfan986/silphscope-pvp" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
      <div>
        Pokémon and Pokémon GO are trademarks of Nintendo, Creatures Inc., GAME FREAK inc., and Niantic, Inc. SilphScope PvP is an independent tactical assistant.
      </div>
    </div>
  </div>
  <script>
    (function () {
      const DL_THEMES = ${safeJsonForScript(WORKER_THEME_PRESETS)};
      const DL_WMS = ${safeJsonForScript(dlWatermarkMap)};
      const DEFAULT_ID = 'duel_scope_midnight';
      function readCk(name) {
        try {
          const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
          return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
        } catch (_) { return ''; }
      }
      function normId(raw) {
        const c = String(raw || '').trim();
        if (!c || c === 'amoled_cyan' || c === 'amoled_matrix' || c === 'slate') return DEFAULT_ID;
        if (c === 'instinct_light') return 'instinct_dark';
        if (c === 'valor_light') return 'valor_dark';
        if (c === 'mystic_dark') return 'mystic_light';
        if (c === 'sylveon_light') return 'sylveon_pink';
        return DL_THEMES[c] ? c : DEFAULT_ID;
      }
      const hasSignedCookie = Boolean(
        readCk('sspvp_vault_auth') === '1' ||
        readCk('sspvp_vault_session') ||
        readCk('sspvp_vault_user')
      );
      const tid = hasSignedCookie ? normId(readCk('sspvp_theme')) : DEFAULT_ID;
      const wmRaw = hasSignedCookie ? readCk('sspvp_watermark') : '';
      const wmOn = !(hasSignedCookie && (wmRaw === '0' || wmRaw.toLowerCase() === 'false'));
      const t = DL_THEMES[tid] || DL_THEMES[DEFAULT_ID];
      const root = document.documentElement;
      root.classList.toggle('dl-light', Boolean(t.isLight));
      root.style.setProperty('--bg', t.bg);
      root.style.setProperty('--bg-mid', t.bgMid || t.bg);
      root.style.setProperty('--card', t.card);
      root.style.setProperty('--card-alt', t.cardAlt);
      root.style.setProperty('--card-rgb', t.cardRgb);
      root.style.setProperty('--border', t.border);
      root.style.setProperty('--accent', t.accent);
      root.style.setProperty('--accent-hover', t.accentHover);
      root.style.setProperty('--accent-rgb', t.accentRgb);
      root.style.setProperty('--cyan', t.cyan);
      root.style.setProperty('--amber', t.amber);
      root.style.setProperty('--amber-hover', t.amberHover);
      root.style.setProperty('--amber-rgb', t.amberRgb);
      root.style.setProperty('--text', t.text);
      root.style.setProperty('--text-dim', t.textDim);
      root.style.setProperty('--cta-text', t.ctaText);
      root.style.setProperty('--wm-opacity', String(t.wmAlpha || 0.20));
      const mc = document.getElementById('meta-theme-color');
      if (mc) mc.setAttribute('content', t.bg);
      const wmEl = document.getElementById('dl-watermark-bg');
      if (wmEl) {
        if (wmOn && DL_WMS[t.id]) {
          wmEl.innerHTML = DL_WMS[t.id];
          wmEl.classList.remove('hidden');
        } else {
          wmEl.classList.add('hidden');
        }
      }
    })();
  </script>
</body>
</html>`;
}

async function verifyStripeWebhookSignature(request, rawBody, env) {
  const secret = (env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      ok: false,
      error: 'STRIPE_WEBHOOK_SECRET is not configured on Worker.',
    };
  }
  const sigHeader = (request.headers.get('Stripe-Signature') || '').trim();
  if (!sigHeader) {
    return { ok: false, error: 'Missing Stripe-Signature header.' };
  }
  const parts = sigHeader.split(',').map((p) => p.trim());
  let timestamp = '';
  const v1Sigs = [];
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) v1Sigs.push(v.toLowerCase());
  }
  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || v1Sigs.length === 0) {
    return { ok: false, error: 'Malformed Stripe-Signature header.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) {
    return { ok: false, error: 'Stripe webhook timestamp outside 300s tolerance window.' };
  }
  const expectedSig = await computeHmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  const matched = v1Sigs.some((candidate) => timingSafeEqualStr(candidate, expectedSig));
  if (!matched) {
    return { ok: false, error: 'Invalid Stripe webhook HMAC signature.' };
  }
  return { ok: true };
}

async function verifyBmcWebhookSignature(request, rawBody, env) {
  const secret = (env.BMC_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      ok: false,
      error: 'BMC_WEBHOOK_SECRET is not configured on Worker.',
    };
  }
  const sigHeader = (
    request.headers.get('x-signature-sha256') ||
    request.headers.get('x-bmc-signature') ||
    ''
  )
    .trim()
    .toLowerCase();
  if (!sigHeader) {
    return { ok: false, error: 'Missing Buy Me a Coffee x-signature-sha256 header.' };
  }
  const expectedSig = await computeHmacSha256Hex(secret, rawBody);
  if (!timingSafeEqualStr(sigHeader, expectedSig)) {
    return { ok: false, error: 'Invalid Buy Me a Coffee webhook HMAC signature.' };
  }
  return { ok: true };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Enforce HTTPS redirect on all official silphscopepvp.com domains
    if (
      url.protocol === 'http:' &&
      (url.hostname === 'silphscopepvp.com' || url.hostname.endsWith('.silphscopepvp.com'))
    ) {
      return new Response(null, {
        status: 301,
        headers: buildSecurityHeaders({
          Location: `https://${url.host}${url.pathname}${url.search}`,
        }),
      });
    }

    if (request.method === 'OPTIONS') {
      const isPublicStreamOrAsset =
        path.startsWith('/v1/replays/stream/') ||
        path === '/v1/replays/featured' ||
        path === '/v1/meta/crowd-elo' ||
        path === '/v1/coach-model' ||
        path === '/v1/version/latest' ||
        path === '/v1/sprites/proxy' ||
        path === '/overlay.html';
      const corsOrigin = resolveAllowedCorsOrigin(request, !isPublicStreamOrAsset);
      const optHeaders = {
        'Access-Control-Allow-Origin': corsOrigin,
        Vary: 'Origin',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers':
          'Content-Type, Authorization, X-SilphScope-Client-Key, X-Trainer-Screen-Name, X-SilphScope-Unlock-Key, X-Vault-Session, X-Vault-Password, X-Device-Hash, X-Device-Ingest-Token, X-Claim-Email, Range',
        'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
      };
      if (!isPublicStreamOrAsset && corsOrigin !== '*') {
        optHeaders['Access-Control-Allow-Credentials'] = 'true';
      }
      return new Response(null, {
        status: 204,
        headers: buildSecurityHeaders(optHeaders),
      });
    }

    const store = getStorageAdapter(env);

    // 0a. Instant 1-Click APK Download Subdomain (`dl.silphscopepvp.com` or `/download` / `/apk`)
    const isGetOrHead = request.method === 'GET' || request.method === 'HEAD';

    // 0a-pwa. Instant PWA Manifest, Service Worker & App Icons (SilphScope DVR)
    if (isGetOrHead && (path === '/manifest.json' || path === '/manifest.webmanifest')) {
      const manifestObj = {
        name: 'SilphScope DVR',
        short_name: 'SilphScope DVR',
        description: 'Automated Battle DVR Replay Vault, Auto-Logger & ELO Anti-Meta Builder for Pokémon GO PvP.',
        start_url: '/?view=vault',
        scope: '/',
        display: 'standalone',
        background_color: '#050810',
        theme_color: '#050810',
        orientation: 'any',
        categories: ['games', 'utilities', 'entertainment'],
        icons: [
          { src: '/pwa-icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: '/pwa-icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
          { src: '/pwa-icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: '108x108', type: 'image/svg+xml', purpose: 'any' }
        ],
        shortcuts: [
          { name: 'Cloud DVR Vault', short_name: 'DVR Vault', description: 'Watch battle recordings with an optional semi-transparent replay overlay', url: '/?view=vault', icons: [{ src: '/pwa-icon-192.svg', sizes: '192x192' }] },
          { name: 'SilphScope Companion', short_name: 'Companion', description: 'Team Builder, Battle Logs, ELO Meta & IV Lab', url: '/?view=teams', icons: [{ src: '/pwa-icon-192.svg', sizes: '192x192' }] }
        ]
      };
      return new Response(JSON.stringify(manifestObj, null, 2), {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=3600',
        }),
      });
    }

    if (isGetOrHead && path === '/sw.js') {
      const swCode = `// SilphScope DVR PWA Service Worker (v10.30)
const CACHE_NAME = 'silphscope-dvr-pwa-v1030';
const STATIC_ASSETS = ['/', '/index.html', '/manifest.json', '/manifest.webmanifest', '/favicon.svg', '/pwa-icon-192.svg', '/pwa-icon-512.svg', '/overlay.html'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(STATIC_ASSETS).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => k !== CACHE_NAME && caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.pathname.startsWith('/v1/') || u.pathname.startsWith('/api') || u.hostname.includes('stripe.com') || u.hostname.includes('buymeacoffee.com') || e.request.headers.has('range') || e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res && res.status === 200) { const cl = res.clone(); caches.open(CACHE_NAME).then((c) => c.put('/index.html', cl)).catch(() => {}); } return res; }).catch(() => caches.match('/index.html') || caches.match('/'))); return; }
  e.respondWith(fetch(e.request).then((res) => { if (res && res.status === 200 && res.type === 'basic') { const cl = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl)).catch(() => {}); } return res; }).catch(() => caches.match(e.request)));
});`;
      return new Response(swCode, {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Service-Worker-Allowed': '/',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        }),
      });
    }

    if (
      isGetOrHead &&
      (path === '/pwa-icon-192.svg' || path === '/pwa-icon-512.svg' || path === '/favicon.svg')
    ) {
      const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="192" height="192">
  <defs>
    <linearGradient id="c2bWkrL" x1="25" y1="83" x2="38" y2="21" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#2563EB" />
    </linearGradient>
    <linearGradient id="c2bWkrR" x1="70" y1="21" x2="78" y2="81" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FACC15" />
      <stop offset="55%" stop-color="#F97316" />
      <stop offset="100%" stop-color="#EF4444" />
    </linearGradient>
  </defs>
  <rect width="108" height="108" rx="24" fill="#08101D" />
  <rect width="106" height="106" x="1" y="1" rx="23" fill="none" stroke="#1E3A5F" stroke-width="1.2" />
  <circle cx="54" cy="54" r="36" fill="#0B1526" stroke="#1E293B" stroke-width="2" />
  <path d="M33,83.3 A36,36 0 0,1 38,21.8" fill="none" stroke="url(#c2bWkrL)" stroke-width="4.8" stroke-linecap="round" />
  <path d="M70,21.8 A36,36 0 0,1 77.5,81" fill="none" stroke="url(#c2bWkrR)" stroke-width="4.8" stroke-linecap="round" />
  <path d="M47,14 L61,25 M61,14 L47,25" stroke="#FACC15" stroke-width="3" stroke-linecap="round" />
  <circle cx="54" cy="19.5" r="1.6" fill="#FEF08A" />
  <circle cx="40.5" cy="19.5" r="2.6" fill="#38BDF8" />
  <circle cx="67.5" cy="19.5" r="2.6" fill="#EF4444" />
  <rect x="37.6" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="49.4" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="61.2" y="37.6" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="37.6" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#22C55E" />
  <rect x="49.4" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="61.2" y="49.4" width="9.2" height="9.2" rx="2.4" fill="#EF4444" />
  <rect x="37.6" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#38BDF8" />
  <rect x="49.4" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569" />
  <rect x="61.2" y="61.2" width="9.2" height="9.2" rx="2.4" fill="#475569" />
  <path d="M54,85 L58.5,87.5 L58.5,91.5 L54,94.5 L49.5,91.5 L49.5,87.5 Z" fill="#0E2038" stroke="#38BDF8" stroke-width="1.6" stroke-linejoin="round" />
  <circle cx="76.5" cy="80.5" r="5.4" fill="#DC2626" stroke="#FCA5A5" stroke-width="1.8" />
  <circle cx="76.5" cy="80.5" r="2.2" fill="#FFFFFF" />
</svg>`;
      return new Response(svgIcon, {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'image/svg+xml',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=86400',
        }),
      });
    }
    async function loadR2LatestReleaseManifest(envObj) {
      if (!envObj || !envObj.REPLAY_BUCKET) return null;
      try {
        const obj = await envObj.REPLAY_BUCKET.get('releases/latest.json');
        if (!obj) return null;
        const raw = await obj.json();
        if (!raw || typeof raw !== 'object') return null;
        const tagRaw = String(raw.tagName || raw.tag_name || '').trim();
        const verMatch = tagRaw.match(/v?(\d+\.\d+)/i);
        const tagName = verMatch ? `v${verMatch[1]}` : tagRaw;
        if (!tagName || !raw.r2Key) return null;
        return {
          tagName,
          versionName: String(raw.versionName || tagName.replace(/^v/i, '')).trim(),
          versionCode: Number(raw.versionCode) || parseSemanticVersionCode(tagName),
          releaseTitle: String(raw.releaseTitle || `SilphScope PvP ${tagName}`).trim(),
          publishedAt: raw.publishedAt || null,
          r2Key: String(raw.r2Key).trim(),
          apkFileName: String(raw.apkFileName || `silphscope-pvp-${tagName}.apk`).trim(),
          apkSize: Number(raw.apkSize) || 0,
          releaseNotesUrl: String(raw.releaseNotesUrl || 'https://silphscopepvp.com/?view=roadmap').trim(),
          highlights: Array.isArray(raw.highlights) ? raw.highlights.slice(0, 5) : [],
        };
      } catch (_) {
        return null;
      }
    }

    if (isGetOrHead && path === '/v1/version/latest') {
      try {
        const pinnedTag = String(env.PINNED_RELEASE_TAG || '').trim();
        const ghReleaseApiUrl = pinnedTag
          ? `https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/tags/${encodeURIComponent(pinnedTag)}`
          : 'https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/latest';
        const ghHeaders = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'SilphScope-PvP-Version-Check/10.55',
        };
        if (env.GITHUB_PUBLIC_READ_TOKEN) {
          ghHeaders.Authorization = `Bearer ${env.GITHUB_PUBLIC_READ_TOKEN}`;
        }
        let ghPayload = null;
        let ghStatus = 502;
        try {
          let ghRes = await fetch(
            ghReleaseApiUrl,
            {
              headers: ghHeaders,
              cf: { cacheTtl: 60, cacheEverything: true },
            }
          );
          if (ghRes.status === 401 && ghHeaders.Authorization) {
            delete ghHeaders.Authorization;
            ghRes = await fetch(
              ghReleaseApiUrl,
              {
                headers: ghHeaders,
                cf: { cacheTtl: 60, cacheEverything: true },
              }
            );
          }
          ghStatus = ghRes.status;
          if (ghRes.ok) {
            const release = await ghRes.json();
            const rawTag = String(release.tag_name || release.name || '').trim();
            const verMatch = rawTag.match(/v?(\d+\.\d+)/i);
            const latestVersion = verMatch ? `v${verMatch[1]}` : rawTag;
            const versionName = latestVersion.replace(/^v/i, '');
            const versionCode = parseSemanticVersionCode(latestVersion);
            ghPayload = {
              ok: true,
              latestVersion,
              tagName: latestVersion,
              tag_name: latestVersion,
              versionName,
              versionCode,
              releaseTitle: String(release.name || latestVersion).trim(),
              publishedAt: release.published_at || null,
              releaseNotesUrl: String(
                release.html_url || 'https://github.com/sportsfan986/silphscope-pvp/releases/latest'
              ).trim(),
              highlights: extractReleaseHighlightsFromBody(release.body || '', 5),
              downloadUrl: 'https://dl.silphscopepvp.com/direct',
            };
          }
        } catch (_) {}

        let outPayload = ghPayload;
        if (!outPayload) {
          const r2Rel = await loadR2LatestReleaseManifest(env);
          const r2MatchesPinned =
            !pinnedTag || (r2Rel && r2Rel.tagName.toLowerCase() === pinnedTag.toLowerCase());
          if (r2Rel && r2MatchesPinned) {
            outPayload = {
              ok: true,
              latestVersion: r2Rel.tagName,
              tagName: r2Rel.tagName,
              tag_name: r2Rel.tagName,
              versionName: r2Rel.versionName,
              versionCode: r2Rel.versionCode,
              releaseTitle: r2Rel.releaseTitle,
              publishedAt: r2Rel.publishedAt,
              releaseNotesUrl: r2Rel.releaseNotesUrl,
              highlights: r2Rel.highlights,
              downloadUrl: 'https://dl.silphscopepvp.com/direct',
            };
          }
        }

        if (!outPayload) {
          return jsonResponse(
            { ok: false, error: `GitHub release lookup failed (${ghStatus})` },
            502,
            request,
            false
          );
        }
        return new Response(
          request.method === 'HEAD' ? null : JSON.stringify(outPayload, null, 2),
          {
            status: 200,
            headers: buildSecurityHeaders({
              'Content-Type': 'application/json; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=60',
            }),
          }
        );
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err?.message || 'GitHub release lookup unavailable' },
          502,
          request,
          false
        );
      }
    }

    if (isGetOrHead && path === '/v1/meta/crowd-elo') {
      if (!env.SYNC_DB) {
        return jsonResponse(
          { ok: false, error: 'SYNC_DB (Cloudflare D1) is not configured on this Worker.' },
          500,
          request,
          false
        );
      }
      const reqLeague = String(url.searchParams.get('league') || 'GREAT LEAGUE')
        .trim()
        .toUpperCase()
        .slice(0, 64) || 'GREAT LEAGUE';
      const reqSeason = String(url.searchParams.get('seasonId') || computeGblSeasonId(Date.now()))
        .trim()
        .slice(0, 32);
      const reqMode =
        String(url.searchParams.get('combatMode') || 'gbl').trim().toLowerCase() === 'show6'
          ? 'show6'
          : 'gbl';
      const reqElo = sanitizeUserEloValue(url.searchParams.get('elo'));
      const eloBucketKey = reqElo !== null ? String(Math.round(reqElo / 50) * 50) : 'ALL';

      const cacheUrl = new URL(request.url);
      cacheUrl.search = `?league=${encodeURIComponent(reqLeague)}&seasonId=${encodeURIComponent(
        reqSeason
      )}&combatMode=${encodeURIComponent(reqMode)}&eloBucket=${encodeURIComponent(eloBucketKey)}`;
      const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
      const edgeCache = caches?.default;
      if (edgeCache) {
        try {
          const cachedResp = await edgeCache.match(cacheKey);
          if (cachedResp) {
            return new Response(request.method === 'HEAD' ? null : cachedResp.body, {
              status: 200,
              headers: buildSecurityHeaders({
                'Content-Type': 'application/json; charset=utf-8',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'public, max-age=600',
                'X-SilphScope-Cache': 'HIT',
              }),
            });
          }
        } catch (_) {}
      }

      try {
        const summary = await buildCrowdEloMetaSummaryFromD1(env.SYNC_DB, {
          league: reqLeague,
          seasonId: reqSeason,
          combatMode: reqMode,
          targetElo: reqElo,
        });
        const bodyJson = JSON.stringify(summary);
        const respHeaders = buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=600',
          'X-SilphScope-Cache': 'MISS',
        });
        const resp = new Response(request.method === 'HEAD' ? null : bodyJson, {
          status: 200,
          headers: respHeaders,
        });
        if (edgeCache && request.method === 'GET' && ctx?.waitUntil) {
          ctx.waitUntil(
            edgeCache.put(
              cacheKey,
              new Response(bodyJson, {
                status: 200,
                headers: {
                  'Content-Type': 'application/json; charset=utf-8',
                  'Cache-Control': 'public, max-age=600',
                },
              })
            )
          );
        }
        return resp;
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err?.message || 'Crowd ELO meta query failed' },
          500,
          request,
          false
        );
      }
    }

    if (isGetOrHead && path === '/v1/sprites/proxy') {
      const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
      if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
        return jsonResponse({ ok: false, error: 'Invalid sprite slug.' }, 400, request, false);
      }
      const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      if (edgeCache) {
        try {
          const cached = await edgeCache.match(cacheKey);
          if (cached) {
            return new Response(request.method === 'HEAD' ? null : cached.body, {
              status: 200,
              headers: buildSecurityHeaders({
                'Content-Type': 'image/png',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'public, max-age=604800',
                'X-SilphScope-Cache': 'HIT',
              }),
            });
          }
        } catch (_) {}
      }
      const candidates = [
        `https://play.pokemonshowdown.com/sprites/home/${slug}.png`,
        `https://play.pokemonshowdown.com/sprites/dex/${slug}.png`,
      ];
      for (const spriteUrl of candidates) {
        try {
          const up = await fetch(spriteUrl, {
            cf: { cacheTtl: 604800, cacheEverything: true },
          });
          if (up.ok) {
            const buf = await up.arrayBuffer();
            if (buf.byteLength > 64) {
              if (edgeCache && request.method === 'GET' && ctx?.waitUntil) {
                ctx.waitUntil(
                  edgeCache.put(
                    cacheKey,
                    new Response(buf.slice(0), {
                      status: 200,
                      headers: {
                        'Content-Type': 'image/png',
                        'Cache-Control': 'public, max-age=604800',
                      },
                    })
                  )
                );
              }
              return new Response(request.method === 'HEAD' ? null : buf, {
                status: 200,
                headers: buildSecurityHeaders({
                  'Content-Type': 'image/png',
                  'Access-Control-Allow-Origin': '*',
                  'Cache-Control': 'public, max-age=604800',
                  'X-SilphScope-Cache': 'MISS',
                }),
              });
            }
          }
        } catch (_) {}
      }
      return new Response('Sprite not found', {
        status: 404,
        headers: buildSecurityHeaders({ 'Access-Control-Allow-Origin': '*' }),
      });
    }

    if (
      isGetOrHead &&
      (url.hostname === 'dl.silphscopepvp.com' || path === '/download' || path === '/apk' || path.endsWith('.apk'))
    ) {
      const pinnedTag = String(env.PINNED_RELEASE_TAG || '').trim();
      const ghReleaseApiUrl = pinnedTag
        ? `https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/tags/${encodeURIComponent(pinnedTag)}`
        : 'https://api.github.com/repos/sportsfan986/silphscope-pvp/releases/latest';
      let apkUrl = pinnedTag
        ? `https://github.com/sportsfan986/silphscope-pvp/releases/download/${encodeURIComponent(pinnedTag)}/silphscope-pvp-${encodeURIComponent(pinnedTag)}.apk`
        : 'https://github.com/sportsfan986/silphscope-pvp/releases/latest';
      const releaseInfo = {
        versionName: 'v10.55',
        releaseTitle: 'SilphScope PvP v10.55',
        publishedAt: '',
        assetSizeMb: '',
      };
      if (pinnedTag) {
        releaseInfo.versionName = pinnedTag;
        releaseInfo.releaseTitle = `SilphScope PvP ${pinnedTag}`;
      }
      let ghOk = false;
      let ghVersionCode = 0;
      try {
        const ghRes = await fetch(
          ghReleaseApiUrl,
          {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'SilphScope-PvP-Download-Redirect/7.13',
            },
            cf: { cacheTtl: 60, cacheEverything: true },
          }
        );
        if (ghRes.ok) {
          ghOk = true;
          const release = await ghRes.json();
          if (release.tag_name) {
            releaseInfo.versionName = release.tag_name;
            ghVersionCode = parseSemanticVersionCode(release.tag_name);
          }
          if (release.name) releaseInfo.releaseTitle = release.name;
          if (release.published_at) releaseInfo.publishedAt = release.published_at.split('T')[0];
          const apkAsset = (release.assets || []).find(
            (a) => a && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
          );
          if (apkAsset && apkAsset.browser_download_url) {
            apkUrl = apkAsset.browser_download_url;
            if (apkAsset.size) {
              releaseInfo.assetSizeMb = (apkAsset.size / (1024 * 1024)).toFixed(1) + ' MB';
            }
          } else if (release.html_url) {
            apkUrl = release.html_url;
          }
        }
      } catch (_) {}

      let r2Rel = null;
      let useR2 = false;
      if (!ghOk) {
        r2Rel = await loadR2LatestReleaseManifest(env);
        const r2MatchesPinned =
          !pinnedTag || (r2Rel && r2Rel.tagName.toLowerCase() === pinnedTag.toLowerCase());
        useR2 = Boolean(r2Rel && r2Rel.r2Key && r2MatchesPinned);
        if (useR2) {
          releaseInfo.versionName = r2Rel.tagName || `v${r2Rel.versionName}`;
          releaseInfo.releaseTitle = r2Rel.releaseTitle || `SilphScope PvP ${releaseInfo.versionName}`;
          if (r2Rel.publishedAt) releaseInfo.publishedAt = String(r2Rel.publishedAt).split('T')[0];
          if (r2Rel.apkSize > 0) {
            releaseInfo.assetSizeMb = (r2Rel.apkSize / (1024 * 1024)).toFixed(1) + ' MB';
          }
        }
      }

      const isDirectDownload =
        url.searchParams.get('direct') === '1' ||
        url.searchParams.get('direct') === 'true' ||
        path === '/direct' ||
        path === '/latest' ||
        path === '/apk' ||
        path.endsWith('.apk');

      if (isDirectDownload) {
        if (useR2 && env.REPLAY_BUCKET) {
          const r2Obj =
            request.method === 'HEAD'
              ? await env.REPLAY_BUCKET.head(r2Rel.r2Key)
              : await env.REPLAY_BUCKET.get(r2Rel.r2Key);
          if (r2Obj) {
            const dlHeaders = {
              'Content-Type': 'application/vnd.android.package-archive',
              'Content-Disposition': `attachment; filename="${r2Rel.apkFileName}"`,
              'Content-Length': String(r2Obj.size),
              'Cache-Control': 'public, max-age=300',
            };
            if (r2Obj.httpEtag) dlHeaders.ETag = r2Obj.httpEtag;
            return new Response(request.method === 'HEAD' ? null : r2Obj.body, {
              status: 200,
              headers: buildSecurityHeaders(dlHeaders),
            });
          }
        }
        return new Response(null, {
          status: 302,
          headers: buildSecurityHeaders({
            Location: apkUrl,
            'Cache-Control': 'public, max-age=60',
          }),
        });
      }

      // Render high-converting 100% TOS-Safe Android Download Landing Page
      const directDownloadHref =
        url.hostname === 'dl.silphscopepvp.com' ? '/direct' : '/download?direct=1';

      return new Response(
        request.method === 'HEAD'
          ? null
          : renderDownloadLandingPage(url.origin, releaseInfo, directDownloadHref),
        {
          status: 200,
          headers: buildSecurityHeaders(
            {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'public, max-age=60',
            },
            true
          ),
        }
      );
    }

    // 0-claim. Stripe Checkout Session Claim Page (`GET /claim?session_id=cs_...`)
    if (isGetOrHead && path === '/claim') {
      const claimNonce = generateSecureSaltHex(16);
      const claimCsp = STRICT_SPA_CSP_HEADER.replace(
        "script-src 'self';",
        `script-src 'self' 'nonce-${claimNonce}';`
      );
      const claimHeaders = buildSecurityHeaders(
        {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          Pragma: 'no-cache',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': claimCsp,
        },
        true
      );
      const sessionId = String(url.searchParams.get('session_id') || '').trim();
      if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(sessionId)) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'invalid', nonce: claimNonce }),
          { status: 400, headers: claimHeaders }
        );
      }
      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'claim_page',
        getClientIp(request),
        40,
        600
      );
      if (!rl.allowed) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'rate_limited', nonce: claimNonce }),
          { status: 429, headers: claimHeaders }
        );
      }
      const rawSess = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(`stripe_session_license/${sessionId}`, { type: 'text' })
        : null;
      let mappedKey = '';
      if (rawSess) {
        try {
          const parsed = JSON.parse(rawSess);
          mappedKey = String((parsed && parsed.key) || '').trim();
        } catch (_) {
          mappedKey = String(rawSess).trim();
        }
      }
      if (!mappedKey) {
        const attempt = Math.max(0, Math.min(25, Number(url.searchParams.get('attempt')) || 0));
        return new Response(
          request.method === 'HEAD'
            ? null
            : renderStripeClaimPage({
                state: attempt < 20 ? 'pending' : 'timeout',
                sessionId,
                nextAttempt: attempt + 1,
                nonce: claimNonce,
              }),
          { status: 200, headers: claimHeaders }
        );
      }
      const lic = await loadLicenseByKey(env.TELEMETRY_KV, mappedKey);
      if (!lic || lic.revoked) {
        return new Response(
          request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'not_found', nonce: claimNonce }),
          { status: 404, headers: claimHeaders }
        );
      }
      if (request.method === 'GET' && !lic.claimPageViewedAt && env.TELEMETRY_KV) {
        lic.claimPageViewedAt = new Date().toISOString();
        ctx.waitUntil(saveLicenseRecord(env.TELEMETRY_KV, lic));
      }
      return new Response(
        request.method === 'HEAD' ? null : renderStripeClaimPage({ state: 'ready', lic, sessionId, nonce: claimNonce }),
        { status: 200, headers: claimHeaders }
      );
    }

    // 0. Public Cloud DVR Replay Vault Web Portal (`GET /` on dvr.*, or `GET /vault`, `GET /vault/:user`, `GET /u/:user`)
    const isMainMarketingHost =
      url.hostname === 'silphscopepvp.com' || url.hostname === 'www.silphscopepvp.com';
    if (
      isGetOrHead &&
      ((!isMainMarketingHost && path === '/') ||
        path === '/vault' ||
        path === '/replays' ||
        path.startsWith('/vault/') ||
        path.startsWith('/u/'))
    ) {
      return new Response(request.method === 'HEAD' ? null : renderVaultDashboardPage(url.origin), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 0a-2. Marketing Website & SilphScope Companion Edge Proxy on `silphscopepvp.com` / `www.silphscopepvp.com`
    if (
      isGetOrHead &&
      isMainMarketingHost &&
      !path.startsWith('/v1/') &&
      !path.startsWith('/watch/') &&
      path !== '/overlay.html' &&
      path !== '/health'
    ) {
      const cleanRelPath = path.replace(/^\/silphscope-pvp(\/|$)/, '/');
      const isHtmlRoute =
        cleanRelPath === '/' ||
        cleanRelPath === '/index.html' ||
        cleanRelPath === '/home' ||
        cleanRelPath === '/vault' ||
        cleanRelPath === '/guide' ||
        cleanRelPath === '/compare' ||
        cleanRelPath === '/app' ||
        cleanRelPath.endsWith('.html');
      const webOrigin = String(env.WEB_ORIGIN || 'https://silphscope-pvp.pages.dev').replace(/\/+$/, '');
      const targetWebUrl =
        cleanRelPath === '/' ||
        cleanRelPath === '/home' ||
        cleanRelPath === '/vault' ||
        cleanRelPath === '/guide' ||
        cleanRelPath === '/compare' ||
        cleanRelPath === '/app'
          ? `${webOrigin}/index.html`
          : `${webOrigin}${cleanRelPath}`;
      const ghResp = await fetch(targetWebUrl, {
        headers: {
          'User-Agent': 'SilphScope-Edge-Proxy/9.62',
          Accept: request.headers.get('Accept') || '*/*',
        },
        cf: { cacheTtl: cleanRelPath.startsWith('/assets/') ? 86400 : 60, cacheEverything: true },
      });
      const respHeaders = new Headers(ghResp.headers);
      respHeaders.set('Access-Control-Allow-Origin', resolveAllowedCorsOrigin(request, true));
      respHeaders.set('Vary', 'Origin');
      const secHeaders = buildSecurityHeaders(
        isHtmlRoute
          ? {
              'Cache-Control': 'no-cache, must-revalidate',
              'Content-Security-Policy': STRICT_SPA_CSP_HEADER,
            }
          : {},
        isHtmlRoute
      );
      for (const [hk, hv] of Object.entries(secHeaders)) {
        respHeaders.set(hk, hv);
      }
      return new Response(request.method === 'HEAD' ? null : ghResp.body, {
        status: ghResp.status,
        headers: respHeaders,
      });
    }

    // 0b. Exact In-App HUD WebView Asset (`GET /overlay.html`)
    if (isGetOrHead && path === '/overlay.html') {
      return new Response(request.method === 'HEAD' ? null : OVERLAY_HTML, {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 1. Public Health Check (detailed metrics require ADMIN_API_KEY)
    if (request.method === 'GET' && path === '/v1/health') {
      const isAdmin = verifyAdminAuth(request, env).ok;
      if (!isAdmin) {
        return jsonResponse({
          ok: true,
          service: 'silphscope-telemetry-worker',
          version: env.WORKER_VERSION || '7.1.6',
          timestamp: new Date().toISOString(),
        });
      }
      const r2Stats = await getGlobalR2Stats(env.TELEMETRY_KV);
      const maxGb = Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0;
      return jsonResponse({
        ok: true,
        service: 'silphscope-telemetry-worker',
        version: env.WORKER_VERSION || '7.1.6',
        storageBackend: store.backend,
        r2ReplayBucketBound: Boolean(env.REPLAY_BUCKET),
        r2GlobalUsedMb: Number((r2Stats.totalBytes / (1024 * 1024)).toFixed(2)),
        r2GlobalMaxGb: maxGb,
        r2TotalReplays: r2Stats.totalReplays,
        clientKeyConfigured: Boolean((env.CLIENT_INGEST_KEY || '').trim()),
        adminKeyConfigured: Boolean((env.ADMIN_API_KEY || '').trim()),
        telegramConfigured: Boolean(
          (env.TELEGRAM_BOT_TOKEN || '').trim() && (env.TELEGRAM_CHAT_ID || '').trim()
        ),
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Always-On Lower-Resolution Battle Telemetry Ingest (`POST /v1/telemetry`)
    if (request.method === 'POST' && path === '/v1/telemetry') {
      const auth = await verifyClientAuth(request, env);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
      const { screenName } = auth;

      const memRl = checkMemoryRateLimit(
        'telemetry_mem',
        `${getClientIp(request)}_${screenName}`,
        60,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse({ ok: false, error: 'Rate limit exceeded for telemetry ingest.' }, 429);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
      }

      const jsonlPayload = typeof body.jsonl === 'string' ? body.jsonl.trim() : '';
      if (!jsonlPayload) {
        return jsonResponse({ ok: false, error: 'Missing or empty `jsonl` field.' }, 400);
      }
      if (jsonlPayload.length > 16 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: 'Telemetry batch exceeds 16 MiB limit.' }, 413);
      }

      const now = new Date();
      const dateFolder = now.toISOString().slice(0, 10);
      const batchId = sanitizeId(
        body.batchId || `${now.toISOString().replace(/[:.]/g, '-')}_${screenName}`
      );
      const recordCount = Number(body.recordCount) || jsonlPayload.split('\n').filter(Boolean).length;
      const appVersion = String(body.appVersion || 'unknown').slice(0, 32);
      const versionCode = Number(body.versionCode) || 0;
      const deviceId = sanitizeId(body.deviceId || 'unknown');

      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const regChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { available: true, ownedByCaller: false, record: null };
      const isTrustedTelemetrySender = Boolean(
        auth.isValidDeviceToken || regChk.ownedByCaller || !regChk.record
      );

      let dailyTuningConfig = null;
      if (env.TELEMETRY_KV) {
        try {
          const rawCfg = await env.TELEMETRY_KV.get('daily_tuning_config/latest');
          if (rawCfg) {
            dailyTuningConfig = JSON.parse(rawCfg);
          }
        } catch (_) {}
      }

      if (!isTrustedTelemetrySender) {
        const qRl = checkMemoryRateLimit('telemetry_quarantine', getClientIp(request), 6, 600);
        if (!qRl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for telemetry ingest.' }, 429);
        }
        const quarantineKey = `quarantine/batches/${dateFolder}/${batchId}.jsonl`;
        await store.put(quarantineKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata: {
            screenName,
            deviceId,
            appVersion,
            versionCode: String(versionCode),
            recordCount: String(recordCount),
            uploadedAt: now.toISOString(),
            quarantined: 'true',
          },
        });
        return jsonResponse({
          ok: true,
          screenName,
          batchId,
          key: quarantineKey,
          recordCount,
          quarantined: true,
          dailyTuningConfig,
        });
      }

      const batchKey = `batches/${dateFolder}/${batchId}.jsonl`;
      const userBatchKey = `users/${screenName}/batches/${batchId}.jsonl`;

      const metadata = {
        screenName,
        deviceId,
        appVersion,
        versionCode: String(versionCode),
        recordCount: String(recordCount),
        uploadedAt: now.toISOString(),
      };

      await Promise.all([
        store.put(batchKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata,
        }),
        store.put(userBatchKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata,
        }),
      ]);

      ctx.waitUntil(
        (async () => {
          await updateManifest(store, (m) => {
            m.totalBatches = (m.totalBatches || 0) + 1;
            m.totalRecords = (m.totalRecords || 0) + recordCount;
            if (!m.users) m.users = {};
            const u = m.users[screenName] || {
              screenName,
              batches: 0,
              records: 0,
              dvrCount: 0,
              lastAppVersion: appVersion,
              lastSeenAt: now.toISOString(),
            };
            u.batches += 1;
            u.records += recordCount;
            u.lastAppVersion = appVersion;
            u.lastSeenAt = now.toISOString();
            m.users[screenName] = u;

            if (!Array.isArray(m.recentBatches)) m.recentBatches = [];
            m.recentBatches.unshift({
              batchId,
              key: batchKey,
              screenName,
              appVersion,
              versionCode,
              recordCount,
              uploadedAt: now.toISOString(),
            });
            if (m.recentBatches.length > 250) m.recentBatches.length = 250;
          });
        })()
      );

      return jsonResponse({
        ok: true,
        screenName,
        batchId,
        key: batchKey,
        recordCount,
        dailyTuningConfig,
      });
    }

    // 2b. Public / Client Daily Tuning & Post-Battle Survey Question Pool (`GET /v1/tuning-config`)
    if (request.method === 'GET' && path === '/v1/tuning-config') {
      let cfg = null;
      if (env.TELEMETRY_KV) {
        try {
          const raw = await env.TELEMETRY_KV.get('daily_tuning_config/latest');
          if (raw) cfg = JSON.parse(raw);
        } catch (_) {}
      }
      if (!cfg) {
        cfg = {
          updatedAt: new Date().toISOString(),
          targetVersion: '7.56',
          tunedSettings: {
            proactiveEnergyLeadMs: 100,
            predictiveGuiHapticLeadMs: 300,
            hpDebounceSamples: 2,
            hpDebounceTolerancePct: 1,
            energyDebounceSamples: 2,
          },
          questions: [
            {
              id: 'mimikyu_disguise_v756',
              priority: 104,
              trigger: 'mimikyu_in_battle',
              prompt: '👻 Mimikyu Disguise & -1 DEF:',
              shortLabel: 'Mimikyu Bust',
              options: [
                { val: 'EARLY_OR_SHIELD_BUG', label: '⏪ Early/Bug' },
                { val: 'EXACT', label: '✅ Exact' },
                { val: 'MISSED_BUST', label: '⚠️ Missed' },
              ],
            },
            {
              id: 'shadow_detect_v756',
              priority: 100,
              trigger: 'shadow_eligible_opp',
              prompt: '🟣 Opp Shadow Detection:',
              shortLabel: 'Shadow Detect',
              options: [
                { val: 'MISSED_SHADOW', label: '⚠️ Missed' },
                { val: 'ACCURATE', label: '✅ Accurate' },
                { val: 'FALSE_SHADOW', label: '❌ False Shad' },
              ],
            },
            {
              id: 'shield_count_sync_v756',
              priority: 100,
              trigger: 'charged_move_thrown',
              prompt: '🛡️ Shield Count Sync:',
              shortLabel: 'Shield Sync',
              options: [
                { val: 'TOO_LOW', label: '⬇️ Too Low' },
                { val: 'EXACT', label: '✅ Exact' },
                { val: 'TOO_HIGH_OR_LATE', label: '⬆️ High/Late' },
              ],
            },
            {
              id: 'form_bp_v756',
              priority: 100,
              trigger: 'multi_form_or_bp',
              prompt: '🧬 Auto Form & BP/Bulk Pills:',
              shortLabel: 'Form & BP',
              options: [
                { val: 'WRONG_FORM_OR_BP', label: '⚠️ Wrong' },
                { val: 'ACCURATE', label: '✅ Accurate' },
                { val: 'UNSURE', label: '🤷 Unsure' },
              ],
            },
          ],
        };
      }
      const coachModel = await getLiveCoachModelPack(env);
      return jsonResponse({ ok: true, ...cfg, coachModel }, 200, request, true);
    }

    // 2c. Public OTA Coach Model Pack (`GET /v1/coach-model`)
    if (request.method === 'GET' && path === '/v1/coach-model') {
      const coachModel = await getLiveCoachModelPack(env);
      const corsOrigin = resolveAllowedCorsOrigin(request, false);
      return new Response(JSON.stringify({ ok: true, coachModel }), {
        status: 200,
        headers: buildSecurityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': corsOrigin,
          Vary: 'Origin',
          'Cache-Control': 'public, max-age=300',
        }),
      });
    }

    // 3. Settings Change History Ingest (`POST /v1/settings-changes`)
    if (request.method === 'POST' && path === '/v1/settings-changes') {
      const auth = await verifyClientAuth(request, env);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
      const { screenName } = auth;

      const memRl = checkMemoryRateLimit(
        'settings_changes_mem',
        `${getClientIp(request)}_${screenName}`,
        30,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse({ ok: false, error: 'Rate limit exceeded.' }, 429);
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
      }

      const jsonlPayload = typeof body.jsonl === 'string' ? body.jsonl.trim() : '';
      if (!jsonlPayload) {
        return jsonResponse({ ok: false, error: 'Missing or empty `jsonl` field.' }, 400);
      }
      if (jsonlPayload.length > 4 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: 'Settings payload exceeds 4 MiB limit.' }, 413);
      }

      const now = new Date();
      const stamp = now.toISOString().replace(/[:.]/g, '-');
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const regChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { available: true, ownedByCaller: false, record: null };
      const isQuarantined = Boolean(regChk.record && !regChk.ownedByCaller && !auth.isValidDeviceToken);
      if (isQuarantined) {
        const qRl = checkMemoryRateLimit('settings_quarantine', getClientIp(request), 5, 600);
        if (!qRl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded.' }, 429);
        }
        const quarantineKey = `quarantine/settings_changes/${screenName}/${stamp}.jsonl`;
        await store.put(quarantineKey, jsonlPayload + '\n', {
          contentType: 'application/x-ndjson',
          metadata: {
            screenName,
            appVersion: String(body.appVersion || 'unknown').slice(0, 32),
            uploadedAt: now.toISOString(),
            quarantined: 'true',
          },
        });
        return jsonResponse({ ok: true, screenName, key: quarantineKey, quarantined: true });
      }

      const key = `users/${screenName}/settings_changes/${stamp}.jsonl`;
      await store.put(key, jsonlPayload + '\n', {
        contentType: 'application/x-ndjson',
        metadata: {
          screenName,
          appVersion: String(body.appVersion || 'unknown').slice(0, 32),
          uploadedAt: now.toISOString(),
        },
      });

      return jsonResponse({ ok: true, screenName, key });
    }

    // 4. 1-Battle DVR Bundle Ingest (`POST /v1/dvr`)
    if (request.method === 'POST' && path === '/v1/dvr') {
      try {
        const auth = await verifyClientAuth(request, env);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
        const { screenName } = auth;

        const rl = await checkAndIncrementRateLimit(
          env.TELEMETRY_KV,
          'dvr_ingest',
          `${getClientIp(request)}_${screenName}`,
          20,
          600
        );
        if (!rl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for DVR upload.' }, 429);
        }

        const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
        const MAX_TRACE_BYTES = 24 * 1024 * 1024;

        const contentType = request.headers.get('Content-Type') || '';
        let videoBytes = null;
        let deepTraceText = '';
        let metadata = {};

        if (contentType.includes('multipart/form-data')) {
          const form = await request.formData();
          const videoFile = form.get('video');
          const tracePart = form.get('deep_trace');
          const metaPart = form.get('metadata');

          if (videoFile && typeof videoFile.arrayBuffer === 'function') {
            if (typeof videoFile.size === 'number' && videoFile.size > MAX_VIDEO_BYTES) {
              return jsonResponse({ ok: false, error: 'DVR video exceeds 64 MiB limit.' }, 413);
            }
            videoBytes = new Uint8Array(await videoFile.arrayBuffer());
          }
          if (tracePart) {
            deepTraceText =
              typeof tracePart === 'string' ? tracePart : await tracePart.text();
          }
          if (metaPart) {
            const metaStr = typeof metaPart === 'string' ? metaPart : await metaPart.text();
            try {
              metadata = JSON.parse(metaStr);
            } catch (_) {
              metadata = {};
            }
          }
        } else {
          let body;
          try {
            body = await request.json();
          } catch (_) {
            return jsonResponse({ ok: false, error: 'Invalid DVR request payload.' }, 400);
          }
          metadata = body.metadata || {};
          deepTraceText = String(body.deepTraceJsonl || '');
          if (typeof body.videoBase64 === 'string' && body.videoBase64.length > 0) {
            if (body.videoBase64.length > Math.ceil(MAX_VIDEO_BYTES * 1.38)) {
              return jsonResponse({ ok: false, error: 'DVR video payload exceeds 64 MiB limit.' }, 413);
            }
            const binaryStr = atob(body.videoBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
              bytes[i] = binaryStr.charCodeAt(i);
            }
            videoBytes = bytes;
          }
        }

        if (videoBytes && videoBytes.byteLength > MAX_VIDEO_BYTES) {
          return jsonResponse({ ok: false, error: 'DVR video exceeds 64 MiB limit.' }, 413);
        }
        if (deepTraceText && deepTraceText.length > MAX_TRACE_BYTES) {
          return jsonResponse({ ok: false, error: 'DVR trace exceeds 24 MiB limit.' }, 413);
        }

        const hasVideo = Boolean(videoBytes && videoBytes.byteLength > 0);
        const hasTrace = Boolean(deepTraceText && deepTraceText.trim().length > 0);
        if (!hasVideo && !hasTrace) {
          return jsonResponse({ ok: false, error: 'Missing DVR video and trace payload.' }, 400);
        }
        if (hasVideo && !isValidMp4Bytes(videoBytes)) {
          return jsonResponse({ ok: false, error: 'Invalid MP4 container header.' }, 400);
        }

        const now = new Date();
        const rawBattleId = sanitizeId(
          metadata.battleId || `dvr_${now.getTime()}`,
          `dvr_${now.getTime()}`
        );
        const appVersion = String(metadata.appVersion || 'unknown').slice(0, 32);
        const versionCode = Number(metadata.versionCode) || 0;
        const league = cleanDvrLeagueName(metadata.league || 'Unknown League').slice(0, 64);
        const result = String(metadata.result || 'UNKNOWN').slice(0, 32);
        const matchupSummary = String(resolveFullTeamMatchupSummary(metadata, deepTraceText) || '').slice(0, 180);
        const frameCount = Math.max(0, Math.min(20000, Number(metadata.frameCount) || 0));

        // Verify whether the uploader owns this screenName before allowing overwrite of any existing replay
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          metadata
        );
        const callerDevHash = String(
          metadata.deviceHash || metadata.deviceId || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const devChk = env.TELEMETRY_KV
          ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
          : { ownedByCaller: false };
        const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
        const isVerifiedUploader = Boolean(ownerAuth.isOwner || isDeviceProvenOwner);
        const indexObj = env.TELEMETRY_KV
          ? await loadUserReplayIndex(env.TELEMETRY_KV, screenName)
          : { items: [] };
        const existingItem = (indexObj.items || []).find((i) => i.battleId === rawBattleId);
        const canUpdateExisting = Boolean(existingItem && isVerifiedUploader);
        const battleId =
          existingItem && !canUpdateExisting
            ? `${rawBattleId}_${randomCharsFromAlphabet(4, 'abcdefghjkmnpqrstuvwxyz23456789')}`
            : rawBattleId;

        const videoKey = `recordings/${screenName}/${battleId}_video.mp4`;
        const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
        const videoByteLen = hasVideo ? videoBytes.byteLength : 0;
        const isManual = isManuallyFlaggedBattle(metadata, deepTraceText);
        const userIssueNoteClean = extractUserIssueDescription(metadata, deepTraceText);
        const uploadReasonClean = String(metadata.uploadReason || '').trim().slice(0, 120);
        const tierSummary = await resolveUserPaidTierSummary(env.TELEMETRY_KV, screenName);
        const resolvedUserTier = tierSummary.tier;

        const storeMeta = {
          screenName,
          battleId,
          appVersion,
          versionCode: String(versionCode),
          league,
          result,
          frameCount: String(frameCount),
          uploadedAt: now.toISOString(),
          manuallyFlagged: String(isManual && userIssueNoteClean.length > 0),
          userIssueNote: userIssueNoteClean,
          uploadReason: uploadReasonClean,
          userTier: resolvedUserTier,
        };

        if (hasTrace) {
          await store.put(traceKey, deepTraceText.trim() + '\n', {
            contentType: 'application/x-ndjson',
            metadata: storeMeta,
          });
        }

        if (hasVideo) {
          await store.put(videoKey, videoBytes, {
            contentType: 'video/mp4',
            metadata: storeMeta,
          });
        }

        // Only send diagnostic videos to the Telegram chat when explicitly flagged by the user WITH an issue description
        const isFlaggedWithIssueDescription = isManual && userIssueNoteClean.length > 0;
        let diagShareId = '';
        let diagWatchOverlayUrl = '';

        // Automatically mirror DVR uploads into the Cloud R2 Replay Vault (`replays/<screenName>/...` + `replay_index/<screenName>`)
        // for active Legend Pro / VIP / Comp Cloud-DVR users (especially when queued DVR bundles are retried via `/v1/dvr`).
        const hasVaultMirrorAccess =
          (resolvedUserTier === 'pro' ||
            resolvedUserTier === 'vip' ||
            (resolvedUserTier === 'comp' && Number(tierSummary.maxRollingBattles || 0) > 0)) &&
          isVerifiedUploader;
        if (hasVideo && env.TELEMETRY_KV && (isFlaggedWithIssueDescription || (hasVaultMirrorAccess && env.REPLAY_BUCKET))) {
          try {
            diagShareId =
              canUpdateExisting && existingItem && existingItem.shareId
                ? existingItem.shareId
                : generateShareId();
            diagWatchOverlayUrl = `${url.origin}/watch/${diagShareId}`;

            let r2VideoKey = videoKey;
            let r2TraceKey = hasTrace ? traceKey : null;
            if (env.REPLAY_BUCKET) {
              const r2Prefix =
                isVerifiedUploader || hasVaultMirrorAccess
                  ? `replays/${screenName}`
                  : `recordings/${screenName}`;
              r2VideoKey = `${r2Prefix}/${battleId}_video.mp4`;
              await env.REPLAY_BUCKET.put(r2VideoKey, videoBytes, {
                httpMetadata: { contentType: 'video/mp4' },
                customMetadata: { screenName, battleId, shareId: diagShareId },
              });
              if (hasTrace) {
                r2TraceKey = `${r2Prefix}/${battleId}_deep_trace.jsonl`;
                await env.REPLAY_BUCKET.put(r2TraceKey, deepTraceText.trim() + '\n', {
                  httpMetadata: { contentType: 'application/x-ndjson' },
                  customMetadata: { screenName, battleId, shareId: diagShareId },
                });
              }
            }

            const traceByteLen = hasTrace ? new TextEncoder().encode(deepTraceText).byteLength : 0;
            const diagShareRecord = {
              battleId,
              shareId: diagShareId,
              screenName,
              videoKey: r2VideoKey,
              fallbackKvVideoKey: videoKey,
              traceKey: r2TraceKey,
              fallbackKvTraceKey: hasTrace ? traceKey : null,
              videoBytes: videoByteLen,
              traceBytes: traceByteLen,
              totalBytes: videoByteLen + traceByteLen,
              league,
              result,
              matchupSummary,
              frameCount,
              durationSec: Math.max(1, Math.round(frameCount / 10)),
              appVersion,
              userIssueNote: userIssueNoteClean,
              userTier: resolvedUserTier,
              userTierBadge: tierSummary.badge,
              isPinned: canUpdateExisting ? Boolean(existingItem && existingItem.isPinned) : false,
              isPublic: canUpdateExisting ? Boolean(existingItem && existingItem.isPublic) : false,
              hideNames: canUpdateExisting ? Boolean(existingItem && existingItem.hideNames) : false,
              createdAt:
                canUpdateExisting && existingItem && existingItem.createdAt
                  ? existingItem.createdAt
                  : now.toISOString(),
              uploadedAt: now.toISOString(),
              updatedAt: now.toISOString(),
            };
            await env.TELEMETRY_KV.put(`share_lookup/${diagShareId}`, JSON.stringify(diagShareRecord));

            if (hasVaultMirrorAccess && env.REPLAY_BUCKET && !existingItem) {
              indexObj.items = [
                diagShareRecord,
                ...(indexObj.items || []).filter((i) => i.battleId !== battleId),
              ];
              const licInfoForQuota = ownerAuth.licenseInfo || {
                ...TIER_PRESETS[resolvedUserTier],
                tier: resolvedUserTier,
                active: true,
              };
              await enforceUserReplayQuota(
                env,
                env.TELEMETRY_KV,
                screenName,
                licInfoForQuota,
                indexObj
              );
              await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
            }
          } catch (e) {
            console.error('Diag/Vault share link creation error:', e);
          }
        }

        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                m.totalDvrRecordings = (m.totalDvrRecordings || 0) + 1;
                if (!m.users) m.users = {};
                const u = m.users[screenName] || {
                  screenName,
                  batches: 0,
                  records: 0,
                  dvrCount: 0,
                  lastAppVersion: appVersion,
                  lastSeenAt: now.toISOString(),
                };
                u.dvrCount = (u.dvrCount || 0) + 1;
                u.lastAppVersion = appVersion;
                u.lastSeenAt = now.toISOString();
                u.tier = resolvedUserTier;
                m.users[screenName] = u;

                if (!Array.isArray(m.recentDvr)) m.recentDvr = [];
                const existingIdx = m.recentDvr.findIndex(
                  (d) => d && d.battleId === battleId && d.screenName === screenName
                );
                const dvrEntry = {
                  battleId,
                  screenName,
                  userTier: resolvedUserTier,
                  shareId: diagShareId || (existingIdx >= 0 ? m.recentDvr[existingIdx].shareId || '' : ''),
                  watchUrl: diagWatchOverlayUrl || (existingIdx >= 0 ? m.recentDvr[existingIdx].watchUrl || '' : ''),
                  videoKey: hasVideo ? videoKey : (existingIdx >= 0 ? m.recentDvr[existingIdx].videoKey : null),
                  traceKey: hasTrace ? traceKey : (existingIdx >= 0 ? m.recentDvr[existingIdx].traceKey : null),
                  videoBytes: videoByteLen || (existingIdx >= 0 ? m.recentDvr[existingIdx].videoBytes : 0),
                  frameCount: frameCount || (existingIdx >= 0 ? m.recentDvr[existingIdx].frameCount : 0),
                  appVersion,
                  versionCode,
                  league,
                  result,
                  matchupSummary,
                  uploadedAt: now.toISOString(),
                  manuallyFlagged: isFlaggedWithIssueDescription || (existingIdx >= 0 && Boolean(m.recentDvr[existingIdx].manuallyFlagged)),
                  userIssueNote: userIssueNoteClean || (existingIdx >= 0 ? m.recentDvr[existingIdx].userIssueNote || '' : ''),
                  uploadReason: uploadReasonClean || (existingIdx >= 0 ? m.recentDvr[existingIdx].uploadReason || '' : ''),
                };
                if (existingIdx >= 0) {
                  m.recentDvr.splice(existingIdx, 1);
                }
                m.recentDvr.unshift(dvrEntry);
                if (m.recentDvr.length > 250) m.recentDvr.length = 250;
              });
            } catch (e) {
              console.error('Manifest update error:', e);
            }

            // Strictly only send to Telegram diagnostic chat when user-flagged WITH an issue description
            const shouldSendTelegramVideo =
              isFlaggedWithIssueDescription && hasVideo && videoByteLen <= 48 * 1024 * 1024;

            if (shouldSendTelegramVideo) {
              try {
                const caption =
                  `🚩 <b>SilphScope Flagged Diagnostic DVR</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  `💳 <b>Paid Tier:</b> <b>${escapeHtml(tierSummary.badge)}</b>\n` +
                  `📝 <b>Issue Description:</b> <b>${escapeHtml(userIssueNoteClean)}</b>\n` +
                  (diagWatchOverlayUrl
                    ? `▶️ <b>Watch Video + HUD Overlay:</b>\n${escapeHtml(diagWatchOverlayUrl)}\n`
                    : '') +
                  `🏆 <b>League:</b> ${escapeHtml(league)} (${escapeHtml(result)})\n` +
                  (matchupSummary ? `⚔️ <b>Matchup:</b> ${escapeHtml(matchupSummary)}\n` : '') +
                  `🎞️ <b>Frames:</b> ${frameCount} | <b>Size:</b> ${(videoByteLen / (1024 * 1024)).toFixed(2)} MB\n` +
                  `📱 <b>App:</b> <code>v${escapeHtml(appVersion)} (${versionCode})</code>\n` +
                  `🆔 <code>${escapeHtml(battleId)}</code>`;

                await sendTelegramVideo(env, videoBytes, `${screenName}_${battleId}.mp4`, caption);
              } catch (e) {
                console.error('Telegram video send error:', e);
              }
            } else if (hasVideo) {
              console.log(
                `Skipping Telegram video for battle ${battleId}: requires user flag + issue description (isManual=${isManual}, noteLen=${userIssueNoteClean.length}).`
              );
            }
          })()
        );

        return jsonResponse({
          ok: true,
          screenName,
          battleId,
          videoKey: hasVideo ? videoKey : null,
          traceKey: hasTrace ? traceKey : null,
          videoBytes: videoByteLen,
          manuallyFlagged: isManual,
        });
      } catch (err) {
        console.error('POST /v1/dvr error:', err);
        return jsonResponse(
          {
            ok: false,
            error: 'Internal server error processing DVR bundle.',
          },
          500
        );
      }
    }

    // 4a-bis. Flag or Update an Issue Report on an Existing DVR / Battle (`POST /v1/dvr/flag`)
    if (request.method === 'POST' && path === '/v1/dvr/flag') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const rawTargetId = sanitizeId(body.battleId || '', '');
      const rawShareId = sanitizeId(body.shareId || '', '');
      if (!rawTargetId && !rawShareId) {
        return jsonResponse({ ok: false, error: 'Missing battleId or shareId' }, 400, request, true);
      }

      const cleanIssueNote = String(body.userIssueNote || body.issueNote || '')
        .trim()
        .slice(0, 600);
      if (!cleanIssueNote) {
        return jsonResponse({ ok: false, error: 'Please provide a brief issue description (userIssueNote).' }, 400, request, true);
      }

      let lookupItem = null;
      if (rawShareId && env.TELEMETRY_KV) {
        try {
          const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${rawShareId}`, { type: 'text' });
          if (rawLookup) lookupItem = JSON.parse(rawLookup);
        } catch (_) {}
      }

      const rawBodyScreen = String(body.screenName || '').trim();
      const preferredFlagScreen =
        rawBodyScreen && rawBodyScreen.toLowerCase() !== 'trainer'
          ? rawBodyScreen
          : (lookupItem && lookupItem.screenName) || auth.screenName || rawBodyScreen || '';
      let screenName = sanitizeScreenName(preferredFlagScreen);
      if (!screenName) {
        return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const devChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { ownedByCaller: false };
      const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
      if (!ownerAuth.isOwner && !isDeviceProvenOwner && !verifyAdminAuth(request, env).ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'Sign in to your Replay Vault (or flag from your SilphScope app/web session) to report an issue on this battle.',
          },
          403,
          request,
          true
        );
      }

      if (ownerAuth.screenName) {
        screenName = ownerAuth.screenName;
      }

      const battleId = rawTargetId || (lookupItem && lookupItem.battleId) || `web_${Date.now()}`;
      const league = cleanDvrLeagueName(body.league || (lookupItem && lookupItem.league) || 'GBL').slice(0, 48);
      const result = String(body.result || (lookupItem && lookupItem.result) || '').slice(0, 16);
      const matchupSummary = String(body.matchupSummary || (lookupItem && lookupItem.matchupSummary) || '').slice(0, 140);
      const nowIso = new Date().toISOString();

      try {
        const applyFlagToTraceText = (txt) => {
          if (!txt || typeof txt !== 'string') return txt;
          const nlIdx = txt.indexOf('\n');
          const firstLine = (nlIdx >= 0 ? txt.slice(0, nlIdx) : txt).trim();
          if (!firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) return txt;
          try {
            const headerObj = JSON.parse(firstLine);
            headerObj.manuallyFlagged = true;
            headerObj.wasExplicitlyFlagged = true;
            headerObj.userIssueNote = cleanIssueNote;
            headerObj.uploadReason = 'Manual Web/App Issue Report';
            if (!headerObj.battleSummary || typeof headerObj.battleSummary !== 'object') {
              headerObj.battleSummary = {};
            }
            const bs = headerObj.battleSummary;
            if (!Array.isArray(bs.anomalies)) bs.anomalies = [];
            bs.anomalies = bs.anomalies.filter(
              (a) => a && a.type !== 'USER_MANUAL_ISSUE_REPORT' && a.code !== 'USER_MANUAL_ISSUE_REPORT'
            );
            bs.anomalies.unshift({
              type: 'USER_MANUAL_ISSUE_REPORT',
              code: 'USER_MANUAL_ISSUE_REPORT',
              severity: 'HIGH',
              detail: `User reported issue: ${cleanIssueNote}`,
              userIssueNote: cleanIssueNote,
            });
            bs.anomalyCount = bs.anomalies.length;
            bs.hasHighSeverityAnomaly = true;
            const rest = nlIdx >= 0 ? txt.slice(nlIdx) : '\n';
            return JSON.stringify(headerObj) + rest;
          } catch (_) {
            return txt;
          }
        };

        let updatedTrace = false;
        if (battleId) {
          const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
          const existingTrace = await store.getText(traceKey);
          if (existingTrace !== null) {
            const flaggedTrace = applyFlagToTraceText(existingTrace);
            await store.put(traceKey, flaggedTrace, {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'true',
                userIssueNote: cleanIssueNote,
                uploadReason: 'Manual Web/App Issue Report',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          } else {
            // Create a synthetic summary header trace if none existed yet (e.g. web-only battle log flag)
            const synthHeader = {
              recordType: 'BATTLE_DVR_SUMMARY_HEADER',
              battleId,
              screenName,
              league,
              result,
              matchupSummary,
              manuallyFlagged: true,
              wasExplicitlyFlagged: true,
              userIssueNote: cleanIssueNote,
              uploadReason: 'Manual Web/App Issue Report',
              uploadedAt: nowIso,
              battleSummary: {
                anomalyCount: 1,
                hasHighSeverityAnomaly: true,
                anomalies: [
                  {
                    type: 'USER_MANUAL_ISSUE_REPORT',
                    code: 'USER_MANUAL_ISSUE_REPORT',
                    severity: 'HIGH',
                    detail: `User reported issue: ${cleanIssueNote}`,
                    userIssueNote: cleanIssueNote,
                  },
                ],
              },
            };
            await store.put(traceKey, JSON.stringify(synthHeader) + '\n', {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'true',
                userIssueNote: cleanIssueNote,
                uploadReason: 'Manual Web/App Issue Report',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          }

          if (env.REPLAY_BUCKET) {
            for (const r2Key of [
              `replays/${screenName}/${battleId}_deep_trace.jsonl`,
              `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
            ]) {
              try {
                const r2Obj = await env.REPLAY_BUCKET.get(r2Key);
                if (r2Obj) {
                  const r2Txt = await r2Obj.text();
                  const flaggedR2 = applyFlagToTraceText(r2Txt);
                  await env.REPLAY_BUCKET.put(r2Key, flaggedR2, {
                    httpMetadata: { contentType: 'application/x-ndjson' },
                    customMetadata: {
                      ...(r2Obj.customMetadata || {}),
                      screenName,
                      battleId,
                      manuallyFlagged: 'true',
                      userIssueNote: cleanIssueNote,
                    },
                  });
                }
              } catch (_) {}
            }
          }
        }

        let resolvedShareId = rawShareId || (lookupItem && lookupItem.shareId) || '';
        if (env.TELEMETRY_KV) {
          const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
          let indexChanged = false;
          for (const it of indexObj.items || []) {
            if ((battleId && it.battleId === battleId) || (rawShareId && it.shareId === rawShareId)) {
              it.userIssueNote = cleanIssueNote;
              it.manuallyFlagged = true;
              it.updatedAt = nowIso;
              if (!resolvedShareId && it.shareId) resolvedShareId = it.shareId;
              indexChanged = true;
            }
          }
          if (indexChanged) {
            await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
          }
          if (resolvedShareId) {
            try {
              const rawShare = await env.TELEMETRY_KV.get(`share_lookup/${resolvedShareId}`, { type: 'text' });
              if (rawShare) {
                const shareObj = JSON.parse(rawShare);
                shareObj.userIssueNote = cleanIssueNote;
                shareObj.manuallyFlagged = true;
                shareObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`share_lookup/${resolvedShareId}`, JSON.stringify(shareObj));
              }
            } catch (_) {}
          }
        }

        const watchUrl = resolvedShareId ? `https://dvr.silphscopepvp.com/watch/${resolvedShareId}` : '';
        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                if (!Array.isArray(m.recentDvr)) m.recentDvr = [];
                let found = false;
                for (const d of m.recentDvr) {
                  if (
                    d &&
                    ((battleId && d.battleId === battleId && d.screenName === screenName) ||
                      (resolvedShareId && d.shareId === resolvedShareId))
                  ) {
                    d.manuallyFlagged = true;
                    d.userIssueNote = cleanIssueNote;
                    d.uploadReason = 'Manual Web/App Issue Report';
                    found = true;
                  }
                }
                if (!found) {
                  m.recentDvr.unshift({
                    battleId,
                    screenName,
                    shareId: resolvedShareId,
                    watchUrl,
                    traceKey: `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
                    league,
                    result,
                    matchupSummary,
                    uploadedAt: nowIso,
                    manuallyFlagged: true,
                    userIssueNote: cleanIssueNote,
                    uploadReason: 'Manual Web/App Issue Report',
                  });
                  if (m.recentDvr.length > 250) m.recentDvr.length = 250;
                }
              });
            } catch (e) {
              console.error('Manifest flag update error:', e);
            }
            try {
              await sendTelegramMessage(
                env,
                `🚩 <b>SilphScope Issue Report Flagged (Web/Vault)</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  `📝 <b>Issue Description:</b> <b>${escapeHtml(cleanIssueNote)}</b>\n` +
                  (watchUrl ? `▶️ <b>Watch Video + HUD Overlay:</b>\n${escapeHtml(watchUrl)}\n` : '') +
                  (league ? `🏆 <b>League:</b> ${escapeHtml(league)} ${result ? `(${escapeHtml(result)})` : ''}\n` : '') +
                  (matchupSummary ? `⚔️ <b>Matchup:</b> ${escapeHtml(matchupSummary)}\n` : '') +
                  `🆔 <b>Battle:</b> <code>${escapeHtml(battleId)}</code>`
              );
            } catch (_) {}
          })()
        );

        return jsonResponse(
          {
            ok: true,
            flagged: true,
            screenName,
            battleId,
            shareId: resolvedShareId,
            userIssueNote: cleanIssueNote,
            updatedTrace,
          },
          200,
          request,
          true
        );
      } catch (err) {
        console.error('POST /v1/dvr/flag error:', err);
        return jsonResponse(
          { ok: false, error: 'Failed to flag DVR issue report.' },
          500,
          request,
          true
        );
      }
    }

    // 4b. Unflag / Retract an Inadvertently Sent DVR Issue Report (`POST /v1/dvr/unflag`)
    if (request.method === 'POST' && path === '/v1/dvr/unflag') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const rawTargetId = sanitizeId(body.battleId || '', '');
      const rawShareId = sanitizeId(body.shareId || '', '');
      if (!rawTargetId && !rawShareId) {
        return jsonResponse({ ok: false, error: 'Missing battleId or shareId' }, 400, request, true);
      }

      let lookupItem = null;
      if (rawShareId && env.TELEMETRY_KV) {
        try {
          const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${rawShareId}`, { type: 'text' });
          if (rawLookup) lookupItem = JSON.parse(rawLookup);
        } catch (_) {}
      }

      const rawBodyScreen = String(body.screenName || '').trim();
      const preferredFlagScreen =
        rawBodyScreen && rawBodyScreen.toLowerCase() !== 'trainer'
          ? rawBodyScreen
          : (lookupItem && lookupItem.screenName) || auth.screenName || rawBodyScreen || '';
      let screenName = sanitizeScreenName(preferredFlagScreen);
      if (!screenName) {
        return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      const callerDevHash = String(
        body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const devChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, callerDevHash, '')
        : { ownedByCaller: false };
      const isDeviceProvenOwner = Boolean(devChk.ownedByCaller);
      if (!ownerAuth.isOwner && !isDeviceProvenOwner && !verifyAdminAuth(request, env).ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'Sign in to your Replay Vault (or unflag from your SilphScope Android app) to retract this issue report.',
          },
          403,
          request,
          true
        );
      }

      if (ownerAuth.screenName) {
        screenName = ownerAuth.screenName;
      }

      const battleId = rawTargetId || (lookupItem && lookupItem.battleId) || '';
      const nowIso = new Date().toISOString();

      try {
        // Helper to strip manual flag & USER_MANUAL_ISSUE_REPORT anomaly from Line 0 of deep_trace.jsonl
        const stripFlagFromTraceText = (txt) => {
          if (!txt || typeof txt !== 'string') return txt;
          const nlIdx = txt.indexOf('\n');
          const firstLine = (nlIdx >= 0 ? txt.slice(0, nlIdx) : txt).trim();
          if (!firstLine.startsWith('{"recordType":"BATTLE_DVR_SUMMARY_HEADER"')) return txt;
          try {
            const headerObj = JSON.parse(firstLine);
            headerObj.manuallyFlagged = false;
            headerObj.wasExplicitlyFlagged = false;
            headerObj.userIssueNote = '';
            headerObj.uploadReason = 'Unflagged by User';
            if (headerObj.battleSummary && typeof headerObj.battleSummary === 'object') {
              const bs = headerObj.battleSummary;
              if (Array.isArray(bs.anomalies)) {
                bs.anomalies = bs.anomalies.filter(
                  (a) => a && a.type !== 'USER_MANUAL_ISSUE_REPORT' && a.code !== 'USER_MANUAL_ISSUE_REPORT'
                );
                bs.anomalyCount = bs.anomalies.length;
                bs.hasHighSeverityAnomaly = bs.anomalies.some((a) => a && a.severity === 'HIGH');
              }
            }
            const rest = nlIdx >= 0 ? txt.slice(nlIdx) : '\n';
            return JSON.stringify(headerObj) + rest;
          } catch (_) {
            return txt;
          }
        };

        let updatedTrace = false;
        if (battleId) {
          const traceKey = `recordings/${screenName}/${battleId}_deep_trace.jsonl`;
          const existingTrace = await store.getText(traceKey);
          if (existingTrace !== null) {
            const cleanedTrace = stripFlagFromTraceText(existingTrace);
            await store.put(traceKey, cleanedTrace, {
              contentType: 'application/x-ndjson',
              metadata: {
                screenName,
                battleId,
                manuallyFlagged: 'false',
                userIssueNote: '',
                uploadReason: 'Unflagged by User',
                uploadedAt: nowIso,
              },
            });
            updatedTrace = true;
          }

          if (env.REPLAY_BUCKET) {
            for (const r2Key of [
              `replays/${screenName}/${battleId}_deep_trace.jsonl`,
              `recordings/${screenName}/${battleId}_deep_trace.jsonl`,
            ]) {
              try {
                const r2Obj = await env.REPLAY_BUCKET.get(r2Key);
                if (r2Obj) {
                  const r2Txt = await r2Obj.text();
                  const cleanedR2 = stripFlagFromTraceText(r2Txt);
                  await env.REPLAY_BUCKET.put(r2Key, cleanedR2, {
                    httpMetadata: { contentType: 'application/x-ndjson' },
                    customMetadata: {
                      ...(r2Obj.customMetadata || {}),
                      screenName,
                      battleId,
                      manuallyFlagged: 'false',
                      userIssueNote: '',
                    },
                  });
                }
              } catch (_) {}
            }
          }
        }

        let resolvedShareId = rawShareId || (lookupItem && lookupItem.shareId) || '';
        if (env.TELEMETRY_KV) {
          const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
          let indexChanged = false;
          for (const it of indexObj.items || []) {
            if ((battleId && it.battleId === battleId) || (rawShareId && it.shareId === rawShareId)) {
              it.userIssueNote = '';
              it.manuallyFlagged = false;
              it.updatedAt = nowIso;
              if (!resolvedShareId && it.shareId) resolvedShareId = it.shareId;
              indexChanged = true;
            }
          }
          if (indexChanged) {
            await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
          }
          if (resolvedShareId) {
            try {
              const rawShare = await env.TELEMETRY_KV.get(`share_lookup/${resolvedShareId}`, { type: 'text' });
              if (rawShare) {
                const shareObj = JSON.parse(rawShare);
                shareObj.userIssueNote = '';
                shareObj.manuallyFlagged = false;
                shareObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`share_lookup/${resolvedShareId}`, JSON.stringify(shareObj));
              }
            } catch (_) {}
          }
        }

        ctx.waitUntil(
          (async () => {
            try {
              await updateManifest(store, (m) => {
                if (!Array.isArray(m.recentDvr)) return;
                for (const d of m.recentDvr) {
                  if (
                    d &&
                    ((battleId && d.battleId === battleId && d.screenName === screenName) ||
                      (resolvedShareId && d.shareId === resolvedShareId))
                  ) {
                    d.manuallyFlagged = false;
                    d.userIssueNote = '';
                    d.uploadReason = 'Unflagged by User';
                  }
                }
              });
            } catch (e) {
              console.error('Manifest unflag update error:', e);
            }
            try {
              await sendTelegramMessage(
                env,
                `⚪ <b>Issue Report Unflagged (Retracted by Trainer)</b>\n` +
                  `👤 <b>Trainer:</b> <code>@${escapeHtml(screenName)}</code>\n` +
                  (battleId ? `🆔 <b>Battle:</b> <code>${escapeHtml(battleId)}</code>\n` : '') +
                  `📝 <i>User unflagged this report as sent inadvertently.</i>`
              );
            } catch (_) {}
          })()
        );

        return jsonResponse(
          {
            ok: true,
            unflagged: true,
            screenName,
            battleId,
            shareId: resolvedShareId,
            updatedTrace,
          },
          200,
          request,
          true
        );
      } catch (err) {
        console.error('POST /v1/dvr/unflag error:', err);
        return jsonResponse(
          { ok: false, error: 'Failed to unflag DVR issue report.' },
          500,
          request,
          true
        );
      }
    }

    // 5. License / Unlock Key Verification & Multi-Device Sync (`POST /v1/license/verify`)
    if (request.method === 'POST' && path === '/v1/license/verify') {
      const auth = await verifyClientAuth(request, env, false, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
      const { screenName } = auth;

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'license_verify',
        `${getClientIp(request)}_${screenName}`,
        30,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many verification attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const inputKey = String(
        body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || ''
      ).trim();
      const devHash = String(
        body.deviceHash || request.headers.get('X-Device-Hash') || ''
      ).trim();
      const claimEmail = String(
        body.claimEmail || body.email || request.headers.get('X-Claim-Email') || ''
      ).trim();

      const licenseInfo = await resolveUserLicense(
        env,
        env.TELEMETRY_KV,
        screenName,
        inputKey,
        '',
        '',
        devHash,
        claimEmail,
        {
          isServerVerifiedGh: false,
          isOwnerCaller: Boolean(inputKey),
        }
      );
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);
      const usage = await enforceUserReplayQuota(
        env,
        env.TELEMETRY_KV,
        screenName,
        licenseInfo,
        indexObj
      );
      await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);
      const globalStats = await getGlobalR2Stats(env.TELEMETRY_KV);
      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName,
        email: claimEmail,
        deviceHash: devHash,
      });

      const tokChk = env.TELEMETRY_KV
        ? await checkScreenNameRegistration(env.TELEMETRY_KV, screenName, devHash, '')
        : { ownedByCaller: false };
      const canIssueDevToken = Boolean(
        devHash &&
          (tokChk.ownedByCaller ||
            (licenseInfo &&
              licenseInfo.boundDeviceHash &&
              String(licenseInfo.boundDeviceHash).toLowerCase() === devHash.toLowerCase()))
      );
      const deviceIngestToken = canIssueDevToken
        ? await computeDeviceIngestToken(env, devHash, screenName)
        : '';
      return jsonResponse(
        {
          ok: true,
          screenName,
          tier: licenseInfo.tier,
          active: licenseInfo.active,
          everPaid: Boolean(licenseInfo.everPaid),
          signature: licenseInfo.signature || '',
          deviceIngestToken,
          screenNameConflict: Boolean(licenseInfo.screenNameConflict),
          error: licenseInfo.error || null,
          license: licenseInfo,
          limits: licenseInfo,
          usage,
          seasonPromo: {
            ...seasonWindow,
            introPromoEligible: seasonWindow.isDay15Plus && !introUsed,
            introPromoAlreadyUsed: introUsed,
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
          globalR2: {
            usedMb: Number((globalStats.totalBytes / (1024 * 1024)).toFixed(2)),
            maxGb: Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0,
            totalReplays: globalStats.totalReplays,
          },
        },
        200,
        request,
        true
      );
    }

    // 5a-2. Request Emailed 6-Digit License Claim Code (`POST /v1/license/claim/start`)
    if (request.method === 'POST' && path === '/v1/license/claim/start') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const cleanEmail = sanitizeEmailKey(body.email || body.claimEmail || '');
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        return jsonResponse(
          { ok: false, error: 'Please enter the valid checkout email address used for your purchase.' },
          400,
          request,
          true
        );
      }

      if (!String(env.RESEND_API_KEY || '').trim()) {
        return jsonResponse(
          {
            ok: false,
            error:
              'Automated email claim codes are not enabled yet. Copy your Unlock Key from your Stripe checkout confirmation page (Buy Me a Coffee buyers can tap Verify / Claim directly).',
          },
          503,
          request,
          true
        );
      }

      const clientIp = getClientIp(request);
      const rlIp = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_start_ip', clientIp, 8, 900);
      const rlEmail = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_start_email', cleanEmail, 3, 900);
      if (!rlIp.allowed || !rlEmail.allowed) {
        return jsonResponse(
          {
            ok: false,
            error: 'Too many claim code requests. Please wait a few minutes and check your inbox or spam folder.',
          },
          429,
          request,
          true
        );
      }

      const emailMappedKey = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(`email_license/${cleanEmail}`, { type: 'text' })
        : null;
      const lic = emailMappedKey ? await loadLicenseByKey(env.TELEMETRY_KV, emailMappedKey) : null;
      if (lic && !lic.revoked) {
        const code = generateSixDigitClaimCode();
        const hmac = await computeClaimCodeHmac(env, cleanEmail, code);
        const claimKvKey = `claim_code/${cleanEmail}`;
        await env.TELEMETRY_KV.put(
          claimKvKey,
          JSON.stringify({
            hmac,
            key: lic.key,
            attempts: 0,
            maxAttempts: 5,
            createdAt: new Date().toISOString(),
          }),
          { expirationTtl: 900 }
        );
        const sendRes = await sendClaimCodeEmailViaResend(
          env,
          cleanEmail,
          code,
          lic.label || String(lic.tier || 'Membership').toUpperCase()
        );
        if (!sendRes.ok) {
          await env.TELEMETRY_KV.delete(claimKvKey);
          return jsonResponse(
            { ok: false, error: 'Failed to send verification email. Please try again shortly.' },
            502,
            request,
            true
          );
        }
      }

      return jsonResponse(
        {
          ok: true,
          message:
            'If a SilphScope PvP purchase matches that email, a 6-digit claim code has been sent (valid for 15 minutes).',
        },
        200,
        request,
        true
      );
    }

    // 5a-3. Verify Emailed 6-Digit License Claim Code & Activate (`POST /v1/license/claim/confirm`)
    if (request.method === 'POST' && path === '/v1/license/claim/confirm') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const cleanEmail = sanitizeEmailKey(body.email || body.claimEmail || '');
      const cleanCode = String(body.code || body.claimCode || '').trim().replace(/\s+/g, '');
      if (!cleanEmail || !/^\d{6}$/.test(cleanCode)) {
        return jsonResponse(
          { ok: false, error: 'Enter your checkout email and the 6-digit claim code.' },
          400,
          request,
          true
        );
      }

      const clientIp = getClientIp(request);
      const rlIp = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_confirm_ip', clientIp, 15, 900);
      const rlEmail = await checkAndIncrementRateLimit(env.TELEMETRY_KV, 'claim_confirm_email', cleanEmail, 8, 900);
      if (!rlIp.allowed || !rlEmail.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many verification attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      const claimKvKey = `claim_code/${cleanEmail}`;
      const rawClaim = env.TELEMETRY_KV
        ? await env.TELEMETRY_KV.get(claimKvKey, { type: 'text' })
        : null;
      let claimObj = null;
      if (rawClaim) {
        try {
          claimObj = JSON.parse(rawClaim);
        } catch (_) {}
      }
      if (!claimObj || !claimObj.hmac || !claimObj.key) {
        return jsonResponse(
          { ok: false, error: 'Invalid or expired claim code. Request a new 6-digit code and try again.' },
          400,
          request,
          true
        );
      }

      const attempts = (Number(claimObj.attempts) || 0) + 1;
      const maxAttempts = Number(claimObj.maxAttempts) || 5;
      const expectedHmac = await computeClaimCodeHmac(env, cleanEmail, cleanCode);
      if (!timingSafeEqualStr(expectedHmac, String(claimObj.hmac || ''))) {
        if (attempts >= maxAttempts) {
          await env.TELEMETRY_KV.delete(claimKvKey);
          return jsonResponse(
            { ok: false, error: 'Too many incorrect code attempts. Request a new 6-digit claim code.' },
            403,
            request,
            true
          );
        }
        claimObj.attempts = attempts;
        await env.TELEMETRY_KV.put(claimKvKey, JSON.stringify(claimObj), { expirationTtl: 900 });
        return jsonResponse(
          { ok: false, error: 'Incorrect 6-digit claim code. Check your email and try again.' },
          403,
          request,
          true
        );
      }

      const preLic = await loadLicenseByKey(env.TELEMETRY_KV, claimObj.key);
      if (!preLic || preLic.revoked) {
        await env.TELEMETRY_KV.delete(claimKvKey);
        return jsonResponse(
          { ok: false, error: 'License record is no longer active.' },
          404,
          request,
          true
        );
      }

      const devHash = String(
        body.deviceHash || request.headers.get('X-Device-Hash') || ''
      ).trim();

      let rawReqName = String(body.screenName || auth.screenName || '').trim();
      if (/^(trainer|featured|anonymous)$/i.test(rawReqName)) {
        rawReqName = '';
      }
      let screenName = sanitizeScreenName(rawReqName);
      if (!screenName && preLic.boundScreenName && !preLic.screenNameConflict) {
        screenName = sanitizeScreenName(preLic.boundScreenName);
      }
      if (!screenName) {
        return jsonResponse(
          {
            ok: false,
            error: 'Enter a unique Trainer ID (3-24 characters) first so we can bind your membership.',
          },
          400,
          request,
          true
        );
      }

      if (!preLic.boundScreenName || preLic.screenNameConflict) {
        const preChk = await checkScreenNameRegistration(
          env.TELEMETRY_KV,
          screenName,
          devHash,
          ''
        );
        if (!preChk.available) {
          return jsonResponse(
            {
              ok: false,
              screenNameConflict: true,
              error: `Trainer ID '@${screenName}' is already registered by another player. Choose a unique Trainer ID and submit again.`,
            },
            409,
            request,
            true
          );
        }
      }

      await env.TELEMETRY_KV.delete(claimKvKey);

      const licenseInfo = await resolveUserLicense(
        env,
        env.TELEMETRY_KV,
        screenName,
        claimObj.key,
        '',
        '',
        devHash,
        cleanEmail,
        { isServerVerifiedGh: false, isOwnerCaller: true, revealFullKey: true }
      );
      if (!licenseInfo.active) {
        return jsonResponse(
          { ok: false, error: licenseInfo.error || 'Could not activate membership.' },
          403,
          request,
          true
        );
      }

      const resolvedUser = licenseInfo.boundScreenName || screenName;
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedUser);
      const usage = await enforceUserReplayQuota(
        env,
        env.TELEMETRY_KV,
        resolvedUser,
        licenseInfo,
        indexObj
      );
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedUser, indexObj);

      const authRec = (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedUser)) || {
        screenName: resolvedUser,
        sessionEpoch: 1,
      };
      const sessionToken = await createVaultSessionToken(
        env,
        resolvedUser,
        licenseInfo.tier || 'free',
        365,
        authRec.sessionEpoch || 1
      );
      const deviceIngestToken =
        devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-')
          ? await computeDeviceIngestToken(env, devHash, resolvedUser)
          : '';

      const claimResp = jsonResponse(
        {
          ok: true,
          isOwner: true,
          authMethod: 'email_claim_code',
          screenName: resolvedUser,
          sessionToken,
          deviceIngestToken,
          tier: licenseInfo.tier || 'free',
          active: Boolean(licenseInfo.active),
          everPaid: Boolean(licenseInfo.everPaid),
          signature: licenseInfo.signature || '',
          license: licenseInfo,
          limits: licenseInfo,
          usage,
          hasPassword: Boolean(authRec && authRec.passwordHash),
        },
        200,
        request,
        true
      );
      if (resolvedUser && sessionToken) {
        appendVaultAuthCookies(claimResp, resolvedUser, sessionToken);
      }
      return claimResp;
    }

    // 5b. Pre-Checkout Unique Screen Name Registration & Dupe Check (`POST /v1/users/register-name`)
    if (request.method === 'POST' && path === '/v1/users/register-name') {
      const auth = await verifyClientAuth(request, env, true, true);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'register_name',
        getClientIp(request),
        20,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many registration checks. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const desiredName = sanitizeScreenName(body.screenName || auth.screenName || '');
      const devHash = String(body.deviceHash || request.headers.get('X-Device-Hash') || '').trim();
      const email = String(body.email || '').trim().toLowerCase();

      if (!desiredName || desiredName === 'anonymous' || desiredName.length < 3) {
        return jsonResponse(
          {
            ok: false,
            available: false,
            error: 'Please enter a unique Trainer ID (at least 3 characters, not "anonymous").',
          },
          400,
          request,
          true
        );
      }

      const chk = await checkScreenNameRegistration(
        env.TELEMETRY_KV,
        desiredName,
        devHash,
        ''
      );
      if (!chk.available) {
        return jsonResponse(
          {
            ok: true,
            available: false,
            ownedByCaller: false,
            screenName: desiredName,
            error: `Trainer ID '@${desiredName}' is already registered by another player. Please choose a unique Trainer ID before purchasing.`,
          },
          200,
          request,
          true
        );
      }

      const isValidDevToken = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
      if (env.TELEMETRY_KV && isValidDevToken && (!chk.record || chk.ownedByCaller)) {
        const prevRec = chk.record && typeof chk.record === 'object' ? chk.record : {};
        await env.TELEMETRY_KV.put(
          `registered_user/${desiredName.toLowerCase()}`,
          JSON.stringify({
            ...prevRec,
            screenName: desiredName,
            deviceHash: isValidDevToken ? devHash : prevRec.deviceHash || '',
            email: email || prevRec.email || '',
            registeredAt: prevRec.registeredAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })
        );
      }

      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName: desiredName,
        email,
        deviceHash: devHash,
      });

      const canIssueDevToken = Boolean(isValidDevToken && (!chk.record || chk.ownedByCaller));
      const deviceIngestToken = canIssueDevToken
        ? await computeDeviceIngestToken(env, devHash, desiredName)
        : '';
      return jsonResponse(
        {
          ok: true,
          available: true,
          ownedByCaller: Boolean(chk.ownedByCaller || !chk.record),
          screenName: desiredName,
          deviceIngestToken,
          seasonPromo: {
            ...seasonWindow,
            introPromoEligible: seasonWindow.isDay15Plus && !introUsed,
            introPromoAlreadyUsed: introUsed,
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
        },
        200,
        request,
        true
      );
    }

    // 5c. Dynamic Season Pass / Intro Promo Checkout Quote (`POST /v1/users/checkout-quote`)
    if ((request.method === 'POST' || request.method === 'GET') && path === '/v1/users/checkout-quote') {
      let body = {};
      if (request.method === 'POST') {
        try {
          body = await request.json();
        } catch (_) {}
      }
      const screenName = sanitizeScreenName(
        body.screenName || url.searchParams.get('screenName') || request.headers.get('X-Trainer-Screen-Name') || ''
      );
      const email = String(body.email || url.searchParams.get('email') || '').trim().toLowerCase();
      const devHash = String(body.deviceHash || url.searchParams.get('deviceHash') || '').trim();
      const ghId = String(body.githubUserId || url.searchParams.get('githubUserId') || '').trim();

      const seasonWindow = getActiveGblSeasonWindow();
      const introUsed = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName,
        email,
        deviceHash: devHash,
        githubUserId: ghId,
      });
      const introEligible = seasonWindow.isDay15Plus && !introUsed;

      return jsonResponse(
        {
          ok: true,
          screenName,
          seasonWindow,
          introPromoEligible: introEligible,
          introPromoAlreadyUsed: introUsed,
          recommendedLinks: {
            supporter: {
              priceUsd: 2,
              label: 'Lifetime Supporter ($2 One-Time • 🛡️ Shield HUD + 🎯 Pacing & Backline Strip + Unlimited Full % + Common Leads + S–D Timing + 25 Local Videos (+5 ⭐) + Core 3 Leagues + Lifetime Logs)',
              stripeUrl: `${STRIPE_PAYMENT_LINKS.supporter}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: BMC_LINKS.supporter,
            },
            pro: {
              priceUsd: introEligible ? 3 : 6,
              isIntroPromo: introEligible,
              label: introEligible
                ? `Legend Pro First-Season Intro Promo ($3 for Remainder of GBL Season • ${seasonWindow.daysRemaining}d left • 15 FPS DVR + 50 Cloud Replays + Shield HUD)`
                : 'Legend Pro 90-Day GBL Season Pass ($6 / Season • 15 FPS DVR + 50 Cloud Replays + Shield HUD)',
              stripeUrl: `${introEligible ? STRIPE_PAYMENT_LINKS.pro_intro : STRIPE_PAYMENT_LINKS.pro_season}?client_reference_id=${encodeURIComponent(screenName)}`,
              stripeMonthlyUrl: `${STRIPE_PAYMENT_LINKS.pro_monthly}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: introEligible ? BMC_LINKS.membership : BMC_LINKS.pro_season,
            },
            vip: {
              priceUsd: introEligible ? 5 : 10,
              isIntroPromo: introEligible,
              label: introEligible
                ? `VIP / Coach First-Season Intro Promo ($5 for Remainder of GBL Season • ${seasonWindow.daysRemaining}d left • 30 FPS Smooth DVR + 150 Cloud Replays)`
                : 'VIP / Coach 90-Day GBL Season Pass ($10 / Season • 30 FPS Smooth DVR + 150 Cloud Replays)',
              stripeUrl: `${introEligible ? STRIPE_PAYMENT_LINKS.vip_intro : STRIPE_PAYMENT_LINKS.vip_season}?client_reference_id=${encodeURIComponent(screenName)}`,
              stripeMonthlyUrl: `${STRIPE_PAYMENT_LINKS.vip_monthly}?client_reference_id=${encodeURIComponent(screenName)}`,
              bmcUrl: introEligible ? BMC_LINKS.membership : BMC_LINKS.vip_season,
            },
          },
          paymentLinks: {
            stripe: STRIPE_PAYMENT_LINKS,
            bmc: BMC_LINKS,
          },
        },
        200,
        request,
        true
      );
    }

    // 6. Buy Me a Coffee & Stripe Automated Key Webhooks (`POST /v1/webhooks/bmc` & `POST /v1/webhooks/stripe`)
    if (request.method === 'POST' && (path === '/v1/webhooks/bmc' || path === '/v1/webhooks/stripe')) {
      const isStripe = path === '/v1/webhooks/stripe';
      const rawBody = await request.text();

      const adminOverride = verifyAdminAuth(request, env).ok;
      if (!adminOverride) {
        const sigCheck = isStripe
          ? await verifyStripeWebhookSignature(request, rawBody, env)
          : await verifyBmcWebhookSignature(request, rawBody, env);
        if (!sigCheck.ok) {
          return jsonResponse({ ok: false, error: sigCheck.error }, 401);
        }
      }

      let body = {};
      try {
        body = JSON.parse(rawBody);
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
      }

      // Deduplicate webhook deliveries by provider event ID
      const rawEventId = String(
        body.id || body.event_id || (body.data && body.data.id) || ''
      ).trim();
      const eventId = rawEventId ? sanitizeId(rawEventId, '') : '';
      const dedupKey = eventId
        ? `webhook_event/${isStripe ? 'stripe' : 'bmc'}/${eventId}`
        : '';
      if (dedupKey && env.TELEMETRY_KV) {
        const alreadyProcessed = await env.TELEMETRY_KV.get(dedupKey, { type: 'text' });
        if (alreadyProcessed) {
          return jsonResponse({ ok: true, deduplicated: true, eventId });
        }
      }

      let amount = 0;
      let levelName = '';
      let supporterName = 'Trainer';
      let supporterEmail = '';
      let supportNote = '';
      let rawScreenNameCandidate = '';
      let isWebhookRenewalEvent = false;
      let stripeSessionId = '';

      if (isStripe) {
        const eventType = String(body.type || '');
        if (
          eventType &&
          !eventType.includes('checkout.session.completed') &&
          !eventType.includes('invoice.paid')
        ) {
          return jsonResponse({ ok: true, ignored: true, eventType });
        }
        const obj = (body.data && body.data.object) || body || {};
        if (
          eventType.includes('checkout.session.completed') &&
          typeof obj.id === 'string' &&
          /^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(obj.id.trim())
        ) {
          stripeSessionId = obj.id.trim();
        }
        if (
          eventType.includes('invoice.paid') ||
          String(obj.billing_reason || '').toLowerCase().includes('subscription_cycle') ||
          String(obj.billing_reason || '').toLowerCase().includes('subscription_update')
        ) {
          isWebhookRenewalEvent = true;
        }
        amount = Number(obj.amount_total ?? obj.amount_paid ?? 0) / 100;
        supporterEmail = String(
          (obj.customer_details && obj.customer_details.email) || obj.customer_email || ''
        )
          .trim()
          .toLowerCase();
        supporterName = String(
          (obj.customer_details && obj.customer_details.name) || supporterEmail || 'Stripe Supporter'
        ).trim();
        const customFields = Array.isArray(obj.custom_fields) ? obj.custom_fields : [];
        for (const cf of customFields) {
          const val = cf && cf.text && cf.text.value ? String(cf.text.value).trim() : '';
          if (val) {
            rawScreenNameCandidate = val;
            break;
          }
        }
        if (!rawScreenNameCandidate && obj.client_reference_id) {
          rawScreenNameCandidate = String(obj.client_reference_id).trim();
        }
        levelName = String((obj.metadata && obj.metadata.tier) || '').toLowerCase();
        supportNote = `Stripe ${eventType || 'checkout'} ($${amount.toFixed(2)})`;
      } else {
        const eventType = String(body.type || body.event || '').toLowerCase();
        if (
          eventType.includes('renew') ||
          eventType.includes('recurring') ||
          eventType.includes('subscription_payment')
        ) {
          isWebhookRenewalEvent = true;
        }
        const data = body.data || body || {};
        amount = Number(data.amount || data.support_coffee_price || 0);
        levelName = String(data.membership_level_name || data.title || data.extra_title || '').toLowerCase();
        supporterName = String(data.supporter_name || data.payer_name || 'Supporter').trim();
        supporterEmail = String(data.supporter_email || data.payer_email || '').trim().toLowerCase();
        supportNote = String(data.support_note || data.message || '').trim();
        const idMatch = supportNote.match(/(?:trainer|id|user|name|@)\s*[:=-]?\s*([A-Za-z0-9_.-]{3,36})/i);
        if (idMatch && idMatch[1]) {
          rawScreenNameCandidate = idMatch[1];
        } else if (/^[A-Za-z0-9_.-]{3,28}$/.test(supportNote)) {
          rawScreenNameCandidate = supportNote;
        } else if (supporterName && /^[A-Za-z0-9_.-]{3,28}$/.test(supporterName)) {
          rawScreenNameCandidate = supporterName;
        }
      }

      const boundScreenName = rawScreenNameCandidate ? sanitizeScreenName(rawScreenNameCandidate) : '';
      const seasonWindow = getActiveGblSeasonWindow();
      const alreadyUsedPromo = await hasUserUsedIntroPromo(env.TELEMETRY_KV, {
        screenName: boundScreenName,
        email: supporterEmail,
      });

      let tier = 'supporter';
      let isSeasonPass = false;
      let isIntroPromo = false;

      if (levelName.includes('vip') || levelName.includes('coach')) {
        tier = 'vip';
        if (amount >= 8.5 || levelName.includes('season')) {
          isSeasonPass = true;
        } else if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (
        levelName.includes('pro') ||
        levelName.includes('legend') ||
        levelName.includes('season')
      ) {
        tier = 'pro';
        if (amount >= 5.5 || levelName.includes('season')) {
          isSeasonPass = true;
        } else if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (amount >= 8.5) {
        tier = 'vip';
        isSeasonPass = true;
      } else if (amount >= 5.5) {
        tier = 'pro';
        isSeasonPass = true;
      } else if (amount >= 4.5) {
        tier = 'vip';
        if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else if (amount >= 2.8) {
        tier = 'pro';
        if (seasonWindow.isDay15Plus && !alreadyUsedPromo) {
          isSeasonPass = true;
          isIntroPromo = true;
        }
      } else {
        tier = 'supporter';
      }

      const preset = TIER_PRESETS[tier] || TIER_PRESETS.supporter;
      const newKey = generateUnlockKey(tier);
      const now = new Date();
      let expiresAt = null;
      if (tier === 'supporter') {
        expiresAt = null; // Lifetime Supporter never expires!
      } else if (isSeasonPass) {
        const seasonEndBufferMs = seasonWindow.endMs + 7 * 86400000;
        const min35DaysMs = now.getTime() + 35 * 86400000;
        const full95DaysMs = now.getTime() + 95 * 86400000;
        expiresAt = new Date(
          isIntroPromo ? Math.max(seasonEndBufferMs, min35DaysMs) : Math.max(seasonEndBufferMs, full95DaysMs)
        ).toISOString();
      } else {
        expiresAt = new Date(now.getTime() + 35 * 24 * 3600 * 1000).toISOString();
      }

      // Check if buyer already has an existing license by boundScreenName or O(1) email_license index
      let screenNameConflict = false;
      let existingMatchedLicense = null;
      if (boundScreenName && env.TELEMETRY_KV) {
        const chk = await checkScreenNameRegistration(env.TELEMETRY_KV, boundScreenName, '', '');
        const existingBoundKey =
          (chk.record && chk.record.boundKey) ||
          (await env.TELEMETRY_KV.get(`user_license/${boundScreenName.toLowerCase()}`, { type: 'text' }));
        const existingLic = existingBoundKey
          ? await loadLicenseByKey(env.TELEMETRY_KV, existingBoundKey)
          : null;
        if (!chk.available || existingLic) {
          const existingRec = chk.record;
          const sameEmail =
            supporterEmail &&
            ((existingRec && existingRec.email && existingRec.email.toLowerCase() === supporterEmail) ||
              (existingLic &&
                existingLic.supporterEmail &&
                existingLic.supporterEmail.toLowerCase() === supporterEmail));
          if (sameEmail && existingLic) {
            existingMatchedLicense = existingLic;
          } else {
            // Different user already owns this screenName — mark conflict so we never overwrite their user_license
            screenNameConflict = true;
          }
        }
      }

      if (!existingMatchedLicense && supporterEmail && env.TELEMETRY_KV) {
        const cleanEmailKey = sanitizeEmailKey(supporterEmail);
        if (cleanEmailKey) {
          const emailLicKey = await env.TELEMETRY_KV.get(`email_license/${cleanEmailKey}`, { type: 'text' });
          if (emailLicKey) {
            existingMatchedLicense = await loadLicenseByKey(env.TELEMETRY_KV, emailLicKey);
          }
        }
      }

      const isExistingComp = Boolean(
        existingMatchedLicense &&
        (String(existingMatchedLicense.tier || '').toLowerCase() === 'comp' || existingMatchedLicense.isComp)
      );
      const isRenewal = Boolean(isWebhookRenewalEvent || (existingMatchedLicense && !isExistingComp));
      const effectiveScreenName = screenNameConflict
        ? ''
        : boundScreenName || (existingMatchedLicense && existingMatchedLicense.boundScreenName) || '';

      if (existingMatchedLicense && isExistingComp) {
        existingMatchedLicense.revoked = true;
        existingMatchedLicense.revokedAt = now.toISOString();
        existingMatchedLicense.rotatedTo = newKey;
        await env.TELEMETRY_KV.put(
          `licenses/${String(existingMatchedLicense.key).trim().toUpperCase()}`,
          JSON.stringify(existingMatchedLicense, null, 2)
        );
      } else if (existingMatchedLicense) {
        const tierRank = { free: 0, comp: 0, supporter: 1, pro: 2, vip: 3 };
        if ((tierRank[tier] || 0) >= (tierRank[existingMatchedLicense.tier] || 0)) {
          existingMatchedLicense.tier = tier;
          existingMatchedLicense.label = preset.label;
        }
        if (expiresAt) {
          const prevExpMs = existingMatchedLicense.expiresAt ? Date.parse(existingMatchedLicense.expiresAt) : 0;
          const durationAddedMs = isSeasonPass ? 95 * 86400000 : 35 * 86400000;
          const extendedMs =
            prevExpMs > now.getTime()
              ? prevExpMs + durationAddedMs
              : Date.parse(expiresAt);
          existingMatchedLicense.expiresAt = new Date(extendedMs).toISOString();
          expiresAt = existingMatchedLicense.expiresAt;
        }
        existingMatchedLicense.revoked = false;
        existingMatchedLicense.everPaid = true;
        existingMatchedLicense.lastRenewedAt = now.toISOString();
        await saveLicenseRecord(env.TELEMETRY_KV, existingMatchedLicense);
      }

      const licenseRecord = {
        key: newKey,
        tier,
        label: preset.label,
        boundScreenName: effectiveScreenName,
        requestedScreenName: boundScreenName || null,
        screenNameConflict,
        everPaid: true,
        isIntroPromo,
        isRenewal,
        renewedFromKey: existingMatchedLicense && !isExistingComp ? existingMatchedLicense.key : null,
        upgradedFromCompKey: existingMatchedLicense && isExistingComp ? existingMatchedLicense.key : null,
        supporterName,
        supporterEmail,
        supportNote,
        createdAt: now.toISOString(),
        expiresAt,
        revoked: false,
        source: isStripe ? 'stripe_webhook' : 'bmc_webhook',
      };

      await saveLicenseRecord(env.TELEMETRY_KV, licenseRecord);
      if (stripeSessionId && env.TELEMETRY_KV) {
        await env.TELEMETRY_KV.put(
          `stripe_session_license/${stripeSessionId}`,
          JSON.stringify({
            key: newKey,
            createdAt: now.toISOString(),
          }),
          { expirationTtl: 86400 * 30 }
        );
      }
      if (dedupKey && env.TELEMETRY_KV) {
        await env.TELEMETRY_KV.put(dedupKey, now.toISOString(), { expirationTtl: 86400 * 30 });
      }
      if (isIntroPromo) {
        await markUserIntroPromoUsed(env.TELEMETRY_KV, {
          screenName: effectiveScreenName,
          email: supporterEmail,
          key: newKey,
        });
      }

      const headlineHtml = isRenewal
        ? `${isStripe ? '🔄 <b>Stripe Subscription Renewal!' : '🔄 <b>Buy Me a Coffee Renewal!'}</b>`
        : `${isStripe ? '💳 <b>New Stripe Subscription Purchase!' : '☕ <b>New Buy Me a Coffee Purchase!'}</b>`;

      ctx.waitUntil(
        sendTelegramMessage(
          env,
          `${headlineHtml}\n` +
            `👤 <b>Trainer:</b> ${escapeHtml(supporterName)} (${escapeHtml(supporterEmail || 'no-email')})\n` +
            `💵 <b>Amount:</b> $${amount.toFixed(2)}${isIntroPromo ? ' (Day 15+ First-Season Promo!)' : ''}${isRenewal ? ' (RENEWAL)' : ' (NEW PURCHASE)'}\n` +
            `🏅 <b>Paid Tier:</b> <code>${escapeHtml(preset.label)} (${tier.toUpperCase()})</code>\n` +
            `🔑 <b>Unlock Key:</b> <code>${escapeHtml(newKey)}</code>` +
            (existingMatchedLicense ? ` (Also extended <code>${escapeHtml(existingMatchedLicense.key)}</code>)` : '') +
            `\n` +
            `⏳ <b>Expires:</b> <code>${escapeHtml(expiresAt ? expiresAt.slice(0, 10) : 'LIFETIME')}</code>\n` +
            (effectiveScreenName
              ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(effectiveScreenName)}</code>\n` +
                `🌐 <b>Vault URL:</b> https://dvr.silphscopepvp.com/u/${encodeURIComponent(effectiveScreenName)}\n`
              : screenNameConflict
              ? `⚠️ <b>Duplicate ID Requested:</b> <code>@${escapeHtml(boundScreenName)}</code> (Buyer can claim via email in-app)\n`
              : '') +
            (supportNote ? `💬 <b>Note:</b> ${escapeHtml(supportNote)}` : '')
        )
      );

      return jsonResponse({
        ok: true,
        source: licenseRecord.source,
        isRenewal,
        tier,
        unlockKeyMasked: maskSecretKey(newKey),
        boundScreenName: effectiveScreenName || null,
        screenNameConflict,
        isIntroPromo,
        expiresAt,
      });
    }

    // 7. Cloud R2 Replay Vault Upload (`POST /v1/replays/upload`)
    if (request.method === 'POST' && path === '/v1/replays/upload') {
      try {
        const auth = await verifyClientAuth(request, env);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
        const { screenName } = auth;

        const rl = await checkAndIncrementRateLimit(
          env.TELEMETRY_KV,
          'replay_upload',
          `${getClientIp(request)}_${screenName}`,
          20,
          600
        );
        if (!rl.allowed) {
          return jsonResponse({ ok: false, error: 'Rate limit exceeded for Replay Vault upload.' }, 429);
        }

        if (!env.REPLAY_BUCKET) {
          return jsonResponse({ ok: false, error: 'R2 Replay Bucket not bound on Worker.' }, 503);
        }

        const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
        const MAX_TRACE_BYTES = 24 * 1024 * 1024;

        const contentType = request.headers.get('Content-Type') || '';
        let videoBytes = null;
        let deepTraceText = '';
        let metadata = {};

        if (contentType.includes('multipart/form-data')) {
          const form = await request.formData();
          const videoFile = form.get('video');
          const tracePart = form.get('deep_trace');
          const metaPart = form.get('metadata');

          if (videoFile && typeof videoFile.arrayBuffer === 'function') {
            if (typeof videoFile.size === 'number' && videoFile.size > MAX_VIDEO_BYTES) {
              return jsonResponse({ ok: false, error: 'Replay video exceeds 64 MiB limit.' }, 413);
            }
            videoBytes = new Uint8Array(await videoFile.arrayBuffer());
          }
          if (tracePart) {
            deepTraceText = typeof tracePart === 'string' ? tracePart : await tracePart.text();
          }
          if (metaPart) {
            const metaStr = typeof metaPart === 'string' ? metaPart : await metaPart.text();
            try {
              metadata = JSON.parse(metaStr);
            } catch (_) {
              metadata = {};
            }
          }
        } else {
          let body;
          try {
            body = await request.json();
          } catch (_) {
            return jsonResponse({ ok: false, error: 'Invalid Replay request payload.' }, 400);
          }
          metadata = body.metadata || {};
          deepTraceText = String(body.deepTraceJsonl || '');
          if (typeof body.videoBase64 === 'string' && body.videoBase64.length > 0) {
            if (body.videoBase64.length > Math.ceil(MAX_VIDEO_BYTES * 1.38)) {
              return jsonResponse({ ok: false, error: 'Replay video payload exceeds 64 MiB limit.' }, 413);
            }
            const binaryStr = atob(body.videoBase64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
              bytes[i] = binaryStr.charCodeAt(i);
            }
            videoBytes = bytes;
          }
        }

        if (videoBytes && videoBytes.byteLength > MAX_VIDEO_BYTES) {
          return jsonResponse({ ok: false, error: 'Replay video exceeds 64 MiB limit.' }, 413);
        }
        if (deepTraceText && deepTraceText.length > MAX_TRACE_BYTES) {
          return jsonResponse({ ok: false, error: 'Replay trace exceeds 24 MiB limit.' }, 413);
        }

        const inputKey = String(
          metadata.unlockKey || request.headers.get('X-SilphScope-Unlock-Key') || ''
        ).trim();
        const devHash = String(
          metadata.deviceHash || metadata.deviceId || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const licenseInfo = await resolveUserLicense(
          env,
          env.TELEMETRY_KV,
          screenName,
          inputKey,
          '',
          '',
          devHash,
          '',
          {
            isServerVerifiedGh: false,
            isOwnerCaller: Boolean(inputKey),
          }
        );
        const hasCloudUploadAccess =
          licenseInfo.active &&
          !licenseInfo.screenNameConflict &&
          (licenseInfo.tier === 'pro' ||
            licenseInfo.tier === 'vip' ||
            (licenseInfo.tier === 'comp' && Number(licenseInfo.maxRollingBattles || 0) > 0));
        if (!hasCloudUploadAccess) {
          return jsonResponse(
            {
              ok: false,
              error:
                licenseInfo.tier === 'supporter'
                  ? 'Lifetime Supporter retains past pinned cloud replays for 365 days, plus 25 local on-device videos (+5 pinned). Upgrade to Legend Pro ($3/mo or $6/season) for new Cloud R2 Replay Vault uploads.'
                  : 'Active Legend Pro, VIP, or Cloud Comp Unlock Key required for Cloud R2 Replay Vault uploads.',
              tier: licenseInfo.tier,
            },
            403
          );
        }

        // Verify caller actually proved ownership of this license (via unlockKey, verified GitHub, session, or bound deviceHash)
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          metadata
        );
        const matchesBoundDev =
          devHash.length >= 8 &&
          !devHash.toLowerCase().startsWith('web-') &&
          licenseInfo.boundDeviceHash &&
          String(licenseInfo.boundDeviceHash).toLowerCase() === devHash.toLowerCase();
        if (!ownerAuth.isOwner && !matchesBoundDev && !inputKey && !isServerVerifiedGh) {
          return jsonResponse(
            {
              ok: false,
              error: 'Owner authentication (Unlock Key, Session, or bound device) required to upload replays.',
            },
            403
          );
        }

        const hasVideo = Boolean(videoBytes && videoBytes.byteLength > 0);
        const hasTrace = Boolean(deepTraceText && deepTraceText.trim().length > 0);
        if (!hasVideo) {
          return jsonResponse({ ok: false, error: 'Missing MP4 video payload for Replay Vault.' }, 400);
        }
        if (!isValidMp4Bytes(videoBytes)) {
          return jsonResponse({ ok: false, error: 'Invalid MP4 container header.' }, 400);
        }

        const traceBytesLen = hasTrace ? new TextEncoder().encode(deepTraceText).byteLength : 0;
        const incomingBytes = videoBytes.byteLength + traceBytesLen;

        // Enforce 9.0 GB Global R2 Hard Cap so Cloudflare costs remain $0.00
        const maxGlobalGb = Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0;
        const maxGlobalBytes = maxGlobalGb * 1024 * 1024 * 1024;
        const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, screenName);

        let globalStats = await getGlobalR2Stats(env.TELEMETRY_KV);
        if (globalStats.totalBytes + incomingBytes > maxGlobalBytes) {
          return jsonResponse(
            {
              ok: false,
              error: `Global Cloud Replay Vault safety cap (${maxGlobalGb} GB) reached. Zero-overage guard active.`,
            },
            507
          );
        }

        const now = new Date();
        const battleId = sanitizeId(
          metadata.battleId || `dvr_${now.getTime()}`,
          `dvr_${now.getTime()}`
        );
        const existingItem = (indexObj.items || []).find((i) => i.battleId === battleId);
        const shareId = existingItem && existingItem.shareId ? existingItem.shareId : generateShareId();

        const videoKey = `replays/${screenName}/${battleId}_video.mp4`;
        const traceKey = `replays/${screenName}/${battleId}_deep_trace.jsonl`;
        const league = cleanDvrLeagueName(metadata.league || 'GBL').slice(0, 64);
        const result = String(metadata.result || 'BATTLE').slice(0, 32);
        const matchupSummary = String(resolveFullTeamMatchupSummary(metadata, deepTraceText) || '').slice(0, 180);
        const frameCount = Math.max(0, Math.min(20000, Number(metadata.frameCount) || 0));
        const durationSec = Math.max(1, Math.min(600, Number(metadata.durationSec) || Math.round(frameCount / 10)));
        const appVersion = String(metadata.appVersion || '7.13').slice(0, 32);
        const allowCloudPinning = Number(licenseInfo.maxPinnedBattles || 0) > 0;
        const isPinned =
          allowCloudPinning &&
          Boolean(metadata.isPinned !== undefined ? metadata.isPinned : existingItem && existingItem.isPinned);
        const isPublic = Boolean(
          metadata.isPublic !== undefined ? metadata.isPublic : existingItem && existingItem.isPublic
        );
        const hideNames = Boolean(
          metadata.hideNames !== undefined ? metadata.hideNames : existingItem && existingItem.hideNames
        );

        await env.REPLAY_BUCKET.put(videoKey, videoBytes, {
          httpMetadata: { contentType: 'video/mp4' },
          customMetadata: { screenName, battleId, shareId },
        });
        if (hasTrace) {
          await env.REPLAY_BUCKET.put(traceKey, deepTraceText.trim() + '\n', {
            httpMetadata: { contentType: 'application/x-ndjson' },
            customMetadata: { screenName, battleId, shareId },
          });
        }

        const prevBytes = existingItem ? Number(existingItem.totalBytes) || 0 : 0;
        const prevCountDelta = existingItem ? 0 : 1;

        const replayEntry = {
          battleId,
          shareId,
          screenName,
          videoKey,
          traceKey: hasTrace ? traceKey : null,
          videoBytes: videoBytes.byteLength,
          traceBytes: traceBytesLen,
          totalBytes: incomingBytes,
          league,
          result,
          matchupSummary,
          frameCount,
          durationSec,
          appVersion,
          isPinned,
          isPublic,
          hideNames,
          createdAt: existingItem && existingItem.createdAt ? existingItem.createdAt : now.toISOString(),
          uploadedAt: existingItem && existingItem.uploadedAt ? existingItem.uploadedAt : now.toISOString(),
          updatedAt: now.toISOString(),
        };

        indexObj.items = [
          replayEntry,
          ...(indexObj.items || []).filter((i) => i.battleId !== battleId),
        ];

        await adjustGlobalR2Stats(
          env.TELEMETRY_KV,
          incomingBytes - prevBytes,
          prevCountDelta
        );

        await env.TELEMETRY_KV.put(`share_lookup/${shareId}`, JSON.stringify(replayEntry));

        const usage = await enforceUserReplayQuota(
          env,
          env.TELEMETRY_KV,
          screenName,
          licenseInfo,
          indexObj
        );
        await saveUserReplayIndex(env.TELEMETRY_KV, screenName, indexObj);

        return jsonResponse({
          ok: true,
          screenName,
          battleId,
          shareId,
          shareUrl: `${url.origin}/watch/${shareId}?lg=between_lead`,
          tier: licenseInfo.tier,
          isPinned,
          isPublic,
          usage,
        });
      } catch (err) {
        console.error('POST /v1/replays/upload error:', err);
        return jsonResponse(
          { ok: false, error: 'Internal server error uploading replay.' },
          500
        );
      }
    }

    // 7b. Unified Vault & Simulator Login (`POST /v1/auth/login`)
    if (request.method === 'POST' && path === '/v1/auth/login') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        }
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const rawTarget = String(
        body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''
      ).trim();
      const targetScreenName = rawTarget ? sanitizeScreenName(rawTarget) : '';

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'auth_login',
        `${getClientIp(request)}_${targetScreenName || 'anon'}`,
        12,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            error: 'Too many login attempts. Please wait a few minutes and try again.',
          },
          429,
          request,
          true
        );
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        targetScreenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            error:
              ownerAuth.error ||
              'Authentication failed. Check your Unlock Key or Vault Password.',
          },
          ownerAuth.status || 403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || targetScreenName;
      const licInfo = ownerAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
      const authRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedName));
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);

      const loginResp = jsonResponse(
        {
          ok: true,
          isOwner: true,
          authMethod: ownerAuth.authMethod,
          screenName: resolvedName,
          sessionToken: ownerAuth.sessionToken,
          tier: licInfo.tier || 'free',
          active: Boolean(licInfo.active),
          everPaid: Boolean(licInfo.everPaid),
          signature: licInfo.signature || '',
          license: licInfo,
          limits: licInfo,
          hasPassword: Boolean(authRec && authRec.passwordHash),
          githubUsername:
            (authRec && authRec.githubUsername) || licInfo.boundGitHubUsername || '',
          settings: indexObj.settings,
        },
        200,
        request,
        true
      );
      if (resolvedName && ownerAuth.sessionToken) {
        appendVaultAuthCookies(loginResp, resolvedName, ownerAuth.sessionToken);
      }
      return loginResp;
    }

    // 7b-1b. Vault Logout (Clears HttpOnly Session Cookie) (`POST /v1/auth/logout`)
    if (request.method === 'POST' && path === '/v1/auth/logout') {
      const logoutResp = jsonResponse({ ok: true }, 200, request, true);
      return clearVaultAuthCookies(logoutResp);
    }

    // 7b-2. Lightweight Session & Key Tier Verification (`POST /v1/auth/session-check`)
    if (request.method === 'POST' && path === '/v1/auth/session-check') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        }
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const rawTarget = String(
        body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''
      ).trim();
      const targetScreenName = rawTarget ? sanitizeScreenName(rawTarget) : '';

      let resolvedName = '';
      let activeTok = '';
      let effTier = 'free';

      const reqSess = String(body.sessionToken || request.headers.get('X-Vault-Session') || '').trim();
      const reqUnlock = String(body.unlockKey || body.key || request.headers.get('X-SilphScope-Unlock-Key') || '').trim();
      const reqDev = String(body.deviceHash || body.deviceId || request.headers.get('X-Device-Hash') || '').trim();

      if (reqSess || reqUnlock) {
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          targetScreenName,
          { sessionToken: reqSess, unlockKey: reqUnlock, deviceHash: reqDev }
        );
        if (ownerAuth.isOwner) {
          resolvedName = ownerAuth.screenName || targetScreenName;
          activeTok = ownerAuth.sessionToken || reqSess;
          effTier = String((ownerAuth.licenseInfo && ownerAuth.licenseInfo.tier) || 'free').toLowerCase();
          if (effTier === 'free' && ownerAuth.authMethod === 'session' && ownerAuth.verifiedSession) {
            effTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, ownerAuth.verifiedSession);
          }
        }
      }

      if (!resolvedName) {
        const cookieTokens = extractAllCookieSessionTokens(request);
        for (const candTok of cookieTokens) {
          const vVer = await verifyVaultSessionToken(env, candTok, env.TELEMETRY_KV);
          if (vVer && vVer.valid && vVer.screenName) {
            resolvedName = vVer.screenName;
            activeTok = candTok;
            effTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, vVer);
            break;
          }
        }
      }

      if (!resolvedName) {
        return jsonResponse(
          { ok: true, authenticated: false, tier: 'free' },
          200,
          request,
          true
        );
      }

      const checkResp = jsonResponse(
        {
          ok: true,
          authenticated: true,
          screenName: resolvedName,
          tier: effTier || 'free',
          sessionToken: activeTok,
        },
        200,
        request,
        true
      );
      if (resolvedName && activeTok) {
        appendVaultAuthCookies(checkResp, resolvedName, activeTok);
      }
      return checkResp;
    }

    // 7c. Set or Update User Password (`POST /v1/auth/set-password`)
    if (request.method === 'POST' && path === '/v1/auth/set-password') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let authScreenName = '';
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, true, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        authScreenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const targetName = sanitizeScreenName(body.screenName || authScreenName || '');
      const newPassword = String(body.newPassword || '').trim();
      if (!targetName || targetName === 'anonymous') {
        return jsonResponse({ ok: false, error: 'Enter a valid Trainer ID first.' }, 400, request, true);
      }
      if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse(
          { ok: false, error: 'Password must be between 8 and 128 characters.' },
          400,
          request,
          true
        );
      }

      const rl = await checkAndIncrementRateLimit(
        env.TELEMETRY_KV,
        'set_password',
        `${getClientIp(request)}_${targetName}`,
        10,
        600
      );
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many password update attempts. Please wait a few minutes.' },
          429,
          request,
          true
        );
      }

      const existingAuth = await loadUserAuthRecord(env.TELEMETRY_KV, targetName);
      const devHash = String(body.deviceHash || request.headers.get('X-Device-Hash') || '').trim();

      let authorizedToSet = false;
      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        targetName,
        {
          ...body,
          password: body.currentPassword || body.password || '',
        }
      );

      if (ownerAuth.isOwner) {
        authorizedToSet = true;
      } else if (!existingAuth || !existingAuth.passwordHash) {
        // Allow first-time password creation without prior password if caller proves ownership via registered or brand-new unclaimed non-web deviceHash
        const isValidNonWebDev = devHash.length >= 8 && !devHash.toLowerCase().startsWith('web-');
        const chk = await checkScreenNameRegistration(env.TELEMETRY_KV, targetName, devHash, '');
        if (chk.ownedByCaller) {
          authorizedToSet = true;
        } else if (chk.available && !chk.record && isValidNonWebDev && providedKey) {
          const nowIso = new Date().toISOString();
          if (env.TELEMETRY_KV) {
            await env.TELEMETRY_KV.put(
              `registered_user/${targetName.toLowerCase()}`,
              JSON.stringify({
                screenName: targetName,
                deviceHash: devHash,
                registeredAt: nowIso,
                updatedAt: nowIso,
              })
            );
          }
          authorizedToSet = true;
        }
      }

      if (!authorizedToSet) {
        return jsonResponse(
          {
            ok: false,
            error:
              'Authenticate from your registered primary phone, Unlock Key, or current password before setting or changing your Vault Password.',
          },
          403,
          request,
          true
        );
      }

      const salt = generateSecureSaltHex(16);
      const passwordHash = await hashUserPassword(env, newPassword, salt);
      const updatedAuth = existingAuth || { screenName: targetName };
      updatedAuth.passwordSalt = salt;
      updatedAuth.passwordHash = passwordHash;
      updatedAuth.sessionEpoch = (Number(updatedAuth.sessionEpoch) || 1) + 1;
      if (ownerAuth.licenseInfo && ownerAuth.licenseInfo.key) {
        updatedAuth.boundKey = ownerAuth.licenseInfo.key;
      }
      await saveUserAuthRecord(env.TELEMETRY_KV, targetName, updatedAuth);

      const tier = (ownerAuth.licenseInfo && ownerAuth.licenseInfo.tier) || 'free';
      const sessionToken = await createVaultSessionToken(
        env,
        targetName,
        tier,
        365,
        updatedAuth.sessionEpoch
      );
      const setPwResp = jsonResponse(
        {
          ok: true,
          screenName: targetName,
          hasPassword: true,
          sessionToken,
        },
        200,
        request,
        true
      );
      appendVaultAuthCookies(setPwResp, targetName, sessionToken);
      return setPwResp;
    }

    // 7c-sync. Cloudflare D1 Multi-Device Vault Delta Sync (`GET / POST / PUT /v1/sync/vault`)
    if (
      (request.method === 'GET' || request.method === 'POST' || request.method === 'PUT') &&
      path === '/v1/sync/vault'
    ) {
      if (!env.SYNC_DB) {
        return jsonResponse(
          { ok: false, error: 'SYNC_DB (Cloudflare D1) is not configured on this Worker.' },
          500,
          request,
          true
        );
      }

      let body = {};
      if (request.method === 'POST' || request.method === 'PUT') {
        try {
          const rawText = await request.text();
          if (rawText.length > 8 * 1024 * 1024) {
            return jsonResponse(
              { ok: false, error: 'Sync payload exceeds 8 MB safety limit.' },
              413,
              request,
              true
            );
          }
          body = rawText ? JSON.parse(rawText) : {};
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON sync payload.' }, 400, request, true);
        }
      }

      // Also check sspvp_vault_session cookie if X-Vault-Session header was omitted (Companion convenience)
      if (!body.sessionToken && !request.headers.get('X-Vault-Session')) {
        const cookieHdr = request.headers.get('Cookie') || '';
        const m = cookieHdr.match(/(?:^|;\s*)sspvp_vault_session=([^;]+)/);
        if (m && m[1]) {
          try {
            body.sessionToken = decodeURIComponent(m[1].trim());
          } catch (_) {}
        }
      }

      const targetName = sanitizeScreenName(
        body.screenName ||
          url.searchParams.get('user') ||
          url.searchParams.get('screenName') ||
          request.headers.get('X-Trainer-Screen-Name') ||
          ''
      );

      // Zero-KV-write in-memory rate limit (protects 1,000/day KV write quota!)
      const memRl = checkMemoryRateLimit(
        'd1_vault_sync',
        `${getClientIp(request)}_${targetName || 'anon'}`,
        120,
        600
      );
      if (!memRl.allowed) {
        return jsonResponse(
          { ok: false, error: 'Sync rate limit reached. Please wait a minute before syncing again.' },
          429,
          request,
          true
        );
      }

      const syncAuth = await authenticateD1SyncCaller(
        request,
        env,
        env.TELEMETRY_KV,
        targetName,
        body
      );
      if (!syncAuth.ok) {
        return jsonResponse(
          {
            ok: false,
            screenName: syncAuth.screenName || targetName,
            hasPassword: Boolean(syncAuth.hasPassword),
            requiresPassword: Boolean(syncAuth.requiresPassword),
            error: syncAuth.error,
          },
          syncAuth.status || 403,
          request,
          true
        );
      }

      const resolvedName = syncAuth.screenName;
      const sinceServerMs = Math.max(
        0,
        Number(
          body.sinceServerMs ??
            url.searchParams.get('sinceServerMs') ??
            url.searchParams.get('since') ??
            0
        ) || 0
      );

      try {
        let writeStats = {
          wroteAnything: false,
          prevServerUpdatedMs: 0,
          logsUpserted: 0,
          teamsUpserted: 0,
          builtPokemonUpserted: 0,
          show6RostersUpserted: 0,
          serverUpdatedMs: 0,
          pushedLogIds: [],
          pushedTeamIds: [],
          pushedBuiltPokemonIds: [],
          pushedShow6RosterKeys: [],
          pushedSettings: false,
          pushedExternalMeta: false,
          externalMetaMergedFromServer: false,
        };
        if (request.method === 'POST' || request.method === 'PUT') {
          writeStats = await upsertVaultBatchIntoD1(env.SYNC_DB, resolvedName, {
            settingsMap: body.userSettings || body.settings || null,
            settingsUpdatedAt: Number(body.settingsUpdatedAt) || 0,
            externalMetaSnapshots: body.externalMetaSnapshots || null,
            externalMetaUpdatedAt: Number(body.externalMetaUpdatedAt) || 0,
            battleLogs: body.battleLogs || [],
            teamPresets: body.teamPresets || [],
            builtPokemon: body.builtPokemon || [],
            show6Rosters: body.show6Rosters || [],
            deletedLogIds: body.deletedLogIds || [],
            deletedTeamIds: body.deletedTeamIds || [],
            deletedTeamTimestamps: body.deletedTeamTimestamps || {},
            isFullTeamOrder: Boolean(body.isFullTeamOrder),
            teamOrder: body.teamOrder || null,
            deletedBuiltPokemonIds: body.deletedBuiltPokemonIds || [],
            deletedShow6RosterKeys: body.deletedShow6RosterKeys || [],
            source: body.isInitialMigration ? 'device_migration' : String(body.source || 'app_sync'),
            migratedFromGithub: Boolean(body.migratedFromGithub || body.isInitialMigration),
          });
        }

        const mergeRes = await maybeRunV761MultiMetaMergeInD1(env.SYNC_DB, resolvedName);

        const effectiveSinceMs =
          mergeRes.didMerge && sinceServerMs > 0
            ? Math.min(sinceServerMs, Math.max(0, mergeRes.mergeServerMs - 1))
            : sinceServerMs;
        const effectivePrevServerMs = mergeRes.didMerge
          ? mergeRes.mergeServerMs
          : writeStats.prevServerUpdatedMs || 0;

        const pulled = await pullVaultDeltasFromD1(env.SYNC_DB, resolvedName, {
          sinceServerMs: effectiveSinceMs,
          isPaidOrAlumni: syncAuth.isPaidOrAlumni,
          prevServerUpdatedMs: effectivePrevServerMs,
          writeServerUpdatedMs: writeStats.wroteAnything ? writeStats.serverUpdatedMs || 0 : 0,
          pushedLogIds: writeStats.pushedLogIds || [],
          pushedTeamIds: writeStats.pushedTeamIds || [],
          pushedBuiltPokemonIds: writeStats.pushedBuiltPokemonIds || [],
          pushedShow6RosterKeys: writeStats.pushedShow6RosterKeys || [],
          pushedSettings: Boolean(writeStats.pushedSettings),
          pushedExternalMeta: Boolean(writeStats.pushedExternalMeta),
          externalMetaMergedFromServer: Boolean(writeStats.externalMetaMergedFromServer),
          clientTeamsDigest: String(body.teamsDigest || url.searchParams.get('teamsDigest') || ''),
          clientTeamOrderDigest: String(
            body.teamOrderDigest || url.searchParams.get('teamOrderDigest') || ''
          ),
          requestFullTeamSnapshot: Boolean(body.requestFullTeamSnapshot),
        });

        const devHashHdr = String(
          body.deviceHash || request.headers.get('X-Device-Hash') || ''
        ).trim();
        const deviceIngestToken =
          devHashHdr.length >= 8 && !devHashHdr.toLowerCase().startsWith('web-')
            ? await computeDeviceIngestToken(env, devHashHdr, resolvedName)
            : '';

        const licInfo = syncAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
        const syncResp = jsonResponse(
          {
            ok: true,
            screenName: resolvedName,
            authMethod: syncAuth.authMethod,
            hasPassword: Boolean(syncAuth.hasPassword),
            promptSetPassword: Boolean(syncAuth.promptSetPassword),
            sessionToken: syncAuth.sessionToken || '',
            deviceIngestToken,
            tier: licInfo.tier || 'free',
            active: Boolean(licInfo.active),
            everPaid: Boolean(licInfo.everPaid),
            signature: licInfo.signature || '',
            license: licInfo,
            serverSyncMs: Math.max(
              pulled.serverSyncMs || 0,
              writeStats.serverUpdatedMs || 0,
              mergeRes.mergeServerMs || 0
            ),
            serverTeamsDigest: pulled.serverTeamsDigest || writeStats.serverTeamsDigest || '',
            serverTeamOrderDigest:
              pulled.serverTeamOrderDigest || writeStats.serverTeamOrderDigest || '',
            teamOrder: pulled.teamOrder || writeStats.serverTeamOrder || null,
            teamsSnapshotFull: Boolean(pulled.teamsSnapshotFull),
            shortCircuited: Boolean(pulled.shortCircuited && !writeStats.wroteAnything),
            totalActiveLogs: pulled.totalActiveLogs,
            totalActiveTeams: pulled.totalActiveTeams,
            totalActiveBuiltPokemon:
              pulled.totalActiveBuiltPokemon ?? writeStats.totalActiveBuiltPokemon ?? null,
            totalActiveShow6Rosters:
              pulled.totalActiveShow6Rosters ?? writeStats.totalActiveShow6Rosters ?? null,
            pushedLogsCount: writeStats.logsUpserted || 0,
            pushedTeamsCount: writeStats.teamsUpserted || 0,
            pushedBuiltPokemonCount: writeStats.builtPokemonUpserted || 0,
            pushedShow6RostersCount: writeStats.show6RostersUpserted || 0,
            userSettings: pulled.settings,
            settingsUpdatedAt: pulled.settingsUpdatedAt,
            externalMetaSnapshots: pulled.externalMetaSnapshots ?? null,
            externalMetaUpdatedAt: pulled.externalMetaUpdatedAt || 0,
            battleLogs: pulled.upsertedLogs,
            deletedLogIds: pulled.deletedLogIds,
            teamPresets: pulled.upsertedTeams,
            deletedTeamIds: pulled.deletedTeamIds,
            deletedTeamMeta: pulled.deletedTeamMeta || [],
            builtPokemon: pulled.upsertedBuiltPokemon,
            deletedBuiltPokemonIds: pulled.deletedBuiltPokemonIds,
            show6Rosters: pulled.upsertedShow6Rosters || [],
            deletedShow6RosterKeys: pulled.deletedShow6RosterKeys || [],
          },
          200,
          request,
          true
        );
        if (resolvedName && syncAuth.sessionToken) {
          appendVaultAuthCookies(syncResp, resolvedName, syncAuth.sessionToken);
        }
        return syncResp;
      } catch (err) {
        console.error('D1 /v1/sync/vault error:', err);
        return jsonResponse(
          { ok: false, error: `Cloud Vault sync error: ${err.message || String(err)}` },
          500,
          request,
          true
        );
      }
    }

    // 7e. Update DVR Vault Visibility Settings (`POST /v1/replays/settings`)
    if (request.method === 'POST' && path === '/v1/replays/settings') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          { ok: false, error: 'Only the authenticated vault owner can change visibility settings.' },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
      indexObj.settings = normalizeVaultSettings({
        ...indexObj.settings,
        ...(body.publicVisibility !== undefined ? { publicVisibility: body.publicVisibility } : {}),
        ...(body.hideNamesPublic !== undefined ? { hideNamesPublic: body.hideNamesPublic } : {}),
      });
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        {
          ok: true,
          screenName: resolvedName,
          settings: indexObj.settings,
        },
        200,
        request,
        true
      );
    }

    // 8. List User's Cloud R2 Replays (`GET /v1/replays/list`) — Supports Owner Mode, Public Visitor Mode & `@Featured`
    if (request.method === 'GET' && (path === '/v1/replays/list' || path === '/v1/replays/featured')) {
      const auth = await verifyClientAuth(request, env, true, true);
      const rawUserParam =
        path === '/v1/replays/featured'
          ? 'Featured'
          : url.searchParams.get('user') || '';
      const isFeaturedQuery =
        rawUserParam.toLowerCase() === 'featured' || rawUserParam.toLowerCase() === '_featured';

      if (isFeaturedQuery) {
        const featIndex = await loadUserReplayIndex(env.TELEMETRY_KV, '_featured');
        const featItems = featIndex.items || [];
        return jsonResponse({
          ok: true,
          isOwner: false,
          canStar: false,
          screenName: 'Featured',
          visibility: 'all',
          settings: { publicVisibility: 'all', hideNamesPublic: false },
          hiddenRollingCount: 0,
          totalStarredCount: featItems.length,
          totalPublicCount: featItems.length,
          items: featItems.map((item) => ({
            ...item,
            league: cleanDvrLeagueName(item.league || 'GBL'),
            isPinned: true,
            isPublic: true,
            shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
            videoStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/video.mp4`,
            traceStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/trace.jsonl`,
          })),
        });
      }

      const requestedUser = rawUserParam
        ? sanitizeScreenName(rawUserParam)
        : auth.ok && auth.screenName
        ? auth.screenName
        : sanitizeScreenName(
            request.headers.get('X-Trainer-Screen-Name') ||
              request.headers.get('X-SilphScope-Screen-Name') ||
              ''
          );

      if (!requestedUser || requestedUser === 'anonymous') {
        return jsonResponse({ ok: false, error: 'Please specify a Trainer ID.' }, 400, request, true);
      }

      const rawSinceParam = (url.searchParams.get('since') || '').trim();
      const sinceMs = rawSinceParam
        ? /^\d+$/.test(rawSinceParam)
          ? Math.max(0, Number(rawSinceParam) || 0)
          : Math.max(0, Date.parse(rawSinceParam) || 0)
        : 0;
      const wantDelta =
        url.searchParams.get('delta') === '1' || url.searchParams.get('delta') === 'true';

      const formatReplayItemForClient = (item) => ({
        ...item,
        league: cleanDvrLeagueName(item.league || 'GBL'),
        isPinned: Boolean(item.isPinned),
        isPublic: Boolean(item.isPublic),
        shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
        videoStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/video.mp4`,
        traceStreamUrl: `${url.origin}/v1/replays/stream/${item.shareId}/trace.jsonl`,
      });

      const computeIndexUpdatedMs = (idxObj) => {
        let maxMs = idxObj && idxObj.updatedAt ? Date.parse(idxObj.updatedAt) || 0 : 0;
        for (const it of idxObj?.items || []) {
          const t = Date.parse(it.updatedAt || it.uploadedAt || '') || 0;
          if (t > maxMs) maxMs = t;
        }
        for (const d of idxObj?.deletedReplays || []) {
          const t = Number(d.deletedAtMs) || 0;
          if (t > maxMs) maxMs = t;
        }
        return maxMs;
      };

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        requestedUser
      );

      if (ownerAuth.isOwner) {
        const resolvedName = ownerAuth.screenName || requestedUser;
        const licenseInfo = ownerAuth.licenseInfo || { ...TIER_PRESETS.free, active: false };
        const authRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedName));
        const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
        const shouldEnforceCloudQuota =
          licenseInfo.active ||
          licenseInfo.expiredFromTier === 'comp' ||
          (!licenseInfo.everPaid && (indexObj.items || []).length > 0);
        const baseUsage = shouldEnforceCloudQuota
          ? await enforceUserReplayQuota(
              env,
              env.TELEMETRY_KV,
              resolvedName,
              licenseInfo,
              indexObj
            )
          : {
              mutated: false,
              usedBytes: (indexObj.items || []).reduce((s, i) => s + (Number(i.totalBytes) || 0), 0),
              usedMb: Number(
                (
                  (indexObj.items || []).reduce((s, i) => s + (Number(i.totalBytes) || 0), 0) /
                  (1024 * 1024)
                ).toFixed(2)
              ),
              rollingCount: (indexObj.items || []).filter((i) => !i.isPinned).length,
              pinnedCount: (indexObj.items || []).filter((i) => i.isPinned).length,
            };
        const usage = {
          ...baseUsage,
          publicCount: (indexObj.items || []).filter((i) => Boolean(i.isPublic)).length,
        };
        if (baseUsage.mutated) {
          await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);
        }

        const indexUpdatedMs = computeIndexUpdatedMs(indexObj);
        let userThemeId = DEFAULT_WORKER_THEME_ID;
        let showThemeWatermark = true;
        if (env.SYNC_DB && resolvedName) {
          try {
            const cleanD1User = sanitizeScreenName(resolvedName);
            if (cleanD1User) {
              const stRow = await env.SYNC_DB.prepare(
                'SELECT settings_json FROM user_vault_state WHERE screen_name = ?1'
              )
                .bind(cleanD1User)
                .first();
              if (stRow && stRow.settings_json) {
                const parsedSt = sanitizeVaultSettingsForD1(JSON.parse(stRow.settings_json));
                const rawT = parsedSt['S:gbl_app_theme_id'] || parsedSt['gbl_app_theme_id'] || '';
                if (rawT) userThemeId = normalizeWorkerThemeId(rawT);
                const rawWm = parsedSt['B:gbl_show_theme_watermark'] ?? parsedSt['gbl_show_theme_watermark'];
                if (rawWm !== undefined && rawWm !== '') {
                  const lowWm = String(rawWm).trim().toLowerCase();
                  showThemeWatermark = lowWm !== 'false' && lowWm !== '0';
                }
              }
            }
          } catch (_) {}
        }

        const devHashHdr = (request.headers.get('X-Device-Hash') || '').trim();
        const deviceIngestToken =
          devHashHdr.length >= 8 && !devHashHdr.toLowerCase().startsWith('web-')
            ? await computeDeviceIngestToken(env, devHashHdr, resolvedName)
            : '';
        const allItems = indexObj.items || [];

        const baseOwnerResp = {
          userThemeId,
          showThemeWatermark,
          ok: true,
          isOwner: true,
          isFounder: isFounderAuthOrLicense(authRec, licenseInfo),
          canStar: true,
          screenName: resolvedName,
          sessionToken: ownerAuth.sessionToken,
          deviceIngestToken,
          tier: licenseInfo.tier || 'free',
          active: Boolean(licenseInfo.active),
          hasPassword: Boolean(authRec && authRec.passwordHash),
          githubUsername:
            (authRec && authRec.githubUsername) || licenseInfo.boundGitHubUsername || '',
          settings: indexObj.settings,
          visibility: indexObj.settings.publicVisibility,
          limits: licenseInfo,
          usage,
          updatedAt: indexObj.updatedAt || (indexUpdatedMs > 0 ? new Date(indexUpdatedMs).toISOString() : ''),
          updatedAtMs: indexUpdatedMs,
          totalCount: allItems.length,
          totalStarredCount: allItems.filter((i) => Boolean(i.isPinned)).length,
          totalPublicCount: usage.publicCount,
        };

        const withOwnerSessionCookies = (resp) => {
          if (resolvedName && ownerAuth.sessionToken) {
            appendVaultAuthCookies(resp, resolvedName, ownerAuth.sessionToken);
          }
          return resp;
        };

        if (sinceMs > 0 && (indexUpdatedMs === 0 || indexUpdatedMs <= sinceMs) && !baseUsage.mutated) {
          return withOwnerSessionCookies(
            jsonResponse(
              {
                ...baseOwnerResp,
                unchanged: true,
                items: [],
              },
              200,
              request,
              true
            )
          );
        }

        if (wantDelta && sinceMs > 0) {
          const upsertedItems = allItems
            .filter((it) => (Date.parse(it.updatedAt || it.uploadedAt || '') || 0) > sinceMs)
            .map(formatReplayItemForClient);
          const recentDeleted = (indexObj.deletedReplays || []).filter(
            (d) => (Number(d.deletedAtMs) || 0) > sinceMs
          );
          return withOwnerSessionCookies(
            jsonResponse(
              {
                ...baseOwnerResp,
                delta: true,
                upsertedItems,
                deletedShareIds: recentDeleted.map((d) => d.shareId).filter(Boolean),
                deletedBattleIds: recentDeleted.map((d) => d.battleId).filter(Boolean),
                activeShareIds: allItems.map((i) => i.shareId).filter(Boolean),
                items: [],
              },
              200,
              request,
              true
            )
          );
        }

        return withOwnerSessionCookies(
          jsonResponse(
            {
              ...baseOwnerResp,
              items: allItems.map(formatReplayItemForClient),
            },
            200,
            request,
            true
          )
        );
      }

      // Public Visitor Mode (`isOwner === false`)
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, requestedUser);
      const vis = (indexObj.settings && indexObj.settings.publicVisibility) || 'public_only';
      if (vis === 'none' || vis === 'private') {
        return jsonResponse(
          {
            ok: false,
            isOwner: false,
            visibility: 'none',
            error: `Trainer @${requestedUser}'s DVR Replay Vault requires Owner Login (No videos shared without login). Click '🔐 Owner Login' if this is your vault.`,
          },
          403,
          request,
          true
        );
      }

      const indexUpdatedMs = computeIndexUpdatedMs(indexObj);
      const allItems = indexObj.items || [];
      const starredItems = allItems.filter((i) => Boolean(i.isPinned));
      const publicItems = allItems.filter((i) => Boolean(i.isPublic));
      let visibleItems = publicItems;
      if (vis === 'all') {
        visibleItems = allItems;
      } else if (vis === 'starred_only') {
        visibleItems = starredItems;
      } else if (vis === 'starred_and_public' || vis === 'starred_and_private') {
        visibleItems = allItems.filter((i) => Boolean(i.isPinned) || Boolean(i.isPublic));
      } else {
        visibleItems = publicItems;
      }
      const hiddenRollingCount = Math.max(0, allItems.length - visibleItems.length);

      const basePublicResp = {
        ok: true,
        isOwner: false,
        canStar: false,
        screenName: indexObj.screenName || requestedUser,
        visibility: vis,
        settings: indexObj.settings,
        hiddenRollingCount,
        totalCount: visibleItems.length,
        totalStarredCount: starredItems.length,
        totalPublicCount: publicItems.length,
        updatedAt: indexObj.updatedAt || (indexUpdatedMs > 0 ? new Date(indexUpdatedMs).toISOString() : ''),
        updatedAtMs: indexUpdatedMs,
      };

      if (sinceMs > 0 && (indexUpdatedMs === 0 || indexUpdatedMs <= sinceMs)) {
        return jsonResponse(
          {
            ...basePublicResp,
            unchanged: true,
            items: [],
          },
          200,
          request,
          true
        );
      }

      if (wantDelta && sinceMs > 0) {
        const upsertedItems = visibleItems
          .filter((it) => (Date.parse(it.updatedAt || it.uploadedAt || '') || 0) > sinceMs)
          .map(formatReplayItemForClient);
        return jsonResponse(
          {
            ...basePublicResp,
            delta: true,
            upsertedItems,
            activeShareIds: visibleItems.map((i) => i.shareId).filter(Boolean),
            items: [],
          },
          200,
          request,
          true
        );
      }

      return jsonResponse(
        {
          ...basePublicResp,
          items: visibleItems.map(formatReplayItemForClient),
        },
        200,
        request,
        true
      );
    }

    // 9. Star / Pin or Toggle Privacy on a Cloud Replay (`POST /v1/replays/pin`) — Strictly Owner-Only
    if (request.method === 'POST' && path === '/v1/replays/pin') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          {
            ok: false,
            error: 'Only the authenticated vault owner can star/unstar or modify replay visibility.',
          },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const licenseInfo = ownerAuth.licenseInfo || TIER_PRESETS.supporter;
      const targetBattleId = String(body.battleId || '').trim();
      const targetShareId = String(body.shareId || '').trim();
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);

      const item = (indexObj.items || []).find(
        (i) =>
          (targetBattleId && i.battleId === targetBattleId) ||
          (targetShareId && i.shareId === targetShareId)
      );
      if (!item) {
        return jsonResponse({ ok: false, error: 'Replay not found in Cloud Vault.' }, 404, request, true);
      }

      if (typeof body.isPinned === 'boolean') {
        const maxPins = Math.max(0, Number(licenseInfo.maxPinnedBattles ?? 0));
        if (body.isPinned && maxPins <= 0) {
          return jsonResponse(
            {
              ok: false,
              error: 'Cloud starring/pinning requires Legend Pro or VIP. Temporary Comp DVR keys support rolling cloud replays only.',
            },
            403,
            request,
            true
          );
        }
        if (body.isPinned && !item.isPinned) {
          const currentPinned = (indexObj.items || []).filter((i) => i.isPinned).length;
          if (currentPinned >= maxPins) {
            return jsonResponse(
              {
                ok: false,
                error: `Star/Pin limit reached (${maxPins} starred battles max for ${licenseInfo.label || 'your tier'}).`,
              },
              400,
              request,
              true
            );
          }
        }
        item.isPinned = body.isPinned;
      }

      if (typeof body.isPublic === 'boolean') {
        item.isPublic = body.isPublic;
      }

      if (typeof body.hideNames === 'boolean') {
        item.hideNames = body.hideNames;
      }

      item.updatedAt = new Date().toISOString();
      await env.TELEMETRY_KV.put(`share_lookup/${item.shareId}`, JSON.stringify(item));
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        {
          ok: true,
          battleId: item.battleId,
          shareId: item.shareId,
          isPinned: Boolean(item.isPinned),
          isPublic: Boolean(item.isPublic),
          hideNames: Boolean(item.hideNames),
          shareUrl: `${url.origin}/watch/${item.shareId}?lg=between_lead`,
        },
        200,
        request,
        true
      );
    }

    // 9b. Promote a Cloud Replay to Persistent `@Featured` Showcase (`POST /v1/replays/feature`) — Strictly Admin Owner
    if (request.method === 'POST' && path === '/v1/replays/feature') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      if (!isAdminBearer && providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, true);
      }

      if (!isAdminBearer) {
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          screenName,
          body
        );
        const ownerAuthRec = ownerAuth.isOwner
          ? ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, ownerAuth.screenName || screenName))
          : null;
        if (
          !ownerAuth.isOwner ||
          !isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo)
        ) {
          return jsonResponse(
            { ok: false, error: 'Only the official showcase admin can promote featured replays.' },
            403,
            request,
            true
          );
        }
      }

      if (String(body.action || '').trim().toLowerCase() === 'delete' || String(body.action || '').trim().toLowerCase() === 'unfeature') {
        const featuredIdToDel = sanitizeId(String(body.featuredId || body.shareId || ''), '');
        if (!featuredIdToDel) {
          return jsonResponse({ ok: false, error: 'Missing featuredId to unfeature.' }, 400, request, true);
        }
        const featIndex = await loadUserReplayIndex(env.TELEMETRY_KV, '_featured');
        const beforeLen = (featIndex.items || []).length;
        const removedItems = (featIndex.items || []).filter((i) => i.shareId === featuredIdToDel || i.featuredShareId === featuredIdToDel);
        featIndex.items = (featIndex.items || []).filter((i) => i.shareId !== featuredIdToDel && i.featuredShareId !== featuredIdToDel);
        await saveUserReplayIndex(env.TELEMETRY_KV, '_featured', featIndex);
        await env.TELEMETRY_KV.delete(`share_lookup/${featuredIdToDel}`);
        if (env.REPLAY_BUCKET) {
          try { await env.REPLAY_BUCKET.delete(`replays/_featured/${featuredIdToDel}_video.mp4`); } catch (_) {}
          try { await env.REPLAY_BUCKET.delete(`replays/_featured/${featuredIdToDel}_trace.jsonl`); } catch (_) {}
          for (const rem of removedItems) {
            if (rem.videoKey && rem.videoKey.startsWith('replays/_featured/')) {
              try { await env.REPLAY_BUCKET.delete(rem.videoKey); } catch (_) {}
            }
            if (rem.traceKey && rem.traceKey.startsWith('replays/_featured/')) {
              try { await env.REPLAY_BUCKET.delete(rem.traceKey); } catch (_) {}
            }
          }
        }
        return jsonResponse({ ok: true, deletedFeaturedId: featuredIdToDel, removedCount: beforeLen - featIndex.items.length }, 200, request, true);
      }

      const result = await cloneReplayToFeatured(env, env.TELEMETRY_KV, store, body);
      if (!result.ok) {
        return jsonResponse(result, 400, request, true);
      }
      return jsonResponse(result, 200, request, true);
    }

    // 9c. Mint 14-Day External Coach Review Token (`POST /v1/replays/review-token`) — VIP Owner Only
    if (request.method === 'POST' && path === '/v1/replays/review-token') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const shareId = sanitizeId(String(body.shareId || url.searchParams.get('shareId') || ''), '');
      if (!shareId) return jsonResponse({ ok: false, error: 'Missing shareId.' }, 400, request, true);

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      const shareInfo = JSON.parse(rawLookup);

      let resolvedOwner = String(shareInfo.screenName || '').trim();
      if (!isAdminBearer) {
        const providedKey = (
          request.headers.get('X-SilphScope-Client-Key') ||
          request.headers.get('X-Device-Ingest-Token') ||
          ''
        ).trim();
        let reqUser = sanitizeScreenName(
          body.screenName ||
          request.headers.get('X-Trainer-Screen-Name') ||
          ''
        );
        if (providedKey) {
          const auth = await verifyClientAuth(request, env, false, true);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
          reqUser = auth.screenName || reqUser;
        }
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          reqUser,
          { ...body, sessionToken: body.sessionToken || extractCookieSessionToken(request) }
        );
        if (!ownerAuth.isOwner) {
          return jsonResponse({ ok: false, error: 'Owner authentication required.' }, 403, request, true);
        }
        resolvedOwner = ownerAuth.screenName || reqUser;
        const ownerAuthRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedOwner));
        const isOwnerMatch =
          isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo) ||
          (shareInfo.screenName && resolvedOwner.toLowerCase() === String(shareInfo.screenName).toLowerCase());
        if (!isOwnerMatch) {
          return jsonResponse({ ok: false, error: 'Only the replay owner can mint a Coach Review Link.' }, 403, request, true);
        }
        const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, resolvedOwner);
        if (String(tierSum?.tier || '').toLowerCase() !== 'vip') {
          return jsonResponse({ ok: false, error: 'External Coach Review Links require VIP / Coach tier.' }, 403, request, true);
        }
      }

      const expMs = Date.now() + 14 * 86400 * 1000;
      const reviewToken = await signReplayReviewToken(env, shareId, expMs);
      const dvrShareOrigin = url.hostname === 'api.silphscopepvp.com' ? 'https://dvr.silphscopepvp.com' : url.origin;
      return jsonResponse(
        {
          ok: true,
          shareId,
          reviewToken,
          expiresAtMs: expMs,
          reviewUrl: `${dvrShareOrigin}/watch/${encodeURIComponent(shareId)}?reviewToken=${encodeURIComponent(reviewToken)}`,
        },
        200,
        request,
        true
      );
    }

    // 9d. Add / Delete Trainer or Coach Replay Annotations (`POST /v1/replays/annotations`)
    if (request.method === 'POST' && path === '/v1/replays/annotations') {
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, request, true);
      }
      const shareId = sanitizeId(String(body.shareId || ''), '');
      if (!shareId) return jsonResponse({ ok: false, error: 'Missing shareId.' }, 400, request, true);

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      const shareInfo = JSON.parse(rawLookup);

      const revVer = await verifyReplayReviewToken(env, shareId, String(body.reviewToken || ''));
      let isOwner = false;
      let ownerScreen = '';
      try {
        const cookieSess = extractCookieSessionToken(request);
        const ownerAuth = await authenticateVaultOwner(
          request,
          env,
          env.TELEMETRY_KV,
          sanitizeScreenName(body.screenName || request.headers.get('X-Trainer-Screen-Name') || ''),
          { ...body, sessionToken: body.sessionToken || cookieSess }
        );
        if (ownerAuth.isOwner) {
          ownerScreen = ownerAuth.screenName || '';
          const ownerAuthRec = ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, ownerScreen));
          isOwner =
            isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo) ||
            (shareInfo.screenName && ownerScreen.toLowerCase() === String(shareInfo.screenName).toLowerCase());
        }
      } catch (_) {}

      if (!isOwner && !revVer.valid) {
        return jsonResponse({ ok: false, error: 'Valid owner session or ?reviewToken= required.' }, 403, request, true);
      }

      const action = String(body.action || 'add').toLowerCase();
      let list = await loadReplayCustomAnnotations(env.TELEMETRY_KV, shareId);

      if (action === 'delete') {
        const targetId = sanitizeReplayAnnotationText(body.annotationId || '', 64);
        if (!targetId) return jsonResponse({ ok: false, error: 'Missing annotationId.' }, 400, request, true);
        list = list.filter((a) => {
          if (a.id !== targetId) return true;
          if (isOwner) return false;
          return a.authorRole !== 'coach';
        });
        list = await saveReplayCustomAnnotations(env.TELEMETRY_KV, shareId, list);
        return jsonResponse({ ok: true, annotations: list }, 200, request, true);
      }

      const detail = sanitizeReplayAnnotationText(body.detail || '', 220);
      if (!detail) return jsonResponse({ ok: false, error: 'Annotation text cannot be empty.' }, 400, request, true);
      const tSec = Math.max(0, Math.min(600, Number((Number(body.tSec) || 0).toFixed(1))));
      const rawCat = String(body.category || 'GENERAL').toUpperCase();
      const category = ['SHIELD', 'SWAP', 'TIMING', 'GENERAL'].includes(rawCat) ? rawCat : 'GENERAL';
      const authorRole = isOwner ? 'trainer' : 'coach';
      const cleanHandle = sanitizeReplayAnnotationText(body.authorHandle || (isOwner ? ownerScreen : ''), 24);
      const badge = authorRole === 'coach' ? '🎓' : '📝';
      const headline = `@${Math.round(tSec)}s ${badge} ${authorRole === 'coach' ? (cleanHandle || 'Coach') : 'Self-Note'}`;
      const annId = `web_${authorRole}_${Math.round(tSec * 10)}_${Date.now().toString(36)}`;

      const nextNote = {
        id: annId,
        tSec,
        authorRole,
        ...(cleanHandle ? { authorHandle: cleanHandle } : {}),
        category,
        badge,
        headline,
        detail,
        createdAtMs: Date.now(),
      };
      list = await saveReplayCustomAnnotations(env.TELEMETRY_KV, shareId, [...list, nextNote]);
      return jsonResponse({ ok: true, annotations: list }, 200, request, true);
    }

    // 9e. Publish 5-Battle Set Coach Audit Highlight Reel (`POST /v1/replays/share-set`) — VIP Only
    if (request.method === 'POST' && path === '/v1/replays/share-set') {
      const isAdminBearer = verifyAdminAuth(request, env).ok;
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, request, true);
      }

      let reqUser = sanitizeScreenName(
        body.screenName ||
        request.headers.get('X-Trainer-Screen-Name') ||
        ''
      );
      if (!isAdminBearer) {
        const providedKey = (
          request.headers.get('X-SilphScope-Client-Key') ||
          request.headers.get('X-Device-Ingest-Token') ||
          ''
        ).trim();
        if (providedKey) {
          const auth = await verifyClientAuth(request, env, false, true);
          if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
          reqUser = auth.screenName || reqUser;
        }
      }

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        reqUser,
        { ...body, sessionToken: body.sessionToken || extractCookieSessionToken(request) }
      );
      if (!isAdminBearer && !ownerAuth.isOwner) {
        return jsonResponse({ ok: false, error: 'Owner authentication required.' }, 403, request, true);
      }
      const resolvedOwner = ownerAuth.screenName || reqUser || 'Trainer';
      const ownerAuthRec = !isAdminBearer
        ? ownerAuth.authRecord || (await loadUserAuthRecord(env.TELEMETRY_KV, resolvedOwner))
        : null;
      if (!isAdminBearer && !isFounderAuthOrLicense(ownerAuthRec, ownerAuth.licenseInfo)) {
        const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, resolvedOwner);
        if (String(tierSum?.tier || '').toLowerCase() !== 'vip') {
          return jsonResponse({ ok: false, error: '5-Battle Set Highlight Reels require VIP / Coach tier.' }, 403, request, true);
        }
      }

      if (!Array.isArray(body.battles) || body.battles.length < 1 || body.battles.length > 5) {
        return jsonResponse({ ok: false, error: 'Set reel requires 1 to 5 battles.' }, 400, request, true);
      }

      let userReplays = [];
      try {
        const idxObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedOwner);
        userReplays = Array.isArray(idxObj?.items) ? idxObj.items : [];
      } catch (_) {}

      const cleanBattles = body.battles.slice(0, 5).map((b) => {
        const bId = sanitizeId(String(b?.battleId || ''), '');
        const matchedReplay = bId ? userReplays.find((r) => r && r.battleId === bId && r.shareId) : null;
        return {
          battleId: bId,
          shareId: sanitizeId(String(b?.shareId || matchedReplay?.shareId || ''), ''),
          league: sanitizeReplayAnnotationText(b?.league || body.league || 'GREAT LEAGUE', 48),
          result: String(b?.result || 'WIN').toUpperCase() === 'LOSS' ? 'LOSS' : 'WIN',
          timestampMs: Number(b?.timestampMs) || Date.now(),
          userPokemon: Array.isArray(b?.userPokemon) ? b.userPokemon.slice(0, 3).map((x) => sanitizeReplayAnnotationText(x, 48)) : [],
          opponents: Array.isArray(b?.opponents) ? b.opponents.slice(0, 3).map((x) => sanitizeReplayAnnotationText(x, 48)) : [],
          coachAudit: b?.coachAudit && typeof b.coachAudit === 'object' ? b.coachAudit : null,
        };
      });

      const rnd = new Uint8Array(5);
      crypto.getRandomValues(rnd);
      const setShareId = 'st_' + Array.from(rnd).map((v) => v.toString(16).padStart(2, '0')).join('');
      const setRecord = {
        setShareId,
        screenName: resolvedOwner,
        league: cleanDvrLeagueName(body.league || cleanBattles[0]?.league || 'GREAT LEAGUE'),
        createdAtMs: Date.now(),
        setAudit: body.setAudit && typeof body.setAudit === 'object' ? body.setAudit : {},
        battles: cleanBattles,
      };
      await env.TELEMETRY_KV.put(`set_share_lookup/${setShareId}`, JSON.stringify(setRecord), {
        expirationTtl: 90 * 86400,
      });

      const dvrShareOrigin = url.hostname === 'api.silphscopepvp.com' ? 'https://dvr.silphscopepvp.com' : url.origin;
      return jsonResponse(
        {
          ok: true,
          setShareId,
          shareUrl: `${dvrShareOrigin}/watch/set/${encodeURIComponent(setShareId)}`,
        },
        200,
        request,
        true
      );
    }

    // 10. Delete a Cloud Replay (`DELETE` or `POST /v1/replays/delete`) — Strictly Owner-Only
    if ((request.method === 'DELETE' || request.method === 'POST') && path === '/v1/replays/delete') {
      const providedKey = (
        request.headers.get('X-SilphScope-Client-Key') ||
        request.headers.get('X-Device-Ingest-Token') ||
        ''
      ).trim();
      let screenName = sanitizeScreenName(request.headers.get('X-Trainer-Screen-Name') || '');
      if (providedKey) {
        const auth = await verifyClientAuth(request, env, false, true);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, request, true);
        screenName = auth.screenName;
      }

      let body = {};
      try {
        const ct = request.headers.get('content-type') || '';
        if (ct.includes('application/json') || request.method === 'POST') {
          body = await request.json();
        }
      } catch (_) {}

      const ownerAuth = await authenticateVaultOwner(
        request,
        env,
        env.TELEMETRY_KV,
        screenName,
        body
      );
      if (!ownerAuth.isOwner) {
        return jsonResponse(
          { ok: false, error: 'Owner authentication required to delete replays.' },
          403,
          request,
          true
        );
      }

      const resolvedName = ownerAuth.screenName || screenName;
      const targetBattleId = String(url.searchParams.get('battleId') || body.battleId || '').trim();
      const targetShareId = String(url.searchParams.get('shareId') || body.shareId || '').trim();
      const indexObj = await loadUserReplayIndex(env.TELEMETRY_KV, resolvedName);
      const idx = (indexObj.items || []).findIndex(
        (i) =>
          (targetBattleId && i.battleId === targetBattleId) ||
          (targetShareId && i.shareId === targetShareId)
      );
      if (idx === -1) {
        return jsonResponse({ ok: false, error: 'Replay not found.' }, 404, request, true);
      }
      const [removed] = indexObj.items.splice(idx, 1);
      const delArr = Array.isArray(indexObj.deletedReplays) ? [...indexObj.deletedReplays] : [];
      delArr.push({
        shareId: removed.shareId || '',
        battleId: removed.battleId || '',
        deletedAtMs: Date.now(),
      });
      indexObj.deletedReplays = delArr.slice(-150);
      await deleteReplayObjects(env, env.TELEMETRY_KV, removed);
      await saveUserReplayIndex(env.TELEMETRY_KV, resolvedName, indexObj);

      return jsonResponse(
        { ok: true, deletedBattleId: removed.battleId, deletedShareId: removed.shareId },
        200,
        request,
        true
      );
    }

    // 11. Public Capability-URL Video & Trace Streaming (`GET /v1/replays/stream/:shareId/:asset`)
    if (request.method === 'GET' && path.startsWith('/v1/replays/stream/')) {
      const parts = path.split('/').filter(Boolean); // ['v1','replays','stream', shareId, asset]
      const shareId = sanitizeId(parts[3] || '');
      const asset = parts[4] || '';
      if (!shareId) {
        return jsonResponse({ ok: false, error: 'Invalid stream URL.' }, 404);
      }

      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) {
        return jsonResponse({ ok: false, error: 'Replay expired or not found.' }, 404);
      }
      const shareInfo = JSON.parse(rawLookup);

      if (asset === 'video.mp4') {
        const rangeHeader = request.headers.get('Range');
        if (env.REPLAY_BUCKET && shareInfo.videoKey) {
          if (rangeHeader && rangeHeader.startsWith('bytes=')) {
            const headObj = await env.REPLAY_BUCKET.head(shareInfo.videoKey);
            if (headObj) {
              const totalSize = headObj.size;
              const rangeSpec = rangeHeader.slice('bytes='.length).split(',')[0].trim();
              const dashIdx = rangeSpec.indexOf('-');
              let start = NaN;
              let end = NaN;
              if (dashIdx !== -1 && totalSize > 0) {
                const startStr = rangeSpec.slice(0, dashIdx).trim();
                const endStr = rangeSpec.slice(dashIdx + 1).trim();
                if (startStr === '' && endStr !== '') {
                  const suffixLen = parseInt(endStr, 10);
                  if (Number.isFinite(suffixLen) && suffixLen > 0) {
                    start = Math.max(0, totalSize - suffixLen);
                    end = totalSize - 1;
                  }
                } else if (startStr !== '') {
                  const parsedStart = parseInt(startStr, 10);
                  const parsedEnd = endStr !== '' ? parseInt(endStr, 10) : totalSize - 1;
                  if (
                    Number.isFinite(parsedStart) &&
                    parsedStart >= 0 &&
                    parsedStart < totalSize &&
                    Number.isFinite(parsedEnd) &&
                    parsedEnd >= parsedStart
                  ) {
                    start = parsedStart;
                    end = Math.min(totalSize - 1, parsedEnd);
                  }
                }
              }
              if (!Number.isFinite(start) || !Number.isFinite(end)) {
                return new Response('Range Not Satisfiable', {
                  status: 416,
                  headers: buildSecurityHeaders({
                    'Content-Range': `bytes */${totalSize}`,
                    'Access-Control-Allow-Origin': '*',
                  }),
                });
              }
              const length = end - start + 1;

              const rangedObj = await env.REPLAY_BUCKET.get(shareInfo.videoKey, {
                range: { offset: start, length },
              });
              if (!rangedObj) {
                return new Response('Range Not Satisfiable', {
                  status: 416,
                  headers: buildSecurityHeaders({
                    'Content-Range': `bytes */${totalSize}`,
                    'Access-Control-Allow-Origin': '*',
                  }),
                });
              }

              return new Response(rangedObj.body, {
                status: 206,
                headers: buildSecurityHeaders({
                  'Content-Type': 'video/mp4',
                  'Content-Range': `bytes ${start}-${end}/${totalSize}`,
                  'Accept-Ranges': 'bytes',
                  'Content-Length': String(length),
                  'Cache-Control': 'public, max-age=86400',
                  'Access-Control-Allow-Origin': '*',
                  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
                }),
              });
            }
          } else {
            const fullObj = await env.REPLAY_BUCKET.get(shareInfo.videoKey);
            if (fullObj) {
              return new Response(fullObj.body, {
                status: 200,
                headers: buildSecurityHeaders({
                  'Content-Type': 'video/mp4',
                  'Accept-Ranges': 'bytes',
                  'Content-Length': String(fullObj.size),
                  'Cache-Control': 'public, max-age=86400',
                  'Access-Control-Allow-Origin': '*',
                  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
                }),
              });
            }
          }
        }

        // Fallback to TELEMETRY_KV store for diagnostic DVR videos if R2 object is missing
        if (shareInfo.fallbackKvVideoKey) {
          const kvBytes = await store.getBytes(shareInfo.fallbackKvVideoKey);
          if (kvBytes) {
            const u8 = new Uint8Array(kvBytes);
            return new Response(u8, {
              status: 200,
              headers: buildSecurityHeaders({
                'Content-Type': 'video/mp4',
                'Accept-Ranges': 'bytes',
                'Content-Length': String(u8.byteLength),
                'Cache-Control': 'public, max-age=86400',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
              }),
            });
          }
        }
        return new Response('Video not found', { status: 404, headers: buildSecurityHeaders() });
      }

      if (asset === 'trace.jsonl') {
        if (!shareInfo.traceKey && !shareInfo.fallbackKvTraceKey) {
          return new Response('', { status: 200, headers: buildSecurityHeaders() });
        }
        let text = null;
        if (env.REPLAY_BUCKET && shareInfo.traceKey) {
          const traceObj = await env.REPLAY_BUCKET.get(shareInfo.traceKey);
          if (traceObj) {
            text = await traceObj.text();
          }
        }
        if (text === null && shareInfo.fallbackKvTraceKey) {
          text = await store.getText(shareInfo.fallbackKvTraceKey);
        }
        if (text === null) return new Response('', { status: 404, headers: buildSecurityHeaders() });
        if (
          (shareInfo.hideNames || url.searchParams.get('hideNames') === '1') &&
          shareInfo.screenName
        ) {
          const escapedName = String(shareInfo.screenName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (escapedName) {
            text = text.replace(new RegExp(escapedName, 'gi'), 'Trainer');
          }
        }
        return new Response(text, {
          status: 200,
          headers: buildSecurityHeaders({
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
            'Access-Control-Allow-Origin': '*',
          }),
        });
      }
    }

    // 11b. Public Set Highlight Reel Player (`GET /watch/set/:setShareId`)
    if (request.method === 'GET' && path.startsWith('/watch/set/')) {
      const setShareId = sanitizeId(path.slice('/watch/set/'.length).split('/')[0] || '', '');
      if (!setShareId) return new Response('Invalid Set Reel Link', { status: 404, headers: buildSecurityHeaders() });
      const rawSet = await env.TELEMETRY_KV.get(`set_share_lookup/${setShareId}`, { type: 'text' });
      if (!rawSet) {
        return new Response(
          `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SilphScope PvP • Set Reel Not Found</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050810;color:#f8fafc;font-family:sans-serif"><div style="text-align:center;padding:28px;border:1px solid #1e293b;border-radius:14px;background:#0b1526;max-width:460px"><h2>SilphScope Set Reel Not Found</h2><p style="color:#94a3b8;font-size:13px">This 5-battle set reel link (${escapeHtml(setShareId)}) expired or does not exist.</p><a href="/vault" style="color:#38bdf8;font-weight:700">Open Replay Vault</a></div></body></html>`,
          { status: 404, headers: buildSecurityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }, true) }
        );
      }
      const setInfo = JSON.parse(rawSet);
      return new Response(renderWatchSetReelPage(url.origin, setInfo), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 12. Public Web Share Player (`GET /watch/:shareId`)
    if (request.method === 'GET' && path.startsWith('/watch/')) {
      const shareId = sanitizeId(path.slice('/watch/'.length).split('/')[0] || '');
      if (!shareId) return new Response('Invalid Share Link', { status: 404, headers: buildSecurityHeaders() });
      const rawLookup = await env.TELEMETRY_KV.get(`share_lookup/${shareId}`);
      if (!rawLookup) {
        return new Response(
          `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SilphScope PvP • Replay Expired or Not Found</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: #050810;
      background-image:
        radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.11) 0%, transparent 42%),
        radial-gradient(circle at 82% 18%, rgba(250, 204, 21, 0.08) 0%, transparent 38%),
        linear-gradient(180deg, #050810 0%, #070d19 55%, #050810 100%);
      color: #f8fafc;
      box-sizing: border-box;
    }
    .fixed-watermark-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 0;
      opacity: 0.20;
    }
    .theme-watermark-svg { width: 520px; height: 520px; max-width: 90vw; max-height: 90vh; }
    .card {
      position: relative;
      z-index: 1;
      background: #0b1526;
      border: 1px solid #1e293b;
      border-radius: 16px;
      padding: 36px 28px;
      max-width: 520px;
      width: 100%;
      text-align: center;
      box-shadow: 0 16px 40px rgba(0,0,0,0.6), 0 0 24px rgba(56, 189, 248, 0.12);
    }
    .badge-icon {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #070d19;
      border: 1.5px solid #38bdf8;
      box-shadow: 0 0 18px rgba(56, 189, 248, 0.3);
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 10px;
      font-size: 20px;
      font-weight: 900;
      color: #f8fafc;
    }
    h2 span { color: #38bdf8; }
    p {
      margin: 0 0 22px;
      font-size: 13.5px;
      color: #94a3b8;
      line-height: 1.5;
    }
    code {
      font-family: monospace;
      color: #facc15;
      background: #070d19;
      padding: 2px 7px;
      border-radius: 6px;
      border: 1px solid #1e293b;
    }
    .actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    a.btn {
      text-decoration: none;
      padding: 9px 16px;
      border-radius: 8px;
      font-weight: 800;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    a.btn-primary {
      background: #38bdf8;
      color: #050810;
      border: 1px solid #38bdf8;
      box-shadow: 0 2px 10px rgba(56, 189, 248, 0.25);
    }
    a.btn-primary:hover {
      background: #7dd3fc;
      box-shadow: 0 0 16px rgba(56, 189, 248, 0.45);
    }
    a.btn-secondary {
      background: #070d19;
      color: #f8fafc;
      border: 1px solid #1e293b;
    }
    a.btn-secondary:hover {
      background: #14253e;
      border-color: #38bdf8;
      color: #7dd3fc;
    }
  </style>
</head>
<body>
  <div class="fixed-watermark-bg" aria-hidden="true">${renderWorkerWatermarkSvg(DEFAULT_WORKER_THEME_ID)}</div>
  <div class="card">
    <div class="badge-icon">
      <img src="/favicon.svg" alt="SilphScope PvP" style="width:36px;height:36px;border-radius:10px;display:block" />
    </div>
    <h2>SilphScope <span>PvP Replay</span></h2>
    <p>This replay link (<code>${escapeHtml(shareId)}</code>) has expired or was removed by the trainer.</p>
    <div class="actions">
      <a class="btn btn-primary" href="/vault">☁️ Open DVR Replay Vault</a>
      <a class="btn btn-secondary" href="https://silphscopepvp.com">🌐 SilphScopePvP.com</a>
    </div>
  </div>
</body>
</html>`,
          {
            status: 404,
            headers: buildSecurityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }, true),
          }
        );
      }
      const shareInfo = JSON.parse(rawLookup);
      if (!shareInfo.userTier && shareInfo.screenName) {
        try {
          const tierSum = await resolveUserPaidTierSummary(env.TELEMETRY_KV, shareInfo.screenName);
          shareInfo.userTier = tierSum.tier;
          if (!shareInfo.userTierBadge) shareInfo.userTierBadge = tierSum.badge;
        } catch (_) {}
      }
      shareInfo.viewerTier = 'free';
      shareInfo.isReplayOwner = false;
      shareInfo.hasValidReviewToken = false;
      shareInfo.activeReviewToken = '';
      shareInfo.customAnnotations = await loadReplayCustomAnnotations(env.TELEMETRY_KV, shareId);
      try {
        const rawRevTok = (url.searchParams.get('reviewToken') || '').trim();
        if (rawRevTok) {
          const revCheck = await verifyReplayReviewToken(env, shareId, rawRevTok);
          if (revCheck && revCheck.valid) {
            shareInfo.hasValidReviewToken = true;
            shareInfo.activeReviewToken = rawRevTok;
          }
        }
      } catch (_) {}
      try {
        const cookieTokens = extractAllCookieSessionTokens(request);
        for (const sessTok of cookieTokens) {
          const vVer = await verifyVaultSessionToken(env, sessTok, env.TELEMETRY_KV);
          if (vVer && vVer.valid && vVer.screenName) {
            shareInfo.viewerTier = await resolveVerifiedSessionTier(env.TELEMETRY_KV, vVer);
            const viewerAuthRec = await loadUserAuthRecord(env.TELEMETRY_KV, vVer.screenName);
            if (
              isFounderAuthOrLicense(viewerAuthRec) ||
              (shareInfo.screenName && vVer.screenName.toLowerCase() === String(shareInfo.screenName).toLowerCase())
            ) {
              shareInfo.isReplayOwner = true;
            }
            break;
          }
        }
      } catch (_) {}
      const isEmbedView = url.searchParams.get('embed') === '1';
      const liveCoachModel = await getLiveCoachModelPack(env);
      return new Response(renderWatchSharePage(url.origin, shareInfo, isEmbedView, liveCoachModel), {
        status: 200,
        headers: buildSecurityHeaders(
          {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
          true
        ),
      });
    }

    // 13. Admin Endpoints for PC Ingestion Script & Key Manager (`scripts/ingest-telemetry.mjs` & `scripts/manage-keys.mjs`)
    if (path.startsWith('/v1/admin/')) {
      const adminAuth = verifyAdminAuth(request, env);
      if (!adminAuth.ok) return jsonResponse({ ok: false, error: adminAuth.error }, adminAuth.status);

      if (request.method === 'GET' && path === '/v1/admin/keys') {
        let keys = null;
        try {
          const cachedRaw = await env.TELEMETRY_KV.get('licenses_manifest.json', { type: 'text' });
          if (cachedRaw) {
            keys = JSON.parse(cachedRaw);
          }
        } catch (_) {}

        if (!Array.isArray(keys)) {
          const listed = await env.TELEMETRY_KV.list({ prefix: 'licenses/' });
          keys = [];
          for (const k of listed.keys || []) {
            const raw = await env.TELEMETRY_KV.get(k.name);
            if (raw) {
              try {
                keys.push(JSON.parse(raw));
              } catch (_) {}
            }
          }
          try {
            await env.TELEMETRY_KV.put('licenses_manifest.json', JSON.stringify(keys, null, 2));
          } catch (_) {}
        }
        const globalR2 = await getGlobalR2Stats(env.TELEMETRY_KV);
        return jsonResponse({
          ok: true,
          count: keys.length,
          globalR2: {
            ...globalR2,
            usedMb: Number((globalR2.totalBytes / (1024 * 1024)).toFixed(2)),
            maxGb: Number(env.GLOBAL_MAX_R2_STORAGE_GB) || 9.0,
          },
          keys,
        });
      }

      if (request.method === 'POST' && path === '/v1/admin/keys') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const action = String(body.action || 'create').toLowerCase();

        if (action === 'set-founder') {
          const targetUser = sanitizeScreenName(body.screenName || '');
          if (!targetUser) {
            return jsonResponse({ ok: false, error: 'Valid screenName is required.' }, 400);
          }
          const isFounder = body.isFounder !== false;
          const authRec = (await loadUserAuthRecord(env.TELEMETRY_KV, targetUser)) || {
            screenName: targetUser,
            sessionEpoch: 1,
          };
          authRec.isFounder = isFounder;
          await saveUserAuthRecord(env.TELEMETRY_KV, targetUser, authRec);
          const mappedKey =
            (await env.TELEMETRY_KV.get(`user_license/${targetUser}`, { type: 'text' })) ||
            (await env.TELEMETRY_KV.get(`user_license/${targetUser.toLowerCase()}`, { type: 'text' })) ||
            '';
          if (mappedKey) {
            const lic = await loadLicenseByKey(env.TELEMETRY_KV, mappedKey);
            if (lic) {
              lic.isFounder = isFounder;
              await saveLicenseRecord(env.TELEMETRY_KV, lic);
            }
          }
          return jsonResponse({ ok: true, screenName: targetUser, isFounder });
        }

        if (action === 'sync-stripe-redirects') {
          const stripeKey = String(env.STRIPE_SECRET_KEY || '').trim();
          if (!stripeKey) {
            return jsonResponse({ ok: false, error: 'STRIPE_SECRET_KEY is not configured on Worker.' }, 500);
          }
          const targetRedirectUrl = String(
            body.redirectUrl || 'https://dvr.silphscopepvp.com/claim?session_id={CHECKOUT_SESSION_ID}'
          ).trim();
          const officialStripeUrls = new Set([
            'https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07',
            'https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08',
            'https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09',
            'https://buy.stripe.com/4gM3cw7AZ0dab9XeCC1Jm0a',
            'https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b',
            'https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c',
            'https://buy.stripe.com/28E00k2gFaRO5PD2TU1Jm0d',
          ]);

          const allLinks = [];
          let startingAfter = '';
          for (let page = 0; page < 5; page++) {
            const listUrl = new URL('https://api.stripe.com/v1/payment_links');
            listUrl.searchParams.set('limit', '100');
            if (startingAfter) listUrl.searchParams.set('starting_after', startingAfter);
            const listRes = await fetch(listUrl.toString(), {
              headers: { Authorization: `Bearer ${stripeKey}` },
            });
            const listData = await listRes.json().catch(() => ({}));
            if (!listRes.ok) {
              const stripeErrMsg =
                (listData && listData.error && listData.error.message) || `Stripe API HTTP ${listRes.status}`;
              return jsonResponse(
                { ok: false, stripeStatus: listRes.status, error: stripeErrMsg },
                listRes.status === 401 || listRes.status === 403 ? 403 : 502
              );
            }
            const pageItems = Array.isArray(listData.data) ? listData.data : [];
            allLinks.push(...pageItems);
            if (!listData.has_more || pageItems.length === 0) break;
            startingAfter = String(pageItems[pageItems.length - 1].id || '');
            if (!startingAfter) break;
          }

          const matchedLinks = allLinks.filter((pl) => pl && officialStripeUrls.has(String(pl.url || '').trim()));
          const foundUrls = new Set();
          const results = [];

          for (const plink of matchedLinks) {
            const plUrl = String(plink.url || '').trim();
            foundUrls.add(plUrl);
            const currentRedirect =
              plink.after_completion &&
              plink.after_completion.type === 'redirect' &&
              plink.after_completion.redirect &&
              plink.after_completion.redirect.url;
            if (currentRedirect === targetRedirectUrl) {
              results.push({
                id: plink.id,
                url: plUrl,
                active: Boolean(plink.active),
                status: 'already_configured',
                redirectUrl: targetRedirectUrl,
              });
              continue;
            }
            const form = new URLSearchParams({
              'after_completion[type]': 'redirect',
              'after_completion[redirect][url]': targetRedirectUrl,
            });
            const updRes = await fetch(`https://api.stripe.com/v1/payment_links/${encodeURIComponent(plink.id)}`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${stripeKey}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            });
            const updData = await updRes.json().catch(() => ({}));
            const updErrMsg = updRes.ok
              ? undefined
              : (updData && updData.error && updData.error.message) || `Stripe API HTTP ${updRes.status}`;
            results.push({
              id: plink.id,
              url: plUrl,
              active: Boolean((updData && updData.active !== undefined ? updData.active : plink.active)),
              status: updRes.ok ? 'updated' : 'error',
              redirectUrl:
                (updData &&
                  updData.after_completion &&
                  updData.after_completion.redirect &&
                  updData.after_completion.redirect.url) ||
                '',
              ...(updErrMsg ? { error: updErrMsg } : {}),
            });
          }

          const missingUrls = Array.from(officialStripeUrls).filter((u) => !foundUrls.has(u));
          return jsonResponse({
            ok: results.every((r) => r.status !== 'error'),
            targetRedirectUrl,
            matchedCount: results.length,
            expectedCount: officialStripeUrls.size,
            missingUrls,
            results,
          });
        }

        if (action === 'create') {
          const rawTier = String(body.tier || '').toLowerCase();
          const tier = ['comp', 'supporter', 'base', 'pro', 'vip'].includes(rawTier)
            ? rawTier === 'base'
              ? 'supporter'
              : rawTier
            : 'pro';
          const preset = TIER_PRESETS[tier];
          const key = body.customKey ? String(body.customKey).trim().toUpperCase() : generateUnlockKey(tier);
          const boundScreenName = body.screenName ? sanitizeScreenName(body.screenName) : '';
          const now = new Date();

          let record;
          let limitsResp;
          if (tier === 'comp') {
            const durationDays = Math.max(1, Math.min(365, Number(body.days) || 30));
            const maxLocalBattles = Math.max(5, Math.min(100, Number(body.maxLocalBattles ?? body.localBattles ?? 25)));
            const maxLocalPinnedBattles = Math.max(
              2,
              Math.min(10, Number(body.maxLocalPinnedBattles ?? body.localPins ?? Math.round(maxLocalBattles * 0.2)))
            );
            const maxRollingBattles = Math.max(0, Math.min(50, Number(body.maxRollingBattles ?? body.cloudBattles ?? 15)));
            const maxStorageMb =
              maxRollingBattles > 0
                ? Math.max(300, Math.min(2000, Number(body.maxStorageMb ?? maxRollingBattles * 35)))
                : 0;
            const startNow = Boolean(body.startNow);
            const expiresAt = startNow
              ? new Date(now.getTime() + durationDays * 24 * 3600 * 1000).toISOString()
              : null;
            const compLabel = `Comp DVR Pass (${maxLocalBattles} Local + ${maxLocalPinnedBattles} ⭐ Local${
              maxRollingBattles > 0 ? ` • ${maxRollingBattles} Rolling Cloud` : ''
            } • ${durationDays}d • All Metas)`;
            record = {
              key,
              tier: 'comp',
              isComp: true,
              label: compLabel,
              boundScreenName,
              everPaid: false,
              durationDays,
              maxLocalBattles,
              maxLocalPinnedBattles,
              maxRollingBattles,
              maxPinnedBattles: 0,
              retentionDays: maxRollingBattles > 0 ? durationDays : 0,
              pinnedRetentionDays: 0,
              maxStorageMb,
              note: String(body.note || ''),
              createdAt: now.toISOString(),
              expiresAt,
              revoked: false,
              source: 'admin_cli',
            };
            limitsResp = {
              ...preset,
              label: compLabel,
              maxLocalBattles,
              maxLocalPinnedBattles,
              maxRollingBattles,
              maxPinnedBattles: 0,
              retentionDays: record.retentionDays,
              pinnedRetentionDays: 0,
              maxStorageMb,
            };
          } else {
            const days = Number(body.days) || (tier === 'supporter' ? 36500 : tier === 'vip' ? 95 : 95);
            const expiresAt =
              tier === 'supporter' && !body.days
                ? null
                : new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();
            record = {
              key,
              tier,
              label: preset.label,
              boundScreenName,
              everPaid: true,
              note: String(body.note || ''),
              createdAt: now.toISOString(),
              expiresAt,
              revoked: false,
              source: 'admin_cli',
            };
            limitsResp = preset;
          }

          await saveLicenseRecord(env.TELEMETRY_KV, record);
          ctx.waitUntil(
            sendTelegramMessage(
              env,
              (tier === 'comp'
                ? `🎁 <b>Admin Comp DVR Key Created!</b>\n` +
                  `🎁 <b>Comp Tier (Non-Paid):</b> <code>${escapeHtml(record.label)} (COMP)</code>\n`
                : `🛠️ <b>Admin Membership Key Created!</b>\n` +
                  `🏅 <b>Paid Tier:</b> <code>${escapeHtml(preset.label)} (${tier.toUpperCase()})</code>\n`) +
                `🔑 <b>Unlock Key:</b> <code>${escapeHtml(key)}</code>\n` +
                (boundScreenName ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(boundScreenName)}</code>\n` : '') +
                `⏳ <b>Expires:</b> <code>${escapeHtml(
                  record.expiresAt
                    ? record.expiresAt.slice(0, 10)
                    : tier === 'comp'
                      ? `${record.durationDays || 30}d from activation`
                      : 'LIFETIME'
                )}</code>` +
                (record.note ? `\n💬 <b>Note:</b> ${escapeHtml(record.note)}` : '')
            )
          );
          return jsonResponse({ ok: true, action: 'create', license: record, limits: limitsResp });
        }

        if (action === 'revoke' || action === 'extend') {
          const targetKey = String(body.key || '').trim().toUpperCase();
          const existing = await loadLicenseByKey(env.TELEMETRY_KV, targetKey);
          if (!existing) {
            return jsonResponse({ ok: false, error: `Key not found: ${targetKey}` }, 404);
          }
          if (action === 'revoke') {
            existing.revoked = true;
            existing.revokedAt = new Date().toISOString();
          } else if (action === 'extend') {
            const extraDays = Number(body.days) || 30;
            if ((existing.tier === 'comp' || existing.isComp) && !existing.expiresAt && Number(existing.durationDays) > 0) {
              existing.durationDays = Number(existing.durationDays) + extraDays;
            } else {
              const baseTime = existing.expiresAt ? Math.max(Date.now(), Date.parse(existing.expiresAt)) : Date.now();
              existing.expiresAt = new Date(baseTime + extraDays * 24 * 3600 * 1000).toISOString();
            }
            if (existing.tier === 'comp' || existing.isComp) {
              if (body.maxLocalBattles !== undefined || body.localBattles !== undefined) {
                existing.maxLocalBattles = Math.max(5, Math.min(100, Number(body.maxLocalBattles ?? body.localBattles)));
              }
              if (body.maxLocalPinnedBattles !== undefined || body.localPins !== undefined) {
                existing.maxLocalPinnedBattles = Math.max(2, Math.min(10, Number(body.maxLocalPinnedBattles ?? body.localPins)));
              }
              if (body.maxRollingBattles !== undefined || body.cloudBattles !== undefined) {
                existing.maxRollingBattles = Math.max(0, Math.min(50, Number(body.maxRollingBattles ?? body.cloudBattles)));
                existing.maxStorageMb = existing.maxRollingBattles > 0 ? Math.max(300, existing.maxRollingBattles * 35) : 0;
              }
              existing.everPaid = false;
            }
            existing.revoked = false;
          }
          if (body.tier && TIER_PRESETS[body.tier]) {
            existing.tier = body.tier;
            existing.label = TIER_PRESETS[body.tier].label;
            existing.everPaid = body.tier !== 'comp';
            existing.isComp = body.tier === 'comp';
          }
          if (body.screenName) {
            existing.boundScreenName = sanitizeScreenName(body.screenName);
          }
          await saveLicenseRecord(env.TELEMETRY_KV, existing);
          if (action === 'extend') {
            ctx.waitUntil(
              sendTelegramMessage(
                env,
                `🔄 <b>Membership Renewed / Extended (Admin)!</b>\n` +
                  `🏅 <b>Tier:</b> <code>${escapeHtml(existing.label || existing.tier)}</code>\n` +
                  `🔑 <b>Unlock Key:</b> <code>${escapeHtml(existing.key)}</code>\n` +
                  (existing.boundScreenName
                    ? `🎮 <b>Trainer ID:</b> <code>@${escapeHtml(existing.boundScreenName)}</code>\n`
                    : '') +
                  `⏳ <b>New Expiration:</b> <code>${escapeHtml(
                    existing.expiresAt
                      ? existing.expiresAt.slice(0, 10)
                      : existing.durationDays
                        ? `${existing.durationDays}d from activation`
                        : 'LIFETIME'
                  )}</code>`
              )
            );
          }
          return jsonResponse({ ok: true, action, license: existing });
        }

        if (action === 'rotate') {
          const targetKey = String(body.key || '').trim().toUpperCase();
          const existing = await loadLicenseByKey(env.TELEMETRY_KV, targetKey);
          if (!existing) {
            return jsonResponse({ ok: false, error: `Key not found: ${targetKey}` }, 404);
          }
          const tier = existing.tier || 'vip';
          const newKey = body.newKey
            ? String(body.newKey).trim().toUpperCase()
            : generateUnlockKey(tier);
          const nowIso = new Date().toISOString();

          const rotatedRecord = {
            ...existing,
            key: newKey,
            rotatedFrom: targetKey,
            rotatedAt: nowIso,
            revoked: false,
          };
          delete rotatedRecord.revokedAt;
          delete rotatedRecord.rotatedTo;

          existing.revoked = true;
          existing.revokedAt = nowIso;
          existing.rotatedTo = newKey;
          await env.TELEMETRY_KV.put(`licenses/${targetKey}`, JSON.stringify(existing, null, 2));
          await saveLicenseRecord(env.TELEMETRY_KV, rotatedRecord);

          if (rotatedRecord.boundScreenName) {
            const bName = rotatedRecord.boundScreenName;
            const regRaw = await env.TELEMETRY_KV.get(`registered_user/${bName.toLowerCase()}`, { type: 'text' });
            if (regRaw) {
              try {
                const regObj = JSON.parse(regRaw);
                regObj.boundKey = newKey;
                regObj.updatedAt = nowIso;
                await env.TELEMETRY_KV.put(`registered_user/${bName.toLowerCase()}`, JSON.stringify(regObj));
              } catch (_) {}
            }
            const authRec = await loadUserAuthRecord(env.TELEMETRY_KV, bName);
            if (authRec) {
              authRec.boundKey = newKey;
              authRec.sessionEpoch = (Number(authRec.sessionEpoch) || 1) + 1;
              await saveUserAuthRecord(env.TELEMETRY_KV, bName, authRec);
            }
          }

          return jsonResponse({
            ok: true,
            action: 'rotate',
            oldKey: targetKey,
            newKey,
            license: rotatedRecord,
          });
        }

        return jsonResponse({ ok: false, error: `Unknown action: ${action}` }, 400);
      }

      if (request.method === 'GET' && path === '/v1/admin/manifest') {
        const text = await store.getText('manifest.json');
        if (!text) {
          return jsonResponse({
            schemaVersion: 2,
            totalBatches: 0,
            totalRecords: 0,
            totalDvrRecordings: 0,
            users: {},
            recentBatches: [],
            recentDvr: [],
          });
        }
        return new Response(text, {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      if (request.method === 'GET' && path === '/v1/admin/list') {
        try {
          const prefix = url.searchParams.get('prefix') || '';
          const cursor = url.searchParams.get('cursor') || undefined;
          const limit = Math.min(Number(url.searchParams.get('limit')) || 500, 1000);
          const listed = await store.list({ prefix, cursor, limit });
          return jsonResponse({
            ok: true,
            ...listed,
          });
        } catch (err) {
          return jsonResponse({
            ok: false,
            error: err.message || String(err),
            stack: err.stack || null,
          }, 500);
        }
      }

      if (request.method === 'GET' && path === '/v1/admin/object') {
        const key = url.searchParams.get('key') || '';
        if (!key) return jsonResponse({ ok: false, error: 'Missing `key` query parameter.' }, 400);
        const resp = await store.getResponse(key);
        if (!resp) return jsonResponse({ ok: false, error: `Object not found: ${key}` }, 404);
        return resp;
      }

      if (request.method === 'DELETE' && path === '/v1/admin/object') {
        const key = url.searchParams.get('key') || '';
        if (!key) return jsonResponse({ ok: false, error: 'Missing `key` query parameter.' }, 400);
        await store.delete(key);
        return jsonResponse({ ok: true, deleted: key });
      }

      if (request.method === 'POST' && path === '/v1/admin/feature-replay') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const result = await cloneReplayToFeatured(env, env.TELEMETRY_KV, store, body);
        if (!result.ok) {
          return jsonResponse(result, 400);
        }
        return jsonResponse(result);
      }

      if (request.method === 'POST' && path === '/v1/admin/notify-telegram') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const htmlText = String(body.html || body.text || '').trim();
        if (!htmlText) {
          return jsonResponse({ ok: false, error: 'Missing `html` or `text` field.' }, 400);
        }
        const tgRes = await sendTelegramMessage(env, htmlText);
        return jsonResponse({ ok: Boolean(tgRes.ok), telegram: tgRes });
      }

      if (request.method === 'POST' && path === '/v1/admin/tuning-config') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const payload = {
          updatedAt: new Date().toISOString(),
          targetVersion: String(body.targetVersion || '7.23'),
          tunedSettings: body.tunedSettings && typeof body.tunedSettings === 'object' ? body.tunedSettings : {},
          questions: Array.isArray(body.questions) ? body.questions.slice(0, 12) : [],
        };
        if (env.TELEMETRY_KV) {
          await env.TELEMETRY_KV.put('daily_tuning_config/latest', JSON.stringify(payload));
        }
        return jsonResponse({ ok: true, saved: payload });
      }

      if (request.method === 'POST' && path === '/v1/admin/coach-model') {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const rawCandidate = body && body.coachModel && typeof body.coachModel === 'object' ? body.coachModel : body;
        if (!rawCandidate || typeof rawCandidate !== 'object' || !rawCandidate.winProbWeights) {
          return jsonResponse({ ok: false, error: 'Missing winProbWeights in coach model payload.' }, 400);
        }
        const sanitized = sanitizeCoachModelPack(rawCandidate);
        if (env.TELEMETRY_KV) {
          await env.TELEMETRY_KV.put('coach_model/latest', JSON.stringify(sanitized));
        }
        return jsonResponse({
          ok: true,
          savedModelId: sanitized.modelId,
          battlesUsed: sanitized.battlesUsed,
          backlineBattlesUsed: sanitized.backlineBattlesUsed,
          samplesUsed: sanitized.samplesUsed,
        });
      }

      // Admin D1 Passwordless User Vault Migration (`POST /v1/admin/sync/import`)
      if (request.method === 'POST' && path === '/v1/admin/sync/import') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const targetUser = sanitizeScreenName(body.screenName || '');
        if (!targetUser) {
          return jsonResponse({ ok: false, error: 'Missing valid screenName' }, 400);
        }
        const res = await upsertVaultBatchIntoD1(env.SYNC_DB, targetUser, {
          settingsMap: body.userSettings || body.settings || null,
          settingsUpdatedAt: Number(body.settingsUpdatedAt) || 0,
          battleLogs: body.battleLogs || [],
          teamPresets: body.teamPresets || [],
          deletedLogIds: body.deletedLogIds || [],
          deletedTeamIds: body.deletedTeamIds || [],
          source: String(body.source || 'admin_migration'),
          migratedFromGithub: Boolean(body.migratedFromGithub ?? true),
        });
        return jsonResponse({ ok: true, screenName: targetUser, ...res });
      }

      // Admin Userbase-Wide Meta Analytics Summary (`GET /v1/admin/meta-summary`)
      if (request.method === 'GET' && path === '/v1/admin/meta-summary') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        const summary = await queryGlobalMetaSummaryFromD1(env.SYNC_DB, {
          league: url.searchParams.get('league') || '',
          seasonId: url.searchParams.get('seasonId') || '',
          combatMode: url.searchParams.get('combatMode') || '',
          sinceDays: Number(url.searchParams.get('sinceDays') || 0),
          topLimit: Number(url.searchParams.get('limit') || 40),
        });
        return jsonResponse({ ok: true, ...summary });
      }

      // Admin Userbase-Wide Raw / Incremental Battle Logs Export (`GET /v1/admin/battle-logs`)
      if (request.method === 'GET' && path === '/v1/admin/battle-logs') {
        if (!env.SYNC_DB) {
          return jsonResponse({ ok: false, error: 'SYNC_DB is not bound.' }, 500);
        }
        const filterUser = url.searchParams.get('user')
          ? sanitizeScreenName(url.searchParams.get('user'))
          : '';
        const filterLeague = (url.searchParams.get('league') || '').trim().toUpperCase();
        const filterSeason = (url.searchParams.get('seasonId') || '').trim();
        const sinceMs = Math.max(0, Number(url.searchParams.get('sinceMs') || 0) || 0);
        const limit = Math.min(Math.max(1, Number(url.searchParams.get('limit') || 500) || 500), 2000);
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0) || 0);
        const includePayload = url.searchParams.get('includePayload') !== '0';
        const anonymize = url.searchParams.get('anonymize') === '1';

        const conds = ['deleted = 0'];
        const binds = [];
        if (filterUser) {
          binds.push(filterUser);
          conds.push(`screen_name = ?${binds.length}`);
        }
        if (filterLeague) {
          binds.push(filterLeague);
          conds.push(`league = ?${binds.length}`);
        }
        if (filterSeason) {
          binds.push(filterSeason);
          conds.push(`season_id = ?${binds.length}`);
        }
        if (sinceMs > 0) {
          binds.push(sinceMs);
          conds.push(`server_updated_ms > ?${binds.length}`);
        }

        const cols = includePayload
          ? `screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
             user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
             first_swap_actor, switch_advantage, bmf_score, exec_wae,
             timestamp_ms, updated_at, server_updated_ms, source, payload_json`
          : `screen_name, log_id, season_id, league, combat_mode, result, lead_matchup,
             user_lead, user_back1, user_back2, opp_lead, opp_back1, opp_back2,
             first_swap_actor, switch_advantage, bmf_score, exec_wae,
             timestamp_ms, updated_at, server_updated_ms, source`;

        const sql = `SELECT ${cols} FROM battle_logs
                     WHERE ${conds.join(' AND ')}
                     ORDER BY server_updated_ms ASC, timestamp_ms ASC
                     LIMIT ${limit} OFFSET ${offset}`;

        const rowsRes = await env.SYNC_DB.prepare(sql).bind(...binds).all();
        const rows = rowsRes?.results || [];
        let maxServerUpdatedMs = sinceMs;
        const logs = rows.map((r) => {
          if (Number(r.server_updated_ms) > maxServerUpdatedMs) {
            maxServerUpdatedMs = Number(r.server_updated_ms);
          }
          let parsedPayload = undefined;
          if (includePayload && r.payload_json) {
            try {
              parsedPayload = JSON.parse(r.payload_json);
            } catch (_) {}
          }
          return {
            screenName: anonymize ? undefined : r.screen_name,
            logId: r.log_id,
            seasonId: r.season_id,
            league: r.league,
            combatMode: r.combat_mode,
            result: r.result,
            leadMatchup: r.lead_matchup,
            userTeam: [r.user_lead, r.user_back1, r.user_back2].filter(Boolean),
            opponents: [r.opp_lead, r.opp_back1, r.opp_back2].filter(Boolean),
            firstSwapActor: r.first_swap_actor,
            switchAdvantage: r.switch_advantage,
            bmfScore: r.bmf_score,
            execWae: r.exec_wae,
            timestampMs: r.timestamp_ms,
            updatedAt: r.updated_at,
            serverUpdatedMs: r.server_updated_ms,
            source: r.source,
            ...(includePayload ? { payload: parsedPayload } : {}),
          };
        });

        return jsonResponse({
          ok: true,
          count: logs.length,
          limit,
          offset,
          nextSinceMs: maxServerUpdatedMs,
          hasMore: logs.length === limit,
          logs,
        });
      }
    }

    return jsonResponse({ ok: false, error: `Route not found: ${request.method} ${path}` }, 404);
  },
};
