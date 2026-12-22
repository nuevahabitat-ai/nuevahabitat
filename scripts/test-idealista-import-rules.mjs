/**
 * Tests locales: nombre obligatorio, agregación presupuesto, extracción IDs.
 */
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { aggregatePresupuestoFromPrecios } from '../lib/server/comprador-infer-criterios.js';
import { clampPresupuestoPatch } from '../lib/server/comprador-presupuesto-guard.js';
import {
  presupuestoFromCuestionarioAlfredo,
  presupuestoFromPrimerLeadIdealista,
  resolvePresupuestoPrioritario,
  interesRowsFromIdealistaImport,
} from '../lib/server/comprador-presupuesto-prioridad.js';
import { extractIdealistaIdsFromText, idealistaIdsOnInmueble } from '../lib/server/idealista-id.js';

assert.deepEqual(aggregatePresupuestoFromPrecios([270000]), {
  presupuesto_max: 270000,
  presupuesto_min: 220000,
});

assert.deepEqual(aggregatePresupuestoFromPrecios([140000, 270000]), {
  presupuesto_max: 140000,
  presupuesto_min: 90000,
});

const blocked = clampPresupuestoPatch(
  { presupuesto_max: 250000, presupuesto_min: 200000, notas: '' },
  { presupuesto_max: 395000, presupuesto_min: 345000 },
);
assert.equal(blocked.presupuesto_max, undefined);

const lowered = clampPresupuestoPatch(
  { presupuesto_max: 395000, presupuesto_min: 345000, notas: 'busco máximo 300.000 euros' },
  { presupuesto_max: 320000, presupuesto_min: 270000 },
);
assert.equal(lowered.presupuesto_max, 300000);

assert.deepEqual(
  presupuestoFromCuestionarioAlfredo(
    '[1/1/2026] WhatsApp comprador: «busco máximo 300.000 euros»',
    [],
  ),
  { presupuesto_max: 300000, presupuesto_min: 250000, fuente: 'cuestionario_alfredo' },
);

assert.deepEqual(
  presupuestoFromPrimerLeadIdealista(
    '[Idealista import] · Idealista 111 · Piso Olesa · NH-1 · 275.000 € · 1/1/2026\n' +
      '[Idealista import] · Idealista 222 · Otro · 395.000 € · 2/1/2026',
    [],
  ),
  { presupuesto_max: 275000, presupuesto_min: 225000, fuente: 'idealista_primer_lead' },
);

assert.deepEqual(
  resolvePresupuestoPrioritario(
    {},
    interesRowsFromIdealistaImport([
      { precio_consultado: 395000, fecha_contacto: '2026-01-01', descripcion: 'Primero' },
      { precio_consultado: 275000, fecha_contacto: '2026-01-02', descripcion: 'Segundo' },
    ]),
  ),
  { presupuesto_max: 395000, presupuesto_min: 345000, fuente: 'idealista_primer_lead' },
);

assert.deepEqual(
  resolvePresupuestoPrioritario(
    { notas: '[1/1] WhatsApp comprador: busco máximo 320.000 euros' },
    interesRowsFromIdealistaImport([{ precio_consultado: 395000, fecha_contacto: '2026-01-01' }]),
  ),
  { presupuesto_max: 320000, presupuesto_min: 270000, fuente: 'cuestionario_alfredo' },
);

assert.deepEqual(extractIdealistaIdsFromText('113139927', 'Idealista 112923386 en texto'), [
  '113139927',
  '112923386',
]);

assert.deepEqual(idealistaIdsOnInmueble({ idealista_id: '111', idealista_id_2: '222' }), ['111', '222']);

const xls = process.argv[2];
if (xls) {
  const wb = XLSX.readFile(xls);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const conTel = rows.filter((r) => String(r.TELÉFONO || '').replace(/\D/g, '').slice(-9).length === 9);
  const conNombre = conTel.filter((r) => String(r.USUARIO || '').trim());
  console.log(`Excel: ${rows.length} filas, ${conTel.length} con teléfono, ${conNombre.length} importables, ${conTel.length - conNombre.length} sin nombre`);
}

console.log('test-idealista-import-rules: ok');