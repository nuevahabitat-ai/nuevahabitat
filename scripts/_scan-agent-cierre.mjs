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
const r = await fetch(`${SB}/rest/v1/compradores?activo=eq.true&select=id,nombre,notas&limit=1000`, { headers: hdr });
const rows = await r.json();
const AGENT_CLOSE = [
  /\bno\s+sigue\s+buscando\b/i,
  /\bya\s+compr[oó]\b/i,
  /\bcomprador\s+cerrad[oa]\b/i,
  /\bcerr(ar|amos|é)\s+(la\s+)?b[uú]squeda\b/i,
  /\bpausar\s+comprador\b/i,
  /\b(inactiv|desactiv)/i,
  /\bcon\s+arras\b/i,
  /\bha\s+hecho\s+arras\b/i,
  /\breserva\s+(hecha|firmada|confirmada)\b/i,
  /\bya\s+tiene\s+piso\b/i,
  /\boperaci[oó]n\s+(cerrada|formalizada)\b/i,
  /\b(seg[uú]imos?\s+)?no\s+buscando\b/i,
];
for (const { re, tag = re.source.slice(0, 30) } of AGENT_CLOSE.map((re) => ({ re }))) {
  const m = rows.filter((x) => re.test(x.notas || ''));
  if (m.length) {
    console.log('---', re, 'count', m.length);
    for (const x of m.slice(0, 5)) {
      const n = x.notas || '';
      const idx = n.search(re);
      console.log(x.nombre, n.slice(Math.max(0, idx - 30), idx + 100).replace(/\s+/g, ' '));
    }
  }
}