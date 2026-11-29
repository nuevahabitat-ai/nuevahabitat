/**
 * Rebaja → compatibles excelentes sin WA previo → plan para Alfredo/José (VPS).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { nhMatching } from '../comprador-matching-core.js';
import { ingestCaptadorEvents } from './captador-events-api.js';

const INM_SELECT =
  'id,ref,titulo,precio,precio_anterior,barrio,municipio,habitaciones,banos,m2_utiles,m2_construidos,planta,ascensor,balcon,terraza,m2_terraza,tipo,estado,descripcion,orientacion';
const COMP_SELECT =
  'id,nombre,telefono,email,activo,presupuesto_min,presupuesto_max,tipo_inmueble,habitaciones_min,ascensor,planta_max_sin_ascensor,balcon_terraza_indispensable,m2_min,banos_min,exterior_indispensable,zona_buscada';

function publicInmuebleUrl(inmuebleId, base = 'https://www.nuevahabitat.com') {
  return `${base}/inmueble-detalle?id=${encodeURIComponent(inmuebleId)}`;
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

async function loadInmueble(inmuebleId) {
  const res = await fetch(`${SB_URL}/rest/v1/inmuebles?id=eq.${encodeURIComponent(inmuebleId)}&select=${encodeURIComponent(INM_SELECT)}&limit=1`, {
    headers: svcHeaders(),
  });
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return rows?.[0] || null;
}

async function loadWaSentCompradorIds(inmuebleId) {
  const res = await fetch(
    `${SB_URL}/rest/v1/comprador_inmueble_wa_avisos?inmueble_id=eq.${encodeURIComponent(inmuebleId)}&select=comprador_id&limit=2000`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return new Set();
  const rows = await res.json();
  return new Set((rows || []).map((r) => String(r.comprador_id)));
}

async function loadCompradoresActivos() {
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?activo=eq.true&select=${encodeURIComponent(COMP_SELECT)}&limit=2500`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function planRebajaCompatiblesWa({
  inmuebleId,
  precioAnterior,
  precioNuevo,
  minScore = 85,
  agent = 'alfredo',
  baseUrl = 'https://www.nuevahabitat.com',
}) {
  const inm = await loadInmueble(inmuebleId);
  if (!inm) return { ok: false, error: 'Inmueble no encontrado' };
  const prev = Number(precioAnterior ?? inm.precio_anterior);
  const nuevo = Number(precioNuevo ?? inm.precio);
  if (!prev || !nuevo || nuevo >= prev) return { ok: false, error: 'Sin rebaja válida' };

  const sent = await loadWaSentCompradorIds(inm.id);
  const compradores = await loadCompradoresActivos();
  const inmMatch = { ...inm, estado: inm.estado || 'disponible' };
  const plan = [];

  for (const c of compradores) {
    if (!c.telefono) continue;
    if (sent.has(String(c.id))) continue;
    const scored = nhMatching.scoreCompradorInmueble(c, inmMatch);
    if (!scored.match || scored.score < minScore) continue;
    const text = buildRebajaWaText(c, inm, prev, nuevo, baseUrl);
    plan.push({
      comprador_id: c.id,
      nombre: c.nombre,
      telefono: c.telefono,
      score: scored.score,
      label: scored.label,
      motivo: 'rebaja_compatible',
      text,
      inmueble_id: inm.id,
      inmueble_ref: inm.ref,
      precio_nuevo: nuevo,
    });
  }

  plan.sort((a, b) => b.score - a.score);
  return {
    ok: true,
    inmueble_id: inm.id,
    ref: inm.ref,
    count: plan.length,
    minScore,
    plan,
    agent,
  };
}

export async function dispatchRebajaWaPlanToVps(planResult, opts = {}) {
  if (!planResult?.plan?.length) return { ok: true, dispatched: 0 };
  const agent = planResult.agent || 'alfredo';
  const batchId = `rebaja:${planResult.inmueble_id}:${Date.now()}`;
  const payload = {
    batch_id: batchId,
    motivo: 'rebaja_compatible',
    inmueble_id: planResult.inmueble_id,
    inmueble_ref: planResult.ref,
    messages: planResult.plan.map((m) => ({
      comprador_id: m.comprador_id,
      telefono: m.telefono,
      text: m.text,
      score: m.score,
    })),
    min_score: planResult.minScore,
    respect_wa_limits: true,
  };
  const ev = {
    agent,
    tipo: 'panel_dispatch_wa',
    channel: 'whatsapp',
    entity_type: 'inmueble',
    entity_id: planResult.inmueble_id,
    payload,
    idempotency_key: batchId,
  };
  const ing = await ingestCaptadorEvents([ev]);
  return { ok: ing.ok, dispatched: planResult.plan.length, ingest: ing, batch_id: batchId };
}