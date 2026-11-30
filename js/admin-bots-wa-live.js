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

  function renderFiltersBar() {
    const agents = [
      ['todos', 'Todos'],
      ['alfredo', 'Alfredo'],
      ['jose', 'José'],
      ['javier', 'Javier'],
    ];
    const clientes = [
      ['todos', 'Compradores y particulares'],
      ['comprador', 'Solo compradores'],
      ['particular', 'Solo particulares'],
    ];
    const cats = [
      ['todos', 'Todos los tipos'],
      ['piso_comercial', 'Piso compatible'],
      ['piso_nuevo', 'Piso nuevo'],
      ['rebaja', 'Rebaja'],
      ['seguimiento', 'Seguimientos'],
      ['primer_contacto', 'Primer contacto'],
    ];
    const chip = (group, val, label) => {
      const on = _filters[group] === val;
      return `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm nh-bot-wa-filter${on ? ' active' : ''}" data-wa-filter="${group}" data-wa-val="${esc(val)}" style="margin:.15rem .2rem .15rem 0">${esc(label)}</button>`;
    };
    const periods = [
      ['hoy', 'Hoy'],
      ['semana', 'Esta semana'],
      ['14', '14 días'],
      ['30', '30 días'],
    ];
    const respuestas = [
      ['todos', 'Respuesta: todas'],
      ['respondio', 'Respondió'],
      ['sin_respuesta', 'Sin respuesta'],
      ['en_cola', 'En cola'],
    ];
    return `<div class="nh-bot-wa-filters" style="margin-bottom:.75rem;line-height:1.8">
      <div style="font-size:.72rem;color:var(--muted);margin-bottom:.15rem">Periodo</div>
      ${periods.map(([v, l]) => chip('period', v, l)).join('')}
      <div style="font-size:.72rem;color:var(--muted);margin:.45rem 0 .15rem">Respuesta</div>
      ${respuestas.map(([v, l]) => chip('respuesta', v, l)).join('')}
      <div style="font-size:.72rem;color:var(--muted);margin:.45rem 0 .15rem">Bot</div>
      ${agents.map(([v, l]) => chip('agent', v, l)).join('')}
      <div style="font-size:.72rem;color:var(--muted);margin:.45rem 0 .15rem">Contacto</div>
      ${clientes.map(([v, l]) => chip('cliente_tipo', v, l)).join('')}
      <div style="font-size:.72rem;color:var(--muted);margin:.45rem 0 .15rem">Motivo</div>
      ${cats.map(([v, l]) => chip('categoria', v, l)).join('')}
    </div>`;
  }

  function bindFilters(root) {
    root.querySelectorAll('.nh-bot-wa-filter').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.waFilter;
        const v = btn.dataset.waVal;
        if (g && v) _filters[g] = v;
        root.dataset.loaded = '';
        loadBotsWaEnvios(true);
      });
    });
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
      const items = json.items || [];
      _waFeedItems = {};
      items.forEach((it, i) => {
        _waFeedItems[String(it.id || 'i' + i)] = it;
      });
      if (!items.length) {
        root.innerHTML = `
          ${renderFiltersBar()}
          <p class="text-muted" style="font-size:.82rem;line-height:1.5">No hay mensajes con estos filtros.
          <strong>Actividad VPS</strong> muestra el registro técnico (JSON); aquí el texto del WhatsApp cuando el sistema lo guarda.</p>`;
        bindFilters(root);
        root.dataset.loaded = '1';
        return;
      }
      root.innerHTML = `
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .5rem;line-height:1.45">
          Ventana: <strong>${
            period === 'hoy' ? 'hoy' : period === 'semana' ? 'esta semana' : period + ' días'
          }</strong> · <strong>${items.length}</strong> mensajes.
          «Respondió» = evento inbound del VPS tras el envío ([inbound] / respuesta propietario).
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