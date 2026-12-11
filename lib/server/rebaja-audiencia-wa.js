/**
 * Rebaja → encolar Alfredo con la misma audiencia que el modal (visitas, Idealista, compatibles).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { findCompradorByTelefono } from './compradores-api.js';
import { listRebajaRecipients } from './inmueble-rebaja-api.js';
import {
  buildRebajaWaText,
  debeExcluirPorAvisos,
  loadInmuebleForMatch,
  loadWaAvisosPorComprador,
} from './inmueble-compatibles-wa-auto.js';
import { dispatchRebajaWaPlanToVps } from './rebaja-compatibles-auto.js';

const DEFAULT_MAX = 50;

function normTel(t) {
  const d = String(t || '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
}

async function loadCompradorMini(id) {
  if (!id) return null;
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(id)}&select=id,nombre,telefono,activo,descartado_at&limit=1`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return null;
  const rows = await res.json();
  return rows?.[0] || null;
}

/**
 * Plan WA rebaja para contactos de la lista del modal (no solo Excelente ≥85).
 * @param {object} params
 */
export async function planRebajaAudienciaWa(params = {}) {
  const inmuebleId = params.inmuebleId || params.inmueble_id;
  if (!inmuebleId) return { ok: false, error: 'inmuebleId requerido' };

  const precioNuevo = Number(params.precioNuevo ?? params.precio_nuevo);
  const precioAnterior = Number(params.precioAnterior ?? params.precio_anterior);
  if (!Number.isFinite(precioNuevo) || precioNuevo <= 0) {
    return { ok: false, error: 'precio_nuevo inválido' };
  }

  const inm = await loadInmuebleForMatch(inmuebleId);
  if (!inm) return { ok: false, error: 'Inmueble no encontrado' };

  let visitantes = Array.isArray(params.visitantes) ? params.visitantes : null;
  if (!visitantes?.length && params.from_modal_filters !== false) {
    const listed = await listRebajaRecipients(inmuebleId, params.matchOpts || {});
    visitantes = listed.visitantes || [];
  }
  if (!visitantes?.length) {
    return { ok: true, modo: 'audiencia_rebaja', count: 0, plan: [], skipped: {}, meta: { reason: 'sin_visitantes' } };
  }

  const maxRecipients = Math.min(Math.max(Number(params.maxRecipients) || DEFAULT_MAX, 1), 50);
  const baseUrl = params.baseUrl || 'https://www.nuevahabitat.com';
  const sent = await loadWaAvisosPorComprador(inm.id);
  const seen = new Set();
  const plan = [];
  const skipped = {
    sin_telefono: 0,
    sin_comprador: 0,
    comprador_inactivo: 0,
    ya_avisado_precio: 0,
    duplicado: 0,
  };

  for (const raw of visitantes) {
    const telefono = String(raw.telefono || '').trim();
    if (!normTel(telefono)) {
      skipped.sin_telefono += 1;
      continue;
    }

    let compradorId = raw.comprador_id ? String(raw.comprador_id) : null;
    if (!compradorId) {
      const found = await findCompradorByTelefono(telefono);
      compradorId = found?.id ? String(found.id) : null;
    }
    if (!compradorId) {
      skipped.sin_comprador += 1;
      continue;
    }

    const dedupe = `c:${compradorId}`;
    if (seen.has(dedupe)) {
      skipped.duplicado += 1;
      continue;
    }
    seen.add(dedupe);

    const cRow = await loadCompradorMini(compradorId);
    if (cRow?.descartado_at || cRow?.activo === false) {
      skipped.comprador_inactivo += 1;
      continue;
    }

    if (debeExcluirPorAvisos(sent.get(compradorId), 'rebaja_compatible', precioNuevo)) {
      skipped.ya_avisado_precio += 1;
      continue;
    }

    const c = {
      id: compradorId,
      nombre: (cRow?.nombre || raw.nombre || '').trim(),
      telefono: cRow?.telefono || telefono,
    };
    const text = buildRebajaWaText(c, inm, precioAnterior, precioNuevo, baseUrl);
    plan.push({
      comprador_id: compradorId,
      nombre: c.nombre,
      telefono: c.telefono,
      score: null,
      label: 'audiencia_rebaja',
      motivo: 'rebaja_compatible',
      text,
      inmueble_id: inm.id,
      inmueble_ref: inm.ref,
      precio: precioNuevo,
    });
  }

  const trimmed = plan.slice(0, maxRecipients);
  return {
    ok: true,
    modo: 'audiencia_rebaja',
    inmueble_id: inm.id,
    ref: inm.ref,
    motivo: 'rebaja_compatible',
    precio: precioNuevo,
    agent: params.agent || 'alfredo',
    count: trimmed.length,
    count_before_cap: plan.length,
    skipped,
    plan: trimmed,
    preview: trimmed.slice(0, 5).map((m) => ({ nombre: m.nombre, telefono: m.telefono?.slice(-4) })),
  };
}

export async function dispatchRebajaAudienciaWa(params = {}) {
  const plan = await planRebajaAudienciaWa(params);
  if (!plan.ok) return plan;
  if (!plan.plan?.length) return { ...plan, dispatch: { ok: true, dispatched: 0 } };

  const precioN = plan.precio;
  const idem =
    precioN > 0 && plan.inmueble_id
      ? `rebaja_dispatch:${plan.inmueble_id}:${Math.round(precioN)}`
      : undefined;

  const dispatch = await dispatchRebajaWaPlanToVps(plan, {
    ...params,
    idempotencyKey: params.idempotencyKey || idem,
    send_policy: {
      min_gap_minutes: Number(params.min_gap_minutes) || 5,
      complete_batch: true,
      source: 'rebaja_modal_audiencia',
    },
  });
  return { ...plan, dispatch };
}