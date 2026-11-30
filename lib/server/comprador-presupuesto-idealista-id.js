/**
 * Rellena presupuesto_max / presupuesto_min cuando ya hay idealista_id (notas o interés).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { patchCompradorRow } from './compradores-api.js';
import { PRESUPUESTO_MARGEN_INFER } from './comprador-infer-criterios.js';
import { idealistaIdsFromNotas } from './comprador-idealista-piso.js';
import { getIdealistaPreciosBulk, getInmueblePreciosByIds } from './idealista-precios-bulk.js';
import { warmIdealistaPrecioCache } from './idealista-listing-snapshot.js';
import { normalizeIdealistaId } from './idealista-id.js';

import {
  compradorTieneIdealista,
  fetchCompradoresPendientesCompraventa,
} from './compradores-idealista-candidates.js';

const SELECT = 'id,notas,presupuesto_max,presupuesto_min';

async function patchInteresPrecioConsultado(compradorId, idealistaId, precio) {
  if (!compradorId || !idealistaId || precio == null || precio < 40_000) return;
  const res = await fetch(
    `${SB_URL}/rest/v1/comprador_inmueble_interes?comprador_id=eq.${encodeURIComponent(compradorId)}&idealista_id=eq.${encodeURIComponent(idealistaId)}&precio_consultado=is.null`,
    {
      method: 'PATCH',
      headers: svcHeaders('return=minimal'),
      body: JSON.stringify({ precio_consultado: Math.round(Number(precio)) }),
    },
  );
  if (!res.ok && res.status !== 404) {
    const t = await res.text();
    if (!/precio_consultado|column/.test(t)) console.warn('patchInteresPrecio', t);
  }
}

async function fetchInteresPorComprador(compradorIds) {
  if (!compradorIds.length) return new Map();
  const map = new Map();
  const chunk = 80;
  for (let i = 0; i < compradorIds.length; i += chunk) {
    const slice = compradorIds.slice(i, i + chunk);
    const inList = slice.map((id) => encodeURIComponent(id)).join(',');
    const res = await fetch(
      `${SB_URL}/rest/v1/comprador_inmueble_interes?comprador_id=in.(${inList})&select=comprador_id,idealista_id,precio_consultado,inmueble_id&limit=500`,
      { headers: svcHeaders() },
    );
    if (!res.ok) continue;
    for (const row of await res.json()) {
      const cid = row.comprador_id;
      if (!map.has(cid)) map.set(cid, []);
      map.get(cid).push(row);
    }
  }
  return map;
}

function idealistaIdsForComprador(c, interesRows) {
  const ids = new Set(idealistaIdsFromNotas(c.notas));
  let precioInteres = null;
  for (const row of interesRows || []) {
    const id = normalizeIdealistaId(row.idealista_id);
    if (id) ids.add(id);
    if (row.precio_consultado != null && Number(row.precio_consultado) >= 40_000) {
      const p = Number(row.precio_consultado);
      if (precioInteres == null || p > precioInteres) precioInteres = p;
    }
  }
  return { ids: [...ids], precioInteres };
}

function bestPrecioFromIds(ids, preciosMap, precioInteres, interesRows, inmPreciosById) {
  let best = precioInteres != null ? Number(precioInteres) : 0;
  for (const id of ids) {
    const key = normalizeIdealistaId(id);
    const p = preciosMap[key] ?? preciosMap[id];
    if (p != null && Number(p) > best) best = Number(p);
  }
  for (const row of interesRows || []) {
    if (row.inmueble_id && inmPreciosById?.[row.inmueble_id] != null) {
      const p = Number(inmPreciosById[row.inmueble_id]);
      if (p > best) best = p;
    }
  }
  return best >= 40_000 ? best : null;
}

/**
 * @param {{ limit?: number, maxScrape?: number, dryRun?: boolean }} opts
 */
