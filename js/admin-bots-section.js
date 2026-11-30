/**
 * Sección Bots — Estadísticas · Actividad · Cableado VPS
 */
(function () {
  function ensureEstStyles() {
    if (document.getElementById('nh-est-styles')) return;
    const s = document.createElement('style');
    s.id = 'nh-est-styles';
    s.textContent = `.nh-est-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.75rem;margin-bottom:1.25rem}.nh-est-kpi{padding:.85rem 1rem;border-radius:10px;border:1px solid rgba(184,147,106,.22);background:rgba(0,0,0,.25)}.nh-est-kpi strong{display:block;font-size:1.65rem;color:#f3f4f6;line-height:1.1}.nh-est-kpi span{font-size:.72rem;color:var(--muted,#9ca3af)}.nh-est-card{margin-bottom:1rem;padding:1rem 1.1rem;border:1px solid rgba(184,147,106,.2);border-radius:10px;background:rgba(0,0,0,.18)}.nh-est-card h4{margin:0 0 .65rem;font-size:.92rem;color:var(--gold,#b8936a)}.nh-est-bars{display:flex;align-items:flex-end;gap:.4rem;min-height:110px;padding:.35rem 0;overflow-x:auto}.nh-est-bar-col{flex:1 1 0;min-width:38px;max-width:64px;display:flex;flex-direction:column;align-items:center;gap:.3rem}.nh-est-bar{width:100%;max-width:44px;border-radius:5px 5px 2px 2px;background:linear-gradient(180deg,rgba(184,147,106,.92),rgba(184,147,106,.4));min-height:3px}.nh-est-bar.muted-bar{background:rgba(100,100,100,.35)}.nh-est-bar-lbl{font-size:.62rem;color:var(--muted);text-align:center;line-height:1.1}.nh-est-bar-n{font-size:.7rem;font-weight:600}.nh-est-tools{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-bottom:.75rem}.nh-est-pills{display:flex;gap:.35rem}.nh-est-pills button.active{background:rgba(184,147,106,.2);border-color:var(--gold);color:var(--gold)}.nh-est-seg{font-size:.78rem;color:var(--muted);margin-top:.5rem}.nh-est-table-wrap{margin-top:.5rem;border:1px solid rgba(255,255,255,.06);border-radius:8px}.nh-est-leads-table th{position:sticky;top:0;background:#1a1a1a;z-index:1}.nh-est-lead-row:hover td{background:rgba(184,147,106,.08);cursor:pointer}.nh-bot-est-row--nolink:hover td{cursor:default;opacity:.92}.nh-bot-est-client-link{color:var(--gold,#b8936a);text-decoration:underline;text-underline-offset:2px}.nh-est-filters{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0 .75rem;font-size:.8rem}`;
    document.head.appendChild(s);
  }

  let _botDays = 90;
  let _botGranularity = 'day';
  let _botData = null;
  let _botsTab = 'metricas';

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
  }

  function barsHtml(series, field) {
    if (!series?.length) return '<p class="text-muted">Sin datos.</p>';
    const max = Math.max(...series.map((x) => x[field] || 0), 1);
    return series
      .slice(-24)
      .map((b) => {
        const n = b[field] || 0;
        const h = Math.max(4, Math.round((n / max) * 88));
        return `<div class="nh-est-bar-col" title="${esc(b.key)} · ${n}">
          <span class="nh-est-bar-n">${n || '·'}</span>
          <div class="nh-est-bar${n ? '' : ' muted-bar'}" style="height:${h}px"></div>
          <span class="nh-est-bar-lbl">${esc(String(b.key).slice(5))}</span>
        </div>`;
      })
      .join('');
  }

  async function adminPost(action, body) {
    const { data: { session } } = await window.nhSupabase.auth.getSession();
    if (!session?.access_token) throw new Error('Sesión no válida');
    const res = await fetch(`/api/notify?__action=${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body || {}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) throw new Error(json.error || `Error ${action}`);
    return json;
  }

  function toolsHtml() {
    return `
      <div class="nh-est-tools">
        <label class="text-muted" style="font-size:.75rem">Periodo
          <select id="bot-met-days" class="adm-control" style="width:auto;margin-left:.35rem">
            ${[30, 90, 180].map((d) => `<option value="${d}"${d === _botDays ? ' selected' : ''}>${d} días</option>`).join('')}
          </select>
        </label>
        <div class="nh-est-pills">
          ${['day', 'week', 'month']
            .map(
              (g) =>
                `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${g === _botGranularity ? ' active' : ''}" data-bot-gran="${g}">Por ${g === 'day' ? 'día' : g === 'week' ? 'semana' : 'mes'}</button>`,
            )
            .join('')}
        </div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="bot-met-refresh">↻</button>
        <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" onclick="typeof nhSyncCaptadorPipeline==='function'&&nhSyncCaptadorPipeline()">↻ Pipeline</button>
      </div>`;
  }

  function bindTools(container) {
    container.querySelector('#bot-met-days')?.addEventListener('change', (e) => {
      _botDays = Number(e.target.value) || 90;
      loadBotsMetricasKpis(true);
    });
    container.querySelectorAll('[data-bot-gran]').forEach((btn) => {
      btn.onclick = () => {
        _botGranularity = btn.dataset.botGran || 'day';
        loadBotsMetricasKpis(true);
      };
    });
    container.querySelector('#bot-met-refresh')?.addEventListener('click', () => {
      _botData = null;
      loadBotsMetricasKpis(true);
    });
  }

  function renderEstadisticas(root, data) {
    const t = data.totals || {};
    const j = t.jose || {};
    const a = t.alfredo || {};
    const p = t.panel || {};
    const jv = t.javier || {};
    const ev = t.eventos_vps || data.eventos_vps;

    const vpsBlock = ev
      ? `
        <div class="nh-est-card" style="border-color:rgba(34,197,94,.3);margin-top:1rem">
          <h4 style="color:#22c55e">VPS · captador_eventos</h4>
          <motion class="nh-est-grid">
            <div class="nh-est-kpi"><strong>${ev.by_agent?.jose ?? 0}</strong><span>Eventos José</span></div>
            <div class="nh-est-kpi"><strong>${ev.by_agent?.javier ?? 0}</strong><span>Eventos Javier</span></div>
            <div class="nh-est-kpi"><strong>${ev.by_agent?.alfredo ?? 0}</strong><span>Eventos Alfredo</span></div>
            <div class="nh-est-kpi"><strong>${ev.contactos?.total ?? 0}</strong><span>Contactos (tipos WA/nota)</span></div>
            <div class="nh-est-kpi"><strong>${ev.primeros_contactos?.total ?? 0}</strong><span>Primeros contactos</span></div>
          </motion>
        </div>`
      : `<p class="text-muted" style="font-size:.75rem;margin-top:.75rem">Tabla <code>captador_eventos</code> vacía o migración 076 pendiente. Ver pestaña <strong>Cableado VPS</strong>.</p>`;

    root.innerHTML = `
      <h4 style="font-size:.92rem;margin:0 0 .65rem;color:var(--text)">KPIs período extendido</h4>
      ${toolsHtml()}
      <p class="text-muted" style="font-size:.76rem;line-height:1.45;margin:.5rem 0 .75rem">
        Métricas legacy (Supabase) + eventos VPS cuando estén cableados. Javier en VPS: <strong>${jv.disponible ? jv.eventos ?? 0 : '—'}</strong> eventos.
      </p>
      <h4 style="font-size:.88rem;color:var(--gold);margin:0 0 .5rem">Interpretación legacy (siempre activa)</h4>
      <div class="nh-est-grid">
        <div class="nh-est-kpi"><strong>${j.captaciones_nuevas ?? 0}</strong><span>José · captaciones Kelify/Telegram</span></div>
        <div class="nh-est-kpi"><strong>${j.importes_automaticos ?? 0}</strong><span>José · comentarios auto</span></div>
        <div class="nh-est-kpi"><strong>${data.hoy?.jose ?? 0}</strong><span>José · hoy</span></div>
        <div class="nh-est-kpi"><strong>${data.semana?.jose ?? 0}</strong><span>José · 7 días</span></div>
        <div class="nh-est-kpi"><strong>${a.compradores_nuevos ?? 0}</strong><span>Alfredo · altas</span></div>
        <div class="nh-est-kpi"><strong>${a.notas_en_periodo ?? 0}</strong><span>Alfredo · notas [fecha]</span></div>
        <div class="nh-est-kpi"><strong>${a.contactos_en_notas ?? 0}</strong><span>Alfredo · contactos en nota</span></div>
        <div class="nh-est-kpi"><strong>${a.consultas_gestión_proxy ?? 0}</strong><span>Alfredo · gestión pedidos</span></div>
        <div class="nh-est-kpi"><strong>${p.wa_avisos_compatibles ?? 0}</strong><span>Panel · WA compatible</span></div>
        <div class="nh-est-kpi"><strong>${p.seguimientos_manuales ?? 0}</strong><span>Panel · seg. particulares</span></div>
      </div>
      ${vpsBlock.replace(/<motion/g, '<div').replace(/<\/motion>/g, '</div>')}
      <div class="nh-est-card" style="margin-top:1rem">
        <h4 style="color:#3b82f6">José — captaciones</h4>
        <div class="nh-est-bars">${barsHtml(data.series?.jose, 'captaciones')}</div>
      </div>
      <div class="nh-est-card">
        <h4 style="color:#b8936a">Alfredo — notas / contactos</h4>
        <div class="nh-est-bars">${barsHtml(data.series?.alfredo, 'notas')}</div>
        <div class="nh-est-bars" style="margin-top:.5rem">${barsHtml(data.series?.alfredo, 'contactos')}</div>
      </div>`;
    bindTools(root);
  }

  async function loadBotsMetricasKpis(force) {
    const root = document.getElementById('bots-metricas-kpis');
    if (!root) return;
    if (!force && _botData) {
      renderEstadisticas(root, _botData);
      return;
    }
    root.innerHTML = '<p class="text-muted">Cargando KPIs…</p>';
    try {
      _botData = await adminPost('admin-bot-metrics', { days: _botDays, granularity: _botGranularity });
      renderEstadisticas(root, _botData);
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.85rem">${esc(e.message)}</p>`;
    }
  }

  function loadBotsMetricas() {
    window.ensureBotsMetricasPanel?.();
    window.nhLoadBotsDashboard?.();
    loadBotsMetricasKpis();
  }

  async function loadBotsActividad() {
    const root = document.getElementById('bots-panel-actividad');
    if (!root) return;
    root.innerHTML = '<p class="text-muted">Cargando eventos…</p>';
    try {
      const json = await adminPost('admin-captador-events-list', { days: 14, limit: 150 });
      const rows = json.events || [];
      if (!rows.length) {
        root.innerHTML =
          '<p class="text-muted" style="font-size:.82rem">Sin eventos en <code>captador_eventos</code>. El ingeniero Captador debe llamar a <code>POST /api/captador-events</code>.</p>';
        return;
      }
      root.innerHTML = `
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .65rem">${rows.length} eventos (14 días) · pulsa una fila con cliente para abrir la ficha</p>
        <div class="nh-est-table-wrap" style="max-height:420px;overflow:auto">
          <table class="adm-table nh-est-leads-table" style="font-size:.78rem;width:100%">
            <thead><tr><th>Fecha</th><th>Agente</th><th>Tipo</th><th>Cliente</th><th>Canal</th><th>Detalle</th></tr></thead>
            <tbody>
              ${rows
                .map((e) => {
                  const ent = window.nhResolveEntityFromCaptadorEvent?.(e) || {};
                  const id = ent.entity_id || '';
                  const det =
                    typeof window.nhCaptadorEventDetalleCorto === 'function'
                      ? window.nhCaptadorEventDetalleCorto(e)
                      : JSON.stringify(e.payload || {}).slice(0, 80);
                  const link = !!id;
                  const nombre = ent.label && ent.label !== 'Comprador' && ent.label !== 'Particular' ? ent.label : id ? ent.label : '—';
                  return `<tr class="nh-est-lead-row nh-bot-est-row${link ? '' : ' nh-bot-est-row--nolink'}" data-entity-type="${esc(ent.entity_type || '')}" data-cliente-tipo="${esc(ent.cliente_tipo || '')}" data-entity-id="${esc(id)}" title="${link ? 'Abrir ficha · seguimientos' : 'Sin ficha enlazada'}">
                    <td>${esc(new Date(e.created_at).toLocaleString('es-ES'))}</td>
                    <td>${esc(e.agent)}</td>
                    <td>${esc(e.tipo)}</td>
                    <td><strong class="${link ? 'nh-bot-est-client-link' : ''}">${esc(nombre)}</strong></td>
                    <td>${esc(e.channel || '—')}</td>
                    <td>${esc(det)}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" style="margin-top:.5rem" id="bots-act-refresh">↻</button>`;
      root.querySelectorAll('.nh-bot-est-row').forEach((tr) => {
        tr.onclick = () => void window.nhOpenBotEstRowFicha?.(tr);
      });
      root.querySelector('#bots-act-refresh')?.addEventListener('click', () => loadBotsActividad());
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.82rem">${esc(e.message)}</p>`;
    }
  }

  function renderIntegracion() {
    const root = document.getElementById('bots-panel-integracion');
    if (!root) return;
    if (typeof window.nhRenderCaptadorHealth === 'function') {
      window.nhRenderCaptadorHealth('bots-panel-integracion');
      return;
    }
    root.innerHTML = '<p class="text-muted">Cargando monitor VPS…</p>';
  }

  function switchBotsTab(tab) {
    _botsTab = tab;
    document.querySelectorAll('#bots-subtabs .adm-subtab').forEach((b) => {
      b.classList.toggle('active', b.dataset.botsTab === tab);
    });
    ['metricas', 'estadisticas', 'actividad', 'wa', 'integracion'].forEach((t) => {
      const el = document.getElementById(`bots-panel-${t}`);
      if (el) el.hidden = t !== tab;
    });
    const titles = {
      metricas: 'Bots · Métricas',
      estadisticas: 'Bots · Estadísticas',
      actividad: 'Bots · Actividad VPS',
      wa: 'Bots · Contactos WhatsApp',
      integracion: 'Bots · Cableado VPS',
    };
    const head = document.getElementById('adm-section-title');
    if (head && titles[tab]) head.textContent = titles[tab];
    document.querySelectorAll('.adm-nav-item[data-sec="bots"]').forEach((n) => {
      n.classList.toggle('active', n.dataset.botsNav === tab);
    });
    if (tab === 'metricas') loadBotsMetricas();
    if (tab === 'estadisticas') window.nhLoadBotEstadisticas?.();
    if (tab === 'actividad') loadBotsActividad();
    if (tab === 'wa') window.loadBotsWaEnvios?.(true);
    if (tab === 'integracion') renderIntegracion();
    if (tab === 'estadisticas') {
      const fr = document.getElementById('bots-fichas-rotas');
      if (fr && window.nhLoadBotsFichasRotas) window.nhLoadBotsFichasRotas(fr);
    }
  }
  window.switchBotsTab = switchBotsTab;

  function initBotsSubtabs() {
    document.querySelectorAll('#bots-subtabs [data-bots-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchBotsTab(btn.dataset.botsTab));
    });
  }

  window.loadBotsSection = function () {
    ensureEstStyles();
    initBotsSubtabs();
    const tab = window._pendingBotsTab || _botsTab || 'metricas';
    window._pendingBotsTab = null;
    switchBotsTab(tab);
  };

  document.addEventListener('DOMContentLoaded', initBotsSubtabs);
})();