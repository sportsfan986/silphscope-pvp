#!/usr/bin/env node
/**
 * End-to-End Smoke Test for the SilphScope Cloudflare Telemetry + DVR Worker.
 *
 * Usage:
 *   node cloudflare/telemetry-worker/smoke-test.mjs                                      # Local in-memory SSR & route smoke suite
 *   node cloudflare/telemetry-worker/smoke-test.mjs <WORKER_URL> <CLIENT_INGEST_KEY> [ADMIN_API_KEY]  # Live deployed Worker check
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const [workerUrlRaw, clientKey, adminKey] = process.argv.slice(2);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function createMockKv() {
  const store = new Map();
  return {
    async get(k, opts) {
      if (!store.has(k)) return null;
      const val = store.get(k);
      if (opts && (opts === 'json' || opts.type === 'json')) {
        try { return JSON.parse(val); } catch { return null; }
      }
      return val;
    },
    async put(k, v) {
      store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
    },
    async delete(k) {
      store.delete(k);
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (const k of store.keys()) {
        if (k.startsWith(prefix)) keys.push({ name: k });
      }
      return { keys, list_complete: true, cursor: '' };
    },
  };
}

async function runLocalMockSmoke() {
  const { default: worker } = await import('./worker.mjs');
  const versionTag = fs.readFileSync(path.join(REPO_ROOT, 'VERSION'), 'utf8').trim();
  const kv = createMockKv();
  const shareId = 'smokeShare123';
  await kv.put(`share_lookup/${shareId}`, JSON.stringify({
    shareId,
    battleId: 'smoke_battle_1',
    screenName: 'SmokeTrainer',
    league: 'GREAT LEAGUE',
    matchup: 'Feraligatr vs Clodsire',
    result: 'WIN',
    durationSec: 124,
    userTier: 'vip',
    isPublic: true,
    createdAt: Date.now(),
  }));

  const env = {
    TELEMETRY_KV: kv,
    REPLAY_BUCKET: {
      async get() { return null; },
      async put() {},
      async delete() {},
    },
    SYNC_DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() { return null; },
          async all() { return { results: [] }; },
          async run() { return { success: true }; },
        };
      },
      async batch() { return []; },
    },
    CLIENT_INGEST_KEY: 'smoke-client-key',
    ADMIN_API_KEY: 'smoke-admin-key',
    SESSION_HMAC_KEY: 'smoke-hmac-secret-key-0123456789abcdef',
    LICENSE_HMAC_KEY: 'smoke-lic-secret-key-0123456789abcdef',
    PASSWORD_PEPPER: 'smoke-pepper-secret-0123456789',
  };
  const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };

  console.log('1. Checking local Worker GET /v1/health ...');
  const healthRes = await worker.fetch(new Request('https://dvr.silphscopepvp.com/v1/health'), env, ctx);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);

  console.log('2. Checking local Worker SSR GET /vault ...');
  const vaultRes = await worker.fetch(new Request('https://dvr.silphscopepvp.com/vault'), env, ctx);
  assert.equal(vaultRes.status, 200);
  assert.ok(vaultRes.headers.get('Content-Security-Policy'), 'CSP header expected on /vault HTML');
  const vaultHtml = await vaultRes.text();
  assert.ok(vaultHtml.includes('mintVaultCoachReviewLink'), '/vault should include mintVaultCoachReviewLink from bundled vault-client.js');
  assert.ok(vaultHtml.includes(versionTag), `/vault should include ${versionTag}`);
  assert.ok(!vaultHtml.includes('>v7.30<'), '/vault must not contain stale >v7.30< badge');

  console.log('3. Checking local Worker SSR GET /watch/:shareId ...');
  const watchRes = await worker.fetch(new Request(`https://dvr.silphscopepvp.com/watch/${shareId}`), env, ctx);
  assert.equal(watchRes.status, 200);
  assert.ok(watchRes.headers.get('Content-Security-Policy'), 'CSP header expected on /watch HTML');
  const watchHtml = await watchRes.text();
  assert.ok(watchHtml.includes('window.__SSPVP_WATCH_BOOT__'), '/watch should embed boot payload');
  assert.ok(!watchHtml.includes('/*/[g]'), '/watch script must not contain broken regex comment');

  console.log('4. Checking POST /v1/replays/review-token & ?reviewToken= SSR verification ...');
  const tokRes = await worker.fetch(
    new Request('https://dvr.silphscopepvp.com/v1/replays/review-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer smoke-admin-key',
      },
      body: JSON.stringify({ shareId }),
    }),
    env,
    ctx
  );
  assert.equal(tokRes.status, 200);
  const tokJson = await tokRes.json();
  assert.equal(tokJson.ok, true);
  assert.ok(tokJson.reviewToken && tokJson.reviewUrl.includes('?reviewToken='), 'reviewToken URL expected');

  const reviewWatchRes = await worker.fetch(
    new Request(`https://dvr.silphscopepvp.com/watch/${shareId}?reviewToken=${encodeURIComponent(tokJson.reviewToken)}`),
    env,
    ctx
  );
  assert.equal(reviewWatchRes.status, 200);
  const reviewWatchHtml = await reviewWatchRes.text();
  assert.ok(reviewWatchHtml.includes('"HAS_VALID_REVIEW_TOKEN":true'), 'Valid ?reviewToken= must enable HAS_VALID_REVIEW_TOKEN');

  console.log('\n✅ Local Worker mock SSR + route smoke test passed!');
}

