/**
 * Genera landings administración alquiler temporada: Barcelona hub + zonas.
 * node scripts/scaffold-admin-alquiler-temporada-barcelona.mjs
 */
import fs from 'fs';
import path from 'path';
import {
  OFFICE_SCOPE_STYLES,
  officeMapSection,
  barcelonaKeysCallout,
  genericNationalScopeCallout,
  barcelonaHubLinksCallout,
  adminAlquilerGestoresSection,
} from '../lib/alquiler-landings-scope.js';

const ROOT = path.join(import.meta.dirname, '..');
const GENERIC = path.join(ROOT, 'administracion-alquiler-temporada.html');

/** @type {Record<string, object>} */
const ZONES = {
  barcelona: {
    slug: 'administracion-alquiler-temporada-barcelona',
    label: 'Barcelona',
    breadcrumb: 'Barcelona',
    overline: 'Barcelona ciudad y área metropolitana',
    h1: 'Administración alquiler temporada<br/>en Barcelona.',
    heroLead:
      'Gestión dedicada a rotación de inquilinos: <strong>120 €/mes IVA incluido</strong> y <strong>60 €</strong> por contrato, rescisión o alta de habitación. En Barcelona coordinamos <strong>entrega de llaves</strong>, visitas al piso y operativa presencial desde Les Corts.',
    heroBg: 'imagenes/interior11.jpg',
    metaTitle: 'Administración alquiler temporada Barcelona · 120 €/mes · presencial · NuevaHabitat',
    metaDesc:
      'Administración de alquiler de temporada en Barcelona: 120 €/mes, 60 € por rotación. Entrega de llaves coordinada, despacho en Les Corts y gestión sin contacto propietario–inquilino.',
    trust: ['Entrega llaves coordinada', 'Despacho Les Corts', '120 €/mes temporada', '60 € por rotación'],
    areaServed: 'Barcelona y área metropolitana',
    hubLinks: true,
    officeMap: true,
    origen: 'web_admin_alquiler_temporada_barcelona',
  },
  'les-corts': {
    slug: 'administracion-alquiler-temporada-les-corts',
    label: 'Les Corts',
    breadcrumb: 'Les Corts',
    overline: 'Les Corts · Numància · Zona Universitaria',
    h1: 'Administración temporada<br/>en Les Corts.',
    heroLead:
      'Pisos con rotación en <strong>Les Corts</strong> (08028, 08034): misma gestión que la página de Barcelona, con <strong>oficina en Mejía Lequerica 42</strong> y entrega de llaves coordinada. <strong>120 €/mes</strong> + <strong>60 €</strong> por trámite de inquilino.',
    heroBg: 'imagenes/lescorts1.jpg',
    metaTitle: 'Administración alquiler temporada Les Corts · 120 €/mes · NuevaHabitat',
    metaDesc:
      'Administración alquiler temporada en Les Corts: 120 €/mes, entrega de llaves coordinada, despacho en el distrito. 60 € por contrato o rescisión.',
    trust: ['Sede en el distrito', 'Llaves coordinadas', '120 €/mes', 'Panel propietario'],
    areaServed: 'Les Corts, Numància, Pedralbes, Zona Universitaria',
    hubParent: 'barcelona',
    officeMap: true,
    origen: 'web_admin_alquiler_temporada_les_corts',
  },
  eixample: {
    slug: 'administracion-alquiler-temporada-eixample',
    label: 'Eixample',
    breadcrumb: 'Eixample',
    overline: 'Eixample · Sant Antoni · Sagrada Família',
    h1: 'Administración temporada<br/>en el Eixample.',
    heroLead:
      'Contratos de temporada y habitaciones en el <strong>Eixample</strong>: gestión desde nuestro despacho en <strong>Les Corts</strong>, con <strong>entrega de llaves coordinada</strong> en el inmueble. Cuota <strong>120 €/mes</strong>; rotaciones a <strong>60 €</strong>.',
    heroBg: 'imagenes/eixample1.jpg',
    metaTitle: 'Administración alquiler temporada Eixample · 120 €/mes · NuevaHabitat',
    metaDesc:
      'Administra alquiler de temporada en el Eixample Barcelona: rotación de inquilinos, llaves coordinadas desde equipo presencial Les Corts. 120 €/mes y 60 € por trámite.',
    trust: ['Equipo presencial BCN', 'Llaves coordinadas', 'Incidencias y LAU', 'Cero contacto directo'],
    areaServed: 'Eixample, Sant Antoni, Sagrada Família, 08009–08015',
    hubParent: 'barcelona',
    officeMap: false,
    origen: 'web_admin_alquiler_temporada_eixample',
  },
  'l-hospitalet': {
    slug: 'administracion-alquiler-temporada-l-hospitalet',
    label: "L'Hospitalet",
    breadcrumb: "L'Hospitalet",
    overline: "L'Hospitalet · Centre · Bellvitge",
    h1: "Administración temporada<br/>en L'Hospitalet.",
    heroLead:
      "Alquiler de temporada en <strong>L'Hospitalet de Llobregat</strong>: operamos con equipo presencial desde <strong>Les Corts</strong>, visitas al piso y <strong>entrega de llaves coordinada</strong>. <strong>120 €/mes IVA incl.</strong> + <strong>60 €</strong> por alta, baja o contrato de habitación.",
    heroBg: 'imagenes/hospitalet1.jpg',
    metaTitle: "Administración alquiler temporada L'Hospitalet · 120 €/mes · NuevaHabitat",
    metaDesc:
      "Gestión temporada en L'Hospitalet: 120 €/mes, 60 € por rotación, llaves coordinadas por equipo Barcelona. Sin hablar con el inquilino.",
    trust: ['Área metropolitana', 'Llaves coordinadas', '120 €/mes', '60 € rotación'],
    areaServed: "L'Hospitalet de Llobregat, Centre, Bellvitge, Pubilla Cases",
    hubParent: 'barcelona',
    officeMap: false,
    origen: 'web_admin_alquiler_temporada_l_hospitalet',
  },
};

