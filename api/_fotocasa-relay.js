/**
 * Relay de DESCUBRIMIENTO de Fotocasa para el captador (VPS bloqueado por
 * CloudFront/WAF; la IP de Vercel sí puede leer fotocasa.es).
 *
 * Modos (POST JSON):
 *   { mode: "lista", url: "<listado fotocasa>", page: 1 }
 *     -> { ok: true,
 *          urls: [{ url, titulo, precio, zona, municipio,
 *                   tipo: "piso"|"local", operacion: "venta"|"alquiler",
 *                   particular: true|false }],
 *          nextPage: null }  // el módulo /pl no pagina particulares
 *     Admite también `html` (HTML del listado ya descargado por el captador).
 *
 *   { mode: "ficha", url: "<detalle /d>" }
 *     -> { ok: true, data: { ...mismos campos que import-particular } }
 *
 * Listados admitidos (particulares = segmento `/particulares/` + sufijo `/pl`):
 *   /es/comprar/viviendas/{municipio}/[particulares/]todas-las-zonas/{pl|l}[/N]
 *   /es/comprar/locales/{municipio}/[particulares/]todas-las-zonas/{pl|l}[/N]
 *   /es/alquiler/viviendas/{municipio}/[particulares/]todas-las-zonas/{pl|l}[/N]
 *   /es/alquiler/locales/{municipio}/[particulares/]todas-las-zonas/{pl|l}[/N]
 *   (también el alias `/es/comprar/viviendas/particulares/{municipio}/.../pl` que
 *    usa el captador para viviendas de venta).
 *
 * Vive en api/_fotocasa-relay.js (el "_" evita contar como función Hobby) y
 * se expone como /api/notify?__action=fotocasa-relay (+ rewrite /api/fotocasa-relay).
 *
 * No toca import-particular: solo reutiliza parseFromHtml / parseNumber.
 */
import { parseFromHtml, parseNumber, trimText } from './import-particular.js';

const FOTOCASA_HOSTS = new Set(['www.fotocasa.es', 'fotocasa.es']);
const FOTOCASA_ORIGIN = 'https://www.fotocasa.es';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/** Mismos headers que import-particular (pasan el WAF desde Vercel). */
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

/** Tipos de detalle: vivienda (piso, atico, duplex…) y local comercial. */
const DETAIL_TYPES = 'vivienda|local-comercial';
const DETAIL_PATH_RE = new RegExp(`/es/(comprar|alquiler)/(${DETAIL_TYPES})/[^?#]*/(\\d{5,12})/d/?$`, 'i');

/** Listado: comprar|alquiler + viviendas|locales + [particulares/]municipio + zona + pl|l. */
const LIST_PATH_RE = /^\/es\/(comprar|alquiler)\/(viviendas|locales)\/(?:particulares\/)?[^/]+\/[^/]+\/(?:pl|l)(?:\/\d+)?\/?$/i;

const cache = new Map();
const rateBuckets = new Map();

function json(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(status).json(body);
}

export function resetFotocasaRelayState() {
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

function fotocasaHost(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && FOTOCASA_HOSTS.has(u.hostname.toLowerCase());
  } catch (_) {
    return false;
  }
}

export function isFotocasaListUrl(url) {
  if (!fotocasaHost(url)) return false;
  try {
    return LIST_PATH_RE.test(new URL(url).pathname);
  } catch (_) {
    return false;
  }
}

/**
 * Algunos listados devuelven 404 en Fotocasa (p.ej. /locales/.../pl):
 * se prueban variantes: cambiar pl<->l y/o añadir/quitar el segmento
 * `/particulares/` (que es el que devuelve solo anuncios de particulares).
 */
