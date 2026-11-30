import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const panel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(panel, 'utf8');

const oldFn = `async function deleteVendedor(id){
  if(!confirm('¿Eliminar esta operación?')) return;
  await window.nhSupabase.from('vendedores').delete().eq('id',id);
  loadVendedores();
}`;

const replacement = `/* deleteVendedor → js/admin-vendedor-delete-refresh.js (API + refresco inmediato) */`;

if (h.includes(oldFn)) {
  h = h.replace(oldFn, replacement);
} else if (!h.includes('admin-vendedor-delete-refresh.js')) {
  console.warn('deleteVendedor inline no encontrado tal cual; solo añado script final');
}

if (!h.includes('admin-vendedor-delete-refresh.js')) {
  h = h.replace(
    '<script src="js/admin-comprador-presupuesto-ui.js"></script>\n</body>',
    '<script src="js/admin-comprador-presupuesto-ui.js"></script>\n<script src="js/admin-vendedor-delete-refresh.js"></script>\n</body>',
  );
}

const opDel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js', 'admin-operaciones-delete.js');
let op = fs.readFileSync(opDel, 'utf8');
if (op.includes('window.deleteVendedor = async function')) {
  op = op.replace(
    /  window\.deleteVendedor = async function[\s\S]*?  };\n\n  async function boot/,
    '  /* deleteVendedor: admin-vendedor-delete-refresh.js (al final del panel) */\n\n  async function boot',
  );
  fs.writeFileSync(opDel, op);
}

fs.writeFileSync(panel, h);
console.log('patch ok', {
  removedInline: !h.includes("¿Eliminar esta operación?') return"),
  endScript: h.includes('admin-vendedor-delete-refresh.js'),
});