/**
 * Estadísticas bots — contactos clasificados (VPS + legacy Supabase).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { listCaptadorEvents } from './captador-events-api.js';
import { parseCompradorNotaEvents } from './bot-metrics.js';

const JOSE_IMPORT_RE = /importado automáticamente por jos[eé]\s*\((?:kelify|telegram)/i;
const JAVIER_HINT_RE = /javier|2ª\s*línea|slot\s*:15|soy\s+javier\b/i;

const ACCEPT_VISITA_RE =
  /acepta(r)?\s+(la\s+)?visita|visita\s+(acept|acord)|podemos\s+hacer\s+(una\s+)?visita|visita\s+esta\s+semana|quedamos\s+en\s+visitar/i;
const ACCEPT_COLAB_RE =
  /acepta(r)?\s+colabor|colaboraci[oó]n\s+(acept|s[ií])|quiere\s+colaborar|posible\s+colabor|nos\s+deja\s+llevar\s+visitas/i;

const PRIMER_TIPO = new Set([
  'kelify_nuevo',
  'telegram_nuevo',
  'import_particular',
  'comprador_alta',
]);

const SEGUIMIENTO_TIPO = new Set([
  'wa_propietario',
  'wa_comprador',
  'contacto_comprador',
  'nota_comprador',
  'seguimiento_particular',
  'particular_actualizado',
  'panel_dispatch_wa',
]);

function bucketKey(iso, granularity) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (granularity === 'month') {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (granularity === 'week') {
    const x = new Date(d);
    x.setUTCHours(0, 0, 0, 0);
    const day = x.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setUTCDate(x.getUTCDate() + diff);
    return x.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

function buildBuckets(granularity, daysBack) {
  const keys = [];
  const now = new Date();
  if (granularity === 'day') {
    for (let i = daysBack - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      keys.push(d.toISOString().slice(0, 10));
    }
  } else if (granularity === 'week') {
    const cur = bucketKey(now.toISOString(), 'week');
    const d = new Date(`${cur}T12:00:00Z`);
    const n = Math.min(Math.ceil(daysBack / 7), 52);
    for (let i = n - 1; i >= 0; i--) {
      const w = new Date(d);
      w.setDate(w.getDate() - i * 7);
      keys.push(bucketKey(w.toISOString(), 'week'));
    }
  } else {
    const months = Math.min(Math.ceil(daysBack / 28), 18);
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(bucketKey(d.toISOString(), 'month'));
    }
  }
  return [...new Set(keys)];
}

/** entity_id/tipo desde evento VPS (a veces solo van en payload o el tipo es inmueble). */
function resolveEntityFromEvent(e) {
  const p = e.payload || {};
  let entity_type = e.entity_type || null;
  let entity_id = e.entity_id ? String(e.entity_id) : null;

  const assign = (id, type) => {
    if (!id || entity_id) return;
    entity_id = String(id);
    if (!entity_type || entity_type === 'inmueble' || entity_type === '—') entity_type = type;
  };

  assign(p.comprador_id, 'comprador');
  assign(p.particular_id, 'particular');
  if (!entity_id && p.entity_id) assign(p.entity_id, entity_type || null);
  if (!entity_id && Array.isArray(p.messages)) {
    for (const m of p.messages) {
      if (m?.comprador_id) {
        assign(m.comprador_id, 'comprador');
        break;
      }
    }
  }

  let cliente_tipo = 'particular';
  if (
    entity_type === 'comprador' ||
    /comprador|wa_comprador|nota_comprador|contacto_comprador/i.test(e.tipo || '')
  ) {
    cliente_tipo = 'comprador';
  } else if (entity_type === 'particular' || /particular|propietario|kelify|telegram_nuevo/i.test(e.tipo || '')) {
    cliente_tipo = 'particular';
  }
  if (!entity_type || entity_type === 'inmueble') {
    entity_type = cliente_tipo;
  }

  return { entity_type, entity_id, cliente_tipo };
}

