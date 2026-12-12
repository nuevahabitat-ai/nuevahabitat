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

function normTel(t) {
  const d = String(t || '').replace(/\D/g, '');
  if (d.length < 9) return '';
  return d.slice(-9);
}

function fmtTelDisplay(t) {
  const d = String(t || '').replace(/\D/g, '');
  if (d.length < 9) return t || '';
  const nine = d.slice(-9);
  return `${nine.slice(0, 3)} ${nine.slice(3, 6)} ${nine.slice(6)}`;
}

function waMeUrl(t) {
  const d = String(t || '').replace(/\D/g, '');
  if (d.length < 9) return null;
  const cc = d.length > 9 ? d.slice(0, -9) : '34';
  const national = d.slice(-9);
  return `https://wa.me/${cc}${national}`;
}

function startOfDayMadridIso() {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
  const probe = new Date(`${day}T12:00:00Z`);
  const off = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(probe)
    .find((p) => p.type === 'timeZoneName')?.value;
  const m = off && off.match(/GMT([+-])(\d+)/);
  const sign = m ? m[1] : '+';
  const hours = m ? m[2].padStart(2, '0') : '01';
  return new Date(`${day}T00:00:00${sign}${hours}:00`).toISOString();
}

function resolveSince(opts) {
  const period = String(opts.period || '').toLowerCase();
  if (period === 'hoy') return startOfDayMadridIso();
  if (period === 'semana') return new Date(Date.now() - 7 * 86400000).toISOString();
  const days = Math.min(Math.max(Number(opts.days) || 14, 1), 30);
  return opts.since || new Date(Date.now() - days * 86400000).toISOString();
}

function isInboundSignal(e) {
  const p = e.payload || {};
  if (p.inbound === true || p.direction === 'inbound') return true;
  const com = p.comentario || p.text || '';
  if (/\[inbound\]/i.test(com)) return true;
  if (/whatsapp\s+respuesta|respuesta\s+propietario|respuesta\s+comprador/i.test(com)) return true;
  if (e.tipo === 'particular_intencion') return true;
  return false;
}

function entityIdsFromEvent(e) {
  const p = e.payload || {};
  let particular_id = p.particular_id || (e.entity_type === 'particular' && e.entity_id ? String(e.entity_id) : null);
  let comprador_id = p.comprador_id || (e.entity_type === 'comprador' && e.entity_id ? String(e.entity_id) : null);
  return {
    particular_id,
    comprador_id,
    telefono: normTel(p.telefono || p.from || p.wa_from),
    preview: clip(extractWaFromComentario(p.comentario) || p.text || p.body || '', 120),
  };
}

function buildInboundSignals(events) {
  const out = [];
  for (const e of events || []) {
    if (!isInboundSignal(e)) continue;
    const meta = entityIdsFromEvent(e);
    out.push({ at: e.created_at, ...meta });
  }
  out.sort((a, b) => new Date(a.at) - new Date(b.at));
  return out;
}

function attachRespuesta(item, signals, windowMs = 14 * 86400000) {
  if (item.status === 'pending' || item.status === 'processing') {
    return { ...item, respuesta_estado: 'en_cola', respondio: null };
  }
  const t0 = new Date(item.created_at).getTime();
  const tel = normTel(item.telefono);
  let match = null;
  for (const s of signals) {
    const t1 = new Date(s.at).getTime();
    if (t1 <= t0 || t1 - t0 > windowMs) continue;
    if (item.particular_id && s.particular_id && String(item.particular_id) === String(s.particular_id)) {
      match = s;
      break;
    }
    if (item.comprador_id && s.comprador_id && String(item.comprador_id) === String(s.comprador_id)) {
      match = s;
      break;
    }
    if (tel && s.telefono && tel === s.telefono) {
      match = s;
      break;
    }
  }
  if (match) {
    return {
      ...item,
      respondio: true,
      respuesta_estado: 'respondio',
      respuesta_at: match.at,
      respuesta_preview: match.preview || null,
    };
  }
  return { ...item, respondio: false, respuesta_estado: 'sin_respuesta', respuesta_at: null };
}

