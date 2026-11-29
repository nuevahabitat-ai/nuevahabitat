/**
 * Estadísticas bots — contactos clasificados (VPS + legacy Supabase).
 */
import { SB_URL, svcHeaders } from './supabase-server.js';
import { listCaptadorEvents } from './captador-events-api.js';
import { parseCompradorNotaEvents } from './bot-metrics.js';

const JOSE_IMPORT_RE = /importado automáticamente por jos[eé]\s*\((?:kelify|telegram)/i;
const JAVIER_HINT_RE = /javier|2ª\s*línea|slot\s*:15/i;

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
  if (fuente === 'kelify' || fuente === 'telegram') return 'jose';
  if (JOSE_IMPORT_RE.test(comentario || '')) return 'jose';
  if (JAVIER_HINT_RE.test(comentario || notas || '')) return 'javier';
  if (/alfredo|whatsapp comprador|idealista import/i.test(notas || comentario || '')) return 'alfredo';
  return 'panel';
}

function maskTel(t) {
  if (!t || typeof t !== 'string') return '—';
  const s = t.replace(/\s/g, '');
  if (s.length < 6) return '***';
  return `${s.slice(0, 3)}…${s.slice(-2)}`;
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

  const [particularesNuevos, particularesCaptados, seguimientos, compradores, events] = await Promise.all([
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
  for (const c of compradores || []) {
    compMap[c.id] = c;
  }

  if (events?.length) {
    for (const e of events) {
      const t = new Date(e.created_at).getTime();
      if (t < sinceMs) continue;
      const { familia, etiquetas, detalle } = clasificarEvento(e);
      pushRow({
        uid: `ev:${e.id}`,
        at: e.created_at,
        agent: e.agent || 'sistema',
        familia,
        cliente_tipo: e.entity_type === 'comprador' ? 'comprador' : 'particular',
        entity_type: e.entity_type || '—',
        entity_id: e.entity_id,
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

  rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const now = new Date();
  const tws = weekStartMondayLocal(now);
  const tm = ymLocal(now);

  const kpis = {
    total: rows.length,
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

  for (const r of rows) {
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
  }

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

  return {
    ok: true,
    periodo: { days, since, chartMode, chartGran },
    fuentes: { captador_eventos: !!(events && events.length), eventos_count: events?.length || 0 },
    kpis,
    chart,
    segmentTxt,
    rows: rows.slice(0, 500),
    rows_total: rows.length,
  };
}