function clasificarEvento(e) {
  const tipo = e.tipo || '';
  let familia = 'seguimiento';
  if (PRIMER_TIPO.has(tipo)) familia = 'primer_contacto';
  else if (tipo === 'comprador_alta') familia = 'comprador_alta';
  else if (/comprador|wa_comprador|nota_comprador|contacto_comprador/.test(tipo)) familia = 'comprador';
  else if (PRIMER_TIPO.has(tipo)) familia = 'primer_contacto';
  else if (SEGUIMIENTO_TIPO.has(tipo)) familia = 'seguimiento';

  const p = e.payload || {};
  if (p.intent === 'hoy_toca_compradores') familia = 'comprador';

  const etiquetas = [];
  if (p.estado === 'captado' || p.nuevo_estado === 'captado' || /captad/i.test(p.motivo || '')) {
    etiquetas.push('captado');
    if (e.agent === 'jose') etiquetas.push('captado_jose');
    if (e.agent === 'javier') etiquetas.push('captado_javier');
  }
  if (ACCEPT_VISITA_RE.test(JSON.stringify(p))) etiquetas.push('acepta_visita');
  if (ACCEPT_COLAB_RE.test(JSON.stringify(p))) etiquetas.push('acepta_colaboracion');

  let detalle = tipo;
  if (p.intent) detalle = `${tipo} · ${p.intent}`;
  if (p.motivo) detalle = `${tipo} · ${p.motivo}`;

  return { familia, etiquetas, detalle };
}

function agentFromLegacy(ctx) {
  const { fuente, comentario, notas } = ctx;
  if (ctx.agent) return ctx.agent;
  if (JAVIER_HINT_RE.test(comentario || notas || '')) return 'javier';
  if (fuente === 'kelify' || fuente === 'telegram') return 'jose';
  if (JOSE_IMPORT_RE.test(comentario || '')) return 'jose';
  if (/alfredo|whatsapp comprador|idealista import/i.test(notas || comentario || '')) return 'alfredo';
  return 'panel';
}

/** VPS a veces guarda agent=alfredo en seguimiento_particular; el texto del WA lleva el bot real. */
function agentFromCaptadorEvent(e) {
  const p = e.payload || {};
  const raw = [p.comentario, p.text, p.body, p.message].filter(Boolean).join('\n');
  if (JAVIER_HINT_RE.test(raw)) return 'javier';
  if (/soy\s+jos[eé]\b/i.test(raw)) return 'jose';
  const a = e.agent || 'sistema';
  if (a === 'alfredo' && e.tipo === 'seguimiento_particular' && /whatsapp/i.test(p.comentario || '')) {
    if (/seguimiento\s*\(jos[eé]\)/i.test(p.comentario || '') && /soy\s+javier/i.test(p.comentario || '')) {
      return 'javier';
    }
  }
  return a;
}

function maskTel(t) {
  if (!t || typeof t !== 'string') return '—';
  const s = t.replace(/\s/g, '');
  if (s.length < 6) return '***';
  return `${s.slice(0, 3)}…${s.slice(-2)}`;
}

function isNoiseRow(r) {
  const n = String(r.nombre || '').toLowerCase();
  const d = String(r.detalle || '').toLowerCase();
  const te = String(r.tipo_evento || '').toLowerCase();
  if (/términos de servicio|política de privacidad|encontrado en$/.test(n)) return true;
  if (/prueba_minima|prueba_directa|^prueba/.test(te)) return true;
  if (r.agent === 'sistema' && /prueba|probe/.test(te + d)) return true;
  return false;
}

const ESTADO_RANK = { nuevo: 0, contactado: 1, visita: 2, negociacion: 3, captado: 4, descartado: -1 };

function chartBarLabel(k, chartGran, n) {
  let label = k.slice(5);
  if (chartGran === 'month') {
    const [y, m] = k.split('-').map(Number);
    label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
  }
  return { key: k, label, n };
}

function bumpDistinctStage(map, key, id) {
  if (!key || !id) return;
  if (!map[key]) map[key] = new Set();
  map[key].add(id);
}

