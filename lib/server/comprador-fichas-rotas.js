/**
 * Compradores con zona o criterios contaminados / incompletos (matching).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
const RUIDO_ZONA_RE =
  /whatsapp\s+(del\s+)?comprador|intent[oó]\s+comunicarme|en venta en|^piso en /i;
const SOLO_BCN_RE = /^(barcelona|ciudad de barcelona)$/i;

export function zonaSospechosa(z) {
  const s = String(z || '').trim();
  if (!s) return 'sin_zona';
  if (RUIDO_ZONA_RE.test(s)) return 'zona_basura';
  if (SOLO_BCN_RE.test(s)) return 'zona_muy_ancha';
  if (/\d{1,4}\s*,\s*\d|^\d+\s*[-–]\s*\d+|carrer|calle|avinguda|paseo|passeig/i.test(s)) return 'parece_direccion';
  if (s.split(/,\s*/).length >= 4 && s.length > 80) return 'lista_larga';
  return null;
}

export async function scanCompradoresFichasRotas(opts = {}) {
  const limit = Math.min(Number(opts.limit) || 500, 2500);
  const res = await fetch(
    `${SB_URL}/rest/v1/compradores?activo=eq.true&descartado_at=is.null&select=id,nombre,telefono,zona_buscada,presupuesto_max,habitaciones_min,notas,ultimo_contacto_at&order=created_at.desc&limit=${limit}`,
    { headers: svcHeaders() },
  );
  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  const out = [];
  for (const c of rows || []) {
    const issues = [];
    const zonaIssue = zonaSospechosa(c.zona_buscada);
    if (zonaIssue) issues.push(zonaIssue);
    const miss = [];
    if (c.presupuesto_max == null || Number(c.presupuesto_max) < 10000) miss.push('presupuesto_max');
    if (!c.habitaciones_min) miss.push('habitaciones_min');
    if (miss.length) issues.push('perfil_incompleto:' + miss.join(','));
    if (!issues.length) continue;
    out.push({
      id: c.id,
      nombre: c.nombre,
      telefono: c.telefono,
      zona_buscada: c.zona_buscada,
      issues,
    });
  }
  return { ok: true, count: out.length, scanned: rows?.length || 0, rows: out.slice(0, 100) };
}