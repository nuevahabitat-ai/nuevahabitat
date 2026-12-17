/**
 * Relay de DESCUBRIMIENTO + PARSER de yaencontre (particulares) para el captador.
 *
 * yaencontre está detrás de Cloudflare: VPS → 403 "Just a moment...", Vercel → challenge.
 * Un navegador real SÍ pasa Cloudflare (cf_clearance). Por eso el relay:
 *   - acepta `html` ya renderizado por el navegador del crawler (no toca la red), o
 *   - intenta fetch directo y, si hay challenge, responde { ok:false, error:"yaencontre_cf" }.
 *
 * Modos (POST JSON en /api/notify?__action=yaencontre-relay o /api/yaencontre-relay):
 *
 *   { mode:"lista", url:"https://www.yaencontre.com/venta/pisos/barcelona/e-particulares", page:1 }
 *     → { ok:true, urls:[{ url, titulo, precio, zona, municipio, m2, habitaciones, banos, descripcion }], nextPage:2|null }
 *     También admite { mode:"lista", municipio:"l-hospitalet-de-llobregat", page:1 }.
 *
 *   { mode:"ficha", url:"<detalle /venta/piso/inmueble-...>" }
 *     → { ok:true, data:{ ...campos import-particular, telefono, telefono_motivo } }
 *
 *   { mode:"ficha", html:"<html renderizado>", url?, telefono?:"" }  → parsea sin red.
 *
 * Rate limit 30 req/min por IP y cache 5 min por URL.
 * Vive en api/_yaencontre-relay.js (el "_" evita contar como función Hobby).
 */
import {
  YAENCONTRE_MUNICIPIOS,
  buildListUrl,
  resolveMunicipioSlug,
  buildCityListUrl,
  canonicalizeDetailUrl,
  listingRefFromUrl,
  parseYaencontreListingHtml,
  isYaencontreChallenge,
  parseYaencontreFicha,
  normalizeSpanishPhone,
} from './_yaencontre-parse.js';

export {
  YAENCONTRE_MUNICIPIOS,
  buildListUrl,
  resolveMunicipioSlug,
  buildCityListUrl,
  canonicalizeDetailUrl,
  listingRefFromUrl,
  parseYaencontreListingHtml,
  isYaencontreChallenge,
  parseYaencontreFicha,
  normalizeSpanishPhone,
};

const YAENCONTRE_HOSTS = new Set(['www.yaencontre.com', 'yaencontre.com']);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FETCH_HEADERS = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  Referer: 'https://www.google.com/',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'cross-site',
  'Upgrade-Insecure-Requests': '1',
};

const TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;

const DETAIL_PATH_RE = /^\/(?:venta|alquiler)\/[a-z-]+\/inmueble-[a-z0-9_]+(?:\/[a-z0-9-]+)?\/?$/i;
const LIST_PATH_RE = /^\/(?:venta|alquiler)\/[a-z-]+\/[^/]+\/e-particulares(?:\/pag-\d+)?\/?$/i;

const cache = new Map();
const rateBuckets = new Map();

function json(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(status).json(body);
}

export function resetYaencontreRelayState() {
  cache.clear();
  rateBuckets.clear();
}

function clientIp(req) {
  return req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim()
    || req?.headers?.['x-real-ip']
    || req?.socket?.remoteAddress
    || 'unknown';
}

function checkRelayRateLimit(req) {
  const ip = clientIp(req);
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (bucket.count > RATE_MAX) return { ok: false };
  return { ok: true };
}

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function yaencontreHost(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && YAENCONTRE_HOSTS.has(u.hostname.toLowerCase());
  } catch (_) {
    return false;
  }
}

export function isYaencontreListUrl(url) {
  if (!yaencontreHost(url)) return false;
  try {
    return LIST_PATH_RE.test(new URL(url).pathname);
  } catch (_) {
    return false;
  }
}

export function isYaencontreDetailUrl(url) {
  if (!yaencontreHost(url)) return false;
  try {
    return DETAIL_PATH_RE.test(new URL(url).pathname);
  } catch (_) {
    return false;
  }
}

