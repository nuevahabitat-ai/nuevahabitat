/**
 * Alfredo — alarmas comprador + rebaja WA compatibles (encolar VPS).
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
    if (!res.ok || json.ok === false) throw new Error(json.error || json.message || `Error ${action}`);
    return json;
  }

  window.nhAlfredoAlarmDigestTelegram = async function (opts) {
    if (!confirm('¿Enviar a Telegram la lista "Hoy toca" (máx. 5 compradores en alarma)?')) return;
    nhToast?.('Preparando lista Alfredo…', 'info', 4000);
    try {
      const json = await adminPost('admin-alfredo-alarm-digest', {
        limit: opts?.limit ?? 5,
        sendTelegram: true,
        dispatchVps: opts?.dispatchVps !== false,
        alarmDays: typeof getCompAlarmDays === 'function' ? getCompAlarmDays() : 14,
      });
      if (json.telegram?.ok === false) {
        nhToast?.('Lista generada pero Telegram falló: ' + (json.telegram.error || 'revisa ALFREDO_OPS_CHAT_ID'), 'error', 10000);
      } else {
        nhToast?.(`Lista enviada (${json.count || 0} comprador(es)). Alfredo puede hacer seguimiento.`, 'success', 8000);
      }
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };

  window.nhRebajaEncolarWaCompatibles = async function () {
    if (!_rebajaVisState?.inm) {
      nhToast?.('Abre primero el modal de rebaja.', 'info');
      return;
    }
    const { inm, precioAnterior, precioNuevo } = _rebajaVisState;
    if (
      !confirm(
        `¿Encolar WhatsApp de rebaja solo para compatibles EXCELENTES (≥85) sin aviso previo?\n\nAlfredo/Javier en VPS debe procesar el lote (panel_dispatch_wa).`,
      )
    )
      return;
    nhToast?.('Calculando compatibles…', 'info', 5000);
    try {
      const json = await adminPost('admin-rebaja-wa-auto', {
        inmuebleId: inm.id,
        precio_anterior: precioAnterior,
        precio_nuevo: precioNuevo,
        minScore: 85,
        agent: 'alfredo',
        dispatch: true,
      });
      const n = json.count || 0;
      if (!n) {
        nhToast?.('Ningún compatible excelente sin WA previo.', 'info', 7000);
        return;
      }
      nhToast?.(`Encolados ${n} WA(s). batch: ${json.dispatch?.batch_id || '—'}. Revisa Bots → Actividad.`, 'success', 10000);
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };
})();