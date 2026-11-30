/**
 * Visitas ↔ Google Calendar — UI mínima (evita tocar el HTML gigante del panel).
 * Flujo: GOOGLE_CLIENT_SECRET en Vercel (o guardar aquí) → «Conectar con Google» → sync.
 * Alternativa: GOOGLE_SERVICE_ACCOUNT_JSON en Vercel + calendario compartido.
 */
(function () {
  function esc(s) {
    return typeof window.dashEsc === 'function' ? window.dashEsc(s) : String(s || '');
  }

  function showGcalConfigBox(show) {
    const box = document.getElementById('gcal-config-box');
    if (box) box.style.display = show ? 'block' : 'none';
  }

  function renderVisitasSyncBanner(sync) {
    const el = document.getElementById('visitas-sync-banner');
    if (!el) return;
    if (!sync) {
      el.style.display = 'none';
      showGcalConfigBox(false);
      return;
    }
    el.style.display = 'block';
    const showBox = !!sync.error || !sync.configured || sync.needsConnect;
    showGcalConfigBox(showBox);

    if (sync.error) {
      el.className = 'adm-alarm-banner';
      const miss =
        sync.missing && sync.missing.length ? ' (' + sync.missing.join(', ') + ')' : '';
      let hint =
        ' Guía corta: docs/VISITAS-CALENDARIO-SIMPLE.md · Pasos: secret en Vercel o abajo → Conectar con Google → Sincronizar.';
      if (sync.needsConnect) {
        hint = ' Pulsa «Conectar con Google» (cuenta admin.nuevahabitat@gmail.com) y vuelve a sincronizar.';
      }
      el.innerHTML =
        '<strong>Calendario Google</strong> — ' + esc(sync.error + miss) + esc(hint);
      return;
    }

    if (!sync.configured) {
      el.className = 'adm-alarm-banner';
      el.innerHTML =
        '<strong>Calendario Google</strong> — Sin credenciales en el servidor. Configura secret + Conectar, o cuenta de servicio en Vercel.';
      return;
    }

    const parts = [
      `Ventana: ${sync.daysBack} días atrás · ${sync.daysAhead} adelante`,
      `${sync.eventsFromGoogle || 0} eventos leídos`,
      `${sync.insertedFromGoogle || 0} nuevas en panel`,
      `${sync.exportedToGoogle || 0} enviadas al calendario`,
    ];
    if (sync.pendingExport > 0) parts.push(`${sync.pendingExport} pendientes (vuelve a sincronizar)`);
    el.className = 'adm-card';
    el.style.cssText =
      'display:block;margin-bottom:.75rem;padding:.65rem .85rem;font-size:.78rem;line-height:1.5;background:var(--adm-surface-2,#f6f4ef)';
    el.innerHTML = '<strong>Sincronización</strong> — ' + esc(parts.join(' · '));
  }

  async function saveGcalClientSecretOnly() {
    const msg = document.getElementById('gcal-config-msg');
    const clientSecret = document.getElementById('gcal-client-secret-only')?.value?.trim();
    if (!clientSecret) {
      window.nhToast('Pega el Client secret (GOCSPX…) de Google Cloud', 'error');
      return;
    }
    if (msg) msg.textContent = 'Guardando…';
    try {
      const {
        data: { session },
      } = await window.nhSupabase.auth.getSession();
      if (!session?.access_token) throw new Error('Sesión no disponible');
      const res = await fetch('/api/notify?__action=admin-google-calendar-save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ clientSecret }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || `Error ${res.status}`);
      if (msg) {
        msg.textContent = json.message || 'Guardado. Pulsa «Conectar con Google».';
      }
      window.nhToast(json.message || 'Secret guardado. Conecta con Google.', 'success');
    } catch (e) {
      if (msg) msg.textContent = e.message;
      window.nhToast(e.message, 'error');
    }
  }

  function initGcalOAuthReturn() {
    try {
      const params = new URLSearchParams(window.location.search);
      const ok = params.get('gcal_ok');
      const err = params.get('gcal_error');
      if (!ok && !err) return;
      const hash = window.location.hash || '';
      if (!hash.includes('visitas') && hash !== '#visitas') {
        window.location.hash = 'visitas';
      }
      if (ok) {
        window.nhToast('Google Calendar conectado', 'success');
        if (typeof window.loadVisitas === 'function') window.loadVisitas(true);
      } else if (err) {
        window.nhToast(decodeURIComponent(err), 'error');
        showGcalConfigBox(true);
      }
      params.delete('gcal_ok');
      params.delete('gcal_error');
      const q = params.toString();
      const next = window.location.pathname + (q ? '?' + q : '') + (hash || '#visitas');
      window.history.replaceState({}, '', next);
    } catch (e) {
      console.warn('gcal oauth return', e);
    }
  }

  window.showGcalConfigBox = showGcalConfigBox;
  window.nhRenderVisitasSyncBanner = renderVisitasSyncBanner;
  window.saveGcalClientSecretOnly = saveGcalClientSecretOnly;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGcalOAuthReturn);
  } else {
    initGcalOAuthReturn();
  }
})();