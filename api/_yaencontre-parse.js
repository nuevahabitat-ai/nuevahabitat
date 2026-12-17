/**
 * Parsers PUROS de yaencontre (sin red) compartidos por:
 *   - api/_yaencontre-relay.js (relay de descubrimiento/ficha para el captador)
 *   - api/import-particular.js (parser de fichas por URL)
 */
const decodeHtml = (s) => String(s || '')
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
  .replace(/&nbsp;/g, ' ')
  .replace(/&euro;/g, '€')
  .replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>');

const trimText = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const parseNumber = (raw) => {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const s = String(raw).trim().replace(/\s/g, '').replace(/€/g, '');
  if (!s) return null;
  let norm = s;
  if (norm.includes('.') && norm.includes(',')) norm = norm.replace(/\./g, '').replace(',', '.');
  else if (norm.includes(',')) norm = norm.replace(',', '.');
  const n = Number(norm.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
};

const YAENCONTRE_ORIGIN = 'https://www.yaencontre.com';

const DETAIL_PATH_RE = /^\/(?:venta|alquiler)\/[a-z-]+\/inmueble-[a-z0-9_]+(?:\/[a-z0-9-]+)?\/?$/i;

const CF_CHALLENGE_RE = /just a moment|attention required|challenge-platform|cf-chl|checking your browser|un momento…|un momento\.\.\.|enable javascript and cookies/i;

export const YAENCONTRE_MUNICIPIOS = {
  barcelona: 'barcelona',
  badalona: 'badalona',
  'l-hospitalet-de-llobregat': 'hospitalet-de-llobregat-l',
  'hospitalet-de-llobregat': 'hospitalet-de-llobregat-l',
  'esplugues-de-llobregat': 'esplugues-de-llobregat',
  'sant-boi-de-llobregat': 'sant-boi-de-llobregat',
  gava: 'gava',
  'sant-joan-despi': 'sant-joan-despi',
  'sant-feliu-de-llobregat': 'sant-feliu-de-llobregat',
  'cornella-de-llobregat': 'cornella-de-llobregat',
  'santa-coloma-de-gramenet': 'santa-coloma-de-gramanet',
  'sant-adria-de-besos': 'sant-adria-de-besos',
  'el-prat-de-llobregat': 'el-prat-de-llobregat',
  viladecans: 'viladecans',
  castelldefels: 'castelldefels',
  barcelones: 'barcelones',
};

export function buildListUrl(url, page) {
  const u = new URL(String(url));
  u.hash = '';
  u.searchParams.delete('page');
  let path = u.pathname.replace(/\/+$/, '');
  path = path.replace(/\/pag-\d+$/, '');
  const p = Math.max(1, parseInt(page, 10) || 1);
  if (p > 1) path = `${path}/pag-${p}`;
  u.pathname = path;
  const qs = u.searchParams.toString();
  u.search = qs ? `?${qs}` : '';
  return u.toString();
}

/** Acepta alias de municipio (l-hospitalet-de-llobregat) y devuelve el slug real. */
export function resolveMunicipioSlug(slug) {
  const key = String(slug || '').trim().toLowerCase();
  if (!key) return '';
  return YAENCONTRE_MUNICIPIOS[key] || key;
}

/** Construye la URL de listado de particulares para un municipio. */
export function buildCityListUrl(municipio, page = 1) {
  const slug = resolveMunicipioSlug(municipio);
  if (!slug) return '';
  return buildListUrl(`${YAENCONTRE_ORIGIN}/venta/pisos/${slug}/e-particulares`, page);
}

function absoluteUrl(href) {
  const h = String(href || '').trim().replace(/&amp;/g, '&');
  if (!h) return '';
  if (h.startsWith('//')) return `https:${h}`;
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith('/')) return `${YAENCONTRE_ORIGIN}${h}`;
  return `${YAENCONTRE_ORIGIN}/${h}`;
}

export function canonicalizeDetailUrl(href) {
  const abs = absoluteUrl(String(href || '').split('#')[0]);
  if (!abs) return '';
  try {
    const u = new URL(abs);
    u.hash = '';
    u.search = '';
    const host = u.hostname.toLowerCase();
    if (host !== 'yaencontre.com' && host !== 'www.yaencontre.com') return '';
    if (host === 'yaencontre.com') u.hostname = 'www.yaencontre.com';
    const path = u.pathname.replace(/\/+$/, '');
    if (!DETAIL_PATH_RE.test(path)) return '';
    u.pathname = path;
    return u.toString();
  } catch (_) {
    return '';
  }
}

