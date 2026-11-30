import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const writeLf = true;

const oldF = `function filterParticularesList(list){
  let filtered = list;
  if(_partFilter === 'alarmas') filtered = filtered.filter(partNeedsAlarm);
  else if(_partFilter !== 'todos') filtered = filtered.filter(p => p.estado === _partFilter);

  const f = getPartFilterValues();
  if(!partBarFiltersActive(f)) return filtered;

  return filtered.filter(p => {
    if(f.precioMin != null && (p.precio == null || Number(p.precio) < f.precioMin)) return false;
    if(f.precioMax != null && (p.precio == null || Number(p.precio) > f.precioMax)) return false;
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
}`;

const newF = `function sortParticularesList(list, orden){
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
}`;

if (h.includes(oldF)) h = h.replace(oldF, newF);
else if (!h.includes('sortParticularesList')) {
  console.error('filterParticularesList block not found');
  process.exit(1);
}

const oldE = `async function setParticularEstado(id, accion){
  if(accion === 'descartado'){
    await deleteParticular(id, true);
    return;
  }
  const p = _partData.find(x => x.id === id);`;

const newE = `async function setParticularEstado(id, accion){
  const p = _partData.find(x => x.id === id);`;

if (h.includes(oldE)) h = h.replace(oldE, newE);

if (!h.includes("Object.assign(updates, { activo: false, proxima_alarma_at: null })")) {
  h = h.replace(
    `const updates = { estado: accion };
  if(accion === 'contactado'){
    updates.ultimo_contacto_at = now;
    updates.proxima_alarma_at = partAlarmDate(now);
  }
  const { error } = await window.nhSupabase.from('particulares').update(updates).eq('id', id);
  if(error){ nhToast('Error: '+error.message, 'error'); return; }
  await window.nhSupabase.from('particulares_seguimientos').insert({
    particular_id: id,
    comentario: \`Estado: \${PART_ESTADOS[accion]||accion}\`,
  });
  nhToast(\`Marcado como \${PART_ESTADOS[accion]}.\`, 'success');
  await loadParticulares();
  if(_partDetailId === id) await openPartDetail(id);
  if(accion === 'captado'){`,
    `const updates = { estado: accion };
  if(accion === 'descartado'){
    Object.assign(updates, { activo: false, proxima_alarma_at: null });
  } else if(accion === 'contactado'){
    updates.ultimo_contacto_at = now;
    updates.proxima_alarma_at = partAlarmDate(now);
    if(p.activo === false) updates.activo = true;
  } else if(p.activo === false){
    updates.activo = true;
  }
  const { error } = await window.nhSupabase.from('particulares').update(updates).eq('id', id);
  if(error){ nhToast('Error: '+error.message, 'error'); return; }
  await window.nhSupabase.from('particulares_seguimientos').insert({
    particular_id: id,
    comentario: accion === 'descartado'
      ? 'Estado: Descartado — archivado (vendido, arras o sin interés).'
      : \`Estado: \${PART_ESTADOS[accion]||accion}\`,
  });
  if(accion === 'descartado'){
    nhToast('Movido a Descartados. El historial se conserva.', 'success');
    if(_partDetailId === id) closePartDetail();
    if(_partCardModalId === id) closePartCardModal();
    await loadParticulares(true);
    return;
  }
  nhToast(\`Marcado como \${PART_ESTADOS[accion]}.\`, 'success');
  await loadParticulares();
  if(_partDetailId === id) await openPartDetail(id);
  if(accion === 'captado'){`,
  );
}

fs.writeFileSync(file, h);
console.log('OK', {
  sort: h.includes('sortParticularesList'),
  descartadoTab: h.includes('part-tab-descartado'),
  orden: h.includes('pf-orden'),
  archive: h.includes('Movido a Descartados'),
});