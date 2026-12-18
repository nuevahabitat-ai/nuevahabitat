/** Particulares (seguimientos captación) — Supabase service role */
import { SB_URL, svcHeaders } from './supabase-server.js';

const SELECT_BASE =
  'id,titulo,telefono,contacto_nombre,zona,municipio,proxima_alarma_at,estado,ultimo_contacto_at,fuente,url,precio,habitaciones,m2';
const SELECT_EXTRA = 'tipo_operacion,tipo_inmueble,publicado_por';

export const PARTICULARES_API_LIMIT_MAX = 80;

const TIPOS_OPERACION = new Set(['venta', 'alquiler']);
const PUBLICADO_POR = new Set(['particular', 'agencia']);

/** 'profesional' (valor histórico) se normaliza a 'agencia'. */
function normPublicadoPor(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s === 'profesional' || s === 'agencia') return 'agencia';
  if (s === 'particular') return 'particular';
  return '';
}

export function publicParticular(row) {
  if (!row) return null;
  return {
    id: row.id,
    titulo: row.titulo ?? null,
    telefono: row.telefono ?? null,
    contacto_nombre: row.contacto_nombre ?? null,
    zona: row.zona ?? null,
    municipio: row.municipio ?? null,
    proxima_alarma_at: row.proxima_alarma_at ?? null,
    estado: row.estado ?? null,
    ultimo_contacto_at: row.ultimo_contacto_at ?? null,
    fuente: row.fuente ?? null,
    url: row.url ?? null,
    precio: row.precio != null ? Number(row.precio) : null,
    habitaciones: row.habitaciones != null ? Number(row.habitaciones) : null,
    m2: row.m2 != null ? Number(row.m2) : null,
    tipo_operacion: row.tipo_operacion ?? null,
    tipo_inmueble: row.tipo_inmueble ?? null,
    publicado_por: normPublicadoPor(row.publicado_por) || null,
  };
}

function cleanTipoInmueble(v) {
  const s = String(v || '').trim().toLowerCase();
  return /^[a-zñáéíóú]{3,20}$/.test(s) ? s : '';
}

/**
 * Filtros opcionales (compatibles con Captador/Alfredo):
 *   tipo_operacion=venta|alquiler
 *   tipo_inmueble=piso|local|casa|...
 *   publicado_por=particular|agencia (alias: profesional)
 */
export async function listParticulares({
  mode = 'activos',
  limit = 50,
  tipoOperacion = '',
  tipoInmueble = '',
  publicadoPor = '',
} = {}) {
  const op = String(tipoOperacion || '').trim().toLowerCase();
  const tipo = cleanTipoInmueble(tipoInmueble);
  const por = normPublicadoPor(publicadoPor);

  const buildParams = (select) => {
    const params = new URLSearchParams();
    params.set('select', select);
    params.set('activo', 'eq.true');
    params.set('estado', 'not.in.(captado,descartado)');
    params.set('order', 'proxima_alarma_at.asc.nullslast,created_at.desc');
    params.set('limit', String(Math.min(Math.max(limit, 1), PARTICULARES_API_LIMIT_MAX)));
    if (TIPOS_OPERACION.has(op)) params.set('tipo_operacion', `eq.${op}`);
    if (tipo) params.set('tipo_inmueble', `eq.${tipo}`);
    if (PUBLICADO_POR.has(por)) {
      // En BD conviven 'agencia' (nuevo) y 'profesional' (histórico).
      params.set('publicado_por', por === 'agencia' ? 'in.(agencia,profesional)' : 'eq.particular');
    }

    const now = new Date();
    if (mode === 'alarmas') {
      params.set('proxima_alarma_at', `lte.${now.toISOString()}`);
    } else if (mode === 'hoy') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      params.set('proxima_alarma_at', `gte.${start.toISOString()}`);
      params.append('proxima_alarma_at', `lte.${end.toISOString()}`);
    }
    return params;
  };

  let res = await fetch(`${SB_URL}/rest/v1/particulares?${buildParams(`${SELECT_BASE},${SELECT_EXTRA}`)}`, {
    headers: svcHeaders(),
  });
  // Si la migración 081 aún no está aplicada, reintenta con las columnas base.
  if (!res.ok && res.status === 400) {
    res = await fetch(`${SB_URL}/rest/v1/particulares?${buildParams(SELECT_BASE)}`, {
      headers: svcHeaders(),
    });
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
