/**
 * Bots → Envíos WA: timeline legible + avisos suaves en el panel (sin depender de Telegram).
 */
(function () {
  const POLL_MS = 90000;
  const SEEN_KEY = 'nh_bot_wa_toast_seen';
  const AGENT_EMOJI = { alfredo: '🤖', jose: '⚡', javier: '📞', sistema: '⚙️ };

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
          <h3 id="nh-bot-wa-detail-title">WhatsApp bot</h3>
          <button type="button" class="dash-modal-close" onclick="nhCloseBotWaDetail()" aria-label="Cerrar">✕</button>
        </div>
        <div class="dash-modal-body" id="nh-bot-wa-detail-body"></div>
        <div class="dash-modal-foot">
          <button type="button" class="adm-btn adm-btn-ghost" onclick="nhCloseBotWaDetail()">Cerrar</button>
          <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" id="nh-bot-wa-detail-ficha" style="display:none">Abrir ficha comprador</button>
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
    document.getElementById('nh-bot-wa-detail-title').textContent =
      `${em} ${item.agent === 'alfredo' ? 'Alfredo' : item.agent} · ${statusLabel(item.status)}`;
    const bloques = [
      item.nombre ? `<strong>${esc(item.nombre)}</strong>` : '',
      item.inmueble_ref ? `Piso <strong>${esc(item.inmueble_ref)}</strong>${item.ubicacion ? ' · ' + esc(item.ubicacion) : ''}` : '',
      item.precio != null ? fmtEuro(item.precio) : '',
      item.motivo ? `Motivo: ${esc(item.motivo)}` : '',
      item.label ? `Cruce: ${esc(item.label)}${item.score ? ' (' + item.score + ')' : ''}` : '',
      fmtWhen(item.created_at),
    ]
      .filter(Boolean)
      .join('<br>');
    body.innerHTML = `
      <p style="font-size:.82rem;line-height:1.55;margin:0 0 .75rem">${bloques}</p>
      ${item.texto ? `<pre style="white-space:pre-wrap;font-size:.75rem;line-height:1.45;padding:.75rem;border-radius:8px;background:var(--surface2);border:1px solid var(--border);max-height:280px;overflow:auto;margin:0">${esc(item.texto)}</pre>` : '<p class="text-muted" style="font-size:.78rem">Sin texto guardado (lote pendiente o envío manual).</p>'}`;
    if (fichaBtn) {
      if (item.comprador_id) {
        fichaBtn.style.display = '';
        fichaBtn.onclick = () => {
          nhCloseBotWaDetail();
          window.nhOpenCaptadorEntityFicha?.(item.comprador_id, 'comprador', 'comprador');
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

  function renderWaCard(it, idx) {
    const key = String(it.id || 'i' + idx);
    const em = AGENT_EMOJI[it.agent] || '•';
    const st = it.source === 'enviado' ? 'enviado' : it.status;
    const stCls =
      st === 'done' || st === 'enviado' ? 'color:#22c55e' : st === 'failed' ? 'color:#f97316' : 'color:var(--muted)';
    const title = [it.nombre || 'Comprador', it.inmueble_ref ? '→ ' + it.inmueble_ref : ''].filter(Boolean).join(' ');
    const sub = [
      statusLabel(st),
      it.precio != null ? fmtEuro(it.precio) : '',
      it.motivo,
      it.texto ? 'Tiene mensaje' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return `<button type="button" class="dash-item nh-bot-wa-card" style="width:100%;margin-bottom:.45rem;text-align:left" data-wa-key="${esc(key)}">
      <div class="dash-item-icon" style="font-size:1.15rem;line-height:1">${em}</div>
      <div class="dash-item-main">
        <div class="dash-item-title">${esc(title)}</div>
        <div class="dash-item-meta" style="${stCls}">${esc(sub)}</div>
      </div>
      <div class="dash-item-side"><div class="dash-item-date">${esc(fmtWhen(it.created_at))}</div></div>
    </button>`;
  }

  async function loadBotsWaEnvios(force) {
    const root = document.getElementById('bots-panel-wa');
    if (!root) return;
    if (!force && root.dataset.loaded === '1') return;
    root.innerHTML = '<p class="text-muted">Cargando envíos…</p>';
    try {
      const json = await adminPost('admin-bots-wa-timeline', { days: 7, limit: 60 });
      const items = json.items || [];
      _waFeedItems = {};
      items.forEach((it, i) => {
        _waFeedItems[String(it.id || 'i' + i)] = it;
      });
      if (!items.length) {
        root.innerHTML =
          '<p class="text-muted" style="font-size:.82rem;line-height:1.5">Aún no hay envíos registrados. Cuando encoles desde un inmueble, aquí verás comprador, piso y mensaje (si el VPS lo guardó en el evento).</p>';
        root.dataset.loaded = '1';
        return;
      }
      root.innerHTML = `
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .65rem;line-height:1.45">
          Últimos 7 días · <strong>${items.length}</strong> acciones.
          <strong>En cola</strong> = aún no salió del teléfono.
          <strong>Registrado en panel</strong> = aviso guardado tras envío.
        </p>
        <div class="nh-bot-wa-feed" id="nh-bot-wa-feed">${items.map((it, i) => renderWaCard(it, i)).join('')}</div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" style="margin-top:.5rem" id="nh-bot-wa-refresh">↻ Actualizar</button>`;
      root.querySelector('#nh-bot-wa-refresh')?.addEventListener('click', () => {
        root.dataset.loaded = '';
        loadBotsWaEnvios(true);
      });
      root.querySelectorAll('.nh-bot-wa-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const it = _waFeedItems[btn.dataset.waKey || ''];
          if (it) openBotWaDetail(it);
        });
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
    const nombre = latest.nombre || 'comprador';
    const ref = latest.inmueble_ref || 'piso';
    window.nhToast(
      `🤖 Alfredo · WhatsApp a ${nombre} · ${ref}`,
      'info',
      6000,
    );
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