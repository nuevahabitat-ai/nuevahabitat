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
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: 'count=exact' };
async function count(q) {
  const r = await fetch(`${SB}/rest/v1/${q}`, { headers: { ...hdr, head: 'true' } });
  return r.headers.get('content-range')?.split('/')[1] ?? '?';
}
console.log('compradores activo=true:', await count('compradores?activo=eq.true&select=id'));
console.log('compradores activo=false:', await count('compradores?activo=eq.false&select=id'));
console.log('particulares activo=true:', await count('particulares?activo=eq.true&select=id'));
console.log('particulares estado=descartado:', await count('particulares?estado=eq.descartado&select=id'));
const r = await fetch(`${SB}/rest/v1/particulares_seguimientos?select=comentario&limit=2000`, { headers: hdr });
const segs = await r.json();
const CLO = /\b(vendid|reservad|arras|no vend|retirad)\b/i;
let n = 0;
const samples = [];
for (const s of segs) {
  if (!CLO.test(s.comentario || '')) continue;
  n++;
  if (samples.length < 3) samples.push((s.comentario || '').slice(0, 120));
}
console.log('seguimientos con palabras cierre (muestra 2000):', n);
samples.forEach((x) => console.log(' ', x.replace(/\n/g, ' ')));