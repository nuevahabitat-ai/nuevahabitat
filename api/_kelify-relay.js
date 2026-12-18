/**
 * Relay de Kelify para el "captador" (VPS con la IP bloqueada por el WAF de
 * kelify.com). La IP de Vercel NO está bloqueada, así que este endpoint hace
 * de puente: lista y lee anuncios de Kelify y devuelve JSON.
 *
 * Modos (POST, cuerpo JSON):
 *   { mode: "lista", city: "barcelona", page: 1 }
 *     -> { ok: true, listings: [ { url, titulo, precio, m2, habitaciones,
 *          banos, publicado, cardText } ] }
 *   { mode: "ficha", url: "https://www.kelify.com/...", email?, password? }
 *     -> { ok: true, data: { url, titulo, precio, m2, habitaciones, banos,
 *          ascensor, planta, exterior, zona, barrio, distrito, municipio,
 *          direccion, contacto_nombre, telefono, email, descripcion,
 *          imagen_url, publicado, tipo, paywall } }
 *
 * El login de Kelify es opcional: si llegan email+password se inicia sesión
 * (POST de Phoenix) y la ficha se pide con la cookie de sesión para sacar el
 * teléfono; si el login falla se sigue en anónimo y se marca paywall.
 *
 * NOTA DE DESPLIEGUE: el repo está en el límite de Vercel Hobby (12/12
 * funciones serverless) y CI lo comprueba (scripts/check-vercel-function-count.mjs).
 * Por eso este módulo vive en api/_kelify-relay.js (los ficheros con "_" no
 * cuentan como función) y se expone como /api/kelify-relay mediante el rewrite
 * de vercel.json hacia /api/notify?__action=kelify-relay.
 */
import {
  parseFromHtml,
  parseNumber,
  decodeHtml,
  trimText,
} from './import-particular.js';

const KELIFY_HOSTS = new Set(['www.kelify.com', 'kelify.com']);
const KELIFY_ORIGIN = 'https://www.kelify.com';
// Host canónico de Kelify: www.kelify.com redirige (301) a kelify.com.
// Hay que pedir las fichas ahí para que viaje la cookie de sesión.
const KELIFY_CANONICAL = 'https://kelify.com';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const BROWSER_HEADERS = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'Upgrade-Insecure-Requests': '1',
};

const TIMEOUT_MS = 18000;
const SESSION_TTL_MS = 25 * 60 * 1000;

/** Sesiones de Kelify en memoria del módulo (clave: email). TTL ~25 min. */
const sessionCache = new Map();

/* ─────────────────────────── utilidades ─────────────────────────── */

function json(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(status).json(body);
}

function stripTags(html) {
  return decodeHtml(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compara textos ignorando mayúsculas, acentos y separadores. */
function normKey(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Normaliza un href relativo de Kelify a URL absoluta con el host correcto. */
function absoluteUrl(href) {
  const h = String(href || '').trim();
  if (!h) return '';
  if (h.startsWith('//')) return `https:${h}`;
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith('/')) return `${KELIFY_ORIGIN}${h}`;
  return `${KELIFY_ORIGIN}/${h}`;
}

/** www.kelify.com -> kelify.com (evita el 301 y conserva la cookie de sesión). */
function canonicalUrl(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.hostname.toLowerCase() === 'www.kelify.com') {
      u.hostname = 'kelify.com';
      return u.toString();
    }
  } catch (_) { /* se usa tal cual */ }
  return String(url || '');
}

/** Solo se permite descargar de kelify.com (esto es un relay, no un proxy). */
function isKelifyUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && KELIFY_HOSTS.has(u.hostname.toLowerCase());
  } catch (_) {
    return false;
  }
}

function collectSetCookie(headers) {
  try {
    if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  } catch (_) { /* fallback */ }
  const raw = headers.get('set-cookie');
  return raw ? [raw] : [];
}

function cookieMap(setCookies) {
  const out = new Map();
  for (const c of setCookies || []) {
    const first = String(c).split(';')[0];
    const idx = first.indexOf('=');
    if (idx <= 0) continue;
    const name = first.slice(0, idx).trim();
    const value = first.slice(idx + 1).trim();
    if (!name) continue;
    // Una cookie vacía significa "borrar": se ignora.
    if (value === '') continue;
    out.set(name, value);
  }
  return out;
}

