/**
 * Techo compraventa — orden de prioridad (negocio operador):
 * 1) Respuesta cuestionario Alfredo (WhatsApp comprador / Ficha: / mensaje interés)
 * 2) Primer lead Idealista (precio del anuncio por el que escribió)
 * 3) Sin fuente fiable → no imponer techo desde José/Kelify ni catálogo NH
 */
import { parseWhatsappCompradorPatch } from './alfredo-comprador-parse.js';
import { respuestasEnNotas, fichasEnNotas } from './alfredo-ficha-enrich.js';
import {
  PRESUPUESTO_MARGEN_INFER,
  parseDeclaradoPresupuestoMaxFromNotas,
} from './comprador-infer-criterios.js';
import { clampPresupuestoPatch } from './comprador-presupuesto-guard.js';

function pairFromMax(max, fuente) {
  const m = Math.round(Number(max));
  if (!Number.isFinite(m) || m < 40_000) return null;
  return {
    presupuesto_max: m,
    presupuesto_min: Math.max(40_000, m - PRESUPUESTO_MARGEN_INFER),
    fuente,
  };
}

function precioEnLineaIdealista(line) {
  const m = String(line || '').match(/·\s*([\d.]+)\s*€/);
  if (!m) return null;
  const p = parseInt(String(m[1]).replace(/\./g, ''), 10);
  return p >= 40_000 && p <= 15_000_000 ? p : null;
}

function ultimoPresupuestoDesdeTextos(textos) {
  let last = null;
  for (const raw of textos) {
    const { patch } = parseWhatsappCompradorPatch(String(raw || ''));
    if (patch?.presupuesto_max != null && Number(patch.presupuesto_max) >= 40_000) {
      last = Math.round(Number(patch.presupuesto_max));
    }
  }
  return last;
}

/** Prioridad 1 — lo que el cliente respondió (no el mensaje de Alfredo «¿cuál es tu presupuesto?»). */
export function presupuestoFromCuestionarioAlfredo(notas, interes = []) {
  const textos = [
    ...respuestasEnNotas(notas),
    ...fichasEnNotas(notas).map((f) => `Ficha: ${f}`),
  ];
  const sortedInteres = [...(interes || [])].sort((a, b) =>
    String(a.created_at || '').localeCompare(String(b.created_at || '')),
  );
  for (const row of sortedInteres) {
    if (row.mensaje) textos.push(row.mensaje);
  }

  let max = ultimoPresupuestoDesdeTextos(textos);
  const decl = parseDeclaradoPresupuestoMaxFromNotas(notas);
  if (decl != null) max = max == null ? decl : Math.min(max, decl);
  return max != null ? pairFromMax(max, 'cuestionario_alfredo') : null;
}

/** Prioridad 2 — primer contacto Idealista en notas o primera fila de interés. */
export function presupuestoFromPrimerLeadIdealista(notas, interes = []) {
  const lines = String(notas || '').split(/\n/);
  let firstPrice = null;
  let firstIdx = Infinity;
  lines.forEach((line, i) => {
    if (!/\[Idealista import\]|Idealista\s+\d{6,}/i.test(line)) return;
    const p = precioEnLineaIdealista(line);
    if (p != null && i < firstIdx) {
      firstIdx = i;
      firstPrice = p;
    }
  });

  if (firstPrice == null) {
    const sorted = [...(interes || [])].sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || '')),
    );
    for (const row of sorted) {
      const p =
        row.precio_consultado != null && Number(row.precio_consultado) >= 40_000
          ? Math.round(Number(row.precio_consultado))
          : precioEnLineaIdealista(row.descripcion || '');
      if (p != null) {
        firstPrice = p;
        break;
      }
    }
  }

  return firstPrice != null ? pairFromMax(firstPrice, 'idealista_primer_lead') : null;
}

export function resolvePresupuestoPrioritario(comprador, interes = []) {
  return (
    presupuestoFromCuestionarioAlfredo(comprador?.notas, interes) ||
    presupuestoFromPrimerLeadIdealista(comprador?.notas, interes)
  );
}

/** Filas de interés en forma comprador_inmueble_interes (import XLS o Supabase). */
export function interesRowsFromIdealistaImport(interests) {
  return (interests || []).map((inter) => ({
    created_at: inter.fecha_contacto || inter.fecha || inter.created_at || '',
    descripcion: inter.descripcion,
    mensaje: inter.mensaje,
    precio_consultado:
      inter.precio_consultado != null
        ? inter.precio_consultado
        : inter.precio_anuncio != null
          ? inter.precio_anuncio
          : inter.precio_inmueble != null
            ? inter.precio_inmueble
            : null,
  }));
}

/** Aplica techo prioritario al PATCH (import / inferencia) con salvaguardas de guard. */
export function applyPresupuestoPrioritarioToPatch(comprador, patch, interes = [], opts = {}) {
  const prioritario = resolvePresupuestoPrioritario(comprador, interes);
  if (!prioritario) return patch || {};
  const merged = {
    ...(patch || {}),
    presupuesto_max: prioritario.presupuesto_max,
    presupuesto_min: prioritario.presupuesto_min,
  };
  return clampPresupuestoPatch(comprador || {}, merged, opts);
}

/** Para auditoría en panel / scripts */
export function describePresupuestoFuentes(comprador, interes = []) {
  const notas = String(comprador?.notas || '');
  return {
    cuestionario: presupuestoFromCuestionarioAlfredo(notas, interes),
    idealista: presupuestoFromPrimerLeadIdealista(notas, interes),
    tiene_respuesta_wa: respuestasEnNotas(notas).length > 0,
    tiene_idealista_en_notas: /\[Idealista import\]|Idealista\s+\d{6,}/i.test(notas),
    envio_cualificacion_sin_respuesta:
      /cualificaci[oó]n enviado|WhatsApp de cualificaci[oó]n/i.test(notas) &&
      respuestasEnNotas(notas).length === 0,
  };
}