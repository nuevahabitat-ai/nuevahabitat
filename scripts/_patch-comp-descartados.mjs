import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const panel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(panel, 'utf8');

// Tab Inactivos → Descartados
h = h.replace(
  `<button class="adm-subtab"         id="ctab-inactivos" onclick="filterCompradores('inactivos')">Inactivos</button>`,
  `<button class="adm-subtab"         id="ctab-descartados" onclick="filterCompradores('descartados')">Descartados <span id="ctab-descartados-n" class="adm-tab-badge" style="display:none"></span></button>`,
);

const helper = `
function compIsDescartado(c){
  return !!(c && (c.descartado_at || c.activo === false));
}

function updateCompDescartadosTabBadge(){
  const n = (_compData || []).filter(compIsDescartado).length;
  const el = document.getElementById('ctab-descartados-n');
  if(!el) return;
  if(n){
    el.style.display = 'inline-flex';
    el.textContent = n > 99 ? '99+' : String(n);
  } else {
    el.style.display = 'none';
  }
}
`;

if (!h.includes('function compIsDescartado')) {
  h = h.replace(
    'function filterCompradoresList(list){',
    helper + '\nfunction filterCompradoresList(list){',
  );
}

const oldFilter = `function filterCompradoresList(list){
  const f = getCompFilterValues();
  return list.filter(c => {
    if(_compFilter==='activos' && !c.activo) return false;
    if(_compFilter==='inactivos' && c.activo) return false;
    if(_compFilter==='alarmas' && !compNeedsAlarm(c)) return false;`;

const newFilter = `function filterCompradoresList(list){
  const f = getCompFilterValues();
  return list.filter(c => {
    const desc = compIsDescartado(c);
    if(_compFilter === 'descartados') return desc;
    if(desc) return false;
    if(_compFilter==='activos' && !c.activo) return false;
    if(_compFilter==='alarmas' && !compNeedsAlarm(c)) return false;`;

if (h.includes(oldFilter)) h = h.replace(oldFilter, newFilter);
else console.warn('filter block not found');

h = h.replace(
  "const colsFull = 'id,nombre,email,telefono,activo,presupuesto_min",
  "const colsFull = 'id,nombre,email,telefono,activo,descartado_at,presupuesto_min",
);

if (!h.includes('if(error && /descartado_at/.test(error.message))')) {
  h = h.replace(
    `    if(error && /ultimo_contacto_at|proxima_alarma_at/.test(error.message)){`,
    `    if(error && /descartado_at/.test(error.message)){
      const colsNoDesc = colsFull.replace(',descartado_at', '');
      ({ data, error } = await window.nhSupabase.from('compradores').select(colsNoDesc).order('created_at',{ascending:false}));
    }
    if(error && /ultimo_contacto_at|proxima_alarma_at/.test(error.message)){`,
  );
}

if (!h.includes('updateCompDescartadosTabBadge();')) {
  h = h.replace('  updateCompAlarmUI();', '  updateCompAlarmUI();\n  updateCompDescartadosTabBadge();');
}

h = h.replace(
  `  ['todos','activos','inactivos','alarmas'].forEach(k=>{`,
  `  ['todos','activos','descartados','alarmas'].forEach(k=>{`,
);

// Badge + buttons on card
h = h.replace(
  `<span class="badge \${c.activo?'badge-ok':'badge-warn'}">\${c.activo?'Activo':'Inactivo'}</span>`,
  `<span class="badge \${compIsDescartado(c)?'':(c.activo?'badge-ok':'badge-warn')}">\${compIsDescartado(c)?'Descartado':(c.activo?'Activo':'Activo')}</span>`,
);
// Fix redundant - when not descartado and not activo shouldn't happen in list. Simple:
h = h.replace(
  `\${compIsDescartado(c)?'Descartado':(c.activo?'Activo':'Activo')}`,
  `\${compIsDescartado(c)?'Descartado':'Activo'}`,
);

const cardBtnsOld =
  '<button class="pub-btn-del"  onclick="deleteComprador(\'${c.id}\')">Eliminar</button>\n' +
  '          <button class="pub-btn-web"  onclick="toggleActivoComp(\'${c.id}\',${!c.activo})">${c.activo?\'Pausar\':\'Activar\'}</button>';
const cardBtnsNew =
  '<button class="pub-btn-del"  onclick="descartarComprador(\'${c.id}\')">${compIsDescartado(c)?\'En descartados\':\'Descartar\'}</button>\n' +
  "          ${compIsDescartado(c)?`<button class=\\\"pub-btn-web\\\"  onclick=\\\"reactivarComprador('${c.id}')\\\">Reactivar</button>`:''}";
h = h.replace(cardBtnsOld, cardBtnsNew);

const oldDel = `async function deleteComprador(id){
  if(!confirm('¿Eliminar este comprador?')) return;
  await window.nhSupabase.from('compradores').delete().eq('id',id);
  bustPanelCache(['compradores', 'dashboard']);
  loadCompradores(true);
}

async function toggleActivoComp(id, nuevoValor){
  await window.nhSupabase.from('compradores').update({activo:nuevoValor}).eq('id',id);
  bustPanelCache('compradores');
  loadCompradores(true);
}`;

const newDel = `async function descartarComprador(id){
  const c = _compData.find(x => x.id === id);
  if(c && compIsDescartado(c)) return;
  if(!confirm('¿Descartar este comprador? Quedará en la pestaña Descartados (no se borra).')) return;
  const now = new Date().toISOString();
  const patch = { activo: false, descartado_at: now, proxima_alarma_at: null };
  let { error } = await window.nhSupabase.from('compradores').update(patch).eq('id', id);
  if(error && /descartado_at/.test(error.message)){
    ({ error } = await window.nhSupabase.from('compradores').update({ activo: false, proxima_alarma_at: null }).eq('id', id));
    if(!error) nhToast('Descartado (aplica migración 071 en Supabase para fecha).', 'info');
  }
  if(error){ nhToast('Error: '+error.message, 'error'); return; }
  bustPanelCache(['compradores', 'dashboard']);
  loadCompradores(true);
  filterCompradores('descartados');
}
async function deleteComprador(id){ await descartarComprador(id); }

async function reactivarComprador(id){
  const patch = { activo: true, descartado_at: null };
  let { error } = await window.nhSupabase.from('compradores').update(patch).eq('id', id);
  if(error && /descartado_at/.test(error.message)){
    ({ error } = await window.nhSupabase.from('compradores').update({ activo: true }).eq('id', id));
  }
  if(error){ nhToast('Error: '+error.message, 'error'); return; }
  bustPanelCache('compradores');
  loadCompradores(true);
  filterCompradores('activos');
}
async function toggleActivoComp(id, nuevoValor){
  if(nuevoValor) await reactivarComprador(id);
  else await descartarComprador(id);
}`;

if (h.includes(oldDel)) h = h.replace(oldDel, newDel);
else console.warn('delete block not found');

if (!h.includes('compIsDescartado(c)) return false;')) {
  h = h.replace(
    '  if(!c?.activo) return false;',
    '  if(!c?.activo || compIsDescartado(c)) return false;',
  );
}

// Dashboard delete label
h = h.replace(
  `onclick="dashDeleteComprador('\${c.id}')">Eliminar</button>`,
  `onclick="dashDeleteComprador('\${c.id}')">Descartar</button>`,
);

fs.writeFileSync(panel, h);
console.log('patch ok', {
  inactivos: h.includes('ctab-inactivos'),
  descartados: h.includes('ctab-descartados'),
  descartarFn: h.includes('descartarComprador'),
});