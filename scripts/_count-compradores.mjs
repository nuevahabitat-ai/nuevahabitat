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
  const r = await fetch(`${SB}/rest/v1/compradores?${q}&select=id&limit=1`, { headers: hdr });
  return r.headers.get('content-range');
}
console.log('total', await count(''));
console.log('activos', await count('activo=eq.true'));
console.log('inactivos', await count('activo=eq.false'));
console.log('activos con max', await count('activo=eq.true&presupuesto_max=not.is.null'));
console.log('activos sin max', await count('activo=eq.true&presupuesto_max=is.null'));