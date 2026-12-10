/**
 * Importación de citas desde feeds iCal/ICS (p. ej. Zoho Calendar de Juan/Daniel).
 */
import { getCalendarIcalFeeds } from './integration-secrets.js';
import { getCalendarSyncWindow } from './google-calendar.js';

function unfoldIcs(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  for (const line of lines) {
    if (line.startsWith(' ') || line.startsWith('\t')) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

function parseIcsDateValue(raw, tzid) {
  const v = String(raw || '').trim();
  if (!v) return null;
  if (/^\d{8}$/.test(v)) {
    return new Date(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}T10:00:00`).toISOString();
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  if (m[7]) {
    return new Date(
      `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`,
    ).toISOString();
  }
  const offset = tzid && /madrid|europe/i.test(tzid) ? '+01:00' : 'Z';
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${offset}`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function parseIcsEvents(icsText) {
  const lines = unfoldIcs(icsText);
  const events = [];
  let inEvent = false;
  let cur = {};
  let tzid = 'Europe/Madrid';
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      if (cur.uid && (cur.dtstart || cur.start)) {
        events.push({
          uid: cur.uid,
          summary: cur.summary || 'Cita',
          description: cur.description || '',
          startIso: cur.dtstart || cur.start,
          status: cur.status === 'CANCELLED' ? 'cancelled' : 'confirmed',
          location: cur.location || '',
          feedId: cur._feedId || null,
        });
      }
      continue;
    }
    if (!inEvent) {
      if (line.startsWith('X-WR-TIMEZONE:')) tzid = line.split(':')[1] || tzid;
      continue;
    }
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const head = line.slice(0, idx);
    const val = line.slice(idx + 1);
    if (head.startsWith('DTSTART')) {
      const parts = head.split(';');
      const tz = parts.find((p) => p.startsWith('TZID='))?.slice(5) || tzid;
      cur.dtstart = parseIcsDateValue(val, tz);
    } else if (head.startsWith('SUMMARY')) cur.summary = val;
    else if (head.startsWith('DESCRIPTION')) cur.description = val.replace(/\\n/g, '\n');
    else if (head.startsWith('UID')) cur.uid = val;
    else if (head.startsWith('LOCATION')) cur.location = val;
    else if (head.startsWith('STATUS')) cur.status = val;
  }
  return events;
}

/** Formato compatible con sync Google → tabla visitas. */
export function icalEventToCalendarShape(ev, feedLabel) {
  if (!ev?.startIso) return null;
  const prefix = feedLabel ? `[${feedLabel}] ` : '';
  return {
    id: `ical:${ev.feedId || 'feed'}:${ev.uid}`,
    summary: `${prefix}${ev.summary || 'Cita'}`.trim(),
    description: [ev.description, ev.location].filter(Boolean).join('\n'),
    start: { dateTime: ev.startIso },
    status: ev.status === 'cancelled' ? 'cancelled' : 'confirmed',
    htmlLink: null,
    _fromIcal: true,
  };
}

export function icalMarker(eventId) {
  return `[ical:${eventId}]`;
}

async function fetchIcsUrl(url) {
  const u = String(url || '').trim();
  if (!u.startsWith('https://')) return { ok: false, error: 'URL debe ser https' };
  const res = await fetch(u, {
    headers: {
      Accept: 'text/calendar,text/plain,*/*',
      'User-Agent': 'NuevaHabitat-VisitasSync/1.0',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  const text = await res.text();
  if (!/BEGIN:VCALENDAR/i.test(text)) return { ok: false, error: 'No parece un calendario ICS' };
  return { ok: true, text };
}

/**
 * Eventos de todos los feeds configurados (Zoho u otros) en ventana de sync visitas.
 */
export async function listIcalFeedEvents(windowOpts = {}) {
  const feeds = await getCalendarIcalFeeds();
  if (!feeds.length) return { events: [], feeds: [], errors: [] };

  const { daysBack, daysAhead } = { ...getCalendarSyncWindow(), ...windowOpts };
  const now = Date.now();
  const minT = now - daysBack * 86400000;
  const maxT = now + daysAhead * 86400000;

  const events = [];
  const errors = [];
  for (const feed of feeds) {
    const fetched = await fetchIcsUrl(feed.url);
    if (!fetched.ok) {
      errors.push({ id: feed.id, label: feed.label, error: fetched.error });
      continue;
    }
    const parsed = parseIcsEvents(fetched.text);
    for (const ev of parsed) {
      ev._feedId = feed.id;
      const t = new Date(ev.startIso).getTime();
      if (Number.isNaN(t) || t < minT || t > maxT) continue;
      const shaped = icalEventToCalendarShape(ev, feed.label);
      if (shaped) events.push(shaped);
    }
  }
  return { events, feeds: feeds.map((f) => ({ id: f.id, label: f.label })), errors };
}

/** Filas tipo visita para la agenda (vista directa del iCal, sin depender solo de Supabase). */
export function icalEventsToAgendaRows(events) {
  return (events || []).map((ev) => {
    const start = ev.start?.dateTime || ev.start?.date;
    const fecha_hora = start
      ? ev.start.dateTime
        ? new Date(ev.start.dateTime).toISOString()
        : new Date(`${ev.start.date}T10:00:00`).toISOString()
      : null;
    const summary = String(ev.summary || 'Cita').replace(/\\n/g, ' ').trim();
    const desc = ev.description || '';
    return {
      id: ev.id ? `ical-live:${ev.id}` : null,
      estado: ev.status === 'cancelled' ? 'cancelada' : 'confirmada',
      fecha_hora,
      notas: `${summary}${desc ? `\n${desc}` : ''}`.trim(),
      tipo_solicitud: /visita/i.test(summary) ? 'visita' : 'visita',
      _fromIcalLive: true,
      inmuebles: null,
      leads: null,
      perfiles: null,
    };
  }).filter((r) => r.fecha_hora);
}