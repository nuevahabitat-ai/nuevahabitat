/**
 * Infiere criterios del comprador desde pisos que ha consultado (interés Idealista, NH en notas, José…).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { normalizeIdealistaId } from './idealista-id.js';
import { getIdealistaPrecioCache } from './idealista-precio-cache.js';
import {
  parseWhatsappCompradorPatch,
  mergeZonaBuscada,
  isSensibleZonaBuscada,
} from './alfredo-comprador-parse.js';

const BARRIO_POR_CALLE_IDEALISTA = [
  { re: /\bolesa\b/i, barrio: 'La Sagrera', ciudad: 'Barcelona' },
  { re: /\bsant\s+i\s+pau\b/i, barrio: 'La Sagrera', ciudad: 'Barcelona' },
];

function zonaFromCalleIdealista(raw) {
  for (const { re, barrio, ciudad } of BARRIO_POR_CALLE_IDEALISTA) {
    if (re.test(raw)) return `${ciudad}, ${barrio}`;
  }
  return null;
}

function stripIdealistaListingTail(z) {
  return String(z || '')
    .replace(/\s*·.*$/, '')
    .replace(/,?\s*(carrer|calle|c\/|avinguda|avda\.?|av\.|paseo|passeig|passatge|pla[çc]a).*$/i, '')
    .trim();
}

/** Barrio / municipio desde título Idealista — no dirección postal ni mezcla de todos los leads. */
export function zonaFromIdealistaListingDescription(descripcion) {
  const raw = String(descripcion || '').trim();
  if (!raw || raw.length < 6) return null;
  if (/whatsapp\s+(del\s+)?comprador/i.test(raw)) return null;
  const porCalle = zonaFromCalleIdealista(raw);
  if (porCalle) return porCalle;
  const m = raw.match(/en venta en\s+([^·]+)/i);
  if (m) {
    const chunk = stripIdealistaListingTail(m[1]);
    const parts = chunk
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .filter((p) => !/^\d/.test(p) && !/(carrer|calle)\b/i.test(p));
    const barrios = parts.filter((p) => !/^barcelona$/i.test(p));
    const ciudad = parts.find((p) => /^barcelona$/i.test(p)) ? 'Barcelona' : null;
    let zona =
      barrios.length >= 2
        ? `${ciudad || 'Barcelona'}, ${barrios[barrios.length - 1]}`
        : barrios[0] || chunk;
    if (ciudad && barrios.length === 1 && !/^barcelona/i.test(zona)) zona = `${ciudad}, ${barrios[0]}`;
    zona = stripIdealistaListingTail(zona).slice(0, 80);
    if (zona.length > 3 && isSensibleZonaBuscada(zona)) return zona;
  }
  if (/^(piso|[áa]tico|casa|chalet|ático)\s+en\s+/i.test(raw) && /,/.test(raw)) {
    const zona = stripIdealistaListingTail(
      raw.replace(/^(?:piso|[áa]tico|ático|casa|chalet)\s+en\s+/i, ''),
    ).slice(0, 80);
    if (zona.length > 5 && isSensibleZonaBuscada(zona)) return zona;
  }
  return null;
}

export const PRESUPUESTO_MARGEN_INFER = 50_000;

/**
 * Techo comprador = precio del anuncio por el que escribió (el más bajo si hay varios).
 * No usar el piso más caro que miró: eso inflaba el máx. y disparaba cruces WA incorrectos.
 */
export function aggregatePresupuestoFromPrecios(prices) {
  const valid = [
    ...new Set(
      (prices || [])
        .map((p) => Math.round(Number(p)))
        .filter((p) => Number.isFinite(p) && p >= 40_000 && p <= 15_000_000),
    ),
  ];
  if (!valid.length) return null;
  const techo = Math.min(...valid);
  const presupuesto_max = techo;
  const presupuesto_min = Math.max(40_000, techo - PRESUPUESTO_MARGEN_INFER);
  return { presupuesto_max, presupuesto_min };
}