function patchGeneric() {
  let html = fs.readFileSync(GENERIC, 'utf8');
  if (!html.includes('Gestión fuera de Barcelona')) {
    html = html.replace(
      '</section>\n\n<div class="container" style="margin-top:-1.25rem',
      `</section>\n${OFFICE_SCOPE_STYLES}\n${genericNationalScopeCallout()}\n<div class="container" style="margin-top:-1.25rem`
    );
    html = html.replace(
      'entrega de llaves coordinada e inventario cuando aplica.',
      'entrega de llaves <strong>realizada por el propietario</strong>; nosotros coordinamos documentación, calendario, inventario y comunicación con el inquilino.'
    );
    html = html.replace(
      '<td>Alta de inquilino, contrato revisado, coordinación de firma y entrega</td>',
      '<td>Alta de inquilino, contrato revisado y coordinación de firma (llaves: propietario fuera de Barcelona)</td>'
    );
    html = html.replace(
      '<title>Administración alquiler temporada Barcelona',
      '<title>Administración alquiler temporada España'
    );
    html = html.replace(
      'Administración de alquiler de temporada en Barcelona:',
      'Administración de alquiler de temporada en España (gestión remota fuera de Barcelona):'
    );
    html = html.replace(
      '<span class="overline">Propietarios · alquiler de temporada</span>',
      '<span class="overline">Propietarios · temporada · gestión nacional</span>'
    );
    html = html.replace(
      '<a href="/administracion-alquileres" class="btn btn-outline" style="font-size:.875rem">Larga duración · 59 €/mes</a>',
      '<a href="/administracion-alquileres" class="btn btn-outline" style="font-size:.875rem">Larga duración · 59 €/mes</a>\n    <a href="/administracion-alquiler-temporada-barcelona" class="btn btn-outline" style="font-size:.875rem">Barcelona presencial</a>'
    );
    fs.writeFileSync(GENERIC, html, 'utf8');
    console.log('Patched generic', GENERIC);
  }
}

