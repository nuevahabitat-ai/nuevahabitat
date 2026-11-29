/**
 * Repara fichas comprador con zona basura / dirección → limpia + re-infiere desde notas/interés.
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { scanCompradoresFichasRotas, zonaSospechosa } from './comprador-fichas-rotas.js';
import { inferCompradorCriterios } from './comprador-infer-criterios.js';

const ZONA_ISSUES = new Set(['zona_basura', 'parece_direccion', 'zona_muy_ancha', 'lista_larga', 'sin_zona']);

const COMP_FULL =
  'id,nombre,telefono,notas,presupuesto_max,presupuesto_min,habitaciones_min,m2_min,banos_min,ascensor,balcon_terraza_indispensable,exterior_indispensable,tipo_inmueble,zona_buscada';

export async function loadCompradorForRepair(id) {
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(id)}&select=${encodeURIComponent(COMP_FULL)}&limit=1`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return rows?.[0] || null;
}

export async function repairCompradorFichaRota(row, opts = {}) {
  const c = await loadCompradorForRepair(row.id);
  if (!c) return { ok: false, error: 'no encontrado' };
  const issues = row.issues || [];
  const needsZonaClean =
    issues.some((i) => ZONA_ISSUES.has(i)) || zonaSospechosa(c.zona_buscada) != null;
  const patch = {};
  if (needsZonaClean) {
    patch.zona_buscada = null;
  }
  if (Object.keys(patch).length && !opts.dryRun) {
    const res = await fetch(`${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(c.id)}`, {
      method: 'PATCH',
      headers: { ...svcHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { ok: false, error: await res.text() };
    Object.assign(c, patch);
  }
  const infer = await inferCompradorCriterios(c, { ...opts, minSignals: opts.minSignals ?? 1 });
  return { ok: true, id: c.id, nombre: c.nombre, zonaCleaned: needsZonaClean, infer };
}

export async function runRepairCompradoresFichasRotas(opts = {}) {
  const scan = await scanCompradoresFichasRotas({ limit: opts.scanLimit ?? 400 });
  const max = Math.min(Number(opts.maxRepair) || 20, 40);
  const targets = (scan.rows || []).filter((r) =>
    (r.issues || []).some((i) => ZONA_ISSUES.has(i) || String(i).startsWith('perfil_incompleto')),
  );
  const stats = {
    scanned: scan.scanned,
    broken: scan.count,
    attempted: 0,
    repaired: 0,
    skipped: 0,
    errors: [],
    details: [],
  };
  for (const row of targets.slice(0, max)) {
    stats.attempted++;
    try {
      const r = await repairCompradorFichaRota(row, opts);
      if (!r.ok) {
        stats.errors.push(`${row.id}: ${r.error}`);
        continue;
      }
      const updated = r.infer?.patch && Object.keys(r.infer.patch).length;
      if (updated || r.zonaCleaned) {
        stats.repaired++;
        stats.details.push({
          id: r.id,
          nombre: r.nombre,
          zonaCleaned: r.zonaCleaned,
          fields: Object.keys(r.infer?.patch || {}),
        });
      } else stats.skipped++;
    } catch (e) {
      stats.errors.push(`${row.id}: ${e.message}`);
    }
  }
  return { ok: true, ...stats };
}