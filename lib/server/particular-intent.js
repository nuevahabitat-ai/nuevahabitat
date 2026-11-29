/**
 * Inferir cambio de estado en particulares desde texto de seguimiento / respuesta WA.
 */
const SOLD_RE =
  /\b(ya\s+)?(est[aá]|se)\s+vendid[oa]|vendido\s+el\s+mes|no\s+(est[aá]|sigue)\s+en\s+venta|retirad[oa]\s+del\s+mercado|otra\s+agencia\s+lo\s+vendi|arras\s+firmadas?\b/i;
const DISCARD_RE =
  /\bno\s+me\s+interesa|no\s+quiero\s+(vender|colaborar)|d[eé]jame\s+tranquil|no\s+llames|baja\s+del\s+listado|no\s+insistas/i;
const VISITA_RE =
  /\b(acepta|podemos|quedamos|hacemos)\s+(la\s+)?visita|visita\s+(esta\s+semana|el\s+(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))|cuando\s+quieras\s+venir/i;
const COLAB_RE =
  /\bacepta(r)?\s+colabor|colaboraci[oó]n\s+(s[ií]|ok)|nos\s+deja\s+(las\s+)?visitas|trabajar\s+juntos|autoriza\s+cartel/i;
const NEGOCIACION_RE = /\bnegoci|oferta\s+de\s+\d|rebaja\s+el\s+precio|contrapropuesta/i;

/** @returns {{ estado?: string, motivo?: string, confidence: 'alta'|'media'|'baja' }|null} */
export function inferParticularEstadoFromText(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < 4) return null;
  if (SOLD_RE.test(t) || DISCARD_RE.test(t)) {
    return { estado: 'descartado', motivo: SOLD_RE.test(t) ? 'vendido' : 'sin_interes', confidence: 'alta' };
  }
  if (VISITA_RE.test(t)) return { estado: 'visita', motivo: 'acepta_visita', confidence: 'media' };
  if (COLAB_RE.test(t)) return { estado: 'visita', motivo: 'acepta_colaboracion', confidence: 'media' };
  if (NEGOCIACION_RE.test(t)) return { estado: 'negociacion', motivo: 'negociacion', confidence: 'baja' };
  return null;
}

/** Estados que no deben bajar de importancia. */
const RANK = { nuevo: 0, contactado: 1, visita: 2, negociacion: 3, captado: 4, descartado: -1 };

export function mergeParticularEstado(current, inferred) {
  if (!inferred?.estado) return current || 'nuevo';
  const cur = current || 'nuevo';
  if (cur === 'captado' || cur === 'descartado') return cur;
  const inf = inferred.estado;
  if (inf === 'descartado') return 'descartado';
  const curR = RANK[cur] ?? 0;
  const infR = RANK[inf] ?? 0;
  return infR > curR ? inf : cur;
}