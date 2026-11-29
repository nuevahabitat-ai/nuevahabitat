/**
 * Reenvía a Telegram eventos del panel (hoy_toca) sin VPS.
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { sendTelegramOpsMessage } from './telegram-ops.js';

export async function relayPendingTelegramOps({ limit = 20 } = {}) {
  const since = new Date(Date.now() - 48 * 3600000).toISOString();
  const params = new URLSearchParams();
  params.set('select', 'id,created_at,agent,tipo,payload');
  params.set('tipo', 'eq.telegram_comando');
  params.set('created_at', `gte.${since}`);
  params.set('order', 'created_at.asc');
  params.set('limit', String(limit));
  const res = await fetch(`${SB_URL}/rest/v1/captador_eventos?${params}`, { headers: svcHeaders() });
  if (!res.ok) {
    const t = await res.text();
    if (/captador_eventos|42P01/i.test(t)) return { ok: false, error: 'captador_eventos no existe' };
    throw new Error(t);
  }
  const rows = await res.json();
  const out = { processed: 0, sent: 0, skipped: 0, errors: [] };

  for (const row of rows || []) {
    const p = row.payload || {};
    if (p.panel_telegram_sent) {
      out.skipped++;
      continue;
    }
    const msg = p.message;
    const intent = p.intent || '';
    if (!msg || !/hoy_toca/i.test(intent)) {
      out.skipped++;
      continue;
    }
    out.processed++;
    const tg = await sendTelegramOpsMessage(msg);
    const patch = {
      payload: { ...p, panel_telegram_sent: !!tg.ok, panel_telegram_at: new Date().toISOString(), panel_telegram_error: tg.error || null },
    };
    const up = await fetch(`${SB_URL}/rest/v1/captador_eventos?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: svcHeaders('return=minimal'),
      body: JSON.stringify(patch),
    });
    if (!up.ok) out.errors.push(await up.text());
    else if (tg.ok) out.sent++;
    else out.errors.push(tg.error || 'telegram fail');
  }
  return { ok: true, ...out };
}