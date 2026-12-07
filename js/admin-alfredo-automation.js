/**
 * Alfredo — alarmas comprador + rebaja / nuevo inmueble WA (encolar VPS).
 */
(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;');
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
    if (!res.ok || json.ok === false) throw new Error(json.error || json.message || `Error ${action}`);
    return json;
  }

  function showAlfredoDigestModal(json) {
    let el = document.getElementById('alfredo-digest-modal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'alfredo-digest-modal';
      el.className = 'dash-modal';
      el.setAttribute('role', 'dialog');
      el.hidden = true;
      el.innerHTML = `
        <div class="dash-modal-panel" style="max-width:520px">
          <div class="dash-modal-head">
            <h3>Hoy toca — Alfredo</h3>
            <button type="button" class="dash-modal-close" aria-label="Cerrar">×</button>
          </div>
          <div class="dash-modal-body" id="alfredo-digest-body" style="font-size:.82rem;white-space:pre-wrap;line-height:1.5"></div>
          <div class="dash-modal-foot">
            <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" data-alf-close>Cerrar</button>
          </div>
        </div>`;
      document.body.appendChild(el);
      el.querySelector('.dash-modal-close')?.addEventListener('click', () => closeAlfredoDigest());
      el.querySelector('[data-alf-close]')?.addEventListener('click', () => closeAlfredoDigest());
      el.addEventListener('click', (e) => {
        if (e.target === el) closeAlfredoDigest();
      });
    }
    const teleNote =
      json.telegram?.ok === false
        ? `\n\n⚠️ Telegram: ${json.telegram.error || 'sin enviar'}`
        : json.telegram?.ok
          ? '\n\n✓ Enviado a Telegram ops.'
          : '';
    const waNote =
      json.wa_queued > 0
        ? `\n✓ ${json.wa_queued} WhatsApp(s) encolados (panel_dispatch_wa) — Alfredo envía en 1–2 min.`
        : '\nℹ️ Sin WA encolados (¿sin teléfono o ya enviado hoy?).';
    const vpsNote = json.vps_dispatched
      ? '\n✓ Evento VPS hoy_toca_compradores registrado.'
      : '\nℹ️ Sin evento Telegram VPS (lista vacía o error).';
    document.getElementById('alfredo-digest-body').textContent =
      (json.message || 'Sin compradores en alarma.') + waNote + teleNote + vpsNote;
    el.classList.add('open');
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeAlfredoDigest() {
    const el = document.getElementById('alfredo-digest-modal');
    if (!el) return;
    el.classList.remove('open');
    el.hidden = true;
    document.body.style.overflow = '';
  }
  window.closeAlfredoDigest = closeAlfredoDigest;

  window.nhAlfredoAlarmDigestTelegram = async function (opts) {
    if (!confirm('¿Generar lista "Hoy toca" (máx. 5 compradores en alarma) y avisar a Alfredo?')) return;
    nhToast?.('Preparando lista…', 'info', 4000);
    try {
      const json = await adminPost('admin-alfredo-alarm-digest', {
        limit: opts?.limit ?? 5,
        sendTelegram: true,
        dispatchVps: opts?.dispatchVps !== false,
        alarmDays: typeof getCompAlarmDays === 'function' ? getCompAlarmDays() : 14,
      });
      showAlfredoDigestModal(json);
      if (json.telegram?.ok || json.delivered) {
        nhToast?.(
          json.wa_queued > 0
            ? `${json.wa_queued} WA encolados + lista en modal. Alfredo manda en minutos.`
            : `Listo (${json.count || 0} comprador(es)). Revisa Telegram o el modal.`,
          'success',
          9000,
        );
      } else if (json.need_bot_ping) {
        nhToast?.(
          'Mándale un «hola» a @Alfredo_nuevahabitat_bot en Telegram una vez; después «Hoy toca» llega solo.',
          'info',
          14000,
        );
      } else if ((json.count || 0) > 0) {
        nhToast?.(`Orden registrada (${json.count}). Lista en pantalla.`, 'success', 8000);
      } else {
        nhToast?.('Ningún comprador en alarma ahora.', 'info', 6000);
      }
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };

  window.nhRebajaEncolarWaForInmueble = async function (inmuebleId, precioAnterior, precioNuevo, opts = {}) {
    if (!inmuebleId) return null;
    const auto = opts.auto === true;
    try {
      const json = await adminPost('admin-rebaja-wa-auto', {
        inmuebleId,
        precio_anterior: precioAnterior,
        precio_nuevo: precioNuevo,
        minScore: 85,
        strict: true,
        agent: 'alfredo',
        dispatch: true,
      });
      const n = json.count || 0;
      if (n && json.dispatch?.ok !== false) {
        nhToast?.(
          auto
            ? `Alfredo encolado (rebaja): ${n} WA(s). batch ${json.dispatch?.batch_id || '—'}.`
            : `Encolados ${n} WA(s) de rebaja.`,
          'success',
          10000,
        );
      }
      return json;
    } catch (e) {
      if (!auto) nhToast?.(e.message || 'Error', 'error');
      return null;
    }
  };

  window.nhRebajaEncolarWaCompatibles = async function (opts) {
    if (!_rebajaVisState?.inm) {
      nhToast?.('Abre primero el modal de rebaja.', 'info');
      return;
    }
    const { inm, precioAnterior, precioNuevo } = _rebajaVisState;
    const auto = opts?.auto === true;
    if (
      !auto &&
      !confirm(
        `¿Encolar WhatsApp de rebaja solo para compatibles EXCELENTES (≥85) sin aviso previo?\n\n` +
          `Alfredo en el VPS envía el lote (no abre WhatsApp en tu móvil). ` +
          `La lista del modal puede tener más visitantes: Alfredo solo manda a cruces Excelente.\n\n` +
          `Si ya encolaste y no salió nada, volver a pulsar reactiva la cola.`,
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
        strict: true,
        agent: 'alfredo',
        dispatch: true,
      });
      const n = json.count || 0;
      if (!n) {
        nhToast?.(auto ? 'Rebaja guardada. Ningún compatible Excelente sin WA previo.' : 'Ningún compatible Excelente sin WA previo.', 'info', auto ? 9000 : 7000);
        return;
      }
      if (json.dispatch?.ok === false) {
        nhToast?.('Plan listo pero VPS no encolado: ' + (json.dispatch?.ingest?.error || 'revisa Bots → Actividad'), 'error', 10000);
        return;
      }
      const requeued = json.dispatch?.requeued || json.dispatch?.action === 'requeued';
      const batch = json.dispatch?.batch_id || '—';
      nhToast?.(
        requeued
          ? `Cola reactivada: ${n} WA(s) · batch ${batch} (antes: ${json.dispatch?.previous_status || '—'}). Alfredo en VPS en 1–2 min. Si no sale, revisa Bots → Actividad.`
          : auto
            ? `Alfredo encolado: ${n} WA(s) de rebaja con enlace. batch ${batch}.`
            : `Orden encolada: ${n} WA(s). batch ${batch}. Alfredo en VPS en 1–2 min (no es «Enviar avisos» manual).`,
        'success',
        12000,
      );
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };
})();