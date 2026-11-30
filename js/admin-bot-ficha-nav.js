/**
 * Abrir ficha comprador / particular desde tablas Bots (estadísticas, actividad VPS).
 */
(function () {
  function resolveEntityFromCaptadorEvent(e) {
    const p = e.payload || {};
    let entity_type = e.entity_type || null;
    let entity_id = e.entity_id ? String(e.entity_id) : null;

    const assign = (id, type) => {
      if (!id || entity_id) return;
      entity_id = String(id);
      if (!entity_type || entity_type === 'inmueble' || entity_type === '—') entity_type = type;
    };

    assign(p.comprador_id, 'comprador');
    assign(p.particular_id, 'particular');
    if (!entity_id && p.entity_id) assign(p.entity_id, entity_type);
    if (!entity_id && Array.isArray(p.messages)) {
      for (const m of p.messages) {
        if (m?.comprador_id) {
          assign(m.comprador_id, 'comprador');
          break;
        }
        if (m?.particular_id) {
          assign(m.particular_id, 'particular');
          break;
        }
      }
    }

    let cliente_tipo = 'particular';
    if (
      entity_type === 'comprador' ||
      /comprador|wa_comprador|nota_comprador|contacto_comprador/i.test(e.tipo || '')
    ) {
      cliente_tipo = 'comprador';
    } else if (
      entity_type === 'particular' ||
      /particular|propietario|kelify|telegram_nuevo|seguimiento_particular/i.test(e.tipo || '')
    ) {
      cliente_tipo = 'particular';
    }
    if (!entity_type || entity_type === 'inmueble') entity_type = cliente_tipo;

    const label =
      p.nombre ||
      p.contacto_nombre ||
      p.comprador_nombre ||
      p.contacto ||
      (cliente_tipo === 'comprador' ? 'Comprador' : 'Particular');

    return { entity_type, entity_id, cliente_tipo, label };
  }

  async function openCaptadorEntityFicha(entityId, clienteTipo, entityType) {
    const id = String(entityId || '').trim();
    if (!id) {
      window.nhToast?.('Este evento no tiene ficha enlazada en el panel.', 'info');
      return;
    }
    const esComprador = clienteTipo === 'comprador' || entityType === 'comprador';
    if (esComprador) {
      if (typeof window.dashOpenCompCard === 'function') {
        await window.dashOpenCompCard(id);
        return;
      }
      window.switchSection?.('compradores');
      await window.openCompCardModal?.(id);
      return;
    }
    if (typeof window.dashOpenPartDetail === 'function') {
      await window.dashOpenPartDetail(id);
      return;
    }
    window.switchSection?.('seguimientos');
    if (typeof window.loadParticulares === 'function') await window.loadParticulares(true);
    await window.openPartCardModal?.(id);
  }

  async function openBotEstRowFicha(tr) {
    const id = (tr.dataset.entityId || '').trim();
    const clienteTipo = tr.dataset.clienteTipo || tr.dataset.entityType;
    await openCaptadorEntityFicha(id, clienteTipo, tr.dataset.entityType);
  }

  function detalleEventoCorto(e) {
    const p = e.payload || {};
    if (e.tipo === 'panel_dispatch_wa') {
      const n = Array.isArray(p.messages) ? p.messages.length : 0;
      return `${p.motivo || 'WA'} · ${p.inmueble_ref || 'inmueble'} · ${n} mensaje(s)`;
    }
    if (e.tipo === 'wa_comprador' && (p.nombre || p.inmueble_ref)) {
      return `WA → ${p.nombre || 'comprador'}${p.inmueble_ref ? ' · ' + p.inmueble_ref : ''}`;
    }
    if (p.intent) return `${e.tipo} · ${p.intent}`;
    if (p.motivo) return `${e.tipo} · ${p.motivo}`;
    if (p.batch_id) return `${e.tipo} · ${p.batch_id}`;
    if (e.payload && Object.keys(e.payload).length) return JSON.stringify(p).slice(0, 120);
    return e.tipo || '—';
  }

  window.nhResolveEntityFromCaptadorEvent = resolveEntityFromCaptadorEvent;
  window.nhOpenCaptadorEntityFicha = openCaptadorEntityFicha;
  window.nhOpenBotEstRowFicha = openBotEstRowFicha;
  window.nhCaptadorEventDetalleCorto = detalleEventoCorto;
})();