/** Precios de leads Idealista / mensajes del comprador (excluye José, Kelify y avisos NH salientes). */
export function parseBuyerLeadPricesFromNotas(notas) {
  const prices = [];
  const lines = String(notas || '').split(/\n/);
  for (const line of lines) {
    if (/kelify\.com/i.test(line) || /\bJos[eé]:/i.test(line)) continue;
    if (/WhatsApp piso\s+NH-/i.test(line)) continue;
    if (/Inferencia auto/i.test(line)) continue;
    if (/\[Idealista import\]|Idealista\s+\d{6,}/i.test(line)) {
      const m = line.match(/·\s*([\d.]+)\s*€/);
      if (m) {
        const n = parseInt(String(m[1]).replace(/\./g, ''), 10);
        if (n >= 40_000) prices.push(n);
      }
    }
    if (/WhatsApp comprador:/i.test(line) || /\[techo-declarado-wa\]/i.test(line)) {
      const { patch } = parseWhatsappCompradorPatch(line);
      if (patch?.presupuesto_max != null) prices.push(Number(patch.presupuesto_max));
      if (/m[aá]ximo|hasta|max\b/i.test(line)) {
        for (const p of parseEuroFromText(line)) prices.push(p);
      }
    }
  }
  return prices;
}

/** Declaraciones explícitas del comprador («250k max», «busco máximo 300.000»). */
export function parseDeclaradoPresupuestoMaxFromNotas(notas) {
  const s = String(notas || '');
  const found = [];
  for (const m of s.matchAll(/(\d{2,3})\s*k\s*max\b/gi)) {
    const n = parseInt(m[1], 10) * 1000;
    if (n >= 40_000) found.push(n);
  }
  for (const m of s.matchAll(
    /(?:m[aá]ximo|max\.?|busco\s+m[aá]ximo)\s*(?:de\s+)?([\d.]+|\d{2,3}\s*k)\s*(?:euros?|€)?/gi,
  )) {
    let n = m[1];
    if (/k/i.test(n)) n = String(parseFloat(n) * 1000);
    else n = String(n).replace(/\./g, '');
    const v = parseInt(n, 10);
    if (v >= 40_000) found.push(v);
  }
  return found.length ? Math.min(...found) : null;
}

function parseEuroFromText(text) {
  const s = String(text || '');
  const found = [];
  const entre = s.match(
    /entre\s+(\d{1,3}(?:\.\d{3})*|\d{5,7})\s*(?:€|euros?)?\s*y\s*(\d{1,3}(?:\.\d{3})*|\d{5,7})\s*(?:€|euros?)/i,
  );
  if (entre) {
    for (const g of [entre[1], entre[2]]) {
      const n = parseInt(String(g).replace(/\./g, ''), 10);
      if (n >= 40_000 && n <= 9_000_000) found.push(n);
    }
  }
  const hasta = s.match(/(?:hasta|m[aá]ximo|presupuesto)\s*(?:de\s*)?(\d{1,3}(?:\.\d{3})+|\d{5,7})\s*(?:€|euros?)/i);
  if (hasta) {
    const n = parseInt(String(hasta[1]).replace(/\./g, ''), 10);
    if (n >= 40_000 && n <= 9_000_000) found.push(n);
  }
  for (const m of s.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{5,7})\s*(?:€|euros?)/gi)) {
    const n = parseInt(String(m[1]).replace(/\./g, ''), 10);
    if (n >= 40_000 && n <= 9_000_000) found.push(n);
  }
  for (const m of s.matchAll(/(?:precio|venta)\s*[:\s]*(\d{1,3}(?:\.\d{3})+)/gi)) {
    const n = parseInt(String(m[1]).replace(/\./g, ''), 10);
    if (n >= 40_000 && n <= 9_000_000) found.push(n);
  }
  return found;
}

function parseHabFromText(text) {
  const m = String(text || '').match(/(\d+)\s*hab/i);
  return m ? parseInt(m[1], 10) : null;
}

const NH_REF = /\b(NH-\d{4}-\d+)\b/gi;

