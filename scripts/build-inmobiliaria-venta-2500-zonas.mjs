/**
 * Landings SEO «inmobiliaria venta 2500 euros» (plan digital + comercial) por barrio.
 * Plantilla: venta-comercial-barcelona.html
 * Uso: node scripts/build-inmobiliaria-venta-2500-zonas.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'venta-comercial-barcelona.html');
const BASE_SLUG = 'venta-comercial-barcelona';

const LOCAL_MARK = { start: '<!-- BEGIN iv2500-local -->', end: '<!-- END iv2500-local -->' };

const BARIO_LINKS = [
  { href: '/inmobiliaria-venta-2500-euros-eixample-barcelona', label: "Inmobiliaria venta 2.500 € · l'Eixample" },
  { href: '/inmobiliaria-venta-2500-euros-les-corts-barcelona', label: 'Inmobiliaria venta 2.500 € · Les Corts' },
  { href: '/inmobiliaria-venta-2500-euros-sants-barcelona', label: 'Inmobiliaria venta 2.500 € · Sants' },
  { href: '/inmobiliaria-venta-2500-euros-gracia-barcelona', label: 'Inmobiliaria venta 2.500 € · Gràcia' },
  { href: '/inmobiliaria-venta-2500-euros-poblenou-barcelona', label: 'Inmobiliaria venta 2.500 € · Poblenou' },
];

/** @param {typeof ZONAS[number]} z */
function buildLocalSection(z) {
  const paras = z.localParas.map((p) => `<p>${p}</p>`).join('\n        ');
  const asideLinks = z.asideLinks
    .map((l) => `<a class="eh-local-link" href="${l.href}">${l.label}</a>`)
    .join('\n        ');
  return `${LOCAL_MARK.start}
<section class="eh-section eh-local" id="mercado-local" style="background:#fff;padding-top:1rem">
  <div class="container">
    <div class="eh-local-grid fade-up">
      <article class="eh-local-main">
        <h2>${z.localH2}</h2>
        ${paras}
      </article>
      <aside class="eh-local-aside">
        <p class="eh-local-aside__label">${z.asideLabel}</p>
        ${asideLinks}
        <p class="eh-local-note">${z.localNote}</p>
      </aside>
    </div>
  </div>
</section>
${LOCAL_MARK.end}`;
}

const commonAside = [
  { href: '/venta-comercial-barcelona', label: 'Ficha del plan digital + comercial' },
  { href: '/venta-digital-barcelona', label: 'Plan 100 % digital · 1.999 € + IVA' },
  { href: '/inmobiliaria-venta-2500-euros-barcelona', label: 'Hub inmobiliaria venta 2.500 € Barcelona' },
];

const localNote =
  'Mismo producto: <strong>2.500&nbsp;€ + IVA</strong>, expediente digital, <strong>pack de 20 visitas</strong> con comercial NH y pack extra de 20 por <strong>450&nbsp;€ + IVA</strong>. Solo viviendas en <strong>Barcelona ciudad</strong>.';