async function sbGet(path, query) {
  const q = new URLSearchParams(query);
  const res = await fetch(`${SB_URL}/rest/v1/${path}?${q}`, { headers: svcHeaders() });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function weekStartMondayLocal(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return x.getTime();
}

function ymLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * @param {{ days?: number, chartMode?: 'mes'|'sem'|'dia', tableDays?: string|number }} opts
 */
export async function computeBotEstadisticas(opts = {}) {
  const days = Math.min(Math.max(Number(opts.days) || 90, 14), 365);
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const sinceMs = new Date(since).getTime();
  const chartMode = opts.chartMode === 'sem' || opts.chartMode === 'dia' ? opts.chartMode : 'mes';
  const chartGran = chartMode === 'mes' ? 'month' : chartMode === 'sem' ? 'week' : 'day';
  const chartKeys = buildBuckets(chartGran, chartMode === 'mes' ? 365 : days);

  const rows = [];
  const seen = new Set();

  function pushRow(r) {
    const key = r.uid || `${r.at}|${r.entity_type}|${r.entity_id}|${r.familia}|${r.detalle}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(r);
  }

  const partMap = {};
  const compMap = {};

  const [particularesNuevos, particularesCaptados, botParticularesAll, seguimientos, compradores, events] = await Promise.all([
    sbGet('particulares', {
      select: 'id,contacto_nombre,titulo,telefono,email,fuente,estado,created_at,updated_at,ultimo_contacto_at',
      created_at: `gte.${since}`,
      order: 'created_at.asc',
      limit: '3000',
    }).catch(() => []),
    sbGet('particulares', {
      select: 'id,contacto_nombre,titulo,telefono,email,fuente,estado,created_at,updated_at,ultimo_contacto_at',
      estado: 'eq.captado',
      updated_at: `gte.${since}`,
      order: 'updated_at.asc',
      limit: '1500',
    }).catch(() => []),
    sbGet('particulares', {
      select: 'id,contacto_nombre,titulo,telefono,email,fuente,estado,created_at,updated_at,ultimo_contacto_at',
      fuente: 'in.(kelify,telegram)',
      order: 'created_at.asc',
      limit: '4000',
    }).catch(() => []),
    sbGet('particulares_seguimientos', {
      select: 'id,particular_id,comentario,created_at',
      created_at: `gte.${since}`,
      order: 'created_at.asc',
      limit: '8000',
    }).catch(() => []),
    sbGet('compradores', {
      select: 'id,nombre,telefono,email,notas,created_at,ultimo_contacto_at',
      order: 'created_at.desc',
      limit: '2500',
    }).catch(() => []),
    listCaptadorEvents({ since, limit: 2000 }),
  ]);

  const particulares = [...(particularesNuevos || [])];
  for (const p of particularesCaptados || []) {
    if (!particulares.find((x) => x.id === p.id)) particulares.push(p);
  }
  for (const p of particulares) {
    partMap[p.id] = p;
  }
  for (const p of botParticularesAll || []) {
    partMap[p.id] = p;
  }
  for (const c of compradores || []) {
    compMap[c.id] = c;
  }

  if (events?.length) {
    for (const e of events) {
      const t = new Date(e.created_at).getTime();
      if (t < sinceMs) continue;
      const { familia, etiquetas, detalle } = clasificarEvento(e);
      const ent = resolveEntityFromEvent(e);
      pushRow({
        uid: `ev:${e.id}`,
        at: e.created_at,
        agent: agentFromCaptadorEvent(e),
        familia,
        cliente_tipo: ent.cliente_tipo,
        entity_type: ent.entity_type || '—',
        entity_id: ent.entity_id,
        nombre: null,
        telefono: null,
        canal: e.channel || 'vps',
        detalle,
        etiquetas,
        tipo_evento: e.tipo,
      });
    }
  }

  for (const p of particulares || []) {
    if (p.fuente === 'kelify' || p.fuente === 'telegram') {
      const agent = 'jose';
      pushRow({
        uid: `part:new:${p.id}`,
        at: p.created_at,
        agent,
        familia: 'primer_contacto',
        cliente_tipo: 'particular',
        entity_type: 'particular',
        entity_id: p.id,
        nombre: p.contacto_nombre || p.titulo,
        telefono: maskTel(p.telefono),
        canal: p.fuente,
        detalle: `Alta particular (${p.fuente})`,
        etiquetas: [],
        tipo_evento: 'legacy_particular_alta',
      });
    }
    if (p.estado === 'captado') {
      const at = p.updated_at || p.ultimo_contacto_at || p.created_at;
      if (new Date(at).getTime() >= sinceMs) {
        const agent = p.fuente === 'telegram' ? 'jose' : agentFromLegacy({ fuente: p.fuente });
        const tags = ['captado'];
        if (agent === 'jose') tags.push('captado_jose');
        pushRow({
          uid: `part:capt:${p.id}`,
          at,
          agent,
          familia: 'seguimiento',
          cliente_tipo: 'particular',
          entity_type: 'particular',
          entity_id: p.id,
          nombre: p.contacto_nombre || p.titulo,
          telefono: maskTel(p.telefono),
          canal: 'panel',
          detalle: 'Marcado captado en fichas',
          etiquetas: tags,
          tipo_evento: 'legacy_captado',
        });
      }
    }
    if (p.estado === 'visita' && new Date(p.updated_at || 0).getTime() >= sinceMs) {
      pushRow({
        uid: `part:visita:${p.id}`,
        at: p.updated_at,
        agent: agentFromLegacy({ fuente: p.fuente }),
        familia: 'seguimiento',
        cliente_tipo: 'particular',
        entity_type: 'particular',
        entity_id: p.id,
        nombre: p.contacto_nombre || p.titulo,
        telefono: maskTel(p.telefono),
        canal: 'panel',
        detalle: 'Estado visita',
        etiquetas: ['acepta_visita'],
        tipo_evento: 'legacy_estado_visita',
      });
    }
  }

  const firstSegByPart = new Set();
  for (const s of seguimientos || []) {
    const com = s.comentario || '';
    const agent = agentFromLegacy({ comentario: com, fuente: partMap[s.particular_id]?.fuente });
    const isPrimer = JOSE_IMPORT_RE.test(com) && !firstSegByPart.has(s.particular_id);
    if (isPrimer) firstSegByPart.add(s.particular_id);
    const familia = isPrimer ? 'primer_contacto' : 'seguimiento';
    const tags = [];
    if (ACCEPT_VISITA_RE.test(com)) tags.push('acepta_visita');
    if (ACCEPT_COLAB_RE.test(com)) tags.push('acepta_colaboracion');
    if (/captad|publicado|inmueble captado/i.test(com)) {
      tags.push('captado');
      if (agent === 'jose') tags.push('captado_jose');
      if (agent === 'javier') tags.push('captado_javier');
    }
    const p = partMap[s.particular_id];
    pushRow({
      uid: `seg:${s.id}`,
      at: s.created_at,
      agent,
      familia,
      cliente_tipo: 'particular',
      entity_type: 'particular',
      entity_id: s.particular_id,
      nombre: p?.contacto_nombre || p?.titulo || null,
      telefono: p ? maskTel(p.telefono) : null,
      canal: 'seguimiento',
      detalle: com.slice(0, 120) || 'Seguimiento',
      etiquetas: tags,
      tipo_evento: 'legacy_seguimiento',
    });
  }

  for (const c of compradores || []) {
    const created = new Date(c.created_at || 0).getTime();
    const notas = c.notas || '';
    const isAlta =
      created >= sinceMs &&
      (/importado por alfredo/i.test(notas) || /whatsapp comprador/i.test(notas) || /\[idealista import\]/i.test(notas));
    if (isAlta) {
      pushRow({
        uid: `comp:alta:${c.id}`,
        at: c.created_at,
        agent: 'alfredo',
        familia: 'comprador',
        cliente_tipo: 'comprador',
        entity_type: 'comprador',
        entity_id: c.id,
        nombre: c.nombre,
        telefono: maskTel(c.telefono),
        canal: 'alfredo',
        detalle: 'Alta comprador (bot)',
        etiquetas: ['comprador_alta'],
        tipo_evento: 'legacy_comprador_alta',
      });
    }
    for (const ev of parseCompradorNotaEvents(notas)) {
      if (new Date(ev.at).getTime() < sinceMs) continue;
      if (!/alfredo|whatsapp|seguimiento|contacto|visita|wa\.me/i.test(ev.body)) continue;
      const familia = /alta|import|nuevo comprador/i.test(ev.body) ? 'comprador' : 'comprador_seguimiento';
      pushRow({
        uid: `comp:nota:${c.id}:${ev.at}`,
        at: ev.at,
        agent: 'alfredo',
        familia,
        cliente_tipo: 'comprador',
        entity_type: 'comprador',
        entity_id: c.id,
        nombre: c.nombre,
        telefono: maskTel(c.telefono),
        canal: 'nota',
        detalle: ev.body.slice(0, 120),
        etiquetas: familia === 'comprador' ? ['comprador_alta'] : ['seguimiento_comprador'],
        tipo_evento: 'legacy_nota',
      });
    }
  }

  // Enrich names from DB for event-only rows
  for (const r of rows) {
    if (r.nombre) continue;
    if (r.entity_type === 'particular' && r.entity_id && partMap[r.entity_id]) {
      const p = partMap[r.entity_id];
      r.nombre = p.contacto_nombre || p.titulo;
      r.telefono = maskTel(p.telefono);
    }
    if (r.entity_type === 'comprador' && r.entity_id && compMap[r.entity_id]) {
      const c = compMap[r.entity_id];
      r.nombre = c.nombre;
      r.telefono = maskTel(c.telefono);
    }
  }

  let rowsClean = rows.filter((r) => !isNoiseRow(r));
  rowsClean.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const now = new Date();
  const tws = weekStartMondayLocal(now);
  const tm = ymLocal(now);

  const embudoSets = {
    primer_captacion: {},
    primer_contacto: {},
    contactado: {},
    permiten: {},
    captado: {},
  };
  for (const k of chartKeys) {
    embudoSets.primer_captacion[k] = new Set();
    embudoSets.primer_contacto[k] = new Set();
    embudoSets.contactado[k] = new Set();
    embudoSets.permiten[k] = new Set();
    embudoSets.captado[k] = new Set();
  }

  const kpis = {
    total: 0,
    hoy: 0,
    semana: 0,
    mes: 0,
    primer_contacto: 0,
    seguimiento: 0,
    comprador: 0,
    comprador_seguimiento: 0,
    captados: 0,
    captados_jose: 0,
    captados_javier: 0,
    acepta_visita: 0,
    acepta_colaboracion: 0,
    por_agente: { jose: 0, javier: 0, alfredo: 0, panel: 0, sistema: 0 },
  };

  const chartMap = Object.fromEntries(chartKeys.map((k) => [k, 0]));
  kpis.total = rowsClean.length;

  for (const r of rowsClean) {
    const d = new Date(r.at);
    const t = d.getTime();
    if (Number.isNaN(t)) continue;
    if (d.toDateString() === now.toDateString()) kpis.hoy++;
    if (weekStartMondayLocal(d) === tws) kpis.semana++;
    if (ymLocal(d) === tm) kpis.mes++;

    if (r.familia === 'primer_contacto') kpis.primer_contacto++;
    else if (r.familia === 'seguimiento') kpis.seguimiento++;
    else if (r.familia === 'comprador' || r.familia === 'comprador_alta') kpis.comprador++;
    else if (r.familia === 'comprador_seguimiento') kpis.comprador_seguimiento++;

    const ag = r.agent in kpis.por_agente ? r.agent : 'panel';
    kpis.por_agente[ag] = (kpis.por_agente[ag] || 0) + 1;

    for (const tag of r.etiquetas || []) {
      if (tag === 'captado') kpis.captados++;
      if (tag === 'captado_jose') kpis.captados_jose++;
      if (tag === 'captado_javier') kpis.captados_javier++;
      if (tag === 'acepta_visita') kpis.acepta_visita++;
      if (tag === 'acepta_colaboracion') kpis.acepta_colaboracion++;
    }

    const bk = bucketKey(r.at, chartGran);
    if (bk && chartMap[bk] != null) chartMap[bk]++;

    if (r.cliente_tipo === 'particular' && r.entity_id) {
      const pid = r.entity_id;
      if (r.familia === 'primer_contacto') bumpDistinctStage(embudoSets.primer_contacto, bk, pid);
      if (['seguimiento', 'primer_contacto'].includes(r.familia)) {
        const st = partMap[pid]?.estado;
        if (st && ESTADO_RANK[st] >= ESTADO_RANK.contactado) bumpDistinctStage(embudoSets.contactado, bk, pid);
      }
      if (r.etiquetas?.includes('acepta_visita') || r.etiquetas?.includes('acepta_colaboracion')) {
        bumpDistinctStage(embudoSets.permiten, bk, pid);
      }
      if (r.etiquetas?.includes('captado')) bumpDistinctStage(embudoSets.captado, bk, pid);
    }
  }

  const botParts = botParticularesAll || [];
  const primerasCaptacionesIds = new Set();
  const contactadosIds = new Set();
  const permitenIds = new Set();
  const captadosIds = new Set();

  for (const p of botParts) {
    const created = new Date(p.created_at).getTime();
    if (created >= sinceMs) {
      primerasCaptacionesIds.add(p.id);
      const bk = bucketKey(p.created_at, chartGran);
      bumpDistinctStage(embudoSets.primer_captacion, bk, p.id);
    }
    const st = p.estado || 'nuevo';
    const upd = new Date(p.updated_at || p.created_at).getTime();
    if (ESTADO_RANK[st] >= ESTADO_RANK.contactado && upd >= sinceMs) contactadosIds.add(p.id);
    if (
      ESTADO_RANK[st] >= ESTADO_RANK.visita ||
      (st === 'captado' && upd >= sinceMs)
    ) {
      if (upd >= sinceMs || created >= sinceMs) permitenIds.add(p.id);
    }
    if (st === 'captado' && upd >= sinceMs) captadosIds.add(p.id);
  }

  for (const r of rowsClean) {
    if (r.cliente_tipo !== 'particular' || !r.entity_id) continue;
    if (r.etiquetas?.includes('acepta_visita') || r.etiquetas?.includes('acepta_colaboracion')) permitenIds.add(r.entity_id);
    if (r.etiquetas?.includes('captado')) captadosIds.add(r.entity_id);
    if (r.familia === 'primer_contacto') primerasCaptacionesIds.add(r.entity_id);
  }

  const permitenN = permitenIds.size;
  const captadosN = captadosIds.size;
  const embudo = {
    kpis: {
      primeras_captaciones: primerasCaptacionesIds.size,
      primeros_contactos: rowsClean.filter((r) => r.familia === 'primer_contacto' && r.cliente_tipo === 'particular').length,
      primeros_contactos_unicos: new Set(
        rowsClean.filter((r) => r.familia === 'primer_contacto' && r.entity_id).map((r) => r.entity_id),
      ).size,
      pasaron_contactado: contactadosIds.size,
      propietarios_permiten: permitenN,
      pisos_captados: captadosN,
      conversion_captado_sobre_permiten:
        permitenN > 0 ? Math.round((captadosN / permitenN) * 1000) / 10 : null,
      conversion_captado_sobre_captaciones:
        primerasCaptacionesIds.size > 0 ? Math.round((captadosN / primerasCaptacionesIds.size) * 1000) / 10 : null,
    },
    por_estado_bot: {
      nuevo: botParts.filter((p) => p.estado === 'nuevo').length,
      contactado: botParts.filter((p) => p.estado === 'contactado').length,
      visita: botParts.filter((p) => p.estado === 'visita').length,
      negociacion: botParts.filter((p) => p.estado === 'negociacion').length,
      captado: botParts.filter((p) => p.estado === 'captado').length,
      descartado: botParts.filter((p) => p.estado === 'descartado').length,
      total: botParts.length,
    },
    charts: {
      primer_captacion: chartKeys.map((k) => chartBarLabel(k, chartGran, embudoSets.primer_captacion[k]?.size || 0)),
      captados: chartKeys.map((k) => chartBarLabel(k, chartGran, embudoSets.captado[k]?.size || 0)),
      permiten: chartKeys.map((k) => chartBarLabel(k, chartGran, embudoSets.permiten[k]?.size || 0)),
    },
    resumen_txt: `${captadosN} captados de ${permitenN} propietarios que permiten visitas/colaborar · ${primerasCaptacionesIds.size} primeras captaciones bot`,
  };

  const alfredoChartMap = Object.fromEntries(chartKeys.map((k) => [k, 0]));
  const alfredoAltasMap = Object.fromEntries(chartKeys.map((k) => [k, 0]));
  let alfredoMes = 0;
  let alfredoSemana = 0;
  let alfredoAltasMes = 0;
  let alfredoAltasSemana = 0;
  let alfredoConsultas = 0;
  let alfredoWa = 0;

  for (const r of rowsClean) {
    if (r.agent !== 'alfredo') continue;
    const d = new Date(r.at);
    const t = d.getTime();
    if (Number.isNaN(t)) continue;
    if (ymLocal(d) === tm) alfredoMes++;
    if (weekStartMondayLocal(d) === tws) alfredoSemana++;
    const bk = bucketKey(r.at, chartGran);
    if (bk && alfredoChartMap[bk] != null) alfredoChartMap[bk]++;
    if (r.familia === 'comprador' || r.familia === 'comprador_alta' || r.etiquetas?.includes('comprador_alta')) {
      if (ymLocal(d) === tm) alfredoAltasMes++;
      if (weekStartMondayLocal(d) === tws) alfredoAltasSemana++;
      if (bk && alfredoAltasMap[bk] != null) alfredoAltasMap[bk]++;
    }
    if (/trabajó el pedido|compatible|pedido/i.test(r.detalle || '')) alfredoConsultas++;
    if (/whatsapp|wa_comprador/i.test((r.detalle || '') + (r.tipo_evento || ''))) alfredoWa++;
  }

  if (events?.length) {
    for (const e of events) {
      if (e.agent !== 'alfredo') continue;
      if (e.tipo === 'wa_comprador') alfredoWa++;
    }
  }

  const alfredoRows = rowsClean.filter((r) => r.agent === 'alfredo' || r.cliente_tipo === 'comprador');

  const alfredo = {
    kpis: {
      contactos_mes: alfredoMes,
      contactos_semana: alfredoSemana,
      altas_mes: alfredoAltasMes,
      altas_semana: alfredoAltasSemana,
      seguimientos: rowsClean.filter((r) => r.agent === 'alfredo' && r.familia === 'comprador_seguimiento').length,
      consultas_gestion: alfredoConsultas,
      wa_comprador: alfredoWa,
      compradores_unicos: new Set(alfredoRows.filter((r) => r.entity_id).map((r) => r.entity_id)).size,
    },
    chart_contactos: chartKeys.map((k) => {
      let label = k.slice(5);
      if (chartGran === 'month') {
        const [y, m] = k.split('-').map(Number);
        label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
      }
      return { key: k, label, n: alfredoChartMap[k] || 0 };
    }),
    chart_altas: chartKeys.map((k) => {
      let label = k.slice(5);
      if (chartGran === 'month') {
        const [y, m] = k.split('-').map(Number);
        label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
      }
      return { key: k, label, n: alfredoAltasMap[k] || 0 };
    }),
  };

  const chart = chartKeys.map((k) => {
    let label = k.slice(5);
    if (chartGran === 'month') {
      const [y, m] = k.split('-').map(Number);
      label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
    } else if (chartGran === 'week') {
      label = k.slice(5);
    }
    return { key: k, label, n: chartMap[k] || 0 };
  });

  const segmentTxt = [
    `primer_contacto: ${kpis.primer_contacto}`,
    `seguimiento: ${kpis.seguimiento}`,
    `comprador: ${kpis.comprador}`,
    `seguim. comprador: ${kpis.comprador_seguimiento}`,
  ].join(' · ');

  let wa_volume = null;
  try {
    const { buildBotsWaVolumeStats } = await import('./bots-wa-volume.js');
    wa_volume = await buildBotsWaVolumeStats({ chartDays: chartMode === 'dia' ? days : 45 });
  } catch (err) {
    wa_volume = { ok: false, error: err.message };
  }

  return {
    ok: true,
    periodo: { days, since, chartMode, chartGran },
    fuentes: { captador_eventos: !!(events && events.length), eventos_count: events?.length || 0 },
    kpis,
    chart,
    segmentTxt,
    embudo,
    alfredo,
    wa_volume,
    rows: rowsClean.slice(0, 500),
    rows_total: rowsClean.length,
  };
}