function unique(arr) {
  return [...new Set(arr.filter(Boolean))];
}

async function fetchInmueblesByIds(ids) {
  if (!ids.length) return [];
  const inList = ids.map((id) => encodeURIComponent(id)).join(',');
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?id=in.(${inList})&select=id,ref,precio,habitaciones,banos,m2_utiles,m2_construidos,ascensor,tipo,barrio,municipio,balcon,terraza&limit=200`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return [];
  return res.json();
}

async function fetchInmueblesByRefs(refs) {
  if (!refs.length) return [];
  const or = refs.map((r) => `ref.eq.${encodeURIComponent(r)}`).join(',');
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?or=(${or})&select=id,ref,precio,habitaciones,banos,m2_utiles,m2_construidos,ascensor,tipo,barrio,municipio,balcon,terraza,idealista_id&limit=200`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return [];
  return res.json();
}

async function fetchInmueblesByIdealistaIds(ids) {
  if (!ids.length) return [];
  const or = ids.map((id) => `idealista_id.eq.${encodeURIComponent(id)}`).join(',');
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?or=(${or})&select=id,ref,precio,habitaciones,banos,m2_utiles,m2_construidos,ascensor,tipo,barrio,municipio,balcon,terraza,idealista_id&limit=200`,
    { headers: svcHeaders() },
  );
  if (!res.ok) return [];
  return res.json();
}

async function scrapeIdealistaListing(idealistaId) {
  const id = String(idealistaId || '').trim();
  if (!id) return null;
  try {
    const base = process.env.NH_PUBLIC_URL || 'https://www.nuevahabitat.com';
    const res = await fetch(`${base}/api/import-particular`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `https://www.idealista.com/es/inmueble/${id}/` }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok || !json.data) return null;
    const d = json.data;
    const precio = d.precio != null ? Number(d.precio) : parseEuroFromText(String(d.titulo || ''))[0];
    return {
      precio: Number.isFinite(precio) ? precio : null,
      habitaciones: d.habitaciones != null ? Number(d.habitaciones) : null,
      m2: d.m2 != null ? Number(d.m2) : null,
      ascensor: d.ascensor === true || d.ascensor === 'si',
      zona: [d.barrio, d.municipio, d.zona].filter(Boolean).join(', '),
      tipo: d.tipo || 'piso',
    };
  } catch {
    return null;
  }
}

async function fetchInteres(compradorId) {
  const q = (cols) =>
    `${SB_URL}/rest/v1/comprador_inmueble_interes?comprador_id=eq.${encodeURIComponent(compradorId)}&select=${cols}&limit=100`;
  let res = await fetch(q('inmueble_id,inmueble_ref,idealista_id,descripcion,mensaje,precio_consultado'), {
    headers: svcHeaders(),
  });
  if (!res.ok) {
    const err = await res.text();
    if (/precio_consultado/.test(err)) {
      res = await fetch(q('inmueble_id,inmueble_ref,idealista_id,descripcion,mensaje'), { headers: svcHeaders() });
    }
    if (!res.ok) return [];
  }
  return res.json();
}

export function snapshotFromInmueble(inm) {
  if (!inm) return null;
  const precio = inm.precio != null ? Number(inm.precio) : null;
  const m2 = Number(inm.m2_utiles) || Number(inm.m2_construidos) || null;
  const ori = String(inm.orientacion || '').toLowerCase();
  const ascensor = !!inm.ascensor;
  const planta =
    inm.planta != null && inm.planta !== ''
      ? Number(inm.planta)
      : null;
  return {
    ref: inm.ref,
    idealista_id: inm.idealista_id || null,
    precio: Number.isFinite(precio) ? precio : null,
    habitaciones: inm.habitaciones != null ? Number(inm.habitaciones) : null,
    banos: inm.banos != null ? Number(inm.banos) : null,
    m2,
    ascensor,
    planta,
    planta_max_sin_ascensor: !ascensor && planta != null && !Number.isNaN(planta) ? planta : null,
    tipo: inm.tipo || null,
    zona: [inm.barrio, inm.municipio].filter(Boolean).join(', ').slice(0, 120) ||
      [inm.barrio, inm.municipio].filter(Boolean).join(', '),
    balcon: !!(inm.balcon || inm.terraza),
    exterior: /exterior|sur|este|mucha\s+luz/i.test(ori) ? true : null,
  };
}

