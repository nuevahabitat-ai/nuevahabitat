/**
 * Audita presupuesto_max/min en compradores activos vs fuentes prioritarias.
 *
 * node scripts/audit-presupuesto-compradores.mjs
 * node scripts/audit-presupuesto-compradores.mjs --limit 200 --json
 * node scripts/audit-presupuesto-compradores.mjs --fix   # inferencia + recalc presupuesto
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

function loadEnv() {
  const p = resolve(root, '.env.local');
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split(/\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

loadEnv();

const SB = process.env.SUPABASE_URL;
const KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE ||
  process.env.NH_SUPABASE_SERVICE_KEY;

if (!SB || !KEY) {
  console.error('Falta SUPABASE_URL y service role en .env.local');
  process.exit(1);
}

const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] || 500);
const asJson = process.argv.includes('--json');
const doFix = process.argv.includes('--fix');

const { resolvePresupuestoPrioritario, describePresupuestoFuentes } = await import(
  '../lib/server/comprador-presupuesto-prioridad.js'
);
const { inferCompradorCriterios } = await import('../lib/server/comprador-infer-criterios.js');

const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
};

async function fetchInteres(compradorId) {
  const q = `${SB}/rest/v1/comprador_inmueble_interes?comprador_id=eq.${encodeURIComponent(compradorId)}&select=descripcion,mensaje,precio_consultado,created_at,fecha_contacto&order=created_at.asc&limit=50`;
  const res = await fetch(q, { headers });
  if (res.status === 404) return [];
  if (!res.ok) return [];
  return res.json();
}

const select =
  'id,nombre,telefono,presupuesto_max,presupuesto_min,notas,activo,descartado_at,updated_at';
const res = await fetch(
  `${SB}/rest/v1/compradores?activo=eq.true&descartado_at=is.null&select=${select}&order=updated_at.desc&limit=${limit}`,
  { headers },
);
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
const rows = await res.json();

const issues = [];
let ok = 0;
let sinFuente = 0;

for (const c of rows) {
  const interes = await fetchInteres(c.id);
  const esperado = resolvePresupuestoPrioritario(c, interes);
  const fuentes = describePresupuestoFuentes(c, interes);
  const curMax = c.presupuesto_max != null ? Math.round(Number(c.presupuesto_max)) : null;
  const curMin = c.presupuesto_min != null ? Math.round(Number(c.presupuesto_min)) : null;

  if (!esperado) {
    if (curMax != null) {
      issues.push({
        id: c.id,
        nombre: c.nombre,
        tipo: 'sin_fuente_pero_tiene_max',
        curMax,
        curMin,
        fuentes,
      });
    } else sinFuente++;
    continue;
  }

  const expMax = esperado.presupuesto_max;
  const expMin = esperado.presupuesto_min;
  const maxOk = curMax == null || curMax === expMax || (curMax <= expMax && curMax >= expMin - 1);
  const minOk =
    curMin == null || curMin === expMin || (curMin >= expMin - 1 && curMin <= expMax);

  if (maxOk && minOk && curMax != null) {
    ok++;
    continue;
  }

  issues.push({
    id: c.id,
    nombre: c.nombre,
    tipo: curMax == null ? 'falta_presupuesto' : 'desalineado',
    curMax,
    curMin,
    esperado_max: expMax,
    esperado_min: expMin,
    fuente: esperado.fuente,
    fuentes,
  });

  if (doFix) {
    await inferCompradorCriterios(c, {
      recalcPresupuesto: true,
      minSignals: 0,
    });
  }
}

const summary = {
  revisados: rows.length,
  ok,
  sin_fuente: sinFuente,
  incidencias: issues.length,
  fixed: doFix ? issues.length : 0,
};

if (asJson) {
  console.log(JSON.stringify({ summary, issues: issues.slice(0, 100) }, null, 2));
} else {
  console.log('Auditoría presupuesto compraventa');
  console.log(`  Revisados: ${summary.revisados}`);
  console.log(`  Coherentes con fuente prioritaria: ${summary.ok}`);
  console.log(`  Sin fuente fiable (sin max en ficha): ${summary.sin_fuente}`);
  console.log(`  Incidencias: ${summary.incidencias}`);
  if (issues.length) {
    console.log('\nPrimeras incidencias:');
    for (const i of issues.slice(0, 25)) {
      console.log(
        `  · ${i.nombre} (${i.id}) [${i.tipo}] ficha ${i.curMax ?? '—'}–${i.curMin ?? '—'} → esperado ${i.esperado_max ?? '?'} (${i.fuente || 'n/a'})`,
      );
    }
    if (!doFix) {
      console.log('\nCorregir con: node scripts/audit-presupuesto-compradores.mjs --fix');
      console.log('O masivo: node scripts/sync-infer-compradores.mjs --recalc-presupuesto');
    }
  }
}

process.exit(issues.length && !doFix ? 2 : 0);