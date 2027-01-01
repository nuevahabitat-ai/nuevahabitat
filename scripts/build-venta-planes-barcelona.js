/**
 * Genera venta-clasica-barcelona.html y venta-comercial-barcelona.html
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { renderClasicaBarcelona } = require('./render-venta-clasica-barcelona');
const { renderComercialBarcelona } = require('./render-venta-comercial-barcelona');

const ROOT = path.join(__dirname, '..');
const COMERCIAL_PATH = path.join(ROOT, 'venta-comercial-barcelona.html');
const CLASICA_PATH = path.join(ROOT, 'venta-clasica-barcelona.html');
const EH_SHELL_MARK = 'BEGIN iv2500-eh-shell';
const CLASICA_SHELL_MARK = 'BEGIN nh-cinco-pasos:clasica';

function main() {
  const existingClasica = fs.existsSync(CLASICA_PATH) ? fs.readFileSync(CLASICA_PATH, 'utf8') : '';
  if (existingClasica.includes(CLASICA_SHELL_MARK)) {
    console.log('Skip venta-clasica-barcelona.html (plantilla manual · clásica 6.000 € + IVA)');
  } else {
    fs.writeFileSync(CLASICA_PATH, renderClasicaBarcelona(), 'utf8');
    console.log('Built venta-clasica-barcelona.html');
  }

  const existingComercial = fs.existsSync(COMERCIAL_PATH)
    ? fs.readFileSync(COMERCIAL_PATH, 'utf8')
    : '';
  if (existingComercial.includes(EH_SHELL_MARK)) {
    console.log('Skip venta-comercial-barcelona.html (plantilla manual plan 2.500 € / eh-shell)');
  } else {
    fs.writeFileSync(COMERCIAL_PATH, renderComercialBarcelona(), 'utf8');
    console.log('Built venta-comercial-barcelona.html');
  }

  execSync('node scripts/build-inmobiliaria-venta-2500-zonas.mjs', { cwd: ROOT, stdio: 'inherit' });
}

if (require.main === module) main();
module.exports = { main };