function enrichClienteLinks(item) {
  const telefono_display = item.telefono ? fmtTelDisplay(item.telefono) : null;
  const wa_url = item.telefono ? waMeUrl(item.telefono) : null;
  let ficha_id = null;
  let ficha_tipo = null;
  if (item.comprador_id) {
    ficha_id = item.comprador_id;
    ficha_tipo = 'comprador';
  } else if (item.particular_id) {
    ficha_id = item.particular_id;
    ficha_tipo = 'particular';
  }
  return {
    ...item,
    telefono_display,
    wa_url,
    ficha_id,
    ficha_tipo,
    inmueble_url: item.inmueble_id
      ? `https://www.nuevahabitat.com/inmueble-detalle?id=${encodeURIComponent(item.inmueble_id)}`
      : null,
  };
}

function clip(s, n = 220) {
  const t = String(s || '').trim();
  if (!t) return '';
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function extractUrls(text) {
  const m = String(text || '').match(URL_RE);
  return m ? [...new Set(m)] : [];
}

function normalizeAgentId(raw) {
  const a = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
  if (!a) return null;
  if (a === 'jose' || a === 'josé') return 'jose';
  if (a === 'javier') return 'javier';
  if (a === 'alfredo') return 'alfredo';
  return null;
}

/** Agent en fila Supabase, payload VPS o firma en texto (José/Javier en particulares). */
export function resolveWaAgent(e, p = {}, m = null) {
  const fromRow = normalizeAgentId(e?.agent);
  if (fromRow) return fromRow;

  const fromPayload = normalizeAgentId(p.agent ?? p.bot ?? p.from_agent ?? m?.agent);
  if (fromPayload) return fromPayload;

  const idem = String(e?.idempotency_key || '');
  if (/javier/i.test(idem)) return 'javier';
  if (/jose|josé/i.test(idem)) return 'jose';

  const line = String(p.line ?? p.wa_line ?? p.numero ?? p.from_number ?? '')
    .replace(/\D/g, '');
  if (line.endsWith('643')) return 'javier';

  const textBlob = [m?.text, p.text, p.body, p.message, p.comentario].filter(Boolean).join('\n');
  if (/—\s*Javier\b/i.test(textBlob)) return 'javier';
  if (/—\s*Jos[eé]\b/i.test(textBlob)) return 'jose';

  const tipo = e?.tipo || '';
  if (tipo === 'wa_propietario') {
    const slot = String(p.slot || '');
    if (slot.includes(':15') || /javier/i.test(slot)) return 'javier';
    if (/jose|josé/i.test(slot)) return 'jose';
    return 'jose';
  }

  if (tipo === 'panel_dispatch_wa') {
    const kind = m?.motivo || p.motivo || p.wa_kind || '';
    const cliente =
      m?.particular_id ||
      p.particular_id ||
      e?.entity_type === 'particular' ||
      /particular|propietario|kelify/i.test(kind);
    if (cliente) {
      if (/javier/i.test(textBlob)) return 'javier';
      if (/jose|josé/i.test(textBlob)) return 'jose';
      return 'jose';
    }
  }

  return 'alfredo';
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
  params.set('select', 'id,contacto_nombre,titulo,telefono,barrio,municipio,url');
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

async function loadCompradorNames(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return {};
  const params = new URLSearchParams();
  params.set('select', 'id,nombre,telefono,email');
  params.set('id', `in.(${uniq.join(',')})`);
  const res = await fetch(`${SB_URL}/rest/v1/compradores?${params}`, { headers: svcHeaders() });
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
  const baseStatus = e.status || 'pending';

  if (e.tipo === 'panel_dispatch_wa' && Array.isArray(p.messages)) {
    for (let i = 0; i < p.messages.length; i++) {
      const m = p.messages[i];
      const agent = resolveWaAgent(e, p, m);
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
      const agentBatch = resolveWaAgent(e, p, null);
      out.push(
        enrichItem(
          {
            source: 'cola',
            agent: agentBatch,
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
  const agent = resolveWaAgent(e, p, null);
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
        source:
          e.tipo === 'wa_comprador' ||
          e.tipo === 'wa_propietario' ||
          e.status === 'done'
            ? 'enviado'
            : 'cola',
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

function waItemDedupeKey(it) {
  return [
    it.comprador_id || it.particular_id || it.telefono || '',
    it.inmueble_id || it.inmueble_ref || '',
    it.motivo || it.categoria || '',
    String(it.created_at).slice(0, 16),
    (it.texto || '').slice(0, 40),
  ].join('|');
}

function waItemKeepScore(it) {
  if (isWaMensajeEnviado(it)) return 3;
  if (it.source === 'enviado') return 2;
  if (it.tipo_evento === 'wa_propietario' || it.tipo_evento === 'wa_comprador') return 2;
  return 1;
}

function dedupeWaItems(items) {
  const byKey = new Map();
  for (const it of items) {
    const key = waItemDedupeKey(it);
    const prev = byKey.get(key);
    if (!prev || waItemKeepScore(it) > waItemKeepScore(prev)) byKey.set(key, it);
  }
  return [...byKey.values()];
}

/** Mensaje WA contado como enviado (excluye cola pendiente / fallidos). */
export function isWaMensajeEnviado(it) {
  const st = String(it.status || '').toLowerCase();
  if (st === 'pending' || st === 'processing' || st === 'failed') return false;
  if (it.tipo_evento === 'comprador_inmueble_wa_avisos') return true;
  if (it.channel === 'whatsapp' || WA_TIPOS.has(it.tipo_evento)) {
    if (st === 'done' || it.source === 'enviado') return true;
    if (it.tipo_evento === 'wa_comprador' || it.tipo_evento === 'wa_propietario') return true;
    if (it.tipo_evento === 'seguimiento_particular' && /whatsapp/i.test(it.texto || '')) return true;
  }
  return false;
}

async function listCaptadorEventsPaged(since, maxRows = 30000) {
  const all = [];
  const pageSize = 1000;
  const select =
    'id,created_at,agent,tipo,channel,entity_type,entity_id,payload,idempotency_key,prioridad,status';
  while (all.length < maxRows) {
    const from = all.length;
    const to = from + pageSize - 1;
    const params = new URLSearchParams();
    params.set('select', select);
    params.set('order', 'created_at.asc');
    params.set('created_at', `gte.${since}`);
    const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, {
      headers: { ...svcHeaders(), Range: `${from}-${to}` },
    });
    if (!res.ok) {
      if (/captador_eventos|42P01|does not exist/i.test(await res.text())) return null;
      throw new Error(await res.text());
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || !batch.length) break;
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return all;
}

async function loadWaAvisosPaged(since, maxRows = 15000) {
  const all = [];
  const pageSize = 1000;
  while (all.length < maxRows) {
    const from = all.length;
    const to = from + pageSize - 1;
    const params = new URLSearchParams();
    params.set(
      'select',
      'id,created_at,motivo,precio_notificado,inmueble_ref,comprador_id,inmueble_id,compradores(nombre,telefono),inmuebles(id,ref,titulo,precio,precio_anterior,barrio,municipio,habitaciones,m2_utiles,m2_construidos)',
    );
    params.set('created_at', `gte.${since}`);
    params.set('order', 'created_at.asc');
    const res = await fetch(`${SB_URL}/rest/v1/comprador_inmueble_wa_avisos?${params}`, {
      headers: { ...svcHeaders(), Range: `${from}-${to}` },
    });
    if (!res.ok) {
      if (/does not exist|42P01/i.test(await res.text())) return [];
      throw new Error(await res.text());
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || !batch.length) break;
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return all;
}

/**
 * Ítems WA deduplicados desde `since` (modo volume = sin attach respuesta ni límite timeline).
 */
export async function collectDedupedWaItemsSince(since, opts = {}) {
  const events =
    opts.eventsPreloaded != null
      ? opts.eventsPreloaded
      : opts.mode === 'volume' || opts.paged
        ? (await listCaptadorEventsPaged(since)) || []
        : (await listCaptadorEvents({ since, limit: 1200 })) || [];
  const avisos =
    opts.mode === 'volume' ? await loadWaAvisosPaged(since) : await loadWaAvisosSince(since, 600);

  const particularIds = [];
  const compradorIds = [];
  for (const e of events || []) {
    if (isInboundSignal(e)) continue;
    if (!eventIsRelevant(e) && e.tipo !== 'panel_dispatch_wa') continue;
    const p = e.payload || {};
    if (p.particular_id) particularIds.push(p.particular_id);
    if (p.comprador_id) compradorIds.push(p.comprador_id);
    if (e.entity_type === 'particular' && e.entity_id) particularIds.push(e.entity_id);
    if (e.entity_type === 'comprador' && e.entity_id) compradorIds.push(e.entity_id);
    if (Array.isArray(p.messages)) {
      for (const m of p.messages) {
        if (m.particular_id) particularIds.push(m.particular_id);
        if (m.comprador_id) compradorIds.push(m.comprador_id);
      }
    }
  }

  const [particularesMap, compradoresMap] = await Promise.all([
    loadParticularNames(particularIds),
    loadCompradorNames(compradorIds),
  ]);

  const items = [];
  for (const e of events || []) {
    if (isInboundSignal(e)) continue;
    if (!eventIsRelevant(e) && e.tipo !== 'panel_dispatch_wa') continue;
    items.push(...itemsFromCaptadorEvent(e, particularesMap));
  }
  for (const a of avisos || []) {
    items.push(itemFromAviso(a));
  }

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.comprador_id && compradoresMap[it.comprador_id]) {
      const c = compradoresMap[it.comprador_id];
      if (!it.nombre) it.nombre = c.nombre;
      if (!it.telefono) it.telefono = c.telefono;
    }
    if (it.particular_id && particularesMap[it.particular_id]) {
      const p = particularesMap[it.particular_id];
      if (!it.nombre) it.nombre = p.contacto_nombre || p.titulo;
      if (!it.telefono) it.telefono = p.telefono;
    }
    items[i] = it;
  }

  const deduped = dedupeWaItems(items);
  return {
    items: deduped,
    meta: {
      raw_count: items.length,
      deduped_count: deduped.length,
      eventos_leidos: events?.length || 0,
      avisos_leidos: avisos?.length || 0,
    },
  };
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
  const resp = opts.respuesta ? String(opts.respuesta).toLowerCase() : '';
  if (resp === 'respondio') list = list.filter((it) => it.respuesta_estado === 'respondio');
  if (resp === 'sin_respuesta') list = list.filter((it) => it.respuesta_estado === 'sin_respuesta');
  if (resp === 'en_cola') list = list.filter((it) => it.respuesta_estado === 'en_cola');
  return list;
}

export async function buildBotsWaTimeline(opts = {}) {
  const period = String(opts.period || '').toLowerCase();
  const days =
    period === 'hoy' ? 1 : period === 'semana' ? 7 : Math.min(Math.max(Number(opts.days) || 14, 1), 30);
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 10), 200);
  const since = resolveSince(opts);

  const events = (await listCaptadorEventsPaged(since, 20000)) || [];
  const inboundSignals = buildInboundSignals(events);

  const { items: dedupedRaw } = await collectDedupedWaItemsSince(since, {
    paged: true,
    eventsPreloaded: events,
  });

  const items = [];
  for (const it of dedupedRaw) {
    items.push(enrichClienteLinks(attachRespuesta(it, inboundSignals)));
  }
  items.sort((x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime());

  const deduped = dedupeWaItems(items);

  const filtered = applyFilters(deduped, opts);
  const slice = filtered.slice(0, limit);

  return {
    ok: true,
    since,
    days,
    period: period || null,
    count: slice.length,
    total_before_limit: filtered.length,
    total_raw: deduped.length,
    filters_applied: {
      agent: opts.agent || 'todos',
      cliente_tipo: opts.cliente_tipo || 'todos',
      categoria: opts.categoria || 'todos',
      respuesta: opts.respuesta || 'todos',
    },
    items: slice,
  };
}