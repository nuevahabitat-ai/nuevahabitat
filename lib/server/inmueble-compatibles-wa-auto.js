/**
 * Cruce estricto comprador ↔ inmueble → plan WA comercial (Alfredo VPS).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { nhMatching } from '../comprador-matching-core.js';
import { ingestOrRequeuePanelDispatchWa } from './captador-events-api.js';

const INM_SELECT =
  'id,ref,titulo,precio,precio_anterior,barrio,municipio,habitaciones,banos,m2_utiles,m2_construidos,planta,ascensor,balcon,terraza,m2_terraza,tipo,estado,descripcion,orientacion';
const COMP_SELECT =
  'id,nombre,telefono,email,activo,descartado_at,presupuesto_min,presupuesto_max,tipo_inmueble,habitaciones_min,ascensor,planta_max_sin_ascensor,balcon_terraza_indispensable,m2_min,banos_min,exterior_indispensable,zona_buscada';

/** Misma regla que panel: solo Excelente (≥85 y criterios duros en matching). */
export const STRICT_WA_MATCH = {
  minScore: 85,
  requireLabel: 'Excelente',
  maxRecipients: 25,
};

export function publicInmuebleUrl(inmuebleId, base = 'https://www.nuevahabitat.com') {
  return `${base}/inmueble-detalle?id=${encodeURIComponent(inmuebleId)}`;
}

export function passesStrictWaMatch(scored, opts = {}) {
  const min = Number(opts.minScore ?? STRICT_WA_MATCH.minScore);
  const requireLabel = opts.requireLabel ?? STRICT_WA_MATCH.requireLabel;
  if (!scored?.match || scored.score < min) return false;
  if (requireLabel && scored.label !== requireLabel) return false;
  return true;
}

export function buildNuevoInmuebleWaText(c, inm, baseUrl) {
  const nombre = (c.nombre || '').trim().split(/\s+/)[0] || '';
  const saludo = nombre ? `Hola ${nombre},` : 'Hola,';
  const loc = [inm.barrio, inm.municipio].filter(Boolean).join(', ');
  const url = publicInmuebleUrl(inm.id, baseUrl);
  const precio = inm.precio != null ? `${Number(inm.precio).toLocaleString('es-ES')} €` : '';
  const hab = inm.habitaciones ? `${inm.habitaciones} hab.` : '';
  const m2 = inm.m2_utiles || inm.m2_construidos ? `${Number(inm.m2_utiles || inm.m2_construidos)} m²` : '';
  const det = [hab, m2, precio].filter(Boolean).join(' · ');
  return `${saludo} soy de NuevaHabitat.

Acabamos de **publicar un piso** que encaja muy bien con lo que nos comentaste:
${inm.titulo || inm.ref || 'Inmueble'}${loc ? ` · ${loc}` : ''}
${det ? `${det}\n` : ''}
${url}

Si te encaja, podemos concertar visita esta semana. ¿Te envío más detalle?`.trim();
}

export function buildRebajaWaText(c, inm, precioAnterior, precioNuevo, baseUrl) {
  const nombre = (c.nombre || '').trim().split(/\s+/)[0] || '';
  const saludo = nombre ? `Hola ${nombre},` : 'Hola,';
  const ahorro = precioAnterior - precioNuevo;
  const loc = [inm.barrio, inm.municipio].filter(Boolean).join(', ');
  const url = publicInmuebleUrl(inm.id, baseUrl);
  return `${saludo} soy de NuevaHabitat.

Un piso que encaja con tu búsqueda acaba de **bajar de precio**:
${inm.titulo || inm.ref || 'Inmueble'}${loc ? ` · ${loc}` : ''}

Antes: ${Number(precioAnterior).toLocaleString('es-ES')} €
Ahora: ${Number(precioNuevo).toLocaleString('es-ES')} € (ahorro ${Number(ahorro).toLocaleString('es-ES')} €)

${url}

¿Te interesa visitarlo?`.trim();
}

export async function loadInmuebleForMatch(inmuebleId) {
  const res = await fetch(`${SB_URL}/rest/v1/inmuebles?id=eq.${encodeURIComponent(inmuebleId)}&select=${encodeURIComponent(INM_SELECT)}&limit=1`, {
    headers: svcHeaders(),
  });
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return rows?.[0] || null;
}

/**
 * Avisos ya registrados para un inmueble: comprador → precios notificados.
 * `sinPrecio` = tiene avisos pero sin precio (los antiguos no lo guardaban).
 */
