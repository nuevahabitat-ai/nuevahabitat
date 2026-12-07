/**
 * Ingesta y consulta de captador_eventos (VPS → NH).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';

const ALLOWED_AGENTS = new Set(['jose', 'javier', 'alfredo', 'sistema']);

const SUGGESTED_TIPOS = [
  'kelify_nuevo',
  'particular_actualizado',
  'wa_propietario',
  'wa_comprador',
  'nota_comprador',
  'contacto_comprador',
  'comprador_alta',
  'seguimiento_particular',
  'telegram_comando',
  'compatibles_detectados',
  'import_particular',
  'telegram_nuevo',
  'pipeline_tick',
  'panel_dispatch_wa',
  'panel_order_sanear_compradores',
  'panel_order_sanear_particulares',
  'panel_order_sanear_todo',
  'excepcion',
  'particular_estado',
  'particular_captado',
  'lead_nuevo',
  'particular_intencion',
];

/** 0=alarma · 1=primer contacto · 2=seguimiento · 3=compatible/WA */
export const TIPO_PRIORIDAD = {
  excepcion: 0,
  panel_order_sanear_compradores: 0,
  panel_order_sanear_particulares: 0,
  panel_order_sanear_todo: 0,
  kelify_nuevo: 1,
  import_particular: 1,
  telegram_nuevo: 1,
  comprador_alta: 1,
  wa_propietario: 1,
  contacto_comprador: 1,
  seguimiento_particular: 2,
  nota_comprador: 2,
  wa_comprador: 2,
  particular_estado: 2,
  particular_captado: 2,
  particular_intencion: 2,
  panel_dispatch_wa: 3,
  compatibles_detectados: 3,
};

export { SUGGESTED_TIPOS };

export function inferPrioridadEvento(tipo, rawPrioridad) {
  if (rawPrioridad != null && Number.isFinite(Number(rawPrioridad))) {
    return Math.max(0, Math.min(9, Number(rawPrioridad)));
  }
  return TIPO_PRIORIDAD[tipo] ?? 5;
}

const ALLOWED_STATUS = new Set(['pending', 'processing', 'done', 'failed', 'skipped']);

function normEvent(raw) {
  const agent = String(raw?.agent || '').trim().toLowerCase();
  if (!ALLOWED_AGENTS.has(agent)) {
    return { error: `agent inválido: ${agent}` };
  }
  const tipo = String(raw?.tipo || '').trim().toLowerCase();
  if (!tipo || tipo.length > 80) return { error: 'tipo requerido (max 80)' };
  const row = {
    agent,
    tipo,
    channel: raw?.channel ? String(raw.channel).trim().slice(0, 40) : null,
    entity_type: raw?.entity_type ? String(raw.entity_type).trim().slice(0, 40) : null,
    entity_id: raw?.entity_id || null,
    payload: raw?.payload && typeof raw.payload === 'object' ? raw.payload : {},
    idempotency_key: raw?.idempotency_key ? String(raw.idempotency_key).trim().slice(0, 200) : null,
    prioridad: inferPrioridadEvento(tipo, raw?.prioridad),
    status: ALLOWED_STATUS.has(String(raw?.status || '').toLowerCase())
      ? String(raw.status).toLowerCase()
      : 'pending',
  };
  if (raw?.created_at) {
    const d = new Date(raw.created_at);
    if (!Number.isNaN(d.getTime())) row.created_at = d.toISOString();
  }
  return { row };
}

/** Null = desconocido; false si Supabase aún no tiene migración 077. */
let captadorQueueColumnsOk = null;

function stripQueueColumns(rows) {
  return rows.map(({ prioridad, status, attempts, processed_at, ...rest }) => rest);
}

