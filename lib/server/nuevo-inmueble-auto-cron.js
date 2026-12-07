/**
 * Pisos nuevos en cartera → panel_dispatch_wa (Excelente) sin pulsar en panel.
 */
import { fetchCaptadorEventByIdempotencyKey } from './captador-events-api.js';
import { SB_URL, svcHeaders } from './supabase-server.js';
import { planNuevoInmuebleCompatiblesWa, dispatchWaPlanToVps } from './inmueble-compatibles-wa-auto.js';

export function nuevoInmuebleIdempotencyKey(inmuebleId) {
  return `nuevo_dispatch:${inmuebleId}`;
}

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

function isPublicable(inm) {
  if (inm.cartera_privada) return false;
  const estado = inm.estado || 'disponible';
  return estado === 'disponible';
}

export async function listInmueblesNuevosSinDispatch({ days = 21, limit = 80 } = {}) {
  const sinceMs = Date.now() - days * 86400000;
  const sinceIso = new Date(sinceMs).toISOString();
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?estado=eq.disponible&cartera_privada=eq.false&or=(created_at.gte.${encodeURIComponent(sinceIso)},updated_at.gte.${encodeURIComponent(sinceIso)})&select=id,ref,titulo,precio,estado,cartera_privada,created_at,updated_at&order=updated_at.desc&limit=${limit}`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return (rows || []).filter((inm) => {
    if (!isPublicable(inm)) return false;
    const t = Math.max(
      new Date(inm.created_at || 0).getTime(),
      new Date(inm.updated_at || 0).getTime(),
    );
    return t >= sinceMs;
  });
}

export async function dispatchNuevoInmuebleWa(inm, opts = {}) {
  const idem = nuevoInmuebleIdempotencyKey(inm.id);
  if (!opts.force && (await captadorDispatchAlreadyQueued(idem))) {
    return { ok: true, skipped: 'ya_encolado', idempotency_key: idem };
  }
  const plan = await planNuevoInmuebleCompatiblesWa({
    inmuebleId: inm.id,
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
  const dispatch = await dispatchWaPlanToVps(plan, { ...opts, idempotencyKey: idem });
  return {
    ok: true,
    inmueble_id: inm.id,
    ref: plan.ref,
    count: plan.plan.length,
    idempotency_key: idem,
    dispatch,
  };
}

export async function runNuevoInmuebleAutoDispatchCron(opts = {}) {
  const max = Math.min(Number(opts.maxInmuebles) || 4, 12);
  const list = await listInmueblesNuevosSinDispatch({
    days: opts.days ?? 21,
    limit: opts.scanLimit ?? 60,
  });
  const stats = { scanned: list.length, dispatched: 0, skipped: 0, empty: 0, errors: [], details: [] };
  for (const inm of list.slice(0, max)) {
    try {
      const r = await dispatchNuevoInmuebleWa(inm, opts);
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