/** Envío unificado de leads — espera Supabase y notifica por email */
(function () {
  if (window.nhWaitSupabase) return;

  window.nhWaitSupabase = function (timeoutMs = 8000) {
    return new Promise(resolve => {
      if (window.nhSupabase) return resolve(window.nhSupabase);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(window.nhSupabase || null);
      };
      document.addEventListener('supabase:ready', finish, { once: true });
      document.addEventListener('supabase:error', finish, { once: true });
      setTimeout(finish, timeoutMs);
    });
  };

  function normalizeLeadTipoClient(raw) {
    const t = String(raw || 'info').toLowerCase().trim();
    const map = {
      vender: 'venta', vendedor: 'venta', venta: 'venta',
      comprar: 'compra', compra: 'compra', comprador: 'compra',
      valoracion: 'valoracion', hipoteca: 'hipoteca',
      contacto: 'info', visita: 'info', newsletter: 'info', info: 'info',
    };
    const n = map[t] || t;
    return ['compra', 'venta', 'hipoteca', 'valoracion', 'info'].includes(n) ? n : 'info';
  }

  async function persistLeadRow(row, opts = {}) {
    try {
      const res = await fetch('/api/notify?__action=insert-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...row,
          sendAdminEmail: true,
          inmueble: opts.inmueble,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.id) {
        return {
          leadId: json.id,
          emailSent: !!json.emailSent,
          emailSkipped: !!json.emailSkipped,
          emailError: json.emailError || null,
        };
      }
    } catch (e) {
      console.warn('persistLeadRow API', e);
    }

    let leadId = null;
    if (window.nhSupabase) {
      const { data, error } = await window.nhSupabase.from('leads').insert(row).select('id').maybeSingle();
      if (!error && data?.id) leadId = data.id;
      else if (error) console.warn('nhSubmitLead insert anon', error.message);
    }
    if (!leadId) {
      const res = await fetch('/api/notify?__action=insert-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...row, sendAdminEmail: true, inmueble: opts.inmueble }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.id) {
          return {
            leadId: json.id,
            emailSent: !!json.emailSent,
            emailSkipped: !!json.emailSkipped,
            emailError: json.emailError || null,
          };
        }
      }
      const errText = await res.text();
      throw new Error(errText || 'api/leads failed');
    }
    return { leadId, emailSent: false, emailSkipped: false, emailError: null };
  }

  window.nhSubmitLead = async function (opts) {
    const nombre = (opts.nombre || '').trim();
    const telefono = (opts.telefono || '').trim();
    if (!nombre || !telefono) {
      window.nhToast?.('Nombre y teléfono son obligatorios.');
      return false;
    }

    await window.nhWaitSupabase();

    const row = {
      nombre,
      telefono,
      email: (opts.email || '').trim() || null,
      mensaje: opts.mensaje || '',
      tipo: normalizeLeadTipoClient(opts.tipo || 'info'),
      origen: opts.origen || 'web',
      ...(opts.inmueble_id ? { inmueble_id: opts.inmueble_id } : {}),
      ...(opts.perfil_id ? { perfil_id: opts.perfil_id } : {}),
    };

    try {
      const persisted = await persistLeadRow(row, opts);
      const leadId = persisted.leadId;
      if (!leadId) throw new Error('No se pudo registrar el lead');

      if (!persisted.emailSent && !persisted.emailSkipped && window.nhNotify) {
        console.warn('Email admin no confirmado en insert-lead, reintentando notify…', persisted.emailError);
      }

      if (window.nhNotify && opts.notify !== false) {
        await window.nhNotify({
          nombre,
          telefono,
          email: row.email,
          mensaje: row.mensaje,
          tipo: row.tipo,
          template: opts.template || row.tipo,
          inmueble: opts.inmueble,
          extra: opts.notifyExtra || opts.extra,
          calendar: opts.calendar,
          leadId,
          origen: row.origen,
          skipAdminNotification: persisted.emailSent,
        });
      }

      if (persisted.emailSkipped) {
        console.error('RESEND no configurado: lead guardado sin email admin');
      }

      opts.onLeadCreated?.(leadId);
      opts.onSuccess?.();
      const landingSlug = opts.extra?.landing || row.origen;
      const trackParams = {
        lead_type: row.tipo,
        origen: row.origen,
        landing_slug: landingSlug,
        inmueble_id: opts.inmueble_id || '',
        cluster: opts.extra?.cluster || document.body?.dataset?.nhCluster || '',
        method: opts.method || 'form',
      };
      window.nhSeo?.track('generate_lead', trackParams);
      if (row.tipo === 'venta' && landingSlug) {
        window.nhSeo?.track('lead_valoracion', trackParams);
      }
      if (opts.extra?.landing) {
        sessionStorage.setItem('nh_gads_lead_pending', String(leadId));
      } else {
        window.nhTrackGoogleAdsLeadConversion?.({ leadId });
      }
      return true;
    } catch (err) {
      console.error('nhSubmitLead', err);
      if (opts.errorMsg !== false) {
        window.nhToast?.(opts.errorMsg || 'Error al enviar. Llámanos al 603 656 587 · 643 877 644 · 643 877 644 o por WhatsApp.');
      }
      opts.onError?.(err);
      return false;
    }
  };
})();
