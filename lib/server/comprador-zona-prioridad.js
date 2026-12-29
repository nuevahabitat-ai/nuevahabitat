/**
 * Zona de búsqueda — misma prioridad que presupuesto:
 * 1) Última zona en respuesta Alfredo / WhatsApp comprador / Ficha / mensaje interés
 * 2) Primer lead Idealista (cronológico)
 * No acumular barrios de todos los anuncios que haya mirado después.
 */
import { parseWhatsappCompradorPatch, parseZonasFromText } from './alfredo-comprador-parse.js';
import { respuestasEnNotas, fichasEnNotas } from './alfredo-ficha-enrich.js';
import { zonaFromIdealistaListingDescription } from './comprador-infer-criterios.js';
import { interesRowsFromIdealistaImport } from './comprador-presupuesto-prioridad.js';

function pairZona(zona, fuente) {
  const z = String(zona || '').trim().replace(/\s+/g, ' ');
  if (!z || z.length < 2) return null;
  return { zona_buscada: z.slice(0, 240), fuente };
}

function ultimaZonaDesdeTextos(textos) {
  let last = null;
  for (const raw of textos) {
    const { patch } = parseWhatsappCompradorPatch(String(raw || ''));
    if (patch?.zona_buscada) {
      last = patch.zona_buscada;
      continue;
    }
    const z = parseZonasFromText(String(raw || ''));
    if (z) last = z;
  }
  return last;
}

/** Prioridad 1 — lo que el cliente dijo (incl. «busco en la zona de Sant Andreu»). */
export function zonaFromCuestionarioAlfredo(notas, interes = []) {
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
  const z = ultimaZonaDesdeTextos(textos);
  return z ? pairZona(z, 'cuestionario_alfredo') : null;
}

function zonaEnLineaIdealista(line) {
  const z = zonaFromIdealistaListingDescription(line);
  if (z) return z;
  const chunks = String(line || '').split(/\s*·\s*/);
  for (const c of chunks) {
    const z2 = zonaFromIdealistaListingDescription(c);
    if (z2) return z2;
  }
  return null;
}

/** Prioridad 2 — primer contacto Idealista en notas o primera fila de interés. */
export function zonaFromPrimerLeadIdealista(notas, interes = []) {
  const lines = String(notas || '').split(/\n/);
  let firstZona = null;
  let firstIdx = Infinity;
  lines.forEach((line, i) => {
    if (!/\[Idealista import\]|Idealista\s+\d{6,}/i.test(line)) return;
    const z = zonaEnLineaIdealista(line);
    if (z != null && i < firstIdx) {
      firstIdx = i;
      firstZona = z;
    }
  });

  if (firstZona == null) {
    const sorted = [...(interes || [])].sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || '')),
    );
    for (const row of sorted) {
      const z =
        (row.descripcion ? zonaFromIdealistaListingDescription(row.descripcion) : null) ||
        (row.mensaje ? parseZonasFromText(row.mensaje) : null);
      if (z) {
        firstZona = z;
        break;
      }
    }
  }

  return firstZona != null ? pairZona(firstZona, 'idealista_primer_lead') : null;
}

export function resolveZonaPrioritario(comprador, interes = []) {
  return (
    zonaFromCuestionarioAlfredo(comprador?.notas, interes) ||
    zonaFromPrimerLeadIdealista(comprador?.notas, interes)
  );
}

export function applyZonaPrioritarioToPatch(comprador, patch, interes = []) {
  const prioritario = resolveZonaPrioritario(comprador, interes);
  if (!prioritario) return patch || {};
  return { ...(patch || {}), zona_buscada: prioritario.zona_buscada };
}

/** Corrección explícita («no me interesa», cambio de barrio) — reemplazar, no concatenar. */
export function isZonaCorrectionCliente(text) {
  const t = String(text || '').toLowerCase();
  if (!t) return false;
  if (/no\s+me\s+interesa|no\s+me\s+vale|no\s+es\s+mi\s+zona|otra\s+zona/.test(t)) return true;
  if (/\bbusco\s+en\s+la\s+zona\s+de\b/.test(t)) return true;
  if (/\bsolo\s+busco\b|\búnicamente\s+en\b|\bunicamente\s+en\b/.test(t)) return true;
  if (/\b(?:me\s+)?interesa\s+solamente\b|\bsolamente\s+(?:piso|busco|en)\b|\bsolo\s+(?:piso|busco|en)\b/.test(t))
    return true;
  return false;
}

export { interesRowsFromIdealistaImport };