export async function loadWaAvisosPorComprador(inmuebleId) {
  const res = await fetch(
    `${SB_URL}/rest/v1/comprador_inmueble_wa_avisos?inmueble_id=eq.${encodeURIComponent(inmuebleId)}&select=comprador_id,motivo,precio_notificado&limit=2000`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return new Map();
  const rows = await res.json();
  const map = new Map();
  for (const r of rows || []) {
    const key = String(r.comprador_id);
    const prev = map.get(key) ?? { precios: [], sinPrecio: false };
    const p = r.precio_notificado == null ? null : Number(r.precio_notificado);
    if (p == null) prev.sinPrecio = true;
    else prev.precios.push(p);
    map.set(key, prev);
  }
  return map;
}

/**
 * ¿Hay que excluir a este comprador del plan?
 *
 * · En un aviso NUEVO de piso, cualquier aviso previo de ese inmueble
 *   bloquea (no se repite el mismo piso).
 * · En una REBAJA solo bloquea quien YA CONOCE un precio igual o más bajo:
 *   una rebaja más barata es información nueva y sí se manda (es lo que
 *   permite el índice único de NH: comprador, inmueble, motivo, precio).
 *   Los avisos antiguos sin precio no bloquean una rebaja: no hay forma de
 *   saber si ya le dijimos el precio nuevo.
 */
export function debeExcluirPorAvisos(avisos, motivo, precioNotificado) {
  if (!avisos || !avisos.precios.length && !avisos.sinPrecio) return false;
  if (motivo !== 'rebaja_compatible') return true;
  if (precioNotificado == null) return true;
  for (const p of avisos.precios) {
    if (p <= precioNotificado) return true; // ya se le avisó a ese precio o mejor
  }
  return false;
}

async function loadCompradoresActivos() {
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?activo=eq.true&descartado_at=is.null&select=${encodeURIComponent(COMP_SELECT)}&limit=2500`,
    { headers: svcHeaders() },
  );
  if (!res.ok) {
    const res2 = await fetch(
      `${SB_URL}/rest/v1/compradores?activo=eq.true&select=${encodeURIComponent(COMP_SELECT)}&limit=2500`,
      { headers: svcHeaders() },
    );
    if (!res2.ok) throw new Error(await res2.text());
    return res2.json();
  }
  return res.json();
}

/**
 * @param {object} params
 * @param {string} params.inmuebleId
 * @param {'nuevo_inmueble'|'rebaja_compatible'} params.motivo
 * @param {function} params.buildText (c, inm) => string
 * @param {boolean} [params.strict]
 */
export async function planInmuebleCompatiblesWa({
  inmuebleId,
  motivo,
  buildText,
  minScore = STRICT_WA_MATCH.minScore,
  requireLabel = STRICT_WA_MATCH.requireLabel,
  strict = true,
  maxRecipients = STRICT_WA_MATCH.maxRecipients,
  agent = 'alfredo',
  baseUrl = 'https://www.nuevahabitat.com',
  /** Precio NOTIFICADO en este envío (rebaja: el nuevo). */
  precioNotificado,
}) {
  const inm = await loadInmuebleForMatch(inmuebleId);
  if (!inm) return { ok: false, error: 'Inmueble no encontrado' };
  const estado = inm.estado || 'disponible';
  if (!['disponible', 'reservado'].includes(estado)) {
    return { ok: false, error: 'Inmueble no publicable (estado ' + estado + ')' };
  }

  /**
   * El precio que se NOTIFICA es imprescindible: sin él, el VPS no puede
   * distinguir una REBAJA más barata (que sí se manda) de un aviso repetido
   * (que no), y el aviso que se guarda en NH queda sin precio.
   */
  const precio = precioNotificado ?? inm.precio ?? null;

  const sent = await loadWaAvisosPorComprador(inm.id);
  const compradores = await loadCompradoresActivos();
  const inmMatch = { ...inm, estado: 'disponible' };
  const plan = [];
  const matchOpts = strict ? { minScore, requireLabel } : { minScore, requireLabel: null };

  for (const c of compradores) {
    if (!c.telefono || String(c.telefono).replace(/\D/g, '').length < 9) continue;
    if (debeExcluirPorAvisos(sent.get(String(c.id)), motivo, precio)) continue;
    const scored = nhMatching.scoreCompradorInmueble(c, inmMatch);
    const ok = strict ? passesStrictWaMatch(scored, matchOpts) : scored.match && scored.score >= minScore;
    if (!ok) continue;
    const text = buildText(c, inm, baseUrl);
    plan.push({
      comprador_id: c.id,
      nombre: c.nombre,
      telefono: c.telefono,
      score: scored.score,
      label: scored.label,
      reasons: scored.reasons,
      motivo,
      text,
      inmueble_id: inm.id,
      inmueble_ref: inm.ref,
      precio,
    });
  }

  plan.sort((a, b) => b.score - a.score);
  const trimmed = plan.slice(0, Math.max(1, Math.min(maxRecipients, 50)));

  return {
    ok: true,
    inmueble_id: inm.id,
    ref: inm.ref,
    motivo,
    precio,
    count: trimmed.length,
    count_before_cap: plan.length,
    minScore,
    requireLabel: strict ? requireLabel : null,
    strict,
    plan: trimmed,
    agent,
    preview: trimmed.slice(0, 3).map((m) => ({ nombre: m.nombre, score: m.score, label: m.label })),
  };
}

export async function dispatchWaPlanToVps(planResult, opts = {}) {
  if (!planResult?.plan?.length) return { ok: true, dispatched: 0 };
  const agent = planResult.agent || opts.agent || 'alfredo';
  const motivo = planResult.motivo || opts.motivo || 'compatible';
  const prefix = motivo === 'rebaja_compatible' ? 'rebaja' : 'nuevo';
  /** Precio notificado (rebaja: el nuevo). Viaja para que el VPS dedupe bien. */
  const precio =
    planResult.precio ?? planResult.plan.find((m) => m.precio != null)?.precio ?? null;
  const stableRebajaId =
    motivo === 'rebaja_compatible' && precio != null
      ? `rebaja_dispatch:${planResult.inmueble_id}:${Math.round(Number(precio))}`
      : null;
  const stableNuevoId =
    motivo === 'nuevo_inmueble' ? `nuevo_dispatch:${planResult.inmueble_id}` : null;
  const batchId =
    opts.idempotencyKey || stableRebajaId || stableNuevoId || `${prefix}:${planResult.inmueble_id}:${Date.now()}`;
  const payload = {
    batch_id: batchId,
    motivo,
    inmueble_id: planResult.inmueble_id,
    inmueble_ref: planResult.ref,
    precio,
    messages: planResult.plan.map((m) => ({
      comprador_id: m.comprador_id,
      telefono: m.telefono,
      text: m.text,
      score: m.score,
      label: m.label,
      inmueble_id: m.inmueble_id ?? planResult.inmueble_id ?? null,
      inmueble_ref: m.inmueble_ref ?? planResult.ref ?? null,
      precio_notificado: m.precio ?? precio,
    })),
    min_score: planResult.minScore,
    require_label: planResult.requireLabel,
    strict_match: planResult.strict !== false,
    respect_wa_limits: true,
    max_recipients: planResult.plan.length,
    ...(opts.send_policy && typeof opts.send_policy === 'object' ? { send_policy: opts.send_policy } : {}),
  };
  const ev = {
    agent,
    tipo: 'panel_dispatch_wa',
    channel: 'whatsapp',
    entity_type: 'inmueble',
    entity_id: planResult.inmueble_id,
    prioridad: 3,
    payload,
    idempotency_key: batchId,
  };
  const ing = await ingestOrRequeuePanelDispatchWa(ev);
  return {
    ok: ing.ok,
    dispatched: planResult.plan.length,
    ingest: ing.ingest ?? ing,
    batch_id: ing.batch_id || batchId,
    action: ing.action || (ing.inserted ? 'inserted' : undefined),
    requeued: ing.action === 'requeued',
    previous_status: ing.previous_status,
    event_id: ing.event_id,
    duplicated: ing.duplicated,
    patch_error: ing.patch,
  };
}

export async function planNuevoInmuebleCompatiblesWa(params = {}) {
  return planInmuebleCompatiblesWa({
    ...params,
    motivo: 'nuevo_inmueble',
    buildText: (c, inm, baseUrl) => buildNuevoInmuebleWaText(c, inm, baseUrl ?? params.baseUrl),
    strict: params.strict !== false,
  });
}

export async function planRebajaCompatiblesWaFromCore(params = {}) {
  const inm = await loadInmuebleForMatch(params.inmuebleId);
  if (!inm) return { ok: false, error: 'Inmueble no encontrado' };
  const prev = Number(params.precioAnterior ?? inm.precio_anterior);
  const nuevo = Number(params.precioNuevo ?? inm.precio);
  if (!prev || !nuevo || nuevo >= prev) return { ok: false, error: 'Sin rebaja válida' };
  return planInmuebleCompatiblesWa({
    ...params,
    motivo: 'rebaja_compatible',
    /** El precio NOTIFICADO es el nuevo (el de la rebaja). */
    precioNotificado: nuevo,
    buildText: (c, inm2, baseUrl) =>
      buildRebajaWaText(c, inm2, prev, nuevo, baseUrl ?? params.baseUrl),
    strict: params.strict !== false,
  });
}