/**
 * Inmueble publicado → marcar particular captado por teléfono + evento VPS.
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { normalizePhoneES } from './compradores-api.js';
import { ingestCaptadorEvents } from './captador-events-api.js';

const INM_SELECT =
  'id,ref,titulo,precio,estado,propietario_nombre,propietario_telefono,created_at,updated_at,cartera_privada';
const PART_SELECT = 'id,titulo,telefono,estado,contacto_nombre,activo';

function digits9(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
}

export async function findParticularByPhone(telefono) {
  const norm = normalizePhoneES(telefono);
  const tail = digits9(norm || telefono);
  if (!tail) return null;
  const res = await fetch(
    `${SB_URL}/rest/v1/particulares?activo=eq.true&estado=not.eq.descartado&select=${encodeURIComponent(PART_SELECT)}&telefono=not.is.null&limit=800`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  for (const p of rows || []) {
    if (digits9(p.telefono) === tail) return p;
  }
  return null;
}

export async function markParticularCaptado(particularId, { refInmueble, inmuebleId, source = 'cron' } = {}) {
  const now = new Date().toISOString();
  const patch = {
    estado: 'captado',
    ultimo_contacto_at: now,
    proxima_alarma_at: null,
    updated_at: now,
  };
  const res = await fetch(`${SB_URL}/rest/v1/particulares?id=eq.${encodeURIComponent(particularId)}`, {
    method: 'PATCH',
    headers: { ...svcHeaders(), Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await res.text());
  const comentario = `Inmueble publicado${refInmueble ? ` (${refInmueble})` : ''}. Marcado captado (${source}).`;
  await fetch(`${SB_URL}/rest/v1/particulares_seguimientos`, {
    method: 'POST',
    headers: svcHeaders(),
    body: JSON.stringify({ particular_id: particularId, comentario }),
  });
  const idem = `particular_captado:${particularId}:${inmuebleId || refInmueble || 'x'}`;
  await ingestCaptadorEvents([
    {
      agent: 'sistema',
      tipo: 'particular_captado',
      channel: 'panel',
      entity_type: 'particular',
      entity_id: particularId,
      prioridad: 2,
      payload: {
        estado: 'captado',
        inmueble_id: inmuebleId,
        inmueble_ref: refInmueble,
        source,
      },
      idempotency_key: idem,
    },
    {
      agent: 'sistema',
      tipo: 'particular_estado',
      channel: 'panel',
      entity_type: 'particular',
      entity_id: particularId,
      prioridad: 2,
      payload: { estado: 'captado', motivo: 'inmueble_publicado', inmueble_ref: refInmueble },
      idempotency_key: `${idem}:estado`,
    },
  ]).catch(() => null);
  return { ok: true, particular_id: particularId, idempotency_key: idem };
}

export async function syncParticularCaptadoForInmueble(inm) {
  if (!inm?.id || inm.cartera_privada) return { ok: true, skipped: 'no_publicable' };
  const estado = inm.estado || 'disponible';
  if (estado !== 'disponible') return { ok: true, skipped: 'estado' };
  const tel = inm.propietario_telefono;
  if (!tel) return { ok: true, skipped: 'sin_telefono' };
  const part = await findParticularByPhone(tel);
  if (!part) return { ok: true, skipped: 'sin_particular' };
  if (part.estado === 'captado') return { ok: true, skipped: 'ya_captado', particular_id: part.id };
  return markParticularCaptado(part.id, {
    refInmueble: inm.ref,
    inmuebleId: inm.id,
    source: 'auto_sync',
  });
}

export async function runParticularCaptadoSyncCron(opts = {}) {
  const days = opts.days ?? 14;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const res = await fetch(
    `${SB_URL}/rest/v1/inmuebles?estado=eq.disponible&cartera_privada=eq.false&updated_at=gte.${encodeURIComponent(since)}&select=${encodeURIComponent(INM_SELECT)}&order=updated_at.desc&limit=${opts.scanLimit ?? 40}`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  const stats = { scanned: (rows || []).length, captados: 0, skipped: 0, details: [], errors: [] };
  for (const inm of rows || []) {
    if (opts.dryRun) continue;
    try {
      const r = await syncParticularCaptadoForInmueble(inm);
      if (r.particular_id && r.ok && !r.skipped) {
        stats.captados++;
        stats.details.push({ ref: inm.ref, particular_id: r.particular_id });
      } else stats.skipped++;
    } catch (e) {
      stats.errors.push(`${inm.ref}: ${e.message}`);
    }
  }
  return { ok: true, ...stats };
}