export async function backfillPresupuestoByIdealistaIds(opts = {}) {
  const limit = Math.min(Number(opts.limit) || 400, 500);
  const rowsRaw = await fetchCompradoresPendientesCompraventa({
    limit,
    compradorIds: opts.compradorIds,
    select: SELECT,
  });
  if (!rowsRaw.length) {
    return { ok: true, total: 0, actualizados: 0, idsEnCache: 0, scrape: null };
  }

  const interesMap = await fetchInteresPorComprador(rowsRaw.map((c) => c.id));
  const rows = rowsRaw.filter((c) => compradorTieneIdealista(c, interesMap.get(c.id)));
  if (!rows.length) {
    return { ok: true, total: 0, actualizados: 0, idsEnCache: 0, scrape: null, candidatos: rowsRaw.length };
  }

  const allIds = new Set();
  const plan = [];

  const inmuebleIds = new Set();
  for (const c of rows) {
    const interesRows = interesMap.get(c.id) || [];
    const { ids, precioInteres } = idealistaIdsForComprador(c, interesRows);
    if (!ids.length && !interesRows.some((r) => r.inmueble_id)) continue;
    ids.forEach((id) => allIds.add(id));
    for (const row of interesRows) {
      if (row.inmueble_id) inmuebleIds.add(row.inmueble_id);
    }
    plan.push({ comprador: c, ids, precioInteres, interesRows });
  }

  let bulk = await getIdealistaPreciosBulk([...allIds]);
  const inmPreciosById = await getInmueblePreciosByIds([...inmuebleIds]);
  if (inmuebleIds.size) {
    for (let i = 0; i < [...inmuebleIds].length; i += 120) {
      const slice = [...inmuebleIds].slice(i, i + 120);
      const inClause = slice.map((id) => encodeURIComponent(id)).join(',');
      try {
        const res = await fetch(
          `${SB_URL}/rest/v1/inmuebles?id=in.(${inClause})&select=idealista_id,precio&limit=120`,
          { headers: svcHeaders() },
        );
        if (res.ok) {
          for (const row of await res.json()) {
            const id = normalizeIdealistaId(row.idealista_id);
            const p = row.precio != null ? Number(row.precio) : null;
            if (id && p >= 40_000 && bulk.precios[id] == null) bulk.precios[id] = p;
          }
        }
      } catch (_) {}
    }
  }

  const missing = [...allIds].filter((id) => !bulk.precios?.[id]);
  let scrape = null;
  if (missing.length && opts.dryRun !== true && opts.skipScrape !== true) {
    scrape = await warmIdealistaPrecioCache(missing, {
      maxScrape: Math.min(Number(opts.maxScrape) || 100, 120),
      delayMs: 220,
    });
    bulk = await getIdealistaPreciosBulk([...allIds]);
  }

  let actualizados = 0;
  let sinPrecio = 0;
  const sinPrecioIds = new Set();

  for (const { comprador: c, ids, precioInteres, interesRows } of plan) {
    let best = bestPrecioFromIds(ids, bulk.precios || {}, precioInteres, interesRows, inmPreciosById);
    if (best == null && c.presupuesto_max != null && Number(c.presupuesto_max) >= 40_000) {
      best = Number(c.presupuesto_max);
    }
    if (best == null) {
      sinPrecio++;
      ids.forEach((id) => {
        if (!bulk.precios?.[id]) sinPrecioIds.add(id);
      });
      continue;
    }
    const max = Math.round(best);
    const min = Math.max(0, max - PRESUPUESTO_MARGEN_INFER);
    const patch = {};
    const curMax = c.presupuesto_max != null ? Number(c.presupuesto_max) : null;
    const curMin = c.presupuesto_min != null ? Number(c.presupuesto_min) : null;
    if (curMax == null && curMin == null) {
      patch.presupuesto_max = max;
      patch.presupuesto_min = min;
    } else {
      if (curMax == null || curMax < max) patch.presupuesto_max = max;
      if (curMin == null || curMin > min) patch.presupuesto_min = min;
    }
    if (!Object.keys(patch).length) continue;

    if (opts.dryRun === true) {
      actualizados++;
      continue;
    }
    try {
      await patchCompradorRow(c.id, patch);
      actualizados++;
      for (const id of ids) {
        const p = bulk.precios?.[id];
        if (p != null) await patchInteresPrecioConsultado(c.id, id, p);
      }
    } catch (e) {
      console.warn('backfillPresupuestoByIdealistaIds', c.id, e.message);
    }
  }

  return {
    ok: true,
    total: rows.length,
    conIdealistaId: plan.length,
    actualizados,
    sinPrecio,
    idsUnicos: allIds.size,
    idsConPrecio: bulk.resueltos ?? Object.keys(bulk.precios || {}).length,
    idsSinPrecioMuestra: [...sinPrecioIds].slice(0, 15),
    scrape,
  };
}