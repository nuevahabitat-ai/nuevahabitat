/**
 * Estadísticas · KPIs bots Captador (José / Alfredo; Javier sin firma en BD).
 */
(function () {
  let _botDays = 90;
  let _botGranularity = 'day';
  let _botData = null;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
  }

  function barsHtml(series, field, label) {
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
          <span class="nh-est-bar-lbl">${esc(b.label?.slice(5) || b.key.slice(5))}</span>
        </div>`;
      })
      .join('');
  }

  async function fetchBotMetrics() {
    const { data: { session } } = await window.nhSupabase.auth.getSession();
    if (!session?.access_token) throw new Error('Sesión no válida');
    const res = await fetch('/api/notify?__action=admin-bot-metrics', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ days: _botDays, granularity: _botGranularity }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) throw new Error(json.error || 'Error métricas bots');
    return json;
  }

  function renderBotMetrics(root, data) {
    const t = data.totals || {};
    const j = t.jose || {};
    const a = t.alfredo || {};
    const p = t.panel || {};
    const javier = t.javier || {};

    root.innerHTML = `
      <div class="nh-est-card" style="margin-top:1.25rem;border-color:rgba(59,130,246,.25)">
        <h4>🤖 KPIs bots · Captador</h4>
        <p class="text-muted" style="font-size:.76rem;line-height:1.45;margin:0 0 .75rem">
          Datos desde Supabase (últimos ${_botDays} días). <strong>Javier</strong>: ${esc(javier.mensaje || 'sin serie propia')}.
        </p>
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
        </div>
        <div class="nh-est-grid">
          <div class="nh-est-kpi"><strong>${j.captaciones_nuevas ?? 0}</strong><span>José · captaciones (Kelify/Telegram)</span></div>
          <div class="nh-est-kpi"><strong>${j.importes_automaticos ?? 0}</strong><span>José · altas auto en historial</span></div>
          <div class="nh-est-kpi"><strong>${data.hoy?.jose ?? 0}</strong><span>José · hoy (captación+import)</span></div>
          <div class="nh-est-kpi"><strong>${data.semana?.jose ?? 0}</strong><span>José · 7 días</span></div>
          <div class="nh-est-kpi"><strong>${data.mes?.jose ?? 0}</strong><span>José · ~30 días</span></div>
          <div class="nh-est-kpi"><strong>${a.compradores_nuevos ?? 0}</strong><span>Alfredo · altas comprador</span></div>
          <div class="nh-est-kpi"><strong>${a.notas_en_periodo ?? 0}</strong><span>Alfredo · notas con sello fecha</span></div>
          <div class="nh-est-kpi"><strong>${a.contactos_en_notas ?? 0}</strong><span>Alfredo · contactos (WA/llamada en nota)</span></div>
          <div class="nh-est-kpi"><strong>${a.consultas_gestión_proxy ?? 0}</strong><span>Alfredo · gestión pedidos / compatibles</span></div>
          <div class="nh-est-kpi"><strong>${data.hoy?.alfredo ?? 0}</strong><span>Alfredo · hoy</span></div>
          <div class="nh-est-kpi"><strong>${p.seguimientos_manuales ?? 0}</strong><span>Panel · seguimientos particulares</span></div>
          <div class="nh-est-kpi"><strong>${p.wa_avisos_compatibles ?? 0}</strong><span>Panel · WA aviso compatible</span></div>
        </div>
        <div class="nh-est-card" style="background:transparent;border:none;padding:0">
          <h4 style="color:#3b82f6">José — captaciones por ${_botGranularity === 'day' ? 'día' : _botGranularity === 'week' ? 'semana' : 'mes'}</h4>
          <div class="nh-est-bars">${barsHtml(data.series?.jose, 'captaciones', 'Captaciones')}</div>
          <h4 style="margin-top:1rem;color:#3b82f6;font-size:.85rem">Importes automáticos</h4>
          <div class="nh-est-bars">${barsHtml(data.series?.jose, 'importes_auto', 'Import')}</div>
        </div>
        <div class="nh-est-card" style="background:transparent;border:none;padding:0;margin-top:.5rem">
          <h4 style="color:#b8936a">Alfredo — notas y contactos</h4>
          <div class="nh-est-bars">${barsHtml(data.series?.alfredo, 'notas', 'Notas')}</div>
          <h4 style="margin-top:1rem;color:#b8936a;font-size:.85rem">Contactos en notas</h4>
          <div class="nh-est-bars">${barsHtml(data.series?.alfredo, 'contactos', 'Contactos')}</div>
        </div>
        <p class="text-muted" style="font-size:.68rem;margin-top:.75rem;line-height:1.45">
          <strong>Primer contacto propietario:</strong> particulares nuevos Kelify/Telegram + primer comentario «Importado automáticamente por José».<br>
          <strong>Consultas compradores (Alfredo):</strong> proxy en líneas de <code>notas</code> con sello <code>[dd/mm/yyyy]</code> — no incluye comandos Telegram solo leídos.<br>
          <strong>Próximo paso:</strong> tabla <code>captador_eventos</code> en VPS o escritura en <code>comprador_inmueble_wa_avisos</code> desde Captador para WA y KPI Javier.
        </p>
      </div>`;

    root.querySelector('#bot-met-days')?.addEventListener('change', (e) => {
      _botDays = Number(e.target.value) || 90;
      window.loadBotMetrics?.();
    });
    root.querySelectorAll('[data-bot-gran]').forEach((btn) => {
      btn.onclick = () => {
        _botGranularity = btn.dataset.botGran || 'day';
        window.loadBotMetrics?.();
      };
    });
    root.querySelector('#bot-met-refresh')?.addEventListener('click', () => window.loadBotMetrics?.(true));
  }

  window.loadBotMetrics = async function (force) {
    const root = document.getElementById('estadisticas-bots-root');
    if (!root) return;
    if (!force && _botData) {
      renderBotMetrics(root, _botData);
      return;
    }
    root.innerHTML = '<p class="text-muted">Cargando KPIs bots…</p>';
    try {
      _botData = await fetchBotMetrics();
      renderBotMetrics(root, _botData);
    } catch (e) {
      root.innerHTML = `<p class="text-muted" style="color:var(--orange)">${esc(e.message)}</p>`;
    }
  };

  const origLoad = window.loadEstadisticas;
  if (typeof origLoad === 'function') {
    window.loadEstadisticas = async function () {
      await origLoad.apply(this, arguments);
      await window.loadBotMetrics?.();
    };
  }
})();