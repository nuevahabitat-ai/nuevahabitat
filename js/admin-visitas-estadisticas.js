/**
 * Panel · Visitas → Estadísticas (productividad por piso)
 */
(function () {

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

  /** visita | adquisicion | disponibilidad | otro */
  function clasificarCitaTipo(v) {
    const n = String(v.notas || '').toUpperCase();
    if (/DISPONIBILIDAD/.test(n) && !/VISITA/.test(n)) return 'disponibilidad';
    if (/ADQUISICI[OÓ]N|VALORACI[OÓ]N|CAPTACI[OÓ]N/.test(n)) return 'adquisicion';
    if (/VISITA/.test(n)) return 'visita';
    if (v.inmueble_id && (v.inmuebles?.ref || v.inmuebles?.titulo)) return 'visita';
    return 'otro';
  }

  function esVisita(v) {
    return clasificarCitaTipo(v) === 'visita';
  }

  function esAdquisicion(v) {
    return clasificarCitaTipo(v) === 'adquisicion';
  }

  function aggregateCitas(list, porPiso, porMes, startWeek, endWeek, startMonth) {
    let semana = 0;
    let mes = 0;
    let confirmadas = 0;
    let canceladas = 0;
    for (const v of list) {
      const t = new Date(v.fecha_hora);
      const tt = t.getTime();
      if (tt >= startWeek.getTime() && tt < endWeek.getTime()) semana += 1;
      if (tt >= startMonth.getTime()) mes += 1;
      const est = String(v.estado || '').toLowerCase();
      if (est === 'cancelada' || est === 'cancelled') canceladas += 1;
      else confirmadas += 1;
      const { key, label } = inmuebleKey(v);
      let row = porPiso.get(key);
      if (!row) {
        row = { key, label, total: 0, confirmadas: 0, ultima: null };
        porPiso.set(key, row);
      }
      row.total += 1;
      if (est === 'confirmada' || est === 'confirmed') row.confirmadas += 1;
      if (!row.ultima || tt > row.ultima) row.ultima = tt;
      if (porMes) {
        const mk = ymKey(t);
        porMes.set(mk, (porMes.get(mk) || 0) + 1);
      }
    }
    return { semana, mes, confirmadas, canceladas };
  }

  function countPrimerasAdquisiciones(adquisiciones) {
    const sorted = [...adquisiciones].sort(
      (a, b) => new Date(a.fecha_hora).getTime() - new Date(b.fecha_hora).getTime(),
    );
    const seen = new Set();
    let primeras = 0;
    for (const v of sorted) {
      const { key } = inmuebleKey(v);
      if (seen.has(key)) continue;
      seen.add(key);
      primeras += 1;
    }
    return primeras;
  }

  function dedupeRows(rows) {
    const seen = new Set();
    const out = [];
    let dupes = 0;
    const norm =
      typeof window.visitaNormalizedTitulo === 'function'
        ? window.visitaNormalizedTitulo
        : (s) => String(s || '').slice(0, 80);
    for (const v of rows) {
      const t = new Date(v.fecha_hora).getTime();
      const key = `${Number.isNaN(t) ? 'na' : t}|${norm(v.notas)}`;
      if (seen.has(key)) {
        dupes += 1;
        continue;
      }
      seen.add(key);
      out.push(v);
    }
    return { rows: out, dupes };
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

  function inSelectedRange(v) {
    const range = window.visitasRangeFilter || 'pasado-1m';
    if (typeof window.visitaMatchesRange === 'function') return window.visitaMatchesRange(v, range);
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

  function computeStats(rows) {
    const merged = rows.length;
    const { rows: deduped, dupes } = dedupeRows(rows);
    const inRangeRows = deduped.filter((v) => v.fecha_hora && inSelectedRange(v));
    const visitas = inRangeRows.filter((v) => esVisita(v));
    const adquisiciones = inRangeRows.filter((v) => esAdquisicion(v));
    const otrasCitas =
      inRangeRows.length - visitas.length - adquisiciones.length;
    const now = new Date();
    const startWeek = new Date(now);
    const dow = startWeek.getDay();
    startWeek.setDate(startWeek.getDate() + (dow === 0 ? -6 : 1 - dow));
    startWeek.setHours(0, 0, 0, 0);
    const endWeek = new Date(startWeek);
    endWeek.setDate(endWeek.getDate() + 7);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const porPiso = new Map();
    const porMes = new Map();
    const porAdqPiso = new Map();
    const porAdqMes = new Map();

    const vAgg = aggregateCitas(visitas, porPiso, porMes, startWeek, endWeek, startMonth);
    const aAgg = aggregateCitas(adquisiciones, porAdqPiso, porAdqMes, startWeek, endWeek, startMonth);

    const pisos = [...porPiso.values()].sort((a, b) => b.total - a.total);
    const adqPisos = [...porAdqPiso.values()].sort((a, b) => b.total - a.total);
    const meses = [...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const adqMeses = [...porAdqMes.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const pisosUnicos = pisos.filter((p) => p.key !== '__sin_ref__').length;
    const mesSum = [...porMes.values()].reduce((a, b) => a + b, 0);
    const primerasAdq = countPrimerasAdquisiciones(adquisiciones);

    return {
      total: visitas.length,
      semana: vAgg.semana,
      mes: vAgg.mes,
      confirmadas: vAgg.confirmadas,
      canceladas: vAgg.canceladas,
      pisosUnicos,
      pisos,
      meses,
      adquisiciones: {
        total: adquisiciones.length,
        primeras: primerasAdq,
        semana: aAgg.semana,
        mes: aAgg.mes,
        pisos: adqPisos,
        meses: adqMeses,
      },
      audit: {
        merged,
        deduped: deduped.length,
        dupes,
        inRange: inRangeRows.length,
        visitas: visitas.length,
        adquisiciones: adquisiciones.length,
        otrasCitas,
        mesSum,
        mesOk: mesSum === visitas.length,
      },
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

  function renderTable(pisos, emptyMsg) {
    const top = pisos.slice(0, 25);
    if (!top.length) return `<p class="text-muted">${emptyMsg || 'Sin datos en este periodo.'}</p>`;
    const esc = typeof window.dashEsc === 'function' ? window.dashEsc : (s) => String(s);
    return `<div style="overflow-x:auto"><table class="nh-vst-est-table"><thead><tr>
      <th>#</th><th>Piso / referencia</th><th>Citas</th><th>Confirmadas</th><th>Última</th>
    </tr></thead><tbody>${top
      .map((p, i) => {
        const ult = p.ultima
          ? new Date(p.ultima).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
          : '–';
        return `<tr><td>${i + 1}</td><td>${esc(p.label)}</td><td><strong>${p.total}</strong></td><td>${p.confirmadas}</td><td>${esc(ult)}</td></tr>`;
      })
      .join('')}</tbody></table></div>`;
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
    const s = computeStats(rows);
    const rangeLbl =
      (window.VISITAS_RANGE_LABELS && window.VISITAS_RANGE_LABELS[window.visitasRangeFilter]) ||
      window.visitasRangeFilter ||
      'periodo seleccionado';
    const kpi = (n, lbl) =>
      `<div class="nh-est-kpi"><strong>${n}</strong><span>${lbl}</span></div>`;

    root.innerHTML = `
      <p class="text-muted" style="font-size:.78rem;margin:0 0 .75rem;line-height:1.45">
        Visitas a compradores y citas de captación (adquisición/valoración), separadas. Periodo: <strong>${rangeLbl}</strong> (selector arriba).
      </p>
      <div class="nh-vst-est-tools" style="margin-bottom:.5rem">
        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="loadVisitas(true).then(() => renderVisitasEstadisticas())">Actualizar desde calendario</button>
      </div>
      <div class="nh-vst-est-grid nh-est-grid">
        ${kpi(s.total, 'Visitas comprador')}
        ${kpi(s.adquisiciones.total, 'Adquisiciones (captación)')}
        ${kpi(s.adquisiciones.primeras, 'Primeras adquisiciones')}
        ${kpi(s.pisosUnicos, 'Pisos con visita')}
        ${kpi(s.semana, 'Visitas · semana')}
        ${kpi(s.mes, 'Visitas · mes')}
      </div>
      <div class="nh-vst-est-card">
        <h4>Visitas a pisos en venta (por mes)</h4>
        ${renderBars(s.meses)}
      </div>
      <div class="nh-vst-est-card">
        <h4>Visitas por piso (top 25)</h4>
        ${renderTable(s.pisos, 'No hay visitas (título VISITA o inmueble en ficha) en este periodo.')}
      </div>
      <div class="nh-vst-est-card">
        <h4>Adquisiciones / captación (por mes)</h4>
        <p class="text-muted" style="font-size:.74rem;margin:-.35rem 0 .6rem">Citas con ADQUISICIÓN, VALORACIÓN o CAPTACIÓN en el título del calendario.</p>
        ${renderBars(s.adquisiciones.meses)}
      </div>
      <div class="nh-vst-est-card">
        <h4>Adquisiciones por zona o piso (top 25)</h4>
        ${renderTable(s.adquisiciones.pisos, 'Sin citas de captación en este periodo.')}
      </div>
      <details class="nh-vst-est-card" style="font-size:.78rem;color:var(--muted)">
        <summary style="cursor:pointer;color:var(--gold)">Cómo se calculan los números</summary>
        <ul style="margin:.6rem 0 0 1.1rem;line-height:1.55">
          <li>Citas cargadas (agenda merge): <strong>${s.audit.merged}</strong></li>
          <li>Tras quitar duplicados (misma hora + título): <strong>${s.audit.deduped}</strong> (−${s.audit.dupes})</li>
          <li>En el periodo elegido: <strong>${s.audit.inRange}</strong></li>
          <li><em>Visitas comprador</em> (VISITA en título o ficha inmueble): <strong>${s.audit.visitas}</strong></li>
          <li><em>Adquisiciones captación</em>: <strong>${s.audit.adquisiciones}</strong></li>
          <li>Otras citas (disponibilidad, sin clasificar): <strong>${s.audit.otrasCitas}</strong></li>
          <li>Primeras adquisiciones = 1ª cita de captación por zona/piso en el periodo: <strong>${s.adquisiciones.primeras}</strong></li>
          <li>Suma barras visitas = total: <strong>${s.audit.mesOk ? 'sí (' + s.audit.mesSum + ')' : 'no (' + s.audit.mesSum + ' vs ' + s.audit.visitas + ')'}</strong></li>
        </ul>
        <p style="margin:.5rem 0 0">Fuente: Google/Zoho iCal sincronizado; no incluye citas anteriores a la ventana de import (~1 año).</p>
      </details>
    `;
  }

  window.renderVisitasEstadisticas = renderVisitasEstadisticas;
})();