export async function ingestCaptadorEvents(events = []) {
  if (!Array.isArray(events) || !events.length) {
    return { ok: false, error: 'events[] requerido' };
  }
  if (events.length > 100) return { ok: false, error: 'Máximo 100 eventos por petición' };

  const rows = [];
  const errores = [];
  for (let i = 0; i < events.length; i++) {
    const n = normEvent(events[i]);
    if (n.error) {
      errores.push({ i, error: n.error });
      continue;
    }
    rows.push(n.row);
  }
  if (!rows.length) return { ok: false, error: 'Sin eventos válidos', errores };

  const prefer = rows.some((r) => r.idempotency_key) ? 'resolution=merge-duplicates' : 'return=representation';
  let payloadRows = captadorQueueColumnsOk === false ? stripQueueColumns(rows) : rows;
  const postOnce = async (bodyRows) =>
    fetch(`${SB_URL}/rest/v1/captador_eventos`, {
      method: 'POST',
      headers: svcHeaders(prefer),
      body: JSON.stringify(bodyRows),
    });

  let res = await postOnce(payloadRows);
  let text = await res.text();
  if (!res.ok && /prioridad|status.*column|PGRST204/i.test(text)) {
    captadorQueueColumnsOk = false;
    payloadRows = stripQueueColumns(rows);
    res = await postOnce(payloadRows);
    text = await res.text();
  } else if (res.ok) {
    captadorQueueColumnsOk = true;
  }

  if (!res.ok) {
    if (/duplicate|23505|idempotency/i.test(text) && rows.every((r) => r.idempotency_key)) {
      return { ok: true, inserted: 0, duplicated: rows.length, errores, queue_columns: captadorQueueColumnsOk };
    }
    return {
      ok: false,
      error: text.slice(0, 500),
      errores,
      hint_migration_077: /prioridad|status.*column/i.test(text),
    };
  }
  let inserted = rows.length;
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) inserted = parsed.length;
  } catch {
    /* minimal */
  }
  return {
    ok: true,
    inserted,
    errores,
    queue_columns: captadorQueueColumnsOk,
    queue_degraded: captadorQueueColumnsOk === false,
  };
}