function cookieHeader(map) {
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function mergeCookies(...maps) {
  const out = new Map();
  for (const m of maps) for (const [k, v] of m.entries()) out.set(k, v);
  return out;
}

/* ───────────────────────────── fetch ───────────────────────────── */

async function fetchKelify(url, { cookie } = {}) {
  const headers = { ...BROWSER_HEADERS };
  if (cookie) headers.Cookie = cookie;
  return fetch(canonicalUrl(url), {
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function errorForStatus(status) {
  if (status === 403) {
    return { http: 502, error: 'kelify bloquea esta IP (403)' };
  }
  if (status === 404) {
    return { http: 404, error: 'no encontrado' };
  }
  return { http: 502, error: `kelify respondió ${status}` };
}

/* ───────────────────────────── login ───────────────────────────── */

/**
 * Login de Kelify (POST normal de Phoenix, no LiveView).
 *
 * Ojo: hay que hablar con el host canónico (kelify.com, sin www). Si se hace
 * POST en www.kelify.com, el 301 a kelify.com se come el cuerpo y se pierde
 * el mensaje de error. Además la redirección (302) hay que seguirla a mano
 * porque el flash de error vive en la cookie de sesión.
 *
 * Devuelve { ok, cookie } o { ok:false, reason }. No se loguea nada sensible.
 */
async function loginKelify(email, password) {
  const cached = sessionCache.get(email);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, cookie: cached.cookie };
  }

  try {
    // 1) Página de login: csrf token + cookie de sesión.
    const r1 = await fetchKelify(`${KELIFY_CANONICAL}/users/log_in`);
    if (!r1.ok) return { ok: false, reason: `login_http_${r1.status}` };
    const html1 = await r1.text();
    const csrf = (html1.match(/name=["']_csrf_token["'][^>]*value=["']([^"']+)["']/i)
      || html1.match(/value=["']([^"']+)["'][^>]*name=["']_csrf_token["']/i) || [])[1] || '';
    const cookies1 = cookieMap(collectSetCookie(r1.headers));
    if (!csrf) return { ok: false, reason: 'sin_csrf' };

    // 2) POST del formulario de Phoenix.
    const form = new URLSearchParams({
      _csrf_token: csrf,
      'user[email]': String(email || ''),
      'user[password]': String(password || ''),
      'user[remember_me]': 'true',
    });

    const r2 = await fetch(`${KELIFY_CANONICAL}/users/log_in`, {
      method: 'POST',
      headers: {
        ...BROWSER_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': cookieHeader(cookies1),
        Referer: `${KELIFY_CANONICAL}/users/log_in`,
      },
      body: form.toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const cookies2 = cookieMap(collectSetCookie(r2.headers));
    const merged = mergeCookies(cookies1, cookies2);
    const cookie = cookieHeader(merged);
    if (!cookie) return { ok: false, reason: 'sin_sesion' };

    // 3) La redirección lleva el resultado: si vuelve al login, falló.
    const location = r2.headers.get('location') || '';
    const vuelveAlLogin = /\/users\/log_in/.test(location);

    // 4) Comprobación: con la sesión válida /users/log_in NO debe mostrar el
    //    mensaje "Invalid email or password" (si el login falló, el flash vive
    //    en la cookie y se ve al volver al login).
    let html = '';
    try {
      const check = await fetchKelify(`${KELIFY_CANONICAL}/users/log_in`, { cookie });
      html = await check.text();
    } catch (_) { /* si no se puede comprobar, nos fiamos de la redirección */ }

    if (/invalid email or password/i.test(html) || vuelveAlLogin) {
      return { ok: false, reason: 'credenciales_invalidas' };
    }

    sessionCache.set(email, { cookie, expiresAt: Date.now() + SESSION_TTL_MS });
    return { ok: true, cookie };
  } catch (_) {
    return { ok: false, reason: 'error_login' };
  }
}

/* ──────────────────────────── listado ──────────────────────────── */

/** Devuelve el índice justo después del </div> que cierra el div abierto en `start`. */
function endOfDiv(html, start) {
  const re = /<div\b|<\/div>/gi;
  re.lastIndex = start;
  let depth = 0;
  let m;
  while ((m = re.exec(html))) {
    if (m[0] === '</div>') {
      depth -= 1;
      if (depth === 0) return re.lastIndex;
    } else {
      depth += 1;
    }
  }
  return html.length;
}

/** Trocea el HTML del listado en los bloques de tarjeta (`id="property-card-..."`). */
function extractCardBlocks(html) {
  const out = [];
  const re = /<div[^>]*\sid="property-card-[^"]*"[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const start = m.index;
    const end = endOfDiv(html, start);
    out.push(html.slice(start, end));
    re.lastIndex = end;
  }
  return out;
}

/** Convierte "2026-12-03T12:32:05" (sin zona) en ISO UTC determinista. */
function toIso(value) {
  if (!value) return null;
  let raw = String(value).trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) raw += 'Z';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

const MESES = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5,
  julio: 6, agosto: 7, septiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

/** "1 de diciembre de 2026" / "1 dic 2026" -> ISO. */
function isoFromSpanishDate(text) {
  const s = String(text || '');
  let m = s.match(/(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+de\s+(\d{4})/i);
  if (m && MESES[m[2].toLowerCase()] != null) {
    return new Date(Date.UTC(+m[3], MESES[m[2].toLowerCase()], +m[1])).toISOString();
  }
  m = s.match(/(\d{1,2})\s+([a-záéíóúñ]{3,10})\.?\s+(\d{4})/i);
  if (m) {
    const key = m[2].toLowerCase().slice(0, 3);
    if (MESES[key] != null) {
      return new Date(Date.UTC(+m[3], MESES[key], +m[1])).toISOString();
    }
  }
  return null;
}

/** "hace 54 minutos" / "hace 3 días" -> ISO. */
function isoFromRelative(text) {
  const m = String(text || '').match(/hace\s+(\d+)\s*(minuto|hora|d[ií]a|semana|mes)/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  const mins = unit.startsWith('min') ? n
    : unit.startsWith('hora') ? n * 60
      : unit.startsWith('d') ? n * 60 * 24
        : unit.startsWith('sem') ? n * 60 * 24 * 7
          : n * 60 * 24 * 30;
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

function parseCardTime(card) {
  const t = card.match(/<time[^>]*datetime=["']([^"']+)["'][^>]*>([\s\S]{0,80}?)<\/time>/i);
  if (!t) return null;
  const iso = toIso(t[1]);
  if (iso) return iso;
  return isoFromSpanishDate(stripTags(t[2])) || isoFromRelative(stripTags(t[2]));
}

/** Parsea una tarjeta del listado de Kelify. */
function parseCard(card) {
  const href = (card.match(/<a[^>]*href=["']([^"']+)["']/i) || [])[1] || '';
  const url = absoluteUrl(href);
  // La URL de la ficha acaba en el id del anuncio (alfanumérico, p.ej. GXVqlUGi44H).
  if (!url || !/-[A-Za-z0-9]{10,14}$/.test(url.split('?')[0])) return null;

  const cardText = stripTags(card);

  const titulo = trimText((card.match(/<p[^>]*>([\s\S]{0,300}?)<\/p>/i) || [])[1] || '');

  const precio = parseNumber((card.match(/>([\d.,\s]{3,})\s*€\s*</) || [])[1] || '');

  const m2 = (cardText.match(/([\d.,]+)\s*m²/) || [])[1] || '';
  const m2n = m2 ? parseNumber(m2) : null;

  const habText = (cardText.match(/(\d+)\s*hab\b/) || [])[1] || '';
  const banText = (cardText.match(/(\d+)\s*ba\b/) || [])[1] || '';

  return {
    url,
    titulo: titulo || '',
    precio: precio != null ? precio : null,
    m2: m2n != null ? Math.round(m2n) : null,
    habitaciones: habText ? parseInt(habText, 10) : null,
    banos: banText ? parseInt(banText, 10) : null,
    publicado: parseCardTime(card),
    cardText,
  };
}

/** Parsea el listado completo -> array de anuncios. */
export function parseListingHtml(html) {
  const blocks = extractCardBlocks(html);
  const out = [];
  const seen = new Set();
  for (const block of blocks) {
    const item = parseCard(block);
    if (!item || seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

/* ───────────────────────────── ficha ───────────────────────────── */

/** Nodos JSON-LD de la ficha. */
function jsonLdNodes(html) {
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  const nodes = [];
  for (const block of blocks) {
    try {
      const data = JSON.parse(block.replace(/<\/?script[^>]*>/gi, '').trim());
      const graph = Array.isArray(data) ? data : (data['@graph'] ?? [data]);
      for (const g of graph) if (g && typeof g === 'object') nodes.push(g);
    } catch (_) { /* siguiente bloque */ }
  }
  return nodes;
}

/** Texto plano de las características ("Características" + equipamientos). */
function featureList(html) {
  const idx = html.search(/Caracter[íi]sticas\s*<\/h4>/i);
  if (idx < 0) return [];
  const ulStart = html.indexOf('<ul', idx);
  const ulEnd = html.indexOf('</ul>', ulStart);
  if (ulStart < 0 || ulEnd < 0) return [];
  const ul = html.slice(ulStart, ulEnd);
  const items = [];
  for (const m of ul.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const text = stripTags(m[1]).replace(/\s+IA$/, '').trim();
    if (text) items.push(text);
  }
  return items;
}

/** Texto plano del resumen de planta ("1ª planta exterior con ascensor"). */
function floorSummary(html) {
  const m = html.match(/<span[^>]*id=["']property-floor-summary["'][^>]*>([\s\S]*?)<\/span>\s*<\/span>/i)
    || html.match(/id=["']property-floor-summary["'][^>]*>([\s\S]{0,300}?)<\/span>\s*<\/span>/i);
  if (!m) return '';
  return stripTags(m[1]);
}

function contactName(html) {
  const block = html.match(/id=["']property-contact-identity[^"']*["'][\s\S]{0,1200}?(?:<\/div>\s*<\/div>|<\/section>)/i);
  if (!block) return '';
  const name = block[0].match(/class=["'][^"']*block font-semibold[^"']*["'][^>]*>([\s\S]{0,120}?)<\/span>/i);
  if (name) {
    const value = stripTags(name[1]);
    if (value) return value;
  }
  const fallback = stripTags(block[0]).match(/\b([A-ZÁÉÍÓÚÑ][\p{L}'’.\-]{1,30})\b\s+Particular\b/u);
  return fallback ? fallback[1] : '';
}

/** Teléfono: href="tel:..." con prefijo +34 cuando falta. */
function phoneFromHtml(html) {
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    const raw = decodeHtml(m[1]).trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 9) continue;
    if (raw.startsWith('+')) return `+${digits}`;
    if (digits.startsWith('34') && digits.length >= 11) return `+${digits}`;
    return `+34${digits}`;
  }
  return '';
}

/** ¿La página esconde los datos de contacto tras registro? */
function hasPaywallMarker(html) {
  return /reg[ií]strate\s+gratis/i.test(html)
    || /id=["']property-contact-register-/i.test(html)
    || /id=["']property-contact-placeholder-/i.test(html)
    || /para\s+contactar,\s*usa\s+el\s+tel[eé]fono/i.test(html);
}

/* ─────────────────── teléfono real (enlace /out/ de WhatsApp) ─────────────────── */

/**
 * En la ficha de un PARTICULAR, el teléfono NO está en el HTML: hay un botón
 * "Ver teléfono" (un evento LiveView, que no se puede descargar) y un enlace
 * "/out/..." que redirige a WhatsApp. Ese enlace sí lleva el número: al
 * seguirlo se acaba en
 *   https://api.whatsapp.com/send/?phone=34612400795&text=Hola!...
 * Se resuelve con un GET normal (sin LiveView) y el teléfono sale de la URL.
 *
 * El enlace aparece solo si hay sesión iniciada; sin sesión, Kelify pone
 * "Regístrate gratis para ver los datos de contacto" y no hay nada que
 * resolver.
 */
export function findKelifyWhatsappHref(html) {
  const s = String(html || '');
  for (const m of s.matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/href=["']\/out\/[^"']+["']/i.test(tag)) continue;
    if (/data-pdp-outbound-destination=["']whatsapp["']/i.test(tag)) {
      return (tag.match(/href=["'](\/out\/[^"']+)["']/i) || [])[1] || '';
    }
  }
  return '';
}

/** Enlace /out/ a portal origen (Fotocasa, Habitaclia…) en «Encontrado en …». */
export function findKelifyOutboundHref(html, destination) {
  const dest = String(destination || '').toLowerCase();
  if (!dest) return '';
  const reDest = new RegExp(`data-pdp-outbound-destination=["']${dest}["']`, 'i');
  for (const m of String(html || '').matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0];
    if (!reDest.test(tag)) continue;
    return (tag.match(/href=["'](\/out\/[^"']+)["']/i) || [])[1] || '';
  }
  return '';
}

/**
 * Tras pulsar «Ver teléfono» en Kelify, el número sustituye al texto del botón
 * (p. ej. +34687947523). El relay HTTP no puede hacer clic; si Captador devuelve
 * HTML post-click, aquí lo leemos.
 */
export function parseKelifyRevealedPhone(html) {
  const blocks = String(html || '').match(
    /id=["']property-reveal-phone-[^"']+["'][\s\S]{0,600}?<\/button>/gi,
  );
  if (!blocks) return '';
  for (const block of blocks) {
    const digits = block.match(/(\+34[\d\s]{9,15})/);
    if (digits) {
      const n = normalizePhone(digits[1]);
      if (n.replace(/\D/g, '').length >= 11) return n;
    }
  }
  const contact = String(html || '').match(/property-contact-section[\s\S]{0,3500}/i);
  if (contact) {
    const inSection = contact[0].match(/(\+34\d{9})/);
    if (inSection) return normalizePhone(inSection[1]);
  }
  return '';
}

async function followKelifyOutboundToUrl(href, cookie, maxHops = 6) {
  if (!href) return '';
  let next = `${KELIFY_CANONICAL}${href.startsWith('/') ? href : `/${href}`}`;
  for (let i = 0; i < maxHops; i++) {
    const res = await fetch(next, {
      headers: {
        ...BROWSER_HEADERS,
        ...(cookie ? { Cookie: cookie } : {}),
        Referer: `${KELIFY_CANONICAL}/`,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const loc = res.headers.get('location') || '';
    if (!loc) return next.startsWith('http') ? next : '';
    const resolved = new URL(loc, next).toString();
    if (/fotocasa\.es|habitaclia\.com|idealista\.com/i.test(resolved)) return resolved;
    next = resolved;
  }
  return /fotocasa\.es|habitaclia\.com|idealista\.com/i.test(next) ? next : '';
}

function portalFuenteFromUrl(portalUrl) {
  const u = String(portalUrl || '');
  if (/habitaclia\.com/i.test(u)) return 'habitaclia';
  if (/idealista\.com/i.test(u)) return 'idealista';
  if (/fotocasa\.es/i.test(u)) return 'fotocasa';
  return '';
}

async function resolvePhoneViaSourcePortal(html, cookie, destination) {
  const href = findKelifyOutboundHref(html, destination);
  if (!href) return '';
  try {
    const portalUrl = await followKelifyOutboundToUrl(href, cookie);
    if (!portalUrl) return '';
    const fuente = portalFuenteFromUrl(portalUrl);
    if (!fuente) return '';
    const res = await fetch(portalUrl, {
      headers: {
        ...BROWSER_HEADERS,
        Referer: `${KELIFY_CANONICAL}/`,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return '';
    const portalHtml = await res.text();
    const data = parseFromHtml(portalHtml, fuente, portalUrl);
    return normalizePhone(data.telefono || '');
  } catch (_) {
    return '';
  }
}

/**
 * Cadena completa de contacto Kelify (sin clic LiveView en NH; Captador puede
 * inyectar HTML ya revelado o usar Playwright antes del relay).
 */
export async function resolveKelifyContactPhone(html, cookie) {
  let phone = phoneFromHtml(html);
  if (phone) return { phone, via: 'tel_href' };
  phone = parseKelifyRevealedPhone(html);
  if (phone) return { phone, via: 'revealed_button' };
  phone = await resolveKelifyPhone(html, cookie);
  if (phone) return { phone, via: 'whatsapp_out' };
  for (const dest of ['fotocasa', 'idealista', 'habitaclia']) {
    phone = await resolvePhoneViaSourcePortal(html, cookie, dest);
    if (phone) return { phone, via: `${dest}_out` };
  }
  return { phone: '', via: '' };
}

/** Normaliza un número a +34XXXXXXXXX. */
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  if (digits.startsWith('34') && digits.length >= 11) return `+${digits}`;
  return `+34${digits}`;
}

/** Saca el teléfono de una URL de WhatsApp (phone=34612400795). */
export function phoneFromWhatsappUrl(url) {
  const m = String(url || '').match(/[?&]phone=(\+?\d{9,15})/i);
  if (m) return normalizePhone(m[1]);
  const wa = String(url || '').match(/wa\.me\/(\+?\d{9,15})/i);
  return wa ? normalizePhone(wa[1]) : '';
}

/**
 * Sigue el enlace /out/ de WhatsApp y devuelve el teléfono (o '' si no se
 * puede). Se pide con redirect:'manual' para no descargarse la página de
 * WhatsApp (200 KB): solo hace falta la cabecera Location.
 */
export async function resolveKelifyPhone(html, cookie) {
  const href = findKelifyWhatsappHref(html);  if (!href) return '';
  try {
    const res = await fetch(`${KELIFY_CANONICAL}${href}`, {
      headers: {
        ...BROWSER_HEADERS,
        ...(cookie ? { Cookie: cookie } : {}),
        Referer: `${KELIFY_CANONICAL}/`,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = res.headers.get('location') || '';
    const fromLocation = phoneFromWhatsappUrl(location);
    if (fromLocation) return fromLocation;
    // Si no redirige (o la redirección es relativa), se sigue a mano.
    const next = location ? new URL(location, `${KELIFY_CANONICAL}${href}`).toString() : '';
    if (next) {
      const res2 = await fetch(next, {
        headers: { ...BROWSER_HEADERS, Referer: `${KELIFY_CANONICAL}/` },
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const phone = phoneFromWhatsappUrl(res2.url);
      if (phone) return phone;
    }
    return '';
  } catch (_) {
    return '';
  }
}

/**
 * Inyecta el teléfono como <a href="tel:..."> en el HTML de la ficha.
 * El scraper del captador ya busca 'a[href^="tel:"]', así que con esto el
 * teléfono llega al lead sin tocar su lógica de parseo.
 */
export function injectKelifyPhone(html, phone) {
  if (!phone) return html;
  const s = String(html);
  if (/<a\b[^>]*href=["']tel:/i.test(s)) return s;
  const link = `<a href="tel:${phone}" class="kelify-phone" data-rum-target="property:contact_phone">${phone}</a>`;
  const btn = /<button\b[^>]*id=["']property-reveal-phone-[^"']*["'][^>]*>[\s\S]{0,900}?<\/button>/i;
  if (btn.test(s)) return s.replace(btn, link);
  return s.replace('</body>', `${link}</body>`);
}

/** "2ª planta" -> "2ª" · "Planta baja" -> "Planta baja" · "Ático" -> "Ático". */
function normalizePlanta(text) {
  const s = trimText(text);
  if (!s) return null;
  let m = s.match(/(\d+)\s*([ºª°]?)/i);
  if (m) return `${m[1]}${m[2] || 'ª'}`;
  if (/sobre[áa]tico/i.test(s)) return 'Sobreático';
  if (/[áa]tico/i.test(s)) return 'Ático';
  if (/planta\s*baixa|planta\s*baja/i.test(s)) return 'Planta baja';
  if (/bajo\s+la\s+planta/i.test(s)) return 'Planta baja';
  if (/entre\s+plantas/i.test(s)) return 'Entre plantas';
  if (/[úu]ltimo\s+piso/i.test(s)) return 'Último piso';
  return s;
}

/** ¿La ficha dice que hay ascensor? (busca solo en scopes de características) */
function detectAscensor(html, apartment) {
  const scopes = [];
  const fs = floorSummary(html);
  if (fs) scopes.push(fs);
  scopes.push(...featureList(html));
  const amenities = (apartment && apartment.amenityFeature) || [];
  for (const a of amenities) {
    if (String(a.name || '').toLowerCase() === 'ascensor') return a.value !== false;
  }
  for (const scope of scopes) {
    const neg = /sin\s+ascensor|no\s+tiene\s+ascensor|no\s+hay\s+ascensor/i.test(scope);
    const pos = /ascensor/i.test(scope);
    if (pos && !neg) return true;
    if (neg) return false;
  }
  return false;
}

/** Parsea la ficha de Kelify -> objeto `data` del contrato. */
export function parseFichaHtml(html, url) {
  const base = parseFromHtml(html, 'kelify', url);
  const nodes = jsonLdNodes(html);
  const apartment = nodes.find(n => n['@type'] === 'Apartment' || n['@type'] === 'House')
    || nodes.find(n => n['@type'] === 'RealEstateListing')
    || {};
  const listing = nodes.find(n => n['@type'] === 'RealEstateListing') || apartment;

  const precio = listing?.offers?.price != null ? Number(listing.offers.price) : base.precio;
  const m2 = apartment.floorSize?.value != null ? Number(apartment.floorSize.value) : base.m2;
  const habitaciones = apartment.numberOfBedrooms != null
    ? parseInt(apartment.numberOfBedrooms, 10)
    : base.habitaciones;
  const banos = apartment.numberOfBathroomsTotal != null
    ? parseInt(apartment.numberOfBathroomsTotal, 10)
    : base.banos;

  const breadcrumb = nodes.find(n => n['@type'] === 'BreadcrumbList');
  const crumbs = (breadcrumb?.itemListElement || []).map(i => trimText(i.name || '')).filter(Boolean);
  const tituloCrumb = crumbs.length ? crumbs[crumbs.length - 1] : '';
  const barrioCrumb = crumbs.length >= 2 ? crumbs[crumbs.length - 2] : '';
  const distritoCrumb = crumbs.length >= 3 ? crumbs[crumbs.length - 3] : '';

  const barrio = base.barrio || barrioCrumb;
  const distrito = base.distrito || (distritoCrumb && distritoCrumb !== barrio ? distritoCrumb : '');
  const municipio = base.municipio || '';

  const street = trimText(apartment.address?.streetAddress || '');
  let direccion = street || base.direccion || '';
  if (direccion && barrio && !normKey(direccion).includes(normKey(barrio))) {
    direccion = `${direccion}, ${barrio}`;
  }

  const fs = floorSummary(html);
  const planta = normalizePlanta(apartment.floorLevel || fs);
  const exterior = /exterior/i.test(fs) ? true : /interior/i.test(fs) ? false : false;
  const ascensor = detectAscensor(html, apartment);

  const telefono = phoneFromHtml(html);
  const paywall = telefono ? false : true;

  const caracteristicas = featureList(html);
  const partes = [];
  if (base.descripcion) partes.push(base.descripcion);
  const extra = [];
  if (fs) extra.push(fs);
  if (caracteristicas.length) extra.push(`Características: ${caracteristicas.join(', ')}`);
  if (extra.length) partes.push(extra.join(' · '));
  const descripcion = partes.join('\n\n');

  let publicado = toIso(listing?.datePosted) || toIso(apartment.datePosted);
  if (!publicado) {
    const texto = stripTags(html);
    publicado = isoFromSpanishDate(texto) || isoFromRelative(texto);
  }

  const nombre = contactName(html) || base.contacto_nombre || '';
  const tipo = /\/alquiler\//i.test(url) ? 'alquiler' : 'venta';
  const tipoInmueble = base.tipo_inmueble || (/\/alquiler\/[^/]*locales\/|\/venta\/[^/]*locales\/|\/local/i.test(url) ? 'local' : 'piso');

  return {
    url,
    titulo: base.titulo || tituloCrumb || '',
    precio: precio != null && Number.isFinite(precio) ? precio : null,
    m2: m2 != null && Number.isFinite(m2) ? Math.round(m2) : null,
    habitaciones: habitaciones != null ? habitaciones : null,
    banos: banos != null ? banos : null,
    ascensor,
    planta,
    exterior,
    zona: base.zona || barrio,
    barrio,
    distrito,
    municipio,
    direccion,
    contacto_nombre: nombre,
    telefono,
    email: base.email || '',
    descripcion,
    imagen_url: base.imagen_url || '',
    publicado: publicado || null,
    tipo,
    tipo_operacion: tipo,
    tipo_inmueble: tipoInmueble,
    publicado_por: base.publicado_por || 'particular',
    paywall,
  };
}

/* ──────────────────────────── handlers ─────────────────────────── */

async function handleLista(body) {
  const city = String(body.city || '').trim();
  if (!/^[a-z0-9-]{2,60}$/i.test(city)) {
    return { http: 400, body: { ok: false, error: 'city no válido' } };
  }
  const pageRaw = parseInt(body.page, 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const target = `${KELIFY_ORIGIN}/venta/pisos/particulares/${city}?page=${page}`;
  let response;
  try {
    response = await fetchKelify(target);
  } catch (err) {
    return { http: 504, body: { ok: false, error: `no se pudo contactar con kelify (${err.message || err})` } };
  }
  if (!response.ok) {
    const e = errorForStatus(response.status);
    return { http: e.http, body: { ok: false, error: e.error } };
  }
  const html = await response.text();
  const listings = parseListingHtml(html);
  return { http: 200, body: { ok: true, listings } };
}

async function handleFicha(body) {
  const url = String(body.url || '').trim();
  if (!isKelifyUrl(url)) {
    return { http: 400, body: { ok: false, error: 'solo se permiten URLs de https://www.kelify.com' } };
  }

  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  let cookie = '';
  if (email && password) {
    const login = await loginKelify(email, password);
    if (login.ok) cookie = login.cookie;
    // Si el login falla se sigue en anónimo (paywall) sin romper la respuesta.
  }

  let response;
  try {
    response = await fetchKelify(url, { cookie });
  } catch (err) {
    return { http: 504, body: { ok: false, error: `no se pudo contactar con kelify (${err.message || err})` } };
  }
  if (!response.ok) {
    const e = errorForStatus(response.status);
    return { http: e.http, body: { ok: false, error: e.error } };
  }
  let html = await response.text();

  // Si la sesión no vale, Kelify devuelve la página de login: se reintenta anónimo.
  if (cookie && /\/users\/log_in/.test(response.url || '')) {
    try {
      const anon = await fetchKelify(url);
      if (anon.ok) html = await anon.text();
    } catch (_) { /* nos quedamos con el html anterior */ }
  }

  const { phone, via: telefono_via } = await resolveKelifyContactPhone(html, cookie);
  if (phone) html = injectKelifyPhone(html, phone);

  const data = parseFichaHtml(html, url);
  if (phone && !data.telefono) data.telefono = phone;
  data.paywall = !data.telefono;
  if (telefono_via) data.telefono_via = telefono_via;

  return { http: 200, body: { ok: true, data } };
}

/**
 * Modo "html": devuelve el HTML CRUDO de la página de Kelify.
 *
 * Lo usa el captador (scraper) del VPS, cuya IP está bloqueada por el WAF de
 * Kelify: en vez de reescribir su parseo, sirve la página tal cual y sigue
 * usando su propio código (que ya está probado). Si se pasan credenciales y el
 * login funciona, el HTML llega con la sesión iniciada y el anuncio trae el
 * teléfono.
 */
async function handleHtml(body) {
  const url = String(body.url || '').trim();
  if (!isKelifyUrl(url)) {
    return { http: 400, body: { ok: false, error: 'solo se permiten URLs de https://www.kelify.com' } };
  }

  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  let cookie = '';
  if (email && password) {
    const login = await loginKelify(email, password);
    if (login.ok) cookie = login.cookie;
  }

  let response;
  try {
    response = await fetchKelify(url, { cookie });
  } catch (err) {
    return { http: 504, body: { ok: false, error: `no se pudo contactar con kelify (${err.message || err})` } };
  }
  if (!response.ok) {
    const e = errorForStatus(response.status);
    return { http: e.http, body: { ok: false, error: e.error } };
  }
  let html = await response.text();

  // Si la sesión no vale, Kelify devuelve la página de login: se reintenta anónimo.
  if (cookie && /\/users\/log_in/.test(response.url || '')) {
    try {
      const anon = await fetchKelify(url);
      if (anon.ok) html = await anon.text();
    } catch (_) { /* nos quedamos con el html anterior */ }
  }

  // Teléfono real: el botón "Ver teléfono" es LiveView, pero el enlace /out/
  // de WhatsApp sí lleva el número. Se resuelve y se inyecta como tel: para
  // que el scraper del captador lo encuentre (busca 'a[href^="tel:"]').
  const { phone, via: telefono_via } = await resolveKelifyContactPhone(html, cookie);
  if (phone) html = injectKelifyPhone(html, phone);

  return {
    http: 200,
    body: {
      ok: true,
      html,
      status: response.status,
      session: Boolean(cookie),
      /**
       * paywall = los datos de contacto están detrás del registro.
       * El texto "para contactar, usa el teléfono" aparece en el modal de
       * errores del anuncio, así que solo cuenta como paywall si además NO
       * hemos conseguido el teléfono.
       */
      paywall: hasPaywallMarker(html) && !phone,
      phone,
      telefono_via: telefono_via || null,
    },
  };
}

/**
 * Handler POST. Acepta el cuerpo JSON con `mode` = "lista" | "ficha" | "html".
 */
export async function handleKelifyRelay(req, res, body) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'Método no permitido' });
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
    if (mode === 'html') {
      const out = await handleHtml(data);
      return json(res, out.http, out.body);
    }
    return json(res, 400, { ok: false, error: 'mode debe ser "lista", "ficha" o "html"' });
  } catch (err) {
    console.error('kelify-relay:', err && err.message ? err.message : err);
    return json(res, 500, { ok: false, error: 'error interno del relay' });
  }
}

export default async function handler(req, res) {
  return handleKelifyRelay(req, res, req.body || {});
}

export { loginKelify, isKelifyUrl, absoluteUrl, toIso };
