/**
 * VPS Captador — salud, último evento por ficha (captador_eventos).
 */
(function () {
  const AGENT_EMOJI = { jose: '⚡', javier: '📞', alfredo: '🤖', sistema: '⚙' };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
  }

  function fmtAgo(min) {
    if (min == null || Number.isNaN(min)) return '—';
    if (min < 1) return 'ahora';
    if (min < 60) return `hace ${min} min`;
    if (min < 1440) return `hace ${Math.round(min / 60)} h`;
    return `hace ${Math.round(min / 1440)} d`;
  }

  async function captadorAdminPost(action, body) {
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

  function eventLineHtml(ev) {
    if (!ev) {
      return '<span class="text-muted">Sin eventos VPS enlazados a esta ficha (<code>entity_id</code>).</span>';
    }
    const em = AGENT_EMOJI[ev.agent] || '•';
    const det =
      ev.payload && Object.keys(ev.payload).length
        ? ` · ${esc(JSON.stringify(ev.payload).slice(0, 64))}`
        : '';
    return `<span style="color:var(--gold)">${em} ${esc(ev.agent)}</span> · <code>${esc(ev.tipo)}</code>${ev.channel ? ` · ${esc(ev.channel)}` : ''} · ${esc(new Date(ev.created_at).toLocaleString('es-ES'))}${det}`;
  }

  window.nhLoadEntityVpsEvent = async function (entityType, entityId, containerId) {
    const el = containerId ? document.getElementById(containerId) : null;
    if (!el || !entityId) return null;
    el.innerHTML = '<span class="text-muted" style="font-size:.72rem">Consultando VPS…</span>';
    try {
      const json = await captadorAdminPost('admin-captador-entity-last', {
        entity_id: entityId,
        entity_type: entityType,
      });
      const ev = json.event;
      el.innerHTML = `<div class="nh-vps-last-event" style="font-size:.72rem;line-height:1.45;padding:.5rem .65rem;border-radius:6px;border:1px solid rgba(34,197,94,.25);background:rgba(34,197,94,.06);margin-bottom:.65rem">
        <strong style="font-size:.68rem;letter-spacing:.04em;text-transform:uppercase;color:#22c55e">Última acción VPS</strong><br/>
        ${eventLineHtml(ev)}
      </div>`;
      if (ev?.agent && typeof window.nhBotBadgeHtml === 'function') {
        window._nhVpsAgentByEntity = window._nhVpsAgentByEntity || {};
        window._nhVpsAgentByEntity[`${entityType}:${entityId}`] = ev.agent;
      }
      return ev;
    } catch (e) {
      el.innerHTML = `<p class="text-muted" style="font-size:.72rem">${esc(e.message)}</p>`;
      return null;
    }
  };

  function healthCard(agent, label, data, count24, count7) {
    const fresh = data;
    const statusColor = !fresh ? 'var(--muted)' : fresh.minutesAgo > 2880 ? '#f97316' : fresh.minutesAgo > 720 ? '#eab308' : '#22c55e';
    return `<div class="dash-bot-stat" style="border-color:color-mix(in srgb, ${statusColor} 35%, var(--border))">
      <strong>${AGENT_EMOJI[agent] || '•'} ${esc(label)}</strong>
      <div class="dash-bot-stat-num" style="font-size:1rem;color:${statusColor}">${fresh ? fmtAgo(fresh.minutesAgo) : '—'}</div>
      <span>${fresh ? `<code>${esc(fresh.tipo)}</code>` : 'Sin eventos en 7d'}<br/>24h: <strong>${count24 ?? 0}</strong> · 7d: <strong>${count7 ?? 0}</strong></span>
    </div>`;
  }

  window.nhRenderCaptadorHealth = async function (rootId) {
    const root = document.getElementById(rootId || 'bots-panel-integracion');
    if (!root) return;
    root.innerHTML = '<p class="text-muted">Comprobando salud VPS…</p>';
    try {
      const json = await captadorAdminPost('admin-captador-health', { days: 7 });
      const h = json.health || {};
      const alerts = (h.alerts || [])
        .map((a) => {
          const col = a.level === 'warn' ? 'var(--orange)' : 'var(--muted)';
          return `<li style="color:${col}">${esc(a.message)}</li>`;
        })
        .join('');
      const global = h.lastGlobal
        ? `Último evento global: <strong>${esc(h.lastGlobal.agent)}</strong> · <code>${esc(h.lastGlobal.tipo)}</code> · ${fmtAgo(h.lastGlobal.minutesAgo)}`
        : 'Aún sin eventos en ventana de 7 días';
      root.innerHTML = `
        <p class="text-muted" style="font-size:.78rem;margin:0 0 .75rem">${esc(global)} · muestra ${json.sampleSize ?? 0} filas</p>
        <div class="dash-bots-stats">${healthCard('jose', 'José', h.lastByAgent?.jose, h.events24h?.jose, h.events7d?.jose)}
        ${healthCard('javier', 'Javier', h.lastByAgent?.javier, h.events24h?.javier, h.events7d?.javier)}
        ${healthCard('alfredo', 'Alfredo', h.lastByAgent?.alfredo, h.events24h?.alfredo, h.events7d?.alfredo)}</div>
        ${alerts ? `<ul style="font-size:.76rem;margin:.75rem 0;padding-left:1.1rem">${alerts}</ul>` : ''}
        <details style="margin-top:1rem;font-size:.78rem">
          <summary style="cursor:pointer;color:var(--gold)">Instrucciones cableado (curl, tipos, cron)</summary>
          <p class="text-muted" style="margin:.5rem 0">POST <code>/api/captador-events</code> · migración <code>076</code> · doc <code>docs/CAPTADOR-EVENTOS-API.md</code></p>
          <p class="text-muted">Retención recomendada: purgar eventos &gt;90 días. Payloads pueden llevar PII — solo equipo admin.</p>
        </details>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" style="margin-top:.5rem" id="bots-health-refresh">↻ Actualizar</button>`;
      root.querySelector('#bots-health-refresh')?.addEventListener('click', () => nhRenderCaptadorHealth(rootId));
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.82rem">${esc(e.message)}</p>`;
    }
  };

  /** Preferir agente VPS si hay entity_id en eventos (futuro batch). */
  window.nhCompradorAgentForDisplay = function (c) {
    const key = c?.id ? `comprador:${c.id}` : '';
    const fromVps = key && window._nhVpsAgentByEntity?.[key];
    if (fromVps && typeof window.nhBotBadgeHtml === 'function') return window.nhBotBadgeHtml(fromVps, { mini: true });
    return typeof compradorBotAgent === 'function' && typeof nhBotBadgeHtml === 'function'
      ? nhBotBadgeHtml(compradorBotAgent(c), { mini: true })
      : '';
  };
})();