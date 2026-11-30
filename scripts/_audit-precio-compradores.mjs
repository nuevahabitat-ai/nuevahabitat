#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!m || process.env[m[1]]) continue;
  process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
}
const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const r = await fetch(
  `${SB}/rest/v1/compradores?activo=eq.true&select=id,nombre,telefono,presupuesto_max,presupuesto_min,notas&order=created_at.desc&limit=500`,
  { headers: hdr },
);
const rows = await r.json();
const sin = rows.filter((c) => !c.presupuesto_max || c.presupuesto_max === 0);
console.log('Activos:', rows.length, 'sin presupuesto_max:', sin.length);
const idealista = sin.filter((c) => /idealista/i.test(c.notas || ''));
const nh = sin.filter((c) => /NH-\d{4}-\d+/i.test(c.notas || ''));
console.log('Sin precio con Idealista en notas:', idealista.length);
console.log('Sin precio con ref NH en notas:', nh.length);
for (const c of sin.slice(0, 15)) {
  const snip = (c.notas || '').replace(/\n/g, ' ').slice(0, 100);
  console.log('-', c.nombre, c.telefono, '|', snip);
}