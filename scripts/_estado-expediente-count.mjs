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
const r = await fetch(`${SB}/rest/v1/compradores?select=estado_expediente,activo`, { headers: hdr });
const rows = await r.json();
const m = new Map();
for (const x of rows) {
  const k = `${x.estado_expediente || 'null'} · activo=${x.activo}`;
  m.set(k, (m.get(k) || 0) + 1);
}
[...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([k, v]) => console.log(v, k));
const cerr = rows.filter((x) => ['arras', 'cerrado'].includes(x.estado_expediente) && x.activo !== false);
console.log('arras/cerrado pero activo=true:', cerr.length);
if (cerr.length) cerr.slice(0, 10).forEach((x) => console.log(' -', x.id, x.estado_expediente));