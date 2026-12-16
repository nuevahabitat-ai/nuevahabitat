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
const DATA_BASE = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'inmobiliaria-2500-barcelona-seo.json'), 'utf8'),
);
const EXTRA_ZONES_PATH = path.join(
  ROOT,
  'data',
  'inmobiliaria-2500-barcelona-zonas-extra.json',
);
const EXTRA_ZONES = fs.existsSync(EXTRA_ZONES_PATH)
  ? JSON.parse(fs.readFileSync(EXTRA_ZONES_PATH, 'utf8')).zones || []
  : [];
const DATA = {
  ...DATA_BASE,
  zones: [...DATA_BASE.zones, ...EXTRA_ZONES],
};

const LOCAL_MARK = { start: '<!-- BEGIN iv2500-local -->', end: '<!-- END iv2500-local -->' };
const CALC_MARK = { start: '<!-- BEGIN iv2500-calc -->', end: '<!-- END iv2500-calc -->' };
const FAQ_MARK = { start: '<!-- BEGIN iv2500-faq -->', end: '<!-- END iv2500-faq -->' };

const BARIO_HUB_LINKS = DATA.zones
  .filter((z) => z.slug !== 'inmobiliaria-venta-2500-euros-barcelona')
  .map((z) => ({
    href: `/${z.slug}`,
    label: `Inmobiliaria · ${z.barrioName}`,
  }));

function feeTeaserHtml(barrioName) {
  return `<p class="iv2500-calc-teaser fade-up">¿Cuánto te ahorrarías frente a una agencia al <strong>3&nbsp;% + IVA</strong>? Baja un poco y prueba la <a href="#calc-ahorro">calculadora de honorarios</a> con el precio que tengas en mente — es orientativa, no sustituye la valoración de tu piso en ${barrioName}.</p>`;
}

