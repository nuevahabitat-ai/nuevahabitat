/**
 * Key-value service role (tabla private_integrations) — sin env extra para ops chat.
 */
import { SB_URL, svcHeaders } from './supabase-server.js';

const OPS_CHAT_KEY = 'telegram_ops_chat_id';
const OPS_CHAT_ALFREDO_KEY = 'telegram_ops_chat_id_alfredo';

export async function getPrivateIntegration(key) {
  const res = await fetch(
    `${SB_URL}/rest/v1/private_integrations?key=eq.${encodeURIComponent(key)}&select=value,updated_at&limit=1`,
    { headers: svcHeaders() },
  );
  if (!res.ok) {
    if (/private_integrations|42P01|does not exist/i.test(await res.text())) return null;
    return null;
  }
  const rows = await res.json();
  return rows?.[0]?.value ?? null;
}

export async function setPrivateIntegration(key, value) {
  const row = { key, value: String(value), updated_at: new Date().toISOString() };
  const res = await fetch(`${SB_URL}/rest/v1/private_integrations`, {
    method: 'POST',
    headers: svcHeaders('resolution=merge-duplicates,return=minimal'),
    body: JSON.stringify(row),
  });
  if (!res.ok && /42P01|does not exist/i.test(await res.text())) return { ok: false, missingTable: true };
  return { ok: res.ok };
}

export async function getTelegramOpsChatId() {
  return (
    (await getPrivateIntegration(OPS_CHAT_KEY)) ||
    (await getPrivateIntegration(OPS_CHAT_ALFREDO_KEY)) ||
    process.env.ALFREDO_OPS_CHAT_ID ||
    process.env.CAPTADOR_OPS_CHAT_ID ||
    process.env.TELEGRAM_CHAT_ID ||
    null
  );
}

export async function rememberTelegramOpsChat(chatId, source = 'alfredo') {
  if (chatId == null || chatId === '') return;
  const id = String(chatId);
  await setPrivateIntegration(OPS_CHAT_KEY, id);
  if (source === 'alfredo') await setPrivateIntegration(OPS_CHAT_ALFREDO_KEY, id);
}