/**
 * @returns {{ signals: object[], refs: string[] }}
 */
export async function collectCompradorPropertySignals(comprador, opts = {}) {
  const signals = [];
  const notas = String(comprador.notas || '');

  for (const p of parseBuyerLeadPricesFromNotas(notas)) {
    signals.push({ precio: p, source: 'notas_lead' });
  }
  const declaradoMax = parseDeclaradoPresupuestoMaxFromNotas(notas);
  if (declaradoMax != null) {
    signals.push({ precio: declaradoMax, source: 'declarado_comprador' });
  }
  const habN = parseHabFromText(notas);
  if (habN) signals.push({ habitaciones: habN, source: 'notas_hab' });

  const refs = unique([...notas.matchAll(NH_REF)].map((m) => m[1].toUpperCase()));
  const interes = await fetchInteres(comprador.id);
  const inmIds = unique(interes.map((r) => r.inmueble_id).filter(Boolean));
  const refs2 = unique(interes.map((r) => r.inmueble_ref).filter(Boolean));
  const idealistaIds = unique([
    ...interes.map((r) => r.idealista_id).filter(Boolean),
    ...[...notas.matchAll(/\bIdealista\s+(\d{6,})\b/gi)].map((m) => normalizeIdealistaId(m[1])),
    ...[...notas.matchAll(/idealista\.com\/[^/]*\/inmueble\/(\d{5,})/gi)].map((m) =>
      normalizeIdealistaId(m[1]),
    ),
  ].filter(Boolean));
  const allRefs = unique([...refs, ...refs2]);

  const inmuebles = [
    ...(await fetchInmueblesByIds(inmIds)),
    ...(await fetchInmueblesByRefs(allRefs)),
    ...(await fetchInmueblesByIdealistaIds(idealistaIds)),
  ];
  const byId = new Map();
  for (const inm of inmuebles) {
    if (inm?.id) byId.set(inm.id, inm);
    if (inm?.ref) byId.set(inm.ref, inm);
  }

  for (const inm of inmuebles) {
    const snap = snapshotFromInmueble(inm);
    if (snap) signals.push({ ...snap, source: 'inmueble_nh' });
  }

  for (const iid of idealistaIds) {
    const cached = await getIdealistaPrecioCache(iid);
    if (cached?.precio) {
      signals.push({
        precio: Number(cached.precio),
        habitaciones: cached.habitaciones,
        source: 'idealista_cache',
      });
    }
  }

  const hasPrice = signals.some((s) => s.precio != null);
  if (!hasPrice && !opts.skipScrape && idealistaIds.length) {
    for (const iid of idealistaIds.slice(0, 4)) {
      const snap = await scrapeIdealistaListing(iid);
      if (snap) {
        signals.push({ ...snap, source: 'idealista_scrape' });
        if (snap.precio) break;
      }
    }
  }

  for (const row of interes) {
    if (row.precio_consultado != null && Number(row.precio_consultado) > 0) {
      signals.push({ precio: Number(row.precio_consultado), source: 'interes_precio' });
    }
    const blob = [row.descripcion, row.mensaje].filter(Boolean).join(' ');
    for (const p of parseEuroFromText(blob)) signals.push({ precio: p, source: 'idealista_texto' });
    if (row.mensaje) {
      const { patch } = parseWhatsappCompradorPatch(row.mensaje);
      if (patch?.presupuesto_max != null) {
        signals.push({ precio: Number(patch.presupuesto_max), source: 'mensaje_presupuesto' });
      }
      if (patch?.zona_buscada) {
        signals.push({ zona: patch.zona_buscada, source: 'mensaje_zona' });
      }
      if (patch?.habitaciones_min != null) {
        signals.push({ habitaciones: patch.habitaciones_min, source: 'mensaje_hab' });
      }
    }
    const hab = parseHabFromText(blob);
    if (hab) signals.push({ habitaciones: hab, source: 'idealista_hab' });
    const zonaListing = row.descripcion ? zonaFromIdealistaListingDescription(row.descripcion) : null;
    if (zonaListing) signals.push({ zona: zonaListing, source: 'idealista_zona' });
    if (row.inmueble_id && byId.has(row.inmueble_id)) continue;
    if (row.inmueble_ref && byId.has(row.inmueble_ref)) continue;
  }

  return { signals, refs: allRefs };
}

