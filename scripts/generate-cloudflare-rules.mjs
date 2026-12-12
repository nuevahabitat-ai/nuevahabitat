#!/usr/bin/env node
/**
 * Genera _redirects y _headers desde vercel.json (solo reglas simples, sin `has`/`missing`).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

const redirects = [];
for (const r of vercel.redirects || []) {
  if (r.has || r.missing) continue;
  const code = r.permanent === false ? 302 : 301;
  redirects.push(`${r.source} ${r.destination} ${code}`);
}

const headers = [];
for (const block of vercel.headers || []) {
  const lines = [block.source];
  for (const h of block.headers || []) {
    lines.push(`  ${h.key}: ${h.value}`);
  }
  headers.push(lines.join('\n'));
}

fs.writeFileSync(path.join(ROOT, '_redirects'), `${redirects.join('\n')}\n`);
fs.writeFileSync(path.join(ROOT, '_headers'), `${headers.join('\n\n')}\n`);
console.log(`_redirects: ${redirects.length} reglas · _headers: ${vercel.headers?.length || 0} bloques`);