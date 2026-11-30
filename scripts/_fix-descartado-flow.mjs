import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
h = h.replace('  /* descartado archiva, no borra */\n', '');
const marker = "  if(accion === 'descartado'){\n    Object.assign(updates, { activo: false, proxima_alarma_at: null });\n  } else if(accion === 'contactado'){";
const idx = h.indexOf(marker);
if (idx < 0) {
  console.error('marker not found');
  process.exit(1);
}
const end = h.indexOf("  if(accion === 'captado'){", idx);
const chunk = h.slice(idx, end);
if (chunk.includes('Movido a Descartados')) {
  console.log('already patched');
  process.exit(0);
}
const neu = `  if(accion === 'descartado'){
    Object.assign(updates, { activo: false, proxima_alarma_at: null });
  } else if(accion === 'contactado'){
    if(p.activo === false) updates.activo = true;
    updates.ultimo_contacto_at = now;
    updates.proxima_alarma_at = partAlarmDate(now);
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
  `;
h = h.slice(0, idx) + neu + h.slice(end);
fs.writeFileSync(file, h);
console.log('descartado flow OK');