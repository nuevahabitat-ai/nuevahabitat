#!/usr/bin/env node
/** Vercel → .env.production (requiere VERCEL_ACCESS_TOKEN o login previo). */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const token = process.env.VERCEL_ACCESS_TOKEN || process.env.VERCEL_TOKEN;
const args = ['env', 'pull', '.env.production', '--environment=production', '--yes'];
if (token) args.push('--token', token);

const r = spawnSync('npx', ['vercel', ...args], {
  cwd: ROOT,
  stdio: 'inherit',
  env: process.env,
});
process.exit(r.status ?? 1);