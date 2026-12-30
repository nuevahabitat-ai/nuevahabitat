/**
 * Bloques HTML reutilizables: ámbito físico Barcelona vs gestión remota nacional.
 * CommonJS para scripts de build.
 */

const MAP_EMBED_SRC =
  'https://maps.google.com/maps?q=Carrer+de+Mej%C3%ADa+Lequerica,+42,+08028+Barcelona&amp;t=m&amp;z=16&amp;ie=UTF8&amp;iwloc=&amp;output=embed';
const MAP_OPEN_URL =
  'https://www.google.com/maps/search/?api=1&query=Carrer+de+Mej%C3%ADa+Lequerica,+42,+08028+Barcelona';

const OFFICE_SCOPE_STYLES = `<style>
  .alq-office-band{margin-top:0;padding:4rem 0;background:var(--negro);color:#fff}
  .alq-office-grid{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr);gap:2rem;align-items:stretch;max-width:1020px;margin:0 auto}
  .alq-office-copy h3{font-family:var(--font-serif);font-size:clamp(1.35rem,2.4vw,1.65rem);margin:0 0 .85rem;color:#fff;line-height:1.25}
  .alq-office-copy p{color:rgba(255,255,255,.78);line-height:1.68;font-size:.95rem;margin:0 0 1rem}
  .alq-office-address{font-style:normal;line-height:1.65;color:var(--oro-claro);margin:0 0 1.15rem;font-size:1.02rem}
  .alq-office-address strong{color:#fff;font-weight:600}
  .alq-office-meta{font-size:.875rem;color:rgba(255,255,255,.55);margin:0 0 1.25rem;line-height:1.55}
  .alq-office-actions{display:flex;flex-wrap:wrap;gap:.65rem}
  .alq-office-map{border-radius:16px;overflow:hidden;border:2px solid rgba(201,162,39,.4);min-height:min(52vw,320px);background:#1a1a1a}
  .alq-office-map iframe{width:100%;height:100%;min-height:min(52vw,320px);border:0;display:block}
  .alq-scope-callout{background:var(--crema);border:1px solid var(--crema-dark);border-radius:var(--radius-lg);padding:1.35rem 1.5rem;margin:2rem auto;max-width:920px}
  .alq-scope-callout.is-warn{background:#fffbeb;border-color:#fcd34d}
  .alq-scope-callout h3{font-size:1.05rem;margin:0 0 .5rem;font-family:var(--font-serif)}
  .alq-scope-callout p{margin:0;font-size:.9375rem;line-height:1.65;color:var(--gris-texto)}
  @media(max-width:768px){.alq-office-grid{grid-template-columns:1fr}}
</style>`;

/**
 * @param {{ zoneLabel?: string, intro?: string }} [opts]
 */
function officeMapSection(opts = {}) {
  const zone = opts.zoneLabel ? ` en ${opts.zoneLabel}` : ' en Barcelona y área metropolitana';
  const intro =
    opts.intro ||
    `Gestión presencial${zone}: visitas al inmueble cuando hace falta, coordinación de proveedores en el piso y <strong>entrega de llaves coordinada</strong> en altas, bajas y rotaciones de inquilinos.`;
  return `${OFFICE_SCOPE_STYLES}
<section class="alq-office-band" id="despacho">
  <div class="container">
    <div class="text-center fade-up" style="margin-bottom:2rem">
      <span class="overline" style="color:var(--oro-claro)">Presencial Barcelona</span>
      <h2 class="section-title light" style="margin-bottom:.5rem">Nuestro despacho en Les Corts</h2>
      <p class="section-subtitle light" style="max-width:720px;margin:0 auto">${intro}</p>
    </div>
    <div class="alq-office-grid fade-up">
      <div class="alq-office-copy">
        <h3>Carrer de Mejía Lequerica, 42</h3>
        <p>Puedes pasar sin cita en horario de atención o concertar visita al despacho para revisar contrato, expediente o plan de rotación de inquilinos.</p>
        <address class="alq-office-address">
          <strong>Nueva Habitat</strong><br/>
          Carrer de Mejía Lequerica, 42<br/>
          08028 Barcelona · Les Corts
        </address>
        <p class="alq-office-meta">Metro <strong>L3 Zona Universitària</strong> y <strong>L3 Les Corts</strong>.</p>
        <div class="alq-office-actions">
          <a class="btn btn-gold" href="${MAP_OPEN_URL}" target="_blank" rel="noopener">Abrir en Google Maps</a>
          <a class="btn btn-outline" style="border-color:rgba(255,255,255,.4);color:#fff" href="tel:+34603656587">603 656 587</a>
        </div>
      </div>
      <div class="alq-office-map" aria-label="Mapa del despacho Nueva Habitat">
        <iframe title="Mapa — Carrer de Mejía Lequerica 42, Les Corts" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${MAP_EMBED_SRC}" allowfullscreen></iframe>
      </div>
    </div>
  </div>
</section>`;
}

function barcelonaKeysCallout() {
  return `<section style="padding:0 0 1rem">
  <div class="container">
    <div class="alq-scope-callout fade-up" role="note">
      <h3>Entrega de llaves en Barcelona</h3>
      <p>En landings de <strong>Barcelona y área metropolitana con equipo presencial</strong>, coordinamos la <strong>entrega y recogida de llaves</strong> con el inquilino (check-in, check-out, inventario). El propietario no tiene que mediar en persona con el inquilino.</p>
    </div>
  </div>
</section>`;
}

function genericNationalScopeCallout() {
  return `<section style="padding:0 0 1rem">
  <div class="container">
    <div class="alq-scope-callout is-warn fade-up" role="note">
      <h3>Gestión fuera de Barcelona (sin presencia física)</h3>
      <p>Esta página describe el servicio a nivel <strong>estatal</strong>. Fuera de Barcelona <strong>no hay oficina ni equipo en el inmueble</strong>: el <strong>propietario realiza la entrega de llaves</strong> y cualquier <strong>visita física o coordinación presencial</strong> en el piso (enseñar el piso, abrir puerta a técnicos si así lo acordáis, etc.). Nueva Habitat coordina <strong>documentación, contratos, calendario, incidencias por teléfono/panel y relación con el inquilino</strong>.</p>
    </div>
    <div class="alq-scope-callout fade-up" style="margin-top:1rem" role="note">
      <h3>¿Tu piso está en Barcelona?</h3>
      <p>Servicio presencial con entrega de llaves coordinada: <a href="/administracion-alquiler-temporada-barcelona">administración temporada Barcelona</a>.</p>
    </div>
  </div>
</section>`;
}

function barcelonaHubLinksCallout() {
  return `<div class="alq-scope-callout fade-up" style="margin:2rem auto;max-width:920px">
    <h3>Zonas Barcelona</h3>
    <p>Landings con equipo presencial en Les Corts: <a href="/administracion-alquiler-temporada-les-corts">Les Corts</a> · <a href="/administracion-alquiler-temporada-eixample">Eixample</a> · <a href="/administracion-alquiler-temporada-l-hospitalet">L'Hospitalet</a>.</p>
  </div>`;
}

module.exports = {
  OFFICE_SCOPE_STYLES,
  officeMapSection,
  barcelonaKeysCallout,
  genericNationalScopeCallout,
  barcelonaHubLinksCallout,
};