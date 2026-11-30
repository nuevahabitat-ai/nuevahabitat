#!/usr/bin/env node
/**
 * Rellena caché Idealista vía /api/import-particular y aplica inferencia presupuesto.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['.env.local', '.env']) {
  const p = path.join(root, name);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
}

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) {
  console.error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}` };

const { fetchIdealistaListingSnapshot } = await import('../lib/server/idealista-listing-snapshot.js');
const { inferAllCompradoresCriterios } = await import('../lib/server/comprador-infer-criterios.js');

function plausibleIdealistaId(id) {
  const s = String(id || '').trim();
  if (!/^\d{8,10}$/.test(s)) return false;
  if (/^6\d{8}$/.test(s)) return false;
  return true;
}

const r = await fetch(
  `${SB}/rest/v1/compradores?activo=eq.true&presupuesto_max=is.null&select=id,nombre,notas&limit=500`,
  { headers: hdr },
);
if (!r.ok) {
  console.error('compradores', r.status, await r.text());
  process.exit(1);
}
const compradores = await r.json();
const ids = new Set();
for (const c of compradores) {
  for (const m of String(c.notas || '').matchAll(/\bIdealista\s+(\d{6,})\b/gi)) {
    if (plausibleIdealistaId(m[1])) ids.add(m[1]);
  }
}
console.log('Compradores sin precio:', compradores.length, '| IDs Idealista únicos:', ids.size);

let ok = 0;
let fail = 0;
for (const id of ids) {
  const snap = await fetchIdealistaListingSnapshot(id);
  if (snap?.precio) {
    ok++;
    console.log('  OK', id, snap.precio);
  } else {
    fail++;
    console.log('  --', id, 'sin precio');
  }
  await new Promise((r) => setTimeout(r, 400));
}
console.log('Cache:', { ok, fail });

const stats = await inferAllCompradoresCriterios({ dryRun: false, onlySinPresupuesto: true, limit: 500 });
console.log('Inferencia:', stats);

const r2 = await fetch(
  `${SB}/rest/v1/compradores?activo=eq.true&presupuesto_max=is.null&select=id&limit=1`,
  { headers: { ...hdr, Prefer: 'count=exact' } },
);
console.log('Sin presupuesto_max restantes:', r2.headers.get('content-range'));