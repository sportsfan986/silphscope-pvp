#!/usr/bin/env node
/**
 * SilphScope PvP — Local Build & Direct Cloudflare Pages Deployer
 *
 * Usage:
 *   npm run pages:deploy
 *   node scripts/deploy-pages.mjs [--skip-lint]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const skipLint = new Set(process.argv.slice(2)).has('--skip-lint');

function loadEnvAdminSecrets(envObj) {
  const envPath = path.join(ROOT, '.env.admin');
  if (!fs.existsSync(envPath)) return envObj;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID)\s*=\s*(.+?)\s*$/);
    if (m && !envObj[m[1]]) {
      envObj[m[1]] = m[2];
    }
  }
  return envObj;
}

function runStep(cmd, args, env) {
  const isWin = process.platform === 'win32';
  const bin = isWin && (cmd === 'npm' || cmd === 'npx') ? `${cmd}.cmd` : cmd;
  const res = spawnSync(bin, args, {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    shell: isWin,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} exited with code ${res.status}`);
  }
}

async function verifyLivePages() {
  const homeRes = await fetch('https://silphscopepvp.com/', { redirect: 'manual' });
  const hsts = homeRes.headers.get('strict-transport-security');
  const csp = homeRes.headers.get('content-security-policy');
  if (homeRes.status !== 200 || !hsts || !csp) {
    throw new Error(
      `Live check failed on https://silphscopepvp.com/: status=${homeRes.status}, hsts=${Boolean(hsts)}, csp=${Boolean(csp)}`
    );
  }
  const dlRes = await fetch('https://silphscopepvp.com/download', { redirect: 'manual' });
  if (dlRes.status !== 302) {
    throw new Error(`Live check failed on https://silphscopepvp.com/download: expected 302, got ${dlRes.status}`);
  }
  console.log(
    `[OK] Live Pages check passed: / -> ${homeRes.status} (HSTS+CSP active), /download -> ${dlRes.status} (${dlRes.headers.get('location')})`
  );
}

async function main() {
  const env = loadEnvAdminSecrets({ ...process.env });

  if (!skipLint) {
    console.log('[1/4] Type-checking Web Simulator (npm run lint)...');
    runStep('npm', ['run', 'lint'], env);
  } else {
    console.log('[1/4] Skipping lint (--skip-lint).');
  }

  console.log('[2/4] Building Web Simulator locally (npm run build)...');
  runStep('npm', ['run', 'build'], env);

  const distDir = path.join(ROOT, 'dist');
  for (const requiredFile of ['_headers', '_redirects']) {
    if (!fs.existsSync(path.join(distDir, requiredFile))) {
      throw new Error(`Missing dist/${requiredFile} required for Cloudflare Pages routing/headers.`);
    }
  }
  const stale404 = path.join(distDir, '404.html');
  if (fs.existsSync(stale404)) {
    fs.rmSync(stale404, { force: true });
  }

  console.log('[3/4] Deploying dist/ directly to Cloudflare Pages (silphscope-pvp)...');
  runStep(
    'npx',
    ['wrangler', 'pages', 'deploy', 'dist', '--project-name=silphscope-pvp', '--branch=main', '--commit-dirty=true'],
    env
  );

  console.log('[4/4] Verifying live Cloudflare Pages endpoints...');
  await verifyLivePages();
}

main().catch((err) => {
  console.error(`\n[FAILED] ${err.message || err}`);
  process.exit(1);
});