async function runRemoteSmoke() {
  const workerUrl = workerUrlRaw.replace(/\/+$/, '');
  const testScreenName = 'SmokeTestTrainer';

  console.log(`1. Checking /v1/health on ${workerUrl} ...`);
  const healthRes = await fetch(`${workerUrl}/v1/health`);
  const health = await healthRes.json();
  console.log('   Health:', JSON.stringify(health));
  if (!health.ok) {
    throw new Error('Health check failed');
  }

  console.log('\n2. Testing Always-On Lower-Res Telemetry upload (POST /v1/telemetry) ...');
  const sampleRecord = {
    schema: 'silphscope.ai_telemetry.v510',
    battleId: `smoke_${Date.now()}`,
    timestamp: Date.now(),
    githubUser: testScreenName,
    appVersion: '10.20',
    versionCode: 2020,
    league: 'Great League',
    result: 'WIN',
  };
  const telemetryRes = await fetch(`${workerUrl}/v1/telemetry`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SilphScope-Client-Key': clientKey,
      'X-Trainer-Screen-Name': testScreenName,
    },
    body: JSON.stringify({
      batchId: `smoke_batch_${Date.now()}`,
      recordCount: 1,
      appVersion: '10.20',
      versionCode: 2020,
      deviceId: 'smoke_pc',
      anomalySummary: 'Smoke test verify Cloudflare R2 + Telegram pipeline',
      jsonl: JSON.stringify(sampleRecord),
    }),
  });
  const telemetryJson = await telemetryRes.json();
  console.log('   Telemetry response:', JSON.stringify(telemetryJson));
  if (!telemetryJson.ok) {
    throw new Error(`Telemetry upload failed: ${JSON.stringify(telemetryJson)}`);
  }

  if (adminKey) {
    console.log('\n3. Testing Admin Manifest & Object Listing (GET /v1/admin/manifest) ...');
    const manifestRes = await fetch(`${workerUrl}/v1/admin/manifest`, {
      headers: { Authorization: `Bearer ${adminKey}` },
    });
    const manifestJson = await manifestRes.json();
    console.log(
      `   Manifest: totalBatches=${manifestJson.totalBatches}, totalRecords=${manifestJson.totalRecords}, users=${Object.keys(manifestJson.users || {}).join(', ')}`
    );
  }

  console.log('\n✅ Remote smoke test passed!');
}

const runner = workerUrlRaw && clientKey ? runRemoteSmoke : runLocalMockSmoke;
runner().catch((err) => {
  console.error('\n❌ Smoke test failed:', err.message || err);
  process.exit(1);
});
