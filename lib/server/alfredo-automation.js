/**
 * Alarmas comprador → digest Telegram + registro seguimiento (panel / VPS).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { sendTelegramOpsMessage } from './telegram-ops.js';
import { ingestCaptadorEvents } from './captador-events-api.js';
import { dispatchCompradoresAlarmaWa } from './comprador-alarma-wa-dispatch.js';

const COMP_SELECT =
  'id,nombre,telefono,email,activo,descartado_at,ultimo_contacto_at,proxima_alarma_at,created_at,zona_buscada,presupuesto_max,notas';

export function compradorNeedsAlarmServer(c, alarmDays = 14) {
  if (!c?.activo || c.descartado_at) return false;
  const ultimo = c.ultimo_contacto_at || c.created_at;
  if (!ultimo) return false;
  let alarmAt;
  if (c.proxima_alarma_at) alarmAt = new Date(c.proxima_alarma_at);
  else {
    alarmAt = new Date(ultimo);
    alarmAt.setDate(alarmAt.getDate() + alarmDays);
  }
  return alarmAt.getTime() <= Date.now();
}

export async function listCompradoresAlarma({ limit = 5, alarmDays = 14 } = {}) {
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?activo=eq.true&select=${encodeURIComponent(COMP_SELECT)}&order=proxima_alarma_at.asc.nullsfirst&limit=800`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  const alarms = (rows || []).filter((c) => compradorNeedsAlarmServer(c, alarmDays));
  alarms.sort((a, b) => {
    const ta = new Date(a.proxima_alarma_at || a.ultimo_contacto_at || a.created_at || 0).getTime();
    const tb = new Date(b.proxima_alarma_at || b.ultimo_contacto_at || b.created_at || 0).getTime();
    return ta - tb;
  });
  // FIX (10-dic-2026): el tope de 20 dejaba fuera a los compradores con la
  // alarma más antigua cuando se pedía una tanda grande. Hay 185 con alarma
  // vencida, así que el tope sube a 40 (el cooldown de 5 días paces el envío).
  return alarms.slice(0, Math.min(limit, 40));
}

export function buildAlfredoAlarmDigestMessage(compradores, { alarmDays = 14, panelBase = 'https://www.nuevahabitat.com/admin-panel' } = {}) {
  const lines = [
    `📋 Hoy toca — seguimiento compradores (>${alarmDays}d sin contacto)`,
    '',
  ];
  if (!compradores?.length) {
    lines.push('✅ Ninguna alarma pendiente ahora mismo.');
    return lines.join('\n');
  }
  compradores.forEach((c, i) => {
    const zona = (c.zona_buscada || '').slice(0, 40) || '—';
    const pres = c.presupuesto_max != null ? `${Math.round(Number(c.presupuesto_max)).toLocaleString('es-ES')} €` : '—';
    const u = c.ultimo_contacto_at ? new Date(c.ultimo_contacto_at).toLocaleDateString('es-ES') : 'nunca';
    lines.push(`${i + 1}. ${c.nombre || 'Sin nombre'} · ${zona} · ${pres}`);
    lines.push(`   Último contacto: ${u} · id=${String(c.id).slice(0, 8)}…`);
    lines.push(`   Panel: ${panelBase} → Compradores → abrir ficha`);
  });
  lines.push('');
  lines.push('Alfredo: registra seguimiento tras cada WA/llamada (API panel o nota).');
  return lines.join('\n');
}

export async function registerCompradorSeguimientoBot(compradorId, comentario, opts = {}) {
  const id = String(compradorId || '').trim();
  if (!id) return { ok: false, error: 'comprador_id requerido' };
  const stamp = new Date().toISOString();
  const stampEs = new Date().toLocaleString('es-ES');
  const agent = opts.agent || 'alfredo';
  const line = comentario || 'Seguimiento Alfredo (automático)';
  const getRes = await fetch(`${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(id)}&select=notas,ultimo_contacto_at`, {
    headers: svcHeaders(),
  });
  if (!getRes.ok) return { ok: false, error: await getRes.text() };
  const rows = await getRes.json();
  const c = rows?.[0];
  if (!c) return { ok: false, error: 'Comprador no encontrado' };
  const alarmDays = Number(opts.alarmDays) || 14;
  const prox = new Date(stamp);
  prox.setDate(prox.getDate() + alarmDays);
  const notas = [c.notas, `[${stampEs}] ${agent}: ${line}`].filter(Boolean).join('\n');
  const patch = {
    ultimo_contacto_at: stamp,
    proxima_alarma_at: prox.toISOString(),
    notas,
  };
  const up = await fetch(`${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: svcHeaders('return=minimal'),
    body: JSON.stringify(patch),
  });
  if (!up.ok) return { ok: false, error: await up.text() };
  return { ok: true, comprador_id: id, proxima_alarma_at: patch.proxima_alarma_at };
}

/**
 * Marca el evento de Telegram como ya enviado (`panel_telegram_sent`), para
 * que ni el relay de Vercel ni el worker del VPS lo reenvíen.
 */