const PRECIO_SIGNAL_SKIP = new Set(['inmueble_nh', 'idealista_cache', 'idealista_scrape']);

export function aggregateInferredCriteria(signals, opts = {}) {
  const margen = opts.margen ?? PRESUPUESTO_MARGEN_INFER;
  const precios = signals
    .filter((s) => s.precio != null && !PRECIO_SIGNAL_SKIP.has(s.source))
    .map((s) => Number(s.precio))
    .filter((p) => Number.isFinite(p));
  const habs = signals.map((s) => s.habitaciones).filter((h) => Number.isFinite(h) && h > 0);
  const banos = signals.map((s) => s.banos).filter((b) => Number.isFinite(b) && b > 0);
  const m2s = signals.map((s) => s.m2).filter((m) => Number.isFinite(m) && m > 0);
  const ascensorVotes = signals.filter((s) => s.ascensor === true);
  const balconVotes = signals.filter((s) => s.balcon === true);
  const zonas = signals.map((s) => s.zona).filter(Boolean);
  const tipos = signals.map((s) => s.tipo).filter(Boolean);

  const out = { labels: [], refs: [] };
  if (precios.length) {
    const declarado = signals
      .filter((s) => s.source === 'declarado_comprador' && s.precio != null)
      .map((s) => Number(s.precio));
    let techo = Math.min(...precios);
    if (declarado.length) techo = Math.min(techo, Math.min(...declarado));
    const pMin = Math.max(40_000, techo - margen);
    out.presupuesto_max = techo;
    out.presupuesto_min = pMin;
    out.labels.push(`${pMin.toLocaleString('es-ES')}–${techo.toLocaleString('es-ES')} €`);
  }
  if (habs.length) {
    out.habitaciones_min = Math.max(...habs);
    out.labels.push(`${out.habitaciones_min} hab (consultados)`);
  }
  if (banos.length) {
    out.banos_min = Math.min(3, Math.max(...banos));
    out.labels.push(`${out.banos_min} baños`);
  }
  if (m2s.length) {
    out.m2_min = Math.round(Math.min(...m2s) * 0.92);
    out.labels.push(`≥ ${out.m2_min} m²`);
  }
  if (ascensorVotes.length >= 1 && ascensorVotes.length === signals.filter((s) => s.ascensor != null).length) {
    out.ascensor = true;
    out.labels.push('ascensor');
  } else if (ascensorVotes.length >= 2) {
    out.ascensor = true;
    out.labels.push('ascensor');
  }
  if (balconVotes.length >= 2) out.balcon_terraza_indispensable = true;
  if (tipos.length) {
    const counts = {};
    for (const t of tipos) counts[t] = (counts[t] || 0) + 1;
    out.tipo_inmueble = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }
  if (zonas.length) {
    const uniq = unique(zonas);
    out.zona_buscada = uniq.slice(0, 6).join(', ');
    out.labels.push('zona ' + uniq[0]);
  }
  return out;
}

function mergeZonaInfer(existing, incoming) {
  if (!incoming) return String(existing || '').trim() || null;
  return mergeZonaBuscada(existing, incoming) || null;
}

/**
 * Mezcla inferencia con ficha. Por defecto solo rellena vacío o baja techo; nunca sube por anuncios consultados.
 * `recalcPresupuesto` aplica el techo inferido aunque sea menor que el actual.
 */