/** @type {Array<Record<string, unknown>>} */
const ZONAS = [
  {
    slug: 'inmobiliaria-venta-2500-euros-barcelona',
    heroImg: 'imagenes/familia13.jpg',
    pageTitle: 'Inmobiliaria venta 2.500 euros Barcelona · pack 20 visitas · NuevaHabitat',
    metaDesc:
      'Inmobiliaria en Barcelona con venta integral digital + comercial por 2.500 € + IVA: pack de 20 visitas presenciales, Idealista y pisos.com. Sin comisión % sobre el precio.',
    keywords:
      'inmobiliaria venta 2500 euros barcelona, inmobiliaria barcelona precio fijo visitas, vender piso sin hacer visitas barcelona, agencia inmobiliaria pack visitas barcelona',
    ogTitle: 'Inmobiliaria venta 2.500 euros Barcelona · NuevaHabitat',
    serviceJsonName: 'Inmobiliaria venta 2.500 euros Barcelona · digital + comercial',
    navSub: 'Barcelona · 2.500 €',
    heroBadge: 'Inmobiliaria Barcelona · pack 20 visitas NH',
    h1: 'Inmobiliaria en Barcelona: venta por 2.500 € + IVA sin que tú hagas las visitas',
    enZona: 'en Barcelona ciudad',
    contactH2: 'Te llamamos en Barcelona para valorar tu vivienda',
    testimonioLoc: 'Barcelona',
    zonaPlaceholder: 'Calle y barrio en Barcelona',
    localH2: 'Vender en Barcelona con inmobiliaria a precio fijo y comercial en visitas',
    asideLabel: 'Por barrio en Barcelona',
    asideLinks: [...BARIO_LINKS, ...commonAside.slice(0, 2)],
    localParas: [
      'Esta landing resume el <strong>servicio integral de venta</strong> digital + comercial en Barcelona: valoración, foto/vídeo, anuncio, portales, compradores cualificados y <strong>pack de 20 visitas</strong> con comercial in situ. Honorarios <strong>2.500&nbsp;€ + IVA el día de la escritura pública</strong>.',
      'Encaja cuando tu piso está en <strong>precio de mercado</strong> y crees que, con buena difusión y unas veinte visitas cualificadas, puedes cerrar sin abrir tú la puerta en cada cita. Si necesitas más visitas, contratas otro pack de 20 por <strong>450&nbsp;€ + IVA</strong>.',
      'Barcelona no es un mercado único: Eixample, Les Corts, Sants, Gràcia o Poblenou no comparten ritmo ni €/m². Tenemos páginas por barrio con contexto de demanda y enlaces al mismo plan.',
    ],
    localNote,
  },
  {
    slug: 'inmobiliaria-venta-2500-euros-eixample-barcelona',
    heroImg: 'imagenes/familia3.jpg',
    pageTitle: "Inmobiliaria venta 2.500 euros l'Eixample Barcelona · pack visitas · NuevaHabitat",
    metaDesc:
      "Inmobiliaria en l'Eixample (Barcelona): venta digital + comercial 2.500 € + IVA, pack 20 visitas con comercial NH. Idealista, pisos.com y panel vendedor.",
    keywords:
      "inmobiliaria venta 2500 euros eixample barcelona, vender piso eixample sin visitas, agencia inmobiliaria eixample precio fijo",
    ogTitle: "Inmobiliaria venta 2.500 € l'Eixample · NuevaHabitat",
    serviceJsonName: "Inmobiliaria venta 2.500 euros l'Eixample Barcelona",
    navSub: "l'Eixample",
    heroBadge: "l'Eixample · 2.500 € + IVA · visitas NH",
    h1: "Vender en l'Eixample con inmobiliaria: 2.500 € + IVA y comercial en las visitas",
    enZona: "en l'Eixample (Barcelona)",
    contactH2: "Te llamamos para valorar tu piso en l'Eixample",
    testimonioLoc: "l'Eixample",
    zonaPlaceholder: "Calle y zona en l'Eixample, Barcelona",
    localH2: "Inmobiliaria en l'Eixample: mercado y plan con pack de visitas",
    asideLabel: "Enlaces en l'Eixample",
    asideLinks: [
      { href: '/vender-como-particular-eixample-barcelona', label: 'Vender piso en l\'Eixample' },
      { href: '/inmobiliaria-precio-fijo-barcelona', label: 'Inmobiliaria precio fijo Barcelona' },
      ...commonAside,
    ],
    localParas: [
      "En <strong>l'Eixample</strong> el comprador compara el mismo día Dreta, Esquerra, Sagrada Família o Sant Antoni: rangos orientativos <strong>3.800–6.500&nbsp;€/m²</strong> en 2026 según planta, ascensor y calle. Un piso bien situado en precio de mercado suele generar interés si la ficha es clara.",
      'El plan <strong>2.500&nbsp;€ + IVA</strong> incluye <strong>20 visitas cualificadas</strong> con comercial NH: tú no tienes que recibir a cada comprador en casa. Tras agotar el pack, puedes ampliar con <strong>20 visitas más por 450&nbsp;€ + IVA</strong>.',
      'Micro-zona importa: orientación, ruido de Gran Via o Diagonal, y si el perfil es familia o inversión. Ajustamos precio de salida a cierres reales en tu manzana, no al anuncio más optimista del distrito.',
    ],
    localNote,
  },
  {
    slug: 'inmobiliaria-venta-2500-euros-les-corts-barcelona',
    heroImg: 'imagenes/lescorts1.jpg',
    pageTitle: 'Inmobiliaria venta 2.500 euros Les Corts Barcelona · pack visitas · NuevaHabitat',
    metaDesc:
      'Inmobiliaria en Les Corts: venta digital + comercial 2.500 € + IVA, pack 20 visitas NH. Zona Universitària, Maternitat y Pedralbes. Idealista y pisos.com.',
    keywords:
      'inmobiliaria venta 2500 euros les corts barcelona, vender piso les corts comercial visitas, agencia les corts precio fijo',
    ogTitle: 'Inmobiliaria venta 2.500 € Les Corts · NuevaHabitat',
    serviceJsonName: 'Inmobiliaria venta 2.500 euros Les Corts Barcelona',
    navSub: 'Les Corts',
    heroBadge: 'Les Corts · 2.500 € + IVA · visitas NH',
    h1: 'Inmobiliaria en Les Corts: venta 2.500 € + IVA con comercial en visitas',
    enZona: 'en Les Corts (Barcelona)',
    contactH2: 'Te llamamos para valorar tu vivienda en Les Corts',
    testimonioLoc: 'Les Corts',
    zonaPlaceholder: 'Calle y zona en Les Corts, Barcelona',
    localH2: 'Vender en Les Corts con inmobiliaria a precio fijo y visitas NH',
    asideLabel: 'Enlaces en Les Corts',
    asideLinks: [
      { href: '/vender-como-particular-les-corts-barcelona', label: 'Vender piso en Les Corts' },
      { href: '/inmobiliaria-precio-fijo-les-corts-barcelona', label: 'Inmobiliaria precio fijo Les Corts' },
      ...commonAside,
    ],
    localParas: [
      '<strong>Les Corts</strong> mezcla <strong>Zona Universitària</strong>, vivienda familiar en Maternitat-Sant Ramon y ticket alto en <strong>Pedralbes</strong>. Rangos orientativos <strong>3.400–5.200&nbsp;€/m²</strong>; confundir perfiles alarga la venta.',
      'Nuestro despacho está en el propio distrito (Mejía Lequerica). El plan <strong>digital + comercial</strong> combina panel online con <strong>pack de 20 visitas</strong> presenciales; el comercial enseña el piso y tú sigues ofertas en el panel.',
      'Quien compra aquí compara con Sarrià-Sant Gervasi o Esplugues. Si tu piso está bien valorado, unas veinte visitas cualificadas pueden bastar para elegir comprador sin comisión % sobre el precio de cierre.',
    ],
    localNote,
  },
  {
    slug: 'inmobiliaria-venta-2500-euros-sants-barcelona',
    heroImg: 'imagenes/familia6.jpg',
    pageTitle: 'Inmobiliaria venta 2.500 euros Sants Barcelona · pack visitas · NuevaHabitat',
    metaDesc:
      'Inmobiliaria en Sants (Barcelona): venta 2.500 € + IVA digital + comercial, pack 20 visitas NH. Sants-Badal, Hostafrancs y la Bordeta. Sin comisión %.',
    keywords:
      'inmobiliaria venta 2500 euros sants barcelona, vender piso sants sin hacer visitas, agencia inmobiliaria sants precio fijo',
    ogTitle: 'Inmobiliaria venta 2.500 € Sants · NuevaHabitat',
    serviceJsonName: 'Inmobiliaria venta 2.500 euros Sants Barcelona',
    navSub: 'Sants',
    heroBadge: 'Sants · 2.500 € + IVA · visitas NH',
    h1: 'Inmobiliaria en Sants: 2.500 € + IVA y comercial en el pack de visitas',
    enZona: 'en Sants (Barcelona)',
    contactH2: 'Te llamamos para valorar tu piso en Sants',
    testimonioLoc: 'Sants',
    zonaPlaceholder: 'Calle y zona en Sants, Barcelona',
    localH2: 'Vender en Sants: demanda, precio y plan inmobiliario fijo',
    asideLabel: 'Enlaces en Sants',
    asideLinks: [
      { href: '/vender-como-particular-sants-barcelona', label: 'Vender piso en Sants' },
      { href: '/vender-la-bordeta-barcelona', label: 'Vender en la Bordeta' },
      ...commonAside,
    ],
    localParas: [
      '<strong>Sants</strong> atrae familias que buscan metro directo, comercio de barrio y precio por m² más contenido que el Eixample. Orientativamente <strong>3.200–4.500&nbsp;€/m²</strong> según subzona (Sants-Badal, Hostafrancs, Bordeta).',
      'El servicio <strong>2.500&nbsp;€ + IVA</strong> es integral: expediente digital, portales y negociación hasta escritura, más <strong>20 visitas</strong> con comercial. Ideal si trabajas fuera o no quieres mezclar visitas comerciales con tu día a día.',
      'Compradores suelen llegar con hipoteca preaprobada pero comparan con L’Hospitalet o Les Corts el mismo fin de semana. La cualificación antes de cada visita evita perder citas en curiosos.',
    ],
    localNote,
  },
  {
    slug: 'inmobiliaria-venta-2500-euros-gracia-barcelona',
    heroImg: 'imagenes/familia10.jpg',
    pageTitle: 'Inmobiliaria venta 2.500 euros Gràcia Barcelona · pack visitas · NuevaHabitat',
    metaDesc:
      'Inmobiliaria en Gràcia: venta digital + comercial 2.500 € + IVA, pack 20 visitas con comercial NH. Vila de Gràcia, Camp d\'en Grassot y La Salut.',
    keywords:
      'inmobiliaria venta 2500 euros gracia barcelona, vender piso gracia comercial visitas, agencia gracia barcelona precio fijo',
    ogTitle: 'Inmobiliaria venta 2.500 € Gràcia · NuevaHabitat',
    serviceJsonName: 'Inmobiliaria venta 2.500 euros Gràcia Barcelona',
    navSub: 'Gràcia',
    heroBadge: 'Gràcia · 2.500 € + IVA · visitas NH',
    h1: 'Inmobiliaria en Gràcia: 2.500 € + IVA con comercial en las visitas',
    enZona: 'en Gràcia (Barcelona)',
    contactH2: 'Te llamamos para valorar tu vivienda en Gràcia',
    testimonioLoc: 'Gràcia',
    zonaPlaceholder: 'Calle y zona en Gràcia, Barcelona',
    localH2: 'Vender en Gràcia con inmobiliaria fija y pack de visitas',
    asideLabel: 'Enlaces en Gràcia',
    asideLinks: [
      { href: '/vender-como-particular-gracia-barcelona', label: 'Vender piso en Gràcia' },
      { href: '/vender-camp-den-grassot-barcelona', label: 'Vender en Camp d\'en Grassot' },
      ...commonAside,
    ],
    localParas: [
      '<strong>Gràcia</strong> mantiene demanda estable por vida de barrio, terrazas y proximidad al centro. Rangos habituales <strong>3.600–5.000&nbsp;€/m²</strong>; plazas pequeñas y sin ascensor penalizan si el precio no es realista.',
      'Con <strong>2.500&nbsp;€ + IVA</strong> publicamos en los portales principales y un comercial NH ejecuta hasta <strong>20 visitas</strong> incluidas. Si el piso genera más interés del previsto, amplías visitas sin cambiar el modelo de honorarios fijos.',
      'En Gràcia el comprador valora ruido, planta y luminosidad en calles estrechas. El informe post-visita en el panel te permite decidir ofertas sin estar en cada cita.',
    ],
    localNote,
  },
  {
    slug: 'inmobiliaria-venta-2500-euros-poblenou-barcelona',
    heroImg: 'imagenes/familia14.jpg',
    pageTitle: 'Inmobiliaria venta 2.500 euros Poblenou Barcelona · pack visitas · NuevaHabitat',
    metaDesc:
      'Inmobiliaria en Poblenou (Barcelona): venta 2.500 € + IVA digital + comercial, pack 20 visitas NH. 22@, vivienda familiar y primera línea. Idealista y pisos.com.',
    keywords:
      'inmobiliaria venta 2500 euros poblenou barcelona, vender piso poblenou sin visitas, agencia inmobiliaria poblenou precio fijo',
    ogTitle: 'Inmobiliaria venta 2.500 € Poblenou · NuevaHabitat',
    serviceJsonName: 'Inmobiliaria venta 2.500 euros Poblenou Barcelona',
    navSub: 'Poblenou',
    heroBadge: 'Poblenou · 2.500 € + IVA · visitas NH',
    h1: 'Inmobiliaria en Poblenou: venta 2.500 € + IVA y comercial en visitas',
    enZona: 'en Poblenou (Barcelona)',
    contactH2: 'Te llamamos para valorar tu piso en Poblenou',
    testimonioLoc: 'Poblenou',
    zonaPlaceholder: 'Calle y zona en Poblenou, Barcelona',
    localH2: 'Vender en Poblenou: mercado 22@ y plan con visitas NH',
    asideLabel: 'Enlaces en Poblenou',
    asideLinks: [
      { href: '/vender-como-particular-poblenou-barcelona', label: 'Vender piso en Poblenou' },
      { href: '/vender-piso-sin-portales-poblenou-barcelona', label: 'Vender en Poblenou sin portales' },
      ...commonAside,
    ],
    localParas: [
      '<strong>Poblenou</strong> combina <strong>22@</strong>, vivienda de barrio y operaciones con ticket alto cerca del mar. €/m² muy variables entre Provencals, la Vila Olímpica y interior; orientativamente <strong>3.800–5.800&nbsp;€/m²</strong>.',
      'El plan inmobiliario <strong>digital + comercial</strong> cuesta <strong>2.500&nbsp;€ + IVA</strong> e incluye <strong>pack de 20 visitas</strong>. El comercial cualifica interés en persona; tú revisas resúmenes en el panel y decides negociación.',
      'Perfil comprador mezcla familias locales y profesionales del distrito tecnológico. Ajustar precio a cierres recientes en tu manzana acorta plazos frente a anuncios genéricos de “Barcelona mar”.',
    ],
    localNote,
  },
];

