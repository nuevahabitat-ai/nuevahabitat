import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const panel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(panel, 'utf8');
h = h.replace(
  "['Estado', c.activo ? 'Activo' : 'Inactivo'],",
  "['Estado', compIsDescartado(c) ? 'Descartado' : 'Activo'],",
);
fs.writeFileSync(panel, h);