export function buildPatchFromInference(comprador, inferred, opts = {}) {
  const patch = {};
  if (inferred.presupuesto_max != null) {
    const cur = comprador.presupuesto_max != null ? Number(comprador.presupuesto_max) : null;
    const inferredMax = Number(inferred.presupuesto_max);
    let nextMax = inferredMax;
    if (opts.recalcPresupuesto === true) {
      nextMax = inferredMax;
    } else if (cur != null && cur > 0) {
      nextMax = Math.min(cur, inferredMax);
    }
    if (cur == null || cur === 0 || nextMax !== cur) patch.presupuesto_max = nextMax;
    const curMin = comprador.presupuesto_min != null ? Number(comprador.presupuesto_min) : null;
    const nextMin = inferred.presupuesto_min;
    if (nextMin != null) {
      if (opts.recalcPresupuesto === true) patch.presupuesto_min = nextMin;
      else if (curMin == null || curMin === 0 || nextMin < curMin) patch.presupuesto_min = nextMin;
    }
    if (patch.presupuesto_max != null && patch.presupuesto_min == null) {
      patch.presupuesto_min = Math.max(0, patch.presupuesto_max - PRESUPUESTO_MARGEN_INFER);
    }
  }
  if (inferred.habitaciones_min != null) {
    const cur = comprador.habitaciones_min;
    const next = Math.max(cur ?? 0, inferred.habitaciones_min);
    if (cur == null || next > cur) patch.habitaciones_min = next;
  }
  if (inferred.banos_min != null) {
    const cur = comprador.banos_min;
    if (cur == null || cur === 0) patch.banos_min = inferred.banos_min;
  }
  if (inferred.m2_min != null) {
    const cur = comprador.m2_min;
    if (cur == null || cur === 0) patch.m2_min = inferred.m2_min;
  }
  if (inferred.ascensor === true && !comprador.ascensor) patch.ascensor = true;
  if (inferred.balcon_terraza_indispensable && !comprador.balcon_terraza_indispensable)
    patch.balcon_terraza_indispensable = true;
  if (inferred.tipo_inmueble && !comprador.tipo_inmueble) patch.tipo_inmueble = inferred.tipo_inmueble;
  if (inferred.zona_buscada) {
    const cur = (comprador.zona_buscada || '').trim();
    const incoming = String(inferred.zona_buscada).trim();
    const replaceZona =
      opts.recalcZona === true ||
      inferred.zona_fuente === 'cuestionario_alfredo' ||
      inferred.zona_fuente === 'idealista_primer_lead';
    const z = replaceZona ? incoming : mergeZonaInfer(comprador.zona_buscada, incoming);
    if (z && z !== cur) patch.zona_buscada = z;
  }
  return patch;
}

