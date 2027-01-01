/**
 * One-off patch: administracion-alquiler-temporada.html from copied larga-duración template.
 * node scripts/patch-admin-alquiler-temporada-page.mjs
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..');
const FILE = path.join(ROOT, 'administracion-alquiler-temporada.html');
let html = fs.readFileSync(FILE, 'utf8');

const ROTACION_SECTION = `
<section class="alq-price-band" style="padding:4rem 0;background:var(--blanco)">
  <div class="container" style="max-width:920px">
    <div class="text-center fade-up" style="margin-bottom:2rem">
      <span class="overline">Rotación de inquilinos</span>
      <h2 class="section-title">60 € por cada trámite de entrada o salida</h2>
      <p class="section-subtitle" style="max-width:720px;margin:0 auto">La cuota de 120 €/mes cubre la gestión dedicada del día a día. Cada vez que hay <strong>alta, contrato nuevo o rescisión</strong> de un inquilino (piso completo o habitación), facturamos <strong>60 € IVA incluido</strong> por trámite: borrador, firma, entrega de llaves coordinada e inventario cuando aplica.</p>
    </div>
    <div class="fade-up" style="overflow-x:auto">
      <table class="alq-compare-table">
        <thead>
          <tr><th scope="col">Concepto</th><th scope="col">Qué incluye</th><th scope="col">Precio</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Nuevo contrato de alquiler</strong></td><td>Alta de inquilino, contrato revisado, coordinación de firma y entrega</td><td>60 € IVA incl.</td></tr>
          <tr><td><strong>Rescisión / fin de contrato</strong></td><td>Comunicaciones, acta de salida, propuesta de cargos documentada y cierre de expediente del inquilino</td><td>60 € IVA incl.</td></tr>
          <tr><td><strong>Alta en habitación</strong></td><td>Contrato por habitación en piso compartido, inventario de la habitación y alta del nuevo inquilino</td><td>60 € IVA incl.</td></tr>
          <tr><td><strong>Administración mensual</strong></td><td>Incidencias, mediación, pagos, proveedores — mismo alcance que larga duración, con foco en rotación</td><td>120 €/mes IVA incl.</td></tr>
        </tbody>
      </table>
    </div>
    <p style="margin-top:1.25rem;font-size:.875rem;color:var(--gris-texto);text-align:center">¿Alquiler anual estable? <a href="/administracion-alquileres">Administración larga duración 59 €/mes</a>.</p>
  </div>
</section>
`;

html = html
  .replace(
    /<title>[\s\S]*?<\/title>/,
    '<title>Administración alquiler temporada Barcelona · 120 €/mes · rotación de inquilinos · NuevaHabitat</title>'
  )
  .replace(
    /<meta name="description" content="[^"]*"\/>/,
    '<meta name="description" content="Administración de alquiler de temporada en Barcelona: gestión dedicada por 120 €/mes IVA incl. Mismo servicio que larga duración, adaptado a más rotación. 60 € IVA incl. por cada contrato nuevo, rescisión o alta de habitación."/>'
  )
  .replace(
    /<meta property="og:url" content="[^"]*"\/>/,
    '<meta property="og:url" content="https://www.nuevahabitat.com/administracion-alquiler-temporada"/>'
  )
  .replace(
    /<meta property="og:title" content="[^"]*"\/>/,
    '<meta property="og:title" content="Administración alquiler temporada · 120 €/mes · rotación"/>'
  )
  .replace(
    /<meta property="og:description" content="[^"]*"\/>/,
    '<meta property="og:description" content="120 €/mes IVA incl. para administrar alquileres de temporada. 60 € por contrato nuevo, rescisión o alta de habitación. Sin contacto propietario–inquilino."/>'
  )
  .replace(
    /<link rel="canonical" href="[^"]*"\/>/,
    '<link rel="canonical" href="https://www.nuevahabitat.com/administracion-alquiler-temporada"/>'
  );

const schemaBlock = `[
  {
    "@context": "https://schema.org",
    "@type": "Service",
    "name": "Administración de alquiler de temporada NuevaHabitat",
    "provider": {
      "@type": "RealEstateAgent",
      "name": "NuevaHabitat",
      "telephone": ["+34603656587", "+34643877644"],
      "areaServed": "Barcelona y área metropolitana"
    },
    "description": "Administración de alquileres de temporada por 120 euros al mes IVA incluido, con gestión de rotación de inquilinos.",
    "offers": {
      "@type": "Offer",
      "price": "120",
      "priceCurrency": "EUR",
      "description": "Cuota mensual IVA incluido para alquiler de temporada"
    }
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Inicio", "item": "https://www.nuevahabitat.com/" },
      { "@type": "ListItem", "position": 2, "name": "Administración de alquileres", "item": "https://www.nuevahabitat.com/administracion-alquileres" },
      { "@type": "ListItem", "position": 3, "name": "Temporada", "item": "https://www.nuevahabitat.com/administracion-alquiler-temporada" }
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      { "@type": "Question", "name": "¿Cuánto cuesta la administración de alquiler de temporada?", "acceptedAnswer": { "@type": "Answer", "text": "120 euros al mes IVA incluido por la gestión dedicada. Cada contrato nuevo, rescisión o alta de habitación se factura aparte a 60 euros IVA incluido por trámite." }},
      { "@type": "Question", "name": "¿En qué se diferencia de la administración de larga duración?", "acceptedAnswer": { "@type": "Answer", "text": "El alcance operativo es el mismo: incidencias, mediación y cero contacto propietario-inquilino. En temporada hay más rotación, por eso la cuota mensual es 120 euros y los trámites de entrada y salida de inquilinos van a 60 euros cada uno." }},
      { "@type": "Question", "name": "¿Gestionáis pisos por habitaciones?", "acceptedAnswer": { "@type": "Answer", "text": "Sí. Cada alta de inquilino en una habitación con contrato propio se tramita a 60 euros IVA incluido, además de la cuota mensual de administración." }}
    ]
  }
  ]`;

html = html.replace(
  /<script type="application\/ld\+json" id="nh-seo-static">[\s\S]*?<\/script>/,
  `<script type="application/ld+json" id="nh-seo-static">${schemaBlock}</script>`
);

html = html.replace(
  /<span aria-current="page">Administración de alquileres<\/span>/,
  '<a href="/administracion-alquileres">Administración de alquileres</a><li aria-hidden="true">/</li><li><span aria-current="page">Temporada</span>'
);

html = html.replace(
  '<span class="overline">Propietarios · alquiler larga duración</span>',
  '<span class="overline">Propietarios · alquiler de temporada</span>'
);

html = html.replace(
  '<h1>Administración de alquileres<br/>sin hablar con el inquilino.</h1>',
  '<h1>Administración de alquiler<br/>de temporada, sin fricción.</h1>'
);

html = html.replace(
  '<p>Primero conocemos tu caso y tu vivienda. Después formalizamos el servicio. A partir de ahí, gestionamos incidencias, seguimiento y mediación: tú cobras la renta en tu cuenta y nosotros vigilamos que todo esté al día.</p>',
  '<p>Mismo modelo que en <a href="/administracion-alquileres" style="color:inherit;text-decoration:underline">administración de larga duración</a>, pero con <strong>gestión más dedicada</strong>: más entradas y salidas de inquilinos, contratos por temporada o habitaciones y coordinación de cada rotación. Tú no hablas con el inquilino; nosotros llevamos el proceso de punta a punta.</p>'
);

html = html.replace(
  '<div class="alq-hero-badge"><strong>59 €</strong> / mes · IVA incluido · larga duración</div>',
  '<div class="alq-hero-badge"><strong>120 €</strong> / mes · IVA incluido · temporada</div>'
);

const regimeBar = `
<div class="container" style="margin-top:-1.25rem;margin-bottom:.5rem">
  <div class="fade-up" style="display:flex;flex-wrap:wrap;gap:.5rem;justify-content:center">
    <a href="/administracion-alquileres" class="btn btn-outline" style="font-size:.875rem">Larga duración · 59 €/mes</a>
    <span class="btn btn-gold" style="font-size:.875rem;pointer-events:none">Temporada · 120 €/mes</span>
  </div>
</div>
`;
html = html.replace('</section>\n\n<div class="trust-bar">', `</section>\n${regimeBar}\n<div class="trust-bar">`);

// Journey step 2 price
html = html.replace(
  'administración de alquiler (59 €/mes IVA incluido)',
  'administración de alquiler de temporada (120 €/mes IVA incluido; 60 € por contrato o rescisión)'
);

// Renta clarity subtitle
html = html.replace(
  'administración de 59 €/mes y qué contratas aparte',
  'administración de 120 €/mes y qué contratas aparte (incluidos trámites de rotación)'
);

// Service card larga duración -> temporada
html = html.replace(
  /<h3>Alquileres de larga duración<\/h3>[\s\S]*?<\/article>/,
  `<h3>Alquiler de temporada y rotación</h3>
          <p>Pensado para contratos de temporada, estancias medias y pisos con <strong>varios inquilinos al año</strong>. Cuota: <strong>120 € al mes con IVA incluido</strong>. Cada alta, baja o contrato de habitación: <strong>60 € IVA incluido</strong>.</p>
        </div>
      </article>`
);

// Price band section
html = html.replace(
  '<h2 class="section-title light" style="margin-bottom:1rem">59 €/mes.<br/>IVA incluido.</h2>',
  '<h2 class="section-title light" style="margin-bottom:1rem">120 €/mes.<br/>IVA incluido.</h2>'
);
html = html.replace(
  'Cuota fija para la administración de alquileres de larga duración en el área metropolitana',
  'Cuota fija para la administración de alquiler de temporada en Barcelona y área metropolitana'
);
html = html.replace(
  '<div class="price">59 €<span>/mes</span></div>',
  '<div class="price">120 €<span>/mes</span></div>'
);
html = html.replace(
  '<p style="color:rgba(255,255,255,.75);font-size:.875rem;line-height:1.6;margin-bottom:1.5rem">IVA incluido · alquileres de larga duración</p>',
  '<p style="color:rgba(255,255,255,.75);font-size:.875rem;line-height:1.6;margin-bottom:1.5rem">IVA incluido · rotación: 60 € por contrato o rescisión</p>'
);

// Insert rotación section after first alq-price-band (before NH_CALL_SEBASTIAN)
html = html.replace('<!-- NH_CALL_SEBASTIAN -->', `${ROTACION_SECTION}\n<!-- NH_CALL_SEBASTIAN -->`);

// Compare table - add row or replace admin column header
html = html.replace(
  '<th scope="col">Administración 59 €/mes</th>',
  '<th scope="col">Administración (larga / temporada)</th>'
);
html = html.replace(
  '<td class="win">Sí — incidencias, mediación, calendario LAU</td>',
  '<td class="win">Sí — 59 € larga · 120 € temporada (+ 60 € rotación)</td>'
);

// FAQs - replace temporada FAQ and tipo alquiler
html = html.replace(
  /<button type="button" class="faq-q">¿Qué tipo de alquiler cubre la tarifa de 59 €\?<\/button>[\s\S]*?<\/div>\s*<\/div>/,
  `<button type="button" class="faq-q">¿Qué incluye la cuota de 120 €/mes?</button>
        <div class="faq-a"><div class="faq-a-inner">La misma gestión operativa que en larga duración: incidencias, reparaciones coordinadas, mediación, control de pagos y relación exclusiva inquilino–Nueva Habitat. La cuota es mayor porque en temporada dedicamos más tiempo a rotaciones, check-in/check-out y seguimiento de estancias más cortas.</div></div>
      </div>
      <div class="faq-item">
        <button type="button" class="faq-q">¿Qué cuesta cada cambio de inquilino?</button>
        <div class="faq-a"><div class="faq-a-inner"><strong>60 € IVA incluido</strong> por cada trámite: contrato nuevo de alquiler, rescisión o fin de contrato, y alta de inquilino en habitación (contrato por habitación). Son importes aparte de los 120 €/mes de administración.</div></div>
      </div>`
);

html = html.replace(
  /<button type="button" class="faq-q">¿Trabajáis alquileres de temporada o turísticos\?<\/button>[\s\S]*?<\/div>\s*<\/div>/,
  `<button type="button" class="faq-q">¿Gestionáis alquiler turístico con licencia?</button>
        <div class="faq-a"><div class="faq-a-inner">Esta landing cubre <strong>administración de alquiler de temporada</strong> (contratos temporales, medias estancias, habitaciones) con el mismo enfoque profesional que larga duración. El alquiler turístico de uso vacacional con licencia municipal tiene otro marco legal; consúltanos si tu caso encaja o necesitas orientación específica.</div></div>
      </div>`
);

// Panel demo text
html = html.replace('cuota 59 €/mes', 'cuota 120 €/mes (temporada)');
html = html.replace('la cuota de 59 €/mes cuando toque domiciliarla', 'la cuota de 120 €/mes y los trámites de rotación cuando toque');
html = html.replace(
  '59 €/mes IVA incluido · larga duración · cero contacto con el inquilino',
  '120 €/mes IVA incluido · temporada · 60 € por contrato o rescisión'
);

// Remove barrios hub on temporada page (too long, not zone-specific)
html = html.replace(/\n<!-- NH_HUB_BARRIOS_ALQUILER -->[\s\S]*?<\/section>\n\n\n<footer>/, '\n\n<footer>');

html = html.replace(
  "origen: 'web_admin_alquileres'",
  "origen: 'web_admin_alquiler_temporada'"
);

html = html.replace(
  "|| 'Solicitud administración de alquileres'",
  "|| 'Solicitud administración alquiler temporada'"
);

// Nav dropdown - add link (after admin link)
html = html.replace(
  '<a href="/administracion-alquileres" role="menuitem">Administración de alquileres</a>',
  '<a href="/administracion-alquileres" role="menuitem">Administración · larga duración</a>\n          <a href="/administracion-alquiler-temporada" role="menuitem">Administración · temporada</a>'
);
html = html.replace(
  '<a href="/administracion-alquileres">Alquileres · Administración de alquileres</a>',
  '<a href="/administracion-alquileres">Alquileres · Larga duración</a>\n  <a href="/administracion-alquiler-temporada">Alquileres · Temporada</a>'
);

html = html.replace(
  '<li><a href="/administracion-alquileres">Administración de alquileres</a></li>',
  '<li><a href="/administracion-alquileres">Administración larga duración</a></li>\n          <li><a href="/administracion-alquiler-temporada">Administración temporada</a></li>'
);

// Fix remaining cobro garantizado FAQ refs - leave 59 in cobro garantizado as "cuota base" -> change to temporada
html = html.replace(
  'dentro de la administración de 59 €/mes',
  'dentro de la cuota de administración (59 € larga · 120 € temporada)'
);

html = html.replace(
  'No. Nueva Habitat no ofrece cobro garantizado en la cuota de 59 €/mes',
  'No. Nueva Habitat no ofrece cobro garantizado en la cuota mensual de administración'
);

fs.writeFileSync(FILE, html, 'utf8');
console.log('Patched', FILE);