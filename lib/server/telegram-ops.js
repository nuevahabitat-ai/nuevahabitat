/**
 * Mensajes Telegram operaciones (lista alarmas Alfredo, avisos panel).
 */
export function telegramOpsConfigured() {
  const token = process.env.ALFREDO_TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const chatId =
    process.env.ALFREDO_OPS_CHAT_ID ||
    process.env.CAPTADOR_OPS_CHAT_ID ||
    process.env.ALFREDO_TELEGRAM_CHAT_ID ||
    process.env.TELEGRAM_CHAT_ID;
  return { ok: !!(token && chatId), token: !!token, chatId: !!chatId };
}

export async function sendTelegramOpsMessage(text, opts = {}) {
  const token = process.env.ALFREDO_TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const chatId =
    opts.chatId ||
    process.env.ALFREDO_OPS_CHAT_ID ||
    process.env.CAPTADOR_OPS_CHAT_ID ||
    process.env.ALFREDO_TELEGRAM_CHAT_ID ||
    process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    const miss = [!token ? 'bot token' : null, !chatId ? 'chat id' : null].filter(Boolean).join(' y ');
    return {
      ok: false,
      skipped: true,
      error: `Telegram ops no configurado (${miss}). Añade en Vercel: ALFREDO_TELEGRAM_BOT_TOKEN + ALFREDO_OPS_CHAT_ID (o TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID).`,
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
  return { ok: true, messageId: data.result?.message_id };
}