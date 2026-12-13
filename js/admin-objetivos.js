/**
 * Panel · Objetivos comerciales (debajo de Estadísticas)
 */
(function () {
  const META = {
    visitas: 45,
    adquisiciones: 10,
    reservas: 4,
    cierre: 1,
    leads_vendedor: 5,
    escrituracion: 1,
    honorarios_eur: 5000,
  };

  const META_ROWS = [
    { key: 'visitas', label: 'Visitas (agenda)', meta: META.visitas, source: 'Visitas · citas a compradores' },
    { key: 'adquisiciones', label: 'Adquisiciones', meta: META.adquisiciones, source: 'Visitas · valoración propietario' },
    { key: 'reservas', label: 'Reservas', meta: META.reservas, source: 'Operaciones · fase Reserva' },
    { key: 'cierre', label: 'Cierres (arras)', meta: META.cierre, source: 'Operaciones · fase Arras' },
    { key: 'leads_vendedor', label: 'Leads vendedor', meta: META.leads_vendedor, source: 'Leads venta NH (formulario o manual NuevaHabitat; sin Livendia/Gestor Hogar)' },
    { key: 'escrituracion', label: 'Escrituraciones', meta: META.escrituracion, source: 'Operaciones · fase Escriturado' },
    {
      key: 'honorarios_eur',
      label: 'Honorarios',
      meta: META.honorarios_eur,
      source: 'Operaciones · importes cobrados (fecha de pago)',
      euro: true,
    },
  ];

  let _objView = 'mes';
  let _objPeriod = '';

  function injectStyles() {
    if (document.getElementById('nh-obj-styles')) return;
    const s = document.createElement('style');
    s.id = 'nh-obj-styles';
    s.textContent = `
      .nh-obj-wrap{display:flex;flex-direction:column;gap:1rem}
      .nh-obj-card{padding:1rem 1.1rem;border:1px solid rgba(184,147,106,.28);border-radius:10px;background:rgba(0,0,0,.2)}
      .nh-obj-card h3{margin:0 0 .25rem;font-size:1rem;color:var(--gold,#b8936a)}
      .nh-obj-card h4{margin:0 0 .65rem;font-size:.88rem;color:#e5e7eb}
      .nh-obj-meta-table{width:100%;border-collapse:collapse;font-size:.78rem}
      .nh-obj-meta-table th,.nh-obj-meta-table td{padding:.45rem .55rem;text-align:left;border-bottom:1px solid rgba(255,255,255,.06)}
      .nh-obj-meta-table th{color:var(--muted,#9ca3af);font-weight:500}
      .nh-obj-meta-table td:last-child{color:var(--muted)}
      .nh-obj-tools{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.75rem 0 1rem}
      .nh-obj-compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem;margin-bottom:.5rem}
      .nh-obj-col h4{margin:0 0 .6rem;font-size:.85rem;color:#e5e7eb}
      .nh-obj-row{display:grid;grid-template-columns:minmax(120px,1.3fr) minmax(64px,auto) 1fr 42px;gap:.45rem;align-items:center;margin-bottom:.5rem;font-size:.78rem}
      .nh-obj-row strong{font-weight:600}
      .nh-obj-bar-wrap{height:8px;background:rgba(255,255,255,.08);border-radius:4px;overflow:hidden}
      .nh-obj-bar{height:100%;border-radius:4px;background:linear-gradient(90deg,rgba(184,147,106,.95),rgba(184,147,106,.45));max-width:100%}
      .nh-obj-bar.ok{background:linear-gradient(90deg,#4ade80,#22c55e)}
      .nh-obj-pct{text-align:right;font-size:.72rem;color:var(--muted,#9ca3af)}
      .nh-obj-foot{font-size:.7rem;color:var(--muted);margin-top:.75rem;line-height:1.45}
      .nh-obj-live-badge{font-size:.72rem;color:#4ade80;margin-left:.35rem}
    `;
    document.head.appendChild(s);
  }

  function fmtEuro(n) {
    return `${Number(n || 0).toLocaleString('es-ES')} €`;
  }

  function fmtMeta(row, view) {
    const n = view === 'trimestre' ? row.meta * 3 : row.meta;
    return row.euro ? fmtEuro(n) : String(n);
  }

  function metaTargetsTable(view) {
    const trimNote = view === 'trimestre' ? ' (×3 en vista trimestre)' : '';
    const body = META_ROWS.map(
      (r) =>
        `<tr><td><strong>${r.label}</strong></td><td>${r.euro ? fmtEuro(r.meta) : r.meta} / mes${trimNote}</td><td>${r.source}</td></tr>`,
    ).join('');
    return `<table class="nh-obj-meta-table"><thead><tr><th>Indicador</th><th>Meta</th><th>Origen del dato</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  function ymKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function parseInstant(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function monthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  }

  function quarterKey(d) {
    const q = Math.floor(d.getMonth() / 3) + 1;
    return `${d.getFullYear()}-Q${q}`;
  }

  function prevMonth(ym) {
    const [y, m] = ym.split('-').map(Number);
    return ymKey(new Date(y, m - 2, 1));
  }

  function inYm(iso, ym) {
    const d = parseInstant(iso);
    return d && ymKey(d) === ym;
  }

  function inQuarter(iso, qk) {
    const d = parseInstant(iso);
    if (!d) return false;
    return quarterKey(d) === qk;
  }

  function inPeriod(iso, view, period) {
    if (view === 'trimestre') return inQuarter(iso, period);
    return inYm(iso, period);
  }

  function metaForPeriod(key, view) {
    const base = META[key];
    return view === 'trimestre' ? base * 3 : base;
  }

  function visitaNotas(v) {
    return String(v?.notas || '');
  }

  function visitaEsAdquisicion(v) {
    if (v.estado === 'cancelada') return false;
    const t = visitaNotas(v).toUpperCase();
    return /VALORACI(O|Ó)N/.test(t) && /PROPIETARIO/.test(t);
  }

  function visitaEsAgenda(v) {
    if (v.estado === 'cancelada') return false;
    if (visitaEsAdquisicion(v)) return false;
    const t = visitaNotas(v).toUpperCase();
    if (/VISITA\s+PI(SO)?/i.test(visitaNotas(v))) return true;
    if (/CLIENTE|NH-\d{4}-\d+/i.test(visitaNotas(v))) return true;
    if (v.tipo_solicitud === 'visita' && (v.inmueble_id || /VISITA/.test(t))) return true;
    return false;
  }

  window.nhVisitaEsAdquisicion = visitaEsAdquisicion;
  window.nhVisitaEsAgenda = visitaEsAgenda;

  function countVisitas(rows, pred, view, period) {
    return rows.filter((v) => pred(v) && inPeriod(v.fecha_hora, view, period)).length;
  }

  function countLeadsVendedor(leads, view, period) {
    const nhFn = window.isNhVendedorLeadForMetrics;
    let rows = leads || [];
    return rows.filter((l) => {
      if (typeof nhFn === 'function') {
        if (!nhFn(l)) return false;
      } else if (typeof window.leadSegment === 'function' && window.leadSegment(l) !== 'vendedor') {
        return false;
      }
      return inPeriod(l.created_at || l.updated_at, view, period);
    }).length;
  }

  function normalizeCierre(v) {
    const raw = String(v?.estado_cierre || 'pendiente').toLowerCase();
    return ['pendiente', 'arras', 'reserva', 'escriturado'].includes(raw) ? raw : 'pendiente';
  }

  function countOperacionesCierre(vendedores, estado, view, period) {
    return (vendedores || []).filter((v) => {
      if (normalizeCierre(v) !== estado) return false;
      return inPeriod(v.updated_at || v.created_at, view, period);
    }).length;
  }

  function sumHonorariosCobrados(vendedores, view, period) {
    let sum = 0;
    for (const v of vendedores || []) {
      const modo = v.honorarios_pago_por || 'vendedor';
      const comp = v.comprador;
      const vAmt = Number(v.honorarios) || 0;
      const cAmt = comp ? Number(comp.honorarios) : Number(v.honorarios_comprador) || 0;

      const add = (amount, paid, at) => {
        if (paid && inPeriod(at, view, period)) sum += Number(amount) || 0;
      };

      if (modo === 'exento') continue;
      if (modo === 'comprador') {
        add(cAmt, comp ? comp.honorarios_pagado : v.honorarios_pagado, comp?.honorarios_pagado_at || v.honorarios_pagado_at);
      } else if (modo === 'ambos') {
        add(vAmt, v.honorarios_pagado, v.honorarios_pagado_at);
        if (comp) add(comp.honorarios, comp.honorarios_pagado, comp.honorarios_pagado_at);
      } else if (modo === 'personalizado' && vAmt > 0 && cAmt > 0) {
        add(vAmt, v.honorarios_pagado, v.honorarios_pagado_at);
        if (comp) add(comp.honorarios, comp.honorarios_pagado, comp.honorarios_pagado_at);
      } else if (modo === 'personalizado' && vAmt === 0 && cAmt > 0) {
        add(cAmt, comp?.honorarios_pagado || v.honorarios_pagado, comp?.honorarios_pagado_at || v.honorarios_pagado_at);
      } else {
        add(vAmt, v.honorarios_pagado, v.honorarios_pagado_at);
      }
    }
    return Math.round(sum);
  }

  function buildMetrics(data, view, period) {
    const visitas = data.visitas || [];
    return {
      visitas: countVisitas(visitas, visitaEsAgenda, view, period),
      adquisiciones: countVisitas(visitas, visitaEsAdquisicion, view, period),
      reservas: countOperacionesCierre(data.vendedores, 'reserva', view, period),
      cierre: countOperacionesCierre(data.vendedores, 'arras', view, period),
      leads_vendedor: countLeadsVendedor(data.leads, view, period),
      escrituracion: countOperacionesCierre(data.vendedores, 'escriturado', view, period),
      honorarios_eur: sumHonorariosCobrados(data.vendedores, view, period),
    };
  }

  function rowHtml(label, actual, meta, hint, opts = {}) {
    const isEuro = !!opts.euro;
    const actualDisp = isEuro ? fmtEuro(actual) : String(actual);
    const metaDisp = isEuro ? fmtEuro(meta) : String(meta);
    const pct = meta > 0 ? Math.round((actual / meta) * 100) : 0;
    const w = meta > 0 ? Math.min(100, Math.round((actual / meta) * 100)) : 0;
    const ok = actual >= meta;
    return `<div class="nh-obj-row" title="${hint || ''}">
      <strong>${label}</strong>
      <span>${actualDisp} / ${metaDisp}</span>
      <div class="nh-obj-bar-wrap"><div class="nh-obj-bar${ok ? ' ok' : ''}" style="width:${w}%"></div></div>
      <span class="nh-obj-pct">${pct}%</span>
    </div>`;
  }

  function columnHtml(title, metrics, view) {
    const lines = [
      rowHtml('Visitas', metrics.visitas, metaForPeriod('visitas', view), 'Agenda · visitas a compradores'),
      rowHtml('Adquisiciones', metrics.adquisiciones, metaForPeriod('adquisiciones', view), 'Valoración · propietarios'),
      rowHtml('Reservas', metrics.reservas, metaForPeriod('reservas', view), 'Operaciones · Reserva'),
      rowHtml('Cierres (arras)', metrics.cierre, metaForPeriod('cierre', view), 'Operaciones · Arras'),
      rowHtml('Leads vendedor', metrics.leads_vendedor, metaForPeriod('leads_vendedor', view), 'Solo captación venta Nueva Hábitat'),
      rowHtml('Escrituraciones', metrics.escrituracion, metaForPeriod('escrituracion', view), 'Operaciones · Escriturado'),
      rowHtml('Honorarios cobrados', metrics.honorarios_eur, metaForPeriod('honorarios_eur', view), 'Pagos marcados en Operaciones', { euro: true }),
    ];
    return `<div class="nh-obj-col"><h4>${title}</h4>${lines.join('')}</div>`;
  }

  const VEND_SELECT =
    'id,estado_cierre,updated_at,created_at,honorarios,honorarios_comprador,honorarios_pago_por,honorarios_pagado,honorarios_pagado_at,comprador:compradores(id,honorarios,honorarios_pagado,honorarios_pagado_at)';

  async function fetchData() {
    let leads = window._leadsData || [];
    if (!leads.length && typeof window.fetchAdminLeads === 'function') {
      try {
        const p = await window.fetchAdminLeads({ limit: 2000 });
        leads = p.data || [];
        window._leadsData = leads;
      } catch (e) {
        console.warn('objetivos leads', e);
      }
    }

    let visitas = [];
    if (typeof window.fetchAdminVisitas === 'function') {
      try {
        const p = await window.fetchAdminVisitas({ syncCalendar: false });
        visitas = p.data || [];
      } catch (e) {
        console.warn('objetivos visitas', e);
      }
    }

    let vendedores = window._vendData || [];
    if ((!vendedores.length || !vendedores[0]?.honorarios_pago_por) && window.nhSupabase) {
      let { data, error } = await window.nhSupabase.from('vendedores').select(VEND_SELECT);
      if (error && /estado_cierre/.test(error.message || '')) {
        ({ data, error } = await window.nhSupabase.from('vendedores').select(
          'id,updated_at,created_at,honorarios,honorarios_comprador,honorarios_pago_por,honorarios_pagado,honorarios_pagado_at,comprador:compradores(id,honorarios,honorarios_pagado,honorarios_pagado_at)',
        ));
      }
      if (!error) vendedores = data || [];
    }

    return { leads, visitas, vendedores };
  }

  function periodOptions(view) {
    const now = new Date();
    const opts = [];
    if (view === 'trimestre') {
      for (let i = 0; i < 6; i++) {
        opts.push(quarterKey(new Date(now.getFullYear(), now.getMonth() - i * 3, 1)));
      }
    } else {
      for (let i = 0; i < 18; i++) {
        opts.push(ymKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
      }
    }
    return [...new Set(opts)];
  }

  function periodLabel(view, period) {
    if (view === 'trimestre') {
      const [, q] = period.split('-Q');
      const y = period.split('-')[0];
      return `T${q} ${y}`;
    }
    return monthLabel(period);
  }

  async function renderObjetivos(root) {
    injectStyles();
    root.innerHTML = '<p class="text-muted">Cargando objetivos…</p>';
    const data = await fetchData();
    const nowYm = ymKey(new Date());
    if (!_objPeriod) _objPeriod = _objView === 'trimestre' ? quarterKey(new Date()) : nowYm;

    const periods = periodOptions(_objView);
    if (!periods.includes(_objPeriod)) _objPeriod = periods[0];

    let prevPeriod;
    const curPeriod = _objPeriod;
    if (_objView === 'mes') {
      prevPeriod = prevMonth(curPeriod);
    } else {
      const [y, q] = curPeriod.split('-Q').map(Number);
      const prevQ = q === 1 ? { y: y - 1, q: 4 } : { y, q: q - 1 };
      prevPeriod = `${prevQ.y}-Q${prevQ.q}`;
    }

    const prevM = buildMetrics(data, _objView, prevPeriod);
    const curM = buildMetrics(data, _objView, curPeriod);
    const isLiveMonth = _objView === 'mes' && curPeriod === nowYm;
    const liveTag = isLiveMonth ? '<span class="nh-obj-live-badge">· en curso</span>' : '';

    const periodOpts = periods
      .map((p) => `<option value="${p}"${p === _objPeriod ? ' selected' : ''}>${periodLabel(_objView, p)}</option>`)
      .join('');

    root.innerHTML = `
      <div class="nh-obj-card">
        <h3>Metas del equipo</h3>
        <p class="text-muted" style="font-size:.78rem;margin:0 0 .75rem">Objetivos mensuales de referencia. En vista trimestral el avance compara contra el triple.</p>
        ${metaTargetsTable(_objView)}
      </div>
      <div class="nh-obj-card">
        <h3>Avance${liveTag}</h3>
        <p class="text-muted" style="font-size:.78rem;margin:0">Resultados automáticos: mes anterior frente al periodo seleccionado. Pulsa <strong>Actualizar</strong> para refrescar en tiempo real.</p>
        <div class="nh-obj-tools">
          <div class="nh-est-pills">
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_objView === 'mes' ? ' active' : ''}" data-obj-view="mes">Por mes</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm${_objView === 'trimestre' ? ' active' : ''}" data-obj-view="trimestre">Por trimestre</button>
          </div>
          <label class="text-muted" style="font-size:.78rem">Periodo:
            <select id="obj-period" class="adm-control">${periodOpts}</select>
          </label>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="obj-refresh">Actualizar</button>
        </div>
        <div class="nh-obj-compare">
          ${columnHtml(`${_objView === 'trimestre' ? 'Trimestre anterior' : 'Mes anterior'} · ${periodLabel(_objView, prevPeriod)}`, prevM, _objView)}
          ${columnHtml(`${_objView === 'trimestre' ? 'Trimestre' : 'Mes'} · ${periodLabel(_objView, curPeriod)}${isLiveMonth ? ' (actual)' : ''}`, curM, _objView)}
        </div>
        <p class="nh-obj-foot">Honorarios: suma de importes con pago confirmado en Operaciones dentro del periodo (vendedor y/o comprador). Fases operación: fecha <code>updated_at</code> al cambiar Cierre. Visitas: fecha de la cita.</p>
      </div>`;

    root.querySelectorAll('[data-obj-view]').forEach((btn) => {
      btn.onclick = () => {
        _objView = btn.dataset.objView === 'trimestre' ? 'trimestre' : 'mes';
        _objPeriod = '';
        renderObjetivos(root);
      };
    });
    root.querySelector('#obj-period')?.addEventListener('change', (ev) => {
      _objPeriod = ev.target.value;
      renderObjetivos(root);
    });
    root.querySelector('#obj-refresh')?.addEventListener('click', () => {
      window._leadsData = [];
      window._vendData = [];
      renderObjetivos(root);
    });
  }

  async function refreshDashObjetivosTeaser() {
    const el = document.getElementById('dash-objetivos-teaser');
    if (!el) return;
    try {
      const data = await fetchData();
      const nowYm = ymKey(new Date());
      const m = buildMetrics(data, 'mes', nowYm);
      const meta = (k) => META[k];
      const line = (label, actual, target, euro) => {
        const a = euro ? fmtEuro(actual) : String(actual);
        const t = euro ? fmtEuro(target) : String(target);
        return `<span style="display:inline-block;margin:.15rem .5rem .15rem 0;font-size:.76rem"><strong>${label}</strong> ${a} / ${t}</span>`;
      };
      el.innerHTML = `<p style="font-size:.78rem;margin:0 0 .5rem;line-height:1.55">Avance de <strong>${monthLabel(nowYm)}</strong> (resumen). <button type="button" class="dash-panel-link" style="border:0;background:0;padding:0;cursor:pointer" onclick="switchSection('objetivos')">Abrir Objetivos →</button></p>
        <div>${line('Visitas', m.visitas, meta.visitas, false)}${line('Adquis.', m.adquisiciones, meta.adquisiciones, false)}${line('Honorarios', m.honorarios_eur, meta.honorarios_eur, true)}</div>`;
    } catch (e) {
      console.warn('dash objetivos teaser', e);
    }
  }

  window.loadObjetivos = async function () {
    const root = document.getElementById('objetivos-root');
    if (!root) return;
    await renderObjetivos(root);
  };

  const origDash = window.loadDashboard;
  if (typeof origDash === 'function' && !origDash.__nhObjTeaser) {
    window.loadDashboard = async function () {
      await origDash();
      refreshDashObjetivosTeaser();
    };
    window.loadDashboard.__nhObjTeaser = true;
  }
})();