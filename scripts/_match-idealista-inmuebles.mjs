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
const ids = ['112923386','112932462','112922491','112932794','112940926','112928263'];
for (const id of ids) {
  const r = await fetch(
    `${SB}/rest/v1/inmuebles?idealista_id=eq.${id}&select=ref,precio,titulo&limit=5`,
    { headers: hdr },
  );
  const rows = await r.json();
  console.log(id, rows?.length ? rows : 'sin NH');
}