/**
 * Volumen de WhatsApp enviados (mensajes reales, deduplicados).
 * Misma base que Bots → Contactos WA: captador_eventos + comprador_inmueble_wa_avisos.
 */
import { collectDedupedWaItemsSince, isWaMensajeEnviado } from './bots-wa-timeline.js';
import { SB_URL, svcHeaders } from './supabase-server.js';

export { isWaMensajeEnviado };

/** ISO medianoche Europe/Madrid para una fecha (YYYY-MM-DD en Madrid o Date). */
export function startOfDayMadridIso(forDate) {
  const day =
    typeof forDate === 'string'
      ? forDate
      : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(forDate || new Date());
  const probe = new Date(`${day}T12:00:00Z`);
  const off = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(probe)
    .find((p) => p.type === 'timeZoneName')?.value;
  const m = off && off.match(/GMT([+-])(\d+)/);
  const sign = m ? m[1] : '+';
  const hours = m ? m[2].padStart(2, '0') : '01';
  return new Date(`${day}T00:00:00${sign}${hours}:00`).toISOString();
}

export function madridYmd(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(iso));
}

function startOfWeekMadridIso(now = new Date()) {
  const today = madridYmd(now);
  const noon = new Date(`${today}T12:00:00Z`);
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', weekday: 'short' }).format(noon);
  const idx = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[wd.slice(0, 3)] ?? 1;
  const mondayOffset = idx === 0 ? -6 : 1 - idx;
  const monday = new Date(noon.getTime() + mondayOffset * 86400000);
  return startOfDayMadridIso(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(monday));
}

function startOfMonthMadridIso(now = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(now);
  const [y, m] = ymd.split('-');
  return startOfDayMadridIso(`${y}-${m}-01`);
}

function startOfYearMadridIso(now = new Date()) {
  const y = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(now);
  return startOfDayMadridIso(`${y}-01-01`);
}

function countInWindow(items, sinceIso) {
  const cut = new Date(sinceIso).getTime();
  return items.filter((it) => new Date(it.created_at).getTime() >= cut).length;
}

function bucketByMadridDay(items) {
  const map = {};
  for (const it of items) {
    const k = madridYmd(it.created_at);
    map[k] = (map[k] || 0) + 1;
  }
  return map;
}

function madridYm(iso) {
  return madridYmd(iso).slice(0, 7);
}

function hasWaTel(telefono) {
  const d = String(telefono || '').replace(/\D/g, '');
  return d.length >= 9;
}

async function fetchKelifyTelegramImportsSince(sinceIso) {
  const params = new URLSearchParams();
  params.set('select', 'id,telefono,created_at,fuente');
  params.set('fuente', 'in.(kelify,telegram)');
  params.set('created_at', `gte.${sinceIso}`);
  params.set('order', 'created_at.asc');
  params.set('limit', '5000');
  const res = await fetch(`${SB_URL}/rest/v1/particulares?${params}`, { headers: svcHeaders() });
  if (!res.ok) return [];
  return res.json();
}

/** WA enviados a cada particular (desde inicio de ventana de fetch). */
function indexParticularWaEnviados(enviados) {
  const byPart = new Map();
  for (const it of enviados) {
    if (it.cliente_tipo !== 'particular' || !it.particular_id) continue;
    const id = String(it.particular_id);
    let rec = byPart.get(id);
    if (!rec) {
      rec = { primer_msgs: 0, seguimiento_msgs: 0, first_primer_at: null };
      byPart.set(id, rec);
    }
    const t = new Date(it.created_at).getTime();
    if (it.categoria === 'primer_contacto') {
      rec.primer_msgs += 1;
      if (rec.first_primer_at == null || t < rec.first_primer_at) rec.first_primer_at = t;
    } else if (it.categoria === 'seguimiento') {
      rec.seguimiento_msgs += 1;
    }
  }
  return byPart;
}

/**
 * Importaciones Kelify/Telegram en el periodo vs teléfono, primer WA y seguimientos WA.
 */