function buildZone(key, z) {
  let html = fs.readFileSync(GENERIC, 'utf8');
  html = html.replace(
    adminAlquilerGestoresSection({ scope: 'nacional' }),
    adminAlquilerGestoresSection({ scope: 'barcelona' })
  );

  const canonical = `https://www.nuevahabitat.com/${z.slug}`;
  html = html
    .replace(
      /<title>[\s\S]*?<\/title>/,
      `<title>${z.metaTitle}</title>`
    )
    .replace(
      /<meta name="description" content="[^"]*"\/>/,
      `<meta name="description" content="${z.metaDesc}"/>`
    )
    .replace(/<meta property="og:url" content="[^"]*"\/>/, `<meta property="og:url" content="${canonical}"/>`)
    .replace(
      /<meta property="og:title" content="[^"]*"\/>/,
      `<meta property="og:title" content="${z.metaTitle.split('·')[0].trim()}"/>`
    )
    .replace(
      /<meta property="og:description" content="[^"]*"\/>/,
      `<meta property="og:description" content="${z.metaDesc}"/>`
    )
    .replace(/<link rel="canonical" href="[^"]*"\/>/, `<link rel="canonical" href="${canonical}"/>`);

  // Remove generic national warning blocks from zone pages
  html = html.replace(genericNationalScopeCallout(), '');
  html = html.replace(/<section style="padding:0 0 1rem">\s*<div class="container">\s*<div class="alq-scope-callout is-warn[\s\S]*?<\/section>/g, '');

  html = html.replace(
    '<span class="overline">Propietarios · temporada · gestión nacional</span>',
    `<span class="overline">${z.overline}</span>`
  );
  html = html.replace(
    '<h1>Administración de alquiler<br/>de temporada, sin fricción.</h1>',
    `<h1>${z.h1}</h1>`
  );
  html = html.replace(
    /<p>Mismo modelo que en <a href="\/administracion-alquileres"[\s\S]*?<\/p>/,
    `<p>${z.heroLead}</p>`
  );
  html = html.replace(
    "style=\"background-image:url('imagenes/interior11.jpg')\"",
    `style="background-image:url('${z.heroBg}')"`
  );

  // Breadcrumb
  html = html.replace(
    /<li><a href="\/administracion-alquileres">Administración de alquileres<\/a><\/li>\s*<li aria-hidden="true">\/<\/li>\s*<li><span aria-current="page">Temporada<\/span><\/li>/,
    `<li><a href="/administracion-alquiler-temporada">Temporada</a></li>
      <li aria-hidden="true">/</li>
      <li><a href="/administracion-alquiler-temporada-barcelona">Barcelona</a></li>
      <li aria-hidden="true">/</li>
      <li><span aria-current="page">${z.breadcrumb}</span></li>`
  );
  if (key === 'barcelona') {
    html = html.replace(
      /<li><a href="\/administracion-alquiler-temporada-barcelona">Barcelona<\/a><\/li>\s*<li aria-hidden="true">\/<\/li>\s*/,
      ''
    );
    html = html.replace(
      /<li><span aria-current="page">Barcelona<\/span><\/li>/,
      '<li><span aria-current="page">Barcelona</span></li>'
    );
    html = html.replace(
      /Breadcrumb fix/,
      ''
    );
    // Simpler breadcrumb for barcelona hub
    html = html.replace(
      `<li><a href="/administracion-alquiler-temporada">Temporada</a></li>
      <li aria-hidden="true">/</li>
      <li><a href="/administracion-alquiler-temporada-barcelona">Barcelona</a></li>
      <li aria-hidden="true">/</li>
      <li><span aria-current="page">Barcelona</span></li>`,
      `<li><a href="/administracion-alquiler-temporada">Temporada</a></li>
      <li aria-hidden="true">/</li>
      <li><span aria-current="page">Barcelona</span></li>`
    );
  }

  // Trust bar
  const trustHtml = z.trust
    .map((t, i) => {
      const div = `<div class="trust-item">${t}</div>`;
      return i ? `<div class="trust-divider"></div>${div}` : div;
    })
    .join('\n      ');
  html = html.replace(
    /(<div class="trust-bar-inner">)[\s\S]*?(<\/div>\s*<\/div>\s*<\/div>\s*<section class="alq-journey")/,
    `$1\n      ${trustHtml}\n    $2`
  );

  // Rotación: Barcelona coordinated keys
  html = html.replace(
    'entrega de llaves <strong>realizada por el propietario</strong>; nosotros coordinamos documentación, calendario, inventario y comunicación con el inquilino.',
    'entrega de llaves <strong>coordinada por Nueva Habitat</strong> en el inmueble, más inventario y comunicación con el inquilino.'
  );
  html = html.replace(
    '<td>Alta de inquilino, contrato revisado y coordinación de firma (llaves: propietario fuera de Barcelona)</td>',
    '<td>Alta de inquilino, contrato revisado, firma y entrega de llaves coordinada en el piso</td>'
  );

  // Regime bar - highlight barcelona
  if (key !== 'barcelona') {
    html = html.replace(
      '<a href="/administracion-alquiler-temporada-barcelona" class="btn btn-outline" style="font-size:.875rem">Barcelona presencial</a>',
      `<a href="/administracion-alquiler-temporada-barcelona" class="btn btn-outline" style="font-size:.875rem">${z.label}</a>`
    );
  }

  // Insert barcelona keys callout after trust bar
  const insertAfterTrust = `</div>\n</div>\n\n${barcelonaKeysCallout()}\n`;
  if (!html.includes('Entrega de llaves en Barcelona')) {
    html = html.replace('</div>\n</div>\n\n<section class="alq-journey"', `${insertAfterTrust}<section class="alq-journey"`);
  }

  if (z.hubLinks) {
    html = html.replace(
      barcelonaKeysCallout(),
      `${barcelonaKeysCallout()}\n${barcelonaHubLinksCallout()}`
    );
  }

  if (z.officeMap) {
    const map = officeMapSection({
      zoneLabel: key === 'barcelona' ? 'Barcelona y área metropolitana' : z.label,
    });
    if (!html.includes('id="despacho"')) {
      html = html.replace('<!-- NH_CALL_SEBASTIAN -->', `${map}\n<!-- NH_CALL_SEBASTIAN -->`);
    }
  } else {
    // Link to despacho on hub
    html = html.replace(
      '</section>\n<!-- NH_CALL_SEBASTIAN -->',
      `<section style="padding:2rem 0;background:var(--blanco)"><div class="container"><p style="text-align:center;color:var(--gris-texto);font-size:.9375rem">Despacho y mapa: <a href="/administracion-alquiler-temporada-barcelona#despacho">Les Corts · Mejía Lequerica 42</a>.</p></div></section>\n<!-- NH_CALL_SEBASTIAN -->`
    );
  }

  html = html.replace("origen: 'web_admin_alquiler_temporada'", `origen: '${z.origen}'`);

  const out = path.join(ROOT, `${z.slug}.html`);
  fs.writeFileSync(out, html, 'utf8');
  console.log('Wrote', out);
}

patchGeneric();
for (const [key, z] of Object.entries(ZONES)) {
  buildZone(key, z);
}