function buildCalculatorSection(z) {
  const barrio = z.barrioName;
  return `${CALC_MARK.start}
<section class="nh-savings-calc-section nh-savings-calc-section--dark" id="calc-ahorro">
  <div class="container">
    <div class="nh-savings-calc-head fade-up">
      <span class="overline">Honorarios sin sorpresas</span>
      <h2 class="section-title light">Calculadora: precio fijo vs comisión del 3&nbsp;%</h2>
      <p class="nh-savings-calc-sub light">Para <strong>${barrio}</strong>: mueve el precio que imaginas para tu venta y compáralo con el plan <strong>2.500&nbsp;€ + IVA</strong> (digital + comercial, pack de 20 visitas). Si quieres, cambia también al 4&nbsp;%, 5&nbsp;% o 6&nbsp;% — lo habitual en muchas agencias.</p>
    </div>
    <div class="nh-savings-calc fade-up" data-nh-savings-calc data-nh-savings-plan="comercial">
      <div class="nh-sc-panel nh-sc-panel--controls">
        <div class="nh-sc-field">
          <div class="nh-sc-field-top">
            <label for="nh-sc-precio">¿A cuánto piensas vender?</label>
            <output id="nh-sc-precio-label" for="nh-sc-precio" class="nh-sc-price-out">${DATA.examplePriceEur.toLocaleString('es-ES')} €</output>
          </div>
          <input type="range" id="nh-sc-precio" class="nh-sc-range" min="150000" max="1500000" step="10000" value="${DATA.examplePriceEur}" aria-valuemin="150000" aria-valuemax="1500000" aria-valuenow="${DATA.examplePriceEur}"/>
          <div class="nh-sc-range-labels"><span>150.000 €</span><span>1,5 M€</span></div>
        </div>
        <div class="nh-sc-field">
          <span class="nh-sc-field-label">¿Qué comisión te han comentado?</span>
          <div class="nh-sc-pct-row" role="group" aria-label="Comisión porcentual">
            <button type="button" class="nh-sc-pct is-active" data-pct="3" aria-pressed="true">3%</button>
            <button type="button" class="nh-sc-pct" data-pct="4" aria-pressed="false">4%</button>
            <button type="button" class="nh-sc-pct" data-pct="5" aria-pressed="false">5%</button>
            <button type="button" class="nh-sc-pct" data-pct="6" aria-pressed="false">6%</button>
          </div>
          <div class="nh-sc-pct-row nh-sc-pct-row--fixed" role="group" aria-label="Honorarios fijos agencia">
            <button type="button" class="nh-sc-pct" data-fixed-eur="10000" aria-pressed="false">10.000 €</button>
            <button type="button" class="nh-sc-pct" data-fixed-eur="15000" aria-pressed="false">15.000 €</button>
          </div>
        </div>
        <p class="nh-sc-note">Solo vivienda en Barcelona ciudad. Los honorarios NH del vendedor van en escritura; el comprador no paga comisión NH.</p>
      </div>
      <div class="nh-sc-panel nh-sc-panel--viz">
        <div class="nh-sc-save-block">
          <span class="nh-sc-save-label">Diferencia a tu favor (estimada)</span>
          <div class="nh-sc-save-value" id="nh-sc-save" data-value="0">—</div>
          <span class="nh-sc-save-hint">respecto a la comisión seleccionada</span>
        </div>
        <div class="nh-sc-bars" aria-hidden="true">
          <div class="nh-sc-bar-row">
            <span class="nh-sc-bar-name nh-sc-bar-name--agency" id="nh-sc-bar-agency-name">Otra agencia</span>
            <div class="nh-sc-bar-track"><div class="nh-sc-bar-fill nh-sc-bar-fill--agency" id="nh-sc-bar-agency" style="width:50%"></div></div>
            <span class="nh-sc-bar-amount" id="nh-sc-trad">—</span>
          </div>
          <div class="nh-sc-bar-row">
            <span class="nh-sc-bar-name">Nueva Hábitat</span>
            <div class="nh-sc-bar-track"><div class="nh-sc-bar-fill nh-sc-bar-fill--nh" id="nh-sc-bar-nh" style="width:50%"></div></div>
            <span class="nh-sc-bar-amount nh-sc-bar-amount--gold">—</span>
          </div>
        </div>
        <div class="nh-sc-breakdown">
          <div class="nh-sc-breakdown-item">
            <span>Honorarios agencia</span>
            <strong id="nh-sc-trad-inline">—</strong>
          </div>
          <div class="nh-sc-breakdown-item nh-sc-breakdown-item--nh">
            <span>Nueva Hábitat</span>
            <strong>—</strong>
          </div>
        </div>
        <a href="/registro?tipo=vender&amp;plan=digital_comercial_bcn&amp;ciudad=Barcelona" class="btn btn-gold nh-sc-cta">Quiero el plan a precio fijo</a>
        <p style="margin:.85rem 0 0;font-size:.8rem;color:rgba(255,255,255,.6);line-height:1.5">¿Prefieres hablar antes? <a href="#valorar" style="color:var(--oro)">Pide valoración</a> o WhatsApp con Sebastián o Daniel.</p>
      </div>
    </div>
  </div>
</section>
${CALC_MARK.end}`;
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
  const example = feeTeaserHtml(z.barrioName);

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

function applyEquipo(html, z, enZona) {
  const eq = z.equipo || {};
  const intro =
    eq.intro ||
    `No hablarás con un bot: <strong>Sebastián</strong> y <strong>Daniel</strong> llevan la venta ${enZona} — valoración, visitas con comercial NH y cierre en notaría, con honorarios que ya conoces.`;
  html = html.replace(
    /id="iv2500-equipo-intro">[\s\S]*?<\/p>/,
    `id="iv2500-equipo-intro">${intro}</p>`,
  );
  if (eq.workLine) {
    if (html.includes('id="iv2500-equipo-barrio"')) {
      html = html.replace(
        /id="iv2500-equipo-barrio">[\s\S]*?<\/p>/,
        `id="iv2500-equipo-barrio">${eq.workLine}</p>`,
      );
    } else {
      html = html.replace(
        /id="iv2500-equipo-intro">[\s\S]*?<\/p>/,
        (m) =>
          `${m}\n      <p class="eh-equipo-local fade-up" id="iv2500-equipo-barrio">${eq.workLine}</p>`,
      );
    }
  }
  if (eq.sebastian?.length) {
    const paras = eq.sebastian.map((p) => `<p>${p}</p>`).join('\n          ');
    html = html.replace(
      /(<h2>Sebastián<\/h2>[\s\S]*?<p class="eh-profile__role">[^<]+<\/p>\s*)<p>[\s\S]*?<\/p>\s*<p>[\s\S]*?<\/p>/,
      `$1${paras}`,
    );
  }
  if (eq.daniel?.length) {
    const paras = eq.daniel.map((p) => `<p>${p}</p>`).join('\n          ');
    html = html.replace(
      /(<h2>Daniel<\/h2>[\s\S]*?<p class="eh-profile__role">[^<]+<\/p>\s*)<p>[\s\S]*?<\/p>\s*<p>[\s\S]*?<\/p>/,
      `$1${paras}`,
    );
  }
  return html;
}

function applyTestimonials(html, z) {
  const eq = z.equipo || {};
  if (eq.testimonialLead) {
    html = html.replace(
      /<p class="lc-testimonios-lead">[\s\S]*?<\/p>/,
      `<p class="lc-testimonios-lead">${eq.testimonialLead}</p>`,
    );
  }
  if (eq.testimonialQuote) {
    html = html.replace(
      /(<div class="testimonio-card testimonio-card--rich visible">[\s\S]*?<p class="testimonio-text">)[\s\S]*?(<\/p>)/,
      `$1${eq.testimonialQuote}$2`,
    );
  }
  return html;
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
  if (!html.includes('savings-calculator.js')) {
    html = html.replace(
      '<script src="js/main.js"></script>',
      '<script src="js/savings-calculator.js"></script>\n<script src="js/main.js"></script>',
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
  html = applyEquipo(html, z, enZona);
  html = applyTestimonials(html, z);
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

  const calcBlock = buildCalculatorSection(z);
  if (html.includes(CALC_MARK.start)) {
    html = html.replace(
      new RegExp(`${CALC_MARK.start}[\\s\\S]*?${CALC_MARK.end}\\n?`, 'm'),
      calcBlock,
    );
  } else {
    html = html.replace(
      new RegExp(`${LOCAL_MARK.end}\\n?`, 'm'),
      `${LOCAL_MARK.end}\n\n${calcBlock}\n`,
    );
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
  if (html.includes('iv2500-calc-teaser')) return html;
  const css = `
    .iv2500-calc-teaser{margin-top:1.35rem;padding:1rem 1.15rem;background:var(--eh-paper);border-left:3px solid var(--eh-accent);border-radius:0 10px 10px 0;font-size:.92rem;line-height:1.65;color:var(--gris-texto)}
    .iv2500-calc-teaser a{color:var(--eh-ink);font-weight:600;text-underline-offset:3px}
    .eh-equipo-local{max-width:42rem;margin:.75rem auto 0;font-size:.95rem;line-height:1.65;color:var(--gris-texto)}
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
    <p style="margin:0;line-height:1.85;color:var(--gris-texto);font-size:.85rem">${links.join(' · ')}</p>
  </div>
</section>
<!-- END nh-iv2500-links -->`;
}

function injectClusterLinks(relativePath) {
  const filePath = path.join(ROOT, relativePath);
  if (!fs.existsSync(filePath)) return;
  let html = fs.readFileSync(filePath, 'utf8');
  const block = clusterLinksHtml();
  if (html.includes(IV2500_LINKS_MARK)) {
    html = html.replace(
      /<!-- BEGIN nh-iv2500-links -->[\s\S]*?<!-- END nh-iv2500-links -->/,
      block.trim(),
    );
    fs.writeFileSync(filePath, html, 'utf8');
    console.log('Updated iv2500 links →', relativePath);
    return;
  }
  if (html.includes('<footer>')) {
    html = html.replace('<footer>', `${block}\n\n<footer>`);
    fs.writeFileSync(filePath, html, 'utf8');
    console.log('Injected iv2500 links →', relativePath);
  }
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