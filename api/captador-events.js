/**
 * POST /api/captador-events — ingesta de eventos VPS Captador (José · Javier · Alfredo)
 * Auth: Bearer NH_PANEL_API_KEY (mismo que /api/compradores)
 * Alternativa legacy: /api/notify?__action=captador-events-ingest
 */
import { verifyPanelApiKey, checkRateLimit } from '../lib/server/panel-api-auth.js';
import { ingestCaptadorEvents } from '../lib/server/captador-events-api.js';
import { SB_SERVICE } from '../lib/server/supabase-server.js';

function json(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Método no permitido' });

  if (!SB_SERVICE) {
    return json(res, 503, { ok: false, error: 'Supabase service role no configurado' });
  }

  const auth = verifyPanelApiKey(req);
  if (!auth.ok) {
    const secret = process.env.CRON_SECRET;
    const bearer = req.headers?.authorization || req.headers?.Authorization || '';
    if (!secret || bearer !== `Bearer ${secret}`) {
      return json(res, auth.status || 401, { ok: false, error: auth.error || 'No autorizado' });
    }
  } else {
    const rate = checkRateLimit(req);
    if (!rate.ok) return json(res, rate.status, { ok: false, error: rate.error });
  }

  const body = req.body || {};
  const events = Array.isArray(body.events) ? body.events : body.agent ? [body] : [];

  try {
    const result = await ingestCaptadorEvents(events);
    if (!result.ok) return json(res, result.errores?.length ? 400 : 500, result);
    return json(res, 201, result);
  } catch (err) {
    console.error('captador-events:', err.message || err);
    return json(res, 500, { ok: false, error: err.message || 'Error al ingestar eventos' });
  }
}