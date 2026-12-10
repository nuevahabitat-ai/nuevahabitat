/**
 * Panel · Visitas → Estadísticas (productividad por piso)
 */
(function () {
  let _range = '12m';

  function injectStyles() {
    if (document.getElementById('nh-visitas-est-styles')) return;
    const s = document.createElement('style');
    s.id = 'nh-visitas-est-styles';
    s.textContent = `
      .nh-vst-est-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.75rem;margin:1rem 0 1.25rem}
      .nh-vst-est-card{margin-bottom:1rem;padding:1rem;border:1px solid rgba(184,147,106,.2);border-radius:10px;background:rgba(0,0,0,.18)}
      .nh-vst-est-card h4{margin:0 0 .65rem;font-size:.92rem;color:var(--gold,#b8936a)}
      .nh-vst-est-tools{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-bottom:.5rem}
      .nh-vst-est-bars{display:flex;align-items:flex-end;gap:.35rem;min-height:100px;padding:.35rem 0;overflow-x:auto}
      .nh-vst-est-bar-col{flex:1 1 0;min-width:36px;max-width:56px;display:flex;flex-direction:column;align-items:center;gap:.25rem}
      .nh-vst-est-bar{width:100%;max-width:40px;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg,rgba(184,147,106,.9),rgba(184,147,106,.35));min-height:3px}
      .nh-vst-est-bar-lbl{font-size:.6rem;color:var(--muted);text-align:center;line-height:1.1}
      .nh-vst-est-bar-n{font-size:.68rem;font-weight:600}
      .nh-vst-est-table{width:100%;border-collapse:collapse;font-size:.8rem}
      .nh-vst-est-table th,.nh-vst-est-table td{padding:.45rem .5rem;border-bottom:1px solid rgba(255,255,255,.06);text-align:left}
      .nh-vst-est-table th{color:var(--muted);font-weight:600;font-size:.72rem}
      .nh-vst-est-table tr:hover td{background:rgba(184,147,106,.06)}
      .nh-est-kpi{padding:.85rem 1rem;border-radius:10px;border:1px solid rgba(184,147,106,.22);background:rgba(0,0,0,.25)}
      .nh-est-kpi strong{display:block;font-size:1.65rem;color:#f3f4f6;line-height:1.1}
      .nh-est-kpi span{font-size:.72rem;color:var(--muted,#9ca3af)}
    `;
    document.head.appendChild(s);
  }

  function getRows() {
    const db = window.visitasAdminCache || [];
    const ical = window.visitasIcalLiveCache || [];
    if (typeof window.mergeVisitasAgendaRows === 'function') {
      return window.mergeVisitasAgendaRows(db, ical);
    }
    return [...db, ...ical];
  }

  function esVisita(v) {
    const tipo = String(v.tipo_solicitud || '').toLowerCase();
    if (tipo && tipo !== 'visita') return false;
    const n = String(v.notas || '').toUpperCase();
    if (/DISPONIBILIDAD/.test(n) && !/VISITA/.test(n)) return false;
    if (/VISITA/.test(n) || tipo === 'visita') return true;
    if (v.inmueble_id || v.inmuebles?.ref) return true;
    return false;
  }

  function inmuebleKey(v) {
    const ref = v.inmuebles?.ref || v.inmuebles?.titulo || '';
    const m = String(v.notas || '').match(/NH-\d{4}-\d+/i);
    if (m) return { key: m[0].toUpperCase(), label: m[0].toUpperCase() };
    if (ref) return { key: String(ref).trim(), label: String(ref).trim() };
    const line = String(v.notas || '').split('\n')[0] || '';
    const piso = line.match(/PISO\s+([^,–—]+)/i);
    if (piso) return { key: piso[1].trim().slice(0, 40), label: piso[1].trim().slice(0, 60) };
    return { key: '__sin_ref__', label: 'Sin referencia' };
  }

  function inRange(iso, range) {
    if (!iso || range === 'all') return true;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return false;
    const now = new Date();
    const start = new Date(now);
    if (range === 'ytd') {
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
      return t >= start.getTime();
    }
    if (range === '3m') {
      start.setMonth(start.getMonth() - 3);
      return t >= start.getTime();
    }
    if (range === '12m') {
      start.setMonth(start.getMonth() - 12);
      return t >= start.getTime();
    }
    return true;
  }

  function ymKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(ym) {
    const [y, m] = ym.split('-');
    const d = new Date(Number(y), Number(m) - 1, 1);
    return d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
  }

  function computeStats(rows, range) {
    const visitas = rows.filter((v) => v.fecha_hora && esVisita(v) && inRange(v.fecha_hora, range));
    const now = new Date();
    const startWeek = new Date(now);
    const dow = startWeek.getDay();
    startWeek.setDate(startWeek.getDate() + (dow === 0 ? -6 : 1 - dow));
    startWeek.setHours(0, 0, 0, 0);
    const endWeek = new Date(startWeek);
    endWeek.setDate(endWeek.getDate() + 7);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    let semana = 0;
    let mes = 0;
    let confirmadas = 0;
    let canceladas = 0;
    const porPiso = new Map();
    const porMes = new Map();

    for (const v of visitas) {
      const t = new Date(v.fecha_hora);
      const tt = t.getTime();
      if (tt >= startWeek.getTime() && tt < endWeek.getTime()) semana += 1;
      if (tt >= startMonth.getTime()) mes += 1;
      const est = String(v.estado || '').toLowerCase();
      if (est === 'cancelada' || est === 'cancelled') canceladas += 1;
      else if (est === 'confirmada' || est === 'confirmed') confirmadas += 1;

      const { key, label } = inmuebleKey(v);
      let row = porPiso.get(key);
      if (!row) {
        row = { key, label, total: 0, confirmadas: 0, ultima: null };
        porPiso.set(key, row);
      }
      row.total += 1;
      if (est === 'confirmada' || est === 'confirmed') row.confirmadas += 1;
      if (!row.ultima || tt > row.ultima) row.ultima = tt;

      const mk = ymKey(t);
      porMes.set(mk, (porMes.get(mk) || 0) + 1);
    }

    const pisos = [...porPiso.values()].sort((a, b) => b.total - a.total);
    const meses = [...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const pisosUnicos = pisos.filter((p) => p.key !== '__sin_ref__').length;

    return {
      total: visitas.length,
      semana,
      mes,
      confirmadas,
      canceladas,
      pisosUnicos,
      pisos,
      meses,
    };
  }

  function renderBars(meses) {
    if (!meses.length) return '<p class="text-muted">Sin datos en el periodo.</p>';
    const max = Math.max(...meses.map(([, n]) => n), 1);
    return `<div class="nh-vst-est-bars">${meses
      .map(([ym, n]) => {
        const h = Math.max(4, Math.round((n / max) * 88));
        return `<div class="nh-vst-est-bar-col"><span class="nh-vst-est-bar-n">${n}</span><div class="nh-vst-est-bar" style="height:${h}px"></div><span class="nh-vst-est-bar-lbl">${monthLabel(ym)}</span></div>`;
      })
      .join('')}</div>`;
  }

  function renderTable(pisos) {
    const top = pisos.slice(0, 25);
    if (!top.length) return '<p class="text-muted">No hay visitas clasificables por piso en este periodo.</p>';
    const esc = typeof window.dashEsc === 'function' ? window.dashEsc : (s) => String(s);
    return `<div style="overflow-x:auto"><table class="nh-vst-est-table"><thead><tr>
      <th>#</th><th>Piso / referencia</th><th>Visitas</th><th>Confirmadas</th><th>Última</th>
    </tr></thead><tbody>${top
      .map((p, i) => {
        const ult = p.ultima
          ? new Date(p.ultima).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
          : '–';
        return `<tr><td>${i + 1}</td><td>${esc(p.label)}</td><td><strong>${p.total}</strong></td><td>${p.confirmadas}</td><td>${esc(ult)}</td></tr>`;
      })
      .join('')}</tbody></table></div>`;
  }

  function setRange(r) {
    _range = r || '12m';
    document.querySelectorAll('[data-visitas-est-range]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.visitasEstRange === _range);
    });
    renderVisitasEstadisticas();
  }

  function renderVisitasEstadisticas() {
    injectStyles();
    const root = document.getElementById('visitas-estadisticas-root');
    if (!root) return;
    const rows = getRows();
    if (!rows.length) {
      root.innerHTML =
        '<p class="text-muted">Aún no hay datos. En <strong>Agenda</strong> pulsa <em>Sincronizar calendario</em> y vuelve aquí.</p>';
      return;
    }
    const s = computeStats(rows, _range);
    const rangeLbl =
      { ytd: 'año en curso', '3m': 'últimos 3 meses', '12m': 'últimos 12 meses', all: 'histórico (ventana sync)' }[_range] ||
      _range;
    const kpi = (n, lbl) =>
      `<div class="nh-est-kpi"><strong>${n}</strong><span>${lbl}</span></div>`;

    root.innerHTML = `
      <p class="text-muted" style="font-size:.78rem;margin:0 0 .5rem;line-height:1.45">
        Productividad de visitas a inmuebles (referencia NH en título del calendario o ficha enlazada). Periodo: <strong>${rangeLbl}</strong>.
      </p>
      <div class="nh-vst-est-tools">
        <div class="adm-subtabs nh-est-pills" style="margin:0">
          <button type="button" class="adm-subtab" data-visitas-est-range="ytd" onclick="setVisitasEstRange('ytd')">Año</button>
          <button type="button" class="adm-subtab" data-visitas-est-range="3m" onclick="setVisitasEstRange('3m')">3 meses</button>
          <button type="button" class="adm-subtab" data-visitas-est-range="12m" onclick="setVisitasEstRange('12m')">12 meses</button>
          <button type="button" class="adm-subtab" data-visitas-est-range="all" onclick="setVisitasEstRange('all')">Todo</button>
        </div>
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="loadVisitas(true).then(() => renderVisitasEstadisticas())">Actualizar desde calendario</button>
      </div>
      <div class="nh-vst-est-grid nh-est-grid">
        ${kpi(s.total, 'Visitas (periodo)')}
        ${kpi(s.semana, 'Esta semana')}
        ${kpi(s.mes, 'Este mes')}
        ${kpi(s.pisosUnicos, 'Pisos distintos')}
        ${kpi(s.confirmadas, 'Confirmadas')}
        ${kpi(s.canceladas, 'Canceladas')}
      </div>
      <div class="nh-vst-est-card">
        <h4>Visitas por mes</h4>
        ${renderBars(s.meses)}
      </div>
      <div class="nh-vst-est-card">
        <h4>Visitas por piso (top 25)</h4>
        ${renderTable(s.pisos)}
      </div>
    `;
    document.querySelectorAll('[data-visitas-est-range]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.visitasEstRange === _range);
    });
  }

  window.setVisitasEstRange = setRange;
  window.renderVisitasEstadisticas = renderVisitasEstadisticas;
})();