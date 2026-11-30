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
const r = await fetch(`${SB}/rest/v1/compradores?select=id,nombre,activo,notas&limit=1000`, { headers: hdr });
const rows = await r.json();
const pats = ['arras', 'reserva', 'compró', 'compro ', 'ya no busca', 'encontrado', 'desist', 'cerrad', 'firmó', 'firmado', 'Alfredo', 'José', 'Javier', 'WhatsApp comprador'];
for (const pat of pats) {
  const m = rows.filter((x) => (x.notas || '').toLowerCase().includes(pat.toLowerCase()));
  console.log(pat + ':', m.length, 'activos=', m.filter((x) => x.activo !== false).length);
  for (const x of m.slice(0, 1)) {
    const n = x.notas || '';
    const i = n.toLowerCase().indexOf(pat.toLowerCase());
    console.log('  ej:', x.nombre, n.slice(Math.max(0, i - 40), i + 120).replace(/\n/g, ' '));
  }
}
console.log('total rows', rows.length, 'inactivos', rows.filter((x) => x.activo === false).length);