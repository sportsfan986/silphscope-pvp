import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..', '..');

export const DEFAULT_WORKER_URL =
  (process.env.SILPHSCOPE_TELEMETRY_WORKER_URL || process.env.SILPHSCOPE_TELEMETRY_URL || 'https://api.silphscopepvp.com').trim();

/**
 * Installs a resilient DNS lookup fallback (Cloudflare IPv4 edge IPs) for *.workers.dev and
 * *.silphscopepvp.com when local ISP/router DNS drops or sinkholes AAAA/A lookups.
 */
export function installWorkerDnsFallback() {
  try {
    const origLookup = dns.lookup.bind(dns);
    dns.lookup = function patchedDnsLookup(hostname, options, callback) {
      const cb = typeof options === 'function' ? options : callback;
      const opts = typeof options === 'function' ? {} : options || {};
      const host = String(hostname || '').toLowerCase();
      const isWorkerHost =
        host === 'silphscope-telemetry.silphscope-pvp.workers.dev' ||
        host.endsWith('.workers.dev') ||
        host.endsWith('silphscopepvp.com');

      origLookup(hostname, opts, (err, address, family) => {
        if (!isWorkerHost) return cb(err, address, family);
        const isBogusAddr = (a) =>
          !a || a === '::' || a === '0:0:0:0:0:0:0:0' || a === '0.0.0.0' || a.startsWith('127.');
        if (!err && address) {
          if (Array.isArray(address)) {
            const valid = address.filter((entry) => !isBogusAddr(entry && entry.address));
            valid.sort((a, b) => (a.family === 4 ? -1 : 1) - (b.family === 4 ? -1 : 1));
            if (valid.length > 0 && valid.some((e) => e.family === 4)) {
              return cb(null, valid);
            }
          } else if (!isBogusAddr(address) && family === 4) {
            return cb(null, address, family);
          }
        }
        if (opts && opts.all) {
          return cb(null, [
            { address: '104.21.76.162', family: 4 },
            { address: '172.67.197.119', family: 4 }
          ]);
        }
        return cb(null, '104.21.76.162', 4);
      });
    };
  } catch (_) {}
}

/**
 * Parses KEY=VAL pairs from `.env.admin` (default: repo root).
 */
export function loadEnvAdminMap(envPath = path.resolve(REPO_ROOT, '.env.admin')) {
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key) map[key] = val;
  }
  return map;
}

/**
 * Resolves the admin API key from process.env or `.env.admin`.
 */
export function loadAdminApiKey(opts = {}) {
  const fromEnv = (
    process.env.SILPHSCOPE_TELEMETRY_ADMIN_KEY ||
    process.env.SILPHSCOPE_ADMIN_KEY ||
    process.env.ADMIN_API_KEY ||
    ''
  ).trim();
  if (fromEnv) return fromEnv;

  const envMap = loadEnvAdminMap(opts.envPath || path.resolve(REPO_ROOT, '.env.admin'));
  const fromFile = (
    envMap.SILPHSCOPE_TELEMETRY_ADMIN_KEY ||
    envMap.SILPHSCOPE_ADMIN_KEY ||
    envMap.ADMIN_API_KEY ||
    ''
  ).trim();
  if (fromFile) return fromFile;

  if (opts.required) {
    throw new Error(
      opts.errorMessage ||
        'Missing ADMIN_API_KEY / SILPHSCOPE_ADMIN_KEY in environment or .env.admin'
    );
  }
  return '';
}
