/**
 * Inserta módulos Sebastián/Daniel (administración alquiler) en landings estáticas.
 * node scripts/patch-alquiler-gestores-equipo.mjs
 */
import fs from 'fs';
import path from 'path';
import { adminAlquilerGestoresSection } from '../lib/alquiler-landings-scope.js';

const ROOT = path.join(import.meta.dirname, '..');
const MARKER_BEGIN = '<!-- BEGIN nh-equipo:admin-alquiler -->';
const CSS_HREF = '<link rel="stylesheet" href="css/eh-equipo.css"/>';

/** @type {{ file: string, scope: 'nacional' | 'barcelona' }[]} */
const TARGETS = [
  { file: 'administracion-alquiler-temporada.html', scope: 'nacional' },
  { file: 'administracion-alquiler-temporada-barcelona.html', scope: 'barcelona' },
  { file: 'administracion-alquiler-temporada-les-corts.html', scope: 'barcelona' },
  { file: 'administracion-alquiler-temporada-eixample.html', scope: 'barcelona' },
  { file: 'administracion-alquiler-temporada-l-hospitalet.html', scope: 'barcelona' },
  { file: 'administracion-alquileres.html', scope: 'barcelona' },
];

function ensureCss(html) {
  if (html.includes('eh-equipo.css')) return html;
  return html.replace(
    '<link rel="stylesheet" href="css/styles.css"/>',
    `<link rel="stylesheet" href="css/styles.css"/>\n  ${CSS_HREF}`
  );
}

function stripOldBlock(html) {
  const re = /<!-- BEGIN nh-equipo:admin-alquiler -->[\s\S]*?<!-- END nh-equipo:admin-alquiler -->\n?/;
  return html.replace(re, '');
}

for (const { file, scope } of TARGETS) {
  const fp = path.join(ROOT, file);
  if (!fs.existsSync(fp)) {
    console.warn('Skip missing', file);
    continue;
  }
  let html = fs.readFileSync(fp, 'utf8');
  html = ensureCss(html);
  html = stripOldBlock(html);
  const block = adminAlquilerGestoresSection({ scope });
  const needle = '<!-- NH_CALL_SEBASTIAN -->';
  if (!html.includes(needle)) {
    console.warn('No NH_CALL_SEBASTIAN in', file);
    continue;
  }
  if (!html.includes(MARKER_BEGIN)) {
    html = html.replace(needle, `${block}\n${needle}`);
  }
  fs.writeFileSync(fp, html, 'utf8');
  console.log('Patched', file, scope);
}