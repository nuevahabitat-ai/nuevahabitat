/**
 * Landings SEO «inmobiliaria venta 2500 euros» (plan digital + comercial) por barrio.
 * Datos: data/inmobiliaria-2500-barcelona-seo.json
 * Plantilla: inmobiliaria-venta-2500-euros-barcelona.html (shell iv2500)
 * Uso: node scripts/build-inmobiliaria-venta-2500-zonas.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'inmobiliaria-venta-2500-euros-barcelona.html');
const DATA = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'inmobiliaria-2500-barcelona-seo.json'), 'utf8'),
);

const LOCAL_MARK = { start: '<!-- BEGIN iv2500-local -->', end: '<!-- END iv2500-local -->' };
const FAQ_MARK = { start: '<!-- BEGIN iv2500-faq -->', end: '<!-- END iv2500-faq -->' };

const BARIO_HUB_LINKS = DATA.zones
  .filter((z) => z.slug !== 'inmobiliaria-venta-2500-euros-barcelona')
  .map((z) => ({
    href: `/${z.slug}`,
    label: `Inmobiliaria · ${z.barrioName}`,
  }));

function feeExampleHtml(priceEur) {
  const pct = Math.round(priceEur * 0.03 * 1.21);
  const nh = Math.round(2500 * 1.21);
  const save = pct - nh;
  const fmt = (n) => n.toLocaleString('es-ES');
  return `<div class="iv2500-fee-example fade-up" id="ejemplo-honorarios">
      <p class="iv2500-fee-example__kicker">Ejemplo comparativo (IVA incluido)</p>
      <p>Sobre un <strong>precio de venta de ${fmt(priceEur)} €</strong> — cifra <strong>ilustrativa</strong>, no es la valoración de tu inmueble:</p>
      <ul class="iv2500-fee-example__list">
        <li>Comisión agencia <strong>3&nbsp;% + IVA</strong> ≈ <strong>${fmt(pct)} €</strong></li>
        <li>Plan Nueva Hábitat <strong>2.500&nbsp;€ + IVA</strong> ≈ <strong>${fmt(nh)} €</strong></li>
        <li>Diferencia orientativa ≈ <strong>${fmt(save)} €</strong> a favor del vendedor en este ejemplo</li>
      </ul>
      <p class="iv2500-fee-example__note">Honorarios NH solo en escritura al cerrar; el ejemplo no incluye packs extra de visitas.</p>
    </div>`;
}

function buildLocalSection(z) {
  const paras = z.localParagraphs.map((p) => `        <p>${p}</p>`).join('\n');
  const asideLinks = [];
  if (z.venderHref) {
    asideLinks.push(
      `<a class="eh-local-link" href="${z.venderHref}">Guía barrio · ${z.barrioName}</a>`,
    );
  }
  if (z.slug !== 'inmobiliaria-venta-2500-euros-barcelona') {
    asideLinks.push(
      `<a class="eh-local-link" href="/inmobiliaria-venta-2500-euros-barcelona">Hub inmobiliaria Barcelona 2.500 €</a>`,
    );
  } else {
    for (const l of BARIO_HUB_LINKS) {
      asideLinks.push(`<a class="eh-local-link" href="${l.href}">${l.label}</a>`);
    }
  }
  for (const n of z.neighbors) {
    asideLinks.push(`<a class="eh-local-link" href="${n.href}">${n.label}</a>`);
  }
  asideLinks.push(
    `<a class="eh-local-link" href="/venta-comercial-barcelona">Plan digital + comercial</a>`,
  );
  const asideHtml = asideLinks.join('\n        ');
  const example = feeExampleHtml(DATA.examplePriceEur);

  return `${LOCAL_MARK.start}
<section class="eh-section eh-local" id="mercado-local" style="background:#fff;padding-top:1rem">
  <div class="container">
    <div class="eh-local-grid fade-up">
      <article class="eh-local-main">
        <h2>${z.localH2}</h2>
${paras}
${example}
      </article>
      <aside class="eh-local-aside">
        <p class="eh-local-aside__label">Enlaces ${z.barrioName}</p>
        ${asideHtml}
        <p class="eh-local-note">Mismo producto: <strong>2.500&nbsp;€ + IVA</strong>, expediente digital, <strong>pack de 20 visitas</strong> con comercial NH y pack extra de 20 por <strong>450&nbsp;€ + IVA</strong>. Solo viviendas en <strong>Barcelona ciudad</strong>.</p>
      </aside>
    </div>
  </div>
</section>
${LOCAL_MARK.end}`;
}

function buildFaqSection(z) {
  const items = z.faqs
    .map(
      (f, i) => `      <details${i === 0 ? ' open' : ''}>
        <summary>${f.q}</summary>
        <p>${f.a}</p>
      </details>`,
    )
    .join('\n');
  return `${FAQ_MARK.start}
<section class="eh-section" id="faq" style="background:var(--eh-paper)">
  <div class="container">
    <div class="eh-section-head fade-up">
      <h2>Preguntas frecuentes · ${z.barrioName}</h2>
      <p>Plan digital + comercial: pack de 20 visitas, precio fijo y expediente online.</p>
    </div>
    <div class="eh-faq fade-up">
${items}
    </div>
  </div>
</section>
${FAQ_MARK.end}`;
}

function buildJsonLd(z) {
  const url = `https://www.nuevahabitat.com/${z.slug}`;
  const crumbs = [
    { name: 'Inicio', item: 'https://www.nuevahabitat.com/' },
    { name: 'Vender', item: 'https://www.nuevahabitat.com/vender' },
    {
      name: 'Inmobiliaria 2.500 € Barcelona',
      item: 'https://www.nuevahabitat.com/inmobiliaria-venta-2500-euros-barcelona',
    },
  ];
  if (z.slug !== 'inmobiliaria-venta-2500-euros-barcelona') {
    crumbs.push({ name: z.barrioName, item: url });
  }
  const faqEntities = z.faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a.replace(/<[^>]+>/g, '') },
  }));

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateAgent',
        '@id': 'https://www.nuevahabitat.com/#organization',
        name: 'NuevaHabitat',
        url: 'https://www.nuevahabitat.com',
        telephone: '+34603656587',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Carrer de Mejía Lequerica, 42',
          addressLocality: 'Barcelona',
          postalCode: '08028',
          addressCountry: 'ES',
        },
      },
      {
        '@type': 'Service',
        name: `Inmobiliaria en ${z.barrioName} · 2.500 € + IVA`,
        url,
        provider: { '@id': 'https://www.nuevahabitat.com/#organization' },
        areaServed: { '@type': 'Place', name: z.areaServed },
        offers: {
          '@type': 'Offer',
          price: 2500,
          priceCurrency: 'EUR',
          description:
            'Plan digital + comercial · pack 20 visitas · 2.500 € + IVA en escritura pública',
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.name,
          item: c.item,
        })),
      },
      { '@type': 'FAQPage', mainEntity: faqEntities },
    ],
  };
  return JSON.stringify(graph);
}

function fixEquipo(html, enZona) {
  return html.replace(
    /id="iv2500-equipo-intro">[\s\S]*?<\/p>/,
    `id="iv2500-equipo-intro">En Nueva Habitat conoces a <strong>Sebastián</strong> y a <strong>Daniel</strong> — no un call center. Llevamos tu operación ${enZona} con el mismo equipo hasta escritura.</p>`,
  );
}

function injectMobileCta(html) {
  const navTels = `<span class="nav-tels"><a href="tel:+34603656587" class="nh-call-link nav-tel" data-nh-call="header">603 656 587</a> · <a href="tel:+34643877644" class="nh-call-link nav-tel" data-nh-call="header">643 877 644</a></span>`;
  if (!html.includes('nav-tels')) {
    html = html.replace(/<div class="nav-actions">/, `<div class="nav-actions">${navTels}`);
  }
  const wa = `<a href="https://wa.me/34603656587?text=${encodeURIComponent('Hola, vengo de la web — me interesa la inmobiliaria 2.500 € en Barcelona.')}" class="btn btn-outline eh-hero-wa" style="border-color:rgba(255,255,255,.35);color:#fff" target="_blank" rel="noopener">WhatsApp</a>`;
  if (!html.includes('eh-hero-wa')) {
    html = html.replace(
      '<a href="#valorar" class="btn btn-outline" style="border-color:rgba(255,255,255,.35);color:#fff">Valoración sin compromiso</a>',
      `${wa}\n      <a href="#valorar" class="btn btn-outline" style="border-color:rgba(255,255,255,.35);color:#fff">Valoración sin compromiso</a>`,
    );
  }
  if (!html.includes('data-nh-cluster')) {
    html = html.replace(
      /<body class="eh-page"([^>]*)>/,
      '<body class="eh-page" data-nh-cluster="inmobiliaria-2500"$1>',
    );
  }
  if (!html.includes('landing-tools.js')) {
    html = html.replace(
      '<script src="js/main.js"></script>',
      '<script src="js/landing-tools.js"></script>\n<script src="js/main.js"></script>',
    );
  }
  return html;
}

function applyZona(html, z) {
  const url = `https://www.nuevahabitat.com/${z.slug}`;
  html = html.replace(/<title>[^<]+<\/title>/, `<title>${z.title}</title>`);
  html = html.replace(
    /meta name="description" content="[^"]*"/,
    `meta name="description" content="${z.metaDesc}"`,
  );
  html = html.replace(
    /meta name="keywords" content="[^"]*"\s*\/?>\s*\/?>/,
    `meta name="keywords" content="${z.slug.replace(/-/g, ' ')}" />`,
  );
  html = html.replace(
    /meta name="keywords" content="[^"]*"\s*\/>/,
    `meta name="keywords" content="${z.slug.replace(/-/g, ' ')}" />`,
  );
  if (!html.includes('property="og:description"')) {
    html = html.replace(
      /property="og:image" content="[^"]+"/,
      (m) =>
        `property="og:description" content="${z.ogDescription}" />\n  <meta ${m.replace('<meta ', '')}`,
    );
  } else {
    html = html.replace(
      /property="og:description" content="[^"]+"/,
      `property="og:description" content="${z.ogDescription}"`,
    );
  }
  html = html.replace(
    /property="og:title" content="[^"]+"/,
    `property="og:title" content="${z.ogTitle}"`,
  );
  html = html.replace(/link rel="canonical" href="[^"]+"/, `link rel="canonical" href="${url}"`);
  html = html.replace(
    /property="og:url" content="[^"]+"/,
    `property="og:url" content="${url}"`,
  );
  if (!html.includes('property="og:url"')) {
    html = html.replace(
      /property="og:description" content="[^"]+"/,
      (m) => `${m}\n  <meta property="og:url" content="${url}"`,
    );
  }
  html = html.replace(
    /href="https:\/\/www\.nuevahabitat\.com\/inmobiliaria-venta-2500-euros-barcelona"/,
    `href="${url}"`,
  );
  html = html.replace(
    /property="og:image" content="[^"]+"/,
    `property="og:image" content="https://www.nuevahabitat.com/${z.heroImg}"`,
  );
  html = html.replace(
    /id="iv2500-hero-img" src="[^"]+"/,
    `id="iv2500-hero-img" src="${z.heroImg}"`,
  );
  html = html.replace(
    /<script type="application\/ld\+json" id="nh-seo-static">[\s\S]*?<\/script>/,
    `<script type="application/ld+json" id="nh-seo-static">${buildJsonLd(z)}</script>`,
  );

  html = html.replace(/<h1 id="iv2500-h1">[\s\S]*?<\/h1>/, `<h1 id="iv2500-h1">${z.h1}</h1>`);
  html = html.replace(
    '<span class="logo-sub">Barcelona · 2.500 €</span>',
    `<span class="logo-sub">${z.navSub}</span>`,
  );

  const enZona =
    z.slug === 'inmobiliaria-venta-2500-euros-barcelona'
      ? 'en Barcelona ciudad'
      : `en ${z.barrioName} (Barcelona)`;
  html = fixEquipo(html, enZona);
  html = injectMobileCta(html);

  html = html.replace(
    `data-nh-landing-slug="inmobiliaria-venta-2500-euros-barcelona"`,
    `data-nh-landing-slug="${z.slug}"`,
  );
  html = html.replace(
    `const slug = 'inmobiliaria-venta-2500-euros-barcelona';`,
    `const slug = '${z.slug}';`,
  );
  html = html.replace(
    `window.location.href = '/valoracion?origen=inmobiliaria-venta-2500-euros-barcelona';`,
    `window.location.href = '/valoracion?origen=${z.slug}';`,
  );

  if (html.includes(LOCAL_MARK.start)) {
    html = html.replace(
      new RegExp(`${LOCAL_MARK.start}[\\s\\S]*?${LOCAL_MARK.end}\\n?`, 'm'),
      buildLocalSection(z),
    );
  } else {
    const anchor = '\n\n<section class="lc-section nh-svc-portals"';
    const idx = html.indexOf(anchor);
    if (idx === -1) throw new Error('Anchor nh-svc-portals not found');
    html = html.slice(0, idx) + `\n\n${buildLocalSection(z)}` + html.slice(idx);
  }

  if (html.includes(FAQ_MARK.start)) {
    html = html.replace(
      new RegExp(`${FAQ_MARK.start}[\\s\\S]*?${FAQ_MARK.end}\\n?`, 'm'),
      buildFaqSection(z),
    );
  } else {
    html = html.replace(
      /<section class="eh-section" id="faq"[\s\S]*?<\/section>\s*/,
      buildFaqSection(z) + '\n\n',
    );
  }

  return html;
}

