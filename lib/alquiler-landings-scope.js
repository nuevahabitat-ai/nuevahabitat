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

/**
 * Módulos Sebastián + Daniel (mismo layout que /nosotros) adaptados a administración de alquiler.
 * @param {{ scope?: 'nacional' | 'barcelona' }} [opts]
 */
function adminAlquilerGestoresSection(opts = {}) {
  const scope = opts.scope === 'barcelona' ? 'barcelona' : 'nacional';
  const intro =
    scope === 'barcelona'
      ? 'Conoces a <strong>Sebastián</strong> y a <strong>Daniel</strong> — no un call center. Son tus <strong>gestores de administración de alquiler</strong>: presencia en el inmueble en Barcelona y la misma operativa documentada en el resto de España.'
      : 'Conoces a <strong>Sebastián</strong> y a <strong>Daniel</strong> — no un call center. Gestionan la <strong>administración de tu alquiler en toda España</strong> por panel, teléfono y WhatsApp; en <strong>Barcelona</strong> también coordinan llaves y visitas al piso.';
  const sebastianP2 =
    scope === 'barcelona'
      ? 'En Barcelona coordina <strong>entradas y salidas</strong>, inventario, entrega de llaves y visitas al inmueble desde Les Corts. Fuera de la ciudad, la gestión es remota con el mismo criterio: calendario, incidencias filtradas y tú sin hablar con el inquilino.'
      : 'En toda España lleva el <strong>día a día</strong>: cobros de renta en el panel, mensajes con el inquilino, incidencias priorizadas y calendario cuando hay rotación (temporada). Fuera de Barcelona la <strong>entrega de llaves la hace el propietario</strong>; nosotros cerramos contrato, documentación y comunicación.';
  const danielP2 =
    scope === 'barcelona'
      ? 'En temporada y larga duración repasan <strong>LAU</strong>, cláusulas de estancia, fianzas y rescisiones. Con Sebastián cubren Barcelona con visitas y trámites, y el resto del país con expediente digital y respuestas que no dejan zonas grises.'
      : 'Contratos, renovaciones, actualización de renta y fin de contrato en lenguaje claro — larga duración o temporada. Coordina con Sebastián para que el panel refleje cada paso y el propietario sepa qué está pasando sin perseguir papeles.';

  return `<!-- BEGIN nh-equipo:admin-alquiler -->
<section class="eh-section eh-section--equipo" id="gestores" style="background:var(--eh-paper, var(--crema))">
  <div class="container">
    <div class="eh-section-head fade-up">
      <p class="overline" style="margin:0 0 .5rem;color:var(--oro);letter-spacing:.12em;text-transform:uppercase;font-size:.75rem;font-weight:600">Tus gestores</p>
      <h2>Las personas detrás de tu administración</h2>
      <p>${intro}</p>
    </div>
    <div class="eh-profiles">
      <article class="eh-profile eh-profile--portrait fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/juan.jpg" alt="Sebastián — gestor administración de alquiler Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Sebastián</h2>
          <p class="eh-profile__role">Gestor de administración de alquiler · CEO y socio fundador</p>
          <p>Para muchos propietarios es la <strong>primera voz</strong> de Nueva Habitat: qué incluye el servicio, cómo evitamos que hables con el inquilino y qué ocurre cuando entra una nueva estancia o se retrasa una renta. Prioriza que entiendas el plan <strong>antes</strong> de firmar, aunque eso implique ajustar expectativas sobre plazos o rotación.</p>
          <p>${sebastianP2}</p>
          <p>Cuota mensual y trámites de rotación hablados al inicio; disponibilidad real en la parte operativa — sin desaparecer cuando hay una incidencia o un cambio de inquilino.</p>
          <ul class="eh-profile__bullets">
            <li>Cobros, calendario e incidencias: tú no eres el interlocutor del inquilino</li>
            <li>Temporada: altas, rescisiones y habitaciones con trazabilidad en el panel</li>
            <li>${scope === 'barcelona' ? 'Barcelona: llaves, inventario y visitas coordinadas' : 'España: gestión remota; Barcelona con equipo presencial'}</li>
          </ul>
        </div>
      </article>
      <article class="eh-profile eh-profile--portrait eh-profile--reverse fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/daniel.jpg" alt="Daniel — gestor administración de alquiler Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Daniel</h2>
          <p class="eh-profile__role">Gestor de administración de alquiler · CEO y socio fundador</p>
          <p>Daniel lleva <strong>más de veinte años</strong> en el sector. Ha visto alquileres que se enredan por un contrato mal redactado, una fianza mal explicada o una renovación que nadie avisó a tiempo. En administración NH ese «alguien que ordena el expediente» suele ser él cuando el caso se complica.</p>
          <p>${danielP2}</p>
          <p>Honorarios fijos de administración y coste por trámite de rotación acordados al empezar — sin comisiones ocultas sobre la renta ni letra pequeña en el último día.</p>
          <ul class="eh-profile__bullets">
            <li>Contratos legibles y coordinación de firmas</li>
            <li>Renovaciones, desahucios amistosos y cierre de contrato con orden</li>
            <li>Mismo trato ético en larga duración, temporada y habitación</li>
          </ul>
        </div>
      </article>
    </div>
  </div>
</section>
<!-- END nh-equipo:admin-alquiler -->`;
}

module.exports = {
  OFFICE_SCOPE_STYLES,
  officeMapSection,
  barcelonaKeysCallout,
  genericNationalScopeCallout,
  barcelonaHubLinksCallout,
  adminAlquilerGestoresSection,
};