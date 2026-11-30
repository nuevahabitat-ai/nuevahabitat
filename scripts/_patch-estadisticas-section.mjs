import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const panel = path.join(root, 'admin-panel.html');
let h = fs.readFileSync(panel, 'utf8');

const navInsert = `      <div class="adm-nav-item" data-sec="estadisticas">
        <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2  2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
        Estadísticas
      </div>
      <div class="adm-nav-item" data-sec="leads">`;

if (!h.includes('data-sec="estadisticas"')) {
  h = h.replace(
    `      <div class="adm-nav-item" data-sec="leads">`,
    navInsert,
  );
}

const secBlock = `
      <!-- ── Estadísticas ──────────────────────────────────── -->
      <section class="adm-section" id="sec-estadisticas">
        <div class="adm-card">
          <div class="adm-card-head">
            <h3>Estadísticas</h3>
            <p class="text-muted" style="font-size:.82rem;margin:.35rem 0 0">Leads, compradores e inmuebles · vista mensual y semanal</p>
          </motioniv>
          <motioniv id="estadisticas-root"><p class="text-muted">Abre esta sección para cargar datos.</p></motioniv>
        </motioniv>
      </section>

      <!-- ── Leads`;

if (!h.includes('id="sec-estadisticas"')) {
  h = h.replace('      <!-- ── Leads', secBlock);
}
// fix motioniv typo if introduced
h = h.replaceAll('</motioniv>', '</div>').replaceAll('<motioniv ', '<div ');

if (!h.includes('admin-estadisticas.js')) {
  h = h.replace(
    '<script src="js/admin-leads-stats.js"></script>\n',
    '<script src="js/admin-estadisticas.js"></script>\n',
  );
  // remove old leads stats script if present
  h = h.replace('<script src="js/admin-leads-stats.js"></script>\n', '');
}

if (!h.includes("estadisticas:'Estadísticas'")) {
  h = h.replace(
    "const titles = {dashboard:'Dashboard',leads:'Leads'",
    "const titles = {dashboard:'Dashboard',estadisticas:'Estadísticas',leads:'Leads'",
  );
}

if (!h.includes("if(id==='estadisticas')")) {
  h = h.replace(
    "  if(id==='dashboard')   loadDashboard();\n  if(id==='leads')       loadLeads();",
    "  if(id==='dashboard')   loadDashboard();\n  if(id==='estadisticas') loadEstadisticas();\n  if(id==='leads')       loadLeads();",
  );
}

// remove renderLeadStats from leads view (estadísticas tiene su propia sección)
h = h.replace(
  "  if (typeof renderLeadStats === 'function') renderLeadStats();\n",
  '',
);

fs.writeFileSync(panel, h);
console.log('estadisticas patch ok', {
  nav: h.includes('sec-estadisticas'),
  load: h.includes('loadEstadisticas'),
  oldStats: h.includes('admin-leads-stats'),
});