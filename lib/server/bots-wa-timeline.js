/**
 * Timeline unificado: WhatsApp por bot (cola VPS + confirmaciones + avisos panel).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { listCaptadorEvents } from './captador-events-api.js';
import {
  buildNuevoInmuebleWaText,
  buildRebajaWaText,
} from './inmueble-compatibles-wa-auto.js';

const WA_TIPOS = new Set([
  'panel_dispatch_wa',
  'wa_comprador',
  'wa_propietario',
  'contacto_comprador',
  'seguimiento_particular',
  'nota_comprador',
]);

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

function clip(s, n = 220) {
  const t = String(s || '').trim();
  if (!t) return '';
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function extractUrls(text) {
  const m = String(text || '').match(URL_RE);
  return m ? [...new Set(m)] : [];
}

function inferClienteTipo(e, p, m) {
  if (
    m?.particular_id ||
    p.particular_id ||
    e.entity_type === 'particular' ||
    /propietario|particular|seguimiento_particular|wa_propietario|kelify/i.test(e.tipo || '')
  ) {
    return 'particular';
  }
  if (
    m?.comprador_id ||
    p.comprador_id ||
    e.entity_type === 'comprador' ||
    /comprador|wa_comprador/i.test(e.tipo || '')
  ) {
    return 'comprador';
  }
  return 'comprador';
}

function inferCategoria(e, p, m) {
  const motivo = String(m?.motivo || p.motivo || '').toLowerCase();
  const tipo = e.tipo || '';

  if (tipo === 'wa_propietario') {
    return p.kind === 'followup' ? 'seguimiento' : 'primer_contacto';
  }
  if (tipo === 'seguimiento_particular' && /whatsapp/i.test(p.comentario || '')) return 'seguimiento';
  if (/primer|primer_contacto|nuevo_listing|captacion/.test(motivo)) return 'primer_contacto';
  if (motivo === 'nuevo_inmueble') return 'piso_nuevo';
  if (/rebaja/.test(motivo)) return 'rebaja';
  if (/compatible|piso|listing|excelente/.test(motivo) || p.wa_kind === 'listing') return 'piso_comercial';
  if (
    /seguimiento|alarma|followup|recordatorio/.test(motivo) ||
    tipo === 'seguimiento_particular' ||
    p.wa_kind === 'buyer' ||
    p.wa_kind === 'followup'
  ) {
    return 'seguimiento';
  }
  if (tipo === 'contacto_comprador') return 'seguimiento';
  if (tipo === 'wa_comprador' && p.inmueble_ref) return 'piso_comercial';
  return 'otro';
}

function categoriaLabel(cat) {
  const m = {
    piso_comercial: 'Piso · compatible',
    piso_nuevo: 'Piso · nuevo',
    rebaja: 'Rebaja',
    seguimiento: 'Seguimiento',
    primer_contacto: 'Primer contacto',
    otro: 'WhatsApp',
  };
  return m[cat] || cat || 'WhatsApp';
}

/** Texto WA dentro de comentarios de particulares_seguimientos (VPS). */
export function extractWaFromComentario(comentario) {
  const s = String(comentario || '').trim();
  if (!s) return '';
  const quoted =
    s.match(/WhatsApp[^:]*:\s*[«"](.+?)[»"]/is) ||
    s.match(/WhatsApp[^:]*:\s*[«"](.+)$/is) ||
    s.match(/:\s*[«"](.+?)[»"]/is);
  if (quoted?.[1]) return quoted[1].trim();
  if (/whatsapp/i.test(s) && s.length > 40) return s;
  return '';
}

function pickText(p, m, e) {
  const fromComentario = extractWaFromComentario(p.comentario);
  if (fromComentario) return clip(fromComentario, 4000);

  const raw =
    m?.text ||
    m?.body ||
    m?.message ||
    p.text ||
    p.body ||
    p.message ||
    p.mensaje ||
    p.wa_text ||
    '';
  if (raw) return clip(raw, 4000);
  if (e.tipo === 'contacto_comprador' && p.nota) return clip(p.nota, 4000);
  if (e.tipo === 'wa_propietario' && (p.kind || p.zona)) {
    const kind =
      p.kind === 'first_contact' ? 'Primer contacto' : p.kind === 'followup' ? 'Seguimiento' : p.kind || 'WhatsApp';
    return clip([kind, p.zona, p.ref || p.url].filter(Boolean).join(' · '), 800);
  }
  return '';
}

function eventIsRelevant(e) {
  if (e.tipo === 'panel_dispatch_wa') return true;
  if (e.channel === 'whatsapp') return true;
  if (WA_TIPOS.has(e.tipo)) return true;
  if (e.tipo === 'nota_comprador' && /whatsapp/i.test(JSON.stringify(e.payload || {}))) return true;
  return false;
}

async function loadWaAvisosSince(since, limit) {
  const params = new URLSearchParams();
  params.set(
    'select',
    'id,created_at,motivo,precio_notificado,inmueble_ref,comprador_id,inmueble_id,compradores(nombre,telefono),inmuebles(id,ref,titulo,precio,precio_anterior,barrio,municipio,habitaciones,m2_utiles,m2_construidos)',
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

async function loadParticularNames(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return {};
  const params = new URLSearchParams();
  params.set('select', 'id,contacto_nombre,titulo,telefono,barrio,municipio');
  params.set('id', `in.(${uniq.join(',')})`);
  const res = await fetch(`${SB_URL}/rest/v1/particulares?${params}`, { headers: svcHeaders() });
  if (!res.ok) return {};
  const rows = await res.json();
  const map = {};
  for (const r of rows || []) {
    map[r.id] = r;
  }
  return map;
}

function enrichItem(base, extra = {}) {
  const texto = extra.texto ?? base.texto ?? '';
  const urls = extractUrls(texto);
  return {
    ...base,
    ...extra,
    texto,
    urls,
    categoria_label: categoriaLabel(extra.categoria ?? base.categoria),
  };
}

function itemsFromCaptadorEvent(e, particularesMap = {}) {
  const out = [];
  const p = e.payload || {};
  const agent = e.agent || 'alfredo';
  const baseStatus = e.status || 'pending';

  if (e.tipo === 'panel_dispatch_wa' && Array.isArray(p.messages)) {
    for (let i = 0; i < p.messages.length; i++) {
      const m = p.messages[i];
      const cliente_tipo = inferClienteTipo(e, p, m);
      const particular_id = m.particular_id || (cliente_tipo === 'particular' ? e.entity_id : null);
      const partRow = particular_id ? particularesMap[particular_id] : null;
      const categoria = inferCategoria(e, p, m);
      const nombre =
        m.nombre ||
        m.contacto_nombre ||
        partRow?.contacto_nombre ||
        partRow?.titulo ||
        p.nombre ||
        null;
      out.push(
        enrichItem(
          {
            source: 'cola',
            agent,
            status: baseStatus,
            created_at: e.created_at,
            event_id: e.id,
            batch_id: p.batch_id || null,
            motivo: m.motivo || p.motivo || e.tipo,
            cliente_tipo,
            categoria,
            particular_id: particular_id || null,
            comprador_id: m.comprador_id || (cliente_tipo === 'comprador' ? e.entity_id : null),
            nombre,
            telefono: m.telefono || partRow?.telefono || null,
            inmueble_id: m.inmueble_id || p.inmueble_id || null,
            inmueble_ref: m.inmueble_ref || p.inmueble_ref || null,
            precio: m.precio_notificado ?? p.precio ?? null,
            score: m.score ?? null,
            label: m.label || null,
            tipo_evento: e.tipo,
            channel: e.channel || 'whatsapp',
          },
          { id: `${e.id}:m${i}`, texto: pickText(p, m, e) },
        ),
      );
    }
    if (!out.length && (p.inmueble_ref || p.batch_id)) {
      out.push(
        enrichItem(
          {
            source: 'cola',
            agent,
            status: baseStatus,
            created_at: e.created_at,
            event_id: e.id,
            batch_id: p.batch_id || null,
            motivo: p.motivo || e.tipo,
            cliente_tipo: inferClienteTipo(e, p, null),
            categoria: inferCategoria(e, p, null),
            inmueble_id: p.inmueble_id || null,
            inmueble_ref: p.inmueble_ref,
            precio: p.precio ?? null,
            tipo_evento: e.tipo,
            channel: e.channel || 'whatsapp',
          },
          {
            id: `${e.id}:batch`,
            texto: `Lote · ${p.messages?.length || '?'} mensaje(s) · ${p.motivo || 'compatible'}`,
          },
        ),
      );
    }
    return out;
  }

  if (!eventIsRelevant(e)) return out;

  const cliente_tipo = inferClienteTipo(e, p, null);
  const particular_id =
    p.particular_id || (cliente_tipo === 'particular' && e.entity_id ? String(e.entity_id) : null);
  const partRow = particular_id ? particularesMap[particular_id] : null;
  const categoria = inferCategoria(e, p, null);
  const nombre =
    p.nombre ||
    p.contacto_nombre ||
    partRow?.contacto_nombre ||
    partRow?.titulo ||
    p.comprador_nombre ||
    null;

  out.push(
    enrichItem(
      {
        source: e.tipo === 'wa_comprador' || e.status === 'done' ? 'enviado' : 'cola',
        agent,
        status: baseStatus === 'pending' ? (e.tipo === 'wa_comprador' ? 'done' : baseStatus) : baseStatus,
        created_at: e.created_at,
        event_id: e.id,
        batch_id: p.batch_id || null,
        motivo: p.motivo || e.tipo,
        cliente_tipo,
        categoria,
        particular_id,
        comprador_id: p.comprador_id || (cliente_tipo === 'comprador' ? e.entity_id : null),
        nombre,
        telefono: p.telefono || partRow?.telefono || null,
        inmueble_ref: p.inmueble_ref || p.ref || null,
        inmueble_id: p.inmueble_id || null,
        precio: p.precio ?? p.precio_notificado ?? null,
        ubicacion: [partRow?.barrio, partRow?.municipio].filter(Boolean).join(', ') || null,
        tipo_evento: e.tipo,
        channel: e.channel || (WA_TIPOS.has(e.tipo) ? 'whatsapp' : null),
      },
      {
        id: String(e.id),
        texto: pickText(p, null, e),
      },
    ),
  );

  return out;
}

function itemFromAviso(row) {
  const c = row.compradores || {};
  const inm = row.inmuebles || {};
  let texto = null;
  let texto_sintetico = false;
  if (inm.id && c.nombre) {
    try {
      if (row.motivo === 'rebaja' && row.precio_notificado != null) {
        const antes = inm.precio_anterior ?? row.precio_notificado;
        texto = buildRebajaWaText(c, inm, antes, row.precio_notificado);
      } else {
        texto = buildNuevoInmuebleWaText(c, inm);
      }
      texto_sintetico = true;
    } catch (_) {}
  }
  const categoria =
    row.motivo === 'rebaja' ? 'rebaja' : row.motivo === 'nuevo_inmueble' ? 'piso_nuevo' : 'piso_comercial';

  return enrichItem(
    {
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
      cliente_tipo: 'comprador',
      categoria,
      ubicacion: [inm.barrio, inm.municipio].filter(Boolean).join(', ') || null,
      tipo_evento: 'comprador_inmueble_wa_avisos',
      channel: 'whatsapp',
      texto_sintetico,
    },
    { texto },
  );
}

function applyFilters(items, opts) {
  let list = items;
  const agent = opts.agent ? String(opts.agent).toLowerCase() : '';
  if (agent && agent !== 'todos') {
    list = list.filter((it) => (it.agent || '').toLowerCase() === agent);
  }
  const cliente = opts.cliente_tipo ? String(opts.cliente_tipo).toLowerCase() : '';
  if (cliente && cliente !== 'todos') {
    list = list.filter((it) => (it.cliente_tipo || 'comprador') === cliente);
  }
  const cat = opts.categoria ? String(opts.categoria).toLowerCase() : '';
  if (cat && cat !== 'todos') {
    list = list.filter((it) => (it.categoria || 'otro') === cat);
  }
  return list;
}

export async function buildBotsWaTimeline(opts = {}) {
  const days = Math.min(Math.max(Number(opts.days) || 7, 1), 30);
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 10), 200);
  const since = opts.since || new Date(Date.now() - days * 86400000).toISOString();

  const [events, avisos] = await Promise.all([
    listCaptadorEvents({ since, limit: 500, agent: opts.agent && opts.agent !== 'todos' ? opts.agent : undefined }),
    loadWaAvisosSince(since, limit * 2),
  ]);

  const particularIds = [];
  for (const e of events || []) {
    if (!eventIsRelevant(e) && e.tipo !== 'panel_dispatch_wa') continue;
    const p = e.payload || {};
    if (p.particular_id) particularIds.push(p.particular_id);
    if (e.entity_type === 'particular' && e.entity_id) particularIds.push(e.entity_id);
    if (Array.isArray(p.messages)) {
      for (const m of p.messages) {
        if (m.particular_id) particularIds.push(m.particular_id);
      }
    }
  }
  const particularesMap = await loadParticularNames(particularIds);

  const items = [];
  for (const e of events || []) {
    if (!eventIsRelevant(e) && e.tipo !== 'panel_dispatch_wa') continue;
    items.push(...itemsFromCaptadorEvent(e, particularesMap));
  }
  for (const a of avisos || []) {
    items.push(itemFromAviso(a));
  }

  items.sort((x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime());

  const seen = new Set();
  const deduped = [];
  for (const it of items) {
    const key = [
      it.comprador_id || it.particular_id || it.telefono || '',
      it.inmueble_id || it.inmueble_ref || '',
      it.motivo || it.categoria || '',
      String(it.created_at).slice(0, 16),
      (it.texto || '').slice(0, 40),
    ].join('|');
    if (it.source === 'cola' && seen.has(key)) continue;
    seen.add(key);
    deduped.push(it);
  }

  const filtered = applyFilters(deduped, opts);
  const slice = filtered.slice(0, limit);

  return {
    ok: true,
    since,
    days,
    count: slice.length,
    total_before_limit: filtered.length,
    items: slice,
  };
}