#!/usr/bin/env node
/**
 * Vercel → .env.production (production).
 * Token: DEPLOY_TOKEN_VERCEL | VERCEL_ACCESS_TOKEN | VERCEL_TOKEN
 * Login previo: `vercel login` en la misma máquina.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const token =
  process.env.DEPLOY_TOKEN_VERCEL ||
  process.env.VERCEL_ACCESS_TOKEN ||
  process.env.VERCEL_TOKEN;

function runVercel(args, opts = {}) {
  const full = ['vercel', ...args];
  if (token) full.push('--token', token);
  const r = spawnSync('npx', full, {
    cwd: ROOT,
    stdio: opts.stdio ?? 'inherit',
    env: process.env,
  });
  if (r.status !== 0 && !opts.allowFail) process.exit(r.status ?? 1);
  return r;
}

const vercelDir = path.join(ROOT, '.vercel');
if (!fs.existsSync(vercelDir)) {
  console.log('→ vercel link (nuevahabitat / team nuevahabitat)…');
  runVercel(['link', '--yes', '--project', 'nuevahabitat', '--scope', 'nuevahabitat']);
}

console.log('→ vercel env pull .env.production (production)…');
runVercel(['env', 'pull', '.env.production', '--environment=production', '--yes']);

const out = path.join(ROOT, '.env.production');
if (!fs.existsSync(out)) {
  console.error('No se generó .env.production. ¿Token o `vercel login`?');
  process.exit(1);
}
const lines = fs.readFileSync(out, 'utf8').split('\n');
const n = lines.filter((l) => /^[A-Z]/.test(l)).length;
const sensitive = lines.filter((l) => l.includes('[SENSITIVE]')).length;
console.log(`OK: ${n} variables en .env.production`);
if (sensitive) {
  console.warn(
    `⚠ ${sensitive} son Secret en Vercel: el token/link funcionó, pero Vercel no devuelve el valor (solo [SENSITIVE]).`,
  );
  console.warn(
    '  Cópialas desde tu .env.local de siempre, el VPS Captador (/opt/captador/.env) o regrábalas en Cloudflare → Workers → Secrets.',
  );
  process.exitCode = 2;
}