export async function inferCompradorCriterios(comprador, opts = {}) {
  const { signals, refs } = await collectCompradorPropertySignals(comprador, opts);
  const interes = await fetchInteres(comprador.id);
  const { resolvePresupuestoPrioritario } = await import('./comprador-presupuesto-prioridad.js');
  const { resolveZonaPrioritario } = await import('./comprador-zona-prioridad.js');
  const prioritario = resolvePresupuestoPrioritario(comprador, interes);
  const zonaPrior = resolveZonaPrioritario(comprador, interes);
  const priceSignals = signals.filter((s) => s.precio != null);
  if (!prioritario && priceSignals.length < (opts.minSignals ?? 1)) {
    return { ok: true, skipped: 'sin pisos con precio', signalCount: signals.length };
  }
  const inferred = aggregateInferredCriteria(signals, opts);
  if (prioritario) {
    inferred.presupuesto_max = prioritario.presupuesto_max;
    inferred.presupuesto_min = prioritario.presupuesto_min;
    inferred.presupuesto_fuente = prioritario.fuente;
    const labelFuente =
      prioritario.fuente === 'cuestionario_alfredo'
        ? 'techo cuestionario Alfredo'
        : 'techo 1er lead Idealista';
    const bandLabel = `${prioritario.presupuesto_min.toLocaleString('es-ES')}–${prioritario.presupuesto_max.toLocaleString('es-ES')} € (${labelFuente})`;
    inferred.labels = [bandLabel, ...inferred.labels.filter((l) => !/€/.test(l))];
  } else {
    delete inferred.presupuesto_max;
    delete inferred.presupuesto_min;
    inferred.labels = (inferred.labels || []).filter((l) => !/€/.test(l));
  }
  if (zonaPrior) {
    inferred.zona_buscada = zonaPrior.zona_buscada;
    inferred.zona_fuente = zonaPrior.fuente;
    const zonaLabel =
      zonaPrior.fuente === 'cuestionario_alfredo'
        ? 'zona cuestionario Alfredo'
        : 'zona 1er lead Idealista';
    inferred.labels = [...(inferred.labels || []).filter((l) => !/^zona /.test(l)), zonaLabel];
  } else {
    delete inferred.zona_buscada;
    inferred.labels = (inferred.labels || []).filter((l) => !/^zona /.test(l));
  }
  const patch = buildPatchFromInference(comprador, inferred, opts);
  if (!Object.keys(patch).length) {
    return { ok: true, skipped: 'nada que actualizar', inferred, signalCount: signals.length };
  }

  let notas = comprador.notas || '';
  const label = inferred.labels.join(' · ');
  const marker = 'Inferencia auto (pisos consultados):';
  if (label && !notas.includes(marker)) {
    const stamp = new Date().toLocaleString('es-ES');
    const refsTxt = refs.length ? ` · ${refs.slice(0, 4).join(', ')}` : '';
    notas = [notas, `[${stamp}] ${marker} ${label}${refsTxt}`].filter(Boolean).join('\n');
    patch.notas = notas;
  }

  if (opts.dryRun) {
    return { ok: true, dryRun: true, patch, inferred, signalCount: signals.length };
  }

  let body = { ...patch };
  let res = await fetch(`${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(comprador.id)}`, {
    method: 'PATCH',
    headers: { ...svcHeaders(), Prefer: 'return=minimal' },
    body: JSON.stringify(body),
  });
  if (!res.ok && body.presupuesto_min != null) {
    const errTxt = await res.text();
    if (/presupuesto_min/i.test(errTxt)) {
      delete body.presupuesto_min;
      res = await fetch(`${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(comprador.id)}`, {
        method: 'PATCH',
        headers: { ...svcHeaders(), Prefer: 'return=minimal' },
        body: JSON.stringify(body),
      });
    } else return { ok: false, error: errTxt };
  }
  if (!res.ok) return { ok: false, error: await res.text() };
  return { ok: true, patch, inferred, signalCount: signals.length };
}

export async function inferAllCompradoresCriterios(opts = {}) {
  const onlyMissing = opts.onlySinPresupuesto === true;
  let url = `${SB_URL}/rest/v1/compradores?select=id,nombre,telefono,notas,presupuesto_max,presupuesto_min,habitaciones_min,m2_min,banos_min,ascensor,balcon_terraza_indispensable,exterior_indispensable,tipo_inmueble,zona_buscada&limit=${opts.limit ?? 500}&order=created_at.desc`;
  if (onlyMissing) url += '&presupuesto_max=is.null';
  const res = await fetch(url, { headers: svcHeaders() });
  if (!res.ok) throw new Error(await res.text());
  let rows = await res.json();
  if (res.headers.get('content-range')) {
    /* single page ok */
  }
  const stats = { total: rows.length, updated: 0, skipped: 0, errors: [] };
  for (const c of rows) {
    try {
      const r = await inferCompradorCriterios(c, opts);
      if (!r.ok) stats.errors.push(`${c.nombre}: ${r.error}`);
      else if (r.skipped) stats.skipped++;
      else if (r.patch && Object.keys(r.patch).length) stats.updated++;
      else stats.skipped++;
    } catch (e) {
      stats.errors.push(`${c.nombre}: ${e.message}`);
    }
  }
  return stats;
}