function ensureTemplateStyles(html) {
  if (html.includes('iv2500-fee-example')) return html;
  const css = `
    .iv2500-fee-example{margin-top:1.5rem;padding:1.25rem 1.35rem;background:var(--eh-paper);border:1px solid var(--eh-sand);border-radius:14px}
    .iv2500-fee-example__kicker{font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;font-weight:700;color:var(--gris-medio);margin:0 0 .5rem}
    .iv2500-fee-example__list{margin:.75rem 0;padding-left:1.2rem;line-height:1.65;color:var(--gris-texto)}
    .iv2500-fee-example__note{font-size:.85rem;color:var(--gris-medio);margin:.75rem 0 0}
    @media(max-width:640px){.eh-hero-copy{padding-top:4.75rem}.eh-hero-visual .eh-shot-main{min-height:min(52vh,380px)}}
  `;
  return html.replace('</style>', `${css}\n  </style>`);
}

const IV2500_LINKS_MARK = '<!-- BEGIN nh-iv2500-links -->';

function clusterLinksHtml() {
  const links = DATA.zones.map((z) => {
    const label =
      z.slug === 'inmobiliaria-venta-2500-euros-barcelona'
        ? 'Barcelona'
        : z.barrioName;
    return `<a href="/${z.slug}">${label}</a>`;
  });
  return `${IV2500_LINKS_MARK}
<section class="lc-section nh-iv2500-links" style="background:var(--crema);padding:2rem 0">
  <div class="container fade-up" style="max-width:920px;margin:0 auto;text-align:center">
    <p style="margin:0 0 .75rem;font-size:.72rem;text-transform:uppercase;letter-spacing:.12em;font-weight:700;color:var(--gris-medio)">Inmobiliaria en Barcelona · 2.500 € + IVA</p>
    <p style="margin:0;line-height:1.85;color:var(--gris-texto);font-size:.9rem">${links.join(' · ')}</p>
  </div>
</section>
<!-- END nh-iv2500-links -->`;
}

