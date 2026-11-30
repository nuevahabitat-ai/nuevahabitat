/**
 * Bots → Contactos: WhatsApp por bot (mensaje legible, enlace al piso, seguimientos).
 */
(function () {
  const POLL_MS = 90000;
  const SEEN_KEY = 'nh_bot_wa_toast_seen';
  const AGENT_EMOJI = { alfredo: '🤖', jose: '⚡', javier: '📞', sistema: '⚙️' };
  const AGENT_LABEL = { alfredo: 'Alfredo', jose: 'José', javier: 'Javier', sistema: 'Sistema' };

  let _filters = {
    agent: 'todos',
    cliente_tipo: 'todos',
    categoria: 'todos',
    period: '14',
    respuesta: 'todos',
  };

  function filterItemsClient(items) {
    let list = items || [];
    const agent = String(_filters.agent || 'todos').toLowerCase();
    if (agent !== 'todos') list = list.filter((it) => String(it.agent || '').toLowerCase() === agent);
    const cli = String(_filters.cliente_tipo || 'todos').toLowerCase();
    if (cli !== 'todos') list = list.filter((it) => String(it.cliente_tipo || 'comprador') === cli);
    const cat = String(_filters.categoria || 'todos').toLowerCase();
    if (cat !== 'todos') list = list.filter((it) => String(it.categoria || 'otro') === cat);
    const resp = String(_filters.respuesta || 'todos').toLowerCase();
    if (resp === 'respondio') list = list.filter((it) => it.respuesta_estado === 'respondio');
    if (resp === 'sin_respuesta') list = list.filter((it) => it.respuesta_estado === 'sin_respuesta');
    if (resp === 'en_cola') list = list.filter((it) => it.respuesta_estado === 'en_cola');
    return list;
  }

  function ensureWaFilterStyles() {
    if (document.getElementById('nh-bot-wa-filter-style')) return;
    const s = document.createElement('style');
    s.id = 'nh-bot-wa-filter-style';
    s.textContent = `
#bots-panel-wa .nh-bot-wa-filters{display:flex;flex-wrap:wrap;gap:.55rem .75rem;align-items:flex-end;margin-bottom:.85rem;padding:.65rem .75rem;border:1px solid var(--border);border-radius:8px;background:var(--surface2)}
#bots-panel-wa .nh-bot-wa-filters label{font-size:.72rem;color:var(--muted);display:flex;flex-direction:column;gap:.2rem}
#bots-panel-wa .nh-bot-wa-filters .adm-control{min-width:8.5rem;font-size:.78rem;padding:.35rem .5rem}
#bots-panel-wa .nh-bot-wa-filter-row{width:100%;display:flex;flex-wrap:wrap;gap:.55rem .75rem}
#bots-panel-wa .nh-bot-wa-filter-apply{margin-left:auto}
.adm-btn.nh-bot-wa-filter-chip.active{border-color:var(--gold);color:var(--gold);background:color-mix(in srgb,var(--gold) 18%,transparent)}`;
    document.head.appendChild(s);
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function fmtWhen(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function fmtEuro(n) {
    if (n == null || !Number.isFinite(Number(n))) return '';
    return Number(n).toLocaleString('es-ES') + ' €';
  }

  function respuestaLabel(it) {
    if (it.respuesta_estado === 'respondio') return 'Respondió';
    if (it.respuesta_estado === 'sin_respuesta') return 'Sin respuesta';
    if (it.respuesta_estado === 'en_cola') return 'En cola';
    return '—';
  }

  function respuestaColor(it) {
    if (it.respuesta_estado === 'respondio') return '#22c55e';
    if (it.respuesta_estado === 'sin_respuesta') return 'var(--orange)';
    return 'var(--muted)';
  }

  function statusLabel(st) {
    const m = {
      pending: 'En cola',
      processing: 'Enviando…',
      done: 'Enviado',
      failed: 'Error',
      skipped: 'Omitido',
      enviado: 'Registrado en panel',
    };
    return m[st] || st || '—';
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
    if (!res.ok || json.ok === false) throw new Error(json.error || res.status);
    return json;
  }

  function injectWaModal() {
    if (document.getElementById('nh-bot-wa-detail-modal')) return;
    const el = document.createElement('div');
    el.id = 'nh-bot-wa-detail-modal';
    el.className = 'dash-modal';
    el.setAttribute('hidden', '');
    el.innerHTML = `
      <div class="dash-modal-backdrop" onclick="nhCloseBotWaDetail()"></div>
      <div class="dash-modal-panel" style="width:min(520px,100%)">
        <div class="dash-modal-head">
          <h3 id="nh-bot-wa-detail-title">WhatsApp</h3>
          <button type="button" class="dash-modal-close" onclick="nhCloseBotWaDetail()" aria-label="Cerrar">✕</button>
        </div>
        <div class="dash-modal-body" id="nh-bot-wa-detail-body"></div>
        <div class="dash-modal-foot">
          <button type="button" class="adm-btn adm-btn-ghost" onclick="nhCloseBotWaDetail()">Cerrar</button>
          <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" id="nh-bot-wa-detail-ficha" style="display:none">Abrir ficha</button>
        </div>
      </div>`;
    document.body.appendChild(el);
  }

  function openBotWaDetail(item) {
    injectWaModal();
    const m = document.getElementById('nh-bot-wa-detail-modal');
    const body = document.getElementById('nh-bot-wa-detail-body');
    const fichaBtn = document.getElementById('nh-bot-wa-detail-ficha');
    const em = AGENT_EMOJI[item.agent] || '•';
    const agentName = AGENT_LABEL[item.agent] || item.agent;
    document.getElementById('nh-bot-wa-detail-title').textContent =
      `${em} ${agentName} → ${item.nombre || (item.cliente_tipo === 'particular' ? 'Particular' : 'Comprador')}`;
    const bloques = [
      item.categoria_label ? `Tipo: <strong>${esc(item.categoria_label)}</strong>` : '',
      item.telefono_display
        ? `Tel: <strong>${esc(item.telefono_display)}</strong>${
            item.wa_url
              ? ` · <a href="${esc(item.wa_url)}" target="_blank" rel="noopener">Abrir en WhatsApp</a>`
              : ''
          }`
        : '',
      item.inmueble_ref
        ? `Piso <strong>${esc(item.inmueble_ref)}</strong>${item.ubicacion ? ' · ' + esc(item.ubicacion) : ''}${
            item.inmueble_url
              ? ` · <a href="${esc(item.inmueble_url)}" target="_blank" rel="noopener">Ver anuncio web</a>`
              : ''
          }`
        : '',
      item.precio != null ? fmtEuro(item.precio) : '',
      `<span style="color:${respuestaColor(item)}"><strong>${esc(respuestaLabel(item))}</strong></span>${
        item.respuesta_at ? ' · ' + esc(fmtWhen(item.respuesta_at)) : ''
      }`,
      `${statusLabel(item.source === 'enviado' ? 'enviado' : item.status)} · ${fmtWhen(item.created_at)}`,
      item.respuesta_preview
        ? `Respuesta: <em>${esc(item.respuesta_preview)}</em>`
        : '',
      item.texto_sintetico ? '<span class="text-muted">Texto reconstruido desde panel (el envío real coincide).</span>' : '',
    ]
      .filter(Boolean)
      .join('<br>');
    const urls = item.urls || [];
    const links =
      urls.length > 0
        ? `<p style="font-size:.78rem;margin:.5rem 0 0"><strong>Enlaces</strong><br>${urls
            .map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`)
            .join('<br>')}</p>`
        : '';
    body.innerHTML = `
      <p style="font-size:.82rem;line-height:1.55;margin:0 0 .75rem">${bloques}</p>
      ${item.texto ? `<pre style="white-space:pre-wrap;font-size:.75rem;line-height:1.45;padding:.75rem;border-radius:8px;background:var(--surface2);border:1px solid var(--border);max-height:320px;overflow:auto;margin:0">${esc(item.texto)}</pre>` : '<p class="text-muted" style="font-size:.78rem">Sin texto guardado (revisa Actividad VPS o espera confirmación del teléfono).</p>'}
      ${links}`;
    if (fichaBtn) {
      if (item.comprador_id) {
        fichaBtn.style.display = '';
        fichaBtn.textContent = 'Abrir ficha comprador';
        fichaBtn.onclick = () => {
          nhCloseBotWaDetail();
          window.nhOpenCaptadorEntityFicha?.(item.comprador_id, 'comprador', 'comprador');
        };
      } else if (item.particular_id) {
        fichaBtn.style.display = '';
        fichaBtn.textContent = 'Abrir ficha particular';
        fichaBtn.onclick = () => {
          nhCloseBotWaDetail();
          window.nhOpenCaptadorEntityFicha?.(item.particular_id, 'particular', 'particular');
        };
      } else {
        fichaBtn.style.display = 'none';
      }
    }
    m.removeAttribute('hidden');
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeBotWaDetail() {
    const m = document.getElementById('nh-bot-wa-detail-modal');
    if (!m) return;
    m.classList.remove('open');
    m.setAttribute('hidden', '');
    document.body.style.overflow = '';
  }
  window.nhOpenBotWaDetail = openBotWaDetail;
  window.nhCloseBotWaDetail = closeBotWaDetail;

  let _waFeedItems = {};

  function previewText(txt, n) {
    const t = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > (n || 100) ? t.slice(0, n || 100) + '…' : t;
  }

  function renderWaCard(it, idx) {
    const key = String(it.id || 'i' + idx);
    const em = AGENT_EMOJI[it.agent] || '•';
    const agentName = AGENT_LABEL[it.agent] || it.agent || 'Bot';
    const st = it.source === 'enviado' ? 'enviado' : it.status;
    const stCls =
      st === 'done' || st === 'enviado' ? 'color:#22c55e' : st === 'failed' ? 'color:#f97316' : 'color:var(--muted)';
    const contactLabel =
      it.nombre || (it.cliente_tipo === 'particular' ? 'Particular' : 'Comprador');
    const title = `${agentName} → ${contactLabel}`;
    const sub = [
      it.categoria_label || it.motivo,
      statusLabel(st),
      respuestaLabel(it),
      it.telefono_display || '',
      it.inmueble_ref,
      it.precio != null ? fmtEuro(it.precio) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const preview = previewText(it.texto, 110);
    const fichaBtn =
      it.ficha_id && it.ficha_tipo
        ? `<button type="button" class="adm-btn adm-btn-gold adm-btn-sm nh-bot-wa-ficha" data-ficha-id="${esc(it.ficha_id)}" data-ficha-tipo="${esc(it.ficha_tipo)}" style="margin-top:.35rem">Ficha cliente</button>`
        : '';
    return `<button type="button" class="dash-item nh-bot-wa-card" style="width:100%;margin-bottom:.45rem;text-align:left" data-wa-key="${esc(key)}">
      <div class="dash-item-icon" style="font-size:1.15rem;line-height:1">${em}</div>
      <div class="dash-item-main">
        <div class="dash-item-title">${esc(title)}</div>
        <div class="dash-item-meta" style="${stCls}">${esc(sub)}</div>
        ${preview ? `<div class="text-muted" style="font-size:.72rem;line-height:1.35;margin-top:.2rem">${esc(preview)}</div>` : ''}
        ${fichaBtn}
      </div>
      <div class="dash-item-side"><div class="dash-item-date">${esc(fmtWhen(it.created_at))}</div></div>
    </button>`;
  }

  function opt(selected, value, label) {
    return `<option value="${esc(value)}"${selected === value ? ' selected' : ''}>${esc(label)}</option>`;
  }

  function renderFiltersBar() {
    return `<div class="nh-bot-wa-filters" id="nh-bot-wa-filters-form">
      <label>Periodo
        <select class="adm-control" data-wa-field="period">
          ${opt(_filters.period, 'hoy', 'Hoy')}
          ${opt(_filters.period, 'semana', 'Esta semana')}
          ${opt(_filters.period, '14', 'Últimos 14 días')}
          ${opt(_filters.period, '30', 'Últimos 30 días')}
        </select>
      </label>
      <label>Respuesta
        <select class="adm-control" data-wa-field="respuesta">
          ${opt(_filters.respuesta, 'todos', 'Todas')}
          ${opt(_filters.respuesta, 'respondio', 'Respondió')}
          ${opt(_filters.respuesta, 'sin_respuesta', 'Sin respuesta')}
          ${opt(_filters.respuesta, 'en_cola', 'En cola')}
        </select>
      </label>
      <label>Bot
        <select class="adm-control" data-wa-field="agent">
          ${opt(_filters.agent, 'todos', 'Todos')}
          ${opt(_filters.agent, 'alfredo', 'Alfredo')}
          ${opt(_filters.agent, 'jose', 'José')}
          ${opt(_filters.agent, 'javier', 'Javier')}
        </select>
      </label>
      <label>Contacto
        <select class="adm-control" data-wa-field="cliente_tipo">
          ${opt(_filters.cliente_tipo, 'todos', 'Compradores y particulares')}
          ${opt(_filters.cliente_tipo, 'comprador', 'Solo compradores')}
          ${opt(_filters.cliente_tipo, 'particular', 'Solo particulares')}
        </select>
      </label>
      <label>Motivo
        <select class="adm-control" data-wa-field="categoria">
          ${opt(_filters.categoria, 'todos', 'Todos')}
          ${opt(_filters.categoria, 'piso_comercial', 'Piso compatible')}
          ${opt(_filters.categoria, 'piso_nuevo', 'Piso nuevo')}
          ${opt(_filters.categoria, 'rebaja', 'Rebaja')}
          ${opt(_filters.categoria, 'seguimiento', 'Seguimiento')}
          ${opt(_filters.categoria, 'primer_contacto', 'Primer contacto')}
        </select>
      </label>
      <button type="button" class="adm-btn adm-btn-gold adm-btn-sm nh-bot-wa-filter-apply" id="nh-bot-wa-apply">Aplicar</button>
    </div>`;
  }

  function readFiltersFromDom(root) {
    const form = root.querySelector('#nh-bot-wa-filters-form') || root;
    form.querySelectorAll('[data-wa-field]').forEach((el) => {
      const k = el.dataset.waField;
      if (k) _filters[k] = el.value;
    });
  }

  function bindFilters(root) {
    const apply = () => {
      readFiltersFromDom(root);
      root.dataset.loaded = '';
      loadBotsWaEnvios(true);
    };
    root.querySelector('#nh-bot-wa-apply')?.addEventListener('click', apply);
    root.querySelectorAll('[data-wa-field]').forEach((sel) => {
      sel.addEventListener('change', apply);
    });
  }

  function bindWaPanelDelegation() {
    const host = document.getElementById('bots-panel-wa');
    if (!host || host.dataset.waDelegate === '1') return;
    host.dataset.waDelegate = '1';
  }

  function bindCards(root) {
    root.querySelectorAll('.nh-bot-wa-card').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        if (ev.target.closest('.nh-bot-wa-ficha')) return;
        const it = _waFeedItems[btn.dataset.waKey || ''];
        if (it) openBotWaDetail(it);
      });
    });
    root.querySelectorAll('.nh-bot-wa-ficha').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = b.dataset.fichaId;
        const tipo = b.dataset.fichaTipo;
        if (id && tipo) window.nhOpenCaptadorEntityFicha?.(id, tipo, tipo);
      });
    });
  }

  async function loadBotsWaEnvios(force) {
    const root = document.getElementById('bots-panel-wa');
    if (!root) return;
    if (!force && root.dataset.loaded === '1') return;
    root.innerHTML = '<p class="text-muted">Cargando contactos WhatsApp…</p>';
    try {
      const period = _filters.period || '14';
      const body = {
        limit: 80,
        agent: _filters.agent,
        cliente_tipo: _filters.cliente_tipo,
        categoria: _filters.categoria,
        respuesta: _filters.respuesta,
      };
      if (period === 'hoy' || period === 'semana') body.period = period;
      else body.days = Number(period) || 14;
      const json = await adminPost('admin-bots-wa-timeline', body);
      let items = filterItemsClient(json.items || []);
      if (items.length !== (json.items || []).length) {
        /* refuerzo cliente si API desactualizada */
      }
      _waFeedItems = {};
      items.forEach((it, i) => {
        _waFeedItems[String(it.id || 'i' + i)] = it;
      });
      const ventana =
        period === 'hoy' ? 'hoy' : period === 'semana' ? 'esta semana' : `${period} días`;
      const filtroTxt = [
        _filters.agent !== 'todos' ? _filters.agent : null,
        _filters.cliente_tipo !== 'todos' ? _filters.cliente_tipo : null,
        _filters.categoria !== 'todos' ? _filters.categoria : null,
        _filters.respuesta !== 'todos' ? _filters.respuesta : null,
      ]
        .filter(Boolean)
        .join(' · ');

      if (!items.length) {
        root.innerHTML = `
          ${renderFiltersBar()}
          <p class="text-muted" style="font-size:.82rem;line-height:1.5;margin-top:.5rem">
          <strong>${ventana}</strong>${filtroTxt ? ` · Filtro: ${esc(filtroTxt)}` : ''} — <strong>0</strong> mensajes.
          Prueba otro periodo o «Todos». <strong>Actividad VPS</strong> = registro técnico.</p>`;
        bindFilters(root);
        root.dataset.loaded = '1';
        return;
      }
      root.innerHTML = `
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .5rem;line-height:1.45">
          <strong>${ventana}</strong> · <strong>${items.length}</strong> mensaje(s)${filtroTxt ? ` · Filtro: <em>${esc(filtroTxt)}</em>` : ''}.
          «Respondió» = inbound VPS tras el envío.
        </p>
        ${renderFiltersBar()}
        <div class="nh-bot-wa-feed" id="nh-bot-wa-feed">${items.map((it, i) => renderWaCard(it, i)).join('')}</div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" style="margin-top:.5rem" id="nh-bot-wa-refresh">↻ Actualizar</button>`;
      bindFilters(root);
      bindCards(root);
      root.querySelector('#nh-bot-wa-refresh')?.addEventListener('click', () => {
        root.dataset.loaded = '';
        loadBotsWaEnvios(true);
      });
      root.dataset.loaded = '1';
      tryMarkWaToasts(items);
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.82rem">${esc(e.message)}</p>`;
    }
  }
  window.loadBotsWaEnvios = loadBotsWaEnvios;

  function tryMarkWaToasts(items) {
    if (!items?.length || !window.nhToast) return;
    const latest = items[0];
    if (!latest || latest.status === 'pending') return;
    const id = latest.id;
    let seen = {};
    try {
      seen = JSON.parse(sessionStorage.getItem(SEEN_KEY) || '{}');
    } catch (_) {}
    if (seen[id]) return;
    seen[id] = Date.now();
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch (_) {}
    const app = document.getElementById('admin-app');
    if (!app?.classList.contains('visible')) return;
    const agentName = AGENT_LABEL[latest.agent] || 'Bot';
    const nombre = latest.nombre || 'contacto';
    const ref = latest.inmueble_ref || '';
    window.nhToast(`📱 ${agentName} → ${nombre}${ref ? ' · ' + ref : ''}`, 'info', 6000);
  }

  let pollTimer = null;
  function startBotWaLivePoll() {
    if (pollTimer) return;
    pollTimer = setInterval(async () => {
      const app = document.getElementById('admin-app');
      if (!app?.classList.contains('visible')) return;
      try {
        const json = await adminPost('admin-bots-wa-timeline', { days: 2, limit: 5 });
        tryMarkWaToasts(json.items);
      } catch (_) {}
    }, POLL_MS);
  }

  function patchBotsSection() {
    const orig = window.switchBotsTab;
    if (orig && !orig.__waLive) {
      window.switchBotsTab = function (tab) {
        orig(tab);
        if (tab === 'wa') loadBotsWaEnvios(true);
      };
      window.switchBotsTab.__waLive = true;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectWaModal();
    patchBotsSection();
    startBotWaLivePoll();
  });
  if (document.readyState !== 'loading') {
    injectWaModal();
    patchBotsSection();
    startBotWaLivePoll();
  }
})();