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

const patterns = [
  { tag: 'ya no busca', re: /\b(no\s+sigo|ya\s+no)\s+busc/i },
  { tag: 'dejó buscar', re: /\bdej[eé]\s+(de\s+)?busc/i },
  { tag: 'comprado', re: /\bya\s+(he\s+)?comprad[oa]\b/i },
  { tag: 'encontrado', re: /\bya\s+(he\s+)?encontrad[oa]\b/i },
  { tag: 'otra agencia', re: /\bcompr[eé]\s+con\s+otra\b/i },
  { tag: 'cerrado', re: /\b(operaci[oó]n|compra)\s+(cerrad|formalizad)/i },
  { tag: 'desistió', re: /\bdesist(e|ió)\b/i },
  { tag: 'no interesa', re: /\bno\s+me\s+interesa\s+(ya\s+)?(comprar|seguir)/i },
  { tag: 'pausa manual', re: /\b(paused?|pausar\s+cliente)\b/i },
];

const r = await fetch(
  `${SB}/rest/v1/compradores?select=id,nombre,telefono,activo,honorarios_pagado,notas&activo=eq.true&limit=500`,
  { headers: hdr },
);
const rows = await r.json();
const hits = [];
for (const c of rows) {
  const t = String(c.notas || '');
  for (const p of patterns) {
    if (p.re.test(t)) {
      hits.push({ ...p, nombre: c.nombre, telefono: c.telefono, honorarios: c.honorarios_pagado });
      break;
    }
  }
}
const hon = rows.filter((c) => c.honorarios_pagado);
console.log('Activos:', rows.length, '| honorarios pagados:', hon.length, '| posible cierre en notas:', hits.length);
for (const h of hits.slice(0, 40)) {
  console.log(`  [${h.tag}] ${h.nombre} ${h.telefono}${h.honorarios ? ' (honorarios OK)' : ''}`);
}