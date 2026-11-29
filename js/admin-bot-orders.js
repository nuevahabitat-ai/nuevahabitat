/**
 * Órdenes directas panel → M3 (captador_eventos).
 */
(function () {
  async function post(action, body) {
    const {
      data: { session },
    } = await window.nhSupabase.auth.getSession();
    if (!session?.access_token) throw new Error('Sesión no válida');
    const res = await fetch(`/api/notify?__action=${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body || {}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) throw new Error(json.error || 'Error');
    return json;
  }

  window.nhBotOrder = async function (intent, opts) {
    const labels = {
      sanear_compradores: 'Alfredo sanea alarmas compradores',
      sanear_particulares: 'José sanea alarmas particulares',
      sanear_todo: 'Bots sanean compradores + particulares',
    };
    if (!confirm(`¿Enviar orden a M3/VPS?\n\n${labels[intent] || intent}\n\nLos bots ejecutan WA/seguimientos y actualizan fichas.`)) return;
    nhToast?.('Encolando orden…', 'info', 4000);
    try {
      const json = await post('admin-bot-panel-order', {
        intent,
        dispatch: true,
        autoExecute: true,
        limit: opts?.limit ?? 10,
        alarmDays: typeof getCompAlarmDays === 'function' ? getCompAlarmDays() : 14,
        partAlarmDays: typeof getPartAlarmDays === 'function' ? getPartAlarmDays() : 14,
        agent: opts?.agent,
      });
      nhToast?.(
        `Orden encolada: ${json.count || 0} fichas · revisa Bots → Actividad (${json.dispatched?.inserted ? 'ok' : 'evento'})`,
        'success',
        9000,
      );
      if (json.message && intent === 'sanear_compradores') {
        if (typeof showAlfredoDigestModal === 'function') showAlfredoDigestModal({ message: json.message, count: json.count });
      }
    } catch (e) {
      nhToast?.(e.message, 'error');
    }
  };

  function renderOrdersCard(root) {
    if (!root || root.querySelector('#bot-orders-card')) return;
    const html = `
      <div id="bot-orders-card" class="nh-est-card" style="margin-top:1rem;border-color:rgba(184,147,106,.35)">
        <h4>Órdenes directas → bots (M3 ejecuta)</h4>
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .65rem">El panel encola; Contabo manda WA/Telegram y actualiza alarmas.</p>
        <div style="display:flex;flex-wrap:wrap;gap:.4rem">
          <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" onclick="nhBotOrder('sanear_compradores')">🤖 Alfredo · alarmas compradores</button>
          <button type="button" class="adm-btn adm-btn-green adm-btn-sm" onclick="nhBotOrder('sanear_particulares',{agent:'jose'})">⚡ José · alarmas particulares</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="nhBotOrder('sanear_particulares',{agent:'javier'})">📞 Javier · particulares</button>
          <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" onclick="nhBotOrder('sanear_todo',{limit:8})">▶ Sanear todo</button>
        </div>
      </div>`;
    root.insertAdjacentHTML('beforeend', html);
  }

  const _orig = window.nhLoadBotEstadisticas;
  window.nhLoadBotEstadisticas = async function (...args) {
    if (_orig) await _orig.apply(this, args);
    setTimeout(() => renderOrdersCard(document.getElementById('bots-panel-estadisticas')), 50);
  };
  const _orig2 = window.loadBotsSection;
  window.loadBotsSection = function () {
    if (_orig2) _orig2.apply(this, arguments);
    setTimeout(() => renderOrdersCard(document.getElementById('bots-panel-metricas')), 300);
  };
})();