async function fetchYaencontre(url) {
  return fetch(url, {
    headers: FETCH_HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function handleLista(body) {
  let url = String(body.url || '').trim();
  // Aceptar también { municipio, page } además de { url, page }
  if (!url && body.municipio) {
    url = buildCityListUrl(body.municipio, Math.max(1, parseInt(body.page, 10) || 1));
  }
  if (!isYaencontreListUrl(url)) {
    return { http: 400, body: { ok: false, error: 'url debe ser un listado https://www.yaencontre.com/venta/pisos/{municipio}/e-particulares' } };
  }
  const page = Math.max(1, parseInt(body.page, 10) || 1);
  const fetchUrl = buildListUrl(url, page);

  // HTML ya renderizado por un navegador que pasó Cloudflare → parsear sin red
  const htmlProvided = typeof body.html === 'string' && body.html.trim().length > 200;
  if (htmlProvided) {
    if (isYaencontreChallenge(body.html)) {
      return { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    }
    const parsed = parseYaencontreListingHtml(body.html, { page });
    return { http: 200, body: { ok: true, urls: parsed.urls, nextPage: parsed.nextPage } };
  }

  const cacheKey = `lista:${fetchUrl}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let response;
  try {
    response = await fetchYaencontre(fetchUrl);
  } catch (err) {
    if (/timeout|aborted|AbortError/i.test(String((err && err.name) || (err && err.message) || err))) {
      return { http: 504, body: { ok: false, error: 'yaencontre_timeout' } };
    }
    return { http: 504, body: { ok: false, error: `no se pudo contactar con yaencontre (${err.message || err})` } };
  }

  if (response.status === 403 || response.status === 429) {
    const out = { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    cacheSet(cacheKey, out);
    return out;
  }
  if (response.status === 404) {
    const out = { http: 404, body: { ok: false, error: 'yaencontre_404' } };
    cacheSet(cacheKey, out);
    return out;
  }
  if (!response.ok) {
    return { http: 502, body: { ok: false, error: `yaencontre_${response.status}` } };
  }

  const html = await response.text();
  if (isYaencontreChallenge(html)) {
    const out = { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    cacheSet(cacheKey, out);
    return out;
  }

  const parsed = parseYaencontreListingHtml(html, { page });
  const out = {
    http: 200,
    body: { ok: true, urls: parsed.urls, nextPage: parsed.nextPage },
  };
  cacheSet(cacheKey, out);
  return out;
}

async function handleFicha(body) {
  let url = String(body.url || '').trim();
  const htmlProvided = typeof body.html === 'string' && body.html.trim().length > 200;
  if (!url && htmlProvided) {
    // Permitir solo html si trae canonical / og:url
    const canon = (String(body.html).match(/rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) || [])[1]
      || (String(body.html).match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i) || [])[1];
    if (canon) url = canon;
  }
  if (!isYaencontreDetailUrl(url)) {
    return { http: 400, body: { ok: false, error: 'url debe ser un detalle https://www.yaencontre.com/venta/piso/inmueble-...' } };
  }
  const fetchUrl = canonicalizeDetailUrl(url) || url;

  // HTML ya renderizado por un navegador que pasó Cloudflare → no tocamos la red
  if (htmlProvided) {
    if (isYaencontreChallenge(body.html)) {
      return { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    }
    const data = parseYaencontreFicha(body.html, fetchUrl, { telefono: body.telefono, telefono_motivo: body.telefono_motivo });
    const out = { http: 200, body: { ok: true, data } };
    cacheSet(`ficha:${fetchUrl}`, out);
    return out;
  }

  const cacheKey = `ficha:${fetchUrl}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let response;
  try {
    response = await fetchYaencontre(fetchUrl);
  } catch (err) {
    if (/timeout|aborted|AbortError/i.test(String((err && err.name) || (err && err.message) || err))) {
      return { http: 504, body: { ok: false, error: 'yaencontre_timeout' } };
    }
    return { http: 504, body: { ok: false, error: `no se pudo contactar con yaencontre (${err.message || err})` } };
  }

  if (response.status === 403 || response.status === 429) {
    const out = { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    cacheSet(cacheKey, out);
    return out;
  }
  if (response.status === 404) {
    const out = { http: 404, body: { ok: false, error: 'yaencontre_404' } };
    cacheSet(cacheKey, out);
    return out;
  }
  if (!response.ok) {
    return { http: 502, body: { ok: false, error: `yaencontre_${response.status}` } };
  }

  const html = await response.text();
  if (isYaencontreChallenge(html)) {
    const out = { http: 502, body: { ok: false, error: 'yaencontre_cf' } };
    cacheSet(cacheKey, out);
    return out;
  }

  const data = parseYaencontreFicha(html, fetchUrl, { telefono: body.telefono, telefono_motivo: body.telefono_motivo });
  const out = { http: 200, body: { ok: true, data } };
  cacheSet(cacheKey, out);
  return out;
}

export async function handleYaencontreRelay(req, res, body) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'Método no permitido' });
  }

  if (!checkRelayRateLimit(req).ok) {
    return json(res, 429, { ok: false, error: 'rate_limit' });
  }

  const data = body || {};
  const mode = String(data.mode || '').trim().toLowerCase();

  try {
    if (mode === 'lista') {
      const out = await handleLista(data);
      return json(res, out.http, out.body);
    }
    if (mode === 'ficha') {
      const out = await handleFicha(data);
      return json(res, out.http, out.body);
    }
    return json(res, 400, { ok: false, error: 'mode debe ser "lista" o "ficha"' });
  } catch (err) {
    console.error('yaencontre-relay:', err && err.message ? err.message : err);
    return json(res, 500, { ok: false, error: 'error interno del relay' });
  }
}

export default async function handler(req, res) {
  return handleYaencontreRelay(req, res, req.body || {});
}
