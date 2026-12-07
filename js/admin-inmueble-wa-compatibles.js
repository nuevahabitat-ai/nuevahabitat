/**
 * Encolar WA Alfredo — pisos nuevos o rebaja (cruce estricto Excelente).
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
    if (!res.ok || json.ok === false) throw new Error(json.error || json.message || 'Error API');
    return json;
  }

  window.nhEncolarWaNuevoInmueble = async function (inmuebleId, opts) {
    const id = inmuebleId || opts?.id;
    if (!id) {
      nhToast?.('Falta id de inmueble', 'info');
      return null;
    }
    const ref = opts?.ref || '';
    const auto = opts?.auto === true;
    if (
      !auto &&
      !confirm(
        `¿Encolar WhatsApp comercial a compradores con cruce **Excelente** (≥85, criterios estrictos)?\n\n` +
          `Solo quien no haya recibido ya aviso de este piso. Alfredo en VPS procesa el lote.\n\n` +
          (ref ? `Ref: ${ref}\n` : ''),
      )
    )
      return null;
    nhToast?.('Calculando cruces estrictos…', 'info', 5000);
    try {
      const json = await adminPost('admin-nuevo-inmueble-wa-auto', {
        inmuebleId: id,
        dispatch: true,
        strict: true,
        minScore: 85,
        agent: 'alfredo',
      });
      const n = json.count || 0;
      if (!n) {
        nhToast?.(
          auto
            ? `Inmueble en cartera. Ningún compatible Excelente sin WA previo.`
            : 'Ningún comprador Excelente sin WA previo para este piso.',
          'info',
          auto ? 8000 : 9000,
        );
        return json;
      }
      const extra = json.count_before_cap > n ? ` (top ${n} de ${json.count_before_cap})` : '';
      const requeued = json.dispatch?.requeued || json.dispatch?.action === 'requeued';
      nhToast?.(
        requeued
          ? `Cola reactivada: ${n} WA(s)${extra} · batch ${json.dispatch?.batch_id || '—'}. Alfredo en VPS en 1–2 min.`
          : auto
            ? `Alfredo encolado: ${n} WA(s) con enlace${extra} · batch ${json.dispatch?.batch_id || '—'}.`
            : `Encolados ${n} WA(s)${extra} · batch ${json.dispatch?.batch_id || '—'}. Alfredo en VPS (Bots → Actividad).`,
        'success',
        11000,
      );
      return json;
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
      return null;
    }
  };

  window.nhOfferWaAfterPublish = async function (inmueble) {
    if (!inmueble?.id) return;
    await ensureCompData?.();
    const n = typeof getMatchesForInmueble === 'function' ? getMatchesForInmueble(inmueble).length : 0;
    if (n === 0) return;
    const ref = inmueble.ref || 'nuevo inmueble';
    if (
      !confirm(
        `${n} comprador(es) encajan en panel con ${ref}.\n\n¿Encolar Alfredo (WA + enlace del piso) solo para cruces **Excelente** sin aviso previo?`,
      )
    )
      return;
    await nhEncolarWaNuevoInmueble(inmueble.id, { ref: inmueble.ref });
  };

  /** Tras alta o pasar a Disponible: auto-encolar si config activa. */
  window.nhMaybeAutoEncolarOnPublish = async function (inmueble) {
    if (!inmueble?.id) return;
    const estado = inmueble.estado || 'disponible';
    if (estado !== 'disponible') return;
    if (inmueble.cartera_privada) return;
    const cfg = typeof getPanelAlarmConfig === 'function' ? getPanelAlarmConfig() : {};
    if (cfg.autoPublishWaAlfredo === false) {
      return nhOfferWaAfterPublish(inmueble);
    }
    nhToast?.('Buscando compradores Excelente para este inmueble…', 'info', 4000);
    await nhEncolarWaNuevoInmueble(inmueble.id, { ref: inmueble.ref, auto: true });
  };

  window.nhSyncParticularCaptado = async function (inmuebleId) {
    if (!inmuebleId) return;
    try {
      await adminPost('admin-sync-particular-captado', { inmuebleId });
    } catch {
      /* best effort */
    }
  };
})();