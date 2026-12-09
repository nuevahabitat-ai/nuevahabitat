/**
 * Volumen de WhatsApp enviados (mensajes reales, deduplicados).
 * Misma base que Bots → Contactos WA: captador_eventos + comprador_inmueble_wa_avisos.
 */
import { collectDedupedWaItemsSince, isWaMensajeEnviado } from './bots-wa-timeline.js';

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
    encolados_ahora: encolados.length,
    chart_diario: chart,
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