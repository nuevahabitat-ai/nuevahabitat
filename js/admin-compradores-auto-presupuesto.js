/**
 * Compradores: relleno silencioso de precio compraventa desde anuncios Idealista.
 */
(function () {
  const KEY = 'nh_auto_presupuesto_ts';
  const TOAST_ONCE_KEY = 'nh_auto_presupuesto_toast_ok';
  const MIN_INTERVAL_MS = 90 * 1000;
  const MIN_INTERVAL_FORCE_MS = 6 * 60 * 60 * 1000;
  let inflight = false;

  function shouldShowAutoToast(n) {
    if (!n || n < 1) return false;
    try {
      if (sessionStorage.getItem(TOAST_ONCE_KEY) === '1') return false;
      sessionStorage.setItem(TOAST_ONCE_KEY, '1');
    } catch (_) {
      /* sin sessionStorage: mostrar una vez en memoria */
    }
    return true;
  }

  function needsSyncAnuncio(c) {
    if (!c || c.activo === false) return false;
  const sinRango =
      c.presupuesto_max == null ||
      Number(c.presupuesto_max) < 40000 ||
      c.presupuesto_min == null ||
      Number(c.presupuesto_min) < 40000;
    if (!sinRango) return false;
    const n = String(c.notas || '');
    return /idealista/i.test(n) || /\d{1,3}(?:\.\d{3})+\s*€/.test(n);
  }

  async function nhAutoPresupuestoCompradoresOnLoad(compData, opts) {
    if (inflight) return;
    const force = opts?.force === true;
    const silent = opts?.silent === true;
    const list = compData || window._compData || [];
    if (!list.length || !list.some(needsSyncAnuncio)) return;
    const last = parseInt(sessionStorage.getItem(KEY) || '0', 10);
    const minGap = force ? MIN_INTERVAL_FORCE_MS : MIN_INTERVAL_MS;
    if (Date.now() - last < minGap) return;
    if (!window.nhSupabase) return;
    const {
      data: { session },
    } = await window.nhSupabase.auth.getSession();
    if (!session?.access_token) return;

    inflight = true;
    try {
      const res = await fetch('/api/notify?__action=admin-auto-presupuesto-compradores', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.access_token,
        },
        body: JSON.stringify({ maxScrape: 120, limit: 500, forceAll: false }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      const n = json.actualizados ?? json.porIdealistaId?.actualizados ?? 0;
      if (n > 0) {
        if (!silent && shouldShowAutoToast(n)) {
          nhToast?.(
            `Ficha compraventa y criterios actualizados en ${n} comprador(es) desde el anuncio.`,
            'success',
            6000,
          );
        }
        if (typeof loadCompradores === 'function') {
          try {
            window._nhSkipAutoPresupuestoOnce = true;
          } catch (_) {}
          loadCompradores(false);
        }
      }
    } catch (_) {
      /* silencioso */
    } finally {
      inflight = false;
    }
  }

  window.nhAutoPresupuestoCompradoresOnLoad = nhAutoPresupuestoCompradoresOnLoad;
})();