/**
 * Timeline unificado: WhatsApp comprador ↔ piso (cola VPS + registro en panel).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { listCaptadorEvents } from './captador-events-api.js';

const WA_TIPOS = new Set(['panel_dispatch_wa', 'wa_comprador', 'contacto_comprador', 'nota_comprador']);

function clip(s, n = 220) {
  const t = String(s || '').trim();
  if (!t) return '';
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

async function loadWaAvisosSince(since, limit) {
  const params = new URLSearchParams();
  params.set(
    'select',
    'id,created_at,motivo,precio_notificado,inmueble_ref,comprador_id,inmueble_id,compradores(nombre,telefono),inmuebles(ref,titulo,precio,barrio,municipio)',
  );
  params.set('created_at', `gte.${since}`);
  params.set('order', 'created_at.desc');
  params.set('limit', String(Math.min(limit, 200)));
  const res = await fetch(`${SB_URL}/rest/v1/comprador_inmueble_wa_avisos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    if (/does not exist|42P01/i.test(await res.text())) return [];
    throw new Error(await res.text());
  }
  return res.json();
}

function itemsFromCaptadorEvent(e) {
  const out = [];
  const p = e.payload || {};
  const agent = e.agent || 'alfredo';
  const base = {
    source: 'cola',
    agent,
    status: e.status || 'pending',
    created_at: e.created_at,
    event_id: e.id,
    batch_id: p.batch_id || null,
    motivo: p.motivo || e.tipo,
  };

  if (e.tipo === 'panel_dispatch_wa' && Array.isArray(p.messages)) {
    for (let i = 0; i < p.messages.length; i++) {
      const m = p.messages[i];
      out.push({
        ...base,
        id: `${e.id}:m${i}`,
        comprador_id: m.comprador_id || null,
        nombre: m.nombre || null,
        telefono: m.telefono || null,
        inmueble_id: m.inmueble_id || p.inmueble_id || null,
        inmueble_ref: m.inmueble_ref || p.inmueble_ref || null,
        precio: m.precio_notificado ?? p.precio ?? null,
        score: m.score ?? null,
        label: m.label || null,
        texto: clip(m.text, 800),
      });
    }
    if (!out.length && p.inmueble_ref) {
      out.push({
        ...base,
        id: `${e.id}:batch`,
        inmueble_id: p.inmueble_id || null,
        inmueble_ref: p.inmueble_ref,
        precio: p.precio ?? null,
        texto: `Lote ${p.messages?.length || '?'} mensajes · ${p.motivo || 'compatible'}`,
      });
    }
    return out;
  }

  if (!WA_TIPOS.has(e.tipo)) return out;

  out.push({
    ...base,
    id: String(e.id),
    comprador_id: p.comprador_id || e.entity_id || null,
    nombre: p.nombre || p.contacto_nombre || null,
    telefono: p.telefono || null,
    inmueble_ref: p.inmueble_ref || p.ref || null,
    inmueble_id: p.inmueble_id || null,
    precio: p.precio ?? p.precio_notificado ?? null,
    texto: clip(p.text || p.body || p.message || p.comentario, 800),
  });
  return out;
}

function itemFromAviso(row) {
  const c = row.compradores || {};
  const inm = row.inmuebles || {};
  return {
    id: `aviso:${row.id}`,
    source: 'enviado',
    agent: 'alfredo',
    status: 'done',
    created_at: row.created_at,
    comprador_id: row.comprador_id,
    nombre: c.nombre || null,
    telefono: c.telefono || null,
    inmueble_id: row.inmueble_id,
    inmueble_ref: row.inmueble_ref || inm.ref || null,
    precio: row.precio_notificado ?? inm.precio ?? null,
    motivo: row.motivo || 'compatible',
    texto: null,
    ubicacion: [inm.barrio, inm.municipio].filter(Boolean).join(', ') || null,
  };
}

export async function buildBotsWaTimeline(opts = {}) {
  const days = Math.min(Math.max(Number(opts.days) || 7, 1), 30);
  const limit = Math.min(Math.max(Number(opts.limit) || 80, 10), 200);
  const since = opts.since || new Date(Date.now() - days * 86400000).toISOString();

  const [events, avisos] = await Promise.all([
    listCaptadorEvents({ since, limit: 400, tipo: undefined }),
    loadWaAvisosSince(since, limit * 2),
  ]);

  const items = [];
  for (const e of events || []) {
    if (!WA_TIPOS.has(e.tipo) && e.tipo !== 'panel_dispatch_wa') continue;
    items.push(...itemsFromCaptadorEvent(e));
  }
  for (const a of avisos || []) {
    items.push(itemFromAviso(a));
  }

  items.sort((x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime());

  const seen = new Set();
  const deduped = [];
  for (const it of items) {
    const key = `${it.comprador_id || it.telefono || ''}:${it.inmueble_id || it.inmueble_ref || ''}:${it.motivo || ''}:${String(it.created_at).slice(0, 16)}`;
    if (it.source === 'cola' && seen.has(key)) continue;
    seen.add(key);
    deduped.push(it);
    if (deduped.length >= limit) break;
  }

  return { ok: true, since, days, count: deduped.length, items: deduped };
}