/** @param {string} html @param {typeof ZONAS[number]} z */
function applyZona(html, z) {
  html = html.replace(/<title>[^<]+<\/title>/, `<title>${z.pageTitle}</title>`);
  html = html.replace(
    /meta name="description" content="[^"]+"/,
    `meta name="description" content="${z.metaDesc}"`,
  );
  if (!html.includes('name="keywords"')) {
    html = html.replace(
      /<meta name="description" content="[^"]+"\/>/,
      (m) => `${m}\n  <meta name="keywords" content="${z.keywords}"/>`,
    );
  }
  html = html.replace(
    /property="og:title" content="[^"]+"/,
    `property="og:title" content="${z.ogTitle}"`,
  );
  if (z.heroImg) {
    html = html.replace(
      /property="og:image" content="[^"]+"/,
      `property="og:image" content="https://www.nuevahabitat.com/${z.heroImg}"`,
    );
    html = html.replace(
      /id="iv2500-hero-img" src="[^"]+"/,
      `id="iv2500-hero-img" src="${z.heroImg}"`,
    );
  }

  html = html.replace(
    /<meta name="keywords" content="[^"]+"/,
    `<meta name="keywords" content="${z.keywords}"/>`,
  );

  html = html.replace(
    `href="https://www.nuevahabitat.com/${BASE_SLUG}"`,
    `href="https://www.nuevahabitat.com/${z.slug}"`,
  );
  html = html.replace(`data-nh-landing-slug="${BASE_SLUG}"`, `data-nh-landing-slug="${z.slug}"`);
  html = html.replace(
    `"url":"https://www.nuevahabitat.com/${BASE_SLUG}"`,
    `"url":"https://www.nuevahabitat.com/${z.slug}"`,
  );
  html = html.replace(
    '"name":"Venta digital + comercial Barcelona · NuevaHabitat"',
    `"name":"${z.serviceJsonName}"`,
  );

  html = html.replace(/<h1 id="iv2500-h1">[\s\S]*?<\/h1>/, `<h1 id="iv2500-h1">${z.h1}</h1>`);
  html = html.replace('<span class="logo-sub">Barcelona</span>', `<span class="logo-sub">${z.navSub}</span>`);
  html = html.replace(
    /id="iv2500-equipo-intro">[\s\S]*?<\/p>/,
    `id="iv2500-equipo-intro">No somos un call center: conoces a <strong>Juan</strong> y <strong>Daniel</strong>, socios fundadores, y al equipo que te acompaña ${z.enZona} desde la valoración hasta la <strong>escritura en notaría</strong>. <a href="/nosotros" style="color:var(--eh-accent);font-weight:600">Más sobre nosotros →</a></p>`,
  );
  html = html.replace(
    /id="iv2500-equipo-cierre"[^>]*>[\s\S]*?<\/p>/,
    `id="iv2500-equipo-cierre" class="eh-work-bridge fade-up" style="margin-top:2rem;max-width:1040px;margin-left:auto;margin-right:auto">Si contratas el plan a <strong>2.500&nbsp;€ + IVA</strong> con visitas NH en ${z.enZona}, el compromiso es el mismo: servicio serio, precio fijo y equipo que responde — como en <a href="/nosotros" style="color:var(--eh-accent-soft);font-weight:600">nuestra página del equipo</a>.</p>`,
  );
  html = html.replace(
    'Especialista en Barcelona y su entorno:',
    `Especialista en ${z.enZona} y Barcelona:`,
  );
  html = html.replace(
    '<h2>Te llamamos en Barcelona para valorar tu vivienda</h2>',
    `<h2>${z.contactH2}</h2>`,
  );
  html = html.replaceAll('Vendedores · Barcelona', `Vendedores · ${z.testimonioLoc}`);
  html = html.replace(
    'placeholder="Calle y barrio en Barcelona"',
    `placeholder="${z.zonaPlaceholder}"`,
  );
  html = html.replace(
    'Comercial NH coordina la visita, enseña el inmueble y devuelve feedback al panel. Solo viviendas en <strong>Barcelona</strong>.',
    `Comercial NH coordina la visita, enseña el inmueble y devuelve feedback al panel. Viviendas ${z.enZona}.`,
  );

  html = html.replace(`const slug = '${BASE_SLUG}';`, `const slug = '${z.slug}';`);
  html = html.replace(
    `window.location.href = '/valoracion?origen=${BASE_SLUG}';`,
    `window.location.href = '/valoracion?origen=${z.slug}';`,
  );

  if (html.includes(LOCAL_MARK.start)) {
    const re = new RegExp(
      `${LOCAL_MARK.start}[\\s\\S]*?${LOCAL_MARK.end}\\n?`,
      'm',
    );
    html = html.replace(re, '');
  }

  const anchor = '\n\n<section class="lc-section nh-svc-portals"';
  const idx = html.indexOf(anchor);
  if (idx === -1) throw new Error('Anchor nh-svc-portals not found');
  html = html.slice(0, idx) + `\n\n${buildLocalSection(z)}` + html.slice(idx);

  const footerHub =
    z.slug === 'inmobiliaria-venta-2500-euros-barcelona'
      ? ''
      : `<li><a href="/inmobiliaria-venta-2500-euros-barcelona">Inmobiliaria 2.500 € Barcelona</a></li>`;
  if (footerHub && !html.includes('Inmobiliaria 2.500 € Barcelona')) {
    html = html.replace(
      '<li><a href="/vender">Hub vender</a></li></ul></div>',
      `${footerHub}<li><a href="/vender">Hub vender</a></li></ul></div>`,
    );
  }

  return html;
}

function main() {
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  for (const z of ZONAS) {
    const out = path.join(ROOT, `${z.slug}.html`);
    fs.writeFileSync(out, applyZona(template, z), 'utf8');
    console.log('Wrote', path.basename(out));
  }
}

main();