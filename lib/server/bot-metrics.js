/**
 * KPIs Alfredo · José (± Javier) desde Supabase.
 * Javier no firma en BD → sin serie propia (ver docs/CAPTADOR-RESPUESTAS-VPS.md).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';

const JOSE_IMPORT_RE = /importado automáticamente por jos[eé]\s*\((?:kelify|telegram)/i;
const PANEL_AUTO_SEG_RE = /inmueble captado|sin compradores compatibles|whatsapp piso/i;

function dayKey(d) {
  return d.toISOString().slice(0, 10);
}

function weekKey(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  const day = x.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setUTCDate(x.getUTCDate() + diff);
  return dayKey(x);
}

function monthKey(d) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function bucketKey(iso, granularity) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (granularity === 'day') return dayKey(d);
  if (granularity === 'week') return weekKey(d);
  return monthKey(d);
}

function bump(map, key, field, n = 1) {
  if (!key) return;
  if (!map[key]) map[key] = {};
  map[key][field] = (map[key][field] || 0) + n;
}

function seriesFromMap(map, keys, fields) {
  return keys.map((k) => ({
    key: k,
    label: k,
    ...Object.fromEntries(fields.map((f) => [f, map[k]?.[f] || 0])),
    total: fields.reduce((s, f) => s + (map[k]?.[f] || 0), 0),
  }));
}

function buildBuckets(granularity, daysBack) {
  const keys = [];
  const now = new Date();
  if (granularity === 'day') {
    for (let i = daysBack - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      keys.push(dayKey(d));
    }
  } else if (granularity === 'week') {
    const cur = weekKey(now);
    const d = new Date(`${cur}T12:00:00Z`);
    for (let i = Math.min(daysBack, 52) - 1; i >= 0; i--) {
      const w = new Date(d);
      w.setDate(w.getDate() - i * 7);
      keys.push(weekKey(w));
    }
  } else {
    const months = Math.min(Math.ceil(daysBack / 28), 24);
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(monthKey(d));
    }
  }
  return [...new Set(keys)];
}

async function sbGet(path, query) {
  const q = new URLSearchParams(query);
  const res = await fetch(`${SB_URL}/rest/v1/${path}?${q}`, { headers: svcHeaders() });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

/** Líneas con sello [dd/mm/yyyy, hh:mm] en compradores.notas */
export function parseCompradorNotaEvents(notas) {
  if (!notas || typeof notas !== 'string') return [];
  const out = [];
  const re = /\[(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?[^\]]*\]\s*([^\n[]*)/gi;
  let m;
  while ((m = re.exec(notas))) {
    const [, dd, mm, yyyy, hh, mi, ss, body] = m;
    const iso = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss || 0),
    ).toISOString();
    out.push({ at: iso, body: (body || '').trim() });
  }
  return out;
}

function isAlfredoNotaLine(body, fullNotas) {
  if (/alfredo/i.test(body)) return true;
  if (/whatsapp comprador|trabajó el pedido|idealista import/i.test(body)) return true;
  if (/importado por alfredo/i.test(fullNotas || '')) return true;
  return false;
}

function isContactNotaLine(body) {
  return /\bwhatsapp\b|wa\.me|\bllamad|\bllam[eé]\b|contactad|\bvisita\b|contacto\b|seguimiento/i.test(body || '');
}

/**
 * @param {{ days?: number, granularity?: 'day'|'week'|'month' }} opts
 */
