#!/usr/bin/env node
/**
 * SilphScope PvP — Admin CLI for DVR Replay Vault Unlock Keys (`scripts/manage-keys.mjs`)
 *
 * Usage:
 *   node scripts/manage-keys.mjs list
 *   node scripts/manage-keys.mjs create --tier vip --user sportsfan986 --note "Founder VIP Key"
 *   node scripts/manage-keys.mjs create --tier pro --user some_friend --days 90 --note "Beta tester"
 *   node scripts/manage-keys.mjs create --tier comp --user some_trainer --days 30 --local 25 --cloud 15 --note "Tester comp"
 *   node scripts/manage-keys.mjs create --tier base --days 35
 *   node scripts/manage-keys.mjs extend --key SSPVP-PRO-XXXX-XXXX --days 30
 *   node scripts/manage-keys.mjs revoke --key SSPVP-PRO-XXXX-XXXX
 *   node scripts/manage-keys.mjs feature --shareId r_evn6nvp6f --featuredId f_gl_debuff --highlight 118 --badge "🌟 Official Showcase"
 */

import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';

const WORKER_URL = (
  process.env.SILPHSCOPE_TELEMETRY_URL || 'https://api.silphscopepvp.com'
).replace(/\/+$/, '');

// Resilient DNS fallback for *.workers.dev / silphscopepvp.com on routers/ISPs that sinkhole or drop AAAA/A lookups
const origLookup = dns.lookup.bind(dns);
dns.lookup = function (hostname, options, callback) {
  const cb = typeof options === 'function' ? options : callback;
  const opts = typeof options === 'function' ? {} : options || {};
  origLookup(hostname, opts, (err, address, family) => {
    const isInvalid =
      err ||
      !address ||
      (typeof address === 'string' && (address === '::' || address === '0.0.0.0')) ||
      (Array.isArray(address) &&
        (address.length === 0 ||
          address.every((a) => a.address === '::' || a.address === '0.0.0.0')));
    if (
      isInvalid &&
      (String(hostname).endsWith('.workers.dev') || String(hostname).endsWith('silphscopepvp.com'))
    ) {
      if (opts && opts.all) {
        return cb(null, [
          { address: '104.21.76.162', family: 4 },
          { address: '172.67.197.119', family: 4 },
        ]);
      }
      return cb(null, '104.21.76.162', 4);
    }
    return cb(err, address, family);
  });
};

function loadAdminKey() {
  const fromEnv = (
    process.env.SILPHSCOPE_ADMIN_KEY ||
    process.env.SILPHSCOPE_TELEMETRY_ADMIN_KEY ||
    process.env.ADMIN_API_KEY ||
    ''
  ).trim();
  if (fromEnv) return fromEnv;
  try {
    const envPath = path.resolve(process.cwd(), '.env.admin');
    if (fs.existsSync(envPath)) {
      const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^(?:SILPHSCOPE_ADMIN_KEY|SILPHSCOPE_TELEMETRY_ADMIN_KEY|ADMIN_API_KEY)=(.+)$/);
        if (m && m[1]) return m[1].trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch {}
  return '';
}

const ADMIN_KEY = loadAdminKey();
if (!ADMIN_KEY) {
  console.error(
    'ERROR: SILPHSCOPE_ADMIN_KEY is required. Run `node scripts/setup-worker-secrets.mjs` to auto-generate and save it to `.env.admin`.'
  );
  process.exit(1);
}

function parseArgs(argv) {
  const args = { command: argv[2] || 'list' };
  for (let i = 3; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const k = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[k] = next;
        i++;
      } else {
        args[k] = true;
      }
    }
  }
  return args;
}