async function markTelegramEventSent(idempotencyKey) {
  try {
    const res = await fetch(
      `${SB_URL}/rest/v1/captador_eventos?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=id,payload`,
      { headers: svcHeaders() },
    );
    if (!res.ok) return false;
    const rows = await res.json();
    const row = rows?.[0];
    if (!row) return false;
    const payload = {
      ...(row.payload || {}),
      panel_telegram_sent: true,
      panel_telegram_at: new Date().toISOString(),
    };
    const up = await fetch(`${SB_URL}/rest/v1/captador_eventos?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: svcHeaders('return=minimal'),
      body: JSON.stringify({ payload }),
    });
    return up.ok;
  } catch {
    return false;
  }
}

export async function runAlfredoAlarmDigest(opts = {}) {
  const limit = Math.min(Number(opts.limit) || 5, 15);
  const alarmDays = Number(opts.alarmDays) || 14;
  const list = await listCompradoresAlarma({ limit, alarmDays });
  const message = buildAlfredoAlarmDigestMessage(list, { alarmDays, panelBase: opts.panelBase });
  let telegram = null;
  if (opts.sendTelegram !== false) {
    telegram = await sendTelegramOpsMessage(message);
  }
  let dispatched = null;
  const shouldDispatch = opts.dispatchVps !== false;
  const eventKey = `hoy_toca:${new Date().toISOString().slice(0, 13)}`;
  if (shouldDispatch) {
    dispatched = await ingestCaptadorEvents([
      {
        agent: 'alfredo',
        tipo: 'telegram_comando',
        channel: 'telegram',
        payload: {
          intent: 'hoy_toca_compradores',
          count: list.length,
          comprador_ids: list.map((c) => c.id),
          /** VPS Alfredo: reenviar a Telegram ops (no hace falta chat id en Vercel). */
          message,
          send_telegram: opts.sendTelegram !== false,
          source: 'panel',
          alarm_days: alarmDays,
        },
        idempotency_key: eventKey,
      },
    ]);
    /**
     * Si el panel YA ha enviado el digest a Telegram, el evento queda marcado
     * como enviado: los relays (el de Vercel y el worker del VPS) lo saltan.
     * Sin esta marca, "Hoy toca" llegaba dos veces al chat de ops.
     */
    if (telegram?.ok) await markTelegramEventSent(eventKey);
  }
  let waDispatch = null;
  if (shouldDispatch && list.length && opts.dispatchWa !== false) {
    waDispatch = await dispatchCompradoresAlarmaWa(list, {
      alarmDays,
      source: 'hoy_toca',
    });
  }
  const cfg = await import('./telegram-ops.js').then((m) => m.telegramOpsConfigured?.() || { ok: false });
  const delivered = !!(telegram?.ok || dispatched?.ok || waDispatch?.queued);
  return {
    ok: true,
    delivered,
    count: list.length,
    compradores: list,
    message,
    telegram,
    dispatched,
    telegram_configured: cfg.ok,
    vps_dispatched: !!(dispatched?.ok),
    wa_queued: waDispatch?.queued ?? 0,
    wa_dispatch: waDispatch,
    need_bot_ping: telegram?.needBotPing === true,
  };
}