export function listingRefFromUrl(url) {
  const m = String(url || '').match(/inmueble-([a-z0-9_]+)/i);
  return m ? m[1] : '';
}
function stripTags(s) {
  return decodeHtml(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseEuroAmount(raw) {
  // "249.000 €" → 249000 ; "3.830,77 €/m²" → 3830.77
  const s = String(raw || '').replace(/\s|&nbsp;|<!-- -->/g, '').replace(/€.*$/, '');
  const n = parseNumber(s.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function parseJsonLdGraph(html) {
  const blocks = String(html || '').match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  const graph = [];
  for (const block of blocks) {
    try {
      const data = JSON.parse(block.replace(/<\/?script[^>]*>/gi, '').trim());
      const nodes = Array.isArray(data) ? data : (data['@graph'] ? data['@graph'] : [data]);
      for (const n of nodes) if (n && typeof n === 'object') graph.push(n);
    } catch (_) { /* siguiente bloque */ }
  }
  return graph;
}

function breadcrumbFromGraph(graph) {
  const bc = graph.find((g) => (g['@type'] || '') === 'BreadcrumbList');
  if (!bc || !Array.isArray(bc.itemListElement)) return [];
  return bc.itemListElement.map((i) => String(i.name || '').trim()).filter(Boolean);
}

/** Extrae los objetos de anuncio de un bloque JSON-LD. */
function listingsFromGraph(graph) {
  return graph.filter((g) => {
    const t = String(g['@type'] || '');
    return /SingleFamilyResidence|Apartment|House|Residence|RealEstateListing|Product/i.test(t);
  });
}

/**
 * Parsea el HTML de un listado de yaencontre (`/venta/pisos/{municipio}/e-particulares[/pag-N]`).
 * Prioriza las cards DOM (`.real-estate-card`) que traen precio/estancias/m²/descripción;
 * si no hubiera DOM, cae al JSON-LD.
 */
export function parseYaencontreListingHtml(html, { page } = {}) {
  const raw = String(html || '');
  const out = [];
  const seen = new Set();

  // 1) Cards DOM
  const cardRe = /<article[^>]*class=["'][^"']*real-estate-card[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = cardRe.exec(raw))) {
    const card = m[1];
    const href = (card.match(/<a[^>]+href=["']([^"']*\/inmueble-[^"']+)["']/i) || [])[1]
      || (card.match(/href=["']([^"']*\/inmueble-[^"']+)["']/i) || [])[1] || '';
    const url = canonicalizeDetailUrl(href);
    if (!url) continue;
    const ref = listingRefFromUrl(url);
    if (!ref || seen.has(ref)) continue;
    seen.add(ref);
    const h3 = card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const h3Html = h3 ? h3[1] : '';
    const titulo = stripTags((h3Html.match(/<a[^>]*>([\s\S]*?)<\/a>/i) || [])[1] || h3Html);
    const precioRaw = stripTags((card.match(/class=["'][^"']*price-wrapper[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) || [])[1]
      || (card.match(/class=["'][^"']*heading-text-m[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '');
    const media = stripTags((card.match(/class=["'][^"']*media-info[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '');
    const hab = parseInt((media.match(/(\d+)\s*hab/i) || [])[1] || '', 10) || null;
    const banosM = media.match(/(\d+)\s*ba(?:ñ|n)/i);
    const banos = banosM ? parseInt(banosM[1], 10) || null : null;
    const m2raw = media.match(/(\d{2,4})\s*m²/i);
    const m2 = m2raw ? Number(m2raw[1]) : null;
    const descMatch = card.match(/class=["'][^"']*description[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const descripcion = descMatch ? stripTags(descMatch[1]) : '';

    // Zona / municipio de la card: "Piso en calle X, Barrio, Municipio"
    const parts = titulo.split(',').map((s) => s.trim()).filter(Boolean);
    const municipio = parts.length >= 2 ? parts[parts.length - 1] : '';
    const zona = parts.length >= 3 ? parts[parts.length - 2] : '';

    out.push({
      url,
      titulo,
      precio: parseEuroAmount(precioRaw),
      m2,
      habitaciones: hab,
      banos,
      zona,
      municipio,
      descripcion,
    });
  }

  // 2) Fallback JSON-LD
  if (!out.length) {
    const graph = parseJsonLdGraph(raw);
    for (const n of listingsFromGraph(graph)) {
      const url = canonicalizeDetailUrl(n.url || n.offers?.url || '');
      if (!url) continue;
      const ref = listingRefFromUrl(url);
      if (!ref || seen.has(ref)) continue;
      seen.add(ref);
      const locParts = String(n.address?.addressLocality || '').split(',').map((s) => s.trim()).filter(Boolean);
      const municipio = locParts.length ? locParts[locParts.length - 1].replace(/\s*\(.*\)\s*$/, '') : '';
      const barrio = locParts.length >= 3 ? locParts[0] : '';
      const precio = n.offers?.price != null ? Number(n.offers.price) : null;
      out.push({
        url,
        titulo: stripTags(n.name || ''),
        precio: Number.isFinite(precio) ? precio : null,
        zona: barrio,
        municipio,
      });
    }
  }

  // 3) Paginación: ¿existe /pag-(page+1)?
  const current = Math.max(1, parseInt(page, 10) || 1);
  const nextTag = `pag-${current + 1}`;
  const hasNext = new RegExp(`href=["'][^"']*${nextTag}(?:/|["'])`, 'i').test(raw)
    || raw.includes(`/pag-${current + 1}`);
  return { urls: out, nextPage: hasNext ? current + 1 : null, page: current };
}

/** ¿Es una página de challenge / bloqueo de Cloudflare? */
export function isYaencontreChallenge(html) {
  const s = String(html || '');
  if (!s) return false;
  return CF_CHALLENGE_RE.test(s) && !/inmueble-|real-estate-card|e-particulares/i.test(s);
}

function metaTag(html, prop) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m = String(html || '').match(re)
    || String(html || '').match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
  return m ? decodeHtml(m[1]) : '';
}

/** Valida que sea un fijo/móvil español verosímil (excluye números tipo app-id 860…). */
function isLikelySpanishPhone(raw) {
  const n = normalizeSpanishPhone(raw);
  if (!n) return '';
  const d = n.slice(3); // sin +34
  // Móviles 6/7; fijos: prefijos geográficos habituales (8x con 2º dígito 1-9 pero no 60/61/802/803/806/807/860-869)
  if (/^[67]/.test(d)) return n;
  if (/^[89]/.test(d) && !/^(80[0-9]|86\d|87\d)/.test(d)) return n;
  if (/^9[0-9]{8}$/.test(d)) return n;
  return '';
}

function extractPhoneFromHtml(html) {
  const s = String(html || '');
  // 1) enlaces tel:
  const telLink = s.match(/href=["']tel:([^"']+)["']/i);
  if (telLink) {
    const p = isLikelySpanishPhone(telLink[1]);
    if (p) return p;
  }
  // 2) JSON-LD telephone
  const ldTel = s.match(/["']telephone["']\s*:\s*["']([^"']+)["']/i);
  if (ldTel) {
    const p = isLikelySpanishPhone(ldTel[1]);
    if (p) return p;
  }
  // 3) texto visible con prefijo +34 (nunca metadatos app-id ni formularios)
  if (/Ver tel[eé]fono/i.test(s) && !/\+34/.test(s)) return '';
  const cleaned = s
    .replace(/<meta[^>]+apple-itunes-app[^>]*>/gi, ' ')
    .replace(/app-id=\d+/gi, ' ');
  const m = cleaned.match(/\+\s*34[\s.-]?[6789](?:[\s.-]?\d){8}/);
  return m ? isLikelySpanishPhone(m[0]) : '';
}

/** Normaliza a "+34XXXXXXXXX" (o devuelve '' si no parece un móvil/fijo español). */
export function normalizeSpanishPhone(raw) {
  let s = String(raw || '').replace(/[^\d+]/g, '');
  if (!s) return '';
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (!s.startsWith('+') && s.startsWith('34') && s.length === 11) s = `+${s}`;
  if (!s.startsWith('+') && s.length === 9) s = `+34${s}`;
  if (!/^\+34[6789]\d{8}$/.test(s)) return '';
  return s;
}

/**
 * Parsea la ficha de yaencontre (JSON-LD + DOM) → mismos campos que import-particular.
 * `opts.telefono` / `opts.telefono_motivo` permiten pasar el resultado del navegador.
 */
export function parseYaencontreFicha(html, url, opts = {}) {
  const raw = String(html || '');
  const out = {
    fuente: 'yaencontre',
    url,
    titulo: '',
    precio: null,
    m2: null,
    habitaciones: null,
    banos: null,
    direccion: '',
    zona: '',
    barrio: '',
    municipio: '',
    contacto_nombre: '',
    telefono: '',
    telefono_motivo: '',
    email: '',
    descripcion: '',
    imagen_url: '',
  };

  const graph = parseJsonLdGraph(raw);
  const nodes = listingsFromGraph(graph);
  const residence = nodes.find((n) => /Residence|Apartment|House/i.test(String(n['@type'] || ''))) || nodes[0] || null;
  const product = nodes.find((n) => /Product/i.test(String(n['@type'] || ''))) || null;

  // Título: preferimos <h1> y limpiamos sufijo del portal
  const h1 = (raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
  out.titulo = stripTags(h1 || residence?.name || product?.name || metaTag(raw, 'og:title') || '')
    .replace(/\s*-\s*yaencontre\s*$/i, '').trim();

  // Precio
  if (product?.offers?.price != null) out.precio = Number(product.offers.price);
  if (!Number.isFinite(out.precio)) {
    const pm = raw.match(/class=["'][^"']*price-wrapper[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)
      || raw.match(/Precio:\s*<\/[^>]+>\s*(?:<[^>]+>\s*)*([\d.,]+)\s*€/i);
    if (pm) out.precio = parseEuroAmount(pm[1]);
  }

  // Habitaciones
  if (residence?.numberOfRooms != null) out.habitaciones = parseInt(residence.numberOfRooms, 10) || null;
  // m² / baños: de la línea de features ("3 habs. 1 baño 65 m²")
  const feat = stripTags((raw.match(/class=["'][^"']*media-info[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '');
  if (!out.habitaciones) {
    const h = feat.match(/(\d+)\s*hab/i);
    if (h) out.habitaciones = parseInt(h[1], 10);
  }
  const m2m = feat.match(/(\d{2,4})\s*m²/i) || raw.match(/(\d{2,4})\s*m²\s*</i);
  if (m2m) out.m2 = parseNumber(m2m[1]);
  const banm = feat.match(/(\d+)\s*ba(?:ñ|n)/i) || raw.match(/(\d+)\s*ba(?:ñ|n)[^a-z]/i);
  if (banm) out.banos = parseInt(banm[1], 10) || null;

  // Imagen
  let img = residence?.photo?.contentUrl || product?.image || metaTag(raw, 'og:image') || '';
  if (Array.isArray(img)) img = img[0] || '';
  if (!img) img = (raw.match(/<img[^>]+src=["'](https:\/\/media\.yaencontre\.com[^"']+)["']/i) || [])[1] || '';
  out.imagen_url = img;

  // Descripción: bloque de la sección "Descripción" o JSON-LD/meta
  const descSection = raw.match(/id=["']description["'][^>]*>([\s\S]*?)<\/(?:div|section)>/i);
  out.descripcion = stripTags(descSection ? descSection[1] : '')
    || stripTags(residence?.description || product?.description || metaTag(raw, 'og:description') || '');

  // Ubicación: addressLocality ("Horta, Horta - Guinardó, Barcelona") + breadcrumb
  const addrLoc = String(residence?.address?.addressLocality || '');
  const locParts = addrLoc.split(',').map((s) => s.trim()).filter(Boolean);
  if (locParts.length >= 3) {
    out.barrio = locParts[0];
    out.zona = locParts[1] || locParts[0];
    out.municipio = locParts[locParts.length - 1];
  } else if (locParts.length === 2) {
    out.barrio = locParts[0];
    out.zona = locParts[0];
    out.municipio = locParts[1];
  }
  // Breadcrumb: ... /Municipio /Distrito /Barrio /ref
  const crumbs = breadcrumbFromGraph(graph)
    .filter((c) => !/^(yaencontre|.*\(provincia\)|.*provincia|venta de particulares)$/i.test(c))
    .filter((c) => !/^[a-z0-9]+_[a-z0-9]+$/i.test(c) && !/inmueble-/i.test(c));
  const iMun = crumbs.findIndex((c) => /^(barcelona|badalona|hospitalet|esplugues|sant |santa |cornell|gav|viladecans|castelldefels|el prat|cornella)/i.test(c));
  if (iMun >= 0) {
    const municipio = crumbs[iMun];
    const barrio = crumbs[crumbs.length - 1];
    const distrito = crumbs.length - iMun > 2 ? crumbs[crumbs.length - 2] : '';
    out.municipio = out.municipio || municipio;
    if (barrio && barrio !== municipio && barrio !== distrito) {
      out.barrio = out.barrio || barrio;
      out.zona = out.zona || distrito || barrio;
    }
  }
  if (!out.municipio) {
    const fromTitle = out.titulo.split(',').map((s) => s.trim()).filter(Boolean);
    if (fromTitle.length >= 2) out.municipio = fromTitle[fromTitle.length - 1];
  }
  out.zona = out.zona || out.barrio;
  out.direccion = out.titulo || '';

  // Contacto / anunciante
  const nameMatch = raw.match(/class=["'][^"']*agency-info[^"']*[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
  const anunciante = nameMatch ? stripTags(nameMatch[1]) : '';
  out.es_particular = /anunciante\s+particular/i.test(raw);
  out.contacto_nombre = anunciante && !/particular/i.test(anunciante) ? anunciante : '';

  // Teléfono: solo si viene resuelto por el navegador (opts) o aparece en el HTML
  const telFromOpts = normalizeSpanishPhone(opts.telefono);
  const telFromHtml = normalizeSpanishPhone(extractPhoneFromHtml(raw));
  out.telefono = telFromOpts || telFromHtml || '';
  if (!out.telefono) {
    out.telefono_motivo = opts.telefono_motivo
      || 'yaencontre oculta el teléfono tras "Ver teléfono" (API protegida por DataDome); resolver con navegador';
  } else {
    out.telefono_motivo = '';
  }

  return out;
}