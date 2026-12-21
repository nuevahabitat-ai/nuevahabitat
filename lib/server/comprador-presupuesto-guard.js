/**
 * Impide que jobs automáticos suban presupuesto_max (solo rellenar vacío o bajar).
 * Edición manual en panel (Supabase directo) no pasa por aquí.
 */
import {
  parseDeclaradoPresupuestoMaxFromNotas,
  aggregatePresupuestoFromPrecios,
  PRESUPUESTO_MARGEN_INFER,
} from './comprador-infer-criterios.js';

export function declaradoMaxFromComprador(comprador) {
  if (!comprador) return null;
  return parseDeclaradoPresupuestoMaxFromNotas(comprador.notas);
}

/** Ajusta body de PATCH antes de escribir en Supabase. */
export function clampPresupuestoPatch(comprador, patch, opts = {}) {
  if (!patch || !comprador) return patch;
  const out = { ...patch };
  const curMax =
    comprador.presupuesto_max != null && Number(comprador.presupuesto_max) >= 40_000
      ? Number(comprador.presupuesto_max)
      : null;
  const curMin =
    comprador.presupuesto_min != null && Number(comprador.presupuesto_min) >= 40_000
      ? Number(comprador.presupuesto_min)
      : null;
  const declarado = declaradoMaxFromComprador(comprador);

  if (out.presupuesto_max != null) {
    let next = Number(out.presupuesto_max);
    if (!Number.isFinite(next) || next < 40_000) delete out.presupuesto_max;
    else {
      if (declarado != null) next = Math.min(next, declarado);
      if (opts.allowRaisePresupuesto === true) {
        out.presupuesto_max = next;
      } else if (curMax == null) {
        out.presupuesto_max = next;
      } else if (next <= curMax) {
        out.presupuesto_max = next;
      } else {
        delete out.presupuesto_max;
      }
    }
  }

  if (out.presupuesto_min != null) {
    let nextMin = Number(out.presupuesto_min);
    const effMax = out.presupuesto_max ?? curMax;
    if (!Number.isFinite(nextMin) || nextMin < 40_000) delete out.presupuesto_min;
    else if (effMax != null && nextMin > effMax) {
      out.presupuesto_min = Math.max(40_000, effMax - PRESUPUESTO_MARGEN_INFER);
    }
  }

  if (out.presupuesto_max != null && out.presupuesto_min == null && curMin == null) {
    out.presupuesto_min = Math.max(40_000, Number(out.presupuesto_max) - PRESUPUESTO_MARGEN_INFER);
  }
  if (
    out.presupuesto_max == null &&
    out.presupuesto_min != null &&
    curMax != null &&
    Number(out.presupuesto_min) > curMax
  ) {
    delete out.presupuesto_min;
  }
  return out;
}

export function mergePresupuestoAgg(existing, agg, opts = {}) {
  if (!agg) return null;
  if (!existing?.presupuesto_max) return agg;
  const cur = Number(existing.presupuesto_max);
  const next = Number(agg.presupuesto_max);
  if (!Number.isFinite(cur) || !Number.isFinite(next)) return agg;
  if (opts.allowRaisePresupuesto === true || next <= cur) return agg;
  return aggregatePresupuestoFromPrecios([cur]);
}