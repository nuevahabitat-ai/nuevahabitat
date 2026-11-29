/**
 * Bots → resumen autopilot + fichas comprador rotas.
 */
(function () {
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
    if (!res.ok || json.ok === false) throw new Error(json.error || action);
    return json;
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
  }

  async function loadFichasRotas(host) {
    if (!host) return;
    host.innerHTML = '<p class="text-muted" style="font-size:.78rem">Escaneando compradores…</p>';
    try {
      const json = await adminPost('admin-compradores-fichas-rotas', { limit: 400 });
      const rows = json.rows || [];
      if (!rows.length) {
        host.innerHTML =
          '<p class="text-muted" style="font-size:.78rem">✓ Ninguna ficha activa con zona basura o perfil muy incompleto (muestra 400).</p>';
        return;
      }
      host.innerHTML = `
        <p class="text-muted" style="font-size:.76rem;margin:0 0 .5rem">${json.count} ficha(s) con avisos · ${json.scanned} escaneadas</p>
        <div class="nh-est-table-wrap" style="max-height:220px;overflow:auto">
          <table class="adm-table" style="font-size:.76rem">
            <thead><tr><th>Cliente</th><th>Zona</th><th>Problemas</th><th></th></tr></thead>
            <tbody>
              ${rows
                .map(
                  (r) => `<tr>
                    <td>${esc(r.nombre || '—')}</td>
                    <td>${esc((r.zona_buscada || '—').slice(0, 48))}</td>
                    <td>${esc((r.issues || []).join(', '))}</td>
                    <td><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="window.dashOpenCompCard?.('${esc(r.id)}')">Ficha</button></td>
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <p class="text-muted" style="font-size:.7rem;margin:.5rem 0 0">El VPS debe llamar <code>/api/cron-nh-autopilot</code> — ver docs/CRON-NH-AUTOPILOT.md</p>`;
    } catch (e) {
      host.innerHTML = `<p style="color:var(--orange);font-size:.8rem">${esc(e.message)}</p>`;
    }
  }

  window.nhLoadBotsFichasRotas = loadFichasRotas;
})();