async function callAdminKeys(method, payload = null) {
  const opts = {
    method,
    headers: {
      Authorization: `Bearer ${ADMIN_KEY}`,
      'Content-Type': 'application/json',
    },
  };
  if (payload) {
    opts.body = JSON.stringify(payload);
  }
  const res = await fetch(`${WORKER_URL}/v1/admin/keys`, opts);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

async function main() {
  const args = parseArgs(process.argv);
  const cmd = String(args.command).toLowerCase();

  if (cmd === 'list') {
    const data = await callAdminKeys('GET');
    console.log(`\n=== SilphScope PvP Cloud Replay Vault & Unlock Keys ===`);
    console.log(
      `Global R2 Usage: ${data.globalR2.usedMb} MB / ${(data.globalR2.maxGb * 1024).toFixed(0)} MB (${data.globalR2.maxGb} GB Free-Tier Guard) • Total Stored Replays: ${data.globalR2.totalReplays}`
    );
    console.log(`Total Keys Issued: ${data.count}\n`);
    for (const k of data.keys || []) {
      const status = k.revoked ? 'REVOKED' : 'ACTIVE';
      const compTag = k.tier === 'comp' || k.isComp ? ' [NON-PAID COMP]' : '';
      const expiryDisplay = k.expiresAt || (k.durationDays ? `${k.durationDays}d from activation` : 'never');
      console.log(
        `  [${status}]${compTag} ${k.key} | Tier: ${(k.tier || '').toUpperCase()} (${k.label || ''}) | Bound Trainer: ${k.boundScreenName || '(unbound)'} | Expires: ${expiryDisplay}${k.note ? ` | Note: ${k.note}` : ''}`
      );
    }
    console.log('');
    return;
  }

  if (cmd === 'unclaimed') {
    const data = await callAdminKeys('GET');
    const unclaimed = (data.keys || []).filter(
      (k) => k && !k.revoked && !k.activatedAt && k.tier !== 'comp' && !k.isComp
    );
    console.log(`\n=== Unactivated Paid Licenses (${unclaimed.length}) ===`);
    for (const k of unclaimed) {
      const targetId = k.boundScreenName || k.requestedScreenName || '(unbound)';
      const viewed = k.claimPageViewedAt || 'not-viewed';
      console.log(
        `  ${k.key} | Tier: ${(k.tier || '').toUpperCase()} | Source: ${k.source || 'unknown'} | Email: ${k.supporterEmail || '(none)'} | Trainer: ${targetId} | ClaimPage: ${viewed} | Created: ${k.createdAt || ''}`
      );
    }
    console.log('');
    return;
  }

  if (cmd === 'set-founder') {
    const screenName = args.user || args.screenName || '';
    if (!screenName) {
      throw new Error('Usage: node scripts/manage-keys.mjs set-founder --user <screenName> [--revoke]');
    }
    const isFounder = !Boolean(args.revoke);
    const data = await callAdminKeys('POST', {
      action: 'set-founder',
      screenName,
      isFounder,
    });
    console.log(`\nFounder status updated: @${data.screenName} -> isFounder=${data.isFounder}\n`);
    return;
  }

  if (cmd === 'sync-stripe-redirects') {
    const payload = { action: 'sync-stripe-redirects' };
    if (args.redirectUrl) payload.redirectUrl = String(args.redirectUrl);
    const data = await callAdminKeys('POST', payload);
    console.log(
      `\nMatched ${data.matchedCount}/${data.expectedCount} official Stripe Payment Links -> ${data.targetRedirectUrl}\n`
    );
    for (const r of data.results || []) {
      const errSuffix = r.error ? ` | Error: ${r.error}` : '';
      console.log(`  [${String(r.status || '').toUpperCase()}] ${r.id} | ${r.url} -> ${r.redirectUrl}${errSuffix}`);
    }
    if (Array.isArray(data.missingUrls) && data.missingUrls.length > 0) {
      console.warn(`\n⚠️ Missing ${data.missingUrls.length} official URL(s): ${data.missingUrls.join(', ')}`);
    }
    console.log('');
    return;
  }

  if (cmd === 'create') {
    const tier = String(args.tier || 'pro').toLowerCase();
    const screenName = args.user || args.screenName || '';
    const days = args.days ? Number(args.days) : tier === 'vip' ? 3650 : tier === 'comp' ? 30 : 35;
    const note = args.note || '';
    const customKey = args.key || '';

    const payload = {
      action: 'create',
      tier,
      screenName,
      days,
      note,
      customKey,
    };
    if (tier === 'comp') {
      if (args.local !== undefined || args.battles !== undefined || args.maxLocalBattles !== undefined) {
        payload.maxLocalBattles = Number(args.maxLocalBattles ?? args.local ?? args.battles);
      }
      if (args.localPins !== undefined || args.maxLocalPinnedBattles !== undefined) {
        payload.maxLocalPinnedBattles = Number(args.maxLocalPinnedBattles ?? args.localPins);
      }
      if (args.cloud !== undefined || args.maxRollingBattles !== undefined) {
        payload.maxRollingBattles = Number(args.maxRollingBattles ?? args.cloud);
      }
      if (args['start-now'] || args.startNow) {
        payload.startNow = true;
      }
    }

    const data = await callAdminKeys('POST', payload);
    const expiryText =
      data.license.expiresAt ||
      (data.license.durationDays ? `${data.license.durationDays} days from first activation` : 'LIFETIME');
    console.log(`\n✅ Minted ${data.license.label} (${data.license.tier.toUpperCase()}) Unlock Key:`);
    console.log(`   Key:           ${data.license.key}`);
    console.log(`   Bound Trainer: ${data.license.boundScreenName || '(binds on first verify)'}`);
    console.log(`   Ever Paid:     ${Boolean(data.license.everPaid)}`);
    console.log(`   Expires At:    ${expiryText}`);
    console.log(
      `   Local Quota:   ${data.limits.maxLocalBattles ?? '-'} rolling + ${data.limits.maxLocalPinnedBattles ?? '-'} local ⭐ pins`
    );
    console.log(
      `   Cloud Quota:   ${data.limits.maxRollingBattles} rolling + ${data.limits.maxPinnedBattles} pinned (${data.limits.retentionDays}d retention, ${data.limits.maxStorageMb} MB cap)\n`
    );
    return;
  }

  if (cmd === 'revoke' || cmd === 'extend' || cmd === 'rotate') {
    const key = args.key;
    if (!key) {
      throw new Error(`Missing --key <SSPVP-...> for '${cmd}' command.`);
    }
    const data = await callAdminKeys('POST', {
      action: cmd,
      key,
      newKey: args.newKey || undefined,
      days: args.days ? Number(args.days) : 30,
      tier: args.tier || undefined,
      screenName: args.user || args.screenName || undefined,
    });
    if (cmd === 'rotate') {
      console.log(`\n🔄 Rotated Key (${data.oldKey} -> ${data.newKey}):`);
      console.log(`   Old Key (Revoked): ${data.oldKey}`);
      console.log(`   New Key (Active):  ${data.newKey}`);
      console.log(`   Bound Trainer:     ${data.license.boundScreenName || '(unbound)'}\n`);
    } else {
      console.log(`\n✅ Updated Key (${cmd.toUpperCase()}):`, JSON.stringify(data.license, null, 2));
    }
    return;
  }

  if (cmd === 'feature') {
    const shareId = args.shareId || args.id;
    if (!shareId) {
      throw new Error(`Missing --shareId <r_...> for 'feature' command.`);
    }
    const res = await fetch(`${WORKER_URL}/v1/admin/feature-replay`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ADMIN_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        shareId,
        featuredId: args.featuredId || undefined,
        highlightSec: args.highlight ? Number(args.highlight) : 0,
        badgeLabel: args.badge || '🌟 Official Showcase',
        title: args.title || '',
        communityCredit: args.credit || '',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    console.log(`\n🌟 Promoted Replay to @Featured Official Showcase:`);
    console.log(`   Source Share ID:   ${data.sourceShareId}`);
    console.log(`   Featured Share ID: ${data.featuredId}`);
    console.log(`   Watch URL:         ${data.shareUrl}\n`);
    return;
  }

  console.error(
    `Unknown command '${cmd}'. Supported: list, unclaimed, create, extend, revoke, rotate, feature, set-founder, sync-stripe-redirects`
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(`❌ Error: ${err.message}`);
  process.exit(1);
});
