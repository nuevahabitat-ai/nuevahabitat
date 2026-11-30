#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import XLSX from 'xlsx';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const n of ['.env.local', '.env']) {
  const p = path.join(root, n);
  if (!fs.existsSync(p)) continue;
  for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
}
const xls = process.argv[2] || 'C:/Users/Daniel HDZ/Desktop/estadísticas.xls';
const rows = XLSX.utils.sheet_to_json(XLSX.readFile(xls).Sheets['estadísticas'], { defval: '' });
const ids = [...new Set(rows.map((r) => String(r['REF. IDEALISTA'] || '').trim()).filter(Boolean))];
const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const h = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
const { upsertIdealistaPrecioCache } = await import('../lib/server/idealista-precio-cache.js');

for (const id of ids) {
  const r = await fetch(
    `${SB}/rest/v1/inmuebles?idealista_id=eq.${encodeURIComponent(id)}&select=ref,precio,habitaciones,titulo&limit=1`,
    { headers: h },
  );
  const inm = (await r.json())?.[0];
  if (inm?.precio) {
    await upsertIdealistaPrecioCache({ idealista_id: id, precio: inm.precio, habitaciones: inm.habitaciones, titulo: inm.titulo });
    console.log('NH', id, inm.precio);
  } else {
    console.log('--', id, 'sin NH');
  }
}
console.log('ids', ids.length);