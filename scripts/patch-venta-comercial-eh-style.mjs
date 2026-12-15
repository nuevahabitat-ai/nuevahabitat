/**
 * Aplica shell visual «elige honorarios» a venta-comercial-barcelona.html
 * Uso: node scripts/patch-venta-comercial-eh-style.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VC = path.join(ROOT, 'venta-comercial-barcelona.html');
const ELIGE = path.join(ROOT, 'elige-honorarios-venta-barcelona.html');

function extractStyle(html) {
  const m = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!m) throw new Error('style not found');
  return m[1];
}

const ehStyle = extractStyle(fs.readFileSync(ELIGE, 'utf8'));
const extraStyle = `
    .eh-form-band__grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(280px,400px);gap:2rem;align-items:start;max-width:1020px;margin:0 auto}
    .eh-form-band__copy h2{font-family:var(--font-serif);font-size:clamp(1.5rem,2.8vw,2.1rem);margin:0 0 1rem;line-height:1.22;color:#fff}
    .eh-form-band__copy p{margin:0 0 .85rem;line-height:1.68;color:rgba(255,255,255,.78);font-size:.97rem}
    .eh-form{background:#fff;color:var(--eh-ink);border-radius:18px;padding:1.75rem 1.5rem;box-shadow:0 14px 44px rgba(0,0,0,.22)}
    .eh-form .eh-form-title{font-family:var(--font-serif);font-size:1.35rem;margin:.25rem 0 1rem;line-height:1.25}
    .eh-form label{display:block;font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gris-medio);margin:-.35rem 0 .35rem}
    .eh-form input,.eh-form textarea{width:100%;padding:.8rem .95rem;border:1.5px solid var(--eh-sand);border-radius:10px;font-size:.9375rem;margin-bottom:.85rem;font-family:inherit}
    .eh-form textarea{resize:vertical;min-height:76px}
    .eh-office-band{margin-top:2.75rem;padding-top:2.5rem;border-top:1px solid rgba(255,255,255,.14)}
    .eh-office-grid{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr);gap:2rem;align-items:stretch;max-width:1020px;margin:0 auto}
    .eh-office-copy h3{font-family:var(--font-serif);font-size:clamp(1.35rem,2.4vw,1.65rem);margin:0 0 .85rem;color:#fff;line-height:1.25}
    .eh-office-copy p{color:rgba(255,255,255,.78);line-height:1.68;font-size:.95rem;margin:0 0 1rem}
    .eh-office-address{font-style:normal;line-height:1.65;color:var(--eh-accent-soft);margin:0 0 1.15rem;font-size:1.02rem}
    .eh-office-address strong{color:#fff;font-weight:600}
    .eh-office-meta{font-size:.875rem;color:rgba(255,255,255,.55);margin:0 0 1.25rem;line-height:1.55}
    .eh-office-actions{display:flex;flex-wrap:wrap;gap:.65rem}
    .eh-office-actions .btn-outline{border-color:rgba(255,255,255,.4);color:#fff}
    .eh-office-map{border-radius:16px;overflow:hidden;border:2px solid rgba(201,162,39,.4);min-height:min(52vw,320px);background:#1a1a1a}
    .eh-office-map iframe{width:100%;height:100%;min-height:min(52vw,320px);border:0;display:block}
    .eh-faq{max-width:920px;margin:0 auto;display:grid;gap:1rem}
    .eh-sticky-cta{position:fixed;bottom:env(safe-area-inset-bottom,0);left:0;right:0;z-index:998;padding:.65rem 1rem;background:rgba(246,241,232,.97);backdrop-filter:blur(10px);border-top:1px solid var(--eh-sand);box-shadow:0 -4px 20px rgba(0,0,0,.08);transform:translateY(110%);transition:transform .3s ease;pointer-events:none}
    .eh-sticky-cta.is-visible{transform:translateY(0);pointer-events:auto}
    .eh-sticky-cta .btn{width:100%;justify-content:center}
    @media(max-width:768px){
      .eh-form-band__grid,.eh-office-grid{grid-template-columns:1fr}
      .eh-form input,.eh-form textarea{font-size:16px}
    }
`;

const shellAfterNav = `<!-- BEGIN iv2500-eh-shell -->
<header class="eh-hero">
  <div class="eh-hero-copy fade-up">
    <p class="eh-kicker">Nueva Habitat · Agencia distinta</p>
    <h1 id="iv2500-h1">Inmobiliaria en Barcelona: venta digital + comercial por 2.500&nbsp;€ + IVA</h1>
    <p class="eh-hero-lead" id="iv2500-lead">Servicio <strong>integral</strong> (digital y presencial): mismo panel, Idealista y pisos.com y misma cualificación de compradores que el plan 1.999&nbsp;€ + IVA, más un <strong>pack de 20 visitas</strong> con comercial NuevaHabitat en Barcelona. Tras agotarlo: <strong>+20 visitas por 450&nbsp;€ + IVA</strong>. Honorarios fijos: <strong>2.500&nbsp;€ + IVA</strong> (50&nbsp;% al contratar y 50&nbsp;% en escritura).</p>
    <div class="eh-hero-actions">
      <a href="/registro?tipo=vender&amp;plan=digital_comercial_bcn" class="btn btn-gold">Contratar plan 2.500&nbsp;€</a>
      <a href="#valorar" class="btn btn-outline" style="border-color:rgba(255,255,255,.35);color:#fff">Valoración sin compromiso</a>
    </div>
    <p class="eh-hero-note" id="iv2500-note">Ideal si tu piso está en precio de mercado en Barcelona ciudad y crees que, con unas veinte visitas cualificadas, puedes cerrar sin abrir tú la puerta en cada cita.</p>
  </div>
  <div class="eh-hero-visual">
    <img class="eh-shot-main" id="iv2500-hero-img" src="imagenes/familia13.jpg" alt="Familia en un nuevo comienzo tras vender con tranquilidad en Barcelona" width="960" height="1280" loading="eager" decoding="async"/>
  </div>
</header>

<p class="eh-band">2.500&nbsp;€ + IVA · Pack 20 visitas NH · Digital + comercial solo Barcelona ciudad</p>

<section class="eh-section" style="padding-bottom:2rem">
  <div class="container">
    <article class="eh-manifesto fade-up">
      <div class="eh-manifesto-img">
        <img src="imagenes/familia1.jpg" alt="Familia en su hogar en Barcelona" loading="lazy" width="520" height="640"/>
      </div>
      <div class="eh-manifesto-body">
        <h2>Nueva Habitat es una inmobiliaria diferente</h2>
        <p>Nació con ganas de <strong>salir del modelo tradicional</strong>: malas prácticas, letra pequeña y honorarios que crecen con el precio del inmueble como si fuera una comisión especulativa. Nosotros apostamos por lo contrario: <strong>trato claro, equipo implicado y un importe fijo</strong> que conoces antes de firmar.</p>
        <div class="eh-pillars">
          <div class="eh-pillar">
            <strong>Buen servicio de verdad</strong>
            <span>Valoración honesta, portales, filtrado de visitas, negociación y seguimiento hasta escritura. Con comercial NH en el pack de visitas si no quieres enseñar el piso tú mismo.</span>
          </div>
          <div class="eh-pillar">
            <strong>Precio fijo y reducido</strong>
            <span><strong>2.500&nbsp;€ + IVA</strong> por la venta digital + comercial en Barcelona — muy por debajo de un 3–6&nbsp;% sobre el precio de tu piso. Incluye <strong>pack de 20 visitas</strong> presenciales; ampliable con otro pack de 20 por <strong>450&nbsp;€ + IVA</strong>.</span>
          </div>
          <div class="eh-pillar">
            <strong>Contra las comisiones infladas</strong>
            <span>En Nueva Habitat el honorario no es un porcentaje oculto: es un precio cerrado. Así evitas sorpresas y vendes con expediente digital y tranquilidad para la familia.</span>
          </div>
        </div>
      </div>
    </article>
  </div>
</section>

<section class="eh-section" id="equipo" style="background:var(--eh-paper)">
  <div class="container">
    <div class="eh-section-head fade-up">
      <h2>Las personas detrás de tu venta</h2>
      <p id="iv2500-equipo-intro">En Nueva Habitat lo primero es el <strong>servicio</strong>, la <strong>profesionalidad</strong> y un <strong>trabajo ético</strong>. No somos un call center: conoces a quienes llevan tu operación en Barcelona.</p>
    </div>
    <div class="eh-profiles">
      <article class="eh-profile eh-profile--portrait fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/juan.jpg" alt="Juan — CEO y socio fundador de Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Juan</h2>
          <p class="eh-profile__role">CEO y socio fundador · Nueva Habitat</p>
          <p>Larga trayectoria en el sector inmobiliario y especialista en el área de Barcelona y su entorno. Años de experiencia avalan un trato cercano, dedicación al detalle y máxima profesionalidad en cada expediente.</p>
          <p>Agente inmobiliario honesto y servicial: te acompaña en todo el proceso de venta — valoración, estrategia, visitas con comercial NH, negociación y cierre — junto con Daniel, con la misma exigencia desde el primer día.</p>
          <ul class="eh-profile__bullets">
            <li>Conocimiento profundo del mercado barcelonés</li>
            <li>Trato directo, sin intermediarios innecesarios</li>
            <li>Honorarios claros y servicio implicado</li>
          </ul>
        </div>
      </article>
      <article class="eh-profile eh-profile--portrait eh-profile--reverse fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/daniel.jpg" alt="Daniel — CEO y socio fundador de Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Daniel</h2>
          <p class="eh-profile__role">CEO y socio fundador · Nueva Habitat</p>
          <p>Más de <strong>veinte años de experiencia</strong> en el sector inmobiliario. Experto en <strong>cierres</strong> y en la <strong>gestión integral de la venta</strong>, especializado en Barcelona capital y operaciones que exigen rigor documental y coordinación con comprador, banco y notaría.</p>
          <p>Trabaja codo a codo con Juan para que tu venta avance con seguridad: desde el contrato de intermediación hasta la escritura, con el mismo compromiso ético y moral que define a Nueva Habitat.</p>
          <ul class="eh-profile__bullets">
            <li>Negociación, arras y escritura con seguimiento continuo</li>
            <li>Panel, FIRMACERT y expediente bajo control</li>
            <li>Precio fijo y honestidad en cada paso</li>
          </ul>
        </div>
      </article>
      <article class="eh-profile eh-profile--landscape fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/equipo-reunion.jpg" alt="Equipo Nueva Habitat con clientes en reunión y documentación ante notaría" width="960" height="600" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Servicio al cliente</span>
          <h2>Contigo en cada fase</h2>
          <p class="eh-profile__role">Profesionalidad que se nota en las reuniones y en el día a día</p>
          <p>Vendedores y compradores no son un número de expediente: explicamos el plan <strong>digital + comercial</strong>, el <strong>pack de visitas</strong>, los plazos y la documentación con claridad. Para Nueva Habitat lo principal es que entiendas el proceso y sientas que hay un equipo real detrás del anuncio.</p>
          <p>Resolución de dudas, seguimiento entre visitas y comunicación constante — ese es el estándar con el que queremos que compares cualquier otra agencia.</p>
        </div>
      </article>
      <article class="eh-profile eh-profile--landscape eh-profile--reverse fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/equipo-clientes.jpg" alt="Clientes y equipo Nueva Habitat tras una operación cerrada" width="960" height="600" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Ética y confianza</span>
          <h2>Personas, no comisiones</h2>
          <p class="eh-profile__role">Buen trabajo moral y técnico</p>
          <p>Creemos en una inmobiliaria distinta: sin malas prácticas, sin comisiones especulativas y con un trato respetuoso a propietarios, compradores y colaboradores. La foto resume lo que buscamos: operaciones cerradas con confianza y trato humano.</p>
          <p id="iv2500-equipo-cierre">Si contratas el plan a 2.500&nbsp;€ + IVA con visitas NH, el compromiso es el mismo: servicio serio, precio fijo y equipo de Barcelona que responde cuando lo necesitas.</p>
        </div>
      </article>
    </div>
  </div>
</section>
<!-- END iv2500-eh-shell -->

`;

const workSection = `<!-- BEGIN iv2500-work-photos -->
<section class="eh-section" id="como-trabajamos" style="background:#fff">
  <div class="container">
    <div class="eh-section-head fade-up">
      <h2>Digital + comercial: cómo repartimos el trabajo</h2>
      <p>Misma base tecnológica que el plan 1.999&nbsp;€ + IVA; un comercial NH ejecuta el pack de visitas presenciales en Barcelona mientras tú sigues el expediente en el panel.</p>
    </div>
    <div class="eh-work-grid fade-up">
      <article class="eh-work-card">
        <div class="eh-work-card__media">
          <img src="imagenes/inmobiliario4.jpg" alt="Gestión digital del expediente de venta" loading="lazy" width="640" height="400"/>
          <span class="eh-work-card__tag">Expediente digital</span>
        </div>
        <div class="eh-work-card__body">
          <h3>Panel, portales y negociación</h3>
          <ul class="eh-work-card__list">
            <li>Valoración, precio de salida y publicación en Idealista y pisos.com</li>
            <li>Filtro de compradores antes de agendar</li>
            <li>Negociación, arras y coordinación hasta escritura</li>
            <li>Documentación, FIRMACERT y pagos 50&nbsp;% + 50&nbsp;%</li>
          </ul>
        </div>
      </article>
      <article class="eh-work-card">
        <div class="eh-work-card__media">
          <img src="imagenes/comercial1.jpg" alt="Comercial Nueva Habitat en visita al piso en Barcelona" loading="lazy" width="640" height="400"/>
          <span class="eh-work-card__tag">Pack visitas NH</span>
        </div>
        <div class="eh-work-card__body">
          <h3>Comercial en el piso (hasta 20 visitas)</h3>
          <ul class="eh-work-card__list">
            <li>El comercial enseña el inmueble y cualifica interés en persona</li>
            <li>Informe en panel en menos de 24&nbsp;h tras cada visita</li>
            <li>Tú no necesitas estar en casa en cada cita</li>
            <li>Pack extra de 20 visitas por 450&nbsp;€ + IVA si lo necesitas</li>
          </ul>
        </div>
      </article>
    </div>
    <p class="eh-work-bridge fade-up">Por <strong>2.500&nbsp;€ + IVA</strong> unes tecnología y presencia profesional sin pagar comisión % ni el paquete integral de la venta clásica (3.500&nbsp;€ + IVA).</p>
  </div>
</section>

<section class="eh-section" style="background:var(--eh-paper)">
  <div class="container eh-split">
    <div class="fade-up">
      <h2 style="font-family:var(--font-serif);font-size:clamp(1.65rem,2.8vw,2.1rem);margin:0 0 1rem">Qué incluye el plan a 2.500&nbsp;€ + IVA</h2>
      <p style="color:var(--gris-texto);line-height:1.7;margin:0">El importe no depende del precio de tu piso ni de cuántos meses esté en venta. Incluye expediente digital completo y <strong>pack de 20 visitas</strong> con comercial NH en Barcelona ciudad.</p>
      <ul class="eh-checklist">
        <li>Panel vendedor, documentación y publicación Idealista + pisos.com</li>
        <li>Cualificación de compradores y calendario de visitas</li>
        <li>Hasta 20 visitas presenciales con comercial NuevaHabitat</li>
        <li>Negociación, arras y seguimiento hasta escritura</li>
        <li>50&nbsp;% al contratar (Stripe) y 50&nbsp;% en escritura</li>
      </ul>
    </div>
    <img src="imagenes/inmobiliario5.jpg" alt="Comercial Nueva Habitat visita piso en Barcelona" loading="lazy" class="fade-up" width="800" height="600"/>
  </div>
  <div class="container">
    <div class="eh-photos fade-up">
      <div class="eh-photo-card"><img src="imagenes/contrato1.jpg" alt="Contrato de intermediación claro" loading="lazy"/><span>Contrato claro · sin letra pequeña</span></div>
      <div class="eh-photo-card"><img src="imagenes/comercial4.jpg" alt="Equipo comercial implicado" loading="lazy"/><span>Comercial NH en visitas cualificadas</span></div>
      <div class="eh-photo-card"><img src="imagenes/familia3.jpg" alt="Familia tranquila tras la venta" loading="lazy"/><span>Tu venta, con tranquilidad para la familia</span></div>
    </div>
  </div>
</section>
<!-- END iv2500-work-photos -->

`;

let html = fs.readFileSync(VC, 'utf8');

html = html.replace(/<style>[\s\S]*?<\/style>/, `<style>${ehStyle}${extraStyle}\n  </style>`);

html = html.replace(/<body([^>]*)>/, '<body class="eh-page"$1>');
html = html.replace(/<body class="eh-page"([^>]*)\sclass="eh-page"/, '<body class="eh-page"$1');

html = html.replace(
  /meta property="og:image" content="[^"]+"/,
  'meta property="og:image" content="https://www.nuevahabitat.com/imagenes/familia13.jpg"',
);

const heroRe = /<section class="nh-svc-hero">[\s\S]*?<\/section>\s*\n/;
if (heroRe.test(html)) {
  html = html.replace(heroRe, '');
} else if (!html.includes('BEGIN iv2500-eh-shell')) {
  throw new Error('nh-svc-hero not found and shell not present');
}

if (!html.includes('BEGIN iv2500-eh-shell')) {
  html = html.replace(
    /(<\/nav>\s*\n)/,
    `$1\n${shellAfterNav}\n`,
  );
}

if (!html.includes('BEGIN iv2500-work-photos')) {
  html = html.replace(
    /(<section class="testimonios lc-testimonios")/,
    `${workSection}$1`,
  );
}

fs.writeFileSync(VC, html, 'utf8');
console.log('Patched', path.basename(VC));