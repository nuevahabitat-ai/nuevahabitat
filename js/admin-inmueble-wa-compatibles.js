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
    const msg =
      `¿Encolar WhatsApp comercial a compradores con cruce **Excelente** (≥85, criterios estrictos)?\n\n` +
      `Solo quien no haya recibido ya aviso de este piso. Alfredo en VPS procesa el lote.\n\n` +
      (ref ? `Ref: ${ref}\n` : '');
    if (!confirm(msg)) return null;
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
        nhToast?.('Ningún comprador Excelente sin WA previo para este piso.', 'info', 9000);
        return json;
      }
      const extra = json.count_before_cap > n ? ` (top ${n} de ${json.count_before_cap})` : '';
      nhToast?.(
        `Encolados ${n} WA(s)${extra} · batch ${json.dispatch?.batch_id || '—'}. Revisa Bots → Actividad.`,
        'success',
        10000,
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
})();