import { SB_URL, svcHeaders } from './supabase-server.js';
import { normalizeIdealistaId } from './idealista-id.js';
import { getIdealistaPrecioCache } from './idealista-precio-cache.js';

const CHUNK = 120;

function storePrecio(precios, rawId, p) {
  const id = normalizeIdealistaId(rawId);
  if (!id || p == null || Number(p) < 40_000) return;
  const n = Math.round(Number(p));
  const prev = precios[id];
  if (prev == null || n > prev) precios[id] = n;
}

async function fetchInmueblesPreciosByIdealistaIds(ids) {
  const precios = {};
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const inClause = slice.map((id) => encodeURIComponent(id)).join(',');
    try {
      const res = await fetch(
        `${SB_URL}/rest/v1/inmuebles?idealista_id=in.(${inClause})&select=idealista_id,precio&limit=${CHUNK}`,
        { headers: svcHeaders() },
      );
      if (res.ok) {
        for (const row of await res.json()) {
          storePrecio(precios, row.idealista_id, row.precio);
        }
      }
    } catch (e) {
      console.warn('bulk inmuebles', e.message);
    }
  }
  return precios;
}

async function fetchCachePreciosByIdealistaIds(ids) {
  const precios = {};
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const mClause = slice.map((id) => encodeURIComponent(id)).join(',');
    try {
      const res = await fetch(
        `${SB_URL}/rest/v1/idealista_anuncio_cache?idealista_id=in.(${mClause})&select=idealista_id,precio&limit=${CHUNK}`,
        { headers: svcHeaders() },
      );
      if (res.ok) {
        for (const row of await res.json()) {
          storePrecio(precios, row.idealista_id, row.precio);
        }
      }
    } catch (e) {
      console.warn('bulk cache table', e.message);
    }
  }
  return precios;
}

export async function getIdealistaPreciosBulk(rawIds) {
  const ids = [
    ...new Set((rawIds || []).map((x) => normalizeIdealistaId(x)).filter(Boolean)),
  ].slice(0, 800);
  const precios = {};
  if (!ids.length) return { ok: true, precios, fuentes: {} };

  const fromInm = await fetchInmueblesPreciosByIdealistaIds(ids);
  Object.assign(precios, fromInm);

  const missing = ids.filter((id) => precios[id] == null);
  if (missing.length) {
    const fromCache = await fetchCachePreciosByIdealistaIds(missing);
    for (const [k, v] of Object.entries(fromCache)) {
      if (precios[k] == null) precios[k] = v;
    }
  }

  for (const id of ids.filter((i) => precios[i] == null)) {
    try {
      const cached = await getIdealistaPrecioCache(id);
      if (cached?.precio >= 40_000) storePrecio(precios, id, cached.precio);
    } catch (_) {}
  }

  return { ok: true, precios, resueltos: Object.keys(precios).length, solicitados: ids.length };
}

/** Precios desde inmuebles NH vinculados por UUID (tabla interés). */
export async function getInmueblePreciosByIds(inmuebleIds) {
  const ids = [...new Set((inmuebleIds || []).filter(Boolean))].slice(0, 400);
  const precios = {};
  if (!ids.length) return precios;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const inClause = slice.map((id) => encodeURIComponent(id)).join(',');
    try {
      const res = await fetch(
        `${SB_URL}/rest/v1/inmuebles?id=in.(${inClause})&select=id,idealista_id,precio&limit=${CHUNK}`,
        { headers: svcHeaders() },
      );
      if (res.ok) {
        for (const row of await res.json()) {
          const p = row.precio != null ? Number(row.precio) : null;
          if (row.id && p >= 40_000) precios[row.id] = p;
        }
      }
    } catch (e) {
      console.warn('bulk inmueble ids', e.message);
    }
  }
  return precios;
}