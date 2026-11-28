#!/usr/bin/env node
/**
 * SilphScope PvP — 1-Command Resend Domain Verification & Email Claim Activation
 *
 * Usage:
 *   node scripts/activate-resend-claim.mjs --dry-run   # Inspect domain & DNS records without modifying DNS or Worker secrets
 *   node scripts/activate-resend-claim.mjs             # Create Cloudflare DNS records (if creds in .env.admin), verify Resend, push RESEND_API_KEY & smoke-test
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const DEFAULT_DOMAIN_ID = 'e0f06ed6-48f6-4bec-bacd-7f1ab0663a7d';
const DEFAULT_DOMAIN_NAME = 'silphscopepvp.com';
const DEFAULT_CF_EMAIL = 'silphscope-pvp@accounts.stlblues.org';
const API_BASE = 'https://api.silphscopepvp.com';
const PUBLIC_CLIENT_KEY = 'sspvp_client_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c';

function loadEnvAdmin() {
  const out = {};
  try {
    const envPath = path.resolve(process.cwd(), '.env.admin');
    if (!fs.existsSync(envPath)) return out;
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (k) out[k] = v;
    }
  } catch {}
  return out;
}

function getVar(envMap, ...names) {
  for (const name of names) {
    const val = (process.env[name] || envMap[name] || '').trim();
    if (val) return val;
  }
  return '';
}

function maskSecret(val) {
  if (!val) return '(missing)';
  if (val.length <= 8) return '••••';
  return `${val.slice(0, 5)}••••${val.slice(-4)}`;
}

async function fetchResendDomain(resendKey, domainId) {
  const res = await fetch(`https://api.resend.com/domains/${encodeURIComponent(domainId)}`, {
    headers: { Authorization: `Bearer ${resendKey}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Resend GET /domains/${domainId} failed (${res.status}): ${data.message || JSON.stringify(data)}`);
  }
  return data;
}

function printRecordsTable(records = []) {
  console.log('\nDNS Records:');
  for (const r of records) {
    const prio = r.priority !== undefined && r.priority !== null ? ` prio=${r.priority}` : '';
    console.log(
      `  [${String(r.status || 'unknown').toUpperCase()}] (${r.record || 'DNS'}) ${r.type} ${r.name} -> ${r.value}${prio} (TTL=${r.ttl ?? 'Auto'})`
    );
  }
}

async function ensureCloudflareDns(cfHeaders, domainName, resendRecords) {
  const zoneRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(domainName)}`,
    { headers: { ...cfHeaders, 'Content-Type': 'application/json' } }
  );
  const zoneData = await zoneRes.json().catch(() => ({}));
  if (!zoneRes.ok || !zoneData.success || !Array.isArray(zoneData.result) || zoneData.result.length === 0) {
    throw new Error(
      `Cloudflare zone lookup failed for ${domainName}: ${JSON.stringify(zoneData.errors || zoneData)}`
    );
  }
  const zoneId = zoneData.result[0].id;

  const listRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/dns_records?per_page=100`,
    { headers: { ...cfHeaders, 'Content-Type': 'application/json' } }
  );
  const listData = await listRes.json().catch(() => ({}));
  if (!listRes.ok || !listData.success) {
    throw new Error(`Cloudflare DNS list failed: ${JSON.stringify(listData.errors || listData)}`);
  }
  const existing = Array.isArray(listData.result) ? listData.result : [];

  const desired = [...(resendRecords || [])];
  const hasDmarc = existing.some(
    (rec) =>
      String(rec.type || '').toUpperCase() === 'TXT' &&
      String(rec.name || '').toLowerCase() === `_dmarc.${domainName}`
  );
  if (!hasDmarc) {
    desired.push({
      record: 'DMARC',
      type: 'TXT',
      name: `_dmarc.${domainName}`,
      value: 'v=DMARC1; p=none;',
    });
  }

  for (const rec of desired) {
    const type = String(rec.type || '').toUpperCase();
    const rawName = String(rec.name || '').trim().replace(/\.$/, '');
    const fqdn = rawName.endsWith(domainName) ? rawName : `${rawName}.${domainName}`;
    const content = String(rec.value || '').trim();
    const normContent = content.replace(/^"|"$/g, '');

    const dup = existing.find((e) => {
      const eType = String(e.type || '').toUpperCase();
      const eName = String(e.name || '').toLowerCase().replace(/\.$/, '');
      const eContent = String(e.content || '').trim().replace(/^"|"$/g, '');
      return eType === type && eName === fqdn.toLowerCase() && eContent === normContent;
    });
    if (dup) {
      console.log(`  [EXISTS] ${type} ${fqdn}`);
      continue;
    }

    const body = {
      type,
      name: fqdn,
      content,
      ttl: 1,
      proxied: false,
      ...(rec.priority !== undefined && rec.priority !== null && rec.priority !== ''
        ? { priority: Number(rec.priority) }
        : {}),
    };
    const createRes = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/dns_records`,
      {
        method: 'POST',
        headers: { ...cfHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    const createData = await createRes.json().catch(() => ({}));
    if (!createRes.ok || !createData.success) {
      throw new Error(
        `Cloudflare DNS create failed for ${type} ${fqdn}: ${JSON.stringify(createData.errors || createData)}`
      );
    }
    console.log(`  [CREATED] ${type} ${fqdn} -> ${content}`);
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const isDryRun = args.has('--dry-run');
  const maxAttempts = args.has('--quick-poll') ? 3 : 18;
  const envMap = loadEnvAdmin();

  const resendKey = getVar(envMap, 'RESEND_API_KEY');
  const domainId = getVar(envMap, 'RESEND_DOMAIN_ID') || DEFAULT_DOMAIN_ID;
  const cfToken = getVar(envMap, 'CLOUDFLARE_API_TOKEN');
  const cfKey = getVar(envMap, 'CLOUDFLARE_API_KEY');
  const cfEmail = getVar(envMap, 'CLOUDFLARE_EMAIL') || DEFAULT_CF_EMAIL;

  if (!resendKey) {
    throw new Error('Missing RESEND_API_KEY in .env.admin or environment.');
  }

  let domain = await fetchResendDomain(resendKey, domainId);
  const domainName = String(domain.name || DEFAULT_DOMAIN_NAME);
  const isSendingEnabled = (d) => Boolean(d && d.status === 'verified');
  console.log(`Resend Domain: ${domainName} (${domainId})`);
  console.log(
    `Region: ${domain.region || 'us-east-1'} | Status: ${domain.status} | Capabilities: sending=${domain.capabilities?.sending || 'unknown'}`
  );
  console.log(`RESEND_API_KEY: ${maskSecret(resendKey)}`);
  console.log(
    `Cloudflare API Creds: ${
      cfToken ? `CLOUDFLARE_API_TOKEN (${maskSecret(cfToken)})` : cfKey ? `CLOUDFLARE_API_KEY (${maskSecret(cfKey)})` : 'not set in .env.admin'
    }`
  );
  printRecordsTable(domain.records || []);

  if (isDryRun) {
    console.log('\n[DRY-RUN] Exiting cleanly without modifying DNS or Worker secrets.');
    return;
  }

  if (domain.status !== 'verified' && (cfToken || cfKey)) {
    console.log('\nProvisioning missing DNS records in Cloudflare...');
    const cfHeaders = cfToken
      ? { Authorization: `Bearer ${cfToken}` }
      : { 'X-Auth-Email': cfEmail, 'X-Auth-Key': cfKey };
    await ensureCloudflareDns(cfHeaders, domainName, domain.records || []);
  }

  if (domain.status !== 'verified') {
    console.log('\nTriggering Resend domain verification...');
    const verifyRes = await fetch(
      `https://api.resend.com/domains/${encodeURIComponent(domainId)}/verify`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}` },
      }
    );
    if (!verifyRes.ok) {
      const errTxt = await verifyRes.text().catch(() => '');
      throw new Error(`Resend verify failed (${verifyRes.status}): ${errTxt}`);
    }

    await new Promise((r) => setTimeout(r, 3000));
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      domain = await fetchResendDomain(resendKey, domainId);
      if (isSendingEnabled(domain)) break;
      if (attempt < maxAttempts) {
        console.log(`  Attempt ${attempt}/${maxAttempts}: status="${domain.status}" sending="${domain.capabilities?.sending || 'unknown'}" — waiting 5s...`);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }

  if (!isSendingEnabled(domain)) {
    printRecordsTable(domain.records || []);
    console.error(
      '\n❌ Domain status is not "verified" yet. RESEND_API_KEY was intentionally NOT pushed to the Cloudflare Worker so Buy Me a Coffee interim claim fallback stays active until DNS verification completes.'
    );
    process.exit(1);
  }

  console.log('\nRunning Resend pre-flight send test from SilphScope PvP <claims@silphscopepvp.com> -> delivered@resend.dev...');
  const preflightRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'SilphScope PvP <claims@silphscopepvp.com>',
      to: ['delivered@resend.dev'],
      subject: 'SilphScope PvP Claim Pipeline Self-Test',
      text: 'Automated domain sending verification check.',
    }),
  });
  const preflightData = await preflightRes.json().catch(() => ({}));
  if (!preflightRes.ok || !preflightData.id) {
    throw new Error(
      `Resend pre-flight email failed (${preflightRes.status}) — aborting before touching Worker secrets: ${JSON.stringify(preflightData)}`
    );
  }
  console.log(`✅ Resend pre-flight email accepted (id=${preflightData.id})!`);

  console.log('\n✅ Resend sending verified! Pushing RESEND_API_KEY to Cloudflare Worker secrets...');
  const workerDir = path.resolve(process.cwd(), 'cloudflare/telemetry-worker');
  const nodeBinDir = 'C:\\Users\\Chris\\.nodejs\\node-v22.14.0-win-x64';
  const childPath = fs.existsSync(nodeBinDir)
    ? `${nodeBinDir}${path.delimiter}${process.env.PATH || ''}`
    : process.env.PATH || '';
  const wr = spawnSync('npx', ['wrangler', 'secret', 'put', 'RESEND_API_KEY'], {
    cwd: workerDir,
    input: resendKey,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    env: { ...process.env, PATH: childPath },
  });
  if (wr.stdout) process.stdout.write(wr.stdout);
  if (wr.stderr) process.stderr.write(wr.stderr);
  if (wr.status !== 0) {
    throw new Error(`wrangler secret put RESEND_API_KEY failed with exit code ${wr.status}`);
  }

  console.log('\nRunning live /v1/license/claim/start smoke test...');
  const smokeRes = await fetch(`${API_BASE}/v1/license/claim/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SilphScope-Client-Key': PUBLIC_CLIENT_KEY,
    },
    body: JSON.stringify({ email: 'nobody-smoke-test@silphscopepvp.com' }),
  });
  const smokeData = await smokeRes.json().catch(() => ({}));
  console.log(`Smoke test HTTP ${smokeRes.status}:`, JSON.stringify(smokeData));
  if (smokeRes.status !== 200 || !smokeData.ok) {
    throw new Error(`Expected HTTP 200 ok:true from /v1/license/claim/start, got ${smokeRes.status}`);
  }
  console.log('\n🎉 Resend domain verified, RESEND_API_KEY active on Worker, and /v1/license/claim/start live!');
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
