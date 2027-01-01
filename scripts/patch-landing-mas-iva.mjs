#!/usr/bin/env node
/**
 * Landings: solo precio del servicio + «+ IVA» / «más IVA». Sin importes IVA incluido.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function patchText(s) {
  let t = s;
  t = t.replace(/5\.000\s*€\s*\+\s*IVA\s*\(\s*6\.050\s*€\s*\)/gi, '5.000 € + IVA');
  t = t.replace(/4\.235\s*€\s*(IVA\s*incl\.?)?/gi, '3.500 € + IVA');
  t = t.replace(/7\.260\s*€(\s*IVA\s*incl\.?)?/gi, '6.000 € + IVA');
  t = t.replace(/6\.050\s*€(\s*IVA\s*incl\.?)?/gi, '5.000 € + IVA');
  t = t.replace(/2\.418[,.]79\s*€?/gi, '1.999 € + IVA');
  t = t.replace(/3\.025[,.]?\s*€?/gi, '2.500 € + IVA');
  t = t.replace(/(\d[\d.]*)\s*€\s*\/\s*mes\s*(con\s+)?IVA incluido/gi, '$1 €/mes + IVA');
  t = t.replace(/(\d[\d.]*)\s*€\/mes\s*IVA incluido/gi, '$1 €/mes + IVA');
  t = t.replace(/(\d[\d.]*)\s*€\s*IVA incluido/gi, '$1 € + IVA');
  t = t.replace(/(\d[\d.]*)\s*al mes con IVA incluido/gi, '$1 al mes + IVA');
  t = t.replace(/con IVA incluido/gi, '+ IVA');
  t = t.replace(/IVA incluido/gi, '+ IVA');
  t = t.replace(/IVA incl\./gi, '+ IVA');
  t = t.replace(/<br\s*\/?>\s*\+ IVA\.?\s*<\/h2>/gi, '<br/>+ IVA</h2>');
  t = t.replace(/\+\s*IVA\s*·\s*\+?\s*IVA/gi, '+ IVA');
  t = t.replace(/€\s*\+\s*IVA\s*\+\s*IVA/gi, '€ + IVA');
  t = t.replace(/(\d+)\s*€\s*\+\s*IVA\s*\+\s*IVA/gi, '$1 € + IVA');
  return t;
}

function walkHtml(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkHtml(p, out);
    else if (name.endsWith('.html') && !/^(_tmp|_prod|admin-panel)/.test(name)) out.push(p);
  }
  return out;
}

const extraJs = [
  path.join(root, 'js', 'landings.js'),
  path.join(root, 'js', 'main.js'),
  path.join(root, 'js', 'venta-planes-config.js'),
];

let changed = 0;
for (const file of [...walkHtml(root), ...extraJs.filter((p) => fs.existsSync(p))]) {
  const raw = fs.readFileSync(file, 'utf8');
  const next = patchText(raw);
  if (next !== raw) {
    fs.writeFileSync(file, next, 'utf8');
    changed++;
  }
}

for (const rel of ['lib/pricing.js', 'lib/server/pricing.js']) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  let raw = fs.readFileSync(file, 'utf8');
  raw = raw.replace(
    /ADMIN_ALQUILER_MENSUAL_IVA = `[^`]+`/,
    'ADMIN_ALQUILER_MENSUAL_IVA = `${ADMIN_ALQUILER_MENSUAL_EUR} €/mes + IVA`',
  );
  raw = raw.replace(
    /ADMIN_ALQUILER_TEMPORADA_MENSUAL_IVA = `[^`]+`/,
    'ADMIN_ALQUILER_TEMPORADA_MENSUAL_IVA = `${ADMIN_ALQUILER_TEMPORADA_MENSUAL_EUR} €/mes + IVA`',
  );
  raw = raw.replace(
    /ADMIN_ALQUILER_CONTRATO_ROTACION_IVA = `[^`]+`/,
    'ADMIN_ALQUILER_CONTRATO_ROTACION_IVA = `${ADMIN_ALQUILER_CONTRATO_ROTACION_EUR} € + IVA`',
  );
  raw = raw.replace(
    /ALQUILER_INTEGRAL_LABEL = `[^`]+`/,
    'ALQUILER_INTEGRAL_LABEL = `${ALQUILER_INTEGRAL_EUR} € + IVA · pago único`',
  );
  raw = raw.replace(
    /ALQUILER_INTEGRAL_BADGE = `[^`]+`/,
    'ALQUILER_INTEGRAL_BADGE = `${ALQUILER_INTEGRAL_EUR} € + IVA · pago único`',
  );
  raw = raw.replace(
    /VENTA_HONORARIOS_LABEL = `[^`]+`/,
    'VENTA_HONORARIOS_LABEL = `${VENTA_PLANES.clasico.baseEur.toLocaleString(\'es-ES\')} € + IVA`',
  );
  fs.writeFileSync(file, raw, 'utf8');
  changed++;
}

console.log('Archivos actualizados:', changed);