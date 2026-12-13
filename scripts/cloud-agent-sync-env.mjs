#!/usr/bin/env node
/**
 * Cloud Agent: si el Environment tiene secretos inyectados, genera .env.local para scripts CLI.
 * No imprime valores. Idempotente.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const out = path.join(ROOT, '.env.local');

const KEYS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NH_PANEL_API_KEY',
  'NH_CAPTAR_PIN',
];

const pairs = KEYS.filter((k) => process.env[k]?.trim()).map((k) => `${k}=${process.env[k].trim()}`);
if (!pairs.length) process.exit(0);

const header = '# Generado por scripts/cloud-agent-sync-env.mjs (no commitear)\n';
const body = `${pairs.join('\n')}\n`;
if (fs.existsSync(out)) {
  const prev = fs.readFileSync(out, 'utf8');
  if (prev === header + body) process.exit(0);
}
fs.writeFileSync(out, header + body, { mode: 0o600 });
console.log(`cloud-agent-sync-env: ${pairs.length} variable(s) → .env.local`);