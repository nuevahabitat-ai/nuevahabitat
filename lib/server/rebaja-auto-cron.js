/**
 * Detectar rebajas de cartera y encolar panel_dispatch_wa (Alfredo) sin pulsar en panel.
 */
import { fetchCaptadorEventByIdempotencyKey } from './captador-events-api.js';
import { SB_URL, svcHeaders } from './supabase-server.js';
import { planRebajaCompatiblesWa, dispatchRebajaWaPlanToVps } from './rebaja-compatibles-auto.js';

export const REBAJA_MIN_EUR = 500;

function rebajaIdempotencyKey(inmuebleId, precioNuevo) {
  return `rebaja_dispatch:${inmuebleId}:${Math.round(Number(precioNuevo))}`;
}

/** No reencolar si hay lote pendiente o ya despachado con éxito. */
async function captadorDispatchAlreadyQueued(key) {
  const row = await fetchCaptadorEventByIdempotencyKey(key);
  if (!row) return false;
  const st = String(row.status || 'pending').toLowerCase();
  if (st === 'pending' || st === 'processing') return true;
  if (st === 'done') {
    const p = row.payload || {};
    if (p.dispatch_completed_at || Number(p.vps_dispatch_summary?.enviados) > 0) return true;
    return false;
  }
  return false;
}

function isRebajaActiva(inm) {
  if (inm.cartera_privada) return false;
  if (!['disponible', 'reservado'].includes(inm.estado || 'disponible')) return false;
  const prev = Number(inm.precio_anterior);
  const nuevo = Number(inm.precio);
  if (!Number.isFinite(prev) || !Number.isFinite(nuevo) || nuevo >= prev) return false;
  return prev - nuevo >= REBAJA_MIN_EUR;
}

export async function listInmueblesConRebajaPendiente({ days = 30, limit = 80 } = {}) {
  const sinceMs = Date.now() - days * 86400000;
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?estado=in.(disponible,reservado)&precio_anterior=not.is.null&select=id,ref,titulo,precio,precio_anterior,precio_rebajado_at,estado,cartera_privada,barrio,municipio&order=updated_at.desc&limit=${limit}`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return (rows || []).filter((inm) => {
    if (!isRebajaActiva(inm)) return false;
    const rebAt = inm.precio_rebajado_at ? new Date(inm.precio_rebajado_at).getTime() : sinceMs;
    return rebAt >= sinceMs;
  });
}

export async function dispatchRebajaWaForInmueble(inm, opts = {}) {
  const idem = rebajaIdempotencyKey(inm.id, inm.precio);
  if (!opts.force && (await captadorDispatchAlreadyQueued(idem))) {
    return { ok: true, skipped: 'ya_encolado', idempotency_key: idem };
  }
  const plan = await planRebajaCompatiblesWa({
    inmuebleId: inm.id,
    precioAnterior: inm.precio_anterior,
    precioNuevo: inm.precio,
    minScore: opts.minScore ?? 85,
    strict: opts.strict !== false,
    agent: opts.agent || 'alfredo',
  });
  if (!plan.ok) return { ok: false, error: plan.error, inmueble_id: inm.id };
  if (!plan.plan?.length) {
    return { ok: true, skipped: 'sin_destinatarios', inmueble_id: inm.id, ref: plan.ref };
  }
  if (opts.dryRun) {
    return { ok: true, dryRun: true, count: plan.plan.length, ref: plan.ref, idempotency_key: idem };
  }
  const dispatch = await dispatchRebajaWaPlanToVps(plan, {
    ...opts,
    idempotencyKey: idem,
  });
  return {
    ok: true,
    inmueble_id: inm.id,
    ref: plan.ref,
    count: plan.plan.length,
    idempotency_key: idem,
    dispatch,
  };
}

/** Escanea cartera y encola rebajas no despachadas aún (cron / autopilot). */
export async function runRebajaAutoDispatchCron(opts = {}) {
  const max = Math.min(Number(opts.maxInmuebles) || 5, 15);
  const list = await listInmueblesConRebajaPendiente({
    days: opts.days ?? 21,
    limit: opts.scanLimit ?? 80,
  });
  const stats = { scanned: list.length, dispatched: 0, skipped: 0, empty: 0, errors: [], details: [] };
  for (const inm of list.slice(0, max)) {
    try {
      const r = await dispatchRebajaWaForInmueble(inm, opts);
      if (r.skipped === 'ya_encolado') stats.skipped++;
      else if (r.skipped === 'sin_destinatarios') stats.empty++;
      else if (r.ok && r.count) {
        stats.dispatched++;
        stats.details.push({ ref: inm.ref, count: r.count, key: r.idempotency_key });
      }
    } catch (e) {
      stats.errors.push(`${inm.ref || inm.id}: ${e.message}`);
    }
  }
  return { ok: true, ...stats };
}