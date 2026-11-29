/**
 * Características / criterios visibles en fichas de clientes (comprador, particular, lead).
 */
(function () {
  const COMP_EXPEDIENTE_LABELS = {
    registro: 'Registro',
    reunion: 'Reunión agente',
    busqueda: 'Búsqueda activa',
    visitas: 'Visitas',
    arras: 'Arras / escritura',
    cerrado: 'Cerrado',
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function fmtEuro(n) {
    if (n == null || n === '' || Number.isNaN(Number(n))) return null;
    return Number(n).toLocaleString('es-ES') + ' €';
  }

  function compradorCriteriosResumen(c) {
    if (!c) return 'Sin criterios';
    const parts = [];
    if (c.presupuesto_min != null && c.presupuesto_max != null) {
      parts.push(`${fmtEuro(c.presupuesto_min)} – ${fmtEuro(c.presupuesto_max)}`);
    } else if (c.presupuesto_max != null) parts.push(`≤ ${fmtEuro(c.presupuesto_max)}`);
    if (c.habitaciones_min) parts.push(`min. ${c.habitaciones_min} hab.`);
    if (c.tipo_inmueble) parts.push(c.tipo_inmueble);
    if (c.ascensor) parts.push('ascensor');
    else if (c.planta_max_sin_ascensor != null && c.planta_max_sin_ascensor !== '') {
      const pm = Number(c.planta_max_sin_ascensor);
      parts.push(pm === 0 ? 'bajo sin ascensor' : `hasta ${pm}ª sin ascensor`);
    }
    if (c.m2_min) parts.push(`≥ ${c.m2_min} m²`);
    if (c.banos_min != null) {
      const b = Number(c.banos_min);
      parts.push(b >= 3 ? '3+ baños' : `${b} baño${b === 1 ? '' : 's'}`);
    }
    if (c.balcon_terraza_indispensable) parts.push('balcón/terraza');
    if (c.exterior_indispensable) parts.push('exterior');
    if (c.zona_buscada) parts.push(c.zona_buscada);
    return parts.join(' · ') || 'Sin criterios de búsqueda';
  }

  function compradorPerfilFaltante(c) {
    const miss = [];
    if (c.presupuesto_max == null || Number(c.presupuesto_max) < 10000) miss.push('presupuesto máx.');
    if (!String(c.zona_buscada || '').trim()) miss.push('zona');
    if (!c.habitaciones_min) miss.push('habitaciones mín.');
    return miss;
  }

  function compradorCriteriosFields(c) {
    const fields = [
      ['Expediente', COMP_EXPEDIENTE_LABELS[c.estado_expediente] || c.estado_expediente || '—'],
      ['Presupuesto mín.', c.presupuesto_min != null ? fmtEuro(c.presupuesto_min) : '—'],
      ['Presupuesto máx.', c.presupuesto_max != null ? fmtEuro(c.presupuesto_max) : '—'],
      ['Tipo inmueble', c.tipo_inmueble || '—'],
      ['Habitaciones mín.', c.habitaciones_min || '—'],
      ['M² mínimos', c.m2_min != null ? `${Number(c.m2_min)} m²` : '—'],
      [
        'Baños mín.',
        c.banos_min != null ? (Number(c.banos_min) >= 3 ? '3 o más' : String(c.banos_min)) : '—',
      ],
      [
        'Ascensor',
        c.ascensor
          ? 'Indispensable'
          : c.planta_max_sin_ascensor != null && c.planta_max_sin_ascensor !== ''
            ? `No · acepta hasta ${c.planta_max_sin_ascensor}ª`
            : '—',
      ],
      ['Balcón / terraza', c.balcon_terraza_indispensable ? 'Indispensable' : '—'],
      ['Exterior', c.exterior_indispensable ? 'Indispensable' : '—'],
      ['Zona buscada', c.zona_buscada || '—'],
    ];
    return fields;
  }

  function particularCaracteristicasFields(p) {
    return [
      ['Anuncio', p.titulo || '—'],
      ['Dirección', p.direccion || '—'],
      ['Precio', p.precio != null ? fmtEuro(p.precio) : '—'],
      ['m²', p.m2 != null ? `${Number(p.m2)} m²` : '—'],
      ['Habitaciones', p.habitaciones != null ? String(p.habitaciones) : '—'],
      ['Baños', p.banos != null ? String(p.banos) : '—'],
      ['Zona', p.zona || '—'],
      ['Barrio', p.barrio || '—'],
      ['Municipio', p.municipio || '—'],
    ];
  }

  function inferirDesdeTexto(text) {
    const t = String(text || '');
    const out = {};
    const pres =
      t.match(/(?:presupuesto|hasta|max\.?|máx\.?)\s*:?\s*([0-9.,\s]+)\s*€?/i) ||
      t.match(/\b([0-9]{5,9})\s*€/);
    if (pres) out.presupuesto = pres[1].replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
    const hab = t.match(/(\d+)\s*hab/i);
    if (hab) out.habitaciones = hab[1];
    const m2 = t.match(/(\d+)\s*m[²2]/i);
    if (m2) out.m2 = m2[1];
    const zonas =
      t.match(/zonas?\s*:?\s*([^\n.]+)/i) ||
      t.match(/por\s+([A-Za-zÀ-ÿ\s,·\-]+(?:barcelona|llobregat)?)/i);
    if (zonas) out.zonas = zonas[1].trim().slice(0, 160);
    const tipo = t.match(/\b(piso|casa|ático|atico|local|dúplex|duplex)\b/i);
    if (tipo) out.tipo = tipo[1];
    return out;
  }

  function leadCaracteristicasFields(l) {
    const combined = [l.mensaje, l.notas, l.zona].filter(Boolean).join('\n');
    const inf = inferirDesdeTexto(combined);
    const seg = typeof window.leadSegment === 'function' ? window.leadSegment(l) : '';
    const fields = [];
    if (seg) fields.push(['Perfil lead', seg === 'comprador' ? 'Comprador' : seg === 'vendedor' ? 'Vendedor' : seg]);
    if (inf.presupuesto) fields.push(['Presupuesto (texto)', fmtEuro(inf.presupuesto) || inf.presupuesto]);
    if (inf.habitaciones) fields.push(['Habitaciones (texto)', inf.habitaciones]);
    if (inf.m2) fields.push(['m² (texto)', `${inf.m2} m²`]);
    if (inf.tipo) fields.push(['Tipo (texto)', inf.tipo]);
    if (inf.zonas) fields.push(['Zonas (texto)', inf.zonas]);
    if (l.zona && !inf.zonas) fields.push(['Inmueble / zona', l.zona]);
    if (!fields.length && l.mensaje) {
      fields.push(['Datos en mensaje', '(ver bloque mensaje abajo)']);
    }
    return fields;
  }

  function renderCaracteristicasBlock(title, fields, opts = {}) {
    if (!fields?.length) return '';
    const miss = opts.missing || [];
    const resumen = opts.resumen ? `<p class="text-muted" style="font-size:.78rem;margin:0 0 .5rem">${esc(opts.resumen)}</p>` : '';
    const badge = miss.length
      ? `<span class="adm-alarm-badge" style="font-size:.68rem;margin-left:.35rem" title="Faltan datos para matching WA">⚠ ${miss.length} criterio(s)</span>`
      : opts.complete
        ? '<span style="font-size:.68rem;color:#22c55e;margin-left:.35rem">✓ Perfil match</span>'
        : '';
    return `
      <div class="wiz-section-label" style="margin-top:.25rem">${
        esc(title || 'Características')
      }${badge}</div>
      ${resumen}
      <div class="part-card-detail-grid nh-cliente-car-grid">${fields
        .map(([k, v]) => `<div><span>${esc(k)}</span><strong>${esc(String(v))}</strong></div>`)
        .join('')}</div>`;
  }

  function renderCompradorCaracteristicasSection(c) {
    const miss = compradorPerfilFaltante(c);
  const complete = !miss.length && c.presupuesto_max != null;
    return renderCaracteristicasBlock('Criterios de búsqueda', compradorCriteriosFields(c), {
      resumen: compradorCriteriosResumen(c),
      missing: miss,
      complete,
    });
  }

  function renderParticularCaracteristicasSection(p) {
    return renderCaracteristicasBlock('Características del inmueble', particularCaracteristicasFields(p));
  }

  function renderLeadCaracteristicasSection(l) {
    const fields = leadCaracteristicasFields(l);
    if (!fields.length) return '';
    return renderCaracteristicasBlock('Características / intención', fields, {
      resumen: typeof window.leadCategoriaLabel === 'function' ? window.leadCategoriaLabel(l) : '',
    });
  }

  async function hydrateCompradorInteresMensajes(compradorId, hostId) {
    const host = typeof hostId === 'string' ? document.getElementById(hostId) : hostId;
    if (!host || !window.nhSupabase || !compradorId) return;
    host.innerHTML = '<p class="text-muted" style="font-size:.75rem">Cargando consultas…</p>';
    const { data, error } = await window.nhSupabase
      .from('comprador_inmueble_interes')
      .select('mensaje,descripcion,precio_consultado,inmueble_ref,created_at')
      .eq('comprador_id', compradorId)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error || !data?.length) {
      host.innerHTML =
        '<p class="text-muted" style="font-size:.75rem">Sin consultas Idealista/Captador en historial.</p>';
      return;
    }
    host.innerHTML = data
      .map((row) => {
        const msg = row.mensaje || row.descripcion || '—';
        const precio = row.precio_consultado != null ? ` · ${fmtEuro(row.precio_consultado)}` : '';
        const ref = row.inmueble_ref ? ` · ${row.inmueble_ref}` : '';
        const when = row.created_at
          ? new Date(row.created_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
          : '';
        return `<div class="seg-item" style="margin-bottom:.45rem"><time style="font-size:.7rem">${esc(when)}${esc(ref)}${esc(precio)}</time><p style="font-size:.78rem;margin:.2rem 0 0">${esc(msg)}</p></div>`;
      })
      .join('');
  }

  async function hydrateLeadNotasDesdeMensaje(l) {
    if (!l?.id || (l.notas && String(l.notas).trim())) return;
    const msg = String(l.mensaje || '').trim();
    if (!msg || msg.length < 8) return;
    const snap = `Mensaje formulario (${new Date(l.created_at || Date.now()).toLocaleDateString('es-ES')}):\n${msg}`;
    try {
      if (typeof window.adminLeadApi === 'function') {
        await window.adminLeadApi('admin-lead-update', { leadId: l.id, notas: snap });
        l.notas = snap;
      }
    } catch (_) {
      /* no bloquear ficha */
    }
  }

  window.nhCompradorCriteriosResumen = compradorCriteriosResumen;
  window.nhCompradorPerfilFaltante = compradorPerfilFaltante;
  window.nhRenderCompradorCaracteristicasSection = renderCompradorCaracteristicasSection;
  window.nhRenderParticularCaracteristicasSection = renderParticularCaracteristicasSection;
  window.nhRenderLeadCaracteristicasSection = renderLeadCaracteristicasSection;
  window.nhHydrateCompradorInteresMensajes = hydrateCompradorInteresMensajes;
  window.nhHydrateLeadNotasDesdeMensaje = hydrateLeadNotasDesdeMensaje;
  async function hydrateInmuebleCaracteristicasPorRef(ref, hostId) {
    const host = typeof hostId === 'string' ? document.getElementById(hostId) : hostId;
    if (!host || !ref || !window.nhSupabase) return;
    host.innerHTML = '';
    const { data, error } = await window.nhSupabase
      .from('inmuebles')
      .select('ref,titulo,precio,habitaciones,banos,m2_construidos,m2_utiles,barrio,municipio,tipo,estado,direccion')
      .eq('ref', ref)
      .maybeSingle();
    if (error || !data) {
      host.innerHTML = `<p class="text-muted" style="font-size:.75rem">Sin inmueble en cartera con ref ${esc(ref)}.</p>`;
      return;
    }
    const fields = [
      ['Ref.', data.ref],
      ['Título', data.titulo],
      ['Precio', data.precio != null ? fmtEuro(data.precio) : '—'],
      ['Tipo', data.tipo],
      ['Estado', data.estado],
      ['Habitaciones', data.habitaciones],
      ['Baños', data.banos],
      ['m²', data.m2_construidos || data.m2_utiles],
      ['Ubicación', [data.direccion, data.barrio, data.municipio].filter(Boolean).join(', ')],
    ];
    host.innerHTML = renderCaracteristicasBlock('Inmueble en cartera', fields);
  }

  window.nhInferClienteDesdeTexto = inferirDesdeTexto;
  window.nhHydrateInmuebleCaracteristicasPorRef = hydrateInmuebleCaracteristicasPorRef;
})();