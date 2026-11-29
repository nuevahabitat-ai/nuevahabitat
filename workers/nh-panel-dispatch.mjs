#!/usr/bin/env node
/**
 * Contabo / Davo: node workers/nh-panel-dispatch.mjs
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NH_PANEL_API_KEY, NH_BASE_URL,
 *      ALFREDO_TELEGRAM_BOT_TOKEN (+ chat desde private_integrations o TELEGRAM_OPS_CHAT_ID)
 *
 * Ejecuta WA real con su módulo Meta; aquí: marca eventos y Telegram hoy_toca.
 */
const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const NH = (process.env.NH_BASE_URL || 'https://www.nuevahabitat.com').replace(/\/$/, '');
const API = process.env.NH_PANEL_API_KEY;

if (!SB || !KEY) {
  console.error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const headers = (extra = {}) => ({
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
  ...extra,
});

async function sbGet(path) {
  const res = await fetch(`${SB}/rest/v1/${path}`, { headers: headers() });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function sbPatch(path, body) {
  const res = await fetch(`${SB}/rest/v1/${path}`, {
    method: 'PATCH',
    headers: headers({ Prefer: 'return=minimal' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
}

async function nhNotify(action, body) {
  if (!API) return null;
  const res = await fetch(`${NH}/api/notify?__action=${action}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({}));
}

async function getChatId() {
  const rows = await sbGet('private_integrations?key=eq.telegram_ops_chat_id&select=value&limit=1');
  return rows?.[0]?.value || process.env.ALFREDO_OPS_CHAT_ID || process.env.TELEGRAM_CHAT_ID;
}

async function sendTelegram(text) {
  const token = process.env.ALFREDO_TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const chatId = await getChatId();
  if (!token || !chatId) return { ok: false, error: 'token o chat_id' };
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000) }),
  });
  const d = await res.json();
  return d.ok ? { ok: true } : { ok: false, error: d.description };
}

async function tick() {
  const since = new Date(Date.now() - 72 * 3600000).toISOString();
  const events = await sbGet(
    `captador_eventos?tipo=in.(panel_dispatch_wa,telegram_comando)&created_at=gte.${since}&order=created_at.asc&limit=50&select=id,tipo,payload,created_at`,
  );

  for (const ev of events) {
    const p = ev.payload || {};
    if (p.vps_processed) continue;

    if (ev.tipo === 'telegram_comando' && /hoy_toca/i.test(p.intent || '') && p.message && !p.panel_telegram_sent) {
      const tg = await sendTelegram(p.message);
      await sbPatch(`captador_eventos?id=eq.${ev.id}`, {
        payload: { ...p, panel_telegram_sent: tg.ok, vps_telegram: true },
      });
      console.log('hoy_toca telegram', tg.ok ? 'ok' : tg.error);
    }

    if (ev.tipo === 'panel_dispatch_wa' && p.messages?.length) {
      // TODO Davo: enviar cada p.messages[i] con cliente WA Captador
      // Tras cada envío:
      // await nhNotify('admin-comprador-seguimiento-bot', { comprador_id, comentario, agent: 'alfredo' });
      console.log(
        'panel_dispatch_wa',
        ev.id,
        'mensajes:',
        p.messages.length,
        '— conectar envío WA en Captador aquí',
      );
      if (process.env.NH_PANEL_WA_DRY_RUN !== '1' && API) {
        // Marcar solo si realmente envía WA; con DRY_RUN=1 no marca
      } else {
        await sbPatch(`captador_eventos?id=eq.${ev.id}`, {
          payload: { ...p, vps_seen: new Date().toISOString() },
        });
      }
    }
  }
}

await tick();
console.log('tick ok', new Date().toISOString());