export async function computeBotMetrics(opts = {}) {
  const days = Math.min(Math.max(Number(opts.days) || 90, 7), 365);
  const granularity = opts.granularity === 'week' || opts.granularity === 'month' ? opts.granularity : 'day';
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const bucketKeys = buildBuckets(granularity, days);

  const joseMap = {};
  const alfredoMap = {};
  const panelMap = {};

  const [particulares, seguimientos, compradores, waAvisos] = await Promise.all([
    sbGet('particulares', {
      select: 'id,fuente,created_at',
      created_at: `gte.${since}`,
      order: 'created_at.asc',
      limit: '5000',
    }),
    sbGet('particulares_seguimientos', {
      select: 'id,particular_id,comentario,created_at',
      created_at: `gte.${since}`,
      order: 'created_at.asc',
      limit: '8000',
    }),
    sbGet('compradores', {
      select: 'id,notas,created_at,ultimo_contacto_at',
      notas: 'not.is.null',
      order: 'created_at.desc',
      limit: '2500',
    }),
    sbGet('comprador_inmueble_wa_avisos', {
      select: 'id,created_at',
      created_at: `gte.${since}`,
      order: 'created_at.asc',
      limit: '3000',
    }).catch(() => []),
  ]);

  const firstImportByParticular = new Set();

  let joseCaptaciones = 0;
  let joseImportSeg = 0;
  let panelSeg = 0;
  let alfredoAltas = 0;
  let alfredoNotas = 0;
  let alfredoContactos = 0;
  let alfredoConsultasProxy = 0;
  let panelWaCompat = 0;

  for (const p of particulares || []) {
    if (p.fuente === 'kelify' || p.fuente === 'telegram') {
      joseCaptaciones++;
      bump(joseMap, bucketKey(p.created_at, granularity), 'captaciones');
    }
  }

  for (const s of seguimientos || []) {
    const k = bucketKey(s.created_at, granularity);
    const com = s.comentario || '';
    if (JOSE_IMPORT_RE.test(com)) {
      joseImportSeg++;
      bump(joseMap, k, 'importes_auto');
      if (s.particular_id && !firstImportByParticular.has(s.particular_id)) {
        firstImportByParticular.add(s.particular_id);
        bump(joseMap, k, 'primeros_contactos_listing');
      }
    } else if (PANEL_AUTO_SEG_RE.test(com)) {
      panelSeg++;
      bump(panelMap, k, 'seguimientos_auto');
    } else if (com.trim()) {
      panelSeg++;
      bump(panelMap, k, 'seguimientos_humano');
    }
  }

  const sinceMs = new Date(since).getTime();
  for (const c of compradores || []) {
    const created = new Date(c.created_at || 0).getTime();
    const notas = c.notas || '';
    const isAltaAlfredo =
      created >= sinceMs &&
      (/importado por alfredo/i.test(notas) || /whatsapp comprador:/i.test(notas) || /\[idealista import\]/i.test(notas));
    if (isAltaAlfredo) {
      alfredoAltas++;
      bump(alfredoMap, bucketKey(c.created_at, granularity), 'altas');
    }

    for (const ev of parseCompradorNotaEvents(notas)) {
      if (new Date(ev.at).getTime() < sinceMs) continue;
      const k = bucketKey(ev.at, granularity);
      if (isAlfredoNotaLine(ev.body, notas)) {
        alfredoNotas++;
        bump(alfredoMap, k, 'notas');
        if (isContactNotaLine(ev.body)) {
          alfredoContactos++;
          bump(alfredoMap, k, 'contactos');
        }
        if (/trabajó el pedido|compatible|josu[eé]|pedido/i.test(ev.body)) {
          alfredoConsultasProxy++;
          bump(alfredoMap, k, 'consultas');
        }
      }
    }
  }

  for (const w of waAvisos || []) {
    panelWaCompat++;
    bump(panelMap, bucketKey(w.created_at, granularity), 'wa_compatibles');
  }

  const joseFields = ['captaciones', 'importes_auto', 'primeros_contactos_listing'];
  const alfredoFields = ['altas', 'notas', 'contactos', 'consultas'];
  const panelFields = ['seguimientos_humano', 'seguimientos_auto', 'wa_compatibles'];

  const totals = {
    jose: {
      captaciones_nuevas: joseCaptaciones,
      importes_automaticos: joseImportSeg,
      seguimientos_manuales_panel: panelSeg,
      nota: 'Captación Kelify/Telegram + comentarios firmados José',
    },
    alfredo: {
      compradores_nuevos: alfredoAltas,
      notas_en_periodo: alfredoNotas,
      contactos_en_notas: alfredoContactos,
      consultas_gestión_proxy: alfredoConsultasProxy,
      nota: 'Basado en compradores.notas con sello [fecha]. appendCompradorNota no sella ultimo_contacto_at.',
    },
    panel: {
      seguimientos_manuales: panelSeg,
      wa_avisos_compatibles: panelWaCompat,
    },
    javier: {
      disponible: false,
      mensaje:
        'Sin firma en BD. Misma métrica que José en captación; diferenciar solo con logs VPS (slot :15).',
    },
  };

  let eventosVps = null;
  try {
    const { listCaptadorEvents, aggregateCaptadorEvents } = await import('./captador-events-api.js');
    const evRows = await listCaptadorEvents({ since, limit: 2000 });
    if (evRows) {
      eventosVps = aggregateCaptadorEvents(evRows, granularity, sinceMs);
      totals.javier = {
        disponible: true,
        eventos: eventosVps.byAgent.javier || 0,
        contactos: eventosVps.contacts.javier || 0,
        primeros_contactos: eventosVps.firstContacts.javier || 0,
        mensaje: 'Contador desde tabla captador_eventos (VPS).',
      };
      totals.eventos_vps = {
        total: Object.values(eventosVps.byAgent).reduce((a, b) => a + b, 0),
        by_agent: eventosVps.byAgent,
        by_tipo: eventosVps.byTipo,
        contactos: eventosVps.contacts,
        primeros_contactos: eventosVps.firstContacts,
      };
    }
  } catch {
    /* migración 076 pendiente */
  }

  const periodLabel =
    granularity === 'day' ? 'día' : granularity === 'week' ? 'semana' : 'mes';

  return {
    ok: true,
    periodo: { days, since, granularity, label: periodLabel },
    totals,
    series: {
      jose: seriesFromMap(joseMap, bucketKeys, joseFields),
      alfredo: seriesFromMap(alfredoMap, bucketKeys, alfredoFields),
      panel: seriesFromMap(panelMap, bucketKeys, panelFields),
    },
    hoy: {
      jose:
        (joseMap[bucketKeys[bucketKeys.length - 1]]?.captaciones || 0) +
        (joseMap[bucketKeys[bucketKeys.length - 1]]?.importes_auto || 0),
      alfredo: alfredoMap[bucketKeys[bucketKeys.length - 1]]?.notas || 0,
    },
    semana: totalsRolling(bucketKeys, joseMap, alfredoMap, 7),
    mes: totalsRolling(bucketKeys, joseMap, alfredoMap, 30),
    eventos_vps: eventosVps,
  };
}

function totalsRolling(keys, joseMap, alfredoMap, n) {
  const slice = keys.slice(-Math.min(n, keys.length));
  let jose = 0;
  let alfredo = 0;
  for (const k of slice) {
    jose +=
      (joseMap[k]?.captaciones || 0) +
      (joseMap[k]?.importes_auto || 0) +
      (joseMap[k]?.primeros_contactos_listing || 0);
    alfredo += (alfredoMap[k]?.notas || 0) + (alfredoMap[k]?.altas || 0);
  }
  return { jose, alfredo, buckets: slice.length };
}