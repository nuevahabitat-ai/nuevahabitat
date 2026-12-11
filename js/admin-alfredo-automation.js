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

  function nhRebajaDispatchToast(json, auto) {
    const n = json.count || 0;
    const sk = json.skipped || {};
    const skipNote =
      sk.ya_avisado_precio || sk.sin_comprador
        ? ` (${sk.ya_avisado_precio || 0} ya avisados a este precio · ${sk.sin_comprador || 0} sin ficha comprador)`
        : '';
    if (!n) {
      nhToast?.(
        auto
          ? 'Rebaja guardada. Ningún contacto encolable en la audiencia (teléfono + comprador).'
          : 'Ningún contacto encolable. Revisa selección y teléfonos.',
        'info',
        auto ? 9000 : 7000,
      );
      return false;
    }
    if (json.dispatch?.ok === false) {
      nhToast?.('No se pudo encolar: ' + (json.dispatch?.ingest?.error || 'revisa Bots → Actividad'), 'error', 10000);
      return false;
    }
    const requeued = json.dispatch?.requeued || json.dispatch?.action === 'requeued';
    const batch = json.dispatch?.batch_id || '—';
    nhToast?.(
      requeued
        ? `Cola reactivada: ${n} WA(s)${skipNote} · batch ${batch}. Alfredo envía en horario (~5 min entre mensajes) hasta vaciar.`
        : auto
          ? `Alfredo encolado: ${n} WA(s)${skipNote} · batch ${batch}. Envío automático en VPS.`
          : `Encolados ${n} WA(s)${skipNote} · batch ${batch}. Alfredo en 1–2 min; el lote sigue hasta el último.`,
      'success',
      14000,
    );
    return true;
  }

  window.nhRebajaEncolarWaForInmueble = async function (inmuebleId, precioAnterior, precioNuevo, opts = {}) {
    if (!inmuebleId) return null;
    const auto = opts.auto === true;
    try {
      const json = await adminPost('admin-rebaja-wa-audiencia', {
        inmuebleId,
        precio_anterior: precioAnterior,
        precio_nuevo: precioNuevo,
        agent: 'alfredo',
      });
      nhRebajaDispatchToast(json, auto);
      return json;
    } catch (e) {
      if (!auto) nhToast?.(e.message || 'Error', 'error');
      return null;
    }
  };

  window.nhRebajaEncolarWaAudienciaLista = async function (opts) {
    if (!_rebajaVisState?.inm) {
      nhToast?.('Abre primero el modal de rebaja.', 'info');
      return;
    }
    const { inm, precioAnterior, precioNuevo } = _rebajaVisState;
    const auto = opts?.auto === true;
    const selected =
      typeof getSelectedRebajaVisitantes === 'function' ? getSelectedRebajaVisitantes() : [];
    const conTel = selected.filter((v) => String(v.telefono || '').replace(/\D/g, '').length >= 9);
    if (!conTel.length) {
      nhToast?.('Marca visitantes con teléfono en la lista.', 'info');
      return;
    }
    if (
      !auto &&
      !confirm(
        `Alfredo enviará WhatsApp por API a los ${conTel.length} contacto(s) seleccionados (misma lista del modal).\n\n` +
          `No abre WhatsApp en tu móvil. El VPS envía en horario (~5 min entre mensajes) hasta completar el lote.\n\n` +
          `«Enviar avisos» sigue siendo manual (email / wa.me).\n\n¿Encolar ahora?`,
      )
    ) {
      return;
    }
    nhToast?.('Encolando audiencia de rebaja…', 'info', 5000);
    try {
      const visitantes = conTel.map((v) => ({
        comprador_id:
          typeof matchCompradorIdForVisitor === 'function'
            ? matchCompradorIdForVisitor(v)
            : v.comprador_id,
        nombre: v.nombre,
        telefono: v.telefono,
        visita_id: v.visita_id,
      }));
      const json = await adminPost('admin-rebaja-wa-audiencia', {
        inmuebleId: inm.id,
        precio_anterior: precioAnterior,
        precio_nuevo: precioNuevo,
        visitantes,
        agent: 'alfredo',
        min_gap_minutes: 5,
      });
      nhRebajaDispatchToast(json, auto);
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };

  /** Mismo botón histórico del modal rebaja → lista seleccionada. */
  window.nhRebajaEncolarWaCompatibles = window.nhRebajaEncolarWaAudienciaLista;

  window.nhRebajaEncolarWaSoloExcelentes = async function () {
    if (!_rebajaVisState?.inm) {
      nhToast?.('Abre primero el modal de rebaja.', 'info');
      return;
    }
    const { inm, precioAnterior, precioNuevo } = _rebajaVisState;
    if (
      !confirm(
        'Solo compatibles Excelente (≥85) sin aviso previo a este precio — puede ser menos gente que la lista del modal.\n\n¿Continuar?',
      )
    ) {
      return;
    }
    nhToast?.('Calculando compatibles Excelente…', 'info', 5000);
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
      nhRebajaDispatchToast(json, false);
    } catch (e) {
      nhToast?.(e.message || 'Error', 'error');
    }
  };
})();