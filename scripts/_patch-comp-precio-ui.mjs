#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let html = fs.readFileSync(file, 'utf8');

const fn = `function compPresupuestoHtml(c){
  if(c.presupuesto_min != null && c.presupuesto_max != null){
  return '<div class="pub-price" title="Rango compraventa inferido"><span style="font-size:.7rem;font-weight:600;color:var(--gold-dim);text-transform:uppercase;letter-spacing:.04em">Precio compraventa</span><br>'+Number(c.presupuesto_min).toLocaleString('es-ES')+' – '+Number(c.presupuesto_max).toLocaleString('es-ES')+' €</div>';
  }
  if(c.presupuesto_max != null){
  return '<div class="pub-price">'+Number(c.presupuesto_max).toLocaleString('es-ES')+' € máx.</div>';
  }
  return '<div class="pub-price" style="opacity:.75;font-size:.85rem">Precio compraventa: <em>sin dato</em></div>';
}
`;

if (!html.includes('function compPresupuestoHtml')) {
  html = html.replace(
    'function compMatchCriteriaText(c){',
    fn + '\nfunction compMatchCriteriaText(c){',
  );
}

const old = "${c.presupuesto_max?`<div class=\"pub-price\">${Number(c.presupuesto_max).toLocaleString('es-ES')} € máx.</div>`:''}";
const neu = "${compPresupuestoHtml(c)}";
if (html.includes(old)) {
  html = html.replace(old, neu);
  fs.writeFileSync(file, html);
  console.log('OK: compPresupuestoHtml aplicado');
} else if (html.includes('compPresupuestoHtml(c)')) {
  console.log('Ya parcheado');
} else {
  console.error('No encontré línea pub-price en renderCompradores');
  process.exit(1);
}