function summarizeImportPipeline(imports, byPartWa, enviados, sinceIso) {
  const cut = new Date(sinceIso).getTime();
  const imp = imports.filter((p) => new Date(p.created_at).getTime() >= cut);

  let con_tel = 0;
  let sin_tel = 0;
  let con_tel_primer_wa = 0;
  let con_tel_primer_wa_en_periodo = 0;

  for (const p of imp) {
    const telOk = hasWaTel(p.telefono);
    const wa = byPartWa.get(String(p.id));
    if (telOk) {
      con_tel += 1;
      if (wa?.primer_msgs > 0) {
        con_tel_primer_wa += 1;
        if (wa.first_primer_at != null && wa.first_primer_at >= cut) {
          con_tel_primer_wa_en_periodo += 1;
        }
      }
    } else {
      sin_tel += 1;
    }
  }

  const w = enviados.filter((it) => {
    if (new Date(it.created_at).getTime() < cut) return false;
    return (
      it.cliente_tipo === 'particular' && ['primer_contacto', 'seguimiento'].includes(it.categoria)
    );
  });
  const primer_msgs = w.filter((it) => it.categoria === 'primer_contacto').length;
  const seg_msgs = w.filter((it) => it.categoria === 'seguimiento').length;
  const partsConSeg = new Set();
  for (const it of w) {
    if (it.categoria === 'seguimiento' && it.particular_id) {
      partsConSeg.add(String(it.particular_id));
    }
  }

  const total_seg_msgs_part = [...byPartWa.values()].reduce((n, r) => n + r.seguimiento_msgs, 0);

  return {
    importados: imp.length,
    importados_con_telefono: con_tel,
    importados_sin_telefono: sin_tel,
    importados_con_tel_primer_wa_enviado: con_tel_primer_wa,
    importados_con_tel_primer_wa_en_periodo: con_tel_primer_wa_en_periodo,
    pendientes_primer_wa_con_tel: Math.max(0, con_tel - con_tel_primer_wa),
    tasa_primer_wa_sobre_import_con_tel_pct:
      con_tel > 0 ? Math.round((con_tel_primer_wa / con_tel) * 1000) / 10 : null,
    mensajes_primer_contacto: primer_msgs,
    mensajes_seguimiento: seg_msgs,
    particulares_con_seguimiento_wa: partsConSeg.size,
    media_seguimientos_wa_por_particular:
      partsConSeg.size > 0 ? Math.round((seg_msgs / partsConSeg.size) * 10) / 10 : null,
    seguimientos_wa_acumulados_en_ventana: total_seg_msgs_part,
  };
}

function summarizeWaWindow(items, sinceIso) {
  const cut = new Date(sinceIso).getTime();
  const w = items.filter((it) => new Date(it.created_at).getTime() >= cut);
  const byAgent = (ag) => w.filter((it) => it.agent === ag).length;
  const byCat = (c) => w.filter((it) => it.categoria === c).length;
  const byCats = (arr) => w.filter((it) => arr.includes(it.categoria)).length;
  return {
    total: w.length,
    particular: w.filter((it) => it.cliente_tipo === 'particular').length,
    comprador: w.filter((it) => it.cliente_tipo === 'comprador').length,
    primer_contacto: byCat('primer_contacto'),
    seguimiento: byCat('seguimiento'),
    piso_aviso: byCats(['piso_comercial', 'piso_nuevo', 'rebaja']),
    jose: byAgent('jose'),
    javier: byAgent('javier'),
    alfredo: byAgent('alfredo'),
  };
}

async function waEmbudoCaptacionParticulares(enviados, sinceYearIso) {
  const cut = new Date(sinceYearIso).getTime();
  const conWa = new Set();
  const primerWa = new Set();
  for (const it of enviados) {
    const t = new Date(it.created_at).getTime();
    if (t < cut || it.cliente_tipo !== 'particular' || !it.particular_id) continue;
    conWa.add(String(it.particular_id));
    if (it.categoria === 'primer_contacto') primerWa.add(String(it.particular_id));
  }
  const ids = [...conWa];
  const empty = {
    particulares_con_wa_anio: 0,
    con_primer_wa_anio: 0,
    fichas_kelify_telegram: 0,
    estado_captado: 0,
    estado_contactado_o_mas: 0,
    estado_visita_o_mas: 0,
    tasa_captado_pct: null,
    tasa_captado_sobre_primer_wa_pct: null,
  };
  if (!ids.length) return empty;

  const rows = [];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const q = `${SB_URL}/rest/v1/particulares?id=in.(${chunk.join(',')})&fuente=in.(kelify,telegram)&select=id,estado,fuente`;
    const res = await fetch(q, { headers: svcHeaders() });
    if (!res.ok) continue;
    rows.push(...(await res.json()));
  }
  const captados = rows.filter((p) => p.estado === 'captado').length;
  const contactadoPlus = rows.filter((p) =>
    ['contactado', 'visita', 'negociacion', 'captado'].includes(p.estado),
  ).length;
  const visitaPlus = rows.filter((p) => ['visita', 'negociacion', 'captado'].includes(p.estado)).length;
  const n = conWa.size;
  const nPrimer = primerWa.size;
  return {
    particulares_con_wa_anio: n,
    con_primer_wa_anio: nPrimer,
    fichas_kelify_telegram: rows.length,
    estado_captado: captados,
    estado_contactado_o_mas: contactadoPlus,
    estado_visita_o_mas: visitaPlus,
    tasa_captado_pct: n > 0 ? Math.round((captados / n) * 1000) / 10 : null,
    tasa_captado_sobre_primer_wa_pct: nPrimer > 0 ? Math.round((captados / nPrimer) * 1000) / 10 : null,
  };
}

/**
 * KPIs de mensajes WA enviados (hoy / semana / mes / año natural Madrid + gráfico diario).
 * @param {{ chartDays?: number }} opts
 */
