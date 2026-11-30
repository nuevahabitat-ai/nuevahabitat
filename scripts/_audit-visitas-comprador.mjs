#!/usr/bin/env node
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
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}` };
try {
  const r = await fetch(`${SB}/rest/v1/visitas?select=estado,comprador_id&limit=5000`, { headers: hdr });
  if (!r.ok) throw new Error(await r.text());
  const rows = await r.json();
  const byEst = new Map();
  for (const v of rows) byEst.set(v.estado || 'null', (byEst.get(v.estado || 'null') || 0) + 1);
  console.log('visitas por estado:', [...byEst.entries()].sort());
  const close = new Set(['cerrado', 'arras', 'reserva', 'escritura', 'cancelado']);
  const ids = [...new Set(rows.filter((v) => close.has((v.estado || '').toLowerCase())).map((v) => v.comprador_id).filter(Boolean))];
  console.log('comprador_id en visitas cierre:', ids.length);
} catch (e) {
  console.log('visitas:', e.message?.slice(0, 120));
}