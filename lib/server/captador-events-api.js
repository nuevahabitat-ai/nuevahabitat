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
];

export { SUGGESTED_TIPOS };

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
  };
  if (raw?.created_at) {
    const d = new Date(raw.created_at);
    if (!Number.isNaN(d.getTime())) row.created_at = d.toISOString();
  }
  return { row };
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
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos`, {
    method: 'POST',
    headers: svcHeaders(prefer),
    body: JSON.stringify(rows),
  });
  const text = await res.text();
  if (!res.ok) {
    if (/duplicate|23505|idempotency/i.test(text) && rows.every((r) => r.idempotency_key)) {
      return { ok: true, inserted: 0, duplicated: rows.length, errores };
    }
    return { ok: false, error: text.slice(0, 500), errores };
  }
  let inserted = rows.length;
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) inserted = parsed.length;
  } catch {
    /* minimal */
  }
  return { ok: true, inserted, errores };
}

export async function listCaptadorEvents({ since, limit = 500, agent, tipo } = {}) {
  const params = new URLSearchParams();
  params.set('select', 'id,created_at,agent,tipo,channel,entity_type,entity_id,payload');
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