/**
 * Alarma comprador → panel_dispatch_wa (misma cola que pisos/rebajas; Alfredo envía en 1–2 min).
 */
import { ingestCaptadorEvents } from './captador-events-api.js';

/**
 * PETICIÓN DE DANIEL (2-dic-2026): cada voz se presenta con SU nombre.
 * A los compradores les escribe Alfredo (o Javier, si el aviso lo manda la
 * línea 3006), nunca un "equipo" anónimo ni un nombre humano.
 */
export function buildCompradorAlarmaWaText(c, sender = 'Alfredo') {
  const nombre = (c.nombre || '').trim().split(/\s+/)[0] || '';
  const hola = nombre ? `Hola ${nombre},` : 'Hola,';
  const zona = (c.zona_buscada || '').trim();
  const donde = zona ? ` seguimos buscando en ${zona}.` : ' seguimos buscando piso en tu zona.';
  return [
    hola,
    `Te escribo de Nueva Hábitat para recordarte que${donde}`,
    'Si te interesa, dime qué zonas y presupuesto te encajan y te mando las opciones disponibles.',
    'Si ya no te interesa, dímelo y dejo de escribirte.',
    `— ${sender}, Nueva Hábitat`,
  ].join(' ');
}

function dayKeyMadrid() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}

/**
 * Un evento panel_dispatch_wa por comprador (prioridad 0 = alarma).
 * @returns {{ ok, queued, ingest, skipped }}
 */
export async function dispatchCompradoresAlarmaWa(compradores, opts = {}) {
  const list = (compradores || []).filter(
    (c) => c?.id && c.telefono && String(c.telefono).replace(/\D/g, '').length >= 9,
  );
  if (!list.length) {
    return { ok: true, queued: 0, skipped: (compradores || []).length, reason: 'sin teléfonos válidos' };
  }
  const day = dayKeyMadrid();
  const agent = opts.agent || 'alfredo';
  // El comprador lo firma quien lo manda: Alfredo en su línea, Javier si el
  // aviso sale por la 3006.
  const sender = agent === 'javier' ? 'Javier' : 'Alfredo';
  const events = list.map((c) => {
    const batchId = `alarma_wa:${c.id}:${day}`;
    const text = buildCompradorAlarmaWaText(c, sender);
    return {
      agent,
      tipo: 'panel_dispatch_wa',
      channel: 'whatsapp',
      entity_type: 'comprador',
      entity_id: c.id,
      prioridad: 0,
      payload: {
        batch_id: batchId,
        motivo: 'seguimiento_comprador',
        wa_kind: 'buyer',
        registrar_seguimiento: true,
        alarm_days: opts.alarmDays ?? 14,
        messages: [
          {
            comprador_id: c.id,
            telefono: c.telefono,
            text,
            nombre: c.nombre,
            motivo: 'seguimiento_comprador',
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
  return {
    ok: ingest.ok,
    queued: ingest.ok ? events.length : 0,
    ingest,
    duplicated: ingest.duplicated ?? 0,
  };
}