function injectClusterLinks(relativePath) {
  const filePath = path.join(ROOT, relativePath);
  if (!fs.existsSync(filePath)) return;
  let html = fs.readFileSync(filePath, 'utf8');
  if (html.includes(IV2500_LINKS_MARK)) return;
  const block = clusterLinksHtml();
  if (html.includes('<footer>')) {
    html = html.replace('<footer>', `${block}\n\n<footer>`);
  } else {
    return;
  }
  fs.writeFileSync(filePath, html, 'utf8');
  console.log('Injected iv2500 links →', relativePath);
}

function patchLandingsIndex() {
  const indexPath = path.join(ROOT, 'content', 'landings-index.json');
  if (!fs.existsSync(indexPath)) return;
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const landings = index.landings || [];
  for (const z of DATA.zones) {
    if (!landings.find((l) => l.slug === z.slug)) {
      landings.push({
        slug: z.slug,
        cluster: 'intencion',
        indexable: true,
        priority: 0.9,
      });
    }
  }
  index.landings = landings;
  index.updated = new Date().toISOString();
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), 'utf8');
  console.log('Updated content/landings-index.json');
}

function main() {
  let template = fs.readFileSync(TEMPLATE, 'utf8');
  template = ensureTemplateStyles(template);
  for (const z of DATA.zones) {
    let html = applyZona(template, z);
    const out = path.join(ROOT, `${z.slug}.html`);
    fs.writeFileSync(out, html, 'utf8');
    console.log('Wrote', path.basename(out));
  }
  patchLandingsIndex();
  for (const rel of ['index.html', 'vender.html', 'venta-comercial-barcelona.html', 'blog.html']) {
    injectClusterLinks(rel);
  }
}

main();