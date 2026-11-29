/**
 * Bots · Estadísticas (contactos clasificados — estilo panel Estadísticas).
 */
(function () {
  let _botEstMode = 'mes';
  let _botEstDays = 90;
  let _botEstTableFamilia = '';
  let _botEstTableAgent = '';
  let _botEstTableDays = '90';
  let _botEstPayload = null;

  const FAM_LABEL = {
    primer_contacto: 'Primer contacto',
    seguimiento: 'Seguimiento',
    comprador: 'Comprador (alta)',
    comprador_seguimiento: 'Comprador · seguimiento',
    comprador_alta: 'Comprador (alta)',
  };

  const AGENT_LABEL = { jose: 'José', javier: 'Javier', alfredo: 'Alfredo', panel: 'Panel', sistema: 'Sistema' };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function formatFecha(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function etiquetasHtml(tags) {
    if (!tags?.length) return '—';
    const map = {
      captado: '🏠 Captado',
      captado_jose: 'José → captado',
      captado_javier: 'Javier → captado',
      acepta_visita: '✓ Acepta visita',
      acepta_colaboracion: '✓ Colaboración',
      comprador_alta: 'Alta',
      seguimiento_comprador: 'Seguimiento',
    };
    return tags.map((t) => esc(map[t] || t)).join(' · ');
  }

  function barsHtml(buckets) {
    const max = Math.max(1, ...buckets.map((b) => b.n));
    return buckets
      .map((b) => {
        const h = Math.round((b.n / max) * 88) || (b.n ? 6 : 3);
        return `<div class="nh-est-bar-col" title="${esc(b.key)}: ${b.n}">
          <span class="nh-est-bar-n">${b.n}</span>
          <div class="nh-est-bar${b.n ? '' : ' muted-bar'}" style="height:${h}px"></div>
          <span class="nh-est-bar-lbl">${esc(b.label)}</span>
        </div>`;
      })
      .join('');
  }

  async function adminPost(action, body) {
    const {
      data: { session },
    } = await window.nhSupabase.auth.getSession();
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

  function filterTableRows(rows) {
    let out = rows.slice();
    if (_botEstTableFamilia) out = out.filter((r) => r.familia === _botEstTableFamilia);
    if (_botEstTableAgent) out = out.filter((r) => r.agent === _botEstTableAgent);
    const now = new Date();
    if (_botEstTableDays === 'week') {
      const ws = (function (d) {
        const x = new Date(d);
        x.setHours(0, 0, 0, 0);
        const day = x.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        x.setDate(x.getDate() + diff);
        return x.getTime();
      })(now);
      out = out.filter((r) => {
        const d = new Date(r.at);
        return (
          (function (dd) {
            const x = new Date(dd);
            x.setHours(0, 0, 0, 0);
            const day = x.getDay();
            const diff = day === 0 ? -6 : 1 - day;
            x.setDate(x.getDate() + diff);
            return x.getTime();
          })(d) === ws
        );
      });
    } else if (_botEstTableDays === 'month') {
      const tm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      out = out.filter((r) => {
        const d = new Date(r.at);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === tm;
      });
    } else if (_botEstTableDays !== 'all') {
      const days = parseInt(_botEstTableDays, 10) || 90;
      const cut = Date.now() - days * 86400000;
      out = out.filter((r) => new Date(r.at).getTime() >= cut);
    }
    return out;
  }

  function tableHtml(rows) {
    if (!rows.length) return '<p class="text-muted">Ningún contacto con estos filtros.</p>';
    const body = rows
      .map((r) => {
        const id = r.entity_id || '';
        return `<tr class="nh-est-lead-row nh-bot-est-row" data-entity-type="${esc(r.entity_type)}" data-entity-id="${esc(id)}" title="Abrir ficha">
          <td>${esc(formatFecha(r.at))}</td>
          <td><strong>${esc(r.nombre || '—')}</strong></td>
          <td>${esc(FAM_LABEL[r.familia] || r.familia)}</td>
          <td>${esc(AGENT_LABEL[r.agent] || r.agent)}</td>
          <td>${esc(r.cliente_tipo)}</td>
          <td>${etiquetasHtml(r.etiquetas)}</td>
          <td>${esc(r.canal)}</td>
          <td>${esc(r.telefono || '—')}</td>
          <td>${esc(r.detalle)}</td>
        </tr>`;
      })
      .join('');
    return `<div class="nh-est-table-wrap" style="max-height:480px;overflow:auto">
      <table class="adm-table nh-est-leads-table" style="font-size:.76rem">
        <thead><tr>
          <th>Fecha</th><th>Cliente</th><th>Clasificación</th><th>Bot</th><th>Tipo</th><th>Resultado</th><th>Canal</th><th>Tel.</th><th>Detalle</th>
        </tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  function bindRowClicks(root) {
    root.querySelectorAll('.nh-bot-est-row').forEach((tr) => {
      tr.onclick = () => {
        const type = tr.dataset.entityType;
        const id = tr.dataset.entityId;
        if (!id) return;
        if (type === 'comprador' && typeof window.switchSection === 'function') {
          window.switchSection('compradores');
          setTimeout(() => {
            if (typeof window.editComprador === 'function') window.editComprador(id);
          }, 200);
        } else if (type === 'particular' && typeof window.switchSection === 'function') {
          window.switchSection('seguimientos');
          setTimeout(() => {
            if (typeof window.openPartDetail === 'function') window.openPartDetail(id);
          }, 200);
        }
      };
    });
  }

  function render(root, data) {
    const k = data.kpis || {};
    const tableRows = filterTableRows(data.rows || []);
    const modoLabel =
      _botEstMode === 'mes' ? 'mensual' : _botEstMode === 'sem' ? 'semanal' : 'diario';

    const filters = `
      <div class="nh-est-filters">
        <label class="text-muted">Clasificación:
          <select id="bot-est-fam" class="adm-control" style="min-width:160px">
            <option value="">Todas</option>
            ${Object.entries(FAM_LABEL)
              .map(([v, lab]) => `<option value="${v}"${_botEstTableFamilia === v ? ' selected' : ''}>${lab}</option>`)
              .join('')}
          </select>
        </label>
        <label class="text-muted">Bot:
          <select id="bot-est-agent" class="adm-control">
            <option value="">Todos</option>
            ${['jose', 'javier', 'alfredo', 'panel']
              .map((a) => `<option value="${a}"${_botEstTableAgent === a ? ' selected' : ''}>${AGENT_LABEL[a]}</option>`)
              .join('')}
          </select>
        </label>
        <label class="text-muted">Periodo tabla:
          <select id="bot-est-tdays" class="adm-control">
            <option value="week"${_botEstTableDays === 'week' ? ' selected' : ''}>Esta semana</option>
            <option value="month"${_botEstTableDays === 'month' ? ' selected' : ''}>Este mes</option>
            <option value="30"${_botEstTableDays === '30' ? ' selected' : ''}>30 días</option>
            <option value="90"${_botEstTableDays === '90' ? ' selected' : ''}>90 días</option>
            <option value="all"${_botEstTableDays === 'all' ? ' selected' : ''}>Todo el lote</option>
          </select>
        </label>
        <span class="text-muted">${tableRows.length} fila(s)</span>
      </div>`;

    const vpsNote = data.fuentes?.captador_eventos
      ? `${data.fuentes.eventos_count || 0} eventos VPS en ventana`
      : 'Sin eventos VPS — solo legacy (particulares/compradores)';

    root.innerHTML = `
      <div class="nh-est-tools">
        <motion class="nh-est-pills">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'mes' ? ' active' : ''}" data-bot-est-mode="mes">Contactos · mes</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'sem' ? ' active' : ''}" data-bot-est-mode="sem">Contactos · semana</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'dia' ? ' active' : ''}" data-bot-est-mode="dia">Contactos · día</button>
        </motion>
        <label class="text-muted" style="font-size:.75rem">Ventana API
          <select id="bot-est-api-days" class="adm-control" style="width:auto;margin-left:.35rem">
            ${[30, 90, 180].map((d) => `<option value="${d}"${d === _botEstDays ? ' selected' : ''}>${d} días</option>`).join('')}
          </select>
        </label>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="bot-est-refresh">Actualizar</button>
      </div>
      <p class="text-muted" style="font-size:.72rem;margin:0 0 .75rem">${esc(vpsNote)}</p>
      <div class="nh-est-grid">
        <div class="nh-est-kpi"><strong>${k.total ?? 0}</strong><span>Contactos (ventana)</span></div>
        <div class="nh-est-kpi"><strong>${k.hoy ?? 0}</strong><span>Hoy</span></div>
        <div class="nh-est-kpi"><strong>${k.semana ?? 0}</strong><span>Esta semana</span></div>
        <div class="nh-est-kpi"><strong>${k.mes ?? 0}</strong><span>Este mes</span></div>
        <div class="nh-est-kpi"><strong>${k.primer_contacto ?? 0}</strong><span>Primeros contactos</span></div>
        <div class="nh-est-kpi"><strong>${k.seguimiento ?? 0}</strong><span>Seguimientos</span></div>
        <div class="nh-est-kpi"><strong>${(k.comprador ?? 0) + (k.comprador_seguimiento ?? 0)}</strong><span>Compradores (contactos)</span></div>
        <div class="nh-est-kpi"><strong>${k.captados ?? 0}</strong><span>Captados · José ${k.captados_jose ?? 0} · Javier ${k.captados_javier ?? 0}</span></div>
        <div class="nh-est-kpi"><strong>${k.acepta_visita ?? 0}</strong><span>Aceptan visita / estado visita</span></div>
        <div class="nh-est-kpi"><strong>${k.acepta_colaboracion ?? 0}</strong><span>Aceptan colaboración</span></div>
      </div>
      <div class="nh-est-card">
        <h4>Contactos bot (${modoLabel})</h4>
        <div class="nh-est-bars">${barsHtml(data.chart || [])}</div>
        <p class="nh-est-seg">${esc(data.segmentTxt || '')}</p>
      </div>
      <div class="nh-est-card">
        <h4>Detalle de contactos</h4>
        <p class="text-muted" style="font-size:.78rem;margin:0 0 .5rem">Clasificación: primer contacto, seguimiento, comprador. Resultado: captado (José/Javier), aceptación visita o colaboración. Clic → fichas.</p>
        ${filters}
        ${tableHtml(tableRows)}
      </div>`;

    root.innerHTML = root.innerHTML.replace(/<motion/g, '<div').replace(/<\/motion>/g, '</div>');

    root.querySelectorAll('[data-bot-est-mode]').forEach((btn) => {
      btn.onclick = () => {
        _botEstMode = btn.dataset.botEstMode || 'mes';
        loadBotEstadisticas(true);
      };
    });
    root.querySelector('#bot-est-api-days')?.addEventListener('change', (e) => {
      _botEstDays = Number(e.target.value) || 90;
      _botEstPayload = null;
      loadBotEstadisticas(true);
    });
    root.querySelector('#bot-est-refresh')?.addEventListener('click', () => {
      _botEstPayload = null;
      loadBotEstadisticas(true);
    });
    const fam = root.querySelector('#bot-est-fam');
    const ag = root.querySelector('#bot-est-agent');
    const td = root.querySelector('#bot-est-tdays');
    if (fam)
      fam.onchange = () => {
        _botEstTableFamilia = fam.value;
        render(root, _botEstPayload);
      };
    if (ag)
      ag.onchange = () => {
        _botEstTableAgent = ag.value;
        render(root, _botEstPayload);
      };
    if (td)
      td.onchange = () => {
        _botEstTableDays = td.value;
        render(root, _botEstPayload);
      };
    bindRowClicks(root);
  }

  async function loadBotEstadisticas(force) {
    const root = document.getElementById('bots-panel-estadisticas');
    if (!root) return;
    if (!force && _botEstPayload) {
      render(root, _botEstPayload);
      return;
    }
    root.innerHTML = '<p class="text-muted">Cargando estadísticas bots…</p>';
    try {
      _botEstPayload = await adminPost('admin-bot-estadisticas', {
        days: _botEstDays,
        chartMode: _botEstMode,
      });
      render(root, _botEstPayload);
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.85rem">${esc(e.message)}</p>`;
    }
  }

  window.nhLoadBotEstadisticas = loadBotEstadisticas;
})();