export async function fetchCaptadorEventByIdempotencyKey(idempotencyKey) {
  const key = String(idempotencyKey || '').trim();
  if (!key) return null;
  const cols = 'id,created_at,agent,tipo,status,payload,idempotency_key,processed_at,attempts';
  let res = await fetch(
    `${SB_URL}/rest/v1/captador_eventos?idempotency_key=eq.${encodeURIComponent(key)}&select=${cols}&limit=1`,
    { headers: svcHeaders() },
  );
  let text = await res.text();
  if (!res.ok && /status|attempts|processed_at|PGRST204/i.test(text)) {
    res = await fetch(
      `${SB_URL}/rest/v1/captador_eventos?idempotency_key=eq.${encodeURIComponent(key)}&select=id,created_at,agent,tipo,payload,idempotency_key&limit=1`,
      { headers: svcHeaders() },
    );
    text = await res.text();
  }
  if (!res.ok) return null;
  try {
    const rows = JSON.parse(text);
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

/** PATCH genérico con fallback si migración 077 no está aplicada. */
async function patchCaptadorEventRow(eventId, body) {
  const id = String(eventId || '').trim();
  if (!id) return { ok: false, error: 'event id requerido' };
  const postOnce = async (payload) =>
    fetch(`${SB_URL}/rest/v1/captador_eventos?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: svcHeaders('return=representation'),
      body: JSON.stringify(payload),
    });
  let res = await postOnce(body);
  let text = await res.text();
  if (!res.ok && /prioridad|status|attempts|processed_at|PGRST204/i.test(text)) {
    const { prioridad, status, attempts, processed_at, ...rest } = body;
    res = await postOnce(rest);
    text = await res.text();
  }
  if (!res.ok) return { ok: false, error: text.slice(0, 400) };
  try {
    const rows = JSON.parse(text);
    return { ok: true, event: rows?.[0] || null };
  } catch {
    return { ok: true, event: null };
  }
}

/**
 * Inserta `panel_dispatch_wa` o reactiva la fila si ya existía (misma idempotency_key).
 * Sin esto, un segundo «Encolar Alfredo» devolvía éxito pero dejaba el lote en done/failed
 * sin reenviar — el operador tenía que mandar WA a mano.
 */
export async function ingestOrRequeuePanelDispatchWa(event) {
  const n = normEvent(event);
  if (n.error) return { ok: false, error: n.error };
  const row = n.row;
  if (row.tipo !== 'panel_dispatch_wa') {
    return ingestCaptadorEvents([event]);
  }

  const ing = await ingestCaptadorEvents([event]);
  const key = row.idempotency_key;
  const inserted = Number(ing.inserted ?? 0) > 0;
  if (ing.ok && inserted) {
    return { ...ing, action: 'inserted', batch_id: row.payload?.batch_id || key };
  }
  if (!key) return ing;

  const existing = await fetchCaptadorEventByIdempotencyKey(key);
  if (!existing?.id) {
    return ing.ok ? ing : { ok: false, error: ing.error || 'sin fila tras ingesta', ingest: ing };
  }

  const prevPayload = existing.payload && typeof existing.payload === 'object' ? existing.payload : {};
  const nextPayload = {
    ...prevPayload,
    ...(row.payload || {}),
    panel_requeued_at: new Date().toISOString(),
  };
  delete nextPayload.vps_processed_at;
  delete nextPayload.dispatch_completed_at;
  delete nextPayload.vps_dispatch_summary;

  const patched = await patchCaptadorEventRow(existing.id, {
    status: 'pending',
    processed_at: null,
    attempts: 0,
    prioridad: row.prioridad,
    agent: row.agent,
    tipo: row.tipo,
    channel: row.channel,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    payload: nextPayload,
  });

  return {
    ok: patched.ok,
    action: 'requeued',
    event_id: existing.id,
    previous_status: existing.status || null,
    duplicated: ing.duplicated ?? !inserted,
    inserted: 0,
    batch_id: nextPayload.batch_id || key,
    ingest: ing,
    patch: patched.ok ? undefined : patched.error,
  };
}

export function maskPayloadForAdmin(payload) {
  if (!payload || typeof payload !== 'object') return {};
  const out = { ...payload };
  for (const k of ['telefono', 'tel', 'phone', 'email', 'nota']) {
    if (out[k] && typeof out[k] === 'string' && out[k].length > 4) {
      out[k] = `${String(out[k]).slice(0, 2)}…***`;
    }
  }
  return out;
}

export async function latestEventForEntity(entityId, entityType) {
  const eid = String(entityId || '').trim();
  if (!eid) return null;
  const params = new URLSearchParams();
  params.set('select', 'id,created_at,agent,tipo,channel,entity_type,entity_id,payload');
  params.set('entity_id', `eq.${eid}`);
  params.set('order', 'created_at.desc');
  params.set('limit', '1');
  if (entityType) params.set('entity_type', `eq.${String(entityType).trim()}`);
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    if (/captador_eventos|42P01|does not exist/i.test(await res.text())) return undefined;
    throw new Error(await res.text());
  }
  const rows = await res.json();
  const row = rows?.[0] || null;
  if (!row) return null;
  return { ...row, payload: maskPayloadForAdmin(row.payload) };
}

/** Monitor salud: freshness por agente, contadores y alertas heurísticas. */
export function computeCaptadorHealth(events, opts = {}) {
  const now = Date.now();
  const MS_H = 3600000;
  const MS_D = 86400000;
  const agents = ['jose', 'javier', 'alfredo', 'sistema'];
  const lastByAgent = {};
  const events24h = Object.fromEntries(agents.map((a) => [a, 0]));
  const events7d = Object.fromEntries(agents.map((a) => [a, 0]));
  let lastGlobal = null;

  for (const e of events || []) {
    const t = new Date(e.created_at).getTime();
    if (Number.isNaN(t)) continue;
    const a = e.agent || 'sistema';
    if (!lastByAgent[a] || t > lastByAgent[a].ms) {
      lastByAgent[a] = { ms: t, created_at: e.created_at, tipo: e.tipo, agent: a, channel: e.channel };
    }
    if (!lastGlobal || t > lastGlobal.ms) {
      lastGlobal = { ms: t, created_at: e.created_at, tipo: e.tipo, agent: a };
    }
    if (now - t <= MS_D) events24h[a] = (events24h[a] || 0) + 1;
    if (now - t <= 7 * MS_D) events7d[a] = (events7d[a] || 0) + 1;
  }

  const freshness = {};
  for (const a of agents) {
    const L = lastByAgent[a];
    freshness[a] = L
      ? {
          created_at: L.created_at,
          tipo: L.tipo,
          channel: L.channel,
          minutesAgo: Math.round((now - L.ms) / 60000),
        }
      : null;
  }

  const alerts = [];
  const silentH = opts.javierSilentHours ?? 48;
  const javierLast = lastByAgent.javier;
  if (!javierLast || now - javierLast.ms > silentH * MS_H) {
    alerts.push({
      level: 'warn',
      code: 'javier_silent',
      message: `Sin eventos de Javier en las últimas ${silentH}h`,
    });
  }
  const kelify24 = (events || []).filter((e) => {
    const t = new Date(e.created_at).getTime();
    return t >= now - MS_D && (e.tipo === 'kelify_nuevo' || e.tipo === 'telegram_nuevo');
  }).length;
  if (!kelify24) {
    alerts.push({
      level: 'info',
      code: 'kelify_quiet',
      message: 'Sin kelify_nuevo / telegram_nuevo en 24h',
    });
  }
  if (!(events || []).length) {
    alerts.push({ level: 'info', code: 'empty', message: 'Sin eventos en la ventana consultada (¿ingesta activa?)' });
  }

  return {
    lastGlobal: lastGlobal
      ? {
          created_at: lastGlobal.created_at,
          agent: lastGlobal.agent,
          tipo: lastGlobal.tipo,
          minutesAgo: Math.round((now - lastGlobal.ms) / 60000),
        }
      : null,
    lastByAgent: freshness,
    events24h,
    events7d,
    totalInWindow: (events || []).length,
    alerts,
  };
}

/** Comprueba migración 077 (columnas prioridad/status). */
export async function verifyCaptadorQueueSchema() {
  const res = await fetch(
    `${SB_URL}/rest/v1/captador_eventos?select=id,prioridad,status&limit=1`,
    { headers: svcHeaders() },
  );
  const text = await res.text();
  if (!res.ok) {
    if (/prioridad|status|PGRST204|column/i.test(text)) {
      return { ok: false, migration_077: false, error: 'Migración 077 pendiente' };
    }
    if (/captador_eventos|42P01/i.test(text)) {
      return { ok: false, migration_076: false, error: 'Tabla captador_eventos ausente' };
    }
    return { ok: false, error: text.slice(0, 200) };
  }
  return { ok: true, migration_077: true, queue_columns: true };
}

export async function listCaptadorEventsExcepciones({ days = 3, limit = 30 } = {}) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const params = new URLSearchParams();
  params.set(
    'select',
    'id,created_at,agent,tipo,payload,prioridad,status',
  );
  params.set('tipo', 'eq.excepcion');
  params.set('created_at', `gte.${since}`);
  params.set('order', 'created_at.desc');
  params.set('limit', String(Math.min(limit, 100)));
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    if (/captador_eventos|42P01/i.test(await res.text())) return [];
    throw new Error(await res.text());
  }
  return res.json();
}

export async function listPendingCaptadorEvents({ limit = 50, tipos } = {}) {
  const params = new URLSearchParams();
  params.set(
    'select',
    'id,created_at,agent,tipo,channel,entity_type,entity_id,payload,idempotency_key,prioridad,status,attempts',
  );
  params.set('status', 'in.(pending,processing)');
  params.set('order', 'prioridad.asc,created_at.asc');
  params.set('limit', String(Math.min(limit, 200)));
  const tipoFilter = tipos?.length
    ? tipos
    : ['panel_dispatch_wa', 'panel_order_sanear_compradores', 'panel_order_sanear_particulares', 'panel_order_sanear_todo'];
  params.set('tipo', `in.(${tipoFilter.join(',')})`);
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    const text = await res.text();
    if (/prioridad|status|captador_eventos|42P01/i.test(text)) {
      return { ok: false, migration: '077', error: 'Ejecutar migración 077_captador_eventos_prioridad.sql' };
    }
    throw new Error(text);
  }
  const rows = await res.json();
  return { ok: true, events: rows || [] };
}

export async function patchCaptadorEventStatus(eventId, patch = {}) {
  const id = String(eventId || '').trim();
  if (!id) return { ok: false, error: 'event id requerido' };
  const body = {};
  if (patch.status && ALLOWED_STATUS.has(patch.status)) body.status = patch.status;
  if (patch.attempts != null) body.attempts = Math.min(99, Math.max(0, Number(patch.attempts) || 0));
  if (patch.status === 'done' || patch.status === 'failed') body.processed_at = new Date().toISOString();
  if (!Object.keys(body).length) return { ok: false, error: 'sin cambios' };
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { ...svcHeaders(), Prefer: 'return=representation' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await res.text()).slice(0, 300) };
  const rows = await res.json();
  return { ok: true, event: rows?.[0] };
}

export async function listCaptadorEvents({ since, limit = 500, agent, tipo } = {}) {
  const params = new URLSearchParams();
  params.set(
    'select',
    'id,created_at,agent,tipo,channel,entity_type,entity_id,payload,idempotency_key,prioridad,status',
  );
  params.set('order', 'created_at.desc');
  params.set('limit', String(Math.min(limit, 2000)));
  if (since) params.set('created_at', `gte.${since}`);
  if (agent) params.set('agent', `eq.${agent}`);
  if (tipo) params.set('tipo', `eq.${tipo}`);
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    if (/captador_eventos|42P01|does not exist/i.test(await res.text())) return null;
    throw new Error(await res.text());
  }
  return res.json();
}

const CONTACT_TIPOS = new Set([
  'wa_propietario',
  'wa_comprador',
  'contacto_comprador',
  'nota_comprador',
  'seguimiento_particular',
]);

const FIRST_CONTACT_TIPOS = new Set([
  'kelify_nuevo',
  'telegram_nuevo',
  'comprador_alta',
  'import_particular',
]);

export function aggregateCaptadorEvents(events, granularity, sinceMs) {
  const byAgent = { jose: 0, javier: 0, alfredo: 0, sistema: 0 };
  const byTipo = {};
  const contacts = { jose: 0, javier: 0, alfredo: 0, total: 0 };
  const firstContacts = { jose: 0, javier: 0, alfredo: 0, total: 0 };
  const map = { jose: {}, javier: {}, alfredo: {} };

  for (const e of events || []) {
    const t = new Date(e.created_at).getTime();
    if (sinceMs && t < sinceMs) continue;
    byAgent[e.agent] = (byAgent[e.agent] || 0) + 1;
    byTipo[e.tipo] = (byTipo[e.tipo] || 0) + 1;
    if (CONTACT_TIPOS.has(e.tipo)) {
      contacts.total++;
      contacts[e.agent] = (contacts[e.agent] || 0) + 1;
    }
    if (FIRST_CONTACT_TIPOS.has(e.tipo)) {
      firstContacts.total++;
      firstContacts[e.agent] = (firstContacts[e.agent] || 0) + 1;
    }
    const k = bucketKeyEvents(e.created_at, granularity);
    if (k && ['jose', 'javier', 'alfredo'].includes(e.agent)) {
      if (!map[e.agent][k]) map[e.agent][k] = { eventos: 0, contactos: 0 };
      map[e.agent][k].eventos++;
      if (CONTACT_TIPOS.has(e.tipo)) map[e.agent][k].contactos++;
    }
  }

  return { byAgent, byTipo, contacts, firstContacts, series: map };
}

function bucketKeyEvents(iso, granularity) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (granularity === 'month') {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (granularity === 'week') {
    const x = new Date(d);
    x.setUTCHours(0, 0, 0, 0);
    const day = x.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setUTCDate(x.getUTCDate() + diff);
    return x.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}