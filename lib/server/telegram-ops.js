/**
 * Mensajes Telegram operaciones — chat id auto desde Supabase (sin configurar Vercel).
 */
import { getTelegramOpsChatId, rememberTelegramOpsChat } from './private-integrations.js';

export function telegramToken() {
  return process.env.ALFREDO_TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || null;
}

export async function telegramOpsConfigured() {
  const token = telegramToken();
  const chatId = await getTelegramOpsChatId();
  return { ok: !!(token && chatId), token: !!token, chatId: !!chatId };
}

export async function sendTelegramOpsMessage(text, opts = {}) {
  const token = telegramToken();
  if (!token) {
    return {
      ok: false,
      skipped: true,
      error: 'Token Telegram no en servidor (webhook Alfredo debería tenerlo).',
    };
  }
  let chatId = opts.chatId || (await getTelegramOpsChatId());
  if (!chatId) {
    return {
      ok: false,
      skipped: true,
      needBotPing: true,
      error:
        'Escribe cualquier mensaje al bot @Alfredo_nuevahabitat_bot en Telegram una vez; el panel guardará el chat y las órdenes llegarán solas.',
    };
  }
  const body = {
    chat_id: chatId,
    text: String(text || '').slice(0, 4000),
    disable_web_page_preview: true,
  };
  if (opts.parseMode) body.parse_mode = opts.parseMode;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
  }
  return { ok: true, messageId: data.result?.message_id, chat_id: chatId };
}