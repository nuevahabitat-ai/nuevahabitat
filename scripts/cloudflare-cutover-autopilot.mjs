#!/usr/bin/env node
/**
 * Cutover completo: secretos desde el entorno → Cloudflare Workers.
 * Requiere: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
 * Opcional: .env.production (vercel env pull) o variables ya exportadas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.join(import.meta.dirname, '..');

function loadDotEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (v) out[m[1]] = v;
  }
  return out;
}

function mergedEnv() {
  const fromFile = {
    ...loadDotEnv(path.join(ROOT, '.env.production')),
    ...loadDotEnv(path.join(ROOT, '.env.local')),
  };
  const env = { ...fromFile };
  for (const [k, v] of Object.entries(process.env)) {
    if (v && /^[A-Z][A-Z0-9_]*$/.test(k)) env[k] = v;
  }
  return env;
}

function run(cmd, args, extraEnv = {}) {
  const r = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const cfToken = process.env.CLOUDFLARE_API_TOKEN;
const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!cfToken || !cfAccount) {
  console.error('Faltan CLOUDFLARE_API_TOKEN y/o CLOUDFLARE_ACCOUNT_ID en el entorno.');
  process.exit(1);
}

if (
  process.env.DEPLOY_TOKEN_VERCEL ||
  process.env.VERCEL_ACCESS_TOKEN ||
  process.env.VERCEL_TOKEN ||
  fs.existsSync(path.join(ROOT, '.vercel/project.json'))
) {
  console.log('→ Descargando env de Vercel…');
  run('node', ['scripts/vercel-env-pull.mjs']);
}

console.log('→ Reglas estáticas…');
run('node', ['scripts/generate-cloudflare-rules.mjs']);

const vars = mergedEnv();
const skip = new Set([
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'PATH',
  'HOME',
  'USER',
  'SHELL',
  'PWD',
  'NODE_ENV',
  'CI',
]);
const secretLines = [];
for (const [k, v] of Object.entries(vars)) {
  if (skip.has(k)) continue;
  if (!v || v.length < 2) continue;
  if (v === '[SENSITIVE]' || v.includes('[SENSITIVE]')) continue;
  if (k.startsWith('npm_')) continue;
  if (k.startsWith('VERCEL_') || k.startsWith('TURBO_') || k === 'VERCEL' || k === 'NX_DAEMON') continue;
  secretLines.push(`${k}=${v}`);
}

if (secretLines.length) {
  const bulkPath = path.join(ROOT, '.wrangler-secrets.bulk');
  fs.mkdirSync(path.dirname(bulkPath), { recursive: true });
  fs.writeFileSync(bulkPath, `${secretLines.join('\n')}\n`, { mode: 0o600 });
  console.log(`→ Subiendo ${secretLines.length} variables a Workers (wrangler secret bulk)…`);
  run('npx', ['wrangler', 'secret', 'bulk', bulkPath], {
    CLOUDFLARE_API_TOKEN: cfToken,
    CLOUDFLARE_ACCOUNT_ID: cfAccount,
  });
  fs.rmSync(bulkPath, { force: true });
} else {
  console.warn('⚠ No hay variables locales; el worker desplegará sin secretos (solo smoke test).');
}

console.log('→ Deploy Workers + Assets…');
run('npx', ['wrangler', 'deploy'], {
  CLOUDFLARE_API_TOKEN: cfToken,
  CLOUDFLARE_ACCOUNT_ID: cfAccount,
});

console.log('\n✓ Deploy enviado. Asigna custom domain www.nuevahabitat.com en Workers → Triggers → Custom Domains.');
console.log('  DNS: CNAME www → el worker (y apex redirect a www).');