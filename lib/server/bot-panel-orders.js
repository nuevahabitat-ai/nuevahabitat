/**
 * Órdenes panel → captador_eventos (M3 ejecuta).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { listCompradoresAlarma, buildAlfredoAlarmDigestMessage } from './alfredo-automation.js';
import { ingestCaptadorEvents } from './captador-events-api.js';
import { dispatchCompradoresAlarmaWa } from './comprador-alarma-wa-dispatch.js';
import { dispatchParticularesAlarmaWa } from './particular-alarma-wa-dispatch.js';

const PART_SELECT =
  'id,titulo,contacto_nombre,telefono,email,estado,fuente,zona,barrio,municipio,proxima_alarma_at,ultimo_contacto_at,activo';

function particularesNeedsAlarm(p, alarmDays = 14) {
  if (!p?.activo || ['captado', 'descartado'].includes(p.estado)) return false;
  if (!p.proxima_alarma_at) return true;
  const ultimo = p.ultimo_contacto_at || null;
  let alarmAt = p.proxima_alarma_at ? new Date(p.proxima_alarma_at) : null;
  if (!alarmAt && ultimo) {
    alarmAt = new Date(ultimo);
    alarmAt.setDate(alarmAt.getDate() + alarmDays);
  }
  if (!alarmAt) return true;
  return alarmAt.getTime() <= Date.now();
}

export async function listParticularesAlarma({ limit = 10, alarmDays = 14 } = {}) {
  const res = await fetch(
    `${SB_URL}/rest/v1/particulares?activo=eq.true&estado=not.in.(captado,descartado)&select=${encodeURIComponent(PART_SELECT)}&order=proxima_alarma_at.asc.nullsfirst&limit=1500`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  const alarms = (rows || []).filter((p) => particularesNeedsAlarm(p, alarmDays));
  alarms.sort((a, b) => new Date(a.proxima_alarma_at || 0) - new Date(b.proxima_alarma_at || 0));
  return alarms.slice(0, Math.min(limit, 30));
}

function buildParticularesAlarmMessage(list, { alarmDays = 14 } = {}) {
  const lines = [`📋 Seguimiento particulares en alarma (>${alarmDays}d)`, ''];
  if (!list?.length) lines.push('✅ Ninguno pendiente.');
  else {
    list.forEach((p, i) => {
      const loc = [p.barrio, p.municipio].filter(Boolean).join(', ') || p.zona || '—';
      lines.push(`${i + 1}. ${p.contacto_nombre || p.titulo || 'Particular'} · ${loc} · ${p.estado || '—'}`);
      lines.push(`   id=${String(p.id).slice(0, 8)}… · ${p.telefono ? 'con tel' : 'sin tel'}`);
    });
    lines.push('', 'José/Javier: WA seguimiento; registrar seguimiento en panel.');
  }
  return lines.join('\n');
}

export async function createBotPanelOrder(opts = {}) {
  const intent = String(opts.intent || '').trim();
  const agent = ['jose', 'javier', 'alfredo'].includes(opts.agent) ? opts.agent : 'alfredo';
  const limit = Math.min(Number(opts.limit) || 10, 25);
  const alarmDays = Number(opts.alarmDays) || 14;
  const dispatch = opts.dispatch !== false;

  let tipo = 'panel_order';
  let payload = { intent, source: 'panel', alarm_days: alarmDays };
  let summary = { ok: true, intent, agent, count: 0 };

  if (intent === 'sanear_compradores' || intent === 'hoy_toca_compradores') {
    const list = await listCompradoresAlarma({ limit, alarmDays });
    const message = buildAlfredoAlarmDigestMessage(list, { alarmDays });
    tipo = 'panel_order_sanear_compradores';
    payload = {
      intent: 'sanear_compradores',
      agent: 'alfredo',
      count: list.length,
      comprador_ids: list.map((c) => c.id),
      items: list.map((c) => ({
        entity_type: 'comprador',
        entity_id: c.id,
        telefono: c.telefono,
        nombre: c.nombre,
        zona: c.zona_buscada,
      })),
      message,
      acciones: ['wa_seguimiento', 'registrar_seguimiento_api', 'actualizar_proxima_alarma'],
      auto_execute: !!opts.autoExecute,
    };
    summary = { ...summary, count: list.length, message, items: payload.items };
    if (dispatch && list.length && opts.dispatchWa !== false) {
      summary.wa_dispatch = await dispatchCompradoresAlarmaWa(list, {
        alarmDays,
        source: `panel_order:${intent}`,
      });
    }
  } else if (intent === 'sanear_particulares') {
    const list = await listParticularesAlarma({ limit, alarmDays: opts.partAlarmDays ?? alarmDays });
    const message = buildParticularesAlarmMessage(list, { alarmDays: opts.partAlarmDays ?? alarmDays });
    tipo = 'panel_order_sanear_particulares';
    const partAgent = opts.agent === 'javier' ? 'javier' : 'jose';
    payload = {
      intent: 'sanear_particulares',
      agent: partAgent,
      count: list.length,
      particular_ids: list.map((p) => p.id),
      items: list.map((p) => ({
        entity_type: 'particular',
        entity_id: p.id,
        telefono: p.telefono,
        nombre: p.contacto_nombre || p.titulo,
        estado: p.estado,
      })),
      message,
      acciones: ['wa_seguimiento_propietario', 'nota_seguimiento', 'actualizar_proxima_alarma'],
      auto_execute: !!opts.autoExecute,
    };
    summary = { ...summary, agent: partAgent, count: list.length, message, items: payload.items };
    if (dispatch && list.length && opts.dispatchWa !== false) {
      summary.wa_dispatch = await dispatchParticularesAlarmaWa(list, {
        alarmDays: opts.partAlarmDays ?? alarmDays,
        agent: partAgent,
        source: `panel_order:${intent}`,
      });
    }
  } else if (intent === 'sanear_todo') {
    const [comps, parts] = await Promise.all([
      listCompradoresAlarma({ limit, alarmDays }),
      listParticularesAlarma({ limit, alarmDays: opts.partAlarmDays ?? alarmDays }),
    ]);
    payload = {
      intent: 'sanear_todo',
      compradores: comps.length,
      particulares: parts.length,
      comprador_ids: comps.map((c) => c.id),
      particular_ids: parts.map((p) => p.id),
      message_compradores: buildAlfredoAlarmDigestMessage(comps, { alarmDays }),
      message_particulares: buildParticularesAlarmMessage(parts),
      auto_execute: !!opts.autoExecute,
    };
    tipo = 'panel_order_sanear_todo';
    summary = { ...summary, count: comps.length + parts.length, payload_preview: payload };
    if (dispatch && opts.dispatchWa !== false) {
      summary.wa_dispatch_compradores = await dispatchCompradoresAlarmaWa(comps, { alarmDays });
      summary.wa_dispatch_particulares = await dispatchParticularesAlarmaWa(parts, {
        alarmDays: opts.partAlarmDays ?? alarmDays,
        agent: 'jose',
      });
    }
  } else {
    return { ok: false, error: `intent no soportado: ${intent}` };
  }

  let ingest = null;
  if (dispatch && (summary.count > 0 || intent === 'sanear_todo')) {
    ingest = await ingestCaptadorEvents([
      {
        agent,
        tipo,
        channel: 'panel',
        prioridad: 0,
        payload,
        idempotency_key: `panel_order:${intent}:${new Date().toISOString().slice(0, 16)}`,
      },
    ]);
    summary.dispatched = ingest;
  }

  return summary;
}