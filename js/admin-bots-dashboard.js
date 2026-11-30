/**
 * Alfredo · José · Javier — visibilidad en panel (Captador VPS + Telegram).
 * Badges según docs/CAPTADOR-RESPUESTAS-VPS.md (Javier no firma en BD).
 */
(function () {
  const NH_BOTS = {
    jose: {
      id: 'jose',
      name: 'José',
      emoji: '⚡',
      short: 'Kelify',
      role: 'Captación: extracción 6–23h, cron :00, hasta 4 pisos/slot',
      color: '#3b82f6',
    },
    alfredo: {
      id: 'alfredo',
      name: 'Alfredo',
      emoji: '🤖',
      short: 'Compradores',
      role: 'Compradores WA/Telegram · notas en compradores.notas',
      color: '#b8936a',
    },
    javier: {
      id: 'javier',
      name: 'Javier',
      emoji: '📞',
      short: '2ª línea',
      role: '2ª línea WA/Telegram · cron :15 · contador vía captador_eventos (no firma en BD)',
      color: '#22c55e',
    },
  };

  const JOSE_SEG_RE =
    /importado automáticamente por jos[eé]\s*\((?:kelify|telegram)/i;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function normText(...parts) {
    return parts.filter(Boolean).join(' ').toLowerCase();
  }

  /** @returns {'jose'|'alfredo'|null} — Javier no tiene marca en texto */
  function detectNhBotAgent(ctx = {}) {
    const { fuente, notas, comentario, origen } = ctx;
    const t = normText(notas, comentario);

    if (fuente === 'kelify' || fuente === 'telegram') return 'jose';
    if (JOSE_SEG_RE.test(comentario || '') || JOSE_SEG_RE.test(notas || '')) return 'jose';

    if (
      /alfredo/i.test(t) ||
      /importado por alfredo|whatsapp comprador|cuestionario alfredo|\[idealista import\]/i.test(t) ||
      origen === 'gmail_inbound' ||
      origen === 'resend_inbound'
    ) {
      return 'alfredo';
    }

    return null;
  }

  function compradorBotAgent(c) {
    if (/importado por alfredo \(telegram\)/i.test(c?.notas || '')) return 'alfredo';
    return detectNhBotAgent({ notas: c?.notas });
  }

  function particularBotAgent(p) {
    return detectNhBotAgent({ fuente: p?.fuente });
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

  function ensureBotsMetricasPanel() {
    const host = document.getElementById('bots-metricas-resumen');
    if (!host || document.getElementById('dash-bots-panel')) return;
    const card = document.createElement('div');
    card.className = 'dash-bots-panel';
    card.id = 'dash-bots-panel';
    card.innerHTML = `
      <div class="adm-card-head" style="padding:0 0 .65rem;margin-bottom:.35rem">
        <div>
          <h3 style="margin:0;font-size:1rem">Equipo bots · resumen 7 días</h3>
          <p class="text-muted" style="font-size:.75rem;margin:.35rem 0 0;font-weight:400">José (:00 Kelify/Telegram) · Javier (:15, misma firma) · Alfredo (compradores)</p>
        </div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="dash-bots-refresh">↻</button>
      </div>
      <div class="dash-bots-stats" id="dash-bots-stats"></div>
      <div class="dash-bots-feed" id="dash-bots-feed"><p class="text-muted" style="font-size:.78rem">Cargando actividad…</p></div>
      <div class="dash-bots-actions" id="dash-bots-actions"></div>`;
    host.appendChild(card);
    document.getElementById('dash-bots-refresh')?.addEventListener('click', () => window.nhLoadBotsDashboard?.(true));
  }

  function renderBotStats(counts) {
    const el = document.getElementById('dash-bots-stats');
    if (!el) return;
    el.innerHTML = ['jose', 'alfredo', 'javier']
      .map((id) => {
        const b = NH_BOTS[id];
        const n = counts[id];
        const num = n == null ? '—' : n;
        const hint = id === 'javier' ? (counts._jvHint || b.role) : `${b.role} · 7 días`;
        return `<div class="dash-bot-stat" style="border-color:color-mix(in srgb, ${b.color} 35%, var(--border))">
          <strong>${b.emoji} ${esc(b.name)}</strong>
          <div class="dash-bot-stat-num" style="color:${b.color}">${num}</div>
          <span>${esc(hint)}</span>
        </div>`;
      })
      .join('');
  }

  function renderBotFeed(items) {
    const el = document.getElementById('dash-bots-feed');
    if (!el) return;
    if (!items.length) {
      el.innerHTML =
        '<p class="text-muted" style="font-size:.78rem;line-height:1.45">Sin actividad reciente. Origen José en comentarios «Importado automáticamente por José (Kelify|Telegram)».</p>';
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
      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="window._pendingBotsTab='actividad'; switchSection('bots');">Actividad VPS</button>
      <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" onclick="nhSyncCaptadorPipeline()">↻ Pipeline</button>`;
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

  async function nhLoadBotsDashboard() {
    injectStyles();
    ensureBotsMetricasPanel();
    renderBotActions();
    const sb = window.nhSupabase;
    if (!sb) return;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();

    try {
      const [partsKel, compradores, segs] = await Promise.all([
        sb
          .from('particulares')
          .select('id,titulo,direccion,fuente,created_at')
          .eq('fuente', 'kelify')
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(80),
        sb.from('compradores').select('id,nombre,notas,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(120),
        sb
          .from('particulares_seguimientos')
          .select('id,comentario,created_at,particular_id,particulares(titulo,direccion,fuente)')
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(80),
      ]);

      const kelRows = partsKel.data || [];
      const compAlfredo = (compradores.data || []).filter((c) => compradorBotAgent(c) === 'alfredo');
      const segJose = (segs.data || []).filter((s) => JOSE_SEG_RE.test(s.comentario || ''));

      const counts = {
        jose: kelRows.length + segJose.length,
        alfredo: compAlfredo.length,
        javier: null,
        _jvHint: 'Eventos VPS 7 días (tras Ctrl+F5)',
      };

      try {
        const {
          data: { session },
        } = await window.nhSupabase.auth.getSession();
        if (session?.access_token) {
          const hres = await fetch('/api/notify?__action=admin-captador-health', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ days: 7 }),
          });
          const hjson = await hres.json().catch(() => ({}));
          if (hres.ok && hjson.ok !== false) {
            const jv = hjson.events7d?.javier;
            if (jv != null) {
              counts.javier = jv;
              counts._jvHint = `${jv} evento(s) VPS · 7 días · slot :15`;
            }
            const js = hjson.events7d?.jose;
            if (js != null && js > counts.jose) {
              counts.jose = js;
            }
          }
        }
      } catch (_) {}

      renderBotStats(counts);

      const feed = [];
      for (const p of kelRows.slice(0, 4)) {
        feed.push({
          agent: 'jose',
          title: p.titulo || p.direccion || 'Particular Kelify',
          meta: 'Kelify · fuente kelify',
          created_at: p.created_at,
          onclick: `switchSection('seguimientos'); setTimeout(function(){ openPartCardModal('${p.id}'); }, 100);`,
        });
      }
      for (const c of compAlfredo.slice(0, 4)) {
        feed.push({
          agent: 'alfredo',
          title: c.nombre || 'Comprador',
          meta: (c.notas || '').slice(0, 72),
          created_at: c.created_at,
          onclick: `switchSection('compradores'); loadCompradores(true).then(function(){ openCompCardModal('${c.id}'); });`,
        });
      }
      for (const s of segJose.slice(0, 4)) {
        const part = s.particulares || {};
        feed.push({
          agent: 'jose',
          title: part.titulo || part.direccion || 'Particular',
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
  window.ensureBotsMetricasPanel = ensureBotsMetricasPanel;
})();