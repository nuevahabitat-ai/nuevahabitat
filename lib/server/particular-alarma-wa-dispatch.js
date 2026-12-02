/**
 * Alarma particular → panel_dispatch_wa (José/Javier, kind followup).
 */
import { ingestCaptadorEvents } from './captador-events-api.js';

/**
 * PETICIÓN DE DANIEL (2-dic-2026): cada voz se presenta con SU nombre.
 * Aquí firma el captador al que le toca el aviso (José o Javier), no un
 * "equipo" anónimo ni un nombre humano.
 */
export function buildParticularAlarmaWaText(p, sender = 'José') {
  const nombre = (p.contacto_nombre || p.titulo || '').trim().split(/\s+/)[0] || '';
  const hola = nombre ? `Hola ${nombre},` : 'Hola,';
  const zona = [p.barrio, p.municipio, p.zona].filter(Boolean).join(', ') || '';
  const donde = zona ? ` en ${zona}` : '';
  return [
    hola,
    `Te escribo de Nueva Hábitat${donde} por el seguimiento de tu inmueble.`,
    '¿Te sigue interesando vender o alquilar? Dinos el precio que quieres y te enviamos los compradores que encajan.',
    'Si ya no está disponible, dínoslo y cerramos el seguimiento.',
    `— ${sender}, Nueva Hábitat`,
  ].join(' ');
}

function dayKeyMadrid() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}

export async function dispatchParticularesAlarmaWa(particulares, opts = {}) {
  const agent = opts.agent === 'javier' ? 'javier' : 'jose';
  const list = (particulares || []).filter(
    (p) => p?.id && p.telefono && String(p.telefono).replace(/\D/g, '').length >= 9,
  );
  if (!list.length) return { ok: true, queued: 0, skipped: (particulares || []).length };
  const day = dayKeyMadrid();
  const events = list.map((p) => {
    const batchId = `alarma_part_wa:${p.id}:${day}`;
    return {
      agent,
      tipo: 'panel_dispatch_wa',
      channel: 'whatsapp',
      entity_type: 'particular',
      entity_id: p.id,
      prioridad: 0,
      payload: {
        batch_id: batchId,
        motivo: 'seguimiento_particular',
        wa_kind: 'followup',
        registrar_seguimiento: true,
        alarm_days: opts.alarmDays ?? 14,
        messages: [
          {
            particular_id: p.id,
            telefono: p.telefono,
            text: buildParticularAlarmaWaText(p, agent === 'javier' ? 'Javier' : 'José'),
            nombre: p.contacto_nombre || p.titulo,
            motivo: 'seguimiento_particular',
          },
        ],
        respect_wa_limits: true,
        max_recipients: 1,
        source: opts.source || 'panel',
      },
      idempotency_key: batchId,
    };
  });
  const ingest = await ingestCaptadorEvents(events);
  return { ok: ingest.ok, queued: ingest.ok ? events.length : 0, ingest };
}