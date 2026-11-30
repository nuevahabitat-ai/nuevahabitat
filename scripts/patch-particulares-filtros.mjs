#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let html = fs.readFileSync(file, 'utf8');

if (!html.includes('part-tab-descartado')) {
  html = html.replace(
    /(<button class="adm-subtab" id="part-tab-captado"[^>]*>Captados<\/button>)\s*\n\s*<\/div>/,
    `$1
          <button class="adm-subtab" id="part-tab-descartado" onclick="filterParticulares('descartado')">Descartados <span id="part-tab-descartado-n" class="adm-tab-badge" style="display:none"></span></button>
        </div>`,
  );
}

if (!html.includes('pf-orden')) {
  html = html.replace(
    /(<datalist id="pf-zona-list"><\/datalist>\s*\n\s*<\/div>)\s*\n(\s*<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" onclick="clearPartFilters\(\)">Limpiar filtros<\/button>)/,
    `$1
          <div class="adm-field" style="min-width:130px">
            <label for="pf-fuente">Fuente</label>
            <select id="pf-fuente">
              <option value="">Todas</option>
              <option value="kelify">Kelify</option>
              <option value="idealista">Idealista</option>
              <option value="fotocasa">Fotocasa</option>
              <option value="manual">Manual</option>
              <option value="otro">Otro</option>
            </select>
          </div>
          <div class="adm-field" style="min-width:100px">
            <label for="pf-m2-min">m² mín.</label>
            <input type="number" id="pf-m2-min" min="0" step="5" placeholder="60"/>
          </div>
          <div class="adm-field" style="min-width:168px">
            <label for="pf-orden">Orden</label>
            <select id="pf-orden">
              <option value="reciente">Más recientes</option>
              <option value="antiguo">Más antiguos</option>
              <option value="contacto_reciente">Último contacto</option>
              <option value="precio_desc">Precio ↓</option>
              <option value="precio_asc">Precio ↑</option>
            </select>
          </div>
$2`,
  );
}

if (!html.includes('sortParticularesList')) {
  html = html.replace(
    /function filterParticularesList\(list\)\{[\s\S]*?\n\}\n\nfunction partInferAscensor\(p\)\{/,
    `function sortParticularesList(list, orden){
  const copy = [...list];
  const ts = (p) => new Date(p.created_at || 0).getTime();
  const tc = (p) => new Date(p.ultimo_contacto_at || p.created_at || 0).getTime();
  const pr = (p) => (p.precio != null ? Number(p.precio) : NaN);
  switch(orden || 'reciente'){
    case 'antiguo': return copy.sort((a, b) => ts(a) - ts(b));
    case 'contacto_reciente': return copy.sort((a, b) => tc(b) - tc(a));
    case 'precio_asc': return copy.sort((a, b) => (pr(a) || Infinity) - (pr(b) || Infinity));
    case 'precio_desc': return copy.sort((a, b) => (pr(b) || -1) - (pr(a) || -1));
    default: return copy.sort((a, b) => ts(b) - ts(a));
  }
}

function updatePartDescartadosTabBadge(){
  const n = (_partData || []).filter(p => p.estado === 'descartado').length;
  const el = document.getElementById('part-tab-descartado-n');
  if(!el) return;
  if(n > 0){ el.style.display = 'inline-flex'; el.textContent = n > 99 ? '99+' : String(n); }
  else el.style.display = 'none';
}

function filterParticularesList(list){
  let filtered = list;
  if(_partFilter === 'alarmas') filtered = filtered.filter(partNeedsAlarm);
  else if(_partFilter === 'descartado') filtered = filtered.filter(p => p.estado === 'descartado');
  else if(_partFilter === 'todos') filtered = filtered.filter(p => p.estado !== 'descartado');
  else if(_partFilter !== 'todos') filtered = filtered.filter(p => p.estado === _partFilter);

  const f = getPartFilterValues();
  if(partBarFiltersActive(f)){
    filtered = filtered.filter(p => {
      if(f.precioMin != null && (p.precio == null || Number(p.precio) < f.precioMin)) return false;
      if(f.precioMax != null && (p.precio == null || Number(p.precio) > f.precioMax)) return false;
      if(f.m2Min != null && (p.m2 == null || Number(p.m2) < f.m2Min)) return false;
      if(f.fuente && (p.fuente || '') !== f.fuente) return false;
      if(f.habitaciones){
        const minHab = parseInt(f.habitaciones, 10);
        if(!p.habitaciones || Number(p.habitaciones) < minHab) return false;
      }
      if(f.ascensor === 'si' && partInferAscensor(p) !== true) return false;
      if(f.ascensor === 'no' && partInferAscensor(p) !== false) return false;
      if(f.zona){
        const zonaHay = \`\${p.zona||''} \${p.barrio||''} \${p.municipio||''} \${p.titulo||''} \${p.direccion||''}\`.toLowerCase();
        if(!zonaHay.includes(f.zona) && !f.zona.split(/[,·\\s]+/).some(t => t.length >= 3 && zonaHay.includes(t))) return false;
      }
      if(f.telefono && !phoneMatchesFilter(p.telefono, f.telefono)) return false;
      return true;
    });
  }
  return sortParticularesList(filtered, f.orden);
}

function partInferAscensor(p){`,
  );
}

html = html.replace(
  /function getPartFilterValues\(\)\{[\s\S]*?function partBarFiltersActive\(f\)\{\s*return !!\(f\.telefono \|\| f\.precioMin \|\| f\.precioMax \|\| f\.habitaciones \|\| f\.ascensor \|\| f\.zona\);\s*\}/,
  `function getPartFilterValues(){
  const precioMin = parseFloat(document.getElementById('pf-precio-min')?.value);
  const precioMax = parseFloat(document.getElementById('pf-precio-max')?.value);
  const m2Min = parseFloat(document.getElementById('pf-m2-min')?.value);
  return {
    telefono: (document.getElementById('pf-telefono')?.value || '').trim(),
    precioMin: Number.isFinite(precioMin) ? precioMin : null,
    precioMax: Number.isFinite(precioMax) ? precioMax : null,
    m2Min: Number.isFinite(m2Min) ? m2Min : null,
    fuente: document.getElementById('pf-fuente')?.value || '',
    orden: document.getElementById('pf-orden')?.value || 'reciente',
    habitaciones: document.getElementById('pf-hab')?.value || '',
    ascensor: document.getElementById('pf-ascensor')?.value || '',
    zona: (document.getElementById('pf-zona')?.value || '').trim().toLowerCase(),
  };
}

function partBarFiltersActive(f){
  return !!(f.telefono || f.precioMin || f.precioMax || f.m2Min || f.fuente || f.habitaciones || f.ascensor || f.zona);
}`,
);

html = html.replace(
  /async function setParticularEstado\(id, accion\)\{\s*if\(accion === 'descartado'\)\{\s*await deleteParticular\(id, true\);\s*return;\s*\}/,
  `async function setParticularEstado(id, accion){
  /* descartado archiva, no borra */`,
);

html = html.replace(
  /const updates = \{ estado: accion \};\s*if\(accion === 'contactado'\)\{/,
  `const updates = { estado: accion };
  if(accion === 'descartado'){
    Object.assign(updates, { activo: false, proxima_alarma_at: null });
  } else if(accion === 'contactado'){
    if(p.activo === false) updates.activo = true;`,
);

// fix duplicate - we need full setParticularEstado patch if delete still there
if (html.includes("await deleteParticular(id, true)")) {
  console.error('setParticularEstado still deletes — patch manual needed');
}

html = html.replace(
  /\['operaciones','todos','alarmas','nuevo','contactado','captado'\]\.forEach/g,
  "['operaciones','todos','alarmas','nuevo','contactado','captado','descartado'].forEach",
);

html = html.replace(
  /else if\(_partFilter !== 'todos'\) tabList = tabList\.filter\(p => p\.estado === _partFilter\);\s*\n\s*const list = filterParticularesList\(_partData\);\s*\n\s*updatePartFilterCount/g,
  `else if(_partFilter === 'descartado') tabList = tabList.filter(p => p.estado === 'descartado');
  else if(_partFilter === 'todos') tabList = tabList.filter(p => p.estado !== 'descartado');
  else if(_partFilter !== 'todos') tabList = tabList.filter(p => p.estado === _partFilter);

  const list = filterParticularesList(_partData);
  updatePartDescartadosTabBadge();
  updatePartFilterCount`,
);

html = html.replace(
  /updatePartZonaDatalist\(\);\s*\n\s*renderParticulares\(\);\s*\n\s*markPanelLoaded\('particulares'\);/,
  `updatePartZonaDatalist();
  updatePartDescartadosTabBadge();
  renderParticulares();
  markPanelLoaded('particulares');`,
);

html = html.replace(
  "['pf-telefono','pf-precio-min','pf-precio-max','pf-hab','pf-ascensor','pf-zona'].forEach",
  "['pf-telefono','pf-precio-min','pf-precio-max','pf-hab','pf-ascensor','pf-zona','pf-fuente','pf-m2-min','pf-orden'].forEach",
);

fs.writeFileSync(file, html);
console.log('Done:', {
  descartadoTab: html.includes('part-tab-descartado'),
  orden: html.includes('pf-orden'),
  sortFn: html.includes('sortParticularesList'),
  noDeleteOnDescart: !html.match(/if\(accion === 'descartado'\)\{[\s\S]*deleteParticular/),
});