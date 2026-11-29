/**
 * node scripts/verify-cliente-caracteristicas.mjs
 */
function inferirDesdeTexto(text) {
  const t = String(text || '');
  const out = {};
  const pres = t.match(/(?:presupuesto|hasta|max\.?|máx\.?)\s*:?\s*([0-9.,\s]+)\s*€?/i);
  if (pres) out.presupuesto = pres[1].replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const zonas = t.match(/zonas?\s*:?\s*([^\n.]+)/i) || t.match(/por\s+([A-Za-zÀ-ÿ\s,·\-]+)/i);
  if (zonas) out.zonas = zonas[1].trim();
  return out;
}

const inf = inferirDesdeTexto('Hola Hasta 300000€ por Clot, sant Martí');
if (!inf.zonas && !inf.presupuesto) throw new Error('infer failed: ' + JSON.stringify(inf));
if (!/Clot/i.test(inf.zonas || '')) throw new Error('zonas: ' + inf.zonas);

console.log('verify-cliente-caracteristicas: OK');