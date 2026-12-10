/**
 * Bots · Estadísticas (resumen · captación · Alfredo compradores).
 */
(function () {
  let _botEstView = 'whatsapp';
  let _botEstMode = 'mes';
  let _botEstDays = 90;
  let _botEstTableFamilia = '';
  let _botEstTableAgent = '';
  let _botEstTableDays = '90';
  let _botEstAlfredoChart = 'contactos';
  let _botEstPayload = null;

  const FAM_LABEL = {
    primer_contacto: 'Primer contacto',
    seguimiento: 'Seguimiento',
    comprador: 'Comprador (alta)',
    comprador_seguimiento: 'Comprador · seguimiento',
    comprador_alta: 'Comprador (alta)',
  };

  const AGENT_LABEL = { jose: 'José', javier: 'Javier', alfredo: 'Alfredo', panel: 'Panel', sistema: 'Sistema' };

  const VIEW_LABEL = {
    whatsapp: 'WhatsApp (mensajes reales)',
    captacion: 'Captación pisos',
    alfredo: 'Alfredo · compradores',
    legacy: 'Actividad BD (legacy)',
  };

  const PERIODO_LABEL = { hoy: 'Hoy', semana: 'Semana', mes: 'Mes', anio: 'Año' };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function formatFecha(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function etiquetasHtml(tags) {
    if (!tags?.length) return '—';
    const map = {
      captado: '🏠 Captado',
      captado_jose: 'José → captado',
      captado_javier: 'Javier → captado',
      acepta_visita: '✓ Acepta visita',
      acepta_colaboracion: '✓ Colaboración',
      comprador_alta: 'Alta',
      seguimiento_comprador: 'Seguimiento',
    };
    return tags.map((t) => esc(map[t] || t)).join(' · ');
  }

  function barsHtml(buckets) {
    const max = Math.max(1, ...buckets.map((b) => b.n));
    return buckets
      .map((b) => {
        const h = Math.round((b.n / max) * 88) || (b.n ? 6 : 3);
        return `<div class="nh-est-bar-col" title="${esc(b.key || b.label)}: ${b.n}">
          <span class="nh-est-bar-n">${b.n}</span>
          <div class="nh-est-bar${b.n ? '' : ' muted-bar'}" style="height:${h}px"></div>
          <span class="nh-est-bar-lbl">${esc(b.label)}</span>
        </div>`;
      })
      .join('');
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
    if (!res.ok || json.ok === false) throw new Error(json.error || `Error ${action}`);
    return json;
  }

  function weekStartMs(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    const day = x.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setDate(x.getDate() + diff);
    return x.getTime();
  }

  function filterTableRows(rows, view) {
    let out = rows.slice();
    if (view === 'captacion') out = out.filter((r) => r.cliente_tipo === 'particular');
    if (view === 'alfredo') out = out.filter((r) => r.agent === 'alfredo' || r.cliente_tipo === 'comprador');
    if (_botEstTableFamilia) out = out.filter((r) => r.familia === _botEstTableFamilia);
    if (_botEstTableAgent) out = out.filter((r) => r.agent === _botEstTableAgent);
    const now = new Date();
    if (_botEstTableDays === 'week') {
      const ws = weekStartMs(now);
      out = out.filter((r) => weekStartMs(new Date(r.at)) === ws);
    } else if (_botEstTableDays === 'month') {
      const tm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      out = out.filter((r) => {
        const d = new Date(r.at);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === tm;
      });
    } else if (_botEstTableDays !== 'all') {
      const days = parseInt(_botEstTableDays, 10) || 90;
      const cut = Date.now() - days * 86400000;
      out = out.filter((r) => new Date(r.at).getTime() >= cut);
    }
    return out;
  }

  function tableHtml(rows) {
    if (!rows.length) return '<p class="text-muted">Ningún contacto con estos filtros.</p>';
    const body = rows
      .map((r) => {
        const id = r.entity_id || '';
        const tipo = r.cliente_tipo || (r.entity_type === 'comprador' ? 'comprador' : 'particular');
        const link = !!id;
        return `<tr class="nh-est-lead-row nh-bot-est-row${link ? '' : ' nh-bot-est-row--nolink'}" data-entity-type="${esc(r.entity_type)}" data-cliente-tipo="${esc(tipo)}" data-entity-id="${esc(id)}" title="${link ? 'Abrir ficha · seguimientos y comentarios' : 'Sin ficha enlazada'}">
          <td>${esc(formatFecha(r.at))}</td>
          <td><strong class="${link ? 'nh-bot-est-client-link' : ''}">${esc(r.nombre || '—')}</strong></td>
          <td>${esc(FAM_LABEL[r.familia] || r.familia)}</td>
          <td>${esc(AGENT_LABEL[r.agent] || r.agent)}</td>
          <td>${esc(r.cliente_tipo)}</td>
          <td>${etiquetasHtml(r.etiquetas)}</td>
          <td>${esc(r.canal)}</td>
          <td>${esc(r.telefono || '—')}</td>
          <td>${esc(r.detalle)}</td>
        </tr>`;
      })
      .join('');
    return `<div class="nh-est-table-wrap" style="max-height:480px;overflow:auto">
      <table class="adm-table nh-est-leads-table" style="font-size:.76rem">
        <thead><tr>
          <th>Fecha</th><th>Cliente</th><th>Clasificación</th><th>Bot</th><th>Tipo</th><th>Resultado</th><th>Canal</th><th>Tel.</th><th>Detalle</th>
        </tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  function bindRowClicks(root) {
    root.querySelectorAll('.nh-bot-est-row').forEach((tr) => {
      tr.onclick = () => {
        void window.nhOpenBotEstRowFicha?.(tr);
      };
    });
  }

  function toolsHtml() {
    const graphPills =
      _botEstView === 'legacy'
        ? `<div class="nh-est-pills">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'mes' ? ' active' : ''}" data-bot-est-mode="mes">Gráfico · mes</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'sem' ? ' active' : ''}" data-bot-est-mode="sem">Gráfico · semana</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstMode === 'dia' ? ' active' : ''}" data-bot-est-mode="dia">Gráfico · día</button>
        </div>`
        : '';
    return `
      <div class="nh-est-tools" style="flex-wrap:wrap">
        <div class="nh-est-pills">
          ${['whatsapp', 'captacion', 'alfredo', 'legacy']
            .map(
              (v) =>
                `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstView === v ? ' active' : ''}" data-bot-est-view="${v}">${VIEW_LABEL[v]}</button>`,
            )
            .join('')}
        </div>
        ${graphPills}
        <label class="text-muted" style="font-size:.75rem">Ventana
          <select id="bot-est-api-days" class="adm-control" style="width:auto;margin-left:.35rem">
            ${[30, 90, 180, 365].map((d) => `<option value="${d}"${d === _botEstDays ? ' selected' : ''}>${d} días</option>`).join('')}
          </select>
        </label>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="bot-est-refresh">Actualizar</button>
      </div>`;
  }

  function filtersHtml(tableRows) {
    return `
      <div class="nh-est-filters">
        <label class="text-muted">Clasificación:
          <select id="bot-est-fam" class="adm-control" style="min-width:160px">
            <option value="">Todas</option>
            ${Object.entries(FAM_LABEL)
              .map(([v, lab]) => `<option value="${v}"${_botEstTableFamilia === v ? ' selected' : ''}>${lab}</option>`)
              .join('')}
          </select>
        </label>
        <label class="text-muted">Bot:
          <select id="bot-est-agent" class="adm-control">
            <option value="">Todos</option>
            ${['jose', 'javier', 'alfredo', 'panel']
              .map((a) => `<option value="${a}"${_botEstTableAgent === a ? ' selected' : ''}>${AGENT_LABEL[a]}</option>`)
              .join('')}
          </select>
        </label>
        <label class="text-muted">Periodo tabla:
          <select id="bot-est-tdays" class="adm-control">
            <option value="week"${_botEstTableDays === 'week' ? ' selected' : ''}>Esta semana</option>
            <option value="month"${_botEstTableDays === 'month' ? ' selected' : ''}>Este mes</option>
            <option value="30"${_botEstTableDays === '30' ? ' selected' : ''}>30 días</option>
            <option value="90"${_botEstTableDays === '90' ? ' selected' : ''}>90 días</option>
            <option value="all"${_botEstTableDays === 'all' ? ' selected' : ''}>Todo el lote</option>
          </select>
        </label>
        <span class="text-muted">${tableRows.length} fila(s)</span>
      </div>`;
  }

  function waPipelineTableHtml(pipeline) {
    if (!pipeline) return '';
    const periods = ['hoy', 'semana', 'mes', 'anio'];
    const metricRows = [
      ['Importados Kelify/Telegram', 'importados', 'n'],
      ['Con teléfono (pueden WA)', 'importados_con_telefono', 'n'],
      ['Sin teléfono en ficha', 'importados_sin_telefono', 'n'],
      ['Con tel → ya recibieron 1.er WA', 'importados_con_tel_primer_wa_enviado', 'n'],
      ['Con tel → 1.er WA dentro del periodo', 'importados_con_tel_primer_wa_en_periodo', 'n'],
      ['Con tel → pendientes de 1.er WA', 'pendientes_primer_wa_con_tel', 'n'],
      ['% import. con tel con 1.er WA', 'tasa_primer_wa_sobre_import_con_tel_pct', 'pct'],
      ['Mensajes WA 1.er contacto (periodo)', 'mensajes_primer_contacto', 'n'],
      ['Mensajes WA seguimiento (periodo)', 'mensajes_seguimiento', 'n'],
      ['Particulares con ≥1 seg. WA', 'particulares_con_seguimiento_wa', 'n'],
      ['Media seg. WA / particular activo', 'media_seguimientos_wa_por_particular', 'avg'],
    ];
    const head = periods.map((p) => `<th>${esc(PERIODO_LABEL[p])}</th>`).join('');
    const fmtCell = (kind, v) => {
      if (kind === 'pct') return v != null ? `${v}%` : '—';
      if (kind === 'avg') return v != null ? String(v) : '—';
      return v ?? 0;
    };
    const body = metricRows
      .map(([lab, key, kind]) => {
        const cells = periods
          .map((p) => `<td>${esc(String(fmtCell(kind, pipeline[p]?.[key])))}</td>`)
          .join('');
        return `<tr><th scope="row" style="text-align:left;font-weight:600">${esc(lab)}</th>${cells}</tr>`;
      })
      .join('');
    return `<div class="nh-est-table-wrap" style="max-height:none;margin:.5rem 0 0">
      <table class="adm-table" style="font-size:.76rem;width:100%">
        <thead><tr><th></th>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  function waDesgloseTableHtml(desglose) {
    if (!desglose) return '';
    const periods = ['hoy', 'semana', 'mes', 'anio'];
    const metricRows = [
      ['Total enviados', 'total'],
      ['Particulares', 'particular'],
      ['Compradores', 'comprador'],
      ['Primer contacto', 'primer_contacto'],
      ['Seguimiento', 'seguimiento'],
      ['Avisos inmueble', 'piso_aviso'],
      ['José', 'jose'],
      ['Javier', 'javier'],
      ['Alfredo', 'alfredo'],
    ];
    const head = periods.map((p) => `<th>${esc(PERIODO_LABEL[p])}</th>`).join('');
    const body = metricRows
      .map(([lab, key]) => {
        const cells = periods.map((p) => `<td>${desglose[p]?.[key] ?? 0}</td>`).join('');
        return `<tr><th scope="row" style="text-align:left;font-weight:600">${esc(lab)}</th>${cells}</tr>`;
      })
      .join('');
    return `<div class="nh-est-table-wrap" style="max-height:none;margin:.5rem 0 0">
      <table class="adm-table" style="font-size:.76rem;width:100%">
        <thead><tr><th></th>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  function bodyWhatsapp(data) {
    const wa = data.wa_volume;
    if (!wa || wa.ok === false) {
      return `<div class="nh-est-card" style="border-color:color-mix(in srgb,var(--gold) 35%,var(--border))">
        <h4>WhatsApp enviados</h4>
        <p class="text-muted" style="font-size:.75rem;margin:0">No se pudo cargar${wa?.error ? `: ${esc(wa.error)}` : ''}.</p>
      </div>`;
    }
    const p = wa.periodos || {};
    const emb = wa.embudo_captacion_wa || {};
    const note = esc(wa.definicion || '');
    return `
      <p class="text-muted" style="font-size:.76rem;line-height:1.45;margin:0 0 .65rem">
        Métrica principal: <strong>mensajes WhatsApp enviados</strong> (deduplicados, misma lógica que Bots → Contactos WA).
        ${wa.encolados_ahora ? `<span style="color:var(--orange)"> ${wa.encolados_ahora} en cola ahora (no cuentan).</span>` : ''}
        <button type="button" class="adm-btn adm-btn-gold adm-btn-sm" id="bot-est-go-wa" style="margin-left:.5rem">Abrir Contactos WA</button>
      </p>
      <div class="nh-est-grid" style="margin-bottom:.65rem">
        <div class="nh-est-kpi"><strong>${p.hoy ?? 0}</strong><span>WA hoy</span></div>
        <div class="nh-est-kpi"><strong>${p.semana ?? 0}</strong><span>WA semana</span></div>
        <div class="nh-est-kpi"><strong>${p.mes ?? 0}</strong><span>WA mes</span></div>
        <div class="nh-est-kpi"><strong>${p.anio ?? 0}</strong><span>WA año</span></div>
      </div>
      <div class="nh-est-card">
        <h4>Captación: import → teléfono → 1.er WA → seguimientos</h4>
        <p class="text-muted" style="font-size:.7rem;margin:0 0 .35rem;line-height:1.45">
          <strong>Importados</strong> = altas Kelify/Telegram en el periodo.
          <strong>Con teléfono</strong> = ficha con móvil válido (9+ dígitos); pueden recibir WA.
          <strong>1.er WA</strong> = mensaje clasificado primer contacto al propietario (bots José/Javier).
          Los seguimientos cuentan cada mensaje WA de tipo seguimiento en el periodo.
        </p>
        ${waPipelineTableHtml(wa.pipeline_importacion)}
      </div>
      <div class="nh-est-card">
        <h4>Desglose mensajes WA por periodo (${esc(wa.timezone || 'Europe/Madrid')})</h4>
        <p class="text-muted" style="font-size:.7rem;margin:0 0 .35rem">${note}</p>
        ${waDesgloseTableHtml(wa.desglose)}
      </div>
      <div class="nh-est-card">
        <h4>Embudo captación vía WA (año · Kelify/Telegram)</h4>
        <p class="text-muted" style="font-size:.7rem;margin:0 0 .5rem">
          Particulares con al menos un WA enviado este año vs estado actual en panel.
        </p>
        <div class="nh-est-grid">
          <div class="nh-est-kpi"><strong>${emb.particulares_con_wa_anio ?? 0}</strong><span>Con WA (año)</span></div>
          <div class="nh-est-kpi"><strong>${emb.con_primer_wa_anio ?? 0}</strong><span>Con primer WA</span></div>
          <div class="nh-est-kpi"><strong>${emb.estado_captado ?? 0}</strong><span>Ahora captados</span></div>
          <div class="nh-est-kpi"><strong>${emb.estado_contactado_o_mas ?? 0}</strong><span>Contactado+</span></div>
          <div class="nh-est-kpi"><strong>${emb.tasa_captado_pct != null ? emb.tasa_captado_pct + '%' : '—'}</strong><span>Captados ÷ con WA</span></div>
          <div class="nh-est-kpi"><strong>${emb.tasa_captado_sobre_primer_wa_pct != null ? emb.tasa_captado_sobre_primer_wa_pct + '%' : '—'}</strong><span>Captados ÷ primer WA</span></div>
        </div>
      </div>
      <div class="nh-est-card">
        <h4>WA enviados (últimos días)</h4>
        <div class="nh-est-bars">${barsHtml(wa.chart_diario || [])}</div>
        <h4 style="font-size:.85rem;margin:.85rem 0 .45rem">WA enviados (12 meses)</h4>
        <div class="nh-est-bars">${barsHtml(wa.chart_mensual || [])}</div>
      </div>`;
  }

  function bodyResumen(data) {
    const k = data.kpis || {};
    const pa = k.por_agente || {};
    const modoLabel = _botEstMode === 'mes' ? 'mensual' : _botEstMode === 'sem' ? 'semanal' : 'diario';
    const emb = data.embudo?.kpis || {};
    const conv = emb.conversion_captado_sobre_permiten;
    return `
      <p class="text-muted" style="font-size:.76rem;line-height:1.45;margin:0 0 .65rem;border-left:3px solid var(--orange);padding-left:.55rem">
        <strong>Legacy:</strong> filas de actividad en BD (eventos, seguimientos, notas). No equivale a WhatsApp enviados.
        Usa la pestaña <strong>WhatsApp (mensajes reales)</strong> para el volumen operativo.
      </p>
      <p class="text-muted" style="font-size:.76rem;line-height:1.45;margin:0 0 .65rem">
        <strong>José</strong> y <strong>Javier</strong> comparten captación (Kelify/Telegram en BD solo firma José; Javier cuenta en filas VPS o texto «Soy Javier»).
        <strong>Alfredo</strong> = compradores.
      </p>
      <div class="nh-est-grid" style="margin-bottom:.65rem">
        <div class="nh-est-kpi"><strong>${pa.jose ?? 0}</strong><span>⚡ José (filas)</span></div>
        <div class="nh-est-kpi"><strong>${pa.javier ?? 0}</strong><span>📞 Javier (filas)</span></div>
        <div class="nh-est-kpi"><strong>${pa.alfredo ?? 0}</strong><span>🤖 Alfredo (filas)</span></div>
        <div class="nh-est-kpi"><strong>${k.captados_javier ?? 0}</strong><span>Captados · Javier</span></div>
      </div>
      <div class="nh-est-grid">
        <div class="nh-est-kpi"><strong>${k.total ?? 0}</strong><span>Contactos (ventana)</span></div>
        <div class="nh-est-kpi"><strong>${k.hoy ?? 0}</strong><span>Hoy</span></div>
        <div class="nh-est-kpi"><strong>${k.semana ?? 0}</strong><span>Esta semana</span></div>
        <div class="nh-est-kpi"><strong>${k.mes ?? 0}</strong><span>Este mes</span></div>
        <div class="nh-est-kpi"><strong>${emb.pisos_captados ?? 0}</strong><span>Captados / <strong>${emb.propietarios_permiten ?? 0}</strong> permiten entrada</span></div>
        <div class="nh-est-kpi"><strong>${conv != null ? conv + '%' : '—'}</strong><span>Ratio captado ÷ permiten trabajar</span></div>
        <div class="nh-est-kpi"><strong>${k.primer_contacto ?? 0}</strong><span>Primeros contactos</span></div>
        <div class="nh-est-kpi"><strong>${k.seguimiento ?? 0}</strong><span>Seguimientos</span></div>
        <div class="nh-est-kpi"><strong>${(k.comprador ?? 0) + (k.comprador_seguimiento ?? 0)}</strong><span>Compradores (contactos)</span></div>
      </div>
      <div class="nh-est-card">
        <h4>Todos los contactos (${modoLabel})</h4>
        <p class="text-muted" style="font-size:.7rem;margin:0 0 .4rem">Filas de actividad (eventos + legacy); no equivale a WhatsApp enviados.</p>
        <div class="nh-est-bars">${barsHtml(data.chart || [])}</div>
        <p class="nh-est-seg">${esc(data.segmentTxt || '')}</p>
      </div>`;
  }

  function bodyCaptacion(data) {
    const e = data.embudo || {};
    const k = e.kpis || {};
    const st = e.por_estado_bot || {};
    const charts = e.charts || {};
    const modoLabel = _botEstMode === 'mes' ? 'mensual' : _botEstMode === 'sem' ? 'semanal' : 'diario';
    return `
      <p class="text-muted" style="font-size:.78rem;margin:0 0 .85rem">${esc(e.resumen_txt || '')}</p>
      <div class="nh-est-grid">
        <div class="nh-est-kpi"><strong>${k.primeras_captaciones ?? 0}</strong><span>Primeras captaciones (Kelify/Telegram)</span></div>
        <div class="nh-est-kpi"><strong>${k.primeros_contactos_unicos ?? 0}</strong><span>Primeros contactos (pisos únicos)</span></div>
        <div class="nh-est-kpi"><strong>${k.pasaron_contactado ?? 0}</strong><span>En estado contactado+</span></div>
        <div class="nh-est-kpi"><strong>${k.propietarios_permiten ?? 0}</strong><span>Permiten visita / colaborar</span></div>
        <div class="nh-est-kpi"><strong>${k.pisos_captados ?? 0}</strong><span>Pisos captados</span></div>
        <div class="nh-est-kpi"><strong>${k.conversion_captado_sobre_permiten != null ? k.conversion_captado_sobre_permiten + '%' : '—'}</strong><span>Captados ÷ permiten</span></div>
        <div class="nh-est-kpi"><strong>${k.conversion_captado_sobre_captaciones != null ? k.conversion_captado_sobre_captaciones + '%' : '—'}</strong><span>Captados ÷ primeras captaciones</span></div>
      </div>
      <div class="nh-est-card">
        <h4>Embudo actual (fichas bot · Kelify/Telegram) — ${st.total ?? 0} total</h4>
        <div class="nh-est-grid" style="margin-bottom:.5rem">
          <div class="nh-est-kpi"><strong>${st.nuevo ?? 0}</strong><span>Nuevo</span></div>
          <div class="nh-est-kpi"><strong>${st.contactado ?? 0}</strong><span>Contactado</span></div>
          <div class="nh-est-kpi"><strong>${st.visita ?? 0}</strong><span>Visita</span></div>
          <div class="nh-est-kpi"><strong>${st.negociacion ?? 0}</strong><span>Negociación</span></div>
          <div class="nh-est-kpi"><strong>${st.captado ?? 0}</strong><span>Captado</span></div>
          <div class="nh-est-kpi"><strong>${st.descartado ?? 0}</strong><span>Descartado</span></div>
        </div>
        <h4 style="font-size:.85rem;margin:.75rem 0 .45rem">Nuevas captaciones (${modoLabel})</h4>
        <div class="nh-est-bars">${barsHtml(charts.primer_captacion || [])}</div>
        <h4 style="font-size:.85rem;margin:.75rem 0 .45rem">Propietarios que permiten (eventos/estado) · ${modoLabel}</h4>
        <div class="nh-est-bars">${barsHtml(charts.permiten || [])}</div>
        <h4 style="font-size:.85rem;margin:.75rem 0 .45rem">Captados · ${modoLabel}</h4>
        <div class="nh-est-bars">${barsHtml(charts.captados || [])}</div>
      </div>`;
  }

  function bodyAlfredo(data) {
    const a = data.alfredo || {};
    const k = a.kpis || {};
    const chart =
      _botEstAlfredoChart === 'altas' ? a.chart_altas || [] : a.chart_contactos || [];
    const modoLabel = _botEstMode === 'mes' ? 'mensual' : _botEstMode === 'sem' ? 'semanal' : 'diario';
    return `
      <div class="nh-est-grid">
        <div class="nh-est-kpi"><strong>${k.contactos_semana ?? 0}</strong><span>Contactos esta semana</span></div>
        <div class="nh-est-kpi"><strong>${k.contactos_mes ?? 0}</strong><span>Contactos este mes</span></div>
        <div class="nh-est-kpi"><strong>${k.altas_semana ?? 0}</strong><span>Altas comprador · semana</span></div>
        <div class="nh-est-kpi"><strong>${k.altas_mes ?? 0}</strong><span>Altas comprador · mes</span></div>
        <div class="nh-est-kpi"><strong>${k.seguimientos ?? 0}</strong><span>Seguimientos en notas</span></div>
        <div class="nh-est-kpi"><strong>${k.consultas_gestion ?? 0}</strong><span>«Trabajó el pedido» / compatibles</span></div>
        <div class="nh-est-kpi"><strong>${k.wa_comprador ?? 0}</strong><span>WhatsApp comprador</span></div>
        <div class="nh-est-kpi"><strong>${k.compradores_unicos ?? 0}</strong><span>Compradores distintos en ventana</span></div>
      </div>
      <div class="nh-est-tools" style="margin-bottom:.5rem">
        <div class="nh-est-pills">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstAlfredoChart === 'contactos' ? ' active' : ''}" data-bot-alf-chart="contactos">Contactos</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_botEstAlfredoChart === 'altas' ? ' active' : ''}" data-bot-alf-chart="altas">Altas</button>
        </div>
      </div>
      <div class="nh-est-card">
        <h4>Alfredo — ${_botEstAlfredoChart === 'altas' ? 'altas comprador' : 'contactos comprador'} (${modoLabel})</h4>
        <div class="nh-est-bars">${barsHtml(chart)}</div>
      </div>`;
  }

  function bindTools(root, data) {
    root.querySelectorAll('[data-bot-est-view]').forEach((btn) => {
      btn.onclick = () => {
        _botEstView = btn.dataset.botEstView || 'whatsapp';
        if (_botEstView === 'alfredo') _botEstTableAgent = _botEstTableAgent || '';
        render(root, data);
      };
    });
    root.querySelectorAll('[data-bot-est-mode]').forEach((btn) => {
      btn.onclick = () => {
        _botEstMode = btn.dataset.botEstMode || 'mes';
        loadBotEstadisticas(true);
      };
    });
    root.querySelectorAll('[data-bot-alf-chart]').forEach((btn) => {
      btn.onclick = () => {
        _botEstAlfredoChart = btn.dataset.botAlfChart || 'contactos';
        render(root, data);
      };
    });
    root.querySelector('#bot-est-api-days')?.addEventListener('change', (e) => {
      _botEstDays = Number(e.target.value) || 90;
      _botEstPayload = null;
      loadBotEstadisticas(true);
    });
    root.querySelector('#bot-est-refresh')?.addEventListener('click', () => {
      _botEstPayload = null;
      loadBotEstadisticas(true);
    });
    const fam = root.querySelector('#bot-est-fam');
    const ag = root.querySelector('#bot-est-agent');
    const td = root.querySelector('#bot-est-tdays');
    if (fam)
      fam.onchange = () => {
        _botEstTableFamilia = fam.value;
        render(root, data);
      };
    if (ag)
      ag.onchange = () => {
        _botEstTableAgent = ag.value;
        render(root, data);
      };
    if (td)
      td.onchange = () => {
        _botEstTableDays = td.value;
        render(root, data);
      };
    root.querySelector('#bot-est-go-wa')?.addEventListener('click', () => {
      document.querySelector('.adm-nav-item[data-bots-nav="wa"]')?.click();
    });
    bindRowClicks(root);
  }

  function render(root, data) {
    const vpsNote = data.fuentes?.captador_eventos
      ? `${data.fuentes.eventos_count || 0} eventos VPS en ventana`
      : 'Sin eventos VPS — particulares/compradores legacy';

    let body = '';
    if (_botEstView === 'whatsapp') body = bodyWhatsapp(data);
    else if (_botEstView === 'captacion') body = bodyCaptacion(data);
    else if (_botEstView === 'alfredo') body = bodyAlfredo(data);
    else body = bodyResumen(data);

    const tableView =
      _botEstView === 'legacy' ? 'resumen' : _botEstView === 'whatsapp' ? null : _botEstView;
    const tableRows = tableView ? filterTableRows(data.rows || [], tableView) : [];
    const tableCard =
      tableView == null
        ? `<div class="nh-est-card" style="margin-top:1rem">
        <p class="text-muted" style="font-size:.78rem;margin:0">
          Listado mensaje a mensaje en <strong>Bots → Contactos WA</strong> (botón arriba).
        </p>
      </div>`
        : `<div class="nh-est-card" style="margin-top:1rem">
        <h4>Detalle · ${esc(VIEW_LABEL[_botEstView] || '')}</h4>
        <p class="text-muted" style="font-size:.72rem;margin:0 0 .5rem">Pulsa una fila para abrir la ficha del cliente (estado, seguimientos y comentarios).</p>
        ${filtersHtml(tableRows)}
        ${tableHtml(tableRows)}
      </div>`;

    root.innerHTML =
      toolsHtml() +
      `<p class="text-muted" style="font-size:.72rem;margin:.5rem 0 .75rem">${esc(vpsNote)}</p>` +
      body +
      `<div class="nh-est-card" style="margin-top:1rem" id="bots-excepciones-card">
        <h4>Excepciones y cola (solo mirar)</h4>
        <div id="bots-excepciones"></div>
      </div>
      <div class="nh-est-card" style="margin-top:1rem" id="bots-fichas-rotas-card">
        <h4>Calidad de datos · compradores</h4>
        <div id="bots-fichas-rotas"></div>
      </div>
      ${tableCard}`;

    bindTools(root, data);
    window.nhLoadBotsExcepciones?.(document.getElementById('bots-excepciones'));
    window.nhLoadBotsFichasRotas?.(document.getElementById('bots-fichas-rotas'));
  }

  async function loadBotEstadisticas(force) {
    const root = document.getElementById('bots-panel-estadisticas');
    if (!root) return;
    if (!force && _botEstPayload) {
      render(root, _botEstPayload);
      return;
    }
    root.innerHTML = '<p class="text-muted">Cargando estadísticas bots…</p>';
    try {
      _botEstPayload = await adminPost('admin-bot-estadisticas', {
        days: _botEstDays,
        chartMode: _botEstMode,
      });
      render(root, _botEstPayload);
    } catch (e) {
      root.innerHTML = `<p style="color:var(--orange);font-size:.85rem">${esc(e.message)}</p>`;
    }
  }

  window.nhLoadBotEstadisticas = loadBotEstadisticas;
})();