export async function buildBotsWaVolumeStats(opts = {}) {
  const chartDays = Math.min(Math.max(Number(opts.chartDays) || 45, 14), 90);
  const now = new Date();
  const sinceYear = startOfYearMadridIso(now);
  const sinceChart = startOfDayMadridIso(new Date(now.getTime() - (chartDays - 1) * 86400000));
  const fetchSince =
    new Date(sinceYear).getTime() < new Date(sinceChart).getTime() ? sinceYear : sinceChart;

  const { items: allItems, meta } = await collectDedupedWaItemsSince(fetchSince, { mode: 'volume' });
  const enviados = allItems.filter(isWaMensajeEnviado);
  const encolados = allItems.filter((it) => {
    const st = String(it.status || '').toLowerCase();
    return (st === 'pending' || st === 'processing') && it.source === 'cola';
  });

  const sinceHoy = startOfDayMadridIso(now);
  const sinceSem = startOfWeekMadridIso(now);
  const sinceMes = startOfMonthMadridIso(now);

  const porClienteAnio = { particular: 0, comprador: 0, otro: 0 };
  const yearCut = new Date(sinceYear).getTime();
  for (const it of enviados) {
    if (new Date(it.created_at).getTime() < yearCut) continue;
    const cli = it.cliente_tipo === 'particular' ? 'particular' : it.cliente_tipo === 'comprador' ? 'comprador' : 'otro';
    porClienteAnio[cli]++;
  }

  const dayMap = bucketByMadridDay(enviados);
  const chart = [];
  for (let i = chartDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = madridYmd(d);
    const [, mo, da] = key.split('-');
    chart.push({ key, label: `${mo}-${da}`, n: dayMap[key] || 0 });
  }

  const monthMap = {};
  for (const it of enviados) {
    const ym = madridYm(it.created_at);
    monthMap[ym] = (monthMap[ym] || 0) + 1;
  }
  const chart_mensual = [];
  const [y0, m0] = madridYmd(now).split('-').map(Number);
  for (let i = 11; i >= 0; i--) {
    let ym = m0 - i;
    let y = y0;
    while (ym < 1) {
      ym += 12;
      y -= 1;
    }
    const key = `${y}-${String(ym).padStart(2, '0')}`;
    const labelDate = new Date(Date.UTC(y, ym - 1, 15, 12, 0, 0));
    chart_mensual.push({
      key,
      label: labelDate.toLocaleDateString('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      n: monthMap[key] || 0,
    });
  }

  const embudo_captacion_wa = await waEmbudoCaptacionParticulares(enviados, sinceYear);

  const importsKelify = await fetchKelifyTelegramImportsSince(sinceYear);
  const waPorParticular = indexParticularWaEnviados(enviados);
  const pipeline_importacion = {
    hoy: summarizeImportPipeline(importsKelify, waPorParticular, enviados, sinceHoy),
    semana: summarizeImportPipeline(importsKelify, waPorParticular, enviados, sinceSem),
    mes: summarizeImportPipeline(importsKelify, waPorParticular, enviados, sinceMes),
    anio: summarizeImportPipeline(importsKelify, waPorParticular, enviados, sinceYear),
  };

  return {
    ok: true,
    definicion:
      'Mensajes WhatsApp enviados (status done / KPI wa_* / aviso panel). Sin encolados pendientes. Deduplicado como en Bots → Contactos WA.',
    timezone: 'Europe/Madrid',
    periodos: {
      hoy: countInWindow(enviados, sinceHoy),
      semana: countInWindow(enviados, sinceSem),
      mes: countInWindow(enviados, sinceMes),
      anio: countInWindow(enviados, sinceYear),
    },
    por_agente: {
      jose: countInWindow(
        enviados.filter((it) => it.agent === 'jose'),
        sinceYear,
      ),
      javier: countInWindow(
        enviados.filter((it) => it.agent === 'javier'),
        sinceYear,
      ),
      alfredo: countInWindow(
        enviados.filter((it) => it.agent === 'alfredo'),
        sinceYear,
      ),
      anio_sistema: countInWindow(
        enviados.filter((it) => !['jose', 'javier', 'alfredo'].includes(it.agent)),
        sinceYear,
      ),
    },
    por_agente_mes: {
      jose: countInWindow(
        enviados.filter((it) => it.agent === 'jose'),
        sinceMes,
      ),
      javier: countInWindow(
        enviados.filter((it) => it.agent === 'javier'),
        sinceMes,
      ),
      alfredo: countInWindow(
        enviados.filter((it) => it.agent === 'alfredo'),
        sinceMes,
      ),
    },
    por_cliente_anio: porClienteAnio,
    desglose: {
      hoy: summarizeWaWindow(enviados, sinceHoy),
      semana: summarizeWaWindow(enviados, sinceSem),
      mes: summarizeWaWindow(enviados, sinceMes),
      anio: summarizeWaWindow(enviados, sinceYear),
    },
    embudo_captacion_wa,
    pipeline_importacion,
    encolados_ahora: encolados.length,
    chart_diario: chart,
    chart_mensual,
    meta: {
      since_fetch: fetchSince,
      raw_items: meta.raw_count,
      deduped: meta.deduped_count,
      enviados_total_en_ventana: enviados.length,
      eventos_leidos: meta.eventos_leidos,
      avisos_leidos: meta.avisos_leidos,
    },
  };
}