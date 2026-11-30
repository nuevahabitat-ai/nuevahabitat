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
  { tag: 'comprado', re: /\b(ya\s+)?(he\s+)?comprad[oa]\b|\bcompr[eé]\s+(el\s+)?piso\b/i },
  { tag: 'encontrado', re: /\bya\s+(he\s+)?encontrad[oa]\b/i },
  { tag: 'arras', re: /\b(arras|señal)\s*(firmad|pagad)|firmamos?\s+arras\b/i },
  { tag: 'reserva', re: /\b(reservad[oa]|reserva\s+firmad|bloquead[oa])\b/i },
  { tag: 'no busca', re: /\b(no\s+sigo|ya\s+no)\s+busc|\bdej[eé]\s+(de\s+)?busc/i },
  { tag: 'desistió', re: /\bdesist(e|ió|ir)\b/i },
  { tag: 'otra opción', re: /\b(me\s+)?he\s+ido\s+(a\s+)?otra\b|\bcompr[eé]\s+con\s+otra\b/i },
  { tag: 'cerrado', re: /\b(operaci[oó]n|compra)\s+(cerrad|formalizad)|escritura\s+(firmad|hech)/i },
  { tag: 'no interesa', re: /\bno\s+me\s+interesa\s+(ya\s+)?(comprar|seguir)/i },
];

const AGENT_BOILERPLATE = /\b(a[uú]n\s+no\s+hay\s+piso|jose\s+trabaj|pedido\s+a\s+jos)/i;

function extractBuyerTexts(notas) {
  const s = String(notas || '');
  const out = [];
  for (const m of s.matchAll(/WhatsApp\s+comprador:\s*«([^»]+)»/gi)) out.push({ src: 'wa_comprador', t: m[1].trim() });
  for (const m of s.matchAll(/respuesta\s+comprador:\s*«([^»]+)»/gi)) out.push({ src: 'respuesta', t: m[1].trim() });
  for (const m of s.matchAll(/WhatsApp\s+respuesta\s+comprador:\s*«([^»]+)»/gi)) out.push({ src: 'wa_resp', t: m[1].trim() });
  for (const chunk of s.split(/(?=\[\d{1,2}\/\d{1,2}\/\d{4})/)) {
    const t = chunk.trim();
    if (!t || AGENT_BOILERPLATE.test(t)) continue;
    if (/whatsapp|llamad|contestad|idealista import/i.test(t) && !/comprador:/i.test(t)) {
      if (/\b(ya\s+no|comprad|arras|reserv|desist|encontrad|cerrad)\b/i.test(t)) out.push({ src: 'nota_linea', t: t.slice(0, 400) });
    }
  }
  return out;
}

const rows = [];
let offset = 0;
while (true) {
  const r = await fetch(
    `${SB}/rest/v1/compradores?activo=eq.true&select=id,nombre,telefono,notas&limit=500&offset=${offset}`,
    { headers: hdr },
  );
  const batch = await r.json();
  rows.push(...batch);
  if (batch.length < 500) break;
  offset += 500;
}

const hits = [];
for (const c of rows) {
  const texts = extractBuyerTexts(c.notas);
  for (const { src, t } of texts) {
    for (const p of CLOSURE) {
      if (p.re.test(t)) {
        hits.push({ id: c.id, nombre: c.nombre, tel: c.telefono, tag: p.tag, src, snip: t.replace(/\s+/g, ' ').slice(0, 100) });
        break;
      }
    }
  }
}
const uniq = new Map();
for (const h of hits) uniq.set(h.id, h);
console.log('Activos', rows.length, '| candidatos pausa', uniq.size);
for (const h of uniq.values()) console.log('-', h.tag, h.nombre, h.tel, `[${h.src}]`, h.snip);