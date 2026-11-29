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

  async function loadExcepciones(host) {
    if (!host) return;
    host.innerHTML = '<p class="text-muted" style="font-size:.78rem">Cargando excepciones y cola…</p>';
    try {
      const json = await adminPost('admin-bots-excepciones', { days: 5, pendingLimit: 12 });
      const exc = json.excepciones || [];
      const pend = json.pending || [];
      const excHtml = exc.length
        ? exc
            .map((e) => {
              const p = e.payload || {};
              const kind = p.kind || p.code || e.tipo;
              const msg = p.count != null ? `${kind}: ${p.count}` : kind;
              const t = e.created_at ? new Date(e.created_at).toLocaleString('es-ES') : '';
              return `<li style="margin:.35rem 0"><strong>${esc(msg)}</strong> <span class="text-muted">${esc(t)}</span></li>`;
            })
            .join('')
        : '<li class="text-muted">Sin excepciones recientes</li>';
      const pendHtml = pend.length
        ? pend
            .map(
              (e) =>
                `<li style="margin:.35rem 0">[${e.prioridad ?? '—'}] ${esc(e.tipo)} · ${esc(e.agent)} · ${esc(
                  (e.payload?.motivo || e.payload?.intent || '').slice(0, 40),
                )}</li>`,
            )
            .join('')
        : '<li class="text-muted">Cola vacía o migración 077</li>';
      host.innerHTML = `
        <div class="grid-2" style="gap:1rem;grid-template-columns:1fr 1fr">
          <div><h5 style="font-size:.78rem;margin:0 0 .4rem">Excepciones (5 días)</h5><ul style="margin:0;padding-left:1.1rem;font-size:.76rem">${excHtml}</ul></div>
          <div><h5 style="font-size:.78rem;margin:0 0 .4rem">Pendientes VPS</h5><ul style="margin:0;padding-left:1.1rem;font-size:.76rem">${pendHtml}</ul></div>
        </div>`;
    } catch (e) {
      host.innerHTML = `<p style="color:var(--orange);font-size:.8rem">${esc(e.message)}</p>`;
    }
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
        <p style="margin:.6rem 0 0;display:flex;gap:.5rem;flex-wrap:wrap">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="bots-repair-fichas">Reparar lote (auto)</button>
        </p>
        <p class="text-muted" style="font-size:.7rem;margin:.5rem 0 0">Autopilot VPS repara solo cada 30 min. Manual: reparar lote.</p>`;
      host.querySelector('#bots-repair-fichas')?.addEventListener('click', async () => {
        nhToast?.('Reparando zonas + inferencia…', 'info', 6000);
        try {
          const r = await adminPost('admin-compradores-fichas-repair', { maxRepair: 25 });
          nhToast?.(`Reparadas ${r.repaired}/${r.attempted}`, 'success', 9000);
          loadFichasRotas(host);
        } catch (e) {
          nhToast?.(e.message, 'error');
        }
      });
    } catch (e) {
      host.innerHTML = `<p style="color:var(--orange);font-size:.8rem">${esc(e.message)}</p>`;
    }
  }

  window.nhLoadBotsFichasRotas = loadFichasRotas;
  window.nhLoadBotsExcepciones = loadExcepciones;
})();