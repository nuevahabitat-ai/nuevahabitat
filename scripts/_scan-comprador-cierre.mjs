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

const CLOSURE = [
  /\b(no\s+sigo|ya\s+no)\s+busc/i,
  /\bdej[eé]\s+(de\s+)?busc/i,
  /\bya\s+(no\s+)?(me\s+)?interesa\b/i,
  /\bya\s+(he\s+)?comprad[oa]\b/i,
  /\bya\s+(he\s+)?encontrad[oa]\b/i,
  /\bme\s+he\s+ido\s+(a\s+)?otra/i,
  /\bcompr[eé]\s+con\s+otra/i,
  /\bparo\s+(la\s+)?b[uú]squeda/i,
  /\bdesist(e|ió|ir)/i,
  /\bno\s+busco\s+m[aá]s/i,
  /\bno\s+quiero\s+seguir\s+busc/i,
  /\bcancel(o|ar|amos)\s+(la\s+)?b[uú]squeda/i,
  /\bno\s+me\s+molest/i,
  /\bya\s+tengo\s+(piso|casa|vivienda)\b/i,
  /\boperaci[oó]n\s+cerrad/i,
  /\barras\s+firmad/i,
  /\bno\s+contest/i.*\bno\s+busc/i,
];

function extractBuyerTexts(notas) {
  const s = String(notas || '');
  const out = [];
  for (const m of s.matchAll(/WhatsApp\s+comprador:\s*«([^»]+)»/gi)) out.push(m[1]);
  for (const m of s.matchAll(/respuesta\s+comprador:\s*«([^»]+)»/gi)) out.push(m[1]);
  for (const m of s.matchAll(/comprador\s+dice:\s*«([^»]+)»/gi)) out.push(m[1]);
  const alfredo = s.match(/Alfredo[^.]{0,120}(?:dice que|confirma que|comenta que)\s+([^[\n]{8,200})/gi);
  if (alfredo) for (const x of alfredo) out.push(x);
  return out;
}

const r = await fetch(`${SB}/rest/v1/compradores?activo=eq.true&select=id,nombre,telefono,notas&limit=500`, {
  headers: hdr,
});
const rows = await r.json();
const hits = [];
for (const c of rows) {
  const texts = extractBuyerTexts(c.notas);
  const all = texts.length ? texts : [c.notas || ''];
  let tag = null;
  let snip = '';
  for (const t of all) {
    for (const re of CLOSURE) {
      if (re.test(t)) {
        tag = re.source;
        snip = t.replace(/\s+/g, ' ').slice(0, 120);
        break;
      }
    }
    if (tag) break;
  }
  if (tag) hits.push({ nombre: c.nombre, tel: c.telefono, tag, snip });
}
console.log('Activos:', rows.length, 'Cierre detectado:', hits.length);
for (const h of hits) console.log('-', h.nombre, h.tel, '|', h.snip);