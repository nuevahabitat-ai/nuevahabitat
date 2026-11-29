/**
 * Alfredo · José · Javier — visibilidad en panel (Captador VPS + Telegram).
 */
(function () {
  const NH_BOTS = {
    jose: {
      id: 'jose',
      name: 'José',
      emoji: '⚡',
      short: 'Kelify',
      role: 'Captación automática de particulares (Kelify 9–20h)',
      color: '#3b82f6',
    },
    alfredo: {
      id: 'alfredo',
      name: 'Alfredo',
      emoji: '🤖',
      short: 'Compradores',
      role: 'Telegram: compradores, fichas y seguimientos',
      color: '#b8936a',
    },
    javier: {
      id: 'javier',
      name: 'Javier',
      emoji: '📞',
      short: 'Seguimientos',
      role: 'Seguimientos de operaciones y contacto con propietarios',
      color: '#22c55e',
    },
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function normText(...parts) {
    return parts
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  /** @returns {'jose'|'alfredo'|'javier'|null} */
  function detectNhBotAgent(ctx = {}) {
    const { fuente, notas, comentario, mensaje, origen } = ctx;
    const t = normText(notas, comentario, mensaje);

    if (fuente === 'kelify') return 'jose';
    if (
      /\b(josé|jose)\b|kelify\s*auto|extraíd[oa].*kelify|captador.*kelify|vía\s+josé|josé\s*\(kelify\)|importado automáticamente por josé/i.test(
        t,
      )
    )
      return 'jose';

    if (
      /\balfredo\b|importado por alfredo|telegram|cuestionario alfredo|whatsapp comprador|\[resend_msg:/i.test(t) ||
      origen === 'gmail_inbound' ||
      origen === 'resend_inbound'
    ) {
      return 'alfredo';
    }

    if (/\bjavier\b|vía javier|registrado por javier|javier\s*\(/i.test(t)) return 'javier';

    return null;
  }

  function compradorBotAgent(c) {
    return detectNhBotAgent({ notas: c?.notas, mensaje: c?.notas });
  }

  function particularBotAgent(p) {
    return detectNhBotAgent({ fuente: p?.fuente, notas: p?.notas });
  }

  function seguimientoBotAgent(s) {
    return detectNhBotAgent({ comentario: s?.comentario, fuente: s?.particulares?.fuente });
  }

  function botBadgeHtml(agentId, opts = {}) {
    if (!agentId || !NH_BOTS[agentId]) return '';
    const b = NH_BOTS[agentId];
    const mini = opts.mini ? ' nh-bot-badge--mini' : '';
    return `<span class="nh-bot-badge${mini}" data-bot="${b.id}" title="${esc(b.role)}" style="--nh-bot-color:${b.color}">${b.emoji} ${esc(opts.label || b.name)}</span>`;
  }

  function injectStyles() {
    if (document.getElementById('nh-bot-styles')) return;
    const s = document.createElement('style');
    s.id = 'nh-bot-styles';
    s.textContent = `
.nh-bot-badge{display:inline-flex;align-items:center;gap:.25rem;font-size:.62rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:.15rem .45rem;border-radius:4px;background:color-mix(in srgb, var(--nh-bot-color) 22%, transparent);color:var(--nh-bot-color);border:1px solid color-mix(in srgb, var(--nh-bot-color) 45%, transparent);vertical-align:middle}
.nh-bot-badge--mini{font-size:.58rem;padding:.1rem .35rem}
.dash-bots-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:.65rem;margin-bottom:.85rem}
@media (max-width:720px){.dash-bots-stats{grid-template-columns:1fr}}
.dash-bot-stat{padding:.65rem .75rem;border-radius:8px;border:1px solid var(--border);background:var(--surface2)}
.dash-bot-stat strong{display:block;font-size:.78rem;margin-bottom:.15rem}
.dash-bot-stat span{font-size:.68rem;color:var(--muted);line-height:1.35}
.dash-bot-stat-num{font-size:1.35rem;font-weight:800;margin:.25rem 0 .15rem}
.dash-bots-feed .dash-item{margin:0}
.dash-bots-actions{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.65rem}`;
    document.head.appendChild(s);
  }

  function ensureDashPanel() {
    if (document.getElementById('dash-bots-panel')) return;
    const stats = document.querySelector('#sec-dashboard .adm-stats');
    if (!stats) return;
    const card = document.createElement('div');
    card.className = 'adm-card dash-bots-panel';
    card.id = 'dash-bots-panel';
    card.innerHTML = `
      <div class="adm-card-head">
        <div>
          <h3>Equipo bots · Captador</h3>
          <p class="text-muted" style="font-size:.75rem;margin:.35rem 0 0;font-weight:400">Alfredo (compradores) · José (Kelify) · Javier (seguimientos)</p>
        </div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="dash-bots-refresh">↻</button>
      </div>
      <div class="dash-bots-stats" id="dash-bots-stats"></div>
      <div class="dash-bots-feed" id="dash-bots-feed"><p class="text-muted" style="font-size:.78rem">Cargando actividad…</p></div>
      <div class="dash-bots-actions" id="dash-bots-actions"></div>`;
    stats.parentNode.insertBefore(card, stats.nextSibling);
    document.getElementById('dash-bots-refresh')?.addEventListener('click', () => window.nhLoadBotsDashboard?.(true));
  }

  function renderBotStats(counts) {
    const el = document.getElementById('dash-bots-stats');
    if (!el) return;
    el.innerHTML = ['jose', 'alfredo', 'javier']
      .map((id) => {
        const b = NH_BOTS[id];
        const n = counts[id] ?? 0;
        return `<div class="dash-bot-stat" style="border-color:color-mix(in srgb, ${b.color} 35%, var(--border))">
          <strong>${b.emoji} ${esc(b.name)}</strong>
          <div class="dash-bot-stat-num" style="color:${b.color}">${n}</div>
          <span>${esc(b.role)} · últimos 7 días</span>
        </div>`;
      })
      .join('');
  }

  function renderBotFeed(items) {
    const el = document.getElementById('dash-bots-feed');
    if (!el) return;
    if (!items.length) {
      el.innerHTML =
        '<p class="text-muted" style="font-size:.78rem;line-height:1.45">Sin actividad bot reciente. José captura en Kelify; Alfredo por Telegram; Javier registra seguimientos por voz.</p>';
      return;
    }
    el.innerHTML = items
      .map((it) => {
        const badge = botBadgeHtml(it.agent, { mini: true });
        const when = it.created_at
          ? new Date(it.created_at).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
          : '';
        return `<button type="button" class="dash-item" style="width:100%;margin-bottom:.35rem" onclick="${esc(it.onclick || '')}">
          <div class="dash-item-icon" style="font-size:1.1rem;line-height:1">${NH_BOTS[it.agent]?.emoji || '•'}</div>
          <div class="dash-item-main">
            <div class="dash-item-title">${badge} ${esc(it.title)}</div>
            <div class="dash-item-meta">${esc(it.meta || '')}</div>
          </div>
          <div class="dash-item-side"><div class="dash-item-date">${esc(when)}</div></div>
        </button>`;
      })
      .join('');
  }

  function renderBotActions() {
    const el = document.getElementById('dash-bots-actions');
    if (!el) return;
    el.innerHTML = `
      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="switchSection('seguimientos'); setTimeout(function(){ var f=document.getElementById('pf-fuente'); if(f){ f.value='kelify'; renderParticulares(); } }, 80);">Kelify (José)</button>
      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="switchSection('compradores'); typeof nhSyncAlfredoFichasDesdeNotas==='function'&&nhSyncAlfredoFichasDesdeNotas();">↻ Cuestionarios Alfredo</button>
      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="switchSection('compradores')">Compradores</button>
      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="switchSection('vendedores')">Operaciones</button>
      <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" onclick="nhSyncCaptadorPipeline()">↻ Pipeline bots</button>`;
  }

  async function nhSyncCaptadorPipeline() {
    if (
      !confirm(
        '¿Ejecutar pipeline Captador?\n\n1) Completar fichas desde notas Alfredo\n2) Inferir criterios vacíos en compradores\n\nNo borra datos.',
      )
    )
      return;
    const {
      data: { session },
    } = await window.nhSupabase.auth.getSession();
    if (!session?.access_token) {
      nhToast?.('Sesión no válida', 'error');
      return;
    }
    nhToast?.('Pipeline bots…', 'info', 12000);
    try {
      const res = await fetch('/api/notify?__action=admin-sync-captador-pipeline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.access_token,
        },
        body: JSON.stringify({ presupuesto: false }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.ok === false) throw new Error(json.error || 'Error pipeline');
      const af = json.alfredo_fichas || {};
      const inf = json.infer_criterios || {};
      nhToast?.(
        `Pipeline listo. Alfredo: ${af.updated ?? 0} ficha(s). Inferencia: ${inf.updated ?? inf.inferred ?? 0} comprador(es).`,
        'success',
        10000,
      );
      if (typeof loadCompradores === 'function') await loadCompradores();
      if (typeof loadDashboard === 'function') await loadDashboard(true);
    } catch (e) {
      nhToast?.(e.message || 'Pipeline falló', 'error', 9000);
    }
  }
  window.nhSyncCaptadorPipeline = nhSyncCaptadorPipeline;

  async function nhLoadBotsDashboard(force) {
    injectStyles();
    ensureDashPanel();
    renderBotActions();
    const sb = window.nhSupabase;
    if (!sb) return;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();

    try {
      const [partsKel, compradores, segs] = await Promise.all([
        sb.from('particulares').select('id,titulo,direccion,fuente,created_at').eq('fuente', 'kelify').gte('created_at', since).order('created_at', { ascending: false }).limit(80),
        sb.from('compradores').select('id,nombre,notas,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(120),
        sb.from('particulares_seguimientos').select('id,comentario,created_at,particular_id,particulares(titulo,direccion,fuente)').gte('created_at', since).order('created_at', { ascending: false }).limit(60),
      ]);

      const kelRows = partsKel.data || [];
      const compRows = (compradores.data || []).filter((c) => compradorBotAgent(c) === 'alfredo');
      const segRows = (segs.data || []).map((s) => ({ ...s, agent: seguimientoBotAgent(s) })).filter((s) => s.agent);

      const counts = {
        jose: kelRows.length,
        alfredo: compRows.length,
        javier: segRows.filter((s) => s.agent === 'javier').length,
      };
      counts.alfredo += segRows.filter((s) => s.agent === 'alfredo').length;
      counts.jose += segRows.filter((s) => s.agent === 'jose').length;

      renderBotStats(counts);

      const feed = [];
      for (const p of kelRows.slice(0, 4)) {
        feed.push({
          agent: 'jose',
          title: p.titulo || p.direccion || 'Particular Kelify',
          meta: 'Nuevo en captación',
          created_at: p.created_at,
          onclick: `switchSection('seguimientos'); setTimeout(function(){ openPartCardModal('${p.id}'); }, 100);`,
        });
      }
      for (const c of compRows.slice(0, 4)) {
        feed.push({
          agent: 'alfredo',
          title: c.nombre || 'Comprador',
          meta: (c.notas || '').slice(0, 72),
          created_at: c.created_at,
          onclick: `switchSection('compradores'); setTimeout(function(){ openCompCardModal('${c.id}'); }, 100);`,
        });
      }
      for (const s of segRows.slice(0, 5)) {
        const part = s.particulares || {};
        feed.push({
          agent: s.agent,
          title: part.titulo || part.direccion || 'Seguimiento',
          meta: (s.comentario || '').slice(0, 80),
          created_at: s.created_at,
          onclick: `switchSection('seguimientos'); setTimeout(function(){ openPartCardModal('${s.particular_id}'); }, 100);`,
        });
      }
      feed.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      renderBotFeed(feed.slice(0, 8));
    } catch (e) {
      console.warn('nhLoadBotsDashboard', e);
      const el = document.getElementById('dash-bots-feed');
      if (el) el.innerHTML = `<p class="text-muted" style="font-size:.78rem">No se pudo cargar actividad bots.</p>`;
    }
  }

  window.NH_BOTS = NH_BOTS;
  window.detectNhBotAgent = detectNhBotAgent;
  window.compradorBotAgent = compradorBotAgent;
  window.particularBotAgent = particularBotAgent;
  window.seguimientoBotAgent = seguimientoBotAgent;
  window.nhBotBadgeHtml = botBadgeHtml;
  window.nhLoadBotsDashboard = nhLoadBotsDashboard;
  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    ensureDashPanel();
  });
})();