export function fotocasaListFallbackUrls(url) {
  try {
    const u = new URL(String(url));
    const candidates = [];
    const add = (path) => {
      const full = `${u.origin}${path}${u.search}`;
      if (path !== u.pathname && !candidates.includes(full)) candidates.push(full);
    };
    const flip = (p) => (/\/(pl)(\/\d+)?\/?$/i.test(p)
      ? p.replace(/\/(pl)(\/\d+)?\/?$/i, '/l$2')
      : p.replace(/\/(l)(\/\d+)?\/?$/i, '/pl$2'));
    const withPart = (p, on) => {
      if (on && !/\/particulares\//i.test(p)) {
        return p.replace(/^\/(es\/(?:comprar|alquiler)\/(?:viviendas|locales))(\/[^/]+\/[^/]+\/(?:pl|l)(?:\/\d+)?\/?)$/i, '/$1/particulares$2');
      }
      if (!on && /\/particulares\//i.test(p)) return p.replace(/\/particulares\//i, '/');
      return p;
    };
    add(flip(u.pathname));
    add(withPart(u.pathname, !/\/particulares\//i.test(u.pathname)));
    add(flip(withPart(u.pathname, !/\/particulares\//i.test(u.pathname))));
    return candidates;
  } catch (_) {
    return [];
  }
}

export function isFotocasaDetailUrl(url) {
  if (!fotocasaHost(url)) return false;
  try {
    return DETAIL_PATH_RE.test(new URL(url).pathname);
  } catch (_) {
    return false;
  }
}

/** Fotocasa pagina el listado de particulares en el path `/pl/N`, no en `?page=N`. */
export function buildListUrl(url, page) {
  const u = new URL(String(url));
  u.hash = '';
  u.searchParams.delete('page');
  u.searchParams.delete('pageNumber');
  let path = u.pathname.replace(/\/+$/, '');
  path = path.replace(/\/\d+$/, '');
  const p = Math.max(1, parseInt(page, 10) || 1);
  if (p > 1) path = `${path}/${p}`;
  u.pathname = path;
  const qs = u.searchParams.toString();
  u.search = qs ? `?${qs}` : '';
  return u.toString();
}

function absoluteUrl(href) {
  const h = String(href || '').trim().replace(/&amp;/g, '&');
  if (!h) return '';
  if (h.startsWith('//')) return `https:${h}`;
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith('/')) return `${FOTOCASA_ORIGIN}${h}`;
  return `${FOTOCASA_ORIGIN}/${h}`;
}

function canonicalizeDetailUrl(href) {
  const abs = absoluteUrl(String(href || '').split('#')[0]);
  if (!abs) return '';
  try {
    const u = new URL(abs);
    u.hash = '';
    u.search = '';
    const host = u.hostname.toLowerCase();
    if (host !== 'fotocasa.es' && host !== 'www.fotocasa.es') return '';
    if (host === 'fotocasa.es') u.hostname = 'www.fotocasa.es';
    const path = u.pathname.replace(/\/+$/, '');
    if (!DETAIL_PATH_RE.test(path)) return '';
    u.pathname = path;
    return u.toString();
  } catch (_) {
    return '';
  }
}

function listingIdFromUrl(url) {
  const m = String(url || '').match(/\/(\d{5,12})\/d\/?$/i);
  return m ? m[1] : '';
}

/** tipo: "local" | "piso" (vivienda); se deduce del path de detalle o del buildingType. */
export function tipoFromDetailUrl(url) {
  const m = String(url || '').match(/\/es\/(?:comprar|alquiler)\/([a-z-]+)\//i);
  return m && /^local/i.test(m[1]) ? 'local' : 'piso';
}

function tipoFromBuilding(buildingType, subtype, url) {
  const bt = String(buildingType || '').toLowerCase();
  const st = String(subtype || '').toLowerCase();
  if (/business|commercial|local|industrial|warehouse/.test(bt)) return 'local';
  if (/flat|apartment|house|chalet|duplex|attic|penthouse|studio|garage/.test(bt)) return 'piso';
  if (st) return 'piso';
  return tipoFromDetailUrl(url);
}

function operacionFromUrl(url) {
  const m = String(url || '').match(/\/es\/(comprar|alquiler)\//i);
  return m && m[1].toLowerCase() === 'alquiler' ? 'alquiler' : 'venta';
}

/**
 * ¿Anunciante particular? En las fichas, el aviso es el bloque visible
 * `Anuncio Particular` (clase `re-FormContactDetailAside-particularName`).
 * Ojo: el diccionario i18n de todas las páginas contiene la cadena
 * `Anuncio Particular` / `ADVERTISER_PARTICULAR`, así que NO sirve buscar
 * el texto suelto: hay que mirar el bloque real o el `clientTypeId`.
 */
export function isParticularFromHtml(html) {
  const s = String(html || '');
  return /re-FormContactDetailAside-particularName[^>]*>[\s\S]{0,200}?Anuncio\s+Particular/i.test(s);
}

function extractEmbeddedSearch(html) {
  const scripts = String(html || '').matchAll(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of scripts) {
    try {
      const data = JSON.parse(block[1]);
      if (data?.initialSearch?.result) return data.initialSearch;
    } catch (_) { /* siguiente bloque */ }
  }
  return null;
}

function listingFromEstate(item) {
  if (!item || typeof item !== 'object') return null;
  const href = item.detail?.['es-ES']
    || item.detailWithParams?.['es-ES']
    || item.detailUrl
    || '';
  const url = canonicalizeDetailUrl(href);
  if (!url) return null;
  const addr = item.address || {};
  const precioRaw = item.rawPrice != null ? Number(item.rawPrice) : parseNumber(item.price);
  const precio = Number.isFinite(precioRaw) ? precioRaw : null;
  const particular = item.clientTypeId === 1
    || item.clientType === 'private'
    || item.clientType === 'particular'
    || String(item.clientType || '').toLowerCase() === 'particular';
  return {
    url,
    titulo: trimText(item.location || item.titleLocation || ''),
    precio,
    zona: trimText(addr.neighborhood || addr.upperLevel || addr.district || ''),
    municipio: trimText(addr.municipality || addr.city || addr.locality || ''),
    tipo: tipoFromBuilding(item.buildingType, item.buildingSubtype, url),
    operacion: operacionFromUrl(url),
    particular,
  };
}

function listingsFromHrefs(html) {
  const out = [];
  const seen = new Set();
  const re = new RegExp(`(?:https?:\\/\\/(?:www\\.)?fotocasa\\.es)?(\\/es\\/(?:comprar|alquiler)\\/(?:${DETAIL_TYPES})\\/[^"'?\\s]+\\/\\d{5,12}\\/d)`, 'gi');
  let m;
  while ((m = re.exec(String(html || '')))) {
    const url = canonicalizeDetailUrl(m[1]);
    const id = listingIdFromUrl(url);
    if (!url || !id || seen.has(id)) continue;
    seen.add(id);
    const slug = url.match(/\/(?:vivienda|local-comercial)\/([^/]+)\//i)?.[1] || '';
    out.push({
      url,
      titulo: '',
      precio: null,
      zona: '',
      municipio: slug.replace(/-/g, ' '),
      tipo: tipoFromDetailUrl(url),
      operacion: operacionFromUrl(url),
      particular: isParticularFromHtml(html),
    });
  }
  return out;
}

/**
 * Extrae anuncios de un HTML de listado Fotocasa.
 * Prefiere `initialSearch.result.realEstates` (particulares). Si el JSON
 * está presente, NO mezcla `agencyRealEstates` ni `resultsV2.items`.
 */
export function parseFotocasaListingHtml(html, { page } = {}) {
  const search = extractEmbeddedSearch(html);
  const currentPage = Math.max(1, parseInt(page, 10) || search?.params?.pageNumber || 1);
  let urls = [];

  if (search?.result) {
    const reales = Array.isArray(search.result.realEstates) ? search.result.realEstates : [];
    const seen = new Set();
    for (const item of reales) {
      const row = listingFromEstate(item);
      if (!row) continue;
      const id = listingIdFromUrl(row.url);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      urls.push(row);
    }
  } else {
    urls = listingsFromHrefs(html);
  }

  /**
   * El listado `/particulares/.../pl` es un módulo fijo de ~15 particulares.
   * `/pl/N` pagina el bloque de agencias (`resultsV2`), no `realEstates`.
   * Devolver nextPage aquí haría que el captador reimportara los mismos 15.
   */
  return { urls, nextPage: null, page: currentPage };
}

async function fetchFotocasa(url) {
  return fetch(url, {
    headers: FETCH_HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function errorForStatus(status) {
  if (status === 403 || status === 429) {
    return { http: 502, error: 'fotocasa_403' };
  }
  if (status === 404) {
    return { http: 404, error: 'fotocasa_404' };
  }
  return { http: 502, error: `fotocasa_${status}` };
}

async function handleLista(body) {
  const url = String(body.url || '').trim();
  if (!isFotocasaListUrl(url)) {
    return { http: 400, body: { ok: false, error: 'url debe ser un listado https://www.fotocasa.es/es/{comprar|alquiler}/{viviendas|locales}/.../todas-las-zonas/{pl|l}' } };
  }
  const page = Math.max(1, parseInt(body.page, 10) || 1);
  const fetchUrl = buildListUrl(url, page);

  // HTML ya descargado por quien llama (evita otro fetch)
  if (typeof body.html === 'string' && body.html.trim().length > 200) {
    const parsed = parseFotocasaListingHtml(body.html, { page });
    return { http: 200, body: { ok: true, urls: parsed.urls, nextPage: parsed.nextPage } };
  }

  const cacheKey = `lista:${fetchUrl}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let response;
  try {
    response = await fetchFotocasa(fetchUrl);
    // Fotocasa devuelve 404 en /locales/.../pl: probar variantes /l (sin /particulares/).
    if (response.status === 404) {
      for (const alt of fotocasaListFallbackUrls(fetchUrl)) {
        const r2 = await fetchFotocasa(alt);
        if (r2.ok) { response = r2; break; }
      }
    }
  } catch (err) {
    const out = { http: 504, body: { ok: false, error: `fotocasa_timeout` } };
    if (/timeout|aborted|AbortError/i.test(String(err && err.name || err.message || err))) {
      return out;
    }
    return { http: 504, body: { ok: false, error: `no se pudo contactar con fotocasa (${err.message || err})` } };
  }

  if (!response.ok) {
    const e = errorForStatus(response.status);
    const out = { http: e.http, body: { ok: false, error: e.error } };
    cacheSet(cacheKey, out);
    return out;
  }

  const html = await response.text();
  const parsed = parseFotocasaListingHtml(html, { page });
  const out = {
    http: 200,
    body: {
      ok: true,
      urls: parsed.urls,
      nextPage: parsed.nextPage,
    },
  };
  cacheSet(cacheKey, out);
  return out;
}

async function handleFicha(body) {
  const url = String(body.url || '').trim();
  if (!isFotocasaDetailUrl(url)) {
    return { http: 400, body: { ok: false, error: 'url debe ser un detalle https://www.fotocasa.es/es/{comprar|alquiler}/{vivienda|local-comercial}/.../ID/d' } };
  }
  const fetchUrl = canonicalizeDetailUrl(url) || url;
  const cacheKey = `ficha:${fetchUrl}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let response;
  try {
    response = await fetchFotocasa(fetchUrl);
  } catch (err) {
    if (/timeout|aborted|AbortError/i.test(String(err && err.name || err.message || err))) {
      return { http: 504, body: { ok: false, error: 'fotocasa_timeout' } };
    }
    return { http: 504, body: { ok: false, error: `no se pudo contactar con fotocasa (${err.message || err})` } };
  }

  if (!response.ok) {
    const e = errorForStatus(response.status);
    const out = { http: e.http, body: { ok: false, error: e.error } };
    cacheSet(cacheKey, out);
    return out;
  }

  const html = await response.text();
  const data = parseFromHtml(html, 'fotocasa', fetchUrl);
  const out = { http: 200, body: { ok: true, data } };
  cacheSet(cacheKey, out);
  return out;
}

export async function handleFotocasaRelay(req, res, body) {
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
    console.error('fotocasa-relay:', err && err.message ? err.message : err);
    return json(res, 500, { ok: false, error: 'error interno del relay' });
  }
}

export default async function handler(req, res) {
  return handleFotocasaRelay(req, res, req.body || {});
}
